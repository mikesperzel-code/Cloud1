"""Offline crypto tests — no Bluetooth required."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from g2unlock import protocol as P  # noqa: E402
from g2unlock.crypto import (  # noqa: E402
    FW_DATA,
    ZERO16,
    JavaRandom,
    NbCrypto,
    derive_key,
    generate_password,
)


def _roundtrip(ecb, key2, sn):
    a = NbCrypto(ecb_input=ecb)
    b = NbCrypto(ecb_input=ecb)
    for c in (a, b):
        c.set_key(b"TESTSERIAL0001", key2)
        if sn:
            c.set_auth_param(bytes(range(16)))
            c.start_sn()
    pt = P.build_write_nr(P.BOARD_CTRL, 0xF1, P.u16_le(25))
    plain, rc = b.decrypt(a.encrypt(pt))
    return plain, rc, pt


def test_non_sn_gen2_roundtrip():
    plain, rc, pt = _roundtrip(FW_DATA, None, sn=False)
    assert plain == pt and rc == 0


def test_non_sn_gen3_roundtrip():
    plain, rc, pt = _roundtrip(ZERO16, None, sn=False)
    assert plain == pt and rc == 0


def test_sn_roundtrip():
    plain, rc, pt = _roundtrip(FW_DATA, bytes(range(16)), sn=True)
    assert plain == pt and rc == 0


def test_gen2_gen3_differ():
    g2 = NbCrypto(ecb_input=FW_DATA); g2.set_key(b"X", None)
    g3 = NbCrypto(ecb_input=ZERO16); g3.set_key(b"X", None)
    pt = P.build_pre_comm()
    assert g2.encrypt(pt) != g3.encrypt(pt)


def test_sn_counter_starts_at_two():
    a = NbCrypto(); a.set_key(b"X", bytes(16)); a.set_auth_param(bytes(16)); a.start_sn()
    frame = a.encrypt(P.build_pre_comm())
    assert frame[-2:] == b"\x00\x02"  # big-endian counter == 2


def test_derive_key_known_vector():
    # SHA1(pad16("X") || zeros16)[:16]; just assert determinism + length.
    k = derive_key(b"X", None)
    assert len(k) == 16 and k == derive_key(b"X", b"")


def test_integrity_flagged_on_tamper():
    a = NbCrypto(); a.set_key(b"X", bytes(16)); a.set_auth_param(bytes(16)); a.start_sn()
    b = NbCrypto(); b.set_key(b"X", bytes(16)); b.set_auth_param(bytes(16)); b.start_sn()
    frame = bytearray(a.encrypt(P.build_write_nr(P.BOARD_CTRL, 0xF1, P.u16_le(25))))
    frame[4] ^= 0xFF  # flip a ciphertext byte
    _, rc = b.decrypt(bytes(frame))
    assert rc == 1


def test_java_random_matches_reference():
    # java.util.Random(0).nextInt() == -1155484576 (known JDK vector).
    r = JavaRandom(0)
    first = r._next(32)
    signed = first - (1 << 32) if first >= (1 << 31) else first
    assert signed == -1155484576


def test_password_is_deterministic_for_fixed_time():
    auth = bytes(range(16))
    p1 = generate_password(auth, time_ms=1_700_000_000_000)
    p2 = generate_password(auth, time_ms=1_700_000_000_000)
    assert p1 == p2 and len(p1) == 16


def test_frame_parse_roundtrip():
    f = P.build_read(P.BOARD_CTRL, 0xF1, 2)
    # Simulate a response frame (source/phone swapped) and parse it.
    resp = bytes((P.SYNC1, P.SYNC2_GEN2, 2, P.BOARD_CTRL, P.SRC_PHONE,
                  P.CMD_READ_RESP, 0xF1, 0x19, 0x00))
    parsed = P.parse_frame(resp)
    assert parsed and parsed.cmd == P.CMD_READ_RESP and parsed.data == b"\x19\x00"
    assert P.parse_u16_le(parsed.data) == 25
    assert f[:7] == bytes((P.SYNC1, P.SYNC2_GEN2, 1, P.SRC_PHONE, P.BOARD_CTRL,
                           P.CMD_READ, 0xF1))
