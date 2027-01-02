"""Fiona: gown, bride, ogre and ogrebride."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from figure import *
from human import *
from hair import *

SKIN, HAIR, GREEN, GOLD = '#d69c80', '#6e2c16', '#2a5c2a', '#b8923a'
EYE = dict(iris='#4f7f78', iris2='#8fb0a0', pupil=0.4)

FACE = params(FEMALE, w=1.0, cheek=1.05, jaw=0.92, chin=0.9, chinl=0.9, chinf=-0.003, face=0.96, apple=1.2, eyer=0.0165, eyex=0.0335, eyetop=0.40, eyebot=0.35, tilt=0.16,
              nosel=0.95, nosew=0.88, nosep=0.95, upturn=0.35, mouthw=0.025, lipu=0.008, lipl=0.0105, full=0.0045, arch=0.005, browt=0.0032, neck=0.047)


def face(res=1.0):
    return human_face(FACE, SKIN, res, lip='#c4706a', brow='#7a3a20', lash=0.42, lashc='#2a160e',
                      paint=dict(blush='#e08a78', blushw=0.35, lid='#b88a78', lidw=0.25, linerw=0.6))


def hair(F, res=1.0, col=HAIR):
    S = Scalp(F.sc, (0, 0.02, -0.012), 0.1)
    xs = [0, 0.3, 0.7, 1.0, 1.25, 1.6, 2.2, 3.15]
    ys = [0.56, 0.52, 0.40, 0.12, -0.42, -0.72, -0.95, -1.0]
    line = lambda az: np.interp(np.abs(az), xs, ys)
    to = unit([0, -0.62, -1])
    def thick(az, el, t):
        a = np.abs(az)
        side = np.exp(-((a - 1.5) / 0.8) ** 2) * np.exp(-((el - 0.05) / 0.75) ** 2)
        front = np.exp(-((a - 0.5) / 0.45) ** 2) * sstep(0.3, 0.9, el)
        return (0.012 + 0.034 * side + 0.012 * front) * (0.55 + 0.45 * sstep(0.0, 0.4, t))
    g = pulled(S, line, unit([0, -0.1, -1]), thick, col, gather=to, n=int(96 * res), rows=int(24 * res ** 0.5), ridge=0.0016, nr=24)
    G_ = g.meta['grid'][::-1]
    lk = over(G_, int(24 * res), col, w=0.016, th=0.002, c=S.c, span=(0.08, 0.85), drift=0.6, taper=(0.1, 1, 0.1), lift=-0.0012, root=0.9)
    root = S.c + to * (S.rad(to[None])[0] + 0.006)
    return join([g, lk]), root


def tiara(F, col=GOLD, y=0.0):
    S = Scalp(F.sc, (0, 0.02, -0.01), 0.1)
    parts = []
    base = S.path([(-0.8, 0.95, 0.026), (-0.4, 1.0, 0.022), (0, 1.03, 0.018), (0.4, 1.0, 0.022), (0.8, 0.95, 0.026)], 16)
    parts.append(sweep(base, 0.0035, 6))
    c = base[8]; up = unit([0, 1, 0.25])
    def arch(i0, i1, h, r=0.0028):
        a, b = base[i0], base[i1]; m = (a + b) / 2 + up * h
        return sweep(spline([a, mix(a, m, 0.6) + (a - b) * 0.12, m, mix(b, m, 0.6) + (b - a) * 0.12, b], per=5), r, 5)
    parts += [arch(5, 11, 0.036), arch(2, 6, 0.022), arch(10, 14, 0.022), arch(0, 3, 0.012), arch(13, 15, 0.012)]
    parts.append(sweep(np.array([c, c + up * 0.036]), 0.0025, 5))
    parts.append(ball(c + up * 0.038, 0.005, 8))
    for i in (4, 12): parts.append(ball(base[i] + up * 0.024, 0.004, 6))
    m = join(parts).paint(col, 'gold')
    gem = ball(c + up * 0.016 + [0, 0, 0.002], (0.005, 0.007, 0.004), 8).paint('#3a8a50', 'gloss')
    return join([m, gem])


def body():
    return Body(h=1.68, k=1.0, hip=0.87, knee=0.47, ankle=0.075, shoulder=1.345, neck=1.385, headj=1.475, sw=0.17, hw=0.088, ua=0.265, fa=0.235, hand=0.9, fthick=0.9,
                pelvis=(0.16, 0.095, 0.105), belly=(0.132, 0.09, 0.085), waist=(0.112, 0.082, 0.075), chest=(0.138, 0.10, 0.09), top=(0.15, 0.07, 0.075),
                neckr=0.047, neckz=-0.008, delt=0.045, uar=(0.040, 0.032), far=(0.033, 0.024), thr=(0.08, 0.052), shr=(0.05, 0.032), calf=0.01,
                foot=(0.22, 0.08), bust=0.035, seat=0.012, trap=0.02, blend=0.9)


def gown(M, G, B, col=GREEN, bodice=None, trimc=GOLD, trimmat='gold', bmat='brocade', smat='velvet', flare=0.13, res=1.0):
    k = B.h / 1.68; y = lambda u: torso_y(G, u); wk = B.sw / 0.17
    nw = 0.082 * wk
    yf, yb = y(0.76), y(0.66)
    def neck(V):
        lim = np.where(V[:, 2] > -0.01, yf, yb)
        return np.maximum((np.abs(V[:, 0]) - nw - np.maximum(0, V[:, 1] - lim) * 0.2), lim - V[:, 1])
    waist = lambda V: y(0.38) - 0.085 * k * np.clip(1 - np.abs(V[:, 0]) / (B.belly[0] * 1.0), 0, 1) ** 1.1
    x1 = arm_x(G, 1.97)
    top = G.shell(lambda V: np.minimum.reduce([V[:, 1] - (y(0.38) - 0.13 * k), x1 - np.abs(V[:, 0]) - 0.025 * k * np.clip((V[:, 1] - B.shoulder) / 0.03, 0, 1), neck(V)]),
                  off=0.006 * k, col=col, mat=smat, th=0.005 * k, lip=0.01 * k, relax=4, disp=lambda V, n: wrinkles(V, (1, 0, 0), 16, 0.0015 * k) * np.exp(-((np.abs(V[:, 0]) - arm_x(G, 1)) / 0.08) ** 2))
    o = top.meta['open']
    bx = lambda V: np.minimum(B.sw * 0.80 + np.maximum(0, y(0.72) - V[:, 1]) * 2, 1) - np.abs(V[:, 0])
    bod = clip(o, np.minimum(o.v[:, 1] - waist(o.v), bx(o.v)))
    bod.v = bod.v + bod.n * 0.0015 * k; bod.paint(bodice or col, bmat); bod.meta = {}
    G.parts.append(bod)
    # neckline trim as a band following the cut
    for L in loops(o.f):
        P = o.v[L]
        if P[:, 1].mean() < y(0.6) or abs(P[:, 0].mean()) > 0.1: continue
        N = o.n[L]
        for _ in range(25): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0)); N = unit(0.5 * N + 0.25 * (np.roll(N, 1, 0) + np.roll(N, -1, 0)))
        Q = resample(np.concatenate([P, N], 1), 120, True); C, N = Q[:, :3], unit(Q[:, 3:])
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); X = unit(np.cross(N, T))
        # point X into the cloth
        from scipy.spatial import cKDTree
        tr = cKDTree(o.v); sgn = 1 if tr.query(C + X * 0.015)[0].mean() < tr.query(C - X * 0.015)[0].mean() else -1
        C = C + X * sgn * 0.008 * k
        C = B.sc.proj(C, 0.009 * k, it=10); N = B.sc.n(C, 0.015)
        for _ in range(10): C = 0.5 * C + 0.25 * (np.roll(C, 1, 0) + np.roll(C, -1, 0)); N = unit(0.5 * N + 0.25 * (np.roll(N, 1, 0) + np.roll(N, -1, 0)))
        C = np.concatenate([C, C[:1]]); N = np.concatenate([N, N[:1]])
        band_on(G, C, N, 0.018 * k, trimc, trimmat, 0.003 * k)
    # V waist band
    ang = np.linspace(-math.pi, math.pi, 97)
    pts, _ = G.on_trunk(np.full(97, y(0.34)), ang)
    yy = waist(pts); C, N = G.on_trunk(yy, ang, 0.012 * k)
    band_on(G, C, N, 0.02 * k, trimc, trimmat, 0.004 * k)
    sk = skirt(G, M, y(0.38), 0.012, col, smat, flare=lambda t: flare * k * t ** 1.4, off=0.004 * k, fold=0.014 * k, nf=14, rows=22, n=72, sim=dict(follow=0.9, stiff=0.10))
    # follow the V of the waist
    drop = (y(0.38) - waist(sk.v)) * (1 - sstep(0, 0.35, sk['t'])); sk.v[:, 1] -= drop
    return sk


def build(look='gown', res=1.0):
    M = Model('fiona_' + look)
    B = body(); B.rig(M)
    F = face(res)
    skin, G = body_for(B, SKIN, 9000, res)
    gown(M, G, B, res=res)
    pants(G, '#cfc4a8', 'linen', top=B.hip + 0.08, bottom=0.12, off=-0.004, wr=0)
    boots(G, '#3a2a1c', top=0.14, grow=0.004, tris=400)
    H, root = hair(F, res)
    at, hs = A([0, 1.556, 0.012]), 1.06
    r0 = root * hs + at
    path = [r0 + [0, 0.015, 0.02], r0 + [0, -0.03, -0.005], A([0, 1.40, -0.118]), A([0, 1.30, -0.128]), A([0, 1.20, -0.122]), A([0, 1.10, -0.118])]
    br = braid(path, 0.032, HAIR, tie=GREEN, tuft=0.07)
    pts = resample(spline(A(path), per=6), 6)
    names = M.chain('braid', 'head', pts, stiff=0.10, drag=0.12, grav=1.0, r=0.025, limit=1.3, fall=0.9)
    chain_w(br, names, pts, root='head')
    tie = sweep(np.array([r0 + [0, -0.005, 0.0], r0 + [0, -0.02, -0.004], r0 + [0, -0.035, -0.006]]), [0.024, 0.029, 0.026], 12).paint(GREEN, 'velvet').bind('head')
    M.meta['colliders'] = [dict(bone='chest2', a=[0, 1.15, -0.01], b=[0, 1.30, -0.01], r=0.095), dict(bone='neck', a=[0, 1.38, -0.01], b=[0, 1.46, -0.01], r=0.055)]
    finish(M, B, G, F, at, hs, SKIN, eye=EYE, girth=0.25, style='f', hair=[H, tiara(F)], extra=[br, tie], headR=0.12,
           look=dict(accent='#b8963a', scatter=[1.0, 0.45, 0.32]), classes={'brocade': {'scale': 11}, 'hair': {'scale': 10, 'rough': 0.5, 'bump': 0.6, 'alb': 0.3}, 'gold': {'rough': 0.4, 'metal': 0.8}})
    return M


if __name__ == '__main__':
    if 'face' in sys.argv:
        F = face(); H, _ = hair(F)
        sheet('/tmp/cast/out/fif.png', [F.mesh(), eyes(F.H, 20, **EYE), H, tiara(F)], (0, 0.0, 0.0), 0.7, views=((0, 3), (35, 5), (90, 3), (160, 10)), size=420)
    else: run(build, 'heroes', 'fiona', ['gown'])
