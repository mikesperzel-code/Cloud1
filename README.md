# Cloud1

## zipbomb.py

Generator for benign decompression bombs, for testing that archive-handling
code (upload endpoints, scanners, extraction routines) enforces size limits on
untrusted input. The payload is zero bytes, so extraction just writes zeros —
there is nothing malicious in the output; you control the magnitude with flags.

```bash
# Estimate the ratio without writing anything
python3 zipbomb.py --size 10G --dry-run

# Single 1 GiB file from a ~1 MB archive
python3 zipbomb.py -o bomb.zip --size 1G

# 50 entries of 100 MiB each
python3 zipbomb.py -o bomb.zip --size 100M --count 50
```

**Handle in a controlled environment.** Don't feed the output to a service you
don't own, and don't fully extract it to disk unless you mean to — that's the
whole point of having guards to test.
