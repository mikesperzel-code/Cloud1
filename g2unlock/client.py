"""
High-level Max G2 client: connect, run the 3-phase Encryption2 handshake,
then read/write registers over the authenticated session.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import stat

from bleak import BleakClient

from . import protocol as P
from .crypto import FW_DATA, ZERO16, NbCrypto, generate_password
from .transport import Transport, find_characteristics, read_device_name

log = logging.getLogger("g2unlock.client")


class HandshakeError(RuntimeError):
    pass


# --------------------------------------------------------------------------
# Pairing-password persistence
#
# The scooter stores the random password registered at first pairing; without
# it, later sessions cannot authenticate. We keep it in a 0600 file in the
# user config dir, keyed by BLE address. This file is a secret.
# --------------------------------------------------------------------------

def _pairing_path() -> str:
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    d = os.path.join(base, "g2unlock")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, "pairings.json")


def _load_pairings() -> dict:
    try:
        with open(_pairing_path(), "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_pairing(address: str, pwd_hex: str) -> None:
    path = _pairing_path()
    data = _load_pairings()
    data[address.upper()] = pwd_hex
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)
    try:
        os.chmod(path, stat.S_IRUSR | stat.S_IWUSR)  # 0600
    except OSError:
        pass


def load_pairing(address: str) -> bytes | None:
    hexpwd = _load_pairings().get(address.upper())
    if not hexpwd:
        return None
    try:
        return bytes.fromhex(hexpwd)
    except ValueError:
        return None


def forget_pairing(address: str) -> bool:
    data = _load_pairings()
    if data.pop(address.upper(), None) is None:
        return False
    with open(_pairing_path(), "w", encoding="utf-8") as f:
        json.dump(data, f)
    return True


class G2Client:
    """Authenticated session against a Max G2 over BLE."""

    def __init__(self, address: str, serial: str | None = None,
                 gen2: bool = True, auth_targets=None):
        self.address = address
        self.serial = serial
        self.gen2 = gen2
        # Handshake target(s) to try, in order. Default tries the Encryption2
        # board (0x04) then the legacy one (0x21).
        self.auth_targets = list(auth_targets) if auth_targets else list(P.AUTH_TARGET_CANDIDATES)
        self.ble_board = self.auth_targets[0]  # set to the one that answers
        self._client: BleakClient | None = None
        self._tx: Transport | None = None
        self._crypto = NbCrypto(ecb_input=FW_DATA if gen2 else ZERO16)
        self.auth: bytes = b""
        self.password: bytes = b""

    # -- connection --------------------------------------------------------

    async def __aenter__(self) -> "G2Client":
        self._client = BleakClient(self.address, timeout=15.0)
        await self._client.connect()
        log.info("Connected to %s (MTU %s)", self.address, self._client.mtu_size)
        if not self.serial:
            self.serial = await read_device_name(self._client)
            if self.serial:
                log.info("Serial (encryption key): %s", self.serial)
        if not self.serial:
            raise HandshakeError(
                "Could not read the scooter serial (GATT device name). "
                "Pass it explicitly with --serial (the exact advertised name)."
            )
        w, n = await find_characteristics(self._client)
        self._tx = Transport(self._client, w, n)
        await self._tx.start()
        return self

    async def __aexit__(self, *exc) -> None:
        if self._tx:
            await self._tx.stop()
        if self._client:
            await self._client.disconnect()

    # -- framed request helpers -------------------------------------------

    async def _send(self, plaintext: bytes) -> None:
        await self._tx.send(self._crypto.encrypt(plaintext))

    async def _recv(self, timeout: float = 5.0) -> P.Frame | None:
        raw = await self._tx.recv(timeout=timeout)
        plain, rc = self._crypto.decrypt(raw)
        if rc != 0:
            log.debug("integrity rc=%d on %s", rc, raw.hex())
        return P.parse_frame(plain)

    # -- handshake ---------------------------------------------------------

    async def handshake(self, pair_timeout: float = 60.0,
                        on_press_prompt=None, repair: bool = False) -> None:
        """Run PRE_COMM -> (SET_PWD) -> AUTH.

        A password registered at first pairing is saved and reused. If the
        scooter reports a stored pairing we don't hold, the caller must
        re-pair (``repair=True``), which rewrites the password and needs a
        physical power-button press. ``on_press_prompt`` is called once when a
        button press is required.
        """
        serial = self.serial.encode()
        c = self._crypto

        # Reuse a saved password for this device unless one was supplied.
        if not self.password:
            saved = load_pairing(self.address)
            if saved:
                self.password = saved
                log.info("Loaded saved pairing for %s", self.address)

        # Phase 1: PRE_COMM (non-SN, keyed with serial + firmware secret).
        # Try each candidate handshake target; keep the one that answers.
        resp = None
        for target in self.auth_targets:
            c.reset_sn()
            c.set_key(serial, FW_DATA)
            self._tx.drain_queue()
            await self._send(P.build_pre_comm(target, self.gen2))
            try:
                r = await self._recv(timeout=4.0)
            except (TimeoutError, asyncio.TimeoutError):
                r = None
            if r and r.cmd == P.CMD_PRE_COMM and len(r.data) >= 30:
                self.ble_board = target
                resp = r
                break
        if resp is None:
            raise HandshakeError(
                "PRE_COMM rejected on target(s) "
                + ", ".join(f"0x{t:02X}" for t in self.auth_targets)
                + ". Likely causes: wrong serial, a V3Auth unit (unsupported), "
                "or an app-bound unit that needs a per-device key."
            )
        self.auth = resp.data[:16]
        sn = resp.data[16:30]
        has_stored_pwd = resp.index != 0
        log.info("PRE_COMM ok on board 0x%02X (stored pairing on scooter: %s)",
                 self.ble_board, has_stored_pwd)

        # Switch to SN mode for everything from here on.
        c.set_auth_param(self.auth)
        c.start_sn()

        # Phase 2: SET_PWD — register a password when the scooter has none, or
        # when the caller forces a re-pair.
        need_pair = repair or not has_stored_pwd
        if need_pair:
            c.set_key(serial, self.auth)
            self.password = generate_password(self.auth)
            if on_press_prompt:
                on_press_prompt()
            paired = False
            loop = asyncio.get_running_loop()
            deadline = loop.time() + pair_timeout
            while loop.time() < deadline:
                await self._send(P.build_set_pwd(self.password, self.ble_board, self.gen2))
                try:
                    r = await self._recv(timeout=1.5)
                except (TimeoutError, asyncio.TimeoutError):
                    continue
                if r and r.cmd == P.CMD_SET_PWD and r.index == 1:
                    paired = True
                    break
            if not paired:
                raise HandshakeError(
                    "Pairing timed out — the power button was not confirmed in time."
                )
            save_pairing(self.address, self.password.hex())
            log.info("SET_PWD accepted (button press confirmed); pairing saved")
        elif not self.password:
            raise HandshakeError(
                "This scooter is already paired, but no saved password was found "
                "for it (it may have been paired with the Segway app or another "
                "device). Re-pair with repair=True (needs a power-button press), "
                "or supply the stored password."
            )

        # Phase 3: AUTH (PAIR).
        candidates = [k for k in (self.password, serial) if k]
        for key1 in candidates:
            c.set_key(key1, self.auth)
            await self._send(P.build_auth(sn, self.ble_board, self.gen2))
            try:
                r = await self._recv(timeout=3.0)
            except (TimeoutError, asyncio.TimeoutError):
                continue
            if r and r.cmd == P.CMD_AUTH and r.index == 1:
                c.set_key(self.password or serial, self.auth)
                log.info("AUTH ok — session established (SN %s)",
                         sn.decode("ascii", "replace"))
                return
        raise HandshakeError(
            "AUTH failed with every candidate key. If the scooter was paired "
            "elsewhere, re-pair with repair=True (power-button press)."
        )

    def set_stored_password(self, password: bytes) -> None:
        """Provide a previously-registered 16-byte password (skips button press)."""
        self.password = password

    # -- register access ---------------------------------------------------

    async def read_register(self, board: int, addr: int, length: int = 2) -> bytes:
        self._tx.drain_queue()
        await self._send(P.build_read(board, addr, length, self.gen2))
        r = await self._recv(timeout=3.0)
        if r is None or r.cmd != P.CMD_READ_RESP:
            raise RuntimeError(f"no read response for 0x{board:02X}:0x{addr:02X}")
        return r.data

    async def read_reg(self, reg: P.Reg) -> int:
        data = await self.read_register(reg.board, reg.addr, reg.size)
        return P.parse_u16_le(data, signed=reg.signed) if reg.size == 2 else int.from_bytes(data, "little")

    async def write_register(self, board: int, addr: int, data: bytes) -> None:
        """Write-no-response. Caller should read back to confirm effect."""
        await self._send(P.build_write_nr(board, addr, data, self.gen2))
        await asyncio.sleep(0.2)

    async def write_register_ack(self, board: int, addr: int, data: bytes,
                                 timeout: float = 3.0) -> P.Frame | None:
        """Write WITH response (cmd 0x02). Returns the WRITE_RESP frame or None.

        Some firmware ignores the no-response 0x03 write on protected registers
        (e.g. the Max G2 speed register) but honours the 0x02 write. Always read
        back afterwards to confirm the value actually changed.
        """
        self._tx.drain_queue()
        await self._send(P.build_write(board, addr, data, self.gen2))
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while loop.time() < deadline:
            try:
                r = await self._recv(timeout=max(0.05, deadline - loop.time()))
            except (TimeoutError, asyncio.TimeoutError):
                return None
            if r and r.cmd == P.CMD_WRITE_RESP:
                return r
        return None
