"""Groomed facial hair: a shell over the lower face with thousands of short strands baked into it, and
small tufts standing off it that give the beard body and a soft outline."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, hair, groom, faces
from garment import G, cut

# The lower face unrolled around a point inside the head: azimuth across, elevation down.
C = np.array([0.0, 0.245, 0.05]); R0 = 0.08
U0, U1, V0, V1 = -0.075, 0.075, -0.02, 0.13
NARROW = (C, U0, U1, V0, V1, 0.01)
WIDE = (np.array([0.0, 0.255, 0.03]), -0.125, 0.125, -0.07, 0.13, 0.0)   # reaches back to the sideburns


def unroll(P, c=C):
    d = np.asarray(P) - c
    return np.stack([np.arctan2(d[..., 0], d[..., 2]) * R0, -np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2])) * R0], -1)


def lip_dist(P):
    """Signed distance outside the lips, in metres."""
    x, y = np.abs(P[..., 0]), P[..., 1]
    u = np.clip(x / 0.0255, 0, 1); mid = 0.2312 - 0.0005 * u
    up = 0.0088 * (1 - u ** 2.2) ** 0.9 - 0.0012 * np.exp(-(x / 0.0035) ** 2) + 0.0006 * np.exp(-((x - 0.007) / 0.004) ** 2)
    lo = 0.0082 * (1 - u ** 2.0) ** 0.75
    d = np.where(y > mid, y - (mid + up), (mid - lo) - y)
    return np.where(x > 0.0255, np.hypot(x - 0.0255, y - mid), d)


class Beard:
    """line(P) -> signed distance inside the beard; thick(P, e); flow(P) -> direction; length(P)."""
    def __init__(self, line, thick, flow, length, seed=1, **o):
        self.o = o = {**dict(tex=512, strands=14000, clumps=700, clump=0.3, width=0.4, var=0.10, clump_var=0.06, jitter=0.22, wave=0.15,
                             fade=0.003, solid=0.005, fill=0.5, gain=0.9, over=0.0015, cards=220, card_w=0.0045, card_lift=0.0014, card_len=1.2,
                             tris=1400, wobble=0.0015, grey=0.03, density=None, alpha=0.6, most=0.92, tiles=(1, 2, 3), win=NARROW, hang=None, push=None, shade=0.45, lipgap=0.0003), **o}
        self.win = o['win']; c, u0, u1, v0, v1, z0 = self.win
        self.rng = np.random.default_rng(seed); self.seed = seed
        H = gnm.head(); V = H.V
        self.line0, self.thick, self.flow, self.length = line, thick, flow, length
        ext = H.g('skin_exterior') & ~H.g('ears')
        q = unroll(V, c); inside = ext & (V[:, 2] > c[2] + z0) & (q[:, 0] > u0) & (q[:, 0] < u1) & (q[:, 1] > v0) & (q[:, 1] < v1) & (V[:, 1] > 0.15)
        T = H.T[inside[H.T].all(1)]
        N = vnormals(V, H.T[H.faces(H.g('skin_exterior'))])
        self.S = Surface(V, T); self.S.N = norm(smooth(N, faces.head_adj(), 3))
        self.T = T
        # dense samples of the skin
        a, b, c = (V[T[:, i]] for i in range(3)); area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        m = 80000; ti = self.rng.choice(len(T), m, p=area / area.sum()); r1, r2 = np.sqrt(self.rng.random(m)), self.rng.random(m)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
        self.P = (V[T[ti]] * bw[..., None]).sum(1); self.E = self.line(self.P)

    def line(self, P):
        return np.minimum(self.line0(P) + (fbm3(P, 160, 2, self.seed) - 0.5) * self.o['wobble'] * 2, lip_dist(P) + self.o['lipgap'])

    def dens(self, P): return self.o['density'](P) if self.o['density'] else np.ones(len(P))

    def roots(self, n, lo=0.0):
        o = self.o; w = ss(lo - o['fade'], lo + o['fade'], self.E) * self.dens(self.P)
        i = self.rng.choice(len(w), n, p=w / w.sum())
        return self.P[i] + self.rng.normal(0, 0.0003, (n, 3))

    def snap(self, P):
        ti, bw, _ = self.S.closest(P); return self.S.point(ti, bw), norm(self.S.interp(self.S.N, ti, bw))

    def trace(self, P, L, steps=6, jit=None, over=None):
        o = self.o; rng = self.rng; n = len(P); jit = o['jitter'] if jit is None else jit; over = o['over'] if over is None else over
        p, N = self.snap(P); out = np.zeros((n, steps + 1, 3)); out[:, 0] = p
        off = rng.normal(0, jit, n); ph = rng.random(n) * 6.28; lim = -over * rng.uniform(0.3, 1.2, n)
        alive = np.ones(n, bool); lens = np.full(n, steps + 1); ds = (L / steps)[:, None]
        for i in range(steps):
            f = self.flow(p); f = norm(f - N * (f * N).sum(1, keepdims=True)); side = np.cross(N, f)
            ang = (off + o['wave'] * np.sin(ph + i * 0.9))[:, None]
            q, N2 = self.snap(p + (f * np.cos(ang) + side * np.sin(ang)) * ds)
            # moustache hairs may hang a little over the lip
            dead = alive & (self.line(q) < lim) & (i > 0)
            lens[dead] = i + 1; alive &= ~dead
            p = np.where(alive[:, None], q, p); N = N2; out[:, i + 1] = p
        return out, lens

    def px(self, P, n):
        c, u0, u1, v0, v1, _ = self.win; q = unroll(P, c); return np.stack([(q[..., 0] - u0) / (u1 - u0) * n, (q[..., 1] - v0) / (v1 - v0) * n], -1)

    def bake(self):
        o = self.o; rng = self.rng; n = o['tex']; S = 2; M = n * S
        nc, ns, steps = o['clumps'], o['strands'], 8
        G0 = self.roots(nc); GL = self.length(G0) * rng.uniform(0.8, 1.2, nc); GP, _ = self.trace(G0, GL, steps)
        P = self.roots(ns); _, gi = cKDTree(G0).query(P)
        L = lerp(self.length(P) * rng.uniform(0.6, 1.3, ns), GL[gi], 0.5)
        SP, ln = self.trace(P, L, steps)
        t = (np.linspace(0, 1, steps + 1) ** 1.3)[None, :, None]
        tgt = SP[:, :1] + (GP[gi] - GP[gi][:, :1]) - (SP[:, :1] - GP[gi][:, :1]) * 0.6
        SP = lerp(SP, tgt, o['clump'] * t)
        dep = np.clip(rng.random(nc)[gi] * 0.6 + rng.random(ns) * 0.4, 0, 1); order = np.argsort(dep)
        v = rng.normal(0, o['clump_var'], nc)[gi] + rng.normal(0, o['var'], ns) + (rng.random(ns) < o['grey']) * 0.3
        val = np.stack([0.40 + v, 0.62 + v], 1) * (0.8 + 0.35 * dep)[:, None]
        wid = o['width'] * S * rng.uniform(0.7, 1.3, ns); alpha = o['alpha'] * rng.uniform(0.6, 1.2, ns)
        img = np.zeros((M, M, 3)); img[..., 0] = 0.42; acc = np.zeros((M, M))
        groom._splat(self.px(SP, M)[order], ln[order].astype(np.int64), val[order], rng.random(ns), dep[order], wid[order], alpha[order], img, acc)
        # the skin under every texel
        H = gnm.head(); q = self.px(H.V, n); r = np.linalg.norm(H.V - self.win[0], axis=1)
        tid, bw, _ = raster(np.c_[q, -r], self.T, n, n)
        cov0 = tid >= 0; idx = ndimage.distance_transform_edt(~cov0, return_indices=True)[1]
        tid, bw = tid[idx[0], idx[1]], bw[idx[0], idx[1]]
        TP = (H.V[self.T[tid]] * bw[..., None]).sum(2).reshape(-1, 3)
        E = self.line(TP).reshape(n, n); D = self.dens(TP).reshape(n, n)
        small = lambda a: cv2.resize(a.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
        st, I = np.clip(small(acc) * o['gain'], 0, 1), small(img[..., 0])
        ramp = ss(-o['fade'], o['solid'], E)
        # strands carry the edge; a softer fill beneath keeps the middle dense
        fill = o['fill'] * ss(0.0, o['solid'] * 1.5, E) * D
        cov = np.clip(1 - (1 - st * (0.5 + 0.5 * ramp)) * (1 - fill), 0, 1) * o['most']
        rel = ndimage.gaussian_filter(st, 2) - ndimage.gaussian_filter(st, 10)
        I = I * (1 + 0.8 * rel)
        known = st > 0.2
        if known.any(): I = np.where(known, I, ndimage.gaussian_filter(dilate(I, known), 3))
        self.cov = cov
        return np.stack([np.clip(I, 0, 1), cov], -1)

    def uv(self, P):
        n = self.o['tex']; q = self.px(P, n); return np.stack([q[:, 0] / n, 1 - q[:, 1] / (n + n // 4)], -1)

    def height(self, P):
        e = self.line(P); return 0.0008 + self.thick(P, e) * ss(-0.004, 0.008, e)

    def disp(self, P, N, e):
        h = self.height(P); return N * h[:, None] + self.o['push'](P, e) * ss(-0.004, 0.012, e)[:, None]

    def build(self, name, **meta):
        o = self.o; n = o['tex']; H = gnm.head()
        tex = self.bake()
        strip = cached(f'strip{n}_3', lambda: groom.card_strip(n))[..., [0, 3]]
        groom.save_hair(np.concatenate([tex, strip], 0), name, 88)
        g = cut(G(H.V, self.T), self.line(H.V) + o['fade'] + o['over'] + 0.002)
        T = simplify(g.V, g.T, o['tris']); vid, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3)
        P, N = self.snap(g.V[vid])
        V = P + N * self.height(P)[:, None]
        F = self.flow(P); F = norm(F - N * (F * N).sum(1, keepdims=True))
        uv = self.uv(P); e = self.line(P)
        if o['push']:
            A = adjacency(T, len(V)); D = smooth(self.disp(P, N, e), A, 3)
            V = P + D; N = norm(lerp(N, vnormals(V, T), 0.6))
        hm = hair.HairMesh()
        hm.shell(V, T, uv, F, N, o['shade'] + 0.2 * ss(0, 0.01, e))
        hm.lods = [simplify(V, T, max(150, int(len(T) * f)), uv, [0.5, 0.5]) for f in (0.5, 0.25)]
        self.cards(hm)
        if o['hang']: o['hang'](self, hm)
        tiles = [(k / 8 + 0.004, 0.004, (k + 1) / 8 - 0.004, 0.2 - 0.004) for k in range(8)]
        return hm, dict(tex=f'hair/{name}.webp', tiles=tiles, face=1, beard=1, **meta)

    def cards(self, hm):
        o = self.o; rng = self.rng
        if not o['cards']: return
        P = self.roots(o['cards'], lo=0.002)
        L = self.length(P) * o['card_len'] * rng.uniform(0.8, 1.3, len(P))
        SP, ln = self.trace(P, L, 3, o['jitter'] * 1.3)
        for i in range(len(P)):
            if ln[i] < 3: continue
            q, N = self.snap(SP[i, :ln[i]]); k = len(q); t = np.linspace(0, 1, k)
            h = self.height(q); lift = o['card_lift'] * rng.uniform(0.5, 1.5) * np.clip(h / 0.0025, 0.5, 1.3)
            path = q + N * (h * (0.5 + 0.5 * t) + lift * t ** 0.8)[:, None]
            if o['push']: path = path + o['push'](q, self.line(q)) * ss(-0.004, 0.012, self.line(q))[:, None]
            d = norm(np.gradient(path, axis=0)); N = norm(N + np.cross(d, N) * rng.normal(0, 0.35))
            w = o['card_w'] * rng.uniform(0.7, 1.3) * (1 - 0.5 * t ** 1.5)
            hm.add(path, w, N, int(rng.choice(o['tiles'])), rng.random(), 0.0, 0.9, 2, 0.0, 0.6, 0)


# ------------------------------------------------------------------ styles
def goatee(name, seed=3, **o):
    """A closely trimmed circle beard: moustache, narrow links past the corners of the mouth, and a chin patch."""
    def line(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        u = x / 0.03
        # moustache, tapering and drooping at the ends
        top = 0.2512 - 0.006 * u ** 1.6 - 0.012 * ss(0.6, 1.1, u)
        mus = np.minimum(np.minimum(top - y, y - (0.236 - 0.012 * u ** 2)), 0.0325 - x)
        # chin patch, widening downward and running a little way under the jaw
        half = 0.013 + 0.011 * ss(0.220, 0.200, y)
        chin = np.minimum(np.minimum(half - x, 0.2160 - 0.004 * (x / 0.02) ** 2 - y), z - 0.094)
        soul = np.minimum(np.minimum(0.004 + 0.006 * ss(0.222, 0.213, y) - x, y - 0.205), 0.2225 - y)
        # links around the corners of the mouth
        cx = 0.0285 - np.maximum(0.232 - y, 0) * 0.45
        link = np.minimum(0.0030 + 0.003 * ss(0.222, 0.205, y) - np.abs(x - cx), np.minimum(y - 0.198, 0.242 - y))
        return np.maximum.reduce([mus, chin, soul, link])

    def thick(P, e):
        x, y = np.abs(P[:, 0]), P[:, 1]
        return 0.0006 + 0.0008 * ss(0.236, 0.244, y) * ss(0.03, 0.015, x) + 0.0016 * ss(0.212, 0.195, y) * ss(0.03, 0.01, x)

    def flow(P):
        x, y, z = P.T; ax = np.abs(x); sg = np.sign(x)
        up = ss(0.230, 0.238, y)
        fx = sg * lerp(0.1 + 0.2 * ss(0.0, 0.02, ax), 0.3 + 0.8 * ss(0.0, 0.022, ax) * ss(0.034, 0.024, ax), up)
        return np.stack([fx, -np.ones_like(x), -0.6 * ss(0.2, 0.18, y)], 1)

    def length(P):
        y = P[:, 1]
        return 0.0035 + 0.0025 * ss(0.236, 0.244, y) + 0.003 * ss(0.212, 0.195, y)

    def density(P):
        x, y = np.abs(P[:, 0]), P[:, 1]
        link = ss(0.018, 0.025, x) * ss(0.205, 0.215, y) * ss(0.24, 0.232, y)
        return (1 - 0.3 * link - 0.2 * np.exp(-(x / 0.003) ** 2) * ss(0.238, 0.244, y)) * (0.9 + 0.2 * fbm3(P, 250, 2, 9))

    return Beard(line, thick, flow, length, seed, **{'density': density, **o}).build(name)


# ------------------------------------------------------------------ full beards and moustaches
def jaw_y(x):
    """Height of the jaw line at half width x."""
    return np.interp(x, [0, 0.018, 0.031, 0.045, 0.057, 0.064, 0.068, 0.072, 0.08], [0.191, 0.192, 0.194, 0.201, 0.212, 0.227, 0.242, 0.264, 0.29])


def tache_line(P, w=0.033, top=0.2515, droop=0.012, low=0.0, thin=0.0):
    x, y = np.abs(P[..., 0]), P[..., 1]; u = x / w
    t = top - thin - 0.006 * u ** 1.6 - droop * ss(0.6, 1.1, u)
    b = 0.236 + low - droop * u ** 2
    return np.minimum(np.minimum(t - y, y - b), w - x)


def hang_cards(count, length, width=0.012, where=None, out=0.35, tiles=(0, 1, 5, 6), grav=1.0, jitter=0.15, inward=0.0, K=5, lo=0.004):
    """Tufts that leave the skin and hang free, giving a beard length."""
    def f(B, hm):
        rng = B.rng; w = ss(lo, lo + 0.006, B.E) * B.dens(B.P)
        if where is not None: w = w * where(B.P)
        i = rng.choice(len(w), count, p=w / w.sum()); P, N = B.snap(B.P[i])
        e = B.line(P); D = B.disp(P, N, e) if B.o['push'] else N * B.height(P)[:, None]
        L = length(P) * rng.uniform(0.8, 1.15, count)
        for j in range(count):
            if L[j] < 0.004: continue
            n = N[j]; fl = norm(B.flow(P[j:j + 1])[0])
            d0 = norm(fl * 0.7 + n * out + rng.normal(0, jitter, 3))
            d1 = norm(np.array([-P[j, 0] * inward * 10, -grav, 0.05]) + fl * 0.3 + rng.normal(0, jitter, 3))
            q = [P[j] + D[j] * 0.6]; t = np.linspace(0, 1, K)
            for k in range(1, K): q.append(q[-1] + norm(lerp(d0, d1, ss(0, 0.8, t[k]))) * L[j] / (K - 1))
            q = np.array(q)
            d = norm(np.gradient(q, axis=0)); nn = norm(n + [0, 0.2, 0.3]); nn = norm(nn - d * (d @ nn)[:, None] + np.cross(d, nn) * rng.normal(0, 0.4))
            hm.add(q, width * rng.uniform(0.7, 1.3) * (1 - 0.35 * t ** 1.5), nn, int(rng.choice(tiles)), rng.random(), 0.0, 0.8, 2, 0.0, 0.6, 0)
    return f


def both_(*fs):
    def f(B, hm):
        for g in fs:
            if g: g(B, hm)
    return f


def full_beard(name, seed=5, cheek=0.0, vol=0.008, drop=0.02, neck=0.03, burn=1.0, tache=1.0, cards=420, hangn=260, tex=768, **o):
    """A full beard from sideburn to sideburn. drop: how far it hangs below the chin."""
    def line(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        # cheek line from the corner of the mouth up to the sideburn
        top = np.interp(z, [0.03, 0.04, 0.05, 0.065, 0.085, 0.10, 0.115, 0.13], [0.30, 0.30, 0.285, 0.262, 0.248, 0.243, 0.240, 0.236]) + cheek
        top = top - (1 - burn) * 0.05 * ss(0.08, 0.05, z)
        # lower edge under the jaw
        low = jaw_y(x) - neck
        f = np.minimum(top - y, y - low)
        f = np.minimum(f, z - np.interp(y, [0.15, 0.19, 0.23, 0.30], [0.085, 0.075, 0.042, 0.036]))
        f = np.minimum(f, np.maximum(x - 0.03, 0.236 - y))
        return np.maximum(f, tache_line(P, 0.034, 0.2515, 0.014)) if tache else f

    def chin(P): return ss(0.225, 0.19, P[..., 1]) * ss(0.06, 0.02, np.abs(P[..., 0]))

    def thick(P, e):
        x, y = np.abs(P[:, 0]), P[:, 1]
        v = vol * (0.4 + 0.6 * ss(0.27, 0.21, y)) * ss(0.0, 0.02, e) * (1 - 0.5 * ss(0.03, 0.015, x) * ss(0.21, 0.222, y))
        return v + 0.002 * ss(0.236, 0.244, y) * ss(0.03, 0.015, x)

    def push(P, e):
        c = chin(P); return np.stack([-P[:, 0] * 0.1 * c, -drop * 0.5 * c, drop * 0.3 * c], 1)

    def flow(P):
        x, y, z = P.T; ax = np.abs(x); sg = np.sign(x)
        up = ss(0.230, 0.238, y) * ss(0.04, 0.03, ax)
        fx = sg * lerp(0.15 * ss(0.0, 0.03, ax), 0.3 + 0.8 * ss(0.0, 0.022, ax), up)
        return np.stack([fx, -np.ones_like(x), 0.3 * ss(0.03, 0.0, ax) * ss(0.2, 0.18, y) + 0.2 * ss(0.08, 0.05, z)], 1)

    def length(P):
        return 0.008 + 0.012 * ss(0.26, 0.20, P[:, 1]) + drop * 0.3 * chin(P)

    def density(P):
        return 0.9 + 0.2 * fbm3(P, 200, 2, seed)

    hang = both_(hang_cards(hangn, lambda P: (0.005 + drop * (0.4 + 0.6 * chin(P))) * ss(0.26, 0.215, P[:, 1]) + 0.004, 0.012, lambda P: ss(0.25, 0.225, P[:, 1]) * (1 - ss(0.035, 0.02, np.abs(P[:, 0])) * ss(0.205, 0.215, P[:, 1])), 0.25, (0, 1, 2, 5), inward=0.8, jitter=0.2),
                 hang_cards(50, lambda P: 0.007 + 0 * P[:, 0], 0.006, lambda P: (P[:, 1] > 0.238) * (np.abs(P[:, 0]) < 0.03) * 1.0, 0.5, (1, 2, 5), 0.8, K=4, lo=0.0) if tache else None)
    kw = dict(tex=tex, strands=26000, clumps=900, clump=0.4, width=0.45, fill=0.9, most=0.97, fade=0.006, solid=0.012, wobble=0.004, cards=cards, card_w=0.007,
              card_lift=0.0025, tris=1400, win=WIDE, push=push, hang=hang, density=density, shade=0.55, tiles=(0, 1, 2, 5), grey=0.06, over=0.003, lipgap=0.001)
    kw.update(o)
    return Beard(line, thick, flow, length, seed, **kw).build(name)


def moustache(name, seed=7, w=0.034, top=0.2515, droop=0.012, thin=0.0, vol=0.003, hang=0.008, sweep=0.0, n=120, **o):
    """Moustache alone. sweep>0 draws the ends outward and down in a broad handlebar."""
    line = lambda P: tache_line(P, w, top, droop, thin * 0.6, thin)
    thick = lambda P, e: vol * ss(0, 0.004, e) * (0.6 + 0.4 * ss(0.0, 0.012, np.abs(P[:, 0])))
    def flow(P):
        x = P[:, 0]; ax = np.abs(x)
        return np.stack([np.sign(x) * (0.4 + (1.0 + sweep) * ss(0.0, 0.02, ax)), -np.ones_like(x) * (1 - 0.5 * min(sweep, 1)), -0.5 * ss(0.02, 0.04, ax)], 1)
    length = lambda P: 0.005 + 0.006 * ss(0, 0.03, np.abs(P[:, 0])) * (0.5 + sweep)
    def extra(B, hm):
        rng = B.rng
        P, N = B.snap(B.roots(n, lo=0.001)); t = np.linspace(0, 1, 6)
        for p, nn in zip(P, N):
            sg = np.sign(p[0]) or 1; ax = abs(p[0]); u = ax / w
            L = hang * rng.uniform(0.7, 1.3) * (0.6 + 0.8 * u)
            d0 = norm([sg * (0.5 + sweep * 1.2), -1.0 + 0.5 * min(sweep, 1), 0.3]); d1 = norm([sg * (0.2 + sweep * 0.4), -1.0, -0.2 * u])
            q = [p + nn * vol * 0.5]
            for k in range(1, 6): q.append(q[-1] + norm(lerp(d0, d1, t[k]) + rng.normal(0, 0.08, 3)) * L / 5)
            q = np.array(q); q = hair.scalp().push(q, 0.002)
            hm.add(q, 0.007 * rng.uniform(0.7, 1.3) * (1 - 0.6 * t ** 1.5), np.tile(norm(nn + [0, 0.3, 0.3]), (6, 1)), int(rng.choice((0, 1, 5))), rng.random(), 0.0, 0.7, 2, 0.0, 0.6, 0)
    kw = dict(tex=512, strands=9000, clumps=400, fill=0.8, most=0.97, cards=120, card_w=0.005, tris=700, hang=extra if n else None, shade=0.55, over=0.004, fade=0.002, solid=0.004)
    kw.update(o)
    return Beard(line, thick, flow, length, seed, **kw).build(name)


def pencil(name, seed=8):
    """A thin pencil moustache."""
    def line(P):
        x, y = np.abs(P[..., 0]), P[..., 1]; u = x / 0.027
        c = 0.2435 - 0.007 * u ** 2.2
        return np.minimum(0.0016 * (1 - 0.5 * u ** 2) - np.abs(y - c), np.minimum(0.027 - x, x - 0.0015))
    return Beard(line, lambda P, e: 0.0004 + 0 * e, lambda P: np.stack([np.sign(P[:, 0]), -0.6 * np.ones(len(P)), 0 * P[:, 0]], 1), lambda P: 0.003 + 0 * P[:, 0], seed,
                 tex=512, strands=5000, clumps=200, fill=0.9, most=0.97, cards=0, tris=500, fade=0.0008, solid=0.0012, wobble=0.0004, over=0.0005, shade=0.5).build(name)


# ------------------------------------------------------------------ an unkempt full beard with feathered edges
def tuft_strip(n, seed=11):
    """Eight tufts for a full beard: 0-2 full locks, 3-4 loose locks, 5-6 sparse edge hairs, 7 flyaways."""
    rng = np.random.default_rng(seed); S = 2; tw = n // 8; th = n // 4; W, H = tw * S, th * S; K = 24
    out = np.zeros((th, n, 2)); t = np.linspace(0, 1, K)[None]
    # count, clumps, pull, wave, ends, core, width
    specs = [(220, 3, 0.45, 0.03, (0.6, 1.0), 0.4, 1.3), (200, 2, 0.55, 0.035, (0.6, 1.0), 0.35, 1.3), (200, 4, 0.4, 0.03, (0.55, 1.0), 0.35, 1.3),
             (100, 3, 0.5, 0.04, (0.5, 1.0), 0.0, 1.3), (80, 2, 0.55, 0.05, (0.5, 1.0), 0.0, 1.3),
             (45, 4, 0.25, 0.04, (0.45, 1.0), 0.0, 1.3), (30, 3, 0.3, 0.05, (0.5, 1.0), 0.0, 1.3), (12, 3, 0.2, 0.08, (0.6, 1.0), 0.0, 1.2)]
    for k, (cnt, cl, pull, wave, ends, core, wid) in enumerate(specs):
        cx = np.linspace(0.3, 0.7, cl) + rng.normal(0, 0.03, cl); cph = rng.uniform(0, 6.28, cl); cend = rng.uniform(*ends, cl); cval = rng.normal(0, 0.06, cl)
        x0 = np.clip(rng.normal(0.5, 0.17, cnt), 0.1, 0.9); ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, 0.12, (cnt, cl)), 1)
        y1 = np.clip(lerp(rng.uniform(*ends, cnt), cend[ci], 0.5) + rng.normal(0, 0.07, cnt) - 0.25 * (np.abs(x0 - 0.5) * 2) ** 2, 0.4, 0.98)
        y0 = rng.random(cnt) ** 1.5 * 0.25
        y = y0[:, None] + (y1 - y0)[:, None] * t
        x = lerp(x0[:, None], cx[ci][:, None], np.clip(pull * ss(0.1, 1.0, t) * rng.uniform(0.6, 1.2, (cnt, 1)), 0, 0.95))
        x = np.clip(x + wave * np.sin(y * 8 + cph[ci][:, None]) * (0.3 + y) + 0.4 * wave * np.sin(y * 11 + rng.uniform(0, 6.28, (cnt, 1))), 0.04, 0.96)
        dep = rng.random(cnt); o = np.argsort(dep)
        v = 0.5 + cval[ci] + rng.normal(0, 0.09, cnt) + (dep - 0.5) * 0.16
        img = np.zeros((H, H, 3)); img[..., 0] = 0.45; acc = np.zeros((H, H))
        groom._splat(np.stack([x * W, y * (H - 1)], -1)[o], np.full(cnt, K, np.int64), np.stack([v - 0.06, v + 0.06], 1)[o], rng.random(cnt), dep[o],
                     wid * n / 768 * rng.uniform(0.7, 1.3, cnt), rng.uniform(0.7, 1.0, cnt), img, acc)
        small = lambda a: cv2.resize(a[:, :W].astype(np.float32), (tw, th), interpolation=cv2.INTER_AREA).astype(float)
        I, A = small(img[..., 0]), small(acc)
        yy = (np.arange(th) / (th - 1))[:, None]; xx = (np.arange(tw) / (tw - 1))[None]
        body = ndimage.gaussian_filter(A, (5, 3))
        A = np.maximum(np.clip(A * (0.9 if core else 0.8), 0, 0.9 if core else 0.75), core * ss(0.3, 0.7, body) * (1 - ss(0.35, 0.7, yy)))
        st = ndimage.gaussian_filter(rng.standard_normal(tw), 1.5); st /= st.std()
        A *= ss(0.0, 0.4, yy - 0.06 - 0.06 * st[None] - 0.2 * (np.abs(xx - 0.5) * 2) ** 2) * ss(0.0, 0.15, xx) * ss(1.0, 0.85, xx) * ss(1.0, 0.7, yy)
        known = A > 0.25
        I = np.where(known, I, ndimage.gaussian_filter(dilate(I, known), 3))
        crown = ndimage.gaussian_filter(A, 8); crown /= max(crown.max(), 1e-3)
        I = 0.5 + (I - I[known].mean()) * 1.1 + 0.06 * (crown - 0.6)
        out[:, k * tw:(k + 1) * tw] = np.stack([np.clip(I, 0, 1), A], -1)
    return out


class SoftBeard(Beard):
    """A full beard whose edges thin out strand by strand over `feather` metres and whose volume is carried by layered tufts."""
    FEATHER = 0.026

    def __init__(self, line, tache, *a, **o):
        self.body, self.tache = line, tache
        super().__init__(lambda P: np.maximum(line(P), tache(P)), *a, **o)

    def line(self, P):
        wob = (fbm3(P, 90, 2, self.seed) - 0.5) * 0.012 + (fbm3(P, 300, 2, self.seed + 3) - 0.5) * 0.004
        return np.minimum(np.maximum(self.body(P) + wob, self.tache(P) + wob * 0.3), lip_dist(P) + self.o['lipgap'])

    def cover(self, P):
        """How thickly hair grows: a long ramp over the cheeks and neck, a shorter one about the mouth."""
        wob = (fbm3(P, 90, 2, self.seed) - 0.5) * 0.012 + (fbm3(P, 300, 2, self.seed + 3) - 0.5) * 0.004
        c = np.maximum(ss(-self.FEATHER * 0.6, self.FEATHER, self.body(P) + wob), ss(-0.005, 0.004, self.tache(P) + wob * 0.2))
        return c * ss(-0.002, 0.005, lip_dist(P) + self.o['lipgap'])

    def bake(self):
        o = self.o; rng = self.rng; n = o['tex']; S = 2; M = n * S; steps = 8; nc, ns = o['clumps'], o['strands']
        C0 = self.cover(self.P); w = (C0 > 0.02) * (0.25 + C0) * self.dens(self.P)
        pick = lambda m: self.P[rng.choice(len(w), m, p=w / w.sum())]
        G0 = pick(nc); GL = self.length(G0) * rng.uniform(0.8, 1.2, nc)
        P = pick(ns); _, gi = cKDTree(G0).query(P)
        edge = self.cover(P)
        L = lerp(self.length(P) * rng.uniform(0.6, 1.3, ns), GL[gi], 0.6) * lerp(0.6, 1.0, edge)
        # strands are drawn straight down the unrolled face, so that none swirl under the chin
        t = np.linspace(0, 1, steps + 1)[None]
        q = self.px(P, M); gq = self.px(G0, M)
        f = self.flow(P); side = np.cross([0, 1, 0], norm((P - self.win[0]) * [1, 0, 1]))
        fx = (f * side).sum(1)
        scale = M / (self.win[2] - self.win[1])
        ang = np.arctan2(fx, 1.0) + rng.normal(0, o['jitter'], nc)[gi] + rng.normal(0, 0.12, ns)
        ph = rng.uniform(0, 6.28, nc)[gi]; amp = rng.uniform(0.5, 1.5, nc)[gi][:, None] * o['wave']
        ln = (L * scale)[:, None]
        d = np.stack([np.sin(ang), np.cos(ang)], 1)[:, None]
        s = np.stack([d[..., 1], -d[..., 0]], -1)
        pull = ((gq[gi] - q) * [1, 0.3])[:, None] * (o['clump'] * t ** 1.3)[..., None]
        SP = q[:, None] + d * (ln * t)[..., None] + s * (np.sin(t * 5 + ph[:, None]) * amp * ln * 0.3 * t)[..., None] + pull
        dep = np.clip(rng.random(nc)[gi] * 0.7 + rng.random(ns) * 0.3, 0, 1); order = np.argsort(dep)
        v = rng.normal(0, o['clump_var'], nc)[gi] + rng.normal(0, o['var'], ns) + (rng.random(ns) < o['grey']) * 0.2
        val = np.stack([0.45 + v, 0.57 + v], 1) * (0.85 + 0.28 * dep)[:, None]
        img = np.zeros((M, M, 3)); img[..., 0] = 0.45; acc = np.zeros((M, M))
        groom._splat(SP[order], np.full(ns, steps + 1, np.int64), val[order], (0.5 * rng.random(nc)[gi] + 0.5 * rng.random(ns))[order], dep[order], (o['width'] * S * rng.uniform(0.7, 1.3, ns))[order],
                     (0.7 * rng.uniform(0.6, 1.2, ns))[order], img, acc)
        H = gnm.head(); tid, bw, _ = raster(np.c_[self.px(H.V, n), -np.linalg.norm(H.V - self.win[0], axis=1)], self.T, n, n)
        idx = ndimage.distance_transform_edt(tid < 0, return_indices=True)[1]; tid, bw = tid[idx[0], idx[1]], bw[idx[0], idx[1]]
        TP = (H.V[self.T[tid]] * bw[..., None]).sum(2).reshape(-1, 3)
        C = self.cover(TP).reshape(n, n); lips = ss(-0.004, 0.0, lip_dist(TP)).reshape(n, n)
        small = lambda a: cv2.resize(a.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
        st, I = np.clip(small(acc) * 1.1, 0, 1), small(img[..., 0])
        # toward the edge only the foremost strands remain, over a faint haze
        r_ = small(img[..., 2]); r_ = np.clip((r_ - 0.2) / 0.6, 0, 1)
        keep = ss(1.05 - C * 1.2 - 0.15, 1.05 - C * 1.2 + 0.15, r_)
        haze = 0.6 * ss(0.05, 1.0, C) * ndimage.gaussian_filter(st, 3)
        fill = o['fill'] * ss(0.7, 1.0, C)
        cov = np.maximum(st * keep * lerp(0.4, 0.95, C), haze)
        cov = np.clip(1 - (1 - cov) * (1 - fill), 0, 1) * o['most'] * lips * ss(0.0, 0.15, C)
        rel = ndimage.gaussian_filter(st, 2) - ndimage.gaussian_filter(st, 10)
        known = st > 0.2
        I = np.where(known, I, ndimage.gaussian_filter(dilate(I, known), 3))
        I = 0.5 + (I - I[known].mean()) * 1.15 + 0.3 * rel
        return np.stack([np.clip(I, 0, 1), cov], -1)

    def build(self, name, **meta):
        o = self.o; n = o['tex']; H = gnm.head()
        groom.save_hair(np.concatenate([self.bake(), tuft_strip(n)], 0), name, 88)
        g = cut(G(H.V, self.T), self.line(H.V) + self.FEATHER * 0.6 + 0.006)
        T = simplify(g.V, g.T, o['tris']); vid, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3)
        P, N = self.snap(g.V[vid]); e = self.line(P); c = self.cover(P)
        A = adjacency(T, len(P)); V = P + smooth(self.disp(P, N, e), A, 4)
        N = norm(lerp(N, vnormals(V, T), 0.5)); F = self.flow(P); F = norm(F - N * (F * N).sum(1, keepdims=True))
        uv = self.uv(P); hm = hair.HairMesh()
        hm.shell(V, T, uv, F, N, o['shade'] + 0.08 * c, 1.0, 0.2 * c)
        hm.lods = [simplify(V, T, max(150, int(len(T) * f)), uv, [0.5, 0.5]) for f in (0.5, 0.25)]
        self.tufts(hm)
        tiles = [(k / 8 + 0.004, 0.004, (k + 1) / 8 - 0.004, 0.2 - 0.004) for k in range(8)]
        return hm, dict(tex=f'hair/{name}.webp', tiles=tiles, face=1, beard=1, **meta)

    def tufts(self, hm):
        o = self.o; rng = self.rng; K = 5; t = np.linspace(0, 1, K)
        C0 = self.cover(self.P)

        def pick(m, w):
            i = rng.choice(len(w), m, p=w / w.sum()); return self.snap(self.P[i])

        def lay(P, N, L, width, tiles, lift, free, shade, alpha_fade=0.9, layer=0):
            e = self.line(P); D = self.disp(P, N, e); F = self.flow(P)
            for j in range(len(P)):
                p, nn = P[j], N[j]; l = L[j] * rng.uniform(0.75, 1.25)
                fl = norm(F[j] + rng.normal(0, 0.15, 3))
                # follow the skin at first, then fall free below the jaw
                q = [p + D[j] * 0.6]; d = norm(fl - nn * (fl @ nn) * 0.8 + nn * 0.15)
                hang = free * ss(0.225, 0.195, p[1])
                for k in range(1, K):
                    nxt = q[-1] + d * l / (K - 1)
                    s, sn = self.snap(nxt[None]); s, sn = s[0], sn[0]
                    want = s + self.disp(s[None], sn[None], self.line(s[None]))[0] * (0.7 + 0.35 * ss(0, 0.5, t[k])) + sn * lift * t[k]
                    nxt = lerp(want, nxt, hang * ss(0.0, 0.6, t[k]))
                    d = norm(lerp(norm(nxt - q[-1]), norm(np.array([-p[0] * 5, -1, 0.05])), 0.2 + 0.4 * hang))
                    q.append(nxt)
                q = np.array(q); dd = norm(np.gradient(q, axis=0))
                out = norm(nn + [0, 0.15, 0.3]); out = norm(out - dd * (dd @ out)[:, None] * 0.8 + np.cross(dd, out) * rng.normal(0, 0.15))
                w = width * rng.uniform(0.75, 1.3) * (0.8 + 0.2 * ss(0, 0.3, t)) * (1 - 0.3 * t ** 1.5)
                hm.add(q, w, out, int(rng.choice(tiles)), rng.random(), o['tint'] * rng.random() * lerp(0.4, 1.0, t), alpha_fade, 2, 0.0, shade * 0.95 * rng.uniform(0.95, 1.05), layer)

        x, y = np.abs(self.P[:, 0]), self.P[:, 1]
        z = self.P[:, 2]
        mouth = ss(0.03, 0.04, x) + ss(0.216, 0.205, y)
        body = ss(0.85, 1.0, C0) * np.clip(mouth, 0, 1) * ss(0.175, 0.19, y) * ss(0.235, 0.21, y)
        drop = o['drop']
        L = lambda P: 0.016 + 0.008 * ss(0.25, 0.20, P[:, 1]) + drop * 0.6 * ss(0.22, 0.195, P[:, 1]) * ss(0.06, 0.02, np.abs(P[:, 0]))
        P, N = pick(o['cards'], body); lay(P, N, L(P), 0.014, (0, 1, 2), 0.001, 0.6, 0.6)
        P, N = pick(o['cards'] // 2, body * (0.3 + ss(0.24, 0.2, y))); lay(P, N, L(P) * 1.1, 0.013, (3, 4), 0.003, 0.7, 0.64, layer=1)
        P, N = pick(30, body * ss(0.23, 0.2, y)); lay(P, N, L(P) * 1.25, 0.012, (7,), 0.005, 0.8, 0.66, layer=2)
        # sparse hairs across the cheek line
        P, N = pick(70, ((C0 > 0.3) & (C0 < 0.9)) * (y > 0.215) * (x > 0.036) * (z > 0.05) * 1.0); lay(P, N, np.full(70, 0.016), 0.012, (6, 7), 0.0006, 0.0, 0.58, layer=1)
        # moustache, kept off the lips
        P, N = pick(60, (self.tache(self.P) > 0.0) * (y > 0.24) * 1.0)
        tm = np.linspace(0, 1, 4)
        for p, nn in zip(P, N):
            sg = np.sign(p[0]) or 1; u = abs(p[0]) / 0.034
            l = (0.007 + 0.008 * u ** 1.5) * rng.uniform(0.8, 1.2)
            d = norm([sg * (0.6 + 0.8 * u), -1.0, 0.1 - 0.5 * u])
            q = p + nn * 0.0012 + d * (tm * l)[:, None] + nn * (0.0012 * np.sin(tm * 2.5))[:, None]
            hm.add(q, 0.006 * rng.uniform(0.8, 1.2) * (1 - 0.3 * tm), np.tile(norm(nn + [0, 0.2, 0.2]), (4, 1)), int(rng.choice((3, 4, 5))), rng.random(),
                   o['tint'] * rng.random(), 0.9, 2, 0.0, 0.62, 0)


def shaggy_beard(name, seed=5, cheek=0.0, vol=0.007, drop=0.012, neck=0.022, cards=130, tint=0.5, **o):
    """An unkempt full beard that thins gradually into the cheeks."""
    def line(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        th = np.arctan2(x, z - 0.02)
        top = np.interp(th, [0, 0.2, 0.3, 0.45, 0.7, 0.95, 1.15, 1.28, 1.4], [0.238, 0.238, 0.238, 0.238, 0.245, 0.257, 0.272, 0.292, 0.298]) + cheek
        bot = np.interp(th, [0, 0.4, 0.8, 1.2, 1.4], [0.165, 0.168, 0.176, 0.2, 0.218]) + (0.022 - neck)
        f = np.minimum(np.minimum(top - y, y - bot), (1.40 - th) * 0.07)
        return np.minimum(f, np.maximum((x - 0.02) * 2.5, (0.226 - y + 0.006 * ss(0.012, 0.0, x)) * 3))

    tache = lambda P: np.minimum(tache_line(P, 0.036, 0.2525, 0.016), P[..., 2] - 0.10)
    chin = lambda P: ss(0.225, 0.185, P[..., 1]) * ss(0.06, 0.02, np.abs(P[..., 0]))

    def thick(P, e):
        x, y = np.abs(P[:, 0]), P[:, 1]
        v = vol * (0.35 + 0.65 * ss(0.27, 0.21, y)) * ss(-0.002, 0.025, e) * (1 - 0.5 * ss(0.03, 0.015, x) * ss(0.21, 0.222, y))
        return v + 0.0018 * ss(0.236, 0.244, y) * ss(0.03, 0.015, x)

    def push(P, e):
        c = chin(P); return np.stack([-P[:, 0] * 0.08 * c, -drop * 0.45 * c, drop * 0.25 * c], 1)

    def flow(P):
        x, y, z = P.T; ax = np.abs(x); sg = np.sign(x)
        up = ss(0.230, 0.238, y) * ss(0.04, 0.03, ax)
        fx = sg * lerp(0.12 * ss(0.0, 0.03, ax) - 0.15 * ss(0.21, 0.18, y), 0.4 + 0.8 * ss(0.0, 0.022, ax), up)
        return np.stack([fx, -np.ones_like(x), 0.25 * ss(0.08, 0.05, z)], 1)

    length = lambda P: 0.012 + 0.014 * ss(0.26, 0.20, P[:, 1])
    density = lambda P: 0.85 + 0.3 * fbm3(P, 150, 2, seed)
    kw = dict(tex=768, strands=30000, clumps=700, clump=0.4, width=0.5, var=0.08, clump_var=0.06, jitter=0.12, wave=0.2, fill=0.95, most=0.97, cards=cards,
              tris=1400, win=WIDE, push=push, density=density, shade=0.52, grey=0.02, lipgap=0.001, drop=drop, tint=tint)
    kw.update(o)
    return SoftBeard(line, tache, thick, flow, length, seed, **kw).build(name)
