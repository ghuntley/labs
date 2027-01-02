"""Lists every packed model with its kit and bounds, so that layouts know what exists and how large it is.
  python3 manifest.py"""
import glob, json, os
from borrow import read
from pack import OUT, HERE

out = {}
for f in sorted(glob.glob(f'{OUT}/kit/*.bin')):
    k = os.path.basename(f)[:-4]; h, _ = read(f)
    for n, m in h['models'].items():
        assert n not in out, n
        out[n] = [k] + [round(x, 2) for x in (*m['lo'], *m['hi'])]
bodies = {}
for f in sorted(glob.glob(f'{OUT}/cast/*.bin')):
    h, _ = read(f); bodies[os.path.basename(f)[:-4]] = h['height']
open(os.path.join(HERE, '../../../games/the-dark-forest/js/manifest.js'), 'w').write(
    '// Written by tests/the-dark-forest/art/manifest.py: [kit, min x, y, z, max x, y, z] for each model, and the height of each body.\n'
    'import * as AREA from \'./areas/models.js\';\n'
    'export const BASE = {\n' + ''.join(f'  {n}: {json.dumps(v, separators=(",", ":"))},\n' for n, v in out.items()) + '};\n'
    f'const BASE_BODIES = {json.dumps(bodies, separators=(",", ":"))};\n'
    'export const MODELS = { ...BASE, ...AREA.MODELS };\nexport const BODIES = { ...BASE_BODIES, ...AREA.BODIES };\n')
print(len(out), 'models', len(bodies), 'bodies')
