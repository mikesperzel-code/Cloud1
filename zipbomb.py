#!/usr/bin/env python3
"""
zipbomb.py — generate benign zip "bombs" for testing decompression safeguards.

A decompression bomb is a small archive that expands to a far larger size. It's
used to verify that YOUR OWN code enforces limits when handling untrusted
archives (upload handlers, AV scanners, extraction routines) instead of
expanding input unboundedly.

The payload is a run of zero bytes, which DEFLATE compresses to almost nothing.
Nothing malicious is produced: extracting it just writes zeros. You control the
magnitude via flags, so you never accidentally create something larger than you
meant to.

Examples:
    # Single 1 GiB file from a ~1 MB archive (good default for testing)
    python3 zipbomb.py -o bomb.zip --size 1G

    # Many entries, 100 MiB each, for testing per-archive totals
    python3 zipbomb.py -o bomb.zip --size 100M --count 50

    # Just print the compression ratio without writing anything
    python3 zipbomb.py --size 10G --dry-run
"""

from __future__ import annotations

import argparse
import sys
import zipfile
import zlib


UNITS = {"K": 1024, "M": 1024**2, "G": 1024**3, "T": 1024**4}


def parse_size(text: str) -> int:
    text = text.strip().upper().rstrip("B")
    if not text:
        raise argparse.ArgumentTypeError("empty size")
    if text[-1] in UNITS:
        return int(float(text[:-1]) * UNITS[text[-1]])
    return int(text)


def human(n: int) -> str:
    for unit in ("B", "KiB", "MiB", "GiB", "TiB", "PiB"):
        if n < 1024 or unit == "PiB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{n} B"
        n /= 1024


def write_entry(zf: zipfile.ZipFile, name: str, size: int, chunk: int) -> None:
    """Stream `size` zero bytes into one archive entry without buffering it all."""
    zi = zipfile.ZipInfo(name)
    zi.compress_type = zipfile.ZIP_DEFLATED
    with zf.open(zi, mode="w") as dst:
        zeros = bytes(chunk)
        remaining = size
        while remaining > 0:
            n = min(chunk, remaining)
            dst.write(zeros if n == chunk else bytes(n))
            remaining -= n


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("-o", "--output", help="output .zip path")
    p.add_argument("--size", type=parse_size, default="1G",
                   help="uncompressed size PER entry (e.g. 500M, 1G, 10G). Default 1G.")
    p.add_argument("--count", type=int, default=1,
                   help="number of entries in the archive. Default 1.")
    p.add_argument("--chunk", type=parse_size, default="16M",
                   help="streaming chunk size held in memory. Default 16M.")
    p.add_argument("--level", type=int, default=1, choices=range(0, 10), metavar="0-9",
                   help="DEFLATE level. For all-zero payload, 1 is ~as small as 9 but "
                        "far faster. Default 1.")
    p.add_argument("--dry-run", action="store_true",
                   help="report the expected ratio without writing a file")
    args = p.parse_args(argv)

    per_entry = args.size if isinstance(args.size, int) else parse_size(args.size)
    chunk = args.chunk if isinstance(args.chunk, int) else parse_size(args.chunk)
    total_uncompressed = per_entry * args.count

    if args.dry_run:
        # A megabyte of zeros deflates to ~1 KB; estimate from that ratio.
        est_compressed = zlib.compress(bytes(1024 * 1024), 9)
        ratio = (1024 * 1024) / len(est_compressed)
        print(f"entries:            {args.count}")
        print(f"per entry:          {human(per_entry)}")
        print(f"total uncompressed: {human(total_uncompressed)}")
        print(f"approx ratio:       ~{ratio:,.0f}:1 (zeros via DEFLATE)")
        print(f"approx archive:     ~{human(int(total_uncompressed / ratio))}")
        return 0

    if not args.output:
        p.error("-o/--output is required unless --dry-run is given")

    with zipfile.ZipFile(args.output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=args.level,
                         allowZip64=True) as zf:
        for i in range(args.count):
            name = f"zeros-{i:04d}.bin" if args.count > 1 else "zeros.bin"
            write_entry(zf, name, per_entry, chunk)

    import os
    on_disk = os.path.getsize(args.output)
    print(f"wrote {args.output}")
    print(f"  entries:            {args.count}")
    print(f"  total uncompressed: {human(total_uncompressed)}")
    print(f"  archive on disk:    {human(on_disk)}")
    print(f"  ratio:              {total_uncompressed / on_disk:,.0f}:1")
    print("  (extracting writes only zero bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
