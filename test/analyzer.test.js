import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SleepAnalyzer,
  analyzeNight,
  percentile,
  median,
  suggestBedtimes,
  predictCycleEnds,
  personalCycleMin,
  EPOCH_MS,
} from '../js/analyzer.js';
import { simulateNight } from '../js/simulator.js';

const MIN = 60_000;
const QUIET = 0.005;

function feed(an, fromSec, toSec, valueAt, decide) {
  for (let s = fromSec; s < toSec; s++) {
    const t = an.start + s * 1000;
    an.addSecond(t, valueAt(s));
    if (decide) {
      const d = decide(t);
      if (d) return d;
    }
  }
  return null;
}

test('percentile und median', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(percentile([0, 10], 0.25), 2.5);
  assert.ok(Number.isNaN(percentile([], 0.5)));
});

test('ruhig liegendes Handy: Einschlafen nach 10 Min, danach Tiefschlaf', () => {
  const an = new SleepAnalyzer({ start: 0 });
  feed(an, 0, 60 * 60, () => QUIET);
  assert.equal(an.epochs.length, 59);
  assert.equal(an.onset, 0);
  assert.equal(an.currentPhase, 'd');
  assert.ok(an.epochs.every((e) => e.m === 0));
  const sum = analyzeNight(an.epochs);
  assert.equal(sum.latencyMin, 0);
  assert.ok(sum.deepMin > 40);
  assert.equal(sum.phases.length, an.epochs.length);
  assert.equal(sum.deepMin + sum.lightMin + sum.awakeMin, an.epochs.length);
});

test('Bewegungen werden erkannt, ständige Bewegung bedeutet wach', () => {
  const an = new SleepAnalyzer({ start: 0 });
  feed(an, 0, 20 * 60, (s) => (s >= 600 && s < 603 ? 0.5 : QUIET));
  assert.equal(an.epochs[10].m, 3);
  assert.ok(an.epochs[10].a > 1);
  feed(an, 20 * 60, 25 * 60, (s) => (s % 3 === 0 ? 0.4 : QUIET));
  assert.equal(an.currentPhase, 'w');
});

test('Lücken in den Daten werden als leere Epochen aufgefüllt', () => {
  const an = new SleepAnalyzer({ start: 0 });
  an.addSecond(0, QUIET);
  const closed = an.addSecond(5 * MIN + 1000, QUIET);
  assert.equal(closed.length, 5);
  assert.equal(closed[0].g, 0);
  assert.ok(closed.slice(1).every((e) => e.g === 1));
});

test('Weckentscheidung: Fenster, Sicherheitsnetz und Leichtschlaf', () => {
  const alarm = 120 * MIN;
  const windowStart = 90 * MIN;
  const opts = { alarm, windowStart };

  // Ruhige Nacht ohne Bewegung: erst zur Weckzeit.
  const calm = new SleepAnalyzer({ start: 0 });
  const r1 = feed(calm, 0, 125 * 60, () => QUIET, (t) => {
    const d = calm.wakeDecision(t, opts);
    return d.wake ? { t, ...d } : null;
  });
  assert.equal(r1.reason, 'deadline');
  assert.equal(r1.t, alarm);

  // Kräftige Bewegung vor dem Fenster weckt nicht, im Fenster schon
  // (Zyklus-Vorhersage hier ausgeschaltet durch eine sehr lange Zykluslänge).
  const moving = new SleepAnalyzer({ start: 0, priorCycleMin: 200 });
  const moveAt = (s) => (s >= 60 * 60 && s < 60 * 60 + 5) || (s >= 100 * 60 && s < 100 * 60 + 5);
  const r2 = feed(moving, 0, 125 * 60, (s) => (moveAt(s) ? 0.6 : QUIET), (t) => {
    const d = moving.wakeDecision(t, opts);
    return d.wake ? { t, ...d } : null;
  });
  assert.equal(r2.reason, 'light');
  // ausgelöst nach der 4. Bewegungssekunde (Schwelle "kräftige Bewegung" bei mittlerer Empfindlichkeit)
  assert.equal(r2.t, 100 * MIN + 3000);

  // Nahe einem vorhergesagten Zyklusende (eingeschlafen bei 0, Zyklus 90 Min) reicht die erste Bewegungssekunde.
  const predicted = new SleepAnalyzer({ start: 0, priorCycleMin: 90 });
  const r2b = feed(predicted, 0, 125 * 60, (s) => (s >= 95 * 60 && s < 95 * 60 + 5 ? 0.6 : QUIET), (t) => {
    const d = predicted.wakeDecision(t, opts);
    return d.wake ? { t, ...d } : null;
  });
  assert.equal(r2b.reason, 'light');
  assert.equal(r2b.t, 95 * MIN);

  // Ein einzelnes winziges Zucken mitten im Tiefschlaf reicht nicht.
  const twitch = new SleepAnalyzer({ start: 0, priorCycleMin: 200 });
  const r3 = feed(twitch, 0, 125 * 60, (s) => (s === 100 * 60 ? 0.05 : QUIET), (t) => {
    const d = twitch.wakeDecision(t, opts);
    return d.wake ? { t, ...d } : null;
  });
  assert.equal(r3.reason, 'deadline');
});

test('Zustand lässt sich speichern und wiederherstellen', () => {
  const { motion } = simulateNight({ minutes: 200, seed: 3 });
  const a = new SleepAnalyzer({ start: 0 });
  feed(a, 0, 180 * 60, (s) => motion[s]);
  const b = SleepAnalyzer.restore(JSON.parse(JSON.stringify(a.snapshot())));
  assert.equal(b.epochs.length, a.epochs.length);
  assert.equal(b.onset, a.onset);
  assert.deepEqual(b.arousals, a.arousals);
  assert.equal(b.cur.t, a.cur.t);
  assert.equal(b.floor, a.floor);
});

test('simulierte Nächte: geweckt wird fast nur in leichten Phasen', () => {
  const alarmMin = 450;
  const windowMin = 30;
  let smart = 0;
  let good = 0;
  let deep = 0;
  const nights = 150;
  for (let seed = 1; seed <= nights; seed++) {
    const { stages, motion } = simulateNight({ minutes: alarmMin + 5, seed });
    const an = new SleepAnalyzer({ start: 0 });
    const opts = { alarm: alarmMin * MIN, windowStart: (alarmMin - windowMin) * MIN };
    const r = feed(an, 0, (alarmMin + 1) * 60, (s) => motion[s], (t) => {
      const d = an.wakeDecision(t, opts);
      return d.wake ? { t, ...d } : null;
    });
    assert.ok(r, 'spätestens zur Weckzeit muss geweckt werden');
    assert.ok(r.t <= opts.alarm && (r.reason === 'deadline' || r.t >= opts.windowStart));
    const stage = stages[Math.floor(r.t / EPOCH_MS)];
    if (stage === 'N3') deep++;
    if (r.reason !== 'deadline') {
      smart++;
      if (stage === 'W' || stage === 'N1' || stage === 'N2') good++;
    }
  }
  assert.equal(deep, 0, 'nie aus dem Tiefschlaf wecken');
  assert.ok(smart / nights >= 0.4, `zu selten sanft geweckt: ${smart}/${nights}`);
  assert.ok(good / smart >= 0.85, `zu oft in ungünstiger Phase: ${good}/${smart}`);
});

test('Zyklus-Vorhersage und Schlafenszeit-Vorschlag', () => {
  const { onset, ends } = predictCycleEnds({ sleepStart: 0, until: 8 * 60 * MIN, cycleMin: 90, latencyMin: 15 });
  assert.equal(onset, 15 * MIN);
  assert.equal(ends[0], 105 * MIN);
  assert.equal(ends.length, 5);
  const [six] = suggestBedtimes({ windowStart: 600 * MIN, alarm: 630 * MIN, cycleMin: 90, latencyMin: 15 });
  assert.equal(six.cycles, 6);
  assert.equal(six.t, 615 * MIN - 540 * MIN - 15 * MIN);
});

test('persönliche Zykluslänge aus dem Verlauf', () => {
  assert.equal(personalCycleMin([]), 90);
  const nights = [80, 84, 82, 200].map((c) => ({ summary: { observedCycles: 3, cycleMin: c } }));
  assert.equal(personalCycleMin(nights), 83);
  assert.equal(personalCycleMin([{ demo: true, summary: { observedCycles: 3, cycleMin: 70 } }]), 90);
});
