"""Undergrowth, flowers, crops and forest debris."""
import math, random
import numpy as np
from kit import *
from trees import Tree, rv

PLANTS = {}


def plant(name, n=1, lods=1, **meta):
    def deco(f):
        PLANTS[name] = (f, n, lods, meta); return f
    return deco


def ring(a): return V(math.cos(a), 0, math.sin(a))
def side(d): return V(-d[2], 0, d[0])


def tuft(m, r, kind, n, h, w, spread=.15, lean=.25, tint=(1, 1, 1), seg=2, at=(0, 0, 0)):
    for i in range(n):
        a = i / n * math.pi + r.uniform(-.3, .3); d = ring(a); o = V(at) + ring(r.uniform(0, 6.28)) * spread * r.random()
        hh = h * r.uniform(.8, 1.15); l = side(d) * lean * hh * r.choice([-1, 1])
        pts = [o - UP * .03 + UP * hh * (k / seg) + l * (k / seg) ** 2 for k in range(seg + 1)]
        m.strip(pts, w * r.uniform(.85, 1.1), d, cell(kind), np.array(tint) * r.uniform(.85, 1), sway=(0, 1), occ=(.35, 1), flutter=.3, phase=r.random(), nrm=nz(UP + l * 2))


def blades(m, r, n, h, w, c0, c1, spread=.2, lean=.5, seg=4, at=(0, 0, 0)):
    c0, c1 = hexc(c0), hexc(c1)
    for i in range(n):
        a = r.uniform(0, 6.283); d = ring(a); o = V(at) + d * spread * math.sqrt(r.random()); hh = h * r.uniform(.6, 1.1); l = lean * hh * r.uniform(.3, 1.3)
        pts = [o + d * l * (k / seg) ** 2 + UP * hh * ((k / seg) - .25 * lean * (k / seg) ** 3) for k in range(seg + 1)]
        f = r.uniform(.8, 1.1)
        m.strip(pts, [w * (1 - (k / seg) ** 1.5) + .002 for k in range(seg + 1)], side(d), SOLID, lambda t: np.minimum(1, (c0 + (c1 - c0) * t) * f), sway=(0, 1), occ=(.3, 1), flutter=.4, phase=r.random(), nrm=nz(UP + d * .5))


def frond(m, r, o, a, L, W, kind, rise=1., droop=.6, seg=5, tint=(1, 1, 1), fold=.25):
    d = ring(a); pts = []
    for k in range(seg + 1):
        t = k / seg; pts.append(V(o) + d * L * t * .85 + UP * L * (rise * t - droop * t * t))
    m.strip(pts, W, side(d), cell(kind), np.array(tint) * r.uniform(.85, 1), sway=(0, .8), occ=(.4, 1), flutter=.5, phase=r.random(), fold=fold)


def stem(m, pts, r0, col='#4a6a28', sides=4, sway=1.):
    n = len(pts); m.tube('leaf', pts, [r0 * (1 - .4 * i / (n - 1)) for i in range(n)], sides, col=hexc(col), rect=SOLID, sway=lambda p, u: u * sway, occ=lambda p, u: .5 + .5 * u)


def head(m, c, nrm, size, rect, col, sway=1., cup=.25, phase=0.):
    """Flower head: a shallow cone-cupped quad."""
    nrm = nz(nrm); t1 = perp(nrm); t2 = np.cross(nrm, t1); P = m.part('leaf'); u0, v0, u1, v1 = rect
    w = (sway, .5, phase, 1); ctr = P.v(V(c) - nrm * size * cup, nrm, ((u0 + u1) / 2, (v0 + v1) / 2), col, w)
    k = [P.v(V(c) + (t1 * x + t2 * y) * size, nz(nrm + (t1 * x + t2 * y) * .4), (u0 if x < 0 else u1, v1 if y < 0 else v0), col, w) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4): P.i += [ctr, k[i], k[(i + 1) % 4]]


def fl(i): return cell('flowers' if i < 4 else 'flowers2', ((i % 2) / 2, (i % 4 // 2) / 2, (i % 2) / 2 + .5, (i % 4 // 2) / 2 + .5))


# ------------------------------------------------------------------ bushes
def bush(m, r, lod, kind='small', tint=(1, 1, 1), R=.9, n=4):
    t = Tree('x', r.randint(0, 999), lod, R * 1.6); t.m = m
    for i in range(n):
        c = ring(i * 2.4) * R * .6 * (i > 0) + UP * R * (.8 if i == 0 else .5)
        t.clump(c, R * .62, 16, R * .4, kind, tint, V(0, R * .1, 0), .85)


plant('bush', 2, 2)(lambda m, r, v, l: bush(m, r, l, ['small', 'canopy'][v] if l == 0 else 'canopy', R=[.9, 1.2][v], n=5))
plant('bush_red', 1, 2)(lambda m, r, v, l: bush(m, r, l, 'redleaf', R=.9, n=5))
plant('bush_flower', 1, 2)(lambda m, r, v, l: (bush(m, r, l, 'small', R=.9), [head(m, V(0, .6, 0) + nz(rv(r) + UP * .8) * V(1.05, .85, 1.05), UP + rv(r, .6), .09, fl(6), hexc('#f0a0c0'), .6) for _ in range(26 if l == 0 else 10)]))


@plant('hedge', 1, 2)
def hedge(m, r, v, l):
    # 2 m long, 1.4 tall, 1 deep, along X
    m.blob('leaf', (0, .7, 0), (1.0, .62, .42), hexc('#22361a'), 8, 6, w=(.1, 0, 0, .5), deform=lambda d: 1 / max(abs(d)) ** .6 * .95)
    for i in range(70 if l == 0 else 28):
        f = r.random(); x = r.uniform(-1, 1)
        if f < .3: p, n = V(x, 1.38, r.uniform(-.45, .45)), UP
        else: s = r.choice([-1, 1]); p, n = V(x, r.uniform(.15, 1.35), s * .48), V(0, .2, s)
        if i % 9 == 0: s = r.choice([-1, 1]); p, n = V(s * 1.02, r.uniform(.2, 1.3), r.uniform(-.4, .4)), V(s, .2, 0)
        fn = nz(n + rv(r, .6)); t1 = nz(np.cross(fn, rv(r))); k = .3 if l == 0 else .45
        m.card(p, t1 * k, np.cross(fn, t1) * k, cell('small'), np.ones(3) * r.uniform(.8, 1), nrm=nz(n + UP * .3), sway=.1, flutter=.3, phase=r.random(), occ=.55 + .45 * p[1] / 1.4)


@plant('bramble', 1, 2)
def bramble(m, r, v, l):
    for i in range(9 if l == 0 else 5):
        a = i * 2.4; frond(m, r, ring(a) * .2, a, r.uniform(1.1, 1.6), .6, 'bramble', 1.3, 1.2, 4, fold=0)


# ------------------------------------------------------------------ ground plants
@plant('fern', 2, 2)
def fern(m, r, v, l):
    n = 10 if l == 0 else 6
    for i in range(n): frond(m, r, (0, 0, 0), i / n * 6.283 + r.uniform(-.3, .3), r.uniform(.7, 1.1) * (1 + v * .3), .3 * (1 + v * .3), 'fern', r.uniform(.9, 1.5), .9, 4 if l == 0 else 2, fold=.15 if l == 0 else 0)


@plant('grass', 2)
def grass(m, r, v, l): tuft(m, r, 'grass', 4, .5, .4)


@plant('tall_grass', 2, 2)
def tall_grass(m, r, v, l):
    tuft(m, r, ['grass2', 'seeds'][v], 4 if l == 0 else 2, .85, .5, .25, .3, seg=2 if l == 0 else 1)
    if l == 0: blades(m, r, 8, .9, .012, '#2e4416', '#8a9a40', .3, .6, 3)


@plant('reeds', 2, 2)
def reeds(m, r, v, l):
    tuft(m, r, 'reeds', 4 if l == 0 else 2, 1.9, .6, .3, .12, seg=2 if l == 0 else 1)
    if l == 0: blades(m, r, 10, 2.0, .018, '#2c4018', '#7a8a40', .35, .3, 4)


@plant('cattail', 2, 2)
def cattail(m, r, v, l):
    if l: return tuft(m, r, 'cattail', 3, 2, .7, .2, .1, seg=1)
    blades(m, r, 12, 1.9, .022, '#2c4018', '#6e8238', .3, .35, 4)
    for i in range(6):
        o = ring(r.uniform(0, 6.28)) * .25 * r.random(); h = r.uniform(1.5, 2.2); top = o + UP * h + rv(r, .15) * V(1, 0, 1)
        stem(m, [o, top + UP * .15], .012, '#5a6a2c', 3)
        d = nz(top - o); w = lambda p: min(1, p[1] / h)
        m.tube('leaf', [top - d * .32, top - d * .28, top - d * .08, top - d * .04], [.012, .035, .035, .012], 4, col=hexc('#4e3018'), rect=SOLID, sway=lambda p, u: .9)


@plant('flowers', 4, 2)
def flowers(m, r, v, l):
    kinds, cols = [([0, 5], ['#ffffff', '#fff4e0']), ([1, 2, 7], ['#ffd030', '#ffc020', '#ffe060']), ([6, 3], ['#e8402a', '#f06a30', '#ff90b0']), ([4, 2, 7], ['#8a70e0', '#b080f0', '#7090ff'])][v]
    tuft(m, r, 'grass', 2, .3, .3, seg=1)
    for i in range(9 if l == 0 else 5):
        o = ring(r.uniform(0, 6.28)) * .35 * math.sqrt(r.random()); h = r.uniform(.25, .55); top = o + UP * h + rv(r, .08)
        if l == 0: m.strip([o, top], .006, V(1, 0, 0), SOLID, hexc('#4a6a28'), sway=(0, 1), flutter=0)
        head(m, top, UP + rv(r, .6), r.uniform(.045, .07) * (1.3 if l else 1), fl(r.choice(kinds)), hexc(r.choice(cols)), 1, .2, r.random())


@plant('bluebells', 1, 2)
def bluebells(m, r, v, l):
    blades(m, r, 8 if l == 0 else 3, .3, .02, '#2a4a1c', '#5a8a34', .25, .8, 2)
    for i in range(7 if l == 0 else 4):
        o = ring(r.uniform(0, 6.28)) * .3 * r.random(); d = ring(r.uniform(0, 6.28)); h = r.uniform(.3, .45)
        pts = spline([o, o + UP * h * .7, o + UP * h + d * .06, o + UP * h * .9 + d * .16], 6)
        m.strip([pts[0], pts[2], pts[4], pts[6]], .006, side(d), SOLID, hexc('#4a6a28'), sway=(0, 1), flutter=0)
        col = hexc(r.choice(['#5a60e0', '#6a58d8', '#7080f0']))
        for k in ((3, 4, 5, 6) if l == 0 else (4, 6)):
            s = 1 if l == 0 else 1.6
            m.lathe('leaf', [(.03 * s, -.055 * s), (0, 0)], pts[k], 4 if l == 0 else 3, rect=SOLID, w=(.9, .5, .5, 1), colf=lambda t, a: col * (1 - t * .3))


@plant('dandelions', 1)
def dandelions(m, r, v, l):
    tuft(m, r, 'grass', 2, .25, .25)
    for i in range(5):
        o = ring(i * 1.3) * .2 * r.random(); top = o + UP * r.uniform(.25, .4); stem(m, [o, top], .005, sides=3)
        for k in range(3):
            d = ring(k * 1.047); m.card(top, d * .05, UP * .05 if k < 2 else side(d) * .05, cell('dandelion'), nrm=UP, sway=1, flutter=.3)


@plant('clover', 1)
def clover(m, r, v, l):
    for i in range(5):
        c = ring(i * 1.26) * .3 * (i > 0) + UP * r.uniform(.05, .12); d = ring(r.uniform(0, 3)); n = nz(UP + rv(r, .3)); t1 = nz(np.cross(n, d))
        m.card(c, t1 * .3, np.cross(n, t1) * .3, cell('clover'), nrm=UP, sway=.2, flutter=.3, occ=.8, phase=r.random())


def shroom(m, r, o, h, R, cap, spots=False, under='#d8ccb0', stalk='#e0d6c0', l=0):
    N = 5 if l else 8
    lean = rv(r, .15) * h; top = V(o) + UP * h + V(lean[0], 0, lean[2])
    m.tube('solid', [V(o) - UP * .02, top], [R * .32, R * .22], 3 if l else 5, col=hexc(stalk), rect=SOLID, occ=lambda p, u: .5 + .5 * u)
    cc = hexc(cap); uc = hexc(under)
    m.lathe('solid', [(R * .2, -R * .05), (R * .7, -R * .08), (R, 0)], top, N, col=uc, rect=SOLID, w=(0, 0, 0, .6))
    prof = [(R, 0), (R * 1.02, R * .12), (R * .85, R * .45), (R * .5, R * .7), (0, R * .78)] if spots else [(R, 0), (R * .8, R * .35), (0, R * .52)]
    m.lathe('solid', prof, top, N, rect=SOLID, colf=lambda t, a: np.minimum(1, cc * (.75 + .35 * t)))
    if spots and not l:
        for i in range(6):
            t = r.uniform(.25, .9); a = r.uniform(0, 6.28); k = t * 4; j = min(3, int(k)); f = k - j
            rr, y = [prof[j][q] + (prof[j + 1][q] - prof[j][q]) * f for q in (0, 1)]
            m.blob('solid', top + ring(a) * rr + UP * y, R * r.uniform(.07, .13), hexc('#f4f0e4'), 5, 2, v1=.5)


@plant('mushrooms', 2, 2)
def mushrooms(m, r, v, l):
    for i in range(3 if l else 5):
        s = r.uniform(.5, 1.2) * (1.5 if i == 0 else 1); shroom(m, r, ring(i * 2.4) * .12 * math.sqrt(i), .12 * s, .08 * s, ['#9a6a40', '#c8a878'][v], l=l)


@plant('toadstools', 2, 2)
def toadstools(m, r, v, l):
    for i in range(2 if l else 4):
        s = [1.6, 1, .8, .6][i] * (1 + v); shroom(m, r, ring(i * 2.2) * .16 * math.sqrt(i) * (1 + v), .16 * s, .1 * s, '#c02818', True, l=l)


@plant('lilypads', 3)
def lilypads(m, r, v, l):
    for i in range(5 + v * 2):
        c = ring(i * 2.4) * .38 * math.sqrt(i) + UP * (.01 + i * .003); s = r.uniform(.2, .36); d = ring(r.uniform(0, 6.28))
        m.card(c, d * s, side(d) * s, cell('lily'), np.array([1, 1, .9]) * r.uniform(.75, 1), nrm=UP, sway=0, flutter=0, occ=1)
    if v:
        for i in range(v + 1):
            c = ring(i * 2.4 + 1) * .45 + UP * .03; col = hexc('#ffd0e0' if v == 1 else '#fff8f0')
            for k in range(9):
                a = k * 2.4; e = .3 + k / 9; d = nz(ring(a) + UP * e)
                m.strip([c, c + d * .08 + UP * .015, c + d * .12 + UP * .03], [.02, .05, .004], side(ring(a)), SOLID, lambda t: col * (.8 + .2 * t) if t > .3 else hexc('#f0c060'), sway=(0, 0), occ=(.8, 1), flutter=0)


# ------------------------------------------------------------------ climbers and hangers
@plant('ivy', 2, 2)
def ivy(m, r, v, l):
    """Patch on a wall in the XY plane facing +Z, 2.5 m wide, rising 3.5 m from the origin."""
    for i in range(26 if l == 0 else 12):
        y = r.uniform(.3, 3.4); wdt = 1.3 * math.sin(math.pi * min(.95, y / 3.8 + .1)); x = r.uniform(-wdt, wdt)
        n = nz(V(0, .3, 1) + rv(r, .5)); t1 = nz(np.cross(UP, n)); t1 = rot(t1, n, r.uniform(-.8, .8)); k = r.uniform(.4, .6) * (1.4 if l else 1)
        m.card((x, y, .06 + r.uniform(0, .12)), t1 * k, np.cross(n, t1) * k, cell('ivy'), np.ones(3) * r.uniform(.75, 1), nrm=nz(n + UP * .4), sway=.05, flutter=.4, phase=r.random(), occ=.6 + .4 * r.random())


def curtain(m, r, kind, n, L, W):
    for i in range(n):
        o = V(r.uniform(-.8, .8), 0, r.uniform(-.3, .3)); l = L * r.uniform(.5, 1); d = ring(r.uniform(0, 3.14)); ph = r.random()
        pts = [o - UP * l * (1 - k / 4) + V(math.sin(k + i) * .05, 0, 0) for k in range(5)]
        m.strip(pts, W, d, cell(kind), np.ones(3) * r.uniform(.8, 1), sway=(1, 0), occ=(1, .6), flutter=0, phase=ph, nrm=nz(side(d) + UP * .5))


plant('vines', 2, hang=1)(lambda m, r, v, l: curtain(m, r, 'vine', 5, 3.5 + v * 2, .6))
plant('moss_hanging', 2, hang=1)(lambda m, r, v, l: curtain(m, r, 'moss', 6, 2.5 + v * 1.5, .7))


@plant('roots', 2, 2)
def roots(m, r, v, l):
    for i in range(6):
        a = i / 6 * 6.283 * (.5 if v else 1) + r.uniform(-.3, .3); d = ring(a); sd = side(d); L = r.uniform(1.8, 3.2); k = r.uniform(-.6, .6)
        pts = spline([d * .1 + UP * .5, d * L * .3 + UP * .35 + sd * k * .5, d * L * .55 + UP * .08 + sd * k, d * L * .8 + UP * .15 + sd * k * .4, d * L - UP * .15], 3 if l else 7); n = len(pts) - 1
        m.tube('bark', pts, [.24 * (1 - j / n) + .03 for j in range(n + 1)], 3 if l else 6, rough=.12, seed=i, occ=lambda p, u: .6 + .4 * min(1, max(0, p[1] * 3)))


# ------------------------------------------------------------------ crops
@plant('sunflowers', 3, 3)
def sunflower(m, r, v, l):
    """A clump of sunflowers about 1.3 m across, heads facing +Z."""
    stalks = [(V(0, 0, 0), [2.5, 2.75, 2.35][v])] + [(ring(i * 1.57 + v + r.uniform(-.3, .3)) * r.uniform(.35, .55), r.uniform(1.8, 2.7)) for i in range(4)]
    if l == 2:
        h = 2.9
        for a in (0, 1.25, -1.25):
            d = ring(a + v); m.strip([V(0, -.05, 0), V(0, h, 0)], 1.25, d, cell('sunwall'), (1, 1, 1), sway=(0, .6), occ=(.5, 1), flutter=0, nrm=nz(UP + V(0, 0, .5)))
        m.card((0, 2.3, 0), V(1, 0, 0), V(0, .25, -.95), cell('suntop'), nrm=UP, sway=.6, flutter=0)
        return
    if l == 1:
        for a in (.2, -.9):
            m.strip([V(0, -.05, -.15), V(0, 2.7, -.15)], 1.05, ring(a + (v - 1) * .3), cell('sunwall'), (1, 1, 1), sway=(0, .6), occ=(.45, 1), flutter=.1, nrm=nz(UP + V(0, 0, .6)))
    else:
        # extra broad leaves inside the clump so the field reads as solid
        for i in range(12):
            a = i * 2.4 + v; d = ring(a); y = .35 + i * .13; b = d * .1 + UP * y; L = r.uniform(.6, .8)
            m.strip([b, b + d * L - UP * L * .35], L * .55, nz(side(d) + UP * r.uniform(-.5, .5)), cell('broad'), np.array([.75, .9, .7]) * r.uniform(.8, 1), sway=(y / 3, y / 3 + .1), occ=(.35, .6 + y * .15), flutter=.3, phase=r.random())
    for k, (o, h) in enumerate(stalks if l == 0 else stalks[:3]):
        top = o + V(r.uniform(-.12, .12), h, .12); n = nz(V(r.uniform(-.4, .4), r.uniform(.1, .5), 1)); ph = r.random()
        if l == 0:
            pts = spline([o - UP * .05, o + V(.03, h * .5, 0), V(top[0], h * .93, o[2]), top + UP * .05, top - n * .02], 3)
            stem(m, pts, .026, '#4e6a26', 3)
        nl = 6 if l == 0 else 2
        for i in range(nl):
            u = .18 + .74 * i / nl; a = i * 2.4 + v + k; b = o + V(0, h * u, 0); L = (.66 - abs(u - .5) * .45) * (1 + l * .3); d = ring(a)
            dry = u < .35 and r.random() < .5
            q = [b, b + d * L * .55 + UP * L * .15, b + d * L - UP * L * .4]
            m.strip(q if l == 0 and i % 2 == 0 else [q[0], q[2]], L * .52, nz(side(d) + UP * r.uniform(-.4, .4)), cell('broad'), hexc('#e0c890') if dry else np.array([.9, 1, .9]) * r.uniform(.85, 1), sway=(u, u + .1), occ=(.4 + u * .4, .6 + u * .4), flutter=.6, phase=ph)
        S = r.uniform(.19, .25) * (1.1 if l else 1); c = top + n * .06
        t1 = perp(n); t2 = np.cross(n, t1)
        if l == 0:
            head(m, c, n, S, cell('sunflower'), (1, 1, 1), 1, .18, ph)
            m.card(c - n * .06, t1 * S * .6, t2 * S * .6, cell('clover'), (.8, .9, .7), nrm=-n, sway=1, flutter=.3, occ=.7, phase=ph)
        else: m.card(c, t1 * S, t2 * S, cell('sunflower'), nrm=nz(n + UP * .5), sway=1, flutter=.3)


@plant('wheat', 1, 2)
def wheat(m, r, v, l): tuft(m, r, 'wheat', 4 if l == 0 else 2, 1.15, .65, .3, .1, seg=2 if l == 0 else 1)


@plant('corn', 2, 2)
def corn(m, r, v, l):
    for s in range(2 if l == 0 else 1):
        o = ring(s * 2.1 + v) * .25; h = r.uniform(2.2, 2.7)
        if l == 0: stem(m, [o, o + UP * h * .5, o + UP * h], .025, '#6a7a34', 4, .7)
        else: m.strip([o, o + UP * h], .05, V(1, 0, 0), SOLID, hexc('#6a7a34'), sway=(0, .7), flutter=0)
        n = 8 if l == 0 else 6
        for i in range(n):
            u = .2 + .75 * i / n; a = i * 2.7 + s; d = ring(a); b = o + UP * h * u; L = 1.0 - abs(u - .5) * .8
            q = [b + d * L * t * .8 + UP * L * (.9 * t - 1.0 * t * t) for t in np.linspace(0, 1, 4 if l == 0 else 3)]
            m.strip(q, .1 if l == 0 else .2, side(d), cell('corn'), np.ones(3) * r.uniform(.8, 1), sway=(u * .7, u * .7 + .3), occ=(.4 + .5 * u, .6 + .4 * u), phase=r.random())
        if l == 0:
            d = ring(s); m.tube('leaf', [o + UP * 1.1, o + UP * 1.25 + d * .08, o + UP * 1.4 + d * .13], [.02, .045, .01], 5, col=hexc('#a8a860'), rect=SOLID, sway=lambda p, u: .35)
            for k in range(3): m.strip([o + UP * h, o + UP * (h + .2) + ring(k * 1.3) * .08, o + UP * (h + .3) + ring(k * 1.3) * .18], .012, side(ring(k * 1.3)), SOLID, hexc('#c0a060'), sway=(.7, 1))


@plant('cabbage', 1, 2)
def cabbage(m, r, v, l):
    m.blob('solid', (0, .17, 0), (.17, .16, .17), nu=8 if l == 0 else 5, nv=5 if l == 0 else 3, colf=lambda d, t: hexc('#a8c080') * (1.05 - t * .5))
    for i in range(9 if l == 0 else 5):
        d = ring(i * 2.4); L = .34 - i * .012
        q = [d * .05, d * L * .6 + UP * .05, d * L + UP * .16, d * L * 1.05 + UP * .26]
        m.strip(q if l == 0 else q[::3], [.04, .16, .15, .05] if l == 0 else [.08, .14], side(d), cell('broad', (.2, .2, .8, .7)), (.75, .95, .85), sway=(0, .1), occ=(.5, 1), flutter=.1, fold=.4 if l == 0 else 0)


@plant('pumpkin', 1, 2)
def pumpkin(m, r, v, l):
    rib = lambda d: 1 + .06 * math.cos(math.atan2(d[2], d[0]) * 10)
    m.blob('solid', (0, .24, 0), (.36, .27, .36), nu=20 if l == 0 else 8, nv=8 if l == 0 else 4, deform=rib, colf=lambda d, t: hexc('#e07a18') * (.7 + .3 * (rib(d) - .94) / .12) * (1.05 - .4 * t))
    m.tube('solid', [V(0, .48, 0), V(.02, .58, 0), V(.06, .62, 0)], [.04, .03, .03], 6, col=hexc('#5a5a2a'), rect=SOLID, cap=True)
    for i in range(5 if l == 0 else 2): frond(m, r, ring(i * 1.3) * .3, i * 1.3, .6, .25, 'broad', .5, .5, 3)


@plant('stook', 1, 2)
def stook(m, r, v, l):
    """Bound sheaf of straw."""
    n = 14 if l == 0 else 7
    for i in range(n):
        d = ring(i / n * 6.283); q = [d * .55, d * .3 + UP * .8, d * .16 + UP * 1.25, d * .3 + UP * 1.8, d * .5 + UP * 2.1]
        m.strip(q, [.3, .2, .14, .2, .28], side(d), cell('wheat'), np.ones(3) * r.uniform(.8, 1), sway=(0, .2), occ=(.5, 1), flutter=.2, nrm=nz(d + UP * .4))
    m.lathe('straw', [(.5, 0), (.14, 1.25), (.3, 1.8), (0, 1.9)], sides=8)


# ------------------------------------------------------------------ debris
@plant('fallen_leaves', 2)
def litter(m, r, v, l):
    for i in range(4):
        d = ring(r.uniform(0, 6.28)); c = ring(i * 1.7) * .5 * (i > 0) + UP * (.03 + i * .012)
        m.card(c, d * .7, side(d) * .7, cell('litter'), nrm=UP, flutter=0, occ=.9)


@plant('log', 2, r=.4)
def log(m, r, v, l):
    L = 4 + v * 1.5; R = .32 + v * .1
    pts = spline([V(-L / 2, R * .8, 0), V(0, R * .85, .12), V(L / 2, R * .7, 0)], 8)
    m.tube('bark_moss', pts, [R * (1 - .2 * i / 8) for i in range(9)], 12, rough=.08, seed=v, occ=.85)
    for e, sg in ((0, -1), (8, 1)):
        rr = R * (1 - .2 * e / 8) * .93; P = m.part('solid'); n = V(sg, 0, 0); c = P.v(pts[e] + n * .01, n, SOLID[:2], hexc('#8a6a48'), (0, 0, 0, .8))
        k = [P.v(pts[e] + V(0, math.cos(a), math.sin(a)) * rr, n, SOLID[:2], hexc('#b08a60'), (0, 0, 0, .8)) for a in np.linspace(0, 6.283, 13)]
        for j in range(12): P.i += [c, k[j], k[j + 1]] if sg > 0 else [c, k[j + 1], k[j]]
    for i in range(3):
        b = pts[2 + i * 2]; d = nz(V(r.uniform(-.5, .5), r.uniform(.3, 1), r.choice([-1, 1])))
        m.tube('bark_moss', [b, b + d * .6, b + d * .9 + UP * .1], [.09, .06, .04], 5, cap=True)


@plant('stump', 2, r=.5)
def stump(m, r, v, l):
    R = .45 + v * .25; h = .6 + v * .3
    m.tube('bark_moss', [V(0, -.3, 0), V(0, .1, 0), V(0, h * .5, 0), V(0, h, 0)], [R * 1.5, R * 1.2, R, R * .97], 14, flute=.15, nflute=6, rough=.06, seed=v, occ=lambda p, u: .5 + .5 * u)
    m.lathe('solid', [(R * .95, h), (R * .6, h + .01), (R * .3, h + .015), (0, h + .02)], sides=14, rect=SOLID, colf=lambda t, a: hexc('#a88860') * (1 - .25 * (int(t * 3) % 2)))
    for i in range(5):
        d = ring(i * 1.26 + r.random()); m.tube('bark_moss', spline([d * R * .6 + UP * .35, d * R * 1.4 + UP * .12, d * R * 2.4 - UP * .1], 4), [.2 * R / .45 * (1 - j / 4) + .03 for j in range(5)], 6)


def stick(m, r, o, d, L, R, depth=1):
    pts = [V(o)]
    for i in range(4): d = nz(d + rv(r, .3) * V(1, .3, 1)); pts.append(pts[-1] + d * L / 4)
    m.tube('bark', pts, [R * (1 - i / 5) for i in range(5)], 4 if R > .02 else 3)
    if depth:
        for i in (1, 2, 3): stick(m, r, pts[i], rot(d, UP, r.choice([-1, 1]) * .7), L * .45, R * .55, depth - 1)


plant('branch', 2)(lambda m, r, v, l: stick(m, r, V(-1, .05, 0), V(1, .02, 0), 2.2, .05))
plant('twigs', 2)(lambda m, r, v, l: [stick(m, r, ring(i * 2) * .4 + UP * .015, ring(r.uniform(0, 6.28)), r.uniform(.4, .8), .012, 0) for i in range(5)])
