"""The night of the ransom drop: the strip mall that houses Sobchak Security (`early_sobchak`),
a stretch of the 405 (`freeway`) and the dark country road with its wooden bridge (`early_canyon`).
Both roads run toward -Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}
WHITE, YELLOW = '#dcdcd4', '#d8a830'


def flat(s, x0, z0, x1, z1, y, mat, tint=None):
    s.m(mat, tint); s.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), sub=0)


def stripe(s, x, z0, z1, c=WHITE, w=.14, y=.06, on=0, every=12):
    """A painted line along Z."""
    a, b = min(z0, z1), max(z0, z1)
    if on:
        for z in np.arange(a, b - on, every): flat(s, x - w / 2, z, x + w / 2, z + on, y, 'marking', c)
    else: flat(s, x - w / 2, a, x + w / 2, b, y, 'marking', c)


def bars(s, x0, x1, y0, y1, z, gap=.13):
    """Security bars over a window."""
    s.m('iron', '#2a2a2a')
    for x in np.arange(x0, x1 + .01, gap): qb(s, x - .01, y0, z, x + .01, y1, z + .02, 'tb')
    for y in (y0, (y0 + y1) / 2, y1): qb(s, x0, y - .02, z, x1, y + .02, z + .025)


# ------------------------------------------------------------------ Sobchak Security
def shopfront(s, W, name, bg, fg, wall='#c8b8a0', H=4.6, D=12, lit=True, barred=True, door=0., neon=None, glow='#fff0d8', cell=8):
    """One bay of a cheap strip mall, its front on z = 0 facing +Z."""
    r = s.rng; top = 2.9; rec = .3
    s.m('stucco', wall)
    bx(s, -W / 2, -.5, -D, W / 2, H, -rec - .4, skip='d')
    bx(s, -W / 2, top, -rec - .4, W / 2, H, 0, skip='b')
    for sx in (-1, 1): bx(s, sx * W / 2 - (.35 if sx > 0 else 0), -.5, -rec - .4, sx * W / 2 + (0 if sx > 0 else .35), top, 0, skip='btd')
    s.m('concrete', '#b0a898'); bx(s, -W / 2 - .02, H, -rec - .4, W / 2 + .02, H + .12, .06)
    s.m('tile', '#7a6a5a'); bx(s, -W / 2 + .35, 0, -rec - .4, W / 2 - .35, .55, -rec + .04, skip='bd')
    x0, x1 = -W / 2 + .35, W / 2 - .35
    # glazing either side of the door
    for a, b in ((x0, door - .55), (door + .55, x1)):
        if b - a < .3: continue
        n = max(1, round((b - a) / 1.8)); pw = (b - a) / n
        for i in range(n):
            LA.glaze(s, a + (i + .5) * pw, .55, pw, top - .55, -rec, lit, cell, r, col(glow) * (.8 if lit else 1))
            s.m('metal', '#8a8a88'); qb(s, a + i * pw - .03, .55, -rec, a + i * pw + .03, top, -rec + .05)
        if barred: bars(s, a + .05, b - .05, .6, top - .08, -rec + .1)
    s.m('metal', '#8a8a88'); qb(s, x0, 2.25, -rec, x1, 2.31, -rec + .05)
    LA.glaze(s, door, 2.3, 1.1, top - 2.3, -rec, lit, cell, r, col(glow) * .8)
    s.m('metal', '#3a3a3a'); bx(s, door - .55, 0, -rec - .05, door + .55, 2.25, -rec)
    LA.glaze(s, door, .25, .85, 1.85, -rec + .01, lit, cell, r, col(glow) * .7)
    bars(s, door - .45, door + .45, .2, 2.15, -rec + .04, .15)
    s.m('chrome', '#c0c0c0'); qb(s, door + .3, .95, -rec + .05, door + .33, 1.35, -rec + .1)
    # the light box
    sw = W - .8
    s.m('metal', '#5a5a58'); bx(s, -sw / 2 - .06, top + .2, 0, sw / 2 + .06, H - .15, .22, skip='b')
    LA.lettering(s, name, 0, (top + .2 + H - .15) / 2, .25, 0, sw, H - .15 - top - .2 - .1, bg, fg, 'shop', True)
    if neon:
        LA.lettering(s, neon[0], neon[1], 1.9, -rec + .06, 0, 1.1, .45, '#120c10', neon[2], 'neon', True)
    if lit:
        s.light(0, 1.2, 3.0, glow, .6, 9)
    s.solid(-W / 2, -D, W / 2, 0, H)


@reg
def early_sobchak():
    s = land('early_sobchak', 200, (-30, -14, 30, 30), ('tarmac', 'concrete', 'soil', 'drygrass'), 41, 65, grass=0, view='la', viewDir=[0, -1], viewY=0, neglect=.7)
    s.shape(lambda x, z: 0 * x); r = s.rng
    F = -10.  # the shop fronts
    # pavement
    s.m('sidewalk', '#b8b0a4'); s.box(-26, -.2, F, 26, .15, F + 2.4, skip='d'); s.floor(-26, F, 26, F + 2.4, .15)
    s.m('paint', '#a83a30'); qb(s, -26, .02, F + 2.4, 26, .155, F + 2.42)
    with s.at(-14, .15, F): shopfront(s, 9, 'LIQUOR', '#a8a49a', '#a02018', '#c8b098', door=1.5, neon=('OPEN', -2, '#ff3020'), glow='#e8f4ff', cell=8)
    with s.at(-5.5, .15, F): shopfront(s, 8, 'SOBCHAK\nSECURITY', '#b0aca2', '#901810', '#d0c0a8', door=-1.8, lit=True, glow='#ffe0b0', cell=12)
    with s.at(3.5, .15, F): shopfront(s, 10, 'CHECKS CASHED', '#1e3a78', '#f4f0e4', '#c8b098', door=0, lit=False, cell=12)
    with s.at(13, .15, F): shopfront(s, 9, 'VIDEO', '#b09a30', '#1e2a6a', '#d0c0a8', door=-1, neon=('OPEN', 2, '#30c0ff'), cell=11)
    # Walter's window: a shield and a notice
    with s.at(-4.6, .15, F - .22):
        s.m('paint', '#c8a040'); s.extrude([(-.3, 1.9), (.3, 1.9), (.3, 1.5), (0, 1.2), (-.3, 1.5)], 0, .02)
        s.m('paint', '#1e2a5a'); s.extrude([(-.24, 1.85), (.24, 1.85), (.24, 1.52), (0, 1.28), (-.24, 1.52)], .02, .03)
        LA.lettering(s, 'ARMED\nRESPONSE', 1.3, 1.5, .04, 0, .9, .5, '#e8e0c8', '#1a1a1a', 'plain', False)
    # the pawn shop closing off the west side, with its big yellow board
    with s.at(-30, 0, 4, ry=PI / 2):
        s.m('stucco', '#c8a860'); bx(s, -12, -.5, -12, 12, 6, 0, skip='d')
        s.m('concrete', '#b0a080'); bx(s, -12.05, 6, -12, 12.05, 6.15, .08)
        s.m('metal', '#4a4a48'); bx(s, -10, 4.2, 0, 10, 5.7, .25, skip='b')
        LA.lettering(s, 'CASH LOANS   ·   PAWN SHOP   ·   GOLD', 0, 4.95, .28, 0, 19.8, 1.35, '#b09a20', '#1a1410', 'shop', True)
        for i, x in enumerate((-7, 0, 7)):
            LA.glaze(s, x, .6, 5, 2.6, .01, i != 2, 8, r, col('#d8ecff') * .8); bars(s, x - 2.5, x + 2.5, .6, 3.2, .08, .16)
        LA.lettering(s, 'WE BUY GOLD', -7, 2.4, .06, 0, 3, .6, '#120c10', '#40c0ff', 'neon', True)
        s.light(-4, 2.5, 5, '#ffd860', 1.0, 16); s.light(5, 2.5, 5, '#ffd860', .8, 14)
        s.solid(-12, -12, 12, 0, 6)
        s.m('sidewalk', '#b8b0a4'); s.box(-12, -.2, 0, 12, .15, 2.2, skip='d')
    # car park
    bays = LA.lot(s, -26, F + 2.4, 26, 22, rows=1)
    keep = [b for b in bays if not (-12 < b[0] < 4)]
    LA.parked(s, keep, fill=.45)
    # planters, a payphone, bins
    for x in (-19.5, 18.5):
        s.m('stucco', '#c8b8a0'); bx(s, x - .8, 0, F, x + .8, .6, F + 1.6, skip='d'); s.solid(x - .8, F, x + .8, F + 1.6, .6)
        s.tree('yucca' if x < 0 else 'agave', x, F + .8, 1.0, .55, False)
    with s.at(-9.75, .15, F):
        s.m('metal', '#9a9c9c'); bx(s, -.3, .9, 0, .3, 2.0, .35, skip='b'); qb(s, -.05, 0, .05, .05, .9, .15)
        s.m('paint', '#2a4a8a'); bx(s, -.35, 2.0, 0, .35, 2.2, .45)
        s.m('plastic', '#1a1a1a'); qb(s, -.2, 1.3, .35, -.12, 1.6, .42)
    s.put('early_bin', -1.2, F + .6, 0, dy=.15); LA.newsbox(s, 8.6, F + .5, 0, 3)
    LA.dumpster(s, 22, F + 1.5, .2); s.put('early_trashbag', 20.5, F + 1.2, 1); s.put('early_boxes', 23.8, F + 1, .4)
    for x, z in ((-16, 2), (10, 6), (0, 12), (-8, 15)): s.decal('oil', x, .04, z, 2.5, 2.5, .7, True); s.decal('crack', x + 3, .04, z + 2, 3, 3, .8, True)
    # a tall pylon sign by the street
    with s.at(22, 0, 20, ry=-.5):
        s.m('metal', '#6a6a68')
        for x in (-1, 1): s.cyl(x, 0, 0, .15, 6, 8)
        s.m('metal', '#4a4a48'); bx(s, -2, 5, -.3, 2, 9, .3)
        for i, (t, bg, fg) in enumerate((('LIQUOR', '#f2eee2', '#c0281e'), ('SECURITY', '#f4f0e6', '#b02018'), ('VIDEO', '#f0d040', '#1e2a6a'))):
            for ry, z in ((0, .33), (PI, -.33)): LA.lettering(s, t, 0, 8.3 - i * 1.3, z, ry, 3.8, 1.2, bg, fg, 'shop', True)
        s.post(0, 0, 1)
    LA.lamppost(s, 12, 10, -PI / 2, 8, True, '#ffb060', style='twin')
    LA.blockwall(s, [(26, F - 12), (26, 22)], 2.2)
    LA.blockwall(s, [(-26, F - 13), (26, F - 13)], 2.2)
    # the boulevard out front
    LA.street(s, [(-100, 34), (100, 34)], 16, 3.5, 4, 'road', gaps=[(90, 110, -1)], centre='double')
    flat(s, -10, 22, 10, 26.2, .03, 'tarmac')
    for x in (-60, -30, 30, 60): LA.lamppost(s, x, 25, 0, 8.5, abs(x) < 40, '#ffb060', dy=.14)
    for i, x in enumerate(range(-80, 90, 20)):
        with s.on(x, 54, PI): LA.storefront(s, 18, 14, r.uniform(4.5, 6), seed=50 + i, lit=.8, lod=0 if abs(x) < 30 else 1, signs=True)
        with s.on(x, -40, 0): LA.apartments(s, 16, 14, 2 + i % 3, seed=70 + i, lit=.5, lod=1)
    for x in (45, 70, -60):
        with s.on(x, 8, 0): LA.storefront(s, 20, 14, 5, seed=int(x) + 100, lit=.7, lod=1)
    for x, z in ((-24, -26), (8, -27), (30, 0), (34, -14), (-40, 20)): s.tree('fanpalm', x, z, r.uniform(.9, 1.2), solid=False)
    LA.wires(s, [(x, -25) for x in range(-90, 100, 36)], 11)
    LA.billboard(s, 40, -30, -.4, 14, 4.5, 10)
    contract(s, dict(start=(4, 16, N), car=(-5.5, -1.5, N), door=(-7.3, F + 1.2, S_, .15), walter=(-5.2, F + 1.6, .3, .15), van=(-22, 4, PI / 2 + .3)))
    cam(s, 'wide', (6, 1.6, 18), (-8, 2.6, -8), 55)
    cam(s, 'front', (-1, 1.5, -1), (-6.5, 2.2, -10), 50)
    return s


# ------------------------------------------------------------------ the 405
@reg
def freeway():
    SIZE = 1000; Z0, Z1 = 480., -480.
    s = land('freeway', SIZE, (-30, -480, 60, 480), ('drygrass', 'tarmac', 'gravel', 'chaparral'), 52, 65, grass=0, view='la', viewDir=[.3, -1], viewY=0, nodress=1, roadw=40)
    s.shape(lambda x, z: 0 * x); r = s.rng
    LW = 3.7; lanes = [2.5 + LW * (i + .5) for i in range(4)]  # northbound, median at x = 0
    E0 = 2.5 + 4 * LW   # 17.3
    EXIT = -250.        # where the off-ramp leaves
    s.paint('tarmac', 1 - sstep(20, 26, np.abs(s.X)))
    s.paint('chaparral', .6 * sstep(.45, .65, fbm(s.X, s.Z, .02, 3, 4)))
    flat(s, -21, Z1 - 20, 21, Z0 + 20, .04, 'tarmac', '#6a6864')
    for sg in (1, -1):
        stripe(s, sg * 2.3, Z0, Z1, YELLOW)
        for i in (1, 2, 3): stripe(s, sg * (2.5 + LW * i), Z0, Z1, WHITE, .15, on=3.5, every=14)
        if sg < 0: stripe(s, -E0 - .2, Z0, Z1)
        else: stripe(s, E0 + .2, Z0, EXIT + 160); stripe(s, E0 + .2, EXIT + 160, EXIT, WHITE, .3, on=2, every=5); stripe(s, E0 + .2, EXIT, Z1)
    LA.median(s, [(0, Z0), (0, Z1)])
    # the off-ramp
    ramp = [(lanes[3] + 1.5, EXIT + 160), (E0 + 2.5, EXIT + 60), (E0 + 4, EXIT), (E0 + 9, EXIT - 50), (E0 + 20, EXIT - 110), (E0 + 34, EXIT - 170), (E0 + 44, EXIT - 240)]
    P = spline(ramp, 8); R = LA._Road(s, P, 6)
    R.strip([(-3.6, .045), (3.6, .045)], 'tarmac', '#6a6864')
    R.strip([(2.6, .065), (2.75, .065)], 'marking', WHITE); R.strip([(-2.75, .065), (-2.6, .065)], 'marking', YELLOW, 170)
    for i in range(6):  # chevrons in the gore
        z = EXIT - 8 - i * 7; x1 = E0 + 1.5 + i * 1.1
        s.m('marking', WHITE); s.quad((E0 + .3, .065, z), (x1, .065, z - 2), (x1, .065, z - 2.5), (E0 + .3, .065, z - .5), sub=0)
    s.paint('tarmac', 1 - sstep(4, 8, pdist(s.X, s.Z, P[::4])))
    for i in range(5):  # crash barrels at the gore
        x, z = E0 + 4.6 + (i % 2) * .5, EXIT - 62 - i * 1.3
        s.m('plastic', '#e0b020'); s.cyl(x, 0, z, .45, .95, 10); s.m('plastic', '#1a1a1a'); s.cyl(x, .95, z, .46, .06, 10)
    LA.roadsign(s, E0 + 7.5, EXIT - 75, -.1, 'EXIT ↗', 2.6, 1.6, 2.2)
    # shoulders, rails and sound walls
    LA.guardrail(s, [(21.5, Z0), (21.5, EXIT + 170)], solid=False); LA.guardrail(s, [(-21.5, Z1), (-21.5, Z0)], solid=False)
    LA.guardrail(s, [tuple(R.at(d, 4.2)[::2]) for d in np.arange(120, R.L, 12)], solid=False)
    def wall(x, a, b):
        s.m('cinder', '#b0a490'); qb(s, x - .2, -.5, min(a, b), x + .2, 3.6, max(a, b), 'd')
        s.m('concrete', '#a8a094'); qb(s, x - .28, 3.6, min(a, b), x + .28, 3.75, max(a, b))
        s.m('cinder', '#a89c88')
        for z in np.arange(min(a, b), max(a, b), 6): qb(s, x - .35, -.5, z - .3, x + .35, 3.9, z + .3, 'd')
    wall(30, Z0, EXIT + 200); wall(-30, Z0, Z1); wall(30, EXIT - 130, Z1)
    # lamps down the median
    for i, z in enumerate(np.arange(Z0 - 20, Z1, -55)):
        LA.lamppost(s, 0, z, PI / 2, 12, True, '#ffa850', style='twin', reach=3.5, dy=.8)
        s.light(9, 9, z, '#ffa850', 3.0, 34)
    # overpasses and gantries
    for z, t in ((260, 'Sepulveda Blvd'), (-60, 'Roscoe Blvd')):
        LA.overpass(s, 0, z, 0, 48, 16, 6, piers=[-23, 0, 23], ext=60, text=t)
        for sg in (-1, 1):
            s.m('concrete', '#9a968c'); s.extrude([(sg * 26, -.5), (sg * 85, -.5), (sg * 85, 7.4), (sg * 26, 7.4)], z - 8, z + 8)
        for x in (-12, 8, 14): s.light(x, 5.5, z, '#ffc080', 1.2, 14)
        s.m('lamp', '#ffc080')
        for x in (5, 10, 15): qb(s, x - .4, 5.95, z - .2, x + .4, 6, z + .2)
    def gantry(z, left, right):
        LA.roadsign(s, 10, z, 0, left, 7, 3, 6.2, gantry=21)
        s.m('metal', '#9a9c9c'); qb(s, 10 + 3.8, 6.2, z - .04, 10 + 10.2, 9.2, z)
        LA.lettering(s, right, 17, 7.7, z + .03, 0, 6.4, 3, '#1e6a40', '#f0f0f0', 'road', False)
        for x in (10, 17):
            s.m('lamp', '#fff4e0'); qb(s, x - 2, 5.9, z + 1.2, x + 2, 6.0, z + 1.4); s.light(x, 6.5, z + 3, '#fff0d8', 1.0, 9)
    gantry(380, '405 NORTH\nSacramento', 'Burbank Blvd\n1 MILE')
    gantry(120, '405 NORTH\nSan Fernando', 'Roscoe Blvd\nNEXT RIGHT')
    gantry(EXIT + 150, '405 NORTH\nSacramento', 'Simi Valley Rd\nEXIT ONLY ↗')
    gantry(EXIT + 10, '405 NORTH\nSacramento', 'Simi Valley Rd\n↗')
    LA.roadsign(s, 24, EXIT + 300, 0, 'Simi Valley Rd\nEXIT 1/2 MILE', 6, 2.6, 2.5)
    LA.roadsign(s, 23, 200, 0, 'SPEED\nLIMIT 55', 1.2, 1.5, 2, '#e8e8e0', fg='#111111')
    for z in (330, 40, -180):  # call boxes
        s.m('metal', '#888888'); s.cyl(22.5, 0, z, .05, 1.6, 6); s.m('paint', '#e0b020'); bx(s, 22.3, 1.2, z - .15, 22.7, 1.7, z + .15)
        s.m('paint', '#2050a0'); qb(s, 22.2, 2.0, z, 22.8, 2.4, z + .03); s.m('metal', '#888888'); s.cyl(22.5, 1.6, z, .04, .5, 6)
    # planting and the city beyond the walls
    for z in np.arange(Z0, Z1, -7):
        for sg in (1, -1):
            x = sg * r.uniform(24, 28.5)
            if sg > 0 and z < EXIT + 200: continue
            if min(abs(z - 260), abs(z + 60)) < 12: continue
            s.tree(r.choice(['oleander', 'scrub', 'scrub', 'iceplant']), x, z + r.uniform(-2, 2), r.uniform(.8, 1.3), solid=False)
    for z in np.arange(Z0, Z1, -16):
        for sg in (1, -1):
            x = sg * r.uniform(34, 60)
            if sg > 0 and z < EXIT + 220: x += 60
            k = r.random()
            s.tree('fanpalm' if k < .55 else 'eucalyptus' if k < .8 else 'pine', x, z + r.uniform(-5, 5), r.uniform(.9, 1.3), solid=False)
    for i, z in enumerate(np.arange(Z0 - 40, Z1, -34)):
        for sg in (1, -1):
            x = sg * r.uniform(70, 90) + (50 if sg > 0 and z < EXIT + 220 else 0)
            with s.on(x, z, -sg * PI / 2):
                k = r.random()
                if k < .45: LA.apartments(s, 20, 14, r.choice([2, 3, 4]), seed=i * 3 + sg + 5, lit=.5, lod=1)
                elif k < .8: LA.warehouse(s, 26, 20, r.uniform(6, 9), seed=i + 200, lit=.4, lod=1)
                else: LA.highrise(s, 24, 24, r.uniform(30, 70), seed=i + 300, lod=1)
    for z, sg in ((320, 1), (170, -1), (20, 1), (-150, -1), (-330, -1)):
        LA.billboard(s, sg * 38, z, -sg * .45, 14, 4.5, 11)
    for i in range(30): s.decal(r.choice(['oil', 'crack', 'repair', 'crack2']), r.uniform(3, 17), .045, r.uniform(Z1, Z0), 3, 3, .6, True)
    s.paths['road'] = [[10, Z0], [10, Z1]]
    s.paths['exit'] = [[round(float(a), 2), round(float(b), 2)] for a, b in P[::2]]
    s.extra['road'] = dict(lanes=[round(l, 2) for l in lanes], z0=Z0, z1=Z1, exit=EXIT, ramp=EXIT + 160, edge=E0)
    A(s, 'start', lanes[1], 440, ry=N)
    cam(s, 'wide', (16, 6, 400), (8, 2, 300), 55)
    return s


# ------------------------------------------------------------------ the country road
def bridge(s, z0, z1, W=8.4):
    """A timber bridge along Z, deck at y = 0."""
    r = s.rng; a, b = min(z0, z1), max(z0, z1); hw = W / 2
    s.m('planks', '#7a6a58'); bx(s, -hw, -.3, a, hw, .05, b)
    s.m('wood', '#6a5a48')
    for z in np.arange(a, b, .32): qb(s, -hw, .05, z, hw, .07 + r.uniform(0, .012), z + .29, 'd')
    s.m('wood', '#5a4a3a')
    for x in (-2.6, -1.0, 1.0, 2.6): qb(s, x - .3, .08, a, x + .3, .1, b, 'd')  # running boards
    for sx in (-1, 1):
        x = sx * (hw - .15)
        s.m('wood', '#6a5a48'); bx(s, x - .15, .05, a, x + .15, .3, b)  # kerb timber
        for z in np.arange(a + .2, b, 2.4):
            s.m('paint', '#c8c4b8'); bx(s, x - .1, .05, z - .1, x + .1, 1.25, z + .1)
            s.m('glow', '#ffb040'); qb(s, x - sx * .12 - .01, 1.0, z - .05, x - sx * .12 + .01, 1.1, z + .05)
        s.m('paint', '#c8c4b8')
        for y in (.65, 1.1): bx(s, x - sx * .16 - .04, y - .1, a, x - sx * .16 + .04, y + .1, b)
        s.solid(x - .15, a, x + .15, b, 1.2)
    s.m('wood', '#4e4236')
    for x in (-3.5, -1.2, 1.2, 3.5): qb(s, x - .15, -.8, a, x + .15, -.3, b)
    for z in np.arange(a + 6, b - 3, 6):
        for x in (-3.5, -1.2, 1.2, 3.5): s.cyl(x, -6, z, .2, 5.3, 8)
        qb(s, -hw, -1.1, z - .15, hw, -.8, z + .15)
        s.beam((-3.5, -4, z), (3.5, -1.1, z), .2, .08); s.beam((3.5, -4, z + .1), (-1.2, -1.1, z + .1), .2, .08)
    s.m('concrete', '#8a867e')
    s.floor(-hw - 1, a - 12, hw + 1, b + 12, .05)


def ranchfence(s, pts, c='#8a7a64', skip=None):
    """Post-and-rail fence."""
    P, T, Nn, d = LA._resample(pts, 3.0)
    prev = None
    for p, t in zip(P, T):
        if skip and skip(p[0], p[1]): prev = None; continue
        y = s.h(*p); s.m('wood', '#5e5040'); s.cbox(p[0], y - .3, p[1], .14, 1.6, .14, skip='d', bev=-1)
        if prev is not None:
            s.m('wood', c)
            for h in (.6, 1.1): s.beam((prev[0], prev[1] + h, prev[2]), (p[0], y + h, p[1]), .05, .14)
        prev = (p[0], y, p[1])


@reg
def early_canyon():
    SIZE = 512
    s = land('early_canyon', SIZE, (-40, -250, 40, 250), ('chaparral', 'gravel', 'drygrass', 'soil'), 63, 129, grass=.6, grassH=1.0, grassCol=[.25, .22, .16], hills=60, nodress=1, roadw=8, gtint=[.8, .8, .85])
    r = s.rng
    B0, B1 = 160., 124.  # the bridge
    BC = (B0 + B1) / 2
    CRASH = -110.
    def H(x, z):
        o = np.abs(x); n = fbm(x, z, .012, 4, 5)
        creek = 1 - sstep(11, 16, np.abs(z - BC - 6 * np.sin(x / 40.) * sstep(20, 60, o)))
        hill = sstep(14, 120, o) * (10 + 45 * n) * (1 - .6 * (1 - sstep(10, 60, np.abs(z - BC))))
        ditch = 0
        return hill + ditch + (fbm(x, z, .08, 2, 3) - .5) * 1.2 * sstep(9, 20, o) - 5 * creek
    s.shape(H)
    o = np.abs(s.X)
    s.paint('drygrass', .8 * sstep(.4, .6, fbm(s.X, s.Z, .04, 3, 7)))
    s.paint('gravel', 1 - sstep(5, 8, o))
    s.paint('soil', 1 - sstep(10, 18, np.abs(s.Z - BC)))
    s.water.append(dict(r=[-256, BC - 22, 256, BC + 22], y=-4.2, c='#10181c', wave=.3))
    for a, b in ((256, B0), (B1, -256)):
        flat(s, -4.2, b, 4.2, a, .05, 'tarmac', '#5e5c5a')
        for x in (-.12, .12): stripe(s, x, a, b, YELLOW, .11, .065)
        for x in (-3.7, 3.7): stripe(s, x, a, b, WHITE, .13, .065)
    s.m('concrete', '#7a766e')
    for z in (B0, B1): bx(s, -4.6, -6, z - 3, 4.6, .02, z + 3)
    bridge(s, B0, B1)
    s.meta['nograss'] = [[-6, -256, 6, 256]]
    # signs
    LA.roadsign(s, 6.5, 235, 0, 'Simi Valley Rd\nNEXT LEFT', 3.6, 1.5, 1.8, '#e8e8e0', fg='#111111')
    LA.roadsign(s, 6.2, B0 + 60, 0, 'NARROW\nBRIDGE', 1.3, 1.3, 1.6, '#e0b020', fg='#111111')
    LA.guardrail(s, [(5.0, B0 + 30), (4.6, B0 + 1)], solid=False); LA.guardrail(s, [(-5.0, B0 + 30), (-4.6, B0 + 1)], solid=False)
    LA.guardrail(s, [(4.6, B1 - 1), (5.0, B1 - 25)], solid=False); LA.guardrail(s, [(-4.6, B1 - 1), (-5.0, B1 - 25)], solid=False)
    # reflector posts
    for z in np.arange(250, -250, -24):
        if B1 - 28 < z < B0 + 32: continue
        for sx in (-1, 1):
            if sx > 0 and abs(z - CRASH) < 20: continue
            s.m('paint', '#d8d8d0'); qb(s, sx * 5.4 - .05, -.2, z - .03, sx * 5.4 + .05, 1.1, z + .03)
            s.m('glow', '#ffb040'); qb(s, sx * 5.4 - .04, .9, z + .03, sx * 5.4 + .04, 1.05, z + .04)
    # fences; the stretch the car ploughs through is tagged
    gap = lambda x, z: B1 - 30 < z < B0 + 35
    ranchfence(s, [(-11, 250), (-11, -250)], skip=gap)
    ranchfence(s, [(11, 250), (11, -250)], skip=lambda x, z: gap(x, z) or abs(z - CRASH) < 7)
    with s.part('fence'): ranchfence(s, [(11, CRASH + 7), (11, CRASH - 7)])
    with s.part('broken'):
        s.m('wood', '#8a7a64')
        for i in range(10):
            with s.at(11 + r.uniform(-1, 5), .1, CRASH + r.uniform(-7, 7), ry=r.uniform(0, 3), rx=r.uniform(-.3, .3)): qb(s, -.03, -.07, -1.2, .03, .07, r.uniform(0, 1.2))
        s.m('wood', '#5e5040')
        for z in (CRASH + 3, CRASH - 1, CRASH - 4): s.beam((11, -.2, z), (11.8, .5, z - .4), .14)
    # the telephone pole that stops the car
    LA.pole(s, 13.5, CRASH - 3, 11, 0, can=True)
    LA.wires(s, [(16, z) for z in range(240, -260, -48) if abs(z - CRASH) > 30], 11, n=3)
    LA.mailbox(s, 6.5, -60, -PI / 2)
    # a dark barn and a water tank off in the fields
    with s.on(-45, 40, .4):
        s.m('siding', '#6a3a2e'); bx(s, -6, -1, -8, 6, 5, 8, skip='d'); LA.gableroof(s, 12, 16, 5, .6, .4, ('early_corrugated', None), ('siding', '#6a3a2e'), 'z')
        s.m('lamp', '#ffb060'); s.ball(0, 4, 8.2, .15, 8); s.effect('glow', 0, 4, 8.4, s=4, i=.6, night=1, c='#ffb060')
    with s.on(50, -200):
        s.m('wood', '#5a4a3a')
        for a in (-1.5, 1.5):
            for b in (-1.5, 1.5): s.rod((a * 1.3, -1, b * 1.3), (a, 6, b), .15, 6)
        s.m('planks', '#6a5a48'); s.cyl(0, 6, 0, 2.6, 4, 14); s.m('early_corrugated'); s.cyl(0, 10, 0, 2.8, 1.5, 14, .1)
    # planting
    n = 0
    while n < 1500:
        z = r.uniform(-255, 255); off = 7.5 + (r.random() ** 1.8) * 110; x = off * r.choice((-1, 1))
        if abs(z - BC) < 16 and off < 60: continue
        if x > 0 and abs(z - CRASH) < 14 and off < 20: continue
        if abs(x + 45) < 10 and abs(z - 40) < 12: continue
        k = r.random(); kind = 'scrub' if k < .9 else 'yucca' if k < .97 else 'agave'
        s.tree(kind, x, z, r.uniform(.6, 1.8) if off > 12 else r.uniform(.4, .9), solid=False); n += 1
    for i in range(46):
        z = r.uniform(-250, 250); x = r.uniform(18, 120) * r.choice((-1, 1))
        if abs(z - BC) < 20 or (x > 0 and abs(z - CRASH) < 25 and x < 30): continue
        s.tree(r.choice(['oak', 'oak', 'eucalyptus', 'sycamore']), x, z, r.uniform(.8, 1.4), solid=False)
    for i in range(24):  # willows and sycamores along the creek
        x = r.uniform(16, 200) * r.choice((-1, 1)); z = BC + r.choice((-1, 1)) * r.uniform(18, 26)
        s.tree(r.choice(['sycamore', 'oak', 'bush']), x, z, r.uniform(.8, 1.3), solid=False)
    for i in range(30):
        z = r.uniform(-250, 250); x = r.uniform(9, 40) * r.choice((-1, 1))
        if abs(z - BC) < 20 or (x > 0 and abs(z - CRASH) < 20): continue
        s.put(r.choice(['early_boulder', 'early_boulder2', 'early_rocks']), x, z, r.uniform(0, 6), r.uniform(.6, 1.4), dy=-.1, solid=False)
    for i in range(16): s.decal(r.choice(['crack', 'repair', 'oil']), r.uniform(-3, 3), .055, r.choice([r.uniform(B0 + 5, 250), r.uniform(-250, B1 - 5)]), 2.5, 2.5, .7, True)
    s.paths['road'] = [[1.85, 250], [1.85, -250]]
    s.extra['road'] = dict(lane=1.85, z0=250, z1=-250, b0=B0, b1=B1, crash=CRASH, pole=[13.5, CRASH - 3], half=3.7)
    A(s, 'start', 1.85, 230, ry=N)
    cam(s, 'bridge', (14, 3, B0 + 14), (0, -1, BC), 50)
    return s
