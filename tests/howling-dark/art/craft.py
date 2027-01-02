# Starships, machines and creatures. Noses point to -Y (game +Z).
from reg import *


def nozzle(m, x, y, z, r, c=BLUE):
    m.lathe(DARK, [(r * .8, 0), (r, r * .8), (r * 1.1, r * 1.6), (r * .95, r * 1.6), (r * .7, r * .4)], x, y, z, 16, rx=-90)
    m.cyl(c, x, y + r * .6, z, r * .8, r * .1, n=16, rx=-90)


def greeble(m, mat, r, n, box, z, s):
    (x0, x1), (y0, y1) = box
    for i in range(n): m.box(mat, r.uniform(x0, x1), r.uniform(y0, y1), z, r.uniform(.5, 2) * s, r.uniform(.5, 3) * s, r.uniform(.2, .8) * s)


@model(.7)
def shuttle(m):
    """Legion landing shuttle, 16 m, on its gear."""
    H = M('hull', '#3a3c42'); r = random.Random(1)
    m.loft(H, [(-8, .6, .4, 2.2, 3), (-6, 1.8, 1.1, 2.6, 4), (-2, 2.6, 1.7, 3, 5), (5, 2.8, 1.8, 3, 5), (7.5, 2.4, 1.5, 3, 5)], 20)
    m.loft(M('glass', '#182030'), [(-7.2, .5, .2, 2.7), (-5.5, 1.4, .6, 3.5), (-3.8, 1.5, .5, 4.1)], 12)
    for s in (-1, 1):
        m.prism(H, [(s * 2.5, -1), (s * 7, 4), (s * 7, 6.5), (s * 2.5, 6.5)], .4, z=2.6, b=.1)
        m.box(BRASS, s * 4.8, 3.6, 3.0, 3, .3, .04, rz=s * 30)
        nozzle(m, s * 1.3, 7.3, 3, .9)
        for y in (-4, 4): m.rod(STEEL, (s * 1.5, y, 1.6), (s * 2.2, y, .1), .12, n=6); m.box(DARK, s * 2.2, y, 0, .6, 1.2, .15)
        m.box(glow('#c08040'), s * 2.72, 1, 3.2, .1, 4, .2)
    m.side(H, [(2, 4.6), (6, 7), (7.5, 7), (7, 4.4)], .4, b=.08)
    greeble(m, DARK, r, 8, ((-1.5, 1.5), (-2, 2)), 4.6, .6)


@model(.6, False)
def lighter(m):
    """Sparrowhawk lighter."""
    H = M('hull', '#50545c')
    m.loft(H, [(-7, .1, .1, 0), (-3, 1, .7, 0, 3), (3, 1.4, .9, 0, 3), (5, 1.2, .8, 0, 3)], 12)
    m.loft(M('glass', '#203040'), [(-4, .2, .1, .5), (-2, .6, .45, .8), (0, .4, .2, .9)], 10)
    for s in (-1, 1):
        m.prism(H, [(s * 1, 0), (s * 6, -3), (s * 6.2, -1.5), (s * 1.2, 4)], .25, z=-.2, b=.05)
        m.rod(DARK, (s * 6, -5, -.1), (s * 6, 0, -.1), .15, n=6); nozzle(m, s * .7, 4.8, 0, .55)
        m.side(H, [(2, .5), (4.5, 2.5), (5.2, 2.5), (5, .5)], .15, x=s * 1.1)


@model(.5, False)
def pharaoh(m):
    """Knife-shaped capital ship with a conning spire. 400 m."""
    H = M('hull', '#a0a4ac', 10); r = random.Random(2)
    m.loft(H, [(-200, 2, 1, 0, 1.5), (-100, 30, 10, 0, 1.6), (40, 55, 18, 0, 1.8), (160, 50, 20, 0, 2.5), (200, 40, 16, 0, 3)], 16, False)
    m.loft(H, [(-80, 4, 2, 10, 3), (40, 22, 10, 16, 3), (170, 24, 12, 16, 3)], 8, False)
    m.box(H, 0, 110, 20, 16, 30, 60, top=(.5, .6)); m.box(H, 0, 108, 78, 40, 14, 8, 1)
    m.box(glow('#c0a060'), 0, 100.8, 81, 34, .5, 2)
    greeble(m, H, r, 50, ((-30, 30), (-60, 150)), 10, 6)
    for s in (-1, 1):
        for i in range(30): m.box(glow('#d0a060'), s * (30 + i * .8 if i < 25 else 50), -90 + i * 9, 1, 1.5, 5, 1.2)
        for z in (-7, 7): nozzle(m, s * 18, 198, z, 7)


@model(.5, False)
def mistral(m):
    """Silver spearhead interceptor."""
    H = metal('#b8bcc4'); r = random.Random(3)
    m.loft(H, [(-170, 1, 1, 0, 1.4), (-40, 28, 9, 0, 1.5), (80, 45, 14, 0, 1.6), (120, 30, 12, 0, 2)], 12, False)
    m.loft(M('hull', '#802028', 6), [(-100, 2, 2, 5), (0, 10, 6, 10, 2), (110, 12, 7, 10, 2)], 10)
    for s in (-1, 1):
        m.prism(H, [(s * 30, 20), (s * 80, 110), (s * 75, 130), (s * 25, 110)], 3, z=-2, b=.8)
        nozzle(m, s * 14, 118, 0, 9, glow('#ff8040'))
        for i in range(14): m.box(glow('#e0c080'), s * (14 + i * 2.2), -100 + i * 12, 0, 1.2, 6, 1)
    nozzle(m, 0, 118, 4, 7, glow('#ff8040'))


@model(.5, False)
def schiavona(m):
    """Lean black and brass interceptor."""
    H = gloss('#121318')
    m.loft(H, [(-150, 1, 1, 0, 2), (-60, 14, 8, 0, 2.5), (60, 22, 12, 0, 3), (130, 18, 11, 0, 3)], 16)
    for s in (-1, 1):
        m.box(BRASS, s * 19, 30, 2, 5, 150, 1.2, rz=s * 2)
        m.prism(H, [(s * 18, 20), (s * 60, 120), (s * 55, 140), (s * 15, 120)], 3, z=-3, b=.8)
        m.beam(BRASS, (s * 18, 20, -1.5), (s * 60, 120, -1.5), 1.5)
        nozzle(m, s * 9, 128, 0, 7)
        for i in range(16): m.box(glow('#e0b060'), s * (15 + i * .45), -50 + i * 8, 5, 1.5, 4, 1)
    m.side(H, [(40, 10), (110, 45), (135, 45), (125, 8)], 4, b=1); m.box(BRASS, 0, 60, 10, 14, 30, 8, 1)


@model(.4, False)
def demiurge(m):
    """Kharn's ship: a blade crowned with spires. 1000 m."""
    S = M('granite', '#50505a', 20); r = random.Random(5)
    m.loft(S, [(-500, 2, 2, 0, 1.3), (-250, 70, 35, 0, 1.4), (100, 120, 60, 0, 1.6), (400, 110, 60, 0, 2), (500, 80, 50, 0, 2)], 12, False)
    m.box(S, 0, 100, 30, 90, 600, 50, top=(.7, .95))
    for i in range(70):
        y = r.uniform(-280, 420); w = 60 * min(1, (y + 400) / 400); x = r.uniform(-w, w); h = r.uniform(40, 160) * (1 - abs(x) / 120)
        b = r.uniform(6, 14); m.cyl(S, x, y, 20, b, h * .6, b * .8, 6); m.cyl(S, x, y, 20 + h * .6, b * .9, h * .5, .5, 6)
        if i % 3 == 0: m.box(glow('#4060ff'), x, y - b, 40 + h * .3, 2, 2, 10)
    for i in range(6):
        y = -100 + i * 80; m.cyl(S, 0, y, 70, 20, 120 + i * 15, 14, 8); m.cyl(S, 0, y, 190 + i * 15, 16, 120, .5, 8)
        for s in (-1, 1): m.beam(S, (s * 15, y, 150), (s * 80, y, 40), 6)
    for i in range(40):
        y = r.uniform(-200, 400); m.spike(S, (r.uniform(-60, 60), y, -30), (r.uniform(-60, 60), y + 20, -r.uniform(80, 180)), r.uniform(5, 12))
    for i in range(80):
        s = r.choice((-1, 1)); y = r.uniform(-250, 400); w = 70 + 50 * min(1, (y + 250) / 350)
        m.box(glow(r.choice(['#3050c0', '#806030'])), s * w * .97, y, r.uniform(-5, 8), 3, 8, 3)
    for x in (-40, 0, 40): nozzle(m, x, 495, 0, 22, glow('#4060ff'))


@model(.5, False)
def worldship(m):
    """Cielcin worldship: a hollowed moon in ice."""
    r = random.Random(6); I = M('crystal', '#7090c0')
    m.ball(M('rock', '#8090b0', 20), 0, 0, 0, 200, sub=4, jit=.08)
    m.ball(I, 0, 0, 20, 204, (1, 1, .95), 3, jit=.1, seed=2)
    for i in range(90):
        d = rv(r).normalized(); L = r.uniform(40, 160)
        m.spike(I if i % 3 else gloss('#101420'), d * 185, d * (200 + L), r.uniform(8, 22), 5)
    m.torus(gloss('#101420'), 0, 0, 0, 215, 10, 48, 6); m.torus(glow('#6030c0'), 0, 0, 0, 226, 1.5, 48, 4)
    m.torus(gloss('#101420'), 0, 0, 0, 212, 7, 48, 6, rx=70)


@model(.6, False)
def cielcinship(m):
    """Cielcin lander, grown rather than built."""
    H = gloss('#0e1020'); r = random.Random(7)
    m.loft(H, [(-30, .5, .5, 0), (-15, 6, 5, 1), (0, 10, 8, 2), (15, 8, 7, 1), (25, 3, 3, 0)], 20)
    for i in range(10):
        a = i * .628; c, s = math.cos(a), math.sin(a)
        m.spike(H, (c * 8, 0, s * 6), (c * 14, -26, s * 11), 1.8, 6, bend=(c * 6, 0, s * 5), smooth=True)
        m.spike(BONE, (c * 7, 12, s * 6), (c * 12, 30, s * 10), 1.2, 5, bend=(c * 3, 0, s * 3), smooth=True)
    for i in range(8): m.torus(glow('#5030c0'), 0, -12 + i * 3.5, 1.5, 6.5 + 3 * math.sin(i / 7 * 3), .15, 24, 4, rx=90, s=(1, .85, 1))


@model(.5, False)
def freighter(m):
    H = M('hull', '#b0a090', 5); r = random.Random(8)
    m.box(H, 0, 0, -6, 12, 160, 12, 1); m.box(H, 0, -85, -12, 30, 24, 26, 2); m.box(glow('#c09050'), 0, -97.2, 6, 20, .5, 2)
    for i in range(8):
        for s in (-1, 1):
            for z in (-14, 0): m.box(M('container', r.choice(['#c08060', '#8090a0', '#a0a080', '#c0c0c0']), 4), s * 13, -60 + i * 16, z, 13, 14, 13, .5)
    m.box(H, 0, 85, -16, 36, 24, 32, 2)
    for x in (-9, 9): nozzle(m, x, 96, 0, 8, glow('#ff9040'))


@model(.5, False)
def galleon(m):
    """A pale Tavrosi ship."""
    H = gloss('#e0e0e4')
    m.loft(H, [(-90, 1, 1, 0), (-50, 14, 10, 0), (0, 22, 16, 0), (50, 16, 12, 0), (80, 6, 6, 0)], 24)
    for y, rr in ((-20, 34), (20, 30)):
        m.torus(H, 0, y, 0, rr, 3, 40, 8, rx=90); m.torus(glow('#40c0a0'), 0, y, 0, rr + 3.2, .5, 40, 4, rx=90)
        for i in range(3): a = i * 2.09; m.rod(H, (0, y, 0), (math.cos(a) * rr, y, math.sin(a) * rr), 1.5, n=6)


@model(.5)
def murakami(m):
    """Grounded supercarrier looming over Arslan, 300 m tall."""
    H = M('rust', '#c0b0a0', 12); P = M('hull', '#a09890', 10); r = random.Random(9)
    with m.at(ry=6):
        m.box(H, 0, 0, -10, 120, 90, 220, 3, top=(.8, .85)); m.box(P, 0, 0, 210, 80, 60, 60, 2, top=.6); m.box(H, 10, 0, 270, 20, 20, 50, top=.4)
        for i in range(40):
            z = r.uniform(10, 200); k = 1 - z / 220 * .2
            m.box(r.choice([H, P, DARK]), r.uniform(-50, 50) * k, -45 * (1 - z / 220 * .15), z, r.uniform(8, 25), r.uniform(4, 12), r.uniform(6, 30))
        for i in range(120):
            z = r.uniform(5, 200); m.box(glow(r.choice(['#c08040', '#e0a050', '#6080a0'])), r.uniform(-55, 55) * (1 - z / 1100), -45 * (1 - z / 220 * .15) - .5, z, 3, 1, 1.5)
        for s in (-1, 1):
            m.box(P, s * 70, 0, 60, 30, 60, 90, 2)
            for z in (80, 130): m.cyl(DARK, s * 70, -30, z, 10, 6, n=16, rx=90)
    for s in (-1, 1):
        for y in (-30, 30): m.beam(DARK, (s * 50, y, 90), (s * 110, y * 1.5, -5), 8)


@model(.5)
def grounded(m):
    """A freighter laid on its side to house refugees."""
    with m.at(z=14, rz=90, s=.6): freighter(m)
    for x in (-30, 0, 30): m.box(CONC, x, 0, 0, 6, 16, 8)


@model(.3, False)
def ringcity(m):
    """The far side of March Station's ring, seen overhead."""
    r = random.Random(10); R = 1500
    m.lathe(M('hull', '#606870', 60), [(R, -150), (R + 30, -150), (R + 30, 150), (R, 150), (R, -150)], n=64, rx=90)
    for s in (-1, 1): m.torus(glow('#806040'), 0, s * 150, 0, R - 5, 4, 64, 4, rx=90)
    for i in range(160):
        a = r.uniform(0, 6.283); m.ball(glow(r.choice(['#c08040', '#6080c0'])), math.cos(a) * (R - 6), r.uniform(-130, 130), math.sin(a) * (R - 6), 5, sub=1)


@model(.4, False)
def tether(m):
    m.cyl(gloss('#0a0a0c'), 0, 0, -2000, 6, 4000, n=8)
    for z in range(-1800, 2000, 150): m.cyl(glow('#a08060'), 0, 0, z, 7, 3, n=8)


# ------------------------------------------------------------------ Calvert's war frame
@model(.8, False)
def spider(m):
    """Body of the Exalted keeper. The rider sits at the mark."""
    A = metal('#7a6a5a'); r = random.Random(12)
    m.ball(A, 0, .9, 0, 1.3, (1, 1.3, .8), 3); m.ball(A, 0, -.7, .1, .9, (1.1, 1, .75), 3)
    for i in range(5): m.torus(DARK, 0, .1 + i * .45, 0, 1.25 - abs(i - 2) * .15, .08, 20, 5, rx=90, s=(1, .8, 1))
    for i in range(6): m.ball(RED, (i % 3 - 1) * .3, -1.55 + abs(i % 3 - 1) * .1, .25 - (i // 3) * .25, .09, sub=1)
    for s in (-1, 1):
        m.spike(CHROME, (s * .4, -1.4, -.2), (s * .15, -2.4, -.9), .14, 6, bend=(s * .3, 0, 0), smooth=True)
        for i in range(4): m.ball(BRASS, s * .9, -.9 + i * .5, -.1, .22, sub=1)
        m.tube(DARK, curve([(s * .5, 1.5, .8), (s * .8, .5, 1.6), (s * .3, -.6, 1.4)], 4), .07, 6)
    m.cyl(DARK, 0, -.7, .6, .5, .3, .4, 12)
    # the boom arm, curled like a manticore's tail
    pts = curve([(0, 1.8, .6), (0, 3.0, 1.8), (0, 2.8, 3.4), (0, 1.4, 4.2), (0, .2, 3.9)], 3)
    m.tube(A, pts, taper(len(pts), .4, .2), 8)
    for k in (3, 6, 9): m.ball(BRASS, *pts[k], .36 - k * .015, sub=1)
    for i in range(3):
        a = i * 2.09; m.spike(CHROME, (math.cos(a) * .15, .2, 3.9 + math.sin(a) * .15), (math.cos(a) * .2, -.9, 3.5 + math.sin(a) * .2), .1, 5, bend=(math.cos(a) * .4, 0, math.sin(a) * .4))
    m.mark('seat', 0, -.7, .2)


@model(0, False)
def spiderleg(m):
    """Unit-length leg segment along +Z, scaled in game."""
    A = metal('#6a5c50')
    m.cyl(DARK, 0, 0, 0, .1, 1, .08, 10); m.ball(BRASS, 0, 0, 0, .17, sub=2)
    m.lathe(A, [(.1, .08), (.16, .16), (.17, .4), (.14, .75), (.1, .9), (.08, .9)], n=12)
    for z in (.2, .45, .7): m.cyl(DARK, 0, 0, z, .175 - (z - .2) * .05, .03, n=12)
    for s in (-1, 1): m.rod(CHROME, (s * .17, 0, .15), (s * .13, 0, .95), .03, n=6); m.rod(DARK, (s * .17, 0, .12), (s * .155, 0, .5), .05, n=8)
    m.box(RED, 0, -.165, .3, .04, .02, .25)


@model(0, False)
def spiderfoot(m):
    A = metal('#6a5c50')
    m.ball(BRASS, 0, 0, 0, .15, sub=2)
    m.lathe(A, [(.09, .03), (.14, .1), (.13, .3), (.09, .6), (.06, .7)], n=12)
    for z in (.18, .36, .52): m.cyl(DARK, 0, 0, z, .145 - (z - .18) * .12, .025, n=12)
    m.tube(CHROME, [(0, 0, .65), (0, 0, .8), (0, 0, 1)], [.065, .05, .005], 10)
    m.rod(DARK, (0, .13, .1), (0, .08, .6), .025, n=6)


# ------------------------------------------------------------------ Brethren and lesser things
@model(.6, False)
def brethren(m):
    """The mass that rises from the sunless sea: a knot of pale limbs and cables."""
    F = M('flesh', '#b0a0a0'); D = M('flesh', '#807078'); r = random.Random(13)
    m.ball(D, 0, 0, 3, 8, (1.3, 1, 1.0), 4, jit=.3)
    for i in range(14):
        a = i * .45; m.ball(F if i % 2 else D, math.cos(a) * 8, math.sin(a) * 6, r.uniform(0, 9), r.uniform(2.5, 4.5), (1, 1, 1.2), 3, jit=.35, seed=i)
    m.ball(F, 0, -1, 11, 4.5, (1, .9, 1.3), 3, jit=.3, seed=40)
    for i in range(22):  # coils wound over the surface
        a = r.uniform(0, 6.28); h = r.uniform(4, 15); w = r.uniform(1, 2.2) * r.choice((-1, 1))
        pts = [(math.cos(a + w * u) * (11.5 - u * 8), math.sin(a + w * u) * (9 - u * 6), -2 + u * h) for u in [k / 6 for k in range(7)]]
        c = curve(pts, 3); m.tube(F if i % 3 else gloss('#15161a'), c, taper(len(c), r.uniform(.7, 1.4) if i % 3 else .35, .2), 7)
    for i in range(18):  # dim lights sunk in the flesh
        a = r.uniform(3.5, 5.9); z = r.uniform(2, 12); k = 1 - z / 22
        m.ball(glow('#3050a0'), math.cos(a) * 11.5 * k, math.sin(a) * 9.3 * k, z, r.uniform(.12, .3), sub=1)


@model(0, False)
def hand(m):
    F = M('flesh', '#c8b8b0')
    m.ball(F, 0, 0, .5, .5, (1, .45, 1.1), 2)
    for i in range(4):
        x = (i - 1.5) * .24; m.tube(F, curve([(x, 0, .9), (x * 1.2, -.05, 1.4), (x * 1.3, -.3, 1.8 - abs(i - 1.5) * .1)], 3), taper(7, .11, .06), 6)
    m.tube(F, curve([(.4, 0, .4), (.8, -.1, .7), (.95, -.3, 1.0)], 3), taper(7, .13, .07), 6)


@model(.5)
def irchtani(m):
    """One of the bird-folk of Judecca."""
    G = M('cloth', '#3a6a48'); Fth = plain('#6a5040')
    m.lathe(G, [(.3, .2), (.28, .7), (.24, 1.2), (.15, 1.45), (0, 1.5)], n=12, s=(1, .8, 1))
    m.tube(Fth, curve([(0, 0, 1.4), (0, -.08, 1.65), (0, -.12, 1.8)], 3), [.1, .08, .08, .08, .09, .09, .09], 8)
    m.ball(Fth, 0, -.14, 1.85, .13, (1, 1.2, 1), 2); m.spike(gloss('#d0a030'), (0, -.26, 1.85), (0, -.5, 1.78), .05, 6)
    for s in (-1, 1):
        m.ball(BLACK, s * .1, -.22, 1.88, .025, sub=1)
        m.rod(gloss('#806020'), (s * .1, 0, .3), (s * .12, -.05, 0), .03, n=5)
        for i in range(6): m.spike(plain('#4a6a58' if i % 2 else '#7a6048'), (s * .2, .1, 1.4), (s * (.45 + i * .05), .3 + i * .04, .5 + i * .12), .12, 4, .25)
    for i in range(5): m.spike(plain('#a03020'), ((i - 2) * .03, -.1, 1.95), ((i - 2) * .08, .15, 2.15), .03, 4, .4)


@model(0, False)
def fish(m):
    m.loft(gloss('#c0c8d0'), [(-.5, .02, .02, 0), (-.3, .1, .16, 0), (0, .1, .17, 0), (.35, .03, .05, 0)], 8)
    m.side(gloss('#a0a8b0'), [(.3, 0), (.6, .2), (.55, 0), (.6, -.2)], .02)


@model(0, False)
def gull(m):
    m.loft(plain('#e8e8e8'), [(-.3, .02, .02, 0), (-.1, .08, .08, 0), (.3, .03, .02, 0)], 6)
    for s in (-1, 1): m.prism(plain('#d0d0d0'), [(0, -.1), (s * .4, -.12), (s * .8, .1), (s * .4, .08), (0, .12)], .02)


@model(.5, False)
def sarcophagus(m):
    m.box(BRONZE, 0, 0, 0, 1.2, 2.6, .8, .1, seg=2); m.box(GOLD, 0, 0, .8, 1.0, 2.3, .2, .08)
    m.ball(GOLD, 0, -.7, 1.05, .2, (1, 1.2, .7), 2); m.box(glow('#40c0ff'), 0, 0, -.05, .8, 2, .05)
    for s in (-1, 1):
        for y in (-1, 1): m.cyl(GOLD, s * .9, y * 1.4, -.5, .03, 2.8, n=6)
    m.sheet(M('sail', '#c08020'), lambda u, v: ((u - .5) * 2.2, (v - .5) * 3.2, 2.3 + .3 * math.sin(u * 3.14) * math.sin(v * 3.14)), 6, 6, uvr=(0, 0, 2, 3))
