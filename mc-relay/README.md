# mc-relay

Relay-Client für Minecraft Bedrock Edition. Das iPhone verbindet sich nicht direkt mit dem Server, sondern mit diesem Relay. Der Relay liest und verändert die Pakete und leitet sie weiter. Dafür muss auf dem iPhone nichts injiziert werden (kein Jailbreak, kein Sideload).

## Voraussetzungen
- Ein Rechner im selben WLAN wie das iPhone (oder ein VPS) mit Node.js 14 oder neuer. Getestet mit Node 14.21.3 und 22 (`src/compat.js` gleicht unter Node 14 eine fehlende Krypto-Eigenschaft aus). Die Xbox-Anmeldung ist unter Node 14 nicht getestet.
- Die exakte Minecraft-Version des iPhones (Pflicht, siehe unten).

## Start
```
cd mc-relay
npm install
node src/index.js --dest <server[:port]> --version <x.y.z>
```
`.npmrc` setzt `ignore-scripts=true`, damit das native RakNet nicht gebaut werden muss. Der Relay nutzt das reine JS-RakNet.

Danach im Spiel: Spielen, Server, Server hinzufügen, Adresse = IP des Rechners, Port = 19132.

Beim ersten Beitritt auf einem Xbox-Live-Server zeigt der Relay einen Anmeldecode (Handy und Terminal). Auf microsoft.com/link anmelden, dann erneut beitreten. `--offline` schaltet die Anmeldung auf beiden Seiten aus (nur für LAN- und Testserver).

## Version
`--version` muss genau die Version des iPhones sein. Ist der Relay älter als das Handy, lehnt er die Verbindung ab. Weicht die Version in die andere Richtung ab, stimmen die Paketschemas nicht. Unterstützt sind die Versionen, die `node src/index.js --dest x --version 0` auflistet.

## Befehle (im Spiel-Chat, werden nicht an den Server gesendet)
| Befehl | Wirkung |
|---|---|
| `.hud [on/off]` | Koordinaten und nächste Spieler in der Action Bar |
| `.range <n>` | Radar-Reichweite in Blöcken |
| `.nv [on/off]` | Nachtsicht (rein clientseitiger Effekt) |
| `.vel <0-100>` | Anteil des Rückstoßes, der ankommt (100 = Vanilla, 0 = keiner) |
| `.log on/off/only a,b` | Paket-Logger nach `logs/*.jsonl` |
| `.status`, `.help` | Zustand und Hilfe |

## Stand
| Teil | Status |
|---|---|
| Paketfelder (set_title, text, mob_effect, add_player, move_player, move_entity_delta, remove_entity, set_entity_motion, player_auth_input, start_game) | gegen die Schemas aus minecraft-data gelesen; Kodieren und Dekodieren getestet für 1.21.120, 1.26.45, 1.26.60 |
| Tracker, Radar-Richtung, Befehle, Velocity-Skalierung | Unit-Tests |
| Relay startet, nimmt einen Offline-Client an | getestet (Loopback) |
| Verbindung iPhone, Relay, echter Server | nicht geprüft |
| Nachtsicht (Effekt-ID 16) | aus der Bedrock-Effekttabelle, nicht Teil des Protokolls, im Spiel zu prüfen |
| `move_entity_delta` liefert absolute Koordinaten | Annahme, im Spiel zu prüfen (Radar-Distanz mit der echten vergleichen) |
| Wirkung von `.vel` | hängt davon ab, ob der Server den Rückstoß per `set_entity_motion` sendet und die Bewegung nicht selbst korrigiert |

## Grenzen
Server mit serverseitiger Bewegungsprüfung korrigieren Fliegen, Speed und ähnliche Eingriffe. Solche Module sind deshalb nicht enthalten. Der Paket-Logger dient dazu, auf einem konkreten Server zu sehen, was er tatsächlich sendet und prüft.

## Tests
`npm test` (14 Checks).
