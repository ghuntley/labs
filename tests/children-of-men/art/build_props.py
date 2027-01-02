"""Blender: builds every prop, bakes ambient occlusion and writes assets/props.bin.
blender -b --python build_props.py"""
import os, sys, json, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *
import props as PR
import vehicles as VH

os.makedirs(f'{SRC}/props', exist_ok=True)
pk = Pack(props={}, cars={})
HELD = {'revolver', 'torch', 'club', 'flashlight', 'flowers', 'ring', 'book', 'baby', 'bundle', 'target', 'sunorb', 'wheel', 'rotor'}


def store(name, src, ao=True):
    if isinstance(src, Mesh) and ao: arrs, bvh, rel = prepare(src, limit=.04)
    else: arrs, bvh, rel = {k: weld(*a) for k, a in (src.arrays() if isinstance(src, Mesh) else src).items()}, None, {}
    if ao and bvh is None: bvh = bvh_of(arrs)
    allv = np.concatenate([a[0] for a in arrs.values()]); lo, hi = allv.min(0), allv.max(0)
    size = float(np.linalg.norm(hi - lo))
    bake = {}
    for k, (v, n, uv, c, t) in arrs.items():
        b = np.zeros((len(v), 4)); b[:, 0] = 1
        if bvh and k not in NOBAKE:
            b[:, 0] = .25 + .75 * bake_ao(bvh, v, n, 14, min(1.2, max(.08, size * .35)), None if name in HELD else 0., max(.003, size * .004))
        if k in rel: mark(b, rel[k])
        else: b[:, 3] = .5 + .5 * min(1, size * .01 / .12)
        bake[k] = b
    pk.meta['props'][name] = emit_groups(pk, arrs, bake, name + '.', rel)
    V_, T_, off = [], [], 0
    for k, (v, n, uv, c, t) in arrs.items():
        if k == 'leaf': continue
        V_.append(v); T_.append(t + off); off += len(v)
    np.savez(f'{SRC}/props/{name}.npz', v=np.concatenate(V_), t=np.concatenate(T_), lo=lo, hi=hi)


for name, (fn, kw) in PR.P.items():
    m = Mesh(len(name) * 7 + ord(name[0])); fn(m); store(name.rstrip('_'), m)

for name, spec in PR.CARS.items():
    body, wp = VH.car(**spec, wheels=False); store(name, body)
    full, _ = VH.car(**spec); a = full.arrays(); allv = np.concatenate([x[0] for x in a.values()])
    np.savez(f'{SRC}/props/{name}_s.npz', v=allv[:3], t=np.array([[0, 1, 2]]), lo=allv.min(0), hi=allv.max(0))
    pk.meta['cars'][name] = dict(w=[[round(c, 3) for c in p] for p in wp], r=spec.get('wr', .31), L=spec['L'], W=spec['W'])
m = Mesh(); VH.wheel(m, 1.0, .64, 14); store('wheel', m)
store('coach', VH.coach())
h, r = VH.helicopter(); store('heli', h); store('rotor', r, False)
store('barge', VH.boat()); store('dinghy', VH.boat(3.2, 1.4, '#7a6a58'))

# scanned models share one atlas, packed by build_atlas.py
atlas = json.load(open(f'{SRC}/scans/atlas.json'))
for name, (u0, v0, s, kind) in atlas.items():
    d = np.load(f'{SRC}/scans/{name}.npz'); uv = np.clip(d['uv'], 0, 1)
    uv = np.c_[u0 + uv[:, 0] * s, v0 + uv[:, 1] * s]
    store(name, {'scan': [d['v'], d['n'], uv, np.ones_like(d['v']), d['t']]})
pk.save(f'{GAME}/assets/props.bin')
