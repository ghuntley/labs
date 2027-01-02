"""Offline relief preparation. Runs the same analyser the runtime uses (runtime/surface/analyze.js) under node."""
import json, os, shutil, subprocess, tempfile
import numpy as np
import kitpack

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.abspath(os.path.join(HERE, '../../tools/surface/prepare.mjs'))
NAMES = ('relief0', 'relief1', 'relief2')


def analyse(pos, nrm, idx, **opts):
    """-> dict(src, idx, relief0, relief1, relief2, stats) or None when the mesh has nothing to add."""
    node = shutil.which('node')
    if not node:
        raise RuntimeError('surface.prepare needs node on PATH')
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, 'a.bin'), os.path.join(d, 'b.bin')
        p = kitpack.Pack(kind='mesh', v=1)
        p.add('pos', np.asarray(pos, np.float32).reshape(-1, 3))
        if nrm is not None:
            p.add('nrm', np.asarray(nrm, np.float32).reshape(-1, 3))
        p.add('idx', np.asarray(idx, np.uint32).ravel())
        p.save(a, 1)
        r = subprocess.run([node, TOOL, a, b, '--opts', json.dumps(dict(opts, keepSrc=True))], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError(r.stderr)
        stats = json.loads(r.stdout)
        if stats is None:
            return None
        _, o = kitpack.load(b)
        return dict(src=o['src'].astype(np.int64), idx=o['idx'].astype(np.int64), stats=stats, **{k: o[k].copy() for k in NAMES})


def _depth(materials):
    from . import catalog, standin
    C, best = catalog(), 0.0
    for mid, params in materials:
        if mid in C:
            d = (params or {}).get('depth', C[standin(mid)]['depthM']) * (params or {}).get('relief', 1)
            best = max(best, d)
    return best


def prepare(mesh, depth=None, cut=None, **opts):
    """Adds relief0..2 to a kitgeo.Mesh or a dict of CONTRACT arrays and returns the prepared copy.

    depth  relief depth in metres; taken from the mesh's surface materials when omitted
    cut    prepare silhouette cutting (default: when depth >= 6 mm)
    open   also cut open borders;  floor  floor height in object space;  up  up axis;  scale  object units -> metres
    """
    is_mesh = hasattr(mesh, 'remap') and hasattr(mesh, 'a')
    if is_mesh:
        if 'relief0' in mesh or 'joints' in mesh or mesh.morphs or not len(mesh.idx):
            return mesh
        depth = _depth(mesh.materials) if depth is None else depth
        r = analyse(mesh.pos, mesh.nrm, mesh.idx, depth=depth or 0.02, cut=depth >= 0.006 if cut is None else cut, **opts)
        if r is None:
            return mesh
        src = r['src']
        out = mesh.remap(src, r['idx'])
        for k in NAMES:
            out[k] = r[k]
        if mesh.lods:
            # lower levels keep their own vertices with neutral data
            used = np.unique(np.concatenate([l.ravel() for l in mesh.lods]))
            base = len(src)
            inv = np.full(len(mesh), -1, np.int64); inv[used] = base + np.arange(len(used))
            fill = dict(relief0=(30, 30, 30, 30), relief1=(8, 8, 8, 8), relief2=(30, 30, 30, 1.5))
            for k in list(out.a):
                tail = np.tile(np.float32(fill[k]), (len(used), 1)) if k in fill else mesh.a[k][used]
                out.a[k] = np.concatenate([out.a[k], tail])
            out.lods = [inv[l] for l in mesh.lods]
        out.meta['relief'] = {'cut': bool(r['stats']['cut'])}
        return out

    A = dict(mesh)
    if 'relief0' in A or 'joints' in A:
        return A
    pos = np.asarray(A['pos'], np.float32).reshape(-1, 3)
    n = len(pos)
    idx = np.asarray(A['idx']).ravel() if A.get('idx') is not None else np.arange(n)
    if depth is None:
        depth = _depth([(A['material'], A.get('params'))]) if isinstance(A.get('material'), str) else 0.02
    r = analyse(pos, A.get('nrm'), idx, depth=depth or 0.02, cut=depth >= 0.006 if cut is None else cut, **opts)
    if r is None:
        return A
    for k, v in A.items():
        if k != 'idx' and isinstance(v, np.ndarray) and len(v) == n:
            A[k] = v[r['src']]
    A['idx'] = r['idx'].astype(np.uint32).reshape(-1, 3) if np.ndim(mesh.get('idx', idx)) == 2 else r['idx'].astype(np.uint32)
    for k in NAMES:
        A[k] = r[k]
    return A
