"""The redwood forest, farmland, clifftop camp and village."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from props import *

ROCK = M('rock')
MOSSY = M('rock', moss=.6)


def seg_d(x, z, pts):
    best = 1e9
    for a, b in zip(pts, pts[1:]):
        ax, az, bx, bz = a[0], a[-1], b[0], b[-1]; dx, dz = bx - ax, bz - az
        t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); best = min(best, math.hypot(x - ax - dx * t, z - az - dz * t))
    return best


def scatter(G, n, box, ok, gap=0):
    out = []
    for _ in range(n * 40):
        if len(out) >= n: break
        x, z = rnd(box[0], box[2]), rnd(box[1], box[3])
        if ok(x, z) and all(math.hypot(x - a, z - b) > gap for a, b in out): out.append((x, z))
    return out


def woods():
    G = Ground('swamp-woods', -60, -170, 60, 100, 1); L = G.L; T = L['trail']
    s = Scene('woods', reach=3, ground=None)
    clear = lambda x, z: math.hypot(x, z - 54) > 19 and seg_d(x, z, T) > 6.5
    for x, z in scatter(G, 46, (-34, -160, 34, 90), clear, 9):
        near = seg_d(x, z, T) < 16 or math.hypot(x, z - 54) < 26
        redwood(s, x, G(x, z), z, rnd(40, 55), rnd(1.3, 2.3), n=14 if near else 9, solid=near)
    for x, z in L['rocks']:
        y = G(x, z); s.rock(MOSSY, x, y + .6, z, 2.6, (1.3, 1, 1), sub=3); s.rock(MOSSY, x + 2.4, y + .2, z + 1, 1.4)
        s.post(x, y - 1, z, 2.6, 5, 'stone')
    x, z = L['log']; y = G(x, z)
    hollow_log(s, (x - 8, G(x - 8, z - 4) + 1, z - 4), (x + 2, y + 1.1, z + 2), 1.4, 1.2, M('bark_red'))
    s.solid(x - 3, y - 1, z - 1, 2.6, 3.5, 11, yaw=math.atan2(10, 6))
    for x, z in scatter(G, 160, (-25, -140, 25, 80), lambda x, z: seg_d(x, z, T) > 3.5 and math.hypot(x, z - 54) > 15):
        tuft(s, G.on(x, z), rnd(.5, 1.0))
    for x, z in scatter(G, 25, (-25, -140, 25, 80), lambda x, z: seg_d(x, z, T) > 4 and math.hypot(x, z - 54) > 17):
        s.rock(MOSSY, x, G(x, z), z, rnd(.3, .9), sub=1)
    with s.part('only_sale'):
        x, z = L['table']
        with s.at(x, 0, z):
            table(s, 2.6, 1.1, 1.0, PLANK, solid=True)
            s.box(M('cloth', '#8a1c20'), 0, 1.0, 0, 1.0, .015, 1.14, b=0); drape(s, M('cloth', '#8a1c20'), 1.0, .6, 0, .4, .57, 4, .02, nv=1)
            s.box(M('leather'), -.3, 1.01, 0, .5, .06, .4); s.box(M('parchment'), -.3, 1.07, 0, .46, .01, .36, b=0)
            for i in range(14): s.cyl(GOLD, .6 + jit(.2), 1.01 + (i % 3) * .015, jit(.2), .05, .015, n=8, b=0)
            with s.at(1.0, 1.0, -.3): lantern(s, .8)
        for x, z, yaw in L['wagons']:
            with s.at(x, 0, z, yaw): wagon(s)
        for x, z in L['cages']:
            with s.at(x, 0, z): cage(s, 1.8, 1.8, 1.8); s.solid(0, 0, 0, 1.8, 1.9, 1.8, surface='metal', nocam=True)
        for sx in (-1, 1):
            with s.at(sx * 4, 0, 48):
                s.rod(DARK, (0, 0, 0), (0, 5, 0), .08, n=6); s.post(0, 0, 0, .15, 4, nocam=True)
                with s.at(0, 4.7, .1): banner(s, 1.1, 2.4)
        with s.at(-2.6, 0, 53, .4):
            signpost(s, 1.4, .8, 1.6); s.sign('FAIRY TALES\nBOUGHT HERE', 0, 2.0, .07, 1.3, .7, style='royal')
        with s.at(-9, 0, 41, .6):
            tent(s, 5, 5, 3.6, '#e0d4b8', '#9a2020')
        for x, z in ((-15, 44), (9, 44), (17, 56), (-17, 55)):
            with s.at(x, 0, z, rnd(0, 3)): crate(s, 1); s.solid(0, 0, 0, 1, 1, 1, nocam=True)
            with s.at(x + .2, 1, z): crate(s, .7)
            with s.at(x + 1.2, 0, z + .4): barrel(s)
        fence(s, [(-3, 58), (-3, 70)], solid=False); fence(s, [(4, 60), (4, 70)])
        for i in range(6): s.rod(WOOD, (6 + i * .1, .05, 47), (6.5 + i * .2, .08, 48.5), .02, n=4)
    s.export('assets/swamp/woods.glb')


def fields():
    G = Ground('swamp-fields', -60, -150, 60, 120, 1); L = G.L; T = L['trail']
    s = Scene('fields', reach=2.5, ground=None)
    ox, oz = L['onions']
    for i in range(5):
        for j in range(7):
            x, z = ox - 9 + i * 1.1, oz - 4 + j * 1.2
            s.ball(M('dirt'), x, G(x, z), z, .4, (1, .3, 1.4), n=6, rings=3, half=True)
            with s.at(x, G(x, z) + .02, z):
                onion(s, 1.3)
                for k in range(3): s.rod(paint('#5a8a30'), (0, .3, 0), (jit(.15), .7, jit(.15)), .02, .005, n=3, cap=False)
    # scarecrow
    with s.at(ox + 14, 0, oz + 4, -.6):
        s.rod(WOOD, (0, 0, 0), (0, 2.6, 0), .06); s.rod(WOOD, (-1, 2, 0), (1, 2, 0), .05)
        s.box(M('cloth', '#7a5a8a'), 0, 1.2, 0, .7, .9, .3, b=.1); s.ball(M('burlap'), 0, 2.45, 0, .25, n=10)
        s.cyl(M('straw'), 0, 2.6, 0, .5, .04, n=12); s.cyl(M('straw'), 0, 2.62, 0, .25, .25, .18, n=10)
    for sx in (-1, 1):
        fence(s, [G.on(sx * 28, z) for z in range(36, 96, 6)], broken=.1)
        fence(s, [G.on(sx * 27, z) for z in range(-34, 16, 6)], broken=.15)
    with s.at(40, G(40, -50), -50, -.8): cottage(s, 8, 10, 4.5, M('wood_painted', '#9a3a2a'), M('shingle'), style='plain', chim=False, solid=False)
    # farm windmill
    with s.at(-45, G(-45, 20), 20):
        tower(s, M('plaster'), M('thatch'), 0, -1, 0, 4, 12, 5, windows=2)
        with s.at(0, 10, 4.6):
            for i in range(4):
                with s.at(rz=i * PI / 2 + .4): s.box(WOOD, 0, 0, 0, .25, 8, .2, b=0); s.box(LINEN, .8, 2, 0, 1.4, 6, .05, b=0)
    x, z = L['tree']; y = G(x, z); gnarled(s, x, y, z, 13, 1.0, branches=5, spread=6, lean=(2, 0)); s.post(x, y - 1, z, 1.2, 6)
    cx, cy, cz = L['stones']
    for i, (a, h) in enumerate(((2.4, 7), (3.0, 9), (3.6, 6), (4.2, 5), (1.9, 4))):
        x, z = cx + math.sin(a) * 9, cz + math.cos(a) * 9
        standing_stone(s, x, G(x, z), z, h, 1.6, MOSSY); s.post(x, G(x, z) - 1, z, 1.5, h, 'stone')
    with s.at(cx, cy, cz - 1):
        with s.part('only_night'): campfire(s)
        with s.part('only_dawn'): campfire(s, lit=False)
    for x, z in scatter(G, 30, (-30, -130, 30, -40), lambda x, z: seg_d(x, z, T) > 5 and math.hypot(x - cx, z - cz) > 8):
        s.rock(MOSSY, x, G(x, z), z, rnd(.4, 1.3), sub=2 if R.random() < .3 else 1)
    # distant volcano on the horizon
    s.lathe(M('basalt'), [(90, -10), (50, 30), (22, 70), (14, 80), (8, 74)], 60, 0, -330, n=20, wob=.1, sharp=180)
    s.export('assets/swamp/fields.glb')


def cliff():
    G = Ground('swamp-cliff', -60, -60, 60, 110, 1); L = G.L; T = L['trail']
    s = Scene('cliff', reach=3, ground=None)
    cx, cy, cz = L['top']
    # the rock shelf
    s.lathe(ROCK, [(17, -40), (16.5, -8), (16, -1.5), (15, -.2), (13.5, .03), (8, .05), (0, .06)], cx, cy, cz, n=40, wob=.05, sharp=180)
    for i in range(16):
        a = PI + lerp(-1.9, 1.9, i / 15); d = rnd(15, 17)
        s.rock(ROCK, cx + math.sin(a) * d, cy - rnd(1.5, 4), cz + math.cos(a) * d, rnd(2.5, 4.5), (1, 1.3, 1), sub=2)
    # cave in a crag
    x, y, z, yaw = L['cave']
    with s.at(x, y, z, yaw):
        for (px, py, pz, r, sc) in ((-4.8, 2, -1, 3.0, (1, 1.4, 1.2)), (4.8, 2.2, -1, 3.0, (1, 1.5, 1.2)), (0, 5.8, -1.5, 3.2, (1.8, .7, 1.2)), (0, 3, -8, 5, (1.4, 1.3, .8)), (-6, 1, -4, 3, (1, 1, 1)), (6.5, 1.2, -4, 3, (1, 1.2, 1))):
            s.blob(MOSSY, px, py, pz, r, sc, sub=3, rough=.2, cuts=6)
        s.lathe(M('rock', '#8a847c'), [(2.4, 0), (2.4, 3), (1.5, 4.5), (0, 5)][::-1], 0, 1.2, 1.5, n=14, rx=-PI / 2, s=(1, 1, 1.2), wob=.05)
        s.extrude(BLACK, arch_pts(4, 2.0, 10), .1, z=-2.4, b=0)
        for sg in (-1, 1): s.solid(sg * 4.6, 0, -1.5, 4.5, 6, 6, surface='stone')
        s.solid(0, 0, -4.5, 6, 6, 3, surface='stone'); s.solid(0, 3.6, -1, 6, 3, 5, surface='stone')
        gnarled(s, 1, 6.5, -3, 8, .6, M('bark'), 4, True, 0, lean=(1, 1))
        for i in range(8): tuft(s, (jit(5), -.05, rnd(1.5, 3)) if i % 2 else (pick([-1, 1]) * rnd(2.5, 6), 0, 2.6), .7)
    fx, fy, fz = L['fire']
    with s.at(fx, fy + .05, fz):
        with s.part('only_night'): campfire(s, k=1.1)
        with s.part('only_dawn'): campfire(s, lit=False)
    with s.at(2.6, cy + .06, -2.7): s.blob(M('straw', '#c8b890'), 0, -.12, 0, 3.0, (1.1, .08, .8), sub=3, rough=.15)
    # tree with loose bark
    gnarled(s, 11, cy, 4, 12, 1.1, branches=4); s.post(11, cy - 1, 4, 1.3, 6)
    s.rock(ROCK, -5.5, cy + .8, -12, 1.8, sub=3); s.post(-5.5, cy - 1, -12, 1.7, 4, 'stone')
    for x, z in scatter(G, 9, (-30, 14, 30, 100), lambda x, z: 7 < seg_d(x, z, T) < 16 and math.hypot(x - 20, z - 50) > 11, 14):
        y = G(x, z); gnarled(s, x, y, z, rnd(11, 15), rnd(.8, 1.2), branches=3); s.post(x, y - 1, z, 1.2, 6)
    for x, z in scatter(G, 30, (-25, 12, 25, 100), lambda x, z: seg_d(x, z, T) > 4.5):
        s.rock(MOSSY, x, G(x, z), z, rnd(.4, 1.4), sub=2 if R.random() < .3 else 1)
    for x, z in scatter(G, 120, (-20, 10, 25, 100), lambda x, z: seg_d(x, z, T) > 3.5 and math.hypot(x - 20, z - 50) > 8):
        tuft(s, G.on(x, z), rnd(.5, .9))
    # far mountains
    for i in range(9):
        x = -300 + i * 75 + jit(20); h = rnd(50, 110)
        s.blob(M('cliff', '#a0a0b0'), x, -60, -420 - rnd(0, 80), 1, (130, h * 1.3, 80), sub=3, rough=.3, f=1.5)
    s.export('assets/swamp/cliff.glb')


def village():
    G = Ground('swamp-village', -40, -50, 40, 50, 2); L = G.L
    s = Scene('village', reach=2.5)
    roofs = [M('thatch'), M('roof_tile'), M('shingle')]
    for i, (x, z, yaw) in enumerate(L['houses']):
        with s.at(x, 0, z, yaw), s.crooked(.08, .3, lean=(jit(.03), jit(.03)), s=i):
            w = rnd(6, 7.5)
            cottage(s, w, rnd(5.5, 6.5), 3.2, M('plaster', pick([None, '#e8d8c0', '#d8c8b8'])), roofs[i % 3], floors=1 + (i % 3 != 0), lit=True, shutters=M('wood_painted', pick(['#5a7a5a', '#7a4a3a', '#4a5a7a'])))
            if i % 2 == 0:
                with s.at(w / 2 - .6, 0, 4.0): barrel(s, .4, 1.0)
    with s.at(5, 0, -12): well(s); s.post(0, 0, 0, 1.1, 2.5, 'stone')
    with s.at(6.5, 0, 27.5, .4): cart(s); s.solid(0, 0, 0, 2, 1.5, 3)
    with s.at(-7, 0, 6, PI / 2):
        for sg in (-1, 1): s.box(BEAM, sg * 1.1, 0, 0, .15, 2.8, .15)
        s.box(PLANK, 0, 1.1, 0, 2.3, 1.4, .08); gable(s, M('shingle'), .8, 2.8, .4, y=2.7, yaw=PI / 2, over=.1)
        s.sign('REWARD\nfor the ogre', 0, 1.8, .06, 1.2, 1.0, style='paper'); s.solid(0, 0, 0, 2.3, 2.5, .3)
    with s.at(7, 0, 14, -PI / 2):
        barrel(s, .45, 1.0)
        for i in range(7): s.rod(WOOD, (jit(.25), .8, jit(.25)), (jit(.4), 2.0, jit(.4)), .04, n=5); 
        for i in range(7): s.ball(M('burlap'), jit(.35), 2.0, jit(.35), .08, n=6)
        s.post(0, 0, 0, .5, 1, nocam=True)
    with s.at(-7, 0, -6, PI / 2):
        s.box(M('hay'), 0, 0, 0, 1.6, .9, 1.0, b=.1, seg=2); s.solid(0, 0, 0, 1.6, .9, 1, nocam=True)
        for i in range(3):
            s.rod(WOOD, (-.5 + i * .5, 0, .8), (-.5 + i * .5, 2.2, .4), .025, n=5)
            for k in (-1, 0, 1): s.rod(IRON, (-.5 + i * .5 + k * .1, 2.2, .4), (-.5 + i * .5 + k * .1, 2.6, .33), .012, n=4)
    for x, z in ((-6.5, 18), (6.5, 2), (-6.5, -18), (6.5, -22)):
        with s.at(x, 0, z): lamppost(s, 3.2, True)
    with s.at(-7.5, 0, 30, 1.2): stall(s)
    # the plan scratched in the dirt
    for i in range(3): s.torus(M('dirt', '#806850'), 0, .01, 0, .6 + i * .5, .03, n=24, k=3)
    s.export('assets/swamp/village.glb')


if __name__ == '__main__':
    run({'woods': woods, 'fields': fields, 'cliff': cliff, 'village': village})
