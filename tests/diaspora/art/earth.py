# The forum of Konishi, the living city of Atlanta and Paolo's courtyard.
from reg import *


def blob(m, mat, f, H, n=40, rows=10, z0=0, prof=None, cap=True, c=(0, 0)):
    """A curved building: f(angle) is the footprint radius, prof(t) scales it with height."""
    prof = prof or (lambda t: 1 - .25 * t ** 3)
    secs = []
    for j in range(rows + 1):
        t = j / rows; k = prof(t)
        secs.append([(c[0] + math.cos(i / n * TAU) * f(i / n * TAU) * k, c[1] + math.sin(i / n * TAU) * f(i / n * TAU) * k, z0 + H * t) for i in range(n)])
    m.loft(mat, secs, cap=cap, sharp=80)


def band(m, mat, f, z, h, k=1.01, a0=0, a1=TAU, n=40, c=(0, 0)):
    m.sheet(mat, lambda u, v: (c[0] + math.cos(a0 + (a1 - a0) * u) * f(a0 + (a1 - a0) * u) * k, c[1] + math.sin(a0 + (a1 - a0) * u) * f(a0 + (a1 - a0) * u) * k, z + h * v), n, 1, two=False)


ell = lambda a, b, w=0, k=3, ph=0: (lambda t: 1 / math.hypot(math.cos(t) / a, math.sin(t) / b) * (1 + w * math.sin(t * k + ph)))
dome = lambda t: math.sqrt(max(0, 1 - t ** 2.2)) * .98 + .02
WIN = glass('#1c2a38')


# ------------------------------------------------------------------ Konishi
@model(1)
def fountain(m):
    S = M('marble', '#d8dce4')
    m.lathe(S, [(0, 0), (4.2, 0), (4.3, .15), (4.1, .2), (4.1, .55), (4.3, .6), (4.3, .75), (3.9, .75), (3.8, .3), (0, .3)], n=48)
    m.cyl(CHROME, 0, 0, .3, 3.85, .32, n=48)
    m.lathe(S, [(1, .5), (.7, .8), (.4, 1.4), (.5, 1.9), (1.8, 2.3), (1.9, 2.5), (1.7, 2.5), (.4, 2.3), (.3, 3), (.8, 3.4), (.85, 3.55), (.2, 3.5), (.12, 4.2), (0, 4.4)], n=32)
    for i in range(8):
        a = i / 8 * TAU
        m.tube(GOLD, curve([pol(.5, a, .7), pol(1.1, a + .3, 1.3), pol(.8, a + .6, 1.9), pol(1.6, a + .8, 2.25)], 4), taper(13, .07, .03), 6)
    m.mark('top', 0, 0, 4.4)


@model(0, False)
def piglet(m):
    m.ball(CHROME, 0, 0, 0, .1, (.8, 1.3, .8), 2)
    m.ball(CHROME, 0, -.13, .02, .065, sub=2)
    m.cyl(CHROME, 0, -.18, .01, .03, .04, n=8, rx=90)
    for s in (-1, 1):
        m.spike(CHROME, (s * .035, -.12, .07), (s * .05, -.11, .11), .02, 4)
        for y in (-.06, .07): m.rod(CHROME, (s * .04, y, -.05), (s * .04, y, -.12), .018, .012, 5)


@model(0, False)
def pigwing(m):
    m.sheet(CHROME, lambda u, v: (u * .2, (v - .3) * .12 * math.sin(min(1, u * .9 + .1) * 3.14) + u * .05, math.sin(u * 2) * .05), 5, 2)


def column(m, x, y, h, r=.3, mat=PALE):
    m.lathe(mat, [(r * 1.5, 0), (r * 1.5, .2), (r * 1.15, .3), (r * 1.2, .4), (r, .5), (r * .85, h - .6), (r * 1.1, h - .5), (r * 1.05, h - .4), (r * 1.5, h - .15), (r * 1.5, h), (0, h)], x, y, 0, n=14)
    m.torus(GOLD, x, y, h - .55, r * .95, .04, 14, 4)


@model(1)
def cloister(m):
    """One bay of the colonnade around the forum, 6 m wide, open toward -Y."""
    S = M('pale', '#e8d8c8'); D = 4
    for s in (-1, 1):
        column(m, s * 3, 0, 4); column(m, s * 3, D, 4)
    m.arch(S, 0, 0, 4, 5.4, 0, .5, .6, 14, fill=3.6)
    m.arch(GOLD, 0, -.32, 4, 5.4, 0, .08, .06, 14)
    m.box(S, 0, D / 2, 7.6, 6.6, D + 1, .4); m.box(S, 0, D / 2, 8, 6.6, D + 1.4, .25)
    m.box(M('pale', '#c8b8a8'), 0, D + .4, 0, 6.6, .4, 7.6)
    m.arch(M('marble', '#8090b0'), 0, D + .15, 1, 2.6, 2.5, .2, .2, 10)
    m.wall(M('marble', '#506080'), [(-1.3, 0), (1.3, 0)] + [(1.3 * math.cos(i / 10 * math.pi), 2.5 + 1.3 * math.sin(i / 10 * math.pi)) for i in range(11)], .1, 0, D + .2, 1)
    m.box(M('marble', '#a0a8b8'), 0, D / 2, -.2, 6.6, D + 1, .35)
    for i in range(7): m.cyl(S, -2.7 + i * .9, -.3, 8.25, .08, .7, .06, 6)
    m.box(S, 0, -.3, 8.95, 6.6, .3, .15)
    m.ball(WARM, 0, D / 2, 6.6, .18, sub=2); m.rod(GOLD, (0, D / 2, 6.7), (0, D / 2, 7.6), .02, n=4)


@model(1)
def kleinarch(m):
    """An arch twisted through a hidden dimension."""
    S = M('marble', '#e0e4f0')
    pts = [V((-3, 0, 0)), V((-3, 0, 3))]
    for i in range(1, 12):
        a = math.pi - i / 12 * math.pi; pts.append(V((3 * math.cos(a), 1.2 * math.sin(a * 2), 4 + 3 * math.sin(a))))
    pts += [V((3, 0, 3)), V((3, 0, 0))]
    c = curve(pts, 5)
    m.tube(S, c, .4, 4, smooth=False, twist=.12)
    for k in range(3):
        off = [p + V((math.cos(i * .5 + k * 2.1) * .7, math.sin(i * .5 + k * 2.1) * .7, math.sin(i * .5 + k * 2.1 + 1) * .5)) for i, p in enumerate(c)]
        m.tube(pulse('#80c0ff') if k == 0 else GOLD, off, .05, 5)
    for s in (-1, 1): m.box(S, s * 3, 0, 0, 1.2, 1.2, .4, .05)


@model(1)
def spire(m):
    """A distant tower of the polis."""
    S = M('marble', '#f0e0d0')
    m.lathe(S, [(8, 0), (7, 10), (5, 30), (3.5, 50), (2, 70), (0, 95)], n=16)
    for i in range(5):
        z = 12 + i * 14; r = 9 - i * 1.3
        m.torus(GOLD, 0, 0, z, r, .5, 32, 6, rx=12 * (1 if i % 2 else -1))
        m.lathe(S, [(6 - i, z - 1), (r - 1, z), (6 - i, z + 1)], n=16)
    m.ball(glow('#ffd0a0'), 0, 0, 96, 1.5)


# ------------------------------------------------------------------ Atlanta
def house(m, c, c2, seed, a=7, b=5, H=4):
    r = random.Random(seed); ph = r.uniform(0, 6)
    f = ell(a, b, .12, 2 + seed % 2, ph)
    prof = lambda t: (1 + .06 * math.sin(t * 3)) * (1 if t < .7 else math.sqrt(max(.0, 1 - ((t - .7) / .3) ** 2)) * .97 + .03)
    blob(m, shell(c), f, H, 48, 12, -.3, prof)
    band(m, WIN, f, 1.1, 1.3, 1.075, 3.6, 5.9, 20)
    band(m, glow('#6a4a28'), f, 1.3, .9, 1.08, 3.8, 4.6, 8)
    f2 = ell(a * .55, b * .6, .1, 3, ph + 1)
    blob(m, shell(c2), f2, H * .8, 36, 10, H * .6, dome, c=(a * .25, b * .1))
    band(m, WIN, f2, H * .6 + H * .3, .6, .97, 3.5, 6, 16, (a * .25, b * .1))
    # a sweeping fin over the roof
    m.sheet(shell(c2), lambda u, v: (math.cos(2.5 + u * 3.5) * f(2.5 + u * 3.5) * (1.02 + .25 * v * math.sin(u * 3.14)), math.sin(2.5 + u * 3.5) * f(2.5 + u * 3.5) * (1.02 + .25 * v * math.sin(u * 3.14)), H * .62 + math.sin(u * 3.14) * 1.2 + v * .3), 24, 3)
    y = -f(4.712) * 1.02
    m.wall(WOOD, [(-.8, 0), (.8, 0)] + [(.8 * math.cos(i / 8 * math.pi), 1.8 + .8 * math.sin(i / 8 * math.pi)) for i in range(9)], .8, 0, y + .1, 0)


@model(1)
def house1(m): house(m, '#d8503a', '#f0a030', 1)
@model(1)
def house2(m): house(m, '#2a8a9a', '#e8d040', 2, 8, 5, 4.5)
@model(1)
def house3(m): house(m, '#8a4ab0', '#e86a90', 3, 6, 5.5, 5)
@model(1)
def house4(m): house(m, '#4a9a50', '#f0e8d0', 4, 9, 4.5, 3.6)


@model(1)
def orlhouse(m):
    """Pale blue, an S-shaped facade and a smaller elliptical upper storey."""
    C = shell('#9cc4e8'); C2 = shell('#b4d4f0')
    def sec(t, k=1):
        out = []
        for i in range(25):
            u = i / 24; x = -8 + 16 * u * 1; out.append((x * k, (-3.5 + 1.6 * math.sin(u * TAU)) * k, t))
        for i in range(25):
            u = 1 - i / 24; x = -8 + 16 * u; out.append((x * k, (3.5 + .8 * math.sin(u * TAU)) * k, t))
        return out
    m.loft(C, [sec(z, k) for z, k in ((-.3, 1), (1.5, 1.01), (3, 1), (3.5, .97), (3.8, .9), (3.9, .6))], sharp=80)
    f2 = ell(4.5, 2.6)
    blob(m, C2, f2, 3, 36, 8, 3.5, lambda t: math.sqrt(max(0, 1 - t ** 3)) * .97 + .03, c=(2, .5))
    band(m, WIN, f2, 4.4, .9, 1.0, 3.6, 5.8, 16, (2, .5))
    fy = lambda x: -3.5 + 1.6 * math.sin((x + 8) / 16 * TAU)
    for x0, x1 in ((-6.5, -2.5), (2.5, 6.5)):
        m.sheet(WIN, lambda u, v: (x0 + (x1 - x0) * u, fy(x0 + (x1 - x0) * u) - .08, 1 + 1.5 * v), 10, 1, two=False)
    m.box(M('cloth', '#e0c080'), 0, fy(0) - .05, 0, 1.6, .3, 2.5)
    for i in range(8): m.box(M('cloth', '#c8a060' if i % 2 else '#e8d0a0'), -.7 + i * .2, fy(0) - .22, 0, .17, .04, 2.45)
    m.mark('door', 0, fy(0) - 1.5, 0)


@model(1)
def ruin(m):
    r = random.Random(3); f = ell(7, 5, .12, 3)
    C = M('concrete', '#6a5a58')
    def wallf(u, v):
        a = u * 4.6; top = 1.5 + 3 * abs(math.sin(a * 1.7)) + noise.noise(V((a * 4, 0, 0))) * 1.5
        return (math.cos(a) * f(a), math.sin(a) * f(a), -.3 + v * top)
    m.sheet(C, wallf, 30, 3, uvr=(0, 0, 6, 1))
    m.sheet(C, lambda u, v: tuple(c * (.95 if i < 2 else 1) for i, c in enumerate(wallf(u, v))), 30, 3, uvr=(0, 0, 6, 1))
    for i in range(16):
        p = pol(r.uniform(0, 8), r.uniform(0, 6.3), 0)
        m.rock(M('debris', '#807878'), p.x, p.y, .2, r.uniform(.5, 1.6), (1.3, 1, .6), i, 2)
    for i in range(5): m.box(C, r.uniform(-3, 3), r.uniform(-2, 2), .5, 3, 2, .3, rx=r.uniform(-40, 40), ry=r.uniform(-30, 30), rz=r.uniform(0, 180))


@model(1)
def rubble(m):
    r = random.Random(9)
    for i in range(12):
        p = pol(r.uniform(0, 2.2), r.uniform(0, 6.3))
        m.rock(M('debris', '#908880'), p.x, p.y, .1, r.uniform(.3, .9), (1.3, 1, .7), 20 + i, 2)
    m.box(M('concrete', '#a08070'), 0, 0, .6, 3.2, 2, .3, rx=18, ry=-10)


@model(1)
def rotunda(m):
    f = ell(16, 16)
    blob(m, shell('#d8c8b0'), f, 12, 48, 8, -.3, lambda t: 1 if t < .6 else math.sqrt(max(0, 1 - ((t - .6) / .4) ** 2)) * .97 + .03)
    band(m, WIN, f, 3, 2.5, 1.005, n=48)
    for i in range(16):
        a = i / 16 * TAU; m.tube(shell('#b06040'), [pol(16.3, a, 0), pol(16.4, a, 6), pol(14, a, 9.5), pol(8, a, 11.5)], .35, 6)


@model(.8)
def telescope(m):
    m.cyl(PALE, 0, 0, 0, 1, .2, n=20)
    for i in range(3): m.rod(WOOD, pol(.6, i * 2.1, .2), (0, 0, 1.3), .03, n=6)
    m.ball(BRONZE, 0, 0, 1.35, .08)
    with m.at(0, 0, 1.45, rx=35):
        m.cyl(gloss('#e8e4dc'), 0, .5, 0, .09, 1.4, .12, 16, rx=90)
        m.cyl(BRONZE, 0, -.85, 0, .13, .15, n=16, rx=90); m.cyl(BRONZE, 0, .7, 0, .04, .25, n=8, rx=90)


@model(.8)
def sundial(m):
    m.lathe(PALE, [(.5, 0), (.5, .15), (.25, .3), (.2, .8), (.5, .95), (.55, 1.05), (0, 1.05)], n=20)
    m.side(BRONZE, [(-.3, 0), (.3, 0), (.3, .35)], .03, 0, 0, 1.05)
    for i in range(12): m.box(BRONZE, *pol(.42, i / 12 * TAU, 1.05), .03, .1, .01, rz=i * 30 + 90)


@model(.8)
def statue(m):
    m.box(PALE, 0, 0, 0, 1.2, 1.2, .8, .05)
    for k in range(3):
        m.tube(BRONZE if k else GOLD, [pol(.35 * math.sin(t / 20 * 3.14) + .05, t * .35 + k * 2.1, .8 + t * .12) for t in range(21)], taper(21, .09, .02), 8)


@model(0, False)
def kite(m):
    m.sheet(M('sail'), lambda u, v: ((u - .5) * 1.4 * (1 - abs(v - .65) * (1.4 if v < .65 else 2.6)), .15 * math.sin(u * 3.14), (v - .5) * 1.8), 4, 6)
    m.tube(M('sail', '#f0f0f0'), [(.15 * math.sin(i), 0, -.9 - i * .3) for i in range(8)], .04, 3)


@model(.8)
def swing(m):
    for s in (-1, 1):
        for d in (-1, 1): m.rod(WOOD, (s * 1.6, d * 1.1, 0), (s * 1.4, 0, 2.8), .08, n=8)
    m.rod(WOOD, (-1.7, 0, 2.8), (1.7, 0, 2.8), .09, n=8)


@model(.5, False)
def swingseat(m):
    for s in (-1, 1): m.rod(M('cloth', '#c8b088'), (s * .3, 0, 0), (s * .3, 0, -2.2), .015, n=4)
    m.box(WOOD, 0, 0, -2.25, .75, .3, .05)


@model(.6)
def shade(m):
    """Cloth raised over a walkway before the burst."""
    for x in (-3, 3):
        for y in (-2, 2): m.rod(TIMBER, (x, y, 0), (x, y, 3.2), .07, n=6)
    m.sheet(M('sail', '#d8c8a8'), lambda u, v: (-3 + 6 * u, -2 + 4 * v, 3.15 - .4 * math.sin(u * 3.14) * math.sin(v * 3.14)), 8, 6, uvr=(0, 0, 6, 4))
    r = random.Random(2)
    for i in range(9): m.ball(M('cloth', '#b09870'), -1.5 + (i % 4) * .6 + (i // 4) * .3, 1, .25 + (i // 4) * .4, .35, (1.1, .8, .6), 2, jit=.1, seed=i)
    for i in range(3): m.lathe(WOOD, [(.3, 0), (.36, .45), (.3, .9), (0, .9)], 1.6 + (i % 2) * .8, .8 - (i // 2) * .8, 0, n=12)


@model(.5)
def solar(m):
    for i in range(4):
        m.box(glass('#101c40'), i * 3 - 4.5, 0, 1, 2.8, 2, .06, rx=25)
        m.rod(STEEL, (i * 3 - 4.5, 0, 0), (i * 3 - 4.5, 0, 1), .05, n=5)


@model(.5)
def can(m):
    m.lathe(metal('#c02020'), [(0, 0), (.03, 0), (.034, .01), (.03, .05), (.034, .08), (.03, .12), (.027, .125), (0, .12)], n=14, jit=.25, rx=80, z=.035)


@model(0, False)
def drone(m):
    m.ball(DARK, 0, 0, 0, .06, (1, 1.6, .8), 2); m.ball(CYAN, 0, -.09, 0, .02, sub=1)
    for s in (-1, 1): m.sheet(M('clear', '#c0e0ff'), lambda u, v: (s * (.03 + u * .16), (v - .5) * .06 * (1 - u * .5), .03), 2, 1)


@model(.6)
def lamp(m):
    m.tube(shell('#e8e0d0'), curve([(0, 0, 0), (0, 0, 2), (.3, 0, 3.2), (.9, 0, 3.5)], 4), taper(13, .1, .04), 8)
    m.ball(WARM, .95, 0, 3.35, .18, (1, 1, 1.3))


@model(.6)
def bench(m):
    m.sheet(WOOD, lambda u, v: (-1 + 2 * u, -.25 + .5 * v + .2 * math.sin(u * 3.14), .45), 8, 1)
    m.box(WOOD, 0, .1, .4, 2, .45, .06)
    for s in (-.7, .7): m.box(PALE, s, .1, 0, .15, .4, .42)


# ------------------------------------------------------------------ interiors
@model(1, False)
def interior(m):
    """Inside Orlando's house: cushions, chairs, pictures and shafts of sun. Open roof for the sun to enter."""
    R = 7; f = ell(R, 5.5, .05, 2)
    m.cyl(BOARDS, 0, 0, -.2, 8, .2, n=40)
    W = shell('#c8dcf0')
    # walls with tall gaps for windows
    for i in range(12):
        a0, a1 = i / 12 * TAU, (i + 1) / 12 * TAU
        seg = lambda z0, z1, mat=W, k=1: m.sheet(mat, lambda u, v: (math.cos(a0 + (a1 - a0) * u) * f(a0 + (a1 - a0) * u) * k, math.sin(a0 + (a1 - a0) * u) * f(a0 + (a1 - a0) * u) * k, z0 + (z1 - z0) * v), 4, 1)
        if i % 3 == 1: seg(0, .8); seg(2.8, 3.6)
        else:
            seg(0, 3.6)
            if i % 2 == 0:
                a = (a0 + a1) / 2; p = pol(f(a) * .97, a, 1.7)
                with m.at(p.x, p.y, p.z, rz=math.degrees(a) + 90):
                    m.cbox(WOOD, 0, 0, 0, 1.3, .06, .9); m.cbox(plain(['#c06030', '#3a7a8a', '#d0a040', '#6a8a40', '#8a4a7a', '#4a6aa0'][i // 2]), 0, .03, 0, 1.15, .04, .75)
                    m.cbox(plain('#f0e0c0'), .2, .05, .1, .3, .02, .3)
    # slatted roof lets the light fall in shafts
    for i in range(-8, 9): m.box(WOOD, i * .9, 0, 3.6, .55 if abs(i) > 2 else .7, 12, .15)
    m.cyl(M('cloth', '#b06040'), 0, 0, 0, 2.6, .02, n=32)
    m.cyl(M('cloth', '#e0b060'), 0, 0, 0, 1.8, .025, n=32)
    r = random.Random(4)
    for i in range(7):
        p = pol(3.6, .3 + i * .42, .15)
        m.ball(M('cloth', r.choice(['#c04040', '#e0a030', '#3a8a8a', '#7a5aa0'])), *p, .45, (1, 1, .4), 2, jit=.08, seed=i)
    for a in (2.6, 3.6):
        p = pol(4.6, a)
        with m.at(p.x, p.y, 0, rz=math.degrees(a) - 90):
            m.box(WOOD, 0, 0, .35, .7, .7, .1, .03); m.box(M('cloth', '#4a7a6a'), 0, 0, .45, .65, .65, .12, .05)
            m.box(WOOD, 0, -.35, .35, .7, .1, .7, .03, rx=10)
            for x in (-.3, .3):
                for y in (-.3, .3): m.box(WOOD, x, y, 0, .06, .06, .36)
    m.lathe(WOOD, [(.3, 0), (.08, .1), (.08, .4), (.6, .42), (.6, .47), (0, .47)], 3.2, -2.2, 0, n=20)
    m.lathe(gloss('#3a6aa0'), [(0, 0), (.08, 0), (.12, .12), (.05, .25), (.07, .3)], 3.2, -2.2, .47, n=12)
    for i in range(8): m.box(BOARDS, -5.2 + i * .05, 1.5 + i * .35 - 1, i * .4, 1.4, .4, .4)  # stair
    canopy(m, (5.5, 1.5, 1.3), .6, 14, 'small', r, .5, 1.2); m.lathe(plain('#b06040'), [(.2, 0), (.3, .5), (0, .5)], 5.5, 1.5, 0, n=12)


@model(1, False)
def waitroom(m):
    m.box(M('floor'), 0, 0, -.2, 12, 9, .2)
    W = M('plaster', '#c8c0b0')
    m.box(W, 0, 4.5, 0, 12, .3, 3.6); m.box(W, 0, -4.5, 0, 12, .3, 3.6); m.box(W, 6, 0, 0, .3, 9, 3.6)
    m.box(W, -6, 0, 0, .3, 9, 1); m.box(W, -6, 0, 2.8, .3, 9, .8)
    for y in (-4, -1.3, 1.3, 4): m.box(W, -6, y, 1, .3, 1 if abs(y) > 3 else .3, 1.8)
    for i in range(7): m.box(WOOD, -5 + i * 1.66, 0, 3.5, .25, 9, .25)
    m.box(WOOD, 0, 1.2, .72, 5, 1.3, .08, .02)
    for x in (-2.2, 2.2):
        for y in (.7, 1.7): m.box(WOOD, x, y, 0, .1, .1, .72)
    for x in (-1.6, 0, 1.6):
        for y, s in ((.2, 1), (2.2, -1)):
            m.box(WOOD, x, y, .42, .45, .45, .05); m.box(WOOD, x, y - s * .22, .42, .45, .05, .5)
            for dx in (-.2, .2):
                for dy in (-.2, .2): m.box(WOOD, x + dx, y + dy, 0, .04, .04, .42)
    m.box(glow('#fff0d8'), 0, 1.2, 3.3, 3, .4, .08)
    m.box(WOOD, 5.82, -2, 0, .1, 1.4, 2.4)


@model(1, False)
def hall(m):
    """The Convocation Hall: rings of seats around a round stage, screens above."""
    r = random.Random(5)
    m.cyl(M('floor', '#a09890'), 0, 0, -.3, 34, .3, n=48)
    m.cyl(WOOD, 0, 0, -.5, 6, .5, n=48); m.torus(WARM, 0, 0, 0, 6, .04, 64, 4)
    for i in range(9):
        R0 = 9 + i * 2.2; z = -.2 + i * .9
        m.lathe(M('concrete', '#b0a898'), [(R0, -1), (R0, z), (R0 + 2.2, z), (R0 + 2.2, -1)], n=64, smooth=False)
        m.lathe(M('cloth', '#7a3030'), [(R0 + .6, z), (R0 + .6, z + .45), (R0 + 1.1, z + .45), (R0 + 1.2, z + .9), (R0 + 1.3, z + .9), (R0 + 1.3, z)], n=64, smooth=False)
        cnt = int(R0 * 5)
        for k in range(cnt):
            if k % 12 == 0: continue
            a = (k + r.uniform(-.2, .2)) / cnt * TAU; p = pol(R0 + .85, a, z + .45)
            c = plain(r.choice(['#8a5a3a', '#3a6a8a', '#a08040', '#5a7a4a', '#7a4a6a', '#c8c0b0', '#404850']))
            m.cyl(c, p.x, p.y, p.z, .24, .6, .17, 6); m.ball(plain(r.choice(['#8a5a3a', '#6a4030', '#b08060', '#3a2a20'])), p.x, p.y, p.z + .75, .12, sub=1)
    m.lathe(M('concrete', '#807870'), [(30, 0), (30, 22), (20, 28), (0, 30)], n=48)
    bmesh.ops.reverse_faces(m.bm, faces=[f for f in m.bm.faces if f.calc_center_median().length > 29.5 or f.calc_center_median().z > 21.5])
    for i in range(14):
        a = i / 14 * TAU; p = pol(29.3, a, 14)
        with m.at(p.x, p.y, p.z, rz=math.degrees(a) + 90):
            m.cbox(DARK, 0, 0, 0, 10, .4, 6.5)
            c = r.choice(['#203850', '#40304a', '#20403a', '#4a3828'])
            m.cbox(glow(c), 0, .22, 0, 9.4, .05, 5.9)
            fc = glow(r.choice(['#8a6a50', '#5a8a7a', '#7a7a9a', '#9a7a60']))
            m.ball(fc, 0, .25, .6, 1.1, (1, .1, 1.25), 2); m.ball(fc, 0, .25, -2.2, 2.2, (1.2, .08, .5), 2)
            if i % 3 == 0:
                for s in (-1, 1): m.ball(fc, s * 2.6, .25, 0, 1.5, (.6, .05, 1.4), 2, ry=s * 30)
    m.torus(COLD, 0, 0, 20, 8, .15, 48, 4)
    for i in range(12):
        a = i / 12 * TAU; m.cyl(STEEL, *pol(7.5, a, -.3), .08, 1.3, n=6); m.ball(CYAN, *pol(7.5, a, 1.1), .12, sub=1)


@model(1)
def offal(m):
    """One of Orlando's offal trees in its vat."""
    r = random.Random(7)
    m.lathe(STEEL, [(0, 0), (1.3, 0), (1.4, .1), (1.4, .6), (1.2, .7), (0, .7)], n=24)
    m.cyl(M('clear', '#c0f0e0'), 0, 0, .7, 1.2, 3, n=24, cap=False)
    m.lathe(STEEL, [(0, 3.7), (1.3, 3.7), (1.3, 3.9), (.4, 4.2), (.3, 6), (0, 6)], n=24)
    m.torus(glow('#60ffc0'), 0, 0, .72, 1.15, .03, 24, 4)
    tips = []; grow(m, r, (0, 0, .7), (0, 0, 1), 1.2, .12, 2, tips, .3, 3, M('flesh', '#c08078'), .5)
    for t in tips:
        t.z = min(t.z, 3.4); h = math.hypot(t.x, t.y)
        if h > .95: t.x *= .95 / h; t.y *= .95 / h
        m.ball(M('flesh', r.choice(['#8a2a2a', '#b05a50', '#c89080', '#6a2028'])), *t, r.uniform(.12, .22), (1, .8, 1.2), 2, jit=.2, seed=r.randint(0, 99))


@model(1)
def foundry(m):
    f = ell(14, 9, .06, 4)
    blob(m, shell('#e8e8e0'), f, 8, 48, 10, -.3, lambda t: 1 if t < .5 else math.sqrt(max(0, 1 - ((t - .5) / .5) ** 2)) * .97 + .03)
    band(m, WIN, f, 1, 2.6, 1.005, n=48)
    for i in range(5): m.cyl(shell('#60a890'), -8 + i * 4, 3, 4, 1, 8 + (i % 2) * 3, .8, 16)


@model(.8)
def table(m):
    m.lathe(WOOD, [(.4, 0), (.1, .1), (.08, .7), (1, .72), (1, .78), (0, .78)], n=24)
    r = random.Random(1)
    for i in range(5):
        p = pol(.55, i * 1.3, .78); m.cyl(gloss('#f0f0e8'), *p, .16, .02, n=12); m.ball(plain(r.choice(['#c03020', '#e0a020', '#60a030'])), p.x, p.y, .85, .07, sub=1)


@model(.8)
def feast(m):
    r = random.Random(6)
    m.box(M('cloth', '#f4f0e8'), 0, 0, .3, 5, 1.4, .5, .02)
    for x in (-2.2, 2.2):
        for y in (-.5, .5): m.box(WOOD, x, y, 0, .08, .08, .3)
    for i in range(16):
        x, y = r.uniform(-2.2, 2.2), r.uniform(-.45, .45)
        m.cyl(gloss('#ffffff'), x, y, .8, .18, .02, n=12)
        for k in range(4): m.ball(gloss(r.choice(['#b02020', '#e09020', '#70a030', '#602060', '#c89050'])), x + r.uniform(-.07, .07), y + r.uniform(-.07, .07), .87, .06, sub=1)
    for x in (-1.5, 0, 1.5): m.lathe(glass('#204020'), [(0, 0), (.05, 0), (.05, .22), (.02, .28), (.02, .36), (0, .36)], x, 0, .8, n=8)


# ------------------------------------------------------------------ Paolo's courtyard
@model(1)
def courtyard(m):
    K = M('marble', '#2a2a2e'); K2 = M('marble', '#3a3a40')
    def hexring(mat, r0, r1, z0, z1):
        m.lathe(mat, [(r0, z0), (r0, z1), (r1, z1), (r1, z0), (r0, z0)], n=6, smooth=False)
    hexring(K, 5, 16, -.5, 0)
    hexring(K2, 4.2, 5.2, -.6, .25); hexring(GOLD, 5.18, 5.24, .0, .26)
    hexring(K, 3.4, 4.2, -.8, -.2); hexring(K2, 2.6, 3.4, -1, -.5)
    m.prism(K, ngon(2.7, 6), .2, z=-1.1)
    m.prism(M('pool', '#1a4a50'), ngon(4.25, 6), .02, z=.05)
    for i in range(6):
        a = i / 6 * TAU
        m.beam(GOLD, pol(5.3, a, .005), pol(16, a, .005), .06, .01)
        p = pol(13, a + TAU / 12)
        m.lathe(K2, [(.7, 0), (.7, .3), (.45, .5), (.4, 4.5), (.6, 4.8), (.7, 5), (0, 5)], p.x, p.y, 0, n=6, smooth=False)
        m.torus(GOLD, p.x, p.y, 4.6, .5, .05, 12, 4)
        q = pol(13, a + TAU / 12 + TAU / 6)
        if i not in (1, 4):
            c = (p + q) / 2; d = q - p
            with m.at(c.x, c.y, 0, rz=math.degrees(math.atan2(d.y, d.x))):
                m.box(K, 0, 0, 0, 12, .5, .7); m.box(GOLD, 0, 0, .7, 12, .55, .05)
                m.arch(K2, 0, 0, 5, 11.5, 0, .6, .6, 16)
    r = random.Random(3)
    for i in range(160):  # flecks of gold
        p = pol(r.uniform(5.6, 13), r.uniform(0, TAU)); m.box(GOLD, p.x, p.y, 0, .05, .05, .006, rz=r.uniform(0, 90))


@model(0)
def lizard(m):
    G = M('flesh', '#7a7a78')
    m.tube(G, [(0, -.16, .03), (0, -.13, .035), (0, -.09, .035), (0, 0, .035), (0, .08, .03), (.03, .18, .015), (.08, .28, .008)], [.008, .025, .022, .035, .025, .012, .002], 8, flat=.7)
    for s in (-1, 1):
        for y in (-.06, .06): m.tube(G, [(s * .02, y, .03), (s * .06, y, .03), (s * .07, y - .02, 0)], .008, 5)
