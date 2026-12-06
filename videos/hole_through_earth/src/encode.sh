#!/bin/bash
set -e
cd "$(dirname "$0")"
OUT=/home/user/Cloud1/videos/hole_through_earth
mkdir -p $OUT
# loudness: two-pass loudnorm to -14 LUFS / -1.5 dBTP
J=$(ffmpeg -hide_banner -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
gi() { echo "$J" | python3 -c "import sys,json;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -hide_banner -y -i mix.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(gi input_i):measured_TP=$(gi input_tp):measured_LRA=$(gi input_lra):measured_thresh=$(gi input_thresh):offset=$(gi target_offset):linear=true,aresample=48000" -c:a pcm_s16le mix_norm.wav 2>/dev/null
ffmpeg -hide_banner -y -framerate 30 -i out/%04d.jpg -i mix_norm.wav -c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 256k -shortest -movflags +faststart $OUT/hole_through_earth.mp4 2>&1 | tail -1
ffmpeg -hide_banner -y -i $OUT/hole_through_earth.mp4 -vf scale=720:1280 -c:v libx264 -crf 24 -preset medium -c:a aac -b:a 128k -movflags +faststart $OUT/hole_through_earth_phone.mp4 2>&1 | tail -1
cp captions.en.srt $OUT/hole_through_earth.en.srt
ffmpeg -hide_banner -i $OUT/hole_through_earth.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I:|Peak:)"
