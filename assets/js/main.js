/* Restaurant Dalmatia – kleine Helfer: Mobilmenü, "Jetzt geöffnet"-Anzeige, heutiger Tag */
(function () {
  "use strict";

  /* ---------- Öffnungszeiten (0 = Sonntag … 6 = Samstag) ----------
     Bei Änderungen bitte auch die Tabelle in index.html und das JSON-LD im <head> anpassen. */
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

  function toMinutes(hhmm) {
    var p = hhmm.split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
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

  function updateStatus() {
    var now = nowInBerlin();

    var status = document.querySelector("[data-open-status]");
    if (status) {
      var s = openStatus(now);
      status.classList.toggle("is-open", s.open);
      status.classList.toggle("is-closed", !s.open);
      status.querySelector(".status-text").textContent = s.text;
    }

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

    document.querySelectorAll(".hours-table tr[data-day]").forEach(function (row) {
      row.classList.toggle("is-today", parseInt(row.getAttribute("data-day"), 10) === now.day);
    });
  }

  updateStatus();
  setInterval(updateStatus, 60 * 1000);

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
