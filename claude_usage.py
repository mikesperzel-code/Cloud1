# Python 3, claude_usage.py - summiert Token-Nutzung und API-Kosten aus den lokalen Claude-Code-Transkripten
# Aufruf: python claude_usage.py            (alle Projekte)
#         python claude_usage.py "Ai Video"  (nur Projekte/Ordner, deren Pfad diesen Text enthält)
import json
import sys
from collections import defaultdict
from pathlib import Path

# USD pro 1 Mio. Tokens: input, output, cache_read, cache_write_5m, cache_write_1h
PRICES = {
    "claude-opus-5-5":   (4.0, 20.0, 0.20, 5.0, 8.0),
    "claude-opus-5":     (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-opus-4-8":   (5.0, 25.0, 0.50, 6.25, 10.0),
    "claude-sonnet-5-5": (2.0, 10.0, 0.10, 2.5, 4.0),
    "claude-sonnet-5":   (2.0, 10.0, 0.20, 2.5, 4.0),
    "claude-haiku-5-5":  (0.10, 0.50, 0.01, 0.125, 0.20),
}
USD_TO_EUR = 0.92  # Annahme, bei Bedarf anpassen


def price_for(model: str):
    for key in sorted(PRICES, key=len, reverse=True):
        if model.startswith(key):
            return PRICES[key]
    return None


def main() -> None:
    needle = sys.argv[1].lower() if len(sys.argv) > 1 else ""
    root = Path.home() / ".claude" / "projects"
    if not root.is_dir():
        sys.exit(f"Ordner nicht gefunden: {root}")

    # Pro API-Antwort (message.id) nur den letzten Eintrag zählen: eine Antwort wird
    # in mehrere Zeilen mit derselben usage aufgeteilt.
    messages = {}
    for path in root.rglob("*.jsonl"):
        project = path.relative_to(root).parts[0]
        try:
            lines = path.open(encoding="utf-8", errors="replace")
        except OSError:
            continue
        with lines:
            for line in lines:
                try:
                    ev = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if ev.get("type") != "assistant":
                    continue
                msg = ev.get("message") or {}
                usage = msg.get("usage")
                mid = msg.get("id")
                if not usage or not mid:
                    continue
                where = f"{project} {ev.get('cwd', '')}".lower()
                if needle and needle not in where:
                    continue
                messages[mid] = (project, msg.get("model", "?"), usage)

    totals = defaultdict(lambda: defaultdict(float))
    unknown_models = set()
    for project, model, u in messages.values():
        t = totals[project]
        cc = u.get("cache_creation") or {}
        w1h = cc.get("ephemeral_1h_input_tokens", 0) or 0
        w5m = cc.get("ephemeral_5m_input_tokens", 0) or 0
        if not cc:
            w5m = u.get("cache_creation_input_tokens", 0) or 0
        inp = u.get("input_tokens", 0) or 0
        out = u.get("output_tokens", 0) or 0
        cr = u.get("cache_read_input_tokens", 0) or 0
        t["calls"] += 1
        t["input"] += inp
        t["output"] += out
        t["cache_read"] += cr
        t["cache_write"] += w1h + w5m
        p = price_for(model)
        if p is None:
            unknown_models.add(model)
            continue
        t["usd"] += (inp * p[0] + out * p[1] + cr * p[2] + w5m * p[3] + w1h * p[4]) / 1e6

    if not totals:
        sys.exit("Keine passenden Einträge gefunden.")

    grand = defaultdict(float)
    print(f"{'Projekt':<55} {'Calls':>7} {'Tokens gesamt':>15} {'USD':>10}")
    for project, t in sorted(totals.items(), key=lambda kv: -kv[1]["usd"]):
        tok = t["input"] + t["output"] + t["cache_read"] + t["cache_write"]
        print(f"{project[:55]:<55} {int(t['calls']):>7} {int(tok):>15,} {t['usd']:>10.2f}")
        for k, v in t.items():
            grand[k] += v

    tok = grand["input"] + grand["output"] + grand["cache_read"] + grand["cache_write"]
    print("-" * 90)
    print(f"Input        {int(grand['input']):>15,}")
    print(f"Output       {int(grand['output']):>15,}")
    print(f"Cache-Reads  {int(grand['cache_read']):>15,}")
    print(f"Cache-Writes {int(grand['cache_write']):>15,}")
    print(f"Summe        {int(tok):>15,} Tokens")
    print(f"Kosten       ${grand['usd']:.2f}  =  ca. {grand['usd'] * USD_TO_EUR:.2f} EUR (Kurs {USD_TO_EUR})")
    if unknown_models:
        print("Ohne Preis (nicht in Kosten enthalten):", ", ".join(sorted(unknown_models)))


if __name__ == "__main__":
    main()
