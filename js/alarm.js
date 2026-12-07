// Schlafwelle – Wecktöne, live erzeugt mit der Web Audio API (keine Audiodateien nötig).
// Die Lautstärke steigt langsam an, damit das Aufwachen sanft bleibt.

export const TONES = {
  glocken: 'Glocken',
  voegel: 'Vögel',
  klassisch: 'Klassisch',
};

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export class AlarmSound {
  constructor() {
    this.ctx = null;
    this.ringing = false;
  }

  /** Im Klick aufrufen: schaltet Audio frei (iOS) und hält den Audio-Kontext wach. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (navigator.audioSession && navigator.audioSession.type !== 'play-and-record') {
      navigator.audioSession.type = 'playback'; // iOS: auch im Lautlos-Modus hörbar
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const blip = this.ctx.createBufferSource();
    blip.buffer = this.ctx.createBuffer(1, 1, 22050);
    blip.connect(this.ctx.destination);
    blip.start(0);
    return this.ctx;
  }

  /** Unhörbarer Dauerton, damit der Browser den Audio-Kontext nachts nicht schlafen legt. */
  keepAlive(on) {
    if (!this.ctx) return;
    if (on && !this._silent) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      g.gain.value = 0.00001;
      osc.frequency.value = 40;
      osc.connect(g).connect(this.ctx.destination);
      osc.start();
      this._silent = osc;
    } else if (!on && this._silent) {
      this._silent.stop();
      this._silent = null;
    }
  }

  start(tone = 'glocken', rampSec = 60, { maxGain = 0.9, startGain = 0.04 } = {}) {
    this.stop();
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.master = ctx.createGain();
    this.master.gain.setValueAtTime(startGain, now);
    this.master.gain.exponentialRampToValueAtTime(maxGain, now + Math.max(1, rampSec));
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.ringing = true;
    this.tone = tone;
    const pattern = PATTERNS[tone] || PATTERNS.glocken;
    let next = now + 0.05;
    const schedule = () => {
      while (next < ctx.currentTime + 1.5) next += pattern(ctx, this.master, next);
    };
    schedule();
    this._loop = setInterval(schedule, 400);
    if (navigator.vibrate) {
      const buzz = () => navigator.vibrate([500, 250, 500]);
      buzz();
      this._vib = setInterval(buzz, 2500);
    }
  }

  stop() {
    clearInterval(this._loop);
    clearInterval(this._vib);
    if (navigator.vibrate) navigator.vibrate(0);
    if (this.master && this.ctx) {
      const m = this.master;
      const t = this.ctx.currentTime;
      m.gain.cancelScheduledValues(t);
      m.gain.setValueAtTime(m.gain.value, t);
      m.gain.linearRampToValueAtTime(0, t + 0.15);
      setTimeout(() => m.disconnect(), 300);
    }
    this.master = null;
    this.ringing = false;
  }

  preview(tone) {
    this.start(tone, 0.5, { maxGain: 0.5, startGain: 0.5 });
    clearTimeout(this._previewEnd);
    this._previewEnd = setTimeout(() => this.stop(), 4200);
  }
}

function bell(ctx, out, t, f, gain = 0.35) {
  // Glocken-Teiltöne sind leicht unharmonisch; das macht den Klang weich und klar.
  [
    [1, 1, 2.6],
    [2, 0.45, 1.6],
    [2.76, 0.3, 1.1],
    [5.4, 0.12, 0.6],
  ].forEach(([mult, g, decay]) => {
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    o.frequency.value = f * mult;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(gain * g, t + 0.01);
    v.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(v).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  });
}

function chirp(ctx, out, t, f0, f1, dur, gain = 0.18) {
  const o = ctx.createOscillator();
  const v = ctx.createGain();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  v.gain.setValueAtTime(0, t);
  v.gain.linearRampToValueAtTime(gain, t + dur * 0.2);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Jedes Muster plant eine Phrase ab Zeitpunkt t und gibt ihre Länge in Sekunden zurück.
const PATTERNS = {
  glocken(ctx, out, t) {
    const seq = [0, 2, 4, 3, 5, 4, 2, 3];
    const start = Math.floor(Math.random() * 3);
    for (let k = 0; k < 4; k++) bell(ctx, out, t + k * 0.42, PENTA[seq[(start + k) % seq.length]]);
    return 3.2;
  },
  voegel(ctx, out, t) {
    const n = 3 + Math.floor(Math.random() * 3);
    const base = 2400 + Math.random() * 900;
    for (let k = 0; k < n; k++) {
      const s = t + k * 0.16;
      chirp(ctx, out, s, base, base * 1.45, 0.07);
      chirp(ctx, out, s + 0.075, base * 1.4, base * 1.1, 0.06, 0.12);
    }
    return 1.1 + Math.random() * 1.4;
  },
  klassisch(ctx, out, t) {
    for (let k = 0; k < 4; k++) {
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = 880;
      v.gain.setValueAtTime(0, t + k * 0.2);
      v.gain.linearRampToValueAtTime(0.4, t + k * 0.2 + 0.01);
      v.gain.setValueAtTime(0.4, t + k * 0.2 + 0.1);
      v.gain.linearRampToValueAtTime(0, t + k * 0.2 + 0.12);
      o.connect(v).connect(out);
      o.start(t + k * 0.2);
      o.stop(t + k * 0.2 + 0.14);
    }
    return 1.5;
  },
};
