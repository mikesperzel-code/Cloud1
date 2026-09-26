# Restaurant Dalmatia – Website

Statische Website für das Restaurant Dalmatia, Hintergasse 15, 63110 Rodgau-Jügesheim.
Kein Build-Schritt nötig: Ordner auf einen beliebigen Webspace hochladen, fertig.

```
index.html          Startseite (Speisekarte, Lexikon, Öffnungszeiten, Anfahrt, Fragen)
impressum.html      Impressum (Vorlage, muss ergänzt werden)
datenschutz.html    Datenschutzerklärung (Vorlage, muss ergänzt werden)
404.html            Fehlerseite „Seite nicht gefunden“ (ohne externe Dateien)
robots.txt          Erlaubt Suchmaschinen das Indexieren
site.webmanifest    Name und Symbol, wenn jemand die Seite auf den Handy-Startbildschirm legt
.htaccess           Für Apache-Webhoster: 404-Seite, Komprimierung, Browser-Cache
assets/css/         Stylesheet (style.css) und Druckansicht (print.css, wird nur beim Drucken geladen)
assets/js/oeffnungszeiten.js   ÖFFNUNGSZEITEN, Urlaub & Sonderzeiten – die einzige Stelle zum Ändern
assets/js/main.js   Öffnungsstatus, Zeitleisten, Hinweis-Banner, Feiertage, Drucken, Mobilmenü
assets/js/i18n-en.js  Englische Übersetzungen (deutscher Text → englischer Text)
assets/js/i18n.js   Schaltet mit ?lang=en auf Englisch um
assets/js/cart.js   Bestellzettel zum Abholen (Warenkorb)
assets/fonts/       Lokal eingebundene Schriften (Fraunces, Figtree – SIL OFL)
assets/img/         Favicon und App-Symbole, Vorschaubild für WhatsApp/Facebook (share.jpg),
                    Lageplan der Ortsmitte (lageplan.svg), Zeichnungen der beliebten Gerichte (gericht-*.svg),
                    Olivenzweig (olive.svg), Muster für Papier, Flechtband und Wellen
                    (textur-papier.svg, band-pleter.svg, welle.svg), Sternenhimmel (sterne.svg),
                    Küstenstädtchen im Footer (skyline.svg)
```

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.

## Datenquellen

Es sind nur Angaben enthalten, die öffentlich auffindbar waren:

- Adresse und Telefon: Gelbe Seiten, Speisekartenweb, Swipein, Places2 (übereinstimmend)
- Öffnungszeiten: Gelbe Seiten und Google-Daten (über Places2), Stand der Prüfung 26.09.2026.
  **Achtung, die Quellen widersprechen sich:**
  - Sonntag: Gelbe Seiten und Google 11:30–22:00 durchgehend; Swipein und Speisekartenweb 11:30–14:30 und 17:00–22:00.
  - OpenStreetMap (vor Ort geprüft am 25.09.2025) nennt ganz andere Zeiten: Mo–Sa 11:30–14:00 und 16:30–23:00,
    So und Feiertage 11:00–23:00 – also auch **montags geöffnet**.
  - Auf der Website steht die Fassung von Google/Gelbe Seiten. **Bitte unbedingt beim Restaurant bestätigen.**
- Lieferdienst: steht im Google-Profil, Speisekartenweb schreibt dagegen „kein Lieferservice“ – bitte bestätigen.
- Ausstattung, Service, Kinder, Parken usw.: Google-Unternehmensprofil
- Lage, „mehrere Stufen am Eingang“ und vegetarische Gerichte: OpenStreetMap (vegetarisch zusätzlich Speisekartenweb).
  Das Rathaus Rodgau hat dieselbe Adresse (Hintergasse 15) – „direkt am Rathaus“ stimmt.
- Bushaltestelle: offizieller Name „Jügesheim Rodgau-Passage“ (RMV); S-Bahn-Linie S1
- Lageplan und Fußwege: aus OpenStreetMap-Daten (Stand 26.09.2026) gezeichnet. Die Fußwege wurden über das
  Wegenetz berechnet: S-Bahn Rodgau-Jügesheim → Restaurant rund 590 m (ca. 7–8 Min.),
  Bushaltestelle Rodgau-Passage → Restaurant rund 300 m (ca. 4 Min.), gerechnet mit 80 m pro Minute.
  Die Quellenangabe „© OpenStreetMap-Mitwirkende (ODbL)“ unter der Karte muss stehen bleiben.
- Gerichte: Namen aus den Fotos im Google-Profil und von speisekarte.menu. Ein Foto heißt dort „Tortilla mit Sahnesoße“,
  zeigt aber Nudeln – dieses Gericht steht deshalb nicht auf der Website, bis der richtige Name bekannt ist (Cordon Bleu, Dalmatia-Teller,
  Mediterraner Teller, Kartoffelbrei, Calamari; dort auch: veganes Angebot sehr begrenzt). Preise waren online nirgends zu finden.
- „Beliebt bei unseren Gästen“: Dorade und Palatschinken sind im Google-Profil als „Beliebt“ markiert,
  der Grillteller steht bei speisekarte.menu unter „Popular Items“. Die Bilder sind Zeichnungen, keine Fotos.
- Lexikon (Aussprache, Begriffe) und Dalmatien-Text: allgemeines Wissen, keine Aussagen über das Restaurant
  („Palatschinken“ ist laut Wikipedia vor allem in Österreich gebräuchlich)
- Instagram: [@restaurant_dalmatia_](https://www.instagram.com/restaurant_dalmatia_/)

## Vor dem Veröffentlichen

1. **Impressum** und **Datenschutz**: alle gelb markierten Stellen (`<span class="todo">`) ausfüllen.
2. **Öffnungszeiten** mit dem Restaurant abgleichen und in `assets/js/oeffnungszeiten.js` eintragen.
   Das ist die einzige Stelle: Hero, Zeitleisten, Footer, gedruckte Speisekarte und die Daten für Google
   werden daraus erzeugt.
3. **Preise** (optional): In `index.html` in das jeweilige `<span class="price"></span>` schreiben,
   z. B. `<span class="price">14,90 €</span>` oder bei Getränken `<span class="price">0,2 l 4,50 €</span>`
   (gerechnet wird mit der Zahl direkt vor dem €). Leere Preisfelder werden automatisch ausgeblendet.
4. **Fotos** (optional): Nur eigene Fotos des Restaurants verwenden – Bilder aus Google-Bewertungen gehören den jeweiligen Gästen.
5. **Vorschaubild**: Sobald die Website eine Adresse hat, in `index.html` bei `og:image` die volle URL eintragen
   (z. B. `https://www.dalmatia-rodgau.de/assets/img/share.jpg`) – WhatsApp und Facebook brauchen eine vollständige Adresse.

## Urlaub, Feiertage, Sonderzeiten

In `assets/js/oeffnungszeiten.js` unter `ausnahmen` eintragen, z. B.:

```js
{ von: "2027-08-02", bis: "2027-08-16", zeiten: [], hinweis: "Betriebsurlaub" },
{ von: "2026-12-24", bis: "2026-12-24", zeiten: ["11:30-14:30"], hinweis: "Heiligabend nur mittags" }
```

- Ab `hinweisTageVorher` Tagen (Standard 14) erscheint oben ein Hinweis-Banner.
- „Jetzt geöffnet“, die Tages-Zeitleiste und die Wochenansicht berücksichtigen die Ausnahmen automatisch.
- Gesetzliche Feiertage in Hessen werden automatisch erkannt. Ohne eigenen Eintrag steht dort
  „Feiertag – Zeiten können abweichen“ (die Balken sind dann schraffiert).
- Für Google werden Ausnahmen als `specialOpeningHoursSpecification` mitgeliefert.

## Bestellzettel (Warenkorb zum Abholen)

- Neben jedem Gericht (außer Getränken) gibt es einen „+“-Knopf, auch auf den Karten „Beliebt bei unseren Gästen“.
  Sobald etwas ausgewählt ist, erscheint unten rechts der Knopf **Bestellzettel** mit der Anzahl.
- Im Bestellzettel: Mengen ändern, **Wunsch-Abholzeit** (aus den Öffnungszeiten berechnet: frühestens in
  30 Minuten, im 15-Minuten-Takt, Feiertage und Urlaub werden berücksichtigt) und **Anmerkungen**.
- Bestellt wird **telefonisch**: „Anrufen & bestellen“ wählt die Nummer, „Liste kopieren“ bzw. „Teilen“ gibt
  die Auswahl als Text weiter. Direkt über dem Anruf-Knopf steht, ob gerade geöffnet ist
  (z. B. „Geschlossen · öffnet morgen um 11:30 Uhr“). Es ist bewusst **keine Online-Bestellung** – dafür bräuchte es Preise,
  einen Bestellweg (z. B. E-Mail oder Bestellsystem), die Zustimmung des Restaurants und die gesetzlichen
  Pflichtangaben für Online-Verträge.
- **Preise:** Sobald in `index.html` Preise eingetragen sind, zeigt der Bestellzettel automatisch die Summe.
- Die Auswahl bleibt nur im Browser (Session Storage) bis der Tab geschlossen wird – siehe Datenschutz.
- Getränke haben keinen „+“-Knopf (`data-no-order` an der Kategorie in `index.html`).

## Englische Version

- Oben rechts in der Kopfleiste gibt es den Knopf **EN** bzw. **DE** (auch auf dem Handy immer sichtbar).
  Die englische Seite ist `index.html?lang=en`.
- Die deutsche Seite bleibt die einzige Quelle: Speisekarte und Preise werden nur in `index.html` gepflegt.
  Preise erscheinen automatisch auch in der englischen Version.
- Die Übersetzungen stehen in `assets/js/i18n-en.js` – links der deutsche Text, rechts der englische.
  Wird ein deutscher Text geändert oder ein neues Gericht eingefügt, erscheint auf der englischen Seite
  so lange der deutsche Text, bis die Übersetzung ergänzt ist. Es kann also nichts Falsches angezeigt werden.
  Welche Texte noch fehlen, steht in der Browser-Konsole (F12) unter „Englisch: noch nicht übersetzt“.
- Öffnungsstatus, Wochentage, Feiertage und Datumsangaben werden automatisch englisch angezeigt.
  Für Urlaubshinweise kann in `oeffnungszeiten.js` zusätzlich `hinweisEn` eingetragen werden.
- Impressum und Datenschutz bleiben deutsch (das ist rechtlich in Ordnung).

## Kleine Extras

- **Besuch planen:** Unter den Öffnungszeiten kann man ein Datum wählen und sieht sofort, ob geöffnet ist –
  inklusive Ausnahmen und hessischer Feiertage.
- **Nacht-Stimmung:** Zwischen 21:30 und 6:00 Uhr zeigt die Küstenszene Mond und Sterne statt Sonnenuntergang,
  der Leuchtturm schaltet sein Licht ein, die Möwen „schlafen“ und ab und zu fällt eine Sternschnuppe.
- **Gestaltung:** Stempel „Kroatische Küche · Rodgau · Dobar tek“ mit Schachbrett-Wappen an der Tageskarte,
  die Sonne geht beim Laden auf, feine rote Lesefortschritt-Linie unter der Kopfleiste, pulsierende Markierung
  im Lageplan, aufgleitende Antworten bei den häufigen Fragen und ein Küstenstädtchen bei Nacht im Footer.
- **Bewegung:** Boot, Wasser und das Einblenden der Abschnitte sind abgeschaltet, wenn im Gerät
  „Bewegung reduzieren“ eingestellt ist.

## Qualität (gemessen mit Google Lighthouse und axe-core)

| | Leistung | Barrierefreiheit | Best Practices | SEO |
|---|---|---|---|---|
| Handy (mit Komprimierung wie beim Webhoster) | 97–98 | 100 | 100 | 100 |
| Computer | 100 | 100 | 100 | 100 |

axe-core meldet auf allen Seiten 0 Verstöße. Die Schriften sind auf die Zeichen für Deutsch und Kroatisch
reduziert (rund 150 KB statt 190 KB).

## Speisekarte drucken

Unter der Speisekarte gibt es den Knopf „Speisekarte drucken / als PDF speichern“. Er druckt nur die Karte,
passend auf eine A4-Seite, mit Adresse, Telefon und Öffnungszeiten. Im Druckdialog „Als PDF speichern“
wählen, um eine PDF-Datei zu erhalten.

## Sicherheitsnetz bei Tippfehlern

Enthält `oeffnungszeiten.js` einen Fehler (z. B. ein fehlendes Komma), zeigt die Website statt falscher
Zeiten den Hinweis „Öffnungszeiten telefonisch: 06106 2789882“. Einzelne falsche Einträge (z. B. „25:00“
oder der 30. Februar) werden übersprungen. Details stehen in der Browser-Konsole (F12).

## Datenschutz

Keine Cookies, kein Tracking, keine eingebetteten Karten oder Fremd-Schriften.
Der Lageplan ist eine lokale Bilddatei; Google Maps und Instagram sind nur verlinkt.

## Hosting

- Alle Dateien und Ordner hochladen (auch die unsichtbare Datei `.htaccess`).
- Die `.htaccess` sorgt dafür, dass Browser Seiten, Stylesheet und Skripte bei jedem Besuch kurz auf eine neue
  Fassung prüfen. Geänderte Öffnungszeiten oder ein Urlaubs-Hinweis sind dadurch sofort für alle sichtbar.
- Die 404-Seite verlinkt auf `/` – sie funktioniert am besten, wenn die Website direkt unter der Domain liegt
  (z. B. `https://www.dalmatia-rodgau.de/`), nicht in einem Unterordner.
