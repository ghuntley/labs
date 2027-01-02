"""Hair grown as layered strand cards over one person's head. Atlas and growth adapted from tests/the-matrix/cast/build."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnmh as gnm, lids
from skinlib import hairline

# atlas tiles: (u0, v0, u1, v1), v up; strands run from v1 (root) down to v0 (tip)
TILES = {'dense': (0.0, 0.5, 0.25, 1.0), 'mid': (0.25, 0.5, 0.5, 1.0), 'wispy': (0.5, 0.5, 0.75, 1.0), 'clump': (0.75, 0.5, 1.0, 1.0),
         'solid': (0.0, 0.0, 0.25, 0.5), 'cap': (0.25, 0.0, 0.5, 0.5), 'curl': (0.5, 0.25, 0.75, 0.5), 'short': (0.75, 0.25, 1.0, 0.5), 'wave': (0.5, 0.0, 0.75, 0.25), 'fuzz': (0.75, 0.0, 1.0, 0.25)}


def atlas(n=1024):
    """-> coverage, shade, per-strand random."""
    rng = np.random.default_rng(5); S = 2; M = n * S
    A = np.zeros((M, M), np.float32); I = np.zeros((M, M), np.float32); R = np.zeros((M, M), np.float32)

    def box(t):
        u0, v0, u1, v1 = TILES[t]; return int(u0 * M), int((1 - v1) * M), int((u1 - u0) * M), int((v1 - v0) * M)

    def strands(t, count, width, spread=0.9, wave=0.0, freq=2, clump=0.0, nclump=5, lenvar=0.3, alpha=1.0, curl=0.0, root=0.15, fade=0.3, core=0.0):
        x0, y0, w, h = box(t); pad = 8 * S
        a = np.zeros((h, w), np.float32); inten = np.zeros((h, w), np.float32); rr = np.zeros((h, w), np.float32)
        centers = 0.5 + (np.linspace(-0.5, 0.5, nclump + 2)[1:-1] + rng.normal(0, 0.03, nclump)) * spread
        clen = 1 - lenvar * rng.random(nclump); cval = rng.uniform(-0.15, 0.15, nclump); cph = rng.uniform(0, 6.28, nclump)
        yy, xx = np.mgrid[0:h, 0:w]; U = (xx - pad) / (w - 2 * pad); Vv = (yy - pad) / (h - 2 * pad)
        if core:  # an opaque heart so that gaps never open between cards
            hw = spread * 0.5 * core * (1 - 0.8 * ss(0.45, 0.85, Vv))
            edge = ndimage.gaussian_filter1d(rng.random(w), 3); edge = (edge - edge.min()) / np.ptp(edge)
            a[:] = ss(0.0, 0.08, hw - np.abs(U - 0.5)) * ss(0.0, 0.06, Vv - edge[None] * 0.04) * ss(0.9, 0.7, Vv + edge[None] * 0.15)
            st = ndimage.gaussian_filter(rng.random((h, w)), (30, 2)); st = (st - st.mean()) / st.std()
            inten[:] = np.where(a > 0.01, 0.25 + 0.08 * st, 0); rr[:] = 0.5
        for i in range(count):
            depth = i / count
            u = 0.5 + np.clip(rng.normal(0, 0.24), -0.5, 0.5) * spread
            ci = np.argmin(np.abs(centers - u)); c = centers[ci]
            L = lerp(1 - lenvar * rng.random() ** 1.3, clen[ci] - 0.08 * rng.random(), clump)
            s0 = rng.random() ** 1.5 * root; s = np.linspace(s0, L, 48); q = (s - s0) / (L - s0)
            ph = lerp(rng.uniform(0, 6.28), cph[ci], clump) + rng.normal(0, 0.25)
            x = u + (c - u) * clump * q ** 1.3
            x = x + wave * np.sin(s * freq * 6.28 + ph) * (0.3 + s) + rng.normal(0, 0.003) * q * 4
            y = s.copy()
            if curl: x = x + curl * np.cos(s * freq * 6.28 + ph); y = y + curl * 0.5 * np.sin(s * freq * 6.28 + ph)
            px = pad + np.clip(x, 0, 1) * (w - 2 * pad); py = pad + np.clip(y, 0, 1) * (h - 2 * pad)
            val = np.clip(0.3 + 0.4 * depth + cval[ci] * 0.7 + rng.normal(0, 0.1), 0.05, 1); rv = rng.random(); wd = width * S * rng.uniform(0.75, 1.3)
            for k in range(47):
                ww = max(1, int(round(wd * (1 - 0.6 * ss(0.55, 1.0, q[k])))))
                p, p2 = (int(px[k] * 8), int(py[k] * 8)), (int(px[k + 1] * 8), int(py[k + 1] * 8))
                al = alpha * (1 - ss(1 - fade, 1.0, q[k])) * ss(0.0, 0.07, q[k])
                cv2.line(a, p, p2, float(max(al, 0.02)), ww, cv2.LINE_8, 3)
                cv2.line(inten, p, p2, float(val), ww, cv2.LINE_8, 3); cv2.line(rr, p, p2, float(rv), ww, cv2.LINE_8, 3)
        sl = (slice(y0, y0 + h), slice(x0, x0 + w))
        A[sl] = a; cov = inten > 0
        I[sl] = dilate(inten, cov); R[sl] = dilate(rr, cov)

    strands('dense', 380, 2.6, clump=0.35, lenvar=0.3, wave=0.008, core=0.85, root=0.08)
    strands('mid', 190, 2.4, clump=0.55, lenvar=0.35, wave=0.012, root=0.22)
    strands('wispy', 45, 2.0, clump=0.3, lenvar=0.45, wave=0.03, alpha=0.85, root=0.3, fade=0.5)
    strands('clump', 230, 2.4, clump=0.85, nclump=3, lenvar=0.3, wave=0.015, root=0.2)
    strands('curl', 150, 2.8, clump=0.6, nclump=6, curl=0.035, freq=5, lenvar=0.35)
    strands('short', 200, 2.0, spread=0.85, clump=0.6, nclump=6, lenvar=0.5, root=0.35, fade=0.5)
    strands('wave', 180, 2.6, clump=0.65, nclump=4, wave=0.05, freq=1.2, lenvar=0.35, root=0.2)
    strands('fuzz', 90, 2.0, clump=0.0, wave=0.05, freq=3, lenvar=0.6, alpha=0.8, root=0.3, fade=0.5)
    # underlayer: opaque, feathered at the root, sides and tip
    x0, y0, w, h = box('solid')
    st = ndimage.gaussian_filter(rng.random((h, w)), (50, 2)); st = (st - st.mean()) / st.std()
    st2 = ndimage.gaussian_filter(rng.random((h, w)), (90, 14)); st2 = (st2 - st2.mean()) / st2.std()
    edge = ndimage.gaussian_filter1d(rng.random(w), 3); edge = (edge - edge.min()) / np.ptp(edge)
    v, u = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    hw = 0.47 * (1 - 0.5 * ss(0.6, 1.0, v))
    A[y0:y0 + h, x0:x0 + w] = ss(0.0, 0.06, hw - np.abs(u - 0.5) - 0.03 * edge[None]) * ss(0.0, 0.04, v - 0.005 - 0.04 * edge[None]) * ss(0.0, 0.08, 0.97 - 0.2 * edge[None] - v)
    I[y0:y0 + h, x0:x0 + w] = np.clip(0.4 + 0.15 * st + 0.12 * st2, 0, 1); R[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.3 * st, 0, 1)
    # underlayer shell: strands everywhere, breaking up toward the hairline
    x0, y0, w, h = box('cap')
    st = ndimage.gaussian_filter(rng.random((h, w)), (24, 0.8), mode='wrap'); st = (st - st.mean()) / st.std()
    st2 = ndimage.gaussian_filter(rng.random((h, w)), (40, 5), mode='wrap'); st2 = (st2 - st2.mean()) / st2.std()
    v = np.linspace(0, 1, h)[:, None]
    A[y0:y0 + h, x0:x0 + w] = np.clip(1.1 - 1.5 * ss(0.72, 1.0, v) + 0.4 * st * ss(0.65, 0.85, v), 0, 1)
    I[y0:y0 + h, x0:x0 + w] = np.clip(0.45 + 0.16 * st + 0.08 * st2, 0, 1); R[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.3 * st2, 0, 1)
    img = np.stack([A, I, R], -1)
    return cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA)


def grow(S, P, N, flow, length, K=6, lift=0.004, vol=None, grav=0.0, stiff=0.5, rng=None, jitter=0.1, gap=0.003, collide=None, curl=0.0, hug=0.0):
    """Trace strands. flow(P, N, s)->dir. vol(s, P)->min distance from scalp. Returns [n,K,3]."""
    n = len(P); L = np.broadcast_to(np.asarray(length, float), (n,)); step = L / (K - 1)
    out = np.zeros((n, K, 3)); p = P + N * 0.0005; out[:, 0] = p
    jit = rng.normal(0, jitter, (n, 3)) if rng is not None else 0
    d = norm(flow(p, N, 0.0) + jit)
    d = norm(d + N * lift * 60)
    ph = rng.uniform(0, 6.28, n) if rng is not None else np.zeros(n)
    for k in range(1, K):
        s = k / (K - 1)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        want = norm(flow(p, nn, s) + jit) + np.array([0, -1, 0]) * grav * s
        if curl:
            side = norm(np.cross(nn, d)); want = want + side * (np.sin(ph + s * 12) * curl)[:, None] + nn * (np.cos(ph + s * 12) * curl * 0.5)[:, None]
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step[:, None]
        g = gap + (vol(s, p) if vol is not None else 0)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        sd = ((p - q) * nn).sum(1)
        g = np.broadcast_to(g, (n,))
        near = dist < 0.08
        p = p + nn * (np.maximum(g - sd, 0) * near)[:, None]
        if hug: p = p - nn * (np.maximum(sd - g, 0) * hug * near)[:, None]
        if collide is not None: p = collide(p)
        d = norm(p - out[:, k - 1]); out[:, k] = p
    return out


def outward(S, paths):
    c = S.c; r = paths - c
    flat = paths.reshape(-1, 3); ti, bw, d = S.S.closest(flat); nn = norm(S.S.interp(S.S.N, ti, bw)).reshape(paths.shape)
    r = r.copy(); r[..., 1] = np.maximum(r[..., 1], 0) * 0.8 + 0.01
    rad = norm(r)
    w = ss(0.02, 0.06, d).reshape(paths.shape[:2] + (1,))
    return norm(lerp(nn, rad, w) * 0.6 + rad * 0.4)


TILE_IDS = list(TILES)


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)


class Scalp:
    def __init__(self, V, ears=False):
        H = self.H = gnm.head(); self.V = V; T0 = H.V
        k = H.g('skin_exterior') & ~H.g('ears'); T = H.T[k[H.T].all(1)]
        self.N = vnormals(V, lids.skin_tris())
        Vs = V.copy(); ear = H.g('ears'); Vs = Vs + (smooth(Vs, lids.adj(), 60, 0.7) - Vs) * ear[:, None]
        self.S = Surface(V if ears else Vs, H.T[H.faces(H.g('skin_exterior'))])
        self.c = np.array([0, 0.30, 0.015])
        rng = np.random.default_rng(1); a, b, c = (V[T[:, i]] for i in range(3))
        area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        ti = rng.choice(len(T), 40000, p=area / area.sum()); r1, r2 = np.sqrt(rng.random(40000)), rng.random(40000)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)[..., None]
        self.P = (V[T[ti]] * bw).sum(1); self.Q = (T0[T[ti]] * bw).sum(1); self.PN = norm((self.N[T[ti]] * bw).sum(1))

    def roots(self, n, rng, recede=0.0, low=0.0, inset=0.0, where=None):
        f = hairline(self.Q, recede, low) - inset; ok = f > 0
        if where is not None: ok &= where(self.Q)
        idx = rng.choice(np.where(ok)[0], n, replace=False)
        return self.P[idx], self.PN[idx], f[idx]


class Cards:
    """Centre lines; js/gfx/cast/load.js expands them into ribbons."""
    def __init__(self, K): self.K = K; self.P, self.N, self.W, self.I = [], [], [], []

    def add(self, P, N, width, tiles, layer, rng, taper=0.5, root=0.6, sway=1.0, tone=None):
        n, K = P.shape[:2]; s = np.linspace(0, 1, K)
        prof = lerp(root, 1, ss(0, 0.2, s)) * (1 - taper * ss(0.5, 1, s))
        self.P.append(P); self.N.append(N); self.W.append(np.broadcast_to(width, (n,))[:, None] * prof)
        t = np.array([TILE_IDS.index(tiles[i]) for i in rng.integers(0, len(tiles), n)])
        self.I.append(np.stack([t / 255, np.full(n, layer), rng.random(n) if tone is None else np.clip(tone + rng.normal(0, 0.08, n), 0, 1), np.broadcast_to(sway, (n,))], 1))

    def done(self):
        return dict(P=np.concatenate(self.P), N=np.concatenate(self.N), W=np.concatenate(self.W), I=np.concatenate(self.I))


def resample(P, K):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, s[-1], K); return np.stack([np.interp(t, s, P[:, i]) for i in range(3)], 1)


def relax(P, it=2):
    P = P.copy()
    for _ in range(it): P[:, 1:-1] = 0.5 * P[:, 1:-1] + 0.25 * (P[:, :-2] + P[:, 2:])
    return P


def top(P, a=0.335, b=0.375): return ss(a, b, P[..., 1])
def top(P, a=0.335, b=0.375): return ss(a, b, P[..., 1])
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)


def clump_ids(P, n, rng):
    c = P[rng.choice(len(P), min(n, len(P)), replace=False)]
    return cKDTree(c).query(P)[1]


class Cap:
    """A continuous shell of hair over the scalp, under the cards. Strands run from the crown outward."""
    def __init__(self, S, thick, recede=0.0, low=0.0, inset=0.004, na=40, nr=12, seed=0):
        c = np.array([0, 0.30, 0.0]); pole = norm([0, 1, -0.35]); F = frame(pole, [0, 0, 1])
        H = S.H; k = H.g('skin_exterior') & ~H.g('ears')
        q = S.P - c; d = np.linalg.norm(q, axis=1); L = q @ F
        el = np.arccos(np.clip(L[:, 0] / d, -1, 1)); az_ = np.arctan2(L[:, 2], L[:, 1])
        hl = hairline(S.Q, recede, low) - inset
        tree = cKDTree(q / d[:, None])
        A = np.linspace(-np.pi, np.pi, na, endpoint=False)
        def dirn(e, a): return (np.stack([np.cos(e), np.sin(e) * np.cos(a), np.sin(e) * np.sin(a)], -1)) @ F.T
        def look(D, val):
            dist, i = tree.query(D.reshape(-1, 3), 8); w = 1 / (dist + 0.005); return ((val[i] * w).sum(1) / w.sum(1)).reshape(D.shape[:-1])
        es = np.linspace(0.3, 2.3, 200)
        E = np.array([es[np.argmax(look(dirn(es, 0 * es + a), hl) < 0)] for a in A])
        E = ndimage.gaussian_filter1d(E, 1.0, mode='wrap')
        t = np.linspace(0.02, 1, nr)[:, None]
        D = dirn(t * E[None], np.broadcast_to(A, (nr, na)))
        R = ndimage.gaussian_filter(look(D, d), 0.8, mode=('nearest', 'wrap'))
        P = c + D * R[..., None]
        edge = (1 - t) * E[None] * R
        th = thick(P.reshape(-1, 3)).reshape(nr, na) * ss(0.0, 0.03, edge) ** 0.8
        th = th * (0.85 + 0.3 * fbm3(P.reshape(-1, 3), 40, 2, seed).reshape(nr, na))
        self.P = (P + D * (th + 0.0012 - 0.002 * (t > 0.99))[..., None]).reshape(-1, 3)
        idx = np.arange(nr * na).reshape(nr, na)
        # split the seam by repeating the first column
        cols = np.c_[idx, idx[:, :1]]
        self.P = self.P[cols.ravel()]; self.N = D.reshape(-1, 3)[cols.ravel()]
        G_ = self.P.reshape(nr, na + 1, 3); T_ = np.gradient(G_, axis=0); self.T_ = norm(T_).reshape(-1, 3)
        u0, v0, u1, v1 = TILES['cap']
        U = np.tile(np.linspace(0, 1, na + 1), (nr, 1)); Vv = np.repeat(t, na + 1, 1)
        self.uv = np.stack([lerp(u0 + 0.004, u1 - 0.004, U), lerp(v1 - 0.004, v0 + 0.004, Vv)], -1).reshape(-1, 2)
        self.e = edge[:, np.r_[np.arange(na), 0]].ravel()
        g = np.arange(nr * (na + 1)).reshape(nr, na + 1)
        a, b, cc, dd = g[:-1, :-1].ravel(), g[:-1, 1:].ravel(), g[1:, 1:].ravel(), g[1:, :-1].ravel()
        self.I = np.r_[np.c_[a, b, cc], np.c_[a, cc, dd]]
        if (fnormals(self.P, self.I) * self.N[self.I[:, 0]]).sum() < 0: self.I = self.I[:, ::-1]


def short(V, seed=1, L=0.05, side=0.022, vol=0.010, svol=0.004, sweep=0.3, back=1.0, mess=0.1, recede=0.0, low=0.0, n=340, lift=0.004, part=None, quiff=0.0, cap=0.7, wk=1.0):
    """Short hair: combed back and across on top, down and back at the sides, over a continuous underlayer."""
    S = Scalp(V, ears=True); rng = np.random.default_rng(seed); K = 5; C = Cards(K)
    def flow(P, N, s):
        x, y, z = P.T; o = np.ones_like(x)
        sd = V3(x * 3, -0.8 * o, -0.6 * o); bk = V3(x * 4, -o, -0.3 * o)
        d = lerp(sd, bk, ss(1.7, 2.4, az(P))[:, None])
        if part is None: tp = V3(sweep * o + x * 4, 0.3 * o, -back * o)
        else:
            sg = np.sign(part); xx = (x - part) * sg
            tp = V3(np.where(xx > 0, 1.0, -1.0) * sg, 0.2 * o, -back * o - ss(0.03, -0.04, z))
        d = lerp(norm(d), norm(tp), top(P, 0.325, 0.375)[:, None])
        if mess > 0.15: d = d + (np.stack([fbm3(P, 30, 2, seed + i) for i in range(3)], 1) - 0.5) * mess * 5
        return d
    def thick(P):
        t = top(P, 0.33, 0.38); fr = ss(-0.02, 0.1, P[:, 2]); return svol + (vol - svol) * t + quiff * t * fr
    cp = Cap(S, lambda P: thick(P) * cap, recede, low, seed=seed)
    lays = ((0.5, n, ['short', 'mid'], 1.0, 0.85, 0.006), (0.75, n, ['short', 'mid', 'wispy'], 0.9, 1.0, 0.003),
            (1.0, n // 2, ['mid', 'wispy', 'short'], 0.8, 1.15, 0.004), (0.7, n // 2, ['wispy'], 0.7, 0.5, -0.003))
    if cap >= 1: lays = ((0.7, n * 2, ['mid', 'wispy'], 1.0, 1.15, 0.004), (0.9, n, ['wispy'], 1.0, 1.3, 0.004), (0.7, n, ['wispy'], 0.8, 0.6, -0.003))
    for layer, cnt, tiles, w, vk, inset in lays:
        edge = inset < 0
        P, N, e = S.roots(cnt, rng, recede, low, inset=inset, where=(lambda Q: hairline(Q, recede, low) < 0.01) if edge else None)
        cid = clump_ids(P, max(cnt // 5, 4), rng); cv = rng.random(cnt)[cid]
        t = top(P, 0.33, 0.38); fr = ss(-0.02, 0.1, P[:, 2])
        ramp = 0.3 + 0.7 * ss(0.0, 0.025, e)
        ln = (side + (L - side) * t * (0.6 + 0.4 * fr)) * (0.85 + 0.3 * cv) * rng.uniform(0.9, 1.1, cnt) * (0.7 + 0.3 * ramp) * 1.5
        v = thick(P) * vk * ramp * (0.85 + 0.3 * cv)
        paths = grow(S, P + N * (v * 0.4)[:, None], N, flow, ln, K, lift=lift * (0.2 + 0.4 * layer), vol=lambda s, p: v * (0.75 + 0.25 * np.sin(min(s * 1.5, 1) * 1.57)) * (1 - 0.25 * s), stiff=0.6, rng=rng, jitter=mess * 0.6, gap=0.002, hug=0.5)
        cen = np.zeros_like(paths); cnts = np.bincount(cid, minlength=cnt); np.add.at(cen, cid, paths); cen /= np.maximum(cnts, 1)[:, None, None]
        paths = lerp(paths, cen[cid], (ss(0.3, 1, np.linspace(0, 1, K)) * 0.3)[None, :, None])
        r = paths - [0, 0.31, 0.02]; r[..., 1] *= 1.1
        C.add(relax(paths, 1), norm(r), (0.011 + 0.007 * t) * w * wk * rng.uniform(0.85, 1.15, cnt), tiles, layer, rng, taper=0.7, root=0.6, sway=0.3 * t, tone=0.5 + (cv - 0.5) * 0.7)
    out = C.done(); out['cap'] = cp
    return out


def bob(V, seed=2, end=0.185, part=0.025, vol=0.014, n=130, curl=0.016, frame=0.95, wave=0.007, recede=0.0, low=0.0):
    """Shoulder-length hair from a side parting. Locks are laid over a smooth shell around the skull, so that they
    cover it evenly, then fall from its widest part."""
    S = Scalp(V); rng = np.random.default_rng(seed); K = 12; C = Cards(K)
    H = gnm.head(); Q = S.P[S.Q[:, 1] > 0.27]
    c = np.array([0, 0.315, (Q[:, 2].min() + Q[:, 2].max()) / 2])
    # radius of the skull by bearing and elevation
    nb, ne = 72, 36
    def sph(P):
        r = P - c; d = np.linalg.norm(r, axis=-1); return np.arctan2(r[..., 0], r[..., 2]), np.arcsin(np.clip(r[..., 1] / d, -1, 1)), d
    a, e, d = sph(Q)
    R = np.zeros((ne, nb)); ei = np.clip(((e + 1.0) / 2.6 * ne).astype(int), 0, ne - 1); ai = ((a + np.pi) / (2 * np.pi) * nb).astype(int) % nb
    np.maximum.at(R, (ei, ai), d)
    R = dilate(R, R > 0); R = ndimage.gaussian_filter(ndimage.maximum_filter(R, 3, mode=('nearest', 'wrap')), 1.5, mode=('nearest', 'wrap'))
    def shell(P):
        a, e, d = sph(P)
        return ndimage.map_coordinates(R, [(e + 1.0) / 2.6 * ne - 0.5, (a + np.pi) / (2 * np.pi) * nb - 0.5], order=1, mode='grid-wrap')
    # the curtain clears ears and jaw
    E = V[H.g('skin_exterior') & (H.V[:, 1] > 0.21)]
    ea = np.arctan2(E[:, 0], E[:, 2] - c[2]); er = np.hypot(E[:, 0], E[:, 2] - c[2])
    CR = np.zeros(nb); np.maximum.at(CR, ((ea + np.pi) / (2 * np.pi) * nb).astype(int) % nb, er)
    CR = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(CR, 9, mode='wrap'), 3, mode='wrap')
    def curt(a): return ndimage.map_coordinates(CR, [(a + np.pi) / (2 * np.pi) * nb - 0.5], order=1, mode='grid-wrap')
    hl = hairline(S.Q, recede, low)
    def trace(P, v, yend, sg, jit):
        m = len(P); p = P.copy(); out = [p]; d = np.zeros_like(p); step = 0.006
        for k in range(70):
            x, y, z = p.T; o = np.ones(m)
            fr = ss(0.03, 0.10, z)
            across = norm(V3(sg, -0.25 * o, -0.45 - 0.9 * fr))
            aa = np.arctan2(x, z - c[2])
            # swing back around the temples
            tang = V3(np.cos(aa) * sg, 0 * o, -np.sin(aa) * sg)
            down = norm(V3(0 * o, -o, 0 * o) + tang * (1.6 * ss(frame + 0.35, frame - 0.1, np.abs(aa)))[:, None])
            up = ss(0.325, 0.385, y) * ss(-0.06, 0.0, z)
            want = norm(lerp(down, across, up[:, None]) + jit)
            d = want if k == 0 else norm(d * 0.6 + want * 0.4)
            q = p + d * step
            g = v * min(1.0, 0.1 + (k + 1) / 8) ** 0.8
            r = q - c; dist = np.linalg.norm(r, axis=1); want_r = shell(q) + g
            on = ss(c[1] - 0.03, c[1] + 0.01, q[:, 1])
            q = c + r / dist[:, None] * lerp(np.maximum(dist, np.minimum(want_r, dist + 0.0 * g)), want_r, on)[:, None]
            aa = np.arctan2(q[:, 0], q[:, 2] - c[2]); rr = np.hypot(q[:, 0], q[:, 2] - c[2])
            lim = frame * ss(0.365, 0.325, q[:, 1])
            aa = np.where(np.abs(aa) < lim, sg * np.minimum(lim, np.abs(aa) + 0.05), aa)
            need = curt(aa) + g + 0.004
            rr = np.where(q[:, 1] < c[1] + 0.01, np.maximum(rr, lerp(rr, need, ss(c[1] + 0.01, c[1] - 0.05, q[:, 1]))), rr)
            q = np.stack([rr * np.sin(aa), q[:, 1], c[2] + rr * np.cos(aa)], 1)
            d = norm(q - p); p = q; out.append(p)
        raw = np.stack(out, 1); res = []
        for i in range(m):
            q = raw[i]; k = np.argmax(q[:, 1] < yend[i]) or len(q) - 1
            res.append(resample(q[:max(k, 6) + 1], K))
        return np.array(res)
    t = np.linspace(0, 1, K)
    # shared locks give neighbouring cards one length, wave and tone
    ok = np.where(hl > 0.002)[0]; G_ = S.P[rng.choice(ok, 46, replace=False)]; tree = cKDTree(G_); gv = rng.random((46, 3))
    def roots(cnt, lo, hi=1.0, where=None):
        k = (hl > lo) & (hl < hi)
        if where is not None: k &= where(S.P)
        return S.P[rng.choice(np.where(k)[0], cnt, replace=False)]
    near = lambda P: (np.abs(P[:, 0] - part) < 0.015) & (P[:, 2] > -0.03)
    layers = ((0.0, n, ['solid'], 0.046, 0.3, (0.012, 1, None)), (0.1, n // 3, ['solid'], 0.04, 0.35, (0.008, 1, near)),
              (0.45, n, ['dense', 'clump'], 0.032, 0.6, (0.004, 1, None)),
              (0.8, n, ['mid', 'clump', 'dense'], 0.03, 0.9, (0.0, 1, None)),
              (0.85, n // 2, ['dense', 'mid', 'clump'], 0.026, 0.95, (0.004, 1, near)),
              (0.6, n * 2 // 3, ['dense', 'mid'], 0.026, 0.65, (-0.002, 0.014, None)),
              (1.0, n // 3, ['wispy'], 0.026, 1.25, (0.0, 1, None)), (0.75, n // 4, ['wispy'], 0.02, 0.6, (0.0, 0.006, None)))
    for layer, cnt, tiles, w, vk, (lo, hi, wh) in layers:
        P = roots(cnt, lo, hi, wh); sg = np.where(P[:, 0] > part, 1.0, -1.0)
        if wh is near:  # start across the parting so that the two sides overlap
            P = P.copy(); P[:, 0] = part - sg * rng.uniform(0.0, 0.012, cnt)
            P = c + norm(P - c) * shell(P)[:, None]
        gid = tree.query(P)[1]; g = gv[gid]
        v = vol * vk * (0.7 + 0.6 * g[:, 0]) * rng.uniform(0.92, 1.08, cnt)
        yend = end + (g[:, 1] - 0.5) * 0.022 + rng.normal(0, 0.005, cnt) + (0.015 if layer < 0.2 else 0)
        out = trace(P, v, yend, sg, rng.normal(0, 0.025, P.shape) + (g - 0.5) * 0.08)
        r = out - [0, 0, c[2]]; r[..., 1] = 0; d = norm(r); sd = np.cross(d, [0, 1, 0])
        hang = ss(0.33, 0.27, out[..., 1]); ph = (g[:, 2] * 6.28)[:, None]
        out = out + d * ((wave * np.sin(t * 10 + ph) - curl * ss(0.72, 1, t) ** 1.5) * hang)[..., None] + sd * (wave * 0.8 * np.sin(t * 8 + ph * 2) * hang)[..., None]
        # gather the tips of each lock
        cen = np.zeros((46,) + out.shape[1:]); np.add.at(cen, gid, out); cn = np.bincount(gid, minlength=46); cen /= np.maximum(cn, 1)[:, None, None]
        same = (np.sign(cen[gid][:, -1, 0]) == np.sign(out[:, -1, 0]))[:, None, None]
        out = lerp(out, cen[gid], (ss(0.45, 1, t) * (0.4 if layer > 0.2 else 0))[None, :, None] * same)
        out = relax(out, 2)
        # chords between samples cut into the skull: hold every sample clear of it
        fl = out.reshape(-1, 3); ti, bw, dist = S.S.closest(fl); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        need = (np.repeat(v, K) * 0.8 + 0.0035) * np.tile(0.6 + 0.4 * ss(0, 0.3, t), cnt); need[::K] = 0.001
        fl = fl + nn * (np.maximum(need - ((fl - q) * nn).sum(1), 0) * (dist < 0.05))[:, None]; out = fl.reshape(out.shape)
        r = out - c; r[..., 1] = np.maximum(r[..., 1], 0) * 1.1 + 0.004
        C.add(out, norm(r), w * rng.uniform(0.85, 1.15, cnt), tiles, layer, rng, taper=0.4, root=0.7 if wh is near else 0.6, sway=1.0, tone=g[:, 2])
    return C.done()
