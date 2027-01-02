"""Inside the keep: the great hall, Fiona's tower room, Dragon's hoard and the passage down."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

RED = glow('#ff3a10', 4)


def platform(s, x0, z0, x1, z1, y=0, depth=18, m=KEEP, top=FLAG, rough=True):
    cx, cz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    s.box(m, cx, y - 2.5, cz, w, 2.45, d, b=.08)
    s.box(top, cx, y - .1, cz, w - .1, .1, d - .1, b=0)
    s.box(KEEP2, cx, y - .5, cz, w + .3, .35, d + .3, b=.05)
    if rough: s.box(BASALT, cx, y - depth, cz, w * .8, depth - 2.4, d * .8, b=0, top=1.22)


def parapet(s, a, b, y=0, h=1.0, broken=.3, m=KEEP2):
    a, b = V((a[0], y, a[1])), V((b[0], y, b[1])); L = (b - a).length; n = max(1, int(L / 2)); yaw = math.atan2(b.x - a.x, b.z - a.z)
    for i in range(n):
        if R.random() < broken: continue
        p = a.lerp(b, (i + .5) / n); hh = h * rnd(.6, 1.1)
        s.box(m, p.x, y, p.z, .5, hh, L / n - .05, yaw=yaw, b=.05)


def pier(s, x, z, r, h, broken=False, y=0):
    """Massive clustered pier."""
    if broken:
        s.box(KEEP2, x, y, z, r * 2.8, r * .7, r * 2.8, b=.1)
        s.lathe(KEEP, [(r * 1.3, r * .7), (r * 1.1, r * 1.2), (r, r * 1.5), (r, h)], x, y, z, n=14)
        for i in range(7):
            a = TAU * i / 7; s.box(KEEP, x + math.sin(a) * r * .6, y + h - .2, z + math.cos(a) * r * .6, r * .8, r * rnd(.2, 1.8), r * .7, yaw=a, b=.05, top=.6)
    else: column(s, KEEP, x, y, z, r, h, n=14, gothic=True)
    for k in range(1, int(h / 5)): s.torus(KEEP2, x, y + k * 5, z, r * 1.08, .12, n=14, k=4)


def arcade(s, x0, x1, h, bays, d=2, spring=None, m=KEEP, broken=0.0, fill=None):
    """A row of tall gothic arches along X."""
    w = (x1 - x0) / bays; ow = w * .62; spring = spring or h - ow * 1.1 - 2
    for i in range(bays):
        cx = x0 + w * (i + .5)
        if R.random() < broken:
            ruin_wall(s, m, cx - w / 2, cx + w / 2, h * .35, d, sd=i * 7 + x0); continue
        wall(s, m, cx - w / 2, cx + w / 2, h, d, [(cx, ow, 0, spring, 1)])
        s.tube(KEEP2, [(cx + px, py, d / 2) for px, py in [arch_at(ow / 2, spring, k / 12, 1) for k in range(13)]], .3, 5)
        if fill: s.extrude(fill, arch_pts(ow, spring, 10, 1), .2, x=cx, z=-d / 2, b=0)
    for i in range(bays + 1):
        s.box(KEEP2, x0 + w * i, 0, d / 2 + .3, w * .2, h * .8, 1.0, b=0, top=(.8, .6))


def keep():
    G = Ground('wilds-keep', -1, -1, 1, 1, 1); L = G.L
    s = Scene('keep', reach=4, ground=None, bevel=.05)
    ch = L['chasm']
    platform(s, *L['hall']); platform(s, *L['entry']); platform(s, *L['perch'])
    x0, z0, x1, z1 = L['stub']
    s.box(KEEP, (x0 + x1) / 2, -1.6, (z0 + z1) / 2, x1 - x0, 1.55, z1 - z0, b=.08); s.box(FLAG, (x0 + x1) / 2, -.1, (z0 + z1) / 2, x1 - x0, .1, z1 - z0 - .1, b=0)
    for i in range(8): s.cbox(KEEP2, x1 + rnd(0, .8), rnd(-1.4, -.2), rnd(z0 + .4, z1 - .4), rnd(.6, 1.4), rnd(.5, 1), rnd(.6, 1.2), yaw=rnd(0, 3), rx=jit(.4))
    s.box(KEEP, x0 + 8, ch - 2, (z0 + z1) / 2, 3, -ch + .5, 4, b=0)
    # far stub across the gap
    s.box(KEEP, x1 + 16, -1.6, (z0 + z1) / 2, 14, 1.6, z1 - z0, b=.08); s.box(KEEP, x1 + 14, ch - 2, (z0 + z1) / 2, 3, -ch + .5, 4, b=0)
    parapet(s, (x0, z0 + .2), (x1 - 3, z0 + .2), broken=.5); parapet(s, (x0, z1 - .2), (x1 - 5, z1 - .2), broken=.6)
    parapet(s, (-22, -21.8), (22, -21.8), broken=.55); parapet(s, (21.8, -22), (21.8, z0), broken=.5); parapet(s, (21.8, z1), (21.8, 4), broken=.5)
    parapet(s, (-22, 21.8), (-6, 21.8)); parapet(s, (6, 21.8), (22, 21.8))
    for sg in (-1, 1): parapet(s, (sg * 5.8, 22), (sg * 5.8, 44), broken=.35)
    flags(s, FLAG.k(1.1), -21, 21, -21, 21, size=2.2, cover=.18)
    for x, z, r in ((-5, -8, 7), (8, 6, 6), (4, -15, 6), (-8, 10, 4), (14, -6, 5), (0, 30, 3)): cracks(s, x, .06, z, r, 7, .22, RED)
    # piers and broken vault ribs
    for i, (x, z) in enumerate(L['cols']):
        br = i in (1, 4)
        pier(s, x, z, 1.3, rnd(5, 9) if br else 20, br); s.post(x, 0, z, 1.6, 20, 'stone')
        if br:
            with s.at(x + (3 if x > 0 else -3) * .8, 0, z + 2.5): rubble(s, KEEP2, 2.5, 10, .8)
    for z in (14, 0, -14):
        rib = [(px, py, z) for px, py in [arch_at(11, 20, k / 14, .8) for k in range(15)]]
        s.tube(KEEP2, rib if z == 0 else rib[:5] if z == 14 else rib[10:], .6, 6)
    for x in (-11, 11):
        for za, zb in ((14, 0), (0, -14)):
            if (x, za) in ((11, 14), (-11, 0)): continue
            s.tube(KEEP2, [(x, py, (za + zb) / 2 + px) for px, py in [arch_at(7, 20, k / 12, .8) for k in range(13)]], .5, 6)
    # west wall with the stair
    with s.at(-23, -2, 0, PI / 2): arcade(s, -24, 24, 30, 4, 2.5, 14, fill=KEEP.k(.6))
    st = L['stair']; n = 24
    stairs(s, KEEP2, st['x'], 0, st['z0'], 5.5, n, st['y'] / n, (st['z0'] - st['z1']) / n, yaw=PI)
    s.box(KEEP, -21.3, 0, 2, 1.4, 6, 12, b=0)
    s.box(KEEP, -18.5, 0, -8, 7, 5.95, 8, b=.05); s.box(FLAG, -18.5, -.1 + 6, -8, 7, .1, 8, b=0)
    parapet(s, (-15.2, -4), (-15.2, -12), 6, broken=.2); parapet(s, (-22, -11.8), (-15, -11.8), 6, broken=.2)
    s.beam(KEEP2, (-15.3, .8, 8), (-15.3, 6.8, -4), .4, .5)
    with s.at(-21.7, 6, -8, PI / 2):
        archway(s, KEEP2, 3, 3, .5, .8, .8); door(s, 3, 5, DARK, arch=1, pointed=.8, t=.15)
    with s.at(-21.6, 9, -4.8, PI / 2): torch(s, True)
    # lair door on the east
    with s.at(23.5, 0, 8, -PI / 2):
        s.box(KEEP, 0, ch, -2, 12, 16 - ch, 4, b=0); s.box(KEEP, 0, -3, 1, 10, 3, 3, b=0)
        archway(s, KEEP2, 5, 5, .8, 1.2, .8, z=.3); s.extrude(glow('#ff7020', .12), arch_pts(5, 5, 10, .8), .1, z=.05, b=0)
        for i in range(7): s.rod(IRON, (-2.2 + i * .73, 9, .3), (-2.2 + i * .73, 4.5 + abs(i - 3) * .4, .3), .06, n=4)
        pinnacle(s, KEEP2, -5, 16, -1, 1, 6); pinnacle(s, KEEP2, 5, 16, -1, 1, 6)
    s.light(20, 4, 8, '#ff9030', 40, 16, flicker=.4, halo=.3)
    # gate
    with s.at(0, 0, 47, PI):
        wall(s, KEEP, -14, 14, 22, 3, [(0, 8, 0, 7, 1)], z=-1)
        s.extrude(glow('#ff6a30', .25), arch_pts(8, 7, 10, 1), .2, z=-2.4, b=0); archway(s, KEEP2, 8, 7, 1, 1.5, 1, z=.6, n=13)
        for i in range(11): s.rod(IRON, (-3.8 + i * .76, 14, -.5), (-3.8 + i * .76, 6 + abs(i - 5) * .3, -.5), .08, n=4)
        for j in range(5): s.rod(IRON, (-4, 7 + j * 1.2, -.5), (4, 7 + j * 1.2, -.5), .07, n=4)
    s.light(0, 5, 42, '#ff7a40', 50, 20, halo=.3)
    # outer shell
    s.flat = True
    with s.at(0, ch - 2, -62): arcade(s, -50, 50, 56, 6, 4, 30, broken=.3)
    with s.at(64, ch - 2, -5, -PI / 2): arcade(s, -55, 55, 50, 6, 4, 26, broken=.4)
    with s.at(-45, ch - 2, -30, PI / 2): arcade(s, -30, 10, 50, 3, 4, 26, broken=.3)
    with s.at(0, ch - 2, 62, PI): arcade(s, -60, 60, 44, 7, 4, 22, broken=.5)
    for x, z in ((-34, -40), (34, -42), (-36, 36), (40, 36), (40, -30)):
        pier(s, x, z, 2.5, rnd(30, 45), R.random() < .5, y=ch)
    # the tower seen through the broken roof
    gothic_tower(s, -14, 0, -95, 7, 75, 30, n=14)
    with s.at(-14, 62, -88.4): s.extrude(glow('#ffc070', 6), arch_pts(2.6, 5, 8, 1), .6, b=0)
    gothic_tower(s, 22, 0, -100, 5, 55, 24); gothic_tower(s, 90, 0, -20, 6, 60, 24)
    s.flat = False
    # dragon's nest
    with s.at(0, 0, -48): treasure(s, 9, 3.5, 80)
    with s.at(-11, 0, -40, .6): skeleton(s, 1.2)
    big_chain(s, [(-14, 30, -58), (-12, 8, -50), (-8, .3, -44)], .9)
    for x, z in ((-6, -4), (7, 10), (5, -16), (-14, 12)): big_chain(s, [(x, 34, z), (x, rnd(12, 18), z)], .7)
    # earlier rescuers
    with s.at(4.6, 0, 29, 2.2): fallen_knight(s, helm=False)
    for x, z in ((19.5, 16), (-10, -20), (-19, 19), (8, -19), (-4, 36), (17, -12)):
        with s.at(x, 0, z, rnd(0, 6)): knight_debris(s, 1.6, 3)
    # a false stair that ends in mid air
    stairs(s, KEEP2, 19, 0, -15.5, 3.5, 10, .3, .5, yaw=PI)
    s.solid(19, 0, -18.5, 3.5, 3, 4, surface='stone', nocam=True)
    with s.at(-12, 0, -20.5): rubble(s, KEEP2, 2, 10, .7)
    with s.at(17, 0, 19, 2): skeleton(s, .8)
    for x, z in ((-11, 14), (11, 0), (11, -14), (-11, 0)):
        with s.at(x * .86, 3.5, z, PI / 2 if x < 0 else -PI / 2): torch(s, False)
    for x, z in ((0, 12), (0, -10), (30, -5)): s.light(x, 10, z, '#8098e0', 70, 28, halo=0)
    for x, z in ((-5, -8), (8, 6), (4, -15)): s.light(x, 1.2, z, '#ff3010', 30, 14, flicker=.4, halo=.2)
    s.light(0, -6, -27, '#ff3a14', 300, 40, flicker=.3, halo=.4); s.light(34, -6, -5, '#ff3a14', 200, 30, flicker=.3, halo=.4)
    s.light(0, 12, -28, '#c0b0e0', 120, 30, halo=0)
    s.export('assets/wilds/keep.glb')


def tower():
    s = Scene('tower', reach=2.5)
    W = M('stone_castle', '#a0a8c0'); T2 = M('stone_block', '#a8b0c8'); r = 8
    disc(s, M('flagstone', '#a0a4b8'), r + .5, 0, n=40)
    # twelve-sided room; the north side opens into the bed alcove
    n = 12; seg = 2 * r * math.tan(PI / n)
    for i in range(n):
        a = TAU * i / n
        with onring(s, a, r):
            if i == 6:
                s.box(W, 0, 0, -.3, seg + .6, 7, .6, b=0); s.solid(0, 0, -.3, seg + .4, 7, .6, surface='stone')
                s.extrude(glow('#b8ccf0', 1.3), arch_pts(1.8, 2.2, 10, 1), .05, y=2.6, z=.05, b=0); archway(s, T2, 1.8, 2.2, .25, .4, 1, y=2.6, z=.1)
                for sg in (-1, 1): drape(s, M('silk', '#d8e4f4', sss=.6), 1.2, 5.6, sg * 1.5, .3, .4, folds=5, amp=.08)
                continue
            if i == 3:
                wall(s, W, -seg / 2 - .3, seg / 2 + .3, 7, .6, [(0, 1.6, 1.2, 3.4, 1)], z=-.3)
                s.extrude(glow('#b8ccf0', 1.2), arch_pts(1.6, 2.2, 8, 1), .05, y=1.2, z=-.5, b=0); archway(s, T2, 1.6, 2.2, .25, .5, 1, y=1.2, z=-.1)
                s.box(T2, 0, 1.05, 0, 2.2, .18, .8); s.box(T2, 0, 1.2, -.4, .08, 3, .08, b=0)
            else:
                s.box(W, 0, 0, -.3, seg + .6, 7, .6, b=0)
                stones(s, T2, -seg / 2, seg / 2, .3, 6, 0, .06, .6, .2, holes=[(0, 2.6, 0, 4)] if i in (0, 5, 7) else ())
            s.solid(0, 0, -.3, seg + .4, 7, .6, surface='stone')
            s.box(T2, 0, 0, .05, seg, .4, .2, b=.03); s.box(T2, 0, 6.6, .1, seg + .2, .4, .4, b=.04)
        b = a + PI / n
        column(s, T2, math.sin(b) * (r + .1), 0, math.cos(b) * (r + .1), .25, 6.8, n=8)
        s.tube(T2, [(math.sin(b) * rr, 7 + hh, math.cos(b) * rr) for rr, hh in ((r, 0), (r * .85, 1.8), (r * .55, 3.2), (r * .2, 4))], .18, 5)
    s.lathe(W.k(.8), [(r * .2, 11), (r * .55, 10.3), (r * .87, 8.9), (r + .4, 7)], n=24)
    s.cyl(glow('#8090c0', 1.5), 0, 11.2, 0, r * .25, .1, n=12, b=0)
    s.solid(0, 8, 0, 16, .5, 16, surface='stone', tag='ceiling')
    # The bed lies side-on beneath the window under a green canopy.
    s.box(T2, 0, 0, -6.2, 5.4, .12, 3.6, b=.04)
    with s.at(0, .12, -5.6, PI / 2):
        GV = M('velvet', '#356a40')
        bed(s, 1.8, 2.6, .65, M('wood_plank', '#c09070'), M('silk', '#c8d4ec'), pillow=M('linen', '#ffffff'))
        # a wide open canopy frame around the bed
        cw, cl, chh = 1.5, 2.1, 3.8
        for sx in (-1, 1):
            for sz in (-1, 1):
                s.cyl(DARK, sx * cw, 0, sz * cl, .09, chh, .07, n=8); s.ball(GOLD, sx * cw, chh + .15, sz * cl, .13, n=8)
                drape(s, GV, .8, chh - .3, sx * cw, 0, sz * cl * .85, folds=5, tie=.55, yaw=PI / 2)
        for sx in (-1, 1):
            s.box(GV, sx * cw, chh - .1, 0, .12, .4, cl * 2 + .1, b=.02); s.box(GOLD, sx * cw, chh - .14, 0, .14, .06, cl * 2 + .1, b=0)
            with s.at(sx * cw, 0, 0, PI / 2): drape(s, GV, cl * 2, .45, 0, chh - .55, 0, folds=14, nv=2)
        for sz in (-1, 1):
            s.box(GV, 0, chh - .1, sz * cl, cw * 2, .4, .12, b=.02); drape(s, GV, cw * 2, .45, 0, chh - .55, sz * cl, folds=10, nv=2)
        drape(s, M('silk', '#e0e8f8', sss=.6), cl * 2, chh - .4, cw, .1, 0, folds=12, amp=.05, yaw=PI / 2)
        s.solid(0, 0, 0, 2.0, 1, 2.8, nocam=True)
    s.solid(0, 0, -7.3, 6, 6, 1.6, surface='stone', nocam=True)
    for sg in (-1, 1):
        with onring(s, PI - sg * .52, r, 2.6): torch(s, True)
        with s.at(sg * 2.6, 0, -6.4): candelabra(s, 1.8, 3, GOLD)
    s.light(0, 4.5, -7, '#b8d0ff', 24, 14, halo=.3); s.light(1, 3, -3, '#d8e0ff', 16, 12, halo=0)
    # door
    with onring(s, 0, r):
        archway(s, T2, 2.2, 2.4, .35, .6, .6, z=.1)
        with s.prop('door', 0, 0, .15, size=(2.2, 3.4, .2), pivot=(-1.1, 0, 0), hinge=-1.6): door(s, 2.2, 3.7, DARK, arch=1, pointed=.6, t=.12)
        s.extrude(BLACK, arch_pts(2.2, 2.4, 8, .6), .02, z=.03, b=0)
    for i in (2, 10):
        with onring(s, TAU * i / n, r, 3.0): torch(s, True)
    for i in (1, 11, 7):
        with onring(s, TAU * i / n, r - .15, 5.6): banner(s, 1.5, 3.4, '#3a5a8a', '#c8a860')
    with s.at(0, 0, .5): rug(s, 4.4, 6, '#4a3a5a', '#8a7a58')
    # dressing table with flowers, mirror, chest, books
    with onring(s, TAU * 8 / n, r - .8):
        table(s, 1.8, .8, .9, DARK, solid=True)
        with s.at(.5, .9, 0): pot(s, .14, .35, M('ceramic'), 1)
        with s.at(-.5, .9, 0): candle(s, .25)
    with onring(s, TAU * 10 / n, r - .5):
        s.box(GOLD, 0, 0, 0, 1.3, .1, .5); s.extrude(GOLD, arch_pts(1.2, 1.5, 10), .08, y=.3, b=.02); s.extrude(gloss('#a8c0d8', metal=.8, rough=.1), arch_pts(1.0, 1.4, 10), .1, y=.4, b=0)
        for sg in (-1, 1): s.box(GOLD, sg * .65, 0, 0, .08, 1.6, .08)
        s.solid(0, 0, 0, 1.3, 2, .5, nocam=True)
    with onring(s, TAU * 4 / n, r - .7): chest(s, 1.4, .7, .8, DARK); s.solid(0, 0, 0, 1.4, .8, .8, nocam=True)
    with onring(s, TAU * 9 / n, r - .4): shelf(s, 2, 2.4, .45, 4, DARK, 'books'); s.solid(0, 0, 0, 2, 2.4, .5, nocam=True)
    with onring(s, TAU * 2 / n, r - .8):
        table(s, 1.4, .8, .85, DARK, solid=True)
        with s.at(0, .85, 0): clutter(s, 1.2, 0, 'pots')
    # tally marks scratched on the wall
    with onring(s, TAU * 5 / n, r - .02, 1.0):
        for g in range(12):
            for k in range(4): s.box(paint('#c8c8c0'), -.9 + (g % 4) * .5 + k * .07, (g // 4) * .35, .05, .02, .25, .01, b=0)
            s.cbox(paint('#c8c8c0'), -.8 + (g % 4) * .5, (g // 4) * .35 + .12, .05, .36, .02, .01, rz=.5, b=0)
    with s.prop('debris', 1.5, 0, 2.5, size=(3, .5, 3), visible=False):
        rubble(s, W, 1.8, 14, .35)
        for i in range(5): s.cbox(DARK, jit(1.2), .1, jit(1.2), 1.4, .12, .2, yaw=rnd(0, 3), rz=jit(.2))
    s.export('assets/wilds/tower.glb')


def lair():
    s = Scene('lair', reach=4, bevel=.05)
    W = M('stone_castle', '#b09880'); T2 = M('stone_block', '#b8a088'); r = 30
    disc(s, M('flagstone', '#a89888', uv=.6), r + 2, 0, n=48)
    drum(s, W, r, 22, n=48, k=4)
    s.lathe(W.k(.7), [(0, 34), (12, 32), (24, 27), (r, 22)], n=32, sharp=90)
    for i in range(12):
        a = TAU * (i + .5) / 12; x, z = math.sin(a) * (r - 1.5), math.cos(a) * (r - 1.5)
        column(s, T2, x, 0, z, 1.3, 18, gothic=True)
        s.tube(T2, [(math.sin(a) * rr, hh, math.cos(a) * rr) for rr, hh in ((r - 1.5, 18), (26, 24), (20, 28.5), (12, 31.6), (2, 33.5))], .6, 6)
        with onring(s, TAU * i / 12, r - .1):
            if i == 0:
                archway(s, T2, 6, 6, .9, 1.4, .8, z=.4); s.extrude(BLACK, arch_pts(6, 6, 10, .8), .1, z=.3, b=0)
            else:
                s.flat = True; archway(s, T2, 8, 10, .7, .8, 1, z=.3, n=9); s.flat = False
                if i % 2: 
                    with s.at(0, 15, 1.0): banner(s, 3.5, 9, '#6a1420', '#c8a040')
    # hoards around the edge; the biggest behind Dragon
    heaps = [(0, -24, 11, 6), (-17, -18, 8, 4), (17, -18, 8, 4.5), (-23, -4, 6, 3), (22, -3, 7, 3.5), (20, 12, 5, 2.5), (-20, 14, 5, 2.2), (12, 22, 4, 1.8), (-12, 23, 4, 1.6)]
    for x, z, rr, h in heaps:
        with s.at(x, 0, z, rnd(0, 6)): treasure(s, rr, h, int(rr * 10))
        s.post(x, 0, z, rr * .75, h, 'metal', nocam=True)
    for x, z in ((-13, 11), (10, 4), (13, -8)):
        with s.at(x, 0, z): treasure(s, 2.2, 1.3, 30)
        s.post(x, 0, z, 1.5, 1.3, 'metal', nocam=True)
    for i in range(8):
        a, d = rnd(1.6, 4.7), rnd(12, 16)
        with s.at(math.sin(a) * d, 0, math.cos(a) * d): treasure(s, rnd(1.5, 3), .12, 0)
    for x, z, yaw in ((-16, 2, 1.2), (16, 5, -1.4), (8, -13, -.5), (-9, -12, .6)):
        with s.at(x, 0, z, yaw): chest(s, 1.8, 1, 1.1, DARK); s.blob(GOLD, 0, 1.0, 0, .7, (1.1, .4, .6), sub=2, rough=.3)
    with s.at(14, 0, -12, -.8): throne(s, k=1.6)
    for x, z in ((-6, 22), (6, 22), (-15, -8), (15, -9)):
        with s.at(x, 0, z): brazier(s, 1.8, .8, light=False)
        s.light(x, 4, z, '#ff9a40', 60, 24, flicker=.7, halo=.5); s.post(x, 0, z, .7, 2, 'metal', nocam=True)
    with s.prop('chandelier', 0, 13, -3, size=(7, 4, 7), surface='metal'):
        great_chandelier(s, 3.6, 18)
    s.light(0, 11, -3, '#ffc070', 260, 40, flicker=.3, halo=0, id='chand')
    s.light(-8, 6, 8, '#ffb070', 60, 25, halo=0); s.light(6, 8, -2, '#ffd8b0', 60, 25, halo=0)
    for x, z in ((-12, 0), (12, 8), (10, -14), (-4, 14)): big_chain(s, [(x, 31, z), (x, rnd(14, 20), z)], .7)
    # the chain Shrek swings on, tied off at a post
    with s.at(-9.5, 0, -1.5):
        s.cyl(T2, 0, 0, 0, .5, 1.4, .4, n=10); s.torus(IRON, 0, 1.1, 0, .5, .08, n=12)
    with s.prop('tether', -9.5, 1.1, -1.5, size=(1, 1, 1)):
        big_chain(s, [(0, 0, 0), (9.5, 16, -1.5)], .5, sag=1)
    s.export('assets/wilds/lair.glb')


def passage():
    G = Ground('wilds-passage', -1, -1, 1, 1, 1); L = G.L; Rt = L['route']; W = L['W']; lava = L['lava']
    s = Scene('passage', reach=3, bevel=.04)
    def seg(i): return Rt[i], Rt[i + 1]
    def corridor(a, b, h=7, torches=True, roof=True):
        (_, y0, z0), (_, y1, z1) = a, b; n = max(1, int(abs(z1 - z0) / 4))
        for k in range(n):
            za, zb = lerp(z0, z1, k / n), lerp(z0, z1, (k + 1) / n); ya, yb = lerp(y0, y1, k / n), lerp(y0, y1, (k + 1) / n)
            lo, hi = min(ya, yb) - 1, max(ya, yb) + h
            for sg in (-1, 1):
                s.box(KEEP, sg * (W / 2 + 1), lo, (za + zb) / 2, 1, hi - lo, abs(za - zb) + .05, b=0)
                s.box(KEEP2, sg * (W / 2 + .4), ya - .5, za, .6, h + .5, .7, b=.05)
            if roof:
                s.tube(KEEP2, [(px, max(ya, yb) + h - 2.5 + py * .6, za) for px, py in [arch_at(W / 2 + .4, 0, q / 10, .8) for q in range(11)]], .25, 5)
                s.box(KEEP.k(.7), 0, hi - .3, (za + zb) / 2, W + 3, .6, abs(za - zb) + .05, b=0)
            if torches and k % 2 == 0:
                sg = 1 if k % 4 == 0 else -1
                with s.at(sg * (W / 2 + .5), (ya + yb) / 2 + 2.6, (za + zb) / 2, -sg * PI / 2): torch(s, False)
                if k % 4 == 0 or (z0 < 0 and z0 > -20): s.light(sg * 1.5, (ya + yb) / 2 + 3.6, (za + zb) / 2, '#ff9a48', 22, 14, flicker=.8, halo=.2)
        for sg in (-1, 1): s.solid(sg * (W / 2 + 1), min(y0, y1) - 1, (z0 + z1) / 2, 1, abs(y1 - y0) + h + 1, abs(z1 - z0), surface='stone')
    def deck(a, b):
        (_, y0, z0), (_, y1, z1) = a, b
        if y0 == y1: s.box(KEEP, 0, y0 - 1.5, (z0 + z1) / 2, W + 1, 1.45, abs(z1 - z0), b=0); s.box(FLAG, 0, y0 - .1, (z0 + z1) / 2, W + 1, .1, abs(z1 - z0), b=0)
    for i in range(len(Rt) - 1): deck(*seg(i))
    # top landing and tower door
    corridor(*seg(0)); s.box(KEEP, 0, 23, 62.5, W + 3, 9, 1, b=0)
    with s.at(0, 24, 61.9, PI): archway(s, KEEP2, 2.6, 2.8, .4, .5, .6); door(s, 2.6, 4.4, DARK, arch=1, pointed=.6)
    # long stair
    (_, y0, z0), (_, y1, z1) = seg(1); n = 40
    stairs(s, KEEP2, 0, y1, z1, W + 1, n, (y0 - y1) / n, (z0 - z1) / n, solid=False)
    s.beam(KEEP, (0, y1 - 1, z1), (0, y0 - 1, z0), W + 1, 1.5, bev=0)
    corridor(*seg(1), torches=True)
    corridor(*seg(2))
    # open bridge over the lava
    (_, y, z0), (_, _, z1) = seg(3)
    for sg in (-1, 1):
        parapet(s, (sg * (W / 2 + .3), z0), (sg * (W / 2 + .3), z1), y, 1.1, .15)
        for z in range(int(z1) + 4, int(z0), 8): pinnacle(s, KEEP2, sg * (W / 2 + .3), y, z, .4, 3)
    for k in range(3):
        zc = lerp(z0, z1, (k + .5) / 3)
        with s.at(0, y - 12, zc, PI / 2): arch_fill(s, KEEP, 9, 3, 10.6, W, .7)
        s.box(KEEP, 0, lava - 2, zc - 5.3, W, y - lava - 9, 2, b=0)
    s.flat = True
    gothic_tower(s, -16, lava, 8, 7, 60, 24); gothic_tower(s, 20, lava, -4, 6, 52, 22); gothic_tower(s, 24, lava, 30, 5, 45, 20, broken=True); gothic_tower(s, -22, lava, -24, 6, 50, 20)
    for sg in (-1, 1):
        with s.at(sg * 45, lava - 2, -10, -sg * PI / 2): arcade(s, -100, 100, 60, 8, 4, 34, broken=.3)
    s.flat = False
    s.light(0, 4, 4, '#ff5a18', 300, 40, flicker=.3, halo=.3)
    # gallery with suits of armour
    corridor(*seg(4), h=8)
    for k in range(6):
        z = -15 - k * 4.4; sg = 1 if k % 2 else -1
        with s.at(sg * (W / 2 + .1), 16, z, -sg * PI / 2):
            s.box(KEEP2, 0, 0, -.3, .9, .3, .7); 
            with s.at(0, .3, -.3): armor(s, lying=False); s.rod(WOOD, (.5, 0, .1), (.5, 2.6, .1), .025, n=4); s.cyl(STEEL, .5, 2.6, .1, .05, .3, 0, n=4)
        with s.at(-sg * (W / 2 + .45), 21.5, z, sg * PI / 2): banner(s, 1.3, 3, '#5a1820', '#a08850')
    # chute
    (_, y0, z0), (_, y1, z1) = seg(5)
    s.beam(FLAG, (0, y0 - .5, z0), (0, y1 - .5, z1), W + 1, 1, bev=0)
    corridor(*seg(5), h=6)
    corridor(*seg(6), h=8); s.box(KEEP, 0, 3, -86.5, W + 3, 10, 1, b=0)
    with s.at(0, 4, -85.9): archway(s, KEEP2, 4, 3.5, .5, .6, .8); s.extrude(glow('#8090c0', .8), arch_pts(4, 3.5, 10, .8), .05, z=.03, b=0)
    for z, y in ((20, 16), (-12, 16)):
        with s.at(0, y, z): archway(s, KEEP2, W + .6, 4.2, .6, 1.2, .6); s.box(KEEP, 0, 9, 0, W + 3, 3, 1.2, b=0)
    s.export('assets/wilds/passage.glb')


if __name__ == '__main__':
    run({'keep': keep, 'tower': tower, 'lair': lair, 'passage': passage})
