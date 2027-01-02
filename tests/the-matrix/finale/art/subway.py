"""Wells Street subway station. Platform along Z, track on the +X side, exit stairs at the +Z end.
blender -b --python tests/the-matrix/finale/art/subway.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
import clutter as C
import scans

k = Arch('subway', 6776)
k.m('floor', 'sfloor'); k.m('conc', 'spier'); k.m('dconc', 'spier', '#8a8c84'); k.m('soot', 'spier', '#55564f'); k.m('step', 'spier', '#6a6c66'); k.m('tunw', 'spier', '#3a3a36')
k.m('plaster', 'swall'); k.m('skim', 'sskim'); k.m('tile', 'stile'); k.m('gtile', 'stile', '#8aa898')
k.m('rust'); k.m('door', 'rust', '#b06050'); k.m('gravel', tint='#a09a90'); k.m('shutter', tint='#8a8a80')
k.m('flute', 'sflute', '#e0e4e4')
k.m('blanket', 'swool', '#8a8a70', double=1); k.m('blanket2', 'swool', '#7a6a60', double=1); k.m('tarp', 'swool', '#a09880', double=1)
k.tex('hoard', 'ssign', emit_k=1.2, rough=0.6, color='#808080', own=1)
k.tex('cabin', 'ssign', emit_k=2.0, rough=0.15)
k.tex('glowsign', 'ssign', emit_k=3.0, rough=0.4)
k.glow('lamp', '#ffe2b0', 7); k.glow('tube', '#d8f4ec', 5); k.glow('tunl', '#ffa860', 6)
k.glow('head', '#ffe0b8', 20)
k.glass('glass', '#708880', 0.12); k.glass('tglass', '#20302e', 0.15)
k.col('bgreen', '#1e2a26', 'satin'); k.col('ss', '#8a9090', 'metal'); k.col('ssd', '#5a5e60', 'metal'); k.col('edgey', '#8a7a40', 'matte'); k.col('sleeper', '#3a3028', 'matte')
k.col('ssheet', '#8a9090', 'metal'); k.col('kwood', '#3a2c22', 'satin', 'dgrain'); k.col('bench', '#4a3c2c', 'satin', 'dgrain')
k.col('housing', '#3a3c3a', 'dull'); k.col('dead', '#6a6a60', 'gloss'); k.col('lining', '#a8b8b0', 'satin'); k.col('seatc', '#4a7a6c', 'satin')
k.surf_in = {'car': {'dmatte': 'dpaint', 'dgloss': 'dpaint', 'diron': 'dmetal', 'dsheet': 'dmetal'}, 'doors': {'*': 'dmetal'}, 'prop_handset': {'*': 'dgloss'}, 'tunnel': {'*': 'diron'},
             'show_': {'dcard': 'dmatte', 'dgrain': 'dmatte'}, 'rich': {'dcard': 'dmatte', 'dgrain': 'dmatte', 'dgloss': 'dpaint'}}
k.surf_max = 6

P = scans.Pack(k, 'scan_subway', 1024)
P.add('bag', 'trashbag', tris=400, px=256, gain=1.6)
P.add('case', 'vintage_suitcase', tris=700, px=384, pick='_01_', drop='clasp', sat=.7)
P.add('case2', 'vintage_suitcase', tris=700, px=256, pick='_02_', drop='clasp', sat=.6)
P.add('box', 'cardboard_box_01', tris=300, px=256, sat=.7, gain=.75)
P.add('bin', 'metal_trash_can', tris=900, px=384, pick='rust', drop='lid', h=.9)
P.add('tin', 'can_rusted', tris=120, px=128, s=.8)
P.add('util', 'utility_box_01', tris=500, px=256, sat=.6)
P.build()

WX, EX, Z0, Z1, H = -5.0, 4.0, -42.0, 36.0, 5.0     # inner wall, platform edge, ends, ceiling
TY, TX, FX = -1.25, 5.75, 9.0                        # track bed, track centre, far wall
PX = 2.4                                             # colonnade line
GY = 3.65                                            # underside of the girders
GX = -4.1                                            # face of the girder along the wall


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


# ------------------------------------------------------------------ platform
k.floor('floor', WX, Z0, EX, Z1, cell=1.5)
k.solid(WX - 3, TY - 1, Z0 - 1, EX, 0, Z1, 'concrete', tag='floor')
k.span('dconc', EX - 0.5, -0.25, Z0, EX + 0.03, 0.006, Z1, 0.02)
for z in np.arange(Z0 + 1.5, Z1, 1.5): k.floor('black', EX - .5, z - .006, EX + .02, z + .006, .008)
k.span('edgey', EX - 0.42, 0.006, Z0, EX - 0.32, 0.009, Z1, -1, skip='y')
k.wall('dconc', (EX - 0.3, Z1), (EX - 0.3, Z0), TY, -0.2, cell=3)
for z in range(-36, 34, 12): k.fdec('standclear', EX - 0.75, 0, z, 2.0, roll=PI / 2)
k.solid(EX, 0, Z0, EX + 0.2, 4, Z1, clip=True, id='edge')
for i in range(22): k.fdec(k.pick(['sd_damp0', 'sd_damp1', 'crack2']), k.r(WX + 1, EX - 1.2), 0, k.r(Z0 + 2, Z1 - 2), k.r(1.5, 3.2))
k.papers(WX, Z0, EX - .5, Z1, 0, 22)

# ------------------------------------------------------------------ roof structure: two deep girders and a dark ribbed soffit
k.floor('soot', WX, Z0, EX + 0.5, Z1, H, down=True, cell=3)
k.solid(WX, H, Z0, FX, H + .5, Z1, 'concrete', tag='ceiling')
PZ = [z for z in range(-36, 31, 6)]
for z in PZ:
    k.span('dconc', GX, H - 0.75, z - 0.22, PX, H, z + 0.22, 0.03, skip='YxX')
    for d in (1.5, 3, 4.5): k.span('soot', GX, H - 0.3, z + d - .1, PX, H, z + d + .1, -1, skip='YxX')
for d in (1.5, 3, 4.5): k.span('soot', GX, H - 0.3, Z0 + d - .1, PX, H, Z0 + d + .1, -1, skip='YxX')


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
                if k.r() < .6: k.dec(k.pick(['sd_rust0', 'sd_rust1', 'sd_soot0']), (u + k.r(.5, 4.3), GY + .7, .025), .6, 1.2)


girder(PX - .38, PX + .38, [(PX - .38, -1), (PX + .38, 1)])
girder(WX - .1, GX, [(GX, 1)])
k.pipe('rust', [(-2.9, H - .95, Z0), (-2.9, H - .95, Z1)], .08, 8, 6); k.pipe('iron', [(-2.6, H - .9, Z0), (-2.6, H - .9, Z1)], .04, 6)
k.span('housing', .6, H - .9, Z0, 1.1, H - .86, Z1, -1, skip='Y')
for i in range(4): k.tube('cable', [(.68 + i * .11, H - .84, Z0), (.68 + i * .11, H - .84, Z1)], .025, n=4, caps=False)
for z in np.arange(Z0 + 3, Z1, 6):
    for x in (.6, 1.1): k.cyl('iron', (x, H - .9, z), (x, H - .3, z), .01, n=3, caps=False)
    k.box('iron', (-2.75, H - 1.05, z), (.6, .04, .05), -1); k.cyl('iron', (-2.75, H - 1.05, z), (-2.75, H - .3, z), .01, n=3, caps=False)


def pier(w=.36, top=GY, sides=(0, 1, 2, 3), mat='conc'):
    """Square pier with a sunk panel on each face and a stepped capital."""
    k.span(mat, -w - .04, 0, -w - .04, w + .04, .35, w + .04, .02, skip='y')
    k.span(mat, -w + .05, .35, -w + .05, w - .05, top - .4, w - .05, -1, skip='yY')
    for sx in (-1, 1):
        for sz in (-1, 1): k.span(mat, sx * (w - .17), .35, sz * (w - .17), sx * w, top - .4, sz * w, .025, skip='yY')
    for s in range(4):
        with k.at(yaw=s * PI / 2):
            k.span(mat, -w + .17, .35, w - .05, w - .17, .75, w, -1, skip='zxXy')
            k.span(mat, -w + .17, top - .75, w - .05, w - .17, top - .4, w, -1, skip='zxXY')
            if s in sides: k.dec('sd_foot', (0, .2, w + .045), w * 2.1, .4)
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
for z in PZ:
    k.inst('tpier' if z >= 24 else 'pier', PX, 0, z, k.pick([0, PI / 2, PI]))
    k.solid(PX - .42, 0, z - .42, PX + .42, 4, z + .42, 'concrete', tag='cover')
    if z < 24 and k.r() < .45: k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (PX - .315, k.r(1.2, 2.2), z), 0.36, yaw=-PI / 2)
    # haunches where the girder meets each pier
    for s in (-1, 1):
        k.ext('conc', [(0, 0), (s * .7, 0), (0, -.45)], .5, (PX, GY, z + s * .45), plane='zy')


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


# Fittings alternate between the girders. Those on the wall side rake the plaster; those over the colonnade pool on the floor.
POOLS = []
for i, z in enumerate(PZ[:-1]):
    c = z + 3; east = i % 2 == 0
    zz = c + 1.0
    sidelamp(PX - .38, GY + .62, zz, -1, east)
    if east:
        k.spot((PX - .7, GY + .4, zz), (-1.2, 0, zz), '#f0e4c0', 60, 10, 1.0, .7, halo=0, tag='pool', shadow=True, volumetric=.4)
        POOLS.append([PX - .55, GY + .55, zz, -.8, 0])
    zz = c - 1.0
    bulkhead((GX - .3, GY, zz), 0, not east)
    if not east:
        k.spot((GX + 1.4, GY - .1, zz + 1.5), (WX + .8, .4, zz - .6), '#d8eccc', 45, 10, .95, .8, halo=0, tag='pool', shadow=True, volumetric=.3)
        POOLS.append([GX - .3, GY - .2, zz, WX + 1.2, 0])
k.data['pools'] = POOLS
for z in (-21, 9):
    k.box('black', (-.8, 3.75, z), (2.6, .5, .08))
    for s in (0, PI): k.sgn('ss_station', (-.8, 3.75, z + (.045 if s == 0 else -.045)), 2.2, .46, s)
    for x in (-1.8, .2): k.cyl('iron', (x, 4.0, z), (x, H - .3, z), .012, n=4)

# ------------------------------------------------------------------ inner wall
ALC = (-15.0, -11.0)      # old man's arch
KIO = (8.0, 12.0)         # kiosk
ENT = (-40.0, -36.5)      # passage the trio arrive through
CRZ, CRY = -4.8, 1.55     # where the crater opens
west = ((WX, Z1), (WX, Z0)); U = lambda z: Z1 - z
holes = [(U(ALC[1]), U(ALC[0]), 0, 3.4), (U(KIO[1]), U(KIO[0]), 0, 3.0), (U(ENT[1]), U(ENT[0]), 0, 3.2)]
CRH = (U(CRZ) - .8, U(CRZ) + .8, CRY - 1.0, CRY + 1.0)
# bays of plain skim alternate with the older plaster
BAYS = [(Z0, -24, 'plaster'), (-24, -18, 'skim'), (-18, -9, 'plaster'), (-9, 6, 'skim'), (6, 18, 'plaster'), (18, 24, 'skim'), (24, Z1, 'plaster')]
for a, b, m in BAYS:
    hs = [(h[0] - U(b), h[1] - U(b), h[2], h[3]) for h in holes if h[1] > U(b) and h[0] < U(a)]
    if a < CRZ < b: k.wall(m, (WX, b), (WX, a), 0, GY + .1, [(CRH[0] - U(b), CRH[1] - U(b), CRH[2], CRH[3])], cell=1.0)
    else: k.wall(m, (WX, b), (WX, a), 0, GY + .1, hs, depth=0.4, reveal='conc', cell=1.0)
segs = [(Z0, ENT[0]), (ENT[1], ALC[0]), (ALC[1], KIO[0]), (KIO[1], Z1)]
for a, b in segs: k.solid(WX - .4, 0, a, WX, H, b, 'plaster', tag='wallrun')
for (a, b), h in ((ALC, 3.4), (KIO, 3.0), (ENT, 3.2)): k.solid(WX - .4, h, a, WX, H, b, 'plaster')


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
    k.ext(mat, [(cx - .14, sy + rise - .03), (cx + .14, sy + rise - .03), (cx + .2, sy + rise + ring + .08), (cx - .2, sy + rise + ring + .08)], .12, (0, 0, .06))
    for s in (-1, 1):
        x = cx + s * (r + ring / 2)
        k.span(mat, x - ring / 2, 0, 0, x + ring / 2, sy, .04, -1, skip='zy'); k.span(mat, x - ring / 2 - .05, sy - .12, 0, x + ring / 2 + .05, sy + .02, .1, .015, skip='z')


with k.face(*west):
    Lw = Z1 - Z0; gaps = [(h[0], h[1]) for h in holes]
    C.skirting(k, 'dconc', Lw, 0, gaps, .22, .04)
    for z in PZ:
        if z in (-6, 0): continue
        if not any(g0 - .6 < U(z) < g1 + .6 for g0, g1 in gaps):
            u = U(z); k.span('conc', u - .35, 0, 0, u + .35, GY, 0.2, 0.03, skip='zyY')
            k.span('dconc', u - .18, .6, .2, u + .18, GY - .7, .205, -1, skip='z')
            k.span('conc', u - .42, GY - .3, 0, u + .42, GY, .3, .02, skip='zY'); k.span('conc', u - .48, GY - .12, 0, u + .48, GY, .45, .02, skip='zY')
            k.dec('sd_foot', (u, .4, .21), .75, .8)
    u = 0
    for g0, g1 in sorted(gaps) + [(Lw, Lw)]:
        L_ = g0 - u; n = max(1, round(L_ / 5))
        for i in range(n): k.dec('sd_foot', (u + (i + .5) * L_ / n, .5, .045), L_ / n * 1.05, 1.0)
        for i in range(int(L_ / 3.5)):
            x = u + k.r(.5, max(.6, L_ - .5))
            if abs(x - U(CRZ)) < 1.6: continue
            k.dec(k.pick(['sd_rust0', 'sd_rust1', 'sd_soot0', 'sd_lime']), (x, GY - 1.1, .004), k.r(.7, 1.3), 2.2)
        for i in range(int(L_ / 7)):
            x = u + k.r(1, max(1.1, L_ - 1))
            if abs(x - U(CRZ)) < 1.8: continue
            k.dec(k.pick(['sd_damp0', 'sd_damp1', 'sd_spall0', 'sd_spall1']), (x, k.r(1.0, 2.6), .003), k.r(1.0, 1.8))
        u = g1

    def steeldoor(z, sign=None):
        u = U(z); k.span('door', u - .55, 0, 0, u + .55, 2.3, .06, 0.01, skip='z'); k.frame('iron', u, 1.1, 0, 2.3, .09, .12, 0)
        k.box('steel', (u + .42, 1.05, .1), (.14, .03, .05)); k.box('steel', (u + .45, 1.05, .065), (.06, .2, .01), -1, skip='z')
        k.sgn('vent', (u, 0.45, .065), .5, .3)
        for y in (.3, 1.15, 2.0): k.cyl('iron', (u - .55, y, .07), (u - .55, y + .12, .07), .015, n=5)
        k.span('ssd', u - .5, .02, .06, u + .5, .22, .066, -1, skip='z')
        if sign: k.sgn(sign, (u, 1.75, .065), .36)
        else: k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (u, 1.4, .065), .8)
    steeldoor(-27, 'danger'); steeldoor(-3, 'keepout'); steeldoor(19.5); steeldoor(-33)
    k.span('conc', U(-9) - .3, 0, 0, U(-9) + .3, GY, .16, .03, skip='zyY')
    for z in (-7.6,):
        u = U(z); k.span('void', u - .15, .2, 0, u + .15, 2.9, .01, -1, skip='z'); k.frame('conc', u, .3, .2, 2.9, .1, .08, 0, sill=True)
    for z, g, w in ((-21.5, 'sd_tags0', 3.4), (-16.8, 'sd_tags2', 2.0), (5.0, 'sd_tags1', 3.0), (15.5, 'sd_tags0', 3.2), (27.5, 'sd_tags1', 3.0), (-29.0, 'sd_tags2', 1.8)):
        k.dec(g, (U(z), 1.9, 0.006), w)
    for z in (-34.8, 1.2, 24.9, 32.5, -10.1): k.dec(f'sd_tag{k.rnd.randint(0, 5)}', (U(z), k.r(1.3, 2.3), 0.006), 1.1)
    # transit map in a case
    u = U(22.5); k.span('iron', u - .7, 1.2, 0, u + .7, 2.3, .07, skip='z'); k.sgn('map', (u, 1.75, .07), 1.3, .98)
    k.frame('ssd', u, 1.3, 1.26, 2.24, .05, .1, -.06, sill=True)
    for z, p in ((-25.2, 3), (13.2, 0)):
        u = U(z); k.span('iron', u - .45, 1.2, 0, u + .45, 2.45, .05, skip='z'); k.sgn(f'poster{p}', (u, 1.82, .05), .8, 1.13)
    a0, a1 = U(ALC[1]), U(ALC[0]); r = (a1 - a0) / 2
    arch((a0 + a1) / 2, r, 2.0, 1.3, 3.4, mat='conc')
    a0, a1 = U(ENT[1]), U(ENT[0]); r = (a1 - a0) / 2
    arch((a0 + a1) / 2, r, 2.2, .95, 3.2, mat='conc', ring=.18)

# ------------------------------------------------------------------ alcove
AX = WX - 2.6
k.room(AX, ALC[0], WX - .4, ALC[1], 3.4, 'plaster', 'floor', 'soot', skip='e', cell=1, cmat='plaster')
k.floor('floor', WX - .4, ALC[0], WX, ALC[1])
# barrel vault inside
cz = (ALC[0] + ALC[1]) / 2
sheet('plaster', [[(x, 2.0 + 1.3 * math.sin(t), cz + 2.0 * math.cos(t)) for t in np.linspace(0, PI, 13)] for x in (AX, WX - .4)], (0, -1, 0))
k.dec('sd_tags1', (AX, 2.0, -13.2), 3.0, yaw=PI / 2); k.dec('sd_rust0', (AX + .002, 2.3, -11.8), 1.0, 2.0, PI / 2)
k.dec('sd_tags2', (AX + 1.1, 1.6, ALC[0]), 1.8); k.dec('sd_damp1', (AX + 1.1, 1.2, ALC[1]), 2.0, yaw=PI)
k.dec('sd_foot', (AX, .5, cz), 4, 1, PI / 2)


def heapc(mat, c, sx, sz, h, seed, n=16):
    """A heap of cloth: broad lumps broken by sharp creases."""
    Pg = np.zeros((n, n, 3))
    for i in range(n):
        for j in range(n):
            u, v = i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1; e = max(0, 1 - (u * u + v * v) * .9)
            cr = 1 - abs(math.sin(u * 6 + v * 3 + seed)); cr2 = 1 - abs(math.sin(v * 8 - u * 4 + seed * 2))
            w = 0.55 + 0.35 * math.sin(u * 3 + seed) * math.cos(v * 2.5 + seed * 2) + .3 * cr ** 3 + .2 * cr2 ** 3
            Pg[i, j] = (c[0] + v * sx, c[1] + 0.02 + h * e ** .7 * w, c[2] + u * sz)
    sheet(mat, Pg, (0, 1, 0))


def bundle(p, s, mat, seed):
    g = g_ball(1, 20, 12); d = noise3(g.v * 2.0, seed) * .18 + (1 - np.abs(np.sin(g.v[:, 0] * 7 + g.v[:, 1] * 4 + seed))) ** 4 * .1
    v = g.v + g.n * d[:, None]; v[:, 1] = np.maximum(v[:, 1], -.7)
    k.add(mat, displace(Geo(v, g.n, g.uv * .6, g.f), .03, 6, seed), T(*p) @ R(seed) @ S(*s), world_uv=False)


def carseat(p, yaw):
    """A torn bench seat from a car, propped against the wall."""
    lea = k.c('#4a2a20', 'satin'); with_ = k.at(*p, yaw)
    with with_:
        k.box(lea, (0, .14, .1), (1.2, .2, .5), .06)
        with k.at(0, .2, -.15, pitch=-.3):
            k.box(lea, (0, .32, 0), (1.2, .66, .14), .05)
            for i in range(7): k.box(lea, (-.48 + i * .16, .32, .07), (.13, .56, .04), .018, skip='z')
            k.box(k.c('#a89870'), (.3, .45, .092), (.1, .16, .005), -1, roll=.4, skip='z')
        for i in range(7): k.box(lea, (-.48 + i * .16, .245, .1), (.13, .04, .42), .018, skip='y')


def bottle(p, col, lying=None):
    with k.at(p[0], p[1] + (.04 if lying is not None else 0), p[2], lying or 0, pitch=PI / 2 if lying is not None else 0):
        k.lathe(k.c(col, 'gloss'), [(0, 0), (.036, 0), (.038, .01), (.038, .18), (.03, .21), (.014, .25), (.014, .3), (.017, .305), (0, .31)], n=10, hard=60)


with k.own(6776):
    SX, SZ = -6.75, -13.3
    for i, (dx, dz, w, l, a) in enumerate(((.1, 0, 1.5, 1.3, .3), (.7, .25, 1.0, 1.1, -.2), (-.3, -.5, .9, 1.0, .6), (.5, -.6, .8, .9, .9), (1.0, -.2, .7, .8, .1))):
        k.box(k.c(['#5e4c36', '#6a563c', '#54442f', '#62503a', '#4e4030'][i], 'matte', 'dcard'), (SX + dx, .008 + i * .005, SZ + dz), (w, .012, l), yaw=a, skip='y')
    k.box(k.c('#5a4a36', 'matte', 'dcard'), (AX + .1, .5, SZ + 1.2), (.02, 1.0, 1.0), roll=-.15, pitch=.05)
    # backrest
    bundle((SX - .6, .32, SZ - .2), (.28, .36, .5), 'tarp', 1); bundle((SX - .62, .64, SZ - .3), (.22, .2, .36), 'blanket2', 2)
    carseat((AX + .45, 0, -14.35), PI / 2 + .25)
    P.put('case', (AX + .3, 0, -12.2), PI / 2 + .1, pitch=-.15); P.put('case2', (AX + 1.0, 0, -11.4), .3)
    bundle((SX - .1, .12, SZ + .95), (.3, .14, .2), 'blanket2', 6)
    heapc('tarp', (AX + 1.7, 0, -14.55), .5, .4, .3, 3); heapc('blanket', (AX + 1.9, 0, -11.5), .45, .4, .22, 5)
    for x, z, s in ((1.15, -14.7, 1.0), (2.2, -14.7, .85), (.35, -11.35, 1.1), (2.3, -11.3, .8)): P.put('bag', (AX + x, 0, z), k.r(0, 6), s)
    P.put('box', (AX + 2.25, 0, -14.1), .6, 1.1); P.put('box', (AX + 1.55, 0, -11.25), -.3, 1.0)
    for x, z, c, l in ((.75, .75, '#2a4a2a', None), (.95, .6, '#5a3a1a', 1.0), (.3, -.95, '#2a4a2a', 2.2), (1.3, -.5, '#4a5a50', .4), (1.4, .9, '#2a4a2a', 2.8)):
        bottle((SX + x, 0, SZ + z), c, l)
    for i in range(7):
        a = k.r(-1.6, 1.6); d = k.r(.95, 1.6); C.can(k, (SX + math.cos(a) * d, .02, SZ + math.sin(a) * d), lying=i % 3 > 0)
    P.put('tin', (SX + .5, .02, SZ - .8)); P.put('tin', (SX + 1.1, .02, SZ + .3), 1)
    for i in range(10):
        a = k.r(-1.8, 1.8); d = k.r(.9, 1.9); C.wad(k, (SX + math.cos(a) * d, .02, max(ALC[0] + .2, min(ALC[1] - .2, SZ + math.sin(a) * d))))
    pw = k.mats['paperw']; k.col('paperw', '#6e6a60', 'matte'); k.papers(AX + 1.2, ALC[0] + .3, WX + .3, ALC[1] - .3, .03, 8); k.mats['paperw'] = pw
    k.fdec('litter', SX + 1.2, .035, SZ + .6, 1.6); k.fdec('sd_damp0', SX + 1.5, .004, SZ, 2.4)
P.put('bin', (WX + .5, 0, ALC[1] + .8), 1.2); k.post(WX + .5, 0, ALC[1] + .8, .32, .9, 'metal')
# light rakes into the alcove from the platform
k.spot((WX + 1.8, 3.0, -11.0), (AX + .6, .7, -13.4), '#f0e4b8', 45, 10, .65, .7, halo=0, tag='alcove', pri=3, shadow=True, volumetric=.2)
lamp((AX + 1.6, 2.4, -12.6), '#d8d8b0', 3, 5, halo=0, tag='alcove')

# ------------------------------------------------------------------ kiosk
KX = WX - 2.2
k.room(KX, KIO[0], WX - .4, KIO[1], 3.0, 'gtile', 'floor', 'soot', skip='e', cmat='tile')
k.span('kwood', WX - .4, 0, KIO[0], WX, 1.05, KIO[1], 0.02); k.span('bench', WX - .5, 1.05, KIO[0] - .1, WX + .15, 1.12, KIO[1] + .1, 0.02)
k.solid(WX - .4, 0, KIO[0], WX, 3, KIO[1], 'wood')
k.span('kwood', WX - .3, 2.5, KIO[0], WX + .05, 3.0, KIO[1], 0.02); k.sgn('ss_tickets', (WX + .06, 2.75, 10), 1.9, 0.43, PI / 2)
for z in (KIO[0] + .05, 9.3, 10.7, KIO[1] - .05): k.span('kwood', WX - .25, 1.1, z - .05, WX - .15, 2.5, z + .05)
with k.at(WX, 0, 10, PI / 2):
    for i in range(5): C.raised(k, 'kwood', -1.9 + i * .77, .2, -1.9 + i * .77 + .68, .9, 0, .015, .05)
    k.span('dgrey', -2, 0, 0, 2, .1, .01, -1, skip='zy'); k.span('kwood', -2.05, 2.98, 0, 2.05, 3.06, .12, -1, skip='z')
    for i in range(1, 20):
        if i % 7: k.cyl('brass', (-2 + i * .2, 1.12, -.1), (-2 + i * .2, 1.5, -.1), .008, n=4, caps=False)
    k.span('brass', -2, 1.5, -.11, 2, 1.52, -.09, -1)
k.sgn('shelf', (KX + .01, 1.6, 10), 3.4, 1.7, PI / 2); swatch('warm', (KX + 1, 2.97, 10), .2, 2, pitch=PI / 2); k.span('shutter', WX - .35, 2.15, KIO[0], WX - .3, 2.5, KIO[1])
lamp((KX + 1.2, 2.4, 10), '#ffd0a0', 3, 5, halo=0, tag='kiosk')
with k.prop('kioskglass'):
    for z in (-1.35, 0, 1.35): k.panel('glass', z - .62, 0, z + .62, 1.38)
with k.toggle('kioskbroken'):
    for i in range(16):
        z = k.r(KIO[0] + .2, KIO[1] - .2); y = k.pick([1.12, 2.5]); d = 1 if y < 2 else -1
        k.ext('glass', [(z - .15, y), (z + .15, y), (z + k.r(-.1, .1), y + d * k.r(.15, .5))], .01, (WX - .2, 0, 0), plane='zy')
    k.papers(WX, KIO[0], WX + 2.5, KIO[1], 0, 12); C.chips(k, (WX + .8, 0, 10), 16, 1.0, 'grey', .05)

# entrance passage
k.room(WX - 8, ENT[0], WX - .4, ENT[1], 3.2, 'tile', 'floor', 'soot', skip='e', cmat='tile', cell=1.5)
k.floor('floor', WX - .4, ENT[0], WX, ENT[1]); k.solid(WX - 8, TY - 1, ENT[0], WX - 3, 0, ENT[1], 'concrete', tag='floor')
bulkhead((WX - 4, 3.2, -38.2), PI / 2, True, 'tube'); lamp((WX - 4, 2.8, -38.2), '#d0ece4', 5, 7, halo=1.2)
with k.at(WX - 8, 0, -38.25, PI / 2): k.fdoor(0, 0, 2.0, 2.4, 'door3')
k.solid(WX - 6, 0, ENT[0], WX - 5.8, 3, ENT[1], clip=True)

# benches and vending
for z in (-20.5, 25.5):
    with k.at(WX + .45, 0, z, PI / 2):
        for i in range(4): k.box('bench', (0, .45, -.2 + i * .13), (2.2, .04, .1), .01)
        for i in range(2): k.box('bench', (0, .65 + i * .16, -.28), (2.2, .1, .04), .01)
        for x in (-.9, 0, .9):
            k.tube('iron', spline([(x, 0, .25), (x, .2, .18), (x, .42, .22), (x, .42, -.2), (x, .6, -.3), (x, .92, -.33)], 10), .025, n=5)
            k.tube('iron', spline([(x, 0, -.25), (x, .2, -.18), (x, .42, -.2)], 4), .025, n=5)
            if x: k.tube('iron', spline([(x, .7, -.3), (x, .66, 0), (x, .62, .22), (x, .44, .2)], 6), .02, n=5)
        k.solid(-1.1, 0, -.3, 1.1, .5, .3, 'wood', tag='vault')
with k.at(WX + .4, 0, -30.5, PI / 2):
    k.box(k.c('#5a2420', 'satin'), (0, .95, 0), (1.0, 1.9, .75), .02); k.sgn('vend', (0, 1.0, .38), .9, 1.6, mat='dim')
    for a, b, c, d in ((-.5, .14, .5, .2), (-.5, 1.8, .5, 1.88), (-.5, .2, -.45, 1.8), (.45, .2, .5, 1.8)): k.span('ssd', a, b, .37, c, d, .42, -1, skip='z')
    k.span('black', -.4, .02, .37, .4, .12, .385, -1, skip='z')
    k.solid(-.5, 0, -.4, .5, 1.9, .4, 'metal')

# ------------------------------------------------------------------ damage
def crater(mat, cx, cy, rx, ry, depth, hw, hh, seed=3):
    """A hole punched through plaster in a face frame, filling the rectangle (hw, hh) around (cx, cy)."""
    R_ = random.Random(seed); N = 40; ph = [R_.uniform(0, 6) for _ in range(4)]
    ang = np.linspace(0, TAU, N, endpoint=False)
    jag = np.array([1 + .1 * math.sin(3 * a + ph[0]) + .1 * math.sin(5 * a + ph[1]) + .07 * math.sin(11 * a + ph[2]) + R_.uniform(-.07, .07) for a in ang])
    def ring(s, z, j=1.0, rough=0.0):
        return np.array([(cx + math.cos(a) * rx * s * (1 + (q - 1) * j), cy + math.sin(a) * ry * s * (1 + (q - 1) * j), z + R_.uniform(-rough, rough)) for a, q in zip(ang, jag)])
    # the flat surround out to the rectangle
    def rect(a):
        c, s = math.cos(a), math.sin(a); t = min(hw / max(abs(c), 1e-6), hh / max(abs(s), 1e-6)); return (cx + c * t, cy + s * t, 0)
    outer = np.array([rect(a) for a in ang]); lip = ring(1.0, 0)
    close = lambda A: np.vstack([A, A[:1]])
    sheet(mat, [close(lip), close(outer)], (0, 0, 1))
    # broken edge of the skim, then the bowl
    r1 = ring(.97, -.025, 1, .005); r2 = ring(.82, -depth * .6, .9, .015); r3 = ring(.58, -depth * .9, .8, .015); r4 = ring(.28, -depth, .6, .01); r5 = ring(.02, -depth * 1.02, 0)
    sheet('conc', [close(lip), close(r1)], (0, 0, 1))
    bowl = np.array([close(r1), close(r2), close(r3), close(r4), close(r5)])
    g = facing(lambda f: grid(bowl, flip=f, hard=25), (0, 0, 1))
    d = np.clip(-g.v[:, 2] / depth, 0, 1); col = (1 - .25 * d)[:, None] * np.array([1, .98, .95])
    k.add('conc', g, tint=col)
    # flakes of skim lifted around the rim
    for i in range(0, N, 3):
        a = ang[i]; p0 = lip[i]; o = np.array([math.cos(a), math.sin(a), 0]); t = np.array([-o[1], o[0], 0]); s = R_.uniform(.05, .12)
        V = np.array([p0 - t * s + (0, 0, .02), p0 + t * s + (0, 0, .03), p0 + o * s * 1.6 + t * s * .5, p0 + o * s * 1.4 - t * s * .6])
        gg = flat(V, [[0, 1, 2], [0, 2, 3]])
        if gg.n[0, 2] < 0: gg = flat(V, [[0, 2, 1], [0, 3, 2]])
        k.add(mat, gg)


with k.toggle('crater', on=True):
    with k.face(*west): k.panel('skim', *CRH[:1], CRH[2], CRH[1], CRH[3], 0, cell=1.0)
with k.toggle('crater'):
    with k.face(*west):
        crater('skim', U(CRZ), CRY, .3, .42, .1, .8, 1.0)
        k.dec('sd_scrawl', (U(CRZ) - .02, CRY - .03, -.07), .3, .3)
        k.dec('sd_cracks', (U(CRZ), CRY, .006), 2.2, 2.2)
    C.chips(k, (WX + .45, 0, CRZ), 30, .8, 'cream', .06); C.chips(k, (WX + .3, 0, CRZ), 12, .4, 'grey', .09)
with k.toggle('crack1'):
    k.dec('sd_cracks', (WX + .01, 1.7, 16.5), 2.8, 2.8, PI / 2); k.dec('sd_spall0', (WX + .012, 1.7, 16.5), .9, 1.1, PI / 2)
    C.chips(k, (WX + .5, 0, 16.5), 18, .7, 'cream', .05)
with k.toggle('holes'):
    for z in (-7.5, -1, 5, 13.8, 18.3, 23.8, 28): k.dec('holes', (WX + .012, k.r(1.2, 2.2), z), 1.3, 1.3, PI / 2)
    for z in (0, 6, 12, 18): k.dec('holes', (PX - .32, 1.5, z), .4, .7, -PI / 2)

# ------------------------------------------------------------------ ends and stairs
k.wall('plaster', (WX, Z0), (EX, Z0), 0, H, cell=1.5); k.solid(WX, 0, Z0 - .5, EX, H, Z0, 'tile')
with k.face((WX, Z0), (EX, Z0)):
    k.dec('sd_tags1', (5.5, 2.0, 0), 3.6); k.dec('sd_foot', (4.5, .5, .01), 9, 1); k.dec('sd_soot0', (2, 3, 0), 1.5, 3)
    k.span('iron', 1.2, 0, 0, 3.4, 2.6, .05, skip='z'); k.span('shutter', 1.3, 0, .05, 3.3, 2.5, .08, skip='z')
    k.span('iron', 1.15, 2.55, 0, 3.45, 2.85, .3, skip='z')

# stairs + escalator rising toward +Z
SX0, SX1, ESC = -3.6, 0.4, 0.6
RISE, RUN = 6.0, 10.0
TOP = Z1 + RUN
k.wall('tile', (EX, Z1), (WX, Z1), 0, H, [(EX - 2.0, EX - SX0, 0, H)], cell=1.5)
k.solid(WX, 0, Z1, SX0, H, Z1 + .5, 'tile'); k.solid(2.0, 0, Z1, EX, H, Z1 + .5, 'tile')
# headwall over the stair mouth
k.span('conc', SX0, 3.9, Z1 - .1, 2.0, H, Z1 + .4, .03, skip='Y')
with k.at((SX0 + SX1) / 2, 0, Z1):
    k.stairs('step', SX1 - SX0, RISE, RUN, 32, nose='ssd', solid=False)
    for i in range(10):
        t = k.r(.05, .9); j = int(t * 32); C.scrap(k, (k.r(-1.8, 1.8), (j + 1) * RISE / 32, (j + .5) * RUN / 32), .1)
with k.at((ESC + 2.0) / 2, 0, Z1):
    n = 26; r_, t_ = RISE / n, RUN / n
    k.stairs('ssd', 1.2, RISE, RUN, n, nose='steel', solid=False, cmat='metal')
    for i in range(n):
        for q in range(5): k.floor('black', -.5 + q * .22, i * t_ + .06, -.44 + q * .22, (i + 1) * t_, (i + 1) * r_ + .003)
    for s in (-1, 1):
        # balustrade with rounded newels
        prof = [(-.9, 0), (0, 0), (RUN, RISE), (RUN + .9, RISE)] + [(RUN + .9 + .45 * math.sin(a), RISE + .5 - .5 * math.cos(a)) for a in np.linspace(.3, PI, 7)] + [(RUN, RISE + 1), (0, 1)] + [(-.9 - .45 * math.sin(a), .5 + .5 * math.cos(a)) for a in np.linspace(0, PI - .3, 7)]
        k.ext('ssheet', prof, .14, (s * .68, 0, 0), plane='zy', b=.02)
        k.beam('ssd', (s * .6, .12, 0), (s * .6, RISE + .12, RUN), .04, .3, -1)
        rail = [(-.9 - .47 * math.sin(a), .5 - .52 * math.cos(a)) for a in np.linspace(.6, PI, 6)] + [(0, 1.02), (RUN, RISE + 1.02)] + [(RUN + .9 + .47 * math.sin(a), RISE + .5 + .52 * math.cos(a)) for a in np.linspace(0, PI - .6, 6)]
        k.tube('black', [(s * .68, y, z) for z, y in rail], .045, n=6)
        k.tube('tube', [(s * .6, .85, .3), (s * .6, RISE + .85, RUN - .3)], .012, n=4)
    k.solid(-.75, 0, -1.0, -.6, RISE + 1, RUN, 'metal', clip=True)
for x in (SX0 + .08, (SX0 + SX1) / 2):
    k.tube('steel', [(x, .95, Z1 - .3), (x, .95, Z1), (x, RISE + .95, TOP), (x, RISE + .95, TOP + .3)], .025, n=8)
    for i in range(7):
        t = i / 6; y = RISE * t; z = Z1 + RUN * t
        if x < SX0 + .5: k.tube('steel', [(x, y + .95, z), (x, y + .88, z), (SX0, y + .86, z)], .012, n=4, caps=False)
        else: k.cyl('steel', (x, y, z), (x, y + .95, z), .02, n=6)
k.solid((SX0 + SX1) / 2 - .04, 0, Z1, (SX0 + SX1) / 2 + .04, RISE + 1, Z1 + RUN, 'metal', clip=True)
k.wall('tile', (SX0, TOP + 5), (SX0, Z1), 0, RISE + 4, cell=1.5); k.wall('tile', (2.0, Z1), (2.0, TOP + 5), 0, RISE + 4, cell=1.5)
k.solid(SX0 - .5, 0, Z1, SX0, RISE + 4, TOP + 5, 'tile'); k.solid(2.0, 0, Z1, 2.5, RISE + 4, TOP + 5, 'tile')
sheet('dconc', [[(SX0, 4.2, Z1 + .4), (2.0, 4.2, Z1 + .4)], [(SX0, RISE + 4, TOP), (2.0, RISE + 4, TOP)]], (0, -1, 0))
k.floor('dconc', SX0, TOP, 2.0, TOP + 5, RISE + 4, down=True); k.floor('floor', SX0, TOP - .2, 2.0, TOP + 5, RISE)
k.solid(SX0, RISE - .5, TOP - .2, 2.0, RISE, TOP + 5, 'concrete', tag='floor')
k.sgn('ss_day', (-.8, RISE + 2, TOP + 5), 5.6, 4, PI, mat='glowsign'); k.solid(SX0, RISE, TOP + 5, 2.0, RISE + 4, TOP + 5.5)
for i in range(15): k.span('iron', SX0 + i * .4, RISE, TOP + 4.9, SX0 + i * .4 + .04, RISE + 4, TOP + 4.94, -1)
for y in (1.1, 2.6): k.span('iron', SX0, RISE + y, TOP + 4.88, 2.0, RISE + y + .06, TOP + 4.95, -1)
for i in range(3): t = .25 + i * .28; k.batten((-1.6, 4.2 + (RISE + 4 - 4.2) * t - .12, Z1 + .4 + (RUN - .4) * t), PI / 2, 1.4)
lamp((-1.2, 5.6, Z1 + 5), '#c8ece4', 8, 10, halo=0, tag='stair')
k.spot((-1.0, RISE + 3.2, TOP + 4), (-1.4, 0, Z1 - 1), '#d8f0e8', 160, 30, .42, .6, halo=5, hy=-1, tag='stair', pri=4, shadow=True, volumetric=.6)
with k.face((EX, Z1), (WX, Z1)):
    u = EX + 1.6; k.box('black', (u, 4.25, .16), (1.9, .46, .12)); k.sgn('ss_exit', (u, 4.25, .225), 1.8, .41, mat='glowsign')
    k.sgn('map', (1.0, 1.9, 0), 1.3, .98); k.frame('ssd', 1.0, 1.3, 1.41, 2.39, .05, .06, 0, sill=True)
    k.dec('sd_tag2', (8.3, 1.8, 0), 1.0); k.dec('sd_foot', (1, .4, .005), 2, .8); k.dec('sd_foot', (8.3, .4, .005), 1.4, .8)

# ------------------------------------------------------------------ phone booth
BX, BZ = -3.9, 30.5


def handset(p):
    """A payphone handset hanging upright, earpiece toward -z."""
    m = k.c('#141414', 'gloss')
    with k.at(*p):
        k.tube(m, spline([(0, -.1, -.005), (0, -.05, .012), (0, .05, .012), (0, .1, -.005)], 8), [.02, .019, .017, .016, .016, .017, .019, .02], n=8)
        for s in (-1, 1):
            k.lathe(m, [(0, -.012), (.022, -.01), (.034, .015), (.036, .04), (.032, .05), (0, .05)], (0, s * .095, .012), 14, axis=(0, 0, -1), hard=50)
            k.lathe('dgrey', [(.02, .0505), (0, .051)], (0, s * .095, .012), 10, axis=(0, 0, -1))
        k.cyl('steel', (0, -.12, 0), (0, -.15, 0), .01, n=6)


def payphone(p):
    with k.at(*p):
        k.box('ssd', (0, 0, 0.015), (0.56, 0.9, 0.03), .01)
        k.box('ss', (0.04, 0.03, 0.12), (0.25, 0.58, 0.2), 0.02)
        k.box('ss', (0.04, -0.2, 0.13), (0.26, 0.16, 0.22), 0.015)
        k.sgn('ss_phone', (0.07, 0.06, 0.221), 0.17, 0.3)
        k.box('black', (0.04, -0.2, 0.242), (0.1, 0.07, 0.01), -1)
        k.box('ssd', (-0.13, 0.1, 0.1), (0.07, 0.12, 0.14), .01)
        for s in (-1, 1): k.box('steel', (-0.13 + s * .03, 0.13, 0.19), (0.012, 0.02, 0.08), -1)
        k.box('ssd', (0, -0.4, 0.16), (0.5, 0.03, 0.28), .008)
        # armoured cord
        path = spline([(-0.13, -0.07, 0.2), (-0.17, -0.3, 0.24), (-0.14, -0.52, 0.26), (-0.06, -0.5, 0.2), (-0.07, -0.22, 0.14)], 40)
        k.tube('steel', path, [.011 if i % 2 else .009 for i in range(40)], n=5, caps=False)


with k.at(BX, 0, BZ, 2.2):
    w = 0.6
    for x in (-w, w):
        for z in (-w, w): k.box('bgreen', (x, 1.15, z), (.09, 2.3, .09), .012); k.box('bgreen', (x, .06, z), (.12, .12, .12), .01)
    k.box('bgreen', (0, 2.42, 0), (1.32, .26, 1.32), .03); k.box('bgreen', (0, 2.59, 0), (1.2, .08, 1.2), .02); k.box('bgreen', (0, 2.66, 0), (.9, .06, .9), .02)
    swatch('cool', (0, 2.285, 0), .5, .16, pitch=PI / 2)
    k.box('dgrey', (0, .01, 0), (1.25, .02, 1.25))
    for i in range(4):
        with k.at(yaw=i * PI / 2):
            k.sgn('ss_tel', (0, 2.42, .662), .9, .2)
            if i:
                k.box('bgreen', (0, .2, w), (1.2, .4, .05)); k.box('bgreen', (0, 1.05, w), (1.2, .07, .06)); k.box('bgreen', (0, 2.25, w), (1.2, .08, .06))
                C.raised(k, 'bgreen', -.45, .08, .45, .32, w + .025, .01, .03)
                k.solid(-w, 0, w - .04, w, 2.3, w + .04, 'glass', cam=False, shot=False)
    k.span('bgreen', -.32, .85, -w, .32, 1.85, -w + .04, .01)
    payphone((0, 1.35, -w + .04))
    k.anchor('booth', 0, 0, 0.05, PI); k.anchor('booth_out', 0, 0, 1.5, PI)
    hs = k.W((-0.13, 1.43, -w + .24)); byaw = k.yawW()
with k.prop('boothglass'):
    for i in (1, 2, 3):
        with k.at(yaw=i * PI / 2):
            k.panel('glass', -.56, .4, .56, 2.22, .6)
            k.dec('sd_smudge', (0, 1.6, .603), 1.1, 1.1)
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
        with k.at(-iw, 0, L2 - .1, -PI / 2):
            k.fwall('lining', CL - .2, H0, 3.3, sorted([(L2 - .1 - b, L2 - .1 - a, WB, WT) for a, b in bays] + [(L2 - .1 - d - .7, L2 - .1 - d + .7, H0, WT + .05) for d in DOORS]), .08, 'black')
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
A('sleeper', AX + 1.1, 0, -13.2, PI / 2); A('alcove_out', WX + 1.2, 0, -13, -PI / 2)
A('talk_a', -1.6, 0, 28.6, 0.6); A('talk_b', -0.9, 0, 29.7, 0.6 + PI)
A('stand_neo', -2.6, 1.29, Z1 + 2.0, PI); A('stand_smith', -1.2, 0, 14, 0); A('duel_neo', -1.2, 0, 27, PI)
A('wall_a', WX + .45, 0, 16.5, PI / 2); A('wall_b', WX + .45, 0, CRZ, PI / 2); A('kiosk', WX + .6, 0, 10, PI / 2)
A('edge', EX - .8, 0, 3, -PI / 2); A('track', TX, TY, 3, PI); A('track_n', TX, TY, -30, 0)
A('stairs', -2.6, 0, Z1 - 1, 0); A('stairs_top', -2.6, RISE, TOP + 2.5, 0); A('exit', -0.6, RISE, TOP + 3.5, 0)
A('map', WX + 1.0, 0, 22.5, -PI / 2); A('vend', WX + 1.4, 0, -30.5, -PI / 2)
A('p_handset', hs[0], hs[1] - .13, hs[2], byaw); A('p_booth', BX, 0, BZ, byaw)

# ------------------------------------------------------------------ dressing
# The platform is fought over end to end, so only flat litter lies on it. Bulkier things sit on the
# track bed clear of the fight, in the far corners, or hang overhead.
with k.own(6780), k.sharp():
    for i in range(36): C.scrap(k, (k.r(WX + .2, EX - .6), 0, k.r(Z0 + 1, Z1 - 1)), k.r(.07, .13))
    for i in range(12): k.pick([C.can, C.cup, C.wad])(k, (k.pick([WX + k.r(.15, .4), PX + k.r(-.6, .6)]), 0, k.r(Z0 + 1, Z1 - 2)))
    for z in PZ: C.scrap(k, (PX + k.r(-.8, .8), 0, z + k.r(-.8, .8)), .1)
    for i in range(24):
        z = k.r(Z0, Z1); x = k.pick([k.r(EX, TX - 1.3), k.r(TX + 1.8, FX - .3)])
        if abs(z - 3) < 6: continue
        k.pick([C.can, C.bottle, C.cup, C.wad, C.scrap])(k, (x, TY, z))
    for z in (-34, -22, 16, 28): P.put('bag', (FX - .5, TY, z), k.r(0, 6), 1.1)
    for z in (-28, 22): C.debris(k, (FX - 1.0, TY, z), 0)
    C.drum(k, (FX - .5, TY, -38), 0)
    for i in range(8): k.fdec(k.pick(['sd_damp0', 'puddle', 'litter']), k.r(TX + 1.9, FX - .6), TY + .005, k.r(Z0, Z1), 1.2)
    P.put('box', (WX + .4, 0, Z0 + .5), .7, 1.3); P.put('box', (WX + .4, .44, Z0 + .5), 1.1, 1.1); P.put('bag', (WX + 1.0, 0, Z0 + .4), 2)
    P.put('util', (EX - .5, 0, Z1 - .35), PI); P.put('bag', (EX - 1.2, 0, Z1 - .4), 4, .9)
    C.newsbundle(k, (WX + .3, 0, KIO[1] + .5), PI / 2); C.litter(k, (WX + .6, 0, ALC[1] + 1.4), 4, .3); C.litter(k, (WX + .5, 0, -31.6), 4, .3)
    with k.face(*west):
        for z in (-25.9, -1.9, 20.6): k.span('housing', U(z) - .18, 1.3, 0, U(z) + .18, 1.85, .1, -1, skip='z'); k.cyl('housing', (U(z), 1.85, .05), (U(z), GY, .05), .02, n=4, caps=False)
        for z in (-19.0, 34): C.flyers(k, U(z), 1.7, 2)
    for i in range(5): k.dec(k.pick(['sd_rust0', 'sd_soot0', 'sd_damp1']), (SX0 + .005, 3 + i * 1.1, Z1 + 1.5 + i * 1.9), 1.2, 2.0, PI / 2); k.dec(k.pick(['sd_rust1', 'sd_damp0']), (1.995, 3.2 + i * 1.1, Z1 + 2 + i * 1.9), 1.2, 2.0, -PI / 2)
    k.dec('sd_tags2', (SX0 + .01, 5.3, Z1 + 6), 1.8, yaw=PI / 2)

# finer dressing for desktop
with k.own(6790), k.rich(), k.sharp():
    for i in range(50): C.scrap(k, (k.r(WX + .2, EX - .6), 0, k.r(Z0 + 1, Z1 - 1)), k.r(.05, .1))
    for z in PZ:
        C.chips(k, (PX - .5, 0, z + .5), 6, .4, 'grey', .03); C.litter(k, (PX + .6, 0, z - .3), 2, .3)
    for i in range(30): C.chips(k, (k.r(TX + 1.0, TX + 1.3) if i % 2 else k.r(EX, EX + .6), TY, k.r(Z0, Z1)), 5, .4, 'grey', .05)
    for s in (-.72, .72):
        for i in range(0, 110, 2):
            z = Z0 + .5 + i * .7
            for e in (-.1, .1): k.box('iron', (TX + s + e, TY + .135, z), (.05, .03, .1), -1, skip='y')
    with k.at(GX + .02, 0, Z1, PI / 2): C.cables(k, Z1 - Z0, GY + .24, 2, 6.0)
    for i in range(10): k.dangle((k.r(-3, 1.5), H - .3, k.r(Z0, Z1)), k.r(.4, 1.0))


def grime(V, N):
    """Soot gathers toward the roof and damp at the foot of walls. No light is painted in."""
    y = V[:, 1]; up = np.clip((y - 2.6) / 2.4, 0, 1) * (V[:, 2] < Z1 + .5)
    low = np.clip(1 - y / .8, 0, 1) * (np.abs(N[:, 1]) < .5) * (y > -.1)
    n = .5 + .5 * noise3(V * .35, 4)
    v = (1 - .4 * up) * (1 - .25 * low) * (.88 + .12 * n)
    return np.c_[v, v, v * .97]


k.standins({'static': dict(wide=.3, long=3)}, skip=('signs', 'decal', 'ssign', 'sdec', 'scan_subway'), ground=.1)
if 'noao' in ARGS: k.done()
else: k.done(ao=k.bake(('static', 'hide_crater', 'rich'), 1.5, 0.55, 12, tint=grime, occl=('static', 'hide_crater')), pbits=16)
