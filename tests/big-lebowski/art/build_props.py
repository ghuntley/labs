"""Blender: builds one owner's props from props/<owner>.py into assets/props/<owner>.bin.
blender -b --python build_props.py -- <owner>"""
import os, sys, importlib.util
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'props'))
from scene import *
import extkit

owner = sys.argv[sys.argv.index('--') + 1]
spec = importlib.util.spec_from_file_location('props_' + owner, os.path.join(HERE, 'props', owner + '.py'))
mod = importlib.util.module_from_spec(spec)
try: spec.loader.exec_module(mod)
except Exception:
    import traceback; traceback.print_exc(); sys.exit(1)
pk = Pack(props={}, cars={})


def store(name, src, ao=True, held=False):
    if isinstance(src, Mesh) and ao: arrs, bvh, rel = prepare(src, limit=.04)
    else: arrs, bvh, rel = {k: weld(*a) for k, a in (src.arrays() if isinstance(src, Mesh) else src).items()}, None, {}
    if ao and bvh is None and BVHTree: bvh = bvh_of(arrs)
    allv = np.concatenate([a[0] for a in arrs.values()]); lo, hi = allv.min(0), allv.max(0)
    size = float(np.linalg.norm(hi - lo)); bake = {}
    for k, (v, n, uv, c, t) in arrs.items():
        b = np.zeros((len(v), 4)); b[:, 0] = 1
        if ao and bvh and k not in NOBAKE:
            b[:, 0] = .25 + .75 * bake_ao(bvh, v, n, 14, min(1.2, max(.08, size * .35)), None if held else 0., max(.003, size * .004))
        if k in rel: mark(b, rel[k])
        else: b[:, 3] = .5 + .5 * min(1, size * .01 / .12)
        bake[k] = b
    pk.meta['props'][name] = emit_groups(pk, arrs, bake, name + '.', rel)


for name, (fn, kw) in getattr(mod, 'PROPS', {}).items():
    m = Mesh(len(name) * 7 + ord(name[-1])); r = fn(m)
    store(name, r if r is not None else m, kw.get('ao', True), kw.get('held', False))
for name, (body, c) in getattr(mod, 'CARS', {}).items():
    store(name, body); pk.meta['cars'][name] = c
pk.save(f'{GAME}/assets/props/{owner}.bin')
extkit.note(owner, props=sorted(pk.meta['props']), cars=sorted(pk.meta['cars']), seats={k: c['seats'] for k, c in pk.meta['cars'].items() if 'seats' in c})
