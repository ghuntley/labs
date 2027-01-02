"""Lord Farquaad: royal, groom, crowned and nightshirt."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from figure import *
from human import *
from hair import *

SKIN, HAIR, RED, GOLD = '#d29a7c', '#17161a', '#8e1418', '#c9a040'
EYE = dict(iris='#5a7a90', iris2='#93aab8', pupil=0.4)

FACE = params(MALE, w=0.98, top=0.95, face=1.08, jaw=1.2, jawsq=0.8, chin=1.6, chinl=1.3, chinf=0.008, cleft=0.5, cheek=1.04, apple=0.85, brow=1.5,
              eyer=0.0140, eyex=0.032, eyetop=0.36, eyebot=0.33, tilt=0.05, crease=0.9, lid=0.15,
              nosel=1.12, nosew=1.15, nosep=1.25, nosetip=1.15, hook=0.4, bridge=1.2, mouthw=0.027, lipu=0.005, lipl=0.0075, full=0.003, smile=0.001,
              neck=0.056, browt=0.0055, arch=0.001, browy=-0.002, age=0.35)


def extra(s, P, L):
    cy = L['chin']
    s.ell((0, cy + 0.026, 0.055), (0.036, 0.026, 0.034), e=2.6, k=0.03)
    s.sym(lambda _: s.ell((0.040, cy + 0.045, 0.02), (0.022, 0.03, 0.04), k=0.03))


def face(res=1.0):
    F = human_face(FACE, SKIN, res, lip='#b0705e', brow=None, pre=extra, paint=dict(blushw=0.25, nose=0.2, lipw=0.5))
    s = F.sc
    brows(F, pts=[s.front(0.012, 0.016), s.front(0.034, 0.024), s.front(0.056, 0.024)], w=0.0055, th=0.0025, col='#1c1614', taper=(1.0, 0.95, 0.4))
    return F


def hair(F, res=1.0, hat=False):
    S = Scalp(F.sc, (0, 0.02, -0.012), 0.1)
    m = bob(S, lambda a: -0.07 - 0.012 * (abs(a) / 3), HAIR, open_=1.0, fringe=0.40, thick=0.016 if not hat else 0.012, flare=0.04, curl=0.012, puff=0.006,
            n=int(96 * res), rows=int(28 * res ** 0.5), ridge=0.0008, nr=40, soft=0.5)
    m.paint(mat='satin')
    return m


def hat(F):
    # flat, wide-brimmed red cap tilted to one side
    prof = [(0.0, 0.0), (0.088, 0.0), (0.092, 0.012), (0.095, 0.035), (0.112, 0.055), (0.138, 0.085), (0.142, 0.098), (0.132, 0.108), (0.09, 0.118), (0.0, 0.122)]
    P = spline(A(prof), per=4); P[:, 0] = np.maximum(P[:, 0], 0)
    m = lathe(P, 48, sz=1.08).paint(RED, 'velvet')
    parts = [m]
    for y, r in ((0.012, 0.094), (0.034, 0.097)):
        parts.append(lathe([(r - 0.003, y - 0.004), (r + 0.002, y - 0.003), (r + 0.002, y + 0.003), (r - 0.003, y + 0.004)], 48, sz=1.08).paint(GOLD, 'gold'))
    th = np.arange(96) / 96 * TAU
    ring = np.stack([np.sin(th) * 0.142, 0.097 + 0.0015 * np.sin(th * 48), np.cos(th) * 0.142 * 1.08], 1)
    parts.append(sweep(ring, 0.004, 6, closed=True).paint(GOLD, 'rope'))
    return join(parts).tf((4, 0, -12), (0.004, 0.062, -0.012))


def body():
    return Body(h=1.12, k=1.0, hip=0.40, knee=0.22, ankle=0.06, shoulder=0.715, neck=0.76, headj=0.84, sw=0.15, hw=0.07, ua=0.185, fa=0.165, hand=0.75,
                pelvis=(0.12, 0.085, 0.085), belly=(0.115, 0.09, 0.08), waist=(0.11, 0.085, 0.078), chest=(0.138, 0.10, 0.09), top=(0.138, 0.072, 0.078),
                neckr=0.058, neckz=-0.01, delt=0.05, uar=(0.042, 0.034), far=(0.035, 0.027), thr=(0.06, 0.042), shr=(0.041, 0.029), calf=0.008,
                foot=(0.19, 0.075), pec=0.01, trap=0.025, blend=0.8)


def doublet(M, G, B, col, sleeve, puffc, slash, trimc, glove, mat='velvet', res=1.0):
    y = lambda u: torso_y(G, u)
    G.k = 0.8
    shirt(G, sleeve, 'cloth', hem_y=y(0.2), sleeve=1.75, wr=0.003, neck=0.06)
    nc = neck_cut(G, 0.075, v=0.09)
    top = G.shell(lambda V: np.minimum.reduce([V[:, 1] - y(0.15), B.sw * 0.98 - np.abs(V[:, 0]), nc(V)]), off=0.012, col=col, mat=mat, th=0.006)
    o = top.meta['open']
    edge_trim(G, o, 0.022, trimc, 'gold', lambda P: P[:, 1].mean() > y(0.6), off=0.016)
    sk = G.drape(y(0.36), B.hip - 0.07, rows=10, n=56, off=lambda t: 0.012 + 0.012 * t, flare=0.02, hang=0.2, col=col, mat=mat, fold=0.006, nf=12, th=0.006)
    leg_skirt(sk, B, B.hip + 0.05, B.hip - 0.1, 0.5)
    split_paint(G, sk, lambda V: (B.hip - 0.045 + 0.012 * (np.sin(np.arctan2(V[:, 0], V[:, 2]) * 14) > 0)) - V[:, 1], trimc, 'gold', th=0.005)
    belt(G, y(0.34), '#2a2426', h=0.04, off=0.03, buckle=GOLD)
    # slashed puffs
    x0, x1 = B.sw - 0.03, arm_x(G, 0.55)
    pf = G.sleeve(x0, x1, rows=12, n=48, off=0.012, puff=0.028, col=puffc, mat=mat, th=0.005, fold=0.0)
    c = B.J['arm']; ang = np.arctan2(pf.v[:, 1] - c[1], pf.v[:, 2] - c[2])
    sl = np.cos(ang * 7) ; t = pf['t']
    cut = (sl > 0.55) & (t > 0.15) & (t < 0.85)
    pf.tint(slash, cut * 1.0); pf.a['mat'][cut] = MAT['silk']
    rad = unit((pf.v - [0, c[1], c[2]]) * [0, 1, 1]); pf.v = pf.v - rad * (0.006 * cut)[:, None]
    G.sleeve(x1 - 0.012, x1 + 0.004, rows=2, n=20, off=0.016, col=trimc, mat='gold', th=0.004)
    # gauntlets
    G.sleeve(arm_x(G, 1.55), arm_x(G, 2.02), rows=6, n=18, off=lambda t: 0.022 - 0.014 * t, col=glove, mat='leather', th=0.004)
    G.sleeve(arm_x(G, 1.55), arm_x(G, 1.62), rows=2, n=18, off=0.026, col=trimc, mat='gold', th=0.003)


def build(look='royal', res=1.0):
    M = Model('farquaad_' + look)
    B = body(); B.rig(M)
    F = face(res)
    skin, G = body_for(B, SKIN, 7000, res)
    doublet(M, G, B, RED, '#2c2a30', RED, '#d8d0c4', GOLD, '#8a2418', res=res)
    pants(G, '#2e2c34', 'cloth', bottom=0.15)
    boots(G, '#1e1a1c', top=0.2, grow=0.01, cuff=0.008)
    cape(G, M, '#7a1016', 'velvet', length=0.75, width=0.5, inner='#4a0c10', spread=2.6, gap=0.035, flare=0.1)
    hands = B.hand('#8a2418', 'leather', res, glove=True).both()
    at, hs = A([0, 0.95, 0.02]), 1.36
    finish(M, B, G, F, at, hs, SKIN, eye=EYE, girth=0.4, style='short', hair=[hair(F, res, True), hat(F)], hands=hands, headR=0.16, top=(0, 1.12, 0),
           neck=(0.80, 0.72), look=dict(accent='#c9a040'), classes={'satin': {'scale': 8, 'rough': 0.32}, 'gold': {'rough': 0.38, 'metal': 0.85}})
    M.meta['faceR'] = 0.2
    return M


if __name__ == '__main__':
    if 'face' in sys.argv:
        F = face()
        sheet('/tmp/cast/out/fqf.png', [F.mesh(), eyes(F.H, 20, **EYE), hair(F)], (0, -0.02, 0.0), 0.8, views=((0, 3), (35, 5), (90, 3), (160, 10)), size=420)
    else: run(build, 'heroes', 'farquaad', ['royal'])
