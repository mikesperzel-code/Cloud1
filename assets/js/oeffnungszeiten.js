/* ==================================================================
   ÖFFNUNGSZEITEN – NUR HIER ÄNDERN!

   Alles auf der Website wird aus dieser Datei erzeugt:
   „Jetzt geöffnet“-Anzeige, Zeitleisten, Footer, gedruckte
   Speisekarte, Hinweis-Banner, Abholzeiten im Fenster „Ihre Abholung“
   und die Daten für Google.

   Stand: Aushang am Restaurant (Foto September 2026).
   ================================================================== */

window.DALMATIA_ZEITEN = {

  /* Reguläre Woche.
     Zeiten als "HH:MM-HH:MM", mehrere Zeiten mit Komma trennen.
     Leere Klammern [] = Ruhetag. */
  woche: {
    montag:     [],
    dienstag:   ["11:30-14:30", "17:00-23:00"],
    mittwoch:   ["11:30-14:30", "17:00-23:00"],
    donnerstag: ["11:30-14:30", "17:00-23:00"],
    freitag:    ["11:30-14:30", "17:00-23:00"],
    samstag:    ["17:00-23:00"],
    sonntag:    ["11:30-14:30", "17:00-22:00"]
  },

  /* Warme Küche bis (laut Aushang am Restaurant). Leer lassen ("") = keine Angabe.
     Danach wird in den Zeitleisten heller gezeichnet und die Abholung bietet
     keine späteren Abholzeiten an. */
  warmeKueche: "21:30",

  /* Ausnahmen: Betriebsurlaub, Feiertage, Sonderzeiten.
     von / bis:  Datum als "JJJJ-MM-TT" (bei einem einzelnen Tag beides gleich)
     zeiten:     [] = geschlossen, oder z. B. ["11:30-14:30"]
     hinweis:    kurzer Text für das Banner oben auf der Seite
     hinweisEn:  (freiwillig) derselbe Text auf Englisch für die englische Version

     Zum Aktivieren eines Beispiels die zwei Schrägstriche // am Zeilenanfang entfernen. */
  ausnahmen: [
    // { von: "2026-12-24", bis: "2026-12-24", zeiten: ["11:30-14:30"], hinweis: "Heiligabend nur mittags" },
    // { von: "2027-08-02", bis: "2027-08-16", zeiten: [], hinweis: "Betriebsurlaub", hinweisEn: "Summer holiday" }
  ],

  /* So viele Tage vor einer Ausnahme erscheint oben das Hinweis-Banner. */
  hinweisTageVorher: 14

  /* Gesetzliche Feiertage in Hessen werden automatisch erkannt.
     Ohne eigenen Eintrag oben steht an diesen Tagen:
     „Feiertag – Zeiten können abweichen“. */
};
