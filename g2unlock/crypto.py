"""
Ninebot "Encryption2" (gen2) BLE crypto for the Segway-Ninebot KickScooter
Max G2 (a.k.a. G2 Max).

This is a clean-room-style reimplementation of the crypto that the official
Segway-Ninebot app performs in its native library (libnbcrypto.so). The
algorithm here was derived from community reverse-engineering work (see
CREDITS in the README); this file re-expresses it in plain, documented Python
so the behaviour is auditable rather than copied.

Scheme summary
--------------
* AES-128 is the only primitive. AES key = SHA1(pad16(key1) || pad16(key2))[:16].
* Two framing modes, selected by a per-session counter:
    - "non-SN" : used ONLY for the first handshake frame (PRE_COMM / 0x5B).
                 Payload is XORed with a single static AES-ECB keystream and a
                 1's-complement checksum is appended.
    - "SN"     : used for everything after PRE_COMM. This is AES-CCM-shaped:
                 a 4-byte CBC-MAC tag plus AES-CTR encryption, with a 16-bit
                 monotonic counter carried in the clear at the tail.
* The password that authorises a session is generated the way the Android app
  does it, using java.util.Random seeded from the wall clock and the auth blob.

Nothing in this module touches Bluetooth; it is pure bytes-in/bytes-out and is
unit-tested offline.
"""

from __future__ import annotations

import hashlib
import struct
import time

from Crypto.Cipher import AES

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

# Firmware-shared secret used as the gen2 non-SN ECB input and as the initial
# key2 for the very first (PRE_COMM) frame. Extracted from libnbcrypto.so.
FW_DATA = bytes(
    (
        0x97, 0xCF, 0xB8, 0x02, 0x84, 0x41, 0x43, 0xDE,
        0x56, 0x00, 0x2B, 0x3B, 0x34, 0x78, 0x0A, 0x5D,
    )
)

ZERO16 = b"\x00" * 16


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def _pad16(data: bytes) -> bytes:
    """Zero-pad (or truncate) to exactly 16 bytes."""
    return (data + ZERO16)[:16]


def _aes_ecb(key: bytes, block16: bytes) -> bytes:
    """Encrypt a single 16-byte block with AES-128-ECB."""
    return AES.new(key, AES.MODE_ECB).encrypt(block16)


def _xor(a: bytes, b: bytes) -> bytes:
    return bytes(x ^ y for x, y in zip(a, b))


def derive_key(key1: bytes, key2: bytes | None) -> bytes:
    """AES-128 session key = SHA1(pad16(key1) || pad16(key2))[:16].

    An empty / None key2 is treated as 16 zero bytes.
    """
    k1 = _pad16(key1)
    k2 = _pad16(key2) if key2 else ZERO16
    return hashlib.sha1(k1 + k2).digest()[:16]


# ---------------------------------------------------------------------------
# CCM-shaped building blocks (SN mode)
# ---------------------------------------------------------------------------

def _nonce13(counter: int, auth: bytes) -> bytes:
    """13-byte nonce: counter(BE32) || auth[0:8] || 0x00."""
    return struct.pack(">I", counter) + auth[:8] + b"\x00"


def _ctr_block(nonce13: bytes, i: int) -> bytes:
    """A_i CTR block (16 bytes). i=0 encrypts the tag, i>=1 encrypts payload."""
    return b"\x01" + nonce13 + bytes((0x00, i & 0xFF))


def _mac_block0(nonce13: bytes, payload_len: int) -> bytes:
    """B_0 block for the CBC-MAC (16 bytes)."""
    return b"\x59" + nonce13 + bytes((0x00, payload_len & 0xFF))


def _cbc_mac(key: bytes, plaintext: bytes, nonce13: bytes) -> bytes:
    """4-byte CBC-MAC over a plaintext frame.

    The 3-byte frame header [0x5A, sync2, LEN] is authenticated as
    "associated data"; the rest (plaintext[3:]) is the payload.
    """
    payload = plaintext[3:]
    x = _aes_ecb(key, _mac_block0(nonce13, len(payload)))
    # Associated data: the 3-byte header, zero-padded to one block.
    x = _aes_ecb(key, _xor(x, _pad16(plaintext[:3])))
    for off in range(0, len(payload), 16):
        x = _aes_ecb(key, _xor(x, _pad16(payload[off : off + 16])))
    return x[:4]


def _ctr_crypt(key: bytes, data: bytes, nonce13: bytes) -> bytes:
    """AES-CTR XOR (symmetric: same call encrypts and decrypts)."""
    out = bytearray()
    for n, off in enumerate(range(0, len(data), 16), start=1):
        ks = _aes_ecb(key, _ctr_block(nonce13, n))
        chunk = data[off : off + 16]
        out += _xor(chunk, ks[: len(chunk)])
    return bytes(out)


# ---------------------------------------------------------------------------
# Stateful crypto context
# ---------------------------------------------------------------------------

class NbCrypto:
    """Mirrors the stateful crypto context in the native library.

    Lifecycle for a gen2 session:
        c = NbCrypto(ecb_input=FW_DATA)      # gen2; use ZERO16 for gen3
        c.set_key(serial_bytes, FW_DATA)     # PRE_COMM key material
        frame = c.encrypt(pre_comm_plain)    # non-SN (counter == 0)
        ...parse response, obtain `auth`...
        c.set_auth_param(auth)
        c.start_sn()                         # switch to SN mode
        c.set_key(serial_bytes, auth)        # SET_PWD key material
        ...
    """

    def __init__(self, ecb_input: bytes = ZERO16):
        self.key1: bytes = b""
        self.key2: bytes | None = None
        self.auth: bytes = ZERO16
        self.counter: int = 0  # 0 => non-SN mode
        self.ecb_input: bytes = _pad16(ecb_input)

    # -- configuration -----------------------------------------------------

    def set_key(self, key1: bytes, key2: bytes | None) -> None:
        self.key1, self.key2 = key1, key2

    def set_auth_param(self, auth: bytes) -> None:
        self.auth = _pad16(auth)

    def start_sn(self) -> None:
        """Enable SN mode. First encrypted SN frame carries counter == 2."""
        self.counter = 1

    def reset_sn(self) -> None:
        self.counter = 0

    @property
    def aes_key(self) -> bytes:
        return derive_key(self.key1, self.key2)

    # -- encrypt -----------------------------------------------------------

    def encrypt(self, plaintext: bytes) -> bytes:
        """Encrypt a full plaintext frame (incl. 3-byte header)."""
        return (
            self._encrypt_sn(plaintext)
            if self.counter > 0
            else self._encrypt_non_sn(plaintext)
        )

    def _encrypt_non_sn(self, plaintext: bytes) -> bytes:
        key = self.aes_key
        payload = plaintext[3:]
        checksum = (~sum(payload)) & 0xFFFF
        keystream = _aes_ecb(key, self.ecb_input)
        enc = bytearray()
        for off in range(0, len(payload), 16):
            chunk = payload[off : off + 16]
            enc += _xor(chunk, keystream[: len(chunk)])
        tail = bytes((0x00, 0x00, checksum & 0xFF, (checksum >> 8) & 0xFF, 0x00, 0x00))
        return plaintext[:3] + bytes(enc) + tail

    def _encrypt_sn(self, plaintext: bytes) -> bytes:
        self.counter += 1
        key = self.aes_key
        nonce = _nonce13(self.counter, self.auth)
        tag = _cbc_mac(key, plaintext, nonce)
        ciphertext = _ctr_crypt(key, plaintext[3:], nonce)
        enc_tag = _xor(tag, _aes_ecb(key, _ctr_block(nonce, 0))[:4])
        return plaintext[:3] + ciphertext + enc_tag + struct.pack(">H", self.counter & 0xFFFF)

    # -- decrypt -----------------------------------------------------------

    def decrypt(self, frame: bytes) -> tuple[bytes, int]:
        """Decrypt a frame. Returns (plaintext, rc). rc 0 = OK, 1 = integrity fail."""
        tail = frame[-6:]
        recv_counter = (tail[4] << 8) | tail[5]
        return (
            self._decrypt_sn(frame, tail, recv_counter)
            if recv_counter > 0
            else self._decrypt_non_sn(frame, tail)
        )

    def _decrypt_non_sn(self, frame: bytes, tail: bytes) -> tuple[bytes, int]:
        key = self.aes_key
        body = frame[3:-6]
        keystream = _aes_ecb(key, self.ecb_input)
        dec = bytearray()
        for off in range(0, len(body), 16):
            chunk = body[off : off + 16]
            dec += _xor(chunk, keystream[: len(chunk)])
        plaintext = frame[:3] + bytes(dec)
        expected = (~sum(plaintext[3:])) & 0xFFFF
        recv = tail[2] | (tail[3] << 8)
        return plaintext, (0 if expected == recv else 1)

    def _decrypt_sn(self, frame: bytes, tail: bytes, recv_counter: int) -> tuple[bytes, int]:
        key = self.aes_key
        body = frame[3:-6]
        nonce = _nonce13(recv_counter, self.auth)
        payload = _ctr_crypt(key, body, nonce)
        recv_tag = _xor(tail[:4], _aes_ecb(key, _ctr_block(nonce, 0))[:4])
        plaintext = frame[:3] + payload
        expected_tag = _cbc_mac(key, plaintext, nonce)
        return plaintext, (0 if recv_tag == expected_tag else 1)


# ---------------------------------------------------------------------------
# Password generation (java.util.Random)
# ---------------------------------------------------------------------------

_JAVA_MASK = (1 << 48) - 1
_JAVA_MULT = 0x5DEECE66D
_JAVA_ADD = 0xB


class JavaRandom:
    """Faithful port of java.util.Random (48-bit truncated LCG)."""

    def __init__(self, seed: int):
        self._seed = (seed ^ _JAVA_MULT) & _JAVA_MASK

    def _next(self, bits: int) -> int:
        self._seed = (self._seed * _JAVA_MULT + _JAVA_ADD) & _JAVA_MASK
        return self._seed >> (48 - bits)

    def next_bytes(self, n: int) -> bytes:
        """Equivalent to Random.nextBytes: 4 bytes per nextInt(), little-end order."""
        out = bytearray(n)
        i = 0
        while i < n:
            rnd = self._next(32)
            for j in range(min(4, n - i)):
                out[i] = (rnd >> (8 * j)) & 0xFF
                i += 1
        return bytes(out)


def _as_java_int(x: int) -> int:
    x &= 0xFFFFFFFF
    return x - 0x1_00000000 if x >= 0x8000_0000 else x


def _as_java_long(x: int) -> int:
    x &= 0xFFFFFFFFFFFFFFFF
    return x - 0x1_0000000000000000 if x >= 0x8000_000000000000 else x


def generate_password(auth: bytes, time_ms: int | None = None) -> bytes:
    """16-byte session password = SHA256(JavaRandom(seed).nextBytes(16))[:16].

    seed = currentTimeMillis + sum(signed_byte(auth[i]) << ((i % 8) * 8)),
    computed with Java int/long overflow semantics.
    """
    if time_ms is None:
        time_ms = int(time.time() * 1000)
    acc = 0
    for i, b in enumerate(auth):
        sb = b if b < 128 else b - 256
        shift = ((i % 8) * 8) & 31  # Java `<<` on int masks the shift to 5 bits
        acc = _as_java_long(acc + _as_java_int(sb << shift))
    seed = _as_java_long(time_ms + acc)
    return hashlib.sha256(JavaRandom(seed).next_bytes(16)).digest()[:16]
