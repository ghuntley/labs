"""Groomed short hair: a sculpted volume over the scalp, thousands of strands baked into one
seamless texture, and a light layer of cards that break up the silhouette."""
import functools
import numpy as np, cv2
from numba import njit
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import headmodel as gnm, lids

C0 = np.array([0.0, 0.292, 0.026])
POLE = norm([0.0, 1.0, -0.22])
FWD = norm(np.array([0, 0, 1.0]) - POLE * POLE[2])
SIDE = np.cross(POLE, FWD)
AMAX = 2.45          # polar extent of the dome
NA, NB = 160, 256


def to_sph(P):
    d = np.asarray(P) - C0; r = np.linalg.norm(d, axis=-1); d = d / r[..., None]
    a = np.arccos(np.clip(d @ POLE, -1, 1)); b = np.arctan2(d @ SIDE, d @ FWD)
    return a, b, r


def from_sph(a, b):
    a = np.asarray(a)[..., None]; b = np.asarray(b)[..., None]
    return np.cos(a) * POLE + np.sin(a) * (np.cos(b) * FWD + np.sin(b) * SIDE)


def grid_lookup(G, a, b):
    """Bilinear lookup in a (NA, NB) polar grid with wrap in b."""
    fa = np.clip(np.asarray(a) / AMAX * (NA - 1), 0, NA - 1.001)
    fb = (np.asarray(b) / (2 * np.pi) % 1.0) * NB
    ia = fa.astype(int); ib = fb.astype(int) % NB; jb = (ib + 1) % NB
    ta = fa - ia; tb = fb - np.floor(fb)
    if G.ndim == 3: ta = ta[..., None]; tb = tb[..., None]
    return (G[ia, ib] * (1 - tb) + G[ia, jb] * tb) * (1 - ta) + (G[ia + 1, ib] * (1 - tb) + G[ia + 1, jb] * tb) * ta


def grid_blur(G, s):
    """Blur a polar grid, wrapping in azimuth and widening the kernel toward the pole."""
    out = ndimage.gaussian_filter(G, (s, s) + ((0,) if G.ndim == 3 else ()), mode=('nearest', 'wrap') + (('nearest',) if G.ndim == 3 else ()))
    a = np.linspace(0, AMAX, NA)
    for i in range(NA):
        k = s / max(np.sin(a[i]), 0.05)
        if k > s * 1.3:
            out[i] = ndimage.gaussian_filter1d(out[i], min(k, NB / 4), axis=0, mode='wrap')
    return out


@functools.lru_cache(None)
def dome():
    def make():
        H = gnm.head(); V = H.V.copy(); A = lids.adj()
        ext = H.g('skin_exterior')
        ears = smooth(H.g('ears').astype(float), A, 6)
        # flatten the ears away
        m = np.clip(ears * 3, 0, 1)
        V = smooth(V, A, 150, 0.8, m)
        T = H.T[H.faces(ext)]
        rng = np.random.default_rng(0)
        tri = V[T]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        idx = rng.choice(len(T), 1500000, p=area / area.sum())
        u = rng.random((len(idx), 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
        P = tri[idx, 0] + (tri[idx, 1] - tri[idx, 0]) * u[:, :1] + (tri[idx, 2] - tri[idx, 0]) * u[:, 1:]
        a, b, r = to_sph(P)
        k = a < AMAX + 0.02
        ia = np.clip(np.round(a[k] / AMAX * (NA - 1)).astype(int), 0, NA - 1); ib = np.round((b[k] / (2 * np.pi) % 1) * NB).astype(int) % NB
        R = np.zeros((NA, NB)); np.maximum.at(R, (ia, ib), r[k])
        miss = R == 0
        if miss.any():
            big = np.concatenate([R, R, R], 1); _, (iy, ix) = ndimage.distance_transform_edt(big == 0, return_indices=True)
            R = big[iy, ix][:, NB:2 * NB]
        R[0] = R[1:3].mean()
        Rs = grid_blur(R, 1.2)
        return np.maximum(Rs, grid_blur(R, 0.6) - 0.0005)
    return cached('dome1', make)


def grid_pts(R):
    a = np.linspace(0, AMAX, NA)[:, None] + np.zeros((1, NB)); b = np.arange(NB)[None] / NB * 2 * np.pi + np.zeros((NA, 1))
    return C0 + from_sph(a, b) * R[..., None]


def grid_normals(P):
    da = np.gradient(P, axis=0); db = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    n = norm(np.cross(da, db))
    s = np.sign(((n - 0) * (P - C0)).sum(-1).mean())
    n = n * s; n[0] = POLE
    return norm(grid_blur(n, 1.5))


class Grown:
    """What a groom yields: a shell and the centre lines of cards."""
    def __init__(self): self.cards = []; self.shells = []
    def add(self, path, width, nrm, tile, rnd=0.0, tint=0.0, fade=0.0, cols=2, bend=0.0, along0=0.0, layer=0):
        self.cards.append(dict(p=np.asarray(path, float), w=np.broadcast_to(np.asarray(width, float), (len(path),)).copy(), n=np.asarray(nrm, float), tile=tile, r=rnd, a0=along0, layer=layer))
    def shell(self, V, T, UV, tan, nrm, along=0.1):
        self.shells.append(dict(V=V, T=T, uv=UV, F=tan, N=nrm, along=np.broadcast_to(along, (len(V),)).copy()))


# ------------------------------------------------------------------ texture layout: a square dome over a strip of cards a quarter as tall
TEX = 1024
AMAP = 2.25


class Proj:
    """Azimuthal equidistant projection fitted to the part of the dome a style uses."""
    def __init__(self, a, b, n):
        x, y = a * np.sin(b), -a * np.cos(b)
        self.cx, self.cy = (x.min() + x.max()) / 2, (y.min() + y.max()) / 2
        self.s = (n - 16) / max(np.ptp(x), np.ptp(y)); self.n = n
    def px(self, a, b, k=1):
        return ((a * np.sin(b) - self.cx) * self.s + self.n / 2) * k, ((-a * np.cos(b) - self.cy) * self.s + self.n / 2) * k
    def sph(self, x, y, k=1):
        X = (x / k - self.n / 2) / self.s + self.cx; Y = (y / k - self.n / 2) / self.s + self.cy
        return np.hypot(X, Y), np.arctan2(X, -Y)


@njit(cache=True)
def _splat(paths, lens, val, rnd, dep, wid, alpha, img, acc):
    """Painter's splat of polylines into img (n,n,3) and coverage acc."""
    n = img.shape[0]
    for s in range(paths.shape[0]):
        L = lens[s]
        if L < 2: continue
        w = wid[s]
        for i in range(L - 1):
            x0, y0 = paths[s, i, 0], paths[s, i, 1]; x1, y1 = paths[s, i + 1, 0], paths[s, i + 1, 1]
            seg = np.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2)
            if seg > 60: continue
            steps = int(seg / 0.7) + 1
            for k in range(steps):
                f = k / steps; x = x0 + (x1 - x0) * f; y = y0 + (y1 - y0) * f
                t = (i + f) / (L - 1)
                ww = w * (1.0 - 0.55 * t * t)
                v = val[s, 0] + (val[s, 1] - val[s, 0]) * t
                al = alpha[s] * (1.0 - 0.6 * t * t * t)
                R = int(ww + 1.0)
                cx = int(x); cy = int(y)
                for yy in range(max(cy - R, 0), min(cy + R + 1, n)):
                    for xx in range(max(cx - R, 0), min(cx + R + 1, n)):
                        d = np.sqrt((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2)
                        c = ww + 0.5 - d
                        if c <= 0: continue
                        if c > 1: c = 1.0
                        c = c * al * 0.75
                        prev = acc[yy, xx]
                        m = c if prev > 0.05 else 1.0
                        img[yy, xx, 0] += (v - img[yy, xx, 0]) * m
                        img[yy, xx, 1] += (dep[s] * (1.0 - 0.25 * t) - img[yy, xx, 1]) * m
                        img[yy, xx, 2] += (rnd[s] - img[yy, xx, 2]) * m
                        acc[yy, xx] = prev + (1 - prev) * c


def sdf(P, F):
    """Signed distance in metres over the dome from any inside-positive field."""
    p = P.reshape(-1, 3); f = F.ravel(); ins = f > 0
    if ins.all() or not ins.any(): return F
    d1 = cKDTree(p[~ins]).query(p[ins])[0]; d0 = cKDTree(p[ins]).query(p[~ins])[0]
    out = np.zeros(len(p)); out[ins] = d1; out[~ins] = -d0
    # keep sub-cell precision at the boundary
    near = np.abs(out) < 0.004
    out[near] = np.clip(f[near], -0.004, 0.004)
    return grid_blur(out.reshape(NA, NB), 0.8)


class Groom:
    """One hairstyle.
    line: function P -> signed distance inside the rooted scalp (metres)
    thick: function (P, N, e) -> volume thickness
    flow: function (P, N) -> comb direction
    length: function (P, e) -> strand length
    """
    def __init__(self, line, thick, flow, length, seed=1, **o):
        self.o = dict(strands=26000, clumps=420, clump=0.55, clump_var=0.08, var=0.08, relief=0.3, wave=0.0, wave_f=60.0,
                      jitter=0.06, over=0.012, fade=0.006, base=0.44, tip=0.56, cards=260, card_w=0.016, card_lift=0.0015,
                      card_len=1.0, fly=0.0, fly_n=0, curl=0.0, width=0.65, taper=0.02, amax=AMAP, smooth=3.0, reach=None,
                      edge_cards=40, edge_w=0.012, edge_len=0.02, solid=0.012, contrast=1.0, stop=None, lift=None, card_mask=None,
                      root_fade=0.004, tex=TEX, extra=None, fuzz=0.0, shape=None, card_tile=(0, 1), fringe_cards=0, fringe=None)
        self.o.update(o); o = self.o
        self.rng = np.random.default_rng(seed); self.seed = seed
        self.R = dome(); self.P0 = grid_pts(self.R); self.N0 = grid_normals(self.P0)
        flat = lambda f, *a: np.asarray(f(*[x.reshape(-1, *x.shape[2:]) if x.ndim == 3 else x.ravel() for x in a]))
        self.line = line
        self.E = flat(line, self.P0).reshape(NA, NB)
        if o.get('sdf', True): self.E = sdf(self.P0, self.E)
        th = flat(thick, self.P0, self.N0, self.E).reshape(NA, NB)
        self.TH = np.maximum(grid_blur(th, o['smooth']), 0)
        F = flat(flow, self.P0, self.N0).reshape(NA, NB, 3)
        F = F - self.N0 * (F * self.N0).sum(-1, keepdims=True)
        self.F = norm(grid_blur(F, 2.0) + 1e-9)
        FS = flat(o['shade_flow'], self.P0, self.N0).reshape(NA, NB, 3) if o.get('shade_flow') else self.F
        self.FS = norm(grid_blur(FS, 8.0) + 1e-9)  # shading follows the broad flow
        self.L = np.broadcast_to(flat(length, self.P0, self.E) if callable(length) else np.full(NA * NB, length), (NA * NB,)).reshape(NA, NB).astype(float)
        self.STOP = flat(o['stop'], self.P0).reshape(NA, NB) if o['stop'] else self.E + (flat(o['over'], self.P0).reshape(NA, NB) if callable(o['over']) else o['over']) + o.get('ragged', 0.008) * 0.5
        self.amax = o['amax']
        ga, gb = np.meshgrid(np.linspace(0, AMAX, NA), np.arange(NB) / NB * 2 * np.pi, indexing='ij')
        use = (self.STOP > -0.012) & (ga < self.amax)
        self.amax = min(self.amax, ga[use].max() + 0.05)
        self.proj = Proj(ga[use], gb[use], o['tex'])
        # low-frequency irregularity of the hairline
        self.E = self.E + (fbm3(self.P0.reshape(-1, 3), 90, 3, seed).reshape(NA, NB) - 0.5) * o.get('wobble', 0.008)
        self.RV = self.R + 0.0022 + self.TH
        self.PV = grid_pts(self.RV); self.NV = norm(grid_blur(grid_normals(self.PV), 6.0) + from_sph(*np.meshgrid(np.linspace(0, AMAX, NA), np.arange(NB) / NB * 2 * np.pi, indexing='ij')) * 0.5)

    def at(self, G, P):
        a, b, _ = to_sph(P); return grid_lookup(G, a, b)

    def surf(self, P, h=0.0, R=None):
        a, b, _ = to_sph(P); d = from_sph(a, b)
        return C0 + d * (grid_lookup(self.RV if R is None else R, a, b) + h)[..., None]

    def roots(self, n, lo=0.0, hi=1.0, weight=None, fade=None):
        fade = self.o['fade'] if fade is None else fade
        out = []; got = 0
        for _ in range(40):
            m = max(n * 3, 2000)
            a = np.arccos(1 - self.rng.random(m) * (1 - np.cos(self.amax))); b = self.rng.random(m) * 2 * np.pi
            e = grid_lookup(self.E, a, b)
            w = ss(lo - fade * 0.5, lo + fade, e) * (e < hi)
            P = C0 + from_sph(a, b) * grid_lookup(self.R, a, b)[:, None]
            if weight is not None: w = w * np.clip(weight(P, e), 0, 1)
            k = self.rng.random(m) < w
            out.append(P[k]); got += k.sum()
            if got >= n: break
        return np.concatenate(out)[:n]

    def trace(self, P, L, steps=14, jitter=None, wave=None, phase=None, bias=None, stop=True, free=0.0):
        o = self.o; n = len(P); L = np.broadcast_to(np.asarray(L, float), (n,))
        jit = o['jitter'] if jitter is None else jitter; wave = o['wave'] if wave is None else wave
        ph = self.rng.random(n) * 6.283 if phase is None else phase
        off = self.rng.normal(0, jit, n)
        out = np.zeros((n, steps + 1, 3)); p = self.surf(P, 0, self.R); out[:, 0] = p
        alive = np.ones(n, bool); lens = np.full(n, steps + 1)
        sj = self.rng.uniform(0, 1, n) ** 1.5 * o.get('ragged', 0.008) if bias is None or len(bias) != n else np.clip(0.5 + bias[:, 1] * 6, 0, 1) * o.get('ragged', 0.008) * self.rng.uniform(0.6, 1.2, n)
        d = norm(self.at(self.F, p))
        ds = L / steps
        for i in range(steps):
            a, b, _ = to_sph(p); N = norm(grid_lookup(self.N0, a, b)); f = grid_lookup(self.F, a, b)
            if bias is not None: f = f + bias
            side = norm(np.cross(N, f))
            ang = off + (wave * np.sin(ph + (i * ds) * o['wave_f']) if wave else 0)
            ang = np.broadcast_to(ang, (n,))
            g = norm(f * np.cos(ang)[:, None] + side * np.sin(ang)[:, None])
            d = norm(d * 0.35 + g * 0.65)
            q = self.surf(p + d * ds[:, None], 0, self.R)
            if stop:
                dead = alive & (self.at(self.STOP, q) < sj) & (i > 1)
                lens[dead] = i + 1; alive &= ~dead
            p = np.where(alive[:, None], q, p); out[:, i + 1] = p
        return out, lens

    # -------------------------------------------------------------- bake
    def bake(self):
        o = self.o; rng = self.rng; n = o['tex']
        S = 2; M = n * S
        nc = o['clumps']
        G0 = self.roots(nc, fade=0.002)
        GL = self.at(self.L, G0) * rng.uniform(0.8, 1.2, nc)
        gph = rng.random(nc) * 6.283
        gbias = rng.normal(0, o['jitter'] * 1.5, (nc, 3))
        steps = 16
        GP, glen = self.trace(G0, GL, steps, 0.0, phase=gph, bias=gbias)
        gval = rng.normal(0, o['clump_var'], nc); gdep = rng.random(nc); grnd = rng.random(nc)
        ns = int(o['strands'] * (n / 1024) ** 1.5)
        P = self.roots(ns)
        # extra fine strands feather the hairline
        ne = int(ns * 0.5)
        Pe = self.roots(ne, lo=-o['fade'] * 0.6, hi=0.02, fade=o['fade'] * 1.6)
        P = np.concatenate([P, Pe]); edge = np.r_[np.zeros(ns, bool), np.ones(len(Pe), bool)]; ns = len(P)
        e0 = self.at(self.E, P)
        _, gi = cKDTree(G0).query(P)
        L = self.at(self.L, P) * rng.uniform(0.75, 1.2, ns)
        L = lerp(L, GL[gi] * rng.uniform(0.85, 1.1, ns), 0.6)
        L = np.where(edge, np.minimum(L, 0.014) * rng.uniform(0.4, 1.1, ns), L)
        # short, tapered hair at the nape and sideburns
        L = L * lerp(1.0, 0.35 + 0.65 * ss(0.0, 0.04, e0), ss(0.32, 0.27, P[:, 1]) * o.get('taper_low', 1.0))
        SP, slen = self.trace(P, L, steps, o['jitter'] * 0.6, phase=gph[gi] + rng.normal(0, 0.3, ns), bias=gbias[gi])
        if o['clump'] > 0:
            t = (np.linspace(0, 1, steps + 1) ** 1.3)[None, :, None]
            c = o['clump'] * rng.uniform(0.6, 1.2, (ns, 1, 1)) * (ss(0.0, 0.025, e0) * ~edge)[:, None, None]
            tgt = GP[gi] + (SP - SP[:, :1] - (GP[gi] - GP[gi][:, :1])) * 0.3 + (SP[:, :1] - GP[gi][:, :1]) * 0.25
            SP = lerp(SP, tgt, np.clip(c * t, 0, 0.95))
        if o['curl'] > 0:
            t = np.linspace(0, 1, steps + 1)[None, :] * L[:, None] * o['curl'] * 6.283
            ph = gph[gi][:, None] + rng.normal(0, 0.8, (ns, 1))
            amp = o.get('curl_a', 0.003)
            SP = SP + amp * np.stack([np.cos(t + ph), np.sin(t * 1.1 + ph), np.sin(t + ph)], -1)
        dep = np.clip(gdep[gi] * 0.7 + rng.random(ns) * 0.3, 0, 1)
        dep[edge] *= 0.4
        order = np.argsort(dep)
        a, b, _ = to_sph(SP.reshape(-1, 3)); x, y = self.proj.px(a, b, S)
        paths = np.stack([x, y], 1).reshape(ns, steps + 1, 2)
        v = (gval[gi] + rng.normal(0, o['var'], ns)) * o['contrast']
        shade = 0.82 + 0.28 * dep
        val = np.stack([(o['base'] + v) * shade, (o['tip'] + v) * shade], 1)
        rnd = np.clip(grnd[gi] * 0.6 + rng.random(ns) * 0.4, 0, 1)
        wid = np.full(ns, o['width'] * S) * rng.uniform(0.7, 1.3, ns) * np.where(edge, 0.7, 1.0)
        alpha = np.where(edge, 0.35, 0.8) * (0.4 + 0.6 * ss(-o['fade'], o['fade'], e0))
        # tapered nape and sideburns
        low = ss(0.31, 0.26, P[:, 1]) * o.get('taper_low', 1.0)
        alpha = alpha * (1 - 0.7 * low * (1 - ss(0.0, 0.03, e0)))
        img = np.zeros((M, M, 3)); img[..., 0] = o['base'] * 0.85; img[..., 1] = 0.3; img[..., 2] = 0.5; acc = np.zeros((M, M))
        _splat(paths[order], slen[order].astype(np.int64), val[order], rnd[order], dep[order], wid[order], alpha[order], img, acc)
        yy, xx = np.mgrid[0:M, 0:M] + 0.5
        A, B = self.proj.sph(xx, yy, S)
        E = grid_lookup(self.E, A, B)
        PP = C0 + from_sph(A, B) * grid_lookup(self.R, A, B)[..., None]
        k = n / 1024
        # Density builds up gradually from the hairline, more slowly at the sideburns and nape.
        lowE = ss(0.335, 0.29, PP[..., 1]) * o.get('taper_low', 1.0)
        lo_, hi_ = -o['fade'] * 0.7, o['solid'] * (1 + 0.7 * lowE)
        if o.get('wisp', 0) > 0:
            reach = np.maximum(grid_lookup(self.STOP, A, B) - E, 0.004)
            fr = ss(0.007, 0.016, reach) * ss(0.31, 0.34, PP[..., 1])
            # hair that falls over the line stays dense right up to it, also where the fringe runs out at the temples
            dense = ss(0.33, 0.35, PP[..., 1]) * ss(0.02, 0.06, PP[..., 2])
            lo_, hi_ = lo_ - 0.006 * fr, hi_ * (1 - 0.6 * np.maximum(fr, dense))
        strands = np.clip(acc * 1.15, 0, 1)
        # the strand pattern shifts the ramp a little, so the edge is made of fine hairs
        fine = ndimage.gaussian_filter(strands, 0.7 * S * k)
        fine = fine - ndimage.gaussian_filter(fine, 5 * S * k)
        # held to a few millimetres: pushed further, the edge turns into a row of teeth
        fine = np.tanh(fine * 3.0) * o.get('feather', 0.0035)
        ramp_ = np.clip((E + fine * (1 - 0.5 * lowE) - lo_) / (hi_ - lo_), 0, 1)
        ramp_ = ramp_ * ramp_ * (3 - 2 * ramp_)
        cov = ramp_ * (1 - (1 - ramp_) * 0.35 * (1 - strands))
        solid = ss(0.85, 1.0, ramp_)
        # strands that hang past the hairline (fringes) thin out toward their tips
        if o.get('wisp', 0) > 0:
            out_ = np.clip(-E / reach, 0, 1)
            blur = ndimage.gaussian_filter(strands, 3 * S * k)
            # The fringe stays dense for most of its length and breaks into locks of uneven length near the tips.
            # A long translucent falloff would read as a grey band across the forehead.
            lock = ndimage.gaussian_filter(strands, 5 * S * k)
            lock = np.tanh((lock - ndimage.gaussian_filter(lock, 20 * S * k)) * 4)
            q = np.clip(out_ - 0.07 * lock - fine / 0.0035 * 0.08, 0, 1.2)
            body_ = (1 - ss(0.3, 0.85, q)) * np.clip(0.55 + blur, 0, 1)
            hang_ = np.maximum(body_, strands * (1 - ss(0.5, 1.0, q)) * 0.75) * o['wisp'] * fr
            cov = np.maximum(cov, np.clip(hang_, 0, 1))
        soft = ndimage.gaussian_filter(cov, 1.2 * S * k)
        cov = lerp(cov, soft, 0.5 * (1 - solid))
        if o.get('broken'):  # clipped hair: the scalp shows between tufts, and the edge is a scatter of single hairs
            bk = o['broken']
            tuft = ndimage.gaussian_filter(img[..., 1], 1.5 * S * k)
            tuft = np.tanh((tuft - ndimage.gaussian_filter(tuft, 14 * S * k)) * 5)
            gaps = np.clip(1 - ndimage.gaussian_filter(acc, 0.8 * S * k), 0, 1)
            cov = cov * np.clip(1 - bk * (0.25 * (0.5 - 0.5 * tuft) + 0.6 * gaps), 0, 1)
            edge_z = ss(hi_ * 1.3, 0.0, E)
            scatter = np.clip(ndimage.gaussian_filter(acc, 0.5 * S * k) * 1.4, 0, 1) * ss(lo_ - 0.004, hi_ * 0.5, E)
            cov = lerp(cov, np.maximum(cov * 0.55, scatter * 0.8), edge_z * bk)
            img[..., 0] = img[..., 0] * (1 + 0.3 * bk * tuft)
        if o.get('density'): cov = cov * o['density'](C0.reshape(1, 1, 3) + from_sph(A, B) * grid_lookup(self.R, A, B)[..., None], E)
        d = img[..., 1]
        rel = ndimage.gaussian_filter(d, 4 * S * k) - ndimage.gaussian_filter(d, 18 * S * k)
        img[..., 0] = img[..., 0] * (1 + o['relief'] * 2.2 * rel) * (0.85 + 0.15 * ss(0, 0.02, E))
        if o.get('paint'): img[..., 0] = img[..., 0] * o['paint'](C0 + from_sph(A, B) * grid_lookup(self.R, A, B)[..., None])
        cov = cov * ss(self.amax, self.amax - 0.05, A)
        out = np.stack([img[..., 0], cov], -1)
        out = cv2.resize(out.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
        self.cov = out[..., 1]
        known = out[..., 1] > 0.15
        if known.any() and not known.all():
            small = cv2.resize(known.astype(np.uint8), (n // 4, n // 4), interpolation=cv2.INTER_NEAREST) > 0
            _, (iy, ix) = ndimage.distance_transform_edt(~small, return_indices=True)
            fill = cv2.resize(out[..., 0].astype(np.float32), (n // 4, n // 4), interpolation=cv2.INTER_AREA)[iy, ix]
            fill = cv2.resize(cv2.GaussianBlur(fill, (0, 0), 2), (n, n))
            out[..., 0] = np.where(known, out[..., 0], fill)
        self.tex = np.clip(out, 0, 1)
        return self.tex

    # -------------------------------------------------------------- shell
    def uv(self, x, y):
        n = self.o['tex']; H = n + n // 4
        return np.stack([x / n, 1 - y / H], -1)

    def shell(self, na=26, nb=56):
        o = self.o; n = o['tex']
        # extent per azimuth: last covered texel
        bs = np.arange(nb) / nb * 2 * np.pi
        probe = np.linspace(0.3, self.amax, 120)
        ext = np.zeros(nb)
        for i, b in enumerate(bs):
            best = 0.5
            for db in np.linspace(-1, 1, 5) * np.pi / nb:
                x, y = self.proj.px(probe, b + db)
                c = self.cov[np.clip(y.astype(int), 0, n - 1), np.clip(x.astype(int), 0, n - 1)]
                hit = np.where(c > 0.08)[0]
                if len(hit): best = max(best, probe[hit[-1]])
            ext[i] = best + 0.06
        ext = np.minimum(ndimage.gaussian_filter1d(ndimage.maximum_filter1d(ext, 5, mode='wrap'), 1.5, mode='wrap'), self.amax)
        t = np.linspace(0, 1, na + 1)[1:] ** 0.95
        A = t[:, None] * ext[None]; B = np.broadcast_to(bs, A.shape)
        A = np.concatenate([[0], A.ravel()]); B = np.concatenate([[0], B.ravel()])
        d = from_sph(A, B); r = grid_lookup(self.RV, A, B)
        # sink the rim into the skin
        rim = np.concatenate([[0], np.repeat(t, nb)])
        r = r - 0.002 * ss(0.95, 1.0, rim)
        V = C0 + d * r[:, None]
        if o['shape']: V = o['shape'](V, self)
        N = norm(grid_lookup(self.NV, A, B)); F = norm(grid_lookup(self.FS, A, B))
        x, y = self.proj.px(A, B)
        T = [[0, 1 + j, 1 + (j + 1) % nb] for j in range(nb)]
        for i in range(na - 1):
            for j in range(nb):
                a0 = 1 + i * nb + j; a1 = 1 + i * nb + (j + 1) % nb
                T += [[a0, a0 + nb, a1 + nb], [a0, a1 + nb, a1]]
        T = np.array(T)
        if (fnormals(V, T) * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
        return V, N, F, self.uv(x, y), T

    # -------------------------------------------------------------- cards
    def tile_uv(self, k):
        w = 1 / 8
        return (k * w + 0.004, 0.004, (k + 1) * w - 0.004, 0.2 - 0.004)

    def add_card(self, hm, path, w, tile, taper=0.5, twist=0.0, nrm=None, layer=0, fade=0.7, a0=0.6, tint=0.0):
        k = len(path); t = np.linspace(0, 1, k)
        if np.linalg.norm(path[-1] - path[0]) < 0.004: return
        N = norm(self.at(self.NV, path) if nrm is None else nrm)
        if twist:
            d = norm(np.gradient(path, axis=0)); N = norm(N + np.cross(d, N) * twist)
        ww = w * (0.75 + 0.25 * ss(0, 0.3, t)) * (1 - taper * t ** 1.5)
        hm.add(path, ww, N, tile, self.rng.random(), tint, fade, 2, 0.0, a0, layer)

    def loose(self, hm, x, reach, sweep, n=3, w=0.014, tiles=(1, 2)):
        """A few fine strands that leave the front of the hair at x and fall `reach` metres onto the forehead."""
        rng = self.rng; K = 9; t = np.linspace(0, 1, K)
        P = self.roots(n, lo=0.016, hi=0.024, weight=lambda P, e: ss(0.05, 0.08, P[:, 2]) * np.exp(-((P[:, 0] - x) / 0.004) ** 2))
        for p, e in zip(P, self.at(self.E, P)):
            s = sweep + rng.normal(0, 0.1)
            d0 = norm(np.array([s * 0.5, 0.1, 1.0])); d1 = norm(np.array([s, -1.0, 0.1]))
            L = (e + reach * rng.uniform(0.7, 1.2)) / 0.85
            q = [self.surf(p[None], 0, self.R)[0]]
            for i in range(K - 1):
                N = norm(self.at(self.N0, q[-1][None]))[0]; d = norm(lerp(d0, d1, ss(0, 0.6, t[i]))); d = norm(d - N * (d @ N))
                q.append(self.surf((q[-1] + d * L / (K - 1))[None], 0, self.R)[0])
            q = np.array(q)
            # rise out of the volume, arch over the hairline and come to rest just off the skin
            h = self.at(self.TH, q) * (0.6 + 0.4 * ss(0, 0.4, t)) + 0.002 + 0.005 * np.sin(np.pi * t) + 0.002 * t
            self.add_card(hm, self.surf(q, h, self.R), w * rng.uniform(0.8, 1.2), int(rng.choice(tiles)), taper=0.6, twist=rng.normal(0, 0.15), fade=0.8, a0=0.6)

    def cards(self, hm):
        o = self.o; rng = self.rng
        def lay(path, lift, prof):
            k = len(path); t = np.linspace(0, 1, k)
            th = self.at(self.TH, path)
            h = lift * prof(t) - np.minimum(th, 0.006) * (1 - ss(0, 0.3, t)) * 0.6 + 0.0004
            q = self.surf(path, h)
            return o['shape'](q, self) if o['shape'] else q
        if o['cards']:
            # cards stay inside the dense hair; the baked shell alone draws the hairline
            keep = o.get('card_in', o['solid'] * 0.9)
            P = self.roots(o['cards'], lo=keep, weight=o['card_mask'])
            L = self.at(self.L, P) * o['card_len'] * rng.uniform(0.8, 1.25, len(P))
            SP, ln = self.trace(P, L, 6, o['jitter'] * 1.5)
            for i in range(len(P)):
                out_ = np.where(self.at(self.E, SP[i, :ln[i]]) < keep * 0.7)[0]
                if len(out_): ln[i] = out_[0]
                if ln[i] < 4: continue
                lift = o['card_lift'] * rng.uniform(0.5, 1.6) * (o['lift'](P[i:i + 1])[0] if o['lift'] else 1)
                q = lay(SP[i, :ln[i]], lift, lambda t: np.sin(np.pi * np.minimum(t * 0.8 + 0.1, 1)) * 0.8 + 0.2)
                self.add_card(hm, q, o['card_w'] * rng.uniform(0.7, 1.3), int(rng.choice(o['card_tile'])), twist=rng.normal(0, 0.08), a0=0.66, fade=0.9)
        if o['edge_cards']:
            P = self.roots(o['edge_cards'], lo=-0.004, hi=0.008, fade=0.003, weight=o.get('edge_mask') or (lambda P, e: (P[:, 1] > 0.33) * 1.0))
            L = np.minimum(self.at(self.L, P), o['edge_len']) * rng.uniform(0.7, 1.3, len(P))
            SP, ln = self.trace(P, L, 3, 0.12, stop=False)
            for i in range(len(P)):
                t = np.linspace(0, 1, 4)
                q = self.surf(SP[i], 0.0006 + self.at(self.TH, SP[i]) * (0.3 + 0.5 * t))
                self.add_card(hm, q, o['edge_w'] * rng.uniform(0.7, 1.3), int(rng.choice((2, 3))), layer=1, fade=0.8, a0=0.45)
        if o['fly_n']:
            P = self.roots(o['fly_n'], lo=0.01, weight=o['card_mask'])
            L = self.at(self.L, P) * rng.uniform(0.8, 1.3, len(P))
            SP, ln = self.trace(P, L, 5, 0.25)
            for i in range(len(P)):
                if ln[i] < 4: continue
                if (self.at(self.E, SP[i, :ln[i]]) < 0.012).any(): continue
                q = lay(SP[i, :ln[i]], o['fly'] * rng.uniform(0.5, 1.5), lambda t: t ** 0.8)
                self.add_card(hm, q, o['card_w'] * 0.8, 4, taper=0.3, twist=rng.normal(0, 0.4), layer=2)
        if o['extra']: o['extra'](self, hm)

    def guides(self, n=900, K=6):
        """Guide strands for hair drawn strand by strand: paths [n,K,3], outward normals, and how dense the hair is at each root."""
        o = self.o; rng = self.rng
        P = self.roots(n, lo=o.get('guide_lo', 0.002), fade=0.01, weight=(lambda P, e: self.at(self.DENS, P)) if o.get('density') else None)
        n = len(P); e = self.at(self.E, P)
        L = self.at(self.L, P) * rng.uniform(0.8, 1.2, n) * o.get('guide_len', 1.0)
        L = L * lerp(1.0, 0.2 + 0.8 * ss(0.0, 0.05, e), ss(0.33, 0.28, P[:, 1]))
        if not o.get('stand'): L = np.minimum(L, np.where(P[:, 1] < 0.32, np.maximum(e, 0.002) * 0.8, 1.0))
        SP, ln = self.trace(P, L, 12, o['jitter'], phase=rng.random(n) * 6.283, bias=rng.normal(0, o['jitter'], (n, 3)))
        out = np.zeros((n, K, 3)); t = np.linspace(0, 1, K)
        stand = o.get('stand', 0.0)
        for i in range(n):
            q = SP[i, :max(ln[i], 2)]; s_ = np.linspace(0, 1, len(q))
            q = np.stack([np.interp(t, s_, q[:, k]) for k in range(3)], 1)
            th = self.at(self.TH, q) + 0.0022
            lift = rng.uniform(0.85, 1.08)
            h = th * (0.35 + 0.65 * ss(0, 0.45, t)) * lift * (1 - 0.15 * ss(0.7, 1, t))
            out[i] = self.surf(q, h, self.R)
            if stand:  # clipped hair stands off the scalp
                N0 = norm(self.at(self.N0, q[:1])); root = self.surf(q[:1], 0.0003, self.R)
                st_ = stand * rng.uniform(0.5, 1.4) * (0.5 + 0.5 * ss(0.0, 0.02, e[i]))
                out[i] = root + (q - q[:1]) * (1 - 0.5 * st_) * (0.6 + 0.6 * t)[:, None] + N0 * (L[i] * st_ * t ** 0.8)[:, None]
        N = norm(self.at(self.NV, out.reshape(-1, 3))).reshape(out.shape)
        dens = ss(-0.004, o.get('guide_ramp', 0.02), e) * (self.at(self.DENS, P) if o.get('density') else 1.0)
        return out, N, dens

    def build(self):
        """Returns (texture of intensity and coverage, Grown, how much of each vertex of the head lies under hair)."""
        o = self.o; n = o['tex']
        tex = self.bake()
        strip = cached(f'strip{n}_1', lambda: card_strip(n))[..., [0, 3]]
        V, N, F, uv, T = self.shell(*o.get('grid', (24, 56)))
        hm = Grown()
        e = self.at(self.E, V)
        hm.shell(V, T, uv, F, N, o.get('along', 0.62) - 0.04 + 0.16 * ss(0, 0.05, e))
        self.cards(hm)
        if o.get('density'): self.DENS = np.asarray(o['density'](self.P0, self.E), float)
        hm.guides = self.guides(o.get('guides', 900), o.get('guide_k', 6))
        H = gnm.head()
        sh = ss(-0.010, 0.012, self.at(self.E, H.V) + 0.004 * ss(0.33, 0.29, H.V[:, 1]) - o.get('scalp_in', 0.0)) * (H.V[:, 1] > 0.2) * H.g('skin_exterior') * ~H.g('ears')
        if o.get('density'): sh = sh * o['density'](H.V, self.at(self.E, H.V))
        return np.concatenate([tex, strip], 0), hm, sh * o.get('scalp', 1.0)


def fit_to(V):
    """Carries points grown on the template head over to the head V."""
    H = gnm.head(); k = np.where(H.g('skin_exterior') & ~H.g('ears') & (H.V[:, 1] > 0.18))[0]
    tree = cKDTree(H.V[k]); D = smooth(V - H.V, lids.adj(), 5)[k]
    def move(P):
        d, i = tree.query(P, k=8); w = 1 / (d + 0.003) ** 2; w /= w.sum(1, keepdims=True)
        return P + (D[i] * w[..., None]).sum(1)
    return move


@functools.lru_cache(None)
def card_strip(n):
    """Eight strand tiles: 0,1 soft locks; 2,3 wispy edge; 4 flyaways; 5 dense; 6 wavy; 7 curly."""
    rng = np.random.default_rng(5); S = 2; W = n * S; H = n // 4 * S; tw = W // 8
    img = np.zeros((H, W, 4), np.float32); img[..., 0] = 0.7; img[..., 1] = 0.5; img[..., 2] = 0.5
    spec = [  # count, width, spread, clump, wave, len range, alpha
        (110, 1.3, 0.42, 0.45, 0.02, (0.55, 1.0), 0.7), (90, 1.2, 0.42, 0.3, 0.04, (0.5, 1.0), 0.7),
        (60, 1.3, 0.45, 0.2, 0.05, (0.4, 1.0), 0.8), (40, 1.2, 0.45, 0.3, 0.06, (0.5, 1.0), 0.8),
        (14, 1.1, 0.45, 0.0, 0.12, (0.6, 1.0), 0.8), (220, 1.6, 0.46, 0.3, 0.02, (0.7, 1.0), 0.95),
        (130, 1.6, 0.36, 0.5, 0.14, (0.7, 1.0), 0.9), (120, 1.6, 0.34, 0.3, 0.3, (0.7, 1.0), 0.9)]
    for k, (cnt, w, sp, cl, wv, (l0, l1), al) in enumerate(spec):
        acc = np.zeros((H, tw), np.float32); col = np.zeros((H, tw, 3), np.float32)
        centres = rng.uniform(-0.5, 0.5, 4) * sp
        ph0 = rng.random() * 6
        for i in range(cnt):
            x0 = np.clip(rng.normal(0, sp * 0.5), -sp, sp); c = centres[np.argmin(np.abs(centres - x0))]
            L = rng.uniform(l0, l1) * (1 - 0.25 * abs(x0) / sp)
            t = np.linspace(0, 1, 40); y0 = rng.random() ** 2 * 0.2; y = y0 + t * (L - y0)
            freq = 9 if k == 7 else 2.2 if k == 6 else 1.2
            ph = ph0 + rng.normal(0, 0.5 if k < 7 else 2.0)
            x = lerp(x0, c, cl * t ** 1.2) + wv * np.sin(y * freq * 6.283 + ph) * (0.3 + t) * (0.5 if k == 7 else 1) + rng.normal(0, 0.01) * t
            x = np.clip(x, -0.48, 0.48)
            pts = np.stack([(0.5 + x) * tw, 4 + y * (H - 8)], 1)
            dep = i / cnt; v = np.clip(0.40 + 0.2 * dep + rng.normal(0, 0.06), 0.15, 1); r = rng.random()
            layer = np.zeros((H, tw), np.float32)
            for s in range(0, 39, 3):
                seg = (pts[s:s + 4] * 16).astype(np.int32)
                tt = t[s]; a = al * (0.1 + 0.9 * min(1, tt / 0.35)) * (1 - 0.85 * tt ** 2)
                cv2.polylines(layer, [seg], False, float(a), max(1, int(round(w * S * n / 1024 * (1 - 0.5 * tt)))), cv2.LINE_AA, 4)
            m = layer[..., None]
            col = col * (1 - m) + np.array([v, dep, r], np.float32) * m
            acc = acc + (1 - acc) * layer
        known = acc > 0.2
        if known.any():
            _, (iy, ix) = ndimage.distance_transform_edt(~known, return_indices=True); col = col[iy, ix]
        img[:, k * tw:(k + 1) * tw, :3] = col; img[:, k * tw:(k + 1) * tw, 3] = np.clip(acc * 1.1, 0, 1)
    return cv2.resize(img, (n, n // 4), interpolation=cv2.INTER_AREA).astype(float)
