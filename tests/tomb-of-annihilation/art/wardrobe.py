"""A modular wardrobe for every person in the game. Three body frames share one set of garments,
hair and features; the game assembles and dyes each character from them at load time.
blender -b --python wardrobe.py -- [frames] [preview]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import *
import cast
from sdf import Sculpt

KIND.update(fur=11, stone=12, wing=13, flesh=14, scale=15, hide=16, mail=17, bone=18, two=19)
SLOT = dict(none=0, skin=1, hair=2, a=3, b=4, c=5, leather=6, metal=7, eye=8)


def blend(*specs):
    out = {}
    for w, s in specs:
        for k, v in s.items(): out[k] = out.get(k, 0) + w * v
    return out


R3 = (0.34, 0.33, 0.33)
FRAMES = {
    'fa': (macro('female', race=R3, muscle=0.35), 1.70, 'young_caucasian_female', 'eyebrow010'),
    'fb': (blend((0.5, macro('female', race=R3, muscle=0.4)), (0.5, macro('male', race=R3, muscle=0.3))), 1.75, 'young_caucasian_female2', 'eyebrow001'),
    'fc': (macro('male', race=R3, muscle=0.5), 1.80, 'young_caucasian_male', 'eyebrow001'),
}
# static face shapes mixed in when a character is assembled
SHAPES = {
    'elf': {'ears/*-ear-shape-pointed': 1.0, 'ears/*-ear-scale-vert-incr': 0.8, 'ears/*-ear-trans-up': 0.3},
    'broad': {'chin/chin-width-incr': 1.0, 'chin/chin-prominent-incr': 0.6, 'nose/nose-scale-horiz-incr': 0.6, 'head/head-square': 0.6},
    'fine': {'chin/chin-width-decr': 0.8, 'nose/nose-scale-horiz-decr': 0.6, 'cheek/*-cheek-bones-incr': 0.8, 'head/head-oval': 0.6},
    'aged': {'head/head-age-incr': 1.0, 'eyes/*-eye-bag-incr': 1.0, 'mouth/mouth-laugh-lines-in': 1.0, 'cheek/*-cheek-volume-decr': 0.8, 'nose/nose-scale-vert-incr': 0.5, 'nose/nose-hump-incr': 0.6},
    'full': {'head/head-round': 0.8, 'head/head-fat-incr': 0.6, 'mouth/mouth-upperlip-volume-incr': 0.7, 'mouth/mouth-lowerlip-volume-incr': 0.7, 'nose/nose-flaring-incr': 0.7},
    'long': {'ears/*-ear-scale-incr': 1.6, 'ears/*-ear-shape-pointed': 1.0, 'ears/*-ear-wing-incr': 1.0, 'nose/nose-scale-vert-incr': 1.2, 'nose/nose-scale-depth-incr': 1.2, 'nose/nose-point-down': 0.8},
}


def grey(img, level=0.62, contrast=1.0, keep=0.0):
    """Neutral detail for dyeing in the game."""
    L = lum(img[..., :3]); m = img[..., 3] > 0.3
    mean = max(L[m].mean() if m.any() else 0.5, 0.03)
    d = np.clip(level * np.clip(1 + (L / mean - 1) * contrast, 0.25, 1.5), 0.05, 1)[..., None]
    out = img.copy(); out[..., :3] = np.clip(d * (1 - keep) + img[..., :3] / mean * level * keep, 0, 1); return out


SHARED = {}


class Doll(Person):
    def __init__(s, name):
        shape, h, skin, brow = FRAMES[name]
        super().__init__(name, shape, h, skin, hero=True, expr=True)
        s.shape, s.brow = shape, brow
        s.S = {k: (B.b.shape({**shape, **v}) - s.raw) * s.k for k, v in SHAPES.items()}
        s.E = {**s.E, **{'s_' + k: v for k, v in s.S.items()}}
        s.grp, s.slot = 'x', 'none'
        s.tights = s.v[B.b.groups['helper-tights']]
        s.torso = s.tights[gw(*ARMS, *HANDS)[B.b.groups['helper-tights']] < 0.3]

    def tag(s, p, slot=None, grp=None):
        p.grp = grp or s.grp; p.slot = SLOT[slot or s.slot]; return p

    def add(s, name, g, tex, bone=None, kind='cloth', px=128, W=None, allow=None, occl=True, col=None, outward=None, slot=None):
        if isinstance(tex, str) or callable(tex):
            v, t, uv = g
            if outward is not None: t = geo.outward(v, t, outward)
            if W is None: W = s.rigid(len(v), bone) if bone else s.near_w(v, allow)
            p = s.clothe(name, v, t, W, tex, kind); p.occl = occl
            return s.tag(p, slot)
        return s.tag(super().add(name, g, tex, bone, kind, px, W, allow, occl, col, outward), slot)

    def sh(s, slot, region, col='#ffffff', **kw):
        kw.setdefault('hide', False)
        p = s.shell(s.grp, region, col, **kw)
        # relax the ragged rim left by cutting triangles
        e = np.sort(np.concatenate([p.t[:, [0, 1]], p.t[:, [1, 2]], p.t[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True)
        rim = ue[cnt == 1]
        if len(rim):
            A = adjacency(np.concatenate([rim, rim[:, :1]], 1), len(p.v)); idx = np.unique(rim)
            for _ in range(8):
                sm = smooth(p.v, A, 1, 0.5); p.v[idx] = sm[idx]
            p.n = geo.seam_normals(p.v, p.t)
        return s.tag(p, slot)

    def sk(s, slot, col='#ffffff', span=None, **kw):
        keep = s.parts; s.parts = [p for p in keep if getattr(p, 'grp', '') == s.grp and getattr(p, 'top', False)] if span is None else []
        p = s.skirt(s.grp, col, **kw); s.parts = keep + [p]
        # long skirts follow the legs gently so they do not split
        if kw.get('length', 1) > 0.6:
            low = sstep(s.J['hips'][1], s.J['footL'][1], p.v[:, 1]); left = sstep(-0.25 * s.u, 0.25 * s.u, p.v[:, 0]); k = low * 0.55
            p.W[:] = 0; p.W[:, BI['hips']] = 1 - k; p.W[:, BI['thighL']] = k * left; p.W[:, BI['thighR']] = k * (1 - left)
        if span is not None:
            a0, a1 = span; cz = s.J['hips'][2]; c = p.v[p.t].mean(1); a = np.arctan2(c[:, 0], c[:, 2] - cz)
            p.t = p.t[np.abs((np.abs(a) - (a0 + a1) / 2)) < (a1 - a0) / 2]
        if p.kind == 'cloth': p.kind = 'two'
        return s.tag(p, slot)

    def px(s, slot, name, contrast=1.0, level=0.62, **kw):
        kw.setdefault('hide', False)
        p = s.wear(name, recolor=(lambda i: grey(i, level, contrast)) if slot != 'none' else None, **kw)
        p.tex = SHARED.setdefault(name, p.tex)
        return s.tag(p, slot)

    def worn(s):
        """Vertices of whatever this outfit already wears over the trunk."""
        vs = [s.torso]
        for p in s.parts:
            if getattr(p, 'grp', '') == s.grp and len(p.t):
                m = p.W[:, [BI[b] for b in ARMS + HANDS]].sum(1) < 0.3
                vs.append(p.v[np.unique(p.t)][m[np.unique(p.t)]])
        return np.concatenate(vs)

    def front(s, x, y, back=False, V=None):
        V = s.torso if V is None else V
        m = (np.abs(V[:, 0] - x) < 0.035 * s.u) & (np.abs(V[:, 1] - y) < 0.035 * s.u)
        if not m.any(): return s.J['chest'][2] + (-0.1 if back else 0.1)
        return V[m][:, 2].min() if back else V[m][:, 2].max()

    def girth(s, y, off=0.03, n=32, a0=0, a1=2 * np.pi, V=None):
        V = s.torso if V is None else V
        cz = s.J['hips'][2]; b = V[np.abs(V[:, 1] - y) < 0.03 * s.u]
        ang = np.arctan2(b[:, 0], b[:, 2] - cz); rad = np.hypot(b[:, 0], b[:, 2] - cz)
        a = np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.28)
        r = np.array([rad[np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi) < 0.25].max(initial=0.08) for q in a])
        r = np.maximum(ndimage.gaussian_filter1d(r, 1.2, mode='wrap'), r * 0.97) + off * s.u
        return np.stack([np.sin(a) * r, np.full(n, y), cz + np.cos(a) * r], 1)


# ------------------------------------------------------------------ regions
def upper(s, hem=0.0, sleeve=1.0, neck=0.0):
    J = s.J; x0 = J['upperArmL'][0]; x1 = x0 + (J['handL'][0] - x0) * sleeve
    return lambda c, T: (c[:, 1] > J['hips'][1] - hem * s.u) & (np.abs(c[:, 0]) < x1) & (c[:, 1] < J['neck'][1] + neck * s.u) & (gw('head')[T].mean(1) < 0.2)


def lower(s, length=1.0, waist=0.0):
    J = s.J; y1 = J['thighL'][1] + (J['footL'][1] - J['thighL'][1]) * length
    return lambda c, T: (c[:, 1] < J['spine'][1] + waist * s.u) & (c[:, 1] > y1) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.05)


def band(s, y0, y1):
    return lambda c, T: (c[:, 1] > y0) & (c[:, 1] < y1) & (gw(*ARMS, *HANDS)[T].mean(1) < 0.3)


def armband(s, f0, f1, only=0):
    J = s.J; x0 = J['upperArmL'][0]; L = J['handL'][0] - x0
    return lambda c, T: (np.abs(c[:, 0]) > x0 + L * f0) & (np.abs(c[:, 0]) < x0 + L * f1) & ((c[:, 0] * only >= 0)) & (gw(*ARMS)[T].mean(1) > 0.5)


def legband(s, f0, f1):
    J = s.J; y0 = J['footL'][1]; L = J['thighL'][1] - y0
    return lambda c, T: (c[:, 1] > y0 + L * f0) & (c[:, 1] < y0 + L * f1) & (gw(*LEGS, *FEET)[T].mean(1) > 0.5)


def hem(dark=0.6, w=0.05):
    def f(v):
        lo = v[:, 1].min(); return np.where((v[:, 1] < lo + w)[:, None], dark, 1.0) * np.ones(3)
    return f


def mottle(k=0.2, f=14, seed=0):
    return lambda v: (1 - k * np.clip(geo.noise3(v * f, seed) * 0.8 + 0.5, 0, 1))[:, None] * np.ones(3)


# ------------------------------------------------------------------ pieces
def belt(s, y=None, off=0.008, w=0.024, slot='leather', buckle=True, kind='hide'):
    y = y if y is not None else s.J['spine'][1] + 0.01 * s.u
    r = s.girth(y, off, V=s.worn()); h = np.array([0, w * s.u, 0]); out = norm((r - [0, y, s.J['hips'][2]]) * [1, 0, 1])
    P = np.stack([r - h - out * 0.01, r - h * 0.9 + out * 0.006, r + h * 0.9 + out * 0.006, r + h - out * 0.01], 1)
    v, t, uv = geo.grid(P, close_u=True)
    s.add('belt', (v, geo.outward(v, t, [0, y, s.J['hips'][2]]), uv), '#ffffff', kind=kind, allow=TORSO, slot=slot)
    if buckle: s.add('buckle', geo.ellipsoid(r[0] + [0, 0, 0.01 * s.u], [0.026 * s.u, 0.026 * s.u, 0.01 * s.u], 8, 6), '#ffffff', bone='spine', kind='metal', slot='metal')
    return r


def strap(s, sg=1, off=0.01, slot='leather', w=0.022):
    J, u = s.J, s.u; pts = []; V = s.worn()
    top = np.array([sg * 0.11 * u, J['upperArmL'][1] + 0.05 * u]); bot = np.array([-sg * 0.14 * u, J['spine'][1]])
    for back in (False, True):
        seq = np.linspace(0, 1, 10) if not back else np.linspace(1, 0, 10)
        zs = np.array([s.front(*(top + (bot - top) * f), back, V) for f in seq]); zs = ndimage.uniform_filter1d(zs, 3, mode='nearest')
        for f, z in zip(seq, zs):
            x, y = top + (bot - top) * f; pts.append([x, y, z + (-off if back else off) * u])
    pts = np.array(pts); pts = np.concatenate([pts, pts[:1]])
    s.add('strap', geo.tube(geo.spline(pts, 30), w * u, 6, up=(0, 0, 1), flat=0.25), '#ffffff', kind='hide', allow=TORSO, slot=slot)


def pauldron(s, sg, slot='metal', k=1.0, kind='metal', layers=3):
    J, u = s.J, s.u; S = 'L' if sg > 0 else 'R'; c = J['upperArm' + S]
    for i in range(layers):
        v, t, uv = geo.ellipsoid((0, 0, 0), np.array([0.08, 0.068, 0.082]) * u * k * (1 - i * 0.08), 14, 10)
        keep = v[t][:, :, 1].mean(1) > -0.005 * u; t = t[keep]
        v = v + c + np.array([sg * (0.005 + i * 0.04) * u * k, (0.03 - i * 0.012) * u, 0])
        W = np.zeros((len(v), len(BONES))); w = 0.5 + 0.22 * i; W[:, BI['upperArm' + S]] = w; W[:, BI['shoulder' + S]] = 1 - w
        s.add('pauldron', (v, t, uv), '#ffffff' if i % 2 == 0 else '#c8c8c8', W=W, kind=kind, slot=slot)


def cape(s, slot='b', length=1.0, width=1.0, col='#ffffff', torn=False):
    J, u = s.J, s.u; y0 = J['neck'][1] - 0.03 * u; y1 = y0 - (y0 - 0.25 * u) * length
    nu, nv = 18, 16; P = np.zeros((nu, nv, 3))
    for j in range(nv):
        f = j / (nv - 1); y = y0 + (y1 - y0) * f
        for i in range(nu):
            q = i / (nu - 1) * 2 - 1
            half = (0.17 + 0.2 * f ** 0.8) * u * width
            ang = q * (1.5 - 0.5 * f)
            zb = s.front(0, max(min(y, y0 - 0.05), J['hips'][1]), True) - (0.06 + 0.12 * f) * u
            wrap = (1 - f) ** 2 * 0.14 * u + 0.06 * u
            P[i, j] = [math.sin(ang) / math.sin(1.5 - 0.5 * f) * half, y - (abs(q) * 0.04 * u * (1 - f)), zb + (q * q) * wrap + math.sin(q * 9) * 0.025 * u * f]
    if torn: P[:, -1, 1] += (np.sin(np.arange(nu) * 2.7) * 0.5 + 0.5) * 0.18 * u
    v, t, uv = geo.grid(P)
    W = np.zeros((len(v), len(BONES))); f = np.clip((y0 - v[:, 1]) / (y0 - y1), 0, 1)
    W[:, BI['upperChest']] = 1 - sstep(0, 0.5, f); W[:, BI['spine']] = sstep(0, 0.5, f) * (1 - sstep(0.4, 1, f) * 0.6); W[:, BI['hips']] = sstep(0.4, 1, f) * 0.6
    W /= W.sum(1, keepdims=True)
    p = s.clothe('cape', v, t, W, col, 'two'); p.occl = False; return s.tag(p, slot)


def mantle(s, slot='b', drop=0.2, col='#ffffff', kind='two', off=0.04):
    """A short shoulder cape grown over the trunk."""
    J, u = s.J, s.u; y1 = J['neck'][1] - drop * u
    return s.sh(slot, lambda c, T: (c[:, 1] > y1 - np.abs(c[:, 0]) * 0.15) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.07 * u) & (c[:, 1] < J['neck'][1] + 0.02 * u) & (gw('head')[T].mean(1) < 0.2),
                col, off=off, loose=14, drape=1.0, kind=kind)


def collar(s, slot='c', kind='two', r=0.075, thick=0.018):
    u = s.u; c = s.J['neck'] + np.array([0, -0.005 * u, 0.012 * u]); a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    ring = np.stack([np.sin(a) * r * u, -np.cos(a) * 0.018 * u, np.cos(a) * r * u * 1.08], 1) + c
    W = np.zeros((25 * 9, len(BONES))); W[:, BI['upperChest']] = 0.8; W[:, BI['neck']] = 0.2
    s.add('collar', geo.tube(ring, thick * u, 8, closed=True, flat=1.1), '#ffffff', W=W, kind='cloth' if kind == 'two' else kind, slot=slot)


def tabard(s, slot='c', length=0.55, w=0.11, off=0.012, top=0.07):
    J, u = s.J, s.u; V = s.worn()
    for back in (False, True):
        sg = -1 if back else 1; n = 20; ys = np.linspace(J['neck'][1] - top * u, J['hips'][1] - length * u, n); P = np.zeros((7, n, 3))
        xs = np.linspace(-w, w, 7) * u
        for j, y in enumerate(ys):
            yy = max(y, J['hips'][1] - 0.08)
            zc = max(abs(s.front(x, yy, back, V) - J['chest'][2]) for x in xs[1:6])
            for i, x in enumerate(xs):
                z = abs(s.front(x, yy, back, V) - J['chest'][2]); z = max(z, zc - 0.025 * u) + off * u
                P[i, j] = [x * (1 + 0.25 * j / n), y, z]
        P[..., 2] = ndimage.uniform_filter(P[..., 2], (3, 3), mode='nearest')
        P[:, 4:, 2] = np.maximum.accumulate(P[:, 4:, 2], axis=1) + np.linspace(0, 0.05, n - 4)[None] * u
        P[..., 2] = J['chest'][2] + sg * P[..., 2]
        v, t, uv = geo.grid(P)
        W = s.near_w(v, TORSO); low = sstep(J['hips'][1], J['shinL'][1], v[:, 1]) * 0.5
        W[v[:, 1] < J['hips'][1]] = 0; W[v[:, 1] < J['hips'][1], BI['hips']] = 1
        W *= (1 - low)[:, None]; W[:, BI['thighL']] += low / 2; W[:, BI['thighR']] += low / 2
        edge = ((uv[:, 0] < 0.01) | (uv[:, 0] > 0.99) | (uv[:, 1] > 0.99))
        c = np.where(edge[:, None], 0.6, 1.0) * np.ones((1, 3))
        p = s.clothe('tabard', v, t, W, lambda q: c, 'two'); s.tag(p, slot)


def necklace(s, slot='metal', n=1, drop=0.1):
    J, u = s.J, s.u; V = s.worn()
    for k in range(n):
        pts = []
        for a in np.linspace(-1.9, 1.9, 17):
            f = math.cos(a * 0.8); x = math.sin(a) * (0.08 + 0.01 * k) * u; y = J['neck'][1] - 0.02 * u - (drop + k * 0.035) * u * max(f, 0) ** 2
            z = max(s.front(x, y, False, V) + 0.012 * u, J['neck'][2] + math.cos(a) * 0.075 * u); pts.append([x, y, z])
        s.add('chain', geo.tube(pts, 0.006 * u, 5), '#ffffff', bone='upperChest', kind='metal', slot=slot)
        if k == n - 1: s.add('gem', geo.ellipsoid(np.array(pts[8]) + [0, -0.02 * u, 0.005], [0.016 * u, 0.022 * u, 0.009 * u], 8, 6), '#ffffff', bone='upperChest', kind='metal', slot=slot)


def pouch(s, r, i=5):
    u = s.u; c = r[i % len(r)]; s.add('pouch', geo.ellipsoid(c + [0, -0.05 * u, 0], [0.04 * u, 0.05 * u, 0.03 * u], 10, 6), '#d0d0d0', bone='hips', kind='hide', slot='leather')


def hood(s, slot='b', up=True):
    k = s.hs; c = s.headc + np.array([0, 0.0, -0.01]) * k
    if up:
        v, t, uv = geo.ellipsoid((0, 0, 0), s.headr * [1.4, 1.28, 1.3] + [0, 0.02 * k, 0], 24, 16)
        q = v[t].mean(1); n = norm(q / s.headr)
        t = t[~(((n[:, 2] > 0.5) & (n[:, 1] < 0.5) & (np.abs(n[:, 0]) < 0.7)) | (n[:, 1] < -0.75))]
        v[:, 2] -= np.maximum(0, -v[:, 2]) * 0.25 * sstep(0, 0.1, v[:, 1])
        s.add('hood', (v + c + [0, -0.01 * k, 0], t, uv), '#ffffff', bone='head', kind='two', slot=slot)
        mantle(s, slot, 0.14, off=0.05)
    else:
        u = s.u; cc = s.J['neck'] + [0, 0.0, -0.08 * u]
        s.add('cowl', geo.ellipsoid(cc, [0.12 * u, 0.06 * u, 0.07 * u], 14, 8), '#e0e0e0', bone='upperChest', kind='cloth', slot=slot)


# ------------------------------------------------------------------ outfits
G = {}
def grp(f): G[f.__name__[2:]] = f; return f


def boots(s, name='rehmanpolanski_viking_boots', slot='leather'):
    s.px(slot, name, px=128, budget=900, kind='hide', level=0.6, contrast=0.8, inflate=0.006)


def trousers(s, slot='b', name='toigo_wool_pants', kind='cloth', cut=0.3):
    J = s.J; y = J['footL'][1] + (J['shinL'][1] - J['footL'][1]) * cut
    return s.px(slot, name, px=128, budget=1100, kind=kind, contrast=0.8, cut=lambda c: (c[:, 1] > y) & (c[:, 1] < J['spine'][1] + 0.03))


def tee(s, slot, kind='cloth', inflate=0.0):
    return s.px(slot, 'elvs_crude_t-shirt_male', px=192, budget=1400, kind=kind, contrast=0.8, inflate=inflate)


def top(s, *a, **kw):
    p = s.sh(*a, **kw); p.top = True; return p


def trunk(s, y0, y1, arms=0.25):
    return lambda c, T: (c[:, 1] > y0) & (c[:, 1] < y1) & (gw(*ARMS)[T].mean(1) < arms) & (gw('head')[T].mean(1) < 0.2)


@grp
def g_tunic(s):
    tee(s, 'a')
    s.sk('a', hem(0.6), length=0.34, flare=0.05, off=0.03, seg=28, rows=6)
    trousers(s); r = belt(s); pouch(s, r); boots(s)


@grp
def g_ranger(s):
    J = s.J
    s.sh('b', lambda c, T: (gw(*ARMS)[T].mean(1) > 0.15) & (np.abs(c[:, 0]) < J['handL'][0]), mottle(0.12), off=0.012, loose=8)
    s.sh('leather', trunk(s, J['hips'][1] - 0.02, J['neck'][1] - 0.03, 0.2), mottle(0.2, 20), off=0.03, loose=12, drape=0.8, kind='hide')
    s.sk('a', hem(0.7), length=0.4, flare=0.06, off=0.04, seg=24, rows=6, open_front=0.5)
    s.sh('leather', armband(s, 0.68, 0.97), off=0.024, kind='hide', loose=4)
    trousers(s, 'a'); r = belt(s); pouch(s, r, 6); pouch(s, r, 26); strap(s, 1); boots(s)
    collar(s, 'a', r=0.085, thick=0.026); hood(s, 'a', False)


@grp
def g_plate(s):
    J, u = s.J, s.u
    s.sh('metal', upper(s, 0.08, 0.97), '#9a9a9a', off=0.014, loose=8, drape=0.6, kind='mail')
    s.sh('metal', trunk(s, J['spine'][1] + 0.02, J['neck'][1] - 0.01), off=0.035, loose=16, drape=1.0, kind='metal')
    s.sh('metal', armband(s, 0.6, 0.97), off=0.026, kind='metal', loose=6)
    s.sh('b', lower(s, 0.8), off=0.012, loose=8)
    s.sh('metal', legband(s, 0.3, 0.56), off=0.03, kind='metal', loose=8)
    s.sh('metal', legband(s, 0.62, 0.86), off=0.026, kind='metal', loose=8)
    for sg in (1, -1): pauldron(s, sg, k=1.1)
    tabard(s, 'a', 0.45); belt(s); boots(s); collar(s, 'metal', 'metal')


@grp
def g_mail(s):
    top(s, 'metal', upper(s, 0.08, 0.6), '#a0a0a0', off=0.018, loose=10, drape=0.8, kind='mail')
    s.sk('metal', '#a0a0a0', length=0.38, flare=0.04, off=0.03, seg=28, rows=6, kind='mail')
    s.sh('leather', armband(s, 0.65, 0.97), off=0.016, kind='hide', loose=4)
    trousers(s); tabard(s, 'a', 0.45, 0.12); belt(s); boots(s); collar(s, 'leather', 'hide')
    for sg in (1, -1): pauldron(s, sg, 'leather', 0.95, 'hide', 2)


def sleeves(s, slot, trimk=0.55):
    J = s.J; x0 = J['upperArmL'][0]; L = J['handL'][0] - x0
    def bell(w):
        f = sstep(0.55, 0.97, (np.abs(w[:, 0]) - x0) / L); c = J['foreArmL']
        d = w[:, 1:] - c[1:]; w = w.copy(); w[:, 1:] += d * (f * 0.8)[:, None]; return w
    s.sh(slot, armband(s, 0.45, 0.95), lambda v: np.where(((np.abs(v[:, 0]) - x0) / L > 0.86)[:, None], trimk, 1.0) * np.ones(3), off=0.03, loose=6, flare=bell, kind='two')


@grp
def g_robe(s):
    top(s, 'a', upper(s, 0.05, 0.6, -0.01), mottle(0.1), off=0.022, loose=12, drape=0.8)
    sleeves(s, 'a')
    kw = dict(length=0.97, flare=0.13, folds=12, amp=0.018, stiff=0.8, seg=48, rows=12)
    s.sk('a', hem(0.55, 0.07), off=0.04, **kw)
    s.sk('c', off=0.05, span=(0, 0.27), **kw)
    belt(s, slot='c', buckle=False, w=0.03, kind='cloth'); mantle(s, 'b', 0.16, off=0.045); boots(s, 'toigo_ankle_boots_male')


@grp
def g_leathers(s):
    J = s.J
    s.sh('b', lambda c, T: (gw(*ARMS)[T].mean(1) > 0.15) & (np.abs(c[:, 0]) < J['handL'][0]), mottle(0.12), off=0.012, loose=8)
    s.sh('a', trunk(s, J['hips'][1] - 0.08, J['neck'][1] - 0.01, 0.3), mottle(0.25, 18), off=0.028, loose=10, drape=0.8, kind='hide')
    s.sh('leather', armband(s, 0.62, 0.98), off=0.024, kind='hide', loose=4)
    trousers(s, 'b', kind='hide')
    r = belt(s); belt(s, s.J['hips'][1] - 0.04 * s.u, 0.008, 0.014, buckle=False); pouch(s, r, 8); pouch(s, r, 22)
    strap(s, 1); strap(s, -1); boots(s, 'culturalibre_hero_boots_3')
    collar(s, 'c', r=0.085, thick=0.028)


@grp
def g_coat(s):
    """Long explorer's coat over a waistcoat."""
    s.sh('c', lambda c, T: upper(s, 0.05, 0.0, 0.0)(c, T) & (np.abs(c[:, 0]) < 0.12 * s.u) & (c[:, 2] > s.J['chest'][2]), off=0.012, loose=8, drape=0.6)
    s.sh('c', armband(s, 0.85, 0.98), off=0.012, loose=4)
    s.sh('a', lambda c, T: upper(s, 0.05, 0.9, 0.0)(c, T) & ~((np.abs(c[:, 0]) < (0.03 + 0.05 * sstep(s.J['spine'][1], s.J['neck'][1], c[:, 1])) * s.u) & (c[:, 2] > s.J['chest'][2])), mottle(0.12), off=0.026, loose=10, drape=0.8, kind='two')
    belt(s)
    s.sk('a', hem(0.6), length=0.7, flare=0.1, off=0.04, seg=28, rows=10, open_front=0.45)
    trousers(s); boots(s, 'culturalibre_hero_boots_1')
    collar(s, 'b', r=0.08, thick=0.022)


@grp
def g_wrap(s):
    """Light wrapped clothing of Port Nyanzaru."""
    s.px('a', 'wdg_mycenaean_tunic', px=192, budget=1600, contrast=0.8)
    pat = lambda v: np.where(((np.sin(v[:, 1] * 40) > 0.7))[:, None], 0.55, 1.0) * np.ones(3)
    s.sk('b', pat, length=0.82, flare=0.08, off=0.045, seg=36, rows=18, folds=10, stiff=0.8)
    belt(s, slot='c', buckle=False, w=0.03, kind='cloth'); necklace(s, n=2, drop=0.07)
    s.sh('metal', armband(s, 0.85, 0.95), off=0.01, kind='metal', loose=2)
    boots(s, 'toigo_ankle_boots_male')


@grp
def g_noble(s):
    top(s, 'a', upper(s, 0.05, 0.5, -0.01), off=0.02, loose=12, drape=0.8, kind='satin')
    s.sk('a', hem(0.5, 0.1), length=0.98, flare=0.14, off=0.04, folds=14, amp=0.02, stiff=0.8, seg=40, rows=12, kind='satin')
    s.sk('b', length=0.85, flare=0.16, off=0.07, folds=10, amp=0.012, stiff=0.8, seg=28, rows=8, open_front=0.7, kind='two')
    belt(s, slot='metal', buckle=False, w=0.02, kind='metal')
    mantle(s, 'c', 0.1, off=0.04); necklace(s, n=2, drop=0.1)
    s.sh('metal', armband(s, 0.8, 0.95), off=0.012, kind='metal', loose=2); boots(s, 'toigo_ankle_boots_male')


@grp
def g_monk(s):
    s.px('a', 'mindfront_kimono', px=256, budget=3500, contrast=0.9)
    boots(s, 'toigo_ankle_boots_male')


@grp
def g_jerkin(s):
    s.px('a', 'rehmanpolanski_viking_tunic', px=256, budget=2600, contrast=0.6)
    s.px('b', 'rehmanpolanski_viking_pants', px=128, budget=900); boots(s)


@grp
def g_rags(s):
    rag = lambda v: (0.55 + 0.45 * np.clip(geo.noise3(v * 16, 4) + 0.5, 0, 1))[:, None] * np.ones(3)
    top(s, 'a', lambda c, T: upper(s, 0.05, 0.4, -0.02)(c, T) & (geo.noise3(c * 9, 2) > -0.5), rag, off=0.016, loose=8, drape=0.6)
    s.sh('a', trunk(s, s.J['hips'][1] - 0.05, s.J['neck'][1] - 0.03), '#707070', off=0.006, loose=6)
    s.sh('b', lower(s, 1.3), rag, off=0.012, loose=8)


@grp
def g_loincloth(s):
    """Harness and kilt worn over a creature's hide."""
    s.sk('a', mottle(0.3), length=0.36, flare=0.06, off=0.03, seg=20, rows=5)
    belt(s, off=0.015); strap(s, 1, 0.018)


@grp
def g_vest(s):
    J = s.J
    s.sh('b', trunk(s, J['hips'][1] - 0.05, J['neck'][1] - 0.04, 0.2), mottle(0.3), off=0.02, loose=8, drape=0.8, kind='hide')
    s.sk('a', mottle(0.3), length=0.36, flare=0.06, off=0.035, seg=20, rows=5)
    belt(s)


@grp
def g_hidebody(s):
    """A whole hide for creatures built on the same skeleton."""
    s.sh('skin', lambda c, T: (gw('head')[T].mean(1) < 0.5), mottle(0.25, 10), off=0.004, loose=6, kind='scale')


@grp
def g_stonebody(s):
    s.sh('skin', lambda c, T: np.ones(len(c), bool), mottle(0.3, 8), off=0.012, loose=8, kind='stone')


@grp
def g_cape(s): cape(s, 'b', 1.0)
@grp
def g_shortcape(s): cape(s, 'c', 0.55, 0.9)
@grp
def g_tatters(s): cape(s, 'b', 0.95, 1.0, mottle(0.4), True)
@grp
def g_pauldrons(s):
    for sg in (1, -1): pauldron(s, sg, k=1.15)
@grp
def g_pack(s):
    u = s.u; y = s.J['chest'][1] + 0.05; z = s.front(0, y, True) - 0.11 * u
    s.add('pack', geo.ellipsoid([0, y, z], [0.15 * u, 0.19 * u, 0.09 * u], 12, 8), '#ffffff', bone='upperChest', kind='hide', slot='leather')
    s.add('roll', geo.tube([[-0.19 * u, y + 0.2 * u, z], [0.19 * u, y + 0.2 * u, z]], 0.055 * u, 10, caps=True), '#ffffff', bone='upperChest', slot='c')


# ------------------------------------------------------------------ hair and headwear
HAIR = {'crop': 'short02', 'swept': 'short04', 'tousled': 'cortu_short_messy_hair', 'side': 'culturalibre_hair_02', 'afro': 'afro01', 'bob': 'bob01',
        'long': 'long01', 'tail': 'ponytail01', 'braid': 'elvs_french_braid_variation', 'bun': 'rehmanpolanski_hair_bun_brown', 'shag': 'culturalibre_hair_05', 'waves': 'toigo_curled_under_bob', 'neat': 'short01'}


def hair(s, k):
    s.grp = 'h_' + k; s.px('hair', HAIR[k], hair=True, px=256, budget=2200, contrast=0.8, level=0.6, alpha=1.6)


def scalp(s):
    """A close cap of hair under every style, so the scalp never shows through."""
    s.grp = 'scalp'; k = s.hs; face = s.v[:NB]; c = face[BT].mean(1) - s.headc
    lim = np.interp(c[:, 2] / k, [-0.1, -0.03, 0.02, 0.06, 0.1], [-0.06, -0.01, 0.04, 0.065, 0.07]) * k
    T = BT[(c[:, 1] > lim) & (gw('head')[BT] > 0.8).all(1)]
    used, inv = np.unique(T, return_inverse=True); t = inv.reshape(-1, 3); n = normals(face, BT)[used]
    v = face[used] + n * 0.0012 * k
    s.add('scalp', (v, decimate(v, t, 500), np.zeros((len(v), 2))), '#a0a0a0', bone='head', kind='fur', slot='hair', occl=False)


def locs(s):
    s.grp = 'h_locs'; k = s.hs; rng = np.random.default_rng(3); ps = []
    for i in range(64):
        a = rng.uniform(0.75, 2 * np.pi - 0.75); e = rng.uniform(0.0, 1.4)
        d = np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)]); p0 = s.headc + d * s.headr * 0.98
        out = norm([d[0], 0, d[2] - 0.3]); L = rng.uniform(0.2, 0.3) * k
        p1 = p0 + out * 0.018 * k + [0, -0.015, 0]; p2 = np.array([p0[0], s.headc[1] - 0.08 * k, p0[2]]) + out * (0.03 + 0.04 * e) * k; p2[0] = np.sign(p0[0]) * max(abs(p2[0]), 0.09 * k) if p2[2] > s.headc[2] - 0.03 else p2[0]
        p3 = p2 + out * 0.03 * k + [rng.normal(0, .015), -L * 0.6, -0.02]
        ps.append(geo.tube(geo.spline([p0, p1, p2, p3], 7), np.linspace(0.008, 0.006, 7) * k, 4, caps=True))
    v, t, uv = geo.merge(ps); W = s.rigid(len(v), 'head'); low = sstep(s.J['head'][1], s.J['neck'][1] - 0.1, v[:, 1]); W = W * (1 - low[:, None]); W[:, BI['upperChest']] += low
    s.add('locs', (v, t, uv), mottle(0.35, 60), W=W, kind='fur', slot='hair')


def features(s):
    k, u, J = s.hs, s.u, s.J; hc, hr = s.headc, s.headr
    for n, src in (('beard', 'wdg_scruffy_beard'), ('longbeard', 'rehmanpolanski_beard_viking'), ('moustache', 'rehmanpolanski_moustache_viking')):
        s.grp = n; s.px('hair', src, kind='card', px=128, budget=1200, level=0.6, contrast=0.8, alpha=1.8, expr=True)
    s.grp = 'horns'
    for sg in (1, -1):
        b = hc + np.array([sg * 0.045, 0.075, 0.045]) * k
        pts = [b, b + np.array([sg * 0.03, 0.06, -0.01]) * k, b + np.array([sg * 0.055, 0.09, -0.08]) * k, b + np.array([sg * 0.05, 0.08, -0.16]) * k, b + np.array([sg * 0.035, 0.11, -0.21]) * k]
        r = np.linspace(0.024, 0.002, 16) * k * (1 + 0.08 * np.sin(np.arange(16) * 2.5))
        s.add('horn', geo.tube(geo.spline(pts, 16), r, 8), '#4a3a36', bone='head', kind='gloss', slot='none')
    s.grp = 'horns2'
    for sg in (1, -1):
        b = hc + np.array([sg * 0.06, 0.06, 0.0]) * k; a = np.linspace(0, 4.2, 18)
        pts = np.stack([b[0] + sg * (0.02 + a * 0.018) * k, b[1] + (np.cos(a) * 0.06 - 0.06 + 0.03) * k * (1 - a / 7), b[2] - np.sin(a) * 0.07 * k * (1 - a / 7)], 1)
        s.add('horn', geo.tube(pts, np.linspace(0.028, 0.004, 18) * k, 8), '#6a5a4a', bone='head', kind='gloss', slot='none')
    s.grp = 'tail'
    b = np.array([0, J['hips'][1] - 0.05 * u, s.front(0, J['hips'][1], True) + 0.02])
    pts = [b, b + [0, -0.15, -0.2], b + [0.05, -0.5, -0.35], b + [0.15, -0.72, -0.5], b + [0.3, -0.7, -0.7]]
    s.add('tail', geo.tube(geo.spline(pts, 16), np.linspace(0.03, 0.006, 16) * u, 8, caps=True), '#ffffff', bone='hips', kind='hide', slot='skin')
    s.grp = 'tusks'
    lips = s.v[B.b.groups['helper-lower-teeth']]; m = lips.mean(0); zf = lips[:, 2].max()
    for sg in (1, -1): s.add('tusk', geo.tube([[sg * 0.018 * k, m[1] - 0.012, zf + 0.008], [sg * 0.022 * k, m[1] + 0.006 * k, zf + 0.022 * k], [sg * 0.023 * k, m[1] + 0.02 * k, zf + 0.022 * k]], [0.007 * k, 0.005 * k, 0.001], 6), '#e8e0c8', bone='head', kind='gloss', slot='none')
    # headwear
    def hat(n, prof, slot='c', kind='cloth', **kw):
        s.grp = n; s.slot = slot; p = s.hat(prof, '#ffffff', kind=kind, **kw); s.slot = 'none'; return p
    s.grp = 'circlet'; a = np.linspace(0, 2 * np.pi, 32, endpoint=False)
    ring = np.stack([np.sin(a) * hr[0] * 1.1, hc[1] + 0.05 * k + np.cos(a) * -0.008 * k, hc[2] + np.cos(a) * hr[2] * 1.1], 1)
    s.add('circlet', geo.tube(ring, 0.006 * k, 6, closed=True, flat=1.6), '#ffffff', bone='head', kind='metal', slot='metal')
    s.add('gem', geo.ellipsoid(ring[0] + [0, 0.005, 0.006], [0.012 * k, 0.018 * k, 0.008 * k], 8, 6), '#40c0ff', bone='head', kind='glow', slot='none')
    s.grp = 'crown'; ring2 = ring.copy(); ring2[:, [0, 2]] = hc[[0, 2]] + (ring[:, [0, 2]] - hc[[0, 2]]) * 1.04; ring2[:, 1] += 0.015 * k
    ps = [geo.tube(ring2, 0.012 * k, 6, closed=True, flat=1.8)] + [geo.tube([ring2[i], ring2[i] + [0, (0.07 if i % 8 == 0 else 0.045) * k, 0]], [0.012 * k, 0.001], 5) for i in range(0, 32, 4)]
    s.add('crown', geo.merge(ps), '#ffffff', bone='head', kind='metal', slot='metal')
    hat('cap', [(1.0, -0.1), (1.2, 0.0), (1.6, 0.45), (1.55, 0.7), (0.8, 1.05), (0, 1.1)], 'b', sz=1.2, tilt=-0.15)
    hat('wizard', [(0.9, 0.0), (2.3, -0.12), (2.35, -0.04), (1.2, 0.15), (0.95, 1.0), (0.6, 2.0), (0.3, 2.9), (0, 3.5)], 'a', sz=1.15, tilt=-0.12, lift=0.01)
    hat('tricorn', [(1.0, 0.0), (2.2, 0.2), (2.4, 1.0), (2.3, 1.05), (2.0, 0.4), (1.25, 0.3), (1.15, 1.1), (0.6, 1.5), (0, 1.55)], 'b', 'hide', sz=1.1, mod=lambda A, R, Y: (R * np.where(R > hr[0] * 1.5, 0.85 + 0.25 * np.cos(A * 3), 1), Y * np.where(R > hr[0] * 1.5, 1 - 0.4 * np.cos(A * 3), 1)))
    hat('headwrap', [(1.05, -0.25), (1.3, 0.0), (1.45, 0.5), (1.6, 1.0), (1.5, 1.5), (1.0, 1.9), (0, 2.0)], 'c', 'satin', sz=1.1, tilt=-0.25, mod=lambda A, R, Y: (R * (1 + 0.08 * np.sin(A * 5 + Y * 40)), Y + 0.01 * np.sin(A * 5)))
    s.grp = 'greathelm'; s.px('metal', 'grinsegold_corinthian_helmet', kind='metal', px=128, contrast=0.6)
    s.grp = 'fullbeard'; s.px('hair', 'grinsegold_beard_sigmund_wip', kind='card', px=128, budget=900, level=0.6, contrast=0.8, alpha=1.8, expr=True)
    hat('helm', [(1.18, -0.35), (1.25, 0.0), (1.2, 0.5), (0.95, 0.95), (0.5, 1.25), (0, 1.32)], 'metal', 'metal', sz=1.22, lift=-0.005)
    s.add('nasal', geo.tube([[0, s.eyeL[1] + 0.03 * k, hc[2] + hr[2] * 1.25 * 1.22 * hr[0] / hr[2]], [0, s.eyeL[1] - 0.035 * k, s.eyeL[2] + 0.05 * k]], 0.008 * k, 5), '#ffffff', bone='head', kind='metal', slot='metal')
    s.grp = 'feathers'
    for i in range(9):
        a = (i - 4) * 0.28; b = hc + np.array([math.sin(a) * hr[0], 0.07 * k, -0.02]); d = norm([math.sin(a), 1.0, -0.35])
        s.add('f', geo.tube([b, b + d * 0.12 * k, b + d * 0.24 * k], [0.008 * k, 0.025 * k, 0.002], 5, up=(0, 0, 1), flat=0.2), ['#e04030', '#f0b030', '#30a080'][i % 3], bone='head', slot='none')
    s.grp = 'hoodup'; hood(s, 'b', True)
    s.grp = 'mask'
    face = s.v[:NB]; hv = gw('head')[:NB]
    def shellface(sel, off, col, kind, slot):
        c = face[BT].mean(1); T = BT[sel(c) & (hv[BT] > 0.8).all(1)]
        used, inv = np.unique(T, return_inverse=True); n = normals(face, BT)[used]; t = inv.reshape(-1, 3)
        w = smooth(face[used] + n * off * k, adjacency(t, len(used)), 6)
        if len(t) > 900:
            v2, t2 = fast_simplification.simplify(w.astype(np.float32), t.astype(np.int32), 1 - 900 / len(t)); w, t = v2.astype(float), t2.astype(np.int64)
        s.add('mask', (w, t, np.zeros((len(w), 2))), col, bone='head', kind=kind, slot=slot)
    ey = s.eyeL[1]
    shellface(lambda c: (c[:, 2] > hc[2] + 0.03 * k) & (c[:, 1] < ey + 0.06 * k) & (c[:, 1] > ey - 0.12 * k) & (np.abs(c[:, 0]) < 0.068 * k), 0.012, '#d8dce4', 'metal', 'none')
    s.grp = 'veil'; shellface(lambda c: (c[:, 2] > hc[2] + 0.0) & (c[:, 1] < ey - 0.015 * k) & (c[:, 1] > ey - 0.14 * k), 0.016, '#ffffff', 'satin', 'c')
    s.grp = 'glasses'; s.slot = 'metal'; p = s.glasses('#ffffff', kind='metal'); s.slot = 'none'
    s.grp = 'wings'
    for sg in (1, -1):
        root = np.array([sg * 0.08 * u, J['upperChest'][1] + 0.08 * u, s.front(0, J['upperChest'][1], True)])
        for i in range(11):
            f = i / 10; a = 1.2 - f * 1.9; L = (0.75 - 0.35 * f) * u
            b = root + np.array([sg * (0.45 - 0.4 * f) * u, (0.35 - 0.3 * f) * u, -0.15 * u]); d = norm([sg * math.cos(a) * 0.8 + sg * 0.2, math.sin(a) - 0.5, -0.35])
            s.add('f', geo.tube([b, b + d * L * 0.5, b + d * L], [0.03 * u, 0.07 * u, 0.005], 5, up=(0, 0, 1), flat=0.15), '#ffffff' if i % 2 else '#d8d8d8', bone='upperChest', kind='satin', slot='c')
        s.add('arm', geo.tube([root, root + [sg * 0.25 * u, 0.3 * u, -0.12 * u], root + [sg * 0.47 * u, 0.36 * u, -0.15 * u]], [0.04 * u, 0.035 * u, 0.02 * u], 6, caps=True), '#e0e0e0', bone='upperChest', slot='c')
    s.grp = 'batwings'
    for sg in (1, -1):
        root = np.array([sg * 0.08 * u, J['upperChest'][1] + 0.08 * u, s.front(0, J['upperChest'][1], True)]); el = root + np.array([sg * 0.4, 0.4, -0.2]) * u
        tips = [el + np.array([sg * x, y, z]) * u for x, y, z in ((0.6, 0.1, -0.1), (0.55, -0.4, -0.1), (0.25, -0.7, -0.05), (-0.25, -0.75, 0.1))]
        tips.append(root + np.array([0, -0.35, -0.03]) * u)
        P = np.array([[el, (el + t_) / 2, t_] for t_ in tips]); v, t, uv = geo.grid(P)
        s.add('mem', (v, t, uv), '#a0a0a0', bone='upperChest', kind='two', slot='skin')
        s.add('bone', geo.merge([geo.tube([root, el, t_], [0.03 * u, 0.025 * u, 0.005], 5) for t_ in tips]), '#ffffff', bone='upperChest', kind='hide', slot='skin')
    s.grp = 'snakes'
    for i in range(12):
        a = i / 12 * 2 * np.pi; d = norm([math.sin(a), 0.7 + 0.3 * math.sin(i * 3), math.cos(a) - 0.3]); b = hc + d * hr
        pts = [b, b + d * 0.08 * k, b + d * 0.14 * k + [0.03 * math.sin(i), -0.03, 0.02], b + d * 0.2 * k + [0, 0.02 * math.cos(i * 2), 0.04]]
        s.add('sn', geo.tube(geo.spline(pts, 8), np.array([10, 10, 9, 9, 8, 8, 11, 3]) * 0.0012 * k, 6), '#5a7a3a', bone='head', kind='scale', slot='none')
    s.grp = 'spines'
    for i in range(7):
        y = J['neck'][1] - i * 0.07 * u; z = s.front(0, y, True) if i else hc[2] - hr[2]
        b = np.array([0, y + (0.12 * u if i == 0 else 0), z]); s.add('sp', geo.tube([b, b + [0, 0.05 * u, -0.1 * u]], [0.02 * u, 0.001], 5), '#d8ccb0', bone='head' if i == 0 else 'upperChest' if i < 4 else 'chest', kind='gloss', slot='none')


# ------------------------------------------------------------------ creature heads on the same neck
def sculpt_head(s, name, build, col, kind, eyes, extra=None, slot='skin', cell=0.006, target=1400):
    s.grp = name; sc = Sculpt(); k = s.hs * (1.05 if name == 'skull' else 1.3); build(sc)
    v, t = sc.mesh(cell, pad=0.02)
    if len(t) > target:
        v2, t2 = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), 1 - target / len(t)); v, t = v2.astype(float), t2.astype(np.int64)
    c = (lambda w: col(w, sc)) if callable(col) else col
    o = s.headc + np.array([0, -0.01, 0.0]) * k
    W = s.rigid(len(v), 'head'); low = sstep(-0.08, -0.16, v[:, 1]); W = W * (1 - low[:, None]); W[:, BI['neck']] += low
    p = s.clothe(name, v * k + o, t, W, c, kind); s.tag(p, slot)
    for e, r, ec, ek in eyes:
        for sg in (1, -1): s.add('eye', geo.ellipsoid(np.array([e[0] * sg, e[1], e[2]]) * k + o, np.array(r) * k, 10, 6), ec, bone='head', kind=ek, slot='none', occl=False)
    if extra: extra(lambda g, cc, kk='gloss', sl='none': s.add('x', (np.asarray(g[0]) * k + o, g[1], g[2]), cc, bone='head', kind=kk, slot=sl))


def creature_heads(s):
    M = lambda f: [f(1), f(-1)]
    def neck(sc, r=0.05): sc.limb((0, -0.05, -0.02), (0, -0.17, -0.03), r, r * 1.15, 0.03)
    spots = lambda v, sc: (0.75 + 0.25 * (geo.noise3(v * 40, 1) > 0))[:, None] * np.ones(3) * np.where((v[:, 1] < -0.04)[:, None], 1.0, 0.85)

    def lizard(sc):
        neck(sc); sc.ball((0, 0.0, 0.0), (0.07, 0.07, 0.09), 0.03); sc.limb((0, -0.01, 0.04), (0, -0.025, 0.19), 0.055, 0.028, 0.03, squash=(0.9, 1.3, 1))
        sc.limb((0, -0.055, 0.03), (0, -0.06, 0.16), 0.04, 0.02, 0.015)
        sc.mirror(lambda g, _: sc.ball((g * 0.04, 0.035, 0.06), (0.025, 0.018, 0.035), 0.02))
    def crest(add):
        for i in range(5): add(geo.tube([(0, 0.06 - i * 0.012, 0.04 - i * 0.035), (0, 0.12 - i * 0.01, 0.0 - i * 0.045)], [0.014, 0.001], 5), '#c08040')
    sculpt_head(s, 'lizardhead', lizard, spots, 'scale', [((0.047, 0.018, 0.075), (0.014, 0.013, 0.016), '#e8b020', 'gloss')], crest)

    def cat(sc):
        neck(sc); sc.ball((0, 0, 0), (0.085, 0.08, 0.085), 0.03); sc.ball((0, -0.035, 0.075), (0.045, 0.035, 0.04), 0.03)
        sc.mirror(lambda g, _: (sc.limb((g * 0.05, 0.05, 0), (g * 0.07, 0.125, -0.01), 0.03, 0.004, 0.015, squash=(1, 1, 1.8)), sc.ball((g * 0.055, -0.03, 0.03), 0.035, 0.03)))
    stripes_ = lambda v, sc: np.where((np.sin(v[:, 1] * 160 + v[:, 2] * 60 + geo.noise3(v * 30) * 3) > 0.6)[:, None] & (v[:, 2] < 0.07)[:, None], 0.35, 1.0) * np.ones(3)
    sculpt_head(s, 'cathead', cat, stripes_, 'fur', [((0.036, 0.012, 0.074), (0.017, 0.012, 0.01), '#a8d040', 'gloss')], lambda add: add(geo.ellipsoid((0, -0.018, 0.115), (0.014, 0.01, 0.008), 8, 6), '#402020'))

    def bird(sc):
        neck(sc, 0.045); sc.ball((0, 0.005, 0), (0.07, 0.075, 0.085), 0.03)
    def beak(add):
        add(geo.tube(geo.spline([(0, 0.0, 0.06), (0, -0.005, 0.12), (0, -0.03, 0.16), (0, -0.06, 0.165)], 8), np.linspace(0.035, 0.003, 8), 8), '#e0a030')
        for i in range(5): a = (i - 2) * 0.3; add(geo.tube([(a * 0.05, 0.06, 0.0), (a * 0.12, 0.13, -0.08), (a * 0.16, 0.14, -0.17)], [0.01, 0.022, 0.002], 5, flat=0.3), '#ffffff', 'satin', 'c')
    sculpt_head(s, 'birdhead', bird, spots, 'fur', [((0.05, 0.02, 0.05), (0.016, 0.016, 0.016), '#f0c020', 'gloss')], beak)

    def frog(sc):
        neck(sc, 0.06); sc.ball((0, -0.01, 0.02), (0.11, 0.07, 0.11), 0.03); sc.ball((0, -0.05, 0.05), (0.09, 0.04, 0.08), 0.03)
        sc.mirror(lambda g, _: sc.ball((g * 0.06, 0.05, 0.05), 0.035, 0.02))
    sculpt_head(s, 'froghead', frog, spots, 'gloss', [((0.068, 0.058, 0.068), (0.024, 0.024, 0.024), '#f0a010', 'gloss')])

    def skull(sc):
        sc.limb((0, -0.08, -0.03), (0, -0.17, -0.03), 0.018, 0.02, 0.01)
        sc.ball((0, 0.02, -0.005), (0.072, 0.075, 0.09), 0.02); sc.ball((0, -0.04, 0.05), (0.05, 0.04, 0.045), 0.03)
        sc.mirror(lambda g, _: sc.ball((g * 0.05, -0.025, 0.05), 0.018, 0.02))
        sc.chain([(-0.05, -0.04, 0.0), (-0.04, -0.095, 0.03), (0, -0.105, 0.075), (0.04, -0.095, 0.03), (0.05, -0.04, 0.0)], [0.012] * 5, 0.01)
        sc.mirror(lambda g, _: sc.ball((g * 0.03, -0.005, 0.085), 0.022, 0.008, sub=True)); sc.ball((0, -0.04, 0.095), (0.01, 0.016, 0.02), 0.005, sub=True)
        sc.ball((0, -0.083, 0.07), (0.035, 0.008, 0.04), 0.005, sub=True)
    sculpt_head(s, 'skull', skull, '#e6dcc0', 'bone', [((0.03, -0.005, 0.07), (0.008, 0.008, 0.008), '#ff5020', 'glow')], slot='none', cell=0.004, target=1600)

    def snake(sc):
        neck(sc); sc.ball((0, 0, 0.01), (0.065, 0.06, 0.1), 0.03); sc.limb((0, -0.01, 0.05), (0, -0.02, 0.16), 0.05, 0.03, 0.03, squash=(0.85, 1.4, 1))
        sc.ball((0, -0.06, -0.04), (0.15, 0.13, 0.025), 0.04)
    sculpt_head(s, 'snakehead', snake, spots, 'scale', [((0.045, 0.015, 0.08), (0.013, 0.012, 0.016), '#f0d020', 'glow')])


def skeleton(s):
    """Bare bones along the shared joints."""
    s.grp = 'bones'; J, u = s.J, s.u; col = '#ddd2b4'
    def b(a, c, r0, r1=None, bone=None):
        r1 = r1 or r0; A, C = np.asarray(a), np.asarray(c); pts = [A + (C - A) * f for f in (0, 0.08, 0.3, 0.7, 0.92, 1)]
        s.add('b', geo.tube(pts, np.array([1.1, 1.5, 0.9, 0.9, 1.5, 1.1]) * np.linspace(r0, r1, 6) * u, 6, caps=True), col, bone=bone, kind='bone', slot='none')
    for S in 'LR':
        b(J['upperArm' + S], J['foreArm' + S], 0.016, bone='upperArm' + S); b(J['foreArm' + S], J['hand' + S], 0.013, 0.011, 'foreArm' + S)
        b(J['hand' + S], J['fingers2' + S] + (J['fingers2' + S] - J['hand' + S]) * 0.5, 0.016, 0.008, 'hand' + S)
        b(J['thigh' + S], J['shin' + S], 0.022, 0.02, 'thigh' + S); b(J['shin' + S], J['foot' + S], 0.018, 0.015, 'shin' + S); b(J['foot' + S], J['toe' + S] + [0, 0, 0.05], 0.02, 0.012, 'foot' + S)
        b(J['upperChest'] + [0, 0.1 * u, 0.03], J['upperArm' + S], 0.012, bone='shoulder' + S)
    sp = [J[n] for n in ('hips', 'spine', 'chest', 'upperChest', 'neck')]
    for i, n in enumerate(('hips', 'spine', 'chest', 'upperChest')): b(sp[i] - [0, 0, 0.04], sp[i + 1] - [0, 0, 0.04], 0.02, bone=n)
    b(J['neck'] - [0, 0, 0.03], J['head'], 0.016, bone='neck')
    for i in range(6):
        y = J['upperChest'][1] + 0.07 * u - i * 0.04 * u; w = (0.11 + 0.03 * math.sin(i / 5 * 3)) * u; zc = J['upperChest'][2]
        for g in (1, -1):
            a = np.linspace(0.1, 2.9, 9); pts = np.stack([g * np.sin(a) * w, y - a * 0.015 * u, zc - np.cos(a) * 0.1 * u + 0.03], 1)
            s.add('rib', geo.tube(pts, 0.008 * u, 5), col, bone='upperChest' if i < 3 else 'chest', kind='bone', slot='none')
    for g in (1, -1):
        s.add('pelvis', geo.ellipsoid(J['hips'] + [g * 0.08 * u, 0.02 * u, -0.01], [0.05 * u, 0.06 * u, 0.025 * u], 10, 6), col, bone='hips', kind='bone', slot='none')
        b(J['hips'] + [g * 0.09 * u, -0.02, 0], J['hips'] + [0, -0.08 * u, 0.05], 0.012, bone='hips')
    b(J['upperChest'] + [0, 0.06 * u, 0.12 * u], J['chest'] + [0, 0.0, 0.13 * u], 0.012, bone='upperChest')


def serpent(s):
    """Replaces the legs with a coiled serpent body."""
    s.grp = 'coils'; J, u = s.J, s.u; h = J['spine']
    pts = [h + [0, 0.08, 0.01], h + [0, -0.25, 0.02], [0, 0.4, 0.06], [0.05, 0.16, 0.1], [0.35, 0.13, 0.05], [0.5, 0.12, -0.35], [0.15, 0.11, -0.7], [-0.4, 0.1, -0.65], [-0.6, 0.07, -1.1], [-0.3, 0.04, -1.7]]
    path = geo.spline(np.array(pts) * [u, 1, u], 48); r = np.interp(np.linspace(0, 1, 48), [0, 0.15, 0.4, 0.8, 1], [0.13, 0.16, 0.14, 0.09, 0.01]) * u
    v, t, uv = geo.tube(path, r, 12, caps=True, up=(1, 0, 0))
    W = np.zeros((len(v), len(BONES))); top = sstep(h[1] - 0.3, h[1], v[:, 1]); W[:, BI['spine']] = top; W[:, BI['hips']] = 1 - top
    col = np.where((np.sin(uv[:, 0] * 90) > 0.5)[:, None], 0.6, 1.0) * np.ones((1, 3))
    s.tag(s.clothe('coils', v, t, W, lambda w: col, 'scale'), 'skin')


# ------------------------------------------------------------------ skin
def skin(s):
    n0 = len(s.parts)
    s.bare = (gw(*ARMS)[:NB] > 0.3) | ((gw('upperChest', 'shoulderL', 'shoulderR', 'chest')[:NB] > 0.3) & (s.v[:NB, 1] > s.J['neck'][1] - 0.13 * s.u))
    s.hidden[:] = False; s.bodybudget = 2400
    s.finish_skin(s.brow, '#2a201a', 'brownlight')
    new = [p for p in s.parts if not hasattr(p, 'grp')]
    img = new[0].tex; L = np.median(img[..., :3].reshape(-1, 3), 0)
    ref = np.array([0.80, 0.62, 0.50])
    fixed = img.copy(); fixed[..., :3] = np.clip(img[..., :3] / L * ref, 0, 1)
    for p in new:
        if p.name == 'skin':
            p.tex = fixed; s.tag(p, 'skin', 'head')
            if p.px <= 128:
                c = p.v[p.t].mean(1); x0 = s.J['upperArmL'][0]; xm = s.J['foreArmL'][0]; xh = s.J['handL'][0] - 0.01
                ax = np.abs(c[:, 0]); s.parts.remove(p)
                nk = (ax < 0.09 * s.u) & (c[:, 1] > s.J['neck'][1] - 0.1 * s.u)
                for nm, m in (('hands', ax > xh), ('forearms', (ax > xm) & (ax <= xh)), ('upperarms', (ax > x0) & (ax <= xm)), ('neckskin', nk), ('chestskin', (ax <= x0) & ~nk)):
                    if not m.any(): continue
                    used, inv = np.unique(p.t[m], return_inverse=True)
                    q = Part('skin', p.v[used], inv.reshape(-1, 3), p.uv[used], p.W[used], fixed, 'skin', 128, n=p.n[used]); s.parts.append(s.tag(q, 'skin', nm))
        elif p.kind == 'eye':
            s.tag(p, 'none', 'eyes')
        else: s.tag(p, 'none', 'eyes')


# ------------------------------------------------------------------ export
def export(s, preview=False):
    parts = [p for p in s.parts if len(p.t)]
    # drop unused vertices
    for p in parts:
        used, inv = np.unique(p.t, return_inverse=True)
        if len(used) < len(p.v):
            p.v, p.n, p.uv, p.W, p.t = p.v[used], p.n[used], p.uv[used], p.W[used], inv.reshape(-1, 3)
            if p.col is not None: p.col = p.col[used]
            if p.E: p.E = {k: e[used] for k, e in p.E.items()}
    # atlas, sharing identical images
    A = 2048; tiles = {}; rects = {}
    white = np.ones((8, 8, 4), np.float32)
    for p in parts:
        if getattr(p, 'woven', False): p.tex = white
        key = id(p.tex); uv = np.clip(p.uv, 0, 1); H = p.tex.shape[0]
        if key in tiles: tiles[key][1].append(p); tiles[key][2] = max(tiles[key][2], p.px); continue
        tiles[key] = [p.tex, [p], p.px]
    boxes = []
    for key, (img, ps, px) in tiles.items():
        uv = np.clip(np.concatenate([p.uv for p in ps]), 0, 1); H = img.shape[0]; lo, hi = uv.min(0), uv.max(0)
        if H <= 8 or (hi - lo).max() > 0.9: lo, hi = np.zeros(2), np.ones(2)
        x0, x1 = int(lo[0] * H), min(H, max(int(math.ceil(hi[0] * H)), int(lo[0] * H) + 2)); y0, y1 = int((1 - hi[1]) * H), min(H, max(int(math.ceil((1 - lo[1]) * H)), int((1 - lo[1]) * H) + 2))
        crop = img[y0:y1, x0:x1]; sc = px / max(crop.shape[:2]) * (1.4 if px >= 512 else 1)
        boxes.append((key, crop, (x0, y0, x1, y1, H), max(8, int(crop.shape[1] * sc)), max(8, int(crop.shape[0] * sc))))
    f = 1.5
    while True:
        x = y = rowh = 0; ok = True; rects = {}
        for key, crop, bx, w, h in sorted(boxes, key=lambda b: -b[4]):
            w, h = max(8, int(w * f)), max(8, int(h * f))
            if x + w + 4 > A: x = 0; y += rowh; rowh = 0
            if y + h + 4 > A: ok = False; break
            rects[key] = (x + 2, y + 2, w, h); x += w + 4; rowh = max(rowh, h + 4)
        if ok: break
        f *= 0.93
    atlas = np.ones((A, A, 4), np.float32)
    for key, crop, (x0, y0, x1, y1, H), _, _ in boxes:
        x, y, w, h = rects[key]
        im = np.asarray(Image.fromarray((np.clip(crop, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS), np.float32) / 255
        atlas[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(im, ((2, 2), (2, 2), (0, 0)), mode='edge')
        for p in tiles[key][1]:
            uv = np.clip(p.uv, 0, 1); p.auv = np.stack([(x + (uv[:, 0] * H - x0) / (x1 - x0) * w) / A, (y + ((1 - uv[:, 1]) * H - y0) / (y1 - y0) * h) / A], 1)
    groups = {}
    for p in parts: groups.setdefault(p.grp, []).append(p)
    order = [p for g in groups.values() for p in g]
    bl.reset()
    bodyv = s.v[:NB]; aos = {}
    for g, ps in groups.items():
        off = np.cumsum([0] + [len(p.v) for p in ps]); V = np.concatenate([p.v for p in ps]); N = np.concatenate([p.n for p in ps])
        occ = [p.t + o for p, o in zip(ps, off) if p.occl and p.kind not in ('hair', 'card')]
        ov = np.concatenate([V, bodyv]); ot = np.concatenate(occ + [BT[::1] + len(V)]) if occ else BT + len(V)
        if g in ('head',): ot = np.concatenate(occ) if occ else BT + len(V)
        ao = bl.ao_rays(V, N, None, rays=10, dist=0.16, occluders=(ov, ot), bias=0.004)
        for i, p in enumerate(ps):
            a = ao[off[i]:off[i + 1]]
            p.ao = np.ones(len(a)) if p.kind == 'glow' else 0.8 + 0.2 * a if p.kind == 'eye' else 0.6 + 0.4 * a if p.kind in ('hair', 'card') else 0.45 + 0.55 * a if p.kind == 'skin' else 0.35 + 0.65 * a
    off = np.cumsum([0] + [len(p.v) for p in order]); cat = lambda f: np.concatenate([f(p) for p in order])
    V, N, UV, W = cat(lambda p: p.v), cat(lambda p: p.n), cat(lambda p: p.auv), cat(lambda p: p.W)
    C = cat(lambda p: p.col if p.col is not None else np.ones((len(p.v), 3))); AO = cat(lambda p: p.ao)
    K = cat(lambda p: np.full(len(p.v), KIND[p.kind] + ((32 if p.kind in ('cloth', 'knit', 'satin', 'two') else 64) if getattr(p, 'woven', False) else 0)))
    SL = cat(lambda p: np.full(len(p.v), p.slot))
    T = np.concatenate([p.t + o for p, o in zip(order, off)])
    meta = {}; i0 = 0; vi = 0
    for g, ps in groups.items():
        n = sum(len(p.t) for p in ps) * 3; nv = sum(len(p.v) for p in ps); meta[g] = [i0, n, vi, nv]; i0 += n; vi += nv
    top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
    wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
    os.makedirs(f'{OUT}/cast', exist_ok=True); save_img(atlas, f'cast/{s.name}.webp', q=78)
    pk = Pack(kind='doll', bones=BONES, parents=[BI[PARENT[b]] if PARENT[b] else -1 for b in BONES], height=s.h, eye=[round(float(x), 4) for x in (s.eyeL + s.eyeR) / 2], marks={}, expr=[], parts=meta)
    pk.add('joints', np.array([s.J[b] for b in BONES]), 'f4'); pk.quant('pos', V); pk.nrm('nrm', N); pk.add('uv', np.round(UV * 65535), 'u2')
    pk.add('si', top, 'u1'); pk.add('sw', wq, 'u1'); pk.add('col', np.concatenate([np.round(np.clip(C, 0, 1) * 255), np.round(AO * 255)[:, None]], 1), 'u1')
    pk.add('kind', K, 'u1'); pk.add('slot', SL, 'u1'); pk.idx('tri', T)
    D = {k: np.concatenate([p.E[k] if p.E and k in p.E else np.zeros_like(p.v) for p in order]) for k in s.E}
    mask = np.where(np.max([np.linalg.norm(d, axis=1) for d in D.values()], 0) > 3e-4)[0]
    pk.add('emask', mask, 'u4'); pk.meta['expr'] = list(D)
    for k, d in D.items(): pk.quant('e.' + k, d[mask], 1 / 100000)
    pk.save(f'cast/{s.name}.bin'); print(s.name, len(V), 'verts', len(T), 'tris', {g: m[1] // 3 for g, m in meta.items()}, flush=True)


def make(name):
    s = Doll(name)
    for g, f in G.items(): s.grp = g; f(s)
    for k in HAIR: hair(s, k)
    scalp(s); locs(s); features(s); creature_heads(s); skeleton(s); serpent(s); skin(s)
    export(s)


if __name__ == '__main__':
    for n in [a for a in args() if a in FRAMES] or list(FRAMES): make(n)
