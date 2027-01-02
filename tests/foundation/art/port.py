# blender -b --python port.py -- <assets dir>
# The kit of buildings, props, plants, rocks and people from which js/gfx/site.js
# assembles a landing site on every world. Metres, z up, fronts face -y.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise
from kit import reset, at, section
from mesh import Model, Pack, under, bev

pi = math.pi
SLOTS = ['wall', 'wall2', 'stone', 'metal', 'dark', 'trim', 'gold', 'paint', 'paint2', 'glow', 'lamp', 'glass', 'facade', 'cloth', 'cloth2',
         'leaf', 'bark', 'rock', 'ice', 'skin', 'hair', 'coat', 'wood', 'crystal', 'roof', 'screen']
KIT = {}
def piece(bevel=.03, reach=1.5, **kw):
    def deco(f): KIT[f.__name__] = (f, bevel, reach, kw); return f
    return deco

R = random.Random(4)

# ------------------------------------------------------------------ helpers
def ring(n, r, f, a0=0.):
    for i in range(n):
        a = a0 + i / n * 2 * pi; f(i, a, r * math.cos(a), r * math.sin(a))

def ngon(r, n, a0=0.): return [(r * math.cos(a0 + i / n * 2 * pi), r * math.sin(a0 + i / n * 2 * pi)) for i in range(n)]

def slab(g, m, c, s, **k):
    """Box standing on c."""
    g.box(m, (c[0], c[1], c[2] + s[2] / 2), s, **k)

def post(g, m, c, r, h, n=16, r2=None, **k): g.cyl(m, (c[0], c[1], c[2] + h / 2), r, h, n=n, r2=r2, **k)

def rail(g, m, a, b, h=1.05, gap=1.5, w=.05):
    a, b = Vector(a), Vector(b); L = (b - a).length; n = max(1, round(L / gap))
    with bev(g, 0):
        for i in range(n + 1):
            p = a.lerp(b, i / n); g.box(m, (p.x, p.y, p.z + h / 2), (w, w, h))
        for z in (h, h * .5): g.beam(m, a + Vector((0, 0, z)), b + Vector((0, 0, z)), w)

def stairs(g, m, x, y, z, w, n, rise=.18, run=.32, d=-1):
    for i in range(n):
        h = rise * (n - i); slab(g, m, (x, y + d * (i + .5) * run, z), (w, run, h))

def column(g, m, x, y, z, h, r, cap='stone', n=16):
    slab(g, cap, (x, y, z), (r * 2.7, r * 2.7, r * .6))
    post(g, cap, (x, y, z + r * .6), r * 1.25, r * .35, n)
    post(g, m, (x, y, z + r * .95), r, h - r * 2.2, n, r2=r * .86)
    post(g, cap, (x, y, z + h - r * 1.25), r * .9, r * .7, n, r2=r * 1.3)
    slab(g, cap, (x, y, z + h - r * .55), (r * 2.8, r * 2.8, r * .55))

def windows_row(g, x0, x1, y, z, n, w, h, frame='trim', lit=.6, depth=.12):
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        g.box('glow' if R.random() < lit else 'glass', (x, y, z), (w, depth, h))
        with bev(g, .01):
            g.box(frame, (x, y - .04, z - h / 2 - .06), (w + .3, depth + .2, .12)); g.box(frame, (x, y - .02, z + h / 2 + .06), (w + .2, depth + .1, .12))
            g.box(frame, (x, y - .03, z), (.06, depth + .06, h))

def mast(g, x, y, z, h, r=.08):
    post(g, 'trim', (x, y, z), r, h, 8, r2=r * .3)
    with bev(g, 0):
        for k in (.55, .7, .85): g.box('trim', (x, y, z + h * k), (h * .25 * (1.2 - k), .04, .04))
    g.ball('lamp', (x, y, z + h), r * 1.6, 8)

def dish(g, x, y, z, r, tilt=.7, rz=0.):
    post(g, 'dark', (x, y, z), r * .12, r * .8, 8)
    T = at(x, y, z + r * .8, rz=rz, rx=tilt)
    prof = [(r * t, r * .45 * t * t) for t in np.linspace(.05, 1, 6)]
    g.lathe('metal', prof + [(a, b - r * .06) for a, b in reversed(prof)] + [prof[0]], n=20, M=T, cap=False)
    g.cyl('trim', (0, 0, r * .4), r * .03, r * .8, n=6, M=T)

def vent(g, x, y, z, s=1.):
    slab(g, 'metal', (x, y, z), (1.6 * s, 1.1 * s, .9 * s))
    with bev(g, 0):
        for i in range(5): g.box('dark', (x, y - .56 * s, z + (.2 + i * .13) * s), (1.3 * s, .05, .06 * s))
    post(g, 'dark', (x, y, z + .9 * s), .4 * s, .12 * s, 14)

def dome(g, m, c, r, hz=1., n=32, ribs=0, rib='gold'):
    g.ball(m, c, r, n, (1, 1, hz), half=True)
    for i in range(ribs):
        a = i / ribs * 2 * pi; pts = [(c[0] + r * 1.01 * math.cos(t) * math.cos(a), c[1] + r * 1.01 * math.cos(t) * math.sin(a), c[2] + r * hz * 1.01 * math.sin(t)) for t in np.linspace(0, 1.45, 8)]
        for p, q in zip(pts, pts[1:]): g.beam(rib, p, q, r * .035, round_=True, n=6)

# ------------------------------------------------------------------ port
@piece(.05, 4)
def pad(g):
    """Octagonal landing platform, 30 m across."""
    g.prism('wall2', ngon(16.2, 8, pi / 8), -1.5, -.3)
    g.prism('wall', ngon(15.4, 8, pi / 8), -.3, 0)
    for i in range(8):
        a = i * pi / 4; ap = 15.4 * math.cos(pi / 8)
        with under(g, at(rz=a)):
            for k in (-1, 0, 1):
                with bev(g, .01): slab(g, 'dark', (ap - .45, k * 3.6, -.02), (.4, 1.3, .1))
                g.box('lamp', (ap - .45, k * 3.6, .09), (.16, 1.0, .04))
            g.box('paint2', (ap + .01, 0, -.15), (.04, 9, .1))

@piece(.02, .8)
def strut(g):
    """Landing leg, 3 m."""
    post(g, 'dark', (0, 0, 0), .55, .14, 16, r2=.45)
    post(g, 'trim', (0, 0, .14), .13, 1.6, 12); post(g, 'metal', (0, 0, 1.5), .22, 1.6, 12)
    post(g, 'paint', (0, 0, 1.5), .25, .2, 12)
    g.beam('dark', (0, 0, 1.2), (.9, 0, 3.0), .12, round_=True)

@piece(.08, 8, rays=20)
def terminal(g):
    """Arrivals hall with a deep canopy and a glazed front."""
    slab(g, 'wall2', (0, 0, -1), (34, 16, 2))
    stairs(g, 'wall2', 0, -8, 0, 14, 5, .2, .4)
    slab(g, 'wall', (0, 2, 1), (30, 10, 7))
    g.box('glass', (0, -3.05, 4.2), (24, .2, 5.6))
    for i in range(13):
        x = -12 + i * 2; g.box('trim', (x, -3.2, 4.2), (.18, .3, 5.8))
        if i < 12 and R.random() < .7: g.box('glow', (x + 1, -3.17, 5.6), (1.5, .05, 1.6))
    g.box('trim', (0, -3.2, 4.4), (24, .25, .16))
    slab(g, 'dark', (0, -3.2, 1), (4.4, .4, 3.2)); g.box('glow', (0, -3.42, 2.5), (3.6, .05, 2.8))
    # canopy on raked piers
    slab(g, 'wall', (0, -1, 8), (36, 18, 1.0), taper=(1.03, 1.06))
    slab(g, 'roof', (0, -1, 9), (34, 16, .5), taper=.97)
    g.box('gold', (0, -10.3, 8.5), (36.5, .15, .25))
    for x in (-15, -9, 9, 15):
        g.prism('wall', [(-.5, 0), (.5, 0), (.9, 7), (-.1, 7)], -.5, .5, M=at(x, -7.5, 1) @ Matrix(((0, 0, 1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    for i in range(8): g.box('lamp', (-14 + i * 4, -6.5, 7.97), (2.2, .3, .08))
    # upper storey and roof plant
    slab(g, 'facade', (-4, 3, 9.5), (16, 8, 5)); slab(g, 'wall', (-4, 3, 14.5), (17, 9, .6))
    slab(g, 'wall', (8, 2, 9.5), (6, 7, 3.2)); vent(g, 8, 2, 12.7, 1.6); vent(g, 13, 3, 9.5, 1.4)
    mast(g, -9, 4, 15, 9, .15); dish(g, 1, 3, 15.1, 2.2)
    for sd in (-1, 1):
        for k in range(5): slab(g, 'wall2', (sd * 15.2, -2 + k * 2, 1), (.8, .6, 7))
        slab(g, 'paint', (sd * 13.5, -3.1, 1), (2.4, .3, 7))

@piece(.08, 8, rays=20)
def control(g):
    """Control tower."""
    g.prism('wall2', ngon(6, 8, pi / 8), -1, 1.5)
    slab(g, 'wall', (0, 0, 1.5), (8, 8, 5), taper=.8)
    g.box('dark', (0, -3.75, 3), (2.4, .8, 3)); g.box('glow', (0, -4.17, 3), (1.8, .05, 2.5))
    post(g, 'wall', (0, 0, 6.5), 2.6, 20, 20, r2=2.0)
    for i in range(4):
        with under(g, at(rz=i * pi / 2 + pi / 4)):
            g.prism('wall2', [(1.8, 0), (4.2, 0), (2.3, 16), (1.8, 18)], -.35, .35, M=at(0, 0, 6) @ Matrix.Rotation(pi / 2, 4, 'X'))
    for z in (11, 16, 21): post(g, 'trim', (0, 0, z), 2.62 - (z - 6.5) * .03, .4, 20)
    g.box('glow', (0, -2.35, 16), (.35, .5, 14), rx=-.03)
    post(g, 'wall', (0, 0, 25), 2.2, 3.5, 24, r2=6)
    post(g, 'dark', (0, 0, 28.5), 6.2, .8, 24)
    post(g, 'glass', (0, 0, 29.3), 5.6, 3.4, 24, r2=6.6)
    post(g, 'glow', (0, 0, 30.2), 5.9, .5, 24, r2=6.05)
    ring(12, 6.1, lambda i, a, x, y: g.beam('trim', (x * .92, y * .92, 29.3), (x * 1.09, y * 1.09, 32.7), .18))
    post(g, 'wall', (0, 0, 32.7), 7, .9, 24, r2=6.4); post(g, 'gold', (0, 0, 32.6), 7.05, .18, 24)
    post(g, 'metal', (0, 0, 33.6), 3.5, 1.6, 16, r2=2.5)
    mast(g, 0, 0, 35, 10, .2); mast(g, 3.5, 1, 33.6, 5); dish(g, -3.6, -1, 33.6, 1.6, .9, 2)
    ring(8, 6.6, lambda i, a, x, y: g.ball('lamp', (x, y, 33.7), .18, 6))

@piece(.08, 8, rays=20)
def hangar(g):
    """Barrel-vaulted hangar, doors half open."""
    W, D, H = 13, 26, 11
    arc = [(W * math.cos(t), H * math.sin(t) ** .8) for t in np.linspace(0, pi, 17)]
    inner = [(x * .95, z * .94) for x, z in arc]
    def shell(m, y0, y1, o, i_):
        V, F = [], []; n = len(o)
        for (xo, zo), (xi, zi) in zip(o, i_): V += [(xo, y0, zo), (xo, y1, zo), (xi, y1, zi), (xi, y0, zi)]
        for k in range(n - 1):
            a, b = k * 4, k * 4 + 4
            F += [(a, b, b + 1, a + 1), (a + 3, a + 2, b + 2, b + 3), (a, a + 3, b + 3, b), (a + 1, b + 1, b + 2, a + 2)]
        F += [(0, 1, 2, 3), ((n - 1) * 4 + 3, (n - 1) * 4 + 2, (n - 1) * 4 + 1, (n - 1) * 4)]
        g.add(m, V, F, smooth=True)
    shell('roof', -D / 2, D / 2, arc, inner)
    for k in range(6):
        y = -D / 2 + k * D / 5
        shell('metal', y - .4, y + .4, [(x * 1.03, z * 1.04) for x, z in arc], [(x * .99, z * .99) for x, z in arc])
    X = Matrix.Rotation(pi / 2, 4, 'X')
    g.prism('dark', inner, -(D / 2), -(D / 2) + .5, M=X)
    slab(g, 'wall2', (0, 0, -.6), (W * 2 + 2, D + 2, .7))
    for sd in (-1, 1):
        slab(g, 'metal', (sd * 8.6, -D / 2 + .6, 0), (7, .5, 8.6))
        for k in range(6): g.box('dark', (sd * 8.6, -D / 2 + .3, 1 + k * 1.4), (6.6, .15, .12))
        g.box('paint', (sd * 5.4, -D / 2 + .3, 4.3), (.6, .6, 8.6))
        slab(g, 'wall', (sd * (W + .6), 0, 0), (2.4, D, 2.2))
        for k in range(5): slab(g, 'wall2', (sd * (W + 1), -10 + k * 5.2, 0), (3, 1.2, 4.5), taper=(.5, .8))
    g.box('metal', (0, -D / 2 + .6, 9.4), (22, .6, 1.8), taper=(.6, 1))
    for k in range(5): g.box('glow', (0, -8 + k * 4.5, 9.6), (8, .4, .15))
    g.box('glow', (0, D / 2 - .6, 5), (10, .1, 3)); g.box('lamp', (0, -D / 2 + .2, 8.6), (9, .2, .2))
    slab(g, 'wall', (W + 5, 3, 0), (6, 12, 4.5)); slab(g, 'roof', (W + 5, 3, 4.5), (6.6, 12.6, .4))
    vent(g, W + 5, 5, 4.9, 1.5)

@piece(.05, 5, rays=20)
def gantry(g):
    """Fuelling gantry."""
    for x in (-1.5, 1.5):
        for y in (-1.5, 1.5): slab(g, 'paint', (x, y, 0), (.35, .35, 16))
    with bev(g, 0):
        for k in range(5):
            z = k * 3.2
            for (a, b) in (((-1.5, -1.5), (1.5, -1.5)), ((1.5, -1.5), (1.5, 1.5)), ((1.5, 1.5), (-1.5, 1.5)), ((-1.5, 1.5), (-1.5, -1.5))):
                g.beam('metal', (*a, z), (*b, z + 3.2), .14); g.beam('metal', (*a, z + 3.2), (*b, z + 3.2), .18)
    for z in (6.4, 12.8, 16):
        slab(g, 'dark', (0, 0, z), (4.4, 4.4, .2)); rail(g, 'trim', (-2.2, -2.2, z + .2), (2.2, -2.2, z + .2)); rail(g, 'trim', (-2.2, 2.2, z + .2), (2.2, 2.2, z + .2))
    slab(g, 'metal', (-6, 0, 12), (8, 1.2, 1)); g.beam('trim', (-1.5, 0, 16), (-9, 0, 13), .12, round_=True)
    g.cyl('dark', (0, 0, 8), .3, 16, n=10); g.cyl('trim', (.6, .5, 8), .18, 16, n=8)
    slab(g, 'wall2', (0, 0, -.5), (5, 5, 1)); g.ball('lamp', (0, 0, 16.6), .3, 8); g.box('lamp', (-10, 0, 12.5), (.2, .8, .4))

@piece(.05, 5)
def tanks(g):
    for i, x in enumerate((-4, 4)):
        post(g, 'wall2', (x, 0, -.5), 3.6, 1.2, 24)
        post(g, 'metal', (x, 0, .7), 3.2, 8 - i * 2, 28)
        dome(g, 'metal', (x, 0, 8.7 - i * 2), 3.2, .4, 28)
        for z in (2.5, 5.5): post(g, 'trim', (x, 0, z), 3.28, .25, 28)
        post(g, 'paint', (x, 0, 6.6 - i * 2 + .3), 3.24, .9, 28)
        with bev(g, 0):
            for k in range(int(20 - i * 6)): g.box('dark', (x, -3.4, 1 + k * .35), (.6, .04, .04))
            for s in (-.3, .3): g.box('dark', (x + s, -3.4, 4.5 - i), (.05, .05, 7.4 - i * 2))
    g.beam('trim', (-4, 0, 3), (4, 0, 3), .5, round_=True, n=12); g.beam('dark', (-1, -2.5, .5), (8, -2.5, .5), .4, round_=True, n=10)
    slab(g, 'paint2', (0, -2.6, 0), (1.2, 1, 1.4))

# ------------------------------------------------------------------ civic
@piece(.08, 8, rays=20)
def rotunda(g):
    """Domed hall on a stepped drum: observatory, library or temple."""
    post(g, 'stone', (0, 0, -1), 17, 1.8, 40)
    for i in range(3): post(g, 'stone', (0, 0, .8 + i * .45), 16.2 - i * .8, .45, 40)
    z = .8 + 3 * .45
    post(g, 'wall', (0, 0, z), 11, 9, 40)
    ring(20, 13.2, lambda i, a, x, y: column(g, 'stone', x, y, z, 9, .55))
    ring(20, 11.05, lambda i, a, x, y: g.box('glow' if i % 3 else 'dark', (x, y, z + 4.2), (.2, 1.3, 5), rz=a), pi / 20)
    post(g, 'stone', (0, 0, z + 9), 14.2, 1.4, 40); post(g, 'gold', (0, 0, z + 9.5), 14.3, .3, 40)
    post(g, 'wall', (0, 0, z + 10.4), 11.5, 3, 40)
    ring(24, 11.55, lambda i, a, x, y: g.box('glow', (x, y, z + 11.9), (.2, .8, 1.4), rz=a))
    dome(g, 'roof', (0, 0, z + 13.4), 11.5, .85, 40, 16, 'gold')
    top = z + 13.4 + 11.5 * .85
    post(g, 'stone', (0, 0, top - .6), 1.8, 3, 16); post(g, 'glow', (0, 0, top + .4), 1.85, 1.2, 16)
    dome(g, 'gold', (0, 0, top + 2.4), 2, 1, 16); post(g, 'gold', (0, 0, top + 4), .3, 7, 8, r2=.03)

@piece(.06, 6, rays=20)
def temple(g):
    """Porticoed hall of the old kingdoms."""
    slab(g, 'stone', (0, 0, -1), (21, 29, 1.5))
    for i in range(3): slab(g, 'stone', (0, 0, .5 + i * .4), (20 - i, 28 - i, .4))
    z = 1.7
    slab(g, 'wall', (0, 2, z), (12, 18, 9))
    g.box('dark', (0, -7.05, z + 3.2), (4, .3, 6.4)); g.box('glow', (0, -7.22, z + 3), (3, .05, 5.6)); g.box('gold', (0, -7.2, z + 6.7), (5, .4, .5))
    for i in range(6):
        x = -7.5 + i * 3; column(g, 'stone', x, -11.5, z, 9, .6); column(g, 'stone', x, 11.5, z, 9, .6)
    for j in range(1, 8):
        for sd in (-1, 1): column(g, 'stone', sd * 7.5, -11.5 + j * 23 / 8, z, 9, .6)
    slab(g, 'stone', (0, 0, z + 9), (17.4, 25.4, 1.3)); slab(g, 'paint', (0, 0, z + 10.3), (17, 25, .9)); slab(g, 'stone', (0, 0, z + 11.2), (18, 26, .5))
    X = Matrix.Rotation(pi / 2, 4, 'X')
    g.prism('roof', [(-9, 0), (9, 0), (0, 4.2)], -13, 13, M=at(0, 0, z + 11.7) @ X)
    g.prism('stone', [(-7, .3), (7, .3), (0, 3.5)], 12.9, 13.15, M=at(0, 0, z + 11.7) @ X)
    g.cyl('gold', (0, -13.25, z + 13.3), 1.1, .3, n=24, axis='y')
    for x, zz in ((-8.6, 0), (8.6, 0), (0, 4.1)): post(g, 'gold', (x, -12.6, z + 11.7 + zz), .4, 1.8, 8, r2=.05)

@piece(.06, 6, rays=20)
def spire(g):
    """Stepped ziggurat spire."""
    z = -1; w = 16
    for i, h in enumerate((7, 6, 6, 8, 10)):
        slab(g, 'wall' if i % 2 == 0 else 'stone', (0, 0, z), (w, w, h), taper=.9)
        slab(g, 'gold' if i == 4 else 'wall2', (0, 0, z + h), (w * .96, w * .96, .6))
        for k in range(4):
            with under(g, at(rz=k * pi / 2)):
                n = max(1, int(w / 4))
                for j in range(n):
                    x = (j - (n - 1) / 2) * 3.2
                    g.box('glow' if (i + j + k) % 3 else 'dark', (x, -w * .478, z + h * .55), (1.1, .5, h * .55), rx=-math.atan(w * .05 / h))
                slab(g, 'wall2', (w * .47, -w * .47, z), (1.2, 1.2, h + 1.2), taper=.6)
        z += h + .6; w *= .74
    post(g, 'gold', (0, 0, z), w * .4, 14, 12, r2=.05); g.ball('crystal', (0, 0, z + 3), 1.3, 12)

@piece(.05, 4)
def obelisk(g):
    slab(g, 'stone', (0, 0, -.5), (5, 5, 1.3)); slab(g, 'stone', (0, 0, .8), (3.8, 3.8, .8))
    slab(g, 'wall', (0, 0, 1.6), (2.4, 2.4, 14), taper=.6)
    slab(g, 'gold', (0, 0, 15.6), (1.44, 1.44, 2.2), taper=.03)
    for k in range(4):
        with under(g, at(rz=k * pi / 2)): g.box('lamp', (0, -1.0, 8), (.14, .5, 9), rx=-.034)

@piece(.05, 5, rays=20)
def hab(g):
    """Terrace of dwellings."""
    slab(g, 'wall2', (0, 0, -1), (18, 10, 1.6))
    for i, (x, w, h) in enumerate(((-6, 6, 7), (0, 6, 10), (6, 6, 8.2))):
        d = 9 - (i % 2)
        slab(g, 'wall' if i != 1 else 'stone', (x, 0, .6), (w - .1, d, h))
        slab(g, 'wall2', (x, 0, .6 + h), (w + .3, d + .4, .45))
        slab(g, 'roof', (x, .5, 1.05 + h), (w * .6, d * .5, 1.2), taper=.8)
        for f in range(int(h // 3.2)):
            windows_row(g, x - w / 2 + .4, x + w / 2 - .4, -d / 2 - .02, .6 + 1.9 + f * 3.2, 2 if f or i == 1 else 2, 1.3, 1.7, lit=.55)
        if i != 1:
            slab(g, 'wall2', (x, -d / 2 - .7, 3.7), (4, 1.4, .2)); rail(g, 'trim', (x - 2, -d / 2 - 1.35, 3.9), (x + 2, -d / 2 - 1.35, 3.9))
        g.box('cloth' if i % 2 else 'cloth2', (x, -d / 2 - .9, 3.3), (4.6, 1.9, .06), rx=.3)
    post(g, 'wall2', (7.5, 2.5, 9), .5, 3.5, 10); mast(g, 1, 1, 12, 4)

@piece(.05, 5, rays=20)
def block(g):
    """Mid-rise of offices."""
    slab(g, 'wall2', (0, 0, -1), (16, 14, 5)); g.box('glow', (0, -7.02, 2), (12, .1, 2.2))
    slab(g, 'wall', (0, -7.5, 3.6), (13, 2.4, .4))
    slab(g, 'facade', (0, 0, 4), (14, 12, 18))
    for x in (-7, 7):
        for y in (-6, 6): slab(g, 'wall', (x, y, 4), (1.4, 1.4, 19.5))
    for z in (10, 16, 22): slab(g, 'wall', (0, 0, z), (15, 13, .6))
    with bev(g, .02):
        for x in (-3.5, 0, 3.5):
            for s in (-1, 1): slab(g, 'wall', (x, s * 6.15, 4), (.4, .6, 18))
        for y in (-3, 0, 3):
            for s in (-1, 1): slab(g, 'wall', (s * 7.15, y, 4), (.6, .4, 18))
    rail(g, 'trim', (-7.3, -6.3, 22.6), (7.3, -6.3, 22.6), 1, 2.4, .08)
    slab(g, 'facade', (1, 1, 22.6), (9, 8, 6)); slab(g, 'wall', (1, 1, 28.6), (10, 9, .7))
    vent(g, -4.5, -3.5, 22.6, 1.3); mast(g, 3, 2, 29.3, 8, .15); post(g, 'metal', (-1.5, 2, 29.3), 1.4, 2.5, 14)

@piece(.1, 10, rays=12)
def tower_a(g):
    """Skyline: setback tower."""
    z = 0; w = 30
    for h in (60, 45, 35, 25):
        slab(g, 'facade', (0, 0, z), (w, w, h)); slab(g, 'wall', (0, 0, z + h), (w + 2, w + 2, 2.5))
        for sx in (-1, 1):
            for sy in (-1, 1): slab(g, 'wall', (sx * w / 2, sy * w / 2, z), (2.4, 2.4, h + 5), taper=.7)
        z += h + 2.5; w *= .74
    slab(g, 'gold', (0, 0, z), (w, w, 14), taper=.2); post(g, 'trim', (0, 0, z + 14), .8, 30, 6, r2=.1); g.ball('lamp', (0, 0, z + 44), 1.2, 6)

@piece(0, 10, rays=12)
def tower_b(g):
    """Skyline: tapering round tower with collars."""
    post(g, 'facade', (0, 0, 0), 16, 150, 20, r2=9)
    for z in (40, 80, 120):
        r = 16 - 7 * z / 150; post(g, 'wall', (0, 0, z), r + .5, 4, 20, r2=r + 5); post(g, 'glow', (0, 0, z + 4), r + 4.6, 1.5, 20)
    post(g, 'wall', (0, 0, 150), 10, 6, 20, r2=6); dome(g, 'gold', (0, 0, 156), 6, 1.6, 16); post(g, 'trim', (0, 0, 164), .6, 26, 6, r2=.1)

@piece(.1, 10, rays=12)
def tower_c(g):
    """Skyline: twin slabs joined by bridges."""
    for sd in (-1, 1):
        slab(g, 'facade', (sd * 13, 0, 0), (16, 24, 120 + sd * 15), taper=(.8, .9)); slab(g, 'wall', (sd * 13, 0, 120 + sd * 15), (13, 22, 8), taper=(.3, .8))
        slab(g, 'wall', (sd * 21.5, 0, 0), (3, 8, 100), taper=(.4, .6))
    for z in (45, 85): slab(g, 'wall', (0, 0, z), (14, 8, 5)); g.box('glow', (0, -4.1, z + 2.5), (10, .3, 1.6))

@piece(.1, 10, rays=12)
def tower_ruin(g):
    """Skyline: a sheared, burnt-out tower."""
    r = random.Random(3); z = 0; w = 26
    for i in range(6):
        slab(g, 'wall2', (r.uniform(-1, 1), 0, z), (w, w * .9, 14)); slab(g, 'dark', (0, 0, z + 12), (w + 1, w * .9 + 1, 2)); z += 14; w -= 1.2
    for i in range(7):
        h = r.uniform(6, 30); slab(g, 'wall2', (r.uniform(-8, 8), r.uniform(-7, 7), z - 2), (r.uniform(3, 8), r.uniform(3, 8), h), taper=.5, rx=r.uniform(-.1, .1))
    for i in range(6): g.beam('dark', (r.uniform(-8, 8), r.uniform(-8, 8), z - 2), (r.uniform(-12, 12), r.uniform(-12, 12), z + r.uniform(15, 35)), .6)

@piece(.06, 6, rays=20)
def reactor(g):
    """Atomic power house."""
    g.prism('wall2', ngon(10, 6), -1, 1)
    post(g, 'wall', (0, 0, 1), 7, 6, 32, r2=6)
    g.ball('metal', (0, 0, 10), 6.2, 32)
    for z, r in ((8, 6.3), (10, 6.6), (12, 6.3)): g.torus('trim', (0, 0, z), r, .3, 40, 8)
    post(g, 'screen', (0, 0, 6.6), 6.3, .8, 32)
    post(g, 'trim', (0, 0, 15.8), 1.2, 8, 12, r2=.5)
    for k in range(5): post(g, 'gold', (0, 0, 17 + k * 1.2), 1.8 - k * .2, .3, 16)
    g.ball('screen', (0, 0, 24.3), .9, 12)
    def f(i, a, x, y):
        post(g, 'wall', (x, y, 1), .9, 9, 10, r2=.6); g.ball('screen', (x, y, 10.5), .6, 10)
        g.beam('dark', (x, y, 4), (x * .6, y * .6, 5), .7, round_=True)
    ring(6, 9, f, pi / 6)

@piece(.05, 4)
def pylon(g):
    """Field pylon."""
    g.prism('wall2', ngon(1.8, 6), -.5, .8)
    post(g, 'metal', (0, 0, .8), .9, 9, 12, r2=.45)
    for k in range(3):
        with under(g, at(rz=k * 2 * pi / 3)): g.prism('wall', [(.4, 0), (1.7, 0), (.5, 6)], -.12, .12, M=at(0, 0, .8) @ Matrix.Rotation(pi / 2, 4, 'X'))
    for k in range(4): g.torus('gold', (0, 0, 7 + k * .7), .9 - k * .08, .08, 20, 6)
    g.ball('screen', (0, 0, 10.6), .7, 14)

@piece(.05, 4)
def rampart(g):
    """Defensive wall, 12 m."""
    slab(g, 'wall2', (0, 0, -1), (12, 3, 7), taper=(1, .7))
    slab(g, 'wall', (0, 0, 6), (12.2, 2.8, .6))
    for i in range(6): slab(g, 'wall', (-5 + i * 2, -1.1, 6.6), (1.2, .6, 1.1))
    for x in (-4, 0, 4): slab(g, 'wall', (x, -1.5, -1), (1.4, 1.4, 6), taper=(.8, .4))
    g.box('lamp', (0, -1.2, 5.2), (8, .2, .15))

@piece(.05, 4)
def bastion(g):
    post(g, 'wall2', (0, 0, -1), 4.5, 10, 20, r2=3.8); post(g, 'wall', (0, 0, 9), 4.4, 1, 20)
    ring(10, 4.1, lambda i, a, x, y: g.box('wall', (x, y, 10.5), (.6, 1.4, 1), rz=a))
    post(g, 'dark', (0, 0, 10), 2, 1, 16); g.box('metal', (0, 0, 11.8), (3.4, 4, 1.8), taper=(.75, .8))
    for x in (-.7, .7): g.cyl('dark', (x, -4, 11.9), .22, 5, n=10, axis='y'); g.cyl('trim', (x, -6.2, 11.9), .3, .6, n=10, axis='y')
    g.box('paint', (0, 0, 12.75), (1.5, 2.6, .15))

@piece(.05, 4)
def gate(g):
    for sd in (-1, 1):
        slab(g, 'stone', (sd * 6, 0, -1), (3.4, 3.4, 12)); slab(g, 'wall2', (sd * 6, 0, -1), (4.2, 4.2, 2.5))
        g.box('cloth', (sd * 6, -1.8, 6), (1.8, .08, 6)); g.box('gold', (sd * 6, -1.85, 9.1), (2.2, .15, .15))
    slab(g, 'stone', (0, 0, 11), (16.4, 4, 2.2)); slab(g, 'wall', (0, 0, 13.2), (12, 3, 1.6), taper=(.8, .9))
    g.box('gold', (0, -2.05, 12.1), (16.4, .1, .25)); g.cyl('gold', (0, -2.1, 12.1), 1.3, .3, n=24, axis='y')

# ------------------------------------------------------------------ ruins
@piece(.04, 3)
def ruin(g):
    r = random.Random(8)
    slab(g, 'stone', (0, 0, -.6), (14, 6, 1.2))
    for i, h in enumerate((7, 7, 4.5, 2.2, 5.5)):
        x = -5.6 + i * 2.8
        if h >= 7: column(g, 'stone', x, 0, .6, 7, .55)
        else:
            slab(g, 'stone', (x, 0, .6), (1.5, 1.5, .35)); post(g, 'stone', (x, 0, .95), .55, h, 14, r2=.52)
            g.box('stone', (x + .1, 0, .95 + h), (.7, .6, .5), rz=r.random() * 3, rx=.3, taper=.5)
    slab(g, 'stone', (-4.2, 0, 7.6), (4.6, 1.6, 1.1)); g.box('stone', (-1.2, .1, 8), (1.6, 1.5, 1), ry=.12)
    for k in range(3): g.cyl('stone', (1 + k * 1.7, -4 - k * .5, .5), .52, 1.5, n=14, M=at(rz=.3 * k), axis='x')
    for k in range(9): s = r.uniform(.4, 1.1); g.box('stone', (r.uniform(-7, 7), r.uniform(-5, 4), s * .3), (s * 1.3, s, s * .8), rz=r.random() * 3, rx=r.uniform(-.3, .3))

@piece(.04, 3)
def brokenwall(g):
    r = random.Random(5)
    for i in range(8):
        h = [5, 5.5, 4, 4.6, 2.5, 1.5, 2.2, .8][i]
        slab(g, 'wall2', (-5.25 + i * 1.5, 0, -.5), (1.5, 1, h + .5))
        if h > 3: g.box('wall2', (-5.25 + i * 1.5 + .2, 0, h + .2), (.9, .9, .6), rz=.1 * i, taper=.7)
    for k in range(10): s = r.uniform(.3, .9); g.box('wall2', (r.uniform(-2, 7), r.uniform(-3, -.8), s * .3), (s * 1.4, s, s * .8), rz=r.random() * 3, ry=r.uniform(-.3, .3))
    with bev(g, 0):
        for k in range(5): g.beam('dark', (1 + k * .9, 0, 1), (1.3 + k, r.uniform(-.5, .5), 3.6 - k * .3), .05)

@piece(.03, 1.5)
def rubble(g):
    r = random.Random(2)
    for k in range(14):
        a, d = r.random() * 6.3, r.random() ** .7 * 1.8; s = r.uniform(.2, .7) * (1.2 - d / 3)
        g.box('wall2' if k % 3 else 'stone', (d * math.cos(a), d * math.sin(a), s * .25 + (1.8 - d) * .15), (s * 1.4, s, s * .7), rz=r.random() * 3, rx=r.uniform(-.5, .5), ry=r.uniform(-.5, .5))
    g.box('metal', (.3, .2, .5), (1.8, 1.1, .06), rz=.5, rx=.4)

# ------------------------------------------------------------------ props
def crate_(g, w, d, h, m='paint'):
    slab(g, m, (0, 0, .06), (w - .06, d - .06, h - .1))
    t = .07
    for sx in (-1, 1):
        for sy in (-1, 1): slab(g, 'dark', (sx * (w / 2 - t / 2), sy * (d / 2 - t / 2), 0), (t, t, h))
    for z in (0, h - t):
        for s in (-1, 1): slab(g, 'trim', (0, s * (d / 2 - t / 2), z), (w, t, t)); slab(g, 'trim', (s * (w / 2 - t / 2), 0, z), (t, d, t))
    g.box('dark', (0, -d / 2 + .02, h * .72), (w * .25, .06, .08))

@piece(.012, .8)
def crate(g): crate_(g, 1.2, 1.2, 1.2)
@piece(.012, .8)
def crate_long(g):
    crate_(g, 2.4, 1.1, 1.0, 'paint2')
    for x in (-.6, .6): slab(g, 'dark', (x, 0, 0), (.1, 1.14, 1.03))
@piece(.01, .6)
def crate_small(g):
    slab(g, 'wood', (0, 0, 0), (.8, .6, .55))
    for x in (-.3, .3): slab(g, 'dark', (x, 0, -.005), (.06, .62, .56))

@piece(.03, 2)
def container(g):
    slab(g, 'paint', (0, 0, .1), (6, 2.4, 2.4))
    with bev(g, .012):
        for i in range(14):
            for s in (-1, 1): slab(g, 'paint', (-2.6 + i * .4, s * 1.21, .25), (.18, .08, 2.1))
    for sx in (-1, 1):
        for sy in (-1, 1): slab(g, 'dark', (sx * 2.95, sy * 1.18, 0), (.2, .2, 2.6))
    for z in (0, 2.45):
        for s in (-1, 1): slab(g, 'dark', (0, s * 1.18, z), (6.1, .16, .16)); slab(g, 'dark', (s * 2.97, 0, z), (.16, 2.5, .16))
    for y in (-.6, -.2, .2, .6): post(g, 'trim', (3.04, y, .2), .03, 2.2, 6)

@piece(.01, .6)
def barrel(g):
    post(g, 'paint', (0, 0, 0), .3, .9, 18)
    for z in (.0, .3, .6, .87): post(g, 'trim' if z in (0, .87) else 'paint', (0, 0, z), .315, .035, 18)
    post(g, 'dark', (.15, 0, .9), .04, .03, 8)

@piece(.01, .6)
def canister(g):
    post(g, 'metal', (0, 0, .1), .22, 1.1, 16); g.ball('metal', (0, 0, 1.2), .22, 16, (1, 1, .7), half=True)
    post(g, 'dark', (0, 0, 0), .25, .12, 16); post(g, 'paint2', (0, 0, .7), .228, .25, 16); post(g, 'gold', (0, 0, 1.33), .05, .15, 8)

@piece(.008, .5)
def pallet(g):
    for i in range(6): slab(g, 'wood', (0, -.5 + i * .2, .12), (1.2, .14, .03))
    for x in (-.5, 0, .5): slab(g, 'wood', (x, 0, 0), (.1, 1.14, .12))

@piece(.015, 1)
def lamp(g):
    post(g, 'wall2', (0, 0, 0), .3, .5, 12, r2=.24); post(g, 'dark', (0, 0, .5), .09, 5, 10, r2=.06)
    post(g, 'gold', (0, 0, 1.2), .11, .08, 10)
    g.beam('dark', (0, 0, 5.3), (0, -1.1, 5.7), .08); slab(g, 'dark', (0, -1.3, 5.62), (.4, .8, .14), taper=.8); g.box('lamp', (0, -1.3, 5.6), (.3, .65, .05))

@piece(.015, 1)
def floodlight(g):
    slab(g, 'wall2', (0, 0, 0), (1, 1, .4)); post(g, 'metal', (0, 0, .4), .16, 9, 10, r2=.1)
    g.box('dark', (0, 0, 9.5), (2.2, .15, .15))
    for x in (-.75, 0, .75):
        with under(g, at(x, -.1, 9.8, rx=-.5)): g.box('dark', (0, 0, 0), (.6, .3, .45)); g.box('lamp', (0, -.16, 0), (.5, .04, .36))

@piece(.02, 1)
def barrier(g):
    g.prism('wall2', [(-.32, 0), (.32, 0), (.12, 1), (-.12, 1)], -1.5, 1.5, M=Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    g.box('paint', (0, 0, .82), (3.02, .3, .16), taper=(1, .85))

@piece(.01, .5)
def bollard(g):
    post(g, 'dark', (0, 0, 0), .16, .9, 14, r2=.13); post(g, 'lamp', (0, 0, .7), .142, .08, 14); post(g, 'trim', (0, 0, .9), .15, .06, 14)

@piece(.02, 1)
def bench(g):
    slab(g, 'stone', (0, 0, .4), (2.2, .6, .1))
    for x in (-.8, .8): slab(g, 'stone', (x, 0, 0), (.15, .5, .4))

@piece(.02, 1)
def planter(g):
    slab(g, 'stone', (0, 0, 0), (2.4, 1.2, .6), taper=(1.05, 1.08)); slab(g, 'wall2', (0, 0, .6), (2.6, 1.4, .1)); slab(g, 'bark', (0, 0, .62), (2.3, 1.1, .1))

def banner_cloth(g, m, x, y, z, w, h, seed=0):
    nx, nz = 8, 14; V, F = [], []
    for side in (0, 1):
        for j in range(nz + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / nz; tail = (1 - abs(u - .5) * 2) * .35 * max(0, (v - .8) / .2)
                V.append((x + (u - .5) * w, y + math.sin(u * 9 + seed) * .05 * (.3 + v) + math.sin(v * 5 + seed) * .06 * v + side * .02, z - v * h + tail))
    o = (nx + 1) * (nz + 1); I = lambda i, j: j * (nx + 1) + i
    for j in range(nz):
        for i in range(nx):
            q = (I(i, j), I(i, j + 1), I(i + 1, j + 1), I(i + 1, j)); F.append(q); F.append(tuple(k + o for k in reversed(q)))
    g.add(m, V, F, smooth=True)

@piece(.01, 1)
def banner(g):
    slab(g, 'stone', (0, 0, 0), (.7, .7, .5), taper=.8); post(g, 'dark', (0, 0, .5), .06, 6.5, 10, r2=.045)
    g.cyl('gold', (0, -.1, 6.5), .04, 1.7, n=8, axis='x'); g.ball('gold', (0, 0, 7.1), .13, 10)
    banner_cloth(g, 'cloth', 0, -.12, 6.48, 1.4, 3.6)

@piece(.02, 1.5)
def stall(g):
    """Trader's awning."""
    for x in (-1.8, 1.8):
        for y in (-1.1, 1.1): post(g, 'wood', (x, y, 0), .06, 2.6 if y > 0 else 2.2, 8)
    nx = 12; V = []
    for j in range(7):
        for i in range(nx + 1):
            u, v = i / nx, j / 6; V.append(((u - .5) * 4.2, (v - .5) * 2.9, 2.25 + v * .45 - math.sin(u * pi) * .12 * math.sin(v * pi) + .03 * math.sin(u * 30)))
    n = len(V); V += [(a, b, c - .03) for a, b, c in V]; I = lambda i, j: j * (nx + 1) + i
    F = [(I(i, j), I(i + 1, j), I(i + 1, j + 1), I(i, j + 1)) for j in range(6) for i in range(nx)]
    g.add('cloth2', V, F + [tuple(k + n for k in reversed(f)) for f in F], smooth=True)
    slab(g, 'wood', (0, -.6, 0), (3.2, .8, .9)); slab(g, 'cloth', (0, -.6, .9), (3.3, .9, .04))
    r = random.Random(1)
    for k in range(9):
        x = -1.4 + k * .35
        if k % 3 == 0: post(g, 'gold', (x, -.6, .94), .1, .25, 10, r2=.06)
        elif k % 3 == 1: g.ball('crystal', (x, -.6 + r.uniform(-.1, .1), 1.04), .1, 8)
        else: slab(g, 'paint2', (x, -.6, .94), (.24, .3, .16), rz=r.random())
    g.ball('lamp', (0, 0, 2.1), .1, 8)

@piece(.02, 1.2)
def pipes(g):
    for k, (z, r, m) in enumerate(((.5, .22, 'metal'), (1.05, .16, 'paint2'), (.5, .14, 'trim'))):
        y = (0, 0, .5)[k]; g.cyl(m, (0, y, z), r, 6, n=14, axis='x')
        for x in (-2.9, 0, 2.9): g.cyl('dark', (x, y, z), r * 1.25, .12, n=14, axis='x')
    for x in (-2, 2):
        slab(g, 'dark', (x, .25, 0), (.15, 1.2, .28)); slab(g, 'dark', (x, -.3, 0), (.1, .1, 1.3)); g.box('dark', (x, 0, .86), (.1, .7, .08))
    post(g, 'trim', (1, 0, 1.1), .05, .4, 8); g.torus('paint', (1, 0, 1.5), .2, .03, 16, 6)

@piece(.02, 1)
def condenser(g): vent(g, 0, 0, 0, 1.2); g.beam('trim', (.9, .2, .5), (1.6, .2, .5), .16, round_=True); g.beam('trim', (1.6, .2, .55), (1.6, .2, 0), .16, round_=True)

@piece(.015, 1)
def console(g):
    slab(g, 'dark', (0, 0, 0), (.7, .5, 1.0), taper=(.9, .8))
    with under(g, at(0, 0, 1.15, rx=.6)): g.box('metal', (0, 0, 0), (.9, .6, .12)); g.box('screen', (0, 0, .065), (.75, .46, .02))

@piece(.02, 1)
def brazier(g):
    post(g, 'stone', (0, 0, 0), .5, .25, 12); post(g, 'stone', (0, 0, .25), .22, 1.0, 12, r2=.16)
    g.lathe('gold', [(.12, 1.2), (.45, 1.35), (.6, 1.6), (.55, 1.62), (.4, 1.42), (.05, 1.36)], n=18)
    g.ball('lamp', (0, 0, 1.45), .42, 10, (1, 1, .5), half=True)

@piece(.02, 1.5)
def statue(g):
    """Plinth with an armillary sphere."""
    slab(g, 'stone', (0, 0, 0), (2.6, 2.6, .4)); slab(g, 'stone', (0, 0, .4), (1.8, 1.8, 1.8), taper=.9); slab(g, 'stone', (0, 0, 2.2), (2, 2, .3))
    g.box('gold', (0, -.88, 1.3), (1, .08, .6), rx=-.05)
    post(g, 'gold', (0, 0, 2.5), .15, .8, 10, r2=.08)
    for k, (a, b) in enumerate(((0, 0), (pi / 2, 0), (pi / 2, pi / 2), (.5, .8))): g.torus('gold', (0, 0, 0), 1.1 - k * .12, .045, 40, 6, M=at(0, 0, 4.3, rx=a, ry=b))
    g.ball('crystal', (0, 0, 4.3), .35, 16)

@piece(.03, 1.5)
def car(g):
    """Ground car."""
    st = [(-2.3, .7, .18, .55), (-2.0, .9, .3, .6), (-.8, .95, .36, .65), (1, .95, .36, .65), (2.1, .88, .3, .62), (2.3, .7, .2, .6)]
    g.loft('paint', [[(a, y, z + b) for a, b in section(w, h, 16, 3.5)] for y, w, h, z in st])
    cab = [(-1.1, .7, .05, .95), (-.4, .72, .32, 1.0), (.9, .72, .32, 1.0), (1.6, .7, .05, .95)]
    g.loft('glass', [[(a, y, z + b) for a, b in section(w, h, 14, 3)] for y, w, h, z in cab])
    g.box('paint', (0, .25, 1.31), (1.1, 1.3, .06))
    for sx in (-1, 1):
        for y in (-1.4, 1.4): g.cyl('dark', (sx * .85, y, .36), .36, .28, n=16, axis='x'); g.cyl('trim', (sx * 1.0, y, .36), .2, .03, n=12, axis='x')
        g.box('lamp', (sx * .5, -2.3, .62), (.35, .06, .1)); g.box('trim', (sx * .96, 0, .62), (.03, 3.4, .05))

@piece(.02, 1.2)
def cart(g):
    slab(g, 'dark', (0, 0, .35), (1.6, 2.8, .15))
    for sx in (-1, 1):
        for y in (-1, 1): g.cyl('dark', (sx * .75, y, .25), .25, .2, n=14, axis='x')
    slab(g, 'paint2', (0, -1.2, .5), (1.4, .4, .7)); g.beam('trim', (0, -1.4, .6), (0, -2.2, .9), .06, round_=True)
    with under(g, at(0, .3, .5)): crate_(g, 1.1, 1.1, 1.0)

@piece(.02, 1.2)
def steps(g):
    """Boarding stair."""
    for i in range(12): g.box('metal', (0, -i * .28 + 1.6, .25 + i * .22), (1.2, .3, .05))
    for sx in (-.62, .62):
        g.beam('paint2', (sx, 1.8, .1), (sx, -1.7, 2.85), .08, .25); g.beam('trim', (sx, 1.7, 1.2), (sx, -1.6, 3.8), .05, round_=True)
        for k in (0, .5, 1): g.beam('trim', (sx, 1.7 - 3.3 * k, .2 + 2.6 * k), (sx, 1.7 - 3.3 * k, 1.2 + 2.6 * k), .04, round_=True)
        g.beam('dark', (sx, -1.6, 0), (sx, -1.6, 2.8), .08)
    slab(g, 'metal', (0, -2.2, 2.7), (1.3, 1.1, .08))

@piece(.01, .8)
def fence(g):
    rail(g, 'trim', (-2, 0, 0), (2, 0, 0), 1.1, 2, .06)

@piece(.01, .6)
def sacks(g):
    r = random.Random(6)
    for i, (x, y, z) in enumerate(((0, 0, 0), (.7, .1, 0), (.3, .6, 0), (.35, .2, .32), (-.6, .4, 0))):
        g.ball('cloth2', (x, y, z + .17), .4, 12, (1, .7, .45))

@piece(.01, .8)
def antenna(g):
    slab(g, 'wall2', (0, 0, 0), (1.2, 1.2, .3)); dish(g, 0, 0, .3, 1.3, .8); slab(g, 'paint2', (.9, .3, 0), (.5, .4, .7))

@piece(.02, 1)
def kiosk(g):
    post(g, 'wall', (0, 0, 0), 1.3, 2.6, 8, smooth=False); post(g, 'roof', (0, 0, 2.6), 1.8, .5, 16, r2=.4)
    g.box('glow', (0, -1.2, 1.5), (.9, .1, .8)); g.box('screen', (1.2, 0, 1.5), (.1, .8, 1.2)); post(g, 'gold', (0, 0, 3.1), .08, .8, 6, r2=.02)

# ------------------------------------------------------------------ nature
def cragmesh(g, m, c, r, h, seed, n=40, rows=18, mesa=False):
    """A weathered rock mass: stacked, undercut strata around a noisy core."""
    rr = random.Random(seed); off = Vector((seed * 3.1, seed * 1.3, 0)); rings = []
    lean = (rr.uniform(-.2, .2), rr.uniform(-.2, .2)); sx = rr.uniform(1, 1.5)
    for j in range(rows + 1):
        t = j / rows; ring_ = []
        prof = (1 - t ** (3 if mesa else 2.2) * (.4 if mesa else .8)) * (1 + .9 * max(0, .3 - t))
        strata = 1 + .06 * math.sin(t * 23 + seed) + .08 * (math.floor(t * 6) % 2)
        for i in range(n):
            a = i / n * 2 * pi; d = Vector((math.cos(a), math.sin(a), 0))
            k = 1 + .5 * noise.fractal(Vector((d.x * 1.1, d.y * 1.1, t * 1.5)) + off, 1, 2.1, 4) + .22 * noise.noise(Vector((d.x * 4, d.y * 4, t * 1.2)) + off) + .08 * noise.noise(Vector((d.x * 9, d.y * 9, t * 8)) + off)
            rad = r * prof * strata * k
            ring_.append((c[0] + d.x * rad * sx + lean[0] * h * t, c[1] + d.y * rad + lean[1] * h * t, c[2] + h * t + (noise.noise(Vector((d.x * 2, d.y * 2, seed))) * h * .06 * t)))
        rings.append(ring_)
    rings.append([(c[0] + (x - c[0]) * .5, c[1] + (y - c[1]) * .5, z + h * .04) for x, y, z in rings[-1]])
    g.loft(m, rings)

def blob(g, m, c, r, sc=(1, 1, 1), seed=0, sub=3, rough=.3, freq=1.3, cuts=0, flat=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    rr = random.Random(seed); off = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
    planes = [(Vector((rr.uniform(-1, 1), rr.uniform(-1, 1), rr.uniform(-.3, 1))).normalized(), rr.uniform(.62, .85)) for _ in range(cuts)]
    for v in bm.verts:
        p = v.co.copy(); d = 1 + rough * noise.fractal(p * freq + off, 1., 2., 4)
        q = p * d
        for n, k in planes:
            e = q.dot(n) - k
            if e > 0: q -= n * e * .92
        q = Vector((q.x * sc[0], q.y * sc[1], q.z * sc[2])) * r
        if flat is not None and q.z < flat: q.z = flat + (q.z - flat) * .1
        v.co = q + Vector(c)
    bm.verts.index_update()
    g.add(m, [v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], smooth=True); bm.free()

@piece(0, 3, angle=50)
def rock_a(g): blob(g, 'rock', (0, 0, .5), 1.3, (1.2, 1, .8), 1, 4, .28, 1.1, 7, -.8)
@piece(0, 3, angle=50)
def rock_b(g): blob(g, 'rock', (0, 0, 1.2), 1.5, (.8, .7, 1.5), 2, 3, .3, 1.4, 8, -1.5)
@piece(0, 2, angle=50)
def rock_c(g):
    blob(g, 'rock', (0, 0, .3), 1, (1.5, 1.1, .55), 3, 3, .3, 1.5, 6, -.5); blob(g, 'rock', (1.3, .5, .2), .5, (1, 1, .8), 4, 3, .3, 1.5, 5)
@piece(0, 1, angle=60)
def pebbles(g):
    r = random.Random(3)
    for k in range(6): s = r.uniform(.08, .25); blob(g, 'rock', (r.uniform(-1, 1), r.uniform(-1, 1), s * .3), s, (1.2, 1, .7), 10 + k, 1, .3, 1.5, 3)
@piece(0, 12, angle=60, rays=12)
def crag(g):
    """Spires of rock for the middle distance."""
    cragmesh(g, 'rock', (0, 0, -4), 14, 32, 21, 48, 24); cragmesh(g, 'rock', (15, 5, -4), 9, 20, 22, 32, 16); cragmesh(g, 'rock', (-12, -6, -4), 8, 13, 23, 28, 12)
@piece(0, 12, angle=60, rays=12)
def mesa(g):
    cragmesh(g, 'rock', (0, 0, -4), 24, 24, 24, 56, 20, True); cragmesh(g, 'rock', (32, 8, -4), 9, 17, 25, 28, 14, True)

def limb(g, pts, r0, r1, n=7):
    pts = [Vector(p) for p in pts]; rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.orthogonal().normalized(); b = d.cross(a); r = r0 + (r1 - r0) * i / (len(pts) - 1)
        rings.append([(p + (a * math.cos(t) + b * math.sin(t)) * r)[:] for t in np.linspace(0, 2 * pi, n, endpoint=False)])
    g.loft('bark', rings)

@piece(0, 4, angle=80, rays=16)
def tree(g):
    r = random.Random(11)
    limb(g, [(0, 0, -.3), (.1, 0, 1.2), (0, .1, 2.4), (.2, 0, 3.6)], .32, .16, 8)
    for k in range(9):
        a = k * 2.4; d = r.uniform(1.0, 2.4) * (1 if k < 6 else .6); z = r.uniform(3.8, 5.2) if k < 6 else r.uniform(5.6, 6.6); e = Vector((d * math.cos(a), d * math.sin(a), z))
        s = Vector((.1, 0, 2.2 + k * .15))
        if k < 6: limb(g, [s, s.lerp(e, .5) + Vector((0, 0, .3)), e], .13, .04, 5)
        blob(g, 'leaf', e, r.uniform(1.0, 1.5), (1.15, 1.15, .8), 30 + k, 2 if k % 2 else 3, .5, 1.8)

@piece(0, 4, angle=80, rays=10)
def tree_far(g):
    limb(g, [(0, 0, -.5), (0, 0, 3.5)], .35, .2, 5)
    for k, (x, y, z, s) in enumerate(((0, 0, 5.6, 2.2), (1.5, .4, 4.4, 1.7), (-1.3, -.6, 4.6, 1.7), (0, 1.4, 4.5, 1.5))): blob(g, 'leaf', (x, y, z), s, (1.1, 1.1, .85), 70 + k, 2, .5, 1.6)

@piece(0, 4, angle=80, rays=16)
def cypress(g):
    limb(g, [(0, 0, -.3), (0, 0, 2)], .2, .14)
    for k in range(5): blob(g, 'leaf', (0, 0, 1.9 + k * 1.3), 1.15 - k * .17, (1, 1, 1.5), 50 + k, 2, .35, 2)

@piece(0, 4, angle=70, rays=16)
def pine(g):
    limb(g, [(0, 0, -.3), (0, 0, 8)], .28, .05)
    r = random.Random(4)
    for k in range(7):
        z = 1.8 + k * 1.05; rad = 2.3 - k * .3; n = 14
        top = [(rad * (1 if i % 2 else .7) * math.cos(i / n * 2 * pi), rad * (1 if i % 2 else .7) * math.sin(i / n * 2 * pi), z - (.35 if i % 2 else 0) + r.uniform(-.1, .1)) for i in range(n)]
        g.loft('leaf', [[(x * .3, y * .3, z + .1) for x, y, _ in top], top, [(x * .45, y * .45, z + .8) for x, y, _ in top], [(x * .05, y * .05, z + 1.7) for x, y, _ in top]])

@piece(0, 2, angle=80, rays=16)
def shrub(g):
    for k, (x, y, s) in enumerate(((0, 0, .7), (.6, .2, .5), (-.5, .3, .5), (.1, -.5, .45))): blob(g, 'leaf', (x, y, s * .6), s, (1.1, 1, .85), 60 + k, 2, .45, 2)

@piece(0, .5, angle=80, rays=8)
def tuft(g):
    r = random.Random(9)
    for k in range(11):
        a = r.random() * 6.3; d = r.uniform(0, .25); h = r.uniform(.3, .7); lean = r.uniform(.1, .35); x, y = d * math.cos(a), d * math.sin(a)
        ca, sa = math.cos(a), math.sin(a); w = .035
        P = lambda t, s: (x + ca * lean * t * t - sa * w * s * (1 - t), y + sa * lean * t * t + ca * w * s * (1 - t), h * t - .03)
        V = [P(0, -1), P(0, 1), P(.5, -1), P(.5, 1), P(1, 0), (x - ca * .02, y - sa * .02, 0)]
        g.add('leaf', V, [(0, 1, 3, 2), (2, 3, 4), (1, 5, 3), (5, 0, 2), (3, 5, 4), (5, 2, 4), (0, 5, 1)], smooth=True)

@piece(0, 3, angle=60)
def deadtree(g):
    r = random.Random(12)
    def br(p, d, L, w, k):
        e = p + d * L; m = p.lerp(e, .5) + Vector((r.uniform(-.2, .2), r.uniform(-.2, .2), 0)) * L * .4; limb(g, [p, m, e], w, w * .6, 6)
        if k:
            for _ in range(2 if k < 3 else 3): br(e, (d + Vector((r.uniform(-.9, .9), r.uniform(-.9, .9), r.uniform(-.1, .5)))).normalized(), L * .68, w * .6, k - 1)
    br(Vector((0, 0, -.2)), Vector((0, 0, 1)), 2.2, .22, 3)

def shard(g, m, c, r, h, tilt, a, n=6):
    T = at(*c, rz=a, ry=tilt)
    g.cyl(m, (0, 0, h * .35), r, h * .7 + .4, n=n, r2=r * .85, M=T, smooth=False); g.cyl(m, (0, 0, h * .85 + .2), r * .85, h * .3, n=n, r2=r * .05, M=T, smooth=False)

@piece(.02, 3)
def icecrystals(g):
    r = random.Random(14); shard(g, 'ice', (0, 0, -.3), .7, 5, .08, 0)
    for k in range(7): a = k * .9 + r.random() * .4; shard(g, 'ice', (math.cos(a) * .8, math.sin(a) * .8, -.3), r.uniform(.25, .5), r.uniform(1.2, 3.2), r.uniform(.3, .7), a)
@piece(.01, 1)
def crystals(g):
    r = random.Random(15)
    for k in range(6): a = k * 1.1; shard(g, 'crystal', (math.cos(a) * .2, math.sin(a) * .2, -.1), r.uniform(.08, .16), r.uniform(.4, 1.1), r.uniform(.1, .7), a)

# ------------------------------------------------------------------ people
PEOPLE = {
    'man': dict(pose='stand', sex='male', cloth='male_worksuit01', hair='short02'),
    'woman': dict(pose='walk', sex='female', cloth='female_casualsuit01', hair='ponytail01'),
    'talker': dict(pose='gesture', sex='male', race='african', cloth='male_casualsuit05', hair='short04'),
    'walker': dict(pose='walk', sex='male', race='asian', cloth='male_casualsuit01', hair='short01'),
    'envoy': dict(pose='clasp', sex='male', cloth='male_elegantsuit01', hair='short02', robe=True),
    'lady': dict(pose='stand', sex='female', age='young', cloth='female_elegantsuit01', hair='bob01', robe=True),
    'waver': dict(pose='raise', sex='male', cloth='male_worksuit01', hair='short04'),
}
def person_(g, spec):
    from people import person
    spec = dict(spec); robe = spec.pop('robe', False)
    rm = bpy.data.materials.new('robe') if robe else None
    objs = person((0, 0, 0), 0, robe=rm, **spec)
    bpy.context.view_layer.update()
    for o in objs:
        n = o.name; kind = 'skin' if n.startswith('body') else 'coat' if n.startswith('robe') else 'dark' if 'shoes' in n else 'coat' if n.startswith('clothes') else 'hair' if n.startswith('hair') else None
        if kind is None: continue
        if n.startswith('robe'):
            o.modifiers['s'].levels = 1; s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .02
            g.raw(kind, o); continue
        if robe and n.startswith('clothes'): continue
        if kind == 'hair':
            s = o.modifiers.new('r', 'REMESH'); s.mode = 'VOXEL'; s.voxel_size = .018
            bpy.context.view_layer.update()
        tris = sum(len(p.vertices) - 2 for p in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)
        want = {'skin': 900, 'coat': 1100, 'dark': 120, 'hair': 220}[kind]
        g.raw(kind, o, min(1, want / max(tris, 1)))
    for o in objs: bpy.data.objects.remove(o)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    only = args[1:]
    reset(3); pk = Pack(SLOTS)
    for name, (f, b, reach, kw) in KIT.items():
        if only and name not in only: continue
        R.seed(name); g = Model(bevel=b); f(g)
        pk.add(name, g, reach=reach, ground=0 if name not in ('strut', 'pad') else None, noao=('glow', 'lamp', 'screen'), nobevel=('glow', 'lamp', 'screen', 'glass'), **{'rays': 20, **kw})
    for name, spec in PEOPLE.items():
        if only and name not in only and 'people' not in only: continue
        g = Model(); person_(g, spec); pk.add(name, g, reach=.5, rays=16, angle=80, ground=0)
    pk.save(os.path.join(args[0], 'port.bin'))
