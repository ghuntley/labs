# blender -b --python ships.py -- <outdir> [preview dir]
# Models the four ship classes, bevels their hard edges, bakes ambient occlusion per vertex
# and packs them for the browser.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector, Matrix
from kit import *

# material slots understood by js/gfx/ships.js
SLOTS = ['hull', 'dark', 'trim', 'gold', 'glow', 'engine', 'glass', 'paint']
def palette(kind='imperial'):
    P = {
        'imperial': [((.62, .60, .56), .6, .35), ((.08, .08, .09), .7, .45), ((.30, .30, .32), .9, .3), ((.85, .6, .25), 1, .25)],
        'trader': [((.50, .47, .42), .4, .5), ((.10, .09, .08), .6, .55), ((.35, .33, .30), .9, .4), ((.7, .45, .2), 1, .35)],
        'escort': [((.25, .27, .30), .7, .35), ((.06, .06, .07), .7, .4), ((.4, .4, .42), .9, .3), ((.8, .55, .25), 1, .3)],
    }[kind]
    M = {n: mat(n, c, mt, r, grime=.15, gscale=3) for n, (c, mt, r) in zip(SLOTS, P)}
    M['glow'] = glow('glow', (1, .8, .55), 6)
    M['engine'] = glow('engine', (.4, .7, 1) if kind != 'trader' else (1, .55, .25), 20)
    M['glass'] = mat('glass', (.02, .03, .05), .5, .08, emit=(.3, .5, .8), strength=.15)
    M['paint'] = mat('paint', {'imperial': (.35, .05, .04), 'trader': (.55, .22, .05), 'escort': (.5, .08, .06)}[kind], .3, .4, grime=.15)
    return M

def hull(g, m, stations, n=24, p=2.5, x=0., z=0., smooth=True):
    """stations: (y, halfwidth, halfheight, zoff)"""
    g.loft(m, [[(x + a, y, z + zo + b) for a, b in section(w, h, n, p)] for y, w, h, zo in stations], smooth=smooth)

def engine(g, M, x, y, z, r, L=1.):
    T = at(x, y, z, rx=math.pi / 2)  # local +z -> -y
    g.lathe(M['dark'], [(r * .8, -L * r), (r, -L * .3 * r), (r * 1.05, 0), (r * .85, r * .3), (r * 1.1, r * .9), (r * 1.0, r * .9), (r * .7, r * .35)], n=24, M=T, cap=False)
    g.lathe(M['trim'], [(r * 1.08, -r * .1), (r * 1.1, 0), (r * 1.08, r * .1)], n=24, M=T, cap=False)
    g.lathe(M['engine'], [(r * .72, r * .4), (r * .01, r * .3)], n=20, M=T, cap=False)

def greeble(g, M, n, y0, y1, wf, hf, zf=lambda y: 0, s=1., mats=('hull', 'hull', 'trim', 'dark'), x0=0., spread=.7):
    """Orderly rows of low surface plating and vents, mirrored across the centreline."""
    rows = max(2, int((y1 - y0) / (1.1 * s)))
    for r in range(rows):
        y = y0 + (r + .5) * (y1 - y0) / rows; w = wf(y); step = (y1 - y0) / rows
        u = R.uniform(.05, .3)
        while u < spread:
            du = R.uniform(.08, .22)
            if R.random() < n / 400 + .25:
                uc = u + du / 2; kind = R.random(); m = M[R.choice(mats)]
                for sd in (-1, 1):
                    x = x0 + sd * uc * w; zz = zf(y) + hf(y, uc)
                    if kind < .6: g.box(m, (x, y, zz), (du * w * .9, step * .86, .07 * s + .03))
                    elif kind < .85:
                        for k in range(4): g.box(M['dark'], (x, y + (k - 1.5) * step * .2, zz), (du * w * .8, step * .1, .12 * s))
                    else: g.box(m, (x, y, zz), (du * w * .6, step * .6, .3 * s), taper=.8)
            u += du + .02

def band(g, m, st, y0, y1, p, n=24, k=1.012, smooth=True, x=0., z=0.):
    w, h, zo = interp(st, 1), interp(st, 2), interp(st, 3)
    hull(g, m, [(y, w(y) * k, h(y) * k, zo(y)) for y in np.linspace(y0, y1, 4)], n, p, x=x, z=z, smooth=smooth)

def interp(st, k):
    ys = [a[0] for a in st]; vs = [a[k] for a in st]
    o = np.argsort(ys); return lambda y: float(np.interp(y, np.array(ys)[o], np.array(vs)[o]))
def surf(st, p):
    w, h, z = interp(st, 1), interp(st, 2), interp(st, 3)
    return w, (lambda y, u: h(y) * max(0, 1 - abs(u) ** p) ** (1 / p)), z

def turret(g, M, x, y, z, s=1., down=False):
    T = at(x, y, z, rx=math.pi if down else 0, s=s)
    g.lathe(M['trim'], [(.5, -.1), (.5, .15), (.4, .2)], n=16, M=T)
    g.box(M['hull'], (0, 0, .35), (.8, 1.0, .35), taper=(.7, .8), M=T)
    for dx in (-.15, .15): g.cyl(M['dark'], (dx, .9, .35), .06, 1.2, n=8, axis='y', M=T)

def cruiser(g, M):
    """Imperial battle cruiser: a long armoured blade with a raised citadel and split prow."""
    p = 4
    st = [(-11, 1.8, 1.0, 0), (-10, 2.3, 1.3, 0), (-6, 2.5, 1.4, 0), (-2, 2.2, 1.2, 0), (3, 1.6, .9, 0), (7, 1.15, .65, 0), (9, .9, .5, 0)]
    hull(g, M['hull'], st, 8, p, smooth=False)
    # octagonal-ish armoured hull reads better with chamfered sections
    w, h, z = surf(st, p)
    # split prow
    for sd in (-1, 1):
        hull(g, M['hull'], [(8, .5, .5, 0), (11, .38, .36, 0), (13.5, .12, .14, -.05)], 8, 4, x=sd * .55, smooth=False)
        g.box(M['gold'], (sd * .55, 10.5, .43), (.12, 4, .05), rx=-.06)
    g.box(M['dark'], (0, 10, 0), (.3, 3, .3)); g.cyl(M['engine'], (0, 9.05, 0), .25, .1, axis='y')
    # layered dorsal armour
    hull(g, M['dark'], [(-10, 1.5, .3, 1.25), (-3, 1.4, .3, 1.2), (4, .9, .25, .85), (8.5, .5, .15, .5)], 8, 4, smooth=False)
    for i in range(9):
        y = -9.3 + i * 1.95; ww = w(y); hh = h(y, 0)
        hull(g, M['hull'], [(y - .9, ww * .62, .22, hh + .12), (y + .7, ww * .58, .22, hh + .1), (y + .95, ww * .5, .1, hh)], 8, 4, smooth=False)
        for sd in (-1, 1):
            # flank armour belts with a recessed lit gallery between
            g.box(M['hull'], (sd * ww * .99, y, hh * .42), (.22, 1.8, hh * .5), taper=(.6, 1))
            g.box(M['trim' if i % 4 == 1 else 'hull'], (sd * ww * .99, y, -hh * .45), (.22, 1.8, hh * .5))
            g.box(M['dark'], (sd * ww * .97, y, 0), (.1, 1.95, hh * .4))
            for k in range(6):
                if R.random() < .7: g.box(M['glow'], (sd * (ww * .97 + .06), y - .75 + k * .3, R.choice([-.06, .08])), (.03, .2, .05))
            g.box(M['gold'], (sd * (ww + .12), y, hh * .2), (.04, 1.8, .05))
    # citadel
    hull(g, M['hull'], [(-8.5, 1.0, .5, 1.6), (-7.5, 1.3, .8, 1.8), (-4.5, 1.1, .7, 1.75), (-2.5, .5, .3, 1.4)], 8, 4, smooth=False)
    hull(g, M['trim'], [(-7.6, .7, .4, 2.5), (-7, .8, .5, 2.6), (-5.2, .7, .45, 2.55), (-4.2, .3, .2, 2.3)], 8, 4, smooth=False)
    g.box(M['hull'], (0, -6.2, 3.3), (.7, 1.8, .9), taper=(.8, .6))
    hull(g, M['hull'], [(-7, .9, .22, 3.85), (-6.4, 1.5, .28, 3.85), (-5.6, 1.3, .25, 3.85), (-5.2, .5, .15, 3.85)], 8, 4, smooth=False)
    g.box(M['glow'], (0, -5.55, 3.87), (2.3, .5, .08)); g.box(M['glow'], (0, -5.3, 3.87), (1.2, .3, .08))
    for sd in (-1, 1):
        g.box(M['glow'], (sd * 1.22, -6, 1.95), (.1, 2.4, .07)); g.box(M['glow'], (sd * .78, -6.1, 2.7), (.08, 1.5, .06))
        g.prism(M['trim'], [(0, 0), (.8, -1.0), (.8, -1.4), (0, -1.2)], -.04, .04, M=at(sd * .5, -5.8, 4.0, ry=-math.pi / 2 + sd * .3))
    g.cyl(M['trim'], (0, -6.6, 4.8), .04, 1.8, n=6, r2=.01)
    # ventral keel
    hull(g, M['dark'], [(-9.5, .8, .4, -1.3), (-7, 1.1, .8, -1.5), (-2, .9, .6, -1.3), (4, .4, .3, -.9), (6, .1, .1, -.7)], 8, 4, smooth=False)
    hull(g, M['hull'], [(-7, .5, .5, -2.2), (-4, .5, .5, -2.1), (-2.5, .2, .2, -1.8)], 8, 4, smooth=False)
    # outrigger engine wings
    for sd in (-1, 1):
        T = at(sd * 2.2, -6.5, 0) @ Matrix.Scale(sd, 4, (1, 0, 0))
        g.prism(M['trim'], [(0, 2.5), (2.2, .2), (2.2, -3), (0, -3.8)], -.25, .25, M=T)
        g.prism(M['hull'], [(0, 1.8), (1.8, 0), (1.8, -2.6), (0, -3.2)], -.36, .36, M=T)
        pod = [(-11, .75, .75, 0), (-10.4, .95, .95, 0), (-6.5, .9, .9, 0), (-5, .5, .5, 0), (-4.4, .1, .1, 0)]
        hull(g, M['hull'], pod, 16, 2.4, x=sd * 4.6)
        band(g, M['gold'], pod, -7.2, -6.9, 2.4, 16, 1.03, x=sd * 4.6); band(g, M['paint'], pod, -9.6, -8.2, 2.4, 16, 1.02, x=sd * 4.6)
        g.prism(M['hull'], [(0, 0), (1.8, -2.4), (1.9, -3.4), (0, -3.2)], -.07, .07, M=at(sd * 4.6, -7, .7, ry=-math.pi / 2 + sd * .35))
        g.prism(M['trim'], [(0, 0), (1.2, -1.8), (1.3, -2.6), (0, -2.6)], -.07, .07, M=at(sd * 4.6, -7.4, -.7, ry=math.pi / 2 - sd * .35))
        engine(g, M, sd * 4.6, -11.1, 0, .8)
        engine(g, M, sd * 1.0, -11.2, .25, .85); engine(g, M, sd * .5, -10.2, -1.3, .45)
        for i, y in enumerate([-1.6, .6, 2.8, 5.0, 7.0]):
            turret(g, M, sd * w(y) * .36, y, h(y, 0) + .3 - max(0, y - 4) * .03, .8 - i * .08)
        for y in (-1, 1.5): turret(g, M, sd * w(y) * .55, y, -h(y, .55) + .05, .6, True)
        for i in range(5): g.box(M['dark'], (sd * (2.6 + i * .3), -8.75, .37), (.18, .6, .06))  # the deck ahead is left for the emblem decal
    # sensor masts, radiators and running lights along the outline
    for sd in (-1, 1):
        g.cyl(M['trim'], (sd * .9, -6.3, 4.5), .03, 1.1, n=6, r2=.01); g.ball(M['dark'], (sd * 1.25, -6.0, 4.15), .16, 10)
        g.box(M['glow'], (sd * 1.5, -6.0, 3.85), (.06, .3, .06))
        for k in range(7): g.box(M['trim'], (sd * 1.25, -9.6 + k * .22, 1.25), (.5, .06, .5), ry=sd * .5)
        g.cyl(M['trim'], (sd * .55, 14.2, -.05), .04, 1.8, n=6, r2=.01, axis='y')
        for k in range(4): g.box(M['dark'], (sd * (w(-1 + k * 2.2) + .05), -1 + k * 2.2 + .95, 0), (.3, .12, .5))
        g.prism(M['hull'], [(0, 0), (.9, -1.2), (.9, -2.2), (0, -2.6)], -.05, .05, M=at(sd * .5, -8.5, 1.5, ry=-math.pi / 2 + sd * .6))
    g.box(M['trim'], (0, -6.6, 5.0), (.9, .04, .04)); g.box(M['trim'], (0, -6.6, 5.3), (.5, .04, .04))
    greeble(g, M, 200, -10, 8, lambda y: w(y), lambda y, u: -h(y, u), z, .8, ('dark', 'trim', 'hull'))

def liner(g, M):
    p = 2.2
    ys = np.linspace(-10, 11, 26)
    def prof(y):
        t = (y + 10) / 21
        k = math.sin(min(1, t * 1.0) * math.pi) ** .6 if t > .5 else .72 + .28 * math.sin(t * math.pi)
        return max(.03, k)
    st = [(y, 1.9 * prof(y), 1.5 * prof(y), .25 * math.sin((y + 10) / 21 * math.pi)) for y in ys]
    hull(g, M['hull'], st, 40, p)
    w, h, z = surf(st, p)
    # promenade decks of light
    for row, dz in enumerate((-.45, -.1, .25, .6)):
        for i in range(70):
            y = -8 + i * .23
            if R.random() < .15 or (i // 10) % 4 == 3 and row == 0: continue
            hh = h(y, 0); u = dz / max(hh, .1)
            if abs(u) > .9: continue
            xx = w(y) * (1 - abs(u) ** p) ** (1 / p)
            for sd in (-1, 1): g.box(M['glow'], (sd * xx, y, z(y) + dz), (.05, .16, .07))
    for sd in (-1, 1):
        for dz, mm in ((-.28, 'gold'), (.43, 'paint')):
            pts = []
            for y in np.linspace(-9.5, 9.5, 30):
                hh = h(y, 0); u = max(-.95, min(.95, dz / hh * min(1, hh / 1.5) )); pts.append((sd * w(y) * (1 - abs(u) ** p) ** (1 / p), y, z(y) + u * hh))
            for a, b in zip(pts, pts[1:]): g.beam(M[mm], a, b, .07, .09)
    # dorsal observation dome and spine
    dst = [(y, .75 * math.sin(t * math.pi) ** .7 + .02, .32 * math.sin(t * math.pi) ** .7 + .02, z(y) + h(y, 0) - .08) for t in np.linspace(0, 1, 12) for y in [1 + t * 5.5]]
    hull(g, M['glass'], dst, 20, 2)
    for y in np.linspace(1.8, 5.8, 7): band(g, M['gold'], dst, y, y + .05, 2, 20, 1.03)
    hull(g, M['trim'], [(-9, .3, .2, 1.2), (-6, .6, .4, 1.6), (0, .5, .3, 1.7), (1.2, .2, .1, 1.65)], 12, 3)
    # ring collar
    for y in (-4.2,):
        g.lathe(M['hull'], [(2.7, -.5), (3.0, -.6), (3.15, -.3), (3.15, .3), (3.0, .6), (2.7, .5), (2.7, -.5)], n=72, M=at(0, y, z(y)) @ AX['y'], cap=False)
        g.lathe(M['glow'], [(3.16, -.06), (3.16, .06)], n=72, M=at(0, y, z(y)) @ AX['y'], cap=False)
        g.lathe(M['gold'], [(3.02, .58), (2.9, .56)], n=72, M=at(0, y, z(y)) @ AX['y'], cap=False)
        for a in range(4):
            an = a * math.pi / 2 + math.pi / 4
            g.beam(M['hull'], (math.cos(an) * 1.2, y, z(y) + math.sin(an) * 1.2), (math.cos(an) * 2.8, y, z(y) + math.sin(an) * 2.8), .25, .5)
    # swept fins
    for a in (90, 210, 330):
        T = at(0, -6.5, 0) @ Matrix.Rotation(math.radians(a), 4, 'Y')
        g.prism(M['hull'], [(1, 1.5), (3.6, -2.5), (3.7, -3.6), (1, -3)], -.07, .07, M=T)
        g.prism(M['gold'], [(3.3, -2.05), (3.6, -2.5), (3.7, -3.6), (3.35, -3.52)], -.08, .08, M=T)
    g.cyl(M['dark'], (0, -10, 0), 1.25, .6, n=32, axis='y')
    engine(g, M, 0, -10.4, 0, .8)
    for a in range(4):
        an = a * math.pi / 2 + .785; engine(g, M, math.cos(an) * 1.2, -10.0, math.sin(an) * 1.0, .36)
    greeble(g, M, 90, -9, 6, lambda y: w(y) * .6, lambda y, u: -h(y, u * .6), z, .6, ('dark', 'trim', 'hull'))
    # docking collars, sensor spines and running lights break up the outline
    for sd in (-1, 1):
        for y in (-1.5, 3.5):
            x = w(y) * .93
            g.cyl(M['trim'], (sd * x, y, z(y) - .75), .22, .5, n=12, axis='x'); g.cyl(M['dark'], (sd * (x + .26), y, z(y) - .75), .15, .06, n=12, axis='x')
        g.cyl(M['glow'], (sd * 3.2, -10.1, -1.75), .07, .3, n=8, axis='y')
        for k in range(5): g.box(M['dark'], (sd * .62, -7.5 + k * 1.3, z(-7.5 + k * 1.3) + h(-7.5 + k * 1.3, .33)), (.25, .8, .12), ry=sd * .35)
    for y, L in ((-3, 1.3), (-1.2, .8), (-6.2, 1.0)): g.cyl(M['trim'], (0, y, 1.9 + L / 2), .035, L, n=6, r2=.01)
    g.cyl(M['gold'], (0, 11.3, 0), .05, 1.4, n=8, r2=.01, axis='y')

def trader(g, M):
    """The Far Star: a broad-shouldered armed freighter, patched and repatched."""
    p = 3.4
    st = [(-8, 2.0, 1.1, 0), (-7, 2.6, 1.4, 0), (-3, 2.7, 1.45, 0), (2, 2.5, 1.35, 0), (5, 2.0, 1.1, -.1), (7.5, 1.3, .75, -.25), (8.6, .7, .45, -.35)]
    hull(g, M['hull'], st, 16, p)
    w, h, z = surf(st, p)
    # dorsal flight deck
    cab = [(-1, .9, .4, 1.3), (0, 1.3, .7, 1.6), (3.5, 1.25, .7, 1.55), (5.2, .9, .5, 1.3), (6, .5, .3, 1.0)]
    hull(g, M['hull'], cab, 16, 3.2)
    hull(g, M['glass'], [(3.6, 1.27, .3, 1.72), (5.25, .93, .26, 1.45), (6.05, .5, .15, 1.1)], 16, 3.2)
    band(g, M['paint'], cab, .6, 1.6, 3.2, 16)
    band(g, M['paint'], st, 5.6, 6.3, p, 16); band(g, M['dark'], st, -3.2, -2.9, p, 16); band(g, M['trim'], st, 1.8, 2.0, p, 16)
    g.cyl(M['trim'], (.5, .5, 3.0), .04, 1.8, n=6); g.cyl(M['trim'], (-.4, 1.2, 2.8), .03, 1.2, n=6)
    g.cyl(M['dark'], (-.5, 2.4, 2.4), .1, .4, n=8)
    g.lathe(M['trim'], [(.01, 0), (.45, .12), (.65, .32)], n=20, M=at(-.5, 2.4, 2.6, rx=-.6), cap=False)
    turret(g, M, 0, -4.5, 1.4, .9); turret(g, M, 0, 3, -1.25, .8, True)
    for sd in (-1, 1):
        for i in range(5): g.box(M['glow'], (sd * 1.26, 1.9 + i * .34, 1.72), (.05, .22, .14))
        # side holds with mismatched plating
        hold = [(-5.5, .6, .8, -.2), (-5, 1.0, 1.1, -.2), (2.5, 1.0, 1.1, -.2), (3.6, .5, .6, -.3)]
        hull(g, M['dark'], hold, 12, 4, x=sd * 3.0)
        for i in range(6):
            y = -4.4 + i * 1.22; mm = M[R.choice(['hull', 'hull', 'trim', 'hull', 'dark'])]
            g.box(mm, (sd * 3.05, y, -.2), (2.1 + R.uniform(0, .12), 1.12, 2.3 + R.uniform(-.1, .1)))
            g.box(M['trim'], (sd * 3.05, y, .98), (1.2, .15, .1))
        g.box(M['glow'], (sd * 3.0, 3.62, -.3), (.5, .05, .1))
        # engine nacelles on pylons
        g.box(M['trim'], (sd * 2.8, -6.6, .5), (2.6, 1.8, .35), ry=sd * -.2)
        nac = [(-9.6, .85, .85, 0), (-9, 1.05, 1.05, 0), (-6, 1.0, 1.0, 0), (-5.2, .7, .7, 0), (-5, .5, .5, 0)]
        hull(g, M['hull'], nac, 20, 2, x=sd * 4.4, z=.9)
        band(g, M['paint' if sd > 0 else 'trim'], nac, -7.4, -6.6, 2, 20, 1.02, x=sd * 4.4, z=.9)
        for y in (-8.8, -8.4, -8.0): band(g, M['dark'], nac, y, y + .15, 2, 20, 1.04, x=sd * 4.4, z=.9)
        g.cyl(M['dark'], (sd * 4.4, -4.98, .9), .45, .05, axis='y')
        engine(g, M, sd * 4.4, -9.7, .9, .9); engine(g, M, sd * 1.0, -8.2, 0, .85)
        g.beam(M['trim'], (sd * 1.9, -6.5, 1.0), (sd * 1.9, 1.5, 1.05), .16, round_=True)
        g.beam(M['dark'], (sd * 1.6, -6.5, 1.2), (sd * 1.6, -1, 1.25), .1, round_=True)
        # landing struts, stowed
        for y in (-4, 4): g.box(M['dark'], (sd * 1.3, y, -1.4 + (.2 if y > 0 else 0)), (.5, 1.4, .4))
    g.box(M['trim'], (0, 6.5, -1.0), (1.2, 2.5, .3), rx=.1)
    # tank straps, cargo rails, vents and aerials
    for sd in (-1, 1):
        for y in (-4.4, -1.96, .48): g.box(M['trim'], (sd * 3.05, y + .6, -.2), (2.3, .08, 2.5))
        g.beam(M['trim'], (sd * 2.4, -5, 1.15), (sd * 2.4, 2.4, 1.15), .08, round_=True); g.beam(M['trim'], (sd * 3.7, -5, 1.15), (sd * 3.7, 2.4, 1.15), .08, round_=True)
        for y in (-5, -1.3, 2.4):
            for x in (2.4, 3.7): g.box(M['dark'], (sd * x, y, 1.05), (.06, .06, .25))
        g.cyl(M['hull'], (sd * 3.05, -3.2, 1.35), .3, 2.2, n=14, axis='y'); g.cyl(M['paint'], (sd * 3.05, -3.2, 1.35), .32, .3, n=14, axis='y')
        for k in range(5): g.box(M['dark'], (sd * 4.4, -8.6 + k * .5, 1.98), (.5, .08, .25))
        g.prism(M['trim'], [(0, 0), (.9, -1.3), (.9, -1.9), (0, -1.7)], -.04, .04, M=at(sd * 5.3, -6.6, .9) @ Matrix.Scale(sd, 4, (1, 0, 0)))
        g.box(M['glow'], (sd * 6.2, -8.2, .9), (.08, .3, .1))
    g.cyl(M['trim'], (.1, -.4, 2.9), .025, 1.6, n=6); g.box(M['trim'], (.5, .5, 3.5), (.7, .03, .03)); g.box(M['dark'], (.6, -.3, 2.25), (.5, .7, .3))
    for sd in (-1, 1): g.cyl(M['dark'], (sd * .9, 8.2, -.5), .09, 2.2, n=8, axis='y')
    greeble(g, M, 220, -7.5, -1, lambda y: w(y) * .8, lambda y, u: h(y, u * .8), z, .8, ('hull', 'trim', 'dark'))
    greeble(g, M, 150, -7, 6, w, lambda y, u: -h(y, u), z, .8)

def escort(g, M):
    p = 2.6
    st = [(-5, 1.0, .6, 0), (-3.5, 1.6, .9, 0), (0, 1.5, .85, 0), (3, .9, .5, -.1), (5.5, .15, .12, -.2)]
    hull(g, M['hull'], st, 20, p)
    w, h, z = surf(st, p)
    hull(g, M['glass'], [(0, .5, .3, .75), (1.5, .55, .35, .7), (3, .2, .1, .4)], 12, 2)
    hull(g, M['paint'], [(-3.6, 1.63, .93, 0), (-3.0, 1.62, .92, 0)], 20, p)
    for sd in (-1, 1):
        T = at(sd * 1.2, -1, -.1) @ Matrix.Scale(sd, 4, (1, 0, 0)) @ Matrix.Rotation(.18, 4, 'Y')
        g.prism(M['hull'], [(0, 1.5), (3.2, -1.8), (3.4, -3), (0, -3.2)], -.08, .08, M=T)
        g.prism(M['paint'], [(2.7, -1.3), (3.2, -1.8), (3.4, -3), (2.9, -3.03)], -.1, .1, M=T)
        g.cyl(M['trim'], (sd * 4.5, -3.2, -.68), .16, 2.6, n=10, axis='y')
        g.cyl(M['dark'], (sd * 1.0, 2.5, -.4), .1, 4, n=8, axis='y')
        engine(g, M, sd * .75, -5.1, 0, .62)
        for i in range(8): g.box(M['glow'], (sd * w(-2.5 + i * .5), -2.5 + i * .5, .1), (.05, .25, .06))
    g.prism(M['trim'], [(0, 0), (1.6, -1.8), (1.7, -2.6), (0, -2.4)], -.06, .06, M=at(0, -2, .6, rx=0, ry=-math.pi / 2))
    turret(g, M, 0, -1.2, .8, .7)
    for sd in (-1, 1):
        g.cyl(M['dark'], (sd * 4.5, -1.6, -.68), .05, 1.2, n=6, r2=.01, axis='y'); g.box(M['glow'], (sd * 4.5, -4.55, -.68), (.12, .12, .12))
        for k in range(4): g.box(M['dark'], (sd * 2.6, -2.2 - k * .3, -.36), (.9, .1, .12), ry=sd * .18)
        g.prism(M['hull'], [(0, .5), (1.1, -.5), (1.1, -.8), (0, -.7)], -.04, .04, M=at(sd * .8, 2.6, -.1) @ Matrix.Scale(sd, 4, (1, 0, 0)))
    greeble(g, M, 50, -4.5, 1, w, h, z, .45)

SHIPS = {'cruiser': (cruiser, 'imperial'), 'liner': (liner, 'imperial'), 'trader': (trader, 'trader'), 'escort': (escort, 'escort')}

def make(name):
    fn, kind = SHIPS[name]; g = Geo(); M = palette(kind); fn(g, M)
    return g.build(name, angle=35)

def export(name, out):
    from mesh import Model, Pack
    fn, kind = SHIPS[name]; g = Model(bevel=.025 if name != 'escort' else .018); fn(g, palette(kind))
    pk = Pack(SLOTS); pk.add(name, g, reach=2.5, rays=24, angle=35); pk.save(f'{out}/{name}.bin')

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for name in (args[2:] or SHIPS):
        reset(11); export(name, args[0])
        if len(args) > 1 and args[1] != '-':
            reset(11); objs = make(name)
            world((.05, .06, .08), 1)
            light('SUN', (10, 5, 10), 4, (1, .95, .9), (0, 0, 0), 2)
            light('SUN', (-10, -5, -3), 1, (.5, .6, 1), (0, 0, 0), 5)
            camera((17, 15, 9), (0, 0, 0), 40)
            setup(800, 500, 24); render(f'{args[1]}/{name}')
