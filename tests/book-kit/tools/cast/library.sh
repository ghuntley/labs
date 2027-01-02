#!/bin/sh
# Rebuilds and publishes parts of the shared library.
#   sh tools/cast/library.sh [skinkit] [identities] [base-bodies] [heroes] [fixture]     (default: base-bodies)
set -e
K=$(cd "$(dirname "$0")/../.." && pwd); H=${KIT_HOME:-/tmp/kit}; PY=${PYTHON:-$H/venv/bin/python}
export PYTHONPATH=$K/py${PYTHONPATH:+:$PYTHONPATH}
L=$H/lib/cast; S=${CAST_SRC:-$H/src/cast}
[ $# -gt 0 ] || set -- base-bodies
$PY "$K/tools/cast/sources.py"
LIC='Apache-2.0 (derived from Google GNM v4) and CC0 (MakeHuman targets, CharMorph Vitruvian skin)'

figures() { # <work dir> <runtime folder> <kind>
  $PY - "$1" "$2" "$3" "$LIC" > "$1.items.json" <<'PYEOF'
import sys, os, json, kitpack
w, d, kind, lic = sys.argv[1:]; man = kitpack.load(f'{w}/{d}/cast.bin')[0]['figures']; out = []
for i, e in man.items():
    files = [f'{d}/{f}' for f in [e['file'], *e.get('files', [])]] + [f'bodies/{i}{s}' for s in ('.body.bin', '.glb', '_apose.obj')]
    files = [f for f in files if os.path.exists(f'{w}/{f}')]
    out.append(dict(id=i, kind=kind, **({'licence': 'Generated portrait of an invented adult; ' + lic} if kind == 'hero' else {}), sex=e['sex'], age=e['age'], minor=e['minor'], height=e['height'], tier=e['tier'], tris=e['tris'],
                    manifest=f'{d}/cast.bin', files=files, bytes=sum(os.path.getsize(f'{w}/{f}') for f in files), **({} if kind == 'hero' else {'licence': lic})))
print(json.dumps(out))
PYEOF
}

for what in "$@"; do
  W=$H/work/cast/lib-$what; rm -rf "$W"; mkdir -p "$W"
  case $what in
  skinkit)
    [ -f "$L/skinkit/kit.json" ] || $PY "$K/tools/cast/skinkit.py"
    cp -r "$L/skinkit" "$W/"
    echo '[{"id":"skinkit","kind":"source maps","about":"Skin and eye maps for the builder","files":["skinkit/"],"licence":"CC0 (CharMorph Vitruvian)"}]' > "$W.items.json"
    $PY "$K/tools/cast/publish.py" skinkit "$W" "$W.items.json" --optional --about 'Source maps the builder fetches by itself' ;;
  identities)
    cp -r "$L/identities" "$W/"; mkdir -p "$W/portraits"
    $PY - "$K/py/cast/recipes/identities.json" "$S" "$W" > "$W.items.json" <<'PYEOF'
import sys, os, json, shutil, glob
t, s, w = sys.argv[1:]; out = []
for i, m in json.load(open(t)).items():
    for f in glob.glob(f"{s}/refs/{m['image']}.*") + glob.glob(f"{s}/fits/{m['image']}.npz"): shutil.copy(f, f'{w}/portraits/')
    out.append(dict(id='identity:' + i, kind='identity', identity=i, sex=m['sex'], age=m['age'], ancestry=m['ancestry'], tone=m['tone'],
                    files=[f'identities/{i}.json', f'identities/{i}.webp'], licence='Generated portrait of an invented adult; shape derived from Google GNM v4 (Apache-2.0)'))
print(json.dumps(out))
PYEOF
    $PY "$K/tools/cast/publish.py" identities "$W" "$W.items.json" --optional --about 'Portrait identities for face.identity, with their source portraits' ;;
  base-bodies)
    $PY "$K/py/cast/build.py" "$K/py/cast/recipes/base.json" --out "$W/cast" --bodies "$W/bodies" --jobs 3
    figures "$W" cast 'base body'
    $PY "$K/tools/cast/publish.py" base-bodies "$W" "$W.items.json" --about 'Base bodies: fitting meshes, glTF, OBJ and runtime figures' ;;
  heroes)
    $PY "$K/py/cast/build.py" "$K/py/cast/recipes/heroes.json" --out "$W/heroes" --jobs 3
    figures "$W" heroes 'hero'
    $PY "$K/tools/cast/publish.py" heroes "$W" "$W.items.json" --about 'Finished hero figures' ;;
  fixture)
    if [ -d "$K/assets/cast" ]; then find "$K/assets/cast" -mindepth 1 -maxdepth 1 ! -name crowd -exec rm -rf {} +; fi
    $PY "$K/py/cast/build.py" "$K/py/cast/recipes/fixture.json" --out "$K/assets/cast" ;;
  *) echo "unknown part $what" >&2; exit 1 ;;
  esac
done
