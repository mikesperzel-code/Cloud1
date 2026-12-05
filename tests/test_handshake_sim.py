"""
End-to-end simulation: run the real G2Client handshake + register I/O against
an in-memory mock ESC that implements the *server* side of the Encryption2
protocol with the same crypto. This proves the whole client state machine
(key derivation order, SN switching, framing, parse, read/write) works together
— not just that the crypto round-trips.

No Bluetooth is involved; a fake transport routes bytes through the mock.
"""

import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pytest  # noqa: E402

from g2unlock import protocol as P  # noqa: E402
from g2unlock.client import G2Client, HandshakeError, load_pairing, save_pairing  # noqa: E402
from g2unlock.crypto import FW_DATA, NbCrypto  # noqa: E402


def _dev_frame(source: int, cmd: int, index: int, data: bytes = b"") -> bytes:
    """Build a scooter->app plaintext frame (source at [3], 0x3E at [4])."""
    return bytes((P.SYNC1, P.SYNC2_GEN2, len(data), source, P.SRC_PHONE, cmd, index)) + data


def _parse_app(pt: bytes):
    """Parse an app->scooter plaintext frame: [5A A5 LEN 3E target cmd index data]."""
    if len(pt) < 7 or pt[0] != P.SYNC1 or pt[1] != P.SYNC2_GEN2 or pt[3] != P.SRC_PHONE:
        return None
    length = pt[2]
    return {"target": pt[4], "cmd": pt[5], "index": pt[6], "data": pt[7:7 + length]}


class MockESC:
    """Minimal Max G2 ESC: PRE_COMM -> SET_PWD -> AUTH -> register I/O."""

    def __init__(self, serial: str, *, stored_password: bytes | None = None,
                 auth_board: int = 0x04):
        self.serial = serial.encode()
        self.auth = bytes(range(0x10, 0x20))  # fixed per-session blob
        self.sn = b"SN0123456789AB"
        self.password = stored_password          # None => not yet paired
        self.has_stored = stored_password is not None
        self.auth_board = auth_board             # board PRE_COMM is answered on
        self.registers = {
            (P.BOARD_CTRL, 0xF1): P.u16_le(25),  # max speed
            (P.BOARD_CTRL, 0x73): P.u16_le(20000),
            (P.BOARD_CTRL, 0x26): P.u16_le(0),
        }

    # -- crypto helpers (fresh context per message; counter order is ignored) --
    def _mk(self, key1: bytes, key2: bytes | None, sn: bool) -> NbCrypto:
        c = NbCrypto(ecb_input=FW_DATA)
        c.set_key(key1, key2)
        if sn:
            c.set_auth_param(self.auth)
            c.start_sn()
        return c

    def _session_key(self) -> bytes:
        return self.password  # key1 for SET_PWD-registered session

    def handle(self, enc: bytes) -> bytes | None:
        # Phase 1: PRE_COMM is non-SN, keyed serial + firmware secret.
        tail_counter = (enc[-2] << 8) | enc[-1]
        if tail_counter == 0:
            dev = self._mk(self.serial, FW_DATA, sn=False)
            pt, rc = dev.decrypt(enc)
            assert rc == 0, "mock: PRE_COMM integrity failed"
            f = _parse_app(pt)
            assert f and f["cmd"] == P.CMD_PRE_COMM
            if f["target"] != self.auth_board:
                return None  # wrong handshake board -> no reply (client falls back)
            resp = _dev_frame(P.BOARD_BLE, P.CMD_PRE_COMM,
                              1 if self.has_stored else 0, self.auth + self.sn)
            return self._mk(self.serial, FW_DATA, sn=False).encrypt(resp)

        # SN frames: try the key appropriate to the current phase.
        for key1 in self._candidate_keys():
            dev = self._mk(key1, self.auth, sn=True)
            pt, rc = dev.decrypt(enc)
            if rc != 0:
                continue
            f = _parse_app(pt)
            if not f:
                continue
            return self._dispatch(f, key1)
        raise AssertionError("mock: could not decrypt SN frame with any key")

    def _candidate_keys(self):
        keys = [self.serial]
        if self.password:
            keys.insert(0, self.password)
        return keys

    def _dispatch(self, f: dict, key1: bytes) -> bytes | None:
        cmd, target, index, data = f["cmd"], f["target"], f["index"], f["data"]
        reply_crypto = self._mk(key1, self.auth, sn=True)
        if cmd == P.CMD_SET_PWD:
            self.password = bytes(data[:16])
            self.has_stored = True
            return reply_crypto.encrypt(_dev_frame(P.BOARD_BLE, P.CMD_SET_PWD, 1))
        if cmd == P.CMD_AUTH:
            return reply_crypto.encrypt(_dev_frame(P.BOARD_BLE, P.CMD_AUTH, 1))
        if cmd == P.CMD_READ:
            val = self.registers.get((target, index), b"\x00\x00")
            rc = self._mk(self.password, self.auth, sn=True)  # session key
            return rc.encrypt(_dev_frame(target, P.CMD_READ_RESP, index, val))
        if cmd == P.CMD_WRITE_NR:
            self.registers[(target, index)] = bytes(data)
            return None  # write-no-response
        if cmd == P.CMD_WRITE:  # write-with-response
            self.registers[(target, index)] = bytes(data)
            rc = self._mk(self.password, self.auth, sn=True)
            return rc.encrypt(_dev_frame(target, P.CMD_WRITE_RESP, index, b"\x01"))
        raise AssertionError(f"mock: unexpected cmd 0x{cmd:02X}")


class FakeTransport:
    def __init__(self, dev: MockESC):
        self.dev = dev
        self._q: asyncio.Queue[bytes] = asyncio.Queue()

    async def start(self): pass
    async def stop(self): pass

    def drain_queue(self):
        while not self._q.empty():
            self._q.get_nowait()

    async def send(self, data: bytes):
        resp = self.dev.handle(data)
        if resp is not None:
            self._q.put_nowait(resp)

    async def recv(self, timeout: float = 5.0) -> bytes:
        return await asyncio.wait_for(self._q.get(), timeout)


def _client_with(dev: MockESC) -> G2Client:
    c = G2Client(address="AA:BB:CC:DD:EE:FF", serial=dev.serial.decode())
    c._tx = FakeTransport(dev)
    return c


def test_fresh_pairing_end_to_end(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    dev = MockESC("NB1234567890ABCD")
    c = _client_with(dev)
    pressed = []

    async def run():
        await c.handshake(on_press_prompt=lambda: pressed.append(True))
        assert await c.read_register(P.BOARD_CTRL, 0xF1, 2) == P.u16_le(25)
        await c.write_register(P.BOARD_CTRL, 0xF1, P.u16_le(30))
        assert await c.read_register(P.BOARD_CTRL, 0xF1, 2) == P.u16_le(30)

    asyncio.run(run())
    assert pressed, "fresh pairing should require a button press"
    assert load_pairing("AA:BB:CC:DD:EE:FF") == dev.password


def test_reconnect_with_saved_password(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    pwd = bytes.fromhex("0011223344556677889900aabbccddee")
    save_pairing("AA:BB:CC:DD:EE:FF", pwd.hex())
    dev = MockESC("NB1234567890ABCD", stored_password=pwd)  # already paired
    c = _client_with(dev)
    pressed = []

    async def run():
        await c.handshake(on_press_prompt=lambda: pressed.append(True))
        assert await c.read_register(P.BOARD_CTRL, 0xF1, 2) == P.u16_le(25)

    asyncio.run(run())
    assert not pressed, "reconnect must not need a button press"


def test_already_paired_without_saved_password_fails_clearly(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))  # empty store
    dev = MockESC("NB1234567890ABCD", stored_password=bytes(range(16)))
    c = _client_with(dev)
    with pytest.raises(HandshakeError, match="already paired"):
        asyncio.run(c.handshake())


def test_handshake_prefers_0x04(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    dev = MockESC("NB1234567890ABCD", auth_board=0x04)
    c = _client_with(dev)
    asyncio.run(c.handshake())
    assert c.ble_board == 0x04


def test_handshake_falls_back_to_0x21(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    dev = MockESC("NB1234567890ABCD", auth_board=0x21)  # only answers on legacy board
    c = _client_with(dev)

    async def run():
        await c.handshake()
        assert c.ble_board == 0x21
        assert await c.read_register(P.BOARD_CTRL, 0xF1, 2) == P.u16_le(25)

    asyncio.run(run())


def test_write_ack_applies_and_confirms(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    dev = MockESC("NB1234567890ABCD")
    c = _client_with(dev)

    async def run():
        await c.handshake()
        ack = await c.write_register_ack(P.BOARD_CTRL, 0x90, P.u16_le(25))
        assert ack is not None and ack.cmd == P.CMD_WRITE_RESP
        assert await c.read_register(P.BOARD_CTRL, 0x90, 2) == P.u16_le(25)

    asyncio.run(run())


def test_repair_rewrites_password(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    dev = MockESC("NB1234567890ABCD", stored_password=bytes(range(16)))
    c = _client_with(dev)
    pressed = []

    async def run():
        await c.handshake(on_press_prompt=lambda: pressed.append(True), repair=True)
        assert await c.read_register(P.BOARD_CTRL, 0xF1, 2) == P.u16_le(25)

    asyncio.run(run())
    assert pressed, "repair should require a button press"
