"""Shoulder-length set hair made for one character. A sheet of flow lines runs from a side parting over the skull,
falls free behind the ears and turns under at the shoulders. A groomed cap (groom.py) just beneath it draws the
hairline, and layered ribbons of strands cut from the sheet give the hair its body."""
import numpy as np, cv2
from scipy import ndimage
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from geo import *
import gnm, hair, groom
from groom import C0, to_sph, grid_lookup, dome

ZC = 0.005                         # axis the hanging hair falls around


def skull(d):
    a, b, _ = to_sph(C0 + d)
    return grid_lookup(dome(), a, b)


def arc(P): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]


def resample(P, n):
    s = arc(P); t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, P[:, i]) for i in range(P.shape[1])], 1)


def grid_tris(R, Cn, o=0, rows=None, cols=None):
    rows = np.arange(R) if rows is None else np.asarray(rows); cols = np.arange(Cn) if cols is None else np.asarray(cols)
    a = (rows[:-1, None] * Cn + cols[None, :-1]).ravel() + o; b = (rows[:-1, None] * Cn + cols[None, 1:]).ravel() + o
    c = (rows[1:, None] * Cn + cols[None, 1:]).ravel() + o; d = (rows[1:, None] * Cn + cols[None, :-1]).ravel() + o
    return np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b], 1)])


def outward(P):
    """Broad outward direction of the hair mass at P."""
    r = np.array(P - np.array([0, 0.30, ZC]), float); r[..., 1] = np.maximum(r[..., 1], 0)
    return norm(r)


def g3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))


# ------------------------------------------------------------------ texture
def strands(w, h, rng, count, clumps, clump, drift, length, edge, S=2, width=0.75, alpha=0.85, margin=0.04):
    W, H = w * S, h * S; K = 64; t = np.linspace(0, 1, K)[None]
    cx = np.sort(rng.uniform(margin, 1 - margin, clumps)); cph = rng.uniform(0, 6.28, clumps); cval = rng.normal(0, 0.05, clumps)
    cend = rng.uniform(*length, clumps); cdep = rng.random(clumps); cfr = rng.uniform(0.7, 1.6, clumps)
    x0 = rng.uniform(margin, 1 - margin, count)
    ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, 0.6 / clumps, (count, clumps)), 1)
    off = np.abs(x0 - 0.5) / 0.5
    y1 = np.clip(lerp(rng.uniform(*length, count), cend[ci], 0.55) + rng.normal(0, 0.025, count) - edge * off ** 3, 0.4, 0.995)
    y = y1[:, None] * t
    pull = np.clip(clump * ss(0.25, 1.0, y) * rng.uniform(0.5, 1.3, (count, 1)), 0, 0.9)
    x = lerp(x0[:, None], cx[ci][:, None], pull)
    sc = 256 / w
    x = x + drift * sc * np.sin(y * 6.28 * cfr[ci][:, None] + cph[ci][:, None])
    x = x + drift * sc * 0.6 * np.sin(y * 6.28 * rng.uniform(0.8, 2.5, (count, 1)) + rng.uniform(0, 6.28, (count, 1)))
    x = x + rng.normal(0, drift * sc, (count, 1)) * y
    dep = np.clip(cdep[ci] * 0.5 + rng.random(count) * 0.5, 0, 1); o = np.argsort(dep)
    v = cval[ci] + rng.normal(0, 0.07, count)
    val = np.stack([0.47 + v, 0.53 + v], 1) * (0.9 + 0.2 * dep)[:, None]
    img = np.zeros((H, H, 3)); img[..., 0] = 0.45; acc = np.zeros((H, H))  # the splatter takes a square
    wid = width * S * rng.uniform(0.6, 1.4, count)
    groom._splat(np.stack([x * W, y * (H - 1)], -1)[o], np.full(count, K, np.int64), val[o], rng.random(count), dep[o], wid[o],
                 alpha * rng.uniform(0.6, 1.1, count), img, acc)
    small = lambda a: cv2.resize(a[:, :W].astype(np.float32), (w, h), interpolation=cv2.INTER_AREA).astype(float)
    return small(img[..., 0]), small(acc), small(img[..., 1])


# ------------------------------------------------------------------ mesh assembly
class Mesh:
    def __init__(self): self.parts = []

    def add(self, G, N, T, uv, shade, tint=0.0, alpha=1.0, rnd=0.3, keep=(1, 1)):
        """G [R,C,3] grid. keep: whether this part survives in each lower LOD."""
        sh = G.shape[:2]; f = lambda v: np.broadcast_to(np.asarray(v, float), sh).copy()
        self.parts.append(dict(G=G, N=N, T=T, uv=uv, shade=f(shade), tint=f(tint), alpha=f(alpha), rnd=f(rnd), keep=keep))

    def arrays(self):
        off = np.cumsum([0] + [p['G'].shape[0] * p['G'].shape[1] for p in self.parts])
        V = np.concatenate([p['G'].reshape(-1, 3) for p in self.parts])
        T = np.concatenate([grid_tris(*p['G'].shape[:2], o) for p, o in zip(self.parts, off)])
        return V, T, off

    def occlude(self, k=0.6, radius=0.05, extra=None):
        V, T, off = self.arrays()
        N = np.concatenate([p['N'].reshape(-1, 3) for p in self.parts])
        H = gnm.head(); HT = H.T[H.faces(H.g('skin_exterior'))]
        OV, OT = np.concatenate([V, H.V]), np.concatenate([T, HT + len(V)])
        if extra is not None: OT = np.concatenate([OT, extra[1] + len(OV)]); OV = np.concatenate([OV, extra[0]])
        ao = ao_points(V, N, OV, OT, 48, radius, 512, 0.003)
        for p, a, b in zip(self.parts, off[:-1], off[1:]):
            o = ndimage.gaussian_filter(ao[a:b].reshape(p['shade'].shape), 0.8, mode='nearest')
            p['shade'] = p['shade'] * (1 - k + k * o)

    def emit(self, hm):
        V, T, off = self.arrays()
        cat = lambda key: np.concatenate([p[key].reshape(len(p['G']) * p['G'].shape[1], *p[key].shape[2:]) for p in self.parts])
        att = np.stack([cat('shade'), cat('rnd'), cat('tint'), cat('alpha')], 1)
        hm.shells.append((V, T, cat('uv'), cat('T'), cat('N'), att))
        lods = []
        for l, sr in enumerate((2, 3)):
            tl = []
            for p, o in zip(self.parts, off):
                if not p['keep'][l]: continue
                R, Cn = p['G'].shape[:2]
                rows = np.unique(np.r_[np.arange(0, R, sr), R - 1])
                step = 1 if l == 0 else 2
                cols = np.unique(np.r_[np.arange(0, Cn, step), Cn - 1])
                tl.append(grid_tris(R, Cn, o, rows, cols))
            lods.append(np.concatenate(tl))
        hm.lods = lods


def carry(P, up, hold):
    """Normals along a path: `up` where hold is 1, carried round bends where it is 0."""
    T = norm(np.gradient(P, axis=0)); N = np.zeros_like(P); n = up[0]
    for i in range(len(P)):
        n = lerp(n, up[i], hold[i]); n = n - T[i] * (n @ T[i]); n = norm(n); N[i] = n
    return T, N


def ribbon(P, N, w, d, M=5):
    """Rounded ribbon along P. w: width, d: height of its crown."""
    T = norm(np.gradient(P, axis=0)); S = norm(np.cross(T, N)); N = norm(np.cross(S, T))
    u = np.linspace(-1, 1, M)[None, :, None]
    w = np.broadcast_to(w, (len(P),))[:, None, None]; d = np.broadcast_to(d, (len(P),))[:, None, None]
    G = P[:, None] + S[:, None] * u * w / 2 + N[:, None] * d * (0.5 - u ** 2)
    slope = (-2 * u) * d / np.maximum(w / 2, 1e-4)
    return G, norm(N[:, None] - S[:, None] * slope), np.repeat(T[:, None], M, 1)


def roll(P, toward, R, turn, n=12, tight=0.3):
    """Continue path P into a curl of radius R bending toward `toward`."""
    d0 = norm(P[-1] - P[-3]); c = np.asarray(toward, float); c = norm(c - d0 * (c @ d0))
    th = np.linspace(0, turn, 40); dt = th[1]; Q = [P[-1]]
    for t in th[1:]:
        m = t - dt / 2; Q.append(Q[-1] + (d0 * np.cos(m) + c * np.sin(m)) * R * (1 - tight * t / turn) * dt)
    return resample(np.array(Q), n + 1)[1:], c


def fit_to(head):
    """Smooth displacement from the template head to one character's head, fading out below the skull."""
    import people, kit, faces
    def make():
        H = gnm.head(); D = (people.make_head(head)['V'] - H.V) * kit.neck_blend()[:, None]
        k = H.g('skin_exterior') & ~H.g('ears') & (H.V[:, 1] > 0.24)
        return H.V[k][::3], smooth(D, faces.head_adj(), 30)[k][::3]
    V, D = cached(f'fit_{head}', make); tree = cKDTree(V)
    def f(P):
        sh = P.shape; Q = P.reshape(-1, 3); d, i = tree.query(Q, k=24)
        w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
        out = (D[i] * w[..., None]).sum(1) * (1 - 0.6 * ss(0.03, 0.12, d[:, :1]))
        return (Q + out).reshape(sh)
    return f


# ------------------------------------------------------------------ atlas: the cap in one corner, panels of strands around it
AW, AH, CAP = 1024, 1280, 768
# (x, y, w, h, kind) in pixels
PANELS = [(768, 0, 256, 1280, 'full'), (0, 768, 192, 512, 'full'), (192, 768, 192, 512, 'lock'), (384, 768, 192, 512, 'lock'), (576, 768, 192, 512, 'wisp')]


def to_uv(x, y): return np.stack([np.asarray(x) / AW, 1 - np.asarray(y) / AH], -1)


def panel_uv(k, u, v):
    x, y, w, h, _ = PANELS[k]; p = 4
    return to_uv(x + p + np.clip(u, 0, 1) * (w - 2 * p), y + p + np.clip(v, 0, 1) * (h - 2 * p))


def bake_panels(contrast=1.4, seed=4):
    rng = np.random.default_rng(seed); out = np.zeros((AH, AW, 2)); out[..., 0] = 0.5
    for x, y, w, h, kind in PANELS:
        yy = (np.arange(h) / (h - 1))[:, None]; xx = (np.arange(w) / (w - 1))[None]
        m = w / 256
        if kind == 'full':
            I, A, D = strands(w, h, rng, int(1500 * m), int(10 * m), 0.5, 0.012, (0.92, 1.0), 0.05)
            core = ss(0.03, 0.14, xx) * ss(0.97, 0.86, xx) * (1 - ss(0.84, 0.94, yy))
        elif kind == 'lock':
            I, A, D = strands(w, h, rng, int(1100 * m), 6, 0.6, 0.016, (0.88, 1.0), 0.10, margin=0.07)
            core = ss(0.08, 0.28, xx) * ss(0.92, 0.72, xx) * (1 - ss(0.76, 0.90, yy))
        else:
            I, A, D = strands(w, h, rng, 220, 6, 0.6, 0.02, (0.7, 1.0), 0.1, margin=0.1, alpha=0.7)
            core = 0 * A
        A = np.maximum(np.clip(A * 1.2, 0, 1), core) * ss(0.0, 0.05, xx) * ss(1.0, 0.95, xx)
        if kind != 'full' or y > 0:
            # roots come in strand by strand
            st = ndimage.gaussian_filter(rng.standard_normal(w), 1.5); st = st / st.std()
            A = A * ss(0.0, 0.10, yy - 0.05 - 0.03 * st[None] - 0.06 * (np.abs(xx - 0.5) * 2) ** 2)
        known = A > 0.3
        I = np.where(known, I, ndimage.gaussian_filter(dilate(I, known), 3))
        band = ndimage.gaussian_filter(rng.standard_normal((h // 16, w // 16 + 1)), (3, 2)); band /= band.std()
        band = cv2.resize(band.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        rel = ndimage.gaussian_filter(D, (16, 4)) - ndimage.gaussian_filter(D, (40, 20))
        I = 0.5 + contrast * ((I - I[known].mean()) * 1.1 + 0.03 * band + 0.15 * rel)
        out[y:y + h, x:x + w] = np.stack([np.clip(I, 0, 1), np.clip(A, 0, 1)], -1)
    return out


def curve(pts, n):
    pts = np.asarray(pts, float); s = arc(pts)
    return CubicSpline(s / s[-1], pts, bc_type='natural')(np.linspace(0, 1, n))


def on(x, y, z, h=0.0):
    """The point of the skull nearest the direction of (x, y, z), lifted by h."""
    e = norm(np.array([x, y, z], float) - C0); return C0 + e * (skull(e) + h)


class Flow:
    """A sheet of flow lines interpolated between key guides. Each guide: (s, points, curl dict).
    t runs 0..1 along the fall and 1..2 through the curl."""
    NS = 61

    def __init__(self, keys, n=30, nc=12):
        self.s = np.array([k[0] for k in keys]); self.n, self.nc = n, nc
        G, D = [], []
        for _, pts, cu in keys:
            P = resample(curve(pts, 120), n)
            Q, c = roll(P, cu['to'], cu['R'], cu['turn'], nc, cu.get('tight', 0.3))
            G.append(np.concatenate([P, Q])); D.append(c)
        self.G = np.array(G); self.D = np.array(D)
        self.ss = np.linspace(self.s[0], self.s[-1], self.NS)
        self.F = ndimage.gaussian_filter1d(CubicSpline(self.s, self.G, axis=0, bc_type='natural')(self.ss), 2.0, axis=0, mode='nearest')
        self.C = norm(np.stack([np.interp(self.ss, self.s, self.D[:, i]) for i in range(3)], 1))
        F = self.F.transpose(1, 0, 2)
        ref = outward(F)
        N = norm(np.cross(np.gradient(F, axis=0), np.gradient(F, axis=1)))
        if (N[:n] * ref[:n]).sum() < 0: N = -N
        idx = np.arange(n + nc)
        for j in range(F.shape[1]):
            u = norm(lerp(norm(lerp(N[:, j], ref[:, j], 0.3)), -self.C[j], (ss(n - 8, n - 1, idx) * 0.7)[:, None]))
            _, N[:, j] = carry(F[:, j], u, (idx < n).astype(float))
        self.N = norm(ndimage.gaussian_filter(N, (1.0, 1.5, 0), mode='nearest')).transpose(1, 0, 2)

    def at(self, s, t):
        s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float))
        fi = (np.clip(s, self.s[0], self.s[-1]) - self.s[0]) / (self.s[-1] - self.s[0]) * (self.NS - 1)
        fj = np.clip(np.where(t <= 1, t * (self.n - 1), self.n - 1 + (t - 1) * self.nc), 0, self.n + self.nc - 1)
        f = lambda A: np.stack([ndimage.map_coordinates(A[..., i], [fi, fj], order=1, mode='nearest') for i in range(3)], -1)
        return f(self.F), norm(f(self.N))


def along(t0, t1, rows, share=0.68):
    if t1 <= 1: return np.linspace(t0, t1, rows)
    a = int(round(rows * share)); return np.r_[np.linspace(t0, 1, a), np.linspace(1, t1, rows - a + 1)[1:]]


def card(M, fl, s0, w, t0=0.0, t1=2.0, off=0.0, k=0, shade=0.75, rows=22, cols=4, dome_=0.004, drift=0.0, taper=0.4, root=0.7,
         sink=0.006, flip=False, rnd=0.3, keep=(1, 1), broad=0.5, tilt=0.0, feather=0.15, deep=0.0, curlshade=0.85, rim=0.06, face=None, lift=0.0, wav=0.0, ph=0.0):
    """A card cut from the flow sheet around s0, `w` wide in s."""
    t = along(t0, t1, rows); q = np.linspace(0, 1, rows); u = np.linspace(-1, 1, cols)
    ww = w * lerp(root, 1, ss(0, 0.25, q)) * (1 - taper * ss(0.6, 1, q))
    S = s0 + drift * q[:, None] + u[None] * ww[:, None] / 2
    P, N = fl.at(S, t[:, None] + 0 * S)
    h = off + dome_ * (0.5 - u[None] ** 2) * ss(0, 0.2, q)[:, None] - sink * (1 - ss(0, 0.2, q))[:, None] + tilt * u[None] * ss(0, 0.3, q)[:, None]
    h = h + (lift * ss(0.5, 1.2, t) + wav * np.sin(t * 14 + ph) * ss(0.5, 0.8, t))[:, None]
    h = h - deep * (ss(0.5, 0.8, t) * (1 - 0.5 * ss(1.0, 2.0, t)))[:, None]
    G = P + N * h[..., None]
    GN = norm(np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)))
    if (GN * N).sum() < 0: GN = -GN
    GN = norm(lerp(GN, N, broad))
    if face is not None: GN = norm(GN + np.asarray(face) * ss(0.6, 0.9, t)[:, None, None])
    uu = (u + 1) / 2
    if flip: uu = uu[::-1]
    U, V = np.meshgrid(uu, q)
    sh = shade * lerp(1.0, curlshade, ss(1.2, 2.0, t))[:, None] * (1 - rim * u ** 2)[None]
    M.add(G, GN, norm(np.gradient(G, axis=0)), panel_uv(k, U, V), sh, 0.0, (ss(-0.02, feather, q) if feather else np.ones(rows))[:, None], rnd, keep)
    return G


def lip(M, fl, sg, a0, a1, depth, t0=0.55, t1=1.95, k=2, shade=0.75, rows=20, cols=4, rnd=0.3, keep=(1, 1), bulge=0.8, inset=0.02, look=None, mix=0.4, v0=0.25, grow=0.0, dark=0.72):
    """Hair wrapping round the front edge of the sheet, from its outside (angle 0) to its inside (pi)."""
    t = along(t0, t1, rows, 0.5); q = np.linspace(0, 1, rows)
    P, N = fl.at(np.full(rows, sg * (1 - inset)), t); B, _ = fl.at(np.full(rows, sg * (1 - inset - 0.12)), t)
    E = P - B; E = norm(ndimage.gaussian_filter1d(norm(E - N * (E * N).sum(1, keepdims=True)), 1.5, axis=0, mode='nearest'))
    d = (depth * ss(t0, 0.85, t) * (1 - 0.5 * ss(1.0, 2.0, t)))[:, None, None] + 0.002
    a = np.linspace(a0, a1, cols)[None, :, None]
    cen = P[:, None] - N[:, None] * d / 2
    G = cen + N[:, None] * np.cos(a) * (d / 2 + grow) + E[:, None] * np.sin(a) * (d / 2 * bulge + grow)
    GN = norm(N[:, None] * np.cos(a) + E[:, None] * np.sin(a))
    if look is not None: GN = norm(lerp(GN, np.broadcast_to(look, GN.shape), mix))
    U, V = np.meshgrid(np.linspace(0, 1, cols), lerp(v0, 1, q))
    sh = shade * lerp(1.0, dark, np.clip(a[..., 0] / np.pi, 0, 1)) * lerp(1.0, 0.88, ss(1.2, 2.0, t))[:, None]
    M.add(G, GN, norm(np.gradient(G, axis=0)), panel_uv(k, U, V), sh, 0.0, ss(-0.02, 0.25, q)[:, None], rnd, keep)
    return G


def sweepcard(M, fl, sg, s, depth, push, w, look, t0=0.55, t1=1.95, k=2, shade=0.75, rows=20, cols=4, rnd=0.3, keep=(1, 1), mix=0.8, v0=0.25, dome_=0.005, taper=0.5, broad=0.5, feather=0.3):
    """A ribbon following the sheet at s, set `depth` inside it, whose face turns toward `look`."""
    t = along(t0, t1, rows, 0.5); q = np.linspace(0, 1, rows)
    P, N = fl.at(np.full(rows, sg * s), t)
    g = ss(t0, 0.9, t)
    P = P - N * (depth * g * (1 - 0.45 * ss(1.0, 2.0, t)))[:, None] + np.asarray(push) * g[:, None]
    T = norm(np.gradient(P, axis=0))
    F = norm(lerp(N, np.broadcast_to(look, P.shape), (mix * ss(0, 0.45, q))[:, None]))
    F = norm(ndimage.gaussian_filter1d(norm(F - T * (F * T).sum(1, keepdims=True)), 1.5, axis=0, mode='nearest'))
    ww = w * lerp(0.5, 1, ss(0, 0.35, q)) * (1 - taper * ss(0.65, 1, q))
    G, GN, GT = ribbon(P, F, ww, dome_, cols)
    U, V = np.meshgrid(np.linspace(0, 1, cols), lerp(v0, 1, q))
    M.add(G, norm(lerp(GN, norm(F + N * 0.6)[:, None] + 0 * GN, broad)), GT, panel_uv(k, U, V), (shade * lerp(1.0, 0.9, ss(1.2, 2.0, t)))[:, None], 0.0, ss(-0.02, feather, q)[:, None], rnd, keep)


# ------------------------------------------------------------------ the woman in red
# Proportions of the style. Lengths in metres of the template head.
DEF = dict(wide=1.02, end=-0.004, R=0.035, turn=3.6, tilt=0.2, fwd=0.010, Rb=0.017, turnb=3.0, tight=0.28, lk=0.85,
           tall=0.013, arch=0.008, lowR=0.020, slim=0.005, slimL=0.007, flare=0.006, backL=0.014, backR=0.008, wave=0.008,
           contrast=1.4, under=0.003, rise=0.016, drop=0.014, edge=0.004,
           n=18, cw=0.20, depth=0.03, lips=3, inner=2, fill=5, fw=0.036, t0=0.08, dome_=0.008, broad=0.4, loose=0.6,
           ao=0.55, form=1.5, shade=0.84, capshade=0.76, rim=0.2, var=0.09, seed=3)


def guides(o):
    Wd = o['wide']; f = o['fwd']; e = o['end']
    def hang(az, y, rx, rz):
        r = 1 / np.sqrt((np.sin(az) / rx) ** 2 + (np.cos(az) / rz) ** 2); return np.array([r * np.sin(az), y, r * np.cos(az)])
    def key(s, sg, head, az=0.0, side=0.0, low=None):
        if low is None:
            yE = lerp(0.170, 0.185, side) + e
            low = [hang(az, 0.285, 0.104, 0.100), hang(az, 0.235, lerp(0.106, 0.112, side), 0.104), hang(az, yE, lerp(0.112, 0.130, side) * Wd, 0.108)]
        else:
            low = [np.array([p[0] * (Wd if i == 2 else 1), p[1] + (e if i == 2 else 0), p[2] + f * side * i / 2]) for i, p in enumerate(low)]
        rad = norm([low[-1][0], 0, low[-1][2]])
        to = norm(lerp(-rad, norm([-sg, 0, o['tilt']]), side))
        k = o['lk'] if sg > 0 else 1.0
        return (s, [np.asarray(p, float) for p in head] + low, dict(to=to, R=lerp(o['Rb'], o['R'] * k, side), turn=lerp(o['turnb'], o['turn'], side), tight=o['tight']))
    S = on
    back = [S(0.012, 0.40, 0.000, 0.016), S(0.004, 0.398, -0.02, 0.020), S(0, 0.385, -0.04, 0.021), S(0, 0.365, -0.055, 0.022), S(0, 0.345, -0.064, 0.023), S(0, 0.322, -0.069, 0.025)]
    # the parting runs back from (0.034, 0.362, 0.104) on her left; the heavier side sweeps across to her right
    right = [
        key(0.00, -1, [S(0.040, 0.360, 0.100, 0.004), S(0.022, 0.366, 0.110, 0.012), S(-0.008, 0.364, 0.113, 0.016), S(-0.040, 0.350, 0.100, 0.018), S(-0.062, 0.326, 0.078, 0.018), S(-0.074, 0.310, 0.040, 0.020)],
            side=1.0, low=[(-0.102, 0.285, 0.012), (-0.110, 0.238, 0.010), (-0.130, 0.188, 0.018)]),
        key(0.08, -1, [S(0.040, 0.368, 0.094, 0.008), S(0.018, 0.378, 0.100, 0.024), S(-0.016, 0.378, 0.100, 0.028), S(-0.048, 0.366, 0.086, 0.030), S(-0.068, 0.344, 0.062, 0.030), S(-0.077, 0.322, 0.028, 0.028)],
            side=1.0, low=[(-0.108, 0.285, -0.004), (-0.116, 0.238, -0.008), (-0.134, 0.186, -0.002)]),
        key(0.20, -1, [S(0.038, 0.382, 0.080, 0.012), S(0.012, 0.392, 0.084, 0.028), S(-0.026, 0.392, 0.078, 0.031), S(-0.056, 0.380, 0.062, 0.031), S(-0.072, 0.360, 0.040, 0.030), S(-0.078, 0.334, 0.010, 0.029)],
            side=0.9, low=[(-0.108, 0.285, -0.024), (-0.116, 0.238, -0.030), (-0.132, 0.182, -0.026)]),
        key(0.36, -1, [S(0.034, 0.394, 0.060, 0.014), S(0.006, 0.402, 0.060, 0.027), S(-0.030, 0.400, 0.050, 0.029), S(-0.056, 0.388, 0.032, 0.028), S(-0.070, 0.368, 0.010, 0.027), S(-0.074, 0.342, -0.012, 0.027)],
            side=0.6, low=[(-0.100, 0.285, -0.046), (-0.108, 0.238, -0.052), (-0.122, 0.176, -0.052)]),
        key(0.55, -1, [S(0.028, 0.402, 0.036, 0.016), S(0.000, 0.406, 0.030, 0.024), S(-0.030, 0.402, 0.016, 0.025), S(-0.050, 0.390, -0.004, 0.025), S(-0.060, 0.370, -0.022, 0.025), S(-0.062, 0.345, -0.036, 0.026)], -2.42, 0.25),
        key(0.76, -1, [S(0.020, 0.404, 0.016, 0.016), S(0.000, 0.404, 0.004, 0.022), S(-0.018, 0.398, -0.014, 0.023), S(-0.030, 0.384, -0.032, 0.023), S(-0.036, 0.364, -0.046, 0.024), S(-0.038, 0.340, -0.056, 0.025)], -2.78, 0.05),
        key(1.00, -1, back, np.pi, 0.0)]
    left = [
        key(0.00, 1, [S(0.030, 0.361, 0.106, 0.004), S(0.046, 0.364, 0.096, 0.012), S(0.058, 0.358, 0.084, 0.016), S(0.067, 0.346, 0.070, 0.018), S(0.073, 0.330, 0.054, 0.019), S(0.077, 0.314, 0.034, 0.020)],
            side=1.0, low=[(0.102, 0.285, 0.006), (0.110, 0.238, 0.004), (0.128, 0.188, 0.010)]),
        key(0.12, 1, [S(0.030, 0.372, 0.094, 0.008), S(0.048, 0.380, 0.086, 0.022), S(0.062, 0.376, 0.070, 0.026), S(0.071, 0.364, 0.052, 0.027), S(0.076, 0.348, 0.034, 0.027), S(0.078, 0.328, 0.016, 0.027)],
            side=0.95, low=[(0.108, 0.285, -0.014), (0.116, 0.238, -0.018), (0.132, 0.185, -0.014)]),
        key(0.30, 1, [S(0.028, 0.388, 0.072, 0.012), S(0.046, 0.394, 0.062, 0.024), S(0.060, 0.390, 0.044, 0.026), S(0.070, 0.378, 0.024, 0.027), S(0.074, 0.360, 0.004, 0.027), S(0.074, 0.338, -0.012, 0.027)],
            side=0.65, low=[(0.102, 0.285, -0.042), (0.109, 0.238, -0.048), (0.122, 0.177, -0.048)]),
        key(0.52, 1, [S(0.024, 0.400, 0.046, 0.015), S(0.040, 0.402, 0.034, 0.023), S(0.052, 0.396, 0.016, 0.024), S(0.060, 0.384, -0.004, 0.025), S(0.063, 0.366, -0.022, 0.025), S(0.062, 0.342, -0.036, 0.026)], 2.45, 0.25),
        key(0.76, 1, [S(0.018, 0.404, 0.022, 0.016), S(0.026, 0.403, 0.006, 0.021), S(0.032, 0.396, -0.014, 0.022), S(0.036, 0.382, -0.032, 0.023), S(0.038, 0.362, -0.046, 0.024), S(0.038, 0.340, -0.056, 0.025)], 2.80, 0.05),
        key(1.00, 1, back, np.pi, 0.0)]
    return [(s - 1, p, c) for s, p, c in right] + [(1 - s, p, c) for s, p, c in left[-2::-1]]


def reshape(fl, o):
    """Broad adjustments to the sheet: a taller crest, closer sides, the wave drawn down over her right temple."""
    F = fl.F; x, y, z = F[..., 0], F[..., 1], F[..., 2]
    D = np.zeros_like(F)
    D[..., 1] += o['tall'] * g3(F, [-0.01, 0.42, 0.08], [0.075, 0.05, 0.07])
    side = ss(0.05, 0.10, np.abs(x)) * ss(0.17, 0.24, y) * ss(0.43, 0.37, y)
    D[..., 0] -= np.sign(x) * np.where(x < 0, o['slim'], o['slimL']) * side
    D[..., 1] -= o['lowR'] * g3(F, [-0.07, 0.36, 0.09], [0.04, 0.04, 0.05])
    D[..., 2] += o['lowR'] * 0.4 * g3(F, [-0.07, 0.36, 0.09], [0.04, 0.04, 0.05])
    D[..., 0] += np.sign(x) * o['flare'] * ss(0.06, 0.10, np.abs(x)) * np.exp(-((y - 0.235) / 0.035) ** 2)
    # draw the front edges back behind the ears
    bk = ss(0.05, 0.10, np.abs(x)) * ss(0.38, 0.30, y) * ss(0.16, 0.24, y)
    D[..., 2] -= np.where(x < 0, o['backR'], o['backL']) * bk
    D[..., 1] += o['arch'] * g3(F, [0.0, 0.38, 0.12], [0.04, 0.03, 0.04])
    fl.F = F + D


def make_cap(fl, o):
    """A groomed cap just beneath the sheet, combed the same way, which draws the hairline."""
    import hairstyles
    s, t = np.meshgrid(np.linspace(-1, 1, 160), np.linspace(0, 0.75, 60), indexing='ij')
    P, _ = fl.at(s, t); T = norm(np.gradient(P, axis=1)); P = P.reshape(-1, 3); T = T.reshape(-1, 3)
    a, b, r = to_sph(P); h = r - grid_lookup(dome(), a, b)
    Q = C0 + norm(P - C0) * grid_lookup(dome(), a, b)[:, None]
    tree = cKDTree(Q)
    def near(X):
        d, i = tree.query(X, k=12); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True)
        return d[:, 0], (h[i] * w).sum(1), (T[i] * w[..., None]).sum(1)
    base = hairstyles.hairline(soft=1.0, ear=-0.010)
    def line(X):
        X = np.asarray(X).reshape(-1, 3); d, _, _ = near(X)
        az = np.arctan2(X[:, 0], X[:, 2] - 0.02)
        nat = base(X) + o['drop'] * np.interp(-az, [0.3, 0.9, 1.2, 1.5], [0, 1, 1, 0])
        cover = o['edge'] - d
        # hair covers the natural scalp and reaches under the edge of the sweep
        return np.maximum(nat, np.where((X[:, 1] > 0.30) & (np.abs(az) < 1.9), cover, -1))
    def thick(X, N, e):
        d, hh, _ = near(X)
        v = np.clip(hh - o['under'], 0.004, 0.05)
        r = np.clip(e / o['rise'], 0, 1); r = np.sqrt(1 - (1 - r) ** 2)
        az = np.abs(np.arctan2(X[:, 0], X[:, 2] - 0.02))
        r = lerp(r, 1.0, ss(0.33, 0.30, X[:, 1]) * ss(1.6, 1.9, az))
        return v * r
    def flow(X, N):
        d, _, f = near(X); return norm(f)
    return groom.Groom(line, thick, flow, lambda P, e: 0.12 + 0 * e, 7, tex=CAP, strands=22000, clumps=140, clump=0.6, clump_var=0.05, var=0.07, relief=0.25,
                       jitter=0.03, wave=0.05, wave_f=50, fade=0.005, solid=0.010, wobble=0.002, ragged=0.004, edge_cards=0, cards=0, smooth=3.0, taper_low=0.0,
                       over=0.004, contrast=o['contrast'] * 1.2)


def set_hair(name, **kw):
    o = {**DEF, **kw}; rng = np.random.default_rng(o['seed']); M = Mesh()
    fl = Flow(guides(o)); reshape(fl, o)
    g = make_cap(fl, o); tex = g.bake()
    t_ = np.arange(fl.n + fl.nc); s_ = fl.ss[:, None]
    amp = o['wave'] * ss(fl.n * 0.55, fl.n * 0.8, t_)[None] * (1 - ss(fl.n - 2, fl.n + 6, t_))[None]
    fl.F = fl.F + fl.N * (amp * np.sin(t_[None] * 0.6 + s_ * 6 + 1.0))[..., None]
    sh = o['shade']
    def layer(count, off, shade, kinds, w=1.0, t0=None, t1=(1.8, 2.0), lo=-1.0, hi=1.0, keep=(1, 1), **a):
        t0 = t0 or (o['t0'], o['t0'] + 0.15)
        a = {'dome_': o['dome_'], 'broad': o['broad'], 'rim': o['rim'], **a}
        for i in range(count):
            ww = o['cw'] * w * rng.uniform(0.85, 1.2)
            s = np.clip(lerp(lo, hi, (i + 0.5 + rng.uniform(-0.3, 0.3)) / count), -1 + ww * 0.45, 1 - ww * 0.45)
            card(M, fl, s, ww, rng.uniform(*t0), rng.uniform(*t1), off + rng.uniform(-0.0015, 0.0015), int(rng.choice(kinds)), shade * rng.uniform(1 - o['var'], 1 + o['var'] * 0.6),
                 drift=rng.normal(0, 0.025 * (1 + o['loose'])), flip=bool(rng.integers(2)), rnd=rng.random(), keep=keep if not callable(keep) else keep(i), tilt=rng.normal(0, 0.0012), lift=np.clip(rng.normal(0, 0.004), -0.006, 0.006) * o['loose'], wav=0.004 * o['loose'], ph=rng.uniform(0, 6.28), **a)
    n = o['n']
    layer(n // 2, -0.006, sh * 0.8, (0, 1), 1.6, t0=(0.45, 0.5), rows=16, taper=0.25, dome_=0.003, sink=0.004)
    for sg in (-1, 1):
        lo, hi = sorted((sg * 1.0, sg * 0.5)); look = np.array([sg * 0.5, 0.1, 1.0])
        for j in range(o['inner']):
            f = (j + 1) / o['inner']
            layer(3, 0.0, sh * lerp(0.8, 0.6, f), (1,), 1.5, t0=(0.5, 0.55), t1=(1.6, 1.95), lo=lo, hi=hi, rows=14, cols=3, keep=(1, 0), deep=o['depth'] * f, dome_=0.002, sink=0.0, face=look * 0.8)
        for i in range(o['fill']):
            f = (i + 0.5) / o['fill']
            dp = o['depth'] * ((i * 0.618 + 0.15) % 1)
            sweepcard(M, fl, sg, 0.97 - 0.2 * f, dp, (0, 0, 0.01 * (1 - f)), o['fw'] * rng.uniform(0.8, 1.2), norm(look), 0.5 + 0.1 * rng.random(), rng.uniform(1.7, 2.0),
                      (0, 2, 1, 3)[i % 4], sh * lerp(1.0, 0.7, dp / o['depth']), rnd=rng.random(), keep=(1, i % 2), rows=18)
        for i in range(o['lips']):
            a0 = lerp(-0.4, 2.0, i / max(o['lips'] - 1, 1))
            lip(M, fl, sg, a0, a0 + 1.6, o['depth'], 0.5 + 0.08 * rng.random(), rng.uniform(1.75, 2.0), (0, 2, 1, 3)[i % 4], sh, rnd=rng.random(), keep=(1, i % 2), look=norm(look), grow=0.0015 * (i % 2), rows=18)
    layer(n, 0.001, sh, (1, 2, 3, 0), 1.1, keep=lambda i: (1, i % 2), feather=0.2)
    layer(n // 2, 0.005, sh * 1.04, (2, 3), 0.8, t0=(o['t0'] + 0.05, 0.45), rows=20, keep=(1, 0), feather=0.2)
    layer(6, 0.007, sh * 1.05, (4,), 0.6, t0=(0.3, 0.55), rows=16, cols=3, keep=(0, 0), feather=0.2, lo=-0.8, hi=0.8)
    return finish(name, M, g, tex, o)


def finish(name, M, g, tex, o, head='reddress'):
    import topo
    atlas = bake_panels(o['contrast'])
    t = tex.copy(); kn = t[..., 1] > 0.5; t[..., 0] = np.clip(t[..., 0] - t[..., 0][kn].mean() + 0.5, 0, 1)
    atlas[:CAP, :CAP] = t
    groom.save_hair(atlas, name, 86)
    V, N, F, uv, T = g.shell(22, 52)
    x = uv[:, 0] * CAP; y = (1 - uv[:, 1]) * (CAP + CAP // 4)
    e = g.at(g.E, V)
    fit = fit_to(head)
    for p in M.parts: p['G'] = fit(p['G'])
    V = fit(V)
    M.occlude(o['ao'], extra=(V, T))
    def form(P, Nn):
        # light gathered from above: crests lift, undersides and the hollow beside the neck fall away
        up = Nn[..., 1]; r = np.hypot(P[..., 0], P[..., 2] - ZC)
        return 1 + o['form'] * (0.16 * up - 0.22 * ss(0.115, 0.075, r) * ss(0.30, 0.25, P[..., 1]))
    for p in M.parts: p['shade'] = p['shade'] * form(p['G'], p['N'])
    hm = hair.HairMesh(); M.emit(hm)
    cv, ct, cuv, ctan, cn, catt = hm.shells.pop()
    att = np.stack([(o['capshade'] - 0.14 + 0.14 * ss(0, 0.03, e)) * form(V, N), np.full(len(V), 0.5), np.zeros(len(V)), np.ones(len(V))], 1)
    cuv0 = to_uv(x, y)
    hm.shells.append((np.vstack([V, cv]), np.vstack([T, ct + len(V)]), np.vstack([cuv0, cuv]), np.vstack([F, ctan]), np.vstack([N, cn]), np.vstack([att, catt])))
    hm.lods = [np.vstack([simplify(V, T, int(len(T) * f), cuv0, [0.5, 0.5]), l + len(V)]) for f, l in zip((0.45, 0.2), hm.lods)]
    H = gnm.head(); vid = topo.head_topo().vid; HV = H.V[vid]
    hm.scalp = ss(-0.004, 0.012, g.at(g.E, HV)) * (HV[:, 1] > 0.2) * ~H.g('ears')[vid]
    return hm, dict(tex=f'hair/{name}.webp', rigid=1)  # already fitted to her head
