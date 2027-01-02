"""Blender: builds the close-up models that stand in for shared props on the high tiers. Writes assets/props/fine.bin.
blender -b --python lead/build_fine.py
A car keeps the name of the one it replaces. Its entry carries `wheel` (the wheel model) and `driver` (x, y, z, scale)."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import scene
from scene import *
import cars, coachwork as CW, fleet
from sheet import CAR, SWATCH

scene.NOBAKE |= {'carglass'}

def gather(m):
    """Folds every plain finish into the one atlas, so that a car is drawn in a few calls."""
    out = m.g.setdefault('l_car', [])
    for k in list(m.g):
        sw = {'window': 'lens', 'carpaint': 'plastic'}.get(k, k)
        if sw not in SWATCH: continue
        u0, v0, u1, v1 = CAR.rect(sw, .2, .2, .8, .8)
        for v, n, uv, c, t in m.g.pop(k):
            q = (uv * 3) % 2; q = 1 - abs(q - 1)
            if k == 'chrome': c = np.minimum(c * 1.3, 1)
            out.append((v, n, np.c_[u0 + (u1 - u0) * q[:, 0], v0 + (v1 - v0) * q[:, 1]], c, t))
    return m

pk = Pack(props={}, cars={})


def store(name, src, ground=0.):
    arrs = {k: weld(*a) for k, a in src.arrays().items()}
    bvh = bvh_of(arrs)
    allv = np.concatenate([a[0] for a in arrs.values()]); size = float(np.linalg.norm(allv.max(0) - allv.min(0)))
    bake = {}
    for k, (v, n, uv, c, t) in arrs.items():
        b = np.zeros((len(v), 4)); b[:, 0] = 1; b[:, 3] = .5
        if k not in scene.NOBAKE: b[:, 0] = .3 + .7 * bake_ao(bvh, v, n, 16, min(1.0, max(.08, size * .3)), ground, max(.003, size * .003))
        bake[k] = b
    pk.meta['props'][name] = emit_groups(pk, arrs, bake, name + '.')


only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for name, (kind, wheel, spec) in fleet.FLEET.items():
    if only and name not in only: continue
    if kind == 'like':  # the same coachwork in another colour
        base, paint = spec; d = dict(pk.meta['cars'][base]); src = col(fleet.FLEET[base][2].get('paint', paint))
        d.update(like=base, tint=[round(float(c), 4) for c in col(paint) / src]); pk.meta['cars'][name] = d; continue
    body, wp = getattr(cars, kind)(**spec)
    # lacquer carries metres along and up the body
    body.g['lacquer'] = [(v, n, np.c_[v[:, 2] + v[:, 0] * .6 + 8, np.maximum(v[:, 1], 0)], c, t) for v, n, uv, c, t in body.g.pop('carpaint')]
    store(name, gather(body))
    d = dict(w=[[round(c, 3) for c in p] for p in wp], r=spec.get('wr', .31), L=spec['L'], W=spec['W'], wheel='wheel_' + wheel)
    if hasattr(body, 'driver'): d['driver'] = [round(float(c), 3) for c in body.driver]
    pk.meta['cars'][name] = d
    print(name, flush=True)
for st in sorted({w for _, w, _ in fleet.FLEET.values()}):
    m = Mesh(); CW.wheel(m, st); store('wheel_' + st, gather(m), None)
for i, (coat, skin_, hair) in enumerate((('#2a2c30', '#9a7662', '#2a201a'), ('#4a3a2c', '#a88470', '#8a8478'), ('#3a4034', '#6a4a38', '#141210'))):
    m = Mesh(); CW.person(m, 0, 0, 0, coat, skin_, hair); store(f'driver{i}', gather(m), None)
for name, fn in getattr(fleet, 'PROPS', {}).items():
    m = Mesh(); fn(m); store(name, m, None if name in getattr(fleet, 'HELD', ()) else 0.)
pk.save(f'{GAME}/assets/props/fine.bin')
