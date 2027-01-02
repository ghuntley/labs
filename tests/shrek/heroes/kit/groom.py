"""Finer hair for heroes: a combed mass with baked strands, layered strand cards and plaits.
Built in HeadSpace coordinates; `Groom.place` moves everything into the model."""
import math, numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from sdf import *
from geo import *
from cards import card, tile_uv
from hair import Scalp, slerp
from mh import NB


def hair_paint(col, col2=None, dark=None, var=0.2, f=500, root=0.3, sheen=0.0, seed=0, k=1.0, clump=14, depth=1.0, extra=None):
    """Strands running along v of 'duv'. 't' runs 0 at the root to 1 at the tip."""
    def paint(T):
        u, v = T['duv'][:, 0] / k, T['duv'][:, 1] / k
        ff = min(f, 0.45 * k / T.texel)
        q = lambda a, b, s: np.stack([a, b, np.full_like(u, s + seed * 3.1)], 1)
        wob = noise(q(u * 30, v * 6, 1), 2) * 0.006
        s1 = noise(q((u + wob) * ff, v * 5, 2), 2)
        s2 = noise(q((u + wob) * ff * 0.35, v * 3, 3), 2)
        s3 = noise(q((u + wob) * clump * 3, v * 2.5, 4), 2)
        c = np.tile(hexc(col), (T.n, 1))
        if col2: c = mix(c, hexc(col2), np.clip(s2 * 1.4 + s3 * 0.6 + 0.25, 0, 1)[:, None] * 0.7)
        if dark: c = mix(c, hexc(dark), np.clip(-s3 * 1.8 - s2 * 0.5, 0, 1)[:, None] * 0.8)
        T.col = c * (1 + var * s1 * 1.6)[:, None]
        t = T.get('t', 0.5)
        T.shade(1 - root * (1 - sstep(0.0, 0.15, t)))
        T.h += (s1 * 0.0005 + s2 * 0.0008 + s3 * 0.0015) * k * depth
        T.rough += 0.08 * s1 - sheen
        if extra: extra(T)
    return paint


def grid_normals(G, closed=True, c=(0, 0, 0)):
    du = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) if closed else np.gradient(G, axis=1)
    dv = np.gradient(G, axis=0); N = unit(np.cross(du, dv))
    if (N * (G - A(c))).sum() < 0: N = -N
    return N


def sample_grid(G, u, j, closed=True):
    """Bilinear lookup: u in 0..1 along rows, j in column units."""
    R, C = G.shape[:2]; u = np.clip(u, 0, 1) * (R - 1)
    j = j % C if closed else np.clip(j, 0, C - 1.0001)
    i0 = np.minimum(u.astype(int), R - 2); f = (u - i0)[..., None]; j0 = np.floor(j).astype(int) % C; g = (j - np.floor(j))[..., None]; j1 = (j0 + 1) % C
    return (G[i0, j0] * (1 - g) + G[i0, j1] * g) * (1 - f) + (G[i0 + 1, j0] * (1 - g) + G[i0 + 1, j1] * g) * f


class Groom:
    """Collects hair pieces in head space."""

    def __init__(self, S, col, col2=None, dark=None, seed=0, c=(0, 0.02, -0.005), R=0.1, mat='hair'):
        self.S, self.col, self.col2, self.dark, self.mat = S, col, col2 or col, dark or hexc(col) * 0.6, mat
        self.scalp = Scalp(S.sc, c, R); self.c = A(c); self.rng = np.random.default_rng(seed)
        self.masses, self.solid, self.cards, self.soft = [], [], [], []
        self.G = None

    def L(self, n, side=1): return self.S.L(self.S.P.lm(n, side))

    def mass(self, G, closed=True, paint=None, cap0=False, cap1=False, density=1.0, ao=None, scale=1.0, **kw):
        """A combed surface; rows run from root to tip."""
        R, C = G.shape[:2]
        circ = np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1) * (C / (C - 1) if closed else 1)
        per = float(np.percentile(circ, 70)) * scale
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
        u = (np.arange(C) / (C if closed else C - 1)) * per
        m = grid(G, close_u=closed, uv=np.stack(np.meshgrid(u, L), -1), cap0=cap0, cap1=cap1).outward(self.c)
        m.paint(self.col, self.mat)
        if ao is not None: m.a['ao'] = np.concatenate([np.asarray(ao).ravel(), np.full(len(m) - R * C, 0.6)])
        self.masses.append([m, paint or (lambda k: hair_paint(self.col, self.col2, self.dark, k=k, **kw)), per if closed else None, density])
        self.G, self.closed = G, closed; self.N = grid_normals(G, closed, self.c)
        return m

    def tone(self, var=0.12, lift=1.0):
        r = self.rng; base = mix(hexc(self.col), hexc(self.col2), r.random())
        return np.clip(base * r.uniform(1 - var, 1 + var) * lift, 0, 1)

    def layer(self, count, w=0.012, span=(0.0, 1.0), jitter=(0.05, 0.1), lift=0.002, rise=0.0, tile='lock', rows=10, drift=0.0, taper=(0.5, 1.0, 0.5),
              cols=None, var=0.12, tone=1.0, ao=(0.75, 1.0), soft=False, cup=0.2, wave=0.0, over=0.0, sink=0.004, v=(0.0, 1.0), G=None, closed=None, tip=None, across=None):
        """Strand cards combed along the mass. over: extend past the end by this fraction."""
        G = self.G if G is None else G; closed = self.closed if closed is None else closed
        N = self.N if G is self.G else grid_normals(G, closed, self.c)
        C = G.shape[1]; r = self.rng; out = []
        j0, j1 = cols or (0, C if closed else C - 1)
        for i in range(count):
            j = j0 + (i + r.random()) / count * (j1 - j0)
            a = span[0] + r.uniform(0, jitter[0]); b = span[1] - r.uniform(0, jitter[1])
            t = np.linspace(0, 1, rows); u = a + (b - a) * t
            jj = j + drift * r.uniform(-1, 1) * t + wave * np.sin(t * 7 + r.uniform(0, 6)) * t
            P = sample_grid(G, u, jj, closed); n = unit(sample_grid(N, u, jj, closed))
            if over:
                d = unit(P[-1] - P[-2]); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
                P = P + d * (over * L * r.uniform(0.5, 1.2) * t ** 3)[:, None]
            h = lift * r.uniform(0.6, 1.4) + rise * r.uniform(0.3, 1) * t ** 1.5 - sink * (1 - sstep(0, 0.25, t))
            P = P + n * h[:, None]
            ww = w * r.uniform(0.7, 1.3) * np.interp(t, [0, 0.3, 1], taper)
            out.append(card(P, ww, n, tile, self.tone(var, tone), across=across or (3 if w > 0.008 else 2), cup=cup, ao=ao, v=v, tip=tip))
        m = join(out); (self.soft if soft else self.cards).append(m)
        return m

    def lock(self, C, w, th, n=6, taper=(0.4, 1.0, 0.2), up=None, tone=1.0):
        C = np.asarray(C, float); t = np.linspace(0, 1, len(C)); prof = np.interp(t, np.linspace(0, 1, len(taper)), taper)
        up = unit(C - self.c) if up is None else up
        m = sweep(C, np.maximum(w * prof, w * 0.05), n, up=up, ry=np.maximum(th * (0.3 + 0.7 * prof), th * 0.1), caps=(0.3, 0.3))
        m.paint(self.tone(0.1, tone), self.mat); m.a['ao'] = 0.7 + 0.3 * sstep(0, 0.4, m['t']); m.a['duv'] = m['duv'] + self.rng.uniform(0, 1, 2)
        self.solid.append(m); return m

    def wisp(self, C, w, tile='wisp', up=None, soft=True, tone=1.0, taper=(0.6, 1, 0.5)):
        C = np.asarray(C, float); t = np.linspace(0, 1, len(C)); up = unit(C - self.c) if up is None else up
        m = card(C, w * np.interp(t, [0, 0.3, 1], taper), up, tile, self.tone(0.1, tone), ao=(0.8, 1.0))
        (self.soft if soft else self.cards).append(m); return m

    def on(self, D, off=0.0):
        """Point on the hair mass in direction D from the centre."""
        m = self.masses[0][0]; D = unit(np.atleast_2d(D)); far = 0.5
        t, i, bc = raycast(m, self.c + D * far, -D)
        r = np.where(t < 0, self.scalp.rad(D), far - t)
        return self.c + D * (r + off)[..., None]

    def scalp_paint(self, col=None, amt=0.9, reach=0.012):
        """Skin painter darkening the scalp under and just outside the hair."""
        c = self.S.W(self.c); R = reach * self.S.s
        # coverage by direction, sampled densely over the mass
        u, j = np.meshgrid(np.linspace(0.03, 1, 60), np.linspace(0, self.G.shape[1], 240, endpoint=False))
        Q = self.S.W(sample_grid(self.G, u, j, self.closed).reshape(-1, 3)) - c; dt = cKDTree(unit(Q))
        edge = cKDTree(self.S.W(sample_grid(self.G, np.zeros(600), np.linspace(0, self.G.shape[1], 600, endpoint=False), self.closed))); cc = hexc(col) if col else hexc(self.col) * 0.8
        def paint(T):
            i = np.where(T['head'] > 0.2)[0]
            if not len(i): return
            d, _ = dt.query(unit(T.P[i] - c)); e, _ = edge.query(T.P[i])
            w = np.maximum(sstep(0.05, 0.02, d), sstep(R, 0, e) * 0.5) * amt
            w = w * (0.75 + 0.25 * noise(T.P[i] / self.S.s * 400, 1))
            T.col[i] = mix(T.col[i], cc, w[:, None])
        return paint

    def hide(self, T, margin=0.012):
        """Drop scalp skin well inside the hairline."""
        P = T.p; m = self.masses[0][0]; c = self.c
        Q = self.S.L(P.v[:NB]) - c; d, _ = cKDTree(unit(m.v - c)).query(unit(Q))
        e, _ = cKDTree(self.G[0]).query(Q + c)
        T.hidden |= (d < 0.08) & (e > margin * 2) & (P.w('head')[:NB] > 0.9)

    def place(self, H=None, bone='head'):
        """Move into model space. With a Hero, registers everything; otherwise returns bust arguments."""
        S = self.S; baked = []
        for m, paint, per, den in self.masses:
            m = S.out(m, bone); pt = paint(S.s); per = per and per * S.s
            if H: H.T.piece(m, paint=pt, density=den, uv='grid', grid=True, period=per)
            else: baked.append((m, pt, per))
        sol, cd, sf = (S.out(join(x), bone) for x in (self.solid, self.cards, self.soft))
        if H:
            if len(sol.f): H.extra.append(sol)
            if len(cd.f): H.cards.append(cd)
            if len(sf.f): H.soft.append(sf)
            return sol, cd
        f = lambda m: [m] if len(m.f) else []
        return dict(baked=baked, extra=f(sol), cards=f(cd), soft=f(sf))


def combed(sc, roots, goal, via=None, rows=24, lift=None, clear=0.002, wrap=True, smooth_it=6, bend=None):
    """Paths from root points over the scalp to `goal`. via(i, root)->waypoint. lift(t, i)->offset from the scalp.
    Returns G[rows, cols, 3]."""
    roots = np.asarray(roots, float); n = len(roots); t = np.linspace(0, 1, rows)
    G = np.zeros((rows, n, 3)); c = sc.c
    for i, r in enumerate(roots):
        g = A(goal(i, r) if callable(goal) else goal)
        pts = [r] + (list(np.atleast_2d(via(i, r))) if via else []) + [g]
        C = spline(np.array(pts), n=rows * 3) if len(pts) > 2 else np.linspace(r, g, rows * 3)
        G[:, i] = resample(C, rows)
    off = np.array([[lift(tt, i) if lift else 0.01 for i in range(n)] for tt in t])
    off = off * sstep(0, 0.12, t)[:, None] + clear
    mode = ('nearest', 'wrap' if wrap else 'nearest', 'nearest')
    flat = lambda X: X.reshape(-1, 3)
    def push(G, o):
        X = flat(G).copy(); d = sc.sc.d(X); need = o.ravel() - d; k = need > 0
        if k.any(): X[k] += sc.sc.n(X[k], 0.006) * need[k, None]
        return X.reshape(G.shape)
    for it in range(smooth_it):
        G = push(G, off)
        H = ndimage.gaussian_filter(G, (1.2, 1.0, 0), mode=mode)
        H[0] = G[0]; H[-1] = G[-1] * 0.5 + H[-1] * 0.5; G = H
    return push(G, off * 0.9)


def plait(C, r, col, col2=None, lobes=None, taper=0.6, tie='#3c6a2c', tuft=0.08, up=(0, 0, -1), seed=0, n=10, cards=True, mat='hair', tiemat='velvet'):
    """A three-strand plait along C. Returns (solid mesh, cards)."""
    rng = np.random.default_rng(seed)
    C = resample(spline(A(C), per=10), 120); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()
    lobes = lobes or max(4, int(L / (r * 2.0)))
    T, X, Y = frames(C, up)
    def at(s):
        i = np.clip(np.asarray(s, float), 0, 1) * 119; j = np.minimum(i.astype(int), 118); f = (i - j)[..., None]
        return [Q[j] * (1 - f) + Q[j + 1] * f for Q in (C, X, Y)]
    body = 1 - tuft / L if tuft else 1.0
    parts, cds = [], []
    c1, c2 = hexc(col), hexc(col2 or col)
    rad = lambda s: r * (1 - (1 - taper) * s / body) * (0.75 + 0.25 * sstep(0, 0.08, s))
    # three continuous strands weaving in a figure of eight
    K = lobes * 7; s = np.linspace(0, body, K); c, x, y = at(s); rr = rad(s)
    for q in range(3):
        ph = s / body * lobes * TAU * 0.5 + q * TAU / 3
        ox = np.sin(ph) * rr * 0.62; oy = np.sin(2 * ph) * rr * 0.3
        P = c + x * ox[:, None] + y * oy[:, None]
        P = ndimage.gaussian_filter1d(P, 1.0, axis=0, mode='nearest')
        bulge = 1 + 0.12 * np.cos(2 * ph)
        m = sweep(P, rr * 0.56 * bulge, n, up=y, ry=rr * 0.46 * bulge, caps=(0.5, 0.5))
        m.paint(np.clip(mix(c1, c2, q / 3) * rng.uniform(0.95, 1.05), 0, 1), mat)
        depth = np.concatenate([np.repeat(0.62 + 0.38 * (0.5 + 0.5 * np.sin(2 * ph)), n), [0.6, 0.6]])
        m.a['ao'] = depth; m.a['duv'] = m['duv'] + q * 0.37
        parts.append(m)
        if cards:
            for a in np.linspace(0.02, 0.9, lobes):
                i0 = int(a * K); i1 = min(K - 1, i0 + 7); idx = np.arange(i0, i1, 2)
                if len(idx) < 3: continue
                nn = unit(y[idx] + x[idx] * rng.uniform(-0.8, 0.8, (1, 1)))
                Q = P[idx] + nn * (rr[idx] * 0.52)[:, None]
                cds.append(card(Q, rr[idx] * 0.4, nn, 'wisp', np.clip(mix(c1, c2, rng.random()) * 1.1, 0, 1), ao=(0.8, 1)))
    if tuft:
        c0, x0, y0 = (v[0] for v in at([body])); d = unit(C[-1] - c0); rt = r * taper
        if tie: parts.append(sweep(np.array([c0 - d * rt * 0.6, c0 - d * rt * 0.3, c0 + d * rt * 0.3, c0 + d * rt * 0.6]), [rt * 0.8, rt * 1.0, rt * 1.0, rt * 0.8], 14).paint(tie, tiemat))
        for k in range(9):
            a = k / 9 * TAU; o = x0 * math.cos(a) + y0 * math.sin(a)
            P = spline(np.array([c0 + o * rt * 0.3, c0 + d * tuft * 0.35 + o * rt * 0.85, c0 + d * tuft * rng.uniform(0.75, 1.1) + o * rt * 0.6]), n=7)
            tt = np.linspace(0, 1, 7); pr = np.interp(tt, [0, 0.3, 1], [0.6, 1, 0.05])
            parts.append(sweep(P, rt * 0.55 * pr, 6, up=o, ry=rt * 0.4 * pr).paint(mix(c1, c2, rng.random()), mat))
            if cards: cds.append(card(P + o * rt * 0.4, rt * 0.6, o, 'lock', mix(c1, c2, rng.random()), ao=(0.7, 1)))
    return join(parts), join(cds)


def pulled_grid(sc, line, to, thick, n=96, rows=26, gather=None, edge=0.3, ridge=0.0015, nr=22, seed=0, sink=0.003, part=0.0, sweep_=0.0, fill=0.0, ring=0.02):
    """Hair combed from the hairline back to one point. Columns follow great circles toward `to`.
    thick(az, el, t) with t 0 at the hairline and 1 at the gather. Returns (G, t, az, el, ridge)."""
    ax = unit(to); F = look(ax, (0, 1, 0))
    ph = np.arange(n) / n * TAU + 0.013
    rg = np.stack([np.cos(ph), np.sin(ph), np.zeros(n)], 1) @ F.T
    D_ = lambda w: np.cos(w)[..., None] * ax + np.sin(w)[..., None] * rg
    azel = lambda D: (np.arctan2(D[..., 0], D[..., 2]), np.arcsin(np.clip(D[..., 1], -1, 1)))
    ws = np.linspace(0.05, 3.1, 200); az, el = azel(np.array([D_(np.full(n, w)) for w in ws]))
    out = el < line(az); wmax = ws[np.where(out.any(0), out.argmax(0), 199)]
    wmax = ndimage.gaussian_filter1d(wmax, 1.5, mode='wrap')
    t = np.linspace(0, 1, rows); T = t[:, None] * np.ones(n)
    W = wmax[None] + (0.1 - wmax[None]) * T
    D = D_(W)
    if sweep_:
        # strands leave the parting sideways before turning back
        s = np.sign(D[..., 0]); amt = sweep_ * np.sin(np.pi * np.clip(T * 1.6, 0, 1)) * sstep(0.3, 0.8, D[..., 1])
        D = unit(D + np.stack([s * amt * sstep(0, 0.15, np.abs(D[..., 0])), 0 * amt, 0 * amt], -1))
    if gather is not None: D = unit(D + (unit(gather) - ax)[None, None] * (T ** 1.5)[..., None])
    az, el = azel(D)
    md = ('nearest', 'wrap')
    r0 = sc.rad(D.reshape(-1, 3)).reshape(rows, n)
    r = ndimage.gaussian_filter(ndimage.maximum_filter(r0, 3, mode=md), 1.5, mode=md)
    r = mix(r0, np.maximum(r, r0), sstep(0.0, 0.2, T))
    th = thick(az, el, T) * sstep(0.0, edge, T) ** 0.7
    if part: th = th * (1 - part * np.exp(-(D[..., 0] / 0.06) ** 2) * sstep(0.2, 0.6, D[..., 1]) * (1 - sstep(0.3, 0.7, T)))
    PH = np.broadcast_to(ph, T.shape)
    w = np.sin(PH * nr + seed + 2 * np.sin(PH * 3 + T * 5)) * 0.7 + 0.3 * np.sin(PH * (nr * 2 + 3) + 1)
    G = sc.c + D * (r + th + ridge * w * sstep(0, 0.25, T) - sink * (1 - sstep(0, 0.05, T)))[..., None]
    return G, T, az, el, w
