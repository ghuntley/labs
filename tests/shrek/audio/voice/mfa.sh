#!/bin/sh
# Installs the Montreal Forced Aligner for mfa.py. Optional: it sharpens the phoneme boundaries of speech tracks.
set -e
H=${MFA_HOME:-/tmp/mfa}; mkdir -p "$H"; cd "$H"
[ -x bin/micromamba ] || curl -fsSL https://micro.mamba.pm/api/micromamba/linux-64/latest | tar -xj bin/micromamba
[ -x env/bin/mfa ] || MAMBA_ROOT_PREFIX="$H/root" bin/micromamba create -y -q -p "$H/env" -c conda-forge montreal-forced-aligner=3.4.5
[ -s english_us_arpa.zip ] || { curl -fsSL --retry 4 -o arpa.part https://github.com/MontrealCorpusTools/mfa-models/releases/download/acoustic-english_us_arpa-v3.0.0/english_us_arpa.zip; mv arpa.part english_us_arpa.zip; }
