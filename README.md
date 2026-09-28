# Restaurant Dalmatia – Website

Statische Website für das Restaurant Dalmatia, Hintergasse 15, 63110 Rodgau-Jügesheim.
Kein Build-Schritt nötig: Ordner auf einen beliebigen Webspace hochladen, fertig.

```
index.html          Startseite (Speisekarte, Lexikon, Öffnungszeiten, Anfahrt, Fragen)
impressum.html      Impressum (Vorlage, muss ergänzt werden)
datenschutz.html    Datenschutzerklärung (Vorlage, muss ergänzt werden)
404.html            Fehlerseite „Seite nicht gefunden“: Nachtszene mit treibendem Boot (ohne externe Dateien)
robots.txt          Erlaubt Suchmaschinen das Indexieren
site.webmanifest    Name und Symbol, wenn jemand die Seite auf den Handy-Startbildschirm legt
.htaccess           Für Apache-Webhoster: 404-Seite, Komprimierung, Browser-Cache
assets/css/         Stylesheet (style.css) und Druckansicht (print.css, wird nur beim Drucken geladen)
assets/js/oeffnungszeiten.js   ÖFFNUNGSZEITEN, Urlaub & Sonderzeiten – die einzige Stelle zum Ändern
assets/js/main.js   Öffnungsstatus, Zeitleisten, Hinweis-Banner, Feiertage, Drucken, Mobilmenü
assets/js/i18n-en.js  Englische Übersetzungen (deutscher Text → englischer Text)
assets/js/i18n.js   Schaltet mit ?lang=en auf Englisch um
assets/js/cart.js   Abholung – Auswahl zum Abholen (Warenkorb)
assets/fonts/       Lokal eingebundene Schriften (Fraunces, Figtree – SIL OFL)
assets/img/         Favicon und App-Symbole, Vorschaubild für WhatsApp/Facebook (share.jpg),
                    Lageplan der Ortsmitte (lageplan.svg), Zeichnungen der beliebten Gerichte (gericht-*.svg),
                    Olivenzweig (olive.svg), Muster für Papier, Flechtband und Wellen
                    (textur-papier.svg, band-pleter.svg, welle.svg), Sternenhimmel (sterne.svg),
                    Küstenstädtchen im Footer (skyline.svg), Zeichnungen für die Seitenränder (deco-*.svg)
```

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.

## Datenquellen

Es sind nur Angaben enthalten, die öffentlich auffindbar waren:

- Adresse und Telefon: Gelbe Seiten, Speisekartenweb, Swipein, Places2 (übereinstimmend)
- **Speisekarte, Preise, Öffnungszeiten, „Warme Küche bis 21:30 Uhr“, Inhaber (Fam. Vuko) und Leitspruch:**
  Aushang am Restaurant (Foto September 2026). Das ist die wichtigste Quelle der Website.
  - Auf dem Aushang stehen drei Zeilen ohne erkennbare Wochentage: 11:30–14:30 und 17:00–23:00 / 17:00–23:00 /
    11:30–14:30 und 17:00–22:00. Das passt zu Di–Fr / Sa / So bei Gelbe Seiten, Swipein und Speisekartenweb.
    **Sonntag hat also eine Mittagspause** (Google nannte 11:30–22:00 durchgehend).
  - OpenStreetMap nennt ganz andere Zeiten (Mo–Sa 11:30–14:00 und 16:30–23:00) – vermutlich veraltet.
  - Zwei Preise lagen auf dem Foto unter einer Spiegelung und fehlen: Nr. 54 Gefüllte Pljeskavica und Nr. 55
    Ćevapčići. Der Preis von Nr. 56 (15,90 €) ließ sich mit stärkerer Bildbearbeitung lesen: Er steht – wie alle
    Preise auf dem Aushang leicht schräg – in der Zeile von Nr. 56. Die Nummer von „Scampi vom Grill“ war verdeckt.
  - Rechtschreibung leicht vereinheitlicht (z. B. „Ćevapčići“ statt „Cevapcici“, „Thunfisch“, „Coupe Dänemark“);
    Namen, Beilagen und Preise sind wie auf dem Aushang. Die Zusatzstoff-Ziffer „(8)“ bei Nr. 61 fehlt, weil die
    Erklärung dazu auf dem Foto nicht zu sehen war.
- Lieferung: Es gibt **nur Abholung** (Angabe des Auftraggebers; Speisekartenweb schreibt ebenfalls „kein Lieferservice“,
  bei Lieferportalen ist das Restaurant nicht zu finden – nur das Google-Profil nennt einen Lieferdienst). Die Website
  sagt deshalb an mehreren Stellen „keine Lieferung“: Abschnitt „Bestellen & selbst abholen“, Fenster „Ihre Abholung“,
  Info-Karte „Service“ und Frage 03. Sollte sich das ändern, diese Stellen anpassen.
- „Telefon/Fax: 06106 - 2789882“ steht auf dem Aushang – deshalb im Impressum „Telefon und Fax“.
- Ausstattung, Service, Kinder, Parken usw.: Google-Unternehmensprofil
- Lage, „mehrere Stufen am Eingang“ und vegetarische Gerichte: OpenStreetMap (vegetarisch zusätzlich Speisekartenweb).
  Das Rathaus Rodgau hat dieselbe Adresse (Hintergasse 15) – „direkt am Rathaus“ stimmt.
- Bushaltestelle: offizieller Name „Jügesheim Rodgau-Passage“ (RMV); S-Bahn-Linie S1
- Lageplan und Fußwege: aus OpenStreetMap-Daten (Stand 26.09.2026) gezeichnet. Die Fußwege wurden über das
  Wegenetz berechnet: S-Bahn Rodgau-Jügesheim → Restaurant rund 590 m (ca. 7–8 Min.),
  Bushaltestelle Rodgau-Passage → Restaurant rund 300 m (ca. 4 Min.), gerechnet mit 80 m pro Minute.
  Die Quellenangabe „© OpenStreetMap-Mitwirkende (ODbL)“ unter der Karte muss stehen bleiben.
- Gerichte, die nur auf Gäste-Fotos bei Google oder bei speisekarte.menu vorkamen, aber nicht auf dem Aushang
  (Steak mit Reis, Rinderleber mit Bratkartoffeln, Beilagensalat, Kartoffelbrei), sind entfernt. Getränke stehen
  nicht auf dem Aushang; Wein, Bier, Spirituosen und Kaffee kommen aus dem Google-Profil (ohne Preise). (Cordon Bleu, Dalmatia-Teller,
  Mediterraner Teller, Kartoffelbrei, Calamari; dort auch: veganes Angebot sehr begrenzt). Preise waren online nirgends zu finden.
- „Beliebt bei unseren Gästen“: Dorade und Palatschinken sind im Google-Profil als „Beliebt“ markiert,
  der Grillteller steht bei speisekarte.menu unter „Popular Items“. Die Bilder sind Zeichnungen, keine Fotos.
  Die Preise auf diesen Karten werden automatisch aus der Speisekarte übernommen.
- Lexikon (Aussprache, Begriffe) und Dalmatien-Text: allgemeines Wissen, keine Aussagen über das Restaurant
  („Palatschinken“ ist laut Wikipedia vor allem in Österreich gebräuchlich)
- Instagram: [@restaurant_dalmatia_](https://www.instagram.com/restaurant_dalmatia_/)

## Vor dem Veröffentlichen

1. **Impressum** und **Datenschutz**: alle gelb markierten Stellen (`<span class="todo">`) ausfüllen –
   laut Aushang ist Familie Vuko Inhaber, fürs Impressum braucht es aber den vollständigen Namen.
2. **Öffnungszeiten** mit dem Restaurant abgleichen und in `assets/js/oeffnungszeiten.js` eintragen.
   Das ist die einzige Stelle: Hero, Zeitleisten, Footer, gedruckte Speisekarte und die Daten für Google
   werden daraus erzeugt.
3. **Preise** stehen vom Aushang drin; die zwei fehlenden (Nr. 54 und 55) oder spätere Änderungen in `index.html`
   in das jeweilige `<span class="price"></span>` schreiben,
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
- Für Google werden Ausnahmen als `specialOpeningHoursSpecification` mitgeliefert, außerdem die Preisspanne der Karte
  (`priceRange`, automatisch aus den Preisen berechnet).
- `warmeKueche: "21:30"` steuert „Warme Küche bis 21:30 Uhr“ an allen Stellen: Tageskarte oben, Zeitleisten (danach
  schraffiert), Fragen, gedruckte Karte, Abholservice und die letzte Abholzeit im Fenster „Ihre Abholung“. Nach 21:30 steht oben
  „Jetzt geöffnet · bis 23:00 Uhr · warme Küche geschlossen“.

## Abholung (nur Selbstabholung – keine Lieferung)

- Name: früher „Bestellzettel“, jetzt überall **Abholung** – damit klar ist, dass nichts geliefert wird.
  Der Knopf unten rechts heißt „Abholung“, das Fenster „Ihre Abholung – Nur Selbstabholung · keine Lieferung“.
- Abschnitt **„Bestellen & selbst abholen“** (`#abholen`, auch im Menü oben): drei gezeichnete Schritte
  Aussuchen → Anrufen → Abholen, gestaltet wie ein Abrisszettel mit Stempel „nur Abholung“, rechts Telefonnummer,
  Live-Status und „Anrufen & bestellen“.
- Neben jedem Gericht (außer Getränken) gibt es einen „+“-Knopf, auch auf den Karten „Beliebt bei unseren Gästen“.
  Sobald etwas ausgewählt ist, erscheint unten rechts der Knopf **Abholung** mit der Anzahl.
- Im Fenster „Ihre Abholung“: Mengen ändern, **Wunsch-Abholzeit** (aus den Öffnungszeiten berechnet: frühestens in
  30 Minuten, im 15-Minuten-Takt, abends höchstens bis zum Ende der warmen Küche, Feiertage und Urlaub werden
  berücksichtigt) und **Anmerkungen**.
- Bestellt wird **telefonisch**: „Anrufen & bestellen“ wählt die Nummer, „Liste kopieren“ bzw. „Teilen“ gibt
  die Auswahl als Text weiter. Direkt über dem Anruf-Knopf steht, ob gerade geöffnet ist
  (z. B. „Geschlossen · öffnet morgen um 11:30 Uhr“). Es ist bewusst **keine Online-Bestellung** – dafür bräuchte es Preise,
  einen Bestellweg (z. B. E-Mail oder Bestellsystem), die Zustimmung des Restaurants und die gesetzlichen
  Pflichtangaben für Online-Verträge.
- **Preise:** Das Fenster rechnet die Summe aus den Preisen der Karte aus. Fehlt bei einem Gericht der Preis,
  heißt es „Summe der Gerichte mit Preis“. Bei der Dalmacija-Platte (Preis pro Person) gilt die Menge als Personenzahl.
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
- **Countdown:** Kurz vor Öffnung oder Schluss zeigt die Statusanzeige „öffnet in 25 Min.“ bzw. „schließt in 20 Min.“,
  abends außerdem „warme Küche noch 15 Min.“ (aktualisiert sich jede Minute).
- **Nacht-Stimmung:** Zwischen 21:30 und 6:00 Uhr zeigt die Küstenszene Mond und Sterne statt Sonnenuntergang,
  der Leuchtturm schaltet sein Licht ein, die Möwen „schlafen“ und ab und zu fällt eine Sternschnuppe.
- **Seitenränder:** Auf breiten Bildschirmen (ab 1380 px) stehen links und rechts neben dem Inhalt feine Zeichnungen:
  Olivenzweig, Zitronenzweig, Amphore, Weintrauben, Fische, Anker, Leuchtturm, eine Gajeta (dalmatinisches Boot mit
  Lateinersegel) und die Windrose der Adria mit den Namen der Winde (Tramontana, Bura, Levant, Jugo, Oštro, Lebić,
  Pulenat, Maestral). Zweige wiegen sich leicht, Boote schaukeln. Auf Handy und Tablet werden sie gar nicht geladen.
  Position und Größe stehen direkt in `index.html` (`style="--top:…;--w:…"`).
- **Beim Scrollen** versinkt die Sonne langsam im Meer (in Browsern, die Scroll-Animationen können – sonst bleibt
  sie einfach stehen). Die Kopfleiste bekommt einen weichen Schatten.
- **Häufige Fragen:** Links steht eine Kontaktkarte, die live zeigt, ob gerade geöffnet ist.
- **Lexikon auf dem Handy:** zum Wischen nebeneinander statt neun Karten untereinander.
- **Impressum und Datenschutz** haben einen eigenen Kopfbereich mit Abendhimmel, den Text auf einer Papierkarte
  und daneben Kontakt und Links. Der Rechtstext selbst ist unverändert.
- **Abendstimmung:** Über der Küstenszene liegt ein warmer Sonnenuntergangs-Himmel, das Meer spiegelt das Licht; unter
  dem Namen zeichnet sich beim Laden ein goldener Schwung. Überschriften haben kursive Akzentwörter, Karten erscheinen
  beim Scrollen nacheinander, die Lieblingsgerichte tragen ein „Beliebt“-Band, die häufigen Fragen sind nummeriert.
- **Gestaltung:** Stempel „Kroatische Küche · Rodgau · Dobar tek“ mit Schachbrett-Wappen an der Tageskarte,
  die Sonne geht beim Laden auf, feine rote Lesefortschritt-Linie unter der Kopfleiste, pulsierende Markierung
  im Lageplan, aufgleitende Antworten bei den häufigen Fragen und ein Küstenstädtchen bei Nacht im Footer.
- **Bewegung:** Boot, Wasser und das Einblenden der Abschnitte sind abgeschaltet, wenn im Gerät
  „Bewegung reduzieren“ eingestellt ist.

## Qualität (gemessen mit Google Lighthouse und axe-core)

| | Leistung | Barrierefreiheit | Best Practices | SEO |
|---|---|---|---|---|
| Handy (mit Komprimierung wie beim Webhoster) | 96 | 100 | 100 | 100 |
| Computer | 100 | 100 | 100 | 100 |

axe-core meldet auf allen Seiten 0 Verstöße. (Handy vorher 97–98: Die vollständige Karte mit 71 Gerichten macht die Seite etwas größer.) Die Schriften sind auf die Zeichen für Deutsch und Kroatisch
reduziert (rund 150 KB statt 190 KB).

## Speisekarte

- Jedes Gericht hat die **Nummer wie auf der Karte im Restaurant** (`<span class="menu-nr">35</span>`). Die Nummer
  erscheint auch in der Abholung („2 × Nr. 55 Ćevapčići“) – praktisch beim Bestellen am Telefon.
- Neues Gericht: eine `<li class="menu-item" id="gericht-NUMMER">` in der passenden Kategorie kopieren und anpassen;
  für die englische Seite die Texte in `assets/js/i18n-en.js` ergänzen.
- Auf dem Handy läuft die Leiste mit den Kategorien beim Scrollen mit und zeigt, wo man gerade ist.
- **Suche** über der Karte: findet Namen, Beschreibungen und Nummern („55“, „Nr. 100“). Akzente und Umlaute sind
  egal („cevapcici“ findet „Ćevapčići“, „kaese“ findet „Käse“), ein Kategorienname zeigt die ganze Kategorie.
  Gedruckt wird immer die ganze Karte, auch wenn gerade gesucht wird. Am Computer springt die Taste **/** in die Suche.
- Gerichte für die Abholung sind in der Karte golden hinterlegt – so sieht man beim Scrollen, was schon ausgewählt ist.
- Fehlt ein Preis, steht dort `<span class="price price-ask">Preis auf Anfrage</span>` (z. B. Nr. 54 und 55).
  Sobald der Preis bekannt ist, einfach den Text durch den Preis ersetzen und `price-ask` entfernen.
- `data-min="2"` an einem Gericht (Dalmacija-Platte) sorgt dafür, dass die Abholung mit 2 Personen beginnt.
- **Allergene:** Unter der Karte steht „Informationen zu Allergenen und Zusatzstoffen erhalten Sie auf Nachfrage bei
  unserem Personal.“ Das ist in Deutschland Pflicht (Lebensmittelinformations-Verordnung). Bitte mit dem Restaurant
  klären, dass das Personal darüber Auskunft geben kann (oder eine Allergenliste bereithält).

## Speisekarte drucken

Unter der Speisekarte gibt es den Knopf „Speisekarte drucken / als PDF speichern“. Er druckt nur die Karte,
in drei Spalten auf Vorder- und Rückseite einer A4-Seite, mit Adresse, Telefon, Öffnungszeiten und warmer Küche. Im Druckdialog „Als PDF speichern“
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
