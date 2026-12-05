# Max G2 Unlock — Web Bluetooth version

A browser version of the tool: same verified Encryption2 crypto and register
logic as the Python CLI, running entirely client-side via the **Web Bluetooth**
API. No install, nothing leaves your device.

## Files

- `index.html` — the whole app (UI + protocol + BLE).
- `nbcrypto.js` — the crypto (AES-128, Encryption2 framing, password gen).
  Byte-for-byte parity with `g2unlock/crypto.py`, proven by `test_parity.mjs`.
- `test_parity.mjs` — `node web/test_parity.mjs` checks the JS crypto against
  reference vectors from the Python code (and AES against Node's own cipher).

## Requirements

- **Chrome or Edge** on desktop or Android. Web Bluetooth is **not** in
  Safari/iOS or Firefox.
- A **secure context**: `https://…` or `http://localhost`. It will **not** work
  opened as a `file://` page.

## Run it

Locally:

```bash
cd web
python -m http.server 8777
# open http://localhost:8777 in Chrome/Edge
```

Or host the three files on any static HTTPS host (e.g. GitHub Pages — enable
Pages for this repo and point it at `/web`).

## Use

1. **Verbindung** → *Verbinden & koppeln*. Pick your scooter in the browser's
   device chooser. On first pairing it will say **⚡ press the power button**;
   do so within ~60 s.
2. **Diagnose** → read-only dump of the speed/unlock registers. Do this first.
3. **Geschwindigkeit** → read the cap, then write a new one. Leave *Testlauf*
   ticked to see the exact frame without sending; untick to actually write.
   Every write reads the value back so you can see whether the ESC accepted it.
4. **Register (Experten)** → read/write any board:register directly.

Same caveats as the CLI: the write to `0x20:0xF1` may be gated by the firmware,
`0x73/0x74` scaling is unconfirmed, and V3Auth / app-bound units aren't
supported. See the top-level `README.md`.
