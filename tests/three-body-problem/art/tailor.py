"""Cut and hung cloth: garments measured off the body, falling in uneven folds, with woven surfaces."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from figure import *
import faces


def shade(col, k): return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in np.clip(hexc(col) * k, 0, 1))


# ---------------------------------------------------------------- noise and cloth surfaces
_lat = {}
def vnoise(P, f=10., seed=0):
    """Smooth 3D value noise in about -1..1."""
    if seed not in _lat: _lat[seed] = np.random.default_rng(seed).uniform(-1, 1, (32, 32, 32)).astype(np.float32)
    Q = np.asarray(P, np.float32) * f + 100
    i = np.floor(Q).astype(np.int32); t = Q - i; t = t * t * (3 - 2 * t)
    L = _lat[seed]; x, y, z = i[..., 0] & 31, i[..., 1] & 31, i[..., 2] & 31; X, Y, Z = (x + 1) & 31, (y + 1) & 31, (z + 1) & 31
    a, b, c = t[..., 0], t[..., 1], t[..., 2]
    l = lambda p, q, s: p + (q - p) * s
    return l(l(l(L[x, y, z], L[X, y, z], a), l(L[x, Y, z], L[X, Y, z], a), b), l(l(L[x, y, Z], L[X, y, Z], a), l(L[x, Y, Z], L[X, Y, Z], a), b), c) * 1.6


def fbm3(P, f=10., seed=0, n=3):
    return sum(vnoise(P, f * 2.1 ** i, seed + i) * .5 ** i for i in range(n)) / 1.4


def n2(S, seed, sx, sy=None, H=None):
    """Tileable 2D noise with unit deviation."""
    r = np.random.default_rng(seed); H = H or S
    z = ndimage.gaussian_filter(r.standard_normal((H, S)).astype(np.float32), (sy or sx, sx), mode='wrap')
    return z / (z.std() + 1e-6)


def weave2(S=256, seed=1, kind='plain'):
    """Height of a woven surface around 0."""
    v, u = np.mgrid[0:S, 0:S].astype(np.float32)
    if kind == 'coarse':
        w = np.sin(u * 1.6) * .5 + np.sin(v * 1.6) * .5
        return (w * .5 + n2(S, seed, 6, .7) * .5 + n2(S, seed + 1, .7, 6) * .5 + n2(S, seed + 2, 14) * .6).astype(np.float32)
    if kind == 'silk': return (n2(S, seed, .6, 10) * .3 + n2(S, seed + 2, 20) * .5).astype(np.float32)
    if kind == 'mail':
        row = np.floor(v / 4); cu = ((u + (row % 2) * 2) % 4) - 2; cv = (v % 4) - 2
        return (np.exp(-((np.hypot(cu, cv) - 1.5) ** 2) * 2) * 2 - 1).astype(np.float32)
    tw = np.sin((u + v) * 1.3)
    return (tw * .35 + n2(S, seed, .8) * .4 + n2(S, seed + 2, 16) * .5).astype(np.float32)


def normal_of(h, k=1.):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return (n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5).astype(np.float32)


class Cloth:
    """A texture being painted for a cut piece, with its relief."""
    def __init__(self, col, kind='plain', seed=3, S=256, var=.05):
        self.S = S; self.h = weave2(S, seed, kind); self.v, self.u = np.mgrid[0:S, 0:S].astype(np.float32) / S
        self.k = {'coarse': 1.2, 'silk': .6, 'mail': 4.}.get(kind, 1.)
        self.c = (hexc(col) * (1 + var * self.k * self.h)[..., None]).astype(np.float32)
        self.base = hexc(col); self.seed = seed

    def lay(self, m, col, lift=.0):
        m = np.clip(np.asarray(m, np.float32), 0, 1)
        self.c = self.c * (1 - m[..., None]) + hexc(col) * (1 + .05 * self.h)[..., None] * m[..., None]
        self.h = self.h + m * lift; return self

    def dim(self, m): self.c = self.c * np.asarray(m, np.float32)[..., None]; return self

    def folds(self, prof, amt=.18):
        """Shade the hollows of the folds the geometry carries. prof(u) in -1..1."""
        p = prof(self.u) * ss(0, .6, self.v)
        self.h = self.h + p * 3; return self.dim(1 + amt * p)

    def wear(self, amt=.2, col='#4a3d2c'):
        n = n2(self.S, self.seed + 9, 10) * .6 + n2(self.S, self.seed + 10, 2) * .3
        m = np.clip(ss(.6, 1, self.v) * (amt * 1.6 + .25 * n) + np.clip(n - 1, 0, 1) * amt * .5, 0, .8)
        return self.lay(m, col)

    def out(self):
        if not hasattr(self, '_o'): self._o = np.clip(self.c, 0, 1).astype(np.float32), normal_of(cv2.GaussianBlur(self.h, (0, 0), .7), .5)
        return self._o


def put(f, V, T, UV, col, rough, cl, W=None, bone='head', inner=.55, th=.004, N=None):
    """Add a cut piece, lined on the inside."""
    tex, nrm = cl.out() if isinstance(cl, Cloth) else (cl, None)
    N = vnormals(V, T) if N is None else N
    it = f.gear.add(V, T, UV, col, bone, rough, tex, W, N); it['big'] = True; it['nrm'] = nrm
    if inner: f.gear.add(V - N * th, T[:, ::-1], UV, shade(col, inner), bone, rough, None, W, -N)
    return it


# ---------------------------------------------------------------- measuring the body
def dense(part, sel=None):
    T = part.T if sel is None else part.T[sel[part.T].all(1)]
    A, B, C = (part.V[T[:, i]] for i in range(3))
    return np.concatenate([A, (A + B + C) / 3, (A + B) / 2, (B + C) / 2, (A + C) / 2])


def trunk(f):
    reg = REGOF[f.body.W.argmax(1)]
    return dense(f.body, (reg == 0) | (reg == 3))


def outline(P, y, cz, a, band=.03, hull=True):
    """Radius of the body around (0, y, cz) at each bearing. With `hull`, cloth bridges the hollows."""
    s = P[np.abs(P[:, 1] - y) < band]
    if len(s) < 8: s = P[np.argsort(np.abs(P[:, 1] - y))[:60]]
    q = np.stack([s[:, 0], s[:, 2] - cz], 1)
    if hull:
        h = cv2.convexHull(q.astype(np.float32))[:, 0].astype(float)
        h2 = np.roll(h, -1, 0); q = np.concatenate([h + (h2 - h) * t for t in np.linspace(0, 1, 24, endpoint=False)])
    ang = np.arctan2(q[:, 0], q[:, 1]); r = np.hypot(q[:, 0], q[:, 1])
    o = np.argsort(ang); ang, r = ang[o], r[o]
    return np.interp(a, ang, r, period=2 * np.pi)


def centre(P, y):
    s = P[np.abs(P[:, 1] - y) < .04]; return (s[:, 2].max() + s[:, 2].min()) / 2


def fold_profile(seed, n=13):
    """Uneven vertical folds around a garment: f(u in 0..1) -> -1..1."""
    r = np.random.default_rng(seed)
    ks = [(n, 1., r.uniform(0, 6)), (n * 2 - 3, .45, r.uniform(0, 6)), (max(3, n // 2 - 1), .6, r.uniform(0, 6)), (n + 5, .35, r.uniform(0, 6))]
    ph = r.uniform(0, 6)
    def prof(u):
        w = u * 2 * np.pi + .25 * np.sin(u * 2 * np.pi * 3 + ph)
        p = sum(a * np.sin(k * w + q) for k, a, q in ks) / 1.6
        return np.clip(np.sign(p) * np.abs(p) ** .8, -1, 1)
    return prof


def hang_w(f, V, cz, top, follow=.8, split=False, seated=False):
    """Skin weights for cloth hanging from the waist."""
    k = f.k; hip = f.J['hips'][1]; knee = f.J['shL'][1]
    ang = np.arctan2(V[:, 0], V[:, 2] - cz)
    w = ss(hip + .08 * k, hip - .22 * k, V[:, 1]) * follow
    if split:
        # the back of a coat swings less than the panels the knees push
        if not seated: w = w * (1 - .4 * ss(1.3, 2.8, np.abs(ang)))
        left = np.where(ang > 0, 1 - .5 * ss(1.9, 3.14, ang), .5 * ss(1.9, 3.14, -ang))
    else: left = ss(-.14 * k, .14 * k, V[:, 0])
    b = ss(knee + .1 * k, knee - .12 * k, V[:, 1]) * (1 if seated else .55)
    W = np.zeros((len(V), NB)); W[:, BI['hips']] = 1 - w
    W[:, BI['thL']] = w * left * (1 - b); W[:, BI['thR']] = w * (1 - left) * (1 - b)
    W[:, BI['shL']] = w * left * b; W[:, BI['shR']] = w * (1 - left) * b
    up = ss(hip + .05, hip + .25, V[:, 1]) * .5; W *= (1 - up)[:, None]; W[:, BI['spine']] += up
    return W


class Fall:
    """Cloth hanging from `top` down `length` metres. u = .5 is the front; the seam runs down the back."""
    def __init__(self, f, top, length, flare=.1, grow=.012, folds=.018, n=13, seed=3, gap=0., rows=14, cols=72, tuck=True, rag=0.):
        self.f = f; P = trunk(f); k = f.k
        self.top, self.len = top, length; cz = self.cz = centre(P, top)
        self.prof = fold_profile(seed, n)
        ts = np.linspace(0, 1, rows); us = np.linspace(0, 1, cols + 1)
        rng = np.random.default_rng(seed); edge = ndimage.gaussian_filter1d(rng.standard_normal(cols + 1), 1.2) * rag
        R = np.zeros((rows, cols + 1)); A = np.zeros_like(R)
        for i, t in enumerate(ts):
            y = top - t * length
            A[i] = (np.pi + us * 2 * np.pi) if not gap else (gap * ss(0, .5, t) + us * (2 * np.pi - 2 * gap * ss(0, .5, t)))
            R[i] = outline(P, max(y, f.J['shL'][1] - .1), cz, A[i])
        R = ndimage.gaussian_filter1d(R, 1.5, axis=1, mode='wrap' if not gap else 'nearest')
        # cloth falls straight from the widest point above it
        for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1] - .002)
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        self.ts, self.us, self.A, self.R0 = ts, us, A, R
        T = ts[:, None]; U = us[None]
        g = grow * (ss(0, .25, T) if tuck else 1) - (.008 * (1 - ss(0, .1, T)) if tuck else 0)
        fl = flare * T ** 1.15 * (.75 + .25 * np.abs(np.sin(A)))
        fo = folds * self.prof(U + .01 * T) * ss(.02, .7, T)
        self.R = R + g + fl + fo
        Y = top - T * length + edge[None] * T ** 3 + fo * .3 * T
        self.G = np.stack([np.sin(A) * self.R, Y + 0 * A, cz + np.cos(A) * self.R], -1)
        self.gap = gap

    def at(self, a, y, g=0.):
        """A point on the cloth."""
        t = np.clip((self.top - y) / self.len, 0, 1) * (len(self.ts) - 1); i = min(int(t), len(self.ts) - 2); s = t - i
        a = (a - self.A[0, 0]) % (2 * np.pi) + self.A[0, 0]
        r = (1 - s) * np.interp(a, self.A[i], self.R[i]) + s * np.interp(a, self.A[i + 1], self.R[i + 1]) + g
        return np.array([np.sin(a) * r, y, self.cz + np.cos(a) * r])

    def add(self, col, cl, rough=.85, follow=.8, seated=False, inner=.55):
        V, T, UV = grid(self.G); T = outward(V, T, np.array([0, self.top - self.len / 2, self.cz]))
        N = vnormals(V, T)
        if not self.gap:  # no crease along the seam
            c = len(self.us); m = norm(N[0::c] + N[c - 1::c]); N[0::c] = m; N[c - 1::c] = m
        self.W = hang_w(self.f, V, self.cz, self.top, 1. if seated else follow, bool(self.gap), seated)
        it = put(self.f, V, T, UV, col, rough, cl, self.W, inner=inner, N=N)
        if isinstance(cl, Cloth) and cl.S > 256: it['huge'] = True
        return it


def hide_under(f, y0, y1, shrink=.85):
    """Draw the legs in under a long skirt so that they stay inside it."""
    V = f.body.V; reg = REGOF[f.body.W.argmax(1)]
    w = ((reg == 3) | (reg == 0)) * ss(y1, y1 - .1, V[:, 1]) * ss(y0, y0 + .1, V[:, 1])
    for s, g in (('L', 1), ('R', -1)):
        c = f.J['th' + s]; m = (np.sign(V[:, 0]) == g) * w
        sc = 1 - (1 - shrink) * m
        V[:, 0] = c[0] + (V[:, 0] - c[0]) * sc; V[:, 2] = c[2] + (V[:, 2] - c[2]) * sc


def relax(f, amt=1., iters=12):
    """Let loose cloth bridge the hollows of the torso: under the chest, at the waist, over the hips."""
    b = f.body; reg = REGOF[b.W.argmax(1)]
    inv, A = faces.adjacency(b.V0, b.T); n = A.shape[0]
    U = faces.F_u(b.V, inv, n); N = faces.F_u(b.N, inv, n); R = np.zeros(n); R[inv] = reg
    hip, sh = f.J['hips'][1], f.J['uaL'][1]
    w = ((R == 0) | (R == 3)) * ss(hip - .15, hip - .02, U[:, 1]) * ss(sh + .02, sh - .06, U[:, 1]) * amt
    S = U.copy()
    for _ in range(iters):
        S = S + (A @ S - S) * .6 * w[:, None]
        S += N * np.maximum(0, -((S - U) * N).sum(1))[:, None]  # only outward
    b.V = b.V + (S - U)[inv]
    renorm(b, inv, A, U, S)


def renorm(b, inv, A, U, S):
    """Turn the normals with a change of shape."""
    t = inv[b.T]
    def wn(P):
        fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros_like(P)
        for j in range(3): np.add.at(N, t[:, j], fn)
        return norm(N)
    b.N = norm(b.N + (wn(S) - wn(U))[inv])


def straighten(f, amt=.6, y0=None, y1=None):
    """Fill in the waist so that a jacket hangs from the chest."""
    b = f.body; reg = REGOF[b.W.argmax(1)]; hip, sh = f.J['hips'][1], f.J['uaL'][1]; L = sh - hip
    y0 = hip - .05 if y0 is None else y0; y1 = hip + .72 * L if y1 is None else y1
    P = trunk(f); cz = centre(P, hip + .4 * L)
    a = np.linspace(-np.pi, np.pi, 48, endpoint=False); ys = np.linspace(y1, y0, 16)
    R = np.array([outline(P, y, cz, a) for y in ys])
    H = R.copy()
    for i in range(1, len(ys)): H[i] = np.maximum(R[i], H[i - 1] - .004)
    D = ndimage.gaussian_filter(H - R, (1, 1.5), mode=('nearest', 'wrap')) * amt
    V = b.V; ang = np.arctan2(V[:, 0], V[:, 2] - cz); r = np.hypot(V[:, 0], V[:, 2] - cz) + 1e-6
    tw = b.W[:, [BI[x] for x in ('hips', 'spine', 'chest', 'upper', 'thL', 'thR')]].sum(1)
    d = ndimage.map_coordinates(D, [(y1 - V[:, 1]) / (y1 - y0) * 15, (ang + np.pi) / (2 * np.pi) * 48], order=1, mode='nearest')
    d = d * tw * ss(y0 - .08, y0 + .02, V[:, 1]) * (V[:, 1] < y1)
    V0 = V.copy(); V[:, 0] += V[:, 0] / r * d; V[:, 2] += (V[:, 2] - cz) / r * d
    inv, A = faces.adjacency(b.V0, b.T); renorm(b, inv, A, faces.F_u(V0, inv, A.shape[0]), faces.F_u(V, inv, A.shape[0]))


def creases(f, g, mask, amt=1., seed=0):
    """Folds where cloth gathers: elbows, armpits, waist, knees and ankles. Painted into colour and relief."""
    P = g['P']; arm = g['arm']; t = g['t']; leg = g['leg']
    warp = fbm3(P, 6, seed, 3)
    gate = ss(-.1, .6, fbm3(P, 11, seed + 7, 2))
    def ridge(x, s):
        r = np.sin(x * s + warp * 6)
        return (np.sign(r) * np.abs(r) ** 1.5) * gate
    h = np.zeros(P.shape[:2], np.float32)
    # around the elbow and above the cuff
    e = np.exp(-((arm - .52) / .1) ** 2) + .6 * np.exp(-((arm - .9) / .06) ** 2)
    h += g['arms'] * e * ridge(arm * .55 + P[..., 2] * .8, 110)
    # pulling from the armpit across the chest and back
    pit = np.exp(-(((g['ax'] - .13) / .06) ** 2 + ((t - .7) / .18) ** 2))
    h += g['body'] * pit * ridge(t * .53 + g['ax'] * .8, 90) * .7
    # gathered at the waist
    h += g['body'] * np.exp(-((t - .3) / .12) ** 2) * ridge(t * .53 + g['x'] * .4, 90) * .5
    # hanging folds on the trunk
    h += g['body'] * ss(-.2, .1, t) * ss(.9, .5, t) * fbm3(P * [1, .2, 1], 20, seed + 4, 2) * .7
    # knees, crotch and ankles
    h += g['body'] * (.8 * np.exp(-((leg - .5) / .08) ** 2) + np.exp(-((leg - .08) / .07) ** 2)) * ridge(P[..., 1] + P[..., 2] * .6, 100)
    h += g['body'] * np.exp(-((leg - .85) / .07) ** 2) * ridge(P[..., 1] - g['ax'] * .7, 100) * .6
    h = (h * mask * amt).astype(np.float32)
    f.body.tex[..., :3] = np.clip(f.body.tex[..., :3] * (1 + .05 * h)[..., None], 0, 1)
    f.bump(h, .7 * f.size / 768)


def soil(f, amt=.3, col='#4a3d2c', seed=5):
    """Dust and wear: heaviest at the hems, cuffs, knees and elbows."""
    C = f.coords(); P = C['P']; m = (C['body'] | C['arms']).astype(np.float32)
    n = fbm3(P, 7, seed, 4)
    where = ss(.7, .1, C['y']) * 1.2 + np.exp(-((C['arm'] - .95) / .1) ** 2) * C['arms'] * .6 + np.exp(-((C['arm'] - .5) / .08) ** 2) * C['arms'] * .3
    a = np.clip((where * .8 + n * .5 - .1) * amt * 1.6, 0, .7) * m
    c = f.body.tex[..., :3]; L = lum(c)[..., None]
    new = hexc(col) * np.clip(.6 + L * 1.2, .5, 1.3)
    f.body.tex[..., :3] = np.clip(c * (1 - a[..., None]) + new * a[..., None], 0, 1)


# ---------------------------------------------------------------- pieces
def girth(f, y, h, cl, col, grow=.012, rough=.7, over=None, rows=6, sag=0.):
    """A sash or belt following the body, or the garment `over` it."""
    P = trunk(f); cz = over.cz if over else centre(P, y)
    a = np.pi + np.linspace(0, 2 * np.pi, 49)
    G = []
    base = outline(P, y, cz, a, .04)
    if over: base = np.maximum(base, [np.hypot(*(over.at(q, y) - [0, y, cz])[[0, 2]]) for q in a])
    base = ndimage.gaussian_filter1d(base, 1.2, mode='wrap')
    for t in np.linspace(0, 1, rows):
        r = base + grow * (.4 + .6 * np.sin(t * np.pi) ** .5)
        G.append(np.stack([np.sin(a) * r, y + (.5 - t) * h - sag * np.cos(a), cz + np.cos(a) * r], 1))
    G = np.array(G); V, T, UV = grid(G); T = outward(V, T, np.array([0, y, cz]))
    W = f.skin_to(V, n=10)
    put(f, V, T, UV, col, rough, cl, W, inner=0)
    return cz


def sash(f, fall, y, col, h=.09, kind='plain', tails=True, side=.35):
    cl = Cloth(col, kind, 21)
    wr = np.sin(cl.v * 22 + n2(256, 5, 20, 4) * 1.5); cl.h = cl.h + wr * 2; cl.dim(1 + .1 * wr)
    girth(f, y, h, cl, col, .014, .8, fall)
    if not tails: return
    # a flat knot and two ends lying on the skirt
    p = fall.at(side, y, .02); o = norm(np.array([np.sin(side), 0, np.cos(side)])); s = np.array([o[2], 0, -o[0]])
    R = np.stack([s, [0, 1, 0], o], 1)
    V, T, UV = blob(np.zeros(3), np.array([.03, h * .42, .014]), 12, 8)
    f.gear.add(V @ R.T + p, T, UV, shade(col, .95), 'spine', .8, cloth(col, 3, 64, .1))
    for d, L in ((-.05, .26), (.06, .2)):
        rows = []
        for t in np.linspace(0, 1, 10):
            yy = y - .02 - t * L; aa = side + d * (.4 + t * 1.8) + .02 * np.sin(t * 5 + d * 20); wd = .08 + .04 * t
            rows.append([fall.at(aa + q * wd, yy + .01 * q * t, .022 - .01 * min(1, t * 4) + .005 * np.cos(q * 3)) for q in (-1, -.5, 0, .5, 1)])
        V, T, UV = grid(np.array(rows)); T = outward(V, T, np.array([0, y - .2, fall.cz]))
        W = hang_w(f, V, fall.cz, fall.top)
        N = vnormals(V, T); tx = cloth(col, 4, 64, .08)
        f.gear.add(V, T, UV, col, rough=.8, tex=tx, W=W, N=N); f.gear.add(V - N * .003, T[:, ::-1], UV, shade(col, .6), rough=.8, W=W, N=-N)


def sleeves(f, col, cl, width=.06, drop=1., start=.3, end=1.86, seed=8):
    """Wide sleeves that grow out of the shoulder and hang below the forearm."""
    prof = fold_profile(seed, 7)
    for s, g in (('L', 1), ('R', -1)):
        a, b, c = f.J['ua' + s], f.J['fa' + s], f.J['hand' + s]
        arm = dense(f.body, (f.body.W[:, BI['ua' + s]] + f.body.W[:, BI['fa' + s]]) > .5)
        ts = np.linspace(start, end, 14); n = 28; ang = np.linspace(0, 2 * np.pi, n + 1)
        G = []; C = []
        for t in ts:
            p = a + (b - a) * t if t < 1 else b + (c - b) * (t - 1)
            d = norm((b - a) * (1 - ss(.7, 1.3, t)) + (c - b) * ss(.7, 1.3, t))
            q = arm - p; near = q[np.abs(q @ d) < .025]
            off = near.mean(0) if len(near) > 5 else np.zeros(3); off = off - d * (off @ d)
            r0 = min(.065, np.percentile(np.linalg.norm(near - off - (near @ d)[:, None] * d, axis=1), 85)) if len(near) > 5 else .04
            C.append((p + off, d, r0))
        rs = ndimage.gaussian_filter1d(np.array([x[2] for x in C]), 1.2)
        for (p, d, _), r0, t in zip(C, rs, ts):
            # "down" for a hanging arm is toward the back and the body
            dn = norm(np.array([-g * .5, -.3, -.8])); dn = norm(dn - d * (dn @ d)); sd = np.cross(d, dn)
            k = ss(start, end, t)
            r = r0 + .006 + width * .45 * k ** 1.3 - .02 * (1 - ss(start, start + .3, t))
            hangd = width * 1.5 * drop * k ** 1.6
            fo = 1 + .12 * prof(ang / (2 * np.pi)) * k
            ca, sa = np.cos(ang), np.sin(ang)
            G.append(p + (ca[:, None] * dn + sa[:, None] * sd * (1 - .15 * k)) * (r * fo)[:, None] + dn * (hangd * np.maximum(0, ca) ** 1.5)[:, None])
        G = np.array(G); V, T, UV = grid(G)
        mid = np.repeat([x[0] for x in C], n + 1, 0)
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if (fn * (V[T].mean(1) - mid[T[:, 0]])).sum() < 0: T = T[:, ::-1]
        tt = np.repeat(ts, n + 1); w = ss(.75, 1.25, tt)
        W = np.zeros((len(V), NB)); W[:, BI['ua' + s]] = 1 - w; W[:, BI['fa' + s]] = w
        top = ss(.6, .2, tt)[:, None]; W = W * (1 - top) + f.skin_to(V, n=8) * top
        N = vnormals(V, T); m = norm(N[0::n + 1] + N[n::n + 1]); N[0::n + 1] = m; N[n::n + 1] = m
        put(f, V, T, UV, col, .85, cl, W, N=N)


def surface(f, front=True):
    """z(x, y) on the front or back of the trunk."""
    P = trunk(f); cz = centre(P, f.J['chest'][1])
    P = P[(P[:, 2] > cz) if front else (P[:, 2] < cz)]
    tree = cKDTree(P[:, :2])
    def z(x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        d, i = tree.query(np.stack([x.ravel(), y.ravel()], 1), 12)
        zz = P[i, 2]; w = 1 / (d + .01) ** 2
        return ((zz * w).sum(1) / w.sum(1)).reshape(x.shape)
    return z


def ribbon(f, pts, w, col, cl=None, lift=.006, z=None, rough=.85, front=True):
    """A band of cloth lying on the trunk along a path of (x, y)."""
    z = z or surface(f, front); pts = np.asarray(pts, float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    s = np.linspace(0, L[-1], max(6, int(L[-1] / .02)))
    p = np.stack([np.interp(s, L, pts[:, i]) for i in range(2)], 1)
    p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    d = norm(np.gradient(p, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], 1)
    q = np.array([-1, -.8, 0, .8, 1.])
    xy = p[:, None] + n[:, None] * (q * w)[None, :, None]
    sg = 1 if front else -1
    z0 = z(xy[..., 0], xy[..., 1]) * sg
    zz = ndimage.gaussian_filter(ndimage.maximum_filter(z0, (3, 3), mode='nearest'), (1.2, .8), mode='nearest')
    zz = np.maximum(zz, z0) * sg
    zz = zz + sg * (lift * np.array([.2, 1, 1.15, 1, .2]))[None]
    V, T, UV = grid(np.dstack([xy, zz])); T = outward(V, T, np.array([0, p[:, 1].mean(), -sg]))
    W = f.skin_to(V, n=8)
    if isinstance(cl, Cloth): return put(f, V, T, UV, col, rough, cl, W, inner=0)
    return f.gear.add(V, T, UV, col, rough=rough, tex=cl if cl is not None else cloth(col, 6, 64, .06), W=W)


def mantle(f, col, cl, drop=.24, grow=.016, rag=0., rough=.9, gap=.25, seed=4, folds=.012, tufts=0):
    """A short cape or pelt lying over the shoulders."""
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; k = .9 if f.female else 1.
    y0 = o[1] - .175 * k; cz = o[2] - .085 * k
    reg = REGOF[f.body.W.argmax(1)]; B = dense(f.body, (reg == 0) | (reg == 1))
    B = B[(B[:, 1] > y0 - drop - .25) & (np.abs(B[:, 0]) < f.J['uaL'][0] + .12)]
    ang = np.arctan2(B[:, 0], B[:, 2] - cz); rad = np.hypot(B[:, 0], B[:, 2] - cz)
    a = np.linspace(gap, 2 * np.pi - gap, 61); ts = np.linspace(0, 1, 12)
    rng = np.random.default_rng(seed); edge = 1 + rag * ndimage.gaussian_filter1d(rng.standard_normal(len(a)), .8) * 2.5
    prof = fold_profile(seed, 11); us = np.linspace(0, 1, len(a))
    R = np.zeros((len(ts), len(a))); Y = np.zeros_like(R)
    for j, q in enumerate(a):
        m = np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi) < .12
        side = abs(np.sin(q)); L = (drop + .06) * (1 - .3 * side) * edge[j]
        prev = .075 * k
        for i, t in enumerate(ts):
            y = y0 - L * t ** 1.5 - .02 * max(0, np.cos(q)) * (1 - t)
            s = m & (np.abs(B[:, 1] - y) < .025)
            r = min(rad[s].max(), f.J['uaL'][0] + .08) if s.any() else prev
            prev = max(prev, r + grow * min(1, t * 3)) + .003 * t
            R[i, j] = prev; Y[i, j] = y
    R = ndimage.gaussian_filter(R, (1., 1.5), mode='nearest')
    R = R + folds * prof(us)[None] * ts[:, None]
    G = np.stack([np.sin(a)[None] * R, Y, cz + np.cos(a)[None] * R], -1)
    V, T, UV = grid(G); T = outward(V, T, np.array([0, y0 - .3, cz]))
    W = f.skin_to(V, n=14)
    it = put(f, V, T, UV, col, rough, cl, W, th=.008)
    if tufts:  # shaggy locks lying down over the hide and past its edge
        import groom
        N = vnormals(V, T).reshape(G.shape); L = groom.Locks(); rows, cols = G.shape[:2]
        def on(M, i, j):
            i = np.clip(i, 0, rows - 1.001); j = np.clip(j, 0, cols - 1.001); a, b = int(i), int(j); s, t = i - a, j - b
            return (M[a, b] * (1 - t) + M[a, b + 1] * t) * (1 - s) + (M[a + 1, b] * (1 - t) + M[a + 1, b + 1] * t) * s
        for n in range(tufts):
            i0 = rng.uniform(1.5, rows - 4); j0 = rng.uniform(1.5, cols - 2.5); ln = rng.uniform(2.5, 4); dj = rng.normal(0, .6)
            path, out = [], []
            for t in np.linspace(0, 1, 5):
                i = i0 + ln * t; j = j0 + dj * t; o = norm(on(N, i, j)); p = on(G, i, j)
                over = min(.025, max(0, i - (rows - 1)) * .012)
                path.append(p + o * (.001 + .008 * np.sin(min(1, t * .8) * np.pi)) - [0, over, 0]); out.append(o)
            L.add(np.array(path), np.array(out), rng.uniform(.026, .04), n, .25)
        L.done(f, col, groom.lock_tex(shade(col, 1.05), seed, 256, wave=.08, var=.13, taper=.55, dense=1.4), lambda V: f.skin_to(V, n=14), .9)
    return it


# ---------------------------------------------------------------- patterns
def pelt(col, seed=3, S=256):
    """An animal hide: long guard hairs over a mottled undercoat."""
    cl = Cloth(col, 'coarse', seed, S, .04)
    r = np.random.default_rng(seed)
    hair = n2(S, seed + 3, .8, 7) * .8 + n2(S, seed + 4, 2.5, 12) * .6
    clump = n2(S, seed + 1, 6, 12); broad = n2(S, seed + 2, 24)
    cl.h = hair * .9 + clump * 1.2
    cl.dim(1 + .14 * hair + .1 * clump + .1 * broad - .15 * (1 - ss(0, .3, cl.v)))
    return cl


def cloud(S=256, nx=8, ny=5):
    """Small auspicious-cloud scrolls scattered over a ground, as on court silk."""
    U = 2; N = S * U; m = np.zeros((N, N), np.float32)
    for j in range(ny):
        for i in range(nx):
            cx = (i + .5 + .5 * (j % 2)) / nx * N; cy = (j + .5) / ny * N; R = N / nx * .3; sg = 1 if (i + j) % 2 else -1
            for ox in (-N, 0, N):
                for dx, dy, rr, d in ((-.45, 0, .55, 1), (.4, -.1, .45, -1), (0, .3, .35, 1)):
                    t = np.linspace(0, 1, 40); a = t * 9 * d * sg; rad = R * rr * (1 - .8 * t)
                    pts = np.stack([cx + ox + sg * dx * R + np.cos(a) * rad, cy + dy * R * 1.4 + np.sin(a) * rad * 1.5], 1)
                    cv2.polylines(m, [pts.astype(np.int32)], False, 1., max(1, N // 200), cv2.LINE_AA)
                t = np.linspace(0, 1, 20)
                pts = np.stack([cx + ox + sg * (t * 1.6 - .2) * R, cy + (1.0 + .3 * np.sin(t * 5)) * R], 1)
                cv2.polylines(m, [pts.astype(np.int32)], False, 1., max(1, N // 220), cv2.LINE_AA)
    return cv2.resize(m, (S, S), interpolation=cv2.INTER_AREA)


def fret(u, v, n=24):
    """A key-fret border running along u, v in 0..1 across it."""
    x = (u * n) % 1; y = np.clip(v, 0, 1)
    on = lambda c: c & (v > 0) & (v < 1)
    e = .09
    m = (np.abs(y - .15) < e) & (x < .85) | (np.abs(x - .85) < e) & (y > .1) & (y < .85) | (np.abs(y - .8) < e) & (x > .25) & (x < .9) \
        | (np.abs(x - .28) < e) & (y > .42) & (y < .85) | (np.abs(y - .47) < e) & (x > .25) & (x < .62) | (np.abs(y - .15) < e) & (x > .9)
    return cv2.GaussianBlur(on(m).astype(np.float32), (0, 0), .6)


def damask(S=256, n=10):
    v, u = np.mgrid[0:S, 0:S] / S * n
    cu, cv = (u + (np.floor(v) % 2) * .5) % 1 - .5, v % 1 - .5
    r = np.hypot(cu, cv); a = np.arctan2(cv, cu)
    return (ss(.03, 0, np.abs(r - (.22 + .08 * np.cos(a * 4)))) * .8 + ss(.08, .05, r)).astype(np.float32)


def strip_livery(f):
    """Take the reflective bands, lettering and badges off a work suit, leaving its folds as a neutral grey."""
    b = f.body; c = b.tex[..., :3]; P, N, R = b.g(); S = c.shape[0]
    L = lum(c) + .02
    blue = (c[..., 2] > c[..., 0] * 1.5) & (c[..., 2] > .2)
    cloth_m = (R == 0) | (R == 1) | (R == 3) | (R == 5)
    other = cloth_m & ~blue
    k = max(3, S // 128) | 1
    ker = lambda n: np.ones((n, n), np.uint8)
    # the lettering across the back and the badges on chest and sleeve
    hip, sh = f.J['hips'][1], f.J['uaL'][1]; t = (P[..., 1] - hip) / (sh - hip); x = P[..., 0] / (f.J['uaL'][0] / .2)
    front = P[..., 2] > f.J['chest'][2] + .02; arm = f.coords()['arm']
    zone = ((R != 1) & (((~front) & (t > .84) & (t < 1.08) & (np.abs(x) < .22)) | (front & (t > .76) & (t < 1.0) & (x > .07) & (x < .19)))) | ((R == 1) & (arm > .12) & (arm < .4))
    lit = other & zone & (c[..., 0] > .3)
    badge = cv2.morphologyEx(lit.astype(np.uint8), cv2.MORPH_CLOSE, ker(max(5, S // 30) | 1))
    badge = (cv2.dilate(badge, ker(k * 2 + 3)) > 0) & zone
    edge = cv2.morphologyEx(blue.astype(np.uint8), cv2.MORPH_GRADIENT, ker(k)) > 0
    out = np.ones_like(L)
    for m in (blue & cloth_m, other):
        w = (m & ~edge).astype(np.float32)
        mean = cv2.GaussianBlur(L * w, (0, 0), S / 40) / (cv2.GaussianBlur(w, (0, 0), S / 40) + 1e-4)
        out = np.where(m, np.clip(L / (mean + 1e-3), .75, 1.25), out)
    out = np.where(other, 1 + (out - 1) * .4, out)
    hole = edge | badge
    w = (~hole & cloth_m).astype(np.float32)
    cov = cv2.GaussianBlur(w, (0, 0), k); fill = cv2.GaussianBlur(out * w, (0, 0), k) / (cov + 1e-4)
    out = np.where(edge, np.where(cov > .2, fill, 1.), out)
    out = np.where(badge, 1 + .05 * fbm3(P, 30, 4), out)
    # broad shading of the blue cloth only
    w = (blue & cloth_m).astype(np.float32)
    lo = cv2.GaussianBlur(L * w, (0, 0), S / 16) / (cv2.GaussianBlur(w, (0, 0), S / 16) + 1e-4)
    out = out * np.clip(lo / np.median(L[blue & cloth_m]), .85, 1.15) ** .6
    g = np.clip(out * .5, 0, 1)[..., None].repeat(3, -1)
    b.tex[..., :3] = np.where(cloth_m[..., None], g, c)
    flat = cv2.GaussianBlur((edge | other).astype(np.float32), (0, 0), 2)[..., None] * .9
    flat = np.maximum(flat, cv2.GaussianBlur(badge.astype(np.float32), (0, 0), 2)[..., None])
    flat = np.maximum(flat, .25 * cloth_m[..., None])
    b.nrm = b.nrm * (1 - flat) + np.float32([.5, .5, 1]) * flat


def cuirass(f, y0, y1, col, cl, grow=.015, rough=.5, keel=0., rows=12, cols=48, cut=.05):
    """A close-fitting shell over the trunk, from the hips to the chest."""
    P = trunk(f); cz = centre(P, (y0 + y1) / 2)
    a = np.pi + np.linspace(0, 2 * np.pi, cols + 1); ys = np.linspace(y1, y0, rows)
    Q = P[np.abs(P[:, 0]) < f.J['uaL'][0] * .98]
    R = np.array([outline(Q, y, cz, a) for y in ys])
    R = ndimage.gaussian_filter(R, (1., 1.5), mode=('nearest', 'wrap'))
    ts = np.linspace(0, 1, rows)[:, None]
    R = R + grow * (.5 + .5 * np.sin(np.clip(ts, 0, 1) * np.pi) ** .3) + keel * np.exp(-((a - 2 * np.pi) / .4) ** 2)[None] * np.sin(ts * np.pi)
    # armholes at the sides and a dip at the throat; the top edge turns in to meet the body
    dip = (cut * np.abs(np.sin(a)) ** 6 + cut * .4 * np.exp(-((a - 2 * np.pi) / .35) ** 2))[None] * (1 - ts) ** 2
    R[0] -= grow * .8
    G = np.stack([np.sin(a)[None] * R, ys[:, None] - dip + 0 * R, cz + np.cos(a)[None] * R], -1)
    V, T, UV = grid(G); T = outward(V, T, np.array([0, (y0 + y1) / 2, cz]))
    W = f.skin_to(V, n=12); W[:, [BI[b] for b in BONES if b[:2] in ('ua', 'fa', 'th')]] *= .3
    return put(f, V, T, UV, col, rough, cl, W / W.sum(1, keepdims=True), inner=0)


def wrap(f, col, cl, w=.09, lift=.012, folds=.008, seed=7):
    """A length of cloth thrown over the left shoulder, across chest and back to the right hip."""
    hip, sh = f.J['hips'][1], f.J['uaL'][1]; at = lambda t: hip + t * (sh - hip)
    P = trunk(f); cz = centre(P, at(.6)); sx = f.J['uaL'][0]
    P = P[np.abs(P[:, 0]) < sx * 1.05]
    aa0 = np.linspace(-np.pi, np.pi, 64, endpoint=False); yy0 = np.linspace(at(0), at(1.15), 40)
    RR = np.array([outline(P, y, cz, aa0, .025) for y in yy0])
    RR = ndimage.gaussian_filter(ndimage.maximum_filter(RR, (3, 3), mode=('nearest', 'wrap')), (1, 1), mode=('nearest', 'wrap'))
    # the path runs down the front, round the right side, up the back and over the left shoulder
    ctrl = np.array([[.62, 1.0, 0], [.5, .92, 1], [.15, .72, 1], [-.3, .5, 1], [-.72, .3, 1], [-.9, .22, 0], [-.72, .3, -1], [-.3, .5, -1], [.15, .72, -1], [.5, .92, -1]])
    ctrl = np.concatenate([ctrl, ctrl[:1]])
    s = np.linspace(0, len(ctrl) - 1, 73); i = np.arange(len(ctrl))
    C = np.stack([np.interp(s, i, ctrl[:, j]) for j in range(3)], 1)
    C[:-1] = ndimage.gaussian_filter1d(C[:-1], 3, axis=0, mode='wrap'); C[-1] = C[0]
    x, y, side = C[:, 0] * sx, at(C[:, 1]), C[:, 2]
    a = np.arctan2(x, side * .12)
    def rad(a, y):
        return ndimage.map_coordinates(RR, [np.clip((y - yy0[0]) / (yy0[-1] - yy0[0]) * 39, 0, 39), (a + np.pi) / (2 * np.pi) * 64 % 64], order=1, mode='grid-wrap')
    # in the plane of the cloth: across is perpendicular to the path on the unrolled trunk
    A = np.unwrap(a); M = np.stack([A * .15, y], 1)
    d = norm(np.gradient(M, axis=0)); nrm2 = np.stack([-d[:, 1], d[:, 0]], 1)
    q = np.linspace(-1, 1, 11); prof = fold_profile(seed, 4)
    G = np.zeros((len(s), len(q), 3))
    for r in range(len(s)):
        m = M[r] + nrm2[r] * (q * w)[:, None]
        aa = m[:, 0] / .15; yy = np.minimum(m[:, 1], at(1.07))
        rr = rad(aa, yy) + lift * (.5 + .5 * (1 - q ** 4)) * (1 - .6 * ss(at(.9), at(1.07), yy)) + folds * (.5 + .5 * prof(q * .3 + r * .004))
        G[r] = np.stack([np.sin(aa) * rr, yy, cz + np.cos(aa) * rr], 1)
    G[:-1] = ndimage.gaussian_filter1d(G[:-1], 1.5, axis=0, mode='wrap'); G[-1] = G[0]
    V, T, UV = grid(G); T = outward(V, T, np.array([0, at(.6), cz]))
    W = f.skin_to(V, n=12)
    return put(f, V, T, UV, col, .88, cl, W, inner=.6, th=.01)


def slim(f, y1, amt=.8):
    """Draw trouser legs in close below `y1`, as for stockings."""
    V = f.body.V; reg = REGOF[f.body.W.argmax(1)]
    for s in 'LR':
        a, b = f.J['sh' + s], f.J['ft' + s]
        m = (reg == 3) & (np.sign(V[:, 0]) == np.sign(a[0]))
        t = np.clip((V[m, 1] - a[1]) / (b[1] - a[1]), 0, 1)[:, None]; c = a + (b - a) * t
        w = ss(y1 + .03, y1 - .06, V[m, 1]) * ss(b[1] - .02, b[1] + .06, V[m, 1])
        sc = (1 - (1 - amt) * w)[:, None]
        V[m, 0] = c[:, 0] + (V[m, 0] - c[:, 0]) * sc[:, 0]; V[m, 2] = c[:, 2] + (V[m, 2] - c[:, 2]) * sc[:, 0]


def iron(f, c, reach=.13, iters=25):
    """Press the points and folds of a shirt collar flat around the neck at `c`."""
    b = f.body; inv, A = faces.adjacency(b.V0, b.T); n = A.shape[0]
    U = faces.F_u(b.V, inv, n)
    d = U - c; r = np.hypot(d[:, 0], d[:, 2])
    w = ss(reach, reach * .6, r) * ss(-.16, -.1, d[:, 1])
    S = U.copy()
    for _ in range(iters): S = S + (A @ S - S) * .7 * w[:, None]
    # keep the opening from shrinking onto the neck
    d2 = S - c; r2 = np.hypot(d2[:, 0], d2[:, 2]) + 1e-6
    k = np.maximum(1, np.minimum(r, .062) / r2); S[:, 0] = c[0] + d2[:, 0] * k; S[:, 2] = c[2] + d2[:, 2] * k
    b.V = b.V + (S - U)[inv]
    renorm(b, inv, A, U, S)
    # and even out the shading there
    t = inv[b.T]; fn = np.cross(S[t[:, 1]] - S[t[:, 0]], S[t[:, 2]] - S[t[:, 0]]); N = np.zeros_like(S)
    for j in range(3): np.add.at(N, t[:, j], fn)
    N = norm(N)
    for _ in range(4): N = norm(A @ N + N)
    b.N = norm(b.N * (1 - w[inv, None]) + N[inv] * w[inv, None])
