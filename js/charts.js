// Schlafwelle – Grafiken als SVG, immer in echter Pixelgröße gezeichnet.
import { fmtTime, runs } from './util.js';
import { DEFAULT_LATENCY_MIN } from './analyzer.js';

const H_MS = 3_600_000;

function hourTicks(t0, t1, x, minGap) {
  const out = [];
  const d = new Date(t0);
  d.setMinutes(0, 0, 0);
  let t = d.getTime() + H_MS;
  let lastX = -Infinity;
  for (; t < t1; t += H_MS) {
    const px = x(t);
    if (px - lastX < minGap) continue;
    out.push({ t, px });
    lastX = px;
  }
  return out;
}

/**
 * Hypnogramm: drei Bahnen (Wach / Leicht / Tief), darunter die Bewegungsstärke.
 * @param {number} W Breite in px
 * @param {number} H Höhe in px
 */
export function hypnogramSvg(W, H, { phases, start, activity = [], end, windowStart, alarm, wakeAt, compact = false }) {
  const gutter = compact ? 8 : W < 380 ? 54 : 70;
  const right = 10;
  const top = compact ? 6 : 20;
  const axis = 22;
  const actH = activity.length ? (compact ? 18 : 28) : 0;
  const plotH = H - top - axis - actH - (actH ? 6 : 0);
  const t0 = start;
  const t1 = Math.max(end, alarm || 0, start + 30 * 60_000);
  const x = (t) => gutter + ((t - t0) / (t1 - t0)) * (W - gutter - right);
  const laneH = plotH / 3;
  const laneY = { w: top + laneH * 0.5, l: top + laneH * 1.5, d: top + laneH * 2.5 };
  const barH = Math.min(laneH * 0.62, 26);
  const epochW = (60_000 / (t1 - t0)) * (W - gutter - right);
  let s = '';

  if (windowStart && alarm) {
    const wx = x(windowStart);
    s += `<rect class="win" x="${wx}" y="${top - (compact ? 0 : 14)}" width="${Math.max(2, x(alarm) - wx)}" height="${plotH + (compact ? 0 : 14) + actH + 6}" rx="6"/>`;
    if (!compact && x(alarm) - wx > 70) s += `<text class="win-lbl" x="${wx + 8}" y="${top - 3}">Weckfenster</text>`;
  }
  if (!compact) {
    for (const [p, label] of [['w', 'Wach'], ['l', 'Leicht'], ['d', 'Tief']]) {
      s += `<text class="lane-lbl" x="0" y="${laneY[p] + 4}">${label}</text>`;
      s += `<line class="lane" x1="${gutter}" x2="${W - right}" y1="${laneY[p]}" y2="${laneY[p]}"/>`;
    }
  }

  const rs = runs(phases);
  rs.forEach((r, k) => {
    const rx = x(start + r.i * 60_000);
    const rw = Math.max(1.5, r.n * epochW);
    if (k > 0) {
      const prev = rs[k - 1];
      s += `<line class="conn" x1="${rx}" x2="${rx}" y1="${laneY[prev.p]}" y2="${laneY[r.p]}"/>`;
    }
    s += `<rect class="ph-${r.p}" x="${rx}" y="${laneY[r.p] - barH / 2}" width="${rw}" height="${barH}" rx="${Math.min(4, rw / 2)}"/>`;
  });

  if (actH) {
    const base = top + plotH + 6 + actH;
    const bw = Math.max(1, epochW - (epochW > 3 ? 1 : 0));
    activity.forEach((a, i) => {
      if (a <= 0) return;
      const h = Math.max(1.5, (Math.min(a, 8) / 8) * actH);
      s += `<rect class="act" x="${x(start + i * 60_000)}" y="${base - h}" width="${bw}" height="${h}"/>`;
    });
    if (!compact) s += `<text class="lane-lbl" x="0" y="${base - 4}">${gutter >= 66 ? 'Bewegung' : 'Beweg.'}</text>`;
  }

  if (!compact) {
    const yAxis = H - 6;
    for (const tk of hourTicks(t0, t1, x, W < 420 ? 46 : 40)) {
      if (tk.px < gutter + 14 || tk.px > W - 24) continue;
      s += `<text class="tick" x="${tk.px}" y="${yAxis}" text-anchor="middle">${fmtTime(tk.t).slice(0, 2)} Uhr</text>`;
    }
  }

  if (wakeAt) {
    const wx = x(wakeAt);
    s += `<line class="wake-line" x1="${wx}" x2="${wx}" y1="${top - (compact ? 0 : 14)}" y2="${top + plotH + actH + 6}"/>`;
    s += `<circle class="wake-dot" cx="${wx}" cy="${laneY.w}" r="${compact ? 3.5 : 5}"/>`;
  }
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Schlafphasen-Verlauf">${s}</svg>`;
}

/**
 * Startbild: die erwartete Schlafkurve bis zum Wecker. Täler = tiefer Schlaf,
 * Wellenkämme = Zyklusenden mit leichtem Schlaf. Das Weckfenster ist die Morgenröte.
 */
export function waveSvg(W, H, { bed, alarm, windowStart, cycleMin }) {
  const t0 = bed;
  const t1 = alarm + 25 * 60_000;
  const padL = 46;
  const padR = 6;
  const top = 26;
  const bottom = 30;
  const x = (t) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const onset = t0 + DEFAULT_LATENCY_MIN * 60_000;
  const cyc = cycleMin * 60_000;
  const depth = (t) => {
    if (t < onset) return 0.12 * ((t - t0) / (onset - t0));
    const n = Math.floor((t - onset) / cyc);
    const ph = ((t - onset) % cyc) / cyc;
    const amp = Math.max(0.3, 1 - n * 0.16);
    // schnell hinab in den Tiefschlaf, langsamer wieder herauf
    return 0.12 + amp * 0.88 * Math.pow(Math.sin(Math.PI * ph), 1.4) * (1 - 0.2 * ph);
  };
  const y = (d) => top + d * (H - top - bottom);
  const steps = Math.max(80, Math.round(W / 3));
  let line = '';
  for (let k = 0; k <= steps; k++) {
    const t = t0 + ((t1 - t0) * k) / steps;
    line += `${k ? 'L' : 'M'}${x(t).toFixed(1)},${y(depth(t)).toFixed(1)}`;
  }
  const area = `${line}L${x(t1)},${H - bottom}L${x(t0)},${H - bottom}Z`;
  const wx = x(windowStart);
  const ax = x(alarm);
  let s = `<defs>
    <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4be6" stop-opacity=".05"/><stop offset="1" stop-color="#5a4be6" stop-opacity=".55"/></linearGradient>
    <linearGradient id="gDawn" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8f62" stop-opacity=".55"/><stop offset=".7" stop-color="#ff8f62" stop-opacity=".1"/><stop offset="1" stop-color="#ff8f62" stop-opacity="0"/></linearGradient>
  </defs>`;
  s += `<rect x="${wx}" y="0" width="${Math.max(3, ax - wx)}" height="${H - bottom}" fill="url(#gDawn)" rx="4"/>`;
  s += `<path d="${area}" fill="url(#gArea)"/><path class="wave-line" d="${line}"/>`;
  s += `<line class="wave-base" x1="${padL}" x2="${W - padR}" y1="${H - bottom}" y2="${H - bottom}"/>`;
  s += `<text class="wave-lbl" x="0" y="${y(0) + 4}">leicht</text><text class="wave-lbl" x="0" y="${y(1) + 4}">tief</text>`;
  s += `<line class="wave-alarm" x1="${ax}" x2="${ax}" y1="6" y2="${H - bottom}"/>`;

  for (let t = onset + cyc; t <= t1; t += cyc) {
    const hit = t >= windowStart && t <= alarm;
    const cx = x(t);
    s += `<circle class="crest${hit ? ' hit' : ''}" cx="${cx}" cy="${y(depth(t))}" r="${hit ? 6 : 3.5}"/>`;
    if (hit && cx > 40 && cx < W - 40) {
      s += `<text class="crest-lbl" x="${cx}" y="${y(depth(t)) - 12}" text-anchor="middle">≈ ${fmtTime(t)}</text>`;
    }
  }
  const yl = H - 10;
  if (x(windowStart) - padL > 140) s += `<text class="wave-lbl" x="${padL}" y="${yl}">${fmtTime(t0)}</text>`;
  s += `<text class="wave-lbl strong" x="${Math.min(ax, W - padR)}" y="${yl}" text-anchor="end">Wecker ${fmtTime(alarm)}</text>`;
  if (ax - wx > 150) s += `<text class="wave-lbl" x="${wx + 6}" y="${yl}">${fmtTime(windowStart)}</text>`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Erwartete Schlafzyklen bis zum Wecker">${s}</svg>`;
}

/** Schmaler Farbstreifen der Phasen für Listen. */
export function phaseStrip(phases) {
  if (!phases) return '';
  return runs(phases)
    .map((r) => `<span class="ph-${r.p}" style="flex:${r.n}"></span>`)
    .join('');
}
