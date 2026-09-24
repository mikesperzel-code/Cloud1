# Demo-Websites Rodgau

Entwürfe für die Betriebe aus `../leads/rodgau-gastronomie.csv`.

- **Alle Demos in einer Datei:** `alle-demos.html` – funktioniert ohne Internet und ohne weitere Dateien, z. B. in der Claude-App. Links Liste, oben Umschalter Handy/Desktop, Pfeiltasten blättern.
- **Übersicht:** `index.html` öffnen
- **Einzelne Demo:** `sites/<name>/index.html`
- **Neu bauen:** `python3 demos/build.py` (nur Python, keine weiteren Pakete)

## Anpassen

- Deinen Namen oben in `build.py` bei `DESIGNER = "Dein Name"` eintragen – er erscheint im Entwurfs-Hinweis jeder Seite.
- Inhalte (Texte, Öffnungszeiten, Telefonnummern) stehen in `data/betriebe.json`.
- Beispiel-Speisekarten stehen in `MENUS` in `build.py`.

## Wichtig

- Jede Seite ist oben als **Entwurf** gekennzeichnet und per `noindex` für Suchmaschinen gesperrt.
- Die Demos nicht öffentlich unter dem Namen der Betriebe ins Netz stellen – nur zeigen (Laptop, Tablet, Screenshot) oder über einen nicht verlinkten Link teilen.
- Speisekarten sind Beispiele; Öffnungszeiten und Texte stammen aus öffentlichen Verzeichnissen und müssen mit dem Betrieb abgestimmt werden.
- Schriften liegen lokal in `assets/` (keine Google-Fonts-Einbindung, DSGVO-freundlich).
