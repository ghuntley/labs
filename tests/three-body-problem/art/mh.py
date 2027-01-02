"""Minimal reader for MakeHuman (CC0) base mesh, targets and proxies. Adapted from tests/enders-game/art/mh.py."""
import gzip, json, os, re
import numpy as np

SRC = os.environ.get('MH_SRC', '/tmp/tb/mh')
DATA = f'{SRC}/mpfb2/src/mpfb/data'
SYS = f'{SRC}/makehuman_system_assets_cc0'


def read_obj(path):
    v, vt, faces, groups = [], [], [], []
    g = ''
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g ') or line.startswith('o '):
            g = line.split(None, 1)[1].strip()
        elif line.startswith('f '):
            f = []
            for tok in line.split()[1:]:
                p = tok.split('/')
                f.append((int(p[0]) - 1, int(p[1]) - 1 if len(p) > 1 and p[1] else 0))
            faces.append(f); groups.append(g)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), faces, groups


_cache = {}
def target(name):
    if name in _cache: return _cache[name]
    for p in (f'{DATA}/targets/{name}.target.gz', f'{SRC}/faceunits01/targets/faceunits/{name}.target'):
        if os.path.exists(p):
            txt = (gzip.open(p, 'rt') if p.endswith('.gz') else open(p)).read()
            break
    else:
        raise FileNotFoundError(name)
    rows = [l.split() for l in txt.splitlines() if l.strip() and not l.startswith('#')]
    a = np.array(rows, dtype=float).reshape(-1, 4)
    _cache[name] = (a[:, 0].astype(int), a[:, 1:])
    return _cache[name]


class Base:
    def __init__(self):
        self.v, self.vt, self.faces, self.fgroups = read_obj(f'{DATA}/3dobjs/base.obj')
        g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
        self.groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}
        self.rig = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json'))
        self.weights = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']

    def shape(self, spec):
        v = self.v.copy()
        for name, w in spec.items():
            names = [name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]
            for n in names:
                i, d = target(n)
                v[i] += d * w
        return v

    def joint(self, v, name):
        return v[self.groups[name]].mean(0)

    def faces_of(self, group):
        return [f for f, g in zip(self.faces, self.fgroups) if g == group]


def read_proxy(path):
    """Returns (obj, refs[n,3], w[n,3], off[n,3], scale spec)."""
    refs, ws, offs, scale, obj = [], [], [], {}, None
    mode = None
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'):
            scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3])); continue
        if t[0] == 'obj_file': obj = t[1]; continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v':
            if not re.match(r'^-?\d', t[0]):
                if t[0] in ('material', 'weights'): pass
                continue
            if len(t) == 1:
                refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9:
                refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
    o = read_obj(os.path.join(os.path.dirname(path), obj))
    return dict(obj=o, refs=np.array(refs), w=np.array(ws, float), off=np.array(offs, float), scale=scale)


def fit_proxy(p, v):
    s = np.ones(3)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return (v[p['refs']] * p['w'][:, :, None]).sum(1) + p['off'] * s
