"""Skin and eye detail borrowed from the Vitruvian donor (vit.py): pores, fine colour, age lines, roughness,
irises and the veins of the eye.
Partly adapted from tests/the-matrix/cast/build/detail.py and portrait.py."""
import functools
import numpy as np, cv2
from scipy import ndimage
from geo import *
import model, skin, vit


def f32(a): return np.asarray(a, np.float32)
def L(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def up(a, n):
    a = f32(a)
    return a if a.shape[0] == n else cv2.resize(a, (n, n), interpolation=cv2.INTER_CUBIC if n > a.shape[0] else cv2.INTER_AREA)


def blur(a, s):
    a = f32(a)
    if s > 10:
        f = 4 if s < 40 else 8; h, w = a.shape[:2]
        return cv2.resize(cv2.GaussianBlur(cv2.resize(a, (w // f, h // f), interpolation=cv2.INTER_AREA), (0, 0), s / f), (w, h), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(a, (0, 0), s)


def mblur(a, w, s):
    den = np.maximum(blur(w, s), 1e-4)
    return blur(a * w[..., None], s) / den[..., None] if a.ndim == 3 else blur(a * w, s) / den


@functools.lru_cache(None)
def donor(n=2048):
    """Relative colour, fine relief, age lines and roughness of the donor in head UVs."""
    if n != 2048: return {k: up(v, n) for k, v in donor().items()}
    def make():
        M = vit.head_maps(2048); F = skin.fields(); C = skin.common(); k = 2
        U = lambda a: f32(np.clip(up(a, 2048), 0, None))
        P = up(F['P'], 2048); y, z = P[..., 1], P[..., 2]
        dedge = U(np.minimum(F['dup'], F['dlo']))
        ok = f32(skin.hmap(2048).cov * (1 - np.clip(U(F['inside']), 0, 1)) * ss(0.012, 0.004, M['d']))
        # the seam between the donor's tiles low on the neck, and the poorly fitted lids and lips
        seam = f32(ss(0.17, 0.215, y - 0.4 * np.minimum(z, 0.05) + 0.02))
        clear = f32(ss(0.003, 0.010, dedge) * (1 - np.clip(U(C['lipz']) * 1.2, 0, 1)) * (1 - np.clip(blur(U(C['nostril']), 8) * 4, 0, 1)))
        ref = (U(C['z_cheek']) > 0.4) | (U(C['z_fore']) > 0.5)
        out = {}
        for key in ('light', 'dark'):
            l = np.log(np.maximum(M[key], 1e-3)); l = np.clip(l - np.median(l[ref], 0), -1.2, 0.8)
            lo = mblur(l, ok, 6 * k); out[key + '_lo'] = f32(lo); out[key + '_hi'] = f32(np.clip(l - lo, -0.2, 0.2))
        h = M['h']; fine = h - mblur(h, ok, 3 * k)
        sd = np.sqrt(np.maximum(mblur(fine * fine, ok, 24 * k), 0)) + 1e-4; med = np.median(sd[ref])
        out['fine'] = f32(np.tanh(fine / np.maximum(sd, med * 0.7) / 2.5) * 2.5 * np.clip(sd / med, 0.5, 1.3) * ok * clear * (0.4 + 0.6 * seam))
        a = M['age'] - 0.5
        # age lines belong on the face and neck, not over the scalp
        face = f32(ss(0.012, -0.01, skin.hairline(P)) * (1 - np.clip(U(F['ears']) * 2, 0, 1)))
        # the donor's jowls and neck are deeply creased; keep mostly what lies round the eyes and on the brow
        th = np.arctan2(np.abs(P[..., 0]), z - 0.02)
        where = lerp(1.0, 0.35, np.maximum(ss(0.27, 0.22, y), ss(0.8, 1.3, th)))
        out['age'] = f32(np.clip((a - mblur(a, ok, 16 * k)) / 0.06, -2, 2) * ok * clear * face * ss(0.15, 0.2, y) * where)
        r = M['rough']; out['rough'] = f32(np.clip(r - np.median(r[ref]), -0.2, 0.2) * ok * clear)
        out['ok'] = f32(ok * clear); out['seam'] = seam
        out['porez'] = U(C['porez']); out['jaw'] = f32(np.clip(U(C['z_jaw']) * 1.4, 0, 1)); out['ears'] = f32(np.clip(U(F['ears']), 0, 1))
        out['low'] = f32(ss(0.24, 0.2, y))
        return out
    return cached('donor1', make)


def fill(tone_srgb, fem, n=1024):
    """Log-colour variation of the donor for skin the portrait did not show."""
    D = donor(n); deep = float(ss(0.62, 0.38, np.mean(tone_srgb)))
    lo = lerp(D['light_lo'], D['dark_lo'], deep); hi = lerp(D['light_hi'], D['dark_hi'], deep)
    lim = (lerp(0.22, 0.08, D['low']) + 0.3 * D['ears'])[..., None]
    l = L(lo)[..., None]; lo = l + (lo - l) * (0.4 + 0.6 * D['ears'])[..., None]
    lo = lim * np.tanh(lo * 0.6 / lim) * (1 - (0.85 if fem else 0.4) * D['jaw'])[..., None] * D['seam'][..., None]
    return (lo + hi * 0.8 * (0.4 + 0.6 * D['seam'])[..., None]) * D['ok'][..., None]


def enrich(alb, nrm, age, fem, n=2048, pores=1.0, lines=1.0, flip=False):
    """Lay the donor's pores and age lines over a finished albedo (sRGB) and relief map, at size n."""
    D = donor(n); k = n / 1024
    g = (lambda a: a[:, ::-1]) if flip else (lambda a: a)
    A = up(alb, n); R = up(nrm, n)
    if n > alb.shape[0]: A = np.clip(A + (A - blur(A, 1.6)) * 0.35, 0, 1)  # give back what resampling softened
    hairy = 1 - ss(0.35, 0.62, R[..., 2])
    pz = D['porez'] * (0.6 if fem else 1.0) * pores
    fine = g(D['fine']) * (0.35 + 0.65 * pz) * (1 - 0.7 * hairy)
    ag = float(np.clip((age - 0.15) / 0.85, 0, 1)) * lines
    old = g(D['age']) * ag * 0.55 * (1 - hairy)
    h = fine * 0.16 + old * 0.8
    d = height_to_normal(h.astype(float), 0.9 * k)
    cav = np.minimum(h - blur(h, 3 * k), 0) * 0.35
    out = np.stack([R[..., 0] + d[..., 0] - 0.5, R[..., 1] + d[..., 1] - 0.5, np.where(hairy < 0.05, np.clip(R[..., 2] + cav, 0.64, 1), R[..., 2])], -1)
    A = A * np.exp((fine * 0.006 + np.minimum(old, 0) * 0.035))[..., None]
    return np.clip(A, 0, 1), np.clip(out, 0, 1)


def tileable(a):
    n = a.shape[0]; w = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2); w = np.clip(w * 2.5, 0, 1)
    w = np.minimum(w[:, None], w[None]); b = np.roll(a, (n // 2, n // 2), (0, 1))
    m = a.mean(); return m + ((a - m) * w + (b - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


def pore_tile(n=512):
    """Tileable micro skin from the donor's cheek: normal x, y and mottling."""
    import OpenEXR
    with OpenEXR.File(f'{vit.D}/textures/4K/Skin_Height.1001.exr') as x:
        ch = x.channels(); h = ch[list(ch)[0]].pixels.astype(np.float32)
    if h.ndim == 3: h = h[..., 0]
    T, U, _ = vit.part('head'); R = vit.head_fit()
    uv, _, _ = vit.lookup(R, T, U, np.zeros(len(T), int), np.array([[0.040, 0.268, 0.108]]))
    S = h.shape[0]; cx, cy = int(uv[0, 0] * S), int((1 - uv[0, 1]) * S); r = S // 16
    p = cv2.resize(h[cy - r:cy + r, cx - r:cx + r], (n, n), interpolation=cv2.INTER_CUBIC)
    p = p - ndimage.gaussian_filter(p, 14, mode='reflect'); p = tileable(p / p.std()); p = np.tanh(p / 2.5) * 2.5
    nr = height_to_normal(p.astype(float), 0.3, True)
    return np.stack([nr[..., 0], nr[..., 1], np.clip(fbm2(n, 6, 4, 9) * 0.8 + 0.1 + p * 0.06, 0, 1)], -1)


def eye_tex(n=512):
    """Same layout as skin.eye_tex, from the donor's iris and sclera."""
    ic, ih, sc = vit.tex('Iris_Color', 1007), vit.tex('Iris_Height', 1007), vit.tex('Sclera_Color', 1005)
    if ih.ndim == 3: ih = ih[..., 0]
    S = n * 2; c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r = np.hypot(u, v); d = np.stack([u, v], -1) / np.maximum(r, 1e-6)[..., None]
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1)
    def at(img, rad): return sample(img, (0.5 + d * rad[..., None]).reshape(-1, 2)).reshape((S, S) + img.shape[2:])
    rs = 0.15 + t * (0.46 - 0.15)
    col = at(ic, rs); h = at(ih, rs); lum = np.log(L(col) + 0.004); inside = (r > PR) & (r < IR)
    bins = np.minimum((t * 32).astype(int), 31)
    prof = np.array([lum[inside & (bins == b)].mean() for b in range(32)]); broad = prof[bins]; fine = lum - broad
    hh = h - np.array([h[inside & (bins == b)].mean() for b in range(32)])[bins]
    det = 0.6 * fine / fine[inside].std() + 0.6 * hh / hh[inside].std()
    shade = np.exp(0.30 * np.tanh(det / 1.5) * 1.5 + 0.35 * (broad - prof[8:24].mean()))
    shade = np.clip(shade * (1 - 0.5 * ss(0.8, 1.0, t)), 0.05, 2.0) * 0.5
    warm = col[..., 0] / (col[..., 1] + 1e-3)
    inner = np.clip((1 - ss(0.25, 0.6, t + 0.08 * det)) * 0.8 + 0.2 * ss(np.percentile(warm[inside], 30), np.percentile(warm[inside], 90), warm), 0, 1)
    ang = np.arcsin(np.clip(r * 2, 0, 1))
    s = at(sc, 0.16 + np.clip((ang - 0.42) / (1.57 - 0.42), 0, 1) * 0.26)
    red = (s[..., 0] - s[..., 1]) / (s[..., 0] + 1e-3); out = r > IR
    veins = np.clip((red - np.percentile(red[out], 10)) / (np.percentile(red[out], 97) - np.percentile(red[out], 10)), 0, 1)
    veins = np.clip(veins * 0.35 + np.clip((red - blur(red, 6)) * 6, 0, 1) * 0.7, 0, 1) * ss(IR, IR + 0.06, r)
    return cv2.resize(f32(np.stack([shade, inner, veins], -1)), (n, n), interpolation=cv2.INTER_AREA)
