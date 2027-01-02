"""Skin of one head: albedo, relief, roughness, occlusion and cavity in the head's UV layout.

Colour is handled in linear light. `n` is the working resolution; masks come from the 1024 fields.
"""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import gnm, lids, skinkit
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


def ref_color(c):
    n = c.shape[0]; return np.median(c[zones(n)['ref'] > 0.5], 0).astype(f32)


# ------------------------------------------------------------------ tone
# Linear albedo along the tone scale, from measured skin reflectance.
TONES = np.array([[0.66, 0.43, 0.34], [0.60, 0.37, 0.28], [0.52, 0.31, 0.22], [0.42, 0.235, 0.155], [0.32, 0.17, 0.108],
                  [0.235, 0.12, 0.074], [0.165, 0.082, 0.050], [0.115, 0.057, 0.035], [0.078, 0.040, 0.026]], f32)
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
@functools.lru_cache(4)
def _src(n):
    Z = zones(n); L, D = skinkit.get('light', n), skinkit.get('dark', n) / skinkit.dark_gain()
    out = []
    for c in (L, D):
        r = ref_color(c); rel = np.log(np.maximum(c, 1e-4) / r)
        # the source carries a beard shadow and a dark band under the jaw: keep its fine detail there, not its tone
        w = (1 - np.clip(blur(Z['beard'], n / 80) * 1.6, 0, 1)) * S(0.17, 0.2, Z['P'][..., 1]) * Z['ext']
        w = w * (1 - Z['lipz'])
        low = mblur(rel, np.maximum(w, 0.02), n / 60)
        clean = fill(low, w * (w > 0.5), np.zeros(3)) * S(0.1, 0.2, Z['P'][..., 1])[..., None]
        fixed = (rel - low) + mix(clean, low, w)
        # the lips keep their own colour; around them nothing may be paler than the skin
        lip = np.clip(blur(Z['lips'], n / 400) * 1.2, 0, 1)
        fixed = mix(fixed, np.minimum(fixed, clean + 0.04), Z['lipz'])
        out.append((r, mix(fixed, rel, lip)))
    return out


def base(tone, n=1024, color=None):
    """Parametric albedo for a tone, blended between the light and deep source skins."""
    (rl, L), (rd, D) = _src(n); k = float(S(0.25, 0.8, tone))
    rel = L + (D - L) * k
    dst = tone_color(tone) if color is None else np.asarray(color, f32)
    return np.clip(dst * np.exp(rel), 0, 0.95).astype(f32), dst


# ------------------------------------------------------------------ relief and shared layers
@functools.lru_cache(4)
def relief(n):
    """Source relief in millimetre-like units, cleaned of transfer faults. (fine, age)"""
    Z = zones(n); u = n / 1024
    conf = S(0.5, 0.95, blur(skinkit.get('conf', n), 3 * u)) * Z['ext'] * S(0.02, 0.06, Z['dneck'])
    h = skinkit.get('height', n) * 100
    h = np.tanh(h / 2.0) * 2.0
    # even out strength a little and replace gaps with tiled pores
    tile = np.tile(skinkit.get('pores', 256) * 160, (n // 256, n // 256))
    calm = S(0.0015, 0.005, Z['dedge']) * (1 - Z['nostril']) * S(0.15, 0.19, Z['P'][..., 1])
    h = mix(tile * 0.6, h, conf * calm)
    a = skinkit.get('age', n) * 30
    a = np.tanh(a / 2.5) * 2.5 * conf * S(0.003, 0.008, Z['dedge']) * (1 - Z['lips']) * S(0.14, 0.18, Z['P'][..., 1]) * (1 - Z['ears'])
    return h.astype(f32), a.astype(f32)


@functools.lru_cache(None)
def _wrinkles():
    """Expression folds as signed relief: forehead; around the eyes; glabella and beside the mouth."""
    def make():
        n = 1024; Z = zones(n); P = Z['P']; _, a = relief(n); w = [np.asarray(c, f32) for c in tf.wrinkle_canvas()]
        x, y = np.abs(P[..., 0]), P[..., 1]
        fore = S(0.325, 0.335, y) * S(0.06, 0.045, x) * Z['front']
        eye = S(0.03, 0.015, Z['dedge']) * S(0.003, 0.007, Z['dedge']) * Z['ext']
        glab = blob(P, [0.0, 0.318, 0.12], [0.016, 0.016, 0.05]).astype(f32) * Z['front']
        fold = blob(P, [0.03, 0.243, 0.12], [0.016, 0.03, 0.05]).astype(f32) * Z['front'] * (1 - Z['lipz'])
        out = []
        for c, zone in ((w[0], fore), (w[1], eye), (w[2], np.maximum(glab, fold))):
            out.append(np.clip(-c * 0.8 + a * zone * 0.45, -1.5, 1.5) / 1.5)
        return np.stack(out, -1).astype(f32)
    return cached('wrinkles1', make)


def wrinkle_map(n=512): return rs(_wrinkles(), n) * 0.5 + 0.5


def detail_map(n=256):
    """Tileable micro relief: normal x, y and cavity."""
    h = skinkit.get('pores', n) * 100
    nr = height_to_normal(h, 1.6, True)
    cav = np.clip(0.75 + h * 0.5, 0, 1)
    return np.dstack([nr[..., 0], nr[..., 1], cav])


def normal_map(h, n, k=1.0):
    """h in units of about 0.1 mm -> OpenGL tangent normal, corrected for texel density."""
    Z = zones(n); mpt = Z['mpt'] * 1024 / n * 1000   # mm per texel
    return height_to_normal(h * 0.1 * k / np.maximum(mpt, 0.08), 1.0).astype(f32)


def pack_normal(nm, n):
    """Resize a normal map and amplify its slopes so that lossy storage keeps them. Returns (map, factor to undo it)."""
    s = nm[..., :2] * 2 - 1; s = s / np.maximum(nm[..., 2:] * 2 - 1, 0.2); s = rs(s, n)
    k = float(np.clip(0.35 / max(np.percentile(np.abs(s), 99.5), 1e-3), 1, 6))
    v = norm(np.dstack([s * k, np.ones(s.shape[:2])]))
    return (v * 0.5 + 0.5).astype(f32), round(1 / k, 4)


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
        avg = tone_color(tone, sk.get('undertone', 0)) if abs(tone - ident['info']['tone']) > 1e-3 or sk.get('undertone') else src
        if sk.get('color'): avg = lin(hexc(sk['color'])) if isinstance(sk['color'], str) else np.asarray(sk['color'], f32)
        if avg is not src: col = retone(col, src, avg)
        # below the jaw a portrait holds shadow and stretched texels: keep a little of its tone and none of its edges
        bj = below_jaw(n); lg = np.log(np.maximum(col, 1e-4) / np.asarray(avg, f32))
        B, _ = base(tone, n, avg); lb = np.log(np.maximum(B, 1e-4) / np.asarray(avg, f32)); lb = lb - blur(lb, 10 * u)
        above = ((bj < 0.05) & (P[..., 1] < 0.25) & (Z['ext'] > 0.5) & (Z['lipz'] < 0.1)).astype(f32)
        low = np.clip(blur(fill(mblur(lg, np.maximum(above, 1e-3), 10 * u), above, np.zeros(3)), 20 * u), -0.4, 0.15)
        low = low * (1 - 0.8 * S(0.19, 0.12, P[..., 1]))[..., None]
        col = mix(col, np.asarray(avg, f32) * np.exp(low + lb * 0.7), bj)
        # glints along the lip border read as a pale outline
        lg = np.log(np.maximum(col, 1e-4)); ring = Z['lipz'] * (1 - 0.7 * lips)
        ref_ = mblur(lg, np.maximum((1 - Z['lipz']) * Z['ext'], 1e-3), 14 * u)
        over = np.maximum(lg - ref_, 0)
        col = np.exp(lg - over * (np.clip(ring * 1.3, 0, 1) * (0.4 + 0.55 * deep))[..., None]).astype(f32)
        brow = ident['brow']; own = hd.age_k(ident['info']['age'])[1]
        extra = max(wr - own, 0) if 'wrinkles' not in sk else wr
        h = fine * 0.7 * (0.5 + 0.5 * Z['porez']) + aged * (0.1 + 0.6 * extra)
        # folds and creases read from the photograph itself
        L = np.log(np.maximum(lum(col), 1e-3)); g = ext * (1 - np.clip(blur(brow, 3 * u) * 2, 0, 1)) * S(0.002, 0.006, Z['dedge']) * (1 - Z['nostril'])
        mid = L - blur(L, 10 * u); mid = mid - 0.5 * (L - blur(L, 1.2 * u))
        h = h + np.tanh(mid / 0.12) * 1.0 * g * (0.4 + 0.8 * old) * (1 - 0.7 * Z['beard'] * male) * (1 - bj)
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
        tint(Z['cheek'] * np.clip(0.9 + 0.2 * n1, 0.5, 1.3), RED, k * (0.8 + 0.3 * min(kid, 1))); tint(Z['nose'], RED, k * 0.7); tint(Z['ears'], RED, k * 0.6)
        tint(n1, RED, k * 0.12); tint(n2, RED, k * 0.1)
        tint(n0, V3(1, 1, 1), 0.025); tint(n2, V3(1, 1, 1), 0.015)
        tint(Z['under'], V3(-0.10, -0.13, -0.08), (0.4 + 0.8 * old) * (1 - 0.6 * min(kid, 1)))
        if male > 0.5 and not minor: tint(blur(Z['beard'], 12 * u) * (1 - lips), V3(-0.10, -0.07, -0.03), 0.8 * (1 - 0.5 * deep))
        # lips a touch livelier on young and female faces
        tint(blur(lips, 2 * u), V3(0.04, -0.12, -0.08), max(1 - 0.6 * male, 0.8 * min(kid, 1)) * (1 - 0.5 * deep))

    def tint(m, rgb, s=1.0):
        nonlocal col; col = (col * (1 + (m * s)[..., None] * np.asarray(rgb, f32))).astype(f32)

    if ident is not None and sk.get('redness'): tint(np.clip(Z['cheek'] + Z['nose'], 0, 1), V3(0.06, -0.16, -0.16), sk['redness'])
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
    hairm = np.zeros((n, n), f32)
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

    # ---- around the eyes
    along = S(0.002, 0.009, Z['dcorner']); isup = Z['isup']
    # photographed lashes and lid edges smear over the margin: replace the innermost band
    band = S(0.0045, 0.002, Z['dedge']) * ext
    if ident is not None:
        ring = ((Z['dedge'] > 0.004) & (Z['dedge'] < 0.009) & (ext > 0.5)).astype(f32)
        col = mix(col, fill(col, ring, avg) * 0.92, band)
    lash = S(0.0042, 0.0016, Z['dup']) * along * isup * (1 - Z['sock'])
    lash2 = np.exp(-((Z['dlo'] - 0.0022) / 0.0011) ** 2) * ext * along * (1 - isup)
    col = mix(col, np.minimum(avg * V3(0.16, 0.11, 0.10), 0.08), np.clip(0.2 * lash2, 0, 1))
    wet = mix(avg, V3(0.45, 0.16, 0.14) * (0.5 + float(lum(avg))), 0.6)
    water = np.exp(-(Z['dlo'] / 0.0013) ** 2) * (1 - isup)
    col = mix(col, wet, np.clip(water, 0, 1) * (0.5 - 0.25 * min(kid, 1)))
    col = mix(col, wet * 0.6, Z['socket'] * 0.9)
    col = mix(col, np.minimum(avg * V3(0.16, 0.11, 0.10), 0.08), np.clip((0.85 - 0.25 * male) * lash, 0, 1))
    col = mix(col, wet * 0.7, np.exp(-(Z['dcorner'] / 0.0025) ** 2) * 0.6)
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
    ao = Z['ao'] * (1 - (0.10 - 0.08 * min(kid, 1)) * Z['orbit'])
    if kid > 0.2: ao = mix(ao, np.maximum(ao, 0.85), 0.6 * min(kid, 1) * Z['orbit'] * Z['ext'])
    ao = mix(ao, 0.15 + 0.3 * depth, Z['sock']); ao = mix(np.full_like(ao, NECK_AO), ao, S(0.0, 0.06, Z['dneck']))
    for layer, m, c in paint:
        if layer == 'ao': ao = ao * (1 - m)
    src_r = skinkit.get('rough', n); src_r = (src_r - float(np.median(src_r[Z['ref'] > 0.5]))) * (1 - 0.8 * below_jaw(n))
    oil = sk.get('oil', 0.0)
    rough = 0.52 - 0.10 * Z['tzone'] + np.clip(src_r, -0.1, 0.15) * 0.5 + 0.02 * n1 + 0.015 * n2 + 0.04 * wr - 0.08 * oil
    rough = rough - (0.08 + gloss) * lips + 0.03 * Z['under']
    rough = mix(rough, 0.8, hairm * 0.8)
    rough = mix(rough, 0.2, np.maximum(water * 0.8, Z['socket']))
    rough = mix(np.full_like(rough, 0.52), rough, neck)
    h = h * neck * ext * (1 - 0.6 * hairm * (1 - brow)) * (1 - 0.6 * below_jaw(n))
    cav = np.clip(1 - 0.35 * np.clip(-(h - blur(h, 2.5 * u)), 0, 2), 0.3, 1)
    spec = cav * (1 - 0.6 * hairm) * S(0.3, 0.8, ao) * (1 - Z['sock'])
    return dict(albedo=np.clip(col, 0, 1).astype(f32), normal=normal_map(h, n, sk.get('relief', 1.0)), mask=np.dstack([ao, np.clip(rough, 0.15, 1), spec]).astype(f32),
                avg=np.asarray(avg, f32), brow=brow, height=h)
