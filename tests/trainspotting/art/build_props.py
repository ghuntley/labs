"""Blender: builds one pack of props, bakes ambient occlusion and writes assets/props/<pack>.bin.
blender -b --python build_props.py -- <pack>
A pack is packs/<pack>.py defining P = {name: fn(mesh)} and optionally CARS = {name: dict(...)} and HELD = {names}.
The pack 'base' rebuilds the inherited library in props.py."""
import os, sys, importlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'packs'))
from scene import *
import vehicles as VH

name_ = sys.argv[sys.argv.index('--') + 1]
mod = importlib.import_module('props' if name_ == 'base' else name_)
pk = Pack(props={}, cars={})
HELD = set(getattr(mod, 'HELD', ())) | {'wheel', 'book', 'ring', 'flowers'}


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


items = mod.P.items()
for name, fn in items:
    if isinstance(fn, tuple): fn = fn[0]
    m = Mesh(len(name) * 7 + ord(name[0])); fn(m); store(name.rstrip('_'), m)
for name, spec in getattr(mod, 'CARS', {}).items():
    body, wp = VH.car(**spec, wheels=False); store(name, body)
    pk.meta['cars'][name] = dict(w=[[round(c, 3) for c in p] for p in wp], r=spec.get('wr', .31), L=spec['L'], W=spec['W'])
for name, src in getattr(mod, 'RAW', {}).items(): store(name, src() if callable(src) else src)
pk.save(f'{GAME}/assets/props/{name_}.bin')
