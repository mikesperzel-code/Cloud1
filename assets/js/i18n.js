/* Restaurant Dalmatia – englische Version.
   Die deutsche Seite ist die Quelle. Mit ?lang=en werden Texte aus assets/js/i18n-en.js ersetzt.
   Fehlt eine Übersetzung (z. B. nach einer Änderung im deutschen Text), bleibt der deutsche Text stehen. */
(function () {
  "use strict";

  var lang = "de";
  try {
    lang = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase() === "en" ? "en" : "de";
  } catch (e) { /* alte Browser: Deutsch */ }
  window.DALMATIA_LANG = lang;

  /* Umschalter DE/EN */
  document.querySelectorAll("[data-lang-switch]").forEach(function (a) {
    if (lang !== "en") return;
    a.setAttribute("href", window.location.pathname + window.location.hash);
    a.setAttribute("hreflang", "de");
    a.setAttribute("lang", "de");
    var visible = a.querySelector("[aria-hidden]");
    var hidden = a.querySelector(".visually-hidden");
    if (visible) visible.textContent = "DE";
    if (hidden) hidden.textContent = "Deutsche Version";
  });

  if (lang !== "en") return;

  var EN = window.DALMATIA_EN || {};
  var norm = function (s) { return String(s).replace(/\s+/g, " ").trim(); };
  var missing = [];

  document.documentElement.lang = "en";
  if (EN["@title"]) document.title = EN["@title"];
  var desc = document.querySelector('meta[name="description"]');
  if (desc && EN["@description"]) desc.setAttribute("content", EN["@description"]);

  /* 1) Absätze mit eingebetteten Auszeichnungen als Ganzes */
  document.querySelectorAll("[data-i18n]").forEach(function (el) {
    var key = norm(el.innerHTML);
    if (Object.prototype.hasOwnProperty.call(EN, key)) el.innerHTML = EN[key];
    else missing.push(key);
  });

  /* 2) alle übrigen Texte */
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      var p = node.parentNode;
      if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (p.closest("script, style, noscript, [data-i18n]")) return NodeFilter.FILTER_REJECT;
      var langHost = p.closest("[lang]");
      if (langHost && langHost.getAttribute("lang") === "hr") return NodeFilter.FILTER_REJECT; /* Kroatisch bleibt */
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  var nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(function (node) {
    var raw = node.nodeValue;
    var key = norm(raw);
    if (Object.prototype.hasOwnProperty.call(EN, key)) {
      var lead = /^\s*/.exec(raw)[0], trail = /\s*$/.exec(raw)[0];
      node.nodeValue = lead + EN[key] + trail;
    }
  });

  /* 3) Beschriftungen für Vorleseprogramme und Bilder */
  ["aria-label", "alt", "title"].forEach(function (attr) {
    document.querySelectorAll("[" + attr + "]").forEach(function (el) {
      var key = norm(el.getAttribute(attr));
      if (key && Object.prototype.hasOwnProperty.call(EN, key)) el.setAttribute(attr, EN[key]);
    });
  });

  if (missing.length && window.console) console.info("Englisch: noch nicht übersetzt:", missing);
})();
