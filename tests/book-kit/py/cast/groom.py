"""A few plain stand-in hairstyles, used only when `attire` supplies no hair.

Styles: crop, coils, swept, bun, none. `hair.style` in a recipe picks one; 'auto' chooses from the seed.
Each style is a smooth shell whose strands follow one flow, with fine cards laid over it.
"""
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import gnm, head, texfields as tf

C = np.array([0, 0.295, 0.015])
# pole: where strands gather (sign -1) or spread from (+1). top, side: thickness there.
STYLES = {
    'crop':  dict(pole=(0.25, 0.8, -0.55), sign=1, top=0.015, side=0.003, cards=600, len=0.05, width=0.010, twist=0.9, lift=0.004, over=0.008, low=0.0, tile=0, clump=0.3),
    'coils': dict(pole=(0.0, 0.9, -0.4), sign=1, top=0.010, side=0.004, cards=420, len=0.012, width=0.011, twist=0.0, lift=0.002, over=0.0, low=0.004, tile=2, clump=0.15, coil=True),
    'swept': dict(pole=(0.1, -0.5, 0.85), sign=1, top=0.018, side=0.007, cards=400, len=0.10, width=0.011, twist=0.15, lift=0.003, over=0.0, even=True, low=0.002, tile=1, clump=0.18),
    'bun':   dict(pole=(0.0, 0.05, -1.0), sign=-1, top=0.009, side=0.005, cards=360, len=0.13, width=0.011, twist=0.0, lift=0.0015, over=0.0, low=0.003, tile=1, clump=0.1, bun=True),
}


def plan(r):
    h = r['hair']; st = h.get('style', 'auto'); rng = np.random.default_rng(r['seed'] + 5)
    if st in ('none', 'bald', None, False): return None
    at = r.get('attire')
    if st == 'auto':
        if isinstance(at, dict) and at.get('hair') == 'bald': return None
        afr = r['ancestry'].get('african', 0) / sum(r['ancestry'].values())
        opts = (['coils'] if afr > 0.5 else ['crop', 'crop', 'swept']) if r['sexK'] >= 0.5 else (['bun', 'crop'] if r['age'] < 12 else ['bun', 'bun', 'swept'])
        st = opts[int(rng.integers(len(opts)))]
    if st not in STYLES: st = 'crop'
    kid, old = head.age_k(r['age']); kid = min(kid, 1)
    S = dict(STYLES[st])
    return dict(S, style=st, recede=h.get('recede', 0.012 * old * r['sexK']), seed=r['seed'], soft=1 - r['sexK'] * (1 - kid),
                low=S['low'] + 0.003 * kid + 0.002 * (1 - r['sexK']))


def line(g, P):
    """> 0 inside the hair, roughly metres from its edge."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    A = np.array([0.0, 0.3, 0.55, 0.75, 0.92, 1.05, 1.16, 1.25, 1.31, 1.37, 1.42, 1.50, 1.62, 1.75, 1.88, 2.05, 2.3, 2.7, 3.15])
    Y = np.array([.364, .364, .362, .357, .349, .338, .322, .306, .292, .292, .303, .310, .311, .305, .284, .260, .243, .234, .232])
    # a rounder, fuller line at the temples for women and children
    Y = Y - g['soft'] * np.interp(A, [0, 0.4, 0.8, 1.05, 1.2, 1.3, 1.4], [0, 0.001, 0.005, 0.008, 0.004, -0.008, 0])
    Y = Y - g['low'] * np.interp(A, [0, 1.2, 1.5], [1, 0.6, 0]) + g['recede'] * np.interp(A, [0, 0.25, 0.65, 0.9, 1.1], [0.3, 0.5, 1.0, 0.8, 0])
    d = y - np.interp(th, A, Y)
    slope = np.interp(th, A, np.gradient(Y, A)) / 0.08   # measure across steep stretches
    return d / np.sqrt(1 + slope ** 2)


def scalp_mask(g, n):
    from . import skin
    Z = skin.zones(1024); f = line(g, Z['P'].astype(float)) + Z['n5'] * 0.0008 + Z['n3'] * 0.001
    return skin.rs(ss(-0.008, 0.010, f) * (1 - Z['ears']) * Z['ext'], n)


# ------------------------------------------------------------------ textures
def _aniso(rng, shape, sy, sx):
    a = ndimage.gaussian_filter(rng.standard_normal(shape), (sy, sx), mode='wrap'); return (a - a.mean()) / a.std()


def shell_texture(coil=False, n=512):
    """Tileable mass of hair, strands along v. R breakup order, G shade, B highlight shift."""
    rng = np.random.default_rng(21)
    if coil:
        a, b, c = _aniso(rng, (n, n), 1.6, 1.6), _aniso(rng, (n, n), 5, 5), _aniso(rng, (n, n), 14, 14)
        return np.clip(np.dstack([0.5 + 0.2 * (0.7 * a + 0.7 * b), 0.5 + 0.16 * a + 0.10 * b + 0.06 * c, 0.5 + 0.2 * b]), 0, 1)
    fine, mid, wide = _aniso(rng, (n, n), 40, 0.7), _aniso(rng, (n, n), 70, 3), _aniso(rng, (n, n), 120, 12)
    yy, xx = np.mgrid[0:n, 0:n].astype(float); w = _aniso(rng, (n, n), 60, 60) * 5   # a gentle wave
    warp = lambda a: ndimage.map_coordinates(a, [yy, xx + w], order=1, mode='grid-wrap')
    fine, mid, wide = warp(fine), warp(mid), warp(wide)
    brk = _aniso(rng, (n, n), 25, 1.2)
    return np.clip(np.dstack([0.5 + 0.22 * brk, 0.5 + 0.11 * fine + 0.08 * mid + 0.06 * wide, 0.5 + 0.2 * mid + 0.1 * fine]), 0, 1)


def atlas(n=512):
    """Four columns of strands: short, long, coiled, wisps. R coverage, G strand shade, B strand id. Roots at the top."""
    rng = np.random.default_rng(11); S = 2; M = n * S; w = M // 4
    out = np.zeros((M, M, 3), np.float32)
    def put(t, a, i_, d):
        cov = i_ > 0; out[:, t * w:(t + 1) * w] = np.dstack([a, dilate(i_, cov), dilate(d, cov)])
    for t, (count, clump, lenvar, wave, th) in ((0, (130, 0.45, 0.6, 0.03, 2)), (1, (150, 0.3, 0.4, 0.02, 2)), (3, (40, 0.4, 0.5, 0.05, 2))):
        a, i_, d = (np.zeros((M, w), np.float32) for _ in range(3)); cs = rng.uniform(0.25, 0.75, 4)
        for k in range(count):
            u = 0.5 + np.clip(rng.normal(0, 0.2), -0.44, 0.44); c = cs[np.argmin(np.abs(cs - u))]
            L = 0.98 - lenvar * rng.random() ** 1.3; s0 = rng.random() * 0.12; s = np.linspace(s0, L, 24)
            x = u + (c - u) * clump * s ** 1.2 + wave * np.sin(s * 7 + c * 30)
            px, py = 8 + x * (w - 16), 6 + s * (M - 12); v, q = rng.uniform(0.25, 1), rng.random()
            for j in range(23):
                f = (s[j] - s0) / (L - s0); p0, p1 = (int(px[j]), int(py[j])), (int(px[j + 1]), int(py[j + 1]))
                al = float((1 - 0.9 * ss(0.5, 1, f)) * (0.15 + 0.85 * ss(0, 0.3, f)))
                cv2.line(a, p0, p1, al, th, cv2.LINE_AA); cv2.line(i_, p0, p1, v, th); cv2.line(d, p0, p1, q, th)
        put(t, a, i_, d)
    a, i_, d = (np.zeros((M, w), np.float32) for _ in range(3))
    for k in range(900):
        cx, cy = rng.normal(w / 2, w / 7), rng.uniform(0.05, 0.95) * M; rad = rng.uniform(3, 7); t0 = rng.uniform(0, 6)
        th = np.linspace(0, rng.uniform(5, 10), 20) + t0
        if abs(cx - w / 2) > w * 0.4: continue
        pts = np.c_[cx + rad * np.cos(th), cy + rad * np.sin(th) + (th - t0) * 1.5].astype(np.int32)
        cv2.polylines(a, [pts], False, 1.0, 3, cv2.LINE_AA); cv2.polylines(i_, [pts], False, rng.uniform(0.3, 1), 3); cv2.polylines(d, [pts], False, rng.random(), 3)
    yy, xx = np.mgrid[0:M, 0:w]; a *= ss(1.0, 0.5, np.hypot((xx / w - 0.5) * 2, (yy / M - 0.5) * 2))
    put(2, a, i_, d)
    return cv2.resize(out, (n, n), interpolation=cv2.INTER_AREA)


# ------------------------------------------------------------------ the scalp as a radius over direction
class Dome:
    """The skull unwrapped around an axis through C."""
    def __init__(self, V, T, pole, R=256):
        self.ax = norm(np.asarray(pole, float)); ref = np.array([1., 0, 0])
        self.e1 = norm(np.cross(self.ax, ref)); self.e2 = np.cross(self.ax, self.e1)
        self.R = R; self.pmax = 2.6
        th, ph, r = self.polar(V)
        u = (th / (2 * np.pi) + 0.5) * R; v = ph / self.pmax * R
        P = np.c_[u, v, -r]; cut = np.ptp(u[T], axis=1) >= R / 2
        Q = P[T[cut]].copy(); Q[..., 0] = np.where(Q[..., 0] < R / 2, Q[..., 0] + R, Q[..., 0])
        allP = np.concatenate([P, Q.reshape(-1, 3), (Q - [R, 0, 0]).reshape(-1, 3)])
        allT = np.concatenate([T[~cut], np.arange(len(P), len(allP)).reshape(-1, 3)])
        src = np.concatenate([T[~cut], T[cut], T[cut]])
        tid, self.b, _ = raster(allP, allT, R, R)
        self.cov = tid >= 0; self.tri = src[np.maximum(tid, 0)]
        self.fill = ndimage.distance_transform_edt(~self.cov, return_indices=True)[1]

    def polar(self, V):
        q = V - C; r = np.linalg.norm(q, axis=-1)
        return np.arctan2(q @ self.e2, q @ self.e1), np.arccos(np.clip(q @ self.ax / r, -1, 1)), r

    def dir(self, th, ph):
        th, ph = np.asarray(th)[..., None], np.asarray(ph)[..., None]
        return np.cos(ph) * self.ax + np.sin(ph) * (np.cos(th) * self.e1 + np.sin(th) * self.e2)

    def field(self, a, sig=1.5):
        a = np.asarray(a, float); one = a.ndim == 1; a = a.reshape(len(a), -1)
        f = (a[self.tri] * self.b[..., None]).sum(2)[self.fill[0], self.fill[1]]
        f = ndimage.gaussian_filter(f, (sig, sig, 0), mode=('nearest', 'wrap', 'nearest'))
        return f[..., 0] if one else f

    def at(self, f, th, ph):
        th, ph = np.broadcast_arrays(th, ph)
        u = ((th / (2 * np.pi) + 0.5) % 1) * self.R - 0.5; v = np.clip(ph / self.pmax * self.R - 0.5, 0, self.R - 1)
        g = lambda c: ndimage.map_coordinates(c, [np.ravel(v), np.ravel(u)], order=1, mode='grid-wrap').reshape(np.shape(u))
        return g(f) if f.ndim == 2 else np.stack([g(f[..., i]) for i in range(f.shape[2])], -1)


def _grid(nu, nv, o=0):
    i, j = np.meshgrid(np.arange(nu), np.arange(nv - 1), indexing='ij'); a = (i * nv + j).ravel() + o
    return np.concatenate([np.c_[a, a + nv, a + 1], np.c_[a + 1, a + nv, a + nv + 1]])


def build(g, p, body, ctx, hc):
    from .model import model
    from .skel import BI
    H = gnm.head(); b = model(); rng = np.random.default_rng(g['seed'] + 9)
    V = (p.V[b.hm] - p.off) / p.s
    T0 = H.V; ok = H.g('skin_exterior') & ~H.g('ears') & (T0[:, 1] > 0.17)
    T = H.T[ok[H.T].all(1)]
    budget = {'hero': 1.0, 'support': 0.6, 'talk': 0.4, 'extra': 0.3, 'crowd': 0.0}[p.r['tier']]
    D = Dome(V, T, g['pole'])
    rad = D.field(np.linalg.norm(V - C, axis=1), 2.0)
    rad = np.maximum(rad, ndimage.gaussian_filter(ndimage.maximum_filter(rad, 9, mode=('nearest', 'wrap')), 4, mode=('nearest', 'wrap')) - 0.002)
    tfld = D.field(T0, 1.0); lf = D.field(np.clip(line(g, T0), -0.1, 0.1), 2.0)
    seed = int(g['seed']) % 1000; coil = g.get('coil', False); sg = g['sign']

    def thick(th, ph):
        Q = D.at(tfld, th, ph); f = D.at(lf, th, ph)
        top = ss(0.30, 0.375, Q[..., 1]); t = lerp(g['side'], g['top'], top)
        if g['style'] in ('crop', 'swept'): t = t * (1 + 0.35 * ss(0.03, 0.10, Q[..., 2]) * top)
        n = tf.snoise(Q.reshape(-1, 3), 30, seed, 2).reshape(np.shape(f))
        return t * ss(0.0, 0.014 if coil else 0.035, f) * (1 + g['clump'] * 0.5 * n), f

    def surf(th, ph, extra=0.0):
        t, f = thick(th, ph)
        return C + D.dir(th, ph) * (D.at(rad, th, ph) + 0.0008 + t + extra)[..., None], f

    # ---- shell: one strip per meridian, from the pole out to the hairline
    nu, nv = (56, 18) if budget >= 0.6 else (36, 12) if budget > 0 else (20, 8)
    th = np.linspace(-np.pi, np.pi, nu + 1); scan = np.linspace(0.02, D.pmax - 0.02, 240)
    inside = D.at(lf, th[:, None], scan[None]) > -0.006
    end = np.array([scan[np.where(r)[0].max()] if r.any() else 0.1 for r in inside[:-1]])
    beg = np.array([max(scan[np.where(r)[0].min()], 0.03) if r.any() else 0.03 for r in inside[:-1]])
    end, beg = (np.r_[q, q[0]] for q in (ndimage.gaussian_filter1d(v, 0.7, mode='wrap') for v in (end, beg)))
    s = np.linspace(0, 1, nv)
    PH = beg[:, None] + (end - beg)[:, None] * s; TH = th[:, None] + g['twist'] * 0.3 * s
    X, F = surf(TH, PH)
    G = X[:-1]; N = norm(np.cross(np.roll(G, -1, 0) - np.roll(G, 1, 0), np.gradient(G, axis=1)))
    N *= np.sign((N * (G - C)).sum(-1, keepdims=True)); N = np.concatenate([N, N[:1]])
    reps = 10 if coil else 8
    uv = np.stack([np.broadcast_to(np.linspace(0, reps, nu + 1)[:, None], PH.shape), PH * (2.2 if coil else 1.6)], -1)
    edge = ss(-0.003, 0.010 if coil else 0.016, F) * ss(1.0, 0.95, s) * np.where(beg[:, None] > 0.1, ss(0.0, 0.05, s), 1)
    shade = 0.55 + 0.25 * ss(0.0, 0.04, F)
    aux = np.stack([shade, np.full(PH.shape, 0.5), np.ones(PH.shape), edge], -1)
    parts = [[a.reshape(-1, a.shape[-1])] for a in (X, N, uv, aux, norm(np.gradient(X, axis=1)) * sg)]
    add = lambda *a: [q.append(np.reshape(v, (-1, q[0].shape[1]))) for q, v in zip(parts, a)]
    shell = [_grid(nu, nv)]; n0 = (nu + 1) * nv

    if g.get('bun'):   # a wound knot at the pole
        ctr = C + D.ax * (float(D.at(rad, 0.0, 0.05)) + 0.016)
        mu, mv = (28, 12) if budget >= 0.4 else (14, 8)
        a, c = np.meshgrid(np.linspace(0, 2 * np.pi, mu + 1), np.linspace(0.08, np.pi * 0.85, mv), indexing='ij')
        R_ = 0.033 * (1 + 0.07 * np.sin(a * 3 + c * 4) + 0.03 * np.sin(a * 7 - c * 3))
        loc = np.stack([np.sin(c) * np.cos(a), np.sin(c) * np.sin(a), np.cos(c)], -1); M = np.stack([D.e1, D.e2, D.ax])
        add(ctr + (loc * R_[..., None] * [1.05, 1.1, 0.8]) @ M, loc @ M, np.stack([c * 1.2, a / np.pi], -1),
            np.c_[0.8 - 0.4 * ss(1.5, 2.6, c.ravel()), np.full(a.size, 0.5), np.ones(a.size), np.ones(a.size)],
            norm(np.stack([-np.sin(a), np.cos(a), np.full_like(a, 0.4)], -1) @ M))
        shell.append(_grid(mu, mv, n0)); n0 += a.size
    shell = np.concatenate(shell)

    # ---- cards
    nc = int(g['cards'] * budget); L = [shell]
    if nc:
        cand = rng.uniform([-np.pi, 0.05], [np.pi, 2.5], (nc * 10, 2))
        back = sg < 0 or g.get('even', False)
        cand = cand[(D.at(lf, cand[:, 0], cand[:, 1]) > (0.0 if back else 0.006)) & (rng.random(len(cand)) < np.sin(cand[:, 1]))][:nc]; nc = len(cand)
        K = 3 if coil else 4 if g['len'] < 0.08 else 6
        layer = np.sort(rng.random(nc)); st = np.linspace(0, 1, K); t0, p0 = cand[:, 0], cand[:, 1]
        top = ss(0.30, 0.375, D.at(tfld, t0, p0)[:, 1])
        dph = g['len'] * (1.0 if coil or sg < 0 or g.get('even') else 0.45 + 0.55 * top) * rng.uniform(0.7, 1.25, nc) / 0.1 * sg
        jit = rng.normal(0, 1.2 if coil else 0.05 if back else 0.10, nc) + g['twist'] * 0.2
        def path(sc):
            dp = (dph * sc)[:, None] * st
            return t0[:, None] + jit[:, None] * dp / np.maximum(np.sin(p0), 0.3)[:, None], np.maximum(p0[:, None] + dp, 0.08)
        thc, ph = path(1.0)
        if not g.get('bun'):   # stop a little past the hairline
            out = D.at(lf, thc, ph) < -g['over']
            thc, ph = path(np.where(out.any(1), np.maximum(out.argmax(1), 1) / (K - 1), 1.0))
        prof = st * 0.6 + 0.4 if coil else np.sin(np.pi * np.minimum(st * 1.1 + 0.05, 1)) * 0.7 + 0.3 * st
        P, F = surf(thc, ph, g['lift'] * (0.2 + 0.8 * layer)[:, None] * prof - (0 if coil else 0.001 * (1 - st)))
        nr = norm(P - C); tg = norm(np.gradient(P, axis=1)); side = norm(np.cross(tg, nr))
        roll = rng.normal(0, 0.35 if coil else 0.12, nc)[:, None, None]; side = norm(side * np.cos(roll) + nr * np.sin(roll))
        wd = g['width'] / max(budget, 0.3) ** 0.35 * rng.uniform(0.7, 1.3, nc)
        off = side * (wd[:, None] * (1 - 0.4 * st ** 2))[..., None] * 0.5
        tile = np.where((layer > 0.85) & (not coil), 3, g['tile'])
        cuv = np.stack([np.broadcast_to(tile[:, None, None] * 0.25 + np.array([0.012, 0.238]), (nc, K, 2)), np.broadcast_to((st * 0.98 + 0.01)[None, :, None], (nc, K, 2))], -1)
        rep = lambda a: np.repeat(a, 2, 1)
        along = np.clip(0.55 + 0.25 * layer[:, None] + 0.15 * st, 0, 1)
        fade = ss(-0.006, 0.012, F) if back or coil else np.ones_like(F)
        add(np.stack([P - off, P + off], 2), rep(nr), cuv, np.c_[along.repeat(2), np.repeat(rng.random(nc), K * 2), np.zeros(nc * K * 2), fade.repeat(2)], rep(tg))
        idx = np.arange(K - 1) * 2; tri = np.concatenate([np.c_[idx, idx + 2, idx + 1], np.c_[idx + 1, idx + 2, idx + 3]])
        per = tri[None] + (np.arange(nc) * K * 2 + n0)[:, None, None]
        L = [np.concatenate([shell, per.reshape(-1, 3)]), np.concatenate([shell, per[::2].reshape(-1, 3)]), shell]

    X, N, U, aux, Fl = map(np.concatenate, parts)
    W = np.zeros((len(X), len(body.bones))); W[:, BI['head']] = 1
    # swatches for fair hair are often picked too light and too saturated
    c = np.asarray(hc, float); l = float(c @ [0.2126, 0.7152, 0.0722])
    if l > 0.15: c = (l + (c - l) * 0.8) * (0.15 + (l - 0.15) * 0.6) / l
    col = r4(c, 4)
    return dict(name='hair', V=X * p.s + p.off, N=N, uv=U, T_lods=L, W=W, family='skin',
                params=dict(kind='groom', color=col, roughness=0.5, strandMap=ctx.shared('strands2', atlas, q=88),
                            shellMap=ctx.shared('coils' if coil else 'shell', lambda: shell_texture(coil), q=88), doubleSide=True, avg=col, coil=1 if coil else 0),
                attrs={'aux': aux, 'flow': Fl * 0.5 + 0.5}, slot='hair', data={'standIn': True, 'style': g['style']})
