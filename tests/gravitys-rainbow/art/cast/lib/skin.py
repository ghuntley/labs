"""Skin, eye and mouth textures in the GNM UV layout."""
import functools, glob, os
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, lids

N = 1024


def blur(a, s):
    if s <= 0: return a
    return cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s).astype(float)


@functools.lru_cache(None)
def hmap(n=N):
    H = gnm.head(); k = H.faces(H.g('skin'))
    src, uv, T = split_uv(H.T[k], gnm.head_uv())
    m = UVMap(uv, T, n); m.ST = H.T[k]; m.src = src; m.uv = uv
    return m


def hb(attr, n=N):
    m = hmap(n); return m.bake(attr, m.ST)


def vuv():
    """One UV per head vertex."""
    H = gnm.head(); k = H.faces(H.g('skin')); uv = np.zeros((len(H.V), 2))
    uv[H.T[k].ravel()] = gnm.head_uv().reshape(-1, 2); return uv


def sky_light(P, N, V, T, ndir=160, res=768, bias=0.0008):
    """Broad occlusion, and the light a soft source overhead and in front leaves on each point."""
    i = np.arange(ndir) + 0.5
    phi = np.arccos(1 - 2 * i / ndir); th = np.pi * (1 + 5 ** 0.5) * i
    D = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
    c = (P.min(0) + P.max(0)) / 2; r = np.linalg.norm(P - c, axis=1).max() * 1.02
    src = norm([0, 1, 0.5]); a = np.zeros(len(P)); at = np.zeros(len(P)); b = np.zeros(len(P)); bt = 0
    for d in D:
        Fm = frame(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])
        def proj(X):
            q = (X - c) @ Fm
            return np.stack([(q[:, 1] / r * 0.5 + 0.5) * res, (q[:, 2] / r * 0.5 + 0.5) * res, -q[:, 0]], 1)
        _, _, zb = raster(proj(V), T, res, res)
        q = proj(P + N * bias)
        depth = q[:, 2] - zb[np.clip(q[:, 1].astype(int), 0, res - 1), np.clip(q[:, 0].astype(int), 0, res - 1)]
        hit = depth > bias; nl = N @ d; w = np.maximum(nl, 0)
        a += w * np.where(hit, 1 - np.exp(-np.maximum(depth, 0) / 0.12), 1.0); at += w
        k = max(d @ src, 0) ** 3
        if k > 0: b += k * np.clip(nl * 0.8 + 0.2, 0, 1) * np.where(hit, 0.15, 1.0); bt += k
    return a / np.maximum(at, 1e-6), b / bt


# Soft key lights in head space whose light, with the shadows nose, brow and lips cast, is baked for the shader.
KEY_SIDE, KEY_TOP = (0.75, 0.65, 0.62), (0.0, 0.9, 0.6)


@functools.lru_cache(None)
def key_light(n=N):
    """Light on the face from a soft key at the character's left, at the right, and overhead. 1 is the mean over the face."""
    def make():
        H = gnm.head(); V = H.V; A = faces.head_adj(); m = hmap(n)
        T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
        Nn = vnormals(V, m.ST); idx = np.where(H.g('skin'))[0]; P, Nq = V[idx], Nn[idx]
        S = norm(np.array([KEY_SIDE, np.array(KEY_SIDE) * [-1, 1, 1], KEY_TOP], float))
        nd, res, bias = 600, 768, 0.0012
        i = np.arange(nd) + 0.5; phi = np.arccos(1 - 2 * i / nd); th = np.pi * (1 + 5 ** 0.5) * i
        D = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
        c = (P.min(0) + P.max(0)) / 2; r = np.linalg.norm(P - c, axis=1).max() * 1.02
        acc = np.zeros((3, len(P))); tot = np.zeros(3)
        for d in D:
            ks = np.maximum(S @ d, 0) ** 7
            if ks.max() < 0.02: continue
            Fm = frame(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])
            def proj(X):
                q = (X - c) @ Fm
                return np.stack([(q[:, 1] / r * 0.5 + 0.5) * res, (q[:, 2] / r * 0.5 + 0.5) * res, -q[:, 0]], 1)
            _, _, zb = raster(proj(V), T, res, res)
            q = proj(P + Nq * bias)
            depth = q[:, 2] - zb[np.clip(q[:, 1].astype(int), 0, res - 1), np.clip(q[:, 0].astype(int), 0, res - 1)]
            resp = np.clip((Nq @ d + 0.12) / 1.12, 0, 1) * (depth <= bias)
            acc += ks[:, None] * resp; tot += ks
        face = H.g('hockey_mask')[idx]
        out = []
        for a in acc / tot[:, None]:
            f = np.zeros(len(V)); f[idx] = a / a[face].mean()
            out.append(hb(smooth(f, A, 4), n).astype(np.float32))
        return out
    return cached(f'keylight2_{n}', make)


def thickness(V, T, reach=0.05, n=200000):
    """Distance through the solid behind each vertex, averaged over a cone around the inward normal."""
    rng = np.random.default_rng(1)
    A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    area = np.linalg.norm(np.cross(B - A, C - A), axis=1)
    i = rng.choice(len(T), n, p=area / area.sum()); u = rng.random((n, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
    S = A[i] + (B[i] - A[i]) * u[:, :1] + (C[i] - A[i]) * u[:, 1:]; SN = fnormals(V, T)[i]
    tree = cKDTree(S); N = vnormals(V, T); idx = np.unique(T)
    P, D = V[idx], -N[idx]
    a1 = norm(np.cross(D, np.where(np.abs(D[:, 1:2]) < 0.9, [0, 1, 0.], [1, 0, 0.]))); a2 = np.cross(D, a1)
    acc = np.zeros(len(idx)); cone = ((0, 0), (0.5, 0), (-0.5, 0), (0, 0.5), (0, -0.5))
    for o1, o2 in cone:
        d = norm(D + o1 * a1 + o2 * a2); hit = np.full(len(idx), reach)
        for t in np.geomspace(0.0015, reach, 24)[::-1]:
            dist, j = tree.query(P + d * t, distance_upper_bound=max(0.002, t * 0.12))
            ok = np.isfinite(dist); ok[ok] = (SN[j[ok]] * d[ok]).sum(1) > 0.2
            hit[ok] = t
        acc += hit
    out = np.full(len(V), reach); out[idx] = acc / len(cone)
    return out


@functools.lru_cache(None)
def thin_skin(n=N):
    """Where light passes through flesh: the ears most of all, then the wings of the nose and the lids."""
    def make():
        H = gnm.head(); V = H.V; A = faces.head_adj()
        T = H.T[H.faces(H.g('skin_exterior'))]
        th = smooth(thickness(V, T), A, 3)
        ear = smooth(H.g('ears').astype(float), A, 3)
        x = np.abs(V[:, 0])
        # the measured rim, and the rest of the ear that stands off the skull
        e = ear * np.maximum(ss(0.035, 0.008, th), 0.75 * ss(0.070, 0.082, x))
        e = np.maximum(e, ear * 0.35 * ss(0.068, 0.076, x))
        return hb(smooth(e, A, 2), n).astype(np.float32)
    F = fields(n); P = F['P'].astype(float)
    ear = cached(f'thin1_{n}', make).astype(float)
    wing = blob(P, [0.016, 0.261, 0.130], [0.008, 0.008, 0.012]) * 0.6 + blob(P, [0, 0.264, 0.145], [0.010, 0.009, 0.010]) * 0.3
    lid = np.exp(-(F['dup'] / 0.006) ** 2) * 0.25
    return np.clip(np.maximum.reduce([ear * 1.15, wing, lid]), 0, 1) * (1 - F['inside'])


@functools.lru_cache(None)
def fields(n=N):
    """Per-texel geometry and region masks of the template head."""
    def make():
        H = gnm.head(); V = H.V; A = faces.head_adj(); m = hmap(n)
        Nn = vnormals(V, m.ST)
        F = {'P': hb(V, n), 'N': norm(hb(Nn, n))}
        G = lambda *g: H.g(*g).astype(float)
        both = lambda g: G('left_' + g, 'right_' + g)
        sm = lambda a, i: smooth(a, A, i)
        F['lips'] = hb(sm(G('upper_lip', 'lower_lip'), 1), n)
        F['inside'] = hb((H.g('skin') & ~H.g('skin_exterior')).astype(float), n)
        F['sock'] = hb(G('mouth_sock'), n)
        F['socket'] = hb((H.g('eye_sockets') & ~H.g('skin_exterior')).astype(float), n)
        F['orbit'] = hb(sm(both('orbital_region'), 6), n)
        F['under'] = hb(sm(both('infraorbital_region'), 10), n)
        F['nose'] = hb(sm(G('nose_region'), 8), n)
        F['cheek'] = hb(sm(both('cheek_region') + both('zygomatic_region'), 12), n)
        F['ears'] = hb(sm(G('ears'), 2), n)
        F['brow'] = hb(sm(both('brow_region'), 6), n)
        F['fore'] = hb(sm(G('forehead_region'), 8), n)
        F['face'] = hb(sm(G('hockey_mask'), 12), n)
        # distances to lid margins
        up, lo = [], []
        for sg in (1, -1):
            u, l = faces.lid_rings(sg); up.append(V[u]); lo.append(V[l])
        P = m.get(V, m.ST)
        def dist(pts):
            dense = np.concatenate([np.stack([np.interp(np.linspace(0, len(p) - 1, 200), np.arange(len(p)), p[:, i]) for i in range(3)], 1) for p in pts])
            return m.img(cKDTree(dense).query(P)[0])
        F['dup'] = dist(up); F['dlo'] = dist(lo)
        # inner eye corners
        F['dcorner'] = m.img(cKDTree(np.array([up[0][0], up[1][0]])).query(P)[0])
        # occlusion
        occT = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
        idx = np.where(H.g('skin'))[0]
        ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, occT, 64, 0.03, 768, 0.0008)
        F['ao'] = hb(sm(ao, 1), n)
        wide, top = sky_light(V[idx], Nn[idx], V, occT)
        a = np.ones(len(V)); a[idx] = wide; F['wide'] = hb(sm(a, 2), n)
        a = np.ones(len(V)); a[idx] = top; F['top'] = hb(sm(a, 3), n)
        F['dout'] = m.img(cKDTree(np.array([up[0][-1], up[1][-1]])).query(P)[0])
        # cavity from curvature
        lap = (smoother(A) @ V - V); cav = (lap * Nn).sum(1)
        F['cav'] = hb(sm(cav, 1), n)
        # distance to the neck boundary
        bl = loops(m.ST)[0]
        F['dneck'] = m.img(cKDTree(V[bl]).query(P)[0])
        return {k: v.astype(np.float32) for k, v in F.items()}
    return cached(f'fields3_{n}', make)


# ------------------------------------------------------------------ drawing helpers in face space
class Canvas:
    """Supersampled frontal drawing surface in metres covering [x0,x1] x [y0,y1]."""
    def __init__(self, R=2048, box=(-0.12, 0.16, 0.12, 0.40), H=None):
        self.R = R; self.H = H or R; self.box = box; self.a = np.zeros((self.H, R), np.float32)
    def px(self, p):
        p = np.asarray(p); x0, y0, x1, y1 = self.box
        return np.stack([(p[..., 0] - x0) / (x1 - x0) * self.R, (1 - (p[..., 1] - y0) / (y1 - y0)) * self.H], -1)
    def strokes(self, strokes, w=1.0, gain=1.0):
        acc = np.zeros_like(self.a); layer = np.zeros_like(self.a)
        for i in range(8):
            layer[:] = 0
            for pts, v in strokes[i::8]:
                cv2.polylines(layer, [(self.px(pts) * 16).astype(np.int32)], False, float(v), max(1, int(round(w))), cv2.LINE_AA, 4)
            acc += layer
        self.a = 1 - (1 - self.a) * np.exp(-acc * gain)
        return self
    def uv(self, n=N):
        return front_to_uv(cv2.resize(self.a, (self.R // 2, self.H // 2), interpolation=cv2.INTER_AREA), n, self.box)


def front_to_uv(canvas, n=N, box=(-0.12, 0.16, 0.12, 0.40)):
    """Project a frontal canvas into head UV space."""
    F = fields(n); P = F['P']; H, W = canvas.shape[:2]; x0, y0, x1, y1 = box
    cx = (P[..., 0] - x0) / (x1 - x0) * W; cy = (1 - (P[..., 1] - y0) / (y1 - y0)) * H
    out = cv2.remap(np.asarray(canvas, np.float32), cx.astype(np.float32), cy.astype(np.float32), cv2.INTER_LINEAR, borderValue=0)
    return out * ss(0.04, 0.07, P[..., 2]) * (1 - F['inside'])


# Brow strips: frontal projection of x in [-0.07, 0.07], y in [0.300, 0.335]; four strips stacked per layer.
def hairline(P, recede=0.0, low=0.0):
    """Signed distance-like field: >0 inside the scalp. P in template head space."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    A = np.array([0.0, 0.3, 0.55, 0.75, 0.90, 1.00, 1.06, 1.10, 1.14, 1.20, 1.26, 1.30, 1.38, 1.41, 1.47, 1.60, 1.72, 1.82, 1.92, 2.10, 2.4, 2.8, 3.15])
    Y = np.array([.364, .364, .364, .362, .358, .352, .340, .328, .322, .318, .312, .288, .288, .303, .309, .311, .307, .296, .278, .258, .243, .236, .235])
    Y = Y - low + recede * np.interp(A, [0, 0.25, 0.65, 0.9, 1.08], [0.3, 0.5, 1.0, 0.8, 0])
    return y - np.interp(th, A, Y)


def lip_mask(P, F):
    """Analytic vermilion border following the template's lip landmarks."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    u = np.clip(x / 0.0255, 0, 1)
    mid = 0.2312 - 0.0005 * u
    up = 0.0088 * (1 - u ** 2.2) ** 0.9 - 0.0012 * np.exp(-(x / 0.0035) ** 2) + 0.0006 * np.exp(-((x - 0.007) / 0.004) ** 2)
    lo = 0.0082 * (1 - u ** 2.0) ** 0.75
    d = np.where(y > mid, mid + up - y, y - (mid - lo))
    d = np.minimum(d, 0.0258 - x)
    m = ss(-0.0008, 0.0012, d) * ss(0.105, 0.112, z)
    return np.maximum(m, F['lips'] * ss(0.128, 0.122, z) * (x < 0.024) * (np.abs(y - mid) < 0.006))


def beard_fields(P, F, lips):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    clear = (1 - np.clip(blur(lips, 3) * 1.8, 0, 1)) * (1 - F['inside']) * (1 - F['ears'])
    A = np.array([0, 0.12, 0.2, 0.3, 0.45, 0.7, 0.95, 1.15, 1.28, 1.36])
    top = np.interp(th, A, [0.2515, 0.2515, 0.250, 0.244, 0.240, 0.246, 0.258, 0.272, 0.292, 0.296])
    bot = np.interp(th, [0, 0.4, 0.8, 1.2, 1.4], [0.150, 0.155, 0.168, 0.195, 0.215])
    full = ss(-0.006, 0.010, top - y) * ss(-0.012, 0.014, y - bot) * ss(1.42, 1.36, th) * clear
    full *= 1 - np.clip(F['nose'] * 1.5, 0, 1) * ss(0.25, 0.256, y)
    # moustache
    mt = 0.2515 - 0.006 * (x / 0.03) ** 2; mb = 0.2405 - 0.010 * (x / 0.03) ** 2.5
    mus = ss(-0.001, 0.0025, mt - y) * ss(-0.002, 0.002, y - mb) * ss(0.033, 0.027, x) * ss(0.10, 0.11, z)
    # goatee: chin patch joined to the moustache around the mouth corners
    gw = 0.014 + 0.010 * ss(0.222, 0.195, y)
    chin = ss(gw + 0.007, gw - 0.005, x) * ss(0.2235, 0.217, y) * ss(0.165, 0.188, y) * ss(0.07, 0.09, z)
    soul = ss(0.009, 0.003, x) * ss(0.224, 0.221, y) * ss(0.21, 0.214, y)
    link = ss(0.007, 0.0, np.abs(x - 0.0295 + np.maximum(0.232 - y, 0) * 0.5)) * ss(0.203, 0.215, y) * ss(0.246, 0.238, y) * ss(0.10, 0.11, z)
    goat = np.maximum.reduce([mus, chin * (0.5 + 0.5 * ss(0.222, 0.210, y)), soul * 0.9, link * 0.6])
    return full, goat * clear, mus * clear


def strand_noise(n, seed, length=5, density=0.3, angle=0.0):
    """Short oriented strokes, as a stubble texture in UV space."""
    rng = np.random.default_rng(seed)
    a = (rng.random((n, n)) < density * 0.25).astype(np.float32) * rng.uniform(0.5, 1.5, (n, n)).astype(np.float32)
    k = np.zeros((length * 2 + 1, length * 2 + 1), np.float32); c = length
    cv2.line(k, (c, c), (int(round(c + np.sin(angle) * length)), int(round(c + np.cos(angle) * length))), 1.0, 1)
    return np.clip(cv2.filter2D(a, -1, k / 1.5), 0, 1)


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def mblur(a, w, s):
    """Blur of `a` over the texels weighted by `w`."""
    if s > 12:  # wide blurs at reduced size
        f = 4; n = a.shape[0]
        small = lambda x: cv2.resize(np.asarray(x, np.float32), (n // f, n // f), interpolation=cv2.INTER_AREA)
        big = lambda x: cv2.resize(x.astype(np.float32), (n, n), interpolation=cv2.INTER_LINEAR).astype(float)
        return big(mblur(small(a).astype(float), small(w).astype(float), s / f))
    den = np.maximum(blur(w, s), 1e-4)
    if a.ndim == 3: return blur(a * w[..., None], s) / den[..., None]
    return blur(a * w, s) / den


def blob(P, c, r):
    """Soft ellipsoid in template space, mirrored across x."""
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1) - c
    return np.exp(-((q / r) ** 2).sum(-1))


def grain(n, seed, s):
    g = ndimage.gaussian_filter(np.random.default_rng(seed).standard_normal((n, n)).astype(np.float32), s, mode='wrap')
    return (g / g.std()).astype(float)


def soft_clip(a, k): return k * np.tanh(a / k)


def snoise(pts, f, seed, oct=3):
    """Smooth 3D noise of unit deviation, free of the grid that plain value noise shows."""
    R = rot(norm([0.3 + seed % 3, 0.8, 0.5 - 0.1 * (seed % 5)]), 0.7 + seed)
    q = (pts @ R.T) * f + seed * 7.13
    o = 0; a = 1; t = 0
    for i in range(oct):
        o = o + ndimage.map_coordinates(_perm3(), (q * 2.03 ** i + i * 11.1).T, order=3, mode='grid-wrap') * a; t += a * a; a *= 0.5
    return ((o - 0.5 * sum(0.5 ** i for i in range(oct))) / np.sqrt(t) / 0.235).astype(float)


@functools.lru_cache(None)
def _perm3(): return np.random.default_rng(17).random((48, 48, 48)).astype(np.float32)


@functools.lru_cache(None)
def common(n=N):
    F = fields(n); P = F['P'].astype(float); m = hmap(n); pts = m.get(gnm.head().V, m.ST)
    C = dict(lips=lip_mask(P, F) * (1 - F['sock']))
    C['face'] = blur(F['face'], n / 50)
    C['scalp'] = ss(-0.01, 0.01, hairline(P))
    C['nz'] = [m.img(fbm3(pts, f, 4, s)) - 0.5 for f, s in ((50, 1), (140, 2), (420, 3), (90, 4), (260, 5))]
    # independent smooth fields; skins draw different mixes of them
    C['sn'] = [m.img(snoise(pts, f, 20 + i)).astype(np.float32) for i, f in enumerate((35, 35, 90, 90, 220, 220))]
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = 1 - F['inside'].astype(float)
    C['nostril'] = np.clip((1 - F['ao']) * 2.2 - 0.5, 0, 1) * ss(0.016, 0.010, x) * ss(0.25, 0.256, y) * ss(0.272, 0.264, y) * ss(0.11, 0.12, z)
    C['spots'] = m.img(snoise(pts, 700, 40, 1))
    C['freck'] = ss(1.8, 2.7, m.img(snoise(pts, 600, 41, 1)))
    # zones of colour, drawn as soft shapes so that no region border shows
    front = ss(0.03, 0.09, z) * ext
    C['z_cheek'] = blob(P, [0.040, 0.270, 0.11], [0.026, 0.022, 0.05]) * front
    C['z_nose'] = np.clip(blob(P, [0, 0.266, 0.14], [0.016, 0.014, 0.03]) + 0.6 * blob(P, [0.014, 0.260, 0.128], [0.008, 0.008, 0.02]), 0, 1) * front
    C['z_chin'] = blob(P, [0, 0.200, 0.125], [0.02, 0.014, 0.03]) * front
    C['z_fore'] = blob(P, [0, 0.345, 0.11], [0.05, 0.022, 0.06]) * front
    C['z_lid'] = np.exp(-(F['dup'] / 0.009) ** 2) * ext * ss(-0.004, 0.002, F['dlo'] - F['dup'])
    C['z_under'] = blob(P, [0.030, 0.289, 0.11], [0.016, 0.007, 0.03]) * front
    C['z_socket'] = blob(P, [0.031, 0.302, 0.11], [0.022, 0.015, 0.04]) * front
    C['z_inner'] = blob(P, [0.017, 0.300, 0.11], [0.007, 0.010, 0.03]) * front
    C['z_mouth'] = blob(P, [0, 0.231, 0.13], [0.034, 0.018, 0.04]) * front
    C['z_temple'] = blob(P, [0.066, 0.315, 0.07], [0.02, 0.02, 0.025]) * ext
    C['z_ear'] = np.clip(blur(F['ears'], 6), 0, 1)
    full, _, _ = beard_fields(P, F, C['lips'])
    C['z_jaw'] = blur(full, 14)
    # where the photo can be trusted: not on lids, painted brows or lips
    dedge = np.minimum(F['dup'], F['dlo'])
    browz = np.clip(1.6 * blob(P, [0.034, 0.320, 0.11], [0.030, 0.010, 0.06]), 0, 1) * front
    lipz = np.clip(blur(np.maximum(C['lips'], F['lips']), 8) * 3, 0, 1)
    nost = np.clip(blur(C['nostril'], 4) * 3, 0, 1)
    C['lipz'] = lipz
    C['porez'] = (0.35 + 0.65 * np.clip(C['z_nose'] * 1.2 + C['z_cheek'] + 0.4 * C['z_fore'] + 0.4 * C['z_chin'], 0, 1)) * ext * (1 - C['lips']) * ss(0.004, 0.012, dedge)
    return C


@functools.lru_cache(None)
def lip_lines(n=N):
    """Irregular fine creases across the lips, about -1..1."""
    F = fields(n); P = F['P'].astype(float); C = common(n)
    rng = np.random.default_rng(8); out = np.zeros((n, n))
    xs = np.cumsum(rng.uniform(0.0009, 0.0022, 60)) - 0.03
    k = np.where(C['lips'] > 0.01); px, py = P[k][:, 0], P[k][:, 1]
    v = np.zeros(len(px))
    for x0 in xs[xs < 0.03]:
        for up in (0, 1):
            sel = (py > 0.232) == bool(up)
            lean = rng.normal(0, 0.15); amp = rng.uniform(0.3, 1.0); c = 0.232 + (0.004 if up else -0.004) + rng.normal(0, 0.001)
            d = px - (x0 + lean * (py - c))
            v -= sel * amp * np.exp(-(d / 0.00035) ** 2) * np.exp(-((py - c) / 0.0035) ** 2)
    out[k] = v
    return out - blur(out, 3)


# ------------------------------------------------------------------ shared maps
def tapered(c, pts, v, w):
    """A stroke that fades in and out along its length."""
    pts = np.asarray(pts); n = len(pts); layer = np.zeros_like(c.a); px = (c.px(pts) * 16).astype(np.int32)
    for i in range(n - 1):
        t = (i + 0.5) / (n - 1); a = float(v * np.sin(np.pi * t) ** 0.8)
        cv2.line(layer, tuple(px[i]), tuple(px[i + 1]), a, max(1, int(round(w * (0.5 + 0.5 * np.sin(np.pi * t))))), cv2.LINE_AA, 4)
    c.a = np.maximum(c.a, layer)


def bez(p0, p1, p2, n=24):
    t = np.linspace(0, 1, n)[:, None]; p0, p1, p2 = map(np.asarray, (p0, p1, p2))
    return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t ** 2 * p2


def save4(chans, path, q=88, size=None, lossless=False):
    """Four channels as colour stacked over a grey mask, immune to premultiplied alpha."""
    a = np.stack([np.broadcast_to(c, np.shape(chans[0])) for c in chans], -1).astype(float)
    if size: a = cv2.resize(a.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    save_img(np.concatenate([a[..., :3], np.repeat(a[..., 3:], 3, -1)], 0), path, q, lossless=lossless)


def mouth_tex(n=512):
    """Teeth, gums and tongue. Light inside the mouth is soft and bounced, so each row of teeth is shaded as one
    gentle band: the gaps between teeth only dim a little, and the row fades evenly toward the corners."""
    H = gnm.head(); V = H.V
    k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
    T = np.concatenate([H.T[k], H.T[kt]]); uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
    src, uv, TT = split_uv(T, uv); m = UVMap(uv, TT, n)
    A = adjacency(T, len(V))
    ist = H.G['teeth'] > 0.5
    teeth = smooth(ist.astype(float), A, 1)
    Nn = vnormals(V, T); idx = np.unique(T)
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 32, 0.01, 512, 0.0004)
    ao = smooth(ao, A, 2)
    # per tooth: position across its width (-1..1) and along its crown (0 at the gum, 1 at the biting edge)
    across, crown, tone = np.zeros(len(V)), np.full(len(V), 0.5), np.ones(len(V))
    rng = np.random.default_rng(7)
    import teeth as T_
    for i, o, out, tan, up in T_.each_tooth():
        P = V[i]
        a = (P - o) @ tan; across[i] = a / max(np.abs(a).max(), 1e-4)
        h = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4)
        crown[i] = 1 - h if up else h
        tone[i] = rng.uniform(0.97, 1.03)
    P = m.get(V, T); t = ss(0.25, 0.75, m.get(teeth, T)); oc = m.get(ao, T)
    ac, cr, tn = m.get(across, T), m.get(crown, T), m.get(tone, T)
    low = m.get(H.g('lower_teeth_and_gums').astype(float), T) > 0.5; tongue = m.get(H.g('tongue').astype(float), T) > 0.5
    enamel = lerp(np.array([0.62, 0.53, 0.43]), np.array([0.66, 0.60, 0.52]), ss(0.1, 0.6, cr)[:, None])
    enamel = lerp(enamel, np.array([0.59, 0.56, 0.52]), (ss(0.75, 1.0, cr) * 0.6)[:, None])
    enamel = enamel * (tn * (1 - 0.14 * np.abs(ac) ** 2.5))[:, None]
    col = lerp(np.array([0.46, 0.24, 0.22]), enamel, t[:, None])
    col[tongue] = [0.50, 0.26, 0.24]
    # the lips shade the teeth toward the corners, under the upper lip and over the lower row
    depth = ss(0.085, 0.122, P[:, 2])
    side = 1 - 0.35 * ss(0.010, 0.028, np.abs(P[:, 0]))
    lip = np.where(low, 0.78 * (0.85 + 0.15 * ss(0.0, 0.7, cr)), 0.82 + 0.18 * ss(0.1, 0.8, cr))
    lip = np.where(tongue, 0.8, lip)
    col = col * ((0.86 + 0.14 * oc) * (0.3 + 0.7 * depth) * side * lip)[:, None]
    save_img(m.img(col), 'skin/mouth.webp', 90)
