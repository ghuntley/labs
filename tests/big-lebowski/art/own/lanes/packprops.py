"""Builds a prop pack like build_props.py, with welding, UVs and occlusion scaled to each prop so that
small hand props keep their detail.
blender -b --python tests/big-lebowski/art/own/lanes/packprops.py -- look"""
import os, sys, importlib.util
import numpy as np
ART = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
sys.path.insert(0, ART); sys.path.insert(0, os.path.join(ART, 'props'))
import scene, relief, extkit, kit
from scene import Mesh, Pack, prepare, bake_ao, mark, emit_groups, NOBAKE, GAME


def weld(v, n, uv, c, t, extra=None):
    size = float(np.linalg.norm(v.max(0) - v.min(0))) if len(v) else 1
    q = max(500, 4000 / max(size, .05))
    key = np.c_[v * q, n * 30, uv * 4096, c * 100]
    if extra is not None: key = np.c_[key, extra[0] * 100, extra[1] * 1000]
    _, first, inv = np.unique(np.round(key).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel(); t = inv[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    out = [a[first] for a in (v, n, uv, c)] + [t]
    return out if extra is None else (out, (extra[0][first], extra[1][first]))


scene.weld = weld


def emit(pk, arrs, bake, prefix, rel):
    e = emit_groups(pk, arrs, bake, prefix, rel)
    for g in e['g']:  # finer UVs for atlas work
        if g['m'] in kit.FLAT:
            k = g['k'] + 'u'; _, off, cnt = pk.views[k]; i = list(pk.views).index(k)
            pk.blobs[i] = np.round(np.clip(arrs[g['m']][2], 0, 1) * 65535).astype('<u2').tobytes() + pk.blobs[i][cnt * 2:]
            g['us'] = 65535.
    return e


owner = sys.argv[sys.argv.index('--') + 1]
spec = importlib.util.spec_from_file_location('props_' + owner, os.path.join(ART, 'props', owner + '.py'))
mod = importlib.util.module_from_spec(spec)
try: spec.loader.exec_module(mod)
except Exception:
    import traceback; traceback.print_exc(); sys.exit(1)
pk = Pack(props={}, cars={})


def store(name, src, ao=True, held=False, soft=1.):
    arrs, bvh, rel = prepare(src, limit=.04)
    allv = np.concatenate([a[0] for a in arrs.values()]); lo, hi = allv.min(0), allv.max(0)
    size = float(np.linalg.norm(hi - lo)); bake = {}
    sc = max(1., 2. / size)  # bake_ao shares samples on a 1 cm grid, so small props are enlarged while baking
    if bvh and sc > 1: bvh = scene.bvh_of({m: [a[0] * sc, *a[1:]] for m, a in arrs.items()})
    for k, (v, n, uv, c, t) in arrs.items():
        b = np.zeros((len(v), 4)); b[:, 0] = 1
        if ao and bvh and k not in NOBAKE and len(v):
            d = min(1.2, max(.05, size * .35)) * sc
            a = bake_ao(bvh, v * sc, n, 14, d, None if held else 0., max(.0008, size * .003) * sc)
            b[:, 0] = 1 - .7 * soft * (1 - a)
        if k in rel: mark(b, rel[k])
        else: b[:, 3] = .5 + .5 * min(1, size * .01 / .12)
        bake[k] = b
    pk.meta['props'][name] = emit(pk, arrs, bake, name + '.', rel)


for name, (fn, kw) in getattr(mod, 'PROPS', {}).items():
    m = Mesh(len(name) * 7 + ord(name[-1])); r = fn(m)
    store(name, r if r is not None else m, kw.get('ao', True), kw.get('held', False))
for name, (body, c) in getattr(mod, 'CARS', {}).items():
    store(name, body, soft=.85); pk.meta['cars'][name] = c
pk.save(f'{GAME}/assets/props/{owner}.bin')
extkit.note(owner, props=sorted(pk.meta['props']), cars=sorted(pk.meta['cars']), seats={k: c['seats'] for k, c in pk.meta['cars'].items() if 'seats' in c},
            dash={k: c['dash'] for k, c in pk.meta['cars'].items() if 'dash' in c})
