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
    src, uv, T = split_uv(H.T[k], H.TUV[k])
    m = UVMap(uv, T, n); m.ST = H.T[k]; m.src = src; m.uv = uv
    return m


def hb(attr, n=N):
    m = hmap(n); return m.bake(attr, m.ST)


def vuv():
    """One UV per head vertex."""
    H = gnm.head(); k = H.faces(H.g('skin')); uv = np.zeros((len(H.V), 2))
    uv[H.T[k].ravel()] = H.TUV[k].reshape(-1, 2); return uv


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
    return cached(f'transfer{n}', make)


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
    return cached(f'fields{n}', make)


# ------------------------------------------------------------------ drawing helpers in face space
@functools.lru_cache(None)
def front_lookup():
    """Map frontal (x,y) on the template face to UV."""
    H = gnm.head(); m = hmap(); V = H.V
    k = (H.g('skin_exterior')[m.ST].all(1)) & (fnormals(V, m.ST)[:, 2] > 0.1)
    T, ST = m.T[k], m.ST[k]
    R = 1024; x0, y0, s = -0.1, 0.16, 0.24
    P = np.stack([(V[:, 0] - x0) / s * R, (1 - (V[:, 1] - y0) / s) * R, -V[:, 2]], 1)
    tid, b, _ = raster(P[m.src], T, R, R)
    cov = tid >= 0
    uv = np.zeros((R, R, 2)); uv[cov] = (m.uv[T[tid[cov]]] * b[cov][..., None]).sum(1)
    return uv, cov, (x0, y0, s, R)


def front_to_uv(canvas, n=N):
    """Project a frontal canvas (covering x -0.1..0.14, y 0.16..0.40) into head UV space."""
    F = fields(n); P, Nn = F['P'], F['N']
    R = canvas.shape[0]; x0, y0, s = -0.12, 0.16, 0.24
    cx = (P[..., 0] - x0) / s * R; cy = (1 - (P[..., 1] - y0) / s) * R
    out = cv2.remap(np.asarray(canvas, np.float32), cx.astype(np.float32), cy.astype(np.float32), cv2.INTER_LINEAR, borderValue=0)
    return out * ss(0.04, 0.07, P[..., 2]) * (1 - F['inside'])


class Canvas:
    """Supersampled frontal drawing surface in metres."""
    def __init__(self, R=2048):
        self.R = R; self.a = np.zeros((R, R), np.float32)
    def px(self, p):
        p = np.asarray(p); return np.stack([(p[..., 0] + 0.12) / 0.24 * self.R, (1 - (p[..., 1] - 0.16) / 0.24) * self.R], -1)
    def line(self, pts, w=1.0, v=1.0):
        q = (self.px(pts) * 16).astype(np.int32)
        tmp = self.a
        cv2.polylines(tmp, [q], False, float(v), max(1, int(round(w))), cv2.LINE_AA, 4)
    def strokes(self, strokes, w=1.0):
        acc = np.zeros_like(self.a); layer = np.zeros_like(self.a)
        # draw in batches with additive blending between batches
        for i in range(6):
            layer[:] = 0
            for pts, v in strokes[i::6]:
                cv2.polylines(layer, [(self.px(pts) * 16).astype(np.int32)], False, float(v), max(1, int(round(w))), cv2.LINE_AA, 4)
            acc += layer
        self.a = 1 - (1 - self.a) * np.exp(-acc)
        return self
    def uv(self, n=N):
        return front_to_uv(cv2.resize(self.a, (self.R // 2, self.R // 2), interpolation=cv2.INTER_AREA), n)


def brow_canvas(thick=1.0, arch=1.0, length=1.0, lift=0.0, tilt=0.0, density=1.0, seed=1, inner=0.0):
    rng = np.random.default_rng(seed); c = Canvas(); strokes = []
    soft = np.zeros_like(c.a)
    for sg in (1, -1):
        n = int(900 * density)
        u = rng.random(n) ** 0.95
        w = (rng.uniform(-1, 1, n) + rng.uniform(-1, 1, n)) / 2
        def centre(u):
            x = 0.0135 + inner + 0.043 * length * u
            y = 0.3165 + lift + 0.0045 * arch * np.sin(np.pi * np.minimum(u * 0.85, 1)) - 0.006 * u ** 2.5 + tilt * (u - 0.3)
            return x, y
        x, y = centre(u)
        half = 0.0052 * thick * (1 - 0.7 * u ** 1.3) * (0.75 + 0.25 * ss(0, 0.15, u))
        y = y + w * half
        grow = np.radians(70 - 62 * np.clip(u / 0.3, 0, 1) ** 0.8 - 30 * w - 22 * u + rng.normal(0, 8, n))
        L = 0.0075 * (0.7 + 0.5 * np.sin(np.pi * u) - 0.2 * u) * rng.uniform(0.6, 1.15, n)
        for i in range(n):
            t = np.linspace(0, 1, 5); a = grow[i] - 0.25 * t
            px = x[i] + np.cumsum(np.cos(a)) * L[i] / 5; py = y[i] + np.cumsum(np.sin(a)) * L[i] / 5
            strokes.append((np.stack([sg * px, py], 1), rng.uniform(0.35, 0.8) * (0.5 + 0.5 * ss(0, 0.12, u[i]))))
        uu = np.linspace(0, 1, 30); cx, cy = centre(uu); hh = 0.0052 * thick * (1 - 0.7 * uu ** 1.3) * 0.8
        poly = np.concatenate([np.stack([sg * cx, cy + hh], 1), np.stack([sg * cx, cy - hh], 1)[::-1]])
        cv2.fillPoly(soft, [c.px(poly).astype(np.int32)], 1.0)
    c.strokes(strokes, 1.6)
    c.a = np.clip(c.a * 0.85 + blur(soft, 14) * 0.45 * density, 0, 1)
    return c


def hairline(P, recede=0.0, low=0.0):
    """Signed distance-like field: >0 inside the scalp. P in template head space."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    # angle around the head: 0 front, pi back
    th = np.arctan2(x, z - 0.02)
    # hairline height as a function of angle
    A = np.array([0, 0.3, 0.55, 0.8, 1.0, 1.15, 1.25, 1.33, 1.40, 1.6, 1.85, 2.0, 2.25, 2.6, 3.15])
    Y = np.array([0.364, 0.364, 0.361, 0.350, 0.330, 0.312, 0.284, 0.282, 0.306, 0.312, 0.300, 0.272, 0.240, 0.226, 0.222])
    Y = Y - low + recede * np.array([0.6, 0.9, 1.3, 1.1, 0.6, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    return y - np.interp(th, A, Y)


def beard_field(P, F):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    A = np.array([0, 0.15, 0.3, 0.5, 0.8, 1.1, 1.3, 1.42])
    top = np.interp(th, A, [0.2525, 0.2525, 0.250, 0.246, 0.256, 0.275, 0.30, 0.30])
    bot = np.interp(th, A, [0.150, 0.150, 0.152, 0.158, 0.172, 0.195, 0.215, 0.23])
    full = ss(-0.004, 0.008, top - y) * ss(-0.01, 0.012, y - bot) * ss(1.45, 1.36, th)
    full = full * (1 - np.clip(blur(F['lips'], 2) * 1.6, 0, 1)) * (1 - F['nose'] * 0.9)
    # moustache and goatee
    mus = ss(0.031, 0.024, x) * ss(0.236, 0.240, y) * ss(0.2535, 0.249, y) * ss(0.10, 0.11, z)
    mus = np.maximum(mus, ss(0.034, 0.028, x) * ss(0.022, 0.026, x) * ss(0.215, 0.225, y) * ss(0.25, 0.243, y) * ss(0.10, 0.11, z))
    goat = ss(0.024, 0.016, x - (0.22 - y) * 0.1) * ss(0.2235, 0.219, y) * ss(0.165, 0.18, y) * ss(0.085, 0.10, z)
    g = np.maximum(mus, goat) * (1 - np.clip(blur(F['lips'], 2) * 1.6, 0, 1))
    return full * (1 - F['inside']) * (1 - F['ears']), g * (1 - F['inside'])


def stubble_noise(n, seed=3):
    rng = np.random.default_rng(seed)
    a = (rng.random((n, n)) > 0.72).astype(np.float32)
    k = np.zeros((5, 5), np.float32); k[:, 2] = 1; k[1:4, 2] = 1
    return np.clip(cv2.filter2D(a, -1, k / 2.5), 0, 1)


# ------------------------------------------------------------------ albedo
SKINS = {
    # name: (makehuman skin, target tone or None, age)
    'm_fair': ('young_caucasian_male', '#c9a08a', 0),
    'm_fair2': ('young_caucasian_male2', '#c49a80', 0),
    'm_olive': ('young_asian_male', '#c09878', 0),
    'm_mid': ('middleage_caucasian_male', '#c09478', 0.5),
    'm_mid2': ('middleage_asian_male', '#b98c6c', 0.5),
    'm_old': ('old_caucasian_male', '#c09884', 1),
    'm_dark': ('young_african_male', '#6a4430', 0),
    'm_dark2': ('middleage_african_male', '#5e3c2a', 0.5),
    'm_darkold': ('old_african_male', '#5c3c2c', 1),
    'f_fair': ('young_caucasian_female', '#d0a894', 0),
    'f_fair2': ('onlytheghosts_young_eurasian_female', '#cfa48c', 0),
    'f_olive': ('young_asian_female', '#c69c80', 0),
    'f_mid': ('middleage_caucasian_female', '#c69c86', 0.5),
    'f_old': ('old_caucasian_female', '#c8a090', 1),
    'f_dark': ('young_african_female', '#70483a', 0),
    'f_dark2': ('middleage_african_female', '#6c4634', 0.5),
    'f_darkold': ('old_african_female', '#64443a', 1),
}


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def albedo(name, n=N):
    src, tone, age = SKINS[name]
    F = fields(n); _, conf = transfer(n)
    pic = pull(load_img(mh_skin(src)), n).astype(float)
    P = F['P']
    ref = (F['cheek'] > 0.6) & (conf > 0.9)
    cur = np.median(pic[ref], 0); tone = hexc(tone)
    # retint in a way that keeps relative variation
    pic = pic * (tone / cur)
    deep = ss(0.55, 0.3, tone.mean())
    face = blur(F['face'], n / 60)
    # outside the face keep only gentle variation of the photo, so baked scalp hair and seams vanish
    low = blur(pic, n / 40)
    flat = np.ones_like(pic) * tone
    detail = pic - blur(pic, n / 200)
    outside = flat * (1 + 0.5 * np.clip(low / np.maximum(blur(pic, n / 8), 1e-3) - 1, -0.1, 0.1)) + detail * 0.5
    scalp = ss(-0.01, 0.01, hairline(P))
    keep = conf * np.clip(face * 1.3 + F['ears'], 0, 1) * (1 - scalp)
    keep = np.maximum(keep, conf * (1 - scalp) * ss(0.0, 0.06, P[..., 2]) * 0.6 * ss(0.12, 0.17, P[..., 1]))
    col = lerp(outside, pic, keep[..., None])
    # soften painted eye bags
    bag = blur(np.clip(F['orbit'] + F['under'], 0, 1), n / 80) * (0.45 + 0.4 * deep) * (1 - 0.5 * age)
    col = col + 0.7 * bag[..., None] * (blur(col, n / 14) - blur(col, n / 300))
    # tame over-saturated photo lips, then repaint
    lips = np.clip(blur(F['lips'], 1.2), 0, 1)
    lipzone = np.clip(blur(F['lips'], 6) * 2.5, 0, 1)
    around = blur(col * (1 - lipzone[..., None]), 14) / np.maximum(blur(1 - lipzone, 14), 1e-3)[..., None]
    fem = name.startswith('f')
    lipc = tone * (np.array([0.93, 0.66, 0.68]) if fem else np.array([0.92, 0.72, 0.72]))
    lipc = lerp(lipc, tone * np.array([0.95, 0.78, 0.82]), deep)
    photo_l = lum(pic); lipd = np.clip(photo_l / np.maximum(blur(photo_l, 8), 1e-3), 0.8, 1.2)
    col = lerp(col, around, (lipzone * 0.85)[..., None])
    col = lerp(col, lipc * lipd[..., None], (lips * 0.85)[..., None])
    # colour zones
    rng = np.random.default_rng(sum(map(ord, name)))
    m = hmap(n); pts = m.get(gnm.head().V, m.ST)
    nz = m.img(fbm3(pts, 60, 4, int(rng.integers(100)))) - 0.5
    nz2 = m.img(fbm3(pts, 300, 3, int(rng.integers(100)))) - 0.5
    red = (0.10 * F['cheek'] + 0.10 * F['nose'] + 0.12 * F['ears'] + 0.25 * nz) * (1 - 0.6 * deep)
    col = col * (1 + red[..., None] * np.array([0.35, -0.45, -0.45]))
    col = col * (1 + 0.10 * nz2[..., None])
    col = col * (1 - F['under'][..., None] * np.array([0.07, 0.07, 0.04]) - F['orbit'][..., None] * 0.05)
    # lash line and waterline
    lash = np.exp(-(F['dup'] / 0.0022) ** 2) * (1 - F['inside'])
    lash2 = np.exp(-(F['dlo'] / 0.0016) ** 2) * (1 - F['inside'])
    col = col * (1 - (0.45 * lash + 0.15 * lash2)[..., None])
    wet = np.array([0.62, 0.32, 0.30]) * (0.55 + 0.5 * tone.mean())
    water = np.exp(-(np.minimum(F['dup'], F['dlo']) / 0.0009) ** 2)
    col = lerp(col, wet * 1.15, (water * 0.6)[..., None])
    car = np.exp(-(F['dcorner'] / 0.003) ** 2)
    col = lerp(col, wet * 1.1, (car * 0.8)[..., None])
    col = lerp(col, wet * 0.8, (F['socket'] * 0.9)[..., None])
    col = lerp(col, np.array([0.30, 0.10, 0.09]), F['sock'][..., None])
    # cavity
    cav = np.clip(F['cav'] / 0.0004, 0, 1)
    col = col * (1 - 0.10 * cav[..., None])
    # fade to the flat tone at the neck seam
    col = lerp(flat, col, ss(0.0, 0.035, F['dneck'])[..., None])
    return np.clip(col, 0, 1), tone


# ------------------------------------------------------------------ shared maps
def wrinkle_canvas(seed=5):
    """Forehead lines, crow's feet, glabella and nasolabial folds in frontal space."""
    rng = np.random.default_rng(seed); out = []
    c = Canvas(); st = []
    for i in range(5):
        xs = np.linspace(-0.045, 0.045, 60); y0 = 0.331 + i * 0.0075
        ys = y0 + 0.004 * np.cos(xs / 0.03 * 2.2) * -1 + 0.001 * np.sin(xs * 150 + i) + 0.003 * np.abs(np.sin(xs / 0.03 * 1.6))
        a = rng.integers(0, 12); b = rng.integers(45, 60)
        st.append((np.stack([xs[a:b], ys[a:b]], 1), rng.uniform(0.6, 1.0)))
    c.strokes(st, 5); out.append(blur(c.a, 4))
    c = Canvas(); st = []
    for sg in (1, -1):
        o = np.array([0.047, 0.300])
        for a in np.radians(np.linspace(-50, 35, 6) + rng.normal(0, 5, 6)):
            t = np.linspace(0.003, rng.uniform(0.012, 0.02), 8)[:, None]
            p = o + t * [np.cos(a), np.sin(a)]; p[:, 0] *= sg; st.append((p, rng.uniform(0.5, 1)))
        t = np.linspace(0, 1, 20)
        p = np.stack([sg * (0.022 + 0.022 * t), 0.2935 - 0.004 * np.sin(np.pi * t) - 0.002], 1); st.append((p, 0.7))
    c.strokes(st, 4); out.append(blur(c.a, 3))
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


def shared_maps(n=N):
    F = fields(n); P = F['P']; m = hmap(n); H = gnm.head()
    _, conf = transfer(n)
    ext = 1 - F['inside']
    # --- normal map from photo high-pass plus procedural relief
    src = load_img(mh_skin('middleage_caucasian_male'))
    l = lum(pull(src, n)); face = blur(F['face'], 10) * conf
    hp = (l - blur(l, 6)) * face
    pts = m.get(H.V, m.ST)
    rng = np.random.default_rng(11)
    white = rng.standard_normal((n, n))
    pores = blur(white, 0.7) - blur(white, 1.8); pores = -np.clip(pores / pores.std(), 0, None)
    amt = (0.5 + 0.5 * np.clip(F['nose'] + F['cheek'], 0, 1)) * ext
    wr = wrinkle_canvas()
    lips = F['lips']
    lipst = np.sin(P[..., 0] * 2 * np.pi / 0.0016 + 3 * m.img(fbm3(pts, 400, 2, 4))) * lips
    h = pores * 0.25 * amt + hp * 12 * (1 - lips) + lipst * 0.5 - wr[2] * 1.2 - wr[1] * 0.4
    h = h * ss(0.0, 0.03, F['dneck'])
    nrm = height_to_normal(h, 1.2)
    save_img(nrm, 'skin/head_n.webp', 90)
    # --- ORM: ao, roughness, subsurface mask
    ao = np.clip(F['ao'], 0, 1) ** 0.8
    ao = lerp(ao, 0.25, F['sock'])
    ao = lerp(1.0, ao, ss(0.0, 0.02, F['dneck']) * 0.7 + 0.3)
    water = np.exp(-(np.minimum(F['dup'], F['dlo']) / 0.0012) ** 2)
    tzone = np.clip(F['nose'] + 0.6 * F['fore'] * ss(0.05, 0.0, np.abs(P[..., 0])), 0, 1)
    rough = 0.50 - 0.10 * tzone - 0.14 * lips - 0.04 * F['orbit'] + 0.06 * (m.img(fbm3(pts, 150, 3, 9)) - 0.5) - 0.06 * pores
    rough = lerp(rough, 0.15, np.maximum(water, F['inside']))
    sss = np.clip(0.5 + 0.5 * F['ears'] + 0.3 * F['nose'] + 0.2 * lips, 0, 1) * ext
    save_img(np.stack([ao, np.clip(rough, 0.1, 1), sss], -1), 'skin/head_m.webp', 90)
    # --- grooming masks
    st = stubble_noise(n)
    hl = hairline(P) + (m.img(fbm3(pts, 250, 3, 21)) - 0.5) * 0.006
    scalp = ss(-0.004, 0.008, hl) * (1 - F['ears'])
    full, goat = beard_field(P, F)
    tex = 0.55 + 0.45 * st
    save_img(np.stack([scalp * (0.7 + 0.3 * st), full * tex, goat * (0.7 + 0.3 * st)], -1), 'skin/groom1.webp', 90)
    b1 = brow_canvas(1.15, 0.6, 1.0, 0.0, 0.0, 1.1, 1).uv()       # straight male
    b2 = brow_canvas(0.7, 1.5, 1.02, 0.001, 0.002, 1.0, 2).uv()   # arched female
    b3 = brow_canvas(1.45, 0.8, 1.05, -0.001, -0.002, 1.3, 3, -0.002).uv()  # heavy
    save_img(np.stack([b1, b2, b3], -1), 'skin/groom2.webp', 92)
    # --- makeup / fx masks: lips, eye makeup, receding scalp
    liner = np.clip(np.exp(-(F['dup'] / 0.0035) ** 2) + 0.5 * np.exp(-(F['dlo'] / 0.0025) ** 2) + 0.45 * np.exp(-(F['dup'] / 0.009) ** 2), 0, 1) * ext
    rec = ss(-0.004, 0.01, hairline(P, recede=0.03) + (m.img(fbm3(pts, 250, 3, 22)) - 0.5) * 0.006) * (1 - F['ears'])
    save_img(np.stack([np.clip(blur(lips, 1.0), 0, 1), liner, rec * (0.7 + 0.3 * st)], -1), 'skin/groom3.webp', 90)
    save_img(np.stack(wr, -1), 'skin/wrinkle.webp', 85, 512)


def pore_tile(n=256):
    """Tileable micro skin normal."""
    d1, d2, _ = worley2(n, 28, 3)
    e1, e2, _ = worley2(n, 14, 4)
    h = ss(0.0, 0.5, d1) * 0.6 + ss(0.0, 0.25, e2 - e1) * 0.5 + fbm2(n, 16, 3, 5) * 0.5
    h = ndimage.gaussian_filter(h, 0.8, mode='wrap')
    save_img(height_to_normal(h, 2.0, True), 'skin/pores.webp', 90)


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
    depth = ss(0.075, 0.125, V[:, 2])
    col = np.where(teeth[:, None] > 0, 0, 0) + lerp(np.array([0.62, 0.30, 0.30]), np.array([0.86, 0.82, 0.74]), teeth[:, None])
    col[H.g('tongue')] = [0.66, 0.34, 0.34]
    col = col * ((0.35 + 0.65 * ao) * (0.12 + 0.88 * depth))[:, None]
    save_img(m.bake(col, T), 'skin/mouth.webp', 88)


def build(only=None):
    meta = {}
    for name in SKINS:
        if only and name not in only: continue
        col, tone = albedo(name)
        save_img(col, f'skin/{name}.webp', 86)
        meta[name] = r4(tone, 3)
    return meta


if __name__ == '__main__':
    import sys, json
    if 'shared' in sys.argv or len(sys.argv) == 1:
        shared_maps(); pore_tile(); eye_tex(); mouth_tex()
    names = [a for a in sys.argv[1:] if a in SKINS]
    if names or len(sys.argv) == 1: print(build(names or None))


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
