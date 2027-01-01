"""Orc gear: hair, armour pieces per class and tier."""
import math, numpy as np
from sculpt import *
from orc import J, BONES, HEAD, HS, hand_frame, mats

rng = np.random.default_rng(7)


def unit(v): v = A(v); return v / np.linalg.norm(v)


def new(src):
    g = src.sub(); g.k = 0.01; return g


def tufts(g, pts, n_seed=1, L=0.15, r=0.04, k=0.015, **kw):
    """pts: list of (base, dir, scale)."""
    rr = np.random.default_rng(n_seed)
    with g.group(k=k, noise=r * 0.25, freq=1.2 / r, nk=1):
        for b, d, sc in pts:
            d = unit(A(d) + rr.normal(0, 0.15, 3)); l = L * sc * rr.uniform(0.7, 1.3)
            spike(g, b, d, l, r * rr.uniform(0.8, 1.2), bend=(0, -l * 0.25, 0), k=k, **kw)


def spike(g, a, d, L, r, bend=(0, 0, 0), **kw):
    a, d, bend = A(a), unit(d), A(bend)
    g.tube([a - d * r * 0.5, a + d * L * 0.5 + bend * 0.3, a + d * L + bend], [r, r * 0.6, r * 0.08 + 0.002], n=3, **kw)


# ------------------------------------------------------------------ hair
def topknot(src):
    g = new(src); g.use('hair', 'head', k=0.01)
    with g.at(HEAD, s=HS):
        g.ell((0, 0.13, -0.06), (0.05, 0.03, 0.06))
        g.torus((0, 0.165, -0.07), 0.03, 0.012, R=(-20, 0, 0), mat='bronze', k=0.004)
        pts = [(0, 0.15, -0.065), (0, 0.23, -0.10), (0, 0.25, -0.19), (0, 0.17, -0.27), (0, 0.04, -0.31)]
        g.use(bone='hair1')
        g.tube(pts[:3], [0.028, 0.04, 0.045], n=4)
        g.use(bone='hair2')
        g.tube(pts[2:], [0.045, 0.04, 0.012], n=4)
        for i in range(7):
            a = i / 7 * 6.283; o = A([math.cos(a) * 0.03, math.sin(a) * 0.02, math.sin(a) * 0.02])
            g.tube([A(pts[1]) + o * 0.6, A(pts[2]) + o, A(pts[3]) + o * 1.2, A(pts[4]) + o * 1.5 + A([0, -0.03 * (i % 3), -0.01])], [0.015, 0.02, 0.018, 0.004], n=3, k=0.008,
                   bone='hair2')
        # chin beard tuft
        g.use(bone='jaw')
        g.tube([(0, -0.18, 0.15), (0, -0.23, 0.15), (0, -0.27, 0.14)], [0.03, 0.02, 0.006], n=3, sq=(1.3, 0.8))
        g.torus((0, -0.225, 0.15), 0.022, 0.008, mat='bronze', k=0.003)
    return g


def mohawk(src):
    g = new(src); g.use('hairr', 'head', k=0.012)
    with g.at(HEAD, s=HS):
        for i in range(14):
            t = i / 13; a = math.radians(55 - t * 140)
            base = A([0, 0.03 + math.sin(a) * 0.10, -0.03 + math.cos(a) * 0.125])
            d = unit([0, math.sin(a) * 0.8 + 0.7, math.cos(a) * 0.6 - 0.6])
            L = 0.11 + 0.07 * math.sin(min(t * 1.3, 1) * 3.0)
            for xo in (-0.012, 0.012):
                spike(g, base + A([xo, 0, 0]), d + A([xo * 8, 0, 0]), L * (0.9 + 0.2 * ((i * 5) % 3) / 2), 0.026, bend=(0, -0.01, -0.05))
        g.use(bone='jaw')
        for x in (-1, 1):
            g.tube([(0.03 * x, -0.18, 0.15), (0.035 * x, -0.24, 0.155), (0.03 * x, -0.29, 0.15)], [0.018, 0.014, 0.006], n=3)
            g.ell((0.035 * x, -0.235, 0.155), 0.018, mat='bone', k=0.003)
    return g


def mane(src):
    g = new(src); g.use('hairw', 'head', k=0.015)
    with g.at(HEAD, s=HS):
        with g.group(k=0.01):
            g.ell((0, 0.04, -0.035), (0.132, 0.122, 0.15))
            g.ell((0, -0.02, 0.12), (0.16, 0.13, 0.13), op='sub', k=0.02)
            g.box((0, -0.2, 0), (0.3, 0.2, 0.3), R=(-25, 0, 0), op='sub', k=0.02)
        for i in range(17):
            t = (i / 16 - 0.5) * 2
            a = t * 1.7
            b = A([math.sin(a) * 0.10, 0.10 - abs(t) * 0.07, -0.03 - math.cos(a) * 0.11])
            L = 0.20 + 0.06 * math.cos(i * 2.4)
            g.tube([b, b + A([t * 0.06, 0.0, -0.09]), b + A([t * 0.13, -L * 0.35, -0.2 + abs(t) * 0.06]), b + A([t * 0.18, -L * 0.6, -0.30 + abs(t) * 0.1])],
                   [0.03, 0.036, 0.03, 0.006], n=3, k=0.012, bone='hair2' if abs(t) < 0.6 else 'head')
        g.use(bone='jaw')
        for i in range(7):
            t = (i / 6 - 0.5) * 2
            b = A([t * 0.08, -0.175 + abs(t) * 0.02, 0.165 - abs(t) * 0.06])
            L = 0.16 - abs(t) * 0.08
            g.tube([b, b + A([t * 0.01, -L * 0.5, 0.02]), b + A([0, -L, 0.03])], [0.025, 0.02, 0.005], n=3, k=0.012)
        g.torus((0, -0.27, 0.19), 0.025, 0.009, mat='gold', k=0.003)
    return g


def hood(src):
    g = new(src); g.use('leather2', 'head', k=0.01)
    with g.at(HEAD, s=HS):
        with g.group(k=0.01):
            with g.group(shell=0.009, inset=-0.004, noise=0.004, freq=30, nk=3):
                g.ell((0, 0.04, -0.02), (0.15, 0.145, 0.18))
                g.cone((0, 0.09, -0.10), (0, 0.13, -0.25), 0.08, 0.01, k=0.05)
                g.cone((0, -0.02, -0.07), (0, -0.15, -0.12), 0.14, 0.17, k=0.05)
            g.ell((0, -0.07, 0.19), (0.118, 0.15, 0.14), op='sub', k=0.01)
            g.plane((0, -0.16, 0), (0, -1, 0.3), k=0.01)
        g.tube([(-0.125, -0.12, 0.07), (-0.118, 0.0, 0.115), (-0.07, 0.07, 0.155), (0, 0.085, 0.175), (0.07, 0.07, 0.155), (0.118, 0.0, 0.115), (0.125, -0.12, 0.07)], 0.013, n=4, mat='cloth', k=0.008)
    return g


# ------------------------------------------------------------------ cloth
def loin(src, front=True):
    g = new(src)
    z = 1 if front else -1
    b1, b2 = ('cloth1', 'cloth2') if front else ('cape1', 'cape2')
    g.use('cloth', b1, k=0.01)
    w = 0.15 if front else 0.19
    L = 0.62 if front else 0.58
    pts = [(-w, 0), (w, 0), (w * 0.95, -L * 0.8), (w * 0.6, -L * 0.9), (w * 0.45, -L * 0.82), (w * 0.1, -L), (-w * 0.2, -L * 0.9), (-w * 0.4, -L * 0.97), (-w * 0.7, -L * 0.84), (-w * 0.95, -L * 0.88)]
    src.bind()
    top = src.surf((0, 1.10, z * 0.8), (0, 0, -z))
    c = A([0, 1.12, top[2] + z * 0.035])
    with g.at(c, (-8 * z, 0 if front else 180, 0)):
        g.poly((0, 0, 0), pts, 0.012, bevel=0.008)
        for i in (-1, 0, 1):
            g.cone((i * w * 0.55, -0.05, 0.008), (i * w * 0.6, -L * 0.8, 0.012), 0.02, 0.03, sq=(1, 0.5), k=0.03)
        g.box((0, -0.07, 0), (w + 0.01, 0.02, 0.022), mat='leather', k=0.005)
        g.poly((0, -0.26, 0.03), [(0, 0.09), (0.07, 0), (0, -0.09), (-0.07, 0)], 0.03, op='paint', mat='bone', soft=0.004)
        g.poly((0, -0.26, 0.03), [(0, 0.05), (0.035, 0), (0, -0.05), (-0.035, 0)], 0.04, op='paint', mat='cloth', soft=0.004)
    return g


def loin_w(front=True):
    b1, b2 = (BONES.index('cloth1'), BONES.index('cloth2')) if front else (BONES.index('cape1'), BONES.index('cape2'))
    def f(v, w):
        w = np.zeros_like(w); t = np.clip((1.08 - v[:, 1]) / 0.5, 0, 1)
        h = np.clip(1 - t * 5, 0, 1); s2 = np.clip((t - 0.3) / 0.4, 0, 1)
        w[:, BONES.index('hips')] = h; w[:, b2] = s2 * (1 - h); w[:, b1] = (1 - h) * (1 - s2)
        return w
    return f


# ------------------------------------------------------------------ armour
def pauldron(src, s, x, tier, style='iron'):
    g = new(src)
    sh, el = J['arm' + s], J['fore' + s]
    d = unit(el - sh)
    metal, trim = {1: ('iron', 'bronze'), 2: ('blackiron', 'gold')}[tier] if style == 'iron' else ('steel', 'gold')
    g.use(metal, 'arm' + s, k=0.006)
    # local y up out of the shoulder, x outward
    upv = unit([0.42 * x, 0.9, 0])
    R = frame(upv, (0, 0, 1))
    o = x  # frame x axis: cross(up, fwd) = +x-ish for both sides, so outward = x
    sc_ = 1.08 if tier == 1 else 1.2
    with g.at(sh + d * 0.03 + upv * 0.05, R, s=sc_):
        def plate(c, r, cut, tilt, mat=metal, th=0.016):
            with g.group(k=0.004, mat=mat):
                with g.group(shell=th):
                    g.ell(c, r)
                g.plane(A(c) + A([0, cut, 0]), unit([-tilt * o, -1, 0]), k=0.006)
        PL = (((0, 0.0, 0), (0.235, 0.2, 0.25), -0.05, 0.35), ((0.07 * o, -0.09, 0), (0.215, 0.17, 0.228), -0.07, 0.8), ((0.12 * o, -0.17, 0), (0.19, 0.14, 0.2), -0.07, 1.1))
        for c, r, cut, tilt in PL: plate(c, r, cut, tilt)
        for c, r, cut, tilt in PL:
            n = unit([-tilt * o, -1, 0]); p0 = A(c) + A([0, cut, 0])
            with g.group(k=0.004, mat=trim):
                with g.group(shell=0.024):
                    g.ell(c, r)
                g.plane(p0 + n * 0.005, n, k=0.004)
                g.plane(p0 - n * 0.03, -n, k=0.004)
        # ridge
        g.tube([(-0.2 * o, 0.10, 0), (-0.08 * o, 0.2, 0), (0.08 * o, 0.2, 0), (0.21 * o, 0.08, 0)], 0.022, n=4, mat=trim)
        for i in range(8):
            a = i / 8 * 6.283
            g.ell((math.cos(a) * 0.2, 0.09 + 0.0, math.sin(a) * 0.215), 0.016, mat=trim, k=0.004)
        if tier == 1:
            g.use('iron')
            spike(g, (0.0, 0.19, 0), (0.2 * o, 1, 0), 0.2, 0.045, bend=(0.05 * o, 0, 0))
            spike(g, (0.13 * o, 0.14, 0.1), (0.6 * o, 0.8, 0.3), 0.14, 0.035)
            spike(g, (0.13 * o, 0.14, -0.1), (0.6 * o, 0.8, -0.3), 0.14, 0.035)
        else:
            g.use('bone')
            spike(g, (0.02 * o, 0.18, 0), (0.5 * o, 1, 0), 0.36, 0.06, bend=(-0.16 * o, 0.06, 0))
            spike(g, (0.15 * o, 0.12, 0.13), (0.8 * o, 0.6, 0.4), 0.22, 0.045, bend=(0, 0.08, 0))
            spike(g, (0.15 * o, 0.12, -0.13), (0.8 * o, 0.6, -0.4), 0.22, 0.045, bend=(0, 0.08, 0))
            g.use('gold')
            g.torus((0.03 * o, 0.2, 0), 0.065, 0.018, R=frame((0.5 * o, 1, 0)))
            # skull boss on the front
            g.use('bone', k=0.01)
            g.ell((0.08 * o, 0.04, 0.25), (0.075, 0.08, 0.06))
            g.box((0.08 * o, -0.03, 0.265), (0.04, 0.03, 0.035), r=0.012)
            for e in (-1, 1):
                g.ell((0.08 * o + e * 0.03, 0.04, 0.305), 0.02, op='sub', k=0.006)
                g.ell((0.08 * o + e * 0.03, 0.04, 0.29), 0.012, mat='rune', k=0.002)
            for i in range(5):
                a = -1 + i * 0.5
                g.box((0.2 * o * math.cos(a) + 0.03 * o, 0.1, 0.24 * math.sin(a)), (0.012, 0.05, 0.012), R=(0, 0, 30 * o), op='paint', mat='rune', soft=0.004)
    return g


def bracer(src, s, x, tier):
    g = new(src)
    el, wr = J['fore' + s], J['hand' + s]
    d = unit(wr - el); L = np.linalg.norm(wr - el); R = frame(d)
    metal, trim = ('iron', 'bronze') if tier == 1 else ('blackiron', 'gold')
    g.use(metal, 'fore' + s, k=0.005)
    c = el + d * L * 0.62
    with g.layer(src, ['fore' + s], grow=0.022, thick=0.012, mat='leather2' if tier == 1 else metal):
        g.box(c, (0.3, L * 0.27, 0.3), R=R, op='int', k=0.005)
    for t in (-0.24, 0.24) if tier == 1 else (-0.25, 0.0, 0.25):
        with g.layer(src, ['fore' + s], grow=0.034, thick=0.012, mat=metal if tier == 1 else trim):
            g.box(c + d * L * t, (0.3, 0.022, 0.3), R=R, op='int', k=0.004)
    up = unit([0.7 * x, 0.7, -0.2])
    src.bind()
    for i in range(3 if tier == 2 else 2):
        p = src.surf(c + d * (i - (1 if tier == 2 else 0.5)) * 0.07 + up * 0.4, -up)
        g.use(metal if tier == 1 else 'steel')
        spike(g, p + up * 0.02, up - d * 0.5, 0.09 if tier == 1 else 0.13, 0.025, k=0.006)
    return g


def shackle(src, s, x):
    g = new(src)
    el, wr = J['fore' + s], J['hand' + s]
    d = unit(wr - el); c = el + (wr - el) * 0.8
    g.use('iron', 'fore' + s, k=0.004)
    with g.layer(src, ['fore' + s], grow=0.03, thick=0.016, mat='iron'):
        g.box(c, (0.3, 0.045, 0.3), R=frame(d), op='int', k=0.004)
    dn = unit([-0.7 * x, -0.7, 0])
    p = c + dn * 0.13
    for i in range(3):
        R = rot(90, 0, 0) if i % 2 else rot(0, 0, 90)
        g.torus(p + A([0, -0.045 * i - 0.02, 0]), 0.026, 0.009, R=R, k=0.002)
    return g


def harness(src, tier=1):
    g = new(src); g.use('leather', 'chest', k=0.005)
    tor = ['chest', 'spine']
    n = unit([1, -0.9, 0])
    with g.layer(src, tor, grow=0.018, thick=0.012, mat='leather'):
        g.box((0.0, 1.52, 0), (0.8, 0.05, 0.8), R=frame(n), op='int', k=0.005)
        g.box((0, 1.5, 0), (0.40, 0.36, 0.6), op='int', k=0.01)
    src.bind()
    f = src.surf((0.02, 1.54, 0.8), (0, 0, -1))
    g.use('iron' if tier == 1 else 'gold')
    g.torus(f + A([0, 0, 0.025]), 0.06, 0.018, R=(90, 0, 0))
    g.cyl(f, f + A([0, 0, 0.03]), 0.05, mat='iron')
    for i in (-3, -2, 2, 3):
        q = A([0.02, 1.54, 0]) + A([0.67, 0.74, 0]) * i * 0.075
        for z in (1, -1):
            p = src.surf(q + A([0, 0, z * 0.8]), (0, 0, -z))
            g.ell(p + A([0, 0, z * 0.018]), 0.018, mat='bronze', k=0.003)
    return g


def mantle(g, src, mat, spread, size, seed=1):
    src.bind()
    rr = np.random.default_rng(seed); pts = []
    core = []
    for i in range(26):
        a = math.radians(180 - spread + i * 2 * spread / 25)
        d = A([math.sin(a), 0, math.cos(a)])
        o = A([0, 2.4, 0.0]) + d * A([0.30, 0, 0.24])
        p = src.surf(o + d * 0.25, unit(A([0, 1.62, 0.02]) - (o + d * 0.25)))
        core.append((p, d))
    with g.group(k=0.02, mat=mat, noise=0.012, freq=28, nk=1):
        for i, (p, d) in enumerate(core):
            g.ell(p + A([0, 0.02, 0]), (0.10 * size + 0.03, 0.085, 0.10 * size + 0.03), k=0.05)
            for j in range(4):
                b = p + rr.normal(0, 0.035, 3) + A([0, 0.03, 0])
                out = unit(d + A([0, -0.9 - j * 0.2, 0]) + rr.normal(0, 0.2, 3))
                L = (0.13 + 0.1 * rr.random() + (0.12 if d[2] < -0.5 else 0)) * size
                spike(g, b, out, L, 0.045, bend=(0, -0.05, 0), k=0.02)


def pelt(src):
    """Wolf pelt mantle for the hunter, with a quiver."""
    g = new(src); g.use('furw', 'chest', k=0.03)
    mantle(g, src, 'furw', 150, 1.0)
    # wolf head on the left shoulder
    g.use('furw', 'armL', k=0.02)
    with g.at(J['armL'] + A([0.06, 0.13, 0.06]), (10, 60, -10), s=1.25):
        g.ell((0, 0, 0), (0.11, 0.09, 0.13))
        g.cone((0, -0.01, 0.08), (0, -0.04, 0.24), 0.065, 0.035, sq=(1, 0.8), hint=(0, 1, 0))
        g.ell((0, -0.025, 0.265), 0.025, mat='leather2', k=0.005)
        for x in (1, -1):
            spike(g, (0.06 * x, 0.06, -0.04), (0.3 * x, 1, -0.4), 0.1, 0.035, sq=(1, 0.5))
            g.ell((0.05 * x, 0.025, 0.105), 0.014, mat='eye', k=0.003)
            spike(g, (0.025 * x, -0.06, 0.2), (0, -1, 0.1), 0.04, 0.01, mat='bone', k=0.003)
    # quiver
    g.use('leather', 'chest', k=0.006)
    a, b = A([0.17, 1.30, -0.31]), A([-0.2, 1.88, -0.37])
    g.cyl(a, b, 0.07, 0.095, rnd=0.01)
    d = unit(b - a)
    for t in (0.1, 0.5, 0.95):
        g.torus(a + (b - a) * t, 0.075 + 0.022 * t, 0.014, R=frame(d), mat='bronze')
    R = frame(d)
    for i in range(7):
        o = R @ A([math.cos(i * 2.4) * 0.05 * (i > 0), 0, math.sin(i * 2.4) * 0.05 * (i > 0)])
        tip = b + o * 1.3 + d * (0.2 + 0.03 * (i % 3))
        g.cone(b + o - d * 0.05, tip, 0.008, k=0.002, mat='wood')
        g.cone(tip - d * 0.11, tip - d * 0.01, 0.022, 0.012, sq=(1, 0.3), hint=R[:, 0] if i % 2 else R[:, 2], mat='feather' if i % 2 else 'hairw', k=0.003)
    return g


def jerkin(src):
    """Stalker's strapped leather vest."""
    g = new(src); g.use('leather2', 'chest', k=0.006)
    tor = ['chest', 'spine', 'hips']
    with g.layer(src, tor, grow=0.016, thick=0.012, mat='leather2'):
        g.box((0, 1.45, 0), (0.37, 0.27, 0.6), op='int', k=0.01)
        g.ell((0, 1.78, 0.2), (0.16, 0.2, 0.3), op='sub', k=0.02)
    for n in ((1, -0.9, 0), (-1, -0.9, 0)):
        with g.layer(src, tor, grow=0.03, thick=0.01, mat='tan'):
            g.box((0, 1.5, 0), (0.8, 0.03, 0.8), R=frame(unit(n)), op='int', k=0.004)
            g.box((0, 1.5, 0), (0.36, 0.3, 0.6), op='int', k=0.01)
    src.bind()
    for i in range(4):
        q = A([-0.2 + i * 0.07, 1.36 + i * 0.075, 0])
        p = src.surf(q + A([0, 0, 0.8]), (0, 0, -1)) + A([0, 0, 0.04])
        g.cone(p + A([-0.03, 0.03, 0]), p + A([0.03, -0.03, 0]), 0.014, 0.006, mat='steel', k=0.003)
    for s, x in (('L', 1), ('R', -1)):
        sh, el = J['arm' + s], J['fore' + s]; d = unit(el - sh); upv = unit([0.55 * x, 0.85, 0])
        g.use('leather', 'arm' + s)
        with g.at(sh + d * 0.05 + upv * 0.02, frame(upv)):
            for j in range(2):
                with g.group(k=0.004, mat='leather' if j == 0 else 'leather2'):
                    with g.group(shell=0.014):
                        g.ell((0.05 * j * x, -0.07 * j, 0), (0.2 - j * 0.02, 0.18, 0.215 - j * 0.02))
                    g.plane((0.05 * j * x, -0.07 * j - 0.03, 0), unit([-0.7 * x, -1, 0]), k=0.005)
            spike(g, (0.05 * x, 0.16, 0), (0.5 * x, 1, -0.3), 0.12, 0.03, mat='steel', k=0.005)
    return g


def fetish(src):
    """Seer's bone mantle, beads and spirit stones."""
    g = new(src); g.use('fur', 'chest', k=0.03)
    mantle(g, src, 'fur', 125, 1.0, seed=4)
    src.bind()
    g.use('bone', k=0.006)
    for i in range(13):  # necklace of teeth and beads
        t = (i / 12 - 0.5) * 2
        q = A([t * 0.24, 1.60 + t * t * 0.17, 0])
        p = src.surf(q + A([0, 0, 0.8]), (0, 0, -1)) + A([0, 0, 0.02])
        if i % 2: g.ell(p, 0.024, mat='spirit' if i % 4 == 1 else 'wood')
        else: spike(g, p, (t * 0.3, -1, 0.3), 0.09 - abs(t) * 0.04, 0.02)
    # great skull on the right shoulder with horns
    g.use('bone', 'armR', k=0.015)
    with g.at(J['armR'] + A([-0.08, 0.13, 0.0]), (0, -60, 15), s=1.15):
        g.ell((0, 0, 0), (0.12, 0.1, 0.14))
        g.cone((0, -0.02, 0.08), (0, -0.07, 0.22), 0.08, 0.045, sq=(1.1, 0.75), hint=(0, 1, 0))
        for x in (1, -1):
            g.ell((0.065 * x, 0.02, 0.1), 0.035, op='sub', k=0.01, mat='mouth')
            g.ell((0.06 * x, 0.02, 0.09), 0.018, mat='spirit', k=0.002)
            g.tube([(0.09 * x, 0.05, -0.03), (0.2 * x, 0.08, -0.05), (0.26 * x, 0.2, 0.0), (0.24 * x, 0.3, 0.08)], [0.04, 0.032, 0.02, 0.004], n=4, k=0.01)
            for j in range(3):
                spike(g, (0.04 * x, -0.08, 0.12 + j * 0.04), (0, -1, 0), 0.04, 0.012, k=0.003)
        g.ell((0, -0.06, 0.25), 0.02, op='sub', mat='mouth')
    # totem sticks on the back
    g.use('wood', 'chest', k=0.006)
    for x in (1, -1):
        a, b = A([0.1 * x, 1.45, -0.25]), A([0.36 * x, 2.25, -0.40])
        g.cone(a, b, 0.025, 0.02)
        g.ell(b, 0.05, mat='bone')
        g.ell(b + A([0, 0.09, 0]), (0.035, 0.06, 0.035), mat='spirit', k=0.004)
        for j in range(3):
            g.torus(a + (b - a) * (0.7 + j * 0.07), 0.028, 0.012, R=frame(b - a), mat='redcloth' if j % 2 else 'rope')
        for j in range(3):
            st = a + (b - a) * 0.8
            spike(g, st, (0.4 * x * (j - 0.5), -1, -0.2), 0.2, 0.025, sq=(1, 0.3), mat='feather', k=0.004)
    return g


def tassets(src, tier):
    g = new(src)
    metal, trim = ('iron', 'bronze') if tier == 1 else ('blackiron', 'gold')
    for s, x in (('L', 1), ('R', -1)):
        hp, kn = J['thigh' + s], J['shin' + s]
        g.use(metal, 'thigh' + s, k=0.005)
        for j in range(3):
            c = hp + (kn - hp) * (0.12 + j * 0.2)
            for mat, gr, hh, yo in ((metal, 0.05 - j * 0.008, 0.065, 0), (trim, 0.058 - j * 0.008, 0.014, -0.055)):
                with g.layer(src, ['thigh' + s], grow=gr, thick=0.012, mat=mat):
                    g.box(c + A([0.16 * x, yo, 0.06]), (0.17, hh, 0.3), R=(0, 20 * x, 10 * x), r=0.01, op='int', k=0.006)
        # knee cop
        g.use(metal, 'shin' + s)
        g.ell(kn + A([0, 0.0, 0.12]), (0.095, 0.105, 0.07))
        g.torus(kn + A([0, 0, 0.125]), 0.092, 0.014, R=(90, 0, 0), mat=trim)
        spike(g, kn + A([0, 0, 0.18]), (0, 0.2, 1), 0.08 if tier == 1 else 0.13, 0.03, mat=trim if tier == 2 else 'iron')
    return g
