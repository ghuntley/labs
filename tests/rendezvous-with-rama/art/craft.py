# Vehicles and biots. Forward is -z.
import math
from kit import *
AX = (90, 0, 0)

def wing(m, sx, span=9.0, part='wing'):
    """Tapering dragonfly wing from the root at x=0.3 outward."""
    N = 14
    def st(t):
        x = sx * (0.3 + span * t)
        ch = 1.5 * (0.75 + 0.35 * math.sin(math.pi * min(1, t * 1.3))) * (1 - t ** 3 * .8)
        le = -0.55 + 0.5 * t * t; y = 0.55 + 0.5 * t * t
        return x, y, le, ch
    def foil(t, f):
        x, y, le, ch = st(t); return (x, y + ch * .09 * math.sin(math.pi * f) * (1 - .3 * f), le + ch * f)
    m.tube([foil(i / N, .25) for i in range(N + 1)], [.035 - .025 * i / N for i in range(N + 1)], 'carbon', 6)
    m.tube([foil(i / N, 0) for i in range(N + 1)], .012, 'carbon', 4)
    m.tube([foil(i / N, 1) for i in range(N + 1)], .008, 'carbon', 4)
    for i in range(N + 1): m.tube([foil(i / N, f / 5) for f in range(6)], .008, 'carbon', 3, cap=False)
    m.rod((sx * .1, -.35, -.2), foil(.45, .25), .005, 'steel', 3)
    m.rod((sx * .1, 1.5, -.2), foil(.5, .25), .005, 'steel', 3)
    m.loft([[foil(i / N, f / 6) for f in range(7)] for i in range(N + 1)], 'film', closed=False, cap=False, smooth=80)

def dragonfly():
    m = Model('dragonfly', ao=.4)
    m.tube(curve([(0, .1, -1.3), (0, -.3, -.6), (0, -.35, .3), (0, .2, 1.2), (0, .45, 3), (0, .5, 5)], 5), [.03] * 11 + [.03 - .015 * i / 15 for i in range(15)], 'carbon', 8)
    m.tube([(0, -.35, -.1), (0, .55, -.2), (0, 1.5, -.2)], .025, 'carbon', 6)
    m.tube([(0, .55, -.2), (0, .1, -1.3)], .02, 'carbon', 6); m.tube([(0, .55, -.2), (0, .25, 1.4)], .02, 'carbon', 6)
    m.rod((-.35, .55, -.2), (.35, .55, -.2), .03, 'carbon')
    # seat
    m.loft([[(-.2, .0 + .5 * t * t, -.35 + .7 * t), (0, -.05 + .5 * t * t, -.35 + .7 * t), (.2, .0 + .5 * t * t, -.35 + .7 * t)] for t in [i / 6 for i in range(7)]], 'cloth_o', closed=False, cap=False)
    m.loft([[(.2, -.01 + .5 * t * t, -.35 + .7 * t), (0, -.06 + .5 * t * t, -.35 + .7 * t), (-.2, -.01 + .5 * t * t, -.35 + .7 * t)] for t in [i / 6 for i in range(7)]], 'cloth_o', closed=False, cap=False)
    m.rod((0, -.3, -.5), (0, .15, -.45), .012, 'carbon'); m.ball(.03, (0, .16, -.45), 'red', n=8)
    m.rod((-.15, -.15, -.95), (.15, -.15, -.95), .02, 'steel')
    m.rod((0, -.15, -.95), (0, .1, -1.3), .015, 'steel')
    m.box((.12, .1, .16), (0, -.42, -.5), 'dgrey'); m.cyl(.04, .05, (0, -.48, -.5), 'glass', n=8)
    m.mark('seat', (0, 0, -.05)); m.mark('pedal', (0, -.15, -.95))
    m.part('wingL', (-.3, .55, -.2)); wing(m, -1)
    m.part('wingR', (.3, .55, -.2)); wing(m, 1)
    m.part('prop', (0, .1, -1.35))
    m.ball(.07, (0, .1, -1.35), 'carbon', (1, 1, 1.6), 10)
    for s_ in (1, -1):
        rings = []
        for i in range(9):
            t = i / 8; r = .08 + 1.5 * t; ch = .12 + .3 * math.sin(math.pi * min(.95, t * .9 + .05)); tw = math.radians(40 - 28 * t)
            rings.append([(s_ * (ch * (f - .4)) * math.cos(tw), .1 + s_ * r, -1.35 + ch * (f - .4) * math.sin(tw)) for f in (0, .5, 1)])
        m.tube([r_[1] for r_ in rings], .012, 'carbon', 4)
        m.loft(rings, 'film', closed=False, cap=False)
    m.part('tail', (0, .5, 5))
    for s_ in (1, -1):
        rings = [[(s_ * 1.6 * t, .5 + .5 * t, 4.7 + .3 * t + (.8 - .4 * t) * f) for f in (0, .5, 1)] for t in (0, .33, .66, 1)]
        m.tube([r_[0] for r_ in rings], .012, 'carbon', 4); m.tube([r_[2] for r_ in rings], .008, 'carbon', 3)
        for r_ in rings: m.tube(r_, .007, 'carbon', 3)
        m.loft(rings, 'film', closed=False, cap=False)
    return m

def drum(m, pos, rot=AX, mat='orange', r=.3, L=.9):
    with m.at(pos=pos, rot=rot):
        h = L / 2
        m.lathe([(r * .92, -h), (r, -h + .03), (r, -h * .4), (r * 1.04, -h * .35), (r, -h * .3), (r, h * .3), (r * 1.04, h * .35), (r, h * .4), (r, h - .03), (r * .92, h)], mat, n=18)

def raft():
    m = Model('raft', ao=.6)
    for sx in (-1, 1):
        for i, z in enumerate((-1.5, 0, 1.5)):
            drum(m, (sx * 1.0, 0, z), mat='orange' if i != 1 else 'white', r=.42, L=1.3)
            for d in (-.4, .4): m.torus(.44, .02, (sx * 1.0, 0, z + d), 'dgrey', rot=AX, n=18, k=4)
        m.rod((sx * 1.0, .48, -2.3), (sx * 1.0, .48, 2.3), .04, 'alu'); m.rod((sx * 1.45, .3, -2.2), (sx * 1.45, .3, 2.2), .03, 'alu')
        m.rod((sx * .55, .3, -2.2), (sx * .55, .3, 2.2), .03, 'alu')
        for z in (-2.2, -.75, .75, 2.2):
            m.tube([(sx * .55, .3, z), (sx * .6, .5, z), (sx * 1.4, .5, z), (sx * 1.45, .3, z)], .025, 'alu', 5)
        for z in (-1.8, 0, 1.8): m.rod((sx * 1.4, .5, z), (sx * 1.4, 1.2, z), .02, 'alu', 5)
        m.tube([(sx * 1.4, 1.2, -1.8), (sx * 1.4, 1.15, 0), (sx * 1.4, 1.2, 1.8)], .012, 'yellow', 4)
    for z in (-2.2, -.75, .75, 2.2): m.rod((-1.4, .52, z), (1.4, .52, z), .035, 'alu', 6)
    for i in range(9): m.box((.3, .04, 4.3), (-1.28 + i * .32, .57, 0), 'grey' if i % 2 else 'offwhite', bevel=0)
    for i, (x, z) in enumerate(((-.6, -1.2), (.6, -1.2), (-.6, .1), (.6, .1), (0, 1.3))):
        m.lathe([(.2, .6), (.24, .95), (.22, .95), (.18, .75), (0, .75)], 'blue' if i < 4 else 'dgrey', (x, 0, z), n=14)
        m.lathe([(.25, .9), (.27, 1.25)], 'blue' if i < 4 else 'dgrey', (x, 0, z), n=8, arc=160, a0=10, cap=False)
        m.lathe([(.26, 1.25), (.24, .9)], 'blue' if i < 4 else 'dgrey', (x, 0, z), n=8, arc=160, a0=10, cap=False)
        m.mark(f'seat{i}', (x, .8, z))
    # motor
    m.box((.5, .5, .6), (.8, .85, 1.7), 'dgrey'); m.cyl(.2, .6, (.8, 1.25, 1.7), 'steel', rot=AX, n=14)
    m.beam((.8, .8, 2.0), (.8, -.3, 2.5), .12, .2, 'dgrey'); m.cyl(.12, .4, (.8, -.35, 2.55), 'steel', rot=AX, n=10)
    m.rod((.6, 1.0, 1.6), (.25, 1.15, 1.2), .02, 'steel')
    for k in range(3): m.box((.5, .35, .35), (-.9, .77, 1.0 + k * .4), 'yellow' if k else 'grey')
    m.box((.6, .4, .5), (0, .8, -1.9), 'olive')
    m.rod((0, .6, -2.1), (0, 2.2, -2.1), .02, 'alu'); m.ball(.06, (0, 2.25, -2.1), 'lamp', n=8)
    m.torus(.2, .05, (-.9, .65, -1.9), 'canvas', n=14, k=5)
    m.fins((.8, 1.1, 1.7), .4, .4, .05, 5); m.tube(curve([(.6, .8, 1.9), (.2, .62, 2.0), (-.6, .62, 1.9)], 4), .02, 'rubber', 5)
    m.cyl(.12, .5, (.95, .72, -1.9), 'white', rot=AX, n=10); m.cyl(.125, .1, (.95, .72, -1.9), 'red', rot=AX, n=10)
    for sx in (-1, 1):
        for z in (-2.2, 2.2): m.box((.12, .05, .05), (sx * 1.3, .62, z), 'steel')
        m.tube([(sx * .25, .6, -2.16), (sx * .25, 1.02, -2.16), (sx * .25, 1.02, -1.64), (sx * .25, .6, -1.64)], .015, 'dgrey', 4)
    return m

def leg(m, name, pts, r0, r1, mat='chitin', parent=None):
    m.part(name, pts[0], parent)
    n = len(pts) - 1
    for i in range(n):
        a, b = r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n
        A, B = Vector(pts[i]), Vector(pts[i + 1]); L = (B - A).length
        m.lathe([(a * .7, 0), (a * 1.15, L * .2), (a * 1.05, L * .6), (b * .9, L)], mat, n=10, m=look(A, B), smooth=60)
        m.ball(a * 1.05, A, 'joint', n=10)

def crab():
    m = Model('crab', ao=.5); m.ground = 0
    m.stack.append(T(0, -.17, 0))
    # carapace
    rings = []
    for i in range(13):
        t = i / 12; z = -1.05 + 2.1 * t; w = .6 * math.sin(math.pi * (.06 + .88 * t)) ** .6; h = .24 * math.sin(math.pi * (.08 + .84 * t)) ** .7
        rings.append([(w * math.cos(a), .62 + (h if math.sin(a) > 0 else h * .6) * math.sin(a), z) for a in [2 * math.pi * k / 20 for k in range(20)]])
    m.loft(rings, 'chitin', smooth=70)
    for i in range(5):  # overlapping dorsal plates
        z = -.6 + i * .32; w = .58 - abs(i - 1.5) * .04
        rr = [[(w * s * math.cos(a), .64 + .27 * s * math.sin(a) + .01, z + dz) for a in [math.pi * k / 12 for k in range(13)]] for dz, s in ((-.2, .93), (.1, 1.04), (.16, 1.0))]
        m.loft(rr, 'chitin2' if i % 2 else 'chitin3', closed=False, cap=False, smooth=70)
    m.ball(.4, (0, .52, 0), 'joint', (1, .35, 2.1), 14)
    for sx in (-1, 1):
        m.ball(.13, (sx * .24, .7, -.88), 'chitin2', (1.1, .8, 1.3), 12)
        m.ball(.075, (sx * .25, .68, -1.0), 'eye', n=12)
        m.tube(curve([(sx * .1, .8, -.7), (sx * .3, .83, -.2), (sx * .25, .8, .6)], 4), .02, 'chitin3', 5)
    for sx in (-1, 1):  # spines along the rim of the shell and feelers
        for i in range(6):
            z = -.6 + i * .25; m.rod((sx * .55, .66, z), (sx * .72, .74, z + .08), .025, 'chitin3', 5, .003)
        m.tube(curve([(sx * .15, .8, -.85), (sx * .3, 1.05, -1.2), (sx * .5, 1.1, -1.6)], 4), [.012] * 3 + [.008] * 3 + [.004] * 3, 'joint', 4)
    for i in range(5): m.rod((0, .9, -.55 + i * .32), (0, 1.0, -.45 + i * .32), .03, 'chitin3', 5, .004)
    # tool cluster
    for i in range(7):
        a = (i - 3) * .09; L = .25 + .1 * ((i * 7) % 3)
        p0 = (a, .55, -.95); p1 = (a * 1.6, .45 - .03 * (i % 2), -.95 - L)
        m.rod(p0, p1, .018, 'steel', 6, .006)
        if i % 3 == 0: m.rod(p1, (p1[0] + .04, p1[1] - .05, p1[2] - .08), .01, 'steel', 4, .002)
    # manipulator row
    for i in range(8):
        sx = 1 if i % 2 else -1; z = -.5 + (i // 2) * .3
        m.tube(curve([(sx * .45, .7, z), (sx * .55, .9, z), (sx * .4, 1.0, z - .05)], 3), .015, 'joint', 5)
        m.ball(.03, (sx * .4, 1.0, z - .05), 'chitin3', n=6)
    m.mark('load', (0, .9, .1))
    m.stack.pop()
    for sx in (-1, 1):
        side = 'L' if sx < 0 else 'R'
        for i, z in enumerate((-.5, 0, .5)):
            dz = (i - 1) * .35
            leg(m, f'leg{side}{i}', [(sx * .45, .42, z), (sx * .85, .72, z + dz * .5), (sx * 1.12, .42, z + dz), (sx * 1.18, 0, z + dz * 1.2)], .1, .025)
        m.part(f'claw{side}', (sx * .3, .38, -.8)); m.stack.append(T(0, -.17, 0))
        m.tube([(sx * .3, .55, -.8), (sx * .6, .55, -1.15), (sx * .5, .6, -1.4)], [.08, .08, .09], 'chitin', 8)
        m.ball(.08, (sx * .6, .55, -1.15), 'joint', n=8)
        m.ball(.1, (sx * .5, .6, -1.45), 'chitin3', (1, .8, 1.5), 10)
        for d in (1, -1):
            m.tube(curve([(sx * .5, .6 + d * .04, -1.5), (sx * .45, .6 + d * .1, -1.75), (sx * .36, .6 + d * .02, -1.98)], 4), [.06 - .006 * k for k in range(9)], 'steel', 6, flat=.5)
        m.stack.pop()
    return m

def spider():
    m = Model('spider', ao=.3); m.ground = 0
    c = 1.55
    m.ball(.16, (0, c, 0), 'chitin2', n=20)
    for i in range(3):
        m.torus(.161, .008, (0, c, 0), 'joint', rot=(90, i * 60 + 30, 0), n=24, k=4)
        a = math.radians(i * 120); d = Vector((math.sin(a), 0, -math.cos(a)))
        p = Vector((0, c, 0)) + d * .14
        m.ball(.06, p, 'joint', n=10); m.ball(.045, p + d * .03, 'eye', n=10)
    for i in range(3):
        a = math.radians(i * 120 + 60); d = Vector((math.sin(a), 0, -math.cos(a)))
        o = Vector((0, c - .05, 0))
        leg(m, f'leg{i}', [tuple(o + d * .1), tuple(o + d * .55 + Vector((0, .35, 0))), tuple(o + d * .85 + Vector((0, -.5, 0))), (d.x * .8, 0, d.z * .8)], .025, .008, 'chitin')
        m.part(f'whip{i}', (d.x * .05, c - .14, d.z * .05))
        a2 = a + 1.0; e = Vector((math.sin(a2), 0, -math.cos(a2)))
        pts = [Vector((0, c - .14 - 1.2 * t, 0)) + e * (.05 + .35 * t * t + .05 * math.sin(t * 9)) for t in [k / 12 for k in range(13)]]
        m.tube(pts, [.012 * (1 - k / 14) for k in range(13)], 'chitin3', 4)
    return m

def starfish():
    m = Model('starfish', ao=1.5)
    m.lathe([(0, -.5), (1.2, -.45), (1.7, -.15), (1.7, .15), (1.2, .45), (0, .55)], 'chitin2', n=36, smooth=60)
    m.torus(1.7, .08, mat='chitin3', n=36, k=6)
    m.lathe([(.6, .4), (.55, .9), (.4, 1.15), (0, 1.25)], 'chitin', n=24, smooth=60)
    for i in range(3):
        a = i * 2.094; m.ball(.17, (.5 * math.cos(a), .85, .5 * math.sin(a)), 'eye' if i == 0 else 'eyed', n=12)
        b = a + 1.047; m.rod((.9 * math.cos(b), .4, .9 * math.sin(b)), (1.2 * math.cos(b), 1.3, 1.2 * math.sin(b)), .1, 'chitin3', 6, .01)
    for i in range(9):
        a = i * 40; m.part(f'arm{i}', (1.5 * math.cos(math.radians(a)), 0, -1.5 * math.sin(math.radians(a))))
        with m.at(rot=(0, a, 0)):
            segs = 2 if i in (2, 6) else 4
            for k in range(segs):
                x0 = 1.5 + k * 1.25; r = .32 - k * .06
                m.lathe([(r * .8, 0), (r, .15), (r * .85, 1.1), (r * .7, 1.2)], 'chitin' if k % 2 else 'chitin2', (x0, 0, 0), (0, 0, -90), n=12, smooth=60)
                m.ball(r * .8, (x0 + 1.22, 0, 0), 'joint', n=10)
                m.rod((x0 + .5, r * .8, 0), (x0 + .8, r * 1.8, 0), r * .25, 'chitin3', 5, .01)
            if segs == 4:
                for j in range(3):
                    b = j * 2.094; m.tube([(6.5, 0, 0), (6.9, .25 * math.cos(b), .25 * math.sin(b)), (7.3, .1 * math.cos(b), .1 * math.sin(b))], [.07, .05, .01], 'steel', 6)
    return m

def shark():
    m = Model('shark', ao=.5)
    for i in range(7):
        z = -.8 + i * .3; r = .38 - max(0, i - 2) * .06
        m.ball(r, (0, 0, z), 'chitin3' if i % 2 else 'chitin', (1, .7, .75), 14)
        m.rod((0, r * .6, z), (0, r * 1.3, z + .15), .05, 'chitin2', 5, .005)
    m.prism([(-.5, 1.6), (0, 1.1), (.5, 1.6), (0, 1.45)], .04, 'chitin3')
    for sx in (-1, 1):
        m.ball(.06, (sx * .18, .15, -1.05), 'eye', n=8)
        m.tube([(sx * .25, 0, -.8), (sx * .6, 0, -1.2), (sx * .5, 0, -1.5)], .07, 'chitin', 8)
        m.ball(.14, (sx * .5, 0, -1.6), 'chitin3', (1, .7, 1.6), 10)
        m.rod((sx * .45, 0, -1.75), (sx * .3, 0, -2.1), .06, 'steel', 6, .005); m.rod((sx * .58, 0, -1.75), (sx * .5, 0, -2.05), .05, 'steel', 6, .005)
        for k in range(3): m.tube([(sx * .3, -.1, -.4 + k * .25), (sx * .6, -.2, -.4 + k * .25), (sx * .7, -.4, -.3 + k * .25)], .025, 'joint', 4)
    return m

def dozer():
    m = Model('dozer', ao=2); m.ground = 0
    m.blob(3, (0, 3.2, 0), 'chitin3', (1, .75, 1.6), 3, .06, 1.2, 1)
    for i in range(6):
        k = math.sqrt(max(.1, 1 - ((-3 + i * 1.2) / 4.9) ** 2))
        m.tube([(3.05 * k * math.cos(t), 3.2 + 2.3 * k * math.sin(t), -3 + i * 1.2) for t in [math.pi * j / 12 for j in range(13)]], .3, 'chitin', 6)
    for i in range(5): m.rod((0, 5.2 - abs(i - 2) * .3, -2.4 + i * 1.2), (0, 6.4 - abs(i - 2) * .4, -1.8 + i * 1.2), .3, 'chitin2', 6, .03)
    m.loft([[(x, y, -6.2 + .12 * x * x * .5 + (y - 1.4) ** 2 * -.25 + o) for x, o in [(x, 0) for x in (-4, -2, 0, 2, 4)] + [(x, .4) for x in (4, 2, 0, -2, -4)]] for y in (.2, 1, 2, 3)], 'dsteel')
    for sx in (-1, 1):
        m.rod((sx * 2, 2.5, -3.5), (sx * 2.5, 1.8, -5.5), .4, 'chitin')
        m.ball(.3, (sx * 1.0, 4.0, -4.0), 'eye', n=10)
        for k in range(3): leg(m, f'leg{sx}{k}', [(sx * 2.2, 2.5, -2.5 + k * 2.5), (sx * 3.6, 2.2, -2.5 + k * 2.5), (sx * 3.8, 0, -2.6 + k * 2.5)], .7, .5)
    return m

def crane():
    m = Model('crane', ao=3); m.ground = 0
    m.ball(3, (0, 12, 0), 'chitin2', (1, .9, 1.7), 20)
    for i in range(3):
        a = i * 2.094 + .5; x, z = math.cos(a), math.sin(a)
        leg(m, f'leg{i}', [(x * 2, 11, z * 3), (x * 5, 7, z * 5), (x * 5.5, 0, z * 6)], .8, .35)
    m.part('body')
    for sx in (-1, 1):
        pts = curve([(sx * 1.2, 13, -3), (sx * 2, 20, -6), (sx * 3, 27, -7), (sx * 3.5, 30, -11)], 5)
        m.tube(pts, [1.1 - .7 * i / 15 for i in range(16)], 'chitin', 10)
        for i in range(1, 15, 2): m.ball(1.15 - .7 * i / 15, pts[i], 'joint', n=8)
        m.ball(.9, (sx * 3.5, 30, -11.5), 'chitin3', (1, .8, 1.5), 12); m.ball(.3, (sx * 3.5, 30.3, -12.8), 'eye', n=8)
        m.rod((sx * 3.5, 29.5, -12), (sx * 3.5, 22, -12), .05, 'steel', 4); m.ball(.5, (sx * 3.5, 22, -12), 'steel', n=8)
    return m

def cleaner():
    m = Model('cleaner', ao=4); m.ground = 0
    m.ball(8, (0, 7, 0), 'chitin', (1.2, .5, 1), 20)
    for i in range(6):
        a = i * 1.047; x, z = math.cos(a), math.sin(a)
        m.tube([(x * 7, 7, z * 6), (x * 13, 8, z * 11), (x * 15, 1, z * 13)], 1, 'chitin2', 8)
        m.cyl(4, 1.2, (x * 15, .6, z * 13), 'offwhite', n=16, r2=3)
    return m

def flower():
    m = Model('flower', ao=.15); g = m.rng
    stem = curve([(0, 0, 0), (.06, .3, .02), (-.05, .6, -.03), (.04, .9, .03), (0, 1.2, 0), (.02, 1.5, 0)], 6)
    m.tube(stem, [.014 - .006 * i / 30 for i in range(31)], 'stem', 6)
    for i in range(9):
        a = i * 2.4; y = .95 + i * .035; d = Vector((math.cos(a), .5 - i * .03, math.sin(a))).normalized()
        base = Vector((0, y, 0)); L = .28 - i * .012
        rib = [base + d * L * t + Vector((0, .06 * math.sin(t * 3) - .08 * t * t, 0)) for t in [k / 8 for k in range(9)]]
        m.tube(rib, .004, 'leaf', 3)
        side = d.cross(Vector((0, 1, 0))).normalized()
        for k in range(1, 9):
            for s_ in (-1, 1):
                p = rib[k]; l = .07 * math.sin(math.pi * (k / 9.5)) + .01; q = p + (side * s_ + d * .6).normalized() * l
                w = d * .008
                m.sheet([p - w, p + w, q], [(0, 1, 2)], 'leaf')
    m.part('bloom', (.02, 1.5, 0))
    for b in range(3):
        a = b * 2.094; c = Vector((.02 + .06 * math.cos(a), 1.56, .06 * math.sin(a))); ax = Vector((math.cos(a) * .7, 1, math.sin(a) * .7)).normalized()
        m.rod((.02, 1.48, 0), c, .007, 'stem', 5)
        u = ax.cross(Vector((1, 0, 0))).normalized(); v = ax.cross(u)
        for k in range(50):
            t = (k + .5) / 50; ph = k * 2.4; th = 1.3 * math.sqrt(t)
            d = (ax * math.cos(th) + (u * math.cos(ph) + v * math.sin(ph)) * math.sin(th)).normalized()
            L = .05 * g.uniform(.85, 1.1)
            m.lathe([(.002, 0), (.004, L * .7), (.0065, L)], ('petal1', 'petal2', 'petal3')[(k + b) % 3 if t > .3 else b], n=5, m=look(c, c + d), cap=False)
    return m

def harness():
    m = Model('harness', ao=0)
    H = 'holo'
    m.torus(.12, .03, (0, 1.1, 0), H, n=24, k=6)
    m.torus(.5, .025, (0, 2.1, 0), H, n=48, k=6); m.torus(.5, .012, (0, 2.2, 0), H, n=48, k=4)
    for i in range(3):
        with m.at(rot=(0, i * 120, 0)):
            m.tube(curve([(.12, 1.1, 0), (.2, 1.5, 0), (.38, 1.9, 0), (.5, 2.1, 0)], 5), [.03 - .001 * k for k in range(16)], H, 6)
            m.torus(.11, .02, (.62, 2.05, 0), H, rot=(0, 0, 70), n=20, k=5)
            m.tube(curve([(.12, 1.1, 0), (.35, .8, 0), (.45, .4, 0), (.5, .05, 0)], 4), .025, H, 6)
            m.torus(.09, .02, (.4, .6, 0), H, n=16, k=4)
            m.tube(curve([(.1, 1.15, .05), (.3, 1.6, .12), (.48, 2.1, .1)], 4), .01, H, 4)
            with m.at(rot=(0, 60, 0)):
                m.box((.08, .14, .2), (.52, 1.98, 0), H); m.box((.06, .1, .12), (.52, 2.0, .25), H)
                m.rod((.5, 2.1, -.2), (.3, 1.6, -.25), .015, H, 5); m.box((.05, .2, .05), (.3, 1.55, -.25), H)
            m.box((.1, .12, .16), (.3, 1.72, 0), H, rot=(0, 0, -30))
    return m

def relic(kind):
    def f():
        m = Model('relic' + str(kind), ao=0); H = 'holo'
        if kind == 0:  # tool
            m.rod((0, -.3, 0), (0, .15, 0), .03, H, 8)
            for i in range(3):
                with m.at(rot=(0, i * 120, 0)): m.tube(curve([(0, .15, 0), (.1, .25, 0), (.12, .38, 0), (.05, .45, 0)], 4), .018, H, 6); m.torus(.05, .012, (.07, -.1, 0), H, rot=AX, n=12, k=4)
        elif kind == 1:  # keyboard machine
            m.cyl(.3, .12, mat=H, n=3 * 8, r2=.26); m.ball(.1, (0, .1, 0), H, (1, .7, 1), 12)
            for i in range(3):
                with m.at(rot=(0, i * 120, 0)):
                    for k in range(9): m.box((.03, .03, .04), (.17 + (k // 5) * .05, .07, (k % 5 - 2) * .04), H, bevel=0)
        elif kind == 2:  # plates and knife
            m.lathe([(0, 0), (.18, 0), (.28, .05), (.27, .06), (.17, .015), (0, .015)], H, n=30, cap=False)
            m.lathe([(0, .1), (.08, .1), (.13, .25), (.12, .25), (.07, .11), (0, .11)], H, (0, .02, 0), n=24, cap=False)
            m.box((.03, .01, .4), (.36, .02, 0), H, bevel=0); m.cyl(.02, .15, (.36, .02, .25), H, rot=AX, n=8)
        else:  # instrument
            m.torus(.25, .015, mat=H, rot=AX, n=32); m.torus(.2, .015, mat=H, rot=(0, 0, 90), n=32); m.torus(.15, .015, mat=H, n=32)
            m.ball(.06, mat=H, n=12); m.cyl(.03, .7, mat=H, n=8); m.cyl(.12, .04, (0, -.36, 0), H, n=3)
        return m
    f.__name__ = 'relic' + str(kind); return f

ALL = [dragonfly, raft, crab, spider, starfish, shark, dozer, crane, cleaner, flower, harness, relic(0), relic(1), relic(2), relic(3)]
