"""Builds the tournament ground of the glade: barrier, gateways and four grandstands.
  npm i --prefix /tmp/gt gltfpack
  blender -b --python tests/shrek-the-third/play/build.py
  blender -b --python tests/shrek-the-third/play/build.py -- --lo
The layout matches STANDS in games/shrek-the-third/play/arena.js."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Model, spline, TAU
from mathutils import Vector

EDGE, R0, ROWS, STEP, RISE, BASE, HALF = 22.5, 26.0, 5, 1.05, 0.5, 0.9, 0.36
HUES = ['8e2430', '27457f', '3c6a34', '6a3a78']
CREAM, GOLD = 'e6dcc0', 'd8a83a'
LO = '--lo' in sys.argv
R = random.Random(7)
m = Model('glade-lo' if LO else 'glade', 7); m.jitter = 0.07; m.detail = not LO
D = lambda n: max(1, n // 2) if LO else n

def pol(a, r, y=0): return (math.sin(a) * r, y, math.cos(a) * r)
def facing(a, r, y=0): return m(*pol(a, r, y), ry=a + math.pi)   # local +z looks at the centre


def ring_band(spec, a0, a1, r, y0, y1, n, sag=0.0, wave=0.0, folds=0):
    """A hanging strip of cloth along an arc."""
    def fn(u, v):
        a = a0 + (a1 - a0) * u
        w = wave * math.sin(u * folds * TAU) * v
        return pol(a, r - w - 0.02 * v, y1 + (y0 - y1) * v - sag * math.sin(u * math.pi) * v)
    m.grid(spec, D(n), D(3), fn)


def swag(spec, a0, a1, r, y, drop, n=10):
    def fn(u, v):
        d = drop * math.sin(u * math.pi) ** 0.8
        return pol(a0 + (a1 - a0) * u, r - 0.04 * math.sin(v * 9) - 0.03, y - 0.08 * v - d * v)
    m.grid(spec, D(n), D(5), fn)


def shield(x, y, z, hue, s=1.0):
    pts = [(-.4, .45), (.4, .45), (.4, .05), (.32, -.2), (.18, -.38), (0, -.5), (-.18, -.38), (-.32, -.2), (-.4, .05)]
    sc = lambda k: [(px * s * k, py * s * k) for px, py in pts]
    m.prism('gold', sc(1.0), .05, x, y, z, b=0)
    m.prism('paint#' + hue, sc(.88), .05, x, y, z + .02, b=.008)
    m.prism('paint#' + CREAM, [(px * s, py * s) for px, py in [(-.35, .12), (0, -.12), (.35, .12), (.35, -.02), (0, -.27), (-.35, -.02)]], .03, x, y, z + .05, b=0)
    m.prism('gold', [(math.sin(i * TAU / 10) * (.13 if i % 2 == 0 else .06) * s, .2 * s + math.cos(i * TAU / 10) * (.13 if i % 2 == 0 else .06) * s) for i in range(10)], .03, x, y, z + .05, b=0)


def post(x, z, h, w=.2, y=0, cap=True):
    m.box('timber', x, y, z, w, h, w, b=.025, taper=(.88, .88))
    if cap:
        m.box('timber', x, y + h, z, w * 1.3, .08, w * 1.3, b=.02)
        m.lathe('gold', x, y + h + .08, z, [(.06, 0), (.1, .06), (.11, .12), (.06, .2), (0, .3)], n=8)


def pennant(x, y, z, hue, L=1.6, H=.7):
    m.cyl('timber', x, y, z, .04, 2.2, n=6); m.ball('gold', x, y + 2.25, z, .08, n=1)
    ph = R.random() * 6
    m.grid('cloth#' + hue, D(10), 1, lambda u, v: (x + u * L, y + 2.1 - H / 2 + (v - .5) * H * (1 - u * .85) - u * .15, z + math.sin(u * 7 + ph) * .12 * u))


def bunting(p, q, sag=1.0, hues=HUES):
    p, q = Vector(p), Vector(q); L = (p - q).length; n = max(4, int(L / .55))
    at = lambda u: p.lerp(q, u) - Vector((0, sag * 4 * u * (1 - u), 0))
    m.tube('rope', [at(i / 12) for i in range(13)], .015, n=4, steps=16, cap=False)
    d = (q - p).normalized()
    for i in range(0, n, 2 if LO else 1):
        u = (i + .5) / n; c = at(u); w = .2
        a, b = c - d * w, c + d * w; t = c - Vector((0, .45, 0)) + Vector((R.uniform(-.05, .05), 0, R.uniform(-.05, .05)))
        m.grid('cloth#' + (hues[i % len(hues)] if i % 2 == 0 else CREAM), 1, 1, lambda s, v, a=a, b=b, t=t: tuple(a.lerp(b, s).lerp(t, v * .97)))


# ---------------------------------------------------------------- barrier
GAP = 2.6 / EDGE
for qd in range(4):
    a0, a1 = qd * TAU / 4 + GAP, (qd + 1) * TAU / 4 - GAP
    n = 12; da = (a1 - a0) / n; w = da * EDGE
    for i in range(n + 1):
        with facing(a0 + i * da, EDGE): post(0, 0, 1.25, .22, cap=i % 3 == 0)
    for i in range(n):
        a = a0 + (i + .5) * da; hue = HUES[(i + qd) % 4]
        with facing(a, EDGE):
            m.box('timber', 0, 1.02, 0, w, .12, .2, b=.025)
            m.box('timber', 0, .12, 0, w, .1, .14, b=.02)
            k = 3 if LO else 9
            for j in range(k):
                m.box('paint#' + (hue if j % 3 else CREAM), -w / 2 + (j + .5) * w / k, .05, .02, w / k - .015, .97 + R.uniform(-.02, .02), .05, b=0)
            if i % 2 == 0: shield(0, .62, .08, HUES[(i // 2 + qd + 1) % 4], .8)
            else:
                for s in (-1, 1): m.beam('timber', (s * w * .45, .2, .06), (0, 1.0, .06), .07, .04, bev=.01)
            m.beam('timber', (0, .9, -.1), (0, 0, -.9), .1, .1)

# ---------------------------------------------------------------- gateways
for qd in range(4):
    a = qd * TAU / 4; hue = HUES[qd]
    with facing(a, EDGE + .3):
        for s in (-1, 1):
            x = s * 3.1
            m.box('stone', x, -.2, 0, 1.7, 1.6, 1.7, b=.06, taper=(.9, .9))
            m.box('stone', x, 1.4, 0, 1.75, .18, 1.75, b=.04)
            for cx in (-.6, .6):
                for cz in (-.6, .6): m.box('timber', x + cx, 1.58, cz, .2, 4.6, .2, b=.02)
            m.box('planks', x, 1.58, 0, 1.15, 4.4, 1.15, b=0)
            for yy in (1.7, 3.8, 5.9):
                for cz in (-.62, .62): m.box('timber', x, yy, cz, 1.4, .16, .14, b=.02)
                for cx in (-.62, .62): m.box('timber', x + cx, yy, 0, .14, .16, 1.4, b=.02)
            for y0 in (1.85, 3.95):
                m.beam('timber', (x - .55, y0, .63), (x + .55, y0 + 1.9, .63), .12, .08)
                m.beam('timber', (x + s * .63, y0, -.55), (x + s * .63, y0 + 1.9, .55), .08, .12)
            m.box('timber', x, 6.1, 0, 1.9, .2, 1.9, b=.03)
            # flared spire
            prof = [(1.45, 0), (1.2, .25), (.85, .8), (.5, 1.6), (.22, 2.5), (0, 3.4)]
            m.lathe('roof#' + hue, x, 6.28, 0, prof, n=8, smooth=False, ry=TAU / 16)
            m.lathe('gold', x, 9.5, 0, [(.05, 0), (.12, .15), (.04, .3), (.02, .5)], n=8)
            pennant(x, 9.6, 0, hue)
            # hanging banner
            m.box('timber', x, 5.75, .78, 1.3, .07, .07, b=.01)
            m.grid('velvet#' + hue, 8, 10, lambda u, v, x=x: (x + (u - .5) * 1.0, 5.75 - v * (2.6 - .45 * (1 - abs(u * 2 - 1))), .8 + .03 * math.sin(u * 18) * v))
            shield(x, 4.7, .88, hue, .9)
        # arch and sign
        for cz in (-.3, .3):
            m.tube('timber', [(-2.5, 4.2, cz), (-1.6, 5.2, cz), (0, 5.6, cz), (1.6, 5.2, cz), (2.5, 4.2, cz)], .13, n=6, steps=14, flat=1.3)
            m.box('timber', 0, 5.75, cz, 5.2, .24, .22, b=.03)
            for xx in (-1.8, -.9, .9, 1.8):
                y0 = 5.6 - (abs(xx) / 2.5) ** 2 * 1.4; m.box('timber', xx, y0, cz, .1, 5.8 - y0, .1, b=.01)
        m.box('planks', 0, 5.99, 0, 5.4, .12, 1.1, b=.02)
        for i in range(13):
            m.prism('paint#' + (hue if i % 2 else CREAM), [(-.18, 0), (.18, 0), (.18, .35), (0, .5), (-.18, .35)], .06, -2.4 + i * .4, 6.1, .5, b=.01)
        for i in range(6):
            x0 = -2.4 + i * .8
            m.grid('cloth#' + (hue if i % 2 else GOLD), 8, 4, lambda u, v, x0=x0: (x0 + u * .8, 5.78 - v * (.12 + .4 * math.sin(u * math.pi)), .5 + .03 * math.sin(v * 10)))
        shield(0, 6.0, .62, hue, 1.5)


# ---------------------------------------------------------------- grandstands
def stand(c, hue, royal=False):
    rows = 3 if royal else ROWS; base = 1.8 if royal else BASE; step = 1.5 if royal else STEP; rise = .45 if royal else RISE
    half = HALF * (.8 if royal else 1); bays = 6 if not royal else 5
    a0, a1 = c - half, c + half; da = (a1 - a0) / bays
    back = R0 + rows * step; top = base + (rows - 1) * rise
    for i in range(bays):
        a = a0 + (i + .5) * da
        for r in range(rows):
            rr = R0 + r * step; y = base + r * rise; w = da * (rr + step) + .04
            with facing(a, rr + step / 2):
                m.box('planks', 0, y - .1, 0, w, .1, step + .02, b=.015)
                m.box('planks#b8a898', 0, y - rise - .1 if r else 0, step / 2 - .04, w, rise if r else y - .1, .06, b=0)
                if not royal:
                    m.box('timber', 0, y + .4, -.12, w - .1, .07, .36, b=.015)
                    for s in (-1, 0, 1): m.box('timber', s * w * .4, y, -.12, .08, .4, .3, b=0)
                elif r == 0: m.box('velvet#' + hue, 0, y, 0, w, .02, step, b=0)
        # front drape
        w = da * R0
        with facing(a, R0 - .02):
            m.box('timber', 0, base + .85, 0, w + .05, .1, .16, b=.02)
            for j in range(0, 7, 2 if LO else 1): m.box('timber', -w / 2 + (j + .5) * w / 7, base, 0, .06, .85, .06, b=0)
            m.box('timber', 0, base, 0, w + .05, .1, .14, b=.02)
        ring_band('cloth#' + hue, a - da / 2, a + da / 2, R0 - .08, .05, base + .05, 16, wave=.05, folds=8)
        swag('cloth#' + (GOLD if royal or i % 2 else CREAM), a - da / 2, a + da / 2, R0 - .16, base + .08, .55 if not royal else .9)
        with facing(a, R0 - .2): shield(0, base * .5 + .05, .05, HUES[(i + 1) % 4] if not royal else hue, .75 if not royal else 1.2)
        # back wall
        w = da * back + .05
        with facing(a, back + .05):
            m.box('planks#a89888', 0, 0, 0, w, top + 1.2, .1, b=0)
            m.beam('timber', (-w / 2, .2, -.1), (w / 2, top, -.1), .14, .1)
            if royal: m.grid('velvet#' + hue, 14, 4, lambda u, v, w=w: ((u - .5) * w, top + 4.2 - v * 4.2, .12 + .06 * math.sin(u * 30)))
    roof_f, roof_b = (top + 3.6, top + 4.4) if royal else (top + 3.0, top + 3.8)
    for i in range(bays + 1):
        a = a0 + i * da
        with facing(a, R0):
            post(0, 0, roof_f, .24, cap=False)
            m.beam('timber', (0, roof_f - 1.0, 0), (.8, roof_f, 0), .1); m.beam('timber', (0, roof_f - 1.0, 0), (-.8, roof_f, 0), .1)
            m.beam('timber', (0, roof_f - 1.1, 0), (0, roof_f - .1, -1.0), .1)
            if i % 2 == 0 or royal: pennant(0, roof_f, 0, hue if i % 4 == 0 or royal else GOLD)
        with facing(a, back): post(0, 0, roof_b, .26, cap=False)
        m.beam('timber', pol(a, R0, roof_f - .1), pol(a, back, roof_b - .1), .16, .2)
        if i in (0, bays):   # side screens
            for r in range(rows):
                with facing(a, R0 + (r + .5) * step):
                    y = base + r * rise; m.box('planks#b0a090', 0, 0, 0, .08, y + .9, step, b=0)
                    m.box('timber', 0, y + .9, 0, .14, .1, step, b=.02)
    for i in range(bays):
        a = a0 + i * da
        m.beam('timber', pol(a, R0, roof_f), pol(a + da, R0, roof_f), .18, .22)
        m.beam('timber', pol(a, back, roof_b), pol(a + da, back, roof_b), .18, .22)
        # striped canopy, sagging between rafters
        S = 6
        for s in range(S):
            b0, b1 = a + da * s / S, a + da * (s + 1) / S; col = 'cloth#' + (hue if s % 2 == 0 else CREAM)
            def fn(u, v, b0=b0, b1=b1, a=a):
                aa = b0 + (b1 - b0) * u; k = (aa - a) / da
                return pol(aa, R0 - .5 + (back - R0 + .8) * v, roof_f + .12 + (roof_b - roof_f) * v - .28 * math.sin(k * math.pi) * math.sin(v * math.pi))
            m.grid(col, D(2), D(6), fn)
            m.grid(col, D(6), 1, lambda u, v, b0=b0, b1=b1: pol(b0 + (b1 - b0) * u, R0 - .5, roof_f + .12 - v * (.25 + .3 * math.sin(u * math.pi) ** .6)))
        if royal:
            with facing(a + da / 2, (R0 + back) / 2, roof_b + .2):
                m.lathe('cloth#' + hue, 0, -.6, 0, [(2.3, 0), (1.7, .5), (1.0, 1.3), (.4, 2.3), (0, 3.2)], n=12, smooth=False)
                m.lathe('gold', 0, 2.5, 0, [(.05, 0), (.14, .15), (.03, .35), (0, 1.0)], n=8)
    if royal:
        for s in (-1, 1):
            with facing(c + s * (half + .07), R0 + 2):
                m.cyl('stone', 0, -.3, 0, 1.5, 8.3, r2=1.3, n=14)
                m.cyl('stone', 0, 7.6, 0, 1.6, .5, n=14)
                m.lathe('roof#' + hue, 0, 8.1, 0, [(1.9, 0), (1.5, .5), (.9, 1.6), (.4, 3.0), (0, 4.4)], n=14)
                pennant(0, 12.2, 0, GOLD, 2.2, .9)
                for yy in (3.2, 5.6):
                    m.box('timber', 0, yy - .1, 1.38, .7, 1.4, .2, b=.03); m.box('iron', 0, yy, 1.42, .45, 1.2, .2, b=.02)


for i in range(4):
    stand(TAU / 8 + i * TAU / 4, HUES[i], royal=(i == 2))

# bunting from the gateways to the stands
for qd in range(4):
    a = qd * TAU / 4
    for s in (-1, 1):
        c = a + s * TAU / 8; half = HALF * (.8 if (qd + (0 if s > 0 else 3)) % 4 == 2 else 1)
        p = Vector(pol(a, EDGE + .3)); t = Vector((math.cos(a), 0, -math.sin(a)))
        bunting(tuple(p + t * s * 3.1 + Vector((0, 6.2, 0))), pol(c - s * half, R0, 5.6), 1.2)

m.occlude(rays=8 if LO else 14)
m.save()
