"""Pieces for the funeral: pews, a closed casket, floral tributes and curtains that can be drawn."""
from _south import *

OAK = ('wood', '#8a5a34')


def pew_(s, L=3.0, mat=OAK):
    """A plain pew centred on the origin; sitters face +Z."""
    with fine(s):
        M(s, mat); s.box(-L / 2, .41, -.2, L / 2, .46, .22)
        with s.at(0, .44, -.2, rx=-.14): s.box(-L / 2, .05, -.02, L / 2, .5, .02); s.box(-L / 2, .5, -.035, L / 2, .54, .035); s.box(-L / 2 + .05, .25, -.14, L / 2 - .05, .27, -.02)
        for sx in (-1, 1):
            with s.at(sx * L / 2, 0, 0, ry=-H90): s.extrude([(-.34, 0), (.26, 0), (.26, .64), (.18, .7), (-.12, .7), (-.24, 1.0), (-.36, 1.0)], -.025, .025)
    solid(s, -L / 2, -.3, L / 2, .25, .9)


def casket(m, L=2.0):
    """A closed oak casket lying along X."""
    with fine(m):
        m.m('wood', '#a8743c'); R(m, 0, 0, 0, L, .42, .62, .015); R(m, 0, .42, 0, L + .04, .05, .66, .012); R(m, 0, .47, 0, L - .2, .06, .44, .02)
        m.m('gold', '#c8a048')
        for sz in (-1, 1):
            for x in (-.65, 0, .65):
                m.rod((x - .1, .2, sz * .34), (x + .1, .2, sz * .34), .012, 6)
                for o in (-.1, .1): m.ball(x + o, .22, sz * .315, .025, 6)
        m.box(-.12, .53, -.07, .12, .535, .07, bev=-1)


def spray(m, x, y, z, L=.9, w=.4, cols=('#f0d040', '#f4f0e8', '#e8a030', '#c8a0d0'), n=40, seed=0):
    """A long low arrangement of flowers."""
    r = random.Random(seed)
    with fine(m):
        m.m('matte', '#2e4a26'); m.ball(x, y + .03, z, 1, 10, sx=L * .45, sy=.09, sz=w * .45)
        for i in range(int(n * 1.6)):
            a = r.uniform(0, 2 * PI); d = math.sqrt(r.random()); u, v = d * math.cos(a), d * math.sin(a)
            h = .2 * (1 - d * d * .8)
            if i % 4 == 0:
                m.m('matte', r.choice(('#3a6a30', '#2e5a2a', '#4a7a38')))
                with m.at(x + u * L * .5, y + h * .7, z + v * w * .5, ry=-a, rz=.3): m.ball(0, 0, 0, .06, 4, sy=.2, sx=1.8, sz=.6)
            else:
                c = r.choice(cols); rr = r.uniform(.035, .055); px, py, pz = x + u * L / 2, y + .03 + h, z + v * w / 2
                m.m('matte', c); m.ball(px, py, pz, rr, 6, sy=.6)
                if i % 3 == 0: m.m('matte', '#d8a020'); m.ball(px, py + rr * .55, pz, rr * .3, 4)


def stand_(s, x, z, cols=('#f4f0e8', '#f0e8c0'), seed=0, h=1.1):
    """Flowers on a pedestal."""
    with fine(s):
        s.m('stone', '#c8c0b0'); s.lathe([(0, 0), (.2, 0), (.2, .06), (.1, .15), (.08, h - .2), (.2, h - .05), (.2, h), (0, h)], 12, x, 0, z)
    flowers_(s, x, h, z, cols, 22, .35, seed, None)
    if hasattr(s, 'post'): s.post(x, z, .22, h)


def curtain_(m, w, h, c='#4a1a3a', folds=None):
    """A heavy curtain from x=0 to w, hanging from y=h to 0."""
    with fine(m): m.m('velvet', c); hang(m, 0, w, h, 0, 0, folds or int(w / .2), .06, rows=3)
