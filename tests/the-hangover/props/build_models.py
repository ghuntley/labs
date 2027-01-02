"""Builds the shared models into assets/props/models.glb and records their bounds in js/props/modeldata.js.
blender -b --python build_models.py -- [names]"""
import os, sys, json, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bits import *
import models

only = args(); out = []; data = {}
for name, (fn, meta) in models.MODELS.items():
    if only and name not in only: continue
    m = Model(name, .9)
    m.part()
    try: fn(m)
    except Exception: traceback.print_exc(); print('FAILED', name); continue
    lo, hi = bounds(m); ext = float((hi - lo).max())
    bake_ao(m, meta.get('ao', .3), 12, floor=0., strength=.85, least=.3)
    data[name] = [round(float(v), 3) for v in (*lo, *hi)]
    print(f'{name:16s} {m.tris():6d} tris  {np.round(hi - lo, 2)}  min {np.round(lo, 2)}', flush=True); out.append(m)
if only: save(out, os.path.join(HERE, '_t.glb'), 1 / 8000)
else:
    save(out, 'models.glb', 1 / 8000)
    with open(os.path.join(GAME, 'js/props/modeldata.js'), 'w') as f:
        f.write('// Written by tests/the-hangover/props/build_models.py. id: [min x y z, max x y z]\nexport const MODEL_DATA = {\n')
        f.write(''.join(f'  {k}: {json.dumps(v)},\n' for k, v in data.items()) + '};\n')
