"""Anatomical base for the heroes: the CC0 MakeHuman body, its shaping targets, face units and fitted parts.
Fetch the sources once with kit/fetch.sh. Coordinates are metres in game space."""
import os, re, gzip, json, glob, math, pickle
import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree
from sdf import *
from geo import *
from model import PARENT, FINGERS

SRC = os.path.join(WORK, 'src')
DATA = f'{SRC}/mpfb2/src/mpfb/data'
SYS = f'{SRC}/sys'
NB = 13380
U = 0.1      # MakeHuman units are decimetres


def read_obj(path):
    v, vt, faces, groups = [], [], [], []; g = ''
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith(('g ', 'o ')): g = line.split(None, 1)[1].strip()
        elif line.startswith('f '):
            f = []
            for tok in line.split()[1:]:
                p = tok.split('/'); f.append((int(p[0]) - 1, int(p[1]) - 1 if len(p) > 1 and p[1] else 0))
            faces.append(f); groups.append(g)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), faces, groups


def tri_of(faces):
    t, tu = [], []
    for f in faces:
        for k in range(1, len(f) - 1):
            c = (f[0], f[k], f[k + 1]); t.append([i for i, _ in c]); tu.append([j for _, j in c])
    return np.array(t, np.int64).reshape(-1, 3), np.array(tu, np.int64).reshape(-1, 3)


_cache = {}
def target(name):
    if name in _cache: return _cache[name]
    for p in (f'{DATA}/targets/{name}.target.gz', f'{SRC}/faceunits01/targets/faceunits/{name}.target', f'{DATA}/targets/expression/units/caucasian/{name}.target.gz'):
        if os.path.exists(p):
            txt = (gzip.open(p, 'rt') if p.endswith('.gz') else open(p)).read(); break
    else: raise FileNotFoundError(name)
    rows = [l.split() for l in txt.splitlines() if l.strip() and not l.startswith('#')]
    a = np.array(rows, dtype=float).reshape(-1, 4)
    _cache[name] = (a[:, 0].astype(int), a[:, 1:] * U)
    return _cache[name]


def has(name): return os.path.exists(f'{DATA}/targets/{name}.target.gz')


def macro(sex=1.0, race=(1, 0, 0), muscle=0.0, weight=0.0, old=0.0, child=0.0, ideal=0.5, tall=0.0):
    s = {}; M = 'macrodetails/'
    def add(k, w):
        if w > 0.01 and has(M + k): s[M + k] = s.get(M + k, 0) + w
    for g, gw in (('male', sex), ('female', 1 - sex)):
        for age, aw in (('young', 1 - old - child), ('old', old), ('child', child)):
            k0 = gw * aw
            if k0 < 0.01: continue
            for r, w in zip(('caucasian', 'asian', 'african'), race): add(f'{r}-{g}-{age}', w * k0)
            wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
            a, b = min(abs(muscle), 1), min(abs(weight), 1)
            add(f'universal-{g}-{age}-{mu}-averageweight', k0 * a * (1 - b))
            add(f'universal-{g}-{age}-{mu}-{wt}', k0 * a * b)
            add(f'universal-{g}-{age}-averagemuscle-{wt}', k0 * (1 - a) * b)
            add(f'proportions/{g}-{age}-averagemuscle-averageweight-idealproportions', k0 * ideal)
            if tall: add(f'height/{g}-{age}-averagemuscle-averageweight-{"max" if tall > 0 else "min"}height', k0 * abs(tall))
    return s


def spec(text):
    """'chin/chin-width 0.5 ...' -> targets. A signed value picks -incr/-decr when the bare name is missing."""
    out = {}
    for item in re.split(r'[\n,;]+', text):
        item = item.split('#')[0].strip()
        if not item: continue
        k, w = item.split(); w = float(w); probe = k.replace('*', 'l')
        if not has(probe):
            for a, b in (('incr', 'decr'), ('up', 'down'), ('out', 'in'), ('forward', 'backward'), ('convex', 'concave')):
                if has(f'{probe}-{a}'): k, w = f'{k}-{a if w > 0 else b}', abs(w); break
            else: raise KeyError(k)
        out[k] = out.get(k, 0) + w
    return out


BONE = {'pelvis': 'hips', 'Root': 'hips', 'spine_01': 'spine', 'spine_02': 'chest', 'spine_03': 'chest2', 'neck_01': 'neck', 'head': 'head'}
for s, m in (('L', 'l'), ('R', 'r')):
    BONE.update({f'clavicle_{m}': 'clav' + s, f'upperarm_{m}': 'arm' + s, f'lowerarm_{m}': 'fore' + s, f'hand_{m}': 'hand' + s,
                 f'thigh_{m}': 'thigh' + s, f'calf_{m}': 'shin' + s, f'foot_{m}': 'foot' + s, f'ball_{m}': 'toe' + s})
    for f in FINGERS:
        for i in (1, 2, 3): BONE[f'{f}_0{i}_{m}'] = f'{f}{i}{s}'
BONES = [b for b in PARENT if b in BONE.values()]
BI = {b: i for i, b in enumerate(BONES)}


def image(path, mode='RGB', size=None):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path).convert(mode)
    if size: im = im.resize((size, size) if np.isscalar(size) else size, Image.LANCZOS)
    return np.asarray(im, float) / 255


class Base:
    def __init__(self):
        cache = os.path.join(WORK, 'mh-base.pkl')
        if os.path.exists(cache): self.__dict__.update(pickle.load(open(cache, 'rb')))
        else:
            v, vt, faces, groups = read_obj(f'{DATA}/3dobjs/base.obj')
            self.v = v * U; self.vt = np.stack([vt[:, 0], 1 - vt[:, 1]], 1)
            self.parts = {}
            for f, g in zip(faces, groups): self.parts.setdefault(g, []).append(f)
            g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
            self.groups = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in g.items()}
            self.quads = np.array([[c[0] for c in f] for f in self.parts['body']]); self.quv = np.array([[c[1] for c in f] for f in self.parts['body']])
            W = np.zeros((len(v), len(BONES)))
            for k, lst in json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights'].items():
                if lst: a = np.array(lst); W[a[:, 0].astype(int), BI[BONE[k]]] += a[:, 1]
            s = W.sum(1, keepdims=True); miss = s[:, 0] == 0; W /= np.maximum(s, 1e-9)
            _, nn = cKDTree(v[:NB]).query(v[miss]); W[miss] = W[nn]; self.W = W
            # jaw share from the detailed rig
            rig = json.load(open(f'{DATA}/rigs/standard/rig.default.json')); dw = json.load(open(f'{DATA}/rigs/standard/weights.default.json'))['weights']
            def under(b, root):
                while b:
                    if b == root: return True
                    b = rig[b].get('parent')
                return False
            jaw = np.zeros(len(v)); tot = np.zeros(len(v))
            for k, lst in dw.items():
                if not lst: continue
                a = np.array(lst); i = a[:, 0].astype(int); tot[i] += a[:, 1]
                if k in rig and under(k, 'jaw'): jaw[i] += a[:, 1]
            self.jaw = jaw / np.maximum(tot, 1e-9)
            self.mirror = np.arange(len(v))
            for l in open(f'{DATA}/mesh_metadata/hm08.mirror'):
                t = l.split()
                if len(t) >= 2: self.mirror[int(t[0])] = int(t[1])
            pickle.dump(self.__dict__, open(cache, 'wb'))
        self.T = np.concatenate([self.quads[:, [0, 1, 2]], self.quads[:, [0, 2, 3]]]); self.TU = np.concatenate([self.quv[:, [0, 1, 2]], self.quv[:, [0, 2, 3]]])
        self.adj = adjacency(NB, self.T)
        self.uv = np.zeros((len(self.v), 2)); self.uv[self.T.ravel()] = self.vt[self.TU.ravel()]
        self._masks = {}

    def delta(self, sp):
        d = np.zeros_like(self.v)
        for name, w in sp.items():
            if not w: continue
            for n in ([name.replace('*', 'l'), name.replace('*', 'r')] if '*' in name else [name]):
                i, x = target(n); d[i] += x * w
        return d

    def shape(self, sp): return self.v + self.delta(sp)
    def joint(self, v, n): return v[self.groups['joint-' + n]].mean(0)
    def w(self, *names):
        """Summed weight of bones; a trailing * matches a prefix."""
        cols = [BI[b] for b in BONES if any(b == n or (n.endswith('*') and b.startswith(n[:-1])) or (n.startswith('~') and b.startswith(n[1:-1]) and b.endswith(n[-1])) for n in names)]
        return self.W[:, cols].sum(1)

    def mask(self, name):
        """Per-vertex value of one of the bundled region masks (lips, eyelids, ears, inside-mouth, fingernails, face)."""
        if name not in self._masks:
            im = image(f'{DATA}/textures/mpfb_{name}.jpg', 'L', 1024)
            acc = np.zeros(NB); cnt = np.zeros(NB)
            uv = self.vt[self.TU.ravel()]; px = np.clip((uv * 1024).astype(int), 0, 1023)
            np.add.at(acc, self.T.ravel(), im[px[:, 1], px[:, 0]]); np.add.at(cnt, self.T.ravel(), 1)
            self._masks[name] = np.concatenate([acc / np.maximum(cnt, 1), np.zeros(len(self.v) - NB)])
        return self._masks[name]

    def part(self, g): return tri_of(self.parts[g])


_base = None
def base():
    global _base
    if _base is None: _base = Base()
    return _base


def proxy(path):
    """A part fitted to the base mesh: dict(refs, w, off, scale, T, TU, vt, tex)."""
    if not os.path.isabs(path): path = glob.glob(f'{SYS}/{path}/*.mhclo')[0]
    refs, ws, offs, scale, obj, mat, mode = [], [], [], {}, None, None, None
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3]) * U); continue
        if t[0] == 'obj_file': obj = t[1]; continue
        if t[0] == 'material': mat = t[1]; continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v' and re.match(r'^-?\d', t[0]):
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9: refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
    d = os.path.dirname(path); v0, vt, faces, _ = read_obj(os.path.join(d, obj)); T, TU = tri_of(faces)
    tex = {}
    mp = os.path.join(d, mat) if mat else (glob.glob(d + '/*.mhmat') or [None])[0]
    if mp and os.path.exists(mp):
        for line in open(mp, errors='ignore'):
            t = line.split()
            if len(t) >= 2 and t[0].endswith('Texture'): tex[t[0]] = os.path.join(os.path.dirname(mp), t[1])
    return dict(refs=np.array(refs), w=np.array(ws, float), off=np.array(offs, float) * U, scale=scale, T=T, TU=TU, vt=np.stack([vt[:, 0], 1 - vt[:, 1]], 1), tex=tex, v0=v0 * U)


def fit(p, v, k=1.0):
    s = np.full(3, k)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return (v[p['refs']] * p['w'][:, :, None]).sum(1) + p['off'] * s


def carry(p, x): return (x[p['refs']] * (p['w'][:, :, None] if x.ndim > 1 else p['w'])).sum(1)


# ------------------------------------------------------------------ posing
def frame2(d, ref):
    x = unit(d); y = unit(A(ref) - x * (x @ ref)); return np.stack([x, y, np.cross(x, y)], 1)
def align(d0, r0, d1, r1): return frame2(d1, r1) @ frame2(d0, r0).T
def swing(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)


def joints(v):
    B = base(); J = lambda n: B.joint(v, n)
    j = {'hips': J('pelvis'), 'spine': J('spine-4'), 'chest': J('spine-3'), 'chest2': J('spine-2'), 'neck': J('neck'), 'head': J('head')}
    tips = {'head': J('head-2')}
    for s, m in (('L', 'l'), ('R', 'r')):
        j.update({'clav' + s: J(f'{m}-clavicle'), 'arm' + s: J(f'{m}-shoulder'), 'fore' + s: J(f'{m}-elbow'), 'hand' + s: J(f'{m}-hand'),
                  'thigh' + s: J(f'{m}-upper-leg'), 'shin' + s: J(f'{m}-knee'), 'foot' + s: J(f'{m}-ankle'), 'toe' + s: J(f'{m}-foot-1')})
        tips['toe' + s] = J(f'{m}-foot-2')
        for i, f in enumerate(FINGERS):
            for q in (1, 2, 3): j[f'{f}{q}{s}'] = J(f'{m}-finger-{i + 1}-{q}')
            tips[f'{f}3{s}'] = J(f'{m}-finger-{i + 1}-4')
    return j, tips


def tpose(v, splay=0.12, thumb=(0.72, -0.22, 0.66)):
    """Per-bone transforms taking the A-posed body into the shared T-pose."""
    j, tips = joints(v); R = {b: np.eye(3) for b in BONES}
    for s, sg in (('L', 1), ('R', -1)):
        out, fwd, up = A([sg, 0, 0]), A([0, 0, 1]), A([0, 1, 0])
        ua, fa, ha = j['arm' + s], j['fore' + s], j['hand' + s]
        across = unit(j['index1' + s] - j['pinky1' + s])
        R['hand' + s] = align(j['middle1' + s] - ha, across, out, fwd)
        R['fore' + s] = align(ha - fa, across, out, fwd)
        hinge = unit(np.cross(fa - ua, ha - fa))
        R['arm' + s] = align(fa - ua, hinge, out, -up * sg)
        for i, f in enumerate(FINGERS[1:]):
            d = unit([sg, 0, (1.2 - i) * splay])
            for q in (1, 2, 3):
                b = f'{f}{q}{s}'; e = j[f'{f}{q + 1}{s}'] if q < 3 else tips[b]
                R[b] = align(e - j[b], across, d, fwd)
        Rh = R['hand' + s]
        for q, d in zip((1, 2, 3), (thumb, (0.85, -0.15, 0.5), (0.9, -0.1, 0.42))):
            b = f'thumb{q}{s}'; e = j[f'thumb{q + 1}{s}'] if q < 3 else tips[b]
            R[b] = swing(Rh @ (e - j[b]), unit(A(d) * [sg, 1, 1])) @ Rh
        R['thigh' + s] = swing(j['shin' + s] - j['thigh' + s], unit([0, -1, 0.03]))
        R['shin' + s] = swing(j['foot' + s] - j['shin' + s], unit([0, -1, -0.06]))
    dst = {}
    for b in BONES:
        p = PARENT[b]; dst[b] = j[b].copy() if p is None else dst[p] + R[p] @ (j[b] - j[p])
    return R, j, dst, {b: dst[b] + R[b] @ (t - j[b]) for b, t in tips.items()}


def skin(v, R, src, dst, W=None, S=None):
    """Linear blend skinning; S optionally gives a per-bone 3x3 scale applied in the destination frame."""
    W = base().W if W is None else W; out = np.zeros_like(v)
    for b in BONES:
        w = W[:, BI[b]]; m = w > 0
        if not m.any(): continue
        M = R[b] if S is None or b not in S else S[b] @ R[b]
        out[m] += ((v[m] - src[b]) @ M.T + dst[b]) * w[m, None]
    return out


# ------------------------------------------------------------------ landmarks (vertex ids on the left side or midline)
LM = dict(nose=297, crown=881, back=5389, chin=5211, menton=991, corner=7249, lipu=455, lipl=492, seam=474, eyein=6852, eyeout=6806, eyeup=6786, eyedn=6829,
          ala=7057, jawang=11849, cheekbone=11788, cheek=11906, cheekin=11762, browin=6983, browmid=6996, browout=7005, temple=7040, fore=251, brow0=227,
          ear=12038, side=7702, nasion=132, subnasal=5072, sulcus=724, bridge=164, underchin=787)


# ------------------------------------------------------------------ space warps
def falloff(P, c, r):
    d = np.linalg.norm((P - c) / r, axis=1); t = np.clip(1 - d, 0, 1); return t * t * (3 - 2 * t)


class Warp:
    """A chain of smooth space deformations, mirrored across X unless told otherwise."""
    def __init__(self, o=(0, 0, 0), k=1.0): self.ops = []; self.o = A(o); self.k = k

    def _c(self, c): return A(c) * self.k + self.o
    def _r(self, r): return np.broadcast_to(A(r) * self.k, 3).copy()
    def _sides(self, c, sym):
        c = A(c); return [(c, 1), (c * [-1, 1, 1], -1)] if sym and abs(c[0]) > 1e-9 else [(c, 1)]

    def add(self, fn): self.ops.append(fn); return self

    def move(self, c, r, d, sym=True):
        for cc, s in self._sides(c, sym):
            C, R, D = self._c(cc), self._r(r), A(d) * self.k * [s, 1, 1]
            self.ops.append(lambda P, C=C, R=R, D=D: P + falloff(P, C, R)[:, None] * D)
        return self

    def scale(self, c, r, s, sym=True, pivot=None):
        s = np.broadcast_to(A(s), 3).copy()
        for cc, sg in self._sides(c, sym):
            C, R = self._c(cc), self._r(r); pv = C if pivot is None else self._c(A(pivot) * [sg, 1, 1])
            self.ops.append(lambda P, C=C, R=R, pv=pv: P + (P - pv) * (s - 1) * falloff(P, C, R)[:, None])
        return self

    def turn(self, c, r, axis, deg, sym=True, pivot=None):
        for cc, sg in self._sides(c, sym):
            C, R = self._c(cc), self._r(r); pv = C if pivot is None else self._c(A(pivot) * [sg, 1, 1])
            ax = unit(A(axis) * ([1, 1, 1] if sg > 0 else [1, -1, -1])); ang = math.radians(deg)
            def f(P, C=C, R=R, pv=pv, ax=ax, ang=ang):
                a = (falloff(P, C, R) * ang)[:, None]; q = P - pv; co, si = np.cos(a), np.sin(a)
                return pv + q * co + np.cross(ax, q) * si + ax * (q @ ax)[:, None] * (1 - co)
            self.ops.append(f)
        return self

    def profile(self, rows, axis=1):
        """rows of (at, sx, sy, sz, dx, dy, dz): scale about the origin and shift as a function of position along one axis."""
        rows = np.array([list(r) + [1, 1, 1, 0, 0, 0][len(r) - 1:] for r in rows], float); rows = rows[np.argsort(rows[:, 0])]
        Q = spline(rows, per=8) if len(rows) > 2 else rows
        o, k = self.o, self.k
        def f(P):
            q = (P - o) / k; t = q[:, axis]
            S = np.stack([np.interp(t, Q[:, 0], Q[:, i]) for i in (1, 2, 3)], 1); D = np.stack([np.interp(t, Q[:, 0], Q[:, i]) for i in (4, 5, 6)], 1)
            return (q * S + D) * k + o
        return self.add(f)

    def __call__(self, P):
        P = np.asarray(P, float); sh = P.shape; P = P.reshape(-1, 3)
        for f in self.ops: P = f(P)
        return P.reshape(sh)


def rbf(src, dst, smooth_=0.0):
    """Thin-plate warp carrying control points src onto dst."""
    from scipy.interpolate import RBFInterpolator
    src, dst = A(src), A(dst); f = RBFInterpolator(src, dst - src, kernel='thin_plate_spline', smoothing=smooth_)
    return lambda P: P + f(P)


# ------------------------------------------------------------------ subdivision
def subdivide(Q):
    """One Catmull-Clark step over quads Q. Returns (S, Q2): S maps old vertex values to new ones."""
    used, inv = np.unique(Q, return_inverse=True); Q = inv.reshape(-1, 4)
    nv, nf = len(used), len(Q)
    E = np.stack([Q, np.roll(Q, -1, 1)], -1).reshape(-1, 2); Es = np.sort(E, 1)
    ue, ei = np.unique(Es, axis=0, return_inverse=True); ei = ei.ravel(); ne = len(ue)
    fid = np.repeat(np.arange(nf), 4)
    cnt = np.bincount(ei, minlength=ne); bnd = cnt != 2
    rows, cols, vals = [], [], []
    def put(r, c, v): rows.append(np.asarray(r)); cols.append(np.asarray(c)); vals.append(np.broadcast_to(np.asarray(v, float), np.shape(r)))
    # face points
    fo = nv; eo = nv + nf
    put(fo + fid, Q.ravel(), 0.25)
    # edge points
    inner = ~bnd[ei]
    put(np.repeat(eo + ei[inner], 4), Q[fid[inner]].ravel(), 0.0625)
    put(np.repeat(eo + np.arange(ne), 2), ue.ravel(), np.repeat(np.where(bnd, 0.5, 0.25), 2))
    # vertex points
    val = np.bincount(ue.ravel(), minlength=nv); fval = np.bincount(Q.ravel(), minlength=nv)
    onb = np.zeros(nv, bool); onb[ue[bnd].ravel()] = True
    n = np.maximum(val, 3).astype(float); w = (~onb).astype(float)
    put(np.arange(nv), np.arange(nv), np.where(onb, 0.75, (n - 3) / n))
    a, b = ue[:, 0], ue[:, 1]
    for x, y in ((a, b), (b, a)):
        put(x, y, np.where(onb[x], np.where(bnd, 0.125, 0), 2 / n[x] ** 2))
    for k in range(4):
        x = Q[:, k]
        for j in range(4): put(x, Q[:, j], w[x] * 0.25 / n[x] ** 2)
    S = sparse.coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (nv + nf + ne, nv)).tocsr()
    ei = ei.reshape(-1, 4); F = fo + np.arange(nf)
    Q2 = np.stack([np.stack([Q[:, k], eo + ei[:, k], F, eo + ei[:, (k - 1) % 4]], 1) for k in range(4)], 1).reshape(-1, 4)
    return used, S, Q2


def subdivide_linear(Q):
    """Same layout as subdivide() with linear interpolation (for UVs)."""
    used, inv = np.unique(Q, return_inverse=True); Q = inv.reshape(-1, 4); nv, nf = len(used), len(Q)
    E = np.stack([Q, np.roll(Q, -1, 1)], -1).reshape(-1, 2); ue, ei = np.unique(np.sort(E, 1), axis=0, return_inverse=True); ei = ei.ravel(); ne = len(ue)
    r = np.concatenate([np.arange(nv), nv + np.repeat(np.arange(nf), 4), np.repeat(nv + nf + np.arange(ne), 2)])
    c = np.concatenate([np.arange(nv), Q.ravel(), ue.ravel()])
    v = np.concatenate([np.ones(nv), np.full(nf * 4, 0.25), np.full(ne * 2, 0.5)])
    S = sparse.coo_matrix((v, (r, c)), (nv + nf + ne, nv)).tocsr()
    ei = ei.reshape(-1, 4); F = nv + np.arange(nf)
    return used, S, np.stack([np.stack([Q[:, k], nv + nf + ei[:, k], F, nv + nf + ei[:, (k - 1) % 4]], 1) for k in range(4)], 1).reshape(-1, 4)


def qtri(Q): return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
