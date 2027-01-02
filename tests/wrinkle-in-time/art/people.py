"""The cast of A Wrinkle in Time. blender -b --python people.py -- [names] [preview]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import *
import cast

CAST = {}
def who(f): CAST[f.__name__] = f; return f


def freckles(strength=0.5, seed=1, n=500):
    def f(s, img, pm, cov):
        k = s.hs; rng = np.random.default_rng(seed)
        c = np.array([0, s.eyeL[1] - 0.028 * k, s.eyeL[2] + 0.02 * k])
        zone = np.exp(-(((pm - c) / (np.array([0.06, 0.022, 0.05]) * k)) ** 2).sum(-1)) * cov
        dots = ndimage.gaussian_filter((rng.random(cov.shape) > 0.93).astype(float), 0.9) * 5
        m = np.clip(dots, 0, 1) * np.clip(zone * 1.6, 0, 1) * strength
        img[..., :3] *= 1 - m[..., None] * np.array([0.25, 0.45, 0.55]); return img
    return f


def blot(at, r, col, a=0.5):
    def f(s, img, pm, cov):
        c = at(s); m = np.exp(-((np.linalg.norm(pm - c, axis=-1)) / (r * s.hs)) ** 2) * a * cov
        img[..., :3] = img[..., :3] * (1 - m[..., None]) + hexc(col) * m[..., None]; return img
    return f


def grade(mul, sat=1.0):
    def f(s, img, pm, cov):
        c = img[..., :3]; L = lum(c)[..., None]; img[..., :3] = np.clip((L + (c - L) * sat) * np.array(mul), 0, 1); return img
    return f


def iris(col, glow=False, blank=False):
    def f(et):
        c = et[..., :3]; L = lum(c); sat = c.max(-1) - c.min(-1); m = (sat > 0.12) | (L < 0.35)
        m = ndimage.binary_closing(m, iterations=3); m = ndimage.binary_fill_holes(m)
        if blank: c[m] = hexc(col) * (0.9 + 0.1 * L[m, None])
        else:
            d = np.clip(L[m] / max(L[m].mean(), 0.05), 0, 2.5); c[m] = np.clip(hexc(col) * d[:, None], 0, 1)
        return et
    return f


def upper(s, hem=0.0, sleeve=1.0, neck=0.0):
    """Region test for a top: hem below the hips, sleeve fraction along the arm."""
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (c[:, 1] > J['hips'][1] - hem * s.u) & (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] + neck * s.u) & (gw('head')[T].mean(1) < 0.2)


def lower(s, length=1.0, waist=0.0):
    J = s.J; y1 = J['thighL'][1] + (J['footL'][1] - J['thighL'][1]) * length
    return lambda c, T: (c[:, 1] < J['spine'][1] + waist * s.u) & (c[:, 1] > y1) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.05)


def whole(s, sleeve=1.0, feet=True):
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] - 0.005) & ((c[:, 1] > J['footL'][1]) | feet)


def under(s, d=0.02):
    return lambda c: c[:, 1] < s.J['hips'][1] + d * s.u


def stripes(a, b, freq=40, axis=1):
    a, b = hexc(a), hexc(b)
    return lambda v: np.where((np.sin(v[:, axis] * freq * 6.283) > 0)[:, None], a, b)


def mottle(a, b, f=12, seed=0):
    a, b = hexc(a), hexc(b)
    return lambda v: a + (b - a) * np.clip(geo.noise3(v * f, seed) * 0.8 + 0.5, 0, 1)[:, None]


MEG = {**macro('female', {'child': 0.8, 'young': 0.2}, weight=-0.4), 'nose/nose-point-up': 0.4, 'chin/chin-width-decr': 0.3, 'eyes/*-eye-scale-incr': 0.3, 'mouth/mouth-scale-horiz-incr': 0.3, 'head/head-oval': 0.4}


def meg_face(s, bruise=True):
    s.paint += [grade((1.0, 0.97, 0.95), 0.9), freckles(0.25, 4)]
    if bruise: s.paint.append(blot(lambda s: s.eyeR + np.array([-0.004, -0.022, 0.01]) * s.hs, 0.014, '#6a4a78', 0.45))
    def shag(v):
        v = v.copy(); y0 = s.eyeL[1]; low = np.minimum(v[:, 1] - y0, 0); v[:, 1] = v[:, 1] - low * 0.25
        return v + (0.005 + 0.003 * geo.noise3(v * 18, 7))[:, None] * s.hs * norm(v - s.headc)
    s.wear('toigo_curled_under_bob', col='#5e4330', hair=True, contrast=1.2, warp=shag, alpha=1.8)
    s.glasses('#3b2418', r=0.022, thick=0.0024, shape=3.0, aspect=0.78)


def blazer(a, b):
    def f(img):
        L = lum(img[..., :3]); dark = ndimage.median_filter(L, 5) < 0.4
        return tint(tint(img, hexc(a), 0.9, dark), hexc(b), 0.6, ~dark)
    return f


def stockings(s, col='#3a3a44', up=0.12):
    J = s.J; s.shell('stockings', lambda c, T: (c[:, 1] < J['shinL'][1] + up * s.u) & (c[:, 1] > J['footL'][1] - 0.03), col, off=0.003, kind='knit', loose=2)


@who
def meg():
    s = Person('meg', MEG, 1.52, 'young_caucasian_female')
    stockings(s, '#4a4650')
    s.wear('toigo_female_suit', recolor=blazer('#2c4468', '#d8d0c0'), budget=3600)
    s.wear('shoes01', px=128, budget=700)
    meg_face(s); s.finish_skin('eyebrow010', '#4a3324', 'brown', '#4a3426'); return s


@who
def megnight():
    s = Person('megnight', MEG, 1.52, 'young_caucasian_female')
    s.shell('pj', upper(s, 0.08, 0.95), mottle('#a9b6cc', '#98a6c0', 10), off=0.02, loose=12, drape=0.8)
    s.shell('pjl', lower(s, 0.97), '#98a6c0', off=0.016, loose=10)
    s.bare = gw(*FEET)[:NB] > 0.3
    meg_face(s); s.finish_skin('eyebrow010', '#4a3324', 'brown', '#4a3426'); return s


@who
def megfur():
    s = Person('megfur', MEG, 1.52, 'young_caucasian_female')
    s.shell('top', upper(s, 0.05, 0.9), mottle('#cfc6b8', '#b3a898'), off=0.016, kind='knit', loose=12, drape=0.7)
    s.skirt('skirt', mottle('#cfc6b8', '#b3a898'), length=0.75, flare=0.06, kind='knit')
    stockings(s, '#8d8478', 0.25)
    s.boots('#9a9084', 0.3, 'knit')
    meg_face(s, False); s.finish_skin('eyebrow010', '#4a3324', 'brown', '#4a3426'); return s


CW = {**macro('male', {'baby': 0.6, 'child': 0.4}, weight=0.1), 'cheek/*-cheek-volume-incr': 0.6, 'eyes/*-eye-scale-incr': 0.5, 'head/head-round': 0.5, 'head/head-age-decr': 1.0}


def cw_face(s, taken=False):
    s.paint.append(grade((1.02, 0.98, 0.96) if not taken else (0.92, 0.95, 1.0), 1.0 if not taken else 0.6))
    s.wear('short01', col='#b09468', hair=True, contrast=0.9)
    s.finish_skin('eyebrow006', '#8a6c48', 'lightblue', '#9a7c50', eyetint=iris('#9cc4ee', blank=True) if taken else None)


@who
def charles():
    s = Person('charles', CW, 1.12, 'young_caucasian_male')
    s.wear('toigo_fisherman_sweater', col='#a8432f', contrast=0.7, kind='knit')
    s.wear('toigo_wool_pants', col='#5a5048', px=256, cut=under(s))
    s.wear('shoes04', px=128, budget=600); cw_face(s); return s


@who
def charlespj():
    s = Person('charlespj', CW, 1.12, 'young_caucasian_male')
    s.shell('pj', whole(s, 0.95, True), mottle('#8fa9c9', '#7f9abb', 20), off=0.02, loose=12, kind='knit', drape=0.7)
    cw_face(s); return s


@who
def calvin():
    sh = {**macro('male', {'child': 0.55, 'young': 0.45}, weight=-0.9), 'legs/upperlegs-height-incr': 0.5, 'legs/lowerlegs-height-incr': 0.6,
          'arms/measure-lowerarm-length-incr': 0.5, 'chin/chin-height-incr': 0.3, 'nose/nose-scale-vert-incr': 0.3}
    s = Person('calvin', sh, 1.80, 'young_caucasian_male')
    J = s.J
    s.wear('toigo_fisherman_sweater', col='#3d64a8', contrast=0.8, kind='knit', cut=lambda c: np.abs(c[:, 0]) < J['handL'][0] - 0.06)
    s.wear('toigo_wool_pants', col='#7a5a3a', px=256, cut=lambda c: (c[:, 1] > J['footL'][1] + 0.09) & under(s)(c))
    s.shell('socks', lambda c, T: (c[:, 1] < J['footL'][1] + 0.14) & (c[:, 1] > J['footL'][1] - 0.02), '#d8d2c4', off=0.004, kind='knit')
    s.bare = gw(*side('foreArm'))[:NB] > 0.3
    s.wear('shoes02', px=128, budget=700)
    s.paint += [grade((1.03, 0.97, 0.93)), freckles(0.55, 2)]
    s.wear('short02', col='#c05a24', hair=True, contrast=1.0, inflate=0.008)
    s.finish_skin('eyebrow009', '#9a4a20', 'blue', '#a8481c'); return s


@who
def mother():
    sh = {**macro('female', {'young': 0.8, 'old': 0.2}, weight=-0.2), 'cheek/*-cheek-bones-incr': 0.5, 'head/head-oval': 0.6, 'nose/nose-scale-horiz-decr': 0.3}
    s = Person('mother', sh, 1.70, 'young_caucasian_female2')
    stockings(s, '#8a7464', 0.05)
    s.wear('female_elegantsuit01', top='#5d7a5a', bottom='#4a4038', contrast=0.3)
    s.wear('shoes04', px=128, budget=600)
    s.paint.append(grade((1.04, 1.0, 1.0), 0.85))
    s.wear('ponytail01', col='#b5401a', hair=True, contrast=1.0)
    s.finish_skin('eyebrow010', '#7a3018', 'blue', '#8a3014', eyetint=iris('#5a4a80')); return s


@who
def father():
    sh = {**macro('male', {'young': 0.6, 'old': 0.4}, weight=-0.9), 'forehead/forehead-scale-vert-incr': 0.6, 'cheek/*-cheek-volume-decr': 0.8, 'cheek/*-cheek-bones-incr': 0.5}
    s = Person('father', sh, 1.84, 'middleage_caucasian_male')
    s.wear('male_casualsuit01', top='#a8a294', bottom='#4c4640', contrast=0.6)
    s.wear('shoes03', px=128, budget=700)
    s.paint.append(grade((0.98, 0.96, 0.96), 0.75))
    k = s.hs
    def grown(v):
        # hair grown long in captivity
        v = v.copy(); rel = v - s.headc; low = np.minimum(rel[:, 1], 0); v[:, 1] -= low * 0.45
        return v + (0.006 * geo.noise3(v * 16, 3))[:, None] * norm(v - s.headc)
    s.wear('toigo_inverted_bob', col='#6e5a48', hair=True, warp=grown, contrast=2.2)
    def stubble(s, img, pm, cov):
        my = s.v[B.b.groups['helper-upper-teeth']][:, 1].min(); x, y, z = np.abs(pm[..., 0]), pm[..., 1] - my, pm[..., 2] - s.headc[2]
        lim = 0.024 * k - 0.004 * k * sstep(0.02 * k, 0.04 * k, x) + sstep(0.035 * k, 0.068 * k, x) * 0.05 * k
        m = sstep(lim + 0.008, lim - 0.008, y) * sstep(-0.005, 0.02, z) * sstep(-0.1, -0.07, y) * (1 - sstep(0.028, 0.02, x) * sstep(0.011, 0.006, np.abs(y))) * cov
        nz = ndimage.gaussian_filter(np.random.default_rng(1).random(cov.shape), (0.8, 3)); nz = (nz - nz.mean()) / nz.std()
        c = hexc('#4e3e32') * (1 + nz[..., None] * 0.3) + 0.1 * np.clip(nz[..., None] - 0.8, 0, 1.5)
        m = ndimage.gaussian_filter(m, 3)
        img[..., :3] = img[..., :3] * (1 - m[..., None] * 0.92) + c * m[..., None] * 0.92; return img
    s.paint.append(stubble)
    s.finish_skin('eyebrow009', '#4e4034', 'blue', '#5a4a3c'); return s


def twin(name, col):
    sh = {**macro('male', {'child': 1.0}, muscle=0.4)}
    s = Person(name, sh, 1.40, 'young_caucasian_male', hero=False)
    s.wear('male_casualsuit01', top=col, bottom='#3e4c66', contrast=0.5)
    s.wear('shoes06', px=64, budget=300)
    s.wear('short01', col='#8a5a34', hair=True)
    s.finish_skin('eyebrow006', '#6a4428', 'blue', '#6a4428'); return s


@who
def sandy(): return twin('sandy', '#b8862e')
@who
def dennys(): return twin('dennys', '#4f7a48')


@who
def whatsit():
    sh = {**macro('female', {'old': 1.0}, weight=1.0), 'nose/nose-volume-incr': 1.0, 'nose/nose-point-width-incr': 1.0, 'nose/nose-scale-vert-decr': 0.5,
          'mouth/mouth-scale-horiz-decr': 0.8, 'head/head-round': 0.8, 'stomach/stomach-pregnant-incr': 0.6, 'legs/lowerlegs-height-decr': 0.6}
    s = Person('whatsit', sh, 1.48, 'old_caucasian_female')
    s.shell('coat', upper(s, 0.1, 0.97, 0.02), mottle('#6a5644', '#4e4034', 14), off=0.035, loose=14, kind='knit', drape=0.7)
    s.skirt('tails', mottle('#6a5644', '#4e4034', 14), length=0.72, flare=0.08, off=0.05, kind='knit', folds=8)
    stockings(s, '#3a3440', 0.25)
    s.boots('#121212', 0.75)
    s.scarf(swatch('knit', hexc('#ff3d9a'), size=128), y=-0.03, r=0.12, thick=0.04, name='stole')
    s.scarf(swatch('paisley', hexc('#2f5fa8'), hexc('#3fa06a'), 128), y=0.02, r=0.085, thick=0.028, tails=False, name='scarf')
    # scarves tied about the head
    k = s.hs
    for i, (a, b, pat) in enumerate((('#2f5fa8', '#3fa06a', 'paisley'), ('#c8302a', '#f0c030', 'floral'), ('#c9a040', '#7a4a20', 'dots'), ('#b02020', '#1a1a1a', 'check'))):
        ang = np.linspace(0, 2 * np.pi, 36, endpoint=False)
        hgt = 0.62 - 0.1 * i; rr = math.sqrt(max(0.2, 1 - (hgt * 0.95) ** 2)) * 1.08 + 0.1
        ring = np.stack([np.sin(ang) * s.headr[0] * rr, np.full_like(ang, hgt * s.headr[1]) + np.cos(ang + i * 1.3) * 0.012 * k + np.cos(ang) * 0.012 * k, np.cos(ang) * s.headr[2] * rr], 1)
        g = geo.tube(ring + s.headc, 0.014 * k * (1 + 0.2 * np.sin(ang * 6 + i)), 8, closed=True, flat=0.8)
        s.add('band%d' % i, g, swatch(pat, hexc(a), hexc(b), 128, i), bone='head', px=128)
    cap = geo.lathe([(1.0, 0.2), (1.02, 0.45), (0.85, 0.8), (0.5, 1.02), (0, 1.08)], 24, sz=s.headr[2] / s.headr[0])
    s.add('cap', (cap[0] * [s.headr[0] * 1.05, s.headr[1], s.headr[0] * 1.05] + s.headc, cap[1], cap[2]), swatch('paisley', hexc('#2f5fa8'), hexc('#3fa06a'), 128), bone='head')
    s.wear('fedora_cocked', col='#4a4038', px=128, warp=lambda v: (v - s.headc) * 1.08 + s.headc + [0, 0.03, 0])
    s.finish_skin('eyebrow006', '#8a8a8a', 'brownlight', '#9a9a9a'); return s


@who
def mrswho():
    sh = {**macro('female', {'young': 0.4, 'old': 0.6}, weight=1.0), 'head/head-round': 1.0, 'cheek/*-cheek-volume-incr': 0.8, 'legs/lowerlegs-height-decr': 0.8, 'legs/upperlegs-height-decr': 0.5}
    s = Person('mrswho', sh, 1.42, 'middleage_caucasian_female')
    s.shell('robe', upper(s, 0.1, 0.95), mottle('#ece8de', '#d6d0c4', 10), off=0.03, loose=14, drape=0.7)
    s.skirt('skirt', mottle('#ece8de', '#d6d0c4', 10), length=1.0, flare=0.14, off=0.045, folds=12, amp=0.02, stiff=0.8)
    s.scarf(swatch('plain', hexc('#d8c9a0'), size=64), y=-0.04, r=0.13, thick=0.03, tails=False, flat=0.5)
    s.wear('toigo_curled_under_bob', col='#8c8680', hair=True, alpha=1.5)
    s.glasses('#2a2430', r=0.033, thick=0.0042, shape=2.0, aspect=1.0)
    s.lenses(0.03, '#8090a0', 'lens')
    s.finish_skin('eyebrow006', '#6a6460', 'brown', '#7a746e'); return s


@who
def which():
    sh = {**macro('female', {'old': 1.0}, weight=-1.0), 'nose/nose-hump-incr': 1.0, 'nose/nose-scale-vert-incr': 1.0, 'nose/nose-point-down': 1.0, 'nose/nose-scale-depth-incr': 0.8,
          'chin/chin-prominent-incr': 1.0, 'eyes/*-eye-scale-decr': 0.8, 'cheek/*-cheek-volume-decr': 1.0}
    s = Person('which', sh, 1.78, 'old_caucasian_female')
    s.shell('robe', upper(s, 0.1, 1.0), mottle('#1e1c24', '#121016', 10), off=0.03, loose=14, drape=0.7)
    s.skirt('skirt', mottle('#1e1c24', '#121016', 10), length=1.02, flare=0.16, off=0.045, folds=11, amp=0.025, stiff=0.8)
    s.wear('long01', col='#a0a0a4', hair=True, cut=lambda c: c[:, 1] < s.eyeL[1] + 0.07)
    h = s.hat([(0.0, 0.1), (1.0, 0.1), (2.3, -0.05), (2.35, 0.02), (1.15, 0.2), (0.9, 1.2), (0.55, 2.3), (0.25, 3.2), (0.0, 3.8)], '#17151c', lift=0.0, tilt=-0.12)
    up = np.maximum(h.v[:, 1] - (s.eyeL[1] + 0.15), 0); h.v[:, 2] -= up ** 2 * 1.5; h.v[:, 0] += up ** 2 * 0.6; h.n = geo.seam_normals(h.v, h.t)
    # broom in the right hand
    hp = s.J['handR'] + np.array([-0.07, -0.03, 0])
    stick = geo.tube([hp + [0, 0, -0.75], hp + [0, 0, 0.75]], 0.014, 8, caps=True)
    s.add('stick', stick, '#5a4028', bone='handR')
    br = geo.tube([hp + [0, 0, -0.6], hp + [0, 0, -0.75], hp + [0, 0, -1.0]], [0.03, 0.06, 0.11], 12, caps=True)
    s.add('bristle', br, swatch('hair', hexc('#b89a58'), hexc('#7a6030'), 128), bone='handR')
    s.finish_skin('eyebrow006', '#707070', 'brown', '#909090'); return s


@who
def medium():
    sh = {**macro('female', {'young': 0.6, 'old': 0.4}, weight=0.8), 'head/head-round': 0.7, 'mouth/mouth-angles-up': 0.8}
    s = Person('medium', sh, 1.62, 'middleage_caucasian_female')
    s.shell('gown', upper(s, 0.1, 1.0, -0.02), mottle('#6a2c8c', '#4e1e6c', 8), off=0.025, loose=14, kind='satin', drape=0.7)
    s.skirt('skirt', mottle('#6a2c8c', '#4e1e6c', 8), length=1.02, flare=0.2, off=0.04, folds=14, amp=0.025, kind='satin', stiff=0.8)
    def wrap(A, R, Y): return R * (1 + 0.05 * np.sin(A * 3 + Y * 60)), Y
    s.hat([(0.9, -0.3), (1.25, 0.0), (1.45, 0.5), (1.4, 1.0), (1.1, 1.4), (0.5, 1.6), (0, 1.62)], None, lift=-0.01, tilt=-0.2, tex=swatch('stripe', hexc('#c8a8d8'), hexc('#a888c0'), 128), kind='satin', mod=wrap)
    s.add('jewel', geo.ellipsoid(s.headc + [0, s.headr[1] * 0.75, s.headr[2] * 1.42], [0.015, 0.02, 0.01], 10, 6), '#e8c060', bone='head', kind='metal')
    s.finish_skin('eyebrow010', '#3a2a24', 'brown', '#3a2a24'); return s


@who
def redeyes():
    sh = {**macro('male', {'young': 0.7, 'old': 0.3}, weight=-0.3), 'mouth/mouth-upperlip-volume-decr': 1, 'mouth/mouth-lowerlip-volume-decr': 1, 'cheek/*-cheek-bones-incr': 0.6, 'head/head-rectangular': 0.5}
    s = Person('redeyes', sh, 1.82, 'middleage_caucasian_male')
    s.wear('male_elegantsuit01', col='#2a2a30', contrast=1.2, keep=0.15)
    s.wear('shoes03', px=128, budget=500)
    s.paint.append(grade((0.95, 0.93, 0.95), 0.5))
    s.wear('short02', col='#2a2624', hair=True)
    s.finish_skin('eyebrow009', '#2a2624', 'brown', '#2a2624', eyetint=iris('#ff2010', blank=True), lash=False)
    for p in s.parts:
        if p.kind == 'eye': p.kind = 'glow'
    return s


def extra(name, sex, ages, h, skin, race=(1, 0, 0), weight=0.0, muscle=0.0, **kw):
    return Person(name, {**macro(sex, ages, race, weight, muscle), **kw}, h, skin, hero=False, expr=False)


@who
def jenkins():
    s = extra('jenkins', 'male', {'young': 0.4, 'old': 0.6}, 1.76, 'middleage_caucasian_male', weight=0.5)
    s.wear('male_elegantsuit01', col='#5a5048', keep=0.3); s.wear('shoes03', px=64, budget=300)
    s.wear('short02', col='#7a746e', hair=True); s.glasses('#222222'); s.finish_skin('eyebrow009', '#5a5450', 'brown', '#6a645e'); return s


@who
def porter():
    s = extra('porter', 'female', {'young': 0.5, 'old': 0.5}, 1.64, 'middleage_caucasian_female')
    stockings(s, '#8a7464', 0.04)
    s.wear('female_elegantsuit01', top='#8a7a9a', bottom='#3a3a48', contrast=0.15, budget=3000, inflate=0.004); s.wear('shoes04', px=64, budget=300)
    s.wear('toigo_curled_under_bob_with_bangs', col='#4a3a30', hair=True, alpha=1.5); s.finish_skin('eyebrow010', '#3a2a24', 'brown', '#3a2a24'); return s


@who
def citizen():
    s = extra('citizen', 'male', {'young': 0.8, 'old': 0.2}, 1.78, 'young_caucasian_male')
    s.wear('male_elegantsuit01', col='#4a4c52', keep=0.25); s.wear('shoes03', px=64, budget=300)
    s.paint.append(grade((0.97, 0.97, 0.98), 0.7))
    s.wear('short01', col='#3a302a', hair=True); s.finish_skin('eyebrow009', '#3a302a', 'brown', '#3a302a'); return s


@who
def citizeness():
    s = extra('citizeness', 'female', {'young': 0.9, 'old': 0.1}, 1.66, 'young_caucasian_female')
    stockings(s, '#8a7464', 0.04)
    s.wear('female_elegantsuit01', top='#7c8088', bottom='#55585e', contrast=0.15); s.wear('shoes04', px=64, budget=300)
    s.wear('bob02', col='#4a3a30', hair=True); s.finish_skin('eyebrow010', '#3a2a24', 'brown', '#3a2a24'); return s


@who
def matron():
    s = extra('matron', 'female', {'young': 0.9, 'old': 0.1}, 1.66, 'young_caucasian_female')
    s.bare = gw(*ARMS)[:NB] > 0.3
    s.shell('top', upper(s, 0.0, 0.35, -0.02), '#c8c8c8', off=0.012, loose=10, drape=0.7)
    s.skirt('skirt', swatch('floral', hexc('#d8d8d8'), hexc('#8a8a8a'), 128), length=0.62, flare=0.12, off=0.02)
    stockings(s, '#b8a898', 0.3)
    s.wear('shoes04', px=64, budget=300)
    s.wear('toigo_blunt_bob_with_bangs', col='#6a4a30', hair=True, alpha=1.5); s.finish_skin('eyebrow010', '#4a3020', 'brown', '#4a3020'); return s


@who
def kid():
    s = extra('kid', 'male', {'baby': 0.3, 'child': 0.7}, 1.2, 'young_caucasian_male')
    s.wear('male_casualsuit04', top='#b0b0b0', bottom='#6a6a70', contrast=0.08); s.wear('shoes06', px=64, budget=300)
    s.wear('short02', col='#5a4030', hair=True); s.finish_skin('eyebrow006', '#4a3020', 'brown', '#4a3020'); return s


@who
def kidgirl():
    s = extra('kidgirl', 'female', {'baby': 0.2, 'child': 0.8}, 1.25, 'young_caucasian_female')
    s.bare = gw(*ARMS)[:NB] > 0.3
    s.shell('top', upper(s, 0.0, 0.4), '#c0c0c0', off=0.014, loose=10, drape=0.7)
    s.skirt('skirt', '#a8a8a8', length=0.6, flare=0.1, seg=28, rows=8)
    stockings(s, '#e0e0e0', 0.3)
    s.wear('shoes04', px=64, budget=300)
    s.wear('ponytail01', col='#6a4a30', hair=True, budget=1200); s.finish_skin('eyebrow006', '#4a3020', 'brown', '#4a3020'); return s


@who
def paperboy():
    s = extra('paperboy', 'male', {'child': 0.5, 'young': 0.5}, 1.72, 'young_caucasian_male', weight=-0.3)
    s.wear('male_casualsuit01', top='#6a6e78', bottom='#44464c', contrast=0.6); s.wear('shoes03', px=64, budget=300)
    s.wear('short02', col='#3a302a', hair=True)
    c = s.J['hips'] + [0.2, 0.05, 0]
    s.add('bag', geo.ellipsoid(c, [0.06, 0.16, 0.17], 10, 8), '#b0a890', bone='hips')
    s.finish_skin('eyebrow009', '#3a302a', 'brown', '#3a302a'); return s


def smock(name, col, skin='young_caucasian_male', race=(1, 0, 0)):
    s = extra(name, 'male', {'young': 1.0}, 1.8, skin, race, muscle=0.5)
    s.shell('top', upper(s, 0.05, 1.0, 0.01), col, off=0.02, loose=12, drape=0.7)
    s.skirt('tails', col, length=0.5, flare=0.05, off=0.035, seg=28, rows=8, folds=6)
    s.shell('legs', lower(s, 1.0, -0.2), '#26262a', off=0.01)
    s.wear('shoes03', px=64, budget=300)
    s.wear('short02', col='#2a2420', hair=True); s.finish_skin('eyebrow009', '#2a2420', 'brown', '#2a2420'); return s


@who
def guard(): return smock('guard', '#2c2c32')
@who
def attendant(): return smock('attendant', '#e4e4e0', 'young_asian_male', (0.3, 0.7, 0))


@who
def okeefe():
    s = extra('okeefe', 'female', {'young': 0.5, 'old': 0.5}, 1.62, 'middleage_caucasian_female', weight=0.3)
    stockings(s, '#8a7464', 0.04)
    s.wear('female_elegantsuit01', top='#7a6a58', bottom='#4a4a40', contrast=0.2); s.wear('shoes04', px=64, budget=300)
    s.wear('long01', col='#8a8680', hair=True, warp=lambda v: v + 0.01 * geo.noise3(v * 20, 3)[:, None])
    s.finish_skin('eyebrow006', '#6a645e', 'brown', '#7a766e'); return s


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(CAST)
    for n in names: CAST[n]().build(pv)
