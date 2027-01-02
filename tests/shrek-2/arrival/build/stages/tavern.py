"""The Poison Apple: fieldstone walls, crooked timbers, a wall of painted casks behind the bar."""
from furnish import *

STONE, BEAM, WOOD, BAR, IRON = '#8e8478', '#5e4a3a', '#7a5c44', '#6a4630', '#3a3634'
TABLES = [(-4, 2.5, 0.8), (4.5, 3, 0.8), (5, -0.5, 0.7)]
LAMPS, POOLS = [], []
AO = dict(rays=12, dist=2.4, strength=0.72, ground=-0.02, lights=POOLS, base=(.55, .53, .58), gain=1.8)


def lamp(k, p, s=1.0, reach=5.0, c='#ffb060'):
    w = [round(float(v), 2) for v in k.world(p)]; LAMPS.append(w); POOLS.append((tuple(w), c, s, reach))


def hung(k, x, y, z, top=5.0, s=1.3):
    with k.use('iron', IRON): k.rod((x, y + 0.5 * s, z), (x, top, z), 0.012, n=4, cap=False)
    cage_lantern(k, x, y, z, s, '#e89a48'); lamp(k, (x, y + 0.2 * s, z), 1.0, 5)


def wall_lamp(k, x, y, z=0.0, s=1.2):
    with k.at(x, y, z):
        with k.use('iron', IRON):
            fbox(k, 0, -.1, 0, .12, .8, .03); k.rod((0, .68, 0), (0, .68, .42), .018, n=4)
            k.tube(spline([(0, .3, .02), (0, .55, .1), (0, .67, .3)], 3), .012, 4, cap=False)
        cage_lantern(k, 0, .68 - .52 * s, .36, s, '#e89a48'); lamp(k, (0, .68 - .34 * s, .45), 1.1, 4.5)


def skull_candle(k, x, y, z, yaw=0, s=1.2):
    skull_(k, x, y, z, yaw, s)
    with k.use('wax', '#d8c8a0'): revolve(k, [(.07 * s, 0), (.05 * s, .02 * s), (0, .025 * s)], x, y + .18 * s, z, 8, wob=.25)
    taper(k, x, y + .19 * s, z, .1 * s, .028 * s, c='#d8c8a0')


def leaded(k, cx, y0, w, h, c='#262e48', depth=.25):
    """A deep-set window with diamond leading. Returns its outline."""
    o = opening(cx, y0, w, h, 'round', 10)
    with k.use('glow', c): k.shape(o, -depth)
    with k.use('iron', IRON):
        bar(k, (cx, y0), (cx, y0 + h), .05, -depth, .05); bar(k, (cx - w / 2, y0 + h * .5), (cx + w / 2, y0 + h * .5), .05, -depth, .05)
        with k.fine():
            top = y0 + h - w / 2
            for i in range(-6, 12):
                for sg in (-1, 1):
                    # clip a diagonal to the rectangular part
                    pts = []
                    for t in np.linspace(0, 1, 13):
                        px, py = cx + sg * (t - .5) * w, y0 + i * .28 + t * w
                        inside = py >= y0 and (py <= top or math.hypot(px - cx, py - top) <= w / 2)
                        if inside: pts.append((px, py))
                    if len(pts) > 1: flat_bar(k, pts[0], pts[-1], .018, -depth + .02)
    hewn(k, (cx - w / 2 - .2, y0 - .07, .02), (cx + w / 2 + .2, y0 - .07, .02), .3, .14, BEAM, .005)
    return o


def door_frame(k, cx, w, h):
    """Massive pegged jambs and lintel."""
    for s in (-1, 1): hewn(k, (cx + s * (w / 2 + .14), 0, .06), (cx + s * (w / 2 + .12), h + .05, .06), .3, .34, BEAM, .012, up=(0, 0, 1))
    hewn(k, (cx - w / 2 - .5, h + .2, .08), (cx + w / 2 + .5, h + .22, .08), .38, .4, BEAM, .015)
    with k.use('rough', '#4a3a2c'):
        o = opening(cx, 0, w, h, 'seg'); k.prism([(cx - w / 2, h + .02)] + o[1:-1] + [(cx + w / 2, h + .02)], -.3, .05)
    with k.use('iron', IRON), k.fine():
        for s in (-1, 1):
            for dx in (-.06, .06):
                for dy in (-.08, .08): fbox(k, cx + s * (w / 2 + .13) + dx, h + .2 + dy, .27, .05, .05, .03)


def trophy(k, x, y, z=0.0, kind='bull', s=1.0):
    with k.at(x, y, z, sc=s):
        with k.use('walnut', '#5a3424'): relief(k, [(0, -.5), (.32, -.3), (.4, .1), (.36, .42), (0, .5), (-.36, .42), (-.4, .1), (-.32, -.3)], 0, .06, .015)
        put(k, kind, 0, .02, .05, h=.75, wall=True)


def sword(k, x, y, z, a, L=1.3):
    with k.at(x, y, z, rz=a):
        with k.use('pewter', '#a8a8b0'): k.prism([(-.035, -L * .3), (.035, -L * .3), (.025, L * .5), (0, L * .6), (-.025, L * .5)], -.008, .008)
        with k.use('brass', '#8a6a38'): k.box(0, -L * .3 - .04, 0, .28, .04, .04, b=0); k.ball(0, -L * .3 - .27, 0, .035, n=6)
        with k.use('leather', '#3a2a20'): k.cyl(0, -L * .3 - .25, 0, .02, .21, n=6)


def build(k):
    k.wear = 0.12; k.minbevel = .15; LAMPS.clear(); POOLS.clear()
    k.alias = {**FOLD, 'metal': 'iron', 'steel': 'pewter', 'food': 'wax', 'crust': 'rough', 'wood': 'rough', 'rope': 'weave', 'weave': 'weave', 'fabric': 'weave', 'paper': 'weave', 'petal': 'weave', 'soot': 'ash', 'glaze': 'gloss', 'gold': 'brass', 'brass': 'brass', 'leather': 'cloth', 'bark': 'rough', 'paint': 'ash'}
    interior(k); backroom(k); exterior(k); grounds(k)
    k.extras['lamps'] = LAMPS


def interior(k):
    R = Room(k, -9, -7, 9, 7, 5)
    with k.use('flags', '#706860', uv=1.6):
        R.floor(.8); k.face((-1, 0, 7.4), (2, 0, 0), (0, 0, -0.4)); k.face((9, 0, -0.2), (0.3, 0, 0), (0, 0, -1.6))
    front = opening(0, 0, 2, 2.8, 'seg'); bu = R.u('e', -1); back = opening(bu, 0, 1.6, 2.8, 'seg')
    wins = {'s': [(-5.2, 1.4, 1.4, 1.6), (5.2, 1.4, 1.4, 1.6)], 'e': [(R.u('e', 3.6), 1.4, 1.3, 1.6)], 'w': [(R.u('w', z), 1.5, 1.3, 1.6) for z in (-3.6, 3.8)], 'n': []}
    holes = {'s': [front], 'e': [back], 'w': [], 'n': []}
    for sd in 'nsew':
        with R.side(sd) as w:
            hs = holes[sd] + [leaded(k, *q) for q in wins[sd]]
            with k.use('fieldstone', STONE, uv=1.2), k.shaded(weather(0, 1.6, .3, .08, .5)): wallskin(k, -w / 2, w / 2, 0, 5, hs, .35, cell=.9)
    with k.use('boards', '#4e4034'): R.ceiling(1.5)

    # crooked timber frame
    for x in (-6, -3, 0, 3, 6): hewn(k, (x, 4.78, -7), (x, 4.78, 7), .32, .4, BEAM, .03, 8)
    with k.fine():
        for i in range(9): hewn(k, (-9, 4.92, -6 + i * 1.5), (9, 4.92, -6 + i * 1.5), .14, .16, '#4e3e30', .01, 2)
    for z in (-1.8, 4.8):
        hewn(k, (-9, 4.35, z), (9, 4.35, z), .38, .42, BEAM, .03, 10)
        for f in (-1, 1): brace(k, (f * 8.85, 2.9, z), (f * 7.4, 4.2, z), (f * .25, .3, 0), .2, BEAM)
    posts = {'n': (-8.8, -5.4, 5.4), 's': (-8.8, -7.0, -3.4, 3.4, 7.0, 8.8), 'e': (-6.8, -3.0, 1.0, 2.4, 5.0, 6.8), 'w': (-6.8, -5.2, -2.2, 2.2, 5.2, 6.8)}
    for sd in 'nsew':
        with R.side(sd) as w:
            hewn(k, (-w / 2, 3.5, .1), (w / 2, 3.5, .1), .24, .3, BEAM, .02, 8)
            for u in posts[sd]:
                hewn(k, (u, 0, .1), (u, 5, .1), .32, .26, BEAM, .015, 5, up=(0, 0, 1))
                for f in (-1, 1):
                    if abs(u + f) < w / 2: brace(k, (u, 2.6, .1), (u + f * .8, 3.4, .1), (f * .12, .18, 0), .15, BEAM)

    with R.side('s'):
        door_frame(k, 0, 2, 2.8)
        wall_lamp(k, -1.9, 2.2); wall_lamp(k, 1.9, 2.2)
        trophy(k, 0, 4.15, .05, 'bull', 1.1)
        bill(k, 'wanted', -2.6, 1.7, .5, tilt=.05); bill(k, 'notice', 2.65, 1.75, .45, tilt=-.06); bill(k, 'wanted', 2.95, 1.25, .36, tilt=.08)
        placard(k, 'sign0', -5.2, 3.95, 1.6, z=.0, tilt=.02)
        # dartboard and a shelf of tankards
        with k.at(7.9, 1.8, .02):
            with k.use('rough', '#4a3a2c'), k.at(rx=PI / 2): k.cyl(0, 0, 0, .34, .06, n=20)
            printq(k, 'darts', 0, 0, .6, .6, .065, .9, 'disc')
        with k.at(-7.9, 0, 0):
            shelf(k, 1.2, 1.7, .3, WOOD)
            with detail(.6):
                for i in range(5): tankard(k, -.45 + i * .22, 1.7, .16, i, foam=False)
    with R.side('e'):
        door_frame(k, bu, 1.6, 2.8)
        placard(k, 'sign1', bu, 3.95, 1.5, tilt=-.03)
        wall_lamp(k, 1.7, 2.3)
        for a in (-.7, .7): sword(k, 5.9, 2.2, .06, a)
        put(k, 'shield', 5.9, 2.2, .1, h=1.1, wall=True)
        placard(k, 'menu', 1.7, 1.55, .6, .9, tilt=.03)
        with k.fine(): trophy(k, -4.3, 2.5, 0, 'lion', 1.0)
    with R.side('w'):
        wall_lamp(k, R.u('w', 2.2), 2.2, .22); wall_lamp(k, R.u('w', -2.2), 2.2, .22)
        # ship's wheel over the piano
        with k.at(0, 2.45, .12, rx=PI / 2, sc=.75), k.use('walnut', '#7a5030'):
            k.torus(0, 0, 0, .55, .05, 24, 6); k.torus(0, 0, 0, .4, .025, 20, 4); k.cyl(0, -.06, 0, .12, .12, n=10)
            for i in range(8):
                with k.at(yaw=i * TAU / 8, rz=-PI / 2): k.lathe([(.03, .1), (.025, .3), (.035, .45), (.03, .6), (.04, .7), (.02, .82), (0, .84)], n=6, hard=70)
        with k.at(0, 2.45, .2, rx=PI / 2), k.use('brass', '#a8844a'): k.cyl(0, 0, 0, .06, .03, n=10)
        bill(k, 'map', 6.0, 1.8, .9, tilt=.04); bill(k, 'wanted', -6.0, 1.9, .5, tilt=-.05)
        placard(k, 'sign3', -3.6, 4.1, 1.5, tilt=.02)

    counter(k); backbar(k); piano(k)

    # tables with stools on the free sides
    for ti, (x, z, r) in enumerate(TABLES):
        with k.at(x, 0, z, ti * 1.3):
            n = 6
            for i in range(n):  # round top sawn from planks
                a0, a1 = -r + 2 * r * i / n + .004, -r + 2 * r * (i + 1) / n - .004
                xs = np.linspace(a0, a1, 5); zz = lambda q: math.sqrt(max(0, r * r - q * q))
                o = [(q, -zz(q)) for q in xs] + [(q, zz(q)) for q in xs[::-1]]
                with k.use('rough', k.vary('#86664a', .12)): k.slab(o, .82, .9, b=.012)
            with k.use('rough', BEAM): turned(k, 0, .08, 0, .75, .13, 'bulb', 10)
            hewn(k, (-r * .65, .06, 0), (r * .65, .06, 0), .16, .12, BEAM, .005); hewn(k, (0, .065, -r * .65), (0, .065, r * .65), .16, .12, BEAM, .005)
        tankard(k, x + .3, .9, z + .2, ti); tankard(k, x - .35, .9, z - .1, ti + 2, foam=ti != 1)
        flagon(k, x + .1, .9, z - .35, ('#2a4a2a', '#5a3418', '#4a1a20')[ti], 1.2, ti, True)
        flagon(k, x - .1, .9, z + .3, '#2a4a2a', .8, 0); taper(k, x - .1, 1.15, z + .3, .1, .025, c='#d8c8a0')
        glowpt(k, (x - .1, 1.28, z + .3), .4); POOLS.append(((x - .1, 1.5, z + .3), '#ffb060', .8, 2.5))
        for i in range(4): printf(k, 'cards', x + .2 + i * .05, .903 + i * .002, z - .05, .07, .1, i * .4)
        if ti == 0: put(k, 'wplate', x - .2, .9, z - .4, w=.3)
        if ti == 2: put(k, 'wbowl', x - .15, .9, z - .4, w=.24)
        if ti == 1: stonejug(k, x + .45, .9, z - .3, '#7a6450', .8)
        for a in ((PI, 2.2), (PI, 1.6), (PI, -1.6))[ti]:
            with k.at(x + math.sin(a) * (r + 0.35), 0, z + math.cos(a) * (r + 0.35), a): joint_stool(k, .22, .5, WOOD)
    with k.at(-5, 0, 6.55, PI): settle(k, 2.4, .48, .45, WOOD, True)
    with k.at(-8.55, 0, 3.9, PI / 2): settle(k, 2.2, .48, .45, WOOD, True)

    # kegs and stores
    put(k, 'barrel', -8.2, 0, 6.2, .4, h=1.15); put(k, 'barrel', 8.2, 0, 6.2, 2, h=1.15); candle_cluster(k, 8.2, 1.13, 6.2, 3, 1.2)
    for i, (x, z) in enumerate(((-8.3, -6.3), (-7.4, -6.4), (-8.4, -5.4))):
        with k.at(x, 0, z, i): cask(k, .42, 1.1)
    lying_cask(k, -8.0, 1.08, -6.2, .36, .8, .6, 'cask3', False)
    put(k, 'crate', -6.4, 0, -6.5, .2, w=1.1)
    sack_(k, -5.75, 0, -6.6, 1.0, '#8a7a5c', .4); put(k, 'bucket', -7.7, 0, -5.1, 1, h=.55)

    hearth(k)
    # soup pot in the corner
    with k.at(8.5, 0, 4.6, -PI / 2):
        trestle(k, 1.2, .7, .8, WOOD); kettle(k, 0, .8, 0, .28, '#6a7a38')
        for i in range(4):
            ex, ez = .12 * math.cos(i * 1.7), .12 * math.sin(i * 1.7)
            with k.use('gloss', '#e8e4d0'): k.ball(ex, 1.08, ez, .035, n=8)
            with k.use('gloss', '#2a3a1a'): k.ball(ex, 1.1, ez + .022, .016, n=6)
        with k.use('rough', WOOD): k.rod((.1, 1.0, 0), (.35, 1.4, .1), .015, n=5)

    # upper gallery along the west wall
    with k.use('boards', '#5a4636'): k.box(-8.3, 3.5, 0, 1.4, .15, 4.6, b=.02)
    hewn(k, (-7.62, 3.55, -2.35), (-7.62, 3.55, 2.35), .16, .26, BEAM, .01)
    hewn(k, (-7.65, 4.3, -2.3), (-7.65, 4.3, 2.3), .1, .1, BEAM, .02)
    for i in range(10): hewn(k, (-7.65, 3.6, -2.25 + i * .5 + k.r.uniform(-.04, .04)), (-7.65, 4.3, -2.25 + i * .5), .06, c=BEAM, wob=0, seg=1)
    for z in (-2.1, 2.1): brace(k, (-8.9, 2.8, z), (-7.75, 3.5, z), (-.1, .25, 0), .16, BEAM)
    with k.at(-8.4, 3.65, -1.3): cask(k, .32, .8, n=12)
    sack_(k, -8.3, 3.65, 1.2, 1.1, '#8a7a5c', 1)

    onions(k, -5.6, 3.2, -1.8, 4.15, 6, '#b8a080'); onions(k, 5.8, 3.2, 4.8, 4.15, 6, '#a06050')
    for x in (-6.6, -6.2, 6.3, 6.7): herbs(k, x, 3.85, 4.8 if x < 0 else -1.8, 4.15, '#6a6a3a', 7)
    # tattered colours slung from the beams
    for x, z, c in ((-1.5, -1.8, '#5a1e22'), (1.5, 4.8, '#2e3a2a'), (-5.0, 4.8, '#3a2a4a'), (5.0, -1.8, '#4a3a1e')):
        with k.at(x, 0, z + .2):
            with k.use('weave', c):
                G = hang(k, -.4, .4, 2.95, 4.2, 0, 3, .04, rows=5, per=4, both=True)
            with k.use('weave', '#8a7448'): k.grid(G[1:2 + 1] + (0, 0, .006))
    for x, z in ((-3.5, 1.5), (3.5, 1.5)): wheel_light(k, x, 3.4, z)
    hung(k, -2.6, 3.0, -3.6); hung(k, 2.6, 3.0, -3.6); hung(k, -6.6, 2.9, -1.8, 4.2, 1.1)
    for (x, z, yaw) in ((-8.9, 6.9, PI * 0.75), (8.9, 6.9, -PI * 0.75), (-8.9, -6.9, PI * .25)):
        with k.at(x, 4.9, z, yaw), k.fine(): cobweb(k, 0, 0, 0.1, 1.3, -PI * 0.75, PI / 2)

    doors(k)


def wheel_light(k, x, y, z, r=1.0):
    with k.at(x, y, z, rz=PI / 2): wheel(k, 0, 0, 0, r, .1, 10, BEAM, fam='rough')
    with k.use('iron', IRON):
        k.cyl(x, y - .04, z, r + .005, .08, n=24, cap=False)
        for i in range(3): a = i * TAU / 3; k.rod((x + math.cos(a) * r * .95, y, z + math.sin(a) * r * .95), (x, y + 1.1, z), .012, n=4, cap=False)
        k.rod((x, y + 1.1, z), (x, 5, z), .02, n=4, cap=False)
    for i in range(8):
        a = i * TAU / 8; px, pz = x + math.cos(a) * r * .93, z + math.sin(a) * r * .93
        with k.use('iron', IRON): k.lathe([(.02, 0), (.07, .02), (.07, .03)], px, y + .05, pz, 8)
        taper(k, px, y + .07, pz, .14 + .05 * (i % 3), .032, c='#d8c8a0', drip=i % 2 == 0)
    lamp(k, (x, y + .2, z), 1.5, 8)


def counter(k):
    with k.at(0, 0, -4):
        with k.use('boards', '#6e4c36'): k.face((-4.95, .12, .36), (9.9, 0, 0), (0, .9, 0), 1.0)
        with k.use('rough', '#4a3426'):
            k.box(0, 0, 0, 10, .14, .8, b=.02); k.box(0, .1, -.02, 9.9, .92, .74, b=0, skip='s')
            for i in range(11): hewn(k, (-4.95 + i * .99, .12, .38), (-4.95 + i * .99, 1.0, .38), .1, .08, '#5a3e2c', .004, 1, up=(0, 0, 1))
            with k.fine():
                for i in range(10): bracket(k, -4.45 + i * .99, 1.02, .36, .16, .13, .08)
        for i in range(3): plank(k, 0, 1.01, -.3 + i * .33, 10.2, .09, .33, '#6e4a32', .02, 'walnut')
        with k.use('brass', '#9a7a40'):
            k.rod((-4.9, .2, .58), (4.9, .2, .58), .025, n=8)
            for i in range(6): k.rod((-4.8 + i * 1.92, .2, .38), (-4.8 + i * 1.92, .2, .58), .015, n=4, cap=False)
        # taps and clutter kept away from the seats in the middle
        for x in (-3.2, 2.9):
            with k.use('walnut', '#4a3020'): k.box(x, 1.1, -.25, .75, .08, .16, b=.015)
            for i in (-1, 0, 1):
                px = x + i * .22
                with k.use('brass', '#a8844a'):
                    k.lathe([(.04, 0), (.02, .04), (.018, .2), (.03, .22)], px, 1.18, -.25, 8); k.tube([(px, 1.33, -.25), (px, 1.34, -.32), (px, 1.29, -.35)], .012, 5)
                with k.use('gloss' if i else 'walnut', ('#c8b898', '#5a2a20', '#2a3a2a')[i + 1]): k.lathe([(.015, 0), (.028, .08), (.022, .16), (0, .19)], px, 1.4, -.25, 8, hard=70)
        for i, x in enumerate((-4.5, -2.6, 2.4, 4.4)): tankard(k, x, 1.1, .15 + k.r.uniform(-.1, .1), i * 1.7, foam=i % 2 == 0)
        for x in (-2.2, 4.0):
            cage_lantern(k, x, 1.1, -.15, .7, '#e89a48'); glowpt(k, (x, 1.22, -.15), .5); POOLS.append(((x, 1.5, -4.15), '#ffb060', .7, 3))
        flagon(k, -4.75, 1.1, -.2, '#2a4a2a', 1.2, 0, True); flagon(k, 4.75, 1.1, -.1, '#4a1a20', 1.3, 1); flagon(k, 4.6, 1.1, -.28, '#5a3418', 1.1, 3)
        skull_candle(k, -4.2, 1.1, -.2, .3, 1.1)
        with k.use('weave', '#8a8070'): soft(k, -3.75, 1.1, -.2, .3, .03, .2, .012, 1)
    for x in (0, -3, 3, -4.3, 4.6):
        with k.at(x, 0, -3.05, x): joint_stool(k, .23 if x == 0 else .21, .75, WOOD)


def backbar(k):
    """Kept behind z=-6.4. Stacked casks with painted heads in the middle, bottle shelves either side."""
    with k.at(0, 0, -7):
        with k.use('rough', '#4e3424'): k.box(0, 0, .27, 10, .98, .54, b=0, skip='nb')
        with k.use('boards', '#5e4232'): k.face((-5, .05, .545), (10, 0, 0), (0, .9, 0), 1.2)
        plank(k, 0, .96, .3, 10.1, .07, .62, '#6a4a34')
        with k.use('boards', '#3e3028'): k.face((-5, 1.0, .03), (10, 0, 0), (0, 2.6, 0), 1.0)
        for x in (-5, -2.3, 2.3, 5): hewn(k, (x, 1.0, .3), (x, 3.5, .3), .16, .5, BEAM, .006, 3, up=(0, 0, 1))
        hewn(k, (-5.2, 3.6, .3), (5.2, 3.6, .3), .62, .24, BEAM, .02, 6)
        # the cask wall
        i = 0
        for row, (y, xs) in enumerate(((1.05, (-1.65, -.55, .55, 1.65)), (2.0, (-1.1, 0, 1.1)))):
            for x in xs:
                lying_cask(k, x, y, .3, .53, .62, 0, f'cask{(0, 1, 2, 0, 3, 0, 1)[i]}', row == 0, c='#6a4c34', n=16); i += 1
        skull_candle(k, -1.95, 2.15, .4, .4, 1.4); skull_candle(k, 1.95, 2.15, .4, -.4, 1.4)
        for x in (-1.95, 1.95): plank(k, x, 2.1, .35, .5, .05, .4, BEAM)
        placard(k, 'sign2', -1.1, 3.28, 1.0, .25, .1, .03); placard(k, 'sign3', 1.1, 3.28, 1.0, .25, .1, -.03)
        # shelves
        for s in (-1, 1):
            cx = s * 3.65
            for j, y in enumerate((1.03, 1.6, 2.15, 2.75)):
                if j: plank(k, cx, y - .05, .22, 2.55, .05, .4, '#5e4030', b=0)
                with detail(.6), k.fine(j == 3):
                    if s < 0 and j == 1:
                        crockery2(k, 1.3, y, .22, cx - .6, 'bar'); kettle(k, cx + .6, y, .24, .15, '#3a8a30', True); glowpt(k, (cx + .6, y + .2, .24), .3, '#60d040')
                    elif s > 0 and j == 2:
                        crockery2(k, 1.5, y, .22, cx + .5, 'bar'); put(k, 'pot', cx - .75, y, .24, h=.32)
                    elif j == 0:
                        crockery2(k, 2.4, y, .25, cx, 'rustic')
                    else: crockery2(k, 2.4, y, .22, cx, 'bar')
                if j == 3:
                    with k.coarse(), k.use('gloss', '#3a4a30'):
                        for q in range(8): k.cyl(cx - 1.05 + q * .3, y, .22, .05, .3, .02, 5)
        placard(k, 'sign4', 0, 4.25, 1.9, .95, .05)
        for x in (-3.6, 3.6): lying_cask(k, x, 3.72, .4, .36, .7, 0, 'cask2' if x < 0 else 'cask1', False, n=14)
        POOLS.append(((0, 2.6, -5.8), '#ffb070', 1.0, 6)); POOLS.append(((-3.6, 2.4, -6.0), '#ffb070', .7, 4)); POOLS.append(((3.6, 2.4, -6.0), '#ffb070', .7, 4))


def piano(k):
    """Battered upright. Keys reach out under the player's hands at x=-6.6."""
    with k.at(-7.55, 0, 0, PI / 2):
        w, top, kz = 1.6, 1.4, .62  # kz: front edge of the keys
        c = '#4e3428'
        with k.use('walnut', c):
            k.box(0, 0, -.1, w, top, .6, b=.02); k.box(0, top, -.08, w + .1, .07, .72, b=.02)
            k.box(0, .6, .42, w, .09, .5, b=.015); k.box(0, .69, kz + .03, w - .2, .05, .04, b=.01)
            for s in (-1, 1):
                k.box(s * (w / 2 - .06), .69, .42, .12, .14, .5, b=.02)
                turned(k, s * (w / 2 - .07), .08, kz - .04, .52, .045, 'baluster', 8); k.box(s * (w / 2 - .07), 0, .4, .12, .08, .5, b=.01)
            with k.at(0, 0, .2):
                panel(k, 0, 1.1, 1.25, .44, 0, .02, .04); panel(k, 0, .33, 1.25, .4, 0, .02, .04)
            k.box(0, .69, .27, w - .2, .16, .14, b=.01); k.box(0, .9, .3, .8, .03, .16, b=0)
        with k.use('wax', '#d8ccb0'): k.box(0, .69, kz - .12, w - .26, .03, .24, b=0)
        n = 36; kw = (w - .26) / n
        with k.use('gloss', '#161412'):
            for i in range(n - 1):
                x = -(w - .26) / 2 + (i + 1) * kw
                if i % 7 not in (2, 6): k.box(x, .72, kz - .17, kw * .55, .022, .14, b=0, skip='b')
                with k.fine(): k.face((x - .0015, .7205, kz), (.003, 0, 0), (0, 0, -.24))
        with k.at(0, 1.1, .3, rx=-.25):
            for s in (-1, 1): printq(k, 'music', s * .16, 0, .3, .34, 0, .9)
        with k.use('brass', '#9a7a40'):
            for s in (-1, 1): k.box(s * .06, .06, .3, .04, .02, .2, b=0)
        skull_candle(k, .5, top + .07, -.1, -.3, 1.3); flagon(k, .2, top + .07, -.25, '#2a4a2a', 1.2, 0, True); tankard(k, -.5, top + .07, -.25, 1)
        glowpt(k, (.5, top + .45, -.1), .4)
    with k.at(-6.62, 0, 0, -PI / 2): settle(k, .95, .5, .42, '#5a4030')


def hearth(k):
    with k.at(7.9, 0, -5.9, -PI / 4):
        o = opening(0, 0, 1.6, 1.35, 'seg', 8)
        with k.at(0, 0, .5):
            with k.use('fieldstone', '#7a7068', uv=.8):
                skin(k, -1.4, 1.4, 0, 1.7, [o], 1.0)
                for s in (-1, 1): k.box(s * 1.4, 0, -.8, .02, 1.7, 1.6, b=0)
                k.box(0, 1.7, -1.0, 2.4, 3.3, 1.4, b=0, top=(.7, 1))
            with k.fine():
                stones(k, -1.4, -.85, 0, 1.7, 0, '#7a7068', .4, .1); stones(k, .85, 1.4, 0, 1.7, 0, '#7a7068', .4, .1)
                with k.use('rock', '#7a7068', uv=.35):
                    for i in range(1, len(o) - 1):
                        px, py = o[i]; cobble(k, px * 1.12, py + .17, 0, .14, .17, .1)
            with k.use('ash', '#3a302a'): k.face((-.9, 0, -.95), (1.8, 0, 0), (0, 1.5, 0)); k.face((-1.1, .02, .4), (2.2, 0, 0), (0, 0, -1.4))
            hewn(k, (-1.6, 1.8, -.05), (1.6, 1.82, -.05), .45, .24, BEAM, .015)
            fire_bed(k, 0, .02, -.45, 1.0, .4, 4)
            kettle(k, 0, .55, -.4, .26, '#6a8a30', True)
            with k.use('iron', IRON): k.rod((0, 1.05, -.4), (0, 1.4, -.4), .015, n=4)
            skull_(k, .9, 1.93, 0, -.3, 1.3); candle_cluster(k, -1.0, 1.93, 0, 3, 1.1); flagon(k, 1.25, 1.93, 0, '#5a3418', 1.1, 1)
            for a in (-.7, .7): sword(k, 0, 2.9, -.27, a, 1.2)
        POOLS.append(((6.9, 1.0, -4.9), '#ff8a40', 2.0, 8))


def plank_door(k, w, h, hole=None, c='#6e5a44'):
    o = arch_pts(w, h, 'seg')
    with k.use('boards', k.tint(c, .6)): k.prism(o, -.05, .05, [hole] if hole else [])
    n = round(w / .25); pw = w / n
    A = np.array(o[1:-1]); top = lambda x: float(np.interp(x, A[:, 0], A[:, 1]))
    for f in (0, PI):
        with k.at(yaw=f):
            for i in range(n):
                a, b = -w / 2 + i * pw + .006, -w / 2 + (i + 1) * pw - .006
                with k.use('rough', k.vary(c, .14)):
                    if hole and b > hole[0][0] and a < hole[1][0]:
                        y0, y1 = hole[0][1], hole[2][1]
                        relief(k, [(a, 0), (b, 0), (b, y0), (a, y0)], .05, .025)
                        relief(k, [(a, y1), (b, y1), (b, top(b)), (a, top(a))], .05, .025)
                        for p, q in ((a, min(b, hole[0][0])), (max(a, hole[1][0]), b)):
                            if q - p > .01: relief(k, [(p, y0), (q, y0), (q, y1), (p, y1)], .05, .025)
                    else: relief(k, [(a, 0), (b, 0), (b, top(b)), (a, top(a))], .05, .025)
            sg = 1 if f == 0 else -1
            with k.use('iron', '#46423e'):
                for y in (.4, 1.2, 2.35):
                    x0 = -sg * w / 2
                    relief(k, [(x0, y - .05), (x0 + sg * w * .7, y - .03), (x0 + sg * w * .8, y), (x0 + sg * w * .7, y + .03), (x0, y + .05)], .075, .015)
                    with k.fine():
                        for i in range(4): k.ball(x0 + sg * (.15 + i * w * .17), y, .09, .02, 1, .6, 4)
                if hole: mould(k, hole, [(.06, 0), (.06, .04), (0, .04)], .06, True)
                with k.at(sg * (w / 2 - .3), 1.0, .12, rx=PI / 2): k.torus(0, 0, 0, .1, .018, 12, 5)
                fbox(k, sg * (w / 2 - .3), 1.05, .075, .1, .1, .04)


def doors(k):
    with k.obj('prop_frontdoor', solo=True, aodist=0.5): plank_door(k, 2, 2.8, [(-0.3, 1.75), (0.3, 1.75), (0.3, 2.05), (-0.3, 2.05)])
    with k.obj('hatch', noao=True): k.m('boards', '#6a5440'); k.box(0, 1.75, 0, 0.6, 0.3, 0.1, b=0.01)
    with k.obj('eye', noao=True):
        k.m('paint', '#100c0a'); k.box(0, 1.7, -0.06, 0.7, 0.4, 0.01, b=0)
        k.m('glow', '#a89880'); k.ball(0, 1.9, -0.02, 0.13, 0.9, 0.4, 14); k.m('glow', '#806010'); k.ball(0, 1.9, 0.03, 0.065, 1, 0.3, 12); k.m('paint', '#000'); k.ball(0, 1.9, 0.05, 0.03, 1, 0.3, 8)
    with k.obj('prop_backdoor', solo=True, aodist=0.5): plank_door(k, 1.6, 2.8, None, '#5e4c3a')


def backroom(k):
    B = Room(k, 9.3, -4, 15, 3, 4)
    with k.use('planks', '#6a5444'): B.floor(1.0)
    u = B.u('s', 12); win = opening(u, 0.9, 1.8, 1.4, 'flat')
    with k.use('fieldstone', '#746c64'):
        for sd in 'nse':
            with B.side(sd) as w: wallskin(k, -w / 2, w / 2, 0, 4, [win] if sd == 's' else [], .35)
    with k.use('boards', '#40342a'): B.ceiling(2)
    for i in range(4): hewn(k, (10 + i * 1.4, 3.86, -4), (10 + i * 1.4, 3.86, 3), .22, .28, '#4a3a2e', .015)
    with B.side('s'):
        k.m('rough', '#5a4636'); k.frame(win, 0.14, -0.36, 0.08, b=0.02); k.box(u, 0.76, 0.05, 2.3, 0.1, 0.3)
        for f in (-1, 1):  # shutters folded back against the wall
            for i in range(4): board(k, u + f * 1.55 - .32 + i * .213, .9, .05, .2, 1.4, .05, '#5a4a3a', jag=.01)
            with k.use('iron', IRON):
                for y in (1.2, 2.0): fbox(k, u + f * 1.55, y, .075, .75, .05, .015)
    with B.side('w'):
        with k.use('rough', '#5a4636'): k.frame(opening(B.u('w', -1), 0, 1.6, 2.8, 'seg'), 0.18, 0, 0.1, closed=False)
        with k.use('fieldstone', '#746c64'): skin(k, -3.5, 3.5, 0, 4, [opening(B.u('w', -1), 0, 1.6, 2.8, 'seg')], .01, -.01)
    with k.at(12.5, 0, -1): trestle(k, 1.6, 1.0, .9, '#6a5040')
    # the high-backed chair of the specialist
    with k.at(14.3, 0, -1, -PI / 2):
        with k.use('walnut', '#3e261a'):
            k.box(0, .4, 0, 1.0, .12, .8, b=.02)
            for sx in (-1, 1):
                for sz in (-1, 1): turned(k, sx * .45, 0, sz * .35, .42, .05, 'baluster', 8)
                k.box(sx * .48, .5, -.38, .1, 1.7, .1, b=.015); finial(k, sx * .48, 2.2, -.38, .3, 8)
                loft(k, spline([(sx * .5, .9, -.38), (sx * .52, .88, 0), (sx * .52, .9, .36), (sx * .52, .84, .42)], 3), .05, .04, 8, e=.6); turned(k, sx * .5, .5, .33, .36, .04, 'spindle', 8)
            with k.at(0, .5, -.4): k.prism(arch_pts(.95, 1.9, 'gothic'), -.05, .03, b=.02); mould(k, arch_pts(.95, 1.9, 'gothic'), [(.06, 0), (.04, .06), (0, .06)], .02)
        with k.use('cloth', '#5a1a20'):
            soft(k, 0, .5, .02, .9, .12, .75, .04, 2, .01, 2)
            with k.at(0, .7, -.36): k.prism(arch_pts(.75, 1.5, 'gothic'), 0, .06, b=.02)
    with k.at(11.5, 0, -3.72):
        with k.use('rough', '#4a3426'):
            for s in (-1, 1): k.box(s * .97, 0, 0, .06, 2.4, .45, b=.01)
            k.box(0, 0, -.21, 2, 2.4, .03, b=0)
            for i in range(6): k.box(0, .05 + i * .46, 0, 1.9, .04, .42, b=0)
        for i in range(5):
            if i == 2:
                bookshelf(k, 1.0, -.4, .09 + i * .46, .03, .34); skull_(k, .5, .09 + i * .46, .05, -.3, 1.3)
            elif i == 3:
                with detail(.6): crockery2(k, 1.8, .09 + i * .46, .03, 0, 'bar')
            else: bookshelf(k, 1.8, 0, .09 + i * .46, .03, .34)
    put(k, 'chest', 14.3, 0, -3.4, -.6, w=1.15)
    with k.at(9.9, 0, -3.4): cask(k, .4, 1.0)
    put(k, 'crate', 13.2, 0, -3.6, .3, w=.9)
    with B.side('n'): framed(k, 'view0', B.u('n', 13.8), 2.2, .9, .9, .02, 'walnut', '#5a4636', .08)
    carpet(k, 'hall', 12.3, -1, 2.4, 3.6, .012, PI / 2, '#a09898')
    with k.use('cloth', '#3a2a3a'), B.side('e'):
        hang(k, -3.2, -1.2, .1, 3.5, .15, 6, .07, rows=4, per=4); hang(k, 1.6, 3.3, .1, 3.5, .15, 5, .07, rows=4, per=4)
        with k.use('iron', IRON): k.rod((-3.4, 3.52, .15), (3.4, 3.52, .15), .02, n=5)
    POOLS.append(((12.2, 2.8, -1.5), '#ffc090', 1.2, 7)); POOLS.append(((12.3, 1.8, 2.2), '#90a8e0', 1.0, 6))


def exterior(k):
    S_, ROOF = '#6a686c', '#444a56'
    with k.obj('shell', aogroup='s', aodist=3):
        # outer skin
        k.m('rubble', S_, uv=1.2)
        front = opening(0, 0, 2, 2.8, 'seg')
        with k.at(0, 0, 7.4):
            wall(k, 18.8, 5.4, 0.1, [front]); k.frame(front, 0.35, 0, 0.2, b=0.04, closed=False)
            for x in (-5.2, 5.2): window(k, x, 1.4, 1.4, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
            for x in (-2.6, 2.6): k.m('rubble', '#706e70'); k.box(x, 0, 0.2, 0.7, 3.5, 0.5, b=0.05, top=(0.8, 0.4))
            hewn(k, (-9.4, 3.6, .08), (9.4, 3.6, .08), .2, .3, BEAM, .03, 8)
            for x in (-9.2, -7.2, -3.6, 3.6, 7.2):
                hewn(k, (x, 3.7, .08), (x, 5.2, .08), .26, .2, BEAM, .01, 2, up=(0, 0, 1))
                for s in (-1, 1):
                    if abs(x + s) < 9.3: hewn(k, (x, 3.8, .08), (x + s * .9, 5.1, .08), .16, .16, BEAM, .005, 1, up=(0, 0, 1))
            with k.fine():
                for a, b in ((-9.2, -6.4), (-4.2, -3.0), (3.0, 4.2), (6.4, 9.2)): stones(k, a, b, 0, .9, 0, '#74727a', .5, .12)
        with k.at(-9.4, 0, 0, -PI / 2):
            k.m('rubble', S_); wall(k, 14.8, 5.4, 0.1)
            for z in (-3.6, 3.8): window(k, z, 1.5, 1.3, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
        with k.at(0, 0, -7.4, PI): k.m('rubble', S_); wall(k, 18.8, 5.4, 0.1)
        with k.at(9.4, 0, 5.4, PI / 2): k.m('rubble', S_); wall(k, 4.0, 5.4, 0.1); window(k, 1.8, 1.4, 1.3, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
        # steep sagging roof with dormers
        k.m('slate', ROOF); pitched(k, 18.8, 14.8, 8, y=5.3, over=0.8, t=0.3, flare=.25, sag=0.5, gable=('rubble', S_), n=8)
        for x in (-6, -2, 2.5):
            with k.at(x, 6.6, 5.2): dormer(k, 1.8, 2.0, 3.5, ('rubble', S_), ('slate', ROOF), 'lamp')
        chimney(k, -8.6, 4, -2, 11, 1.6, '#706e70', 'rubble'); chimney(k, 7.5, 4, -5.5, 9, 1.3, '#706e70', 'rubble')
        # turrets
        k.m('rubble', S_); tower(k, 8.0, 6.0, 2.0, 7, 5.1, (ROOF, 'slate'), 6.5, 16, 4, lit='lamp')
        k.m('rubble', S_); tower(k, -10.4, 7.6, 1.5, 9.5, 0, (ROOF, 'slate'), 5, 12, 2, lit='lamp')
        k.m('rubble', S_); tower(k, -3, -3, 1.8, 8, 9, (ROOF, 'slate'), 6, 12, 3, lit='lamp')
        # porch gable
        for f in (-1, 1):
            hewn(k, (f * 1.6, 0, 8.9), (f * 1.6, 3.3, 8.9), 0.25, c=BEAM); brace(k, (f * 1.6, 2.5, 8.9), (f * .9, 3.25, 8.9), (f * .1, .15, 0), .14, BEAM)
        hewn(k, (-1.9, 3.3, 8.9), (1.9, 3.3, 8.9), .24, .26, BEAM)
        with k.at(0, 3.4, 8.2, PI / 2): k.m('slate', ROOF); pitched(k, 2.0, 3.6, 1.6, over=0.3, t=0.15, gable=('boards', '#5a4a3c'))
        hung(k, 0, 2.95, 8.6, 4.4, 0.9)
        k.m('flag', '#6e6a66'); k.box(0, -0.1, 8.3, 3.4, 0.12, 2.0, b=0)
        # annex
        with k.at(12.35, 0, 3.4):
            k.m('rubble', S_); w_ = opening(-0.35, 0.9, 1.8, 1.4, 'flat'); wall(k, 6.1, 4.4, 0.1, [w_])
            k.m('rough', BEAM); k.frame(w_, 0.16, 0, 0.1, b=0.02)
            k.m('rubble', '#706e70'); k.box(-0.35, 0.68, 0.1, 2.4, 0.12, 0.3)
        k.m('rubble', S_); k.box(15.35, 0, -3.3, 0.1, 4.4, 13.4, b=0); k.box(12.35, 0, -10, 6.1, 4.4, 0.1, b=0); k.box(9.35, 0, -8.7, 0.1, 4.4, 2.7, b=0)
        with k.at(12.35, 4.4, -3.3, PI / 2): k.m('slate', ROOF); pitched(k, 13.4, 6.1, 3.6, over=0.5, t=0.2, sag=0.3, gable=('rubble', S_))
        # hanging apple sign
        k.m('metal', '#3a3634'); k.rod((6.9, 4.6, 7.4), (5.2, 4.6, 9.6), 0.05, n=6); k.rod((6.9, 3.8, 7.4), (5.8, 4.6, 8.9), 0.03, n=5)
        for d in (-0.4, 0.4): k.rod((5.75 + d * 0.65, 4.6, 8.95 - d * 0.76), (5.75 + d * 0.65, 4.1, 8.95 - d * 0.76), 0.012, n=4)
    with k.obj('applesign', origin=(5.75, 3.5, 8.95), solo=True, aodist=0.3):
        o = [(math.cos(a) * 0.85 * (1 + 0.05 * math.cos(a * 2)), math.sin(a) * 0.75 - 0.18 * math.exp(-((a - PI / 2) ** 2) * 12)) for a in np.linspace(0, TAU, 33)[:-1]]
        k.m('planks', '#a86a3a'); k.prism(o, -0.05, 0.05, b=0.02); k.m('wood', '#5a3420'); k.frame(o, 0.06, -0.07, 0.07, b=0.01)
        k.rod((0, 0.55, 0), (0.08, 0.9, 0), 0.05, 0.04, 6)
        k.m('paint', '#4a6a2a'); k.prism([(0.08, 0.75), (0.3, 0.95), (0.5, 0.85), (0.3, 0.72)], -0.02, 0.02)


def grounds(k):
    with k.obj('grounds', aogroup='g', aodist=2):
        # bridge over the gully
        with k.at(0, 0, 24):
            k.m('rubble', '#74727a')
            with k.at(yaw=PI / 2): k.prism([(-9, -7), (9, -7), (9, 0), (-9, 0)], -2.8, 2.8, [opening(0, -6.5, 9, 5.6, 'seg', 12)])
            for f in (-1, 1):
                k.box(f * 2.75, -0.2, 0, 0.45, 1.1, 15, b=0.05); k.box(f * 2.75, 0.9, 0, 0.6, 0.15, 15.2, b=0.04)
                for e in (-1, 1): k.box(f * 2.8, -0.5, e * 7.6, 0.8, 2.0, 0.8, b=0.06); k.ball(f * 2.8, 1.75, e * 7.6, 0.32, n=10)
            k.m('cobble', '#7a7880'); k.face((-2.55, 0.01, 8), (5.1, 0, 0), (0, 0, -16))
        # low stone walls along the gully
        k.m('rubble', '#6e6c74', jit=0.1)
        for a, b in ((-16, -3.2), (3.2, 24)):
            for z in (17.3, 30.8):
                x = a
                while x < b:
                    L = min(2.0, b - x); k.box(x + L / 2, -0.5, z + k.r.uniform(-0.1, 0.1), L, 1.3 + k.r.uniform(-0.1, 0.1), 0.6, b=0.06); x += L
        k.jit = 0
        barrel(k, 3.2, 0, 8.0, 0.45, 1.1); crate(k, -3.4, 0, 8.0, 0.8, '#5a4a3c', 0.3); crate(k, -4.3, 0, 7.95, 0.7, '#5a4a3c', -0.1)
        with k.at(-11.5, 0, 4, 0.2): cart(k, '#5a4a3c', 'hay')
        with k.at(19.5, 0, -3, -PI / 2):
            for i in range(3): barrel(k, i * 0.9 - 1, 0, 0, 0.42, 1.0)
        fence(k, [(-8.5, 0, 32), (-8.5, 0, 46)], 1.1, '#5a5048'); fence(k, [(8.5, 0, 32), (8.5, 0, 46)], 1.1, '#5a5048')
        for i in range(14):
            x = k.r.choice([-1, 1]) * k.r.uniform(6, 40); rock(k, x, -5.5, k.r.uniform(20, 28), k.r.uniform(0.8, 2.2), c='#5e5c64', sub=1)
        for (x, z, r) in ((-16, 10, 1.5), (23, 6, 1.8), (-12, 38, 1.2), (13, 40, 1.6), (20, -12, 2.5), (-15, -12, 2.2)): rock(k, x, 0.3, z, r, c='#66646a', moss='#4a5a3a', sub=1)
        # gnarled roots of the framing trees
        for (x, z) in ((-14, 42), (17, 38), (-6, 12), (17.5, 11)):
            for i in range(5):
                a = i * 1.3 + x; root(k, [(x, 1.0, z), (x + math.cos(a) * 1.3, 0.3, z + math.sin(a) * 1.3), (x + math.cos(a) * 2.6, -0.2, z + math.sin(a) * 2.6)], 0.35, 0.08, '#5a5450', 6)
