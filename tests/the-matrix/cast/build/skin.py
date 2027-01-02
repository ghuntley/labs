"""Skin, eye and mouth textures in the GNM UV layout."""
import functools, glob, os
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, mh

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
def transfer(n=N):
    """MakeHuman UV for every head texel, and confidence."""
    def make():
        H = gnm.head(); m = hmap(n)
        t = np.load(f'{SRC}/truegaze/assets/skin_transfer.npz'); uv, ok = t['uv'].astype(float), t['valid']
        good = ok[m.ST].all(1) & (np.ptp(uv[m.ST], axis=1).max(1) < 0.04)
        g = good[m.tid]
        val = m.get(uv, m.ST)
        img = np.zeros((n, n, 2)); img[m.cov] = val
        cov = np.zeros((n, n), bool); cov[m.cov] = g
        conf = np.clip(blur(ndimage.binary_erosion(cov, iterations=3).astype(float), n / 250) * 2 - 1, 0, 1)
        return dilate(img, cov), conf
    return cached(f'transfer2_{n}', make)


def pull(img, n=N):
    uv, conf = transfer(n)
    return sample(img, uv.reshape(-1, 2)).reshape((n, n) + img.shape[2:])


def mh_skin(name):
    d = glob.glob(f'{mh.SYS}/skins/{name}') + glob.glob(f'{SRC}/skins0*/skins/{name}')
    for line in open(glob.glob(d[0] + '/*.mhmat')[0], errors='ignore'):
        t = line.split()
        if len(t) > 1 and t[0] == 'diffuseTexture': return f'{d[0]}/{t[1]}'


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
        # cavity from curvature
        lap = (smoother(A) @ V - V); cav = (lap * Nn).sum(1)
        F['cav'] = hb(sm(cav, 1), n)
        # distance to the neck boundary
        bl = loops(m.ST)[0]
        F['dneck'] = m.img(cKDTree(V[bl]).query(P)[0])
        return {k: v.astype(np.float32) for k, v in F.items()}
    return cached(f'fields2_{n}', make)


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
    a = np.clip(c.a * 0.95 + blur(soft, 18) * 0.38 * min(density, 1.2) * fade, 0, 1)
    return cv2.resize(a.astype(np.float32), (W // 2, H // 2), interpolation=cv2.INTER_AREA)


BROWS = [  # keep in sync with BROWS in cast/roster.js
    dict(thick=1.15, arch=0.7, seed=1),                                   # 0 straight
    dict(thick=0.8, arch=1.25, lift=0.0015, tilt=0.002, seed=2, peak=0.68, length=1.03),  # 1 arched
    dict(thick=1.5, arch=0.7, length=1.05, lift=-0.001, tilt=-0.001, density=1.3, seed=3, inner=-0.002),  # 2 heavy
    dict(thick=1.0, arch=1.0, tilt=-0.003, lift=-0.0005, seed=4, inner=-0.001),  # 3 stern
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
    m = ss(-0.0006, 0.0008, d) * ss(0.105, 0.112, z)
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
    gw = 0.013 + 0.006 * ss(0.222, 0.195, y)
    chin = ss(gw + 0.004, gw - 0.004, x) * ss(0.2235, 0.220, y) * ss(0.168, 0.185, y) * ss(0.07, 0.09, z)
    soul = ss(0.008, 0.004, x) * ss(0.224, 0.221, y) * ss(0.21, 0.214, y)
    link = ss(0.005, 0.0015, np.abs(x - 0.0285 + np.maximum(0.232 - y, 0) * 0.45)) * ss(0.205, 0.215, y) * ss(0.246, 0.240, y) * ss(0.10, 0.11, z)
    goat = np.maximum.reduce([mus, chin * (0.55 + 0.45 * ss(0.222, 0.212, y)), soul, link * 0.9])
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
    'm_fair': ('young_caucasian_male', '#c49a84', 0),
    'm_fair2': ('young_caucasian_male2', '#c09580', 0),
    'm_olive': ('young_asian_male', '#bb9272', 0),
    'm_tan': ('toigo_light_skin_male_bronze', '#a87c5e', 0.1),
    'm_mid': ('middleage_caucasian_male', '#bc9078', 0.5),
    'm_mid2': ('middleage_asian_male', '#b48868', 0.5),
    'm_old': ('old_caucasian_male', '#bc9482', 1),
    'm_dark': ('young_african_male', '#6c4632', 0),
    'm_dark2': ('mindfront_skin_male_african_middleage', '#60402e', 0.5),
    'm_darkold': ('old_african_male', '#5e3e2e', 1),
    'f_fair': ('young_caucasian_female', '#cba290', 0),
    'f_fair2': ('onlytheghosts_young_eurasian_female', '#caa088', 0),
    'f_olive': ('young_asian_female', '#c2987c', 0),
    'f_tan': ('callharvey3d_midtoned_female', '#a67a5e', 0),
    'f_mid': ('middleage_caucasian_female', '#c29882', 0.5),
    'f_old': ('old_caucasian_female', '#c49c8c', 1),
    'f_dark': ('young_african_female', '#724a3a', 0),
    'f_dark2': ('middleage_african_female', '#6e4836', 0.5),
    'f_darkold': ('old_african_female', '#66463a', 1),
    'c_fair': ('young_caucasian_female', '#d0a894', -1),
    'c_tan': ('young_asian_female', '#b88c6c', -1),
}


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


@functools.lru_cache(None)
def common(n=N):
    F = fields(n); P = F['P']; m = hmap(n); pts = m.get(gnm.head().V, m.ST)
    C = dict(lips=lip_mask(P, F) * (1 - F['sock']))
    C['face'] = blur(F['face'], n / 50)
    C['scalp'] = ss(-0.01, 0.01, hairline(P))
    C['nz'] = [m.img(fbm3(pts, f, 4, s)) - 0.5 for f, s in ((50, 1), (140, 2), (420, 3), (90, 4), (260, 5))]
    # nostrils
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    C['nostril'] = np.clip((1 - F['ao']) * 2.2 - 0.5, 0, 1) * ss(0.016, 0.010, x) * ss(0.25, 0.256, y) * ss(0.272, 0.264, y) * ss(0.11, 0.12, z)
    C['spots'] = m.img(noise3(pts, 900, 7))
    return C


def albedo(name, n=N):
    src, tone, age = SKINS[name]
    F = fields(n); C = common(n); _, conf = transfer(n)
    pic = pull(load_img(mh_skin(src)), n).astype(float)
    P = F['P']; kid = age < 0; age = max(age, 0)
    ref = (F['cheek'] > 0.6) & (conf > 0.9)
    cur = np.median(pic[ref], 0); tone = hexc(tone)
    pic = pic * (tone / cur)
    deep = ss(0.55, 0.3, tone.mean())
    sh = sum(map(ord, name))
    nz, nz2, nz3 = (np.roll(C['nz'][i], (sh * 37 % 400, sh * 91 % 400), (0, 1)) for i in range(3))
    flat = np.ones_like(pic) * tone
    # outside the face keep only gentle variation of the photo, so baked scalp hair and seams vanish
    low = blur(pic, n / 40)
    outside = flat * (1 + 0.4 * np.clip(low / np.maximum(blur(pic, n / 8), 1e-3) - 1, -0.08, 0.08))
    keep = conf * np.clip(C['face'] * 1.3 + F['ears'], 0, 1) * (1 - C['scalp'])
    keep = np.maximum(keep, conf * (1 - C['scalp']) * ss(0.0, 0.06, P[..., 2]) * 0.6 * ss(0.12, 0.17, P[..., 1]))
    col = lerp(outside, pic, keep[..., None])
    # even out painted brows and eye bags; brows are drawn at runtime
    x, y = np.abs(P[..., 0]), P[..., 1]
    browz = blur(((x > 0.006) & (x < 0.064) & (y > 0.309) & (y < 0.334) & (P[..., 2] > 0.08)).astype(float), 8)
    L0 = lum(col); Lb = blur(L0 * (1 - browz), 40) / np.maximum(blur(1 - browz, 40), 1e-3)
    col = col * (1 + browz * np.clip(Lb * 0.98 / np.maximum(blur(L0, 4), 1e-3) - 1, 0, 0.6))[..., None]
    bag = blur(np.clip(F['orbit'] + F['under'], 0, 1), n / 70) * (0.5 + 0.35 * deep) * (1 - 0.5 * age)
    col = col + 0.7 * bag[..., None] * (blur(col, n / 14) - blur(col, n / 200))
    if kid: col = lerp(col, blur(col, 12), 0.6) * 0.6 + flat * 0.4
    # lips
    lips = C['lips']
    lipzone = np.clip(blur(np.maximum(lips, F['lips']), 8) * 3, 0, 1)
    around = blur(col * (1 - lipzone[..., None]), 20) / np.maximum(blur(1 - lipzone, 20), 1e-3)[..., None]
    fem = name.startswith('f')
    lipc = tone * (np.array([0.90, 0.64, 0.66]) if fem else np.array([0.90, 0.72, 0.71]))
    if kid: lipc = tone * np.array([0.93, 0.72, 0.72])
    lipc = lerp(lipc, tone * np.array([0.98, 0.80, 0.84]), deep)
    lipst = 0.5 + 0.5 * np.sin(P[..., 0] * 2 * np.pi / 0.0018 + 6 * C['nz'][4])
    inner = np.exp(-((y - 0.2312) / 0.0025) ** 2)
    col = lerp(col, around, (lipzone * 0.9)[..., None])
    lc = lipc * (0.95 + 0.08 * lipst - 0.18 * inner + 0.1 * nz2)[..., None]
    col = lerp(col, lc, (lips * (0.8 if fem else 0.65))[..., None])
    # colour zones: warm cheeks, nose and ears; cooler jaw; yellower forehead
    k = (1 - 0.65 * deep)
    red = (0.13 * F['cheek'] + 0.12 * F['nose'] + 0.14 * F['ears'] + 0.22 * nz + 0.12 * nz2) * k
    col = col * (1 + red[..., None] * np.array([0.30, -0.45, -0.45]))
    col = col * (1 + (F['fore'] * 0.05 * k)[..., None] * np.array([0.2, 0.1, -0.6]))
    if not fem and not kid:
        jaw = ss(0.262, 0.24, y) * ss(0.15, 0.18, y) * ss(0.02, 0.06, P[..., 2]) * (1 - lips)
        col = col * (1 + (jaw * 0.06)[..., None] * np.array([-0.8, -0.3, 0.3]))
    col = col * (1 + 0.07 * nz3[..., None])
    if not kid:  # faint mottling and a few spots
        sp = ss(0.80 - 0.06 * age, 0.9, np.roll(C['spots'], sh * 13, 1)) * C['face'] * (1 - lips)
        col = col * (1 - (sp * (0.05 + 0.08 * age))[..., None] * np.array([0.6, 1.0, 1.2]))
    col = col * (1 - F['under'][..., None] * np.array([0.06, 0.07, 0.04]) * (0.4 if kid else 1) - F['orbit'][..., None] * 0.05)
    # lash line and waterline
    ext = 1 - F['inside']
    lash = np.exp(-(F['dup'] / 0.0016) ** 2) * ext
    lash2 = np.exp(-(F['dlo'] / 0.0013) ** 2) * ext
    col = col * (1 - ((0.55 if fem else 0.4) * lash + 0.15 * lash2)[..., None])
    wet = np.array([0.62, 0.32, 0.30]) * (0.55 + 0.5 * tone.mean())
    water = np.exp(-(np.minimum(F['dup'], F['dlo']) / 0.0008) ** 2)
    col = lerp(col, wet * 1.1, (water * 0.5)[..., None])
    car = np.exp(-(F['dcorner'] / 0.0028) ** 2)
    col = lerp(col, wet * 1.1, (car * 0.8)[..., None])
    col = lerp(col, wet * 0.8, (F['socket'] * 0.9)[..., None])
    col = lerp(col, np.array([0.30, 0.10, 0.09]), F['sock'][..., None])
    col = col * (1 - 0.5 * C['nostril'][..., None])
    cav = np.clip(F['cav'] / 0.0004, 0, 1)
    col = col * (1 - (0.05 if kid else 0.09) * cav[..., None])
    col = lerp(flat, col, ss(0.0, 0.035, F['dneck'])[..., None])
    return np.clip(col, 0, 1), tone


# ------------------------------------------------------------------ shared maps
def wrinkle_canvas(seed=5):
    """Forehead lines, crow's feet, glabella and nasolabial folds in frontal space."""
    rng = np.random.default_rng(seed); out = []
    c = Canvas(); st = []
    for i in range(5):
        xs = np.linspace(-0.045, 0.045, 60); y0 = 0.333 + i * 0.007
        ys = y0 - 0.003 * np.cos(xs / 0.03 * 2.2) + 0.001 * np.sin(xs * 150 + i) + 0.003 * np.abs(np.sin(xs / 0.03 * 1.6))
        a = rng.integers(0, 14); b = rng.integers(44, 60)
        st.append((np.stack([xs[a:b], ys[a:b]], 1), rng.uniform(0.6, 1.0)))
    c.strokes(st, 4); out.append(blur(c.a, 4))
    c = Canvas(); st = []
    for sg in (1, -1):
        o = np.array([0.047, 0.300])
        for a in np.radians(np.linspace(-50, 35, 6) + rng.normal(0, 5, 6)):
            t = np.linspace(0.003, rng.uniform(0.012, 0.02), 8)[:, None]
            p = o + t * [np.cos(a), np.sin(a)]; p[:, 0] *= sg; st.append((p, rng.uniform(0.5, 1)))
        t = np.linspace(0, 1, 20)
        p = np.stack([sg * (0.022 + 0.022 * t), 0.2935 - 0.004 * np.sin(np.pi * t) - 0.002], 1); st.append((p, 0.7))
    c.strokes(st, 3); out.append(blur(c.a, 3))
    c = Canvas(); st = []
    for sg in (1, -1):
        t = np.linspace(0, 1, 30)
        p = np.stack([sg * (0.019 + 0.016 * t ** 0.8 + 0.004 * np.sin(np.pi * t)), 0.262 - 0.045 * t], 1); st.append((p, 1.0))
        p = np.stack([sg * (0.006 + 0.002 * t), 0.310 + 0.016 * t], 1); st.append((p, 0.8))
        p = np.stack([sg * (0.027 + 0.004 * t), 0.228 - 0.02 * t], 1); st.append((p, 0.5))
    c.strokes(st, 6); out.append(blur(c.a, 5))
    res = []
    for a in out:
        cc = Canvas(); cc.a = (a / a.max()).astype(np.float32); res.append(cc.uv())
    return res


def save4(chans, path, q=88, size=None):
    """Four channels as colour stacked over a grey mask, immune to premultiplied alpha."""
    a = np.stack([np.broadcast_to(c, np.shape(chans[0])) for c in chans], -1).astype(float)
    if size: a = cv2.resize(a.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    save_img(np.concatenate([a[..., :3], np.repeat(a[..., 3:], 3, -1)], 0), path, q)


def shared_maps(n=N):
    """Layers of the shared head array, in the order cast/textures.js loads them."""
    F = fields(n); C = common(n); P = F['P']; m = hmap(n); H = gnm.head()
    _, conf = transfer(n)
    ext = 1 - F['inside']; lips = C['lips']
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    face = blur(F['face'], 12) * conf
    # --- relief: gentle, from a photo high-pass; fine pores live in the tiled detail map
    l = lum(pull(load_img(mh_skin('middleage_caucasian_male')), n))
    hp = np.clip((blur(l, 1.5) - blur(l, 10)) * face, -0.05, 0.05)
    wr = wrinkle_canvas()
    lipst = np.sin(P[..., 0] * 2 * np.pi / 0.0018 + 6 * C['nz'][4]) * lips
    lidz = ss(0.002, 0.008, np.minimum(F['dup'], F['dlo']))
    h = hp * 5 * (1 - lips) * lidz + lipst * 0.35 - wr[2] * 0.8 + C['nz'][4] * 0.8
    h = h * ss(0.0, 0.03, F['dneck']) * ext
    nrm = height_to_normal(h, 1.0)
    # --- ao, roughness, subsurface, micro detail
    ao = np.clip(F['ao'], 0, 1) ** 0.8
    ao = lerp(ao, 0.25, F['sock'])
    ao = lerp(1.0, ao, ss(0.0, 0.02, F['dneck']) * 0.7 + 0.3)
    water = np.exp(-(np.minimum(F['dup'], F['dlo']) / 0.001) ** 2)
    tzone = np.clip(0.7 * F['nose'] + 0.5 * F['fore'] * ss(0.05, 0.0, x), 0, 1)
    rough = 0.56 - 0.05 * tzone - 0.12 * lips - 0.03 * F['orbit'] + 0.06 * C['nz'][1]
    rough = lerp(rough, 0.2, np.maximum(water, F['socket']))
    sss = np.clip(0.5 + 0.5 * F['ears'] + 0.3 * F['nose'] + 0.2 * lips, 0, 1) * ext
    micro = (0.45 + 0.55 * np.clip(F['nose'] + F['cheek'], 0, 1)) * ext * (1 - lips) * lidz * (1 - 0.6 * F['orbit'])
    save4([ao, np.clip(rough, 0.1, 1), sss, micro], 'skin/h0.webp')
    cav = np.clip(F['cav'] / 0.0004, 0, 1)
    blush = np.clip(blur(F['cheek'], 20) * 1.2, 0, 1) * ext
    save4([nrm[..., 0], nrm[..., 1], cav, blush], 'skin/h1.webp')
    # --- grooming
    st = strand_noise(n, 3, 4, 0.5, 0.1); st2 = strand_noise(n, 4, 3, 0.6, -0.3)
    wob = C['nz'][4] * 0.012
    scalp = ss(-0.004, 0.010, hairline(P) + wob) * (1 - F['ears'])
    full, goat, mus = beard_fields(P + (C['nz'][4] * 0.006)[..., None] * [0, 1, 0], F, lips)
    tex = 0.5 + 0.5 * np.maximum(st, st2)
    save4([scalp * (0.72 + 0.28 * st), full * tex, goat * (0.7 + 0.3 * st), mus * (0.7 + 0.3 * st)], 'skin/h2.webp')
    # --- makeup
    liner = np.clip(np.exp(-(F['dup'] / 0.0022) ** 2) * 1.2 + 0.45 * np.exp(-(F['dlo'] / 0.0016) ** 2), 0, 1) * ext
    shadow = np.clip(np.exp(-(F['dup'] / 0.011) ** 2) + 0.35 * np.exp(-(F['dlo'] / 0.006) ** 2), 0, 1) * ext * ss(0.012, 0.02, x)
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
    d1, d2, _ = worley2(n, 24, 3)
    e1, e2, _ = worley2(n, 10, 4)
    pores = -np.exp(-(d1 / 0.22) ** 2) * (0.5 + fbm2(n, 8, 2, 6))
    crease = -np.exp(-((e2 - e1) / 0.06) ** 2) * 0.35
    h = ndimage.gaussian_filter(pores + crease + (fbm2(n, 16, 3, 5) - 0.5) * 0.8, 0.8, mode='wrap')
    nr = height_to_normal(h, 1.5, True)
    dots = (rng.random((n, n)) < 0.04).astype(np.float32)
    k = np.zeros((7, 7), np.float32); cv2.line(k, (3, 1), (3, 5), 1.0, 1)
    dots = np.clip(ndimage.convolve(dots, k, mode='wrap'), 0, 1)
    save4([nr[..., 0], nr[..., 1], fbm2(n, 6, 4, 9), dots], 'skin/pores.webp', 90)


def eye_tex(n=512):
    """R = iris fibres, G = iris mask, B = veins. The shader colours it. Iris edge at r=0.25 of the tile... stored radius."""
    rng = np.random.default_rng(4)
    c = (np.arange(n) + 0.5) / n - 0.5; u, v = np.meshgrid(c, -c); r, th = np.hypot(u, v), np.arctan2(v, u)
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1)
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        return ndimage.map_coordinates(g, [t * (nr - 1), ((th + np.pi) / (2 * np.pi) % 1) * nt], order=1, mode='nearest')
    fib = 0.7 * polar(12, 160, 3, 1.0) + 0.3 * polar(30, 400, 6, 0.8)
    wav = polar(3, 60, 0.1, 2)
    coll = np.exp(-((t - 0.35 - 0.06 * wav) / 0.08) ** 2)
    shade = (0.5 + 0.18 * fib + 0.12 * coll) * (1 - 0.75 * ss(0.72, 1.0, t)) * (0.6 + 0.4 * ss(0, 0.12, t))
    veins = np.zeros((n, n), np.float32)
    for _ in range(60):
        a = rng.choice([0, np.pi]) + rng.normal(0, 0.8); rad = 0.5; stop = IR + rng.uniform(0.03, 0.12); pts = []
        while rad > stop:
            a += rng.normal(0, 0.02); rad -= 0.004; pts.append([(0.5 + rad * np.cos(a)) * n, (0.5 - rad * np.sin(a)) * n])
        cv2.polylines(veins, [np.array(pts, np.int32)], False, float(rng.uniform(0.3, 1)), 1, cv2.LINE_AA)
    veins = np.clip(blur(veins, 0.8) * 1.5, 0, 1) * ss(IR, IR + 0.1, r)
    save_img(np.stack([np.clip(shade, 0, 1), coll, veins], -1), 'skin/eye.webp', 92)


def mouth_tex(n=512):
    H = gnm.head(); V = H.V
    k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
    T = np.concatenate([H.T[k], H.T[kt]]); uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
    src, uv, TT = split_uv(T, uv); m = UVMap(uv, TT, n)
    A = adjacency(T, len(V))
    teeth = smooth((H.G['teeth'] > 0.5).astype(float) * (1 - 0.5 * H.G['gums']), A, 1)
    Nn = vnormals(V, T); idx = np.unique(T)
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 32, 0.01, 512, 0.0004)
    depth = ss(0.085, 0.124, V[:, 2])
    col = lerp(np.array([0.52, 0.26, 0.24]), np.array([0.70, 0.65, 0.57]), teeth[:, None])
    col[H.g('tongue')] = [0.55, 0.28, 0.26]
    # the lips shade the teeth toward the corners and over the lower row
    side = 1 - 0.4 * ss(0.008, 0.026, np.abs(V[:, 0]))
    low = np.where(H.g('lower_teeth_and_gums'), 0.72, 1.0)
    col = col * ((0.5 + 0.5 * ao) * (0.25 + 0.75 * depth) * side * low)[:, None]
    save_img(m.bake(col, T), 'skin/mouth.webp', 88)


def _one(name):
    col, tone = albedo(name)
    save_img(col, f'skin/{name}.webp', 92)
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
    if 'body' in args: body_maps()
    if 'misc' in args: eye_tex(); mouth_tex()
    names = [a for a in args if a in SKINS] or (list(SKINS) if 'albedo' in args else [])
    if names:
        common(); transfer()
        with Pool(4) as p: p.map(_one, names)
