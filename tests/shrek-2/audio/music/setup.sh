#!/bin/bash
# Fetches the instrument libraries the score is played on, into $MUS (default /tmp/mus).
# Needs git, curl, ffmpeg and libfluidsynth (apt install libfluidsynth3). Python packages come from ../voice/kit/studio.sh --install.
set -e
M=${MUS:-/tmp/mus}; mkdir -p "$M"; cd "$M"
# VS Chamber Orchestra 2 Community Edition (CC0), SFZ branch
[ -d vsco ] || git clone --depth 1 -b SFZ https://github.com/sgossner/VSCO-2-CE vsco
# MuseScore General (MIT)
for f in MuseScore_General.sf2 MuseScore_General_License.md; do
  [ -s $f ] || { curl -fL --retry 4 -o $f.part "https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/$f" && mv $f.part $f; }
done
