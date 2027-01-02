from build import *
OWNER = 'maid'
G1 = gloss('#7c828a'); G2 = gloss('#5a6068'); G3 = gloss('#9aa0a8'); TAU = math.tau
RED = glow('#ff3020'); GRN = glow('#40ff80'); COOL = glow('#b0c8e8'); WARM = glow('#ffd8a0')

@model(ground=False)
def switchplate(m):
    m.cbox(G2, 0, 2, 0, 16, 4, 24, b=1.2, seg=3)
    m.cbox(G1, 0, -.2, 0, 13, 1, 21, b=.5, seg=2)
    m.cbox(BLACK, 0, -.6, 0, 3.4, .6, 12, b=.2)
    for s in (-1, 1):
        m.cbox(STEEL, s * 2.1, -.8, 0, .8, .8, 13, b=.2)
        for z in (-9.5, 9.5): m.cyl(STEEL, s * 5.5, -.6, z, .6, .4, rx=90, n=12, b=.1)
        for k in range(6): m.cbox(DARK, s * 4.6, -.75, -4 + k * 1.6, 2, .2, .5)
    m.cbox(glow('#c02010'), 0, -.75, 8.6, 8, .2, 2.2); m.cbox(glow('#1060c0'), 0, -.75, -8.6, 8, .2, 2.2)
    m.tube(DARK, curve([(0, 3, -11), (0, 5, -20), (6, 10, -30), (10, 20, -40)], 6), 3, n=16)

@model(ground=False)
def knob(m):
    m.cbox(G3, 0, -1.5, 0, 5, 2.4, 4, b=.5, seg=2)
    for k in range(5): m.cbox(DARK, 0, -2.75, -1.4 + k * .7, 4, .2, .3)

@model()
def pine(m):
    m.cyl(M('bark'), 0, 0, 0, .4, 14, .05, n=7)
    r = random.Random(1); F = plain('#2c4a2a')
    for i in range(7):
        z = 2.5 + i * 1.7; w = 3.4 - i * .45
        m.lathe(F, [(.1, z + .6), (w, z), (w * .5, z + 1.4), (.05, z + 3)], n=9, jit=.25, seed=i, smooth=False)
        for k in range(6):
            a = k / 6 * TAU + i; c = V((math.cos(a) * w * .7, math.sin(a) * w * .7, z + .6))
            t = V((-math.sin(a), math.cos(a), 0)) * 1.3; o = V((math.cos(a), math.sin(a), -.6)) * 1.3
            m.card(M('leaf'), c, t, o, LEAF['pine'], centre=(0, 0, z + 1))

@model()
def boulder(m):
    m.rock(M('rock', '#a09890'), 0, 0, 1, 3, s=(1.3, 1, .9), seed=3, sub=4)

@model()
def driftwood(m):
    m.tube(M('bark', '#e0d8c8'), curve([(-2, 0, .15), (-.5, .1, .2), (1, -.1, .18), (2.2, .2, .12)], 4), taper(13, .2, .1), n=8, jit=.1)
    m.rod(M('bark', '#e0d8c8'), (.5, 0, .2), (1.2, .6, .5), .07, .02)

@model()
def ring(m):
    # a rib of the ear canal, radius 9, centred 4 above floor
    m.torus(G2, 0, 0, 4, 9, .5, n=40, k=6, rx=90)
    for i in range(14):
        a = math.radians(-15 + i * 16.2)
        x, z = math.cos(a) * 8.5, 4 + math.sin(a) * 8.5
        if z > .3: m.ball(COOL if i % 3 else WARM, x, -.5, z, .35, s=(1, .5, 1), sub=1)

@model()
def sdoor(m):
    m.box(G2, 0, 0, 0, 1.0, .14, 2.8, b=.03)
    for s in (-1, 1):
        m.box(G1, 0, s * .08, .3, .75, .04, 1.0, b=.02); m.box(G1, 0, s * .08, 1.5, .75, .04, 1.0, b=.02)
        m.box(DARK, 0, s * .08, 1.36, 1.0, .03, .08)

@model()
def frame(m):
    m.arch(G1, 0, 0, 0, 2.2, 2.6, .4, .6, n=12, b=.03)

@model()
def crate(m):
    m.box(G2, 0, 0, 0, 1.2, 1.2, 1.4, b=.06)
    for z in (.1, 1.2): m.box(DARK, 0, 0, z, 1.26, 1.26, .1, b=.02)
    m.box(gloss('#c8a020'), 0, -.61, .6, .7, .02, .2)

@model()
def bench(m):
    m.box(G2, 0, 0, .95, 3, 1, .1, b=.02)
    for x in (-1.4, 1.4): m.box(DARK, x, 0, 0, .1, .9, .95)
    m.box(G1, 0, 0, .3, 2.8, .9, .05)
    m.box(G3, .6, .1, 1.05, .6, .4, .3, b=.03); m.cyl(STEEL, 1.1, -.2, 1.05, .08, .2)
    for i in range(3): m.box(gloss(['#806040', '#406080', '#608060'][i]), -.8 + i * .6, 0, .35, .45, .5, .35, b=.02)

@model()
def locker(m):
    for i in range(4):
        x = -.9 + i * .6
        m.box(G2, x, 0, 0, .58, .8, 2.4, b=.02); m.box(G1, x, -.41, .1, .5, .03, 2.2, b=.01)
        for k in range(5): m.box(DARK, x, -.43, 1.8 + k * .07, .3, .02, .03)
        m.box(CHROME, x + .18, -.44, 1.1, .03, .03, .15)

@model()
def buttonwall(m):
    for i in range(5):
        w = 5.6 - i * .9; h = 4.4 - i * .6
        m.box(G3 if i % 2 else G1, 0, .5 - i * .12, 0 if i < 2 else (i - 1) * .3, w, .2, h, b=.04)
    m.box(DARK, 0, -.12, .9, 1.3, .1, 1.1, b=.03)
    m.cyl(CHROME, 0, -.15, 1.6, .2, .06, rx=90, n=24)

@model()
def grate(m):
    m.box(BLACK, 0, 0, 0, 1.2, 1.2, .01)
    for i in range(9): m.box(STEEL, -.5 + i * .125, 0, 0, .04, 1.1, .03)
    for s in (-1, 1): m.box(G2, s * .6, 0, 0, .08, 1.28, .04); m.box(G2, 0, s * .6, 0, 1.28, .08, .04)

@model()
def podframe(m):
    m.arch(G1, 0, 0, 0, 2.2, 2.0, .5, .8, n=14, b=.04, fill=4.2)
    for i in range(7):
        a = math.pi * i / 6; m.ball(RED if i % 2 else WARM, -math.cos(a) * 1.35, -.42, 2.0 + math.sin(a) * 1.35, .07, sub=1)
    m.box(DARK, 0, 0, 0, 2.4, 1.2, .05)

@model()
def poddoor(m):
    m.box(G2, 0, 0, 0, 2.3, .2, 3.2, b=.05)
    m.cyl(DARK, 0, -.1, 1.8, .5, .05, rx=90, n=24); m.torus(STEEL, 0, -.14, 1.8, .5, .06, rx=90)
    for i in range(6): m.box(gloss('#d0a020') if i % 2 else BLACK, -.95 + i * .38, -.11, .2, .38, .03, .3)

# ---- diner
VINYL = gloss('#b02828'); CREAM = gloss('#e8dcc0')
@model()
def counter(m):
    m.box(CREAM, 0, .1, 0, 15, .8, .8, b=.02)
    m.box(gloss('#3a6a60'), 0, 0, .8, 15.1, 1.05, .05, b=.02); m.box(CHROME, 0, 0, .79, 15.14, 1.09, .03)
    m.box(CHROME, 0, -.32, .15, 15, .04, .04)
    for i in range(30): m.box(gloss('#c8b898'), -7.25 + i * .5, -.31, .25, .3, .02, .5)

@model()
def stool(m):
    m.lathe(CHROME, [(.01, 0), (.22, 0), (.2, .04), (.05, .1), (.04, .36), (.01, .36)], n=16)
    m.lathe(VINYL, [(.01, .36), (.2, .36), (.23, .4), (.22, .45), (.15, .47), (.01, .47)], n=20)
    m.torus(CHROME, 0, 0, .38, .225, .015, n=20, k=4)

@model()
def setting(m):
    m.box(plain('#f0e8d0'), 0, 0, 0, .45, .3, .005); m.box(plain('#204080'), 0, 0, .005, .3, .05, .002)
    m.lathe(gloss('#f8f8f8'), [(.01, .006), (.1, .006), (.14, .025), (.13, .028), (.01, .015)], n=18)
    m.lathe(glass('#c0d8e8'), [(.01, 0), (.03, 0), (.04, .12)], .2, .12, 0, n=10)
    m.box(CHROME, -.17, 0, .006, .015, .18, .005); m.box(CHROME, .17, -.03, .006, .015, .16, .005)

@model()
def caddy(m):
    m.box(CHROME, 0, 0, 0, .1, .14, .12, b=.01)
    m.cyl(gloss('#c01818'), .12, 0, 0, .03, .16, .02, n=10); m.cyl(gloss('#e0b020'), .2, .02, 0, .03, .16, .02, n=10)
    for i in range(2): m.cyl(glass('#e0e0e0'), -.1 - i * .06, 0, 0, .02, .08, n=8); m.cyl(CHROME, -.1 - i * .06, 0, .08, .02, .02, n=8)

@model()
def table(m):
    m.lathe(CHROME, [(.01, 0), (.3, 0), (.05, .1), (.05, .75)], n=16)
    m.cyl(gloss('#3a6a60'), 0, 0, .75, .75, .05, n=28, b=.01); m.torus(CHROME, 0, 0, .775, .75, .025, n=28, k=4)
    m.cyl(gloss('#c01818'), 0, 0, .8, .03, .16, .02, n=10)

@model()
def chair(m):
    for x in (-.18, .18):
        for y in (-.18, .18): m.rod(CHROME, (x, y, 0), (x, y, .4), .015, n=6)
    m.box(VINYL, 0, 0, .4, .44, .44, .07, b=.03); m.box(VINYL, 0, .21, .6, .42, .06, .35, b=.03)
    for x in (-.18, .18): m.rod(CHROME, (x, .2, .4), (x, .22, .7), .015, n=6)

@model()
def kitchen(m):
    m.box(STEEL, 0, 0, 0, 4, .9, 1.0, b=.02)
    for i in range(4): m.box(G3, -1.5 + i, -.46, .1, .9, .03, .75, b=.01); m.box(CHROME, -1.5 + i, -.49, .75, .3, .03, .03)
    # coffee urns and a cake dome
    for x in (-1.5, -1.1): m.cyl(CHROME, x, .1, 1.0, .15, .45, n=16, b=.02); m.cyl(BLACK, x, .1, 1.45, .1, .05)
    m.cyl(gloss('#ffffff'), .3, 0, 1.0, .2, .12, n=20); m.cyl(gloss('#e080a0'), .3, 0, 1.12, .2, .03, n=20)
    m.lathe(glass('#d0e0f0'), [(.25, 1.0), (.25, 1.2), (.15, 1.35), (.01, 1.38)], 1.2, 0, 0, n=16)
    m.box(WOOD, 0, .3, 1.8, 4, .3, .05)
    for i in range(12): m.cyl(gloss(['#ffffff', '#c03030', '#3070a0'][i % 3]), -1.8 + i * .32, .3, 1.85, .06, .1 + (i % 2) * .08, n=10)

@model()
def jukebox(m):
    m.box(WOOD, 0, 0, 0, 1.0, .6, 1.1, b=.03); m.cyl(WOOD, 0, .3, 1.1, .5, .6, rx=90, n=20)
    m.tube(glow('#ff8030'), [(-.42, -.31, .3), (-.42, -.31, 1.1)] + [(-math.cos(a) * .42, -.31, 1.1 + math.sin(a) * .42) for a in [k * math.pi / 10 for k in range(1, 10)]] + [(.42, -.31, 1.1), (.42, -.31, .3)], .04)
    m.box(glow('#4080ff'), 0, -.31, .9, .6, .02, .3)
    for i in range(5): m.box(CHROME, 0, -.31, .35 + i * .1, .6, .02, .04)

@model()
def flapbox(m):
    m.box(CREAM, 0, .3, 0, .9, .6, 1.0, b=.02); m.box(BLACK, 0, -.005, .02, .6, .02, .7)
    for s in (-1, 1): m.box(CHROME, s * .33, -.01, 0, .05, .05, .75)
    m.box(CHROME, 0, -.01, .72, .7, .05, .05)

@model()
def flap(m):
    m.box(gloss('#c8a060'), 0, 0, 0, .3, .03, .68, b=.01); m.cyl(CHROME, 0, -.02, .45, .07, .01, rx=90)

@model()
def pendant(m):
    m.rod(DARK, (0, 0, 0), (0, 0, 1.2), .01, n=4)
    m.lathe(gloss('#b02828'), [(.3, -.2), (.1, 0), (.02, .05)], n=16); m.ball(WARM, 0, 0, -.15, .08)

@model(ground=False)
def truckstop(m):
    m.box(G2, 0, 0, -4, 120, 70, 4, b=1)
    m.box(DARK, 0, -20, 0, 120, 20, .2)
    for i in range(12): m.box(plain('#e0e0e0'), -55 + i * 10, -20, .2, 5, .8, .1)
    for i in range(20): m.ball(WARM, -57 + i * 6, -35, -2, .7, sub=1)
    m.box(CREAM, -10, 15, 0, 50, 18, 10, b=1); m.box(gloss('#b02828'), -10, 15, 10, 52, 20, 1.5, b=.5)
    for i in range(10): m.box(WARM, -32 + i * 4.9, 5.9, 3, 3.5, .3, 4)
    for i in range(3): m.box(gloss('#c02020'), 25 + i * 8, 5, 0, 2, 1.5, 4, b=.2); m.box(WARM, 25 + i * 8, 4.2, 2.5, 1.4, .2, 1)
    m.box(G3, 33, 5, 8, 24, 10, 1); m.cyl(STEEL, 25, 5, 0, .5, 8); m.cyl(STEEL, 41, 5, 0, .5, 8)
    m.cyl(STEEL, -50, 25, 0, 1, 30); m.box(glow('#ff3030'), -50, 25, 28, 16, 2, 8, b=.5); m.box(glow('#40a0ff'), -50, 23.9, 30, 12, .3, 4)
