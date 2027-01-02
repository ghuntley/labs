"""Builds every hand item into assets/props/items.glb and records bounds and grips in js/props/itemdata.js.
blender -b --python build_items.py -- [names]"""
import os, sys, json, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bits import *
import items

only = args(); models = []; data = {}
for name, (fn, meta) in items.ITEMS.items():
    if only and name not in only: continue
    m = Model(name, .8, **meta)
    try: fn(m.part())
    except Exception: traceback.print_exc(); print('FAILED', name); continue
    lo, hi = bounds(m); ext = float((hi - lo).max())
    bake_ao(m, ext * .25, 10, strength=.8, least=.35)
    data[name] = [meta['grip'], meta['r']] + [round(float(v), 4) for v in (*lo, *hi)]
    print(f'{name:14s} {m.tris():6d} tris  {np.round(hi - lo, 3)}', flush=True); models.append(m)
if only: save(models, os.path.join(HERE, '_t.glb'), 1 / 20000)
else:
    save(models, 'items.glb', 1 / 20000)
    with open(os.path.join(GAME, 'js/props/itemdata.js'), 'w') as f:
        f.write('// Written by tests/the-hangover/props/build_items.py. id: [grip, grip radius, min x y z, max x y z]\nexport const ITEM_DATA = {\n')
        f.write(''.join(f'  {k}: {json.dumps(v)},\n' for k, v in data.items()) + '};\n')
