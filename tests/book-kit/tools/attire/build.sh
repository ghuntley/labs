#!/bin/sh
# Regenerates the whole attire library into ${ATTIRE_OUT:-/tmp/kit/lib/attire}.
#   sh tools/attire/build.sh [jobs]
#   sh tools/attire/build.sh sample      the small set committed in assets/attire for tests
set -e
D=$(cd "$(dirname "$0")/../.." && pwd)
K=${KIT_HOME:-/tmp/kit}
export PATH=$K/venv/bin:$PATH PYTHONPATH=$D/py
O=${ATTIRE_OUT:-$K/lib/attire}
J=${1:-3}
cd "$D"
node tools/attire/catalog.mjs --sync
if [ "$J" = sample ]; then
  S=$D/assets/attire; rm -rf "$S/items" "$S/shared" "$S/index.bin"
  python -m attire.build monk tshirt cord_belt --body base_m --q crowd --res 256 --out "$S" --jobs 3
  python - "$O/shared" "$S" <<'PY'
import sys, os, kitpack
from PIL import Image
src, dst = sys.argv[1:]
os.makedirs(dst + '/shared/weave', exist_ok=True)
Image.open(src + '/marks.webp').resize((256, 256)).save(dst + '/shared/marks.webp', quality=70)
w = ['jersey', 'wool', 'linen']
for n in w: Image.open(f'{src}/weave/{n}.webp').resize((128, 128)).save(f'{dst}/shared/weave/{n}.webp', quality=70)
m = kitpack.load(dst + '/index.bin')[0]; m.update(weaves=w, tiles='shared/weave/')
kitpack.Pack(**m).save(dst + '/index.bin')
PY
  exit 0
fi
[ -f "$O/shared/weave.webp" ] || python -m attire.weave "$O/shared"
# the first cut of each id is the default one
python -m attire.build casual_jacket monk --body base_m --jobs "$J"
python -m attire.build casual_jacket monk --body base_f --q support --jobs "$J"
python -m attire.build casual_jacket --body base_t --q support
python -m attire.build solo --body base_m --jobs "$J"
