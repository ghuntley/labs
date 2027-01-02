"""Hair grown as layered strand cards over one person's head. Atlas and growth adapted from tests/the-matrix/cast/build."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnmh as gnm, lids
from skinlib import hairline

# atlas tiles: (u0, v0, u1, v1), v up; strands run from v1 (root) down to v0 (tip)
TILES = {'dense': (0.0, 0.5, 0.25, 1.0), 'mid': (0.25, 0.5, 0.5, 1.0), 'wispy': (0.5, 0.5, 0.75, 1.0), 'clump': (0.75, 0.5, 1.0, 1.0),
         'solid': (0.0, 0.0, 0.5, 0.5), 'curl': (0.5, 0.25, 0.75, 0.5), 'short': (0.75, 0.25, 1.0, 0.5), 'wave': (0.5, 0.0, 0.75, 0.25), 'fuzz': (0.75, 0.0, 1.0, 0.25)}


def atlas(n=1024):
    rng = np.random.default_rng(5); S = 2; M = n * S
    A = np.zeros((M, M), np.float32); I = np.zeros((M, M), np.float32); D = np.zeros((M, M), np.float32); R = np.zeros((M, M), np.float32)

    def box(t):
        u0, v0, u1, v1 = TILES[t]; return int(u0 * M), int((1 - v1) * M), int((u1 - u0) * M), int((v1 - v0) * M)

    def strands(t, count, width, spread=1.0, wave=0.0, freq=3, clump=0.0, nclump=6, taper=0.3, lenvar=0.3, alpha=1.0, curl=0.0, root=0.18):
        x0, y0, w, h = box(t); pad = 6 * S
        a = np.zeros((h, w), np.float32); inten = np.zeros((h, w), np.float32); dep = np.zeros((h, w), np.float32); rr = np.zeros((h, w), np.float32)
        centers = rng.uniform(0.15, 0.85, nclump)
        for i in range(count):
            depth = i / count
            u = 0.5 + (rng.random() - 0.5) * spread * 0.92
            u = 0.5 + (u - 0.5) * (0.75 + 0.25 * rng.random()) if rng.random() < 0.5 else u
            c = centers[np.argmin(np.abs(centers - u))]
            L = 1 - lenvar * rng.random() ** 1.5
            s0 = rng.random() ** 2 * root; s = np.linspace(s0, L, 40)
            ph = rng.uniform(0, 6.28) if clump < 0.5 else c * 20 + rng.normal(0, 0.3)
            xx = u + (c - u) * clump * s ** 1.2
            xx = xx + wave * np.sin(s * freq * 6.28 + ph) * (0.3 + s) + rng.normal(0, 0.004)
            yy = s.copy()
            if curl: xx = xx + curl * np.cos(s * freq * 6.28 + ph); yy = yy + curl * 0.5 * np.sin(s * freq * 6.28 + ph)
            px = pad + np.clip(xx, 0, 1) * (w - 2 * pad); py = pad + yy * (h - 2 * pad)
            val = rng.uniform(0.25, 1.0); rv = rng.random(); wd = width * S * rng.uniform(0.7, 1.3)
            for k in range(39):
                q = s[k] / L; ww = max(1, int(round(wd * (1 - taper * 2 * max(0, q - 0.5)))))
                p, p2 = (int(px[k]), int(py[k])), (int(px[k + 1]), int(py[k + 1]))
                al = alpha * (1 - ss(0.75, 1.0, q) * 0.8) * (0.35 + 0.65 * ss(0.0, 0.12, s[k] - s0))
                cv2.line(a, p, p2, float(max(al, 0.05)), ww, cv2.LINE_AA)
                cv2.line(inten, p, p2, float(val), ww); cv2.line(dep, p, p2, float(depth), ww); cv2.line(rr, p, p2, float(rv), ww)
        sl = (slice(y0, y0 + h), slice(x0, x0 + w))
        A[sl] = np.maximum(A[sl], a); cov = inten > 0
        for dst, src in ((I, inten), (D, dep), (R, rr)): dst[sl] = dilate(src, cov) if cov.any() else 0.5

    strands('dense', 420, 2.2, clump=0.25, lenvar=0.25, wave=0.006)
    strands('mid', 200, 2.0, clump=0.45, lenvar=0.35, wave=0.01)
    strands('wispy', 60, 1.6, clump=0.3, lenvar=0.5, wave=0.02, alpha=0.9)
    strands('clump', 260, 2.0, clump=0.8, nclump=4, lenvar=0.3, wave=0.012)
    strands('curl', 160, 2.2, clump=0.6, nclump=7, curl=0.035, freq=7, lenvar=0.3)
    strands('short', 220, 2.4, clump=0.5, nclump=8, lenvar=0.5, taper=0.45)
    strands('wave', 200, 2.0, clump=0.6, nclump=5, wave=0.05, freq=1.5, lenvar=0.3)
    strands('fuzz', 120, 1.5, clump=0.0, wave=0.05, freq=4, lenvar=0.6, alpha=0.8)
    # solid underlayer: opaque with streaky variation and a ragged lower edge
    x0, y0, w, h = box('solid')
    st = ndimage.gaussian_filter(rng.random((h, w)), (40, 1.5)); st = (st - st.mean()) / st.std()
    st2 = ndimage.gaussian_filter(rng.random((h, w)), (80, 8)); st2 = (st2 - st2.mean()) / st2.std()
    edge = ndimage.gaussian_filter1d(rng.random(w), 2); edge = (edge - edge.min()) / np.ptp(edge)
    v = np.linspace(0, 1, h)[:, None]
    A[y0:y0 + h, x0:x0 + w] = (v < 0.8 + 0.2 * edge[None]).astype(np.float32)
    I[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.18 * st + 0.12 * st2, 0, 1); D[y0:y0 + h, x0:x0 + w] = 0.5 + 0.3 * np.clip(st2, -1, 1); R[y0:y0 + h, x0:x0 + w] = np.clip(0.5 + 0.3 * st, 0, 1)
    img = np.stack([I, D, R, A], -1)
    img = cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA)
    return img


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
    """Centre lines; js/gfx/cast/hair.js expands them into ribbons."""
    def __init__(self, K): self.K = K; self.P, self.N, self.W, self.I = [], [], [], []

    def add(self, P, N, width, tiles, layer, rng, taper=0.5, root=0.6, sway=1.0):
        n, K = P.shape[:2]; s = np.linspace(0, 1, K)
        prof = lerp(root, 1, ss(0, 0.2, s)) * (1 - taper * ss(0.5, 1, s))
        self.P.append(P); self.N.append(N); self.W.append(np.broadcast_to(width, (n,))[:, None] * prof)
        t = np.array([TILE_IDS.index(tiles[i]) for i in rng.integers(0, len(tiles), n)])
        self.I.append(np.stack([t / 255, np.full(n, layer), rng.random(n), np.broadcast_to(sway, (n,))], 1))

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
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)


def short(V, seed=1, L=0.05, side=0.022, vol=0.010, svol=0.004, sweep=0.3, back=1.0, mess=0.1, recede=0.0, low=0.0, n=900, lift=0.004, part=None, quiff=0.0):
    """Short hair: combed back and across on top, down and back at the sides."""
    S = Scalp(V, ears=True); rng = np.random.default_rng(seed); C = Cards(6)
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
    for layer, cnt, tiles, wk, vk in ((0.0, n, ['dense'], 1.25, 0.35), (0.5, n, ['dense', 'mid', 'short'], 1.0, 0.75), (1.0, n // 2, ['mid', 'clump', 'wispy'], 0.8, 1.1)):
        P, N, e = S.roots(cnt, rng, recede, low, inset=0.004 if layer == 0 else 0.0)
        t = top(P, 0.33, 0.38); fr = ss(-0.02, 0.1, P[:, 2])
        ramp = 0.35 + 0.65 * ss(0.0, 0.02, e)
        ln = (side + (L - side) * t * (0.6 + 0.4 * fr)) * rng.uniform(0.8, 1.2, cnt) * (0.6 + 0.4 * ramp)
        v = (svol + (vol - svol) * t + quiff * t * fr) * vk * ramp * rng.uniform(0.8, 1.2, cnt)
        paths = grow(S, P, N, flow, ln, 6, lift=lift * (0.5 + layer), vol=lambda s, p: v * np.sin(min(s * 1.6, 1) * 1.57) * (1 - 0.4 * s), stiff=0.5, rng=rng, jitter=mess, gap=0.0015, hug=0.3)
        C.add(relax(paths, 1), outward(S, paths), (0.014 + 0.006 * t) * wk * rng.uniform(0.8, 1.2, cnt), tiles, layer, rng, sway=0.3 * t)
    return C.done()


def bob(V, seed=2, end=0.185, part=0.025, vol=0.016, n=420, curl=0.012, frame=0.75, wave=0.004):
    """Shoulder-length hair from a side parting, falling around the face."""
    S = Scalp(V); rng = np.random.default_rng(seed); C = Cards(14)
    zc = 0.01
    # radius the hair must clear at each height and bearing
    H = gnm.head(); Q = V[H.g('skin_exterior')]
    ys = np.linspace(0.12, 0.42, 61); nb = 72; R = np.zeros((61, nb))
    th = np.arctan2(Q[:, 0], Q[:, 2] - zc); rr = np.hypot(Q[:, 0], Q[:, 2] - zc)
    bi = ((th + np.pi) / (2 * np.pi) * nb).astype(int) % nb; yi = np.clip(((Q[:, 1] - 0.12) / 0.005).astype(int), 0, 60)
    np.maximum.at(R, (yi, bi), rr)
    R = ndimage.maximum_filter(R, (3, 5), mode=('nearest', 'wrap'))
    for i in range(58, -1, -1): R[i] = np.maximum(R[i], R[i + 1] - 0.0012)
    R = ndimage.gaussian_filter(R, (2, 2), mode=('nearest', 'wrap'))
    def rad(y, a): return ndimage.map_coordinates(R, [(y - 0.12) / 0.005, (a + np.pi) / (2 * np.pi) * nb], order=1, mode='grid-wrap')
    def flow(P, N, s):
        x, y, z = P.T; sg = np.where(x > part, 1.0, -1.0); o = np.ones_like(x)
        fr = ss(0.0, 0.09, z)
        across = V3(sg * (1.0 - 0.3 * fr), -0.4 * o, -0.3 - 0.8 * fr)
        down = V3(x * 2, -o, (z - zc) * 2 - 0.3 * fr)
        # keep the face clear
        down[:, 2] -= 1.2 * ss(0.9, 0.5, az(P)) * ss(0.37, 0.33, y)
        return lerp(norm(down), norm(across), (ss(0.33, 0.385, y) * ss(-0.07, -0.01, z))[:, None])
    for layer, cnt, tiles, wk, vk in ((0.0, n, ['dense'], 1.3, 0.3), (0.5, n, ['dense', 'mid', 'clump'], 1.0, 0.7), (1.0, n // 2, ['mid', 'clump', 'wispy'], 0.75, 1.05)):
        P, N, e = S.roots(cnt, rng, inset=0.006 if layer == 0 else 0.0)
        v = vol * vk * rng.uniform(0.8, 1.25, cnt)
        yend = end + rng.normal(0, 0.008, cnt)
        ph = rng.uniform(0, 6.28, cnt)
        def collide(p):
            a = np.arctan2(p[:, 0], p[:, 2] - zc); r = np.hypot(p[:, 0], p[:, 2] - zc)
            low = p[:, 1] < 0.345
            lim = frame * ss(0.37, 0.33, p[:, 1])
            a = np.where(np.abs(a) < lim, np.sign(a + 1e-6) * lim, a)
            need = rad(np.clip(p[:, 1], 0.2, 0.41), a) + v
            r = np.where(low, np.maximum(r, need), r)
            return np.stack([r * np.sin(a), p[:, 1], zc + r * np.cos(a)], 1)
        p = P + N * 0.001; raw = [p]; d = norm(flow(p, N, 0) + rng.normal(0, 0.05, p.shape)); step = 0.008
        for k in range(50):
            want = norm(flow(p, N, 0)); fall = ss(0.36, 0.31, p[:, 1])[:, None]
            want = norm(lerp(want, np.array([0, -1.0, 0]), 0.3 + 0.6 * fall))
            d = norm(d * 0.55 + want * 0.45); q = p + d * step
            g = v * min(1, (k + 1) / 6)
            ti, bw, dist = S.S.closest(q); c = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw)); sd = ((q - c) * nn).sum(1)
            up = ss(0.30, 0.34, q[:, 1])
            q = q + nn * (np.maximum(g - sd, 0) - np.maximum(sd - g, 0) * 0.6 * up)[:, None]
            q = collide(q); d = norm(q - p); p = q; raw.append(p)
        raw = np.stack(raw, 1)
        out = []
        for i in range(cnt):
            q = raw[i]; k = np.argmax(q[:, 1] < yend[i]) or len(q) - 1
            q = resample(q[:max(k, 4) + 1], 14); t = np.linspace(0, 1, 14)
            d = norm((q - [0, 0, zc]) * [1, 0, 1]); sd = np.cross(d, [0, 1, 0])
            hang = ss(0.32, 0.26, q[:, 1])
            q = q + d * ((wave * np.sin(t * 9 + ph[i]) - curl * ss(0.75, 1, t) ** 1.5) * hang)[:, None] + sd * (wave * 0.6 * np.sin(t * 7 + ph[i] * 2) * hang)[:, None]
            out.append(q)
        out = relax(np.array(out), 2)
        r = out - [0, 0.31, zc]; r[..., 1] = np.maximum(r[..., 1], 0) * 1.2 + 0.005
        C.add(out, norm(r), 0.026 * wk * rng.uniform(0.8, 1.2, cnt), tiles, layer, rng, taper=0.35, root=0.5)
    return C.done()
