#!/bin/sh
# Regenerates the whole attire library into ${ATTIRE_OUT:-/tmp/kit/lib/attire}.
#   sh tools/attire/build.sh [jobs]
set -e
D=$(cd "$(dirname "$0")/../.." && pwd)
K=${KIT_HOME:-/tmp/kit}
export PATH=$K/venv/bin:$PATH PYTHONPATH=$D/py
O=${ATTIRE_OUT:-$K/lib/attire}
J=${1:-3}
cd "$D"
node tools/attire/catalog.mjs --sync
[ -f "$O/shared/weave.webp" ] || python -m attire.weave "$O/shared"
# the first cut of each id is the default one
python -m attire.build casual_jacket monk --body base_m --jobs "$J"
python -m attire.build casual_jacket monk --body base_f --q support --jobs "$J"
python -m attire.build casual_jacket --body base_t --q support
python -m attire.build solo --body base_m --jobs "$J"
