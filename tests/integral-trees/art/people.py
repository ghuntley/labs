"""The people of the Smoke Ring: long-limbed tree folk, longer jungle giants and Earth-built 'dwarfs'.
blender -b --python people.py -- [names] [preview]"""
import os, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import *


def stretch(k):
    """k=0 Earth build, k=1 tree folk, k=1.6 jungle giants."""
    if k <= 0: return None
    L = lambda a: 1 + a * k; T = 1 - 0.06 * k
    S = {'hips': (T, L(0.05), T), 'spine': (T, L(0.12), T), 'chest': (T, L(0.12), T), 'upperChest': (T, L(0.1), T), 'neck': (T, L(0.3), T), 'head': (0.97, L(0.07), 0.98)}
    for s in 'LR':
        S['shoulder' + s] = (T, L(0.1), T)
        S['upperArm' + s] = (L(0.22), T, T); S['foreArm' + s] = (L(0.28), T, T); S['hand' + s] = (L(0.15), 0.95, 0.95)
        for f in ('thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2'): S[f + s] = (L(0.45), 0.9, 0.9)
        S['thigh' + s] = (T, L(0.22), T); S['shin' + s] = (T, L(0.28), T); S['foot' + s] = (1, 1, L(0.2)); S['toe' + s] = (1.1, 1, L(1.3))
    return S


def mottle(a, b=None, f=9, seed=0):
    a = hexc(a); b = hexc(b) if b else a * 0.7
    return lambda v: a + (b - a) * np.clip(geo.noise3(v * f, seed) * 0.8 + 0.5, 0, 1)[:, None]


def banded(s, a, b, f=9, seed=0, trim=None):
    base = mottle(a, None, f, seed); t = hexc(b); J = s.J
    def col(v):
        c = base(v)
        belt = np.abs(v[:, 1] - (J['spine'][1] - 0.02 * s.u)) < 0.025 * s.u
        sash = np.abs((v[:, 0] * 0.9 + (v[:, 1] - J['chest'][1])) ) < 0.022 * s.u
        m = (belt | (sash & (np.abs(v[:, 0]) < J['upperArmL'][0]) & (v[:, 1] > J['spine'][1]))) if trim != 'belt' else belt
        if trim == 'chest': m = belt | (np.abs(v[:, 1] - J['upperChest'][1]) < 0.03 * s.u) & (np.abs(v[:, 0]) < J['upperArmL'][0])
        c[m] = t; return c
    return col


def upper(s, hem=0.08, sleeve=1.0, neck=0.0):
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (c[:, 1] > J['hips'][1] - hem * s.u) & (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] + neck * s.u) & (gw('head')[T].mean(1) < 0.2)


def lower(s, length=1.0):
    J = s.J; y1 = J['thighL'][1] + (J['footL'][1] - J['thighL'][1]) * length
    return lambda c, T: (c[:, 1] < J['spine'][1]) & (c[:, 1] > y1) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.05)


def ring(s, y, off, thick, col, kind='cloth', bone=None):
    body = s.v[B.b.groups['helper-tights']]; body = body[gw(*ARMS, *HANDS)[B.b.groups['helper-tights']] < 0.3]
    m = body[np.abs(body[:, 1] - y) < 0.03 * s.u]; cz = m[:, 2].mean(); rx = np.abs(m[:, 0]).max() + off; rz = np.ptp(m[:, 2]) / 2 + off; cz = (m[:, 2].max() + m[:, 2].min()) / 2
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    P = np.stack([np.sin(a) * rx, np.full_like(a, y), cz + np.cos(a) * rz], 1)
    return s.add('belt', geo.tube(P, thick, 6, closed=True, flat=1.6), col, bone=bone, kind=kind, allow=TORSO)


def baldric(s, col):
    J = s.J; u = s.u; c0 = J['chest'][1]
    s.shell('baldric', lambda c, T: (np.abs(c[:, 0] * 1.1 - (c[:, 1] - c0)) < 0.03 * u) & (c[:, 1] > J['spine'][1]) & (np.abs(c[:, 0]) < J['upperArmL'][0] * 0.9), col, off=0.03, loose=3, hide=False)
    y = J['spine'][1] - 0.06 * u
    s.add('pouch', geo.ellipsoid([0.15 * u, y, 0.04 * u], np.array([0.04, 0.06, 0.06]) * u, 8, 6), '#6a4a30', bone='hips')


def back_z(s, y):
    body = s.v[B.b.groups['helper-tights']]; m = body[(np.abs(body[:, 1] - y) < 0.04) & (np.abs(body[:, 0]) < 0.05)]; return m[:, 2].min(), m[:, 2].max()


def pack(s, col='#6a5038', big=1.0):
    y = s.J['chest'][1] + 0.05 * s.u; z = back_z(s, y)[0]; u = s.u * big
    s.add('pack', geo.ellipsoid([0, y, z - 0.07 * u], [0.13 * u, 0.17 * u, 0.09 * u], 12, 8), col, bone='chest')
    s.add('roll', geo.tube([[-0.16 * u, y + 0.18 * u, z - 0.07 * u], [0.16 * u, y + 0.18 * u, z - 0.07 * u]], 0.05 * u, 8, caps=True), '#8a7a60', bone='upperChest')


def quiver(s):
    y = s.J['chest'][1] + 0.05 * s.u; z = back_z(s, y)[0] - 0.05 * s.u; u = s.u
    a, b = np.array([0.1 * u, y - 0.22 * u, z]), np.array([-0.12 * u, y + 0.22 * u, z])
    s.add('quiver', geo.tube([a, b], [0.035 * u, 0.05 * u], 8, caps=True), '#5a3a24', bone='chest')
    d = norm(b - a)
    s.add('fletch', geo.merge([geo.tube([b + d * 0.02 + o, b + d * 0.12 * u + o * 1.5], 0.014 * u, 4, caps=True) for o in (np.array([0.02, 0, 0]), np.array([-0.02, 0, 0.01]), np.array([0, 0, -0.02]))]), '#d8c040', bone='chest')


def pads(s, col, kind='gloss'):
    for sd, g in (('L', 1), ('R', -1)):
        c = s.J['upperArm' + sd] + np.array([0.02 * g, 0.03, 0]) * s.u
        s.add('pad' + sd, geo.ellipsoid(c, np.array([0.085, 0.05, 0.08]) * s.u, 10, 6), col, bone='upperArm' + sd, kind=kind)


def poncho(s, col, length=0.5):
    """A loose cape over the shoulders."""
    J = s.J; u = s.u; y0 = J['neck'][1] + 0.01; y1 = y0 - length * u
    a = np.linspace(0, 2 * np.pi, 33); f = np.linspace(0, 1, 9)
    A, F = np.meshgrid(a, f, indexing='ij')
    sh = J['upperArmL'][0] + 0.06 * u
    rx = 0.08 * u + (sh - 0.08 * u) * np.minimum(1, F * 4) ** 0.6 + 0.06 * u * F
    rz = 0.08 * u + 0.13 * u * np.minimum(1, F * 3) ** 0.6 + 0.05 * u * F
    fold = 1 + 0.06 * np.sin(A * 9) * F
    drop = F * (y0 - y1) * (0.85 + 0.15 * np.cos(A * 2))
    P = np.stack([np.sin(A) * rx * fold, y0 - drop - 0.03 * u * np.minimum(1, F * 3), J['neck'][2] + 0.02 * u + np.cos(A) * rz * fold], -1)
    v, t, _ = geo.grid(P); t = geo.outward(v, t, [0, (y0 + y1) / 2, J['neck'][2]])
    W = s.near_w(v, allow=TORSO)
    s.clothe('poncho', v, t, W, col)


def scar(s):
    def f(s, img, pm, cov):
        k = s.hs; c = s.eyeL + np.array([0.01, -0.035, 0.02]) * k; d = norm(np.array([0.5, 1, 0]))
        q = pm - c; al = q @ d; perp = np.linalg.norm((q - al[..., None] * d) * [1, 1, 0.3], axis=-1)
        m = np.exp(-(perp / (0.0025 * k)) ** 2) * (np.abs(al) < 0.03 * k) * cov * 0.6
        img[..., :3] = img[..., :3] * (1 - m[..., None]) + hexc('#c89a90') * m[..., None]; return img
    s.paint.append(f)


def freckles(s):
    def f(s, img, pm, cov):
        rng = np.random.default_rng(3); dots = ndimage.gaussian_filter((rng.random(cov.shape) > 0.95).astype(float), 1.2) * 6
        m = np.clip(dots, 0, 1) * cov * 0.5; img[..., :3] *= 1 - m[..., None] * np.array([0.25, 0.45, 0.55]); return img
    s.paint.append(f)


SKIN = {'c': ('caucasian', (1, 0, 0)), 'a': ('asian', (0.2, 0.8, 0)), 'f': ('african', (0.1, 0, 0.9)), 'm': ('caucasian', (0.5, 0.3, 0.2))}


def person(name, sex, age, skin, hair, hcol, top, legs='#4a3a30', k=1.0, h=None, hero=False, w=-0.5, mu=0.0, sleeve=0.6, leglen=0.8, outfit='tunic', trim='#5a3c28',
           beard=None, eye='brown', face=None, extra=(), streak=None, missing=()):
    seed = zlib.crc32(name.encode()); r = np.random.default_rng(seed)
    sx = 'male' if sex == 'm' else 'female'
    ages = {'young': 1.0} if age < 0.2 else {'child': 0.8, 'young': 0.2} if age < 0 else {'young': 1 - age, 'old': age} if age < 1 else {'old': 1.0}
    if age < 0: ages = {'child': 0.85, 'young': 0.15}
    sk, race = SKIN[skin]
    tex = f"{'young' if age < 0.25 else 'middleage' if age < 0.7 else 'old'}_{sk}_{sx}"
    shape = macro(sx, ages, race, w, mu)
    for t in ('nose/nose-scale-vert', 'nose/nose-hump', 'chin/chin-width', 'chin/chin-prominent', 'cheek/*-cheek-bones', 'nose/nose-scale-horiz', 'chin/chin-height'):
        v = r.uniform(-0.6, 0.6); shape[f"{t}-{'incr' if v > 0 else 'decr'}"] = abs(v)
    shape['head/head-' + r.choice(['oval', 'rectangular', 'diamond', 'round', 'square'])] = 0.5
    if k > 0: shape['cheek/*-cheek-volume-decr'] = 0.4 * k
    shape.update(face or {})
    h = h or (1.75 if k == 0 else 2.3 + (k - 1) * 0.8) * (1 if sex == 'm' else 0.96)
    s = Person(name, shape, h, tex, hero=hero, expr=True if hero else False if name in ('carther', 'carther2', 'navy2', 'squad') else ('blink', 'talk'), stretch=stretch(k))
    J = s.J; u = s.u
    s.bare = (gw(*ARMS, *side('shin'), *FEET)[:NB] > 0.3)
    cloth = mottle(top, None, 8, seed % 97)
    if outfit in ('tunic', 'vest', 'smock', 'jumper', 'robe'):
        sl = 0.12 if outfit == 'vest' else sleeve
        hem = -0.12 if outfit == 'jumper' else 0.1
        s.shell('top', upper(s, hem, sl), banded(s, top, trim, 8, seed % 97, 'chest' if outfit == 'jumper' else 'belt'), off=0.016 if outfit == 'vest' else 0.012, loose=8, drape=0.5, kind='satin' if outfit == 'jumper' else 'cloth')
        if outfit in ('tunic', 'smock', 'robe'):
            s.skirt('tails', cloth, length={'tunic': 0.32, 'smock': 0.3, 'robe': 0.85}[outfit], flare=0.05, off=0.025, seg=28, rows=7, folds=8, amp=0.012)
        if outfit == 'jumper':
            s.shell('mid', lambda c, T: (c[:, 1] > J['hips'][1] - 0.05) & (c[:, 1] < J['chest'][1]) & (np.abs(c[:, 0]) < J['upperArmL'][0]), '#8a8478', off=0.004, kind='knit')
        s.shell('legs', lower(s, leglen), mottle(legs, None, 8, 3), off=0.008, loose=6)
        ring(s, J['spine'][1] - 0.02 * u, 0.03 * u, 0.012 * u, trim)
        if outfit in ('tunic', 'vest'):
            # bracers, shin wraps and a baldric give the silhouette some weight
            lea = mottle('#5a4030', '#3e2c20', 20, 1)
            x0, x1 = J['foreArmL'][0], J['handL'][0]
            s.shell('bracer', lambda c, T: (np.abs(c[:, 0]) > x0 + (x1 - x0) * 0.45) & (np.abs(c[:, 0]) < x1 - 0.01), lea, off=0.012, loose=4)
            y0, y1 = J['footL'][1], J['shinL'][1]
            s.shell('wraps', lambda c, T: (c[:, 1] > y0 + 0.02) & (c[:, 1] < y0 + (y1 - y0) * 0.6), mottle('#7a6a50', '#5a4a38', 25, 2), off=0.014, loose=4)
            baldric(s, '#4a3222')
            if outfit == 'vest': s.shell('under', upper(s, 0.1, 0.75), mottle('#8a8468', None, 8, 5), off=0.006, loose=6)
    elif outfit == 'suit':
        s.shell('suit', lambda c, T: (c[:, 1] < J['neck'][1]) & (np.abs(c[:, 0]) < J['handL'][0] - 0.01) & (c[:, 1] > J['footL'][1]), banded(s, top, trim, 8, 1, 'chest'), off=0.01, loose=8, drape=0.4)
        ring(s, J['spine'][1] - 0.02 * u, 0.022 * u, 0.014 * u, '#3a2a20')
    elif outfit == 'poncho':
        s.shell('top', upper(s, 0.1, 0.3), cloth, off=0.01, loose=8)
        s.shell('legs', lower(s, leglen), mottle(legs, None, 8, 3), off=0.008, loose=6)
        poncho(s, cloth, 0.75)
    if 'pack' in extra: pack(s)
    if 'bigpack' in extra: pack(s, '#7a6040', 1.35)
    if 'quiver' in extra: quiver(s)
    if 'pads' in extra: pads(s, trim)
    if 'scarf' in extra: s.scarf(swatch('plain', hexc(trim), size=64), r=0.075, thick=0.022, tails=False)
    if 'hood' in extra: poncho(s, mottle(trim), 0.3)
    if 'pockets' in extra:
        y = J['chest'][1]; z = back_z(s, y)[1]
        s.add('pockets', geo.merge([geo.ellipsoid([x * u, y + dy * u, z + 0.012 * u], np.array([0.035, 0.04, 0.02]) * u, 8, 6) for x in (-0.07, 0.07) for dy in (-0.08, 0.04)]), trim, allow=TORSO)
    if 'scar' in extra: scar(s)
    if 'freckles' in extra: freckles(s)
    if 'boots' in extra: s.boots('#2a2420', 0.5, 'cloth')
    if hair:
        rec = None
        if streak:
            def rec(img, a=hexc(hcol), b=hexc(streak)):
                o = tint(img, a, 1.0, img[..., 3] > 0.3); n = img.shape[0]; x = np.arange(n)[None, :] / n
                m = (np.sin(x * 40 + np.sin(np.arange(n)[:, None] / n * 9) * 2) > 0.75)
                return np.where(m[..., None], tint(img, b, 1.0, img[..., 3] > 0.3), o)
        s.wear(hair, col=None if rec else hcol, recolor=rec, hair=True, alpha=1.5, budget=2600 if hero else 1400)
    if beard: s.beard(beard, '#%02x%02x%02x' % tuple((hexc(beard) * 0.7 * 255).astype(int)), 0.06 if 'longbeard' in extra else 0.025)
    dark = '#%02x%02x%02x' % tuple((hexc(hcol) * 0.75 * 255).astype(int))
    s.finish_skin('eyebrow009' if sex == 'm' else 'eyebrow010', dark, eye, hcol)
    if missing:
        gone = [BI[b + sd] for sd, bs in missing for b in bs]
        for sd, bs in missing:
            c = J[bs[0] + sd]; s.add('cap', geo.ellipsoid(c + [0, -0.03 * u, 0], np.array([0.09, 0.08, 0.1]) * u * (1 if bs[0] == 'thigh' else 0.7), 10, 8), legs, bone='hips' if bs[0] == 'thigh' else 'thigh' + sd)
        def trimf(p):
            if p.name == 'cap': return
            g = p.W[:, gone].sum(1); p.t = p.t[~(g[p.t] > 0.5).any(1)]
        s.trim = trimf
    return s


Q = '#a8322c'  # Quinn scarlet
PURPLE, NAVY, GREEN, RED = '#5e3a78', '#4f8fc8', '#3f6a34', '#b03a30'
LEG = ('thigh', 'shin', 'foot', 'toe'); SHIN = ('shin', 'foot', 'toe')
C = {
    'gavving': lambda n: person(n, 'm', 0, 'c', 'short02', '#c8a050', Q, '#5a4636', h=2.1, hero=True, eye='blue', extra=('pack',), face={'cheek/*-cheek-volume-incr': 0.3}),
    'grad': lambda n: person(n, 'm', 0, 'c', 'short04', '#d8b868', '#8a3a2a', '#4a4a3a', h=2.25, hero=True, eye='green', extra=('bigpack',), trim='#c8a860'),
    'clave': lambda n: person(n, 'm', 0.15, 'm', 'short02', '#3a2a1e', '#7a2420', '#3e3028', h=2.5, hero=True, w=-0.1, mu=0.7, sleeve=0.3, beard='#3a2a1e', extra=('pads', 'quiver'), trim='#6a4a30'),
    'minya': lambda n: person(n, 'f', 0.05, 'c', 'short01', '#1c1818', PURPLE, '#3e2a50', h=2.2, hero=True, outfit='suit', trim='#8a6aa0', eye='grey', extra=('scar', 'pockets', 'quiver'), face={'chin/chin-triangle': 1.0, 'chin/chin-width-decr': 0.8}),
    'merril': lambda n: person(n, 'f', 0.45, 'm', 'elvs_unkempt_french_braid', '#4a3a30', '#8a4a2a', '#5a4030', h=2.3, hero=True, w=-0.1, mu=0.9, sleeve=0.2, missing=(('L', LEG), ('R', LEG))),
    'alfin': lambda n: person(n, 'm', 0.7, 'c', 'short03', '#8a8680', '#6a5a3a', '#4a4030', h=2.2, hero=True, w=-0.9, beard='#8a8680', face={'nose/nose-hump-incr': 0.8}),
    'lawri': lambda n: person(n, 'f', 0, 'c', 'long01', '#e0c070', '#d8c8a0', '#7a5a8a', h=2.2, hero=True, outfit='smock', trim='#c08030', eye='blue', sleeve=0.5, leglen=0.9),
    'klance': lambda n: person(n, 'm', 0.75, 'c', 'short02', '#e8e8e8', '#e4e0d8', '#6a7a9a', h=2.3, hero=True, outfit='smock', trim='#a0a0a8', sleeve=0.8, face={'nose/nose-curve-convex': 1.0, 'nose/nose-scale-vert-incr': 0.6}),
    'kara': lambda n: person(n, 'f', 0.45, 'f', 'afro01', '#1a1614', GREEN, '#2e4a2a', k=1.6, hero=True, outfit='vest', streak='#e0e0e0', trim='#c8b070', extra=('pads',), leglen=0.95),
    'anthon': lambda n: person(n, 'm', 0.2, 'a', 'short04', '#1e1a18', '#4a6a2a', '#34482a', k=1.6, hero=True, outfit='vest', mu=0.5, extra=('pads', 'quiver'), trim='#8a6a30', leglen=0.95),
    'harp': lambda n: person(n, 'm', 0.2, 'c', 'short02', '#c8a050', '#9a5a2a', '#5a4636', k=0, h=1.8, w=0.3, mu=0.6, beard='#c8a050', extra=('longbeard', 'boots')),
    'laython': lambda n: person(n, 'm', 0, 'f', 'short01', '#151212', '#c02828', '#4a3028', h=2.4, extra=('quiver',)),
    'scientist': lambda n: person(n, 'm', 0.9, 'c', 'short03', '#b0b0b0', '#8ab0d8', '#8ab0d8', h=2.25, outfit='jumper', trim='#e0e0e0', leglen=0.6, sleeve=0.7),
    'chairman': lambda n: person(n, 'm', 0.5, 'f', 'short04', '#2a2624', '#5a1e24', '#3a2a28', h=2.4, w=0.1, outfit='robe', trim='#b08a40', sleeve=1, extra=('hood',)),
    'mayrin': lambda n: person(n, 'f', 0.4, 'f', 'rehmanpolanski_hair_bun_brown', '#1a1614', '#7a2a40', '#3a2a28', h=2.25, w=0.3, outfit='robe', trim='#b08a40', sleeve=0.8),
    'jayan': lambda n: person(n, 'f', 0, 'c', 'braid01', '#2a1e1a', '#b04a3a', '#5a4636', h=2.15, extra=('pack',)),
    'jinny': lambda n: person(n, 'f', 0, 'c', 'ponytail01', '#2a1e1a', '#b86a3a', '#5a4636', h=2.15, extra=('pack',)),
    'jiovan': lambda n: person(n, 'm', 0.4, 'm', 'short01', '#3a3028', '#6a3a2a', '#3e3428', h=2.3, mu=0.4, beard='#3a3028', missing=(('R', SHIN),), extra=('pack',)),
    'glory': lambda n: person(n, 'f', 0.5, 'c', 'bob02', '#7a6450', '#a06a5a', '#6a5a48', h=2.15, w=0.2, sleeve=0.8),
    'king': lambda n: person(n, 'm', -1, 'c', 'short02', '#6a4a30', Q, '#5a4636', k=0.6, h=1.4, w=0),
    'sal': lambda n: person(n, 'f', 0.4, 'c', 'short02', '#a83a1a', PURPLE, '#3e2a50', h=2.3, w=0.3, mu=0.8, outfit='suit', trim='#8a6aa0', extra=('pockets', 'quiver')),
    'smitta': lambda n: person(n, 'f', 0.3, 'a', 'short04', '#2a2420', '#6a4a80', '#3e2a50', h=2.25, outfit='suit', trim='#8a6aa0', extra=('pockets',)),
    'thanya': lambda n: person(n, 'f', 0.3, 'f', 'braid01', '#1a1614', '#54386e', '#3e2a50', h=2.25, outfit='suit', trim='#a080b0', extra=('pockets', 'quiver')),
    'squad': lambda n: person(n, 'f', 0.1, 'm', 'ponytail01', '#4a3020', PURPLE, '#3e2a50', h=2.2, outfit='suit', trim='#8a6aa0', extra=('quiver',)),
    'debby': lambda n: person(n, 'f', 0, 'c', 'o4saken_long01', '#6a4a30', GREEN, '#2e4a2a', k=1.6, outfit='vest', leglen=0.95),
    'ilsa': lambda n: person(n, 'f', 0.15, 'c', 'short04', '#c8b080', '#4a7040', '#2e4a2a', k=1.6, outfit='vest', leglen=0.95),
    'lizeth': lambda n: person(n, 'f', 0.05, 'c', 'short04', '#b04a20', '#3a6038', '#2e4a2a', k=1.6, outfit='vest', leglen=0.95, extra=('quiver',)),
    'carther': lambda n: person(n, 'm', 0.1, 'f', 'short04', '#1a1614', GREEN, '#2e4a2a', k=1.6, outfit='vest', leglen=0.95, extra=('pads',), trim='#7a6a30'),
    'carther2': lambda n: person(n, 'f', 0.1, 'm', 'short01', '#2a2018', '#557a30', '#34482a', k=1.6, outfit='vest', leglen=0.95, extra=('pads',), trim='#a08a40'),
    'navy': lambda n: person(n, 'm', 0.1, 'c', 'short04', '#4a3424', NAVY, '#3a6a9a', h=2.3, outfit='suit', trim='#e0e8f0', extra=('pads',)),
    'navy2': lambda n: person(n, 'm', 0.2, 'a', 'short01', '#1a1614', '#3f7ab8', '#345e8a', h=2.3, outfit='suit', trim='#e0e8f0', mu=0.5, w=0.1, extra=('pads', 'quiver')),
    'patry': lambda n: person(n, 'm', 0.3, 'c', 'short02', '#2a2018', '#2f5f98', '#2a4a70', h=2.4, outfit='suit', trim='#d0b050', beard='#2a2018', extra=('pads', 'hood'), mu=0.5),
    'pilot': lambda n: person(n, 'm', 0.15, 'm', 'short02', '#3a2a20', '#6aa0d0', '#3a6a9a', h=2.3, outfit='suit', trim='#e0e8f0'),
    'guard': lambda n: person(n, 'm', 0.3, 'c', 'short03', '#7a5a3a', NAVY, '#3a6a9a', h=2.35, w=0.4, outfit='poncho'),
    'horse': lambda n: person(n, 'm', 0.8, 'c', None, '#8a7a70', RED, '#7a3a30', h=2.05, w=0.1, mu=0.6, outfit='poncho', extra=('freckles',)),
    'dloris': lambda n: person(n, 'f', 0.8, 'm', 'long01', '#d8d8d8', '#8a2a2a', '#6a2a2a', k=1.5, w=-1, outfit='poncho'),
    'heln': lambda n: person(n, 'f', 0.45, 'a', 'short01', '#3a3430', RED, '#7a3a30', k=1.5, outfit='poncho'),
    'red1': lambda n: person(n, 'f', 0.05, 'c', 'short01', '#1c1818', RED, '#7a3a30', h=2.2, outfit='poncho', extra=('scar',), face={'chin/chin-triangle': 1.0, 'chin/chin-width-decr': 0.8}),
    'red2': lambda n: person(n, 'f', 0, 'c', 'braid01', '#2a1e1a', RED, '#7a3a30', h=2.15, outfit='poncho'),
    'red4': lambda n: person(n, 'm', 0.7, 'c', 'short03', '#8a8680', RED, '#7a3a30', h=2.2, w=-0.9, outfit='poncho'),
    'red5': lambda n: person(n, 'f', 0.15, 'c', 'short04', '#c8b080', RED, '#7a3a30', k=1.6, outfit='poncho'),
    'kendy': lambda n: person(n, 'm', 0.45, 'c', 'short02', '#4a3424', '#3a4a5a', '#2a3440', k=0, h=1.8, hero=True, w=0.3, mu=0.8, outfit='suit', trim='#c0c8d0', extra=('boots',), face={'chin/chin-width-incr': 1.0, 'cheek/*-cheek-bones-incr': 1.0}),
}


def silver(name='silver'):
    """Mark in the ancient pressure armour."""
    s = Person(name, macro('male', {'young': 1.0}, weight=0.6, muscle=0.8), 1.85, 'young_caucasian_male', hero=False, expr=False)
    J = s.J; u = s.u
    def plate(v):
        c = np.tile(hexc('#b8bec6'), (len(v), 1))
        for b in ('foreArmL', 'foreArmR', 'shinL', 'shinR', 'spine'): c[np.linalg.norm(v - J[b], axis=1) < 0.07] = hexc('#4a5058')
        return c
    s.shell('suit', lambda c, T: c[:, 1] < J['neck'][1] + 0.02, plate, off=0.03, loose=10, kind='metal', drape=0.8)
    s.shell('gloves', lambda c, T: gw(*HANDS)[T].mean(1) > 0.3, '#6a7078', off=0.012, kind='metal')
    hc = s.headc + [0, -0.02, 0.01]
    s.add('helm', geo.ellipsoid(hc, [0.15, 0.17, 0.17], 20, 14), '#c8ced6', bone='head', kind='metal')
    s.add('visor', geo.ellipsoid(hc + [0, 0.01, 0.1], [0.11, 0.07, 0.09], 16, 10), '#e0a040', bone='head', kind='lens')
    s.add('collar', geo.tube(np.stack([np.sin(a := np.linspace(0, 6.283, 20, endpoint=False)) * 0.13, np.full(20, hc[1] - 0.15), hc[2] + np.cos(a) * 0.13], 1), 0.035, 8, closed=True), '#707880', bone='upperChest', kind='metal')
    y = J['chest'][1] + 0.08; z0, z1 = back_z(s, y)
    s.add('chestplate', geo.ellipsoid([0, y, z1 + 0.01], [0.17, 0.16, 0.08], 14, 10), '#c8ced6', bone='upperChest', kind='metal')
    s.add('lamp', geo.ellipsoid([0.06, y + 0.03, z1 + 0.085], [0.025, 0.025, 0.01], 8, 6), '#60c0ff', bone='upperChest', kind='glow')
    s.add('life', geo.ellipsoid([0, y, z0 - 0.1], [0.18, 0.24, 0.1], 12, 10), '#a0a8b0', bone='chest', kind='metal')
    for g in (1, -1): s.add('jet', geo.tube([[g * 0.1, y - 0.15, z0 - 0.12], [g * 0.1, y - 0.32, z0 - 0.12]], [0.03, 0.05], 8, caps=True), '#40444a', bone='chest', kind='metal')
    for sd, g in (('L', 1), ('R', -1)):
        s.add('pad', geo.ellipsoid(J['upperArm' + sd] + [0.03 * g, 0.04, 0], [0.12, 0.09, 0.12], 12, 8), '#c8ced6', bone='upperArm' + sd, kind='metal')
        s.add('knee', geo.ellipsoid(J['shin' + sd] + [0, 0, 0.07], [0.07, 0.08, 0.05], 10, 6), '#c8ced6', bone='shin' + sd, kind='metal')
        s.add('boot', geo.ellipsoid(J['foot' + sd] + [0, -0.02, 0.06], [0.08, 0.08, 0.16], 10, 8), '#808890', bone='foot' + sd, kind='metal')
    s.hidden[:] = True
    s.trim = lambda p: None
    return s


C['silver'] = silver
if __name__ == '__main__':
    a = args(); pv = 'preview' in a; names = [x for x in a if x != 'preview'] or list(C)
    for n in names:
        try: C[n](n).build(pv)
        except Exception:
            import traceback; traceback.print_exc(); print('FAILED', n)
