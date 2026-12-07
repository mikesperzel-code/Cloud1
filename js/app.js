// Schlafwelle – Oberfläche und Ablauf einer Nacht.
import { SleepAnalyzer, analyzeNight, personalCycleMin, predictCycleEnds, suggestBedtimes, isMoved } from './analyzer.js';
import { simulateNight, STAGE_LABEL } from './simulator.js';
import { SensorHub, sensorBlockReason } from './sensors.js';
import { AlarmSound, TONES } from './alarm.js';
import { hypnogramSvg, waveSvg, phaseStrip } from './charts.js';
import {
  loadSettings,
  saveSettings,
  loadNights,
  saveNight,
  deleteNight,
  loadCurrent,
  saveCurrent,
  clearCurrent,
  packEpochs,
  unpackEpochs,
} from './storage.js';
import { fmtTime, fmtDay, fmtLongDay, fmtDur, nextOccurrence, clamp, esc } from './util.js';

{
  const $app = document.getElementById('app');
  const sound = new AlarmSound();
  const DEMO_SECONDS = 40;
  const MIN = 60_000;

  let settings = loadSettings();
  let view = 'home';
  let session = null;
  let reportId = null;
  let resumeData = null;
  let wakeLock = null;
  let wakeLockFailed = false;
  let observers = [];
  let liveChart = null;
  let idleTimer = null;

  const PHASE_TEXT = { w: 'Wach', l: 'Leichter Schlaf', d: 'Tiefer Schlaf' };
  const SENS_TEXT = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' };
  const REASON = {
    light: 'Sanft geweckt',
    awake: 'Wach erkannt',
    deadline: 'Geweckt zur Weckzeit',
    manual: 'Von Hand beendet',
    interrupted: 'Messung unterbrochen',
  };

  // ---------- Darstellung ----------

  function render() {
    observers.forEach((o) => o.disconnect());
    observers = [];
    liveChart = null;
    const html = { home, track, alarm, snooze, report, history, help, resume }[view]();
    $app.innerHTML = html;
    $app.dataset.view = view;
    document.querySelectorAll('[data-chart]').forEach(mountChart);
    if (view === 'track') updateTrack(true);
  }

  function setView(v) {
    view = v;
    render();
    window.scrollTo(0, 0);
  }

  function mountChart(el) {
    const draw = chartDrawer(el.dataset.chart);
    if (!draw) return;
    const paint = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w && h) el.innerHTML = draw(w, h);
    };
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    observers.push(ro);
    if (el.dataset.chart === 'live') liveChart = paint;
  }

  function chartDrawer(kind) {
    if (kind === 'wave') {
      const p = plan();
      return (w, h) => waveSvg(w, h, p);
    }
    if (kind === 'live' && session) {
      return (w, h) => {
        const an = session.analyzer;
        return hypnogramSvg(w, h, {
          phases: an.livePhases.join(''),
          activity: an.epochs.map((e) => e.a),
          start: session.start,
          end: session.now || session.start,
          windowStart: session.windowStart,
          alarm: session.alarm,
          compact: true,
        });
      };
    }
    if (kind === 'report') {
      const n = loadNights().find((x) => x.id === reportId);
      if (!n) return null;
      const ep = unpackEpochs(n.ep);
      return (w, h) =>
        hypnogramSvg(w, h, {
          phases: n.summary.phases,
          activity: ep.map((e) => e.a),
          start: n.start,
          end: n.end,
          windowStart: n.windowStart,
          alarm: n.alarm,
          wakeAt: n.reason === 'manual' || n.reason === 'interrupted' ? null : n.wakeAt,
        });
    }
    return null;
  }

  /** Was heute Nacht zu erwarten ist: Bettzeit, Fenster, Zyklusenden. */
  function plan() {
    const now = Date.now();
    const alarm = nextOccurrence(settings.alarm, now);
    const windowStart = alarm - settings.windowMin * MIN;
    const cycleMin = personalCycleMin(loadNights());
    const bed = alarm - now > 12 * 60 * MIN ? alarm - 8 * 60 * MIN : now;
    return { now, bed, alarm, windowStart, cycleMin };
  }

  function nav(active) {
    const item = (v, label) =>
      `<button class="tab" data-action="nav" data-view="${v}"${active === v ? ' aria-current="page"' : ''}>${label}</button>`;
    return `<nav class="tabs" aria-label="Bereiche">${item('home', 'Wecker')}${item('history', 'Verlauf')}${item('help', 'So geht’s')}</nav>`;
  }

  const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="19" r="6" class="logo-sun"/><path d="M2 21c4 0 5-8 9.5-8S17 25 21.5 25 26 17 30 17" class="logo-wave"/></svg>`;

  function chips(key, options, current) {
    return `<div class="chips" role="radiogroup">${options
      .map(
        ([value, label]) =>
          `<button class="chip" role="radio" aria-checked="${String(value) === String(current)}" data-action="set" data-key="${key}" data-value="${value}">${label}</button>`,
      )
      .join('')}</div>`;
  }

  function home() {
    const p = plan();
    const nights = loadNights();
    const { ends } = predictCycleEnds({ sleepStart: p.bed, until: p.alarm, cycleMin: p.cycleMin });
    const inWindow = ends.filter((t) => t >= p.windowStart && t <= p.alarm);
    let hint;
    if (inWindow.length) {
      hint = `Wenn du ${p.bed === p.now ? 'jetzt' : `um ${fmtTime(p.bed)}`} ins Bett gehst, endet ein Schlafzyklus etwa um <b>${fmtTime(inWindow[0])}</b>, also mitten in deinem Fenster.`;
    } else {
      const beds = suggestBedtimes({ windowStart: p.windowStart, alarm: p.alarm, cycleMin: p.cycleMin }).filter(
        (b) => b.t > p.now,
      );
      hint = beds.length
        ? `Damit ein Zyklusende in dein Fenster fällt, geh am besten um ${beds
            .slice(0, 2)
            .map((b) => `<b>${fmtTime(b.t)}</b> (${b.cycles} Zyklen)`)
            .join(' oder ')} ins Bett. Deine Bewegungen haben trotzdem immer Vorrang.`
        : 'Kein Zyklusende im Fenster vorhergesagt. Der Wecker richtet sich dann ganz nach deinen Bewegungen.';
    }
    const last = nights[0];
    return `<div class="screen home">
      <header class="top">${LOGO}<span class="brand">Schlafwelle</span></header>
      <section class="hero">
        <label class="lbl" for="alarm">Wecker spätestens um</label>
        <div class="timepick">
          <span class="bigtime" id="alarm-show" aria-hidden="true">${esc(settings.alarm)}</span>
          <input id="alarm" type="time" value="${esc(settings.alarm)}" required aria-label="Weckzeit ändern">
          <span class="edit-hint" aria-hidden="true">ändern</span>
        </div>
        <p class="window-line">Weckfenster <b>${fmtTime(p.windowStart)} – ${fmtTime(p.alarm)}</b>. In dieser Zeit weckt dich Schlafwelle, sobald du leicht schläfst, spätestens aber um ${fmtTime(p.alarm)}.</p>
        <div class="fig wave" data-chart="wave"></div>
        <p class="hint">${hint}</p>
        ${BLOCK_TEXT[sensorBlockReason()] ? `<p class="notice" role="note"><b>Achtung:</b> ${BLOCK_TEXT[sensorBlockReason()]} Die Demo-Nacht funktioniert trotzdem.</p>` : ''}
        <button class="btn primary big" data-action="start">Schlaf starten</button>
        <button class="btn ghost wide" data-action="demo">Demo-Nacht ansehen (${DEMO_SECONDS} Sek.)</button>
      </section>
      ${last ? nightCard(last, 'Letzte Nacht') : ''}
      <section class="card settings" aria-label="Einstellungen">
        <h2>Einstellungen</h2>
        <div class="row"><h3>Weckfenster</h3>${chips('windowMin', [[10, '10 Min'], [20, '20 Min'], [30, '30 Min'], [45, '45 Min']], settings.windowMin)}
          <p class="help">So lange vor der Weckzeit darf Schlafwelle dich schon wecken.</p></div>
        <div class="row"><h3>Empfindlichkeit</h3>${chips('sensitivity', Object.entries(SENS_TEXT), settings.sensitivity)}
          <p class="help">„Hoch“ bei fester Matratze oder wenn das Handy weiter weg liegt; „Niedrig“, wenn jemand neben dir schläft.</p></div>
        <div class="row"><h3>Weckton</h3>${chips('tone', Object.entries(TONES), settings.tone)}
          <button class="btn ghost small" data-action="preview">Probehören</button></div>
        <div class="row"><h3>Lautstärke steigt über</h3>${chips('rampSec', [[30, '30 Sek.'], [60, '1 Min'], [120, '2 Min']], settings.rampSec)}</div>
        <div class="row"><h3>Schlummern</h3>${chips('snoozeMin', [[0, 'Aus'], [5, '5 Min'], [9, '9 Min'], [15, '15 Min']], settings.snoozeMin)}</div>
        <div class="row switch-row"><div><h3>Mikrofon mitnutzen</h3>
          <p class="help">Erkennt Rascheln und Schnarchen. Es wird nur die Lautstärke ausgewertet, nichts aufgenommen.</p></div>
          <button class="switch" role="switch" aria-checked="${settings.useMic}" data-action="toggleMic" aria-label="Mikrofon mitnutzen"><span></span></button></div>
      </section>
      ${nav('home')}
    </div>`;
  }

  function nightCard(n, title) {
    const s = n.summary;
    return `<button class="card night-card" data-action="open" data-id="${esc(n.id)}">
      <span class="nc-top"><span>${title ? `${title} · ` : ''}${fmtDay(n.end)}${n.demo ? ' · <span class="tag">Demo</span>' : ''}</span><b>${fmtDur(s.asleepMin)}</b></span>
      <span class="strip">${phaseStrip(s.phases)}</span>
      <span class="nc-bot">${REASON[n.reason]} ${n.reason === 'interrupted' ? '' : `um ${fmtTime(n.wakeAt)}`}${leadText(n)}</span>
    </button>`;
  }

  function leadText(n) {
    if (n.reason !== 'light' && n.reason !== 'awake') return '';
    const lead = Math.round((n.alarm - n.wakeAt) / MIN);
    return lead > 0 ? `, ${lead} Min vor dem Wecker` : '';
  }

  function track() {
    const s = session;
    return `<div class="screen track${s.demo ? ' is-demo' : ''}">
      <div class="track-top"><span class="pill">${s.demo ? `Demo: eine Nacht in ${DEMO_SECONDS} Sek.` : 'Tracking läuft'}</span></div>
      <div class="clock" id="t-clock">--:--</div>
      <p class="track-sub">Wecker <b>${fmtTime(s.alarm)}</b> · Fenster ab <b>${fmtTime(s.windowStart)}</b></p>
      <p class="track-status"><span class="dot" id="t-dot"></span><span id="t-phase">Einschlafen …</span></p>
      <div class="fig live" data-chart="live"></div>
      <div class="meter" aria-hidden="true"><span id="t-meter"></span></div>
      <dl class="facts">
        <div><dt>Eingeschlafen</dt><dd id="t-onset">–</dd></div>
        <div><dt>Bewegungen</dt><dd id="t-moves">0</dd></div>
        <div><dt>Nächstes Zyklusende</dt><dd id="t-next">–</dd></div>
      </dl>
      <ul class="warn" id="t-warn"></ul>
      <div class="track-actions">
        ${
          s.demo
            ? '<button class="btn ghost" data-action="cancelDemo">Demo abbrechen</button>'
            : `<button class="btn ghost" data-action="dim">Abdunkeln</button>
               <button class="btn hold" data-hold="end"><span class="fill"></span><span class="hold-lbl">Zum Beenden halten</span></button>`
        }
      </div>
      <div class="dimmer" data-action="undim"><div class="dim-clock" id="t-dimclock"></div><p class="dim-hint">Tippen zum Aufhellen</p></div>
    </div>`;
  }

  function alarm() {
    const s = session;
    const lead = Math.round((s.alarm - s.wakeAt) / MIN);
    const why = {
      light: `Du hast dich gerade bewegt und schläfst leicht. Ein guter Moment zum Aufstehen${lead > 0 ? `, ${lead} Min vor deiner spätesten Weckzeit` : ''}.`,
      awake: 'Du warst schon wach, deshalb habe ich nicht länger gewartet.',
      deadline: 'Im Fenster gab es keine leichte Phase. Damit du nicht verschläfst, klingelt es jetzt zur festgelegten Zeit.',
    }[s.reason];
    const truth =
      s.demo && s.truthAtWake ? `<p class="truth">Demo: tatsächliche Phase in der Simulation: <b>${STAGE_LABEL[s.truthAtWake]}</b></p>` : '';
    return `<div class="screen alarm">
      <div class="sun" aria-hidden="true"></div>
      <div class="alarm-body">
        <p class="greet">Guten Morgen</p>
        <div class="clock">${fmtTime(s.wakeAt)}</div>
        <p class="reason">${why}</p>
        ${truth}
        <button class="btn primary big" data-action="stopAlarm">Aufstehen</button>
        ${settings.snoozeMin && !s.demo ? `<button class="btn ghost wide" data-action="snooze">Schlummern (${settings.snoozeMin} Min)</button>` : ''}
        <p class="sound-note" id="sound-note" hidden>Kein Ton? <button class="linkish" data-action="retrySound">Ton abspielen</button></p>
      </div>
    </div>`;
  }

  function snooze() {
    return `<div class="screen track snoozing">
      <div class="track-top"><span class="pill">Schlummern</span></div>
      <div class="clock" id="s-clock">${fmtTime(Date.now())}</div>
      <p class="track-sub">Ich wecke dich wieder um <b>${fmtTime(session.snoozeUntil)}</b>.</p>
      <div class="track-actions"><button class="btn primary big" data-action="stopAlarm">Jetzt aufstehen</button></div>
    </div>`;
  }

  function report() {
    const n = loadNights().find((x) => x.id === reportId);
    if (!n) return history();
    const s = n.summary;
    const pct = (v) => (s.asleepMin ? Math.round((v / s.asleepMin) * 100) : 0);
    const lede = {
      light: `Du hast dich im Weckfenster bewegt, ein Zeichen für leichten Schlaf${leadText(n)}.`,
      awake: `Du warst im Weckfenster schon wach${leadText(n)}.`,
      deadline: 'Im Weckfenster lagst du durchgehend ruhig, also wurde zur festgelegten Zeit geweckt.',
      manual: 'Du hast das Tracking von Hand beendet.',
      interrupted: 'Die Messung wurde unterbrochen, weil die Seite geschlossen oder neu geladen wurde.',
    }[n.reason];
    const stat = (label, value, sub = '') => `<div><dt>${label}</dt><dd>${value}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
    const truth = n.demo && n.truthAtWake ? ` Tatsächliche Phase in der Simulation: ${STAGE_LABEL[n.truthAtWake]}.` : '';
    return `<div class="screen report">
      <header class="top"><button class="back" data-action="nav" data-view="history">‹ Verlauf</button>${n.demo ? '<span class="tag">Demo</span>' : ''}</header>
      <p class="kicker">Nacht zum ${fmtLongDay(n.end)}</p>
      <h1>${REASON[n.reason]}${n.reason === 'interrupted' ? '' : ` um ${fmtTime(n.wakeAt)}`}</h1>
      <p class="lede">${lede}${truth}</p>
      <div class="fig hyp" data-chart="report"></div>
      <p class="legend"><span><i class="ph-w"></i>Wach</span><span><i class="ph-l"></i>Leicht</span><span><i class="ph-d"></i>Tief</span><span><i class="win-i"></i>Weckfenster</span></p>
      <dl class="stats">
        ${stat('Geschlafen', fmtDur(s.asleepMin), `von ${fmtDur(s.totalMin)} im Bett`)}
        ${stat('Eingeschlafen nach', s.onset == null ? '–' : fmtDur(s.latencyMin))}
        ${stat('Tief', fmtDur(s.deepMin), `${pct(s.deepMin)} %`)}
        ${stat('Leicht', fmtDur(s.lightMin), `${pct(s.lightMin)} %`)}
        ${stat('Wach', fmtDur(s.awakeMin), `${s.awakenings}× aufgewacht`)}
        ${stat('Schlafzyklen', s.cycles || '–', s.cycleMin && s.observedCycles >= 2 ? `Ø ${s.cycleMin} Min` : '')}
        ${stat('Bewegungsphasen', s.moveRuns)}
        ${n.settings?.useMic ? stat('Schnarchen (geschätzt)', fmtDur(s.snoreMin)) : stat('Schlafeffizienz', `${Math.round(s.efficiency * 100)} %`)}
      </dl>
      <p class="note">„Tief“ heißt: lange Ruhe ohne Bewegung (Tief- oder REM-Schlaf). Die Phasen sind aus deinen Bewegungen geschätzt; ein Schlaflabor misst Hirnströme und ist genauer.</p>
      <button class="btn ghost danger wide" data-action="delete" data-id="${esc(n.id)}">Nacht löschen</button>
      ${nav('history')}
    </div>`;
  }

  function history() {
    const nights = loadNights();
    if (!nights.length) {
      return `<div class="screen history">
        <header class="top">${LOGO}<span class="brand">Verlauf</span></header>
        <div class="empty"><h1>Noch keine Nacht aufgezeichnet</h1>
        <p>Leg heute Abend das Handy neben dein Kissen und tippe auf „Schlaf starten“. Oder sieh dir in 40 Sekunden eine simulierte Nacht an.</p>
        <button class="btn primary" data-action="demo">Demo-Nacht ansehen</button></div>
        ${nav('history')}
      </div>`;
    }
    const real = nights.filter((n) => !n.demo && n.reason !== 'interrupted');
    const week = real.slice(0, 7);
    const avg = week.length ? week.reduce((a, n) => a + n.summary.asleepMin, 0) / week.length : 0;
    const smart = real.filter((n) => n.reason === 'light' || n.reason === 'awake').length;
    const cyc = personalCycleMin(nights);
    return `<div class="screen history">
      <header class="top">${LOGO}<span class="brand">Verlauf</span></header>
      ${
        real.length
          ? `<dl class="stats overview">
        <div><dt>Ø Schlaf, letzte ${week.length} ${week.length === 1 ? 'Nacht' : 'Nächte'}</dt><dd>${fmtDur(avg)}</dd></div>
        <div><dt>Sanft geweckt</dt><dd>${smart} von ${real.length}</dd></div>
        <div><dt>Dein Schlafzyklus</dt><dd>≈ ${cyc} Min</dd></div>
      </dl>`
          : ''
      }
      <ul class="nights">${nights.map((n) => `<li>${nightCard(n, '')}</li>`).join('')}</ul>
      ${nav('history')}
    </div>`;
  }

  function help() {
    return `<div class="screen help">
      <header class="top">${LOGO}<span class="brand">So geht’s</span></header>
      <h1>Aufwachen, wenn der Schlaf ohnehin leicht ist</h1>
      <p class="lede">Schlaf verläuft in Zyklen von etwa 90 Minuten: vom leichten in den tiefen Schlaf, dann über den REM-Schlaf zurück an die Oberfläche. Wer aus dem Tiefschlaf gerissen wird, fühlt sich wie gerädert. Am Ende eines Zyklus fällt das Aufstehen viel leichter.</p>
      <h2>Was die App macht</h2>
      <ol class="steps">
        <li><b>Messen.</b> Das Handy liegt auf der Matratze und spürt jede Bewegung. Im Tiefschlaf liegst du fast reglos, im leichten Schlaf und beim Zykluswechsel drehst du dich.</li>
        <li><b>Schätzen.</b> Jede Minute wird eingeordnet: wach, leicht oder tief. Aus den Bewegungspausen lernt die App außerdem deine persönliche Zykluslänge.</li>
        <li><b>Wecken.</b> Im Weckfenster klingelt es, sobald du dich bewegst und ein zweites Zeichen dazukommt: eine kräftige Bewegung, mehrere kurz hintereinander oder ein vorhergesagtes Zyklusende.</li>
        <li><b>Sicherheitsnetz.</b> Findet sich keine leichte Phase, klingelt es pünktlich zur Weckzeit. Verschlafen gibt es nicht.</li>
      </ol>
      <h2>Aufs Handy bringen</h2>
      <p>Bewegungssensor und Mikrofon gibt das Handy nur frei, wenn die App über eine <b>https-Adresse</b> geöffnet wird, nicht als Datei oder in einer Vorschau.</p>
      <ol class="steps">
        <li>Am Computer <b>app.netlify.com/drop</b> öffnen (kostenlos) und den App-Ordner hineinziehen. Liegt die App als einzelne Datei vor, diese vorher in <b>index.html</b> umbenennen und in einen eigenen Ordner legen.</li>
        <li>Den angezeigten <b>https://…netlify.app</b>-Link auf dem Handy in Safari oder Chrome öffnen.</li>
        <li>Über <b>Teilen → Zum Home-Bildschirm</b> installieren. Beim ersten „Schlaf starten“ den Zugriff auf Bewegung <b>erlauben</b>.</li>
      </ol>
      <h2>Für eine gute Messung</h2>
      <ul class="tips">
        <li>Handy mit dem Display nach unten neben das Kissen auf die Matratze legen, nicht auf den Nachttisch.</li>
        <li>Ladekabel anschließen und die Seite offen lassen. Der Bildschirm bleibt an, wird aber dunkel.</li>
        <li>Am besten über „Zum Home-Bildschirm“ installieren. iPhone: Bitte den Lautlos-Schalter prüfen und die Lautstärke hochdrehen.</li>
        <li>Teilst du das Bett, wähle die Empfindlichkeit „Niedrig“, damit die Bewegungen deines Partners weniger zählen.</li>
        <li>Stell für die ersten Nächte zusätzlich deinen normalen Wecker auf die späteste Zeit. Ein Browser kann vom System beendet werden.</li>
      </ul>
      <h2>Grenzen</h2>
      <p>Die Phasen werden aus Bewegungen geschätzt, nicht aus Hirnströmen wie im Schlaflabor. Tief- und REM-Schlaf sehen für das Handy gleich aus (beide ruhig). Die App ist kein Medizinprodukt.</p>
      <h2>Datenschutz</h2>
      <p>Alles bleibt auf deinem Gerät. Pro Sekunde werden nur zwei Zahlen ausgewertet (Bewegungsstärke und Lautstärke). Es gibt keine Tonaufnahmen, kein Konto und keinen Server.</p>
      <button class="btn ghost wide danger" data-action="wipe">Alle Nächte löschen</button>
      ${nav('help')}
    </div>`;
  }

  function resume() {
    const c = resumeData;
    return `<div class="screen resume">
      <header class="top">${LOGO}<span class="brand">Schlafwelle</span></header>
      <h1>Das Tracking wurde unterbrochen</h1>
      <p class="lede">Seit ${fmtTime(c.start)} wurde gemessen, dann wurde die Seite neu geladen. Dein Wecker steht auf ${fmtTime(c.alarm)}.</p>
      <button class="btn primary big" data-action="resume">Tracking fortsetzen</button>
      <button class="btn ghost wide" data-action="discardResume">Nacht beenden und speichern</button>
    </div>`;
  }

  // ---------- Live-Anzeige während der Nacht ----------

  function updateTrack(full) {
    const s = session;
    if (!s || view !== 'track') return;
    const an = s.analyzer;
    const now = s.now || (s.demo ? s.start : Date.now());
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== text) el.textContent = text;
    };
    set('t-clock', fmtTime(now));
    set('t-dimclock', fmtTime(now));
    let phaseText = an.onset == null ? 'Einschlafen …' : `${PHASE_TEXT[an.currentPhase]} (geschätzt)`;
    if (now >= s.windowStart) phaseText += ' · im Weckfenster';
    set('t-phase', phaseText);
    const dot = document.getElementById('t-dot');
    if (dot) dot.className = `dot ph-${an.onset == null ? 'w' : an.currentPhase}`;
    const meter = document.getElementById('t-meter');
    if (meter) meter.style.width = `${clamp(an.lastLevel / 3, 0, 1) * 100}%`;
    set('t-onset', an.onsetTime ? fmtTime(an.onsetTime) : '–');
    set('t-moves', String(an.epochs.filter(isMoved).length));
    const next = an.nextCycleEnd(now);
    set('t-next', next ? `≈ ${fmtTime(next)}` : '–');
    if (full && liveChart) liveChart();
    const warn = document.getElementById('t-warn');
    if (warn) {
      const html = warnings().map((w) => `<li>${w}</li>`).join('');
      if (warn.innerHTML !== html) warn.innerHTML = html;
    }
  }

  const BLOCK_TEXT = {
    framed:
      'Die Seite läuft in einer Vorschau (z. B. in der Datei-Ansicht einer App). Dort sind Bewegungssensor und Mikrofon gesperrt. Öffne sie direkt in Safari oder Chrome über eine https-Adresse.',
    insecure:
      'Die Seite ist nicht über https geöffnet. Handys geben Bewegungssensor und Mikrofon nur auf https-Seiten frei. Lade sie auf einen Webspace hoch (siehe „So geht’s“).',
    file: 'Die Seite ist als Datei geöffnet. Handys sperren dann meistens Bewegungssensor und Mikrofon. Öffne sie über eine https-Adresse (siehe „So geht’s“).',
  };

  function warnings() {
    const s = session;
    if (!s || s.demo) return [];
    const out = [];
    const hub = s.hub;
    const block = BLOCK_TEXT[hub?.motionState] || BLOCK_TEXT[hub?.micState];
    if (block) out.push(`${block} Bis dahin klingelt der Wecker zur festen Zeit.`);
    if (hub?.motionState === 'denied')
      out.push(
        'Zugriff auf den Bewegungssensor wurde abgelehnt. Seite neu laden, „Schlaf starten“ tippen und „Erlauben“ wählen. Bis dahin klingelt der Wecker zur festen Zeit.',
      );
    if (hub?.motionState === 'unsupported')
      out.push('Dieses Gerät liefert keine Bewegungsdaten (z. B. ein Computer). Der Wecker klingelt zur festen Zeit.');
    if (hub?.micState === 'denied' && !block)
      out.push('Mikrofon nicht freigegeben, es wird nur die Bewegung genutzt. Das reicht für das Wecken aus.');
    if (wakeLockFailed) out.push('Der Bildschirm bleibt evtl. nicht an. Bitte die automatische Sperre ausschalten und das Ladekabel anschließen.');
    return out;
  }

  function armIdleDim() {
    clearTimeout(idleTimer);
    if (view === 'track' && session && !session.demo) idleTimer = setTimeout(() => dim(true), 20_000);
  }

  function dim(on) {
    const el = document.querySelector('.screen.track');
    if (el) el.classList.toggle('dimmed', on);
    if (!on) armIdleDim();
  }

  // ---------- Ablauf einer Nacht ----------

  function newSession({ demo, start, alarm, id }) {
    const nights = loadNights();
    return {
      id: id || `n${Date.now().toString(36)}`,
      demo,
      start,
      alarm,
      windowStart: alarm - settings.windowMin * MIN,
      settings: { windowMin: settings.windowMin, sensitivity: settings.sensitivity, useMic: settings.useMic },
      analyzer: new SleepAnalyzer({ start, sensitivity: settings.sensitivity, priorCycleMin: personalCycleMin(nights) }),
      state: 'tracking',
      snoozes: 0,
      now: null,
    };
  }

  /** Eine Sekunde Messdaten; gibt true zurück, wenn eine Minute abgeschlossen wurde. */
  function onSecond(s, t, motion, snd) {
    if (s.state !== 'tracking') return false;
    const closed = s.analyzer.addSecond(t, motion, snd);
    s.now = t;
    if (closed.length && !s.demo) persist(s);
    const d = s.analyzer.wakeDecision(t, s);
    if (d.wake) fire(s, t, d.reason);
    return closed.length > 0;
  }

  function persist(s) {
    saveCurrent({
      id: s.id,
      start: s.start,
      alarm: s.alarm,
      windowStart: s.windowStart,
      settings: s.settings,
      snapshot: s.analyzer.snapshot(),
      savedAt: Date.now(),
    });
  }

  function startLive(restore) {
    const ctx = sound.unlock(); // im Klick: Audio freischalten
    sound.keepAlive(true);
    let s;
    if (restore) {
      s = newSession({ demo: false, start: restore.start, alarm: restore.alarm, id: restore.id });
      s.windowStart = restore.windowStart;
      s.settings = restore.settings;
      s.analyzer = SleepAnalyzer.restore(restore.snapshot);
    } else {
      const now = Date.now();
      s = newSession({ demo: false, start: now, alarm: nextOccurrence(settings.alarm, now) });
    }
    s.hub = new SensorHub({
      useMic: s.settings.useMic,
      audioCtx: ctx,
      onSecond: (t, m, snd) => {
        const minute = onSecond(s, t, m, snd);
        if (s.state === 'tracking') updateTrack(minute);
      },
    });
    const started = s.hub.start(); // fragt auf dem iPhone sofort nach dem Bewegungssensor
    requestWakeLock();
    session = s;
    persist(s);
    setView('track');
    armIdleDim();
    started.then(() => updateTrack(false));
  }

  function startDemo() {
    sound.unlock();
    const alarm = nextOccurrence(settings.alarm);
    const s = newSession({ demo: true, start: alarm - 7.5 * 60 * MIN, alarm });
    const minutes = Math.ceil((s.alarm - s.start) / MIN) + 2;
    const sim = simulateNight({ minutes, seed: Math.floor(Math.random() * 1e6) + 1, cycleMin: s.analyzer.priorCycleMin });
    s.truth = sim.stages;
    const total = minutes * 60;
    const perTick = Math.ceil(total / (DEMO_SECONDS * 20));
    let sec = 0;
    session = s;
    setView('track');
    s.demoTimer = setInterval(() => {
      let minute = false;
      for (let k = 0; k < perTick && s.state === 'tracking' && sec < total; k++, sec++) {
        minute = onSecond(s, s.start + sec * 1000, sim.motion[sec], null) || minute;
      }
      if (s.state === 'tracking') updateTrack(minute);
      else clearInterval(s.demoTimer);
    }, 50);
  }

  function fire(s, t, reason) {
    s.state = 'ringing';
    s.wakeAt = t;
    s.reason = reason;
    clearInterval(s.demoTimer);
    if (s.hub) s.hub.stop(); // Mikrofon aus, bevor der Ton kommt (iOS spielt sonst leise)
    if (s.demo) s.truthAtWake = s.truth[Math.floor((t - s.start) / MIN)];
    storeNight(s);
    sound.keepAlive(false);
    sound.start(settings.tone, settings.rampSec);
    setView('alarm');
    setTimeout(() => {
      const note = document.getElementById('sound-note');
      if (note && sound.ctx && sound.ctx.state !== 'running') note.hidden = false;
    }, 1500);
  }

  function storeNight(s, extra = {}) {
    const epochs = s.analyzer.epochs;
    const end = s.wakeAt || s.now || Date.now();
    const night = {
      id: s.id,
      demo: s.demo,
      start: s.start,
      end,
      alarm: s.alarm,
      windowStart: s.windowStart,
      wakeAt: end,
      reason: s.reason,
      snoozes: s.snoozes,
      settings: s.settings,
      truthAtWake: s.truthAtWake,
      ep: packEpochs(epochs),
      summary: analyzeNight(epochs, { priorCycleMin: s.analyzer.priorCycleMin }),
      ...extra,
    };
    saveNight(night);
    if (!s.demo) clearCurrent();
    return night;
  }

  function stopAlarm() {
    const s = session;
    sound.stop();
    clearInterval(s?.snoozeTimer);
    releaseWakeLock();
    if (s) {
      const n = loadNights().find((x) => x.id === s.id);
      if (n && s.snoozes) saveNight({ ...n, snoozes: s.snoozes });
      s.state = 'done';
      reportId = s.id;
    }
    session = null;
    setView('report');
  }

  function snoozeAlarm() {
    const s = session;
    sound.stop();
    sound.keepAlive(true);
    s.state = 'snoozing';
    s.snoozes++;
    s.snoozeUntil = Date.now() + settings.snoozeMin * MIN;
    setView('snooze');
    s.snoozeTimer = setInterval(() => {
      const el = document.getElementById('s-clock');
      if (el) el.textContent = fmtTime(Date.now());
      if (Date.now() >= s.snoozeUntil) {
        clearInterval(s.snoozeTimer);
        s.state = 'ringing';
        sound.keepAlive(false);
        sound.start(settings.tone, 20);
        setView('alarm');
      }
    }, 1000);
  }

  function endManually() {
    const s = session;
    if (!s) return;
    s.hub?.stop();
    clearInterval(s.demoTimer);
    sound.keepAlive(false);
    releaseWakeLock();
    s.state = 'done';
    s.reason = 'manual';
    s.wakeAt = s.now || Date.now();
    session = null;
    if (s.analyzer.epochs.length >= 10) {
      reportId = storeNight(s).id;
      setView('report');
    } else {
      clearCurrent();
      setView('home');
      toast('Unter 10 Minuten gemessen, nichts gespeichert.');
    }
  }

  function cancelDemo() {
    const s = session;
    if (s) {
      clearInterval(s.demoTimer);
      s.state = 'done';
    }
    session = null;
    setView('home');
  }

  // ---------- Bildschirm wach halten ----------

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) {
      wakeLockFailed = true;
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLockFailed = false;
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch {
      wakeLockFailed = true;
    }
  }

  function releaseWakeLock() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && session && !session.demo && session.state !== 'done') {
      requestWakeLock();
      if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
    }
  });

  // ---------- Eingaben ----------

  let confirmTimer = null;

  const actions = {
    nav: (el) => setView(el.dataset.view),
    start: () => startLive(),
    demo: () => startDemo(),
    cancelDemo,
    stopAlarm,
    snooze: snoozeAlarm,
    retrySound: () => {
      sound.unlock();
      if (session) sound.start(settings.tone, 5);
      document.getElementById('sound-note').hidden = true;
    },
    preview: () => sound.preview(settings.tone),
    dim: () => dim(true),
    undim: () => dim(false),
    open: (el) => {
      reportId = el.dataset.id;
      setView('report');
    },
    set: (el) => {
      const { key, value } = el.dataset;
      settings[key] = typeof settings[key] === 'number' ? Number(value) : value;
      saveSettings(settings);
      if (key === 'tone') sound.preview(value);
      rerenderKeepScroll();
    },
    toggleMic: () => {
      settings.useMic = !settings.useMic;
      saveSettings(settings);
      rerenderKeepScroll();
    },
    delete: (el) => {
      if (!el.dataset.armed) {
        el.dataset.armed = '1';
        el.textContent = 'Wirklich löschen? Nochmal tippen';
        clearTimeout(confirmTimer);
        confirmTimer = setTimeout(() => {
          delete el.dataset.armed;
          el.textContent = 'Nacht löschen';
        }, 4000);
        return;
      }
      deleteNight(el.dataset.id);
      toast('Nacht gelöscht.');
      setView('history');
    },
    wipe: (el) => {
      if (!el.dataset.armed) {
        el.dataset.armed = '1';
        el.textContent = 'Wirklich alle löschen? Nochmal tippen';
        return;
      }
      loadNights().forEach((n) => deleteNight(n.id));
      toast('Alle Nächte gelöscht.');
      setView('history');
    },
    resume: () => {
      const c = resumeData;
      resumeData = null;
      startLive(c);
    },
    discardResume: () => {
      const c = resumeData;
      resumeData = null;
      reportId = saveInterrupted(c);
      setView(reportId ? 'report' : 'home');
      if (!reportId) toast('Unter 10 Minuten gemessen, nichts gespeichert.');
    },
  };

  function rerenderKeepScroll() {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  $app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !$app.contains(el)) return;
    const fn = actions[el.dataset.action];
    if (fn) fn(el, e);
  });

  $app.addEventListener('input', (e) => {
    if (e.target.id === 'alarm' && e.target.value) document.getElementById('alarm-show').textContent = e.target.value;
  });

  $app.addEventListener('click', (e) => {
    if (e.target.id === 'alarm' && e.target.showPicker) {
      try {
        e.target.showPicker();
      } catch {
        /* nicht überall erlaubt */
      }
    }
  });

  $app.addEventListener('change', (e) => {
    if (e.target.id === 'alarm' && e.target.value) {
      settings.alarm = e.target.value;
      saveSettings(settings);
      rerenderKeepScroll();
    }
  });

  // Gedrückt halten zum Beenden, damit man nachts nicht aus Versehen stoppt.
  let holdTimer = null;
  $app.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-hold]');
    armIdleDim();
    if (!el) return;
    el.classList.add('holding');
    holdTimer = setTimeout(() => {
      el.classList.remove('holding');
      if (el.dataset.hold === 'end') endManually();
    }, 1200);
  });
  const cancelHold = () => {
    clearTimeout(holdTimer);
    document.querySelectorAll('.holding').forEach((el) => el.classList.remove('holding'));
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => $app.addEventListener(ev, cancelHold));

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  // ---------- Start ----------

  function saveInterrupted(c) {
    const an = SleepAnalyzer.restore(c.snapshot);
    clearCurrent();
    if (an.epochs.length < 10) return null;
    const s = {
      id: c.id,
      demo: false,
      start: c.start,
      alarm: c.alarm,
      windowStart: c.windowStart,
      settings: c.settings,
      analyzer: an,
      reason: 'interrupted',
      snoozes: 0,
      wakeAt: an.start + an.epochs.length * MIN,
    };
    return storeNight(s).id;
  }

  const pending = loadCurrent();
  if (pending && pending.snapshot) {
    if (Date.now() < pending.alarm + 30 * MIN) {
      resumeData = pending;
      view = 'resume';
    } else {
      saveInterrupted(pending);
    }
  }
  render();

  // Uhrzeiten auf dem Startbildschirm aktuell halten.
  setInterval(() => {
    if (view === 'home' && document.activeElement?.id !== 'alarm') rerenderKeepScroll();
  }, 60_000);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
