#!/bin/bash
cd "$(dirname "$0")"
for s in s1 s2 s3 s4 s5 s6 s7 s8a s8b; do
  echo "== $s $(date +%T)"
  SAMPLES=10 ../venv/bin/python shots.py $s 2>&1 | grep -iE "error|traceback" | head
done
echo "ALL DONE $(date +%T)"
