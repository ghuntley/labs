# Secondary geometry laid over finished models: the vents, gutters, aerials, fins and fittings
# that break up a clean outline. Each function runs after the model's own builder.
from reg import *

DRESS = {}
def dress(*names):
    def d(f):
        for n in names: DRESS[n] = f
        return f
    return d


def rng(m): return random.Random(sum(map(ord, m.name)))


def ac_unit(m, x, y, z, s=1, rz=0, body=None):
    body = body or metal('#b8bcc0')
    with m.at(x, y, z, rz, s=s):
        m.box(DARK, 0, 0, 0, 1.5, 1.0, .12)
        m.box(body, 0, 0, .12, 1.6, 1.1, .9, .03)
        m.cyl(DARK, -.3, 0, 1.02, .4, .08, n=14); m.cyl(BLACK, -.3, 0, 1.1, .34, .01, n=14)
        for k in range(3): m.box(STEEL, -.3, 0, 1.11, .66, .03, .02, rz=k * 60)
        for k in range(5): m.box(DARK, .45, -.555, .3 + k * .13, .5, .02, .06)
        m.tube(STEEL, [(.8, .2, .5), (1.2, .2, .5), (1.3, .2, .4), (1.3, .2, 0)], .07, 6)


def vent(m, x, y, z, h=1.2, r=.15, mat=STEEL):
    m.cyl(mat, x, y, z, r, h, n=10); m.cyl(mat, x, y, z + h, r * 1.8, r * .9, r * .3, 10); m.cyl(DARK, x, y, z, r * 1.5, .1, n=10)


def mast(m, x, y, z, h=4, lamp='#ff3020'):
    m.cyl(DARK, x, y, z, .25, .2, n=8); m.cyl(STEEL, x, y, z, .07, h, .025, 6)
    for k in range(3):
        w = .9 - k * .25; m.rod(STEEL, (x - w / 2, y, z + h * (.55 + k * .13)), (x + w / 2, y, z + h * (.55 + k * .13)), .02, n=4)
    for a in (0, 2.1, 4.2): m.rod(DARK, (x, y, z + h * .6), (x + math.cos(a) * h * .3, y + math.sin(a) * h * .3, z), .012, n=3)
    m.ball(glow(lamp), x, y, z + h, .09, sub=1)


def dish(m, x, y, z, s=1, rz=0):
    with m.at(x, y, z, rz, s=s):
        m.cyl(STEEL, 0, 0, 0, .05, .7, n=6)
        with m.at(0, 0, .8, rx=55):
            m.lathe(WHITE, [(0, 0), (.3, .05), (.55, .2), (.54, .22), (.3, .08), (0, .03)], n=16)
            m.rod(STEEL, (0, -.5, .18), (0, 0, .5), .015, n=4); m.box(DARK, 0, 0, .45, .08, .08, .1)


def water_tank(m, x, y, z, s=1):
    with m.at(x, y, z, s=s):
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(DARK, sx * .8, sy * .8, 0, .12, .12, 1.6)
        m.beam(DARK, (-.8, -.8, .1), (.8, -.8, 1.5), .06); m.beam(DARK, (.8, .8, .1), (-.8, .8, 1.5), .06)
        m.box(DARK, 0, 0, 1.6, 2.2, 2.2, .1); m.cyl(M('raw', '#a08870'), 0, 0, 1.7, 1.2, 2.2, 1.1, 16)
        for k in range(3): m.torus(DARK, 0, 0, 2.1 + k * .7, 1.19 - k * .03, .025, 16, 3)
        m.cyl(M('iron'), 0, 0, 3.9, 1.3, .8, .05, 16)


def parapet(m, x, y, z, W, D, h=.5, mat=CONC, t=.25):
    for s in (-1, 1):
        m.box(mat, x, y + s * (D / 2 - t / 2), z, W, t, h); m.box(mat, x + s * (W / 2 - t / 2), y, z, t, D - 2 * t, h)
        m.box(STEEL, x, y + s * (D / 2 - t / 2), z + h, W + .08, t + .08, .05); m.box(STEEL, x + s * (W / 2 - t / 2), y, z + h, t + .08, D - 2 * t, .05)


def roofscape(m, r, x0, x1, y0, y1, z, n, s=1, kinds=('ac', 'ac', 'vent', 'mast', 'dish')):
    placed = []
    for _ in range(n * 6):
        if len(placed) >= n: break
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if any(math.hypot(x - a, y - b) < 2.4 * s for a, b in placed): continue
        placed.append((x, y)); k = r.choice(kinds)
        if k == 'ac': ac_unit(m, x, y, z, s * r.uniform(.8, 1.2), r.choice([0, 90, 180]))
        elif k == 'vent':
            for i in range(r.randint(1, 3)): vent(m, x + i * .6 * s, y, z, r.uniform(.7, 1.6) * s, .14 * s)
        elif k == 'mast': mast(m, x, y, z, r.uniform(3, 5) * s)
        elif k == 'dish': dish(m, x, y, z, s * r.uniform(1, 1.6), r.uniform(-60, 60))
        elif k == 'tank': water_tank(m, x, y, z, s)


def gutter(m, W, y, z, wall_y, mat=None, ends=(-1, 1), foot=0):
    """A gutter along X at height z with downpipes to the wall at wall_y."""
    mat = mat or metal('#c8c8c4')
    m.box(mat, 0, y, z - .06, W, .14, .12)
    out = -1 if y < wall_y else 1
    for s in ends:
        x = s * (W / 2 - .9)
        m.tube(mat, [(x, y, z), (x, y, z - .25), (x, wall_y + out * .08, z - .6), (x, wall_y + out * .08, foot + .3), (x, wall_y + out * .35, foot + .1)], .045, 6)


def chimney_cap(m, x, y, z, w=.8):
    m.box(CONC, x, y, z, w + .16, w + .16, .1)
    for s in (-1, 1): m.cyl(plain('#8a4a38'), x + s * w * .22, y, z + .1, .11, .35, .09, 8)


def meter(m, x, y, z, rz=0, h=2.6):
    with m.at(x, y, z, rz):
        m.box(metal('#8a9098'), 0, -.08, 1.2, .35, .16, .5); m.cyl(glass('#8090a0'), 0, -.16, 1.5, .09, .08, n=10, rx=90)
        m.rod(STEEL, (0, -.05, 1.7), (0, -.05, h), .03, n=6); m.rod(STEEL, (0, -.05, 0), (0, -.05, 1.2), .03, n=6)


def eave(D, h, over, z):
    """Where the lower edge of a gable roof lands: (offset, height)."""
    a = math.atan2(h, D / 2); return D / 2 + over * math.cos(a), z - over * math.sin(a)


def ridge(m, W, z, over, mat=None):
    m.box(mat or M('roof', '#504c48'), 0, 0, z + .1, W + over * 2, .3, .1, top=(1, .3))


# ------------------------------------------------------------------ houses
def _ranch(m, W, durn=False):
    r = rng(m); D = 8; o, z = eave(D, 1.3, .6, 3.1)
    gutter(m, W + 1.2, -o - .05, z, -D / 2, metal('#a8a498')); gutter(m, W + 1.2, o + .05, z, D / 2, metal('#a8a498'), (1,))
    ridge(m, W, 4.4, .6)
    chimney_cap(m, -W / 2 + 2, 1.5, 5.2)
    vent(m, 1.2, 1.6, 3.7, .9, .07); vent(m, -1.5, 2.4, 3.4, .7, .1, DARK)
    dish(m, W / 2 - 1.5, 1.8, 3.7, .9, r.uniform(-40, 40))
    meter(m, W / 2, -1.5, 0, 90, 3.0)
    ac_unit(m, -W / 2 - .8, 1, 0, .7, 90)
    for s in (-1, 1): win_side(m, s * W / 2, 1.8 if s > 0 else -1.8, s)
    # shutters and a lamp by the door
    for x in (-W * .32, W * .3):
        for s in (-1, 1): m.box(M('raw', '#6a7068'), x + s * 1.25, -D / 2 - .03, 1.15, .4, .05, 1.3)
    m.box(M('roof', '#807870'), 0, -D / 2 - .6, 2.85, 2.4, 1.3, .1, rx=10)
    for s in (-1, 1): m.beam(TIMBER, (s * 1.0, -D / 2, 2.3), (s * 1.0, -D / 2 - 1.0, 2.75), .07)
    if not durn: m.box(WARM, .95, -D / 2 - .08, 2.1, .12, .12, .2)


def win_side(m, x, y, s):
    from town import win
    win(m, x, y, 1.3, 1.2, 1.1, rz=s * 90, on=False, frame=plain('#c8c0b0'), cross=False)


DRESS['ranch'] = lambda m: _ranch(m, 13)
DRESS['ranch2'] = lambda m: _ranch(m, 11)
DRESS['durnHouse'] = lambda m: _ranch(m, 12, True)


def _villa(m, W, D, H):
    o, z = eave(D, D * .32, .5, H + .4)
    for s in (-1, 1): gutter(m, W + 1, s * (o + .05), z, s * D / 2, WHITE)
    ridge(m, W, H + .4 + D * .32, .5); chimney_cap(m, W / 2 - 1.5, 1, H + D * .32 + 1.6, 1)
    dish(m, -W / 2 + 2, 2, H + 1.6, 1.1, 30)
DRESS['villa'] = lambda m: _villa(m, 10, 8, 5.6)
DRESS['villa2'] = lambda m: _villa(m, 12, 9, 5.8)


@dress('modern')
def _(m):
    r = rng(m)
    for i in range(22): m.box(M('laminate', '#a88868'), -4.3 + i * .6, -6.04, 3.4, .08, .1, .8); m.box(M('laminate', '#a88868'), -4.3 + i * .6, -6.04, 5.8, .08, .1, .8)
    for i in range(5):
        with m.at(-2 + i * 1.8, 1.5, 6.85, rx=18): m.box(glass('#182848'), 0, 0, .3, 1.6, 2.4, .05); m.box(STEEL, 0, 0, .27, 1.66, 2.46, .03)
    roofscape(m, r, -3, 7, -4, -1.5, 6.85, 3, .9, ('ac', 'vent', 'dish'))
    m.box(DARK, 6, -1, 6.85, 1.2, 1.2, 1.6); m.box(STEEL, 6, -1, 8.45, 1.4, 1.4, .1)
    for i in range(6): m.box(DARK, -3 + i * 2, -6.06, 4.2, .06, .08, 1.6)


@dress('porchSet')
def _(m):
    o, z = eave(8, 2.6, .6, 6.5)
    gutter(m, 19.2, 6 - o - .05, z, 2, WHITE, foot=-.6)
    m.box(M('brick'), 6, 7, 6, 1, 1, 4); chimney_cap(m, 6, 7, 10, 1)
    for x in (-5.9, -2, 2, 5.9): m.box(WHITE, x, -2, 0, .28, .28, .3); m.box(WHITE, x, -2, 2.95, .28, .28, .15)


# ------------------------------------------------------------------ commerce
def _shop(m, seed, W, D, H):
    r = rng(m); c = NEON[(seed + 4) % 6]
    parapet(m, 0, 0, H - .05, W - .5, D - .5, .35, DARK, .2)
    for s in (-1, 1):
        # side fins and service pipes
        for k in range(4): m.box(DARK, s * (W / 2 + .1), -2.5 + k * 1.6, 1 + (k % 2) * .8, .3, .25, H - 3)
        m.tube(STEEL, [(s * (W / 2 + .15), 3.2, 0), (s * (W / 2 + .15), 3.2, H + .3), (s * (W / 2 - .3), 3.2, H + .6), (s * (W / 2 - 1.2), 3.2, H + .6), (s * (W / 2 - 1.2), 3.2, H)], .1, 6)
        m.box(metal('#707888'), s * (W / 2 + .25), 1.5, 4.5, .5, 1.2, .8)
        for k in range(4): m.box(BLACK, s * (W / 2 + .51), 1.5, 4.6 + k * .16, .02, 1, .07)
        # a blade sign sticking out over the gap between shops
        if (seed + (s > 0)) % 2:
            with m.at(s * (W / 2 + .75), -D / 2 + .6, 0):
                m.box(DARK, 0, 0, 4.4, 1.0, .2, 2.2); m.box(glow(c), s * .52, 0, 4.5, .05, .1, 2.0)
                for t in (-1, 1): m.box(lit(c), 0, t * .11, 4.7, .7, .02, 1.6)
                m.rod(STEEL, (-s * .8, 0, 6.9), (s * .4, 0, 6.6), .03, n=4); m.rod(STEEL, (-s * .8, 0, 4.6), (0, 0, 4.6), .04, n=4)
    k = seed % 3
    if k == 0:
        mast(m, W / 2 - 1, D / 2 - 1, H, 4.5, c); ac_unit(m, -W / 2 + 1.4, D / 2 - 1.1, H, .7)
    elif k == 1:
        roofscape(m, r, -W / 2 + 1.5, -1, -2, 2.5, H, 3, .9); mast(m, 2, 1, H + 5, 3, c)
    else:
        roofscape(m, r, -W / 2 + 1.3, W / 2 - 1.3, 1.5, 2.8, H, 3, .8, ('ac', 'vent', 'mast'))
    # plinth and door frame
    m.box(DARK, 0, 0, 0, W + .1, D + .1, .25)
    for s in (-1, 1): m.box(CHROME, W * .25 + s * .95, -D / 2 - .2, 0, .1, .12, 2.9)
    m.box(CHROME, W * .25, -D / 2 - .2, 2.8, 2, .12, .12)


DRESS['shop1'] = lambda m: _shop(m, 0, 10, 8, 7)
DRESS['shop2'] = lambda m: _shop(m, 1, 12, 8, 8)
DRESS['shop3'] = lambda m: _shop(m, 2, 9, 8, 7)
DRESS['shop4'] = lambda m: _shop(m, 3, 11, 8, 9)


@dress('stuccoMall')
def _(m):
    r = rng(m); S = M('stucco', '#f0c8a0'); T = M('stucco', '#e0a880')
    parapet(m, 0, 0, 8, 23.8, 11.8, .6, S)
    m.box(T, 0, 0, 7.5, 24.5, 12.5, .3); m.box(T, 0, -5, 12, 10.5, 2.5, .3); m.box(S, 0, -5, 12.3, 6, 1.6, 1, top=(.8, 1))
    for s in (-1, 1):
        m.box(S, s * 11, -5.2, 8, 2.4, 2.4, 2.5); m.prism(M('roof', '#e08060'), ngon(2, 4, 45), 1.6, s * 11, -5.2, 10.5, top=.05)
        m.cyl(GOLD, s * 11, -5.2, 12, .05, 1, n=6); m.ball(GOLD, s * 11, -5.2, 12.4, .18, sub=1)
        for k in range(4): m.box(T, s * 12.1, -4.5 + k * 3, 0, .3, .6, 7.5)
    roofscape(m, r, -9, 9, -2, 4, 8, 6, 1.1, ('ac', 'ac', 'vent', 'mast', 'tank', 'dish'))
    for i in range(6): m.box(T, -11.25 + i * 4.5, -7.25, 0, .8, .2, .6)


@dress('showroom')
def _(m):
    r = rng(m)
    for s in (-1, 1):
        m.beam(STEEL, (s * 5, -10.1, 10.8), (s * 5, -7, 7.8), .15); m.beam(STEEL, (s * 5, -10.1, 7.8), (s * 5, -10.1, 11.2), .2)
        for k in range(6): m.box(CHROME, s * 14.05, -5 + k * 2, .4, .15, .12, 6)
        # tall pylons flanking the roof
        m.box(WHITE, s * 15.5, -8, 7.6, .8, 3, 6, top=(.5, .3)); m.box(glow('#ff4020'), s * 15.5, -9.3, 8, .2, .5, 4)
    m.box(STEEL, 0, -10.1, 10.8, 12, .15, .15)
    roofscape(m, r, -12, 12, -4, 4, 7.8, 6, 1.2, ('ac', 'ac', 'vent', 'mast', 'dish'))
    for i in range(16): m.box(CHROME, -15 + i * 2, -1.5, 6.3, .1, 17, .12)


@dress('schoolBlock')
def _(m):
    r = rng(m); C = M('concrete', '#c0b8b0')
    parapet(m, 0, 0, 8.5, 50, 16, .6, C, .3)
    m.box(C, 0, 0, 8.2, 50.6, 16.6, .35); m.box(C, 0, -8.15, 3.6, 50.2, .5, .25)
    for i in range(13):
        x = -24 + i * 4
        if abs(x) < 6.5: continue
        m.box(C, x, -8.3, -.5, .5, .7, 9.3)
    for s in (-1, 1):
        for k in range(4): m.box(C, s * 25.2, -6 + k * 4, -.5, .6, .5, 9.3)
    m.box(C, -14, 2, 8.5, 8, 6, 3); m.box(M('shutter'), -14, -1.03, 9, 5, .1, 1.8)
    roofscape(m, r, -6, 22, -5, 5.5, 8.5, 9, 1.3, ('ac', 'ac', 'ac', 'vent', 'mast', 'dish'))
    water_tank(m, -21, 3, 8.5, 1.3); mast(m, -14, 2, 11.5, 6)
    m.box(DARK, 0, -8.4, 0, 4, .4, 3.2); m.box(glass('#203040'), 0, -8.62, 0, 3.6, .05, 3.0)


@dress('college')
def _(m):
    for x in (-14, -7, 7, 14):
        m.box(M('brick', '#d0b0a0'), x, 2.5, 13, 1.4, 1.2, 4.5); chimney_cap(m, x, 2.5, 17.5, 1.3)
        with m.at(x + 1.5, -4.5, 12.8):
            m.box(M('brick', '#d0b0a0'), 0, .5, 0, 1.8, 2.5, 1.8); m.gable(M('roof', '#506058'), 0, .5, 1.8, 1.8, 2.5, .9, .15, .1, M('marble'))
            m.box(lit('#ffc070') if x == 7 else PANE, 0, -.78, .4, 1, .05, 1.1)
    m.box(M('marble'), 0, 0, 11.7, 36.6, 14.6, .4)
    for s in (-1, 1):
        for t in (-1, 1): m.prism(metal('#5a9a80'), ngon(.6, 4, 45), 3, s * 2.3, t * 2.3, 22, top=.05)
    m.cyl(GOLD, 0, 0, 29.5, .08, 3, n=6)


def _cabin(m, W, D, H):
    m.box(M('stone', '#a0a0a0'), W / 2 + .4, 1, H + 3.4, 1.4, 1.6, .15); m.cyl(DARK, W / 2 + .4, 1, H + 3.5, .2, .6, n=8); m.cyl(DARK, W / 2 + .4, 1, H + 4.2, .35, .2, .05, 8)
    vent(m, -W * .25, 1, H + 1.2, 1.6, .12, DARK)
    m.box(TIMBER, 0, -.6, H + .5 + 2.4 + .12, .3, D + 2.6, .15)
    # firewood stacked against the wall
    r = rng(m)
    for i in range(18):
        m.cyl(TIMBER, -W / 2 - .35 - (i % 3) * .0, -1.5 + (i % 6) * .3, .15 + (i // 6) * .26, .14, .7, n=6, ry=-90)
DRESS['cabinOut'] = lambda m: _cabin(m, 7, 6, 3)
DRESS['motel'] = lambda m: _cabin(m, 16, 7, 3.2)


@dress('cocoaStand')
def _(m):
    vent(m, .8, .5, 2.8, 1.5, .1, DARK)
    for i in range(4): m.cyl(gloss('#c03030'), -.9 + i * .25, -1.3, 1.06, .045, .11, n=8)
    m.box(RAW, 1.9, 0, 0, .6, .6, .6, .02, rz=12); m.box(RAW, 1.95, .1, .6, .45, .45, .4, .02, rz=-8)


# ------------------------------------------------------------------ farm and shore
@dress('barn')
def _(m):
    m.box(M('siding', '#b83a2c'), 0, 0, 9, 2, 2, 2); m.prism(M('iron'), ngon(1.8, 4, 45), 1.2, z=11, top=.05)
    m.cyl(DARK, 0, 0, 12, .04, 1.5, n=5); m.box(DARK, 0, 0, 13.1, 1.2, .03, .08)
    for k in range(6): m.torus(DARK, 10, 4, 1.5 + k * 2.2, 3.03, .05, 20, 3)
    for s in (-.25, .25): m.rod(DARK, (10 + s, .9, 0), (10 + s, .9, 13.8), .03, n=4)
    for k in range(22): m.rod(DARK, (9.75, .9, .5 + k * .6), (10.25, .9, .5 + k * .6), .02, n=3)
    m.tube(M('iron'), [(10, 4, 15.5), (10, 4, 17), (6, 4, 17), (4, 4, 6)], .3, 8)
    for s in (-1, 1):
        for k in range(5): m.box(WHITE, s * 6.05, -6 + k * 3, -.5, .15, .25, 5.5)
        m.box(WHITE, s * 6.05, 0, 2.5, .12, 16, .2)
    m.box(WHITE, 0, -8.05, 5.5, 2, .1, 1.8); m.box(BLACK, 0, -8.1, 5.65, 1.7, .1, 1.5)


@dress('vatTank')
def _(m):
    for z in (2.5, 6): m.torus(DARK, 0, 0, z, 2.52, .05, 24, 3)
    for s in (-.25, .25): m.rod(DARK, (s, -2.7, 0), (s, -2.7, 7.8), .03, n=4)
    for k in range(18): m.rod(DARK, (-.25, -2.7, .4 + k * .4), (.25, -2.7, .4 + k * .4), .02, n=3)
    m.torus(DARK, 0, 0, 8, 2.6, .03, 24, 3)
    for k in range(8): a = k * .785; m.rod(DARK, (math.cos(a) * 2.6, math.sin(a) * 2.6, 7), (math.cos(a) * 2.6, math.sin(a) * 2.6, 8), .03, n=4)
    vent(m, .5, .3, 7.9, 1.2, .15)
    m.tube(STEEL, [(2.4, 0, 2.2), (3.2, 0, 2.2), (3.4, 0, 2), (3.4, 0, 0)], .15, 8); m.torus(gloss('#c02020'), 3.0, -.25, 2.2, .2, .03, 10, 3, rx=90)
    m.box(DARK, 0, 0, 0, .8, .8, 1.2)


@dress('lifeguard')
def _(m):
    for k in range(7): m.box(TIMBER, 0, -1.35 + k * .04, .2 + k * .35, .7, .05, .05)
    for s in (-1, 1): m.beam(TIMBER, (s * .35, -1.4, -.3), (s * .35, -1.1, 2.6), .06)
    m.rod(STEEL, (1.3, 1.3, 2.5), (1.3, 1.3, 6.5), .03, n=5); m.box(plain('#d02020'), 1.7, 1.3, 5.9, .8, .02, .5)
    m.torus(gloss('#f06020'), 1.05, .4, 3.4, .3, .07, 14, 5, ry=90)
    m.box(TIMBER, 0, -1.25, 3.4, 2.6, .06, .06)
    for x in (-1.25, 1.25): m.box(TIMBER, x, -1.25, 2.6, .06, .06, .85)


@dress('pipeOut')
def _(m):
    for y in (2, 6, 10): m.torus(RUST, 0, y, 1, 1.62, .1, 16, 4); m.box(CONC, 0, y, -1, 3.6, .8, 1.2)
    m.cyl(RUST, 0, 4, 2.5, .2, 1, n=8); m.torus(gloss('#a02020'), 0, 4, 3.5, .5, .05, 12, 4)


@dress('lookout')
def _(m):
    mast(m, 0, 0, 19.2, 3)
    for i in range(4):
        with m.at(rz=i * 90):
            for s in (-1, 1): m.beam(TIMBER, (s * 3.9, -3.9, 16.3), (s * 3.0, -3.9, 17.2), .1)
            m.box(TIMBER, 0, -3.9, 17.0, 8, .15, .2)


# ------------------------------------------------------------------ street furniture
@dress('pole')
def _(m):
    m.cyl(metal('#808890'), .45, 0, 6.6, .3, .9, n=12); m.cyl(DARK, .45, 0, 7.5, .32, .06, n=12)
    m.box(DARK, .25, 0, 7, .3, .1, .1)
    for s in (-1, 1): m.beam(DARK, (0, 0, 7.8), (s * .6, 0, 8.3), .04)
    for k in range(8): m.rod(DARK, (0, 0, 2.5 + k * .45), ((.35 if k % 2 else -.35), 0, 2.5 + k * .45), .015, n=3)
    m.tube(BLACK, [(.45, 0, 7.5), (.7, 0, 8), (.9, 0, 8.5)], .015, 3)


@dress('streetLamp')
def _(m):
    m.cyl(DARK, 0, 0, 0, .2, .6, .13, 10); m.box(DARK, 0, .12, 2.6, .25, .15, .4); m.box(glow('#40c0ff'), 0, .2, 2.8, .1, .02, .05)


@dress('neonPost')
def _(m):
    m.cyl(DARK, 0, 0, 0, .25, .4, .14, 10)
    for z in (1.2, 2.4, 3.6): m.cyl(CHROME, 0, 0, z, .14, .06, n=10)
    m.rod(DARK, (0, 0, 5), (.7, 0, 5), .03, n=4); m.rod(DARK, (0, 0, 4.4), (-.45, 0, 4.4), .03, n=4)


@dress('mailbox')
def _(m):
    m.box(gloss('#d02020'), .14, .05, 1.2, .02, .04, .25); m.box(gloss('#d02020'), .14, .1, 1.37, .02, .12, .08); m.box(WOOD, 0, 0, 1.06, .2, .4, .04)


@dress('picket')
def _(m):
    for i in range(20): m.wall(plain('#d8d4c8'), [(-.045, 0), (.045, 0), (0, .07)], .03, -1.9 + i * .2, 0, 1.0)
    m.box(plain('#d8d4c8'), 2, .03, 0, .12, .12, 1.15)


@dress('fence')
def _(m):
    m.beam(TIMBER, (-2, .05, .3), (0, .05, 1.1), .05, .1)


@dress('flagPole')
def _(m):
    m.ball(GOLD, 0, 0, 9.05, .1, sub=1)
    m.sheet(M('banner', '#e02020'), lambda u, v: (.05 + u * 1.8, math.sin(u * 5) * .1, 7.8 + v * 1.1 - u * .15), 6, 2, two=False)


@dress('hoop')
def _(m):
    m.box(CONC, 0, 1.2, 0, .5, .5, .3); m.beam(DARK, (0, 1.2, 2.6), (0, .4, 3.3), .08); m.box(gloss('#2050c0'), 0, 1.2, .5, .3, .3, 1.4, .05)


@dress('planter')
def _(m):
    m.box(M('concrete', '#d0d0d0'), 0, 0, .6, 3.1, 1.3, .06); m.box(M('mud'), 0, 0, .64, 2.8, 1.0, .04)


@dress('bench')
def _(m):
    for s in (-1, 1): m.box(DARK, s * .8, 0, .68, .06, .5, .04); m.box(DARK, s * .8, -.22, .45, .04, .04, .25)


@dress('gardenWall')
def _(m):
    m.box(M('stucco', '#e0d4c0'), 3.8, 0, -.3, .8, .8, 3.1); m.box(M('marble'), 3.8, 0, 2.8, .95, .95, .12); m.ball(M('marble'), 3.8, 0, 3.1, .22, sub=2)


@dress('farmStand')
def _(m):
    from props import crate
    crate(m, -2.7, .2, 0, .6, 10); crate(m, -2.75, .9, 0, .55, -8); crate(m, -2.7, .3, .6, .5, 25)
    for i in range(8): m.box(cloth('#c83030' if i % 2 else '#f0e8d8'), -2.1 + i * .6, -.88, 2.82, .6, .03, .2)


# ------------------------------------------------------------------ the skyline
def _tower(m):
    r = rng(m)
    # find the stacked blocks already built
    co = [v.co.copy() for v in m.bm.verts]
    W = max(c.x for c in co); D = max(c.y for c in co); H = max(c.z for c in co)
    city = m.mats.index('city')
    tops = sorted({round(v.co.z, 1) for f in m.bm.faces if f.material_index == city for v in f.verts})
    for i in range(0, len(tops) - 1, 2):
        z0, z1 = tops[i], tops[i + 1]
        pts = [v.co for f in m.bm.faces if f.material_index == city for v in f.verts if abs(v.co.z - z1) < .1]
        w, d = max(p.x for p in pts), max(p.y for p in pts)
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(DARK, sx * w, sy * d, z0, 1.6, 1.6, z1 - z0 + 4)
        for k in range(1, 4):
            m.box(STEEL, -w + k * w / 2, d + .4, z0, .5, 1, z1 - z0); m.box(STEEL, w + .4, -d + k * d / 2, z0, 1, .5, z1 - z0); m.box(STEEL, -w - .4, -d + k * d / 2, z0, 1, .5, z1 - z0)
        for k in range(3):
            a = r.uniform(0, 6.28); m.box(STEEL, math.cos(a) * w * .85, math.sin(a) * d * .85, z1 + 1.2, 4, 4, r.uniform(2, 5))
        # a cantilevered deck
        side = r.choice([-1, 1]); zz = z0 + (z1 - z0) * r.uniform(.4, .8)
        m.box(DARK, side * (w + 3), 0, zz, 6, d * 1.2, 2); m.box(glow('#ffd080'), side * (w + 6.1), 0, zz + .6, .3, d * 1.1, .6)
    for k in range(3): m.cyl(STEEL, r.uniform(-5, 5), r.uniform(-5, 5), tops[-1], .3, r.uniform(8, 18), .1, 5)
DRESS['tower1'] = DRESS['tower2'] = _tower


@dress('tower3')
def _(m):
    for k in range(8):
        a = k * .785; m.beam(DARK, (math.cos(a) * 18.5, math.sin(a) * 18.5, 0), (math.cos(a) * 12.5, math.sin(a) * 12.5, 205), 1.2)
    m.cyl(DARK, 0, 0, 170, 20, 4, 22, 20); m.cyl(lit('#ffd8a0'), 0, 0, 174, 21, 3, n=20); m.cyl(DARK, 0, 0, 177, 22, 2, 14, 20)


@dress('sprawl')
def _(m):
    r = rng(m); city = m.mats.index('city'); m.bm.normal_update()
    tops = [f for f in m.bm.faces if f.material_index == city and f.normal.z > .9]
    for f in tops:
        c = f.calc_center_median(); w = max(v.co.x for v in f.verts) - c.x; d = max(v.co.y for v in f.verts) - c.y
        k = r.random()
        if k < .4: m.box(M('city', '#808890'), c.x, c.y, c.z, w * 1.2, d * 1.2, r.uniform(6, 20))
        elif k < .7: m.box(STEEL, c.x + w * .4, c.y, c.z, w * .6, d * .8, 4); m.cyl(STEEL, c.x - w * .4, c.y, c.z, .4, r.uniform(8, 16), .1, 4)
        else: m.cyl(M('rust'), c.x, c.y, c.z + 3, 3, 5, n=8); m.box(DARK, c.x, c.y, c.z, 4, 4, 3)
        m.box(DARK, c.x, c.y, c.z - .5, w * 2 + 1, d * 2 + 1, 1)


@dress('stack')
def _(m):
    R = lambda z: 9 - (z + 5) * .028
    for z in (30, 60, 85):
        m.cyl(DARK, 0, 0, z, R(z) + 2, .6, n=20); m.torus(DARK, 0, 0, z + 2, R(z) + 2, .12, 20, 3)
    m.tube(RUST, [(R(0) + 1, 0, 0), (R(110) + 1, 0, 110), (R(112), 0, 112)], .8, 6)
    m.box(M('concrete', '#908880', 3), 0, 0, -5, 26, 26, 18)


@dress('cooler')
def _(m):
    m.torus(DARK, 0, 0, 95, 24.2, .8, 32, 4)
    for k in range(16):
        a = k * .3927; m.beam(M('concrete', '#908c84', 3), (math.cos(a) * 35, math.sin(a) * 35, -5), (math.cos(a + .2) * 32.5, math.sin(a + .2) * 32.5, 6), 1.5)
    m.tube(RUST, [(30, 0, 8), (45, 0, 8), (48, 0, 5), (48, 0, -5)], 3, 8)


@dress('airFactory')
def _(m):
    for i in range(7): m.box(DARK, -60 + i * 20, -35.5, -5, 2, 2, 42)
    m.box(DARK, 0, 0, 34, 122, 72, 2)
    for s in (-1, 1):
        m.cyl(M('concrete', '#a0a0a0', 3), s * 50, 25, 35, 4, 40, 3, 12); m.ball(glow('#ff2010'), s * 50, 25, 76, 1, sub=1)
        m.box(M('ribbed', '#9098a0', 3), s * 70, 0, -5, 20, 50, 22)
    m.tube(STEEL, [(-60, 25, 40), (60, 25, 40)], 2.5, 8)


@dress('shanty')
def _(m):
    r = rng(m); m.bm.normal_update(); roofs = [f for f in m.bm.faces if f.normal.z > .9 and m.mats[f.material_index] == 'iron' and f.calc_area() > 15]
    for f in roofs:
        c = f.calc_center_median(); k = r.random()
        if k < .4: m.cyl(plain(r.choice(['#306090', '#202020', '#c06030'])), c.x, c.y, c.z, .8, 1.6, n=8)
        elif k < .7: m.rod(STEEL, c, c + V((0, 0, 4)), .06, n=3); m.rod(STEEL, c + V((-.8, 0, 3.4)), c + V((.8, 0, 3.4)), .04, n=3)


def _pod(m, R=16, k=1):
    r = rng(m)
    for i in range(8):
        a = i * .785
        with m.at(rz=math.degrees(a)):
            m.wall(DARK, [(R * .2, -R * .68), (R * .85, -R * .14), (R * .8, -R * .3), (R * .35, -R * .7)], .4 * k)
            if i % 2: m.cyl(DARK, R * .55, 0, -R * .5, 1.3 * k, R * .2, 1.6 * k, 8); m.cyl(glow('#60c0ff'), R * .55, 0, -R * .5 - .2 * k, 1.1 * k, .3 * k, n=8)
    m.cyl(STEEL, R * .2, 0, -R * 1.05, .05 * k, R * .4, .4 * k, 6)
    for i in range(3):
        a = r.uniform(0, 6.28); x, y = math.cos(a) * R * .45, math.sin(a) * R * .45
        m.rod(DARK, (x, y, -R * .4), (x, y, -R * .4 - r.uniform(3, 7) * k), .08 * k, n=3)
DRESS['pod1'] = DRESS['pod2'] = DRESS['podFar'] = DRESS['podFar2'] = _pod
DRESS['estate'] = lambda m: _pod(m, 70, 4)


@dress('pylon')
def _(m):
    for z in range(-300, 120, 60):
        for k in range(4):
            with m.at(rz=k * 90 + z): m.box(DARK, 30, 0, z + 1, 36, 3, 3); m.beam(DARK, (8, 0, z - 20), (40, 0, z + 1), 1.5); m.ball(glow('#ff2010'), 48, 0, z + 5, 1, sub=1)
    m.cyl(STEEL, 0, 0, 120, 2, 60, .3, 6)


@dress('billboard')
def _(m):
    for x in range(-15, 16, 6): m.box(STEEL, x, 1.2, -9, .5, 1, 18)
    for z in (-6, 0, 6): m.box(STEEL, 0, 1.8, z, 34, .5, .5)
    m.box(STEEL, 0, -1.5, -10.5, 30, 2, .3)
    for s in (-1, 1): m.cyl(STEEL, s * 16, 0, 9, .15, 6, .05, 5); m.ball(glow('#ff2010'), s * 16, 0, 15, .4, sub=1)


@dress('moonDome')
def _(m):
    for k in range(6):
        with m.at(rz=k * 60): m.box(HULL, 32, 0, -2, 8, 8, 7, 1); m.box(lit('#ffd8a0'), 36.05, 0, 0, .2, 4, 3)
    m.cyl(STEEL, 0, 0, 23, 1.5, 10, .3, 8); m.ball(glow('#ff2010'), 0, 0, 33, .8, sub=1)


@dress('domeMall')
def _(m):
    for k in range(12):
        with m.at(rz=k * 30 + 15): m.box(M('stucco', '#d8d0c8', 3), 62, 0, -3, 8, 14, 12); m.box(neon(k), 66.1, 0, 6, .3, 10, 1.5)
    m.cyl(WHITE, 0, 0, 47, 4, 12, 1, 10); m.ball(glow('#ff40a0'), 0, 0, 60, 2, sub=1)


# ------------------------------------------------------------------ craft
def _car(m, L, W, H):
    h = L / 2
    for s in (-1, 1):
        m.rod(DARK, (s * W * .7, -h * .3, H * .6), (s * W * 1.08, -h * .25, H * 1.0), .02, n=4)
        m.rbox(DARK, s * W * 1.12, -h * .25, H * .95, .16, .1, .09, .03, 8)
        m.box(DARK, s * W * .98, h * .45, -H * .1, .06, .5, .12)
        for k in range(3): m.box(BLACK, s * W * .99, h * .35 + k * .14, H * .15, .05, .06, .1)
    m.rod(DARK, (0, h * .7, H * .8), (0, h * .85, H * 1.7), .012, .005, 4)
    m.box(DARK, 0, -h * .93, -H * .5, W * .7, .2, .08)
DRESS['gryphon'] = lambda m: _car(m, 5.2, 1.15, .42)
DRESS['familyCar'] = lambda m: _car(m, 5.0, 1.1, .48)
DRESS['trafficCar'] = lambda m: _car(m, 4.6, 1.0, .36)


@dress('freighter')
def _(m):
    r = rng(m)
    m.cyl(STEEL, 0, 50, 20, .5, 12, .2, 6); m.box(STEEL, 0, 50, 27, 8, .5, .5)
    for s in (-1, 1):
        m.tube(DARK, [(s * 13.2, -40, 0), (s * 13.2, 40, 0)], .8, 6)
        for y in range(-40, 45, 10): m.box(DARK, s * 13, y, -4, 1, 1.2, 9)
    m.side(DARK, [(30, -6), (55, -5), (55, -16), (48, -16)], 1.5)
    for i in range(8): m.box(DARK, r.uniform(-6, 6), r.uniform(-40, 40), -9, r.uniform(3, 6), r.uniform(3, 8), 3)


@dress('blimp')
def _(m):
    for k in range(6): m.rod(STEEL, (0, -20 + k * 7, 7.5), (0, -20 + k * 7, 11.5), .12, .04, 4)
    for s in (-1, 1):
        m.rod(STEEL, (s * 1.5, -4, -9), (s * 5, -6, -6.5), .12, n=4); m.rod(STEEL, (s * 1.5, 3, -9), (s * 5, 5, -6.5), .12, n=4)
        m.box(DARK, s * 3, -2, -11.5, .3, 26, .3)
