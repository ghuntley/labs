"""The human cast of The Hitchhiker's Guide to the Galaxy. blender -b --python people.py -- [names] [preview]"""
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


def blazer(a, b):
    def f(img):
        L = lum(img[..., :3]); dark = ndimage.median_filter(L, 5) < 0.4
        return tint(tint(img, hexc(a), 0.9, dark), hexc(b), 0.6, ~dark)
    return f


def stockings(s, col='#3a3a44', up=0.12):
    J = s.J; s.shell('stockings', lambda c, T: (c[:, 1] < J['shinL'][1] + up * s.u) & (c[:, 1] > J['footL'][1] - 0.03), col, off=0.003, kind='knit', loose=2)




def extra(name, sex, ages, h, skin, race=(1, 0, 0), weight=0.0, muscle=0.0, expr=True, **kw):
    return Person(name, {**macro(sex, ages, race, weight, muscle), **kw}, h, skin, hero=False, expr=expr)


def stubble(col='#4e3e32', a=0.5, tache=False):
    def f(s, img, pm, cov):
        k = s.hs; my = s.v[B.b.groups['helper-upper-teeth']][:, 1].min(); x, y, z = np.abs(pm[..., 0]), pm[..., 1] - my, pm[..., 2] - s.headc[2]
        if tache:
            m = sstep(0.004 * k, 0.009 * k, y + x * 0.25) * sstep(0.024 * k, 0.018 * k, y + x * 0.1) * sstep(0.04 * k, 0.03 * k, x) * sstep(0.04 * k, 0.06 * k, z)
        else:
            lim = 0.024 * k - 0.004 * k * sstep(0.02 * k, 0.04 * k, x) + sstep(0.035 * k, 0.068 * k, x) * 0.05 * k
            m = sstep(lim + 0.008, lim - 0.008, y) * sstep(-0.005, 0.02, z) * sstep(-0.1, -0.07, y) * (1 - sstep(0.028, 0.02, x) * sstep(0.011, 0.006, np.abs(y)))
        m = ndimage.gaussian_filter(m * cov, 2.5) * a
        nz = ndimage.gaussian_filter(np.random.default_rng(1).random(cov.shape), (0.8, 2.5)); nz = (nz - nz.mean()) / nz.std()
        c = hexc(col) * (1 + nz[..., None] * 0.25)
        img[..., :3] = img[..., :3] * (1 - m[..., None]) + c * m[..., None]; return img
    return f


def tousle(s, amt=0.006, lift=0.004, f=18, seed=7):
    return lambda v: v + (lift + amt * geo.noise3(v * f, seed))[:, None] * s.hs * norm(v - s.headc)


def torso_pts(s, extra_parts=True):
    """Vertices of whatever covers the torso."""
    pts = []
    for p in s.parts:
        if p.kind in ('skin', 'hair', 'eye', 'card'): continue
        w = p.W[:, [BI[b] for b in TORSO + side('thigh')]].sum(1)
        pts.append(p.v[w > 0.6])
    return np.concatenate(pts)


def on(s, x, y, off=0.01, back=False, P=None):
    """A point on the front (or back) of the clothed torso."""
    P = torso_pts(s) if P is None else P
    d = np.hypot(P[:, 0] - x, P[:, 1] - y)
    cz = s.J['chest'][2]
    m = (P[:, 2] < cz) if back else (P[:, 2] > cz)
    i = np.argsort(np.where(m, d, 9))[:8]
    z = P[i, 2].min() - off if back else P[i, 2].max() + off
    return np.array([x, y, z])


def band(s, name, y, col, thick=0.02, off=0.008, kind='cloth', tilt=0.0, flat=1.6, P=None, seg=32):
    """A belt or sash around the torso."""
    P = torso_pts(s) if P is None else P
    cz = s.J['hips'][2]; a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ang = np.arctan2(P[:, 0], P[:, 2] - cz); rad = np.hypot(P[:, 0], P[:, 2] - cz)
    R = np.zeros(seg); Y = y + tilt * np.sin(a)
    for i in range(seg):
        da = np.abs((ang - a[i] + np.pi) % (2 * np.pi) - np.pi); m = (da < 0.3) & (np.abs(P[:, 1] - Y[i]) < 0.04)
        R[i] = rad[m].max() if m.any() else np.nan
    ok = ~np.isnan(R); R = np.interp(a, a[ok], R[ok], period=2 * np.pi)
    R = ndimage.gaussian_filter1d(R, 1, mode='wrap') + off
    ring = np.stack([np.sin(a) * R, Y, cz + np.cos(a) * R], 1)
    return s.add(name, geo.tube(ring, thick * 0.7, 8, closed=True, flat=flat), col, kind=kind, allow=TORSO)


def ribbon(s, name, pts, col, w=0.03, kind='cloth', off=0.012, n=14, P=None, back=False, thick=0.3):
    """A strip of cloth laid over the front of the torso through (x, y) points."""
    P = torso_pts(s) if P is None else P
    path = geo.spline([[x, y, 0] for x, y in pts], n)
    path = np.array([on(s, x, y, off, back, P) for x, y, _ in path])
    path[:, 2] = ndimage.gaussian_filter1d(path[:, 2], 1.2, mode='nearest')
    return s.add(name, geo.tube(path, w, 8, caps=True, up=(0, 0, 1), flat=thick), col, kind=kind, allow=TORSO)


def robe(s, a, b, length=1.0, flare=0.12, kind='cloth', off=0.03, sleeve=1.0, neck=0.0, folds=11, stiff=0.8):
    tex = mottle(a, b, 10)
    s.shell('robe', upper(s, 0.1, sleeve, neck), tex, off=off, loose=14, drape=0.7, kind=kind)
    return s.skirt('skirt', tex, length=length, flare=flare, off=off + 0.015, folds=folds, amp=0.022, stiff=stiff, kind=kind)


def collar(s, col, h=0.07, r=0.09, flare=0.05, kind='cloth', gap=0.7):
    c = s.J['neck'] + [0, -0.03, 0.0]; a = np.linspace(gap, 2 * np.pi - gap, 20); f = np.linspace(0, 1, 4)
    A, F = np.meshgrid(a, f, indexing='ij'); R = r + flare * F
    P = np.stack([np.sin(A) * R, F * h * (0.5 + 0.5 * (1 - np.cos(A)) / 2 + 0.25), np.cos(A) * R], -1) + c
    v, t, uv = geo.grid(P); t = geo.outward(v, t, c + [0, h / 2, 0])
    Q = np.stack([np.sin(A) * (R - 0.006), P[..., 1] - c[1], np.cos(A) * (R - 0.006)], -1) + c
    return s.add('collar', geo.merge([(v, t, uv), (Q.reshape(-1, 3), t[:, ::-1], uv)]), col, bone='upperChest', kind=kind)


def clone(p, sel, fn, W, E=None):
    """Copy the triangles of a part whose vertices all pass `sel`."""
    t = p.t[sel[p.t].all(1)]
    if not len(t): return None
    used, inv = np.unique(t, return_inverse=True)
    v, n = fn(p.v[used], p.n[used])
    q = Part(p.name + '2', v, inv.reshape(-1, 3), p.uv[used], W(len(used), p.W[used]), p.tex, p.kind, p.px, n=n,
             E=E(p, used) if E else None, col=None if p.col is None else p.col[used], occl=p.occl)
    q.woven = getattr(p, 'woven', False); q.src = p
    return q


def shoes(s, n='shoes03', col=None):
    s.wear(n, col=col, px=128 if s.hero else 64, budget=600 if s.hero else 300)


# ------------------------------------------------------------------ leads
@who
def arthur():
    sh = {**macro('male', {'young': 0.9, 'old': 0.1}, weight=-0.15), 'nose/nose-scale-vert-incr': 0.5, 'nose/nose-scale-depth-incr': 0.3, 'chin/chin-prominent-decr': 0.4,
          'head/head-scale-vert-incr': 0.3, 'ears/*-ear-wing-incr': 0.5, 'eyebrows/eyebrows-angle-up': 0.4, 'eyes/*-eye-scale-incr': 0.2}
    s = Person('arthur', sh, 1.80, 'young_caucasian_male')
    J = s.J
    pj = stripes('#c9d3e0', '#8fa3bf', 14, 0)
    s.shell('pjlegs', lower(s, 0.95), pj, off=0.014, loose=10)
    s.shell('pjtop', lambda c, T: (c[:, 1] > J['chest'][1] - 0.1) & (c[:, 1] < J['neck'][1] + 0.01) & (np.abs(c[:, 0]) < 0.14), pj, off=0.008, loose=6)
    s.wear('shoes04', col='#7a5a48', px=128, budget=500, contrast=0.5)
    gown = mottle('#3f6b5a', '#2f5446', 9)
    x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * 0.93
    def reg(c, T):
        vee = (c[:, 2] > J['chest'][2]) & (np.abs(c[:, 0]) < (c[:, 1] - (J['chest'][1] + 0.02)) * 0.42)
        return (c[:, 1] > J['hips'][1] - 0.1) & (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] + 0.005) & ~vee
    s.shell('gown', reg, gown, off=0.026, loose=14, drape=0.75, kind='knit')
    P = torso_pts(s)
    s.skirt('tails', gown, length=0.72, flare=0.07, off=0.04, kind='knit', folds=9, amp=0.018, stiff=0.4)
    trim = '#a8906a'
    for sg in (1, -1):
        ribbon(s, 'lapel', [(sg * 0.08, J['neck'][1] - 0.04), (sg * 0.06, J['upperChest'][1] + 0.02), (sg * 0.02, J['chest'][1] + 0.06), (-sg * 0.03, J['spine'][1] + 0.05)], trim, 0.022, 'knit', 0.012, P=P)
    band(s, 'belt', J['spine'][1] + 0.04, trim, 0.018, 0.03, 'knit', P=P)
    k = on(s, 0.03, J['spine'][1] + 0.04, 0.05, P=P)
    s.add('knot', geo.merge([geo.ellipsoid(k, [0.03, 0.025, 0.02], 10, 6), geo.tube([k, k + [0.03, -0.12, 0.03], k + [0.04, -0.26, 0.04]], 0.016, 6, caps=True, up=(0, 0, 1), flat=0.4),
                             geo.tube([k, k + [-0.03, -0.1, 0.03], k + [-0.05, -0.2, 0.04]], 0.016, 6, caps=True, up=(0, 0, 1), flat=0.4)]), trim, bone='hips', kind='knit')
    # cuffs
    for sg, sd in ((1, 'L'), (-1, 'R')):
        c = np.array([sg * (x1 - 0.03), J['handL'][1], J['handL'][2]])
        s.add('cuff', geo.tube([c - [0.03, 0, 0], c + [0.03, 0, 0]], 0.058, 14), trim, bone='foreArm' + sd, kind='knit')
    s.paint.append(stubble('#4a3a30', 0.28))
    s.wear('cortu_short_messy_hair', col='#4a3526', hair=True, contrast=1.3, warp=tousle(s, 0.008, 0.004), alpha=1.5)
    s.finish_skin('eyebrow009', '#3a2a20', 'brownlight', '#3a2a20'); return s


@who
def ford():
    sh = {**macro('male', {'young': 0.85, 'old': 0.15}, weight=-0.1, muscle=0.3), 'mouth/mouth-scale-horiz-incr': 1.0, 'mouth/mouth-angles-up': 0.6, 'eyes/*-eye-scale-incr': 0.5,
          'cheek/*-cheek-bones-incr': 0.7, 'chin/chin-prominent-incr': 0.4, 'nose/nose-point-up': 0.3, 'head/head-diamond': 0.4}
    s = Person('ford', sh, 1.78, 'young_caucasian_male2')
    J = s.J
    s.wear('male_casualsuit05', top='#6a4428', bottom='#3c4a66', contrast=1.0, budget=3600)
    shoes(s, 'toigo_ankle_boots_male')
    P = torso_pts(s)
    # leather satchel on the left hip, strap over the right shoulder
    hip = np.array([J['thighL'][0] + 0.15, J['hips'][1] + 0.02, J['hips'][2] + 0.02])
    s.add('satchel', geo.rbox(hip, [0.045, 0.12, 0.15], 0.025, 2), '#6a4024', bone='hips', kind='gloss')
    s.add('flap', geo.rbox(hip + [0.012, 0.05, 0], [0.042, 0.075, 0.155], 0.02, 2), '#55321c', bone='hips', kind='gloss')
    s.add('buckle', geo.rbox(hip + [0.055, -0.01, 0], [0.006, 0.02, 0.018], 0.004, 1), '#c8a050', bone='hips', kind='metal')
    s.add('towel', geo.rbox(hip + [-0.01, 0.125, 0.06], [0.03, 0.025, 0.06], 0.015, 2), swatch('stripe', hexc('#e8c040'), hexc('#c84a30'), 128), bone='hips', kind='knit')
    pts = [(-0.11, J['upperArmL'][1] + 0.05), (-0.04, J['upperChest'][1]), (0.06, J['chest'][1] - 0.04), (0.15, J['spine'][1])]
    ribbon(s, 'strap', pts, '#4a2c18', 0.02, 'gloss', 0.012, P=P)
    ribbon(s, 'strapb', pts, '#4a2c18', 0.02, 'gloss', 0.012, P=P, back=True)
    def swept(v):
        rel = v - s.headc; up = sstep(0.0, 0.08, rel[:, 1])
        return v + np.stack([rel[:, 0] * 0, 0.012 * up, -0.02 * up], 1) + (0.006 * geo.noise3(v * 30, 2))[:, None] * norm(rel)
    s.paint += [freckles(0.3, 3), grade((1.02, 0.98, 0.95))]
    s.wear('culturalibre_hair_05', col='#c0602a', hair=True, contrast=1.4, warp=swept, alpha=1.6)
    s.finish_skin('eyebrow001', '#8a4020', 'blue', '#a04a20'); return s


@who
def zaphod():
    sh = {**macro('male', {'young': 0.9, 'old': 0.1}, weight=0.0, muscle=0.6), 'torso/measure-shoulder-dist-incr': 1.0, 'torso/torso-vshape-incr': 0.8,
          'chin/chin-width-incr': 0.6, 'chin/chin-prominent-incr': 0.6, 'chin/chin-cleft-incr': 1.0, 'head/head-square': 0.6, 'mouth/mouth-angles-up': 0.8, 'cheek/*-cheek-bones-incr': 0.5}
    s = Person('zaphod', sh, 1.86, 'young_caucasian_male')
    J = s.J
    # worst dressed sentient being in the known universe
    s.wear('toigo_male_suit_3', recolor=blazer('#7a2cc0', '#30c8c0'), budget=3600, kind='satin')
    s.wear('culturalibre_hero_boots_1', col='#e0b030', px=128, budget=600, contrast=0.3)
    P = torso_pts(s)
    pts = [(0.13, J['upperArmL'][1] + 0.06), (0.04, J['upperChest'][1]), (-0.06, J['chest'][1] - 0.05), (-0.16, J['spine'][1] - 0.02)]
    ribbon(s, 'sash', pts, '#ff6a10', 0.045, 'satin', 0.016, P=P, thick=0.22)
    ribbon(s, 'sashb', pts, '#ff6a10', 0.045, 'satin', 0.016, P=P, back=True, thick=0.22)
    s.add('medal', geo.ellipsoid(on(s, -0.02, J['chest'][1] + 0.02, 0.035, P=P), [0.035, 0.035, 0.012], 14, 6), '#ffd040', bone='chest', kind='metal')
    collar(s, '#ff3c9a', 0.06, 0.11, 0.06, 'satin', 0.9)
    for sg, sd in ((1, 'L'), (-1, 'R')):
        s.add('pad', geo.ellipsoid(J['upperArm' + sd] + [0.0, 0.05, 0], [0.09, 0.03, 0.08], 12, 6), '#ffc830', bone='shoulder' + sd, kind='metal')
    s.paint.append(grade((1.0, 0.9, 0.8), 1.1))
    s.wear('faydaen_hair_1', col='#e0b050', hair=True, contrast=1.3, warp=tousle(s, 0.006, 0.012, 14), alpha=1.6)
    s.finish_skin('eyebrow009', '#8a6030', 'blue', '#c09040')
    # second head: the main head shifts to the left, a copy sits on the right
    from rig import rot
    nk = J['neck'].copy(); hw = [BI['head'], BI['neck']]
    d = 0.105
    R1, R2 = rot([0, 0, 1], -12), rot([0, 0, 1], 12)
    def mover(R, dx):
        def f(v, n, w=None): return (v - nk) @ R.T + nk + [dx, 0, 0], n @ R.T
        return f
    f1, f2 = mover(R1, d), mover(R2, -d)
    n2 = s.bone('neck2', 'upperChest', nk + [-d, 0, 0]); h2 = s.bone('head2', 'neck2', f2(J['head'][None], J['head'][None])[0][0])
    def W2(n, W):
        o = np.zeros((n, h2 + 1)); o[:, h2] = W[:, BI['head']]; o[:, n2] = 1 - W[:, BI['head']]; return o
    grin = lambda p, u: {k: (e[u] if k == 'blink' else e[u] * 0) for k, e in p.E.items()} if p.E else None
    new = []
    for p in s.parts:
        w = p.W[:, hw].sum(1)
        if w.max() < 0.3: continue
        sel = w > 0.25
        q = clone(p, sel, f2, W2, grin)
        if q is not None:
            if p.E: q.v = q.v + p.E['smile'][np.unique(p.t[sel[p.t].all(1)])] * 1.1 @ R2.T  # the other head is always grinning
            new.append(q)
        k = np.clip(w * 1.6, 0, 1)[:, None]
        v1, n1 = f1(p.v, p.n); p.v = p.v * (1 - k) + v1 * k; p.n = norm(p.n * (1 - k) + n1 * k)
    s.parts += new
    J['neck'] = nk + [d, 0, 0]; J['head'] = f1(J['head'][None], J['head'][None])[0][0]
    s.facezoom = 1.9
    # third arm, below the right one
    off = np.array([0.05, -0.24, 0.03]); sc = 0.88
    base = J['upperArmR'].copy()
    f3 = lambda v, n: ((v - base) * sc + base + off, n)
    arm = ['upperArmR', 'foreArmR', 'handR'] + [b for b in HANDS if b.endswith('R') and b != 'handR']
    idx = [BI[b] for b in arm]
    a1 = s.bone('arm3', 'chest', f3(base[None], base[None])[0][0]); a2 = s.bone('fore3', 'arm3', f3(J['foreArmR'][None], base[None])[0][0]); a3 = s.bone('hand3', 'fore3', f3(J['handR'][None], base[None])[0][0])
    def W3(n, W):
        o = np.zeros((n, a3 + 1)); o[:, a1] = W[:, idx[0]]; o[:, a2] = W[:, idx[1]]; o[:, a3] = W[:, idx[2:]].sum(1); return o
    for p in list(s.parts):
        if p.name.endswith('2') or p.name in ('pad', 'sash', 'sashb'): continue
        sel = (p.W[:, idx].sum(1) > 0.5) & (p.v[:, 0] < base[0] - 0.03)
        q = clone(p, sel, f3, W3)
        if q is not None: s.parts.append(q)
    g = geo.ellipsoid(base + off + [-0.04, 0, 0], 0.06, 10, 6); W = np.zeros((len(g[0]), a3 + 1)); W[:, a1] = 1
    s.add('joint3', g, '#6a28a8', W=W, kind='satin')
    return s


@who
def trillian():
    sh = {**macro('female', {'young': 1.0}, race=(0.7, 0.1, 0.2), weight=-0.2), 'nose/nose-scale-vert-incr': 0.3, 'nose/nose-curve-convex': 0.4, 'mouth/mouth-scale-horiz-incr': 0.5,
          'mouth/mouth-upperlip-volume-incr': 0.3, 'eyes/*-eye-scale-incr': 0.4, 'cheek/*-cheek-bones-incr': 0.5, 'head/head-oval': 0.5}
    s = Person('trillian', sh, 1.70, 'young_caucasian_female')
    J = s.J
    s.paint.append(grade((0.86, 0.72, 0.6), 1.05))
    ytop = J['footL'][1] + (J['shinL'][1] - J['footL'][1]) * 0.8
    w0 = whole(s, 0.97)
    s.shell('suit', lambda c, T: w0(c, T) & (c[:, 1] > ytop - 0.04), mottle('#2a4a78', '#223c66', 8), off=0.008, loose=8, kind='satin')
    P = torso_pts(s)
    s.boots('#d8d4cc', 0.8)
    band(s, 'belt', J['spine'][1] + 0.02, '#e8e4dc', 0.022, 0.01, 'gloss', P=P)
    s.add('buckle', geo.ellipsoid(on(s, 0, J['spine'][1] + 0.02, 0.025, P=P), [0.03, 0.03, 0.01], 12, 6), '#e0b040', bone='spine', kind='metal')
    ribbon(s, 'zip', [(0, J['neck'][1] - 0.03), (0, J['chest'][1]), (0, J['spine'][1] + 0.05)], '#e0b040', 0.008, 'metal', 0.006, P=P)
    collar(s, '#e8e4dc', 0.035, 0.062, 0.015, 'satin', 0.5)
    for sg, sd in ((1, 'L'), (-1, 'R')):
        c = J['hand' + sd] - [sg * 0.04, 0, 0]
        s.add('cuff', geo.tube([c - [0.025, 0, 0], c + [0.025, 0, 0]], 0.04, 12), '#e8e4dc', bone='foreArm' + sd, kind='gloss')
    s.wear('long01', col='#1e1612', hair=True, contrast=1.5, warp=tousle(s, 0.01, 0.006, 12), alpha=1.5, budget=3600)
    s.finish_skin('eyebrow010', '#1e1612', 'brown', '#1e1612'); return s


@who
def slarti():
    sh = {**macro('male', {'old': 1.0}, weight=-0.6), 'nose/nose-scale-vert-incr': 0.8, 'nose/nose-hump-incr': 0.6, 'head/head-scale-vert-incr': 0.4, 'cheek/*-cheek-volume-decr': 0.6, 'mouth/mouth-angles-up': 0.3}
    s = Person('slarti', sh, 1.86, 'old_caucasian_male')
    J = s.J
    robe(s, '#7c7e84', '#64666c', 1.0, 0.13)
    P = torso_pts(s)
    band(s, 'cord', J['spine'][1] + 0.03, '#b8a070', 0.012, 0.02, 'cloth', P=P)
    s.scarf(swatch('knit', hexc('#6a6c72'), size=128), y=-0.03, r=0.11, thick=0.035, tails=False, name='cowl')
    s.add('pendant', geo.ellipsoid(on(s, 0, J['chest'][1] + 0.06, 0.02, P=P), [0.025, 0.03, 0.01], 10, 6), '#d8b050', bone='chest', kind='metal')
    def thin(v):
        v = v.copy(); low = np.minimum(v[:, 1] - s.eyeL[1], 0); v[:, 1] -= low * 0.55
        return v + (0.004 * geo.noise3(v * 20, 3))[:, None] * norm(v - s.headc)
    s.wear('long01', col='#a8a8a8', hair=True, warp=thin, contrast=1.6, alpha=1.3)
    s.paint.append(stubble('#b8b8b8', 0.9))
    s.beard('#b4b4b4', '#8c8c8c', 0.09)
    s.finish_skin('eyebrow006', '#b0b0b0', 'grey', '#a0a0a0'); return s


# ------------------------------------------------------------------ Earth
@who
def prosser():
    sh = {**macro('male', {'young': 0.6, 'old': 0.4}, weight=1.0), 'stomach/stomach-pregnant-incr': 0.8, 'head/head-round': 0.8, 'head/head-fat-incr': 0.8, 'neck/neck-double-incr': 0.8, 'eyes/*-eye-scale-decr': 0.4}
    s = Person('prosser', sh, 1.70, 'middleage_caucasian_male')
    s.wear('male_elegantsuit01', col='#6e6450', keep=0.35, contrast=0.9)
    shoes(s, 'shoes01')
    s.paint += [stubble('#2a2018', 0.95, tache=True), blot(lambda s: s.eyeL + [0.01, -0.035, 0.02], 0.02, '#c06050', 0.3), blot(lambda s: s.eyeR + [-0.01, -0.035, 0.02], 0.02, '#c06050', 0.3)]
    s.wear('short04', col='#2a221c', hair=True, cut=lambda c: c[:, 1] < s.eyeL[1] + 0.07)
    fur = swatch('hair', hexc('#5a4030'), hexc('#2e2018'), 128)
    s.hat([(1.05, -0.1), (1.3, -0.05), (1.38, 0.3), (1.3, 0.7), (1.0, 1.0), (0.5, 1.2), (0, 1.22)], None, lift=0.0, tex=fur, kind='knit', mod=lambda A, R, Y: (R * (1 + 0.03 * np.sin(A * 17 + Y * 90)), Y))
    s.finish_skin('eyebrow009', '#2a2018', 'brown', '#2a2018'); return s


@who
def barman():
    s = extra('barman', 'male', {'old': 1.0}, 1.74, 'old_caucasian_male', weight=0.3)
    s.wear('toigo_male_suit_tie_and_jacket', col='#5a2a2a', keep=0.4); shoes(s)
    s.wear('short04', col='#b8b8b8', hair=True, cut=lambda c: c[:, 1] < s.eyeL[1] + 0.06)
    s.paint.append(stubble('#c0c0c0', 0.9, tache=True))
    s.glasses('#8a7040', r=0.02, kind='metal')
    s.finish_skin('eyebrow006', '#a0a0a0', 'blue', '#a0a0a0'); return s


@who
def regular():
    s = extra('regular', 'male', {'young': 0.5, 'old': 0.5}, 1.76, 'middleage_caucasian_male', weight=0.7)
    s.wear('toigo_fisherman_sweater', col='#8a6a40'); s.wear('cortu_cargo_pants', col='#4a4a40'); shoes(s, 'shoes01')
    s.paint.append(blot(lambda s: (s.eyeL + s.eyeR) / 2 + [0, -0.04, 0.04], 0.02, '#c04030', 0.5))
    s.wear('jujube_newsboy_cap', col='#5a5040', px=64, budget=400)
    s.wear('short02', col='#6a5a48', hair=True, cut=lambda c: c[:, 1] < s.eyeL[1] + 0.05)
    s.finish_skin('eyebrow009', '#5a4a38', 'brown', '#5a4a38'); return s


@who
def worker():
    s = extra('worker', 'male', {'young': 0.8, 'old': 0.2}, 1.82, 'middleage_caucasian_male', weight=0.4, muscle=0.8)
    s.wear('male_worksuit01', col='#3a5a8a', keep=0.5); shoes(s, 'shoes03')
    s.paint.append(stubble('#3a2a20', 0.5))
    s.hat([(1.1, 0.0), (1.45, -0.02), (1.45, 0.05), (1.2, 0.12), (1.18, 0.6), (0.95, 1.05), (0.5, 1.3), (0, 1.33)], '#f0c010', lift=0.005, kind='gloss')
    s.finish_skin('eyebrow009', '#3a2a20', 'brown', None); return s


@who
def woman():
    s = extra('woman', 'female', {'young': 1.0}, 1.66, 'young_caucasian_female2')
    s.wear('toigo_fisherman_sweater', col='#c8783a'); s.wear('toigo_wool_pants', col='#4a5a70'); shoes(s, 'toigo_ankle_boots_female')
    s.wear('culturalibre_hair_01', col='#6a3a20', hair=True, alpha=1.5)
    s.finish_skin('eyebrow010', '#4a2a18', 'green', '#4a2a18'); return s


# ------------------------------------------------------------------ the Galaxy
@who
def official():
    s = extra('official', 'male', {'young': 0.5, 'old': 0.5}, 1.78, 'middleage_asian_male', race=(0.3, 0.7, 0), weight=-0.3)
    s.wear('toigo_suit_with_dinner_jacket', keep=1.0); shoes(s)
    s.wear('short02', col='#202020', hair=True)
    s.finish_skin('eyebrow009', '#202020', 'brown', '#202020'); return s


@who
def scientist():
    s = extra('scientist', 'male', {'young': 1.0}, 1.76, 'young_african_male', race=(0.2, 0, 0.8), weight=-0.3)
    J = s.J
    s.shell('legs', lower(s, 1.0, -0.1), '#3a4a6a', off=0.01)
    s.shell('coat', upper(s, 0.05, 1.0, 0.0), '#ecece8', off=0.02, loose=12, drape=0.7)
    s.skirt('tails', '#ecece8', length=0.55, flare=0.05, off=0.035, seg=28, rows=8, folds=6)
    shoes(s, 'shoes05')
    s.glasses('#222222', r=0.024, shape=3.5)
    s.wear('afro01', col='#1a1410', hair=True, budget=1200)
    s.finish_skin('eyebrow009', '#1a1410', 'brown', '#1a1410'); return s


def robed(name, h, a, b, trim, hair, hcol, skin='young_caucasian_male', race=(1, 0, 0), age=0.2, weight=0.0, beard=None, hat=None, sex='male', **kw):
    s = extra(name, sex, {'young': 1 - age, 'old': age}, h, skin, race, weight, **kw)
    J = s.J
    robe(s, a, b, 0.98, 0.12, 'satin')
    P = torso_pts(s)
    band(s, 'belt', J['spine'][1] + 0.03, trim, 0.025, 0.02, 'metal', P=P, seg=24)
    ribbon(s, 'trim', [(0, J['neck'][1] - 0.04), (0, J['chest'][1]), (0, J['spine'][1] + 0.06)], trim, 0.03, 'satin', 0.01, P=P, n=8)
    collar(s, trim, 0.09, 0.1, 0.08, 'satin', 0.8)
    if hair: s.wear(hair, col=hcol, hair=True, alpha=1.5, budget=1500)
    if beard: s.beard(hcol, hcol, beard)
    if hat: s.hat(hat, a, kind='satin')
    s.finish_skin('eyebrow009', hcol, 'brown', hcol if hair else None); return s


@who
def prog1(): return robed('prog1', 1.80, '#2a3a6a', '#1e2a50', '#d8b048', 'short02', '#3a2a20', 'middleage_caucasian_male', age=0.4, beard=0.03)
@who
def prog2(): return robed('prog2', 1.74, '#2a5a6a', '#1e4450', '#d8b048', 'short03', '#a07a48', age=0.0, weight=-0.3)
@who
def phil1(): return robed('phil1', 1.78, '#6a2a20', '#4a1a14', '#c8c0b0', 'bob02', '#6a6058', 'middleage_caucasian_male', age=0.6, weight=0.6, beard=0.08)
@who
def phil2(): return robed('phil2', 1.84, '#7a5a20', '#5a4014', '#c8c0b0', 'cortu_short_messy_hair', '#2a2018', 'young_asian_male', (0.5, 0.5, 0), age=0.0, weight=-0.6)
@who
def sage1(): return robed('sage1', 1.82, '#e8e0d0', '#cfc6b0', '#c89a30', 'short04', '#b0b0b0', 'old_african_male', (0.2, 0, 0.8), age=0.7, beard=0.05, hat=[(1.1, 0), (1.15, 0.1), (1.2, 1.4), (0.8, 1.6), (0, 1.62)])
@who
def sage2(): return robed('sage2', 1.80, '#c8d0e0', '#a8b0c4', '#c89a30', 'short01', '#5a4a40', 'middleage_caucasian_male', age=0.4, weight=-0.5, hat=[(1.1, 0), (1.15, 0.1), (1.2, 1.1), (0.8, 1.3), (0, 1.32)])
@who
def magrathean(): return robed('magrathean', 1.92, '#3a3c44', '#2c2e34', '#b0b8c8', None, '#808080', 'middleage_caucasian_male', age=0.4, weight=-0.6)


@who
def player():
    s = extra('player', 'male', {'young': 1.0}, 1.80, 'young_caucasian_male', muscle=0.6)
    s.shell('kit', whole(s, 0.5), stripes('#e8e8e0', '#c83a30', 6, 1), off=0.012, loose=8)
    s.bare = gw(*side('foreArm'))[:NB] > 0.3
    shoes(s, 'shoes05')
    s.wear('short03', col='#a07a48', hair=True)
    hp = s.J['handR'] + np.array([-0.08, -0.03, 0])
    s.add('handle', geo.tube([hp + [0, 0, -0.1], hp + [0, 0, 0.25]], 0.018, 8, caps=True), '#202020', bone='handR')
    s.add('bat', geo.rbox(hp + [0, 0, 0.55], [0.02, 0.06, 0.3], 0.015, 2), '#d8b880', bone='handR')
    s.finish_skin('eyebrow009', '#80603a', 'blue', '#80603a'); return s


@who
def cop():
    s = extra('cop', 'male', {'young': 1.0}, 1.95, 'young_caucasian_male', weight=0.3, muscle=1.0, expr=False)
    J = s.J
    s.shell('suit', whole(s, 1.1), '#1e2a26', off=0.012, loose=6)
    s.hidden[:] = True
    slate, dark = '#4a6a5c', '#2c3e38'
    ch = J['upperChest'] + [0, 0.0, 0.04]
    s.add('chest', geo.rbox(ch, [0.23, 0.17, 0.16], 0.07, 3), slate, bone='upperChest', kind='gloss')
    s.add('abs', geo.rbox(J['chest'] + [0, -0.06, 0.04], [0.17, 0.1, 0.13], 0.05, 2), dark, bone='chest', kind='gloss')
    s.add('pelvis', geo.rbox(J['hips'] + [0, 0.0, 0.02], [0.19, 0.08, 0.14], 0.05, 2), slate, bone='hips', kind='gloss')
    s.add('badge', geo.rbox(ch + [0.1, 0.05, 0.16], [0.04, 0.03, 0.01], 0.008, 1), '#60c0ff', bone='upperChest', kind='glow')
    s.add('pack', geo.rbox(ch + [0, 0, -0.22], [0.16, 0.2, 0.08], 0.04, 2), dark, bone='upperChest', kind='metal')
    hc = s.headc + [0, -0.01, 0.0]
    s.add('helm', geo.ellipsoid(hc, [0.14, 0.16, 0.16], 20, 12), slate, bone='head', kind='gloss')
    s.add('visor', geo.ellipsoid(hc + [0, 0.0, 0.07], [0.125, 0.06, 0.11], 16, 8), '#101820', bone='head', kind='lens')
    s.add('eyes', geo.rbox(hc + [0, 0.005, 0.175], [0.07, 0.01, 0.008], 0.006, 1), '#60c0ff', bone='head', kind='glow')
    s.add('fin', geo.rbox(hc + [0, 0.16, -0.03], [0.012, 0.05, 0.1], 0.01, 1), dark, bone='head', kind='gloss')
    for sg, sd in ((1, 'L'), (-1, 'R')):
        s.add('pad', geo.ellipsoid(J['upperArm' + sd] + [sg * 0.03, 0.03, 0], [0.12, 0.09, 0.12], 14, 8), slate, bone='upperArm' + sd, kind='gloss')
        s.add('gaunt', geo.capsule(J['foreArm' + sd] + [sg * 0.06, 0, 0], J['hand' + sd] - [sg * 0.05, 0, 0], 0.065, 0.055), slate, bone='foreArm' + sd, kind='gloss')
        s.add('glove', geo.ellipsoid(J['hand' + sd] + [sg * 0.07, -0.01, 0], [0.08, 0.04, 0.055], 10, 6), dark, bone='hand' + sd, kind='gloss')
        s.add('thighp', geo.capsule(J['thigh' + sd] + [0, -0.1, 0.01], J['shin' + sd] + [0, 0.1, 0.01], 0.1, 0.08), dark, bone='thigh' + sd, kind='gloss')
        s.add('greave', geo.capsule(J['shin' + sd] + [0, -0.04, 0.01], J['foot' + sd] + [0, 0.08, 0], 0.085, 0.07), slate, bone='shin' + sd, kind='gloss')
        s.add('boot', geo.rbox([J['foot' + sd][0], 0.06, J['foot' + sd][2] + 0.06], [0.07, 0.06, 0.15], 0.04, 2), dark, bone='foot' + sd, kind='gloss')
    hp = J['handR'] + [-0.08, -0.06, 0]
    s.add('blaster', geo.merge([geo.rbox(hp + [0, -0.04, 0.15], [0.04, 0.06, 0.25], 0.02, 2), geo.tube([hp + [0, -0.04, 0.4], hp + [0, -0.04, 0.6]], 0.03, 10, caps=True)]), '#30343a', bone='handR', kind='metal')
    s.add('tip', geo.ellipsoid(hp + [0, -0.04, 0.61], 0.03, 8, 6), '#ff5040', bone='handR', kind='glow')
    return s


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(CAST)
    for n in names: CAST[n]().build(pv)
