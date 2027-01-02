"""Hair that leaves the scalp: sheets of strand cards that fall from a parting over the shoulders, tails, buns and knots.
A groomed cap (groom.py) beneath draws the hairline."""
import functools
import numpy as np
from scipy import ndimage
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from geo import *
import hair, groom
from groom import Groom, C0, to_sph, from_sph, grid_lookup, dome

ZC = 0.015


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def skull(P):
    a, b, _ = to_sph(P); return grid_lookup(dome(), a, b)
def on(P, h=0.0):
    a, b, _ = to_sph(P); return C0 + from_sph(a, b) * (grid_lookup(dome(), a, b) + h)[..., None]
def arc(P): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
def resample(P, n):
    s = arc(P); t = np.linspace(0, s[-1], n); return np.stack([np.interp(t, s, P[:, i]) for i in range(P.shape[1])], 1)
def curve(pts, n):
    pts = np.asarray(pts, float); s = arc(pts); return CubicSpline(s / s[-1], pts, bc_type='natural')(np.linspace(0, 1, n))


@functools.lru_cache(None)
def torso(form='f'):
    """Front and back depth of the shoulders and trunk in head space, per (x, y)."""
    import body
    b = body.body(); F = body.form(form); off, s = body.head_frame(form)
    V = (body.posed(F, F['VT'], b.W) - off) / s
    T = b.T[(V[b.T][..., 1] > -0.5).all(1) & (V[b.T][..., 1] < 0.3).all(1)]
    R = 128; X0, X1, Y0, Y1 = -0.3, 0.3, -0.45, 0.25
    px = np.c_[(V[:, 0] - X0) / (X1 - X0) * R, (V[:, 1] - Y0) / (Y1 - Y0) * R]
    out = []
    for sg in (1, -1):
        _, _, zb = raster(np.c_[px, -sg * V[:, 2]], T, R, R)
        hit = np.isfinite(zb); d = np.where(hit, -zb, -0.3)
        d = ndimage.maximum_filter(d, 5); d = ndimage.gaussian_filter(d, 2.0)
        out.append(d)
    return out, (X0, X1, Y0, Y1, R)


def depth(P, form='f'):
    """(front z, back z) of the trunk under points P."""
    (fr, bk), (X0, X1, Y0, Y1, R) = torso(form)
    c = [(P[..., 1] - Y0) / (Y1 - Y0) * R - 0.5, (P[..., 0] - X0) / (X1 - X0) * R - 0.5]
    f = ndimage.map_coordinates(fr, c, order=1, mode='nearest'); b = -ndimage.map_coordinates(bk, c, order=1, mode='nearest')
    return f, b


def clear(P, gap, form='f', side=None):
    """Keep points off the skull and the trunk. side: +1 in front of the trunk, -1 behind."""
    sh = P.shape; Q = P.reshape(-1, 3).copy(); g = np.broadcast_to(gap, sh[:-1]).ravel()
    a, b, r = to_sph(Q); R = grid_lookup(dome(), a, b) + g
    hi = (Q[:, 1] > 0.2) & (r < R)
    Q[hi] = C0 + from_sph(a[hi], b[hi]) * R[hi, None]
    f, bk = depth(Q, form)
    sd = np.where(Q[:, 2] > (f + bk) / 2, 1, -1) if side is None else np.broadcast_to(side, sh[:-1]).ravel()
    inside = f > bk
    Q[:, 2] = np.where(inside & (sd > 0), np.maximum(Q[:, 2], f + g), Q[:, 2])
    Q[:, 2] = np.where(inside & (sd < 0), np.minimum(Q[:, 2], bk - g), Q[:, 2])
    return Q.reshape(sh)


def outward(P):
    r = np.array(P, float) - [0, 0.30, ZC]; r[..., 1] = np.maximum(r[..., 1], 0) * 0.9
    return norm(r)


class Sheet:
    """Guides G[n, K, 3] ordered around the head, sampled by (s, t) in 0..1."""
    def __init__(self, G):
        self.G = G
        T = np.gradient(G, axis=1); S = np.gradient(G, axis=0)
        N = norm(np.cross(T, S)); ref = outward(G)
        if (N * ref).sum() < 0: N = -N
        self.N = norm(ndimage.gaussian_filter(lerp(N, ref, 0.45), (1.5, 1.5, 0), mode='nearest'))

    def at(self, s, t):
        s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float))
        c = [np.clip(s, 0, 1) * (self.G.shape[0] - 1), np.clip(t, 0, 1) * (self.G.shape[1] - 1)]
        f = lambda A: np.stack([ndimage.map_coordinates(A[..., i], c, order=1, mode='nearest') for i in range(3)], -1)
        return f(self.G), norm(f(self.N))


def guide(root, az, end, vol=0.012, lift=0.0, drop=0.29, wide=0.0, tuck=0.0, curl=0.0, form='f', front=False, gap=0.03, K=40, spread=0.0, sweep=0.0, via=None, vk=0.0):
    """One lock from `root` over the skull to azimuth `az` (0 front, pi back) at height `drop`, then down to height `end`."""
    d = np.array([np.sin(az), 0, np.cos(az)])
    E = on(np.array([d[0] * 0.1, drop, ZC + d[2] * 0.1]))
    # over the skull along a great circle, bowed by `sweep`
    a, b = norm(root - C0), norm(E - C0)
    u = np.linspace(0, 1, 14)[:, None]
    D = norm(lerp(a, b, u) + np.array([0, 0, 1.0]) * sweep * np.sin(np.pi * u))
    if via is not None and vk > 0:  # bend through a point over the temple, so the edge follows the hairline
        c = norm(np.asarray(via) - C0); c = 2 * c - 0.5 * (a + b)
        D = norm(lerp(D, norm((1 - u) ** 2 * a + 2 * u * (1 - u) * c + u ** 2 * b), vk))
    h = vol * (0.15 + 0.85 * ss(0, 0.4, u[:, 0])) + lift * np.sin(np.pi * u[:, 0])
    top = C0 + D * (skull(C0 + D) + h)[:, None]
    # clear the ear
    e = top[-1]; r0 = np.hypot(e[0], e[2] - ZC)
    ear = np.exp(-((abs(az) - 1.6) / 0.35) ** 2)
    r0 = max(r0, 0.098 * ear + r0 * (1 - ear))
    rad = norm(np.array([e[0], 0, e[2] - ZC]))
    L = drop - end; n = max(6, int(L / 0.012))
    v = np.linspace(0, 1, n + 1)[1:]; y = drop - v * L
    r = r0 + wide * ss(0, 0.08, v * L) - tuck * ss(0.02, 0.12, v * L)
    low = np.array([0, 0, ZC]) + rad * r[:, None]; low[:, 1] = y
    low[:, 0] += np.sign(e[0] + 1e-9) * spread * ss(0.2, 0.1, y)
    sd = 1 if front else -1
    if end < 0.2:
        f, bk = depth(low, form); has = f > bk
        # begin to part around the shoulders early
        tgt = np.where(has, np.maximum(low[:, 2], f + gap) if front else np.minimum(low[:, 2], bk - gap), low[:, 2])
        for i in range(n - 2, -1, -1): tgt[i] = max(tgt[i], tgt[i + 1] - 0.008) if front else min(tgt[i], tgt[i + 1] + 0.008)
        for i in range(1, n): tgt[i] = max(tgt[i], tgt[i - 1] - 0.004) if front else min(tgt[i], tgt[i - 1] + 0.004)
        low[:, 2] = ndimage.gaussian_filter1d(tgt, 1.5, mode='nearest')
    if curl:
        c = ss(0.6, 1.0, v) ** 2 * curl
        low = low - rad * c[:, None]
    P = np.concatenate([top, low])
    P = ndimage.gaussian_filter1d(P, 1.2, axis=0, mode='nearest'); P[0] = top[0]
    return resample(P, K)


def fall(part=0.0, end=0.0, a0=1.25, vol=0.012, lift=0.004, guides=41, form='f', fore=0.0, shape=None, sweep=0.0, K=40, z0=0.10, z1=0.0, brow=0.0, **kw):
    """A sheet falling from a parting at x=part. s runs from the right front edge round the back to the left front edge.
    fore: share of each side that falls in front of the shoulder. shape(q)->offset of the end height, q 0 front .. 1 back."""
    G = []; sides = []
    half = guides // 2
    for sg in (-1, 1):
        rows = []
        for i in range(half + (1 if sg < 0 else 0)):
            q = i / half if sg < 0 else 1 - (i + 1) / half
            az = sg * lerp(a0, np.pi, q)
            # roots along the parting, then fanning round the crown
            pz = lerp(z0, z1, min(q / 0.7, 1)); back = ss(0.6, 1.0, q)
            root = np.array([part + sg * 0.004, 0.40 - 0.03 * ss(0.06, 0.11, pz), pz])
            root = lerp(root, np.array([part * 0.5 + sg * 0.012 * (1 - back), 0.40, z1 - 0.03]), back)
            root = on(root)
            e = end + (shape(q) if shape else 0)
            fr = q < fore
            heavy = 1 + (2.5 * part * -sg / 0.03 * 0.3 if part else 0)
            via = [sg * 0.058, 0.352 - brow, 0.085 - 0.05 * q]
            rows.append(guide(root, az, e, vol, lift * heavy * (1 - q * 0.6), form=form, front=fr, K=K, sweep=sweep * (1 - q), via=via, vk=float(ss(0.45, 0.0, q)), **kw))
            sides.append(1 if fr else -1)
        G += rows
    G = np.array(G); sides = np.array(sides)
    return G, sides


def lay(hm, sh, rng, count, off, w, tiles, a0=0.6, t0=(0.0, 0.1), t1=(0.94, 1.0), lo=0.0, hi=1.0, K=14, taper=0.35, layer=1, wave=0.0, wf=3.0, loose=0.0,
        cols=2, bend=0.0, fade=0.6, sink=0.004, twist=0.1, face=None, drift=0.01, root=0.6):
    """Scatter cards over a sheet."""
    q = np.linspace(0, 1, K)
    for i in range(count):
        s = lerp(lo, hi, (i + 0.5 + rng.uniform(-0.4, 0.4)) / count)
        ta, tb = rng.uniform(*t0), rng.uniform(*t1); t = lerp(ta, tb, q)
        P, N = sh.at(s + rng.normal(0, drift) * q, t)
        T = norm(np.gradient(P, axis=0)); S = norm(np.cross(T, N))
        ph = rng.uniform(0, 6.28)
        h = off + rng.uniform(-0.0015, 0.0015) - sink * (1 - ss(0, 0.2, q)) + loose * rng.uniform(-0.3, 1) * 0.01 * ss(0.4, 1, q)
        P = P + N * h[:, None]
        if wave:
            k = ss(0.3, 0.6, t) * wave
            P = P + (S * np.sin(t * wf * 6.28 + ph + s * 5)[:, None] + N * 0.5 * np.cos(t * wf * 6.28 + ph)[:, None]) * k[:, None]
        if loose: P = P + S * (rng.normal(0, 0.008) * loose * q ** 1.5)[:, None]
        ww = w * rng.uniform(0.8, 1.2) * lerp(root, 1, ss(0, 0.25, q)) * (1 - taper * ss(0.6, 1, q))
        NN = norm(N + S * rng.normal(0, twist))
        if face is not None: NN = norm(lerp(NN, norm(np.asarray(face) * [np.sign(P[K // 2, 0]) or 1, 1, 1]), ss(0.3, 0.6, t)[:, None]))
        hm.add(P, ww, NN, int(rng.choice(tiles)), rng.random(), 0.0, fade, cols, bend, a0, layer)


def cap_under(G, line, under=0.004, lo=0.003, hi=0.03, seed=7, tex=512, reach=0.6, **k):
    """A groomed cap combed the way the guides run."""
    n = int(G.shape[1] * reach); P = G[:, :n]; T = norm(np.gradient(G, axis=1))[:, :n]
    P, T = P.reshape(-1, 3), T.reshape(-1, 3)
    a, b, r = to_sph(P); h = r - grid_lookup(dome(), a, b); Q = C0 + norm(P - C0) * grid_lookup(dome(), a, b)[:, None]
    tree = cKDTree(Q)
    def near(X):
        d, i = tree.query(X, k=10); w = 1 / (d + 0.006) ** 2; w /= w.sum(1, keepdims=True)
        return (h[i] * w).sum(1), (T[i] * w[..., None]).sum(1)
    thick = lambda X, N, e: np.clip(near(X)[0] - under, lo, hi) * ss(-0.002, 0.02, e) ** 0.8
    flow = lambda X, N: norm(near(X)[1] + [0, -0.05, 0])
    o = dict(tex=tex, strands=20000, clumps=260, clump=0.55, clump_var=0.06, relief=0.25, jitter=0.04, wave=0.05, wave_f=50, fade=0.007, solid=0.012, wobble=0.004,
             ragged=0.006, edge_cards=0, cards=0, smooth=3.0, taper_low=0.0, over=0.004, grid=(18, 44))
    return Groom(line, thick, flow, lambda P, e: 0.10 + 0 * e, seed, **{**o, **k})


def long_hair(name, line, seed=1, n=70, w=0.04, tex=512, wave=0.0, wf=3.0, loose=0.3, depth_=0.012, tiles=(8, 9), locks=(10, 11), fore=0.0, extra=None, cap=None, sway=1.0, **kw):
    rng = np.random.default_rng(seed)
    G, sides = fall(form=kw.pop('form', 'f'), fore=fore, **kw)
    # smooth across neighbours that fall the same way
    for sd in (-1, 1):
        for run in np.split(np.arange(len(G)), np.where(np.diff(sides) != 0)[0] + 1):
            if sides[run[0]] == sd and len(run) > 3: G[run] = ndimage.gaussian_filter1d(G[run], 0.8, axis=0, mode='nearest')
    sh = Sheet(G)
    g = cap_under(G, line, seed=seed, tex=tex, **(cap or {}))
    hm, meta = g.build(name)
    end = G[:, -1, 1].min(); K = int(np.clip(10 + (0.3 - end) * 25, 10, 20))
    o = dict(K=K, wave=wave, wf=wf, loose=loose)
    lay(hm, sh, rng, n // 2, -depth_, w * 1.7, (14,), 0.35, (0.25, 0.3), (0.93, 0.97), 0.03, 0.97, layer=0, taper=0.2, fade=0.5, twist=0.0, **{**o, 'loose': 0, 'wave': wave * 0.5})
    lay(hm, sh, rng, n, -depth_ * 0.5, w * 1.3, tiles, 0.5, (0.12, 0.25), layer=1, **o)
    # the edges that frame the face have thickness and turn toward the viewer
    for lo, hi in ((0.0, 0.07), (0.93, 1.0)):
        lay(hm, sh, rng, 8, -depth_ * 0.5, w * 0.8, tiles + locks, 0.55, (0.1, 0.25), lo=lo, hi=hi, face=(0.6, 0, 1), layer=1, **o)
    lay(hm, sh, rng, n, 0.0, w, tiles + locks, 0.68, (0.03, 0.15), layer=2, cols=3, bend=0.12, **o)
    lay(hm, sh, rng, n // 2, 0.004, w * 0.7, locks, 0.78, (0.08, 0.3), layer=3, **o)
    lay(hm, sh, rng, n // 5, 0.006, w * 0.5, (12,), 0.8, (0.2, 0.45), layer=4, **{**o, 'loose': loose + 0.3})
    if extra: extra(hm, g, sh, rng)
    meta.update(hang=[0.30, round(float(min(end, 0.2)), 3)], solid=1, sway=sway)
    return hm, meta


# ------------------------------------------------------------------ gathered hair
def frames(P, up=(1, 0, 0.)):
    T = norm(np.gradient(P, axis=0)); a = norm(np.cross(T[0], up)); A = [a]
    for i in range(1, len(P)): A.append(norm(A[-1] - T[i] * (A[-1] @ T[i])))
    A = np.array(A); return T, A, np.cross(T, A)


def bundle(hm, rng, P, R, n=60, w=0.03, flat=1.0, tiles=(8, 9, 10, 11), up=(0, 0, 1.), spread=0.3, core=True, jit=0.1, wave=0.0):
    """A tail of hair around centre line P with radius R per point."""
    K = len(P); q = np.linspace(0, 1, K); T, A, B = frames(P, up); R = np.broadcast_to(R, (K,))
    def one(ang, f, tile, a0, ww, layer, end=1.0):
        d = np.cos(ang) * A * flat + np.sin(ang) * B
        ph = rng.uniform(0, 6.28)
        C = P + d * (R * f)[:, None] + (A * np.sin(q * 9 + ph)[:, None]) * wave * q[:, None]
        m = max(4, int(round(K * end)))
        hm.add(C[:m], (ww * np.clip(R / R.max(), 0.35, 1) * (1 - 0.4 * ss(0.7, 1, q)))[:m], norm(d)[:m], tile, rng.random(), 0, 0.3, 2, 0, a0, layer)
    if core:
        for i in range(10): one(i * 0.628, 0.6, 14, 0.35, w * 1.6, 0, 0.92)
    for i in range(n):
        f = rng.uniform(0.6, 1.05) + spread * 0.3 * rng.random() * q ** 2
        one(rng.uniform(0, 6.28), f, int(rng.choice(tiles)), 0.45 + 0.35 * np.mean(f) ** 2 * 0.8, w * rng.uniform(0.8, 1.2), 1 + i % 3, rng.uniform(1 - jit * 2, 1))


def knot(hm, rng, c, axis, r, h, n=50, w=0.022, turns=1.3, tiles=(8, 9, 10)):
    """Hair wound into a bun about `axis`."""
    axis = norm(axis); F = frame(axis, [1, 0, 0.]); u, v = F[:, 1], F[:, 2]
    K = 16; q = np.linspace(0, 1, K)
    def pt(th, el, k=1.0):
        d = (np.cos(th)[:, None] * u + np.sin(th)[:, None] * v) * np.cos(el)[:, None]
        return c + (d * r + axis * (np.sin(el) * h)[:, None]) * k, norm(d / r + axis * (np.sin(el) / h)[:, None])
    for i in range(8):  # core
        th = np.full(K, i * np.pi / 4) + q; P, N = pt(th, lerp(-0.6, 1.5, q), 0.85)
        hm.add(P, r * 1.1 * (1 - 0.6 * q), N, 14, rng.random(), 0, 0.0, 2, 0, 0.35, 0)
    for i in range(n):
        th0 = rng.uniform(0, 6.28); e0 = rng.uniform(-0.5, 0.9); k = rng.uniform(0.92, 1.08)
        P, N = pt(th0 + q * turns * np.pi * rng.uniform(0.7, 1.2), np.clip(e0 + (q - 0.5) * rng.uniform(0.3, 1.0), -0.7, 1.45), k)
        hm.add(P, w * rng.uniform(0.8, 1.3) * (0.6 + 0.4 * np.sin(np.pi * q)), N, int(rng.choice(tiles)), rng.random(), 0, 0.5, 2, 0, 0.5 + 0.3 * (k - 0.9) * 5 * 0.8, 1 + i % 3)


def ring(hm, rng, c, axis, r, w=0.012, n=6):
    """A band of hair or cord round the root of a tail."""
    axis = norm(axis); F = frame(axis, [1, 0, 0.]); th = np.linspace(0, 2 * np.pi * 1.1, 14)
    for i in range(n):
        d = np.cos(th)[:, None] * F[:, 1] + np.sin(th)[:, None] * F[:, 2]
        hm.add(c + d * r + axis * (i / n - 0.5) * w, w, d, 8, rng.random(), 0, 0, 2, 0, 0.4, 1)


def gathered(name, line, at, vol=0.006, seed=3, tex=512, part=None, extra=None, **k):
    """Hair drawn back over the scalp to the point `at`."""
    at = np.asarray(at, float)
    def flow(P, N):
        f = norm(at - P)
        if part is not None:
            sg = np.where(P[:, 0] > part, 1.0, -1.0); kk = ss(0.0, 0.08, P[:, 2]) * ss(0.33, 0.37, P[:, 1])
            f = norm(f + V3(sg * 1.2 * kk, 0 * kk, 0 * kk))
        return f
    def thick(P, N, e):
        v = vol * (0.7 + 0.5 * ss(0.3, 0.38, P[:, 1])) + 0.004 * np.exp(-(np.linalg.norm(P - at, axis=1) / 0.04) ** 2)
        if part is not None: v = v * (1 - 0.6 * np.exp(-((P[:, 0] - part) / 0.005) ** 2) * ss(0.0, 0.04, P[:, 2]))
        return v * ss(-0.002, 0.02, e) ** 0.8
    o = dict(tex=tex, clumps=500, clump=0.45, clump_var=0.05, relief=0.22, jitter=0.03, wave=0.03, fade=0.007, solid=0.012, wobble=0.004, ragged=0.006,
             edge_cards=0, cards=140, card_w=0.02, card_lift=0.0012, card_tile=(0, 5), fly_n=14, fly=0.004, over=0.003, taper_low=0.3, grid=(20, 48), extra=extra)
    meta = {m: k.pop(m) for m in ('hang', 'sway', 'chest') if m in k}
    return Groom(line, thick, flow, lambda P, e: np.minimum(np.linalg.norm(P - at, axis=1), 0.14) + 0.01, seed, **{**o, **k}).build(name, solid=1, **meta)
