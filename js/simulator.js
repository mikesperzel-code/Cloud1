// Schlafwelle – künstliche Nacht für den Demo-Modus und die Tests.
// Erzeugt einen Hypnogramm-Verlauf (Wach, N1, N2, N3, REM) in typischen
// ~90-Minuten-Zyklen und daraus Bewegungsdaten, wie sie ein Handy auf der
// Matratze messen würde. Die Bewegungs-Wahrscheinlichkeiten sind plausible
// Annahmen, keine Messwerte.

export const STAGE_LABEL = { W: 'Wach', N1: 'Leicht (N1)', N2: 'Leicht (N2)', N3: 'Tief (N3)', R: 'REM' };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Schlafstadium pro Minute. */
export function simulateHypnogram({ minutes, seed = 1, cycleMin = 90 }) {
  const rnd = mulberry32(seed * 7919 + 13);
  const out = [];
  const push = (stage, count) => {
    for (let k = 0; k < count && out.length < minutes; k++) out.push(stage);
  };
  push('W', 8 + Math.floor(rnd() * 15));
  for (let c = 0; out.length < minutes; c++) {
    const len = Math.round(cycleMin + (rnd() - 0.4) * 24);
    const n1 = 2 + Math.floor(rnd() * 3);
    const n3 = Math.round(len * Math.max(0, 0.38 - c * 0.1));
    const rem = Math.round(len * Math.min(0.38, 0.1 + c * 0.07));
    const n2b = 6 + Math.floor(rnd() * 6);
    const wake = rnd() < 0.65 ? 1 + Math.floor(rnd() * 2) : 0;
    const n2a = Math.max(5, len - n1 - n3 - rem - n2b - wake);
    push('N1', n1);
    push('N2', n2a);
    push('N3', n3);
    push('N2', n2b);
    push('R', rem);
    push('W', wake);
  }
  return out;
}

// [Wahrscheinlichkeit pro Sekunde, dass eine Bewegung beginnt, min. Stärke, max. Stärke]
const MOVE = {
  W: [0.05, 0.25, 1.2],
  N1: [0.006, 0.06, 0.4],
  N2: [0.0012, 0.05, 0.35],
  N3: [0.0002, 0.04, 0.1],
  R: [0.0006, 0.01, 0.04],
};

/** Bewegungswert (RMS, m/s²) pro Sekunde zur Stadien-Folge. */
export function simulateMotion(stages, seed = 1) {
  const rnd = mulberry32(seed * 104729 + 7);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const secs = new Float32Array(stages.length * 60);
  let left = 0;
  let amp = 0;
  for (let s = 0; s < secs.length; s++) {
    const st = stages[Math.floor(s / 60)];
    const [p, lo, hi] = MOVE[st];
    let v = 0.004 + Math.abs(gauss()) * 0.0015 + 0.002 * (0.5 + 0.5 * Math.sin(s / 0.7));
    if (left <= 0 && rnd() < p) {
      left = 1 + Math.floor(rnd() * 4);
      amp = lo + (hi - lo) * rnd();
    }
    if (left > 0) {
      v += amp * (0.6 + 0.4 * rnd());
      left--;
    }
    secs[s] = v;
  }
  return secs;
}

export function simulateNight({ minutes, seed = 1, cycleMin = 90 }) {
  const stages = simulateHypnogram({ minutes, seed, cycleMin });
  return { stages, motion: simulateMotion(stages, seed) };
}
