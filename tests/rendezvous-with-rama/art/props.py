# Camp equipment and Raman architecture. Origin on the ground.
import math
from kit import *
from craft import drum, AX

ALL = []
def prop(name, ao=.6, ground=0):
    def deco(f):
        def g():
            m = Model(name, ao=ao); m.ground = ground; f(m); return m
        g.__name__ = name; ALL.append(g); return g
    return deco

@prop('crate')
def _(m):
    m.box((1.2, .8, .8), (0, .4, 0), 'offwhite', bevel=.05, seg=2)
    for x in (-.4, .4): m.box((.08, .83, .83), (x, .4, 0), 'dgrey', bevel=.02)
    m.box((1.22, .06, .82), (0, .6, 0), 'grey', bevel=.01); m.box((.3, .15, .02), (0, .4, .405), 'orange', bevel=0)
    for x in (-.61, .61): m.box((.04, .06, .3), (x, .5, 0), 'black', bevel=0)
    for x in (-.4, .4):
        m.box((.1, .12, .04), (x, .6, .425), 'steel'); m.box((.1, .12, .04), (x, .6, -.425), 'steel')
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((.14, .1, .14), (sx * .55, .05, sz * .35), 'rubber'); m.box((.12, .06, .12), (sx * .55, .79, sz * .35), 'dgrey')

@prop('case')
def _(m):
    m.box((.7, .45, .45), (0, .225, 0), 'olive', bevel=.04, seg=2)
    m.box((.72, .04, .47), (0, .32, 0), 'dgrey', bevel=.01)
    for x in (-.2, .2): m.box((.06, .1, .03), (x, .32, .235), 'steel', bevel=0)
    m.box((.2, .03, .04), (0, .47, 0), 'black', bevel=0)
    for x in (-.25, -.12, .12, .25): m.box((.03, .02, .36), (x, .455, 0), 'olive')
    for x in (-.3, .3): m.box((.08, .03, .4), (x, .015, 0), 'rubber')

@prop('barrel')
def _(m): drum(m, (0, .45, 0), None, 'blue')

@prop('tent', 1.0)
def _(m):
    # half-cylinder shelter along z
    prof = lambda r, z: [(r * math.cos(math.pi * i / 14), r * .95 * math.sin(math.pi * i / 14), z) for i in range(15)]
    m.loft([prof(1.8 + (.04 if i % 2 else 0), -2.5 + i * .5) for i in range(11)], 'canvas', closed=False, cap=False, smooth=70)
    m.loft([prof(1.76, -2.5 + i * 5)[::-1] for i in range(2)], 'canvas', closed=False, cap=False, smooth=70)
    for i in range(6): m.tube(prof(1.83, -2.5 + i), .03, 'dgrey', 5)
    for z, f in ((-2.5, 1), (2.5, -1)):
        m.sheet(prof(1.8, z), [tuple(range(15))], 'cloth_o')
    m.box((1.0, 1.5, .06), (0, .75, 2.52), 'dgrey', bevel=.02); m.box((.8, .04, .08), (0, 1.6, 2.53), 'lamp', bevel=0)
    m.box((3.7, .08, 5.1), (0, .04, 0), 'dgrey', bevel=0)
    # guy lines, pegs, a vent stack and an air unit
    for sx in (-1, 1):
        for z in (-1.5, 1.5):
            m.rod((sx * 1.3, 1.25, z), (sx * 2.5, 0, z * 1.15), .008, 'canvas', 3); m.box((.12, .08, .12), (sx * 2.5, .04, z * 1.15), 'dgrey')
    m.cyl(.12, .5, (.5, 1.8, -1.2), 'dgrey', n=10); m.cyl(.18, .05, (.5, 2.07, -1.2), 'grey', n=10)
    m.box((.5, .6, .8), (1.95, .3, .2), 'grey'); m.fins((2.2, .3, .2), .6, .4, .04, 6, 'dgrey', rot=(0, 0, -90))
    m.tube(curve([(1.9, .6, .2), (1.85, .9, .2), (1.5, 1.0, .2)], 4), .08, 'rubber', 8)
    m.mast((-.6, 1.6, 1.0), 1.3, .015, 'dgrey', 1, 'lampr')

@prop('table', .4)
def _(m):
    m.box((1.8, .04, .8), (0, .75, 0), 'offwhite', bevel=.01)
    for sx in (-1, 1):
        m.rod((sx * .8, 0, -.35), (sx * .8, .74, .3), .015); m.rod((sx * .8, 0, .35), (sx * .8, .74, -.3), .015)
    m.box((.35, .02, .25), (-.4, .78, 0), 'dgrey', bevel=0); m.box((.35, .24, .015), (-.4, .9, -.13), 'dgrey', rot=(-12, 0, 0), bevel=0); m.box((.32, .2, .005), (-.4, .9, -.12), 'screen', rot=(-12, 0, 0), bevel=0)
    m.cyl(.04, .1, (.3, .82, .1), 'red', n=10); m.box((.3, .08, .2), (.6, .81, -.1), 'grey'); m.cyl(.05, .25, (.1, .9, -.2), 'steel', n=10)

@prop('chair', .3)
def _(m):
    m.box((.45, .03, .42), (0, .45, 0), 'cloth_b', bevel=.01); m.box((.45, .35, .03), (0, .75, .22), 'cloth_b', rot=(8, 0, 0), bevel=.01)
    for sx in (-1, 1):
        m.rod((sx * .22, 0, -.22), (sx * .22, .95, .25), .012); m.rod((sx * .22, 0, .22), (sx * .22, .45, -.2), .012)

@prop('cot', .3)
def _(m):
    m.box((.75, .05, 1.9), (0, .35, 0), 'olive', bevel=.01); m.box((.65, .12, 1.5), (0, .43, .15), 'cloth_o', bevel=.05, seg=2); m.box((.5, .1, .3), (0, .43, -.75), 'cloth_w', bevel=.04, seg=2)
    for z in (-.8, 0, .8):
        m.rod((-.35, 0, z), (.35, .34, z), .012); m.rod((.35, 0, z), (-.35, .34, z), .012)

@prop('console', .5)
def _(m):
    m.box((1.6, .8, .7), (0, .4, 0), 'grey', bevel=.04); m.box((1.7, .05, .9), (0, .82, .1), 'dgrey', bevel=.01)
    m.box((1.6, .7, .15), (0, 1.3, -.25), 'dgrey', rot=(-10, 0, 0), bevel=.03)
    for i, s in enumerate(('screen', 'screen3', 'screen2')): m.box((.46, .5, .02), (-.52 + i * .52, 1.31, -.17), s, rot=(-10, 0, 0), bevel=0)
    m.box((.6, .03, .22), (0, .86, .25), 'black', bevel=0)
    for i in range(6): m.box((.04, .02, .04), (.45 + (i % 3) * .07, .855, .15 + (i // 3) * .08), 'lampg' if i % 2 else 'lampa', bevel=0)
    m.rod((.7, .8, -.3), (.7, 3.2, -.3), .02); m.ball(.05, (.7, 3.25, -.3), 'lampr', n=8)
    m.greeble((0, .4, .35), 1.4, .6, 8, .04, ('dgrey', 'black'), .08, .2, rot=(90, 0, 0))
    m.rod((-.5, 1.6, -.3), (-.5, 2.0, -.3), .03); m.lathe([(0, 0), (.2, .03), (.35, .12), (.34, .13), (0, .02)], 'white', (-.5, 2.0, -.3), (50, 0, 20), n=16, cap=False)
    m.fins((0, 1.66, -.32), .5, .1, .06, 8)
    m.tube(curve([(-.6, .2, -.35), (-.7, .03, -.7), (-1.4, .03, -1.0)], 4), .02, 'rubber', 5)

@prop('mast', .5)
def _(m):
    for i in range(3):
        a = i * 2.094; m.rod((0, 1.2, 0), (math.cos(a), 0, math.sin(a)), .03, 'alu', 6)
    m.rod((0, .8, 0), (0, 4.5, 0), .04, 'alu'); m.rod((-.6, 4.5, 0), (.6, 4.5, 0), .03, 'alu')
    for x in (-.4, .4):
        m.box((.5, .35, .15), (x, 4.7, 0), 'dgrey', rot=(20, 0, 0)); m.box((.44, .29, .02), (x, 4.67, .08), 'lamp', rot=(20, 0, 0), bevel=0)
    m.box((.4, .3, .3), (.3, .15, .3), 'yellow')
    for y in (2, 3, 4): m.cyl(.06, .08, (0, y, 0), 'dgrey', n=8)
    m.tube([(0.05, .3, .05), (.06, 1.5, 0), (.05, 3, .03), (.05, 4.5, 0)], .012, 'rubber', 4)
    for i in range(3): a = i * 2.094; m.box((.14, .06, .14), (math.cos(a), .03, math.sin(a)), 'dgrey')

@prop('generator', .5)
def _(m):
    m.box((1.4, 1.0, .9), (0, .6, 0), 'yellow', bevel=.06, seg=2); m.box((1.5, .1, 1.0), (0, .05, 0), 'dgrey')
    for i in range(8): m.box((.04, .6, .05), (-.5 + i * .1, .6, .46), 'dgrey', bevel=0)
    m.cyl(.12, .5, (.5, 1.3, -.2), 'steel', n=10); m.box((.2, .15, .02), (.5, .8, .46), 'screen3', bevel=0)
    m.tube(curve([(.7, .3, 0), (1.2, .03, .2), (2.5, .03, -.3), (3.5, .03, .4)], 5), .025, 'rubber', 5)
    m.fins((-.3, 1.1, 0), .6, .6, .08, 7); m.cyl(.16, .05, (.5, 1.57, -.2), 'dsteel', n=10)
    for sx in (-1, 1): m.tube([(sx * .6, 1.08, -.35), (sx * .6, 1.25, -.3), (sx * .6, 1.25, .3), (sx * .6, 1.08, .35)], .02, 'steel', 5)
    m.cyl(.1, .04, (-.72, .6, 0), 'dgrey', rot=(0, 0, 90), n=10)

@prop('san', .5)
def _(m):
    m.box((1.1, 2.2, 1.1), (0, 1.1, 0), 'white', bevel=.08, seg=2); m.box((.8, 1.9, .04), (0, 1.05, .56), 'blue', bevel=.02)
    m.box((.3, .1, .02), (0, 1.8, .585), 'lampg', bevel=0); m.cyl(.08, .4, (.3, 2.4, -.3), 'grey', n=8)
    m.cyl(.13, .05, (.3, 2.62, -.3), 'dgrey', n=8); m.box((.04, .2, .05), (.3, 1.05, .6), 'steel')
    m.fins((0, .4, .58), .5, .25, .02, 6, 'dgrey', rot=(90, 0, 0)); m.box((1.16, .08, 1.16), (0, 2.2, 0), 'grey')

@prop('tank', .5)
def _(m):
    m.lathe([(0, .3), (.5, .35), (.6, .5), (.6, 1.8), (.5, 1.95), (0, 2.0)], 'white', n=20, smooth=60)
    m.cyl(.61, .2, (0, 1.2, 0), 'blue', n=20, bevel=0)
    for i in range(4):
        a = i * 1.5708 + .78; m.rod((.55 * math.cos(a), 0, .55 * math.sin(a)), (.55 * math.cos(a), .8, .55 * math.sin(a)), .03, 'dgrey')
    m.cyl(.12, .15, (0, 2.05, 0), 'steel', n=10); m.torus(.1, .015, (0, 2.16, 0), 'red', n=12, k=4)
    m.tube(curve([(.55, .7, 0), (.8, .7, 0), (.85, .3, 0), (1.2, .05, .2)], 4), .04, 'rubber', 6)
    for y in (.6, 1.7): m.torus(.605, .015, (0, y, 0), 'grey', n=20, k=4)

@prop('sled', .5)
def _(m):
    m.box((1.6, .1, 3), (0, .35, 0), 'alu'); 
    for sx in (-1, 1): m.tube(curve([(sx * .7, .5, -1.9), (sx * .7, .05, -1.4), (sx * .7, .05, 1.5)], 5), .05, 'steel', 6); [m.rod((sx * .7, .05, z), (sx * .7, .35, z), .03) for z in (-1, 0, 1)]
    m.box((1.2, .7, 1.0), (0, .75, -.6), 'offwhite', bevel=.05); m.box((1.0, .5, .9), (0, .65, .6), 'olive', bevel=.05)
    m.blob(.6, (1.6, .15, 2.2), 'cloth_o', (1.6, .3, 1.2), 3, .3, 2, 1)
    for k in range(4): m.rod((0, .4, 1.5), (1.0 + k * .3, .15, 1.9 + k * .2), .006, 'canvas', 3)

@prop('scope', .4)
def _(m):
    for i in range(3):
        a = i * 2.094; m.rod((0, 1.1, 0), (.6 * math.cos(a), 0, .6 * math.sin(a)), .025, 'dgrey', 6)
    m.box((.2, .25, .2), (0, 1.2, 0), 'grey')
    with m.at(pos=(0, 1.5, 0), rot=(-60, 0, 0)):
        m.cyl(.16, 1.4, mat='white', n=16); m.cyl(.18, .3, (0, .6, 0), 'dgrey', n=16); m.cyl(.15, .02, (0, .76, 0), 'glass', n=16); m.cyl(.04, .4, (.2, 0, 0), 'dgrey', n=8)

@prop('searchlight', 1)
def _(m):
    m.cyl(1.2, .4, (0, .2, 0), 'dgrey'); 
    for sx in (-1, 1): m.box((.2, 1.8, .4), (sx * 1.1, 1.2, 0), 'grey')
    with m.at(pos=(0, 2, 0), rot=(-50, 0, 0)):
        m.cyl(.9, 1.6, mat='white', n=24); m.cyl(.8, .05, (0, .81, 0), 'lampc', n=24, bevel=0); m.torus(.9, .08, (0, .8, 0), 'dgrey', n=24)
        for k in range(4): m.torus(.92, .03, (0, -.7 + k * .12, 0), 'dgrey', n=24, k=4)
    m.bolts((0, .4, 0), 1.0, 12, .05)

@prop('can', .1)
def _(m):
    m.cyl(.06, .16, (0, .08, 0), 'orange', n=14); m.cyl(.062, .02, (0, .15, 0), 'steel', n=14); m.cyl(.062, .02, (0, .01, 0), 'steel', n=14)

@prop('beacon', .3)
def _(m):
    for i in range(3):
        a = i * 2.094; m.rod((0, .5, 0), (.4 * math.cos(a), 0, .4 * math.sin(a)), .02, 'alu', 5)
    m.cyl(.12, .5, (0, .7, 0), 'white', n=12); m.ball(.1, (0, 1.05, 0), 'lampa', n=10); m.rod((0, 1.1, 0), (0, 1.8, 0), .01)

@prop('laser', .4)
def _(m):
    for i in range(3):
        a = i * 2.094; m.rod((0, 1.0, 0), (.6 * math.cos(a), 0, .6 * math.sin(a)), .03, 'dgrey', 6)
    m.box((.35, .35, .8), (0, 1.2, 0), 'yellow'); m.cyl(.08, .6, (0, 1.2, -.7), 'steel', rot=AX, n=12); m.cyl(.06, .02, (0, 1.2, -1.01), 'lampr', rot=AX, n=12)
    m.fins((0, 1.37, .1), .28, .4, .06, 6)
    for k in range(4): m.torus(.09, .015, (0, 1.2, -.5 - k * .1), 'dsteel', rot=AX, n=12, k=4)
    m.tube(curve([(0, 1.1, .4), (.1, .6, .7), (.5, .03, .9), (1.2, .03, 1.0)], 4), .025, 'rubber', 5)

@prop('o2', .2)
def _(m):
    m.box((.5, .08, .6), (0, .04, 0), 'grey')
    for x in (-.12, .12): m.cyl(.1, .5, (x, .18, 0), 'white', rot=AX, n=12); m.ball(.1, (x, .18, -.25), 'white', n=10); m.cyl(.03, .08, (x, .18, -.37), 'steel', rot=AX, n=8)

# ---------------------------------------------------------------- Raman architecture
def fillet_block(m, w, d, h, f=2.0, mat='rama3', n=4):
    """A block that flows out of the ground through a concave fillet."""
    def ring(o, y, r=1.0):
        pts = []
        for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
            for k in range(n + 1):
                a = math.radians(a0 + 90 * k / n); pts.append((cx + (r + o) * math.cos(a), y, cz + (r + o) * math.sin(a)))
        return pts
    rings = [ring(f * (1 - math.sin(t)), f * (1 - math.cos(t))) for t in [math.pi / 2 * i / 5 for i in range(6)]]
    rings += [ring(0, h * .3), ring(0, h * .6), ring(0, h - .8), ring(-.25, h - .25), ring(-.8, h)]
    m.loft(rings, mat, smooth=50)

@prop('block1', 8)
def _(m): fillet_block(m, 24, 40, 35)
@prop('block2', 8)
def _(m): fillet_block(m, 30, 30, 35)
@prop('block3', 8)
def _(m): fillet_block(m, 18, 56, 35)

def flare(r, h, f=None, top='dome', k=6):
    f = f or r * .4
    p = [(r + f * (1 - math.sin(t)), f * (1 - math.cos(t))) for t in [math.pi / 2 * i / k for i in range(k + 1)]]
    p += [(r, h * .5), (r, h)]
    if top == 'dome': p += [(r * math.cos(t), h + r * .7 * math.sin(t)) for t in [math.pi / 2 * i / 8 for i in range(1, 9)]]
    elif top == 'cone': p += [(r * .9, h + r * .2), (r * .1, h + r * 1.5), (0, h + r * 1.6)]
    else: p += [(r * .95, h + r * .05), (0, h + r * .05)]
    p[-1] = (0, p[-1][1]); return p

@prop('silo', 10)
def _(m):
    m.lathe(flare(12, 40), 'ramaw', n=40, smooth=50)
    for y in (12, 24, 36): m.torus(12.1, .5, (0, y, 0), 'rama2', n=40, k=6)
    m.tube(curve([(0, 47, 0), (0, 54, 0), (8, 57, 0), (20, 52, 0), (24, 40, 0), (24, 0, 0)], 6), 1.6, 'rama', 12)
    m.lathe(flare(1.6, 3, 2, 'flat'), 'rama', (24, 0, 0), n=12)
    for i in range(3):
        with m.at(rot=(0, 60 + i * 120, 0)):
            m.tube(curve([(11, 8, 0), (16, 8, 0), (18, 4, 0), (18, 0, 0)], 4), 1.2, 'rama2', 10)
            # risers and collars
            m.tube(curve([(12, 14, 3), (13.2, 16, 3), (13.2, 34, 3), (12, 37, 3)], 3), .6, 'rama3', 8)
            for y in (20, 28): m.torus(.7, .2, (13.2, y, 3), 'rama2', n=10, k=4)
    for y in (10, 20, 30): m.torus(1.7, .35, (24, y, 0), 'rama2', n=14, k=4)
    m.crown(7, 46, 6, 5, .7, 'rama3')

@prop('pump', 8)
def _(m):
    fillet_block(m, 30, 20, 14, 3, 'rama')
    for x in (-9, 0, 9):
        m.ball(5, (x, 16, 0), 'ramab', n=24); m.torus(5, .4, (x, 16, 0), 'rama2', n=24, k=6)
        m.tube([(x, 6, 9), (x, 6, 16), (x, 3, 19), (x, 0, 19)], 1.3, 'rama2', 10)
    m.rod((-16, 16, 0), (16, 16, 0), 1, 'rama2', 10)
    for x in (-9, 0, 9): m.lathe([(1.2, 20), (1.2, 23), (.5, 24), (0, 27)], 'rama3', (x, 0, 0), n=10)
    for x in (-12, -4, 4, 12): m.box((1.2, 11, 1.5), (x, 7.5, -10.3), 'rama2', taper=(.8, .4))
    for x in (-13, 13): m.cyl(1.5, 6, (x, 17, -7), 'ramaw', n=10); m.torus(1.6, .3, (x, 19, -7), 'rama2', n=10, k=4)

@prop('pipes', 4)
def _(m):
    for i, z in enumerate((-3, 0, 3)): m.rod((-30, 5 + i, z), (30, 5 + i, z), 1.1 - i * .2, 'rama2' if i % 2 else 'rama', 12)
    for x in (-20, 0, 20): m.tube(curve([(x, 0, -6), (x, 4, -5), (x, 4.5, 0), (x, 6, 5), (x, 0, 6)], 4), .7, 'rama3', 8)
    for i, z in enumerate((-3, 0, 3)):
        for x in (-25, -12, -5, 8, 15, 26): m.cyl(1.35 - i * .2, .6, (x + i, 5 + i, z), 'rama3', rot=(0, 0, 90), n=12)
    m.cyl(.5, 4, (10, 9, 3), 'rama2', n=8); m.ball(1, (10, 11, 3), 'ramab', n=10)

# New York modules, 60-400 m
@prop('ny1', 40)
def _(m):
    m.lathe(flare(30, 60, 15, 'flat'), 'rama2', n=36, smooth=50)
    m.lathe([(22, 60), (22, 180), (18, 200), (14, 300), (8, 330), (3, 400), (0, 420)], 'rama', n=36, smooth=50)
    for i in range(9):
        y = 80 + i * 26; r = 22 if y < 180 else 18 - (y - 200) * .04
        m.lathe([(r - 1, y), (r + 7, y + 3), (r + 7, y + 6), (r - 1, y + 10)], 'rama3' if i % 3 == 0 else 'rama2', n=36, cap=False)
    for i in range(3):
        with m.at(rot=(0, i * 120, 0)):
            m.tube(curve([(60, 0, 0), (55, 60, 0), (35, 140, 0), (20, 190, 0)], 6), [7 - .25 * k for k in range(19)], 'ramab', 12)
        with m.at(rot=(0, i * 120 + 60, 0)):
            m.tube([(23, 60, 0), (25, 100, 0), (25, 175, 0), (17, 215, 0)], 1.8, 'rama3', 6)
            m.rod((14, 290, 0), (34, 300, 0), 1.2, 'rama2', 6, .4); m.ball(2.5, (34, 300, 0), 'rama3', n=8)
            m.rod((8, 335, 0), (10, 380, 0), .9, 'rama3', 5, .2)
    m.crown(26, 61, 9, 16, 2.2)

@prop('ny2', 30)
def _(m):
    m.lathe(flare(50, 20, 12, 'flat'), 'rama', n=48, smooth=50)
    m.lathe([(44 * math.cos(t), 22 + 40 * math.sin(t)) for t in [math.pi / 2 * i / 12 for i in range(13)]][:-1] + [(0, 62)], 'ramab', n=48, smooth=60)
    for i in range(12):
        with m.at(rot=(0, i * 30, 0)): m.tube([(46 * math.cos(t), 22 + 42 * math.sin(t), 0) for t in [1.4 * k / 10 for k in range(11)]], 1.5, 'rama3', 6)
    m.lathe([(6, 58), (4, 90), (1, 130), (0, 135)], 'rama3', n=16)
    m.torus(5, 1.2, (0, 85, 0), 'rama2', n=16, k=4); m.crown(47, 22, 12, 14, 1.8, 'rama2')
    for i in range(3):
        a = i * 2.094; m.rod((20 * math.cos(a), 55, 20 * math.sin(a)), (24 * math.cos(a), 95, 24 * math.sin(a)), 1.2, 'rama3', 6, .3)

@prop('ny3', 30)
def _(m):
    m.lathe(flare(14, 50, 10, 'flat'), 'rama2', n=24, smooth=50)
    for i, (x, y, z, r) in enumerate(((0, 80, 0, 32), (30, 115, 10, 22), (-22, 125, -12, 20), (5, 150, -5, 16), (-28, 70, 18, 15))):
        m.ball(r, (x, y, z), 'rama3' if i % 2 else 'ramaw', n=28); m.torus(r, 1.2, (x, y, z), 'rama2', rot=(20 * i, 0, 30 * i), n=32, k=6)
        m.rod((x, y + r * .9, z), (x, y + r * 1.7, z), 1.3, 'rama2', 6, .3); m.torus(r * .5, .8, (x, y + r * .86, z), 'rama2', n=16, k=4)
        if i: m.rod((0, 80, 0), (x, y, z), 3, 'rama2', 8)

@prop('ny4', 30)
def _(m):
    for i in range(3):
        with m.at(rot=(0, i * 120, 0)):
            m.lathe(flare(10, 160 + i * 40, 8, 'cone'), 'rama', (22, 0, 0), n=20, smooth=50)
            for k in range(5): m.torus(10.5, 1.5, (22, 30 + k * 28, 0), 'rama2', n=20, k=6)
            H = 160 + i * 40
            m.rod((22, H + 10, 0), (22, H + 50, 0), 1.2, 'rama3', 6, .2)
            m.tube([(32, 10, 0), (34, 20, 0), (34, H - 30, 0), (31, H - 20, 0)], 1.5, 'rama3', 6)
            m.box((10, 3, 8), (35, H * .6, 0), 'rama2')
    for k in range(6):
        a, b = math.radians(-k * 120), math.radians(-(k + 1) * 120); y = 40 + k * 20
        m.rod((22 * math.cos(a), y, 22 * math.sin(a)), (22 * math.cos(b), y + 25, 22 * math.sin(b)), 3, 'ramab', 10)

@prop('ny5', 25)
def _(m):
    fillet_block(m, 50, 80, 50, 10, 'ramaw')
    for i in range(5): m.box((54, 4, 6), (0, 50, -30 + i * 15), 'rama2', bevel=1)
    for sx in (-1, 1):
        for i in range(6): m.cyl(3, 70, (sx * 30, 35, -30 + i * 12), 'rama', n=12)
        m.rod((sx * 30, 70, -34), (sx * 30, 70, 34), 4, 'rama2', 12)
    m.lathe(flare(12, 60, 6, 'dome'), 'ramab', (0, 48, 0), n=24, smooth=50)
    m.rod((0, 114, 0), (0, 140, 0), 1.2, 'rama3', 6, .3)
    for sx in (-1, 1):
        for sz in (-1, 1): m.lathe([(4, 48), (4, 70), (5, 72), (5, 75), (0, 78)], 'rama', (sx * 18, 0, sz * 34), n=10)
    for i in range(5): m.box((2, 36, 3), (-16 + i * 8, 28, 41), 'rama2', taper=(1, .5)); m.box((2, 36, 3), (-16 + i * 8, 28, -41), 'rama2', taper=(1, .5))

@prop('ny6', 25)
def _(m):
    for i in range(4):
        with m.at(rot=(0, i * 45, 0)):
            m.tube([(60 * math.cos(t), 90 * math.sin(t) * (1 - i * .12), 0) for t in [math.pi * k / 20 for k in range(21)]], 4, 'rama' if i % 2 else 'rama2', 10)
    m.ball(16, (0, 40, 0), 'ramab', n=24); m.lathe(flare(6, 30, 6, 'flat'), 'rama2', n=16)
    m.lathe([(5, 86), (5, 96), (2, 100), (0, 125)], 'rama3', n=12); m.torus(16.5, 1, (0, 40, 0), 'rama3', n=24, k=4)
    m.rod((0, 55, 0), (0, 88, 0), 1.5, 'rama3', 6)

@prop('ny7', 20)
def _(m):
    # hangar shell
    rings = [[(30 * s * math.cos(t), 22 * s * math.sin(t), z) for t in [math.pi * k / 16 for k in range(17)]] for z, s in ((-50, .05), (-46, .5), (-38, .85), (-25, 1), (25, 1), (38, .85), (46, .5), (50, .05))]
    m.loft(rings, 'rama3', smooth=60)
    for z in (-30, -20, -10, 0, 10, 20, 30):
        k = 1 if abs(z) < 26 else .95
        m.tube([(30.3 * k * math.cos(t), 22.3 * k * math.sin(t), z) for t in [math.pi * j / 16 for j in range(17)]], .8, 'rama2', 6)
    m.rod((0, 23, -28), (0, 23, 28), 1.6, 'rama2', 8)
    for z in (-15, 5, 15): m.lathe([(3, 21), (3, 28), (4, 29), (4, 31), (0, 32)], 'rama', (0, 0, z), n=10)

@prop('ny8', 15)
def _(m):
    g = m.rng
    for i in range(7):
        a = i * 1.047; r = 0 if i == 6 else 16; h = g.uniform(40, 110)
        m.lathe(flare(6, h, 4, 'cone' if i % 2 else 'dome', 4), ('rama', 'rama2', 'ramab')[i % 3], (r * math.cos(a), 0, r * math.sin(a)), n=16, smooth=50)
        x, z = r * math.cos(a), r * math.sin(a)
        m.torus(6.3, .8, (x, h * .7, z), 'rama3', n=16, k=4); m.rod((x, h + 3, z), (x, h + 18, z), .7, 'rama3', 5, .15)
    m.torus(16, 2.5, (0, 30, 0), 'rama3', n=32, k=8)

@prop('post', .5)
def _(m): m.lathe([(1.2, -1), (.6, .2), (.4, .6), (.4, 1.6), (.6, 1.8), (.5, 2.0), (0, 2.05)], 'rama', n=20, smooth=50)

@prop('horns', 1800, None)
def _(m):
    """South polar complex, built along +y from the floor of the dome. Big Horn's tip is at y = 6500."""
    def horn(L, B, mat, n, flutes=6):
        rings = []
        K = 36
        for i in range(K + 1):
            t = (i / K) ** 1.3; y = -1200 + (L + 1200) * t; u = max(0, y / L)
            r = B * (1 - u) ** 1.15 * (1 + 1.3 * math.exp(-max(y, 0) / (L * .12))) + 2
            if y < 0: r *= 1 - y / 1500
            fl = .10 * (1 - u) ** .7
            rings.append([(r * (1 + fl * math.cos(flutes * th)) * math.cos(th), y, r * (1 + fl * math.cos(flutes * th)) * math.sin(th)) for th in [2 * math.pi * j / n for j in range(n)]])
        m.loft(rings, mat, smooth=60)
    def blade(a, pts, w0, w1, h0, h1, mat='ramad'):
        """A buttress of lens section following (radius, y) points in the plane at angle a."""
        c, s = math.cos(a), math.sin(a); cv = curve([(r, y, 0) for r, y in pts], 8); n = len(cv); rings = []
        side = Vector((-s, 0, c))
        for i, p in enumerate(cv):
            t = i / (n - 1); d = (cv[min(i + 1, n - 1)] - cv[max(i - 1, 0)]).normalized()
            P = Vector((p.x * c, p.y, p.x * s)); up = Vector((-d.y * c, d.x, -d.y * s))
            w = w0 + (w1 - w0) * t; h = h0 + (h1 - h0) * t
            rings.append([P + side * w * math.cos(th) + up * h * math.sin(th) for th in [2 * math.pi * j / 10 for j in range(10)]])
        m.loft(rings, mat, smooth=70)
    horn(6500, 700, 'horn', 72)
    for i in range(6):
        a = i * math.pi / 3; x, z = 3000 * math.cos(a), 3000 * math.sin(a)
        with m.at(pos=(x, 900, z)): horn(3300, 380, 'horn', 48)
        m.mark(f'l{i}', (x, 4200, z))
        blade(a, [(300, 3000), (900, 2300), (1800, 1750), (2900, 1900)], 120, 90, 420, 160)
        blade(a, [(3100, 2300), (3900, 2000), (5000, 2500), (6200, 3700), (7300, 5600)], 90, 260, 200, 500)
        blade(a + math.pi / 6, [(600, 1500), (2000, 900), (4000, 1500), (6000, 3200), (7400, 5600)], 150, 300, 300, 400)
    m.lathe([(5200, 1500), (4300, 1300), (3600, 1000), (2000, 500), (0, 400)], 'ramad', n=72, smooth=60, two=True)
    m.mark('tip', (0, 6500, 0))

@prop('crystals', .5)
def _(m):
    g = m.rng; M('quartz', '#dfe6ee', .08, .1, 0, 21)
    for i in range(14):
        h = g.uniform(.4, 2.2); r = h * .16
        m.lathe([(r, -.2), (r, h * .75), (0, h)], 'quartz', (g.uniform(-1, 1), 0, g.uniform(-1, 1)), (g.uniform(-35, 35), g.uniform(0, 90), g.uniform(-35, 35)), n=6, smooth=0)

@prop('column', 1)
def _(m): m.lathe([(.5, 0), (.5, 3.97), (.48, 4), (.44, 4), (.42, 3.97), (.42, 0)], 'steel', n=16, cap=False)

@prop('floe', 3, None)
def _(m):
    g = m.rng; M('icem', '#cfe0ea', .3, 0, 0, 21)
    poly = [(10 * g.uniform(.7, 1.1) * math.cos(i * .628), 10 * g.uniform(.7, 1.1) * math.sin(i * .628)) for i in range(10)]
    m.prism(poly, 2.5, 'icem', (0, -1.5, 0), bevel=.4, top=.93)

@prop('lockring', 1, None)
def _(m):
    """Revolving cylinder lock, axis along z, slot on top."""
    m.lathe([(1.6, -1.5), (1.75, -1.5), (1.75, 1.5), (1.6, 1.5), (1.6, -1.5)], 'rama2', rot=AX, n=40, arc=290, a0=-55, cap=False)
    for z in (-1.5, 1.5): m.cyl(1.75, .1, (0, 0, z), 'rama', rot=AX, n=40)

# ---------------------------------------------------------------- clutter, scattered by the game
@prop('jerrycan', .2)
def _(m):
    m.box((.34, .42, .17), (0, .21, 0), 'olive', bevel=.03); m.box((.2, .04, .05), (-.03, .46, 0), 'olive')
    for x in (-.12, .06): m.box((.03, .06, .05), (x, .43, 0), 'olive')
    m.cyl(.035, .06, (.12, .44, 0), 'dgrey', n=8)
@prop('coil', .2)
def _(m):
    for i in range(4): m.torus(.28 - i * .012, .025, (0, .025 + i * .04, 0), 'rubber' if i % 2 else 'dgrey', n=18, k=5)
    m.tube(curve([(.28, .03, 0), (.6, .025, .2), (.9, .025, -.1), (1.3, .025, .1)], 4), .022, 'rubber', 5)
@prop('pack', .25)
def _(m):
    m.box((.36, .5, .24), (0, .25, 0), 'cloth_o', bevel=.08, seg=2); m.box((.26, .2, .1), (0, .18, .15), 'olive', bevel=.04)
    m.cyl(.1, .5, (0, .56, 0), 'cloth_g', rot=(0, 0, 90), n=10)
    for x in (-.1, .1): m.box((.04, .5, .26), (x, .26, 0), 'dgrey', bevel=0)
@prop('toolbox', .2)
def _(m):
    m.box((.5, .22, .24), (0, .11, 0), 'red', bevel=.02); m.box((.52, .03, .26), (0, .17, 0), 'dgrey')
    m.tube([(-.12, .22, 0), (-.1, .28, 0), (.1, .28, 0), (.12, .22, 0)], .012, 'steel', 5)
@prop('pallet', .4)
def _(m):
    for i in range(6): m.box((1.2, .03, .14), (0, .13, -.5 + i * .2), 'grey')
    for x in (-.5, 0, .5): m.box((.1, .11, 1.15), (x, .06, 0), 'dgrey')
    g = m.rng
    for i, (x, z) in enumerate(((-.3, -.28), (.3, -.28), (-.3, .28), (.3, .28))):
        h = g.uniform(.3, .5); m.box((.54, h, .5), (x, .15 + h / 2, z), ('offwhite', 'canvas', 'olive', 'grey')[i], rot=(0, g.uniform(-5, 5), 0), bevel=.03)
    m.box((.6, .3, .5), (0, .78, -.25), 'cloth_b', rot=(0, 12, 0), bevel=.05)
@prop('tarp', .4)
def _(m): m.blob(.8, (0, .2, 0), 'olive', (1.4, .45, 1), 3, .25, 2.2, 3)
@prop('reel', .3)
def _(m):
    for x in (-.2, .2): m.cyl(.4, .04, (x, .4, 0), 'orange', rot=(0, 0, 90), n=18)
    m.cyl(.28, .38, (0, .4, 0), 'rubber', rot=(0, 0, 90), n=16)
    for k in range(6): m.torus(.285, .02, (-.15 + k * .06, .4, 0), 'dgrey', rot=(0, 0, 90), n=16, k=4)
@prop('bottles', .25)
def _(m):
    m.box((.7, .06, .3), (0, .03, 0), 'dgrey')
    for i, c in enumerate(('white', 'blue', 'white')):
        x = -.22 + i * .22; m.cyl(.1, .9, (x, .5, 0), c, n=12); m.ball(.1, (x, .95, 0), c, n=10); m.cyl(.03, .1, (x, 1.08, 0), 'brass', n=6)
    m.box((.72, .05, .26), (0, .7, 0), 'dgrey', bevel=0)
@prop('cone', .15)
def _(m):
    m.box((.3, .03, .3), (0, .015, 0), 'dgrey'); m.cyl(.12, .45, (0, .25, 0), 'orange', n=12, r2=.03); m.cyl(.085, .08, (0, .27, 0), 'white', n=12, r2=.07, bevel=0)
# Raman street furniture
@prop('node', 1.5)
def _(m):
    m.lathe(flare(1.2, 2.2, .8, 'dome', 4), 'rama2', n=16, smooth=50); m.torus(1.25, .12, (0, 1.6, 0), 'rama3', n=16, k=4)
    for i in range(3):
        with m.at(rot=(0, i * 120, 0)): m.tube(curve([(1, 1.2, 0), (2, 1.2, 0), (2.6, .6, 0), (2.8, -.2, 0)], 3), .25, 'rama', 6)
@prop('duct', 1.5)
def _(m):
    for i, z in enumerate((-.6, 0, .6)): m.tube(curve([(-5, -.3, z), (-4, .8 + i * .2, z), (4, .8 + i * .2, z), (5, -.3, z)], 4), .28 - i * .04, 'rama' if i % 2 else 'rama2', 8)
    for x in (-2.5, 0, 2.5): m.box((.4, 1.6, 2.2), (x, .7, 0), 'rama3', taper=(.8, .8))
@prop('vent', 1.5)
def _(m):
    fillet_block(m, 3, 2, 1.6, .5, 'ramaw', 2)
    for i in range(6): m.box((.15, .5, 1.6), (-1.1 + i * .44, 1.8, 0), 'rama2', bevel=0)
    m.cyl(.4, 2.5, (1.0, 2.6, .4), 'ramab', n=10)
@prop('shard', .2)
def _(m):
    g = m.rng; m.prism([(g.uniform(.1, .3) * math.cos(a), g.uniform(.1, .3) * math.sin(a)) for a in (0, 1.3, 2.5, 3.6, 5)], .03, 'carbon', (0, 0, 0), (8, 0, 5))
    m.rod((-.3, .03, 0), (.35, .06, .1), .015, 'carbon', 4)
@prop('pebble', .1)
def _(m): M('clod', '#6b5a4a', .95, 0, 0, 11); m.blob(.1, (0, .03, 0), 'clod', (1.2, .7, 1), 1, .3, 2, 5)

LOW = [f for f in ALL if f.__name__.startswith('ny') or f.__name__ in ('silo', 'pump')]
