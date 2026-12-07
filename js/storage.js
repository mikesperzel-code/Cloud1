// Schlafwelle – Speicherung im Browser (localStorage). Alles bleibt auf dem Gerät.

const KEY_SETTINGS = 'schlafwelle.settings';
const KEY_NIGHTS = 'schlafwelle.nights';
const KEY_CURRENT = 'schlafwelle.current';
const MAX_NIGHTS = 90;

export const DEFAULT_SETTINGS = {
  alarm: '06:30',
  windowMin: 30,
  sensitivity: 'medium',
  useMic: false,
  tone: 'glocken',
  rampSec: 60,
  snoozeMin: 9,
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read(KEY_SETTINGS, {}) });
export const saveSettings = (s) => write(KEY_SETTINGS, s);

export function loadNights() {
  const list = read(KEY_NIGHTS, []);
  return Array.isArray(list) ? list.sort((a, b) => b.start - a.start) : [];
}

export function saveNight(night) {
  const list = loadNights().filter((n) => n.id !== night.id);
  list.unshift(night);
  list.sort((a, b) => b.start - a.start);
  // Bei vollem Speicher die ältesten Nächte opfern.
  for (let keep = Math.min(list.length, MAX_NIGHTS); keep > 0; keep = Math.floor(keep * 0.8)) {
    if (write(KEY_NIGHTS, list.slice(0, keep))) return true;
  }
  return false;
}

export function deleteNight(id) {
  write(KEY_NIGHTS, loadNights().filter((n) => n.id !== id));
}

export const loadCurrent = () => read(KEY_CURRENT, null);
export const saveCurrent = (c) => write(KEY_CURRENT, c);
export function clearCurrent() {
  try {
    localStorage.removeItem(KEY_CURRENT);
  } catch {
    /* egal */
  }
}

/** Epochen kompakt speichern: Spalten statt Objekte. */
export function packEpochs(epochs) {
  return {
    t0: epochs.length ? epochs[0].t : 0,
    m: epochs.map((e) => e.m),
    a: epochs.map((e) => Math.round(e.a * 10)),
    sb: epochs.map((e) => e.sb),
    sn: epochs.map((e) => e.sn),
    g: epochs.map((e) => e.g),
  };
}

export function unpackEpochs(p) {
  if (!p) return [];
  return p.m.map((m, i) => ({ t: p.t0 + i * 60_000, m, a: p.a[i] / 10, sb: p.sb[i], sn: p.sn[i], g: p.g[i] }));
}
