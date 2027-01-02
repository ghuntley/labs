"""The cast of The Dark Forest. blender -b --python people.py -- [names] [preview]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import *
import cast

CAST = {}
def who(f): CAST[f.__name__] = f; return f

def grade(mul, sat=1.0):
    def f(s, img, pm, cov):
        c = img[..., :3]; L = lum(c)[..., None]; img[..., :3] = np.clip((L + (c - L) * sat) * np.array(mul), 0, 1); return img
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


 # Only the head, neck and hands are exported as skin.

SKIN = {'c': 'caucasian', 'a': 'asian', 'f': 'african'}
RACE = {'c': (1, 0, 0), 'a': (0, 1, 0), 'f': (0, 0, 1), 'm': (0.5, 0.1, 0.4), 'o': (0.75, 0.1, 0.15), 'p': (0.5, 0.4, 0.1), 'i': (0.6, 0.15, 0.25)}


def neutral(img):
    """Grey cloth that keeps its folds; the game dyes it."""
    L = lum(img[..., :3]); m = L > 0.03
    mean = np.median(L[m]) if m.any() else 0.5
    d = np.clip(0.62 * (1 + (L / max(mean, 0.05) - 1) * 0.55), 0.3, 0.85)
    out = img.copy(); out[..., :3] = d[..., None]; return out


def front(s, x, y, back=False):
    ch = s.v[B.b.groups['helper-tights']]
    m = (np.abs(ch[:, 0] - x) < 0.03 * s.u) & (np.abs(ch[:, 1] - y) < 0.03 * s.u)
    if not m.any(): return s.J['chest'][2] + 0.1 * s.u
    return ch[m][:, 2].min() if back else ch[m][:, 2].max()


def outer(s, x, y, back=False):
    """Depth of the outermost garment at a point on the torso."""
    best = front(s, x, y, back)
    for p in s.parts:
        if p.kind in ('hair', 'card', 'skin'): continue
        m = (np.abs(p.v[:, 0] - x) < 0.035 * s.u) & (np.abs(p.v[:, 1] - y) < 0.035 * s.u)
        if m.any(): best = min(best, p.v[m][:, 2].min()) if back else max(best, p.v[m][:, 2].max())
    return best


def band(s, y, thick=0.025, off=0.008, name='belt', tex='#ffffff', kind='trim'):
    """A belt that follows the clothes already worn."""
    V = np.concatenate([p.v for p in s.parts if p.kind not in ('hair', 'card', 'skin') and len(p.v)])
    V = V[(np.abs(V[:, 1] - y) < 0.04 * s.u) & (np.abs(V[:, 0]) < s.J['upperArmL'][0] * 1.15)]
    cz = s.J['hips'][2]; ang = np.arctan2(V[:, 0], V[:, 2] - cz); rad = np.hypot(V[:, 0], V[:, 2] - cz)
    a = np.linspace(0, 2 * np.pi, 32, endpoint=False); R = []
    for aa in a:
        d = np.abs((ang - aa + np.pi) % (2 * np.pi) - np.pi); q = rad[d < 0.3]; R.append(q.max() if len(q) else 0.12 * s.u)
    R = ndimage.gaussian_filter1d(np.array(R), 1.0, mode='wrap') + off * s.u
    ring = np.stack([np.sin(a) * R, np.full_like(a, y), cz + np.cos(a) * R], 1)
    g = geo.tube(ring, thick * s.u, 8, closed=True, flat=0.3)
    return s.add(name, g, tex, kind=kind, allow=TORSO)


def collar(s, tex='#ffffff', kind='trim', r=0.062, thick=0.016, lift=0.0):
    u = s.u; nk = s.v[:NB][(gw('neck')[:NB] > 0.5)]
    y = s.J['neck'][1] + lift * u
    ringv = nk[np.abs(nk[:, 1] - y) < 0.02 * u]
    if len(ringv) < 8: ringv = nk
    cz = (ringv[:, 2].min() + ringv[:, 2].max()) / 2; rx = max(np.abs(ringv[:, 0]).max(), r * u * 0.8); rz = max(np.ptp(ringv[:, 2]) / 2, r * u * 0.8)
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    ring = np.stack([np.sin(a) * (rx + thick * u * 0.7), y - np.cos(a) * 0.012 * u, cz + np.cos(a) * (rz + thick * u * 0.7)], 1)
    g = geo.tube(ring, thick * u, 8, closed=True, flat=1.5)
    W = np.zeros((len(g[0]), len(BONES))); W[:, BI['upperChest']] = 0.7; W[:, BI['neck']] = 0.3
    return s.add('collar', g, tex, W=W, kind=kind)


def badge(s, tex='#d8b860', kind='metal', x=0.09, dy=0.03):
    u = s.u; y = s.J['upperChest'][1] + dy * u; z = outer(s, x * u, y)
    return s.add('badge', geo.ellipsoid([x * u, y, z + 0.004 * u], [0.022 * u, 0.014 * u, 0.006 * u], 10, 6), tex, bone='upperChest', kind=kind)


def epaulettes(s, tex='#d8b860', kind='metal'):
    u = s.u; ps = []
    for S, sg in (('L', 1), ('R', -1)):
        j = s.J['upperArm' + S]; x = j[0] * 0.82
        V = np.concatenate([p.v for p in s.parts if p.kind not in ('hair', 'card', 'skin')])
        m = (np.abs(V[:, 0] - x) < 0.03 * u) & (np.abs(V[:, 2] - j[2]) < 0.04 * u) & (V[:, 1] < s.J['neck'][1] + 0.05)
        y = V[m][:, 1].max() if m.any() else j[1] + 0.05
        s.add('ep' + S, geo.ellipsoid([x, y, j[2]], [0.05 * u, 0.012 * u, 0.03 * u], 10, 6), tex, bone='shoulder' + S, kind=kind)


def boots(s, col='#1c1c20', name='toigo_ankle_boots_male'):
    s.wear(name, col=col, contrast=0.6, px=128 if s.hero else 64, budget=600 if s.hero else 300, kind='gloss')


def onepiece(s, kind='dye', off=0.02, tex='#c8c8c8', feet=False, name='suit'):
    """A loose one-piece suit from the neck to the wrists and ankles."""
    J, u = s.J, s.u; x1 = J['handL'][0]
    reg = lambda c, T: (np.abs(c[:, 0]) < x1 - 0.005 * u) & (c[:, 1] < J['neck'][1] + 0.012 * u) & (gw('head')[T].mean(1) < 0.2) & ((c[:, 1] > J['footL'][1] + 0.02 * u) | feet)
    def flare(w):
        w = w.copy()
        for S in 'LR':  # trouser legs hang straight from the knee
            kn, ft = J['shin' + S], J['foot' + S]; sg = 1 if S == 'L' else -1
            m = (w[:, 0] * sg > 0) & (w[:, 1] < kn[1]) & (np.abs(w[:, 0]) < J['upperArmL'][0] + 0.1)
            d = w[m][:, [0, 2]] - kn[[0, 2]]; r = np.linalg.norm(d, axis=1) + 1e-6
            want = np.maximum(r, (0.058 + off) * u)
            w[m, 0] = kn[0] + d[:, 0] / r * want; w[m, 2] = kn[2] + d[:, 1] / r * want
            el, ha = J['foreArm' + S], J['hand' + S]
            m = w[:, 0] * sg > el[0] * sg
            d = w[m][:, [1, 2]] - el[[1, 2]]; r = np.linalg.norm(d, axis=1) + 1e-6
            want = np.maximum(r, (0.036 + off * 0.8) * u)
            w[m, 1] = el[1] + d[:, 0] / r * want; w[m, 2] = el[2] + d[:, 1] / r * want
        return w
    p = s.shell(name, reg, tex, off=off, loose=14, drape=0.85, kind=kind, flare=flare)
    s.marks['body'] = [J['upperArmL'][0], J['upperArmL'][1], x1]
    s.marks['legs'] = [J['thighL'][0], J['spine'][1], J['shinL'][1]]
    return p


def uniform(s):
    """A one-piece fleet uniform, dyed per wearer in the game."""
    onepiece(s)
    collar(s, thick=0.013, lift=-0.006)
    band(s, s.J['spine'][1] + 0.01 * s.u, 0.02, 0.003, kind='gloss', tex='#23252a')
    boots(s)


def shellpad(s, name, region, off=0.045, kind='plate', tex='#ffffff'):
    """An armour plate grown over the suit."""
    return s.shell(name, region, tex, off=off, loose=10, drape=0.6, kind=kind, hide=False)


def helmet(s, closed=False, kind='plate', tex='#ffffff', grow=(1.2, 1.14, 1.14), hood=False):
    """An open-faced helmet; closed ones carry a visor."""
    k = s.hs; hv = s.v[:NB][gw('head')[:NB] > 0.6]
    lo, hi = hv.min(0), hv.max(0)
    c = np.array([0, s.eyeL[1] + 0.012 * k, (lo[2] + hi[2]) / 2 - 0.004 * k])
    R = np.array([s.headr[0], s.top - c[1], (hi[2] - lo[2]) / 2]) * np.array(grow)
    down = (c[1] - lo[1]) * 1.08
    nu, nv = (28, 16) if s.hero or hood else (20, 11)
    a = np.linspace(0, 2 * np.pi, nu + 1); b = np.linspace(-1.25, np.pi / 2, nv)
    A, Bq = np.meshgrid(a, b, indexing='ij')
    sy = np.sin(Bq); ry = np.where(sy > 0, R[1], down)
    P = np.stack([np.cos(Bq) * np.sin(A) * R[0], sy * ry, np.cos(Bq) * np.cos(A) * R[2]], -1) + c
    v, t, uv = geo.grid(P)
    rel = v - c; q = rel / np.stack([np.full(len(v), R[0]), np.where(rel[:, 1] > 0, R[1], down), np.full(len(v), R[2])], 1)
    # the opening, in angles around the face
    yaw = np.arctan2(q[:, 0], q[:, 2]); pit = np.arcsin(np.clip(q[:, 1], -1, 1))
    W_, H_, C_ = (1.05, 0.78, -0.36) if hood else (0.92, 0.68, -0.36)
    e = (np.abs(yaw / W_) ** 3 + np.abs((pit - C_) / H_) ** 3) ** (1 / 3)
    hole = (e[t] < 1).all(1)
    # snap the rim onto the outline
    edge = np.unique(t[(e[t] < 1).any(1) & ~(e[t] < 1).all(1)]); edge = edge[e[edge] < 1]
    def at(yw, pt, g=1.0):
        d = np.stack([np.cos(pt) * np.sin(yw), np.sin(pt), np.cos(pt) * np.cos(yw)], -1)
        return d * np.stack([np.full_like(yw, R[0]), np.where(d[..., 1] > 0, R[1], down), np.full_like(yw, R[2])], -1) * g + c
    v2 = v.copy(); v2[edge] = at(yaw[edge] / e[edge], C_ + (pit[edge] - C_) / e[edge])
    s.add('helmet', (v2, t[~hole], uv), tex, bone='head', kind=kind)
    ang = np.linspace(0, 2 * np.pi, 32, endpoint=False); ca, sa = np.cos(ang), np.sin(ang)
    ring = at(np.sign(ca) * np.abs(ca) ** (2 / 3) * W_, C_ + np.sign(sa) * np.abs(sa) ** (2 / 3) * H_)
    s.add('rim', geo.tube(ring, (0.011 if hood else 0.008) * k, 6, closed=True, up=(0, 0, 1)), tex if hood else '#ffffff', bone='head', kind=kind if hood else 'trim')
    if hood: return c, R
    if closed:
        s.add('visor', (v2, t[hole], uv), '#1a2430', bone='head', kind='lens')
    else:
        yy, pp = np.meshgrid(np.linspace(-1.0, 1.0, 14), np.linspace(0.36, 0.72, 5), indexing='ij')
        s.add('visor', geo.grid(at(yy, pp, 1.035)), '#26303c', bone='head', kind='lens')
    qq = np.linspace(0.8, 3.5, 12)
    pts = np.stack([np.zeros_like(qq), np.sin(qq), np.cos(qq)], 1); pts = pts * np.stack([np.ones_like(qq), np.where(pts[:, 1] > 0, R[1], down), np.full_like(qq, R[2])], 1) * 1.01 + c
    s.add('strip', geo.tube(pts, 0.011 * k, 6, up=(1, 0, 0), flat=1.4), '#ffffff', bone='head', kind='lamp')
    return c, R

def person(name, sex, age, h, race='c', weight=0.0, muscle=0.0, hero=True, skin=None, **kw):
    """age in years."""
    if age < 11: ages = {'baby': max(0, (11 - age) / 10), 'child': min(1, (age - 1) / 10)}
    elif age < 25: ages = {'child': (25 - age) / 14, 'young': (age - 11) / 14}
    else: o = min(1, (age - 25) / 65); ages = {'young': 1 - o, 'old': o}
    r = RACE[race]; base = 'caf'[int(np.argmax(r))]
    if race in ('m', 'i'): base = 'a' if race == 'i' else 'f'
    era = 'young' if age < 36 else 'middleage' if age < 62 else 'old'
    shape = {**macro(sex, ages, r, weight, muscle), **{k.replace('__', '/').replace('_', '-').replace('X', '*'): v for k, v in kw.items()}}
    if age < 14: shape.setdefault('eyes/*-eye-scale-incr', 0.3); shape.setdefault('head/head-age-decr', 0.6)
    s = Person(name, shape, h, skin or f'{era}_{SKIN[base]}_{sex}', hero=hero)
    if race in ('m', 'i'): s.paint.append(grade((1.12, 1.06, 1.0) if race == 'm' else (0.86, 0.78, 0.72), 1.0))
    if race == 'o': s.paint.append(grade((0.93, 0.86, 0.8), 1.05))
    if not hero: s.face_budget = 1500
    s.sex = sex
    return s


def face(s, hair, col, eye='brown', **kw):
    if hair: s.wear(hair, col=col, hair=True, alpha=kw.pop('alpha', 1.5 if hair.startswith('toigo') else 1.0), budget=kw.pop('budget', 2600 if s.hero else 1200), **kw)
    dark = '#%02x%02x%02x' % tuple(int(c * 255 * 0.8) for c in hexc(col))
    s.finish_skin('eyebrow010' if s.sex == 'female' else 'eyebrow009' if s.h > 1.6 else 'eyebrow006', dark, eye, dark)
    return s


def casual(s, garment, top, bottom, contrast=0.4, shoes='shoes05'):
    s.wear(garment, top=top, bottom=bottom, contrast=contrast)
    s.wear(shoes, px=128 if s.hero else 64, budget=500 if s.hero else 300)


def sweater(s, top, bottom, kind='knit', shoes='shoes04', pants='toigo_wool_pants'):
    s.wear('toigo_fisherman_sweater', col=top, contrast=0.6, kind=kind, inflate=0.004)
    s.wear(pants, col=bottom, contrast=0.5, px=256 if s.hero else 128, cut=under(s))
    s.wear(shoes, px=128 if s.hero else 64, budget=500 if s.hero else 300)


def officer(s, col, trim='#c8a850', garment='toigo_male_double-breasted_suit'):
    def recolor(img):
        L = lum(img[..., :3]); light = ndimage.median_filter(L, 5) > 0.62
        return tint(tint(img, hexc(col), 0.7, ~light), hexc('#d8d8d0'), 0.4, light)
    s.wear(garment, recolor=recolor)
    boots(s, '#141416', 'toigo_ankle_boots_male')
    epaulettes(s, trim); badge(s, trim)


def stubble(col, amt=0.85, grow=0.0):
    def g(s, img, pm, cov):
        k = s.hs
        def f(s, img, pm, cov):
            my = s.v[B.b.groups['helper-upper-teeth']][:, 1].min(); x, y, z = np.abs(pm[..., 0]), pm[..., 1] - my, pm[..., 2] - s.headc[2]
            lim = (0.024 + grow) * k - 0.004 * k * sstep(0.02 * k, 0.04 * k, x) + sstep(0.035 * k, 0.068 * k, x) * 0.05 * k
            m = sstep(lim + 0.008, lim - 0.008, y) * sstep(-0.005, 0.02, z) * sstep(-0.1 - grow, -0.07 - grow, y) * (1 - sstep(0.028, 0.02, x) * sstep(0.011, 0.006, np.abs(y))) * cov
            nz = ndimage.gaussian_filter(np.random.default_rng(1).random(cov.shape), (0.8, 3)); nz = (nz - nz.mean()) / nz.std()
            c = hexc(col) * (1 + nz[..., None] * 0.3) + 0.1 * np.clip(nz[..., None] - 0.8, 0, 1.5)
            m = ndimage.gaussian_filter(m, 3)
            img[..., :3] = img[..., :3] * (1 - m[..., None] * amt) + c * m[..., None] * amt; return img
        return f(s, img, pm, cov)
    return g


def reg(name, f): CAST[name] = f


# ---------------------------------------------------------------- wardrobe
def suit(s, col, garment=None, shoes='shoes03'):
    garment = garment or ('toigo_female_double-breasted_suit' if s.sex == 'female' else 'toigo_male_suit_tie_and_jacket')
    def recolor(img):
        L = lum(img[..., :3]); light = ndimage.median_filter(L, 5) > 0.62
        return tint(tint(img, hexc(col), 0.7, ~light), hexc('#dcdcd6'), 0.4, light)
    s.wear(garment, recolor=recolor); s.wear(shoes, px=128 if s.hero else 64, budget=500 if s.hero else 300)


def coat(s, col, legs='#3a3e46', length=0.55, off=0.024, shoes='shoes03', open_front=0.0):
    s.wear('toigo_wool_pants', col=legs, contrast=0.5, px=256 if s.hero else 128, cut=under(s, -0.05))
    s.shell('top', upper(s, 0.05, 1.0, 0.01), col, off=off, loose=12, drape=0.95)
    s.skirt('tails', col, length=length, flare=0.06, off=off + 0.014, seg=32, rows=10, folds=8, amp=0.016, open_front=open_front)
    collar(s, col, 'cloth', thick=0.014, lift=-0.012)
    boots(s, '#2a2624', 'toigo_ankle_boots_female' if s.sex == 'female' else 'toigo_ankle_boots_male')


def robe(s, col, trim, kind='satin'):
    s.shell('top', upper(s, 0.05, 1.0, 0.01), col, off=0.03, loose=14, drape=0.9, kind=kind)
    s.skirt('tails', col, length=0.97, flare=0.14, off=0.04, seg=36, rows=14, folds=9, amp=0.018, kind=kind)
    band(s, s.J['spine'][1] + 0.02 * s.u, 0.035, 0.0, tex=trim, kind='satin')
    collar(s, trim, 'satin', thick=0.012, lift=-0.012)
    s.wear('shoes03', px=64, budget=300)


def fleet(s):
    """The close, plain uniform of the fleets, two centuries on."""
    onepiece(s, 'dye', 0.014)
    collar(s, thick=0.012, lift=-0.004)
    band(s, s.J['spine'][1] + 0.01 * s.u, 0.016, 0.003, kind='gloss', tex='#2a2c32')
    badge(s, '#ffffff', 'lamp'); boots(s, '#1a1c20', 'toigo_ankle_boots_female' if s.sex == 'female' else 'toigo_ankle_boots_male')


def future(s, col, legs=None, glow='#80d0ff'):
    """Self-fitting clothes of the underground cities, lit along their seams."""
    onepiece(s, 'cloth', 0.018, col if not legs else (lambda v: np.where((v[:, 1] > s.J['hips'][1] - 0.04 * s.u)[:, None], hexc(col), hexc(legs))))
    collar(s, glow, 'glow', thick=0.006, lift=-0.012)
    band(s, s.J['spine'][1], 0.008, 0.004, tex=glow, kind='glow')
    boots(s, '#3a3c44', 'toigo_ankle_boots_female' if s.sex == 'female' else 'toigo_ankle_boots_male')


def spacesuit(s, closed=False):
    """A padded pressure suit with a life-support pack and an open-faced helmet."""
    J, u = s.J, s.u
    x0, xe, x1 = J['upperArmL'][0], J['foreArmL'][0], J['handL'][0]
    onepiece(s, 'cloth', 0.022, '#c8ccd0')
    g = s.shell('gloves', lambda c, T: np.abs(c[:, 0]) > x1 - 0.03 * u, '#8a8e94', off=0.008, loose=4, group='body', kind='gloss', hide=False)
    reduce(g, 600 if s.hero else 300)
    s.hidden[:NB] |= gw(*HANDS)[:NB] > 0.1
    collar(s, '#5a5e66', 'metal', thick=0.016, lift=-0.02)
    ax = lambda c: np.abs(c[:, 0])
    y0, y1 = J['chest'][1] - 0.03 * u, J['neck'][1] - 0.06 * u
    shellpad(s, 'vest', lambda c, T: (c[:, 1] > y0) & (c[:, 1] < y1) & (ax(c) < x0 * 0.8), 0.04, 'plate')
    shellpad(s, 'cuffs', lambda c, T: (ax(c) > xe + 0.06 * u) & (ax(c) < x1 - 0.04 * u), 0.034, 'trim')
    kn, ft = J['shinL'][1], J['footL'][1]
    shellpad(s, 'knees', lambda c, T: (np.abs(c[:, 1] - kn) < 0.05 * u) & (ax(c) < x0), 0.034, 'trim')
    s.shell('boots', lambda c, T: c[:, 1] < ft + 0.12 * u, '#6a6e74', off=0.028, kind='gloss', loose=12)
    band(s, J['spine'][1], 0.03, 0.006, kind='gloss', tex='#4a4e56')
    cy = (y0 + y1) / 2; zb = outer(s, 0, cy, True)
    s.add('pack', geo.tube([[0, cy - 0.22 * u, zb - 0.07 * u], [0, cy - 0.2 * u, zb - 0.07 * u], [0, cy + 0.16 * u, zb - 0.07 * u], [0, cy + 0.18 * u, zb - 0.07 * u]], [0.13 * u, 0.17 * u, 0.17 * u, 0.13 * u], 12, caps=True, up=(0, 0, 1), flat=0.5), '#c4c8cc', bone='chest', kind='gloss')
    zf = outer(s, 0, cy)
    s.add('panel', geo.ellipsoid([0, cy - 0.04 * u, zf + 0.01], [0.07 * u, 0.04 * u, 0.015 * u], 10, 6), '#3a3e46', bone='chest', kind='gloss')
    s.add('lamp', geo.ellipsoid([0.03 * u, cy - 0.04 * u, zf + 0.026 * u], [0.02 * u, 0.012 * u, 0.006 * u], 8, 4), '#ffffff', bone='chest', kind='lamp')
    helmet(s, closed, 'gloss', '#d8dadc', grow=(1.3, 1.2, 1.2))
    for p in s.parts:
        if getattr(p, 'woven', False) and len(p.t) > 1500: reduce(p, int(len(p.t) * 0.6))


BLACK, DARK, GREY, WHITE = '#1c1816', '#2e2620', '#8a8680', '#c8c8c4'


def P(name, sex, age, h, race, hair, hc, dress, eye='brown', hero=False, w=0.0, m=0.0, paint=(), **kw):
    def mk():
        s = person(name, sex, age, h, race, w, m, hero=hero, **kw)
        s.paint += list(paint); dress(s)
        if getattr(s, 'closed', False): return s
        return face(s, hair, hc, eye)
    reg(name, mk)


M, F = 'male', 'female'
# the principals
P('luoji', M, 31, 1.78, 'a', 'cortu_short_messy_hair', BLACK, lambda s: casual(s, 'male_casualsuit05', '#4a4e58', '#2e3036', 0.5, 'shoes03'), hero=True, w=-0.2, head__head_oval=0.5, chin__chin_width_decr=0.3)
P('shi', M, 46, 1.8, 'a', 'short04', BLACK, lambda s: casual(s, 'male_casualsuit05', '#3a2c24', '#2c2e34', 0.8, 'shoes03'), hero=True, w=0.45, m=0.5, paint=[stubble('#2a2420', 0.4)], head__head_square=0.7, chin__chin_width_incr=0.6, nose__nose_scale_horiz_incr=0.4)
P('beihai', M, 37, 1.8, 'a', 'short04', BLACK, lambda s: officer(s, '#1e2636', '#c8a850', 'toigo_male_suit_3'), hero=True, w=-0.25, m=0.3, head__head_rectangular=0.5, cheek__X_cheek_bones_incr=0.5)
P('yan', F, 25, 1.64, 'a', 'long01', BLACK, lambda s: sweater(s, '#d8d0c0', '#4a5264', shoes='toigo_ankle_boots_female'), hero=True, w=-0.2, head__head_oval=0.6, chin__chin_width_decr=0.3)
P('ye', F, 76, 1.58, 'a', 'rehmanpolanski_hair_bun_brown', WHITE, lambda s: coat(s, '#5a5c66', '#3a3a40', 0.6, shoes='toigo_flats'), hero=True, w=-0.3)
P('dongfang', F, 28, 1.7, 'a', 'toigo_inverted_bob', BLACK, fleet, hero=True, w=-0.2, head__head_oval=0.5)
P('hines', M, 52, 1.82, 'c', 'short01', '#7a6a58', lambda s: suit(s, '#3a3e48'), 'blue', hero=True, w=-0.3, head__head_rectangular=0.4, nose__nose_scale_vert_incr=0.4)
P('hines2', M, 66, 1.8, 'c', 'cortu_shaggy_green_hair', GREY, lambda s: (casual(s, 'male_casualsuit05', '#5a5248', '#3a3632', 0.8, 'shoes03'), s.paint.append(stubble('#8a8680', 0.85, 0.005))), 'blue', w=-0.7, cheek__X_cheek_volume_decr=0.8)
P('xia', F, 6, 1.14, 'a', 'toigo_blunt_bob_with_bangs', BLACK, lambda s: sweater(s, '#c86a5a', '#4a5470', shoes='shoes05'))

# the Crisis Era
P('wu', M, 38, 1.78, 'a', 'short02', BLACK, lambda s: officer(s, '#222a3a', '#c8a850', 'toigo_male_suit_3'), w=0.1, head__head_round=0.5)
P('chang', M, 58, 1.76, 'a', 'short04', '#5a5652', lambda s: officer(s, '#3a4436', '#d0b050'), w=0.15, chin__chin_width_incr=0.5, head__head_square=0.5)
P('officer1', M, 40, 1.76, 'a', 'short04', BLACK, lambda s: officer(s, '#3a4436', '#b0a060', 'toigo_male_suit_3'))
P('officer2', F, 35, 1.66, 'a', 'bob02', BLACK, lambda s: officer(s, '#2c3444', '#b0a060', 'toigo_female_double-breasted_suit'))
P('yang', M, 66, 1.68, 'a', 'short02', GREY, lambda s: (sweater(s, '#7a7060', '#4a4844', shoes='shoes03'), s.glasses('#3a3028')), w=-0.4)
P('miao', M, 55, 1.76, 'a', 'short04', DARK, lambda s: casual(s, 'male_casualsuit05', '#6a2e26', '#2a2a2e', 0.7, 'shoes03'), w=0.9, head__head_fat_incr=0.6, stomach__stomach_pregnant_incr=0.5)
P('xiaoming', M, 26, 1.76, 'a', 'short01', BLACK, lambda s: casual(s, 'male_casualsuit01', '#8a6a3a', '#34405a', 0.6), w=-0.1, head__head_round=0.4)
P('date', F, 27, 1.68, 'a', 'o4saken_long01', '#3a2820', lambda s: sweater(s, '#7a3040', '#2a2a30', shoes='toigo_ankle_boots_female'), w=-0.2)
P('father', M, 84, 1.72, 'a', 'short04', WHITE, lambda s: casual(s, 'male_casualsuit02', '#a8b4c0', '#8a96a4', 0.4), w=-0.7, cheek__X_cheek_volume_decr=0.7)
P('kent', M, 54, 1.8, 'c', 'short02', '#6a5e54', lambda s: (suit(s, '#2a2c32'), s.glasses('#202020', shape=3)), 'grey', w=-0.3)
P('say', F, 58, 1.62, 'a', 'toigo_curled_under_bob', '#3a3430', lambda s: suit(s, '#5a3a4a', shoes='toigo_flats'), hero=True, paint=[grade((0.95, 0.9, 0.86))])
P('tyler', M, 58, 1.84, 'c', 'short04', '#9a948c', lambda s: (suit(s, '#26304a'), s.glasses('#505050', thick=0.0015, kind='metal')), 'blue', w=-0.4, head__head_rectangular=0.6)
P('diaz', M, 52, 1.72, 'o', 'short02', '#2a2420', lambda s: (casual(s, 'male_casualsuit05', '#5a5a3a', '#4a4a34', 0.6, 'toigo_ankle_boots_male'), s.paint.append(stubble('#2a2420', 0.85, 0.005))), w=0.5, m=0.4, paint=[grade((0.9, 0.82, 0.76))], head__head_square=0.6)
def bowler(s):
    k = s.hs; c = np.array([0, s.top - 0.035 * k, s.headc[2]]); rx, rz = s.headr[0] * 1.16, s.headr[2] * 1.14
    s.add('bowler', geo.ellipsoid(c, [rx, 0.095 * k, rz], 20, 12), '#26262a', bone='head', kind='cloth')
    s.add('brim', geo.ellipsoid(c - [0, 0.02 * k, 0], [rx * 1.45, 0.012 * k, rz * 1.35], 24, 6), '#26262a', bone='head', kind='cloth')
    s.add('hatband', geo.ellipsoid(c, [rx * 1.02, 0.03 * k, rz * 1.02], 20, 8), '#0c0c0e', bone='head', kind='satin')
P('breaker', M, 42, 1.74, 'c', None, '#2a2420', lambda s: (suit(s, '#4a443c'), bowler(s)), 'grey', w=-0.3, cheek__X_cheek_bones_incr=0.5)
P('assassin', M, 34, 1.8, 'c', 'short02', '#2a2420', lambda s: casual(s, 'male_casualsuit01', '#2a2a2e', '#22242a', 0.5), 'grey', w=-0.2)
P('evans', M, 55, 1.82, 'c', 'short01', '#8a7c6c', lambda s: coat(s, '#2e3238', '#2a2c30'), 'blue', w=-0.4)
P('zhang', M, 61, 1.7, 'a', 'short04', '#6e6a66', lambda s: casual(s, 'male_casualsuit05', '#4a5a6a', '#3a3c40', 0.6, 'shoes03'), w=0.3, head__head_round=0.4)
P('wen', M, 55, 1.74, 'a', 'rehmanpolanski_hair_bun_brown', '#4a4642', lambda s: (robe(s, '#5a5048', '#6a3a2a', 'cloth'), s.paint.append(stubble('#4a4642', 0.85, 0.005))), w=-0.3)
P('luoji2', M, 45, 1.78, 'a', 'cortu_shaggy_green_hair', '#2a2624', lambda s: coat(s, '#3a3a3e', '#2e3036', 0.6), hero=True, w=-0.35, paint=[stubble('#2a2420', 0.7)], head__head_oval=0.5)
P('garanin', M, 66, 1.84, 'c', 'short02', WHITE, lambda s: (suit(s, '#3a3430', 'toigo_male_double-breasted_suit'), s.paint.append(stubble('#d0d0cc', 0.85, 0.005))), 'blue', w=0.8, head__head_round=0.5)
P('allen', M, 45, 1.78, 'c', 'short03', '#6a5038', lambda s: (coat(s, '#e0e2e4'), s.glasses()), 'green', w=-0.2)
P('ringier', M, 52, 1.76, 'c', 'cortu_shaggy_green_hair', '#8a7a6a', lambda s: (sweater(s, '#6a4a3a', '#4a4a50', shoes='shoes03'), s.glasses(r=0.026)), 'brownlight', w=0.2)
P('ding', M, 42, 1.78, 'a', 'cortu_shaggy_green_hair', BLACK, lambda s: casual(s, 'male_casualsuit03', '#6a7a8a', '#4a4640', 0.6), w=-0.4, paint=[stubble('#2a2420', 0.3)])
P('collector', M, 64, 1.7, 'a', 'short04', '#6a6662', lambda s: casual(s, 'male_casualsuit05', '#3a4a5a', '#3a3a3a', 0.6, 'shoes03'), w=0.3)
P('keiko', F, 42, 1.63, 'a', 'bob01', BLACK, lambda s: suit(s, '#4a5058', 'toigo_female_suit', 'toigo_flats'), w=-0.2, head__head_oval=0.4)
P('subject', M, 30, 1.78, 'c', 'short04', '#4a3a2c', lambda s: casual(s, 'male_casualsuit02', '#a8b4c0', '#8a96a4', 0.4))
P('delegate', M, 50, 1.8, 'f', 'short04', '#2a2624', lambda s: suit(s, '#34303a'), w=0.2)

# the Three Body game
def crown(s):
    k = s.hs; c = np.array([0, s.top + 0.02 * k, s.headc[2]])
    s.add('cap', geo.ellipsoid(c - [0, 0.06 * k, 0], [s.headr[0] * 1.12, 0.09 * k, s.headr[2] * 1.1], 16, 10), '#15151a', bone='head', kind='satin')
    s.add('board', geo.tube([c + [0, 0.02 * k, -0.16 * k], c + [0, 0.02 * k, 0.16 * k]], 0.1 * k, 12, caps=True, flat=0.1), '#15151a', bone='head', kind='gloss')
    ps = [geo.tube([c + [x * k, 0.02 * k, z * k], c + [x * k, -0.05 * k, z * k]], 0.003 * k, 4) for x in np.linspace(-0.08, 0.08, 7) for z in (-0.155, 0.155)]
    s.add('beads', geo.merge(ps), '#c8a850', bone='head', kind='metal')
P('emperor', M, 50, 1.84, 'a', 'short04', BLACK, lambda s: (robe(s, '#1a1a20', '#a82820'), crown(s), s.beard(BLACK, '#3a3430', 0.09)), w=0.3, m=0.3, head__head_square=0.6)
P('newton', M, 45, 1.76, 'c', None, '#4a3a2c', lambda s: (suit(s, '#4a4038', 'toigo_male_double-breasted_suit')), w=0.7, head__head_round=0.7)
P('mozi', M, 50, 1.74, 'a', 'rehmanpolanski_hair_bun_brown', '#3a3430', lambda s: (robe(s, '#6a5a44', '#3a3028', 'cloth'), s.paint.append(stubble('#3a3430', 0.85, 0.005))), w=-0.4)
P('aristotle', M, 60, 1.76, 'o', 'cortu_short_messy_hair', GREY, lambda s: (robe(s, '#cfc6b0', '#8a6a40', 'cloth'), s.paint.append(stubble('#a09c96', 0.85, 0.005))), 'brownlight')

# two centuries on
P('xiong', M, 26, 1.74, 'a', 'short01', BLACK, lambda s: casual(s, 'male_casualsuit02', '#b8c8d0', '#a0b0bc', 0.4))
P('nurse', F, 27, 1.66, 'a', 'ponytail01', BLACK, lambda s: future(s, '#d8e4e8', None, '#90e0c0'))
P('jonathan', M, 42, 1.82, 'c', 'short02', '#8a6a48', lambda s: future(s, '#3a4a6a', '#2a3040', '#a0c0ff'), 'blue')
P('guo', M, 28, 1.78, 'a', 'short04', BLACK, lambda s: (future(s, '#26324a', None, '#60a0ff'), badge(s, '#c0c8d0')))
P('commander', M, 40, 1.82, 'a', 'short02', BLACK, fleet)
P('zyan', M, 45, 1.74, 'a', 'short02', DARK, lambda s: casual(s, 'male_casualsuit05', '#6a5a48', '#4a4640', 0.8, 'shoes03'), w=0.2)
P('xizi', F, 28, 1.66, 'a', 'ponytail01', BLACK, fleet, hero=True, w=-0.2)
P('captain', M, 44, 1.82, 'a', 'short04', DARK, fleet, m=0.3, head__head_square=0.5)
P('colonel', M, 42, 1.84, 'c', 'short04', '#6a5038', fleet, 'blue', m=0.4)
P('officer3', M, 32, 1.8, 'f', 'short04', BLACK, fleet)
P('levine', M, 42, 1.8, 'c', 'short02', '#3a2c22', fleet, 'brownlight', w=-0.2)
P('lanxi', M, 42, 1.76, 'a', 'short01', BLACK, lambda s: (fleet(s), s.glasses('#404048', thick=0.0015, kind='metal')), w=-0.2)
P('mayor', M, 55, 1.76, 'a', 'short02', '#6a6662', lambda s: suit(s, '#4a4644'), w=0.3)
P('director', F, 50, 1.62, 'a', 'bob02', '#3a3430', lambda s: sweater(s, '#5a6a5a', '#3a3a40'), w=0.3)
P('oldding', M, 83, 1.74, 'a', 'cortu_shaggy_green_hair', WHITE, fleet, w=-0.5, paint=[stubble('#b0b0ac', 0.5)])
P('civ1', M, 40, 1.76, 'a', 'short02', BLACK, lambda s: casual(s, 'male_casualsuit05', '#5a5048', '#3a3a3e', 0.7, 'shoes03'))
P('civ2', F, 35, 1.64, 'a', 'long01', BLACK, lambda s: sweater(s, '#6a5a6a', '#3a3e48'))
P('civ3', M, 50, 1.8, 'c', 'short04', '#5a4a3a', lambda s: casual(s, 'male_casualsuit01', '#4a5a50', '#3a3e48', 0.6))
P('crew', M, 30, 1.78, 'a', 'short04', BLACK, fleet)

# pressure suits aboard Mantis
P('xizi_s', F, 28, 1.66, 'a', None, BLACK, spacesuit, hero=True, w=-0.2)
P('colonel_s', M, 42, 1.84, 'c', None, '#6a5038', spacesuit, 'blue', m=0.4)
P('oldding_s', M, 83, 1.74, 'a', None, WHITE, spacesuit, w=-0.5, paint=[stubble('#b0b0ac', 0.5)])
def closed(s): spacesuit(s, True); s.hidden[:] = True; s.closed = True
P('eva', M, 35, 1.8, 'a', None, BLACK, closed)


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(CAST)
    for n in names:
        try: CAST[n]().build(pv)
        except Exception:
            import traceback; print('FAILED', n); traceback.print_exc()
