# Modelling library. Game space: x right, y up, z toward the viewer; yaw 0 faces +z and turns toward +x.
# Primitives are generated directly with clean UVs (in metres) and weighted normals; booleans,
# subdivision and cloth go through Blender (see bl.py).
import math, random, contextlib
import numpy as np
from common import hexc

TAU = math.tau; PI = math.pi
N_, S_, E_, W_ = PI, 0.0, PI / 2, -PI / 2


def A(v): return np.asarray(v, np.float64)
def norm(v):
    v = A(v); l = np.linalg.norm(v, axis=-1, keepdims=True); return v / np.maximum(l, 1e-12)

# ------------------------------------------------------------------ transforms
def T(x=0, y=0, z=0):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m
def Ry(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[0, 0], m[0, 2], m[2, 0], m[2, 2] = c, s, -s, c; return m
def Rx(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[1, 1], m[1, 2], m[2, 1], m[2, 2] = c, -s, s, c; return m
def Rz(a):
    c, s = math.cos(a), math.sin(a); m = np.eye(4); m[0, 0], m[0, 1], m[1, 0], m[1, 1] = c, -s, s, c; return m
def Sc(x, y=None, z=None):
    if y is None: y = z = x
    return np.diag([x, y, z, 1.0])
def xf(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    m = T(x, y, z)
    if ry: m = m @ Ry(ry)
    if rx: m = m @ Rx(rx)
    if rz: m = m @ Rz(rz)
    if isinstance(s, (tuple, list, np.ndarray)): m = m @ Sc(*s)
    elif s != 1: m = m @ Sc(s)
    return m
def align(a, b, up=(0, 1, 0)):
    """Frame at a whose +z points to b."""
    a, b = A(a), A(b); z = norm(b - a); up = A(up)
    if abs(z @ up) > 0.99: up = A((1, 0, 0)) if abs(z[0]) < 0.9 else A((0, 0, 1))
    x = norm(np.cross(up, z)); y = np.cross(z, x)
    m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, a; return m
def tp(m, p): p = A(p); return p @ m[:3, :3].T + m[:3, 3]
def td(m, d): return A(d) @ m[:3, :3].T

# ------------------------------------------------------------------ surfaces
MODES = {'std': 0, 'floor': 1, 'wet': 2, 'cloth': 3, 'win': 4, 'emit': 5, 'sand': 6, 'facade': 7, 'screen': 8, 'glass': 9, 'cut': 10, 'leaf': 11,
         'decal': 12, 'water': 13, 'add': 14, 'back': 15, 'mirror': 16, 'flick': 17, 'sky': 18, 'hide': 19, 'grime': 20, 'terrain': 21, 'pulse': 22, 'tri': 24, 'wax': 25}

class Mat:
    """A surface: texture layer `tex`, tint, roughness, metalness, emission and shading mode.
    r=None keeps the layer's own roughness. e is emitted radiance. sc scales the texture tile.
    x, y, z: extra 0..1 parameters. Opaque: x = translucency, y = edge wear (0.5 default), z = bare metal under worn paint."""
    __slots__ = ('tex', 'c', 'r', 'm', 'e', 'mode', 's', 'rot', 'lit', 'x', 'y', 'z', 'key', 'cast', 'uv')
    def __init__(s, tex='paint', c='#ffffff', r=None, m=None, e=0.0, mode=None, sc=1.0, rot=0, lit=None, x=None, cast=True, uv='tile', y=None, z=None):
        s.tex, s.c, s.r, s.m, s.e, s.mode, s.s, s.rot, s.lit, s.cast, s.uv = tex, hexc(c) if c is not None else (1, 1, 1), r, m, float(e), mode, sc, rot, lit, cast, uv
        s.x, s.y, s.z = x, y, z
        s.key = (tex, tuple(round(v, 3) for v in s.c), r, m, round(s.e, 3), mode, sc, rot, lit, x, y, z, cast, uv)
    def but(s, **k):
        d = dict(tex=s.tex, c=s.c, r=s.r, m=s.m, e=s.e, mode=s.mode, sc=s.s, rot=s.rot, lit=s.lit, x=s.x, y=s.y, z=s.z, cast=s.cast, uv=s.uv); d.update(k); return Mat(**d)
    def t(s, c): return s.but(c=c)
    def k(s, f): return s.but(c=tuple(min(1, v * f) for v in s.c))
    def __call__(s, c=None, **k):
        if c is not None: k['c'] = c
        return s.but(**k)

def paint(c, r=0.5, m=0.0, **k): return Mat('paint', c, r, m, **k)
def painted(c, r=0.45, wear=0.6, **k): return Mat('paint', c, r, 0.0, y=wear, z=1.0, **k)   # painted metal that chips to bare steel
def plastic(c, r=0.4, **k): return Mat('plastic', c, r, 0, **k)
def metal(c='#b8bcc0', r=0.35, **k): return Mat('brushed', c, r, 1.0, **k)
def chrome(c='#e0e2e6', r=0.08, **k): return Mat('plain', c, r, 1.0, **k)
def brass(c='#c8a050', r=0.3, **k): return Mat('brushed', c, r, 1.0, **k)
def rubber(c='#1c1c1e', r=0.8, **k): return Mat('rubber', c, r, 0, **k)
def rock(tex, c='#808080', **k):
    """A surface projected from three sides in world space, for sculpted forms."""
    return Mat(tex, c, mode='tri', **k)
def wax(c='#e8d8b8', e=1.5, **k):
    """Candle wax lit from within; v runs 0 at the foot to 1 at the flame."""
    return Mat('plain', c, 0.45, 0, e=e, mode='wax', uv='keep', cast=False, **k)
def glow(c, e=4.0, **k): return Mat('plain', c, 0.5, 0, e=e, mode='emit', **k)
def glass(c='#a0b0b8', a=0.25, r=0.05, **k): return Mat('plain', c, r, 0, mode='glass', x=a, **k)
def cloth(c, tex='fabric', **k): return Mat(tex, c, mode='cloth', **k)
def leather(c, **k): return Mat('leather', c, **k)
def wood(c='#8a6040', **k): return Mat('wood', c, **k)
def enamel(c, **k): return Mat('enamel', c, y=0.7, z=1.0, **k)
def steel(c='#9a9ea4', r=0.4, **k): return Mat('scuffed', c, r, 1.0, **k)
def iron(c='#2a2b2e', r=0.5, **k): return Mat('scuffed', c, r, 0.8, **k)
def ceramic(c='#e8e6e0', **k): return Mat('ceramic', c, **k)
def gold(c='#d8b060', r=0.25, **k): return Mat('brushed', c, r, 1.0, **k)
def mirror(c='#d0d4d8', **k): return Mat('plain', c, 0.04, 1.0, mode='mirror', **k)
def water(c='#0a1a20', wave=0.3, scale=1.0, foam=0.0, e=0.0, **k): return Mat('plain', c, wave, foam, e=e, mode='water', x=max(0, min(1, (scale - 0.25) / 4)), **k)
def lampglow(c, e=4.0):
    """A glowing surface whose light is supplied by an explicit lamp."""
    return Mat('plain', c, 0.5, 0, e=e, mode='emit', z=1.0)
_mc = {}
def M(t, c='#ffffff', **k):
    if isinstance(t, Mat): return t
    if t.startswith('#'): return paint(t, **k)
    return Mat(t, c, **k)

# ------------------------------------------------------------------ raw meshes
class Mesh:
    __slots__ = ('P', 'N', 'UV', 'I', 'C')
    def __init__(s, P, N, UV, I, C=None):
        s.P, s.N, s.UV, s.I, s.C = A(P).reshape(-1, 3), A(N).reshape(-1, 3), A(UV).reshape(-1, 2), np.asarray(I, np.int32).reshape(-1, 3), C
    def copy(s): return Mesh(s.P.copy(), s.N.copy(), s.UV.copy(), s.I.copy(), None if s.C is None else s.C.copy())
    def xf(s, m):
        R = m[:3, :3]; P = s.P @ R.T + m[:3, 3]
        det = np.linalg.det(R)
        sc = np.linalg.norm(R, axis=0)
        Nn = s.N @ R.T if np.allclose(sc, sc[0], rtol=1e-4) else s.N @ np.linalg.inv(R)
        return Mesh(P, norm(Nn), s.UV, s.I[:, ::-1] if det < 0 else s.I, s.C)
    def flip(s): return Mesh(s.P, -s.N, s.UV, s.I[:, ::-1], s.C)
    def bounds(s): return s.P.min(0), s.P.max(0)
    def area(s):
        a, b, c = s.P[s.I[:, 0]], s.P[s.I[:, 1]], s.P[s.I[:, 2]]; return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1).sum()

def join(ms):
    ms = [m for m in ms if m is not None and len(m.I)]
    if not ms: return Mesh(np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 2)), np.zeros((0, 3)))
    if len(ms) == 1: return ms[0]
    off = np.cumsum([0] + [len(m.P) for m in ms[:-1]])
    C = None
    if any(m.C is not None for m in ms): C = np.concatenate([m.C if m.C is not None else np.ones((len(m.P), 3)) for m in ms])
    return Mesh(np.concatenate([m.P for m in ms]), np.concatenate([m.N for m in ms]), np.concatenate([m.UV for m in ms]), np.concatenate([m.I + o for m, o in zip(ms, off)]), C)

def grid_idx(nu, nv, wrap_u=False, wrap_v=False):
    """Triangles for a grid indexed [v][u]; front face where u x v points."""
    cu, cv = nu if wrap_u else nu - 1, nv if wrap_v else nv - 1
    j, i = np.meshgrid(np.arange(cv), np.arange(cu), indexing='ij')
    i1, j1 = (i + 1) % nu, (j + 1) % nv
    a, b, c, d = j * nu + i, j * nu + i1, j1 * nu + i1, j1 * nu + i
    return np.stack([a, b, c, a, c, d], -1).reshape(-1, 3)

def vnormals(P, I):
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; fn = np.cross(b - a, c - a); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, I[:, k], fn)
    return norm(N)

def grid(P, UV=None, N=None, wrap_u=False, wrap_v=False, flip=False):
    """P[v][u] -> smooth mesh."""
    P = A(P); nv, nu = P.shape[:2]
    if UV is None:
        du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])
        dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
        UV = np.stack(np.meshgrid(du, dv), -1)
    I = grid_idx(nu, nv, wrap_u, wrap_v)
    if flip: I = I[:, ::-1]
    Pf = P.reshape(-1, 3)
    if N is None:
        N = vnormals(Pf, I).reshape(nv, nu, 3)
        if not wrap_u and np.allclose(P[:, 0], P[:, -1], atol=1e-6): n = norm(N[:, 0] + N[:, -1]); N[:, 0] = n; N[:, -1] = n
        if not wrap_v and np.allclose(P[0], P[-1], atol=1e-6): n = norm(N[0] + N[-1]); N[0] = n; N[-1] = n
    return Mesh(Pf, A(N).reshape(-1, 3), A(UV).reshape(-1, 2), I)

def boxuv(P, N):
    """Planar projection along the dominant axis, in metres."""
    ax = np.abs(N).argmax(1); UV = np.zeros((len(P), 2))
    sg = np.sign(N[np.arange(len(P)), ax]) + 1e-9
    m = ax == 0; UV[m] = np.stack([-P[m, 2] * np.sign(sg[m]), P[m, 1]], 1)
    m = ax == 1; UV[m] = np.stack([P[m, 0], -P[m, 2] * np.sign(sg[m])], 1)
    m = ax == 2; UV[m] = np.stack([P[m, 0] * np.sign(sg[m]), P[m, 1]], 1)
    return UV

def weld(P, tol=1e-5):
    q = np.round(A(P) / tol).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return idx, inv.ravel()

def soup(P, I, angle=40, UV=None, weighted=True):
    """Indexed triangles -> mesh with smoothing split at `angle` degrees and box UVs."""
    P = A(P); I = np.asarray(I, np.int64).reshape(-1, 3)
    if UV is None:
        idx, inv = weld(P); P = P[idx]; I = inv[I]
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1)
    keep = ar > 1e-12; I, fn, ar = I[keep], fn[keep], ar[keep]; fn = fn / ar[:, None]
    if UV is not None: _, wid = weld(P)
    else: wid = np.arange(len(P))
    # corner normals: average of incident faces within the angle
    cv = wid[I].ravel(); cf = np.repeat(np.arange(len(I)), 3)
    order = np.argsort(cv, kind='stable'); sv = cv[order]
    start = np.r_[0, np.nonzero(np.diff(sv))[0] + 1]; cnt = np.diff(np.r_[start, len(sv)])
    cn = np.zeros((len(cv), 3)); cosA = math.cos(math.radians(angle))
    w = ar ** 1.5 if weighted else ar
    grp = np.repeat(np.arange(len(start)), cnt); gs = start[grp]; gc = cnt[grp]
    for k in range(int(gc.max()) if len(gc) else 0):
        m = gc > k; o = order[m]; f2 = cf[order[gs[m] + k]]; f1 = cf[o]
        ok = (fn[f1] * fn[f2]).sum(1) > cosA
        cn[o[ok]] += fn[f2[ok]] * w[f2[ok], None]
    cn = norm(cn); cp = P[I.ravel()]
    if UV is None:
        ax = np.abs(fn).argmax(1); dom = np.zeros_like(fn); dom[np.arange(len(fn)), ax] = np.sign(fn[np.arange(len(fn)), ax])
        cuv = boxuv(cp, np.repeat(dom, 3, 0))
    else: cuv = A(UV)[I.ravel()]
    return dedup(cp, cn, cuv)

def dedup(P, N, UV, C=None):
    key = np.concatenate([np.round(P * 2e4), np.round(N * 200), np.round(UV * 2e3)], 1).astype(np.int64)
    _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return Mesh(P[idx], N[idx], UV[idx], inv.ravel().reshape(-1, 3), None if C is None else C[idx])

# ------------------------------------------------------------------ primitives
def quad(o, u, v, nu=1, nv=1, uv=None):
    """Parallelogram from corner o along u and v; faces cross(u, v). uv=(u0,v0,u1,v1) or metres."""
    o, u, v = A(o), A(u), A(v); n = norm(np.cross(u, v))
    s, t = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    P = o + s[..., None] * u + t[..., None] * v
    if uv is None: UV = np.stack([s * np.linalg.norm(u), t * np.linalg.norm(v)], -1)
    else: UV = np.stack([uv[0] + s * (uv[2] - uv[0]), uv[1] + t * (uv[3] - uv[1])], -1)
    return Mesh(P.reshape(-1, 3), np.tile(n, (P.size // 3, 1)), UV.reshape(-1, 2), grid_idx(nu + 1, nv + 1))

FACES = {'x': (0, -1), 'X': (0, 1), 'y': (1, -1), 'Y': (1, 1), 'z': (2, -1), 'Z': (2, 1)}
# per face: (u axis, u sign, v axis, v sign) so that u x v = outward normal and v is up on the sides
FUV = {'X': (2, -1, 1, 1), 'x': (2, 1, 1, 1), 'Y': (0, 1, 2, -1), 'y': (0, 1, 2, 1), 'Z': (0, 1, 1, 1), 'z': (0, -1, 1, 1)}

def _axis_samples(h, r, seg, inner=1):
    """Offsets along one axis of a rounded box face: list of (coord on the inner box, direction component)."""
    c = h - r
    if r <= 0: return [(x, 0.0) for x in np.linspace(-h, h, inner + 1)]
    # half of the rounding belongs to each face
    angs = [math.pi / 4 * (1 - k / seg) for k in range(seg)]
    lo = [(-c, -math.tan(a)) for a in angs]; hi = [(c, math.tan(a)) for a in angs[::-1]]
    mid = [(x, 0.0) for x in np.linspace(-c, c, inner + 1)] if c > 1e-6 else [(0.0, 0.0)]
    return lo + mid + hi

_boxcache = {}
def rbox(w, h, d, r=0.0, seg=1, skip='', sub=0.0, hard=False):
    """Box centred on the origin with rounded edges. seg=1 gives a chamfer shaded as a round."""
    key = (round(w, 5), round(h, 5), round(d, 5), round(r, 5), seg, skip, sub, hard)
    if key in _boxcache: return _boxcache[key]
    H = np.array([w, h, d]) / 2; r = min(r, H.min() * 0.98)
    Ps, Ns, Us, Is = [], [], [], []; off = 0
    for f, (ax, sg) in FACES.items():
        if f in skip: continue
        ua, us, va, vs = FUV[f]
        def samp(a):
            inner = max(1, int(round(2 * H[a] / sub))) if sub else 1
            if r <= 0: return [(x, 0.0) for x in np.linspace(-H[a], H[a], inner + 1)]
            S = _axis_samples(H[a], r, seg, inner)
            # no rounding toward a skipped face
            lo_skip = 'xyz'[a] in skip; hi_skip = 'XYZ'[a] in skip
            if lo_skip: S = [(-H[a], 0.0)] + [q for q in S if q[1] >= 0][1:]
            if hi_skip: S = [q for q in S if q[1] <= 0][:-1] + [(H[a], 0.0)]
            return S
        su, sv = samp(ua), samp(va)
        if us < 0: su = su[::-1]
        if vs < 0: sv = sv[::-1]
        su, sv = np.array(su), np.array(sv)
        cu, du = np.meshgrid(su[:, 0], sv[:, 0])[0], np.meshgrid(su[:, 1], sv[:, 1])[0]
        cv, dv = np.meshgrid(su[:, 0], sv[:, 0])[1], np.meshgrid(su[:, 1], sv[:, 1])[1]
        shp = cu.shape; C = np.zeros(shp + (3,)); D = np.zeros(shp + (3,))
        C[..., ua] = cu; C[..., va] = cv; C[..., ax] = sg * (H[ax] - max(r, 0))
        D[..., ua] = du; D[..., va] = dv; D[..., ax] = sg
        D = norm(D); P = C + D * max(r, 0)
        UV = np.stack([P[..., ua] * us, P[..., va] * vs], -1)
        if r > 0:  # unfold the rounding a little so it is not stretched
            UV = np.stack([(cu + du * r) * us, (cv + dv * r) * vs], -1)
        Ps.append(P.reshape(-1, 3)); Ns.append(D.reshape(-1, 3)); Us.append(UV.reshape(-1, 2)); Is.append(grid_idx(shp[1], shp[0]) + off); off += cu.size
    m = Mesh(np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Us), np.concatenate(Is))
    if len(_boxcache) < 20000: _boxcache[key] = m
    return m

def cbox(w, h, d, r=0.01, skip=''):
    """Cheaper chamfered box: one chamfer strip per edge carrying the neighbours' normals."""
    key = ('c', round(w, 5), round(h, 5), round(d, 5), round(r, 5), skip)
    if key in _boxcache: return _boxcache[key]
    H = np.array([w, h, d]) / 2; r = min(r, H.min() * 0.9); c = H - r
    P, N, U, I = [], [], [], []
    vid = {}
    def vert(sx, sy, sz, ax):
        k = (sx, sy, sz, ax)
        if k in vid: return vid[k]
        s = np.array([sx, sy, sz], float); p = s * c; p[ax] = s[ax] * H[ax]; n = np.zeros(3); n[ax] = s[ax]
        vid[k] = len(P); P.append(p); N.append(n); return vid[k]
    def face(vs):
        a, b, cc = P[vs[0]], P[vs[1]], P[vs[2]]
        if np.cross(b - a, cc - a) @ (a + b + cc) < 0: vs = vs[::-1]
        for i in range(1, len(vs) - 1): I.append((vs[0], vs[i], vs[i + 1]))
    S = (-1, 1)
    for ax in range(3):
        for sg in S:
            if ('xyz' if sg < 0 else 'XYZ')[ax] in skip: continue
            o = [i for i in range(3) if i != ax]; q = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = [0, 0, 0]; s[ax] = sg; s[o[0]] = i; s[o[1]] = j; q.append(vert(*s, ax))
            face(q)
    for ax in range(3):  # edges parallel to ax
        a, b = [i for i in range(3) if i != ax]
        for i in S:
            for j in S:
                fa = ('xyz' if i < 0 else 'XYZ')[a]; fb = ('xyz' if j < 0 else 'XYZ')[b]
                if fa in skip or fb in skip: continue
                def V(t, k):
                    s = [0, 0, 0]; s[ax] = t; s[a] = i; s[b] = j; return vert(*s, k)
                face([V(-1, a), V(1, a), V(1, b), V(-1, b)])
    for i in S:
        for j in S:
            for k in S:
                if any(('xyz' if s < 0 else 'XYZ')[a] in skip for a, s in enumerate((i, j, k))): continue
                face([vert(i, j, k, 0), vert(i, j, k, 1), vert(i, j, k, 2)])
    P, N = np.array(P), np.array(N)
    m = Mesh(P, N, boxuv(P, N), np.array(I))
    if len(_boxcache) < 20000: _boxcache[key] = m
    return m

def _prof_normals(pr, closed=False, angle=50):
    """Split a 2D polyline at creases. Returns list of (points, normals) runs."""
    pr = A(pr)
    if closed and not np.allclose(pr[0], pr[-1]): pr = np.vstack([pr, pr[:1]])
    keep = np.r_[True, np.linalg.norm(np.diff(pr, axis=0), axis=1) > 1e-9]; pr = pr[keep]
    d = norm(np.diff(pr, axis=0)); n = np.stack([d[:, 1], -d[:, 0]], 1)  # right of travel
    cosA = math.cos(math.radians(angle)); runs = []; cur = [0]
    seglen = np.linalg.norm(np.diff(pr, axis=0), axis=1)
    for i in range(1, len(d)):
        cur.append(i)
        if d[i - 1] @ d[i] < cosA: runs.append(cur); cur = [i]
    cur.append(len(d)); runs.append(cur)
    out = []
    for run in runs:
        pts = pr[run]; ns = []
        for k, i in enumerate(run):
            acc = np.zeros(2)
            if k > 0: acc += n[i - 1] * seglen[i - 1]
            if k < len(run) - 1: acc += n[i] * seglen[i]
            if closed and k == 0 and i == 0 and d[-1] @ d[0] >= cosA: acc += n[-1] * seglen[-1]
            if closed and i == len(d) and d[-1] @ d[0] >= cosA: acc += n[0] * seglen[0]
            ns.append(acc)
        out.append((pts, norm(np.array(ns)), run[0]))
    return out, np.r_[0, np.cumsum(seglen)]

def lathe(prof, n=24, a0=0.0, a1=TAU, angle=50, inside=False, uvfit=False):
    """Revolve [(r, y)] about y. Travelling upward puts the outside on +r."""
    runs, L = _prof_normals(prof, angle=angle); ms = []
    th = np.linspace(a0, a1, n + 1); cs, sn = np.cos(th), np.sin(th)
    rmax = max(p[0] for p in prof)
    for pts, ns, i0 in runs:
        r, y = pts[:, 0:1], pts[:, 1:2]
        P = np.stack([r * sn, np.broadcast_to(y, (len(r), n + 1)), r * cs], -1)
        N = np.stack([ns[:, 0:1] * sn, np.broadcast_to(ns[:, 1:2], (len(r), n + 1)), ns[:, 0:1] * cs], -1)
        if uvfit: u = (th - a0) / (a1 - a0); v = L[i0:i0 + len(r)] / L[-1]
        else: u = th * max(rmax, 0.02); v = L[i0:i0 + len(r)]
        UV = np.stack(np.meshgrid(u, v), -1)
        m = Mesh(P.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), grid_idx(n + 1, len(r)))
        ms.append(m.flip() if inside else m)
    return join(ms)

def cyl(r, h, n=16, r2=None, bev=0.0, caps='tb', y0=0.0):
    r2 = r if r2 is None else r2; b = min(bev, h / 2.2, r / 2.2, max(r2, 1e-4) / 2.2)
    pr = []
    if 'b' in caps: pr.append((0, y0))
    if b > 0:
        pr += [(r - b, y0), (r - b * 0.3, y0 + b * 0.3), (r, y0 + b), (r2, y0 + h - b), (r2 - b * 0.3, y0 + h - b * 0.3), (r2 - b, y0 + h)]
    else: pr += [(r, y0), (r2, y0 + h)]
    if 't' in caps and r2 > 1e-6: pr.append((0, y0 + h))
    return lathe(pr, n, angle=50 if b > 0 else 30)

def sphere(r, n=16, m=None, sy=1.0, t0=-PI / 2, t1=PI / 2):
    m = m or max(4, n // 2); t = np.linspace(t0, t1, m + 1)
    g = lathe([(max(0, r * math.cos(a)), r * math.sin(a)) for a in t], n, angle=80)
    if sy != 1: g = g.xf(Sc(1, sy, 1))
    return g

def torus(R, r, n=24, m=8, a0=0.0, a1=TAU):
    pr = [(R + r * math.cos(a), r * math.sin(a)) for a in np.linspace(-PI, PI, m + 1)]
    return lathe(pr, n, a0, a1, angle=80)

def disc(r, n=24, r0=0.0):
    return lathe([(r, 0), (r0, 0)], n)

# ------------------------------------------------------------------ 2D shapes
def area2(p): p = A(p); return 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
def ccw(p): p = A(p); return p if area2(p) > 0 else p[::-1]
def rrect(w, h, r=0.0, n=4, cx=0, cy=0):
    """Rounded rectangle centred at cx, cy, counter-clockwise."""
    r = min(r, w / 2, h / 2); hw, hh = w / 2, h / 2
    if r <= 1e-6: return A([(cx - hw, cy - hh), (cx + hw, cy - hh), (cx + hw, cy + hh), (cx - hw, cy + hh)])
    pts = []
    for (sx, sy, a) in ((1, -1, -PI / 2), (1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI)):
        for k in range(n + 1):
            t = a + PI / 2 * k / n; pts.append((cx + sx * (hw - r) + r * math.cos(t), cy + sy * (hh - r) + r * math.sin(t)))
    p = A(pts); keep = np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 1e-7; return p[keep]
def chamfer_rect(w, h, c, cx=0, cy=0):
    hw, hh = w / 2, h / 2
    return A([(cx - hw + c, cy - hh), (cx + hw - c, cy - hh), (cx + hw, cy - hh + c), (cx + hw, cy + hh - c), (cx + hw - c, cy + hh), (cx - hw + c, cy + hh), (cx - hw, cy + hh - c), (cx - hw, cy - hh + c)])
def circle(r, n=24, cx=0, cy=0, a0=0.0):
    t = a0 + np.arange(n) * TAU / n; return np.stack([cx + r * np.cos(t), cy + r * np.sin(t)], 1)
def arc(r, a0, a1, n=12, cx=0, cy=0):
    t = np.linspace(a0, a1, n + 1); return np.stack([cx + r * np.cos(t), cy + r * np.sin(t)], 1)
def fillet(pts, r, n=4, closed=True):
    """Round the corners of a polyline (2D or 3D)."""
    p = A(pts); out = []; k = len(p)
    for i in range(k):
        if not closed and i in (0, k - 1): out.append(p[i]); continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % k]
        rr = r[i] if isinstance(r, (list, tuple, np.ndarray)) else r
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); d = min(rr, la / 2, lc / 2)
        if d < 1e-6: out.append(b); continue
        p0, p1 = b + (a - b) / la * d, b + (c - b) / lc * d
        for j in range(n + 1):
            t = j / n; out.append((1 - t) ** 2 * p0 + 2 * t * (1 - t) * b + t * t * p1)
    return A(out)
def spline(pts, n=8, closed=False):
    """Catmull-Rom through the points."""
    p = A(pts); k = len(p)
    if closed: q = np.vstack([p[-1], p, p[0], p[1]]); segs = k
    else: q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); segs = k - 1
    t = np.linspace(0, 1, n, endpoint=False)[:, None]; out = []
    for i in range(segs):
        a, b, c, d = q[i:i + 4]
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(q[segs + 1][None]); return np.vstack(out)
def offset2(p, d, closed=True):
    """Offset a counter-clockwise polygon outward by d (mitred)."""
    p = A(p)
    e = np.roll(p, -1, 0) - p if closed else np.diff(p, axis=0); e = norm(e); n = np.stack([e[:, 1], -e[:, 0]], 1)
    if closed: n0, n1 = np.roll(n, 1, 0), n
    else: n0, n1 = np.vstack([n[:1], n]), np.vstack([n, n[-1:]])
    m = norm(n0 + n1); k = 1 / np.maximum((m * n1).sum(1), 0.35)
    return p + m * (k * d)[:, None]
def tri2(p, holes=()):
    import mapbox_earcut as ec
    rings = [A(p)] + [A(h) for h in holes]; V = np.vstack(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    I = np.asarray(ec.triangulate_float64(V, ends), np.int64).reshape(-1, 3)
    if len(I):
        a, b, c = V[I[:, 0]], V[I[:, 1]], V[I[:, 2]]
        s = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); I[s < 0] = I[s < 0][:, ::-1]
    return V, I

def cap(p, z=0.0, holes=(), down=False):
    V, I = tri2(p, holes); P = np.c_[V, np.full(len(V), z)]
    m = Mesh(P, np.tile([0, 0, 1.0], (len(V), 1)), V.copy(), I)
    return m.flip() if down else m

def _wall(p, rings, closed=True, angle=40):
    """Side wall of polygon p through rings [(inset, z)]. Outward for ccw p."""
    p = A(p); k = len(p)
    idx = list(range(k)) + ([0] if closed else [])
    q = p[idx]; e = np.diff(q, axis=0); L = np.linalg.norm(e, axis=1); e = e / np.maximum(L, 1e-12)[:, None]
    en = np.stack([e[:, 1], -e[:, 0]], 1); cosA = math.cos(math.radians(angle))
    R = [offset2(p, -ins, closed)[idx] if ins else q for ins, _ in rings]
    # profile normals in (out, z)
    pr = A([(-ins, z) for ins, z in rings]); pd = norm(np.diff(pr, axis=0)); pn = np.stack([pd[:, 1], -pd[:, 0]], 1)
    acc = np.r_[0, np.cumsum(L)]; vacc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]
    ne = len(e); Ps, Ns, Us, Is = [], [], [], []; off = 0
    # group edges into smooth runs
    runs, cur = [], [0]
    for i in range(1, ne):
        if e[i - 1] @ e[i] < cosA: runs.append(cur); cur = [i]
        else: cur.append(i)
    runs.append(cur)
    wrap = closed and len(runs) and e[-1] @ e[0] >= cosA
    nr = len(pd); pruns, cur = [], [0]
    for i in range(1, nr):
        if pd[i - 1] @ pd[i] < cosA: pruns.append(cur); cur = [i]
        else: cur.append(i)
    pruns.append(cur)
    for run in runs:
        vs = run + [run[-1] + 1]; vn = []
        for j, v in enumerate(vs):
            a = np.zeros(2)
            if j > 0: a += en[v - 1]
            elif wrap and v == 0: a += en[-1]
            if j < len(vs) - 1: a += en[v]
            elif wrap and v == ne: a += en[0]
            vn.append(a)
        vn = norm(np.array(vn))
        for pr_ in pruns:
            rows = pr_ + [pr_[-1] + 1]; P = np.zeros((len(rows), len(vs), 3)); N = np.zeros_like(P); U = np.zeros((len(rows), len(vs), 2))
            for j, r_ in enumerate(rows):
                a = np.zeros(2)
                if j > 0: a += pn[r_ - 1]
                if j < len(rows) - 1: a += pn[r_]
                a = norm(a)
                P[j, :, :2] = R[r_][vs]; P[j, :, 2] = rings[r_][1]
                N[j, :, :2] = vn * a[0]; N[j, :, 2] = a[1]
                U[j, :, 0] = acc[vs]; U[j, :, 1] = vacc[r_]
            Ps.append(P.reshape(-1, 3)); Ns.append(N.reshape(-1, 3)); Us.append(U.reshape(-1, 2)); Is.append(grid_idx(len(vs), len(rows)) + off); off += len(vs) * len(rows)
    return Mesh(np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Us), np.concatenate(Is))

def extrude(p, d, bev=0.0, seg=1, holes=(), caps='tb', z0=0.0, angle=40):
    """Extrude polygon p (in xy) from z0 to z0+d."""
    p = ccw(p); holes = [ccw(h)[::-1] for h in holes]
    bev = min(bev, d / 2.1)
    def rings():
        if bev <= 0: return [(0, z0), (0, z0 + d)]
        lo = [(bev * (1 - math.sin(a)), z0 + bev * (1 - math.cos(a))) for a in np.linspace(0, PI / 2, seg + 1)] if 'b' in caps else [(0, z0)]
        hi = [(bev * (1 - math.cos(a)), z0 + d - bev * (1 - math.sin(a))) for a in np.linspace(0, PI / 2, seg + 1)] if 't' in caps else [(0, z0 + d)]
        return lo + hi
    R = rings(); ms = [_wall(p, R, True, angle)] + [_wall(h, R, True, angle) for h in holes]
    ins = lambda q, i: offset2(q, -i) if i else q
    if 't' in caps: ms.append(cap(ins(p, R[-1][0]), z0 + d, [ins(h, R[-1][0]) for h in holes]))
    if 'b' in caps: ms.append(cap(ins(p, R[0][0]), z0, [ins(h, R[0][0]) for h in holes], True))
    return join(ms)

def slab(p, h, y0=0.0, **k):
    """Extrude a footprint given in (x, z) upward from y0."""
    p = A(p); q = np.c_[p[:, 0], -p[:, 1]]
    if 'holes' in k: k['holes'] = [np.c_[A(hh)[:, 0], -A(hh)[:, 1]] for hh in k['holes']]
    return extrude(q, h, z0=y0, **k).xf(Rx(-PI / 2))

def frames(path, up=(0, 1, 0), closed=False):
    """Parallel-transport frames along a path: tangents, sides, ups."""
    p = A(path); n = len(p)
    if closed:
        t = norm(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    else:
        e = norm(np.diff(p, axis=0)); t = norm(np.vstack([e[:1], e[:-1] + e[1:], e[-1:]]))
    up = A(up)
    if abs(t[0] @ up) > 0.98: up = A((1, 0, 0)) if abs(t[0][0]) < 0.9 else A((0, 0, 1))
    S = np.zeros_like(p); U = np.zeros_like(p)
    s = norm(np.cross(up, t[0]))
    for i in range(n):
        s = s - t[i] * (s @ t[i]); l = np.linalg.norm(s)
        s = s / l if l > 1e-8 else norm(np.cross(up, t[i]))
        S[i] = s; U[i] = np.cross(t[i], s)
    return t, S, U

def sweep(prof, path, closed=False, loop=False, up=(0, 1, 0), caps=True, angle=40, scale=None, fixed_up=False, miter=True):
    """Sweep 2D profile (x right, y up when looking back along the path) along a 3D path.
    closed: the profile is a closed shape. loop: the path is a loop."""
    prof = A(prof); path = A(path)
    if closed: prof = ccw(prof)
    if loop and not np.allclose(path[0], path[-1]): path = np.vstack([path, path[:1]])
    if fixed_up:
        e = norm(np.diff(path, axis=0)); t = norm(np.vstack([e[:1], e[:-1] + e[1:], e[-1:]]))
        if loop: t[0] = t[-1] = norm(e[0] + e[-1])
        S = norm(np.cross(A(up), t)); U = np.cross(t, S)
    else:
        t, S, U = frames(path[:-1] if loop else path, up, loop)
        if loop: t, S, U = (np.vstack([q, q[:1]]) for q in (t, S, U))
    K = np.ones(len(path))
    if miter and len(path) > 2:
        e = norm(np.diff(path, axis=0)); c = (t[1:-1] * e[1:]).sum(1); K[1:-1] = 1 / np.maximum(c, 0.5)
        if loop: K[0] = K[-1] = 1 / max(t[0] @ e[0], 0.5)
    sc = np.ones(len(path)) if scale is None else np.broadcast_to(A(scale), (len(path),))
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    runs, PL = _prof_normals(prof, closed, angle); ms = []
    # mitre only stretches across the bend; approximate by stretching the side axis for fixed_up
    for pts, ns, i0 in runs:
        kx = (K * sc)[:, None]; ky = (sc if fixed_up else K * sc)[:, None]
        P = path[:, None] + S[:, None] * (pts[None, :, 0] * kx)[..., None] + U[:, None] * (pts[None, :, 1] * ky)[..., None]
        N = S[:, None] * ns[None, :, 0:1] + U[:, None] * ns[None, :, 1:2]
        UV = np.stack(np.meshgrid(L, PL[i0:i0 + len(pts)], indexing='ij'), -1)
        # grid [path][prof]: u=prof, v=path -> cross(prof dir, path dir). For ccw prof seen from +t this faces out.
        ms.append(Mesh(P.reshape(-1, 3), norm(N.reshape(-1, 3)), UV.reshape(-1, 2), grid_idx(len(pts), len(path))))
    if closed and caps and not loop:
        for i, dn in ((0, True), (-1, False)):
            c = cap(prof, 0, (), dn); m = np.eye(4); m[:3, 0] = S[i] * sc[i]; m[:3, 1] = U[i] * sc[i]; m[:3, 2] = t[i]; m[:3, 3] = path[i]
            ms.append(c.xf(m))
    return join(ms)

def tube(path, r, n=8, caps=True, r2=None, loop=False):
    path = A(path); sc = None if r2 is None else np.linspace(1, r2 / r, len(path))
    if np.ndim(r): sc = A(r) / np.max(r); r = float(np.max(r))
    return sweep(circle(r, n), path, closed=True, loop=loop, caps=caps, angle=100, scale=sc, miter=True)

def catenary(a, b, sag, n=12):
    a, b = A(a), A(b); t = np.linspace(0, 1, n + 1)[:, None]; p = a + (b - a) * t; p[:, 1] -= sag * 4 * t[:, 0] * (1 - t[:, 0]); return p

def loft(sections, closed=True, caps=True, angle=60):
    """Skin a list of equally sized 3D rings."""
    S = A(sections)
    if closed: S = np.concatenate([S, S[:, :1]], 1)
    g = grid(S)
    ms = [g]
    if closed and caps:
        for i, sgn in ((0, -1), (-1, 1)):
            ring = S[i, :-1]; c = ring.mean(0)
            nrm = norm(np.cross(ring - c, np.roll(ring - c, -1, 0)).sum(0)) * sgn
            P = np.vstack([c, ring]); k = len(ring); I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
            if sgn < 0: I = I[:, ::-1]
            N = np.tile(nrm, (k + 1, 1)); ms.append(Mesh(P, N, boxuv(P, N), I))
    return join(ms)

def superellipsoid(w, h, d, e=0.3, e2=None, n=20, m=12):
    """Soft box centred on the origin; e near 0 is boxy, 1 is round."""
    e2 = e if e2 is None else e2
    f = lambda a, k: np.sign(a) * np.abs(a) ** k
    u, v = np.meshgrid(np.linspace(-PI, PI, n + 1), np.linspace(-PI / 2, PI / 2, m + 1))
    x = f(np.cos(v), e) * f(np.sin(u), e2); y = f(np.sin(v), e); z = f(np.cos(v), e) * f(np.cos(u), e2)
    return grid(np.stack([x * w / 2, y * h / 2, z * d / 2], -1))

def cushion(w, h, d, puff=0.3, n=5, r=None):
    """Upholstered block sitting on y=0, centred in x and z."""
    r = min(h * 0.45, w * 0.2, d * 0.2) if r is None else r
    m = rbox(w, h, d, r, 2, sub=max(max(w, d) / min(n, 6), 1e-3)).copy()
    P = m.P; fx = 1 - (P[:, 0] / (w / 2)) ** 2; fz = 1 - (P[:, 2] / (d / 2)) ** 2
    P[:, 1] += np.sign(P[:, 1]) * puff * h * 0.5 * np.clip(fx * fz, 0, 1) * (np.abs(P[:, 1]) / (h / 2))
    P[:, 1] += h / 2
    return resmooth(m)

def resmooth(m):
    idx, inv = weld(m.P, 1e-5); N = vnormals(m.P[idx], inv[m.I]); m.N = N[inv]; return m

def pillow(w, d, h, n=10):
    s, t = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    b = np.clip((1 - np.abs(s) ** 2.5) * (1 - np.abs(t) ** 2.5), 0, 1) ** 0.6
    x = s * w / 2 * (1 - 0.08 * (1 - t ** 2)); z = t * d / 2 * (1 - 0.08 * (1 - s ** 2))
    top = grid(np.stack([x, b * h / 2, z], -1), flip=True); bot = grid(np.stack([x, -b * h / 2, z], -1))
    return join([top, bot])

# ------------------------------------------------------------------ noise
def _hash(i, j, k, seed):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1442695041) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffff) / 65535.0
def noise3(p, seed=0):
    p = A(p); i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); x, y, z = i[..., 0], i[..., 1], i[..., 2]
    def L(a, b, t): return a + (b - a) * t
    c = lambda a, b, d: _hash(x + a, y + b, z + d, seed)
    return L(L(L(c(0, 0, 0), c(1, 0, 0), f[..., 0]), L(c(0, 1, 0), c(1, 1, 0), f[..., 0]), f[..., 1]), L(L(c(0, 0, 1), c(1, 0, 1), f[..., 0]), L(c(0, 1, 1), c(1, 1, 1), f[..., 0]), f[..., 1]), f[..., 2])
def fbm(p, oct=4, seed=0):
    p = A(p); s, a, tot = 0, 1.0, 0
    for o in range(oct): s = s + a * noise3(p, seed + o); tot += a; a *= 0.5; p = p * 2.03 + 17.1
    return s / tot
def noise2(x, z, seed=0, oct=4): return fbm(np.stack(np.broadcast_arrays(A(x), A(z), A(0.5)), -1), oct, seed)

def displace(m, amp, freq=4.0, seed=0, oct=3):
    m = m.copy(); idx, inv = weld(m.P, 1e-5); N = vnormals(m.P[idx], inv[m.I])
    d = (fbm(m.P[idx] * freq, oct, seed) - 0.5) * 2 * amp; m.P = m.P + (N * d[:, None])[inv]; return resmooth(m)

def drape(w, h, folds=8, depth=0.06, nx=None, ny=6, seed=0, flare=0.0):
    """Hanging curtain in xy, top edge at y=h, hanging to y=0."""
    nx = nx or folds * 6; u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    ph = fbm(np.stack([u * 3, v * 0.7, u * 0 + seed], -1), 2, seed) * 4
    z = np.sin(u * folds * TAU + ph) * depth * (0.6 + 0.4 * (1 - v)) + (fbm(np.stack([u * 9, v * 2, u * 0], -1), 2, seed + 5) - 0.5) * depth
    x = (u - 0.5) * w * (1 + flare * (1 - v))
    return grid(np.stack([x, v * h, z], -1), np.stack([u * w * 1.3, v * h], -1))

def subdivide(m, maxlen):
    """Split long edges (midpoint) until none exceeds maxlen. For vertex lighting on long pieces."""
    P, N, UV, I = m.P, m.N, m.UV, m.I
    for _ in range(8):
        a, b, c = I[:, 0], I[:, 1], I[:, 2]
        l = np.stack([np.linalg.norm(P[a] - P[b], axis=1), np.linalg.norm(P[b] - P[c], axis=1), np.linalg.norm(P[c] - P[a], axis=1)], 1)
        k = l.argmax(1); big = l.max(1) > maxlen
        if not big.any(): break
        J = I[big]; kk = k[big]; r = np.arange(len(J))
        i0, i1, i2 = J[r, kk], J[r, (kk + 1) % 3], J[r, (kk + 2) % 3]
        e = np.sort(np.stack([i0, i1], 1), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); mid = len(P) + inv.ravel()
        P = np.vstack([P, P[ue].mean(1)]); N = np.vstack([N, norm(N[ue].mean(1))]); UV = np.vstack([UV, UV[ue].mean(1)])
        I = np.vstack([I[~big], np.stack([i0, mid, i2], 1), np.stack([mid, i1, i2], 1)])
    return Mesh(P, N, UV, I)


# ------------------------------------------------------------------ builder
class Part:
    __slots__ = ('mesh', 'mat', 'lit', 'grp', 'lod', 'tag')
    def __init__(s, mesh, mat, lit=None, grp=None, lod=0, tag=None): s.mesh, s.mat, s.lit, s.grp, s.lod, s.tag = mesh, mat, lit, grp, lod, tag

class Geo:
    """Collects parts under a transform stack."""
    def __init__(s, seed=1):
        s.parts = []; s.M = np.eye(4); s.rng = random.Random(seed); s.lit = None; s.grp = None; s.lod = 0; s.bev = 0.008; s.uvoff = True
        s.insts = []; s.lights = []; s.marks = {}
    # -- frames
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, m=None):
        old = s.M; s.M = old @ (xf(x, y, z, ry, rx, rz, sc) if m is None else m)
        try: yield s
        finally: s.M = old
    @contextlib.contextmanager
    def mode(s, **k):
        old = {a: getattr(s, a) for a in k}
        for a, v in k.items(): setattr(s, a, v)
        try: yield s
        finally:
            for a, v in old.items(): setattr(s, a, v)
    def w(s, x=0, y=0, z=0):
        """Local point to world."""
        if isinstance(x, (tuple, list, np.ndarray)): return tp(s.M, x)
        return tp(s.M, (x, y, z))
    def wd(s, x=0, y=0, z=0):
        if isinstance(x, (tuple, list, np.ndarray)): return norm(td(s.M, x))
        return norm(td(s.M, (x, y, z)))
    def yaw(s): f = td(s.M, (0, 0, 1)); return math.atan2(f[0], f[2])
    def mark(s, k, x=0, y=0, z=0, *rest): s.marks[k] = [round(float(v), 4) for v in s.w(x, y, z)] + list(rest)

    def add(s, mat, mesh, m=None, lit=None):
        if mesh is None or not len(mesh.I): return s
        if isinstance(mat, str): mat = M(mat)
        W = s.M if m is None else s.M @ m
        g = mesh.xf(W)
        if mat.uv == 'tile':
            uv = g.UV / mat.s if mat.s != 1 else g.UV
            if mat.rot: uv = uv[:, ::-1] * (1, -1) if mat.rot == 90 else uv
            if s.uvoff and mat.uv == 'tile':
                o = W[:3, 3]; uv = uv + ((o[0] * 0.731 + o[2] * 0.377) % 1 * 3.1, (o[1] * 0.517 + o[0] * 0.113) % 1 * 2.3) if s.uvoff == 'rand' else uv
            g.UV = uv
        s.parts.append(Part(g, mat, lit or mat.lit or s.lit, s.grp, s.lod)); return s

    # -- boxes
    def box(s, mat, x0, y0, z0, x1, y1, z1, bev=None, seg=1, skip='', sub=0.0, lit=None, wuv=False):
        """Axis-aligned box between two corners."""
        x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
        w, h, d = x1 - x0, y1 - y0, z1 - z0
        if min(w, h, d) <= 1e-6: return s
        if bev is None: bev = min(s.bev, min(w, h, d) * 0.2) if min(w, h, d) > 0.012 else 0
        if bev <= 0 or sub: g = rbox(w, h, d, bev, seg, skip, sub)
        elif seg == 1 and not skip: g = cbox(w, h, d, bev)
        else: g = rbox(w, h, d, bev, seg, skip)
        c = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        if wuv or (bev <= 0):
            g = g.copy(); g.UV = boxuv(g.P + c, g.N)
        elif True:
            g = g.copy(); g.UV = g.UV + boxuv(np.tile(c, (len(g.P), 1)), g.N)
        return s.add(mat, g, T(*c), lit)
    def cb(s, mat, x, y, z, w, h, d, bev=None, **k):
        """Box centred in x and z, standing on y."""
        return s.box(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, bev, **k)
    def cc(s, mat, x, y, z, w, h, d, bev=None, **k):
        """Box centred on the point."""
        return s.box(mat, x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, bev, **k)
    def beam(s, mat, a, b, w, h=None, bev=None, up=(0, 1, 0)):
        h = w if h is None else h; L = np.linalg.norm(A(b) - A(a))
        with s.at(m=align(a, b, up)): s.cc(mat, 0, 0, L / 2, w, h, L, bev)
        return s

    # -- flats
    def quad(s, mat, o, u, v, **k): return s.add(mat, quad(o, u, v, **k))
    def floor(s, mat, x0, z0, x1, z1, y=0.0, uv=None, lit=None):
        g = quad((x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), uv=uv)
        if uv is None: g.UV = np.c_[g.P[:, 0], -g.P[:, 2]]
        return s.add(mat, g, lit=lit)
    def ceil(s, mat, x0, z0, x1, z1, y, lit=None):
        g = quad((x0, y, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0)); g.UV = np.c_[g.P[:, 0], g.P[:, 2]]; return s.add(mat, g, lit=lit)
    def panel(s, mat, x, y, z, w, h, ry=0.0, uv=(0, 0, 1, 1), two=False):
        """Upright rectangle centred at x,y,z facing ry. uv rect with v up."""
        g = quad((-w / 2, -h / 2, 0), (w, 0, 0), (0, h, 0), uv=uv if uv is not None else None)
        M = xf(x, y, z, ry); s.add(mat, g, M)
        if two: s.add(mat, g, M @ Ry(PI))
        return s
    def wallq(s, mat, x0, z0, x1, z1, y0, y1, lit=None):
        """Vertical quad from (x0,z0) to (x1,z1), seen from left to right by the viewer it faces."""
        g = quad((x0, y0, z0), (x1 - x0, 0, z1 - z0), (0, y1 - y0, 0)); g.UV = g.UV + (x0 + z0, y0); return s.add(mat, g, lit=lit)
    def poly(s, mat, p, y=0.0, holes=(), down=False, lit=None):
        """Horizontal polygon in (x, z)."""
        p = A(p); c = cap(np.c_[p[:, 0], -p[:, 1]], y, [np.c_[A(h)[:, 0], -A(h)[:, 1]] for h in holes], down)
        return s.add(mat, c, Rx(-PI / 2), lit)

    # -- round things
    def _ax(s, x, y, z, axis):
        return T(x, y, z) @ ({'y': np.eye(4), 'x': Rz(-PI / 2), 'z': Rx(PI / 2), '-y': Rx(PI), '-x': Rz(PI / 2), '-z': Rx(-PI / 2)}[axis])
    def cyl(s, mat, x, y, z, r, h, n=None, r2=None, bev=0.0, axis='y', caps='tb'):
        n = n or int(np.clip(r * 80, 8, 40)); return s.add(mat, cyl(r, h, n, r2, bev, caps), s._ax(x, y, z, axis))
    def lathe(s, mat, x, y, z, prof, n=24, axis='y', **k): return s.add(mat, lathe(prof, n, **k), s._ax(x, y, z, axis))
    def ball(s, mat, x, y, z, r, n=16, sy=1.0, sc=None):
        M = T(x, y, z)
        if sc: M = M @ Sc(*sc)
        return s.add(mat, sphere(r, n, sy=sy), M)
    def torus(s, mat, x, y, z, R, r, n=24, m=8, axis='y', **k): return s.add(mat, torus(R, r, n, m, **k), s._ax(x, y, z, axis))
    def rod(s, mat, a, b, r, n=None, r2=None, caps=True):
        n = n or (6 if r < 0.015 else 8 if r < 0.05 else 12); return s.add(mat, tube([a, b], r, n, caps, r2))
    def tube(s, mat, path, r, n=None, **k):
        rr = float(np.max(r)); n = n or (5 if rr < 0.01 else 6 if rr < 0.02 else 8 if rr < 0.06 else 12); return s.add(mat, tube(path, r, n, **k))
    def pipe(s, mat, pts, r, bend=None, n=None):
        """Pipe through corner points with rounded elbows."""
        return s.tube(mat, fillet(pts, bend or r * 2.5, 4, closed=False), r, n)
    def cable(s, mat, a, b, sag=0.3, r=0.01, n=10): return s.tube(mat, catenary(a, b, sag, n), r, 5, caps=False)

    # -- extrusions
    def ext(s, mat, p, d, x=0, y=0, z=0, axis='z', **k):
        """Extrude 2D outline p by d. axis 'z': p in (x,y). 'y': p in (x,-z)... use slab for footprints. 'x': p in (-z, y)."""
        g = extrude(p, d, **k)
        R = {'z': np.eye(4), 'y': Rx(-PI / 2), 'x': Ry(PI / 2)}[axis]
        return s.add(mat, g, T(x, y, z) @ R)
    def slab(s, mat, p, h, y0=0.0, **k): return s.add(mat, slab(p, h, y0, **k))
    def sweep(s, mat, prof, path, **k): return s.add(mat, sweep(prof, path, **k))
    def mould(s, mat, prof, path, y=0.0, loop=False, caps=True):
        """Run a moulding profile [(out, up)] along a floor path [(x,z)]. The profile sticks out on the left
        of someone walking the path, and its points run counter-clockwise in (out, up)."""
        P = [(q[0], y, q[1]) for q in path]; return s.add(mat, sweep(prof, P, closed=False, loop=loop, fixed_up=True, caps=False))
    def grid(s, mat, P, **k): return s.add(mat, grid(P, **k))
    def mesh(s, mat, V, F, angle=40):
        I = []
        for f in F:
            for i in range(1, len(f) - 1): I.append((f[0], f[i], f[i + 1]))
        return s.add(mat, soup(V, I, angle))

    def merge(s, o, m=None):
        W = s.M if m is None else s.M @ m
        for p in o.parts: s.parts.append(Part(p.mesh.xf(W), p.mat, p.lit or s.lit, p.grp or s.grp, max(p.lod, s.lod), p.tag))
        return s
    def tris(s): return sum(len(p.mesh.I) for p in s.parts)
    def bounds(s):
        P = np.concatenate([p.mesh.P for p in s.parts]); return P.min(0), P.max(0)

def lit(c, e=4.0, ch=1, mode='emit', x=None, auto=False, tex='plain', **k):
    """A glowing surface on runtime channel `ch` (0..7). Its light comes from an explicit lamp unless `auto`."""
    return Mat(tex, c, 0.5, 0, e=e, mode=mode, x=x, y=ch / 255, z=0.0 if auto else 1.0, **k)

def slice_long(m, maxlen, maxcuts=24):
    """Cut a mesh with planes across its longest axes so that vertex light can vary along it.
    Unlike edge splitting this leaves thin slivers alone."""
    lo, hi = m.bounds(); ext = hi - lo
    P, N, UV, I = m.P, m.N, m.UV, m.I
    for ax in np.argsort(-ext):
        k = min(maxcuts, int(math.ceil(ext[ax] / maxlen)))
        if k < 2: continue
        step = ext[ax] / k
        for c in range(1, k):
            d = P[:, ax] - (lo[ax] + c * step); d = np.where(np.abs(d) < 1e-5, 0, d)
            s = d[I]; cross = (s.min(1) < 0) & (s.max(1) > 0)
            if not cross.any(): continue
            keep, cut = I[~cross], I[cross]; out = []; newP, newN, newU = [], [], []; cache = {}
            def mid(a, b):
                key = (a, b) if a < b else (b, a)
                if key in cache: return cache[key]
                t = d[a] / (d[a] - d[b]); i = len(P) + len(newP); cache[key] = i
                newP.append(P[a] + (P[b] - P[a]) * t); newN.append(N[a] + (N[b] - N[a]) * t); newU.append(UV[a] + (UV[b] - UV[a]) * t); return i
            for tri in cut.tolist():
                sd = [d[v] for v in tri]
                # rotate so that the lone vertex comes first
                for r in range(3):
                    a, b, c2 = sd[r], sd[(r + 1) % 3], sd[(r + 2) % 3]
                    if a == 0 or (a * b < 0 and a * c2 < 0): break
                v0, v1, v2 = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
                if a == 0:
                    q = mid(v1, v2); out += [(v0, v1, q), (v0, q, v2)]
                else:
                    q1, q2 = mid(v0, v1), mid(v0, v2); out += [(v0, q1, q2), (q1, v1, v2), (q1, v2, q2)]
            P = np.vstack([P, newP]); N = np.vstack([N, norm(np.array(newN))]); UV = np.vstack([UV, newU]); I = np.vstack([keep, np.array(out, np.int32)])
    return Mesh(P, N, UV, I)
