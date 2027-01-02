"""Fiona's head in her human form."""
import sys, os, math, functools
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit')]
from mask import *
import mh
from person import Person
from likeness import Likeness

SHAPE = '''
head/head-invertedtriangular 0.6, head/head-oval 0.6, head/head-age -0.6,
chin/chin-width 0.1, chin/chin-height -0.3, chin/chin-bones -0.4,
cheek/*-cheek-bones 0.5, cheek/*-cheek-volume 0.6, cheek/*-cheek-trans-up 0.3,
nose/nose-scale-horiz -0.45, nose/nose-scale-vert -0.25, nose/nose-scale-depth -0.1, nose/nose-volume -0.45, nose/nose-point-up 0.1, nose/nose-hump -0.4, nose/nose-trans-up 0.3,
mouth/mouth-trans-up 0.4, mouth/mouth-scale-horiz 0.3,
eyes/*-eye-scale 1.4, eyes/*-eye-trans-out 0.4, eyes/*-eye-bag -0.6,
eyebrows/eyebrows-trans-up 0.3,
torso/measure-waist-circ -0.5, torso/measure-shoulder-dist -0.2, neck/measure-neck-circ -0.3,
hands/*-hand-fingers-diameter -0.4
'''
HS = 1.0
ER = 0.0178
MW = 0.0262


def body():
    from hero import centre_trunk, tidy_ears
    P = Person({**mh.macro(0, ideal=1, weight=-0.1), **mh.spec(SHAPE)}, h=1.68, prop=dict(head=1.08))
    centre_trunk(P, 1.55); tidy_ears(P)
    return P


@functools.lru_cache(None)
def clay():
    from hero import shape_profile, head_only, rigid_eyes
    P = body(); k = P.hk; L = lambda n: (P.lm(n) - P.o) / k
    b0 = P.v.copy(); W = P.head_warp()
    # a longer, heart-shaped face
    shape_profile(W, [(0.12, 1.0), (0.04, 1.0), (0.0, 1.0), (-0.025, 1.01, 1, 1, 0.0), (-0.055, 0.99, 1, 1, 0.0), (-0.085, 0.97, 1, 1, 0.002), (-0.11, 0.97, 1, 1, 0.003), (-0.16, 1.0)], below=(-0.12, -0.2))
    W.move(L('cheekin') + [0.012, 0.008, 0], (0.04, 0.03, 0.045), (0.002, 0.002, 0.003))
    head_only(P, W); rigid_eyes(P, b0, 1.2, 2.4)
    K = Likeness(P, HS)
    # longer below the nose, narrower through the jaw, higher cheekbones
    W = mh.Warp()
    W.profile([(0.2, 0.98), (0.03, 0.98), (0.0, 0.98), (-0.025, 0.985), (-0.05, 0.975, 1, 1, 0, -0.001), (-0.07, 0.96, 1, 1, 0, -0.002), (-0.1, 0.98, 1, 1, 0, -0.003), (-0.14, 0.99, 1, 1, 0, -0.002), (-0.18, 1.0)])
    W.move(K.lm['cheekin'] + [0.012, 0.006, -0.005], (0.04, 0.03, 0.045), (0.0015, 0.0015, 0.002))
    W.move(K.lm['cheek'] + [-0.01, 0.0, 0], (0.035, 0.03, 0.04), (0.001, 0, 0.003))
    K.warp(W, lambda V: sstep(-0.2, -0.15, V[:, 1]) * sstep(0.16, 0.12, np.abs(V[:, 0])))
    c = K.clay(soft=4, muzzle=(0.034, 0.012, 0.019, 0.002))
    lm = K.lm
    eye = K.eye + [0, 0, -0.002]
    my = lm['seam'][1] + 0.001
    tip = lm['tip']; nos = lm['nos']
    # a crisper underside to the nose
    c.push(tip + [0, -0.014, -0.012], (0.012, 0.007, 0.012), -0.0015)
    c.both(lambda c: c.push(lm['ala'] + [-0.002, 0.002, 0.002], (0.008, 0.008, 0.01), 0.0012))
    I = dict(my=my, eye=eye, tip=tip, nos=nos, ala=lm['ala'], lm=lm, K=K)
    return c, I


def _dims():
    _, I = clay(); return I['lm']['crown'][1], I['lm']['menton'][1]


def __getattr__(n):
    if n == 'CROWN': return _dims()[0]
    if n == 'CHIN': return _dims()[1]
    raise AttributeError(n)


def head(res=1.1):
    c, I = clay(); lm = I['lm']; crown, chin = _dims()
    MY = I['my']
    ch = wrap_for(c, chin, crown, 0.085, zc=-0.005, neck=-0.165, zn=-0.03, tilt=30)
    eye = dict(c=I['eye'], r=ER, yaw=6, up=21, lo=15.5, w_in=60, w_out=66, tilt=6, thick=0.09, low_th=0.35, lid_up=26, lid_lo=14, crease=0.4, bulge=0.4, hood=0.02, up_pw=0.85, lo_pw=0.9, up_pk=0.45, lo_pk=0.62, reach=(1.6, 1.6, 1.3), e_in=0.8)
    mouth = dict(y=MY, w=MW, curve=0.0013, lip_u=0.007, lip_l=0.0092, full_u=0.003, full_l=0.0038, bow=0.1, tub=0.05, curve2=0.0004, prof=(0.0, 0.55, 0.9, 1.0, 0.75, 0.35), spill=0.8, sink=0.3, reach=(1.45, 0.013, 0.022), depth=0.045, cav=0.014, roll=0.0028, back=0.006, arch=(0.85, 0.9, 2.4), taper_l=0.75)
    jaw = dict(hinge=(0, -0.03, -0.005), open=0.023, gape=0.012, neck=((0, chin - 0.02, 0.0), (0, 1, 0.6)), neck_w=0.025, corner=0.4, slide=0.35)
    ex = I['eye'][0]
    L = dict(eye=I['eye'], tip=I['tip'], nos=I['nos'], ala=I['ala'], cheek=c.on(ex + 0.008, -0.032), brow=c.on(ex, 0.024), brow_in=c.on(0.013, 0.0205), brow_out=c.on(0.056, 0.021), chin=c.on(0, chin + 0.016), crown=(0, crown, 0))
    return Mask(c, ch, eye, mouth, jaw, res=res, chin=(0, chin, lm['menton'][2]), lm=L)


SKIN = '#cc9a80'
RIG = dict(square=0.5, gain=dict(smile=0.9, frown=0.9, spread=0.7, upperUp=0.75, lowerDown=0.7, stretch=0.75, pucker=0.9, sneer=0.6), reach=1.1, brow_k=0.9, rim=0.4)
LINE = [(0, 30), (20, 29), (40, 22), (55, 10), (65, -4), (80, -16), (110, -30), (150, -50), (180, -58)]


def makeup(T):
    R = T.face.R; ec, er = R.ec, R.er
    # a soft warm shadow over the lids and a little colour high on the cheeks
    T.tint('#b08070', T.g(ec + [0.004, er * 0.7, er * 0.6], (er * 1.5, er * 0.6, er * 1.2)) * 0.18)
    T.tint('#d08070', T.g(R.cheek + [0.006, 0.004, 0], (0.025, 0.018, 0.03)) * 0.18)


def hair(n=1.0):
    import fiona_hair
    c, I = clay()
    return fiona_hair.style(c, n=n)


def portrait(res=1.1, prep=None, groom=True):
    from portrait import Portrait
    import fiona_hair
    H = head(res)
    if prep: prep(H)
    F = Portrait(H, dict(col=SKIN, edge=SKIN, col2='#cf9c84', col2w=0.4, mottle=0.025, grain=0.012, lip='#b0625c', lipw=0.72, uplip=0.95, lipsoft=(1.06, 0.82), liprough=0.4, lipdark=0.3, liplines=0.8,
                         blush='#d47a6c', blushw=0.3, nosew=0.45, chinw=0.3, shade='#96604f', form=0.3, socket=0.05, lid='#b08478', lidw=0.2, lowlid=0.2,
                         liner='#2e1a12', linerw=0.7, linert=0.12, lowliner=0.12, water='#b88a80', crease=0.22, fold=0.06, under=0.14, corner=0.3, nostril='#5a2c24', nosr=0.0038, nosw=0.75, nosdown=True,
                         rough=0.52, tzone=0.07, pores=0.55, real=0.6, realtone=0.6, zones=0.6, wrinkle=0.45, freckles=0.35, freckc='#a87050', broww=0.8),
                 RIG, eye=dict(iris='#4c6e80', iris2='#80907a', size=0.52, pupil=0.36, white='#e2d9ce', flesh='#b88070', veins=0.15),
                 look=dict(scatter=[0.34, 0.15, 0.09], deep=[1.0, 0.35, 0.2], wrap=1.2, bleed=0.6, spec=0.75, sheen=0.4, pores=18, pore=0.28, wrinkle=2.5, fill=0.7, depth=1.2, form=0.18, warm=0.25))
    F.paints.append(makeup); F.meta['faces'] = fiona_hair.FACES; F.meta['rest'] = dict(smile=0.06)
    F.brows([(0.013, 0.0205), (0.026, 0.0235), (0.042, 0.0255), (0.057, 0.021)], 0.0022, '#74402a', taper=(0.85, 1.0, 0.3), hairs=700, length=2.6, angle=0.15, wild=0.04,
            strands=0, fill=1.0, hw=0.07, neat=0.8)
    F.teeth(n=7, h=0.009, col='#dcd2c0', gum='#a05a5a', jitter=0.04, square=0.65, gap=0.015, drop=0.3, lift=0.0, stain=0.4, curve=0.15)
    F.tongue('#a85a5c')
    F.lashline(0.4, '#2a1a10', lower=0.0, curl=0.3, flare=0.7, line=0.7, n=0, wing=0.08, droop=0.15)
    F.tearline('#c89888', '#b07068')
    if groom:
        g = F.groom = hair()
        F.over.append(fiona_hair.scalp(g.c, LINE))
        F.occluders += g.shells
        F.after.append(g.wear)
    return F


if __name__ == '__main__':
    F = portrait(); F.bake(f'{WORK}/wip/tf', 1024); F.meta['faceR'] = 0.17; F.bust('tf', HS, 1.55)
