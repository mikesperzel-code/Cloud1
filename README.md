# Restaurant Dalmatia – Website

Statische Website für das Restaurant Dalmatia, Hintergasse 15, 63110 Rodgau-Jügesheim.
Kein Build-Schritt nötig: Ordner auf einen beliebigen Webspace hochladen, fertig.

```
index.html          Startseite (Küche, Speisekarte, Gut zu wissen, Öffnungszeiten, Anfahrt)
impressum.html      Impressum (Vorlage, muss ergänzt werden)
datenschutz.html    Datenschutzerklärung (Vorlage, muss ergänzt werden)
assets/css/         Stylesheet
assets/js/          Öffnungsstatus, Zeitleisten der Öffnungszeiten, Mobilmenü
assets/fonts/       Lokal eingebundene Schriften (Fraunces, Figtree – SIL OFL)
assets/img/         Favicon
```

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.

## Datenquellen

Es sind nur Angaben enthalten, die öffentlich auffindbar waren:

- Adresse und Telefon: Gelbe Seiten, Speisekartenweb, Swipein, Places2 (übereinstimmend)
- Öffnungszeiten: Gelbe Seiten und Google-Daten (über Places2). **Achtung:** Einige Portale nennen für Sonntag
  eine Mittagspause (11:30–14:30 und 17:00–22:00), OpenStreetMap hat sogar ganz andere Zeiten.
  Auf der Website steht Sonntag durchgehend 11:30–22:00 – bitte beim Restaurant bestätigen.
- Ausstattung, Service, Kinder, Parken usw.: Google-Unternehmensprofil
- Lage (direkt am Rathaus Rodgau, S-Bahn Rodgau-Jügesheim ca. 350 m, Bushaltestelle Rodgau-Passage ca. 170 m),
  Stufen am Eingang und vegetarische Gerichte: OpenStreetMap (vegetarisch zusätzlich Speisekartenweb)
- Gerichte: Namen aus den Fotos im Google-Profil. Preise waren online nirgends zu finden.
- Lexikon (Aussprache, Begriffe) und Dalmatien-Text: allgemeines Wissen, keine Aussagen über das Restaurant
- Instagram: [@restaurant_dalmatia_](https://www.instagram.com/restaurant_dalmatia_/)

## Vor dem Veröffentlichen

1. **Impressum** und **Datenschutz**: alle gelb markierten Stellen (`<span class="todo">`) ausfüllen.
2. **Öffnungszeiten** mit dem Restaurant abgleichen. Sie stehen an mehreren Stellen:
   `HOURS` in `assets/js/main.js` (zeichnet die Zeitleisten und die „Jetzt geöffnet“-Anzeige),
   die Textzeilen der Wochen-Zeitleiste und der Footer in `index.html` sowie das JSON-LD im `<head>`.
3. **Preise** (optional): In `index.html` in das jeweilige `<span class="price"></span>` schreiben,
   z. B. `<span class="price">14,90 €</span>`. Leere Preisfelder werden automatisch ausgeblendet.
4. **Fotos** (optional): Nur eigene Fotos des Restaurants verwenden – Bilder aus Google-Bewertungen gehören den jeweiligen Gästen.

## Datenschutz

Keine Cookies, kein Tracking, keine eingebetteten Karten oder Fremd-Schriften.
Google Maps und Instagram sind nur verlinkt.
