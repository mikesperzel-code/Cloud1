// Schlafwelle – Sensoren: Beschleunigung (Bewegung) und optional Mikrofon (Pegel).
// Es wird nichts aufgezeichnet: pro Sekunde bleiben nur zwei Zahlen übrig.

/**
 * Warum die Sensoren hier grundsätzlich gesperrt sind, oder null.
 * - 'insecure': Seite nicht über https geöffnet (z. B. als Datei) – Browser sperren dann Sensor und Mikrofon.
 * - 'framed': Seite läuft eingebettet, etwa in der Datei-Vorschau einer App.
 * - 'file': als lokale Datei geöffnet – Handys sperren Sensor und Mikrofon dann meistens.
 */
export function sensorBlockReason() {
  if (typeof window === 'undefined') return null;
  let framed = false;
  try {
    framed = window.self !== window.top;
  } catch {
    framed = true;
  }
  if (framed) return 'framed';
  if (!window.isSecureContext) return 'insecure';
  if (location.protocol === 'file:') return 'file';
  return null;
}

export class SensorHub {
  /**
   * @param {{useMic: boolean, audioCtx?: AudioContext, onSecond: (t:number, motion:number|null, sound:number|null) => void}} opts
   */
  constructor({ useMic, audioCtx, onSecond }) {
    this.useMic = useMic;
    this.audioCtx = audioCtx;
    this.onSecond = onSecond;
    this.motionEvents = 0;
    this.motionState = 'pending'; // pending | ok | denied | unsupported
    this.micState = useMic ? 'pending' : 'off'; // off | pending | ok | denied
    this._g = null;
    this._acc = { sumSq: 0, n: 0 };
    this._micMax = null;
    this._onMotion = this._onMotion.bind(this);
  }

  /** Muss direkt aus einem Klick heraus aufgerufen werden (iOS-Berechtigung). */
  async start() {
    const blocked = sensorBlockReason();
    // Erster Aufruf ohne vorheriges await, damit iOS den Klick als Auslöser erkennt.
    const permission =
      typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function'
        ? DeviceMotionEvent.requestPermission().catch(() => 'denied')
        : Promise.resolve(typeof DeviceMotionEvent !== 'undefined' ? 'granted' : 'unsupported');

    const result = await permission;
    if (result === 'granted') {
      window.addEventListener('devicemotion', this._onMotion);
      this.motionState = 'ok';
    } else if (blocked) {
      this.motionState = blocked;
    } else {
      this.motionState = result === 'unsupported' ? 'unsupported' : 'denied';
    }

    if (this.useMic) await this._startMic();

    this._tick = setInterval(() => this._flush(), 1000);
    this._check = setTimeout(() => {
      if (this.motionState === 'ok' && this.motionEvents === 0) this.motionState = blocked || 'unsupported';
    }, 4000);
  }

  async _startMic() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      this._ownCtx = !this.audioCtx ? ctx : null;
      this._src = ctx.createMediaStreamSource(this.stream);
      this._analyser = ctx.createAnalyser();
      this._analyser.fftSize = 2048;
      this._src.connect(this._analyser);
      const buf = new Float32Array(this._analyser.fftSize);
      this._micPoll = setInterval(() => {
        this._analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9);
        this._micMax = this._micMax == null ? db : Math.max(this._micMax, db);
      }, 100);
      this.micState = 'ok';
    } catch {
      this.micState = sensorBlockReason() || 'denied';
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    }
  }

  _onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    this.motionEvents++;
    if (!this._g) {
      this._g = { x: a.x, y: a.y, z: a.z };
      return;
    }
    // Hochpass: langsam folgende Schwerkraft-Schätzung abziehen, übrig bleibt Bewegung.
    const g = this._g;
    g.x += 0.1 * (a.x - g.x);
    g.y += 0.1 * (a.y - g.y);
    g.z += 0.1 * (a.z - g.z);
    const lx = a.x - g.x;
    const ly = a.y - g.y;
    const lz = a.z - g.z;
    this._acc.sumSq += lx * lx + ly * ly + lz * lz;
    this._acc.n++;
  }

  _flush() {
    const motion = this._acc.n ? Math.sqrt(this._acc.sumSq / this._acc.n) : null;
    this._acc = { sumSq: 0, n: 0 };
    const sound = this._micMax;
    this._micMax = null;
    this.onSecond(Date.now(), motion, sound);
  }

  stopMic() {
    clearInterval(this._micPoll);
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this._src) this._src.disconnect();
    if (this._ownCtx) this._ownCtx.close();
    this.stream = this._src = this._analyser = this._ownCtx = null;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  }

  stop() {
    clearInterval(this._tick);
    clearTimeout(this._check);
    window.removeEventListener('devicemotion', this._onMotion);
    this.stopMic();
  }
}
