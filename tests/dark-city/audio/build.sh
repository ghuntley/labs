#!/bin/sh
# Rebuilds every audio asset.   sh tests/dark-city/audio/build.sh [setup|fetch|music|effects|encode|review] [cue ...]
# With no arguments it runs setup, fetch, music, effects and encode. Downloads and caches stay in $DC_WORK (/tmp/dc).
# Needs ffmpeg (with libmp3lame), fluidsynth, git, curl and python3.
set -e
cd "$(dirname "$0")"
W=${DC_WORK:-/tmp/dc}; export DC_WORK=$W OMP_NUM_THREADS=2
PY=$W/env/bin/python
mkdir -p "$W"

setup() {
  [ -x "$PY" ] || python3 -m venv "$W/env"
  "$PY" -m pip install -q numpy scipy soundfile numba pyloudnorm
}
music() {
  cues=${*:-$($PY -c "import music; print(' '.join(music.CUES))")}
  echo "$cues" | tr ' ' '\n' > "$W/cues.txt"
  awk 'NR%2==1' "$W/cues.txt" | xargs -r "$PY" music.py &
  awk 'NR%2==0' "$W/cues.txt" | xargs -r "$PY" music.py &
  wait
}
effects() { $PY sfx.py; $PY loops.py; }
encode() { $PY encode.py all; $PY credits.py; }
review() {
  "$PY" -m pip install -q onnxruntime sherpa-onnx 'tokenizers<0.23'
  if [ ! -d "$W/ced" ]; then
    curl -fsSL https://github.com/k2-fsa/sherpa-onnx/releases/download/audio-tagging-models/sherpa-onnx-ced-small-audio-tagging-2024-04-19.tar.bz2 | tar xj -C "$W"
    mv "$W/sherpa-onnx-ced-small-audio-tagging-2024-04-19" "$W/ced"
  fi
  mkdir -p "$W/clap-htsat-unfused"
  for f in tokenizer.json onnx/audio_model.onnx onnx/text_model_quantized.onnx; do
    [ -f "$W/clap-htsat-unfused/$(basename $f)" ] || curl -fsSL --retry 3 -o "$W/clap-htsat-unfused/$(basename $f)" "https://huggingface.co/Xenova/clap-htsat-unfused/resolve/main/$f"
  done
  $PY review.py "$@"
}

what=${1:-all}; [ $# -gt 0 ] && shift
case $what in
  all) setup; $PY fetch.py; music; effects; encode ;;
  setup) setup ;;
  fetch) $PY fetch.py ;;
  music) music "$@" ;;
  effects) effects ;;
  encode) encode ;;
  review) review "$@" ;;
  *) echo "unknown step $what"; exit 1 ;;
esac
