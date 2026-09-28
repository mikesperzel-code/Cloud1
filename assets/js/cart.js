/* Restaurant Dalmatia – Abholung (nur Selbstabholung, keine Lieferung).
   Gäste wählen Gerichte aus der Speisekarte, eine Wunsch-Abholzeit und Anmerkungen.
   Bestellt wird telefonisch: Es gibt keine Online-Bestellung und es werden keine Daten verschickt.
   Die Auswahl bleibt nur im Browser (sessionStorage) bis der Tab geschlossen wird.
   Sobald in index.html Preise eingetragen sind, rechnet die Abholliste die Summe automatisch aus. */
(function () {
  "use strict";

  var H = window.DALMATIA_HOURS || null;
  var EN = window.DALMATIA_LANG === "en";
  var LOCALE = EN ? "en-GB" : "de-DE";
  var PHONE = EN ? "+49 6106 2789882" : "06106 2789882";
  var STORE = "dalmatia-abholung";

  var T = EN ? {
    fab: "Pick-up",
    title: "Your pick-up list",
    sub: "Collection only · no delivery",
    empty: "Nothing selected yet. Tap “+” next to a dish on the menu.",
    add: function (n) { return "Add " + n + " to your pick-up list"; },
    less: function (n) { return "One less " + n; },
    more: function (n) { return "One more " + n; },
    qty: function (n, q, nr) { return q + " × " + (nr ? "No. " + nr + " " : "") + n; },
    nr: function (nr) { return "No. " + nr; },
    each: function (p, perPerson) { return perPerson ? p + " per person" : p + " each"; },
    onRequest: "Price on request",
    persons: function (q) { return "for " + q + " people"; },
    added: function (n, c) { return n + " added – " + c + (c === 1 ? " item" : " items") + " on your pick-up list"; },
    removed: function (n) { return n + " removed"; },
    pickup: "Preferred pick-up time",
    asap: "As soon as possible",
    noSlots: "No pick-up times available in the next days – please call us.",
    note: "Notes (e.g. without onions)",
    total: "Total",
    partial: "Total of dishes with a price",
    pricesByPhone: "We’ll tell you the prices on the phone.",
    how: "How it works: call us and read out your list – we’ll confirm the pick-up time and the price. You collect your food at the restaurant.",
    call: "Call to order",
    copy: "Copy list",
    copied: "Copied!",
    copyFail: "Copying isn’t possible here",
    share: "Share",
    clear: "Clear list",
    close: "Close",
    head: "Pick-up order – Restaurant Dalmatia",
    timeLine: "Preferred pick-up time: ",
    noteLine: "Notes: ",
    privacy: "Not an online order: your list stays on this device until you call us.",
    today: "Today", tomorrow: "Tomorrow", holiday: "public holiday",
    count: function (c) { return c + (c === 1 ? " item" : " items"); }
  } : {
    fab: "Abholung",
    title: "Ihre Abholung",
    sub: "Nur Selbstabholung · keine Lieferung",
    empty: "Noch nichts ausgewählt. Tippen Sie in der Speisekarte neben einem Gericht auf „+“.",
    add: function (n) { return n + " zur Abholung hinzufügen"; },
    less: function (n) { return n + ": eins weniger"; },
    more: function (n) { return n + ": eins mehr"; },
    qty: function (n, q, nr) { return q + " × " + (nr ? "Nr. " + nr + " " : "") + n; },
    nr: function (nr) { return "Nr. " + nr; },
    each: function (p, perPerson) { return perPerson ? p + " pro Person" : "je " + p; },
    onRequest: "Preis auf Anfrage",
    persons: function (q) { return "für " + q + " Personen"; },
    added: function (n, c) { return n + " hinzugefügt – " + c + (c === 1 ? " Gericht" : " Gerichte") + " für die Abholung"; },
    removed: function (n) { return n + " entfernt"; },
    pickup: "Wunsch-Abholzeit",
    asap: "So bald wie möglich",
    noSlots: "In den nächsten Tagen ist keine Abholzeit frei – bitte rufen Sie uns an.",
    note: "Anmerkungen (z. B. ohne Zwiebeln)",
    total: "Summe",
    partial: "Summe der Gerichte mit Preis",
    pricesByPhone: "Die Preise nennen wir Ihnen gerne am Telefon.",
    how: "So geht’s: Rufen Sie uns an und lesen Sie Ihre Auswahl vor – wir bestätigen Abholzeit und Preis. Abgeholt wird bei uns im Restaurant.",
    call: "Anrufen & bestellen",
    copy: "Liste kopieren",
    copied: "Kopiert!",
    copyFail: "Kopieren hier nicht möglich",
    share: "Teilen",
    clear: "Liste leeren",
    close: "Schließen",
    head: "Bestellung zum Abholen – Restaurant Dalmatia",
    timeLine: "Wunsch-Abholzeit: ",
    noteLine: "Anmerkung: ",
    privacy: "Keine Online-Bestellung: Ihre Auswahl bleibt auf diesem Gerät, bis Sie uns anrufen.",
    today: "Heute", tomorrow: "Morgen", holiday: "Feiertag",
    count: function (c) { return c + (c === 1 ? " Gericht" : " Gerichte"); }
  };

  var money = null;
  try { money = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" }); } catch (e) { /* Fallback */ }
  function fmtMoney(v) { return money ? money.format(v) : v.toFixed(2).replace(".", EN ? "." : ",") + " €"; }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(id) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + id);
    svg.appendChild(use);
    return svg;
  }

  /* ---------- Gerichte aus der Speisekarte ---------- */

  var ITEMS = {};
  var ORDER = [];

  function nameOf(li) {
    var n = li.querySelector(".menu-item-name");
    if (!n) return "";
    var c = n.cloneNode(true);
    c.querySelectorAll(".tag").forEach(function (t) { t.remove(); });
    return c.textContent.replace(/\s+/g, " ").trim();
  }
  function priceOf(li) {
    return H && H.priceValue ? H.priceValue(li.querySelector(".price")) : null;
  }

  document.querySelectorAll(".menu-group").forEach(function (group) {
    if (group.hasAttribute("data-no-order")) return;
    group.querySelectorAll(".menu-item").forEach(function (li, i) {
      /* feste ID über die Nummer der Karte im Restaurant (bleibt gleich, wenn Gerichte dazukommen) */
      var nrEl = li.querySelector(".menu-nr");
      var nr = nrEl ? nrEl.textContent.trim() : "";
      var id = nr ? "nr-" + nr : group.id + "-" + i;
      /* Mindestmenge, z. B. Dalmacija-Platte ab 2 Personen (data-min="2") */
      var min = Math.max(1, parseInt(li.getAttribute("data-min"), 10) || 1);
      var item = { id: id, nr: nr, name: nameOf(li), price: priceOf(li), min: min, li: li };
      if (!item.name) return;
      item.label = (nr ? T.nr(nr) + " " : "") + item.name; /* für Vorleseprogramme eindeutig */
      ITEMS[id] = item;
      ORDER.push(id);
      li.setAttribute("data-order-id", id);
    });
  });
  if (!ORDER.length) return;

  /* ---------- Zustand ---------- */

  var state = { items: {}, note: "", time: "" };
  try {
    var saved = JSON.parse(sessionStorage.getItem(STORE) || "null");
    if (saved && typeof saved === "object") {
      Object.keys(saved.items || {}).forEach(function (id) {
        var q = parseInt(saved.items[id], 10);
        if (ITEMS[id] && q > 0) state.items[id] = Math.min(Math.max(q, ITEMS[id].min), 99);
      });
      state.note = String(saved.note || "").slice(0, 500);
      state.time = String(saved.time || "");
    }
  } catch (e) { /* ohne Speicher geht es auch */ }

  function save() {
    try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* egal */ }
  }
  function count() {
    return Object.keys(state.items).reduce(function (s, id) { return s + state.items[id]; }, 0);
  }

  /* Ansage für Vorleseprogramme */
  var live = el("p", "visually-hidden");
  live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);
  function announce(text) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); }

  /* ---------- Knöpfe an der Speisekarte ---------- */

  var controls = {};

  function makeStepper(id, cls) {
    var item = ITEMS[id];
    var box = el("div", cls);
    var minus = el("button", "step step-minus");
    minus.type = "button";
    minus.setAttribute("aria-label", T.less(item.label));
    minus.appendChild(el("span", null, "−")).setAttribute("aria-hidden", "true");
    var qty = el("span", "step-qty");
    var plus = el("button", "step step-plus");
    plus.type = "button";
    plus.appendChild(el("span", null, "+")).setAttribute("aria-hidden", "true");
    minus.addEventListener("click", function () { change(id, -1); });
    plus.addEventListener("click", function () { change(id, +1, plus); });
    box.appendChild(minus);
    box.appendChild(qty);
    box.appendChild(plus);
    return { box: box, minus: minus, qty: qty, plus: plus };
  }

  ORDER.forEach(function (id) {
    var head = ITEMS[id].li.querySelector(".menu-item-head");
    var ctl = makeStepper(id, "order-ctl");
    head.appendChild(ctl.box);
    controls[id] = [ctl];
  });

  /* Karten „Beliebt bei unseren Gästen“ */
  document.querySelectorAll("[data-order]").forEach(function (card) {
    var id = card.getAttribute("data-order");
    if (!ITEMS[id]) return;
    var ctl = makeStepper(id, "order-ctl order-ctl-card");
    card.appendChild(ctl.box);
    var priceText = ITEMS[id].li.querySelector(".price");
    if (priceText && priceText.textContent.trim()) {
      var tag = el("p", "dish-price", priceText.textContent.trim());
      var nameEl = card.querySelector(".dish-name");
      if (nameEl) nameEl.parentNode.insertBefore(tag, nameEl.nextSibling);
    }
    controls[id].push(ctl);
  });

  function paintControls(id) {
    var q = state.items[id] || 0;
    (controls[id] || []).forEach(function (c) {
      var hadFocus = document.activeElement === c.minus;
      c.box.classList.toggle("has-qty", q > 0);
      c.qty.textContent = q ? String(q) : "";
      c.minus.hidden = !q;
      c.qty.hidden = !q;
      c.plus.setAttribute("aria-label", q ? T.more(ITEMS[id].label) : T.add(ITEMS[id].label));
      /* Minus verschwindet bei 0 – dann zum Plus-Knopf springen, damit die Tastatur nicht den Platz verliert */
      if (hadFocus && !q) c.plus.focus();
    });
  }

  /* ---------- Schwebender Knopf ---------- */

  var fab = el("button", "cart-fab");
  fab.type = "button";
  fab.appendChild(icon("i-bag"));
  var fabLabel = el("span", "cart-fab-label", T.fab);
  var fabCount = el("span", "cart-fab-count");
  fab.appendChild(fabLabel);
  fab.appendChild(fabCount);
  fab.hidden = true;
  document.body.appendChild(fab);

  /* ---------- Dialog ---------- */

  var dlg = el("dialog", "cart");
  dlg.setAttribute("aria-labelledby", "cart-title");
  dlg.innerHTML =
    '<div class="cart-inner">' +
      '<header class="cart-head">' +
        '<div><h2 class="cart-title" id="cart-title"></h2><p class="cart-sub"></p></div>' +
        '<button type="button" class="cart-close"><span aria-hidden="true">×</span></button>' +
      '</header>' +
      '<div class="cart-body">' +
        '<p class="cart-empty"></p>' +
        '<ul class="cart-list" role="list"></ul>' +
        '<div class="cart-form">' +
          '<label class="cart-label" for="cart-time"></label>' +
          '<select class="cart-select" id="cart-time"></select>' +
          '<label class="cart-label" for="cart-note"></label>' +
          '<textarea class="cart-note" id="cart-note" rows="2" maxlength="500"></textarea>' +
        '</div>' +
        '<p class="cart-privacy"></p>' +
      '</div>' +
      '<footer class="cart-foot">' +
        '<p class="cart-total"><span class="cart-total-label"></span><strong class="cart-total-value"></strong></p>' +
        '<p class="cart-how"></p>' +
        '<p class="status cart-status" data-open-status><span class="status-dot" aria-hidden="true"></span><span class="status-text"></span></p>' +
        '<a class="btn btn-red cart-call" href="tel:+4961062789882"></a>' +
        '<div class="cart-actions">' +
          '<button type="button" class="btn btn-outline btn-small cart-copy"></button>' +
          '<button type="button" class="btn btn-outline btn-small cart-share" hidden></button>' +
          '<button type="button" class="cart-clear"></button>' +
        '</div>' +
      '</footer>' +
    '</div>';
  document.body.appendChild(dlg);

  var $ = function (sel) { return dlg.querySelector(sel); };
  $(".cart-title").textContent = T.title;
  $(".cart-sub").textContent = T.sub;
  $(".cart-close").setAttribute("aria-label", T.close);
  $(".cart-empty").textContent = T.empty;
  $('label[for="cart-time"]').textContent = T.pickup;
  $('label[for="cart-note"]').textContent = T.note;
  $(".cart-how").textContent = T.how;
  var call = $(".cart-call");
  call.appendChild(icon("i-phone"));
  call.appendChild(el("span", null, T.call));
  call.appendChild(el("span", "cart-call-num", PHONE));
  $(".cart-copy").textContent = T.copy;
  $(".cart-share").textContent = T.share;
  $(".cart-clear").textContent = T.clear;
  $(".cart-privacy").textContent = T.privacy;

  var list = $(".cart-list");
  var select = $(".cart-select");
  var note = $(".cart-note");
  note.value = state.note;

  /* Wunsch-Abholzeiten aus den Öffnungszeiten (frühestens 30 Minuten ab jetzt, im 15-Minuten-Takt) */
  function fillTimes() {
    var keep = state.time;
    select.textContent = "";
    var asap = el("option", null, T.asap);
    asap.value = "";
    select.appendChild(asap);
    if (!H || !H.ok) return;
    var now = H.now();
    var added = 0, days = 0;
    for (var k = 0; k < 8 && days < 2; k++) {
      var n = now.n + k;
      var h = H.hoursFor(n);
      if (!h.slots.length) continue;
      var wd = H.weekdayOf(n);
      var dayLabel = k === 0 ? T.today : k === 1 ? T.tomorrow : H.dayNames[wd] + ", " + H.fmtShort(n);
      if (h.kind === "holiday") dayLabel += " (" + T.holiday + ")";
      var group = el("optgroup");
      group.label = dayLabel;
      h.slots.forEach(function (slot) {
        var start = slot.from;
        if (k === 0) start = Math.max(start, Math.ceil((now.minutes + 30) / 15) * 15);
        /* spätestens zum Ende der warmen Küche, sonst eine Viertelstunde vor Schluss */
        var last = slot.to - 15;
        if (H.kitchenEnd != null && H.kitchenEnd > slot.from && H.kitchenEnd < slot.to) last = Math.min(last, H.kitchenEnd);
        for (var m = start; m <= last; m += 15) {
          var o = el("option", null, dayLabel + ", " + H.hhmm(m) + (EN ? "" : " Uhr"));
          o.value = n + "|" + m;
          group.appendChild(o);
          added++;
        }
      });
      if (group.children.length) { select.appendChild(group); days++; }
    }
    if (!added) {
      var none = el("option", null, T.noSlots);
      none.disabled = true;
      select.appendChild(none);
    }
    select.value = keep;
    if (select.value !== keep) { select.value = ""; state.time = ""; }
  }

  function selectedTimeText() {
    var o = select.options[select.selectedIndex];
    return o ? o.textContent : T.asap;
  }

  function renderList() {
    var active = document.activeElement, keep = null;
    if (active && list.contains(active)) {
      var oldRow = active.closest(".cart-row");
      keep = {
        id: oldRow.getAttribute("data-id"),
        plus: active.classList.contains("step-plus"),
        index: [].indexOf.call(list.children, oldRow)
      };
    }
    list.textContent = "";
    var total = 0, priced = 0, unpriced = 0;
    ORDER.forEach(function (id) {
      var q = state.items[id];
      if (!q) return;
      var item = ITEMS[id];
      var row = el("li", "cart-row");
      row.setAttribute("data-id", id);
      var name = el("span", "cart-row-name");
      if (item.nr) name.appendChild(el("span", "cart-row-nr", T.nr(item.nr)));
      name.appendChild(document.createTextNode(item.name));
      name.appendChild(el("span", "cart-row-unit", item.price != null ? T.each(fmtMoney(item.price), item.min > 1) : T.onRequest));
      var ctl = makeStepper(id, "order-ctl order-ctl-cart has-qty");
      ctl.qty.textContent = String(q);
      ctl.minus.hidden = false;
      ctl.qty.hidden = false;
      ctl.plus.setAttribute("aria-label", T.more(item.label));
      var price = el("span", "cart-row-price");
      if (item.price != null) {
        price.textContent = fmtMoney(item.price * q);
        total += item.price * q;
        priced++;
      } else {
        unpriced++;
      }
      row.appendChild(name);
      row.appendChild(ctl.box);
      row.appendChild(price);
      list.appendChild(row);
    });
    if (keep) {
      var same = list.querySelector('.cart-row[data-id="' + keep.id + '"]');
      var next = same || list.children[Math.min(keep.index, list.children.length - 1)];
      if (next) next.querySelector(same && keep.plus ? ".step-plus" : ".step-minus").focus();
    }
    var c = count();
    $(".cart-empty").hidden = c > 0;
    list.hidden = c === 0;
    $(".cart-form").hidden = c === 0;
    $(".cart-total").hidden = c === 0;
    $(".cart-actions").hidden = c === 0;
    if (priced && !unpriced) {
      $(".cart-total-label").textContent = T.total;
      $(".cart-total-value").textContent = fmtMoney(total);
    } else if (priced) {
      $(".cart-total-label").textContent = T.partial;
      $(".cart-total-value").textContent = fmtMoney(total);
    } else {
      $(".cart-total-label").textContent = T.pricesByPhone;
      $(".cart-total-value").textContent = "";
    }
  }

  function paintFab() {
    var c = count();
    fab.hidden = c === 0;
    fabCount.textContent = String(c);
    fab.setAttribute("aria-label", T.fab + ": " + T.count(c));
  }

  /* kleiner roter Punkt fliegt vom „+“ zum Abholung-Knopf */
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function fly(from) {
    if (calm || fab.hidden || !from || !from.animate || dlg.open) return;
    var a = from.getBoundingClientRect(), b = fab.getBoundingClientRect();
    if (!a.width) return;
    var dot = el("span", "cart-fly");
    dot.setAttribute("aria-hidden", "true");
    dot.style.left = a.left + a.width / 2 + "px";
    dot.style.top = a.top + a.height / 2 + "px";
    document.body.appendChild(dot);
    var dx = b.left + b.width - 27 - (a.left + a.width / 2);
    var dy = b.top + b.height / 2 - (a.top + a.height / 2);
    var anim = dot.animate([
      { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      { transform: "translate(calc(-50% + " + dx * 0.55 + "px), calc(-50% + " + (dy * 0.55 - 60) + "px)) scale(.8)", opacity: 1, offset: 0.55 },
      { transform: "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px)) scale(.35)", opacity: 0.4 }
    ], { duration: 650, easing: "cubic-bezier(.45, 0, .55, 1)" });
    anim.onfinish = function () {
      dot.remove();
      fab.classList.remove("is-bump"); void fab.offsetWidth; fab.classList.add("is-bump");
    };
  }

  function change(id, delta, source) {
    var before = state.items[id] || 0;
    var min = ITEMS[id].min;
    var q = before + delta;
    if (delta > 0 && before === 0) q = min;   /* erster Klick: gleich die Mindestmenge */
    if (delta < 0 && q < min) q = 0;
    q = Math.max(0, Math.min(99, q));
    if (q) state.items[id] = q; else delete state.items[id];
    save();
    paintControls(id);
    paintFab();
    if (dlg.open) renderList();
    if (delta > 0) {
      announce(T.added(ITEMS[id].label, count()));
      if (calm || !source || dlg.open) { if (before === 0) { fab.classList.remove("is-bump"); void fab.offsetWidth; fab.classList.add("is-bump"); } }
      else fly(source);
    } else if (!q) {
      announce(T.removed(ITEMS[id].label));
    }
    if (dlg.open && !count()) $(".cart-close").focus();
  }

  /* Text für Kopieren / Teilen */
  function summary() {
    var lines = [T.head, ""];
    ORDER.forEach(function (id) {
      var it = ITEMS[id], q = state.items[id];
      if (!q) return;
      if (it.min > 1) lines.push((it.nr ? T.nr(it.nr) + " " : "") + it.name + " – " + T.persons(q));
      else lines.push(T.qty(it.name, q, it.nr));
    });
    lines.push("");
    lines.push(T.timeLine + selectedTimeText());
    if (state.note.trim()) lines.push(T.noteLine + state.note.trim());
    return lines.join("\n");
  }

  function paintStatus() {
    var box = $(".cart-status");
    var s = H && H.status ? H.status() : null;
    box.hidden = !s;
    if (!s) return;
    box.classList.toggle("is-open", s.state === "open");
    box.classList.toggle("is-closed", s.state === "closed");
    box.classList.toggle("is-unknown", s.state === "unknown");
    box.querySelector(".status-text").textContent = s.text;
  }

  function openCart() {
    fillTimes();
    renderList();
    paintStatus();
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    document.documentElement.classList.add("cart-open");
  }
  function closeCart() {
    if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
  }
  dlg.addEventListener("close", function () {
    document.documentElement.classList.remove("cart-open");
    fab.focus();
  });
  /* Klick auf den dunklen Hintergrund schließt */
  dlg.addEventListener("click", function (e) { if (e.target === dlg) closeCart(); });

  fab.addEventListener("click", openCart);
  $(".cart-close").addEventListener("click", closeCart);
  select.addEventListener("change", function () { state.time = select.value; save(); });
  note.addEventListener("input", function () { state.note = note.value.slice(0, 500); save(); });

  $(".cart-copy").addEventListener("click", function () {
    var btn = this;
    var done = function (ok) {
      var msg = ok ? T.copied : T.copyFail;
      btn.textContent = msg;
      setTimeout(function () { btn.textContent = T.copy; }, 2200);
      announce(msg);
    };
    var text = summary();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else { done(fallbackCopy(text)); }
  });
  function fallbackCopy(text) {
    var ta = el("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    dlg.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { /* nicht möglich */ }
    ta.remove();
    return ok;
  }

  var share = $(".cart-share");
  if (navigator.share) {
    share.hidden = false;
    share.addEventListener("click", function () {
      navigator.share({ title: T.head, text: summary() }).catch(function () { /* abgebrochen */ });
    });
  }

  $(".cart-clear").addEventListener("click", function () {
    var ids = Object.keys(state.items);
    state.items = {};
    save();
    ids.forEach(paintControls);
    paintFab();
    renderList();
    $(".cart-close").focus();
  });

  ORDER.forEach(paintControls);
  paintFab();
  document.querySelectorAll("[data-cart-tip]").forEach(function (tip) { tip.hidden = false; });
})();
