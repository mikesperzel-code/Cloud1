# Anleitung: Max G2 Unlock sicher testen

Diese Anleitung führt dich **vom Risikoärmsten zum Riskantesten**. Jeder Schritt
sagt dir, ob der nächste überhaupt Sinn hat. Es kann nichts kaputtgehen, was ein
Aus-/Einschalten nicht behebt: ein abgelehnter Schreibvorgang **ändert einfach
nichts**, und das Tool liest jeden Wert zurück, damit du es sofort siehst.

## Geht das bei DRV 1.8.2?

Dieses Tool ist nur für den **Max G2** (eine einzige DRV-Steuerung). Der G3 ist
innen anders aufgebaut (VCU + MCU) — dafür ist es **nicht** gedacht.

- **Verbinden + Kopplung:** sollte gehen — läuft in der BLE-Firmware, nicht in der DRV.
- **Register lesen (Diagnose):** sollte gehen, und die Register-Zuordnung passt
  genau zu **DRV 1.8.2** (meine Referenz stammt von dieser Version).
- **Geschwindigkeit schreiben:** **unbestätigt — und das ist die eigentliche
  Frage.** Auch wenn die Register stimmen, sperren die G2-Firmwares in diesem
  Bereich den BLE-Schreibweg oft (der Wert wird abgelehnt oder springt zurück,
  sobald die Segway-App sich verbindet). **Der Test unten beantwortet das sicher**
  — bei einem gesperrten Schreibvorgang bleibt der zurückgelesene Wert einfach
  unverändert.

## Vorbereitung

**Roller sicher aufstellen:** auf den Ständer, **Hinterrad frei in der Luft**, nichts
im Weg. Beim ersten echten Schreibtest soll das Rad frei drehen können, nicht du drauf stehen.

**Browser:** Chrome oder Edge (Desktop oder Android). **Nicht** Safari/iOS.

**Die Seite über https oder localhost öffnen** (nicht als `file://`):

```bash
cd web && python3 -m http.server 8777
# dann http://localhost:8777 in Chrome öffnen
```
Oder die Datei `g2max-unlock.html` auf einen HTTPS-Host legen (z. B. Netlify Drop).

## Schritt 1 — Krypto prüfen (ohne Roller)

Nur zur Sicherheit, dass der Build heil ist:
```bash
node web/test_parity.mjs        # erwartet: ALL PARITY CHECKS PASS
```
(Oder beim Python-Tool: `g2unlock selftest`.)

## Schritt 2 — Verbinden & koppeln

1. Roller einschalten.
2. Auf der Seite **„Verbinden & koppeln"** klicken, deinen Roller im Browser-Dialog wählen.
3. Beim **ersten Mal** erscheint **„⚡ Jetzt den Power-Knopf am Roller drücken!"** —
   drück ihn innerhalb von ~60 Sekunden einmal.
4. Erfolg = Status wird **grün „online"** und im Protokoll steht `AUTH ok`.

**Wenn das klappt, funktioniert die Kernsache bei deiner Firmware schon.** Das
Passwort wird lokal gespeichert; beim nächsten Mal brauchst du keinen Knopfdruck.

Klappt es nicht:
- `PRE_COMM abgelehnt` → falsche Seriennummer (Feld „Seriennummer" mit dem genauen
  angezeigten Namen füllen), oder V3Auth-/app-gebundenes Gerät (nicht unterstützt).
- `AUTH fehlgeschlagen` → evtl. anderswo (Segway-App) gekoppelt → Haken
  **„Neu koppeln erzwingen"** setzen und erneut verbinden (Knopfdruck).

## Schritt 3 — Diagnose (nur Lesen, kein Risiko)

**„Register auslesen"** klicken. Du bekommst eine Tabelle, u. a.:
- `max_speed  0x20:0xF1` → sollte deine aktuelle Obergrenze zeigen (z. B. 25 km/h).
- `cur_speed`, `mode_cap_a/b`, `ride_mode` …

**Wichtig:** Vergleiche `max_speed` mit dem, was die **Segway-App** anzeigt. Stimmen
sie überein, ist das das richtige Register. Wenn `max_speed` „ERR" zeigt oder
unsinnig ist, **nicht schreiben** — schick mir die Tabelle, dann passe ich das an.

→ **Diesen Diagnose-Dump bitte an mich schicken.** Damit bestätige ich die Register für deine 1.8.2.

## Schritt 4 — Testlauf des Schreibens (sendet nichts)

1. Abschnitt **„Geschwindigkeit"**: **„Lesen"** → aktueller Wert.
2. Neue Obergrenze eintragen (klein anfangen, z. B. **27**).
3. Haken **„Testlauf"** lassen → **„Schreiben"**.
4. Es wird nur der exakte Frame angezeigt, **nichts gesendet**. So siehst du, was
   rausginge.

## Schritt 5 — Echter Schreibtest (Rad frei in der Luft!)

1. Haken **„Testlauf"** entfernen.
2. **„Schreiben"**, Nachfrage bestätigen.
3. Das Tool schreibt und **liest sofort zurück**:
   - `Rücklesen: 27 km/h ✓` → **hat funktioniert**, deine 1.8.2 akzeptiert den Schreibvorgang.
   - `… (unverändert …)` → **Firmware lehnt den BLE-Schreibvorgang ab.** Kein Schaden;
     dann geht es über diesen Weg bei deiner Firmware nicht.
4. Erst wenn das Rücklesen passt: am ausgeschalteten/eingeschalteten Roller prüfen,
   ob die App/der Tacho den neuen Wert zeigt. Dann vorsichtig real testen.

## Schritt 6 — Zurücksetzen

Einfach wieder **„Lesen"**, ursprünglichen Wert eintragen und schreiben. Oder den
Roller über die Segway-App auf die gewünschte Stufe stellen.

## Experten-Register

Falls `max_speed` nicht das richtige Register ist, kannst du unter **„Register
(Experten)"** einzelne Adressen lesen/schreiben (Board z. B. `0x20`, Adresse z. B.
`0x73`, Daten little-endian wie `1e00` für 30). Immer erst lesen, Testlauf, dann
schreiben + rücklesen.

## Was mir schicken für Feintuning

1. Den **Diagnose-Dump** (Schritt 3).
2. Die **Firmware-Versionen** (Segway-App → Info): DRV/Controller, BMS, BLE.
3. Was `max_speed` zeigt vs. was die **App** anzeigt.
4. Beim Schreibtest: `✓` oder „unverändert".

Damit kann ich die Register-Zuordnung für genau deinen Roller (DRV 1.8.2) bestätigen
oder anpassen.
