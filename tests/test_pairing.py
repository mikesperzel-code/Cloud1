"""Tests for pairing-password persistence (save/load/forget)."""

import os
import stat
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from g2unlock import client  # noqa: E402


def test_save_load_forget_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    addr = "AA:BB:CC:DD:EE:FF"
    assert client.load_pairing(addr) is None

    client.save_pairing(addr, "00112233445566778899aabbccddeeff")
    assert client.load_pairing(addr) == bytes.fromhex("00112233445566778899aabbccddeeff")

    # address lookup is case-insensitive
    assert client.load_pairing(addr.lower()) == client.load_pairing(addr)

    assert client.forget_pairing(addr) is True
    assert client.load_pairing(addr) is None
    assert client.forget_pairing(addr) is False  # already gone


def test_pairing_file_is_private(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    client.save_pairing("11:22:33:44:55:66", "ab" * 16)
    path = client._pairing_path()
    mode = stat.S_IMODE(os.stat(path).st_mode)
    # no group/other access (0600); skip the check on platforms without POSIX perms
    if os.name == "posix":
        assert mode & (stat.S_IRWXG | stat.S_IRWXO) == 0


def test_corrupt_file_is_ignored(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    os.makedirs(tmp_path / "g2unlock", exist_ok=True)
    (tmp_path / "g2unlock" / "pairings.json").write_text("{not json")
    assert client.load_pairing("x") is None  # does not raise
