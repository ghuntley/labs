"""Wolf, spider, ogre and cinder colossus."""
import math, sys, numpy as np
from sculpt import *
from biped import Biped, SIDES, unit
from gear import spike


def lerp(a, b, t): return A(a) + (A(b) - A(a)) * t


# ------------------------------------------------------------------ wolf
def wolf_skel():
    S = [('root', None, (0, 0, 0)), ('hips', 'root', (0, 0.92, -0.45)), ('spine', 'hips', (0, 0.95, -0.1)), ('chest', 'spine', (0, 0.98, 0.28)),
         ('neck', 'chest', (0, 1.08, 0.52)), ('head', 'neck', (0, 1.2, 0.74)), ('jaw', 'head', (0, 1.08, 0.82)),
         ('tail1', 'hips', (0, 0.98, -0.68)), ('tail2', 'tail1', (0, 0.86, -0.95)), ('tail3', 'tail2', (0, 0.68, -1.15))]
    for s, x in SIDES:
        S += [('fl1' + s, 'chest', (0.17 * x, 0.92, 0.36)), ('fl2' + s, 'fl1' + s, (0.18 * x, 0.56, 0.30)), ('fl3' + s, 'fl2' + s, (0.18 * x, 0.16, 0.36)), ('fl4' + s, 'fl3' + s, (0.18 * x, 0.05, 0.42)),
              ('bl1' + s, 'hips', (0.16 * x, 0.90, -0.48)), ('bl2' + s, 'bl1' + s, (0.19 * x, 0.58, -0.30)), ('bl3' + s, 'bl2' + s, (0.18 * x, 0.30, -0.62)), ('bl4' + s, 'bl3' + s, (0.18 * x, 0.05, -0.56))]
    return S


def wolf():
    S = wolf_skel(); J = {b[0]: A(b[2]) for b in S}
    g = Sculpt(bones=[b[0] for b in S])
    g.material('fur', 'fur', '#4e4842', '#7a7064', rough=0.85, scale=130, bump=0.6, skin=1)
    g.material('fur2', 'fur', '#2e2b29', '#55504a', rough=0.85, scale=150, bump=0.8, skin=1)
    g.material('fur3', 'fur', '#857a6a', '#a89c88', rough=0.85, scale=130, bump=0.6, skin=1)
    g.material('nose', 'flat', '#151212', rough=0.3)
    g.material('mouth', 'flat', '#4a1414', '#2a0a0a', rough=0.4)
    g.material('tooth', 'bone', '#e0d6bc', '#8a7450', rough=0.35, scale=200, bump=0.1, wear=0.3)
    g.material('eye', 'glow', '#ffc040', '#ff8020', rough=0.2, scale=100, bump=0, emit=1)
    g.material('iron', 'metal', '#5e5a58', '#3a2418', rough=0.45, metal=1, scale=100, bump=0.3, wear=0.7)
    g.use('fur', 'hips', k=0.08)
    rr = np.random.default_rng(3)
    with g.group(k=0.05, noise=0.008, freq=14, nk=0):
        g.ell((0, 0.93, -0.45), (0.21, 0.22, 0.27))
        g.use(bone='spine'); g.ell((0, 0.96, -0.12), (0.19, 0.2, 0.3))
        g.use(bone='chest'); g.ell((0, 0.95, 0.28), (0.26, 0.31, 0.34))
        g.ell((0, 1.14, 0.30), (0.24, 0.2, 0.3))
        g.use(bone='neck'); g.cone((0, 1.02, 0.42), (0, 1.18, 0.70), 0.25, 0.18)
        for i in range(46):  # mane
            a = rr.uniform(-2.6, 2.6); t = rr.uniform(0, 1)
            c = lerp((0, 1.02, 0.30), (0, 1.17, 0.66), t); r = 0.28 - 0.09 * t
            d = A([math.sin(a), math.cos(a), 0])
            spike(g, c + d * r * 0.8, d * 0.6 + A([0, -0.25, -1]), rr.uniform(0.16, 0.26), 0.075, k=0.04, bone='neck' if t > 0.4 else 'chest')
        for i in range(10):
            t = i / 9; c = lerp((0, 1.22, 0.25), (0, 1.1, -0.55), t)
            spike(g, c, (rr.normal(0, 0.2), 0.3, -1), 0.16, 0.05, k=0.03, bone='chest' if t < 0.3 else 'spine' if t < 0.7 else 'hips')
    g.use('fur', 'head', k=0.03)
    H = A([0, 1.21, 0.80])
    with g.at(H, s=1.4):
        g.ell((0, 0.01, 0), (0.125, 0.115, 0.14))
        g.cone((0, -0.01, 0.08), (0, -0.035, 0.30), 0.075, 0.045, sq=(1, 0.85), hint=(0, 1, 0))
        g.ell((0, -0.015, 0.335), (0.035, 0.028, 0.028), mat='nose', k=0.01)
        for x in (1, -1):
            g.ell((0.085 * x, -0.03, 0.0), (0.06, 0.08, 0.09))
            spike(g, (0.1 * x, -0.04, -0.02), (0.7 * x, -0.4, -1), 0.14, 0.05, k=0.02)
            g.cone((0.03 * x, 0.055, 0.12), (0.085 * x, 0.07, 0.07), 0.022, 0.025, k=0.02)
            with g.group(k=0.015):
                g.cone((0.07 * x, 0.08, -0.04), (0.11 * x, 0.24, -0.08), 0.055, 0.008, sq=(1, 0.45))
                g.cone((0.075 * x, 0.11, -0.025), (0.105 * x, 0.21, -0.06), 0.03, 0.005, sq=(1, 0.5), op='sub', k=0.01)
            g.ell((0.058 * x, 0.03, 0.118), (0.022, 0.014, 0.02), R=(0, 30 * x, 20 * x), mat='eye', k=0.004, soft=0.002)
            spike(g, (0.035 * x, -0.06, 0.25), (0, -1, 0.1), 0.065, 0.014, mat='tooth', k=0.003)
            for i in range(3): spike(g, (0.045 * x, -0.065, 0.12 + i * 0.04), (0, -1, 0), 0.03, 0.01, mat='tooth', k=0.003)
        g.use(bone='jaw')
        g.cone((0, -0.10, 0.02), (0, -0.15, 0.26), 0.055, 0.03, sq=(1, 0.6), hint=(0, 1, 0), k=0.015)
        g.cone((0, -0.085, 0.06), (0, -0.128, 0.24), 0.04, 0.022, sq=(1, 0.4), hint=(0, 1, 0), mat='mouth', k=0.005)
        for x in (1, -1): spike(g, (0.028 * x, -0.135, 0.23), (0, 1, 0.1), 0.045, 0.011, mat='tooth', k=0.003)
    for s, x in SIDES:
        a, b, c, d = (J[f'fl{i}{s}'] for i in (1, 2, 3, 4))
        g.use('fur', 'fl1' + s, k=0.05); g.cone(a + A([0, 0.08, 0]), b, 0.14, 0.09, sq=(0.85, 1.2))
        g.use(bone='fl2' + s, k=0.03); g.cone(b, c, 0.085, 0.058)
        spike(g, b + A([0, 0, -0.04]), (0, -0.6, -1), 0.12, 0.04)
        g.use(bone='fl3' + s); g.cone(c, d, 0.058, 0.062)
        g.use(bone='fl4' + s, k=0.015); paw(g, d)
        a, b, c, d = (J[f'bl{i}{s}'] for i in (1, 2, 3, 4))
        g.use('fur', 'bl1' + s, k=0.05); g.cone(a, b, 0.17, 0.1, sq=(0.8, 1.25))
        g.use(bone='bl2' + s, k=0.03); g.cone(b, c, 0.095, 0.056, bulge=0.012, at=0.6)
        g.use(bone='bl3' + s); g.cone(c, d, 0.055, 0.058)
        g.use(bone='bl4' + s, k=0.015); paw(g, d)
    with g.group(k=0.04, noise=0.01, freq=14):
        g.use('fur', 'tail1', k=0.04); g.cone(J['tail1'], J['tail2'], 0.06, 0.1)
        g.use(bone='tail2'); g.cone(J['tail2'], J['tail3'], 0.1, 0.1)
        g.use(bone='tail3'); g.cone(J['tail3'], (0, 0.52, -1.36), 0.1, 0.02)
    g.ell((0, 1.25, -0.05), (0.2, 0.16, 0.75), op='paint', mat='fur2', soft=0.08)
    g.ell((0, 1.36, 0.72), (0.08, 0.06, 0.3), op='paint', mat='fur2', soft=0.05)
    g.ell((0, 0.72, 0.2), (0.16, 0.12, 0.5), op='paint', mat='fur3', soft=0.08)
    g.box((0, 0.15, 0), (0.5, 0.2, 1.5), op='paint', mat='fur3', soft=0.1)
    # spiked collar
    g.use('iron', 'neck', k=0.005)
    ax = unit(J['head'] - J['neck']); c = lerp(J['neck'], J['head'], 0.45) + A([0, -0.01, 0]); R = frame(ax, (0, 1, 0))
    g.torus(c, 0.225, 0.035, R=R, flat=0.6)
    for i in range(9):
        a = i / 9 * 6.283; d = R @ A([math.cos(a), 0, math.sin(a)])
        spike(g, c + d * 0.24, d, 0.11, 0.028)
    return g, S


def paw(g, d):
  with g.at(d, s=1.25):
    d = A([0, 0, 0])
    g.ell(d + A([0, 0.0, 0.03]), (0.07, 0.05, 0.085))
    for i in range(4):
        o = A([(i - 1.5) * 0.034, -0.015, 0.09 - abs(i - 1.5) * 0.012])
        g.ell(d + o, 0.026, k=0.01)
        g.cone(d + o + A([0, 0, 0.02]), d + o + A([0, -0.02, 0.055]), 0.01, 0.003, mat='tooth', k=0.003)


# ------------------------------------------------------------------ spider
def spider_skel():
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, 0.62, 0.1)), ('abd', 'body', (0, 0.68, -0.18)), ('fangL', 'body', (0.08, 0.56, 0.42)), ('fangR', 'body', (-0.08, 0.56, 0.42))]
    for s, x in SIDES:
        for i in range(4):
            a = math.radians(50 - i * 36 + (8 if i == 0 else 0) - (8 if i == 3 else 0))
            d = A([math.cos(a) * x, 0, math.sin(a)])
            o = A([0, 0.62, 0.18 - i * 0.09]) + d * 0.16
            L = [1.0, 0.9, 0.9, 1.05][i]
            k1 = o + d * 0.42 * L + A([0, 0.42, 0]); k2 = o + d * 0.85 * L + A([0, 0.12, 0]); k3 = o + d * 1.08 * L; k3[1] = 0.0
            S += [(f'l{i}a{s}', 'body', o), (f'l{i}b{s}', f'l{i}a{s}', k1), (f'l{i}c{s}', f'l{i}b{s}', k2), (f'l{i}d{s}', f'l{i}c{s}', k3)]
    return [(n, p, tuple(float(c) for c in v)) for n, p, v in S]


def spider():
    S = spider_skel(); J = {b[0]: A(b[2]) for b in S}
    g = Sculpt(bones=[b[0] for b in S])
    g.material('shell', 'chitin', '#2e2630', '#5a4658', rough=0.35, metal=0.1, scale=120, bump=0.4, wear=0.6, skin=1)
    g.material('shell2', 'chitin', '#4a3a30', '#8a6a48', rough=0.4, scale=120, bump=0.4, wear=0.7, skin=1)
    g.material('mark', 'chitin', '#b02a18', '#e07a20', rough=0.35, scale=120, bump=0.3, wear=0.8)
    g.material('hair', 'fur', '#1a1418', '#3a2e34', rough=0.8, scale=200, bump=0.8)
    g.material('eye', 'glow', '#ff3020', '#ffa060', rough=0.2, scale=100, bump=0, emit=1)
    g.material('venom', 'glow', '#70ff40', '#d0ffa0', rough=0.3, scale=60, bump=0, emit=0.9)
    g.use('shell', 'body', k=0.04)
    g.ell((0, 0.62, 0.12), (0.24, 0.15, 0.28)); g.ell((0, 0.66, 0.32), (0.16, 0.13, 0.15))
    g.ell((0, 0.74, 0.08), (0.12, 0.06, 0.16), mat='shell2', k=0.03)
    for i, (ex, ey, r) in enumerate(((0.045, 0.70, 0.032), (0.10, 0.69, 0.022), (0.05, 0.765, 0.018), (0.115, 0.74, 0.016))):
        for x in (1, -1):
            z = 0.32 + 0.15 * math.sqrt(max(0, 1 - (ex / 0.16) ** 2 - ((ey - 0.66) / 0.13) ** 2))
            g.ell((ex * x, ey, z), r, mat='eye', k=0.006, soft=0.002)
    for s, x in SIDES:
        g.use('shell2', 'fang' + s, k=0.02)
        g.cone((0.07 * x, 0.62, 0.40), (0.085 * x, 0.47, 0.50), 0.06, 0.045)
        g.tube([(0.085 * x, 0.46, 0.51), (0.07 * x, 0.38, 0.54), (0.03 * x, 0.33, 0.52)], [0.03, 0.02, 0.004], n=3, mat='shell', k=0.005)
        g.ell((0.035 * x, 0.335, 0.522), 0.014, mat='venom', k=0.01)
        g.use('shell', 'body', k=0.015)
        g.tube([(0.13 * x, 0.58, 0.36), (0.24 * x, 0.62, 0.55), (0.22 * x, 0.42, 0.66)], [0.035, 0.03, 0.035], n=3)
    g.use('shell', 'abd', k=0.05)
    g.cone((0, 0.64, -0.1), (0, 0.70, -0.25), 0.09, 0.12)
    C = A([0, 0.86, -0.68]); Rr = rot(18, 0, 0)
    with g.group(k=0.05, noise=0.01, freq=12):
        g.ell(C, (0.40, 0.36, 0.50), R=Rr)
    g.cone(C + Rr @ A([0, -0.05, -0.45]), C + Rr @ A([0, -0.1, -0.6]), 0.08, 0.03, k=0.04)
    with g.at(C, Rr):
        for i in range(5):
            z = 0.28 - i * 0.14; w = 0.2 - abs(i - 1.5) * 0.03
            for x in (1, -1):
                g.cone((0, 0.36 - abs(z) * 0.35, z + 0.05), (w * x, 0.33 - abs(z) * 0.35 - w * 0.3, z - 0.06), 0.05, 0.03, sq=(1, 4), hint=(0, 1, 0), op='paint', mat='mark', soft=0.015)
        for i in range(7):
            z = 0.3 - i * 0.1
            for x in (1, -1):
                p = A([0.2 * x * (1 - abs(z)), 0.33 * math.sqrt(max(0.05, 1 - (z / 0.5) ** 2 - 0.2)), z])
                spike(g, p * 0.97, unit(p * A([1, 1.5, 0.5])), 0.09, 0.025, mat='shell2', k=0.01)
    for s, x in SIDES:
        for i in range(4):
            a, b, c, d = (J[f'l{i}{k}{s}'] for k in 'abcd')
            g.use('shell', f'l{i}a{s}', k=0.015); g.cone(a, b, 0.07, 0.055, bulge=0.015)
            g.ell(b, 0.07, mat='shell2', k=0.01)
            g.use('shell', f'l{i}b{s}'); g.cone(b, c, 0.058, 0.044, bulge=0.012)
            spike(g, lerp(b, c, 0.3), unit(lerp(b, c, 0.3) - A([0, 0.3, 0.1])) * A([1, 0, 1]) + A([0, 1.2, 0]), 0.1, 0.018, mat='shell2', k=0.005)
            g.ell(lerp(b, c, 0.6), 0.08, op='paint', mat='shell2', soft=0.02)
            g.ell(c, 0.05, mat='shell2', k=0.01)
            g.use('shell', f'l{i}c{s}'); g.cone(c, d, 0.045, 0.012)
    return g, S


# ------------------------------------------------------------------ ogre
OG = Biped(hip=1.25, sh=(0.72, 2.20, 0.05), neck=(2.28, 0.22), head=(2.44, 0.40), arm=(0.62, 0.60), stance=0.36, hunch=0.2, hand=2.1, drop=55)


def ogre():
    B, J = OG, OG.J
    g = Sculpt(bones=B.bones)
    g.material('skin', 'skin', '#8e6a58', '#7a5c50', rough=0.55, scale=120, bump=0.4, wear=0.8, skin=1)
    g.material('skin2', 'skin', '#7a4e44', '#6a4640', rough=0.55, scale=120, bump=0.4, skin=1)
    g.material('mouth', 'flat', '#2a0e0c', rough=0.4)
    g.material('tusk', 'bone', '#d8c8a0', '#7a5a34', rough=0.4, scale=100, bump=0.3, wear=0.5)
    g.material('eye', 'glow', '#ffd040', '#ff9020', rough=0.2, scale=100, bump=0, emit=0.8)
    g.material('iron', 'metal', '#625e5a', '#4a2a18', rough=0.48, metal=1, scale=60, bump=0.35, wear=0.8)
    g.material('leather', 'leather', '#4a3020', '#2e2018', rough=0.65, scale=110, bump=0.4, wear=0.8)
    g.material('cloth', 'cloth', '#6a2a1c', '#3a1a14', rough=0.95, scale=100, bump=0.5, wear=0.8)
    g.material('paint', 'skin', '#7a1e14', '#5a1810', rough=0.7, scale=120, bump=0.3)
    g.material('hair', 'hair', '#1a1410', '#3a2c24', rough=0.6, scale=160, bump=0.7)
    src = g.sub()
    s_ = src
    s_.use('skin', 'hips', k=0.12); s_.ell((0, 1.28, 0), (0.52, 0.36, 0.42))
    s_.use(bone='spine'); s_.ell((0, 1.62, 0.16), (0.62, 0.52, 0.56))       # gut
    s_.use(bone='chest'); s_.ell((0, 2.02, 0.02), (0.68, 0.45, 0.48)); s_.ell((0, 2.25, -0.12), (0.55, 0.32, 0.4))
    for s, x in SIDES:
        s_.ell((0.3 * x, 2.05, 0.36), (0.3, 0.22, 0.18), k=0.08)
    s_.use(bone='neck'); s_.cone((0, 2.2, 0.1), (0, 2.42, 0.34), 0.34, 0.26)
    for s, x in SIDES:
        sh, el = B.limb(s, 'arm'); _, wr = B.limb(s, 'fore')
        s_.use(bone='arm' + s, k=0.1); s_.ell(sh + A([0.03 * x, 0.04, 0]), 0.31); s_.cone(sh, el, 0.25, 0.2, bulge=0.04)
        s_.use(bone='fore' + s, k=0.07); s_.cone(el, wr, 0.21, 0.17, bulge=0.06, at=0.7)
        hp, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin'); to = J['toe' + s]
        s_.use(bone='thigh' + s, k=0.1); s_.cone(hp, kn, 0.31, 0.22, bulge=0.03)
        s_.use(bone='shin' + s, k=0.07); s_.cone(kn, an, 0.21, 0.16, bulge=0.03, at=0.6)
        s_.use(bone='foot' + s, k=0.05); s_.cone(an + A([0, -0.03, -0.08]), to + A([0, 0.06, 0.05]), 0.15, 0.13, sq=(1.3, 0.8), hint=(0, 1, 0))
    g.include(src)
    # head
    g.use('skin', 'head', k=0.05)
    with g.at((0, 2.56, 0.50), s=2.2):
        g.ell((0, 0.03, -0.02), (0.12, 0.115, 0.13)); g.ell((0, -0.04, 0.05), (0.115, 0.1, 0.11))
        g.cone((-0.08, 0.045, 0.125), (0.08, 0.045, 0.125), 0.03, k=0.02)
        g.ell((0, -0.01, 0.165), (0.045, 0.035, 0.035), k=0.015, mat='skin2', soft=0.02)
        for x in (1, -1):
            g.ell((0.048 * x, 0.012, 0.15), (0.022, 0.014, 0.03), op='sub', k=0.01)
            g.ell((0.048 * x, 0.012, 0.128), 0.014, mat='eye', k=0.002, soft=0.001)
            g.cone((0.11 * x, 0.0, 0.0), (0.17 * x, 0.03, -0.04), 0.03, 0.012, sq=(1, 0.5), k=0.01)
            g.ell((0.02 * x, -0.035, 0.185), 0.01, op='sub', mat='mouth', k=0.004)
        g.use(bone='jaw')
        g.ell((0, -0.12, 0.09), (0.125, 0.07, 0.11), k=0.03)
        g.ell((0, -0.085, 0.17), (0.085, 0.014, 0.06), op='sub', mat='mouth', k=0.008)
        for x in (1, -1):
            g.tube([(0.065 * x, -0.11, 0.16), (0.08 * x, -0.06, 0.19), (0.075 * x, -0.02, 0.19)], [0.022, 0.016, 0.004], n=3, mat='tusk', k=0.004)
        for i in (-1, 0, 1): g.cone((i * 0.025, -0.1, 0.185), (i * 0.025, -0.075, 0.19), 0.01, 0.006, mat='tusk', k=0.002)
        g.use('tusk', 'head', k=0.01)
        g.tube([(0, 0.11, 0.06), (0, 0.2, 0.1), (0, 0.27, 0.17)], [0.045, 0.03, 0.005], n=4)
        g.torus((0, 0.135, 0.07), 0.045, 0.012, R=(25, 0, 0), mat='iron', k=0.004)
    # war paint on the gut and arms
    for i in range(3):
        g.cone((0.15 + i * 0.1, 1.95, 0.62), (0.25 + i * 0.1, 1.6, 0.72), 0.03, 0.015, sq=(1, 6), op='paint', mat='paint', soft=0.01)
    g.ell((0, 1.50, 0.72), 0.03, op='sub', k=0.03)
    # harness, belt, cloth
    with g.layer(src, ['hips', 'spine', 'thighL', 'thighR'], grow=0.03, mat='leather', k=0.01):
        g.box((0, 1.12, 0), (1, 0.2, 1), op='int', k=0.02)
    with g.layer(src, ['hips', 'spine'], grow=0.06, mat='leather', k=0.01, bone='hips'):
        g.box((0, 1.30, 0), (1, 0.09, 1), R=(10, 0, 0), op='int', k=0.01)
    src.bind()
    f = src.surf((0, 1.22, 1.5), (0, 0, -1))
    g.use('iron', 'hips', k=0.01); g.cyl(f, f + A([0, -0.02, 0.12]), 0.2, 0.17, rnd=0.03)
    g.ell(f + A([0, 0, 0.13]), (0.09, 0.1, 0.05), mat='tusk')
    g.use('cloth', 'cloth1', k=0.02)
    with g.group(noise=0.012, freq=25, nk=3):
        g.poly((0, 1.2, f[2] + 0.02), [(-0.26, 0), (0.26, 0), (0.24, -0.6), (0.1, -0.72), (0, -0.62), (-0.12, -0.75), (-0.24, -0.6)], 0.025, bevel=0.015, R=(-6, 0, 0))
    with g.layer(src, ['chest', 'spine'], grow=0.03, mat='leather', k=0.01):
        g.box((0, 1.95, 0), (1.5, 0.08, 1.5), R=frame(unit([1, 0.9, 0])), op='int', k=0.01)
    for s, x in SIDES:
        B.fist(g, s, x, 'skin')
        sh, el = B.limb(s, 'arm'); _, wr = B.limb(s, 'fore'); hp, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin')
        d = unit(wr - el)
        with g.layer(src, ['fore' + s], grow=0.04, mat='iron', k=0.01):
            g.box(lerp(el, wr, 0.68), (0.6, 0.15, 0.6), R=frame(d), op='int', k=0.01)
        R = frame(d); g.use('iron', 'fore' + s, k=0.01)
        for i in range(6):
            o = R @ A([math.cos(i * 1.047), 0, math.sin(i * 1.047)])
            spike(g, lerp(el, wr, 0.68) + o * 0.24, o, 0.14, 0.045)
        with g.layer(src, ['shin' + s], grow=0.03, mat='leather', k=0.01):
            g.box(lerp(kn, an, 0.6), (0.6, 0.16, 0.6), op='int', k=0.01)
        to = J['toe' + s]; g.use('skin', 'toe' + s, k=0.02)
        for i in range(3): g.ell(to + A([(i - 1) * 0.1, 0.04, 0.14]), (0.06, 0.07, 0.09))
    # one huge pauldron
    sh = J['armL']; upv = unit([0.45, 0.9, 0]); g.use('iron', 'armL', k=0.01)
    with g.at(sh + upv * 0.08, frame(upv)):
        for j in range(2):
            with g.group(k=0.01, noise=0.006, freq=8):
                with g.group(shell=0.035): g.ell((0.1 * j, -0.16 * j, 0), (0.42 - j * 0.04, 0.36, 0.44 - j * 0.04))
                g.plane((0.1 * j, -0.16 * j - 0.1, 0), unit([-0.5 - j * 0.5, -1, 0]), k=0.01)
        for i, (a, b) in enumerate(((0, 0), (0.2, 0.2), (0.2, -0.2), (-0.15, 0.22), (-0.15, -0.22))):
            p = A([a, 0.36 * math.sqrt(max(0.1, 1 - (a / 0.42) ** 2 - (b / 0.44) ** 2)), b])
            spike(g, p, unit(p + A([0.1, 0.2, 0])), 0.4 if i == 0 else 0.26, 0.08 if i == 0 else 0.06, mat='tusk' if i == 0 else 'iron')
    g.plane((0, 0, 0), (0, -1, 0), k=0.01)
    return g, B.skel


# ------------------------------------------------------------------ colossus
CO = Biped(hip=1.55, sh=(0.95, 2.75, 0.1), neck=(2.85, 0.3), head=(3.0, 0.45), arm=(0.85, 0.85), stance=0.45, hunch=0.3, hand=2.6, drop=58)


def colossus():
    B, J = CO, CO.J
    g = Sculpt(bones=B.bones)
    g.material('rock', 'stone', '#2c2624', '#4a3c34', rough=0.85, scale=22, bump=0.8)
    g.material('rock2', 'stone', '#3a302a', '#ff6a10', rough=0.8, scale=14, bump=0.8, emit=1.0)
    g.material('lava', 'glow', '#ff5a10', '#ffc040', rough=0.5, scale=9, bump=0, emit=1.0)
    g.material('obs', 'chitin', '#141216', '#3a3440', rough=0.25, metal=0.3, scale=30, bump=0.3)
    rr = np.random.default_rng(11)

    def rock(c, r, R=None, mat='rock', n=7):
        """A chiselled boulder."""
        c, r = A(c), A(r if not np.isscalar(r) else [r] * 3); R = np.eye(3) if R is None else R
        with g.group(k=0.01, mat=mat, noise=float(r.min()) * 0.10, freq=2.2 / float(r.min()), nk=2):
            g.ell(c, r * 1.12, R=R)
            for _ in range(n):
                d = unit(rr.normal(size=3)); g.plane(c + R @ (d * r * rr.uniform(0.78, 0.95)), R @ unit(d / r * r.mean()), k=0.02)

    def core(a, b, r): g.cone(a, b, r, r, mat='lava', k=0.02)

    g.use('rock', 'hips'); rock((0, 1.55, 0), (0.55, 0.36, 0.4))
    g.use(bone='spine'); core((0, 1.6, 0), (0, 2.3, 0.1), 0.36)
    for i in range(3): rock((0, 1.85 + i * 0.2, 0.05 + i * 0.03), (0.5 + i * 0.08, 0.15, 0.42 + i * 0.04), rot(0, i * 40, 0), n=6)
    g.use(bone='chest'); core((0, 2.4, 0.05), (0, 2.7, 0.1), 0.46)
    g.ell((0, 2.55, 0.45), 0.24, mat='lava')
    rock((0, 2.62, -0.2), (0.8, 0.55, 0.45), mat='rock2')
    for x in (1, -1):
        rock((0.47 * x, 2.62, 0.36), (0.36, 0.38, 0.32), rot(10, 20 * x, 10 * x))
        rock((0.5 * x, 3.0, -0.05), (0.4, 0.25, 0.4))
        for i in range(3):
            spike(g, (0.3 * x + i * 0.15 * x, 2.95 - i * 0.1, -0.4), (0.4 * x + i * 0.2 * x, 1, -0.6), 0.9 - i * 0.2, 0.16, mat='obs', k=0.03)
    rock((0, 2.25, 0.35), (0.4, 0.14, 0.25))
    g.use(bone='head'); core((0, 2.8, 0.25), (0, 3.0, 0.45), 0.2)
    H = A([0, 3.08, 0.55])
    rock(H, (0.32, 0.31, 0.34), n=8)
    rock(H + A([0, 0.12, 0.24]), (0.33, 0.09, 0.16))
    for x in (1, -1):
        g.ell(H + A([0.12 * x, 0.0, 0.31]), (0.08, 0.04, 0.06), R=(0, 0, 15 * x), mat='lava', k=0.01)
        g.tube([H + A([0.2 * x, 0.15, 0]), H + A([0.5 * x, 0.25, 0]), H + A([0.62 * x, 0.55, 0.15]), H + A([0.55 * x, 0.85, 0.3])], [0.12, 0.1, 0.06, 0.01], n=4, mat='obs', k=0.03)
    g.use(bone='jaw'); rock(H + A([0, -0.28, 0.14]), (0.26, 0.11, 0.22)); g.ell(H + A([0, -0.18, 0.24]), (0.17, 0.05, 0.1), mat='lava')
    for s, x in SIDES:
        sh, el = B.limb(s, 'arm'); _, wr = B.limb(s, 'fore'); gr = J['grip' + s]
        d1, d2 = unit(el - sh), unit(wr - el)
        g.use(bone='arm' + s); core(sh, el, 0.17)
        rock(sh + A([0.08 * x, 0.12, 0]), (0.5, 0.42, 0.5), mat='rock2')
        for i in range(3): spike(g, sh + A([0.1 * x + 0.1 * i * x, 0.4, 0.25 - i * 0.25]), (0.5 * x, 1, 0.3 - i * 0.3), 0.55 + 0.2 * (i == 1), 0.14, mat='obs', k=0.03)
        rock(lerp(sh, el, 0.6), (0.27, 0.36, 0.27), frame(d1))
        g.use(bone='fore' + s); core(el, wr, 0.17)
        rock(lerp(el, wr, 0.5), (0.36, 0.5, 0.36), frame(d2), mat='rock2' if x > 0 else 'rock')
        g.use(bone='hand' + s); rock(gr, (0.36, 0.36, 0.38), frame(d2), n=8)
        for i in range(3): rock(gr + d2 * 0.25 + A([0, 0, (i - 1) * 0.2]), 0.14, n=5)
        hp, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin')
        g.use(bone='thigh' + s); core(hp, kn, 0.17); rock(lerp(hp, kn, 0.5), (0.32, 0.42, 0.32), frame(unit(kn - hp)))
        g.use(bone='shin' + s); core(kn, an, 0.16); rock(lerp(kn, an, 0.5), (0.32, 0.42, 0.32), frame(unit(kn - an)))
        rock(kn + A([0, 0, 0.2]), 0.2)
        g.use(bone='foot' + s); rock(an + A([0, -0.02, 0.12]), (0.36, 0.2, 0.48))
    g.plane((0, 0, 0), (0, -1, 0))
    return g, B.skel


if __name__ == '__main__':
    for n in sys.argv[1:]:
        g, S = globals()[n](); lo, hi = g.bounds(); c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2
        g.sheet(f'{WORK}/{n}.png', c, r * 2.9, views=((30, 12), (90, 8), (200, 20)), size=520)
