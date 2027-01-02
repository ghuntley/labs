# Endeavour's four simps and one segment of the centipede on Big Horn. Forward is -z.
import math
from kit import *

M('simpeye', '#1a120c', .08, 0, 0, 6); M('simpiris', '#6a4420', .2, 0, 0, 0); M('mouth', '#3a2420', .6, 0, 0, 0)


def limb(m, pts, r0, r1, mat, n=12, k=5, bulge=0.0):
    c = curve(pts, k); N = len(c)
    m.tube(c, [(r0 + (r1 - r0) * i / (N - 1)) * (1 + bulge * math.sin(math.pi * i / (N - 1))) for i in range(N)], mat, n)
    m.ball(r0, pts[0], mat, n=n); m.ball(r1, pts[-1], mat, n=n)


def hand(m, p, d, skin, s=1.0):
    p, d = Vector(p), Vector(d).normalized()
    side = d.cross(Vector((0, 1, 0))).normalized()
    m.ball(.026 * s, p, skin, (1, .7, 1.1), 12)
    for i in range(4):
        o = side * (i - 1.5) * .012 * s
        limb(m, [p + o + d * .015 * s, p + o * 1.2 + d * .045 * s, p + o * 1.2 + d * .06 * s + Vector((0, -.018, 0)) * s], .0075 * s, .0055 * s, skin, 6, 2)


def simp(name, fur, dark, skin, vest, pose):
    F = M(name + 'f', fur, .95, 0, 0, 12); D = M(name + 'd', dark, .95, 0, 0, 12); K = M(name + 'k', skin, .55, 0, 0, 14)
    m = Model(name, ao=.25); m.ground = 0
    # seated on y = 0
    m.ball(.13, (0, .12, .02), F, (1.05, .95, 1), 24)
    m.ball(.125, (0, .27, 0), F, (1, 1.35, .88), 24, rot=(-12, 0, 0))
    m.ball(.13, (0, .27, .005), vest, (1.04, 1.05, .93), 24, rot=(-12, 0, 0))
    m.torus(.075, .014, (0, .395, -.03), 'cloth_w', rot=(-12, 0, 0), n=20, k=6)
    m.box((.05, .03, .01), (.05, .31, -.118), 'cloth_w', rot=(-12, 20, 0), bevel=.003)
    limb(m, [(0, .38, -.02), (0, .45, -.04)], .055, .05, F)
    for sx in (-1, 1):
        hip, knee, ank = (sx * .08, .1, 0), (sx * .16, .2, -.17), (sx * .12, .04, -.2)
        limb(m, [hip, knee], .065, .045, F, bulge=.1); limb(m, [knee, ank], .043, .028, F, bulge=.1)
        hand(m, (sx * .125, .025, -.24), (sx * .2, 0, -1), K, 1.25)
        sh = (sx * .12, .36, -.02)
        if pose == 0: el, wr, d = (sx * .2, .22, -.1), (sx * .08, .2, -.25), (-sx, .1, -.6)
        elif pose == 1: el, wr, d = (sx * .2, .22, -.08), (sx * .16, .25, -.2), (-sx * .3, .2, -1)
        elif pose == 2 and sx > 0: el, wr, d = (.22, .3, -.12), (.06, .45, -.17), (-.6, .8, 0)
        elif pose == 3: el, wr, d = (sx * .2, .2, .02), (sx * .22, .05, -.04), (sx * .3, 0, -1)
        else: el, wr, d = (sx * .2, .22, -.1), (sx * .12, .16, -.22), (sx * .5, -.2, -1)
        limb(m, [sh, el], .045, .034, F, bulge=.1); limb(m, [el, wr], .034, .024, F, bulge=.1)
        hand(m, wr, d, K)
    if pose == 0: m.ball(.045, (0, .21, -.27), 'red', n=14)
    if pose == 1: m.box((.16, .01, .11), (0, .27, -.25), 'screen', rot=(30, 0, 0), bevel=.003)
    m.part('tail', (0, .08, .12))
    limb(m, [(0, .08, .12), (.05, .04, .3), (.25, .04, .38), (.38, .06, .25), (.36, .14, .12), (.28, .18, .14), (.27, .13, .2)], .03, .012, D, 10, 6)
    m.part('head', (0, .45, -.04))
    with m.at(pos=(0, .53, -.05)):
        m.ball(.105, (0, .01, .01), F, (1, .98, 1.05), 28)
        m.ball(.1, (0, .05, .025), D, (.9, .72, .95), 20)
        for sx in (-1, 1):
            m.ball(.05, (sx * .085, -.03, -.02), F, (.6, 1, .9), 14)
            m.ball(.032, (sx * .108, .0, .01), K, (.35, 1.1, .85), 14)
            m.ball(.02, (sx * .116, .0, .008), 'mouth', (.2, 1, .8), 10)
            m.ball(.04, (sx * .03, .012, -.072), K, (1, 1, .6), 18)
            m.ball(.016, (sx * .032, .012, -.09), 'simpiris', (1, 1, .6), 14)
            m.ball(.009, (sx * .032, .012, -.097), 'simpeye', (1, 1, .6), 10)
            m.ball(.006, (sx * .009, -.03, -.128), 'mouth', n=8)
        m.ball(.05, (0, .05, -.068), F, (1.5, .45, .7), 16)
        m.ball(.05, (0, -.045, -.085), K, (1, .8, .85), 20)
        m.ball(.02, (0, -.015, -.1), K, (.8, 1.3, .8), 12)
        limb(m, [(-.025, -.062, -.118), (0, -.068, -.126), (.025, -.062, -.118)], .003, .003, 'mouth', 6, 3)
    return m


def goldie(): return simp('goldie', '#b8863c', '#8a5c26', '#b98f78', 'cloth_b', 0)
def blackie(): return simp('blackie', '#2e2a28', '#1c1a19', '#6e564c', 'cloth_o', 1)
def blondie(): return simp('blondie', '#d8c8a0', '#b8a47c', '#c9a090', 'olive', 2)
def brownie(): return simp('brownie', '#6e4a30', '#4a3020', '#a07c68', 'cloth_g', 3)


def segment():
    """One link of the centipede, with sucker-footed legs."""
    m = Model('segment', ao=.6)
    m.ball(1, (0, .7, 0), 'chitin3', (1.3, .6, .8), 20)
    m.ball(1, (0, .95, .1), 'chitin2', (1.15, .4, .6), 16)
    m.ball(.12, (0, 1.33, 0), 'eye', n=8)
    for sx in (-1, 1):
        for z in (-.3, .3):
            limb(m, [(sx * 1, .6, z), (sx * 1.8, 1.0, z * 1.3), (sx * 2.3, .15, z * 1.6)], .14, .09, 'joint', 8, 3)
            m.cyl(.25, .12, (sx * 2.3, .06, z * 1.6), 'chitin', n=12, r2=.12)
    return m


ALL = [goldie, blackie, blondie, brownie, segment]
VIEWS = ((.6, .35, -1.2), (-1, .4, .6))
