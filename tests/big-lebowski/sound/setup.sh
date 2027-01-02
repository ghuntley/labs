#!/bin/bash
# Installs what music.py and compose.py need in $SOUND_WORK (default /tmp/mus). Run both with $SOUND_WORK/env/bin/python.
W=${SOUND_WORK:-/tmp/mus}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$W/acpp" "$W/bin" "$W/gen"; cd "$W" || exit 1
export PATH=$W/bin:$HOME/.local/bin:$PATH
[ -x acpp/audiocpp_cli ] || { curl -fsSL --retry 5 -o a.tgz https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz && tar xzf a.tgz -C acpp && rm a.tgz || exit 1; }
if [ ! -f env/ok ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$W/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$W/env uv pip install -q numpy scipy soundfile pyloudnorm && touch env/ok || exit 1
fi
# the composer: FluidSynth and the MuseScore General soundfont (MIT)
need=""; command -v fluidsynth >/dev/null || need="fluidsynth"
ldconfig -p | grep -q librubberband || need="$need librubberband2"   # for fitting takes to an exact tempo
[ -z "$need" ] || sudo apt-get install -y -q $need >/dev/null 2>&1 || { sudo apt-get update -q && sudo apt-get install -y -q $need; } >/dev/null || exit 1
mkdir -p sf
[ -s sf/MuseScore_General.sf2 ] || { curl -fsSL --retry 5 -o sf/part https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf2 && mv sf/part sf/MuseScore_General.sf2 || exit 1; }
env/bin/python "$K/music.py" setup && echo "music studio ready"
