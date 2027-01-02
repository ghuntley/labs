"""Office, home and hotel odds and ends."""
import math, random, bmesh
from mathutils import Vector, Matrix
from kitlib import *
from props_street import nz, crumple_ball, wavy, sack, cbox, can, bottle, cup

BOOKS = ['#5a2a24', '#2a3a4a', '#3a4a34', '#7a6a48', '#2a2a2c', '#8a8474', '#4a3a50', '#6a4a2a', '#6a6a60']
CERAMIC = plastic('#c8c4b8', .25, wear=0)


def book(K, w, h, t, col, at=(0, 0, 0), **rot):
    """Book lying flat: w along x, h along z, thickness t up."""
    c = M('leather', col, .6, wear=.3)
    with K.at(T(*at, **rot)):
        K.box((0.004, t / 2, 0), (w - 0.012, t - 0.006, h - 0.01), L('pages'), b=0)
        K.box((0, 0.0015, 0), (w, 0.003, h), c, b=0); K.box((0, t - 0.0015, 0), (w, 0.003, h), c, b=0)
        K.box((-w / 2 + 0.003, t / 2, 0), (0.006, t, h), c, b=0.002)


@prop('books', on='top', tags='books home office')
def _(K, R):
    y = 0
    for i in range(4):
        t = R.uniform(0.025, 0.05); book(K, R.uniform(.14, .18), R.uniform(.2, .25), t, R.choice(BOOKS), (R.uniform(-.01, .01), y, 0), ry=R.uniform(-15, 15)); y += t


@prop('book_row', on='top', tags='books home office', wall=1)
def _(K, R):
    x = -0.2
    def up(t, h, col):
        w = h * 0.68; c = M('leather', col, .6, wear=.3)
        K.base(0, 0.004, -0.004, t - 0.006, h - 0.008, w - 0.01, L('pages'), b=0)
        for k in (-1, 1):
            K.base(k * (t / 2 - 0.0015), 0, 0, 0.003, h, w, c, b=0)
        K.base(0, 0, w / 2 - 0.003, t, h, 0.006, c, b=0.002)
        K.box((0, h * 0.75, w / 2 + 0.0005), (t * 0.6, 0.012, 0.001), paper('#b0a070'), b=0)
    for i in range(9):
        t = R.uniform(0.025, 0.05); h = R.uniform(0.19, 0.27)
        with K.at(T(x + t / 2, 0, 0)):
            up(t, h, R.choice(BOOKS))
        x += t + 0.002
    with K.at(T(x + 0.1, 0.006, 0, rz=22)):
        up(0.035, 0.22, R.choice(BOOKS))


@prop('book_open', on='top', tags='books home')
def _(K, R):
    K.base(0, 0, 0, 0.32, 0.006, 0.23, M('leather', '#4a2a24', .6), b=0)
    for k in (-1, 1):
        K.sheet(0.15, 0.22, L('doc' if k > 0 else 'news2', '#e0d8c8'), 4, 1, lambda u, v, k=k: 0.008 + 0.018 * math.sin(min(1, (u if k > 0 else 1 - u) * 1.6) * 1.57) , at=(k * 0.076, 0, 0), two=False)


@prop('magazines', on='top', tags='books home paper')
def _(K, R):
    for i in range(3):
        with K.at(T(R.uniform(-.02, .02), i * 0.008, 0, ry=R.uniform(-20, 20))):
            K.base(0, 0, 0, 0.21, 0.007, 0.28, paper(), b=0, faces={'+y': L('magazine', ['#ffffff', '#c0d0e0', '#e0d0b0'][i])})


@prop('mug', on='top', tags='kitchen office home', tints=['#c8c4b8', '#7a3a30', '#3a5068', '#4a5a48', '#b0a070'])
def _(K, R):
    m = plastic('#c8c4b8', .25, tint=True, wear=0)
    K.lathe([(0, 0), (0.036, 0), (0.041, 0.006), (0.041, 0.095), (0.037, 0.095), (0.036, 0.07)], m, 12)
    K.lathe([(0.036, 0.07), (0, 0.07)], plastic('#1e120a', .1, wear=0), 12)
    K.torus((0, 0, 0), 0.026, 0.006, m, 8, 5, m=T(0.04, 0.05, 0) @ T(rx=90) @ T(ry=90), arc=math.pi)


@prop('glass_tumbler', on='top', tags='kitchen home bar')
def _(K, R):
    K.lathe([(0, 0), (0.03, 0), (0.036, 0.1), (0.033, 0.1), (0.031, 0.05)], plastic('#8a9490', .08, wear=0), 12)
    K.lathe([(0.031, 0.05), (0, 0.05)], plastic('#7a4a18', .1, wear=0), 12)


@prop('plate', on='top', tags='kitchen home')
def _(K, R):
    K.lathe([(0, 0.004), (0.07, 0), (0.08, 0.006), (0.125, 0.02), (0.123, 0.023), (0.08, 0.011), (0, 0.01)], CERAMIC, 16)


@prop('plates', on='top', tags='kitchen home')
def _(K, R):
    for i in range(5):
        K.lathe([(0.07, 0), (0.125, 0.018), (0.123, 0.022), (0.08, 0.011)] + ([(0, 0.01)] if i == 4 else []), CERAMIC, 14, at=(0, i * 0.014, 0))


@prop('bowl', on='top', tags='kitchen home')
def _(K, R):
    K.lathe([(0, 0), (0.035, 0), (0.04, 0.008), (0.07, 0.035), (0.08, 0.065), (0.075, 0.065), (0.064, 0.038), (0.035, 0.014), (0, 0.012)], plastic('#7a8a84', .3, wear=0), 14)


@prop('pot', on='top', tags='kitchen')
def _(K, R):
    s = chrome('#a0a2a4', .35)
    K.lathe([(0, 0), (0.11, 0), (0.115, 0.008), (0.115, 0.14), (0.12, 0.145), (0.112, 0.145)], s, 16)
    K.lathe([(0.118, 0.146), (0.08, 0.165), (0, 0.172)], s, 16); K.post(0, 0.17, 0, 0.015, 0.02, plastic('#1a1a1a'), n=8)
    for k in (-1, 1):
        K.box((k * 0.135, 0.12, 0), (0.05, 0.015, 0.07), plastic('#1a1a1a'), b=0.005)


@prop('kettle', on='top', tags='kitchen')
def _(K, R):
    m = paint('#8a3a2c', .3, wear=.3)
    K.lathe([(0, 0), (0.09, 0), (0.1, 0.03), (0.095, 0.09), (0.06, 0.14), (0.045, 0.15), (0.04, 0.16), (0, 0.165)], m, 14)
    K.ball((0, 0.175, 0), 0.014, plastic('#1a1a1a'), 1)
    K.tube([(0.08, 0.05, 0), (0.13, 0.09, 0), (0.15, 0.14, 0)], 0.02, m, 8, r2=0.011, bend=0.03)
    K.tube([(-0.06, 0.13, 0), (-0.05, 0.23, 0), (0.05, 0.23, 0), (0.06, 0.13, 0)], 0.009, plastic('#1a1a1a'), 6, bend=0.04)


@prop('jars', on='top', tags='kitchen')
def _(K, R):
    for i, (x, z, h, c) in enumerate([(-0.09, 0, 0.2, '#b8b0a0'), (0.03, 0.02, 0.15, '#8a6a4a'), (0.13, -0.01, 0.11, '#6a7a6a')]):
        K.lathe([(0, 0), (0.048, 0), (0.05, 0.01), (0.05, h), (0.04, h + 0.01)], plastic(c, .3, wear=0), 12, at=(x, 0, z))
        K.post(x, h + 0.008, z, 0.043, 0.02, wood('#6a4a30'), n=12)


@prop('tins', on='top', tags='kitchen food')
def _(K, R):
    for i, (x, y, z) in enumerate([(0, 0, 0), (0.085, 0, 0.01), (0.04, 0, 0.075), (0.04, 0.11, 0.03)]):
        with K.at(T(x, y, z, ry=i * 70)):
            K.lathe([(0, 0), (0.04, 0), (0.04, 0.11), (0.036, 0.106), (0, 0.106)], galv(), 10, label=[((1, 2), L('tinlabel'))])


@prop('cereal', on='top', tags='kitchen food')
def _(K, R):
    K.base(0, 0, 0, 0.19, 0.28, 0.07, card('#3a5a8a'), b=0.003, faces={'+z': L('cereal'), '-z': L('cereal')})


@prop('fruit_bowl', on='top', tags='kitchen home')
def _(K, R):
    K.lathe([(0, 0), (0.06, 0), (0.13, 0.05), (0.15, 0.08), (0.143, 0.08), (0.12, 0.055), (0.05, 0.012), (0, 0.012)], M('veneer', '#6a4a30', .4), 16)
    for i in range(6):
        a = i * 1.26; d = 0 if i == 5 else 0.07
        K.ball((math.cos(a) * d, 0.1 if i == 5 else 0.065, math.sin(a) * d), 0.04, plastic(['#8a2a20', '#b8702a', '#7a8a30'][i % 3], .4, wear=0), 2 if i % 2 else 1, 0.05, seed=i)


def foliage(K, c, r, n, seed, col=(0.2, 0.32, 0.14), L_=0.16, droop=0.5, up=1.0):
    R = random.Random(seed)
    for i in range(n if not K.lod else n // 2):
        a = i * 2.4 + R.uniform(0, .5); ca, sa = math.cos(a), math.sin(a); l = L_ * R.uniform(.7, 1.2); lift = R.uniform(.5, 1.2) * up; g = R.uniform(.75, 1.2)
        o = Vector(c) + Vector((ca, 0, sa)) * r * R.random()
        def h(u, v, ca=ca, sa=sa, l=l, lift=lift, o=o):
            w = (u - .5) * l * 0.38 * (math.sin(min(v, .98) * math.pi * 0.95 + 0.1) ** 0.7)
            d = l * v * 0.8; y = l * (lift * v - droop * v * v) + abs(u - .5) * l * 0.08
            return (o.x + ca * d - sa * w, o.y + y, o.z + sa * d + ca * w)
        K.sheet(0.05, l, M('plain', tuple(q * g for q in col), .55, wear=0), 2, 4, h)


def flowerpot(K, r, h, col='#8a5038'):
    K.lathe([(0, 0), (r * 0.7, 0), (r * 0.95, h * 0.8), (r * 1.05, h * 0.8), (r * 1.05, h), (r * 0.93, h), (r * 0.92, h * 0.9)], M('clay', col, .85), 14)
    K.lathe([(r * 0.93, h * 0.9), (0, h * 0.92)], M('dirt', '#3a2c22'), 14)


@prop('plant_small', on='top', tags='plant home office')
def _(K, R):
    flowerpot(K, 0.07, 0.12); foliage(K, (0, 0.11, 0), 0.03, 12, 1, L_=0.17)


@prop('plant_tall', tags='plant home office hotel', shadow=1)
def _(K, R):
    flowerpot(K, 0.2, 0.36, '#6a645a')
    for i in range(3):
        a = i * 2.1; top = (math.cos(a) * 0.12, 0.9 + i * 0.22, math.sin(a) * 0.12)
        K.tube([(0, 0.3, 0), (top[0] * 0.3, 0.6, top[2] * 0.3), top], 0.014, wood('#4a3a2a'), 5, r2=0.008)
        foliage(K, (top[0], top[1] - 0.15, top[2]), 0.08, 12, i + 3, L_=0.3, droop=0.7)
        foliage(K, top, 0.04, 8, i + 9, L_=0.26, droop=0.6, up=1.3)


@prop('vase', on='top', tags='home hotel decor')
def _(K, R):
    K.lathe([(0, 0), (0.04, 0), (0.07, 0.06), (0.075, 0.12), (0.05, 0.2), (0.03, 0.25), (0.04, 0.29), (0.033, 0.29), (0.025, 0.24), (0, 0.24)], plastic('#3e5a66', .2, wear=0), 14)


@prop('table_lamp', on='top', tags='home hotel lamp')
def _(K, R):
    b = M('brushed', '#a08850', .35, 1)
    K.lathe([(0, 0), (0.08, 0), (0.08, 0.015), (0.03, 0.04), (0.05, 0.12), (0.015, 0.24), (0.01, 0.36)], b, 12)
    K.lathe([(0.17, 0.28), (0.11, 0.5), (0.105, 0.5), (0.165, 0.28)], cloth('#c8b898'), 16)


@prop('ashtray', on='top', tags='home bar')
def _(K, R):
    K.lathe([(0, 0), (0.06, 0), (0.07, 0.025), (0.055, 0.028), (0.045, 0.01), (0, 0.01)], plastic('#4a4038', .15, wear=0), 12)
    for i in range(3):
        K.cyl((0.01 * i - 0.02, 0.016, -0.02 + i * 0.015), (0.02 + 0.005 * i, 0.02, -0.01 + i * 0.012), 0.004, paper('#b07a40'), 4)


@prop('alarm_clock', on='top', tags='home hotel')
def _(K, R):
    K.base(0, 0, 0, 0.16, 0.08, 0.07, plastic('#2a2a2a', .4), b=0.012, seg=2)
    K.box((0, 0.042, 0.035), (0.11, 0.04, 0.003), plastic('#3a0c0a', .2), b=0)


@prop('tissue_box', on='top', tags='home hotel office')
def _(K, R):
    K.base(0, 0, 0, 0.23, 0.09, 0.12, card('#7a8c94'), b=0.004)
    crumple_ball(K, (0, 0.11, 0), 0.04, paper('#d8d8d4'), 3, (1.3, 1, 0.5))


@prop('shoes', tags='home clothes', flat=0)
def _(K, R):
    for k, a in ((-1, 8), (1, -14)):
        with K.at(T(k * 0.07, 0, k * 0.03, ry=a)):
            m = M('leather', '#2e2420', .45)
            K.prism(rrect(0.1, 0.28, 0.045, 3), 0, 0.02, rubber('#1a1816'), b=0.004)
            def fn(u, v):
                t = u * math.pi; z = (v - .5) * 0.27; e = math.sin(min(1, max(0.02, v)) * math.pi) ** 0.35
                hh = (0.05 + 0.06 * max(0, 1 - v * 1.6)) * (0.4 + 0.6 * e)
                return (math.cos(t) * 0.048 * (0.5 + 0.5 * e), 0.018 + math.sin(t) * hh, z)
            K.blob(fn, m, 10, 7)


@prop('clothes_pile', tags='home clothes', flat=1)
def _(K, R):
    for i, c in enumerate(['#3a4250', '#6a6458', '#4a2e2c']):
        def h(u, v, i=i):
            d = math.hypot(u - .5, v - .5) * 2
            return max(0.004, 0.09 * max(0, 1 - d * d) + 0.035 * nz(u * 4, v * 4, i, i) * max(0, 1 - d)) + i * 0.012 * max(0, 1 - d)
        K.sheet(0.6 - i * 0.1, 0.5 - i * 0.06, cloth(c), 8, 7, h, m=T(i * 0.05 - 0.05, 0, (i % 2) * 0.06, ry=i * 50),
                shape=lambda u, v, i=i: ((u - .5) * (0.6 - i * .1) * (1 + .25 * nz(u * 3, v * 3, 5, i)), (v - .5) * -(0.5 - i * .06) * (1 + .25 * nz(u * 3, v * 3, 9, i))))


@prop('towel_stack', on='top', tags='hotel home cloth')
def _(K, R):
    for i in range(3):
        K.box((R.uniform(-.01, .01), 0.03 + i * 0.058, 0), (0.34, 0.058, 0.26), cloth('#c4c0b4' if i != 1 else '#a8a496'), b=0.022, seg=2)


@prop('cushion', on='top', tags='home cloth')
def _(K, R):
    K.ball((0, 0.07, 0), 0.22, cloth('#6a5a48'), 2, 0.06, 3, 2, s=(1, 0.33, 1))


@prop('suitcase', tags='hotel luggage', shadow=1, tints=['#4a3426', '#2a2e34', '#5a2a24', '#3e4a3a'])
def _(K, R):
    m = M('leather', '#4a3426', .5, tint=True)
    K.base(0, 0.01, 0, 0.62, 0.42, 0.2, m, b=0.03, seg=2)
    K.box((0, 0.22, 0), (0.625, 0.425, 0.012), M('leather', '#1e1814'), b=0.004)
    for k in (-1, 1):
        K.box((k * 0.18, 0.22, 0), (0.035, 0.428, 0.206), M('leather', '#2a1e16'), b=0.004)
        K.box((k * 0.18, 0.36, 0.105), (0.045, 0.04, 0.008), M('brushed', '#a08850', .35, 1), b=0)
    K.tube([(-0.07, 0.43, 0), (-0.06, 0.48, 0), (0.06, 0.48, 0), (0.07, 0.43, 0)], 0.012, M('leather', '#2a1e16'), 6, bend=0.02)


@prop('duffel', tags='luggage bag')
def _(K, R):
    m = cloth('#3a4038')
    def fn(u, v):
        t = u * math.tau; e = 0.55 + 0.45 * math.sin(v * math.pi) ** 0.4
        return ((v - .5) * 0.62, max(0.0, 0.14 + math.sin(t) * 0.15 * e + 0.012 * nz(u * 6, v * 4, 1)), math.cos(t) * 0.16 * e)
    K.blob(fn, m, 12, 8)
    for k in (-1, 1):
        K.tube([(-0.12, 0.2, k * 0.13), (-0.08, 0.36, k * 0.03), (0.08, 0.36, k * 0.03), (0.12, 0.2, k * 0.13)], 0.01, cloth('#22241f'), 4, bend=0.05)


@prop('backpack', tags='luggage bag home')
def _(K, R):
    m = cloth('#2e3440')
    K.ball((0, 0.22, 0), 0.2, m, 2, 0.08, 2, 4, s=(0.8, 1.15, 0.55), floor=-0.2)
    K.ball((0, 0.14, 0.09), 0.12, cloth('#262a34'), 2, 0.08, 2, 5, s=(1, 0.9, 0.5))
    K.torus((0, 0, 0), 0.04, 0.008, m, 8, 4, m=T(0, 0.44, 0, rx=-90), arc=math.pi)


@prop('umbrella_stand', tags='hotel home office')
def _(K, R):
    K.lathe([(0, 0), (0.12, 0), (0.125, 0.01), (0.125, 0.5), (0.118, 0.5), (0.115, 0.05), (0, 0.05)], paint('#2a2c2e', .4), 14)
    for i, (x, z) in enumerate([(0.05, 0.03), (-0.06, -0.02)]):
        a, b = Vector((x * 0.5, 0.1, z)), Vector((x * 2.2, 0.85, z * 2.2))
        K.cyl(a, b, 0.008, steel(), 5); K.cyl(a.lerp(b, 0.35), a.lerp(b, 0.9), 0.012, cloth(['#1e2024', '#4a2428'][i]), 8, r2=0.04)
        K.tube([b, b + Vector((0, 0.08, 0)), b + Vector((0.07, 0.09, 0)), b + Vector((0.08, 0.03, 0))], 0.011, wood('#4a3020'), 6, bend=0.03)


@prop('laundry_basket', tags='home')
def _(K, R):
    m = M('ribs', '#a89a80', .7, scale=0.5)
    K.lathe([(0, 0), (0.2, 0), (0.25, 0.5), (0.26, 0.52), (0.24, 0.52), (0.23, 0.45)], m, 16)
    K.ball((0, 0.47, 0), 0.22, cloth('#7a8088'), 2, 0.25, 3, 1, s=(1, 0.4, 1)); K.ball((0.08, 0.53, 0.05), 0.13, cloth('#b0aa9c'), 2, 0.3, 3, 2, s=(1, 0.5, 1))


@prop('stool', tags='furniture home', shadow=1)
def _(K, R):
    w = M('veneer', '#6a4c34', .5)
    K.lathe([(0, 0.42), (0.16, 0.42), (0.17, 0.43), (0.17, 0.45), (0.16, 0.46), (0, 0.46)], w, 16)
    for i in range(4):
        a = i * math.pi / 2 + 0.78; K.cyl((math.cos(a) * 0.17, 0, math.sin(a) * 0.17), (math.cos(a) * 0.1, 0.43, math.sin(a) * 0.1), 0.016, w, 6, r2=0.02)
    K.torus((0, 0.16, 0), 0.145, 0.01, w, 12, 4)


@prop('folding_chair', tags='furniture', shadow=1)
def _(K, R):
    f = paint('#4a4c4e', .5); s = paint('#5e6266', .5)
    K.box((0, 0.44, 0.02), (0.42, 0.025, 0.4), s, b=0.01)
    K.box((0, 0, 0), (0.42, 0.2, 0.02), s, b=0.008, m=T(0, 0.74, -0.24, rx=-10))
    for k in (-1, 1):
        K.tube([(k * 0.22, 0, 0.24), (k * 0.22, 0.86, -0.27)], 0.012, f, 6); K.tube([(k * 0.2, 0, -0.26), (k * 0.2, 0.43, 0.12)], 0.012, f, 6)
    K.cyl((-0.22, 0.1, 0.18), (0.22, 0.1, 0.18), 0.01, f, 6)


@prop('radiator', tags='home hotel fixture', wall=1)
def _(K, R):
    m = paint('#a8a498', .55, wear=.5)
    n = 12
    for i in range(n if not K.lod else 6):
        k = n if not K.lod else 6; x = (i - (k - 1) / 2) * (0.84 / k)
        K.base(x, 0.1, 0, 0.84 / k * 0.72, 0.6, 0.16, m, b=0.018 if not K.lod else 0, seg=1)
    for y in (0.16, 0.64):
        K.cyl((-0.45, y, 0), (0.45, y, 0), 0.03, m, 8)
    for k in (-1, 1):
        K.base(k * 0.36, 0, 0, 0.05, 0.12, 0.14, m, b=0.005)
    K.tube([(0.45, 0.16, 0), (0.53, 0.16, 0), (0.53, 0, 0)], 0.016, steel('#6a5a48'), 8, bend=0.03)
    K.post(0.53, 0.2, 0, 0.008, 0.06, steel(), n=6); K.post(0.53, 0.26, 0, 0.03, 0.015, plastic('#3a2a20'), n=8)


@prop('frame_lean', tags='home decor', wall=1)
def _(K, R):
    with K.at(T(0, 0.36, 0.08, rx=-10)):
        K.box((0, 0, 0), (0.55, 0.7, 0.03), M('veneer', '#4a3626', .5), b=0.008)
        K.quad((0, 0, 0.016), 0.47, 0.62, L('picture'))


@prop('picture', on='wall', tags='home hotel decor')
def _(K, R):
    w = M('veneer', '#3e2e22', .45)
    K.box((0, 0, 0.012), (0.7, 0.5, 0.024), w, b=0.006, skip=('-z',)); K.quad((0, 0, 0.025), 0.62, 0.42, L('picture'))


@prop('broom', tags='cleaning home', wall=1)
def _(K, R):
    with K.at(T(0, 0, 0.12, rx=-9)):
        K.post(0, 0.2, 0, 0.013, 1.2, wood('#9a7c58'), n=6)
        K.box((0, 0.13, 0), (0.3, 0.26, 0.07), M('wood', '#a08a50', .95, swap=True), b=0.01, taper=(0.35, 0.6))
        K.box((0, 0.2, 0), (0.17, 0.02, 0.065), cloth('#7a2a24'), b=0)


@prop('mop_bucket', tags='cleaning hotel')
def _(K, R):
    y = plastic('#b8962e', .45, wear=.4)
    K.box((0, 0.22, 0), (0.3, 0.3, 0.42), y, b=0.02, taper=(1.15, 1.12), skip=('+y',))
    K.box((0, 0.33, 0), (0.31, 0.01, 0.43), plastic('#4a4a40', .1, wear=0), b=0)
    for sx in (-1, 1):
        K.box((sx * 0.168, 0.37, 0), (0.015, 0.02, 0.47), y, b=0); K.box((0, 0.37, sx * 0.232), (0.35, 0.02, 0.015), y, b=0)
        for sz in (-1, 1):
            K.cyl((sx * 0.12 - 0.015, 0.035, sz * 0.17), (sx * 0.12 + 0.015, 0.035, sz * 0.17), 0.035, rubber(), 8)
    K.box((0, 0.47, -0.13), (0.3, 0.2, 0.18), y, b=0.015, taper=(1.1, 1.2))
    K.tube([(0.17, 0.5, -0.1), (0.2, 0.75, 0.1), (-0.2, 0.75, 0.1), (-0.17, 0.5, -0.1)], 0.01, steel(), 5)
    K.cyl((0.02, 0.3, 0.08), (0.12, 1.45, -0.05), 0.013, wood('#9a7c58'), 6)
    K.quad((0, 0.22, 0.228), 0.14, 0.14, L('warn'), m=None)


@prop('wet_floor', tags='cleaning hotel sign')
def _(K, R):
    y = plastic('#c0a030', .45, wear=.3)
    for k in (1, -1):
        with K.at(T(ry=0 if k > 0 else 180) @ T(0, 0.31, 0.11, rx=-18)):
            K.box((0, 0, 0), (0.3, 0.64, 0.015), y, b=0.006, taper=(0.85, 1))
            K.quad((0, 0.02, 0.009), 0.2, 0.2, L('warn'))


@prop('fire_ext', on='wall', tags='safety fixture')
def _(K, R): extinguisher(K, (0, -0.25, 0.1)); K.box((0, 0.05, 0.01), (0.08, 0.2, 0.02), steel('#333333'), b=0.003)


@prop('extinguisher', tags='safety')
def _(K, R): extinguisher(K, (0, 0, 0))


def extinguisher(K, at):
    r = paint('#9a2018', .35, wear=.4)
    with K.at(*at):
        K.lathe([(0, 0), (0.07, 0), (0.078, 0.012), (0.078, 0.12), (0.078, 0.3), (0.078, 0.38), (0.06, 0.43), (0.025, 0.455), (0.022, 0.48)], r, 14, label=[((3, 4), L('doc', '#e8e0d0'))])
        K.base(0, 0.48, 0, 0.04, 0.05, 0.04, chrome(), b=0.005)
        K.box((0, 0, 0), (0.13, 0.012, 0.025), steel('#222222'), b=0.003, m=T(0.05, 0.545, 0, rz=12)); K.box((0.05, 0.515, 0), (0.12, 0.012, 0.025), steel('#222222'), b=0.003)
        K.tube([(-0.02, 0.5, 0), (-0.1, 0.5, 0), (-0.115, 0.3, 0.02), (-0.1, 0.14, 0.03)], 0.011, rubber(), 6, bend=0.05)
        K.cyl((-0.1, 0.16, 0.03), (-0.098, 0.08, 0.03), 0.014, rubber(), 6, r2=0.022)


# ------------------------------------------------------------------ office
BEIGE = '#b4ab94'


@prop('paper_stack', on='top', tags='office paper')
def _(K, R):
    for i in range(4):
        with K.at(T(R.uniform(-.006, .006), i * 0.02, R.uniform(-.006, .006), ry=R.uniform(-5, 5))):
            K.base(0, 0, 0, 0.215, 0.02, 0.28, paper('#c8c6be'), b=0, faces={'+y': L('doc')} if i == 3 else None)


@prop('folders', on='top', tags='office paper')
def _(K, R):
    for i in range(5):
        with K.at(T(R.uniform(-.015, .015), i * 0.018, R.uniform(-.015, .015), ry=R.uniform(-10, 10))):
            K.base(0, 0, 0, 0.24, 0.016, 0.31, card(['#b09a68', '#a08a5c', '#6a7a8a', '#b09a68', '#8a5a4a'][i]), b=0.002)


@prop('binders', on='top', tags='office paper', wall=1)
def _(K, R):
    for i in range(6):
        c = ['#2a3444', '#2a3444', '#5a2a26', '#33363a', '#3a4a3e', '#2a3444'][i]
        with K.at(T(-0.17 + i * 0.066, 0, 0) if i < 5 else T(0.24, 0.008, 0, rz=14)):
            K.base(0, 0, 0, 0.062, 0.31, 0.27, plastic(c, .5, wear=.4), b=0.005)
            K.box((0, 0.19, 0.1355), (0.04, 0.14, 0.002), paper(), b=0); K.box((0, 0.07, 0.1355), (0.022, 0.022, 0.002), dark(), b=0)


@prop('archive_box', tags='office box')
def _(K, R): abox(K)


def abox(K):
    K.base(0, 0, 0, 0.38, 0.25, 0.3, card('#b8b2a4'), b=0.004, skip=('-y', '+y'))
    K.base(0, 0.2, 0, 0.39, 0.065, 0.31, card('#aea898'), b=0.005)
    K.box((0, 0.15, 0.151), (0.09, 0.025, 0.003), dark(), b=0); K.quad((0.0, 0.08, 0.151), 0.16, 0.08, L('note'))


@prop('archive_stack', tags='office box stack', shadow=1)
def _(K, R):
    for i in range(3):
        with K.at(T(R.uniform(-.02, .02), i * 0.265, 0, ry=R.uniform(-6, 6))):
            abox(K)
    with K.at(T(0.45, 0, 0.03, ry=12)):
        abox(K)


@prop('tray', on='top', tags='office')
def _(K, R):
    m = plastic('#2c2e30', .5)
    for i in range(2):
        y = i * 0.08
        K.base(0, y, 0, 0.26, 0.006, 0.34, m, b=0); K.base(0, y + 0.006, 0.005, 0.215, 0.02 + i * 0.01, 0.28, paper(), b=0, faces={'+y': L('doc')})
        for k in (-1, 1):
            K.base(k * 0.128, y, 0, 0.006, 0.06, 0.34, m, b=0)
        K.base(0, y, -0.168, 0.26, 0.06, 0.006, m, b=0)


@prop('keyboard', on='top', tags='office computer')
def _(K, R):
    with K.at(T(0, 0.018, 0, rx=4)):
        K.box((0, 0, 0), (0.46, 0.028, 0.17), plastic(BEIGE, .5), b=0.006, faces={'+y': L('keyboard')})


@prop('mouse', on='top', tags='office computer')
def _(K, R):
    K.base(0, 0, 0, 0.22, 0.004, 0.18, cloth('#2a3444'), b=0); K.ball((0.01, 0.004, 0), 0.05, plastic(BEIGE, .4), 2, s=(0.62, 0.6, 1), floor=0)


@prop('desk_phone', on='top', tags='office phone')
def _(K, R):
    m = plastic('#3a3a3c', .45)
    K.prism([(-0.11, 0), (0.11, 0), (0.11, 0.09), (-0.11, 0.04)], -0.1, 0.1, m, b=0.01, axis='x')
    K.box((0, 0, 0), (0.055, 0.035, 0.21), m, b=0.012, seg=2, m=T(-0.055, 0.088, 0, rx=13))
    for i in range(3):
        for j in range(4):
            K.box((0, 0, 0), (0.016, 0.008, 0.014), plastic('#a8a8a0'), b=0, m=T(0.02 + i * 0.024, 0.058 + j * 0.006, 0.06 - j * 0.026, rx=13))


@prop('pen_cup', on='top', tags='office')
def _(K, R):
    K.lathe([(0, 0), (0.036, 0), (0.038, 0.1), (0.034, 0.1), (0.033, 0.03), (0, 0.03)], M('mesh', '#2a2a2a', .5, 0, scale=0.4), 10)
    for i in range(5):
        a = i * 1.3; K.cyl((math.cos(a) * 0.01, 0.03, math.sin(a) * 0.01), (math.cos(a) * 0.035, 0.16 + (i % 2) * 0.015, math.sin(a) * 0.035), 0.0045, plastic(['#b89a30', '#2a3a7a', '#8a2a24', '#222222', '#b89a30'][i]), 4)


@prop('stapler', on='top', tags='office')
def _(K, R):
    m = plastic('#222222', .35); K.base(0, 0, 0, 0.035, 0.012, 0.15, m, b=0.004); K.box((0, 0, 0), (0.032, 0.025, 0.15), m, b=0.008, m=T(0, 0.035, 0, rx=-6))


@prop('desk_lamp', on='top', tags='office lamp home')
def _(K, R):
    m = paint('#2a2e2c', .4)
    K.lathe([(0, 0), (0.08, 0), (0.08, 0.015), (0.06, 0.025), (0, 0.028)], m, 14)
    K.tube([(0, 0.02, 0), (0, 0.3, -0.1), (0, 0.42, 0.1)], 0.008, m, 6)
    K.ball((0, 0.3, -0.1), 0.016, m, 1)
    with K.at(T(0, 0.44, 0.1, rx=-35)):
        K.lathe([(0.075, -0.12), (0.03, -0.03), (0.025, 0.02), (0, 0.02)], m, 12); K.lathe([(0, -0.03), (0.07, -0.118)], plastic('#c8c0a8', .5), 12)


@prop('monitor', on='top', tags='office computer', shadow=1)
def _(K, R):
    m = plastic(BEIGE, .5, wear=.3)
    K.lathe([(0, 0), (0.13, 0), (0.12, 0.025), (0.05, 0.04), (0.05, 0.07)], m, 12)
    K.box((0, 0.25, 0.1), (0.4, 0.36, 0.1), m, b=0.015, seg=2)
    with K.at(T(0, 0.25, -0.1, rx=-90)):
        K.box((0, 0, 0), (0.24, 0.3, 0.22), m, b=0.02, taper=(1.55, 1.5))
    K.box((0, 0.26, 0.151), (0.33, 0.26, 0.006), plastic('#14181a', .12), b=0.003)
    K.quad((0, 0.26, 0.1545), 0.3, 0.23, L('screen', '#909090'))


@prop('pc_tower', tags='office computer')
def _(K, R):
    m = plastic(BEIGE, .5, wear=.3)
    K.base(0, 0, 0, 0.19, 0.42, 0.44, m, b=0.008)
    for i in range(3):
        K.box((0, 0.37 - i * 0.05, 0.221), (0.15, 0.04, 0.004), plastic('#a39a84', .5), b=0)
    K.box((0.04, 0.15, 0.222), (0.025, 0.025, 0.006), plastic('#555555'), b=0)
    for i in range(5):
        K.box((-0.02, 0.04 + i * 0.014, 0.221), (0.1, 0.006, 0.003), dark(), b=0)


@prop('floppies', on='top', tags='office computer home')
def _(K, R):
    for i in range(6):
        with K.at(T(R.uniform(-.03, .03) + (0.12 if i > 3 else 0), (i if i < 4 else i - 4) * 0.0045, R.uniform(-.02, .02), ry=R.uniform(0, 90))):
            K.base(0, 0, 0, 0.09, 0.004, 0.094, plastic('#222222'), b=0, faces={'+y': L('floppy', ['#ffffff', '#ff9090', '#90b0ff', '#e0e0a0'][i % 4])})


@prop('wastebasket', tags='office bin home')
def _(K, R):
    m = plastic('#3a3c3e', .55, wear=.3)
    K.lathe([(0, 0), (0.11, 0), (0.115, 0.01), (0.145, 0.3), (0.15, 0.305), (0.14, 0.305), (0.115, 0.05), (0, 0.05)], m, 14)
    for i in range(4):
        crumple_ball(K, (math.cos(i * 1.7) * 0.06, 0.24 + (i % 2) * 0.05, math.sin(i * 1.7) * 0.06), 0.05, L('doc'), i)


@prop('water_jug', tags='office')
def _(K, R):
    for i, x in enumerate((0, 0.3)):
        K.lathe([(0, 0), (0.12, 0), (0.135, 0.02), (0.135, 0.12), (0.128, 0.13), (0.135, 0.14), (0.135, 0.3), (0.11, 0.37), (0.03, 0.42), (0.03, 0.47), (0, 0.47)], plastic('#6a8aa0', .12, wear=0), 14, at=(x, 0, i * 0.05))


@prop('filing_cabinet', tags='office furniture', shadow=1, wall=1)
def _(K, R):
    m = paint('#7c8078', .5)
    K.base(0, 0, 0, 0.4, 1.32, 0.6, m, b=0.01)
    for i in range(4):
        y = 0.06 + i * 0.315
        K.base(0, y, 0.305, 0.37, 0.3, 0.02, m, b=0.006)
        K.box((0, y + 0.17, 0.325), (0.13, 0.02, 0.025), chrome('#a0a0a0', .35), b=0.004); K.box((0, y + 0.23, 0.316), (0.08, 0.04, 0.003), paper(), b=0)


@prop('briefcase', tags='office luggage')
def _(K, R):
    m = M('leather', '#2a201c', .45)
    K.base(0, 0, 0, 0.44, 0.32, 0.1, m, b=0.015, seg=2)
    K.tube([(-0.06, 0.32, 0), (-0.05, 0.36, 0), (0.05, 0.36, 0), (0.06, 0.32, 0)], 0.01, m, 6, bend=0.02)
    for k in (-1, 1):
        K.box((k * 0.13, 0.3, 0.051), (0.03, 0.03, 0.006), M('brushed', '#b09a60', .3, 1), b=0)


@prop('corkboard', on='wall', tags='office home board')
def _(K, R):
    K.box((0, 0, 0.012), (0.9, 0.6, 0.024), M('dirt', '#9a7a58', .95), b=0.005, skip=('-z',))
    for k in (-1, 1):
        K.box((0, k * 0.3, 0.016), (0.94, 0.03, 0.032), wood('#6a5038'), b=0.005); K.box((k * 0.455, 0, 0.016), (0.03, 0.6, 0.032), wood('#6a5038'), b=0.005)
    for i in range(7):
        x, y = -0.32 + (i % 4) * 0.21 + R.uniform(-.03, .03), 0.13 - (i // 4) * 0.26 + R.uniform(-.03, .03)
        s = R.uniform(.13, .18)
        K.quad((0, 0, 0), s * 0.8, s, L(['doc', 'note', 'news1', 'doc', 'magazine'][i % 5]), m=T(x, y, 0.026 + i * 0.0008, rz=R.uniform(-8, 8)))


@prop('whiteboard', on='wall', tags='office board')
def _(K, R):
    K.box((0, 0, 0.012), (1.2, 0.8, 0.024), chrome('#a0a2a4', .4), b=0.006, skip=('-z',))
    K.box((0, 0, 0.025), (1.16, 0.76, 0.004), plastic('#c8cac6', .2, wear=0), b=0)
    K.box((0, -0.41, 0.04), (0.8, 0.015, 0.06), chrome('#a0a2a4', .4), b=0.003)
    for i in range(9):
        c = ['#2a3a7a', '#2a3a7a', '#8a2a24', '#222222'][i % 4]
        K.box((0, 0, 0), (R.uniform(.15, .4), 0.012, 0.001), plastic(c, .4, wear=0), b=0, m=T(-0.3 + (i // 5) * 0.55 + R.uniform(-.05, .05), 0.25 - (i % 5) * 0.1, 0.0275, rz=R.uniform(-3, 3)))


@prop('wall_clock', on='wall', tags='office home fixture')
def _(K, R):
    with K.at(T(rx=90)):
        K.lathe([(0.16, 0), (0.16, 0.04), (0.145, 0.045), (0.14, 0.035)], plastic('#2a2a2a', .4), 20); K.lathe([(0.14, 0.035), (0, 0.035)], paper('#d0cec6'), 20)
    for i in range(12):
        a = i * 30; K.box((0, 0.118, 0), (0.008, 0.022 if i % 3 == 0 else 0.012, 0.002), dark(), b=0, m=T(0, 0, 0.037, rz=a))
    K.box((0, 0.035, 0), (0.012, 0.08, 0.003), dark(), b=0, m=T(0, 0, 0.04, rz=55)); K.box((0, 0.05, 0), (0.008, 0.11, 0.003), dark(), b=0, m=T(0, 0, 0.042, rz=-70))


@prop('coat_hooks', on='wall', tags='home office fixture')
def _(K, R):
    K.box((0, 0, 0.012), (0.7, 0.09, 0.024), M('veneer', '#5a4030'), b=0.005)
    for i in range(4):
        K.tube([(-0.27 + i * 0.18, 0, 0.02), (-0.27 + i * 0.18, -0.03, 0.08), (-0.27 + i * 0.18, 0.03, 0.11)], 0.008, M('brushed', '#8a7a50', .4, 1), 5, bend=0.02)
    c = cloth('#4a463e')
    def fn(u, v):
        a = u * math.tau; sh = min(1, (1 - v) * 6) ** 0.8
        w = 0.04 + 0.15 * sh + 0.04 * (1 - v); f = 1 + (0.05 + 0.1 * (1 - v)) * math.sin(a * 5 + v * 2)
        d = 0.03 + 0.05 * sh
        return (-0.09 + math.cos(a) * w * f, -0.85 + v * 0.86 + 0.02 * math.sin(a * 3) * (1 - v), 0.04 + d + math.sin(a) * d * f)
    K.blob(fn, c, 16, 8)
    for k in (-1, 1):  # sleeves
        K.tube([(-0.09 + k * 0.15, -0.14, 0.1), (-0.09 + k * 0.22, -0.3, 0.12), (-0.09 + k * 0.21, -0.68, 0.13 + k * 0.01)], 0.045, c, 8, bend=0.1, r2=0.035)
    K.ball((-0.09, -0.06, 0.1), 0.07, cloth('#3e3a34'), 1, 0.1, s=(1.2, 0.8, 0.7))
    # scarf on another hook
    sc = cloth('#6a3a30')
    for k, L_ in ((-1, 0.55), (1, 0.42)):
        K.sheet(0.1, L_, sc, 2, 5, lambda u, v, k=k, L_=L_: (0.27 + k * 0.035 + (u - .5) * 0.09 * (0.5 + 0.5 * min(1, v * 4)), -0.02 - v * L_, 0.09 + 0.03 * k * min(1, v * 5) + 0.012 * math.sin(u * 6 + v * 4)))


@prop('shelf', on='wall', tags='home office shelf')
def _(K, R):
    w = M('veneer', '#6a4c34', .5)
    K.box((0, 0, 0.12), (0.9, 0.03, 0.24), w, b=0.005)
    for k in (-1, 1):
        K.prism([(0, -0.015), (0, -0.18), (-0.18, -0.015)], -0.012, 0.012, steel('#2a2a2a'), axis='x', at=(k * 0.32, 0, 0))
    x = -0.4
    for i in range(7):
        t = R.uniform(.03, .05); h = R.uniform(.18, .25)
        K.base(x + t / 2, 0.015, 0.11, t, h, 0.16, M('leather', R.choice(BOOKS), .6), b=0.003); x += t + 0.003
    with K.at(T(0.25, 0.015, 0.12)):
        flowerpot(K, 0.06, 0.1); foliage(K, (0, 0.09, 0), 0.02, 8, 5, L_=0.14)


@prop('tv_old', on='top', tags='home tv', shadow=1)
def _(K, R):
    m = plastic('#3a3632', .5, wear=.4)
    K.base(0, 0, 0.05, 0.56, 0.44, 0.3, m, b=0.02, seg=2)
    with K.at(T(0, 0.21, -0.2, rx=-90)):
        K.box((0, 0, 0), (0.3, 0.22, 0.26), m, b=0.02, taper=(1.6, 1.45))
    K.box((-0.05, 0.23, 0.2), (0.4, 0.32, 0.02), plastic('#1c2224', .1, wear=0), b=0.01, seg=2)
    for i in range(2):
        K.cyl((0.215, 0.32 - i * 0.08, 0.2), (0.215, 0.32 - i * 0.08, 0.22), 0.022, chrome('#888888', .4), 8)
    K.cyl((0, 0.44, 0), (-0.2, 0.8, -0.05), 0.003, chrome(), 4); K.cyl((0, 0.44, 0), (0.25, 0.75, -0.05), 0.003, chrome(), 4)


@prop('fan_desk', on='top', tags='home office')
def _(K, R):
    m = plastic('#8a9a98', .4)
    K.lathe([(0, 0), (0.1, 0), (0.09, 0.03), (0.02, 0.05), (0.018, 0.25)], m, 12)
    with K.at(T(0, 0.3, 0, rx=80)):
        K.lathe([(0, -0.1), (0.05, -0.09), (0.055, 0), (0.03, 0.03)], m, 10)
        for i in range(3):
            K.box((0.08, 0.03, 0), (0.1, 0.004, 0.07), plastic('#5a6a78', .3), b=0, m=T(ry=i * 120) @ T(rx=25))
        for r, y in ((0.15, 0.03), (0.11, 0.065), (0.06, 0.08)):
            K.torus((0, y, 0), r, 0.003, chrome(), 16, 3)
        for i in range(6):
            a = i * math.pi / 3; K.cyl((0, 0.085, 0), (math.cos(a) * 0.15, 0.03, math.sin(a) * 0.15), 0.003, chrome(), 3, caps=False)
