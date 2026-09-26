/* Restaurant Dalmatia – Öffnungszeiten-Anzeigen, Hinweis-Banner, Mobilmenü, Speisekarte drucken.
   Die Zeiten selbst stehen ausschließlich in assets/js/oeffnungszeiten.js. */
(function () {
  "use strict";

  var DAY_KEYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  var DAY_NAMES = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var DAY_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var SCHEMA_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  /* Sichtbarer Bereich der Zeitleisten: 10:00 bis 24:00 Uhr */
  var SCALE_START = 10 * 60;
  var SCALE_END = 24 * 60;

  /* ---------- Konfiguration einlesen ---------- */

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hhmm(minutes) { return pad(Math.floor(minutes / 60) % 24 || (minutes >= 1440 ? 24 : 0)) + ":" + pad(minutes % 60); }

  function parseSlot(text) {
    var m = /^\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})\s*$/.exec(String(text));
    if (!m) {
      if (window.console) console.warn("Öffnungszeiten: unbekanntes Format", text);
      return null;
    }
    var from = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    var to = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
    if (to <= from) to += 24 * 60; /* z. B. 18:00-00:00 */
    return { from: from, to: to, label: hhmm(from) + "–" + hhmm(to) };
  }

  function parseSlots(list) {
    return (list || []).map(parseSlot).filter(Boolean).sort(function (a, b) { return a.from - b.from; });
  }

  /* Tage werden als fortlaufende Zahl gerechnet (Tage seit 1.1.1970), das umgeht Sommerzeit-Probleme. */
  function dayNumber(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
  function weekdayOf(n) { return (n + 4) % 7; }
  function dateOf(n) { return new Date(n * 864e5); }
  function parseDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || "").trim());
    return m ? dayNumber(+m[1], +m[2], +m[3]) : NaN;
  }

  var CFG = window.DALMATIA_ZEITEN || {};
  var REGULAR = {};
  DAY_KEYS.forEach(function (key, i) { REGULAR[i] = parseSlots((CFG.woche || {})[key]); });

  var EXCEPTIONS = (CFG.ausnahmen || []).map(function (e) {
    var from = parseDate(e.von);
    var to = e.bis ? parseDate(e.bis) : from;
    if (isNaN(from) || isNaN(to)) {
      if (window.console) console.warn("Öffnungszeiten: Ausnahme mit ungültigem Datum", e);
      return null;
    }
    return { from: from, to: Math.max(from, to), slots: parseSlots(e.zeiten), note: String(e.hinweis || "").trim() };
  }).filter(Boolean);

  var NOTICE_DAYS = typeof CFG.hinweisTageVorher === "number" ? CFG.hinweisTageVorher : 14;

  /* ---------- Gesetzliche Feiertage in Hessen ---------- */

  var holidayCache = {};
  function easterSunday(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return dayNumber(y, month, day);
  }
  function holidaysOf(y) {
    if (holidayCache[y]) return holidayCache[y];
    var e = easterSunday(y), list = {};
    list[dayNumber(y, 1, 1)] = "Neujahr";
    list[e - 2] = "Karfreitag";
    list[e] = "Ostersonntag";
    list[e + 1] = "Ostermontag";
    list[dayNumber(y, 5, 1)] = "Tag der Arbeit";
    list[e + 39] = "Christi Himmelfahrt";
    list[e + 49] = "Pfingstsonntag";
    list[e + 50] = "Pfingstmontag";
    list[e + 60] = "Fronleichnam";
    list[dayNumber(y, 10, 3)] = "Tag der Deutschen Einheit";
    list[dayNumber(y, 12, 25)] = "1. Weihnachtstag";
    list[dayNumber(y, 12, 26)] = "2. Weihnachtstag";
    return (holidayCache[y] = list);
  }
  function holidayName(n) { return holidaysOf(dateOf(n).getUTCFullYear())[n] || null; }

  /* Öffnungszeiten für einen bestimmten Tag – Ausnahmen gehen vor, Feiertage werden markiert */
  function hoursFor(n) {
    for (var i = EXCEPTIONS.length - 1; i >= 0; i--) {
      var e = EXCEPTIONS[i];
      if (n >= e.from && n <= e.to) return { slots: e.slots, kind: "exception", note: e.note };
    }
    var holiday = holidayName(n);
    /* Feiertag nur melden, wenn regulär geöffnet wäre (sonst ist es ohnehin Ruhetag) */
    if (holiday && REGULAR[weekdayOf(n)].length) return { slots: REGULAR[weekdayOf(n)], kind: "holiday", note: holiday };
    return { slots: REGULAR[weekdayOf(n)], kind: "regular", note: "" };
  }

  /* ---------- Formatierung ---------- */

  var longDate;
  try {
    longDate = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
  } catch (e) { longDate = null; }

  function fmtLong(n) {
    var d = dateOf(n);
    return longDate ? longDate.format(d) : d.getUTCDate() + "." + (d.getUTCMonth() + 1) + ".";
  }
  function fmtShort(n) { var d = dateOf(n); return d.getUTCDate() + "." + (d.getUTCMonth() + 1) + "."; }
  function fmtSlots(slots, sep) { return slots.map(function (s) { return s.label; }).join(sep || " · "); }
  function fmtRange(from, to) {
    if (from === to) return "am " + fmtLong(from);
    var a = dateOf(from), b = dateOf(to);
    if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
      return "vom " + a.getUTCDate() + ". bis " + fmtLong(to);
    }
    return "vom " + fmtLong(from) + " bis " + fmtLong(to);
  }
  function formatDuration(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return m ? h + " Std. " + m + " Min." : h + " Std.";
  }

  /* Aktuelle Zeit in Rodgau (Europe/Berlin), unabhängig von der Zeitzone des Besuchers */
  function nowInBerlin() {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).formatToParts(new Date());
      var p = {};
      parts.forEach(function (x) { p[x.type] = x.value; });
      return { n: dayNumber(+p.year, +p.month, +p.day), minutes: parseInt(p.hour, 10) * 60 + parseInt(p.minute, 10) };
    } catch (e) {
      var d = new Date();
      return { n: dayNumber(d.getFullYear(), d.getMonth() + 1, d.getDate()), minutes: d.getHours() * 60 + d.getMinutes() };
    }
  }

  /* ---------- „Jetzt geöffnet“ ---------- */

  function openStatus(now) {
    var today = hoursFor(now.n);
    if (today.kind === "holiday") {
      return { state: "unknown", text: "Heute Feiertag (" + today.note + ") · Zeiten können abweichen" };
    }
    for (var i = 0; i < today.slots.length; i++) {
      var s = today.slots[i];
      if (now.minutes >= s.from && now.minutes < s.to) {
        return { state: "open", text: "Jetzt geöffnet · bis " + hhmm(s.to) + " Uhr" };
      }
    }
    for (var j = 0; j < today.slots.length; j++) {
      if (today.slots[j].from > now.minutes) {
        return { state: "closed", text: "Geschlossen · öffnet heute um " + hhmm(today.slots[j].from) + " Uhr" };
      }
    }
    var prefix = today.kind === "exception" && !today.slots.length
      ? "Heute geschlossen" + (today.note ? " (" + today.note + ")" : "")
      : "Geschlossen";
    for (var k = 1; k <= 90; k++) {
      var h = hoursFor(now.n + k);
      if (h.slots.length) {
        var wd = weekdayOf(now.n + k);
        var when = k === 1 ? "morgen" : k < 7 ? DAY_NAMES[wd] : DAY_NAMES[wd] + ", " + fmtShort(now.n + k) + ",";
        return { state: "closed", text: prefix + " · öffnet " + when + " um " + hhmm(h.slots[0].from) + " Uhr" };
      }
    }
    return { state: "closed", text: prefix };
  }

  /* ---------- Zeitleisten ---------- */

  function toPercent(minutes) {
    var clamped = Math.min(Math.max(minutes, SCALE_START), SCALE_END);
    return ((clamped - SCALE_START) / (SCALE_END - SCALE_START)) * 100;
  }

  function drawTrack(track, slots, opts) {
    opts = opts || {};
    track.textContent = "";
    slots.forEach(function (slot) {
      var seg = document.createElement("span");
      seg.className = "seg";
      if (opts.uncertain) seg.classList.add("is-uncertain");
      if (opts.now && opts.now.minutes >= slot.to) seg.classList.add("is-past");
      seg.style.left = toPercent(slot.from) + "%";
      seg.style.width = (toPercent(slot.to) - toPercent(slot.from)) + "%";
      seg.setAttribute("data-from", hhmm(slot.from));
      seg.setAttribute("data-to", hhmm(slot.to));
      seg.setAttribute("data-minutes", String(slot.to - slot.from));
      if (opts.label) seg.setAttribute("data-label", opts.label);
      track.appendChild(seg);
    });
    if (opts.now && opts.now.minutes >= SCALE_START && opts.now.minutes <= SCALE_END) {
      var marker = document.createElement("span");
      marker.className = "now";
      marker.style.left = toPercent(opts.now.minutes) + "%";
      marker.title = "Jetzt: " + hhmm(opts.now.minutes) + " Uhr";
      track.appendChild(marker);
    }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  var builtForDay = null;

  function buildWeek(now) {
    var list = document.querySelector("[data-week-rows]");
    if (!list) return;
    list.textContent = "";
    var todayWd = weekdayOf(now.n);
    WEEK_ORDER.forEach(function (d) {
      var slots = REGULAR[d];
      var row = el("li", "week-row");
      row.setAttribute("data-day", String(d));
      row.appendChild(el("span", "week-day", DAY_NAMES[d]));
      var track = el("span", "week-track");
      track.setAttribute("aria-hidden", "true");
      track.setAttribute("data-track", "");
      row.appendChild(track);
      row.appendChild(el("span", "week-time", slots.length ? fmtSlots(slots) : "Ruhetag"));

      /* Abweichung in den nächsten 7 Tagen? */
      var date = now.n + ((d - todayWd + 7) % 7);
      var h = hoursFor(date);
      /* an einem Ruhetag ist „geschlossen“ bzw. „Feiertag“ keine Neuigkeit */
      var redundant = !slots.length && (h.kind === "holiday" || !h.slots.length);
      if (h.kind !== "regular" && !redundant) {
        var note;
        if (h.kind === "holiday") {
          note = fmtShort(date) + " " + h.note + " – Zeiten können abweichen";
        } else {
          note = fmtShort(date) + (h.note ? " " + h.note : "") + " – " +
            (h.slots.length ? "geöffnet " + fmtSlots(h.slots, " & ") + " Uhr" : "geschlossen");
        }
        row.appendChild(el("span", "week-note week-note-" + h.kind, note));
        row.classList.add("has-note");
        row.setAttribute("data-override", h.kind);
      }
      list.appendChild(row);
    });
  }

  function update() {
    var now = nowInBerlin();
    var s = openStatus(now);
    var today = hoursFor(now.n);

    document.querySelectorAll("[data-open-status]").forEach(function (status) {
      status.classList.toggle("is-open", s.state === "open");
      status.classList.toggle("is-closed", s.state === "closed");
      status.classList.toggle("is-unknown", s.state === "unknown");
      status.querySelector(".status-text").textContent = s.text;
    });

    /* Heute (Hero-Karte) */
    var todayLabel = document.querySelector("[data-today-label]");
    if (todayLabel) {
      var extra = today.kind === "holiday" ? " · " + today.note : today.kind === "exception" && today.note ? " · " + today.note : "";
      todayLabel.textContent = "Heute, " + DAY_NAMES[weekdayOf(now.n)] + extra;
    }
    var todayEl = document.querySelector("[data-today-hours]");
    if (todayEl) {
      todayEl.textContent = "";
      if (!today.slots.length) todayEl.textContent = today.kind === "exception" ? "Geschlossen" : "Ruhetag";
      today.slots.forEach(function (slot, i) {
        if (i) todayEl.appendChild(document.createElement("br"));
        todayEl.appendChild(document.createTextNode(hhmm(slot.from) + " – " + hhmm(slot.to)));
      });
    }
    var dayTrack = document.querySelector("[data-daybar] [data-track]");
    if (dayTrack) drawTrack(dayTrack, today.slots, { now: now, uncertain: today.kind === "holiday" });

    /* Woche */
    if (builtForDay !== now.n) {
      buildWeek(now);
      builtForDay = now.n;
    }
    var todayWd = weekdayOf(now.n);
    document.querySelectorAll(".week-row[data-day]").forEach(function (row) {
      var d = parseInt(row.getAttribute("data-day"), 10);
      var isToday = d === todayWd;
      row.classList.toggle("is-today", isToday);
      drawTrack(row.querySelector("[data-track]"), REGULAR[d], {
        now: isToday ? now : null,
        label: DAY_NAMES[d],
        uncertain: row.getAttribute("data-override") === "holiday"
      });
    });
    hideTip();
  }

  /* ---------- Zusammenfassung (Footer, gedruckte Karte) ---------- */

  function summaryLines() {
    var groups = [];
    WEEK_ORDER.forEach(function (d) {
      var key = fmtSlots(REGULAR[d], " & ");
      var last = groups[groups.length - 1];
      if (last && last.key === key) last.days.push(d);
      else groups.push({ key: key, days: [d] });
    });
    return groups.map(function (g) {
      var days = g.days.length > 1 ? DAY_SHORT[g.days[0]] + "–" + DAY_SHORT[g.days[g.days.length - 1]] : DAY_SHORT[g.days[0]];
      return days + " " + (g.key || "Ruhetag");
    });
  }

  function renderSummaries() {
    var lines = summaryLines();
    document.querySelectorAll("[data-hours-summary]").forEach(function (target) {
      target.textContent = "";
      lines.forEach(function (line, i) {
        if (i) target.appendChild(document.createElement("br"));
        target.appendChild(document.createTextNode(line));
      });
    });
    document.querySelectorAll("[data-hours-inline]").forEach(function (target) {
      target.textContent = lines.join(" · ");
    });
  }

  /* ---------- Strukturierte Daten für Google ---------- */

  function updateStructuredData(now) {
    var script = document.querySelector('script[type="application/ld+json"]');
    if (!script) return;
    var data;
    try { data = JSON.parse(script.textContent); } catch (e) { return; }

    var bySlot = {};
    [0, 1, 2, 3, 4, 5, 6].forEach(function (d) {
      REGULAR[d].forEach(function (slot) {
        var key = hhmm(slot.from) + "|" + hhmm(slot.to % 1440);
        (bySlot[key] = bySlot[key] || []).push(SCHEMA_DAYS[d]);
      });
    });
    data.openingHoursSpecification = Object.keys(bySlot).map(function (key) {
      var t = key.split("|");
      return { "@type": "OpeningHoursSpecification", dayOfWeek: bySlot[key], opens: t[0], closes: t[1] };
    });

    var iso = function (n) { var d = dateOf(n); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
    var special = [];
    EXCEPTIONS.forEach(function (e) {
      if (e.to < now.n) return;
      var slots = e.slots.length ? e.slots : [{ from: 0, to: 0 }];
      slots.forEach(function (slot) {
        special.push({
          "@type": "OpeningHoursSpecification",
          validFrom: iso(e.from), validThrough: iso(e.to),
          opens: hhmm(slot.from), closes: hhmm(slot.to % 1440)
        });
      });
    });
    if (special.length) data.specialOpeningHoursSpecification = special;
    else delete data.specialOpeningHoursSpecification;

    script.textContent = JSON.stringify(data, null, 2);
  }

  /* ---------- Hinweis-Banner (Urlaub, Sonderzeiten) ---------- */

  function renderNotice(now) {
    var box = document.querySelector("[data-notice]");
    if (!box) return;
    var upcoming = EXCEPTIONS.filter(function (e) {
      return e.to >= now.n && e.from <= now.n + NOTICE_DAYS;
    }).sort(function (a, b) { return a.from - b.from; });
    if (!upcoming.length) { box.hidden = true; return; }

    var texts = upcoming.slice(0, 2).map(function (e) {
      var closed = !e.slots.length;
      var title = e.note || (closed ? "Hinweis" : "Geänderte Öffnungszeiten");
      var active = e.from <= now.n;
      if (closed && active) {
        return title + ": Wir haben " + (e.to === now.n ? "heute" : "bis einschließlich " + fmtLong(e.to)) + " geschlossen.";
      }
      if (closed) return title + ": Wir haben " + fmtRange(e.from, e.to) + " geschlossen.";
      return title + ": " + (active && e.to === now.n ? "heute" : fmtRange(e.from, e.to)) + " geöffnet von " + fmtSlots(e.slots, " & ") + " Uhr.";
    });
    var message = texts.join(" ");

    try { if (sessionStorage.getItem("dalmatia-notice") === message) { box.hidden = true; return; } } catch (e) { /* ohne Speicher einfach anzeigen */ }

    box.querySelector("[data-notice-text]").textContent = message;
    box.hidden = false;
    var close = box.querySelector("[data-notice-close]");
    if (close) {
      close.onclick = function () {
        box.hidden = true;
        try { sessionStorage.setItem("dalmatia-notice", message); } catch (e) { /* egal */ }
      };
    }
  }

  /* ---------- Tooltip für die Wochen-Zeitleiste ---------- */

  var week = document.querySelector("[data-week]");
  var tip = week && week.querySelector(".week-tip");
  var active = null;

  function hideTip() {
    if (active) active.classList.remove("is-active");
    active = null;
    if (tip) tip.hidden = true;
  }

  function showTip(seg) {
    if (active) active.classList.remove("is-active");
    active = seg;
    seg.classList.add("is-active");
    tip.textContent = "";
    tip.appendChild(el("strong", null, seg.getAttribute("data-from") + " – " + seg.getAttribute("data-to") + " Uhr"));
    tip.appendChild(el("span", null, seg.getAttribute("data-label") + " · " + formatDuration(parseInt(seg.getAttribute("data-minutes"), 10)) + " geöffnet"));
    var box = week.getBoundingClientRect();
    var r = seg.getBoundingClientRect();
    tip.hidden = false;
    var half = tip.offsetWidth / 2;
    var x = Math.min(Math.max(r.left + r.width / 2 - box.left, half), box.width - half);
    tip.style.left = x + "px";
    tip.style.top = (r.top - box.top) + "px";
  }

  if (week && tip) {
    week.addEventListener("pointerover", function (e) {
      var seg = e.target.closest(".seg");
      if (seg && week.contains(seg)) showTip(seg);
    });
    week.addEventListener("pointerout", function (e) {
      var to = e.relatedTarget;
      if (e.target.closest(".seg") && !(to && to.closest && to.closest(".seg"))) hideTip();
    });
    week.addEventListener("click", function (e) {
      var seg = e.target.closest(".seg");
      if (seg) showTip(seg); else hideTip();
    });
  }

  /* ---------- Start ---------- */

  var start = nowInBerlin();
  renderSummaries();
  updateStructuredData(start);
  renderNotice(start);
  update();
  setInterval(update, 60 * 1000);

  /* ---------- Speisekarte drucken ---------- */

  document.querySelectorAll("[data-print-menu]").forEach(function (button) {
    button.addEventListener("click", function () {
      document.body.classList.add("print-menu");
      window.print();
    });
  });
  window.addEventListener("afterprint", function () { document.body.classList.remove("print-menu"); });

  /* ---------- Mobilmenü ---------- */

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    var label = toggle.querySelector(".visually-hidden");
    var setOpen = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (label) label.textContent = open ? "Menü schließen" : "Menü öffnen";
    };
    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  /* ---------- Jahr im Footer ---------- */

  var year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());
})();
