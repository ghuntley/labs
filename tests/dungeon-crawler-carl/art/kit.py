"""Shared helpers for sculpting the cast."""
import math, sys, os, copy
import numpy as np
from sculpt import *
from biped import Biped, SIDES, unit

OUT = os.environ.get('ART_OUT', os.path.join(HERE, '../../../games/dungeon-crawler-carl/assets'))
X2 = (1, -1)


def lerp(a, b, t): return A(a) + (A(b) - A(a)) * t


def spike(g, a, d, L, r, bend=(0, 0, 0), **kw):
    a, d, bend = A(a), unit(d), A(bend)
    g.tube([a - d * r * 0.5, a + d * L * 0.5 + bend * 0.3, a + d * L + bend], [r, r * 0.6, r * 0.1 + 0.002], n=2, **kw)


def tuft(g, a, d, L, r, **kw):
    a, d = A(a), unit(d)
    g.cone(a - d * r * 0.4, a + d * L, r, r * 0.18, **kw)


def skel(S): return [(n, p, tuple(float(c) for c in v)) for n, p, v in S]


def joints(S): return {b[0]: A(b[2]) for b in S}


def new(S):
    g = Sculpt(bones=[b[0] for b in S])
    g.material('mouth', 'flat', '#3a100e', '#220808', rough=0.35)
    g.material('tooth', 'bone', '#e6dcc0', '#8a7450', rough=0.35, scale=200, bump=0.1, wear=0.3)
    g.material('dark', 'flat', '#0c0a0a', rough=0.3)
    g.material('white', 'eye', '#e8e2d4', rough=0.15)
    return g


def M(g, name, kind, c1, c2=None, **kw):
    d = dict(skin=dict(rough=0.55, scale=140, bump=0.4, wear=0.8, skin=1), fur=dict(rough=0.85, scale=150, bump=0.7, skin=1),
             furz=dict(rough=0.85, scale=150, bump=0.7, skin=1), tortie=dict(rough=0.85, scale=150, bump=0.7, wear=0.5),
             stripe=dict(rough=0.8, scale=150, bump=0.6, wear=0.5), hair=dict(rough=0.7, scale=180, bump=0.8),
             metal=dict(rough=0.4, metal=1, scale=90, bump=0.3, wear=0.6), leather=dict(rough=0.6, scale=140, bump=0.4, wear=0.8),
             cloth=dict(rough=0.92, scale=140, bump=0.5, wear=0.7), bone=dict(rough=0.4, scale=140, bump=0.25, wear=0.5),
             wood=dict(rough=0.7, scale=80, bump=0.4), stone=dict(rough=0.85, scale=40, bump=0.7),
             glow=dict(rough=0.3, scale=60, bump=0, emit=1), chitin=dict(rough=0.3, scale=120, bump=0.4, wear=0.6),
             mail=dict(rough=0.35, metal=1, scale=60, bump=0.8), scale=dict(rough=0.45, scale=60, bump=0.8, skin=1),
             sequin=dict(rough=0.2, metal=0.9, scale=90, bump=0.6), plaid=dict(rough=0.9, scale=12, bump=0.4),
             vein=dict(rough=0.4, scale=12, bump=0.6, wear=0.8), eye=dict(rough=0.1), gem=dict(rough=0.1, metal=0.3, emit=0.5),
             flat=dict(rough=0.5), rope=dict(rough=0.9, scale=60, bump=0.6))[kind]
    g.material(name, kind, c1, c2, **{**d, **kw})


def eye(g, c, r, look, iris='iris', slit=False, white='white', socket=True):
    c, look = A(c), unit(look)
    if socket: g.ell(c + look * r * 0.5, r * 1.12, op='sub', k=r * 0.4)
    g.ell(c, r, mat=white, k=r * 0.1, soft=r * 0.05)
    R = frame(look, (0, 1, 0))
    g.ell(c + look * r * 0.92, (r * 0.62, r * 0.3, r * 0.62), R=R, op='paint', mat=iris, soft=r * 0.06)
    g.ell(c + look * r, (r * (0.12 if slit else 0.3), r * 0.3, r * (0.5 if slit else 0.3)), R=R, op='paint', mat='dark', soft=r * 0.04)


def quad(H=0.9, L=0.9, W=0.17, neck=(0.3, 0.3), head=0.1, tail=((0.0, -0.25), (-0.12, -0.27), (-0.18, -0.2)), hind=1.0, drop=0.0):
    """Quadruped skeleton compatible with QuadAnim. H hip height, L hip-to-shoulder length."""
    hz, cz = -L / 2, L / 2
    n0 = A([0, H + 0.16 * H, cz + 0.2 * H]); n1 = n0 + A([0, neck[0] * H, neck[1] * H])
    S = [('root', None, (0, 0, 0)), ('hips', 'root', (0, H, hz)), ('spine', 'hips', (0, H + 0.03 * H, hz + L * 0.4)),
         ('chest', 'spine', (0, H + 0.06 * H, cz - 0.1 * L)), ('neck', 'chest', n0), ('head', 'neck', n1),
         ('jaw', 'head', n1 + A([0, -head * 0.6, head * 0.5]))]
    t = A([0, H + 0.06 * H, hz - 0.22 * H]); prev = 'hips'
    for i, (dy, dz) in enumerate(tail):
        S.append((f'tail{i + 1}', prev, t.copy())); prev = f'tail{i + 1}'; t = t + A([0, dy * H, dz * H])
    for s, x in SIDES:
        w = W * x
        S += [('fl1' + s, 'chest', (w, H, cz)), ('fl2' + s, 'fl1' + s, (w * 1.05, H * 0.6, cz - 0.07 * H)), ('fl3' + s, 'fl2' + s, (w * 1.05, H * 0.17, cz)), ('fl4' + s, 'fl3' + s, (w * 1.05, H * 0.055, cz + 0.06 * H)),
              ('bl1' + s, 'hips', (w * 0.95, H * 0.98, hz - 0.03 * H)), ('bl2' + s, 'bl1' + s, (w * 1.1, H * 0.63, hz + 0.16 * H * hind)),
              ('bl3' + s, 'bl2' + s, (w * 1.05, H * 0.33, hz - 0.18 * H * hind)), ('bl4' + s, 'bl3' + s, (w * 1.05, H * 0.055, hz - 0.12 * H * hind))]
    return skel(S)


def legs4(g, J, mat, r, paw='paw', k=None):
    """r: shoulder radius."""
    k = k or r * 0.35
    for s, x in SIDES:
        a, b, c, d = (J[f'fl{i}{s}'] for i in (1, 2, 3, 4))
        g.use(mat, 'fl1' + s, k=k); g.cone(a + A([0, r * 0.5, 0]), b, r, r * 0.62, sq=(0.85, 1.2))
        g.use(bone='fl2' + s, k=k * 0.6); g.cone(b, c, r * 0.6, r * 0.42)
        g.use(bone='fl3' + s); g.cone(c, d, r * 0.42, r * 0.44)
        g.use(bone='fl4' + s, k=k * 0.3); foot(g, d, r, paw)
        a, b, c, d = (J[f'bl{i}{s}'] for i in (1, 2, 3, 4))
        g.use(mat, 'bl1' + s, k=k); g.cone(a, b, r * 1.2, r * 0.7, sq=(0.8, 1.25))
        g.use(bone='bl2' + s, k=k * 0.6); g.cone(b, c, r * 0.68, r * 0.42, bulge=r * 0.08, at=0.6)
        g.use(bone='bl3' + s); g.cone(c, d, r * 0.42, r * 0.44)
        g.use(bone='bl4' + s, k=k * 0.3); foot(g, d, r, paw)


def foot(g, d, r, kind):
    with g.at(d, s=r / 0.11):
        if kind == 'hoof':
            for x in X2: g.ell((0.025 * x, -0.01, 0.03), (0.03, 0.04, 0.06), mat='hoof', k=0.01)
            return
        g.ell((0, 0, 0.03), (0.07, 0.05, 0.085))
        for i in range(4):
            o = A([(i - 1.5) * 0.034, -0.015, 0.09 - abs(i - 1.5) * 0.012])
            g.ell(o, 0.027, k=0.01)
            if kind == 'claw': g.cone(o + A([0, 0, 0.02]), o + A([0, -0.02, 0.06]), 0.012, 0.004, mat='tooth', k=0.003)


def tail3(g, J, mat, radii, end, k=0.03):
    pts = [J['tail1'], J['tail2'], J['tail3'], A(end)]
    for i in range(3):
        g.use(mat, f'tail{i + 1}', k=k); g.cone(pts[i], pts[i + 1], radii[i], radii[i + 1])


def grip_frames(B):
    out = {}
    for s in 'LR':
        R = B.hand_frame(s); y, z = R[:, 2], R[:, 1]; x = np.cross(y, z)
        out[s] = [round(float(v), 5) for v in np.stack([x, y, z], 1).T.flatten()]
    return out


def body(B, g, mat='skin', hip=(0.17, 0.13, 0.12), gut=(0.16, 0.16, 0.12), chest=(0.2, 0.17, 0.13), gut_z=0.02, arm=(0.06, 0.045, 0.035),
         leg=(0.09, 0.06, 0.045), neck=0.06, bulge=0.15, k=0.05, pecs=0.0, traps=0.0, feet=True, toe_n=3, toe_mat=None, hunch=0.0, sh=1.2):
    """Parametric biped torso and limbs. Returns the source sculpt for clothing layers."""
    J = B.J; s_ = g.sub()
    hp, sp, ch, nk, hd = (J[n] for n in ('hips', 'spine', 'chest', 'neck', 'head'))
    top = J['armL'][1]
    s_.use(mat, 'hips', k=k); s_.ell(hp, hip)
    s_.use(bone='spine'); s_.ell(lerp(hp, ch, 0.6) + A([0, 0, gut_z]), gut)
    s_.use(bone='chest'); cc = A([0, top - chest[1] * 0.55, lerp(ch, nk, 0.3)[2]]); s_.ell(cc, chest)
    if hunch: s_.ell(cc + A([0, chest[1] * 0.45, -chest[2] * 0.5]), (chest[0] * 0.8, chest[1] * 0.7, chest[2] * 0.8 * hunch))
    for x in X2:
        if pecs: s_.ell(cc + A([chest[0] * 0.45 * x, chest[1] * 0.15, chest[2] * 0.7]), (chest[0] * 0.48, chest[1] * 0.5, chest[2] * 0.5 * pecs), k=k * 0.6)
        if traps: s_.cone(cc + A([chest[0] * 0.8 * x, chest[1] * 0.5, 0]), nk + A([neck * 0.6 * x, 0.02 * traps, -0.02]), neck * traps, neck * 0.8 * traps)
    s_.use(bone='neck'); s_.cone(cc + A([0, chest[1] * 0.4, 0]), hd + A([0, neck * 0.5, 0.01]), neck * 1.2, neck)
    for s, x in SIDES:
        a, e = B.limb(s, 'arm'); _, w = B.limb(s, 'fore')
        s_.use(bone='arm' + s, k=k * 0.8); s_.ell(a + A([0.1 * arm[0] * x, 0.1 * arm[0], 0]), arm[0] * sh); s_.cone(a, e, arm[0], arm[1], bulge=arm[0] * bulge)
        s_.use(bone='fore' + s, k=k * 0.5); s_.cone(e, w, arm[1] * 1.05, arm[2], bulge=arm[1] * bulge * 1.4, at=0.7)
        h, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin'); to = J['toe' + s]
        s_.use(bone='thigh' + s, k=k * 0.8); s_.cone(h, kn, leg[0], leg[1], bulge=leg[0] * bulge * 0.6)
        s_.use(bone='shin' + s, k=k * 0.5); s_.cone(kn, an, leg[1], leg[2], bulge=leg[1] * bulge, at=0.6)
        if feet:
            s_.use(bone='foot' + s, k=k * 0.4)
            s_.cone(an + A([0, -an[1] * 0.4, -leg[2] * 0.5]), to + A([0, leg[2] * 0.2, 0]), leg[2] * 1.05, leg[2] * 1.0, sq=(1.3, 0.8), hint=(0, 1, 0))
    g.include(s_)
    if feet and toe_n:
        for s, x in SIDES:
            to = J['toe' + s]; g.use(toe_mat or mat, 'toe' + s, k=leg[2] * 0.25)
            for i in range(toe_n):
                o = (i - (toe_n - 1) / 2) * leg[2] * 2.2 / toe_n
                g.ell(to + A([o, leg[2] * 0.1, leg[2] * 1.0]), (leg[2] * 1.3 / toe_n, leg[2] * 0.6, leg[2] * 0.9))
    return s_


def wear(g, src, bones, mat, c, half, grow=0.012, R=None, k=0.006, **kw):
    with g.layer(src, bones, grow=grow, mat=mat, k=k, **kw):
        g.box(c, half, R=R, op='int', k=k)


def band(g, src, B, s, part, mat, t0, t1, grow=0.012, **kw):
    a, b = B.limb(s, part); L = np.linalg.norm(b - a)
    wear(g, src, [part + s], mat, lerp(a, b, (t0 + t1) / 2), (1, L * (t1 - t0) / 2, 1), grow, R=frame(b - a), **kw)


TORSO = ['hips', 'spine', 'chest']
LEGS = ['thighL', 'thighR', 'shinL', 'shinR']
ARMS = ['armL', 'armR', 'foreL', 'foreR']


def fists(g, B, mat='skin'):
    for s, x in SIDES: B.fist(g, s, x, mat, k=0.012 * B.hand)


def claws(g, B, mat='skin', claw='tooth', n=3, L=1.0):
    for s, x in SIDES:
        g.use(mat, 'hand' + s, k=0.015)
        with g.at(B.J['grip' + s], B.hand_frame(s), s=B.hand):
            g.ell((0, -0.03, 0), (0.035, 0.06, 0.05))
            for i in range(n):
                z = (i - (n - 1) / 2) * 0.035
                g.cone((0, 0.0, z), (-0.01 * x, 0.07 * L, z * 1.3), 0.017, 0.013, k=0.01)
                spike(g, (-0.01 * x, 0.07 * L, z * 1.3), (-0.5 * x, 1, 0), 0.05, 0.012, mat=claw, k=0.004)
            g.cone((-0.01 * x, -0.04, 0.04), (-0.04 * x, 0.01, 0.07), 0.017, 0.012, k=0.01)


def skirt(g, c, r0, r1, L, mat, bone='hips', sq=0.8, noise=0.01, freq=30):
    g.use(mat, bone, k=0.01)
    with g.group(k=0.01, noise=noise, freq=freq, nk=3):
        g.cone(c, A(c) - A([0, L, 0]), r0, r1, sq=(1, sq))
        g.plane(A(c) - A([0, L, 0]), (0, -1, 0), k=0.005)


def skirt_w(bones, top, L, share=0.75):
    bi = bones.index
    def f(v, w):
        m = w[:, bi('hips')] > 0.5
        m &= v[:, 1] < top
        t = np.clip((top - v[:, 1]) / L, 0, 1) * share
        l = np.clip(v[:, 0] / 0.14 * 0.5 + 0.5, 0, 1)
        o = np.zeros_like(w); o[:, bi('hips')] = 1 - t; o[:, bi('thighL')] = t * l; o[:, bi('thighR')] = t * (1 - l)
        return np.where(m[:, None], o, w)
    return f


def preview(name, g, views=((25, 8), (90, 5), (200, 15)), size=420, at=None, dist=None):
    lo, hi = g.bounds(); c = (lo + hi) / 2 if at is None else A(at); r = np.linalg.norm(hi - lo) / 2
    g.sheet(f'{WORK}/{name}.png', c, dist or r * 2.5, views=views, size=size)


def tail(g, pts, radii, mat='skin', bone='hips', k=0.04):
    g.use(mat, bone, k=k)
    with g.group(k=k): g.tube(pts, radii, n=5, k=0.004)


def front(src, x, y, out=0.0):
    src.bind(); return src.surf((x, y, 1.5), (0, 0, -1), 3) + A([0, 0, out])
