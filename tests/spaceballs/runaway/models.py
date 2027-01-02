from build import *
OWNER = 'runaway'
GREY = gloss('#5a6068'); MID = metal('#6c727a'); YEL = gloss('#c89a20')

@model()
def console(m):
    m.side(GREY, [(-.4, 0), (.4, 0), (.4, 1.3), (.1, 1.3), (-.4, .95)], 1.6, b=.03)
    m.box(DARK, 0, 0, 0, 1.7, .9, .1, b=.02)
    with m.at(0, -.15, 1.13, rx=35):
        m.box(BLACK, 0, 0, 0, 1.4, .5, .03)
        for i in range(10):
            for j in range(3):
                m.box(glow(['#ff4020', '#40ff80', '#ffc040', '#40a0ff'][(i * 7 + j * 3) % 4]), -.6 + i * .133, -.15 + j * .14, .03, .07, .06, .02)
    m.box(glow('#2a80c0'), 0, .25, 1.3, 1.1, .05, .6)
    m.box(DARK, 0, .3, 1.28, 1.25, .08, .7, b=.02)
    for s in (-1, 1): m.box(MID, s * .82, 0, .2, .04, .6, .6, b=.01)

@model()
def blastdoor(m):
    m.box(DARK, 0, 0, 0, 6, .5, 5.4, b=.08)
    for s in (-1, 1):
        m.box(MID, s * 1.2, -.25, 0, 2.35, .2, 4.6, b=.05)
        for i in range(5): m.box(GREY, s * 1.2, -.37, .4 + i * .85, 1.9, .08, .5, b=.03)
        m.box(YEL, s * 2.7, -.3, 0, .3, .2, 5, b=.03)
        m.box(glow('#ff3020'), s * 2.7, -.42, 4.2, .2, .05, .3)
    m.box(GREY, 0, -.3, 4.7, 6, .3, .7, b=.05)
    for i in range(8): m.box(glow('#80c0ff'), -2.1 + i * .6, -.46, 4.95, .35, .04, .15)

@model()
def crate(m):
    m.box(GREY, 0, 0, .05, 1.2, 1.0, 1.0, b=.06)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(DARK, sx * .58, sy * .48, 0, .14, .14, 1.1, b=.02)
    for z in (0, 1.0): m.box(DARK, 0, 0, z, 1.28, 1.08, .1, b=.02)
    m.box(YEL, 0, -.51, .45, .7, .03, .18)
    m.box(glow('#40ff80'), .35, -.52, .75, .08, .03, .05)
