#!/usr/bin/env python3
"""Erzeugt Demo-Websites für die Betriebe in data/betriebe.json.

Aufruf:  python3 demos/build.py
Ergebnis: demos/sites/<slug>/index.html und demos/index.html (Übersicht)
"""
import base64
import html
import json
import re
import urllib.parse
from pathlib import Path

# Wird im Demo-Hinweis oben auf jeder Seite angezeigt.
DESIGNER = "Dein Name"

ROOT = Path(__file__).resolve().parent
DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]

SERIF = "'Fraunces', Georgia, 'Times New Roman', serif"
ROUND = "'Fredoka', ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif"
CONDENSED = "'Oswald', 'Arial Narrow', Impact, sans-serif"

THEMES = {
    # bg, surface, ink, muted, line, accent, on-accent, accent2, hero-bg, heading font, heading case
    "eis":        dict(bg="#FFF8F2", surface="#FFFFFF", ink="#3A2A2E", muted="#7B6A6C", line="#F1E2DA", accent="#E4577B", on="#FFFFFF", accent2="#7DBE8C", hero="linear-gradient(135deg,#FFE1E8 0%,#FFF1DC 55%,#E3F4E3 100%)", font=ROUND, upper=False),
    "pizza":      dict(bg="#FBF6EE", surface="#FFFFFF", ink="#2B1D14", muted="#6E5E52", line="#EADFCF", accent="#C23B22", on="#FFFFFF", accent2="#4F6B3A", hero="linear-gradient(135deg,#F7E6D0 0%,#FBF6EE 60%,#E7EEDB 100%)", font=SERIF, upper=False),
    "italian":    dict(bg="#FAF6F0", surface="#FFFFFF", ink="#2A1A1C", muted="#6D5B5D", line="#E9DED3", accent="#8C2F39", on="#FFFFFF", accent2="#5B7B4A", hero="linear-gradient(135deg,#F1E1DA 0%,#FAF6F0 60%,#E6ECDD 100%)", font=SERIF, upper=False),
    "greek":      dict(bg="#F6F9FC", surface="#FFFFFF", ink="#0F2742", muted="#51647A", line="#DCE6F0", accent="#1D5FA8", on="#FFFFFF", accent2="#D5A03B", hero="linear-gradient(135deg,#DDEBF8 0%,#F6F9FC 60%,#F7EBD2 100%)", font=SERIF, upper=False),
    "balkan":     dict(bg="#FAF7F2", surface="#FFFFFF", ink="#1D2430", muted="#5D6573", line="#E8E1D6", accent="#B3262E", on="#FFFFFF", accent2="#1F4E79", hero="linear-gradient(135deg,#F3DEDC 0%,#FAF7F2 55%,#DCE6F1 100%)", font=SERIF, upper=False),
    "asian":      dict(bg="#15110E", surface="#201A16", ink="#F6EEE3", muted="#BFB2A3", line="#3A302A", accent="#D6A546", on="#1A140F", accent2="#C2412D", hero="radial-gradient(120% 90% at 80% 20%,#3A2A1E 0%,#15110E 70%)", font=SERIF, upper=False),
    "thai":       dict(bg="#F6FAF5", surface="#FFFFFF", ink="#1C2A21", muted="#5B6B60", line="#DDE8DC", accent="#2E7D4F", on="#FFFFFF", accent2="#E0A526", hero="linear-gradient(135deg,#DCEFDD 0%,#F6FAF5 55%,#FBEFCF 100%)", font=SERIF, upper=False),
    "doener":     dict(bg="#FFFFFF", surface="#FFF7F0", ink="#161310", muted="#5E5650", line="#F0E3D8", accent="#E2521D", on="#FFFFFF", accent2="#FFC23D", hero="linear-gradient(135deg,#FFE8D6 0%,#FFFFFF 60%,#FFF3CC 100%)", font=CONDENSED, upper=True),
    "grill":      dict(bg="#FFFBF5", surface="#FFFFFF", ink="#1E150F", muted="#655950", line="#F0E2D2", accent="#D9480F", on="#FFFFFF", accent2="#F2B632", hero="linear-gradient(135deg,#FFE3C7 0%,#FFFBF5 60%,#FFF0C2 100%)", font=CONDENSED, upper=True),
    "turkish":    dict(bg="#FFF9F3", surface="#FFFFFF", ink="#231612", muted="#6A5A54", line="#EFE0D4", accent="#B23A1E", on="#FFFFFF", accent2="#1E6F6B", hero="linear-gradient(135deg,#F6DCCF 0%,#FFF9F3 60%,#D7ECEA 100%)", font=CONDENSED, upper=True),
    "gaststaette":dict(bg="#F5F1E8", surface="#FFFDF8", ink="#22301F", muted="#5E6A58", line="#E3DCCB", accent="#2F5D3A", on="#FFFFFF", accent2="#B8862E", hero="linear-gradient(135deg,#E1E8D6 0%,#F5F1E8 60%,#F2E3C4 100%)", font=SERIF, upper=False),
    "kneipe":     dict(bg="#171411", surface="#221E19", ink="#F3EBDD", muted="#B9AD9C", line="#3A332B", accent="#E0A43A", on="#1A140C", accent2="#9C4A22", hero="radial-gradient(120% 90% at 80% 15%,#3B2D1E 0%,#171411 70%)", font=CONDENSED, upper=True),
}

ICONS = {
    "star": '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>',
    "music": '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    "ice": '<path d="M8 11l4 10 4-10"/><path d="M7 11a5 5 0 0 1 10 0z"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "pin": '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    "heart": '<path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.4 4 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.1 0 5.4 2.9 4.3 6.2C19.5 15.4 12 20 12 20z"/>',
    "flame": '<path d="M12 22c4 0 7-2.7 7-6.8 0-3.2-2-5.6-3.6-7.3.2 2.2-.8 3.6-2.1 4.1.3-3.5-1.5-6.9-4.8-9 .4 3.2-1.2 5.4-2.7 7.1C4.6 11.4 5 13.2 5 15.2 5 19.3 8 22 12 22z"/>',
    "truck": '<path d="M3 6h11v10H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    "leaf": '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-6.5 10-8.5"/>',
    "users": '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2c2.9.3 5 2.5 5 5.8"/>',
    "calendar": '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    "target": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    "mug": '<path d="M5 7h10v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M15 10h2.5a2.5 2.5 0 0 1 0 5H15"/><path d="M5 7c0-2 1.5-3 3-3 .6-1 1.6-1.5 2.7-1.5 1.8 0 3.3 1.5 3.3 3.3V7"/>',
    "cards": '<rect x="3" y="5" width="11" height="15" rx="1.5" transform="rotate(-8 8.5 12.5)"/><rect x="10" y="4" width="11" height="15" rx="1.5" transform="rotate(8 15.5 11.5)"/>',
    "phone": '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    "route": '<circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="5" r="2.2"/><path d="M8 19h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/>',
    "insta": '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9"/>',
    "bag": '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
}


def icon(name, cls="ic"):
    return (f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')


# Illustrationen: Klassen a1/a2 (Akzentfarben), k (Tinte), s (weiche Fläche), w (hell)
ART = {
    "cone": '''
      <defs><clipPath id="cone-clip"><path d="M140 212 L200 366 L260 212 Z"/></clipPath></defs>
      <circle class="s" cx="200" cy="200" r="170"/>
      <path class="c" d="M140 212 L200 366 L260 212 Z"/>
      <g clip-path="url(#cone-clip)"><path class="cl" d="M110 200 L290 320 M110 240 L290 360 M110 280 L290 400 M290 200 L110 320 M290 240 L110 360 M290 280 L110 400"/></g>
      <circle class="a2" cx="162" cy="204" r="44"/>
      <circle class="a1" cx="238" cy="204" r="44"/>
      <circle class="w" cx="200" cy="150" r="50"/>
      <g class="sp"><rect x="176" y="128" width="12" height="4" rx="2" transform="rotate(-30 182 130)"/><rect x="206" y="118" width="12" height="4" rx="2" transform="rotate(25 212 120)"/><rect x="214" y="156" width="12" height="4" rx="2" transform="rotate(-50 220 158)"/><rect x="180" y="164" width="12" height="4" rx="2" transform="rotate(40 186 166)"/></g>
      <path class="stem" d="M200 100 q6 -22 22 -30"/>
      <circle class="a1" cx="200" cy="102" r="13"/>''',
    "pizza": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <circle class="c" cx="200" cy="200" r="138"/>
      <circle class="a1" cx="200" cy="200" r="118"/>
      <path class="ch" d="M120 170 q20 -30 60 -20 q30 -40 70 -5 q40 10 30 55 q20 40 -20 60 q-20 40 -65 20 q-45 15 -60 -25 q-35 -25 -15 -85z"/>
      <circle class="p" cx="160" cy="160" r="15"/><circle class="p" cx="245" cy="170" r="15"/><circle class="p" cx="200" cy="240" r="15"/>
      <circle class="p" cx="140" cy="235" r="13"/><circle class="p" cx="262" cy="240" r="13"/>
      <path class="a2" d="M205 150 q16 -14 28 2 q-14 12 -28 -2z"/><path class="a2" d="M168 205 q14 -16 28 -2 q-14 14 -28 2z"/><path class="a2" d="M230 205 q16 -12 26 4 q-14 10 -26 -4z"/>
      <path class="cut" d="M200 62 L200 338 M80 130 L320 270 M80 270 L320 130"/>''',
    "gyros": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <rect class="k" x="195" y="40" width="10" height="320" rx="5"/>
      <path class="a1" d="M150 90 h100 l-18 220 h-64 z"/>
      <path class="ln" d="M154 130 h92 M158 170 h84 M162 210 h76 M166 250 h68 M170 285 h60"/>
      <rect class="a2" x="140" y="80" width="120" height="16" rx="8"/>
      <rect class="a2" x="160" y="306" width="80" height="14" rx="7"/>
      <path class="fl" d="M105 330 q10 -30 22 -8 q6 -26 20 -4 q10 -20 16 6"/>
      <path class="fl" d="M238 330 q10 -30 22 -8 q6 -26 20 -4 q10 -20 16 6"/>''',
    "bowl": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <path class="st" d="M160 110 q-14 -24 0 -44 M200 100 q-14 -24 0 -44 M240 110 q-14 -24 0 -44"/>
      <path class="k" d="M75 190 h250 a125 125 0 0 1 -250 0z"/>
      <path class="a1" d="M75 190 h250 a125 125 0 0 1 -4 30 h-242 a125 125 0 0 1 -4 -30z"/>
      <path class="nd" d="M110 188 q20 -40 45 0 q20 -40 45 0 q20 -40 45 0 q20 -40 45 0"/>
      <circle class="a2" cx="150" cy="176" r="12"/><circle class="w" cx="252" cy="174" r="12"/>
      <path class="ch2" d="M250 60 L150 190 M275 70 L178 192"/>
      <rect class="a1" x="160" y="312" width="80" height="14" rx="7"/>''',
    "olive": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <circle class="a2" cx="200" cy="200" r="70"/>
      <path class="br" d="M70 320 C150 260 250 180 330 70"/>
      <g class="lf">
        <path d="M120 283 q-40 -10 -52 -40 q40 2 52 40z"/><path d="M130 276 q10 -40 40 -52 q0 40 -40 52z"/>
        <path d="M185 232 q-40 -8 -54 -38 q40 0 54 38z"/><path d="M195 224 q8 -42 38 -56 q2 40 -38 56z"/>
        <path d="M250 170 q-40 -6 -56 -34 q40 -2 56 34z"/><path d="M258 162 q6 -42 34 -58 q4 40 -34 58z"/>
      </g>
      <ellipse class="k" cx="160" cy="250" rx="13" ry="17"/><ellipse class="k" cx="228" cy="192" rx="13" ry="17"/><ellipse class="a1" cx="292" cy="130" rx="12" ry="16"/>
      <path class="mz" d="M60 360 h40 v-20 h-20 v10 h30 v-20 h40 v20 h-20 v-10 h30 v20 h40 v-20 h-20 v10 h30 v-20 h40 v20 h-20 v-10 h30 v20 h40"/>''',
    "grill": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <path class="fl2" d="M110 300 q15 -50 35 -15 q10 -45 32 -8 q14 -40 34 0 q12 -40 32 -5 q16 -45 36 12 q10 -35 26 16"/>
      <rect class="k" x="80" y="270" width="240" height="14" rx="7"/>
      <rect class="k" x="70" y="140" width="260" height="8" rx="4"/>
      <rect class="a1" x="100" y="120" width="60" height="44" rx="22"/><rect class="a1" x="170" y="120" width="60" height="44" rx="22"/><rect class="a1" x="240" y="120" width="60" height="44" rx="22"/>
      <rect class="k" x="70" y="210" width="260" height="8" rx="4"/>
      <rect class="a2" x="110" y="192" width="50" height="44" rx="10"/><rect class="w" x="168" y="192" width="40" height="44" rx="10"/><rect class="a1" x="216" y="192" width="50" height="44" rx="10"/><rect class="a2" x="274" y="192" width="30" height="44" rx="10"/>''',
    "chicken": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <path class="fl2" d="M100 330 q15 -50 35 -15 q10 -45 32 -8 q14 -40 34 0 q12 -40 32 -5 q16 -45 36 12 q10 -35 26 16"/>
      <path class="a1" d="M150 110 c60 -40 150 0 140 80 c-8 60 -70 80 -110 60 l-40 40 c-10 10 -30 0 -22 -14 l-6 -4 c-16 6 -26 -14 -12 -22 l40 -34 c-30 -30 -40 -80 10 -106z"/>
      <path class="hl" d="M190 120 c40 -10 80 14 80 50"/>
      <circle class="w" cx="112" cy="270" r="14"/><circle class="w" cx="96" cy="250" r="12"/>''',
    "mug": '''
      <circle class="s" cx="200" cy="200" r="170"/>
      <rect class="a2" x="125" y="130" width="130" height="190" rx="18"/>
      <path class="hd" d="M255 170 h28 a34 34 0 0 1 0 68 h-28" />
      <path class="w" d="M118 140 c-10 -40 30 -60 52 -40 c10 -30 60 -30 70 0 c30 -20 60 10 42 42 z"/>
      <path class="gl" d="M160 180 v110 M200 180 v110"/>
      <circle class="bb" cx="180" cy="230" r="5"/><circle class="bb" cx="225" cy="260" r="4"/><circle class="bb" cx="215" cy="205" r="3"/>''',
}

MENUS = {
    "eis": [
        ("Eisbecher", [("Spaghetti-Eis", "Vanilleeis, Erdbeersoße, weiße Schokoraspeln"), ("Erdbeerbecher", "Frische Erdbeeren, Vanilleeis, Sahne"), ("Nussbecher", "Nuss- und Schokoeis, Krokant, Sahne")]),
        ("Sorten", [("Pistazie", "Cremig und intensiv"), ("Stracciatella", "Mit feinen Schokostückchen"), ("Joghurt-Waldfrucht", "Frisch und fruchtig"), ("Mango-Sorbet", "Vegan und erfrischend")]),
        ("Café", [("Espresso & Cappuccino", "Italienische Kaffeespezialitäten"), ("Affogato", "Vanilleeis mit heißem Espresso"), ("Eiskaffee", "Mit Vanilleeis und Sahne")]),
    ],
    "eis_pinsa": [
        ("Eisbecher", [("Spaghetti-Eis", "Vanilleeis, Erdbeersoße, weiße Schokoraspeln"), ("Eistorte", "Auf Bestellung, für jeden Anlass"), ("Fruchtbecher", "Frische Früchte, Sorbet, Sahne")]),
        ("Pinsa", [("Pinsa Margherita", "Tomate, Mozzarella, Basilikum"), ("Pinsa Prosciutto", "Rohschinken, Rucola, Parmesan"), ("Pinsa Vegetariana", "Gegrilltes Gemüse, Mozzarella")]),
        ("Café", [("Espresso & Cappuccino", "Italienische Kaffeespezialitäten"), ("Affogato", "Vanilleeis mit heißem Espresso"), ("Waffeln", "Auch glutenfrei")]),
    ],
    "pizza": [
        ("Pizza", [("Margherita", "Tomaten, Mozzarella, Basilikum"), ("Salame", "Tomaten, Mozzarella, italienische Salami"), ("Diavola", "Scharfe Salami, Peperoni, Oregano"), ("Vegetariana", "Gegrilltes Gemüse, Mozzarella")]),
        ("Pasta", [("Spaghetti Carbonara", "Speck, Ei, Pecorino"), ("Penne all'Arrabbiata", "Pikante Tomatensoße, Knoblauch"), ("Lasagne al forno", "Aus dem Ofen")]),
        ("Dolci", [("Tiramisù", "Hausgemacht"), ("Panna cotta", "Mit Beerensoße")]),
    ],
    "italian": [
        ("Antipasti", [("Vitello tonnato", "Kalbfleisch, Thunfischcreme, Kapern"), ("Bruschetta", "Tomaten, Knoblauch, Basilikum")]),
        ("Primi", [("Tagliatelle ai funghi", "Frische Pilze, Sahne, Petersilie"), ("Risotto del giorno", "Nach Tagesangebot"), ("Pizza Margherita", "Tomaten, Mozzarella, Basilikum")]),
        ("Secondi", [("Saltimbocca alla romana", "Kalbsschnitzel, Salbei, Parmaschinken"), ("Dorade vom Grill", "Mit Zitrone und Rosmarin"), ("Tiramisù", "Hausgemacht")]),
    ],
    "greek": [
        ("Vorspeisen", [("Tzatziki", "Joghurt, Gurke, Knoblauch"), ("Saganaki", "Gebratener Käse mit Zitrone"), ("Gigantes", "Riesenbohnen in Tomatensoße")]),
        ("Vom Grill", [("Gyros-Teller", "Mit Tzatziki, Pommes und Salat"), ("Souvlaki", "Schweinefleischspieße vom Grill"), ("Bifteki", "Gefüllt mit Schafskäse")]),
        ("Spezialitäten", [("Moussaka", "Auberginen, Hackfleisch, Béchamel"), ("Lammkoteletts", "Mit Rosmarinkartoffeln"), ("Kalamari", "Gegrillt oder frittiert")]),
    ],
    "balkan": [
        ("Vom Grill", [("Ćevapčići", "Mit Ajvar, Zwiebeln und Djuveč-Reis"), ("Pljeskavica", "Gefüllt mit Käse"), ("Ražnjići", "Fleischspieße vom Grill")]),
        ("Hausgemacht", [("Ajvar & Kajmak", "Paprikapaste und Rahmkäse mit Brot"), ("Schopska-Salat", "Tomate, Gurke, Paprika, Schafskäse"), ("Grillgemüse", "Vegetarisch, mit Knoblauchöl")]),
        ("Fisch", [("Dorade", "Vom Grill, mit Mangold und Kartoffeln"), ("Calamari", "Gegrillt, mit Knoblauch und Petersilie")]),
    ],
    "asian": [
        ("Vorspeisen", [("Frühlingsrollen", "Knusprig, mit süß-saurer Soße"), ("Wan-Tan-Suppe", "Hausgemachte Teigtaschen in Brühe")]),
        ("Hauptgerichte", [("Ente kross", "Mit Gemüse und Reis"), ("Gebratene Nudeln", "Mit Hühnerfleisch oder Garnelen"), ("Hühnerfleisch süß-sauer", "Mit Ananas und Paprika"), ("Rotes Curry", "Mit Kokosmilch und Thai-Basilikum")]),
        ("Vegetarisch", [("Tofu mit Gemüse", "In Erdnusssoße"), ("Gebratener Reis", "Mit Ei und Gemüse")]),
    ],
    "thai": [
        ("Aus Thailand", [("Pad Thai", "Gebratene Reisnudeln, Erdnüsse, Limette"), ("Grünes Curry", "Mit Kokosmilch und Thai-Basilikum"), ("Tom Kha Gai", "Kokos-Hühnersuppe mit Galgant"), ("Massaman Curry", "Mild, mit Kartoffeln und Erdnüssen")]),
        ("Deutsche Küche", [("Schnitzel mit Pommes", "Klassisch, mit Salat"), ("Currywurst", "Mit hausgemachter Soße")]),
    ],
    "doener": [
        ("Döner", [("Döner im Brot", "Frisches Fladenbrot, Salat, Soße nach Wahl"), ("Dürüm", "Im Yufka-Fladen gerollt"), ("Döner-Teller", "Mit Pommes oder Reis und Salat"), ("Döner-Box", "Mit Pommes, zum Mitnehmen")]),
        ("Aus dem Ofen", [("Lahmacun", "Dünner Teig mit würzigem Hackfleisch"), ("Pide", "Mit Käse, Sucuk oder Spinat"), ("Pizza", "In vielen Varianten")]),
        ("Vegetarisch", [("Falafel", "Mit Hummus und Salat"), ("Halloumi", "Gegrillt, im Brot oder auf dem Teller")]),
    ],
    "turkish": [
        ("Vom Grill", [("Adana Kebap", "Scharfer Hackfleischspieß vom Holzkohlegrill"), ("Köfte", "Mit Bulgur und Grillgemüse"), ("Hähnchenspieß", "Mariniert, mit Reis und Salat")]),
        ("Aus dem Ofen", [("Lahmacun", "Mit Petersilie und Zitrone"), ("Pide", "Mit Käse, Sucuk oder Spinat")]),
        ("Vegetarisch & Dessert", [("Linsensuppe", "Traditionell, vegan"), ("Gemüseteller vom Grill", "Mit Bulgur und Joghurt"), ("Baklava", "Mit Pistazien")]),
    ],
    "chicken": [
        ("Vom Grill", [("Halbes Grillhähnchen", "Knusprig und saftig"), ("Ganzes Grillhähnchen", "Für die ganze Familie"), ("Chicken Wings", "Würzig mariniert")]),
        ("Beilagen", [("Pommes frites", "Frisch frittiert"), ("Krautsalat", "Hausgemacht"), ("Kartoffelsalat", "Nach Hausrezept")]),
    ],
    "gaststaette": [
        ("Klassiker", [("Schnitzel mit Pommes", "Paniert oder als Jägerschnitzel"), ("Rumpsteak", "Mit Kräuterbutter und Bratkartoffeln"), ("Frankfurter Grüne Soße", "Mit Eiern und Kartoffeln")]),
        ("Kleinigkeiten", [("Handkäs mit Musik", "Mit Zwiebeln und Brot"), ("Frikadellen", "Mit Senf und Brötchen")]),
        ("Getränke", [("Bier vom Fass", "Frisch gezapft"), ("Apfelwein", "Im Geripptem")]),
    ],
    "clubhaus": [
        ("Getränke", [("Radeberger vom Fass", "Frisch gezapft"), ("Cocktails", "Klassiker und Sommerdrinks"), ("Kaffee", "Auch zum Kuchen")]),
        ("Kleinigkeiten", [("Currywurst mit Pommes", "Nach dem Match"), ("Schnitzelbrötchen", "Frisch belegt"), ("Brezel", "Für zwischendurch")]),
    ],
    "kneipe": [
        ("Vom Fass", [("Pils", "Frisch gezapft"), ("Weizen", "Hell oder dunkel"), ("Apfelwein", "Im Geripptem")]),
        ("Außerdem", [("Longdrinks", "Die Klassiker"), ("Softdrinks", "Cola, Limo, Apfelschorle"), ("Snacks", "Brezel, Frikadelle, Chips")]),
    ],
}

CSS = """
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 17px/1.6 'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;padding-bottom:0}
a{color:inherit}
img,svg{display:block}
.wrap{width:min(1120px,100% - 32px);margin-inline:auto}
h1,h2,h3{font-family:var(--hfont);line-height:1.1;margin:0;font-weight:700;letter-spacing:-.01em}
.up h1,.up h2,.up h3,.up .brand{text-transform:uppercase;letter-spacing:.01em}
.demo{background:var(--ink);color:var(--bg);font-size:13px;text-align:center;padding:7px 16px;line-height:1.4}
.demo b{font-weight:600}
.demo .s{display:none}
header.top{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:saturate(1.4) blur(10px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:20px;min-height:64px}
.brand{font-family:var(--hfont);font-weight:700;font-size:21px;text-decoration:none;display:flex;align-items:center;gap:10px;line-height:1.1}
.brand .dot{width:30px;height:30px;border-radius:50%;background:var(--accent);color:var(--on);display:grid;place-items:center;flex:none}
.brand .dot svg{width:18px;height:18px}
nav.links{margin-left:auto;display:flex;gap:22px;font-size:15px}
nav.links a{text-decoration:none;color:var(--muted);font-weight:600}
nav.links a:hover{color:var(--ink)}
.btn{display:inline-flex;align-items:center;gap:9px;padding:13px 20px;border-radius:999px;font-weight:700;font-size:16px;text-decoration:none;border:2px solid transparent;transition:transform .15s ease,box-shadow .15s ease;line-height:1.1}
.btn:hover{transform:translateY(-1px)}
.btn .ic{width:19px;height:19px}
.btn.primary{background:var(--accent);color:var(--on);box-shadow:0 8px 20px -10px var(--accent)}
.btn.ghost{border-color:var(--ink);color:var(--ink)}
.btn.soft{background:var(--surface);color:var(--ink);border-color:var(--line)}
header.top .btn{padding:10px 16px;font-size:15px}
.hero{background:var(--hero);overflow:hidden;padding:0}
.hero .wrap{display:grid;grid-template-columns:1.15fr .85fr;gap:40px;align-items:center;padding:56px 0 64px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:18px}
.eyebrow::before{content:"";width:28px;height:2px;background:currentColor}
.hero h1{font-size:clamp(40px,6.4vw,76px)}
.hero p.lead{font-size:clamp(18px,2.2vw,22px);color:var(--muted);max-width:34ch;margin:20px 0 30px}
.cta{display:flex;flex-wrap:wrap;gap:12px}
.chips{display:flex;flex-wrap:wrap;gap:10px 18px;margin-top:30px;font-size:15px;color:var(--muted)}
.chips span{display:inline-flex;align-items:center;gap:7px}
.chips .ic{width:17px;height:17px;color:var(--accent)}
.art{width:100%;max-width:400px;margin-inline:auto;filter:drop-shadow(0 30px 40px rgba(0,0,0,.12))}
.art .s{fill:var(--surface);opacity:.75}.art .a1{fill:var(--accent)}.art .a2{fill:var(--accent2)}.art .k{fill:var(--ink)}.art .w{fill:#FFF6EA}
.art .c{fill:#E7B878}.art .cl{stroke:#B98242;stroke-width:4;fill:none;stroke-linecap:round}
.art .ch{fill:#F6D58A}.art .p{fill:#9E2A18}.art .cut{stroke:#E7B878;stroke-width:5;fill:none}
.art .ln{stroke:rgba(0,0,0,.18);stroke-width:6;fill:none;stroke-linecap:round}
.art .fl,.art .fl2{fill:none;stroke:var(--accent2);stroke-width:10;stroke-linecap:round;stroke-linejoin:round}
.art .st{fill:none;stroke:var(--muted);stroke-width:6;stroke-linecap:round;opacity:.6}
.art .nd{fill:none;stroke:#F2D18A;stroke-width:9;stroke-linecap:round}
.art .ch2{stroke:var(--accent2);stroke-width:9;stroke-linecap:round}
.art .br{fill:none;stroke:#6B5B3A;stroke-width:7;stroke-linecap:round}
.art .lf path{fill:#7C9A5B}
.art .mz{fill:none;stroke:var(--accent);stroke-width:6;stroke-linejoin:miter}
.art .hd{fill:none;stroke:var(--accent2);stroke-width:18}
.art .gl{stroke:rgba(255,255,255,.35);stroke-width:8;stroke-linecap:round}
.art .bb{fill:rgba(255,255,255,.55)}
.art .hl{fill:none;stroke:rgba(255,255,255,.45);stroke-width:10;stroke-linecap:round}
.art .sp rect:nth-child(odd){fill:var(--accent)}.art .sp rect:nth-child(even){fill:var(--accent2)}.art .stem{fill:none;stroke:#6B8E4E;stroke-width:5;stroke-linecap:round}
section{padding:88px 0}
.sec-head{max-width:640px;margin-bottom:40px}
.sec-head .eyebrow{margin-bottom:12px}
.sec-head h2{font-size:clamp(30px,4vw,46px)}
.sec-head p{color:var(--muted);margin:14px 0 0}
.about{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:56px;align-items:start}
.about p{font-size:19px;margin:0 0 18px}
.facts{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:26px}
.facts h3{font-size:20px;margin-bottom:14px}
.facts ul{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.facts li{display:flex;gap:12px;align-items:flex-start;font-size:16px}
.facts li .ic{width:20px;height:20px;color:var(--accent);flex:none;margin-top:3px}
.hls{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:28px}
.card .badge{width:48px;height:48px;border-radius:14px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);display:grid;place-items:center;margin-bottom:18px}
.card .badge .ic{width:24px;height:24px}
.card h3{font-size:22px;margin-bottom:8px}
.card p{margin:0;color:var(--muted)}
.band{background:var(--surface);border-block:1px solid var(--line)}
.menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:36px 48px}
.menu h3{font-size:24px;padding-bottom:12px;margin-bottom:6px;border-bottom:2px solid var(--accent)}
.menu ul{list-style:none;margin:0;padding:0}
.menu li{padding:14px 0;border-bottom:1px dashed var(--line)}
.menu li b{display:block;font-weight:700}
.menu li span{color:var(--muted);font-size:15px}
.note{margin-top:30px;font-size:14px;color:var(--muted);display:flex;gap:8px;align-items:center}
.note .ic{width:16px;height:16px}
.info{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}
.box{background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:30px}
.box h3{font-size:26px;margin-bottom:18px}
table.hours{width:100%;border-collapse:collapse;font-size:16px}
table.hours td{padding:10px 0;border-bottom:1px solid var(--line)}
table.hours td{vertical-align:top}
table.hours td:first-child{padding-right:12px}
table.hours .nw{white-space:nowrap}
table.hours td:last-child{text-align:right;font-variant-numeric:tabular-nums}
table.hours tr.today td{font-weight:700;color:var(--accent)}
table.hours tr.closed td:last-child{color:var(--muted)}
.hint{font-size:14px;color:var(--muted);margin-top:14px}
.contact-list{display:grid;gap:18px;margin-bottom:26px}
.contact-list>div{display:flex;gap:14px;align-items:flex-start;overflow-wrap:anywhere}
.contact-list>div>div{min-width:0}
.contact-list .ic{width:22px;height:22px;color:var(--accent);flex:none;margin-top:2px}
.contact-list small{display:block;color:var(--muted);font-size:13px;text-transform:uppercase;letter-spacing:.06em;font-weight:700}
.contact-list a{text-decoration:none;font-weight:600}
footer{padding:40px 0 48px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}
footer .wrap{display:flex;flex-wrap:wrap;gap:12px 28px;justify-content:space-between}
footer a{color:var(--muted)}
.mbar{display:none}
@media (max-width:860px){
  nav.links{display:none}
  header.top .btn{margin-left:auto}
  .hero .wrap{grid-template-columns:1fr;padding:40px 0 56px;gap:24px}
  .art{max-width:200px;margin:8px auto 0}
  .about,.info{grid-template-columns:minmax(0,1fr);gap:28px}
  .box{padding:24px 20px}
  table.hours{font-size:15px}
  .hls{grid-template-columns:1fr}
  section{padding:64px 0}
}
@media (max-width:640px){
  body{padding-bottom:76px}
  .demo{font-size:12px;padding:6px 12px}.demo .l{display:none}.demo .s{display:inline}
  header.top .btn{display:none}
  .brand{font-size:19px}
  .mbar{display:grid;grid-template-columns:1fr 1fr;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:30;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line)}
  .mbar .btn{justify-content:center;padding:13px 10px}
  .cta .btn{flex:1 1 auto;justify-content:center}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn{transition:none}}
"""


def esc(s):
    return html.escape(s, quote=True)


def tel(phone):
    digits = re.sub(r"\D", "", phone)
    return "+49" + digits[1:] if digits.startswith("0") else "+" + digits


def maps(name, addr):
    return "https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote(f"{name}, {addr}")


def hours_block(b):
    h = b.get("hours")
    note = b.get("hours_note")
    if not h:
        extra = f'<p class="hint">{esc(note)}</p>' if note else ""
        return (f'<p>Die aktuellen Öffnungszeiten erfahren Sie telefonisch unter '
                f'<a href="tel:{tel(b["phone"])}"><b>{esc(b["phone"])}</b></a>.</p>{extra}')
    rows = []
    for i, (day, val) in enumerate(zip(DAYS, h)):
        closed = " closed" if val.lower().startswith(("ruhetag", "bitte", "bei ")) else ""
        slots = "<br>".join(f'<span class="nw">{esc(v)}</span>' for v in val.split(" · "))
        rows.append(f'<tr data-day="{i}" class="{closed.strip()}"><td>{day}</td><td>{slots}</td></tr>')
    extra = f'<p class="hint">{esc(note)}</p>' if note else ""
    return f'<table class="hours">{"".join(rows)}</table>{extra}'


def page(b):
    t = THEMES[b["theme"]]
    name, phone = b["name"], b["phone"]
    first = b["locations"][0]["addr"]
    district = b.get("district") or ""
    where = f"Rodgau-{district}" if district and "&" not in district else "Rodgau"
    cta_label = b.get("cta", "Jetzt anrufen")
    route = maps(name, first)
    insta = b.get("instagram")
    order = b.get("order_url")

    root_vars = ";".join([f"--bg:{t['bg']}", f"--surface:{t['surface']}", f"--ink:{t['ink']}", f"--muted:{t['muted']}",
                          f"--line:{t['line']}", f"--accent:{t['accent']}", f"--on:{t['on']}", f"--accent2:{t['accent2']}",
                          f"--hero:{t['hero']}", f"--hfont:{t['font']}"])

    ctas = [f'<a class="btn primary" href="tel:{tel(phone)}">{icon("phone")}{esc(cta_label)}</a>']
    if order:
        ctas.append(f'<a class="btn ghost" href="{esc(order)}" target="_blank" rel="noopener">{icon("bag")}Online bestellen</a>')
    ctas.append(f'<a class="btn ghost" href="{esc(route)}" target="_blank" rel="noopener">{icon("route")}Route planen</a>')

    chips = [f'<span>{icon("pin")}{esc(first)}</span>', f'<span>{icon("phone")}{esc(phone)}</span>']
    if len(b["locations"]) > 1:
        chips[0] = f'<span>{icon("pin")}{len(b["locations"])} Standorte in Rodgau</span>'

    facts = [f'<li>{icon("pin")}<span>{esc(loc.get("label", "") + ": " if loc.get("label") else "")}{esc(loc["addr"])}</span></li>'
             for loc in b["locations"]]
    facts.append(f'<li>{icon("phone")}<span><a href="tel:{tel(phone)}">{esc(phone)}</a></span></li>')
    if insta:
        facts.append(f'<li>{icon("insta")}<span><a href="https://www.instagram.com/{esc(insta)}/" target="_blank" rel="noopener">@{esc(insta)}</a></span></li>')

    highlights = "".join(
        f'<div class="card"><div class="badge">{icon(ic)}</div><h3>{esc(h)}</h3><p>{esc(p)}</p></div>'
        for ic, h, p in b["highlights"])

    menu = "".join(
        f'<div><h3>{esc(cat)}</h3><ul>' + "".join(f'<li><b>{esc(n)}</b><span>{esc(d)}</span></li>' for n, d in items) + "</ul></div>"
        for cat, items in MENUS[b["menu"]])

    contact = []
    for loc in b["locations"]:
        label = loc.get("label", "Adresse")
        contact.append(f'<div>{icon("pin")}<div><small>{esc(label)}</small>{esc(loc["addr"])}<br>'
                       f'<a href="{esc(maps(name, loc["addr"]))}" target="_blank" rel="noopener">Auf der Karte öffnen →</a></div></div>')
    contact.append(f'<div>{icon("phone")}<div><small>Telefon</small><a href="tel:{tel(phone)}">{esc(phone)}</a></div></div>')
    if insta:
        contact.append(f'<div>{icon("insta")}<div><small>Instagram</small><a href="https://www.instagram.com/{esc(insta)}/" target="_blank" rel="noopener">@{esc(insta)}</a></div></div>')

    about = "".join(f"<p>{esc(p)}</p>" for p in b["about"])
    brand_icon = {"eis": "ice", "doener": "flame", "grill": "flame", "turkish": "flame", "kneipe": "mug", "gaststaette": "mug"}.get(b["theme"], "star")

    return f"""<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{esc(name)} – {esc(b['category'])} in {esc(where)} (Entwurf)</title>
<meta name="description" content="{esc(b['tagline'])}">
<link rel="stylesheet" href="../../assets/fonts.css">
<style>:root{{{root_vars}}}{CSS}</style>
</head>
<body class="{'up' if t['upper'] else ''}">
<div class="demo"><b>Entwurf</b> · <span class="l">Demo-Website von {esc(DESIGNER)} – keine offizielle Seite von {esc(name)}. Inhalte sind Platzhalter aus öffentlichen Quellen.</span><span class="s">Demo von {esc(DESIGNER)} – keine offizielle Seite</span></div>
<header class="top"><div class="wrap">
  <a class="brand" href="#top"><span class="dot">{icon(brand_icon)}</span>{esc(name)}</a>
  <nav class="links" aria-label="Hauptnavigation"><a href="#ueber">Über uns</a><a href="#karte">Speisekarte</a><a href="#zeiten">Öffnungszeiten</a><a href="#kontakt">Kontakt</a></nav>
  <a class="btn primary" href="tel:{tel(phone)}">{icon("phone")}Anrufen</a>
</div></header>
<main id="top">
<section class="hero"><div class="wrap">
  <div>
    <div class="eyebrow">{esc(b['category'])}{' · ' + esc(district) if district else ''}</div>
    <h1>{esc(name)}</h1>
    <p class="lead">{esc(b['tagline'])}</p>
    <div class="cta">{''.join(ctas)}</div>
    <div class="chips">{''.join(chips)}</div>
  </div>
  <svg class="art" viewBox="0 0 400 400" role="img" aria-label="Illustration">{ART[b['art']]}</svg>
</div></section>

<section id="ueber"><div class="wrap about">
  <div>
    <div class="sec-head"><div class="eyebrow">Über uns</div><h2>Herzlich willkommen</h2></div>
    {about}
  </div>
  <aside class="facts"><h3>Auf einen Blick</h3><ul>{''.join(facts)}</ul></aside>
</div></section>

<section class="band"><div class="wrap">
  <div class="sec-head"><div class="eyebrow">Darum zu uns</div><h2>Was uns ausmacht</h2></div>
  <div class="hls">{highlights}</div>
</div></section>

<section id="karte"><div class="wrap">
  <div class="sec-head"><div class="eyebrow">Speisekarte</div><h2>Eine kleine Auswahl</h2><p>Die vollständige Karte gibt es bei uns vor Ort – oder fragen Sie telefonisch nach.</p></div>
  <div class="menu">{menu}</div>
  <p class="note">{icon("star")}Beispielauswahl im Entwurf – wird durch Ihre echte Speisekarte ersetzt.</p>
</div></section>

<section class="band" id="zeiten"><div class="wrap info">
  <div class="box"><h3>Öffnungszeiten</h3>{hours_block(b)}</div>
  <div class="box" id="kontakt"><h3>Kontakt & Anfahrt</h3>
    <div class="contact-list">{''.join(contact)}</div>
    <div class="cta"><a class="btn primary" href="tel:{tel(phone)}">{icon("phone")}{esc(cta_label)}</a><a class="btn soft" href="{esc(route)}" target="_blank" rel="noopener">{icon("route")}Route planen</a></div>
  </div>
</div></section>
</main>
<footer><div class="wrap">
  <span>© <span data-year>2026</span> {esc(name)} · {esc(first)}</span>
  <span><a href="#">Impressum</a> · <a href="#">Datenschutz</a></span>
</div></footer>
<div class="mbar"><a class="btn primary" href="tel:{tel(phone)}">{icon("phone")}Anrufen</a><a class="btn soft" href="{esc(route)}" target="_blank" rel="noopener">{icon("route")}Route</a></div>
<script>
(function(){{var d=(new Date().getDay()+6)%7,r=document.querySelector('tr[data-day="'+d+'"]');if(r)r.classList.add('today');
var y=document.querySelector('[data-year]');if(y)y.textContent=new Date().getFullYear();}})();
</script>
</body>
</html>
"""


def overview(items):
    groups = {"A": "Top-Kandidaten", "B": "Gute Kandidaten", "C": "Weitere"}
    parts = []
    for prio, title in groups.items():
        cards = []
        for b in [x for x in items if x["prio"] == prio]:
            t = THEMES[b["theme"]]
            cards.append(
                f'<a class="tile" href="sites/{b["slug"]}/index.html" style="--a:{t["accent"]};--h:{t["hero"]};--i:{t["ink"]}">'
                f'<span class="sw"><svg viewBox="0 0 400 400" aria-hidden="true">{ART[b["art"]]}</svg></span>'
                f'<span class="tx"><b>{esc(b["name"])}</b><small>{esc(b["category"])}{" · " + esc(b["district"]) if b.get("district") else ""}</small></span></a>')
        parts.append(f'<h2>{prio} – {title} <span>{len(cards)}</span></h2><div class="grid">{"".join(cards)}</div>')
    return f"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Demo-Websites Rodgau</title>
<link rel="stylesheet" href="assets/fonts.css">
<style>
:root{{--bg:#F7F5F1;--ink:#1D1B18;--muted:#6B665E;--line:#E4DFD6;--card:#FFFFFF}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#161513;--ink:#F1EEE8;--muted:#A8A196;--line:#34312C;--card:#1F1D1A}}}}
:root[data-theme="dark"]{{--bg:#161513;--ink:#F1EEE8;--muted:#A8A196;--line:#34312C;--card:#1F1D1A}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.5 'Inter',system-ui,sans-serif}}
.wrap{{width:min(1100px,100% - 32px);margin:0 auto;padding:48px 0 64px}}
h1{{font-family:'Fraunces',Georgia,serif;font-size:clamp(32px,5vw,48px);margin:0 0 8px;line-height:1.1}}
p.lead{{color:var(--muted);margin:0 0 36px;max-width:60ch}}
h2{{font-size:18px;margin:36px 0 14px;display:flex;align-items:center;gap:10px}}
h2 span{{font-size:13px;color:var(--muted);border:1px solid var(--line);border-radius:99px;padding:1px 9px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}}
.tile{{display:flex;gap:14px;align-items:center;padding:12px;border:1px solid var(--line);border-radius:16px;background:var(--card);text-decoration:none;color:inherit;transition:transform .15s}}
.tile:hover{{transform:translateY(-2px)}}
.sw{{width:64px;height:64px;border-radius:12px;background:var(--h);flex:none;display:grid;place-items:center;--accent:var(--a);--accent2:var(--a);--ink:var(--i);--surface:#fff;--muted:#999}}
.sw svg{{width:54px;height:54px}}
.sw .s{{fill:#fff;opacity:.6}}.sw .a1,.sw .a2{{fill:var(--a)}}.sw .k{{fill:var(--i)}}.sw .w{{fill:#FFF6EA}}.sw .c{{fill:#E7B878}}.sw .ch{{fill:#F6D58A}}.sw .p{{fill:#9E2A18}}.sw .lf path{{fill:#7C9A5B}}
.sw .sp,.sw .stem,.sw .cl,.sw .cut,.sw .ln,.sw .fl,.sw .fl2,.sw .st,.sw .nd,.sw .ch2,.sw .br,.sw .mz,.sw .hd,.sw .gl,.sw .hl,.sw .dr{{fill:none;stroke:none}}
.tx b{{display:block;font-size:16px}}.tx small{{color:var(--muted)}}
</style></head><body><div class="wrap">
<h1>Demo-Websites Rodgau</h1>
<p class="lead">{len(items)} Entwürfe für Gastronomiebetriebe in Rodgau ohne eigene oder mit veralteter Website. Jede Seite ist als Entwurf gekennzeichnet und für Suchmaschinen gesperrt.</p>
{''.join(parts)}
</div></body></html>
"""


FONT_LINK = '<link rel="stylesheet" href="../../assets/fonts.css">'


def embedded_fonts():
    css = (ROOT / "assets" / "fonts.css").read_text(encoding="utf-8")
    def inline(m):
        data = base64.b64encode((ROOT / "assets" / m.group(1)).read_bytes()).decode()
        return f"url(data:font/woff2;base64,{data})"
    return re.sub(r"url\((fonts/[\w.-]+\.woff2)\)", inline, css)


def gallery(items):
    """Eine einzige, in sich geschlossene Datei mit allen Demos (für die Vorschau in der Claude-App)."""
    fonts = embedded_fonts()
    demos = []
    for b in items:
        t = THEMES[b["theme"]]
        demos.append(dict(slug=b["slug"], name=b["name"], prio=b["prio"], category=b["category"],
                          district=b.get("district", ""), accent=t["accent"],
                          html=page(b).replace(FONT_LINK, "<!--FONTS-->")))
    data = json.dumps(dict(fonts=fonts, demos=demos), ensure_ascii=False).replace("</", "<\\/")
    return """<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Demo-Websites Rodgau</title>
<style id="fonts"></style>
<style>
:root{--bg:#F4F2EE;--panel:#FFFFFF;--ink:#1D1B18;--muted:#6B665E;--line:#E2DDD4;--sel:#1D1B18;--on-sel:#FFFFFF;--stage:#E8E4DC}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#151412;--panel:#1E1C19;--ink:#F1EEE8;--muted:#A39C91;--line:#34302B;--sel:#F1EEE8;--on-sel:#151412;--stage:#0E0D0C}}
:root[data-theme="dark"]{--bg:#151412;--panel:#1E1C19;--ink:#F1EEE8;--muted:#A39C91;--line:#34302B;--sel:#F1EEE8;--on-sel:#151412;--stage:#0E0D0C}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:400 14px/1.45 'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;display:grid;grid-template-columns:270px minmax(0,1fr);grid-template-rows:100%}
aside{border-right:1px solid var(--line);background:var(--panel);overflow:auto;padding:18px 12px 24px}
aside h1{font:700 19px/1.2 'Fraunces',Georgia,serif;margin:0 6px 4px}
aside p{margin:0 6px 14px;color:var(--muted);font-size:13px}
aside h2{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:16px 6px 6px}
aside button{all:unset;box-sizing:border-box;display:flex;gap:10px;align-items:center;width:100%;padding:8px 10px;border-radius:10px;cursor:pointer}
aside button:hover{background:color-mix(in srgb,var(--ink) 6%,transparent)}
aside button[aria-current="true"]{background:var(--sel);color:var(--on-sel)}
aside button:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
aside .dot{width:10px;height:10px;border-radius:50%;flex:none}
aside .n{font-weight:600;display:block}
aside small{display:block;opacity:.7;font-size:12px}
main{display:grid;grid-template-rows:auto minmax(0,1fr);min-width:0}
.bar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--panel)}
.bar .title{font-weight:700;font-size:15px;margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar select{display:none;font:inherit;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:var(--panel);color:var(--ink);max-width:100%}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.seg button,.nav button{all:unset;cursor:pointer;padding:7px 12px;font-weight:600;font-size:13px}
.seg button[aria-pressed="true"]{background:var(--sel);color:var(--on-sel)}
.nav{display:inline-flex;gap:4px}
.nav button{border:1px solid var(--line);border-radius:10px;padding:7px 11px}
.seg button:focus-visible,.nav button:focus-visible{outline:2px solid var(--ink)}
.stage{background:var(--stage);overflow:auto;position:relative}
.frame{margin:18px auto;background:#fff;box-shadow:0 12px 40px -12px rgba(0,0,0,.35);transform-origin:top left}
.frame.phone{width:390px;height:780px;border-radius:28px;overflow:hidden;border:8px solid #111}
.frame iframe{border:0;display:block;width:100%;height:100%;background:#fff}
@media (max-width:820px){
  body{grid-template-columns:minmax(0,1fr)}
  aside{display:none}
  .bar select{display:block;flex:1 1 220px}
  .bar .title{display:none}
}
</style></head>
<body>
<aside aria-label="Alle Demos"><h1>Demo-Websites Rodgau</h1><p>Entwürfe – nur zur Ansicht, nicht veröffentlicht.</p><div id="list"></div></aside>
<main>
  <div class="bar">
    <select id="pick" aria-label="Demo auswählen"></select>
    <span class="title" id="title"></span>
    <span class="seg" role="group" aria-label="Ansicht"><button type="button" data-mode="phone">Handy</button><button type="button" data-mode="desktop">Desktop</button></span>
    <span class="nav"><button type="button" id="prev" aria-label="Vorherige Demo">←</button><button type="button" id="next" aria-label="Nächste Demo">→</button></span>
  </div>
  <div class="stage" id="stage"><div class="frame" id="frame"><iframe id="view" title="Demo-Vorschau"></iframe></div></div>
</main>
<noscript><p style="padding:20px">Bitte JavaScript aktivieren, um die Demos anzuzeigen.</p></noscript>
<script id="data" type="application/json">""" + data + """</script>
<script>
(function(){
  var D = JSON.parse(document.getElementById('data').textContent);
  document.getElementById('fonts').textContent = D.fonts;
  var demos = D.demos, cur = 0, mode = null;
  var GROUPS = {A:'A – Top-Kandidaten', B:'B – Gute Kandidaten', C:'C – Weitere'};
  var list = document.getElementById('list'), pick = document.getElementById('pick');
  ['A','B','C'].forEach(function(g){
    var h = document.createElement('h2'); h.textContent = GROUPS[g]; list.appendChild(h);
    var og = document.createElement('optgroup'); og.label = GROUPS[g]; pick.appendChild(og);
    demos.forEach(function(d, i){
      if (d.prio !== g) return;
      var b = document.createElement('button'); b.type = 'button'; b.dataset.i = i;
      b.innerHTML = '<span class="dot"></span><span><span class="n"></span><small></small></span>';
      b.querySelector('.dot').style.background = d.accent;
      b.querySelector('.n').textContent = d.name;
      b.querySelector('small').textContent = d.category + (d.district ? ' · ' + d.district : '');
      b.addEventListener('click', function(){ show(i); });
      list.appendChild(b);
      var o = document.createElement('option'); o.value = i; o.textContent = d.name; og.appendChild(o);
    });
  });
  pick.addEventListener('change', function(){ show(+pick.value); });
  var stage = document.getElementById('stage'), frame = document.getElementById('frame'), view = document.getElementById('view');
  function fit(){
    if (mode === 'desktop') {
      var W = 1280, avail = stage.clientWidth - 36, s = Math.min(1, avail / W);
      frame.style.width = W + 'px'; frame.style.height = Math.round((stage.clientHeight - 36) / s) + 'px';
      frame.style.transform = 'scale(' + s + ')'; frame.style.marginLeft = Math.max(18, (stage.clientWidth - W * s) / 2) + 'px';
      frame.style.marginBottom = (-(1 - s) * frame.offsetHeight + 18) + 'px';
    } else {
      frame.style.width = ''; frame.style.height = ''; frame.style.transform = ''; frame.style.marginLeft = ''; frame.style.marginBottom = '';
    }
  }
  function setMode(m){
    mode = m; frame.className = 'frame' + (m === 'phone' ? ' phone' : '');
    document.querySelectorAll('.seg button').forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.mode === m); });
    fit();
  }
  function show(i){
    cur = (i + demos.length) % demos.length; var d = demos[cur];
    view.srcdoc = d.html.replace('<!--FONTS-->', '<style>' + D.fonts + '</style>');
    document.getElementById('title').textContent = d.name;
    pick.value = cur;
    list.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-current', +b.dataset.i === cur); });
    var active = list.querySelector('button[aria-current="true"]'); if (active && active.scrollIntoView) active.scrollIntoView({block:'nearest'});
  }
  document.querySelectorAll('.seg button').forEach(function(b){ b.addEventListener('click', function(){ setMode(b.dataset.mode); }); });
  document.getElementById('prev').addEventListener('click', function(){ show(cur - 1); });
  document.getElementById('next').addEventListener('click', function(){ show(cur + 1); });
  document.addEventListener('keydown', function(e){ if (e.target.tagName === 'SELECT') return; if (e.key === 'ArrowRight') show(cur + 1); if (e.key === 'ArrowLeft') show(cur - 1); });
  window.addEventListener('resize', fit);
  setMode(stage.clientWidth >= 1000 ? 'desktop' : 'phone');
  show(demos.indexOf(demos.filter(function(d){ return d.prio === 'A'; })[0]));
})();
</script>
</body></html>
"""


def main():
    items = json.loads((ROOT / "data" / "betriebe.json").read_text(encoding="utf-8"))
    for b in items:
        out = ROOT / "sites" / b["slug"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page(b), encoding="utf-8")
    (ROOT / "index.html").write_text(overview(items), encoding="utf-8")
    (ROOT / "alle-demos.html").write_text(gallery(items), encoding="utf-8")
    print(f"{len(items)} Demo-Websites erstellt in {ROOT / 'sites'}")


if __name__ == "__main__":
    main()
