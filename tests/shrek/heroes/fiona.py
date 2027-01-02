"""Fiona: gown, bride, ogre and ogrebride."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'faces'))
from hero import *
from tailor import *
from groom import *
from scipy import ndimage
from likeness import seat_on, graft, even_edge
import locks
import fiona_head as HD
import fiona_hair

SKIN, OSKIN = HD.SKIN, '#7f8a2e'
HAIR, HAIR2, HAIRD = '#5a2412', '#7c3a1c', '#34140c'
GREEN, GOLD = '#1a4a20', '#a8843a'
EYE = dict(iris='#4a6e62', iris2='#8a9c7c', pupil=0.42, white='#e4dccf')
BROW = '#7a4024'

OSHAPE = '''
head/head-fat 1.0, head/head-round 1.0, head/head-age -1.0,
chin/chin-width 1.0, chin/chin-height 0.2, chin/chin-prominent 0.2,
neck/neck-double 1.2, neck/measure-neck-circ 1.4,
nose/nose-scale-horiz 1.0, nose/nose-volume 1.4, nose/nose-scale-depth -0.4, nose/nose-point-width 1.6, nose/nose-point-up 0.6,
nose/nose-nostrils-width 0.5, nose/nose-scale-vert -0.4, nose/nose-width1 0.8, nose/nose-width2 1.0, nose/nose-width3 1.0, nose/nose-curve-concave 0.5, nose/nose-trans-up 0.3,
mouth/mouth-scale-horiz 0.8, mouth/mouth-lowerlip-volume 0.9, mouth/mouth-upperlip-volume 0.5, mouth/mouth-trans-up 0.5, mouth/mouth-angles-up 0.3,
cheek/*-cheek-volume 1.3, cheek/*-cheek-inner 0.8,
eyes/*-eye-scale 1.2, eyes/*-eye-height2 0.8, eyes/*-eye-height1 0.4, eyes/*-eye-height3 0.5, eyes/*-eye-corner2-up 0.6, eyes/*-eye-trans-out 0.8, eyes/*-eye-push1-out 0.4,
eyebrows/eyebrows-trans-up 0.4,
hands/*-hand-fingers-diameter 1.5, hands/*-hand-fingers-distance 0.5, hands/measure-wrist-circ 1.4, hands/*-hand-fingers-length -0.3
'''


_seats = {}


def seat(og=False):
    if og not in _seats:
        c, I = HD.clay(); K = I['K']
        _seats[og] = seat_on(K.P, c, K.at, K.s, fade=(-0.165, -0.135), k=0.01, cell=0.004, box=0.2, low=-0.36)
    return _seats[og]


def yoke(H, og=False):
    return seat(og).yoke(H, drop=0.035, rows=6, tuck=0.003, lift=0.001, spread=0.2)


def human():
    P = HD.body(); settle_rig(P); S = seat()
    y = S.at[1]
    S.settle(P, y - 0.20, y - 0.115, 0.3, wide=(0.07, 0.12))
    return P, None


def head(P, og=False):
    S = seat(og)
    return graft('fiona_head', P, S, lambda prep: HD.portrait(1.1, prep), lambda H: yoke(H, og), faceR=0.185, reach=0.2)


def olayout():
    return Body(h=1.85, k=1.0, hip=0.74, knee=0.40, ankle=0.09, shoulder=1.335, neck=1.41, headj=1.49, headz=0.03,
                sw=0.28, hw=0.17, ua=0.29, fa=0.26, hand=1.35, fthick=1.35,
                pelvis=(0.32, 0.22, 0.24), belly=(0.31, 0.26, 0.22), waist=(0.27, 0.23, 0.19), chest=(0.28, 0.21, 0.19), top=(0.25, 0.13, 0.14),
                neckr=0.12, neckz=0.0, delt=0.105, uar=(0.105, 0.088), far=(0.088, 0.066), thr=(0.15, 0.105), shr=(0.10, 0.07), calf=0.015,
                foot=(0.28, 0.13), gut=0.04, seat=0.04, bust=0.06, trap=0.08, hunch=0.01, blend=1.6)


def ogre():
    B = olayout()
    P = Person({**mh.macro(0.15, muscle=0.3, weight=1, ideal=0), **mh.spec(OSHAPE)}, h=1.8)
    tidy_ears(P)
    retarget(P, B, eye=A([0, 1.66, 0.17]), head=1.62, hand=1.45, foot=(1.3, 1.2, 1.2), fingers=1.2, palm=1.1)
    conform_body(P, B.sculpt(feet=False), neck=0.0, keep=sstep(1.31, 1.44, P.v[:NB, 1]) * sstep(0.26, 0.16, np.abs(P.v[:NB, 0])))
    k = P.hk; L = lambda n: (P.lm(n) - P.o) / k
    b0 = P.v.copy(); W = P.head_warp()
    shape_profile(W, [(0.12, 1.0, 0.95, 0.95, -0.008, 0), (0.06, 1.03, 0.98, 1.0, -0.004, 0), (0.0, 1.05, 1, 1, 0, 0), (-0.035, 1.14, 1.02, 1.05, 0.004, 0),
                      (-0.07, 1.22, 1.06, 1.12, 0.008, 0.003), (-0.11, 1.22, 1.1, 1.15, 0.01, 0.004), (-0.14, 1.2, 1.1, 1.2, 0.01, 0.004), (-0.2, 1.2, 1.1, 1.2, 0.01, 0.003)])
    head_only(P, W); rigid_eyes(P, b0)
    W = P.head_warp()
    W.scale(L('nose') + [0, -0.004, -0.012], (0.05, 0.03, 0.05), (1.25, 1.15, 1.1))
    W.scale(L('seam') + [0, 0, -0.01], (0.07, 0.035, 0.06), (1.1, 1.05, 1.0))
    W.move(L('seam') + [0, -0.01, -0.02], (0.07, 0.06, 0.07), (0, 0, 0.006))
    W.move(L('chin') + [0, -0.004, -0.01], (0.06, 0.035, 0.06), (0, -0.002, 0.01))
    W.move(L('underchin') + [0, -0.01, -0.01], (0.12, 0.07, 0.1), (0, -0.015, 0.02))
    W.move(L('jawang'), (0.08, 0.08, 0.09), (0.01, -0.008, 0.006))
    W.move(L('cheek') + [-0.012, 0.018, 0], (0.04, 0.032, 0.045), (0.006, 0.004, 0.012))
    b1 = P.v.copy(); head_only(P, W); rigid_eyes(P, b1, 1.2, 2.0)
    o = P.o; H = lambda x, y, z: o + A([x, y, z]) * k
    def add(s):
        s.ell(H(0, -0.09, -0.07), A([0.078, 0.06, 0.075]) * k, k=0.08)
        s.cone(H(0, -0.08, -0.085), H(0, -0.2, -0.11), 0.072 * k, 0.095 * k, k=0.1)
        s.ell(H(0, -0.125, -0.035), A([0.058, 0.026, 0.045]) * k, k=0.05)
    s = union(P, None, add)
    keep = P.feature_keep(nose=0.9, lips=1.0, er=2.3)
    y = (P.v[:NB, 1] - o[1]) / k; z = (P.v[:NB, 2] - o[2]) / k
    reg = sstep(-0.34, -0.24, y) * sstep(-0.02, -0.08, y) * sstep(0.28, 0.17, np.abs(P.v[:NB, 0]))
    reg = reg * (1 - sstep(-0.03, 0.0, z) * sstep(-0.135, -0.11, y))
    blend_into(P, s, smooth(reg * (1 - keep), P.B.adj, 6, 0.5))
    reg = np.clip(P.w('head', 'neck')[:NB] * 1.5, 0, 1)
    P.relax(reg * (1 - keep) * P.outer(), it=12, taubin=True)
    P.relax(reg * (1 - keep) * P.outer(), it=4)
    bulb_nose(P, 0.006, (0.02, 0.016, 0.02), 0.003)
    settle_rig(P, B)
    soft_frames(P); set_rest(P, {'eyeBlink%': 0.1, 'mouthSmile%': 0.1})
    P.hinge = P.o + A([0, -0.035, -0.075]) * P.hk
    express(P, extra=lambda n, D, P: jaw_open(P, P.hinge, 0.25, (0, -0.003, 0.003)) if n == 'jawOpen' else D,
              gain=dict(smile=1.15, browUp=1.2, browDown=1.2, browIn=1.2, wide=0.8, funnel=0.8, pucker=0.9, sneer=0.8))
    return P, B


def person(form='human'):
    return ogre() if form.startswith('ogre') else human()


def ospots(T, q, g, L):
    P = T.P; head = T['head']
    c = cells(P * 70 + 3)
    sp = sstep(0.3, 0.1, c[:, 0]) * sstep(0.65, 0.9, c[:, 2])
    T.tint('#66602a', sp * 0.35 * (0.4 + 0.6 * (1 - head)))
    T.tint('#a8a444', sstep(0.0, 0.5, noise(P * 10, 3)) * 0.2)
    T.tint('#b08a50', g(L('seam') + [0, 0.004, 0], (0.05, 0.025, 0.04)) * 0.25 * head)


def skin(P, og, scalp=None):
    if og:
        return Skin(P, OSKIN, tex='young_caucasian_female2', detail=0.4, chroma=0.15, warm=0.15, lip='#a8705a', lipw=0.75, blush='#b08a44', blushw=0.45,
                    lid='#8a7a40', lidw=0.4, liner='#2a1a10', linerw=0.75, lowliner=0.3, socket=0.12, browc=BROW, broww=0.85, nail='#c0b080', mottle=0.04, extra=ospots, rough=0.08, scalp=scalp)
    return Skin(P, SKIN, tex='young_caucasian_female2', detail=0.35, chroma=0.4, warm=0.4, lip=None, blush='#d47a6c', blushw=0.0, linerw=0, lowliner=0, socket=0,
                nail='#dca49a', mottle=0.02, extra=even_edge(seat(), SKIN))


def face(og):
    if og:
        return dict(eye=EYE, iris=0.54, look=dict(scatter=[1.0, 0.62, 0.3], blush=[1.3, 0.75, 0.62], accent=GOLD),
                    teeth=dict(n=7, col='#ece2c8', size=1.0, jitter=0.04, square=0.55, drop=0.001, back=0.002),
                    lash=dict(length=0.6, col='#2a160c', lower=0.2, curl=0.6, liner=1.1),
                    brow=dict(pts=[(-0.022, 0.02), (-0.006, 0.027), (0.012, 0.029), (0.027, 0.019)], w=0.003, col=BROW, taper=(0.9, 1.0, 0.3), count=0, length=2.2, hairs=500))
    return dict(look=dict(scatter=[1.0, 0.45, 0.32], accent=GOLD))


# ------------------------------------------------------------------ hair
def hair(P, og=False):
    """Centre-parted hair swelling over the ears and gathered low at the back."""
    S = HeadSpace(P, s=P.hk * (1.1 if og else 1.0))
    g = Groom(S, HAIR, HAIR2, HAIRD, seed=3, c=(0, 0.015, -0.005))
    sc = g.scalp; c = g.c
    xs = [0, 0.25, 0.6, 0.85, 1.0, 1.2, 1.6, 2.3, 3.15]
    ys = [0.47, 0.45, 0.36, 0.15, -0.2, -0.55, -0.8, -0.95, -1.0] if not og else [0.47, 0.45, 0.37, 0.18, -0.15, -0.45, -0.65, -0.8, -0.85]
    line = lambda az: np.interp(np.abs(az), xs, ys)
    vol = 1.3 if og else 1.0
    def thick(az, el, t):
        a = np.abs(az)
        side = np.exp(-((a - 1.45) / 0.75) ** 2) * np.exp(-((el + 0.1) / 0.8) ** 2)
        front = np.exp(-((a - 0.55) / 0.45) ** 2) * sstep(0.2, 0.8, el)
        return (0.012 + 0.034 * side + 0.010 * front) * vol * (1 - 0.5 * sstep(0.75, 1, t))
    gd = unit([0, -0.6 if not og else -0.5, -1])
    G, T, az, el, w = pulled_grid(sc, line, unit([0, -0.05, -1]), thick, n=72, rows=20, gather=gd, edge=0.3, ridge=0.0012, nr=26, part=0.5, sweep_=0.2, sink=0.002)
    # let the sides fall past the jaw line
    low = sstep(0.0, -0.06, G[..., 1] - c[1]) * sstep(0.02, 0.2, T) * (1 - sstep(0.6, 1, T))
    G[..., 0] += np.sign(G[..., 0]) * 0.010 * vol * low
    G[..., 1] -= 0.012 * vol * low
    G[1:] = ndimage.gaussian_filter(G, (0.8, 0.8, 0), mode=('nearest', 'wrap', 'nearest'))[1:]
    goal = c + gd * (sc.rad(gd[None])[0] + 0.008)
    k = sstep(0.85, 1.0, T)[..., None]
    G = mix(G, goal + unit((G - goal) * [1, 1, 0.3]) * 0.02, k)
    ao = 0.7 + 0.3 * sstep(0, 0.3, T) - 0.25 * sstep(0.8, 1, T) - 0.12 * np.clip(-w, 0, 1)
    g.mass(G, cap1=True, var=0.14, f=700, root=0.4, extra=lambda X: X.__dict__.__setitem__('rough', X.rough + 0.3 * (1 - sstep(0, 0.2, X['t']))), sheen=0.0, clump=16, ao=ao, depth=0.8)
    g.layer(60, w=0.013, span=(0.08, 0.95), jitter=(0.1, 0.15), lift=0.0012, tile='lock', rows=12, taper=(0.3, 1.0, 0.4), drift=1.5, tone=1.05, var=0.08, ao=(0.85, 1.0), v=(0.1, 0.8))
    g.layer(40, w=0.012, span=(0.15, 0.85), jitter=(0.2, 0.2), lift=0.0025, rise=0.004, tile='wisp', rows=10, drift=2, tone=1.1, soft=True)
    g.goal = goal
    return g


def tiara(g, col='#c8a040', gem='#2f8a58', s=1.0, el=1.15):
    """An openwork crown of pointed arches."""
    sc = g.scalp
    def at(az, e, off=0.0): return g.on(sc.dir(az, e), off)
    azs = np.linspace(-0.95, 0.95, 25); base = at(azs, el - 0.12 * (azs / 0.95) ** 2, 0.002)
    base = ndimage.gaussian_filter1d(base, 1.5, axis=0, mode='nearest')
    parts = [sweep(base, 0.0032 * s, 6), sweep(base + [0, 0.006 * s, 0.001], 0.0022 * s, 5)]
    up = unit([0, 1, 0.18])
    def arch(i0, i1, h, r=0.003):
        a, b = base[i0], base[i1]; m = (a + b) / 2 + up * h * s; d = (b - a)
        C = spline(np.array([a, a + d * 0.05 + up * h * s * 0.5, m - d * 0.18 - up * h * s * 0.18, m, m + d * 0.18 - up * h * s * 0.18, b - d * 0.05 + up * h * s * 0.5, b]), per=5)
        return sweep(C, r * s, 6), m
    for i0, i1, h in ((8, 16, 0.042), (4, 10, 0.027), (14, 20, 0.027), (1, 6, 0.016), (18, 23, 0.016)):
        m, top = arch(i0, i1, h); parts.append(m); parts.append(ball(top + up * 0.002, 0.0042 * s * (0.6 + h * 12), 8, 5))
        mid = (base[i0] + base[i1]) / 2
        if h > 0.02:
            # inner curl
            for q in (-1, 1):
                d = (base[i1] - base[i0]) * q
                parts.append(sweep(spline(np.array([mid, mid + d * 0.22 + up * h * s * 0.25, mid + d * 0.12 + up * h * s * 0.5, mid + up * h * s * 0.55]), per=4), 0.0017 * s, 5))
    m = join(parts).paint(col, 'gold')
    c = base[12]
    gems = [ball(c + up * 0.016 * s + [0, 0, 0.003], (0.005 * s, 0.007 * s, 0.004 * s), 10, 6)]
    for i in (7, 17): gems.append(ball(base[i] + up * 0.011 * s + [0, 0, 0.003], 0.0035 * s, 8, 5))
    return join([m, join(gems).paint(gem, 'gloss')])


def coronet(g, col='#c8a040', gem='#2f8a58', s=1.0, el=1.12):
    """Fiona's tiara: a band carrying three pointed arches of flat gilt, with curls inside them."""
    sc = g.scalp
    azs = np.linspace(-0.8, 0.8, 33); base = g.on(sc.dir(azs, el - 0.1 * (azs / 0.8) ** 2), 0.001)
    base = ndimage.gaussian_filter1d(base, 2.5, axis=0, mode='nearest')
    up = unit([0, 1, 0.22]); out = unit((base - g.c) * [1, 0, 1])
    sec = np.array([(1, 0.5), (0.6, 1), (-0.6, 1), (-1, 0.5), (-1, -0.5), (-0.6, -1), (0.6, -1), (1, -0.5)])
    def bar(C, w, th=0.0016, n=None):
        C = np.asarray(C); n = unit((C - g.c) * [1, 0, 1]) if n is None else n
        return sweep(C, np.broadcast_to(w, len(C)) * s, up=n, ry=th * s, prof=sec)
    u = np.linspace(-1, 1, 33)
    parts = [bar(base + up * 0.003 * s, 0.0035 * (1 - 0.5 * np.abs(u) ** 3), 0.002)]
    def at(q): return np.array([np.interp(q, u, base[:, i]) for i in range(3)])
    def arch(q0, q1, h, w=0.0032):
        t = np.linspace(0, 1, 25); q = q0 + (q1 - q0) * t
        B = np.array([at(v) for v in q]); x = np.abs(t * 2 - 1)
        rise = (1 - x ** 1.6) ** 0.9 * 0.75 + 0.25 * np.sqrt(np.maximum(1 - x ** 2, 0))
        C = B + up * (h * s * rise)[:, None]
        return bar(C, w * (0.8 + 0.4 * (1 - x))), C[12]
    a, top = arch(-0.42, 0.42, 0.05, 0.0036); parts.append(a)
    parts.append(ball(top + up * 0.003 * s, (0.004 * s, 0.0055 * s, 0.003 * s), 10, 6))
    for sg in (1, -1):
        a, tp = arch(sg * 0.3, sg * 0.92, 0.03, 0.003); parts.append(a); parts.append(ball(tp + up * 0.002 * s, 0.0032 * s, 8, 5))
        # curls
        for q, h, r in ((0.17, 0.016, 0.008), (0.6, 0.011, 0.006)):
            c = at(sg * q) + up * h * s; side = unit(at(sg * q + 0.05 * sg) - at(sg * q))
            th = np.linspace(-1.6, 3.6, 16); rr = r * s * np.linspace(1.15, 0.35, 16)
            parts.append(bar(c + np.outer(np.cos(th) * rr, side) + np.outer(np.sin(th) * rr, up), 0.0018, 0.0013))
    c = at(0.0); parts.append(bar(np.array([c, c + up * 0.05 * s]), 0.0022))
    m = join(parts).paint(col, 'gold')
    f = unit((c - g.c) * [1, 0, 1])
    gems = [ball(c + up * 0.02 * s + f * 0.002, (0.005 * s, 0.0075 * s, 0.004 * s), 10, 6)]
    return join([m, join(gems).paint(gem, 'gloss')])


def ear(P, g=None):
    k = P.hk; o = P.o
    base = P.skull().hit(o + [0.6, 0.01 * k, -0.07 * k], (-1, 0, 0), 1.0)
    return ogre_ear(base + [0.04, 0.0, 0.04], (1, 0.3, 0.35), 0.085, 0.02, 0.04, OSKIN, '#8a5a34', bend=(0, 0.01, 0.0), face=(0.3, 0.15, 1), turn=0.3)


CLASSES = {'hair': {'scale': 9, 'rough': 0.5, 'bump': 0.5, 'alb': 0.25, 'sheen': 0.15}, 'gold': {'rough': 0.35, 'metal': 0.85}}


def make_bust(form='human'):
    og = form.startswith('ogre')
    if not og:
        F = HD.portrait(); F.bake(f'{WORK}/wip/th', 1024); F.meta['faceR'] = 0.17; F.bust('th', 1.0, 1.55); return
    P, B = person(form)
    g = hair(P, og); g.solid.append(tiara(g))
    kw = g.place()
    kw['extra'].append(ear(P)[0].both())
    bust(P, 't' + form[0], skin(P, og, g.scalp_paint(amt=0.8, reach=0.004)), faceR=0.17 * P.hk, classes=CLASSES, **kw, **face(og))


# ------------------------------------------------------------------ gowns
IVORY, ROSE = '#e6dfd0', '#c98a8c'


def gown(H, og, bride):
    T, F, P, M = H.T, H.F, H.P, H.M
    k = 1.35 if og else 1.0; wk = F.sw / 0.165
    y = T.y; col = IVORY if bride else GREEN; mat = 'silk' if bride else 'velvet'; trimc = '#c09a3c' if bride else GOLD
    kind = 'dots' if bride else 'cord'
    nw = 0.08 * wk * (1.05 if og else 1)
    yf, yb = y(0.80 if not og else 0.84), y(0.70 if not og else 0.80)
    rnd = 0.035 * k if bride else 0.008 * k
    def neck(V, lift=0.0):
        x = np.abs(V[:, 0]); fr = sstep(-0.06 * k, 0.06 * k, V[:, 2])
        lim = mix(yb, yf, fr) + (0.0 if bride else -0.02 * k * (1 - fr) * np.clip(1 - x / nw, 0, 1))
        if bride: lim = lim - 0.02 * k * np.clip(1 - x / nw, 0, 1) * fr + lift * fr * sstep(nw * 1.2, nw * 0.8, x)
        dx = x - nw - np.maximum(0, V[:, 1] - lim) * 0.05; dy = lim - V[:, 1]
        # rounded union of the two half planes
        q = np.stack([dx + rnd, dy + rnd], 1)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - rnd
    yw = y(0.30 if not og else 0.40); drop = 0.08 * (1.2 if og else 1)
    def dip(ang):
        a = np.abs((ang + math.pi) % TAU - math.pi)
        return drop * np.clip(1 - a / 1.25, 0, 1) ** 1.1 + drop * 0.6 * np.clip(1 - (math.pi - a) / 1.25, 0, 1) ** 1.1
    waist = lambda V: yw - dip(np.arctan2(V[:, 0], V[:, 2]))
    x1 = T.x(1.97); el = F.J['fore']; ar = F.J['arm']
    point = lambda V: (0.03 * k) * np.clip((V[:, 1] - ar[1]) / (F.far[1] * 1.1), 0, 1) ** 2
    field = lambda V: np.minimum.reduce([V[:, 1] - (waist(V) - 0.03 * k), x1 + point(V) - np.abs(V[:, 0]), neck(V)])
    armhole = lambda V: (F.sw * 0.92 + np.maximum(0, y(0.75) - V[:, 1]) * 1.5) - np.abs(V[:, 0])
    tw = 0.018 * k
    img_s = 0.11 * k
    emb = embroider('#9c8240', 'vine', img_s, 0.8, r=F.waist[0] * 1.1)
    emb2 = embroider('#cfc6b2', 'fleur', 0.14 * k, 0.5, depth=0.0005, rough=-0.1, r=F.waist[0] * 1.1)
    def along(V): return np.arctan2(V[:, 0], V[:, 2]) * 0.15 * k + V[:, 1]
    E = {}
    def bodice(X):
        V = X.P; dn = neck(V); dw = V[:, 1] - waist(V); da = armhole(V)
        de, le = E['neck'](V); dc, lc = E['cuff'](V)
        inside = sstep(-0.01, 0.01, da) * sstep(0, 0.004, dw)
        if bride:
            emb2(X)
        else:
            base = X.col.copy(); emb(X); X.col = mix(base, X.col, inside[:, None])
            # princess seams
            sx = np.abs(np.abs(V[:, 0]) - (F.waist[0] * 0.55 + (V[:, 1] - yw) * 0.12))
            sm = sstep(0.0025 * k, 0.0005, sx) * inside; X.shade(1 - 0.3 * sm); X.h -= sm * 0.001
        c, v = band_field(de + 0.002, tw)
        gilt(X, c, trimc, v, le, tw, kind)
        c, v = band_field(dw + tw * 0.5, tw); gilt(X, c, trimc, v, along(V), tw, kind)
        c, v = band_field(dc + 0.002, tw * 0.6); gilt(X, c, trimc, v, lc, tw * 0.6, 'rope')
    elbow = creases(el, (0.08 * k, 0.1 * k, 0.1 * k), (1, 0.3, 0.3), 110 / k, 0.0025 * k)
    pit = creases(ar + [-0.01, -0.07 * k, 0.05], 0.08 * k, (0.6, 1, 0.2), 90 / k, 0.002 * k)
    def disp(V, N):
        ax = np.abs(V[:, 0])
        return wrinkles(V, (1, 0.25, 0.2), 22 / k, 0.0022 * k) * np.exp(-((ax - el[0]) / (0.07 * k)) ** 2) + 0.002 * k * sstep(x1 - 0.1, x1, ax)
    top = T.cut(field, off=lambda V: (0.005 + 0.003 * sstep(F.sw, F.sw + 0.1, np.abs(V[:, 0]))) * k, col=col, mat=mat, th=0.004 * k, drape=8, disp=disp, relax=14,
                paint=Cloth(col, var=0.05, k=k, extra=chain(elbow, pit, bodice)), density=1.6)
    isn = lambda Q: Q[:, 1].mean() > y(0.6) and abs(Q[:, 0].mean()) < 0.05
    E['neck'] = edge_curve(T, top, isn); E['cuff'] = edge_curve(T, top, lambda Q: abs(Q[:, 0].mean()) > el[0])
    if bride: T.cut(lambda V: np.minimum.reduce([0.012 - neck(V), yf + 0.05 * k - V[:, 1], V[:, 2]]), off=0.003 * k, col=ROSE, mat='silk', th=0.002, paint=Cloth(ROSE, var=0.04), density=0.5)
    T.piping(top, 0.0025 * k, trimc, 'gold', pick=isn, n=4, step=0.015 * k)
    T.hide_where((P.v[:NB, 1] < yw) & (np.abs(P.v[:NB, 0]) < F.sw + 0.1))
    # skirt
    y0, y1 = yw + 0.02 * k, 0.015
    flare = (0.17 if bride else 0.12) * (0.9 if og else 1)
    def skirt_paint(X):
        V = X.P; ang = np.arctan2(V[:, 0], V[:, 2]); t = X['t']; r = np.hypot(V[:, 0], V[:, 2])
        dw = waist(V) - V[:, 1]
        if bride:
            embroider('#cfc6b2', 'fleur', 0.16 * k, 0.5, depth=0.0005, rough=-0.1)(X)
            half = (0.01 + 0.13 * t ** 1.1) * k * 1.3
            dx = np.abs(ang) * r - half
            ins = sstep(0.002, -0.002, dx) * (dw > 0)
            X.tint(ROSE, ins)
            base = X.col.copy(); embroider('#b07074', 'fleur', 0.12 * k, 0.6, depth=0.0004, rough=-0.1)(X); X.col = mix(base, X.col, ins[:, None])
            X.h -= ins * 0.002; X.shade(1 - 0.3 * sstep(0.012, 0, -dx) * ins)
            c, v = band_field(dx, tw); gilt(X, c * (dw > -tw), trimc, v, V[:, 1], tw, kind)
        c, v = band_field(dw + tw * 0.5, tw); gilt(X, c, trimc, v, along(V), tw, kind)
        X.tint(col, sstep(-tw * 0.5, -tw * 0.6, dw))
        # hem
        hm = V[:, 1] - y1; X.shade(1 - 0.12 * sstep(0.004, 0, np.abs(hm - 0.04 * k)))
        # long soft creases
        u = X['duv'][:, 0]; w_ = noise(np.stack([u * 14 / k, X.y * 1.2, np.zeros_like(u)], 1), 2)
        X.h += w_ * 0.006 * k * t; X.shade(1 + 0.06 * w_)
    def shape(A_, t):
        back = np.clip(-np.cos(A_), 0, 1)
        return (0.12 if bride else 0.03) * k * back ** 2 * t ** 2.5
    sk = skirt2(T, M, y0, y1, col, mat, flare=lambda t: flare * t ** 1.7, off=0.008 * k, fold=0.013 * k, nf=12, rows=22, n=72, lining=0.45, shape=shape,
                paint=Cloth(col, var=0.05, k=k, low=0.0 if bride else 0.12, loww=0.25, extra=skirt_paint), density=0.75 if bride else 0.5,
                sim=dict(follow=0.9, stiff=0.10))
    # waist cord
    belt = T.ring(yw, tw * 0.8, off=-0.001, th=0.003 * k, col=trimc, mat='gold', n=96, over=[sk, top], dip=dip, paint=Cloth(trimc, var=0.1, extra=lambda X: gilt(X, np.ones(X.n), trimc, np.clip(X['duv'][:, 1] / (tw * 1.3) * 2 - 1, -1, 1), X['duv'][:, 0], tw, kind)))
    belt.w = {}; belt.transfer(top, 6, what=('w',))
    # underthings for when the skirt lifts
    T.cut(lambda V: np.minimum.reduce([F.hip + 0.02 - V[:, 1], V[:, 1] - 0.1, F.sw + 0.05 - np.abs(V[:, 0])]), off=-0.012 * k, col='#cfc4a8', mat='linen', th=0, fine=False)
    shoe(T, '#d8ccb4' if bride else '#3a2a1c', top=F.ankle + 0.06, grow=0.006, tris=500, point=0.02, paint=Cloth('#d8ccb4' if bride else '#3a2a1c', var=0.1), density=0.3)
    return top, sk


def back_z(F, ys, x=0.0):
    sc = F.sculpt(arms=False); O = np.stack([np.full_like(ys, x), ys, np.full_like(ys, -1.5)], 1)
    return sc.hit(O, (0, 0, 1), 3)[:, 2]


def colliders(H, k):
    F, M, P = H.F, H.M, H.P
    y0, y1 = F.hip, F.shoulder
    r = min(F.chest[2], F.waist[2]) * 1.0
    M.meta['colliders'] = [dict(bone='chest2', a=[0, y0 + 0.6 * (y1 - y0), 0], b=[0, y1 - 0.05 * k, 0], r=F.chest[2] * 0.98),
                           dict(bone='chest', a=[0, y0 + 0.2 * (y1 - y0), 0], b=[0, y0 + 0.6 * (y1 - y0), 0], r=r),
                           dict(bone='neck', a=F.J['neck'] - [0, 0.03, 0], b=F.J['head'], r=min(F.neckr, 0.06 * k * 1.3) * 0.95)]
    if k > 1.2:
        for sg in (1, -1): M.meta['colliders'].append(dict(bone='chest2', a=[sg * F.sw * 0.5, y1 - 0.12, 0], b=[sg * F.sw * 0.5, y1 - 0.05, 0], r=F.chest[2] * 0.85))


def braid_on(H, g, og, tie):
    F, M = H.F, H.M; k = 1.4 if og else 1.0
    r0 = g.S.W(g.goal); r = (0.029 if isinstance(g, locks.Locks) else 0.034) * k
    L = 0.46 if not og else 0.5
    ys = r0[1] - np.linspace(0.08, L, 6)
    bz = back_z(F, ys); bz = np.minimum.accumulate(np.minimum(bz, r0[2] + 0.03))
    path = [r0 + [0, 0.02 * k, 0.02 * k], r0 + [0, -0.025 * k, -0.008]] + [A([0, yy, min(z - r * 0.9, r0[2] - 0.005 if i == 0 else 0)]) for i, (yy, z) in enumerate(zip(ys, bz))]
    path = np.array(path); path[2:, 2] = np.minimum.accumulate(path[1:, 2])[1:]
    pts = resample(spline(path[1:], per=8), 6)
    names = M.chain('braid', 'head', pts, stiff=0.10, drag=0.12, grav=1.0, r=r * 0.8, limit=1.3, fall=0.9)
    d = unit(path[2] - path[1])
    if isinstance(g, locks.Locks):
        L = locks.Locks(fiona_hair.AUBURN, fiona_hair.AUBURN2, seed=5, var=0.06)
        c0, d0, rt = locks.plaited(L, path, r, taper=0.62, tuft=0.09 * k)
        L.add(M, weigh=lambda m: chain_w(m, names, pts, root='head'), name='braid')
        band = lambda c, d, rr, ln: sweep(np.array([c - d * ln, c - d * ln * 0.6, c, c + d * ln * 0.6, c + d * ln]), np.array([0.85, 1.0, 0.96, 1.0, 0.85]) * rr, 16).paint(tie, 'velvet')
        end = band(c0, d0, rt * 0.95, rt * 0.55); chain_w(end, names, pts, root='head')
        H.extra += [end, band(r0 + d * 0.014 * k, d, 0.028 * k, 0.016 * k).bind('head')]
        return
    br, cd = plait(path, r, HAIR, HAIR2, tie=tie, tuft=0.09 * k, taper=0.62, n=7)
    chain_w(br, names, pts, root='head'); chain_w(cd, names, pts, root='head')
    cuff = sweep(np.array([r0 - d * 0.01 * k, r0 + d * 0.005 * k, r0 + d * 0.022 * k, r0 + d * 0.034 * k]), np.array([0.024, 0.031, 0.030, 0.026]) * k, 16).paint(tie, 'velvet').bind('head')
    H.extra += [br, cuff]; H.cards.append(cd)


def veil(H, g, og):
    """Tulle gathered at the crown and falling down the back."""
    F, M, S = H.F, H.M, g.S; k = 1.35 if og else 1.0
    rows, cols = 30, 36
    u = np.linspace(-1, 1, cols); t = np.linspace(0, 1, rows)
    sc = g.scalp
    # attachment arc over the crown
    top = S.W(g.on(sc.dir(u * 1.4, 1.05 - 0.6 * np.abs(u) ** 1.5), 0.006))
    c = S.W(g.c); hr = 0.13 * S.s
    ybot = F.hip - 0.25 if not og else F.hip - 0.1
    G = np.zeros((rows, cols, 3))
    for j in range(cols):
        a = u[j]
        # over the back of the head, then straight down
        mid = S.W(g.on(sc.dir(np.array([math.pi - a * 1.45]), np.array([0.25 - 0.2 * abs(a)])), 0.012))[0]
        low = S.W(g.on(sc.dir(np.array([math.pi - a * 1.5]), np.array([-0.35])), 0.02))[0]
        wdt = 0.36 * k
        end = A([math.sin(a * 1.2) * wdt * 1.1, ybot + 0.12 * k * abs(a) ** 2, -F.pelvis[2] - 0.16 * k + (1 - math.cos(a * 1.2)) * wdt])
        sh = A([math.sin(a * 1.2) * wdt * 0.75, F.shoulder - 0.12 * k, -F.chest[2] - 0.07 * k + (1 - math.cos(a * 1.2)) * wdt * 0.6])
        C = spline(np.array([top[j], mid, low, sh, mix(sh, end, 0.5), end]), per=10)
        G[:, j] = resample(C, rows)
    G = ndimage.gaussian_filter(G, (1.2, 1.5, 0), mode='nearest'); G[0] = top
    body = F.sculpt(arms=False)
    G = clear_of(G, body, 0.05 * k, it=5, fixed=4)
    # keep clear of the hair
    hs = S.sc; X = S.L(G.reshape(-1, 3)); d = hs.d(X); need = 0.05 - d; m_ = need > 0
    X[m_] += hs.n(X[m_]) * need[m_, None]; X = S.W(X).reshape(G.shape); X[0] = top
    G = ndimage.gaussian_filter(X, (1, 1, 0), mode='nearest'); G[0] = top
    TT, UU = np.meshgrid(t, u, indexing='ij')
    out = unit((G - [0, 0, 0.05]) * [1, 0, 1])
    G = G + out * (0.018 * k * np.sin(UU * 11 + TT * 2) * sstep(0.15, 0.7, TT))[..., None]
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    m = grid(G, uv=np.stack([UU * 0.4 * k, TT * L[-1]], -1)).outward(A([0, F.shoulder, 0.1]))
    m.paint('#f4f0e8', 'silk')
    edge = np.minimum(1 - np.abs(UU), (1 - TT) * 3)
    m.a['sss'] = (0.42 + 0.4 * sstep(0.06, 0.0, edge) + 0.2 * sstep(0.15, 0, TT)).ravel()
    m.a['mask'] = sstep(0.3, 0.05, edge).ravel()
    hang_sheet(M, G, 'veil', 'head', chains=3, segs=4, start=0.3, stiff=0.07, drag=0.15, grav=0.8, r=0.04 * k, limit=1.2, fall=0.85)(m)
    H.parts.append(('sheer', 'veil', m, dict(lods=(0.5, 0.25))))


def build(look='gown'):
    og, bride = look.startswith('ogre'), look.endswith('bride')
    P, B = person(look)
    F = Frame(P, B, k=1.2 if og else 1.0)
    L = F.shoulder - F.hip
    taut(F, F.hip + 0.3 * L, F.hip + 0.78 * L, 0.8)
    G = None if og else head(P, og)
    H = Hero('fiona_' + look, P, F); H.skin_density = (2.6, 0.8 if og else 1.4); H.graft = G
    if og: H.tongue = dict(sink=0.005, col='#9a4a50')
    gown(H, og, bride)
    crown_ = lambda g, f=tiara: f(g, '#d8d4cc', '#e8eef4', 0.85) if bride else f(g)
    if G:
        S = G['seat']; g = G['F'].groom.fit(S.at, S.s, S.clay); scalp = None
        H.extra.append(g.S.out(crown_(g, coronet)))
    else:
        g = hair(P, og)
        g.solid.append(crown_(g))
        scalp = g.scalp_paint(amt=0.8, reach=0.004)
        g.hide(H.T)
        g.place(H)
    k = 1.35 if og else 1.0
    colliders(H, k)
    if bride: veil(H, g, og)
    else: braid_on(H, g, og, GREEN)
    if og:
        e, C = ear(P)
        H.extra.append(add_ears(H.M, e, C, up=(0, 0, 0.3), down=(0, -0.4, -0.6)))
        H.jiggle('belly', 'spine', (0, 0.9, 0.12), (0, 0.92, 0.28), (0.24, 0.18, 0.2), 0.6, max=0.015, hz=3.2, gain=0.6)
        for s, sg in (('L', 1), ('R', -1)):
            c = P.lm('jawang', sg) + [-sg * 0.02, -0.02, 0.06]
            H.jiggle('jowl' + s, 'head', c, c, (0.07, 0.07, 0.08), 0.4, max=0.006, hz=5.0, gain=0.5)
    cl = dict(CLASSES); cl['silk'] = {'rough': 0.55, 'sheen': 0.8}; cl['velvet'] = {'sheen': 0.9, 'alb': 0.08}
    crown = P.v[:NB][:, 1].max()
    return H.build(skin(P, og, scalp), girth=0.8 if og else 0.2, style='ogre' if og else 'f', headR=0.19 if og else 0.12, faceR=0.17 * P.hk * 1.05 if og else None,
                   height=1.85 if og else 1.68, top=(0, crown + 0.02, P.J['head'][2]), classes=cl, **face(og))


if __name__ == '__main__':
    drive(build, 'heroes', 'fiona', ['gown', 'bride', 'ogre', 'ogrebride'], make_bust)
