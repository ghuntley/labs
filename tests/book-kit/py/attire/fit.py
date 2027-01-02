"""Bridge to the runtime fitter (runtime/attire/fit.js), so builds and games agree on how a body is measured."""
import os, subprocess, tempfile
import numpy as np
from .geo import KIT, cached
from .rig import top4, NB
import kitpack


def _run(F, meta=None, arrays=None):
    pk = kitpack.Pack(**(meta or {}))
    j, w = top4(F.Wc)
    pk.add('pos', np.asarray(F.VT, np.float32)); pk.add('index', F.T.ravel().astype(np.uint32)); pk.add('j', j); pk.add('w', w)
    pk.add('joints', F.joints[:NB].astype(np.float32).ravel())
    for k, v in (arrays or {}).items(): pk.add(k, v)
    with tempfile.TemporaryDirectory() as d:
        pk.save(d + '/i', 1)
        subprocess.run(['node', os.path.join(KIT, 'tools/attire/fit.mjs'), d + '/i', d + '/o'], check=True)
        m, a = kitpack.load(d + '/o')
    return m, {k: v.copy() for k, v in a.items()}


def cage(F):
    """(meta, bytes) of this body's cage."""
    def make():
        m, a = _run(F); return m['cage'], a['cage']
    src = os.path.getmtime(os.path.join(KIT, 'runtime/attire/fit.js'))
    return F.memo('cage', lambda: cached(f'cage_{F.key}_{int(src)}', make))


def attach(F, w):
    m, b = cage(F); w.meta['cage'] = m; w.raw('cage', b, 'u1')


def cover(F, masks):
    """Coverage bits for each per-vertex mask."""
    if not masks: return np.zeros(0, np.uint8)
    return _run(F, dict(covers=len(masks)), {f'cover{i}': np.asarray(m, np.uint8) for i, m in enumerate(masks)})[1]['cover']


def fit(F, assets, pad=0.0):
    """Positions of shared assets refitted to F, in bind space."""
    m, a = _run(F, dict(op='fit', assets=[os.path.abspath(p) for p in assets], pad=pad))
    return [a.get(f'pos{i}') for i in range(len(assets))]


def covered(F, assets, skip=()):
    """Vertices of F hidden by shared assets."""
    if not assets: return np.zeros(len(F.V), bool)
    return _run(F, dict(op='cover', assets=[os.path.abspath(p) for p in assets], skip=list(skip)))[1]['mask'].astype(bool)
