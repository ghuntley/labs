"""Shrek's head."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit'))
from mask import *

EX, ER = 0.040, 0.0180
MY, MW = -0.083, 0.054
CROWN, CHIN = 0.092, -0.152


def clay():
    c = Clay(0.018)
    #        y      half   front   back
    c.form([(-0.34, 0.120, 0.070, -0.170), (-0.27, 0.120, 0.075, -0.170), (-0.22, 0.120, 0.080, -0.168),
            (-0.185, 0.118, 0.084, -0.162), (-0.155, 0.112, 0.092, -0.152), (-0.128, 0.106, 0.110, -0.142),
            (-0.098, 0.103, 0.122, -0.132), (-0.070, 0.102, 0.124, -0.124), (-0.040, 0.099, 0.118, -0.118),
            (-0.012, 0.094, 0.105, -0.114), (0.012, 0.090, 0.101, -0.110), (0.037, 0.085, 0.093, -0.103),
            (0.060, 0.076, 0.078, -0.091), (0.077, 0.062, 0.058, -0.074)], e=2.3, eb=2.2, top=(0.092, -0.010), soft=0.005)

    def side(c):
        c.ell((0.055, -0.048, 0.086), (0.039, 0.035, 0.037), k=0.026)        # cheek apple
        c.ell((0.066, -0.093, 0.060), (0.035, 0.042, 0.058), k=0.03)         # jowl
        c.tube([(0.012, 0.024, 0.096), (0.038, 0.029, 0.095), (0.065, 0.026, 0.074)], [0.011, 0.014, 0.010], k=0.016)   # brow ridge
        c.ell((EX, -0.003, 0.118), (0.025, 0.017, 0.023), k=0.015, op='sub')   # socket
        c.ell((0.042, -0.024, 0.093), (0.022, 0.009, 0.012), k=0.016)
    c.both(side)
    c.ell((0, 0.018, 0.096), (0.017, 0.017, 0.012), k=0.017)
    c.ell((0, -0.121, 0.110), (0.054, 0.033, 0.040), k=0.023)                # chin
    c.ell((0, -0.080, 0.110), (0.066, 0.036, 0.044), k=0.023)                # muzzle
    c.brush(0, -0.106, (0.04, 0.013), -0.002)
    c.cone((0, 0.017, 0.099), (0, -0.024, 0.133), 0.0145, 0.0215, k=0.017)   # nose
    tip = A([0, -0.032, 0.143])
    c.ell(tip, (0.032, 0.021, 0.024), k=0.013)
    nos = A([0.015, -0.053, 0.143])

    def wing(c):
        c.ell((0.027, -0.039, 0.132), (0.016, 0.014, 0.018), k=0.010)
        c.ell(nos, (0.0068, 0.0055, 0.0075), k=0.006, op='sub')
        c.tube([(0.046, -0.038, 0.131), (0.061, -0.062, 0.133), (0.068, -0.090, 0.129), (0.064, -0.113, 0.123)], [0.003, 0.005, 0.004, 0.0015], k=0.013, op='sub')
    c.both(wing)
    return c, dict(eye=A([EX, -0.002, 0.0845]), tip=tip + [0, 0, 0.024], nos=nos, ala=A([0.043, -0.040, 0.130]))


def head(res=1.1):
    c, I = clay()
    ch = wrap_for(c, CHIN, CROWN, 0.105, zc=0.0, neck=-0.20, zn=-0.02, tilt=24)
    eye = dict(c=I['eye'], r=ER, yaw=5, up=25, lo=21, w_in=60, w_out=62, tilt=3, thick=0.15, low_th=0.45, lid_up=40, lid_lo=22, crease=0.55, bulge=0.6, up_pw=0.75, lo_pw=0.8, up_pk=0.45, lo_pk=0.55, reach=(1.85, 1.85, 1.35), e_in=0.8)
    mouth = dict(y=MY, w=MW, curve=0.004, curve2=-0.0008, lip_u=0.0055, lip_l=0.0115, full_u=0.0026, full_l=0.0058, prof=(0.0, 0.55, 0.9, 1.0, 0.85, 0.6), spill=0.7, reach=(1.35, 0.021, 0.030), depth=0.06, cav=0.024, roll=0.004, bow=0.05, taper_l=0.8, taper_u=0.7, ftaper=1.3, tuck=0.006, fan=0.004, back=0.010, arch=(0.84, 0.7, 3.0))
    jaw = dict(hinge=(0, -0.035, 0.0), open=0.034, gape=0.024, lens=2.6, neck=((0, -0.175, 0.03), (0, 1, 0.5)), neck_w=0.04, corner=0.32, slide=0.5)
    lm = dict(I, cheek=c.on(0.058, -0.047), brow=c.on(EX, 0.030), brow_in=c.on(0.013, 0.024), brow_out=c.on(0.066, 0.028), chin=c.on(0, -0.125), crown=(0, CROWN, -0.01))
    return Mask(c, ch, eye, mouth, jaw, res=res, chin=(0, CHIN - 0.004, 0.10), lm=lm, r_mid=14)


GREEN = '#827e26'
RIG = dict(square=0.7, gain=dict(spread=1.3, smile=0.8, frown=0.85, pucker=0.8, funnel=0.85, upperUp=0.85), reach=0.9, brow_k=1.05, rim=0.3)


def freckles(T):
    crown = sstep(0.02, 0.06, T.y)
    T.tint('#5a561a', (T.spots(130, 0.3, 0.28, 1) + 0.6 * T.spots(240, 0.3, 0.3, 2)) * (0.2 + 0.8 * crown) * 0.45)
    T.tint('#968c30', sstep(0.0, 0.5, T.noise(14, 3, 5)) * 0.3)
    T.tint('#68721f', sstep(0.0, 0.5, T.noise(10, 3, 6)) * 0.3)
    # warmer round the mouth
    T.tint('#94844a', T.g((0, MY, 0.13), (0.07, 0.035, 0.06)) * 0.3)
    for i, yy in enumerate((0.052, 0.065)):
        cr = np.exp(-((T.y - yy - 0.006 * np.cos(T.x * 45) + 0.002 * T.noise(40, 2, i)) / 0.0025) ** 2) * sstep(0.055, 0.02, T.x) * T.fz
        T.h -= cr * 0.0003; T.mul(1 - 0.04 * cr)


def portrait(res=1.1, prep=None):
    from portrait import Portrait, trumpet
    H = head(res)
    if prep: prep(H)
    F = Portrait(H, dict(col=GREEN, edge='#807e26', col2='#7a7e24', col2w=0.5, mottle=0.05, grain=0.015, lip='#92785a', lipw=0.55, uplip=0.3, lipsoft=(1.1, 0.4), lipend=0.5, liprough=0.42, lipdark=0.25, liplines=0.5,
                         blush='#a08036', blushw=0.4, shade='#4a4614', form=0.6, socket=0.12, lid='#766a30', lidw=0.3, lowlid=0.3, liner='#2e2610', linerw=0.6, lowliner=0.1, water='#7a5a40',
                         crease=0.3, fold=0.2, under=0.18, nostril='#3a3010', nosr=0.005, rough=0.52, pores=0.85, real=1.0, realtone=1.0, age=0.1, zones=0.3, wrinkle=1.0, broww=0.8, aomin=0.25),
                 RIG, eye=dict(iris='#5a3c20', iris2='#8a6434', size=0.52, pupil=0.38, white='#dcd2c0', flesh='#8a6a40'),
                 look=dict(scatter=[0.30, 0.22, 0.10], deep=[1.0, 0.7, 0.2], wrap=1.1, bleed=0.6, spec=1.0, sheen=0.3, pores=16, pore=0.42, wrinkle=3.0, fill=0.6, depth=1.4, form=0.2, warm=0.2))
    F.paints.append(freckles)
    F.brows([(0.012, 0.024), (0.027, 0.029), (0.047, 0.032), (0.068, 0.027)], 0.0047, '#3e3018', taper=(0.9, 1.0, 0.35), hairs=900, length=1.9, angle=0.55, wild=0.25,
            body=0.0, strands=320, sw=0.065, rise=0.45, col2='#5e4a24', fill=0.7, hw=0.11)
    F.teeth(n=5, h=0.019, col='#d8c698', gum='#6a2c30', jitter=0.2, square=0.7, gap=0.04, sizes=(1.3, 1.1, 1.0, 1.1), drop=0.4, lift=0.25, stain=0.8, canine=0.05, lsize=0.95, wide=1.1, lwide=1.12, lback=0.002, span=0.85)
    F.tongue('#8a4048')
    F.lashes(0.2, '#2a2010', n=26, th=0.04)
    F.tearline('#8a6a48', '#8a5a40')
    base = H.clay.side(0.021, -0.018)
    e, C = trumpet(base - [0.006, 0, 0], (1, 0.45, 0.0), 0.062, 0.0105, 0.021, bend=(0, 0.010, 0.004), face=(0.25, 0.1, 1), turn=0.5, tri=0.2, flare=1.2, lip=0.2, n=20)
    F.add_ears(e, C, inner='#6a4a24', up=(0, 0, 0.3), down=(0, -0.4, -0.7))
    return F


if __name__ == '__main__':
    F = portrait(); F.bake(f'{WORK}/wip/ts', 1024); F.bust('ts', 2.05, 2.0)
