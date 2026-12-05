# g2unlock — Segway-Ninebot Max G2 BLE unlock tool

A cross-platform (Linux / macOS / Windows) command-line tool that talks to a
**Segway-Ninebot KickScooter Max G2** (sold as "G2 Max") over Bluetooth Low
Energy, authenticates with the scooter's *Encryption2* (gen2) handshake over
the **Nordic UART** service, and reads/writes the ESC registers that hold the
speed cap — so you can raise or remove the regional speed limit on a scooter
**you own**.

> **Read this first.** Raising the speed limit almost always makes the scooter
> **no longer road-legal** in your country, can **void the warranty**, and lets
> the scooter exceed the speed its brakes, tyres and frame were certified for.
> You are solely responsible for where and how you ride, and for any damage to
> the scooter. This tool is for lawful tinkering with your own hardware.

## Status / what's verified

| Thing | State |
|---|---|
| Encryption2 crypto (AES-CCM-shaped + handshake password) | **Verified offline** — round-trips, matches a JDK `Random` reference vector, CCM tamper detection works (`pytest`, `g2unlock selftest`). |
| Framing `5A A5`, board ids `ctrl=0x20 / ble=0x21 / bms=0x22` | Confirmed against a live Max G2 HCI capture. |
| `max_speed` register `0x20:0xF1` (u16 km/h) | Address confirmed by live **read** (returned 25 on a UK unit). **Whether the ESC accepts a write is unverified** — the tool always reads back so you can see the truth. |
| Per-mode caps `0x73 / 0x74` | Seen live but their **scaling/meaning is unconfirmed**. Exposed raw via `read-reg` / `write-reg`. |
| End-to-end on real hardware | **Not tested** — this was built without a scooter in reach. Expect to iterate with `diagnose`. |

## Install

```bash
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e .
```

On Linux you need BlueZ (`bluetoothd` running); macOS needs Bluetooth permission
for your terminal; Windows 10+ works out of the box.

## Use

```bash
# 0) prove the build is sane (no scooter needed)
g2unlock selftest

# 1) find your scooter (note its MAC and that it reports "authV2 ok")
g2unlock scan

# 2) authenticate and dump the speed/unlock registers.
#    First-time pairing will ask you to PRESS THE POWER BUTTON once.
g2unlock -a <MAC> diagnose

# 3) read the current cap
g2unlock -a <MAC> get-speed

# 4) raise it — shows the exact frame, asks to confirm, then reads back
g2unlock -a <MAC> set-speed 30
g2unlock -a <MAC> set-speed 30 --dry-run      # see the frame, send nothing

# 5) poke anything manually (board, register, little-endian hex data)
g2unlock -a <MAC> read-reg  0x20 0x73
g2unlock -a <MAC> write-reg 0x20 0xF1 1e00    # 0x001e = 30, little-endian
```

### Pairing (the power-button press) and reconnecting

The first time a given host pairs, the scooter requires the Encryption2
`SET_PWD` step to be confirmed by a **physical press of the power button** while
the tool retries for ~60 s. That password is then **saved** (CLI: `0600` file in
your config dir; web: `localStorage`) and reused automatically next time — no
button press needed.

- `--repair` forces a fresh pairing (rewrites the stored password; needs a
  button press). Use it if the scooter was re-paired elsewhere, e.g. with the
  Segway app. In the web UI this is the **„Neu koppeln erzwingen"** checkbox.
- `g2unlock -a <MAC> forget` deletes the saved pairing for that address
  (web UI: **„Kopplung vergessen"**).
- `--password <hex>` supplies a known password directly.

### Safety limits

`set-speed` refuses values ≤ 0 or above 45 km/h unless you pass `--force`
(the Max G2 motor tops out around there — a bigger number is almost always a
typo). Every write still prints the exact frame, asks for confirmation, and
reads the value back. The web UI applies the same checks.

### If the handshake is rejected

`PRE_COMM rejected` usually means one of:

- **Wrong serial.** The serial *is* the encryption key; the tool reads it from
  the GATT device name, but you can force it with `-s <SERIAL>` (the exact
  advertised name from `scan`).
- **A V3Auth unit** (`scan` shows `authV3 UNSUPPORTED`). Not supported here.
- **An app-bound "classic" unit** that needs a per-device key pulled from a phone
  backup. That key extraction is out of scope for this tool.

## Safety model

- Writes are **write-no-response** on the ESC; the tool **always reads the
  register back** and prints it so you can see whether the change actually took.
- Every write prints the full plaintext frame, and prompts for confirmation
  unless you pass `-y`. `--dry-run` stops before anything is transmitted.
- No "remove all limits" value is hard-coded — you choose the target number, so
  the tool can't silently push an unsafe setting.

## How it works (protocol sketch)

```
plaintext frame : [0x5A, 0xA5, LEN, 0x3E, target, cmd, index, *data]
on the wire     : [0x5A, 0xA5, LEN, <ciphertext>, tag(4), counter(2)]   (SN mode)
AES key         : SHA1( pad16(serial) || pad16(key2) )[:16]
handshake       : PRE_COMM(0x5B) -> SET_PWD(0x5C, button press) -> AUTH(0x5D)
speed cap       : read/write u16 at ctrl board 0x20, register 0xF1
```

See `g2unlock/crypto.py` and `g2unlock/protocol.py` for the byte-exact detail.

## Browser version (Web Bluetooth)

Prefer no install? `web/index.html` is the same tool as a web page — the
verified crypto runs client-side via Web Bluetooth (Chrome/Edge, desktop or
Android, over https or localhost). See [`web/README.md`](web/README.md).

```bash
cd web && python -m http.server 8777    # then open http://localhost:8777 in Chrome
node web/test_parity.mjs                 # proves the JS crypto == the Python crypto
```

## Layout

```
g2unlock/
  crypto.py      Encryption2 primitives (AES-CCM-shaped, password gen) — unit-tested
  protocol.py    framing + Max G2 board/register map (with confidence notes)
  transport.py   BLE scan / discovery / framed send+recv (bleak)
  client.py      connect + 3-phase handshake + register read/write
  cli.py         command-line interface
tests/
  test_crypto.py offline crypto + framing tests
web/
  index.html     browser app (Web Bluetooth) — UI + protocol + BLE
  nbcrypto.js    JS crypto, byte-for-byte parity with crypto.py
  test_parity.mjs  node parity test (JS vs Python vs Node's AES)
```

## Credits

The wire protocol and crypto were reverse-engineered by the e-scooter community.
This implementation was written from scratch from that documentation; it does not
ship any vendor code. Thanks in particular to the `Smosia/segway-ninebot-ble-cli`
project (Encryption2 client), the `BobMcGlobus/ha-ninebot` Max G2 capture, and the
`scooterhacking.org` protocol documentation.

## License

MIT. Provided as-is, with no warranty. Not affiliated with Segway or Ninebot.
