// Schlafwelle – kleine Helfer für Zeit und Text.

const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const longDayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

export const fmtTime = (t) => timeFmt.format(new Date(t));
export const fmtDay = (t) => dayFmt.format(new Date(t));
export const fmtLongDay = (t) => longDayFmt.format(new Date(t));

export function fmtDur(min) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} Min`;
  return m ? `${h} h ${String(m).padStart(2, '0')} Min` : `${h} h`;
}

/** Nächstes Vorkommen einer Uhrzeit "HH:MM" nach `now` (lokale Zeit). */
export function nextOccurrence(hhmm, now = Date.now()) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Aufeinanderfolgende gleiche Phasen zu Abschnitten zusammenfassen. */
export function runs(phases) {
  const out = [];
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (out.length && out[out.length - 1].p === p) out[out.length - 1].n++;
    else out.push({ p, i, n: 1 });
  }
  return out;
}
