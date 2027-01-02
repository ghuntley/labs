#!/bin/sh
# Rebuilds the base bodies and publishes them to the shared library.
set -e
K=$(cd "$(dirname "$0")/../.." && pwd); H=${KIT_HOME:-/tmp/kit}; PY=${PYTHON:-$H/venv/bin/python}
W=$H/work/cast/base-bodies; rm -rf "$W"; mkdir -p "$W"
$PY "$K/tools/cast/sources.py"
$PY "$K/py/cast/build.py" "$K/py/cast/recipes/base.json" --out "$W/cast" --bodies "$W/bodies" --jobs 4
PYTHONPATH=$K/py $PY - "$W" > "$W.items.json" <<'PYEOF'
import sys, os, json, kitpack
w = sys.argv[1]; man = kitpack.load(f'{w}/cast/cast.bin')[0]['figures']; out = []
for i, e in man.items():
    files = [f'cast/{e["file"]}'] + [f'bodies/{i}{s}' for s in ('.body.bin', '.glb', '_apose.obj')]
    out.append(dict(id=i, kind='base body', sex=e['sex'], age=e['age'], minor=e['minor'], height=e['height'], tris=e['tris'], files=files,
                    bytes=sum(os.path.getsize(f'{w}/{f}') for f in files), licence='Apache-2.0 (derived from Google GNM v4) and CC0 (MakeHuman targets)'))
print(json.dumps(out))
PYEOF
$PY "$K/tools/cast/publish.py" base-bodies "$W" "$W.items.json" --about 'Base bodies: fitting meshes, glTF, OBJ and runtime figures'
# Test fixtures: python py/cast/build.py py/cast/recipes/fixture.json --out assets/cast
