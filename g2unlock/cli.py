"""
Command-line interface for the Max G2 BLE unlock tool.

Commands
    scan                       Find nearby scooters and their auth version.
    diagnose                   Authenticate and dump the speed/unlock registers.
    get-speed                  Read the current max-speed cap.
    set-speed  <km/h>          Write the max-speed cap (confirm + read-back).
    read-reg   <board> <addr>  Read any register (hex ok, e.g. 0x20 0xF1).
    write-reg  <board> <addr> <hexdata>   Write any register (LE bytes as given).

Writes always: show the exact plaintext frame, ask for confirmation (unless
--yes), send, then read the value back and report it. --dry-run stops before
sending anything.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys

from . import protocol as P
from .client import G2Client, HandshakeError, forget_pairing
from .crypto import FW_DATA, ZERO16, NbCrypto
from .transport import scan as ble_scan

log = logging.getLogger("g2unlock")

# Above this, set-speed refuses without --force. The Max G2 motor tops out
# around here anyway; a larger value is almost always a typo.
SAFE_MAX_KMH = 45


def _press_prompt() -> None:
    print("\n  >>> PRESS the power button on the scooter now to confirm pairing <<<\n")


async def _connect(args) -> G2Client:
    targets = [int(args.ble_board, 0)] if args.ble_board else None
    c = G2Client(
        address=args.address,
        serial=args.serial,
        gen2=(args.gen == "gen2"),
        auth_targets=targets,
    )
    await c.__aenter__()
    if args.password:
        c.set_stored_password(bytes.fromhex(args.password))
    await c.handshake(on_press_prompt=_press_prompt, repair=args.repair)
    return c


def _hexint(s: str) -> int:
    try:
        return int(s, 0)
    except (ValueError, TypeError):
        raise argparse.ArgumentTypeError(f"not a number: {s!r} (use decimal or 0x hex)")


def _hexbytes(s: str) -> bytes:
    try:
        b = bytes.fromhex(s.replace(" ", ""))
    except ValueError:
        raise argparse.ArgumentTypeError(f"not hex: {s!r} (even number of hex digits)")
    if not b or len(b) > 32:
        raise argparse.ArgumentTypeError("data must be 1..32 bytes")
    return b


def _validate_args(args) -> str | None:
    """Pre-flight checks that need no device, so we reject before scanning."""
    if args.command == "set-speed":
        if args.speed <= 0 or args.speed > 120:
            return "Refusing: speed must be between 1 and 120 km/h."
        if args.speed > SAFE_MAX_KMH and not args.force:
            return (f"Refusing: {args.speed} km/h is unusually high and may exceed the "
                    f"scooter's safe limits (max without override: {SAFE_MAX_KMH}). "
                    "Re-run with --force if you really mean it.")
    if args.command == "read-reg" and not (1 <= args.length <= 64):
        return "Refusing: length must be 1..64."
    return None


# -- commands ---------------------------------------------------------------

async def cmd_scan(args) -> int:
    found = await ble_scan(args.serial, timeout=args.timeout)
    if not found:
        print("No Ninebot/Segway devices found.")
    return 0


async def cmd_diagnose(args) -> int:
    c = await _connect(args)
    try:
        print(f"\nAuthenticated. Serial: {c.serial}\n")
        print(f"{'register':<14} {'board:addr':<12} {'value':<10} meaning")
        print("-" * 78)
        for slug, reg in P.REGISTERS.items():
            try:
                raw = await c.read_register(reg.board, reg.addr, reg.size)
                val = P.parse_u16_le(raw, signed=slug == "cur_speed") if reg.size == 2 \
                    else int.from_bytes(raw, "little")
                shown = f"{val * reg.scale:g}{reg.unit}" if reg.scale != 1.0 or reg.unit \
                    else str(val)
                flag = "" if reg.confirmed else " (CANDIDATE)"
                print(f"{slug:<14} 0x{reg.board:02X}:0x{reg.addr:02X}    "
                      f"{shown:<10} {reg.name}{flag}")
            except Exception as e:  # noqa: BLE001
                print(f"{slug:<14} 0x{reg.board:02X}:0x{reg.addr:02X}    "
                      f"{'ERR':<10} {reg.name} ({e})")
        print("\nNote: raw register 0x73/0x74 scaling is unconfirmed. Correlate a "
              "read with what the Segway app shows before trusting a write.")
    finally:
        await c.__aexit__()
    return 0


async def cmd_get_speed(args) -> int:
    reg = P.REGISTERS[P.PRIMARY_SPEED_SLUG]
    c = await _connect(args)
    try:
        val = await c.read_reg(reg)
        print(f"Max-speed cap ({reg.name}, 0x{reg.board:02X}:0x{reg.addr:02X}): {val} km/h")
    finally:
        await c.__aexit__()
    return 0


async def _confirmed_write(c: G2Client, board: int, addr: int, data: bytes,
                           readback_size: int, args) -> None:
    frame = P.build_write_nr(board, addr, data, c.gen2)
    print(f"  target board : 0x{board:02X}")
    print(f"  register     : 0x{addr:02X}")
    print(f"  data (LE)    : {data.hex()}")
    print(f"  plaintext    : {frame.hex()}")
    if args.dry_run:
        print("  [dry-run] nothing sent.")
        return
    if not args.yes:
        if input("  Proceed with write? [y/N] ").strip().lower() != "y":
            print("  Aborted.")
            return
    ack = await c.write_register_ack(board, addr, data)
    print(f"  write ack    : {'0x05 ' + ack.data.hex() if ack else 'none (no WRITE_RESP)'}")
    try:
        back = await c.read_register(board, addr, readback_size)
        print(f"  read-back    : {back.hex()}  ({P.parse_u16_le(back) if readback_size == 2 else int.from_bytes(back,'little')})")
    except Exception as e:  # noqa: BLE001
        print(f"  read-back    : failed ({e}) — value may still have applied.")


async def cmd_set_speed(args) -> int:
    reg = P.REGISTERS[P.PRIMARY_SPEED_SLUG]
    c = await _connect(args)
    try:
        current = await c.read_reg(reg)
        print(f"\nCurrent max-speed cap: {current} km/h")
        print(f"Requested          : {args.speed} km/h")
        print("\nWARNING: raising the speed cap removes road-legal certification in "
              "most regions and can exceed the scooter's safe design limits. You are "
              "responsible for where and how you ride.\n")
        await _confirmed_write(c, reg.board, reg.addr, P.u16_le(args.speed), reg.size, args)
    finally:
        await c.__aexit__()
    return 0


async def cmd_read_reg(args) -> int:
    board, addr = args.board, args.addr
    c = await _connect(args)
    try:
        data = await c.read_register(board, addr, args.length)
        print(f"0x{board:02X}:0x{addr:02X} = {data.hex()}  "
              f"(u16le={P.parse_u16_le(data) if len(data) >= 2 else data[0] if data else '?'})")
    finally:
        await c.__aexit__()
    return 0


async def cmd_write_reg(args) -> int:
    board, addr, data = args.board, args.addr, args.data
    c = await _connect(args)
    try:
        print(f"\nGeneric register write to 0x{board:02X}:0x{addr:02X}")
        await _confirmed_write(c, board, addr, data, len(data) or 2, args)
    finally:
        await c.__aexit__()
    return 0


# -- selftest (no hardware) -------------------------------------------------

def cmd_selftest(_args) -> int:
    """Round-trip the crypto layer offline to prove the build is sane."""
    ok = True
    for label, ecb in (("gen2", FW_DATA), ("gen3", ZERO16)):
        c1 = NbCrypto(ecb_input=ecb); c1.set_key(b"TESTSERIAL0001", None)
        c2 = NbCrypto(ecb_input=ecb); c2.set_key(b"TESTSERIAL0001", None)
        pt = P.build_pre_comm()
        plain, rc = c2.decrypt(c1.encrypt(pt))
        ok &= (plain == pt and rc == 0)
        print(f"  non-SN {label}: {'OK' if plain == pt and rc == 0 else 'FAIL'}")
    auth = bytes(range(16))
    a = NbCrypto(); a.set_key(b"S", auth); a.set_auth_param(auth); a.start_sn()
    b = NbCrypto(); b.set_key(b"S", auth); b.set_auth_param(auth); b.start_sn()
    pt = P.build_write_nr(P.BOARD_CTRL, 0xF1, P.u16_le(25))
    plain, rc = b.decrypt(a.encrypt(pt))
    ok &= (plain == pt and rc == 0)
    print(f"  SN round-trip: {'OK' if plain == pt and rc == 0 else 'FAIL'}")
    print("selftest:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


# -- argparse ---------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="g2unlock",
                                description="Segway-Ninebot Max G2 BLE unlock tool")
    p.add_argument("-v", "--verbose", action="store_true")
    p.add_argument("-a", "--address", help="BLE MAC/UUID (skips scan)")
    p.add_argument("-s", "--serial", help="Scooter serial = advertised name (encryption key)")
    p.add_argument("--gen", choices=["gen2", "gen3"], default="gen2")
    p.add_argument("--ble-board", default=None,
                   help="Force the handshake target board (default: try 0x04 then 0x21)")
    p.add_argument("--password", help="Stored 16-byte pairing password (hex) to skip button press")
    p.add_argument("--repair", action="store_true",
                   help="Force re-pairing (rewrites the stored password; needs a power-button press)")
    p.add_argument("--force", action="store_true", help="Confirm an unusually high speed")
    p.add_argument("-y", "--yes", action="store_true", help="Skip write confirmation prompts")
    p.add_argument("--dry-run", action="store_true", help="Show writes but do not send")
    p.add_argument("--timeout", type=float, default=10.0, help="Scan timeout seconds")

    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("scan")
    sub.add_parser("diagnose")
    sub.add_parser("get-speed")
    sp = sub.add_parser("set-speed"); sp.add_argument("speed", type=int)
    rr = sub.add_parser("read-reg"); rr.add_argument("board", type=_hexint); rr.add_argument("addr", type=_hexint)
    rr.add_argument("-l", "--length", type=int, default=2)
    wr = sub.add_parser("write-reg"); wr.add_argument("board", type=_hexint); wr.add_argument("addr", type=_hexint)
    wr.add_argument("data", type=_hexbytes, help="hex, little-endian as the register expects")
    sub.add_parser("forget", help="Delete the saved pairing for -a ADDRESS")
    sub.add_parser("selftest")
    return p


_ASYNC = {
    "scan": cmd_scan, "diagnose": cmd_diagnose, "get-speed": cmd_get_speed,
    "set-speed": cmd_set_speed, "read-reg": cmd_read_reg, "write-reg": cmd_write_reg,
}


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
    )
    logging.getLogger("bleak").setLevel(logging.WARNING)

    if args.command == "selftest":
        return cmd_selftest(args)

    if args.command == "forget":
        if not args.address:
            print("forget needs -a ADDRESS.")
            return 1
        print("Removed saved pairing." if forget_pairing(args.address)
              else "No saved pairing for that address.")
        return 0

    err = _validate_args(args)
    if err:
        print(err)
        return 1

    # Commands other than scan need an address; auto-scan if missing.
    if args.command != "scan" and not args.address:
        found = asyncio.run(ble_scan(args.serial, timeout=args.timeout))
        if len(found) != 1:
            print("Specify -a ADDRESS (0 or multiple devices found)." if found
                  else "No device found; specify -a ADDRESS.")
            return 1
        dev, name = found[0]
        args.address = dev.address
        args.serial = args.serial or name
        print(f"Using {args.address} ({name})")

    try:
        return asyncio.run(_ASYNC[args.command](args))
    except HandshakeError as e:
        print(f"\nHandshake failed: {e}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
