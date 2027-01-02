"""Shrek: vest, helmet, groom and bath."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from hero import *
from tailor import *

SKIN = '#76852a'
TUNIC = '#bdb39a'
VEST = '#3f2d22'
EYE = dict(iris='#6a3a1c', iris2='#a06a34', pupil=0.42, white='#e6dccb')
LOOK = dict(scatter=[1.0, 0.62, 0.3], blush=[1.25, 0.78, 0.62], accent='#3a2614')
BROW = '#4a3a22'

SHAPE = '''
head/head-fat 1.0, head/head-round 1.0, head/head-age -1.0,
chin/chin-width 1.2, chin/chin-bones 0.8, chin/chin-height 0.4, chin/chin-prominent 0.4,
neck/neck-double 1.3, neck/measure-neck-circ 1.3,
nose/nose-scale-horiz 1.0, nose/nose-volume 1.3, nose/nose-scale-depth -0.5, nose/nose-flaring 0.2, nose/nose-point-width 1.5,
nose/nose-nostrils-width 0.6, nose/nose-scale-vert -0.3, nose/nose-width1 1.0, nose/nose-width2 1.0, nose/nose-width3 1.0, nose/nose-curve-concave 0.3, nose/nose-trans-up 0.2,
mouth/mouth-scale-horiz 1.0, mouth/mouth-lowerlip-volume 0.5, mouth/mouth-upperlip-volume -0.5, mouth/mouth-laugh-lines-in 1.0, mouth/mouth-trans-up 0.6,
cheek/*-cheek-volume 1.2, cheek/*-cheek-inner 0.8,
eyebrows/eyebrows-trans-forward 0.5, eyebrows/eyebrows-angle-down 0.3,
eyes/*-eye-scale 1.0, eyes/*-eye-height2 1.2, eyes/*-eye-height1 0.6, eyes/*-eye-height3 0.6, eyes/*-eye-bag 1.0, eyes/*-eye-trans-out 0.8, eyes/*-eye-push1-out 0.5,
forehead/forehead-trans-backward 0.4,
hands/*-hand-fingers-diameter 1.6, hands/*-hand-fingers-distance 0.6, hands/measure-wrist-circ 1.5, hands/*-hand-fingers-length -0.3
'''


def layout():
    return Body(h=2.2, k=1.0, hip=0.86, knee=0.47, ankle=0.11, shoulder=1.60, neck=1.70, headj=1.80, headz=0.05,
                sw=0.39, hw=0.2, ua=0.36, fa=0.33, hand=1.75, fthick=1.45,
                pelvis=(0.33, 0.25, 0.24), belly=(0.41, 0.36, 0.26), waist=(0.43, 0.37, 0.27), chest=(0.40, 0.27, 0.26), top=(0.33, 0.17, 0.2),
                neckr=0.17, neckz=0.0, delt=0.14, uar=(0.135, 0.112), far=(0.115, 0.088), thr=(0.175, 0.12), shr=(0.115, 0.085), calf=0.02,
                foot=(0.36, 0.17), gut=0.08, seat=0.04, pec=0.03, trap=0.13, hunch=0.03, blend=1.8)


EYE_AT = A([0, 2.0, 0.26])


def shape_head(P):
    k = P.hk; L = lambda n: (P.lm(n) - P.o) / k
    b0 = P.v.copy()
    W = P.head_warp()
    shape_profile(W, [(0.12, 0.98, 0.92, 0.95, -0.012, 0), (0.06, 1.03, 0.97, 1.0, -0.006, 0), (0.0, 1.04, 1, 1, 0, 0), (-0.035, 1.13, 1.02, 1.05, 0.006, 0),
                      (-0.07, 1.24, 1.08, 1.15, 0.012, 0.004), (-0.11, 1.34, 1.12, 1.3, 0.016, 0.006), (-0.14, 1.38, 1.15, 1.4, 0.016, 0.006), (-0.2, 1.4, 1.15, 1.4, 0.016, 0.004)])
    head_only(P, W); rigid_eyes(P, b0)
    W = P.head_warp()
    W.scale(L('nose') + [0, -0.004, -0.012], (0.05, 0.03, 0.05), (1.3, 1.2, 1.1))
    W.move(L('nose') + [0, 0.0, -0.005], (0.03, 0.022, 0.035), (0, 0.0, 0.004))
    W.scale(L('seam') + [0, 0, -0.01], (0.075, 0.035, 0.06), (1.15, 1.0, 1.0))
    W.move(L('seam') + [0, -0.01, -0.02], (0.07, 0.06, 0.07), (0, 0, 0.008))
    W.move(L('chin') + [0, -0.004, -0.01], (0.06, 0.035, 0.06), (0, -0.002, 0.016))
    W.move(L('sulcus'), (0.04, 0.012, 0.04), (0, 0, -0.004))
    W.move(L('underchin') + [0, -0.01, -0.01], (0.12, 0.07, 0.1), (0, -0.02, 0.025))
    W.move(L('jawang'), (0.08, 0.08, 0.09), (0.012, -0.01, 0.008))
    W.move(L('cheek') + [-0.012, 0.018, 0], (0.04, 0.032, 0.045), (0.005, 0.003, 0.012))
    W.move(L('browmid') + [0, 0.004, 0], (0.04, 0.022, 0.04), (0, 0.0, 0.006))
    b1 = P.v.copy(); head_only(P, W); rigid_eyes(P, b1, 1.2, 2.0)
    # fill the throat so the jaw runs into the chest
    o = P.o; H = lambda x, y, z: o + A([x, y, z]) * k
    def add(s):
        s.ell(H(0, -0.095, -0.075), A([0.094, 0.07, 0.085]) * k, k=0.1)
        s.cone(H(0, -0.08, -0.09), H(0, -0.2, -0.12), 0.09 * k, 0.115 * k, k=0.12)
        s.ell(H(0, -0.128, -0.035), A([0.065, 0.028, 0.05]) * k, k=0.06)
    s = union(P, None, add)
    keep = P.feature_keep(nose=0.9, lips=1.0, er=2.3)
    y = (P.v[:NB, 1] - o[1]) / k; z = (P.v[:NB, 2] - o[2]) / k
    reg = sstep(-0.34, -0.24, y) * sstep(-0.02, -0.08, y) * sstep(0.5, 0.36, np.abs(P.v[:NB, 0]))
    reg = reg * (1 - sstep(-0.03, 0.0, z) * sstep(-0.135, -0.11, y))
    blend_into(P, s, smooth(reg * (1 - keep), P.B.adj, 6, 0.5))
    reg = np.clip(P.w('head', 'neck')[:NB] * 1.5, 0, 1)
    P.relax(reg * (1 - keep) * P.outer(), it=12, taubin=True)
    P.relax(reg * (1 - keep) * P.outer(), it=4)
    # a rounder, heavier nose
    bulb_nose(P, 0.005, (0.022, 0.016, 0.02), 0.003)


def person():
    B = layout()
    P = Person({**mh.macro(1, muscle=0.6, weight=1, ideal=0), **mh.spec(SHAPE)}, h=2.0)
    tidy_ears(P)
    retarget(P, B, eye=EYE_AT, head=1.8, hand=1.62, foot=(1.45, 1.3, 1.3), fingers=1.22, palm=1.1)
    sc = B.sculpt(feet=False)
    conform_body(P, sc, neck=0.0, keep=sstep(1.56, 1.72, P.v[:NB, 1]) * sstep(0.36, 0.22, np.abs(P.v[:NB, 0])))
    shape_head(P)
    settle_rig(P, B)
    soft_frames(P)
    P.hinge = P.o + A([0, -0.035, -0.075]) * P.hk
    def extra(n, D, P):
        if n == 'jawOpen': return jaw_open(P, P.hinge, 0.27, (0, -0.004, 0.004))
        return D
    P.express(extra=extra, gain=dict(smile=1.15, browUp=1.2, browDown=1.2, browIn=1.2, wide=0.8, funnel=0.8, pucker=0.9, sneer=0.8))
    return P, B


def spots(T, q, g, L):
    P = T.P
    head = T['head']
    # freckled crown and shoulders
    c = cells(P * 55 + 3); c2 = cells(P * 110 + 9)
    zone = np.clip(sstep(0.03, 0.08, q[:, 1]) * head + (1 - head) * 0.6, 0, 1)
    sp = sstep(0.35, 0.1, c[:, 0]) * sstep(0.55, 0.8, c[:, 2]) + 0.6 * sstep(0.3, 0.1, c2[:, 0]) * sstep(0.6, 0.9, c2[:, 2])
    T.tint('#5c5a22', np.clip(sp, 0, 1) * zone * 0.55)
    T.tint('#a3a03c', sstep(0.0, 0.5, noise(P * 9, 3)) * 0.25)
    T.tint('#6c7a2a', sstep(0.0, 0.5, noise(P * 6 + 20, 3)) * 0.3)
    # warmer muzzle and lids
    T.tint('#9a8a48', g(L('seam') + [0, 0.004, 0], (0.05, 0.025, 0.04)) * 0.35 * head)
    T.tint('#a08c40', g(L('nose'), 0.02) * 0.4 * head)
    T.h += noise(P * 120, 2) * 0.00025


def skin(P, extra=spots):
    return Skin(P, SKIN, tex='middleage_caucasian_male', detail=0.5, chroma=0.15, warm=0.15, lip='#8f8458', lipw=0.7, blush='#a89a3a', blushw=0.4,
                lid='#7c7a34', lidw=0.4, liner='#2e2812', linerw=0.6, lowliner=0.3, socket=0.15, browc=BROW, broww=0.75, nail='#b5ad78', mottle=0.05, extra=extra, rough=0.1, mouth='#5a2020')


FACE = dict(eye=EYE, iris=0.5, look=LOOK,
            teeth=dict(n=7, col='#e4d8b4', size=1.05, jitter=0.1, square=0.5, gap=0.0, keep=7, drop=0.002, back=0.002),
            lash=dict(length=0.28, col='#2a2010', lower=0.0, liner=0.6, curl=0.3),
            brow=dict(pts=[(-0.024, 0.017), (-0.008, 0.024), (0.01, 0.026), (0.026, 0.018)], w=0.0042, col=BROW, taper=(0.9, 1.0, 0.4), count=40, bushy=0.2, length=2.0, wild=0.25, cw=0.3, hairs=420))


def ear(P):
    k = P.hk; o = P.o
    base = surf(P).cast(o + [0.6, 0.012 * k, -0.085 * k], (-1, 0, 0))[0][0]
    return ogre_ear(base - [0.012, 0, 0], (1, 0.38, 0.0), 0.105, 0.02, 0.042, SKIN, '#7a5230', bend=(0, 0.015, 0.0), face=(0.2, 0.15, 1), turn=0.3)


TONGUE = dict(sink=0.006, col='#9a4a50')


def make_bust(*a):
    P, B = person()
    e, C = ear(P)
    bust(P, 't', skin(P), extra=[e.both()], tonguekw=TONGUE, **FACE)


# ------------------------------------------------------------------ clothes
def neckline(V, r=0.235, drop=0.0):
    """Positive outside the round neck opening."""
    x, y, z = V[:, 0], V[:, 1], V[:, 2] - 0.06
    d = np.hypot(x, z * 0.95) - r
    # the opening dips in front
    lim = 1.74 - (0.09 + drop) * sstep(-0.1, 0.25, z)
    return np.maximum(d, lim - y)


def outfit(H, look):
    T, F, P, M = H.T, H.F, H.P, H.M
    clean = look == 'groom'
    tun = '#d8d0bc' if clean else TUNIC; vest = '#46321f' if clean else VEST
    dirt = 0.06 if clean else 0.3
    x1 = T.x(1.93); elbow = F.J['fore']
    # tunic body
    def tdisp(V, N):
        ax = np.abs(V[:, 0]); arm = sstep(0.42, 0.55, ax)
        el = np.exp(-((ax - elbow[0]) / 0.12) ** 2)
        return (wrinkles(V, (1, 0.25, 0.2), 11, 0.005) * arm * (0.3 + el) + 0.004 * noise(V * 4, 1) + 0.012 * sstep(1.3, 1.0, V[:, 1]) * (1 - arm)
                + 0.012 * arm + 0.006 * sstep(x1 - 0.2, x1, ax))
    def tpaint(X):
        ax = np.abs(X.x)
        X.tint('#8a7a60', sstep(x1 - 0.15, x1, ax + X.noise(12) * 0.05) * dirt)
        X.tint('#7d6c52', X.near((0, 1.15, 0.42), (0.3, 0.2, 0.3)) * sstep(-0.1, 0.4, X.noise(9, 4, 3)) * dirt * 1.2)
    tcloth = lambda **kw: Cloth(tun, var=0.06, grime=dirt, grimec='#8a7a66', folds=0.003, foldf=8, folddir=(1, 0.5, 1), k=1.3,
                                extra=chain(tpaint, creases(elbow, (0.14, 0.2, 0.2), (1, 0.3, 0.3), 70, 0.004), creases((0.42, 1.45, 0.1), 0.15, (0.6, 1, 0.2), 60, 0.004)), **kw)
    body = T.cut(lambda V: np.minimum.reduce([V[:, 1] - 1.02, x1 - np.abs(V[:, 0]), neckline(V)]), off=0.016, col=tun, mat='linen', th=0.01, drape=6, disp=tdisp, paint=tcloth(), density=0.8, fine=False)
    H.cards.append(fray(T, body, 0.02, '#a89e88', pick=lambda Q: abs(Q[:, 0].mean()) > 0.8, w=0.04, down=0.0, out=0.2))
    # skirt of the tunic
    by, tilt = 0.97, 0.06
    def pinch(A_, t):
        y = 1.22 + (0.66 - 1.22) * t; yb = by - tilt * np.cos(A_)
        return -0.022 * np.exp(-((y - yb) / 0.05) ** 2) + 0.012 * np.exp(-((y - yb - 0.09) / 0.05) ** 2)
    sk = T.hang(1.22, 0.66, rows=22, n=72, off=lambda t: 0.012 + 0.026 * np.minimum(1, t * 4), flare=lambda t: 0.03 * sstep(0.5, 1, t), hang=0.8, col=tun, mat='linen',
                fold=0.011, nf=13, th=0.01, hemwave=0.012, shape=pinch, lining=0.6, paint=tcloth(low=0.85, loww=dirt, lowc='#8a7860', seed=3), density=0.8)
    leg_skirt(sk, F, 0.95, 0.55, 0.7)
    H.cards.append(fray(T, sk, 0.03, '#a89e88', pick=lambda Q: Q[:, 1].mean() < 0.8, w=0.04, seed=2))
    # belt
    belt = T.ring(by, 0.06, off=0.004, th=0.014, col='#3e2a1c', tilt=tilt, over=[sk], n=72, paint=Cloth('#3e2a1c', var=0.15, edgewear=0.6, stitch=0.01, stitchc='#8a7050', k=1.2))
    c = belt.meta['at'](0.0, 0.004)
    fr = extrude(np.array([(-0.05, -0.042), (0.05, -0.042), (0.05, 0.042), (-0.05, 0.042)]), 0.014, 0.004, holes=[np.array([(-0.036, -0.028), (0.036, -0.028), (0.036, 0.028), (-0.036, 0.028)])])
    fr = join([fr, rbox((0.0, 0, 0.004), (0.04, 0.005, 0.005), 0.003, 1)]).tf((-12, 0, 0), c)
    T.stick(fr, belt, '#6e6458', 'metal', rigid=True)
    # leggings and boots
    legs = T.cut(lambda V: np.minimum.reduce([1.0 - V[:, 1], V[:, 1] - 0.14, 0.6 - np.abs(V[:, 0])]), off=0.008, col='#5e4424', mat='cloth', th=0, fine=False,
                 disp=lambda V, N: wrinkles(V, (0, 1, 0.2), 22, 0.005) * (np.exp(-((V[:, 1] - 0.47) / 0.1) ** 2) + np.exp(-((V[:, 1] - 0.22) / 0.06) ** 2)),
                 paint=Cloth('#5e4424', var=0.1, pattern=plaid_pat('#3a2a18', '#7a6a34', 0.11, 0.4, axis=F.J['shin']), low=0.4, loww=dirt, k=1.3,
                             extra=creases(F.J['shin'], (0.2, 0.12, 0.2), (0, 1, 0.3), 80, 0.004)), density=0.7)
    shoe(T, '#3a2a20', top=0.2, grow=0.018, toe=1.15, slouch=0.01, cuff=0.01, tris=1200)
    # vest
    def vf(V):
        x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]
        gap = 0.08 + np.maximum(0, y - 1.50) * 0.7 + np.maximum(0, 1.34 - y) * 0.4
        hem_ = 1.28 + 0.02 * sstep(0.1, 0.4, x) - 0.03 * sstep(0, -0.2, z)
        armh = np.hypot((y - 1.58) * 0.75, z - 0.02) - 0.19
        armh = np.maximum(armh, 0.34 - x)
        return np.minimum.reduce([y - hem_, np.maximum(x - gap, -z), armh, 0.48 - x, neckline(V, 0.275, 0.035)])
    vcloth = Cloth(vest, var=0.12, pattern=scales_pat('#5a4030', f=48, depth=0.004, contrast=0.7), edgewear=0.5, edgec='#6a4e3a', hem=0.016, hemc='#33241a', stitch=0.024, stitchc='#6e5640', k=1.4, rough=0.15)
    v = T.cut(vf, off=lambda V: 0.045 + 0.012 * sstep(1.5, 1.3, V[:, 1]), col=vest, mat='leather', th=0.018, drape=14, hide=False, relax=16, paint=vcloth, density=1.2)
    T.hide(vf, 0.05)
    # lacing
    (pl, pr), nn = T.front(v, [(0.105, 1.50), (-0.105, 1.50)], 0.004)
    mid, mn = T.front(body, [(0, 1.485)], 0.03); mid = mid[0]
    lace = join([cord([pl, mix(pl, mid, 0.5) - [0, 0.01, 0], mid], 0.007, '#2a1c14', 'leather'), cord([pr, mix(pr, mid, 0.5) - [0, 0.01, 0], mid], 0.007, '#2a1c14', 'leather'),
                 bow(mid, unit(mn[0] + [0, 0.2, 0.5]), 0.055, '#2a1c14', r=0.007, tails=1.8)])
    T.stick(lace, body, rigid=True)
    if clean:
        p, n = T.front(v, [(0.24, 1.5)], 0.02); T.stick(flower(p[0], n[0], 0.05), v, rigid=True)
    return body, sk, v


def flower(c, n, r, col='#f4efe4', mid='#e0a020', petals=8):
    out = [ball((0, 0, r * 0.1), (r * 0.35, r * 0.35, r * 0.22), 10, 6).paint(mid, 'plain')]
    for i in range(petals):
        a = i / petals * TAU; d = A([math.cos(a), math.sin(a), 0])
        out.append(ball(d * r * 0.6, (r * 0.45, r * 0.24, r * 0.07), 8, 4, R=rot(0, 0, math.degrees(a))).paint(col, 'plain'))
    return join(out).tf(look(n), c)


STEEL = '#6e7076'


def helmet(H):
    """A battered knight's helm, too small for the head, with a slotted visor on its own hinge."""
    P, M, T = H.P, H.M, H.T
    from scipy import ndimage
    S = HeadSpace(P, s=2.1)
    hv = S.L(P.v[:NB][(P.w('head')[:NB] > 0.3)]); top = hv[:, 1].max(); o = S.L(P.o); nose = S.L(P.lm('nose')); chin = S.L(P.lm('chin')); brow = S.L(P.lm('browmid'))
    c = A([0, o[1] + 0.0, o[2] - 0.085])
    sel = hv[hv[:, 1] > o[1] + 0.005]
    rx = np.abs(sel[:, 0]).max() + 0.014; rzf = sel[:, 2].max() - c[2] + 0.014; rzb = (c[2] - sel[:, 2].min()) + 0.014; ry = top - c[1] + 0.016
    # envelope of the head around the vertical axis
    q = hv - c; qa = np.arctan2(q[:, 0], q[:, 2]); qr = np.hypot(q[:, 0], q[:, 2])
    def env(y, a, dy=0.012, da=0.25):
        m = (np.abs(hv[:, 1] - y) < dy) & (np.abs((qa - a + math.pi) % TAU - math.pi) < da)
        return qr[m].max() if m.any() else 0.0
    # dome
    n, rows = 56, 16; az = np.arange(n) / n * TAU; t = np.linspace(0, 1, rows)
    front = np.cos(az)
    low = 0.10 + 0.30 * np.clip(front, 0, 1) ** 0.8 - 0.55 * np.clip(-front, 0, 1) ** 1.0
    EL = 1.55 + (low[None] - 1.55) * t[:, None]; AZ = np.broadcast_to(az, EL.shape)
    ce = np.cos(EL) ** 0.8; se = np.sign(np.sin(EL)) * np.abs(np.sin(EL)) ** 0.9
    D = np.stack([np.sin(AZ) * ce, se, np.cos(AZ) * ce], -1)
    R = np.stack([np.full_like(EL, rx), np.full_like(EL, ry), np.where(D[..., 2] > 0, rzf, rzb)], -1)
    G = c + D * R
    G = G + unit((G - c) * [1, 0, 1]) * (0.016 * sstep(0.75, 1, t)[:, None] * (0.3 + 0.7 * np.clip(-front, 0, 1))[None])[..., None]
    ridge = np.exp(-(np.sin(AZ) / 0.12) ** 2) * 0.007
    G = G + unit(G - c) * ridge[..., None]
    G = G + unit(G - c) * (0.002 * noise(G.reshape(-1, 3) * 25, 2)).reshape(EL.shape)[..., None]
    uv = np.stack([AZ * 0.1, t[:, None] * np.ones(n) * 0.16], -1)
    dome = grid(G, close_u=True, uv=uv, cap0=True).outward(c)
    rim = sweep(G[-1], 0.004, 6, closed=True)
    # visor: a pointed beak with slots
    nv, rv = 44, 12; va = np.linspace(-1.7, 1.7, nv); vt = np.linspace(0, 1, rv)
    VA, VT = np.meshgrid(va, vt); side = np.abs(va) / 1.7
    ytop = o[1] - 0.013 + 0.012 * side ** 2 + 0.014 * np.exp(-(va / 0.25) ** 2)
    ybot = chin[1] - 0.004 + (o[1] - 0.03 - chin[1] + 0.004) * side ** 1.8
    Y = ytop[None] + (ybot - ytop)[None] * VT
    E = np.array([[env(Y[i, j], VA[i, j]) for j in range(nv)] for i in range(rv)])
    E = ndimage.gaussian_filter(ndimage.maximum_filter(E, (5, 7), mode='nearest'), 2, mode='nearest')
    beak = np.clip(1 - np.abs(VA) / 1.2, 0, 1)
    RR = E + 0.012 + 0.034 * beak ** 2.5 * np.sin(np.pi * np.clip(VT * 0.75 + 0.2, 0, 1))
    RR = np.maximum.accumulate(RR, axis=0) * 0.5 + RR * 0.5
    VG = np.stack([c[0] + np.sin(VA) * RR, Y, c[2] + np.cos(VA) * RR], -1)
    vuv = np.stack([VA * 0.12, VT * 0.12], -1)
    vis = grid(VG[::-1], uv=vuv[::-1]).outward(c); vis.a['g'] = VA[::-1].ravel(); vis.a['m0'] = VT[::-1].ravel()
    def slots(X_):
        a = X_['g']; v = X_['m0']; ph = np.abs(((a / 0.2) % 1) - 0.5)
        sl = sstep(0.15, 0.1, ph) * sstep(0.2, 0.3, v) * sstep(0.8, 0.7, v) * (np.abs(a) < 1.25) * (np.abs(a) > 0.1)
        X_.tint('#0c0c0e', sl); X_.h -= sl * 0.006; X_.rough += sl * 0.5
    vr = join([sweep(VG[0], 0.004, 6), sweep(VG[-1], 0.004, 6)])
    hinge = A([0, o[1] + 0.005, c[2] - 0.01])
    M.bone('visor', S.W(hinge), 'head')
    bx = max(VG[0, -1, 0], rx) - 0.006
    boss = join([sweep(np.array([[bx - 0.02, hinge[1], hinge[2]], [bx + 0.006, hinge[1], hinge[2]]]), [0.014, 0.012], 14), ball((bx + 0.006, hinge[1], hinge[2]), 0.006, 8)]).both()
    paint = metal_paint(STEEL, wear=0.6, rust=0.25, dents=1.0, k=1.2)
    H.on_head(S.out(dome), paint, 1.0, th=0.008, uv='grid', grid=True, period=TAU * 0.1 * S.s).paint(STEEL, 'metal')
    H.on_head(S.out(rim), None).paint(hexc(STEEL) * 1.1, 'metal')
    vm = S.out(vis, 'visor').paint(STEEL, 'metal')
    T.piece(vm, paint=metal_paint(STEEL, wear=0.6, rust=0.25, dents=1.0, k=1.2, seed=4, extra=slots), density=1.4, th=0.008, uv='grid', grid=True, lining=1)
    T.piece(S.out(join([vr, boss]), 'visor').paint(hexc(STEEL) * 1.1, 'metal'))
    M.meta['visor'] = dict(bone='visor', open=-1.15)
    # hide the scalp under the dome
    q = S.L(P.v[:NB]) - c; el = np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2])); a_ = np.arctan2(q[:, 0], q[:, 2]) % TAU
    T.hidden |= el > np.interp(a_, az, low, period=TAU) + 0.12


def armour(H, body):
    """One pauldron, bracers and knee cops scavenged from a knight."""
    T, F = H.T, H.F; a = F.J['arm']; paint = lambda s=0: metal_paint(STEEL, wear=0.6, rust=0.3, dents=1.5, k=1.2, seed=s)
    # pauldron on the left shoulder: three overlapping lames
    for i, (x0, x1, r) in enumerate(((0.36, 0.50, 0.185), (0.47, 0.56, 0.172), (0.53, 0.61, 0.162))):
        rows, n = 8, 28; t = np.linspace(0, 1, rows); th = np.linspace(-1.9, 1.9, n)
        TT, TH = np.meshgrid(t, th, indexing='ij')
        if i == 0:
            ang = TT * 1.45
            xx = a[0] + 0.10 - np.cos(ang) * 0.17; rr = r * np.sin(ang) + 0.01
        else: xx = x0 + (x1 - x0) * TT; rr = r * (0.95 + 0.1 * TT)
        G = np.stack([xx + 0 * TH, a[1] + 0.02 + np.cos(TH) * rr, a[2] + np.sin(TH) * rr * 1.05], -1)
        m = grid(G, uv=np.stack([TH * r, TT * 0.15], -1)).outward(a + [0.1, -0.05, 0])
        m.bind({'armL': 0.75, 'clavL': 0.25} if i == 0 else {'armL': 1.0})
        T.piece(m.paint(STEEL, 'metal'), paint=paint(i), th=0.008, uv='grid', grid=True, density=0.8)
        T.piece(sweep(G[-1], 0.007, 5).paint(hexc(STEEL) * 1.1, 'metal').bind(dict((k, v[0]) for k, v in m.w.items())))
    # bracers
    br = T.tube(T.x(1.35), T.x(1.92), rows=8, n=28, off=0.05, flare=lambda t: 0.012 * (1 - t) + 0.008 * t ** 3, col=STEEL, mat='metal', th=0.008, paint=paint(5), density=0.8)
    # knee cops
    kn = F.J['shin']; prof = [(0.0, 0.07), (0.05, 0.062), (0.09, 0.04), (0.115, 0.01), (0.125, -0.01)]
    kc = lathe(spline(A(prof) * 0.85, per=3)[::-1], 20, sz=1.15).tf((90, 0, 0), kn + [0, 0.0, F.thr[1] * 0.8])
    kc.outward(kn); kc.bind({'shinL': 0.6, 'thighL': 0.4})
    T.piece(kc.paint(STEEL, 'metal'), paint=paint(7), th=0.008, mirror=True, density=0.7)
    T.tube(kn[1] + 0.03, kn[1] - 0.03, rows=2, n=20, off=0.016, col='#3a2a20', mat='leather', limb='leg', th=0.006)


def mud_mask(V):
    n = noise(V * 3.5, 3); drip = noise(V * [9, 2.2, 9] + 5, 2)
    return sstep(1.40, 1.33, V[:, 1] + n * 0.16 + drip * 0.07) * sstep(0.8, 0.62, np.abs(V[:, 0]) + n * 0.1)


def muddy(X, q, g, L):
    spots(X, q, g, L)
    m = mud_mask(X.P)
    W = X.P + noise(X.P * 30, 2)[:, None] * 0.012
    cc = cells(W * 22); zone = sstep(0.0, 0.35, noise(X.P * 5 + 11, 2))
    sp = sstep(0.32, 0.16, cc[:, 0]) * sstep(0.65, 0.8, cc[:, 2]) * zone * (1 - X['head'] * 0.5)
    smear = sstep(1.75, 1.4, X.y) * sstep(0.2, 0.4, noise(X.P * [7, 4, 7] + 2, 3)) * 0.8 * (np.abs(X.x) < 0.6)
    hands = sstep(1.0, 1.12, np.abs(X.x) + noise(X.P * 12, 2) * 0.08)
    sp = np.maximum.reduce([sp, smear, hands]) * (1 - sstep(0.03, 0.01, np.minimum(X['dup'], X['dlo'])))
    m = np.clip(np.maximum(m, sp), 0, 1)
    dry = sstep(-0.1, 0.4, noise(X.P * 6 + 30, 3))
    mc = mix(np.tile(hexc('#4a3624'), (len(m), 1)), np.tile(hexc('#6a523a'), (len(m), 1)), dry[:, None]) * (0.9 + 0.2 * noise(X.P * 18, 3))[:, None]
    X.tint(mc, m); X.h += m * (0.0015 + 0.002 * noise(X.P * 16, 3)); X.rough -= m * (0.16 - 0.2 * dry)


def bare(P):
    """Smooth away anatomical detail for the bath."""
    V = P.v[:NB]; w = np.clip(smooth(np.maximum(P.mask('aureolae'), P.mask('genitals'))[:NB], P.B.adj, 8, 0.7) * 4, 0, 1)
    w = np.maximum(w, sstep(1.15, 1.0, V[:, 1]) * sstep(0.6, 0.75, V[:, 1]) * (np.abs(V[:, 0]) < 0.5))
    S = smooth(V, P.B.adj, 25, 0.6, 1 - w); body_push(P, S - V)


def build(look='vest'):
    P, B = person()
    if look == 'bath': bare(P)
    F = Frame(P, B, k=1.3)
    H = Hero('shrek_' + look, P, F); H.tongue = TONGUE; H.skin_density = (2.2, 0.6 if look != 'bath' else 0.9)
    sk = skin(P); fn = None
    if look == 'bath':
        sk = skin(P, muddy)
        def fn(m):
            mm = mud_mask(m.v)
            m.v = m.v + m.n * (mm * (0.006 + 0.006 * noise(m.v * 9, 2)))[:, None]
    else:
        body, _, _ = outfit(H, look)
    if look == 'helmet':
        helmet(H); armour(H, body)
    else:
        e, C = ear(P)
        H.extra.append(add_ears(H.M, e, C, up=(0, 0, 0.3), down=(0, -0.4, -0.7)))
    H.jiggle('belly', 'spine', (0, 1.05, 0.2), (0, 1.08, 0.4), (0.36, 0.28, 0.3), 0.8, max=0.025, hz=3.0, gain=0.8)
    for s, sg in (('L', 1), ('R', -1)):
        c = P.lm('jawang', sg) + [-sg * 0.03, -0.03, 0.08]
        H.jiggle('jowl' + s, 'head', c, c, (0.09, 0.09, 0.1), 0.5, max=0.008, hz=5.0, gain=0.6)
    return H.build(sk, girth=1.0, style='ogre', headR=0.24, faceR=0.33, height=2.2, top=(0, 2.2, 0.08), skin_fn=fn,
                   classes={'linen': {'scale': 7, 'bump': 0.8}, 'skin': {'scale': 9, 'bump': 0.35}, 'leather': {'scale': 5, 'bump': 0.4, 'rough': 0.6}}, **FACE)


if __name__ == '__main__':
    drive(build, 'heroes', 'shrek', ['vest', 'helmet', 'groom', 'bath'], make_bust)
