# Spacecraft. Forward is -z, up is +y.
import math
from kit import *

AX = (90, 0, 0)  # lathe +y -> +z

def nozzle(m, r, L, pos, rot=AX, glow=True):
    with m.at(pos=pos, rot=rot):
        prof = [(r * .35, 0), (r * .3, L * .15), (r * .55, L * .4), (r * .85, L * .75), (r, L)]
        m.lathe(prof, 'dsteel', n=24, cap=False)
        m.lathe([(a * .94, b) for a, b in prof[::-1]], 'black', n=24, cap=False)
        for t in (.4, .6, .8): m.torus(r * (.55 + (t - .4) * 1.0) * 1.01, r * .03, (0, L * t, 0), 'steel', n=24, k=4)
        m.cyl(r * .45, L * .2, (0, -L * .05, 0), 'steel', n=16)
        if glow: m.cyl(r * .4, .02 * L + .01, (0, L * .3, 0), 'engine', n=16, bevel=0)

def dish(m, r, pos, rot=(0, 0, 0), mat='white'):
    with m.at(pos=pos, rot=rot):
        prof = [(r * i / 6, r * .35 * (i / 6) ** 2) for i in range(7)]
        m.lathe(prof + [(a, b - r * .03) for a, b in prof[::-1]], mat, n=28, cap=False)
        for i in range(3):
            a = i * 2.094; m.rod((r * .8 * math.cos(a), r * .22, r * .8 * math.sin(a)), (0, r * .7, 0), r * .012, 'dgrey', 5)
        m.cyl(r * .06, r * .12, (0, r * .7, 0), 'dgrey', n=8)
        m.cyl(r * .12, r * .3, (0, -r * .12, 0), 'grey', n=10)

def truss(m, z0, z1, w, bays, r=.12, mat='alu'):
    c = [(w, w), (-w, w), (-w, -w), (w, -w)]
    for x, y in c: m.rod((x, y, z0), (x, y, z1), r, mat, 6)
    for i in range(bays + 1):
        z = z0 + (z1 - z0) * i / bays
        for j in range(4):
            (x0, y0), (x1, y1) = c[j], c[(j + 1) % 4]
            m.rod((x0, y0, z), (x1, y1, z), r * .7, mat, 5)
            if i < bays:
                z2 = z0 + (z1 - z0) * (i + 1) / bays
                m.rod((x0, y0, z), (x1, y1, z2), r * .5, mat, 4)

def rcs(m, pos, s=1):
    with m.at(pos=pos, scale=s):
        m.box((.5, .5, .5), mat='dgrey')
        for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
            m.rod((d[0] * .25, d[1] * .25, 0), (d[0] * .45, d[1] * .45, 0), .06, 'dsteel', 6, .11)

def endeavour():
    """Solar Survey research vessel, about 110 m long."""
    m = Model('endeavour', ao=6)
    # command hull
    secs = [(-56, 1.2, 1.0, 0), (-54, 3.2, 2.4, 0), (-50, 5.2, 3.8, .2), (-44, 6.4, 4.6, .3), (-34, 7, 5.2, .3), (-24, 7, 5.4, .2), (-20, 6, 5, 0)]
    m.loft([superellipse(w, h, 24, 3.2, z, 0, cy) for z, w, h, cy in secs], 'white', smooth=50)
    m.loft([superellipse(w * 1.012, h * 1.012, 24, 3.2, z, 0, cy) for z, w, h, cy in [(-40, 6.64, 4.84, .3), (-38.5, 6.73, 4.93, .3)]], 'orange', cap=False)
    m.loft([superellipse(w * 1.012, h * 1.012, 24, 3.2, z, 0, cy) for z, w, h, cy in [(-37.8, 6.77, 4.97, .3), (-37.4, 6.8, 5.0, .3)]], 'dgrey', cap=False)
    # bridge glazing
    for i in range(-3, 4):
        a = i * 16
        with m.at(pos=(0, .6, -49.2), rot=(0, 0, a)):
            m.box((1.05, .5, 2.6), (0, 3.75, 0), 'glass', rot=(-17, 0, 0), bevel=.05)
    m.box((5, 1.6, 9), (0, 5.4, -31), 'offwhite', taper=(.8, .85), bevel=.2)
    m.box((3.6, .5, .3), (0, 5.6, -35.3), 'glass', rot=(20, 0, 0))
    for sx in (-1, 1):
        m.box((1.2, 3.2, 16), (sx * 6.9, -.2, -31), 'offwhite', bevel=.3)
        for k in range(7): m.box((.2, .5, 1.1), (sx * 7.5, .4, -37 + k * 2), 'lamp' if k % 3 else 'glass', bevel=0)
        m.box((.3, .25, 14), (sx * 7.52, -.9, -31), 'dgrey', bevel=0)
        m.greeble((sx * 3.6, 4.75, -30), 1.6, 12, 14, .5, smin=.3, smax=1.1, rot=(0, 0, -sx * 14))
        rcs(m, (sx * 5.6, 1.5, -47), 1.6)
    m.box((6, 1.5, 14), (0, -5.2, -32), 'grey', taper=(1.1, 1.05), bevel=.3)
    m.cyl(1.6, 1.2, (0, -6.3, -30), 'dgrey'); m.cyl(1.1, .3, (0, -7, -30), 'steel')
    m.mark('airlock', (0, -7.4, -30))
    for k in range(4): m.box((.3, .2, .3), (-1.5 + k, -6, -38), 'lampc', bevel=0)
    m.rod((1.5, 6, -29), (1.5, 11, -27), .08, 'dgrey'); m.rod((-1.2, 6, -32), (-1.2, 9, -32), .06, 'dgrey')
    m.ball(.2, (1.5, 11, -27), 'lampr', n=8)
    # forward collar and hab ring
    m.lathe([(5, -20), (5.5, -19), (5.5, -14), (4, -12)], 'grey', rot=AX, n=32)
    m.part('ring', (0, 0, -6))
    with m.at(pos=(0, 0, -6), rot=AX):
        m.lathe([(13, -2.2), (16.5, -2.6), (17.2, -1.8), (17.2, 1.8), (16.5, 2.6), (13, 2.2), (12.6, 1.5), (12.6, -1.5), (13, -2.2)], 'white', n=64, cap=False)
        for i in range(24):
            a = i * 15
            with m.at(rot=(0, a, 0)):
                m.box((.4, 4.0, .5), (17.2, 0, 0), 'grey', bevel=0)
                m.box((.8, .1, 1.6), (15, 2.55, 1.9), 'lamp' if i % 4 else 'dgrey', bevel=0)
                m.box((.8, .1, 1.6), (15, -2.55, 1.9), 'lamp' if i % 3 else 'dgrey', bevel=0)
        for i in range(3):
            with m.at(rot=(0, i * 120, 0)):
                m.cyl(1.1, 10, (8.5, 0, 0), 'offwhite', rot=(0, 0, 90), n=12)
                m.rod((4, 1.6, 0), (13, 1.6, 0), .15, 'alu'); m.rod((4, -1.6, 0), (13, -1.6, 0), .15, 'alu')
                m.box((2, 6, 5), (15.2, 0, 0), 'offwhite', bevel=.3)
                m.rod((16, 0, 0), (21, 0, 0), .15, 'dgrey', 5, .05); m.cyl(.8, 1.2, (16.6, 0, 1.5), 'grey', rot=(0, 0, 90), n=10)
            with m.at(rot=(0, i * 120 + 60, 0)):
                m.box((1.2, 3, 4), (17.6, 0, 0), 'grey', bevel=.2); m.greeble((18.2, 0, 0), 2.5, 3.5, 6, .6, smin=.4, smax=1, rot=(0, 0, -90))
        m.cyl(4.2, 5, (0, 0, 0), 'grey', n=32)
    m.part('body')
    # spine and tanks
    truss(m, -12, 30, 2.2, 10, .18)
    m.cyl(1.4, 44, (0, 0, 9), 'dgrey', rot=AX, n=12)
    for i in range(4):
        with m.at(rot=(0, 0, 45 + i * 90)):
            for z in (6, 17):
                m.ball(4.6, (6.6, 0, z), 'white' if z == 6 else 'foil', n=24)
                m.torus(4.62, .12, (6.6, 0, z), 'dgrey', rot=AX, n=32, k=4)
                m.rod((2, 0, z), (3, 0, z), .6, 'grey')
            m.tube([(3, 0, 2), (3.2, .8, 11), (3, 0, 24)], .2, 'copper')
    dish(m, 4.5, (0, 4, 0.5), (-30, 0, 0)); m.rod((0, 2, 0), (0, 4, .5), .3, 'grey')
    # radiators
    for sx in (-1, 1):
        with m.at(pos=(sx * 3, 0, 27), rot=(0, 0, 0)):
            m.rod((0, 0, -4), (sx * 20, 0, -4), .25, 'alu'); m.rod((0, 0, 4), (sx * 20, 0, 4), .25, 'alu')
            for k in range(5):
                m.box((3.1, .12, 7.6), (sx * (4 + k * 3.4), 0, 0), 'offwhite', bevel=0)
                m.box((.15, .2, 7.6), (sx * (4 + k * 3.4), 0, 0), 'grey', bevel=0)
    # engineering
    m.lathe([(3, 30), (7.5, 33), (8, 35), (8, 41), (7, 43)], 'offwhite', rot=AX, n=32)
    m.lathe([(8.05, 36), (8.05, 37.2)], 'orange', rot=AX, n=32, cap=False)
    for i in range(12):
        with m.at(rot=(0, 0, i * 30)): m.box((.8, 1.2, 5), (8.1, 0, 38.5), 'grey', bevel=.1)
    m.cyl(9.5, .5, (0, 0, 43.5), 'dsteel', rot=AX, n=40)
    for i in range(3):
        a = math.radians(90 + i * 120); x, y = 4.3 * math.cos(a), 4.3 * math.sin(a)
        nozzle(m, 3.4, 10, (x, y, 45)); m.mark(f'eng{i}', (x, y, 55))
    for sx in (-1, 1): rcs(m, (sx * 9, 0, 40), 1.8)
    # ventral docking cradle
    for z in (-40, -26, 38):
        for sx in (-1, 1):
            m.rod((sx * 3, -4, z), (sx * 5.5, -18.5, z), .35, 'alu', 8); m.rod((sx * 1, -4.5, z + 3), (sx * 5.5, -18.5, z), .2, 'grey', 6)
            m.rod((sx * 3, -4, z), (sx * 4.2, -11, z), .6, 'white', 8)
            m.cyl(1.6, .6, (sx * 5.5, -18.8, z), 'dgrey', n=16, r2=1.1)
    # hull strakes and equipment bays
    for sx in (-1, 1):
        m.tube([(sx * 3.3, 1.2, -53.5), (sx * 5.3, 1.6, -50), (sx * 6.5, 2.0, -44), (sx * 7.05, 2.2, -34), (sx * 7.05, 2.2, -24)], .12, 'grey', 6)
        m.box((2.4, 2.6, 7), (sx * 5.2, -3.6, -25), 'grey', bevel=.4)
        m.greeble((sx * 6.4, -3.6, -25), 2.2, 6, 10, .4, smin=.3, smax=.9, rot=(0, 0, -sx * 90))
        m.cyl(.9, 6, (sx * 4.5, 4.2, -24), 'white', rot=AX, n=12)
        m.box((.4, .4, .4), (sx * 7.6, 1.2, -38.5), 'lampr' if sx < 0 else 'lampg', bevel=0)
    for k in range(6): m.box((9 - k * .2, .15, .25), (0, 5.55 - abs(k - 3) * .02, -36 + k * 2.2), 'grey', bevel=0)
    m.greeble((0, -5.95, -34), 5, 8, 16, .6, smin=.4, smax=1.2, rot=(180, 0, 0))
    m.greeble((0, 2.3, 24), 3.5, 8, 18, 1.2, smin=.5, smax=1.5)
    m.box((4, 3, 6), (0, -3.6, 25), 'foil', bevel=.3)
    # aerials, sensor blisters, handrails and plumbing along the outline
    m.mast((0, 6.2, -33), 5, .1, 'grey', 2); m.mast((-1.6, 6.2, -28), 3.5, .08, 'grey', 1, 'lampg')
    m.fins((0, 6.2, -30.5), 2.4, 2.5, .5, 6, 'grey')
    for sx in (-1, 1):
        m.ball(1.1, (sx * 4.2, 3.9, -42), 'offwhite', (1, .7, 1.4), 12)
        m.tube([(sx * 7.7, 1.6, -38), (sx * 7.9, 1.7, -37), (sx * 7.9, 1.7, -25), (sx * 7.6, 1.6, -24)], .06, 'yellow', 4)
        m.rod((sx * 6.5, -1.5, -44), (sx * 11, -3, -46), .08, 'dgrey', 5, .03); m.ball(.25, (sx * 11, -3, -46), 'white', n=8)
        m.tube(curve([(sx * 5.5, 1, -20), (sx * 6.2, 1.5, -16), (sx * 3, 1.5, -11), (sx * 2.6, 1.2, 0), (sx * 2.6, 1.2, 28), (sx * 5, 2, 32)], 4), .22, 'alu', 6)
        m.greeble((sx * 2.3, 0, 12), 3.5, 14, 14, 1.0, smin=.5, smax=1.4, rot=(0, 0, -sx * 90))
        dish(m, 1.6, (sx * 8.5, 5, 36), (0, 0, -sx * 60))
        for z in (23, 31): m.rod((sx * 23, 0, z), (sx * 23, 1.5, z), .1, 'dgrey', 4)
    for i in range(6):
        with m.at(rot=(0, 0, 15 + i * 60)):
            m.cyl(.7, 4, (8.6, 0, 38), 'white', rot=AX, n=10); m.rod((8, 0, 34), (11.5, 0, 35), .12, 'grey', 5, .05)
    m.bolts((0, 0, -19), 5.5, 16, .25, 'steel', rot=(90, 0, 0))
    for z in (-17, -15): m.torus(5.55, .15, (0, 0, z), 'dgrey', rot=AX, n=32, k=4)
    m.mark('foot', (0, -19.1, 0))
    return m

def sita():
    m = Model('sita', ao=.8)
    m.prism([(1.1 * math.cos(i * math.pi / 5), 1.1 * math.sin(i * math.pi / 5)) for i in range(10)], .6, 'foil', (0, 0, -.3), AX, bevel=.03)
    dish(m, 1.9, (0, 0, -.45), (-90, 0, 0))
    m.rod((1, 0, 0), (6, 0, .5), .04, 'dgrey', 5)
    for k in range(3): m.cyl(.22, .5, (4 + k * .7, 0, .35 + k * .06), 'dgrey', rot=(0, 0, 90), n=10)
    m.rod((-1, 0, 0), (-3.5, 0, 0), .05, 'alu', 5)
    m.box((.8, .5, .5), (-3.7, 0, 0), 'gold'); m.cyl(.25, 1.2, (-3.7, 0, -.6), 'white', rot=AX, n=12); m.cyl(.2, .05, (-3.7, 0, -1.21), 'glass', rot=AX, n=12)
    m.rod((0, -.8, 0), (0, -8, 1), .02, 'dgrey', 4)
    m.ball(.6, (0, 0, .8), 'white', n=16)
    nozzle(m, .5, 1.0, (0, 0, 1.4))
    for i in range(6):
        a = i * math.pi / 3; m.cyl(.18, .5, (1.3 * math.cos(a), 1.3 * math.sin(a), .2), 'orange', rot=AX, n=8)
    m.mark('eng0', (0, 0, 2.4))
    m.mast((0, 1, .1), 1.6, .02, 'dgrey', 2); m.greeble((0, 0, .3), 1.2, 1.2, 10, .15, smin=.1, smax=.3, rot=(90, 0, 0))
    for k in range(8): m.rod((1.2 + k * .35, -.08, .02 + k * .035), (1.55 + k * .35, .08, .05 + k * .035), .012, 'alu', 3)
    return m

def pod():
    m = Model('pod', ao=.2)
    m.cyl(.25, .6, mat='white', rot=AX, n=12); m.cyl(.18, .1, (0, 0, -.33), 'glass', rot=AX, n=12); m.cyl(.27, .1, (0, 0, .1), 'orange', rot=AX, n=12)
    m.ball(.05, (0, .27, .2), 'lampg', n=6)
    return m

def scooter():
    m = Model('scooter', ao=.5)
    for sx in (-1, 1):
        m.tube([(sx * .45, -.3, -1.3), (sx * .5, -.35, 0), (sx * .45, -.3, 1.2)], .04, 'alu')
        m.tube([(sx * .45, -.3, -1.3), (sx * .35, .25, -1.0), (sx * .4, .1, .9), (sx * .45, -.3, 1.2)], .035, 'alu')
        for z in (-.6, .2, .8): m.rod((sx * .48, -.33, z), (sx * .39, .17, z), .025, 'alu', 5)
        m.cyl(.2, 1.3, (sx * .72, -.1, .3), 'white', rot=AX, n=14); m.ball(.2, (sx * .72, -.1, -.35), 'white', n=12); m.ball(.2, (sx * .72, -.1, .95), 'white', n=12)
        m.cyl(.21, .12, (sx * .72, -.1, .1), 'orange', rot=AX, n=14)
        nozzle(m, .16, .4, (sx * .3, -.1, 1.3)); m.mark('eng0' if sx < 0 else 'eng1', (sx * .3, -.1, 1.7))
        m.rod((sx * .4, -.1, -1.2), (sx * .4, -.1, -1.7), .05, 'steel'); m.box((.25, .25, .12), (sx * .4, -.1, -1.75), 'rubber')
        rcs(m, (sx * .55, .25, -1.0), .3)
        m.rod((sx * .3, 0, -.3), (sx * .3, .35, -.45), .02, 'dgrey'); m.ball(.04, (sx * .3, .37, -.46), 'black', n=8)
    for z in (-1.3, -.6, .2, 1.2): m.rod((-.46, -.32, z), (.46, -.32, z), .03, 'alu', 5)
    m.box((.5, .08, .5), (0, -.05, .1), 'dgrey'); m.box((.5, .7, .08), (0, .3, .4), 'dgrey', rot=(10, 0, 0))
    m.box((.6, .5, .5), (0, -.05, .95), 'foil'); m.box((.5, .25, .2), (0, .3, -.95), 'grey', rot=(-20, 0, 0)); m.box((.36, .14, .02), (0, .33, -.84), 'screen', rot=(-20, 0, 0), bevel=0)
    m.box((.7, .03, .4), (0, -.3, -.6), 'dgrey', bevel=0)
    m.mark('seat', (0, 0, .1))
    m.mast((.25, .2, 1.1), .9, .01, 'dgrey', 1, 'lampr'); m.fins((-.15, .2, .95), .25, .3, .05, 5)
    for sx in (-1, 1):
        m.tube(curve([(sx * .7, .1, .6), (sx * .5, .15, .9), (sx * .3, -.05, 1.25)], 4), .02, 'copper', 5)
        for z in (-.1, .7): m.torus(.205, .015, (sx * .72, -.1, z), 'dgrey', rot=AX, n=14, k=4)
        m.cyl(.06, .1, (sx * .3, .3, -1.05), 'lampc', rot=AX, n=8)
    return m

def missile():
    """Carrier along z; the warhead cylinder lies crosswise along x at the front."""
    m = Model('missile', ao=2)
    # warhead
    with m.at(pos=(0, 0, -6), rot=(0, 0, 90)):
        m.lathe([(0, -5), (.9, -4.95), (1.35, -4.7), (1.5, -4.3), (1.5, 4.3), (1.35, 4.7), (.9, 4.95), (0, 5)], 'dgrey', n=40)
        for y in (-3.5, -1.2, 1.2, 3.5): m.cyl(1.53, .18, (0, y, 0), 'steel', n=40)
        m.cyl(1.515, .5, (0, 0, 0), 'yellow', n=40, bevel=0)
        for y in (-2.4, 2.4): m.cyl(1.51, .08, (0, y, 0), 'red', n=40, bevel=0)
    # lattice of I-beams
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.beam((sx * 2.6, sy * 1.0, -5), (sx * 1.0, sy * 1.0, -1.5), .18, .25, 'steel')
            m.beam((sx * 2.6, sy * 1.0, -5), (sx * .8, -sy * .9, -2.2), .12, .16, 'grey')
        m.beam((sx * 2.6, -1.3, -4.9), (sx * 2.6, 1.3, -4.9), .2, .3, 'steel')
        m.beam((sx * .6, -1.2, -4.6), (sx * .6, 1.2, -4.6), .2, .3, 'steel')
        # cable bundles
        for k in range(4):
            o = (k - 1.5) * .07
            m.tube(curve([(sx * 4.6, .6 + o, -6), (sx * 4.2, 1.55 + o * .3, -5.8 + o), (sx * 2.8, 1.6, -5.6 + o), (sx * 2.0, 1.25, -4.2 + o), (sx * 1.1, 1.1, -2.4 + o), (sx * .8, .9, -1.4)], 5), .035, 'black' if k % 2 else 'copper', 6)
        m.mark('cable1' if sx < 0 else 'cable2', (sx * 2.0, 1.3, -4.2))
    # carrier body
    m.lathe([(1.2, -1.8), (1.6, -1.2), (1.6, 6), (1.3, 7)], 'offwhite', rot=AX, n=8, smooth=10)
    m.lathe([(1.63, 0), (1.63, 2.5)], 'foil', rot=AX, n=8, smooth=10, cap=False)
    m.lathe([(1.63, 4), (1.63, 4.3)], 'dgrey', rot=AX, n=8, smooth=10, cap=False)
    for i in range(4):
        with m.at(rot=(0, 0, 45 + 90 * i)):
            m.box((.3, .8, 3), (1.6, 0, 3.5), 'grey'); rcs(m, (1.9, 0, 6), .8); rcs(m, (1.9, 0, -.8), .6)
            m.rod((1.5, 0, 5), (3.2, 0, 5.6), .03, 'dgrey', 4); m.ball(.08, (3.2, 0, 5.6), 'white', n=6)
    m.mark('rcs', (1.35, 1.35, 6))
    m.greeble((-1.48, 0, 3.2), 1.0, 1.4, 10, .15, smin=.1, smax=.35, rot=(0, 0, 90)); m.greeble((0, 1.48, 5), 1.0, 1.4, 8, .2, smin=.1, smax=.4)
    m.greeble((1.48, -.2, -.6), .8, .8, 6, .12, smin=.1, smax=.3, rot=(0, 0, -90))
    for i in range(3): m.tube([(-.3 + i * .3, -1.5, -1), (-.3 + i * .3, -1.56, 2), (-.3 + i * .3, -1.5, 6)], .04, 'copper' if i == 1 else 'dsteel', 5)
    for z in (-1.2, 6): m.torus(1.62, .05, (0, 0, z), 'steel', rot=AX, n=8, k=4)
    for z, d in ((-1.5, -1), (6.8, 1)):
        m.box((.5, .5, .6), (0, -1.8, z), 'dgrey'); m.cyl(.18, .2, (0, -1.8, z + d * .35), 'glass', rot=AX, n=12)
    m.mark('cam0', (0, -1.8, -1.9)); m.mark('cam1', (0, -1.8, 7.2))
    m.box((.05, .5, .8), (1.52, .3, 3.2), 'brass', bevel=0); m.mark('plate', (1.7, .3, 3.2))
    # radiators / sunshield
    m.box((7, .1, 5), (0, -2.6, 3), 'gold', bevel=0)
    for sx in (-1, 1): m.rod((sx * 1, -1.2, 2), (sx * 2.5, -2.6, 2), .06); m.rod((sx * 1, -1.2, 4.5), (sx * 2.5, -2.6, 4.5), .06)
    nozzle(m, 1.3, 3, (0, 0, 7.2)); m.mark('eng0', (0, 0, 10.2))
    m.rod((0, 1.5, 3), (0, 4, 3), .12, 'alu'); m.rod((.5, 1.4, 3.5), (0, 3.5, 3), .05, 'alu')
    m.tube([(0.15, 1.5, 3.1), (.15, 3, 3.1), (.1, 4, 3.05)], .05, 'black', 6)
    m.mark('feed', (0, 3.6, 3.1)); m.mark('grapple', (0, 1.8, -3))
    m.part('dish', (0, 4, 3))
    dish(m, 2.6, (0, 4.3, 3), (25, 0, 0))
    m.mark('dish', (0, 5, 3.5))
    return m

def pillbox():
    """Ten metres across. The wheel faces +z; the hatch opens beside it."""
    m = Model('pillbox', ao=2.5)
    m.lathe([(5, .6), (5, 1.4), (5, 2.2), (5, 3.0)], 'rama', n=60, arc=300, a0=120, cap=False)
    m.lathe([(6.2, -.3), (5.8, 0), (5.4, .12), (5.15, .32), (5, .6), (0, .6)], 'rama', n=72, cap=False)
    m.lathe([(0, 3.0), (5, 3.0), (4.95, 3.3), (4.8, 3.58), (4.5, 3.8), (4.0, 3.95), (3.2, 4.02), (1.6, 4.05), (0, 4.05)], 'rama', n=72, cap=False, smooth=60)
    m.lathe([(3.2, 3.0), (3.2, .6)], 'ramad', n=12, arc=60, a0=60, cap=False)
    for a in (60, 120):
        c, s_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        with m.at(rot=(0, -a, 0)): m.box((1.8, 2.4, .05), (4.1, 1.8, 0), 'rama2', bevel=0)
    m.torus(5.0, .04, (0, 3.0, 0), 'rama2', n=64, k=4, arc=300, a0=120)
    m.torus(2.5, .05, (0, 4.03, 0), 'rama2', n=48, k=4)
    # wheel housing at angle 135 deg
    a = math.radians(135); c, s_ = math.cos(a), math.sin(a)
    W_ = T(5 * c, 1.7, 5 * s_) @ R(0, 90 - 135, 0)
    with m.at(W_):
        m.cyl(.95, .12, (0, 0, 0), 'rama2', rot=AX, n=40)
        m.cyl(.85, .14, (0, 0, .005), 'ramad', rot=AX, n=40)
        for i in range(6):
            with m.at(rot=(0, 0, i * 60)): m.box((.16, .5, .16), (0, .5, .01), 'black', bevel=0); m.ball(.12, (0, .74, .02), 'black', (1, 1, .7), 10)
        m.mark('wheel', (0, 0, .3))
    m.mark('hatch', (0, 1.8, 5.2))
    piv = W_ @ Vector((0, 0, .05))
    m.part('wheel', tuple(piv))
    with m.at(W_ @ T(0, 0, .05)):
        m.cyl(.16, .2, mat='rama3', rot=AX, n=20); m.cyl(.06, .6, (0, 0, -.3), 'rama2', rot=AX, n=10)
        for i in range(6):
            with m.at(rot=(0, 0, i * 60)):
                m.rod((0, .1, 0), (0, .68, 0), .045, 'rama3', 10); m.ball(.075, (0, .7, 0), 'rama3', n=10)
    m.part('hatch', (0, 0, 0))
    m.lathe([(4.8, .61), (5, .61), (5, 2.99), (4.8, 2.99), (4.8, .61)], 'rama', n=12, arc=60, a0=60, cap=False)
    return m

def asteroid():
    m = Model('asteroid', ao=.6)
    M('ast', '#6d625a', .95, 0, 0, 11)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
    g = random.Random(4); cr = [(Vector((g.gauss(0, 1), g.gauss(0, 1), g.gauss(0, 1))).normalized(), g.uniform(.15, .5)) for _ in range(14)]
    for v in bm.verts:
        d = v.co.normalized(); k = 1 + .22 * noise.fractal(d * .9, .8, 2.1, 6)
        for c, r in cr:
            q = (d - c).length / r
            if q < 1: k -= r * .35 * (1 - q * q)
            elif q < 1.4: k += r * .08 * (1 - abs(q - 1.15) / .25)
        v.co = Vector((d.x * 1.35, d.y * .85, d.z)) * k
    m.add(bm, 'ast', smooth=80)
    return m

ALL = [endeavour, sita, pod, scooter, missile, pillbox, asteroid]
