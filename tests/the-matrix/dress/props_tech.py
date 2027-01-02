"""Industrial, ship and rooftop kit, rubble, and wall and ceiling services."""
import math, random, bmesh
import dresskit as dk
from mathutils import Vector, Matrix
from kitlib import *
from props_street import nz, drum, bucket, cbox

GUN = '#5a6064'


def bolts(K, pts, r=0.008, h=0.008, axis=(0, 0, 1), mat=None):
    if K.lod:
        return
    mat = mat or steel('#7a7c7e', .4); d = Vector(axis) * h
    for p in pts:
        K.cyl(Vector(p), Vector(p) + d, r, mat, 6)


# ------------------------------------------------------------------ wall services (origin on the wall, +Z out)
@prop('junction_box', on='wall', tags='electric service')
def _(K, R):
    m = paint('#7a7e7a', .5)
    K.box((0, 0, 0.06), (0.26, 0.32, 0.12), m, b=0.01, skip=('-z',))
    K.box((0, 0, 0.125), (0.24, 0.3, 0.014), m, b=0.005, faces={'+z': L('elecdoor')})
    for y in (-0.09, 0.09):
        K.post(-0.128, y - 0.025, 0.122, 0.008, 0.05, steel(), n=6)
    for x in (-0.06, 0.05):
        K.cyl((x, 0.16, 0.05), (x, 0.19, 0.05), 0.022, steel(), 8); K.cyl((x, 0.19, 0.05), (x, 0.7, 0.05), 0.014, galv(), 8, caps=False)
    K.cyl((0, -0.16, 0.05), (0, -0.19, 0.05), 0.022, steel(), 8); K.cyl((0, -0.19, 0.05), (0, -0.6, 0.05), 0.014, galv(), 8, caps=False)
    for y in (0.5, -0.45):
        K.box((0, y, 0.03), (0.2 if y > 0 else 0.07, 0.025, 0.06 if y < 0 else 0.012), galv('#707070'), b=0)


@prop('fuse_board', on='wall', tags='electric service', shadow=1)
def _(K, R):
    m = paint('#6c726c', .5)
    K.box((0, 0, 0.1), (0.6, 0.8, 0.2), m, b=0.012, skip=('-z',))
    for k in (-1, 1):
        K.box((k * 0.145, 0, 0.207), (0.28, 0.76, 0.016), m, b=0.006, faces={'+z': L('elecdoor', '#e0e0e0')})
    K.quad((-0.145, 0.12, 0.2165), 0.12, 0.12, L('warn'))
    K.box((0.36, 0.05, 0.07), (0.1, 0.24, 0.14), paint('#5a5e5a'), b=0.008)
    K.box((0, 0, 0), (0.02, 0.2, 0.03), paint('#8a2a20'), b=0.005, m=T(0.43, 0.12, 0.09, rx=25))
    for i, x in enumerate((-0.2, -0.1, 0.0, 0.15)):
        r = 0.016 if i < 3 else 0.028
        K.cyl((x, 0.4, 0.08), (x, 0.43, 0.08), r * 1.4, steel(), 8); K.cyl((x, 0.43, 0.08), (x, 1.1, 0.08), r, galv(), 8, caps=False)
    K.box((-0.02, 0.85, 0.04), (0.5, 0.04, 0.08), galv('#6a6a6a'), b=0.004)


@prop('meter', on='wall', tags='electric service street')
def _(K, R):
    m = paint('#6a6e70', .5)
    K.box((0, 0, 0.06), (0.2, 0.28, 0.12), m, b=0.01, skip=('-z',))
    with K.at(T(0, 0.02, 0.12, rx=90)):
        K.lathe([(0.085, 0), (0.085, 0.02), (0.075, 0.025)], steel(), 14); K.lathe([(0.075, 0.025), (0.072, 0.09), (0.055, 0.115), (0, 0.12)], plastic('#59605e', .08, wear=0), 14)
    K.cyl((0, 0.14, 0.05), (0, 0.9, 0.05), 0.02, galv(), 8, caps=False); K.cyl((0, -0.14, 0.05), (0, -1.2, 0.05), 0.02, galv(), 8, caps=False)


@prop('switch_box', on='wall', tags='electric service small')
def _(K, R):
    K.box((0, 0, 0.03), (0.09, 0.13, 0.06), galv('#80827e'), b=0.006, skip=('-z',))
    K.box((0, 0, 0.07), (0.015, 0.04, 0.03), plastic('#1a1a1a'), b=0.004)
    K.cyl((0, 0.065, 0.025), (0, 0.8, 0.025), 0.011, galv(), 6, caps=False)


@prop('socket', on='wall', tags='electric small indoor')
def _(K, R):
    K.box((0, 0, 0.005), (0.075, 0.12, 0.01), plastic('#c4c0b4', .4), b=0.004, skip=('-z',))
    for y in (-0.025, 0.025):
        for x in (-0.008, 0.008):
            K.box((x, y, 0.0105), (0.004, 0.012, 0.001), dark(), b=0)


@prop('wall_vent', on='wall', tags='vent service')
def _(K, R):
    m = galv('#8a8c8a', .5)
    W, H = 0.6, 0.4
    K.box((0, 0, 0.005), (W - 0.04, H - 0.04, 0.01), dark(), b=0, skip=('-z',))
    for k in (-1, 1):
        K.box((0, k * H / 2, 0.025), (W + 0.04, 0.04, 0.05), m, b=0.006); K.box((k * W / 2, 0, 0.025), (0.04, H, 0.05), m, b=0.006)
    n = 7 if not K.lod else 4
    for i in range(n):
        K.box((0, 0, 0), (W - 0.03, 0.006, 0.06), m, b=0, m=T(0, -H / 2 + (i + 0.5) * H / n, 0.025, rx=40))


@prop('wall_vent_round', on='wall', tags='vent service')
def _(K, R):
    m = paint('#6e726e', .5)
    K.box((0, 0, 0.04), (0.5, 0.5, 0.08), m, b=0.012, skip=('-z',), faces={'+z': L('acfan', '#b0b0b0')})
    with K.at(T(0, 0, 0.08, rx=90)):
        K.lathe([(0.23, 0), (0.23, 0.03), (0.215, 0.035), (0.21, 0.0)], m, 20)


@prop('exhaust_hood', on='wall', tags='vent service street')
def _(K, R):
    m = galv('#84888a', .5)
    K.prism([(0, -0.2), (0, 0.22), (-0.12, 0.22), (-0.34, -0.12), (-0.34, -0.2)], -0.25, 0.25, m, b=0.01, axis='x')
    K.box((0, -0.201, 0.17), (0.44, 0.004, 0.28), dark(), b=0)
    K.box((0, 0.01, 0.008), (0.58, 0.5, 0.016), m, b=0.004, skip=('-z',))


def ac_unit(K, w=0.8, h=0.55, d=0.3, col='#a8a598'):
    m = paint(col, .55, wear=.5)
    K.base(0, 0, 0, w, h, d, m, b=0.015, seg=2, faces={'+x': L('louvre', '#d8d8d8'), '-x': L('louvre', '#d8d8d8')})
    s = h * 0.86; K.quad((-w / 2 + s / 2 + 0.03, h / 2, d / 2), s, s, L('acfan'))
    K.box((w / 2 - 0.12, h * 0.3, d / 2 + 0.004), (0.16, 0.2, 0.01), m.but(col='#98958a'), b=0.004)
    K.box((w / 2 - 0.12, h * 0.75, d / 2 + 0.002), (0.12, 0.04, 0.004), plastic('#4a5a6a'), b=0)
    for k in (-1, 1):
        K.base(k * w * 0.35, -0.04, 0, 0.05, 0.04, d + 0.06, steel('#444444'), b=0.004)


@prop('ac_wall', on='wall', tags='ac service street', shadow=1)
def _(K, R):
    with K.at(T(0, -0.25, 0.22)):
        ac_unit(K)
    s = steel('#3a3a3a')
    for k in (-1, 1):
        x = k * 0.28; K.box((x, -0.305, 0.22), (0.04, 0.03, 0.44), s, b=0.004); K.box((x, -0.45, 0.015), (0.04, 0.32, 0.03), s, b=0.004)
        K.cyl((x, -0.58, 0.02), (x, -0.31, 0.36), 0.012, s, 4)
    K.tube([(0.4, -0.1, 0.15), (0.52, -0.1, 0.15), (0.55, -0.05, 0.05), (0.55, 0.5, 0.04)], 0.022, M('fabric', '#b8b4a8', .8), 6, bend=0.06)
    K.tube([(0.4, -0.18, 0.2), (0.48, -0.2, 0.2), (0.5, -0.7, 0.1)], 0.008, plastic('#888880'), 4, bend=0.05)


@prop('ac_window', on='wall', tags='ac street', shadow=1)
def _(K, R):
    m = paint('#9c988a', .6, wear=.6)
    K.box((0, 0, 0.22), (0.62, 0.4, 0.44), m, b=0.012, skip=('-z',), faces={'+z': L('louvre'), '+x': L('louvre', '#c8c8c8'), '-x': L('louvre', '#c8c8c8')})
    K.box((0, 0.205, 0.22), (0.64, 0.015, 0.46), M('rust', '#6a5040'), b=0.004)
    for k in (-1, 1):
        K.cyl((k * 0.22, -0.45, 0.0), (k * 0.22, -0.2, 0.38), 0.012, steel('#3a3a3a'), 4)


@prop('wall_lamp', on='wall', tags='lamp fixture')
def _(K, R):
    """Caged bulkhead lamp (unlit)."""
    m = paint('#3a3e40', .5)
    with K.at(T(rx=90)):
        K.lathe([(0.09, 0), (0.09, 0.03), (0.07, 0.04)], m, 12); K.lathe([(0.06, 0.04), (0.06, 0.12), (0.04, 0.16), (0, 0.17)], plastic('#c8c0a0', .2, wear=0), 12)
        K.torus((0, 0.11, 0), 0.07, 0.005, m, 12, 4)
        for i in range(4):
            a = i * math.pi / 2; c, s = math.cos(a), math.sin(a)
            K.tube([(c * 0.07, 0.03, s * 0.07), (c * 0.07, 0.13, s * 0.07), (0, 0.185, 0)], 0.005, m, 4, bend=0.03, caps=False)


@prop('alarm_bell', on='wall', tags='fixture street')
def _(K, R):
    K.box((0, 0, 0.02), (0.16, 0.16, 0.04), paint('#7a2420'), b=0.008)
    with K.at(T(0, 0, 0.04, rx=90)):
        K.lathe([(0.12, 0.0), (0.115, 0.03), (0.08, 0.07), (0.02, 0.085), (0, 0.085)], paint('#9a2a20', .35), 16)


@prop('cctv', on='wall', tags='fixture security')
def _(K, R):
    m = paint('#b0b0a8', .5)
    K.box((0, 0, 0.01), (0.1, 0.14, 0.02), m, b=0.005); K.tube([(0, 0, 0.02), (0, 0, 0.18), (0, 0.06, 0.2)], 0.015, m, 6, bend=0.03)
    with K.at(T(0, 0.11, 0.22, ry=25, rx=18)):
        K.box((0, 0, 0), (0.09, 0.09, 0.26), m, b=0.012); K.box((0, 0.055, 0.03), (0.12, 0.008, 0.32), m, b=0.003)
        K.cyl((0, 0, 0.13), (0, 0, 0.15), 0.032, plastic('#101214', .1), 10)


@prop('hose_reel', on='wall', tags='safety fixture')
def _(K, R):
    r = paint('#7a2a24', .5); hose = rubber('#8a3a2c', rough=.6)
    K.box((0, 0, 0.015), (0.16, 0.5, 0.03), r, b=0.005)
    for y in (-0.2, 0.2):
        K.box((-0.1, y, 0.1), (0.03, 0.03, 0.2), r, b=0.004)
    K.box((-0.1, 0, 0.2), (0.03, 0.43, 0.04), r, b=0.004)
    with K.at(T(-0.08, 0, 0.3, rz=-90)):
        K.box((0, -0.02, -0.05), (0.05, 0.03, 0.14), r, b=0.004)
        for y in (0, 0.15):
            K.lathe([(0.2, y), (0.28, y), (0.28, y + 0.012), (0.2, y + 0.012), (0.2, y)], r, 20)
            for i in range(4):
                K.box((0, 0, 0), (0.44, 0.01, 0.035), r, b=0, m=T(0, y + 0.006, 0, ry=i * 45))
        K.lathe([(0.05, -0.01), (0.05, 0.18), (0, 0.18)], steel(), 10)
        K.lathe([(0.1, 0.014), (0.22, 0.014)] + [((0.225 if j == 0 else 0.24), 0.014 + (i + j * 0.5) * 0.0224) for i in range(6) for j in (0, 1)][1:] + [(0.22, 0.148), (0.1, 0.148)], hose, 18)
    K.tube([(0, -0.05, 0.53), (0, -0.3, 0.54), (0.02, -0.42, 0.5)], 0.014, hose, 6, bend=0.05)
    K.cyl((0.02, -0.42, 0.5), (0.025, -0.52, 0.48), 0.022, M('brushed', '#a08a50', .4, 1), 8, r2=0.012)


def valve(K, c, r=0.1, axis='z', col='#8a2a20'):
    m = paint(col, .5)
    X = T(*c) @ ({'z': T(rx=90), 'y': T(), 'x': T(rz=90)}[axis])
    with K.at(X):
        K.torus((0, 0.08, 0), r, r * 0.11, m, 16, 5); K.post(0, -0.02, 0, r * 0.14, 0.11, steel(), n=6); K.post(0, 0.07, 0, r * 0.22, 0.025, m, n=6)
        for i in range(4):
            a = i * math.pi / 2 + 0.4; K.cyl((0, 0.08, 0), (math.cos(a) * r, 0.08, math.sin(a) * r), r * 0.07, m, 4, caps=False)


def flange(K, a, d, r, mat):
    a, d = Vector(a), Vector(d).normalized()
    K.cyl(a - d * r * 0.25, a + d * r * 0.25, r * 1.5, mat, 12, bev=r * 0.08)


@prop('pipe_valve', on='wall', tags='pipe service')
def _(K, R):
    m = M('worn', '#5a6a60', .6); r = 0.05
    K.cyl((0, -1.0, 0.12), (0, 1.0, 0.12), r, m, 12, caps=False)
    K.lathe([(r, -0.14), (0.085, -0.08), (0.09, 0), (0.085, 0.08), (r, 0.14)], steel('#4a4c4c'), 12, at=(0, 0, 0.12))
    for y in (-0.16, 0.16, 0.8):
        flange(K, (0, y, 0.12), (0, 1, 0), r, steel('#4a4c4c'))
    K.cyl((0, 0, 0.18), (0, 0, 0.26), 0.03, steel('#4a4c4c'), 8); valve(K, (0, 0, 0.25), 0.11)
    for y in (-0.7, 0.55):
        K.box((0, y, 0.06), (0.05, 0.04, 0.12), steel('#333333'), b=0); K.cyl((0, y - 0.02, 0.12), (0, y + 0.02, 0.12), r * 1.15, steel('#333333'), 10)


@prop('gas_riser', on='wall', tags='pipe service street')
def _(K, R):
    m = paint('#8a7a3a', .55, wear=.7); r = 0.03
    K.tube([(-0.3, -0.8, 0.1), (-0.3, 0.1, 0.1), (0.3, 0.1, 0.1), (0.3, 0.9, 0.1)], r, m, 10, bend=0.07, caps=False)
    K.tube([(0, 0.1, 0.1), (0, -0.15, 0.1)], r, m, 10)
    K.base(0, -0.5, 0.13, 0.3, 0.34, 0.2, paint('#7c7e78'), b=0.03, seg=2, faces={'+z': L('gauges', '#c0c0c0')})
    valve(K, (-0.3, -0.3, 0.12), 0.06)
    for p in ((-0.3, -0.6, 0.1), (0.3, 0.6, 0.1)):
        flange(K, p, (0, 1, 0), r, m)


@prop('cable_bundle', on='wall', tags='cable service')
def _(K, R):
    """Sagging bundle strung between clips, 2.4 m wide."""
    cols = ['#1c1c1c', '#2a2c30', '#3a3a38', '#1e2a3a', '#4a2420']
    for i in range(5 if not K.lod else 3):
        y = (i % 3) * 0.025 - 0.02; z = 0.03 + (i // 3) * 0.025 + (i % 2) * 0.008; sag = 0.06 + R.uniform(0, 0.12)
        pts = catenary((-1.2, y, z), (0, y, z), sag, 8) + catenary((0, y, z), (1.2, y, z), sag * R.uniform(.6, 1.3), 8)[1:]
        K.tube(pts, R.uniform(0.008, 0.016), rubber(cols[i]), 5, caps=False)
    for x in (-1.2, 0, 1.2):
        K.box((x, 0, 0.04), (0.04, 0.12, 0.08), galv('#707070'), b=0.005)


@prop('conduit_run', on='wall', tags='conduit service')
def _(K, R):
    g = galv('#8c8e8e')
    for i in range(3):
        y = (i - 1) * 0.06
        K.tube([(-1.2, y, 0.035), (0.9 - i * 0.08, y, 0.035), (0.9 - i * 0.08, 0.9, 0.035)], 0.014, g, 6, bend=0.1, caps=False)
        K.cyl((-0.4, y, 0.035), (-0.35, y, 0.035), 0.019, g, 6)
    K.box((-0.9, 0, 0.04), (0.14, 0.22, 0.08), paint('#6a6e6c'), b=0.008)
    for x in (-0.6, 0.1, 0.6):
        K.box((x, 0, 0.012), (0.04, 0.24, 0.024), galv('#6a6a6a'), b=0)


@prop('wall_pipes', on='wall', tags='pipe service')
def _(K, R):
    """Three horizontal pipes, 3 m long."""
    for i, (y, r, m) in enumerate([(0, 0.06, M('worn', '#6a5a48', .6)), (0.17, 0.035, paint('#4a5a66')), (-0.14, 0.025, M('brushed', '#9a6a48', .4, 1))]):
        z = 0.08 + r
        K.cyl((-1.5, y, z), (1.5, y, z), r, m, 12 if r > 0.05 else 8, caps=False)
        flange(K, (-0.6 + i * 0.5, y, z), (1, 0, 0), r, m)
    for x in (-1.1, 1.1):
        K.box((x, 0.02, 0.02), (0.05, 0.5, 0.04), steel('#333333'), b=0.004); K.box((x, -0.085, 0.12), (0.04, 0.03, 0.22), steel('#333333'), b=0)


# ------------------------------------------------------------------ ceiling services (hang from y = 0)
@prop('ceil_pipes', on='ceil', tags='pipe service ceiling')
def _(K, R):
    for x, r, m in ((-0.15, 0.07, M('worn', '#6a645a', .6)), (0.08, 0.04, paint('#6a2c24')), (0.22, 0.04, galv())):
        K.cyl((x, -0.35 + r, -1.5), (x, -0.35 + r, 1.5), r, m, 12 if r > 0.05 else 8, caps=False); flange(K, (x, -0.35 + r, x * 3), (0, 0, 1), r, m)
    for z in (-1, 1):
        K.box((0.03, -0.37, z), (0.6, 0.04, 0.04), steel('#3a3a3a'), b=0.004)
        for x in (-0.25, 0.31):
            K.cyl((x, -0.37, z), (x, 0, z), 0.007, galv(), 4, caps=False)


@prop('duct', on='ceil', tags='duct service ceiling', shadow=1)
def _(K, R):
    g = galv('#8e9294', .5)
    K.box((0, -0.35, 0), (0.7, 0.4, 3.0), g, b=0.01, skip=('+z', '-z'))
    for i in range(4):
        K.box((0, -0.35, -1.5 + i), (0.75, 0.45, 0.04), galv('#7a7e80'), b=0.006, skip=())
    for z in (-1, 1):
        for x in (-0.4, 0.4):
            K.cyl((x, -0.6, z), (x, 0, z), 0.007, galv(), 4, caps=False)
        K.box((0, -0.59, z), (0.86, 0.03, 0.04), steel('#444444'), b=0)
    K.quad((0, -0.551, 0.5), 0.5, 0.5, L('louvre'), '-y')


@prop('cable_tray', on='ceil', tags='cable service ceiling')
def _(K, R):
    g = galv('#7e8284')
    for k in (-1, 1):
        K.box((k * 0.2, -0.3, 0), (0.015, 0.08, 3.0), g, b=0)
        for z in (-1, 1):
            K.cyl((k * 0.24, -0.36, z), (k * 0.24, 0, z), 0.007, g, 4, caps=False)
    for z in (-1, 1):
        K.box((0, -0.355, z), (0.54, 0.03, 0.04), g, b=0)
    for i in range(10 if not K.lod else 5):
        n = 10 if not K.lod else 5; K.box((0, -0.335, -1.35 + i * 2.7 / (n - 1)), (0.4, 0.012, 0.03), g, b=0)
    for i in range(7 if not K.lod else 4):
        x = -0.15 + i * 0.05; r = R.uniform(0.012, 0.022)
        K.tube([(x + 0.02 * math.sin(t * 2 + i), -0.325 + r + (0.03 if i % 3 == 2 else 0), -1.5 + t * 0.5) for t in range(7)], r, rubber(['#1c1c1c', '#33363a', '#26344a', '#5a4a20'][i % 4]), 5, caps=False)


@prop('hanging_cables', on='ceil', tags='cable ceiling ship')
def _(K, R):
    """A tied bundle running along Z between ceiling hangers, entering the slab through sleeves at both ends."""
    cols = ['#1a1a1a', '#26282b', '#1e1f21', '#2c3034', '#222a31', '#302c28']
    zs, top = [-1.1, 0.0, 1.1], -0.1
    sags = [0.16, 0.2]
    n = 5 if not K.lod else 3
    steelm = steel('#3c3e3e')
    for z in zs:
        K.box((0, -0.006, z), (0.16, 0.012, 0.06), steelm, b=0)
        for x in (-0.065, 0.065):
            K.box((x, -0.075, z), (0.012, 0.14, 0.03), steelm, b=0)
        K.box((0, -0.15, z), (0.142, 0.014, 0.03), steelm, b=0)
    for z in (-1.4, 1.4):
        K.cyl((0, 0, z), (0, -0.03, z), 0.085, steelm, 8)
    for i in range(n):
        a = i / n * math.tau; r = (0.012, 0.016, 0.01, 0.02, 0.013, 0.011)[i] * (1.3 if K.lod else 1)
        ox, oy = math.cos(a) * 0.036, -0.118 + math.sin(a) * 0.016
        loose = 0.16 if i == 2 else R.uniform(0, 0.035)
        pts = [Vector((ox * .8, 0, -1.4)), Vector((ox * .8, -0.06, -1.38)), Vector((ox, oy + 0.02, -1.3))]
        for k in range(2):
            seg = catenary((ox, oy, zs[k]), (ox, oy, zs[k + 1]), sags[k] + (loose if k == 1 or i != 2 else loose * .5), 6)
            for j, p in enumerate(seg):
                if k and not j: continue
                w = math.sin(math.pi * j / 6); p = Vector(p); p.x += ox * 0.5 * w
                pts.append(p)
        pts += [Vector((ox, oy + 0.02, 1.3)), Vector((ox * .8, -0.06, 1.38)), Vector((ox * .8, 0, 1.4))]
        K.tube(pts, r, rubber(cols[i]), 4, caps=False)


@prop('cage_lamp', on='ceil', tags='lamp ceiling')
def _(K, R):
    m = paint('#3a403c', .5)
    K.cyl((0, 0, 0), (0, -0.5, 0), 0.008, rubber(), 4, caps=False)
    K.lathe([(0.2, -0.72), (0.19, -0.7), (0.06, -0.58), (0.04, -0.56), (0.03, -0.5), (0, -0.5)], m, 16)
    K.lathe([(0, -0.6), (0.05, -0.6), (0.195, -0.72)], plastic('#b8b4a8', .5), 16)
    K.ball((0, -0.68, 0), 0.04, plastic('#d8d0b8', .2, wear=0), 1)


@prop('strip_light', on='ceil', tags='lamp ceiling')
def _(K, R):
    K.box((0, -0.44, 0), (1.3, 0.06, 0.16), paint('#a8a8a0'), b=0.008)
    for z in (-0.04, 0.04):
        K.cyl((-0.6, -0.49, z), (0.6, -0.49, z), 0.016, plastic('#d0d0c8', .3, wear=0), 6)
    for x in (-0.45, 0.45):
        K.cyl((x, -0.41, 0), (x, 0, 0), 0.004, steel(), 4, caps=False)


@prop('sprinkler', on='ceil', tags='ceiling small')
def _(K, R):
    b = M('brushed', '#a08850', .35, 1)
    K.lathe([(0, -0.07), (0.03, -0.07), (0.03, -0.065), (0.006, -0.06), (0.006, -0.03), (0.015, -0.02), (0.035, -0.01), (0.035, 0)], b, 8)


# ------------------------------------------------------------------ ship and machine greebles
def greeble_panel(K, w, h, seed, depth=0.07, base='#4e5458', kinds=None):
    K.box((0, 0, 0.012), (w + 0.06, h + 0.06, 0.024), steel(base, .55), b=0.008, skip=('-z',))
    bm = bmesh.new()
    kw = dict(kinds=kinds) if kinds else {}
    dk.greebles_bm(bm, Matrix.Translation((-w / 2, -h / 2, 0.024)), w, h, depth, seed, 0.9, 4, min(w, h) * 0.22, bevel=0 if K.lod else 0.004, **kw)
    mats = [steel('#6a7074', .5), paint('#5c6660', .55), steel('#3c4044', .5), paint('#7a6a48', .55)]
    K.custom(bm, mats[0], mats={i: (m, None) for i, m in enumerate(mats)})
    bolts(K, [(sx * (w / 2 + 0.012), sy * (h / 2 + 0.012), 0.024) for sx in (-1, 1) for sy in (-1, 1)])


@prop('greeble1', on='wall', tags='greeble ship')
def _(K, R): greeble_panel(K, 0.8, 0.5, 3)


@prop('greeble2', on='wall', tags='greeble ship')
def _(K, R): greeble_panel(K, 0.5, 0.8, 8, 0.09)


@prop('greeble3', on='wall', tags='greeble ship')
def _(K, R): greeble_panel(K, 1.2, 0.4, 12, 0.06, kinds=('pipe', 'vent', 'ribs', 'box'))


@prop('greeble_s', on='wall', tags='greeble ship small')
def _(K, R): greeble_panel(K, 0.3, 0.3, 21, 0.05, kinds=('box', 'cyl', 'stack', 'vent'))


@prop('control_box', on='wall', tags='greeble ship electric')
def _(K, R):
    m = paint('#56605c', .55, wear=.9)
    K.box((0, 0, 0.09), (0.44, 0.5, 0.18), m, b=0.015, seg=2, skip=('-z',), faces={'+z': L('gauges')})
    K.box((0, 0.27, 0.12), (0.5, 0.03, 0.24), m, b=0.008)
    for i in range(4):
        x = -0.15 + i * 0.1
        K.post(x, -0.28, 0.08, 0.02, 0.03, steel(), n=6)
        K.tube([(x, -0.28, 0.08), (x, -0.45 - i * 0.03, 0.1), (x + 0.1 * (i - 1.5), -0.7, 0.04), (x + 0.12 * (i - 1.5), -1.1, 0.03)], 0.013, rubber(['#1c1c1c', '#2c3440'][i % 2]), 5, bend=0.08, caps=False)


@prop('ship_hatch', on='wall', tags='greeble ship hatch')
def _(K, R):
    m = M('worn', '#5a6062', .55)
    K.prism(rrect(0.8, 1.0, 0.14, 4), 0, 0.04, steel('#44484a'), b=0.01, axis='z')
    K.prism(rrect(0.66, 0.86, 0.1, 4), 0.04, 0.08, m, b=0.012, axis='z')
    K.prism(rrect(0.46, 0.62, 0.06, 3), 0.08, 0.095, m, b=0.008, axis='z')
    valve(K, (0, 0, 0.09), 0.14, col='#8a6a2a')
    for y in (-0.28, 0.28):
        K.post(-0.36, y - 0.07, 0.07, 0.025, 0.14, steel('#333333'), n=8); K.box((-0.3, y, 0.085), (0.12, 0.06, 0.02), steel('#333333'), b=0.004)
    bolts(K, [(0.365, y, 0.04) for y in (-0.3, 0, 0.3)] + [(x, y, 0.04) for x in (-0.2, 0, 0.2) for y in (-0.465, 0.465)], 0.012, 0.012)


@prop('breaker_rack', on='wall', tags='greeble ship electric')
def _(K, R):
    m = steel('#3e4246', .5)
    K.box((0, 0, 0.1), (0.6, 0.9, 0.2), m, b=0.012, skip=('-z',), faces={'+z': L('rack')})
    for i in range(5):
        y = 0.33 - i * 0.165; x0 = R.uniform(-.2, 0); x1 = x0 + R.uniform(.1, .25)
        K.tube(catenary((x0, y, 0.2), (x1, y - 0.16, 0.2), 0.08, 6), 0.007, rubber(['#6a2a20', '#2a4a6a', '#8a7a2a', '#1c1c1c', '#3a5a3a'][i]), 4, caps=False)
    for k in (-1, 1):
        K.box((k * 0.32, 0, 0.1), (0.03, 0.96, 0.22), steel('#55595c'), b=0.005)


@prop('wall_tank', on='wall', tags='greeble ship tank')
def _(K, R):
    m = M('worn', '#6a4a3a', .55)
    K.lathe([(0, -0.5), (0.1, -0.48), (0.16, -0.42), (0.17, -0.35), (0.17, 0.35), (0.16, 0.42), (0.1, 0.48), (0, 0.5)], m, 16, at=(0, 0, 0.22))
    for y in (-0.22, 0.22):
        K.cyl((0, y - 0.025, 0.22), (0, y + 0.025, 0.22), 0.178, steel('#333333'), 16, caps=False); K.box((0, y, 0.04), (0.3, 0.05, 0.08), steel('#333333'), b=0.005)
    K.tube([(0, 0.48, 0.22), (0, 0.7, 0.22), (0, 0.7, 0.0)], 0.03, steel(), 8, bend=0.08, caps=False)
    K.tube([(0, -0.48, 0.22), (0, -0.65, 0.22), (0.4, -0.65, 0.22), (0.4, -0.65, 0)], 0.025, M('brushed', '#9a6a48', .4, 1), 8, bend=0.06, caps=False)
    with K.at(T(0, 0.05, 0.385, rx=90)):
        K.lathe([(0.06, 0), (0.06, 0.03), (0.05, 0.035)], steel(), 12); K.lathe([(0.05, 0.035), (0, 0.035)], paper('#c8c4b4'), 12)


def ammo(K, col='#4e5440', lab=True):
    m = M('worn', col, .6, tint=False)
    K.base(0, 0, 0, 0.7, 0.36, 0.42, m, b=0.012, faces={'+z': L('mil')} if lab else None)
    K.base(0, 0.36, 0, 0.72, 0.06, 0.44, m, b=0.012)
    for k in (-1, 1):
        K.box((k * 0.22, 0.35, 0.222), (0.05, 0.09, 0.015), steel('#888888'), b=0.004)
        K.tube([(k * 0.35, 0.26, -0.08), (k * 0.39, 0.22, -0.07), (k * 0.39, 0.22, 0.07), (k * 0.35, 0.26, 0.08)], 0.01, steel('#333333'), 5, bend=0.02)
        for z in (-1, 1):
            K.base(k * 0.345, 0, z * 0.205, 0.03, 0.36, 0.03, steel('#3a3c3a'), b=0.005)


@prop('cargo_case', tags='case ship industrial', shadow=1)
def _(K, R): ammo(K)


@prop('cargo_cases', tags='case ship stack', shadow=1)
def _(K, R):
    ammo(K)
    with K.at(T(0.03, 0.42, 0, ry=-7)):
        ammo(K, '#55584e')
    with K.at(T(0.72, 0, 0.05, ry=70)):
        ammo(K, '#5e5a4a', False)


@prop('hard_case', tags='case industrial')
def _(K, R):
    m = plastic('#2e3032', .55, wear=.6)
    K.base(0, 0, 0, 0.55, 0.2, 0.4, m, b=0.025, seg=2); K.base(0, 0.13, 0, 0.565, 0.02, 0.415, m, b=0.006)
    for i in range(4):
        K.base(-0.18 + i * 0.12, 0.2, 0, 0.04, 0.012, 0.32, m, b=0.004)
    for k in (-1, 1):
        K.box((k * 0.16, 0.13, 0.208), (0.05, 0.07, 0.015), plastic('#8a6a20'), b=0.004)
    K.box((0, 0.1, 0.225), (0.16, 0.03, 0.03), rubber(), b=0.01)


@prop('toolbox', on='top', tags='tools industrial')
def _(K, R):
    m = paint('#8a2a22', .45, wear=1)
    K.base(0, 0, 0, 0.5, 0.16, 0.22, m, b=0.008)
    K.prism([(-0.11, 0.16), (0.11, 0.16), (0.06, 0.23), (-0.06, 0.23)], -0.25, 0.25, m, b=0.008, axis='x')
    K.tube([(-0.12, 0.23, 0), (-0.11, 0.27, 0), (0.11, 0.27, 0), (0.12, 0.23, 0)], 0.01, chrome('#999999', .4), 6, bend=0.02)
    for k in (-1, 1):
        K.box((k * 0.15, 0.16, 0.113), (0.03, 0.05, 0.01), chrome('#999999', .4), b=0)


@prop('jerrycan', tags='can industrial')
def _(K, R):
    m = M('worn', '#7a2c22', .55, tint=True)
    K.base(0, 0, 0, 0.34, 0.4, 0.16, m, b=0.025, seg=2)
    for k in (-1, 1):
        for a in (40, -40):
            K.box((0, 0, 0), (0.3, 0.025, 0.01), m, b=0.004, m=T(0, 0.2, k * 0.081, rz=a))
    for z in (-0.05, 0, 0.05):
        K.tube([(-0.14, 0.39, z), (-0.12, 0.46, z), (0.04, 0.46, z), (0.07, 0.39, z)], 0.011, m, 5, bend=0.02)
    K.cyl((0.1, 0.39, 0), (0.14, 0.45, 0), 0.028, m, 8)


PROPS['jerrycan'][1]['tints'] = ['#7a2c22', '#4a5238', '#8a7a3a']


@prop('gas_cylinder', tags='cylinder industrial ship', shadow=1)
def _(K, R):
    for i, (x, c) in enumerate(((0, '#4a6a50'), (0.26, '#6a3a2a'))):
        m = paint(c, .45, wear=.8)
        K.lathe([(0, 0), (0.1, 0), (0.115, 0.02), (0.115, 1.1), (0.1, 1.2), (0.05, 1.27), (0.035, 1.29), (0.035, 1.33)], m, 14, at=(x, 0, 0))
        K.lathe([(0.05, 1.3), (0.05, 1.42), (0.03, 1.45), (0, 1.45)], steel('#555555'), 10, at=(x, 0, 0))
    K.box((0.13, 0.95, 0.118), (0.5, 0.02, 0.01), steel('#777777'), b=0)


@prop('cable_coil', tags='cable coil', flat=0)
def _(K, R):
    pts = []; n = 60 if not K.lod else 28
    for i in range(n + 1):
        t = i / n; a = t * math.tau * 4.2; r = 0.2 + 0.05 * math.sin(t * 9) + 0.03 * t
        pts.append((math.cos(a) * r, 0.016 + 0.05 * t * (0.6 + 0.4 * math.sin(a * 0.5 + 1)) + 0.012 * math.sin(a * 3), math.sin(a) * r * 0.9))
    e = Vector(pts[-1]); pts += [e + Vector((0.1, -0.03, 0.12)), Vector((e.x + 0.35, 0.016, e.z + 0.2)), Vector((e.x + 0.6, 0.016, e.z + 0.1))]
    K.tube(pts, 0.015, rubber('#222222'), 5)
    K.box((e.x + 0.63, 0.025, e.z + 0.1), (0.07, 0.045, 0.045), plastic('#8a6a20'), b=0.008)


@prop('cable_floor', flat=1, tags='cable')
def _(K, R):
    for j in range(2):
        pts = [(-1.2 + i * 0.15, 0.014 + j * 0.004, 0.25 * math.sin(i * 0.45 + j) + 0.08 * math.sin(i * 1.1 + j * 2) + j * 0.05) for i in range(17)]
        K.tube(pts, 0.014 - j * 0.004, rubber(['#1c1c1c', '#5a3a1c'][j]), 5)


@prop('cable_spool', tags='spool industrial', shadow=1)
def _(K, R):
    w = wood('#8a7050')
    for y in (0, 0.56):
        K.lathe([(0.06, y), (0.45, y), (0.45, y + 0.05), (0.06, y + 0.05), (0.06, y)], w, 20)
    prof = [((0.3 if i % 2 == 0 else 0.315), 0.05 + i * 0.0255) for i in range(21)] if not K.lod else [(0.3, 0.05), (0.3, 0.56)]
    K.lathe(prof, rubber('#1e1e1e'), 18)
    K.lathe([(0.06, 0.6), (0.06, 0.3), (0, 0.3)], dark(), 10)
    bolts(K, [(math.cos(a) * 0.16, 0.61, math.sin(a) * 0.16) for a in (0.5, 2.1, 3.6, 5.2)], 0.015, 0.015, (0, 1, 0))


@prop('power_unit', tags='machine ship industrial', shadow=1)
def _(K, R):
    m = paint('#5a625e', .55, wear=.9)
    K.base(0, 0, 0, 0.9, 0.08, 0.6, steel('#333638'), b=0.01)
    K.base(-0.1, 0.08, 0, 0.62, 0.7, 0.52, m, b=0.02, seg=2, faces={'+z': L('greeble'), '-x': L('louvre', '#a0a0a0')})
    K.base(-0.1, 0.78, 0, 0.5, 0.06, 0.4, m, b=0.015)
    with K.at(T(0.33, 0.3, -0.2, rx=90)):
        K.lathe([(0, 0), (0.11, 0), (0.12, 0.02)] + ([(0.12 if i % 2 else 0.13, 0.04 + i * 0.03) for i in range(11)] if not K.lod else []) + [(0.12, 0.38), (0.08, 0.42), (0, 0.42)], paint('#3e4a56'), 14)
    K.tube([(0.33, 0.42, 0), (0.33, 0.65, 0), (0.2, 0.65, 0)], 0.025, rubber(), 6, bend=0.06)
    K.tube([(-0.2, 0.84, -0.1), (-0.2, 1.0, -0.1), (0.1, 1.0, -0.1), (0.1, 0.84, -0.1)], 0.015, steel(), 6, bend=0.04)
    K.box((-0.1, 0.04, 0.302), (0.8, 0.06, 0.004), m, b=0, faces={'+z': L('hazard')})


@prop('floor_vent', tags='vent floor', flat=1)
def _(K, R):
    K.base(0, 0, 0, 0.8, 0.025, 0.5, steel('#55585a'), b=0.008, skip=('-y',))
    K.base(0, 0.025, 0, 0.7, 0.002, 0.4, dark(), b=0, skip=('-y',))
    for i in range(12 if not K.lod else 6):
        n = 12 if not K.lod else 6; K.base(-0.33 + i * 0.66 / (n - 1), 0.02, 0, 0.018, 0.014, 0.4, steel('#6a6c6e'), b=0)


@prop('ibc_tank', tags='tank industrial', shadow=1)
def _(K, R):
    K.base(0, 0, 0, 1.2, 0.14, 1.0, steel('#444444'), b=0.01)
    K.base(0, 0.14, 0, 1.12, 0.98, 0.92, plastic('#b8b6aa', .45, wear=.2), b=0.06, seg=2)
    g = galv()
    for y in (0.2, 0.5, 0.8, 1.1):
        K.tube([(-0.58, y, -0.48), (0.58, y, -0.48), (0.58, y, 0.48), (-0.58, y, 0.48), (-0.58, y, -0.48)], 0.012, g, 4, caps=False)
    for i in range(7):
        x = -0.58 + i * 1.16 / 6
        for z in (-0.48, 0.48):
            K.cyl((x, 0.14, z), (x, 1.12, z), 0.011, g, 4, caps=False)
    for i in range(1, 5):
        for x in (-0.58, 0.58):
            K.cyl((x, 0.14, -0.48 + i * 0.192), (x, 1.12, -0.48 + i * 0.192), 0.011, g, 4, caps=False)
    K.post(0, 1.12, 0, 0.09, 0.04, plastic('#8a2a20'), n=10); K.quad((0.2, 0.65, 0.495), 0.3, 0.25, L('doc'))


@prop('worklight', tags='lamp industrial', shadow=1)
def _(K, R):
    y = paint('#b08a2a', .5)
    K.post(0, 0.5, 0, 0.015, 1.0, steel('#333333'), n=6)
    for i in range(3):
        a = i * 2.094; K.cyl((0, 0.6, 0), (math.cos(a) * 0.4, 0, math.sin(a) * 0.4), 0.012, y, 5)
    K.box((0, 1.58, 0), (0.3, 0.22, 0.12), y, b=0.015); K.box((0, 1.58, 0.061), (0.25, 0.17, 0.005), plastic('#d8d8d0', .15, wear=0), b=0)


@prop('ladder', tags='ladder industrial', wall=1, shadow=1)
def _(K, R):
    g = galv('#a0a2a4', .4)
    with K.at(T(0, 0, 0.3, rx=-12)):
        for k in (-1, 1):
            K.base(k * 0.21, 0, 0, 0.03, 2.4, 0.07, g, b=0.005)
        for i in range(8):
            K.cyl((-0.21, 0.28 + i * 0.28, 0), (0.21, 0.28 + i * 0.28, 0), 0.015, g, 6, caps=False)


@prop('tin_mug', on='top', tags='ship mess')
def _(K, R):
    s = chrome('#9a9c9c', .4)
    K.lathe([(0, 0), (0.04, 0), (0.042, 0.005), (0.042, 0.09), (0.039, 0.09), (0.038, 0.01), (0, 0.01)], s, 12)
    K.torus((0, 0, 0), 0.025, 0.005, s, 8, 4, m=T(0.041, 0.047, 0) @ T(rx=90) @ T(ry=90), arc=math.pi)


@prop('mess_tray', on='top', tags='ship mess')
def _(K, R):
    s = chrome('#8e9090', .45)
    K.base(0, 0, 0, 0.36, 0.012, 0.26, s, b=0.005)
    for k in (-1, 1):
        K.base(0, 0.01, k * 0.125, 0.36, 0.015, 0.012, s, b=0.004); K.base(k * 0.175, 0.01, 0, 0.012, 0.015, 0.26, s, b=0.004)
    K.base(0.04, 0.01, 0, 0.01, 0.012, 0.25, s, b=0)
    K.lathe([(0, 0), (0.04, 0), (0.07, 0.045), (0.066, 0.046), (0.06, 0.035), (0, 0.035)], s, 12, at=(-0.07, 0.012, 0))
    K.cyl((0.1, 0.016, -0.08), (0.11, 0.016, 0.08), 0.005, s, 4)


@prop('ration_packs', on='top', tags='ship mess')
def _(K, R):
    for i in range(4):
        with K.at(T((i % 2) * 0.13 - 0.06 + R.uniform(-.01, .01), (i // 2) * 0.05, R.uniform(-.01, .01), ry=R.uniform(-8, 8))):
            K.base(0, 0, 0, 0.12, 0.05, 0.18, M('plain', ['#7a7464', '#62665a', '#847e70', '#6e685c'][i], .45, wear=0), b=0.012, seg=1)
            K.base(0, 0.05, 0, 0.07, 0.002, 0.05, paper('#a8a498'), b=0)


@prop('scrap_parts', on='top', tags='ship parts tools')
def _(K, R):
    K.base(0, 0, 0, 0.2, 0.004, 0.14, dark(), b=0, faces={'+y': L('pcb')})
    K.lathe([(0.03, 0), (0.06, 0), (0.06, 0.03), (0.03, 0.03), (0.03, 0)], steel('#777777'), 12, at=(0.2, 0, 0.05))
    for i in range(8):
        a = i * math.tau / 8; K.box((0, 0, 0), (0.02, 0.03, 0.018), steel('#777777'), b=0, m=T(0.2, 0.015, 0.05, ry=-math.degrees(a)) @ T(0.066, 0, 0))
    with K.at(T(-0.02, 0.006, 0.16, ry=20)):  # spanner
        K.box((0, 0, 0), (0.2, 0.008, 0.022), chrome('#999999', .35), b=0.002)
        for k in (-1, 1):
            K.cyl((k * 0.11, -0.005, 0), (k * 0.11, 0.005, 0), 0.024, chrome('#999999', .35), 8)
    for i in range(5):
        K.post(R.uniform(-.2, .25), 0, R.uniform(-.16, -.1), 0.01, 0.012, steel('#888888'), n=6)
    K.cyl((-0.22, 0.03, 0.02), (-0.22, 0.03, 0.14), 0.03, M('brushed', '#a06a40', .4, 1), 10)


@prop('bedroll', tags='ship cloth')
def _(K, R):
    m = cloth('#5a5a4c')
    with K.at(T(-0.35, 0.13, 0, rz=-90)):
        K.lathe([(0, 0.02), (0.05, 0.0), (0.1, 0.01), (0.13, 0.04), (0.135, 0.35), (0.13, 0.66), (0.1, 0.69), (0.05, 0.7), (0, 0.68)], m, 12)
        for y in (0.15, 0.52):
            K.lathe([(0.138, y), (0.138, y + 0.035)], M('leather', '#2e2620'), 12)


# ------------------------------------------------------------------ rooftop plant
@prop('ac_unit', tags='roof ac', shadow=1)
def _(K, R):
    with K.at(T(0, 0.14, 0)):
        ac_unit(K, 0.95, 0.7, 0.38)
    for k in (-1, 1):
        K.base(k * 0.33, 0, 0, 0.1, 0.1, 0.6, M('concrete', '#7a776f'), b=0.01)


@prop('hvac', tags='roof plant', shadow=1)
def _(K, R):
    m = paint('#9a9c96', .55, wear=.6); W, H, D = 2.2, 1.1, 1.2
    K.base(0, 0, 0, W - 0.1, 0.15, D - 0.1, steel('#3a3c3e'), b=0.01)
    K.base(0, 0.15, 0, W, H, D, m, b=0.02, seg=2)
    for i in range(3):
        x = -0.72 + i * 0.72
        for k, f in ((1, '+z'), (-1, '-z')):
            K.box((x, 0.7, k * (D / 2 + 0.006)), (0.66, 0.96, 0.014), m, b=0.005, faces={f: L('louvre' if i != 1 else 'elecdoor', '#e8e8e8')})
    for x in (-0.55, 0.55):
        K.lathe([(0.46, 0), (0.46, 0.1), (0.43, 0.12), (0.42, 0.06)], m, 20, at=(x, 1.25, 0))
        K.lathe([(0.42, 0.07), (0, 0.07)], dark(), 20, at=(x, 1.25, 0), label=[((0, 1), L('acfan', '#909090'))])
    K.box((W / 2 + 0.3, 0.55, 0), (0.6, 0.5, 0.6), galv(), b=0.01); K.box((W / 2 + 0.75, 0.4, 0), (0.4, 0.8, 0.6), galv(), b=0.01)
    K.tube([(-W / 2, 0.5, 0.3), (-W / 2 - 0.25, 0.5, 0.3), (-W / 2 - 0.25, 0, 0.3)], 0.03, M('brushed', '#9a6a48', .4, 1), 8, bend=0.08)


@prop('roof_vent', tags='roof vent', shadow=1)
def _(K, R):
    g = galv('#8a8e90', .5)
    K.base(0, 0, 0, 0.6, 0.2, 0.6, M('worn', '#6a6c6a'), b=0.01)
    K.lathe([(0.2, 0.2), (0.2, 0.55), (0.16, 0.6)], g, 16)
    K.lathe([(0.16, 0.58), (0.36, 0.62), (0.38, 0.68), (0.3, 0.8), (0.12, 0.88), (0, 0.9)], g, 18)
    K.lathe([(0.16, 0.575), (0.36, 0.615)], dark(), 16)


@prop('turbine_vent', tags='roof vent')
def _(K, R):
    g = galv('#a0a4a6', .4)
    K.lathe([(0.3, 0), (0.16, 0.08), (0.15, 0.35), (0.17, 0.36)], g, 14)
    K.lathe([(0.15, 0.36), (0.2, 0.42), (0.23, 0.52), (0.21, 0.62), (0.14, 0.69)], dark(), 12)
    K.lathe([(0.17, 0.67), (0.16, 0.7), (0.08, 0.73), (0, 0.735)], g, 14)
    K.lathe([(0.15, 0.35), (0.19, 0.37), (0.19, 0.39), (0.15, 0.39)], g, 14)
    nv = 14 if not K.lod else 8
    for i in range(nv):
        def h(u, v, i=i):
            a = (i + (1 - u) * 1.1) / nv * math.tau + v * 0.7
            r = 0.17 + 0.09 * math.sin(v * math.pi) ** 0.8 - 0.02 * v + 0.025 * u
            return (math.cos(a) * r, 0.38 + v * 0.31, math.sin(a) * r)
        K.sheet(0.1, 0.3, g, 1, 4, h, two=False)


@prop('vent_stack', tags='roof vent pipe')
def _(K, R):
    m = M('rust', '#5a4a40', .8)
    for x, z, h, r in ((0, 0, 1.1, 0.07), (0.3, 0.1, 0.7, 0.05), (-0.22, 0.15, 0.5, 0.04)):
        K.lathe([(r * 2, 0), (r * 1.1, 0.1), (r, 0.12), (r, h), (r * 0.85, h), (r * 0.85, h - 0.1), (0, h - 0.1)], m, 12, at=(x, 0, z))
    K.lathe([(0.14, 1.17), (0.14, 1.18), (0, 1.27)], galv('#777777'), 12); K.lathe([(0, 1.25), (0.14, 1.17)], dark(), 12)
    for i in range(3):
        a = i * 2.1; K.cyl((math.cos(a) * 0.065, 1.08, math.sin(a) * 0.065), (math.cos(a) * 0.065, 1.21, math.sin(a) * 0.065), 0.006, m, 4, caps=False)


@prop('gooseneck', tags='roof vent', shadow=1)
def _(K, R):
    g = galv('#86898a', .5)
    K.base(0, 0, 0, 0.6, 0.15, 0.6, M('worn', '#66686a'), b=0.01)
    bm = bmesh.new(); path = dk.fillet([(0, 0.1, 0), (0, 1.0, 0), (0, 1.0, 0.55), (0, 0.7, 0.55)], 0.27, 5)
    dk.sweep_bm(bm, path, [(-0.2, -0.18), (0.2, -0.18), (0.2, 0.18), (-0.2, 0.18)], up=(1, 0, 0), closed=True, caps=False)
    K.custom(bm, g, smooth=40)
    K.box((0, 0.72, 0.55), (0.34, 0.01, 0.38), dark(), b=0)


@prop('chimney', tags='roof chimney', shadow=1)
def _(K, R):
    b = M('clay', '#6e4a3c', .9)
    K.base(0, 0, 0, 0.9, 1.3, 0.55, b, b=0.01, skip=('-y',))
    if not K.lod:
        for i in range(8):
            K.base(0, 0.12 + i * 0.15, 0, 0.906, 0.012, 0.556, M('concrete', '#8a8478'), b=0, skip=('-y', '+y'))
    K.base(0, 1.3, 0, 1.0, 0.08, 0.65, M('concrete', '#85817a'), b=0.015)
    for x in (-0.22, 0.22):
        K.lathe([(0.13, 1.38), (0.11, 1.7), (0.125, 1.72), (0.125, 1.76), (0.09, 1.76), (0.09, 1.6), (0, 1.6)], M('clay', '#8a5a40'), 12, at=(x, 0, 0))


@prop('antenna', tags='roof antenna', shadow=1)
def _(K, R):
    g = galv('#9a9c9e')
    K.base(0, 0, 0, 0.5, 0.12, 0.5, M('concrete', '#7a776f'), b=0.01); K.post(0, 0.1, 0, 0.025, 2.6, g, n=8, r2=0.018)
    for i in range(3):
        a = i * 2.094; K.cyl((0, 1.2, 0), (math.cos(a) * 0.7, 0, math.sin(a) * 0.7), 0.012, g, 4)
    with K.at(T(0, 2.5, 0, ry=30)):
        K.cyl((0, 0, -0.6), (0, 0, 0.7), 0.012, g, 5)
        for i in range(8):
            w = 0.45 - i * 0.03; z = -0.55 + i * 0.17; K.cyl((-w, 0, z), (w, 0, z), 0.006, g, 4, caps=False)
    K.box((0.06, 1.9, 0), (0.08, 0.6, 0.16), plastic('#b8b8b0'), b=0.02)


@prop('dish', tags='roof antenna', shadow=1)
def _(K, R):
    g = galv('#808284')
    for a in (0, 90):
        K.box((0, 0, 0), (1.0, 0.05, 0.06), g, b=0.005, m=T(0, 0.03, 0, ry=a + 45))
    K.post(0, 0, 0, 0.035, 0.9, g, n=8)
    with K.at(T(0, 0.95, 0.05, rx=55)):
        prof = [(r, r * r * 0.9) for r in (0, 0.1, 0.2, 0.3, 0.4, 0.45)]
        K.lathe([(r, y - 0.012) for r, y in prof] + [(r, y) for r, y in prof[::-1]], paint('#b4b4ac', .5), 20)
        K.tube([(0, 0.16, 0.42), (0, 0.42, 0.05)], 0.012, g, 5); K.box((0, 0.42, 0.02), (0.06, 0.1, 0.06), plastic('#555555'), b=0.01)


@prop('skylight', tags='roof skylight', shadow=1)
def _(K, R):
    K.base(0, 0, 0, 1.4, 0.3, 1.0, M('worn', '#6a6c6a'), b=0.015, skip=('-y',))
    bm = bmesh.new(); w, d, y0, y1 = 0.68, 0.48, 0.3, 0.6
    v = [bm.verts.new(p) for p in ((-w, y0, d), (w, y0, d), (w, y0, -d), (-w, y0, -d), (-0.25, y1, 0), (0.25, y1, 0))]
    for f in ((0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)):
        bm.faces.new([v[i] for i in f])
    P = [q.co.copy() for q in v]
    K.custom(bm, plastic('#3a4648', .12, wear=0), smooth=10)
    fr = steel('#3a3c3e')
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0), (0, 4), (1, 5), (2, 5), (3, 4), (4, 5)):
        K.cyl(P[a], P[b], 0.018, fr, 4)
    for k in (-1, 1):
        K.cyl((0, y0, k * d), (0, y1, 0), 0.014, fr, 4)


@prop('water_tower', tags='roof tower landmark', shadow=1)
def _(K, R):
    s = steel('#3a3634'); w = M('wood', '#6a5848', .9, swap=True, scale=2)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4; x, z = math.cos(a) * 1.5, math.sin(a) * 1.5
        K.base(x, 0, z, 0.16, 2.4, 0.16, s, b=0.01)
        b = a + math.pi / 2; x2, z2 = math.cos(b) * 1.5, math.sin(b) * 1.5
        K.cyl((x, 0.2, z), (x2, 2.2, z2), 0.025, s, 4); K.cyl((x2, 0.2, z2), (x, 2.2, z), 0.025, s, 4)
    K.lathe([(0, 2.4), (2.0, 2.4), (2.0, 2.55), (0, 2.55)], s, 20)
    K.lathe([(1.8, 2.55), (1.75, 5.6)], w, 24)
    for i in range(6):
        y = 2.8 + i * i * 0.06 + i * 0.25; K.lathe([(1.815 - (y - 2.55) * 0.016, y), (1.815 - (y - 2.55) * 0.016, y + 0.04)], s, 24)
    K.lathe([(1.75, 5.6), (1.95, 5.55), (1.95, 5.62), (0.1, 6.7), (0, 6.9)], M('worn', '#4a4644', .7, scale=2), 24)
    K.post(0, 0, 0, 0.12, 2.4, s, n=8)


@prop('roof_hatch', tags='roof hatch')
def _(K, R):
    K.base(0, 0, 0, 1.0, 0.3, 1.0, M('worn', '#5e6264'), b=0.01, skip=('-y',)); K.base(0, 0.3, 0, 1.08, 0.07, 1.08, paint('#7a3a2c', .55, wear=1), b=0.015)
    K.tube([(-0.12, 0.37, 0.4), (-0.12, 0.42, 0.4), (0.12, 0.42, 0.4), (0.12, 0.37, 0.4)], 0.012, steel(), 5, bend=0.02)


@prop('duct_run', tags='roof duct', shadow=1)
def _(K, R):
    g = galv('#8e9294', .5)
    K.box((0, 0.55, 0), (3.0, 0.5, 0.7), g, b=0.012)
    for i in range(4):
        K.box((-1.5 + i, 0.55, 0), (0.04, 0.55, 0.75), galv('#7a7e80'), b=0.006)
    for x in (-1, 1):
        K.base(x, 0, 0, 0.08, 0.3, 0.9, steel('#3a3a3a'), b=0.005)


# ------------------------------------------------------------------ rubble and ruin
CON = '#85817a'


def tone(c, R, k=0.12):
    g = R.uniform(1 - k, 1 + k * 0.5); return tuple(min(1, q * g) for q in hexc(c))


def brick(K, R, x, y, z, half=False, col='#7a4a3a'):
    L_ = 0.215 * (R.uniform(.4, .7) if half else 1)
    with K.at(T(x, y, z, ry=R.uniform(0, 360), rx=R.uniform(-12, 12), rz=R.uniform(-12, 12))):
        if half:
            K.rock((0, 0, 0), (L_, 0.065, 0.102), M('clay', tone(col, R, .2)), R.randrange(999), 3, rough=0.12)
        else:
            K.box((0, 0, 0), (L_, 0.065, 0.102), M('clay', tone(col, R, .2)), b=0.006)


@prop('brick', tags='rubble brick', flat=1)
def _(K, R): brick(K, R, 0, 0.03, 0)


@prop('bricks', tags='rubble brick')
def _(K, R):
    for i in range(9):
        a = i * 2.4; d = 0.08 + 0.035 * i
        brick(K, R, math.cos(a) * d, 0.035 + (0.06 if i > 6 else 0), math.sin(a) * d, i % 3 == 0)


@prop('brick_pile', tags='rubble brick pile', shadow=1)
def _(K, R):
    K.ball((0, 0, 0), 0.5, M('dirt', '#6a5448'), 2, 0.2, 2, 3, s=(1.2, 0.5, 1), floor=0)
    for i in range(26 if not K.lod else 12):
        a = R.uniform(0, 6.3); d = R.uniform(0, 0.75); y = max(0.03, 0.25 * (1 - (d / 0.62) ** 2))
        brick(K, R, math.cos(a) * d * 1.2, y, math.sin(a) * d, i % 2 == 0)


def rubble(K, R, n, spread, size, col=CON, heap=0.0, seed=0):
    if heap:
        K.ball((0, 0, 0), spread * 0.8, M('concrete', '#6e6a62', scale=1.5), 2, 0.25, 2.5, seed, s=(1.1, heap / (spread * 0.8), 0.9), floor=0, smooth=60)
    for i in range(n if not K.lod else max(3, n // 2)):
        a = R.uniform(0, 6.3); d = spread * math.sqrt(R.random()); s = size * R.uniform(0.35, 1.3) * (1.2 - 0.6 * d / spread)
        y = s * 0.3 + (heap * max(0, 1 - (d / (spread * 0.85)) ** 2) if heap else 0)
        K.rock((0, 0, 0), (s * R.uniform(.8, 1.5), s * R.uniform(.5, .9), s * R.uniform(.7, 1.2)), M('concrete', tone(col, R)), R.randrange(9999), 6,
               m=T(math.cos(a) * d * 1.1, y, math.sin(a) * d * 0.9, ry=R.uniform(0, 360), rx=R.uniform(-30, 30)))


@prop('rubble_s', tags='rubble', flat=1)
def _(K, R): rubble(K, R, 9, 0.35, 0.09)


@prop('rubble_m', tags='rubble')
def _(K, R): rubble(K, R, 14, 0.6, 0.2, heap=0.12, seed=2)


@prop('rubble_l', tags='rubble pile', shadow=1)
def _(K, R):
    rubble(K, R, 22, 1.2, 0.42, heap=0.5, seed=4)
    for i in range(4):
        a = i * 1.7; b = Vector((math.cos(a) * 0.4, 0.3, math.sin(a) * 0.3))
        K.tube([b, b + Vector((math.cos(a) * 0.3, 0.45, math.sin(a) * 0.2)), b + Vector((math.cos(a) * 0.6, 0.6, math.sin(a) * 0.5))], 0.009, M('rust', '#5a3a28'), 4, bend=0.15)


@prop('slab', tags='rubble slab', shadow=1)
def _(K, R):
    K.rock((0, 0, 0), (1.3, 0.16, 0.9), M('concrete', CON, scale=1.5), 7, 6, rough=0.15, m=T(0, 0.3, 0, rz=22, rx=8))
    rubble(K, R, 7, 0.6, 0.22)
    for i in range(5):
        K.cyl((0.5, 0.5, -0.3 + i * 0.15), (0.85 + R.uniform(0, .2), 0.6 + R.uniform(-.1, .2), -0.3 + i * 0.15 + R.uniform(-.05, .05)), 0.008, M('rust', '#5a3a28'), 4)


@prop('cinder_block', tags='rubble block')
def _(K, R): cinder(K, M('concrete', '#8a8880'))


def cinder(K, m):
    for k in (-1, 1):
        K.base(0, 0, k * 0.08, 0.39, 0.19, 0.03, m, b=0.005)
    for x in (-0.18, 0, 0.18):
        K.base(x, 0, 0, 0.03, 0.19, 0.14, m, b=0)


@prop('cinder_blocks', tags='rubble block stack')
def _(K, R):
    for i, (x, y, z, a) in enumerate([(0, 0, 0, 0), (0.02, 0, 0.21, 3), (-0.01, 0, 0.42, -2), (0.05, 0.19, 0.12, 84), (0.1, 0.19, 0.36, 95), (0.5, 0, 0.2, 30)]):
        with K.at(T(x, y, z - 0.2, ry=a)):
            cinder(K, M('concrete', tone('#8a8880', R)))


@prop('plaster_debris', tags='rubble debris indoor', flat=1)
def _(K, R):
    for i in range(16 if not K.lod else 8):
        a = R.uniform(0, 6.3); d = 0.45 * math.sqrt(R.random()); s = R.uniform(0.03, 0.13)
        K.rock((0, 0, 0), (s * 1.3, 0.018 + s * 0.1, s), M('plaster', tone('#a8a294', R)), i + 40, 4, m=T(math.cos(a) * d, 0.012 + (0.02 if d < .15 else 0), math.sin(a) * d, ry=R.uniform(0, 360), rx=R.uniform(-10, 10)))


@prop('planks', tags='debris wood ruin')
def _(K, R):
    for i in range(6):
        L_ = R.uniform(0.8, 1.6)
        K.box((0, 0, 0), (L_, 0.025, R.uniform(0.09, 0.16)), wood(tone('#6e5e4c', R, .2)), b=0.004, m=T(R.uniform(-.2, .2), 0.015 + i * 0.026, R.uniform(-.25, .25), ry=R.uniform(-35, 35), rz=R.uniform(-3, 3)))


@prop('planks_lean', tags='debris wood ruin', wall=1)
def _(K, R):
    for i in range(4):
        L_ = R.uniform(1.3, 2.0)
        K.box((0, L_ / 2, 0), (R.uniform(0.1, 0.18), L_, 0.025), wood(tone('#6e5e4c', R, .2), swap=True), b=0.004, m=T(-0.3 + i * 0.2, 0, 0.25 + i * 0.02, rx=-13, rz=R.uniform(-6, 6)))


@prop('beam_fallen', tags='debris ruin beam', shadow=1)
def _(K, R):
    bm = bmesh.new(); dk.sweep_bm(bm, [(-1.4, 0, 0), (1.4, 0, 0)], dk.PROFILES['beam'], closed=True, scale=1.6)
    K.custom(bm, M('rust', '#5a4034', .8), m=T(0, 0.12, 0, rx=8, rz=4))
    rubble(K, R, 6, 0.5, 0.2)


@prop('rebar', tags='debris ruin')
def _(K, R):
    for i in range(7):
        z = R.uniform(-.15, .15); y = 0.012 + (i % 3) * 0.02; a = R.uniform(-.15, .15)
        K.tube([(-1 + R.uniform(0, .3), y, z - a), (0.3, y, z), (1 - R.uniform(0, .3), y + R.uniform(0, .15), z + a + R.uniform(-.2, .2))], 0.009, M('rust', '#5a3a28'), 4, bend=0.3)


@prop('scrap_metal', tags='debris scrap ruin')
def _(K, R):
    K.sheet(1.0, 0.7, M('rust', '#6a4a38', .8, scale=1), 12, 3, lambda u, v: 0.02 + 0.018 * math.sin(u * math.tau * 6) + 0.12 * v * v, m=T(0, 0, 0, ry=10))
    K.sheet(0.7, 0.5, M('worn', '#5a6460', .6), 4, 4, lambda u, v: 0.1 * (u - .3) ** 2 + 0.03 * nz(u * 3, v * 3, 2), m=T(0.3, 0.1, 0.2, ry=-30, rz=8), thick=0.004)
    K.tube([(-0.6, 0.04, 0.4), (0.2, 0.05, 0.5), (0.5, 0.2, 0.45)], 0.035, M('rust', '#4a3a30'), 8, bend=0.1)


@prop('ceiling_tile', tags='debris indoor office', flat=1)
def _(K, R):
    m = M('plaster', '#b0ac9e', .95)
    K.prism([(-0.3, -0.3), (0.3, -0.3), (0.3, 0.05), (0.12, 0.1), (0.05, 0.3), (-0.3, 0.3)], 0, 0.016, m)
    K.prism([(0.14, 0.14), (0.3, 0.1), (0.3, 0.3), (0.1, 0.3)], 0, 0.016, m, m=T(0.12, 0.03, 0.08, ry=25, rx=8))


@prop('glass_shards', tags='debris indoor', flat=1)
def _(K, R):
    m = plastic('#7e8e8c', .08, wear=0)
    for i in range(14):
        a = R.uniform(0, 6.3); d = 0.4 * R.random(); s = R.uniform(0.02, 0.07)
        K.prism([(0, 0), (s * 1.6, s * 0.2), (s * 0.4, s)], 0, 0.004, m, m=T(math.cos(a) * d, 0.002, math.sin(a) * d, ry=R.uniform(0, 360)))


@prop('ash_rocks', tags='rubble rock wasteland')
def _(K, R): rubble(K, R, 10, 0.7, 0.3, '#4a4644', heap=0.1, seed=9)


# ------------------------------------------------------------------ shattered stone cladding
# Broken granite: one dark polished face per piece and paler, rough fractures. Kept cheap, since
# these are scattered in numbers.
GRANITE, FRACTURE, SCORCH = '#4a544e', '#8e938b', '#3a3b39'


def stone(R, burnt=0.0):
    if R.random() < burnt:
        return M('concrete', tone(SCORCH, R, .2), .95, wear=0, scale=.4), M('concrete', tone('#444845', R, .2), .6, wear=0, scale=.4)
    return M('concrete', tone(FRACTURE, R, .18), .9, wear=0, scale=.35), M('concrete', tone(GRANITE, R, .15), .28, wear=0, scale=.5)


def _piece(K, pts, mats, at, ry=0, rx=0, rz=0, face=None, floor=0.0, open_below=True):
    """Convex hull of pts, turned and set down on `floor`. face(normal) -> True for the polished side."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    r = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=list({g for g in r['geom_interior'] + r['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.03, verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    for f in bm.faces:
        if face and face(f.normal):
            f.material_index = 1
    bmesh.ops.transform(bm, matrix=T(0, 0, 0, ry=ry, rx=rx, rz=rz), verts=bm.verts[:])
    lo = min(v.co.y for v in bm.verts)
    bmesh.ops.translate(bm, vec=(at[0], floor - lo, at[1]), verts=bm.verts[:])
    bm.normal_update()
    if open_below:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.8], context='FACES_ONLY')
    return K.add(bm, mats[0], smooth=15, weighted=False, mats={1: (mats[1], None)})


def chip(K, R, x, z, s, floor=0.0, burnt=0.0, n=4):
    """An angular splinter."""
    a0 = R.uniform(0, 6.3); h = s * R.uniform(.3, .5); el = R.uniform(1, 1.7)
    pts = [(math.cos(a0 + i * math.tau / n + R.uniform(-.3, .3)) * s * .5 * el * R.uniform(.7, 1.1), 0, math.sin(a0 + i * math.tau / n) * s * .5 * R.uniform(.7, 1.1)) for i in range(n)]
    pts += [(R.uniform(-.25, -.05) * s, h, R.uniform(-.15, .15) * s), (R.uniform(.1, .3) * s * el, h * .8, R.uniform(-.2, .2) * s), (R.uniform(-.1, .1) * s, h * .75, R.uniform(.15, .3) * s)]
    _piece(K, pts, stone(R, burnt), (x, z), ry=R.uniform(0, 360), floor=floor, face=lambda q: q.z > 0.5)


def shard(K, R, x, z, s, t=0.03, floor=0.0, tilt=0.0, burnt=0.0, n=5, flip=False):
    """A broken piece of cladding slab, polished side up."""
    a0 = R.uniform(0, 6.3); el = R.uniform(1.1, 1.6); pts = []
    for i in range(n):
        a = a0 + (i + R.uniform(-.25, .25)) * math.tau / n; r = s * .5 * R.uniform(.75, 1.1)
        u, v = math.cos(a) * r * el, math.sin(a) * r
        k = R.uniform(.7, .95)
        pts += [(u, t, v), (u * k, 0, v * k)]
    _piece(K, pts, stone(R, burnt), (x, z), ry=R.uniform(0, 360), rx=(180 if flip else 0) + tilt, rz=tilt * .4, floor=floor, face=lambda q: q.y > 0.95, open_below=abs(tilt) < 6)


def chunk(K, R, x, z, s, floor=0.0, burnt=0.0, tilt=10):
    """A block knocked off a corner: two sawn faces, the rest fractured."""
    sx, sy, sz = s * R.uniform(1, 1.4), s * R.uniform(.45, .65), s * R.uniform(.7, 1)
    u = R.uniform
    pts = [(-.5 * sx, .5 * sy, -.5 * sz), (u(.2, .5) * sx, .5 * sy, -.5 * sz), (-.5 * sx, .5 * sy, u(.2, .5) * sz), (u(0, .3) * sx, .5 * sy, u(0, .3) * sz),
           (-.5 * sx, -.5 * sy, -.5 * sz), (u(.2, .45) * sx, -.5 * sy, -.5 * sz), (u(-.5, -.2) * sx, -.5 * sy, u(.2, .5) * sz), (u(.1, .4) * sx, -.5 * sy, u(.1, .4) * sz)]
    for _ in range(3):
        pts.append((u(.2, .55) * sx, u(-.3, .3) * sy, u(.1, .55) * sz))
    _piece(K, pts, stone(R, burnt), (x, z), ry=R.uniform(0, 360), rx=R.uniform(-tilt, tilt), rz=R.uniform(-tilt, tilt), floor=floor, face=lambda q: q.y > 0.97 or q.z < -0.97)


def scatter_pts(R, n, spread, k=1.0):
    for i in range(n):
        a = i * 2.4 + R.uniform(-.4, .4); d = spread * (0.15 + 0.85 * math.sqrt((i + R.random()) / n)) * k
        yield math.cos(a) * d * 1.15, math.sin(a) * d * 0.9, d / spread


@prop('granite_chips', tags='granite debris', flat=1)
def _(K, R):
    for x, z, d in scatter_pts(R, 11, 0.48):
        chip(K, R, x, z, R.uniform(0.06, 0.13) * (1.15 - 0.5 * d), burnt=0.15)


@prop('granite_shards', tags='granite debris', flat=1)
def _(K, R):
    for i, (x, z, d) in enumerate(scatter_pts(R, 12, 0.55)):
        if i < 6:
            shard(K, R, x, z, R.uniform(0.14, 0.24), t=0.03, floor=0.014 if i == 0 else 0, tilt=4 if i == 0 else 0, flip=i % 3 == 2, burnt=0.1)
        else:
            chip(K, R, x, z, R.uniform(0.05, 0.1), burnt=0.15)


@prop('granite_grit', tags='granite debris', flat=1)
def _(K, R):
    for x, z, d in scatter_pts(R, 12, 0.6):
        chip(K, R, x, z, R.uniform(0.035, 0.07), n=3, burnt=0.25)


@prop('granite_chunks', tags='granite debris')
def _(K, R):
    chunk(K, R, 0, 0, 0.2)
    chunk(K, R, 0.24, 0.1, 0.14, burnt=0.3)
    shard(K, R, -0.2, 0.14, 0.26, t=0.035, tilt=14)
    shard(K, R, 0.05, -0.26, 0.2, t=0.03, flip=True)
    for x, z, d in scatter_pts(R, 12, 0.55):
        if d > 0.5:
            chip(K, R, x, z, R.uniform(0.06, 0.11), burnt=0.2)


@prop('granite_heap', tags='granite debris pile')
def _(K, R):
    K.ball((0, 0, 0), 0.42, M('concrete', '#666b65', .95, wear=0, scale=.5), 1, 0.3, 2.5, 5, s=(1.25, 0.28, 1), floor=0, smooth=50)
    for i, (x, z, d) in enumerate(scatter_pts(R, 18, 0.7)):
        y = max(0, 0.1 * (1 - (d / 0.75) ** 2)) - 0.01
        if i < 5:
            chunk(K, R, x, z, R.uniform(0.16, 0.26) * (1.1 - 0.4 * d), floor=max(0, y), burnt=0.2, tilt=18)
        elif i < 9:
            shard(K, R, x, z, R.uniform(0.2, 0.32), t=0.035, floor=max(0, y), tilt=R.uniform(8, 22) if y > 0 else 0, flip=i % 2 == 0, burnt=0.2)
        else:
            chip(K, R, x, z, R.uniform(0.07, 0.12), burnt=0.25)


@prop('granite_slab', tags='granite debris slab')
def _(K, R):
    """A fallen facing panel, broken in two and propped on its own rubble."""
    chunk(K, R, 0.05, 0.05, 0.24, burnt=0.2)
    shard(K, R, 0.0, 0.0, 0.62, t=0.045, floor=0.03, tilt=16, n=6)
    shard(K, R, 0.5, 0.28, 0.36, t=0.045, flip=True)
    shard(K, R, -0.42, -0.3, 0.28, t=0.04, burnt=0.5)
    for x, z, d in scatter_pts(R, 12, 0.75):
        if d > 0.6:
            chip(K, R, x, z, R.uniform(0.06, 0.12), burnt=0.2)
