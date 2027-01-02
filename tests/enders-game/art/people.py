"""The cast of Ender's Game. blender -b --python people.py -- [names] [preview]"""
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


# Every child wears long sleeves and full-length trousers. Only the head, neck and hands are ever exported as skin.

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
    """A one-piece Battle School uniform, dyed per army in the game."""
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


def flashsuit(s, closed=False):
    """Padded flash suit with armour plates, light strips, gloves, boots and a beam pistol."""
    J, u = s.J, s.u
    x0, xe, x1 = J['upperArmL'][0], J['foreArmL'][0], J['handL'][0]
    onepiece(s, 'suit', 0.024, '#b0b0b0')
    g = s.shell('gloves', lambda c, T: np.abs(c[:, 0]) > x1 - 0.03 * u, '#2a2c30', off=0.005, loose=3, group='body', kind='gloss', hide=False)
    reduce(g, 700 if s.hero else 300)
    s.hidden[:NB] |= gw(*HANDS)[:NB] > 0.1
    collar(s, '#2a2c30', 'gloss', thick=0.018, lift=-0.01)
    ax = lambda c: np.abs(c[:, 0]); cz = J['chest'][2]
    y0, y1 = J['chest'][1] - 0.02 * u, J['neck'][1] - 0.05 * u
    shellpad(s, 'vest', lambda c, T: (c[:, 1] > y0) & (c[:, 1] < y1) & (ax(c) < x0 * 0.82), 0.05)
    shellpad(s, 'shoulders', lambda c, T: (ax(c) > x0 - 0.03 * u) & (ax(c) < x0 + 0.12 * u) & (c[:, 1] > J['upperArmL'][1] - 0.01 * u), 0.055)
    shellpad(s, 'bracers', lambda c, T: (ax(c) > xe + 0.05 * u) & (ax(c) < x1 - 0.03 * u), 0.04)
    kn, ft = J['shinL'][1], J['footL'][1]
    shellpad(s, 'greaves', lambda c, T: (c[:, 1] > ft + 0.1 * u) & (c[:, 1] < kn + 0.06 * u) & (c[:, 2] > J['shinL'][2] - 0.01 * u), 0.05)
    shellpad(s, 'thighs', lambda c, T: (c[:, 1] > kn + 0.14 * u) & (c[:, 1] < J['thighL'][1] - 0.08 * u) & (ax(c) > J['thighL'][0] + 0.02 * u), 0.042)
    s.shell('boots', lambda c, T: c[:, 1] < ft + 0.1 * u, '#2a2c30', off=0.03, kind='gloss', loose=10)
    band(s, J['spine'][1], 0.028, 0.004, kind='gloss', tex='#2a2c30')
    cy = (y0 + y1) / 2 + 0.03 * u
    s.add('core', geo.ellipsoid([0, cy, outer(s, 0, cy) + 0.002], [0.04 * u, 0.014 * u, 0.01 * u], 8, 4), '#ffffff', bone='upperChest', kind='lamp')
    s.add('core2', geo.ellipsoid([0, cy, outer(s, 0, cy, True) - 0.002], [0.014 * u, 0.07 * u, 0.01 * u], 8, 4), '#ffffff', bone='upperChest', kind='lamp')
    # beam pistol in the right hand; in the T-pose the fingers point along -x and the thumb forward
    h = J['handR'] + np.array([-0.09, -0.04, 0.05]) * u
    body = geo.tube([h + [0.03 * u, 0, 0], h + [-0.17 * u, 0, 0]], [0.026 * u, 0.02 * u], 8, caps=True, up=(0, 0, 1), flat=1.3)
    grip = geo.tube([h, h + [0.02 * u, 0, -0.1 * u]], 0.018 * u, 6, caps=True)
    s.add('gun', geo.merge([body, grip]), '#3a3e46', bone='handR', kind='gloss')
    s.add('tip', geo.ellipsoid(h + [-0.18 * u, 0, 0], [0.02 * u, 0.02 * u, 0.02 * u], 8, 4), '#ffffff', bone='handR', kind='lamp')
    s.marks['muzzle'] = list(h + [-0.2 * u, 0, 0])
    helmet(s, closed)
    if not s.hero:
        for p in s.parts:
            if getattr(p, 'woven', False) and len(p.t) > 500: reduce(p, int(len(p.t) * 0.5))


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


def face(s, hair, col, eye='brown', scalp=None, brow=None, fitted=False, **kw):
    if hair: s.wear(hair, col=col, hair=True, alpha=kw.pop('alpha', 1.5 if hair.startswith('toigo') else 1.0), budget=kw.pop('budget', 2600 if s.hero else 1200), **kw)
    dark = '#%02x%02x%02x' % tuple(int(c * 255 * 0.8) for c in hexc(col))
    s.finish_skin('eyebrow010' if s.sex == 'female' else 'eyebrow009' if s.h > 1.6 else 'eyebrow006', brow or dark, eye, scalp or dark, fitted=fitted)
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


# ---------------------------------------------------------------- the Wiggin children
def ender_body(name, age, h): return person(name, 'male', age, h, weight=-0.3, chin__chin_width_decr=0.3, head__head_oval=0.4, eyes__X_eye_scale_incr=0.35)
ENDER_HAIR = ('short02', '#5a4030', 'grey')


@who
def enderhome():
    s = ender_body('enderhome', 6.5, 1.18); sweater(s, '#4a6a8a', '#4a4640', shoes='shoes06'); return face(s, *ENDER_HAIR)
@who
def enderkid():
    s = ender_body('enderkid', 7, 1.2); uniform(s); return face(s, *ENDER_HAIR)
@who
def ender():
    s = ender_body('ender', 10, 1.38); uniform(s); return face(s, *ENDER_HAIR)
@who
def enderciv():
    s = ender_body('enderciv', 10, 1.38); casual(s, 'male_casualsuit03', '#8a8478', '#3e4a5c'); return face(s, *ENDER_HAIR)
@who
def flashender():
    s = ender_body('flashender', 9, 1.32); flashsuit(s); return face(s, None, '#5a4030', 'grey')
@who
def val():
    s = person('val', 'female', 10, 1.4, head__head_oval=0.5, chin__chin_width_decr=0.3)
    sweater(s, '#a85a48', '#3a4258', shoes='shoes04'); return face(s, 'long01', '#8a6440', 'bluegreen')
@who
def peter():
    s = person('peter', 'male', 12, 1.52, chin__chin_prominent_incr=0.4, cheek__X_cheek_bones_incr=0.4)
    casual(s, 'male_casualsuit03', '#3a4a3e', '#2e3036'); return face(s, 'short04', '#1e1814', 'brown')


# ---------------------------------------------------------------- Battle School
KIDS = {  # name: sex, age, height, race, weight, hair, colour, eye, hero, extras
    'bean': ('male', 6.5, 1.12, 'c', -0.5, 'short01', '#3a2c22', 'brown', True, dict(head__head_scale_horiz_incr=0.3)),
    'alai': ('male', 9, 1.36, 'f', 0.0, 'short02', '#15110f', 'brown', True, {}),
    'petra': ('female', 11, 1.46, 'o', -0.1, 'short04', '#1c1612', 'brown', True, dict(chin__chin_prominent_incr=0.3)),
    'dink': ('male', 12, 1.54, 'c', -0.3, 'short03', '#b89a68', 'blue', True, {}),
    'bonzo': ('male', 12.5, 1.56, 'o', 0.0, 'short02', '#15110f', 'brown', True, dict(nose__nose_hump_incr=0.4, chin__chin_prominent_incr=0.5)),
    'bernard': ('male', 8, 1.3, 'c', 0.3, 'short04', '#8a6a48', 'blue', False, {}),
    'shen': ('male', 8.5, 1.3, 'a', -0.2, 'short01', '#15110f', 'brown', False, {}),
    'rose': ('male', 12, 1.5, 'c', 0.5, 'short02', '#2a201a', 'brown', False, dict(nose__nose_volume_incr=0.6)),
    'tom': ('male', 10, 1.42, 'c', 0.1, 'cortu_short_messy_hair', '#a0582a', 'green', False, {}),
    'carby': ('male', 12, 1.52, 'm', 0.1, 'short02', '#1a1410', 'brown', False, {}),
    'kid1': ('male', 9.5, 1.38, 'c', 0.0, 'short04', '#6a4a30', 'blue', False, {}),
    'kid2': ('male', 11, 1.48, 'a', 0.1, 'short02', '#15110f', 'brown', False, {}),
    'kid3': ('male', 11.5, 1.5, 'c', 0.3, 'short03', '#4a3424', 'brown', False, {}),
    'kid4': ('male', 10.5, 1.44, 'f', 0.0, 'short04', '#15110f', 'brown', False, {}),
}
for n, (sx, age, h, race, w, hair, col, eye, hero, kw) in KIDS.items():
    def mk(n=n, sx=sx, age=age, h=h, race=race, w=w, hair=hair, col=col, eye=eye, hero=hero, kw=kw):
        s = person(n, sx, age, h, race, w, hero=hero, **kw); uniform(s); return face(s, hair, col, eye)
    reg(n, mk)


def suited(name, sex, age, h, race, closed=False, hero=False):
    def mk():
        s = person(name, sex, age, h, race, hero=hero); flashsuit(s, closed)
        if closed:
            s.hidden[:] = True
            return s
        return face(s, None, '#2a201a', 'brown')
    reg(name, mk)


suited('flasha', 'male', 10, 1.4, 'f')
suited('flashb', 'male', 11, 1.48, 'c')
suited('flashc', 'female', 11, 1.46, 'o')
suited('flashd', 'male', 10, 1.4, 'a')
suited('soldier', 'male', 10, 1.4, 'c', closed=True)


# ---------------------------------------------------------------- Earth
@who
def stilson():
    s = person('stilson', 'male', 7.5, 1.28, weight=0.5, hero=False); casual(s, 'male_casualsuit01', '#7a3a30', '#3a4254', 0.5); return face(s, 'short01', '#a88a58', 'blue')
@who
def pupil():
    s = person('pupil', 'male', 7, 1.22, 'a', hero=False); casual(s, 'male_casualsuit03', '#5a7a4a', '#40444c'); return face(s, 'short02', '#15110f')
@who
def pupil2():
    s = person('pupil2', 'female', 7, 1.2, hero=False); sweater(s, '#c8a040', '#4a4a60'); return face(s, 'toigo_blunt_bob_with_bangs', '#6a4a30')
@who
def abra():
    s = person('abra', 'male', 11, 1.45, 'm', hero=False); sweater(s, '#6a7a50', '#5a4a3a', pants='cortu_cargo_pants', shoes='toigo_ankle_boots_male'); return face(s, 'short02', '#1a1410')
@who
def mom():
    s = person('mom', 'female', 38, 1.66, skin='young_caucasian_female2', hero=False, head__head_oval=0.5)
    sweater(s, '#7a8a6a', '#4a4440'); return face(s, 'toigo_curled_under_bob', '#7a5a3a', 'bluegreen')
@who
def dad():
    s = person('dad', 'male', 42, 1.8, hero=False); casual(s, 'male_casualsuit03', '#6a7484', '#3a3a40', shoes='shoes03'); return face(s, 'short02', '#3a2c22')
@who
def nurse():
    s = person('nurse', 'female', 30, 1.66, 'p', hero=False, mouth__mouth_angles_up=0.6)
    s.shell('top', upper(s, 0.1, 0.95, -0.01), '#7ab0b8', off=0.022, loose=12, drape=0.8); s.shell('legs', lower(s, 0.98), '#6a9aa4', off=0.016, loose=10)
    s.wear('shoes05', px=64, budget=300); return face(s, 'ponytail01', '#2a201a')
@who
def doctor():
    s = person('doctor', 'male', 46, 1.78, weight=-0.3, hero=False)
    s.shell('top', upper(s, 0.05, 1.0, 0.01), '#e4e6e8', off=0.022, loose=12, drape=0.8)
    s.skirt('tails', '#e4e6e8', length=0.5, flare=0.04, off=0.035, seg=28, rows=8, folds=6)
    s.shell('legs', lower(s, 1.0, -0.2), '#4a5464', off=0.012); s.wear('shoes03', px=64, budget=300)
    s.glasses('#303030'); return face(s, 'short04', '#5a5048')
@who
def teacher():
    s = person('teacher', 'female', 50, 1.64, weight=0.3, hero=False)
    s.wear('toigo_female_double-breasted_suit', col='#6a5a7a', keep=0.2, contrast=0.7); s.wear('shoes04', px=64, budget=300)
    s.glasses('#4a3028'); return face(s, 'toigo_inverted_bob', '#8a8078')


# ---------------------------------------------------------------- the Fleet
def graff_body(name): return person(name, 'male', 52, 1.8, weight=1.0, stomach__stomach_pregnant_incr=0.5, head__head_fat_incr=0.6, head__head_round=0.5)
def anderson_body(name): return person(name, 'male', 42, 1.82, weight=-0.5, head__head_rectangular=0.5, cheek__X_cheek_volume_decr=0.5)
@who
def graff():
    s = graff_body('graff'); officer(s, '#3e4a40'); return face(s, 'short02', '#6a625a', 'brownlight')
@who
def graffciv():
    s = graff_body('graffciv'); s.hero = False; casual(s, 'male_casualsuit05', '#8a7a60', '#4a4640', 0.6, 'shoes03'); return face(s, 'short02', '#6a625a', 'brownlight')
@who
def anderson():
    s = anderson_body('anderson'); officer(s, '#44505e'); return face(s, 'short04', '#4a3a2c', 'blue')
@who
def anderciv():
    s = anderson_body('anderciv'); s.hero = False; casual(s, 'male_casualsuit03', '#a8b0b8', '#6a6050', 0.5, 'shoes03'); return face(s, 'short04', '#5a4a3c', 'blue')


def brass(name, sex, age, h, race, w, col, hair, hc, trim='#c8a850', garment='toigo_male_double-breasted_suit', **kw):
    def mk():
        s = person(name, sex, age, h, race, w, hero=False, **kw); officer(s, col, trim, garment); return face(s, hair, hc)
    reg(name, mk)


brass('officer', 'male', 60, 1.84, 'c', 0.2, '#2e3440', 'short02', '#a8a8a8', chin__chin_width_incr=0.6, head__head_square=0.6)
brass('dap', 'male', 38, 1.82, 'm', 0.1, '#4e5a48', 'short02', '#15110f', '#a0a0a0', muscle=0.6)
brass('imbu', 'male', 36, 1.76, 'f', -0.2, '#50585e', 'short04', '#15110f', '#a0a0a0')
brass('pace', 'male', 56, 1.8, 'c', -0.2, '#5a2e2e', 'short02', '#8a847c', nose__nose_scale_vert_incr=0.5)
brass('cham', 'male', 56, 1.74, 'i', 0.1, '#26344e', 'short02', '#6a6662')
brass('analyst', 'female', 40, 1.68, 'a', 0.0, '#3a3e48', 'toigo_blunt_bob', '#1a1410', '#a0a0a0', 'toigo_female_double-breasted_suit')


@who
def mazer():
    s = person('mazer', 'male', 64, 1.72, 'p', weight=-0.4, muscle=0.3, skin='old_asian_male', cheek__X_cheek_bones_incr=0.6, chin__chin_width_incr=0.4, eyes__X_eye_scale_incr=0.4, eyes__X_eye_height2_incr=0.5)
    s.paint += [grade((0.93, 0.9, 0.88), 0.82), stubble('#5e5a56', 0.14)]
    s.wear('male_casualsuit05', top='#3a3630', bottom='#2c2a27', contrast=0.3); boots(s, '#2a2420')
    return face(s, 'short02', '#8e8c88', 'brown', scalp='#5e544c', brow='#4e4a46', fitted=True, contrast=0.7)


# ---------------------------------------------------------------- later years
@who
def andrew():
    s = person('andrew', 'male', 28, 1.8, weight=-0.4, chin__chin_width_decr=0.3, head__head_oval=0.4)
    casual(s, 'male_casualsuit05', '#5a5048', '#3a3632', 0.6, 'toigo_ankle_boots_male'); return face(s, 'short02', '#5a4030', 'grey')
@who
def vala():
    s = person('vala', 'female', 30, 1.68, skin='young_caucasian_female2', head__head_oval=0.5)
    sweater(s, '#8a5a48', '#3e4048', shoes='toigo_ankle_boots_female'); return face(s, 'long01', '#7a5a3a', 'bluegreen')


# ---------------------------------------------------------------- the mind game
@who
def mouse():
    """Ender's figure in the mind game: a child in a hooded mouse costume."""
    s = ender_body('mouse', 8, 1.2); s.hero = False
    onepiece(s, 'knit', 0.026, mottle('#8a8490', '#7a7480', 14), feet=True)
    k = s.hs; c, R = helmet(s, kind='knit', tex='#857f8a', grow=(1.25, 1.18, 1.16), hood=True)
    for sg in (1, -1):
        e = c + np.array([sg * 0.85, 1.0, -0.1]) * R
        s.add('ear', geo.ellipsoid(e, [0.05 * k, 0.05 * k, 0.012 * k], 14, 8), '#857f8a', bone='head', kind='knit')
        s.add('earin', geo.ellipsoid(e + [0, 0, 0.008 * k], [0.035 * k, 0.035 * k, 0.008 * k], 12, 6), '#c89aa0', bone='head')
    h = s.J['hips']; tail = geo.spline([h + [0, 0, -0.1], h + [0, -0.15, -0.25], h + [0.1, -0.3, -0.4], h + [0.2, -0.25, -0.55]], 12)
    s.add('tail', geo.tube(tail, np.linspace(0.015, 0.005, 12), 6), '#b89aa0', bone='hips')
    return face(s, None, '#5a4030', 'grey')


@who
def giant():
    s = person('giant', 'male', 55, 1.9, weight=1.0, muscle=0.6, nose__nose_volume_incr=1.0, nose__nose_scale_horiz_incr=0.8, chin__chin_width_incr=1.0, head__head_square=0.8, stomach__stomach_pregnant_incr=0.6)
    s.paint.append(grade((1.0, 0.9, 0.85), 1.1))
    s.wear('rehmanpolanski_viking_tunic', col='#7a5a3a', contrast=0.8); s.wear('rehmanpolanski_viking_pants', col='#4a4034', px=256)
    s.wear('rehmanpolanski_viking_boots', px=128, budget=600)
    s.paint.append(stubble('#5a3c26', 0.95, 0.01))
    return face(s, 'cortu_short_messy_hair', '#6a4a30', 'brown')


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(CAST)
    for n in names: CAST[n]().build(pv)
