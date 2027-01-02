"""Storybook trees. Each builder takes (name, seed, lod) where lod 0 is full detail, 1 reduced, 2 distant."""
import math, random
import numpy as np
from kit import *


def rv(r, k=1.): return V(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)) * k


class Tree:
    def __init__(s, name, seed, lod, H, bark='bark', tint=(1, 1, 1)):
        s.m = Model(name); s.r = random.Random(seed); s.f = random.Random(seed + 99); s.lod = lod; s.H = H; s.bark = bark; s.tint = np.array(tint, float); s.tips = []; s.twist = False; s.limbs = []
        s.m.meta['h'] = H

    def sway(s, p, u=0): return min(1, max(0, p[1] / s.H)) ** 1.5 * .8 + min(.2, math.hypot(p[0], p[2]) / s.H * .4)

    def limb(s, pts, r0, r1, sides=8, n=None, **kw):
        n = n or max(3, len(pts) * 2)
        if s.lod == 1: sides = max(3, sides // 2); n = max(2, n // 2)
        if s.lod == 2:
            sides = max(3, min(5, sides // 3)); n = max(1, min(4, n // 4))
            for k in ('flute', 'rough'): kw.pop(k, None)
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
        if depth == 1: s.limbs.append(pts)
        if depth >= [0, 0, 2][s.lod] - least and not (s.lod >= 1 and r < .12 and depth == 0 and not least) and not (s.lod == 1 and depth == 0 and not least and r < .2):
            s.limb(pts, r, max(r1, .015), sides if depth else 3, n=n if depth else 2, **(dict(flute=.12, nflute=4, twist=2.5) if s.twist and depth and s.lod == 0 else {}))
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
            if s.lod < 2: s.limb(pts, r0 or R * .5, .04, 5, n=5, flat=.8)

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

    def canopy(s, count, size, kinds, tint=(1, 1, 1), squash=1., fill=.55, lobes=None, spray='leaves', depth=.5, spread=1.):
        """One coherent crown over all twig tips: masses merge into lobes, normals follow the whole crown,
        and the inside and underside fall into shade."""
        R = s.f; T = np.array([p + d * size * .4 for p, d, _ in s.tips])
        if not len(T): return
        c = T.mean(0); ext = np.maximum(np.abs(T - c).max(0), size) * spread
        ext[1] *= squash
        # gather tips into a handful of lobes
        K = lobes or max(3, min(9, len(T) // 5)); C = T[np.linspace(0, len(T) - 1, K).astype(int)].copy()
        for _ in range(6):
            lab = ((T[:, None] - C[None]) ** 2).sum(2).argmin(1)
            for k in range(K):
                if (lab == k).any(): C[k] = T[lab == k].mean(0)
        rad = np.array([max(size * 1.1, np.sqrt(((T[lab == k] - C[k]) ** 2).sum(1).mean()) * 1.3 + size * .5) if (lab == k).any() else size for k in range(K)]) * spread
        n = [count, int(count * .45), max(10, int(count * .13))][s.lod]; sz0 = size * [1, 1.45, 2.5][s.lod]
        P = s.m.part('leaf'); kinds = [kinds] if isinstance(kinds, str) else kinds
        hue = [np.array([R.uniform(.88, 1.05), R.uniform(.95, 1.03), R.uniform(.8, 1.05)]) for _ in range(K)]
        phs = [R.random() for _ in range(K)]
        core = c - UP * ext[1] * .35
        for i in range(n):
            k = i % K; y = R.uniform(-.75, 1); a = R.uniform(0, 6.283); q = math.sqrt(1 - y * y); d = V(q * math.cos(a), y, q * math.sin(a))
            if R.random() < (1 - fill) * .5:   # bridge between lobes
                p = c + d * ext * V(1, 1, 1) * R.uniform(.6, .95)
            else:
                p = C[k] + d * rad[k] * V(1, .8 * squash, 1) * R.uniform(.55, 1.05)
            rel = (p - core) / ext; out = min(1.2, np.linalg.norm(rel)); glob = nz(rel + 1e-3); loc = nz(p - C[k] + 1e-3)
            edge = s.lod == 0 and spray and out > .8 and R.random() < .3
            fn = nz(glob * .6 + loc * .4 + rv(R, .75))
            if edge:
                up = nz(glob + rv(R, .4)); rt = nz(np.cross(up, rv(R) + V(0, .01, 0))); kind = spray; p = p + glob * sz0 * .4
            else:
                rt = nz(np.cross(fn, rv(R) + V(0, .01, 0))); up = np.cross(fn, rt); kind = R.choice(kinds) if s.lod < 2 else ('canopy2' if 'small' in kinds else 'canopy')
            sz = sz0 * R.uniform(.75, 1.25) * (1.15 if edge else 1)
            nrm = nz(glob * .7 + loc * .3 + UP * .2)
            oc = np.clip(1 - depth * (1.15 - out) * 1.3 + .25 * glob[1] - .1, .25, 1)
            col = np.minimum(1, np.array(tint) * hue[k] * R.uniform(.86, 1.0))
            b = len(P.p)
            s.m.card(p, rt * sz, up * sz, cell(kind), col, nrm=nrm, sway=min(1, s.sway(p) + .1), flutter=1, phase=(phs[k] + R.uniform(0, .3)) % 1, occ=oc)
            for j in range(4):
                P.n[b + j] = tuple(nz(nrm + nz((V(P.p[b + j]) - core) / ext + 1e-3) * .8))
        return c, ext

    def hang(s, p, L, W, kind, tint=(1, 1, 1), n=2, occ=(.6, 1.), arc=.5):
        out = nz(V(p[0], 0, p[2]) + 1e-3); a0 = math.atan2(out[0], -out[2]) + s.f.uniform(-.5, .5); ph = s.f.random(); sw = s.sway(p)
        for i in range(n):
            a = a0 + i * 1.3; sd = V(math.cos(a), 0, math.sin(a))
            K = 3 if s.lod == 0 else 1
            pts = [V(p) + out * W * arc * math.sin(min(1, k / K * 2.2) * 1.5708) + UP * (.25 - (L + .25) * k / K) for k in range(K + 1)]
            # texture top at the anchor: build bottom-up
            s.m.strip(pts[::-1], W, sd, cell(kind), tint, sway=(min(1, sw + .5), sw), occ=(occ[1], occ[0]), flutter=0, phase=ph, nrm=nz(out + UP * .4))
            P = s.m.part('leaf'); M = (K + 1) * 2
            for j in range(M):
                w = P.w[-M + j]; P.w[-M + j] = (w[0], 1 - (j // 2) / K, w[2], w[3])


def oak(name, seed, lod, H=11, R0=.6, spread=1., gnarl=.28, leaf=('oak', 'oak', 'oak2'), tint=(1, 1, 1), bark='bark', btint=(1, 1, 1), trunk=.32, limbs=5, moss=0, el=(.45, .95), squash=1., lean=.12, count=300, lobes=None, fill=.6, reach=.42):
    t = Tree(name, seed, lod, H, bark, btint); r = t.r; t.m.meta['r'] = R0
    ln = rv(r, lean); ln[1] = 0
    top = V(0, H * trunk, 0) + ln * H * .5
    mid = V(0, H * trunk * .5, 0) + rv(r, .3) * V(1, 0, 1) + ln * H * .15
    t.limb([V(0, -.8, 0), V(0, .5, 0), mid, top, top + UP * .8], R0, R0 * .7, 10, n=7, prof=lambda u: R0 * (1.5 - .6 * min(1, u * 4) - .5 * max(0, u - .6)), flute=lambda u: .22 * (1 - u) + .06, nflute=5, twist=.8, rough=.08, seed=seed)
    t.roots(5, R0 * .9, R0 * 2.6, 1.0)
    for i in range(limbs):
        a = i / limbs * 6.283 + r.uniform(-.5, .5); e = r.uniform(*el)
        d = V(math.cos(a) * spread, e, math.sin(a) * spread) + ln * 2
        t.grow(top - UP * r.uniform(0, 1.2), d, H * reach * r.uniform(.75, 1.2), R0 * .55, 2, gnarl, .06, (2, 3), .75, .62, .35, 7)
    t.grow(top, UP + rv(r, .25), H * reach * .95, R0 * .5, 2, gnarl, .1, (3, 3), .8, .6, .4, 6)
    t.canopy(count, H * .1, list(leaf), tint, squash, fill, lobes)
    if moss and lod < 2:
        for p, d, q in t.tips[::3 if lod == 0 else 6]: t.hang(q, t.f.uniform(1.5, 3.2), .7, 'moss')
    return t.m


def sycamore(name, seed, lod):
    """Pale, twisting old-forest tree with a high open crown."""
    H = 17; t = Tree(name, seed, lod, H, 'bark_plane'); r = t.r; t.m.meta['r'] = .75
    pts = [V(0, -.8, 0), V(0, 1, 0)]
    for i in range(1, 5): pts.append(V(math.sin(i * 1.3 + seed) * .7, 1 + i * 2.1, math.cos(i * 1.1 + seed) * .6))
    t.limb(pts, .8, .4, 10, n=10, prof=lambda u: .95 * (1 - u * .6) + .6 * max(0, 1 - u * 6) ** 2, flute=.08, nflute=4, twist=.5, rough=.1, seed=seed)
    t.roots(5, .8, 1.8, 1.1)
    for i in range(6):
        a = i * 2.4 + r.uniform(0, .5); k = 2 + i % 4; base = pts[min(k, 5)] if i < 4 else pts[-1]
        t.grow(base, V(math.cos(a), r.uniform(.5, 1.1), math.sin(a)), r.uniform(5.5, 7.5), .36, 2, .38, .05, (2, 3), .8, .6, .45, 7)
    t.canopy(260, 1.5, ['oak2', 'oak2', 'leaves'], (.95, 1, .9), .8, .9, 6)
    return t.m


def drape(t, top, out, L, W, kind, tint, rise=.6, reach=1.2, occ=(.5, 1.), K=5, flare=.3, lift=1.2):
    """A curtain that arcs up and out from `top` and then falls."""
    ph = t.f.random(); sw = t.sway(top); sd = nz(np.cross(UP, out) + rv(t.f, .35) * V(1, 0, 1))
    pts = []
    for k in range(K + 1):
        u = k / K; o = reach * (1 - (1 - min(1, u * 2.2)) ** 2) + flare * u
        y = rise * math.sin(min(1, u * 2.5) * math.pi * .5) - (L + rise) * max(0, u - .2) ** 1.25 / .8 ** 1.25
        pts.append(top + out * o + UP * y)
    ws = [W * (.55 + .45 * min(1, k / K * 3)) * (1 - .25 * (k / K) ** 2) for k in range(K + 1)]
    t.m.strip(pts[::-1], ws[::-1], sd, cell(kind), tint, sway=(min(1, sw + .5), sw), occ=(occ[1], occ[0]), flutter=0, phase=ph, nrm=nz(out + UP * .4))
    P = t.m.part('leaf'); M = (K + 1) * 2
    for j in range(M):
        u = 1 - (j // 2) / K; w = P.w[-M + j]
        P.w[-M + j] = (w[0], u, w[2], w[3]); P.n[-M + j] = tuple(nz(out * (.5 + u) + UP * (lift - u * lift)))


def willow(name, seed, lod):
    """Domed weeping crown: curtains spring from several heights and fall to uneven lengths."""
    H = 11; t = Tree(name, seed, lod, H, 'bark', (.85, .85, .8)); r = t.r; t.m.meta['r'] = .6
    lean = V(1.2, 0, .3) * (1 if seed % 2 else -.8)
    t.limb([V(0, -.6, 0), V(.1, 1, 0), lean * .6 + UP * 2.4, lean + UP * 3.6], .65, .45, 10, n=7, prof=lambda u: .7 - .25 * u + .35 * max(0, 1 - u * 4), flute=.15, twist=1.2, rough=.1, seed=seed)
    t.roots(5, .6, 1.8, .8)
    top = lean + UP * 3.4; domes = []
    for i in range(6):
        a = i / 6 * 6.283 + r.uniform(-.35, .35); d = V(math.cos(a), 0, math.sin(a)); L = r.uniform(2.2, 3.6) if i else .6; h = r.uniform(2.6, 4.2) if i else 5.2
        apex = top + d * L + UP * h
        t.limb([top, top + d * L * .35 + UP * h * .6, apex, apex + d * 1.3 - UP * .7], .3, .05, 6, n=6)
        domes.append((apex, d, r.uniform(1.6, 2.3)))
    f = t.f
    for apex, d, R in domes:
        t.clump(apex - UP * .5, R * .9, 12, 1.15, 'small' if lod < 2 else 'canopy', (.8, .85, .7), top + UP * 2, .8)
        n = [22, 10, 5][lod]
        for k in range(n):
            a = k / n * 6.283 + f.uniform(-.2, .2); o = V(math.cos(a), 0, math.sin(a))
            if np.dot(o, d) < -.3 and R and (apex - top) @ d > 1.5 and f.random() < .7: continue
            st = apex + o * R * f.uniform(.1, .6) + UP * f.uniform(-.5, .7)
            L = min(st[1] - f.uniform(.5, 1.6), f.uniform(3, 6.5))
            drape(t, st, o, L, [.85, 1.3, 2.0][lod] * f.uniform(.8, 1.2), 'willow', np.array([.62, .72, .6]) * f.uniform(.8, 1.1), rise=f.uniform(.3, .9), reach=R * f.uniform(.8, 1.3), occ=(.4, .8), K=[4, 3, 2][lod], lift=.8)
    return t.m


def swamp_tree(name, seed, lod, H=17, R0=1.0, twist=1.):
    """Massive twisted trunk on flared stilt roots, crooked limbs, curtains of ivy and moss."""
    t = Tree(name, seed, lod, H, 'bark_moss'); r = t.r; t.m.meta['r'] = R0; t.twist = True
    ph = r.uniform(0, 6.28); sp = [V(0, -.6, 0), V(0, 1.2, 0)]
    for i in range(1, 7):
        u = i / 6; w = (.5 + 1.3 * u) * twist
        sp.append(V(math.sin(i * 1.25 + ph) * w, 1.2 + u * H * .58, math.cos(i * 1.05 + ph * 2) * w * .9))
    t.limb(sp, R0, R0 * .4, 12, n=16, prof=lambda u: R0 * (1 - .62 * u) + R0 * .7 * max(0, 1 - u * 5) ** 2 + .08 * math.sin(u * 17), flute=.22, nflute=5, twist=1.1, rough=.12, seed=seed)
    S = spline(sp, 20)
    for i in range(7):
        a = i / 7 * 6.283 + r.uniform(-.3, .3); d = V(math.cos(a), 0, math.sin(a)); sd = V(-d[2], 0, d[0]); L = r.uniform(2.2, 3.8) * R0; h = r.uniform(1.4, 3.2); k = r.uniform(-.6, .6)
        if lod < 2 or i % 3 == 0: t.limb([d * .3 + UP * h, d * R0 * 1.2 + UP * (h * .8) + sd * k * .3, d * L * .7 + UP * (h * .35) + sd * k, d * L + sd * k * .5 - UP * .6], .42 * R0, .08, 6, n=6, rough=.1, seed=i, flat=.75)
    nl = r.randint(5, 7)
    for i in range(nl):
        a = i * 2.4 + r.uniform(-.4, .4); u = .55 + .45 * i / (nl - 1); base = S[min(20, int(u * 20))]
        t.grow(base, V(math.cos(a), r.uniform(.3, .9) + u * .3, math.sin(a)), H * r.uniform(.3, .42) * (1.25 - u * .4), R0 * .4 * (1.3 - u * .5), 2, .5, .05, (2, 3), .85, .62, .4, 7, droop=.15)
    t.canopy(230, H * .085, ['small', 'small', 'oak2'], (.92, 1, .85), .75, .85, 6)
    f = t.f
    for i, L in enumerate(t.limbs):
        if i % [1, 2, 5][lod]: continue
        q = L[f.randint(1, 4)]; out = nz(V(q[0], 0, q[2]) + 1e-3)
        kind = f.choice(['vine', 'vine', 'moss', 'moss'])
        ln = min(q[1] - 1.5, f.uniform(2.5, 6) if kind == 'vine' else f.uniform(2, 4))
        drape(t, q, out, ln, [1.0, 1.5, 2.2][lod] * f.uniform(.8, 1.3), kind, np.ones(3) * f.uniform(.8, 1), rise=.1, reach=.4, K=[3, 1, 1][lod], flare=.1)
        if lod == 0 and f.random() < .5: drape(t, q, rot(out, UP, 1.4), ln * .8, .8, kind, (.85, .9, .8), rise=.1, reach=.2, K=2, flare=.1)
    return t.m


def birch(name, seed, lod):
    H = 12; t = Tree(name, seed, lod, H, 'bark_birch'); r = t.r; t.m.meta['r'] = .2
    stems = 1 if seed % 2 else 2
    for sI in range(stems):
        off = V(sI * .9 - (stems - 1) * .45, 0, 0); h = H * (1 - sI * .15)
        pts = [off * .3 - UP * .4, off * .5 + UP * 2, off + UP * h * .45 + rv(r, .3), off * 1.6 + UP * h * .75 + rv(r, .4), off * 2 + UP * h]
        t.limb(pts, .2, .03, 7, n=8, prof=lambda u: .2 * (1 - u * .88) + .08 * max(0, 1 - u * 8)); P = spline(pts, 10)
        for i in range(11):
            u = .35 + .6 * i / 11; q = P[int(u * (len(P) - 1))]; a = i * 2.4 + sI
            t.grow(q, V(math.cos(a), .9, math.sin(a)), 3.4 * (1.15 - u * .7), .07, 1, .25, .05, (2, 2), .7, .6, .5, 4, droop=.25)
    t.canopy(200 + 80 * (stems - 1), 1.0, ['birch'], (1, 1, 1), 1, .8, 5, spray=None)
    return t.m


SPRAY = cell('pine', (.2, 0, .8, 1))


def bough(t, o, d, l, droop, tint, w=.36, cross=True, rect=SPRAY):
    """A conifer bough: a drooping spray with a second, upright one crossing it."""
    r = t.f; sd = V(-d[2], 0, d[0]); col = np.array(tint) * r.uniform(.8, 1); sw = t.sway(o); ph = r.random()
    pts = [o, o + d * l * .5 + UP * (droop * l * .6 - .08 * l), o + d * l + UP * (droop * l + .06 * l)]
    if t.lod: pts = [pts[0], pts[2]]
    n = nz(d + UP * .7)
    t.m.strip(pts, l * w, nz(sd + UP * r.uniform(-.6, .6)), rect, col, sway=(sw, min(1, sw + .3)), occ=(.35, 1), flutter=.6, phase=ph, nrm=n)
    if cross: t.m.strip([p - UP * l * .06 for p in pts], l * w * .8, nz(UP + sd * r.uniform(-.5, .5)), rect, col * .9, sway=(sw, min(1, sw + .3)), occ=(.35, .95), flutter=.6, phase=ph, nrm=n)


def tuft(t, c, d, sz, tint, oc=.8, kind='cypress'):
    """A clump of needles facing outward, which fills a conifer crown seen from the side."""
    r = t.f; up = nz(UP + d * .3 + rv(r, .3)); rt = nz(np.cross(up, d + rv(r, .5))); up = np.cross(d if abs(np.dot(d, rt)) < .9 else UP, rt); up = nz(up if up[1] > 0 else -up)
    P = t.m.part('leaf'); b = len(P.p)
    t.m.card(c, rt * sz, up * sz, cell(kind), np.array(tint) * r.uniform(.8, 1), nrm=nz(d + UP * .5), sway=min(1, t.sway(c) + .1), flutter=.5, phase=r.random(), occ=oc * .8, occ0=oc * .6)
    for j in range(4): P.n[b + j] = tuple(nz(d + UP * .5 + nz(V(P.p[b + j]) - c) * .6))


def impostor(t, y0, y1, W, kind='fir', tint=(1, 1, 1), n=3):
    for i in range(n):
        a = i / n * math.pi + .3; d = V(math.cos(a), 0, math.sin(a))
        t.m.strip([V(0, y0, 0), V(0, y1, 0)], W, d, cell(kind), tint, sway=(.2, .8), occ=(.6, 1), flutter=0, nrm=UP)
        P = t.m.part('leaf')
        for j, sg in enumerate((-1, 1, -1, 1)): P.n[-4 + j] = tuple(nz(d * sg + UP * .6))


def conifer(name, seed, lod, H=16, W=4.0, base=1.6, tint=(1, 1, 1)):
    t = Tree(name, seed, lod, H, 'bark', (.9, .8, .75)); r = t.r; t.m.meta['r'] = H * .025
    t.limb([V(0, -.5, 0), V(0, H * .5, 0), V(0, H * .95, 0)], H * .028, .03, 8, n=5, prof=lambda u: H * .026 * (1 - u) + .03 + H * .015 * max(0, 1 - u * 10))
    prof = lambda u: W * (1 - u) ** .85 * min(1, .7 + u * 4) + .35
    span = H - base
    if lod == 2:
        impostor(t, base - span * .12, H + .3, W * 1.3, 'fir', tint); return t.m
    # a narrow dark core hides the trunk
    core = [(prof(i / 5) * .32, base + span * .05 + i / 5 * span * .85) for i in range(6)]
    t.m.lathe('leaf', core, sides=[6, 5][lod], col=hexc('#1a2614'), rect=SOLID, w=(.3, 0, 0, .4))
    n = int([170, 70][lod] * span / 14)
    for i in range(n):
        u = ((i + r.random()) / n) ** 1.15; y = base + u * (span - .3); a = i * 2.39996 + r.uniform(-.4, .4)
        l = prof(u) * r.uniform(.75, 1.2) * (1.1 if lod else 1); d = V(math.cos(a), 0, math.sin(a)); dr = -.4 + u * .75 + r.uniform(-.12, .12)
        bough(t, V(0, y, 0), d, l, dr, tint, .4 if lod == 0 else .5, cross=lod == 0 or i % 2 == 0)
        if i % 2 == 0 and u < .9: tuft(t, V(0, y + dr * l * .5, 0) + d * l * .5, d, l * (.42 if lod == 0 else .55), np.array(tint) * .9, .5 + .4 * u)
    for i in range(3):
        a = i * 1.05; d = V(math.cos(a), 0, math.sin(a))
        t.m.strip([V(0, H - 2.4, 0), V(0, H + .5, 0)], .6, d, SPRAY, tint, sway=(.7, 1), occ=(.6, 1), nrm=UP)
    return t.m


def redwood(name, seed, lod):
    """Giant straight forest trunk; an irregular, tufted crown starts far overhead."""
    H = 44; t = Tree(name, seed, lod, H, 'bark_red'); r = t.r; t.m.meta['r'] = 1.6
    pts = [V(0, -1, 0), V(0, 3, 0), V(.2, 14, 0), V(0, 28, .2), V(0, H, 0)]
    t.limb(pts, 1.5, .3, 14, n=12, prof=lambda u: 1.6 * (1 - u * .8) + .9 * max(0, 1 - u * 9) ** 2, flute=lambda u: .1 + .1 * (1 - u), nflute=7, twist=.05, rough=.05, seed=seed, occ=lambda p, u: .6 + .4 * min(1, u * 12) - .4 * max(0, u - .5))
    for i in range(5):  # dead stubs
        a = r.uniform(0, 6.28); y = r.uniform(10, 19); d = V(math.cos(a), .1, math.sin(a)); e = r.uniform(2, 3.2)
        if lod == 0: t.limb([V(0, y, 0) + d, V(0, y, 0) + d * e], .14, .04, 4, n=1)
    y0 = 19.; tint = (.9, 1, .85)
    if lod == 2:
        impostor(t, y0 - 3, H + 1, 7, 'fir', tint); return t.m
    n = [60, 36][lod]; f = t.f
    for i in range(n):
        u = (i + f.random()) / n; y = y0 + u * (H - y0 - 1); a = i * 2.39996 + f.uniform(-.5, .5)
        d = V(math.cos(a), 0, math.sin(a)); l = (5.6 * (1 - u) ** .7 * min(1, .6 + u * 3) + 1.6) * f.uniform(.7, 1.2); o = V(0, y, 0)
        dr = -.3 + u * .6
        if lod == 0 and i % 3 == 0: t.limb([o, o + d * l * .7 + UP * dr * l * .7], .2, .05, 3, n=1)
        bough(t, o + d * .6, d, l * (1 if lod == 0 else 1.1), dr, tint, .42 if lod == 0 else .5)
        k = 1 if lod == 0 else 1.3
        tuft(t, o + d * l * .6 + UP * dr * l * .55, d, l * .42 * k, tint, .6 + .4 * u)
        if lod == 0 and u < .85:
            sg = 1 if i % 2 else -1; e = rot(d, UP, sg * .7)
            bough(t, o + d * l * .4 + UP * dr * l * .5, e, l * .65, dr - .1, tint, .42, cross=False)
            tuft(t, o + e * l * .75 + UP * (dr * l * .6 - .6), e, l * .33, tint, .5 + .4 * u)
    for i in range(3):
        a = i * 1.05; d = V(math.cos(a), 0, math.sin(a))
        t.m.strip([V(0, H - 5, 0), V(0, H + 1.5, 0)], 1.3, d, SPRAY, tint, sway=(.7, 1), occ=(.6, 1), nrm=UP)
    return t.m


def dead_tree(name, seed, lod, H=8, gnarl=.55):
    """A twisted, wind-bent snag."""
    t = Tree(name, seed, lod, H, 'bark', (.62, .6, .6)); r = t.r; t.m.meta['r'] = .35; t.twist = True
    ph = r.uniform(0, 6); sp = [V(0, -.5, 0)] + [V(math.sin(i * 1.4 + ph) * .25 * i + i * .18, i * H * .13, math.cos(i * 1.2 + ph) * .22 * i) for i in range(1, 5)]
    t.limb(sp, .45, .2, 9, n=10, prof=lambda u: .45 - .25 * u + .2 * max(0, 1 - u * 5), flute=.25, nflute=4, twist=2.2, rough=.12, seed=seed)
    for i in range(4):
        a = i * 2.4 + ph; base = sp[2 + i % 3] if i < 3 else sp[-1]
        t.grow(base, V(math.cos(a), r.uniform(.5, 1.3), math.sin(a)), H * r.uniform(.3, .42), .2, 2, gnarl, .04, (2, 3), .9, .7, .4, 6, least=1)
    t.roots(5, .35, 1.2, .6)
    if lod < 2:
        for p, d, q in t.tips[::2 if lod == 0 else 4]:
            sd = nz(np.cross(d, rv(r))); t.m.card(p + d * .4, sd * .7, d * .7, cell('twig'), (.8, .78, .75), nrm=UP, sway=.8, flutter=.2, phase=r.random())
    return t.m


def snag(name, seed, lod, H=9):
    """A heavy, spiralling dead trunk of the ash wastes."""
    t = Tree(name, seed, lod, H, 'bark', (.8, .78, .78)); r = t.r; t.m.meta['r'] = .7; t.twist = True
    ph = r.uniform(0, 6); sp = [V(0, -.6, 0)] + [V(math.cos(i * 1.3 + ph) * .28 * i + i * .25, i * H * .14, math.sin(i * 1.3 + ph) * .28 * i) for i in range(1, 6)]
    t.limb(sp, .8, .3, 12, n=16, prof=lambda u: .85 - .55 * u + .4 * max(0, 1 - u * 5) ** 2, flute=.28, nflute=5, twist=1.6, rough=.1, seed=seed)
    # strands winding round the trunk
    S = spline(sp, 12)
    if lod < 2:
        for k in range(3):
            q = [S[i] + V(math.cos(i * .7 + k * 2.1), 0, math.sin(i * .7 + k * 2.1)) * (.8 - .5 * i / 12) for i in range(1, 12)]
            t.limb(q[::2], .22, .08, 5, n=8)
    for i in range(4):
        a = i * 1.7 + ph; base = sp[3 + i % 3]
        t.grow(base, V(math.cos(a), r.uniform(.4, 1.1), math.sin(a)), H * r.uniform(.3, .45), .3, 2, .6, .03, (2, 2), .9, .65, .45, 7, least=1)
    t.roots(6, .7, 2.2, 1.0, .35, .3)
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


def elm(name, seed, lod, **kw):
    """Rounded storybook crown on a clear trunk, as along the country roads."""
    o = dict(H=12, R0=.42, spread=.75, gnarl=.18, leaf=('oak2', 'oak2', 'leaves'), trunk=.36, limbs=5, fill=.4, count=280); o.update(kw)
    return oak(name, seed, lod, **o)


def grove(name, seed, lod, kind='grove', W=13, H=13, tint=(1, 1, 1)):
    """A whole stand of trees on crossed cards, for distant treelines."""
    t = Tree(name, seed, lod, H); t.m.meta['r'] = W * .5
    impostor(t, -1, H, W, kind, tint, 3)
    return t.m


TREES = {
    'oak': [lambda n, l: oak(n, 3, l),
            lambda n, l: oak(n, 8, l, H=13, R0=.8, spread=1.4, gnarl=.35, trunk=.24, limbs=6, el=(.25, .7), squash=.8, count=340, lobes=7, fill=.8),
            lambda n, l: oak(n, 21, l, H=10, R0=.45, gnarl=.25, spread=.7, el=(.9, 1.5), trunk=.3, limbs=4, lean=.3, count=240, lobes=4, squash=1.2)],
    'elm': [lambda n, l: elm(n, 5, l), lambda n, l: elm(n, 12, l, H=14, spread=.55, el=(1., 1.6), trunk=.3, reach=.45, squash=1.3, lobes=5)],
    'sycamore': [lambda n, l: sycamore(n, 2, l), lambda n, l: sycamore(n, 7, l)],
    'willow': [lambda n, l: willow(n, 4, l), lambda n, l: willow(n, 9, l)],
    'swamp_tree': [lambda n, l: swamp_tree(n, 1, l), lambda n, l: swamp_tree(n, 6, l, 20, 1.25, .8), lambda n, l: swamp_tree(n, 13, l, 14, .8, 1.3)],
    'birch': [lambda n, l: birch(n, 3, l), lambda n, l: birch(n, 4, l)],
    'pine': [lambda n, l: conifer(n, 1, l), lambda n, l: conifer(n, 2, l, 24, 4.8, 6)],
    'redwood': [lambda n, l: redwood(n, 1, l), lambda n, l: redwood(n, 2, l)],
    'dead_tree': [lambda n, l: dead_tree(n, 6, l), lambda n, l: dead_tree(n, 11, l, 6.5, .7), lambda n, l: snag(n, 5, l)],
    'cypress': [lambda n, l: cypress(n, 1, l)],
    'sapling': [lambda n, l: sapling(n, 1, l), lambda n, l: sapling(n, 2, l)],
    'grove': [lambda n, l: grove(n, 1, l, 'grove', 12, 22), lambda n, l: grove(n, 2, l, 'grove2', 12, 22)],
    'grove_fir': [lambda n, l: grove(n, 1, l, 'firs', 14, 30)],
    'grove_marsh': [lambda n, l: grove(n, 1, l, 'marsh', 12, 22)],
}
