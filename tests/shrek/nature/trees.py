"""Storybook trees. Each builder takes (name, seed, lod) where lod 0 is full detail, 1 reduced, 2 distant."""
import math, random
import numpy as np
from kit import *


def rv(r, k=1.): return V(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)) * k


class Tree:
    def __init__(s, name, seed, lod, H, bark='bark', tint=(1, 1, 1)):
        s.m = Model(name); s.r = random.Random(seed); s.f = random.Random(seed + 99); s.lod = lod; s.H = H; s.bark = bark; s.tint = np.array(tint, float); s.tips = []
        s.m.meta['h'] = H

    def sway(s, p, u=0): return min(1, max(0, p[1] / s.H)) ** 1.5 * .8 + min(.2, math.hypot(p[0], p[2]) / s.H * .4)

    def limb(s, pts, r0, r1, sides=8, n=None, **kw):
        n = n or max(3, len(pts) * 2)
        if s.lod == 1: sides = max(3, sides // 2); n = max(2, n // 2)
        if s.lod == 2: sides = max(3, sides // 3); n = max(2, n // 3)
        P = spline(pts, n); R = [r0 + (r1 - r0) * (i / n) for i in range(n + 1)]
        prof = kw.pop('prof', None)
        if prof: R = [prof(i / n) for i in range(n + 1)]
        kw.setdefault('occ', lambda p, u: .55 + .45 * min(1, max(0, p[1] / 2.5)) if p[1] < 2.5 else 1 - .4 * min(1, max(0, (p[1] - s.H * .45) / (s.H * .3))))
        s.m.tube(s.bark, P, R, sides, col=s.tint, sway=s.sway, **kw)
        return P

    def grow(s, p, d, L, r, depth, gnarl=.25, up=.1, kids=(2, 3), spread=.7, shrink=.68, start=.4, sides=7, droop=0., least=0):
        R = s.r; p, d = V(p), nz(d); n = 5; pts = [p]
        for i in range(n):
            d = nz(d + rv(R, gnarl) + UP * up - UP * droop * (i / n)); p = p + d * L / n; pts.append(p)
        r1 = r * (.45 if depth else .15)
        if depth >= [0, 0, 1][s.lod] - least and not (s.lod >= 1 and r < .12 and depth == 0 and not least):
            s.limb(pts, r, max(r1, .015), sides if depth else 4, n=n + 1 if depth else 3)
        if depth > 0:
            k = R.randint(*kids); a0 = R.uniform(0, 6.28)
            for i in range(k):
                u = start + (1 - start) * (i + R.uniform(.3, 1)) / k; u = min(u, .999)
                x = u * n; j = int(x); q = pts[j] + (pts[j + 1] - pts[j]) * (x - j); t = nz(pts[j + 1] - pts[j])
                side = rot(perp(t), t, a0 + i * 2.4)
                nd = nz(t * (1 - spread * .6) + side * spread + UP * .15)
                s.grow(q, nd, L * shrink * R.uniform(.8, 1.15) * (1.15 - u * .4), (r + (r1 - r) * u) * .7, depth - 1, gnarl, up, kids, spread, shrink, start, max(5, sides - 2), droop, least)
        else:
            s.tips.append((pts[-1], d, pts[-3]))
        return pts

    def roots(s, n, R, reach, h, r0=None, arch=0.):
        for i in range(n):
            a = i / n * 6.283 + s.r.uniform(-.3, .3); d = V(math.cos(a), 0, math.sin(a)); sd = V(-d[2], 0, d[0]); L = reach * s.r.uniform(.7, 1.3); w = s.r.uniform(-.4, .4) * L * .4
            pts = [d * R * .3 + UP * h, d * R * 1.1 + UP * (h * .45 + arch), d * (R + L * .5) + sd * w + UP * (.12 + arch * .8), d * (R + L) + sd * w * 1.5 - UP * .25]
            if s.lod < 2: s.limb(pts, r0 or R * .5, .04, 6, n=7, flat=.8)

    def clump(s, c, rad, count, size, kind, tint=(1, 1, 1), crown=None, squash=.75, kinds=None):
        """A rounded mass of leaf cards."""
        R = s.f; c = V(c); crown = c if crown is None else V(crown)
        if s.lod == 1: count, size = max(3, int(count * .45)), size * 1.4
        if s.lod == 2: count, size = max(1, int(count * .14)), size * 2.3
        ph = R.random()
        for i in range(count):
            y = 1 - 2 * (i + .5) / count; a = i * 2.4 + R.uniform(0, 1); q = math.sqrt(max(0, 1 - y * y))
            d = nz(V(q * math.cos(a), y, q * math.sin(a)) + rv(R, .25))
            shell = R.uniform(.55, 1.)
            p = c + d * V(rad, rad * squash, rad) * shell
            fnrm = nz(d + rv(R, .7)); t1 = nz(np.cross(fnrm, rv(R) + V(0, .01, 0))); t2 = np.cross(fnrm, t1)
            sz = size * R.uniform(.8, 1.2)
            k = R.choice(kinds) if kinds else kind
            out = nz((p - c) / V(1, squash, 1) + 1e-3); glob = nz(p - crown + 1e-3)
            n = nz(out * .55 + glob * .45 + UP * .25)
            oc = np.clip(.35 + .45 * (shell - .5) * 2 * .6 + .3 * (d[1] * .5 + .5) + .15 * glob[1], .25, 1)
            v = R.uniform(.85, 1.0); col = np.array(tint) * v * np.array([R.uniform(.92, 1), 1, R.uniform(.85, 1)])
            P = s.m.part('leaf'); b = len(P.p)
            s.m.card(p, t1 * sz, t2 * sz, cell(k), col, nrm=n, sway=min(1, s.sway(p) + .1), flutter=1, phase=(ph + R.uniform(0, .3)) % 1, occ=oc)
            for j in range(4):  # round each card a little
                P.n[b + j] = tuple(nz(n + nz(V(P.p[b + j]) - c) * .5))

    def hang(s, p, L, W, kind, tint=(1, 1, 1), n=2, occ=(.6, 1.), arc=.5):
        out = nz(V(p[0], 0, p[2]) + 1e-3); a0 = math.atan2(out[0], -out[2]) + s.f.uniform(-.5, .5); ph = s.f.random(); sw = s.sway(p)
        for i in range(n):
            a = a0 + i * 1.3; sd = V(math.cos(a), 0, math.sin(a))
            K = 4 if s.lod == 0 else 2
            pts = [V(p) + out * W * arc * math.sin(min(1, k / K * 2.2) * 1.5708) + UP * (.25 - (L + .25) * k / K) for k in range(K + 1)]
            # texture top at the anchor: build bottom-up
            s.m.strip(pts[::-1], W, sd, cell(kind), tint, sway=(min(1, sw + .5), sw), occ=(occ[1], occ[0]), flutter=0, phase=ph, nrm=nz(out + UP * .4))
            P = s.m.part('leaf'); M = (K + 1) * 2
            for j in range(M):
                w = P.w[-M + j]; P.w[-M + j] = (w[0], 1 - (j // 2) / K, w[2], w[3])


def oak(name, seed, lod, H=11, R0=.6, spread=1., gnarl=.28, leaf='oak', tint=(1, 1, 1), bark='bark', btint=(1, 1, 1), trunk=.32, limbs=5, moss=0):
    t = Tree(name, seed, lod, H, bark, btint); r = t.r; t.m.meta['r'] = R0
    lean = rv(r, .12); lean[1] = 0
    top = V(0, H * trunk, 0) + lean * H * .5
    mid = V(0, H * trunk * .5, 0) + rv(r, .3) * V(1, 0, 1)
    t.limb([V(0, -.8, 0), V(0, .5, 0), mid, top, top + UP * .8], R0, R0 * .7, 12, n=8, prof=lambda u: R0 * (1.5 - .6 * min(1, u * 4) - .5 * max(0, u - .6)), flute=lambda u: .22 * (1 - u) + .06, nflute=5, twist=.8, rough=.08, seed=seed)
    t.roots(6, R0 * .9, R0 * 2.6, 1.0)
    for i in range(limbs):
        a = i / limbs * 6.283 + r.uniform(-.4, .4); el = r.uniform(.45, .95)
        d = V(math.cos(a) * spread, el, math.sin(a) * spread)
        t.grow(top - UP * r.uniform(0, .8), d, H * .42 * r.uniform(.85, 1.1), R0 * .55, 2, gnarl, .06, (2, 3), .75, .62, .35, 8)
    t.grow(top, UP + rv(r, .2), H * .4, R0 * .5, 2, gnarl, .1, (3, 3), .8, .6, .4, 7)
    crown = sum(p for p, _, _ in t.tips) / len(t.tips) - UP * 1.5
    for p, d, q in t.tips:
        t.clump(p + d * .4, H * .15, 10, H * .095, leaf if lod < 2 else 'canopy', tint, crown, kinds=[leaf, leaf, 'oak2'] if leaf == 'oak' and lod < 2 else None)
    if moss and lod < 2:
        for p, d, q in t.tips[::3 if lod == 0 else 6]: t.hang(q, t.f.uniform(1.5, 3.2), .7, 'moss')
    return t.m


def sycamore(name, seed, lod):
    """Pale, twisting old-forest tree with a high open crown."""
    H = 17; t = Tree(name, seed, lod, H, 'bark_plane'); r = t.r; t.m.meta['r'] = .75
    pts = [V(0, -.8, 0), V(0, 1, 0)]
    for i in range(1, 5): pts.append(V(math.sin(i * 1.3 + seed) * .7, 1 + i * 2.1, math.cos(i * 1.1 + seed) * .6))
    t.limb(pts, .8, .4, 12, n=12, prof=lambda u: .95 * (1 - u * .6) + .6 * max(0, 1 - u * 6) ** 2, flute=.08, nflute=4, twist=.5, rough=.1, seed=seed)
    t.roots(5, .8, 1.8, 1.1)
    for i in range(6):
        a = i * 2.4 + r.uniform(0, .5); k = 2 + i % 4; base = pts[min(k, 5)] if i < 4 else pts[-1]
        t.grow(base, V(math.cos(a), r.uniform(.5, 1.1), math.sin(a)), r.uniform(5.5, 7.5), .36, 2, .38, .05, (2, 3), .8, .6, .45, 8)
    crown = V(0, H * .65, 0)
    for p, d, q in t.tips: t.clump(p, 2.3, 9, 1.4, 'oak2' if lod < 2 else 'canopy', (.95, 1, .9), crown, .6)
    return t.m


def willow(name, seed, lod):
    H = 10; t = Tree(name, seed, lod, H, 'bark', (.85, .85, .8)); r = t.r; t.m.meta['r'] = .6
    lean = V(1.2, 0, .3)
    t.limb([V(0, -.6, 0), V(.1, 1, 0), lean * .6 + UP * 2.4, lean + UP * 3.6], .65, .45, 11, n=8, prof=lambda u: .7 - .25 * u + .35 * max(0, 1 - u * 4), flute=.15, twist=1.2, rough=.1, seed=seed)
    t.roots(6, .6, 1.8, .8)
    top = lean + UP * 3.4; anchors = []
    for i in range(7):
        a = i / 7 * 6.283 + r.uniform(-.3, .3); d = V(math.cos(a), 0, math.sin(a)); L = r.uniform(3.6, 5)
        pts = [top, top + d * L * .3 + UP * 2.6, top + d * L * .7 + UP * 3.8 + rv(r, .3), top + d * L + UP * 3.0]
        P = t.limb(pts, .32, .06, 7, n=8)
        F = spline(pts, 8); anchors += F[3:]
        for j in (-1, 1):
            e = rot(d, UP, j * .5); q = [F[4], F[4] + e * 1.5 + UP * 1.3, F[4] + e * 2.8 + UP * .9]
            if lod < 2: t.limb(q, .12, .03, 5, n=4)
            anchors += spline(q, 4)[2:]
    crown = top + UP * 2
    for i, p in enumerate(anchors):
        if i % (2 if lod == 0 else 1) == 0: t.clump(p + UP * .3, 1.3, 5 if lod == 0 else 5, 1.0, 'small' if lod < 2 else 'canopy', (1, 1, .8), crown, .6)
    rr = random.Random(seed)
    for i, p in enumerate(anchors):
        dist = math.hypot(p[0] - top[0], p[2] - top[2])
        if dist < 1.8: continue
        if lod == 2 and i % 3 or lod == 1 and i % 2: continue
        q = p + V(rr.uniform(-.6, .6), .3, rr.uniform(-.6, .6))
        t.hang(q, min(q[1] - .8, rr.uniform(2.8, 5)), [.8, 1.3, 2.][lod], 'willow', (rr.uniform(.85, 1), 1, .85), 2 if lod == 0 and i % 2 else 1, (.55, .95), .8)
    return t.m


def swamp_tree(name, seed, lod):
    """Twisted trunk on stilt roots, crooked limbs, curtains of moss."""
    H = 12; t = Tree(name, seed, lod, H, 'bark_moss'); r = t.r; t.m.meta['r'] = .7
    sp = [V(0, .8, 0)]
    for i in range(1, 6): sp.append(V(math.sin(i * 1.5 + seed) * .55 * (1 + i * .2), .8 + i * 1.15, math.cos(i * 1.2 + seed * 2) * .5))
    t.limb(sp, .7, .38, 12, n=14, prof=lambda u: .75 - .4 * u + .12 * math.sin(u * 14), flute=.2, nflute=5, twist=1.6, rough=.12, seed=seed)
    for i in range(8):
        a = i / 8 * 6.283 + r.uniform(-.25, .25); d = V(math.cos(a), 0, math.sin(a)); sd = V(-d[2], 0, d[0]); L = r.uniform(1.8, 3.2); h = r.uniform(1.2, 2.6); k = r.uniform(-.5, .5)
        if lod < 2: t.limb([d * .2 + UP * h, d * .9 + UP * (h * .85) + sd * k * .3, d * L * .65 + UP * (h * .45) + sd * k, d * L + sd * k * .5 - UP * .5], .3, .07, 6, n=8, rough=.1, seed=i)
    if lod == 2: t.limb([V(0, -.5, 0), sp[0] + UP * .5], 1.4, .6, 6)
    for i in range(6):
        a = i / 6 * 6.283 + r.uniform(-.4, .4); base = sp[3 + i % 3] if i < 4 else sp[-1]
        t.grow(base, V(math.cos(a), r.uniform(.25, .8), math.sin(a)), r.uniform(4, 5.5), .3, 2, .45, .04, (2, 3), .85, .62, .4, 7, droop=.12)
    crown = sp[-1] + UP
    for i, (p, d, q) in enumerate(t.tips):
        if i % 4: t.clump(p + UP * .2, 1.8, 9, 1.1, 'small' if lod < 2 else 'canopy2', (.9, .95, .75), crown, .55)
        if lod < 2 and i % (2 if lod == 0 else 4) == 0: t.hang(q if i % 4 else p, t.f.uniform(1.8, 4), .8 if lod == 0 else 1.2, 'moss' if i % 3 else 'vine', n=2 if lod == 0 else 1, arc=.2)
    return t.m


def birch(name, seed, lod):
    H = 12; t = Tree(name, seed, lod, H, 'bark_birch'); r = t.r; t.m.meta['r'] = .2
    stems = 1 if seed % 2 else 2
    for sI in range(stems):
        off = V(sI * .9 - (stems - 1) * .45, 0, 0); h = H * (1 - sI * .15)
        pts = [off * .3 - UP * .4, off * .5 + UP * 2, off + UP * h * .45 + rv(r, .3), off * 1.6 + UP * h * .75 + rv(r, .4), off * 2 + UP * h]
        t.limb(pts, .2, .03, 8, n=10, prof=lambda u: .2 * (1 - u * .88) + .08 * max(0, 1 - u * 8)); P = spline(pts, 10)
        for i in range(11):
            u = .35 + .6 * i / 11; q = P[int(u * (len(P) - 1))]; a = i * 2.4 + sI
            t.grow(q, V(math.cos(a), .9, math.sin(a)), 3.4 * (1.15 - u * .7), .07, 1, .25, .05, (2, 2), .7, .6, .5, 5, droop=.25)
    crown = V(0, H * .62, 0)
    for p, d, q in t.tips: t.clump(p, 1.25, 6, .95, 'birch', (1, 1, 1), crown, .9)
    return t.m


def conifer(name, seed, lod, H=16, W=3.6, base=2.5, kind='pine', tint=(1, 1, 1)):
    t = Tree(name, seed, lod, H, 'bark', (.9, .8, .75)); r = t.r; t.m.meta['r'] = H * .025
    t.limb([V(0, -.5, 0), V(0, H * .5, 0), V(0, H, 0)], H * .028, .03, 9, n=6, prof=lambda u: H * .026 * (1 - u) + .03 + H * .015 * max(0, 1 - u * 10))
    y = base; step = [.55, .9, 1.7][lod] * H / 16
    while y < H - .4:
        u = (y - base) / (H - base); L = W * (1 - u) ** .85 * min(1, .55 + u * 5) + .35; n = [7, 5, 4][lod] if u < .7 else [5, 4, 3][lod]
        for i in range(n):
            a = i / n * 6.283 + y * 1.9 + r.uniform(-.3, .3); l = L * r.uniform(.8, 1.15)
            d = V(math.cos(a), 0, math.sin(a)); sd = V(-d[2], 0, d[0]); o = V(0, y + r.uniform(-.15, .15), 0)
            droop = -.35 + u * .6
            pts = [o, o + d * l * .5 + UP * (droop * l * .5 - .1 * l), o + d * l + UP * (droop * l + .05 * l)]
            roll = r.uniform(-.5, .5); side = nz(sd + UP * roll)
            col = np.array(tint) * r.uniform(.8, 1); sw = t.sway(o); ph = r.random()
            t.m.strip(pts if lod < 2 else [pts[0], pts[2]], l * .48, side, cell(kind), col, sway=(sw, min(1, sw + .3)), occ=(.35, 1), flutter=.6, phase=ph, nrm=nz(d + UP * .8))
            if lod == 0: t.m.strip(pts, l * .3, nz(UP + sd * .3), cell(kind), col * .85, sway=(sw, min(1, sw + .3)), occ=(.35, .9), flutter=.6, phase=ph, nrm=nz(d + UP * .6))
        y += step * r.uniform(.85, 1.15)
    return t.m


def redwood(name, seed, lod):
    """Giant straight forest trunk; the crown starts far overhead."""
    H = 44; t = Tree(name, seed, lod, H, 'bark_red'); r = t.r; t.m.meta['r'] = 1.6
    pts = [V(0, -1, 0), V(0, 3, 0), V(.2, 14, 0), V(0, 28, .2), V(0, H, 0)]
    t.limb(pts, 1.5, .3, 16, n=16, prof=lambda u: 1.6 * (1 - u * .75) + .9 * max(0, 1 - u * 9) ** 2, flute=lambda u: .1 + .1 * (1 - u), nflute=7, twist=.05, rough=.05, seed=seed, occ=lambda p, u: .6 + .4 * min(1, u * 12) - .4 * max(0, u - .5))
    for i in range(5 if lod == 0 else 0):  # dead stubs
        a = r.uniform(0, 6.28); y = r.uniform(9, 20); d = V(math.cos(a), .1, math.sin(a))
        t.limb([V(0, y, 0) + d, V(0, y, 0) + d * r.uniform(2, 3.2)], .14, .04, 5, n=2)
    y = 20.
    while y < H:
        u = (y - 20) / (H - 20); n = [5, 4, 3][lod]
        for i in range(n):
            a = i / n * 6.283 + y; d = V(math.cos(a), 0, math.sin(a)); l = (5.5 * (1 - u) ** .7 + 1.5) * r.uniform(.7, 1.2); o = V(0, y, 0)
            if lod == 0 and i % 2 == 0: t.limb([o, o + d * l * .8 + UP * .3], .2, .05, 4, n=2)
            sd = nz(V(-d[2], r.uniform(-.4, .4), d[0]))
            t.m.strip([o + d * .8, o + d * l * .55 + UP * .2, o + d * l * 1.1 - UP * .6], l * .5, sd, cell('pine'), np.array([.9, 1, .85]) * r.uniform(.8, 1), sway=(.3, .7), occ=(.4, 1), phase=r.random(), nrm=nz(d + UP * .5))
        y += [2.2, 3.2, 5][lod]
    return t.m


def dead_tree(name, seed, lod):
    H = 8; t = Tree(name, seed, lod, H, 'bark', (.62, .6, .6)); r = t.r; t.m.meta['r'] = .35
    t.grow(V(0, -.5, 0), V(.15, 1, 0), 4.2, .42, 3, .4, .05, (2, 3), .85, .66, .5, 9, least=1)
    t.roots(5, .35, 1.2, .6)
    if lod < 2:
        for p, d, q in t.tips[::2 if lod == 0 else 4]:
            sd = nz(np.cross(d, rv(r))); t.m.card(p + d * .4, sd * .7, d * .7, cell('twig'), (.8, .78, .75), nrm=UP, sway=.8, flutter=.2, phase=r.random())
    return t.m


def cypress(name, seed, lod):
    H = 9; t = Tree(name, seed, lod, H); r = t.r; t.m.meta['r'] = .2
    t.limb([V(0, -.3, 0), V(0, 3, 0)], .2, .12, 6, n=2)
    prof = lambda u: 1.05 * math.sin(math.pi * min(1, u * .85 + .15) ** .8) ** .8 * (1 - u * .35)
    # dark core so the column reads solid
    core = [(prof(i / 8) * .7, .8 + i / 8 * (H - 1)) for i in range(9)] + [(0, H - .2)]
    t.m.lathe('leaf', core, sides=[8, 6, 5][lod], col=hexc('#1e3018'), rect=SOLID, w=(.3, 0, 0, .5))
    n = [150, 70, 26][lod]; sz = [.62, .9, 1.3][lod]
    for i in range(n):
        u = (i + r.random()) / n; a = i * 2.4; R = prof(u); d = V(math.cos(a), 0, math.sin(a)); p = d * R * .85 + UP * (.9 + u * (H - 1.2))
        up = nz(UP + d * .35); sd = nz(np.cross(up, d)); sd = rot(sd, up, r.uniform(-.6, .6))
        k = sz * (.5 + .5 * min(1, R + .2))
        t.m.card(p, sd * k, up * k * 1.2, cell('cypress'), np.ones(3) * r.uniform(.8, 1), nrm=nz(d + UP * .3), sway=t.sway(p), flutter=.4, phase=r.random(), occ=.6 + .4 * u)
    return t.m


def sapling(name, seed, lod):
    H = 3.6; t = Tree(name, seed, lod, H); r = t.r; t.m.meta['r'] = .06
    t.grow(V(0, -.2, 0), V(.05, 1, 0), 2.4, .06, 2, .2, .1, (3, 4), .8, .55, .45, 6)
    for p, d, q in t.tips: t.clump(p, .55, 5, .45, 'oak2', (1, 1, .85), V(0, 2.4, 0))
    return t.m


def elm(name, seed, lod):
    """Rounded storybook crown on a clear trunk, as along the country roads."""
    return oak(name, seed, lod, H=12, R0=.42, spread=.75, gnarl=.18, leaf='oak2', trunk=.36, limbs=5)


TREES = {
    'oak': [lambda n, l: oak(n, 3, l), lambda n, l: oak(n, 8, l, H=13, R0=.75, spread=1.15, gnarl=.33, trunk=.28, limbs=6), lambda n, l: oak(n, 21, l, H=9, R0=.45, gnarl=.22)],
    'elm': [lambda n, l: elm(n, 5, l), lambda n, l: elm(n, 12, l)],
    'sycamore': [lambda n, l: sycamore(n, 2, l), lambda n, l: sycamore(n, 7, l)],
    'willow': [lambda n, l: willow(n, 4, l), lambda n, l: willow(n, 9, l)],
    'swamp_tree': [lambda n, l: swamp_tree(n, 1, l), lambda n, l: swamp_tree(n, 6, l), lambda n, l: swamp_tree(n, 13, l)],
    'birch': [lambda n, l: birch(n, 3, l), lambda n, l: birch(n, 4, l)],
    'pine': [lambda n, l: conifer(n, 1, l), lambda n, l: conifer(n, 2, l, 24, 3.4, 10)],
    'redwood': [lambda n, l: redwood(n, 1, l), lambda n, l: redwood(n, 2, l)],
    'dead_tree': [lambda n, l: dead_tree(n, 6, l), lambda n, l: dead_tree(n, 11, l)],
    'cypress': [lambda n, l: cypress(n, 1, l)],
    'sapling': [lambda n, l: sapling(n, 1, l), lambda n, l: sapling(n, 2, l)],
}
