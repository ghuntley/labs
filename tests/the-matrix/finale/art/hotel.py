"""Heart O' the City Hotel: third-floor corridor under renovation, room 303, fire escape and alley.
blender -b --python tests/the-matrix/finale/art/hotel.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from streetkit import *
import clutter as C

k = Arch('hotel', 303)
k.m('board'); k.m('timber'); k.m('ply'); k.m('floor', tint='#b4b4a8', s=1.4); k.m('desk', 'wood', '#d8c8b0', s=0.6); k.m('conc'); k.m('plaster'); k.m('peel'); k.m('corr'); k.m('rust')
k.m('brick'); k.m('brick2'); k.m('dbrick', 'brick', '#a8a098'); k.m('asphalt', tint='#d0d0d0'); k.m('pave'); k.m('plate'); k.m('grate'); k.m('shutter'); k.m('cloth'); k.m('block')
k.m('lath', 'timber', '#b0a890'); k.m('ceil', 'conc', '#8a8a80'); k.m('olivew', 'plaster', '#c8cca0')
k.city_mats()
k.glow('tube', '#e0f0c8', 4); k.glow('tube2', '#e0f0c8', 4); k.glow('bulb', '#ffc890', 5); k.glow('neonb', '#ffd8a0', 4); k.glow('work', '#ffd8a8', 6)
k.glow('sodium', '#ffb060', 3); k.glow('redl', '#ff3020', 3); k.glow('slit', '#cfe4e0', 1.6, double=1)
k.glass('glass', '#a8c0b8', 0.18); k.glass('plastic', '#c8ccc4', 0.35, 0.35)
street_mats(k); k.m('awning'); k.tex('net', 'net', rough=0.9, double=1)
k.col('flush', '#6a7060', 'matte', 'dgrain'); k.col('liftm', '#a8aca8', 'metal'); k.col('tape', '#d8b820', 'satin'); k.col('ductm', '#9a9e9e', 'metal', 'dsheet')
k.m('cobble', tint='#b8b8b0')
k.surf_in = {'outside': {'dgrain': 'dmatte', 'dcard': 'dmatte', 'dmetal': 'diron', 'dcanvas': 'dmatte'}, 'across': {'dgrain': 'dmatte', 'dcard': 'dmatte', 'dsack': 'dgloss', 'dmetal': 'diron', 'dcanvas': 'dmatte'}, 'static': {'dsack': 'dgloss'}}
k.surf_max = 7; k.plain_shade = True
k.bev_where = lambda k, p, s: 0 if k.cur == 'across' else 1 if k.cur != 'outside' else (1.5 if s[0] > .035 and -8 < p[0] < 9 and p[2] > -18 and p[1] < 3 else 1.5 if s[0] > .1 and s[1] > .4 and p[2] > -64 else 0)

H = 3.2
LIGHTS = []


def lamp(p, c='#e4f0dc', i=9, r=9, **o):
    k.lamp(p, c, i, r, **o); LIGHTS.append((p, c, 0.75, r))


def side(a, b, gaps=(), kind='board', post=2.4, h=H, col=True):
    """Corridor wall from a to b. gaps in world coordinate along the wall: (c0, c1, v0, v1)."""
    L = math.dist(a, b); ax = 0 if abs(b[0] - a[0]) > abs(b[1] - a[1]) else 1
    sg = 1 if b[ax] > a[ax] else -1
    U = lambda c: (c - a[ax]) * sg
    G = sorted([(min(U(c0), U(c1)), max(U(c0), U(c1)), v0, v1) for c0, c1, v0, v1 in gaps])
    with k.face(a, b):
        if kind == 'board': k.boards(L, 0, h, 'board', 0.22, G, post='timber', every=post)
        elif kind == 'ply':
            k.fwall('void', L, 0, h, G, z=-0.04)
            n = max(1, round(L / 1.22)); w = L / n
            for i in range(n):
                u0, u1 = i * w + .006, (i + 1) * w - .006
                cut = [g for g in G if g[0] < u1 and g[1] > u0]
                if cut:
                    for g in cut:
                        if u0 < g[0]: k.span('ply', u0, 0, -.03, g[0], h, 0, skip='zyY', tint=k.vary(.85))
                        if u1 > g[1]: k.span('ply', g[1], 0, -.03, u1, h, 0, skip='zyY', tint=k.vary(.85))
                        if g[3] < h: k.span('ply', max(u0, g[0]), g[3], -.03, min(u1, g[1]), h, 0, skip='zY')
                else:
                    k.span('ply', u0, 0, -.03, u1, h, k.r(-.008, .008), skip='zyY', tint=k.vary(.85, .12))
                    if k.r() < .45: k.dec('stencil', ((u0 + u1) / 2, k.r(1.5, 2.0), 0.01), 0.8)
                    k.span('timber', u0 - .03, 0, 0, u0 + .03, h, .025, skip='zyY')
        else:
            k.fwall(kind, L, 0, h, G, depth=0.2, cell=0.8)
            C.skirting(k, 'dwood', L, 0, [(g[0], g[1]) for g in G if g[2] < .1], .16, .022)
        # grime between gaps
        u = 0
        for g in G + [(L, L, 0, h)]:
            if g[0] - u > 0.8:
                with k.at(u, 0, 0):
                    k.grime(g[0] - u, 0.2, h, max(1, int((g[0] - u) / 2.2)), z=0.016); k.skirt(g[0] - u, 0, 0.6, 0.016)
            if col:
                if g[0] > u: k.solid(u, 0, -0.2, g[0], h, 0, 'wood')
                if g[1] > g[0]:
                    if g[3] < h: k.solid(g[0], g[3], -0.2, g[1], h, 0, 'wood')
                    if g[2] > 0: k.solid(g[0], 0, -0.2, g[1], g[2], 0, 'wood')
            u = g[1]
    return U


def fakedoor(a, b, c, num, boarded=False):
    ax = 0 if abs(b[0] - a[0]) > abs(b[1] - a[1]) else 1; u = abs(c - a[ax])
    with k.face(a, b):
        k.span('void', u - .5, 0, 0, u + .5, 2.2, .02, skip='z')
        k.frame('timber', u, 1.0, 0, 2.2, 0.1, 0.1, 0.0)
        with k.at(u, 0, .05):
            k.doorleaf('flush', 1.0, 2.2, 0.04, panels=False, plate=num)
            k.span('steel', -.46, .04, .02, .46, .26, .024, -1, skip='z'); k.span('brass', .39, .9, .02, .45, 1.1, .025, -1, skip='z')
            for y in (.3, 1.1, 1.9): k.cyl('iron', (-.5, y, .02), (-.5, y + .1, .02), .01, n=5)
        k.span('timber', u - .66, 2.3, 0, u + .66, 2.36, .14, -1, skip='z')
        if boarded:
            for i in range(3): k.box('timber', (u, 0.6 + i * 0.6, 0.16), (1.4, 0.16, 0.03), roll=k.r(-.25, .25))
        elif k.r() < .6: k.sgn('notice', (u + 0.1, 1.3, 0.075), 0.22, roll=k.r(-.1, .1))


def ceiling(x0, z0, x1, z1, along='x', h=H):
    k.floor('ceil', x0, z0, x1, z1, h + 0.3, down=True, cell=1.5)
    k.joists(x0, z0, x1, z1, h - 0.05, 'timber', 0.55, along)
    k.solid(x0, h, z0, x1, h + 0.3, z1, 'wood', tag='ceiling')
    # leftover lath strips
    for _ in range(int((x1 - x0) * (z1 - z0) / 3)):
        x, z = k.r(x0 + .3, x1 - .3), k.r(z0 + .3, z1 - .3)
        for j in range(k.rnd.randint(3, 8)):
            if along == 'x': k.box('lath', (min(x1 - .05, x + j * .07), h - .06, z), (.045, .012, min(k.r(.8, 2), 2 * min(z - z0, z1 - z))), skip='Y')
            else: k.box('lath', (x, h - .06, min(z1 - .05, z + j * .07)), (min(k.r(.8, 2), 2 * min(x - x0, x1 - x)), .012, .045), skip='Y')


# ================================================================== corridor
X = 1.3; ZN, ZV, ZS = -14, 8.4, 14; VX = 2.7
CX0, CX1 = 1.7, 3.9      # west cross passage
EX0, EX1 = -7.4, -5.4    # east cross passage
k.floor('floor', -X, ZN, X, ZV, cell=0.6); k.floor('floor', -VX, ZV, VX, ZS, cell=0.6)
k.floor('floor', -7.5, CX0, -X, CX1, cell=0.8); k.floor('floor', X, EX0, 7, EX1, cell=0.8)
k.floor('floor', X, -0.1, 1.5, 1.1)

east = ((X, ZN), (X, ZV)); west = ((-X, ZV), (-X, ZN))
side(*east, [(-0.07, 1.07, 0, 2.32), (EX0, EX1, 0, 2.7)])
side(*west, [(CX0, CX1, 0, 2.7)])
for a, b, c0, c1 in ((*east, EX0, EX1), (*west, CX0, CX1)):
    u = abs((c0 + c1) / 2 - a[1])
    with k.face(a, b): k.frame('timber', u, c1 - c0, 0, 2.7, 0.14, 0.1, 0.2)
with k.face(*east):
    k.frame('timber', 0.5 - ZN, 1.14, 0, 2.32, 0.1, 0.09, 0.2)
    k.span('timber', 14.5 - .7, 2.42, 0, 14.5 + .7, 2.5, .12)
# upper infill above walls
for x in (-X, X): k.span('timber', x - .05, H - .1, ZN, x + .05, H + .3, ZV)
ceiling(-X, ZN, X, ZV, 'x')

fakedoor(*east, -11.2, 'n301'); fakedoor(*east, -3.6, 'n302', True); fakedoor(*east, 6.6, 'n304')
fakedoor(*west, -9.5, 'n305'); fakedoor(*west, -4.6, 'n306', True); fakedoor(*west, 6.4, 'n305')

# cross passages
side((-7.5, CX0), (-X, CX0), post=2.0); side((-X, CX1), (-7.5, CX1), post=2.0); side((-7.5, CX0), (-7.5, CX1), kind='peel')
ceiling(-7.5, CX0, -X, CX1, 'z')
side((7, EX1), (X, EX1), post=2.0); side((X, EX0), (7, EX0), post=2.0); side((7, EX1), (7, EX0), kind='peel')
ceiling(X, EX0, 7, EX1, 'z')
with k.face((-7.5, CX0), (-7.5, CX1)):
    k.fdoor(1.1, 0, 1.0, 2.2, 'door1'); k.dec('tape', (1.1, 1.3, .12), 2.2, 0.09, roll=0.2); k.sgn('exitr', (1.1, 2.6, 0), 0.4, mat='lit')
k.solid(-6.2, 0, CX0, -6.0, H, CX1, clip=True); k.solid(5.6, 0, EX0, 5.8, H, EX1, clip=True)
k.rubble((-6.8, 0, 2.8), 0.8, 20, 'cream', 0.12); k.planks((-6.6, 0, 2.4)); k.rubble((6.3, 0, -6.4), 0.8, 20, 'grey', 0.12)
k.carton((6.2, 0, -7)); k.carton((6.3, .4, -7), (.4, .3, .3)); k.bucket((6.0, 0, -5.8))
k.sheet('plastic', (5.9, EX0), (5.9, EX0 + 1.1), 3.0, 0.2, 0.08)
k.bulb((-5.5, H, 2.8), 0.5); lamp((-5.5, 2.4, 2.8), '#ffc890', 4, 6, tag='cross')

# north end wall with the tall window
WW, WS, WT = 1.3, 0.25, 2.75
north = ((-X, ZN), (X, ZN))
side(*north, [(-WW / 2, WW / 2, WS, WT)], kind='olivew')
with k.face(*north):
    k.fwall('olivew', 2.6, 0, H, [(1.3 - WW / 2, 1.3 + WW / 2, WS, WT)], depth=0.3, z=-0.001)
    k.frame('cream', 1.3, WW, WS, WT, 0.09, 0.04, 0.3, sill=True)
    # fixed upper sash
    k.window(1.3, WW, 1.95, WT, 'cream', None, 0.12, (2, 2), None, glass='glass')
    k.span('cream', 1.3 - WW / 2, 1.9, -0.2, 1.3 + WW / 2, 1.97, -0.08)
k.span('timber', -X, H - .1, ZN - .1, X, H + .3, ZN)
k.layer = 'shut'; k.solid(-WW / 2, 0, ZN - .3, WW / 2, H, ZN, 'glass'); k.layer = 'base'
with k.part('sash'):
    with k.face(*north): k.window(1.3, WW, WS, 1.95, 'cream', None, 0.2, (2, 3), None, glass='glass')

# vestibule
VH = 3.5
side((-VX, ZV), (-X, ZV), kind='plaster', h=VH); side((X, ZV), (VX, ZV), kind='plaster', h=VH)
side((-VX, ZS), (-VX, ZV), kind='plaster', h=VH); side((VX, ZV), (VX, ZS), kind='plaster', h=VH)
side((VX, ZS), (-VX, ZS), [(1.0, -1.0, 0, 2.4)], kind='conc', h=VH)
k.span('conc', -X, 2.9, ZV - .1, X, VH, ZV + .1)
k.floor('corr', -VX, ZV, VX, ZS, VH, down=True, cell=1.2); k.solid(-VX, VH, ZV, VX, VH + .3, ZS, 'metal', tag='ceiling')
for z in (9.6, 11.4, 13.2):
    k.span('iron', -VX, VH - .25, z - .015, VX, VH, z + .015, -1, skip='xXyY'); k.span('iron', -VX, VH - .27, z - .1, VX, VH - .25, z + .1, -1, skip='xX')
# lift
with k.face((VX, ZS), (-VX, ZS)):
    k.frame('steel', VX, 2.0, 0, 2.4, 0.14, 0.05, 0.2)
    k.span('steel', VX + 1.35, 1.0, 0, VX + 1.5, 1.4, .02); k.ball('redl', (VX + 1.425, 1.2, .03), .02, 6)
    k.sgn('lift', (VX, 2.75, 0), 0.3, mat='lit')
    for sg in (-1, 1): k.dec('tape', (VX + sg * 1.9, 1.25, 0.06), 1.5, 0.1, roll=0.03 * sg)
    k.sgn('keepout', (VX - 1.9, 1.7, 0), 0.5)
    k.span('galv', VX + 1.8, 2.3, 0, VX + 2.2, 2.8, .25, 0.01); k.pipe('galv', [(VX + 2.0, 2.8, .08), (VX + 2.0, VH, .08)], 0.025, 6)
    k.pipe('galv', [(0.5, 0, .05), (0.5, 2.6, .05), (1.2, 2.6, .05)], 0.02, 5)
for pid, sl in (('lift_l', -0.95), ('lift_r', 0.95)):
    with k.prop(pid, slide=[sl, 0, 0]):
        k.span('liftm', -0.5, 0, -0.03, 0.5, 2.4, 0.03, 0.01)
        if sl < 0: k.span('steel', -0.02, 0.1, -0.035, 0.02, 2.3, -0.03)
        with k.at(yaw=PI):
            C.raised(k, 'liftm', -.36, .3, .36, 2.15, .03, .008, .04)
            k.span('steel', -.48, .02, .03, .48, .2, .036, -1, skip='z'); k.span('steel', sl * .52 - .01, 0, .02, sl * .52 + .01, 2.4, .034, -1, skip='z')
with k.on('dsheet'): k.room(-1.1, ZS + .2, 1.1, ZS + 2.2, 2.6, 'steel', 'dgrey', 'dgrey', skip='n', col=False)
k.cyl('steel', (-1.0, .95, ZS + 2.12), (1.0, .95, ZS + 2.12), .02, n=6)
k.box('tube', (0, 2.58, ZS + 1.2), (0.8, 0.03, 0.8)); k.solid(-1, 0, ZS, 1, 2.4, ZS + .2, 'metal')
# sagging flex duct
with k.toggle('torn', on=True):
    with k.face((VX, ZS), (-VX, ZS)): k.dec('tape', (VX, 1.25, 0.06), 2.4, 0.1, roll=0.03); k.dec('tape', (VX - .2, 0.95, 0.07), 2.6, 0.1, roll=-0.12)
k.duct([(2.3, 3.6, 11.6), (2.0, 2.9, 11.7), (1.3, 2.45, 11.9), (0.5, 2.5, 12.0), (0.0, 2.95, 11.9), (-0.2, 3.6, 11.8)], 0.24, n=80)
k.duct([(2.2, 3.2, ZV), (2.1, 3.1, 11), (1.9, 3.15, ZS)], 0.14, n=40)
k.span('ductm', -2.5, 2.95, ZV, -1.9, 3.3, ZS); k.span('ductm', -2.6, 0, 9.0, -2.2, 3.0, 9.5)
for z in np.arange(ZV + .6, ZS, 1.2): k.span('galv', -2.52, 2.93, z - .02, -1.88, 3.32, z + .02, -1, skip='Y')
for y in (.8, 1.9): k.span('galv', -2.62, y, 8.98, -2.18, y + .04, 9.52, -1, skip='yY')
k.solid(-VX, 0, 9.0, -2.2, 3, 9.5, 'metal')
with k.face((VX, ZV), (VX, ZS)):
    k.fdoor(2.8, 0, 1.0, 2.2, 'door3'); k.dec('tape', (2.8, 1.2, .12), 1.8, .1, roll=-.3); k.sgn('danger', (4.4, 1.6, 0), .4)
k.batten((-1.2, 3.15, 10.4), PI / 2, 1.5, 'tube', 0.35); lamp((-0.6, 2.9, 10.0), '#e0ecd8', 14, 10)
k.rubble((2.2, 0, 13.4), .5, 12, 'grey'); k.bucket((2.3, 0, 9.0)); k.bucket((2.0, 0, 8.8), '#8a4a30'); k.ladder((-2.3, 0, 12.5), PI / 2)

# corridor services
k.pipe('rust', [(-1.12, 2.95, ZN), (-1.12, 2.95, ZV)], 0.045, 8, 3); k.pipe('copper', [(-1.0, 3.02, ZN), (-1.0, 3.02, ZV)], 0.02, 6)
k.pipe('galv', [(1.15, 3.0, ZN), (1.15, 3.0, ZV)], 0.02, 5)
for i in range(9):
    z = -13 + i * 2.4 + k.r(-.4, .4); x = k.pick([-1, 1]) * k.r(.7, 1.1)
    k.dangle((x, H, z), k.r(.5, 1.0), k.pick(['cable', 'cable', 'yellow', 'white']))
for i in range(6):
    z = -12.5 + i * 3.6; k.wire((k.r(-1, 1), H, z), (k.r(-1, 1), H, z + 2.6), k.r(.3, .6), 0.012, k.pick(['cable', 'yellow']))
for i, z in enumerate((-10.5, -5.5, -0.6, 4.6)):
    k.batten((0.15, 2.95, z), 0, 1.2, 'tube2' if i == 1 else 'tube', 0.25)
    lamp((0.1, 2.6, z), '#e4f0dc', 8, 8, tag='flicker' if i == 1 else 'hall')
# edge clutter, kept tight to the walls
for x, z in ((-1.05, -12), (1.05, -9), (-1.05, -6.8), (1.05, 4.8), (-1.05, 7.6), (1.1, -1.8)):
    k.rubble((x, 0, z), 0.3, 10, k.pick(['grey', 'cream']), 0.07)
k.bucket((1.08, 0, -8.2)); k.bucket((-1.08, 0, -2.6), '#7a7a70')
for i in range(3): k.box('timber', (1.15 - i * .03, 1.1, 3.3 + i * .25), (.03, 2.2, .18), roll=0.1, tint=k.vary(.8))
k.box('ply', (-1.15, 1.2, -7.6), (.03, 2.4, 1.2), roll=-0.1)
for i in range(8): k.fdec(k.pick(['stain0', 'crack2', 'crack']), k.r(-.6, .6), 0, k.r(-13, 13), k.r(.8, 1.4))
k.papers(-1, -13, 1, 8, 0, 6)
with k.face(*west):
    k.sgn('notice', (ZV - 5.2, 1.6, .02), .3); k.dec('condemned', (ZV + 11.8, 1.6, .02), 1.4)
with k.face(*east): k.sgn('danger', (2.4 - ZN, 1.6, .02), .4)
# aftermath of the shooting
with k.toggle('blood'):
    k.dec('smear', (-X + .03, 0.85, 0.5), 0.75, 1.5, PI / 2); k.dec('blood', (-X + .035, 1.35, 0.45), 0.7, 0.7, PI / 2)
    k.fdec('blood', -0.75, 0.004, 0.6, 1.0, 1.0, 1.0); k.dec('holes', (-X + .03, 1.5, 0.2), 1.0, 1.0, PI / 2)

# ================================================================== room 303
RX0, RX1, RZ0, RZ1 = 1.5, 9.0, -2.5, 5.2
k.floor('floor', RX0, RZ0, RX1, RZ1, cell=0.6)
side((RX0, RZ0), (RX1, RZ0), kind='ply')
side((RX1, RZ0), (RX1, RZ1), kind='ply')
side((RX1, RZ1), (RX0, RZ1), kind='ply')
side((RX0, RZ1), (RX0, RZ0), [(-0.07, 1.07, 0, 2.32)], kind='board')
with k.face((RX0, RZ1), (RX0, RZ0)): k.frame('timber', RZ1 - 0.5, 1.14, 0, 2.32, 0.1, 0.06, 0.05)
for a, b, c in (((RX0, RZ0), (RX1, RZ0), 0), ((RX1, RZ0), (RX1, RZ1), 0), ((RX1, RZ1), (RX0, RZ1), 0), ((RX0, RZ1), (RX0, RZ0), 0)):
    with k.face(a, b): k.panel('timber', 0, H - .1, math.dist(a, b), H + .3)
ceiling(RX0, RZ0, RX1, RZ1, 'z')
# boarded window on the east wall at z = 2, light leaking through
with k.face((RX1, RZ0), (RX1, RZ1)):
    u = 2 - RZ0
    k.frame('timber', u, 1.8, 0.8, 2.7, 0.12, 0.08, 0)
    k.panel('slit', u - .9, .8, u + .9, 2.7, 0.03)
    for i in range(8): k.box('board', (u + k.r(-.05, .05), 0.92 + i * 0.235, 0.06), (2.0, 0.2, 0.03), roll=k.r(-.04, .04), tint=k.vary(.8))
    k.box('timber', (u, 1.75, 0.1), (2.5, 0.15, 0.03), roll=0.75)
    k.dec('stencil', (u + 2.2, 1.9, .03), 1.0)
k.mark('boards', (RX1 - .1, 1.75, 2))
# counter along the south wall
for x0, x1 in ((2.0, 4.75), (6.25, 8.7)):
    k.span('desk', x0, 0.72, 4.6, x1, 0.78, RZ1, 0.01); k.span('ply', x0 + .03, 0, 4.66, x1 - .03, 0.72, RZ1, skip='ZyY', tint='#b0a898')
    n = round((x1 - x0) / 0.7)
    for i in range(n):
        a = x0 + .08 + i * (x1 - x0 - .1) / n; k.span('timber', a, 0.1, 4.64, a + (x1 - x0) / n - .1, 0.64, 4.66, skip='Z', tint=k.vary(.8))
        k.box('brass', (a + .06, .55, 4.625), (.02, .1, .03), -1)
    k.solid(x0, 0, 4.6, x1, 0.78, RZ1, 'wood', tag='vault')
k.span('desk', 4.75, 0.7, 4.45, 6.25, 0.75, RZ1, 0.01); k.span('ply', 4.8, 0, 4.5, 6.2, 0.7, RZ1, skip='ZyY', tint='#a09888')
k.solid(4.75, 0, 4.45, 6.25, 0.75, RZ1, 'wood')
for i in range(5): k.carton((k.r(2.3, 4.3), 0.78, 4.9), (k.r(.25, .45), k.r(.15, .35), .3), k.r(-.2, .2))
for i in range(6): k.box(k.pick(['dgrey', 'olive', 'cream']), (6.6 + i * .33, 0.78 + .1, 4.95), (.25, k.r(.1, .3), .3), yaw=k.r(-.3, .3))
k.papers(6.4, 4.7, 8.5, 5.0, 0.78, 6)
# corner dressing, clear of the fight space
k.sheet('plastic', (8.2, 5.15), (8.95, 4.2), 3.1, 0.05, 0.1, 14, 6)
for i in range(3): k.box('ply', (1.75 + i * .05, 1.2, 4.3 - i * .1), (.03, 2.4, 1.2), roll=-0.16 + i * .02, tint=k.vary(.85))
k.solid(RX0, 0, 3.6, 2.0, 2.4, RZ1, 'wood')
k.rubble((8.5, 0, 3.9), .5, 16, 'cream', .1); k.rubble((8.6, 0, -0.4), .4, 12, 'grey', .09); k.planks((8.3, 0, 0.4), 4, L=1.0)
k.rubble((3.0, 0, 4.4), .3, 8, 'grey', .06)
for i in range(10): k.fdec(k.pick(['stain0', 'stain1', 'stain2', 'crack', 'litter']), k.r(2.5, 8), 0, k.r(-1.8, 3.5), k.r(1, 2))
k.papers(2, -2, 8.5, 3.5, 0, 12)
# shelving and stacked crates in the corners
k.crate((8.65, 0, 3.5), (0.6, 0.4, 0.45), PI / 2); k.crate((8.65, 0.4, 3.5), (0.6, 0.4, 0.45), PI / 2 + .2)
for i in range(3): k.crate((1.9, i * 0.36, -2.1), (0.6, 0.36, 0.45), 0.2 * i)
k.solid(1.5, 0, -2.5, 2.3, 1.1, -1.8, 'wood')
k.sheet('plastic', (6.6, 5.12), (8.0, 5.12), 3.1, 0.9, 0.05, 16, 5, 2)
k.pipe('rust', [(RX0, 2.9, 5.05), (RX1, 2.9, 5.05)], 0.05, 8, 2.5); k.pipe('iron', [(8.85, 0, 5.0), (8.85, H, 5.0)], 0.06, 8)
k.bulb((5.2, H, 1.3), 0.45); lamp((5.2, 2.5, 1.3), '#ffd0a0', 9, 9, tag='room')
k.batten((5.5, 2.95, 4.3), PI / 2, 1.4, 'tube', 0.25); lamp((5.5, 2.6, 3.8), '#e0ecd8', 7, 7, tag='room')
lamp((8.2, 1.9, 2), '#d0e4e0', 6, 7, tag='daylight')
for i in range(5): k.dangle((k.r(2, 8.5), H, k.pick([-2.2, 4.9])), k.r(.4, .8))
k.wire((2, H, -1), (8, H, 0.5), 0.35); k.wire((3, H, 4), (7.5, H, 2.5), 0.3, mat='yellow')
# work lamp on a stand in the south-east corner
k.cyl('iron', (8.5, 0, 4.3), (8.5, 1.9, 4.3), .02, n=5); k.box('yellow', (8.5, 2.0, 4.3), (.3, .25, .12), yaw=-2.3); k.box('work', (8.45, 2.0, 4.25), (.24, .18, .04), yaw=-2.3)

# props
with k.prop('door303', swing=1.75, hinge=[0.55, 0, 0]):
    # local +z faces into the room (+X world); local +x is world -Z
    k.span('flush', -0.55, 0, -0.025, 0.55, 2.3, 0.025, 0.008); k.dec('base', (0, 0.3, 0.027), 1.08, 0.6); 
    with k.at(yaw=PI):
        k.sgn('n303', (0, 1.72, 0.026), 0.16); k.cyl('brass', (0, 1.55, .02), (0, 1.55, .035), .012, n=8)
        k.dec('base', (0, 0.3, 0.027), 1.08, 0.6); k.dec('stain2', (0.3, 1.1, 0.027), 0.4, 0.5); k.dec('leak0', (-0.2, 1.9, 0.027), 0.5, 0.75)
    for y in (.3, 1.15, 2.0): k.cyl('iron', (.55, y, 0), (.55, y + .11, 0), .012, n=6)
    for s in (1, -1):
        k.cyl('brass', (-0.46, 1.0, s * .02), (-0.46, 1.0, s * .08), .012, n=6); k.ball('brass', (-0.46, 1.0, s * .09), .032, 8)
        k.span('brass', -0.49, 0.93, s * .025, -0.43, 1.12, s * .03)
with k.prop('table'):
    k.span('desk', -0.75, 0.71, -0.5, 0.75, 0.75, 0.36, 0.01)
    for x in (-0.68, 0.68):
        for z in (-0.42, 0.28): k.box('dwood', (x, 0.355, z), (.06, .71, .06))
        k.box('dwood', (x, 0.2, -0.07), (.04, .06, .7))
    k.box('dwood', (0, 0.66, -0.44), (1.36, .1, .03)); k.box('dwood', (0, 0.66, 0.3), (1.36, .1, .03))
    for x in (-.68, .68): k.box('dwood', (x, .66, -.07), (.03, .1, .7))
    k.box('timberc', (0, .66, -.458), (.5, .08, .01), -1); k.ball('dwood', (0, .66, -.475), .015, 6)
with k.prop('chair'): k.chair((0, 0, 0), 0, 'dwood')
with k.prop('phone'):
    k.ext('black', [(-0.1, 0), (0.1, 0), (0.1, 0.09), (0.02, 0.1), (-0.1, 0.05)], 0.2, plane='zy', b=0.01)
    k.sgn('dial', (0, 0.078, -0.042), 0.09, 0.09, PI, pitch=-1.18, off=0.004)
    k.box('black', (0, 0.125, 0.05), (0.22, 0.035, 0.04), 0.012)
    for s in (-1, 1): k.cyl('black', (s * .1, 0.09, .05), (s * .1, 0.13, .05), .035, n=10)
    k.tube('black', spline([(-.12, .11, .05), (-.18, .01, 0), (-.14, .01, -.1), (-.1, .03, 0)], 8), .006, n=4)
with k.prop('laptop'):
    k.box('dgrey', (0, 0.015, 0), (0.34, 0.03, 0.26), 0.006); k.box('black', (0, 0.031, -0.02), (0.3, 0.004, 0.13))
    with k.at(0, 0.03, -0.13, pitch=-0.25):
        k.box('dgrey', (0, 0.12, 0), (0.34, 0.24, 0.015), 0.005); k.sgn('screen', (0, 0.125, 0.008), 0.3, 0.2, mat='lit', off=0.002)

# ================================================================== exterior
G = -7.0; FZ = -14.3
with k.part('outside'):
    # hotel rear facade
    k.fine = 4.0
    k.facade((12, FZ), (-10, FZ), G, 14, 'dbrick', floors=6, bay=3.0, win=(1.2, 2.0), start=0.9, fh=3.5, holes=[(12 - WW / 2, 12 + WW / 2, WS, WT)],
             skipw=lambda u, y: (abs(u - 12) < 1.6 and y < 1 and y > -1) or y < -6.5)
    with k.face((12, FZ), (-10, FZ)):
        k.fdoor(15, G, 1.2, 2.3, 'door3'); k.sgn('keepout', (16.5, G + 1.6, 0), .5)
        for i in (0, 2, 4): k.dec(f'graf{i % 4}', (2.5 + i * 4.2, G + 1.4, 0), 3.0)
        k.skirt(22, G, 1.2); k.grime(22, G, 12, 14, s=(2, 4))
        k.pipe('iron', [(0, G + 3.0, .15), (22, G + 3.0, .15)], .08, 8, 3); k.pipe('rust', [(0, G + 3.25, .12), (22, G + 3.25, .12)], .05, 6)
        k.pipe('iron', [(17.5, G, .12), (17.5, 14, .12)], .07, 6, 3)
        with k.at(18.5, 0, 0): k.fire_escape(3.6, 1.2, (0, 3.5, 7))
    k.solid(-10, G, FZ, -WW / 2, 14, ZN - .2, 'brick'); k.solid(WW / 2, G, FZ, 12, 14, ZN - .2, 'brick')
    k.solid(-WW / 2, G, FZ, WW / 2, 0, ZN, 'brick'); k.solid(-WW / 2, WT, FZ, WW / 2, 14, ZN, 'brick')
    k.floor('roof', -10, FZ, 12, 16, 14); k.span('dbrick', -10, 14, FZ, 12, 15, FZ + .3)

    # climbable fire escape
    def landing(x0, z0, x1, z1, y):
        k.span('plate', x0, y - .05, z0, x1, y, z1); k.span('iron', x0, y - .16, z0, x1, y - .05, z0 + .05); k.span('iron', x0, y - .16, z1 - .05, x1, y - .05, z1)
        k.span('iron', x0, y - .16, z0, x0 + .05, y - .05, z1); k.span('iron', x1 - .05, y - .16, z0, x1, y - .05, z1)
        k.solid(x0, y - .2, z0, x1, y, z1, 'metal', tag='floor')
        for x in (x0 + .2, x1 - .2): k.beam('iron', (x, y - 1.4, FZ), (x, y - .1, z0 + .1), .05); k.box('iron', (x, y - 1.4, FZ - .02), (.16, .24, .04), -1)
        # toe boards and the joints between floor plates
        k.span('iron', x0, y, z0, x1, y + .08, z0 + .015, -1, skip='y'); k.span('iron', x0, y, z0, x0 + .015, y + .08, z1, -1, skip='y')
        for x in np.arange(x0 + .75, x1 - .1, .75): k.floor('black', x - .006, z0, x + .006, z1, y + .002)
        for z in np.arange(z0 + .65, z1 - .1, .65): k.span('iron', x0, y - .14, z - .02, x1, y - .05, z + .02, -1, skip='YxX')
    Z1, Z2 = -15.6, -16.9
    landing(-1.5, Z2, 1.5, FZ, 0); landing(6.5, Z2, 8.0, FZ, -3.5)
    k.floor('plate', -WW / 2, FZ, WW / 2, ZN, 0.005)
    with k.at(6.5, -3.5, (Z1 + Z2) / 2, -PI / 2): k.stairs('iron', 1.2, 3.5, 5.0, 16, open_=True, cmat='metal')
    with k.at(1.5, G, (Z1 + FZ) / 2 - .05, PI / 2): k.stairs('iron', 1.2, 3.5, 5.0, 16, open_=True, cmat='metal')
    k.rail('iron', [(1.5, 0, Z1), (1.5, 0, FZ)], 1.0, .022, 1.3, 1, .3, col=True)
    k.rail('iron', [(-1.5, 0, FZ), (-1.5, 0, Z2), (1.5, 0, Z2)], 1.0, .022, 1.5, 1, .3, col=True)
    k.rail('iron', [(1.5, 0, Z2), (6.5, -3.5, Z2)], 1.0, .022, 1.7, 1, .35)
    k.rail('iron', [(1.5, 0, Z1), (6.5, -3.5, Z1)], 1.0, .022, 1.7, 1)
    k.rail('iron', [(6.5, -3.5, Z2), (8.0, -3.5, Z2), (8.0, -3.5, FZ)], 1.0, .022, 1.5, 1, .3, col=True)
    k.rail('iron', [(1.5, G, Z1), (6.5, -3.5, Z1)], 1.0, .022, 1.7, 1, .35)
    k.solid(1.5, G, Z2 - .1, 6.5, 1.2, Z2, 'metal', clip=True); k.solid(1.5, G, Z1 - .04, 6.5, 1.2, Z1 + .04, 'metal', clip=True)
    k.solid(6.5, G, Z2, 8.0, -3.7, FZ, 'metal', clip=True)
    # upper decorative flights
    with k.at(0, 0, FZ, PI): k.fire_escape(3.4, 1.3, (3.5, 7.0, 10.5))

    # yard and alley
    k.floor('asphalt', -10, -24, 12, FZ, G, cell=2); k.floor('cobble', -3.5, -64, 3.5, -24, G, cell=2)
    k.block_(-30, -64, -10, FZ, G, 16, 'brick', 'e', start=4.5); k.block_(12, -64, 30, FZ, G, 12, 'brick2', 'w', start=4.5)
    k.block_(-10, -64, -3.5, -24, G, 10, 'brick2', 'es', start=4.2, fh=3.4)
    k.block_(3.5, -64, 12, -24, G, 13, 'brick', 'ws', start=4.2, fh=3.4); k.fine = None
    for a, b in (((-3.5, -24), (-3.5, -64)), ((3.5, -64), (3.5, -24)), ((-10, FZ), (-10, -24)), ((12, -24), (12, FZ)), ((-10, -24), (-3.5, -24)), ((3.5, -24), (12, -24))):
        L = math.dist(a, b)
        with k.face(a, b):
            k.skirt(L, G, 1.3); k.grime(L, G, 10, int(L / 2), s=(2, 4.5))
            k.pipe('iron', [(0, G + 3.3, .14), (L, G + 3.3, .14)], .07, 6, 4); k.pipe('rust', [(0, G + 3.55, .1), (L, G + 3.55, .1)], .04, 5)
            u = 3
            while u < L - 2:
                r = k.r()
                if r < .3: k.fdoor(u, G, 1.1, 2.2, k.pick(['door0', 'door1', 'door3'])); k.box('conc', (u, G + .08, .3), (1.6, .16, .6)); k.box('iron', (u, G + 2.7, .15), (.3, .15, .3))
                elif r < .5 and L > 8:
                    k.span('shutter', u - 1.4, G, 0, u + 1.4, G + 2.8, .05, skip='zy'); k.span('iron', u - 1.5, G + 2.8, 0, u + 1.5, G + 3.1, .3); k.dec(f'graf{k.rnd.randint(0, 3)}', (u, G + 1.3, .06), 2.6)
                elif r < .65: k.dec(f'graf{k.rnd.randint(0, 3)}', (u, G + 1.5, 0), 3.0)
                elif r < .8: k.dec(f'tag{k.rnd.randint(0, 5)}', (u, G + 1.5, 0), 2.4)
                else:
                    for j in range(4): k.sgn(f'poster{k.rnd.randint(0, 7)}', (u - 1 + j * .65, G + 1.6 + k.r(-.1, .1), 0), .6)
                k.dec(f'tag{k.rnd.randint(0, 5)}', (u + 2, G + k.r(1, 2), 0), 1.2)
                u += k.r(5, 8)
            for i in range(int(L / 12) + 1):
                p = k.r(1, L - 1); k.pipe('iron', [(p, G, .1), (p, 10, .1)], .06, 6, 3)
            if L > 20:
                for p in (10, 28):
                    with k.at(p, 0, 0): k.fire_escape(4, 1.2, (-3.2, 0.2, 3.6, 7.0))
    # dressing
    k.car((-2.2, G, -44), 0.06, '#6c7070', wreck=True); k.car((9.8, G, -21), 1.3, '#4a5048', wreck=True)
    k.dumpster((2.6, G, -33), -PI / 2); k.dumpster((-8.9, G, -19), PI / 2, 'blue'); k.dumpster((-2.6, G, -56), PI / 2)
    for p in ((3.0, -29), (-3.0, -36), (3.0, -50), (-3.0, -27), (3.0, -60), (-5, -23.4), (-4, -15), (10.5, -15.2), (0.5, -15.0)):
        k.trash((p[0], G, p[1]), 6, 0.7)
    for p in ((3.1, -38), (3.1, -38.8), (-3.1, -50), (-6.5, -23.5)): k.bin((p[0], G, p[1]), lid=k.r() < .5); k.post(p[0], G, p[1], .3, .85, 'metal')
    k.pallet((3.0, G, -42), 1.5); k.pallet((3.0, G + .14, -42), 1.4)
    for i in range(5): k.carton((-3.0, G + (i // 3) * .45, -31 + (i % 3) * .6), (.55, .45, .5), 0.1 * i)
    for i in range(14): k.fdec(k.pick(['puddle', 'stain0', 'crack', 'litter', 'stain2']), k.r(-2.5, 2.5), G, k.r(-62, -18), k.r(1.5, 3.5))
    for i in range(4): k.fdec(k.pick(['stain1', 'litter', 'crack']), k.r(-8, 10), G, k.r(-23, -18), 3)
    k.fdec('manhole', 0.5, G + .004, -40, 0.9); k.fdec('drain', -2.5, G, -22, 0.8, roll=0)
    for z in (-30, -41, -53): k.wire((-3.5, 2 + k.r(0, 3), z), (3.5, 3, z - 3), 0.8, .015); k.wire((-3.5, 2.5, z - 1), (3.5, 4, z + 1), 0.6, .012)
    k.papers(-3, -62, 3, -18, G, 30)
    k.anchor('escape', 0, 0, -15.2, 0); k.anchor('esc_mid', 7.25, -3.5, -15.6, PI / 2); k.anchor('esc_foot', 0.6, G, -15.0, PI / 2)
    k.anchor('yard', 0, G, -20, 0); k.anchor('alley_mid', 0.3, G, -40, 0); k.anchor('alley_start', 0, G, -58, 0); k.anchor('alley_far', 0, G, -63, 0)

    with k.own(7295), k.sharp():
        keep = C.Keep(k, 1.5, .4).path([[0, G, -64], [0.3, G, -40], [0, G, -20], [0.6, G, -15]], 2.0).box(-3, -18.5, 9, FZ)
        for p in ((3.0, -29), (-3.0, -36), (3.0, -50), (-3.0, -27), (3.0, -60), (-5, -23.4), (-4, -15), (10.5, -15.2), (3.1, -38.4), (-3.1, -50), (-6.5, -23.5), (3.0, -42), (-3.0, -30.4), (-1.5, -58), (1.6, -60.5)): keep.pt(*p, 1.3)
        for a, b in (((-3.5, -24), (-3.5, -64)), ((3.5, -64), (3.5, -24)), ((-10, FZ), (-10, -24)), ((12, -24), (12, FZ)), ((-10, -24), (-3.5, -24)), ((3.5, -24), (12, -24))):
            L = math.dist(a, b); C.along(k, keep, a, b, G, C.ALLEY, 4.0, .2, .85)
            with k.face(a, b):
                C.course(k, 'conc', L, G + 3.8, .2, .12); C.cables(k, L, G + 3.72, 2, 4.0)
                if L > 20: C.course(k, 'conc', L, G + 10.6, .18, .1)
                for u in np.arange(5.5, L - 2, 11): C.meterbox(k, u + k.r(-1, 1), G + 1.2, G + 3.3)
                for u in np.arange(2, L - 1, 9): C.grille(k, u, G + 2.55, .7, .45) if k.r() < .6 else C.cagelamp(k, u, G + 2.9)
                for i in range(int(L / 6)): C.weeds(k, (k.r(1, L - 1), G, .08), 6)
        with k.face((12, FZ), (-10, FZ)):
            C.course(k, 'conc', 22, 3.3, .2, .1); C.meterbox(k, 5, G + 1.2, G + 3.0); C.grille(k, 19.5, G + 2.2); C.cagelamp(k, 15, G + 2.75)
            C.hood(k, 15, G + 2.6, 1.8, .6)
        for i in range(20): C.litter(k, (k.pick([-1, 1]) * k.r(2.2, 3.3), G, k.r(-63, -25)), 2, .3)
        for i in range(10): k.fdec(k.pick(['puddle', 'puddle', 'stain1']), k.r(-2, 2), G + .004, k.r(-62, -25), k.r(1.2, 2.4))
        C.roofplant(k, -9, -60, -5, -28, 10, 3); C.roofplant(k, 5, -60, 10, -28, 13, 3); C.roofplant(k, -6, -10, 8, 6, 14, 4)
        C.parapet(k, 'brick2', -10, -64, -3.5, -24, 10, .7, sides='es'); C.parapet(k, 'brick', 3.5, -64, 12, -24, 13, .7, sides='ws')
        # treads get a lip and the rails get feet
        for (x, y, z, yw) in ((6.5, -3.5, (Z1 + Z2) / 2, -PI / 2), (1.5, G, (Z1 + FZ) / 2 - .05, PI / 2)):
            with k.at(x, y, z, yw):
                for i in range(16): t = 5.0 / 16; yy = (i + 1) * 3.5 / 16; k.span('iron', -.6, yy - .08, i * t, .6, yy - .04, i * t + .015, -1, skip='YxX')

    # street at the mouth of the alley
    k.span('pave', -80, G - .2, -68, 80, G, -64, skip='y'); k.floor('asphalt', -80, -82, 80, -68, G - .15); k.span('pave', -80, G - .2, -86, 80, G, -82, skip='y')
    k.solid(-3.5, G, -64.5, 3.5, 5, -64, clip=True)
    for x in range(-70, 70, 8): k.box('yellow', (x, G - .145, -75), (3, .01, .15), skip='y')
    # Across the street: a block under wraps with a loading bay, between older frontages of uneven height.
    with k.own(7301), k.part('across', noshadow=1):
        RR = random.Random(73); BZ = -87.0
        # the wrapped building
        X0, X1, TOP = -22.0, 2.0, G + 21.8
        k.span('conc', X0, G, -110, X1, TOP, BZ - 1.5, skip='yZ', tint='#8a8a84')
        with k.face((X0, BZ - 1.5), (X1, BZ - 1.5)):
            L = X1 - X0
            k.fwall('block', L, G, G + 5, [(8, 15, G, G + 4.2)], 6, 'conc')
            k.panel('void', 8, G, 15, G + 4.2, -6); k.floor('conc', 8, -6, 15, 0, G + .01)
            k.span('shutter', 8, G + 3.2, -.3, 15, G + 4.2, -.2); k.span('yellow', 7.7, G, 0, 8, G + 4.2, .15); k.span('yellow', 15, G, 0, 15.3, G + 4.2, .15)
            k.box('work', (11.5, G + 3.9, -3), (1.5, .08, .2)); k.sgn('keepout', (16.3, G + 1.8, .02), .8); k.sgn('nopark', (6.8, G + 2, .02), .5)
            k.fdoor(4.5, G, 1.2, 2.3, 'door3')
            k.dec('graf1', (2, G + 1.5, .01), 3); k.skirt(8, G, 1)
            # bare concrete frame behind the netting
            k.panel('void', 0, G + 5, L, TOP)
            for f in range(5):
                v = G + 5 + f * 3.2; k.span('conc', 0, v, 0, L, v + .5, .6, skip='z')
                for i in range(7): k.span('conc', i * 3.9, v, 0, i * 3.9 + .6, v + 3.2, .5, skip='zyY')
            scaffold(k, L, G + 5, TOP, RR, 1.6, 2.4, 2.4, gaps=[(12, 19.2, G + 7.4, G + 12.2), (0, 7.2, G + 14.6, G + 22), (19.2, 24, G + 17, G + 22)])
            # hoarding and a covered walkway
            for u0, u1 in ((0, 7.5), (15.5, L)):
                k.span(k.c('#3c5a4c'), u0, G + 4.4, 0, u1, G + 4.7, 3.2); k.span(k.c('#34503f'), u0, G + 4.7, 3.1, u1, G + 5.6, 3.2)
                for u in np.arange(u0 + .2, u1, 3.0): k.cyl('iron', (u, G, 3.0), (u, G + 4.4, 3.0), .06, n=6, caps=False)
            k.span('ply', 17.2, G, 1.0, 23.8, G + 2.6, 1.1)
            for i in range(6): k.sgn(f'poster{(i * 3) % 8}', (17.9 + i * 1.0, G + 1.5 + k.r(-.1, .1), 1.11), .8, roll=k.r(-.05, .05))
            k.dec('tag2', (20, G + 1.2, 1.13), 2.5)
            k.span('conc', 4, TOP, -8, 12, TOP + 3.5, -3); k.cyl('iron', (18, TOP, -6), (18, TOP + 9, -6), .12, n=5)
        # water tank on the roof next door
        def tank(x, y, z):
            for i in range(4): a = i * PI / 2 + .78; k.cyl('iron', (x + math.cos(a) * 1.6, y, z + math.sin(a) * 1.6), (x + math.cos(a) * 1.6, y + 3, z + math.sin(a) * 1.6), .1, n=4)
            k.cyl('timberc', (x, y + 3, z), (x, y + 6.5, z), 2.1, n=12); k.cyl('dgrey', (x, y + 6.5, z), (x, y + 8, z), 2.3, .1, n=12)
        def house(x0, x1, h, mat, z=BZ, bay=3.0, win=(1.3, 1.9), esc=None, shops=True):
            k.block_(x0, -110, x1, z, G, G + h, mat, 's', col=False, start=5.2, fh=3.4, bay=bay, win=win, ac=.2)
            with k.face((x0, z), (x1, z)):
                L = x1 - x0
                if shops: frontage(k, L, G, RR, detail=0)
                k.span('conc', 0, G + 4.6, 0, L, G + 4.9, .5, skip='z')
                k.grime(L, G + 5, G + h, int(L / 4), ('leak0', 'leak1'), s=(2, 4))
                for f in range(1, int((h - 5) / 3.4), 2): k.span('conc', 0, G + 4.9 + f * 3.4 - .3, 0, L, G + 4.9 + f * 3.4 - .1, .15, skip='z')
                if esc:
                    with k.at(esc, 0, 0): k.fire_escape(4, 1.2, tuple(G + 4.9 + f * 3.4 for f in range(int((h - 6) / 3.4))))
                k.span(mat, 0, G + h, -.3, L, G + h + .8, 0)
        house(-44, -22, 17, 'brick', BZ + .5, esc=17)
        house(-62, -44, 27, 'brick2', BZ - 1, bay=2.6, win=(1.1, 2.1))
        house(2, 14, 13, 'dbrick', BZ + .8, bay=3.6, win=(1.8, 1.8), esc=8)
        house(14, 32, 30, 'conc', BZ - 2, bay=4, win=(2.6, 1.7))
        tank(-36, G + 17, -94); tank(8, G + 13, -96)
        # a taller slab set back behind the site
        k.tower(-20, -150, 10, -125, 60, G, 'fac3'); k.tower(-60, -140, -34, -118, 44, G, 'fac4')
        # blade sign and clutter on the far pavement
        k.box('red', (-23.2, G + 8, BZ + 1.3), (.2, 3.4, 1.1)); k.sgn('cjk1', (-23.09, G + 8, BZ + 1.3), 1.0, 3.2, PI / 2); k.sgn('cjk1', (-23.31, G + 8, BZ + 1.3), 1.0, 3.2, -PI / 2)
        k.car((-15.5, G - .15, -80.3), -PI / 2, '#3a4448', 'van', collide=False, lite=True); k.car((-4, G - .15, -80.2), -PI / 2, '#c8a020', 'taxi', collide=False)
        k.car((-13, G - .15, -70), PI / 2, '#2e3a34', collide=False, lite=True); k.car((16, G - .15, -70), PI / 2, '#7a7468', collide=False, lite=True)
        k.car((-30, G - .15, -73.2), PI / 2, '#8a9488', 'bus', collide=False, lite=True)
        for x in (-12.5, -8.5):
            for j in range(3): k.cyl(k.c('#c85a20', 'satin'), (x + j * .8, G - .15, -81.5 + j * .3), (x + j * .8, G + .55, -81.5 + j * .3), .16, .03, n=8)
        k.streetlamp((-24, G, -82.4), 0); k.hydrant((-2, G, -82.6)); k.bin((-21, G, -82.8)); k.mailbox((5, G, -82.8), PI)
        k.trash((-21, G, -87), 5, .8); k.pallet((-5.8, G, -87.8), .2); k.pallet((-5.8, G + .14, -87.8), .3)
        for i in range(4): k.carton((-16 + (i % 2) * .7, G + (i // 2) * .5, -87.6), (.6, .5, .6), .1 * i)
    k.tower(32, -110, 60, -86, 40, G, 'fac1'); k.tower(-90, -110, -62, -86, 30, G, 'fac4')
    k.tower(-60, -64, -30, -40, 30, G, 'fac3'); k.tower(30, -64, 60, -40, 24, G, 'fac4')
    for i, x in enumerate((-20, -9, 8, 22)): k.car((x, G - .15, -70 if i % 2 else -80), PI / 2 * (1 if i % 2 else -1), k.pick(['#5a6064', '#6a2a24', '#2a3a4a', '#8a8478']), collide=False, lite=abs(x) > 10)
    k.streetlamp((-11, G, -67.6), PI); k.streetlamp((14, G, -82.4), 0)
    # neon blade sign on the corner
    sx, sy, sz = 3.0, 2.5, -66.0
    with k.at(sx, sy, sz, -0.9):
        k.box(k.c('#16302e', 'satin'), (0, 0, 0), (3.6, 3.3, 0.4), 0.05)
        for s in (0, PI):
            with k.at(yaw=s):
                k.dec('neon', (0, 0, 0.2), 3.3, mat='neon', off=0.02)
        for i in range(7):
            for yy in (-1.75, 1.75): k.ball('neonb', (-1.8 + i * .6, yy, 0), .1, 6)
        for i in range(5):
            for xx in (-1.95, 1.95): k.ball('neonb', (xx, -1.2 + i * .6, 0), .1, 6)
    for yy in (-1.2, 1.2): k.beam('iron', (sx, sy + yy, sz), (5.5, sy + yy, -64), .1)
    k.beam('iron', (sx, sy + 1.6, sz), (5.5, sy + 4, -64), .05)
    k.mark('neon', (sx, sy, sz)); k.lamp((sx - 1, sy, sz + 1), '#50f0e0', 30, 16, tag='neon')
    # street name
    with k.at(-5, 0, 0):
        k.cyl('iron', (-3.0, G, -67.5), (-3.0, G + 3.4, -67.5), .04, n=6)
        k.box('green', (-3.0, G + 3.3, -67.5), (1.0, .22, .02)); k.sgn('st_wabash', (-3.0, G + 3.3, -67.49), 1.0, .21); k.sgn('st_wabash', (-3.0, G + 3.3, -67.51), 1.0, .21, PI)
        k.box('green', (-3.0, G + 3.05, -67.5), (.02, .22, 1.0)); k.sgn('st_lake', (-2.99, G + 3.05, -67.5), 1.0, .21, PI / 2); k.sgn('st_lake', (-3.01, G + 3.05, -67.5), 1.0, .21, -PI / 2)

with k.part('skyline', noshadow=1):
    k.skyline(0, -30, 110, 220, 46, G, (30, 150))
    for x, z, h in ((-45, 0, 40), (45, 5, 34), (0, 40, 50), (-40, -40, 45), (48, -30, 60)): k.tower(x - 12, z - 12, x + 12, z + 12, h, G)
    k.floor('asphalt', -300, -300, 300, 300, G - .3)

lamp((0, 2.0, -12.5), '#d8e8e4', 14, 12, tag='daylight')
k.anchor('room_back', 7.6, 0, -1.2, -2.2); k.anchor('hall_n', 0, 0, -7, 0); k.anchor('cross', -4.5, 0, 2.8, PI / 2); k.anchor('cross_e', 4.5, 0, -6.4, -PI / 2)

# Dressing added later. The corridor and room 303 are shared with other acts and fought through,
# so it stays flat on the floor, tight to the walls or overhead.
with k.own(7300), k.sharp():
    for i in range(16):
        s = k.pick([-1, 1]); z = k.r(-13, 8)
        if (s > 0 and (-1 < z < 2 or EX0 - .3 < z < EX1 + .3)) or (s < 0 and (CX0 - .3 < z < CX1 + .3 or -1 < z < 2)): continue
        C.chips(k, (s * 1.15, 0, z), 8, .25, k.pick(['grey', 'dgrey']), .025)
    for i in range(14): C.scrap(k, (k.r(-1.1, 1.1), 0, k.r(-13, 13)), .1)
    for i in range(10): k.fdec(k.pick(['stain1', 'stain2', 'crack2', 'scorch']), k.r(-.8, .8), .002, k.r(-13, 8), k.r(.6, 1.2))
    # cable runs and hangers overhead
    for j in range(3):
        for z in np.arange(ZN, ZV - 2, 2.8): k.tube('cable', sag((.75 + j * .06, H - .08, z), (.75 + j * .06, H - .08, z + 2.8), .08 + j * .05, 5), .012, n=3, caps=False)
    for z in np.arange(ZN + 1.5, ZV, 3): k.box('iron', (-1.12, 3.06, z), (.02, .22, .04), -1); k.box('iron', (-1.06, 2.9, z), (.2, .015, .04), -1)
    for z in (-9.8, -1.6, 5.6): k.box('galv', (1.2, 2.95, z), (.12, .12, .12), -1)
    with k.face(*west):
        C.switch(k, ZV + 8.6, 1.3); C.flyers(k, ZV + 1.0, 1.5, 2, .02); k.dec('crack2', (ZV + 6.5, 2.2, .02), 1.2)
    with k.face(*east): C.switch(k, -12.3 - ZN, 1.3); k.sgn('notice', (7.6 - ZN, 1.5, .02), .25, roll=.08)
    # cross passages, behind the barriers
    C.stack(k, (-7.0, 0, 3.4), PI / 2); C.drum(k, (6.6, 0, -5.8), 0); C.debris(k, (6.4, 0, -6.6), 0)
    # vestibule corners
    C.stack(k, (2.3, 0, 12.4), -PI / 2); C.debris(k, (-2.2, 0, 13.5), 0); C.flatcard(k, (-2.3, 0, 10.6), PI / 2)
    for i in range(3): k.lathe(k.pick(['white', 'grey']), [(0, 0), (.09, 0), (.09, .19), (.08, .19), (0, .18)], (2.5 - (i % 2) * .2, 0, 9.6 + (i // 2) * .2), 8)
    with k.face((VX, ZS), (-VX, ZS)):
        k.dec('leak0', (.8, 2.6, 0), 1.2, 1.6); k.dec('crack', (4.4, .8, 0), 1.2); C.grille(k, .6, .5, .6, .4)
    with k.face((-VX, ZS), (-VX, ZV)): C.meterbox(k, 3.0, 1.3, 2.9)
    # room 303: overhead and on the counters only
    for i in range(8): C.scrap(k, (k.r(2.2, 8.4), 0, k.r(-2, 3.6)), .1)
    for i in range(4): C.jar(k, (4.5 + (i % 2) * .1 - (i // 2) * 2.4 + .1, .78, 5.08), .05, .15)
    for j in range(2):
        for x in np.arange(RX0, RX1 - 2, 2.5): k.tube('cable', sag((x, H - .08, -1.6 + j * .07), (x + 2.5, H - .08, -1.6 + j * .07), .1 + j * .06, 5), .012, n=3, caps=False)
    k.dec('leak1', (RX1, 2.3, -.8), 1.4, 1.8, -PI / 2); k.dec('stain2', (3.2, 2.4, RZ1 - .03), 1.3, 1.3, PI)

# rails and treads of the fire escape keep their shadows
k.standins({'static': dict(wide=.18, long=1.5), 'outside': dict(wide=.35, long=4, thin=(-2, G, -17.5, 8.5, 1.5, FZ - .05))}, ground=G + .1)
if 'noao' in ARGS: k.done()
else:
    a1 = k.bake(('static',), 1.0, 0.6, 10, LIGHTS, amb=0.62, gain=0.9)
    a2 = k.bake(('outside', 'across'), 2.5, 0.5, 8)
    k.done(ao=lambda n, g: a1(n, g) if n == 'static' else a2(n, g), pbits=16)
