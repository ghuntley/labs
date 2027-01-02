"""Hanging hair. A sheet of flow lines runs from the parting over the skull and falls free to the jaw, the shoulders
or beyond. A groomed cap (groom.py) just beneath it draws the hairline, and layered ribbons of strands cut from the
sheet give the hair its body."""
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


def bake_panels(contrast=1.4, seed=4, rough=0.0):
    rng = np.random.default_rng(seed); out = np.zeros((AH, AW, 2)); out[..., 0] = 0.5
    for x, y, w, h, kind in PANELS:
        yy = (np.arange(h) / (h - 1))[:, None]; xx = (np.arange(w) / (w - 1))[None]
        m = w / 256
        if kind == 'full':
            I, A, D = strands(w, h, rng, int(1500 * m), int(10 * m), 0.5 + 0.2 * rough, 0.012 + 0.02 * rough, (0.92 - 0.12 * rough, 1.0), 0.05 + 0.05 * rough)
            core = ss(0.03, 0.14, xx) * ss(0.97, 0.86, xx) * (1 - ss(0.84 - 0.1 * rough, 0.94 - 0.1 * rough, yy))
        elif kind == 'lock':
            I, A, D = strands(w, h, rng, int(1100 * m), 6, 0.6 + 0.2 * rough, 0.016 + 0.025 * rough, (0.88 - 0.15 * rough, 1.0), 0.10, margin=0.07)
            core = ss(0.08, 0.28, xx) * ss(0.92, 0.72, xx) * (1 - ss(0.76 - 0.12 * rough, 0.90 - 0.12 * rough, yy))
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
         sink=0.006, flip=False, rnd=0.3, keep=(1, 1), broad=0.5, tilt=0.0, feather=0.15, deep=0.0, curlshade=0.85, rim=0.06, face=None, lift=0.0, wav=0.0, ph=0.0, wf=14.0, tint=0.0, sway=0.0):
    """A card cut from the flow sheet around s0, `w` wide in s."""
    t = along(t0, t1, rows); q = np.linspace(0, 1, rows); u = np.linspace(-1, 1, cols)
    ww = w * lerp(root, 1, ss(0, 0.25, q)) * (1 - taper * ss(0.6, 1, q))
    S = s0 + (drift * q + sway * np.sin(t * wf + ph * 1.7) * ss(0.3, 0.7, t))[:, None] + u[None] * ww[:, None] / 2
    P, N = fl.at(S, t[:, None] + 0 * S)
    h = off + dome_ * (0.5 - u[None] ** 2) * ss(0, 0.2, q)[:, None] - sink * (1 - ss(0, 0.2, q))[:, None] + tilt * u[None] * ss(0, 0.3, q)[:, None]
    h = h + (lift * ss(0.5, 1.2, t) + wav * np.sin(t * wf + ph) * ss(0.5, 0.8, t))[:, None]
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
    M.add(G, GN, norm(np.gradient(G, axis=0)), panel_uv(k, U, V), sh, tint, (ss(-0.02, feather, q) if feather else np.ones(rows))[:, None], rnd, keep)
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


# ------------------------------------------------------------------ parametric styles
# Lengths in metres of the template head. end: height of the tips (jaw 0.22, shoulders 0.15).
DEF = dict(part=0.0, back=0.0, end=0.15, endb=None, vol=0.014, crown=0.004, open=1.25, open2=None, wide=0.104, deep=0.104, flare=0.012,
           tuck=0.0, R=0.03, turn=0.5, out=0.0, wave=0.006, wf=14.0, loose=1.0, rough=0.5, ragged=0.25, fringe=0.0, fringew=0.9, sweep=0.0,
           contrast=1.4, under=0.003, rise=0.014, edge=0.003, recede=0.0, hfront=0.0,
           n=20, cw=0.2, depth=0.022, lips=2, inner=1, fill=4, fw=0.034, t0=0.04, dome_=0.007, broad=0.45,
           ao=0.55, form=1.3, shade=0.84, capshade=0.76, rim=0.2, var=0.1, seed=3, tint=0.0, swing=0.05, rows=20, front=0.0, head=None, size=0, lift=0.0, rootz=0.108, bulge=0.0, clear=0.025)


def body_clear(P, gap=0.02, side=None):
    """Keep hanging hair outside the neck and shoulders, passing in front of or behind them."""
    P = np.array(P, float); x, y, z = P[..., 0], P[..., 1], P[..., 2]
    Y = [-0.3, -0.12, -0.03, 0.03, 0.09, 0.12, 0.15, 0.18, 0.22]
    zb = np.interp(y, Y, [-0.10, -0.11, -0.13, -0.13, -0.112, -0.098, -0.075, -0.05, -0.045]) - gap
    zf = np.interp(y, Y, [0.19, 0.18, 0.16, 0.13, 0.10, 0.08, 0.07, 0.07, 0.06]) + gap
    # the shoulders round off toward their outer ends
    r = 1 - 0.35 * ss(0.08, 0.22, np.abs(x))
    zb, zf = zb * r, zf * r
    k = ss(0.21, 0.14, y)
    if side is None: side = np.where(z > -0.01, 1.0, -1.0)
    out = np.where(side > 0, np.maximum(z, zf), np.minimum(z, zb))
    P[..., 2] = lerp(z, out, k)
    return P


def guides(o):
    keys = []
    endb = o['end'] if o['endb'] is None else o['endb']
    a0 = o['open']; a1 = o['open2'] if o['open2'] is not None else a0
    us = [0, 0.08, 0.2, 0.36, 0.55, 0.76, 1.0]
    for sg in (-1, 1):
        for u in (us if sg < 0 else us[-2::-1]):
            az = lerp(a0, np.pi, u); az2 = lerp(a1, np.pi, u)
            # root along the parting, or across the hairline when combed back
            pz = lerp(o['rootz'], 0.0, min(1, u * 1.2))
            root = np.array([o['part'] + sg * 0.003, 0.41, pz])
            if o['back']:
                fa = lerp(0.08, 1.25, min(1, u * 1.25)) * sg
                root = lerp(root, np.array([np.sin(fa) * 0.08, 0.368 - 0.035 * u, 0.02 + np.cos(fa) * 0.1]), o['back'])
            r0 = on(*root, 0.004)
            d = np.array([np.sin(az) * sg, 0, np.cos(az)]); d2 = np.array([np.sin(az2) * sg, 0, np.cos(az2)])
            side = 1 - u
            leave = on(*(C0 + d * 0.1 + [0, 0.04, 0]), o['vol'])
            pts = [r0]
            for t in (0.25, 0.5, 0.75):
                dd = norm(lerp(norm(r0 - C0), norm(leave - C0), t) + [0, 0.10 * np.sin(np.pi * t), 0])
                pts.append(C0 + dd * (skull(dd) + lerp(0.005, o['vol'], ss(0, 0.5, t)) + o['crown'] * np.sin(np.pi * t) + o['lift'] * side ** 2 * np.sin(np.pi * min(1, t * 1.3))))
            pts.append(leave)
            yE = lerp(o['end'], endb, ss(0.2, 0.9, u))
            def hang(y, k, dd):
                rx, rz = o['wide'] * k, o['deep'] * k
                r = 1 / np.sqrt((dd[0] / rx) ** 2 + (dd[2] / rz) ** 2)
                return np.array([dd[0] * r, y, dd[2] * r + ZC])
            ys = np.linspace(min(0.295, leave[1] - 0.02), yE, 6)
            sd = 1.0 if (o['front'] and az2 < o['front']) else -1.0
            for i, y in enumerate(ys):
                t = i / 5
                k = 1 + o['bulge'] * 10 * np.sin(np.pi * min(1, t * 1.1)) + o['flare'] * 10 * t ** 1.5 * (0.4 + 0.6 * side) - o['tuck'] * 10 * np.exp(-((y - 0.22) / 0.04) ** 2)
                p = hang(y, k, norm(lerp(d, d2, ss(0, 0.6, t))))
                if i == 0: p = lerp(on(*(C0 + d * 0.1), o['vol']), p, 0.6); p[1] = y
                pts.append(body_clear(p, o['clear'], sd))
            rad = norm([pts[-1][0], 0, pts[-1][2]])
            to = rad if o['out'] > 0.5 else -rad
            keys.append((sg * (1 - u), pts, dict(to=to, R=o['R'], turn=o['turn'], tight=0.2)))
    return keys


def make_cap(fl, o):
    """A groomed cap just beneath the sheet, combed the same way, which draws the hairline."""
    import hairstyles
    s, t = np.meshgrid(np.linspace(-1, 1, 160), np.linspace(0, 0.7, 60), indexing='ij')
    P, _ = fl.at(s, t); T = norm(np.gradient(P, axis=1)); P = P.reshape(-1, 3); T = T.reshape(-1, 3)
    a, b, r = to_sph(P); h = r - grid_lookup(dome(), a, b)
    Q = C0 + norm(P - C0) * grid_lookup(dome(), a, b)[:, None]
    tree = cKDTree(Q)
    def near(X):
        d, i = tree.query(X, k=12); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True)
        return d[:, 0], (h[i] * w).sum(1), (T[i] * w[..., None]).sum(1)
    base = hairstyles.hairline(soft=0.8, ear=-0.010, recede=o['recede'], front=o['hfront'])
    def line(X):
        X = np.asarray(X).reshape(-1, 3); d, _, _ = near(X)
        az = np.abs(np.arctan2(X[:, 0], X[:, 2] - 0.02))
        return np.maximum(base(X), np.where((X[:, 1] > 0.31) & (az < 1.9) & (az > 0.9), o['edge'] - d, -1))
    def thick(X, N, e):
        d, hh, _ = near(X)
        v = np.clip(hh - o['under'], 0.004, 0.03)
        r = np.clip(e / o['rise'], 0, 1); r = np.sqrt(1 - (1 - r) ** 2)
        az = np.abs(np.arctan2(X[:, 0], X[:, 2] - 0.02))
        r = lerp(r, 1.0, ss(0.33, 0.30, X[:, 1]) * ss(1.6, 1.9, az))
        return v * r
    def flow(X, N):
        d, _, f = near(X)
        if o['fringe']: f = lerp(norm(f), np.array([o['sweep'], -0.3, 1.0]), (ss(0.03, 0.08, X[:, 2]) * ss(0.07, 0.04, np.abs(X[:, 0])))[:, None])
        return norm(f)
    return groom.Groom(line, thick, flow, lambda P, e: 0.12 + 0 * e, 7, tex=CAP, strands=20000, clumps=160, clump=0.6, clump_var=0.06, var=0.08, relief=0.3,
                       jitter=0.04 + 0.08 * o['rough'], wave=0.05 + 0.1 * o['rough'], wave_f=50, fade=0.006, solid=0.012, wobble=0.003, ragged=0.006, edge_cards=0, cards=0, smooth=3.0, taper_low=0.0,
                       over=0.004, contrast=o['contrast'] * 1.2)


def fringe(M, o, rng):
    """A fringe falling from the crown over the forehead, cut at height `fringe`."""
    n = 14
    for layer, (cnt, off, sh) in enumerate(((n, 0.0, 0.7), (n, 0.004, 0.86))):
        for i in range(cnt):
            u = (i + 0.5 + rng.uniform(-0.3, 0.3)) / cnt * 2 - 1
            az = u * o['fringew']
            d = np.array([np.sin(az), 0, np.cos(az)])
            yE = o['fringe'] + rng.normal(0, 0.002 + 0.008 * o['ragged']) + abs(o['sweep']) * u * 0.02 * np.sign(o['sweep'] or 1)
            root = on(u * 0.03, 0.42, 0.03, 0.004)
            K = 12; t = np.linspace(0, 1, K)
            tip = C0 + d * 0.1; tip[1] = yE
            tip = on(*tip, 0.012 + off); tip = tip + [o['sweep'] * 0.03, 0, 0]
            P = []
            for q in t:
                dd = norm(lerp(norm(root - C0), norm(tip - C0), q))
                P.append(C0 + dd * (skull(dd) + lerp(0.006, 0.012, ss(0, 0.6, q)) + o['vol'] * 0.6 * np.sin(np.pi * q) + off))
            P = np.array(P); P[:, 0] += o['sweep'] * 0.03 * t ** 2
            N = norm(P - C0)
            w = 0.03 * lerp(0.6, 1, ss(0, 0.5, t)) * (1 - 0.3 * o['ragged'] * ss(0.7, 1, t))
            G, GN, GT = ribbon(P, N, w, 0.003, 4)
            U, V = np.meshgrid(np.linspace(0, 1, 4), lerp(0.1, 0.93 if o['ragged'] < 0.2 else 1.0, t))
            M.add(G, norm(lerp(GN, N[:, None] + 0 * GN, 0.6)), GT, panel_uv(int(rng.choice((1, 2, 3))), U, V), sh * o['shade'] * 1.15 * rng.uniform(0.95, 1.05), 0.0, ss(-0.02, 0.25, t)[:, None], rng.random(), (1, i % 2))


def long_hair(name, **kw):
    o = {**DEF, **kw}; rng = np.random.default_rng(o['seed']); M = Mesh()
    fl = Flow(guides(o))
    g = make_cap(fl, o); tex = g.bake()
    t_ = np.arange(fl.n + fl.nc); s_ = fl.ss[:, None]
    amp = o['wave'] * ss(fl.n * 0.35, fl.n * 0.7, t_)[None]
    fl.F = fl.F + fl.N * (amp * np.sin(t_[None] * o['wf'] / 30 + s_ * 6 + 1.0))[..., None]
    sh = o['shade']; R = o['rows']
    t1d = (1.8 - o['ragged'] * 2.0, 2.0)
    def layer(count, off, shade, kinds, w=1.0, t0=None, t1=None, lo=-1.0, hi=1.0, keep=(1, 1), **a):
        t0 = t0 or (o['t0'], o['t0'] + 0.15); t1 = t1 or t1d
        a = {'dome_': o['dome_'], 'broad': o['broad'], 'rim': o['rim'], 'rows': R, **a}
        for i in range(count):
            ww = o['cw'] * w * rng.uniform(0.85, 1.2)
            s = np.clip(lerp(lo, hi, (i + 0.5 + rng.uniform(-0.3, 0.3)) / count), -1 + ww * 0.45, 1 - ww * 0.45)
            card(M, fl, s, ww, rng.uniform(*t0), rng.uniform(*t1), off + rng.uniform(-0.0015, 0.0015) * (1 + o['loose']), int(rng.choice(kinds)), shade * rng.uniform(1 - o['var'], 1 + o['var'] * 0.6),
                 drift=rng.normal(0, 0.025 * (1 + o['loose'])), flip=bool(rng.integers(2)), rnd=rng.random(), keep=keep if not callable(keep) else keep(i), tilt=rng.normal(0, 0.0012) * (1 + o['loose']),
                 lift=np.clip(rng.normal(0, 0.004), -0.006, 0.008) * o['loose'], wav=0.004 * o['loose'], ph=rng.uniform(0, 6.28), wf=o['wf'], sway=0.012 * o['loose'], tint=o['tint'] * rng.random(), **a)
    n = o['n']
    layer(n // 2, -0.006, sh * 0.75, (0, 1), 1.7, t0=(0.25, 0.35), rows=R - 4, taper=0.25, dome_=0.003, sink=0.004)
    for sg in (-1, 1):
        lo, hi = sorted((sg * 1.0, sg * 0.5)); look = np.array([sg * 0.5, 0.1, 1.0])
        for j in range(o['inner']):
            f = (j + 1) / o['inner']
            layer(3, 0.0, sh * lerp(0.8, 0.6, f), (1,), 1.5, t0=(0.4, 0.5), lo=lo, hi=hi, rows=12, cols=3, keep=(1, 0), deep=o['depth'] * f, dome_=0.002, sink=0.0, face=look * 0.8)
        for i in range(o['fill']):
            f = (i + 0.5) / o['fill']
            dp = o['depth'] * ((i * 0.618 + 0.15) % 1)
            sweepcard(M, fl, sg, 0.97 - 0.2 * f, dp, (0, 0, 0.008 * (1 - f)), o['fw'] * rng.uniform(0.8, 1.2), norm(look), 0.4 + 0.1 * rng.random(), rng.uniform(*t1d),
                      (0, 2, 1, 3)[i % 4], sh * lerp(1.0, 0.7, dp / o['depth']), rnd=rng.random(), keep=(1, i % 2), rows=R - 4)
        for i in range(o['lips']):
            a0 = lerp(-0.4, 2.0, i / max(o['lips'] - 1, 1))
            lip(M, fl, sg, a0, a0 + 1.6, o['depth'], 0.4 + 0.08 * rng.random(), rng.uniform(*t1d), (0, 2, 1, 3)[i % 4], sh, rnd=rng.random(), keep=(1, i % 2), look=norm(look), grow=0.0015 * (i % 2), rows=R - 4)
    layer(n, 0.001, sh, (1, 2, 3, 0), 1.1, keep=lambda i: (1, i % 2), feather=0.2)
    layer(n // 2, 0.005, sh * 1.04, (2, 3), 0.8, t0=(o['t0'] + 0.05, 0.45), rows=R - 2, keep=(1, 0), feather=0.2)
    layer(int(4 + 8 * o['rough']), 0.008, sh * 1.05, (4,), 0.6, t0=(0.2, 0.55), rows=14, cols=3, keep=(0, 0), feather=0.2, lo=-0.9, hi=0.9)
    if o['fringe']: fringe(M, o, rng)
    if o['front'] == 0:
        for p in M.parts: p['G'] = body_clear(p['G'], min(0.012, o['clear']), -1.0)
    hm, meta = finish(name, M, g, tex, o)
    if o['swing']:
        import hairstyles
        c = hairstyles.swing(fl.F.reshape(-1, 3), y0=0.27, maxD=o['swing'])
        if c: meta['cloth'] = c
    return hm, meta


def finish(name, M, g, tex, o):
    import topo
    atlas = cached(f"panels_{o['contrast']}_{o['rough']}", lambda: bake_panels(o['contrast'], 4, o['rough']))
    t = tex.copy(); kn = t[..., 1] > 0.5; t[..., 0] = np.clip(t[..., 0] - t[..., 0][kn].mean() + 0.5, 0, 1)
    atlas[:CAP, :CAP] = t
    if o['size']: atlas = cv2.resize(atlas.astype(np.float32), (o['size'], o['size'] * 5 // 4), interpolation=cv2.INTER_AREA)
    groom.save_hair(atlas, name, 82)
    V, N, F, uv, T = g.shell(20, 48)
    x = uv[:, 0] * CAP; y = (1 - uv[:, 1]) * (CAP + CAP // 4)
    e = g.at(g.E, V)
    if o['head']:
        fit = fit_to(o['head'])
        for p in M.parts: p['G'] = fit(p['G'])
        V = fit(V)
    M.occlude(o['ao'], extra=(V, T))
    def form(P, Nn):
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
    return hm, dict(tex=f'hair/{name}.webp', **({'rigid': 1} if o['head'] else {}))
