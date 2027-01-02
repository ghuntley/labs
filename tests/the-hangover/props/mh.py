"""Loads the CC0 MakeHuman base mesh, shape targets, skeleton and fitted proxies (from MPFB2 and the
MakeHuman system assets). Units are metres, Y up, facing +Z."""
import os, gzip, json, subprocess, zipfile
import numpy as np
from sculpt import *

REPO_URL = 'https://github.com/makehumancommunity/mpfb2'
PACK_URL = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip'
DATA = os.path.join(SRC, 'mpfb2/src/mpfb/data'); SYS = os.path.join(SRC, 'mhsys')


def ensure():
    if not os.path.isdir(DATA): subprocess.run(['git', 'clone', '-q', '--depth', '1', REPO_URL, os.path.join(SRC, 'mpfb2')], check=True)
    if not os.path.isdir(SYS): zipfile.ZipFile(fetch(PACK_URL, 'mh.zip')).extractall(SYS)


def read_obj(path):
    """Returns verts, uvs, and per group (tri vertex idx, tri uv idx)."""
    v, uv, G = [], [], {}; g = 'default'
    for line in open(path, errors='ignore'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): uv.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g ') or line.startswith('o '): g = line.split()[1] if len(line.split()) > 1 else g
        elif line.startswith('f '):
            c = [q.split('/') for q in line.split()[1:]]; a = [int(q[0]) - 1 for q in c]; b = [int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in c]
            T, U = G.setdefault(g, ([], []))
            for i in range(1, len(a) - 1): T.append((a[0], a[i], a[i + 1])); U.append((b[0], b[i], b[i + 1]))
    return np.array(v), np.array(uv) if uv else np.zeros((1, 2)), {k: (np.array(t), np.array(u)) for k, (t, u) in G.items()}


_cache = {}
def base():
    if 'base' not in _cache:
        ensure(); v, uv, G = read_obj(os.path.join(DATA, '3dobjs/base.obj'))
        groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in json.load(open(os.path.join(DATA, 'mesh_metadata/basemesh_vertex_groups.json'))).items()}
        _cache['base'] = (v, uv, G, groups)
    return _cache['base']


def target(name):
    if name not in _cache:
        v = base()[0]; d = np.zeros_like(v)
        rows = [l.split() for l in gzip.open(os.path.join(DATA, 'targets', name + '.target.gz'), 'rt') if l.strip() and l[0] != '#']
        if rows: a = np.array(rows, float); d[a[:, 0].astype(int)] = a[:, 1:4]
        _cache[name] = d
    return _cache[name]


def rot_between(a, b):
    a, b = nrm(a), nrm(b); c = np.cross(a, b); s = np.linalg.norm(c); d = a @ b
    if s < 1e-9: return np.eye(3)
    return axis_angle(c / s, math.atan2(s, d))


def axis_angle(k, a):
    k = nrm(k); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


class Human:
    def __init__(s, targets, rig='game_engine'):
        v, uv, G, groups = base(); s.uv, s.G, s.groups = uv, G, groups
        s.raw = v.copy()
        for k, w in targets.items():
            for n in ([k.replace('*', 'l'), k.replace('*', 'r')] if '*' in k else [k]): s.raw += target(n) * w
        s.rigdef = json.load(open(os.path.join(DATA, f'rigs/standard/rig.{rig}.json')))
        W = json.load(open(os.path.join(DATA, f'rigs/standard/weights.{rig}.json')))['weights']
        order = []
        def visit(n):
            if n in order: return
            if s.rigdef[n]['parent']: visit(s.rigdef[n]['parent'])
            order.append(n)
        for n in s.rigdef: visit(n)
        s.bones = order; s.parent = {n: s.rigdef[n]['parent'] or None for n in order}
        s.W = np.zeros((len(v), len(order)))
        for n, L in W.items():
            if L: a = np.array(L); s.W[a[:, 0].astype(int), order.index(n)] = a[:, 1]
        s.W /= np.maximum(s.W.sum(1, keepdims=True), 1e-9)
        s.v = s.raw * .1; s.k = .1
        s.t, s.tu = G['body']

    def delta(s, name):
        if '*' in name: return (target(name.replace('*', 'left')) + target(name.replace('*', 'right'))) * s.k
        return target(name) * s.k

    def joint(s, n, v=None): return (s.v if v is None else v)[s.groups['joint-' + n]].mean(0)
    def at(s, spec, v=None):
        v = s.v if v is None else v
        return v[s.groups[spec['cube_name']]].mean(0) if spec['strategy'] == 'CUBE' else v[spec['vertex_indices']].mean(0)
    def head(s, b, v=None): return s.at(s.rigdef[b]['head'], v)
    def tail(s, b, v=None): return s.at(s.rigdef[b]['tail'], v)
    def w(s, *names): return sum(s.W[:, s.bones.index(n)] for n in names)
    def wpre(s, *pre): return s.w(*[n for n in s.bones if n.startswith(pre)])

    def pose(s, spec, v=None):
        """spec: {bone: 3x3 rotation in the parent's frame | ('aim', direction in model space)}.
        Returns posed vertices and a function mapping (bone, rest point) to posed space."""
        v = s.v if v is None else v; X = {}
        for b in s.bones:
            p = s.parent[b]; Rp, tp = X[p] if p else (np.eye(3), np.zeros(3))
            h = s.head(b); r = spec.get(b, np.eye(3))
            if isinstance(r, tuple):
                d0 = Rp @ (s.tail(b) - h); r = Rp.T @ rot_between(d0, r[1]) @ Rp
            if isinstance(spec.get(b), tuple) and len(spec[b]) > 2: r = r @ axis_angle(s.tail(b) - h, spec[b][2])
            R = Rp @ r; X[b] = (R, Rp @ h + tp - R @ h)
        out = np.zeros_like(v)
        for i, b in enumerate(s.bones):
            w = s.W[:, i]; m = w > 0
            if m.any(): R, t = X[b]; out[m] += (v[m] @ R.T + t) * w[m, None]
        z = s.W.sum(1) == 0; out[z] = v[z]
        s.X = X
        return out

    def posed(s, b, p): R, t = s.X[b]; return R @ p + t

    def proxy(s, rel, v=None):
        """Fit a .mhclo proxy (eyes, lashes, clothes). Returns verts, uvs, tris, uv tris, weights."""
        path = os.path.join(SYS, rel); v = s.v if v is None else v
        sc = np.ones(3); idx, wt, off = [], [], []; mode = None; obj = None; hide = []
        for line in open(path, errors='ignore'):
            q = line.split()
            if not q or q[0][0] == '#': continue
            if q[0] == 'obj_file': obj = q[1]
            elif q[0] in ('x_scale', 'y_scale', 'z_scale'):
                a = 'xyz'.index(q[0][0]); sc[a] = abs(s.raw[int(q[1]), a] - s.raw[int(q[2]), a]) / float(q[3])
            elif q[0] == 'verts': mode = 'v'
            elif q[0] == 'delete_verts': mode = 'd'
            elif mode == 'v' and q[0].lstrip('-').isdigit():
                if len(q) == 1: idx.append([int(q[0])] * 3); wt.append([1, 0, 0]); off.append([0, 0, 0])
                else: idx.append([int(x) for x in q[:3]]); wt.append([float(x) for x in q[3:6]]); off.append([float(x) for x in q[6:9]])
            elif mode == 'd' and q[0].isdigit():
                i = 0
                while i < len(q):
                    if i + 2 < len(q) and q[i + 1] == '-': hide += range(int(q[i]), int(q[i + 2]) + 1); i += 3
                    else: hide.append(int(q[i])); i += 1
            elif mode: mode = None
        idx, wt, off = np.array(idx), np.array(wt), np.array(off)
        P = (v[idx] * wt[..., None]).sum(1) + off * sc * s.k
        _, uv, G = read_obj(os.path.join(os.path.dirname(path), obj))
        T = np.vstack([g[0] for g in G.values()]); U = np.vstack([g[1] for g in G.values()])
        return dict(v=P, uv=uv, t=T, tu=U, W=(s.W[idx] * wt[..., None]).sum(1), hide=np.array(hide, int))


def split_uv(t, tu, uv):
    """Unique (vertex, uv) pairs. Returns src index, tris, uv (v down)."""
    key = np.c_[t.ravel(), tu.ravel()]; u, inv = np.unique(key, axis=0, return_inverse=True)
    o = uv[u[:, 1]].copy(); o[:, 1] = 1 - o[:, 1]; return u[:, 0], inv.reshape(-1, 3), o


def vmask(h, name):
    """Per-vertex value of one of MPFB's texture masks (lips, inside-mouth, eyelids, face, ears...)."""
    from PIL import Image
    k = 'mask:' + name
    if k not in _cache:
        img = np.asarray(Image.open(os.path.join(DATA, f'textures/mpfb_{name}.jpg')).convert('L'), float)[..., None] / 255
        uv = h.uv[h.tu.ravel()].copy(); uv[:, 1] = 1 - uv[:, 1]
        out = np.zeros(len(h.v)); np.maximum.at(out, h.t.ravel(), sample(img, uv)[:, 0]); _cache[k] = out
    return _cache[k]


def reshape(h, spec):
    """Scales bone chains in the rest pose. spec: {bone: (along, across)} scale about the bone's head;
    descendants follow."""
    X = {}
    for b in h.bones:
        p = h.parent[b]; M, t = X[p] if p else (np.eye(3), np.zeros(3))
        if b in spec:
            al, ac = spec[b]; hd = h.head(b); d = nrm(h.tail(b) - hd); S = np.eye(3) * ac + (al - ac) * np.outer(d, d)
            # keep the head where the parent put it
            t = M @ hd + t - (M @ S) @ hd; M = M @ S
        X[b] = (M, t)
    out = np.zeros_like(h.v)
    for i, b in enumerate(h.bones):
        w = h.W[:, i]; m = w > 0
        if m.any(): M, t = X[b]; out[m] += (h.v[m] @ M.T + t) * w[m, None]
    z = h.W.sum(1) == 0; out[z] = h.v[z]
    h.v = out
