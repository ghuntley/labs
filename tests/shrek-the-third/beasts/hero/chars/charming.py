"""Prince Charming."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from props import *
import hairdos as hd

ADAPTED = True
SKIN = '#c89070'
HAIR, HAIR2 = '#a47c3c', '#d8b46a'
LINE = hd.soft_line(40, 32, 8, -45)

def planes(c, p):
    """The chiselled planes of a leading man: hard cheekbones, a squared jaw and a straight nose."""
    F = lambda x, y: c.surf(x, y, 0.5)[2]
    with c.mirror():
        c.bump((0.052, -0.020, F(0.052, -0.020)), (0.018, 0.010, 0.03), 0.0025)
        c.bump((0.050, -0.060, F(0.050, -0.060)), (0.016, 0.022, 0.03), -0.0025)
        c.bump((0.066, -0.090, 0.0), (0.02, 0.016, 0.025), 0.003)
        c.bump((0.014, -0.114, F(0.014, -0.114)), (0.012, 0.012, 0.02), 0.002)
    c.bump((0, -0.016, F(0, -0.016)), (0.006, 0.016, 0.02), 0.0015)


HEAD = dict(W=0.074, crown=0.106, chin=-0.128, sq=2.4, jsq=2.7, cheekw=1.02, jaw=0.97, chinw=0.52, jawy=-0.094, taper=0.82,
            chinz=0.012, chinr=1.1, chinh=1.3, cleft=1.2, neck=0.058, extra=planes, seed=3, asym=0.7,
            ex=0.034, er=0.0175, brow=1.3, browy=0.022, cheek=1.0, cheeky=-0.027, cheekx=0.64, hollow=0.8, bone=1.3,
            ny=-0.046, nz=0.026, nw=0.017, ntip=0.010, nbridge=0.0095, nroot=0.009,
            my=-0.075, mw=0.031, muzzle=1.0, fold=0.5,
            eye=dict(up=19, lo=17, tilt=3, thick=0.13),
            mouth=dict(lip_u=0.0065, lip_l=0.009, full_u=0.003, full_l=0.0042, curve=0.0025, bow=0.2))


def face(sk, o, k):
    return human(HEAD, sk, o, k, SKIN, brows=dict(w=0.0037, col='#74522a', arch=0.004, tilt=0.001, asym=0.3), ears=0, hairline_=(LINE, '#7a5a2a'),
                 skin=dict(blushA=0.22, lipR=0.42, look=dict(age=0.25, stubble=0.06, moles=[(-0.040, -0.070)])), teeth=dict(stain=0.0, col='#eee8da', even=0.3))


def mane(fp):
    def build(c, W):
        c.loft([(-0.2, 0.135, 0.09, 0.135, -0.02), (-0.13, 0.122, 0.09, 0.125, -0.02), (-0.095, 0.102, 0.085, 0.110, -0.02), (-0.05, 0.106, 0.09, 0.118, -0.02),
                (0.0, 0.106, 0.095, 0.122, -0.02), (0.05, 0.094, 0.09, 0.108, -0.02), (0.09, 0.06, 0.07, 0.07, -0.02)], k=0.035)
        # the two swept waves rising off the forehead
        c.ell((0.036, 0.088, 0.062), (0.052, 0.040, 0.062), rot=(-10, 20, -20), k=0.035, sym=True)
        c.ell((0, 0.088, 0.03), (0.05, 0.03, 0.07), k=0.04)
    def wave(s, u, t, G, W):
        rad = norm((G - W.S.c) * A(1, 0, 1))
        return G + rad * (0.006 * np.sin(t * 12 + u * 5) * sstep(0.4, 0.7, t))[..., None]
    W, ps = hd.sculpt_falling(fp, build, lambda u: -0.125 + 0.03 * (1 - u) ** 2, LINE, vol=0.016, open_=lambda t: 52 + 22 * t, shape=wave, n=16, w=0.022, th=0.004, over=0.02, amp=0.004)
    return W


EYES = dict(iris='#3a6aa0', iris2='#7c9aa8', size=0.6)
BODY = dict(H=1.85, head=0.27, hair=0.03, sh=0.225, chest=(0.19, 0.135, 0.115), waist=(0.135, 0.098, 0.088), pecs=0.012, armr=(0.056, 0.046, 0.031))


def doublet(o, col, col2, gold, sleeve, sleeve2, hose, boot_, cuffc=None, drop=0.26):
    """Fitted doublet with a pale centre panel, gold fleurs and striped sleeves."""
    uv = body_uv(o.c); k = o.k
    tr = lambda key='edge', w=0.016: braid_trim(gold, '#6a4a1c', w, key=key, metal=0.6, pat='scroll')
    fl = lambda co: motif(gold, 0.11, 1.0, 0.5, 'fleur', co, 0.0012, 0.45)
    half = lambda y: (0.022 + 0.012 * np.clip((y - o.Y(0.3)) / 0.4, 0, 1)) * k
    sl = chain_(where(lambda t: np.ones(t.n), sleeve), stripes(sleeve2, 0.035, 0.4, coord=lambda t: np.abs(t.x) + 0.02 * np.sin(np.arctan2(t.y - o.ua[1], t.z - o.ua[2]) * 2)))
    top = o.top(garb(o.c, col, 'velvet', col2, 0.6, extra=[torso_only(fl(uv)), inset(sleeve, half, edge=gold, ew=0.008, metal=0.6), sleeves_only(sl), tr()]), 0.2, neck=o.high())
    gm = fabric(gold, 'brocade', 0.45, extra=[quilt(0.02, 0.7)], mask=0.5)
    o.collar(gm, 0.035, 0.006, opening=0.12, fold=0.5)
    o.hem(drape_mat(col, 'velvet', col2, 0.6, extra=[fl(None), inset(sleeve, 0.024 * k, edge=gold, ew=0.008, metal=0.6), tr('edge', 0.022)]), 0.23, drop, 0.06, 10, 0.006, a=(0.02, 2 * np.pi - 0.02), closed=False, inner=0.5)
    o.belt(leather('#3a2c24', 0.45), 0.22, 0.035, 0.022)
    o.cuff(gm, 0.9, 0.08, 0.014, 0.006)
    o.legs(fabric(hose, 'knit', extra=[folds(0.002, 60, (0, 1, 0.3), 3, 3, 0.08)]))
    o.boots(boot_, 0.9, cuff=0.06, cuffc=cuffc)
    return top


def navy(o):
    o.c.use(o.lk, 'hair'); doublet(o, '#26385e', '#30446c', '#b08c3c', '#6e7488', '#4a526c', '#5e6272', '#3a2e2a', '#4a3a32')


TABLE = dict(doublet=navy)


def build(looks):
    c = lead('charming', MALE, BODY, face, HEAD, SKIN, EYES, yoke=(0.85, 0.0, 0.9), draft=True)
    c.meta['face'] = dict(rest=dict(smileL=0.25, smileR=0.1, browUpL=0.15))
    c.ready()
    c.share('hair', lambda lk: wear_hair(c, lk, mane(c.fp), HAIR, HAIR2, (0.0, -0.13, 'hair', 1.4)))
    run(c, looks, TABLE)


if __name__ == '__main__':
    main({k: build for k in TABLE})
