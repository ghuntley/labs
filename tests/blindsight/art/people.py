"""The cast of Blindsight. blender -b --python people.py -- [names] [preview]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import *

CAST = {}
def who(f): CAST[f.__name__] = f; return f


# ------------------------------------------------------------------ skin
def grade(mul, sat=1.0, lift=0.0):
    def f(s, img, pm, cov):
        c = img[..., :3]; L = lum(c)[..., None]; img[..., :3] = np.clip((L + (c - L) * sat) * np.array(mul) + lift, 0, 1); return img
    return f


def blot(at, r, col, a=0.5):
    def f(s, img, pm, cov):
        m = np.exp(-((np.linalg.norm(pm - at(s), axis=-1)) / (r * s.hs)) ** 2) * a * cov
        img[..., :3] = img[..., :3] * (1 - m[..., None]) + hexc(col) * m[..., None]; return img
    return f


def sockets(a=0.35, col='#3a2a30'):
    return [blot(lambda s, e=e: getattr(s, e) + np.array([0, -0.008, 0.005]) * s.hs, 0.02, col, a) for e in ('eyeL', 'eyeR')]


def spots(strength=0.4, seed=1, col=(0.1, 0.4, 0.45)):
    def f(s, img, pm, cov):
        k = s.hs; rng = np.random.default_rng(seed)
        c = np.array([0, s.eyeL[1] - 0.035 * k, s.eyeL[2] + 0.01 * k])
        zone = np.exp(-(((pm - c) / (np.array([0.07, 0.03, 0.05]) * k)) ** 2).sum(-1)) * cov
        dots = ndimage.gaussian_filter((rng.random(cov.shape) > 0.95).astype(float), 1.1) * 6
        m = np.clip(dots, 0, 1) * np.clip(zone * 1.6, 0, 1) * strength
        img[..., :3] *= 1 - m[..., None] * np.array(col); return img
    return f


def stubble(col='#3a302a', a=0.5):
    def f(s, img, pm, cov):
        k = s.hs; my = s.v[B.b.groups['helper-upper-teeth']][:, 1].min(); x, y, z = np.abs(pm[..., 0]), pm[..., 1] - my, pm[..., 2] - s.headc[2]
        lim = 0.022 * k - 0.004 * k * sstep(0.02 * k, 0.04 * k, x) + sstep(0.035 * k, 0.068 * k, x) * 0.05 * k
        m = sstep(lim + 0.008, lim - 0.008, y) * sstep(-0.005, 0.02, z) * sstep(-0.1, -0.07, y) * (1 - sstep(0.028, 0.02, x) * sstep(0.011, 0.006, np.abs(y))) * cov
        nz = ndimage.gaussian_filter(np.random.default_rng(1).random(cov.shape), 0.8); nz = (nz - nz.mean()) / nz.std()
        m = (ndimage.gaussian_filter(m, 3) * a * np.clip(0.8 + nz * 0.3, 0, 1.3))[..., None]
        img[..., :3] = img[..., :3] * (1 - m) + hexc(col) * m; return img
    return f


def shaved(col, a=0.5):
    def f(s, img, pm, cov):
        sc = json.load(gzip.open(f'{DATA}/uv_layers/scalp_solid.json.gz')); R = cov.shape[0]
        im = Image.new('L', (R, R)); d = ImageDraw.Draw(im)
        for fi in sc: d.polygon([(B.b.vt[j][0] * R, (1 - B.b.vt[j][1]) * R) for _, j in B.b.faces[int(fi)]], fill=255)
        m = ndimage.gaussian_filter(np.asarray(im, float) / 255, 5)[..., None] * a
        img[..., :3] = img[..., :3] * (1 - m) + hexc(col) * m; return img
    return f


def iris(col, blank=False):
    def f(et):
        c = et[..., :3]; L = lum(c); sat = c.max(-1) - c.min(-1); m = (sat > 0.12) | (L < 0.35)
        m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
        if blank: c[m] = hexc(col) * (0.9 + 0.1 * L[m, None])
        else: c[m] = np.clip(hexc(col) * np.clip(L[m] / max(L[m].mean(), 0.05), 0, 2.5)[:, None], 0, 1)
        return et
    return f


def glow_eyes(s):
    for p in s.parts:
        if p.kind == 'eye': p.kind = 'glow'


# ------------------------------------------------------------------ garments
def lower(s, length=1.0, waist=0.0):
    J = s.J; y1 = J['thighL'][1] + (J['footL'][1] - J['thighL'][1]) * length
    return lambda c, T: (c[:, 1] < J['spine'][1] + waist * s.u) & (c[:, 1] > y1) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.05)


def upper(s, hem=0.0, sleeve=1.0, neck=0.0):
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (c[:, 1] > J['hips'][1] - hem * s.u) & (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] + neck * s.u) & (gw('head')[T].mean(1) < 0.2)


def whole(s, sleeve=1.0):
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] - 0.005)


def under(s, d=0.02): return lambda c: c[:, 1] < s.J['hips'][1] + d * s.u


def panels(s, base, dark, accent, style=0):
    """Seams, yokes and trim of a flight suit, laid out over the body."""
    J, u = s.J, s.u; base, dark, accent = hexc(base), hexc(dark), hexc(accent)
    def f(img, pm, cov):
        x, y, z = np.abs(pm[..., 0]) / u, pm[..., 1] / u, (pm[..., 2] - J['chest'][2]) / u
        sh, el, wr = J['upperArmL'][0] / u, J['foreArmL'][0] / u, J['handL'][0] / u
        hip, knee, ch, nk, ay = J['hips'][1] / u, J['shinL'][1] / u, J['upperChest'][1] / u, J['neck'][1] / u, J['upperArmL'][1] / u
        lx = J['thighL'][0] / u
        L = lum(img[..., :3]); det = np.clip(1 + (L / max(L[cov].mean(), 0.02) - 1) * 0.35, 0.75, 1.3)
        rng = np.random.default_rng(style); nz = ndimage.gaussian_filter(rng.random(L.shape), 1.0); nz = (nz - nz.mean()) / nz.std()
        c = np.ones(pm.shape) * base
        arm = x > sh + 0.01
        def put(m, col): c[m] = col
        def seam(d, w=0.004): c[np.abs(d) < w] *= 0.55
        yoke = ch + 0.02 + (x * 0.35 if style % 2 else -x * 0.25)
        put((y > yoke) & (x < sh + 0.09), dark)
        put((x > wr - 0.07) & arm, dark)
        put((np.abs(y - (hip + 0.07)) < 0.025) & ~arm, dark * 0.8)
        put((np.abs(y - knee) < 0.07) & (z > 0.0) & ~arm, dark)
        put((np.abs(x - el) < 0.05) & arm & (z < 0.02), dark)
        if style % 3 == 0: put((np.abs(y - yoke) < 0.012) & (x < sh + 0.09), accent)
        elif style % 3 == 1: put((np.abs(x - (el - 0.1)) < 0.018) & arm & (pm[..., 0] > 0), accent); put((np.abs(y - yoke) < 0.006) & (x < sh + 0.09), accent)
        else: put((x > lx + 0.055) & (y < hip) & ~arm & (np.abs(z) < 0.02), accent); put((np.abs(y - yoke) < 0.008) & (x < sh + 0.09), accent)
        # side panels and a breast patch
        put((x > 0.12) & (x < sh + 0.01) & (y > hip + 0.1) & (y < ch - 0.05) & (np.abs(z) < 0.05), dark * 1.1)
        put((pm[..., 0] / u > 0.05) & (pm[..., 0] / u < 0.11) & (np.abs(y - (ch - 0.06)) < 0.012) & (z > 0.03), accent)
        seam(np.where((z > 0.02) & (y > hip - 0.05) & (y < nk), x, 9), 0.005)
        seam(np.where(arm, x - (sh + 0.09), 9)); seam(np.where(~arm & (y < hip), x - lx, 9) * 1.0 + np.where(z > 0, 0, 9))
        seam(np.where(~arm & (z > 0.02), (x - 0.07 - (y - hip) * 0.15), 9))
        img[..., :3] = np.clip(c * det[..., None] * (1 + nz[..., None] * 0.03), 0, 1); return img
    return f


def ring(c, rx, rz, r, seg=24, n=8, flat=1.0, tilt=0.0):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    P = np.stack([np.sin(a) * rx, -np.cos(a) * tilt, np.cos(a) * rz], 1) + np.asarray(c)
    return geo.tube(P, r, n, closed=True, flat=flat)


def rbox(c, h, e=0.35, nu=16, nv=10):
    """A rounded box."""
    v, t, uv = geo.ellipsoid((0, 0, 0), (1, 1, 1), nu, nv)
    v = np.sign(v) * np.abs(v) ** e
    return v * np.asarray(h) + np.asarray(c), t, uv


def surf(s, x, y, front=True):
    ch = s.v[B.b.groups['helper-tights']]; m = (np.abs(ch[:, 0] - x) < 0.04 * s.u) & (np.abs(ch[:, 1] - y) < 0.04 * s.u)
    if not m.any(): return s.J['chest'][2]
    return ch[m][:, 2].max() if front else ch[m][:, 2].min()


def collar(s, col, h=0.045, kind='cloth'):
    u = s.u; c = s.J['neck'] + np.array([0, -0.025 * u, 0.005 * u])
    nv = s.v[:NB][(np.abs(s.v[:NB, 1] - (c[1] + 0.04 * u)) < 0.01 * u) & (np.abs(s.v[:NB, 0]) < 0.09 * u)]
    r = np.abs(nv[:, 0]).max() + 0.008 * u; cz = (nv[:, 2].min() + nv[:, 2].max()) / 2; rz = np.ptp(nv[:, 2]) / 2 + 0.01 * u
    prof = [(r * 1.25, -0.05 * u), (r * 1.04, 0.0), (r * 1.0, h * u), (r * 0.88, h * u), (r * 0.85, 0)]
    g = geo.lathe(prof, 24, center=(0, c[1], cz), sz=rz / r)
    v = g[0].copy(); v[:, 1] -= np.maximum(v[:, 2] - cz, 0) * 0.25
    W = np.zeros((len(v), len(BONES))); W[:, BI['upperChest']] = 0.6; W[:, BI['neck']] = 0.4
    return s.add('collar', (v, g[1], g[2]), col, W=W, kind=kind)


def gloves(s, col, kind='cloth', off=0.003):
    hw = gw(*HANDS)
    p = reduce(s.shell('gloves', lambda c, T: (hw[T].mean(1) > 0.4), col, off=off, group='body', kind=kind, loose=1), 1400)
    p.col = np.tile(hexc(col), (len(p.v), 1))
    s.hidden[:NB] |= hw[:NB] > 0.6
    s.gloved = True
    return p


def flight(s, base, dark, accent, style=0, boots='#1c1d20'):
    J = s.J; top = J['footL'][1] + (J['shinL'][1] - J['footL'][1]) * 0.4
    s.wear('matcreator_mc-skinsuit_2022', paint=panels(s, base, dark, accent, style), inflate=0.008, budget=3400 if s.hero else 1600, kind='cloth', cut=lambda c: c[:, 1] > top - 0.04 * s.u)
    collar(s, dark)
    s.shell('boots', lambda c, T: c[:, 1] < top, boots, off=0.02, kind='gloss', loose=10)


def eva(s, accent):
    """A heavy shielded suit: padded underlayer, armour plates, pack and an open helmet."""
    J, u = s.J, s.u
    shellc, dark = hexc('#74787c'), hexc('#3a3d42')
    def pad(v):
        x, y = np.abs(v[:, 0]), v[:, 1]
        rib = 0.85 + 0.15 * np.sin((x + y) * 160)
        c = np.tile(dark, (len(v), 1)) * rib[:, None]
        c[(np.abs(x - (J['upperArmL'][0] + 0.12 * u)) < 0.02 * u)] = hexc(accent)
        return c
    s.shell('under', lambda c, T: whole(s, 0.98)(c, T) & (c[:, 1] > J['footL'][1] + 0.12 * u), pad, off=0.022, loose=10, drape=0.9)
    def plate(img):
        L = lum(img[..., :3]); d = np.clip(L / max(L.mean(), 0.1), 0.4, 1.3)
        img[..., :3] = np.clip(shellc * d[..., None], 0, 1); return img
    s.wear('matcreator_mc-scifi-armor_jupiter7', recolor=plate, inflate=0.035, budget=4200, kind='gloss', px=512)
    gloves(s, '#2c2e32', 'gloss', 0.006)
    s.shell('boots', lambda c, T: c[:, 1] < J['footL'][1] + 0.2 * u, '#34373c', off=0.03, kind='gloss', loose=10)
    # life support pack
    cy = J['chest'][1] + 0.06 * u; allv = np.concatenate([p.v for p in s.parts]); zs = allv[(np.abs(allv[:, 1] - cy) < 0.08) & (np.abs(allv[:, 0]) < 0.12), 2]; bz = zs.min() - 0.06 * u
    s.add('pack', rbox((0, cy, bz), (0.17 * u, 0.24 * u, 0.08 * u)), '#6e7278', bone='upperChest', kind='gloss')
    s.add('tanks', geo.merge([geo.tube([(sg * 0.1 * u, cy - 0.2 * u, bz - 0.08 * u), (sg * 0.1 * u, cy + 0.2 * u, bz - 0.08 * u)], 0.045 * u, 12, caps=True) for sg in (-1, 1)]), '#a8acb0', bone='upperChest', kind='metal')
    s.add('packlight', rbox((0, cy + 0.12 * u, bz - 0.085 * u), (0.03 * u, 0.012 * u, 0.01 * u)), accent, bone='upperChest', kind='glow')
    fz = zs.max() + 0.01 * u
    s.add('chestbox', rbox((0, cy - 0.04 * u, fz), (0.08 * u, 0.05 * u, 0.025 * u)), '#3c4046', bone='chest', kind='gloss')
    s.add('chestlight', rbox((0.03 * u, cy - 0.03 * u, fz + 0.026 * u), (0.025 * u, 0.008 * u, 0.004 * u)), accent, bone='chest', kind='glow')
    # neck ring and helmet shell, open at the face
    k = s.hs; nc = J['neck'] + np.array([0, 0.0, 0.01 * u])
    s.add('neckring', ring(nc, 0.12 * u, 0.12 * u, 0.025 * u, 28, 8, 0.8), '#a0a4a8', bone='upperChest', kind='metal')
    hc = s.headc + np.array([0, -0.025 * k, 0.01 * k]); R = np.array([0.13, 0.155, 0.16]) * k
    # rings running out from the opening to the back of the shell
    th = np.linspace(0, 2 * np.pi, 49); rx, ry = np.cos(th), np.sin(th)
    ox = np.sign(rx) * np.abs(rx) ** 0.7 * 0.66; oy = np.sign(ry) * np.abs(ry) ** 0.7 * 0.5 - 0.08
    D0 = np.stack([ox, oy, np.sqrt(1 - ox ** 2 - oy ** 2)], 1)
    back = np.array([0, 0, -1.0]); ang = np.arccos(np.clip(D0 @ back, -1, 1))
    P = []
    for f in np.linspace(0, 1, 14):
        w0, w1 = np.sin((1 - f) * ang) / np.sin(ang), np.sin(f * ang) / np.sin(ang)
        P.append(D0 * w0[:, None] + back * w1[:, None])
    P = np.stack(P, 1)
    v, t, uv = geo.grid(P * R + hc); t = geo.outward(v, t, hc)
    s.add('helmet', (v, t, uv), '#80848a', bone='head', kind='gloss')
    s.add('lining', (hc + (v - hc) * 0.95, t[:, ::-1], uv), '#1a1b1e', bone='head')
    s.add('rim', geo.tube((D0[:-1] * R * 0.99 + hc), 0.014 * k, 8, closed=True, up=(0, 0, 1)), '#3a3d42', bone='head', kind='metal')
    s.add('stripe', geo.tube(np.array([hc + R * 1.01 * [0, math.sin(q), math.cos(q)] for q in np.linspace(0.55, 3.6, 16)]), 0.012 * k, 6, flat=0.4), accent, bone='head', kind='gloss')
    for sg in (-1, 1):
        lc = hc + np.array([sg * 0.14 * k, 0.05 * k, 0.03 * k])
        s.add(f'lamp{sg}', geo.tube([lc - [0, 0, 0.03 * k], lc + [0, 0, 0.04 * k]], 0.018 * k, 10, caps=True), '#2a2c30', bone='head', kind='metal')
        s.add(f'lens{sg}', geo.ellipsoid(lc + [0, 0, 0.042 * k], [0.014 * k, 0.014 * k, 0.005 * k], 10, 4), '#fff4e0', bone='head', kind='glow')
    s.marks['lamp'] = list(hc + np.array([0.14 * k, 0.05 * k, 0.08 * k]))


def visor(s, col='#08080c'):
    k = s.hs; face = s.v[:NB]
    a = np.linspace(-1.75, 1.75, 33); rows = np.linspace(-1, 1, 7)
    c = s.headc; y0 = s.eyeL[1]
    band = face[np.abs(face[:, 1] - y0) < 0.025 * k]
    ang = np.arctan2(band[:, 0], band[:, 2] - c[2]); rad = np.hypot(band[:, 0], band[:, 2] - c[2])
    R = np.array([rad[np.abs(ang - q) < 0.15].max() for q in a])
    R = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(R, 7), 2.5) + 0.012 * k
    H = (0.026 - 0.014 * sstep(0.6, 1.7, np.abs(a))) * k
    P = np.zeros((len(a), len(rows), 3))
    for j, r in enumerate(rows):
        rr = R - 0.006 * k * r * r
        P[:, j] = np.stack([np.sin(a) * rr, y0 + r * H + 0.002 * k, c[2] + np.cos(a) * rr], 1)
    v, t, uv = geo.grid(P); t = geo.outward(v, t, c)
    return s.add('visor', (v, t, uv), col, bone='head', kind='lens')


def implant(s, col='#60d0ff', sg=1):
    """A small interface port at the temple."""
    k = s.hs; hv = s.v[:NB]; y = s.eyeL[1] + 0.012 * k; z = s.eyeL[2] - 0.03 * k
    m = (np.abs(hv[:, 1] - y) < 0.01 * k) & (np.abs(hv[:, 2] - z) < 0.01 * k) & (hv[:, 0] * sg > 0)
    x = (hv[m][:, 0] * sg).max() * sg
    c = np.array([x, y, z])
    s.add('port', geo.ellipsoid(c, [0.005 * k, 0.011 * k, 0.011 * k], 12, 6), '#9aa0a8', bone='head', kind='metal')
    s.add('portlight', geo.ellipsoid(c + [sg * 0.004 * k, 0, 0], [0.003 * k, 0.005 * k, 0.005 * k], 8, 4), col, bone='head', kind='glow')


def butterfly(s):
    k = s.hs; hv = s.v[:NB]; x = s.eyeL[0] + 0.012 * k; y = s.eyeL[1] - 0.03 * k
    m = (np.abs(hv[:, 0] - x) < 0.006 * k) & (np.abs(hv[:, 1] - y) < 0.006 * k); z = hv[m][:, 2].max()
    n = normals(s.v[:NB], BT)[m].mean(0); n = norm(n); c = np.array([x, y, z]) + n * 0.002 * k
    up = norm(np.array([0, 1, 0]) - n * n[1]); rt = np.cross(up, n)
    ps = []
    for sg in (-1, 1):
        for (ox, oy, w, h) in ((0.006, 0.003, 0.006, 0.0045), (0.0045, -0.004, 0.004, 0.0035)):
            v, t, uv = geo.ellipsoid((0, 0, 0), (w * 0.8 * k, h * 0.7 * k, 0.0006 * k), 10, 4)
            v = v + [sg * ox * 0.8 * k, oy * 0.8 * k, 0]
            ps.append((c + v[:, :1] * rt + v[:, 1:2] * up + v[:, 2:] * n, t, uv))
    s.add('butterfly', geo.merge(ps), '#1c9a58', bone='head', kind='glow', occl=False)


# ------------------------------------------------------------------ the crew
IKE = {**macro('male', {'young': 0.6, 'old': 0.4}, weight=-0.9), 'forehead/forehead-scale-vert-incr': 1.0, 'cheek/*-cheek-volume-decr': 0.6, 'nose/nose-scale-vert-incr': 0.6,
       'nose/nose-hump-incr': 0.5, 'arms/measure-lowerarm-length-incr': 0.5, 'legs/lowerlegs-height-incr': 0.4, 'mouth/mouth-scale-horiz-incr': 0.4}
def ike_face(s, hair=True):
    s.paint += [grade((1.0, 0.97, 0.95), 0.8), stubble('#2a2420', 0.22), *sockets(0.25)]
    if hair: s.wear('short01', col='#2a2420', hair=True, contrast=1.0, inflate=0.004, warp=lambda v: v + (0.004 * geo.noise3(v * 30, 5))[:, None])
    implant(s, '#60ff90', 1); implant(s, '#60ff90', -1)
    s.finish_skin('eyebrow009', '#2a2420', 'brown', '#2a2420')

@who
def ike():
    s = Person('ike', IKE, 1.86, 'middleage_caucasian_male')
    flight(s, '#5d6a5c', '#2e3530', '#6fbf6a', 0); gloves(s, '#4a6a78', 'satin'); ike_face(s); return s
@who
def ikeS():
    s = Person('ikeS', IKE, 1.86, 'middleage_caucasian_male'); eva(s, '#50d070'); ike_face(s, False); return s


BATES = {**macro('female', {'young': 0.7, 'old': 0.3}, (0.4, 0.5, 0.1), weight=0.5, muscle=1.0), 'cheek/*-cheek-bones-incr': 0.7, 'chin/chin-width-incr': 0.5,
         'torso/measure-shoulder-dist-incr': 0.8, 'neck/measure-neck-circ-incr': 0.6, 'chin/chin-prominent-incr': 0.3}
def bates_face(s):
    s.paint += [grade((1.0, 0.92, 0.86), 0.95), shaved('#4a2a1c', 0.35)]
    s.finish_skin('eyebrow001', '#6a2e18', 'brown')

@who
def bates():
    s = Person('bates', BATES, 1.74, 'middleage_asian_female')
    flight(s, '#4a4e52', '#25282b', '#c8742c', 1); bates_face(s); return s
@who
def batesS():
    s = Person('batesS', BATES, 1.74, 'middleage_asian_female'); eva(s, '#ff8a30'); bates_face(s); return s


SUSAN = {**macro('female', {'young': 0.75, 'old': 0.25}, weight=0.35), 'cheek/*-cheek-volume-incr': 0.6, 'head/head-round': 0.5, 'torso/measure-hips-circ-incr': 0.5}
def susan_face(s, hair=True):
    s.paint += [grade((1.02, 0.98, 0.96), 0.9)]
    if hair: s.wear('toigo_curled_under_bob', col='#9a8458', hair=True, contrast=1.2, alpha=1.6)
    else: s.paint.append(shaved('#8a7448', 0.8))
    s.finish_skin('eyebrow010', '#6a5638', 'bluegreen', '#7a6644')

@who
def susan():
    s = Person('susan', SUSAN, 1.68, 'young_caucasian_female2')
    flight(s, '#6a6478', '#34303e', '#c9a0e8', 2); susan_face(s); return s
@who
def susanS():
    s = Person('susanS', SUSAN, 1.68, 'young_caucasian_female2'); eva(s, '#c080ff'); susan_face(s, False); return s


ROBERT = {**macro('male', {'young': 0.55, 'old': 0.45}, weight=-0.6), 'cheek/*-cheek-volume-decr': 1.0, 'cheek/*-cheek-bones-incr': 0.7, 'chin/chin-bones-incr': 1.0,
          'chin/chin-width-incr': 0.5, 'head/head-rectangular': 0.7, 'mouth/mouth-upperlip-volume-decr': 0.8, 'mouth/mouth-lowerlip-volume-decr': 0.6}
def robert_face(s, hair=True):
    s.paint += [grade((1.0, 0.98, 0.98), 0.6), *sockets(0.2)]
    if hair: s.wear('short04', col='#231e1c', hair=True, contrast=1.0)
    implant(s, '#ffb050', -1)
    s.E = {k: (v if k in ('blink', 'talk') else v * 0.15) for k, v in s.E.items()}  # a face that no longer moves
    s.finish_skin('eyebrow009', '#231e1c', 'grey', '#231e1c')

@who
def robert():
    s = Person('robert', ROBERT, 1.82, 'middleage_caucasian_male')
    flight(s, '#6e665c', '#38332e', '#d8b060', 1); robert_face(s)
    hp = s.J['handR'] + np.array([-0.09, -0.01, 0.02]) * s.u
    s.add('cig', geo.tube([hp, hp + [0, 0, 0.07]], 0.004, 6, caps=True), '#e8e4dc', bone='handR')
    s.add('ember', geo.ellipsoid(hp + [0, 0, 0.071], [0.0045] * 3, 6, 4), '#ff6020', bone='handR', kind='glow')
    return s
@who
def robertS():
    s = Person('robertS', ROBERT, 1.82, 'middleage_caucasian_male'); eva(s, '#ffc040'); robert_face(s, False); return s


LONG = {'arms/measure-lowerarm-length-incr': 1.0, 'arms/measure-upperarm-length-incr': 0.8, 'legs/lowerlegs-height-incr': 0.8, 'legs/upperlegs-height-incr': 0.5,
        'hands/*-hand-fingers-length-incr': 1.0, 'chin/chin-prognathism-incr': 1.4, 'chin/chin-prominent-incr': 1.2, 'chin/chin-height-incr': 1.0, 'chin/chin-bones-incr': 0.8,
        'cheek/*-cheek-volume-decr': 1.0, 'cheek/*-cheek-bones-incr': 1.0, 'mouth/mouth-scale-horiz-incr': 0.7, 'mouth/mouth-upperlip-volume-decr': 1.0, 'mouth/mouth-trans-forward': 0.6,
        'neck/measure-neck-height-incr': 0.6, 'head/head-scale-vert-incr': 0.3}
SARASTI = {**macro('male', {'young': 0.8, 'old': 0.2}, weight=-1.0, muscle=0.6), **LONG}


def fangs(s):
    k = s.hs; tt = s.v[B.b.groups['helper-upper-teeth']]; my = tt[:, 1].min()
    ps = []
    for sg in (-1, 1):
        x = sg * 0.016 * k; hv = s.v[:NB]; m = (np.abs(hv[:, 0] - x) < 0.005 * k) & (np.abs(hv[:, 1] - my) < 0.006 * k)
        z = hv[m][:, 2].max() - 0.001 * k
        ps.append(geo.tube([(x, my + 0.003 * k, z - 0.002 * k), (x, my - 0.004 * k, z + 0.001 * k), (x, my - 0.007 * k, z)], [0.002 * k, 0.0015 * k, 0.0002 * k], 6, caps=True))
    s.add('fangs', geo.merge(ps), '#e8e0d0', bone='head', kind='gloss', occl=False)


def sarasti_(name, bare):
    s = Person(name, SARASTI, 2.02, 'young_caucasian_male')
    flight(s, '#2a2b30', '#17181b', '#7a1c1c', 2, '#111114')
    s.paint += [grade((1.08, 1.07, 1.1), 0.3, 0.04), *sockets(0.45, '#5a4048'), blot(lambda s: s.mouth, 0.02, '#8a6068', 0.3)]
    s.wear('short04', col='#d8d4cc', hair=True, contrast=0.8)
    if not bare: visor(s)
    s.finish_skin('eyebrow009', '#b8b0a8', 'brown', '#c8c4bc', eyetint=iris('#ff3a20', blank=True), lash=False)
    glow_eyes(s); return s
@who
def sarasti(): return sarasti_('sarasti', False)
@who
def sarastiB(): return sarasti_('sarastiB', True)


@who
def vamp():
    s = Person('vamp', {**macro('female', {'young': 1.0}, weight=-1.0, muscle=0.4), **LONG}, 1.98, 'young_caucasian_female', hero=False, expr=False)
    s.shell('coat', upper(s, 0.05, 1.0, 0.01), '#1e1f24', off=0.018, loose=10, drape=0.8)
    s.skirt('tails', '#1e1f24', length=0.8, flare=0.06, off=0.03, seg=28, rows=10)
    s.boots('#111111', 0.8)
    s.paint += [grade((1.12, 1.1, 1.14), 0.25, 0.06)]
    s.wear('long01', col='#cfcac4', hair=True)
    s.finish_skin(None, '#888888', 'brown', '#b0aca8', eyetint=iris('#ffd040', blank=True), lash=False); glow_eyes(s); return s


# ------------------------------------------------------------------ Earth
@who
def chelsea():
    sh = {**macro('female', {'young': 1.0}, (0.35, 0.3, 0.35), weight=-0.5), 'legs/lowerlegs-height-incr': 0.6, 'arms/measure-lowerarm-length-incr': 0.4, 'cheek/*-cheek-bones-incr': 0.5, 'mouth/mouth-angles-up': 0.3}
    s = Person('chelsea', sh, 1.78, 'young_african_female')
    s.paint.append(grade((1.35, 1.3, 1.25), 0.85, 0.05))
    s.bare = gw(*ARMS)[:NB] > 0.3
    s.shell('top', lambda c, T: upper(s, 0.0, 0.0, 0.0)(c, T) & (c[:, 1] > s.J['hips'][1] + 0.03 * s.u), '#7a2a3a', off=0.008, loose=8, kind='satin', drape=0.5)
    collar(s, '#7a2a3a', 0.05, 'satin')
    s.wear('toigo_wool_pants', col='#26242c', px=256, cut=under(s, 0.08), inflate=0.012)
    s.wear('toigo_ankle_boots_female', col='#1a1a1e', px=128, budget=600)
    s.wear('culturalibre_hair_01', col='#2a1c18', hair=True, contrast=1.2)
    butterfly(s)
    s.finish_skin('eyebrow010', '#2a1c18', 'brown', '#2a1c18'); return s


@who
def pag():
    sh = {**macro('male', {'young': 0.8, 'old': 0.2}, (0.8, 0.1, 0.1), weight=0.3), 'nose/nose-volume-incr': 0.5, 'head/head-round': 0.4}
    s = Person('pag', sh, 1.76, 'young_caucasian_male2')
    s.wear('male_casualsuit05', top='#4e5a48', bottom='#3a4048', contrast=0.5)
    s.wear('shoes03', px=128, budget=600)
    s.paint += [spots(0.25, 3), stubble('#3a2c22', 0.4)]
    s.wear('short01', col='#4a3626', hair=True, inflate=0.004)
    s.glasses('#2a2a2e', r=0.022, thick=0.0025, shape=3.0, aspect=0.75)
    s.finish_skin('eyebrow009', '#3a2c22', 'brown', '#3a2c22'); return s


@who
def jim():
    sh = {**macro('male', {'young': 0.35, 'old': 0.65}, weight=-0.2, muscle=0.3), 'chin/chin-prominent-incr': 0.4, 'head/head-square': 0.5, 'mouth/mouth-angles-down': 0.3}
    s = Person('jim', sh, 1.82, 'middleage_caucasian_male')
    s.wear('toigo_male_suit_3', col='#3a3e46', contrast=0.9, keep=0.2)
    s.wear('shoes03', px=128, budget=600)
    s.wear('short04', col='#8a8884', hair=True)
    s.finish_skin('eyebrow009', '#6a6864', 'grey', '#7a7874'); return s


HELEN = {'cheek/*-cheek-bones-incr': 0.5, 'head/head-oval': 0.5, 'mouth/mouth-upperlip-volume-decr': 0.5, 'chin/chin-width-decr': 0.3}
@who
def helen():
    s = Person('helen', {**macro('female', {'young': 0.8, 'old': 0.2}, weight=-0.4), **HELEN}, 1.68, 'young_caucasian_female')
    s.wear('toigo_female_suit_2', col='#6a7a8a', contrast=0.8)
    s.wear('shoes04', px=128, budget=500)
    s.wear('toigo_inverted_bob', col='#5a3a2a', hair=True, contrast=1.3, alpha=1.5)
    s.finish_skin('eyebrow010', '#4a3024', 'green', '#4a3024'); return s


@who
def helenbed():
    s = Person('helenbed', {**macro('female', {'old': 1.0}, weight=-0.8), **HELEN}, 1.66, 'old_caucasian_female', hero=False)
    s.E = {'blink': EXPR_D['blink'] * s.k}
    s.v = s.v + s.E['blink']; s.E = {}
    s.shell('gown', whole(s, 0.9), '#b8c0c4', off=0.02, loose=10, drape=0.8); collar(s, '#b8c0c4', 0.03)
    s.paint.append(grade((0.95, 0.95, 0.98), 0.5))
    s.hat([(1.08, -0.9), (1.15, 0.0), (1.05, 0.7), (0.6, 1.15), (0, 1.25)], '#8a9098', lift=0.0, tilt=-0.75, kind='metal', sz=1.3)
    s.finish_skin('eyebrow006', '#6a6460', 'brown'); return s


@who
def kpag():
    sh = {**macro('male', {'baby': 0.3, 'child': 0.7}, (0.8, 0.1, 0.1), weight=0.1), 'cheek/*-cheek-volume-incr': 0.4}
    s = Person('kpag', sh, 1.28, 'young_caucasian_male')
    s.wear('toigo_fisherman_sweater', col='#7a6a3a', contrast=0.7, kind='knit')
    s.wear('toigo_wool_pants', col='#4a4a50', px=256, cut=under(s))
    s.wear('shoes06', col='#3a3a3e', px=64, budget=400)
    s.paint += [spots(0.5, 5), blot(lambda s: s.eyeL + np.array([0.01, -0.03, 0.01]) * s.hs, 0.016, '#6a4a78', 0.5)]
    s.wear('short01', col='#4a3626', hair=True, inflate=0.004)
    s.glasses('#3a2a20', r=0.024, thick=0.003, shape=2.4, aspect=0.85)
    s.finish_skin('eyebrow006', '#3a2c22', 'brown', '#3a2c22'); return s


def kid(name, col, hair, skin='young_caucasian_male', race=(1, 0, 0), style='short01'):
    s = Person(name, macro('male', {'child': 0.85, 'young': 0.15}, race, muscle=0.5), 1.42, skin, hero=False, expr=False)
    flight(s, col, '#2e3034', '#c8c8c8', 1)
    s.wear(style, col=hair, hair=True); s.finish_skin('eyebrow006', hair, 'brown', hair); return s
@who
def bully(): return kid('bully', '#8a3a30', '#b09060')
@who
def bully2(): return kid('bully2', '#3a5a7a', '#2a2420', 'young_asian_male', (0.2, 0.8, 0), 'short04')
@who
def bully3(): return kid('bully3', '#5a6a40', '#1e1a18', 'young_african_male', (0.1, 0, 0.9), 'short02')


def civ(name, sex, h, skin, race, base, accent, hair=None, hc='#2a2420'):
    s = Person(name, macro(sex, {'young': 0.8, 'old': 0.2}, race), h, skin, hero=False, expr=False)
    flight(s, base, '#2a2c30', accent, len(name))
    if hair: s.wear(hair, col=hc, hair=True)
    s.finish_skin('eyebrow009', hc, 'brown', hc); return s
@who
def civ1(): return civ('civ1', 'male', 1.8, 'young_african_male', (0.2, 0, 0.8), '#5a5e66', '#8aa0b8', 'short04', '#1a1614')
@who
def civ2(): return civ('civ2', 'female', 1.68, 'young_asian_female', (0.2, 0.8, 0), '#7a6e66', '#c0a080', 'ponytail01', '#1e1a18')


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(CAST)
    for n in names: CAST[n]().build(pv)
