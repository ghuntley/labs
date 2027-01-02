"""Reader for MakeHuman (CC0) base mesh, targets, rig and proxies."""
import gzip, json, os, re, glob
import numpy as np
from common import SRC

DATA = f'{SRC}/mpfb2/src/mpfb/data'
SYS = f'{SRC}/makehuman_system_assets_cc0'


def read_obj(path):
    v, vt, faces, groups = [], [], [], []
    g = ''
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g ') or line.startswith('o '): g = line.split(None, 1)[1].strip() if len(line.split()) > 1 else ''
        elif line.startswith('f '):
            f = []
            for tok in line.split()[1:]:
                p = tok.split('/'); f.append((int(p[0]) - 1, int(p[1]) - 1 if len(p) > 1 and p[1] else 0))
            faces.append(f); groups.append(g)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), faces, groups


_cache = {}


def target_path(name):
    for p in (f'{DATA}/targets/{name}.target.gz', f'{SRC}/faceunits01/targets/faceunits/{name}.target', f'{SRC}/visemes02/targets/visemes/{name}.target'):
        if os.path.exists(p): return p
    return None


def target(name):
    if name in _cache: return _cache[name]
    p = target_path(name)
    if not p: raise FileNotFoundError(name)
    txt = (gzip.open(p, 'rt') if p.endswith('.gz') else open(p)).read()
    rows = [l.split() for l in txt.splitlines() if l.strip() and not l.startswith('#')]
    a = np.array(rows, dtype=float).reshape(-1, 4)
    _cache[name] = (a[:, 0].astype(int), a[:, 1:])
    return _cache[name]


class Base:
    def __init__(self):
        self.v, self.vt, self.faces, self.fgroups = read_obj(f'{DATA}/3dobjs/base.obj')
        g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
        self.groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}
        self.weights = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']

    def shape(self, spec, base=None):
        v = (self.v if base is None else base).copy()
        for name, w in spec.items():
            if not w: continue
            for n in ([name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]):
                i, d = target(n); v[i] += d * w
        return v

    def joint(self, v, name): return v[self.groups[name]].mean(0)
    def faces_of(self, group): return [f for f, g in zip(self.faces, self.fgroups) if g == group]


def find(name):
    for pat in (f'{SYS}/*/{name}/*.mhclo', f'{SRC}/*/*/{name}/*.mhclo'):
        g = sorted(glob.glob(pat))
        if g: return g[0]
    raise FileNotFoundError(name)


_proxy = {}


def proxy(name):
    if name in _proxy: return _proxy[name]
    path = find(name); d = os.path.dirname(path)
    refs, ws, offs, scale, obj, mode, mat = [], [], [], {}, None, None, None
    txt = open(path, errors='ignore').read()
    for line in txt.splitlines():
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3])); continue
        if t[0] == 'obj_file': obj = ' '.join(t[1:]); continue
        if t[0] == 'material': mat = ' '.join(t[1:]); continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v':
            if not re.match(r'^-?\d', t[0]): continue
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9: refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
    v, vt, faces, _ = read_obj(os.path.join(d, obj))
    T, U = [], []
    for f in faces:
        for k in range(1, len(f) - 1): T.append([f[0][0], f[k][0], f[k + 1][0]]); U.append([f[0][1], f[k][1], f[k + 1][1]])
    mp = os.path.join(d, mat) if mat else None
    if not mp or not os.path.exists(mp): mp = (sorted(glob.glob(d + '/*.mhmat')) or [None])[0]
    tex = {}
    if mp:
        for k, val in re.findall(r'^(\w+Texture)\s+(.+?)\s*$', open(mp, errors='ignore').read(), re.M):
            f = os.path.join(os.path.dirname(mp), val)
            if not os.path.exists(f): f = os.path.join(os.path.dirname(mp), os.path.basename(val))
            if os.path.exists(f): tex[k] = f
    p = dict(v=v, vt=vt, T=np.array(T), U=np.array(U), refs=np.array(refs), w=np.array(ws, float), off=np.array(offs, float), scale=scale, tex=tex, dir=d)
    assert len(p['refs']) == len(v), (name, len(p['refs']), len(v))
    _proxy[name] = p
    return p


def carry(p, v): return (v[p['refs']] * p['w'].reshape(p['w'].shape + (1,) * (v.ndim - 1))).sum(1)


def fit(p, v):
    s = np.ones(3)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return carry(p, v) + p['off'] * s


def split(T, U, vt):
    """Vertices split along UV seams: (source index, uv with v down, triangles)."""
    key = T.astype(np.int64) * 1000000 + U
    uk, inv = np.unique(key.ravel(), return_inverse=True)
    uv = vt[uk % 1000000].copy(); uv[:, 1] = 1 - uv[:, 1]
    return (uk // 1000000).astype(int), uv, inv.reshape(-1, 3)
