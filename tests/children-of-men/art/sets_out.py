"""Exterior sets."""
import math
import numpy as np
from scene import *
from arch import *

SETS = {}
N, S_, E, W_ = PI, 0, PI / 2, -PI / 2


def reg(f): SETS[f.__name__] = f; return f


def A(s, name, x, z, tx=None, tz=None, ry=0, y=None):
    s.mark(name, x, z, math.atan2(tx - x, tz - z) if tx is not None else ry, y)


def land(name, size, b, layers=('grass', 'path', 'leaves', 'mud'), seed=1, n=129, season='summer', **meta):
    s = Land(name, size, n, layers, seed); s.meta.update(bounds=list(b), season=season, **meta); s.clear = []; return s


def keep(s, x, z, r): s.clear.append((x, z, r))


def free(s, x, z, pad=0):
    if any((x - a) ** 2 + (z - b) ** 2 < (r + pad) ** 2 for a, b, r in s.clear): return False
    for w in s.water:
        if w['r'][0] < x < w['r'][2] and w['r'][1] < z < w['r'][3] and s.h(x, z) < w['y'] + .3: return False
    for c in s.cols:
        if c[0] == 0:
            ca, sa = math.cos(c[5]), math.sin(c[5]); dx, dz = x - c[1], z - c[2]
            if abs(dx * ca - dz * sa) < c[3] + pad + 1 and abs(dx * sa + dz * ca) < c[4] + pad + 1: return False
    return True


def woods(s, kinds, n, area=None, ok=None, mind=5, sc=(.8, 1.25), pad=2):
    h = s.size / 2 - 3; area = area or (s.cx - h, s.cz - h, s.cx + h, s.cz + h)
    for k in kinds: s.scatter(k, max(1, n // len(kinds)), area, lambda x, z: free(s, x, z, pad) and (ok is None or ok(x, z)), sc, mind)


def undergrowth(s, n, area=None, kinds=('fern', 'bush', 'bramble'), ok=None):
    woods(s, kinds, n, area, ok, 1.5, (.7, 1.4), 0)


def horizon(s, n=120, r0=None, kind='far'):
    r0 = r0 or s.size / 2
    for i in range(n):
        a = s.rng.uniform(0, 2 * PI); r = r0 * s.rng.uniform(.95, 1.8); x, z = s.cx + math.cos(a) * r, s.cz + math.sin(a) * r
        sd = s.meta.get('seaDir')
        if sd and (math.cos(a) * sd[0] + math.sin(a) * sd[1]) > .1: continue
        s.tree(kind, x, z, s.rng.uniform(1, 1.8), s.h(x, z) - 1, False)


def river(s, pts, w, y, depth=1.6, bank=5, layer=3, local=0, **k):
    P = spline(pts, 8); d = pdist(s.X, s.Z, P)
    t = sstep(w * .25, w * .5 + bank, d)
    H = (y - depth) * (1 - t) + np.maximum(s.Hm, y + .5) * t
    if local: f = sstep(local, local * 2, d); H = H * (1 - f) + s.Hm * f
    s.Hm = H
    s.paint(layer, 1 - sstep(w * .5, w * .5 + bank * .7, d))
    lo, hi = P.min(0) - w - bank, P.max(0) + w + bank
    s.water.append(dict(r=[float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1])], y=y, **k))
    return P


def pond(s, x, z, rx, rz, y, depth=1.5, layer=3, **k):
    d = np.hypot((s.X - x) / rx, (s.Z - z) / rz) + (fbm(s.X, s.Z, .1, 2, 3) - .5) * .3
    t = sstep(.5, 1.5, d); s.Hm = (y - depth) * (1 - t) + np.maximum(s.Hm, y + .4) * t
    s.paint(layer, 1 - sstep(.9, 1.25, d))
    s.water.append(dict(r=[x - rx * 1.5, z - rz * 1.5, x + rx * 1.5, z + rz * 1.5], y=y, **k))


def slab(s, x0, z0, x1, z1, mat, y=.03, tint=None):
    s.m(mat, tint); s.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0))
    s.meta.setdefault('nograss', []).append([x0, z0, x1, z1])


def streetlamp(s, x, z, ry=0, light=True):
    y = s.h(x, z); s.prop('lamp', x, y, z, ry, solid=False); s.post(x, z, .2)
    s.effect('glow', x, y + 3.5, z, s=3, i=.8, night=1)
    if light: s.light(x, y + 3.3, z, '#ffb070', 1.6, 14)


def sign(s, text, x, y, z, ry=0, w=2, h=.5, bg='#1e2a24', fg='#e8d8a8'):
    p = s.w((x, y, z)); s.meta.setdefault('signs', []).append([text, round(float(p[0]), 2), round(float(p[1]), 2), round(float(p[2]), 2), round(s.yaw() + ry, 3), w, h, bg, fg])


def hedge(s, a, b, sc=1):
    L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / (1.8 * sc)))
    for i in range(n + 1): s.tree('hedge', a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, sc * s.rng.uniform(.9, 1.1), ry=math.atan2(b[0] - a[0], b[1] - a[1]))
    with s.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry=math.atan2(b[0] - a[0], b[1] - a[1])): s.solid(-.8 * sc, -L / 2, .8 * sc, L / 2, 1.8)


def manor(s, W=30, D=13, floors=3):
    """Georgian country house facing +Z."""
    fh = 4.2; H = floors * fh + 1; mat = ('ashlar', None)
    house(s, W, D, floors, fh, mat, ('slate', None), .45, 7, 'sash', '#1a1c20', chim=2, wins='nsew', lit=False)
    s.m('stone', '#c8bca4')
    for k, L in faces(s, W, D):
        s.m('stone', '#c8bca4'); s.box(-.2, H - .3, 0, L + .2, H + .1, .4, skip='b'); s.box(0, H + .1, -.3, L, H + 1, 0); s.box(0, fh + .3, 0, L, fh + .5, .1, skip='b')
    with s.at(0, 0, D / 2):
        portico(s, 9, 2.6, 8, 4, ('stone', '#cfc4ac'))
        s.cols = s.cols[:-4]; s.floors = s.floors[:-2]; s.solid(-5, 0, 5, 4.2)
    for sx in (-1, 1):
        with s.at(sx * (W / 2 + 6), 0, -1): house(s, 12, 10, 2, 3.8, mat, ('slate', None), .5, 3, 'sash', doorat=9, lit=False)


# ------------------------------------------------------------------ Woolcombe
@reg
def woolcombe():
    s = land('woolcombe', 260, (-70, -45, 70, 85), ('grass', 'gravel', 'meadow', 'mud'), 11, season='summer', hills=35, grassH=.6)
    s.shape(lambda x, z: -np.clip(z + 20, 0, 80) * .06 + (fbm(x, z, .02, 3, 1) - .5) * 5 * sstep(20, 60, np.abs(x)) + np.clip(z - 75, 0, 99) * .25)
    s.flatten(0, -32, 0, 0, 10, (34, 14))
    s.paint(2, sstep(35, 60, np.abs(s.X)) * .8 + sstep(70, 80, s.Z))
    with s.at(0, 0, -38): manor(s)
    slab(s, -22, -31.5, 22, -24, 'paving', .05)
    stonewall(s, [(-22, -24), (-3, -24)], .7, .4, ('ashlar', None), rough=0); stonewall(s, [(3, -24), (22, -24)], .7, .4, ('ashlar', None), rough=0)
    for x in (-18, -10, 10, 18): s.put('rosepot', x, -25, sc=1.4)
    s.put('parkbench', -14, -26.5); s.put('clothed', 13, -27); s.put('wchair', 12, -27, E); s.put('wchair', 14, -27, W_); s.put('tea', 13, -27, dy=.78)
    river(s, [(-140, 62), (-60, 55), (0, 58), (60, 64), (140, 55)], 9, -5.2, 1.4, 5, flow=[1, 0], c='#24301e')
    s.track([(0, -24), (3, 0), (-2, 25), (0, 49)], 1.2, 1, name='walk'); s.track([(0, 67), (5, 80), (20, 100)], 1.2, 1)
    with s.at(0, 0, 58): bridge(s, 20, 3.4, 1.8, ('rubble', None), 10, -4.45)
    s.flatten(0, 47.5, 3, -4.45, 5); s.flatten(0, 68.5, 3, -4.45, 5)
    # shooting range to the east
    for i, (x, z) in enumerate(((-40, 2), (-44, 8), (-41, 14), (-46, -3), (-43, 20))):
        s.tree('oak', x, z, 1.0); keep(s, x + 10, z, 6)
        s.anchor(f't{i}', x + .75, z, E, s.h(x, z) + 1.4)
    keep(s, -32, 8, 10); keep(s, 0, 15, 14); keep(s, 0, 58, 12); keep(s, 0, -28, 26); keep(s, 22, 25, 8)
    s.put('raincoat', 22, 25, .4, 1.2, tint='#a04040'); s.put('basket', 22.3, 25, dy=.03); s.put('thermos', 21.7, 25.4, dy=.03)
    for x, z in ((-14, -8), (20, 5), (-25, 35), (30, 42), (14, 40)): s.tree('oak', x, z, 1.3)
    woods(s, ['oak', 'beech', 'sycamore', 'ash'], 90, ok=lambda x, z: abs(x) > 48 or z > 78 or z < -55)
    woods(s, ['willow'], 8, (-80, 40, 80, 80), lambda x, z: abs(x) > 15 and s.h(x, z) < -3.8)
    undergrowth(s, 60, (-90, 45, 90, 75), ('reeds',), lambda x, z: s.h(x, z) < -4.4 and abs(x) > 4)
    undergrowth(s, 40, (-70, -20, 70, 80), ('flowers', 'bush'))
    for x in range(-60, -48, 3): s.tree('yew', x, 8 + (x % 5) * 4, 1)
    horizon(s)
    A(s, 'start', 0, -26, ry=0); A(s, 'terrace', -6, -27, 0, -27); A(s, 'terrace2', -4.5, -27, -6, -27); A(s, 'door', 0, -26.5, ry=PI)
    A(s, 'tea', 12, -27, ry=E); A(s, 'tea2', 14, -27, ry=W_); A(s, 'lawn', 2, 5, ry=0); A(s, 'lawn2', 3.5, 6, 2, 5)
    A(s, 'shoot', -26, 8, ry=W_); A(s, 'shoot2', -25, 10, ry=W_); A(s, 'shoot3', -24.5, 6.5, -30, 8)
    A(s, 'picnic', 21, 24, 22, 25); A(s, 'picnic2', 23, 26, 22, 25)
    A(s, 'bank', 0, 46, ry=0); A(s, 'bridge', -.6, 57.5, .6, 58.5, y=-2.66); A(s, 'bridge2', .6, 58.5, -.6, 57.5, y=-2.66); A(s, 'bridge3', 0, 60, ry=PI, y=-2.75)
    A(s, 'far', 4, 78, 0, 58); A(s, 'drive', 40, -20, 0, -30)
    return s


# ------------------------------------------------------------------ Oxford streets
def classical(s, W, D, H, mat=('ashlar', None), n=6, pw=14, bay=4.5):
    """Museum or palace block, front at z=0 facing +Z."""
    with s.at(0, 0, -D / 2):
        house(s, W, D, 2, H / 2, mat, ('slate', None), .3, int(W / bay), 'sash', doorat=int(W / bay) // 2, chim=0, wins='s', lit=False)
        s.m(*mat); s.box(-W / 2 - .3, H, -D / 2 - .3, W / 2 + .3, H + 1.2, D / 2 + .5); s.box(-W / 2 - .1, H + 1.2, D / 2 - .4, W / 2 + .1, H + 2.2, D / 2 + .1)
    portico(s, pw, 4, H - 1, n, ('stone', '#cfc6b2'))


def town(name, size, b, seed, **k):
    s = land(name, size, b, ('asphalt', 'paving', 'cobble', 'grass'), seed, 65, 'winter', grass=0, hills=8, **k); s.shape(lambda x, z: 0 * x); return s


def pavement(s, x0, z0, x1, z1, mat='paving'):
    s.m(mat); s.box(x0, -.1, z0, x1, .12, z1, skip='d'); s.floor(x0, z0, x1, z1, .12)


@reg
def street():
    """St John Street running south into Beaumont Street and the Ashmolean."""
    s = town('street', 260, (-62, -100, 62, 62), 21)
    # St John St along Z (x in -6..6), Beaumont St along X (z in 30..46)
    for sx in (-1, 1):
        pavement(s, sx * 4, -110, sx * 8, 27); 
        with s.at(sx * 8, .12, -39.5 - sx * 66.5, ry=-sx * PI / 2): terrace(s, 19, 7, 10, 3, vary=[('ashlar', None), ('ashlar', .9), ('brick', .8), ('ashlar', None)])
        pavement(s, sx * 8, 27, sx * 70, 31)
        with s.at(sx * 18 if sx > 0 else -66, .12, 27): terrace(s, 6, 8, 10, 3, balcony=False)
        for z in range(-95, 25, 20): streetlamp(s, sx * 4.5, z + sx * 8, sx * PI / 2)
        for z in (-80, -52, -20, 8):
            if s.rng.random() < .7: s.put(s.rng.choice(['car2_s', 'car3_s', 'renault_s']), sx * 3, z + sx * 5, 0 if sx > 0 else PI)
    pavement(s, -70, 44, 70, 50)
    with s.at(0, .12, 56):
        with s.at(ry=PI): classical(s, 70, 20, 12, n=4, pw=12)
    for x in (-36, 64):
        with s.at(x, .12, 50, ry=PI): college(s, 28, 12, 10, kind='gothic')
    for x in (-50, -25, 25, 50): streetlamp(s, x, 44.5)
    with s.at(-14, 0, -112): terrace(s, 4, 7, 10, 3, balcony=False, rail=False)
    for sx in (-1, 1):  # close the vista at each end of Beaumont Street
        with s.at(sx * 78, 0, 38 - sx * 25, ry=-sx * PI / 2): college(s, 50, 12, 12, bays=7, gate=True, back=False)
        with s.at(sx * 66 if sx > 0 else -80, 0, 27): terrace(s, 2, 7, 10, 3, balcony=False, rail=False)
    with s.at(110, 0, 60): tower(s, 8, 30, spire=20)
    with s.at(-105, 0, 10): tower(s, 9, 30, dome=True, stages=2)
    with s.at(30, 0, -150): tower(s, 7, 28, spire=16)
    s.put('postbox', 4.6, -60); s.put('phonebox', -6.2, -30, E); s.put('van_s', 30, 42, W_); s.put('bicycle', -6.6, -75, .2, solid=False)
    s.put('noticeboard', 6.6, -8, W_)
    for i in range(6): s.put('bollard', -10 + i * 4, 44.6)
    sign(s, 'ST JOHN STREET', 7.95, 3.2, 24, W_, 1.6, .35, '#e8e8e0', '#111111'); sign(s, 'BEAUMONT STREET', 12, 3.4, 27.05, 0, 1.8, .35, '#e8e8e0', '#111111')
    sign(s, 'ASHMOLEAN MUSEUM', 0, 13.0, 51.95, PI, 8, .9, '#b8ae98', '#3a3428')
    s.paths['walk'] = [[5.5, -90], [5.5, 20], [6, 29], [0, 40], [0, 48]]
    s.paths['p1'] = [[0, -90], [0, 20], [0, 36]]; s.paths['p2'] = [[-55, 37], [55, 37]]; s.paths['p3'] = [[-2, -40], [2, -60], [0, -10]]
    for i in range(5):
        A(s, f'd{i}', -6.3, -106 + (4 + i * 3) * 7 - 1.17, ry=W_, y=.12); A(s, f'd{i + 5}', 6.3, 27 - (3 + i * 3) * 7 + 1.17, ry=E, y=.12)
    A(s, 'start', 5.5, -88, ry=0, y=.12); A(s, 'home', -6.3, -72.17, ry=W_, y=.12); A(s, 'home2', -5.2, -70.8, -6.3, -72.17, y=.12)
    A(s, 'corner', 6, 29, ry=0, y=.12); A(s, 'pram', 4, 47, ry=W_, y=.12); A(s, 'pram2', 2.5, 47, ry=E, y=.12); A(s, 'pram3', 5.5, 46, 4, 47, y=.12)
    A(s, 'museum', 0, 49, ry=0, y=.12); A(s, 'steps', 0, 54, ry=PI, y=.84); A(s, 'mid', -5.5, -40, ry=0, y=.12); A(s, 'mid2', -5.5, -38, ry=PI, y=.12)
    A(s, 'end', 55, 46, ry=E, y=.12); A(s, 'west', -55, 46, ry=E, y=.12); A(s, 'car', 2.8, -66, ry=0); A(s, 'road', 0, -30, ry=0)
    A(s, 'board', 4.8, -8, ry=E, y=.12); A(s, 'phone', -4.5, -30, ry=W_, y=.12)
    return s


@reg
def high():
    """The High Street and St Giles: college fronts, a market entrance, the Examination Schools."""
    s = town('high', 260, (-80, -16, 80, 16), 22)
    pavement(s, -100, -12, 100, -7); pavement(s, -100, 7, 100, 12)
    with s.at(-100, .12, -12): college(s, 50, 14, 11, gate=True)
    with s.at(-50, .12, -12): terrace(s, 8, 6, 12, 3, vary=[('plaster', '#d8ccb0'), ('ashlar', None), ('brick', None), ('plaster', '#c8b8a0')], balcony=False, rail=False)
    with s.at(-2, .12, -12): college(s, 40, 14, 12, kind='gothic', gate=True)
    with s.at(60, .12, -16): tower(s, 8, 34, spire=26)
    with s.at(64, .12, -12): college(s, 40, 14, 11)
    with s.at(42, .12, -12): college(s, 14, 14, 11, gate=True)
    with s.at(100, .12, 12, ry=PI): college(s, 60, 14, 12, kind='round', gate=True, bays=12)
    with s.at(40, .12, 12, ry=PI): terrace(s, 10, 6, 12, 3, vary=[('ashlar', None), ('plaster', '#cfc4a8'), ('oldstone', None)], balcony=False, rail=False)
    with s.at(-20, .12, 12, ry=PI): college(s, 80, 14, 10, gate=True, bays=12, back=False)
    for sx in (-1, 1):
        with s.at(sx * 100, 0, -sx * 30, ry=-sx * PI / 2): college(s, 60, 12, 12, bays=6, back=False)
    with s.at(-150, 0, -60): tower(s, 10, 40, dome=True, stages=1)
    with s.at(120, 0, 70): tower(s, 9, 40, stages=4)
    sign(s, 'COVERED MARKET', -26, 4.2, -11.9, 0, 5, .8, '#1c2c24', '#e0c880')
    sign(s, 'EXAMINATION SCHOOLS', 67.5, 5.4, 11.6, PI, 6, .8, '#b8ae98', '#3a3428')
    sign(s, 'SWEET ROSIE McCLURE\nTONIGHT', 62, 2.2, 11.5, PI, 2.4, 1.2, '#5a1a4a', '#f0d060')
    sign(s, 'THE LAMB & FLAG', -14, 3.6, 11.9, PI, 3, .6, '#3a1414', '#e0c880')
    for x in range(-75, 80, 25): streetlamp(s, x, -7.5); streetlamp(s, x + 12, 7.5)
    s.put('van2_s', 10, -5.6, E); s.put('car2_s', -55, 5.6, W_); s.put('car3_s', 45, -5.6, E); s.put('postbox', -35, -8); s.put('parkbench', 25, 10.5, PI, dy=.12)
    for i in range(5): s.put('bicycle', -40 + i * .8, -10.8, .1, dy=.12, solid=False)
    s.put('barrier', 78, 0, E); s.put('barrier', 78, 4, E); s.put('barrier', 78, -4, E)
    s.paths['walk'] = [[-26, -9], [0, -9], [20, -9.5], [40, -9], [60, -9]]
    s.paths['p1'] = [[-70, 0], [70, 0]]; s.paths['p2'] = [[30, 9], [-30, 9]]
    A(s, 'start', -70, -9, ry=E, y=.12); A(s, 'market', -26, -10.5, ry=PI, y=.12); A(s, 'market2', -24.5, -9.5, -26, -10.5, y=.12)
    A(s, 'mid', 0, -9, ry=E, y=.12); A(s, 'mid2', 1.6, -9, ry=W_, y=.12); A(s, 'van', 10, -8, ry=0, y=.12); A(s, 'gate', 18, -10.5, ry=PI, y=.12)
    A(s, 'end', 62, -9, ry=W_, y=.12); A(s, 'schools', 67.5, 10, ry=0, y=.12); A(s, 'pub', -14, 10.5, ry=0, y=.12); A(s, 'bench', 25, 10.5, ry=PI, y=.12)
    for i in range(8): A(s, f'q{i}', 66 - i * 1.1, 10.6 + (i % 2) * .3, ry=E, y=.12)
    A(s, 'road', -40, 2, ry=E)
    return s


@reg
def quad():
    """Tom Quad, with a cloister walk."""
    s = land('quad', 160, (-34, -34, 34, 34), ('grass', 'gravel', 'paving', 'cobble'), 23, 129, 'summer', grassH=.4, hills=5)
    s.shape(lambda x, z: 0 * x)
    r = np.hypot(s.X, s.Z); s.paint(1, (np.maximum(abs(s.X), abs(s.Z)) > 29) | (np.minimum(abs(s.X), abs(s.Z)) < 1.5) | (r < 7))
    for k in range(4):
        with s.at(ry=k * PI / 2):
            with s.at(-35, 0, -35): college(s, 70, 12, 11, gate=(k == 0), bays=10, back=False)
    with s.at(0, 0, -42): tower(s, 10, 26, dome=True)
    with s.at(60, 0, -50): tower(s, 8, 28, spire=22)
    s.m('stone', '#b8ae98'); s.lathe([(4.2, 0), (4.2, .6), (3.8, .6), (3.8, .3)], 32, smooth=False); s.post(0, 0, 4.2, .6)
    s.m('gloss', '#1c2a2c'); s.cyl(0, .3, 0, 3.8, .15, 32)
    s.m('stone', '#a8a08c'); s.lathe([(1.2, .4), (1, 1), (.6, 1.4), (.7, 2)], 12); s.prop('athlete', 0, 2, 0, 0, 1.1, tint='#6a7a70')
    # plinth for the Omegas
    s.m('stone', '#c0b8a4'); s.cbox(0, 0, -24, 8, .5, 3); s.floor(-4, -25.5, 4, -22.5, .5)
    for i in range(8): A(s, f'o{i}', -3.2 + (i % 4) * 2.1 + (i // 4) * .8 - .4, -24.7 + (i // 4) * 1.4, ry=0, y=.5)
    # cloister along the east side
    with s.at(31, 0, 20, ry=-PI / 2):
        s.m('ashlar'); wall(s, 40, 4.5, [dict(x=2 + i * 4, y=(0 if i in (2, 7) else .8), w=2.8, h=(3.8 if i in (2, 7) else 3), kind='gothic') for i in range(10)], .5, back=True)
        s.m('wood', '#6a5040'); s.box(0, 4.5, -4.2, 40, 4.7, .2); s.m('flag'); s.box(0, 0, -4, 40, .05, 0)
        for i in range(10):
            if i not in (2, 7): s.solid(i * 4, -.5, i * 4 + 4, 0)
    s.meta['nograss'] = [[30, -21, 36, 21]]
    for x, z in ((-18, -18), (18, 18), (-18, 18)): s.tree('chestnut', x, z, .9)
    s.put('parkbench', -12, 27.5, PI); s.put('parkbench', 12, 27.5, PI)
    s.paths['walk'] = [[33, 15], [33, -15], [28, -20], [0, -28], [-28, -20], [-28, 20]]
    A(s, 'start', 0, 30, ry=PI); A(s, 'gate', 3.5, -32, ry=PI); A(s, 'watch', 0, -14, ry=PI); A(s, 'watch2', 1.5, -13.5, 0, -24)
    A(s, 'cloister', 33, 5, ry=PI); A(s, 'cloister2', 33, 3.4, ry=0); A(s, 'cloister3', 33, -12, ry=0); A(s, 'pond', 0, 6, ry=PI); A(s, 'pond2', 1.5, 6.3, 0, 6)
    A(s, 'bench', -12, 27.5, ry=PI); A(s, 'lawn', -15, 5, 0, 0); A(s, 'lawn2', -14, 6.2, -15, 5)
    return s


# ------------------------------------------------------------------ Binsey
def graves(s, cx, cz, rx, rz, n, avoid=()):
    for i in range(n):
        x, z = cx + s.rng.uniform(-rx, rx), cz + s.rng.uniform(-rz, rz)
        if any(math.hypot(x - a, z - b) < r for a, b, r in avoid) or not free(s, x, z, -0.5): continue
        s.put(s.rng.choice(['grave', 'grave', 'grave2']), x, z, s.rng.uniform(-.2, .2), s.rng.uniform(.8, 1.2), dy=-.05, solid=False, rx=s.rng.uniform(-.12, .12), rz=s.rng.uniform(-.1, .1))


@reg
def binsey():
    """Port Meadow in the south, the village and St Margaret's to the north."""
    s = land('binsey', 300, (-60, -125, 60, 125), ('grass', 'path', 'leaves', 'mud'), 31, 193, 'winter', grassH=1.3, hills=30)
    s.shape(lambda x, z: (fbm(x, z, .03, 3, 2) - .5) * 1.6 + sstep(40, -60, z) * 1.5)
    river(s, [(-160, 70), (-50, 64), (0, 68), (60, 74), (160, 66)], 8, -1.2, 1.2, 4, flow=[1, .1])
    with s.at(0, 0, 68): bridge(s, 20, 3, 1.5, ('oldstone', None), 10, -.5)
    s.flatten(0, 57.5, 3, -.5, 6); s.flatten(0, 78.5, 3, -.5, 6)
    P = s.track([(5, 125), (2, 100), (0, 80)], 2, 1, name='meadow'); s.track([(0, 57), (-4, 35), (0, 10), (0, -20), (2, -50), (0, -75), (-2, -92)], 3, 1, name='walk')
    s.paths['run'] = [[5, 120], [0, 80], [0, 57], [-4, 35], [0, 10], [0, -20], [2, -50], [0, -75], [-2, -90]]
    # village
    for i, (x, z, ry) in enumerate(((-14, 25, E), (14, 15, W_), (-15, 0, E), (15, -8, W_), (-13, -22, E))):
        y = s.flatten(x, z, 0, None, 5, (7, 7))
        with s.at(x, y, z, ry=ry):
            house(s, 10 if i else 13, 7, 2, 2.8, ('rubble', None) if i % 2 else ('plaster', '#b8b0a0'), ('thatch', None) if i in (0, 3) else ('tiles', None), 1.0 if i in (0, 3) else .8, 3, state='board')
            if i == 0: sign(s, 'THE PERCH', 0, 3.0, 3.6, 0, 3, .6)
            if i == 2: s.m('chintz', .6); s.quad((1, .5, 3.52), (3.5, .5, 3.52), (3.5, 2.4, 3.52), (1, 2.2, 3.52))
        A(s, f'h{i}', x * .45, z, x, z)
    s.put('car3_s', 6, 32, .4, tint='#6a5a50'); s.put('noticeboard', 4, 5, -.5)
    # chestnut avenue
    for z in range(-30, -78, -8):
        for sx in (-1, 1): s.tree('chestnut', sx * 6 + 1, z, 1.1)
    undergrowth(s, 50, (-25, -80, 25, -28), ('elder', 'bush', 'bramble'), lambda x, z: abs(x - 1) > 3.5)
    s.paint(2, sstep(-25, -35, s.Z) * (1 - sstep(20, 35, abs(s.X))) * .8 * (s.S[..., 1] < .3))
    # church
    y = s.flatten(0, -100, 0, None, 8, (22, 16))
    with s.at(0, y, -100): church(s, 14, 6, 4.5, ('rubble', None), ('tiles', None), 'bell')
    stonewall(s, [(-4, -86), (-18, -86), (-18, -114), (16, -114), (16, -86), (1, -86)], 1.0, .5, ('mossstone', None))
    graves(s, -1, -100, 15, 12, 30, [(-2, -92, 4), (-11, -92, 3)]); s.put('tomb', 10, -106)
    s.put('well', -11, -92); s.put('rosepot', -4.3, -94.3); s.put('rosepot', 0.3, -94.3); s.tree('yew', -13, -108, 1.1)
    y2 = s.flatten(28, -98, 0, None, 5, (8, 8))
    with s.at(30, y2, -100, ry=W_): house(s, 10, 7, 2, 2.8, ('rubble', None), ('tiles', None), .8, 3, lit=True)
    s.effect('smoke', 30, y2 + 10.5, -104.4, s=1); s.put('veg', 24, -90, E); s.put('veg', 24, -108, E)
    keep(s, 0, -100, 22); keep(s, 28, -100, 12); keep(s, 0, 5, 24)
    woods(s, ['oak', 'ash', 'sycamore', 'beech'], 110, ok=lambda x, z: z < 40 and abs(x) > 12)
    woods(s, ['willow', 'hawthorn'], 16, (-120, 50, 120, 140), lambda x, z: abs(x) > 25)
    undergrowth(s, 70, (-80, 58, 80, 82), ('reeds',), lambda x, z: s.h(x, z) < -.5 and abs(x) > 4)
    undergrowth(s, 60, (-40, -120, 40, 40), ('bramble', 'bush'), lambda x, z: abs(x) > 5)
    horizon(s, 140)
    A(s, 'start', 5, 118, ry=PI); A(s, 'meadow', 2, 95, ry=PI); A(s, 'meadow2', 3.5, 94, 2, 95); A(s, 'bridge', 0, 68, ry=E, y=1.0); A(s, 'ducks', 8, 69, y=-1.3)
    A(s, 'village', 0, 12, ry=PI); A(s, 'avenue', 2, -50, ry=PI); A(s, 'gate', -1.5, -84, ry=PI); A(s, 'porch', -2, -92.5, ry=PI); A(s, 'priest', -2, -94, ry=0)
    A(s, 'well', -9.5, -91, -11, -92); A(s, 'yard', 8, -91, ry=W_); A(s, 'yard2', 6.5, -91, ry=E); A(s, 'van', 6, -80, ry=E); A(s, 'house', 25, -100, ry=E)
    return s


# ------------------------------------------------------------------ Jasper's house
@reg
def jasperhouse():
    s = land('jasperhouse', 200, (-45, -50, 45, 55), ('grass', 'gravel', 'leaves', 'mud'), 41, 129, 'winter', hills=30)
    s.shape(lambda x, z: (fbm(x, z, .03, 3, 4) - .5) * 3 * sstep(25, 60, np.hypot(x, z)))
    river(s, [(40, -110), (34, -30), (36, 20), (42, 110)], 3, -1, .8, 3, flow=[0, 1])
    s.ribbon([(-110, 42), (110, 42)], 6, 'asphalt'); s.meta['nograss'] = [[-110, 38.5, 110, 45.5]]
    s.track([(0, 40), (0, 25), (0, 0)], 3.5, 1, name='drive'); s.track([(0, 10), (-10, 6), (-14, 0)], 3, 1)
    stonewall(s, [(-3, 28), (-30, 28), (-30, -40), (28, -40), (28, 28), (3, 28)], 2.4, .5, ('brick', None), rough=0)
    for sx in (-1, 1): s.m('brick'); s.cbox(sx * 3, 0, 28, .8, 3, .8); s.put('gate', sx * 2.5, 26.3, PI / 2 + sx * .08, .9, solid=False, tag='open'); s.put('gate', sx * 1.32, 28, 0, .9, solid=False, tag='shut')
    with s.at(0, 0, -10): house(s, 16, 9, 2, 3.2, ('rubble', None), ('tiles', None), .8, 5, 'sash', chim=2, wins='nsew', lit=False)
    # garage
    with s.at(-15, 0, -6):
        s.m('rubble'); s.box(-2.5, 0, -3.5, 2.5, 2.8, -3.2); s.box(-2.5, 0, -3.5, -2.2, 2.8, 3.5); s.box(2.2, 0, -3.5, 2.5, 2.8, 3.5); roof(s, 5, 7, 2.8, .6, .2, ('tiles', None), ('rubble', None), 'z')
        s.solid(-2.5, -3.5, 2.5, -3.2); s.solid(-2.5, -3.5, -2.2, 3.5); s.solid(2.2, -3.5, 2.5, 3.5)
    s.put('renault_s', -15, -6, 0)
    with s.at(20, 0, -30):
        s.m('brick'); s.cbox(0, 0, 0, 4, 2.6, 3); roof(s, 4, 3, 2.6, .5, .2, ('tiles', None), ('brick', None)); s.m('metal', '#4a5a50'); s.cbox(0, 0, 1.52, 1.2, 2, .05); s.solid(-2, -1.5, 2, 1.5)
    for i in range(4): s.put('veg', 14 + (i % 2) * 5, -2 + (i // 2) * 5, 0)
    s.put('logpile', -22, -20, E); s.put('logpile', -22, -23, E); s.put('tins', 17, -27); s.put('jerrycan', 18, -27.5); s.put('jerrycan', 18.5, -27.3, 1)
    keep(s, 0, -5, 34); keep(s, 0, 42, 8)
    woods(s, ['oak', 'ash', 'beech'], 90, ok=lambda x, z: abs(z - 42) > 7 and not (-33 < x < 31 and -43 < z < 31))
    undergrowth(s, 50, (-28, -38, 26, 26), ('bush',), lambda x, z: (abs(x) > 22 or z < -22) and abs(x) > 4)
    horizon(s)
    A(s, 'start', 6, 36, 0, 28); A(s, 'car', 8, 37, ry=W_); A(s, 'gate', 0, 30, ry=PI); A(s, 'gate2', 1.5, 31, 0, 28); A(s, 'door', 0, -4, ry=PI); A(s, 'door2', 1.4, -3.5, 0, -4)
    A(s, 'garage', -15, -1, ry=PI); A(s, 'store', 20, -27, ry=PI); A(s, 'garden', 12, 8, 16, 0); A(s, 'drive', 0, 14, ry=PI); A(s, 'drive2', 1.5, 13, 0, 14)
    return s


# ------------------------------------------------------------------ Southwold
def hut(s, c, name=None, old=False):
    W, D, H = 2.4, 2.6, 2.2; m = ('siding', c) if not old else ('planks', c)
    s.m('planks', '#6a5a48'); s.cbox(0, -.5, .3, W + .2, .8, D + 1)
    with s.at(0, .3, 0):
        for k, L in faces(s, W, D):
            s.m(*m); s.quad((0, 0, 0), (L, 0, 0), (L, H, 0), (0, H, 0))
            if k == 's':
                s.m('paint', '#e8e4da' if not old else '#6a645a'); s.box(.5, 0, 0, L - .5, 1.9, .03, skip='b'); s.m('paint', c); s.box(L / 2 - .02, 0, .03, L / 2 + .02, 1.9, .04)
                if name: sign(s, name, L / 2, 2.05, .04, 0, 1.6, .24, '#f0ece0', '#20304a')
        roof(s, W, D, H, .6, .15, ('slate', .8), m, 'z')
    s.solid(-W / 2, -D / 2, W / 2, D / 2)


@reg
def coast():
    """Southwold: cliff top to the south, beach, sea to the north (-Z)."""
    s = land('coast', 300, (-90, -45, 90, 75), ('shingle', 'sand', 'grass', 'path'), 51, 193, 'winter', seaDir=[0, -1], hills=10, grass=.8)
    s.shape(lambda x, z: np.clip(z + 10, -60, 30) * .06 + sstep(22, 34, z + 3 * np.sin(x * .05)) * 9)
    # ramp down the cliff on the west
    ramp = [(-60, 45), (-40, 36), (-15, 28), (0, 18)]
    P = spline(ramp, 10); d = pdist(s.X, s.Z, P)
    t = np.clip((s.X + 60) / 60, 0, 1); ry = 10.8 * (1 - t) + 1.6 * t
    k = 1 - sstep(2, 6, d); s.Hm = s.Hm * (1 - k) + ry * k
    s.paint(1, 1 - sstep(-8, 2, s.Z)); s.paint(2, sstep(24, 32, s.Z)); s.paint(3, 1 - sstep(1.5, 2.5, d))
    s.water.append(dict(r=[-900, -900, 900, 5], y=0, sea=1, wave=.5, c='#3a4038', flow=[0, 1]))
    s.ribbon([(-150, 62), (150, 62)], 7, 'asphalt'); s.meta['nograss'] = [[-150, 58, 150, 66]]
    s.track([(-60, 45), (0, 42), (80, 44)], 2, 3)
    railing(s, [(-10, 37), (30, 37), (85, 38)], lambda x, z: s.h(x, z), 1.1, .5, '#5a3a2a')
    with s.at(37, 0, 37.5): s.solid(-48, -.2, 48, .2, 1)
    names = ["PETE'S PLACE", 'OCEAN VIEW', 'SPRAY COTTAGE', 'HAPPY HUT']
    cols = ['#7aa0b8', '#c8b070', '#8ab090', '#c88a80', '#a8a0c0']
    for i in range(14):
        x = -30 + i * 4.2
        with s.on(x, 15, PI, -.1): hut(s, cols[i % 5] if i in range(5, 9) else '#7a7068', names[i - 5] if 5 <= i < 9 else None, i not in range(5, 9))
    s.put('deckchair', -6.9, 15.5, .3, solid=False); s.put('spadechild', -6.5, 14.5); s.put('bottle', -7.2, 16)
    # pier and jetty
    def pier(x, z0, z1, w, y):
        s.m('planks', '#7a6a5a'); s.box(x - w / 2, y - .2, z1, x + w / 2, y, z0)
        for z in np.arange(z0, z1, -4):
            for sx in (-1, 1): s.cyl(x + sx * (w / 2 - .2), -6, z, .15, y + 6, 6)
        railing(s, [(x - w / 2, z0), (x - w / 2, z1), (x + w / 2, z1), (x + w / 2, z0)], y, 1.1, .6, '#c8c8c0')
        s.floor(x - w / 2, z1, x + w / 2, z0, y)
    pier(55, 12, -110, 5, 3.2)
    with s.at(55, 3.2, -105): house(s, 8, 8, 1, 3.5, ('siding', '#d8d4c8'), ('slate', None), .6, 2, 'sash', chim=0, solid=False, lit=False)
    pier(35, 2, -40, 2.6, 1.3)
    s.prop('barge', 31.5, -.3, -30, PI, solid=False); s.prop('barge', 38.5, -.3, -24, PI, solid=False)
    for i in range(3): s.put('coach', 20 + i * 14, 60.5, W_)
    s.put('rover_s', -70, 64, E)
    for i in range(7):
        with s.on(-80 + i * 26, 78, PI): house(s, 12, 9, 3, 3.2, ('plaster', ['#d8d0c0', '#c8b8a8', '#b8c0c0'][i % 3]), ('slate', None), .6, 3, 'sash', wins='s', lit=False)
    with s.on(-28, 78, PI): sign(s, 'THE SWAN', 0, 3.6, 4.6, 0, 3, .7)
    for x in (-40, 0, 40, 70): s.put('parkbench', x, 46, PI); streetlamp(s, x + 8, 57)
    s.put('barrier', 35, 6, 0); s.put('barrier', 28, 4, .3)
    undergrowth(s, 30, (-90, 26, 90, 34), ('bush',), lambda x, z: x > 60 or x < -65)
    horizon(s, 60)
    s.paths['walk'] = [[-70, 56], [-60, 45], [-40, 36], [-15, 28], [0, 18], [15, 6], [25, 2]]
    A(s, 'start', -68, 55, ry=E); A(s, 'cliff', 10, 38.5, ry=PI); A(s, 'cliff2', 11.5, 39, 10, 38.5); A(s, 'beach', 5, 8, ry=PI); A(s, 'watch', 20, 4, 35, -10)
    A(s, 'jetty', 35, 3, ry=PI); A(s, 'jetty2', 35, -20, ry=PI, y=1.3); A(s, 'band', 42, 6, ry=W_); A(s, 'shore', 22, -9, ry=PI); A(s, 'surf', 24, -20, ry=0)
    A(s, 'huts', -6.9, 15, ry=PI); A(s, 'huts2', -6.9, 12, ry=0); A(s, 'wake', -6.9, 13, ry=PI); A(s, 'inn', -28, 70, ry=0)
    for i in range(8): A(s, f'c{i}', 14 + (i % 4) * 2.2 + s.rng.uniform(-.4, .4), 7 + (i // 4) * 2 + s.rng.uniform(-.3, .3), 35, -15)
    for i in range(6): A(s, f'r{i}', 35 + (i % 2 - .5) * 1.1, -8 - i * 2.2, ry=PI, y=1.3)
    for i in range(5): A(s, f'b{i}', 41 + (i % 2) * 1.5, 2 + i * 1.3, ry=W_)
    return s


# ------------------------------------------------------------------ St James's Park
@reg
def park():
    s = land('park', 300, (-110, -70, 110, 60), ('grass', 'path', 'gravel', 'mud'), 61, 193, 'winter', hills=6, grassH=.6)
    s.shape(lambda x, z: (fbm(x, z, .02, 2, 6) - .5) * 1.5)
    pond(s, 10, 15, 70, 16, -1.2, 1.5, c='#1e2a24')
    s.ribbon([(-160, -62), (160, -62)], 14, 'asphalt', tint=(2.2, 1.0, .9)); s.meta['nograss'] = [[-160, -70, 160, -54]]
    s.track([(-100, -50), (-70, -25), (-30, -12), (0, -10)], 3, 1, name='walk'); s.track([(0, 42), (50, 40), (95, 15), (100, -20), (90, -50)], 3, 1, name='walk2')
    s.track([(-30, -12), (-75, 15), (-40, 42), (0, 42)], 2.5, 1); s.track([(0, -10), (60, -12), (95, 15)], 2.5, 1)
    # footbridge
    s.flatten(0, -6, 3, 0, 5); s.flatten(0, 38, 3, 0, 5)
    with s.at(0, 0, 16): bridge(s, 46, 3.4, 2.2, ('slab', '#a8a8a0'), 30, 0)
    # Victoria memorial and palace
    with s.at(-100, 0, -62):
        s.m('marble'); s.cyl(0, 0, 0, 9, .6, 24); s.cyl(0, .6, 0, 6, 1, 24); s.cyl(0, 1.6, 0, 3, 4, 8); s.cyl(0, 5.6, 0, 1.6, 10, 8, 1.2)
        s.m('gold', '#d8b050'); s.ball(0, 17, 0, 1.2, 10, sy=1.6); s.post(0, 0, 9)
        s.prop('statue_c', 3.4, 2.5, 0, E, 1.8)
    with s.at(-140, 0, -62, ry=E): classical(s, 100, 20, 18, ('ashlar', '#b8b4ac'), 6, 20, 8)
    railing(s, [(-128, -110), (-128, -15)], 0, 3, .4)
    # Whitehall to the east
    for i, (x, z) in enumerate(((150, -30), (160, 20), (150, 70))):
        with s.at(x, 0, z, ry=W_): classical(s, 50, 25, 20, ('ashlar', '#c8c0b0'), 4, 14, 8)
        with s.at(x + 10, 20, z): tower(s, 6, 8, dome=True, stages=1)
    with s.at(220, 0, 120): tower(s, 12, 70, spire=25, stages=4)
    for i in range(5):
        with s.at(-60 + i * 35, 0, -85): house(s, 30, 15, 3, 5, ('ashlar', '#c8bca8') if i % 2 else ('brick', None), ('slate', None), .4, 5, 'sash', wins='s', lit=False)
    for x in range(-80, 110, 30): streetlamp(s, x, -54)
    for x, z, r in ((-50, -21, .3), (-15, -14, 0), (40, -15, 0), (30, 44, PI), (-20, 45, PI)): s.put('parkbench', x, z, r)
    s.put('limo_s', -85, -58, E)
    keep(s, -100, -55, 16)
    ok = lambda x, z: z > -50 and s.layer_at(x, z, 1) < .1 and abs(x) > 5 and x < 125
    woods(s, ['sycamore', 'oak', 'chestnut', 'willow'], 110, (-125, -50, 125, 140), ok, 9)
    undergrowth(s, 80, (-100, -45, 110, 60), ('flowers', 'bush'), ok)
    for t in s.trees:
        if t[0] == 'flowers': t.append([1.4, 1.4, 1.4])
    horizon(s, 80)
    A(s, 'start', -88, -50, -70, -25); A(s, 'statue', -90, -53, -100, -62); A(s, 'statue2', -88.5, -52, -90, -53)
    A(s, 'walk1', -60, -21, -30, -12); A(s, 'walk2', -30, -12, 0, -10); A(s, 'walk3', -28.5, -11.5, -30, -12); A(s, 'gardener', -45, -28, ry=1)
    A(s, 'bridge', 0, 16, ry=E, y=2.2); A(s, 'bridge2', 0, 17.6, ry=E, y=2.2); A(s, 'bridge3', .3, 14, ry=0, y=2.18); A(s, 'ducks', 12, 14, y=-1.3)
    A(s, 'end', 95, 15, ry=E); A(s, 'end2', 96.5, 15.5, ry=W_); A(s, 'office', 105, -20, ry=E)
    return s


# ------------------------------------------------------------------ Swinbrook and Widford
@reg
def swinbrook():
    s = land('swinbrook', 280, (-70, -110, 70, 110), ('grass', 'mud', 'meadow', 'leaves'), 71, 193, 'autumn', hills=40, grassH=1.2)
    s.shape(lambda x, z: np.clip(60 - z, 0, 200) * .07 + (fbm(x, z, .03, 3, 7) - .5) * 3)
    s.flatten(0, 62, 0, .3, 10, (40, 12))
    pond(s, 18, 58, 6, 4, -.3, .8, 1)
    s.paint(2, sstep(80, 84, s.Z) * .7)
    s.flatten(-30, 85.5, 2.5, .1, 3)
    river(s, [(-150, 100), (-40, 93), (-20, 93), (40, 100), (150, 90)], 8, -.9, 1.2, 3, 1, local=10, flow=[1, 0], c='#24301e')
    s.ribbon([(-150, 75), (150, 75)], 5, 'asphalt'); s.meta['nograss'] = [[-150, 72, 150, 78], [-31.2, 84.6, -28.8, 86.4]]
    s.tree('oak', 8, 55, 1.2); s.put('parkbench', 8, 57.5, 0)
    for i, (x, z) in enumerate(((-30, 55), (-14, 52), (38, 56), (-50, 58))):
        y = s.flatten(x, z, 0, None, 5, (7, 6))
        with s.at(x, y, z):
            house(s, 10, 7, 2, 2.7, ('rubble', None), ('tiles', None), 1.0, 3, lit=False, state='board' if i % 2 else None)
            if i == 1: sign(s, 'POST OFFICE', 0, 2.75, 3.56, 0, 2.6, .4, '#7a1a1a', '#f0e0c0')
    stonewall(s, [(-40, 68), (-4, 68)], 1.2, .5, ('rubble', None)); stonewall(s, [(4, 68), (26, 68)], 1.2, .5, ('rubble', None))
    for x in range(-38, -6, 4): s.tree('ivy', x, 68.4, .8, ry=0)
    s.track([(0, 72), (0, 50), (8, 20), (-6, -20), (4, -55), (0, -82)], 2.6, 1, flat=.8, name='walk')
    s.m('metal', '#333333')
    for i in range(10): s.cbox(0, s.h(0, 40) + .02, 39 + i * .2, 4, .05, .08)
    stonewall(s, [(-60, 40), (-2.5, 40)], 1.2); stonewall(s, [(2.5, 40), (60, 40)], 1.2)
    y = s.flatten(22, 0, 0, None, 6, (9, 8))
    with s.at(22, y, 0, ry=W_): house(s, 13, 8, 2, 2.9, ('rubble', None), ('tiles', None), .9, 4, chim=2, state='board')
    y = s.flatten(0, -92, 0, None, 8, (14, 10))
    with s.at(0, y, -92): church(s, 13, 5.5, 4, ('oldstone', None), ('tiles', None), 'mid')
    graves(s, 0, -90, 14, 10, 14, [(-2, -85, 5)]); s.tree('yew', 11, -96, 1.1)
    s.put('picnic', -30, 85.5, 0, solid=False); s.put('basket', -30.2, 84.4, .4, solid=False)
    s.tree('willow', -37, 88, 1.2); s.tree('willow', -22, 101, 1.3); s.tree('willow', -40, 102, 1.1)
    for i in range(16): s.tree('reeds', -50 + i * 2.6 + (i % 3) * .5, (88.6 if i % 2 else 97.6) + (i % 4) * .2, 1.0, solid=False) if abs(-50 + i * 2.6 + 30) > 4 or not i % 2 else None
    for i in range(10): s.tree('flowers', -36 + (i * 1.7) % 13, 81 + (i * 2.3) % 6, 1.0, solid=False) if abs(-36 + (i * 1.7) % 13 + 30) > 3 else None
    keep(s, 0, 62, 30); keep(s, 0, -90, 16); keep(s, -30, 85.5, 6); keep(s, 0, 40, 6)
    ok = lambda x, z: s.layer_at(x, z, 1) < .05 and abs(z - 75) > 6
    woods(s, ['oak', 'ash', 'beech', 'hawthorn'], 100, ok=lambda x, z: ok(x, z) and (abs(x) > 30 or z < -100), mind=7)
    woods(s, ['willow'], 10, (-120, 85, 120, 115), lambda x, z: abs(x + 30) > 10)
    undergrowth(s, 70, (-60, -100, 60, 60), ('bramble', 'bush'), ok)
    horizon(s, 140)
    A(s, 'start', -6, 72, ry=PI); A(s, 'car', -10, 74, ry=E); A(s, 'green', 2, 60, 8, 55); A(s, 'green2', 3.5, 59, 2, 60); A(s, 'bench', 8, 57.5, ry=0)
    A(s, 'grid', 0, 43, ry=PI); A(s, 'farm', 8, 2, 22, 0); A(s, 'farm2', 7, 3.5, 8, 2); A(s, 'field', -6, -20, ry=PI); A(s, 'field2', -4.5, -21, -6, -20)
    A(s, 'porch', -2, -84, ry=PI); A(s, 'porch2', -.5, -83.5, -2, -84); A(s, 'porch3', -3.5, -83, -2, -84)
    A(s, 'river', -29.1, 85.4, -30.9, 85.9, y=s.h(-29.1, 85.4) + .03); A(s, 'river2', -30.9, 85.6, -29.1, 85.9, y=s.h(-30.9, 85.6) + .03); A(s, 'po', -14, 58, ry=PI)
    return s


# ------------------------------------------------------------------ driving
def roadway(s, pts, w=6.5, name='road', mat='road', graded=False):
    P = spline(pts, 12); d = pdist(s.X, s.Z, P)
    # smooth heights along the route
    hs = np.array([s.h(*p) for p in P]); k = np.ones(15) / 15; hs = np.convolve(np.pad(hs, 7, mode='edge'), k, 'valid')
    best = np.full(s.X.shape, 1e9)
    if graded:  # a long road over hills: heights run evenly between its points, and the tarmac is laid later
        bed = np.zeros(s.X.shape)
        for i in range(len(P) - 1):
            (ax, az), (bx, bz) = P[i], P[i + 1]; ex, ez = bx - ax, bz - az
            u = np.clip(((s.X - ax) * ex + (s.Z - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1)
            dd = (s.X - ax - ex * u) ** 2 + (s.Z - az - ez * u) ** 2; m = dd < best
            best[m] = dd[m]; bed[m] = hs[i] + (hs[i + 1] - hs[i]) * u[m]
        t = 1 - sstep(w * .6 + 2, w * .6 + 12, d); s.bed = (bed, t)
    else:
        idx = np.zeros(s.X.shape, int)
        for i, (x, z) in enumerate(P):
            dd = (s.X - x) ** 2 + (s.Z - z) ** 2; m = dd < best; best[m] = dd[m]; idx[m] = i
        t = 1 - sstep(w * .6, w * .6 + 10, d); bed = hs[idx]
    s.Hm = s.Hm * (1 - t) + bed * t
    s.paint(1, 1 - sstep(w * .5, w * .5 + 1.5, d))
    if not graded: s.ribbon(P, w, mat, .06)
    s.paths[name] = [[round(float(a), 1), round(float(b), 1)] for a, b in P[::2]]
    return P, d


def along(P, i, off):
    i = max(1, min(len(P) - 2, i)); t = P[i + 1] - P[i - 1]; t = t / np.linalg.norm(t); n = np.array([-t[1], t[0]])
    return P[i] + n * off, math.atan2(t[0], t[1])


@reg
def road():
    """A winding country road for the drives."""
    s = land('road', 600, (-290, -290, 290, 290), ('grass', 'mud', 'soil', 'meadow'), 81, 257, 'autumn', hills=60, grass=.6)
    s.shape(lambda x, z: (fbm(x, z, .006, 3, 8) - .5) * 30)
    s.paint(2, (fbm(s.X, s.Z, .008, 2, 9) > .55) * 1.); s.paint(3, (fbm(s.X, s.Z, .01, 2, 19) > .55) * .8)
    pts = [(-250, 270), (-200, 180), (-90, 150), (-60, 60), (-150, -20), (-120, -130), (0, -170), (80, -90), (60, 20), (140, 110), (230, 60), (220, -80), (180, -200), (250, -280)]
    P, d = roadway(s, pts, 6.5, graded=True)
    n = len(P); s.meta['roadw'] = 6.5
    dist = lambda x, z: d[int((z + 300) / 600 * 256), int((x + 300) / 600 * 256)]
    for i in range(4, n - 4, 1):
        for sg in (-1, 1):
            (x, z), a = along(P, i, sg * 6.5)
            if (i // 12 + (sg > 0)) % 3 == 0: s.tree('hedge', x, z, 1.2, ry=a)
            elif i % 3 == 0 and s.rng.random() < .7: (x, z), a = along(P, i, sg * s.rng.uniform(9, 30)); s.tree(s.rng.choice(['oak', 'ash', 'beech', 'sycamore']), x, z, s.rng.uniform(.9, 1.4), solid=False) if dist(x, z) > 8 else None
    for j, f in enumerate((.15, .4, .62, .85)):
        i = int(n * f); (x, z), a = along(P, i, 16 if j % 2 else -16); y = s.flatten(x, z, 0, None, 6, (8, 8))
        bed, t = s.bed; s.Hm = s.Hm * (1 - t) + bed * t  # the plot gives way to the road
        with s.at(x, y, z, ry=a + (PI / 2 if j % 2 else -PI / 2)): house(s, 11, 7, 2, 2.8, ('rubble', None), ('tiles', None), .9, 3, state='board' if j % 2 else None)
        (x, z), a = along(P, i + 3, 5); s.put('signpost', x, z, a, solid=False)
    (x, z), a = along(P, int(n * .5), 40)
    with s.on(x, z, a): church(s, 20, 8, 7, twr='spire')
    # the tarmac goes down once the ground has settled, and runs on out of sight at either end
    ends = [(a - b) / np.linalg.norm(a - b) for a, b in ((P[0], P[1]), (P[-1], P[-2]))]
    s.ribbon(np.vstack([P[0] + ends[0] * 60, spline(pts, 48), P[-1] + ends[1] * 60]), 6.5, 'road', .08)
    for i in range(30):
        (x, z), a = along(P, s.rng.randrange(n), s.rng.choice((-1, 1)) * s.rng.uniform(20, 60))
        if abs(x) < 290 and abs(z) < 290 and dist(x, z) > 15: s.put('bale', x, z, a, solid=False)
    woods(s, ['oak', 'beech', 'ash', 'far', 'far'], 260, ok=lambda x, z: dist(x, z) > 14, mind=8)
    s.cols = []
    horizon(s, 160)
    (x, z), a = along(P, 2, 0); A(s, 'start', x, z, ry=a)
    (x, z), a = along(P, n - 3, 0); A(s, 'end', x, z, ry=a)
    (x, z), a = along(P, n // 2, 5); A(s, 'stop', x, z, ry=a); (x, z), a = along(P, n // 2, 6.5); A(s, 'stop2', x + 1, z + 1, ry=a)
    return s


# ------------------------------------------------------------------ the beech grove
@reg
def beech():
    s = land('beech', 200, (-45, -45, 45, 70), ('leaves', 'mud', 'forest', 'soil'), 91, 193, 'autumn', hills=30, grass=.7)
    s.shape(lambda x, z: (fbm(x, z, .04, 3, 9) - .5) * 3 + sstep(10, 50, np.hypot(x, z)) * 3)
    s.flatten(0, 0, 12, 0, 10)
    g = 1 - sstep(1.5, 4, abs(s.Z - 35)); s.Hm = s.Hm - 2 * g
    s.paint(1, g); s.paint(2, sstep(.4, .65, fbm(s.X, s.Z, .08, 2, 3)) * .6); s.paint(3, sstep(50, 56, s.Z))
    s.track([(0, 90), (2, 60), (0, 40)], 3, 1); s.track([(0, 30), (-2, 18), (0, 6)], 3, 1, name='walk')
    y = s.h(0, 29)
    s.m('bark')
    for i in range(9): s.rod((-2 + i * .5, y + .1, 29.5), (-2 + i * .5, y + .1, 40.5), .27, 8)
    s.floor(-2.2, 29.5, 2.2, 40.5, y + .35)
    s.put('fieldgate', 0, 58, 1.2, solid=False)
    s.put('log', -6, -5, .6); s.put('log', 8, 6, 2.0, .8); s.put('stump', 5, -7); s.put('stump', -9, 8, 1)
    s.put('fallentree', -25, -20, .8)
    keep(s, 0, 0, 10); keep(s, 0, 20, 5); keep(s, 0, 35, 8); keep(s, -14, 14, 5)
    woods(s, ['beech', 'beech', 'beech', 'oak'], 150, ok=lambda x, z: z < 48 and abs(z - 35) > 4 and not (abs(x) < 4 and z > 0), mind=5.5, sc=(.9, 1.4))
    undergrowth(s, 90, (-50, -50, 50, 45), ('fern', 'fern', 'bramble'), lambda x, z: abs(z - 35) > 3)
    for i in range(6): s.effect('shaft', -8 + i * 4, 16, -6 + (i % 3) * 5, d=[-.45, -1, .3], len=19, w=1.6, i=.10, sun=1)
    s.effect('motes', 0, 0, 0, r=10)
    horizon(s, 140)
    s.meta['sun'] = [55, 124]
    A(s, 'start', 0, 26, ry=PI); A(s, 'gate', 0, 62, ry=PI); A(s, 'bridge', 0, 35, ry=PI, y=y + .35)
    A(s, 'car', 2, 4, ry=PI + .3); A(s, 'wheel', 3.6, 2.2, 2, 2.5); A(s, 'wheel2', 3.9, 3.6, 2, 3); A(s, 'camp', -2, -2, ry=0)
    A(s, 'log', -5.3, -4.2, 0, 0); A(s, 'mugs', -4.5, -3.6, -6, -5)
    for i, (x, z) in enumerate(((-2, -3), (0, -4.5), (-3.5, 0), (1.5, -1.5), (-1, 1.5))): A(s, f'p{i}', x, z, -1, -1.8) if i else A(s, 'p0', x, z, 0, -4.5)
    A(s, 'bed', -7, 3, ry=.5); A(s, 'bed2', -8.5, 4, ry=.5); A(s, 'altar', -14, 14, ry=E); A(s, 'altar2', -12.6, 13.3, ry=W_); A(s, 'altar3', -12.6, 14.8, ry=W_); A(s, 'watch', -8, 10, -14, 14)
    A(s, 'stump', 4, -6, 5, -7); A(s, 'edge', 12, -12, 0, 0); A(s, 'edge2', 13, -10.8, 12, -12)
    for i, (x, z) in enumerate(((15, 15), (-20, -5), (10, -22), (22, -2), (-10, -20))): A(s, f'g{i}', x, z)
    return s


# ------------------------------------------------------------------ the ambush
@reg
def ambush():
    s = land('ambush', 260, (-75, -70, 60, 70), ('grass', 'mud', 'leaves', 'forest'), 101, 193, 'autumn', hills=35, grassH=1.1)
    s.shape(lambda x, z: (fbm(x, z, .03, 3, 10) - .5) * 2.5 * sstep(6, 25, abs(x)))
    P, d = roadway(s, [(10, 140), (0, 60), (0, 0), (-3, -60), (10, -140)], 6)
    s.Hm = s.Hm - .7 * np.exp(-((s.X + 5.5) / 1.2) ** 2) * (abs(s.Z) > 25)
    # low wall on the left (-X), gap for escape
    stonewall(s, [(-7, -60), (-7, -4)], .95); stonewall(s, [(-7, 0), (-7, 60)], .95)
    s.paint(2, sstep(-8, -12, s.X) * (1 - sstep(30, 40, abs(s.Z))) * (1 - sstep(-40, -46, s.X)))
    s.paint(2, (1 - sstep(10, 16, np.hypot(s.X + 58, s.Z + 40))))
    s.put('fallentree', -26, 6, 1.3, solid=False); s.solid(-27.5, 1.5, -25, 10.5, 1)
    keep(s, 0, 0, 9); keep(s, -24, 6, 7); keep(s, -14, -2, 5); keep(s, -58, -40, 6); keep(s, 16, -10, 8)
    woods(s, ['beech', 'oak', 'beech'], 60, (-42, -32, -10, 32), mind=5)
    woods(s, ['oak', 'ash', 'hawthorn'], 22, (-72, -55, -45, -25), mind=4)
    woods(s, ['oak', 'ash', 'beech'], 70, ok=lambda x, z: (x > 30 or abs(z) > 60) and abs(x) > 10, mind=7)
    undergrowth(s, 70, (-70, -55, -9, 35), ('bramble', 'fern', 'bush'))
    for i in range(4): s.tree('bramble', -50 + i * 2, -28 - (i % 2) * 2, 1.2)
    for i in range(10): s.put('bale', 20 + s.rng.uniform(0, 35), 10 + s.rng.uniform(0, 50), s.rng.uniform(0, 3))
    for i in range(6): s.put('bale', -30 - i * 6 + s.rng.uniform(-2, 2), 45 + s.rng.uniform(0, 15), i)
    hedge(s, (7, -60), (7, -18)); hedge(s, (7, -4), (7, 60))
    s.put('signpost', 5, 55)
    horizon(s, 140)
    s.paths['escape'] = [[-3, 0], [-7, -2], [-14, -2], [-22, 4]]
    s.paths['walk'] = [[-22, 4], [-30, -10], [-45, -28], [-56, -38]]
    A(s, 'start', -3, 0, ry=W_); A(s, 'car', 0, 0, ry=PI); A(s, 'block1', 0, -14, ry=0); A(s, 'block2', 0, 14, ry=.1)
    for i in range(10): a = i / 10 * 2 * PI; A(s, f'o{i}', math.cos(a) * 3.6, math.sin(a) * 4.6, 0, 0)
    A(s, 'wall', -5.5, -2, ry=W_); A(s, 'over', -10, -2, ry=W_); A(s, 'tree', -23, 5, ry=W_); A(s, 'tree2', -22.5, 6.5, -23, 5); A(s, 'tree3', -22, 3.5, -23, 5); A(s, 'tree4', -21, 5.5, -23, 5)
    A(s, 'burn', 16, -10, ry=1); A(s, 'van', 1, -25, ry=PI); A(s, 'luke', 4.5, 8, ry=0); A(s, 'luke2', 3.5, 9.5, 4.5, 8)
    A(s, 'copse', -57, -39, ry=-2.3); A(s, 'grave', -59, -41, ry=.8); A(s, 'copse2', -57.5, -41.5, -59, -41); A(s, 'copse3', -59.5, -39, -59, -41); A(s, 'copse4', -60.5, -42.5, -59, -41)
    A(s, 'berries', -48, -26, -48, -28); A(s, 'road', 0, 40, ry=0); A(s, 'hide', 9.5, 45, ry=W_); A(s, 'cross', 3, 55, 5, 55)
    return s


# ------------------------------------------------------------------ suburbs
def semi(s, lit=False, state=None, c='#b8b0a0', mat='plaster'):
    for sx in (-1, 1):
        with s.at(sx * 3.2, 0, 0):
            st = state if sx < 0 else None
            house(s, 6.4, 8, 2, 2.8, (mat, c), ('tiles', None), .7, 2, 'case', '#5a2a20' if sx > 0 else '#2a3a4a', st, lit if sx > 0 else False, 0, doorat=0 if sx > 0 else 1)
            s.m(mat, c); bx = 1.6 * sx; s.cbox(bx, 0, 4.4, 2.6, 2.7, .8); s.m('tiles'); s.cbox(bx, 2.7, 4.4, 2.8, .15, 1)
            with s.at(0, 0, 4.8): ext_window(s, bx, .9, 2.2, 1.4, lit if sx > 0 else False, kind='case', state=st)
    chimney(s, 0, 6, 0, 3.6)


@reg
def close():
    """A close of semi-detached houses; also serves for Kingston and Lathbury Road."""
    s = land('close', 200, (-45, -45, 45, 60), ('grass', 'asphalt', 'paving', 'soil'), 111, 129, 'autumn', hills=20, grassH=.7)
    s.shape(lambda x, z: 0 * x)
    s.ribbon([(0, 100), (0, -10)], 7, 'asphalt'); s.m('asphalt'); s.cyl(0, 0, -14, 13, .05, 32)
    s.paint(1, ((abs(s.X) < 4) & (s.Z > -10)) | (np.hypot(s.X, s.Z + 14) < 13.5))
    for sx in (-1, 1): pavement(s, sx * 3.5, -4, sx * 5.5, 100)
    spots = [(-20, 30, E), (20, 30, W_), (-20, 10, E), (20, 10, W_), (-22, -16, E), (22, -16, W_), (0, -38, 0)]
    for i, (x, z, r) in enumerate(spots):
        with s.at(x, 0, z, ry=r):
            semi(s, i == 6, 'board' if i in (6, 2, 3) else None, ['#b8b0a0', '#c8bca8', '#a8a8a0'][i % 3] if i != 4 else None, 'brick' if i in (1, 4) else 'plaster')
            s.m('paving'); s.box(5.5 if i != 6 else 6.4, 0, -2, 9 if i != 6 else 9.4, .04, 10)
    s.meta['nograss'] = [[-6, -4, 6, 100], [6.4, -40, 9.4, -28]]
    s.put('saleboard', -5, -29.5); fence(s, [(2.8, -29), (6.2, -29)], 1, ('oak', '#c8a070'), kind='rail'); fence(s, [(0, -34), (0, -29)], 1, ('oak', '#c8a070'))
    for i in range(14): s.tree('flowers', .8 + i * .4, -32.5 + (i % 2) * .8, 1.3, col=[[1.6, .8, .2], [1.6, .3, .3], [1.5, 1.3, .3]][i % 3])
    for i in range(4): s.tree('roses', -5 + i * 1.2, -32, .8)
    for z in (0, 25, 50): streetlamp(s, 4, z); streetlamp(s, -4, z + 12)
    s.put('car2_s', -12, 37.5, E); s.put('car3_s', 12, 2.5, W_); s.put('bin', 9.8, -36); s.put('bin', -15, 37)
    s.tree('blossom', -10, 20); s.tree('blossom', 10, 40); s.tree('chestnut', -30, -40)
    # dismantled playground
    s.put('swings', 30, 49, 0, solid=False, tag='swings')
    s.paint(3, (1 - sstep(2.5, 5, np.hypot((s.X - 30) * .8, s.Z - 49))) * .55)
    fence(s, [(25, 44), (35, 44), (35, 54), (25, 54)], 1, ('iron', '#4a5a4a'), kind='rail')
    s.put('parkbench', 33, 52.5, PI)
    keep(s, 0, 10, 30); keep(s, 30, 49, 6)
    woods(s, ['oak', 'sycamore', 'birch', 'ash'], 70, ok=lambda x, z: abs(x) > 32 or z < -50, mind=7)
    horizon(s)
    s.paths['walk'] = [[4.5, 58], [4.5, 0], [8, -12], [2, -27], [1.6, -32]]
    A(s, 'start', 4.5, 55, ry=PI, y=.12); A(s, 'door', 1.6, -32.5, ry=PI); A(s, 'door2', 1.6, -33.6, ry=0); A(s, 'window', 4.8, -31.8, ry=PI); A(s, 'drive', 7.9, -33, ry=0); A(s, 'drive2', 6.8, -29.5, 7.9, -33)
    A(s, 'sale', -4, -28, -5, -30); A(s, 'green', 0, -20, ry=PI); A(s, 'green2', 1.5, -20.5, 0, -20)
    A(s, 'home', -14.5, -17.6, ry=W_); A(s, 'home2', -13, -17, -14.5, -17.6); A(s, 'gate', -8, -16, ry=W_); A(s, 'play', 27, 47, 30, 49); A(s, 'walk', -4.5, 20, ry=PI, y=.12); A(s, 'walk2', -4.5, 18.5, ry=0, y=.12)
    return s


# ------------------------------------------------------------------ Wychwood
@reg
def wychwood():
    s = land('wychwood', 300, (-110, -100, 110, 110), ('leaves', 'mud', 'forest', 'grass'), 121, 193, 'autumn', hills=35, grass=.8)
    s.shape(lambda x, z: (fbm(x, z, .025, 3, 12) - .5) * 5)
    # lake in the south-west, shed in the middle, farmhouse to the north-east
    s.flatten(0, 4, 14, 0, 12); s.flatten(60, -60, 14, 1, 12); s.flatten(-50, 40, 8, -.5, 10)
    pond(s, -70, 70, 30, 20, -1.5, 2.5, 1, c='#1a2418', wave=.06)
    s.flatten(-50, 41, 5, -.8, 6)
    # a ramp down into deep water where the car goes in
    ax, az = -8 / 14.42, 12 / 14.42; u = (s.X + 54) * ax + (s.Z - 46) * az; v = abs((s.X + 54) * az - (s.Z - 46) * ax)
    ramp = np.minimum(s.Hm, -.9 - np.clip(u, -4, 16) * .22); k = 1 - sstep(4, 9, v); k = k * sstep(-8, -3, u) * (1 - sstep(18, 24, u)); s.Hm = s.Hm * (1 - k) + ramp * k
    s.track([(-110, 20), (-80, 30), (-52, 42)], 3.5, 1, name='arrive'); s.track([(-48, 42), (-30, 30), (-20, 12), (-4, 6)], 2, 1, name='walk')
    s.track([(6, -6), (20, -20), (35, -40), (50, -52), (58, -54)], 2, 1, name='walk2')
    s.paint(2, sstep(.45, .6, fbm(s.X, s.Z, .06, 2, 5)) * .8 * (s.S[..., 1] < .2)); s.paint(3, (1 - sstep(12, 22, np.hypot(s.X - 60, s.Z + 60))) * (s.S[..., 1] < .3))
    # the shed: three sides, open to the south
    with s.at(0, 0, -4):
        s.m('planks', '#8a7868'); s.box(-4.5, 0, -2.5, 4.5, 3, -2.35); s.box(-4.5, 0, -2.5, -4.35, 3, 2); s.box(4.35, 0, -2.5, 4.5, 3, 2)
        s.m('planks', '#6a5a4c')
        for x in (-3, 0, 3): s.box(x - .07, 0, -2.35, x + .07, 3.6, -2.22)
        s.box(-4.35, 1.4, -2.35, 4.35, 1.52, -2.25)
        s.light(.6, 2.3, 1.6, '#ffe2c0', 4.5, 9, 'window')
        s.m('planks', '#7a6a5a')
        for x in (-4.4, -1.5, 1.5, 4.4): s.cbox(x, 0, 2, .15, 3.3, .15)
        s.box(-4.6, 3.2, 1.9, 4.6, 3.4, 2.1); s.m('planks', '#8a7868'); s.box(-4.5, 3, -2.5, 4.5, 4.2, -2.35)
        for sx in (-1, 1): s.face([(sx * 4.5, 3, -2.5), (sx * 4.5, 3, 2), (sx * 4.5, 3.4, 2), (sx * 4.5, 4.2, -2.5)], (sx, 0, 0)); s.face([(sx * 4.35, 3, -2.5), (sx * 4.35, 3, 2), (sx * 4.35, 3.4, 2), (sx * 4.35, 4.2, -2.5)], (-sx, 0, 0))
        s.m('iron', '#4a4038'); q = [(-4.9, 3.35, 2.6), (4.9, 3.35, 2.6), (4.9, 4.25, -2.9), (-4.9, 4.25, -2.9)]; s.quad(*q); s.quad(*q, flip=True)
        s.m('soil', '#8a6a48'); s.quad((-4.4, .03, 2), (4.4, .03, 2), (4.4, .03, -2.4), (-4.4, .03, -2.4))
        s.solid(-4.5, -2.5, 4.5, -2.3); s.solid(-4.5, -2.5, -4.3, 2); s.solid(4.3, -2.5, 4.5, 2)
        s.prop('logpile', 3.6, 0, -1, W_)
        # a sawn stump for a table
        s.m('bark', '#6a5440'); s.lathe([(.36, 0), (.3, .08), (.27, .25), (.27, .45)], 18, -3.3, 0, -1.3)
        s.m('oak', '#b89a70'); s.lathe([(.27, .45), (.2, .452), (0, .455)], 18, -3.3, 0, -1.3)
        s.prop('kettle', -3.36, .45, -1.38); s.prop('mug', -3.16, .45, -1.2); s.prop('mug', -3.42, .45, -1.16)
        s.m('planks', '#6a5a48')
        for i in range(5): s.box(-4.3, i * .05, .2 + i * .02, -3.9 + i * .03, i * .05 + .05, 1.9)
    s.tree('birch', 7, -3, 1.1); s.put('transporter', -13, -8, .7); s.put('log', 6, 6, .4); s.put('log', -8, 9, -.3, .9); s.put('logpile', 10, -8, .3, 1.4)
    # stream and farmhouse
    river(s, [(20, -160), (38, -80), (44, -46), (80, -20), (160, -10)], 2.5, -.6, .6, 2.5, 1, local=12, flow=[.5, 1])
    s.flatten(60, -60, 10, 1, 6)
    bx, bz = 42.5, -46; y = .3
    with s.at(bx, y, bz, ry=math.atan2(15, -12)):
        s.m('planks', '#6a5a48'); s.box(-1, -.1, -5, 1, 0, 5)
        for sx in (-1, 1): s.box(sx * 1 - .04, .9, -5, sx * 1 + .04, 1, 5); [s.cbox(sx, -.8, z, .1, 1.8, .1) for z in (-4.8, -2.4, 0, 2.4, 4.8)]
        s.floor(-1, -5, 1, 5, 0)
    s.paths['walk2'] = [[6, -6], [20, -20], [36, -41], [42.5, -46], [50, -52], [60, -54]]
    with s.at(60, 1, -62):
        house(s, 14, 8, 2, 2.9, ('rubble', None), ('tiles', '#6a6a48'), 1.0, 3, 'case', '#3a2a1c', chim=0, wins='nsew', lit=False)
        for sx in (-1, 1):
            chimney(s, sx * 6, 5, 0, 6.5, ('brick', None), 1.6, 1, 0)
            for k in (-1, 1): s.m('brick'); s.cyl(sx * 6 + k * .4, 11.5, 0, .3, 1.8, 8)
    s.tree('rowan', 70, -52, 1.1); stonewall(s, [(48, -70), (48, -56)], 1.1); stonewall(s, [(-100, 26), (-75, 36)], 1.1); stonewall(s, [(-100, 14), (-70, 26)], 1.1)
    for x, z in ((-36, 38), (-40, 30), (-30, 36)): s.tree('elder', x, z, 1.3, solid=False)
    for c in ((0, -3, 8), (0, 6, 7), (6, 6.5, 5), (-3, 14, 6), (-13, -8, 6), (60, -58, 13), (-50, 42, 7), (42, -46, 7), (-54, 47, 8)): keep(s, *c)
    ok = lambda x, z: s.layer_at(x, z, 1) < .05
    woods(s, ['oak', 'ash', 'sycamore', 'beech', 'birch'], 160, (-80, -80, 90, 70), ok, 5, pad=.5)
    woods(s, ['oak', 'ash', 'sycamore', 'beech'], 220, ok=ok, mind=7, pad=1)
    woods(s, ['hawthorn', 'elder'], 40, ok=ok, mind=4, pad=0)
    undergrowth(s, 220, (-110, -100, 110, 110), ('fern', 'fern', 'bramble', 'bush'), ok)
    undergrowth(s, 40, (-105, 45, -35, 95), ('reeds',), lambda x, z: s.h(x, z) < -1)
    for i in range(5): s.effect('shaft', -6 + i * 4, 16, 2 + (i % 2) * 6, d=[-.5, -1, .3], len=19, w=1.5, i=.08, sun=1)
    # a break in the canopy lets the low sun (see SHEDSUN in the story) in under the roof of the shed
    sx, sz = math.sin(math.radians(25)), math.cos(math.radians(25))
    def gap(t):
        dx, dz = t[1] + 1, t[3] + 4.8; a = dx * sx + dz * sz
        return 12 < a < 60 and abs(dx * sz - dz * sx) < 7 and t[0] in ('oak', 'ash', 'sycamore', 'beech', 'birch', 'hawthorn', 'elder')
    gone = {(t[1], t[3]) for t in s.trees if gap(t)}
    s.trees = [t for t in s.trees if not gap(t)]; s.cols = [c for c in s.cols if not (c[0] == 1 and (c[1], c[2]) in gone)]
    horizon(s, 160)
    A(s, 'start', -52, 41, -60, 60); A(s, 'car', -54, 46, ry=-.6); A(s, 'shore', -49.5, 49.5, -60, 62); A(s, 'shore2', -48.3, 48.6, -49.5, 49.5); A(s, 'shore3', -50.3, 48, -49.5, 49.5); A(s, 'push', -52.3, 43.4, -62, 58); A(s, 'push2', -51.6, 45.2, -62, 58)
    A(s, 'lake', -62, 58, ry=-.6); A(s, 'hide', -37, 35, ry=0); A(s, 'hide2', -36, 36, ry=1); A(s, 'hide3', -38, 36.3, ry=2)
    A(s, 'clearing', -3, 8, 0, -4); A(s, 'shed', 0, -1, ry=PI); A(s, 'bed', -1, -4.8, ry=E); A(s, 'bed2', -1, -3.6, -1, -4.8); A(s, 'bed3', .6, -4.6, -1, -4.8); A(s, 'inside', 1.5, -3.5, -1, -4.8)
    A(s, 'fire', 1.5, 2.5, ry=PI); A(s, 'fire2', 1.5, 4, ry=PI); A(s, 'fire3', 3, 2.8, 1.5, 2.5); A(s, 'log', 6.4, 5, 6, 6); A(s, 'logs', 9, -6, 10, -8); A(s, 'stump', -2.6, -4.6, -3.3, -5.3)
    for i, (x, z) in enumerate(((-10, 3), (12, 3), (-4, 14), (14, -4), (-16, 6))): A(s, f'g{i}', x, z)
    A(s, 'duel', 0, 1, ry=0); A(s, 'xan', -1, 12, ry=PI); A(s, 'xan2', -.5, 9, ry=PI)
    for i in range(10): A(s, f'c{i}', -8 + (i % 5) * 2.2 + (i // 5), 16 + (i // 5) * 2.5, 0, 2)
    A(s, 'bridge', bx, bz, 60, -60, y=.3); A(s, 'door', 60, -56.5, ry=PI); A(s, 'rowan', 69, -50.5, 70, -52); A(s, 'rowan2', 70.5, -50, ry=1)
    return s
