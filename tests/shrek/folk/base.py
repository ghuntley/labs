"""Shared bases for the supporting cast: bodies, faces, hair, headwear and outfits."""
import sys, os, math, time, traceback
from contextlib import contextmanager
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *
from human import *
from hair import *
import sdf, garb

# Tint slots. A colour given as a slot number is painted neutral and recoloured at runtime (folk/cast.js).
SKIN_S, HAIR_S, C1, C2, C3, C4, C5 = 1, 2, 3, 4, 5, 6, 7
BASE = '#b4b4b4'
SKIN = '#d8a488'
RES = 0.55


def col(c): return BASE if isinstance(c, int) else c


def mark(m, c):
    if isinstance(c, int) and c and m is not None and len(m.f): m['slot'] = float(c)
    return m


def paint(m, c, mat): return mark(m.paint(col(c), mat), c)


def recolor_s(G, m, field, c, mat=None, th=0.0):
    """split_paint that understands tint slots."""
    o = m.meta.get('open', m).copy()
    if 'slot' in m.a and 'slot' not in o.a: o.transfer(m, 1, what=('a',), keys=('slot', 'col'))
    s = field(o.v); a, b = clip(o, s), clip(o, -s)
    if len(a.f): a.paint(col(c), mat); a['slot'] = float(c) if isinstance(c, int) else 0.0
    out = join([a, b])
    if th: out = hem(out, th, th * 2)
    out.meta = dict(m.meta); out.meta['open'] = o
    return garb._replace(G, m, out)


# ------------------------------------------------------------------ bodies
BUILDS = {
    'm': dict(),
    'lean': dict(sw=0.175, pelvis=(0.15, 0.095, 0.105), belly=(0.135, 0.095, 0.09), waist=(0.125, 0.09, 0.085), chest=(0.155, 0.11, 0.10), top=(0.16, 0.08, 0.085), uar=(0.045, 0.036), thr=(0.08, 0.054)),
    'stout': dict(sw=0.205, hw=0.115, pelvis=(0.195, 0.13, 0.13), belly=(0.215, 0.17, 0.12), waist=(0.205, 0.16, 0.115), chest=(0.195, 0.14, 0.12), top=(0.185, 0.1, 0.1), gut=0.06,
                  neckr=0.066, delt=0.066, uar=(0.062, 0.05), far=(0.05, 0.035), thr=(0.108, 0.068), shr=(0.066, 0.043), stance=0.02, hand=1.08),
    'big': dict(sw=0.25, hw=0.125, pelvis=(0.2, 0.13, 0.13), belly=(0.21, 0.16, 0.13), waist=(0.21, 0.15, 0.13), chest=(0.25, 0.165, 0.145), top=(0.24, 0.115, 0.125), gut=0.04, pec=0.03,
                neckr=0.085, delt=0.088, uar=(0.078, 0.062), far=(0.064, 0.046), thr=(0.118, 0.078), shr=(0.074, 0.05), hand=1.25, fthick=1.25, trap=0.055, stance=0.02, foot=(0.28, 0.11)),
    'hero': dict(sw=0.205, pelvis=(0.16, 0.10, 0.11), belly=(0.145, 0.10, 0.095), waist=(0.135, 0.10, 0.09), chest=(0.185, 0.13, 0.115), top=(0.19, 0.09, 0.095), pec=0.02,
                 delt=0.065, uar=(0.056, 0.043), far=(0.045, 0.032), neckr=0.058),
    'f': dict(sw=0.175, hw=0.094, pelvis=(0.172, 0.102, 0.115), belly=(0.142, 0.096, 0.092), waist=(0.124, 0.09, 0.082), chest=(0.148, 0.106, 0.096), top=(0.155, 0.076, 0.08),
              neckr=0.049, delt=0.049, uar=(0.043, 0.035), far=(0.036, 0.026), thr=(0.088, 0.056), shr=(0.054, 0.035), hand=0.95, bust=0.04, seat=0.015, trap=0.022, foot=(0.235, 0.086), ua=0.28, fa=0.25),
    'fstout': dict(sw=0.19, hw=0.11, pelvis=(0.215, 0.13, 0.14), belly=(0.195, 0.15, 0.11), waist=(0.175, 0.135, 0.105), chest=(0.18, 0.13, 0.11), top=(0.17, 0.092, 0.096),
                   neckr=0.057, delt=0.058, uar=(0.056, 0.044), far=(0.044, 0.031), thr=(0.112, 0.066), shr=(0.064, 0.041), hand=1.0, bust=0.06, gut=0.03, seat=0.03, foot=(0.24, 0.092)),
    'child': dict(hip=0.84, knee=0.45, shoulder=1.33, neck=1.39, headj=1.49, sw=0.175, pelvis=(0.16, 0.105, 0.11), belly=(0.155, 0.115, 0.10), waist=(0.145, 0.108, 0.098), chest=(0.16, 0.112, 0.102), top=(0.16, 0.082, 0.088), ua=0.27, fa=0.24, hand=1.1),
    'short': dict(hip=0.62, knee=0.34, ankle=0.09, shoulder=1.12, neck=1.19, headj=1.31, sw=0.25, hw=0.12, ua=0.29, fa=0.26, hand=1.3, fthick=1.2,
                  pelvis=(0.21, 0.15, 0.15), belly=(0.23, 0.19, 0.14), waist=(0.22, 0.18, 0.14), chest=(0.23, 0.17, 0.15), top=(0.22, 0.12, 0.13), gut=0.06,
                  neckr=0.09, delt=0.085, uar=(0.072, 0.06), far=(0.062, 0.048), thr=(0.105, 0.075), shr=(0.073, 0.055), calf=0.012, foot=(0.32, 0.13), trap=0.04, stance=0.02),
}
GIRTH = {'m': 0.3, 'lean': 0.2, 'stout': 0.6, 'big': 0.75, 'hero': 0.35, 'f': 0.22, 'fstout': 0.5, 'child': 0.25, 'short': 0.6}

# ------------------------------------------------------------------ faces
FACES = {
    'plain': params(MALE, nosep=1.2, nosetip=1.15, eyer=0.0158),
    'long': params(MALE, w=0.94, face=1.12, jaw=1.0, chinl=1.2, nosel=1.15, nosep=1.35, hook=0.5, cheek=1.0, apple=0.85, eyer=0.0155),
    'round': params(MALE, w=1.08, face=0.96, jaw=1.15, jawsq=0.2, apple=1.45, jowl=0.6, dchin=0.6, nosetip=1.5, nosew=1.3, nosel=0.92, nosep=1.2, chin=1.25, eyer=0.0152, neck=0.062),
    'square': params(MALE, jaw=1.2, jawsq=1.0, chin=1.5, chinl=1.15, chinf=0.006, cleft=0.5, brow=1.6, cheek=1.08, nosep=1.2, nosew=1.2),
    'gaunt': params(MALE, w=0.95, face=1.06, jaw=0.98, apple=0.7, cheek=1.08, nosep=1.4, nosel=1.12, hook=0.8, age=0.7, chin=1.1, chinf=0.006),
    'old': params(MALE, age=1.2, jowl=0.5, nosetip=1.45, nosel=1.1, nosep=1.3, hook=0.5, eyetop=0.34, browt=0.0065, apple=0.95),
    'handsome': params(MALE, jaw=1.12, jawsq=0.7, chin=1.3, chinl=1.08, chinf=0.004, cheek=1.05, apple=0.9, nosep=1.1, nosew=1.0, brow=1.3),
    'woman': params(FEMALE, eyer=0.0166),
    'woman2': params(FEMALE, w=1.04, jaw=1.0, apple=1.4, chin=1.0, chinl=0.9, nosetip=1.2, upturn=0.5, face=0.94, nosep=1.0),
    'crone': params(FEMALE, age=1.3, jowl=0.6, nosel=1.15, nosep=1.4, hook=1.0, nosetip=1.3, chinf=0.01, chinl=1.1, eyetop=0.36, eyer=0.015, lipu=0.0055, lipl=0.0065, apple=0.95, brow=0.9),
    'hag': params(FEMALE, age=1.2, face=1.08, nosel=1.3, nosep=2.0, hook=1.5, nosetip=1.25, chinf=0.02, chinl=1.35, chin=0.95, apple=0.7, cheek=1.1, brow=1.4, jaw=0.95, eyer=0.0155),
    'boy': params(FEMALE, w=1.04, face=0.92, jaw=1.0, chinl=0.88, chin=1.0, apple=1.3, eyer=0.0168, nosel=0.88, nosep=0.95, nosetip=1.1, lipu=0.006, lipl=0.008, full=0.003, browt=0.0038, arch=0.003, tilt=0.06, neck=0.05),
}
FEM = ('woman', 'woman2', 'crone', 'hag')


def folk_face(kind='plain', res=RES, lite=True, skin=SKIN, brow=HAIR_S, fem=None, mod=None, **kw):
    P = dict(FACES[kind]) if isinstance(kind, str) else dict(kind)
    P.update(mod or {})
    fem = (kind in FEM) if fem is None else fem
    pk = dict(socket=0.06, blushw=0.22, var=0.025); pk.update(kw.pop('paint', None) or {})
    P['crease'] = min(P['crease'], 0.4)
    F = human_face(P, skin, res, paint=pk, brow=col(brow) if brow else None, lite=lite, lash=kw.pop('lash', 0.35 if fem and P['age'] < 0.5 else 0),
                   lip=kw.pop('lip', '#b86a60' if fem else None), teethkw=kw.pop('teethkw', dict(n=5 if res > 0.7 else 4, detail=1 if res > 0.8 else 0, gums=res > 0.7)), **kw)
    if isinstance(brow, int):
        for p in F.parts:
            if p.get('mat', -1.0)[0] == MAT['hair'] and p.v[:, 1].mean() > 0.012: mark(p, brow)
    F.S = Scalp(F.sc, (0, 0.02, -0.012), 0.1)
    sk = F.H.skin; o = sk['ft'] >= 0; sk.a['ao'][o] = 0.6 + 0.4 * sk.a['ao'][o]
    return F


def stubble(F, c='#4a3a30', amt=0.35):
    m = F.H.skin; V = m.v; L = F.sc.L
    lim = L['mouth'] + 0.012 + np.maximum(0, 0.09 - V[:, 2]) * 0.75
    w = sstep(lim + 0.006, lim - 0.008, V[:, 1]) * sstep(-0.01, 0.02, V[:, 2]) * sstep(L['chin'] - 0.04, L['chin'] - 0.01, V[:, 1]) * (1 - m.get('lip', 0.0)) * (m['ft'] >= 0)
    m.tint(c, w * amt)


# ------------------------------------------------------------------ hair (head space)
def hairstyle(F, style, c=HAIR_S, res=RES, seed=0):
    S = F.S; n = int(64 * res) + 8; rows = int(16 * res) + 4; k = col(c)
    rng = np.random.default_rng(seed + 7)
    if style == 'short':
        ln = hairline(0.5, 0.34, -0.12, -0.8)
        m = cap(S, ln, lambda az, t: 0.010 + 0.012 * np.maximum(np.cos(az), 0) * np.sin(np.pi * t) + 0.004 * np.sin(np.pi * t), k, n, rows, ridge=0.002, nr=14, seed=seed, edge=0.85)
        specs = []
        cnt = int(14 * res) + 4
        for i in range(cnt):
            a = -math.pi + (i + rng.uniform(0.2, 0.8)) / cnt * TAU; e = float(ln(a)); sw = 0.35 if abs(a) < 1.2 else 0.1
            specs.append([(a - sw, 1.25, 0.008), (a - sw * 0.5, (1.25 + e) / 2 + 0.1, 0.021 if abs(a) < 1 else 0.013), (a, e + 0.0, 0.004)])
        m = join([m, locks(S, specs, k, 0.02, 0.004, 7, seed, taper=(0.3, 1, 0.35), root=0.9, var=0.06)])
    elif style == 'swept':
        m = pulled(S, hairline(0.52, 0.36, -0.12, -0.8), unit([0, -0.3, -1]), lambda az, el, t: 0.012 + 0.016 * sstep(0.3, 1.0, el) * (np.cos(az) * 0.5 + 0.5), k, n, rows + 4, ridge=0.002, nr=16, seed=seed)
        m = join([m, over(m.meta['grid'][::-1], int(16 * res) + 4, k, 0.016, 0.005, seed, (0.05, 0.8), c=S.c, taper=(0.6, 1, 0.2), root=0.85)])
    elif style == 'crop':
        m = cap(S, hairline(0.5, 0.36, 0.05, -0.7), 0.006, k, n, rows)
    elif style == 'bowl':
        m = bob(S, -0.02, k, open_=0.9, fringe=0.2, thick=0.018, flare=0.004, curl=0.01, puff=0.006, n=n, rows=rows + 6, ridge=0.0015, nr=16, soft=0.6)
    elif style == 'shaggy':
        m = bob(S, lambda a: -0.05 - 0.03 * abs(a) / 3, k, open_=0.85, fringe=0.22, thick=0.018, flare=0.015, n=n, rows=rows + 6, ridge=0.003, nr=13, jag=0.012, wave=0.004, soft=0.5, seed=seed)
    elif style == 'long':
        m = bob(S, lambda a: -0.17 - 0.16 * sstep(1.3, 2.6, abs(a)), k, open_=1.0, fringe=0.55, thick=0.015, flare=0.035, n=n, rows=rows + 12, ridge=0.002, nr=18, wave=0.004, soft=0.4, puff=0.004)
    elif style == 'shoulder':
        m = bob(S, -0.13, k, open_=1.0, fringe=0.5, thick=0.016, flare=0.025, curl=0.01, n=n, rows=rows + 8, ridge=0.002, nr=16, wave=0.004, soft=0.4, puff=0.004)
    elif style == 'curls':
        m = bob(S, -0.08, k, open_=1.0, fringe=0.45, thick=0.02, flare=0.03, curl=0.0, n=n, rows=rows + 8, ridge=0.004, nr=14, wave=0.008, soft=0.4, puff=0.01)
    elif style in ('bun', 'tied', 'updo'):
        to = unit([0, 0.15 if style == 'bun' else -0.4 if style == 'tied' else 0.75, -1])
        ln = hairline(0.46, 0.26, -0.3, -0.9)
        g = pulled(S, ln, unit([0, -0.05, -1]), lambda az, el, t: (0.012 + (0.02 if style == 'updo' else 0.008) * sstep(0.2, 1.0, el) + 0.008 * np.exp(-((np.abs(az) - 1.4) / 0.6) ** 2)), k, n, rows + 4, ridge=0.0012, nr=16, gather=to)
        r = S.c + to * (S.rad(to[None])[0] + 0.025)
        m = join([g, bun(r, 0.045 if style != 'tied' else 0.028, k, to, 5)])
    elif style == 'bald':
        m = cap(S, hairline(0.5, 0.3, -0.05, -0.75), 0.012, k, n // 2 + 6, 8, a0=1.25, arc=TAU - 2.5, top=0.4, ridge=0.002, nr=16)
    elif style == 'tonsure':
        m = cap(S, hairline(0.5, 0.4, 0.1, -0.5), 0.012, k, n, 6, top=0.8)
    elif style == 'curly':
        def b(s):
            with s.group(amp=0.008, freq=45, kind=1):
                s.ell((0, 0.045, -0.02), (0.095, 0.098, 0.115))
            s.ell((0, -0.04, 0.09), (0.068, 0.10, 0.09), op='sub', k=0.01); s.cut((0, -0.03, 0), unit([0, -1, 0.3]), k=0.01)
        m = mass(F.sc, b, k, cell=0.005, tris=int(2600 * res))
    else: return None
    if style in ('bowl', 'shaggy', 'long', 'shoulder', 'curls') and res > 0.65:
        G_ = m.meta['grid']; m = join([m, over(G_, int(18 * res) + 4, k, 0.02, 0.003, seed, (0.25, 1.0), c=S.c, taper=(0.2, 1, 0.4), root=0.92, lift=-0.0015)])
    m.meta = {}
    return mark(m, c)


def facial(F, style, c=HAIR_S, res=RES):
    """Beards and moustaches in head space."""
    s, P, L = F.sc, F.P, F.sc.L; my, ny, cy, mw = L['mouth'], L['nose'], L['chin'], P['mouthw']
    out = []; mo = None; k = col(c)
    yy = my + (ny - my) * 0.42
    if style in ('moustache', 'full', 'goatee', 'long', 'short'):
        mo = moustache(s, [(0.0, yy + 0.002), (mw * 0.6, yy), (mw * 1.15, yy - 0.008), (mw * 1.3, my - 0.012)], 0.007, 0.005, k)
    elif style == 'handlebar':
        mo = moustache(s, [(0.0, yy + 0.002), (mw * 0.7, yy - 0.002), (mw * 1.4, yy - 0.003, 0.008), (mw * 1.9, yy + 0.014, 0.012)], 0.006, 0.005, k)
    elif style == 'pencil':
        mo = moustache(s, [(0.004, yy - 0.002), (mw * 0.6, yy - 0.002), (mw * 1.15, yy - 0.006)], 0.003, 0.003, k)
    elif style == 'walrus':
        mo = moustache(s, [(0.0, yy + 0.003), (mw * 0.7, yy), (mw * 1.3, my - 0.006, 0.008), (mw * 1.4, my - 0.03, 0.006)], 0.011, 0.008, k, taper=(0.9, 1.1, 0.5))
    if mo is not None: out.append(mo)
    if style in ('full', 'long', 'short', 'goatee', 'chops', 'soul'):
        ln = {'full': 0.045, 'long': 0.17, 'short': 0.0, 'goatee': 0.04, 'chops': 0.0, 'soul': 0.02}[style]
        th = {'full': 0.009, 'long': 0.014, 'short': 0.0045, 'goatee': 0.007, 'chops': 0.01, 'soul': 0.006}[style]
        zc = s.front(0, cy + 0.015)[2]
        def ext(b):
            if style == 'long': b.cone((0, cy + 0.01, zc - 0.03), (0, cy - ln, zc + 0.0), 0.042, 0.014, sq=(1.1, 0.7), k=0.03)
            elif ln: b.cone((0, cy + 0.012, zc - 0.025), (0, cy - ln, zc - 0.01), 0.03 if style == 'full' else 0.014, 0.012 if style == 'full' else 0.004, k=0.03)
        def cut(b):
            if style in ('goatee', 'soul'):
                b.ell((0, cy - 0.01, zc), (0.024 if style == 'goatee' else 0.012, 0.08, 0.07), op='int', k=0.005); b.cut((0, my - 0.013, 0), (0, 1, 0), k=0.004); return
            b.cut((0, my - 0.012, zc + 0.01), unit([0, 1, 0.62]), k=0.008)
            b.cut((0, 0, 0.0), (0, 0, -1), k=0.01)
            if style == 'long': b.cut((0, cy - 0.03, 0.0), unit([0, -0.5, -1]), k=0.01)
            else: b.cut((0, cy - 0.02 - ln, 0.04), unit([0, -1, -0.8]), k=0.01)
            b.ell((0, my, zc + 0.01), (mw * 1.15, 0.015, 0.05), op='sub', k=0.006)
            if style == 'chops': b.box((0, cy, 0.08), (0.035, 0.1, 0.1), op='sub', k=0.01)
        out.append(beard(s, cut, th, k, cell=0.0035, tris=int((3200 if style == 'long' else 2000) * res), extra=ext))
    if not out: return None
    return mark(join(out), c)


def jaw_share(F, m):
    H = F.H; sel = np.where(F.outer)[0]; _, i = cKDTree(H.skin.v[sel]).query(m.v, k=6)
    my = H.seam3[0][1]; below = sstep(my + 0.004, my - 0.015, m.v[:, 1])
    jw = H.jw[sel][i].mean(1)
    return np.clip(np.maximum(jw, below * sstep(0.0, 0.04, m.v[:, 2]) * 0.9) * (0.15 + 0.85 * below), 0, 1)


def wear_beard(F, m):
    """Attach facial hair to the face so it follows the jaw."""
    if m is not None: F.ride(m, jaw_share(F, m))


# ------------------------------------------------------------------ headwear (head space)
def _fit(m, y=0.055, z=-0.012, tilt=-8, sz=1.18, s=1.0, roll=0.0):
    return m.tf((tilt, 0, roll), (0, y, z), (s, s, s * sz))


def feather(base, d, L, c='#c02020', w=None, up=(1, 0, 0)):
    d = unit(d); base = A(base); w = w or L * 0.11; t = np.linspace(0, 1, 9)
    C = base + np.outer(t * L, d) + np.outer(t ** 2 * L * 0.22, [0, -1, 0])
    r = w * np.sin(np.pi * np.clip(t * 0.9 + 0.06, 0, 1)) ** 0.7 + L * 0.006
    return paint(sweep(C, r, 6, up=up, ry=r * 0.15 + L * 0.006), c, 'feather')


def rev(prof, n=24, per=3, **kw):
    P = spline(A(prof), per=per) if per and len(prof) > 3 else A(prof); P = P.copy(); P[:, 0] = np.maximum(P[:, 0], 0)
    return lathe(P, n, **kw)


def hat(kind, c='#6a4a30', c2='#c8a040', mat='cloth', res=RES, F=None):
    n = int(28 * res) + 8; w = (F.P['w'] if F is not None and hasattr(F, 'P') else 1.0)
    L = lambda prof, cc=c, mt=mat, per=3: paint(rev(prof, n, per), cc, mt)
    ring = lambda r, y, t, cc=c2, mt='leather': paint(lathe([(r - t, y - t), (r + t * 0.5, y - t), (r + t, y), (r + t * 0.5, y + t), (r - t, y + t)], n), cc, mt)
    if kind == 'bycocket':
        m = L([(0.0, 0.0), (0.086, 0.0), (0.09, 0.03), (0.07, 0.07), (0.03, 0.092), (0.0, 0.098)])
        m.v[:, 2] *= np.where(m.v[:, 2] > 0, 1.45, 1.2); m.v[:, 1] += np.maximum(m.v[:, 2], 0) * 0.2
        brim = L([(0.085, -0.005), (0.10, 0.0), (0.106, 0.03), (0.097, 0.036), (0.088, 0.01)]).shade(0.8)
        brim.v[:, 2] *= np.where(brim.v[:, 2] > 0, 1.6, 1.25); brim.v[:, 1] += np.maximum(brim.v[:, 2], 0) * 0.3
        f = feather((0.085, 0.03, 0.02), (0.25, 0.55, -1), 0.2, c2)
        return _fit(join([m, brim, f]), 0.062, tilt=-6, sz=1.1, s=w)
    if kind == 'straw':
        return _fit(join([L([(0.0, 0.0), (0.2, -0.02), (0.21, -0.01), (0.09, 0.014), (0.085, 0.07), (0.05, 0.095), (0, 0.1)], c, 'straw'), ring(0.09, 0.026, 0.01, c2, 'cloth')]), 0.062, sz=1.08, s=w)
    if kind == 'kettle':
        return _fit(join([L([(0.0, 0.0), (0.15, -0.025), (0.156, -0.016), (0.098, 0.012), (0.095, 0.06), (0.06, 0.105), (0, 0.118)], c, 'metal'), ring(0.098, 0.022, 0.006, c2, 'metal')]), 0.05, tilt=-4, sz=1.12, s=w)
    if kind == 'witch':
        m = L([(0.0, 0.0), (0.2, -0.01), (0.205, 0.002), (0.09, 0.016), (0.06, 0.12), (0.03, 0.24), (0.0, 0.34)], per=4)
        h = np.maximum(m.v[:, 1] - 0.1, 0); m.v[:, 2] -= h ** 2 * 1.6; m.v[:, 0] += h ** 2 * 0.5
        r = np.hypot(m.v[:, 0], m.v[:, 2]); m.v[:, 1] += 0.012 * np.sin(np.arctan2(m.v[:, 0], m.v[:, 2]) * 3) * sstep(0.1, 0.2, r) * (m.v[:, 1] < 0.05)
        return _fit(join([m, ring(0.089, 0.03, 0.012, c2, 'cloth')]), 0.065, sz=1.08, s=w)
    if kind == 'beret':
        m = L([(0.0, 0.0), (0.088, 0.0), (0.125, 0.022), (0.12, 0.045), (0.06, 0.07), (0, 0.075)])
        return join([m, ring(0.091, 0.006, 0.008, c2, 'cloth'), feather((0.1, 0.03, 0), (0.4, 0.7, -0.6), 0.18, '#e8e0d0')]).tf((-5, 0, -12), (0.01, 0.062, -0.01), (w, w, w * 1.12))
    if kind == 'pointy':
        m = L([(0.0, 0.0), (0.09, 0.0), (0.092, 0.03), (0.07, 0.10), (0.04, 0.18), (0.0, 0.27)], per=4)
        h = np.maximum(m.v[:, 1] - 0.06, 0); m.v[:, 2] -= h ** 2 * 2.6; m.v[:, 1] -= h ** 2 * 1.0
        return _fit(join([m, ring(0.093, 0.015, 0.016, c2, mat)]), 0.052, sz=1.15, s=w)
    if kind == 'alpine':
        m = L([(0.0, 0.0), (0.135, 0.0), (0.14, 0.012), (0.09, 0.012), (0.075, 0.06), (0.035, 0.11), (0, 0.125)])
        return _fit(join([m, ring(0.088, 0.026, 0.01, c2, 'cloth'), feather((0.085, 0.03, 0), (0.2, 1, -0.5), 0.14, '#c03020')]), 0.065, sz=1.1, s=w)
    if kind == 'mitre':
        m = L([(0.0, 0.0), (0.088, 0.0), (0.098, 0.08), (0.085, 0.17), (0.0, 0.27)], c, 'silk')
        sq = 1 - 0.65 * sstep(0.05, 0.27, m.v[:, 1]); m.v[:, 2] *= sq
        ys = np.linspace(0.0, 0.25, 10); rr = np.interp(ys, [0, 0.08, 0.17, 0.27], [0.088, 0.098, 0.085, 0.0]) * (1 - 0.65 * sstep(0.05, 0.27, ys))
        C = np.stack([0 * ys, ys, rr + 0.003], 1); band = band_on(None, C, np.tile([0, 0.3, 1.0], (10, 1)), 0.022, col(c2), 'gold', 0.004)
        return _fit(join([m, band, band.copy().tf((0, 180, 0)), ring(0.091, 0.015, 0.013, c2, 'gold')]), 0.06, tilt=-3, sz=1.12, s=w)
    if kind == 'crown':
        parts = [lathe([(0.085, 0), (0.092, 0), (0.098, 0.05), (0.09, 0.05), (0.085, 0)], n).paint(col(c2), 'gold')]
        for i in range(8):
            a = i / 8 * TAU; p = A([math.sin(a) * 0.095, 0.045, math.cos(a) * 0.095])
            parts += [sweep(np.array([p, p + [0, 0.04, 0]]), [0.016, 0.003], 5).paint(col(c2), 'gold'), ball(p + [0, 0.045, 0], 0.008, 6).paint(col(c2), 'gold'), ball(p * [1.03, 0.55, 1.03], 0.009, 6).paint('#b01828', 'gloss')]
        parts.append(L([(0.088, 0.01), (0.08, 0.06), (0.04, 0.085), (0, 0.09)], c, 'velvet'))
        return _fit(join(parts), 0.075, tilt=-5, sz=1.15, s=w)
    if kind == 'tiara':
        th = np.linspace(-1.1, 1.1, 20); C = np.stack([np.sin(th) * 0.085, 0.0 * th, np.cos(th) * 0.085], 1)
        parts = [sweep(C, 0.004, 5)]
        for i in range(-2, 3):
            a = i * 0.35; p = A([math.sin(a) * 0.085, 0, math.cos(a) * 0.085]); h = 0.04 - abs(i) * 0.01
            parts += [sweep(np.array([p, p + [0, h, 0]]), [0.008, 0.002], 5), ball(p + [0, h, 0], 0.006, 6)]
        return _fit(join(parts).paint(col(c2), 'gold'), 0.085, z=0.0, tilt=-25, sz=1.15, s=w)
    if kind == 'chaperon':
        m = L([(0.0, 0.0), (0.088, 0.0), (0.108, 0.035), (0.1, 0.075), (0.0, 0.095)])
        return _fit(join([m, ring(0.094, 0.012, 0.014, c2, mat)]), 0.058, sz=1.12, s=w)
    if kind == 'bow':
        parts = [ball((0, 0, 0), 0.015, 8)] + [ball((s * 0.04, 0.005, 0), (0.04, 0.025, 0.012), 10, R=(0, 0, s * 15)) for s in (1, -1)]
        return paint(join(parts), c, 'silk').tf((-20, 0, 0), (0, 0.135, 0.02))
    if kind == 'headband':
        S = F.S; C = S.path([(-1.7, 0.2), (-1.0, 0.9), (0, 1.15), (1.0, 0.9), (1.7, 0.2)], 20, 0.022)
        return mark(band_on(None, C, unit(C - S.c), 0.022, col(c), 'silk', 0.006), c)
    if kind == 'nightcap':
        C = spline(A([(0, 0, 0), (0, 0.06, -0.01), (0.02, 0.12, -0.05), (0.07, 0.12, -0.1), (0.11, 0.04, -0.12), (0.12, -0.04, -0.12)]), n=14)
        t = np.linspace(0, 1, 14); r = 0.092 * (1 - t) ** 0.9 + 0.008
        return _fit(join([paint(sweep(C, r, 16), c, mat), ring(0.093, 0.01, 0.014, c2, mat), paint(ball(C[-1], 0.025, 10), c2, 'fur')]), 0.06, sz=1.1, s=w)
    raise ValueError(kind)


def hood(F, c, mat='cloth', drop=0.2, open_=1.0, peak=0.03, res=RES, th=0.022, flare=0.07):
    """Cloth hood around the head, open at the face."""
    S = F.S
    m = bob(S, -drop, col(c), open_=open_, fringe=0.42, thick=th, flare=flare, puff=0.01, n=int(56 * res) + 8, rows=int(22 * res) + 6, ridge=0.004, nr=9, mat=mat, soft=0.45)
    q = m.v - [0, 0.09, -0.09]; g = np.exp(-(q ** 2).sum(1) / 0.004); m.v[:, 2] -= peak * g; m.v[:, 1] += peak * 0.5 * g
    m.meta = {}
    return mark(m, c)


# ------------------------------------------------------------------ the builder
class Fig:
    """One supporting character under construction."""

    def __init__(self, name, h, build='m', res=RES, skin=SKIN, tris=5000, mat='skin', tint=True, body=None, mesh=None, **kw):
        self.M = Model(name); self.res = res; self.skin = skin; self.tint = tint and skin == SKIN
        d = dict(BUILDS[build]) if isinstance(build, str) else dict(build); d.update(kw)
        if build not in ('child', 'short') and isinstance(build, str):
            d.setdefault('hip', 0.95); d.setdefault('shoulder', 1.49); d.setdefault('neck', 1.54); d.setdefault('headj', 1.61)
        self.girth = GIRTH.get(build, 0.3) if isinstance(build, str) else 0.3
        self.style = 'f' if build in ('f', 'fstout') else 'short' if build in ('short', 'child') else 'ogre' if build == 'big' else 'm'
        self.B = B = body or Body(h=h, **d); B.rig(self.M)
        self.k = B.k
        self.body, self.G = body_for(B, skin, tris, res, mat, **(mesh or {}))
        self.hair, self.extra, self.opts, self.hopts = [], [], {}, {}
        self.hands = None; self.F = None; self.pal = {}; self.show = []
        self.kw = {}

    # ---- helpers
    def y(self, u): return torso_y(self.G, u)
    def x(self, u): return arm_x(self.G, u)
    def add(self, m, c=None, mat=None, bone=None):
        if m is None or not len(m.f): return m
        if c is not None: paint(m, c, mat or 'cloth')
        if bone: m.bind(bone)
        return self.G.add(m)
    def on(self, u, ang, off=0.02):
        return self.G.on_trunk(self.y(u), ang, off * self.k)

    @contextmanager
    def opt(self, name, default=False):
        """Everything added inside becomes an optional part chosen at runtime."""
        G = self.G; keep, cover, hair = G.parts, G.cover.copy(), self.hair
        G.parts = []; self.hair = []
        yield self
        self.opts.setdefault(name, []).extend(G.parts); self.hopts.setdefault(name, []).extend(self.hair)
        G.parts, G.cover, self.hair = keep, cover, hair
        if default: self.show.append(name)

    # ---- head
    def face(self, kind='plain', hs=None, at=None, ears=True, **kw):
        kw.setdefault('skin', self.skin); kw.setdefault('res', self.res)
        if 'brow' not in kw and not self.tint: kw['brow'] = '#4a3020'
        B = self.B; hs = hs or (1.14 * B.k)
        mod = dict(kw.pop('mod', {}) or {}); mod.setdefault('neck', min(0.075, max(0.04, B.neckr / hs * 1.02)))
        self.F = folk_face(kind, mod=mod, **kw)
        self.hs = hs; j = B.J['head']
        self.at = A(at) if at is not None else A([0, j[1] + 0.055 * hs, j[2] + 0.016 * hs])
        if ears: self.hair.append(mark(ears_for(self.F, self.skin, 0.06), SKIN_S if self.tint else 0))
        return self.F

    def custom_face(self, F, at, hs, c=(0, 0.02, -0.01), R=0.1):
        self.F, self.at, self.hs = F, A(at), hs
        F.S = Scalp(F.sc if hasattr(F, 'sc') else F.H.sc, c, R)
        return F

    def hairstyle(self, style, c=HAIR_S, **kw):
        m = hairstyle(self.F, style, c, self.res, **kw)
        if m is not None:
            if style == 'long': self.hang(m)
            else: self.hair.append(m)
        return m

    def beard(self, style, c=HAIR_S, fixed=True):
        m = facial(self.F, style, c, self.res)
        if fixed: wear_beard(self.F, m)
        elif m is not None:
            w = jaw_share(self.F, m); m.bind({'jaw': w, 'head': 1 - w}); self.M.meta['jaw'] = self.F.H.mouth.open; self.hair.append(m)
        return m

    def hat(self, kind, c='#6a4a30', c2='#c8a040', **kw):
        m = hat(kind, c, c2, res=self.res, F=self.F, **kw); self.hair.append(m); return m

    def hood(self, c, **kw):
        m = hood(self.F, c, res=self.res, **kw); self.hang(m); return m

    def W(self, p): return np.asarray(p, float) * self.hs + self.at

    def hang(self, m, below=-0.1):
        """Long hair or a hood that follows the chest below the chin and stays outside the shoulders."""
        m = m.copy(); m.tf(None, self.at, self.hs); m.bind('head')
        y0 = self.at[1] + below * self.hs
        sc = self.G.torso_sc(); d = sc.d(m.v); lim = 0.035 * self.k; i = (d < lim) & (m.v[:, 1] < y0)
        if i.any(): m.v[i] += sc.n(m.v[i]) * (lim - d[i])[:, None]
        m.blend('chest2', sstep(y0, y0 - 0.12 * self.hs, m.v[:, 1]) * 0.85)
        self.G.parts.append(m); return m

    # ---- clothes
    def _done(self, m, c, worn=0.12, low=0.0):
        if m is None or not len(m.f): return m
        if worn or low: wear(m, worn, low=low * self.k, k=self.k, seed=len(self.G.parts))
        return mark(m, c)

    def shirt(self, c=C1, mat='linen', sleeve=1.9, hem_u=-0.05, v=0.06, off=0.009, worn=0.12, **kw):
        kw.setdefault('neck', self.B.neckr * 1.3)
        return self._done(shirt(self.G, col(c), mat, hem_y=self.y(hem_u), sleeve=sleeve, v=v * self.k, off=off, **kw), c, worn)

    def pants(self, c=C2, mat='cloth', bottom=None, top_u=0.25, off=0.007, worn=0.1, **kw):
        return self._done(pants(self.G, col(c), mat, top=self.y(top_u), bottom=bottom if bottom is not None else self.B.ankle, off=off, **kw), c, worn)

    def boots(self, c='#4a3020', top=0.6, mat='leather', **kw):
        """top as a fraction of knee height."""
        kw.setdefault('tris', 600)
        return self._done(boots(self.G, col(c), mat, top=self.B.knee * top, **kw), c, 0.15, 0.14 if mat == 'leather' else 0)

    def tunic(self, c=C1, mat='linen', hem_y=0.72, sleeve=1.9, flare=0.05, off=0.012, fold=0.014, top_u=0.4, v=0.06, nf=11, jag=0.0, **kw):
        """Shirt with a skirt hanging to hem_y (fraction of hip height)."""
        k, G, B = self.k, self.G, self.B
        self.top = self.shirt(c, mat, sleeve, hem_u=top_u - 0.12, v=v, off=off, **kw)
        y0, y1 = self.y(top_u), B.hip * hem_y
        sk = G.drape(y0, y1, rows=max(6, int(12 * self.res)), n=48, off=lambda t: off * k * (0.8 + 0.8 * np.minimum(1, t * 4)), flare=lambda t: flare * k * t ** 1.1, hang=1.6, col=col(c), mat=mat, fold=fold * k, nf=nf, th=0.007 * k, seed=len(G.parts), hemwave=0.006 * k)
        if jag:
            a = np.arctan2(sk.v[:, 0], sk.v[:, 2]); tri = np.abs(((a / TAU * nf) % 1) * 2 - 1)
            sk.v[:, 1] -= jag * k * tri * sstep(0.5, 1, sk['t'])
        leg_skirt(sk, B, B.hip + 0.06 * k, min(y1, B.hip - 0.2 * k), 0.75)
        self.sk = self._done(sk, c)
        return self.sk

    def vest(self, c=C3, mat='leather', hem_u=0.1, off=0.022, gap=0.03, v=0.12, th=0.008, arm=0.86):
        B, k = self.B, self.k; y0 = self.y(hem_u); z = B.J['neck'][2]
        hole = lambda V: np.minimum(B.sw * arm + 0.25 * np.maximum(0, B.shoulder - 0.06 * k - V[:, 1]) ** 1.0 * 2.2 - np.abs(V[:, 0]), B.sw + 0.02 * k - np.abs(V[:, 0]) + np.maximum(0, B.shoulder - 0.2 * k - V[:, 1]) * 4)
        f = lambda V: np.minimum.reduce([V[:, 1] - y0, hole(V),
                                         np.maximum(np.abs(V[:, 0]) - (gap * k + np.maximum(0, V[:, 1] - (B.shoulder - v * k)) * 0.7), z - V[:, 2]),
                                         np.maximum(np.hypot(V[:, 0], V[:, 2] - z) - B.neckr * 1.6, B.shoulder - 0.03 * k - V[:, 1])])
        return self._done(self.G.shell(f, off=off * k, col=col(c), mat=mat, th=th * k, lip=0.01 * k, hide=False, relax=3), c, 0.15)

    def belt(self, c='#3e2a1a', u=0.3, h=0.045, off=0.03, buckle='#a08850', **kw):
        return mark(belt(self.G, self.y(u), col(c), h, off, buckle, **kw), c)

    def cuff(self, c, u0=1.7, u1=1.98, mat='leather', off=0.016, flare=0.0, **kw):
        k = self.k; return mark(self.G.sleeve(self.x(u0), self.x(u1), rows=kw.pop('rows', 4), n=kw.pop('n', 16), off=(lambda t: (off + flare * (1 - t)) * k), col=col(c), mat=mat, th=0.005 * k, **kw), c)

    def puff(self, c, u0=0.05, u1=0.6, amt=0.02, mat='cloth', off=0.012, **kw):
        k = self.k; return mark(self.G.sleeve(self.x(max(u0, 0.05)), self.x(u1), rows=kw.pop('rows', 8), n=kw.pop('n', 20), off=off * k, puff=amt * k, fold=0.003 * k, nf=8, col=col(c), mat=mat, th=0.005 * k, **kw), c)

    def legwear(self, c, y0, y1, mat='cloth', off=0.012, flare=0.0, puff=0.0, **kw):
        """Tube on the legs between fractions of hip height."""
        k, h = self.k, self.B.hip
        return mark(self.G.sleeve(y0 * h, y1 * h, rows=kw.pop('rows', 8), n=kw.pop('n', 18), off=off * k, flare=flare * k, puff=puff * k, col=col(c), mat=mat, th=0.006 * k, limb='leg', **kw), c)

    def gloves(self, c, mat='leather'):
        self.hands = paint(self.B.hand(col(c), mat, self.res, glove=True).both(), c, mat)

    def collar(self, c, mat='cloth', h=0.05, flare=0.03, **kw):
        return mark(collar(self.G, col(c), mat, h, flare, **kw), c)

    def strap(self, pts, w, c, mat='leather', off=0.03, th=0.006, **kw):
        """pts in (torso u, angle)."""
        return mark(strap(self.G, [(self.y(u), a) for u, a in pts], w * self.k, col(c), mat, off * self.k, th * self.k, **kw), c)

    def baldric(self, c='#3e2a1a', off=0.035, w=0.045, side=1):
        s = side
        return [self.strap([(1.0, 1.2 * s), (0.75, 0.5 * s), (0.45, -0.4 * s), (0.2, -1.3 * s)], w, c, off=off),
                self.strap([(1.0, 1.9 * s), (0.75, 2.6 * s), (0.45, 3.5 * s), (0.2, 4.4 * s)], w, c, off=off)]

    def buttons(self, c='#c8a040', u0=0.85, u1=0.4, n=5, r=0.009, off=0.02, ang=0.0, mat='gold'):
        P, N = self.G.on_trunk(np.array([self.y(u) for u in np.linspace(u0, u1, n)]), np.full(n, ang), off * self.k)
        return mark(studs(self.G, P, r * self.k, col(c), mat, nrm=N), c)

    def laces(self, c='#3a2a1a', u0=0.95, u1=0.7, n=4, w=0.12, off=0.016):
        pts = [(u, w * (1 if i % 2 else -1)) for i, u in enumerate(np.linspace(u0, u1, n * 2))]
        P, _ = self.G.on_trunk(np.array([self.y(u) for u, _ in pts]), np.array([a for _, a in pts]), off * self.k)
        return self.add(sweep(P, 0.003 * self.k, 4), c, 'leather')

    def pouch(self, c='#5a3a22', ang=1.1, u=0.22, s=1.0):
        p, n = self.on(u, ang, 0.06); k = self.k * s
        return self.add(rbox(p, (0.045 * k, 0.055 * k, 0.025 * k), 0.018 * k, 2, R=look(n * [1, 0, 1])), c, 'leather', 'hips')

    def mantle(self, c=C4, mat='cloth', drop=0.22, off=0.03, fold=0.006, jag=0.0, nf=10, reach=0.3):
        """Short cape over the shoulders."""
        B, k = self.B, self.k; bot = B.shoulder - drop * k; xr = self.x(reach)
        def f(V):
            a = np.arctan2(V[:, 0], V[:, 2]); x = np.abs(V[:, 0])
            edge = bot + 0.06 * k * np.sin(a) ** 2 + jag * k * np.abs(((a / TAU * nf) % 1) * 2 - 1)
            neck = np.maximum(np.hypot(V[:, 0], V[:, 2] - B.J['neck'][2]) - B.neckr * 1.25, B.neck - V[:, 1])
            return np.minimum.reduce([V[:, 1] - edge, xr - x, neck])
        disp = lambda V, n: fold * k * np.sin(np.arctan2(V[:, 0], V[:, 2]) * nf) * sstep(B.shoulder, bot, V[:, 1]) + 0.02 * k * sstep(B.shoulder, bot, V[:, 1])
        m = self.G.shell(f, off=off * k, col=col(c), mat=mat, th=0.008 * k, lip=0.02 * k, hide=False, disp=disp, relax=4)
        return self._done(m, c)

    def skirt(self, c=C1, mat='cloth', top_u=0.4, hem_y=0.06, flare=0.16, fold=0.018, off=0.014, rig=True, nf=12, **kw):
        m = skirt(self.G, self.M, self.y(top_u), hem_y * self.k, col(c), mat, flare=flare, off=off, fold=fold, nf=nf, rig=rig, rows=kw.pop('rows', 16), n=kw.pop('n', 52), **kw)
        self.sk = self._done(m, c, 0.1, 0.25 if hem_y < 0.2 and mat in ('cloth', 'linen') else 0)
        return self.sk

    def dress(self, c=C1, mat='cloth', sleeve=1.9, neck=None, c2=None, mat2=None, top_u=0.42, **kw):
        self.top = self.shirt(c, mat, sleeve, hem_u=top_u - 0.1, v=0.0, neck=neck if neck is not None else self.B.neckr * 1.7, wr=0.002, worn=0.06)
        self.pants('#b8ac94', 'linen', bottom=self.B.ankle, off=-0.003, wr=0, top_u=0.1, worn=0)
        return self.skirt(c2 if c2 is not None else c, mat2 or mat, top_u=top_u, **kw)

    def overskirt(self, c, mat='linen', width=0.8, length=0.8, off=0.02, a=0.0, bib=False, flare=0.0):
        """Apron or overskirt panel lying on the last skirt."""
        k = self.k; P = self.sk.meta['grid']; rows = max(3, int(len(P) * length)); n = 14 if width < 2 else 28
        th = a + np.linspace(-width, width, n)
        ang = np.arctan2(P[0, :, 0], P[0, :, 2]) % TAU; o = np.argsort(ang)
        Q = np.zeros((rows, n, 3))
        for i in range(rows):
            r = np.hypot(P[i, :, 0], P[i, :, 2]); rr = np.interp(th % TAU, ang[o], r[o], period=TAU) + off * k + flare * k * (i / rows) ** 1.5
            Q[i] = np.stack([np.sin(th) * rr, P[i, 0, 1] + 0 * th, np.cos(th) * rr], 1)
        m = grid(Q[::-1]); m.outward((0, Q[rows // 2, 0, 1], 0)); m = hem(paint(m, c, mat), 0.006 * k, 0.02 * k)
        on_skirt(self.M, self.sk, m); wear(m, 0.1, k=k); self.G.parts.append(m)
        if bib:
            y0 = P[0, 0, 1]; y1 = self.y(0.82); B = self.B
            self._done(self.G.shell(lambda V: np.minimum.reduce([V[:, 1] - y0 + 0.01, y1 - V[:, 1], B.chest[0] * 0.62 - np.abs(V[:, 0]), V[:, 2]]), off=0.02 * k, col=col(c), mat=mat, th=0.005 * k, hide=False), c)
        return m

    def cape(self, c, mat='cloth', length=1.1, **kw):
        return mark(cape(self.G, self.M, col(c), mat, length=length, **kw), c)

    def trim(self, m, c, mat='gold', w=0.02, pick=None, off=0.016):
        return [mark(t, c) for t in edge_trim(self.G, m, w * self.k, col(c), mat, pick, off * self.k, 0.004 * self.k, n=int(90 * self.res) + 20)]

    def band(self, m, c, mat='gold', h=0.04, y=None):
        """Recolour the hem of a hanging garment."""
        y0 = (m.v[:, 1].min() if y is None else y) + h * self.k
        out = recolor_s(self.G, m, lambda V: y0 - V[:, 1], c, mat, 0.006 * self.k)
        if getattr(self, 'sk', None) is m: self.sk = out
        return out

    def cover_all(self): self.G.cover[:] = True

    # ---- finish
    def done(self, eye=None, pal=None, **kw):
        kw = {**self.kw, **kw}
        kw.setdefault('girth', self.girth); kw.setdefault('style', self.style)
        kw['classes'] = {'skin': {'rough': 0.58, 'bump': 0.15}, 'hair': {'rough': 0.55, 'bump': 0.6, 'alb': 0.3}, **kw.get('classes', {})}
        eye = eye or dict(iris='#5a3a20', iris2='#8a6038', pupil=0.4)
        if self.hands is None: self.hands = self.B.hand(self.skin, 'skin', self.res).both()
        finish(self.M, self.B, self.G, self.F, self.at, self.hs, self.skin, eye=eye, hair=self.hair, hands=self.hands, extra=self.extra, res=self.res,
               opts=self.opts, hopts=self.hopts, slot=SKIN_S if self.tint else 0, **kw)
        pal = {HAIR_S: '#5a3a22', C1: '#8a6a48', C2: '#5a4a3a', C3: '#4a3020', C4: '#6a2a20', C5: '#c8b898', **self.pal, **(pal or {})}
        self.M.meta['pal'] = {str(s): c for s, c in pal.items()}
        if self.show: self.M.meta['show'] = self.show
        return self.M


# ------------------------------------------------------------------ custom (non-human) faces
def make_face(s, eye, mouth, size, skin, res=RES, lite=False, lm=None, paintkw=None, teethkw=None, brow=None, browkw=None, lash=0.0, gain=None, extra=(), paintfn=None, **kw):
    H = Head(s, eye, mouth, size=size, res=res, lm=lm, extra=extra, **kw)
    pk = dict(lipw=0.5, blushw=0.2, liner='#2a1a14', linerw=0.5, socket=0.12); pk.update(paintkw or {})
    m = paint_face(H, skin, **pk)
    if paintfn: paintfn(H, m)
    F = Face(H, gain=gain, lite=lite); F.build()
    if teethkw is not None:
        tk = dict(n=5, detail=0, gums=False); tk.update(teethkw); teeth(F, **tk); tongue(F)
    if brow: brows(F, col=brow, **(browkw or {}))
    if lash: lashes(F, length=eye.r * lash, n=12)
    F.sc = s
    return F


def seam_on(s, pts, n=8):
    """Mouth seam projected onto a sculpt through control points."""
    P = s.proj(resample(spline(A(pts), per=6), n), it=12); P[0, 0] = 0; return P


def front_seam(s, w, y, smile=0.0, n=6):
    return [s.front(x, y + smile * (x / w) ** 2) for x in np.linspace(0, w, n)]


def eye_at(s, x, y, r, sink=0.9, **kw):
    z = s.front(x, y)[2]; return Eye((x, y, z - r * sink), r, **kw)


def ears(fig, ear, C, **kw):
    ear = ear.copy(); ear.tf(None, fig.at, fig.hs)
    fig.extra.append(add_ears(fig.M, ear, fig.W(C), **kw))


# ------------------------------------------------------------------ driver
def tinted(M, show=None):
    """Preview meshes with default palette and options applied."""
    pal = {int(k): hexc(v) for k, v in M.meta.get('pal', {}).items()}
    show = set(M.meta.get('show', []) if show is None else show)
    keep = M.parts; M.parts = [p for p in keep if not p.get('opt') or p.get('tag') in show]
    ms = posed(M, RELAX if 'armL' in M.J else None)
    for m, p in zip(ms, M.parts):
        sl = p['mesh'].get('slot', 0.0)
        if 'col' in m.a and sl.any():
            c = m.a['col'].copy()
            for s, v in pal.items():
                if s == SKIN_S: continue
                i = sl == s; c[i] = np.clip(c[i] / hexc(BASE) * v, 0, 1)
            m.a['col'] = c
    M.parts = keep
    return ms


def shots(M, size=360, views=((20, 5), (100, 5), (200, 8))):
    ms = tinted(M); V = np.concatenate([m.v for m in ms]); lo, hi = V.min(0), V.max(0); c = (lo + hi) / 2
    d = max(hi[1] - lo[1], (hi[0] - lo[0]) * 0.9, (hi[2] - lo[2]) * 0.9) * 2.2
    cam = lambda at, d, y, p: A(at) + d * A([math.sin(math.radians(y)) * math.cos(math.radians(p)), math.sin(math.radians(p)), math.cos(math.radians(y)) * math.cos(math.radians(p))])
    ims = [view(ms, cam(c, d, y, p), c, 30, (size, size)) for y, p in views]
    if 'faceAt' in M.meta:
        at = A(M.meta['faceAt']); ims.append(view(ms, cam(at, M.meta['faceR'] * 5.2, 25, 5), at, 30, (size, size)))
    return ims


BUILDERS = {}


def builder(f): BUILDERS[f.__name__] = f; return f


def main(module='folk'):
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    todo = [a for a in args if not a.startswith('-')] or list(BUILDERS)
    ims = []; bad = []
    for n in todo:
        t = time.time()
        try:
            M = BUILDERS[n]()
            if '-p' in args: ims += shots(M)
            if '-p' not in args or '-s' in args:
                M.bits = 13; M.save(f'assets/{module}/{n}.glb')
            print(n, sum(len(p['mesh'].f) for p in M.parts), 'tris', f'{time.time() - t:.1f}s', flush=True)
        except Exception:
            traceback.print_exc(); bad.append(n); sys.stderr.flush()
    if ims:
        out = next((a[6:] for a in args if a.startswith('--out=')), f'/tmp/cast/out/{todo[0]}.png'); contact(out, ims, 4)
    if bad: print('FAILED', bad); sys.exit(1)
