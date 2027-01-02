"""Skin, eye and mouth textures in the GNM UV layout."""
import functools, glob, os
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, mh, lids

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


@functools.lru_cache(None)
def mh_head():
    """Outer surface of the MakeHuman head: vertices, triangles, uvs."""
    M = mh.base(); MV = M.v * 0.1; eye = M.joint(MV, 'l-eye')
    inner = sample(load_img(f'{mh.DATA}/textures/mpfb_inside-mouth.jpg', 'L'), M.TUV.mean(1)) > 0.3
    k = (MV[M.T][:, :, 1] > eye[1] - 0.3).all(1) & ~inner
    return MV, M.T[k], M.TUV[k]


@functools.lru_cache(None)
def mh_points():
    """For every head vertex, the matching point on the MakeHuman base mesh (metres), and how well it is known."""
    def make():
        H = gnm.head(); MV, MT, MU = mh_head()
        t = np.load(f'{SRC}/truegaze/assets/skin_transfer.npz'); uv, ok = t['uv'].astype(float), t['valid'].astype(bool)
        flat = np.concatenate([MU.reshape(-1, 2), np.zeros((len(MU) * 3, 1))], 1)
        S2 = Surface(flat, np.arange(len(flat)).reshape(-1, 3))
        ti, bw, d = S2.closest(np.c_[uv, np.zeros(len(uv))], k=12)
        X = (MV[MT[ti]] * bw[..., None]).sum(1)
        ext = H.g('skin_exterior'); good = ok & (d < 1e-3) & ext
        # carry the offset between the two heads across the gaps
        A = H.V[good]; B = X[good]; ca, cb = A.mean(0), B.mean(0)
        U, s, Wt = np.linalg.svd((B - cb).T @ (A - ca)); R = U @ Wt; sc = s.sum() / ((A - ca) ** 2).sum()
        X0 = (H.V - ca) @ R.T * sc + cb
        D = np.where(good[:, None], X - X0, 0)
        w = good * 1.0
        # distrust points that disagree with their neighbours
        for _ in range(2):
            Ds = lids.diffuse(D, w, np.zeros(len(w)), 4.0)
            w = (good & (np.linalg.norm(D - Ds, axis=1) < 0.004)) * 1.0
        mouth = np.linalg.norm((H.V - [0, 0.232, 0.13]) / [0.034, 0.016, 0.04], axis=1)
        w = w * ss(0.8, 1.2, mouth)  # the fit is ragged around the lips; the outline match below replaces it
        X = X0 + lids.diffuse(D, w, np.zeros(len(w)), 1.5)
        # line the outlines of the lips up
        lm = load_img(f'{mh.DATA}/textures/mpfb_lips.jpg', 'L')
        rng = np.random.default_rng(0); r = rng.random((len(MT), 12, 2)); r[r.sum(2) > 1] = 1 - r[r.sum(2) > 1]
        bb = np.concatenate([r, 1 - r.sum(2, keepdims=True)], 2)
        su = (MU[:, None] * bb[..., None]).sum(2).reshape(-1, 2); sp = (MV[MT][:, None] * bb[..., None]).sum(2).reshape(-1, 3)
        A = sp[sample(lm, su) > 0.5]
        gl = H.g('upper_lip', 'lower_lip') & ext; B = X[gl]
        xs = np.linspace(-1, 1, 21)
        def outline(Q):
            hw = np.abs(Q[:, 0]).max(); top, bot = [], []
            for x in xs * hw * 0.97:
                s = Q[np.abs(Q[:, 0] - x) < 0.0025, 1]
                top.append(np.percentile(s, 97) if len(s) else np.nan); bot.append(np.percentile(s, 3) if len(s) else np.nan)
            return hw, np.array(top), np.array(bot)
        ha, ta, ba = outline(A); hb_, tb, bb2 = outline(B)
        u = np.clip(X[:, 0] / hb_, -1, 1)
        t0, b0, t1, b1 = (np.interp(u, xs, a) for a in (tb, bb2, ta, ba))
        c0, c1 = (t0 + b0) / 2, (t1 + b1) / 2
        y = X[:, 1]
        f = np.where(y > c0, (y - c0) / np.maximum(t0 - c0, 1e-3), (y - c0) / np.maximum(c0 - b0, 1e-3))
        f = np.clip(f, -1, 1)
        dy = np.where(f > 0, c1 + f * (t1 - c1), c1 + f * (c1 - b1)) - np.where(f > 0, c0 + f * (t0 - c0), c0 + f * (c0 - b0))
        fix = np.stack([X[:, 0] * (ha / hb_ - 1) * (np.abs(X[:, 0]) < hb_ * 1.2), dy, 0 * y], 1)
        near = (np.linalg.norm((H.V - [0, 0.232, 0.13]) / [0.05, 0.03, 0.05], axis=1))
        return X + lids.diffuse(fix, gl * 2.0, ss(0.8, 1.3, near) * 5, 4.0), np.maximum(w, (mouth < 1.3) * ext)
    return cached('mhpoints4', make)


@functools.lru_cache(None)
def transfer(n=N):
    """MakeHuman UV for every head texel, and confidence. Looked up through 3D so cuts in either layout leave no gaps."""
    def make():
        H = gnm.head(); m = hmap(n); MV, MT, MU = mh_head()
        X, w = mh_points()
        S = Surface(MV, MT)
        P = m.get(X, m.ST)
        ti, bw, d = S.closest(P, k=24)
        uv = (MU[ti] * bw[..., None]).sum(1)
        conf = m.img(m.get(smooth(w, faces.head_adj(), 3), m.ST) * ss(0.012, 0.004, d))
        return m.img(uv).astype(np.float32), blur(conf, n / 300).astype(np.float32)
    return cached(f'transfer7_{n}', make)


def pull(img, n=N):
    uv, conf = transfer(n)
    return sample(img, uv.reshape(-1, 2)).reshape((n, n) + img.shape[2:])


def mh_skin(name):
    d = glob.glob(f'{mh.SYS}/skins/{name}') + glob.glob(f'{SRC}/skins0*/skins/{name}')
    for line in open(glob.glob(d[0] + '/*.mhmat')[0], errors='ignore'):
        t = line.split()
        if len(t) > 1 and t[0] == 'diffuseTexture': return f'{d[0]}/{t[1]}'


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
BROW_BOX = (-0.07, 0.300, 0.07, 0.335)


def brow_strip(thick=1.0, arch=1.0, length=1.0, lift=0.0, tilt=0.0, density=1.0, seed=1, inner=0.0, peak=0.65, bushy=0.0, W=2048, H=512):
    rng = np.random.default_rng(seed); c = Canvas(W, BROW_BOX, H); strokes = []
    soft = np.zeros_like(c.a)
    def centre(u):
        x = 0.0125 + inner + 0.044 * length * u
        rise = np.where(u < peak, np.sin(np.pi / 2 * np.minimum(u / peak, 1)), 1 - (np.maximum(u - peak, 0) / (1 - peak)) ** 1.5 * 1.5)
        y = 0.3165 + lift + 0.0042 * arch * rise + tilt * (u - 0.3)
        return x, y
    def half(u): return 0.0040 * thick * (1 - 0.72 * u ** 1.6) * (0.8 + 0.2 * ss(0, 0.2, u))
    for sg in (1, -1):
        n = int(900 * density)
        u = rng.random(n) ** 1.05
        w = np.clip(rng.normal(0, 0.55 + 0.3 * bushy, n), -1.4, 1.4)
        x, y = centre(u); y = y + w * half(u)
        grow = np.radians(75 - 65 * np.clip(u / 0.28, 0, 1) ** 0.8 - 28 * w - 18 * u + rng.normal(0, 7 + 10 * bushy, n))
        L = 0.0068 * (0.75 + 0.4 * np.sin(np.pi * u) - 0.25 * u) * rng.uniform(0.6, 1.2, n) * (1 + 0.3 * bushy)
        t = np.linspace(0, 1, 6)
        for i in range(n):
            a = grow[i] - 0.3 * t
            px = x[i] + np.cumsum(np.cos(a)) * L[i] / 6 - np.cos(grow[i]) * L[i] * 0.3
            py = y[i] + np.cumsum(np.sin(a)) * L[i] / 6 - np.sin(grow[i]) * L[i] * 0.3
            strokes.append((np.stack([sg * px, py], 1), rng.uniform(0.3, 0.75) * (0.35 + 0.65 * ss(0, 0.15, u[i]))))
        uu = np.linspace(0, 1, 40); cx, cy = centre(uu); hh = half(uu) * 0.85
        poly = np.concatenate([np.stack([sg * cx, cy + hh], 1), np.stack([sg * cx, cy - hh], 1)[::-1]])
        cv2.fillPoly(soft, [c.px(poly).astype(np.int32)], 1.0)
    c.strokes(strokes, 1.6, 0.9)
    xx = np.abs((np.arange(W) + 0.5) / W * 0.14 - 0.07)
    fade = ss(0.010 + inner, 0.022 + inner, xx)[None]
    a = np.clip(c.a * 1.0 + blur(soft, 16) * 0.45 * min(density, 1.2) * fade, 0, 1)
    return cv2.resize(a.astype(np.float32), (W // 2, H // 2), interpolation=cv2.INTER_AREA)


BROWS = [  # keep in sync with BROWS in cast/roster.js
    dict(thick=1.15, arch=0.7, seed=1),                                   # 0 straight
    dict(thick=0.95, arch=0.95, lift=0.0005, tilt=0.0015, seed=2, peak=0.66, length=1.03, density=1.15),  # 1 arched
    dict(thick=1.5, arch=0.7, length=1.05, lift=-0.001, tilt=-0.001, density=1.3, seed=3, inner=-0.002),  # 2 heavy
    dict(thick=1.1, arch=0.8, tilt=-0.0025, lift=-0.0005, seed=4, inner=-0.001, density=1.1),  # 3 stern
    dict(thick=1.0, arch=1.1, lift=0.001, seed=5, density=1.05),          # 4 soft full
    dict(thick=0.6, arch=1.5, lift=0.002, tilt=0.003, seed=6, peak=0.7, inner=0.002),  # 5 thin high
    dict(thick=1.35, arch=0.8, length=1.05, density=1.1, seed=7, bushy=1.0, tilt=-0.002),  # 6 bushy
    dict(thick=0.95, arch=0.8, length=0.95, density=0.6, seed=8, lift=0.001),  # 7 sparse
]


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


# ------------------------------------------------------------------ albedo
SKINS = {
    # name: (makehuman skin, target tone, age)
    'm_fair': ('young_caucasian_male', '#c29a86', 0),
    'm_fair2': ('young_caucasian_male2', '#bf9682', 0),
    'm_olive': ('young_asian_male', '#bb9376', 0),
    'm_tan': ('toigo_light_skin_male_bronze', '#a87e64', 0.1),
    'm_mid': ('middleage_caucasian_male', '#bb927c', 0.5),
    'm_mid2': ('middleage_asian_male', '#b48a6e', 0.5),
    'm_old': ('old_caucasian_male', '#bc9482', 1),
    'm_dark': ('young_african_male', '#7a5440', 0),
    'm_dark2': ('mindfront_skin_male_african_middleage', '#74503c', 0.4),
    'm_darkold': ('old_african_male', '#6e4c3c', 1),
    'f_fair': ('young_caucasian_female', '#c9a08e', 0),
    'f_fair2': ('onlytheghosts_young_eurasian_female', '#c8a08a', 0),
    'f_olive': ('young_asian_female', '#c29a80', 0),
    'f_tan': ('callharvey3d_midtoned_female', '#a67c62', 0),
    'f_mid': ('middleage_caucasian_female', '#c29984', 0.5),
    'f_old': ('old_caucasian_female', '#c49c8c', 1),
    'f_dark': ('young_african_female', '#805846', 0),
    'f_dark2': ('middleage_african_female', '#7c5644', 0.5),
    'f_darkold': ('old_african_female', '#765444', 1),
    'c_fair': ('young_caucasian_female', '#d0a894', -1),
    'c_tan': ('young_asian_female', '#b88c6c', -1),
}
# The one source with true pore-level texture; its fine grain serves every skin.
GRAIN_SRC = 'mindfront_skin_male_african_middleage'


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
    _, conf = transfer(n); conf = conf.astype(float)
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
    # texels where the transfer stretches the photo
    uv, _ = transfer(n)
    du = np.linalg.norm(np.gradient(uv.astype(float), axis=1), axis=-1) + np.linalg.norm(np.gradient(uv.astype(float), axis=0), axis=-1)
    ref = np.median(du[(F['face'] > 0.9)])
    even = blur(ss(0.35, 0.6, du / ref) * ss(3.0, 1.8, du / ref), 4)
    # photos carry hair at the temples and sideburns
    th = np.arctan2(x, z - 0.02)
    clear = ss(0.004, 0.018, -hairline(P) - 0.012 * ss(0.4, 0.8, th)) * (1 - ss(0.68, 0.95, th) * ss(0.27, 0.31, y)) * (1 - ss(0.95, 1.25, th) * ss(0.25, 0.28, y))
    base = np.clip(conf * 1.5, 0, 1) * ext * clear * (1 - nost) * (1 - np.clip(F['ears'] * 2, 0, 1)) * ss(0.12, 0.17, y)
    C['trust'] = np.clip(base * even * ss(0.006, 0.016, dedge) * (1 - browz) * (1 - lipz), 0, 1)
    C['trust_fine'] = np.clip(base * even * ss(0.003, 0.008, dedge) * (1 - 0.8 * browz) * (1 - lipz), 0, 1)
    C['lipz'] = lipz
    # fine synthetic skin grain for places the photo does not cover
    C['grain'] = 0.5 * grain(n, 11, 1.0) + 0.35 * grain(n, 12, 2.5) + 0.3 * grain(n, 13, 6)
    C['pores'] = -np.clip(grain(n, 14, 0.9) - 0.6, 0, None)
    C['porez'] = (0.35 + 0.65 * np.clip(C['z_nose'] * 1.2 + C['z_cheek'] + 0.4 * C['z_fore'] + 0.4 * C['z_chin'], 0, 1)) * ext * (1 - C['lips']) * ss(0.004, 0.012, dedge)
    return C


@functools.lru_cache(None)
def photo(src, n=N): return pull(load_img(mh_skin(src)), n).astype(float)


@functools.lru_cache(None)
def skin_grain(n=N):
    """Fine luminance texture of real skin, unit deviation, with creases and stubble held down."""
    C = common(n); w = C['trust_fine']
    l = np.log(lum(photo(GRAIN_SRC, n)) + 0.03)
    hf = l - mblur(l, np.maximum(w, 0.02), 3.0)
    sd = np.sqrt(mblur(hf * hf, np.maximum(w, 0.02), 20)) + 0.01
    g = soft_clip(hf / sd, 2.0)
    # the source carries stubble and crow's feet, which young faces should not inherit
    F = fields(n)
    w = w * (1 - 0.85 * np.clip(C['z_jaw'] * 1.5 + C['z_mouth'], 0, 1)) * ss(0.012, 0.024, np.minimum(F['dup'], F['dlo']))
    return lerp(C['grain'] * 1.2, g, w)


def photo_layers(src, n=N):
    """A photo skin as relative deviation from its own mean: broad tone, mid and fine detail, gaps filled."""
    C = common(n); w = C['trust']
    pic = photo(src, n)
    ref = ((C['z_cheek'] > 0.4) | (C['z_fore'] > 0.5)) & (w > 0.8)
    cur = np.median(pic[ref], 0)
    rel = np.clip(np.log(np.maximum(pic, 0.02) / cur), -0.8, 0.5)
    mid = mblur(rel, w, 6)
    broad = mblur(rel, w, 40)
    far = mblur(rel, w, 120)
    cover = np.clip(blur(w, 40) * 3, 0, 1)[..., None]
    broad = lerp(far, broad, cover) * np.clip(blur(w, 120) * 4, 0, 1)[..., None]
    return broad, (mid - broad) * w[..., None], (rel - mid) * w[..., None]


def albedo(name, n=N):
    src, tone, age = SKINS[name]
    F = fields(n); C = common(n)
    P = F['P'].astype(float); kid = age < 0; age = max(age, 0)
    fem = name.startswith('f')
    tone = hexc(tone); deep = float(ss(0.62, 0.38, tone.mean()))
    rng = np.random.default_rng(sum(ord(c) * 31 ** i for i, c in enumerate(name)) % 2 ** 32)
    def nz(i):
        a = rng.uniform(0, 6.283); return (np.cos(a) * C['sn'][2 * i] + np.sin(a) * C['sn'][2 * i + 1]).astype(float)
    n0, n1, n2, n3 = nz(0), nz(1), nz(2), nz(1)
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = 1 - F['inside'].astype(float); lips = C['lips']
    flat = np.ones((n, n, 3)) * tone

    # ---- what the photo contributes
    broad, mid, fine = photo_layers(src, n)
    def split(a):
        l = lum(a)[..., None]; return l, a - l
    bl, bc = split(broad); ml, mc = split(mid); fl, fc = split(fine)
    young = 0.3 if kid else 1.0
    # keep warmth the photo has, drop the grey and dark patches painted into it
    bc = np.where(bc * [1, 0, -1] < 0, bc * 0.35, bc)
    bl = np.where(bl < 0, bl * 0.5, bl * 0.8)
    km = (0.25 + 0.5 * age) * (0.7 if fem else 1.0) * young
    own = src == GRAIN_SRC
    if own: km *= 0.6  # this source is blotchier than the others
    dev = 0.5 * young * (soft_clip(bl, 0.1) + soft_clip(bc, 0.08))
    dev = dev + km * (soft_clip(ml, 0.1) + soft_clip(mc, 0.05) * 0.5)
    fk = 0.6
    if own:  # keep the grain of this skin, ease its stubble and the creases by the eyes
        fk = (0.6 * (1 - 0.55 * np.clip(C['z_jaw'] * 1.5 + C['z_mouth'], 0, 1)) * (0.4 + 0.6 * ss(0.008, 0.02, np.minimum(F['dup'], F['dlo']))))[..., None]
        dev = dev - 0.6 * km * (soft_clip(ml, 0.1)) * np.clip(C['z_jaw'] * 1.5 + C['z_mouth'], 0, 1)[..., None]
    dev = dev + fk * young * (soft_clip(fl, 0.1) + soft_clip(fc, 0.05) * 0.4)
    if not own:
        g = skin_grain(n)
        if rng.random() < 0.5: g = g[:, ::-1]
        dev = dev + (g * (0.006 if kid else (0.010 if fem else 0.015) + 0.008 * age) * (0.4 + 0.6 * C['porez']))[..., None]
    col = flat * np.exp(dev)

    # ---- colour zones
    k = (1 - 0.55 * deep) * (0.8 if kid else 1.0)
    def tint(mask, rgb, s=1.0):
        nonlocal col; col = col * (1 + (mask * s)[..., None] * np.array(rgb))
    RED = [0.04, -0.08, -0.08]
    tint(C['z_cheek'] * np.clip(0.9 + 0.12 * n1, 0.6, 1.2), RED, k * (0.8 if fem else 0.65))
    tint(C['z_nose'], RED, k * (0.6 if fem else 0.85))
    tint(C['z_chin'], RED, k * 0.45)
    tint(C['z_ear'], RED, k * 0.9)
    tint(C['z_mouth'], RED, k * 0.35)
    tint(n1, RED, k * 0.07); tint(n2, RED, k * 0.06)
    tint(C['z_fore'], [0.01, 0.0, -0.04], k)
    tint(C['z_temple'], [-0.03, -0.01, 0.0], k)
    if not fem and not kid: tint(C['z_jaw'] * (1 - lips), [-0.05, -0.035, -0.02], 0.7 * (1 - 0.5 * deep))
    if deep > 0: tint(C['z_mouth'] + 0.4 * C['z_socket'], [-0.05, -0.06, -0.06], deep)
    tint(n0, [1, 1, 1], 0.008); tint(n3, [1, 1, 1], 0.006); tint(n2, [1, 1, 1], 0.006)
    if not kid:  # a few faint spots
        sp = ss(2.6 - 0.4 * age, 3.2, C['spots'] * (1 if rng.random() < 0.5 else -1)) * C['face'] * (1 - lips) * ss(0.01, 0.02, np.minimum(F['dup'], F['dlo']))
        tint(sp, [-0.05, -0.09, -0.11], 0.6 + 0.8 * age)
        # small imperfections: scattered freckles over nose and cheeks, a mole or two, faint redness
        clearz = C['face'] * (1 - C['lipz']) * ss(0.012, 0.022, np.minimum(F['dup'], F['dlo']))
        fr = C['freck'] if rng.random() < 0.5 else C['freck'][:, ::-1]
        freck = fr * np.clip(C['z_nose'] + C['z_cheek'] * 1.2, 0, 1) * clearz * (0.3 + 0.7 * rng.random()) * (1 - deep)
        tint(freck, [-0.03, -0.07, -0.09], 0.8)
        for _ in range(int(rng.integers(1, 4))):
            c = np.array([rng.uniform(-0.055, 0.055), rng.uniform(0.21, 0.35), 0.0])
            r = rng.uniform(0.0007, 0.0014)
            d2 = ((P[..., :2] - c[:2]) ** 2).sum(-1) / (r * r)
            tint(np.exp(-d2) * clearz * ss(0.07, 0.09, z), [-0.10, -0.14, -0.15], rng.uniform(0.5, 1.0))
        tint(ss(1.6, 2.6, n2) * clearz, RED, k * 0.25)

    # ---- around the eyes: thin skin, slightly warmer on the lid and cooler beneath
    e = (0.4 if kid else 1.0) * (1 - 0.4 * deep)
    tint(C['z_socket'], [-0.04, -0.06, -0.05], e)
    tint(C['z_lid'], [0.0, -0.05, -0.04], e)
    tint(C['z_under'], [-0.05, -0.06, -0.035], e * (1 + 0.6 * age))
    tint(C['z_inner'], [-0.04, -0.05, -0.04], e)

    # ---- lips
    lipc = tone * (np.array([0.90, 0.64, 0.66]) if fem else np.array([0.90, 0.71, 0.71]))
    if kid: lipc = tone * np.array([0.92, 0.70, 0.71])
    lipc = lerp(lipc, tone * np.array([0.95, 0.78, 0.84]), deep)
    seam = 0.2322 - 0.0016 * (x / 0.025) ** 2
    inner = np.exp(-((y - seam) / 0.0025) ** 2)
    upper = ss(seam - 0.001, seam + 0.001, y)
    core = blur(lips, 6)  # colour thins toward the border
    # fine vertical creasing, irregular
    st = lip_lines(n)
    pl = np.log(lum(photo(src, n)) + 0.03); lw = (lips > 0.5).astype(float)
    pd = soft_clip(pl - mblur(pl, lw, 10), 0.15) * lw * (0 if own else 0.5)
    lc = lipc * (1 + 0.035 * st - 0.16 * inner + 0.025 * n1 - 0.05 * upper + pd)[..., None]
    lc = lc * (1 + (1 - upper)[..., None] * (1 - inner)[..., None] * np.array([0.03, 0.0, 0.0]))
    lc = lc * (1 - 0.12 * ss(0.014, 0.026, x))[..., None]
    soft = np.clip(blur(lips, 1.5 if fem else 2.2) * (0.6 + 0.55 * core), 0, 1)
    col = lerp(col, lc, (soft * (0.85 if fem else 0.75))[..., None])

    # ---- lash line, waterline, inner corner
    along = ss(0.002, 0.009, F['dcorner'])
    isup = ss(-0.001, 0.001, F['dlo'] - F['dup'])
    lash = ss(0.0048, 0.0018, F['dup']) * ext * along * isup
    lash2 = np.exp(-((F['dlo'] - 0.0024) / 0.0012) ** 2) * ext * along * (1 - isup)
    dark = tone * np.array([0.32, 0.25, 0.24])
    col = lerp(col, dark, np.clip((0.75 if fem else 0.55) * lash + 0.15 * lash2, 0, 1)[..., None])
    wet = lerp(tone, np.array([0.70, 0.42, 0.39]) * (0.6 + 0.45 * tone.mean()), 0.55)
    water = np.exp(-(F['dlo'] / 0.0014) ** 2) * (1 - isup)
    col = lerp(col, wet, (np.clip(water, 0, 1) * 0.55)[..., None])
    car = np.exp(-(F['dcorner'] / 0.003) ** 2)
    col = lerp(col, wet * 0.92, (car * 0.5)[..., None])
    col = lerp(col, wet * 0.7, (F['socket'] * 0.9)[..., None])
    col = lerp(col, np.array([0.30, 0.10, 0.09]), F['sock'][..., None])
    col = col * (1 - 0.5 * C['nostril'][..., None])
    col = lerp(flat, col, ss(0.0, 0.035, F['dneck'])[..., None])
    return np.clip(col, 0, 1), tone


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


def wrinkle_canvas(seed=5):
    """Forehead lines; crow's feet and lines under the eye; frown lines and the fold beside the mouth."""
    rng = np.random.default_rng(seed); out = []
    c = Canvas()
    for i in range(4):
        y0 = 0.334 + i * 0.0075 + rng.normal(0, 0.0008); x = -0.046 + rng.uniform(0, 0.01) + i * 0.003
        while x < 0.03:
            L = rng.uniform(0.02, 0.045); xs = np.linspace(x, min(x + L, 0.048 - i * 0.004), 20)
            ys = y0 + 0.0025 * np.exp(-((np.abs(xs) - 0.028) / 0.014) ** 2) + 0.0006 * np.sin(xs * 220 + i * 2)
            tapered(c, np.stack([xs, ys], 1), rng.uniform(0.6, 1.0) * (1 - 0.12 * i), 5); x += L + rng.uniform(-0.004, 0.008)
    out.append(blur(c.a, 6))
    c = Canvas()
    for sg in (1, -1):
        o = np.array([0.046, 0.2995])
        for a in np.radians(np.linspace(-48, 30, 5) + rng.normal(0, 5, 5)):
            d = np.array([np.cos(a), np.sin(a)]); L = rng.uniform(0.009, 0.015)
            p = bez(o + d * 0.003, o + d * (0.003 + L * 0.5) + [0, 0.0008], o + d * (0.003 + L)); p[:, 0] *= sg
            tapered(c, p, rng.uniform(0.5, 0.9), 4)
        for k, dy in enumerate((0.0, 0.0035)):
            p = bez([0.022, 0.2935 - dy], [0.032, 0.2895 - dy], [0.043, 0.2935 - dy]); p[:, 0] *= sg
            tapered(c, p, 0.7 - 0.25 * k, 4)
    out.append(blur(c.a, 5))
    c = Canvas()
    for sg in (1, -1):
        for pts, v, w in ((bez([0.0195, 0.264], [0.031, 0.246], [0.0325, 0.222]), 1.0, 9),
                          (bez([0.0055, 0.311], [0.0075, 0.318], [0.007, 0.326]), 0.8, 5),
                          (bez([0.0265, 0.229], [0.030, 0.220], [0.029, 0.210]), 0.45, 6)):
            pts = pts * [sg, 1]; tapered(c, pts, v, w)
    tapered(c, bez([-0.007, 0.306], [0, 0.3045], [0.007, 0.306]), 0.5, 4)
    out.append(blur(c.a, 9))
    res = []
    for a in out:
        cc = Canvas(); cc.a = (a / a.max()).astype(np.float32); res.append(cc.uv())
    return res


def save4(chans, path, q=88, size=None, lossless=False):
    """Four channels as colour stacked over a grey mask, immune to premultiplied alpha."""
    a = np.stack([np.broadcast_to(c, np.shape(chans[0])) for c in chans], -1).astype(float)
    if size: a = cv2.resize(a.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    save_img(np.concatenate([a[..., :3], np.repeat(a[..., 3:], 3, -1)], 0), path, q, lossless=lossless)


def shared_maps(n=N):
    """Layers of the shared head array, in the order cast/textures.js loads them."""
    F = fields(n); C = common(n); P = F['P'].astype(float); m = hmap(n); H = gnm.head()
    ext = 1 - F['inside'].astype(float); lips = C['lips']
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    dedge = np.minimum(F['dup'], F['dlo'])
    # --- relief: gentle, from a photo's fine detail; pores live in the tiled detail map
    _, mid, fine = photo_layers('middleage_caucasian_male', n)
    wr = wrinkle_canvas()
    lipst = lip_lines(n) * lips
    lidz = ss(0.003, 0.010, dedge)
    # the crease of the upper lid
    crease = np.exp(-((F['dup'] - 0.0065) / 0.0012) ** 2) * (F['dup'] < F['dlo']) * ss(0.004, 0.012, F['dcorner']) * ss(0.0, 0.006, F['dout']) * ext
    calm = 1 - 0.7 * np.clip(C['z_socket'] * 1.5 + C['z_nose'] + C['z_mouth'], 0, 1)
    h = (np.clip(lum(fine), -0.1, 0.1) * 1.2 + np.clip(lum(mid), -0.08, 0.08) * 0.5) * calm + skin_grain(n) * 0.035 * (0.4 + 0.6 * C['porez'])
    # sparse shallow pits and fine crosshatching, the small flaws of real skin
    pits = -ss(2.3, 3.2, grain(n, 31, 1.3)) * C['porez']
    h = h * (1 - lips) * lidz + lipst * 0.3 - wr[2] * 0.2 - crease * 0.4 + C['sn'][4] * 0.025 + pits * 0.12
    h = h * ss(0.0, 0.03, F['dneck']) * ext
    nrm = height_to_normal(h, 1.0)
    # --- ao, roughness, subsurface, micro detail
    ao = np.clip(1 - (1 - F['wide']) * 2.2, 0.2, 1) * np.clip(F['ao'], 0, 1) ** 0.7
    ao = ao * (1 - 0.12 * C['z_socket'])
    ao = lerp(ao, 0.25, F['sock'])
    neck = ss(0.0, 0.04, F['dneck'])
    ao = lerp(0.85, ao, neck)
    water = np.exp(-(F['dlo'] / 0.0012) ** 2) * 0.7
    tzone = np.clip(0.9 * C['z_nose'] + 0.5 * blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * C['z_fore'] + 0.4 * C['z_chin'] + 0.3 * blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
    rough = 0.58 - 0.10 * tzone - 0.14 * lips + 0.03 * C['z_under'] + 0.012 * C['sn'][3] + 0.012 * C['sn'][5] + 0.015 * C['grain']
    rough = lerp(rough, 0.25, np.maximum(water, F['socket']))
    # scattering: 0 inside the head, 0.4..0.6 how freely light spreads under the skin, 0.6..1 how thin the flesh is
    sss = np.clip(0.5 * F['ears'] + 0.6 * F['nose'] + 0.5 * lips + 0.4 * C['z_cheek'], 0, 1)
    thin = thin_skin(n)
    sss = np.where(thin > 0.02, 0.6 + 0.4 * thin, 0.4 + 0.2 * sss) * ext
    # baked keys, stored over 0..2.4; they fade to neutral toward the neck
    kl, kr, kt = [np.clip(lerp(1.0, k, ss(0.15, 0.2, y) * neck) * ext + (1 - ext) * 0.5, 0, 2.4) / 2.4 for k in key_light(n)]
    # lossless: lossy coding mixes these unrelated channels and leaves blotches in the baked light
    save4([ao, np.clip(rough, 0.1, 1), sss, kt], 'skin/h0.webp', 100, lossless=True)
    save4([nrm[..., 0], nrm[..., 1], kl, kr], 'skin/h1.webp', 100, lossless=True)
    # --- grooming
    st = strand_noise(n, 3, 4, 0.5, 0.1); st2 = strand_noise(n, 4, 3, 0.6, -0.3)
    wob = C['nz'][4] * 0.012
    scalp = ss(-0.004, 0.010, hairline(P) + wob) * (1 - F['ears'])
    full, goat, mus = beard_fields(P + (C['nz'][4] * 0.006)[..., None] * [0, 1, 0], F, lips)
    tex = 0.5 + 0.5 * np.maximum(st, st2)
    coarse = np.clip(0.5 + 0.5 * grain(n, 21, 1.2), 0, 1)
    save4([scalp * (0.72 + 0.28 * st), full * tex, goat * (0.55 + 0.45 * np.maximum(st, coarse * 0.8)), mus * (0.6 + 0.4 * np.maximum(st, coarse * 0.8))], 'skin/h2.webp')
    # --- makeup
    along = ss(0.001, 0.008, F['dcorner'])
    liner = np.clip(ss(0.006, 0.0025, F['dup']) * (F['dup'] < F['dlo']) + 0.35 * np.exp(-((F['dlo'] - 0.0022) / 0.0014) ** 2) * ss(0.008, 0.02, F['dcorner']), 0, 1) * ext * along
    shadow = np.clip(np.exp(-(F['dup'] / 0.010) ** 2) * (F['dup'] < F['dlo'] + 0.003) + 0.25 * np.exp(-(F['dlo'] / 0.005) ** 2), 0, 1) * ext * ss(0.014, 0.024, x)
    shadow = blur(shadow, 3)
    rec = ss(-0.004, 0.012, hairline(P, recede=0.03) + wob) * (1 - F['ears'])
    save4([lips, liner, shadow, rec * (0.72 + 0.28 * st)], 'skin/h3.webp')
    # male-pattern baldness: a horseshoe around the back and sides
    th = np.arctan2(x, z - 0.02)
    crown = np.interp(th, [0, 0.8, 1.1, 1.5, 2.2, 3.15], [0.5, 0.5, 0.345, 0.352, 0.350, 0.345])
    shoe = ss(-0.004, 0.010, hairline(P) + wob) * ss(0.012, -0.012, y - crown + wob * 2) * (1 - F['ears'])
    save4([wr[0], wr[1], wr[2], shoe * (0.75 + 0.25 * st)], 'skin/h4.webp')
    # --- brows: eight styles in two rows of four channels
    B = np.zeros((1024, 1024, 4))
    for i, b in enumerate(BROWS):
        r = (i // 4) * 256; B[r:r + 256, :, i % 4] = brow_strip(**b)
    save4([B[..., i] for i in range(4)], 'skin/h5.webp', 90)


def pore_tile(n=256):
    """Tileable micro skin: R,G normal, B fine mottling, A stubble dots."""
    rng = np.random.default_rng(3)
    d1, d2, i1 = worley2(n, 28, 3)
    e1, e2, _ = worley2(n, 12, 4)
    var = rng.uniform(0.3, 1.0, i1.max() + 1)[i1]
    pores = -np.exp(-(d1 / 0.2) ** 2) * var
    crease = -np.exp(-((e2 - e1) / 0.07) ** 2) * 0.22 * fbm2(n, 6, 2, 8)
    h = ndimage.gaussian_filter(pores + crease + (fbm2(n, 16, 3, 5) - 0.5) * 0.6, 0.9, mode='wrap')
    nr = height_to_normal(h, 1.4, True)
    dots = (rng.random((n, n)) < 0.04).astype(np.float32)
    k = np.zeros((7, 7), np.float32); cv2.line(k, (3, 1), (3, 5), 1.0, 1)
    dots = np.clip(ndimage.convolve(dots, k, mode='wrap'), 0, 1)
    save4([nr[..., 0], nr[..., 1], fbm2(n, 6, 4, 9), dots], 'skin/pores.webp', 90)


def eye_tex(n=512):
    """R = iris shading (0.5 is neutral), G = share of the inner iris colour, B = veins of the sclera.
    The shader colours it. Iris edge at r=0.25, pupil at 0.34 of that; the sclera fills the rest."""
    S = n * 2; rng = np.random.default_rng(4)
    c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r, th = np.hypot(u, v), np.arctan2(v, u)
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1); bend = 0.0
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        return ndimage.map_coordinates(g, [t * (nr - 1), ((th + bend + np.pi) / (2 * np.pi) % 1) * nt], order=1, mode='nearest')
    bend = 0.02 * polar(10, 40, 1.5, 2.5)
    wav = polar(4, 90, 0, 3.0); jag = polar(3, 150, 0, 1.0)
    inner = 1 - ss(0.18, 0.38, t + 0.09 * jag + 0.04 * wav)
    ropes = polar(30, 320, 6, 1.0); fib = 0.6 * ropes + 0.4 * polar(60, 800, 10, 0.9)
    crypts = ss(0.1, 0.9, -ropes) * ss(0.1, 1.0, polar(20, 90, 1.2, 1.2)) * ss(0.2, 0.38, t) * (1 - ss(0.55, 0.8, t))
    coll = np.exp(-((t - 0.30 - 0.05 * wav) / 0.04) ** 2)
    furrows = sum(np.exp(-((t - q - 0.02 * wav) / 0.02) ** 2) for q in (0.62, 0.76, 0.88))
    ruff = 1 - 0.6 * (1 - ss(0.0, 0.06, t))
    shade = (1 + 0.3 * fib) * (1 - 0.4 * crypts) * (1 + 0.15 * coll) * (1 - 0.1 * furrows) * ruff * (1 - 0.6 * ss(0.72, 1.0, t))
    shade = np.clip(shade, 0.05, 2.0) * 0.5
    veins = np.zeros((S, S), np.float32)
    for _ in range(70):
        walkers = [(rng.choice([0, np.pi]) + rng.normal(0, 0.8), 0.5, rng.choice([1.0, 0.5, 0.5, 0.3]))]
        stop = IR + rng.uniform(0.03, 0.13)
        while walkers:
            a, rad, w = walkers.pop(); turn = 0.0
            while rad > stop:
                turn = 0.97 * turn + rng.normal(0, 0.0004); a += turn; rad -= 0.0008
                veins[int((0.5 - rad * np.sin(a)) * S) % S, int((0.5 + rad * np.cos(a)) * S) % S] += w
                if rng.random() < 0.004 and w > 0.4: walkers.append((a + rng.choice([-1, 1]) * 0.05, rad, w * 0.6))
    halo = blur(veins, 5); core = blur(veins, 1.2)
    veins = np.clip(core / np.quantile(core[core > 0], 0.97), 0, 1) * 0.75 + np.clip(halo / np.quantile(halo, 0.99), 0, 1) * 0.35
    veins = np.clip(veins, 0, 1) * ss(IR, IR + 0.08, r)
    img = np.stack([shade, inner, veins], -1).astype(np.float32)
    save_img(cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA), 'skin/eye.webp', 92)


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


def _one(name):
    col, tone = albedo(name)
    save_img(col, f'skin/{name}.webp', 96)
    return name


def build(only=None):
    for name in (only or SKINS): _one(name)


def noise_tex(n=256):
    c1, _, _ = worley2(n, 12, 9)
    save_img(np.stack([fbm2(n, 4, 5, 1), fbm2(n, 8, 4, 7), np.clip(1 - c1 * 1.3, 0, 1)], -1), 'fx/noise.png')


# ------------------------------------------------------------------ body skin
@functools.lru_cache(None)
def bfields(n=N):
    def make():
        from body import body, corr
        b = body(); B = b.B; c = corr()
        k = ~B.faces(b.ishead, b.skinT); T, UV = b.skinT[k], b.skinUV[k]
        src, uv, TT = split_uv(T, UV); m = UVMap(uv, TT, n)
        # per-texel MakeHuman uv: use the uv of the nearest corner's triangle to avoid seams
        tri = T[m.tid]; w = m.b; best = tri[np.arange(len(tri)), w.argmax(1)]
        # refine: project the texel onto the registered MakeHuman surface
        P = m.get(B.V, T); Nn = vnormals(B.V, b.skinT); Nv = norm(m.get(Nn, T))
        S = Surface(c['R'], b.M.T); ti, bw, d = S.closest(P, Nv, 16)
        muv = (b.M.TUV[ti] * bw[..., None]).sum(1)
        idx = np.unique(T); ao = np.ones(len(B.V)); ao[idx] = ao_points(B.V[idx], Nn[idx], B.V, b.skinT, 48, 0.12, 1024, 0.003)
        ao = smooth(ao, b.A, 2)
        return dict(P=m.img(P).astype(np.float32), N=m.img(Nv).astype(np.float32), muv=m.img(muv).astype(np.float32), ao=ao.astype(np.float32), cov=m.cov)
    return cached(f'bfields{n}', make)


def body_maps(n=N):
    F = bfields(n); P, Nn = F['P'], F['N']
    get = lambda img: sample(img, F['muv'].reshape(-1, 2)).reshape((n, n) + img.shape[2:])
    src = load_img(mh_skin('young_caucasian_male'))
    pic = get(src).astype(float); l = lum(pic)
    mask = lambda k: get(load_img(f'{mh.DATA}/textures/mpfb_{k}.jpg', 'L'))
    hide = np.clip(blur(ndimage.maximum_filter(np.maximum(np.maximum(mask('crotch'), mask('genitals')), mask('aureolae')), 15), 8) * 2, 0, 1)
    nails = np.maximum(mask('fingernails'), mask('toenails'))
    shade = np.clip(l / np.maximum(blur(l, 40), 1e-3), 0.8, 1.15)
    shade = lerp(shade, 1.0, hide)
    red = np.clip((pic[..., 0] - pic[..., 1]) / np.maximum(l, 1e-3), 0, 1)
    red = np.clip((red - np.median(red[F['cov']])) * 5 + 0.15, 0, 1) * (1 - hide)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    pts = P.reshape(-1, 3)
    nz = (fbm3(pts, 25, 4, 5).reshape(n, n) - 0.5)
    shade = shade * (1 + nz * 0.12)
    save_img(np.stack([shade / 1.25, red, nails], -1), 'skin/body.webp', 88)
    # relief: muscle definition for the torso plus fine variation
    import shape
    from body import body
    b = body(); B = b.B
    k = ~B.faces(b.ishead, b.skinT); T, UV = b.skinT[k], b.skinUV[k]
    s2, uv, TT = split_uv(T, UV); m = UVMap(uv, TT, n)
    rel = shape.muscle_relief(B.V, vnormals(B.V, b.skinT))
    h = blur(m.bake(rel, T), 3) * 900
    h += (l - blur(l, 4)) * 10 * (1 - hide)
    h += (fbm3(pts, 120, 3, 8).reshape(n, n) - 0.5) * 1.5
    edge = blur(ndimage.binary_erosion(F['cov'], iterations=4).astype(float), 3)
    nrm = height_to_normal(h * edge, 1.0)
    save_img(nrm, 'skin/body_n.webp', 88)


def main():
    shared_maps(); pore_tile(); eye_tex(); mouth_tex(); noise_tex(); body_maps(); build()


if __name__ == '__main__':
    import sys
    from multiprocessing import Pool
    args = sys.argv[1:]
    if not args: main()
    if 'shared' in args: shared_maps(); pore_tile()
    if 'all' in args: args = ['albedo']; shared_maps(); pore_tile(); eye_tex(); mouth_tex()
    if 'body' in args: body_maps()
    if 'misc' in args: eye_tex(); mouth_tex()
    if 'mouth' in args: mouth_tex()
    names = [a for a in args if a in SKINS] or (list(SKINS) if 'albedo' in args else [])
    if names:
        common(); transfer()
        with Pool(4) as p: p.map(_one, names)
