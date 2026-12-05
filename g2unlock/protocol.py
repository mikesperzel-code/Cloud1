"""
Serial-over-BLE framing and the Max G2 board/register map.

Plaintext frame (what we build/parse; the crypto layer wraps it on the wire):

    App -> scooter:  [0x5A, 0xA5, LEN, 0x3E, target, cmd, index, *data]
    scooter -> App:  [0x5A, 0xA5, LEN, source, 0x3E, cmd, index, *data]

    LEN  = len(data)
    0x3E = "PHONE" source id used by the app (we impersonate the phone)
    0xA5 = gen2 sync byte (the Max G2 uses the classic 0x5A 0xA5 framing)

Register addresses are annotated with how confident we are for the Max G2
specifically. CONFIRMED entries were seen in a live HCI capture of the Segway
app talking to a real Max G2; CANDIDATE entries are inferred and MUST be
verified with a read (and read-back) before you trust a write.
"""

from __future__ import annotations

from dataclasses import dataclass

# -- BLE GATT UUIDs ---------------------------------------------------------

# Nordic UART (what the Max G2 exposes). Preferred for gen2.
NORDIC_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
NORDIC_WRITE = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
NORDIC_NOTIFY = "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

# Ninebot "custom" service (newer gen3 units) — fallback.
NB_SERVICE = "6e400001-0000-0000-006e-696e65626f74"
NB_WRITE = "6e400002-0000-0000-006e-696e65626f74"
NB_NOTIFY = "6e400004-0000-0000-006e-696e65626f74"

# Standard GATT Device Name — holds the serial, which is the encryption key1.
GATT_DEVICE_NAME = "00002a00-0000-1000-8000-00805f9b34fb"

# Manufacturer ids seen in Ninebot/Segway advertisements.
NINEBOT_MFR_IDS = (20034, 20035, 16974, 16975)

# -- framing constants ------------------------------------------------------

SYNC1 = 0x5A
SYNC2_GEN2 = 0xA5
SYNC2_GEN3 = 0xB5
VALID_SYNC2 = (SYNC2_GEN2, SYNC2_GEN3)
SRC_PHONE = 0x3E  # we present ourselves as the phone app

# command bytes
CMD_READ = 0x01
CMD_WRITE = 0x02       # write-with-response
CMD_WRITE_NR = 0x03    # write-no-response (used for all setters)
CMD_READ_RESP = 0x04
CMD_WRITE_RESP = 0x05
CMD_PRE_COMM = 0x5B    # handshake phase 1 (INIT)
CMD_SET_PWD = 0x5C     # handshake phase 2 (register password; needs button press)
CMD_AUTH = 0x5D        # handshake phase 3 (PAIR)

# -- Max G2 board ids (hw id 131; confirmed by live capture) ----------------

BOARD_CTRL = 0x20   # ESC / motor controller — speed & mode settings live here
BOARD_BLE = 0x21    # BLE chip — power state, BLE firmware register reads
BOARD_BMS = 0x22    # battery management

# Encryption2 handshake target (auth layer, model-independent). The modern
# PRE_COMM/SET_PWD/AUTH flow is answered at 0x04; 0x21 is the legacy/classic
# plaintext target. The Smosia reference (verified against libnbcrypto) uses
# 0x04. We try 0x04 first and fall back to 0x21 — the fallback is harmless:
# whichever board actually answers on this G2 is kept.
AUTH_TARGET_CANDIDATES = (0x04, 0x21)


@dataclass(frozen=True)
class Reg:
    """A register description."""

    board: int
    addr: int
    size: int           # bytes
    name: str
    note: str
    confirmed: bool      # True => seen live on a Max G2
    writable: bool = False
    scale: float = 1.0   # value * scale = engineering units
    unit: str = ""
    signed: bool = False  # interpret a 2-byte value as signed


# Registers relevant to "unlocking" / speed on the Max G2.
# Keyed by a short slug used across the CLI.
REGISTERS: dict[str, Reg] = {
    # --- speed / unlock, controller board 0x20 ---
    "max_speed": Reg(
        BOARD_CTRL, 0x90, 2, "Max speed (app setting)",
        "Confirmed by a live register scan on a Max G2 (DRV 1.8.2): read 20, "
        "matching the 20 km/h cap shown in the Segway app. Whole km/h. This is "
        "the primary 'unlock' lever — always read back to confirm the ESC "
        "accepted the write.",
        confirmed=True, writable=True, scale=1.0, unit="km/h",
    ),
    # NOTE: the capture-derived ctrl 0xF1 does NOT answer on DRV 1.8.2, so it is
    # not used. ctrl 0xBC (read, x0.1) belongs to the G3 (VCU+MCU) and is not a
    # G2 register — left out on purpose.
    # Diagnostic candidates from NootNooot's segway-ninebot-ble RE docs
    # (theoretical, never hardware-verified). rated_cap is said to be the
    # read-only factory/region ceiling that clamps any limiter write; speed_b04
    # is an alternative speed register on the BLE board 0x04.
    "rated_cap": Reg(
        BOARD_CTRL, 0x48, 2, "Rated cap (read-only, region)",
        "Per NootNooot: effective speed = min(rated, limit). This factory/region "
        "cap is NOT writable over BLE and clamps any limiter write — the likely "
        "reason a limiter change reverts. Read it: if it equals your cap, BLE "
        "cannot raise the speed without a region/flash change.",
        confirmed=False, scale=0.1, unit="km/h",
    ),
    "speed_b04": Reg(
        0x04, 0x93, 2, "Speed limit (alt: board 0x04, reg 0x93)",
        "NootNooot's docs put the speed lock at reg 0x93 on BLE board 0x04 "
        "(whole km/h), not 0x90 on 0x20. Unverified against hardware — our live "
        "scan matched 0x90 on 0x20 to the app, so test this only as an alternative.",
        confirmed=False, scale=1.0, unit="km/h",
    ),
    "mode_cap_a": Reg(
        BOARD_CTRL, 0x73, 2, "Mode speed cap A (unconfirmed meaning)",
        "Read 20000 on a live unit. Likely a per-mode cap but the scaling is "
        "odd (not plain km/h). Treat as raw until you correlate it with the app.",
        confirmed=True, writable=True,
    ),
    "mode_cap_b": Reg(
        BOARD_CTRL, 0x74, 2, "Mode speed cap B (unconfirmed meaning)",
        "Read 150 on a live unit. Possibly 15.0 km/h in 0.1 units. Raw.",
        confirmed=True, writable=True,
    ),
    "accel_mode": Reg(
        BOARD_CTRL, 0x7A, 2, "Acceleration profile",
        "2=Sport, 1=Normal, 0=Eco (inferred).",
        confirmed=True, writable=True,
    ),
    "ride_mode": Reg(
        BOARD_CTRL, 0x75, 2, "Ride mode (raw)",
        "Read 4 on a live unit; does not map to the usual 0..2 enum.",
        confirmed=True,
    ),
    "cur_speed": Reg(
        BOARD_CTRL, 0x26, 2, "Current speed",
        "Signed, 0.1 km/h units.",
        confirmed=True, scale=0.1, unit="km/h", signed=True,
    ),
    "ble_fw": Reg(
        BOARD_CTRL, 0x68, 2, "BLE firmware version",
        "Hex-coded, e.g. 0x01B0 -> 1.11.0.",
        confirmed=True,
    ),
    # --- power (confirmed working writes on the Max G2) ---
    "power_state": Reg(
        BOARD_BLE, 0x4D, 2, "Power state", "1 = on. Readable while off.",
        confirmed=True,
    ),
}

# Register slugs whose meaning is solid enough to offer as a one-shot setter.
PRIMARY_SPEED_SLUG = "max_speed"


@dataclass
class Frame:
    source: int
    cmd: int
    index: int
    data: bytes


def build_frame(target: int, cmd: int, index: int, data: bytes = b"",
                gen2: bool = True) -> bytes:
    """Assemble an App->scooter plaintext frame."""
    sync2 = SYNC2_GEN2 if gen2 else SYNC2_GEN3
    return bytes((SYNC1, sync2, len(data), SRC_PHONE, target, cmd, index)) + data


def parse_frame(plaintext: bytes) -> Frame | None:
    """Parse a decrypted scooter->App frame. Returns None if malformed."""
    if len(plaintext) < 7:
        return None
    if plaintext[0] != SYNC1 or plaintext[1] not in VALID_SYNC2:
        return None
    if plaintext[4] != SRC_PHONE:
        return None
    length = plaintext[2]
    source, cmd, index = plaintext[3], plaintext[5], plaintext[6]
    data = plaintext[7 : 7 + length]
    return Frame(source=source, cmd=cmd, index=index, data=data)


# -- convenience frame builders --------------------------------------------

def build_read(target: int, addr: int, length: int, gen2: bool = True) -> bytes:
    return build_frame(target, CMD_READ, addr, bytes((length,)), gen2=gen2)


def build_write_nr(target: int, addr: int, data: bytes, gen2: bool = True) -> bytes:
    return build_frame(target, CMD_WRITE_NR, addr, data, gen2=gen2)


def build_write(target: int, addr: int, data: bytes, gen2: bool = True) -> bytes:
    """Write WITH response (cmd 0x02) — the ESC replies with a WRITE_RESP."""
    return build_frame(target, CMD_WRITE, addr, data, gen2=gen2)


def build_pre_comm(ble_board: int = BOARD_BLE, gen2: bool = True) -> bytes:
    return build_frame(ble_board, CMD_PRE_COMM, 0x00, b"", gen2=gen2)


def build_set_pwd(password: bytes, ble_board: int = BOARD_BLE, gen2: bool = True) -> bytes:
    return build_frame(ble_board, CMD_SET_PWD, 0x00, password[:16], gen2=gen2)


def build_auth(serial: bytes, ble_board: int = BOARD_BLE, gen2: bool = True) -> bytes:
    return build_frame(ble_board, CMD_AUTH, 0x00, serial[:14], gen2=gen2)


def u16_le(value: int) -> bytes:
    return bytes((value & 0xFF, (value >> 8) & 0xFF))


def parse_u16_le(data: bytes, signed: bool = False) -> int:
    v = data[0] | (data[1] << 8)
    if signed and v >= 0x8000:
        v -= 0x10000
    return v
