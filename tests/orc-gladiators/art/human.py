"""The Warden's soldiers: one armoured body with swappable helms, plate and cloth."""
import math, sys, numpy as np
from sculpt import *
from biped import Biped, SIDES, unit
from gear import spike

B = Biped(hip=1.0, sh=(0.25, 1.50, -0.01), neck=(1.56, 0.0), head=(1.66, 0.02), arm=(0.30, 0.28), stance=0.135, hand=1.12)
J = B.J
HC = A([0, 1.76, 0.03])


def base():
    g = Sculpt(bones=B.bones)
    M = g.material
    M('steel', 'metal', '#9a9ea4', '#4a4038', rough=0.34, metal=1, scale=110, bump=0.2, wear=0.4)
    M('iron', 'metal', '#5e5c5c', '#3a2418', rough=0.45, metal=1, scale=110, bump=0.3, wear=0.6)
    M('gold', 'metal', '#e0aa48', '#6a4020', rough=0.28, metal=1, scale=110, bump=0.15, wear=0.3)
    M('dark', 'metal', '#34363e', '#1a1414', rough=0.36, metal=1, scale=110, bump=0.2, wear=0.4)
    M('mail', 'mail', '#74767c', '#2a2a2e', rough=0.45, metal=1, scale=60, bump=0.5)
    M('cloth', 'cloth', '#a09a94', '#6a645e', rough=0.9, scale=200, bump=0.4, wear=0.6, skin=-1)
    M('white', 'cloth', '#cfc6b0', '#9a8e78', rough=0.9, scale=200, bump=0.4, wear=0.6)
    M('leather', 'leather', '#5a3a24', '#3a261a', rough=0.6, scale=220, bump=0.3, wear=0.8)
    M('leather2', 'leather', '#2e2420', '#1e1816', rough=0.55, scale=220, bump=0.3, wear=0.8)
    M('gambeson', 'cloth', '#6a5a48', '#4a3e32', rough=0.95, scale=200, bump=0.5)
    M('skin', 'skin', '#b08068', '#9a6a58', rough=0.55, scale=300, bump=0.2)
    M('void', 'flat', '#0c0a0a', '#141010', rough=0.9)
    M('holy', 'glow', '#ffd060', '#fff4c0', rough=0.3, scale=80, bump=0, emit=1)
    M('beard', 'hair', '#3a2a1c', '#5a4430', rough=0.7, scale=400, bump=0.6)
    M('trim', 'cloth', '#b08a3a', '#7a5a24', rough=0.6, metal=0.3, scale=200, bump=0.3)
    return g


def sub(g):
    s = g.sub(); s.k = 0.01; return s


def body(g):
    g.use('mail', 'hips', k=0.04)
    g.ell((0, 1.02, 0), (0.175, 0.13, 0.125))
    g.use(bone='spine'); g.ell((0, 1.17, 0.005), (0.16, 0.15, 0.115))
    g.use(bone='chest'); g.ell((0, 1.36, 0.0), (0.205, 0.17, 0.14))
    g.cone((-0.19, 1.47, -0.01), (0.19, 1.47, -0.01), 0.09)
    # tabard over torso
    src = g.sub(); src.include(g)
    with g.layer(src, ['hips', 'spine', 'chest'], grow=0.012, mat='cloth', k=0.006, noise=0.004, freq=60, nk=3):
        g.box((0, 1.2, 0), (0.15, 0.36, 0.4), r=0.02, op='int', k=0.01)
    g.box((0, 1.33, 0.15), (0.02, 0.11, 0.1), op='paint', mat='trim', soft=0.004)
    g.poly((0, 1.36, 0.15), [(0, 0.08), (0.07, 0), (0, -0.08), (-0.07, 0)], 0.1, op='paint', mat='trim', soft=0.004)
    with g.layer(src, ['hips', 'spine'], grow=0.026, mat='leather', k=0.004, bone='hips'):
        g.box((0, 1.07, 0), (0.4, 0.035, 0.4), op='int', k=0.004)
    g.use('gold', 'hips', k=0.004); g.box((0, 1.07, 0.148), (0.035, 0.035, 0.012), r=0.006)
    g.use('leather', 'hips', k=0.006); g.box((0.17, 1.02, 0.07), (0.03, 0.05, 0.045), r=0.015, R=(0, 30, 0))
    # skirt of mail
    g.use('mail', 'hips', k=0.02)
    with g.group(k=0.02):
        g.cyl((0, 0.80, 0), (0, 1.04, 0), 0.215, 0.165, rnd=0.01)
        g.ell((0, 0.9, 0), (0.26, 0.4, 0.165), op='int')
    g.use('mail', 'neck', k=0.03); g.cone((0, 1.50, 0), (0, 1.66, 0.02), 0.085, 0.062)
    g.use('skin', 'head', k=0.02)
    with g.at(HC):
        g.ell((0, 0.01, -0.01), (0.082, 0.105, 0.10))
        g.ell((0, -0.055, 0.035), (0.066, 0.06, 0.07))
        g.cone((0, 0.0, 0.09), (0, -0.03, 0.112), 0.012, 0.016, k=0.01)
        g.cone((-0.04, 0.022, 0.088), (0.04, 0.022, 0.088), 0.014, k=0.015)
        for x in (1, -1): g.ell((0.032 * x, 0.005, 0.09), (0.016, 0.009, 0.012), op='sub', mat='void', k=0.006)
        g.ell((0, -0.085, 0.05), (0.07, 0.05, 0.065), mat='beard', k=0.01)
    for s, x in SIDES:
        sh, el = B.limb(s, 'arm'); _, wr = B.limb(s, 'fore')
        g.use('mail', 'arm' + s, k=0.03)
        g.ell(sh, 0.085); g.cone(sh, el, 0.072, 0.056, bulge=0.01)
        g.use('leather', 'fore' + s, k=0.015)
        g.cone(el, wr, 0.058, 0.048, bulge=0.01, at=0.7)
        g.cone(el + (wr - el) * 0.45, wr, 0.066, 0.054, mat='leather2', k=0.006)
        B.fist(g, s, x, 'leather2')
        hp, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin'); to = J['toe' + s]
        g.use('gambeson', 'thigh' + s, k=0.03); g.cone(hp, kn, 0.105, 0.07, bulge=0.012)
        g.use('leather', 'shin' + s, k=0.015); g.cone(kn + A([0, -0.06, 0]), an, 0.075, 0.056, bulge=0.01, at=0.6)
        g.cone(kn, kn + A([0, -0.08, 0]), 0.064, mat='gambeson', k=0.02)
        g.cyl(kn + (an - kn) * 0.2, kn + (an - kn) * 0.3, 0.08, 0.076, rnd=0.01, mat='leather2', k=0.005)
        g.use('leather', 'foot' + s, k=0.02); g.ell(an, 0.058)
        g.cone(an + A([0, -0.05, -0.04]), to + A([0, 0.005, 0.03]), 0.05, 0.045, sq=(1.15, 0.85), hint=(0, 1, 0))
        g.ell(to + A([0, 0.005, 0.05]), (0.052, 0.04, 0.07), bone='toe' + s)
    g.plane((0, 0, 0), (0, -1, 0), k=0.004)
    return g


def tabard(g0):
    g = sub(g0); g.use('cloth', 'cloth1')
    for z in (1, -1):
        pts = [(-0.12, 0), (0.12, 0), (0.13, -0.5), (0, -0.56), (-0.13, -0.5)]
        with g.at((0, 1.06, 0.158 * z), (-5, 0 if z > 0 else 180, 0)):
            g.poly((0, 0, 0), pts, 0.01, bevel=0.006)
            for sx in (1, -1): g.box((0.115 * sx, -0.25, 0), (0.014, 0.3, 0.05), op='paint', mat='trim')
            g.box((0, -0.47, 0), (0.2, 0.015, 0.05), op='paint', mat='trim')
    return g


def kettle(g0):
    g = sub(g0); g.use('steel', 'head', k=0.006)
    with g.at(HC):
        with g.group():
            g.ell((0, 0.04, -0.005), (0.105, 0.115, 0.122)); g.plane((0, 0.03, 0), (0, -1, 0))
        g.cyl((0, 0.022, -0.005), (0, 0.045, -0.005), 0.175, 0.11, rnd=0.006)
        g.torus((0, 0.05, -0.005), 0.108, 0.01, mat='iron')
        g.box((0, 0.0, 0.118), (0.011, 0.045, 0.008), r=0.004, mat='iron')
        g.tube([(0, 0.06, 0.115), (0, 0.155, 0.0), (0, 0.06, -0.125)], 0.01, mat='iron')
    # mail coif
    g.use('mail', 'head', k=0.02)
    with g.group(k=0.01):
        g.ell(HC + A([0, 0.0, -0.015]), (0.098, 0.12, 0.115)); g.cone(HC + A([0, -0.05, -0.02]), (0, 1.52, -0.01), 0.09, 0.15)
        g.ell(HC + A([0, -0.03, 0.10]), (0.062, 0.075, 0.08), op='sub', k=0.01)
    return g


def greathelm(g0, crown=False):
    g = sub(g0); m = 'dark' if crown else 'steel'
    g.use(m, 'head', k=0.008)
    with g.at(HC + A([0, 0, 0.0]), s=1.08 if crown else 1.0):
        g.cyl((0, -0.13, 0), (0, 0.08, 0), 0.118, 0.112, rnd=0.02)
        g.ell((0, 0.08, 0), (0.112, 0.07, 0.115), k=0.02)
        g.cone((0, -0.12, 0.07), (0, 0.08, 0.075), 0.06, 0.055, k=0.03)
        g.box((0, 0.015, 0.12), (0.085, 0.011, 0.06), r=0.004, op='sub', mat='void', k=0.004)
        if crown: g.box((0, 0.015, 0.085), (0.07, 0.008, 0.02), mat='holy', k=0.002)
        for x in (1, -1):
            for i in range(3): g.ell((0.05 * x + 0.012 * i * x, -0.05 - 0.02 * (i % 2), 0.115 - i * 0.008), 0.008, op='sub', mat='void', k=0.002)
        g.use('gold', k=0.004)
        g.box((0, -0.055, 0.128), (0.012, 0.07, 0.012), r=0.004)
        g.torus((0, 0.045, 0.005), 0.118, 0.012, flat=0.8)
        g.torus((0, -0.125, 0), 0.118, 0.012)
        if crown:
            g.cyl((0, 0.07, 0), (0, 0.13, 0), 0.122, 0.135, rnd=0.005)
            for i in range(9):
                a = i / 9 * 6.283; d = A([math.sin(a), 0, math.cos(a)])
                spike(g, d * 0.125 + A([0, 0.12, 0]), d * 0.35 + A([0, 1, 0]), 0.13 if i == 0 else 0.08 + 0.03 * (i % 2), 0.022, sq=(1, 0.5), hint=d)
            g.ell((0, 0.10, 0.135), 0.02, mat='holy')
            for x in (1, -1):  # wings
                for i in range(4):
                    spike(g, (0.11 * x, 0.02 + i * 0.01, -0.02 - i * 0.015), (0.5 * x, 0.5 + i * 0.35, -0.8 + i * 0.2), 0.2 + i * 0.03, 0.03, sq=(1, 0.3), hint=(x, 0, 0), k=0.006)
        else:
            g.use('cloth', k=0.02)
            g.tube([(0, 0.13, 0.06), (0, 0.21, 0.0), (0, 0.2, -0.1), (0, 0.1, -0.19), (0, -0.02, -0.2)], [0.02, 0.045, 0.045, 0.035, 0.01], n=4, sq=(0.6, 1.0), hint=(0, 1, 0.3))
    return g


def cowl(g0, mat='leather', mask=True):
    g = sub(g0); g.use(mat, 'head', k=0.02)
    with g.group(k=0.01):
        with g.group(noise=0.004, freq=50, nk=3):
            g.ell(HC + A([0, 0.015, -0.015]), (0.115, 0.135, 0.135))
            g.cone(HC + A([0, 0.06, -0.08]), HC + A([0, 0.02, -0.2]), 0.07, 0.012, k=0.04)
            g.cone(HC + A([0, -0.08, -0.02]), (0, 1.50, -0.01), 0.10, 0.2, k=0.05)
            g.ell((0, 1.49, -0.01), (0.27, 0.07, 0.17), k=0.05)
        g.ell(HC + A([0, -0.02, 0.12]), (0.075, 0.095, 0.09), op='sub', k=0.012, mat='void')
    if mask:
        g.ell(HC + A([0, -0.065, 0.045]), (0.08, 0.055, 0.085), mat='cloth', k=0.01)
    else:
        g.ell(HC + A([0, -0.01, 0.06]), (0.07, 0.09, 0.06), mat='void', k=0.005)
        for x in (1, -1): g.ell(HC + A([0.028 * x, 0.0, 0.118]), (0.014, 0.007, 0.006), mat='holy', k=0.002)
    return g


def mitre(g0):
    g = cowl(g0, 'white', mask=False)
    g.use('gold', 'head', k=0.005)
    c = HC + A([0, 0.06, -0.15])
    g.cone(HC + A([0, 0.0, -0.1]), c + A([0, -0.2, 0]), 0.015)
    g.torus(c, 0.2, 0.014, R=(90, 0, 0))
    for i in range(12):
        a = i / 12 * 6.283; d = A([math.cos(a), math.sin(a), 0])
        spike(g, c + d * 0.2, d, 0.09 if i % 2 else 0.05, 0.018, sq=(1, 0.5))
    g.ell(HC + A([0, 0.115, 0.085]), (0.025, 0.035, 0.02), mat='holy')
    return g


def robe(g0):
    g = sub(g0); g.use('white', 'hips', k=0.02)
    with g.group(noise=0.012, freq=38, nk=3):
        g.cyl((0, 0.10, 0), (0, 1.08, 0), 0.32, 0.18, rnd=0.03)
    g.box((0, 0.15, 0), (0.5, 0.06, 0.5), op='paint', mat='trim', soft=0.005)
    g.box((0, 0.6, 0.25), (0.07, 0.6, 0.2), op='paint', mat='cloth', soft=0.005)
    g.torus((0, 1.07, 0), 0.175, 0.025, mat='gold', k=0.005)
    return g


def plate(g0, fancy=False):
    g = sub(g0); m, t = ('dark', 'gold') if fancy else ('steel', 'gold')
    S = 1.75 if fancy else 1.35
    g.use(m, 'chest', k=0.02)
    g.ell((0, 1.36, 0.015), (0.225, 0.19, 0.165))
    g.ell((0, 1.38, 0.07), (0.17, 0.14, 0.12))
    g.cone((0, 1.24, 0.165), (0, 1.46, 0.16), 0.02, 0.02, k=0.04)
    g.use(m, 'spine')
    for i in range(3):
        g.ell((0, 1.12 + i * 0.055, 0.005), (0.185 + i * 0.008, 0.05, 0.142 + i * 0.006), k=0.004)
    g.use(t, 'chest', k=0.004)
    g.torus((0, 1.535, 0.0), 0.115, 0.022, R=(10, 0, 0))
    with g.group(k=0.003):
        g.ell((0, 1.36, 0.015), (0.232, 0.197, 0.172)); g.box((0, 1.235, 0), (0.4, 0.014, 0.4), R=(-8, 0, 0), op='int')
    c = A([0, 1.39, 0.185])
    g.ell(c, (0.045, 0.045, 0.02), mat='holy' if fancy else t)
    for i in range(8):
        a = i * math.pi / 4
        spike(g, c + A([math.cos(a) * 0.04, math.sin(a) * 0.04, -0.005]), (math.cos(a), math.sin(a), -0.25), 0.06 if i % 2 else 0.09, 0.014, sq=(1, 0.5))
    for s, x in SIDES:
        sh, el = B.limb(s, 'arm'); _, wr = B.limb(s, 'fore'); d = unit(el - sh)
        upv = unit([0.45 * x, 0.9, 0])
        g.use(m, 'arm' + s, k=0.005)
        with g.at(sh + upv * 0.02 + d * 0.02, frame(upv), s=S):
            for j, (c_, r) in enumerate((((0, 0, 0), (0.125, 0.105, 0.135)), ((0.04, -0.055, 0), (0.115, 0.09, 0.122)), ((0.07, -0.105, 0), (0.10, 0.075, 0.108)))):
                c_ = A([c_[0] * x, c_[1], 0]); n = unit([-(0.4 + 0.4 * j) * x, -1, 0]); p0 = c_ + A([0, -0.035, 0])
                with g.group(k=0.003, mat=m):
                    with g.group(shell=0.011): g.ell(c_, r)
                    g.plane(p0, n, k=0.004)
                with g.group(k=0.003, mat=t):
                    with g.group(shell=0.016): g.ell(c_, r)
                    g.plane(p0 + n * 0.003, n, k=0.003); g.plane(p0 - n * 0.018, -n, k=0.003)
            if fancy:
                with g.group(k=0.004, mat=t):  # haute piece
                    g.ell((-0.07 * x, 0.08, 0), (0.02, 0.11, 0.13)); g.plane((0, 0.03, 0), (0, -1, 0))
                g.ell((0.07 * x, 0.07, 0.0), (0.05, 0.05, 0.06), mat=t, k=0.01)
                spike(g, (0.08 * x, 0.09, 0), (0.6 * x, 1, 0), 0.12, 0.03, mat=t)
                g.ell((0.03 * x, 0.03, 0.128), 0.022, mat='holy')
        g.use(m, 'fore' + s, k=0.006)
        g.ell(el + A([0, 0, -0.02]), 0.068)
        g.cone(el + (wr - el) * 0.2, wr - (wr - el) * 0.05, 0.072, 0.062)
        g.torus(wr - (wr - el) * 0.08, 0.062, 0.012, R=frame(wr - el), mat=t)
        hp, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin'); to = J['toe' + s]
        g.use(m, 'thigh' + s)
        with g.group(k=0.004):
            g.cone(hp + (kn - hp) * 0.15, kn - (kn - hp) * 0.12, 0.12, 0.085, bulge=0.012)
            g.plane(hp + A([-0.03 * x, 0, -0.02]), unit([-x, 0, -0.6]))
        g.use(m, 'shin' + s)
        g.ell(kn + A([0, 0, 0.045]), (0.07, 0.075, 0.06)); g.ell(kn + A([0, 0, 0.1]), 0.022, mat=t)
        g.cone(kn + (an - kn) * 0.15, an + A([0, 0.03, 0]), 0.085, 0.066, bulge=0.012, at=0.6)
        g.use(m, 'foot' + s, k=0.01)
        g.cone(an + A([0, -0.045, -0.03]), to + A([0, 0.01, 0.07]), 0.058, 0.045, sq=(1.15, 0.85), hint=(0, 1, 0))
        g.use(m, 'thigh' + s, k=0.004)
        for j in range(2):
            c = hp + A([0.03 * x, -0.02 - j * 0.09, 0.02])
            for mm, th, y0, y1 in ((m, 0.012, -0.06, 0.06), (t, 0.017, -0.065, -0.045)):
                with g.group(k=0.003, mat=mm):
                    with g.group(shell=th): g.ell(c, (0.15 + j * 0.01, 0.2, 0.16 + j * 0.01))
                    g.box(c + A([0.1 * x, (y0 + y1) / 2, 0.08]), (0.14, (y1 - y0) / 2, 0.16), op='int', r=0.005)
    if fancy:
        g.use('gold', 'chest', k=0.01)
        with g.group(k=0.005):  # high gorget
            with g.group(shell=0.012): g.cyl((0, 1.50, -0.02), (0, 1.68, -0.03), 0.15, 0.2)
            g.box((0, 1.6, -0.2), (0.4, 0.2, 0.17), op='int')
    g.plane((0, 0, 0), (0, -1, 0))
    return g
