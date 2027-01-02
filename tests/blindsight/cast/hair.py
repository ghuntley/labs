"""Hair grown over one person's head. Growth helpers adapted from tests/the-matrix/cast/build.
Short hair is thousands of fine strands that js/gfx/cast/groom.js grows around guide curves stored here; long hair
is layered locks of fine strands with loose strands over them. Both sit on an underlayer that feathers out across
the hairline.

The atlas is four columns of strands running top (root) to bottom (tip):
  0 dense lock, 1 medium lock, 2 sparse lock, 3 tileable strands for the underlayer.
Channels: r coverage, g shade, b per-strand offset."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnmh as gnm, lids
from skinlib import hairline, snoise

COLS = 4


def atlas(n=2048):
    rng = np.random.default_rng(11); w = n // COLS; h = n
    out = np.zeros((h, n, 3), np.float32)

    def lock(count, width, spread, clump, nclump, lenvar, wave, root, core=0.0):
        S = 2; W, H = w * S, h * S; pad = 16 * S
        a = np.zeros((H, W), np.float32); sh = np.zeros((H, W), np.float32); rr = np.zeros((H, W), np.float32)
        cen = 0.5 + (np.linspace(-0.5, 0.5, nclump + 2)[1:-1] + rng.normal(0, 0.02, nclump)) * spread
        clen = 1 - lenvar * rng.random(nclump); cval = rng.normal(0, 0.05, nclump); cph = rng.uniform(0, 6.28, nclump)
        if core:
            yy, xx = np.mgrid[0:H, 0:W]; U = (xx - pad) / (W - 2 * pad); Vv = (yy - pad) / (H - 2 * pad)
            e = ndimage.gaussian_filter1d(rng.random(W), 3); e = (e - e.min()) / np.ptp(e)
            hw = spread * 0.5 * core * (1 - 0.8 * ss(0.4, 0.95, Vv))
            a[:] = ss(0.0, 0.15, hw - np.abs(U - 0.5)) * ss(0.0, 0.15, Vv - e[None] * 0.08) * ss(0.85, 0.55, Vv + e[None] * 0.15)
            st = ndimage.gaussian_filter(rng.random((H, W)), (60, 1.5)); st /= st.std()
            sh[:] = np.where(a > 0.01, 0.38 + 0.05 * st, 0); rr[:] = 0.5
        for i in range(count):
            depth = i / count
            u = 0.5 + np.clip(rng.normal(0, 0.22), -0.5, 0.5) * spread
            ci = np.argmin(np.abs(cen - u)); c = cen[ci]
            L = lerp(1 - lenvar * rng.random() ** 1.2, clen[ci] - 0.12 * rng.random(), clump * 0.8)
            s0 = rng.random() ** 1.5 * root; s = np.linspace(s0, L, 48); q = (s - s0) / (L - s0)
            ph = cph[ci] + rng.normal(0, 0.5)
            x = u + (c - u) * clump * q ** 1.4 + wave * np.sin(s * 9 + ph) * (0.3 + s) + rng.normal(0, 0.015) * q ** 2
            px = pad + np.clip(x, 0, 1) * (W - 2 * pad); py = pad + s * (H - 2 * pad)
            val = np.clip(0.38 + 0.26 * depth + cval[ci] + rng.normal(0, 0.08), 0.05, 1); rv = rng.random(); wd = width * S * rng.uniform(0.7, 1.3)
            for k in range(47):
                ww = max(1, int(round(wd * (1 - 0.6 * ss(0.5, 1.0, q[k])))))
                p, p2 = (int(px[k] * 8), int(py[k] * 8)), (int(px[k + 1] * 8), int(py[k + 1] * 8))
                al = float(max((1 - ss(0.65, 1.0, q[k])) * ss(0.0, 0.1, q[k]), 0.02))
                if al > 0.5 or depth < 0.5 or a[int(py[k]), int(px[k])] < al: cv2.line(a, p, p2, al, ww, cv2.LINE_8, 3)
                cv2.line(sh, p, p2, float(val), ww, cv2.LINE_8, 3); cv2.line(rr, p, p2, float(rv), ww, cv2.LINE_8, 3)
        cov = sh > 0
        img = np.stack([a, dilate(sh, cov), dilate(rr, cov)], -1)
        return cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)

    out[:, 0:w] = lock(800, 2.6, 0.95, 0.35, 9, 0.3, 0.008, 0.2, core=0.85)
    out[:, w:2 * w] = lock(420, 2.4, 0.9, 0.45, 9, 0.35, 0.012, 0.35)
    out[:, 2 * w:3 * w] = lock(140, 2.6, 0.9, 0.3, 8, 0.45, 0.02, 0.4)
    # tileable strands
    def nz(sy, sx):
        g = ndimage.gaussian_filter(rng.standard_normal((h, w)), (sy, sx), mode='wrap'); return g / g.std()
    f1, f2, f3 = nz(80, 1.2), nz(160, 4), nz(250, 14)
    out[:, 3 * w:, 0] = np.clip(0.5 + 0.22 * f1 + 0.15 * f2, 0, 1)
    out[:, 3 * w:, 1] = np.clip(0.5 + 0.12 * f1 + 0.08 * f2 + 0.06 * f3, 0, 1)
    out[:, 3 * w:, 2] = np.clip(0.5 + 0.25 * f2, 0, 1)
    return out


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

        self.tree = cKDTree(self.P)

    def field(self, f, P):
        """A field known at the sample points, read at any point near the scalp."""
        return f[self.tree.query(P)[1]]


def resample(P, K):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, s[-1], K); return np.stack([np.interp(t, s, P[:, i]) for i in range(3)], 1)


def relax(P, it=2):
    P = P.copy()
    for _ in range(it): P[:, 1:-1] = 0.5 * P[:, 1:-1] + 0.25 * (P[:, :-2] + P[:, 2:])
    return P


def top(P, a=0.335, b=0.375): return ss(a, b, P[..., 1])
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)


def clump_ids(P, n, rng):
    c = P[rng.choice(len(P), min(n, len(P)), replace=False)]
    return cKDTree(c).query(P)[1]


class Locks:
    """Centre lines of locks. js/gfx/cast/groom.js expands them into ribbons and grows loose strands around them."""
    def __init__(self, K): self.K = K; self.P, self.N, self.W, self.I = [], [], [], []

    def add(self, P, N, width, col, layer, rng, taper=0.5, root=0.6, sway=1.0, tone=None):
        n, K = P.shape[:2]
        if not n: return
        s = np.linspace(0, 1, K)
        prof = lerp(root, 1, ss(0, 0.25, s)) * (1 - taper * ss(0.45, 1, s))
        self.P.append(P); self.N.append(N); self.W.append(np.broadcast_to(width, (n,))[:, None] * prof)
        t = np.array(col)[rng.integers(0, len(col), n)]
        tone = rng.random(n) if tone is None else np.clip(tone + rng.normal(0, 0.06, n), 0, 1)
        self.I.append(np.stack([t / 255, np.full(n, layer), tone, np.broadcast_to(sway, (n,))], 1))

    def done(self, **k):
        return dict(P=np.concatenate(self.P), N=np.concatenate(self.N), W=np.concatenate(self.W), I=np.concatenate(self.I), **k)


def edge_field(Q, recede=0.0, low=0.0, seed=0):
    """Hairline with a gently irregular outline."""
    Q = np.asarray(Q, float)
    return hairline(Q, recede, low) + snoise(Q, 30, seed + 3, 2) * 0.0018


def shell(S, thick, flow, recede=0.0, low=0.0, feather=0.018, tris=1800, seed=0, margin=0.008, inset=0.0, ramp=0.03):
    """The underlayer: the scalp itself, lifted by `thick`, feathering out across the hairline."""
    H = S.H; k = H.g('skin_exterior') & ~H.g('ears')
    e = edge_field(H.V, recede, low, seed) - inset
    T = H.T[(k & (e > -margin - 0.004))[H.T].all(1)]
    vid, T = submesh(T); V = S.V[vid]; e = e[vid]
    A = adjacency(T, len(V)); N = norm(smooth(S.N[vid], A, 6))
    th = thick(V) * ss(-0.002, ramp, e) ** 1.2
    P = V + N * (th + 0.001)[:, None]
    m = ss(0.005, 0.03, e)[:, None]
    P = lerp(P, smooth(P, A, 4), m)
    D = norm(flow(V, N, 0.3)); D = norm(D - N * (D * N).sum(1, keepdims=True)); D = norm(smooth(D, A, 6))
    cov = np.clip((e + margin) / (feather + margin), 0, 1)
    T2 = simplify(P, T, tris, np.c_[cov], [2.0])
    u, T2 = submesh(T2)
    return dict(P=P[u], N=norm(vnormals(P, T))[u], D=D[u], C=cov[u], T=T2)


def guides(C, S, paths, spread, kind, layer, rng, tone=None, sway=0.0):
    """Guide curves for strands: `spread` is the radius of the bundle grown around each."""
    r = paths - [0, 0.30, 0.02]; r[..., 1] *= 1.1
    n = len(paths); C.P.append(paths); C.N.append(norm(r)); C.W.append(np.broadcast_to(spread, (n,))[:, None] * np.ones(C.K))
    tone = rng.random(n) if tone is None else np.clip(tone, 0, 1)
    C.I.append(np.stack([np.full(n, kind / 255), np.broadcast_to(layer, (n,)), tone, np.broadcast_to(sway, (n,))], 1))


def sampler(S, hl, rng):
    def pick(cnt, lo, hi=1.0, w=None):
        idx = np.where((hl > lo) & (hl < hi))[0]; p = np.ones(len(idx)) if w is None else w(idx) + 1e-6; p = p / p.sum()
        i = rng.choice(idx, min(cnt, len(idx)), replace=False, p=p); return S.P[i], S.PN[i], hl[i]
    return pick


def baby(C, S, pick, flow, rng, cnt=160, L=0.014):
    """Short, sparse, fine hairs just outside and along the hairline."""
    P, N, e = pick(cnt, -0.008, 0.006, lambda i: 0.3 + 1.5 * ss(1.6, 0.8, az(S.Q[i])))
    ln = L * rng.uniform(0.6, 1.4, len(P))
    paths = grow(S, P, N, flow, ln, C.K, lift=0.001, vol=lambda s, p: 0.0008, stiff=0.5, rng=rng, jitter=0.2, gap=0.0012, hug=0.8)
    guides(C, S, paths, 0.004, 4, 0.8, rng)


def short(V, seed=1, L=0.05, side=0.022, vol=0.010, svol=0.004, sweep=0.3, back=1.0, mess=0.1, recede=0.0, low=0.0, n=700, lift=0.004, part=None, quiff=0.0, strands=3200, curl=0.0):
    """Short hair: combed back and across on top, down and back at the sides."""
    S = Scalp(V, ears=True); rng = np.random.default_rng(seed); K = 6; C = Locks(K)
    hl = edge_field(S.Q, recede, low, seed); pick = sampler(S, hl, rng)
    def flow(P, N, s):
        x, y, z = P.T; o = np.ones_like(x)
        sd = V3(x * 3, -0.9 * o, -0.7 * o); bk = V3(x * 4, -o, -0.3 * o)
        d = lerp(sd, bk, ss(1.7, 2.4, az(P))[:, None])
        if part is None: tp = V3(sweep * o + x * 5, 0.3 * o, -back * o)
        else:
            sg = np.sign(part); xx = (x - part) * sg
            tp = V3(np.where(xx > 0, 1.0, -1.0) * sg, 0.25 * o, -back * o - ss(0.03, -0.04, z))
        d = lerp(norm(d), norm(tp), top(P, 0.325, 0.375)[:, None])
        if mess > 0.1: d = d + np.stack([snoise(P, 22, seed + i, 1) for i in range(3)], 1) * mess * 1.2
        # at the front the hair is swept up and back off the brow
        fr = ss(0.06, 0.095, z) * ss(0.07, 0.05, np.abs(x)) * ss(0.33, 0.35, y)
        return lerp(norm(d), norm(V3(d[:, 0] * 0.6, 0.8 * o, -o)), fr[:, None])
    def thick(P):
        t = top(P, 0.33, 0.38); fr = ss(-0.02, 0.1, P[:, 2]); return svol + (vol - svol) * t + quiff * t * fr
    sh = shell(S, lambda P: thick(P) * 0.55, flow, recede, low, seed=seed, inset=0.004, feather=0.02, margin=0.008, ramp=0.03)
    # fewer guides toward the hairline
    P, N, e = pick(n, -0.002, 1, lambda i: (0.15 + 0.85 * ss(-0.002, 0.02, hl[i])) * (1 + 1.2 * top(S.P[i])))
    # and a band of them along the front
    P2, N2, e2 = pick(n // 4, -0.003, 0.02, lambda i: (0.3 + ss(1.8, 1.0, az(S.Q[i]))) * (0.3 + ss(-0.003, 0.015, hl[i])))
    P, N, e = np.r_[P, P2], np.r_[N, N2], np.r_[e, e2]; cnt = len(P)
    cid = clump_ids(P, cnt // 5, rng); cv = rng.random(cnt)[cid]; cj = rng.normal(0, 1, (cnt, 3))[cid]
    layer = rng.random(cnt) ** 0.7
    t = top(P, 0.33, 0.38); fr = ss(-0.02, 0.1, P[:, 2])
    ramp = ss(-0.004, 0.03, e)
    ln = (side + (L - side) * t * (0.7 + 0.3 * fr)) * (0.85 + 0.3 * cv) * rng.uniform(0.85, 1.15, cnt) * (0.7 + 0.3 * ramp)
    v = thick(P) * (0.55 + 0.6 * layer) * (0.45 + 0.55 * ramp) * (0.9 + 0.2 * cv)
    def fl(p, nn, s): return flow(p, nn, s) + cj * mess * 0.6
    def lim(s, p):
        return v * ss(0.0, 0.5, s) * (1 - 0.4 * ss(0.6, 1, s)) * (0.35 + 0.65 * ss(-0.004, 0.022, S.field(hl, p)))
    paths = grow(S, P, N, fl, ln, K, lift=lift * 0.4, vol=lim, stiff=0.6, rng=rng, jitter=0.03 + mess * 0.2, gap=0.0016, hug=0.85, curl=curl)
    cen = np.zeros_like(paths); cn = np.bincount(cid, minlength=cnt); np.add.at(cen, cid, paths); cen /= np.maximum(cn, 1)[:, None, None]
    paths = relax(lerp(paths, cen[cid], (ss(0.3, 1, np.linspace(0, 1, K)) * (0.15 + mess))[None, :, None]), 1)
    o = np.argsort(layer)
    guides(C, S, paths[o], (0.005 + 0.003 * t)[o], 3, layer[o], rng, tone=(0.5 + (cv - 0.5) * 0.5 + rng.normal(0, 0.1, cnt))[o], sway=(0.25 * t)[o])
    baby(C, S, pick, flow, rng)
    return C.done(shell=sh, loose=strands, spread=0.006, kind='short')


def crop(V, seed=1, vol=0.0025, recede=0.0, low=0.0):
    """A very short, even crop: one close layer over the scalp."""
    S = Scalp(V, ears=True)
    def flow(P, N, s):
        x, y, z = P.T; o = np.ones_like(x)
        return lerp(V3(x * 3, -o, -0.4 * o), V3(x * 2, 0.2 * o, -o), top(P, 0.33, 0.38)[:, None])
    sh = shell(S, lambda P: vol * (0.6 + 0.6 * top(P, 0.32, 0.38)), flow, recede, low, feather=0.016, seed=seed, margin=0.01, inset=0.002, ramp=0.02)
    return dict(shell=sh, kind='crop')


def cloud(V, seed=3, R=0.07, n=500, strands=2200, metal=50, recede=0.0, low=0.004):
    """A diffuse floating cloud of curls, threaded with metal filaments."""
    S = Scalp(V); rng = np.random.default_rng(seed); K = 9; C = Locks(K)
    hl = edge_field(S.Q, recede, low, seed); pick = sampler(S, hl, rng)
    c = np.array([0, 0.315, 0.005])
    def flow(P, N, s):
        x, y, z = P.T; o = np.ones_like(x)
        return norm(V3(x * 6, 0.5 * o, -o * 0.8 + (z - 0.02) * 3))
    sh = shell(S, lambda P: np.full(len(P), 0.012), flow, recede, low, seed=seed, feather=0.014, margin=0.006, ramp=0.025, tris=1200)
    t = np.linspace(0, 1, K)
    # the outline of the cloud: an ellipsoid set a little back and up
    cc = np.array([0, 0.315, -0.005]); rad = np.array([0.085 + R * 1.1, 0.1 + R * 0.8, 0.1 + R * 0.9])
    def make(cnt, depth, amp, turns=(2.0, 3.2)):
        P, N, e = pick(cnt, 0.0, 1, lambda i: 0.5 + ss(0, 0.02, hl[i]))
        m = len(P); out = norm(norm(P - c) * 0.8 + N * 0.2)
        fr = ss(0.04, 0.1, P[:, 2]) * ss(0.085, 0.04, np.abs(P[:, 0]))
        d = norm(out + V3(0 * fr, 0.6 * fr + 0.1 - 0.5 * ss(0.34, 0.27, P[:, 1]), -1.0 * fr - 0.1) + rng.normal(0, 0.15, (m, 3)))
        tgt = cc + norm(P + d * 0.08 - cc) * rad
        tgt[:, 2] = np.minimum(tgt[:, 2], lerp(0.2, 0.085, ss(0.40, 0.33, tgt[:, 1])))
        dep = depth * rng.uniform(0.8, 1.1, m) * (0.7 + 0.3 * ss(0, 0.03, e))
        end = lerp(P, tgt, dep[:, None])
        mid = lerp(P, end, 0.5) + (flow(P, N, 0) * 0.01 + out * 0.01)
        u = t[None, :, None]
        base = (1 - u) ** 2 * P[:, None] + 2 * u * (1 - u) * mid[:, None] + u ** 2 * end[:, None]
        ax = norm(end - P); s1 = norm(np.cross(ax, rng.normal(0, 1, (m, 3)))); s2 = np.cross(ax, s1)
        ang = rng.uniform(0, 6.28, m)[:, None] + rng.uniform(*turns, m)[:, None] * 6.28 * t[None]
        a = (amp * rng.uniform(0.7, 1.3, m))[:, None] * ss(0, 0.3, t)[None]
        return base + (s1[:, None] * np.cos(ang)[..., None] + s2[:, None] * np.sin(ang)[..., None]) * a[..., None]
    for lo, hi, share, depth in ((0.0, 0.35, 0.3, 0.55), (0.35, 0.7, 0.35, 0.8), (0.7, 1.0, 0.35, 1.0)):
        paths = make(int(n * share), depth, 0.009)
        guides(C, S, paths, 0.014, 3, rng.uniform(lo, hi, len(paths)), rng, sway=1.0)
    guides(C, S, make(metal, 1.05, 0.012, (1.0, 1.6)), 0.0, 5, 1.0, rng, sway=1.0)
    baby(C, S, pick, flow, rng, 120, 0.012)
    return C.done(shell=sh, loose=strands, spread=0.012, kind='cloud')


def bob(V, seed=2, end=0.185, part=0.025, vol=0.014, n=150, curl=0.012, frame=0.8, wave=0.006, recede=0.0, low=0.0, loose=700, neat=0.0, fill=1.0):
    """Shoulder-length hair from a side parting. Locks are laid over a smooth envelope around the skull and fall from
    its widest part."""
    S = Scalp(V); rng = np.random.default_rng(seed); K = 12; C = Locks(K)
    H = gnm.head(); Q = S.P[S.Q[:, 1] > 0.27]
    c = np.array([0, 0.315, (Q[:, 2].min() + Q[:, 2].max()) / 2])
    nb, ne = 72, 36
    def sph(P):
        r = P - c; d = np.linalg.norm(r, axis=-1); return np.arctan2(r[..., 0], r[..., 2]), np.arcsin(np.clip(r[..., 1] / d, -1, 1)), d
    a, e, d = sph(Q)
    R = np.zeros((ne, nb)); ei = np.clip(((e + 1.0) / 2.6 * ne).astype(int), 0, ne - 1); ai = ((a + np.pi) / (2 * np.pi) * nb).astype(int) % nb
    np.maximum.at(R, (ei, ai), d)
    R = dilate(R, R > 0); R = ndimage.gaussian_filter(ndimage.maximum_filter(R, 3, mode=('nearest', 'wrap')), 1.5, mode=('nearest', 'wrap'))
    def env(P):
        a, e, d = sph(P)
        return ndimage.map_coordinates(R, [(e + 1.0) / 2.6 * ne - 0.5, (a + np.pi) / (2 * np.pi) * nb - 0.5], order=1, mode='grid-wrap')
    E = V[H.g('skin_exterior') & (H.V[:, 1] > 0.21)]
    ea = np.arctan2(E[:, 0], E[:, 2] - c[2]); er = np.hypot(E[:, 0], E[:, 2] - c[2])
    CR = np.zeros(nb); np.maximum.at(CR, ((ea + np.pi) / (2 * np.pi) * nb).astype(int) % nb, er)
    CR = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(CR, 9, mode='wrap'), 3, mode='wrap')
    def curt(a): return ndimage.map_coordinates(CR, [(a + np.pi) / (2 * np.pi) * nb - 0.5], order=1, mode='grid-wrap')
    hl = edge_field(S.Q, recede, low, seed)

    def flow(p, sg):
        x, y, z = p.T; o = np.ones(len(p)); fr = ss(0.03, 0.10, z)
        across = norm(V3(sg, -0.3 * o, -0.15 - 0.5 * fr * np.where(sg * part > 0, 0.5, 0.8)))
        aa = np.arctan2(x, z - c[2])
        tang = V3(np.cos(aa) * sg, 0 * o, -np.sin(aa) * sg)
        down = norm(V3(0 * o, -o, 0 * o) + tang * (1.0 * ss(frame + 0.3, frame - 0.1, np.abs(aa)))[:, None])
        up = ss(0.325, 0.385, y) * ss(-0.06, 0.0, z)
        return norm(lerp(down, across, up[:, None]))

    def trace(P, v, yend, sg, jit):
        m = len(P); p = P.copy(); out = [p]; d = np.zeros_like(p); step = 0.006
        for k in range(70):
            want = norm(flow(p, sg) + jit)
            d = want if k == 0 else norm(d * 0.65 + want * 0.35)
            q = p + d * step
            g = v * min(1.0, (k + 1) / 8) ** 0.8 + 0.001
            r = q - c; dist = np.linalg.norm(r, axis=1); want_r = env(q) + g
            on = ss(c[1] - 0.03, c[1] + 0.01, q[:, 1])
            q = c + r / dist[:, None] * lerp(dist, want_r, on)[:, None]
            aa = np.arctan2(q[:, 0], q[:, 2] - c[2]); rr = np.hypot(q[:, 0], q[:, 2] - c[2])
            lim = frame * ss(0.37, 0.32, q[:, 1])
            aa = np.where(np.abs(aa) < lim, sg * np.minimum(lim, np.abs(aa) + 0.04), aa)
            need = curt(aa) + g + 0.006
            rr = np.where(q[:, 1] < c[1] + 0.01, np.maximum(rr, lerp(rr, need, ss(c[1] + 0.01, c[1] - 0.05, q[:, 1]))), rr)
            q = np.stack([rr * np.sin(aa), q[:, 1], c[2] + rr * np.cos(aa)], 1)
            d = norm(q - p); p = q; out.append(p)
        raw = np.stack(out, 1); res = []
        for i in range(m):
            q = raw[i]; k = np.argmax(q[:, 1] < yend[i]) or len(q) - 1
            res.append(resample(q[:max(k, 8) + 1], K))
        return np.array(res)

    t = np.linspace(0, 1, K)
    ok = np.where((hl > 0.002) & (S.P[:, 1] > 0.28))[0]; NG = 40
    thin = np.sign(part)
    G_ = S.P[rng.choice(ok, NG, replace=False)]; tree = cKDTree(G_); gv = rng.random((NG, 3))
    def roots(cnt, lo, hi=1.0, where=None):
        k = (hl > lo) & (hl < hi) & (S.P[:, 1] > 0.275)
        if where is not None: k &= where(S.P)
        idx = np.where(k)[0]
        # the narrow side of a side parting needs its share of locks
        w = np.where(S.P[idx, 0] * thin > part * thin, 1 + 1.2 * fill, 1.0) * (1 + 0.8 * ss(0.0, 0.08, S.P[idx, 2]))
        return S.P[rng.choice(idx, min(cnt, len(idx)), replace=False, p=w / w.sum())]
    near = lambda P: (np.abs(P[:, 0] - part) < 0.015) & (P[:, 2] > -0.03)
    side = lambda P: (np.abs(P[:, 0]) > 0.045) & (P[:, 2] > -0.03) & (P[:, 1] < 0.35)
    layers = ((0.0, n, [0], 0.046, 0.35, (0.012, 1, None)), (0.1, n // 3, [0], 0.036, 0.4, (0.004, 1, near)), (0.15, n // 2, [0], 0.04, 0.5, (0.004, 1, side)),
              (0.4, n, [0, 1], 0.034, 0.65, (0.006, 1, None)), (0.5, n // 2, [0, 1], 0.032, 0.8, (0.003, 1, side)), (0.7, n, [1, 0], 0.03, 0.9, (0.004, 1, None)),
              (0.8, n // 2, [1, 0], 0.024, 0.95, (0.004, 1, near)), (0.6, n * 2 // 3, [1, 0], 0.022, 0.7, (0.0, 0.014, None)),
              (1.0, n // 2, [2, 1], 0.024, 1.15, (0.004, 1, None)), (0.8, n // 2, [2], 0.018, 0.6, (-0.003, 0.006, None)))
    for layer, cnt, cols, w, vk, (lo, hi, wh) in layers:
        P = roots(cnt, lo, hi, wh); cnt = len(P); sg = np.where(P[:, 0] > part, 1.0, -1.0)
        if wh is near:
            P = P.copy(); P[:, 0] = part - sg * rng.uniform(0.004, 0.016, cnt); P = c + norm(P - c) * env(P)[:, None]
        gid = tree.query(P)[1]; g = gv[gid]
        v = vol * vk * (0.85 + 0.3 * g[:, 0] * (1 - neat) + 0.15 * neat) * rng.uniform(0.95, 1.05, cnt) * np.where(sg == thin, 1 + 0.35 * fill, 1.0)
        # the front falls a little longer than the back
        yend = end + ((g[:, 1] - 0.5) * 0.02 + rng.normal(0, 0.006, cnt)) * (1 - 0.8 * neat) + (0.012 if layer < 0.2 else 0) - 0.012 * ss(0.0, 0.1, P[:, 2])
        out = trace(P, v, yend, sg, (rng.normal(0, 0.02, P.shape) + (g - 0.5) * 0.07) * (1 - 0.7 * neat))
        r = out - [0, 0, c[2]]; r[..., 1] = 0; d = norm(r); sd = np.cross(d, [0, 1, 0])
        hang = ss(0.33, 0.27, out[..., 1]); ph = (g[:, 2] * 6.28)[:, None]; hy = out[..., 1] * 45
        out = out + d * ((wave * 0.7 * np.sin(hy + ph) - curl * ss(0.7, 1, t) ** 1.5) * hang)[..., None] + sd * (wave * 0.6 * np.sin(hy * 0.8 + ph * 2) * hang)[..., None]
        cen = np.zeros((NG,) + out.shape[1:]); np.add.at(cen, gid, out); cn = np.bincount(gid, minlength=NG); cen /= np.maximum(cn, 1)[:, None, None]
        same = (np.sign(cen[gid][:, -1, 0]) == np.sign(out[:, -1, 0]))[:, None, None]
        out = lerp(out, cen[gid], (ss(0.45, 1, t) * ((0.3 * (1 - neat)) if layer > 0.2 else 0))[None, :, None] * same)
        ang = np.abs(np.arctan2(out[:, -1, 0], out[:, -1, 2] - c[2])); seg = np.diff(out, axis=1); sl = np.linalg.norm(seg, axis=-1)
        bend = (norm(seg[:, 1:]) * norm(seg[:, :-1])).sum(-1).min(1)
        good = (ang > frame - 0.15) & (bend > (0.0 if wh is side else 0.3)) & (sl.max(1) < (3 if wh is side else 2.2) * sl.mean(1))
        if good.sum() > 4: out, v, g, cnt = out[good], v[good], g[good], int(good.sum())
        out = relax(out, 3)
        fl = out.reshape(-1, 3); ti, bw, dist = S.S.closest(fl); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        need = (np.repeat(v, K) * 0.8 + 0.003) * np.tile(0.25 + 0.75 * ss(0, 0.3, t), cnt); need[::K] = 0.0008
        fl = fl + nn * (np.maximum(need - ((fl - q) * nn).sum(1), 0) * (dist < 0.05) * ss(0.25, 0.29, fl[:, 1]))[:, None]; out = fl.reshape(out.shape)
        r = out - c; r[..., 1] = np.maximum(r[..., 1], 0) * 1.1 + 0.004
        C.add(out, norm(r), w * rng.uniform(0.85, 1.15, cnt), cols, layer, rng, taper=0.45, root=0.7 if wh is near else 0.55, sway=1.0, tone=0.5 + (g[:, 2] - 0.5) * 0.6 * (1 - 0.6 * neat))
    sh = shell(S, lambda P: np.full(len(P), vol * 0.4), lambda P, N, s: flow(P, np.where(P[:, 0] > part, 1.0, -1.0)), recede, low, feather=0.016, tris=1200, seed=seed, inset=0.003)
    return C.done(shell=sh, loose=loose, spread=0.012, kind='long')
