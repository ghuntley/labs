# Buildings and street furniture, from the moon strip to the stacked suburbs.
from reg import *
from nature import broadleaf, tuft, palm_tree


def win(m, x, y, z, w=1.2, h=1.4, rz=0, on=True, frame=WHITE, c='#ffc880', cross=True):
    with m.at(x, y, z, rz):
        m.box(frame, 0, 0, -.08, w + .16, .12, h + .16)
        m.box(lit(c) if on else PANE, 0, -.05, 0, w, .06, h)
        if cross: m.box(frame, 0, -.08, 0, .05, .05, h); m.box(frame, 0, -.08, h / 2, w, .05, .05)
        m.box(frame, 0, -.08, -.14, w + .3, .2, .07)


def door(m, x, y, z=0, rz=0, c='#8a2a24', w=1.1, h=2.2, frame=WHITE, mat=None):
    with m.at(x, y, z, rz):
        m.box(frame, 0, 0, 0, w + .24, .14, h + .12); m.box(mat or gloss(c), 0, -.05, 0, w, .1, h)
        for k in (.3, 1.2): m.box(mat or gloss(c), 0, -.11, k, w - .3, .03, .7, .01)
        m.ball(GOLD, w * .36, -.15, 1.05, .04, sub=1)


def house(m, seed, W=10, D=8, H=5.6, wall='#e8dcc8', roof='#707078', trim='#3a5a7a', cheap=False, on=.6):
    """A suburban house, front toward -Y."""
    r = random.Random(seed); S = M('siding', wall); R = M('roof', roof)
    m.box(CONC, 0, 0, -.6, W + .1, D + .1, 1.0)
    m.box(S, 0, 0, .4, W, D, H)
    m.gable(R, 0, 0, H + .4, D, W, D * .32, .5, .18, S, rz=90)
    if cheap:
        for i in range(3):
            for k in range(2 if H > 4 else 1):
                m.box(lit('#ffc880') if r.random() < on else PANE, (i - 1) * W / 3.2, -D / 2 - .03, 1.3 + k * 2.8, 1.3, .08, 1.4)
                m.box(lit('#ffc880') if r.random() < on else PANE, (i - 1) * W / 3.2, D / 2 + .03, 1.3 + k * 2.8, 1.3, .08, 1.4)
        return
    m.box(WHITE, 0, 0, H + .25, W + .12, D + .12, .18)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(WHITE, sx * W / 2, sy * D / 2, .4, .16, .16, H)
    floors = 2 if H > 4 else 1; n = max(3, int(W / 3))
    for k in range(floors):
        for i in range(n):
            x = (i - (n - 1) / 2) * (W - 2.4) / (n - 1)
            if k == 0 and i == n // 2: door(m, x, -D / 2, .4, c=trim); continue
            win(m, x, -D / 2, 1.3 + k * 2.8, on=r.random() < on)
            for s in (-1, 1): m.box(gloss(trim), x + s * .9, -D / 2 - .04, 1.25 + k * 2.8, .4, .06, 1.5)
            win(m, x, D / 2, 1.3 + k * 2.8, rz=180, on=r.random() < on, cross=False)
        for s in (-1, 1):
            for y in (-D / 4, D / 4): win(m, s * W / 2, y, 1.3 + k * 2.8, rz=s * 90, on=r.random() < on, cross=False)
    x = (n // 2 - (n - 1) / 2) * (W - 2.4) / (n - 1)
    m.box(M('deck'), x, -D / 2 - 1, 0, 3.4, 2, .4); m.box(CONC, x, -D / 2 - 2.3, 0, 2, .6, .2)
    for s in (-1, 1): m.cyl(WHITE, x + s * 1.5, -D / 2 - 1.8, .4, .1, 2.6, n=10)
    m.gable(R, x, -D / 2 - 1, 3.0, 3.4, 2.2, .9, .2, .12, S)
    m.box(M('brick'), W / 2 - 1.5, 1, H, 1, 1, D * .32 + 1.6)


@model()
def villa(m): house(m, 1)
@model()
def villa2(m): house(m, 2, 12, 9, 5.8, '#c8d8e8', '#505868', '#f0f0f0')


@model()
def modern(m):
    """A glass-fronted house with a cantilevered upper floor."""
    m.box(M('stucco', '#f0f0f0'), 0, 0, 0, 14, 9, 3.4); m.box(lit('#ffd8a0'), -1, -4.52, .3, 9, .06, 2.7)
    for i in range(6): m.box(DARK, -5.5 + i * 1.8, -4.56, .3, .08, .08, 2.7)
    m.box(M('laminate', '#c8a888'), 2, -1, 3.4, 13, 10, 3.2); m.box(lit('#ffe0b0'), 2, -6.02, 4.2, 10, .06, 1.6)
    m.box(DARK, 2, -1, 6.6, 13.6, 10.6, .25); m.box(DARK, 0, 0, 3.3, 14.4, 9.4, .2)
    m.box(M('deck'), -1, -6.5, 0, 12, 4, .25)


def pod(m, seed, R=16, cheap=False):
    """One household sealed in its own bubble on a floating island."""
    r = random.Random(seed)
    m.lathe(M('hullp', '#d8dce4'), [(0, -R * .75), (R * .15, -R * .7), (R * .5, -R * .4), (R * .9, -R * .12), (R, -.6), (R, 0)], n=16 if cheap else 32)
    m.cyl(M('grass'), 0, 0, -.3, R * .98, .35, n=16 if cheap else 32)
    m.torus(WHITE, 0, 0, 0, R, .5, 16 if cheap else 40, 6)
    m.torus(glow(r.choice(['#60c8ff', '#ffd080', '#a0ffd0'])), 0, 0, -1.6, R * .93, .18, 16 if cheap else 32, 4)
    m.cyl(glow('#60c0ff'), 0, 0, -R * .75 - .3, R * .14, .5, n=12)
    walls = ['#f0e0c8', '#c8dcf0', '#f0c8c8', '#d0e8c8', '#f4f0e0']
    with m.at(0, 2, 0, r.uniform(-20, 20)): house(m, seed, r.uniform(9, 12), 8, r.choice([3.2, 5.6, 5.6]), r.choice(walls), r.choice(['#606068', '#806050', '#506070']), r.choice(['#8a2a24', '#2a4a7a', '#2a6a4a']), cheap=cheap)
    m.box(M('pavers'), 0, -8, 0, 2.2, 12, .1)
    for i in range(3):
        a = r.uniform(0, 6.28); x, y = math.cos(a) * R * .72, math.sin(a) * R * .72
        if abs(x) < 7 and y > -4: x = math.copysign(10, x)
        with m.at(x, y, 0):
            if cheap: m.cyl(BARK, 0, 0, 0, .3, 3, n=5, cap=False); canopy(m, (0, 0, 4.5), 2, 8, 'oak', r, 2.2)
            else: broadleaf(m, seed * 7 + i, 5.5, r.choice(['oak', 'oak', 'maple']), .7, .22, 1.1, 6)


@model(.5, False)
def pod1(m): pod(m, 1)
@model(.5, False)
def pod2(m): pod(m, 5)
@model(0, False)
def podFar(m): pod(m, 9, cheap=True)
@model(0, False)
def podFar2(m): pod(m, 12, cheap=True)


@model(.5, False)
def estate(m):
    """A whole cul-de-sac on one great platform."""
    R = 70
    m.lathe(M('hullp', '#c8ccd4', 4), [(0, -50), (15, -45), (45, -22), (66, -6), (R, -2), (R, 0)], n=40)
    m.cyl(M('grass', '#ffffff', 3), 0, 0, -.5, R - 1, .6, n=40); m.torus(WHITE, 0, 0, 0, R, 1.5, 48, 6); m.torus(glow('#ffd890'), 0, 0, -5, 67, .5, 40, 4)
    m.cyl(M('asphalt'), 0, 0, .1, 16, .1, n=24)
    for i in range(8):
        a = i * 45 + 10
        with m.at(rz=a):
            with m.at(0, 42, 0): house(m, i, 12, 9, 5.6, ['#f0e0c8', '#c8dcf0', '#f0c8c8', '#d0e8c8'][i % 4], '#606068', cheap=True)
            m.box(M('asphalt'), 0, 26, .1, 4, 22, .08)
    r = random.Random(1)
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(55, 64)
        with m.at(math.cos(a) * d, math.sin(a) * d, 0): m.cyl(BARK, 0, 0, 0, .4, 4, n=5, cap=False); canopy(m, (0, 0, 6), 2.5, 7, 'oak', r, 3)


def tower(m, seed, W, D, H, c='#a8b0c0'):
    r = random.Random(seed); z = 0; w, d = W, D
    for k in range(r.randint(2, 3)):
        h = H * (.5 if k == 0 else .3)
        m.box(M('city', c), 0, 0, z, w, d, h); m.box(DARK, 0, 0, z + h, w + 1, d + 1, 1.2)
        z += h + 1.2; w *= .75; d *= .75
    m.cyl(STEEL, 0, 0, z, .6, H * .15, .2, 6); m.ball(glow('#ff2010'), 0, 0, z + H * .15, 1, sub=1)
    m.quad(M('screen', r.choice(NEON)), 0, -D / 2 - .3, H * .25, W * .7, H * .18)
    m.box(neon(seed), 0, 0, H * .5, W + 1.3, D + 1.3, .5)


@model(.3)
def tower1(m): tower(m, 1, 30, 30, 160)
@model(.3)
def tower2(m): tower(m, 2, 40, 26, 110, '#c0b0a0')
@model(.3)
def tower3(m):
    m.cyl(M('city', '#90a0b8'), 0, 0, 0, 18, 200, 12, 20, smooth=False)
    for z in (50, 100, 150, 200): m.torus(glow('#40c0ff'), 0, 0, z, 18 - z * .03 + .5, .6, 24, 4)
    m.cyl(STEEL, 0, 0, 200, 3, 40, .3, 8)


@model(0)
def sprawl(m):
    """Distant low city."""
    r = random.Random(5)
    for i in range(26):
        w, d, h = r.uniform(15, 40), r.uniform(15, 40), r.uniform(8, 45)
        m.box(M('city', r.choice(['#9098a0', '#a09890', '#808890'])), r.uniform(-150, 150), r.uniform(-150, 150), -5, w, d, h)


@model(.4, False)
def pylon(m):
    """A mast carrying suburb platforms."""
    m.cyl(M('concrete', '#c0c4cc', 4), 0, 0, -400, 9, 520, 6, 16)
    for z in range(-300, 120, 60):
        m.cyl(M('hullp', '#ffffff', 3), 0, 0, z, 13, 6, 13, 20); m.torus(glow('#ffb060'), 0, 0, z + 3, 13.3, .4, 24, 4)
    m.ball(glow('#ff2010'), 0, 0, 122, 2, sub=1)


@model(.3, False)
def dropRing(m):
    """One hoop of a droptube."""
    m.torus(M('hullp'), 0, 0, 0, 34, 1.6, 48, 8); m.torus(glow('#40e0ff'), 0, 0, 0, 32.2, .35, 48, 4)
    for i in range(6):
        with m.at(rz=i * 60): m.box(DARK, 37, 0, -3, 5, 5, 6); m.box(glow('#ffb040'), 34.4, 0, -2, .3, 3, 4)


@model(.3, False)
def skyBridge(m):
    m.box(M('hullp', '#c8ccd4', 2), 0, 0, 0, 300, 14, 6); m.cyl(clear('#80c0ff'), -150, 0, 10, 6, 300, n=12, ry=90, cap=False)
    for x in range(-140, 150, 20): m.torus(STEEL, x, 0, 10, 6.2, .4, 12, 4, ry=90)
    m.box(glow('#ffd080'), 0, 0, -1, 300, 2, 1)


@model(.4, False)
def billboard(m):
    """A floating advertisement. The face is filled in by the game."""
    m.box(DARK, 0, 0, -9, 34, 1.5, 18, .3); m.box(glow('#ffffff'), 0, -.2, -9.6, 34, 1.2, .4); m.box(glow('#ffffff'), 0, -.2, 9.2, 34, 1.2, .4)
    for s in (-1, 1): m.cyl(STEEL, s * 12, 0, -13, 1.5, 4, 2, 10); m.cyl(glow('#60c0ff'), s * 12, 0, -13.4, 1.3, .4, n=10)


@model(.5)
def stack(m):
    """Factory chimney, 120 m."""
    m.cyl(M('concrete', '#b0a8a0', 3), 0, 0, -5, 9, 125, 5.5, 20)
    for z in (90, 105): m.cyl(plain('#a03028'), 0, 0, z, 9 - (z + 5) * .028 + .1, 7, 9 - (z + 12) * .028 + .1, 20)
    m.torus(DARK, 0, 0, 120, 5.6, .6, 20, 5); m.ball(glow('#ff2010'), 6.5, 0, 100, .8, sub=1)


@model(.5)
def cooler(m):
    prof = [(34 - 14 * math.sin(min(1, t * 1.25) * math.pi / 2) + max(0, t - .8) * 20, t * 100 - 5) for t in [i / 10 for i in range(11)]]
    m.lathe(M('concrete', '#b8b4ac', 5), prof, n=32); m.lathe(M('concrete', '#605c58', 5), [(r - 1, z) for r, z in prof[::-1]], n=32)


@model(.5)
def airFactory(m):
    m.box(M('ribbed', '#a0a8b0', 3), 0, 0, -5, 120, 70, 40)
    for i in range(4):
        x = -42 + i * 28; m.cyl(STEEL, x, 0, 35, 12, 10, 13, 20); m.cyl(BLACK, x, 0, 45, 11.5, .3, n=20)
        for k in range(5): m.box(DARK, x, 0, 45.3, 22, 2.5, .4, rz=k * 36)
        m.torus(glow('#80e0ff'), x, 0, 45, 13, .4, 24, 4)
    for i in range(6): m.tube(M('rust'), [(-55 + i * 22, -35, 25), (-55 + i * 22, -42, 25), (-55 + i * 22, -44, 20), (-55 + i * 22, -44, 0)], 2, 8)
    m.box(glow('#ffc060'), 0, -35.2, 30, 110, .4, 1)


@model(.3)
def shanty(m):
    r = random.Random(3)
    for i in range(30):
        x, y = r.uniform(-40, 40), r.uniform(-40, 40); w, d, h = r.uniform(4, 8), r.uniform(4, 7), r.uniform(3, 6)
        with m.at(x, y, -1, r.uniform(-15, 15)):
            m.box(M(r.choice(['rust', 'iron', 'oldsiding']), r.choice(['#ffffff', '#c0a090', '#90a0b0'])), 0, 0, 0, w, d, h + 1)
            m.box(M('iron', '#a09080'), 0, 0, h + 1, w + .6, d + .6, .15, rx=r.uniform(-8, 8))
            if r.random() < .5: m.box(lit('#ffa050'), 0, -d / 2 - .05, 2.2, 1, .1, .8)


@model(.5)
def pyramid(m):
    """The glowing mall pyramid."""
    for i in range(8):
        w = 80 - i * 9; m.prism(glass('#302848'), ngon(w * .7, 4, 45), 6, z=i * 6, top=(w - 9) / w)
        m.prism(M('pulse', NEON[i % 6]), ngon(w * .7 + .6, 4, 45), .7, z=i * 6)


@model(.5)
def domeMall(m):
    m.cyl(M('stucco', '#e8e0d8', 3), 0, 0, -3, 60, 15, n=40)
    m.lathe(glass('#507090'), [(58 * math.cos(a), 12 + 36 * math.sin(a)) for a in [i / 10 * 1.5708 for i in range(11)]], n=40)
    for i in range(12):
        a = i * math.pi / 6; m.tube(WHITE, [(58.3 * math.cos(t) * math.cos(a), 58.3 * math.cos(t) * math.sin(a), 12 + 36.3 * math.sin(t)) for t in [k / 8 * 1.5 for k in range(9)]], .6, 5)
    m.torus(glow('#ff40a0'), 0, 0, 12, 60.5, .8, 48, 4)


# ------------------------------------------------------------------ the moon
def ribs(m, R, H, n=12, mat=STEEL, t=.3, z=0, broken=0, seed=0):
    r = random.Random(seed)
    for i in range(n):
        a = i * 2 * math.pi / n; top = 1.5 if not broken else r.uniform(.3, 1.5) if r.random() < broken else 1.5
        m.tube(mat, [(R * math.cos(u) * math.cos(a), R * math.cos(u) * math.sin(a), z + H * math.sin(u)) for u in [k / 10 * top for k in range(11)]], t, 6)


@model(.5)
def moonDome(m):
    m.cyl(HULL, 0, 0, -2, 30, 6, n=40)
    m.lathe(glass('#283848'), [(29 * math.cos(a), 4 + 20 * math.sin(a)) for a in [i / 10 * 1.5708 for i in range(11)]], n=40)
    ribs(m, 29.2, 20.2, 16, WHITE, .4, 4)
    for k, u in enumerate((.3, .7, 1.1)): m.torus(neon(k), 0, 0, 4 + 20.3 * math.sin(u), 29.3 * math.cos(u), .35, 40, 4)
    m.torus(lit('#ffd8a0'), 0, 0, 2, 30.1, .8, 40, 4)


@model(.5)
def ruinDome(m):
    m.cyl(M('concrete', '#908c88', 2), 0, 0, -2, 20, 4, n=24); ribs(m, 19.5, 14, 14, RUST, .35, 2, .8, 3)
    m.torus(RUST, 0, 0, 2 + 14 * math.sin(.5), 19.5 * math.cos(.5), .3, 20, 4, arc=230)


@model()
def junk(m):
    r = random.Random(6)
    for i in range(14):
        x, y = r.gauss(0, 3), r.gauss(0, 3)
        if i % 3 == 0: m.cbox(r.choice([RUST, PLATE, HULL]), x, y, .3, r.uniform(1, 3), r.uniform(.8, 2), r.uniform(.2, 1), rz=r.uniform(0, 180), rx=r.uniform(-30, 30))
        elif i % 3 == 1: m.cyl(r.choice([RUST, STEEL]), x, y, .4, r.uniform(.3, .6), r.uniform(1, 3), n=10, rx=r.uniform(60, 100), rz=r.uniform(0, 360))
        else: m.ball(chrome(r.choice(NEON)), x, y, .1, .3, (1.4, 1, .3), 1, jit=.4, seed=i)


@model(.3)
def moonTube(m):
    """A 40 m run of transit tube along Y."""
    m.cyl(clear('#90b0d0'), 0, -20, 5, 4, 40, n=16, rx=-90, cap=False)
    for y in range(-20, 21, 8): m.torus(HULL, 0, y, 5, 4.1, .3, 20, 5, rx=90); m.box(CONC, 0, y, -2, 3, 1.5, 3.4)
    m.box(DARK, 0, 0, 2.2, 5, 40, .4); m.box(glow('#ff60c0'), 0, 0, 2.6, .4, 40, .1)


def shopfront(m, seed, W=10, D=8, H=7):
    r = random.Random(seed); c = NEON[seed % 6]; c2 = NEON[(seed + 2) % 6]
    body = M(r.choice(['hullp', 'stucco', 'facade']), r.choice(['#c8c0d8', '#e0d0c0', '#a8b8d0']))
    m.box(body, 0, 0, 0, W, D, H, .3, seg=2)
    m.box(DARK, 0, -D / 2, 0, W - 1, .3, 3.6)
    m.quad(M('screen', c2), -W * .2, -D / 2 - .17, .6, W * .45, 2.6)
    m.box(lit('#ffe8c8'), W * .25, -D / 2 - .16, 0, 1.8, .05, 2.8)
    m.box(gloss(c), 0, -D / 2 - .7, 3.6, W - .4, 1.6, .2, .05); m.box(glow(c), 0, -D / 2 - 1.5, 3.62, W - .4, .06, .14)
    for s in (-1, 1): m.box(glow(c2), s * (W / 2 - .2), -D / 2 - .05, 0, .15, .15, H)
    m.box(DARK, 0, -D / 2 - .1, 4.2, W - 1.6, .3, 2.2)
    m.mark('sign', 0, -D / 2 - .3, 5.3)
    k = seed % 3
    if k == 0: m.lathe(glass('#403060'), [(3.5 * math.cos(a), H + 3 * math.sin(a)) for a in [i / 6 * 1.5708 for i in range(7)]], n=20); m.torus(glow(c), 0, 0, H + .1, 3.6, .15, 24, 4)
    elif k == 1: m.cyl(body, 2, 1, H, 1.8, 5, 1.2, 16); [m.torus(glow(c2), 2, 1, H + 1 + i * 1.4, 1.75 - i * .17, .1, 20, 4) for i in range(3)]
    else: m.torus(glow(c), 0, 0, H + 3, 2.4, .25, 28, 6, rx=90); m.ball(gloss(c2), 0, 0, H + 3, 1.2, sub=2); m.rod(STEEL, (0, 0, H), (0, 0, H + 1), .15)


@model()
def shop1(m): shopfront(m, 0)
@model()
def shop2(m): shopfront(m, 1, 12, 8, 8)
@model()
def shop3(m): shopfront(m, 2, 9, 8, 7)
@model()
def shop4(m): shopfront(m, 3, 11, 8, 9)


@model()
def stuccoMall(m):
    S = M('stucco', '#f0c8a0')
    m.box(S, 0, 0, 0, 24, 12, 8, .2)
    for i in range(5): m.arch(M('stucco', '#e0a880'), -9 + i * 4.5, -6.6, 0, 3.2, 3, .6, 1.2, fill=5.4)
    for i in range(5): m.box(lit('#fff0d0'), -9 + i * 4.5, -6.02, 0, 3, .05, 4)
    m.box(M('roof', '#e08060'), 0, -6.6, 5.4, 24.4, 2, .4)
    m.box(S, 0, -5, 8, 10, 2, 4, .2); m.box(glow('#ff8040'), 0, -6.05, 11.6, 10, .1, .2); m.mark('sign', 0, -6.1, 10)


@model()
def foamPool(m):
    r = random.Random(1)
    m.lathe(gloss('#f0f0f8'), [(4.2, 0), (4.2, .7), (3.8, .7), (3.7, .1)], n=36); m.torus(glow('#40ff90'), 0, 0, .72, 4, .06, 36, 4)
    m.cyl(M('pool', '#60e040'), 0, 0, .4, 3.75, .02, n=36)
    for i in range(70):
        a, d = r.uniform(0, 6.28), 3.4 * math.sqrt(r.random()); s = r.uniform(.25, .7)
        m.ball(plain(r.choice(['#ffffff', '#f0fff0', '#e8ffe0', '#fff0fa'])), math.cos(a) * d, math.sin(a) * d, .5 + (3.4 - d) * .12 * r.random(), s, (1, 1, .7), 2)
    m.cyl(CHROME, 4.8, 0, 0, .15, 2.5, n=10); m.tube(gloss('#ff8020'), curve([(4.8, 0, 2.4), (4.5, .3, 3), (3.6, .2, 2.8)], 4), .08, 6)


@model()
def neonPost(m):
    m.cyl(DARK, 0, 0, 0, .12, 5, .08, 8); m.torus(glow('#ff40c0'), 0, 0, 5, .7, .08, 20, 5); m.torus(glow('#40d0ff'), 0, 0, 4.4, .45, .06, 16, 4)


@model(.3, False)
def bigDome(m):
    """The frame of the dome over the strip."""
    ribs(m, 90, 55, 20, M('steel', '#505868'), .7)
    for u in (.25, .55, .85, 1.15): m.torus(M('steel', '#505868'), 0, 0, 55 * math.sin(u), 90 * math.cos(u), .5, 48, 4)


# ------------------------------------------------------------------ street level
@model()
def ranch(m): ranch_house(m, 1, '#a8b8a0')
@model()
def ranch2(m): ranch_house(m, 2, '#c8b090', 11)


def ranch_house(m, seed, c, W=13, durn=False):
    r = random.Random(seed); S = M('oldsiding', c); D = 8
    m.box(CONC, 0, 0, -.5, W + .1, D + .1, .8); m.box(S, 0, 0, .3, W, D, 2.8)
    m.gable(M('roof', '#807870'), 0, 0, 3.1, D, W, 1.3, .6, .15, S, rz=90)
    door(m, 0, -D / 2, .3, mat=M('wood', '#c8a080') if durn else None, c='#5a6a60', frame=plain('#c8c0b0'))
    for x in (-W * .32, W * .3): win(m, x, -D / 2, 1.2, 1.8, 1.2, on=durn or r.random() < .5, frame=plain('#c8c0b0'), c='#e0a860')
    m.box(CONC, 0, -D / 2 - .8, 0, 2.4, 1.6, .3); m.box(M('pavers'), 0, -D / 2 - 5, -.05, 1.4, 7, .1)
    m.box(M('brick'), -W / 2 + 2, 1.5, 3, .8, .8, 2.2)
    m.rod(STEEL, (3, 1, 4), (3, 1, 6.5), .03, n=4)
    for k in range(4): m.rod(STEEL, (2.4 + k * .1, 1, 5.4 + k * .3), (3.6 - k * .1, 1, 5.4 + k * .3), .015, n=4)
    if durn:
        for i in range(10):
            with m.at(-6 + i * .5 + (4 if i > 9 else 0) - 1, -D / 2 - 1.2 - (i % 2) * .5, 0):
                if abs(-7 + i * .5) > 1.6: tuft(m, 'bloom', 3, .4, r, h=.35)
        m.ball(WARM, .9, -D / 2 - .15, 2.2, .1, sub=1)


@model()
def durnHouse(m): ranch_house(m, 3, '#b0a0b8', 12, True)


@model()
def hoops(m):
    """The sculpture in Violet's yard."""
    m.cyl(CONC, 0, 0, 0, .6, .3, .5, 12); m.rod(RUST, (0, 0, .3), (0, 0, 1.0), .05)
    for i in range(6): m.torus([RUST, BRONZE, STEEL][i % 3], 0, 0, 1.8, .9 - i * .07, .03, 32, 5, rx=i * 50 + 20, ry=i * 70)


@model(0, False)
def spikyBall(m):
    m.ball(BRONZE, 0, 0, 0, .16, sub=2)
    for i in range(26):
        z = 1 - 2 * (i + .5) / 26; a = i * 2.4; q = math.sqrt(1 - z * z); d = V((q * math.cos(a), q * math.sin(a), z))
        m.spike(STEEL, d * .12, d * .34, .025, 5)


@model()
def mailbox(m): m.box(WOOD, 0, 0, 0, .1, .1, 1.1); m.rbox(metal('#506070'), 0, 0, 1.1, .25, .5, .25, .1)
@model()
def picket(m):
    W_ = plain('#d8d4c8')
    for i in range(20): m.box(W_, -1.9 + i * .2, 0, 0, .09, .03, 1.0)
    for z in (.3, .75): m.box(W_, 0, .03, z, 4, .04, .08)
@model()
def fence(m):
    for x in (-2, 0, 2): m.box(TIMBER, x, 0, -.2, .14, .14, 1.5)
    for z in (.5, 1.0): m.box(TIMBER, 0, 0, z, 4, .06, .14)
@model()
def streetLamp(m):
    m.cyl(DARK, 0, 0, 0, .1, 6, .07, 8); m.tube(DARK, curve([(0, 0, 5.8), (0, -.3, 6.4), (0, -1.4, 6.5)], 4), .05, 6)
    m.box(DARK, 0, -1.5, 6.4, .35, .7, .12, .03); m.box(glow('#ffd8a0'), 0, -1.5, 6.36, .28, .6, .05)
@model()
def pole(m):
    m.cyl(TIMBER, 0, 0, -.5, .16, 9.5, .12, 8); m.box(TIMBER, 0, 0, 8.3, 2.2, .12, .14)
    for x in (-.9, 0, .9): m.cyl(glass('#406050'), x, 0, 8.44, .05, .15, n=6)


@model()
def showroom(m):
    """Upcar dealership."""
    m.box(WHITE, 0, 0, 0, 30, 14, .4); m.box(glass('#304860'), 0, 0, .4, 28, 12, 6)
    for i in range(15): m.box(CHROME, -14 + i * 2, -6.05, .4, .12, .15, 6)
    m.rbox(WHITE, 0, -1.5, 6.4, 33, 18, 1.4, .5, 20); m.box(glow('#ff4020'), 0, -10.5, 6.9, 30, .1, .25)
    m.mark('sign', 0, -10.6, 9.5); m.box(DARK, 0, -10.3, 7.8, 14, .4, 3.4)
    m.box(lit('#e8f0ff'), 0, -6.1, .5, 5, .05, 3.5)


@model()
def turntable(m): m.cyl(WHITE, 0, 0, 0, 3.4, .3, 3.3, 40, b=.05); m.torus(glow('#40c0ff'), 0, 0, .3, 3.2, .04, 40, 4)
@model()
def flagPole(m): m.cyl(SILVER, 0, 0, 0, .07, 9, .05, 8); m.cyl(CONC, 0, 0, 0, .3, .3, n=10)
@model(0, False)
def bunting(m):
    cols = ['#e02020', '#f0f0f0', '#2050d0', '#f0c020']
    f = lambda t: (-10 + 20 * t, 0, 8.5 - 2.5 * math.sin(t * math.pi))
    m.tube(plain('#dddddd'), [f(i / 16) for i in range(17)], .015, 4, cap=False)
    for i in range(36):
        x, _, z = f((i + .5) / 36)
        m.sheet(M('banner', cols[i % 4]), lambda u, v, x=x, z=z: (x + (u - .5) * .45 * (1 - v * .95), 0, z - v * .6), 1, 2, two=False)


@model()
def porchSet(m):
    """The back of Quendy's house: a deck under the eaves, party light through tall windows."""
    S = M('siding', '#d8d0e0')
    m.box(S, 0, 6, -.5, 18, 8, 7); m.gable(M('roof', '#505868'), 0, 6, 6.5, 8, 18, 2.6, .6, .2, S, rz=90)
    m.box(M('deck'), 0, 0, -.5, 12, 4.2, .5)
    for i in range(4):
        x = -4.2 + i * 2.8; m.box(WHITE, x, 1.98, 0, 2.5, .1, 2.9); m.box(M('pulse', ['#ff60a0', '#8060ff', '#ff9040', '#40c0ff'][i]), x, 1.92, .1, 2.2, .04, 2.6)
        m.box(WHITE, x, 1.89, .1, .06, .04, 2.6)
    for i in range(4): win(m, -6 + i * 4, 2, 4.2, on=i % 2 == 0)
    for x in (-5.9, -2, 2, 5.9): m.box(WHITE, x, -2, 0, .18, .18, 3.2)
    m.box(M('roof', '#505868'), 0, -.2, 3.3, 12.8, 5, .15, rx=6); m.box(WHITE, 0, -2, 3.1, 12, .2, .25)
    for x0, x1 in ((-5.9, -2), (2, 5.9)):
        m.box(WHITE, (x0 + x1) / 2, -2, .95, x1 - x0, .12, .07)
        for i in range(int((x1 - x0) / .2)): m.box(WHITE, x0 + .1 + i * .2, -2, 0, .05, .05, .95)
    for s in (-1, 1):
        m.box(WHITE, s * 5.9, 0, .95, .12, 4, .07)
        for i in range(20): m.box(WHITE, s * 5.9, -1.9 + i * .2, 0, .05, .05, .95)
    for k in range(3): m.box(M('deck'), 0, -2.3 - k * .35, -.6, 3.8, .4, .45 - k * .15)
    for i in range(24): m.ball(glow('#ffc070'), -5.8 + i * .5, -2.05, 3.0 - .15 * math.sin(i * .8) ** 2, .04, sub=1)


# ------------------------------------------------------------------ farm
def meat_wall(m, L=4, H=2.6, T=1.0, seed=0, tubes=True, n=10):
    """A hedgerow of cultured beef along X."""
    o = V((seed * 3.1, seed * 1.7, 0))
    def f(u, v):
        a = (1 - v) * math.pi; x = (u - .5) * L
        end = min(1, min(u, 1 - u) * L / .5) ** .5 if not tubes else 1
        c, s = math.cos(a), math.sin(a)
        y = math.copysign(abs(c) ** .6, c) * T / 2; z = (s ** .6) * H
        k = 1 + .16 * noise.noise(V((x * 1.3, y * 2, z * 1.3)) + o) + (.05 * math.sin(x * 9) if tubes else .12 * noise.noise(V((x * .3, z, 0)) + o))
        return (x, y * k * (.3 + .7 * end), z * (.97 + .05 * noise.noise(V((x, 0, 0)) + o)) * (.5 + .5 * end) - .05)
    m.sheet(MEAT, f, n, 10, two=False, uvr=(0, 0, L / 4, 1.5))
    if tubes:
        for s in (-1, 1):
            m.tube(gloss('#a01018'), [(-L / 2 + L * i / 8, s * (T / 2 + .08), .5 + .08 * math.sin(i * 1.3 + seed)) for i in range(9)], .05, 6, cap=False)
            m.tube(clear('#ff8080'), [(-L / 2, s * (T / 2 + .1), 1.7), (L / 2, s * (T / 2 + .1), 1.7)], .07, 6, cap=False)
        m.box(STEEL, 0, 0, 0, .12, T + .4, .12)
        for s in (-1, 1): m.box(STEEL, 0, s * (T / 2 + .15), 0, .1, .1, H + .2)
        m.box(STEEL, 0, 0, H + .2, .1, T + .4, .1)


@model(.6)
def meatWall(m): meat_wall(m, 3.2, 2.5, 1.0, 1, n=10)
@model(.6)
def meatPost(m): m.ball(MEAT, 0, 0, 1.1, 1, (.75, .75, 1.5), 3, jit=.15, seed=3, flat=-1.2)
@model(.4)
def meatRow(m):
    meat_wall(m, 40, 3, 2.2, 5, tubes=False, n=40); m.tube(gloss('#a01018'), [(-20, -1.3, .6), (20, -1.3, .6)], .12, 5, cap=False)
@model()
def mirror(m):
    m.box(STEEL, 0, 0, 0, 2.2, .15, 2.4, .03); m.box(chrome('#e8f0ff'), 0, -.08, .1, 2.0, .03, 2.2)
@model()
def horn(m):
    m.ball(MEAT, 0, 0, 0, .8, (1.2, 1, .7), 3, jit=.2, seed=1)
    m.tube(plain('#e0d4b8'), curve([(0, 0, .2), (.3, 0, .9), (.9, .1, 1.4), (1.1, .2, 2.1)], 5), taper(16, .22, .01), 10)
@model()
def bigEye(m):
    m.ball(MEAT, 0, 0, .3, 1.3, (1.2, 1, .8), 3, jit=.15, seed=4)
    m.ball(gloss('#f4f0e8'), 0, -.7, .8, .7, sub=3); m.ball(gloss('#5a3a18'), 0, -1.33, .85, .3, (1, .3, 1), 2); m.ball(BLACK, 0, -1.41, .85, .15, (1, .3, 1), 2)
    m.torus(MEAT, 0, -1.0, .82, .62, .16, 20, 8, rx=90)
@model()
def vatTank(m):
    m.lathe(STEEL, [(0, 1), (2.5, 1.5), (2.5, 7), (1.5, 8), (0, 8.2)], n=24); m.cyl(gloss('#a01018'), 0, 0, 4, 2.53, 1, n=24)
    for i in range(4): a = i * 1.571 + .78; m.cyl(DARK, math.cos(a) * 2, math.sin(a) * 2, 0, .15, 1.8, n=6)


@model()
def barn(m):
    R = M('siding', '#b83a2c')
    m.box(R, 0, 0, -.5, 12, 16, 5.5); m.gable(M('iron', '#c0c0c0'), 0, 0, 5, 12, 16, 4.5, .5, .2, R)
    m.box(WHITE, 0, -8.05, 0, 4.4, .1, 4); m.box(R, 0, -8.1, .1, 4, .1, 3.7)
    for s in (-1, 1): m.beam(WHITE, (s * 2, -8.17, .1), (-s * 2, -8.17, 3.8), .15, .05)
    m.cyl(M('iron'), 10, 4, -.5, 3, 14, n=20); m.lathe(STEEL, [(3, 13.5), (2.2, 15), (0, 15.8)], 10, 4, 0, 20)


@model()
def farmStand(m):
    m.box(RAW, 0, 0, 0, 4, 1, 1.0, .02); m.box(WOOD, 0, 0, 1.0, 4.3, 1.2, .06)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(TIMBER, sx * 2, sy * .9 + .6, 0, .12, .12, 2.8 if sy < 0 else 2.5)
    for i in range(8): m.box(cloth('#c83030' if i % 2 else '#f0e8d8'), -2.1 + i * .6, .5, 2.75, .6, 2.8, .04, rx=-10)
    r = random.Random(2)
    for i in range(3):
        m.box(RAW, -1.3 + i * 1.3, 0, 1.06, 1, .7, .15)
        for k in range(10): m.torus(plain('#b87a3a' if i else '#d8a868'), -1.65 + i * 1.3 + (k % 5) * .17, -.15 + (k // 5) * .25, 1.25, .06, .035, 10, 6)
    for i in range(4): m.lathe(gloss('#c87818'), [(0, 0), (.12, 0), (.13, .25), (.05, .35), (.05, .42), (0, .42)], 2.6 + (i % 2) * .3, -.3 + (i // 2) * .3, 0, 12)


def picnic(m):
    for i in range(5): m.box(RAW, 0, -.36 + i * .18, .74, 2.2, .16, .05)
    for s in (-1, 1):
        m.box(RAW, 0, s * .75, .44, 2.2, .3, .05)
        m.beam(TIMBER, (s * .8, -.85, 0), (s * .8, -.2, .74), .08); m.beam(TIMBER, (s * .8, .85, 0), (s * .8, .2, .74), .08); m.box(TIMBER, s * .8, 0, .36, .08, 1.8, .08)


@model()
def picnicTable(m):
    picnic(m)
    m.cyl(WHITE, 0, 0, .79, .25, .015, n=16)
    for i in range(5): a = i * 1.257; m.torus(plain('#b87a3a' if i % 2 else '#d8a868'), math.cos(a) * .13, math.sin(a) * .13, .84, .05, .03, 10, 6)
    for s in (-1, 1): m.cyl(gloss('#e8e0d0'), s * .5, s * .2, .79, .04, .12, .05, 10); m.cyl(gloss('#b86a18'), s * .5, s * .2, .905, .045, .01, n=10)


@model()
def lookout(m):
    """Observation tower; the deck is at z = 14."""
    Z = 14
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(TIMBER, (sx * 5, sy * 5, -1), (sx * 3.4, sy * 3.4, Z), .4)
    for k in range(3):
        z0, z1 = k * 4.6, (k + 1) * 4.6; w0, w1 = 4.9 - z0 * .107, 4.9 - z1 * .107
        for i in range(4):
            with m.at(rz=i * 90): m.beam(TIMBER, (-w0, -w0, z0), (w1, -w1, z1), .18); m.beam(TIMBER, (w0, -w0, z0), (-w1, -w1, z1), .18); m.beam(TIMBER, (-w1, -w1, z1), (w1, -w1, z1), .2)
    m.box(M('deck'), 0, 0, Z - .25, 8, 8, .25)
    for i in range(4):
        with m.at(rz=i * 90):
            m.box(WOOD, 0, -3.9, Z + 1.0, 8, .14, .08); m.box(WOOD, 0, -3.9, Z + .5, 8, .06, .06)
            for k in range(17): m.box(TIMBER, -3.9 + k * .4875, -3.9, Z, .07, .07, 1.0)
            m.box(TIMBER, 3.9, -3.9, Z, .2, .2, 3.2)
    m.prism(M('roof', '#806050'), ngon(6.6, 4, 45), 2.2, z=Z + 3.2, top=.05)


# ------------------------------------------------------------------ shore, plaza, pool, mountains
@model()
def lifeguard(m):
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(M('timber', '#c0b8a8'), (sx * 1.3, sy * 1.3, -.5), (sx * .9, sy * .9, 2.5), .14)
    m.box(M('deck', '#c0b8a8'), 0, 0, 2.5, 2.6, 2.6, .12); m.box(M('oldsiding', '#d08060'), 0, .4, 2.6, 2, 1.6, 1.8)
    m.box(M('iron'), 0, .2, 4.5, 3, 3, .08, rx=8); m.box(plain('#e8c020'), 0, -.42, 3.2, 1.2, .04, .6)
@model()
def warnSign(m):
    m.cyl(RUST, 0, 0, -.3, .05, 2.6, n=6)
    with m.at(0, -.06, 2.1, ry=45): m.cbox(gloss('#f0c010'), 0, 0, 0, .8, .04, .8); m.cbox(BLACK, 0, -.01, 0, .7, .04, .7); m.cbox(gloss('#f0c010'), 0, -.02, 0, .64, .04, .64)
    m.box(BLACK, 0, -.11, 2.05, .08, .02, .28); m.box(BLACK, 0, -.11, 1.93, .08, .02, .08)
@model()
def pipeOut(m):
    m.tube(M('concrete', '#a0a090'), [(0, 12, 1), (0, 0, 1)], 1.6, 16, cap=False); m.tube(BLACK, [(0, 12, 1), (0, .5, 1)], 1.4, 16)
    m.torus(CONC, 0, 0, 1, 1.5, .2, 16, 5, rx=90); m.cyl(M('pool', '#70c020'), 0, -3, -.1, 3, .15, n=16)
@model()
def driftwood(m): m.tube(M('timber', '#b0a898'), [(-2, 0, .1), (-.5, .2, .2), (1, -.1, .15), (2.2, .3, .1)], [.2, .22, .15, .06], 7, jit=.2)
@model()
def umbrella(m):
    m.cyl(WHITE, 0, 0, 0, .03, 2.6, n=6)
    for i in range(8): m.lathe(cloth('#f06040' if i % 2 else '#f8f0e0'), [(1.5, 2.1), (.8, 2.45), (0, 2.6)], n=2, arc=45, a0=i * 45)
@model()
def barrels(m):
    for i, (x, y) in enumerate(((0, 0), (.7, .2), (.3, .8))):
        m.cyl(metal(['#c8a020', '#306090', '#a04030'][i]), x, y, 0, .3, .9, n=14, b=.02)
        for z in (.3, .6): m.torus(DARK, x, y, z, .305, .015, 14, 4)


@model()
def cube(m): m.box(M('concrete', '#d8d8d8', .5), 0, 0, 0, 1.4, 1.4, .48, .03)
@model()
def cubeTall(m): m.box(M('concrete', '#c8c8c8', .5), 0, 0, 0, 1.6, 1.6, 1.6, .04); m.box(M('concrete', '#e0e0e0', .5), .3, .2, 1.6, .9, .9, .9, .03)
@model()
def hoop(m):
    m.cyl(DARK, 0, 1.2, 0, .1, 3.6, n=10); m.beam(DARK, (0, 1.2, 3.3), (0, .1, 3.3), .12)
    m.box(WHITE, 0, 0, 2.9, 1.8, .05, 1.05); m.box(gloss('#d02020'), 0, -.03, 3.05, .6, .02, .45); m.box(WHITE, 0, -.04, 3.1, .5, .02, .35)
    m.torus(gloss('#f05010'), 0, -.3, 3.05, .23, .015, 20, 4)
    for i in range(10): a = i * .628; m.rod(plain('#f0f0f0'), (math.cos(a) * .23, -.3 + math.sin(a) * .23, 3.05), (math.cos(a + .5) * .14, -.3 + math.sin(a + .5) * .14, 2.65), .006, n=3)
@model()
def schoolBlock(m):
    m.box(M('concrete', '#d0c8c0'), 0, 0, -.5, 50, 16, 9); m.box(M('brick'), 0, -8.1, -.5, 50, .3, 3)
    for k in range(2):
        for i in range(12): win(m, -22 + i * 4, -8.3 if k == 0 else -8, 1.0 + k * 4, 3, 1.6 if k == 0 else 2.2, on=False, frame=DARK)
    m.box(gloss('#e0402a'), 0, -10, 3.6, 12, 4.5, .6); [m.cyl(WHITE, s * 5.5, -11.8, 0, .25, 3.6, n=12) for s in (-1, 1)]
    m.quad(M('screen', '#30a0ff'), 16, -8.4, 6.9, 12, 1.5); m.mark('sign', 0, -12.3, 5.6); m.box(DARK, 0, -12, 4.2, 12, .4, 2.8)
@model()
def bench(m):
    for i in range(4): m.box(WOOD, 0, -.2 + i * .13, .45, 1.9, .11, .04)
    for i in range(3): m.box(WOOD, 0, .28 + i * .02, .6 + i * .14, 1.9, .04, .11)
    for s in (-1, 1): m.box(DARK, s * .8, 0, 0, .06, .5, .45); m.box(DARK, s * .8, .3, .4, .06, .05, .6)
@model()
def planter(m):
    m.box(CONC, 0, 0, 0, 3, 1.2, .6, .04); r = random.Random(3)
    for i in range(4): canopy(m, (-1.1 + i * .73, 0, .9), .4, 8, 'hedge', r, .45)


@model()
def poolDeck(m):
    """A sunken pool 12 x 6 with its deck; water at z = -.15."""
    T = M('white', '#80c8e8')
    m.box(T, 0, 0, -1.8, 12, 6, .2)
    for s in (-1, 1):
        m.box(T, 0, s * 3.1, -1.8, 12.4, .2, 1.8); m.box(T, s * 6.1, 0, -1.8, .2, 6, 1.8)
        m.box(M('pavers', '#f0e8dc'), 0, s * 5.5, -.4, 22, 5, .45); m.box(M('pavers', '#f0e8dc'), s * 8.5, 0, -.4, 5, 6, .45)
        m.box(M('marble'), 0, s * 3.15, 0, 12.6, .4, .1, .02); m.box(M('marble'), s * 6.15, 0, 0, .4, 6, .1, .02)
    m.box(M('pool', '#28b8e8'), 0, 0, -.2, 12, 6, .04)
    for s in (-1, 1): m.tube(CHROME, curve([(5 + s * .3, 3.5, 0), (5 + s * .3, 3.4, .8), (5 + s * .3, 2.9, .7), (5 + s * .3, 2.8, -.8)], 4), .025, 6)
    for s in (-1, 1): m.cyl(WHITE, 0, s * 3.6, 0, .05, 2.4, n=8)
    for k in range(6): m.box(plain('#f8f8f8'), 0, 0, 1.6 + k * .14, .01, 7.2, .012)
    for k in range(40): m.box(plain('#f8f8f8'), 0, -3.5 + k * .18, 1.6, .01, .012, .72)
    m.box(WHITE, 0, 0, 2.3, .03, 7.2, .07)
@model()
def lounger(m):
    m.rbox(WHITE, 0, -.2, .25, .7, 1.4, .1, .04); m.rbox(cloth('#40a0c0'), 0, -.2, .35, .62, 1.3, .06, .03)
    with m.at(0, .5, .3, rx=50): m.rbox(WHITE, 0, .35, 0, .7, .7, .1, .04); m.rbox(cloth('#40a0c0'), 0, .35, .1, .62, .65, .06, .03)
    for sx in (-1, 1):
        for sy in (-.8, .5): m.box(WHITE, sx * .3, sy, 0, .05, .05, .28)
@model()
def gardenWall(m):
    m.box(M('stucco', '#e8dcc8'), 0, 0, -.3, 8, .5, 2.8); m.box(M('marble'), 0, 0, 2.5, 8.2, .7, .12)
    r = random.Random(4)
    for i in range(30): m.ball(BLACK, r.gauss(1, .5), -.26, 1.3 + r.gauss(0, .3), .03, (1, .3, 1), 1)


def cabin(m, W=7, D=6, H=3):
    L = M('timber', '#c09878')
    m.box(M('stone'), 0, 0, -1.5, W + .3, D + .3, 1.9)
    for i in range(int(H / .3)):
        z = .55 + i * .3
        for s in (-1, 1): m.cyl(L, -W / 2 - .3, s * D / 2, z, .17, W + .6, n=7, ry=90); m.cyl(L, s * W / 2, -D / 2 - .3, z + .15, .17, D + .6, n=7, rx=-90)
    m.box(L, 0, 0, .4, W - .1, D - .1, H)
    m.gable(M('roof', '#4a5a50'), 0, -.6, H + .5, W, D + 1.6, 2.4, .5, .18, L)
    door(m, 0, -D / 2 - .15, .4, mat=WOOD, frame=TIMBER)
    for s in (-1, 1): win(m, s * W * .3, -D / 2 - .17, 1.4, 1.1, 1.1, frame=TIMBER, c='#ffa850'); m.box(TIMBER, s * (W / 2 - .2), -D / 2 - 1.5, .4, .18, .18, H + .1)
    m.box(M('deck'), 0, -D / 2 - .8, 0, W, 1.7, .4); m.box(M('deck'), 0, -D / 2 - 1.9, -.3, 1.8, .5, .5)
    m.box(M('stone'), W / 2 + .4, 1, -1, 1.2, 1.4, H + 4.4)


@model()
def cabinOut(m): cabin(m)
@model()
def motel(m):
    cabin(m, 16, 7, 3.2)
    m.cyl(DARK, 6, -8, 0, .1, 5, n=8); m.box(DARK, 6, -8, 4, 3.4, .3, 1.4); m.box(glow('#ff3030'), 6, -8.17, 4.1, 3.2, .03, .08); m.box(glow('#40e0ff'), 6, -8.17, 5.22, 3.2, .03, .08)
    m.mark('sign', 6, -8.2, 4.7); m.box(WHITE, -4, -4.3, .4, 1.2, .7, 1.6, .03); m.box(lit('#80c0ff'), -4, -4.66, 1.4, .8, .02, .3)
@model()
def college(m):
    B_ = M('brick', '#d0b0a0')
    m.box(B_, 0, 0, -2, 36, 14, 14); m.gable(M('roof', '#506058'), 0, 0, 12, 14, 36, 4, .5, .3, B_, rz=90)
    for k in range(3):
        for i in range(10):
            if 4 <= i <= 5 and k < 2: continue
            win(m, -15.75 + i * 3.5, -7, 1 + k * 3.6, 1.4, 2.2, on=(i * 7 + k * 3) % 5 < 2, c='#ffc070')
    for i in range(4): m.cyl(M('marble'), -4.5 + i * 3, -9.5, 0, .45, 8, .38, 14)
    m.box(M('marble'), 0, -8.5, -.5, 12, 4, 1); m.box(M('marble'), 0, -8.5, 8, 12, 3.6, .8); m.gable(M('roof'), 0, -8.5, 8.8, 12, 3.6, 2.5, .2, .2, M('marble'))
    m.box(lit('#ffc070'), 0, -7.05, .5, 2.6, .1, 3.5)
    m.box(B_, 0, 0, 12, 5, 5, 10); m.cyl(lit('#fff0d0'), 0, -2.5, 19, 1.4, .1, n=20, rx=90); m.prism(metal('#5a9a80'), ngon(3.8, 4, 45), 8, z=22, top=.02)
@model()
def cocoaStand(m):
    m.box(M('raw', '#c09070'), 0, 0, 0, 3, 2, 2.6); m.box(lit('#ffb060'), 0, -1.01, 1.1, 2.2, .04, 1.0); m.box(WOOD, 0, -1.2, 1.0, 2.6, .5, .06)
    m.gable(M('roof', '#804040'), 0, -.2, 2.6, 3.4, 2.8, 1, .3, .1, RAW)
    for i in range(8): m.ball(glow('#ffd080'), -1.5 + i * .43, -1.75, 2.5, .05, sub=1)
@model()
def railing(m):
    for x in (-2, 0, 2): m.box(TIMBER, x, 0, -.5, .15, .15, 1.6)
    m.box(WOOD, 0, 0, 1.05, 4.1, .2, .08); m.box(TIMBER, 0, 0, .55, 4, .06, .1)
@model(.3)
def pylonLift(m):
    """Ski-lift tower with cables running off along Y."""
    m.cyl(STEEL, 0, 0, -2, .6, 16, .4, 10); m.box(STEEL, 0, 0, 14, 9, .6, .6)
    for s in (-1, 1):
        m.rod(BLACK, (s * 4, -80, -10), (s * 4, 0, 14.3), .06, n=4); m.rod(BLACK, (s * 4, 0, 14.3), (s * 4, 80, 40), .06, n=4)
        for k in (-1, 1):
            y = k * 30 + s * 10; z = 14.3 + (y / 80) * (25.7 if y > 0 else 24.3)
            m.rod(DARK, (s * 4, y, z), (s * 4, y, z - 3), .05, n=4); m.box(gloss('#c03030'), s * 4, y, z - 3.4, 2, .6, .15); m.box(gloss('#c03030'), s * 4, y + .3, z - 3.4, 2, .1, .7)
@model(0)
def lights(m):
    """Cul-de-sacs glittering far below."""
    r = random.Random(11)
    for i in range(40):
        cx, cy, R = r.uniform(-500, 500), r.uniform(-300, 300), r.uniform(15, 40)
        for k in range(14):
            a = k / 14 * 5.5; m.box(glow(r.choice(['#ffb060', '#ffd090', '#ffa040', '#c0d8ff'])), cx + math.cos(a) * R, cy + math.sin(a) * R, 0, 2.2, 2.2, 2.2)
        for k in range(8): m.box(glow('#ff9030'), cx + R + k * 9, cy, 0, 1.6, 1.6, 1.6)
@model()
def protest(m):
    """Placards left leaning by the road."""
    r = random.Random(3)
    for i in range(6):
        with m.at(i * 1.3 - 3, r.uniform(-.5, .5), 0, r.uniform(-20, 20), rx=-10):
            m.box(RAW, 0, 0, 0, .05, .04, 2); m.box(plain(r.choice(['#f0f0e8', '#f0d040', '#f08080'])), 0, -.03, 1.6, .9, .02, .6)
            for k in range(3): m.box(plain('#c02020' if k == 0 else '#202020'), 0, -.045, 2.02 - k * .16, r.uniform(.4, .75), .01, .08)
