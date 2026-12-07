# Schlafwelle: smarter Wecker

Eine Web-App (PWA), die deinen Schlaf über Nacht mit dem Bewegungssensor des Handys verfolgt und dich **innerhalb eines Weckfensters genau dann weckt, wenn du leicht schläfst**. Findet sich keine leichte Phase, klingelt es spätestens zur eingestellten Weckzeit.

## So funktioniert's

1. **Messen**: Das Handy liegt neben dem Kissen auf der Matratze. Der Beschleunigungssensor (und optional das Mikrofon) liefert pro Sekunde einen Bewegungswert. Es wird nichts aufgenommen und nichts verschickt.
2. **Schätzen**: Jede Minute wird als *wach*, *leicht* oder *tief* eingeordnet. Lange Ruhe ohne Bewegung bedeutet Tief- oder REM-Schlaf, Bewegungen bedeuten leichten Schlaf oder einen Zykluswechsel. Die Messschwelle passt sich automatisch an Matratze und Handy an.
3. **Zyklen lernen**: Bewegungen nach langer Ruhe markieren das Ende eines ~90-Minuten-Schlafzyklus. Daraus schätzt die App deine persönliche Zykluslänge und sagt das nächste Zyklusende voraus.
4. **Wecken**: Im Weckfenster (10 bis 45 Min) klingelt es, sobald du dich bewegst **und** ein zweiter Hinweis dazukommt: eine kräftige Bewegung, mehrere Bewegungen kurz hintereinander oder ein vorhergesagtes Zyklusende. Ein einzelnes Zucken im Tiefschlaf reicht nicht.
5. **Sicherheitsnetz**: Zur eingestellten Weckzeit klingelt es immer.

Weitere Funktionen:
- Sanft lauter werdende Wecktöne (Glocken, Vögel, Klassisch), live erzeugt, ohne Audiodateien
- Schlummern-Funktion
- Auswertung jeder Nacht mit Schlafphasen-Grafik, Einschlafdauer, Tief- und Leichtschlaf-Anteil, Zyklen
- Verlauf aller Nächte und eine Empfehlung, wann du ins Bett gehen solltest, damit ein Zyklusende ins Weckfenster fällt
- Demo-Nacht: eine simulierte Nacht in 40 Sekunden, um alles auszuprobieren
- Bildschirm bleibt an (Wake Lock), dunkelt aber automatisch ab
- Funktioniert offline und lässt sich auf den Home-Bildschirm installieren

## Alles in einer Datei

`dist/schlafwelle.html` enthält die komplette App in einer einzigen HTML-Datei, die man direkt öffnen kann (Doppelklick genügt). Neu bauen mit `npm run build`. Offline-Cache und Installation auf dem Home-Bildschirm gibt es nur in der normalen Version mit `index.html`.

## Auf dem Handy nutzen

Browser geben Bewegungssensor und Mikrofon nur über **HTTPS** frei. Die App besteht aus statischen Dateien und braucht keinen Server-Code. Jeder HTTPS-Webspace reicht, zum Beispiel:

- **GitHub Pages**: In den Repository-Einstellungen unter *Pages* den Branch als Quelle wählen. Für private Repositories braucht das ein kostenpflichtiges GitHub-Konto.
- **Netlify Drop** oder **Cloudflare Pages**: Den Ordner hochladen, fertig.

Danach die Seite auf dem Handy öffnen, über *Teilen → Zum Home-Bildschirm* installieren und abends auf **Schlaf starten** tippen. Das iPhone fragt dabei nach dem Zugriff auf die Bewegungsdaten.

**Tipps für die Nacht:**
- Handy mit dem Display nach unten neben das Kissen legen und das Ladekabel anschließen.
- Die Seite geöffnet lassen. Der Bildschirm bleibt an, wird aber schwarz.
- iPhone: Lautlos-Schalter prüfen und die Lautstärke hochdrehen.
- Für die ersten Nächte zusätzlich den normalen Wecker auf die späteste Zeit stellen. Ein Browser kann vom System beendet werden.

## Grenzen

Die Schlafphasen werden aus Bewegungen geschätzt, nicht aus Hirnströmen wie im Schlaflabor. Tief- und REM-Schlaf sehen für das Handy gleich aus (beide ruhig). Die App ist kein Medizinprodukt.

## Entwicklung

```bash
npm test          # Tests des Erkennungs-Algorithmus (Node 20+)
npm run build     # baut dist/schlafwelle.html (alles in einer Datei)
npm start         # lokaler Server auf http://localhost:8080 (Demo-Nacht läuft auch am Computer)
```

| Datei | Inhalt |
| --- | --- |
| `js/analyzer.js` | Phasen-Schätzung, Zyklus-Modell und Weckentscheidung (ohne Browser-APIs, testbar) |
| `js/simulator.js` | Simulierte Nächte für Demo und Tests |
| `js/sensors.js` | Bewegungssensor und Mikrofon → ein Messwert pro Sekunde |
| `js/alarm.js` | Wecktöne per Web Audio, Vibration |
| `js/app.js` | Oberfläche und Ablauf einer Nacht |
| `js/charts.js` | Schlafkurve und Hypnogramm als SVG |
| `js/storage.js` | Speicherung im Browser (localStorage) |
| `sw.js`, `manifest.webmanifest` | Offline-Betrieb und Installation |

Der Test `simulierte Nächte` lässt 150 simulierte Nächte durchlaufen. Er prüft, dass nie aus dem Tiefschlaf geweckt wird und dass bei vorzeitigem Wecken in mindestens 85 % der Fälle eine leichte Phase vorlag. Die Simulation beruht auf plausiblen Annahmen, nicht auf Messdaten. Sie prüft also die Logik, nicht die Physiologie.
