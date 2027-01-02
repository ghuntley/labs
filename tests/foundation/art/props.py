# blender -b --python props.py -- <assets dir>
# Sets for the set pieces played up close (js/gfx/diorama.js):
# Ponyets's transmuter in an Askonian hall, and the lounge of the Far Star as
# Mallow's Visual Record shows it. Metres, z up, fronts face -y. The people come from figures.py.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector
from kit import reset, at, section
from mesh import Model, Pack, under, bev

pi = math.pi
SLOTS = ['stone', 'floor', 'wall', 'metal', 'dark', 'trim', 'copper', 'gold', 'paint', 'paint2', 'glow', 'lamp', 'coil', 'anode', 'screen',
         'cloth', 'wood', 'ceramic', 'iron', 'drape', 'seat']
R = random.Random(11)

def slab(g, m, c, s, **k): g.box(m, (c[0], c[1], c[2] + s[2] / 2), s, **k)
def post(g, m, c, r, h, n=20, r2=None, **k): g.cyl(m, (c[0], c[1], c[2] + h / 2), r, h, n=n, r2=r2, **k)
def three(p): return [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]

def tube(g, m, pts, r, n=8, r1=None, cap=True):
    """A smooth tube through points, for cables and sleeves."""
    P = [Vector(p) for p in pts]; rings = []; up = Vector((0, 0, 1))
    t0 = (P[1] - P[0]).normalized(); a = t0.cross(up if abs(t0.z) < .9 else Vector((1, 0, 0))).normalized()
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        a = (a - t * a.dot(t)).normalized(); b = t.cross(a)
        rr = r if r1 is None else r + (r1 - r) * i / (len(P) - 1)
        rings.append([tuple(p + (a * math.cos(k / n * 2 * pi) + b * math.sin(k / n * 2 * pi)) * rr) for k in range(n)])
    g.loft(m, rings, cap=cap)

def sag(a, b, drop, n=10, wob=0.):
    a, b = Vector(a), Vector(b)
    return [tuple(a.lerp(b, i / n) + Vector((wob * math.sin(i / n * 9), 0, -drop * math.sin(i / n * pi)))) for i in range(n + 1)]

def drape(g, m, x, y, z, w, h, folds=7, depth=.08, nx=42, nz=8, tie=0.):
    V, F = [], []
    for side in (0, 1):
        for j in range(nz + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / nz; pinch = 1 - tie * math.sin(min(1, v * 1.3) * pi) * .6
                V.append((x + (u - .5) * w * pinch, y + math.sin(u * folds * 2 * pi) * depth * (.5 + v) + side * .015, z - v * h))
    o = (nx + 1) * (nz + 1); I = lambda i, j: j * (nx + 1) + i
    for j in range(nz):
        for i in range(nx):
            q = (I(i, j), I(i, j + 1), I(i + 1, j + 1), I(i + 1, j)); F.append(q); F.append(tuple(k + o for k in reversed(q)))
    g.add(m, V, F, smooth=True)

# ------------------------------------------------------------------ the transmuter
ANODE = .92
def transmuter(g):
    # skid and cabinet
    for x in (-.5, .5): slab(g, 'dark', (x, 0, 0), (.12, 1.0, .08))
    slab(g, 'metal', (0, 0, .08), (1.16, .86, .5))
    slab(g, 'dark', (0, 0, .58), (1.24, .94, .06))
    # bolted panels on the front
    slab(g, 'paint', (-.27, -.44, .14), (.5, .04, .38))
    slab(g, 'paint2', (.29, -.44, .14), (.44, .04, .38))
    with bev(g, .004):
        for i in range(5): g.box('dark', (-.27, -.465, .2 + i * .045), (.36, .02, .022))
        for x in (-.49, -.05, .1, .48):
            for z in (.17, .49): g.cyl('trim', (x, -.465, z), .012, .015, n=8, axis='y')
    # dials
    for k, x in enumerate((.19, .39)):
        g.cyl('trim', (x, -.47, .4), .075, .04, n=24, axis='y'); g.cyl('ceramic', (x, -.492, .4), .062, .006, n=24, axis='y')
        g.box('dark', (x + .012, -.498, .415), (.008, .006, .05), ry=.6 - k)
    for k in range(4): g.cyl('dark', (.16 + k * .085, -.475, .23), .022, .05, n=12, axis='y')
    g.box('screen', (.29, -.465, .3), (.3, .01, .035))
    # side tanks and a junction box
    post(g, 'copper', (-.74, .1, .1), .14, .62, 20); g.ball('copper', (-.74, .1, .72), .14, 20, (1, 1, .6), half=True)
    for z in (.2, .55): post(g, 'dark', (-.74, .1, z), .148, .04, 20)
    post(g, 'dark', (-.74, .1, 0), .1, .1, 12)
    tube(g, 'trim', [(-.74, .1, .78), (-.74, .1, .9), (-.7, .1, .97), (-.6, .1, 1.0), (-.45, .08, 1.0)], .025)
    slab(g, 'paint', (.7, -.05, .12), (.22, .5, .4)); slab(g, 'dark', (.7, -.05, .52), (.24, .52, .03))
    with bev(g, .003):
        for i in range(6): g.box('trim', (.815, -.05, .18 + i * .055), (.03, .4, .02))
    # lever housing
    slab(g, 'dark', (.45, -.3, .64), (.16, .2, .1))
    g.beam('trim', (.45, -.3, .72), (.47, -.4, .98), .025, round_=True); g.ball('paint', (.47, -.41, 1.0), .04, 14)
    # chamber pedestal and anode
    post(g, 'dark', (0, .02, .64), .4, .08, 32, r2=.36)
    post(g, 'ceramic', (0, .02, .72), .16, .14, 24, r2=.12)
    for z in (.75, .8): post(g, 'ceramic', (0, .02, z), .18, .02, 24)
    post(g, 'trim', (0, .02, .86), .27, .04, 36, r2=.29)
    post(g, 'dark', (0, .02, .9), .26, ANODE - .9, 36)
    g.torus('anode', (0, .02, ANODE), .235, .012, 48, 6)
    g.torus('copper', (0, .02, .9), .285, .018, 48, 8)
    # cage struts carrying the cathode hood
    for k in range(4):
        a = pi / 4 + k * pi / 2; x, y = .37 * math.cos(a), .02 + .37 * math.sin(a)
        post(g, 'trim', (x, y, .64), .022, .86, 10)
        for z in (.8, 1.1, 1.4): post(g, 'dark', (x, y, z), .034, .05, 10)
    for z in (.84, 1.4): g.torus('copper', (0, .02, z), .37, .014, 56, 8)
    # hood
    g.lathe('metal', [(.3, 1.46), (.43, 1.46), (.44, 1.52), (.36, 1.62), (.2, 1.7), (.12, 1.72)], (0, .02, 0), n=36)
    post(g, 'dark', (0, .02, 1.43), .2, .04, 28, r2=.26)
    post(g, 'copper', (0, .02, 1.3), .015, .14, 12, r2=.07)
    post(g, 'coil', (0, .02, 1.425), .17, .01, 28)
    post(g, 'ceramic', (0, .02, 1.71), .07, .2, 16, r2=.05)
    for i in range(4): post(g, 'ceramic', (0, .02, 1.74 + i * .04), .1 - i * .008, .018, 16)
    g.ball('copper', (0, .02, 1.95), .07, 18)
    # coils on either side of the chamber
    for s in (-1, 1):
        x = s * .5
        post(g, 'dark', (x, .25, .64), .08, .1, 14); post(g, 'ceramic', (x, .25, .74), .04, .5, 12)
        for i in range(9): g.torus('copper', (x, .25, .8 + i * .04), .062, .014, 20, 6)
        g.torus('coil', (x, .25, 1.2), .07, .012, 20, 6); g.ball('trim', (x, .25, 1.27), .05, 14)
        tube(g, 'dark', sag((x, .25, 1.3), (s * .3, .2, 1.62), .12), .012, 6)
    # cables spilling to the floor
    tube(g, 'dark', [(.6, .3, .4), (.75, .4, .3), (.9, .45, .05), (1.1, .3, .025), (1.4, -.1, .025), (1.7, -.2, .025), (2.2, .1, .025)], .025)
    tube(g, 'paint', [(.55, .4, .3), (.7, .55, .15), (.85, .7, .02), (1.3, .8, .02), (1.8, .6, .02), (2.3, .7, .02)], .018)
    tube(g, 'dark', sag((-.6, -.2, .5), (-.45, -.3, .66), -.12), .015, 6)
    # power cell behind
    slab(g, 'paint2', (2.35, .4, 0), (.5, .9, .55)); slab(g, 'dark', (2.35, .4, .55), (.54, .94, .05))
    g.box('screen', (2.35, -.055, .4), (.3, .01, .06))
    for y in (.15, .65): post(g, 'copper', (2.35, y, .6), .04, .08, 10)

def buckle(g):
    w, d, t, h = .15, .11, .022, .022
    for s in (-1, 1):
        slab(g, 'iron', (0, s * (d - t) / 2, 0), (w, t, h)); slab(g, 'iron', (s * (w - t) / 2, 0, 0), (t, d - 2 * t, h))
    slab(g, 'iron', (-.01, 0, .002), (.014, d - 2 * t, h - .004))
    g.beam('iron', (-.01, 0, h), (w / 2 + .005, 0, h + .004), .012, round_=True)

def hall(g):
    # floor and dais
    slab(g, 'floor', (0, 2, -.5), (24, 20, .3))
    post(g, 'stone', (0, .2, -.2), 3.4, .12, 48); post(g, 'stone', (0, .2, -.08), 3.0, .08, 48)
    g.torus('gold', (0, .2, -.005), 2.9, .02, 96, 6)
    # back wall pierced by tall slits, through which the light falls
    Y = 6.5
    slab(g, 'wall', (0, Y, -.2), (24, .6, 1.6))
    slab(g, 'wall', (0, Y, 6.2), (24, .6, 4))
    for i in range(-6, 7):
        slab(g, 'wall', (i * 2.0, Y, 1.4), (1.25, .6, 4.8))
    for i in range(-6, 6):
        for z in (3.0, 4.6): slab(g, 'dark', (i * 2.0 + 1, Y, z), (.8, .1, .08))
        slab(g, 'dark', (i * 2.0 + 1, Y, 1.4), (.06, .1, 4.8))
    slab(g, 'stone', (0, Y - .35, 1.3), (24, .3, .15)); slab(g, 'stone', (0, Y - .4, 6.1), (24, .4, .3))
    # side walls and roof, so that only the slits let light in
    for s in (-1, 1): slab(g, 'wall', (s * 11, 0, -.2), (.6, 16, 10.4))
    slab(g, 'wall', (0, 0, 10), (24, 16, .4))
    # colonnade
    for x in (-7.5, -4.5, 4.5, 7.5):
        for y in (4.2,):
            slab(g, 'stone', (x, y, -.2), (1.1, 1.1, .5)); post(g, 'stone', (x, y, .3), .42, .2, 20)
            post(g, 'stone', (x, y, .5), .34, 6.5, 20, r2=.3); post(g, 'gold', (x, y, 6.6), .33, .12, 20)
            post(g, 'stone', (x, y, 7.0), .32, .5, 20, r2=.5); slab(g, 'stone', (x, y, 7.5), (1.2, 1.2, .3))
    slab(g, 'stone', (0, 4.2, 7.8), (22, 1.0, .6))
    # the Grand Master's empty seat on its steps
    for i in range(3): slab(g, 'stone', (0, 5.2 + i * .2, -.2 + i * .2), (5 - i * .8, 2.4 - i * .4, .2))
    slab(g, 'wood', (0, 5.5, .4), (1.1, .8, .5)); slab(g, 'cloth', (0, 5.45, .9), (.95, .7, .1))
    slab(g, 'wood', (0, 5.9, .4), (1.2, .16, 2.6), taper=(.7, 1)); g.box('gold', (0, 5.81, 2.3), (.5, .04, .5), ry=pi / 4)
    for s in (-1, 1): slab(g, 'wood', (s * .6, 5.5, .4), (.14, .85, .85)); g.ball('gold', (s * .6, 5.1, 1.3), .09, 12)
    for s in (-1, 1):
        drape(g, 'drape', s * 3.0, 5.9, 7.6, 1.6, 7.6, 6, .1, tie=.5)
        g.cyl('gold', (s * 3.0, 5.9, 7.65), .04, 2.0, n=8, axis='x')
    # ancestral stelae
    for s in (-1, 1):
        for k, x in enumerate((6.0, 9.0)):
            slab(g, 'stone', (s * x, 5.6, -.2), (1.0, .7, .6)); slab(g, 'stone', (s * x, 5.6, .4), (.7, .4, 2.4 - k * .4), taper=(.7, .8))
            g.cyl('gold', (s * x, 5.4, 1.9), .2, .06, n=20, axis='y')

def brazier(g):
    for k in range(3):
        a = k / 3 * 2 * pi; g.beam('dark', (.35 * math.cos(a), .35 * math.sin(a), 0), (.08 * math.cos(a), .08 * math.sin(a), 1.0), .05, round_=True)
    g.torus('dark', (0, 0, .45), .23, .02, 24, 6)
    g.lathe('gold', [(.08, .95), (.3, 1.05), (.42, 1.25), (.39, 1.27), (.28, 1.12), (.05, 1.06)], n=24)
    g.ball('lamp', (0, 0, 1.12), .3, 14, (1, 1, .45), half=True)

def urn(g):
    g.lathe('ceramic', [(.12, 0), (.14, .04), (.24, .25), (.26, .4), (.18, .58), (.1, .66), (.13, .74), (.1, .74), (.08, .66)], n=20)
    g.torus('gold', (0, 0, .4), .26, .012, 24, 6)

def ingots(g):
    for l in range(3):
        for i in range(3 - l):
            o = (i - (2 - l) / 2) * .13
            if l % 2: slab(g, 'iron', (o, 0, l * .07), (.11, .34, .07), taper=(.8, .9))
            else: slab(g, 'iron', (0, o, l * .07), (.34, .11, .07), taper=(.9, .8))

def toolbox(g):
    slab(g, 'paint', (0, 0, 0), (.6, .3, .26)); slab(g, 'paint', (0, 0, .26), (.62, .32, .06), taper=(1, .7))
    g.beam('dark', (-.12, 0, .36), (.12, 0, .36), .025, round_=True)
    for x in (-.12, .12): slab(g, 'dark', (x, 0, .31), (.02, .03, .06))
    for x in (-.2, .2): g.box('trim', (x, -.165, .25), (.05, .02, .07))

def spool(g):
    for z in (0, .26): post(g, 'wood', (0, 0, z), .25, .03, 20)
    post(g, 'dark', (0, 0, .03), .17, .23, 20)

# ------------------------------------------------------------------ the lounge of the Far Star
def projector(g):
    post(g, 'dark', (0, 0, -.6), 4.6, .3, 64, r2=4.4); post(g, 'metal', (0, 0, -.3), 4.2, .22, 64)
    g.torus('screen', (0, 0, -.3), 4.3, .03, 96, 6); g.torus('screen', (0, 0, -.08), 3.95, .015, 96, 6)
    post(g, 'floor', (0, 0, -.08), 3.9, .08, 64)
    for k in range(16):
        a = k / 16 * 2 * pi; slab(g, 'trim', (4.1 * math.cos(a), 4.1 * math.sin(a), -.1), (.2, .1, .06), rz=a)
    slab(g, 'stone', (0, 0, -.8), (40, 40, .2))

def lounge(g):
    # a curved bulkhead closing the back of the set
    n = 9
    for i in range(n):
        a = math.radians(20 + i * 140 / (n - 1)); x, y = 3.6 * math.cos(a), 3.6 * math.sin(a)
        with under(g, at(x, y, 0, rz=a - pi / 2)):
            if i == 6:  # doorway
                for s in (-1, 1): slab(g, 'metal', (s * .5, 0, 0), (.22, .2, 3.0))
                slab(g, 'metal', (0, 0, 2.3), (1.2, .2, .7)); g.box('lamp', (0, -.11, 2.42), (.5, .03, .06))
                slab(g, 'dark', (0, .5, 0), (1.2, .1, 2.4)); slab(g, 'dark', (0, .25, -.02), (1.2, .6, .03))
                for s in (-1, 1): slab(g, 'dark', (s * .45, .25, 0), (.08, .6, 2.4))
                continue
            slab(g, 'metal', (0, .05, 0), (1.14, .16, 3.0))
            slab(g, 'dark', (.57, -.02, 0), (.1, .22, 3.1))
            slab(g, 'paint2', (0, -.05, .15), (.95, .06, .75))
            if i in (1, 5):
                g.cyl('trim', (0, -.05, 1.75), .36, .08, n=28, axis='y'); g.cyl('screen', (0, -.095, 1.75), .29, .01, n=28, axis='y')
            else:
                slab(g, 'paint', (0, -.05, 1.15), (.95, .05, 1.1))
            slab(g, 'dark', (0, -.08, 2.5), (1.1, .2, .12))
            with bev(g, .004):
                for k in range(4): g.box('dark', (0, -.085, 2.7 + k * .06), (.7, .02, .025))
    for z, r in ((2.95, .05), (3.08, .035)):
        tube(g, 'copper' if z < 3 else 'trim', [(3.42 * math.cos(math.radians(a)), 3.42 * math.sin(math.radians(a)), z) for a in range(18, 164, 6)], r)
    # drapes drawn back beside the ports
    for a in (math.radians(128), math.radians(90)):
        with under(g, at(3.4 * math.cos(a), 3.4 * math.sin(a), 0, rz=a - pi / 2)): drape(g, 'drape', 0, -.12, 2.5, .5, 2.3, 4, .05, 24, 6, tie=.6)

def wallamp(g):
    g.box('dark', (0, 0, 0), (.3, .06, .5)); g.cyl('lamp', (0, -.1, 0), .09, .36, n=16)
    for z in (-.2, .2): g.cyl('trim', (0, -.1, z), .11, .04, n=16)

def table(g):
    post(g, 'dark', (0, 0, 0), .35, .05, 24, r2=.3); post(g, 'trim', (0, 0, .05), .06, .68, 12)
    post(g, 'wood', (0, 0, .73), .6, .05, 36); g.torus('trim', (0, 0, .755), .6, .02, 48, 6)
    post(g, 'ceramic', (.2, .1, .78), .04, .1, 14, r2=.045); post(g, 'ceramic', (-.25, -.15, .78), .04, .1, 14, r2=.045)
    for i in range(5): slab(g, 'ceramic', (-.1 + i * .05, .2 + (i % 2) * .03, .78 + i * .002), (.06, .09, .002), rz=i * .4)

def chair(g):
    post(g, 'dark', (0, 0, 0), .25, .04, 18, r2=.2); post(g, 'trim', (0, 0, .04), .04, .38, 10)
    slab(g, 'seat', (0, 0, .42), (.5, .5, .1)); g.box('seat', (0, .25, .78), (.5, .09, .55), rx=-.15)

def locker(g):
    slab(g, 'metal', (0, 0, 0), (.9, .5, 1.9))
    for s in (-1, 1):
        slab(g, 'paint2', (s * .22, -.26, .08), (.4, .03, 1.74)); g.box('trim', (s * .06, -.285, 1.0), (.02, .03, .2))
        with bev(g, .003):
            for k in range(4): g.box('dark', (s * .22, -.278, 1.5 + k * .05), (.25, .01, .02))

def console(g):
    slab(g, 'dark', (0, 0, 0), (.8, .45, .95), taper=(.95, .8))
    with under(g, at(0, 0, 1.08, rx=.55)): g.box('metal', (0, 0, 0), (.9, .55, .1)); g.box('screen', (0, 0, .055), (.76, .42, .02))

def case(g):
    slab(g, 'paint', (0, 0, 0), (.7, .45, .4))
    for x in (-.25, .25): slab(g, 'dark', (x, 0, -.005), (.06, .47, .41))
    g.box('trim', (0, -.235, .3), (.12, .02, .06))

def blaster(g):
    # barrel along -y, grip at the origin
    g.box('dark', (0, -.06, .05), (.032, .17, .04)); g.cyl('trim', (0, -.18, .052), .012, .08, n=12, axis='y')
    for i in range(3): g.cyl('copper', (0, -.16 - i * .022, .052), .017, .01, n=12, axis='y')
    g.box('wood', (0, .005, -.005), (.028, .04, .1), rx=-.25); g.cyl('coil', (0, -.222, .052), .009, .006, n=10, axis='y')
    g.box('trim', (0, -.05, .073), (.012, .1, .008))

def badge(g): g.cyl('gold', (0, 0, 0), .035, .012, n=6, axis='y', smooth=False)

if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]
    reset(5); pk = Pack(SLOTS)
    lit = ('glow', 'lamp', 'coil', 'anode', 'screen')
    def add(name, f, b=.008, reach=.5, ground=0, **kw):
        g = Model(bevel=b, seg=kw.pop('seg', 1)); f(g)
        pk.add(name, g, reach=reach, ground=ground, noao=lit, nobevel=lit, **{'rays': 20, **kw})
    add('transmuter', transmuter, .008, .5, seg=2, meta={'anode': three((0, .02, ANODE))})
    add('buckle', buckle, .004, .05)
    add('hall', hall, .03, 2.5, ground=None, rays=12)
    add('brazier', brazier, .01, .5); add('urn', urn); add('ingots', ingots, .006, .2); add('toolbox', toolbox, .008, .3); add('spool', spool)
    add('projector', projector, .02, 1, ground=None, rays=10)
    add('lounge', lounge, .015, 1.2, rays=14)
    add('wallamp', wallamp, .006, .2, ground=None)
    add('table', table); add('chair', chair, .02, .4, seg=2); add('locker', locker, .01, .6); add('console', console, .01, .5); add('case', case)
    add('blaster', blaster, .004, .1, ground=None); add('badge', badge, .003, .05, ground=None)
    pk.save(os.path.join(out, 'props.bin'))
