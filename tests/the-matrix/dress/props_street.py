"""Street, alley and subway clutter."""
import math, random, bmesh
from mathutils import Vector, Matrix, noise
from kitlib import *


def nz(x, y, z, s=0):
    return noise.noise(Vector((x + s * 13.1, y + s * 7.7, z + s * 3.3)))


def lying(K, r, length, yaw=0):
    """Context for a lathe-built object lying on its side."""
    return K.at(T(0, r, 0, ry=yaw) @ T(0, 0, -length / 2, rx=90))


# ------------------------------------------------------------------ litter
def crumple_ball(K, c, r, mat, seed, s=(1, .8, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    rng = random.Random(seed)
    dents = [(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized(), rng.uniform(0.3, 0.55)) for _ in range(6)]
    for v in bm.verts:
        d = v.co.normalized(); k = 0.9 + 0.25 * rng.random() + 0.3 * nz(d.x * 1.5, d.y * 1.5, d.z * 1.5, seed)
        for dn, dd in dents:
            k -= dd * max(0, d.dot(dn) - 0.55) * 1.6
        v.co = Vector((d.x * s[0], max(-0.6, d.y) * s[1], d.z * s[2])) * r * max(0.45, k)
    uvl = bm.loops.layers.uv.new('uv')
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = (0.5 + l.vert.co.x / r * 0.4 + l.vert.co.y / r * 0.1, 0.5 + l.vert.co.z / r * 0.4)
    return K.add(bm, mat, uv='keep', smooth=30, weighted=False, m=Matrix.Translation(c))


@prop('paper_ball', flat=1, tags='litter')
def _(K, R):
    crumple_ball(K, (0, 0.04, 0), 0.038, L('doc', '#b4b0a4'), 1)


@prop('news_ball', flat=1, tags='litter')
def _(K, R):
    crumple_ball(K, (0, 0.06, 0), 0.065, L('news2', '#c8c4b8'), 2, (1.2, .8, 1))


def wavy(seed, amp, curl=0.0, fold=0.0):
    def h(u, v):
        y = amp * (0.5 + nz(u * 2.2, v * 2.2, 0, seed)) + curl * ((u - .5) ** 2 * 4) * (0.4 + v)
        return y + fold * max(0, 1 - abs(u - .5) * 2)
    return h


@prop('newspaper', flat=1, tags='litter paper')
def _(K, R):
    K.sheet(0.38, 0.3, L('news1'), 6, 4, wavy(3, 0.012, 0.02, 0.012), back=L('news2'))
    K.sheet(0.36, 0.29, L('news2'), 4, 3, wavy(4, 0.01, 0.03), m=T(0.05, 0.012, 0.03, ry=25))


@prop('news_folded', flat=1, tags='litter paper')
def _(K, R):
    K.box((0, 0.012, 0), (0.3, 0.024, 0.38), L('pages', '#b0aa9a'), b=0.008, seg=2, faces={'+y': L('news1')})


@prop('news_bundle', tags='paper stack')
def _(K, R):
    for i in range(5):
        K.box((R.uniform(-.01, .01), 0.025 + i * 0.045, R.uniform(-.01, .01)), (0.3, 0.044, 0.4), paper('#a8a294'), b=0.006, m=None, faces={'+y': L('news1')} if i == 4 else None)
    for a in (0, 1):
        K.box((0, 0.115, 0), (0.325, 0.235, 0.006) if a else (0.006, 0.235, 0.425), cloth('#8a7a5a'), b=0)


@prop('sheet', flat=1, tags='litter paper')
def _(K, R):
    K.sheet(0.21, 0.297, L('doc'), 3, 4, wavy(5, 0.006, 0.015))


@prop('sheets', flat=1, tags='litter paper')
def _(K, R):
    for i in range(5):
        K.sheet(0.21, 0.297, L(['doc', 'note', 'doc', 'news2', 'doc'][i]), 2, 3, wavy(10 + i, 0.006, 0.012), m=T(R.uniform(-.3, .3), 0.004 * i, R.uniform(-.3, .3), ry=R.uniform(0, 360)))


@prop('flyer_ground', flat=1, tags='litter paper')
def _(K, R):
    K.sheet(0.15, 0.21, L('magazine', '#c8c0b0'), 2, 3, wavy(7, 0.008, 0.02), back=paper())


def can(K, lab, crush=0.0, seed=0):
    r, h = 0.033, 0.122
    if crush:
        prof = [(0, 0.004), (0.026, 0.0), (r, 0.012), (r, 0.04), (r, 0.06), (r, 0.08), (r, 0.106), (0.027, h), (0, 0.118)]; lab_ = [((2, 6), L(lab)), ((7, 8), L('canlid'))]
    else:
        prof = [(0, 0.004), (0.026, 0.0), (r, 0.012), (r, 0.106), (0.027, h), (0, 0.118)]; lab_ = [((2, 3), L(lab)), ((4, 5), L('canlid'))]
    p = K.lathe(prof, chrome('#b8babc', .3), 10, label=lab_)
    if crush:
        for v in p.bm.verts:
            t = v.co.y / h; k = 1 - crush * math.exp(-((t - .5) / .22) ** 2) * (0.6 + 0.6 * nz(v.co.x * 40, v.co.y * 30, v.co.z * 40, seed))
            v.co.x *= k; v.co.z *= (2 - k) * 0.9 + 0.1 * k; v.co.y *= 1 - crush * 0.5; v.co.x += crush * 0.02 * math.sin(t * 3)


for _i in range(1, 5):
    def _mk(i):
        @prop(f'can{i}', tags='litter can', on='top')
        def _(K, R): can(K, f'can{i}')
        if i <= 3:
            @prop(f'can{i}_down', flat=1, tags='litter can')
            def _(K, R):
                with lying(K, 0.033, 0.122):
                    can(K, f'can{i}')
    _mk(_i)


@prop('can_crushed', flat=1, tags='litter can')
def _(K, R):
    with lying(K, 0.03, 0.09):
        can(K, 'can1', 0.55, 3)


def cup(K, lab='cup', lid=True, h=0.11):
    prof = [(0, 0), (0.029, 0), (0.044, h)] + ([] if lid else [(0.041, h), (0.03, 0.02), (0, 0.02)])
    K.lathe(prof, paper('#cfcabd'), 10, label=[((1, 2), L(lab))])
    if lid:
        K.lathe([(0.044, h - 0.004), (0.047, h + 0.004), (0.04, h + 0.008), (0.037, h + 0.016), (0, h + 0.014)], plastic('#d0ccc4' if lab == 'cup' else '#b8bcc0', .35), 10)


@prop('cup', on='top', tags='litter cup')
def _(K, R): cup(K)


@prop('cup_down', flat=1, tags='litter cup')
def _(K, R):
    with K.at(T(0, 0.036, -0.05, rx=82)):
        cup(K, 'cup', False)


@prop('soda_cup', on='top', tags='litter cup')
def _(K, R):
    cup(K, 'cup2', True, 0.16); K.cyl((0.005, 0.15, 0), (0.02, 0.24, 0.01), 0.003, plastic('#a03028'), 5)


def bottle(K, glass='#3a2410', lab='bottlelabel', s=1.0):
    prof = [(0, 0.0), (0.03, 0), (0.031, 0.03), (0.031, 0.125), (0.027, 0.145), (0.015, 0.178), (0.013, 0.218), (0.015, 0.228), (0, 0.226)]
    K.lathe([(r * s, y * s) for r, y in prof], plastic(glass, .08, wear=0), 10, label=[((2, 3), L(lab))])


@prop('bottle', on='top', tags='litter bottle')
def _(K, R): bottle(K)


@prop('bottle_green', on='top', tags='litter bottle')
def _(K, R): bottle(K, '#1f3a22')


@prop('bottle_down', flat=1, tags='litter bottle')
def _(K, R):
    with lying(K, 0.031, 0.23):
        bottle(K)


@prop('wine_bottle', on='top', tags='bottle')
def _(K, R):
    prof = [(0, 0.01), (0.03, 0), (0.037, 0.008), (0.037, 0.06), (0.037, 0.16), (0.037, 0.19), (0.03, 0.215), (0.016, 0.24), (0.015, 0.3), (0.016, 0.305), (0, 0.305)]
    K.lathe(prof, plastic('#18241a', .08, wear=0), 14, label=[((3, 4), L('bottlelabel'))])
    K.post(0, 0.26, 0, 0.0165, 0.047, plastic('#5a1a1c', .4), n=10)


def pet(K, crush=0):
    prof = [(0, 0.004), (0.024, 0), (0.033, 0.015), (0.031, 0.07), (0.032, 0.13), (0.028, 0.165), (0.014, 0.198)]
    p = K.lathe(prof, plastic('#8fa4ac', .12, wear=0), 10, label=[((3, 4), L('waterlabel'))])
    if crush:
        for v in p.bm.verts:
            t = v.co.y / 0.2; k = math.exp(-((t - .5) / .25) ** 2)
            v.co.x *= 1 + 0.3 * k; v.co.z *= 1 - 0.6 * k; v.co.z += 0.01 * nz(v.co.x * 50, v.co.y * 30, 0)
    K.lathe([(0.016, 0.196), (0.0155, 0.212), (0, 0.213)], plastic('#2c5a9a', .4), 8)


@prop('pet_bottle', on='top', tags='litter bottle')
def _(K, R): pet(K)


@prop('pet_down', flat=1, tags='litter bottle')
def _(K, R):
    with lying(K, 0.03, 0.21):
        pet(K, 1)


@prop('takeaway', flat=1, tags='litter food')
def _(K, R):
    w = L('takeaway')
    K.box((0, 0.05, 0), (0.075, 0.1, 0.06), paper('#cfcabd'), b=0.003, taper=(1.3, 1.3), faces={'+z': w, '-z': w, '+x': w, '-x': w})
    K.sheet(0.09, 0.05, paper('#cfcabd'), 1, 1, m=T(0, 0.11, 0.055, rx=20))
    K.sheet(0.09, 0.05, paper('#c8c3b6'), 1, 1, m=T(0, 0.115, -0.05, rx=-50))


@prop('clamshell', flat=1, tags='litter food')
def _(K, R):
    f = plastic('#cfcabd', .6)
    K.box((0, 0.02, 0), (0.14, 0.04, 0.14), f, b=0.008, taper=(1.15, 1.15))
    with K.at(T(0, 0.04, -0.08, rx=-35)):
        K.box((0, 0.018, 0.08), (0.16, 0.036, 0.16), f, b=0.01, taper=(0.88, 0.88))


@prop('chips', flat=1, tags='litter food')
def _(K, R):
    def fn(u, v):
        a = u * math.tau; w = 0.07 * (0.9 + 0.1 * math.sin(v * 3)); t = 0.028 * math.sin(v * math.pi) ** 0.6 + 0.002
        k = 1 + 0.25 * nz(u * 6, v * 5, 0, 4)
        return (math.cos(a) * w, math.sin(a) * t * k + 0.03, (v - .5) * 0.2)
    K.blob(fn, L('chips'), 10, 6)


@prop('pizza_box', tags='litter food box')
def _(K, R):
    K.base(0, 0, 0, 0.4, 0.045, 0.4, card('#a89878'), b=0.004, faces={'+y': L('pizza')})


@prop('pizza_stack', tags='food box')
def _(K, R):
    for i in range(4):
        with K.at(T(R.uniform(-.02, .02), i * 0.046, R.uniform(-.02, .02), ry=R.uniform(-12, 12))):
            K.base(0, 0, 0, 0.4, 0.045, 0.4, card('#a89878'), b=0.004, faces={'+y': L('pizza')})


@prop('butts', flat=1, tags='litter tiny')
def _(K, R):
    for i in range(5):
        x, z, a = R.uniform(-.15, .15), R.uniform(-.15, .15), R.uniform(0, 6.3); d = Vector((math.cos(a), 0, math.sin(a))) * 0.014; c = Vector((x, 0.004, z))
        K.cyl(c - d, c, 0.004, paper('#b07a40'), 3, caps=False); K.cyl(c, c + d * 0.8, 0.004, paper('#c8c4b8'), 3, caps=False)


@prop('wrapper', flat=1, tags='litter tiny')
def _(K, R):
    crumple_ball(K, (0, 0.015, 0), 0.04, M('film', '#9a968c', .35, tint=True), 9, (1.4, .45, 1))


def leaf(K, x, y, z, s, yaw, tilt, col, seed):
    R = random.Random(seed); bend = R.uniform(0.1, 0.5)
    def shape(u, v):
        w = math.sin(v * math.pi) ** 0.8 * 0.32 + 0.02
        return ((u - .5) * 2 * w * s, (.5 - v) * s)
    K.sheet(s, s, L('leaf', col), 2, 2, lambda u, v: (abs(u - .5) * 0.22 + (v - .5) ** 2 * bend) * s, shape=shape, m=T(x, y, z, ry=yaw, rx=tilt), two=True)


@prop('leaves', flat=1, tags='leaves')
def _(K, R):
    for i in range(12 if not K.lod else 6):
        a, d = R.uniform(0, 6.3), abs(R.gauss(0, 0.22))
        g = R.uniform(0.75, 1.0); leaf(K, math.cos(a) * d, 0.004 + i * 0.0015, math.sin(a) * d, R.uniform(0.07, 0.12), R.uniform(0, 360), R.uniform(-8, 8), (g, g * R.uniform(.8, 1), g * .8), i)


@prop('leaf_pile', flat=1, tags='leaves')
def _(K, R):
    for i in range(24 if not K.lod else 12):
        a, d = R.uniform(0, 6.3), abs(R.gauss(0, 0.16))
        g = R.uniform(0.7, 1.0); leaf(K, math.cos(a) * d * 1.5, 0.01 + max(0, 0.07 - d * 0.3) * R.random(), math.sin(a) * d, R.uniform(0.08, 0.13), R.uniform(0, 360), R.uniform(-25, 25), (g, g * .9, g * .75), i)


@prop('weeds', flat=1, tags='leaves plant')
def _(K, R):
    for i in range(12 if not K.lod else 6):
        a = R.uniform(0, 6.3); L_ = R.uniform(0.1, 0.24); lean = R.uniform(0.3, 1.0); g = R.uniform(.7, 1.1)
        ca, sa = math.cos(a), math.sin(a)
        def h(u, v, ca=ca, sa=sa, L_=L_, lean=lean):
            w = (u - .5) * 0.026 * (1 - v * 0.9); o = 0.02 + lean * L_ * v * v * 0.8
            return (ca * o - sa * w, L_ * v * (1 - 0.3 * lean * v), sa * o + ca * w)
        K.sheet(0.02, L_, M('plain', (0.36 * g, 0.44 * g, 0.22 * g), .7, wear=0), 1, 3, h)


# ------------------------------------------------------------------ bags
def sack(K, r, h, mat, seed, s=(1, 1, 1), knot=True, slump=0.0):
    def fn(u, v):
        a = u * math.tau
        prof = math.sin(min(1, v * 1.15 + 0.12) * math.pi * 0.93) ** 0.55
        prof = 0.55 + 0.45 * prof if v < 0.5 else max(0.08, math.cos((v - 0.5) / 0.5 * math.pi / 2) ** 0.8 * (1 - 0.75 * max(0, v - 0.75) * 4 * 0.6))
        if v > 0.8:
            prof *= 1 - (v - 0.8) / 0.2 * 0.75
        ca, sa = math.cos(a), math.sin(a)
        lump = 1 + 0.16 * nz(ca * 1.3, v * 2.5, sa * 1.3, seed) + 0.06 * nz(ca * 4, v * 7, sa * 4, seed + 1)
        fold = 1 + 0.10 * math.sin(a * 7 + seed) * max(0, v - 0.55) * 2.2
        rr = r * prof * lump * fold
        y = h * v * (1 - 0.1 * (1 - prof)) ; y = max(0.0, y - h * 0.04)
        return (ca * rr * s[0] + slump * v * v * r, y * s[1], sa * rr * s[2])
    K.blob(fn, mat, 16, 10)
    if knot:
        top = sum((Vector(fn(i / 8, 1.0)) for i in range(8)), Vector()) / 8
        K.ball(top, r * 0.1, mat, 1, 0.3, seed=seed, s=(1, 0.8, 1))
        for k in (-1, 1):
            K.sheet(r * 0.25, r * 0.3, mat, 1, 2, lambda u, v: 0.015 * math.sin(v * 3), shape=lambda u, v: ((u - .5) * r * (0.1 + 0.22 * v), -v * r * 0.3), m=T(top.x, top.y, top.z, ry=k * 80 + seed * 40, rx=25))


BAG = M('film', '#222324', .4)


@prop('trash_bag', tags='bag trash', group='bags')
def _(K, R): sack(K, 0.3, 0.68, BAG, 1)


@prop('trash_bag2', tags='bag trash', group='bags')
def _(K, R): sack(K, 0.32, 0.55, M('film', '#23262a', .38), 2, (1.15, 1, 0.95), slump=0.3)


@prop('trash_bag3', tags='bag trash', group='bags')
def _(K, R): sack(K, 0.26, 0.6, M('film', '#3c4a40', .4), 3, slump=-0.2)


@prop('bag_lying', tags='bag trash', group='bags')
def _(K, R):
    with K.at(T(0, 0.2, -0.35, rx=90)):
        sack(K, 0.3, 0.75, BAG, 4, (1.1, 1, 0.72))


@prop('bag_heap', tags='bag trash heap', shadow=1)
def _(K, R):
    with K.at(T(-0.3, 0, 0)): sack(K, 0.32, 0.7, BAG, 5)
    with K.at(T(0.3, 0, 0.05, ry=80)): sack(K, 0.3, 0.6, M('film', '#26282a', .36), 6, slump=0.3)
    with K.at(T(0.0, 0.42, -0.02, rz=70, ry=20)): sack(K, 0.27, 0.6, BAG, 7)
    with K.at(T(0.05, 0, 0.42, ry=30)): sack(K, 0.24, 0.45, M('film', '#4a4c48', .4), 8)


@prop('carrier_bag', tags='bag litter')
def _(K, R):
    m = M('film', '#b8b6ae', .4, tint=True)
    sack(K, 0.16, 0.34, m, 11, (1.1, 1, 0.75), knot=False, slump=0.2)
    for k in (-1, 1):
        K.tube([(-0.06, 0.28, k * 0.03), (-0.05, 0.42, k * 0.02), (0.08, 0.43, k * 0.02), (0.1, 0.28, k * 0.03)], 0.008, m, 4, bend=0.05)


@prop('paper_bag', tags='bag litter', on='top')
def _(K, R):
    m = card('#9a7c58')
    def fn(u, v):
        a = u * math.tau; ca, sa = math.cos(a), math.sin(a)
        k = 1 / max(abs(ca), abs(sa)) ** 0.8; w = 1 + 0.06 * nz(ca * 2, v * 3, sa * 2, 3)
        pinch = 1 - 0.5 * max(0, v - 0.7) / 0.3
        return (ca * k * 0.13 * w, v * 0.36, sa * k * 0.085 * w * pinch)
    K.blob(fn, m, 16, 6)
    K.cyl((-0.13, 0.36, 0), (0.13, 0.365, 0), 0.025, m, 8)


@prop('sandbag', tags='bag')
def _(K, R):
    for i, (x, y, z, a) in enumerate([(-0.28, 0, 0, 3), (0.28, 0, 0.02, -4), (0, 0.13, 0, 8)]):
        def fn(u, v, i=i):
            t = u * math.tau; e = math.sin(v * math.pi) ** 0.5
            return ((v - .5) * 0.56, 0.075 + math.sin(t) * 0.075 * (0.35 + 0.65 * e) + 0.01 * nz(u * 5, v * 5, i), math.cos(t) * 0.17 * (0.8 + 0.2 * e))
        K.blob(fn, cloth('#7d7058'), 10, 6, m=T(x, y, z, ry=a))


# ------------------------------------------------------------------ boxes and crates
def cbox(K, s, lab='box1', col='#8f7050', top='box2', at=(0, 0, 0), yaw=0, dent=0.0):
    m = card(col)
    with K.at(T(*at, ry=yaw)):
        f = {'+z': L(lab), '-z': L(lab), '+y': L(top)} if lab else {'+y': L(top)}
        K.base(0, 0, 0, *s, m, b=0.008, faces=f, skip=('-y',) if at[1] == 0 else ())


@prop('box_s', tags='box cardboard', on='floor')
def _(K, R): cbox(K, (0.36, 0.26, 0.28), 'box1')


@prop('box_m', tags='box cardboard')
def _(K, R): cbox(K, (0.5, 0.38, 0.4), 'box3')


@prop('box_l', tags='box cardboard', shadow=1)
def _(K, R): cbox(K, (0.62, 0.55, 0.5), 'box1', '#86704f')


@prop('box_flatpack', tags='box cardboard')
def _(K, R): cbox(K, (0.7, 0.16, 0.45), None)


def open_box(K, s, col='#8a6c4c', fill=True, seed=0):
    R = random.Random(seed); sx, sy, sz = s; m = card(col); t = 0.006
    K.base(0, 0, 0, sx, t, sz, m, b=0)
    for k, (w, d, a) in enumerate([(sx, sz / 2, 0), (sz, sx / 2, 90), (sx, sz / 2, 180), (sz, sx / 2, 270)]):
        with K.at(T(ry=a)):
            K.base(0, 0, d, w, sy, t, m, b=0, faces={'+z': L('box1')} if k == 0 else None)
            fl = min(sx, sz) * 0.48; ang = R.uniform(-30, 50) if k % 2 else R.uniform(60, 120)
            with K.at(T(0, sy, d, rx=ang)):
                # flap hinged on the top edge, rotated outward
                K.box((0, fl / 2, 0), (w * 0.98, fl, t * 0.8), m, b=0)
    if fill:
        for i in range(4):
            crumple_ball(K, (R.uniform(-.25, .25) * sx, sy * R.uniform(.6, .85), R.uniform(-.25, .25) * sz), min(sx, sz) * 0.24, L('news2') if i % 2 else paper('#b0a898'), seed + i)
        K.base(0, 0.01, 0, sx * 0.96, sy * 0.6, sz * 0.96, card('#5a4630'), b=0)


@prop('box_open', tags='box cardboard')
def _(K, R): open_box(K, (0.48, 0.34, 0.38), seed=3)


@prop('box_stack', tags='box cardboard stack', shadow=1)
def _(K, R):
    cbox(K, (0.6, 0.45, 0.45), 'box3'); cbox(K, (0.5, 0.36, 0.4), 'box1', at=(0.03, 0.45, 0), yaw=8); cbox(K, (0.34, 0.24, 0.3), None, '#9a7c5a', at=(-0.04, 0.81, 0.02), yaw=-14)
    cbox(K, (0.4, 0.3, 0.36), 'box1', at=(0.56, 0, 0.05), yaw=20)


@prop('cardboard_flat', flat=1, tags='cardboard litter')
def _(K, R):
    K.sheet(0.9, 0.6, card('#86704f'), 6, 4, lambda u, v: 0.012 + 0.02 * abs(math.sin(u * 3.1)) * (u > .5) + 0.01 * nz(u * 3, v * 3, 0), thick=0.006)
    K.sheet(0.5, 0.4, L('box3'), 3, 3, lambda u, v: 0.03 * v * v, m=T(0.15, 0.03, 0.05, ry=20), back=card('#7a6248'))


@prop('cardboard_lean', tags='cardboard', wall=1)
def _(K, R):
    for i in range(3):
        K.sheet(0.8 - i * 0.1, 0.9 - i * 0.12, card('#86704f') if i else L('box1'), 3, 3, lambda u, v: 0.01 * math.sin(u * 5 + i), m=T(i * 0.08, 0.45 - i * 0.06, 0.12 + i * 0.05, rx=75 - i * 3), thick=0.006, back=card('#7a6248'))


def wood_crate(K, s, col='#7d6448', seed=0):
    sx, sy, sz = s; m = wood(col); t = 0.02; fw = 0.07
    K.base(0, 0.01, 0, sx - 0.03, sy - 0.02, sz - 0.03, m, b=0, faces={k: L('crate') for k in ('+z', '-z', '+x', '-x')})
    for x in (-1, 1):
        for z in (-1, 1):
            K.base(x * (sx / 2 - fw / 2 + 0.005), 0, z * (sz / 2 - t / 2 + 0.005), fw, sy, t, m, b=0.004)
            K.base(x * (sx / 2 - t / 2 + 0.005), 0, z * (sz / 2 - fw / 2 + 0.005), t, sy, fw, m, b=0)
    for y in (0, sy - fw):
        for z in (-1, 1):
            K.base(0, y, z * (sz / 2 - t / 2 + 0.008), sx, fw, t, m, b=0.004); K.base(z * (sx / 2 - t / 2 + 0.008), y, 0, t, fw, sz, m, b=0)
    if not K.lod:
        L_ = math.hypot(sx - 2 * fw, sy - 2 * fw); a = math.degrees(math.atan2(sy - 2 * fw, sx - 2 * fw))
        for z in (-1, 1):
            K.box((0, 0, 0), (L_, fw * 0.8, t), m, b=0.003, m=T(0, sy / 2, z * (sz / 2 - t / 2 + 0.004), rz=a))


@prop('crate', tags='crate wood', shadow=1)
def _(K, R): wood_crate(K, (0.7, 0.6, 0.6))


@prop('crate_l', tags='crate wood', shadow=1)
def _(K, R): wood_crate(K, (1.0, 0.8, 0.8), '#6e5c48')


@prop('crate_s', tags='crate wood')
def _(K, R): wood_crate(K, (0.45, 0.4, 0.4), '#8a7050')


def slat_crate(K, s=(0.5, 0.26, 0.34), col='#9a8060', produce=None, seed=0):
    sx, sy, sz = s; m = wood(col); R = random.Random(seed)
    K.base(0, 0, 0, sx, 0.012, sz, m, b=0)
    for x in (-1, 1):
        for z in (-1, 1):
            K.base(x * (sx / 2 - 0.02), 0, z * (sz / 2 - 0.02), 0.03, sy, 0.03, m, b=0)
    for j in range(3):
        y = 0.02 + j * (sy - 0.02) / 3; hh = (sy - 0.02) / 3 * 0.72
        for k in (-1, 1):
            K.base(0, y, k * sz / 2, sx, hh, 0.01, m, b=0); K.base(k * sx / 2, y, 0, 0.01, hh, sz, m, b=0)
    if produce:
        K.base(0, 0.01, 0, sx - 0.03, sy * 0.7, sz - 0.03, M('plain', produce, .6), b=0)
        c = hexc(produce)
        for i in range(5 if not K.lod else 3):
            for j in range(3 if not K.lod else 2):
                nx, nz_ = (5, 3) if not K.lod else (3, 2); g = R.uniform(.8, 1.1)
                K.ball(((i - (nx - 1) / 2) * sx / (nx + .5), sy * 0.82 + R.uniform(0, .03), (j - (nz_ - 1) / 2) * sz / (nz_ + .5)), 0.045 if not K.lod else 0.07, plastic(tuple(min(1, q * g) for q in c), .45, wear=0), 1, 0.1, seed=i * 3 + j)


@prop('fruit_crate', tags='crate market')
def _(K, R): slat_crate(K)


@prop('fruit_crate_full', tags='crate market produce')
def _(K, R): slat_crate(K, produce='#b8642a', seed=1)


@prop('veg_crate_full', tags='crate market produce')
def _(K, R): slat_crate(K, produce='#5e7a34', seed=2)


@prop('market_stack', tags='crate market stack', shadow=1)
def _(K, R):
    for i in range(3):
        with K.at(T(R.uniform(-.02, .02), i * 0.265, 0, ry=R.uniform(-5, 5))):
            slat_crate(K, produce='#9a3a2a' if i == 2 else None, seed=i)
    with K.at(T(0.56, 0, 0.05, ry=10)):
        slat_crate(K, produce='#b89a3a', seed=5)


def milk_crate(K, col):
    m = plastic(col, .5, tint=True, wear=.4); sx, sy, sz = 0.33, 0.28, 0.33
    K.base(0, 0, 0, sx, 0.015, sz, m, b=0)
    for a in range(4):
        with K.at(T(ry=a * 90)):
            z = sz / 2 - 0.008
            K.base(0, 0, z, sx, 0.05, 0.016, m, b=0); K.base(0, sy - 0.04, z, sx, 0.04, 0.016, m, b=0); K.base(0, 0.13, z, sx, 0.02, 0.012, m, b=0)
            for i in range(4 if not K.lod else 3):
                n = 4 if not K.lod else 3
                K.base(-sx / 2 + 0.012 + i * (sx - 0.024) / (n - 1), 0, z, 0.022 if i in (0, n - 1) else 0.012, sy if i in (0, n - 1) else 0.2, 0.014, m, b=0)


@prop('milk_crate', tags='crate plastic', tints=['#7a2a24', '#2a4a6a', '#3a5a3a', '#2a2a2a', '#8a7a3a'])
def _(K, R): milk_crate(K, '#7a2a24')


@prop('milk_crates', tags='crate plastic stack', tints=['#7a2a24', '#2a4a6a', '#3a5a3a', '#2a2a2a'])
def _(K, R):
    for i in range(3):
        with K.at(T(0, i * 0.282, 0, ry=R.uniform(-6, 6))):
            milk_crate(K, '#2a4a6a')


def pallet(K, col='#8a7458', seed=0):
    R = random.Random(seed); W, D = 1.2, 0.8
    def tone():
        k = R.uniform(.82, 1.08); return wood(tuple(c * k for c in hexc(col)))
    for i in range(3):
        K.base(0, 0, (i - 1) * 0.34, W, 0.022, 0.1, tone(), b=0)
        for j in range(3):
            K.base((j - 1) * 0.53, 0.022, (i - 1) * 0.34, 0.14, 0.078, 0.1, tone(), b=0)
        K.base((i - 1) * 0.53, 0.1, 0, 0.14, 0.022, D, tone(), b=0)
    for i in range(6):
        K.base(0, 0.122, -0.34 + i * 0.136, W, 0.022, 0.12 if i in (0, 5) else 0.1, tone(), b=0.003)


@prop('pallet', tags='pallet wood')
def _(K, R): pallet(K)


@prop('pallets', tags='pallet wood stack', shadow=1)
def _(K, R):
    for i in range(4):
        with K.at(T(R.uniform(-.04, .04), i * 0.145, R.uniform(-.03, .03), ry=R.uniform(-4, 4))):
            pallet(K, seed=i)


@prop('pallet_lean', tags='pallet wood', wall=1, shadow=1)
def _(K, R):
    with K.at(T(0, 0.4, 0.12, rx=76)):
        pallet(K, '#7a6850', 3)


@prop('pallet_loaded', tags='pallet stack', shadow=1)
def _(K, R):
    pallet(K)
    for i in range(2):
        for j in range(2):
            cbox(K, (0.56, 0.4, 0.38), 'box3' if (i + j) % 2 else 'box1', at=((i - .5) * 0.58, 0.145, (j - .5) * 0.39))
    cbox(K, (0.56, 0.4, 0.38), 'box1', at=(-0.25, 0.545, 0.1), yaw=6)


# ------------------------------------------------------------------ bins and street furniture
@prop('trash_can', tags='bin', shadow=1)
def _(K, R):
    g = galv('#8e9294', .5, wear=.5)
    prof = [(0, 0.01), (0.21, 0.0), (0.225, 0.01), (0.228, 0.06)]
    for i in range(3):
        y = 0.18 + i * 0.16; r = 0.232 + i * 0.012
        prof += [(r, y), (r + 0.008, y + 0.012), (r + 0.002, y + 0.026)]
    prof += [(0.265, 0.68), (0.275, 0.69), (0.272, 0.705), (0.258, 0.70), (0.25, 0.6)]
    if K.lod:
        prof = [(0, 0), (0.22, 0), (0.27, 0.7), (0.25, 0.62)]
    K.lathe(prof, g, 20)
    K.lathe([(0.285, 0.69), (0.285, 0.715), (0.26, 0.73), (0.2, 0.76), (0.08, 0.775), (0, 0.775)], g, 20, m=T(0.01, 0.005, 0, rz=2))
    K.tube([(-0.06, 0.775, 0), (-0.05, 0.81, 0), (0.06, 0.815, 0), (0.07, 0.78, 0)], 0.008, g, 6, bend=0.015)
    for k in (-1, 1):
        K.tube([(k * 0.262, 0.6, -0.06), (k * 0.3, 0.58, -0.05), (k * 0.3, 0.58, 0.05), (k * 0.262, 0.6, 0.06)], 0.007, g, 5, bend=0.02)


@prop('trash_can_open', tags='bin', shadow=1)
def _(K, R):
    g = galv('#7e8280', .55)
    K.lathe([(0, 0.01), (0.21, 0), (0.225, 0.01), (0.24, 0.3), (0.25, 0.32), (0.243, 0.34), (0.265, 0.68), (0.275, 0.69), (0.26, 0.7), (0.25, 0.55)], g, 18)
    with K.at(T(0, 0.45, 0)):
        sack(K, 0.25, 0.42, BAG, 21, knot=False)
    crumple_ball(K, (0.08, 0.86, 0.05), 0.07, L('news1'), 4)
    with K.at(T(-0.1, 0.8, 0, rz=30)):
        can(K, 'can2')


@prop('wheelie_bin', tags='bin', shadow=1, wall=1, tints=['#2f4a38', '#2c3440', '#3a3a3a', '#5a2c28'])
def _(K, R):
    m = plastic('#2f4a38', .55, tint=True, wear=.5)
    K.box((0, 0.5, 0), (0.46, 0.9, 0.52), m, b=0.03, seg=2, taper=(1.22, 1.25))
    K.box((0, 0.95, 0), (0.6, 0.05, 0.7), m, b=0.015)
    K.box((0, 1.0, 0.01), (0.6, 0.05, 0.72), m, b=0.02, seg=2, taper=(0.94, 0.95))
    K.box((0, 0.86, 0.335), (0.3, 0.08, 0.04), m, b=0.01)
    K.cyl((-0.25, 0.97, -0.39), (0.25, 0.97, -0.39), 0.016, m, 8)
    for k in (-1, 1):
        K.box((k * 0.24, 0.95, -0.36), (0.03, 0.05, 0.08), m, b=0.005)
        K.cyl((k * 0.25, 0.1, -0.24), (k * 0.31, 0.1, -0.24), 0.1, rubber(), 14, bev=0.012)
        K.cyl((k * 0.305, 0.1, -0.24), (k * 0.315, 0.1, -0.24), 0.05, plastic('#555555'), 8)


@prop('litter_bin', tags='bin street', shadow=1)
def _(K, R):
    m = paint('#2e3a34', .5)
    K.lathe([(0, 0), (0.26, 0), (0.27, 0.02), (0.27, 0.08), (0.25, 0.1)], m, 18)
    K.lathe([(0.24, 0.08), (0.24, 0.78)], M('mesh', '#2a302c', .6, 0, scale=1.0), 18)
    n = 14 if not K.lod else 0
    for i in range(n):
        with K.at(T(ry=i * 360 / n)):
            K.box((0, 0.45, 0.262), (0.07, 0.74, 0.014), m, b=0)
    K.lathe([(0.25, 0.78), (0.285, 0.79), (0.285, 0.84), (0.26, 0.9), (0.2, 0.95), (0.13, 0.96), (0.12, 0.94), (0.12, 0.8)], m, 18)
    K.lathe([(0.12, 0.82), (0, 0.82)], dark(), 12)


@prop('dumpster', tags='bin dumpster', shadow=1, wall=1, tints=['#34503e', '#2e4058', '#5a3a2c', '#4a4c4a'])
def _(K, R):
    m = M('worn', '#34503e', .6, tint=True); W, H, D = 1.8, 1.15, 1.0
    out = [(-D / 2, 0.12), (D / 2 - 0.1, 0.12), (D / 2, 0.5), (D / 2, H - 0.15), (-D / 2, H)]
    # prism along x: outline (u, v) -> u maps to -z
    K.prism([(-z, y) for z, y in out], -W / 2, W / 2, m, b=0.015, axis='x')
    for k in (-1, 1):
        K.box((k * (W / 2 + 0.06), 0.75, 0), (0.12, 0.16, 0.8), m, b=0.01)
        K.box((k * (W / 2 + 0.06), 0.75, 0.401), (0.09, 0.12, 0.004), dark(), b=0)
        for z in (-0.35, 0.3):
            K.cyl((k * 0.7 - 0.03, 0.06, z), (k * 0.7 + 0.03, 0.06, z), 0.06, rubber(), 10)
            K.base(k * 0.7, 0.08, z, 0.08, 0.05, 0.08, steel(), b=0)
        ang = math.degrees(math.atan2(0.15, D))
        with K.at(T(k * W / 4, H - 0.075 + 0.02, 0, rx=ang - (18 if k > 0 else 0))):
            lid = plastic('#1e1f20', .6, wear=.3)
            K.box((0, 0.0 if k < 0 else 0.14, 0.02 if k < 0 else -0.02), (W / 2 - 0.02, 0.035, D + 0.06), lid, b=0.012)
            for i in range(4 if not K.lod else 0):
                K.box((-0.3 + i * 0.2, (0.0 if k < 0 else 0.14) + 0.025, 0.02 if k < 0 else -0.02), (0.05, 0.02, D * 0.9), lid, b=0.006)
    for i in range(5):
        K.box((-0.72 + i * 0.36, 0.72, D / 2 + 0.012), (0.05, 0.5, 0.03), m, b=0.008)
    K.box((0, H - 0.16, D / 2 + 0.01), (W + 0.03, 0.05, 0.05), m, b=0.01)
    K.quad((-0.18, 0.75, D / 2 + 0.002), 0.28, 0.2, L('doc', '#b0aa98'))


@prop('drum', tags='drum barrel', shadow=1, tints=['#2c4a6a', '#6a2a22', '#3a5a40', '#8a6a2a', '#3a3c3e'])
def _(K, R): drum(K, M('worn', '#2c4a6a', .55, tint=True))


def drum(K, m):
    r, h = 0.29, 0.88
    prof = [(0, 0.012), (r - 0.01, 0.012), (r - 0.005, 0), (r + 0.006, 0.004), (r + 0.006, 0.02), (r, 0.03)]
    for y in (0.3, 0.58):
        prof += [(r, y - 0.02), (r + 0.012, y), (r, y + 0.02)]
    prof += [(r, h - 0.03), (r + 0.006, h - 0.02), (r + 0.006, h - 0.004), (r - 0.005, h), (r - 0.01, h - 0.015), (0, h - 0.015)]
    if K.lod:
        prof = [(0, 0), (r, 0), (r, 0.28), (r + 0.012, 0.3), (r, 0.32), (r, 0.56), (r + 0.012, 0.58), (r, 0.6), (r, h), (0, h - 0.01)]
    K.lathe(prof, m, 18)
    if not K.lod:
        K.post(0.18, h - 0.015, 0, 0.03, 0.012, steel(), n=8); K.post(-0.19, h - 0.015, 0.05, 0.018, 0.01, steel(), n=6)


@prop('drum_rust', tags='drum barrel', shadow=1)
def _(K, R): drum(K, M('rust', '#6a4430', .85))


@prop('drum_down', tags='drum barrel', shadow=1)
def _(K, R):
    with lying(K, 0.3, 0.88, 90):
        drum(K, M('rust', '#5e4030', .85))


@prop('cone', tags='street cone')
def _(K, R):
    o = plastic('#c4521e', .5, wear=.3)
    K.base(0, 0, 0, 0.36, 0.03, 0.36, plastic('#2a2422', .7), b=0.01)
    K.lathe([(0.14, 0.03), (0.105, 0.25)], o, 16); K.lathe([(0.105, 0.25), (0.083, 0.39)], plastic('#c8c8c0', .35), 16)
    K.lathe([(0.083, 0.39), (0.07, 0.47)], o, 16); K.lathe([(0.07, 0.47), (0.056, 0.56)], plastic('#c8c8c0', .35), 16)
    K.lathe([(0.056, 0.56), (0.032, 0.7), (0.022, 0.705), (0.018, 0.66), (0, 0.66)], o, 16)


@prop('tyre', tags='tyre junk')
def _(K, R): tyre(K)


def tyre(K):
    prof = [(0.19, 0.02), (0.2, 0.0), (0.27, 0.0), (0.31, 0.03), (0.32, 0.07), (0.315, 0.075), (0.32, 0.08), (0.32, 0.12), (0.315, 0.125), (0.32, 0.13), (0.31, 0.17), (0.27, 0.2), (0.2, 0.2), (0.19, 0.18), (0.2, 0.1), (0.19, 0.02)]
    if K.lod:
        prof = [(0.19, 0.02), (0.28, 0), (0.32, 0.05), (0.32, 0.15), (0.28, 0.2), (0.19, 0.18), (0.19, 0.02)]
    K.lathe(prof, rubber('#232323'), 20)


@prop('tyres', tags='tyre junk stack', shadow=1)
def _(K, R):
    for i in range(3):
        with K.at(T(R.uniform(-.04, .04), i * 0.2, R.uniform(-.04, .04), ry=i * 40)):
            tyre(K)


@prop('bucket', tags='bucket')
def _(K, R): bucket(K, plastic('#8a8c88', .5, tint=True))


PROPS['bucket'][1]['tints'] = ['#8a8c88', '#a0522a', '#3a5a7a', '#b0a890']


def bucket(K, m, r=0.15, h=0.36):
    K.lathe([(0, 0), (r * 0.78, 0), (r * 0.8, 0.01), (r, h - 0.06), (r * 1.04, h - 0.055), (r * 1.04, h - 0.04), (r, h - 0.035), (r * 1.02, h - 0.01), (r * 1.06, h), (r * 0.98, h), (r * 0.76, 0.015), (0, 0.015)], m, 16)
    pts = [(math.cos(a) * r * 1.04, h - 0.05 - math.sin(a) * r * 0.9, math.sin(a) * r * 0.75 + 0.03) for a in [i / 8 * math.pi for i in range(9)]]
    K.tube(pts, 0.004, galv(), 4, caps=False)


@prop('paint_tin', on='top', tags='tin paint')
def _(K, R):
    K.lathe([(0, 0), (0.083, 0), (0.085, 0.005), (0.085, 0.03), (0.085, 0.16), (0.085, 0.19), (0.078, 0.19), (0.076, 0.183), (0, 0.183)], galv('#a0a0a0'), 14, label=[((3, 4), L('tinlabel', '#a0b0c0'))])


@prop('hydrant', tags='street furniture', shadow=1)
def _(K, R):
    m = M('worn', '#8a2a20', .5, tint=True)
    K.lathe([(0, 0), (0.15, 0), (0.15, 0.04), (0.11, 0.06), (0.1, 0.1), (0.1, 0.5), (0.13, 0.52), (0.13, 0.56), (0.1, 0.57), (0.095, 0.62), (0.06, 0.68), (0.02, 0.7), (0.02, 0.74), (0, 0.74)], m, 14)
    for a, r in ((0, 0.055), (90, 0.04), (-90, 0.04)):
        with K.at(T(0, 0.4, 0, ry=a) @ T(rx=90)):
            K.lathe([(r, 0.08), (r, 0.15), (r * 1.2, 0.15), (r * 1.2, 0.18), (r * 0.5, 0.19), (r * 0.4, 0.22), (0, 0.22)], m, 10)


PROPS['hydrant'][1]['tints'] = ['#8a2a20', '#a08428', '#6a6e70']


@prop('bollard', tags='street furniture', shadow=1)
def _(K, R):
    K.lathe([(0, 0), (0.13, 0), (0.13, 0.03), (0.09, 0.06), (0.085, 0.8), (0.095, 0.82), (0.095, 0.86), (0.07, 0.9), (0, 0.92)], paint('#2c302e', .5), 14)


@prop('news_box', tags='street furniture vending', shadow=1, wall=1, tints=['#7a2a24', '#2a4a7a', '#8a7a2a', '#2f5a40'])
def _(K, R):
    m = paint('#7a2a24', .45, tint=True)
    K.base(0, 0, 0, 0.4, 0.03, 0.36, steel('#333333'), b=0.005); K.base(0, 0.03, 0, 0.12, 0.4, 0.12, m, b=0.01)
    K.base(0, 0.42, 0, 0.5, 0.62, 0.42, m, b=0.015, seg=2)
    K.box((0, 0.72, 0.212), (0.4, 0.36, 0.01), plastic('#15181a', .1), b=0.003)
    K.quad((0, 0.71, 0.218), 0.34, 0.3, L('news1', '#a8a8a8'))
    K.base(0.12, 1.04, 0.08, 0.14, 0.1, 0.16, chrome('#9a9c9e', .35), b=0.01)
    K.box((-0.1, 0.95, 0.225), (0.14, 0.025, 0.03), chrome(), b=0.005)


@prop('mailbox', tags='street furniture', shadow=1)
def _(K, R):
    m = paint('#2c4466', .5)
    for x in (-1, 1):
        for z in (-1, 1):
            K.base(x * 0.22, 0, z * 0.22, 0.05, 0.2, 0.05, m, b=0.005)
    out = [(-0.26, 0.18), (0.26, 0.18), (0.26, 0.95)] + [(0.26 * math.cos(a / 8 * math.pi), 0.95 + 0.26 * math.sin(a / 8 * math.pi)) for a in range(1, 8)] + [(-0.26, 0.95)]
    K.prism(out, -0.26, 0.26, m, b=0.012, axis='x')
    K.box((0, 1.02, 0.25), (0.36, 0.14, 0.03), m.but(col='#24385a'), b=0.008, m=None)
    K.box((0, 1.0, 0.275), (0.14, 0.02, 0.03), chrome(), b=0.005)
    K.quad((0, 0.7, 0.261), 0.2, 0.14, L('doc', '#b8b8b0'))


@prop('a_board', tags='street sign', shadow=1)
def _(K, R):
    w = wood('#5a4430')
    for k in (1, -1):
        with K.at(T(0, 0, k * 0.14, ry=0 if k > 0 else 180) @ T(0, 0.45, 0, rx=-14)):
            K.box((0, 0.05, 0), (0.55, 0.75, 0.02), w, b=0.005)
            K.box((0, 0.05, 0.011), (0.47, 0.66, 0.004), M('plain', '#23282a', .8), b=0)
            for s in (-1, 1):
                K.box((s * 0.255, -0.05, 0), (0.04, 0.95, 0.03), w, b=0.005)
            for i in range(6):
                K.box((R.uniform(-.03, .03), 0.28 - i * 0.09, 0.0135), (R.uniform(.15, .36), 0.018 if i else 0.035, 0.001), paper('#b8b8b0' if i % 3 else '#c8b070'), b=0)


@prop('cart', tags='street trolley', shadow=1)
def _(K, R):
    """Hand truck."""
    m = paint('#7a2c24', .5)
    for k in (-1, 1):
        K.tube([(k * 0.18, 0.05, 0.1), (k * 0.18, 1.1, -0.08), (k * 0.16, 1.25, -0.2)], 0.014, m, 8, bend=0.08)
        K.cyl((k * 0.22, 0.12, -0.08), (k * 0.28, 0.12, -0.08), 0.12, rubber(), 14, bev=0.015)
        K.cyl((k * 0.18, 0.12, -0.08), (k * 0.18, 0.2, 0.07), 0.012, m, 6)
    for y in (0.35, 0.65, 0.95):
        z = 0.1 - (y - 0.05) / 1.05 * 0.18; K.cyl((-0.18, y, z), (0.18, y, z), 0.01, m, 6)
    K.cyl((-0.25, 0.12, -0.08), (0.25, 0.12, -0.08), 0.01, steel(), 6)
    K.base(0, 0.03, 0.2, 0.38, 0.008, 0.22, steel('#555555'), b=0)


@prop('barrier', tags='street barrier', shadow=1)
def _(K, R):
    for y in (0.55, 0.85):
        K.box((0, y, 0), (1.6, 0.2, 0.025), plastic('#c8c4b8'), b=0.005, faces={'+z': L('hazard', '#e0a080'), '-z': L('hazard', '#e0a080')})
    for x in (-0.65, 0.65):
        for k in (-1, 1):
            K.box((0, 0, 0), (0.04, 1.05, 0.03), galv(), b=0.004, m=T(x, 0.5, k * 0.14, rx=-k * 15))


@prop('planter', tags='street plant', shadow=1)
def _(K, R):
    c = M('concrete', '#8a867c')
    K.base(0, 0, 0, 0.9, 0.5, 0.5, c, b=0.02, seg=2)
    K.base(0, 0.5, 0, 0.8, 0.01, 0.4, M('dirt', '#3a2e24'), b=0)
    for i in range(6):
        g = R.uniform(.8, 1.15)
        K.ball((-0.3 + i * 0.12, 0.62 + R.uniform(0, .1), R.uniform(-.08, .08)), 0.17, M('leafy', (0.2 * g, 0.3 * g, 0.14 * g), .7), 2, 0.35, 2.5, i)


@prop('mattress', tags='junk', wall=1, shadow=1)
def _(K, R):
    m = cloth('#a39c88')
    def fn(u, v):
        a = u * math.tau; ca, sa = math.cos(a), math.sin(a); e = min(1, min(v, 1 - v) * 12) * 0.06 + 0.94
        k = 1 / (abs(ca) ** 6 + abs(sa) ** 6) ** (1 / 6)
        sag = 0.12 * math.sin(v * math.pi) + 0.02 * nz(u * 8, v * 6, 0)
        return (ca * k * 0.48 * e, v * 1.8, sa * k * 0.1 * e + sag - v * 0.4)
    K.blob(fn, m, 20, 10, at=(0, 0, 0.3))


@prop('shopping_cart', tags='junk trolley', shadow=1)
def _(K, R):
    g = chrome('#a8aaac', .35); r = 0.006
    # basket
    lo = [(-0.2, 0.45, -0.35), (0.2, 0.45, -0.35), (0.17, 0.5, 0.45), (-0.17, 0.5, 0.45)]
    hi = [(-0.27, 0.95, -0.42), (0.27, 0.95, -0.42), (0.22, 0.9, 0.5), (-0.22, 0.9, 0.5)]
    V = lambda p: Vector(p)
    for ring in (lo, hi):
        K.tube(ring + [ring[0]], 0.009, g, 5, caps=False)
    n = 7 if not K.lod else 3
    for s in range(4):
        a0, a1, b0, b1 = V(lo[s]), V(lo[(s + 1) % 4]), V(hi[s]), V(hi[(s + 1) % 4])
        for i in range(n):
            t = i / n; K.cyl(a0.lerp(a1, t), b0.lerp(b1, t), r, g, 4, caps=False)
        for t in ((0.33, 0.66) if not K.lod else (0.5,)):
            K.cyl(a0.lerp(b0, t), a1.lerp(b1, t), r, g, 4, caps=False)
    for i in range(1, n):
        t = i / n; K.cyl(V(lo[0]).lerp(V(lo[1]), t), V(lo[3]).lerp(V(lo[2]), t), r, g, 4, caps=False)
    for k in (-1, 1):
        K.tube([(k * 0.25, 0.1, -0.4), (k * 0.26, 0.95, -0.44), (k * 0.27, 1.02, -0.55)], 0.012, g, 6)
        K.tube([(k * 0.25, 0.12, -0.4), (k * 0.18, 0.12, 0.4)], 0.012, g, 6); K.cyl((k * 0.25, 0.15, -0.38), (k * 0.19, 0.47, 0.1), 0.01, g, 5)
        for z, x in ((-0.38, 0.25), (0.38, 0.18)):
            K.cyl((k * x - 0.015, 0.055, z), (k * x + 0.015, 0.055, z), 0.055, rubber('#333333'), 10)
    K.cyl((-0.28, 1.02, -0.55), (0.28, 1.02, -0.55), 0.016, plastic('#8a2a24'), 8)
