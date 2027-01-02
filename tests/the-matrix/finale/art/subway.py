"""Wells Street subway station. A central aisle between two colonnades runs along Z, with the track on the +X side,
a side aisle on the -X side and the exit stairs at the +Z end.
blender -b --python tests/the-matrix/finale/art/subway.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
import clutter as C
import scans

k = Arch('subway', 6776)
k.m('floor', 'sfloor')
for key, tint in (('conc', None), ('dconc', '#8a8c84'), ('soot', '#55564f'), ('step', '#9a9c94'), ('tunw', '#3a3a36')): k.m(key, 'spier', tint, bump=.55)
k.tex('plaster', 'swall', whole=1); k.tex('dplaster', 'swall', tint='#8c8c84', whole=1)
k.m('skim', 'sskim'); k.m('dskim', 'sskim', '#a0a098'); k.m('tile', 'stile', '#c8c4b4'); k.m('gtile', 'stile', '#8aa898')
k.m('gravel', tint='#a09a90')
k.m('flute', 'sflute', '#e0e4e4')
k.tex('blanket', 'swool', tint='#8a8a78', double=1); k.tex('blanket2', 'swool', tint='#7a6458', double=1); k.tex('tarp', 'swool', tint='#9a8a70', double=1)
HERO = k.skinmat('sh_side'); PROP = k.skinmat('sp_seat')
k.tex('hoard', 'ssign', emit_k=1.2, rough=0.6, color='#808080', own=1)
k.tex('cabin', 'ssign', emit_k=0.6, rough=0.2, color='#606060')
k.tex('glowsign', 'ssign', emit_k=2.2, rough=0.4)
k.tex('daylight', 'ssign', emit_k=0.9, rough=0.6, color='#303030')
k.glow('lamp', '#ffe2b0', 7); k.glow('tube', '#d8f4ec', 5); k.glow('tunl', '#ffa860', 6)
k.glow('head', '#ffe0b8', 20)
k.glass('glass', '#708880', 0.12); k.glass('tglass', '#20302e', 0.15)
k.col('ss', '#8a9090', 'metal'); k.col('ssd', '#5a5e60', 'metal'); k.col('edgey', '#8a7a40', 'matte'); k.col('sleeper', '#3a3028', 'matte')
k.col('ssheet', '#8a9090', 'metal'); k.col('bench', '#4a3c2c', 'satin'); k.col('rust', '#4a3a30', 'dull')
k.col('housing', '#3a3c3a', 'dull'); k.col('dead', '#6a6a60', 'gloss'); k.col('lining', '#a8b8b0', 'satin'); k.col('seatc', '#4a7a6c', 'satin')
k.surf_in = {'car': {'dmatte': 'dpaint', 'dgloss': 'dpaint', 'diron': 'dmetal', 'dsheet': 'dmetal'}, 'doors': {'*': 'dmetal'}, 'prop_handset': {'*': 'dgloss'}, 'tunnel': {'*': 'diron'},
             'show_': {'*': 'dmatte'}, 'rich': {'dcard': 'dmatte', 'dgrain': 'dmatte', 'dgloss': 'dpaint'}}
k.surf_max = 5

P = scans.Pack(k, 'scan_subway', 1024)
P.add('bag', 'trashbag', tris=500, px=256, gain=1.6)
P.add('case', 'vintage_suitcase', tris=900, px=384, pick='_02_', drop='clasp', sat=.7, tint='#c8a088', gain=.9)
P.add('case2', 'vintage_suitcase', tris=600, px=256, pick='_01_', drop='clasp', sat=.4, gain=.7)
P.add('box', 'cardboard_box_01', tris=300, px=256, sat=.7, gain=.7)
P.add('bin', 'metal_trash_can', tris=900, px=384, drop='lid|rust', h=.8, gain=.9)
P.add('lid', 'metal_trash_can', tris=200, px=128, pick='^metal_trash_can_lid$', gain=.9)
P.add('tin', 'can_rusted', tris=120, px=128, s=.8)
P.add('util', 'utility_box_01', tris=500, px=256, sat=.5)
P.add('jug', 'plastic_bottle_gallon', tris=200, px=128, gain=.7)
P.build()

WX, EX, Z0, Z1, H = -7.6, 4.0, -42.0, 36.0, 5.0     # back wall, platform edge, ends, ceiling
TY, TX, FX = -1.25, 5.75, 9.0                        # track bed, track centre, far wall
PX, QX = 2.4, -4.8                                   # the two colonnades
GY = 3.65                                            # underside of the girders
WTOP = 4.0                                           # height of the walls in the side aisle
NX, NZ, NZ1, NB = -9.6, -18.0, -8.0, -24.0           # the sleeper's corner: side wall, end wall, mouth, back of the block behind
PZ = [z for z in range(-36, 31, 6)]
QZ = [z for z in PZ if z not in (-12, -18)]
KIO = (7.0, 11.0)                                    # kiosk
ENT = (-40.0, -36.5)                                 # passage the trio arrive through
CRZ, CRY = -3.0, 1.55                                # where the crater opens
WAZ = 15.0                                           # where the first crack opens


def swatch(name, c, w, h, yaw=0, mat='glowsign', **kw):
    """A flat lit panel in one colour of the sign atlas."""
    u0, v0, u1, v1 = k.cell('ss_' + name); cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    k.quad(mat, c, w, h, yaw, uv=(cu - .001, cv - .001, cu + .001, cv + .001), **kw)


def lamp(p, c='#ffe2b8', i=14, r=13, **o): k.lamp(p, c, i, r, **o)


def facing(g_fn, want):
    """Build a grid whose normals agree with `want`."""
    g = g_fn(False)
    return g if (g.n @ np.asarray(want, float)).mean() >= 0 else g_fn(True)


def sheet(mat, Pg, want, **kw):
    hard = kw.pop('hard', None); uv = kw.pop('uv', None)
    return k.add(mat, facing(lambda f: grid(Pg, flip=f, hard=hard, uv=uv), want), **kw)


def sk(cell, c, s, b=.01, sc=1.0, **kw):
    """A box wearing a prop surface at a steady scale."""
    return k.sbox('sp_' + cell, c, s, b, scale=sc, off=(k.r(), k.r()), **kw)


def sks(cell, x0, y0, z0, x1, y1, z1, b=.01, sc=1.0, **kw):
    return sk(cell, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), b, sc, **kw)


def strip(a, b, holes=(), y1=WTOP, off=0.0, mat='plaster', depth=0.0, cell=1.0):
    """A run of the long plastered wall."""
    with k.face(a, b): k.mwall(mat, math.dist(a, b), 0, y1, stripmap(8, 4, off), holes, depth, 'dconc', cell)


def paper(p, s=.3, cell='sp_news', lift=None, tint='#98948a'):
    """A curled sheet lying on the floor."""
    a = k.r(0, 6.3); c, sn = math.cos(a), math.sin(a); lift = k.r(.005, .05) if lift is None else lift
    G = np.zeros((4, 3, 3))
    for i in range(4):
        for j in range(3):
            u, v = (j - 1) * s * .4, (i / 3 - .5) * s
            G[i, j] = (p[0] + u * c - v * sn, p[1] + .006 + lift * max(0, i - 1) ** 2 / 4 + .006 * (j == 1), p[2] + u * sn + v * c)
    k.skin(cell, facing(lambda f: grid(G, flip=f), (0, 1, 0)), mode='uv', tint=tint)


def scraps(x0, z0, x1, z1, n, y=0):
    for _ in range(n): paper((k.r(x0, x1), y, k.r(z0, z1)), k.r(.14, .34), k.pick(['sp_news', 'sp_news', 'sp_card0', 'sp_card1']))


# ------------------------------------------------------------------ platform
k.floor('floor', WX, Z0, EX, Z1, cell=1.5); k.floor('floor', NX, NZ, WX, NZ1, cell=1.0)
k.solid(NX - 1, TY - 1, Z0 - 1, EX, 0, Z1, 'concrete', tag='floor')
k.span('dconc', EX - 0.5, -0.25, Z0, EX + 0.03, 0.006, Z1, 0.02)
for z in np.arange(Z0 + 1.5, Z1, 1.5): k.floor('black', EX - .5, z - .006, EX + .02, z + .006, .008)
k.span('edgey', EX - 0.42, 0.006, Z0, EX - 0.32, 0.009, Z1, -1, skip='y')
k.wall('dconc', (EX - 0.3, Z1), (EX - 0.3, Z0), TY, -0.2, cell=3)
for z in range(-33, 34, 12): k.fdec('sd_clear', EX - 0.75, 0, z, 2.0, roll=PI / 2)
k.solid(EX, 0, Z0, EX + 0.2, 4, Z1, clip=True, id='edge')
for i in range(20): k.fdec(k.pick(['sd_damp0', 'sd_damp1', 'sd_damp0', 'sd_gum']), k.r(WX + 1, EX - 1.2), 0, k.r(Z0 + 2, Z1 - 2), k.r(1.5, 3.2))
for i in range(6): k.fdec('sd_crack', k.r(QX, PX), 0, k.r(Z0 + 4, Z1 - 4), k.r(2, 3.5))
for i in range(10): k.fdec('sd_litter', k.pick([WX + .8, QX + k.r(-.8, .8), PX + k.r(-.5, .8)]), 0, k.r(Z0 + 2, Z1 - 2), k.r(1, 1.6))
scraps(WX + .3, Z0 + 1, EX - .6, Z1 - 1, 30)

# ------------------------------------------------------------------ roof structure: two deep girders and a dark ribbed soffit
k.floor('soot', QX, Z0, EX + 0.5, Z1, H, down=True, cell=3)
k.floor('soot', WX, Z0, QX, Z1, WTOP, down=True, cell=3); k.floor('soot', NX, NZ, WX, NZ1, WTOP, down=True, cell=2)
k.solid(NX, H, Z0, FX, H + .5, Z1, 'concrete', tag='ceiling')
k.solid(NX, WTOP, Z0, QX, WTOP + .5, Z1, 'concrete', tag='ceiling')
for z in PZ:
    k.span('dconc', QX, H - 0.75, z - 0.22, PX, H, z + 0.22, 0.03, skip='YxX')
    k.span('dconc', WX, WTOP - .3, z - .2, QX, WTOP, z + .2, -1, skip='YxX')
    for d in (1.5, 3, 4.5): k.span('soot', QX, H - 0.3, z + d - .1, PX, H, z + d + .1, -1, skip='YxX')
for d in (1.5, 3, 4.5): k.span('soot', QX, H - 0.3, Z0 + d - .1, PX, H, Z0 + d + .1, -1, skip='YxX')


def girder(x0, x1, faces):
    k.span('conc', x0, GY + .12, Z0, x1, H, Z1, -1, skip='YyzZ')
    k.span('conc', x0 - .06, GY, Z0, x1 + .06, GY + .14, Z1, .03, skip='zZ')
    k.span('dconc', x0 - .05, H - .45, Z0, x1 + .05, H - .33, Z1, -1, skip='zZ')
    for x, s in faces:
        a, b = ((x, Z1), (x, Z0)) if s > 0 else ((x, Z0), (x, Z1))
        with k.face(a, b):
            for i in range(13):
                u = i * 6 + .6
                C.raised(k, 'dconc', u, GY + .3, u + 4.8, H - .6, 0, .02, .05)
                if k.r() < .5: k.dec(k.pick(['sd_rust0', 'sd_rust1', 'sd_soot0']), (u + k.r(.5, 4.3), GY + .7, .025), .6, 1.2)


girder(PX - .38, PX + .38, [(PX - .38, -1), (PX + .38, 1)])
girder(QX - .38, QX + .38, [(QX + .38, 1)])
k.pipe('rust', [(-2.9, H - .95, Z0), (-2.9, H - .95, Z1)], .08, 8, 6); k.pipe('iron', [(-2.6, H - .9, Z0), (-2.6, H - .9, Z1)], .04, 6)
k.span('housing', .6, H - .9, Z0, 1.1, H - .86, Z1, -1, skip='Y')
for i in range(4): k.tube('cable', [(.68 + i * .11, H - .84, Z0), (.68 + i * .11, H - .84, Z1)], .025, n=4, caps=False)
for z in np.arange(Z0 + 3, Z1, 6):
    for x in (.6, 1.1): k.cyl('iron', (x, H - .9, z), (x, H - .3, z), .01, n=3, caps=False)
    k.box('iron', (-2.75, H - 1.05, z), (.6, .04, .05), -1); k.cyl('iron', (-2.75, H - 1.05, z), (-2.75, H - .3, z), .01, n=3, caps=False)
# conduit along the head of the back wall
for i in range(2): k.tube('iron', [(WX + .08 + i * .1, WTOP - .42, NZ1), (WX + .08 + i * .1, WTOP - .42, Z1)], .025, n=5, caps=False)


def pier(w=.36, top=GY, mat='conc'):
    """Square pier with a sunk panel on each face and a stepped capital."""
    k.span(mat, -w - .04, 0, -w - .04, w + .04, .35, w + .04, .02, skip='y')
    k.span(mat, -w + .05, .35, -w + .05, w - .05, top - .4, w - .05, -1, skip='yY')
    for sx in (-1, 1):
        for sz in (-1, 1): k.span(mat, sx * (w - .17), .35, sz * (w - .17), sx * w, top - .4, sz * w, .025, skip='yY')
    for s in range(4):
        with k.at(yaw=s * PI / 2):
            k.span(mat, -w + .17, .35, w - .05, w - .17, .75, w, -1, skip='zxXy')
            k.span(mat, -w + .17, top - .75, w - .05, w - .17, top - .4, w, -1, skip='zxXY')
            k.dec('sd_foot', (0, .2, w + .045), w * 2.1, .4)
    k.span(mat, -w - .03, top - .4, -w - .03, w + .03, top - .28, w + .03, .015)
    k.span(mat, -w - .08, top - .28, -w - .08, w + .08, top - .12, w + .08, .02)
    k.span(mat, -w - .12, top - .12, -w - .12, w + .12, top, w + .12, .02, skip='Y')


with k.proto('pier'): pier()
with k.proto('tpier'):
    w = 0.38
    k.span('tile', -w, 0, -w, w, GY - .2, w, .015, skip='yY'); k.span('gtile', -w - .02, 0, -w - .02, w + .02, .3, w + .02, .01, skip='y')
    k.span('gtile', -w - .08, GY - .2, -w - .08, w + .08, GY, w + .08, .02, skip='Y')
    for s in range(4):
        with k.at(yaw=s * PI / 2): k.dec('sd_foot', (0, .4, w + .025), .8, .8)
for X, Zs, s_in in ((PX, PZ, -1), (QX, QZ, 1)):
    for z in Zs:
        k.inst('tpier' if z >= 24 and X == PX else 'pier', X, 0, z, k.pick([0, PI / 2, PI]))
        k.solid(X - .42, 0, z - .42, X + .42, 4, z + .42, 'concrete', tag='cover')
        if z < 24 and k.r() < .4: k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (X + s_in * .315, k.r(1.2, 2.2), z), 0.36, yaw=s_in * PI / 2)
        elif z < 24 and k.r() < .5: k.sgn('sp_plate', (X + s_in * .315, 2.3, z), .22, .3, s_in * PI / 2)
        # haunches where the girder meets each pier
        for s in (-1, 1):
            k.ext('conc', [(0, 0), (s * .7, 0), (0, -.45)], .5, (X, GY, z + s * .45), plane='zy')


def bulkhead(p, yaw=0, on=True, glow='lamp', L=.7):
    """Caged bulkhead fitting hung under a girder; p is its mounting point."""
    with k.at(*p, yaw):
        k.box('housing', (0, -.04, 0), (.26, .08, L + .1), .015, skip='Y')
        k.hull(glow if on else 'dead', [(-L / 2, .05, -.1, -.07), (-L / 2 + .08, .1, -.2, -.07), (L / 2 - .08, .1, -.2, -.07), (L / 2, .05, -.1, -.07)], 8, 3)
        for t in (-.3, 0, .3): k.tube('iron', [(-.12, -.07, t * L), (-.1, -.2, t * L), (0, -.23, t * L), (.1, -.2, t * L), (.12, -.07, t * L)], .008, n=3, caps=False)


def sidelamp(x, y, z, s, on=True, L=1.0):
    """A batten fixed to the side of a girder, tilted down. s is the way it faces along x."""
    with k.at(x, y, z, 0 if s > 0 else PI, roll=-.5):
        k.box('housing', (.05, 0, 0), (.1, .2, L + .1), .01, skip='x')
        k.box('housing', (.14, .11, 0), (.22, .02, L + .1), -1)
        k.cyl('lamp' if on else 'dead', (.15, 0, -L / 2), (.15, 0, L / 2), .05, n=8)


def walllamp(u, y, on=True, L=.9):
    """A batten over a door, in a face frame."""
    k.box('housing', (u, y, .06), (L + .1, .12, .12), .01, skip='z')
    k.cyl('lamp' if on else 'dead', (u - L / 2, y - .08, .12), (u + L / 2, y - .08, .12), .035, n=6)


# Fittings alternate between the girders and pool on the floor. A few more light the back wall.
POOLS = []
for i, z in enumerate(PZ[:-1]):
    c = z + 3; east = i % 2 == 0
    sidelamp(PX - .38, GY + .62, c + 1.0, -1, east)
    sidelamp(QX + .38, GY + .62, c - 1.0, 1, not east)
    X, s, zz = (PX, -1, c + 1.0) if east else (QX, 1, c - 1.0)
    k.spot((X + s * .7, GY + .4, zz), (X + s * 3.4, 0, zz), '#f0e4c0' if east else '#d8eccc', 60, 10, 1.0, .7, halo=0, tag='pool', shadow=True, volumetric=.4)
    POOLS.append([X + s * .55, GY + .55, zz, X + s * 3.2, 0])
k.data['pools'] = POOLS
for z in (-27, 21):
    k.box('black', (-1.2, 3.75, z), (2.6, .5, .08))
    for s in (0, PI): k.sgn('ss_station', (-1.2, 3.75, z + (.045 if s == 0 else -.045)), 2.2, .46, s)
    for x in (-2.2, -.2): k.cyl('iron', (x, 4.0, z), (x, H - .3, z), .012, n=4)


# ------------------------------------------------------------------ back wall
west = ((WX, Z1), (WX, Z0)); U = lambda z: Z1 - z
holes = [(U(KIO[1]), U(KIO[0]), 0, 3.0), (U(ENT[1]), U(ENT[0]), 0, 3.2)]
CRH = (U(CRZ) - .8, U(CRZ) + .8, CRY - 1.0, CRY + 1.0)
# bays of plain skim break up the older plaster
BAYS = [(Z0, -30, 'plaster'), (-30, NB, 'skim'), (NZ1, -6, 'plaster'), (-6, 6, 'skim'), (6, 24, 'plaster'), (24, 30, 'skim'), (30, Z1, 'plaster')]
for a, b, m in BAYS:
    hs = [(h[0] - U(b), h[1] - U(b), h[2], h[3]) for h in holes + [CRH] if h[1] > U(b) and h[0] < U(a)]
    if m == 'plaster': strip((WX, b), (WX, a), hs, off=U(b), depth=.4)
    else: k.wall(m, (WX, b), (WX, a), 0, WTOP, hs, cell=1.0)
for a, b in ((Z0, ENT[0]), (ENT[1], NB), (NZ1, KIO[0]), (KIO[1], Z1)): k.solid(WX - .4, 0, a, WX, H, b, 'plaster', tag='wallrun')
for (a, b), h in ((KIO, 3.0), (ENT, 3.2)): k.solid(WX - .4, h, a, WX, H, b, 'plaster')


def arch(cx, r, sy, rise, top, depth=.4, mat='conc', ring=.22):
    """Spandrels and a moulded archivolt over an opening in a face frame."""
    pts = [(cx + r * math.cos(t), sy + rise * math.sin(t)) for t in np.linspace(0, PI, 17)]
    k.ext(mat, [(cx + r, sy)] + pts[1:9] + [(cx, top + .05), (cx + r + .01, top + .05)], depth, (0, 0, -depth / 2), b=-1)
    k.ext(mat, [(cx, top + .05)] + pts[8:16] + [(cx - r, sy), (cx - r - .01, top + .05)], depth, (0, 0, -depth / 2), b=-1)
    out = [(cx + (r + ring) * math.cos(t), sy + (rise + ring) * math.sin(t)) for t in np.linspace(0, PI, 17)]
    mid = [(cx + (r + ring * .5) * math.cos(t), sy + (rise + ring * .5) * math.sin(t)) for t in np.linspace(0, PI, 17)]
    for A, B, z in ((pts, mid, .07), (mid, out, .04)):
        sheet(mat, [[(x, y, z) for x, y in A], [(x, y, z) for x, y in B]], (0, 0, 1))
        sheet(mat, [[(x, y, 0) for x, y in B], [(x, y, z) for x, y in B]], (0, 1, 0))
    sheet(mat, [[(x, y, 0) for x, y in pts], [(x, y, .07) for x, y in pts]], (0, -1, 0))
    for s in (-1, 1):
        x = cx + s * (r + ring / 2)
        k.span(mat, x - ring / 2, 0, 0, x + ring / 2, sy, .04, -1, skip='zy'); k.span(mat, x - ring / 2 - .05, sy - .12, 0, x + ring / 2 + .05, sy + .02, .1, .015, skip='z')


def steeldoor(u, kind=0, sign=None, lit=None):
    """A painted steel service door set into a face frame."""
    w, h = 1.1, 2.25
    k.sspan(f'sp_door{kind}', u - w / 2, 0, 0, u + w / 2, h, .05, .008, skip='zy')
    for a, b, c, d in ((u - w / 2 - .08, 0, u - w / 2, h + .08), (u + w / 2, 0, u + w / 2 + .08, h + .08), (u - w / 2, h, u + w / 2, h + .08)): sks('enamel', a, b, 0, c, d, .1, .01, skip='zy')
    k.box('steel', (u + .4, 1.05, .1), (.14, .03, .04)); k.box('steel', (u + .45, 1.05, .055), (.06, .22, .012), -1, skip='z')
    for y in (.3, 1.15, 2.0): k.cyl('iron', (u - w / 2, y, .06), (u - w / 2, y + .12, .06), .015, n=5)
    k.sgn('sp_vent', (u, .5, .05), .5, .3)
    if sign: k.sgn('sp_' + sign, (u, 1.7, .05), .36)
    else: k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (u, 1.45, .05), .8)
    if lit is not None: walllamp(u, h + .45, lit)


def vending(p, yaw, col=True):
    """A drinks machine long out of order. The badge shows on its front and flank."""
    with k.at(*p, yaw):
        sks('enamel', -.5, 0, -.38, .5, 1.9, .36, .02, tint='#b0a8a0', skip='y')
        k.sgn('sp_vend', (0, 1.0, .36), .9, 1.66)
        for a, b, c, d in ((-.5, .1, .5, .17), (-.5, 1.83, .5, 1.9), (-.5, .17, -.45, 1.83), (.45, .17, .5, 1.83)): k.span('iron', a, b, .36, c, d, .41, -1, skip='z')
        k.span('black', -.4, .02, .36, .4, .1, .37, -1, skip='z')
        for s in (-1, 1):
            with k.at(s * .5, 0, 0, s * PI / 2): k.mpanel(PROP, -.3, .7, .3, 1.75, lambda u, v: k.celluv('sp_vend', np.c_[.53 + (u + .3) / .6 * .42, .32 + (v - .7) / 1.05 * .62]), .004)
        k.box('steel', (-.2, .78, .375), (.1, .14, .03), .005)
        if col: k.solid(-.5, 0, -.4, .5, 1.9, .42, 'metal')


def mapcase(u, y=1.75):
    sks('enamel', u - .7, y - .55, 0, u + .7, y + .55, .07, .01, skip='z'); k.sgn('sp_map', (u, y, .07), 1.3, .98)
    k.frame('ssd', u, 1.3, y - .49, y + .49, .05, .1, -.06, sill=True)


with k.face(*west):
    Lw = Z1 - Z0; gaps = [(h[0], h[1]) for h in holes] + [(U(NZ1), U(NB))]
    C.skirting(k, 'dconc', Lw, 0, gaps, .2, .035)
    for z in PZ:
        if z in (-6, 0, 6, 12, 18) or any(g0 - .6 < U(z) < g1 + .6 for g0, g1 in gaps): continue
        u = U(z); k.span('conc', u - .32, 0, 0, u + .32, WTOP, 0.18, 0.03, skip='zyY')
        k.span('dconc', u - .16, .6, .18, u + .16, WTOP - .7, .185, -1, skip='z')
        k.dec('sd_foot', (u, .4, .19), .7, .8)
    u = 0
    for g0, g1 in sorted(gaps) + [(Lw, Lw)]:
        L_ = g0 - u; n = max(1, round(L_ / 5))
        for i in range(n): k.dec('sd_foot', (u + (i + .5) * L_ / n, .45, .04), L_ / n * 1.05, .9)
        for i in range(int(L_ / 4)):
            x = u + k.r(.5, max(.6, L_ - .5))
            if abs(x - U(CRZ)) < 1.6: continue
            k.dec(k.pick(['sd_rust0', 'sd_rust1', 'sd_soot0', 'sd_lime']), (x, WTOP - 1.4, .004), k.r(.7, 1.3), 2.2)
        for i in range(int(L_ / 8)):
            x = u + k.r(1, max(1.1, L_ - 1))
            if abs(x - U(CRZ)) < 1.8: continue
            k.dec(k.pick(['sd_damp0', 'sd_damp1', 'sd_spall1']), (x, k.r(1.0, 2.6), .003), k.r(1.0, 1.6))
        u = g1
    for z, kind, sign, lit in ((-33, 1, 'danger', True), (5.2, 1, None, False), (16.6, 0, None, True), (28.5, 0, 'danger', False), (33.5, 1, None, False)):
        steeldoor(U(z), kind, sign, lit)
    for z in (13.6, 3.0, -27):
        walllamp(U(z), 3.0, True)
    # a narrow slot beside the crater bay
    u = U(-6.6); k.span('void', u - .15, .2, 0, u + .15, 2.9, .01, -1, skip='z'); k.frame('conc', u, .3, .2, 2.9, .1, .08, 0, sill=True)
    for z, g, w in ((-31.5, 'sd_tags0', 2.6), (-27.5, 'sd_tags1', 3.0), (2.6, 'sd_tags0', 3.4), (14.6, 'sd_tags1', 2.6), (19.5, 'sd_tags0', 3.0), (31.5, 'sd_tags2', 1.8), (-7.2, 'sd_tags2', 1.2)):
        k.dec(g, (U(z), 1.9, 0.006), w)
    for z in (-35, 0.6, 12.3, 25.5, -1.0): k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (U(z), k.r(1.3, 2.3), 0.006), 1.0)
    mapcase(U(21.5))
    u = U(26.6); sks('enamel', u - .5, 1.1, 0, u + .5, 2.5, .08, .01, skip='z'); k.sgn('sp_vent', (u, 1.8, .08), .8, 1.2)
    for z in (-29.2, 18.6, 23.2):
        u = U(z); sks('enamel', u - .2, 1.3, 0, u + .2, 1.9, .12, .01, skip='z'); k.cyl('iron', (u, 1.9, .06), (u, WTOP - .42, .06), .02, n=5, caps=False)
    a0, a1 = U(ENT[1]), U(ENT[0]); r = (a1 - a0) / 2
    arch((a0 + a1) / 2, r, 2.2, .95, 3.2, mat='conc', ring=.18)
# light washing the back wall where the fight is seen against it
for z, i in ((-33, 22), (-27, 22), (3.0, 30), (9.5, 26), (15.0, 40), (20.5, 26)):
    k.spot((WX + 2.2, 3.5, z + .8), (WX, 1.2, z), '#c8e8d8', i, 8, .9, .8, halo=0, tag='wall', volumetric=.2)

# ------------------------------------------------------------------ the sleeper's corner
# An end wall closes the side aisle here, with a tall blind arch and a slot beside it. The block behind is a closed service room.
EL = QX - NX                       # 4.8 m
AU, AR, ASY = .46 * EL, 1.25, 2.05  # arch centre, radius, springing
ATOP, ADEP = ASY + AR, 1.1
SLOT = (.78 * EL, .84 * EL, .25, 3.0)
AX = NX + AU


def outline(r, n=21, y0=0.0):
    """Jambs and head of the arch, from the right foot round to the left."""
    return [(AU + r, y0), (AU + r, ASY * .5)] + [(AU + r * math.cos(t), ASY + r * math.sin(t)) for t in np.linspace(0, PI, n)] + [(AU - r, ASY * .5), (AU - r, y0)]


with k.at(NX, 0, NZ):
    emap = k.fitmap('sh_end', 0, 0, EL, 4.0)
    k.mwall(HERO, EL, 0, WTOP, emap, [(AU - AR, AU + AR, 0, ATOP), SLOT], cell=.6)
    # spandrels over the head
    head = [(AU + AR * math.cos(t), ASY + AR * math.sin(t)) for t in np.linspace(0, PI, 21)]
    G = np.array([[(x, y, 0) for x, y in head], [(x, ATOP, 0) for x, y in head]])
    sheet(HERO, G, (0, 0, 1), uv=emap(G[..., 0].ravel(), G[..., 1].ravel()).reshape(G.shape[:2] + (2,)), world_uv=False)
    # a plain moulded surround
    prof = [(0, -.02), (0, .03), (.03, .06), (.12, .06), (.15, .03), (.15, 0)]
    G = np.array([[(x, y, z) for x, y in outline(AR + o)] for o, z in prof])
    g = grid(G, hard=40)
    out = g.v - np.c_[np.full(len(g.v), AU), np.minimum(g.v[:, 1], ASY), np.full(len(g.v), -.2)]
    if (out * g.n).sum() < 0: g = grid(G, hard=40, flip=True)
    k.add('dskim', g, tint='#8a8a80')
    # inside: the lining and the back
    O = outline(AR); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(O), axis=0), axis=1))]
    G = np.array([[(x, y, -d) for x, y in O] for d in (0, ADEP * .5, ADEP)])
    # the lining's sheet is laid along the curve, its foot at the mouth
    uv = np.stack(np.meshgrid(s_ / s_[-1], [0, .25, .5]), -1)
    g = grid(G, uv=k.celluv('sh_in', uv.reshape(-1, 2)).reshape(uv.shape))
    inn = np.c_[np.full(len(g.v), AU), np.minimum(g.v[:, 1], ASY), g.v[:, 2]] - g.v
    if (inn * g.n).sum() < 0: g = Geo(g.v, -g.n, g.uv, g.f[:, ::-1])
    k.add(HERO, g, world_uv=False)
    bmap = k.fitmap('sh_back', AU - AR, 0, AU + AR, ATOP)
    k.mpanel(HERO, AU - AR, 0, AU + AR, ASY, bmap, -ADEP, .5)
    G = np.array([[(x, ASY, -ADEP) for x, y in head], [(x, y, -ADEP) for x, y in head]])
    sheet(HERO, G, (0, 0, 1), uv=bmap(G[..., 0].ravel(), G[..., 1].ravel()).reshape(G.shape[:2] + (2,)), world_uv=False)
    k.floor('floor', AU - AR, -ADEP, AU + AR, 0)
    # the slot
    a, b, c, d = SLOT
    k.panel('void', a, c, b, d, -.3)
    for x, s in ((a, 1), (b, -1)): k.quad('dconc', (x, (c + d) / 2, -.15), .3, d - c, s * PI / 2, world_uv=True)
    k.quad('dconc', ((a + b) / 2, d, -.15), b - a, .3, 0, PI / 2, world_uv=True); k.quad('dconc', ((a + b) / 2, c, -.15), b - a, .3, 0, -PI / 2, world_uv=True)
    k.frame('dconc', (a + b) / 2, b - a, c, d, .06, .04, 0, sill=True)
    C.skirting(k, 'dconc', EL, 0, [(AU - AR - .15, AU + AR + .15)], .16, .03)
    # a pier in the angle of the walls
    k.span('dskim', 0, 0, 0, .22, WTOP, .22, .02, skip='xzyY')
k.solid(NX - .5, 0, NB, QX, H, NZ, 'plaster')
# a broad pier carries the girder at the corner of the block
k.span('conc', QX - .5, 0, NZ - 1.0, QX + .4, GY, NZ + .08, .03, skip='yY'); k.span('dconc', QX - .54, 0, NZ - 1.04, QX + .44, .3, NZ + .12, .02, skip='y')
k.span('conc', QX - .56, GY - .25, NZ - 1.06, QX + .46, GY, NZ + .14, .02, skip='Y')
k.solid(QX - .5, 0, NZ - 1.0, QX + .4, 4, NZ + .08, 'concrete', tag='cover')
k.dec('sd_tag0', (QX - .05, 1.7, NZ + .08), .7); k.dec('sd_tag3', (QX, 1.25, NZ + .08), .5); k.dec('sd_foot', (QX - .05, .5, NZ + .085), .9, .8); k.dec('sd_soot0', (QX - .1, 2.8, NZ + .08), .7, 1.4)
k.dec('sd_tag5', (QX + .4, 1.6, NZ - .45), .8, yaw=PI / 2)
# side wall
with k.face((NX, NZ1), (NX, NZ)):
    L_ = NZ1 - NZ
    k.mpanel(HERO, L_ - 8, 0, L_, WTOP, k.fitmap('sh_side', L_ - 8, 0, L_, 4.0), cell=.6)
    k.mpanel('plaster', 0, 0, L_ - 8, WTOP, stripmap(8, 4, 1.0), cell=1.0)
    C.skirting(k, 'dconc', L_, 0, (), .16, .03)
    k.span('dskim', L_ - 8 - .25, 0, 0, L_ - 8 + .25, WTOP, .2, .02, skip='zyY')
k.solid(NX - .5, 0, NZ, NX, H, NZ1, 'plaster')
strip((WX, NZ1), (NX, NZ1), off=3.0); k.solid(NX - .5, 0, NZ1, WX, H, NZ1 + .4, 'plaster')
# the outside of the service room
strip((QX, NZ), (QX, NB), off=2.0, y1=GY + .1); strip((WX, NB), (QX, NB), off=5.0)
with k.face((QX, NZ), (QX, NB)):
    steeldoor(3.0, 0, 'danger', False); k.dec('sd_tags2', (1.3, 1.8, .005), 1.5); k.dec('sd_foot', (3, .45, .01), 6, .9)
    C.skirting(k, 'dconc', 6, 0, [(2.35, 3.65)], .2, .035)
with k.face((WX, NB), (QX, NB)): k.dec('sd_tags1', (1.4, 1.9, .005), 2.4)


# ------------------------------------------------------------------ the sleeper's things
BED = (NX + .6, -16.0, 1.15)      # x, z, yaw of the sleeper (also in acts/finale/subway.js)


def soft(cell, c, s, r=.06, puff=.02, yaw=0, pitch=0, roll=0, warp=0.0, seed=0, **kw):
    g = softbox(s, r, 3, 2 if max(s) > .5 else 1, puff)
    if warp: g = displace(g, warp, 5, seed)
    return k.skin('sp_' + cell, g, T(*c) @ R(yaw, pitch, roll), **kw)


def carseat(p, yaw, L=1.4):
    """A torn bench seat out of a car, set down against the wall. Each pleat is modelled and the padding sags."""
    def pad(c, s, n, seed, sag=.02):
        g = softbox(s, .05, 3, 3, 0)
        return k.skin('sp_seat', displace(g, .006, 5, seed), T(*c), part=(0, .85, 1, 1), tint='#b8b0a8')
    def pleats(w, h, z, y0, n, depth=.018, seed=0):
        """The stitched channels across the face of a cushion, in the XY plane."""
        R_ = random.Random(seed); cols = n * 4 + 1; rows = 7; G = np.zeros((rows, cols, 3))
        amp = [R_.uniform(.7, 1.2) for _ in range(n)]
        for i in range(rows):
            v = i / (rows - 1); end = math.sin(min(1, min(v, 1 - v) * 5) * PI / 2)
            for j in range(cols):
                u = j / (cols - 1); ch = min(n - 1, j // 4); f = (j % 4) / 4
                b = math.sin(f * PI) ** .6 * depth * amp[ch] * end
                G[i, j] = ((u - .5) * w, y0 + v * h, z + b + .015 * math.sin(v * PI) * math.sin(u * PI) + .004 * end - .004)
        g = facing(lambda f: grid(G, flip=f), (0, 0, 1))
        k.skin('sp_seat', g, mode='flat', axes=(0, 1), part=(.08, .15, .92, .81), tint='#b8b0a8')
    with k.at(*p, yaw):
        with k.at(-L * .2, .07, .2):
            pad((0, 0, 0), (L * .6, .13, .46), 8, 1)
            with k.at(0, .065, 0, pitch=-PI / 2): pleats(L * .6 - .12, .34, 0, -.17, 8, .014, 1)
        with k.at(0, .04, -.16, pitch=-.25):
            pad((0, .38, 0), (L, .8, .17), 12, 2)
            pleats(L - .2, .56, .09, .08, 12, .02, 2)
            # rolled top and piping round the edge of the back
            k.skin('sp_seat', displace(g_tube([(-L / 2 + .06, .74, .02), (0, .76, .03), (L / 2 - .06, .74, .02)], .1, 10), .008, 6, 4), part=(0, .85, 1, 1), tint='#b8b0a8')
            k.tube(k.c('#2a1c18', 'satin'), [(x, .38 + y, .085) for x, y in rrect(L - .1, .7, .06, 3)] + [(L / 2 - .05, .38 + .29, .085)], .007, n=4, caps=False)


def holdall(p, yaw, s=1.0, seed=0):
    """A stuffed leather holdall."""
    with k.at(*p, yaw, s=s):
        secs = [(-.36, .05, .02, .12), (-.33, .13, 0, .26), (-.25, .17, 0, .33), (0, .18, 0, .36), (.25, .17, 0, .33), (.33, .13, 0, .26), (.36, .05, .02, .12)]
        g = displace(g_hull(secs, 16, 2.6), .015, 7, seed)
        k.skin('sp_hide', xf(g, R(PI / 2)))
        for z in (-.06, .06): k.tube(k.c('#2a1c18', 'satin'), spline([(-.13, .3, z), (-.08, .44, z * .6), (.08, .44, z * .6), (.13, .3, z)], 8), .012, n=5, caps=False)


def card(p, w, l, yaw, i=0, lift=.0, tilt=0.0):
    """A flattened carton, creased along its folds and ragged at the edges."""
    n = 7; G = np.zeros((n, n, 3)); R_ = random.Random(i + 7)
    for a in range(n):
        for b in range(n):
            u, v = b / (n - 1) - .5, a / (n - 1) - .5
            if a in (0, n - 1) or b in (0, n - 1): u *= R_.uniform(.9, 1.02); v *= R_.uniform(.9, 1.02)
            G[a, b] = (u * w, .012 + lift * (abs(u) * 2) ** 2 + .01 * math.sin(a * 1.7 + b * 1.3 + i) + (.05 if a > n - 3 and b > n - 3 else 0), v * l)
    g = facing(lambda f: grid(G, flip=f), (0, 1, 0))
    k.skin(f'sp_card{i % 2}', g, T(*p) @ R(yaw, tilt), mode='uv', tint='#a09888')


def bottle(p, col, lying=None):
    with k.at(p[0], p[1] + (.04 if lying is not None else 0), p[2], lying or 0, pitch=PI / 2 if lying is not None else 0):
        k.lathe(k.c(col, 'gloss'), [(0, 0), (.036, 0), (.038, .01), (.038, .18), (.03, .21), (.014, .25), (.014, .3), (.017, .305), (0, .31)], n=10, hard=60)
        k.lathe(k.c('#8a8270'), [(.0385, .06), (.0385, .13)], n=10)


def heap(mat, x, z, w, l, lumps, seed, turn=0.0, gather=.7, n=22):
    caps = [((x + a, h * .5, z + b), (x + c, h * .5, z + d), h * .6) for a, b, c, d, h in lumps]
    cloth(k, mat, drape(caps, x, z, w, l, n, n, turn, gather, .02, 60, seed, bend=.1))


with k.own(6776), k.trimwork():
    bx, bz, by = BED
    for i, (dx, dz, w, l, a) in enumerate(((.2, .1, 1.2, 1.4, .2), (.75, -.5, .9, 1.0, -.3), (.6, .8, .8, .9, .7), (1.2, -1.2, .7, .8, .9))):
        card((bx + dx, .004 + i * .006, bz + dz), w, l, a, i, .015)
    # the bench behind him, running back toward the camera side
    carseat((NX + .4, 0, bz + .42), PI / 2 - .12)
    holdall((NX + .62, 0, bz + 1.5), PI / 2 + .6, 1.2, 3)
    heap('tarp', NX + .55, bz + 2.25, 1.3, 1.2, [(-.2, -.2, .1, .1, .32), (.1, .2, .3, 0, .22)], 3, .4)
    P.put('case', (NX + .8, 0, bz - .85), PI / 2 - .9, 1.1, pitch=-.12)
    P.put('box', (NX + .4, 0, NZ + .45), .3, 1.2)
    heap('blanket2', NX + 1.5, NZ + .5, .9, .8, [(-.15, 0, .15, .05, .2)], 5, 1.0, n=16)
    for x, z, s in ((.4, NZ + 1.0, .9), (2.0, NZ - .5, .9), (.4, bz + 3.0, 1.1)): P.put('bag', (NX + x, 0, z), k.r(0, 6), s)
    P.put('jug', (bx + 1.05, 0, bz - .75), 1, tint='#807c74')
    for x, z, c, l in ((.8, .55, '#1e301e', None), (1.05, .2, '#3a2612', 1.0), (.75, -.6, '#1e301e', 2.2), (1.4, -.6, '#3a4440', .4)):
        bottle((bx + x, 0, bz + z), c, l)
    for i in range(5):
        a = k.r(-1.4, 1.2); d = k.r(1.0, 1.7); C.can(k, (bx + math.cos(a) * d, .02, bz + math.sin(a) * d), k.pick(['#4a4c4c', '#4a302c', '#3a4048']), lying=i % 3 > 0)
    P.put('tin', (bx + .95, .02, bz + .0)); P.put('tin', (bx + 1.25, .02, bz - .3), 1)
    scraps(bx + .9, NZ + .5, AX + 1.5, bz + 3, 8, .01)
    k.fdec('sd_litter', bx + 1.3, .0, bz + .6, 1.6); k.fdec('sd_damp0', bx + 1.8, .004, bz, 2.6); k.fdec('sd_litter', AX + 1.6, 0, NZ + .5, 1.2)
P.put('bin', (AX + .75, 0, NZ - .35), 1.2); k.post(AX + .75, 0, NZ - .35, .3, .8, 'metal')
k.solid(NX, 0, NZ, NX + 1.0, .8, bz + 3.2, 'wood', cam=False, shot=False)
# light rakes into the corner from the aisle
k.spot((QX + .3, 3.3, NZ + 5.0), (NX + .8, .8, bz - .4), '#e8e4c0', 60, 11, .65, .7, halo=0, tag='alcove', pri=3, shadow=True, volumetric=.2)
k.spot((AX + 1.2, 3.5, NZ + 4.0), (AX, 1.5, NZ - .5), '#c8dcc8', 40, 9, .7, .8, halo=0, tag='alcove', pri=2)
bulkhead((AX + 1.2, WTOP, NZ + 4.0), 0, True)


# ------------------------------------------------------------------ kiosk
KX, KC = WX - 2.2, (KIO[0] + KIO[1]) / 2
k.room(KX, KIO[0], WX - .4, KIO[1], 3.0, 'gtile', 'floor', 'soot', skip='e', cmat='tile')
sks('wood', WX - .4, 0, KIO[0], WX, 1.05, KIO[1], .02, 1.5, skip='yx'); sks('wood', WX - .5, 1.05, KIO[0] - .1, WX + .15, 1.12, KIO[1] + .1, .02, 1.5)
k.solid(WX - .4, 0, KIO[0], WX, 3, KIO[1], 'wood')
sks('wood', WX - .3, 2.5, KIO[0], WX + .05, 3.0, KIO[1], .02, 1.5); k.sgn('ss_tickets', (WX + .06, 2.75, KC), 1.9, 0.43, PI / 2)
for z in (KIO[0] + .05, KC - .7, KC + .7, KIO[1] - .05): sks('wood', WX - .25, 1.1, z - .05, WX - .15, 2.5, z + .05, .01)
with k.at(WX, 0, KC, PI / 2):
    for i in range(5): k.sspan('sp_wood', -1.9 + i * .77, .2, 0, -1.9 + i * .77 + .68, .9, .02, .008, skip='z', part=(0, i * .15, 1, i * .15 + .4), tint='#d0c0b0')
    k.span('dgrey', -2, 0, 0, 2, .1, .01, -1, skip='zy'); sks('wood', -2.05, 2.98, 0, 2.05, 3.06, .12, .01, skip='z')
    for i in range(1, 20):
        if i % 7: k.cyl('brass', (-2 + i * .2, 1.12, -.1), (-2 + i * .2, 1.5, -.1), .008, n=4, caps=False)
    k.span('brass', -2, 1.5, -.11, 2, 1.52, -.09, -1)
k.sgn('sp_shelf', (KX + .01, 1.6, KC), 3.4, 1.7, PI / 2); swatch('warm', (KX + 1, 2.97, KC), .2, 2, pitch=PI / 2)
k.sspan('sp_shutter', WX - .35, 2.2, KIO[0], WX - .3, 2.5, KIO[1], part=(0, 0, 1, .2))
lamp((KX + 1.2, 2.4, KC), '#ffd0a0', 3, 5, halo=0, tag='kiosk')
with k.prop('kioskglass'):
    for z in (-1.35, 0, 1.35): k.panel('glass', z - .62, 0, z + .62, 1.38)
with k.toggle('kioskbroken'):
    for i in range(16):
        z = k.r(KIO[0] + .2, KIO[1] - .2); y = k.pick([1.12, 2.5]); d = 1 if y < 2 else -1
        k.ext('glass', [(z - .15, y), (z + .15, y), (z + k.r(-.1, .1), y + d * k.r(.15, .5))], .01, (WX - .2, 0, 0), plane='zy')
    scraps(WX + .2, KIO[0], WX + 2.2, KIO[1], 12)

# entrance passage
k.room(WX - 7, ENT[0], WX - .4, ENT[1], 3.2, 'tile', 'floor', 'soot', skip='e', cmat='tile', cell=1.5)
k.floor('floor', WX - .4, ENT[0], WX, ENT[1]); k.solid(WX - 7, TY - 1, ENT[0], NX - 1, 0, ENT[1], 'concrete', tag='floor')
bulkhead((WX - 4, 3.2, -38.2), PI / 2, True, 'tube'); lamp((WX - 4, 2.8, -38.2), '#d0ece4', 5, 7, halo=1.2)
with k.at(WX - 7, 0, -38.25, PI / 2): steeldoor(-.6, 1); steeldoor(.6, 1)
k.solid(WX - 6, 0, ENT[0], WX - 5.8, 3, ENT[1], clip=True)

# benches and vending
for z in (-26.5, 25.0):
    with k.at(WX + .45, 0, z, PI / 2):
        for i in range(4): k.sbox('sp_wood', (0, .45, -.2 + i * .13), (2.2, .04, .1), .01, part=(0, i * .2, 1, i * .2 + .1))
        for i in range(2): k.sbox('sp_wood', (0, .65 + i * .16, -.28), (2.2, .1, .04), .01, part=(0, .5 + i * .2, 1, .6 + i * .2))
        for x in (-.9, 0, .9):
            k.tube('iron', spline([(x, 0, .25), (x, .2, .18), (x, .42, .22), (x, .42, -.2), (x, .6, -.3), (x, .92, -.33)], 10), .025, n=5)
            k.tube('iron', spline([(x, 0, -.25), (x, .2, -.18), (x, .42, -.2)], 4), .025, n=5)
            if x: k.tube('iron', spline([(x, .7, -.3), (x, .66, 0), (x, .62, .22), (x, .44, .2)], 6), .02, n=5)
        k.solid(-1.1, 0, -.3, 1.1, .5, .3, 'wood', tag='vault')
vending((WX + .42, 0, -28.4), PI / 2)
vending((WX + .42, 0, 12.6), PI / 2)
# one more stands in the corner for a single shot
VEND2 = (NX + .5, NZ + 4.6)
with k.toggle('vend2'): vending((VEND2[0], 0, VEND2[1]), PI / 2 - .55, False)

# ------------------------------------------------------------------ damage
def slab(pts, z_of, th=.03, mat='skim', dim=0.0):
    """A broken plate of plaster in a face frame: outline pts, front depth z_of(x, y). The broken edges show bare core."""
    pts = np.asarray(pts, float)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) < 0: pts = pts[::-1]
    g = g_extrude([tuple(p) for p in pts], th, 0, caps=(False, True))
    v = g.v.copy(); v[:, 2] = v[:, 2] - th / 2 + np.array([z_of(x, y) for x, y in v[:, :2]])
    front = g.n[:, 2] > .9
    e = .01; c = pts.mean(0); n = norm([-(z_of(c[0] + e, c[1]) - z_of(c[0] - e, c[1])) / (2 * e), -(z_of(c[0], c[1] + e) - z_of(c[0], c[1] - e)) / (2 * e), 1])
    N = g.n.copy(); N[front] = n
    ff = front[g.f[:, 0]]
    sh = None
    if dim: sh = np.repeat(((1 - dim * np.clip(-v[:, 2] / .12, 0, 1)) ** (1 / 2.2))[:, None], 3, 1)
    k.add(mat, Geo(v, N, g.uv, g.f[ff]), tint=sh)
    side = Geo(v, N, g.uv, g.f[~ff])
    k.skin('sp_core', side, mode='flat', axes=(0, 1), tint='#d8d4c8')


def rough(pts, R_, amp=.012, step=.05):
    """Chip the straight runs of an outline."""
    out = []
    for i in range(len(pts)):
        a, b = np.array(pts[i], float), np.array(pts[(i + 1) % len(pts)], float); d = b - a; L = np.linalg.norm(d); n = max(1, int(L / step)); t = np.array([-d[1], d[0]]) / (L + 1e-9)
        out.append(a)
        for j in range(1, n): out.append(a + d * j / n + t * R_.uniform(-amp, amp))
    return np.array(out)


def crater(cx, cy, rx, ry, depth, hw, hh, seed=3):
    """Plaster punched in by a body, filling the rectangle (hw, hh) around (cx, cy) in a face frame.
    Broad plates of the skim stay hinged at the rim and lean in toward a small dark breach; a crescent has
    fallen away along the upper right. Returns (depth function, centre) of the largest plate."""
    R_ = random.Random(seed); N = 72; ph = [R_.uniform(0, 6) for _ in range(4)]
    ang = np.linspace(0, TAU, N, endpoint=False)
    wob = lambda a: 1 + .07 * math.sin(2 * a + ph[0]) + .06 * math.sin(3 * a + ph[1]) + .04 * math.sin(7 * a + ph[2]) + .025 * math.sin(13 * a + ph[3])
    jag = np.array([wob(a) + R_.uniform(-.025, .025) for a in ang])
    pt = lambda i, s=1.0, z=0.0: np.array((cx + math.cos(ang[i % N]) * rx * s * jag[i % N], cy + math.sin(ang[i % N]) * ry * s * jag[i % N], z))
    Q = lambda u, v: np.array((cx + u * rx, cy + v * ry))
    def rect(a):
        c, s = math.cos(a), math.sin(a); t = min(hw / max(abs(c), 1e-6), hh / max(abs(s), 1e-6)); return (cx + c * t, cy + s * t, 0)
    close = lambda A: np.vstack([A, A[:1]])
    lip = np.array([pt(i) for i in range(N)])
    # corners of the rectangle, so the surround meets the wall without gaps
    outer = []
    for i, a in enumerate(ang):
        outer.append(rect(a))
    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        a = math.atan2(sy * hh, sx * hw) % TAU; outer[int(round(a / TAU * N)) % N] = (cx + sx * hw, cy + sy * hh, 0)
    sheet('skim', [close(lip), close(np.array(outer))], (0, 0, 1))
    rings = [lip, np.array([pt(i, .97, -.02) for i in range(N)])] + [np.array([pt(i, s, -depth * d + R_.uniform(-.008, .008)) for i in range(N)]) for s, d in ((.9, .6), (.7, .95), (.35, 1), (.02, 1.02))]
    g = facing(lambda f: grid(np.array([close(r) for r in rings]), flip=f, hard=30), (0, 0, 1))
    d = np.clip(-g.v[:, 2] / depth, 0, 1)
    k.skin('sp_core', g, mode='flat', axes=(0, 1), tint=((1 - .8 * np.clip(d * 1.5 - .15, 0, 1))[:, None] * np.array([1, .98, .94])) ** (1 / 2.2))

    # A few broad plates, drawn in unit coordinates of the opening. Each leans in about a hinge on the rim.
    def plate(pts, hinge, tip, push, sink=.01, gap=.007):
        poly = [Q(*p) for p in pts]; C = np.mean(poly, 0)
        poly = [p + (C - p) / (np.linalg.norm(C - p) + 1e-9) * gap for p in poly]
        mid = Q(*hinge); ax = Q(*tip) - mid; L2 = ax @ ax
        zf = lambda x, y: -sink - push * max(0, ((np.array([x, y]) - mid) @ ax) / L2)
        slab(rough(poly, R_, .006, .04), zf, dim=.45)
        return zf, C
    rim = lambda i0, i1, s=.975: [tuple((pt(i, s)[:2] - (cx, cy)) / (rx, ry)) for i in range(i0, i1 + 1, 2)]
    # 0 = right, 18 = top, 36 = left, 54 = bottom
    big = plate(rim(37, 57) + [(.3, -.7), (.28, -.45), (.12, -.3), (-.02, -.28), (-.12, -.12), (-.1, .02), (-.45, .0), (-.7, -.08)], (-.8, -.6), (0, -.2), .09)
    low = plate(rim(58, 70, .93) + [(.72, -.12), (.6, -.05), (.42, -.02), (.25, -.08), (.2, -.25), (.12, -.3), (.28, -.45), (.3, -.7)], (.8, -.6), (.25, -.15), .11, .02)
    plate(rim(26, 37) + [(-.7, -.08), (-.45, .0), (-.1, .02), (-.08, .2), (-.2, .38), (-.4, .5)], (-.95, .3), (-.15, .15), .08, .015)
    plate(rim(17, 26, .86) + [(-.4, .5), (-.2, .38), (-.08, .2), (.05, .3), (.12, .55), (.05, .72)], (-.3, .85), (-.05, .3), .08, .025)
    # the piece that went deepest, leaving a crescent of dark along the upper right
    plate([(.16, .7), (.36, .64), (.5, .5), (.56, .33), (.7, .2), (.72, -.04), (.66, -.1), (.6, -.05), (.42, -.02), (.25, -.08), (.12, .05), (-.06, .2), (.07, .3), (.14, .52)], (.6, .4), (.1, .1), .06, .07, .014)
    # bare core where the skim has spalled off above the opening
    for i0, i1, w in ((13, 24, .16), (27, 32, .07), (40, 44, .06), (60, 64, .05)):
        A_, B_ = [], []
        for i in range(i0, i1 + 1):
            t = math.sin((i - i0) / (i1 - i0) * PI); A_.append(pt(i, 1.0 + w * t * R_.uniform(.5, 1.3), .003)); B_.append(pt(i, .99, .003))
        k.skin('sp_core', facing(lambda f: grid(np.array([A_, B_]), flip=f), (0, 0, 1)), mode='flat', axes=(0, 1), tint='#e8e4d8')
    # flakes lifted at the rim
    for i in list(range(12, 30, 3)) + list(range(36, 44, 3)):
        a = ang[i]; p0 = lip[i]; o = np.array([math.cos(a), math.sin(a), 0]); t = np.array([-o[1], o[0], 0]); s = R_.uniform(.025, .05)
        V = np.array([p0 - t * s + (0, 0, .012), p0 + t * s + (0, 0, .016), p0 + o * s * 1.5 + t * s * .5, p0 + o * s * 1.3 - t * s * .6])
        gg = flat(V, [[0, 1, 2], [0, 2, 3]])
        if gg.n[0, 2] < 0: gg = flat(V, [[0, 2, 1], [0, 3, 2]])
        k.add('skim', gg)
    return big[0], Q(-.35, -.45), low[0], Q(.6, -.35)


def rubble(p, n, r, s=.06):
    for _ in range(n):
        a, d = k.r(0, 6.3), abs(k.rnd.gauss(0, r * .5)); q = s * k.r(.4, 1.6)
        pts = [(math.cos(t) * q * k.r(.7, 1.4), math.sin(t) * q * k.r(.7, 1.3)) for t in np.linspace(0, TAU, 6)[:-1] + k.r(-.3, .3)]
        k.skin('sp_core', g_extrude(pts, q * .5), T(p[0] + math.cos(a) * d, q * .2, p[2] + math.sin(a) * d) @ R(k.r(0, 6), -PI / 2 + k.r(-.3, .3)), scale=.5, off=(k.r(), k.r()))


with k.toggle('crater', on=True):
    with k.face(*west): k.panel('skim', CRH[0], CRH[2], CRH[1], CRH[3], 0, cell=1.0)
with k.toggle('crater'):
    with k.face(*west):
        zf, c, zd, c2 = crater(U(CRZ), CRY, .33, .5, .2, .8, 1.0)
        if '_sdec' not in k.mats: k.tex('_sdec', 'sdec', alpha='blend')
        for f_, c_, s_, r_ in ((zf, c, .22, .2), (zd, c2, .13, 2.6)):
            q = xf(g_quad(s_, s_, k.cell('sd_scrawl'), 3, 3), T(c_[0], c_[1], 0) @ R(0, 0, r_)); v = q.v.copy(); v[:, 2] = [f_(x, y) + .004 for x, y in v[:, :2]]
            k.add('_sdec', Geo(v, q.n, q.uv, q.f), world_uv=False)
        k.dec('sd_cracks', (U(CRZ), CRY + .05, .006), 1.5, 1.9)
    rubble((WX + .45, 0, CRZ), 26, .8)
with k.toggle('crack1'):
    k.dec('sd_cracks', (WX + .01, 1.6, WAZ), 2.8, 2.8, PI / 2); k.dec('sd_spall0', (WX + .012, 1.6, WAZ), .9, 1.1, PI / 2)
    rubble((WX + .5, 0, WAZ), 14, .7, .05)
with k.toggle('holes'):
    for z in (-7, -0.8, 4, 13.8, 18.3, 23.8, 27.5): k.dec('sd_holes', (WX + .012, k.r(1.2, 2.2), z), 1.3, 1.3, PI / 2)
    for z in (0, 6, 12, 18): k.dec('sd_holes', (PX - .32, 1.5, z), .4, .7, -PI / 2); k.dec('sd_holes', (QX + .32, 1.6, z), .4, .7, PI / 2)


# ------------------------------------------------------------------ stairs
SC, SW = -1.4, 2.6                 # centre and width of the stair
SX0, SX1 = SC - SW / 2, SC + SW / 2
EW = 1.5                           # width of each escalator
OX0, OX1 = SX0 - EW - .1, SX1 + EW + .1
RISE, RUN = 6.0, 10.0
TOP = Z1 + RUN


def escalator(x, n=26, full=True):
    with k.at(x, 0, 0):
        r_, t_ = RISE / n, RUN / n
        k.stairs('ssd', 1.1, RISE, RUN, n, nose='steel' if full else None, solid=False, cmat='metal', col=full)
        if full:
            for i in range(n):
                for q in range(4): k.floor('black', -.42 + q * .26, i * t_ + .06, -.36 + q * .26, (i + 1) * t_, (i + 1) * r_ + .003)
        for s in (-1, 1):
            # balustrade with rounded newels
            prof = [(-.9, 0), (0, 0), (RUN, RISE), (RUN + .9, RISE)] + [(RUN + .9 + .45 * math.sin(a), RISE + .5 - .5 * math.cos(a)) for a in np.linspace(.3, PI, 7)] + [(RUN, RISE + 1), (0, 1)] + [(-.9 - .45 * math.sin(a), .5 + .5 * math.cos(a)) for a in np.linspace(0, PI - .3, 7)]
            k.ext('ssheet', prof, .14, (s * .64, 0, 0), plane='zy', b=.02)
            k.beam('ssd', (s * .56, .12, 0), (s * .56, RISE + .12, RUN), .04, .3, -1)
            rail = [(-.9 - .47 * math.sin(a), .5 - .52 * math.cos(a)) for a in np.linspace(.6, PI, 6)] + [(0, 1.02), (RUN, RISE + 1.02)] + [(RUN + .9 + .47 * math.sin(a), RISE + .5 + .52 * math.cos(a)) for a in np.linspace(0, PI - .6, 6)]
            k.tube('black', [(s * .64, y, z) for z, y in rail], .045, n=6 if full else 4)


def stairwell(full=True):
    """A stair between two escalators, rising toward local +z from the mouth at z = 0, centred on x = 0."""
    hw, ow = SW / 2, (OX1 - OX0) / 2
    # headwall with chamfered shoulders
    k.span('conc', -ow, 3.9, -.1, ow, H, .4, .03, skip='Y')
    for s in (-1, 1): k.ext('conc', [(s * ow, 3.9), (s * (ow - .7), 3.9), (s * ow, 3.2)], .5, (0, 0, .15), b=-1)
    k.stairs('step', SW, RISE, RUN, 32 if full else 20, nose='ssd' if full else None, solid=False, col=full)
    for s in (-1, 1):
        escalator(s * (hw + .1 + EW / 2), 26 if full else 16, full)
        x = s * (hw - .08)
        k.tube('steel', [(x, .95, -.3), (x, .95, 0), (x, RISE + .95, RUN), (x, RISE + .95, RUN + .3)], .025, n=8 if full else 5)
        for i in range(7):
            t = i / 6; y = RISE * t; z = RUN * t; k.cyl('steel', (x, y, z), (x, y + .95, z), .02, n=6 if full else 4, caps=False)
        # divider under the balustrade
        sheet('dconc', [[(s * hw, 0, 0), (s * hw, RISE, RUN)], [(s * hw, .5, 0), (s * hw, RISE + .5, RUN)]], (-s, 0, 0))
    wm = 'tile' if full else 'gtile'
    k.wall(wm, (-ow, RUN + 5), (-ow, 0), 0, RISE + 4, cell=1.5 if full else 4); k.wall(wm, (ow, 0), (ow, RUN + 5), 0, RISE + 4, cell=1.5 if full else 4)
    sheet('dconc', [[(-ow, 4.2, .4), (ow, 4.2, .4)], [(-ow, RISE + 4, RUN), (ow, RISE + 4, RUN)]], (0, -1, 0))
    k.floor('dconc', -ow, RUN, ow, RUN + 5, RISE + 4, down=True); k.floor('floor', -ow, RUN - .2, ow, RUN + 5, RISE)
    k.sgn('ss_day', (0, RISE + 2, RUN + 5), ow * 2, 4, PI, mat='daylight')
    for i in range(15): k.span('iron', -ow + i * .4, RISE, RUN + 4.9, -ow + i * .4 + .04, RISE + 4, RUN + 4.94, -1)
    for y in (1.1, 2.6): k.span('iron', -ow, RISE + y, RUN + 4.88, ow, RISE + y + .06, RUN + 4.95, -1)
    for i in range(3 if full else 1): t = .25 + i * .28; k.batten((0, 4.2 + (RISE + 4 - 4.2) * t - .12, .4 + (RUN - .4) * t), PI / 2, 1.4)
    k.box('black', (0, 4.25, -.16), (1.9, .46, .12)); k.sgn('ss_exit', (0, 4.25, -.225), 1.8, .41, PI, mat='glowsign')


# the way out
k.wall('tile', (EX, Z1), (WX, Z1), 0, H, [(EX - OX1, EX - OX0, 0, H)], cell=1.5)
k.solid(WX, 0, Z1, OX0, H, Z1 + .5, 'tile'); k.solid(OX1, 0, Z1, EX, H, Z1 + .5, 'tile')
with k.at(SC, 0, Z1):
    stairwell()
    for i in range(8):
        j = int(k.r(.05, .9) * 32); paper((k.r(-1.1, 1.1), (j + 1) * RISE / 32, (j + .5) * RUN / 32), .18)
k.solid(OX0 - .5, 0, Z1, SX0, RISE + 4, TOP + 5, 'tile'); k.solid(SX1, 0, Z1, OX1 + .5, RISE + 4, TOP + 5, 'tile')
for s in (-1, 1): k.solid(SC + s * (SW / 2 + .1), 0, Z1 - 1.2, SC + s * (OX1 - SC), 1.1, Z1, 'metal', cam=False, shot=False)
k.solid(SX0, RISE - .5, TOP - .2, SX1, RISE, TOP + 5, 'concrete', tag='floor')
k.solid(SX0, RISE, TOP + 5, SX1, RISE + 4, TOP + 5.5)
lamp((SC, 5.6, Z1 + 5), '#d8e4d0', 8, 10, halo=0, tag='stair')
k.spot((SC, RISE + 3.2, TOP + 4), (SC, 0, Z1 - 1), '#dce8d8', 140, 30, .42, .6, halo=5, hy=-1, tag='stair', pri=4, shadow=True, volumetric=.6)
with k.face((EX, Z1), (WX, Z1)):
    mapcase(1.3, 1.9)
    k.dec('sd_tag2', (EX - OX0 + 1.6, 1.8, 0), 1.2); k.dec('sd_foot', (1.4, .4, .005), 2.8, .8); k.dec('sd_foot', (EX - OX0 + 1.6, .4, .005), 3, .8)

# its twin at the far end, shut for the night
NC = -1.2; no = (OX1 - OX0) / 2
k.wall('tile', (WX, Z0), (EX, Z0), 0, H, [(NC - no - WX, NC + no - WX, 0, H)], cell=2)
k.solid(WX, 0, Z0 - .5, EX, H, Z0, 'tile')
with k.at(NC, 0, Z0, PI), k.trimwork(): stairwell(False)
for s in (-1, 1): k.solid(NC + s * (SW / 2 + .1), 0, Z0, NC + s * no, 1.1, Z0 + 1.2, 'metal', cam=False, shot=False)
k.spot((NC, 7.5, Z0 - 7), (NC, 0, Z0 + 3), '#f0d8a8', 50, 18, .5, .8, halo=0, tag='stair2', volumetric=.2, beam=False)
# light from the platform side, so the risers read from down the aisle
k.spot((NC, 3.6, Z0 + 4), (NC, 2.2, Z0 - 4.5), '#f0d8a8', 90, 16, .55, .8, halo=0, tag='stair2', volumetric=.1, beam=False, pri=2)
k.spot((SC, 3.6, Z1 - 3), (SC, 2.2, Z1 + 4.5), '#c8e4dc', 50, 16, .55, .8, halo=0, tag='treads', volumetric=.1, beam=False, pri=2)

# ------------------------------------------------------------------ phone booth
# The doorway faces across the platform and the payphone hangs opposite it, so that from inside the handset
# stands beside the view through the side glass to the stairs.
BX, BZ, BYAW = -3.6, 31.4, PI / 2
BW = .6


def handset(p):
    """A payphone handset hanging upright, earpiece toward -z."""
    m = k.c('#141414', 'gloss')
    with k.at(*p):
        k.tube(m, spline([(0, -.1, -.005), (0, -.05, .012), (0, .05, .012), (0, .1, -.005)], 10), [.021, .02, .018, .017, .016, .016, .017, .018, .02, .021], n=10)
        for s in (-1, 1):
            k.lathe(m, [(0, -.014), (.02, -.012), (.03, .0), (.035, .018), (.037, .04), (.033, .05), (0, .05)], (0, s * .095, .012), 18, axis=(0, 0, -1), hard=50)
            k.lathe('dgrey', [(.022, .0505), (0, .051)], (0, s * .095, .012), 12, axis=(0, 0, -1))
        k.cyl('steel', (0, -.12, 0), (0, -.15, 0), .01, n=8)


def payphone():
    """Authored on a wall at z = 0, facing +z."""
    sk('steel', (0, 0, .012), (.6, .95, .024), .006, .8, tint='#707070')
    sk('steel', (.06, .04, .12), (.26, .6, .2), .015, .6)
    sk('steel', (.06, -.2, .13), (.27, .16, .22), .012, .6)
    k.mpanel(PROP, -.03, -.1, .17, .3, k.fitmap('sp_phone', -.03, -.1, .17, .3), .222, tint='#8c8c88')
    # keys stand proud of the plate
    for i in range(12):
        u = .07 - .1 + (74 + (i % 3) * 38 + 17) / 256 * .2; v = .1 + .2 - (184 + (i // 3) * 45 + 20) / 512 * .4
        cu, cv = (74 + (i % 3) * 38 + 17) / 256, 1 - (184 + (i // 3) * 45 + 20) / 512
        k.sbox('sp_phone', (u, v, .226), (.024, .026, .008), .002, mode='flat', axes=(0, 1), part=(cu - .06, cv - .032, cu + .06, cv + .032), tint='#8c8c88')
    k.box('black', (.06, -.2, .242), (.1, .07, .01), -1)
    k.box('black', (.15, .19, .223), (.03, .006, .006), -1)
    sk('steel', (-.13, .1, .12), (.07, .12, .2), .01, .5, tint='#b0b0b0')
    for s in (-1, 1): k.box('steel', (-.13 + s * .03, .13, .25), (.012, .02, .09), .003)
    sk('steel', (0, -.42, .16), (.56, .03, .3), .008, .8, tint='#a0a0a0')
    # armoured cord
    path = spline([(-.13, -.07, .26), (-.17, -.3, .29), (-.14, -.55, .3), (-.06, -.52, .2), (-.07, -.22, .14)], 60)
    k.tube('steel', path, [.011 if i % 2 else .009 for i in range(60)], n=6, caps=False)


PHX = .1        # where along the back wall the phone hangs
with k.at(BX, 0, BZ, BYAW):
    w = BW; E = lambda *a, **kw: sks('enamel', *a, **kw)
    for x in (-w, w):
        for z in (-w, w):
            E(x - .06, 0, z - .06, x + .06, 2.3, z + .06, b=.012, skip='yY'); E(x - .075, 0, z - .075, x + .075, .14, z + .075, b=.01, skip='y')
    E(-.68, 2.3, -.68, .68, 2.58, .68, b=.025); E(-.62, 2.58, -.62, .62, 2.66, .62, b=.02); E(-.46, 2.66, -.46, .46, 2.72, .46, b=.02)
    swatch('cool', (0, 2.295, 0), .5, .16, pitch=PI / 2)
    k.box('dgrey', (0, .01, 0), (1.25, .02, 1.25))
    for i in range(4):
        with k.at(yaw=i * PI / 2):
            k.sgn('ss_tel', (0, 2.44, .68), .9, .2)
            if i:
                E(-w, 0, w - .03, w, .42, w + .03, b=.01, skip='y')
                E(-.45, .1, w + .03, .45, .32, w + .045, b=.01, skip='z')
                E(-w, 1.16, w - .05, w, 1.32, w + .05, b=.012)       # the heavy waist rail
                E(-w, 1.98, w - .04, w, 2.3, w + .04, b=.01)
                k.solid(-w, 0, w - .04, w, 2.3, w + .04, 'glass', cam=False, shot=False)
    # the phone on the back wall
    E(PHX - .34, .8, -w + .03, PHX + .34, 1.95, -w + .07, b=.01)
    with k.at(PHX, 1.45, -w + .07):
        payphone()
        hs = k.W((-.13, .08, .26)); byaw = k.yawW()
    k.anchor('booth', PHX, 0, .05, PI); k.anchor('booth_out', 0, 0, 1.5, PI)
with k.prop('boothglass'):
    for i in (1, 2, 3):
        with k.at(yaw=i * PI / 2):
            k.panel('glass', -.55, .42, .55, 2.0, BW)
            k.dec('sd_smudge', (0, 1.65, BW + .003), 1.08, .66); k.dec('sd_smudge', (0, .79, BW + .003), 1.08, .72)
with k.prop('handset'): handset((0, 0.13, 0))
k.spot((BX, 2.2, BZ), (BX, 0, BZ), '#c8f0e0', 5, 4.5, 1.0, .8, halo=0, tag='booth', volumetric=.3)

# ------------------------------------------------------------------ track and far wall
TZ0, TZ1 = -190, 150
k.floor('gravel', EX - .3, TZ0, FX, TZ1, TY, cell=6)
# a concrete walkway between the rails
k.span('dconc', TX - .55, TY, Z0, TX + .55, TY + .1, Z1, -1, skip='y')
with k.proto('sleeper', noshadow=1): k.add('sleeper', bevelled(2.5, .12, .24, .02, 'y', False), T(0, .06, 0))
for i in range(int(150 / 0.7)): k.inst('sleeper', TX, TY, -80 + i * 0.7)
for s in (-.72, .72):
    x = TX + s; y = TY + .12
    prof = [(-.07, 0), (-.07, .015), (-.012, .03), (-.012, .1), (-.035, .105), (-.035, .14), (-.025, .15), (.025, .15), (.035, .14), (.035, .105), (.012, .1), (.012, .03), (.07, .015), (.07, 0)]
    g = grid(np.array([[(x + a, y + b, z) for a, b in prof] for z in (Z0 - 30, Z1 + 30)]), hard=30)
    if ((g.v - (x, y + .07, 0)) * g.n)[:, :2].sum() < 0: g = Geo(g.v, -g.n, g.uv, g.f[:, ::-1])
    k.add('steel', g)
    for za, zb in ((TZ0, Z0 - 30), (Z1 + 30, TZ1)): k.span('steel', x - .035, y, za, x + .035, y + .15, zb, -1, skip='y')
    for z in np.arange(Z0, Z1, 12): k.box('iron', (x, y + .065, z + s * 5), (.05, .07, .6), -1)
k.span('iron', TX + 1.5, TY + .3, TZ0, TX + 1.58, TY + .42, TZ1); k.span('bench', TX + 1.4, TY + .5, Z0, TX + 1.7, TY + .54, Z1)
for z in range(-40, 36, 4): k.box('dgrey', (TX + 1.54, TY + .15, z), (.1, .3, .1), -1, skip='y')
# far wall curving over the track
prof = [(FX, TY), (FX, 0.5), (FX, 1.5), (FX, 2.5), (FX - .5, 3.4), (FX - 1.3, 4.2), (FX - 2.5, 4.75), (FX - 4.0, 5.0), (EX + .5, 5.0)]
zs = np.linspace(Z0, Z1, 40)
Pg = np.array([[(x, y, z) for x, y in prof] for z in zs])
arc_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(prof), axis=0), axis=1))]
k.surf('conc', Pg, flip=True, uv=np.stack(np.meshgrid(zs, arc_ + TY, indexing='ij'), -1), world_uv=False)
k.solid(FX, TY, Z0, FX + 1, H, Z1, 'concrete')
for i, z in enumerate(range(-38, 34, 8)):
    k.span('iron', FX - .12, -0.2, z - 3.1, FX, 2.3, z + 3.1, skip='X')
    for y in (-.24, 2.24): k.span('iron', FX - .2, y, z - 3.15, FX - .1, y + .1, z + 3.15, -1, skip='X')
    for d in (-3.15, 3.05): k.span('iron', FX - .2, -.14, z + d, FX - .1, 2.24, z + d + .1, -1, skip='XyY')
    if z + 4 < Z1: k.tube('dconc', [(x - .05, y - .05, z + 4) for x, y in prof[3:]], 1, prof=[(-.15, -.12), (.15, -.12), (.15, .12), (-.15, .12)], hard=30, caps=False)
    k.sgn(f'ss_hoard{i % 3}', (FX - .13, 1.05, z), 6.0, 2.3, -PI / 2, mat='hoard')
    k.span('tube', FX - .4, -0.3, z - 3, FX - .25, -0.24, z + 3); k.span('iron', FX - .5, -0.45, z - 3.1, FX, -0.3, z + 3.1)
    if i % 2 == 1 or abs(z - 2) < 1: k.lamp((FX - 1.2, .8, z), '#a8e8e8', 10, 10, halo=0, tag='hoard', volumetric=.3)
    k.dec(k.pick(['sd_rust0', 'sd_soot0', 'sd_lime']), (FX - .01, 1.2, z + 4), 1.4, 2.6, -PI / 2)
# tunnel mouths and tunnels
for zc, d in ((Z0, -1), (Z1, 1)):
    a, b = ((EX - .3, zc), (FX, zc)) if d < 0 else ((FX, zc), (EX - .3, zc))
    k.wall('dconc', a, b, TY, H + .2, [(0.6, 4.6, TY, 3.2)] if d < 0 else [(0.7, 4.7, TY, 3.2)])
    k.solid(EX, 0, zc - .2 if d < 0 else zc, FX, H, zc if d < 0 else zc + .2, clip=True)
    z_end = TZ0 if d < 0 else TZ1
    ring = [(TX - 2.3, TY), (TX - 2.3, 1.5), (TX - 2.0, 2.6), (TX - 1.2, 3.3), (TX, 3.6), (TX + 1.2, 3.3), (TX + 2.0, 2.6), (TX + 2.3, 1.5), (TX + 2.3, TY)]
    zz = np.linspace(zc, z_end, 12)
    with k.part('tunnel', noshadow=1):
        k.surf('tunw', [[(x, y, z) for x, y in ring] for z in zz], flip=d < 0)
        for j in range(1, 16):
            z = zc + d * j * 9
            k.tube('iron', [(x + (TX - x) * .04, y - .05 if y > 0 else y, z) for x, y in ring], .1, n=4, caps=False)
            k.box('tunl', (TX + 2.2, 1.2, z + 2), (.08, .14, .24), -1, skip='X')
        for q in range(4): k.tube('cable', [(TX + 2.25, .3 + q * .12, zc), (TX + 2.25, .3 + q * .12, zc + d * 80)], .025, n=3, caps=False)
        k.box('void', (TX, 1, z_end), (6, 6, .2))
    k.data.setdefault('tun', []).extend([[TX + 2.1, 1.2, zc + d * j * 9 + 2] for j in range(1, 16)])
for i in range(3): k.tube('cable', [(FX - .05, -.7 + i * .1, Z0), (FX - .05, -.7 + i * .1, Z1)], .025, n=4, caps=False)

# ------------------------------------------------------------------ train car (origin at the centre of the car on rail level, nose +Z)
CL, CW = 15.0, 1.45
H0, H1, WB, WT = 0.95, 3.75, 1.95, 3.0
DOORS = (-3.2, 3.2)


def rwin(mat, u, v, w, h, z, r=.1):
    pts = rrect(w, h, r, 3); k.ext(mat, [(u + a, v + b) for a, b in pts], .01, (0, 0, z), b=-1, caps=(False, True))


def frame_r(mat, u, v, w, h, z, t=.05, r=.1, out=.03):
    A = [(u + a, v + b) for a, b in rrect(w, h, r, 3)]; B = [(u + a, v + b) for a, b in rrect(w + 2 * t, h + 2 * t, r + t, 3)]
    A.append(A[0]); B.append(B[0])
    sheet(mat, [[(x, y, z + out) for x, y in A], [(x, y, z + out) for x, y in B]], (0, 0, 1))
    g = grid(np.array([[(x, y, z - .06) for x, y in A], [(x, y, z + out) for x, y in A]]))
    if ((g.v - (u, v, z)) * g.n)[:, :2].sum() > 0: g = Geo(g.v, -g.n, g.uv, g.f[:, ::-1])
    k.add(mat, g)


def car(front):
    L2 = CL / 2
    # lower body, cant rail and roof
    k.span('flute', -CW, H0, -L2, CW, WB, L2, -1, skip='Y' + ('x' if front else ''))
    k.span('ss', -CW, WT, -L2, CW, WT + .3, L2, -1, skip='yY')
    roof = [(CW, WT + .3), (CW - .04, WT + .45), (CW - .2, H1 - .12), (CW - .55, H1 - .02), (0, H1 + .03)]
    roof = roof + [(-x, y) for x, y in roof[-2::-1]]
    sheet('ssd', [[(x, y, z) for x, y in roof] for z in (-L2, L2)], (0, 1, 0))
    for z, s in ((-L2, -1), (L2, 1)):
        g = cap([(x, y, z) for x, y in roof]); k.add('ss', g if g.n[0, 2] * s > 0 else cap([(x, y, z) for x, y in roof], True))
    k.box('dgrey', (0, .62, 0), (2.3, .66, CL - 1))
    for z in (-2.4, -.8, 1.0, 2.6): k.box('black' if z < 0 else 'housing', (0, .55, z), (2.5, .5, 1.1), .03)
    k.cyl('housing', (.9, .5, -3.4), (.9, .5, -1.6), .18, n=8); k.cyl('housing', (-.9, .5, .2), (-.9, .5, 2.0), .18, n=8)
    for z in (-4.5, 4.5):
        k.box('ssd', (0, H1 + .1, z), (1.3, .22, 1.8), .04)
        for i in range(6): k.floor('black', -.5, z - .7 + i * .26, .5, z - .58 + i * .26, H1 + .213)
    for z in (-L2, L2):
        if front and z > 0: continue
        s = math.copysign(1, z)
        k.span('ss', -CW, WB, z - .02, CW, WT, z + .02, -1)
        k.box('black', (0, 2.1, z), (1.3, 2.3, .4), -1)
        for i in range(4): k.box('dgrey', (0, 2.1, z + s * (.05 + i * .07)), (1.42, 2.4, .03), -1, skip='zZ')
        k.box('dgrey', (0, .7, z + s * .2), (.3, .25, .5), -1)
    for z in (-5, 5):
        k.box('black', (0, .5, z), (1.9, .3, 2.8))
        for s in (-1, 1):
            k.ext('housing', [(-1.4, .55), (-1.2, .7), (1.2, .7), (1.4, .55), (1.2, .35), (.5, .25), (-.5, .25), (-1.2, .35)], .1, (s * .95, 0, z), plane='zy')
            for dz in (-.2, .2): k.cyl('iron', (s * 1.0, .3, z + dz), (s * 1.0, .6, z + dz), .08, n=6)
        for dz in (-.95, .95):
            k.cyl('iron', (-.8, .42, z + dz), (.8, .42, z + dz), .07, n=6)
            for s in (-.72, .72):
                k.lathe('iron', [(0, -.06), (.46, -.06), (.46, -.03), (.42, -.02), (.42, .06), (0, .06)], (s, .42, z + dz), 14, axis=(math.copysign(1, s), 0, 0))
    # window bays between the doors, in car z
    bays = [(-6.9, -5.6), (-5.4, -4.1), (-2.2, -.9), (-.65, .65), (.9, 2.2), (4.1, 5.4), (5.6, 6.9)]
    for s in (-1, 1):
        hollow = front and s < 0
        with k.at(s * CW, 0, 0, s * PI / 2):
            U_ = (lambda z: -z) if s > 0 else (lambda z: z)
            span_ = lambda a, b: tuple(sorted((U_(a), U_(b))))
            ops = sorted([(*span_(a, b), WB, WT, 'w') for a, b in bays] + [(*span_(d - .7, d + .7), H0, WT + .05, 'd') for d in DOORS])
            u = -L2
            for a, b, v0, v1, kind in ops:
                k.panel('ss', u, WB, a, WT, 0); u = b
                m = (a + b) / 2
                if kind == 'w':
                    frame_r('black', m, (WB + WT) / 2, b - a - .08, WT - WB - .08, 0, .06, .1, .02)
                    for cx, cy in ((a, WB), (b, WB), (a, WT), (b, WT)): k.box('ss', (cx + (.06 if cx == a else -.06), cy + (.06 if cy == WB else -.06), -.005), (.12, .12, .01), -1, skip='z')
                    k.span('black', a + .04, 2.72, -.03, b - .04, 2.76, 0, -1, skip='xX')
                    if hollow: k.panel('tglass', a, WB, b, WT, -.03)
                    else: k.sgn(f'ss_cabin{int(abs(m) * 3) % 2}', (m, (WB + WT) / 2, -.03), b - a, WT - WB, mat='cabin', off=0)
                else:
                    k.span('ss', a, WT, -.02, b, WT + .3, .005, -1, skip='z')
                    for q in (a - .05, b): k.span('ssd', q, H0, -.05, q + .05, WT + .05, .04, -1, skip='z')
                    k.span('ssd', a - .05, WT + .05, -.05, b + .05, WT + .12, .04, -1, skip='z')
                    k.span('steel', a, H0 - .03, -.05, b, H0 + .03, .1, -1)
                    if hollow:
                        continue   # these leaves are separate so they can open
                    leaves(m)
            k.panel('ss', u, WB, L2, WT, 0)
            if hollow:
                u = -L2
                for a, b, v0, v1, kind in ops:
                    if kind == 'd': k.panel('flute', u, H0, a, WB, 0); u = b
                k.panel('flute', u, H0, L2, WB, 0)
            k.span('ssd', -L2, WB - .08, 0, L2, WB, .03, -1, skip='z') if not hollow else None
            k.span('ssd', -L2, WT + .22, 0, L2, WT + .27, .04, -1, skip='z')
            k.span('ssd', -L2, H0 - .06, -.02, L2, H0 + .04, .03, -1, skip='z')
    if front:
        # saloon
        iw = CW - .08
        k.floor('dgrey', -iw, -L2 + .1, iw, L2 - .1, H0 + .03); k.floor('lining', -iw, -L2 + .1, iw, L2 - .1, 3.3, down=True)
        k.wall('lining', (iw, -L2 + .1), (iw, L2 - .1), H0, 3.3)
        k.wall('lining', (-iw, -L2 + .1), (iw, -L2 + .1), H0, 3.3); k.wall('lining', (iw, L2 - 1.6), (-iw, L2 - 1.6), H0, 3.3)
        for a, b in bays: k.quad(k.c('#101818', 'gloss'), (iw - .01, 2.47, (a + b) / 2), b - a, 1.0, -PI / 2)
        for d in DOORS: k.quad('ssd', (iw - .01, 2.0, d), 1.4, 2.0, -PI / 2)
        with k.at(-iw, 0, -L2 + .1, -PI / 2):
            k.fwall('lining', CL - .2, H0, 3.3, sorted([(a + L2 - .1, b + L2 - .1, WB, WT) for a, b in bays] + [(d - .7 + L2 - .1, d + .7 + L2 - .1, H0, WT + .05) for d in DOORS]), .08, 'black')
        for a, b in ((-7, -4.1), (-2.3, 2.3), (4.1, 5.7)):
            for s in (-1, 1):
                if s < 0 and a > 4: continue
                x = s * (iw - .25); k.box('seatc', (x, H0 + .45, (a + b) / 2), (.45, .1, b - a), .03); k.box('seatc', (s * (iw - .06), H0 + .75, (a + b) / 2), (.1, .5, b - a), .03)
                k.box('dgrey', (x, H0 + .2, (a + b) / 2), (.35, .4, b - a), -1, skip='yY')
        for s in (-1, 1):
            swatch('cool', (s * .6, 3.28, -.7), .16, 12, mat='cabin', pitch=PI / 2)
            k.cyl('steel', (s * .8, 2.95, -7), (s * .8, 2.95, 5.6), .018, n=5, caps=False)
            for d in DOORS:
                for q in (-.8, .8): k.cyl('steel', (s * .85, H0, d + q), (s * .85, 3.3, d + q), .018, n=5, caps=False)
        for i in range(6): k.sgn('ss_cards', (iw - .01, 3.14, -6 + i * 2.1), 1.6, .27, -PI / 2, mat='cabin')
        # cab front
        z = L2
        k.span('ss', -CW, WB, z - .05, CW, WT, z, -1)
        with k.at(0, 0, z):
            for s in (-1, 1):
                k.sgn('ss_cabin0', (s * .88, 2.55, .005), .72, .86, mat='cabin', off=0); frame_r('black', s * .88, 2.55, .72, .86, .03, .06, .12, .02)
                k.cyl('black', (s * 1.05, 3.3, -.05), (s * 1.05, 3.3, .06), .11, n=10); swatch('red' if s < 0 else 'green', (s * 1.05, 3.3, .065), .12, .12, mat='cabin')
                k.cyl('steel', (s * .45, 1.3, .08), (s * .45, 2.1, .08), .018, n=6)
                k.beam('black', (s * .65, 2.15, .07), (s * 1.0, 2.7, .07), .018, bev=-1)
                k.tube('black', sag((s * .55, 1.0, .05), (s * .15, .7, .3), .2, 6), .025, n=4, caps=False)
                k.tube('iron', sag((s * .5, 1.9, .1), (s * 1.3, 1.9, .1), .25, 8), .012, n=3, caps=False)
            k.span('ssd', -.38, 1.05, 0, .38, 3.15, .03, .01, skip='z')
            k.sgn('ss_cabin2', (0, 2.6, .035), .42, .75, mat='cabin', off=0); frame_r('black', 0, 2.6, .42, .75, .06, .05, .08, .02)
            k.lathe('black', [(.3, 0), (.3, .1), (.26, .16), (.23, .16), (.23, .1)], (0, 1.6, .03), 16, axis=(0, 0, 1))
            k.lathe('head', [(.23, .1), (.15, .15), (0, .17)], (0, 1.6, .03), 16, axis=(0, 0, 1), hard=None)
            k.box('black', (.88, 3.2, .0), (.8, .22, .1), -1); k.sgn('ss_dest', (.88, 3.2, .055), .74, .17, mat='cabin')
            for i in range(3): k.span('ssd', -1.35, H0 + .02 + i * .05, 0, 1.35, H0 + .05 + i * .05, .12 - i * .03, -1, skip='z')
            k.box('dgrey', (0, .62, .3), (.35, .3, .5)); k.box('iron', (0, .62, .58), (.5, .36, .12), -1)


def leaves(m, side=0):
    for q in ((-.35, .35) if not side else (0,)):
        c = m + q
        k.span('ss', c - .345, H0 + .03, -.04, c + .345, 2.05, 0, -1)
        k.span('ss', c - .345, 2.9, -.04, c + .345, WT + .05, 0, -1)
        for e in (-1, 1): k.span('ss', c + e * .345, 2.05, -.04, c + e * .2, 2.9, 0, -1, skip='yY')
        k.sgn('ss_cabin2', (c, 2.475, -.02), .4, .85, mat='cabin', off=0); frame_r('black', c, 2.475, .4, .85, 0, .04, .08, .01)
        k.span('black', c + (.33 if q <= 0 else -.35), H0 + .03, -.04, c + (.35 if q <= 0 else -.33), WT + .05, .005, -1, skip='z')


with k.part('car0'): car(True)
with k.part('car1'): car(False)
# sliding leaves of the lead car's platform side; `doorsA` move toward +z, `doorsB` toward -z
for name, q in (('doorsA', .35), ('doorsB', -.35)):
    with k.part(name, noshadow=1):
        with k.at(-CW, 0, 0, -PI / 2):
            for d in DOORS: leaves(d + q, 1)

# ------------------------------------------------------------------ anchors
A = k.anchor
A('start', -1.5, 0, -32, 0); A('start2', -0.3, 0, -33.5, 0); A('start3', -2.6, 0, -34, 0); A('entry', WX - 4, 0, -38.2, PI / 2)
A('mid', -1.2, 0, 0, 0); A('north', -1.2, 0, -24, 0); A('south', -1.2, 0, 20, 0)
A('sleeper', BED[0] + .9, 0, BED[1] + .2, BED[2]); A('alcove_out', QX - .6, 0, NZ + 4.5, -PI / 2 - .5)
A('talk_a', 0.6 + 1.25 * math.sin(PI - .45), 0, 29.0 + 1.25 * math.cos(PI - .45), -.45); A('talk_b', 0.6, 0, 29.0, PI - .45)
A('stand_neo', SC - .5, 1.29, Z1 + 2.0, PI); A('stand_smith', -1.2, 0, 14, 0); A('duel_neo', -1.2, 0, 27, PI)
A('wall_a', WX + .45, 0, WAZ, PI / 2); A('wall_b', WX + .45, 0, CRZ, PI / 2); A('kiosk', WX + .6, 0, KC, PI / 2)
A('edge', EX - .8, 0, 3, -PI / 2); A('track', TX, TY, 3, PI); A('track_n', TX, TY, -30, 0)
A('stairs', SC, 0, Z1 - 1, 0); A('stairs_top', SC, RISE, TOP + 2.5, 0); A('exit', SC + .5, RISE, TOP + 3.5, 0)
A('map', WX + 1.0, 0, 21.5, -PI / 2); A('vend', WX + 1.4, 0, -28.4, -PI / 2)
A('p_arch', AX, 0, NZ, 0)
A('p_handset', hs[0], hs[1] - .13, hs[2], byaw); A('p_booth', BX, 0, BZ, BYAW); A('p_kioskglass', WX - .2, 1.12, KC, PI / 2); A('p_bed', BED[0], 0, BED[1], BED[2])
k.data['stair'] = [SC, RISE, TOP]

# ------------------------------------------------------------------ dressing
# The aisle is fought over end to end, so only flat litter lies on it. Bulkier things sit in the side aisle,
# on the track bed clear of the fight, in the far corners, or hang overhead.
with k.own(6780), k.sharp():
    scraps(WX + .2, Z0 + 1, EX - .6, Z1 - 1, 24)
    for i in range(14): k.pick([C.can, C.cup, C.wad])(k, (k.pick([WX + k.r(.15, .5), PX + k.r(-.6, .6), QX + k.r(-.6, .6)]), 0, k.r(Z0 + 1, Z1 - 2)))
    for z in PZ: paper((PX + k.r(-.8, .8), 0, z + k.r(-.8, .8)), .2)
    for i in range(24):
        z = k.r(Z0, Z1); x = k.pick([k.r(EX, TX - 1.3), k.r(TX + 1.8, FX - .3)])
        if abs(z - 3) < 6: continue
        k.pick([C.can, C.bottle, C.cup, C.wad])(k, (x, TY, z))
    for z in (-34, -22, 16, 28): P.put('bag', (FX - .5, TY, z), k.r(0, 6), 1.1)
    for z in (-28, 22): C.debris(k, (FX - 1.0, TY, z), 0)
    for i in range(8): k.fdec(k.pick(['sd_damp0', 'sd_litter']), k.r(TX + 1.9, FX - .6), TY + .005, k.r(Z0, Z1), 1.2)
    P.put('box', (WX + .4, 0, Z0 + .5), .7, 1.3); P.put('box', (WX + .4, .44, Z0 + .5), 1.1, 1.1); P.put('bag', (WX + 1.0, 0, Z0 + .4), 2)
    P.put('util', (WX + 1.2, 0, Z1 - .35), PI); P.put('bag', (WX + .5, 0, Z1 - .4), 4, .9)
    P.put('lid', (WX + .2, 0, 18.4), PI / 2 + .3); P.put('bag', (WX + .4, 0, 19.2), 1); P.put('box', (WX + .4, 0, 0.9), .4)
    P.put('bag', (WX + .4, 0, -35), 2); P.put('bag', (WX + .4, 0, 30.8), 3)
    for i in range(2): k.sbox('sp_news', (WX + .3, .1 + i * .2, KIO[0] - .25 - .0), (.3, .2, .4), .01, yaw=i * .2)
    for i in range(5): k.dec(k.pick(['sd_rust0', 'sd_soot0', 'sd_damp1']), (OX0 + .005, 3 + i * 1.1, Z1 + 1.5 + i * 1.9), 1.2, 2.0, PI / 2); k.dec(k.pick(['sd_rust1', 'sd_damp0']), (OX1 - .005, 3.2 + i * 1.1, Z1 + 2 + i * 1.9), 1.2, 2.0, -PI / 2)
    k.dec('sd_tags2', (OX0 + .01, 5.3, Z1 + 6), 1.8, yaw=PI / 2)

# finer dressing for desktop
with k.own(6790), k.rich(), k.sharp():
    scraps(WX + .2, Z0 + 1, EX - .6, Z1 - 1, 40)
    for z in PZ:
        C.chips(k, (PX - .5, 0, z + .5), 6, .4, 'grey', .03); C.can(k, (PX + .6, 0, z - .3)); C.wad(k, (QX + .6, 0, z + .4))
    for i in range(30): C.chips(k, (k.r(TX + 1.0, TX + 1.3) if i % 2 else k.r(EX, EX + .6), TY, k.r(Z0, Z1)), 5, .4, 'grey', .05)
    for s in (-.72, .72):
        for i in range(0, 110, 2):
            z = Z0 + .5 + i * .7
            for e in (-.1, .1): k.box('iron', (TX + s + e, TY + .135, z), (.05, .03, .1), -1, skip='y')
    with k.at(QX + .4, 0, Z1, PI / 2): C.cables(k, Z1 - Z0, GY + .24, 2, 6.0)
    for i in range(10): k.dangle((k.r(-3.5, 1.5), H - .3, k.r(Z0, Z1)), k.r(.4, 1.0))


def grime(V, N):
    """Soot gathers toward the roof and damp at the foot of walls. No light is painted in."""
    y = V[:, 1]; inside = (V[:, 2] < Z1 + .5) & (V[:, 2] > Z0 - .5); up = np.clip((y - 2.6) / 2.4, 0, 1) * inside
    low = np.clip(1 - y / .8, 0, 1) * (np.abs(N[:, 1]) < .5) * (y > -.1)
    n = .5 + .5 * noise3(V * .35, 4)
    v = (1 - .4 * up) * (1 - .2 * low) * (.9 + .1 * n)
    return np.c_[v, v, v * .97]


k.standins({'static': dict(wide=.3, long=3)}, skip=('ssign', 'sdec', 'scan_subway', 'swool'), ground=.1)
if 'noao' in ARGS: k.done()
else: k.done(ao=k.bake(('static', 'hide_crater', 'rich'), 1.5, 0.55, 12, tint=grime, occl=('static', 'hide_crater')), pbits=16)
