"""Shared pieces for the DuLoc sets."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'swamp'))
from arch import *
from props import campfire, blossom, cake, cart, bucket, bunting, log

WHITE = M('stone_white'); PWHITE = M('plaster_white'); BLUE = M('roof_slate', '#6a8cff'); NAVY = '#2348a0'
CASTLE = M('stone_castle'); MARBLE = M('marble')


def crest(s, w, h, c=NAVY):
    """DuLoc banner with a tall F."""
    banner(s, w, h, c, '#e8e0c8', emblem=False)
    f = paint('#f4f0e0', var=0); u = w * .12
    for z in (.1, -.1):
        y = -h * .62
        s.box(f, -u, y, z, u, u * 6, .02, b=0); s.box(f, u * .5, y + u * 5, z, u * 3, u, .02, b=0); s.box(f, u * .2, y + u * 2.8, z, u * 2.2, u * .9, .02, b=0)


def keep_far(s, x, y, z, k=1.0, detail=True):
    """The absurdly tall white keep of DuLoc."""
    with s.at(x, y, z, s=k):
        s.box(WHITE, 0, 0, 0, 34, 30, 26, b=.5, top=.95)
        s.box(WHITE, 0, 28, 0, 20, 80, 16, b=.4, top=.8)
        s.box(WHITE, 0, 106, 0, 19, 8, 15, b=.4)
        for sx in (-1, 1):
            s.box(WHITE, sx * 11, 0, 0, 6, 70, 12, b=.3, top=(.5, .8), skew=(-sx * 2, 0))
            for sz in (-1, 1):
                s.box(WHITE, sx * 8.5, 100, sz * 6.5, 3.5, 20, 3.5, b=.2)
                s.box(WHITE, sx * 16, 0, sz * 12, 6, 40, 6, b=.3, top=.85)
                if detail: spire(s, BLUE, sx * 8.5, 120, sz * 6.5, 2.4, 9, n=8)
        s.box(WHITE, 0, 114, 0, 8, 14, 8, b=.3, top=.8)
        for i in range(6):
            for sx in (-1, 0, 1):
                yy = 40 + i * 11; d = 8 - (yy - 28) / 80 * 1.6
                s.box(BLACK if detail else CASTLE, sx * 4.5, yy, d, 1.4, 5, .6, b=0)
        if detail:
            crenels(s, WHITE, -16, 16, 30, 12.4, 1, 2, 1.6, 1.4)
            for sx in (-5, 5):
                with s.at(sx, 100, 7.4): crest(s, 5, 26)


def topiary(s, x, z, h=3.0, kind=0):
    s.cyl(WHITE, x, 0, z, .7, .6, .8, n=10); s.cyl(M('bark'), x, .6, z, .1, .8, n=6, b=0)
    F = M('foliage')
    if kind == 0: s.lathe(F, [(0, 1), (.8, 1.1), (.5, 1 + h * .5), (0, 1 + h)], x, 0, z, n=12, sharp=90)
    else:
        for i in range(3): s.ball(F, x, 1.5 + i * .9, z, .65 - i * .15, n=10)


def puppet(s, c='#3050b0', k=1.0):
    with s.at(s=k):
        s.cyl(gloss(c), 0, 0, 0, .13, .32, .08, n=8, b=0); s.ball(gloss('#f0c8a0'), 0, .42, 0, .12, n=8)
        s.cyl(gloss('#c02020'), 0, .5, 0, .12, .1, .1, n=8, b=0)
        for sg in (-1, 1): s.ball(BLACK, sg * .04, .44, .11, .015, n=4, rings=2); s.ball(gloss('#f08080'), sg * .07, .39, .1, .025, n=4, rings=2)
        s.box(gloss('#f0f0f0'), 0, .2, .1, .16, .1, .03, b=0)
