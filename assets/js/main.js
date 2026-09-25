/* Restaurant Dalmatia – kleine Helfer: Mobilmenü, "Jetzt geöffnet"-Anzeige, Zeitleisten der Öffnungszeiten */
(function () {
  "use strict";

  /* ---------- Öffnungszeiten (0 = Sonntag … 6 = Samstag) ----------
     Bei Änderungen bitte auch den Text in index.html (Hero, Zeitleiste, Footer)
     und das JSON-LD im <head> anpassen. */
  var HOURS = {
    0: [["11:30", "22:00"]],
    1: [],
    2: [["11:30", "14:30"], ["17:00", "23:00"]],
    3: [["11:30", "14:30"], ["17:00", "23:00"]],
    4: [["11:30", "14:30"], ["17:00", "23:00"]],
    5: [["11:30", "14:30"], ["17:00", "23:00"]],
    6: [["17:00", "23:00"]]
  };
  var DAY_NAMES = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  /* Sichtbarer Bereich der Zeitleisten: 10:00 bis 24:00 Uhr */
  var SCALE_START = 10 * 60;
  var SCALE_END = 24 * 60;

  function toMinutes(hhmm) {
    var p = hhmm.split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
  }

  function toPercent(minutes) {
    var clamped = Math.min(Math.max(minutes, SCALE_START), SCALE_END);
    return ((clamped - SCALE_START) / (SCALE_END - SCALE_START)) * 100;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function formatDuration(minutes) {
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    return m ? h + " Std. " + m + " Min." : h + " Std.";
  }

  /* Aktuelle Uhrzeit in Rodgau (Europe/Berlin), unabhängig von der Zeitzone des Besuchers */
  function nowInBerlin() {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Berlin",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (x) { map[x.type] = x.value; });
      var days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return { day: days[map.weekday], minutes: parseInt(map.hour, 10) * 60 + parseInt(map.minute, 10) };
    } catch (e) {
      var d = new Date();
      return { day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() };
    }
  }

  function openStatus(now) {
    var today = HOURS[now.day];
    for (var i = 0; i < today.length; i++) {
      var from = toMinutes(today[i][0]);
      var to = toMinutes(today[i][1]);
      if (now.minutes >= from && now.minutes < to) {
        return { open: true, text: "Jetzt geöffnet · bis " + today[i][1] + " Uhr" };
      }
    }
    for (var j = 0; j < today.length; j++) {
      if (toMinutes(today[j][0]) > now.minutes) {
        return { open: false, text: "Geschlossen · öffnet heute um " + today[j][0] + " Uhr" };
      }
    }
    for (var k = 1; k <= 7; k++) {
      var day = (now.day + k) % 7;
      if (HOURS[day].length) {
        var label = k === 1 ? "morgen" : DAY_NAMES[day];
        return { open: false, text: "Geschlossen · öffnet " + label + " um " + HOURS[day][0][0] + " Uhr" };
      }
    }
    return { open: false, text: "Geschlossen" };
  }

  /* Balken für einen Tag in eine Spur zeichnen */
  function drawTrack(track, day, now) {
    track.textContent = "";
    HOURS[day].forEach(function (slot) {
      var from = toMinutes(slot[0]);
      var to = toMinutes(slot[1]);
      var seg = document.createElement("span");
      seg.className = "seg";
      seg.style.left = toPercent(from) + "%";
      seg.style.width = (toPercent(to) - toPercent(from)) + "%";
      seg.setAttribute("data-from", slot[0]);
      seg.setAttribute("data-to", slot[1]);
      seg.setAttribute("data-day", String(day));
      if (now && day === now.day && now.minutes >= to) seg.classList.add("is-past");
      track.appendChild(seg);
    });
    if (now && day === now.day && now.minutes >= SCALE_START && now.minutes <= SCALE_END) {
      var marker = document.createElement("span");
      marker.className = "now";
      marker.style.left = toPercent(now.minutes) + "%";
      marker.title = "Jetzt: " + pad(Math.floor(now.minutes / 60)) + ":" + pad(now.minutes % 60) + " Uhr";
      track.appendChild(marker);
    }
  }

  function update() {
    var now = nowInBerlin();
    var s = openStatus(now);

    document.querySelectorAll("[data-open-status]").forEach(function (status) {
      status.classList.toggle("is-open", s.open);
      status.classList.toggle("is-closed", !s.open);
      status.querySelector(".status-text").textContent = s.text;
    });

    var todayLabel = document.querySelector("[data-today-label]");
    if (todayLabel) todayLabel.textContent = "Heute, " + DAY_NAMES[now.day];

    var todayEl = document.querySelector("[data-today-hours]");
    if (todayEl) {
      var slots = HOURS[now.day];
      todayEl.textContent = "";
      if (!slots.length) todayEl.textContent = "Ruhetag";
      slots.forEach(function (slot, i) {
        if (i) todayEl.appendChild(document.createElement("br"));
        todayEl.appendChild(document.createTextNode(slot[0] + " – " + slot[1]));
      });
    }

    /* Tages-Zeitleiste im Hero */
    var dayTrack = document.querySelector("[data-daybar] [data-track]");
    if (dayTrack) drawTrack(dayTrack, now.day, now);

    /* Wochen-Zeitleiste */
    document.querySelectorAll(".week-row[data-day]").forEach(function (row) {
      var day = parseInt(row.getAttribute("data-day"), 10);
      row.classList.toggle("is-today", day === now.day);
      var track = row.querySelector("[data-track]");
      if (track) drawTrack(track, day, day === now.day ? now : null);
    });
  }

  update();
  setInterval(update, 60 * 1000);

  /* ---------- Tooltip für die Wochen-Zeitleiste ---------- */
  var week = document.querySelector("[data-week]");
  var tip = week && week.querySelector(".week-tip");
  if (week && tip) {
    var active = null;
    var show = function (seg) {
      if (active) active.classList.remove("is-active");
      active = seg;
      seg.classList.add("is-active");
      var from = seg.getAttribute("data-from");
      var to = seg.getAttribute("data-to");
      var day = DAY_NAMES[parseInt(seg.getAttribute("data-day"), 10)];
      tip.textContent = "";
      var strong = document.createElement("strong");
      strong.textContent = from + " – " + to + " Uhr";
      var sub = document.createElement("span");
      sub.textContent = day + " · " + formatDuration(toMinutes(to) - toMinutes(from)) + " geöffnet";
      tip.appendChild(strong);
      tip.appendChild(sub);
      var box = week.getBoundingClientRect();
      var r = seg.getBoundingClientRect();
      var x = r.left + r.width / 2 - box.left;
      tip.hidden = false;
      var half = tip.offsetWidth / 2;
      x = Math.min(Math.max(x, half), box.width - half);
      tip.style.left = x + "px";
      tip.style.top = (r.top - box.top) + "px";
    };
    var hide = function () {
      if (active) active.classList.remove("is-active");
      active = null;
      tip.hidden = true;
    };
    week.addEventListener("pointerover", function (e) {
      var seg = e.target.closest(".seg");
      if (seg && week.contains(seg)) show(seg);
    });
    week.addEventListener("pointerout", function (e) {
      if (e.target.closest(".seg") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".seg"))) hide();
    });
    week.addEventListener("click", function (e) {
      var seg = e.target.closest(".seg");
      if (seg) show(seg); else hide();
    });
  }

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
