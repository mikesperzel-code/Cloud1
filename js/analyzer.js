// Schlafwelle – Schlafphasen-Schätzung aus Bewegung (Aktigraphie) und optional Geräuschen.
//
// Grundidee: Ein Handy auf der Matratze spürt jede Körperbewegung. Bewegungen
// treten vor allem im Leichtschlaf und an den Übergängen zwischen zwei
// Schlafzyklen auf; im Tiefschlaf (und im REM-Schlaf) liegt man fast reglos.
// Der Analyzer fasst die Sekundenwerte zu Minuten-Epochen zusammen, schätzt
// daraus die Phase und entscheidet im Weckfenster, ob jetzt ein guter Moment
// zum Wecken ist.
//
// Dieses Modul ist bewusst frei von Browser-APIs, damit es in Node getestet
// werden kann.

export const EPOCH_MS = 60_000;
export const ONSET_STILL = 10; // ruhige Minuten am Stück, ab denen man als eingeschlafen gilt
export const DEEP_AFTER = 10; // live: so viele ruhige Minuten, dann "tief"
export const LONG_STILL = 15; // ruhige Strecke, die einem Tief-/REM-Block entspricht
export const DEEP_LEAD = 8; // so lange nach der letzten Bewegung gilt man noch als leicht schlafend
export const AWAKE_SECS = 12; // Bewegungssekunden pro Minute, die "wach" bedeuten
export const PRED_TOL_MS = 15 * 60_000; // Toleranz um ein vorhergesagtes Zyklusende
export const DEFAULT_CYCLE_MIN = 90;
export const MIN_CYCLE_GAP = 70; // Schlafzyklen sind selten kürzer; dichtere Bewegungen gehören zum selben Wechsel
export const DEFAULT_LATENCY_MIN = 15;

export const SENSITIVITY = {
  low: { k: 4.0, minDelta: 0.03, strong: 6, soundDb: 15 },
  medium: { k: 3.0, minDelta: 0.018, strong: 4, soundDb: 12 },
  high: { k: 2.2, minDelta: 0.01, strong: 2, soundDb: 9 },
};

export function percentile(values, p) {
  if (!values.length) return NaN;
  const s = Array.from(values).sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

export const median = (values) => percentile(values, 0.5);

/** Hat sich in dieser Minute jemand bewegt? Einzelne winzige Ausschläge zählen nicht. */
export function isMoved(e) {
  return (e.m >= 1 && e.a >= 0.3) || e.sb >= 1;
}

function awakeAt(epochs, i, causal) {
  if (epochs[i].m >= AWAKE_SECS) return true;
  const from = Math.max(0, causal ? i - 2 : i - 1);
  const to = Math.min(epochs.length - 1, causal ? i : i + 1);
  let sum = 0;
  for (let k = from; k <= to; k++) sum += epochs[k].m;
  return sum >= 2 * AWAKE_SECS;
}

/** Ruhiges Fenster zum Einschlafen: beginnt ruhig, höchstens eine kleine Bewegung, nie wach. */
function quietWindow(epochs, from, len, causal) {
  if (from < 0 || from + len > epochs.length || isMoved(epochs[from])) return false;
  let moves = 0;
  for (let k = from; k < from + len; k++) {
    if (awakeAt(epochs, k, causal)) return false;
    if (isMoved(epochs[k])) moves++;
  }
  return moves <= 1;
}

/**
 * Zyklusgrenzen aus Einschlafzeitpunkt und Bewegungen nach langer Ruhe. Liegen zwei
 * solche Bewegungen dicht beieinander, gehören sie zum selben Zykluswechsel.
 */
export function cycleBoundaries(markIdx, minGap = MIN_CYCLE_GAP) {
  const kept = [];
  for (const m of markIdx) if (!kept.length || m - kept[kept.length - 1] >= minGap) kept.push(m);
  return kept;
}

/** Median der Zykluslängen, gemischt mit dem persönlichen Vorwissen. */
export function estimateCycleMin(markIdx, prior = DEFAULT_CYCLE_MIN) {
  const b = cycleBoundaries(markIdx);
  const intervals = [];
  for (let k = 1; k < b.length; k++) {
    const d = b[k] - b[k - 1];
    if (d >= 60 && d <= 130) intervals.push(d);
  }
  if (!intervals.length) return prior;
  const w = Math.min(intervals.length / 3, 1) * 0.7;
  return Math.round(median(intervals) * w + prior * (1 - w));
}

export class SleepAnalyzer {
  constructor({ start, sensitivity = 'medium', priorCycleMin = DEFAULT_CYCLE_MIN } = {}) {
    this.start = start;
    this.sensKey = SENSITIVITY[sensitivity] ? sensitivity : 'medium';
    this.sens = SENSITIVITY[this.sensKey];
    this.priorCycleMin = priorCycleMin;
    this.epochs = [];
    this.livePhases = [];
    this.floorHist = [];
    this.soundFloorHist = [];
    this.floor = null;
    this.soundFloor = null;
    this.stillStreak = 0;
    this.onset = null; // Epochen-Index des Einschlafens
    this.arousals = []; // Epochen-Indizes: Bewegung nach langer Ruhe = Zyklusende
    this.moveSecs = []; // Zeitstempel der Bewegungssekunden (letzte 15 Min)
    this.lastLevel = 0; // letzte Bewegung relativ zur Schwelle (für die Live-Anzeige)
    this._newEpoch(start);
  }

  static restore(snap) {
    const a = new SleepAnalyzer(snap);
    a.floorHist = snap.floorHist || [];
    a.soundFloorHist = snap.soundFloorHist || [];
    a.floor = a.floorHist.length ? percentile(a.floorHist, 0.25) : null;
    a.soundFloor = a.soundFloorHist.length ? percentile(a.soundFloorHist, 0.25) : null;
    for (const e of snap.epochs || []) a._pushEpoch(e);
    a._newEpoch(a.start + a.epochs.length * EPOCH_MS);
    return a;
  }

  snapshot() {
    return {
      start: this.start,
      sensitivity: this.sensKey,
      priorCycleMin: this.priorCycleMin,
      epochs: this.epochs,
      floorHist: this.floorHist,
      soundFloorHist: this.soundFloorHist,
    };
  }

  _newEpoch(t) {
    this.cur = { t, motion: [], sound: [], m: 0, a: 0, onsets: 0, loud: false };
  }

  get motionThreshold() {
    let f = this.floor;
    if (f == null && this.cur.motion.length >= 5) f = percentile(this.cur.motion, 0.25);
    if (f == null) return null;
    return Math.max(f * this.sens.k, f + this.sens.minDelta);
  }

  get soundThreshold() {
    let f = this.soundFloor;
    if (f == null && this.cur.sound.length >= 5) f = percentile(this.cur.sound, 0.25);
    return f == null ? null : f + this.sens.soundDb;
  }

  /**
   * Eine Sekunde Messdaten verarbeiten.
   * @param {number} t Zeitstempel (ms)
   * @param {number|null} motion RMS der hochpassgefilterten Beschleunigung (m/s²)
   * @param {number|null} sound Pegel in dBFS
   * @returns {object[]} in diesem Schritt abgeschlossene Epochen
   */
  addSecond(t, motion, sound = null) {
    const closed = [];
    while (t >= this.cur.t + EPOCH_MS) closed.push(this._closeEpoch());

    const hasMotion = motion != null && Number.isFinite(motion);
    if (hasMotion) {
      const thr = this.motionThreshold;
      this.cur.motion.push(motion);
      this.lastLevel = thr ? motion / thr : 0;
      if (thr != null && motion > thr) {
        this.cur.m++;
        this.cur.a += Math.min(motion / thr - 1, 10);
        this.moveSecs.push(t);
      }
    }
    if (sound != null && Number.isFinite(sound)) {
      const thr = this.soundThreshold;
      this.cur.sound.push(sound);
      const loud = thr != null && sound > thr;
      if (loud && !this.cur.loud) {
        this.cur.onsets++;
        const prev = this.epochs[this.epochs.length - 1];
        // Ohne Bewegungssensor zählt ein Geräusch (Rascheln) als Bewegung – außer beim Schnarchen.
        if (!hasMotion && !(prev && prev.sn)) this.moveSecs.push(t);
      }
      this.cur.loud = loud;
    }

    const cutoff = t - 15 * 60_000;
    while (this.moveSecs.length && this.moveSecs[0] <= cutoff) this.moveSecs.shift();
    return closed;
  }

  _closeEpoch() {
    const c = this.cur;
    if (c.motion.length >= 20) {
      this.floorHist.push(median(c.motion));
      if (this.floorHist.length > 90) this.floorHist.shift();
      this.floor = percentile(this.floorHist, 0.25);
    }
    if (c.sound.length >= 20) {
      this.soundFloorHist.push(median(c.sound));
      if (this.soundFloorHist.length > 90) this.soundFloorHist.shift();
      this.soundFloor = percentile(this.soundFloorHist, 0.25);
    }
    // Viele regelmäßige laute Momente pro Minute = Schnarchen, kein Hinweis auf Bewegung.
    const sn = c.onsets >= 6 ? 1 : 0;
    const e = {
      t: c.t,
      m: c.m,
      a: Math.round(c.a * 100) / 100,
      sb: sn ? 0 : Math.min(c.onsets, 5),
      sn,
      g: c.motion.length === 0 && c.sound.length === 0 ? 1 : 0,
    };
    this._pushEpoch(e);
    this._newEpoch(c.t + EPOCH_MS);
    return e;
  }

  _pushEpoch(e) {
    const i = this.epochs.length;
    this.epochs.push(e);
    if (isMoved(e)) {
      if (this.onset != null && this.stillStreak >= LONG_STILL) this.arousals.push(i);
      this.stillStreak = 0;
    } else {
      this.stillStreak++;
    }
    if (this.onset == null && quietWindow(this.epochs, i - ONSET_STILL + 1, ONSET_STILL, true)) {
      this.onset = i - ONSET_STILL + 1;
    }
    this.livePhases.push(this._livePhase(i));
  }

  _livePhase(i) {
    if (awakeAt(this.epochs, i, true)) return 'w';
    if (this.onset == null) return 'w';
    if (this.stillStreak >= DEEP_AFTER && i - this.onset >= 15) return 'd';
    return 'l';
  }

  get currentPhase() {
    return this.livePhases[this.livePhases.length - 1] || 'w';
  }

  get onsetTime() {
    return this.onset == null ? null : this.epochs[this.onset].t;
  }

  cycleMinutes() {
    if (this.onset == null) return this.priorCycleMin;
    return estimateCycleMin([this.onset, ...this.arousals], this.priorCycleMin);
  }

  /** Nächstes vorhergesagtes Zyklusende (ms) ab dem letzten erkannten Zyklusbeginn. */
  nextCycleEnd(now) {
    if (this.onset == null) return null;
    const b = cycleBoundaries([this.onset, ...this.arousals]);
    const anchorIdx = b[b.length - 1];
    const anchor = this.epochs[anchorIdx].t;
    const cyc = this.cycleMinutes() * 60_000;
    const n = Math.max(1, Math.round((now - anchor) / cyc));
    return anchor + n * cyc;
  }

  inPredictedLightWindow(now) {
    const end = this.nextCycleEnd(now);
    return end != null && Math.abs(now - end) <= PRED_TOL_MS;
  }

  /**
   * Soll jetzt geweckt werden?
   * - Weckzeit erreicht → immer (Sicherheitsnetz).
   * - Im Fenster: nur bei Bewegung UND einem zweiten Hinweis auf Leichtschlaf
   *   (kräftige Bewegung, mehrere Bewegungen in kurzer Zeit oder vorhergesagtes Zyklusende).
   */
  wakeDecision(now, { alarm, windowStart }) {
    if (now >= alarm) return { wake: true, reason: 'deadline' };
    if (now < windowStart) return { wake: false };
    let recent = 0;
    let earlier = false;
    for (const t of this.moveSecs) {
      if (t > now - 60_000) recent++;
      else if (t > now - 10 * 60_000 && t <= now - 90_000) earlier = true;
    }
    if (!recent) return { wake: false };
    if (recent >= AWAKE_SECS) return { wake: true, reason: 'awake' };
    if (this.onset == null) return recent >= 2 ? { wake: true, reason: 'awake' } : { wake: false };
    const strong = recent >= this.sens.strong;
    if (strong || earlier || this.inPredictedLightWindow(now)) return { wake: true, reason: 'light' };
    return { wake: false };
  }
}

/**
 * Nachträgliche Auswertung einer ganzen Nacht. Anders als die Live-Schätzung
 * darf sie in die "Zukunft" schauen und erkennt so Einschlafen und Tiefschlaf-
 * Blöcke genauer.
 */
export function analyzeNight(epochs, { priorCycleMin = DEFAULT_CYCLE_MIN } = {}) {
  const n = epochs.length;
  const moved = epochs.map(isMoved);
  const awake = epochs.map((_, i) => awakeAt(epochs, i, false));
  const still = (i) => !moved[i] && !awake[i];

  let onset = null;
  for (let i = 0; i + ONSET_STILL <= n; i++) {
    if (quietWindow(epochs, i, ONSET_STILL, false)) {
      onset = i;
      break;
    }
  }

  const ph = new Array(n).fill('w');
  const arousals = [];
  let longRuns = 0;
  if (onset != null) {
    let i = onset;
    let prevRunLen = 0;
    while (i < n) {
      if (!still(i)) {
        ph[i] = awake[i] ? 'w' : 'l';
        if (prevRunLen >= LONG_STILL) arousals.push(i);
        prevRunLen = 0;
        i++;
        continue;
      }
      let j = i;
      while (j < n && still(j)) j++;
      const len = j - i;
      for (let k = i; k < j; k++) ph[k] = 'l';
      if (len >= LONG_STILL) {
        longRuns++;
        const tail = j < n ? 2 : 0; // vor der nächsten Bewegung wird der Schlaf wieder flacher
        for (let k = i + DEEP_LEAD; k < j - tail; k++) ph[k] = 'd';
      }
      prevRunLen = len;
      i = j;
    }
  }

  const count = { w: 0, l: 0, d: 0 };
  let awakenings = 0;
  if (onset != null) {
    for (let i = onset; i < n; i++) {
      count[ph[i]]++;
      if (ph[i] === 'w' && ph[i - 1] !== 'w') awakenings++;
    }
  }
  let moveRuns = 0;
  for (let i = 0; i < n; i++) if (moved[i] && !moved[i - 1]) moveRuns++;
  const asleep = count.l + count.d;
  const marks = onset == null ? [] : cycleBoundaries([onset, ...arousals]);
  const cycleMin = onset == null ? null : estimateCycleMin(marks, priorCycleMin);
  // Jede Grenze beginnt einen Zyklus; der letzte zählt nur, wenn er lang genug lief.
  const cycles = marks.length ? marks.length - 1 + (n - marks[marks.length - 1] >= 45 ? 1 : 0) : 0;

  return {
    phases: ph.join(''),
    onset,
    latencyMin: onset,
    totalMin: n,
    asleepMin: asleep,
    deepMin: count.d,
    lightMin: count.l,
    awakeMin: count.w,
    awakenings,
    moveRuns,
    cycles,
    deepBlocks: longRuns,
    cycleMin,
    observedCycles: Math.max(0, marks.length - 1),
    snoreMin: epochs.reduce((s, e) => s + (e.sn || 0), 0),
    efficiency: n ? asleep / n : 0,
  };
}

/** Vorhergesagte Zyklusenden, wenn man um `sleepStart` ins Bett geht. */
export function predictCycleEnds({ sleepStart, until, cycleMin = DEFAULT_CYCLE_MIN, latencyMin = DEFAULT_LATENCY_MIN }) {
  const onset = sleepStart + latencyMin * 60_000;
  const out = [];
  for (let t = onset + cycleMin * 60_000; t <= until; t += cycleMin * 60_000) out.push(t);
  return { onset, ends: out };
}

/** Schlafenszeit, bei der ein Zyklusende genau in die Mitte des Weckfensters fällt. */
export function suggestBedtimes({ windowStart, alarm, cycleMin = DEFAULT_CYCLE_MIN, latencyMin = DEFAULT_LATENCY_MIN }) {
  const mid = (windowStart + alarm) / 2;
  return [6, 5, 4].map((cycles) => ({ cycles, t: mid - cycles * cycleMin * 60_000 - latencyMin * 60_000 }));
}

/** Persönliche Zykluslänge aus früheren Nächten (nur Nächte mit beobachteten Zyklen). */
export function personalCycleMin(nights) {
  const vals = nights
    .filter((n) => !n.demo && n.summary && n.summary.observedCycles >= 2 && n.summary.cycleMin)
    .slice(0, 14)
    .map((n) => n.summary.cycleMin);
  if (vals.length < 2) return DEFAULT_CYCLE_MIN;
  return Math.min(110, Math.max(75, Math.round(median(vals))));
}
