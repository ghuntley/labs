# The things that live in the dark, sculpted and bound to the shared rigs.
#   python creatures.py [names...]     needs numpy scipy scikit-image fast-simplification
# Humanoids share the 26-bone rig, so motion capture drives them. Beasts use an
# extended four-legged rig animated in js/gfx/figure.js.
import sys, os
import numpy as np
from pack import Pack, read, skin_verts, OUT
from sculpt import Sculpt, A, unit, fbm, noise, smooth_w

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')] + [b + s for s in 'LR' for b in ('th', 'sh', 'ft', 'toe')]
B = {b: i for i, b in enumerate(BONES)}
BONE, GLOW = 0.5, 1.0
SIDES = (('L', 1), ('R', -1))
REG = {}


def creature(name, cell=0.012, tris=9000, **meta):
    def deco(fn): REG[name] = (fn, cell, tris, meta); return fn
    return deco


def human(arm=1.0, leg=1.0, torso=1.0, neck=1.0, wide=1.0, hand=1.0, hipw=1.0, k=0.04):
    J = np.array(read(f'{OUT}/c/navy.bin')[0]['J']).reshape(-1, 3).copy()
    y0 = J[0, 1]; lift = (y0 - 0.1) * (leg - 1)
    O = J.copy()
    for i in range(18):
        O[i, 1] = y0 + lift + (J[i, 1] - y0) * torso
    O[5] = O[4] + (J[5] - J[4]) * neck
    for s, g in SIDES:
        c, u, f, h, f1, f2 = [B[n + s] for n in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')]
        O[u, 0] = J[u, 0] * wide; O[c, 0] = J[c, 0] * wide
        O[f] = O[u] + (J[f] - J[u]) * arm; O[h] = O[f] + (J[h] - J[f]) * arm
        O[f1] = O[h] + (J[f1] - J[h]) * hand; O[f2] = O[f1] + (J[f2] - J[f1]) * hand
        t, kn, ft, to = [B[n + s] for n in ('th', 'sh', 'ft', 'toe')]
        O[t] = [J[t, 0] * hipw, O[0, 1], 0]; O[ft] = [J[ft, 0] * hipw, J[ft, 1], J[ft, 2]]
        O[kn] = O[t] + (O[ft] - O[t]) * 0.5 + [0, 0, 0.015]; O[to] = O[ft] + (J[to] - J[ft]) * max(1, hipw * 0.8)
    return Sculpt(BONES, O, k)


# ---- shared anatomy
def torso(S, w=1.0, d=1.0, belly=1.0, chest=1.0):
    j = S.j
    S.ell(j('hips', (0, 0.02, 0)), (0.15 * w, 0.11, 0.1 * d), 'hips')
    S.ell(j('spine', (0, 0.06, 0.01)), (0.12 * w * belly, 0.14, 0.09 * d * belly), 'spine', k=0.06)
    S.ell(j('chest', (0, 0.08, 0)), (0.15 * w * chest, 0.15, 0.11 * d * chest), 'chest', k=0.06)
    S.ell(j('chest2', (0, 0.06, -0.01)), (0.17 * w * chest, 0.12, 0.11 * d * chest), 'chest2', k=0.06)
    for s, g in SIDES: S.cap(j('neck', (0, -0.04, -0.02)), j('ua' + s), 0.07 * d * chest, 0.055 * d * chest, 'clav' + s, k=0.05)


def limbs(S, a=1.0, l=1.0, knob=1.0, feet=True):
    j = S.j
    for s, g in SIDES:
        S.ell(j('ua' + s), 0.06 * a * knob, 'ua' + s)
        S.cap(j('ua' + s), j('fa' + s), 0.05 * a, 0.036 * a, 'ua' + s)
        S.ell(j('fa' + s), 0.038 * a * knob, 'fa' + s, k=0.02)
        S.cap(j('fa' + s), j('hand' + s), 0.04 * a, 0.026 * a, 'fa' + s)
        S.cap(j('th' + s), j('sh' + s), 0.085 * l, 0.05 * l, 'th' + s)
        S.ell(j('sh' + s, (0, 0, 0.01)), 0.052 * l * knob, 'sh' + s, k=0.02)
        S.cap(j('sh' + s), j('ft' + s), 0.052 * l, 0.032 * l, 'sh' + s)
        if feet:
            S.cap(j('ft' + s, (0, -0.04, -0.03)), j('toe' + s, (0, 0.03, 0.03)), 0.045 * l, 0.035 * l, 'ft' + s, k=0.03)


def claws(S, n=4, L=0.16, r=0.012, curl=0.05, mat=BONE, spread=0.03, palm=1.0):
    for s, g in SIDES:
        h, f1 = S.j('hand' + s), S.j('fing' + s)
        S.ell((h + f1) / 2, (np.linalg.norm(f1 - h) * 0.65, 0.022 * palm, spread * n * 0.55), 'hand' + s, k=0.02)
        for i in range(n):
            z = (i - (n - 1) / 2) * spread; ll = L * (1 - abs(i - (n - 1) / 2) * 0.12)
            a = f1 + [0, 0, z]; m = a + [g * ll * 0.5, -curl * 0.2, z * 0.4]; e = a + [g * ll, -curl, z * 0.8]
            S.cap(a, m, r * 1.2, r, 'fing' + s, k=0.008)
            S.cap(m, e, r, r * 0.3, 'fing2' + s, k=0.006, mat=mat)
        S.cap(h + [g * 0.03, -0.01, spread * 1.5], h + [g * 0.09, -0.04, spread * 3.2], r * 1.3, r * 0.5, 'hand' + s, k=0.01)


def ribs(S, n=5, w=0.15, d=0.115, r=0.012, y=0.0):
    c = S.j('chest', (0, 0.02 + y, 0))
    for i in range(n):
        yy = c[1] + i * 0.045; ww = w * (0.85 + 0.15 * np.sin(i / n * 3)); b = 'chest' if i < n / 2 else 'chest2'
        for g in (1, -1):
            S.curve([(g * 0.02, yy + 0.03, -d), (g * ww * 1.5, yy, 0), (g * 0.03, yy - 0.04, d * 1.02)], r, r * 0.8, n=5, bone=b, k=0.01)


def vertebrae(S, d=0.11, n=9, spike=0.05, r=0.02, mat=BONE):
    y0, y1 = S.j('spine')[1] - 0.05, S.j('neck')[1]
    for i in range(n):
        t = i / (n - 1); y = y0 + (y1 - y0) * t
        b = 'spine' if y < S.j('chest')[1] else 'chest' if y < S.j('chest2')[1] else 'chest2'
        z = -d * (0.8 + 0.3 * np.sin(t * 3)); L = spike * (0.5 + np.sin(t * 3.14) * 0.8)
        S.cap((0, y, z + 0.03), (0, y + L * 0.4, z - L), r, r * 0.25, b, k=0.012, mat=mat)


def tatters(S, top, n, r0, r1, L, bone='hips', w=0.05, seed=1, arc=(0, 6.283), flat=0.35):
    R = np.random.default_rng(seed)
    for i in range(n):
        a = arc[0] + (arc[1] - arc[0]) * (i + R.random() * 0.5) / n; c, s = np.cos(a), np.sin(a)
        ll = L * (0.6 + 0.5 * R.random()); p = A(top) + [c * r0, 0, s * r0 * 0.75]
        q = A(top) + [c * r1, -ll, s * r1 * 0.8]; m = (p + q) / 2 + [c * 0.04, 0, s * 0.04]
        S.curve([p, m, q], w, w * 0.15, n=4, bone=bone, k=0.02, flat=((c, 0, s), flat))


def skull(S, c, sc=1.0, long=1.0, jaw=True, sockets=True):
    c = A(c); o = lambda x, y, z: c + A(x, y, z) * sc
    S.ell(o(0, 0.03, -0.01), A(0.085, 0.1 * long, 0.105) * sc, 'head', k=0.03)
    S.ell(o(0, -0.04, 0.05), A(0.065, 0.07 * long, 0.07) * sc, 'head', k=0.03)
    if jaw: S.ell(o(0, -0.1 * long, 0.05), A(0.05, 0.035, 0.06) * sc, 'head', k=0.02)
    if sockets:
        for g in (1, -1):
            S.ell(o(g * 0.036, 0.0, 0.1), A(0.026, 0.024, 0.04) * sc, 'head', k=0.01, op='sub')
            S.eye(o(g * 0.036, 0.0, 0.085), 0.016 * sc)
        S.ell(o(0, -0.085 * long, 0.11), A(0.03, 0.022 * long, 0.05) * sc, 'head', k=0.01, op='sub')


# ---------------------------------------------------------------- humanoids
@creature('shade', 0.011, 8000, hide=[0.05, 0.05, 0.06], smoke=0.8)
def shade():
    S = human(arm=1.25, leg=1.1, torso=1.05, neck=1.6, wide=0.95, hand=1.2)
    torso(S, 0.9, 0.85, 0.7); limbs(S, 0.75, 0.75, 1.25); ribs(S, 5, 0.135, 0.1, 0.013); vertebrae(S, 0.1, 8, 0.04)
    S.cap(S.j('neck', (0, -0.05, 0)), S.j('head'), 0.04, 0.032, 'neck')
    skull(S, S.j('head', (0, 0.09, 0.02)), 1.05, 1.3)
    claws(S, 4, 0.2, 0.011, 0.06)
    tatters(S, S.j('chest2', (0, 0.14, -0.02)), 12, 0.17, 0.3, 0.75, 'chest2', 0.07, 3, (3.3, 6.1))
    tatters(S, S.j('hips', (0, 0.08, 0)), 10, 0.14, 0.22, 0.6, 'hips', 0.06, 5)
    S.rough = (0.004, 8)
    return S


@creature('echo', 0.012, 7000, hide=[0.07, 0.09, 0.1], smoke=1.0)
def echo():
    S = human(arm=1.3, leg=1.0, torso=1.1, neck=1.3, wide=0.9, hand=1.3)
    torso(S, 0.85, 0.85, 0.8)
    j = S.j
    for s, g in SIDES:
        S.cap(j('ua' + s), j('fa' + s), 0.05, 0.04, 'ua' + s); S.cap(j('fa' + s), j('hand' + s), 0.045, 0.03, 'fa' + s)
        for i in range(4):  # hanging sleeves
            p = j('ua' + s) + (j('hand' + s) - j('ua' + s)) * (0.3 + i * 0.18)
            S.curve([p, p + [0, -0.15, -0.03], p + [g * 0.03, -0.3 - 0.08 * (i % 2), -0.06]], 0.05, 0.008, n=4, bone=('ua' if i < 2 else 'fa') + s, k=0.02, flat=((0, 0, 1), 0.4))
    claws(S, 4, 0.22, 0.01, 0.03)
    S.cap(j('neck', (0, -0.05, 0)), j('head'), 0.04, 0.035, 'neck')
    h = j('head', (0, 0.1, 0.0))
    # a deep hood around an empty face
    S.ell(h + [0, 0.02, -0.03], (0.14, 0.19, 0.17), 'head', k=0.05); S.curve([h + [0, 0.1, -0.05], h + [0, 0.25, -0.15], h + [0, 0.22, -0.35]], 0.1, 0.015, bone='head')
    S.cap(h + [0, -0.1, -0.03], j('chest2', (0, 0.1, -0.02)), 0.12, 0.2, 'chest2', k=0.06)
    S.ell(h + [0, -0.01, 0.12], (0.085, 0.13, 0.14), 'head', k=0.02, op='sub')
    S.ell(h + [0, -0.01, 0.0], (0.06, 0.1, 0.04), 'head', k=0.005, mat=GLOW)
    for g in (1, -1): S.eye(h + [g * 0.03, 0.02, 0.05], 0.014)
    # the body trails away into nothing
    top = j('hips', (0, 0.1, 0))
    S.cap(top, top + [0, -0.75, -0.15], 0.15, 0.03, 'hips', k=0.06)
    tatters(S, top, 14, 0.15, 0.32, 1.0, 'hips', 0.08, 11, flat=0.4)
    S.rough = (0.006, 6)
    return S


@creature('keeper', 0.014, 10000, hide=[0.09, 0.085, 0.08], smoke=0.2, stone=1)
def keeper():
    S = human(arm=1.2, leg=0.85, torso=1.1, neck=0.8, wide=1.6, hand=1.5, hipw=1.5, k=0.05)
    j = S.j; R = np.random.default_rng(4)
    torso(S, 1.6, 1.6, 1.05, 1.15); limbs(S, 2.1, 1.7, 1.1)
    S.ell(j('chest2', (0, 0.14, -0.08)), (0.3, 0.2, 0.22), 'chest2', k=0.08)
    # slabs of wall grown over the body
    for i in range(16):
        a = R.uniform(0, 6.28); y = R.uniform(j('spine')[1], j('neck')[1]); r = 0.24
        b = 'chest2' if y > j('chest2')[1] else 'chest' if y > j('chest')[1] else 'spine'
        S.box((np.cos(a) * r * 1.15, y, np.sin(a) * r * 0.8), (R.uniform(0.06, 0.12), R.uniform(0.05, 0.1), 0.05), b, k=0.015, rot=(R.uniform(-.3, .3), -a + 1.57, R.uniform(-.3, .3)), mat=BONE)
    for s, g in SIDES:
        S.box(j('ua' + s, (g * 0.03, 0.08, 0)), (0.15, 0.09, 0.16), 'ua' + s, k=0.02, rot=(0, 0, -g * 0.3), rnd=0.03, mat=BONE)
        S.box(j('ua' + s, (g * 0.08, 0.2, -0.02)), (0.07, 0.08, 0.1), 'ua' + s, k=0.02, rot=(0.2, 0.3, -g * 0.5), rnd=0.02, mat=BONE)
        m = (j('fa' + s) + j('hand' + s)) / 2
        S.box(m + [g * 0.04, 0, 0], (0.13, 0.11, 0.12), 'fa' + s, k=0.03, rnd=0.04, mat=BONE)
        S.box(j('hand' + s, (g * 0.1, -0.01, 0)), (0.11, 0.1, 0.12), 'hand' + s, k=0.03, rnd=0.05)
        for i in range(3): S.ell(j('hand' + s, (g * 0.2, 0.02, (i - 1) * 0.08)), 0.045, 'hand' + s, k=0.02, mat=BONE)
        S.box(j('sh' + s, (0, 0, 0.08)), (0.08, 0.09, 0.05), 'sh' + s, k=0.02, rnd=0.02, mat=BONE)
    h = j('head', (0, 0.1, 0.12))
    S.box(h, (0.11, 0.14, 0.12), 'head', k=0.03, rnd=0.04)
    for g in (1, -1): S.cap(h + [g * 0.09, 0.1, 0], h + [g * 0.2, 0.3, 0.04], 0.05, 0.015, 'head', k=0.02, mat=BONE)
    S.box(h + [0, 0.02, 0.13], (0.09, 0.02, 0.05), 'head', k=0.01, op='sub')
    S.box(h + [0, 0.02, 0.085], (0.08, 0.016, 0.01), 'head', k=0.004, mat=GLOW)
    S.box(j('chest', (0, 0.1, 0.2)), (0.025, 0.16, 0.08), 'chest', k=0.01, op='sub')
    S.box(j('chest', (0, 0.1, 0.13)), (0.02, 0.15, 0.02), 'chest', k=0.004, mat=GLOW)
    for g in (1, -1): S.eye(h + [g * 0.045, 0.02, 0.11], 0.02)
    S.rough = (0.012, 5)
    return S


@creature('lurker', 0.011, 9000, hide=[0.045, 0.04, 0.055], smoke=0.6)
def lurker():
    S = human(arm=1.6, leg=1.2, torso=1.15, neck=2.6, wide=1.05, hand=1.5)
    j = S.j
    torso(S, 0.85, 0.8, 0.55); limbs(S, 0.7, 0.7, 1.5); ribs(S, 6, 0.13, 0.095, 0.012); vertebrae(S, 0.09, 11, 0.11, 0.02)
    S.cap(j('neck', (0, -0.05, 0)), j('head'), 0.035, 0.028, 'neck')
    h = j('head', (0, 0.1, 0.03))
    # a long head split down the middle
    S.ell(h + [0, 0.05, -0.04], (0.075, 0.17, 0.1), 'head', k=0.03, rot=(-0.35, 0, 0))
    S.ell(h + [0, -0.06, 0.05], (0.055, 0.1, 0.07), 'head', k=0.03)
    S.box(h + [0, 0.0, 0.1], (0.012, 0.16, 0.08), 'head', k=0.01, op='sub')
    S.box(h + [0, -0.02, 0.035], (0.01, 0.12, 0.02), 'head', k=0.004, mat=GLOW)
    for i in range(7):
        for g in (1, -1): S.cap(h + [g * 0.022, -0.12 + i * 0.03, 0.1], h + [g * 0.004, -0.115 + i * 0.03, 0.115], 0.007, 0.003, 'head', k=0.003, mat=BONE)
    for g in (1, -1):
        S.eye(h + [g * 0.045, 0.06, 0.06], 0.013); S.eye(h + [g * 0.05, 0.11, 0.035], 0.01)
        S.curve([h + [g * 0.04, 0.15, -0.08], h + [g * 0.15, 0.3, -0.2], h + [g * 0.12, 0.42, -0.4]], 0.025, 0.005, bone='head', k=0.015, mat=BONE)
    for s, g in SIDES:
        S.curve([j('fa' + s), j('fa' + s, (-g * 0.05, 0, -0.12)), j('fa' + s, (-g * 0.15, 0.02, -0.22))], 0.025, 0.005, bone='fa' + s, k=0.015, mat=BONE)
        S.curve([j('clav' + s, (g * 0.06, 0.03, -0.03)), j('clav' + s, (g * 0.15, 0.25, -0.1)), j('clav' + s, (g * 0.3, 0.35, -0.2))], 0.03, 0.005, bone='clav' + s, k=0.015, mat=BONE)
    claws(S, 3, 0.36, 0.014, 0.1, spread=0.035)
    S.rough = (0.004, 9)
    return S


@creature('maw', 0.014, 9000, hide=[0.06, 0.07, 0.055], smoke=0.4)
def maw():
    S = human(arm=1.2, leg=0.75, torso=1.2, neck=0.6, wide=1.75, hand=1.3, hipw=1.7, k=0.06)
    j = S.j
    c = j('chest', (0, 0.05, 0))
    S.ell(j('hips', (0, 0.05, 0)), (0.3, 0.25, 0.26), 'hips')
    S.ell(c, (0.32, 0.42, 0.3), 'chest', k=0.1)
    S.ell(j('chest2', (0, 0.15, -0.05)), (0.3, 0.25, 0.26), 'chest2', k=0.1)
    limbs(S, 1.5, 1.6, 1.1)
    for s, g in SIDES: S.cap(j('chest2', (g * 0.15, 0.1, 0)), j('ua' + s), 0.12, 0.09, 'clav' + s)
    claws(S, 4, 0.14, 0.02, 0.05, palm=1.6)
    # no head: the whole trunk opens
    S.ell(c + [0, 0.05, 0.3], (0.13, 0.36, 0.3), 'chest', k=0.03, op='sub')
    S.ell(c + [0, 0.05, 0.06], (0.09, 0.28, 0.06), 'chest', k=0.01, mat=GLOW)
    for i in range(11):
        t = i / 10; y = c[1] - 0.26 + t * 0.62; w = 0.13 * np.sqrt(max(0.05, 1 - ((y - c[1] - 0.05) / 0.37) ** 2))
        for g in (1, -1):
            S.cap((g * (w + 0.03), y + g * 0.012, 0.24 - abs(t - 0.5) * 0.1), (g * (w - 0.05), y, 0.27 - abs(t - 0.5) * 0.1), 0.02, 0.004, 'chest', k=0.006, mat=BONE)
    for g in (1, -1): S.curve([(g * 0.02, c[1] + 0.42, 0.2), (g * 0.24, c[1] + 0.05, 0.36), (g * 0.02, c[1] - 0.32, 0.2)], 0.04, 0.04, n=8, bone='chest', k=0.03)
    R = np.random.default_rng(8)
    for i in range(9):
        a = R.uniform(3.4, 6.0); y = c[1] + R.uniform(-0.1, 0.45); p = A(np.cos(a) * 0.28, y, np.sin(a) * 0.22)
        S.curve([p, p + [np.cos(a) * 0.15, 0.15, -0.1], p + [np.cos(a) * 0.2, 0.3 + R.random() * 0.2, -0.25]], 0.04, 0.008, bone='chest2', k=0.03)
    for g in (1, -1):
        for i in range(3): S.eye(c + [g * (0.2 + i * 0.03), 0.32 - i * 0.09, 0.24], 0.018 - i * 0.003)
    S.rough = (0.012, 5)
    return S


def beast_head(S, h, sc=1.0, bone='head', jawb='head', snout=1.0, gape=0.5, crown=True):
    o = lambda x, y, z: A(h) + A(x, y, z * snout) * sc
    S.ell(o(0, 0.04, 0), A(0.13, 0.11, 0.15) * sc, bone, k=0.04)
    S.cap(o(0, 0.03, 0.08), o(0, 0.0, 0.32), 0.09 * sc, 0.05 * sc, bone, k=0.04, flat=((0, 1, 0), 0.7))
    for g in (1, -1): S.cap(o(g * 0.03, 0.1, 0.12), o(g * 0.12, 0.11, 0.02), 0.03 * sc, 0.035 * sc, bone, k=0.02)
    jw = o(0, -0.06 - gape * 0.3, 0.26)
    S.cap(o(0, -0.06, 0.02), jw, 0.075 * sc, 0.035 * sc, jawb, k=0.02, flat=((0, 1, 0), 0.6))
    S.ell(o(0, -0.07 - gape * 0.1, 0.17), A(0.06, 0.05 + gape * 0.08, 0.14) * sc, bone, k=0.01, op='sub')
    S.ell(o(0, -0.06 - gape * 0.06, 0.07), A(0.05, 0.05, 0.05) * sc, bone, k=0.01, mat=GLOW)
    for i in range(6):
        t = i / 5; z = 0.12 + t * 0.2; w = 0.065 - t * 0.03; L = 0.07 if i in (4, 5) else 0.04
        for g in (1, -1):
            S.cap(o(g * w, -0.02, z), o(g * w * 0.95, -0.02 - L, z + 0.01), 0.012 * sc, 0.003 * sc, bone, k=0.004, mat=BONE)
            q = o(0, -0.06, 0.02) * (1 - (t * 0.6 + 0.4)) + jw * (t * 0.6 + 0.4) + A(g * w * 0.85, 0.02, 0) * sc
            S.cap(q, q + A(0, L * 0.8, 0.01) * sc, 0.011 * sc, 0.003 * sc, jawb, k=0.004, mat=BONE)
    for g in (1, -1):
        S.eye(o(g * 0.085, 0.065, 0.12), 0.02 * sc)
        if crown: S.eye(o(g * 0.06, 0.1, 0.15), 0.012 * sc)


@creature('growl', 0.013, 14000, hide=[0.05, 0.045, 0.045], smoke=0.7)
def growl():
    S = human(arm=1.45, leg=0.95, torso=1.2, neck=1.4, wide=1.6, hand=1.5, hipw=1.3, k=0.05)
    j = S.j
    torso(S, 1.45, 1.4, 0.75, 1.2); limbs(S, 1.7, 1.4, 1.15)
    S.ell(j('chest2', (0, 0.16, -0.1)), (0.3, 0.2, 0.2), 'chest2', k=0.08)
    ribs(S, 6, 0.25, 0.19, 0.02, -0.05); vertebrae(S, 0.24, 11, 0.2, 0.035)
    for s, g in SIDES:
        S.ell(j('ua' + s, (0, 0.03, 0)), (0.14, 0.13, 0.13), 'ua' + s, k=0.06)
        S.ell((j('fa' + s) * 0.6 + j('hand' + s) * 0.4), (0.16, 0.085, 0.09), 'fa' + s, k=0.05)
        for i in range(3):
            p = j('fa' + s) + (j('hand' + s) - j('fa' + s)) * (0.1 + i * 0.25)
            S.curve([p + [0, 0, -0.05], p + [-g * 0.05, 0.02, -0.18], p + [-g * 0.14, 0.03, -0.26]], 0.03, 0.005, bone='fa' + s, k=0.015, mat=BONE)
        for i in range(3):
            p = j('ua' + s, (-g * 0.05 * i, 0.1, -0.05 - i * 0.05))
            S.curve([p, p + [g * 0.1, 0.2, -0.1], p + [g * (0.25 - i * 0.05), 0.32 - i * 0.04, -0.3]], 0.045, 0.006, bone='clav' + s, k=0.02, mat=BONE)
    claws(S, 4, 0.32, 0.024, 0.12, spread=0.045, palm=2)
    h = j('head', (0, 0.06, 0.14))
    S.cap(j('chest2', (0, 0.15, -0.02)), h, 0.13, 0.1, 'neck', k=0.06)
    beast_head(S, h, 1.35, gape=0.55)
    for g in (1, -1):  # a ragged crown
        S.curve([h + [g * 0.12, 0.14, -0.05], h + [g * 0.4, 0.3, -0.2], h + [g * 0.42, 0.6, 0.05]], 0.055, 0.008, n=8, bone='head', k=0.02, mat=BONE)
        S.curve([h + [g * 0.3, 0.3, -0.12], h + [g * 0.25, 0.45, -0.25], h + [g * 0.2, 0.55, -0.3]], 0.03, 0.006, bone='head', k=0.015, mat=BONE)
        S.curve([h + [g * 0.15, 0.02, -0.05], h + [g * 0.35, 0.0, -0.15], h + [g * 0.45, 0.12, -0.3]], 0.04, 0.006, bone='head', k=0.02, mat=BONE)
    tatters(S, j('chest2', (0, 0.25, -0.1)), 14, 0.25, 0.45, 0.7, 'chest2', 0.08, 21, (3.3, 6.1))
    S.rough = (0.007, 6)
    return S


@creature('minotaur', 0.012, 14000, hide=[0.11, 0.075, 0.06], smoke=0.15)
def minotaur():
    S = human(arm=1.12, leg=1.0, torso=1.12, neck=1.0, wide=1.5, hand=1.35, hipw=1.3, k=0.05)
    j = S.j
    torso(S, 1.45, 1.4, 0.85, 1.15); limbs(S, 1.75, 1.5, 1.0, feet=False)
    S.ell(j('chest2', (0, 0.17, -0.08)), (0.26, 0.17, 0.18), 'chest2', k=0.08)  # the hump
    for s, g in SIDES:
        S.ell(j('chest2', (g * 0.12, 0.04, 0.12)), (0.13, 0.09, 0.07), 'chest2', k=0.04)
        for i in range(3): S.ell(j('spine', (g * 0.055, 0.02 + i * 0.075, 0.1 + i * 0.012)), (0.05, 0.035, 0.035), 'spine' if i < 2 else 'chest', k=0.02)
        S.ell(j('chest', (g * 0.2, 0.08, -0.04)), (0.08, 0.16, 0.1), 'chest', k=0.05)
        S.ell(j('ua' + s, (g * 0.02, 0.02, 0)), (0.12, 0.11, 0.12), 'ua' + s, k=0.05)
        S.ell(j('ua' + s) * 0.5 + j('fa' + s) * 0.5 + [0, 0.01, 0.04], (0.11, 0.075, 0.075), 'ua' + s, k=0.04)
        S.ell(j('fa' + s) * 0.65 + j('hand' + s) * 0.35, (0.12, 0.075, 0.08), 'fa' + s, k=0.04)
        S.cap(j('hand' + s, (-g * 0.08, 0, 0)), j('hand' + s, (-g * 0.02, 0, 0)), 0.07, 0.07, 'fa' + s, k=0.01, mat=BONE)  # shackle
        S.ell(j('hand' + s, (g * 0.08, -0.01, 0)), (0.09, 0.065, 0.08), 'hand' + s, k=0.03)
        for i in range(4): S.cap(j('fing' + s, (0, 0, (i - 1.5) * 0.035)), j('fing' + s, (g * 0.05, -0.07, (i - 1.5) * 0.035)), 0.022, 0.018, 'fing' + s, k=0.01)
        S.ell(j('th' + s) * 0.55 + j('sh' + s) * 0.45 + [g * 0.01, 0, 0.03], (0.12, 0.2, 0.12), 'th' + s, k=0.05)
        S.ell(j('sh' + s, (0, -0.12, -0.04)), (0.075, 0.12, 0.08), 'sh' + s, k=0.04)
        for q in (-1, 1): S.cap(j('ft' + s, (q * 0.035, 0, 0.02)), j('ft' + s, (q * 0.045, -0.06, 0.1)), 0.045, 0.05, 'ft' + s, k=0.01, mat=BONE)
    S.cap(j('hips', (0, 0.1, 0)), j('hips', (0, 0.14, 0)), 0.2, 0.2, 'hips', k=0.01, mat=BONE, flat=((0, 0, 1), 0.8))
    tatters(S, j('hips', (0, 0.1, 0)), 12, 0.2, 0.26, 0.35, 'hips', 0.07, 2)
    h = j('head', (0, 0.08, 0.1))
    S.cap(j('chest2', (0, 0.15, -0.03)), h, 0.15, 0.12, 'neck', k=0.06)
    S.ell(h + [0, 0.04, 0], (0.13, 0.13, 0.14), 'head')
    S.cap(h + [0, 0.02, 0.06], h + [0, -0.12, 0.26], 0.11, 0.075, 'head', k=0.05)
    S.ell(h + [0, -0.13, 0.28], (0.085, 0.065, 0.06), 'head', k=0.03)
    S.cap(h + [0, -0.08, 0.02], h + [0, -0.19, 0.2], 0.08, 0.05, 'head', k=0.03)
    S.cap(h + [-0.11, 0.1, 0.08], h + [0.11, 0.1, 0.08], 0.04, 0.04, 'head', k=0.03)
    for g in (1, -1):
        S.ell(h + [g * 0.035, -0.12, 0.335], 0.018, 'head', k=0.008, op='sub')
        S.ell(h + [g * 0.095, 0.04, 0.1], 0.028, 'head', k=0.01, op='sub'); S.eye(h + [g * 0.09, 0.04, 0.1], 0.018)
        S.curve([h + [g * 0.1, 0.12, -0.02], h + [g * 0.42, 0.08, -0.05], h + [g * 0.5, 0.3, 0.12], h + [g * 0.4, 0.5, 0.25]], 0.06, 0.008, n=10, bone='head', k=0.02, mat=BONE)
        S.cap(h + [g * 0.12, 0.04, -0.05], h + [g * 0.26, 0.0, -0.08], 0.04, 0.015, 'head', k=0.02, flat=((0, 1, 0), 0.5))
    for i in range(10):  # shag along the neck
        a = i / 10 * 6.28; p = h + [np.cos(a) * 0.12, -0.02 + np.sin(a) * 0.1, -0.1]
        S.cap(p, p + [np.cos(a) * 0.1, -0.12, -0.12], 0.05, 0.01, 'neck', k=0.03)
    S.rough = (0.005, 7)
    return S


@creature('colossus', 0.016, 12000, hide=[0.1, 0.1, 0.11], smoke=0.1, stone=1)
def colossus():
    S = human(arm=1.3, leg=0.95, torso=1.15, neck=1.0, wide=1.7, hand=1.6, hipw=1.6, k=0.03)
    j = S.j; R = np.random.default_rng(12)

    def strata(a, b, w, d, bone, n=5, jit=0.025):
        a, b = A(a), A(b); n = max(1, n - 1)
        for i in range(n):
            t = (i + 0.5) / n; c = a + (b - a) * t; L = np.linalg.norm(b - a) / n / 2
            ax = np.argmax(np.abs(b - a)); ww = (w(t) if callable(w) else w) * R.uniform(0.9, 1.1); dd = (d(t) if callable(d) else d) * R.uniform(0.9, 1.1)
            h = [ww, L * 0.97, dd] if ax == 1 else [L * 0.97, ww, dd]
            S.box(c + R.uniform(-jit, jit, 3), h, bone, k=0.012, rnd=0.015, rot=(R.uniform(-0.06, 0.06), R.uniform(-0.15, 0.15), R.uniform(-0.06, 0.06)), mat=BONE if R.random() < 0.35 else 0.0)
        S.cap(a, b, min(w(0.5) if callable(w) else w, d(0.5) if callable(d) else d) * 0.7, None, bone, k=0.01, mat=GLOW)

    strata(j('hips', (0, -0.08, 0)), j('spine', (0, 0.05, 0)), 0.22, 0.14, 'hips', 2)
    strata(j('spine', (0, 0.05, 0)), j('chest'), 0.16, 0.12, 'spine', 2)
    strata(j('chest'), j('chest2'), lambda t: 0.2 + 0.08 * t, 0.15, 'chest', 3)
    strata(j('chest2'), j('neck', (0, 0.05, 0)), lambda t: 0.3 + 0.08 * t, 0.18, 'chest2', 4)
    for s, g in SIDES:
        strata(j('clav' + s, (g * 0.1, 0, 0)), j('ua' + s), 0.1, 0.12, 'clav' + s, 2)
        S.box(j('ua' + s, (g * 0.02, 0.14, 0)), (0.13, 0.06, 0.15), 'ua' + s, k=0.015, rnd=0.02, mat=BONE)
        S.box(j('ua' + s, (g * 0.04, 0.28, -0.02)), (0.05, 0.12 + 0.05 * g, 0.06), 'ua' + s, k=0.015, rnd=0.01, rot=(0.1, 0.4, -g * 0.2))
        strata(j('ua' + s), j('fa' + s), 0.09, 0.1, 'ua' + s, 3)
        strata(j('fa' + s), j('hand' + s), lambda t: 0.1 + 0.05 * t, lambda t: 0.11 + 0.05 * t, 'fa' + s, 4)
        S.box(j('hand' + s, (g * 0.12, 0, 0)), (0.13, 0.13, 0.15), 'hand' + s, k=0.02, rnd=0.03)
        for i in range(3): S.box(j('hand' + s, (g * 0.27, -0.02, (i - 1) * 0.1)), (0.05, 0.1, 0.04), 'hand' + s, k=0.01, mat=BONE)
        strata(j('th' + s), j('sh' + s), 0.12, 0.13, 'th' + s, 3)
        strata(j('sh' + s), j('ft' + s), lambda t: 0.11 + 0.03 * t, 0.12, 'sh' + s, 3)
        S.box(j('ft' + s, (0, -0.05, 0.06)), (0.14, 0.06, 0.2), 'ft' + s, k=0.02, rnd=0.02, mat=BONE)
    h = j('head', (0, 0.14, 0.06))
    # a doorway for a face
    S.box(h, (0.12, 0.17, 0.12), 'head', k=0.015, rnd=0.02, mat=BONE)
    S.box(h + [0, -0.03, 0.12], (0.06, 0.11, 0.08), 'head', k=0.008, op='sub')
    S.box(h + [0, -0.03, 0.05], (0.055, 0.105, 0.01), 'head', k=0.004, mat=GLOW)
    S.box(h + [0, 0.2, 0], (0.16, 0.03, 0.15), 'head', k=0.01)
    S.eye(h + [0, 0.0, 0.08], 0.03)
    # broken columns rising from the back
    for i, (x, hh) in enumerate(((-0.22, 0.5), (-0.08, 0.75), (0.08, 0.6), (0.22, 0.4))):
        p = j('chest2', (x, 0.1, -0.2)); S.cap(p, p + [x * 0.6, hh, -0.15], 0.06, 0.05, 'chest2', k=0.01, mat=BONE)
    S.box(j('chest2', (0, 0.08, 0.19)), (0.08, 0.12, 0.06), 'chest2', k=0.01, op='sub')
    S.box(j('chest2', (0, 0.08, 0.14)), (0.07, 0.11, 0.01), 'chest2', k=0.004, mat=GLOW)
    S.rough = (0.012, 4)
    return S


# ---------------------------------------------------------------- four legs
# 0 hips 1 chest 2 neck 3 head 4 tail, 5-12 legs (FL FR BL BR), 13 jaw, 14 tail2, 15 tail3
QB = ['hips', 'chest', 'neck', 'head', 'tail', 'fl', 'fl2', 'fr', 'fr2', 'bl', 'bl2', 'br', 'br2', 'jaw', 'tail2', 'tail3']
QPAR = [-1, 0, 1, 2, 0, 1, 5, 1, 7, 0, 9, 0, 11, 3, 4, 14]


def quad(H, L, W, neck=(0.1, 0.2), tail=(0.0, -0.2, -0.3), tl=0.5, k=0.04):
    """H hip height, L body length, W half stance"""
    zf, zb = L / 2, -L / 2
    n = A(0, H + 0.04 * H, zf + 0.05 * L); hd = n + [0, neck[0], neck[1]]
    t0 = A(0, H, zb - 0.08 * L); d = unit((0, tail[1], -1)); d2 = unit((0, tail[2], -1))
    t1 = t0 + d * tl / 3; t2 = t1 + (d + d2) / 2 * tl / 3
    J = [(0, H, zb), (0, H + 0.03 * H, 0.05 * L), n, hd, t0]
    for z, y in ((zf * 0.9, H * 0.92), (zb, H)):
        for g in (1, -1): J += [(g * W, y, z), (g * W * 1.05, H * 0.5, z + (-0.04 if z > 0 else 0.08) * L)]
    J += [hd + [0, -0.06 * H / 0.6 * 0.8, 0.02], t1, t2]
    S = Sculpt(QB, J, k); S.tailend = t2 + d2 * tl / 3
    return S


def qlegs(S, r, paw=1.0, claw=0.0, hock=True):
    j = S.j
    for b, front in (('fl', 1), ('fr', 1), ('bl', 0), ('br', 0)):
        a, m = j(b), j(b + '2'); f = A(m[0], r * 0.7, m[2] + (0.02 if front else -0.06) * a[1] * 1.5)
        S.ell(a + [0, -r * 0.5, 0], (r * 1.3, r * (2.0 if front else 2.6), r * (1.7 if front else 2.6)), b, k=r)
        S.cap(a, m, r * (1.35 if front else 1.8), r * 0.9, b)
        if front: S.cap(m, f, r * 0.9, r * 0.65, b + '2')
        else:
            hk = m + (f - m) * 0.5 + [0, 0, -r * 2.2 if hock else 0]
            S.cap(m, hk, r, r * 0.65, b + '2'); S.cap(hk, f, r * 0.65, r * 0.6, b + '2', k=r * 0.5)
        S.ell(f + [0, -r * 0.15, r * 0.6], (r * 1.05 * paw, r * 0.6 * paw, r * 1.4 * paw), b + '2', k=r * 0.5)
        if claw:
            for i in (-1, 0, 1): S.cap(f + [i * r * 0.6, 0, r * 1.6], f + [i * r * 0.7, -r * 0.5, r * 1.6 + claw], r * 0.25, r * 0.08, b + '2', k=0.004, mat=BONE)


def qtail(S, r0, r1, **kw):
    S.chain([S.j('tail', (0, 0, 0.05)), S.j('tail2'), S.j('tail3'), S.tailend], list(np.linspace(r0, r1, 4)), ['tail', 'tail2', 'tail3'], **kw)


@creature('stalker', 0.009, 8000, hide=[0.055, 0.05, 0.05], smoke=0.5)
def stalker():
    S = quad(0.62, 0.85, 0.13, neck=(-0.02, 0.3), tail=(0, 0.1, -0.4), tl=0.9, k=0.035)
    j = S.j
    S.ell(j('hips'), (0.1, 0.11, 0.15), 'hips'); S.cap(j('hips'), j('chest', (0, 0.03, 0)), 0.08, 0.09, 'hips', k=0.06)
    S.ell(j('chest', (0, -0.06, 0.22)), (0.13, 0.19, 0.26), 'chest', k=0.06)
    for i in range(6):
        z = 0.08 + i * 0.06
        for g in (1, -1): S.curve([(g * 0.03, 0.76, z), (g * 0.24, 0.62, z + 0.02), (g * 0.04, 0.42, z - 0.04)], 0.014, 0.01, n=5, bone='chest', k=0.01)
    for i in range(12):
        z = -0.45 + i * 0.085; y = 0.72 + 0.08 * np.sin(i / 11 * 3); L = 0.06 + 0.1 * np.sin(i / 11 * 3.1)
        S.cap((0, y - 0.04, z), (0, y + L, z - L * 0.6), 0.022, 0.004, 'hips' if z < 0 else 'chest', k=0.01, mat=BONE)
    qlegs(S, 0.042, 1.1, 0.05)
    S.cap(j('neck'), j('head'), 0.09, 0.06, 'neck')
    beast_head(S, j('head', (0, 0.03, 0.05)), 0.85, 'head', 'jaw', snout=1.25, gape=0.35, crown=False)
    for g in (1, -1): S.curve([j('head', (g * 0.07, 0.1, 0)), j('head', (g * 0.14, 0.2, -0.15)), j('head', (g * 0.12, 0.22, -0.32))], 0.03, 0.005, bone='head', k=0.015, mat=BONE)
    qtail(S, 0.04, 0.008)
    S.rough = (0.004, 9)
    return S


def feline(H=0.62, k=1.0, ln=1.0):
    s = H / 0.62
    S = quad(H, 1.0 * s * ln, 0.14 * s, neck=(0.06 * s, 0.3 * s), tail=(0, -0.9, 0.5), tl=1.05 * s, k=0.05 * s)
    j = S.j; v = lambda *a: A(*a) * s
    S.ell(j('hips'), v(0.15, 0.16, 0.2), 'hips')
    S.cap(j('hips', v(0, -0.02, 0)), j('chest', v(0, -0.04, 0.1)), 0.14 * s, 0.15 * s, 'hips', k=0.08 * s)
    S.ell(j('chest', v(0, -0.07, 0.3)), v(0.17, 0.21, 0.3), 'chest', k=0.08 * s)
    for g in (1, -1): S.ell(j('chest', v(g * 0.1, 0.06, 0.36)), v(0.08, 0.12, 0.14), 'chest', k=0.06 * s)
    qlegs(S, 0.068 * s * k, 1.15, 0.0)
    S.cap(j('neck', v(0, -0.04, -0.05)), j('head'), 0.15 * s, 0.11 * s, 'neck', k=0.06 * s)
    h = j('head', v(0, 0.03, 0.06))
    S.ell(h, v(0.13, 0.115, 0.14), 'head', k=0.04 * s)
    S.cap(h + v(0, 0.03, 0.06), h + v(0, -0.02, 0.17), 0.08 * s, 0.05 * s, 'head', k=0.04 * s)
    for g in (1, -1):
        S.ell(h + v(g * 0.035, -0.045, 0.16), v(0.04, 0.035, 0.045), 'head', k=0.02 * s)
        S.ell(h + v(g * 0.09, -0.03, 0.02), v(0.06, 0.07, 0.08), 'head', k=0.04 * s)
        S.cap(h + v(g * 0.08, 0.08, -0.03), h + v(g * 0.12, 0.17, -0.05), 0.045 * s, 0.015 * s, 'head', k=0.02 * s, flat=((0, 0, 1), 0.5))
        S.ell(h + v(g * 0.055, 0.025, 0.125), v(0.022, 0.014, 0.02), 'head', k=0.008 * s, op='sub')
        S.eye(h + v(g * 0.055, 0.025, 0.118), 0.014 * s)
    S.cap(h + v(0, -0.08, 0.02), h + v(0, -0.1, 0.15), 0.06 * s, 0.035 * s, 'jaw', k=0.015 * s)
    qtail(S, 0.05 * s, 0.035 * s)
    return S, h, s


@creature('panther', 0.009, 10000, hide=[0.035, 0.035, 0.045], smoke=0.15, sleek=1)
def panther():
    S, h, s = feline()
    for g in (1, -1): S.cap(h + [g * 0.03, -0.07, 0.17], h + [g * 0.03, -0.12, 0.175], 0.01, 0.003, 'head', k=0.003, mat=BONE)
    S.rough = (0.0015, 8)
    return S


@creature('cat', 0.005, 4000, hide=[0.16, 0.1, 0.06], smoke=0, sleek=1, tame=1)
def cat():
    S, h, s = feline(0.26, 0.8, 0.8)
    S.ell(h + [0, 0.01, 0], (0.068, 0.06, 0.062), 'head', k=0.02)
    for g in (1, -1):
        S.cap(h + [g * 0.035, 0.04, -0.01], h + [g * 0.055, 0.1, -0.015], 0.025, 0.006, 'head', k=0.01, flat=((0, 0, 1), 0.5))
    S.eyes = [[h[0] + g * 0.026, h[1] + 0.015, h[2] + 0.058, 0.008] for g in (1, -1)]
    return S


def build(name):
    fn, cell, tris, meta = REG[name]
    S = fn()
    V, F, N = S.mesh(cell, tris)
    W, mat = S.bind(V, soft=max(0.012, cell * 1.8))
    W = smooth_w(W, F, 2)
    ao = S.occlusion(V, N, 0.3 * max(0.5, S.J[0, 1]))
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1)
    quadm = S.names is QB or S.names == QB
    sc = float(np.ceil(np.abs(V).max() * 2 + 0.1) / 2)
    pk = Pack()
    pk.meta = {'J': [round(float(v), 4) for v in S.J.ravel()], 'sc': sc, 'n': len(V), 'cr': meta, 'eyes': [[round(v, 3) for v in e] for e in S.eyes], 'top': round(float(V[:, 1].max()), 3)}
    if quadm: pk.meta.update(quad=1, par=QPAR)
    # uv carries baked occlusion and the kind of surface
    pk.meta['v'] = pk.add(skin_verts(V, N, np.column_stack([ao, mat]), idx, w, np.clip(fbm(V, 3) * 0.6, -1, 1), sc), None)
    pk.meta['i'] = pk.add(F.ravel(), '<u2'); pk.meta['r'] = [int(F.size), 0]
    pk.save(f'{OUT}/c/{name}.bin')
    return f'{name}: {len(V)} verts {len(F)} tris'


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(int(os.environ.get('JOBS', 3))) as ex:
        for r in ex.map(build, sys.argv[1:] or list(REG)): print(r, flush=True)
