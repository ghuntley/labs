"""Finer joinery on top of the modelling kit, and a runner that packs models for one area.
  from craft import *
  @model('group')
  def chair(m): ...
  build('rooms')        # blender -b --python script.py -- [group ...] [preview]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import area, bpy, bmesh
from mathutils import Vector

kit.NOAO |= {'pane', 'lamp'}
kit.SHARP |= {'pane'}
BRASS, IRON, WHITE, BLACK = '#b08d57', '#2a2a2c', '#e6e2d8', '#1c1c1e'


def _col(c): return hexc(c) if isinstance(c, str) else np.asarray(c, float)


def sweep(m, path, prof, mat='wood', col='#ffffff', closed=False, up=(0, 0, 1), caps=True, smooth=False, cols=None):
    """Runs a profile [(side, lift), ...] along a path with mitred corners. `lift` points along `up`;
    `side` points to the right of travel seen from `up`, so outward on an anticlockwise path."""
    P = np.asarray(path, float); pr = np.asarray(prof, float); up = norm(up)
    if closed: P = np.concatenate([P, P[:1]])
    n = len(P); D = norm(np.diff(P, axis=0)); S = norm(np.cross(D, up))
    side = np.zeros((n, 3)); k = np.ones(n)
    for i in range(n):
        a = S[i - 1] if i > 0 else (S[-1] if closed else S[0]); b = S[i] if i < n - 1 else (S[0] if closed else S[-1])
        s = norm(a + b); side[i] = s; k[i] = 1 / max(0.3, s @ a)
    G = P[:, None] + side[:, None] * (pr[None, :, :1] * k[:, None, None]) + up * pr[None, :, 1:]
    v, t, _ = geo.grid(G)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); Q = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
    sc = kit.SCALE.get(mat, 1.0); U = np.stack(np.meshgrid(L / sc, Q / sc, indexing='ij'), -1).reshape(-1, 2)
    # face away from the profile's middle
    mid = P[:, None] + side[:, None] * pr[:, 0].mean() + up * (pr[:, 1].min() - 1e-3 - np.ptp(pr[:, 1]) * 0.5)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    ref = v[t].mean(1) - np.repeat(mid, len(pr), 1).reshape(-1, 3)[t[:, 0]]
    if (fn * ref).sum() < 0: t = t[:, ::-1]
    m.raw((v, t, U), mat, col, uv='keep', smooth=smooth)
    if caps and not closed:
        for i, sg in ((0, -1), (n - 1, 1)):
            ring = G[i]; c = ring.mean(0); cv = np.concatenate([[c], ring]); j = np.arange(len(pr))
            ct = np.stack([np.zeros(len(pr), int), 1 + j, 1 + (j + 1) % len(pr)], 1)
            f = np.cross(cv[ct[:, 1]] - cv[ct[:, 0]], cv[ct[:, 2]] - cv[ct[:, 0]])
            if (f @ D[i if i == 0 else -1]).sum() * sg < 0: ct = ct[:, ::-1]
            m.raw((cv, ct, np.zeros((len(cv), 2))), mat, col, smooth=False)
    return m


def frame(m, c, w, h, prof, mat='wood', col='#ffffff', rot=(0, 0, 0), smooth=False):
    """A mitred rectangular frame facing +z. The profile runs outward from the w x h opening: [(out, depth), ...]."""
    x, y = w / 2, h / 2
    with m(c, rot): sweep(m, [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], prof, mat, col, closed=True, smooth=smooth)


def bar(m, a, b, prof, mat='wood', col='#ffffff', up=(0, 0, 1), smooth=False):
    return sweep(m, [a, b], prof, mat, col, up=up, smooth=smooth)


def mould(w, d, kind='ogee'):
    """Stock moulding profiles, `w` wide and `d` deep."""
    T = {'ogee': [(0, 0), (0, .45), (.08, .55), (.14, .5), (.3, .55), (.5, .85), (.62, 1), (.8, 1), (.86, .8), (1, .7), (1, 0)],
         'step': [(0, 0), (0, .5), (.25, .5), (.25, .8), (.6, .8), (.6, 1), (1, 1), (1, 0)],
         'round': [(0, 0), (0, .6), (.1, .85), (.25, 1), (.75, 1), (.9, .85), (1, .6), (1, 0)],
         'cove': [(0, 0), (0, .3), (.2, .35), (.45, .5), (.65, .72), (.75, 1), (1, 1), (1, 0)],
         'flat': [(0, 0), (0, .9), (.06, 1), (.94, 1), (1, .9), (1, 0)],
         'bead': [(-.5, 0), (-.5, .6), (-.3, .95), (0, 1), (.3, .95), (.5, .6), (.5, 0)]}[kind]
    return [(a * w, b * d) for a, b in T]


def soft(m, c, size, mat='linen', col='#ffffff', r=0.05, puff=0.0, rot=(0, 0, 0), n=4, seed=0, wrinkle=0.0, sag=0.0):
    """A rounded, slightly swollen solid: cushions, mattresses, moulded shells."""
    S = np.asarray(size, float) / 2; r = min(r, S.min() * 0.98); I = S - r
    def axis(h):
        e = [h - r + r * math.tan(a) for a in np.linspace(0, math.pi / 4, max(2, n - 1))]
        inner = np.linspace(-(h - r), h - r, max(2, int((h - r) * 2 / max(r * 2.5, 0.08)) + 2))[1:-1]
        return np.array([-x for x in e[::-1]] + list(inner) + e)
    A = [axis(h) for h in S]; parts = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            g0, g1 = np.meshgrid(A[u], A[w], indexing='ij'); P = np.zeros(g0.shape + (3,)); P[..., ax] = sg * S[ax]; P[..., u] = g0; P[..., w] = g1
            q = np.clip(P, -I, I); d = norm(P - q); P = q + d * r
            if puff:
                f = np.prod([np.clip(1 - (P[..., i] / S[i]) ** 2, 0, 1) for i in range(3) if i != ax], axis=0)
                P[..., ax] += sg * puff * f * (1 if ax == int(np.argmin(S)) else 0.3)
            if sag: P[..., 1] -= sag * np.clip(1 - (P[..., 0] / S[0]) ** 2, 0, 1) * np.clip(1 - (P[..., 2] / S[2]) ** 2, 0, 1) * (P[..., 1] > 0)
            if wrinkle: P += d * (geo.noise3(P * 9, seed) * wrinkle)[..., None]
            v, t, _ = geo.grid(P, flip=sg < 0); sc = kit.SCALE.get(mat, 1.0)
            parts.append((v, t, np.stack([g0.ravel(), g1.ravel()], 1) / sc))
    return m.raw(geo.merge(parts), mat, col, c, rot, uv='keep')


def drape(m, x0, x1, y0, y1, z, folds=7, amp=0.05, mat='linen', col='#ffffff', seed=1, tie=None, flare=0.15, res=8, rows=18):
    """Hanging cloth with uneven folds that open toward the hem. tie=(height share, pull toward x0 share)."""
    r = np.random.default_rng(seed); nu = folds * res + 1
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, rows), indexing='ij')
    ph = r.random(4) * 6.28; w = x1 - x0
    a = u * folds * 2 * math.pi + 0.9 * np.sin(u * 7 + ph[0]) + 0.5 * np.sin(u * 17 + ph[1]) + 0.35 * np.sin(v * 3 + u * 5 + ph[2]) * (1 - v)
    amp2 = amp * (0.75 + 0.35 * np.sin(u * 11 + ph[3])) * (0.7 + 0.6 * (1 - v))
    X = x0 + u * w; Y = y0 + v * (y1 - y0)
    X = X + (u - 0.5) * w * flare * (1 - v) ** 1.5
    if tie:
        th, pull = tie; k = np.exp(-((v - th) / 0.22) ** 2) * 0.8 + 0.2 * (v < th)
        X = x0 + (X - x0) * (1 - pull * k); amp2 = amp2 * (1 + 0.5 * k)
    Z = z + amp2 * (np.sin(a) + 0.25 * np.sin(2 * a + 1))
    Y = Y + 0.01 * np.sin(a) * (1 - v) ** 4
    P = np.stack([X, Y, Z], -1); vv, t, _ = geo.grid(P); sc = kit.SCALE.get(mat, 1.0)
    shade = (0.72 + 0.28 * (0.5 + 0.5 * np.sin(a))).ravel()
    return m.raw((vv, t, np.stack([u.ravel() * w * 1.8, Y.ravel()], 1) / sc), mat, col, uv='keep', cols=np.clip(_col(col) * shade[:, None], 0, 1))


def panelled(m, c, w, h, nx=1, ny=1, stile=0.08, d=0.025, mat='wood', col='#ffffff', rot=(0, 0, 0), kind='ogee'):
    """Raised-and-fielded panelling on a face looking +z."""
    with m(c, rot):
        m.box((0, 0, -0.01), (w, h, 0.02), mat, col)
        cw, ch = (w - stile) / nx, (h - stile) / ny
        for i in range(nx + 1): m.box((-w / 2 + stile / 2 + i * cw, 0, d / 2), (stile, h, d), mat, col, 0.004)
        for j in range(ny + 1): m.box((0, -h / 2 + stile / 2 + j * ch, d / 2 - 0.001), (w, stile, d), mat, col, 0.004)
        for i in range(nx):
            for j in range(ny):
                x, y = -w / 2 + stile + cw * (i + 0.5) - stile / 2, -h / 2 + stile + ch * (j + 0.5) - stile / 2
                iw, ih = cw - stile, ch - stile; e = min(0.06, iw * 0.2, ih * 0.2)
                frame(m, (x, y, 0), iw - 2 * e, ih - 2 * e, [(0, d * 0.9), (e * 0.6, d * 0.3), (e * 0.7, d * 0.3), (e * 0.8, d * 0.7), (e, d * 0.8)], mat, col)


def turned(m, at, h, r, mat='wood', col='#ffffff', seg=12, rot=(0, 0, 0)):
    """A turned leg or baluster."""
    P = [(.7, 0), (.8, .04), (.6, .08), (.65, .45), (1, .6), (.95, .68), (.6, .75), (.9, .8), (.9, .84), (.7, .86), (1, .9), (1, 1), (0, 1)]
    return m.lathe([(a * r, b * h) for a, b in P], at, mat, col, seg, rot)


def build(name, setup=None, rays=12, lite=()):
    """Packs every registered group into assets/<name>/kit and rewrites the area's manifest."""
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    A = area.Area(name)
    if setup: setup(A)
    for g in groups:
        bl.reset(); out = []; ms = []
        for f in REG[g]:
            kit.MICRO = f.__name__ not in lite
            m = Model(f.__name__); f(m)
            if pv:
                ob, d = kit.to_object(m); kit.bake(m, d, **{'rays': 8, **getattr(m, 'bake', {})}); m.ob, m.d = ob, d; ms.append(m)
            else: out.append(A.from_kit(m, rays=rays, **getattr(m, 'meta', {})))
        if pv: kit.sheet(f'{name}_{g}', ms)
        else: A.export(g, out)
    if not pv: A.manifest()


def sheet(m, P, mat='plain', col='#ffffff', toward=None, uv=None, cols=None, smooth=True, tile=None):
    """A surface through the grid P[nu, nv, 3], facing `toward` (a point, or a function of points).
    Texture coordinates follow the lengths along the grid unless given."""
    P = np.asarray(P, float); v, t, u = geo.grid(P)
    if uv is None:
        k = tile or kit.SCALE.get(mat, 1.0)
        a = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
        b = np.concatenate([np.zeros((P.shape[0], 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
        uv = np.stack([a.mean(1)[:, None] * np.ones(P.shape[1]) / k, b.mean(0)[None] * np.ones((P.shape[0], 1)) / k], -1)
    if toward is not None:
        c = v[t].mean(1); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        w = toward(c) if callable(toward) else np.asarray(toward, float) - c
        if (fn * w).sum() < 0: t = t[:, ::-1]
    return m.raw((v, t, np.asarray(uv).reshape(-1, 2)), mat, col, uv='keep', smooth=smooth, cols=None if cols is None else np.asarray(cols).reshape(-1, 3))


def face(m, a, b, c, d, mat='plain', col='#ffffff', n=(1, 1), toward=None):
    """A flat quad a-b-c-d (a, b along the bottom), subdivided n times."""
    a, b, c, d = map(np.asarray, (a, b, c, d)); u, v = np.meshgrid(np.linspace(0, 1, n[0] + 1), np.linspace(0, 1, n[1] + 1), indexing='ij')
    u, v = u[..., None], v[..., None]
    P = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    if toward is None: toward = (a + c) / 2 + np.cross(b - a, d - a)
    return sheet(m, P, mat, col, toward, smooth=False)


def extrude(m, path, prof, mat='plain', col='#ffffff', closed=False, smooth=False, inward=False):
    """Runs a vertical profile [(out, y), ...] along a ground path [(x, z), ...]. `out` points along (-dz, dx), so
    travelling toward +x faces +z. The surface faces outward where the profile climbs."""
    P = np.asarray(path, float)
    if closed: P = np.concatenate([P, P[:1]])
    D = norm(np.diff(P, axis=0)); S = np.stack([-D[:, 1], D[:, 0]], 1) * (-1 if inward else 1)
    n = len(P); side = np.zeros((n, 2)); k = np.ones(n)
    for i in range(n):
        a = S[i - 1] if i > 0 else (S[-1] if closed else S[0]); b = S[i] if i < n - 1 else (S[0] if closed else S[-1])
        s = norm(a + b); side[i] = s; k[i] = 1 / max(.3, s @ a)
    pr = np.asarray(prof, float)
    G = np.zeros((n, len(pr), 3)); off = pr[None, :, 0] * k[:, None]
    G[..., 0] = P[:, None, 0] + side[:, None, 0] * off; G[..., 2] = P[:, None, 1] + side[:, None, 1] * off; G[..., 1] = pr[None, :, 1]
    i0 = len(pr) // 2 if len(pr) > 2 else 0; i0 = min(i0, len(pr) - 2)
    q = G[0, i0], G[1, i0], G[0, i0 + 1]; fn = np.cross(q[1] - q[0], q[2] - q[0])
    dp = pr[i0 + 1] - pr[i0]; want = np.array([side[0, 0] * dp[1], -dp[0], side[0, 1] * dp[1]])
    return _sheet_flip(m, G, mat, col, fn @ want < 0, smooth)


def _sheet_flip(m, P, mat, col, flip, smooth, cols=None):
    v, t, _ = geo.grid(P, flip=flip); k = kit.SCALE.get(mat, 1.0)
    a = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]); b = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])
    U = np.stack(np.meshgrid(a / k, b / k, indexing='ij'), -1).reshape(-1, 2)
    return m.raw((v, t, U), mat, col, uv='keep', smooth=smooth, cols=cols)


def arc(cx, cz, r, a0, a1, n=24):
    """Points on a circle in plan; angle 0 is +z, turning toward +x."""
    return [(cx + r * math.sin(a), cz + r * math.cos(a)) for a in np.linspace(a0, a1, n + 1)]


def disc(m, c, r, mat='plain', col='#ffffff', n=32, rot=(0, 0, 0)):
    """A disc facing +z with planar 0..1 coordinates."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); v = np.concatenate([[[0, 0, 0]], np.stack([np.cos(a) * r, np.sin(a) * r, np.zeros(n)], 1)])
    i = np.arange(n); t = np.stack([np.zeros(n, int), 1 + i, 1 + (i + 1) % n], 1)
    return m.raw((v, t, v[:, :2] / r * .5 + .5), mat, col, c, rot, uv='keep', smooth=False)
