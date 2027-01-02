"""Set pieces of the Chultan wilds, modelled in Blender.
  blender -b --python wilds.py -- [preview] [names]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo
from geo import norm, hexc
from kit import Model, export
from pack import args
from sdf import Sculpt
from trees import crown, hangers, grow, broadleaf, UP
from props import V, ring, hoop, sculpt, skull, plinth, figure, bigskull, GOLD, BONE, OAK
from landmarks import grey, sstep, sheet, rock, rope, hull, archway, labyrinth

REG = {}
def model(f): REG[f.__name__] = f; return f
OLD = '#c8bca4'


def mossy(base='#b0a898', green='#5e7a3a', k=.8, f=.25, seed=4):
    def paint(v, n):
        c = np.tile(hexc(base), (len(v), 1)) * (.82 + .2 * (geo.noise3(v * f, seed + 1)[:, None] + .5))
        g = sstep(.35, .7, n[:, 1] + geo.noise3(v * f * 1.5, seed) * .35)[:, None] * k
        return c * (1 - g) + hexc(green) * g
    return paint


def ledges(f=.2, a=1.0, seed=2, step=3.0):
    """Weathered rock broken into beds."""
    def d(p):
        y = p[:, 1] / step + geo.noise3(p * .08, seed + 5) * .4
        bed = (y % 1.0 - .5) * a * .7
        return geo.noise3(p * [f * 1.6, f * .6, f * 1.6], seed) * a + (np.abs(geo.noise3(p * f * 3, seed + 1)) - .3) * a * .5 + bed
    return d


def cranium(m, at, k=1.0, ry=0, col=BONE):
    """A cheaper skull for heaps."""
    with m(at, (0, ry, 0), k):
        m.ball((0, .1, 0), (.075, .08, .09), 'bone', col, 6); m.box((0, .035, .05), (.08, .06, .07), 'bone', col, 0)
        for g in (1, -1): m.box((g * .03, .09, .082), (.03, .03, .02), 'plain', '#15100c', 0, rot=(0, g * 15, 0))


def heap(m, at, R, n, k=2.2, seed=0):
    r = np.random.default_rng(seed); at = np.asarray(at, float)
    m.lathe([(R * .95, -.1), (R * .6, R * .35), (R * .2, R * .62), (0, R * .66)], at, 'bone', '#8a7c68', 12)
    for i in range(n):
        t = (i + .5) / n; a = i * 2.4; rr = R * math.sqrt(1 - t) * .95; y = R * .66 * (1 - (rr / R) ** 1.3) - .05
        cranium(m, at + V(math.sin(a) * rr, y, math.cos(a) * rr), k * r.uniform(.9, 1.15), math.degrees(a) + r.normal(0, 25), grey(BONE, r.uniform(.8, 1.05)))


def bone(m, a, b, r, col=BONE, seg=6):
    a, b = np.asarray(a, float), np.asarray(b, float)
    m.tube([a + (b - a) * t for t in (0, .08, .3, .7, .92, 1)], [r * 1.1, r * 1.5, r * .85, r * .8, r * 1.4, r], 'bone', col, seg)


def vertebra(m, p, d, r, col=BONE, spike=1.6):
    d = norm(d); m.tube([p - d * r * .8, p - d * r * .5, p + d * r * .5, p + d * r * .8], [r * .9, r * .7, r * .7, r * .9], 'bone', col, 6, caps=False)
    if spike: m.tube([p, p + UP * r * spike - d * r * .6], [r * .4, r * .08], 'bone', col, 4, caps=False)


def spine(m, pts, radii, n, col=BONE, spike=1.6):
    path = geo.spline(pts, n); rad = np.interp(np.linspace(0, len(radii) - 1, n), np.arange(len(radii)), radii)
    m.tube(path, rad * .45, 'bone', grey(col, .7), 6, caps=False)
    for i in range(n): vertebra(m, path[i], path[min(i + 1, n - 1)] - path[max(i - 1, 0)], rad[i], col, spike)
    return path, rad


def rubble(m, at, R, n, s=.6, mat='blocks', col=OLD, seed=0):
    r = np.random.default_rng(seed)
    for _ in range(n):
        q = s * r.uniform(.4, 1.2); p = np.asarray(at, float) + V(r.normal(0, R * .5), q * .25, r.normal(0, R * .5))
        m.box(p, (q * 1.4, q * .8, q), mat, grey(col, r.uniform(.8, 1.05)), .03, rot=tuple(r.uniform(-25, 25, 3)))


def column(m, at, h, R=.5, mat='blocks', col=OLD, broken=False, seg=12):
    x, y, z = at
    m.box((x, y + .2, z), (R * 2.6, .4, R * 2.6), mat, col, .03); m.cyl((x, y + .4, z), R * 1.2, .2, mat, col, seg, r2=R)
    if broken:
        m.cyl((x, y + .6, z), R, h - .6, mat, col, seg, r2=R * .95)
        m.cyl((x + R * .2, y + h - .1, z), R * .8, R * .9, mat, col, 7, r2=R * .3, rot=(6, 20, 12))
    else:
        m.cyl((x, y + .6, z), R, h - 1.1, mat, col, seg, r2=R * .88)
        m.cyl((x, y + h - .55, z), R * .9, .25, mat, col, seg, r2=R * 1.3); m.box((x, y + h - .15, z), (R * 2.8, .3, R * 2.8), mat, col, .03)


# ================================================================== Firefinger
@model
def firefinger(m):
    """Firefinger: a needle of rock pierced by pterafolk caves, with a beacon at its tip (y=62)."""
    r = np.random.default_rng(21); sc = Sculpt()
    axis = [V(0, -4, 0), V(.5, 14, 0), V(-.5, 30, -.5), V(1, 46, 0), V(.5, 58, 0)]; rad = [11, 7.5, 6, 4.8, 4.2]
    sc.chain(axis, rad, 2)
    for i in range(9):
        a = i * .7 + .3; d = V(math.cos(a), 0, math.sin(a)); h = r.uniform(10, 34)
        sc.limb(d * 10 - UP * 3, d * 5.5 + UP * h, r.uniform(3.5, 5), 1.6, 1.5)
    for y, a, s in ((20, 1.2, 4.5), (36, 2.3, 3.8), (47, .6, 3.2)): sc.ball((math.cos(a) * 5, y, math.sin(a) * 5), (s, 1.3, s), 1.2)
    sc.ball((.5, 59, 0), (5.6, 1.6, 5.6), 1)
    caves = [((1.5, 24, 6.5), (2.6, 3.2, 5)), ((-3.5, 40, 4.5), (2, 2.4, 4)), ((4.5, 50, 2.5), (1.6, 2, 3))]
    for c, s in caves: sc.ball(c, s, .6, sub=True)
    def paint(v, n):
        c = mossy('#b8a890', '#5a7a38', .85, .12)(v, n)
        soot = sstep(52, 60, v[:, 1] + geo.noise3(v * [.5, .1, .5], 3) * 5)[:, None] * .6
        return c * (1 - soot)
    v, t = rock(m, sc, .75, 7000, ledges(.12, 1.3, 11, 5), paint=paint, uvs=1.6)
    for c, s in caves: m.ball(V(*c) - V(0, 0, 3.2), (s[0] * .95, s[1] * .95, 1.2), 'plain', '#0a0806', 10)
    # the beacon
    top = V(.5, 60, 0)
    m.cyl(top - UP * 1.5, 3.2, 2.2, 'blocks', '#6a645c', 10, r2=2.6)
    for p in ring(8, 2.4, 0): m.box(top + p + UP * 1.4, (.7, 1.6, .7), 'blocks', '#5a544c', .05, rot=(0, math.degrees(math.atan2(p[0], p[2])), 0), taper=(.5, .5))
    m.lathe([(0, 0), (1.2, .2), (2.3, 1.1), (2.5, 1.6), (2.2, 1.6), (0, .8)], top + UP * .6, 'rust', '#8a8078', 14)
    m.ball(top + UP * 2.0, (2.1, .7, 2.1), 'glow', '#ff7a20', 12)
    # ladders and scaffolds lashed to the face
    def face(x, y):
        near = v[(np.abs(v[:, 0] - x) < 1.2) & (np.abs(v[:, 1] - y) < 1.2)]
        return near[:, 2].max() if len(near) else 5
    for x, y0, y1 in ((-1.5, 0, 20), (3.5, 22, 36), (-.5, 38, 47)):
        ys = np.linspace(y0, y1, 8); zs = np.maximum.accumulate([face(x, y) for y in ys[::-1]])[::-1] + .5
        for g in (-.45, .45): m.tube([(x + g, y, z) for y, z in zip(ys, zs)], .07, 'darkwood', seg=4)
        for y in np.arange(y0 + .4, y1, .7): z = np.interp(y, ys, zs); m.tube([(x - .45, y, z), (x + .45, y, z)], .05, 'wood', OAK, 4, caps=False)
    for x, y in ((1.5, 21), (-3.5, 37.6)):
        z = face(x, y - 1.5) + .6
        m.box((x, y, z), (5, .25, 3.4), 'planks', '#c0a890', .03)
        for g in (-1, 1):
            m.tube([(x + g * 2.2, y - .1, z + 1.5), (x + g * 2.2, y - 4, z - 2)], .12, 'darkwood', seg=5); m.cyl((x + g * 2.3, y, z + 1.5), .1, 3.2, 'darkwood', seg=5)
            m.tube([(x + g * 2.3, y + 3.2, z + 1.5), (x + g * 2.6, y + 4.2, z + 1.6)], [.1, .01], 'bone', BONE, 4)
        m.drape((x, y + 1.6, z + 1.6), 1.2, 2.2, 'cloth2', '#7a4a30', 3, .06)
        cranium(m, (x + 2.3, y + 2.6, z + 1.7), 3)
    for i in range(14):
        a = i * 2.4; y = r.uniform(4, 50); rr = np.interp(y, [p[1] for p in axis], rad)
        p = V(math.cos(a) * rr * 1.05, y, math.sin(a) * rr * 1.05)
        if i % 2: crown(m, p, (2.4, 1.4, 2.4), 'spray' if i % 4 == 1 else 'fern', 12, 2.6, i)
        else: hangers(m, [p + V(0, 0, .6), p + V(1.5, -1, .4)], i, 6)
    m.bake = dict(ground=False, rays=5, dist=6)


# ================================================================== the gorges
@model
def gorgebridge(m):
    """The ancient bridge of Ataaz Muhahah. Spans 64 m along x, deck at y=16."""
    r = np.random.default_rng(31); H, D = 16, 5
    m.box((0, H - .7, 0), (70, 1.4, D), 'mossy', '#ffffff', .06)
    m.box((0, H + .05, 0), (70, .2, D + .5), 'slabs', OLD, .04)
    for g in (-1, 1): m.box((0, H - 1.6, g * (D / 2 + .05)), (70, .5, .3), 'carved', '#e0d8c8', .04)
    spans = [(-24, 6), (-8, 7), (8, 7), (24, 6)]
    for cx, R in spans:
        spring = H - 2.6 - R
        n = 13
        for i in range(n):
            a = math.pi * (i + .5) / n; key = i == n // 2
            m.box((cx + math.cos(a) * (R + .5), spring + math.sin(a) * (R + .5), 0), (math.pi * (R + .5) / n * .97, 1.0 + key * .4, D + .3 + key * .3), 'blocks', grey(OLD, r.uniform(.85, 1.05)), 0, rot=(0, 0, math.degrees(a) - 90))
        A = np.linspace(0, math.pi, 13)
        poly = [(cx + math.cos(a) * (R + .9), spring + math.sin(a) * (R + .9)) for a in A] + [(cx - R - .9, H - 1.3), (cx + R + .9, H - 1.3)]
        m.prism(poly, D - .1, 'mossy', '#f0f0e8')
        for g in (-1, 1): m.box((cx + g * (R + .5), spring / 2 - 2, 0), (1.0, spring + 4, D + .3), 'blocks', OLD, .04)
    for x, w in ((0, 2.4), (-16.5, 2.4), (16.5, 2.4), (-33, 6), (33, 6)):
        m.box((x, 6, 0), (w, 20, D), 'mossy', '#ffffff', .06)
        m.box((x, 1, 0), (w + 2.2, 10, D + 2.4), 'blocks', '#b0a690', .08, taper=(.7, .75))
        m.box((x, H - 9.5, 0), (w + 1.6, .6, D + .9), 'blocks', OLD, .05)
    # parapet, broken in places
    for g in (-1, 1):
        for i in range(24):
            x = -34.5 + i * 3
            if r.random() < .22 and abs(x) > 4: continue
            m.box((x, H + .6, g * (D / 2 - .1)), (2.95, .9, .45), 'blocks', grey(OLD, r.uniform(.85, 1.05)), 0)
            m.box((x, H + 1.12, g * (D / 2 - .1)), (3.0, .16, .65), 'blocks', OLD, 0)
            if i % 4 == 0: m.box((x, H + .9, g * (D / 2 - .1)), (.8, 1.7, .8), 'blocks', OLD, .04); m.box((x, H + 2.0, g * (D / 2 - .1)), (.7, .5, .7), 'blocks', OLD, .03, taper=(.3, .3))
    # the shrine midway
    m.box((0, H + .5, -1.2), (4.4, .8, 2.2), 'blocks', OLD, .05); m.box((0, H + 3.6, -2.1), (4, 5.6, .6), 'temple', '#ffffff', .05)
    archway(m, 2.4, 4.2, .4, at=(0, H + .9, -1.8), col=OLD, fill='#2a2620')
    m.box((0, H + 6.6, -1.6), (5, .6, 2.2), 'carved', '#ffffff', .05); m.box((0, H + 7.4, -1.6), (3.6, 1, 1.6), 'blocks', OLD, .05, taper=(.6, .7))
    sc = Sculpt(); figure(sc, 1.9, 'spear', (0, H + .9, -1.1)); sculpt(m, sc, .07, 1800, 'blocks', '#b8b0a0')
    m.tube([(-.76, H + .9, -.62), (-.76, H + 5.4, -.62)], .06, 'blocks', '#b8b0a0', 5)
    labyrinth(m, (0, H - 3.2, D / 2 + .5), 1.5, 'bronze', '#ffffff', t=.07)
    m.box((0, H - 3.2, D / 2 + .2), (3.8, 3.8, .6), 'blocks', OLD, .05)
    for g in (-1, 1):  # gate towers
        m.box((g * 29, H + 4, 0), (4, 8, D + 2), 'temple', '#ffffff', .08, taper=(.85, .85)); m.box((g * 29, H + 8.3, 0), (4.4, .7, D + 2), 'carved', '#ffffff', .05)
        m.box((g * 29, H + 9.4, 0), (3, 1.6, 4), 'blocks', OLD, .05, taper=(.5, .6))
        archway(m, 1.4, 3, .3, at=(g * 29, H + 3, (D + 2) / 2 * .93), col=OLD)
    hangers(m, [(x, H - 1.5, D / 2 + .4) for x in np.arange(-28, 29, 2.3) if abs(x) > 3 and r.random() < .8], 5, 5.5)
    hangers(m, [(x, H + 1, D / 2 + .5) for x in (-20, -11, 13, 19)], 6, 4)
    for i, x in enumerate((-22, -13, 12, 21, -29, 29)): crown(m, (x, H + (10 if abs(x) == 29 else 1), 0), (2.5, 1.2, 2.4), 'spray' if i % 2 else 'spray2', 16, 2.6, i)
    for x in (-9, 7, 11): m.tube([(x, H - 4, 2.6), (x + .5, 6, 3), (x - .3, -1, 3.2)], .08, 'bark', '#a0a080', 4, n=8, caps=False)
    m.bake = dict(ground=False, rays=5, dist=5)


def cliffwall(m, seed, base, green, mat='cragrock', k=.8):
    r = np.random.default_rng(seed); sc = Sculpt()
    for i in range(7):
        x = -15 + i * 5 + r.normal(0, 1); h = r.uniform(22, 34)
        sc.limb((x, -4, -2), (x + r.normal(0, 1.5), h, -4), r.uniform(5, 6.5), r.uniform(3, 4.5), 2)
    for i in range(6): sc.ball((r.uniform(-14, 14), r.uniform(4, 24), 1.5), (r.uniform(3, 5), r.uniform(1.2, 2.5), 3), 1)
    v, t = rock(m, sc, .8, 3200, ledges(.14, 1.4, seed, 4), mat, paint=mossy(base, green, k, .15, seed), uvs=1.5)
    return v


@model
def gorgecliff(m):
    """A stretch of jungle gorge wall, 36 m wide, facing +z."""
    v = cliffwall(m, 41, '#a8a090', '#56763a'); r = np.random.default_rng(2)
    hi = v[v[:, 1] > 20]
    for i in range(6):
        p = hi[r.integers(len(hi))]; crown(m, p + UP, (4, 2.2, 3.5), 'spray' if i % 2 else 'spray2', 18, 3.6, i)
    front = v[(v[:, 2] > 2) & (v[:, 1] > 6)]
    hangers(m, [front[r.integers(len(front))] + V(0, 0, .5) for _ in range(12)], 3, 6)
    for i in range(5): crown(m, front[r.integers(len(front))], (1.8, 1, 1.4), 'fern', 8, 2.2, 10 + i)
    m.bake = dict(ground=False, rays=4, dist=6)


@model
def coralcliff(m):
    """A cliff of fossil reef."""
    v = cliffwall(m, 43, '#e8d0b8', '#d8b8a0', 'cragrock', .6); r = np.random.default_rng(3)
    front = v[(v[:, 2] > 1.5) & (v[:, 1] > 2) & (v[:, 1] < 20)]
    for i in range(12):
        p = front[r.integers(len(front))]; s = r.uniform(1, 2.4)
        m.ball(p, (s, s * .7, s), 'coral', ['#f0d0b8', '#e8b8a8', '#d8c8b0'][i % 3], 9, bump=.25, seed=i)
    m.bake = dict(ground=False, rays=4, dist=6)


@model
def maskguard(m):
    """A stone warrior in a war mask, a maze carved at its feet."""
    plinth(m, 2.0, .9, 'mossy', '#ffffff'); sc = Sculpt(); f = figure(sc, 1.6, 'spear', (0, .9, 0))
    sc.ball(f(0, 1.3, .03), V(.25, .22, .17) * 1.6, .05)
    for g in (-1, 1): sc.ball(f(g * .27, 1.45, 0), V(.12, .08, .13) * 1.6, .04)
    sculpt(m, sc, .035, 2600, 'blocks', '#c0b8a4')
    c = f(0, 1.66, .13)
    m.ball(c, (.17, .24, .08), 'bronze', '#ffffff', 12); m.box(c + V(0, .06, .06), (.3, .04, .06), 'gold', GOLD, .01)
    m.box(c + V(0, -.02, .08), (.04, .12, .05), 'gold', GOLD, .01); m.box(c + V(0, -.13, .06), (.14, .04, .04), 'plain', '#100c08', 0)
    for g in (-1, 1): m.ball(c + V(g * .07, .01, .075), .03, 'crystal', '#60ffc0', 6)
    for i in range(7): a = (i - 3) * .3; m.tube([c + V(math.sin(a) * .15, .15 + math.cos(a) * .05, -.05), c + V(math.sin(a) * .5, .15 + math.cos(a) * .45, -.1)], [.05, .01], 'blocks', '#b0a890', 4)
    m.tube([f(-.4, -.05, .25), f(-.4, 2.4, .25)], .045, 'blocks', '#b8b0a0', 6); m.cyl(f(-.4, 2.4, .25), .1, .55, 'bronze', seg=4, r2=0)
    with m((0, .02, 1.75), (-90, 0, 0)): labyrinth(m, (0, 0, 0), .8, 'bronze', '#ffffff', 'slabs', .03)
    # the one who came before
    with m((1.35, 0, .6), (0, 30, 0)):
        skull(m, (0, .02, 0), 1.3, 40)
        for i in range(5): m.tube([(-.15, .03, .3 + i * .07), (0, .16, .3 + i * .07), (.15, .03, .3 + i * .07)], .015, 'bone', BONE, 4, n=6)
        bone(m, V(0, .05, .2), V(0, .05, .8), .025); bone(m, V(.1, .04, .8), V(.2, .04, 1.5), .03); bone(m, V(-.1, .04, .8), V(-.3, .04, 1.4), .03); bone(m, V(.15, .04, .3), V(.5, .04, .6), .022)
    hangers(m, [(.4, 3.2, .1), (-.3, 2.6, .25)], 2, 1.4)


@model
def seabones(m):
    """The skeleton of a plesiosaur half out of the rock. Runs along x, head at +x."""
    col = '#d8c8a8'
    path, rad = spine(m, [(-11, .5, -2), (-6, 2.2, -1), (0, 3.2, 0), (4, 3.0, .5), (7, 4.5, 1.5), (9, 7.5, 2.5), (11.5, 8.5, 3.5)], [.15, .4, .55, .5, .35, .28, .25], 40, col, 1.4)
    for i in range(9, 22, 1):
        p = path[i]; d = norm(path[i + 1] - path[i - 1]); s = norm(np.cross(d, UP)); w = 3.2 * math.sin((i - 7) / 16 * math.pi) + .5
        for g in (-1, 1):
            if (i * 7 + g) % 9 == 0: continue
            m.tube([p, p + s * g * w * .7 + UP * .1, p + s * g * w - UP * 1.8 - d * .3, p + s * g * w * .6 - UP * 3.2 - d * .6], [.16, .15, .12, .06], 'bone', col, 5, n=9)
    for i in (11, 20):
        p = path[i]; d = norm(path[i + 1] - path[i - 1]); s = norm(np.cross(d, UP))
        for g in (-1, 1):
            a = p + s * g * 1.5 - UP * 2.4; b = a + s * g * 2 - UP * .6 - d * .8; bone(m, a, b, .25, col)
            for j in range(5):
                e = b + s * g * (3.5 - abs(j - 2) * .5) - d * (j * .45 + .6) - UP * .5
                m.tube([b, (b + e) / 2, e], [.1, .08, .03], 'bone', col, 4)
    with m(path[-1], (0, 60, 0)):
        with m((0, 0, 0), (25, -20, 0)):
            sc = Sculpt(); sc.ball((0, 0, .6), (.6, .45, .8), .2); sc.limb((0, -.05, 1), (0, -.2, 3.2), .45, .16, .2)
            for g in (-1, 1): sc.ball((g * .45, .15, .9), .24, .05, sub=True)
            sculpt(m, sc, .07, 1200, 'bone', col)
            for g in (-1, 1):
                m.tube([(g * .45, -.3, .3), (g * .35, -1.1, 1.6), (g * .05, -1.5, 3.0)], [.12, .1, .08], 'bone', col, 5, n=8)
                for j in range(8): z = 1.2 + j * .26; w = .36 - j * .03; m.tube([(g * w, -.3, z), (g * w * 1.1, -.65, z + .05)], [.05, .005], 'bone', '#f0e8d8', 4, caps=False)
    m.bake = dict(ground=False, rays=5, dist=2)


@model
def ammonite(m):
    """A coiled fossil shell standing in the xy plane."""
    A = np.linspace(0, 5.2 * math.pi, 60); R = .12 * np.exp(A * .17)
    pts = np.stack([np.cos(A) * R, np.sin(A) * R, np.zeros_like(A)], 1); rad = R * .62 * (1 + .05 * np.sin(A * 12))
    m.tube(pts, rad, 'cragrock', '#e8d8c0', 10, flat=.7, up=(0, 0, 1)); m.bake = dict(ground=False, rays=4)


# ================================================================== Needle's Bones
@model
def dragonbones(m):
    """The skeleton of the green dragon Ormalagos. Body along x, skull at +x turned toward +z."""
    col = '#cfc6a8'; r = np.random.default_rng(51)
    pts = [(-17, -.5, 4), (-14, .8, -1), (-9, 3.5, -2.5), (-4, 7.2, -1.5), (2, 8.2, 0), (6, 7.0, 1), (9, 5.5, 2.5), (11, 3.2, 5), (11.5, 1.8, 7)]
    path, rad = spine(m, pts, [.12, .3, .5, .7, .75, .65, .5, .45, .4], 52, col, 2.0)
    for i in range(17, 33):
        p = path[i]; d = norm(path[i + 1] - path[i - 1]); s = norm(np.cross(d, UP)); u = (i - 16) / 18
        w = 4.6 * math.sin(u * math.pi) ** .7 + .8; h = p[1] + 1
        for g in (-1, 1):
            rib = [p, p + s * g * w * .55 + UP * .5, p + s * g * w - UP * h * .25 - d * .4, p + s * g * w * .95 - UP * h * .65 - d * 1.0, p + s * g * w * .55 - UP * h - d * 1.4]
            rr = [.34, .32, .27, .2, .09]
            if r.random() < .15: rib, rr = rib[:3], rr[:3]
            m.tube(rib, rr, 'bone', grey(col, r.uniform(.85, 1.05)), 6, n=10)
    for i, L in ((19, 1.0), (31, .9)):
        p = path[i]; d = norm(path[i + 1] - path[i - 1]); s = norm(np.cross(d, UP))
        for g in (-1, 1):
            a = p + s * g * 2.2 - UP * 1.5; b = a + s * g * 3.5 - UP * 2.5 + d * (1.5 if i < 25 else -1.5); c = V(b[0], -.5, b[2]) + s * g * 1 + d * 1.5
            m.ball(a, (1.2, 1.4, .5), 'bone', col, 8, rot=(0, math.degrees(math.atan2(-d[2], d[0])), 20)); bone(m, a, b, .4 * L, col, 8); bone(m, b, c, .32 * L, col, 8)
            for j in range(3): e = c + s * g * 1.2 + d * (j - .5) * 1.2 + UP * .6; m.tube([c + UP * .5, e, e + s * g * .6 - UP * .4], [.2, .15, .02], 'bone', col, 5)
    # wings: one raised and broken, one fallen
    p = path[31]; d = norm(path[32] - path[30]); s = norm(np.cross(d, UP))
    a = p + s * -2.5 + UP * .3; b = a - s * 3 + UP * 4 - d * 3; c = b - s * 1.5 + UP * 3.5 + d * 4
    bone(m, a, b, .42, col, 8); bone(m, b, c, .34, col, 8)
    for j in range(4):
        L = (13 - j * 2.2) * (1 if j != 2 else .6); e = norm(-s * .25 - d * 1 + UP * (.25 - j * .3))
        m.tube([c, c + e * L * .5 + UP * 1.0, c + e * L - UP * .5], [.26, .18, .05], 'bone', col, 5, n=8)
    with m(path[-1] + V(.3, -2.2, 1.0), (0, -20, 8), 2.3): bigskull(m)
    for i in range(5): hangers(m, [path[18 + i * 3] + V(0, 0, 2.5)], i, 3.5, (.8, .9, .7))
    crown(m, path[24] + UP * .5, (2.5, .6, 1.2), 'fern', 12, 1.8, 3)
    m.bake = dict(ground=False, rays=5, dist=3)


@model
def rockpool(m):
    """A ring of wet stones around dark water."""
    r = np.random.default_rng(8)
    for i in range(16):
        a = i / 16 * 6.283; s = r.uniform(.3, .55); m.ball((math.cos(a) * 1.9, s * .25, math.sin(a) * 1.9), (s * 1.2, s * .7, s), 'cragrock', grey('#8a9080', r.uniform(.8, 1.1)), 9, rot=(0, i * 40, 0), bump=.25, seed=i)
    m.cyl((0, 0, 0), 1.85, .12, 'glass', '#1e4a44', 24)
    crown(m, (1.6, .5, -1.2), (.7, .4, .6), 'fern', 6, 1.0, 2)


# ================================================================== Mbala
@model
def skullgate(m):
    """The gate of Mbala, heaped with skulls."""
    r = np.random.default_rng(61)
    for g in (-1, 1):
        m.tube([(g * 3, -.5, 0), (g * 3.1, 3, 0), (g * 2.8, 6.5, .1)], [.5, .42, .35], 'bark', '#a89880', 8)
        m.tube([(g * 2.8, 6.3, .1), (g * 3.6, 7.6, .1), (g * 4.6, 8.0, .2)], [.3, .18, .02], 'bone', BONE, 6, n=8)
        heap(m, (g * 4.4, 0, .8), 3.0, 44, 3.8, 3 + g); heap(m, (g * 8.5, 0, 0), 2.0, 18, 3.4, 7 + g)
        for i in range(12):
            x = g * (5 + i * .75); h = r.uniform(2.6, 4) * (1 - i * .03)
            if r.random() < .15: continue
            m.cyl((x, -.3, -.8), .3, h, 'palmbark', grey('#b0a088', r.uniform(.7, 1)), 6, rot=(r.normal(0, 4), 0, r.normal(0, 5))); m.cyl((x, h - .3, -.8), .3, .6, 'wood', '#8a7058', 6, r2=0)
            if i % 3 == 1: cranium(m, (x, h + .1, -.8), 2.6, r.normal(0, 20))
        m.box((g * 9, 2, -.45), (9, .2, .2), 'darkwood', '#c0b0a0')
    m.tube([(-4.5, 5.4, .3), (0, 5.8, .4), (4.5, 5.4, .3)], .35, 'bark', '#a89880', 8, n=8)
    m.tube([(-3.6, 6.3, .2), (0, 6.9, .3), (3.6, 6.3, .2)], .22, 'bark', '#988870', 6, n=8)
    for i in range(13): cranium(m, (-3.9 + i * .65, 5.7 + .4 * (1 - ((i - 6) / 6) ** 2), .5), 2.6, r.normal(0, 10))
    for i in range(7):
        x = -2.1 + i * .7; L = r.uniform(.5, 1.6); rope(m, (x, 5.5, .5), (x, 5.5 - L, .5), r=.02); cranium(m, (x, 5.1 - L, .5), 2.2)
    with m((0, 6.6, .2), (0, 0, 0), .8): bigskull(m)
    m.bake = dict(rays=5, dist=2)


@model
def ruinhut(m):
    """An abandoned hut with its roof fallen in."""
    r = np.random.default_rng(62)
    a, y = np.meshgrid(np.linspace(.35, 5.93, 30), np.linspace(0, 1, 6), indexing='ij')
    top = 1.2 + 1.3 * np.clip(.5 + np.sin(a * 1.3 + 1) * .6 + np.sin(a * 7) * .15, 0, 1)
    P = np.stack([np.sin(a) * 2.3, y * top, np.cos(a) * 2.3], -1)
    sheet(m, P, 'clay', '#c8a888', uv=np.stack([a * 2.3, y * top], -1), out=(0, 1, 0), both=True)
    for i in range(12):
        b = i / 12 * 6.283; p = V(math.sin(b) * 2.9, 1.9, math.cos(b) * 2.9)
        e = V(0, 4.6, 0) if i % 4 else V(math.sin(b) * .8, .3, math.cos(b) * .8)
        if i % 5 == 2: e = p + (e - p) * .5
        m.tube([p, e], .07, 'darkwood', seg=4)
    a, t = np.meshgrid(np.linspace(1.5, 4.6, 16), np.linspace(0, 1, 6), indexing='ij'); R = 3.1 * (1 - t) + .1
    P = np.stack([np.sin(a) * R, 2.0 + t * 2.7 - np.sin(t * 3.14) * .3, np.cos(a) * R], -1)
    sheet(m, P, 'thatch', '#b8a888', uv=np.stack([a * 2, t * 4], -1), out=(0, 1, 0), both=True, keep=lambda c: geo.noise3(c * .9, 3) > -.35)
    for i in range(6): b = i * 1.05 + .5; m.cyl((math.sin(b) * 2.35, 0, math.cos(b) * 2.35), .09, r.uniform(1.2, 2.6), 'darkwood', seg=5)
    m.box((.6, .3, 1.2), (2.2, .15, 1.6), 'thatch', '#a89878', 0, rot=(12, 30, 8))
    for i in range(8): b = r.uniform(0, 6.28); m.ball((math.sin(b) * 2.7, .1, math.cos(b) * 2.7), (.3, .18, .25), 'clay', '#b89878', 6, bump=.2, seed=i)


@model
def haghut(m):
    """Nanny Pu'pu's hut, hung with charms."""
    r = np.random.default_rng(63)
    m.lathe([(2.7, -.2), (2.6, 1.5), (2.4, 2.8)], (0, 0, 0), 'clay', '#a89880', 18, mod=lambda A, R, Y: (R * (1 + .04 * np.sin(A * 5 + Y)), Y))
    m.lathe([(3.8, 2.2), (3.6, 2.6), (2.2, 4.2), (1.0, 5.8), (.2, 7.2)], (0, 0, 0), 'thatch', '#a89a80', 20, mod=lambda A, R, Y: (R * (1 + .06 * np.sin(A * 7) + .03 * np.sin(A * 13)), Y + .15 * np.sin(A * 3)))
    m.lathe([(0, 2.8), (3.75, 2.2)], (0, 0, 0), 'thatch', '#605040', 20)
    m.box((0, 1.1, 2.6), (1.3, 2.2, .3), 'plain', '#0c0a08', 0); m.drape((-.35, 1.2, 2.8), .7, 2.0, 'cloth2', '#5a3a4a', 3, .05)
    for g in (-1, 1): m.tube([(g * .8, 0, 2.75), (g * .85, 1.3, 2.8), (g * .75, 2.5, 2.7)], .1, 'bark', '#a09080', 5)
    m.tube([(0, 6.8, 0), (.3, 8, 0), (.1, 8.8, .2)], [.12, .08, .03], 'bark', '#a09080', 5)
    cranium(m, (0, 2.35, 3.0), 3.4)
    for i in range(16):
        a = i / 16 * 6.283; p = V(math.sin(a) * 3.4, 2.4, math.cos(a) * 3.4); L = r.uniform(.4, 1.1); q = p - UP * L
        if abs(math.sin(a)) < .3 and math.cos(a) > 0: continue
        rope(m, p, q, r=.012)
        if i % 4 == 0: cranium(m, q - UP * .25, 1.6, math.degrees(a))
        elif i % 4 == 1: m.ball(q, (.08, .12, .08), 'glow', '#50c060', 6)
        else: bone(m, q - V(.12, 0, 0), q + V(.12, -.2, 0), .025, seg=4)
    for i, x in enumerate((-2.2, 2.3, 2.8)): m.lathe([(0, 0), (.25, 0), (.4, .4), (.25, .75), (.3, .85)], (x, 0, 2.4 - i * .3), 'clay', '#b08868', 10)
    m.bake = dict(rays=6)


# ================================================================== Hvalspyd
@model
def longship(m):
    """Hvalspyd, the frost giants' longship. Runs along x, prow at +x, waterline at y=0."""
    r = np.random.default_rng(71); L, W = 44, 5.5
    P, width, lift = hull(L, W, 3.0, 40, 17, 5.5, .05, 2.6)
    Q = np.stack([-P[..., 2], P[..., 1], P[..., 0]], -1)
    uv = np.stack([P[..., 2], np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1)], -1)
    k = np.tile(np.arange(17), 40); cols = np.tile(hexc('#b8a898'), (len(k), 1)) * (.8 + .2 * (k % 2))[:, None]
    sheet(m, Q, 'planks', uv=uv * .7, out=(0, 1, 0), cols=cols)
    v, t, _ = geo.grid(Q * [.995, 1, .95] + [0, .1, 0]); t = geo.outward(v, t, (0, 1, 0))[:, ::-1]; m.raw((v, t, uv.reshape(-1, 2) / 2), 'planks', '#807060', uv='keep')
    for s in (0, -1): m.tube(Q[:, s], .25, 'darkwood', seg=6); m.tube(Q[:, s] + [0, .2, 0], [.12] * 40, 'plain', '#e8f0f8', 4)
    for j in (3, 5, 11, 13): m.tube(Q[3:-3, j] * [1, 1, 1.02], .08, 'darkwood', seg=4)
    z = np.linspace(-19, 19, 20); u = np.linspace(-1, 1, 3); Z, U = np.meshgrid(z, u, indexing='ij')
    sheet(m, np.stack([-Z, 1.2 + lift(Z) * .6 + 0 * U, U * width(Z) * .95], -1), 'planks', '#c8c0b8', uv=np.stack([Z, U * W], -1), out=(0, -5, 0))
    # prow and stern
    for g in (-1, 1):
        e = V(g * L / 2, 8, 0); pts = [e - V(g * 1.5, 3, 0), e + V(g * 1.5, 2, 0), e + V(g * 1.8, 6, 0), e + V(g * .2, 8.5, 0)]
        m.tube(pts, [.8, .7, .55, .45], 'darkwood', seg=8, n=12)
        if g > 0:
            with m(pts[-1] - UP, (0, 90, 0), 1.5): bigskull(m)
        else:
            A = np.linspace(0, 9, 20); R = 1.8 * np.exp(-A * .25); m.tube([pts[-1] + V(-math.sin(a) * q, 1.8 - math.cos(a) * q, 0) for a, q in zip(A, R)], np.linspace(.45, .1, 20), 'darkwood', seg=6)
    for i in range(15):  # shields and oars
        x = -14 + i * 2; w = float(width(-x)); y = 2.6 + float(lift(-x))
        for g in (-1, 1):
            c = V(x, y - .2, g * (w + .1)); m.cyl(c, 1.05, .15, 'wood', ['#8a3a30', '#c8c0b0', '#3a5a7a'][i % 3], 12, rot=(g * 90, 0, 0))
            m.cyl(c - V(0, 0, g * .02), 1.12, .1, 'steel', '#8a9098', 12, rot=(g * 90, 0, 0)); m.ball(c + V(0, 0, g * .2), .25, 'steel', '#a0a8b0', 6)
            if i % 2: m.tube([c - V(0, 1, 0), c + V(-1.5, -3.5, g * 7)], .12, 'wood', '#a08870', 5)
            for _ in range(1): q = c + V(r.uniform(-1, 1), -.6, 0); m.tube([q, q - UP * r.uniform(.6, 1.8)], [.1, .005], 'crystal', '#a0c8e8', 4, caps=False)
    # mast and the sail of dragon wing
    m.cyl((0, 1, 0), .6, 27, 'wood', '#907860', 10, r2=.35)
    with m((0, 0, 0), (0, 55, 0)):
        m.tube([(-11, 25, .8), (0, 25.5, .8), (11, 25, .8)], [.2, .35, .2], 'wood', '#907860', 8)
        u, w = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(0, 1, 14), indexing='ij')
        scal = .88 + .12 * np.abs(np.cos(u * math.pi * 3))
        b = (1 - u ** 2) ** .7 * np.sin(w * math.pi * .9) * 3
        S = np.stack([u * (10 + 1.5 * w), 25 - w * 17 * scal, .9 + b], -1)
        c = np.tile(hexc('#e8f0f8'), (u.size, 1)) * (.85 + .15 * np.cos(u.ravel() * 18.85))[:, None]
        sheet(m, S, 'cloth2', uv=np.stack([u * 10, w * 17], -1), cols=c)
        for i in range(0, 25, 4): m.tube(S[i], np.linspace(.22, .06, 14), 'bone', '#e0e8f0', 5)
        for g, e in ((-1, S[0, -1]), (1, S[-1, -1])): rope(m, e, (g * 4, 4, -6), r=.08)
    rope(m, (0, 27, 0), (22, 9, 0), r=.08, col='#5a5048'); rope(m, (0, 27, 0), (-22, 9, 0), r=.08, col='#5a5048')
    for g in (-1, 1):
        for x in (-4, 0, 4): rope(m, (0, 24, 0), (x, 3, g * 5.4), r=.07, col='#5a5048')
    m.bake = dict(ground=False, rays=5, dist=5)


@model
def iceshards(m):
    """Rime-crusted spikes of ice."""
    r = np.random.default_rng(72)
    for i in range(9):
        h = r.uniform(.8, 2.2) if i else 3.2; a = i * 2.4; d = .5 * (i > 0)
        with m((math.cos(a) * d, -.2, math.sin(a) * d), (math.sin(a) * 28 * (i > 0), i * 30, -math.cos(a) * 28 * (i > 0))):
            v, t, u = geo.lathe([(h * .16, 0), (h * .13, h * .6), (0, h)], 5); m.raw((v, t, u), 'wax', '#90b0d0', smooth=False)
    m.ball((0, 0, 0), (1.3, .35, 1.2), 'wax', '#b0c0d0', 10, bump=.2)


# ================================================================== ruins
@model
def mezrotemple(m):
    """A drowned temple of Mezro. Faces +z, floor at y=2."""
    r = np.random.default_rng(81)
    for i in range(4): m.box((0, -1 + i * .75 + .4, 0), (26 - i * 1.6, .8 if i else 3, 18 - i * 1.6), 'mossy', '#ffffff', .06)
    m.box((0, 2.3, 0), (21, .4, 13), 'slabs', OLD, .04)
    for i in range(8): m.box((0, i * .3 - .2, 10.5 - i * .5), (8, .6, .55), 'blocks', OLD, .03)
    y = 2.5
    xs = np.linspace(-9, 9, 7)
    for i, x in enumerate(xs):
        for z in (5.2, -5.2):
            br = (i, z) in ((0, 5.2), (1, 5.2), (5, 5.2), (6, -5.2), (2, -5.2))
            column(m, (x, y, z), r.uniform(1.5, 5) if br else 8, .6, broken=br)
    for x in (-9, 9):
        for z in (-1.8, 1.8): column(m, (x, y, z), 8 if x > 0 else 3, .6, broken=x < 0)
    m.box((1.5, y + 8.5, 5.2), (9.6, 1, 1.8), 'carved', '#ffffff', .05); m.box((1.5, y + 9.2, 5.2), (10.2, .4, 2.3), 'blocks', OLD, .05)
    m.box((9, y + 8.5, 0), (1.8, 1, 12), 'carved', '#ffffff', .05); m.box((3, y + 8.5, -5.2), (13, 1, 1.8), 'carved', '#ffffff', .05)
    m.prism([(-3.3, 0), (6.3, 0), (6.3, .2), (1.5, 3.6), (-1.5, 1.6), (-2, 1.9)], 1.4, 'temple', '#ffffff', (0, y + 9.4, 5.2))
    labyrinth(m, (1.5, y + 10.7, 5.95), 1.0, 'gold', GOLD)
    # the sanctum
    m.box((1.5, y + 3.5, -2.5), (10, 7, 1), 'temple', '#ffffff', .06); m.box((6, y + 3.5, 0), (1, 7, 5), 'temple', '#ffffff', .06); m.box((-3, y + 1.8, -.5), (1, 3.6, 4), 'temple', '#ffffff', .06)
    for g in (-1, 1): m.box((1.5 + g * 3.4, y + 3.5, 2.2), (3.2, 7, 1), 'temple', '#ffffff', .06)
    m.box((1.5, y + 6.2, 2.2), (3.8, 1.6, 1), 'carved', '#ffffff', .05); m.box((1.5, y + 2.7, -1.9), (4, 5.4, .2), 'plain', '#14110c', 0)
    for i in range(6): m.cyl((-8 + r.uniform(-3, 3), y + .5 if i < 3 else .3, 7 + r.uniform(0, 5)), .58, 1.3, 'blocks', OLD, 12, rot=(90, r.uniform(0, 180), 0))
    rubble(m, (-7, y, 2), 4, 14, .8); rubble(m, (8, 0, 10), 3, 8, .8, seed=2)
    with m((-6, y - .3, -1)): broadleaf(m, 13, 6, 'spray', 8, n=110, size=2.8, bark='#d0c8b8', fork=.45, girth=.05)
    for i in range(7):
        a = i * .9; d = V(math.cos(a), 0, math.sin(a)); b = V(-6, y, -1)
        m.tube([b + UP * 2, b + d * 2 + UP * .5, b + d * 5, b + d * 7 - UP * 2.5], [.5, .4, .25, .1], 'bark', '#c0b8a8', 6, n=8)
    hangers(m, [(x, y + 9, 6.4) for x in (-2.5, 0, 4, 6)] + [(10, y + 8.5, z) for z in (-4, 0, 3)], 4, 5)
    for i, p in enumerate(((4, y + 9.6, 5), (9, y + 9.3, -2), (-3, y + 3.8, 0), (10, 1.5, 8))): crown(m, p, (1.8, .9, 1.4), 'spray2', 12, 2, i)
    m.bake = dict(rays=5, dist=4)


@model
def sunkendome(m):
    """A gilded dome of Hisari sinking into the earth."""
    r = np.random.default_rng(82)
    with m((0, -2.5, 0), (9, 0, -11)):
        m.cyl((0, -2, 0), 6.5, 7, 'temple', '#d0d8c0', 24)
        for i, p in enumerate(ring(14, 7.6, 0)):
            if i in (3, 4): continue
            m.cyl(p - UP * 2, .4, 7, 'blocks', '#b8b8a0', 10); m.box(p + UP * 5, (1.1, .4, 1.1), 'blocks', '#b8b8a0', .03)
        m.cyl((0, 5.1, 0), 8.3, .9, 'carved', '#e0e0d0', 28); m.cyl((0, 6, 0), 6.8, 1.6, 'blocks', '#b8b8a0', 28)
        a, e = np.meshgrid(np.linspace(0, 6.2832, 49), np.linspace(0, 1.5, 14), indexing='ij')
        R = 6.6 * (1 + .025 * np.cos(a * 16)); P = np.stack([np.sin(a) * np.cos(e) * R, 7.6 + np.sin(e) * 7.4, np.cos(a) * np.cos(e) * R], -1)
        keep = lambda c: np.linalg.norm(c - [3.5, 11.5, 3.5], axis=1) > 2.6 + geo.noise3(c * .8, 5) * 1.5
        g = sstep(-.1, .5, geo.noise3(P.reshape(-1, 3) * .35, 2) + (.6 - e.ravel()) * .8)[:, None]
        sheet(m, P, 'gold', out=(0, 7, 0), cols=hexc('#d0a850') * (1 - g) + hexc('#5a7a58') * g, keep=keep)
        v, t, u = geo.grid(P * [.97, 1, .97] - [0, .15, 0]); t = geo.outward(v, t, (0, 7, 0)); t = t[keep(P.reshape(-1, 3)[t].mean(1))][:, ::-1]; m.raw((v, t, u), 'blocks', '#403c34')
        for i in range(0, 48, 6): m.tube(P[i] * [.96, 1, .96] - [0, .2, 0], .15, 'bronze', seg=5)
        m.lathe([(.8, 0), (.5, .8), (.7, 1.4), (.1, 3), (0, 4)], (0, 14.8, 0), 'gold', '#b09050', 10)
        archway(m, 2.6, 4.4, .5, at=(0, .3, 6.4), col='#b8b8a0')
    # a stone serpent coils around it
    A = np.linspace(0, 5, 40); pts = np.stack([np.sin(A + 2) * 9, .5 + A * 1.3, np.cos(A + 2) * 9], 1)
    pts = np.concatenate([pts, [pts[-1] + V(1, 2.5, 1.5), pts[-1] + V(1.5, 4.5, 3)]])
    m.tube(pts, np.concatenate([np.linspace(.2, .9, 40), [.8, .7]]), 'cragrock', '#90a088', 10)
    h = pts[-1]; m.ball(h + V(0, .2, .8), (1.1, .8, 1.7), 'cragrock', '#90a088', 12); m.ball(h - V(0, .8, -.2), (2.2, 2, .35), 'cragrock', '#80987a', 12)
    for g in (-1, 1): m.ball(h + V(g * .7, .5, 1.6), .18, 'glow', '#40c060', 6)
    hangers(m, [(x, 4, 8.3 - abs(x) * .3) for x in (-5, -2, 3, 6)], 3, 4)
    rubble(m, (6, 0, 9), 3, 10, .8)
    m.bake = dict(rays=5, dist=4)


@model
def frogshrine(m):
    """The great frog shrine of Dungrunglung, its mouth a doorway. Faces +z."""
    r = np.random.default_rng(91)
    for i in range(3): m.cyl((0, -1 + i * .8, 0), 11 - i * 1.2, 1.6 if i == 0 else .8, 'mossy', seg=20)
    y = 1.4; sc = Sculpt(); f = lambda x, yy, z: V(x, yy + y, z)
    sc.ball(f(0, 4.5, -1), (6.5, 5, 6.5), 1.5); sc.ball(f(0, 7.5, 3), (5.6, 3.4, 4.4), 1.5)
    for g in (-1, 1):
        sc.ball(f(g * 3, 10.4, 3.6), 1.6, .6); sc.ball(f(g * 5.6, 2.6, -2.5), (2.4, 2.8, 4.4), .8); sc.limb(f(g * 6.5, .8, -1), f(g * 6.8, .6, 3.5), 1.1, .9, .5)
        sc.chain([f(g * 3.6, 5, 3.5), f(g * 4.2, 2.5, 5), f(g * 4.4, .6, 6)], [1.3, 1.0, .9], .6)
        for j in range(4): sc.limb(f(g * 4.4, .5, 6), f(g * (3.2 + j * .9), .3, 8 - abs(j - 1.5) * .4), .45, .4, .3)
        for j in range(10): sc.ball(f(g * r.uniform(1, 5), r.uniform(6, 9), r.uniform(-5, 0)), r.uniform(.4, .8), .3)
    sc.ball(f(0, 6.6, 6.5), (4.6, .5, 3.5), .3, sub=True); sc.ball(f(0, 2.2, 5.5), (1.8, 2.6, 4), .3, sub=True)
    for g in (-1, 1): sc.ball(f(g * 3.3, 10.7, 4.9), .9, .2, sub=True)
    rock(m, sc, .32, 7000, lambda p: geo.noise3(p * .8, 3) * .12, 'cragrock', paint=mossy('#a8b098', '#6a8a40', .8, .3), uvs=1)
    for g in (-1, 1): m.ball(f(g * 3.25, 10.65, 4.6), .85, 'gold', GOLD, 12); m.ball(f(g * 3.4, 10.65, 5.4), (.5, .15, .1), 'plain', '#100c08', 8)
    m.ball(f(0, 2.0, 2.6), (1.9, 2.7, .6), 'plain', '#0c0a06', 12); m.ball(f(0, 6.6, 4.2), (4, .6, 1.5), 'plain', '#1a0c08', 12)
    for i in range(7): a = (i - 3) * .35; m.cyl(f(math.sin(a) * 1.6, 10.6, 2.5 + math.cos(a) * .6), .35, 1.6 + (i % 2), 'gold', GOLD, 5, r2=0)
    hoop(m, f(0, 10.7, 2.6), 1.7, .25, 'gold', GOLD, n=16)
    for i in range(5): m.box((0, .2 + i * .3 - .6, 12 - i * .6), (4, .6, .7), 'blocks', OLD, .03)
    hangers(m, [f(x, 6.4, 6.8 - abs(x) * .3) for x in (-3, -1.5, 2, 3.5)], 3, 3.5)
    crown(m, f(0, 9.3, -3), (4, 1.2, 3.5), 'spray', 30, 3, 4)
    m.bake = dict(rays=5, dist=4)


@model
def belvedere(m):
    """The domed belvedere of Nangalore."""
    r = np.random.default_rng(92); W = '#e0d4c4'
    m.cyl((0, -.5, 0), 7, 1.5, 'blocks', W, 16); m.cyl((0, 1, 0), 6.4, .3, 'marble', W, 16)
    for i, p in enumerate(ring(10, 5.6, 1.3, .314)):
        column(m, p, 6.5, .38, 'marble', W, seg=10)
        q = ring(10, 5.6, 1.3, .314)[(i + 1) % 10]; mid = (p + q) / 2; a = math.degrees(math.atan2(mid[0], mid[2])); L = np.linalg.norm(p - q)
        with m(mid, (0, a, 0)):
            for j in range(9):
                t = math.pi * (j + .5) / 9; m.box((math.cos(t) * 1.5, 4.6 + math.sin(t) * 1.5, 0), (.55, .35, .5), 'marble', W, 0, rot=(0, 0, math.degrees(t) - 90))
            if i not in (9, 4): m.box((0, .8, 0), (L - .6, .15, .3), 'marble', W, .02); [m.cyl((k * .5, 0, 0), .08, .8, 'marble', W, 6) for k in range(-2, 3)]
    m.lathe([(6.3, 7.7), (6.4, 8.5), (5.6, 8.6)], (0, 0, 0), 'carved', '#ffffff', 30); m.cyl((0, 7.6, 0), 6.3, .1, 'marble', W, 30)
    m.lathe([(5.4, 8.5), (5.4, 9.5)], (0, 0, 0), 'marble', W, 30)
    prof = [(5.5 * math.cos(a) * (1 + .12 * math.sin(a * 2)), 9.5 + 6.5 * math.sin(a) ** 1.2 + max(0, a - 1.2) * 4) for a in np.linspace(0, 1.5708, 14)]
    m.lathe(prof, (0, 0, 0), 'bronze', '#a8e0d0', 32, mod=lambda A, R, Y: (R * (1 + .03 * np.cos(A * 16)), Y))
    m.lathe([(.4, 0), (.2, .8), (.4, 1.3), (.05, 2.4), (0, 3.5)], (0, 17.2, 0), 'gold', GOLD, 10)
    for i in range(5): m.box((0, .13 + i * .26, 8.8 - i * .45), (4, .26 + i * .0, .5), 'marble', W, .02); m.box((0, i * .13, 8.8 - i * .45), (4, i * .26 + .01, .5), 'marble', W, 0)
    sc = Sculpt(); figure(sc, 2, 'hold', (0, 1.3, 0)); sculpt(m, sc, .07, 1500, 'marble', '#f0e8e0')
    hangers(m, [p for p in ring(14, 6.4, 8.3) if r.random() < .7], 5, 4)
    for i, p in enumerate(ring(8, 6.2, 8.8, .2)): crown(m, p, (1.4, .8, 1.4), 'flowers', 10, 1.8, i)
    m.bake = dict(rays=5, dist=3)


@model
def omuruin(m):
    """A roofless Omuan house swallowed by jungle."""
    r = np.random.default_rng(93)
    m.box((0, 0, 0), (11, 1.6, 9), 'mossy', '#ffffff', .06)
    for k, (cx, cz, n, ry) in enumerate(((0, -3.5, 9, 0), (-4.5, 0, 7, 90), (4.5, 0, 7, 90), (0, 3.5, 9, 0))):
        with m((cx, .8, cz), (0, ry, 0)):
            for i in range(n):
                if k == 3 and 3 <= i <= 5: continue
                h = 1 + 3.5 * np.clip(.5 + .5 * math.sin(i * .6 + k * 2), 0, 1) * r.uniform(.8, 1.1)
                m.box((i - n / 2 + .5, h / 2, 0), (1.02, h, .8), 'temple', grey('#e0d8c8', r.uniform(.85, 1)), 0)
                if h > 3.8: m.box((i - n / 2 + .5, 3.6, 0), (1.02, .4, 1.1), 'carved', '#ffffff', 0)
    for g in (-1, 1): m.box((g * 1.8, 2.6, 3.6), (.7, 3.6, 1.1), 'carved', '#ffffff', .03)
    m.box((0, 4.7, 3.6), (4.6, .7, 1.2), 'blocks', OLD, .04)
    crown(m, (-1, 4.5, -1), (4, 2.5, 3.5), 'spray', 40, 3.2, 7); crown(m, (3.5, 3, 2), (2, 1.5, 2), 'spray2', 14, 2.4, 8)
    hangers(m, [(-3, 4.5, 4.1), (3, 4, 4.1), (0, 5, 4.3)], 2, 3.5)
    m.bake = dict(rays=4, dist=3)


@model
def tombgate(m):
    """The cliff face of the Tomb of the Nine Gods. Faces +z, foot at y=0."""
    r = np.random.default_rng(94); D = '#8a8a84'
    sc = Sculpt()
    for i in range(9): x = -28 + i * 7; sc.limb((x, -4, -8), (x + r.normal(0, 2), r.uniform(26, 36), -12), 8, 6, 3)
    sc.ball((0, 8, 2), (17, 14, 7), 1.5, sub=True)
    rock(m, sc, 1.0, 4000, ledges(.12, 1.5, 17, 5), paint=mossy('#7a8078', '#4a6a40', .7, .12), uvs=1.6)
    m.box((0, 9, -4), (30, 22, 4), 'temple', D, .1)
    for i in range(4): m.box((0, 20.5 + i * 1.6, -4.5 - i * .6), (32 - i * 6, 1.6, 5), 'blocks' if i % 2 else 'carved', '#9a9a94' if i % 2 else '#b0b0a8', .08)
    m.box((0, 27.5, -6.5), (6, 4, 3), 'carved', '#a0a098', .06, taper=(.7, .8))
    for x in (-14, -4.6, 4.6, 14):
        m.box((x, 9, -1.4), (2.4, 20, 2), 'blocks', D, .08, taper=(.8, .8)); m.box((x, 1, -1.2), (3.2, 3, 2.8), 'blocks', D, .06); m.box((x, 18.6, -1.2), (3, 1.2, 2.6), 'carved', '#a8a8a0', .05)
    for x in (-9.3, 0, 9.3):
        big = x == 0; w, h = (5, 10) if big else (4, 7.5)
        archway(m, w, h, .9, at=(x, 0, -2), col='#9a9a92', fill='#030303')
        archway(m, w + 2.2, h + 1.4, .6, at=(x, 0, -2.1), col='#7a7a74', fill='#030303')
        for i in range(4): m.box((x, 0, i * .8 - .5), (w + 1 + i * .6, .25 + (3 - i) * .2, .9), 'blocks', D, .03)
        if big:
            for i in range(9): a = math.pi * (i + .5) / 9; m.box((math.cos(a) * 5.2, 7.5 + math.sin(a) * 5.2 + 1.5, -1.8), (.9, .9, .5), 'carved', '#c0c0b0', .05, rot=(0, 0, 45))
            skull(m, (0, 15.2, -1.2), 12, col='#a8a898', mat='blocks', eyes='#30c070')
        else:
            for g in (-1, 1): m.tube([(x + g * 1.2, 11.5, -1.8), (x + g * 2.2, 13, -1), (x + g * 1.8, 14.8, -.6)], [.4, .25, .03], 'blocks', D, 6, n=6)
            m.ball((x, 11.3, -1.8), (1.5, 1.6, .8), 'blocks', '#909088', 10)
            for g in (-1, 1): m.ball((x + g * .55, 11.6, -1.05), .2, 'glow', '#30c070', 6)
    hangers(m, [(x, 21 + r.uniform(0, 6), -1 if abs(x) < 15 else 0) for x in np.arange(-24, 25, 3)], 8, 8, (.7, .8, .7))
    for i in range(8): crown(m, (-26 + i * 7.5, 27 + r.uniform(0, 5), -9), (5, 2.5, 4), 'spray', 16, 4, i, (.7, .8, .7))
    m.bake = dict(ground=False, rays=5, dist=5)


@model
def cradle(m):
    """Boughs that cradle the wreck of the Star Goddess around the origin."""
    r = np.random.default_rng(95)
    for i, (x, z) in enumerate(((-11, -4), (10, -5), (0, -9))):
        b = V(x, -12, z); top = V(x * 1.05, 14, z - 1)
        m.tube([b, b + V(.5, 8, 0), V(x, 4, z), top], [2.0, 1.4, 1.1, .6], 'bark', '#d0c8b8', 10, n=10)
        for j, tx in enumerate((-5, 0, 5)):
            if (i + j) % 2 and j != 1: continue
            a = V(x, -5 + j, z); e = V(tx + (i - 1) * 2, -1.5, 1.5 + j); mid = (a + e) / 2 - UP * 1.5
            m.tube([a, mid, e - UP * 1.2, e + V(0, 1.5, 2.5)], [.8, .6, .4, .1], 'bark', '#c8c0b0', 7, n=10)
            if j != 1: crown(m, e + V(0, 1.8, 3), (1.8, 1, 1.5), 'spray2', 10, 2.2, i * 3 + j)
        for j in range(4):
            d = norm([r.normal(0, 1), .8, -.6 + r.normal(0, .4)]); br = grow(r, top - UP * j * 2, d, 7, 4, .3, .15)
            m.tube(br, np.linspace(.4, .08, 5), 'bark', '#c8c0b0', 5); crown(m, br[-1], (4, 2.2, 4), 'spray' if j % 2 else 'spray2', 22, 3.8, i * 7 + j)
    for x in (-6, -2, 3, 7): m.tube([(x, -2.5, 0), (x + .4, -7, .5), (x - .3, -12, 1)], .06, 'bark', '#a0a080', 4, n=8, caps=False)
    hangers(m, [(x, -2.6, 1.5) for x in (-7, -3, 1, 5)], 4, 4)
    m.bake = dict(ground=False, rays=4, dist=4)


if __name__ == '__main__':
    a = args(); names = [n for n in a if n in REG] or list(REG)
    bl.reset(); ms = []
    for n in names:
        m = Model(n); REG[n](m); ms.append(m); print('built', n, flush=True)
    export('wilds', ms, preview='preview' in a, rays=6)
