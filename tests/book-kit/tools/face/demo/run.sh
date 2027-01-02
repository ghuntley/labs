#!/bin/sh
# Rebuilds the review set: 20 aligned lines, a sheet of every expression and a four-line reel.
#   sh tests/book-kit/tools/face/demo/run.sh [OUTDIR] [noreel]
set -e
K=$(cd "$(dirname "$0")/../../.." && pwd); L=${KIT_LIB:-/tmp/kit/lib}/face; O=${1:-/tmp/kit/work/face-demo}; PY=${FACE_HOME:-/tmp/kit/face}/venv/bin/python
mkdir -p "$O" "$L"; cd "$K"
[ -f "$L/m.bin" ] || sh tools/face/devhead.sh m
node tools/face/demo/pick.mjs > "$O/lines.json"
sh tools/face/build.sh "$O/lines.json" --out "$L/demo.bin" --report "$O/report.json" --dump "$O/dump.json"
rm -rf "$O/moods"; node tools/face/capture.mjs stills "$O/moods" all --size 400x400 --query 'set=all&view=tight'
"$PY" tools/face/sheet.py "$O/moods.jpg" "$O/moods" --cols 7 --w 280
node tools/face/trace.mjs "$L/demo.bin" --stats
[ "$2" = noreel ] && exit 0
rm -rf "$L/reel"; S=$("$PY" tools/face/reel.py "$O/lines.json" "$O/dump.json" "$L/reel" b2bf1e02ab,0b43cdedcf,c28a860754,7d8c4e686e)
node tools/face/capture.mjs video "$L/reel/frames" --seconds "$S" --fps 30 --jobs 3 --size 960x720 --query 'pack=/lib/face/demo.bin&reel=/lib/face/reel/reel.json&view=reel'
"$PY" tools/face/reel.py --mux "$L/reel" "$O/reel.mp4" --captions
