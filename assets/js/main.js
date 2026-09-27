/* Restaurant Dalmatia – Öffnungszeiten-Anzeigen, Hinweis-Banner, Navigation, Speisekarte drucken.
   Die Zeiten selbst stehen ausschließlich in assets/js/oeffnungszeiten.js. */
(function () {
  "use strict";

  var DAY_KEYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  var SCHEMA_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  /* ---------- Sprache (Deutsch oder Englisch mit ?lang=en, siehe i18n.js) ---------- */

  var EN = window.DALMATIA_LANG === "en";
  var LOCALE = EN ? "en-GB" : "de-DE";
  var DAY_NAMES = EN
    ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    : ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var DAY_SHORT = EN ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var PHONE = EN ? "+49 6106 2789882" : "06106 2789882";
  var HOLIDAYS_EN = {
    "Neujahr": "New Year’s Day", "Karfreitag": "Good Friday", "Ostersonntag": "Easter Sunday", "Ostermontag": "Easter Monday",
    "Tag der Arbeit": "Labour Day", "Christi Himmelfahrt": "Ascension Day", "Pfingstsonntag": "Whit Sunday",
    "Pfingstmontag": "Whit Monday", "Fronleichnam": "Corpus Christi", "Tag der Deutschen Einheit": "German Unity Day",
    "1. Weihnachtstag": "Christmas Day", "2. Weihnachtstag": "Boxing Day"
  };
  var T = EN ? {
    phoneHours: "Opening hours by phone: ",
    openUntil: function (t) { return "Open now · until " + t; },
    closesIn: function (m, t) { return "Open now · closes in " + m + " min (" + t + ")"; },
    opensIn: function (m, t) { return "Closed · opens in " + m + " min (" + t + ")"; },
    kitchenLeft: function (m) { return " · hot food for another " + m + " min"; },
    openUntilShort: function (t) { return "Open until " + t; },
    holidayToday: function (n) { return "Public holiday today (" + n + ") · hours may differ"; },
    holidayShort: "Public holiday",
    opensToday: function (t) { return "Closed · opens today at " + t; },
    opensAtShort: function (t) { return "Opens at " + t; },
    closedToday: function (note) { return "Closed today" + (note ? " (" + note + ")" : ""); },
    closed: "Closed",
    opensWhen: function (prefix, k, wd, n, t) {
      var when = k === 1 ? "tomorrow" : "on " + DAY_NAMES[wd] + (k < 7 ? "" : ", " + fmtShort(n));
      return prefix + " · opens " + when + " at " + t;
    },
    holidayHint: " (public holiday – hours may differ)",
    now: function (t) { return "Now: " + t; },
    restDay: "Closed",
    noteHoliday: function (d, name) { return d + ": " + name + " – hours may differ"; },
    noteException: function (d, note, slots) { return d + ": " + (note ? note + " – " : "") + (slots ? "open " + slots : "closed"); },
    today: function (day) { return "Today, " + day; },
    summaryClosed: "closed",
    noticeClosedActive: function (title, isToday, until) { return title + ": We are closed " + (isToday ? "today" : "until " + until + " (inclusive)") + "."; },
    noticeClosed: function (title, range) { return title + ": We are closed " + range + "."; },
    noticeSpecial: function (title, when, slots) { return title + ": " + when + " open " + slots + "."; },
    noticeDefaultClosed: "Notice",
    noticeDefaultSpecial: "Changed opening hours",
    todayWord: "today",
    rangeSame: function (d) { return "on " + d; },
    rangeMonth: function (a, b) { return "from " + a + " to " + b; },
    range: function (a, b) { return "from " + a + " to " + b; },
    duration: function (h, m) { return m ? h + " h " + m + " min" : h + " h"; },
    tip: function (a, b) { return a + " – " + b; },
    tipSub: function (day, dur) { return day + " · open " + dur; },
    and: " and ",
    dcException: function (note, slots) { return (note ? note + ": " : "") + (slots ? "open " + slots + "." : "closed."); },
    dcHoliday: function (name, slots) { return name + " (public holiday). Usually open " + slots + " – hours may differ on public holidays, please call ahead."; },
    dcOpen: function (slots) { return "Open " + slots + "."; },
    dcClosed: "Closed on this day (rest day).",
    dcPast: "This date is in the past. ",
    kitchen: function (t) { return "Hot food until " + t; },
    kitchenLate: function (t) { return "No hot food after " + t; },
    kitchenClosed: "kitchen closed",
    tipKitchen: function (t) { return "Hot food until " + t; },
    dcKitchen: function (t) { return " Hot food until " + t + "."; },
    searchPh: "Search dishes or numbers …",
    searchFound: function (n) { return n === 1 ? "1 dish found" : n + " dishes found"; },
    searchNone: "No dish found",
    priceRange: function (a, b) { return "€" + a.toFixed(2) + "–" + b.toFixed(2); },
    menuOpen: "Open menu",
    menuClose: "Close menu",
    menuName: "Menu",
    swipeLabel: "Glossary – scroll sideways for more terms"
  } : {
    phoneHours: "Öffnungszeiten telefonisch: ",
    openUntil: function (t) { return "Jetzt geöffnet · bis " + t + " Uhr"; },
    closesIn: function (m, t) { return "Jetzt geöffnet · schließt in " + m + " Min. (" + t + " Uhr)"; },
    opensIn: function (m, t) { return "Geschlossen · öffnet in " + m + " Min. (" + t + " Uhr)"; },
    kitchenLeft: function (m) { return " · warme Küche noch " + m + " Min."; },
    openUntilShort: function (t) { return "Geöffnet bis " + t; },
    holidayToday: function (n) { return "Heute Feiertag (" + n + ") · Zeiten können abweichen"; },
    holidayShort: "Heute Feiertag",
    opensToday: function (t) { return "Geschlossen · öffnet heute um " + t + " Uhr"; },
    opensAtShort: function (t) { return "Öffnet um " + t; },
    closedToday: function (note) { return "Heute geschlossen" + (note ? " (" + note + ")" : ""); },
    closed: "Geschlossen",
    opensWhen: function (prefix, k, wd, n, t) {
      var when = k === 1 ? "morgen" : k < 7 ? DAY_NAMES[wd] : DAY_NAMES[wd] + ", " + fmtShort(n) + ",";
      return prefix + " · öffnet " + when + " um " + t + " Uhr";
    },
    holidayHint: " (Feiertag – Zeiten können abweichen)",
    now: function (t) { return "Jetzt: " + t + " Uhr"; },
    restDay: "Ruhetag",
    noteHoliday: function (d, name) { return d + ": " + name + " – Zeiten können abweichen"; },
    noteException: function (d, note, slots) { return d + ": " + (note ? note + " – " : "") + (slots ? "geöffnet " + slots + " Uhr" : "geschlossen"); },
    today: function (day) { return "Heute, " + day; },
    summaryClosed: "Ruhetag",
    noticeClosedActive: function (title, isToday, until) { return title + ": Wir haben " + (isToday ? "heute" : "bis einschließlich " + until) + " geschlossen."; },
    noticeClosed: function (title, range) { return title + ": Wir haben " + range + " geschlossen."; },
    noticeSpecial: function (title, when, slots) { return title + ": " + when + " geöffnet von " + slots + " Uhr."; },
    noticeDefaultClosed: "Hinweis",
    noticeDefaultSpecial: "Geänderte Öffnungszeiten",
    todayWord: "heute",
    rangeSame: function (d) { return "am " + d; },
    rangeMonth: function (a, b) { return "vom " + a + ". bis " + b; },
    range: function (a, b) { return "vom " + a + " bis " + b; },
    duration: function (h, m) { return m ? h + " Std. " + m + " Min." : h + " Std."; },
    tip: function (a, b) { return a + " – " + b + " Uhr"; },
    tipSub: function (day, dur) { return day + " · " + dur + " geöffnet"; },
    and: " und ",
    dcException: function (note, slots) { return (note ? note + ": " : "") + (slots ? "geöffnet " + slots + " Uhr." : "geschlossen."); },
    dcHoliday: function (name, slots) { return name + " (Feiertag). Regulär geöffnet " + slots + " Uhr – an Feiertagen können die Zeiten abweichen, bitte kurz anrufen."; },
    dcOpen: function (slots) { return "Geöffnet " + slots + " Uhr."; },
    dcClosed: "Ruhetag – an diesem Tag ist geschlossen.",
    dcPast: "Dieses Datum liegt in der Vergangenheit. ",
    kitchen: function (t) { return "Warme Küche bis " + t + " Uhr"; },
    kitchenLate: function (t) { return "Nach " + t + " Uhr keine warme Küche"; },
    kitchenClosed: "warme Küche geschlossen",
    tipKitchen: function (t) { return "Warme Küche bis " + t + " Uhr"; },
    dcKitchen: function (t) { return " Warme Küche bis " + t + " Uhr."; },
    searchPh: "Gericht oder Nr. suchen …",
    searchFound: function (n) { return n === 1 ? "1 Gericht gefunden" : n + " Gerichte gefunden"; },
    searchNone: "Kein Gericht gefunden",
    priceRange: function (a, b) { return (a.toFixed(2) + "–" + b.toFixed(2)).replace(/\./g, ",") + " €"; },
    menuOpen: "Menü öffnen",
    menuClose: "Menü schließen",
    menuName: "Speisekarte",
    swipeLabel: "Lexikon – seitlich blättern für weitere Begriffe"
  };

  /* Sichtbarer Bereich der Zeitleisten: 10:00 bis 24:00 Uhr */
  var SCALE_START = 10 * 60;
  var SCALE_END = 24 * 60;

  function warn() {
    if (window.console && console.warn) console.warn.apply(console, ["Öffnungszeiten:"].concat([].slice.call(arguments)));
  }

  /* ---------- Hilfsfunktionen ---------- */

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /* Minuten → "HH:MM". Genau Mitternacht am Ende eines Tages wird als 24:00 geschrieben. */
  function hhmm(minutes) {
    if (minutes === 1440) return "24:00";
    return pad(Math.floor(minutes / 60) % 24) + ":" + pad(minutes % 60);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ---------- Konfiguration einlesen ---------- */

  function parseSlot(text) {
    var m = /^\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})\s*$/.exec(String(text));
    if (!m || +m[1] > 24 || +m[3] > 24 || +m[2] > 59 || +m[4] > 59) {
      warn("unbekanntes Zeitformat, erwartet z. B. \"11:30-14:30\":", text);
      return null;
    }
    var from = +m[1] * 60 + +m[2];
    var to = +m[3] * 60 + +m[4];
    if (to <= from) to += 24 * 60; /* über Mitternacht, z. B. 18:00-00:30 */
    return { from: from, to: to, label: hhmm(from) + "–" + hhmm(to) };
  }

  function parseSlots(list) {
    if (list != null && !Array.isArray(list)) list = [list];
    return (list || []).map(parseSlot).filter(Boolean).sort(function (a, b) { return a.from - b.from; });
  }

  /* Tage als fortlaufende Zahl (Tage seit 1.1.1970) – so gibt es keine Sommerzeit-Probleme. */
  function dayNumber(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
  function weekdayOf(n) { return ((n % 7) + 11) % 7; } /* 1.1.1970 war ein Donnerstag */
  function dateOf(n) { return new Date(n * 864e5); }
  function parseDate(text) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(text || "").trim());
    if (!m) return NaN;
    var n = dayNumber(+m[1], +m[2], +m[3]);
    var d = dateOf(n);
    /* gibt es das Datum wirklich? (z. B. kein 30. Februar) */
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() === +m[3] ? n : NaN;
  }

  var CFG = window.DALMATIA_ZEITEN;
  var CONFIG_OK = !!(CFG && CFG.woche && typeof CFG.woche === "object");
  if (!CONFIG_OK) {
    if (window.console && console.error) {
      console.error("Öffnungszeiten: assets/js/oeffnungszeiten.js fehlt oder enthält einen Tippfehler (z. B. ein fehlendes Komma).");
    }
    CFG = { woche: {}, ausnahmen: [] };
  }

  Object.keys(CFG.woche).forEach(function (key) {
    if (DAY_KEYS.indexOf(key.toLowerCase()) < 0) warn("unbekannter Wochentag \"" + key + "\" – erlaubt sind montag … sonntag");
  });

  var REGULAR = {};
  DAY_KEYS.forEach(function (key, i) {
    var value = CFG.woche[key];
    if (value === undefined) {
      Object.keys(CFG.woche).forEach(function (k) { if (k.toLowerCase() === key) value = CFG.woche[k]; });
    }
    REGULAR[i] = parseSlots(value);
  });

  var EXCEPTIONS = (CFG.ausnahmen || []).map(function (e) {
    if (!e) return null;
    var from = parseDate(e.von);
    var to = e.bis ? parseDate(e.bis) : from;
    if (isNaN(from) || isNaN(to)) {
      warn("Ausnahme mit ungültigem Datum (Format JJJJ-MM-TT):", e);
      return null;
    }
    if (to < from) warn("Ausnahme endet vor ihrem Beginn – bitte von/bis prüfen:", e);
    var note = EN && e.hinweisEn ? e.hinweisEn : e.hinweis;
    return { from: Math.min(from, to), to: Math.max(from, to), slots: parseSlots(e.zeiten), note: String(note || "").trim() };
  }).filter(Boolean);

  /* Warme Küche bis … (Minuten ab Mitternacht) */
  var KITCHEN_END = null;
  if (CFG.warmeKueche) {
    var km = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(String(CFG.warmeKueche));
    if (km && +km[1] < 24 && +km[2] < 60) KITCHEN_END = +km[1] * 60 + +km[2];
    else warn("warmeKueche: unbekanntes Format, erwartet z. B. \"21:30\":", CFG.warmeKueche);
  }
  /* liegt das Küchenende innerhalb dieser Öffnungszeit? */
  function kitchenCut(slot) {
    return KITCHEN_END != null && KITCHEN_END > slot.from && KITCHEN_END < slot.to ? KITCHEN_END : null;
  }

  var NOTICE_DAYS = typeof CFG.hinweisTageVorher === "number" && CFG.hinweisTageVorher >= 0 ? CFG.hinweisTageVorher : 14;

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
  function holidayName(n) {
    var name = holidaysOf(dateOf(n).getUTCFullYear())[n] || null;
    return name && EN ? HOLIDAYS_EN[name] || name : name;
  }

  /* Öffnungszeiten für einen bestimmten Tag – Ausnahmen gehen vor, Feiertage werden markiert */
  function hoursFor(n) {
    for (var i = EXCEPTIONS.length - 1; i >= 0; i--) {
      var e = EXCEPTIONS[i];
      if (n >= e.from && n <= e.to) return { slots: e.slots, kind: "exception", note: e.note };
    }
    var regular = REGULAR[weekdayOf(n)];
    var holiday = holidayName(n);
    /* Feiertag nur melden, wenn regulär geöffnet wäre (sonst ist ohnehin Ruhetag) */
    if (holiday && regular.length) return { slots: regular, kind: "holiday", note: holiday };
    return { slots: regular, kind: "regular", note: "" };
  }

  /* ---------- Formatierung ---------- */

  var longDate = null, shortDate = null;
  try {
    longDate = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", timeZone: "UTC" });
    shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  } catch (e) { /* Fallback unten */ }

  function fmtLong(n) {
    var d = dateOf(n);
    return longDate ? longDate.format(d) : d.getUTCDate() + "." + (d.getUTCMonth() + 1) + ".";
  }
  function fmtShort(n) {
    var d = dateOf(n);
    if (EN && shortDate) return shortDate.format(d);
    return d.getUTCDate() + "." + (d.getUTCMonth() + 1) + ".";
  }
  function fmtSlots(slots, sep) { return slots.map(function (s) { return s.label; }).join(sep || " · "); }
  function fmtRange(from, to) {
    if (from === to) return T.rangeSame(fmtLong(from));
    var a = dateOf(from), b = dateOf(to);
    if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
      return T.rangeMonth(a.getUTCDate(), fmtLong(to));
    }
    return T.range(fmtLong(from), fmtLong(to));
  }
  function formatDuration(minutes) { return T.duration(Math.floor(minutes / 60), minutes % 60); }

  /* Aktuelle Zeit in Rodgau (Europe/Berlin), unabhängig von der Zeitzone des Besuchers */
  function nowInBerlin() {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).formatToParts(new Date());
      var p = {};
      parts.forEach(function (x) { p[x.type] = x.value; });
      return { n: dayNumber(+p.year, +p.month, +p.day), minutes: (+p.hour % 24) * 60 + +p.minute };
    } catch (e) {
      var d = new Date();
      return { n: dayNumber(d.getFullYear(), d.getMonth() + 1, d.getDate()), minutes: d.getHours() * 60 + d.getMinutes() };
    }
  }

  /* ---------- „Jetzt geöffnet“ ---------- */

  function openStatus(now) {
    if (!CONFIG_OK) return { state: "unknown", text: T.phoneHours + PHONE, short: PHONE };

    /* läuft noch eine Öffnungszeit von gestern über Mitternacht? */
    var yesterday = hoursFor(now.n - 1);
    for (var y = 0; y < yesterday.slots.length; y++) {
      var ys = yesterday.slots[y];
      if (ys.to > 1440 && now.minutes < ys.to - 1440) {
        var rest = ys.to - 1440 - now.minutes;
        return { state: "open", text: rest <= 45 ? T.closesIn(rest, hhmm(ys.to)) : T.openUntil(hhmm(ys.to)), short: T.openUntilShort(hhmm(ys.to)) };
      }
    }

    var today = hoursFor(now.n);
    if (today.kind === "holiday") {
      return { state: "unknown", text: T.holidayToday(today.note), short: T.holidayShort };
    }
    for (var i = 0; i < today.slots.length; i++) {
      var s = today.slots[i];
      if (now.minutes >= s.from && now.minutes < s.to) {
        var cut = kitchenCut(s);
        var left = s.to - now.minutes;
        var kitchen = "";
        if (cut != null && now.minutes >= cut) kitchen = " · " + T.kitchenClosed;
        else if (cut != null && cut - now.minutes <= 60) kitchen = T.kitchenLeft(cut - now.minutes);
        /* kurz vor Schluss als Countdown */
        var main = left <= 45 ? T.closesIn(left, hhmm(s.to)) : T.openUntil(hhmm(s.to));
        return { state: "open", text: main + kitchen, short: T.openUntilShort(hhmm(s.to)) };
      }
    }
    for (var j = 0; j < today.slots.length; j++) {
      if (today.slots[j].from > now.minutes) {
        var at = hhmm(today.slots[j].from);
        var wait = today.slots[j].from - now.minutes;
        return { state: "closed", text: wait <= 60 ? T.opensIn(wait, at) : T.opensToday(at), short: T.opensAtShort(at) };
      }
    }
    var prefix = today.kind === "exception" && !today.slots.length ? T.closedToday(today.note) : T.closed;
    for (var k = 1; k <= 90; k++) {
      var h = hoursFor(now.n + k);
      if (h.slots.length) {
        var hint = h.kind === "holiday" ? T.holidayHint : "";
        return {
          state: "closed",
          text: T.opensWhen(prefix, k, weekdayOf(now.n + k), now.n + k, hhmm(h.slots[0].from)) + hint,
          short: T.closed
        };
      }
    }
    return { state: "closed", text: prefix, short: T.closed };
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
      if (slot.to <= SCALE_START || slot.from >= SCALE_END) return;
      var seg = el("span", "seg");
      if (opts.uncertain) seg.classList.add("is-uncertain");
      if (opts.now && opts.now.minutes >= slot.to) seg.classList.add("is-past");
      seg.style.left = toPercent(slot.from) + "%";
      seg.style.width = (toPercent(slot.to) - toPercent(slot.from)) + "%";
      seg.setAttribute("data-from", hhmm(slot.from));
      seg.setAttribute("data-to", hhmm(slot.to));
      seg.setAttribute("data-minutes", String(slot.to - slot.from));
      if (opts.label) seg.setAttribute("data-label", opts.label);
      var cut = kitchenCut(slot);
      if (cut != null && cut < SCALE_END) {
        var late = el("span", "seg-late");
        late.style.left = ((cut - slot.from) / (slot.to - slot.from)) * 100 + "%";
        seg.appendChild(late);
        seg.setAttribute("data-kitchen", hhmm(cut));
      }
      track.appendChild(seg);
    });
    if (opts.now && opts.now.minutes >= SCALE_START && opts.now.minutes <= SCALE_END) {
      var marker = el("span", "now");
      marker.style.left = toPercent(opts.now.minutes) + "%";
      marker.title = T.now(hhmm(opts.now.minutes));
      track.appendChild(marker);
    }
  }

  var builtForDay = null;

  function buildWeek(now) {
    var list = document.querySelector("[data-week-rows]");
    if (!list) return;
    list.textContent = "";
    var todayWd = weekdayOf(now.n);
    var anyHoliday = false;
    WEEK_ORDER.forEach(function (d) {
      var slots = REGULAR[d];
      var row = el("li", "week-row");
      row.setAttribute("data-day", String(d));
      row.appendChild(el("span", "week-day", DAY_NAMES[d]));
      var track = el("span", "week-track");
      track.setAttribute("aria-hidden", "true");
      track.setAttribute("data-track", "");
      row.appendChild(track);
      row.appendChild(el("span", "week-time", slots.length ? fmtSlots(slots) : T.restDay));

      /* weicht der entsprechende Tag in den nächsten 7 Tagen ab? */
      var date = now.n + ((d - todayWd + 7) % 7);
      var h = hoursFor(date);
      var redundant = !slots.length && !h.slots.length; /* Ruhetag bleibt Ruhetag */
      if (h.kind !== "regular" && !redundant) {
        var note;
        if (h.kind === "holiday") {
          anyHoliday = true;
          note = T.noteHoliday(DAY_SHORT[d] + ", " + fmtShort(date), h.note);
        } else {
          note = T.noteException(DAY_SHORT[d] + ", " + fmtShort(date), h.note, h.slots.length ? fmtSlots(h.slots, " & ") : "");
        }
        row.appendChild(el("span", "week-note week-note-" + h.kind, note));
        row.setAttribute("data-override", h.kind);
      }
      list.appendChild(row);
    });
    var legend = document.querySelector("[data-legend-holiday]");
    if (legend) legend.hidden = !anyHoliday;
  }

  function update() {
    var now = nowInBerlin();
    var s = openStatus(now);
    var today = hoursFor(now.n);

    document.querySelectorAll("[data-open-status]").forEach(function (status) {
      status.classList.toggle("is-open", s.state === "open");
      status.classList.toggle("is-closed", s.state === "closed");
      status.classList.toggle("is-unknown", s.state === "unknown");
      status.querySelector(".status-text").textContent = status.hasAttribute("data-short") ? s.short : s.text;
    });

    /* Nachts (21:30–6:00 Uhr) zeigt die Küstenszene Mond und Sterne */
    var hero = document.querySelector("[data-hero]");
    if (hero) hero.classList.toggle("is-night", now.minutes >= 21 * 60 + 30 || now.minutes < 6 * 60);

    if (!CONFIG_OK) return;

    /* Heute (Karte im Kopfbereich) */
    var todayLabel = document.querySelector("[data-today-label]");
    if (todayLabel) {
      var extra = today.note ? " · " + today.note : "";
      todayLabel.textContent = T.today(DAY_NAMES[weekdayOf(now.n)]) + extra;
    }
    var todayEl = document.querySelector("[data-today-hours]");
    if (todayEl) {
      todayEl.textContent = "";
      if (!today.slots.length) todayEl.textContent = today.kind === "exception" ? T.closed : T.restDay;
      today.slots.forEach(function (slot, i) {
        if (i) todayEl.appendChild(document.createElement("br"));
        todayEl.appendChild(document.createTextNode(hhmm(slot.from) + " – " + hhmm(slot.to)));
      });
    }
    var kitchenToday = document.querySelector("[data-kitchen-today]");
    if (kitchenToday) kitchenToday.hidden = !today.slots.some(function (x) { return kitchenCut(x) != null; });
    var dayTrack = document.querySelector("[data-daybar] [data-track]");
    if (dayTrack) drawTrack(dayTrack, today.slots, { now: now, uncertain: today.kind === "holiday" });

    /* Woche – bei Tageswechsel neu aufbauen (auch das Hinweis-Banner) */
    if (builtForDay !== now.n) {
      buildWeek(now);
      renderNotice(now);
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
      return days + " " + (g.key || T.summaryClosed);
    });
  }

  function renderSummaries() {
    if (!CONFIG_OK) return;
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

  /* ---------- Strukturierte Daten für Google (Öffnungszeiten + Speisekarte) ---------- */

  /* Preis aus dem Text lesen: die Zahl direkt vor „€“, sonst die letzte Zahl (z. B. „0,2 l 4,50 €“ → 4.5) */
  function priceValue(node) {
    var text = node ? node.textContent : "";
    var m = /(\d+)(?:[.,](\d{1,2}))?\s*(?:€|EUR)/i.exec(text);
    if (!m) {
      var all = text.match(/\d+(?:[.,]\d{1,2})?/g);
      m = all && /(\d+)(?:[.,](\d{1,2}))?/.exec(all[all.length - 1]);
    }
    if (!m) return null;
    return parseFloat(m[1] + "." + (m[2] ? (m[2] + "0").slice(0, 2) : "0"));
  }

  function menuSchema() {
    var sections = [];
    document.querySelectorAll(".menu-group").forEach(function (group) {
      var title = group.querySelector(".menu-group-name");
      var items = [];
      group.querySelectorAll(".menu-item").forEach(function (item) {
        var name = item.querySelector(".menu-item-name");
        if (!name) return;
        var clone = name.cloneNode(true);
        clone.querySelectorAll(".tag").forEach(function (t) { t.remove(); });
        var entry = { "@type": "MenuItem", name: clone.textContent.trim() };
        var desc = item.querySelector(".menu-item-desc");
        if (desc) entry.description = desc.textContent.trim();
        var amount = priceValue(item.querySelector(".price"));
        if (amount != null) entry.offers = { "@type": "Offer", price: amount.toFixed(2), priceCurrency: "EUR" };
        items.push(entry);
      });
      if (title && items.length) sections.push({ "@type": "MenuSection", name: title.textContent.trim(), hasMenuItem: items });
    });
    return sections.length ? { "@type": "Menu", name: T.menuName, inLanguage: EN ? "en" : "de", hasMenuSection: sections } : null;
  }

  function updateStructuredData(now) {
    var script = document.querySelector('script[type="application/ld+json"]');
    if (!script) return;
    var data;
    try { data = JSON.parse(script.textContent); } catch (e) { return; }

    var menu = menuSchema();
    if (menu) {
      data.hasMenu = menu;
      var prices = [];
      menu.hasMenuSection.forEach(function (sec) {
        sec.hasMenuItem.forEach(function (it) { if (it.offers) prices.push(parseFloat(it.offers.price)); });
      });
      if (prices.length > 1) data.priceRange = T.priceRange(Math.min.apply(null, prices), Math.max.apply(null, prices));
    }

    if (CONFIG_OK) {
      var bySlot = {};
      [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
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
    }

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
      var title = e.note || (closed ? T.noticeDefaultClosed : T.noticeDefaultSpecial);
      var active = e.from <= now.n;
      if (closed && active) return T.noticeClosedActive(title, e.to === now.n, fmtLong(e.to));
      if (closed) return T.noticeClosed(title, fmtRange(e.from, e.to));
      return T.noticeSpecial(title, active && e.to === now.n ? T.todayWord : fmtRange(e.from, e.to), fmtSlots(e.slots, " & "));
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

  /* ---------- Besuch planen: Öffnungszeiten für ein bestimmtes Datum ---------- */

  var fullDate = null;
  try {
    fullDate = new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  } catch (e) { /* Fallback unten */ }

  function describeDate(n, today) {
    var h = hoursFor(n);
    var label = fullDate ? fullDate.format(dateOf(n)) : DAY_NAMES[weekdayOf(n)] + ", " + fmtShort(n);
    var text;
    var slots = fmtSlots(h.slots, T.and);
    if (h.kind === "exception") text = T.dcException(h.note, h.slots.length ? slots : "");
    else if (h.kind === "holiday") text = T.dcHoliday(h.note, slots);
    else text = h.slots.length ? T.dcOpen(slots) : T.dcClosed;
    if (h.slots.some(function (x) { return kitchenCut(x) != null; })) text += T.dcKitchen(hhmm(KITCHEN_END));
    if (n < today) text = T.dcPast + text;
    return { label: label, text: text, open: h.slots.length > 0 };
  }

  function setupDatecheck(now) {
    var box = document.querySelector("[data-datecheck-box]");
    var input = document.querySelector("[data-datecheck]");
    var out = document.querySelector("[data-datecheck-result]");
    if (!box || !input || !out || !CONFIG_OK) return;
    var iso = function (n) { var d = dateOf(n); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
    input.min = iso(now.n);
    input.max = iso(now.n + 365);
    input.value = iso(now.n);
    var render = function () {
      var n = parseDate(input.value);
      out.textContent = "";
      if (isNaN(n)) return;
      var r = describeDate(n, nowInBerlin().n);
      out.classList.toggle("is-open", r.open);
      out.appendChild(el("strong", null, r.label + ": "));
      out.appendChild(document.createTextNode(r.text));
    };
    input.addEventListener("input", render);
    input.addEventListener("change", render);
    render();
    box.hidden = false;
  }

  /* ---------- Tooltip für die Wochen-Zeitleiste ---------- */

  var week = document.querySelector("[data-week]");
  var tip = week && week.querySelector(".week-tip");
  var activeSeg = null;

  function hideTip() {
    if (activeSeg) activeSeg.classList.remove("is-active");
    activeSeg = null;
    if (tip) tip.hidden = true;
  }

  function showTip(seg) {
    if (activeSeg) activeSeg.classList.remove("is-active");
    activeSeg = seg;
    seg.classList.add("is-active");
    tip.textContent = "";
    tip.appendChild(el("strong", null, T.tip(seg.getAttribute("data-from"), seg.getAttribute("data-to"))));
    tip.appendChild(el("span", null, T.tipSub(seg.getAttribute("data-label"), formatDuration(parseInt(seg.getAttribute("data-minutes"), 10)))));
    if (seg.getAttribute("data-kitchen")) tip.appendChild(el("span", "week-tip-kitchen", T.tipKitchen(seg.getAttribute("data-kitchen"))));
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

  if (!CONFIG_OK) {
    document.querySelectorAll("[data-week], [data-daybar], .hours-foot").forEach(function (e) { e.hidden = true; });
    var fallback = document.querySelector("[data-week-fallback]");
    if (fallback) fallback.hidden = false;
  }

  /* „Warme Küche bis …“ – überall aus derselben Angabe */
  function renderKitchen() {
    var known = CONFIG_OK && KITCHEN_END != null;
    document.querySelectorAll("[data-kitchen]").forEach(function (e) {
      if (known) e.textContent = T.kitchen(hhmm(KITCHEN_END));
      else e.hidden = true;
    });
    document.querySelectorAll("[data-kitchen-late]").forEach(function (e) { if (known) e.textContent = T.kitchenLate(hhmm(KITCHEN_END)); });
    document.querySelectorAll("[data-kitchen-time]").forEach(function (e) { if (known) e.textContent = hhmm(KITCHEN_END); });
    document.querySelectorAll("[data-kitchen-box]").forEach(function (e) { e.hidden = !known; });
  }

  /* Englische Seite: Preise im englischen Format (€14.00) */
  if (EN) {
    document.querySelectorAll(".price").forEach(function (p) {
      p.textContent = p.textContent.replace(/(\d+),(\d{2})\s*€/g, "€$1.$2").replace(/\s*p\.\s*P\./, " per person");
    });
  }

  var start = nowInBerlin();
  renderKitchen();
  renderSummaries();
  updateStructuredData(start);
  update();
  setupDatecheck(start);

  /* Schnittstelle für den Bestellzettel (assets/js/cart.js) */
  window.DALMATIA_HOURS = {
    ok: CONFIG_OK,
    now: nowInBerlin,
    hoursFor: hoursFor,
    priceValue: priceValue,
    kitchenEnd: KITCHEN_END,
    status: function () { return openStatus(nowInBerlin()); },
    weekdayOf: weekdayOf,
    hhmm: hhmm,
    dayNames: DAY_NAMES,
    fmtShort: fmtShort,
    phone: PHONE,
    en: EN
  };
  setInterval(update, 60 * 1000);
  /* nach dem Aufwachen eines Tabs sofort aktualisieren */
  document.addEventListener("visibilitychange", function () { if (!document.hidden) update(); });

  /* ---------- Drucken ---------- */

  var reopen = [];
  window.addEventListener("beforeprint", function () {
    /* beim Druck der ganzen Seite alle Antworten der häufigen Fragen zeigen */
    if (document.body.classList.contains("print-menu")) return;
    document.querySelectorAll("details:not([open])").forEach(function (d) { d.open = true; reopen.push(d); });
  });
  window.addEventListener("afterprint", function () {
    document.body.classList.remove("print-menu");
    reopen.forEach(function (d) { d.open = false; });
    reopen = [];
  });
  document.querySelectorAll("[data-print-menu]").forEach(function (button) {
    button.addEventListener("click", function () {
      document.body.classList.add("print-menu");
      window.print();
    });
  });

  /* ---------- Mobilmenü ---------- */

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    var label = toggle.querySelector(".visually-hidden");
    var setOpen = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (label) label.textContent = open ? T.menuClose : T.menuOpen;
    };
    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setOpen(false);
        toggle.focus();
      }
    });
    if (window.matchMedia) {
      var desktop = window.matchMedia("(min-width: 981px)");
      var onChange = function () { if (desktop.matches) setOpen(false); };
      if (desktop.addEventListener) desktop.addEventListener("change", onChange);
    }
  }

  /* ---------- Aktiver Menüpunkt beim Scrollen ---------- */

  if ("IntersectionObserver" in window) {
    var links = {};
    document.querySelectorAll('.site-nav a[href^="#"]').forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      if (id && document.getElementById(id)) links[id] = a;
    });
    var visible = {};
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { visible[entry.target.id] = entry.isIntersecting; });
      var current = null;
      Object.keys(links).forEach(function (id) { if (visible[id] && !current) current = id; });
      Object.keys(links).forEach(function (id) {
        if (id === current) links[id].setAttribute("aria-current", "true");
        else links[id].removeAttribute("aria-current");
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    Object.keys(links).forEach(function (id) { spy.observe(document.getElementById(id)); });
  }

  /* ---------- Speisekarte durchsuchen ---------- */

  var searchBox = document.querySelector("[data-menu-search]");
  if (searchBox) {
    var query = searchBox.querySelector("input");
    var searchStatus = searchBox.querySelector("[data-menu-search-status]");
    var emptyNote = document.querySelector("[data-menu-empty]");
    var calmNavSearch = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* „Ćevapčići“ = „cevapcici“, „Käse“ = „kaese“ = „kase“ */
    var fold = function (text) {
      var t = String(text).toLowerCase().replace(/đ/g, "d").replace(/ß/g, "ss");
      if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return t.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
    };
    var index = null;
    var buildIndex = function () {
      index = [];
      document.querySelectorAll(".menu-group").forEach(function (group) {
        var title = group.querySelector(".menu-group-title");
        var entry = { el: group, text: fold(title ? title.textContent : ""), items: [] };
        group.querySelectorAll(".menu-item").forEach(function (li) {
          var nr = li.querySelector(".menu-nr");
          var name = li.querySelector(".menu-item-name");
          var desc = li.querySelector(".menu-item-desc");
          entry.items.push({
            el: li,
            nr: nr ? nr.textContent.trim().replace(/^0+/, "") : "",
            text: fold((name ? name.textContent : "") + " " + (desc ? desc.textContent : ""))
          });
        });
        index.push(entry);
      });
    };
    var matches = function (words, text, nr) {
      return words.every(function (w) { return /^\d+$/.test(w) ? nr === w.replace(/^0+/, "") : text.indexOf(w) >= 0; });
    };
    var chipsByGroup = {};
    document.querySelectorAll('.menu-nav a[href^="#"]').forEach(function (a) { chipsByGroup[a.getAttribute("href").slice(1)] = a; });
    var runSearch = function () {
      if (!index) buildIndex();
      var words = fold(query.value).split(/[\s,]+/).filter(function (w) { return w && !/^(nr|no)\.?$/.test(w); });
      var total = 0;
      index.forEach(function (group) {
        var wholeGroup = words.length && matches(words, group.text, "");
        var shown = 0;
        group.items.forEach(function (item) {
          var show = !words.length || wholeGroup || matches(words, item.text, item.nr);
          item.el.classList.toggle("is-filtered-out", !show);
          if (show) shown++;
        });
        group.el.classList.toggle("is-filtered-out", shown === 0);
        var chip = chipsByGroup[group.el.id];
        if (chip) chip.classList.toggle("is-empty", shown === 0);
        total += shown;
      });
      searchStatus.textContent = words.length ? (total ? T.searchFound(total) : T.searchNone) : "";
      if (emptyNote) emptyNote.hidden = !(words.length && !total);
      searchBox.classList.toggle("is-active", words.length > 0);
    };
    /* Klick auf eine Kategorie beendet die Suche, damit das Ziel sichtbar ist */
    var navForSearch = document.querySelector(".menu-nav");
    if (navForSearch) navForSearch.addEventListener("click", function (e) {
      if (e.target.closest("a") && query.value) { query.value = ""; runSearch(); }
    });
    query.placeholder = T.searchPh;
    query.setAttribute("aria-keyshortcuts", "/");
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.closest("input, textarea, select, [contenteditable]") || t.closest("dialog[open]"))) return;
      e.preventDefault();
      query.focus();
      query.scrollIntoView({ block: "center", behavior: calmNavSearch ? "auto" : "smooth" });
    });
    query.addEventListener("input", runSearch);
    query.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && query.value) { e.preventDefault(); query.value = ""; runSearch(); }
      if (e.key === "Enter") { e.preventDefault(); query.blur(); }
    });
    searchBox.hidden = false;
  }

  /* ---------- Speisekarte: aktuelle Kategorie in der Leiste markieren ---------- */

  var menuNav = document.querySelector(".menu-nav");
  if (menuNav && "IntersectionObserver" in window) {
    var chips = {};
    menuNav.querySelectorAll('a[href^="#"]').forEach(function (a) { chips[a.getAttribute("href").slice(1)] = a; });
    var seen = {};
    var groupSpy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { seen[entry.target.id] = entry.isIntersecting; });
      var current = null;
      document.querySelectorAll(".menu-group[id]").forEach(function (g) { if (!current && seen[g.id] && chips[g.id]) current = g.id; });
      Object.keys(chips).forEach(function (id) {
        if (id === current) chips[id].setAttribute("aria-current", "true");
        else chips[id].removeAttribute("aria-current");
      });
      /* in der waagerecht scrollbaren Leiste (Handy) die aktive Kategorie ins Bild holen */
      if (current && menuNav.scrollWidth > menuNav.clientWidth) {
        var chip = chips[current];
        var target = chip.offsetLeft - (menuNav.clientWidth - chip.offsetWidth) / 2;
        menuNav.scrollTo({ left: Math.max(0, target), behavior: calmNav ? "auto" : "smooth" });
      }
    }, { rootMargin: "-35% 0px -55% 0px" });
    var calmNav = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelectorAll(".menu-group[id]").forEach(function (g) { groupSpy.observe(g); });
  }

  /* ---------- Sanftes Einblenden beim Scrollen ---------- */

  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window && !calm) {
    var reveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          reveal.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(function (node) { reveal.observe(node); });
    document.documentElement.classList.add("js-reveal");
    /* Sicherheitsnetz: nach schnellem Scrollen oder Sprüngen alles zeigen, was schon erreicht wurde */
    var sweepTimer = null;
    var sweep = function () {
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(function (node) {
        if (node.getBoundingClientRect().top < window.innerHeight) {
          node.classList.add("is-visible");
          reveal.unobserve(node);
        }
      });
    };
    window.addEventListener("scroll", function () {
      clearTimeout(sweepTimer);
      sweepTimer = setTimeout(sweep, 120);
    }, { passive: true });
    window.addEventListener("hashchange", sweep);
  }

  /* ---------- Wisch-Reihen (Lexikon auf dem Handy) auch per Tastatur bedienbar ---------- */

  var swipers = document.querySelectorAll(".lexicon-grid");
  var markSwipers = function () {
    swipers.forEach(function (list) {
      var scrolls = list.scrollWidth > list.clientWidth + 4;
      if (scrolls) {
        list.setAttribute("tabindex", "0");
        list.setAttribute("aria-label", T.swipeLabel);
      } else {
        list.removeAttribute("tabindex");
        list.removeAttribute("aria-label");
      }
    });
  };
  markSwipers();
  window.addEventListener("resize", markSwipers);

  /* ---------- Kopfleiste: weicher Schatten, sobald gescrollt wird ---------- */

  var header = document.querySelector(".site-header");
  if (header) {
    var ticking = false;
    var paintHeader = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); ticking = false; };
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(paintHeader); }
    }, { passive: true });
    paintHeader();
  }

  /* ---------- Jahr im Footer ---------- */

  var year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());
})();
