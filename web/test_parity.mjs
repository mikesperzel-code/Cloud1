// Parity test: JS crypto must match the verified Python implementation
// byte-for-byte. Run: node web/test_parity.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
const require = createRequire(import.meta.url);
const NB = require("./nbcrypto.js");

// Reference vectors produced by g2unlock/crypto.py (see commit history).
const REF = {
  AES_ECB:     "07feef74e1d5036e900eee118e949293",
  DERIVE_null: "46e5003041635356a9624ef8db0428c6",
  DERIVE_fw:   "1af083efb97dd612fbc8dad97a93d4ff",
  NONSN:       "5aa5002f2fc38a000045ff0000",
  SN:          "5aa502ac09bc164e8f92beb1900002",
  PWD:         "37f12643761c539457d89f709b3d3834",
};

// G2 Max plaintext frame builders (mirror protocol.py).
const frame = (target, cmd, index, data = new Uint8Array()) =>
  NB.concat(Uint8Array.of(0x5a, 0xa5, data.length, 0x3e, target, cmd, index), NB.u8(data));
const preComm = () => frame(0x21, 0x5b, 0x00);
const writeNr = (target, addr, data) => frame(target, 0x03, addr, data);
const u16le = (v) => Uint8Array.of(v & 0xff, (v >> 8) & 0xff);

let fails = 0;
const check = (name, got, want) => {
  const ok = got === want;
  if (!ok) fails++;
  console.log(`  ${ok ? "OK  " : "FAIL"} ${name}${ok ? "" : `\n        got  ${got}\n        want ${want}`}`);
};

(async () => {
  // 0) AES block vs Node's own aes-128-ecb (independent oracle).
  const key = NB.fromHex("000102030405060708090a0b0c0d0e0f");
  const blk = NB.fromHex("101112131415161718191a1b1c1d1e1f");
  const nodeAes = (() => { const c = crypto.createCipheriv("aes-128-ecb", key, null); c.setAutoPadding(false); return Buffer.concat([c.update(blk), c.final()]); })();
  check("aesEcb vs node", NB.hex(NB.aesEcb(key, blk)), nodeAes.toString("hex"));
  check("aesEcb vs python", NB.hex(NB.aesEcb(key, blk)), REF.AES_ECB);

  // 1) key derivation
  check("derive(serial, null)", NB.hex(await NB.deriveKey(NB.strBytes("TESTSERIAL0001"), null)), REF.DERIVE_null);
  check("derive(serial, FW)", NB.hex(await NB.deriveKey(NB.strBytes("TESTSERIAL0001"), NB.FW_DATA)), REF.DERIVE_fw);

  // 2) non-SN PRE_COMM frame (gen2)
  const c = new NB.NbCrypto(NB.FW_DATA);
  await c.setKey(NB.strBytes("TESTSERIAL0001"), NB.FW_DATA);
  check("non-SN encrypt", NB.hex(c.encrypt(preComm())), REF.NONSN);

  // 3) SN write frame (counter -> 2)
  const a = new NB.NbCrypto(NB.ZERO16);
  await a.setKey(NB.strBytes("S"), Uint8Array.from({ length: 16 }, (_, i) => i));
  a.setAuthParam(Uint8Array.from({ length: 16 }, (_, i) => i));
  a.startSn();
  check("SN encrypt", NB.hex(a.encrypt(writeNr(0x20, 0xf1, u16le(25)))), REF.SN);

  // 4) password generation (fixed time)
  const auth = Uint8Array.from({ length: 16 }, (_, i) => i);
  check("generatePassword", NB.hex(await NB.generatePassword(auth, 1700000000000)), REF.PWD);

  // 5) round-trip decrypt
  const pt = writeNr(0x20, 0xf1, u16le(25));
  const e1 = new NB.NbCrypto(NB.ZERO16); await e1.setKey(NB.strBytes("S"), auth); e1.setAuthParam(auth); e1.startSn();
  const d1 = new NB.NbCrypto(NB.ZERO16); await d1.setKey(NB.strBytes("S"), auth); d1.setAuthParam(auth); d1.startSn();
  const [p, r] = d1.decrypt(e1.encrypt(pt));
  check("SN round-trip", `${NB.hex(p)}:${r}`, `${NB.hex(pt)}:0`);

  console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PARITY CHECKS PASS");
  process.exit(fails ? 1 : 0);
})();
