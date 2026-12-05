"""
High-level Max G2 client: connect, run the 3-phase Encryption2 handshake,
then read/write registers over the authenticated session.
"""

from __future__ import annotations

import asyncio
import logging

from bleak import BleakClient

from . import protocol as P
from .crypto import FW_DATA, ZERO16, NbCrypto, generate_password
from .transport import Transport, find_characteristics, read_device_name

log = logging.getLogger("g2unlock.client")


class HandshakeError(RuntimeError):
    pass


class G2Client:
    """Authenticated session against a Max G2 over BLE."""

    def __init__(self, address: str, serial: str | None = None,
                 gen2: bool = True, ble_board: int = P.BOARD_BLE):
        self.address = address
        self.serial = serial
        self.gen2 = gen2
        self.ble_board = ble_board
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
                        on_press_prompt=None) -> None:
        """Run PRE_COMM -> (SET_PWD) -> AUTH.

        If the scooter has no stored pairing yet, SET_PWD must be confirmed by
        a physical power-button press; `on_press_prompt` (a callable) is invoked
        once to tell the user to press it.
        """
        serial = self.serial.encode()
        c = self._crypto

        # Phase 1: PRE_COMM (non-SN, keyed with serial + firmware secret).
        c.reset_sn()
        c.set_key(serial, FW_DATA)
        self._tx.drain_queue()
        await self._send(P.build_pre_comm(self.ble_board, self.gen2))
        resp = await self._recv(timeout=5.0)
        if resp is None or resp.cmd != P.CMD_PRE_COMM or len(resp.data) < 30:
            raise HandshakeError(
                "PRE_COMM rejected. Likely causes: wrong serial, a V3Auth unit "
                "(unsupported by this tool), or an app-bound unit that needs a "
                "per-device key. Raw response: "
                + (resp.data.hex() if resp else "none")
            )
        self.auth = resp.data[:16]
        sn = resp.data[16:30]
        has_stored_pwd = resp.index != 0
        log.info("PRE_COMM ok (stored pairing: %s)", has_stored_pwd)

        # Switch to SN mode for everything from here on.
        c.set_auth_param(self.auth)
        c.start_sn()

        # Phase 2: SET_PWD — only if the scooter is not already paired.
        if not has_stored_pwd:
            c.set_key(serial, self.auth)
            self.password = generate_password(self.auth)
            if on_press_prompt:
                on_press_prompt()
            paired = False
            deadline = asyncio.get_event_loop().time() + pair_timeout
            while asyncio.get_event_loop().time() < deadline:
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
            log.info("SET_PWD accepted (button press confirmed)")
        else:
            # Already paired: reuse an externally supplied password if we have one.
            self.password = self.password or serial

        # Phase 3: AUTH (PAIR). Try (password, auth) then (serial, auth).
        for key1 in (self.password, serial):
            if not key1:
                continue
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
        raise HandshakeError("AUTH failed with every candidate key.")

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
        signed = reg.name.lower().startswith("current")
        return P.parse_u16_le(data, signed=signed) if reg.size == 2 else int.from_bytes(data, "little")

    async def write_register(self, board: int, addr: int, data: bytes) -> None:
        """Write-no-response. Caller should read back to confirm effect."""
        await self._send(P.build_write_nr(board, addr, data, self.gen2))
        await asyncio.sleep(0.2)
