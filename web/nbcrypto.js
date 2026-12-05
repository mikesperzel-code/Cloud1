/*
 * nbcrypto.js — Ninebot "Encryption2" (gen2) crypto for the Max G2, in the
 * browser (and Node, for testing). Byte-for-byte port of g2unlock/crypto.py.
 *
 * Web Crypto exposes no raw single-block AES-ECB, so AES-128 is bundled here
 * (encrypt-only — CTR and CBC-MAC never need the inverse cipher). SHA-1 and
 * SHA-256 use the platform crypto.subtle. Everything runs locally; nothing is
 * sent anywhere.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  else root.NB = mod;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const subtle = (globalThis.crypto && globalThis.crypto.subtle) || null;

  // ---- byte helpers -------------------------------------------------------
  const u8 = (a) => a instanceof Uint8Array ? a : Uint8Array.from(a);
  const concat = (...arrs) => {
    const n = arrs.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(n);
    let o = 0;
    for (const a of arrs) { out.set(a, o); o += a.length; }
    return out;
  };
  const xor = (a, b) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ^ b[i]; return o; };
  const pad16 = (a) => { const o = new Uint8Array(16); o.set(a.subarray(0, 16)); return o; };
  const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  const fromHex = (s) => { const o = new Uint8Array(s.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16); return o; };
  const strBytes = (s) => new TextEncoder().encode(s);

  // ---- AES-128 (encrypt only) --------------------------------------------
  const xtime = (a) => ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
  const mul2 = xtime;
  const mul3 = (a) => xtime(a) ^ a;

  // S-box computed from the GF(2^8) inverse + affine transform (self-checking
  // via the test vectors; avoids a 256-entry transcription error).
  const SBOX = (() => {
    const exp = new Uint8Array(256), log = new Uint8Array(256);
    let p = 1;
    for (let i = 0; i < 256; i++) { exp[i] = p; log[p] = i; p ^= xtime(p); }
    const inv = (a) => a === 0 ? 0 : exp[(255 - log[a]) % 255];
    const rotl8 = (x, n) => ((x << n) | (x >> (8 - n))) & 0xff;
    const box = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      const s = inv(i);
      box[i] = s ^ rotl8(s, 1) ^ rotl8(s, 2) ^ rotl8(s, 3) ^ rotl8(s, 4) ^ 0x63;
    }
    return box;
  })();

  function keyExpansion(key) {
    const Nk = 4, Nr = 10, Nb = 4;
    const w = new Uint8Array(16 * (Nr + 1));
    w.set(key.subarray(0, 16));
    let rcon = 1;
    for (let i = Nk; i < Nb * (Nr + 1); i++) {
      let a = w[(i - 1) * 4], b = w[(i - 1) * 4 + 1], c = w[(i - 1) * 4 + 2], d = w[(i - 1) * 4 + 3];
      if (i % Nk === 0) {
        [a, b, c, d] = [SBOX[b], SBOX[c], SBOX[d], SBOX[a]]; // RotWord + SubWord
        a ^= rcon;
        rcon = xtime(rcon);
      }
      w[i * 4]     = w[(i - Nk) * 4]     ^ a;
      w[i * 4 + 1] = w[(i - Nk) * 4 + 1] ^ b;
      w[i * 4 + 2] = w[(i - Nk) * 4 + 2] ^ c;
      w[i * 4 + 3] = w[(i - Nk) * 4 + 3] ^ d;
    }
    return w;
  }

  function aesEcb(key, block) {
    const w = keyExpansion(key);
    const s = Uint8Array.from(block.subarray(0, 16));
    const addRK = (r) => { for (let i = 0; i < 16; i++) s[i] ^= w[r * 16 + i]; };
    const subBytes = () => { for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]]; };
    const shiftRows = () => {
      let t, u;
      t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
      t = s[2]; u = s[6]; s[2] = s[10]; s[6] = s[14]; s[10] = t; s[14] = u;
      t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    };
    const mixColumns = () => {
      for (let c = 0; c < 4; c++) {
        const i = 4 * c, a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        s[i]     = mul2(a0) ^ mul3(a1) ^ a2 ^ a3;
        s[i + 1] = a0 ^ mul2(a1) ^ mul3(a2) ^ a3;
        s[i + 2] = a0 ^ a1 ^ mul2(a2) ^ mul3(a3);
        s[i + 3] = mul3(a0) ^ a1 ^ a2 ^ mul2(a3);
      }
    };
    addRK(0);
    for (let r = 1; r < 10; r++) { subBytes(); shiftRows(); mixColumns(); addRK(r); }
    subBytes(); shiftRows(); addRK(10);
    return s;
  }

  // ---- hashes (async via subtle) -----------------------------------------
  async function sha(alg, data) { return new Uint8Array(await subtle.digest(alg, data)); }
  async function deriveKey(key1, key2) {
    const k1 = pad16(u8(key1));
    const k2 = (key2 && key2.length) ? pad16(u8(key2)) : new Uint8Array(16);
    return (await sha("SHA-1", concat(k1, k2))).subarray(0, 16);
  }

  // ---- CCM-shaped building blocks ----------------------------------------
  const FW_DATA = fromHex("97cfb8028441 43de 56002b3b34780a5d".replace(/ /g, ""));
  const ZERO16 = new Uint8Array(16);

  const nonce13 = (counter, auth) => {
    const o = new Uint8Array(13);
    o[0] = (counter >>> 24) & 0xff; o[1] = (counter >>> 16) & 0xff;
    o[2] = (counter >>> 8) & 0xff; o[3] = counter & 0xff;
    o.set(auth.subarray(0, 8), 4);
    return o; // last byte already 0
  };
  const ctrBlock = (nonce, i) => concat(Uint8Array.of(0x01), nonce, Uint8Array.of(0x00, i & 0xff));
  const macB0 = (nonce, plen) => concat(Uint8Array.of(0x59), nonce, Uint8Array.of(0x00, plen & 0xff));

  function cbcMac(key, plaintext, nonce) {
    const payload = plaintext.subarray(3);
    let x = aesEcb(key, macB0(nonce, payload.length));
    x = aesEcb(key, xor(x, pad16(plaintext.subarray(0, 3))));
    for (let off = 0; off < payload.length; off += 16) x = aesEcb(key, xor(x, pad16(payload.subarray(off, off + 16))));
    return x.subarray(0, 4);
  }
  function ctrCrypt(key, data, nonce) {
    const out = new Uint8Array(data.length);
    let n = 1;
    for (let off = 0; off < data.length; off += 16, n++) {
      const ks = aesEcb(key, ctrBlock(nonce, n));
      const len = Math.min(16, data.length - off);
      for (let j = 0; j < len; j++) out[off + j] = data[off + j] ^ ks[j];
    }
    return out;
  }

  // ---- stateful context ---------------------------------------------------
  class NbCrypto {
    constructor(ecbInput) { this.auth = ZERO16; this.counter = 0; this.ecbInput = pad16(u8(ecbInput || ZERO16)); this.aesKey = null; }
    async setKey(key1, key2) { this.aesKey = await deriveKey(u8(key1), key2 ? u8(key2) : null); }
    setAuthParam(auth) { this.auth = pad16(u8(auth)); }
    startSn() { this.counter = 1; }
    resetSn() { this.counter = 0; }

    encrypt(pt) {
      pt = u8(pt);
      return this.counter > 0 ? this._encSn(pt) : this._encNonSn(pt);
    }
    _encNonSn(pt) {
      const payload = pt.subarray(3);
      let sum = 0; for (const b of payload) sum += b;
      const csum = (~sum) & 0xffff;
      const ks = aesEcb(this.aesKey, this.ecbInput);
      const enc = new Uint8Array(payload.length);
      for (let off = 0; off < payload.length; off += 16)
        for (let j = 0; j < Math.min(16, payload.length - off); j++) enc[off + j] = payload[off + j] ^ ks[j];
      return concat(pt.subarray(0, 3), enc, Uint8Array.of(0, 0, csum & 0xff, (csum >> 8) & 0xff, 0, 0));
    }
    _encSn(pt) {
      this.counter += 1;
      const nonce = nonce13(this.counter, this.auth);
      const tag = cbcMac(this.aesKey, pt, nonce);
      const ct = ctrCrypt(this.aesKey, pt.subarray(3), nonce);
      const encTag = xor(tag, aesEcb(this.aesKey, ctrBlock(nonce, 0)).subarray(0, 4));
      return concat(pt.subarray(0, 3), ct, encTag, Uint8Array.of((this.counter >> 8) & 0xff, this.counter & 0xff));
    }
    decrypt(frame) {
      frame = u8(frame);
      const tail = frame.subarray(frame.length - 6);
      const recv = (tail[4] << 8) | tail[5];
      return recv > 0 ? this._decSn(frame, tail, recv) : this._decNonSn(frame, tail);
    }
    _decNonSn(frame, tail) {
      const body = frame.subarray(3, frame.length - 6);
      const ks = aesEcb(this.aesKey, this.ecbInput);
      const dec = new Uint8Array(body.length);
      for (let off = 0; off < body.length; off += 16)
        for (let j = 0; j < Math.min(16, body.length - off); j++) dec[off + j] = body[off + j] ^ ks[j];
      const pt = concat(frame.subarray(0, 3), dec);
      let sum = 0; for (const b of pt.subarray(3)) sum += b;
      const expected = (~sum) & 0xffff;
      return [pt, expected === (tail[2] | (tail[3] << 8)) ? 0 : 1];
    }
    _decSn(frame, tail, recv) {
      const body = frame.subarray(3, frame.length - 6);
      const nonce = nonce13(recv, this.auth);
      const payload = ctrCrypt(this.aesKey, body, nonce);
      const recvTag = xor(tail.subarray(0, 4), aesEcb(this.aesKey, ctrBlock(nonce, 0)).subarray(0, 4));
      const pt = concat(frame.subarray(0, 3), payload);
      const ok = hex(recvTag) === hex(cbcMac(this.aesKey, pt, nonce));
      return [pt, ok ? 0 : 1];
    }
  }

  // ---- java.util.Random + password gen -----------------------------------
  const MASK48 = (1n << 48n) - 1n, MULT = 0x5DEECE66Dn, ADD = 0xBn;
  class JavaRandom {
    constructor(seed) { this.seed = (seed ^ MULT) & MASK48; }
    next(bits) { this.seed = (this.seed * MULT + ADD) & MASK48; return Number(this.seed >> BigInt(48 - bits)); }
    nextBytes(n) {
      const out = new Uint8Array(n);
      let i = 0;
      while (i < n) { const r = this.next(32) >>> 0; const cnt = Math.min(4, n - i); for (let j = 0; j < cnt; j++) out[i++] = (r >>> (8 * j)) & 0xff; }
      return out;
    }
  }
  const asInt = (x) => { x &= 0xFFFFFFFFn; return x >= 0x80000000n ? x - 0x100000000n : x; };
  const asLong = (x) => { x &= 0xFFFFFFFFFFFFFFFFn; return x >= 0x8000000000000000n ? x - 0x10000000000000000n : x; };

  async function generatePassword(auth, timeMs) {
    if (timeMs == null) timeMs = Date.now();
    let acc = 0n;
    for (let i = 0; i < auth.length; i++) {
      const sb = BigInt(auth[i] < 128 ? auth[i] : auth[i] - 256);
      const shift = BigInt(((i % 8) * 8) & 31);
      acc = asLong(acc + asInt(sb << shift));
    }
    const seed = asLong(BigInt(timeMs) + acc);
    return (await sha("SHA-256", new JavaRandom(seed).nextBytes(16))).subarray(0, 16);
  }

  return {
    FW_DATA, ZERO16, NbCrypto, deriveKey, generatePassword, JavaRandom,
    aesEcb, u8, hex, fromHex, concat, strBytes,
  };
});
