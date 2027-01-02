"""Skin of one head: albedo, relief, roughness, occlusion and cavity in the head's UV layout.

Colour is handled in linear light. `n` is the working resolution; masks come from the 1024 fields.
"""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import gnm, lids, skinkit, grain
from . import texfields as tf
from .texfields import blob

f32 = np.float32
NECK_AO = 0.92   # occlusion both sides of the seam between head and body agree on


def lin(c): c = np.asarray(c, f32); return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4).astype(f32)
def srgb(c): c = np.clip(np.asarray(c, f32), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(f32)
def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def rs(a, n):
    a = np.asarray(a, f32)
    return a if a.shape[0] == n else cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_LINEAR)
def blur(a, s): return a if s <= 0 else cv2.GaussianBlur(np.asarray(a, f32), (0, 0), float(s))
def S(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return (t * t * (3 - 2 * t)).astype(f32)
def mix(a, b, t):
    t = np.asarray(t, f32)
    if t.ndim == 2 and (np.ndim(a) == 3 or np.ndim(b) == 3 or np.size(a) == 3 or np.size(b) == 3): t = t[..., None]
    return (a + (np.asarray(b, f32) - a) * t).astype(f32)
def V3(*c): return np.array(c, f32)


def mblur(a, w, s):
    """Blur of `a` over texels weighted by `w`."""
    a = np.asarray(a, f32); w = np.asarray(w, f32); n = a.shape[0]
    if s > 10 and n > 256:
        k = 4 if s > 20 else 2; return rs(mblur(rs(a, n // k), rs(w, n // k), s / k), n)
    den = np.maximum(blur(w, s), 1e-5)
    return blur(a * w[..., None], s) / den[..., None] if a.ndim == 3 else blur(a * w, s) / den


def fill(a, w, fallback=None):
    """Spread colour from weighted texels into the gaps (push-pull)."""
    a = np.asarray(a, f32); w = np.asarray(w, f32); one = a.ndim == 2
    if one: a = a[..., None]
    pyr = [(a * w[..., None], w)]
    while pyr[-1][1].shape[0] > 4:
        c, q = pyr[-1]; m = c.shape[0] // 2
        pyr.append((rs(c, m).reshape(m, m, -1), rs(q, m)))
    c, q = pyr[-1]; cur = c / np.maximum(q, 1e-6)[..., None]
    if fallback is not None: cur = np.where(q[..., None] > 1e-4, cur, np.asarray(fallback, f32))
    for c, q in pyr[-2::-1]:
        m = q.shape[0]; up = cv2.resize(cur, (m, m), interpolation=cv2.INTER_LINEAR).reshape(m, m, -1)
        k = np.clip(q * 2, 0, 1)[..., None]; cur = up + (c / np.maximum(q, 1e-6)[..., None] - up) * k
    return cur[..., 0] if one else cur


# ------------------------------------------------------------------ zones
@functools.lru_cache(None)
def _zones():
    def make():
        n = 1024; F = {k: v.astype(float) for k, v in tf.fields(n).items()}; P = F['P']; m = tf.hmap(n); H = gnm.head()
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        ext = 1 - F['inside']; front = ss(0.03, 0.09, z) * ext
        Z = {}
        Z['ext'] = ext; Z['front'] = front; Z['P'] = P; Z['N'] = F['N']
        Z['lips'] = tf.lip_mask(P, F) * (1 - F['sock'])
        Z['lipz'] = np.clip(tf.blur(np.maximum(Z['lips'], F['lips']), 8) * 3, 0, 1)
        Z['face'] = tf.blur(F['face'], 20)
        Z['dedge'] = np.minimum(F['dup'], F['dlo']); Z['dup'] = F['dup']; Z['dlo'] = F['dlo']; Z['dcorner'] = F['dcorner']; Z['dout'] = F['dout']
        Z['isup'] = ss(-0.001, 0.001, F['dlo'] - F['dup'])
        Z['sock'] = F['sock']; Z['socket'] = F['socket']; Z['dneck'] = F['dneck']
        Z['ears'] = np.clip(tf.blur(F['ears'], 4), 0, 1)
        Z['nostril'] = np.clip((1 - F['ao']) * 2.2 - 0.5, 0, 1) * ss(0.016, 0.010, x) * ss(0.25, 0.256, y) * ss(0.272, 0.264, y) * ss(0.11, 0.12, z)
        Z['cheek'] = blob(P, [0.040, 0.270, 0.11], [0.026, 0.022, 0.05]) * front
        Z['nose'] = np.clip(blob(P, [0, 0.266, 0.14], [0.016, 0.014, 0.03]) + 0.6 * blob(P, [0.014, 0.260, 0.128], [0.008, 0.008, 0.02]), 0, 1) * front
        Z['chin'] = blob(P, [0, 0.200, 0.125], [0.02, 0.014, 0.03]) * front
        Z['fore'] = blob(P, [0, 0.345, 0.11], [0.05, 0.022, 0.06]) * front
        Z['lid'] = np.exp(-(F['dup'] / 0.009) ** 2) * ext * ss(-0.004, 0.002, F['dlo'] - F['dup'])
        Z['under'] = blob(P, [0.030, 0.289, 0.11], [0.016, 0.007, 0.03]) * front
        Z['orbit'] = blob(P, [0.031, 0.302, 0.11], [0.022, 0.015, 0.04]) * front
        Z['mouth'] = blob(P, [0, 0.231, 0.13], [0.034, 0.018, 0.04]) * front
        Z['temple'] = blob(P, [0.066, 0.315, 0.07], [0.02, 0.02, 0.025]) * ext
        Z['browz'] = np.clip(1.8 * blob(P, [0.034, 0.320, 0.11], [0.032, 0.012, 0.07]), 0, 1) * front
        full, goat, mus = tf.beard_fields(P, F, Z['lips'])
        Z['beard'] = full; Z['goat'] = goat; Z['mus'] = mus
        Z['hair'] = tf.hairline(P)
        Z['ref'] = (((Z['cheek'] > 0.5) | (Z['fore'] > 0.6)) & (Z['hair'] < -0.012)).astype(float)
        Z['ao'] = np.clip(1 - (1 - F['wide']) * 2.0, 0.25, 1) * np.clip(F['ao'], 0, 1) ** 0.8
        Z['top'] = F['top']; Z['cav'] = F['cav']
        Z['thin'] = tf.thin_skin(n)
        Z['porez'] = (0.4 + 0.6 * np.clip(Z['nose'] * 1.2 + Z['cheek'] + 0.5 * Z['fore'] + 0.5 * Z['chin'], 0, 1)) * ext * (1 - Z['lips']) * ss(0.003, 0.010, Z['dedge'])
        Z['tzone'] = np.clip(0.9 * Z['nose'] + 0.6 * blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * Z['fore'] + 0.4 * Z['chin'] + 0.35 * blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
        Z['cov'] = m.cov.astype(float)
        pts = m.get(H.V, m.ST)
        for i, f in enumerate((35, 35, 90, 90, 220, 220)): Z[f'n{i}'] = m.img(tf.snoise(pts, f, 20 + i))
        Z['n6'] = m.img(tf.snoise(pts, 650, 40, 1)); Z['n7'] = m.img(tf.snoise(pts, 500, 41, 1))
        # metres per texel
        d = 0.5 * (np.linalg.norm(np.gradient(P, axis=0), axis=-1) + np.linalg.norm(np.gradient(P, axis=1), axis=-1))
        Z['mpt'] = tf.blur(np.clip(d, 1e-4, 2e-3), 6)
        return {k: np.asarray(v, f32) for k, v in Z.items()}
    return cached('zones1', make)


class Zones(dict):
    def __init__(self, n): super().__init__(); self.n = n
    def __missing__(self, k): v = self[k] = rs(_zones()[k], self.n); return v


@functools.lru_cache(4)
def zones(n=1024): return Zones(n)


@functools.lru_cache(4)
def below_jaw(n):
    """1 on the neck and under the jaw, 0 on the face."""
    Z = zones(n); P = Z['P']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    jaw = np.interp(th, [0, 0.4, 0.8, 1.2, 1.6, 3.2], [0.184, 0.190, 0.203, 0.222, 0.24, 0.24])
    return blur(S(0.0, -0.03, y - jaw) * Z['ext'], n / 150)


@functools.lru_cache(4)
def beard_shape(n):
    """Where a short beard grows thickest: full on chin and jaw, thinning up the cheek and down the neck."""
    Z = zones(n); P = Z['P']; u = n / 1024
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    top = np.interp(th, [0, 0.2, 0.3, 0.45, 0.7, 0.95, 1.15, 1.3], [0.2515, 0.250, 0.240, 0.236, 0.240, 0.250, 0.262, 0.285])
    bot = np.interp(th, [0, 0.4, 0.8, 1.2, 1.4], [0.165, 0.170, 0.182, 0.205, 0.22])
    m = S(-0.004, 0.016, top - y + Z['n2'] * 0.0015) * S(-0.008, 0.014, y - bot) * S(1.40, 1.30, th)
    m = np.maximum(m, Z['mus']) * (1 - Z['ears']) * Z['ext'] * (1 - np.clip(Z['nose'] * 2, 0, 1))
    return blur(m.astype(f32), 4 * u)


@functools.lru_cache(None)
def _rim():
    """Fields around the visible edge of the eyes: distance above the upper rim and below the lower rim (seen from the front,
    negative inside the opening), place along the opening (0 inner, 1 outer corner), and distance to each corner."""
    def make():
        from scipy.spatial import cKDTree
        P = _zones()['P'].astype(float); H = gnm.head(); out = {k: np.full(P.shape[:2], 1.0) for k in ('up', 'lo', 'cin', 'cout')}; out['f'] = np.zeros(P.shape[:2])
        for sg in (1, -1):
            U, L = lids.rim(sg); c = H.J[lids.eye_of(sg)]
            k = (sg * P[..., 0] > 0) & (np.linalg.norm(P - c, axis=-1) < 0.05)
            q = P[k]
            x0, x1 = U[0, 0], U[-1, 0]; f = (q[:, 0] - x0) / (x1 - x0)
            hu, hl = lids.height_at(U)(q[:, 0]), lids.height_at(L)(q[:, 0])
            beyond = np.maximum(np.maximum(-f, f - 1), 0) * abs(x1 - x0)
            du, dl = q[:, 1] - hu, hl - q[:, 1]
            out['up'][k] = np.where(beyond > 0, np.hypot(beyond, np.maximum(du, 0)) + np.maximum(-du, 0), du)
            out['lo'][k] = np.where(beyond > 0, np.hypot(beyond, np.maximum(dl, 0)) + np.maximum(-dl, 0), dl)
            out['f'][k] = f
            out['cin'][k] = np.linalg.norm(q[:, :2] - (U[0, :2] + L[0, :2]) / 2, axis=1)
            out['cout'][k] = np.linalg.norm(q[:, :2] - (U[-1, :2] + L[-1, :2]) / 2, axis=1)
        return {k: v.astype(f32) for k, v in out.items()}
    return cached('rim1', make)


@functools.lru_cache(4)
def rim(n): return {k: rs(v, n) for k, v in _rim().items()}


def ref_color(c):
    n = c.shape[0]; return np.median(c[zones(n)['ref'] > 0.5], 0).astype(f32)


# ------------------------------------------------------------------ tone
# Linear albedo along the tone scale, from measured skin reflectance.
TONES = np.array([[0.66, 0.41, 0.32], [0.60, 0.355, 0.265], [0.52, 0.295, 0.205], [0.42, 0.225, 0.145], [0.32, 0.163, 0.100],
                  [0.23, 0.113, 0.067], [0.158, 0.076, 0.044], [0.106, 0.051, 0.030], [0.070, 0.035, 0.022]], f32)
_TX = np.linspace(0, 1, len(TONES))


def tone_color(t, under=0.0):
    c = np.exp([np.interp(t, _TX, np.log(TONES[:, i])) for i in range(3)]).astype(f32)
    return c * (1 + V3(0.0, 0.05, -0.12) * under)


def tone_of(c):
    l = np.log(lum(TONES)); return float(np.interp(-np.log(max(float(lum(np.asarray(c))), 1e-3)), -l, _TX))


def retone(c, src, dst):
    """Move albedo from one mean tone to another, keeping relative variation in optical density."""
    src, dst = np.asarray(src, f32), np.asarray(dst, f32)
    return np.clip(c * (dst / np.maximum(src, 1e-4)), 0, 0.95).astype(f32)


# ------------------------------------------------------------------ base from the source maps
LUMW = V3(0.2126, 0.7152, 0.0722)
BLOOD = V3(0.05, -0.15, -0.14)      # log change for a flush of blood
MELANIN = V3(-0.10, -0.16, -0.22)   # log change for a little more pigment


@functools.lru_cache(4)
def _features(n):
    """Where the source skin's own structure matters: around eyes, nostrils, lips and ears."""
    Z = zones(n); u = n / 1024
    f = np.maximum.reduce([S(0.016, 0.006, Z['dedge']), np.clip(Z['lipz'], 0, 1), np.clip(blur(Z['nostril'], 6 * u) * 4, 0, 1), Z['ears'], 1 - Z['ext']])
    return blur(f.astype(f32), 4 * u)


@functools.lru_cache(4)
def _lips(n):
    """Vermilion, the line where the lips meet, and the fine vertical lines across them."""
    Z = zones(n); P = Z['P']; u = n / 1024
    x, y = P[..., 0], P[..., 1]
    lip = S(0.3, 0.9, blur(Z['lips'], 2.2 * u)) * (1 - Z['sock'])
    t = np.clip(np.abs(x) / 0.025, 0, 1)
    mid = 0.2318 - 0.0012 * t ** 2
    seam = (np.exp(-((y - mid) / 0.0016) ** 2) * S(0.027, 0.022, np.abs(x)) * S(0.105, 0.115, P[..., 2])).astype(f32)
    seam = np.maximum(seam, (np.exp(-(((np.abs(x) - 0.0255) / 0.002) ** 2 + ((y - 0.2307) / 0.002) ** 2)) * 0.6).astype(f32))
    q = grain.tiled(grain.band(512, 1.2, 4, 77, (1.0, 7.0)), n, 4)
    lines = np.clip(q - 0.3, 0, 2) * 0.6
    return lip.astype(f32), seam, lines.astype(f32)


@functools.lru_cache(4)
def _src(n):
    """Per source skin: (mean colour, broad variation, fine detail), both as log ratios to the mean."""
    Z = zones(n); u = n / 1024; L, D = skinkit.get('light', n), skinkit.get('dark', n) / skinkit.dark_gain()
    feat = _features(n); out = []
    for c in (L, D):
        r = ref_color(c); rel = np.log(np.maximum(c, 1e-4) / r).astype(f32)
        lip, seam, lines = _lips(n)
        ring = np.clip(Z['lipz'] * 1.5, 0, 1).astype(f32)
        outside = np.maximum(1 - np.clip(blur(Z['lips'], 4 * u) * 3, 0, 1), 1e-3).astype(f32)
        m_ = min(n, 512); rel = mix(rel, rs(fill(rs(rel, m_), (rs(outside, m_) > 0.9).astype(f32)), n), 1 - outside)
        low = blur(rel, 10 * u); fine = rel - low
        # the source carries a beard shadow, pale outer cheeks and a dark band under the jaw.
        # On open skin keep only a trace of its broad variation.
        l_ = (low * LUMW).sum(-1, keepdims=True); ch = low - l_
        calm = 0.10 * np.tanh(l_ / 0.10) + 0.06 * np.tanh(ch / 0.06)
        calm = calm * (1 - 0.7 * np.clip(blur(Z['beard'], 20 * u) * 1.5, 0, 1))[..., None] * S(0.12, 0.2, Z['P'][..., 1])[..., None]
        # lips are drawn afresh: the source's are blurred and ringed with grey
        broad = mix(calm.astype(f32), low, feat * (1 - ring))
        fine = mix((0.5 * np.tanh(fine / 0.5)).astype(f32), fine, feat * (1 - ring))
        deep = len(out) == 1
        tone_ = V3(-0.12, -0.26, -0.14) if deep else V3(-0.14, -0.50, -0.50)
        # the upper lip faces down and reads a little deeper
        upper = S(0.229, 0.236, Z['P'][..., 1])
        broad = broad + lip[..., None] * tone_ * (1 + 0.25 * upper)[..., None] + (seam * 0.45)[..., None] * V3(-1.0, -1.2, -1.2)
        fine = fine + (lines * lip)[..., None] * V3(-0.06, -0.09, -0.09)
        out.append((r, broad.astype(f32), fine.astype(f32)))
    return out


def _blend(tone, n, i):
    (_, *A), (_, *B) = _src(n); k = float(S(0.25, 0.8, tone))
    return A[i] + (B[i] - A[i]) * k


@functools.lru_cache(4)
def _zones_prior(n):
    """Blood and pigment as they lie on most faces: redder cheeks, nose, ears and chin, a warmer forehead,
    thinner, cooler skin under the eyes."""
    Z = zones(n); P = Z['P']; ext = Z['ext']
    b = lambda c, r: blob(P, c, r).astype(f32) * ext
    blood = np.clip(b([0.042, 0.268, 0.105], [0.030, 0.026, 0.05]) * 0.8 + Z['nose'] * 0.8 + Z['ears'] * 0.9 + Z['chin'] * 0.35
                    + b([0.062, 0.27, 0.07], [0.02, 0.03, 0.04]) * 0.35, 0, 1)
    warm = b([0, 0.345, 0.11], [0.06, 0.025, 0.06])
    under = np.clip(b([0.030, 0.290, 0.11], [0.018, 0.008, 0.03]) + 0.5 * Z['orbit'], 0, 1)
    return blood, warm, under


def prior(tone, n=1024):
    """Broad colour of plain skin of this tone, as log ratios to its mean."""
    blood, warm, under = _zones_prior(n); k = 1 - 0.5 * float(S(0.4, 0.85, tone))
    p = _blend(tone, n, 0) + (blood * 0.45 * k)[..., None] * BLOOD + (warm * 0.25 * k)[..., None] * V3(0.0, 0.03, -0.10) + (under * 0.6)[..., None] * V3(-0.08, -0.11, -0.07)
    return p.astype(f32)


def fine_detail(tone, n=1024):
    return _blend(tone, n, 1).astype(f32)


def base(tone, n=1024, color=None):
    """Parametric albedo for a tone, blended between the light and deep source skins."""
    rel = prior(tone, n) + fine_detail(tone, n)
    dst = tone_color(tone) if color is None else np.asarray(color, f32)
    return np.clip(dst * np.exp(rel), 0, 0.95).astype(f32), dst


# ------------------------------------------------------------------ relief and shared layers
@functools.lru_cache(4)
def occlusion(n):
    """Ambient occlusion of the head, with some of the shelter that brow, nose and chin give from light overhead."""
    Z = zones(n); u = n / 1024
    src = norm([0, 1, 0.5]); nl = np.clip((Z['N'] @ src.astype(f32)) * 0.8 + 0.2, 0, 1)
    shelter = np.clip(blur(Z['top'], 3 * u) / np.maximum(blur(nl, 3 * u) * 0.75, 0.25), 0, 1)
    shelter = mix(np.ones_like(shelter), shelter, S(0.2, 0.5, nl))
    ao = Z['ao'] ** 1.3 * (0.72 + 0.28 * shelter)
    return np.clip(ao, 0.1, 1).astype(f32)


@functools.lru_cache(4)
def relief(n):
    """Source relief in units of about 0.1 mm, cleaned of transfer faults. (fine, age)"""
    Z = zones(n); u = n / 1024
    conf = S(0.5, 0.95, blur(skinkit.get('conf', n), 3 * u)) * Z['ext'] * S(0.02, 0.06, Z['dneck'])
    h = skinkit.get('height', n) * 100
    h = h - blur(h, 12 * u) * 0.7
    h = np.tanh(h / 1.5) * 1.5
    # even out strength and replace gaps with synthesised pores
    en = np.sqrt(blur(h * h, 20 * u)) + 0.1; h = h * np.clip(0.45 / en, 0.5, 1.6)
    tile = grain.tiled(grain.micro(), n, 16) * 1.6
    calm = S(0.002, 0.006, Z['dedge']) * (1 - Z['nostril']) * S(0.15, 0.19, Z['P'][..., 1])
    h = mix(tile * 0.8, h * 0.8 + tile * 0.4, conf * calm)
    a = skinkit.get('age', n) * 30
    # the source's age folds are broad and swollen; keep their creases
    a = a - blur(a, 10 * u) * 0.6
    a = np.tanh(a / 2.0) * 2.0 * conf * S(0.004, 0.010, Z['dedge']) * (1 - Z['lips']) * S(0.14, 0.18, Z['P'][..., 1]) * (1 - Z['ears'])
    return h.astype(f32), a.astype(f32)


@functools.lru_cache(None)
def _wrinkles():
    """Expression folds as signed relief: forehead; around the eyes; glabella and beside the mouth."""
    def make():
        n = 1024; Z = zones(n); P = Z['P']; _, a = relief(n); w = [np.asarray(c, f32) for c in tf.wrinkle_canvas()]
        x, y = np.abs(P[..., 0]), P[..., 1]
        fore = S(0.325, 0.335, y) * S(0.06, 0.045, x) * Z['front']
        # beside and below the eye, clear of the brow
        eye = S(0.028, 0.012, Z['dedge']) * S(0.003, 0.007, Z['dedge']) * Z['ext'] * np.maximum(S(0.300, 0.294, y), S(0.044, 0.05, x) * S(0.312, 0.305, y)) * S(0.018, 0.026, x)
        glab = blob(P, [0.0, 0.318, 0.12], [0.012, 0.012, 0.05]).astype(f32) * Z['front']
        fold = blob(P, [0.032, 0.243, 0.12], [0.012, 0.025, 0.05]).astype(f32) * Z['front'] * (1 - Z['lipz'])
        a = blur(a, 1.5)
        out = []
        for c, zone, g, k in ((w[0], fore, 0.7, 0.2), (w[1], eye, 0.6, 0.18), (w[2], np.maximum(glab, fold), 0.6, 0.12)):
            out.append(np.clip(-c * g + a * zone * k, -1.5, 1.5) / 1.5)
        return np.stack(out, -1).astype(f32)
    return cached('wrinkles3', make)


def scalp_map(n=256):
    """Where hair grows, for tinting under runtime hair."""
    Z = zones(512); return rs(S(-0.006, 0.012, Z['hair'] + Z['n5'] * 0.001) * (1 - Z['ears']) * Z['ext'], n)


def wrinkle_map(n=512): return np.clip(rs(_wrinkles(), n) + 0.5, 0, 1)   # doubled for storage; the shader halves it


def detail_map(n=512):
    """Tileable micro relief: normal x, y and cavity."""
    h = grain.micro(n)
    nr = height_to_normal(h, 5.0, True)
    cav = np.clip(0.8 + h * 0.9, 0, 1)
    return np.dstack([nr[..., 0], nr[..., 1], cav])


def normal_map(h, n, k=1.0):
    """h in units of about 0.1 mm -> OpenGL tangent normal, corrected for texel density."""
    Z = zones(n); mpt = Z['mpt'] * 1024 / n * 1000   # mm per texel
    return height_to_normal(h * 0.1 * k / np.maximum(mpt, 0.08), 1.0).astype(f32)


def pack_normal(nm, n, extra=None):
    """Resize a normal map and amplify its slopes so that lossy storage keeps them. Returns (map, factor to undo it).
    With `extra`, the third channel carries that instead of z."""
    s = nm[..., :2] * 2 - 1; s = s / np.maximum(nm[..., 2:] * 2 - 1, 0.2); s = rs(s, n)
    k = float(np.clip(0.35 / max(np.percentile(np.abs(s), 99.5), 1e-3), 1, 6))
    v = norm(np.dstack([s * k, np.ones(s.shape[:2])])) * 0.5 + 0.5
    if extra is not None: v[..., 2] = rs(extra, n)
    return v.astype(f32), round(1 / k, 4)


@functools.lru_cache(16)
def brow_layer(thick, arch, density, bushy, seed, tilt=0.0):
    return tf.brow_strip(thick=thick, arch=arch, density=density, bushy=bushy, seed=seed, tilt=tilt, length=1.0)


def brows(n, r, rng):
    b = r['brows']; male = r['sexK']; kid = r['age'] < 14
    q = lambda v: round(float(v) * 10) / 10
    thick = b.get('thickness'); thick = (0.55 + 0.9 * thick) if thick is not None else lerp(0.85, 1.25, male) * rng.uniform(0.9, 1.15) * (1.0 if kid else 1)
    arch = b.get('arch'); arch = 0.4 + 1.2 * arch if arch is not None else (0.6 if kid else lerp(1.15, 0.7, male))
    dens = b.get('density'); dens = 0.5 + dens if dens is not None else (0.85 if kid else 1.05)
    bushy = float(np.clip((r['age'] - 50) / 30, 0, 1)) * male
    c = brow_layer(q(thick), q(arch), q(dens), q(bushy), int(rng.integers(4)))
    return np.clip(rs(tf.front_to_uv(c, 1024, tf.BROW_BOX), n), 0, 1)


@functools.lru_cache(4)
def stubble_tex(n):
    u = n / 1024
    a = tf.strand_noise(n, 3, int(3 * u), 0.5 / u, 0.1); b = tf.strand_noise(n, 4, int(3 * u), 0.5 / u, -0.35)
    return np.maximum(a, b).astype(f32)


def _spots(n, rng, count, rmin, rmax, where):
    Z = zones(n); P = Z['P']; out = np.zeros((n, n), f32)
    idx = np.argwhere(where[::8, ::8] > 0.6) * 8
    if not len(idx): return out
    for i, j in idx[rng.integers(len(idx), size=count)]:
        r = rng.uniform(rmin, rmax); R = int(r / 0.0003 * n / 1024 * 3) + 2
        sl = (slice(max(i - R, 0), i + R), slice(max(j - R, 0), j + R))
        d = ((P[sl] - P[i, j]) ** 2).sum(-1) / (r * r)
        out[sl] = np.maximum(out[sl], np.exp(-d) * rng.uniform(0.5, 1.0))
    return out


SCAR_AT = {'cheekL': (0.042, 0.255), 'cheekboneL': (0.05, 0.283), 'browL': (0.035, 0.322), 'forehead': (0.01, 0.345), 'chin': (0.005, 0.2), 'upperLip': (0.008, 0.245),
           'nose': (0.0, 0.285), 'jawL': (0.05, 0.225), 'templeL': (0.062, 0.315), 'mouthCornerL': (0.028, 0.228), 'throat': (0.0, 0.168), 'neckL': (0.04, 0.175), 'eyeL': (0.032, 0.30)}


def scars(n, lst, rng):
    c = tf.Canvas(1024)
    for s in lst or []:
        at = s.get('at', 'cheekL'); sg = -1 if at.endswith('R') else 1
        key = at[:-1] + 'L' if sg < 0 else at
        if key not in SCAR_AT: continue
        p = np.array(SCAR_AT[key]) * [sg, 1]
        a = np.radians(s.get('angle', 70)); L = s.get('len', 0.03); d = np.array([np.cos(a) * sg, np.sin(a)]) * L / 2
        bend = s.get('curve', 0.5 if s.get('shape') == 'crescent' else 0.0)
        mid = p + rng.normal(0, 0.002, 2) + np.array([-d[1], d[0]]) * bend * 2 * sg
        tf.tapered(c, tf.bez(p - d, mid, p + d), 1.0, s.get('width', 0.0015) / 0.24 * 1024 * 1.5)
    return rs(tf.front_to_uv(c.a, 1024), n) if lst else np.zeros((n, n), f32)


def bruises(lst):
    """Per head vertex strength of bruises the runtime can switch on and off."""
    H = gnm.head(); V = H.V; out = np.zeros(len(V))
    at = {**SCAR_AT, 'underEyeL': (0.032, 0.286)}
    for s in lst:
        n = s.get('at', 'underEyeL'); sg = -1 if n.endswith('R') else 1
        x, y = at.get(n[:-1] + 'L' if sg < 0 else n, at['underEyeL']); r = s.get('size', 0.014)
        d = np.hypot((V[:, 0] - sg * x) / (r * 1.3), (V[:, 1] - y) / r)
        out = np.maximum(out, np.exp(-d * d) * s.get('k', 1.0) * ss(0.05, 0.08, V[:, 2]) * H.g('skin_exterior'))
    return out


def settle(c, tone, k=0.7):
    """Photographs often render skin greyer than it is. Bring a mean colour that is duller than measured skin
    of the same tone back toward it, keeping its brightness."""
    c = np.asarray(c, f32); t = tone_color(tone); t = t * (float(lum(c)) / float(lum(t)))
    sat = lambda v: float(np.log(v[0] / max(v[2], 1e-4)))
    return (np.exp(mix(np.log(c), np.log(t), k if sat(c) < sat(t) else k * 0.3))).astype(f32)


def unshade(col, avg, brow, n, male, old):
    """Ease what is left of the photograph's lighting: broad shading and grey glints. Colour variation stays."""
    Z = zones(n); u = n / 1024; avg = np.asarray(avg, f32)
    lg = np.log(np.maximum(col, 1e-4) / avg).astype(f32)
    L = (lg * LUMW).sum(-1); ch = lg - L[..., None]
    keep = np.clip(np.clip(blur(brow, 3 * u) * 3, 0, 1) + Z['lipz'] + S(0.010, 0.004, Z['dedge']) + Z['nostril'] * 1.5, 0, 1)
    beard = blur(Z['beard'], 10 * u) * male
    w = np.maximum(((1 - keep) * Z['ext'] * S(0.0, -0.01, Z['hair'])).astype(f32), 1e-3)
    lo = mblur(L, w, 14 * u); mid = mblur(L, w, 4 * u)
    free = (1 - keep) * Z['ext']
    k = (0.5 - 0.25 * min(old, 1)) * (1 - 0.75 * beard) * free
    L2 = L - np.clip(lo, -0.8, 0.4) * k
    cs = mblur(ch, w, 3 * u); cw = mblur(ch, w, 30 * u)
    grey = np.maximum((cw[..., 0] - cw[..., 2]) - (cs[..., 0] - cs[..., 2]), 0)
    glint = S(0.02, 0.10, grey + np.maximum(mid - lo, 0) * 0.5) * free * (1 - 0.6 * beard)
    L2 = L2 - np.maximum(mid - lo, 0) * glint * 0.8
    ch = ch + (cw - cs) * (glint * 0.8)[..., None]
    return (avg * np.exp(L2[..., None] + ch)).astype(f32)


# ------------------------------------------------------------------ one head
def compose(r, ident=None, n=1024, hair=None, paint=()):
    """Maps for one resolved recipe. ident: portrait.load() result or None. hair: linear hair colour.
    Returns dict(albedo (linear), normal, mask (ao, rough, spec), avg, brow)."""
    from . import head as hd, recipe
    Z = zones(n); u = n / 1024; P = Z['P']; sk = r['skin']; rng = np.random.default_rng(r['seed'] + 77)
    minor = recipe.is_minor(r)
    if minor: ident = None
    kid, old = hd.age_k(r['age']); male = r['sexK']
    tone = float(sk['tone']); deep = float(S(0.4, 0.85, tone))
    ext, lips = Z['ext'], Z['lips']
    def nz(i):
        a = rng.uniform(0, 6.283); return np.cos(a) * Z[f'n{2 * i}'] + np.sin(a) * Z[f'n{2 * i + 1}']
    n0, n1, n2 = nz(0), nz(1), nz(2)
    fine, aged = relief(n)
    weather = sk.get('weathering', 0.15 + 0.3 * old)
    wr = sk.get('wrinkles', old)
    hair = np.asarray(hair if hair is not None else [0.02, 0.015, 0.012], f32)
    clear = Z['face'] * (1 - Z['lipz']) * S(0.010, 0.02, Z['dedge'])

    if ident is not None:
        col = ident['albedo'].copy(); src = np.asarray(ident['info']['skin'], f32)
        own = hd.age_k(ident['info']['age'])[1]
        v2 = ident['info'].get('v', 1) >= 2
        if not v2: col = unshade(col, src, ident['brow'], n, male, own)
        avg = tone_color(tone, sk.get('undertone', 0)) if abs(tone - ident['info']['tone']) > 1e-3 or sk.get('undertone') else settle(src, tone) * float(lum(tone_color(tone)) / lum(src))
        if sk.get('color'): avg = lin(hexc(sk['color'])) if isinstance(sk['color'], str) else np.asarray(sk['color'], f32)
        col = retone(col, src, avg)
        bj = below_jaw(n)
        if not v2:
            # below the jaw a portrait holds shadow and stretched texels: keep a little of its tone and none of its edges
            lg = np.log(np.maximum(col, 1e-4) / np.asarray(avg, f32))
            lb = fine_detail(tone, n)
            above = ((bj < 0.05) & (P[..., 1] < 0.25) & (Z['ext'] > 0.5) & (Z['lipz'] < 0.1)).astype(f32)
            low = np.clip(blur(fill(mblur(lg, np.maximum(above, 1e-3), 10 * u), above, np.zeros(3)), 20 * u), -0.4, 0.15)
            low = low * (1 - 0.8 * S(0.19, 0.12, P[..., 1]))[..., None]
            col = mix(col, np.asarray(avg, f32) * np.exp(low + lb * 0.7), bj)
            lg = np.log(np.maximum(col, 1e-4)); ring = Z['lipz'] * (1 - 0.7 * lips)
            ref_ = mblur(lg, np.maximum((1 - Z['lipz']) * Z['ext'], 1e-3), 14 * u)
            over = np.maximum(lg - ref_, 0)
            col = np.exp(lg - over * (np.clip(ring * 1.3, 0, 1) * (0.4 + 0.55 * deep))[..., None]).astype(f32)
        brow = ident['brow']
        # facial hair in the photograph: matte, and without pores
        beard_ = np.zeros((n, n), f32)
        if male > 0.5:
            bs = beard_shape(n); bz = (bs > 0.7) & (Z['lipz'] < 0.1)
            if bz.any():
                amt = float(np.clip(-np.log(max(float(np.median(lum(col[bz]))), 1e-4) / float(lum(avg))) / 0.5, 0, 1))
                beard_ = (bs * amt * (1 - lips)).astype(f32)
        extra = max(wr - own, 0) if 'wrinkles' not in sk else wr
        h = fine * 0.6 * (0.5 + 0.5 * Z['porez']) + aged * (0.05 + 0.5 * extra + 0.25 * own * bj)
        # folds and creases read from the photograph itself
        L = np.log(np.maximum(lum(col), 1e-3)); g = ext * (1 - np.clip(blur(brow, 3 * u) * 2, 0, 1)) * S(0.003, 0.008, Z['dedge']) * (1 - np.clip(blur(Z['nostril'], 4 * u) * 3, 0, 1))
        g = g * (1 - 0.6 * np.clip(Z['lipz'], 0, 1) * (1 - lips))
        mid = blur(L, 0.8 * u) - blur(L, 8 * u)
        h = h + np.tanh(mid / 0.12) * 1.1 * g * (0.35 + 0.9 * min(old, 1)) * (1 - 0.6 * Z['beard'] * male)
        k_add = 0.5
    else:
        avg = tone_color(tone, sk.get('undertone', 0))
        if sk.get('color'): avg = lin(hexc(sk['color'])) if isinstance(sk['color'], str) else np.asarray(sk['color'], f32)
        col, avg = base(tone, n, avg)
        # the source has tired, shadowed eyes
        la = np.log(np.maximum(np.asarray(avg, f32), 1e-4)); lg = np.log(np.maximum(col, 1e-4)); low = blur(lg, 10 * u)
        ease = (0.45 + 0.4 * min(kid, 1)) * (1 - 0.6 * min(old, 1)) * np.clip(Z['orbit'] * 1.6 + Z['under'], 0, 1) * S(0.001, 0.005, Z['dedge'])
        col = np.exp(lg - np.minimum(low - la, 0) * ease[..., None]).astype(f32)
        if kid > 0.2:   # children's skin is smoother and more even
            lg = np.log(np.maximum(col, 1e-4)); low = blur(lg, 12 * u)
            even = la + (low - la) * 0.5
            col = np.exp(mix(lg, even + (lg - low) * 0.45, 0.8 * min(kid, 1) * (1 - blur(lips, 2 * u)) * S(0.002, 0.006, Z['dedge']) * (1 - Z['nostril'])))
        brow = brows(n, r, rng)
        h = fine * 0.7 * (0.5 + 0.5 * Z['porez']) * (1.0 - 0.5 * min(kid, 1)) * lerp(0.85, 1.1, male) + aged * (0.1 + 0.9 * wr) * (1 - min(kid, 1))
        k_add = 1.0
        RED = V3(0.06, -0.16, -0.16); k = (1 - 0.5 * deep) * (0.6 + sk.get('redness', 0.4))
        def tint(m, rgb, s=1.0):
            nonlocal col; col = col * (1 + (m * s)[..., None] * np.asarray(rgb, f32))
        tint(Z['cheek'] * np.clip(0.9 + 0.2 * n1, 0.5, 1.3), RED, k * (0.5 + 0.4 * min(kid, 1))); tint(Z['nose'], RED, k * 0.4); tint(Z['ears'], RED, k * 0.3)
        tint(n1, RED, k * 0.12); tint(n2, RED, k * 0.1)
        tint(n0, V3(1, 1, 1), 0.025); tint(n2, V3(1, 1, 1), 0.015)
        tint(Z['under'], V3(-0.10, -0.13, -0.08), (0.2 + 0.8 * old) * (1 - 0.8 * min(kid, 1)))
        if male > 0.5 and not minor: tint(blur(Z['beard'], 12 * u) * (1 - lips), V3(-0.10, -0.07, -0.03), 0.8 * (1 - 0.5 * deep))
        # lips a touch livelier on young and female faces
        tint(blur(lips, 2 * u), V3(0.04, -0.12, -0.08), max(1 - 0.6 * male, 0.8 * min(kid, 1)) * (1 - 0.5 * deep))

    def tint(m, rgb, s=1.0):
        nonlocal col; col = (col * (1 + (m * s)[..., None] * np.asarray(rgb, f32))).astype(f32)

    bare = ((1 - Z['lipz']) * (1 - np.clip(brow, 0, 1)) * ext).astype(f32)
    if ident is not None:
        # blood shows through cheeks, nose and ears
        k = (0.4 + sk.get('redness', 0.0)) * (1 - 0.5 * deep) * (1 - 0.4 * min(old, 1))
        RED = V3(0.05, -0.14, -0.13)
        tint(np.clip(Z['cheek'] + Z['nose'] * 0.8 + Z['ears'] * 0.5 + Z['chin'] * 0.3, 0, 1) * bare, RED, k)
    # mottling of blood and pigment at the scale of a few millimetres, everywhere on the skin
    mo = np.roll(grain.tiled(grain.mottle(), n, 6), tuple(int(v) for v in rng.integers(0, 80, 2)), (0, 1))
    mk_ = (0.55 if ident is not None else 1.0) * (1 - 0.5 * min(kid, 1)) * (1 + 0.5 * min(old, 1)) * bare
    col = (col * np.exp((mo[..., 0] * mk_ * 0.16 * (1 - 0.5 * deep))[..., None] * BLOOD + (np.maximum(mo[..., 1] - 0.4, -0.6) * mk_ * 0.10)[..., None] * MELANIN)).astype(f32)
    # freckles, age spots, moles
    fr = sk.get('freckles', 0.0 if ident is not None else float(rng.random() ** 2 * 0.6 * (1 - deep)))
    if fr > 0.02:
        f = S(2.2 - 1.2 * fr, 2.9 - 1.2 * fr, Z['n7'] * (1 if rng.random() < 0.5 else -1)) * np.clip(Z['nose'] + Z['cheek'] * 1.3 + 0.3 * fr, 0, 1) * clear
        tint(f, V3(-0.12, -0.25, -0.32), 0.5 + 0.6 * fr)
    if wr > 0.2 or weather > 0.4:
        sp = S(2.5 - 0.6 * wr, 3.2 - 0.4 * wr, Z['n6'] * (1 if rng.random() < 0.5 else -1)) * clear
        tint(sp, V3(-0.10, -0.18, -0.24), (0.5 + wr) * k_add)
        tint(np.clip(Z['cheek'] + Z['nose'] * 0.6, 0, 1) * np.clip(0.6 + 0.4 * n1, 0, 1), V3(0.05, -0.10, -0.12), weather * k_add * (1 - 0.5 * deep))
    moles = sk.get('moles', 0 if ident is not None else int(rng.integers(0, 4)))
    moles = int(moles * 6) if isinstance(moles, float) and moles <= 1 else int(moles)
    if moles: tint(_spots(n, rng, moles, 0.0006, 0.0013, clear), V3(-0.35, -0.45, -0.5), 0.8)
    if sk.get('tan') and not minor: tint(np.clip(Z['face'] + Z['nose'], 0, 1) * (1 - Z['orbit']), V3(-0.1, -0.16, -0.2), sk['tan'])
    # creases hold a little shadow and colour
    crease = np.clip(-(h - blur(h, 6 * u)), 0, 2)
    if ident is None: tint(crease * (0.3 + wr), V3(-0.06, -0.09, -0.09))
    sc = scars(n, sk.get('scars'), rng)
    if sk.get('scars'):
        col = mix(col, col * V3(1.12, 1.0, 1.02) + 0.02, sc * 0.6); h = h - sc * 2.0

    # ---- hair on the skin
    hairm = beard_ * 0.6 if ident is not None else np.zeros((n, n), f32)
    st = 0.0 if minor else sk.get('stubble', 0.0)
    if st > 0.02:
        zone = {'goatee': 'goat', 'moustache': 'mus'}.get(sk.get('beard'), 'beard')
        bz = np.clip(Z[zone] * (0.85 + 0.15 * n1), 0, 1) * (1 - lips)
        tex = stubble_tex(n)
        col = mix(col, col * V3(0.78, 0.80, 0.86), bz * min(st * 1.2, 0.8))
        a = np.clip(bz * tex * (0.4 + st), 0, 1) * 0.85
        col = mix(col, hair + 0.01, a); hairm = np.maximum(hairm, bz * st * 0.7); h = h + a * 0.8
    bc = r['brows'].get('color'); bc = (lin(hexc(bc)) if isinstance(bc, str) else np.asarray(bc, f32)) if bc is not None else np.minimum(hair * 0.9, hair * 0.5 + 0.03) + 0.004
    if ident is None: col = mix(col, mix(np.broadcast_to(bc, col.shape), col * 0.3, 0.2), brow * 0.92)
    hairm = np.maximum(hairm, brow)
    # makeup
    mk = None if minor else sk.get('makeup')
    gloss = 0.0
    if mk:
        if mk.get('lips'):
            lc = lin(hexc(mk['lips'])) if isinstance(mk['lips'], str) else np.asarray(mk['lips'], f32)
            sh = np.clip(lum(col) / max(float(np.median(lum(col)[lips > 0.7])), 1e-3), 0.5, 1.4)[..., None]
            col = mix(col, lc * sh, blur(lips, 1.5 * u) * mk.get('amount', 0.8)); gloss = 0.12
        e = mk.get('eyes', 0)
        if e:
            col = mix(col, col * V3(0.55, 0.45, 0.45), blur(Z['lid'], 3 * u) * e * 0.8)
            col = mix(col, V3(0.02, 0.015, 0.015), S(0.005, 0.002, Z['dup']) * Z['isup'] * ext * e)
        if mk.get('blush'): tint(Z['cheek'], V3(0.08, -0.2, -0.15), mk['blush'])

    # ---- around the eyes, measured from the edge that shows
    R = rim(n); up, lo, f = R['up'], R['lo'], R['f']
    near = np.minimum(np.abs(up), np.abs(lo)); inside = ((up < 0) & (lo < 0)).astype(f32)
    dist = np.where(inside > 0, 0, np.minimum(np.maximum(up, 0) + (up < 0), np.maximum(lo, 0) + (lo < 0))).astype(f32)
    dist = np.minimum(dist, 0.05); isup = S(-0.0005, 0.0005, up - lo)
    along = S(0.08, 0.3, f) * S(1.06, 0.92, f)
    if ident is not None:
        # photographed lashes and glints smear over the margin: replace only the innermost band, keeping the grain
        ring = ((dist > 0.0025) & (dist < 0.007) & (ext > 0.5)).astype(f32)
        m_ = min(n, 512); sub = rs(fill(rs(col, m_), (rs(ring, m_) > 0.6).astype(f32), avg), n)
        lg = np.log(np.maximum(col, 1e-4)); ls = np.log(np.maximum(sub, 1e-4))
        # glints on the wet margin and the darkest smears go; the soft shading of the lids stays
        nr_ = S(0.007, 0.002, dist) * ext * (1 - np.clip(brow, 0, 1))
        d_ = lg - ls; dL = (d_ * LUMW).sum(-1, keepdims=True)
        lim = np.where(dL > 0, 0.06 * np.tanh(dL / 0.06), 0.35 * np.tanh(dL / 0.35))
        d2 = lim + 0.15 * np.tanh((d_ - dL) / 0.15)
        lg = lg + (d2 - d_) * nr_[..., None]
        col = mix(np.exp(lg).astype(f32), sub * 0.9, S(0.0016, 0.0004, dist) * ext)
    # lids are thin and a little flushed
    own_ = 0.6 if ident is not None else 1.0
    tint(np.exp(-(dist / 0.006) ** 2) * ext, V3(0.02, -0.07, -0.07), (0.8 - 0.4 * deep) * own_)
    dark = np.minimum(avg * V3(0.16, 0.12, 0.11), 0.05)
    wet = mix(avg, V3(0.42, 0.21, 0.19) * (0.6 + 0.8 * float(lum(avg))), 0.5)
    # the wet margin of the lower lid, then a broken line of lower lashes
    water = S(0.0013, 0.0004, lo) * (1 - isup) * S(-0.05, 0.1, f) * S(1.05, 0.95, f)
    col = mix(col, wet, water * (0.5 - 0.2 * min(kid, 1)))
    grainy = np.clip(0.6 + 0.8 * stubble_tex(n) + 0.3 * n2, 0, 1.2)
    lash2 = np.exp(-((lo - 0.0019) / 0.0008) ** 2) * (1 - isup) * S(0.25, 0.5, f) * S(1.05, 0.9, f)
    col = mix(col, dark, np.clip(0.25 * lash2 * grainy * own_, 0, 1))
    # upper lash line, thickest toward the outer third
    th = 0.0010 + 0.0007 * S(0.2, 0.8, f)
    lash = S(1.2, 0.1, up / th) * isup * along
    col = mix(col, dark, np.clip((0.7 - 0.15 * male - 0.15 * min(kid, 1)) * lash * (0.8 + 0.25 * grainy), 0, 1))
    col = mix(col, dark, 0.12 * np.exp(-(np.maximum(up, 0) / 0.0035) ** 2) * isup * along)
    # caruncle and the shade in the outer corner
    col = mix(col, wet * 0.9, np.exp(-(R['cin'] / 0.0024) ** 2) * 0.6)
    col = mix(col, col * 0.8, np.exp(-(R['cout'] / 0.002) ** 2) * 0.5)
    col = mix(col, mix(np.broadcast_to(wet * 0.8, col.shape), dark * 1.5, isup * along), np.maximum(inside, Z['socket']) * 0.9)
    col = col * (1 - 0.55 * Z['nostril'])[..., None]

    # ---- scalp and paint from other modules
    scalp = r['hair'].get('scalp', 1.0)
    painted = False
    for layer, m, c in paint:
        c = hair if c is None else np.asarray(c, f32)
        if layer in ('scalp', 'stubble'):
            a = np.clip(m * (0.75 + 0.5 * stubble_tex(n)) if layer == 'stubble' else m * (0.8 + 0.4 * stubble_tex(n)), 0, 1)
            col = mix(col, mix(col * 0.6, np.broadcast_to(c, col.shape), 0.85), a * 0.92); hairm = np.maximum(hairm, m); painted |= layer == 'scalp'
        elif layer == 'ao': pass
        else: col = mix(col, col * c if layer == 'tattoo' else c, m)
    if not painted and scalp > 0:
        rec = r['hair'].get('recede', 0.012 * old * male)
        hl = rs(tf.hairline(_zones()['P'].astype(float), rec), n) if rec else Z['hair']
        m = S(-0.004, 0.010, hl + n2 * 0.0015 + n1 * 0.002) * (1 - Z['ears']) * scalp
        a = np.clip(m * (0.7 + 0.6 * stubble_tex(n)), 0, 1)
        col = mix(col, mix(col * 0.6, np.broadcast_to(hair, col.shape), 0.85), a * 0.92); hairm = np.maximum(hairm, m)

    # inside the mouth
    depth = S(0.075, 0.125, P[..., 2] + np.abs(P[..., 0]) * 0.6)
    col = mix(col, mix(np.broadcast_to(V3(0.03, 0.007, 0.006), col.shape), V3(0.20, 0.05, 0.045), depth), Z['sock'])
    neck = S(0.005, 0.06, Z['dneck'])
    col = mix(np.broadcast_to(avg, col.shape), col, neck)

    # ---- masks
    ao = occlusion(n) * (1 - (0.06 - 0.05 * min(kid, 1)) * Z['orbit'])
    if kid > 0.2: ao = mix(ao, np.maximum(ao, 0.85), 0.6 * min(kid, 1) * Z['orbit'] * Z['ext'])
    ao = mix(ao, 0.15 + 0.3 * depth, Z['sock']); ao = mix(np.full_like(ao, NECK_AO), ao, S(0.0, 0.06, Z['dneck']))
    for layer, m, c in paint:
        if layer == 'ao': ao = ao * (1 - m)
    src_r = skinkit.get('rough', n); src_r = (src_r - float(np.median(src_r[Z['ref'] > 0.5]))) * (1 - 0.8 * below_jaw(n))
    oil = sk.get('oil', 0.0)
    rough = 0.50 - 0.11 * Z['tzone'] + np.clip(src_r, -0.1, 0.15) * 0.5 + 0.025 * n1 + 0.02 * n2 + 0.015 * mo[..., 1] + 0.04 * wr - 0.08 * oil
    rough = rough - (0.10 + gloss) * lips + 0.04 * Z['under'] + 0.10 * S(0.010, 0.003, dist) * ext
    rough = mix(rough, 0.8, hairm * 0.8)
    rough = mix(rough, 0.35, np.maximum(water * 0.6, Z['socket']))
    rough = mix(np.full_like(rough, 0.52), rough, neck)
    h = h * neck * ext * (1 - 0.6 * hairm * (1 - brow)) * (1 - 0.3 * below_jaw(n)) * (0.4 + 0.6 * S(0.002, 0.008, dist))
    cav = np.clip(1 - 0.35 * np.clip(-(h - blur(h, 2.5 * u)), 0, 2), 0.3, 1)
    spec = cav * (1 - 0.6 * hairm) * S(0.25, 0.75, ao) * (1 - Z['sock']) * (1 - 0.4 * S(0.008, 0.002, dist) * ext * (1 - water))
    # how strongly pores show: most on nose and cheeks, hardly on lids and lips
    pores = (0.35 + 0.65 * np.clip(Z['nose'] * 1.3 + Z['cheek'] * 1.1 + 0.55 * Z['fore'] + 0.6 * Z['chin'], 0, 1)) * ext * (1 - lips) * S(0.004, 0.014, dist)
    pores = pores * (1 - 0.8 * hairm) * (1 - 0.4 * Z['ears']) * np.clip(0.9 + 0.25 * n2, 0.5, 1.3) * neck
    return dict(albedo=np.clip(col, 0, 1).astype(f32), normal=normal_map(h, n, sk.get('relief', 1.0)), mask=np.dstack([ao, np.clip(rough, 0.15, 1), spec]).astype(f32),
                avg=np.asarray(avg, f32), brow=brow, height=h, pores=np.clip(pores, 0, 1).astype(f32))
