from more import *

AO = dict(rays=12, dist=2.4, strength=0.72, ground=-0.02)
STONE, BEAM, WOOD, BAR = '#8a8078', '#5e4a3a', '#7a5c44', '#6e4a32'
TABLES = [(-4, 2.5, 0.8), (4.5, 3, 0.8), (5, -0.5, 0.7)]
LAMPS = []


def hang(k, x, y, z, top=5.0, s=1.3):
    k.m('metal', '#3a3634'); k.rod((x, y + 0.5 * s, z), (x, top, z), 0.012, n=4, cap=False)
    lantern(k, x, y, z, s, '#e09a48'); LAMPS.append([x, y + 0.2 * s, z])


def wall_lamp(k, x, y):
    k.m('metal', '#3a3634'); k.box(x, y - 0.1, 0.02, 0.12, 0.5, 0.04, b=0); k.rod((x, y + 0.5, 0), (x, y + 0.5, 0.3), 0.02, n=4); k.rod((x, y + 0.1, 0), (x, y + 0.5, 0.25), 0.015, n=4)
    lantern(k, x, y, 0.3, 1.0, '#e09a48'); LAMPS.append([round(float(v), 2) for v in k.world((x, y + 0.2, 0.3))])


def skull(k, x, y, z, s=1.0):
    with k.at(x, y, z, sc=s):
        k.m('bone', '#d8ccb0'); k.ball(0, 0.12, 0, 0.1, 1, 1.15, 10); k.cushion(0, 0, 0.05, 0.11, 0.08, 0.1, 0.5, 8)
        k.m('paint', '#1a1410')
        for f in (-1, 1): k.ball(f * 0.04, 0.11, 0.1, 0.028, n=6)


def keg(k, x, y, z, r=0.35, L=0.8, yaw=0):
    """Keg lying on its side."""
    with k.at(x, y, z, yaw), k.at(0, r, -L / 2, rx=PI / 2): barrel(k, 0, 0, 0, r, L)
    with k.at(x, y, z, yaw): k.m('gold', '#b08a40'); k.rod((0, r * 0.7, L / 2), (0, r * 0.7, L / 2 + 0.12), 0.02, n=5)


def build(k):
    k.wear = 0.12
    interior(k); backroom(k); exterior(k); grounds(k)
    k.extras['lamps'] = LAMPS


def interior(k):
    R = Room(k, -9, -7, 9, 7, 5)
    k.m('flag', '#6e6a66', uv=0.55); R.floor(1.0)
    k.face((-1, 0, 7.4), (2, 0, 0), (0, 0, -0.4)); k.face((9, 0, -0.2), (0.3, 0, 0), (0, 0, -1.6))
    front = opening(0, 0, 2, 2.8, 'seg'); back = opening(R.u('e', -1), 0, 1.6, 2.8, 'seg')
    k.m('rubble', STONE); R.walls({'s': [front], 'e': [back]}, 0.3)
    k.m('boards', '#4e4034'); R.ceiling(2)
    # timber frame
    for x in (-6, -3, 0, 3, 6): timber(k, (x, 4.75, -7), (x, 4.75, 7), 0.32, 0.4, BEAM)
    for z in (-1.8, 4.8): timber(k, (-9, 4.3, z), (9, 4.3, z), 0.36, 0.4, BEAM)
    for sd in 'nsew':
        with R.side(sd) as w:
            timber(k, (-w / 2, 3.4, 0.1), (w / 2, 3.4, 0.1), 0.22, 0.28, BEAM)
            n = int(w / 3.5)
            for i in range(n + 1):
                u = -w / 2 + 0.15 + i * (w - 0.3) / n
                if sd == 's' and abs(u) < 1.6: continue
                if sd == 'e' and abs(u - R.u('e', -1)) < 1.3: continue
                timber(k, (u, 0, 0.1), (u, 5, 0.1), 0.3, 0.24, BEAM)
                for f in (-1, 1):
                    if abs(u + f) < w / 2: timber(k, (u, 2.6, 0.1), (u + f * 0.8, 3.4, 0.1), 0.16, 0.16, BEAM)
    # door frames
    with R.side('s'):
        k.m('rough', BEAM); k.frame(front, 0.25, -0.35, 0.15, b=0.03, closed=False)
        wall_lamp(k, -1.8, 2.3); wall_lamp(k, 1.8, 2.3)
        # mounted boar trophy
        k.m('wood', '#6a3a24'); k.prism([(0, 3.3), (0.45, 3.7), (0.45, 4.3), (-0.45, 4.3), (-0.45, 3.7)], 0.1, 0.2, b=0.02)
        k.m('leather', '#6a4a34'); k.ball(0, 3.85, 0.45, 0.3, 0.95, 1.2); k.rod((0, 3.8, 0.6), (0, 3.7, 1.0), 0.18, 0.11, 10)
        k.m('bone', '#e8dcc0')
        for f in (-1, 1): k.tube(spline([(f * 0.1, 3.65, 0.9), (f * 0.22, 3.7, 0.95), (f * 0.24, 3.9, 0.95)], 3), lambda t: 0.03 * (1 - t) + 0.005, 5)
        for u in (-5.2, 5.2): window(k, u, 1.4, 1.4, 1.6, 'round', (BEAM, 'rough'), ('#c89050', 'lamp'), -0.03, (3, 3))
    with R.side('e'):
        k.m('rough', BEAM); k.frame(back, 0.22, -0.35, 0.12, b=0.03, closed=False)
        u = R.u('e', 3.6); window(k, u, 1.4, 1.3, 1.6, 'round', (BEAM, 'rough'), ('#c89050', 'lamp'), -0.03, (3, 3))
        wall_lamp(k, R.u('e', 1.6), 2.4)
        # crossed swords and shield
        u = R.u('e', 5.8)
        k.m('steel', '#a0a0a8')
        for f in (-1, 1): k.beam((u - f * 0.6, 1.6, 0.06), (u + f * 0.6, 2.9, 0.06), 0.07, 0.02, 0, up=(0, 0, 1))
        k.m('wood', '#7a2a24')
        with k.at(u, 2.25, 0.08, rx=PI / 2): k.cyl(0, 0, 0, 0.4, 0.06, n=16, b=0.02)
        k.m('metal', '#777'); k.ball(u, 2.25, 0.15, 0.1, n=8)
    with R.side('w'):
        for z in (-3.6, 3.8): window(k, R.u('w', z), 1.5, 1.3, 1.6, 'round', (BEAM, 'rough'), ('#c89050', 'lamp'), -0.03, (3, 3))
        wall_lamp(k, R.u('w', 1.9), 2.4); wall_lamp(k, R.u('w', -1.9), 2.4)
        # ship's wheel over the piano
        k.m('wood', '#7a5030')
        with k.at(0, 2.5, 0.12, rx=PI / 2, sc=0.8):
            k.torus(0, 0, 0, 0.55, 0.05, 20, 6); k.cyl(0, -0.05, 0, 0.12, 0.1, n=8)
            for i in range(8): a = i * TAU / 8; k.rod((0, 0, 0), (math.cos(a) * 0.8, 0, math.sin(a) * 0.8), 0.03, n=5)

    # bar
    with k.at(0, 0, -4):
        k.m('boards', BAR); k.box(0, 0.1, 0, 9.9, 0.92, 0.7, b=0.02)
        k.m('wood', '#4a3020'); k.box(0, 0, 0, 10, 0.12, 0.78, b=0.02)
        k.m('planks', '#8a6040', rot=True); k.box(0, 1.02, 0.03, 10.2, 0.08, 1.0, b=0.03)
        k.m('wood', '#5a3a26')
        for i in range(11): k.box(-4.9 + i * 0.98, 0.1, 0.37, 0.1, 0.92, 0.06, b=0.015)
        for i in range(10): k.prism(opening(-4.41 + i * 0.98, 0.25, 0.6, 0.62, 'round', 6), 0.35, 0.38, caps=(False, True))
        k.m('gold', '#a08040'); k.rod((-4.9, 0.2, 0.55), (4.9, 0.2, 0.55), 0.025, n=6)
        # taps and clutter kept away from the seats in the middle
        for x in (-3.2, 2.9):
            k.m('wood', '#4a3020'); k.box(x, 1.1, -0.25, 0.7, 0.08, 0.15)
            for i in (-1, 0, 1): k.m('gold', '#b08a40'); k.rod((x + i * 0.22, 1.15, -0.25), (x + i * 0.22, 1.35, -0.25), 0.02, n=6); k.m('wood', '#c8a070'); k.rod((x + i * 0.22, 1.35, -0.25), (x + i * 0.22, 1.52, -0.22), 0.02, 0.03, 6)
        for x in (-4.5, -2.6, 2.4, 4.4, -3.9): mug(k, x, 1.1, 0.15 + k.r.uniform(-0.1, 0.1))
        lantern(k, -2.2, 1.1, -0.1, 0.6, '#e09a48'); lantern(k, 4.0, 1.1, -0.15, 0.6, '#e09a48')
        bottle(k, -4.7, 1.1, -0.2, '#2a5a30', 1.2); bottle(k, 4.7, 1.1, -0.1, '#5a1a20', 1.2, 1)
        skull(k, -4.2, 1.1, -0.2); candle(k, -4.2, 1.31, -0.2, 0.1, 0.03)
    for x in (0, -3, 3, -4.3, 4.6):
        with k.at(x, 0, -3.05): stool(k, 0.22, 0.75, WOOD)
    # back bar, kept behind z=-6.4
    with k.at(0, 0, -7):
        k.m('wood', '#4e3424'); k.box(0, 0, 0.28, 10, 1.0, 0.56, b=0.02); k.box(0, 1.0, 0.03, 10, 2.4, 0.06, b=0)
        for i in range(6): k.box(-5 + i * 2, 1.0, 0.2, 0.12, 2.3, 0.4, b=0.015)
        k.box(0, 3.25, 0.25, 10.3, 0.2, 0.5, b=0.03)
        for i in range(5):
            with k.at(-4 + i * 2, 0, 0):
                for j, y in enumerate((1.0, 1.6, 2.15, 2.7)):
                    k.m('wood', '#5e4030'); k.box(0, y - 0.04, 0.2, 1.9, 0.04, 0.36, b=0)
                    if i == 2 and j in (1, 2): continue
                    crockery(k, 1.8, y, 0.2, 'bar' if (i + j) % 4 else 'rustic')
                if i == 2:
                    k.m('wood', '#5e4030'); k.box(0, 1.56, 0.2, 1.9, 0.04, 0.36, b=0)
                    skull(k, -0.5, 2.7, 0.2); cauldron(k, 0.4, 2.7, 0.22, 0.14, '#50c040', True)
        for x in (-3, 3): keg(k, x, 3.45, 0.4, 0.3, 0.6)
    k.extras['barsign'] = [0, 2.1, -6.9]

    # piano
    with k.at(-7.9, 0, 0, PI / 2):
        c = '#4a3a30'; k.m('wood', c); k.box(0, 0, -0.3, 1.9, 1.5, 0.6, b=0.03); k.box(0, 1.5, -0.28, 2.0, 0.08, 0.7, b=0.02); k.box(0, 0.68, 0.2, 1.9, 0.1, 0.45, b=0.02)
        for f in (-1, 1): k.box(f * 0.9, 0, 0.35, 0.1, 0.9, 0.12); k.box(f * 0.9, 0.78, 0.2, 0.1, 0.12, 0.45)
        k.m('wood', '#5a4638'); k.box(0, 1.0, 0.01, 1.5, 0.4, 0.03); k.box(0, 0.15, 0.01, 1.5, 0.45, 0.03)
        k.m('gloss', '#e8dcc0'); k.box(0, 0.78, 0.22, 1.7, 0.04, 0.3, b=0)
        k.m('gloss', '#1a1a1a')
        for i in range(30):
            if i % 7 not in (2, 6): k.box(-0.8 + i * 0.055, 0.82, 0.16, 0.03, 0.03, 0.18, b=0)
        k.m('paper', '#e8dcc0'); k.box(0, 1.0, 0.06, 0.5, 0.32, 0.01, b=0)
        skull(k, 0.6, 1.58, -0.3, 1.3); candle(k, 0.6, 1.86, -0.3, 0.12, 0.035); bottle(k, -0.6, 1.58, -0.3); mug(k, -0.3, 1.58, -0.2)
    with k.at(-6.6, 0, 0, -PI / 2): bench(k, 0.9, 0.5, 0.4, '#5a4030')

    # tables with stools on the free sides
    for ti, (x, z, r) in enumerate(TABLES):
        k.m('planks', k.vary('#8a6a4a', 0.1)); k.cyl(x, 0.82, z, r, 0.08, n=20, b=0.02)
        k.m('rough', BEAM); k.cyl(x, 0, z, 0.14, 0.82, 0.1, 8); k.box(x, 0, z, r * 1.3, 0.1, 0.16); k.box(x, 0, z, 0.16, 0.1, r * 1.3)
        mug(k, x + 0.3, 0.9, z + 0.2); mug(k, x - 0.35, 0.9, z - 0.1); bottle(k, x + 0.1, 0.9, z - 0.35, '#3a5a2a', 1.2, ti % 3)
        k.m('gloss', '#3a5a3a'); k.cyl(x - 0.1, 0.9, z + 0.3, 0.05, 0.12, n=8); candle(k, x - 0.1, 1.02, z + 0.3, 0.1, 0.03)
        k.m('paper', '#e8e0c8')
        for i in range(4): k.box(x + 0.2 + i * 0.05, 0.9 + i * 0.003, z - 0.05, 0.07, 0.003, 0.1, b=0, yaw=i * 0.4)
        for a in ((PI, 2.2), (PI, 1.6), (PI, -1.6))[ti]:
            with k.at(x + math.sin(a) * (r + 0.35), 0, z + math.cos(a) * (r + 0.35)): stool(k, 0.22, 0.5, WOOD)
    with k.at(-5, 0, 6.55, PI): bench(k, 2.4, 0.48, 0.45, WOOD, True)
    with k.at(-8.55, 0, 3.9, PI / 2): bench(k, 2.2, 0.48, 0.45, WOOD, True)

    # kegs
    barrel(k, -8.2, 0, 6.2, 0.48, 1.15); barrel(k, 8.2, 0, 6.2, 0.48, 1.15); candle(k, 8.2, 1.15, 6.2, 0.15, 0.04)
    for (x, z) in ((-8.3, -6.3), (-7.4, -6.4), (-8.4, -5.4)): barrel(k, x, 0, z, 0.42, 1.1)
    with k.at(-8.2, 1.1, -6.1): barrel(k, 0, 0, 0, 0.35, 0.8)
    crate(k, -6.4, 0, -6.5, 0.8, '#6a5440', 0.2); sack(k, -5.7, 0, -6.6)
    # corner hearth
    with k.at(7.9, 0, -5.9, -PI / 4):
        fireplace(k, 2.8, 1.7, 1.2, '#7a7068', 'rubble', 1.5, 1.2, 5, 'rubble', '#6e665e')
        timber(k, (-1.5, 1.78, 0.45), (1.5, 1.78, 0.45), 0.4, 0.18, BEAM); skull(k, 0.8, 1.87, 0.45); candle(k, -0.9, 1.87, 0.45, 0.2, 0.04)
        cauldron(k, 0, 0.55, 0.0, 0.28, '#6a8a30', True)
    # soup pot in the corner
    with k.at(8.5, 0, 4.6, -PI / 2):
        rustic_table(k, 1.2, 0.7, 0.8, WOOD); cauldron(k, 0, 0.8, 0, 0.28, '#7a8a40')
        k.m('gloss', '#f0f0e0')
        for i in range(4): k.ball(0.1 * math.cos(i * 1.7), 1.09, 0.1 * math.sin(i * 1.7), 0.035, n=8)
    # upper gallery along the west wall and hanging odds
    k.m('boards', '#5a4636'); k.box(-8.3, 3.5, 0, 1.4, 0.15, 6, b=0.02)
    timber(k, (-7.65, 4.3, -3), (-7.65, 4.3, 3), 0.1, c=BEAM)
    for i in range(13): timber(k, (-7.65, 3.6, -3 + i * 0.5), (-7.65, 4.3, -3 + i * 0.5), 0.06, c=BEAM, wob=0)
    for z in (-2.8, 0, 2.8): timber(k, (-8.9, 2.9, z), (-7.8, 3.5, z), 0.14, c=BEAM)
    for f in (-1, 1):
        for z in (-1.8, 4.8): timber(k, (f * 8.9, 3.0, z), (f * 7.6, 4.2, z), 0.2, c=BEAM)
    onion_string(k, -5.6, 3.3, -1.8, 5, '#b8a080', 4.1); onion_string(k, 5.8, 3.3, 4.8, 5, '#a06050', 4.1)
    for (x, z, c) in ((-1.5, -1.8, '#5a1a20'), (1.5, 4.8, '#2e3a2a'), (-6.5, 4.8, '#3a2a4a')): banner(k, x, 4.1, z, 0.9, 1.3, c, '#a08850')
    # wheel chandeliers
    for (x, z) in ((-3.5, 1.5), (3.5, 1.5)):
        with k.at(x, 3.4, z, rz=PI / 2): wheel(k, 0, 0, 0, 1.0, 0.1, 8, BEAM)
        k.m('metal', '#3a3634')
        for i in range(3): a = i * TAU / 3; k.rod((x + math.cos(a), 3.4, z + math.sin(a)), (x, 4.6, z), 0.012, n=4, cap=False)
        for i in range(8): a = i * TAU / 8; candle(k, x + math.cos(a), 3.45, z + math.sin(a), 0.15 + 0.05 * (i % 3), 0.035)
        LAMPS.append([x, 3.6, z])
    hang(k, -2.5, 3.0, -3.6); hang(k, 2.5, 3.0, -3.6)
    for (x, z, yaw) in ((-8.9, 6.9, PI * 0.75), (8.9, 6.9, -PI * 0.75)):
        with k.at(x, 4.9, z, yaw): cobweb(k, 0, 0, 0.1, 1.3, -PI * 0.75, PI / 2)

    # doors
    with k.obj('prop_frontdoor', solo=True, aodist=0.5):
        o = arch_pts(2, 2.8, 'seg'); h = [(-0.3, 1.75), (0.3, 1.75), (0.3, 2.05), (-0.3, 2.05)]
        k.m('boards', '#7a6448'); k.prism(o, -0.07, 0.07, [h], b=0.015)
        for f in (1, -1):
            k.m('metal', '#4a4644')
            for y in (0.4, 1.2, 2.3): k.box(0, y, f * 0.08, 1.95, 0.1, 0.03, b=0.005)
            k.frame(h, 0.05, min(f * 0.07, f * 0.1), max(f * 0.07, f * 0.1), b=0)
            with k.at(0.7, 1.0, f * 0.12, rx=PI / 2): k.torus(0, 0, 0, 0.11, 0.02, 12, 6)
    with k.obj('hatch', noao=True): k.m('boards', '#6a5440'); k.box(0, 1.75, 0, 0.6, 0.3, 0.1, b=0.01)
    with k.obj('eye', noao=True):
        k.m('paint', '#100c0a'); k.box(0, 1.7, -0.06, 0.7, 0.4, 0.01, b=0)
        k.m('glow', '#a89880'); k.ball(0, 1.9, -0.02, 0.13, 0.9, 0.4, 14); k.m('glow', '#806010'); k.ball(0, 1.9, 0.03, 0.065, 1, 0.3, 12); k.m('paint', '#000'); k.ball(0, 1.9, 0.05, 0.03, 1, 0.3, 8)
    single_door(k, 'backdoor', 1.6, 2.8, kind='seg', style='plank', c='#6a5440', metal='#555')


def backroom(k):
    B = Room(k, 9.3, -4, 15, 3, 4)
    k.m('planks', '#6a5444'); B.floor(1.0)
    u = B.u('s', 12); win = opening(u, 0.9, 1.8, 1.4, 'flat')
    k.m('rubble', '#6e665e'); B.walls({'s': [win]}, 0.3, skip='w')
    k.m('boards', '#40342a'); B.ceiling(2); k.m('rough', '#4a3a2e'); B.beams(1.4, 'z', 0.22, 0.28)
    with B.side('s'):
        k.m('rough', '#5a4636'); k.frame(win, 0.14, -0.36, 0.08, b=0.02); k.box(u, 0.76, 0.05, 2.3, 0.1, 0.3)
        # shutters folded back against the wall
        for f in (-1, 1):
            k.m('boards', '#5a4a3a'); k.box(u + f * 1.55, 0.9, 0.06, 0.85, 1.4, 0.05, b=0.01)
            k.m('metal', '#444'); k.box(u + f * 1.55, 1.2, 0.09, 0.7, 0.05, 0.02, b=0); k.box(u + f * 1.55, 2.0, 0.09, 0.7, 0.05, 0.02, b=0)
    with B.side('w'): k.m('rough', '#5a4636'); k.frame(opening(B.u('w', -1), 0, 1.6, 2.8, 'seg'), 0.18, 0, 0.1, closed=False)
    with k.at(12.5, 0, -1): rustic_table(k, 1.6, 1.0, 0.9, '#6a5040')
    # the high-backed chair of the specialist
    with k.at(14.3, 0, -1, -PI / 2):
        k.m('wood', '#3a2418'); k.box(0, 0.4, 0, 1.0, 0.12, 0.8)
        for sx in (-1, 1):
            for sz in (-1, 1): leg(k, sx * 0.45, sz * 0.35, 0.42, 0.05)
            k.box(sx * 0.48, 0.5, -0.38, 0.1, 1.7, 0.1); k.ball(sx * 0.48, 2.27, -0.38, 0.08, 1.3, n=8); k.box(sx * 0.5, 0.85, 0, 0.1, 0.08, 0.8); leg(k, sx * 0.5, 0.33, 0.35, 0.04, 0.5)
        with k.at(0, 0.5, -0.4): k.prism(arch_pts(0.95, 1.9, 'gothic'), -0.05, 0.03, b=0.02)
        k.m('cloth', '#5a1a20'); k.cushion(0, 0.5, 0.02, 0.9, 0.12, 0.75, 0.3)
        with k.at(0, 0.7, -0.36): k.prism(arch_pts(0.75, 1.5, 'gothic'), 0, 0.06, b=0.02)
    with k.at(11.5, 0, -3.7): bookcase(k, 2.0, 2.4, 0.45, '#4a3426', 5)
    with k.at(14.3, 0, -3.4, -0.6): chest(k, 1.1, 0.7, 0.6, '#5a4030')
    barrel(k, 9.9, 0, -3.4, 0.4, 1.0); crate(k, 13.3, 0, -3.5, 0.7, '#5a4838', 0.3)
    with B.side('n'): picture(k, B.u('n', 13.8), 2.2, 0.8, 1.0, 0, frame='#5a4636', fam='wood', cell=6)
    rug(k, 12.3, -1, 3.2, 2.6, c='#a09090')
    k.m('cloth', '#3a2a3a')
    with B.side('e'): k.drape(-3.2, -1.2, 0.2, 3.4, 0.15, 6, 0.06, rows=3, both=False); k.drape(1.6, 3.3, 0.2, 3.4, 0.15, 5, 0.06, rows=3, both=False)


def exterior(k):
    S_, ROOF = '#7c7a7c', '#4e5460'
    with k.obj('shell', aodist=3):
        # outer skin
        k.m('rubble', S_, uv=1.2)
        front = opening(0, 0, 2, 2.8, 'seg')
        with k.at(0, 0, 7.4):
            wall(k, 18.8, 5.4, 0.1, [front]); k.frame(front, 0.35, 0, 0.2, b=0.04, closed=False)
            for x in (-5.2, 5.2): window(k, x, 1.4, 1.4, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
            for x in (-2.6, 2.6): k.m('rubble', '#706e70'); k.box(x, 0, 0.2, 0.7, 3.5, 0.5, b=0.05, top=(0.8, 0.4))
        with k.at(-9.4, 0, 0, -PI / 2):
            k.m('rubble', S_); wall(k, 14.8, 5.4, 0.1)
            for z in (-3.6, 3.8): window(k, z, 1.5, 1.3, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
        with k.at(0, 0, -7.4, PI): k.m('rubble', S_); wall(k, 18.8, 5.4, 0.1)
        with k.at(9.4, 0, 5.4, PI / 2): k.m('rubble', S_); wall(k, 4.0, 5.4, 0.1); window(k, 1.8, 1.4, 1.3, 1.6, 'round', ('#5a4a3c', 'rough'), ('#e0a050', 'lamp'), -0.03, (3, 3))
        # steep sagging roof with dormers
        k.m('slate', ROOF); gable_roof(k, 18.8, 14.8, 8, 0.7, 0.3, y=5.3, gable=('rubble', S_), sag=0.5)
        for x in (-6, -2, 2.5):
            with k.at(x, 6.6, 5.2): dormer(k, 1.8, 2.0, 3.5, ('rubble', S_), ('slate', ROOF), 'lamp')
        chimney(k, -8.6, 4, -2, 11, 1.6, '#706e70', 'rubble'); chimney(k, 7.5, 4, -5.5, 9, 1.3, '#706e70', 'rubble')
        # turrets
        k.m('rubble', S_); tower(k, 8.0, 6.0, 2.0, 7, 5.1, (ROOF, 'slate'), 6.5, 16, 4, lit='lamp')
        k.m('rubble', S_); tower(k, -10.4, 7.6, 1.5, 9.5, 0, (ROOF, 'slate'), 5, 12, 2, lit='lamp')
        k.m('rubble', S_); tower(k, -3, -3, 1.8, 8, 9, (ROOF, 'slate'), 6, 12, 3, lit='lamp')
        # porch gable
        for f in (-1, 1): timber(k, (f * 1.6, 0, 8.9), (f * 1.6, 3.3, 8.9), 0.25, c=BEAM)
        with k.at(0, 3.3, 8.2, PI / 2): k.m('slate', ROOF); gable_roof(k, 2.0, 3.6, 1.4, 0.3, 0.15, gable=('boards', '#5a4a3c'))
        hang(k, 0, 2.95, 8.6, 4.4, 0.9)
        k.m('flag', '#6e6a66'); k.box(0, -0.1, 8.3, 3.4, 0.12, 2.0, b=0)
        # annex
        with k.at(12.35, 0, 3.4):
            k.m('rubble', S_); w_ = opening(-0.35, 0.9, 1.8, 1.4, 'flat'); wall(k, 6.1, 4.4, 0.1, [w_])
            k.m('rough', BEAM); k.frame(w_, 0.16, 0, 0.1, b=0.02)
            k.m('rubble', '#706e70'); k.box(-0.35, 0.68, 0.1, 2.4, 0.12, 0.3)
        k.m('rubble', S_); k.box(15.35, 0, -3.3, 0.1, 4.4, 13.4, b=0); k.box(12.35, 0, -10, 6.1, 4.4, 0.1, b=0); k.box(9.35, 0, -8.7, 0.1, 4.4, 2.7, b=0)
        with k.at(12.35, 4.4, -3.3, PI / 2): k.m('slate', ROOF); gable_roof(k, 13.4, 6.1, 3.6, 0.5, 0.2, gable=('rubble', S_), sag=0.3)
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
        for (x, z, r) in ((-16, 10, 1.5), (23, 6, 1.8), (-12, 38, 1.2), (13, 40, 1.6), (20, -12, 2.5), (-15, -12, 2.2)): rock(k, x, 0.3, z, r, c='#66646a', moss='#4a5a3a')
        # gnarled roots of the framing trees
        for (x, z) in ((-14, 42), (17, 38), (-6, 12), (17.5, 11)):
            for i in range(5):
                a = i * 1.3 + x; root(k, [(x, 1.0, z), (x + math.cos(a) * 1.3, 0.3, z + math.sin(a) * 1.3), (x + math.cos(a) * 2.6, -0.2, z + math.sin(a) * 2.6)], 0.35, 0.08, '#5a5450', 6)
