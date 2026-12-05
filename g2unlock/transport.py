"""
BLE transport: scanning, characteristic discovery, and framed send/receive
over the Nordic UART service, using bleak (cross-platform).

The scooter chunks frames across BLE notifications, so received bytes are
buffered and complete encrypted frames (length byte + 13) are sliced out.
"""

from __future__ import annotations

import asyncio
import logging

from bleak import BleakClient, BleakScanner

from . import protocol as P

log = logging.getLogger("g2unlock.transport")


def is_ninebot(name: str, mfr: dict[int, bytes] | None) -> bool:
    name = (name or "").upper()
    if any(tok in name for tok in ("NINEBOT", "SEGWAY", "NB-", "G2", "S1D")):
        return True
    return any(cid in P.NINEBOT_MFR_IDS for cid in (mfr or {}))


def detect_auth_version(mfr: dict[int, bytes] | None) -> int | None:
    """Return 2 (Encryption2, supported) or 3 (V3Auth, unsupported), else None."""
    for cid, payload in (mfr or {}).items():
        if cid in (20034, 16974) and len(payload) >= 2 and payload[1] in (2, 3):
            return payload[1]
        if cid in (20035, 16975) and len(payload) >= 3 and payload[2] in (2, 3):
            return payload[2]
    return None


async def scan(name_filter: str | None = None, timeout: float = 10.0):
    """Return a list of (device, advertised_name) that look like Ninebot/Segway."""
    log.info("Scanning for %.0fs...", timeout)
    found = []
    discovered = await BleakScanner.discover(timeout=timeout, return_adv=True)
    for dev, adv in discovered.values():
        name = dev.name or (adv.local_name if adv else "") or ""
        mfr = (adv.manufacturer_data if adv else None) or {}
        if name_filter and name_filter.lower() not in name.lower():
            continue
        if is_ninebot(name, mfr):
            ver = detect_auth_version(mfr)
            rssi = adv.rssi if adv else "?"
            tag = {2: "authV2 ok", 3: "authV3 UNSUPPORTED"}.get(ver, "auth=?")
            log.info("  [%4s dBm] %s  %-18s [%s]", rssi, dev.address, name or "(?)", tag)
            found.append((dev, name))
    return found


class Transport:
    """Wraps a connected BleakClient with frame reassembly + queue."""

    def __init__(self, client: BleakClient, write_uuid: str, notify_uuid: str):
        self.client = client
        self.write_uuid = write_uuid
        self.notify_uuid = notify_uuid
        self._buf = bytearray()
        self._q: asyncio.Queue[bytes] = asyncio.Queue()

    # -- lifecycle ---------------------------------------------------------

    async def start(self) -> None:
        await self.client.start_notify(self.notify_uuid, self._on_notify)

    async def stop(self) -> None:
        try:
            await self.client.stop_notify(self.notify_uuid)
        except Exception:  # noqa: BLE001 - best-effort teardown
            pass

    # -- rx ----------------------------------------------------------------

    def _on_notify(self, _sender, data: bytearray) -> None:
        log.debug("NOTIFY <- %s", bytes(data).hex())
        self._buf.extend(data)
        self._drain()

    def _drain(self) -> None:
        buf = self._buf
        while len(buf) >= 3:
            # Resync to a 0x5A + valid-sync2 boundary.
            idx = next(
                (i for i in range(len(buf) - 1)
                 if buf[i] == P.SYNC1 and buf[i + 1] in P.VALID_SYNC2),
                -1,
            )
            if idx < 0:
                # Keep a trailing 0x5A that might start the next frame.
                self._buf = buf[-1:] if buf[-1:] == bytes((P.SYNC1,)) else bytearray()
                return
            if idx:
                del buf[:idx]
            if len(buf) < 3:
                return
            total = buf[2] + 13
            if len(buf) < total:
                return
            frame = bytes(buf[:total])
            del buf[:total]
            self._q.put_nowait(frame)

    async def recv(self, timeout: float = 5.0) -> bytes:
        frame = await asyncio.wait_for(self._q.get(), timeout=timeout)
        log.debug("RX  <- %s", frame.hex())
        return frame

    def drain_queue(self) -> None:
        while not self._q.empty():
            self._q.get_nowait()

    # -- tx ----------------------------------------------------------------

    async def send(self, data: bytes) -> None:
        log.debug("TX  -> %s", data.hex())
        mtu = max(20, (self.client.mtu_size or 23) - 3)
        for off in range(0, len(data), mtu):
            await self.client.write_gatt_char(self.write_uuid, data[off : off + mtu], response=False)
            if off + mtu < len(data):
                await asyncio.sleep(0.01)


async def read_device_name(client: BleakClient) -> str | None:
    """Read the GATT Device Name (serial = encryption key)."""
    try:
        val = await client.read_gatt_char(P.GATT_DEVICE_NAME)
        return val.decode("ascii", "ignore").replace("\x00", "").strip() or None
    except Exception as e:  # noqa: BLE001
        log.debug("device-name read failed: %s", e)
        return None


async def find_characteristics(client: BleakClient) -> tuple[str, str]:
    """Discover (write, notify) UUIDs. Prefer Nordic UART for the Max G2."""
    services = client.services
    uuids = {s.uuid.lower() for s in services}
    if P.NORDIC_SERVICE in uuids:
        log.info("Using Nordic UART service")
        return P.NORDIC_WRITE, P.NORDIC_NOTIFY
    if P.NB_SERVICE in uuids:
        log.info("Using Ninebot custom service")
        return P.NB_WRITE, P.NB_NOTIFY
    # Fallback: any 6e4000xx service with write + notify characteristics.
    for svc in services:
        if "6e4000" in svc.uuid.lower():
            w = n = None
            for ch in svc.characteristics:
                if "write" in ch.properties or "write-without-response" in ch.properties:
                    w = ch.uuid
                if "notify" in ch.properties:
                    n = ch.uuid
            if w and n:
                log.info("Using service %s", svc.uuid)
                return w, n
    raise RuntimeError(
        "No compatible UART service found. Services: " + ", ".join(sorted(uuids))
    )
