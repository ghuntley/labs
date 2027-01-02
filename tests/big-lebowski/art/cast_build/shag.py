"""Breaks up an imported hairstyle: separate locks with their own strands lie over its shell, wander across it
and end at uneven lengths, so that the outline is ragged and the clumps read from a distance."""
import numpy as np, cv2
from scipy import ndimage
from PIL import Image
from geo import *
import groom, hair

ZC = 0.01


def lock_tile(w, h, rng, clumps=3, count=500, pull=0.7, wave=0.03, ends=(0.7, 1.0), core=0.8, contrast=1.0, root=0.08):
    """One lock, root at the top. Returns intensity and coverage."""
    S = 2; W, H = w * S, h * S; K = 60; t = np.linspace(0, 1, K)[None]
    cx = np.linspace(0.5 - 0.28 * (clumps > 1), 0.5 + 0.28 * (clumps > 1), clumps) + rng.normal(0, 0.03, clumps)
    cph = rng.uniform(0, 6.28, clumps); cend = rng.uniform(*ends, clumps); cval = rng.normal(0, 0.07, clumps); cfr = rng.uniform(0.8, 1.5, clumps)
    x0 = np.clip(rng.normal(0.5, 0.2, count), 0.08, 0.92)
    ci = np.argmin(np.abs(x0[:, None] - cx[None]) + rng.uniform(0, 0.15, (count, clumps)), 1)
    y1 = np.clip(lerp(rng.uniform(*ends, count), cend[ci], 0.5) + rng.normal(0, 0.06, count) - 0.15 * (np.abs(x0 - 0.5) * 2) ** 2, 0.4, 0.99)
    y0 = rng.random(count) ** 2 * 0.12
    y = y0[:, None] + (y1 - y0)[:, None] * t
    p = np.clip(pull * ss(0.2, 1.0, t) * rng.uniform(0.6, 1.2, (count, 1)), 0, 0.95)
    x = lerp(x0[:, None], cx[ci][:, None], p)
    x = x + wave * np.sin(y * 6.28 * cfr[ci][:, None] + cph[ci][:, None]) * (0.3 + y) + 0.3 * wave * np.sin(y * 9 + rng.uniform(0, 6.28, (count, 1)))
    x = np.clip(x, 0.03, 0.97)
    dep = rng.random(count); o = np.argsort(dep)
    v = 0.5 + cval[ci] + rng.normal(0, 0.09, count) + (dep - 0.5) * 0.16
    img = np.zeros((H, H, 3)); img[..., 0] = 0.45; acc = np.zeros((H, H))
    groom._splat(np.stack([x * W, y * (H - 1)], -1)[o], np.full(count, K, np.int64), np.stack([v - 0.04, v + 0.05], 1)[o], rng.random(count), dep[o],
                 1.6 * rng.uniform(0.7, 1.4, count), rng.uniform(0.7, 1.0, count), img, acc)
    small = lambda a: cv2.resize(a[:, :W].astype(np.float32), (w, h), interpolation=cv2.INTER_AREA).astype(float)
    I, A = small(img[..., 0]), small(acc)
    yy = (np.arange(h) / (h - 1))[:, None]; xx = (np.arange(w) / (w - 1))[None]
    body = ndimage.gaussian_filter(A, (6, 3))
    A = np.maximum(np.clip(A * 1.3, 0, 1), core * ss(0.35, 0.6, body) * (1 - ss(0.45, 0.8, yy)))
    A *= ss(0.0, 0.06, xx) * ss(1.0, 0.94, xx)
    # roots come in strand by strand
    st = ndimage.gaussian_filter(rng.standard_normal(w), 2); st /= st.std()
    A *= ss(0.0, 0.2 * (0.5 + 6 * root), yy - root - 0.05 * st[None] - (0.08 + 1.5 * root) * (np.abs(xx - 0.5) * 2) ** 2)
    known = A > 0.3
    I = np.where(known, I, ndimage.gaussian_filter(dilate(I, known), 3))
    # each lock is lit along its crown and darker at its edges
    crown = ndimage.gaussian_filter(A, (10, 10)); crown /= max(crown.max(), 1e-3)
    I = 0.5 + contrast * ((I - I[known].mean()) * 1.4 + 0.16 * (crown - 0.6)) * ss(0.05 * (0.5 + 6 * root), 0.4 * (0.5 + 6 * root), yy)
    return np.clip(I, 0, 1), A


class Envelope:
    """Outer radius of a hair mass by azimuth and height."""
    NA, NY = 72, 48

    def __init__(self, V, T):
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        P = np.concatenate([V] + [a * (1 - i - j) + b * i + c * j for i in (0.2, 0.4, 0.6) for j in (0.2, 0.4) if i + j < 1])
        self.y0, self.y1 = P[:, 1].min(), P[:, 1].max()
        az = np.arctan2(P[:, 0], P[:, 2] - ZC); r = np.hypot(P[:, 0], P[:, 2] - ZC)
        ia = ((az + np.pi) / (2 * np.pi) * self.NA).astype(int) % self.NA
        iy = np.clip(((P[:, 1] - self.y0) / (self.y1 - self.y0) * self.NY).astype(int), 0, self.NY - 1)
        R = np.zeros((self.NY, self.NA)); np.maximum.at(R, (iy, ia), r)
        low = np.full(self.NA, 9.0); np.minimum.at(low, ia, P[:, 1])
        self.low = ndimage.median_filter(low, 5, mode='wrap')
        R = ndimage.maximum_filter(R, 3, mode=('nearest', 'wrap'))
        # below the hem the mass keeps the width it had
        for j in range(self.NA):
            col = np.nonzero(R[:, j])[0]
            if len(col): R[:col[0], j] = R[min(col[0] + 2, col[-1]), j] or R[col[0], j]
        idx = ndimage.distance_transform_edt(R == 0, return_distances=False, return_indices=True)
        R = ndimage.gaussian_filter(R[tuple(idx)], (2.0, 1.5), mode=('nearest', 'wrap'))
        # hair falls plumb from its widest point
        for i in range(self.NY - 2, -1, -1): R[i] = np.maximum(R[i], R[i + 1] - 0.0015)
        self.R = R
        self.R = np.concatenate([self.R, self.R[:, :1]], 1)

    def r(self, az, y):
        fa = ((np.asarray(az) + np.pi) / (2 * np.pi) * self.NA - 0.5) % self.NA
        fy = np.clip((np.asarray(y) - self.y0) / (self.y1 - self.y0) * self.NY - 0.5, 0, self.NY - 1)
        fa, fy = np.broadcast_arrays(fa, fy)
        return ndimage.map_coordinates(self.R, [fy.ravel(), fa.ravel()], order=1, mode='nearest').reshape(fa.shape)

    def end(self, az): return self.low[int((az + np.pi) / (2 * np.pi) * self.NA) % self.NA]

    def at(self, az, y, off=0.0):
        r = self.r(az, y) + off
        return np.stack([np.sin(az) * r, y + 0 * r, np.cos(az) * r + ZC], -1)


def roughen(V, amp=0.008, ragged=0.03, seed=1, crown=0.0):
    """Lumps in the mass and an uneven hem."""
    V = V.copy(); az = np.arctan2(V[:, 0], V[:, 2] - ZC)
    d = np.stack([np.cos(az), np.sin(az), V[:, 1] * 8], 1)
    n = (noise3(d * [1.6, 1.6, 1], 1.0, seed) - 0.5) * 2 + (noise3(d * [4, 4, 2], 1.0, seed + 5) - 0.5)
    low = lerp(crown, 1.0, ss(0.40, 0.28, V[:, 1]))
    rad = norm(np.stack([V[:, 0], np.maximum(V[:, 1] - 0.33, 0) * (crown > 0), V[:, 2] - ZC], 1))
    V += rad * (n * amp * low)[:, None]
    hem = (noise3(np.stack([np.cos(az) * 3, np.sin(az) * 3, np.zeros(len(V))], 1), 1.0, seed + 9) - 0.5) * 2
    V[:, 1] += hem * ragged * ss(0.32, 0.2, V[:, 1])
    return V


def shag(name, src, edit=None, n=768, tris=2600, count=70, width=0.045, span=(1.15, 3.14), drop=(0.0, 0.05), lift=0.012, wave=0.012,
         contrast=1.6, seed=3, K=11, under=0.72, tint=0.6, lump=0.008, ragged=0.03, vary=0.03, trim=0.0, inset=0.0, hem=None, tousle=0.0, **kw):
    """An imported style overlaid with `count` locks between the azimuths in `span` (0 is the face).
    tousle gathers the locks into larger wandering groups, layers their lengths and roughens the crown."""
    rng = np.random.default_rng(seed)
    hm, meta = hair.imported(name, src, tris=tris, n=n, edit=lambda V: roughen(edit(V) if edit else V, lump, ragged, seed, 0.5 * tousle), contrast=contrast, **kw)
    V, T, UV, tan, N, att = hm.shells[0]
    E = Envelope(V, T)
    # the shell draws in and up behind the face, leaving the outline to the locks
    az = np.abs(np.arctan2(V[:, 0], V[:, 2] - ZC)); k = ss(span[0], span[0] + 0.6, az) * ss(0.36, 0.24, V[:, 1])
    V = V.copy(); V[:, [0, 2]] = [0, ZC] + (V[:, [0, 2]] - [0, ZC]) * (1 - inset * k)[:, None]
    V[:, 1] += trim * k * ss(0.34, E.y0, V[:, 1])
    base = np.asarray(Image.open(f'{OUT}/hair/{name}.webp').convert('RGBA'), float) / 255
    # atlas: the shell's map on top, four locks beneath
    th = n // 2; tw = n // 4; AH = n + th
    atlas = np.zeros((AH, n, 2)); atlas[:n, :, 0] = base[..., 0]; atlas[:n, :, 1] = base[..., 3]
    specs = [dict(clumps=3, count=800, pull=0.5, core=1.0, ends=(0.8, 1.0)), dict(clumps=3, count=600, pull=0.7, wave=0.05), dict(clumps=2, count=450, pull=0.8, wave=0.04, ends=(0.75, 1.0)),
             dict(clumps=4, count=160, pull=0.6, wave=0.07, core=0.0, ends=(0.6, 1.0))]
    for i, s in enumerate(specs):
        I, A = lock_tile(tw, th, rng, contrast=1 + 0.3 * tousle, root=lerp(0.08, 0.03, tousle), **s); atlas[n:, i * tw:(i + 1) * tw] = np.stack([I, A], -1)
    groom.save_hair(atlas, name, 85)
    uv0 = np.stack([UV[:, 0], 1 - (1 - UV[:, 1]) * n / AH], 1)
    att = att.copy(); att[:, 0] *= lerp(1.0, under, ss(0.40, 0.33, V[:, 1]))

    Vs, Ts, Us, Ds, Ns, As = [V], [T], [uv0], [tan], [N], [att]
    L1, L2 = [hm.lods[0]], [hm.lods[1]]
    off = len(V); top = E.y1 - 0.004
    # groups of neighbouring locks share a drift, a wave and a length
    G_ = rng.normal(0, 1, (14, 4))
    for i in range(count):
        layer = i / count                       # inner locks first
        sg = 1 if i % 2 else -1
        u = ((i // 2) * 0.618034 + rng.uniform(0, 0.05) + (0.3 if sg > 0 else 0)) % 1
        az1 = lerp(span[0], span[1], u)
        wisp = layer > 0.85
        kind = 3 if wisp else int(rng.choice((0, 1, 2), p=(0.7, 0.2, 0.1) if layer < 0.5 else (0.3, 0.4, 0.3)))
        y_top = lerp(top, top - 0.04, rng.random() ** 2)
        base_y = E.end(sg * az1) if hem is None else lerp(hem[0], hem[1], ss(0.1, 0.8, u))
        y_end = base_y - rng.uniform(*drop) * (0.5 + layer) + vary * rng.random() ** 1.5
        q = np.linspace(0, 1, K)
        az0 = az1 * lerp(0.55, 0.9, rng.random()) if u < 0.6 else az1 - rng.uniform(0, 0.5)
        drift = rng.normal(0, 0.14); ph = rng.uniform(0, 6.28); fr = rng.uniform(5, 9)
        gr = G_[int(u * 6.99) + (7 if sg > 0 else 0)]
        swell, flick, sway = 0.0, 0.0, 0.06
        if tousle:
            drift = lerp(drift, gr[0] * 0.22 + drift * 0.5, tousle); ph = lerp(ph, gr[1] * 3 + ph * 0.15, tousle); fr = lerp(fr, 7 + gr[1], tousle)
            y_end += tousle * 0.012 * np.clip(gr[2], -1.5, 1.5)
            sway = 0.06 + 0.07 * tousle
            swell = tousle * (0.004 + 0.006 * max(gr[3], -0.5)) * (0.4 + layer)
            flick = tousle * rng.uniform(-0.008, 0.022) * (0.5 + layer)
            # some outer locks stop short, in layers
            if 0.5 < layer and not wisp and rng.random() < 0.25 * tousle: y_end += rng.uniform(0.04, 0.08)
            # others begin lower down and cross over their neighbours
            if layer > 0.6 and rng.random() < 0.35 * tousle: y_top -= rng.uniform(0.03, 0.08); drift += rng.normal(0, 0.2)

        def path(s):
            return sg * (lerp(az0, az1, ss(0, 0.45, s)) + drift * s + sway * np.sin(s * fr + ph) * s), lerp(y_top, y_end, s)
        # walk down the envelope at an even pace
        s60 = np.linspace(0, 1, 60); P = E.at(*path(s60))
        arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        a, y = path(np.interp(q * arc[-1], arc, s60))
        r0 = lerp(1.0, 0.55, tousle)
        h = lerp(-0.008, 0.007, layer) * ss(0.1 * r0, 0.55 * r0, q) - 0.004 * (1 - ss(0, 0.4 * r0, q))
        h = h + lift * rng.uniform(-0.3, 1.3) * ss(0.5, 1.0, q) * (1.6 if wisp else 1) + wave * 0.6 * np.sin(q * fr + ph * 2) * ss(0.3 * r0, 0.7 * r0, q)
        h = h + swell * ss(0.05, 0.3, q) + flick * ss(0.7, 1.0, q) ** 1.5
        P = E.at(a, y, h)
        # over the shoulders and down the back
        zb = np.interp(P[:, 1], [0.0, 0.1, 0.14, 0.18, 0.24], [-0.15, -0.14, -0.125, -0.10, -0.06]) * (1 - 0.4 * ss(0.08, 0.2, np.abs(P[:, 0])))
        P[:, 2] = lerp(P[:, 2], np.minimum(P[:, 2], zb - 0.01 * layer), ss(1.5, 2.2, np.abs(a)) * ss(0.24, 0.17, P[:, 1]))
        P = ndimage.gaussian_filter1d(P, 0.8, axis=0, mode='nearest')
        D = norm(np.gradient(P, axis=0))
        O = P - [0, 0.30, ZC]; O[:, 1] = np.maximum(O[:, 1], 0) * 1.2; O = norm(O)
        Sd = norm(np.cross(D, O)); O = norm(np.cross(Sd, D))
        roll = rng.normal(0, 0.18 + 0.08 * tousle)
        Sd, O2 = norm(Sd * np.cos(roll) + O * np.sin(roll)), norm(O * np.cos(roll) - Sd * np.sin(roll))
        w = width * rng.uniform(0.7, 1.3) * (0.8 if wisp else 1.15 if layer < 0.4 else 1.0)
        w = (w * lerp(0.5, 1, ss(0, 0.4, q)) * (1 - 0.3 * ss(0.6, 1, q)))[:, None, None]
        c = np.array([-1.0, 0, 1])[None, :, None]
        G = P[:, None] + Sd[:, None] * c * w / 2 - O2[:, None] * c ** 2 * w * (0.18 + 0.1 * tousle)
        GN = norm(O[:, None] * 0.8 + (O2[:, None] + Sd[:, None] * c * 0.6) * ((0.45 + 0.25 * tousle) * ss(0.1 * r0, 0.5 * r0, q))[:, None, None])
        uu = np.array([0.03, 0.5, 0.97]); uu = uu[::-1] if rng.random() < 0.5 else uu
        U, Vv = np.meshgrid((kind + uu) / 4, 1 - (n + 2 + q * (th - 4)) / AH)
        shade = lerp(0.75, (lerp(0.6 - 0.1 * tousle, 0.9, layer) * rng.uniform(0.88 - 0.06 * tousle, 1.1)) * lerp(0.9, 1.05, q)[:, None] * (1 - (0.12 + 0.13 * tousle) * np.abs(c[..., 0])), ss(0.1 * r0, 0.45 * r0, q)[:, None])
        full = lambda v: np.broadcast_to(v, shade.shape)
        A4 = np.stack([shade, full(rng.random()), full(tint * rng.random() * lerp(0.3, 1, q)[:, None]), full(ss(0.0, 0.4, q)[:, None])], -1)

        def tris_(rows, cols):
            g = np.array(rows)[:, None] * 3 + np.array(cols)[None] + off
            a_, b_, c_, d_ = g[:-1, :-1].ravel(), g[:-1, 1:].ravel(), g[1:, 1:].ravel(), g[1:, :-1].ravel()
            return np.concatenate([np.stack([a_, d_, c_], 1), np.stack([a_, c_, b_], 1)])
        Vs.append(G.reshape(-1, 3)); Ns.append(GN.reshape(-1, 3)); Us.append(np.stack([U, Vv], -1).reshape(-1, 2))
        Ds.append(np.repeat(D, 3, 0)); As.append(A4.reshape(-1, 4)); Ts.append(tris_(range(K), range(3)))
        if not wisp: L1.append(tris_(range(0, K, 2), range(3)))
        if not wisp and i % 4 < 2: L2.append(tris_([0, 3, 6, K - 1], [0, 2]))
        off += K * 3
    hm.shells = [tuple(np.concatenate(x) for x in (Vs, Ts, Us, Ds, Ns, As))]
    hm.lods = [np.concatenate(L1), np.concatenate(L2)]
    return hm, meta
