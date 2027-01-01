"""The orc gladiator: skeleton, body sculpt, gear."""
import sys, math, numpy as np
from sculpt import *

# name, parent, head position (left side = +x)
SKEL = [
    ('root', None, (0, 0, 0)),
    ('hips', 'root', (0, 1.08, 0)),
    ('spine', 'hips', (0, 1.24, 0.0)),
    ('chest', 'spine', (0, 1.46, 0.02)),
    ('neck', 'chest', (0, 1.80, 0.08)),
    ('head', 'neck', (0, 1.92, 0.19)),
    ('jaw', 'head', (0, 1.91, 0.26)),
    ('hair1', 'head', (0, 2.17, 0.16)),
    ('hair2', 'hair1', (0, 2.14, -0.06)),
    ('cloth1', 'hips', (0, 1.08, 0.22)),
    ('cloth2', 'cloth1', (0, 0.82, 0.25)),
    ('cape1', 'hips', (0, 1.08, -0.20)),
    ('cape2', 'cape1', (0, 0.82, -0.24)),
]
for s, x in (('L', 1), ('R', -1)):
    SKEL += [
        ('clav' + s, 'chest', (0.12 * x, 1.74, 0.04)),
        ('arm' + s, 'clav' + s, (0.40 * x, 1.72, 0.0)),
        ('fore' + s, 'arm' + s, (0.68 * x, 1.46, -0.02)),
        ('hand' + s, 'fore' + s, (0.90 * x, 1.22, 0.06)),
        ('grip' + s, 'hand' + s, (0.975 * x, 1.10, 0.10)),
        ('thigh' + s, 'hips', (0.18 * x, 1.04, 0.0)),
        ('shin' + s, 'thigh' + s, (0.23 * x, 0.58, 0.06)),
        ('foot' + s, 'shin' + s, (0.25 * x, 0.13, -0.02)),
        ('toe' + s, 'foot' + s, (0.26 * x, 0.04, 0.17)),
    ]
BONES = [b[0] for b in SKEL]
J = {b[0]: A(b[2]) for b in SKEL}


def mats(sc, skin=('#5b6e3a', '#6e6c40')):
    sc.material('skin', 'skin', skin[0], skin[1], rough=0.55, scale=220, bump=0.3, skin=1, wear=0.6)
    sc.material('skin2', 'skin', '#6a6a38', '#7a6440', rough=0.5, scale=220, bump=0.3, skin=1)
    sc.material('lip', 'skin', '#4c4a2c', '#54462e', rough=0.42, scale=300, bump=0.2, skin=1)
    sc.material('mouth', 'flat', '#2a0e0c', '#3a1410', rough=0.4)
    sc.material('tusk', 'bone', '#d8c8a0', '#7a5a34', rough=0.35, scale=200, bump=0.2, wear=0.35)
    sc.material('eye', 'glow', '#ffb030', '#ff7010', rough=0.2, scale=200, bump=0, emit=0.8)
    sc.material('brow', 'hair', '#1c1612', '#3a2e26', rough=0.7, scale=500, bump=0.5)
    sc.material('paint', 'skin', '#7a1c14', '#5a1a12', rough=0.6, scale=260, bump=0.3, skin=1)
    sc.material('scar', 'skin', '#9a8a6a', '#8a7a5a', rough=0.5, scale=260, bump=0.3, skin=1)
    sc.material('nail', 'bone', '#6a5a40', '#3a2e20', rough=0.4, scale=200, bump=0.2)
    sc.material('dark', 'skin', '#3c4426', '#4a4028', rough=0.55, scale=220, bump=0.3, skin=1)
    sc.material('pants', 'cloth', '#4a3828', '#2e241c', rough=0.9, scale=160, bump=0.5, wear=0.8)
    sc.material('wrap', 'cloth', '#8a7a60', '#5a4a38', rough=0.95, scale=200, bump=0.5, wear=0.8)
    sc.material('leather', 'leather', '#4e3020', '#33201a', rough=0.6, scale=180, bump=0.35, wear=0.8)
    sc.material('leather2', 'leather', '#2c2420', '#1e1a18', rough=0.55, scale=180, bump=0.35, wear=0.8)
    sc.material('tan', 'leather', '#7a5434', '#5a3a24', rough=0.6, scale=180, bump=0.35, wear=0.8)
    sc.material('iron', 'metal', '#6e6a66', '#3a2418', rough=0.42, metal=1, scale=90, bump=0.3, wear=0.6)
    sc.material('steel', 'metal', '#a8acb0', '#4a4038', rough=0.3, metal=1, scale=90, bump=0.2, wear=0.3)
    sc.material('blackiron', 'metal', '#3c3a3c', '#2a1a14', rough=0.4, metal=1, scale=90, bump=0.3, wear=0.5)
    sc.material('bronze', 'metal', '#b07a40', '#3a4a38', rough=0.35, metal=1, scale=90, bump=0.25, wear=0.4)
    sc.material('gold', 'metal', '#e0aa48', '#6a4020', rough=0.28, metal=1, scale=90, bump=0.2, wear=0.3)
    sc.material('cloth', 'cloth', '#8a8078', '#5a5048', rough=0.92, scale=160, bump=0.5, wear=0.6, skin=-1)
    sc.material('redcloth', 'cloth', '#7a1e16', '#4a1410', rough=0.92, scale=160, bump=0.5, wear=0.7)
    sc.material('fur', 'fur', '#4a3c30', '#8a7860', rough=0.85, scale=160, bump=0.8)
    sc.material('furw', 'fur', '#6a6660', '#b8b0a0', rough=0.85, scale=160, bump=0.8)
    sc.material('hair', 'hair', '#141010', '#3a2c24', rough=0.55, scale=260, bump=0.7)
    sc.material('hairr', 'hair', '#5a1a10', '#b0441c', rough=0.55, scale=260, bump=0.7)
    sc.material('hairw', 'hair', '#8a8478', '#d0c8b8', rough=0.6, scale=260, bump=0.7)
    sc.material('bone', 'bone', '#cfc0a0', '#6a5034', rough=0.5, scale=120, bump=0.3, wear=0.6)
    sc.material('wood', 'wood', '#6a4428', '#3a2414', rough=0.7, scale=60, bump=0.4)
    sc.material('rope', 'rope', '#9a8460', '#5a4a34', rough=0.9, scale=60, bump=0.6)
    sc.material('mail', 'mail', '#8a8a8a', '#1a1a1a', rough=0.4, metal=1, scale=70, bump=0.8)
    sc.material('rune', 'glow', '#ff8a30', '#ffd080', rough=0.3, scale=60, bump=0, emit=1)
    sc.material('spirit', 'glow', '#40c8ff', '#c0f0ff', rough=0.3, scale=60, bump=0, emit=1)
    sc.material('venom', 'glow', '#70ff40', '#d0ffa0', rough=0.3, scale=60, bump=0, emit=0.8)
    sc.material('feather', 'hair', '#a03020', '#e0a040', rough=0.7, scale=300, bump=0.5)


def mx(p, x): return (p[0] * x, p[1], p[2])


HEAD = (0, 1.975, 0.235)
HS = 1.25


def head(sc):
    """Head in local coords: origin near skull centre, +z forward."""
    with sc.at(HEAD, s=HS):
        sc.use('skin', 'head', k=0.03)
        sc.ell((0, 0.03, -0.03), (0.122, 0.112, 0.14))             # cranium
        sc.ell((0, -0.035, 0.05), (0.118, 0.10, 0.115))            # face mass
        sc.ell((0, 0.075, 0.05), (0.09, 0.055, 0.085), R=(25, 0, 0))
        sc.ell((0, 0.125, -0.03), (0.035, 0.025, 0.09), k=0.05)
        for x in (1, -1):
            m = lambda a, b, c: (a * x, b, c)
            sc.cone(m(0.016, 0.040, 0.152), m(0.070, 0.052, 0.138), 0.025, 0.028, k=0.02)
            sc.cone(m(0.070, 0.052, 0.138), m(0.112, 0.042, 0.075), 0.028, 0.02, k=0.02)
            sc.cone(m(0.066, -0.02, 0.134), m(0.122, -0.008, 0.065), 0.026, 0.026, k=0.025)
            sc.ell(m(0.085, -0.07, 0.09), (0.042, 0.052, 0.058), k=0.03)
            sc.ell(m(0.13, 0.065, 0.06), (0.02, 0.03, 0.04), op='sub', k=0.03)
            sc.cone(m(0.115, 0.0, -0.01), m(0.20, 0.06, -0.085), 0.036, 0.006, sq=(1, 0.38), hint=(0.6 * x, 0, 0.8), k=0.015)
            sc.cone(m(0.14, 0.008, -0.008), m(0.185, 0.045, -0.058), 0.018, 0.004, sq=(1, 0.5), hint=(0.6 * x, 0, 0.8), op='sub', k=0.008)
        sc.ell((0, 0.045, 0.150), (0.025, 0.022, 0.02), k=0.015)   # glabella
        # broad flat nose
        sc.cone((0, 0.025, 0.150), (0, -0.02, 0.176), 0.022, 0.028, sq=(1.2, 0.9), k=0.015)
        sc.ell((0, -0.028, 0.178), (0.034, 0.022, 0.024), k=0.012)
        for x in (1, -1):
            sc.ell((0.036 * x, -0.036, 0.162), (0.023, 0.019, 0.022), k=0.01)
            sc.ell((0.019 * x, -0.048, 0.178), (0.011, 0.008, 0.012), op='sub', k=0.005, mat='mouth')
            sc.ell((0.052 * x, 0.012, 0.152), (0.029, 0.016, 0.03), R=(0, 15 * x, 8 * x), op='sub', k=0.012)
            sc.cone((0.010 * x, 0.04, 0.176), (0.016 * x, 0.07, 0.168), 0.003, 0.002, op='sub', k=0.008)
        for i in range(2):
            y = 0.086 + i * 0.015; z = 0.150 - i * 0.014
            sc.tube([(-0.05, y - 0.006, z - 0.022), (0, y, z), (0.05, y - 0.006, z - 0.022)], 0.0025, n=3, op='sub', k=0.007)
        sc.ell((0, -0.08, 0.122), (0.082, 0.042, 0.062), k=0.025)
        sc.use(bone='jaw')
        for x in (1, -1):
            m = lambda a, b, c: (a * x, b, c)
            sc.cone(m(0.105, -0.06, 0.01), m(0.112, -0.135, 0.055), 0.036, 0.043, k=0.03)
            sc.cone(m(0.112, -0.135, 0.055), m(0.048, -0.158, 0.155), 0.043, 0.04, k=0.03)
        sc.ell((0, -0.155, 0.158), (0.075, 0.042, 0.048), k=0.03)
        sc.ell((0, -0.125, 0.135), (0.10, 0.04, 0.072), k=0.025)
        sc.ell((0, -0.145, 0.07), (0.095, 0.05, 0.09), k=0.03)
        sc.ell((0, -0.15, 0.0), (0.09, 0.06, 0.08), k=0.04)
        with sc.group('sub', k=0.006, mat='mouth'):
            sc.tube([(-0.07, -0.113, 0.152), (-0.045, -0.104, 0.184), (0, -0.101, 0.196), (0.045, -0.104, 0.184), (0.07, -0.113, 0.152)], [0.004, 0.008, 0.009, 0.008, 0.004], n=3)
            sc.ell((0, -0.106, 0.155), (0.06, 0.009, 0.04))
        sc.tube([(-0.07, -0.122, 0.150), (-0.042, -0.117, 0.188), (0, -0.116, 0.199), (0.042, -0.117, 0.188), (0.07, -0.122, 0.150)], [0.008, 0.012, 0.013, 0.012, 0.008], n=3, k=0.012, mat='lip', soft=0.012)
        sc.use(bone='head')
        sc.tube([(-0.07, -0.104, 0.148), (-0.042, -0.092, 0.176), (0, -0.089, 0.186), (0.042, -0.092, 0.176), (0.07, -0.104, 0.148)], [0.007, 0.01, 0.011, 0.01, 0.007], n=3, k=0.012, mat='lip', soft=0.012)
        for x in (1, -1):
            m = lambda a, b, c: (a * x, b, c)
            sc.tube([m(0.05, -0.04, 0.168), m(0.072, -0.07, 0.160), m(0.084, -0.105, 0.148)], 0.004, n=3, op='sub', k=0.012)
            sc.ell(m(0.052, 0.012, 0.14), (0.04, 0.026, 0.04), op='paint', mat='dark', soft=0.015)
            sc.ell(m(0.052, 0.012, 0.131), 0.0155, mat='eye', k=0.002, soft=0.001)
            sc.tube([m(0.03, 0.013, 0.144), m(0.052, 0.023, 0.146), m(0.074, 0.020, 0.130)], 0.0065, n=3, k=0.006)
            sc.tube([m(0.032, 0.006, 0.142), m(0.052, 0.002, 0.143), m(0.072, 0.011, 0.130)], 0.005, n=3, k=0.006)
            sc.cone(m(0.026, 0.056, 0.170), m(0.092, 0.068, 0.134), 0.008, 0.005, sq=(1, 0.7), k=0.008, mat='brow', soft=0.004)
        sc.use('tusk', 'jaw')
        for i in (-3, -2, -1, 1, 2, 3):
            xx = (abs(i) - 0.5) * 0.015 * (1 if i > 0 else -1)
            zz = 0.190 - (abs(xx) ** 2) * 9
            sc.cone((xx, -0.114, zz), (xx, -0.097 - (abs(i) % 2) * 0.003, zz + 0.002), 0.0065, 0.003, k=0.002, soft=0.001)
        for x in (1, -1):
            m = lambda a, b, c: (a * x, b, c)
            sc.ell(m(0.06, -0.126, 0.174), (0.027, 0.022, 0.027), k=0.014, mat='skin')
            sc.tube([m(0.06, -0.132, 0.176), m(0.071, -0.098, 0.196), m(0.077, -0.064, 0.202), m(0.072, -0.036, 0.196)], [0.02, 0.017, 0.011, 0.003], n=4, k=0.003, soft=0.002)
        sc.use('skin', 'head')


def body(sc):
    sc.use('skin', 'hips', k=0.07)
    sc.ell((0, 1.08, 0.0), (0.26, 0.18, 0.19))
    for x in (1, -1):
        sc.ell((0.12 * x, 1.02, -0.10), (0.14, 0.15, 0.13))
    sc.use(bone='spine')
    sc.ell((0, 1.30, 0.02), (0.26, 0.2, 0.20))
    sc.ell((0, 1.27, 0.07), (0.21, 0.17, 0.16))
    for x in (1, -1):
        sc.ell((0.19 * x, 1.25, 0.02), (0.10, 0.14, 0.15), R=(0, 0, -10 * x))
    sc.use(bone='chest')
    sc.ell((0, 1.56, 0.02), (0.35, 0.25, 0.25))
    sc.ell((0, 1.72, -0.05), (0.32, 0.18, 0.22))
    for x in (1, -1):
        m = lambda a, b, c: (a * x, b, c)
        sc.cone(m(0.20, 1.30, -0.04), m(0.33, 1.60, -0.06), 0.09, 0.13, sq=(1, 1.15))
        sc.ell(m(0.165, 1.60, 0.185), (0.175, 0.125, 0.105), R=(-12, 14 * x, 10 * x), k=0.04)
        sc.cone(m(0.06, 1.90, -0.01), m(0.36, 1.79, -0.02), 0.13, 0.09, k=0.07)
        sc.ell(m(0.18, 1.63, -0.17), (0.14, 0.16, 0.09), k=0.06)
        sc.cone(m(0.065, 1.15, -0.16), m(0.075, 1.6, -0.21), 0.055, 0.065, k=0.06)
    sc.ell((0, 1.86, -0.04), (0.2, 0.14, 0.18))
    sc.use(bone='spine')
    for i, y in enumerate((1.425, 1.335, 1.245)):
        for x in (1, -1):
            sc.ell((0.068 * x, y, 0.222 + (0.018 if i == 0 else 0.004 if i == 1 else -0.004)), (0.064, 0.048, 0.026), R=(0, 10 * x, 0), k=0.035, bone='chest' if i == 0 else 'spine')
    sc.use(bone='chest')
    sc.cone((0, 1.2, -0.215), (0, 1.75, -0.275), 0.015, 0.02, op='sub', k=0.05)
    sc.cone((0, 1.52, 0.29), (0, 1.68, 0.27), 0.012, 0.012, op='sub', k=0.035)
    sc.use(bone='neck')
    sc.cone((0, 1.78, 0.06), (0, 1.95, 0.19), 0.18, 0.14, k=0.06)
    sc.ell((0, 1.80, 0.17), (0.13, 0.08, 0.10), k=0.05)
    for x in (1, -1):
        sc.cone((0.12 * x, 1.95, 0.19), (0.05 * x, 1.76, 0.22), 0.04, 0.035, k=0.04)
    head(sc)
    for s, x in (('L', 1), ('R', -1)):
        arm(sc, s, x); leg(sc, s, x)


def arm(sc, s, x):
    sh, el, wr = J['arm' + s], J['fore' + s], J['hand' + s]
    d = (el - sh) / np.linalg.norm(el - sh)
    up = A([0.68 * x, 0.73, 0]); up /= np.linalg.norm(up)
    fw = A([0, 0, 1.])
    sc.use('skin', 'arm' + s, k=0.05)
    R = frame(d)
    sc.ell(sh + d * 0.06 + up * 0.02, (0.165, 0.19, 0.175), R=R)
    sc.ell(sh + d * 0.09 + fw * 0.08, (0.11, 0.15, 0.11), R=R, k=0.035)
    sc.ell(sh + d * 0.09 - fw * 0.08, (0.11, 0.15, 0.11), R=R, k=0.035)
    sc.cone(sh, el, 0.13, 0.10)
    sc.cone(sh + d * 0.12 + fw * 0.06 - up * 0.02, el - d * 0.05 + fw * 0.05, 0.08, 0.055, bulge=0.04, k=0.035)
    sc.cone(sh + d * 0.08 - fw * 0.07, el - d * 0.04 - fw * 0.06, 0.09, 0.055, bulge=0.035, k=0.035)
    d2 = (wr - el) / np.linalg.norm(wr - el)
    sc.use(bone='fore' + s)
    sc.ell(el - fw * 0.03, 0.095, k=0.03)
    sc.cone(el, wr, 0.115, 0.09, bulge=0.035, at=0.6)
    sc.cone(el - d2 * 0.04 + up * 0.05 + fw * 0.03, wr - d2 * 0.06 + fw * 0.02 + up * 0.02, 0.08, 0.05, bulge=0.04, at=0.6, k=0.035)
    sc.cone(el - up * 0.05, wr - d2 * 0.05 - up * 0.03, 0.08, 0.05, bulge=0.035, at=0.7, k=0.035)
    hand(sc, s, x)


def hand_frame(s):
    wr, gr = J['hand' + s], J['grip' + s]
    d = gr - wr; d = d / np.linalg.norm(d)
    return frame(d, (0, 0, 1))


def hand(sc, s, x):
    gr = J['grip' + s]
    o = -x
    sc.use('skin', 'hand' + s, k=0.02)
    with sc.at(gr, hand_frame(s), s=1.3):
        sc.ell((0.035 * o, -0.06, 0), (0.045, 0.085, 0.075), k=0.03)
        sc.ell((0.0, -0.10, 0), (0.06, 0.05, 0.065), k=0.03)
        sc.ell((0.0, -0.01, 0), (0.04, 0.055, 0.06), k=0.02)
        for i in range(4):
            z = 0.052 - i * 0.035; r = 0.021 - (0.003 if i == 3 else 0)
            sc.tube([(0.05 * o, -0.02, z), (0.045 * o, 0.035, z), (0.0, 0.055, z), (-0.04 * o, 0.03, z), (-0.042 * o, -0.005, z)], [r * 1.1, r, r, r * 0.95, r * 0.85], n=2, k=0.006)
            sc.ell((0.058 * o, 0.012, z), 0.02, k=0.012)
        sc.tube([(-0.01 * o, -0.09, 0.06), (-0.04 * o, -0.05, 0.085), (-0.05 * o, -0.0, 0.07), (-0.045 * o, 0.02, 0.04)], [0.032, 0.027, 0.023, 0.019], n=3, k=0.01)
        sc.ell((0.06 * o, 0.01, 0), (0.03, 0.04, 0.09), op='paint', mat='skin2', soft=0.03)


def leg(sc, s, x):
    hp, kn, an, to = J['thigh' + s], J['shin' + s], J['foot' + s], J['toe' + s]
    sc.use('skin', 'thigh' + s, k=0.05)
    sc.cone(hp + A([0, 0.02, 0]), kn, 0.165, 0.115, bulge=0.025, at=0.7)
    sc.cone(hp + A([0.03 * x, -0.05, 0.08]), kn + A([0, 0.07, 0.07]), 0.10, 0.065, bulge=0.035, k=0.04)
    sc.ell(kn + A([-0.065 * x, 0.13, 0.03]), (0.075, 0.11, 0.09), k=0.04)
    sc.cone(hp + A([0, -0.08, -0.09]), kn + A([0, 0.08, -0.07]), 0.10, 0.065, bulge=0.025, k=0.04)
    sc.use(bone='shin' + s)
    sc.ell(kn + A([0, 0, 0.08]), (0.065, 0.07, 0.055), k=0.03)
    sc.cone(kn, an, 0.11, 0.08)
    sc.cone(kn + A([0, -0.06, -0.07]), an + A([0, 0.14, -0.05]), 0.09, 0.05, bulge=0.04, at=0.6, k=0.04)
    sc.use(bone='foot' + s)
    sc.ell(an, 0.085, k=0.03)
    sc.cone(an + A([0, -0.06, -0.07]), to + A([0, 0.015, -0.02]), 0.075, 0.068, sq=(1.35, 0.8), hint=(0, 1, 0), k=0.03)
    sc.use(bone='toe' + s)
    for i in range(4):
        ox = (-0.06 + i * 0.04) * x
        sc.cone(to + A([ox, 0.0, 0.0]), to + A([ox * 1.15, -0.012, 0.10 - i * 0.015]), 0.03 - i * 0.003, 0.024 - i * 0.002, k=0.01)


def clothes(sc, src):
    legs = ['hips', 'thighL', 'thighR', 'shinL', 'shinR']
    with sc.layer(src, legs + ['spine'], grow=0.014, mat='pants', k=0.01, noise=0.006, freq=45, nk=3):
        sc.box((0, 0.78, 0), (0.6, 0.40, 0.5), op='int', k=0.01)
    for s, x in (('L', 1), ('R', -1)):
        kn, an, to = J['shin' + s], J['foot' + s], J['toe' + s]
        with sc.layer(src, ['shin' + s, 'foot' + s, 'toe' + s], grow=0.016, mat='leather', k=0.008):
            sc.box((0.25 * x, 0.2, 0.05), (0.3, 0.26, 0.5), op='int', k=0.01)
        sc.use('leather', 'toe' + s, k=0.03)
        sc.ell(to + A([0, 0.012, 0.03]), (0.105, 0.06, 0.11))
        sc.box((0.25 * x, 0.0, 0.05), (0.2, 0.03, 0.4), op='paint', mat='leather2', soft=0.005)
        sc.use('leather2', 'shin' + s, k=0.006)
        for i, y in enumerate((0.2, 0.29, 0.38)):
            c = an + (kn - an) * ((y - an[1]) / (kn[1] - an[1]))
            with sc.layer(src, ['shin' + s], grow=0.026, mat='leather2' if i != 1 else 'wrap', k=0.004):
                sc.box(c, (0.25, 0.022, 0.25), R=(8 * (1 if i % 2 else -1), 0, 6), op='int', k=0.004)
        with sc.layer(src, ['shin' + s, 'thigh' + s], grow=0.035, mat='fur', k=0.01):
            sc.box(kn + A([0, -0.13, 0]), (0.25, 0.04, 0.25), op='int', k=0.02)
    # belt
    with sc.layer(src, ['hips', 'spine', 'thighL', 'thighR'], grow=0.035, mat='leather', k=0.006, bone='hips'):
        sc.box((0, 1.15, 0), (0.6, 0.065, 0.6), R=(6, 0, 0), op='int', k=0.006)
    sc.bind()
    f = sc.surf((0, 1.125, 0.8), (0, 0, -1))
    studs = []
    for i in range(14):
        a = math.radians(i * 360 / 14 + 13)
        d = A([math.sin(a), 0, math.cos(a)])
        y = 1.15 - 0.105 * d[2] * 0.25
        studs.append(sc.surf(A([0, y, 0]) + d * 0.8, -d))
    sc.use('iron', 'hips', k=0.005)
    sc.cyl(f - A([0, 0, 0.03]), f + A([0, 0, 0.025]), 0.09, 0.08, rnd=0.012)
    sc.use('bronze')
    sc.torus(f + A([0, 0, 0.025]), 0.072, 0.012, R=(90, 0, 0))
    sc.ell(f + A([0, 0.005, 0.03]), (0.036, 0.042, 0.02), mat='bone')
    for x in (1, -1):
        sc.ell(f + A([0.014 * x, 0.012, 0.048]), 0.009, op='sub', mat='mouth', k=0.003)
        sc.cone(f + A([0.02 * x, -0.03, 0.035]), f + A([0.034 * x, 0.0, 0.045]), 0.009, 0.003, mat='bone', k=0.003)
    for p in studs: sc.ell(p, 0.017, mat='iron', k=0.004)


def make_body(dressed=True):
    src = Sculpt(bones=BONES); mats(src); body(src)
    sc = src.sub(); sc.include(src)
    # war paint and scars
    with sc.at(HEAD, s=HS):
        for x in (1, -1):
            for i in range(2):
                sc.cone((0.07 * x + i * 0.022 * x, -0.03, 0.15), (0.075 * x + i * 0.022 * x, -0.085, 0.15), 0.007, 0.004, op='paint', mat='paint', soft=0.003)
        sc.cone((0, -0.135, 0.21), (0, -0.2, 0.19), 0.012, 0.012, op='paint', mat='paint', soft=0.004)
    sc.tube([(-0.25, 1.72, 0.25), (-0.15, 1.62, 0.29), (-0.05, 1.55, 0.28)], 0.008, op='paint', mat='scar', soft=0.004)
    sc.tube([(0.1, 1.45, 0.26), (0.16, 1.36, 0.24)], 0.007, op='paint', mat='scar', soft=0.004)
    for i in range(3):  # arm bands tattoo
        c = J['armR'] + (J['foreR'] - J['armR']) * (0.55 + i * 0.12)
        sc.box(c, (0.25, 0.014, 0.25), R=frame(J['foreR'] - J['armR']), op='paint', mat='dark', soft=0.004)
    if dressed: clothes(sc, src)
    sc.plane((0, 0.0, 0), (0, -1, 0), k=0.005)
    sc.src = src
    return sc


if __name__ == '__main__':
    sc = make_body()
    out = sys.argv[1] if len(sys.argv) > 1 else WORK
    sc.sheet(out + '/orc.png', (0, 1.1, 0.05), 4.2, size=512)
