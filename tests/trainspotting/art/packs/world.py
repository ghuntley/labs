"""Props made by the world owner. Build: blender -b --python build_props.py -- world
Origin on the floor, front faces +Z. Prefix nothing; keep names unique across packs."""
import random
from shapes import *
from props import rumple, pillowform
import motors as MO

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): P[fn.__name__] = fn; HELD.add(fn.__name__); return fn


# ------------------------------------------------------------ vehicles
CARS.update(
    hatch=dict(kind='motor', L=3.65, W=1.6, H=1.36, belt=.88, hood=.95, boot=.22, rake=.55, rear=.42, paint='#a8201a', wr=.28, doors=2, cpil=.12),
    hatch2=dict(kind='motor', L=4.0, W=1.68, H=1.4, belt=.9, hood=1.05, boot=.3, rake=.6, rear=.45, paint='#2c4c7a', wr=.29, doors=4, cpil=.1, two=True),
    hatch3=dict(kind='motor', L=3.8, W=1.64, H=1.38, belt=.9, hood=1.0, boot=.25, rake=.7, rear=.5, paint='#d8d6cc', wr=.29, doors=2, rnd=.12, drop=.2, bump=('carpaint', '#d8d6cc'), spoiler=True, fog=True),
    saloon=dict(kind='motor', L=4.5, W=1.74, H=1.4, belt=.9, hood=1.25, boot=.95, rake=.65, rear=.6, paint='#3a4a5c', wr=.3, doors=4),
    saloon2=dict(kind='motor', L=4.6, W=1.76, H=1.42, belt=.92, hood=1.3, boot=1.0, rake=.75, rear=.7, paint='#5a1a24', wr=.31, rnd=.13, drop=.2, bump=('carpaint', '#5a1a24'), two=True),
    estate=dict(kind='motor', L=4.6, W=1.72, H=1.45, belt=.92, hood=1.2, boot=.15, rake=.6, rear=.25, paint='#7a6a4a', wr=.3, rails=True),
    cab=dict(kind='cab', L=4.58, W=1.74, wr=.33),
    policecar=dict(kind='police', L=4.6, W=1.76, H=1.42, belt=.94, hood=1.3, boot=1.0, rake=.7, rear=.65, paint='#ececea', wr=.31, rnd=.1),
    ambulance=dict(kind='ambulance', L=5.6, W=2.1, wr=.36),
    bus=dict(kind='bus', L=9.6, W=2.5, wr=.5),
    redbus=dict(kind='redbus', L=8.4, W=2.44, wr=.5),
    tourbus=dict(kind='redbus', L=8.4, W=2.44, wr=.5, open_top=True),
    coach=dict(kind='coach', L=12, W=2.5, wr=.52),
    whitevan=dict(kind='van', L=4.9, W=1.96, wr=.33),
)


@held
def wheel(m): MO.tyre(m)


@prop
def train(m): MO.train(m)
@prop
def carriage(m): MO.train(m, cab_end=False)
@prop
def track(m): MO.track(m)


def alias(name, fn, hold=False, **kw):
    P[name] = lambda m: fn(m, **kw)
    if hold: HELD.add(name)


CHROME, BRASS, IRON = ('chrome', '#c4c6c8'), ('gold', '#c09a48'), ('plastic', '#1c1c1e')
MAHOG = ('wood', '#5a2c1a')


def lathe_c(m, prof, cols, seg=16, sz=1.):
    """Lathe with a colour per profile point."""
    a = np.linspace(0, 2 * PI, seg + 1); P_ = np.asarray(prof, float)
    G = np.stack([P_[:, :1] * np.cos(a), np.broadcast_to(P_[:, 1:], (len(P_), seg + 1)), P_[:, :1] * np.sin(a) * sz], -1)
    c = np.broadcast_to(np.array([col(k) if isinstance(k, str) else k for k in cols])[:, None], G.shape)
    m.grid(G, c=c, flip=True)


def card2(m, k, w, h, t=.002, edge='#e8e4d8', mat='matte', back=None):
    """A thin printed slab lying flat, picture up."""
    m.m(mat, edge); m.box(-w / 2, 0, -h / 2, w / 2, t, h / 2, bev=-1, skip='t')
    toplabel(m, k, 0, t, 0, w, h)
    if back:
        with m.at(0, -.0005, 0, rx=H90): label(m, back, 0, 0, 0, w, h)


# ------------------------------------------------------------ drink
NONIC = [(.031, 0), (.033, .01), (.039, .1), (.0435, .118), (.0415, .135), (.042, .15)]


def beer(m, fill=1., c=('#7a3a08', '#c8781a'), seg=16):
    m.m('shine', '#b8c0b8'); m.lathe([(0, 0), (.03, 0), (.032, .008)], seg)
    top = .008 + .118 * fill; ys = np.linspace(.008, top, 5); R = lambda y: np.interp(y, [p[1] for p in NONIC], [p[0] for p in NONIC]) - .0015
    m.m('shine'); lathe_c(m, [(R(y), y) for y in ys], [lerp(col(c[0]), col(c[1]), i / 4) for i in range(5)], seg)
    h = .02 if fill > .9 else .008
    m.m('shine', '#f0e6cc'); m.lathe([(R(top), top), (R(top + h * .6) + .0005, top + h * .6), (R(top) - .004, top + h), (0, top + h + .002)], seg)
    m.m('clear'); m.lathe(NONIC, seg)


@held
def pint(m): beer(m)
alias('stout', lambda m: beer(m, 1, ('#0c0604', '#2a140a')), True)
alias('halfpint', lambda m: beer(m, .45), True)


@held
def emptyglass(m):
    m.m('shine', '#b8c0b8'); m.lathe([(0, 0), (.03, 0), (.032, .008), (0, .01)], 16); m.m('shine', '#b07a30'); m.cyl(0, .01, 0, .03, .003, 12)
    m.m('clear'); m.lathe(NONIC, 16)


@held
def tankard(m):
    """Dimpled pint mug with a handle on +X."""
    m.m('shine'); lathe_c(m, [(0, .012), (.04, .012), (.04, .07), (.039, .115)], ['#8a4a0c', '#8a4a0c', '#b86a14', '#d08a24'], 16)
    m.m('shine', '#f0e6cc'); m.lathe([(.039, .115), (.039, .132), (.03, .136), (0, .137)], 16)
    m.m('shine', '#c88a30')
    for j in range(3):
        for i in range(12):
            a = (i + j * .5) * PI / 6
            with m.at(.0395 * math.cos(a), .035 + j * .03, .0395 * math.sin(a), ry=H90 - a): m.ball(0, 0, 0, .008, 6, sy=1.5, sz=.4)
    m.m('clear'); m.lathe([(0, 0), (.042, 0), (.044, .01), (.043, .14)], 16)
    m.m('shine', '#a8b0ac'); pipe(m, [(.042, .115, 0), (.07, .11, 0), (.075, .07, 0), (.068, .035, 0), (.042, .03, 0)], .007, 6)


def wrap2(m, k, r, y0, y1, seg=16):
    """Wraps a two-up label all the way round with one face toward +Z."""
    wrap(m, k, r, y0, y1, a0=-PI / 2, a1=1.5 * PI, seg=seg)


def tinnie(m, k='can1', h=.15, seg=16):
    r = .033
    m.m(*CHROME); m.lathe([(0, .004), (.026, 0), (r, .01)], seg); m.lathe([(r, h - .014), (.028, h - .004), (.028, h), (.026, h), (.026, h - .004), (0, h - .004)], seg)
    wrap2(m, k, r, .01, h - .014, seg)
    m.m(*IRON); F(m, -.006, .006, .006, .018, h - .0035)


@held
def can(m): tinnie(m)
alias('can2', lambda m: tinnie(m, 'can2'), True)
alias('can3', lambda m: tinnie(m, 'can3'), True)
alias('fizzy', lambda m: tinnie(m, 'can4', .115), True)


def flagon(m, glass='#4a2408', k='beer1', h=.23, r=.031, cap='#c8a040', seg=14, neck=.6):
    s = h * neck; n = r * .4
    m.m('shine', glass); m.lathe([(0, 0), (r * .9, 0), (r, .008), (r, s), (r * .85, s + h * .08), (n * 1.15, s + h * .2), (n, h - .01), (n * 1.1, h - .008)], seg)
    hh = min(s - .01 - h * .1, r * 4.4 / LB.aspect(k)); wrap(m, k, r + .0008, h * .1, h * .1 + hh, a0=-2.2, a1=2.2, seg=10)
    m.m('shine', cap); m.cyl(0, h - .012, 0, n * 1.18, .013, 10); m.cyl(0, h * .84, 0, n * 1.2, h * .07, 10, n * 1.06, caps=False)


@held
def bottle(m): flagon(m)
alias('bottle2', lambda m: flagon(m, '#1e4a1a', 'beer2', .25, .03, '#c0c0c0'), True)
alias('tonic', lambda m: flagon(m, '#2a1206', 'tonic', .3, .038, '#d8b020', neck=.66), True)


@held
def whisky(m):
    O = rrect(.085, .05, .015, 3)
    m.m('shine', '#a85a10'); stack(m, O, [(0, .9), (.01, 1), (.15, 1), (.18, .7), (.2, .35, .6), (.25, .33, .56)])
    label(m, 'whisky', 0, .08, .026, .062, .08); m.m('shine', '#1a1a1a'); m.cyl(0, .245, 0, .016, .025, 10)


@prop
def empties(m):
    """Dead cans and bottles."""
    r = random.Random(4)
    for i, (x, z) in enumerate(((0, 0), (.09, .05), (-.08, .07), (.03, -.1), (-.1, -.06))):
        with m.at(x, 0, z, ry=r.uniform(0, 6)):
            if i % 2: flagon(m, *(('#4a2408', 'beer1'), ('#1e4a1a', 'beer2'))[i // 2 % 2], seg=10)
            else: tinnie(m, f'can{i % 3 + 1}', seg=10)
    for i, (x, z, a) in enumerate(((.2, .1, .4), (-.2, .15, 2.), (.15, -.18, 4.))):
        with m.at(x, .033, z, ry=a):
            with m.at(0, 0, -.07, rx=H90): tinnie(m, f'can{i + 1}', seg=10)


def bartray(m, r=.2):
    m.m('plastic', '#1a1a1a'); m.lathe([(0, 0), (r * .92, 0), (r, .025), (r * .98, .027), (r * .9, .008)], 24)
    with m.at(0, .008, 0, rx=-H90): disc(m, 0, 0, 0, r * .905, 24, 'tray')


@held
def pinttray(m):
    """A round of five pints on a bar tray."""
    bartray(m)
    for i in range(5):
        a = i * 2 * PI / 5
        with m.at(.11 * math.cos(a), .008, .11 * math.sin(a)): beer(m, 1, ('#0c0604', '#2a140a') if i == 2 else ('#7a3a08', '#c8781a'), 12)


@held
def bartray_(m): bartray(m)


@prop
def ashtray(m):
    m.m('plastic', '#3a2a1a'); m.lathe([(0, 0), (.06, 0), (.065, .025), (.05, .025), (.045, .008), (0, .008)], 12)
    m.m('plastic', '#8a8680'); m.cyl(0, .008, 0, .04, .004, 10)
    for i in range(5):
        a = i * 1.3; m.m('plastic', '#c88a40'); m.rod((.02 * math.cos(a), .016, .02 * math.sin(a)), (.035 * math.cos(a + .5), .02, .035 * math.sin(a + .5)), .004, 5)


@held
def cigarette(m):
    """Lies along Z, lit end at +Z."""
    m.m('matte', '#c88a40'); m.rod((0, .004, -.04), (0, .004, -.018), .004, 6); m.m('matte', '#f0eee8'); m.rod((0, .004, -.018), (0, .004, .035), .004, 6)
    m.m('glow', '#ff5010'); m.rod((0, .004, .035), (0, .004, .04), .0038, 6, .003)


@held
def cigs(m): card2(m, 'cigs', .056, .086, .022, '#c8a040', 'plastic', 'cigs')


@prop
def beermat(m): card2(m, 'mat', .09, .09, .002, '#d8d0c0')


# ------------------------------------------------------------ food
def souptin(m, k='soup1', seg=16):
    r, h = .037, .11
    m.m(*CHROME); m.lathe([(0, .003), (r * .95, .003), (r, 0), (r + .001, .004), (r, .006)], seg, smooth=False)
    m.lathe([(r, h - .006), (r + .001, h - .004), (r + .001, h), (r * .95, h), (r * .93, h - .004), (r * .6, h - .004), (r * .55, h - .002), (0, h - .002)], seg, smooth=False)
    wrap2(m, k, r, .006, h - .006, seg)


@held
def soup(m): souptin(m)


@prop
def soups(m):
    """A stack of soup tins."""
    r = random.Random(2)
    for i, (x, y, z) in enumerate(((0, 0, 0), (.08, 0, .01), (.04, 0, -.07), (-.08, 0, .02), (0, .11, 0), (.08, .11, .01), (.04, .11, -.07), (0, .22, 0), (.15, 0, .08))):
        with m.at(x, y, z, ry=r.uniform(-.6, .6)): souptin(m, f'soup{i % 3 + 1}', 12)


@held
def icecream(m):
    m.m('plastic', '#f0ead8'); stack(m, rrect(.2, .13, .03, 3), [(0, .9), (.1, 1)], (True, False))
    m.m('plastic', '#3a7ac8'); stack(m, rrect(.21, .14, .035, 3), [(.095, 1), (.112, 1), (.115, .96)])
    for s in (0, PI):
        with m.at(ry=s):
            with m.at(0, .05, .063, rx=.1): label(m, 'icecream', 0, 0, 0, .14, .07)


@held
def mouthwash(m):
    m.m('shine', '#1a9a7a'); stack(m, oval(.08, .05, 16, .7), [(0, .85), (.01, 1), (.13, 1), (.16, .6), (.175, .35, .55)])
    m.m('shine', '#f0f0f0'); m.cyl(0, .172, 0, .016, .03, 12); wrap(m, 'mouthwash', .041, .035, .115, a0=-.9, a1=.9, seg=8, sz=.66)


@held
def milkshake(m):
    """Tall soda glass of strawberry shake with a straw."""
    m.m('plastic', '#d8dcd8'); m.lathe([(0, 0), (.035, 0), (.035, .006), (.012, .015), (.01, .04), (.02, .05)], 14)
    m.m('shine'); lathe_c(m, [(.02, .05), (.03, .09), (.04, .17)], ['#d87890', '#e898ac', '#f0b0c0'], 16)
    m.m('plastic', '#f8f0e8'); m.lathe([(.041, .168), (.043, .18), (.034, .195), (.022, .205), (.01, .218), (0, .222)], 14)
    m.m('plastic', '#c01020'); m.ball(.008, .222, 0, .009, 8)
    m.m('clear'); m.lathe([(.021, .05), (.031, .09), (.042, .175)], 16)
    for i in range(6):
        a = V(-.01 - i * .006, .15 + i * .02, 0); m.m('plastic', '#e02a3a' if i % 2 else '#f8f8f8'); m.rod(a, a + [-.006, .02, 0], .0035, 6, caps=False)


@held
def shakecup(m):
    wrap(m, 'shake', .03, 0, .14, .045, a0=-PI / 2, a1=1.5 * PI, seg=16); m.m('plastic', '#f4f4f0'); m.lathe([(.047, .138), (.047, .145), (.04, .15), (.03, .17), (0, .178)], 16); m.cyl(0, 0, 0, .03, .002, 12)
    m.m('plastic', '#e84a7a'); m.rod((0, .16, 0), (.02, .25, 0), .004, 6)


def chipsticks(m, n, spread, y, seed=1, dome=.03):
    r = random.Random(seed)
    for i in range(n):
        a, d = r.uniform(0, 6.3), spread * math.sqrt(r.random()); x, z = d * math.cos(a), d * math.sin(a)
        m.m('matte', r.choice(('#e0b050', '#d8a040', '#e8c070', '#c88a30')))
        with m.at(x, y + dome * (1 - (d / spread) ** 2) * r.uniform(.5, 1.1), z, ry=r.uniform(0, 6.3), rx=r.uniform(-.5, .5)): bx(m, 0, -.006, 0, .012, .012, r.uniform(.05, .08))


@held
def chips(m):
    """Chips in newspaper."""
    a = np.linspace(0, 2 * PI, 17); prof = [(.0, 0), (.05, .01), (.09, .05), (.11, .1), (.115, .12)]
    G = np.array([[(r * (1 + .08 * math.sin(t * 5 + j)) * math.sin(t), y + (.015 * math.sin(t * 3) if j > 2 else 0), r * (1 + .08 * math.sin(t * 5 + j)) * math.cos(t)) for t in a] for j, (r, y) in enumerate(prof)])
    U, V_ = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 5))
    with m.use('labels'): m.sheet(G, lambda c: c - [0, .08, 0], luv('news', U, V_, (0, 0, 1, .35)), both=True)
    m.m('matte', '#c89a40'); m.ball(0, .09, 0, .095, 10, sy=.3); chipsticks(m, 34, .085, .1)


@prop
def chipplate(m):
    m.m('ceramic', '#ece8e0'); m.lathe([(0, 0), (.08, 0), (.13, .018), (.128, .022), (.08, .008), (0, .008)], 20); chipsticks(m, 26, .08, .016, 3, .025)


@held
def crisps(m):
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 9)); puff = np.sin(u * PI) ** .6 * np.sin(np.clip(v * 1.1 - .05, 0, 1) * PI) ** .7
    for s in (1, -1):
        G = np.stack([(u - .5) * .13, .025 + s * .025 * puff, (.5 - v) * .17], -1)
        with m.use('labels'): m.sheet(G, (0, s, 0), luv('crisps', u if s > 0 else 1 - u, v))


@held
def newspaper(m): card2(m, 'news', .28, .36, .012, '#d8d4c8', back='news')


# ------------------------------------------------------------ money and paper
def wad(m, k='note20', h=.02, band='#d8c8a0'):
    w, d = .15, .075
    for s, L_, o in ((0, w, d / 2), (PI, w, d / 2), (H90, d, w / 2), (-H90, d, w / 2)):
        with m.at(ry=s): label(m, 'edges', 0, h / 2, o, L_, h)
    toplabel(m, k, 0, h, 0, w, d)
    with m.at(rx=H90): label(m, k, 0, 0, 0, w, d)
    m.m('matte', band); m.box(-.015, -.0008, -d / 2 - .0008, .015, h + .0008, d / 2 + .0008, bev=-1)


@held
def cash(m):
    with m.at(0, .001, 0): wad(m, h=.025)


@held
def banknote(m):
    u, v = np.meshgrid(np.linspace(0, 1, 7), [0, 1]); G = np.stack([(u - .5) * .15, .002 + .006 * np.sin(u * PI), (.5 - v) * .075], -1)
    with m.use('labels'): m.sheet(G, (0, 1, 0), luv('note20', u, v), both=True)


def cashpile(m, nx=3, nz=4, ny=3, seed=1):
    r = random.Random(seed)
    for j in range(ny):
        for i in range(nx):
            for k in range(nz):
                if j == ny - 1 and r.random() < .4: continue
                with m.at((i - (nx - 1) / 2) * .155 + r.uniform(-.006, .006), .001 + j * .027, (k - (nz - 1) / 2) * .08 + r.uniform(-.004, .004), ry=r.uniform(-.06, .06)):
                    wad(m, r.choice(('note20', 'note20', 'note50', 'note10')), .025)


@prop
def cashpile_(m): cashpile(m)


@held
def cashroll(m):
    with m.at(0, .03, 0, rz=H90):
        wrap(m, 'note20', .03, -.075, .075, seg=12); m.m('matte', '#c8b8c8'); m.cyl(0, -.075, 0, .029, .15, 12); m.m('matte', '#a03020'); m.cyl(0, -.004, 0, .031, .008, 12, caps=False)


@held
def passport(m): card2(m, 'passport', .09, .125, .006, '#6a1424', 'matte')
alias('passport2', lambda m: card2(m, 'passport2', .09, .125, .006, '#16244a'), True)


@held
def envelope(m):
    card2(m, 'envelope', .22, .11, .006, '#e4dece')
    m.m('matte', '#c8c0ac')
    with m.at(rx=H90): m.face([(-.11, .055, .0006), (0, -.005, .0006), (.11, .055, .0006)], (0, 0, 1))


@held
def stuffed(m):
    """A manila envelope stuffed with cash."""
    m.m('matte', '#c8a878'); soft(m, 0, .02, 0, .24, .045, .16, (.6, .25), (16, 6), .03)
    with m.at(.1, .012, 0, ry=.1): wad(m, h=.018)


@held
def letter(m): card2(m, 'letter', .15, .21, .001)
@held
def ticket(m): card2(m, 'ticket', .085, .054, .001, '#f0e8d0')
@held
def betslip(m): card2(m, 'slip', .1, .125, .001, '#f0d8d8')
@held
def bingocard(m): card2(m, 'bingo', .2, .12, .001)
@held
def cards(m): card2(m, 'cards', .063, .088, .016, '#f0ece4', back='cards')


@held
def keys(m):
    m.m(*CHROME); hoop(m, 0, .003, 0, .014, .0015, 12, 4)
    for a in (.3, 1.2):
        with m.at(0, .002, 0, ry=a): m.m('gold', '#c8a850'); bx(m, .022, 0, 0, .02, .002, .018); bx(m, .05, 0, 0, .04, .002, .007)
    with m.at(-.035, 0, .01, ry=.3): card2(m, 'keys', .035, .035, .005, '#d8a020', 'plastic')


@held
def wallet(m):
    m.m('leather', '#3a2418'); rc(m, 0, 0, 0, .11, .02, .09, .006); m.m('leather', '#2a1a10'); bx(m, 0, .009, 0, .112, .002, .092)


# ------------------------------------------------------------ bags
def bag(m, L=.62, H=.32, D=.32, c='#1c1e24', c2='#2e3038', trim='#101012', mat='cloth', logo=None, open_=False, seed=1):
    """A soft zipped bag lying along X."""
    n = 13; a = np.linspace(0, 2 * PI, 21)[:-1]; q = lambda t, e=.6: np.sign(t) * np.abs(t) ** e
    def sec(t, k=1.):
        x = (t - .5) * L; e = .72 + .28 * math.sin(min(1, min(t, 1 - t) * 5) * H90)
        sag = 1 - .06 * math.sin(t * PI)
        y = (q(np.sin(a)) * .5 + .5); z = q(np.cos(a)) * (1 - .25 * y)
        w = 1 + .025 * np.sin(a * 5 + t * 17 + seed)
        return np.stack([np.full(len(a), x), np.maximum(0, (y * e * sag - .02) * H * 1.02 + (k - 1) * (y - .3) * H), z * D / 2 * e * w * k], 1)
    ts = np.linspace(0, 1, n); R = np.array([sec(t) for t in ts])
    if open_: R[..., 1] = np.minimum(R[..., 1], H * .78 + .02 * np.abs(R[..., 2]) / D * 4)
    f = rumple(R[..., 0] * 3, R[..., 1] * 3 + R[..., 2] * 2, seed)
    m.m(mat, c); base = m.tint.copy(); low = R[..., 1] < H * .22
    cc = np.where(low[..., None], tintfor(mat, c2), base) * np.clip(.95 + .12 * f, .75, 1.15)[..., None]
    skin(m, R, caps=(True, True), c=cc)
    for t in (.3, .7):  # webbing
        m.m('cloth', trim); skin(m, [sec(t - .03, 1.03), sec(t + .03, 1.03)])
    top = H * .93
    for s in (1, -1):
        m.m('cloth', trim); x0 = L * .2
        if open_:
            sweep(m, spline([(-x0, H * .7, s * D * .36), (-x0 * .8, H * .5, s * D * .55), (0, H * .3, s * D * .56), (x0 * .8, H * .5, s * D * .55), (x0, H * .7, s * D * .36)], 4), rrect(.035, .006, .002, 1), up=(0, 0, 1)); continue
        sweep(m, spline([(-x0, H * .7, s * D * .36), (-x0 * .7, H + .06, s * D * .15), (0, H + .1, s * .015), (x0 * .7, H + .06, s * D * .15), (x0, H * .7, s * D * .36)], 4), rrect(.035, .006, .002, 1), up=(0, 0, 1))
    if not open_: m.m('cloth', trim); m.rod((-.06, H + .1, 0), (.06, H + .1, 0), .022, 8)
    if open_:
        top = H * .8; m.m('cloth', '#0a0a0a'); soft(m, 0, top, 0, L * .8, .03, D * .6, .5, (12, 6))
        with m.at(0, top - .01, 0): cashpile(m, 2, 2, 2, 5)
    else:
        m.m('plastic', '#0c0c0c'); m.tube([R[i, 5] + [0, .003, 0] for i in range(1, n - 1)], .006, 4)
        m.m(*CHROME); bx(m, L * .3, R[10, 5, 1], .01, .012, .006, .03)
    if logo:
        for s in (0, PI):
            with m.at(ry=s):
                with m.at(0, H * .45, D * .455, rx=-.12): label(m, logo, 0, 0, 0, L * .3, L * .1)


@held
def holdall(m): bag(m)
@prop
def cashbag(m): bag(m, open_=True)
@held
def sportsbag(m): bag(m, .5, .27, .27, '#1c2a50', '#b02020', '#e0e0e0', logo='sport', seed=3)
@held
def kitbag(m): bag(m, .7, .3, .3, '#4a5034', '#3a3e28', '#2a2c20', seed=5)


@held
def carrier(m):
    """White plastic carrier bag, handles up."""
    a = np.linspace(0, 2 * PI, 25); rows = [(0, .5), (.02, .85), (.08, 1), (.18, 1), (.26, .9), (.31, .75), (.34, .7)]
    G = []
    for j, (y, k) in enumerate(rows):
        w = 1 + .06 * np.sin(a * 7 + j * 1.7) + .04 * np.sin(a * 3 + j)
        pinch = 1 - .6 * max(0, (y - .24) / .1)
        G.append(np.stack([.17 * k * w * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7, np.full(25, y) + (.02 * np.cos(a * 2) if j > 4 else 0), .1 * k * w * pinch * np.sin(a)], 1))
    G = np.array(G); m.m('plastic', '#e6e6e2')
    m.sheet(G, lambda c: c - [0, .15, 0], c=m.tint * (.9 + .1 * np.sin(a * 7 + np.arange(7)[:, None] * 1.7))[..., None])
    m.face(G[0, :-1], (0, -1, 0)); m.m('plastic', '#8a8a88'); m.face(G[-1, :-1] - [0, .03, 0], (0, 1, 0))
    m.m('plastic', '#e6e6e2')
    for s in (1, -1):
        sweep(m, spline([(-.08, .33, s * .02), (-.04, .43, s * .01), (0, .45, s * .005), (.04, .43, s * .01), (.08, .33, s * .02)], 3), [(-.015, 0), (.015, 0), (.015, .003), (-.015, .003)], up=(0, 0, 1))
    for s in (1, -1):
        idx = [3, 4, 5, 6, 7, 8, 9] if s > 0 else [15, 16, 17, 18, 19, 20, 21]
        S = G[2:5][:, idx[::-1]].copy(); S[..., 2] += s * .004
        U, V_ = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 3))
        with m.use('labels'): m.sheet(S, (0, 0, s), luv('carrier', U, V_))


@held
def suitcase(m):
    """Battered hard suitcase standing on its edge, handle up."""
    w, h, d = .64, .44, .2
    m.m('leather', '#6a4630'); rc(m, 0, .01, 0, w, h, d, .03, 2)
    m.m('leather', '#3a2618'); bx(m, 0, .012, 0, w + .004, h - .004, .012)
    for x in (-.18, .18): m.m('leather', '#3a2618'); m.box(x - .02, .008, -d / 2 - .003, x + .02, h + .013, d / 2 + .003, bev=-1); m.m(*BRASS); bx(m, x, h - .08, d / 2 + .004, .05, .04, .006)
    m.m('leather', '#2e1e14')
    for sx in (1, -1):
        for y in (.008, h - .05): rc(m, sx * (w / 2 - .03), y, 0, .066, .066, d + .006, .025)
    m.m(*BRASS)
    for x in (-.1, .1): bx(m, x, h + .008, 0, .04, .008, .05)
    m.m('leather', '#2e1e14'); pipe(m, [(-.07, h + .01, 0), (-.06, h + .05, 0), (0, h + .06, 0), (.06, h + .05, 0), (.07, h + .01, 0)], .012, 6)
    with m.at(0, .22, d / 2 + .002, rz=.1): label(m, 'sticker', .02, 0, 0, .14, .14)
    grime(m, .4, .3, blotch=.3)


@held
def briefcase(m):
    m.m('leather', '#2a1a14'); rc(m, 0, 0, 0, .44, .32, .1, .012); m.m(*BRASS)
    for x in (-.14, .14): bx(m, x, .3, .05, .04, .025, .006)
    bx(m, 0, .318, 0, .44, .004, .006)
    m.m('leather', '#1a100c'); pipe(m, [(-.06, .32, 0), (-.05, .36, 0), (.05, .36, 0), (.06, .32, 0)], .011, 6)


@prop
def binbag(m):
    m.m('plastic', '#1a1a1c')
    def sack(G):
        y = G[..., 1:2]; a = np.arctan2(G[..., 2:3], G[..., :1]); k = sstep(-.2, 1, y)
        return G * np.array([1, 0, 1]) * (1 - .8 * k ** 1.5) * (1 + (.05 + .25 * k) * np.sin(a * 9 + y * 4)) + G * [0, 1, 0]
    soft(m, 0, .26, 0, .58, .6, .52, .8, (36, 14), .1, 2, .4, -.85, sack)
    m.ball(0, .55, 0, .035, 8); m.ball(.04, .6, 0, .04, 6, sy=1.4, sz=.4); m.ball(-.03, .6, .02, .035, 6, sy=1.3, sz=.4)


@prop
def cardboard(m):
    m.m('paint', '#a8845a'); m.box(-.25, 0, -.18, .25, .35, .18); m.m('plastic', '#b89a68'); m.box(-.252, .3, -.03, .252, .352, .03, bev=-1, skip='d')
    label(m, 'files', .1, .15, .182, .15, .05)


# ------------------------------------------------------------ home
@held
def vhs(m): card2(m, 'vhs', .187, .103, .025, '#18181a', 'plastic'); label(m, 'vhsspine', 0, .0125, .0525, .16, .02)
alias('vhs2', lambda m: card2(m, 'vhs2', .187, .103, .025, '#18181a', 'plastic'), True)


@held
def vhscase(m): card2(m, 'vhscase', .11, .195, .03, '#1a5a24', 'plastic', 'vhscase')


@prop
def videos(m):
    """A row of video tapes on end."""
    m.m('plastic', '#18181a'); m.box(-.4, 0, -.06, .4, .2, .06, skip='f')
    m.m('videos'); m.quad((-.4, 0, .06), (.4, 0, .06), (.4, .2, .06), (-.4, .2, .06), [(0, .005), (.73, .005), (.73, .19), (0, .19)])


def crt(m, w, h, x, y, z, k=None, bulge=.012):
    u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 7)); a, b = u * 2 - 1, v * 2 - 1
    G = np.stack([x + a * w / 2 * (1 - .04 * b ** 4), y + b * h / 2 * (1 - .04 * a ** 4), z + bulge * (1 - (a ** 2 + b ** 2) / 2)], -1)
    if k:
        with m.use('lit'): m.sheet(G, (0, 0, 1), luv(k, u, v))
    else:
        with m.use('window', '#1c2224'): m.sheet(G, (0, 0, 1))


def telly(m, k=None, case='#d8ccb0', w=.38):
    """Portable television."""
    h, d = w * .95, w * .85; z = d / 2
    m.m('plastic', case); rc(m, 0, .012, z - .08, w, h, .16, .018, 2)
    S_ = [np.c_[O[:, 0], O[:, 1], np.full(len(O), zz)] for O, zz in ((rrect(w * .96, h * .94, .03, 3, 0, h / 2 + .012), z - .15), (rrect(w * .8, h * .75, .05, 3, 0, h * .52), -d * .2), (rrect(w * .45, h * .45, .05, 3, 0, h * .55), -d / 2))]
    skin(m, S_, caps=(False, True))
    m.m(*IRON)
    for sx in (1, -1): bx(m, sx * w * .35, 0, z - .08, .04, .014, .12)
    rc(m, 0, .012 + h * .2, z, w * .92, h * .76, .012, .01)
    crt(m, w * .8, h * .64, 0, .012 + h * .58, z + .007, k)
    label(m, 'tvpanel', 0, .012 + h * .1, z + .002, w * .86, h * .12)
    m.m(*IRON); sweep(m, [(-.08, h + .01, 0), (-.07, h + .05, 0), (.07, h + .05, 0), (.08, h + .01, 0)], rrect(.025, .012, .004, 1))
    for i in range(5): bx(m, 0, h * .45 + i * .025, -d / 2 - .001, w * .3, .01, .004)


@prop
def tv(m): telly(m)
alias('tvon', lambda m: telly(m, 'screen'))
alias('tvbars', lambda m: telly(m, 'screen2'))
alias('tvquiz', lambda m: telly(m, 'screen3'))


def bigtv(m, k=None):
    """Family television in a wood-effect case."""
    w, h, d = .66, .52, .46; z = d / 2
    m.m('wood', '#6a4028'); rc(m, 0, 0, z - .14, w, h, .28, .015)
    m.m('plastic', '#2a2624'); skin(m, [np.c_[O, np.full(len(O), zz)] for O, zz in ((rrect(w * .95, h * .92, .03, 3, 0, h / 2), z - .27), (rrect(w * .5, h * .5, .05, 3, 0, h / 2), -z))], caps=(False, True))
    rc(m, 0, .025, z, w - .05, h - .05, .012, .008); crt(m, .46, .36, -.06, h / 2, z + .007, k, .018)
    m.m('plastic', '#8a8a88')
    for i in range(8): bx(m, .25, .4 - i * .025, z + .008, .05, .015, .01)
    m.m('plastic', '#0c0c0c')
    for i in range(8): bx(m, .25, .06 + i * .016, z + .007, .07, .007, .004)


@prop
def bigtv_(m): bigtv(m)
alias('bigtvon', lambda m: bigtv(m, 'screen'))


@prop
def vcr(m):
    m.m('plastic', '#26262a'); rc(m, 0, .008, 0, .42, .085, .32, .006); label(m, 'vcr', 0, .05, .1615, .4, .078)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(sx * .17, 0, sz * .12, .015, .01, 6)


@held
def boombox(m):
    w, h, d = .6, .27, .15
    m.m('plastic', '#2a2c30'); rc(m, 0, 0, 0, w, h, d, .015); label(m, 'boombox', 0, h / 2, d / 2 + .002, w - .02, h - .02)
    m.m(*CHROME); m.rod((.25, h, -.05), (.45, h + .35, -.08), .004, 4, .002)
    m.m('plastic', '#1c1c1e'); sweep(m, [(-.27, h - .02, 0), (-.27, h + .07, 0), (-.24, h + .09, 0), (.24, h + .09, 0), (.27, h + .07, 0), (.27, h - .02, 0)], rrect(.03, .022, .006, 1), up=(0, 0, 1))
    for i in range(6): m.m(*CHROME); bx(m, -.08 + i * .03, h, .03, .025, .012, .03)


def mattress_(m, w=.95, L=1.9, h=.17, seed=1, made=False):
    u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(-1, 1, 27))
    e = np.minimum((1 - abs(u)) * w / 2, (1 - abs(v)) * L / 2); r = sstep(0, .06, e)
    sag = .025 * np.exp(-((u * 1.2) ** 2 + (v * 1.5) ** 2)) + .006 * np.sin(u * 9 + v * 7 + seed)
    tuft = .006 * (np.cos(u * PI * 4) * np.cos(v * PI * 9))
    X, Z = u * w / 2, v * L / 2; Y = h - .03 * (1 - r) ** 2 - (sag + tuft) * r
    with m.use('labels'): m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), luv('mattress', u / 2 + .5, .5 - v / 2))
    O = np.array([(-w / 2, -L / 2), (w / 2, -L / 2), (w / 2, L / 2), (-w / 2, L / 2)])
    for i in range(4):
        a, b = O[i], O[(i + 1) % 4]; n = (a + b) / 2; ln = np.linalg.norm(b - a); k = max(1, round(ln / .9))
        for j in range(k):
            p, q = lerp(a, b, j / k), lerp(a, b, (j + 1) / k); o = n / np.linalg.norm(n) * .012
            G = np.array([[(c[0] + o[0] * s, y, c[1] + o[1] * s) for c in (q, p)] for y, s in ((.005, 0), (h / 2, 1), (h - .03, 0))])
            with m.use('labels'): m.sheet(G, (n[0], 0, n[1]), luv('ticking', np.array([[0, 1]] * 3), np.array([[0, 0], [.5, .5], [1, 1]])))
    if made:
        pillowform(m.m('linen', '#cfc6b0'), 0, h + .05, -L / 2 + .28, .62, .14, .4, ry=.08, seed=seed)
        blanket(m, w, L, h, '#6a4a3a', seed)


def blanket(m, w, L, h, c, seed=1, z0=-.25, mat='tweed'):
    u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(0, 1, 29))
    X = u * (w / 2 + .22); Z = z0 + v * (L / 2 - z0 + .2) + .08 * np.sin(u * 3 + seed) * (1 - v)
    f = rumple(X, Z, seed); over = np.maximum(np.maximum(abs(X) - w / 2, 0), np.maximum(Z - L / 2, 0))
    Y = np.maximum(.01, h + .012 + .03 * np.clip(f + .6, 0, 2) + .012 * (1 + np.sin(v * 5 + u * 2)) - over * 1.1)
    X = np.sign(X) * np.minimum(abs(X), w / 2 + .02 + over * .25); Z = np.minimum(Z, L / 2 + .02 + over * .25)
    m.m(mat, c); m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), c=m.tint * np.clip(.95 + .25 * f, .6, 1.3)[..., None], both=True)


@prop
def mattress(m): mattress_(m)
alias('mattress2', lambda m: mattress_(m, made=True, seed=2))


@prop
def divan(m):
    """Single divan bed, top at 0.5, head toward -Z."""
    w, L = .95, 1.95
    m.m('tweed', '#6a5a50'); rc(m, 0, .06, 0, w, .28, L, .02); m.m('wood', '#6a4a30')
    rc(m, 0, 0, -L / 2 - .02, w + .06, 1.0, .04, .01)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(sx * .4, 0, sz * .85, .025, .07, 6)
    m.m('linen', '#e4e0d4'); rc(m, 0, .33, 0, w, .17, L, .04, 2); pillowform(m, 0, .56, -L / 2 + .28, .64, .15, .42, seed=3)
    blanket(m, w, L, .5, None, 4, -.4, 'quilt')


def pail(m, c='#d8b020', fill=None):
    m.m('plastic', c); m.lathe([(0, 0), (.11, 0), (.115, .01), (.145, .27), (.152, .275), (.152, .29), (.142, .29), (.108, .012), (0, .012)], 20)
    m.lathe([(.139, .22), (.146, .225), (.146, .24), (.141, .245)], 20)
    m.m(*CHROME); m.tube([(.15 * math.cos(t), .25 - .1 * math.sin(t), .16 * math.sin(t)) for t in np.linspace(0, PI, 13)], .003, 4)
    m.m('plastic', '#e8e8e8'); m.rod((-.04, .152, .158), (.04, .152, .158), .011, 8)
    if fill: m.m('plastic', fill); m.cyl(0, .15, 0, .126, .002, 16)


@held
def bucket(m): pail(m)
alias('bucket2', lambda m: pail(m, '#2a6ab8'), True)
alias('bucket3', lambda m: pail(m, '#b8b4ac'), True)


def bowl_(m, c, water, dirt):
    """Toilet pan; back toward -Z."""
    m.m('ceramic', c); O = oval(.37, .46, 24, .9, 0, .06)
    def ring(y, sx, sz, dz=0): return np.stack([O[:, 0] * sx, np.full(len(O), y), .06 + (O[:, 1] - .06) * sz + dz], 1)
    out = [ring(0, .62, .7, -.06), ring(.03, .6, .68, -.06), ring(.15, .5, .55, -.07), ring(.25, .7, .75, -.04), ring(.34, .97, .97), ring(.39, 1, 1), ring(.405, .96, .96)]
    inn = [ring(.405, .96, .96), ring(.4, .78, .8), ring(.36, .74, .76), ring(.28, .55, .55, -.03), ring(.2, .3, .3, -.06), ring(.17, .22, .22, -.07)]
    base = m.tint.copy(); brown = col('#6a4a20')
    skin(m, out, c=np.array([[lerp(base, brown, dirt * k)] * 24 for k in (.8, .6, .4, .2, .1, .1, .2)]))
    st = .5 + .5 * np.sin(np.arange(24) * 2.3) * np.sin(np.arange(24) * .9)
    skin(m, inn, out=lambda cc: (np.array([0, .5, .03]) - cc), c=np.array([[lerp(base, brown, min(1, dirt * (k + .5 * s))) for s in st] for k in (.2, .3, .6, .7, .9, 1)]))
    m.m('shine', water); m.face(ring(.21, .36, .36, -.055), (0, 1, 0))
    m.m('ceramic', c); rc(m, 0, .3, -.2, .2, .1, .16, .03); rc(m, 0, .1, -.24, .1, .22, .14, .03)
    return ring


def highcistern(m, y=1.75, z=-.3, chain=True, c='#2a2c2a'):
    m.m('paint', c); stack(m, rrect(.46, .22, .03, 2, 0, z + .11), [(y, .85, .8), (y + .05, .95, .95), (y + .24, 1, 1), (y + .26, 1.05, 1.08), (y + .28, 1.05, 1.08)])
    for sx in (1, -1): m.beam((sx * .15, y, z + .15), (sx * .15, y - .2, z + .01), .025); bx(m, sx * .15, y - .22, z + .01, .04, .24, .02)
    m.m('metal', '#8a8478'); pipe(m, [(0, y + .02, z + .1), (0, y - .3, z + .08), (0, .6, z + .06), (0, .42, z + .08), (0, .36, z + .16)], .022, 8)
    m.beam((.1, y + .2, z + .22), (.3, y + .2, z + .26), .015)
    if chain:
        m.rod((.3, y + .2, z + .26), (.3, y - .55, z + .26), .004, 4)
        for i in range(0, 24, 2): m.ball(.3, y + .18 - i * .03, z + .26, .007, 4, sy=1.6)
        m.m('ceramic', '#d8d0b8'); m.lathe([(0, y - .65), (.018, y - .64), (.012, y - .57), (.006, y - .55)], 8, .3, 0, z + .26)
    else: m.rod((.3, y + .2, z + .26), (.31, y + .05, z + .26), .004, 4)


@prop
def toilet(m):
    """Close-coupled toilet, lid up."""
    ring = bowl_(m, '#e8e6e0', '#5a6a70', .05)
    m.m('ceramic', '#e8e6e0'); rc(m, 0, .4, -.29, .42, .38, .18, .03, 2); rc(m, 0, .77, -.29, .44, .04, .2, .015)
    m.m(*CHROME); m.cyl(0, .81, -.29, .025, .008, 10)
    m.m('plastic', '#f0f0ec'); skin(m, [ring(.408, 1, 1), ring(.425, .99, .99)]); skin(m, [ring(.425, .99, .99), ring(.428, .76, .78)], out=(0, 1, 0))
    skin(m, [ring(.428, .76, .78), ring(.408, .75, .77)], out=lambda c: (np.array([0, 0, .06]) - c) * [1, 0, 1])
    with m.at(0, .43, -.13, rx=-1.68): slaby(m, oval(.36, .44, 20, .9, 0, .22), 0, .02, .008)


def loo(m, chain=True):
    bowl_(m, '#cfc6a8', '#2a2010', .9); highcistern(m, chain=chain)


@prop
def bog(m): loo(m)
alias('bog2', lambda m: loo(m, False))


@prop
def cistern(m):
    """High-level cistern with downpipe and chain; same frame as `bog`, so the wall is at z=-0.3."""
    highcistern(m)


@held
def chain(m):
    """Snapped lavatory chain with its pull."""
    m.m('metal', '#8a8478'); m.tube([(.1 * math.cos(t) * (1 - t / 14), .005, .1 * math.sin(t) * (1 - t / 14)) for t in np.linspace(0, 11, 40)], .005, 4)
    m.m('ceramic', '#d8d0b8'); m.rod((.1, .018, 0), (.1, .018, -.1), .018, 8, .008)


def basin_(m, c='#e8e6e0', dirt=.05, taps=CHROME):
    m.m('ceramic', c); O = np.array([(x, z if z > 0 else max(z, -.2)) for x, z in oval(.56, .5, 28, .7, 0, -.02)])
    ring = lambda y, s, dz=0: np.stack([O[:, 0] * s, np.full(len(O), y), O[:, 1] * s + dz], 1)
    base = m.tint.copy(); br = col('#7a5a30')
    skin(m, [ring(0, .4, -.08), ring(.05, .36, -.08), ring(.4, .26, -.1), ring(.68, .34, -.08), ring(.72, .7, -.03), ring(.8, .98), ring(.85, 1), ring(.86, .97)],
         c=np.array([[lerp(base, br, dirt * k)] * 28 for k in (.7, .5, .3, .2, .2, .1, .1, .2)]))
    I = oval(.42, .3, 28, .8, 0, .04); ir = lambda y, s: np.stack([I[:, 0] * s, np.full(28, y), .04 + (I[:, 1] - .04) * s], 1)
    skin(m, [ring(.86, .97), ir(.855, 1)], out=(0, 1, 0))
    skin(m, [ir(.855, 1), ir(.8, .92), ir(.74, .6), ir(.72, .15)], out=lambda cc: np.array([0, 1.2, .04]) - cc, c=np.array([[lerp(base, br, dirt * k)] * 28 for k in (.2, .4, .7, .9)]))
    m.m(*taps); m.cyl(0, .718, .04, .035, .004, 10)
    for sx in (1, -1):
        x = sx * .1; m.cyl(x, .85, -.15, .022, .06, 10, .016); pipe(m, [(x, .89, -.15), (x, .91, -.11), (x * .9, .89, -.07)], .01, 6, caps=True)
        m.cyl(x, .91, -.15, .008, .03, 6); bx(m, x, .935, -.15, .06, .012, .012); bx(m, x, .935, -.15, .012, .012, .06)


@prop
def sink(m): basin_(m)
alias('sink2', lambda m: basin_(m, '#cfc6a8', .9, ('metal', '#8a7a50')))
alias('goldsink', lambda m: basin_(m, '#f4f2ee', 0, ('gold', '#e0b040')))


# ------------------------------------------------------------ games
def football_(m, y=.11, r=.11, squash=1., white='#ece8e0', black='#141414'):
    g = (1 + 5 ** .5) / 2
    I = nrm(np.array([p for a in (-1, 1) for b in (-g, g) for p in ((0, a, b), (a, b, 0), (b, 0, a))]))
    m.m('plastic')
    E = {(i, j) for i in range(12) for j in range(12) if i != j and I[i] @ I[j] > .4}
    cut = lambda i, j: nrm(I[i] * 2 + I[j])
    def patch(K, c, colour):
        t1 = nrm(np.cross(c, [.3, .5, .8])); t2 = np.cross(c, t1); K = sorted(K, key=lambda k: math.atan2(k @ t2, k @ t1)); n = len(K)
        rim = []
        for k in range(n):
            for s in (0, .5): rim.append(nrm(lerp(K[k], K[(k + 1) % n], s)))
        rim = np.array(rim); vs = [c]; ts = []
        for f, d in ((.5, 1), (.93, 1), (1, .985)): vs += list(nrm(lerp(c, rim, f)) * d)
        N = len(rim)
        for k in range(N):
            a, b = 1 + k, 1 + (k + 1) % N; ts.append((0, a, b))
            for l in range(2): o = l * N; ts += [(a + o, a + o + N, b + o + N), (a + o, b + o + N, b + o)]
        vs = np.array(vs); ts = np.array(ts)
        if np.cross(vs[ts[0, 1]] - vs[0], vs[ts[0, 2]] - vs[0]) @ c < 0: ts = ts[:, ::-1]
        cc = np.tile(col(colour), (len(vs), 1)); cc[-N:] *= .45
        P_ = vs * r * [1 + (1 - squash) * .4, squash, 1 + (1 - squash) * .4]
        m.add(P_ + [0, y, 0], ts, nrm(vs), None, cc)
    for i in range(12): patch([cut(i, j) for a, j in E if a == i], I[i], black)
    for i in range(12):
        for j in range(i + 1, 12):
            for k in range(j + 1, 12):
                if (i, j) in E and (j, k) in E and (i, k) in E:
                    patch([cut(i, j), cut(j, i), cut(j, k), cut(k, j), cut(k, i), cut(i, k)], nrm(I[i] + I[j] + I[k]), white)


@held
def football(m): football_(m)
@prop
def flatball(m): football_(m, .06, .12, .5, '#b0a080', '#3a3028')


def netting(m, f, nu, nv, w=.012):
    """Net over a parametric patch f(u, v)."""
    for i in range(nu + 1):
        P_ = np.array([f(i / nu, j / nv) for j in range(nv + 1)]); d = np.array(f(min(1, i / nu + .01), .5)) - f(max(0, i / nu - .01), .5); d = nrm(d) * w / 2
        m.sheet(np.stack([P_ - d, P_ + d], 1), (0, 1, .3), both=True)
    for j in range(nv + 1):
        P_ = np.array([f(i / nu, j / nv) for i in range(nu + 1)]); d = np.array(f(.5, min(1, j / nv + .01))) - f(.5, max(0, j / nv - .01)); d = nrm(d) * w / 2
        m.sheet(np.stack([P_ - d, P_ + d], 1), (0, 1, .3), both=True)


@prop
def goal(m):
    """Five-a-side goal: mouth 4.2 x 1.95 m on z=0, opening toward +Z."""
    W, H, D, T = 2.1, 1.95, 1.2, .6
    m.m('paint', '#e8e8e4')
    for sx in (1, -1): m.rod((sx * (W + .04), 0, 0), (sx * (W + .04), H + .04, 0), .045, 10); m.ball(sx * (W + .04), H + .04, 0, .045, 10)
    m.rod((-W - .04, H + .04, 0), (W + .04, H + .04, 0), .045, 10)
    for sx in (1, -1):
        x = sx * (W + .04); S = [(x, H + .04, 0), (x, H, -T), (x, .03, -D), (x, .03, 0)]
        for a, b in zip(S, S[1:]): m.rod(a, b, .025, 6)
    m.rod((-W, H, -T), (W, H, -T), .02, 6); m.rod((-W, .03, -D), (W, .03, -D), .025, 6)
    m.m('matte', '#3a8a6a')
    sag = lambda u, v: .06 * math.sin(u * PI) * math.sin(v * PI)
    netting(m, lambda u, v: ((u * 2 - 1) * W, H - sag(u, v), -v * T), 28, 4)
    netting(m, lambda u, v: ((u * 2 - 1) * W, lerp(H, .03, v), lerp(-T, -D, v) - sag(u, v)), 28, 14)
    for sx in (1, -1): netting(m, lambda u, v, sx=sx: (sx * (W + sag(u, v) * .5), lerp(H, .03, v), -u * lerp(T, D, v)), 7, 13)


def pooltable_(m, balls=False):
    W, L, H = .5, 1.0, .8
    m.m('baize'); m.box(-W - .05, H - .04, -L - .05, W + .05, H, L + .05, skip='d')
    m.m('matte', '#d8dcd0'); F(m, -W, .5, W, .506, H + .001)
    wood = ('wood', '#4a2414')
    m.m(*wood); rc(m, 0, H - .26, 0, 2 * W + .26, .22, 2 * L + .26, .02); rc(m, 0, H - .3, 0, 2 * W + .1, .05, 2 * L + .1, .015)
    for sx in (1, -1):
        for sz in (1, -1):
            x, z = sx * .46, sz * .92; m.m(*wood); rc(m, x, .06, z, .16, H - .34, .16, .015); rc(m, x, H - .42, z, .2, .14, .2, .015)
            m.m(*BRASS); m.cyl(x, 0, z, .07, .07, 10, .06)
    # rails and cushions
    def rail(a, b, n):
        a, b, n = V(a), V(b), V(n)
        m.m(*wood); sweep(m, [a + n * .1 + [0, H + .005, 0], b + n * .1 + [0, H + .005, 0]], rrect(.11, .07, .015, 2))
        d = nrm(b - a); m.m('baize', (.8, .8, .8))
        P0, P1 = a + d * .03 + [0, H + .018, 0], b - d * .03 + [0, H + .018, 0]
        S = lambda p, e: [p + n * (.045) + [0, -.018, 0] + d * e, p + n * .045 + [0, .02, 0] + d * e, p + [0, .016, 0] + d * (e * 2.2), p + [0, .004, 0] + d * (e * 2.2), p + n * .02 + [0, -.018, 0] + d * (e * 1.5)]
        skin(m, [S(P0, .03), S(P1, -.03)], caps=(True, True))
        m.m('matte', '#e8e0c8'); k = 3
        for i in range(1, k + 1): p = lerp(a, b, i / (k + 1)) + n * .1; m.cyl(p[0], H + .04, p[2], .007, .002, 6)
    for sx in (1, -1):
        for z0, z1 in ((-L + .05, -.06), (.06, L - .05)): rail((sx * W, 0, z0), (sx * W, 0, z1), (sx, 0, 0))
    for sz in (1, -1): rail((-W + .05, 0, sz * L), (W - .05, 0, sz * L), (0, 0, sz))
    for x, z in [(sx * (W + .02), sz * (L + .02)) for sx in (1, -1) for sz in (1, -1)] + [(sx * (W + .045), 0) for sx in (1, -1)]:
        m.m(*CHROME); ox, oz = np.sign(x) * .03, np.sign(z) * .03
        rc(m, x + ox, H - .035, z + oz, .17 if z else .13, .08, .17 if z else .15, .03, 2)
        m.m('matte', '#060606'); m.cyl(x, H - .03, z, .058, .077, 14)
    with side(m, 1, W + .13, H - .15, .5):
        m.m(*CHROME); rc(m, 0, -.07, 0, .2, .14, .02, .005); label(m, 'coin', 0, 0, .012, .12, .12)
    with m.at(0, H - .15, L + .13): m.m('matte', '#0a0a0a'); Q(m, -.3, -.06, .3, .05, .003); m.m(*CHROME); bx(m, 0, -.075, .01, .64, .015, .03)
    if balls:
        r = .0254; i = 0
        for row in range(5):
            for k in range(row + 1):
                c = 'black' if (row, k) == (2, 1) else ('red', 'yellow')[(i + row) % 2]; i += 1
                pball(m, c, (k - row / 2) * 2.02 * r, H + r, -.5 - row * 1.75 * r, 10)
        pball(m, 'white', .1, H + r, .6, 10)


BALLS = dict(red='#b01414', yellow='#e0a810', black='#0e0e0e', white='#f0ece0')
def pball(m, c, x=0, y=.0254, z=0, seg=16): m.m('shine', BALLS[c]); m.ball(x, y, z, .0254, seg)


@prop
def pooltable(m): pooltable_(m)
alias('pooltable2', lambda m: pooltable_(m, True))
for _c in BALLS: alias('ball_' + _c, (lambda c: lambda m: pball(m, c))(_c), True)


@prop
def poolballs(m):
    """A racked set, to stand on the cloth."""
    r = .0254; i = 0
    for row in range(5):
        for k in range(row + 1): pball(m, 'black' if (row, k) == (2, 1) else ('red', 'yellow')[(i + row) % 2], (k - row / 2) * 2.02 * r, r, .1 - row * 1.75 * r, 10); i += 1
    m.m('wood', '#6a4028'); T = [(0, .03, .17), (.17, .03, -.13), (-.17, .03, -.13), (0, .03, .17)]
    for a, b in zip(T, T[1:]): m.beam(a, b, .015, .035)


@held
def cue(m):
    """Stands upright on its butt, tip at y=1.45."""
    m.m('wood', '#2a140c'); m.lathe([(0, 0), (.014, 0), (.015, .02), (.011, .6)], 10)
    m.m('wood', '#d8b888'); m.lathe([(.011, .6), (.0055, 1.43)], 10)
    for i in range(4):
        a = i * H90; m.m('wood', '#2a140c'); m.tri((.0115 * math.cos(a - .5), .6, .0115 * math.sin(a - .5)), (.0105 * math.cos(a), .78, .0105 * math.sin(a)), (.0115 * math.cos(a + .5), .6, .0115 * math.sin(a + .5)))
    m.m(*BRASS); m.cyl(0, 1.425, 0, .0058, .018, 8); m.m('matte', '#3a5aa0'); m.cyl(0, 1.443, 0, .0055, .007, 8)


@prop
def cuerack(m):
    """Wall rack of cues; back at z=-0.05."""
    m.m(*MAHOG); m.box(-.3, .9, -.05, .3, 1.7, -.03); m.box(-.3, 1.5, -.03, .3, 1.54, .06); m.box(-.3, .3, -.05, .3, .36, .07); m.box(-.3, .3, -.05, .3, .9, -.03)
    for i in range(5):
        with m.at(-.2 + i * .1, .36, .02): cue(m)


# ------------------------------------------------------------ pub
@prop
def pubtable(m):
    """Round cast-iron pub table, top at 0.72."""
    m.m(*MAHOG); m.lathe([(0, .685), (.38, .685), (.4, .695), (.4, .712), (.39, .72), (0, .72)], 28)
    m.m(*BRASS); m.cyl(0, .697, 0, .402, .012, 28, caps=False)
    m.m('paint', '#1a1a1a'); m.lathe([(0, .08), (.06, .08), (.04, .15), (.03, .3), (.05, .36), (.03, .42), (.025, .6), (.06, .66), (.2, .685)], 12)
    for i in range(3):
        with m.at(ry=i * 2 * PI / 3): sweep(m, spline([(0, .14, 0), (.1, .12, 0), (.2, .05, 0), (.28, .02, 0)], 4), rrect(.04, .035, .01, 1)); m.cyl(.28, 0, 0, .03, .02, 8)


def pubstool(m, h=.46, c='#7a1a1c'):
    m.m('vinyl', c); m.lathe([(0, h - .07), (.17, h - .07), (.185, h - .05), (.185, h - .025), (.17, h - .005), (.1, h + .005), (0, h)], 20)
    m.m(*BRASS); m.cyl(0, h - .075, 0, .178, .012, 20, caps=False)
    m.m(*MAHOG); m.cyl(0, h - .11, 0, .15, .04, 16); s = .2 if h > .6 else .17
    for i in range(4):
        a = i * H90 + PI / 4; ca, sa = math.cos(a), math.sin(a)
        m.tube([(s * ca, 0, s * sa), (lerp(s, .11, .3) * ca, h * .3, lerp(s, .11, .3) * sa), (lerp(s, .11, .6) * ca, h * .6, lerp(s, .11, .6) * sa), (.11 * ca, h - .1, .11 * sa)], [.016, .022, .018, .022], 8)
    y = h * .35; hoop(m, 0, y, 0, lerp(s, .11, .38), .012, 4 if h < .6 else 16, 6, a0=PI / 4, a1=PI / 4 + 2 * PI)


@prop
def barstool(m): pubstool(m, .76)
@prop
def pubstool_(m): pubstool(m)


@prop
def pubset(m):
    """Table laid with pints, an ashtray and mats."""
    pubtable(m)
    for i, (x, z) in enumerate(((.2, .1), (-.18, .15), (.02, -.22), (-.1, -.05))):
        with m.at(x, .72, z, ry=i): beermat(m)
        with m.at(x, .722, z): beer(m, (1, .6, 1, .3)[i], seg=12)
    with m.at(.1, .72, -.05): ashtray(m)


@prop
def fruitmachine(m):
    w = .64
    prof = [(-.28, 0), (.25, 0), (.25, .85), (.36, .92), (.36, 1.0), (.24, 1.06), (.16, 1.75), (.24, 1.8), (.22, 1.95), (-.28, 1.95)]
    m.m('plastic', '#1c1430'); slabx(m, prof, -w / 2, w / 2, .015)
    for sx in (1, -1):
        m.m(*CHROME); m.tube([(sx * (w / 2 - .005), y, z + .004) for z, y in prof[1:9]], .012, 5)
    def face(a, b, k, lit=True, inset_=.03, f0=.04, f1=.96):
        (z0, y0), (z1, y1) = a, b; L_ = math.hypot(z1 - z0, y1 - y0); ang = math.atan2(z1 - z0, y1 - y0)
        with m.at(0, (y0 + y1) / 2, (z0 + z1) / 2, rx=ang): label(m, k, 0, 0, .004, w - 2 * inset_, L_ * (f1 - f0), lit=lit, tint=.8 if lit else None)
    face((.25, .3), (.25, .62), 'fruit2')
    face((.36, 1.0), (.24, 1.06), 'buttons', f0=.1, f1=.9)
    face((.24, 1.06), (.215, 1.28), 'reels'); face((.215, 1.28), (.16, 1.75), 'fruit1')
    with m.at(0, 1.875, .232, rx=-.13): label(m, 'fruit1', 0, 0, .004, w - .06, .13, lit=True, part=(0, .8, 1, 1), tint=.9)
    m.m(*CHROME); rc(m, 0, .12, .26, .4, .1, .06, .01); m.m(*IRON); F(m, -.17, .25, .17, .28, .221)
    m.m(*CHROME); rc(m, .2, .68, .255, .1, .12, .02, .005); label(m, 'coin', .2, .74, .267, .09, .1)
    for i in range(9): m.m('glow', ('#ff3010', '#ffb010', '#20c0ff')[i % 3]); m.ball(-.28 + i * .07, 1.965, .15, .016, 6)


def payphone_(m, y=1.1):
    """Wall payphone; back on z=0."""
    m.m('metal', '#9a9ea2'); rc(m, 0, y, .07, .26, .42, .14, .015); label(m, 'payphone', 0, y + .21, .142, .24, .39)
    m.m(*IRON); x = -.065
    pipe(m, [(x, y + .36, .16), (x, y + .33, .19), (x, y + .2, .19), (x, y + .17, .16)], .016, 8)
    for yy in (y + .355, y + .175): m.ball(x, yy, .165, .03, 10, sz=.7)
    m.m(*CHROME); m.tube(spline([(x, y + .15, .17), (x - .03, y - .1, .2), (x - .08, y - .2, .15), (x - .1, y - .05, .1), (-.1, y, .07)], 6), .006, 5)


@prop
def payphone(m): payphone_(m)


@prop
def phonekiosk(m):
    """Glazed 1980s kiosk, open toward +Z."""
    s = .48; A = ('metal', '#a8acb0')
    m.m(*A)
    for sx in (1, -1):
        for sz in (1, -1): m.cbox(sx * s, 0, sz * s, .06, 2.2, .06)
        m.box(sx * s - .02, 0, -s, sx * s + .02, .5, s); m.box(sx * s - .02, 1.0, -s, sx * s + .02, 1.04, s)
    m.box(-s, 0, -s - .02, s, 2.2, -s + .02); m.box(-s, 2.15, -s, s, 2.45, s); m.m('plastic', '#2a2a2c'); m.box(-s - .05, 2.45, -s - .05, s + .05, 2.5, s + .05)
    for k in range(4):
        with m.at(ry=k * H90): label(m, 'phonesign', 0, 2.3, s + .004, .9, .2, lit=True, tint=.8)
    m.m('clear')
    for sx in (1, -1): m.face([(sx * s, .5, -s), (sx * s, .5, s), (sx * s, 2.15, s), (sx * s, 2.15, -s)], (sx, 0, 0))
    with m.at(0, 0, -s + .02): payphone_(m); m.m(*A); m.box(-.3, .95, 0, .3, .98, .3)
    m.m('glow', '#807868'); m.quad((-.2, 2.148, -.2), (.2, 2.148, -.2), (.2, 2.148, .2), (-.2, 2.148, .2))


# ------------------------------------------------------------ street
def wheelie(m, c='#3c4440'):
    m.m('plastic', c); O = rrect(.56, .68, .06, 3)
    stack(m, O, [(.06, .78, .75, -.03), (.1, .82, .8, -.03), (.9, .96, .96), (.92, 1.02, 1.02), (1.0, 1.02, 1.02), (1.0, .95, .95)], (True, False))
    stack(m, rrect(.6, .74, .07, 3), [(1.0, 1), (1.03, 1), (1.06, .9), (1.08, .6)])
    rc(m, 0, .78, .33, .4, .14, .06, .015); rc(m, 0, 1.0, .38, .3, .03, .05, .01)
    for sx in (1, -1): rc(m, sx * .2, .95, -.37, .04, .06, .1, .01); rc(m, sx * .2, .05, -.25, .08, .2, .14, .02)
    m.rod((-.24, .98, -.41), (.24, .98, -.41), .018, 8)
    with m.at(0, .55, .305, rx=.1): label(m, 'bin', 0, 0, .004, .24, .18)
    m.m('rubber', '#151515')
    for sx in (1, -1): m.rod((sx * .24, .1, -.27), (sx * .29, .1, -.27), .1, 14)
    m.rod((-.25, .1, -.27), (.25, .1, -.27), .012, 6)
    grime(m, .5, .5, blotch=.25)


@prop
def wheeliebin(m): wheelie(m)


@prop
def litterbin(m):
    m.m('paint', '#1c1c1c'); m.lathe([(0, 0), (.26, 0), (.27, .05), (.25, .08), (.27, .8), (.29, .82), (.29, .86), (.2, .9)], 16)
    m.lathe([(.2, .9), (.2, 1.02), (.28, 1.02), (.26, 1.08), (.1, 1.14), (0, 1.15)], 16)
    m.m(*BRASS); m.cyl(0, .7, 0, .268, .04, 16, caps=False); m.cyl(0, .15, 0, .256, .03, 16, caps=False)


@prop
def cone(m):
    m.m('rubber', '#1a1a1a'); slaby(m, rrect(.38, .38, .08, 2), 0, .035, .012)
    R = lambda y: lerp(.14, .028, (y - .03) / .72)
    for y0, y1, c in ((.03, .36, '#e8501a'), (.36, .56, '#e8e8e4'), (.56, .75, '#e8501a')):
        m.m('plastic', c); m.lathe([(R(y0), y0), (R(y1), y1)] + ([(R(y1) * .7, y1), (R(y1) * .6, y1 - .05)] if y1 > .7 else []), 18)
    grime(m, .4, .4)


@prop
def aboard(m):
    for s in (0, PI):
        with m.at(ry=s):
            with m.at(0, 0, .27, rx=-.26):
                m.m('oak', '#8a6038')
                for sx in (1, -1): m.box(sx * .3 - .025, 0, -.015, sx * .3 + .025, 1.05, .015)
                for y in (.2, .98): m.box(-.3, y, -.015, .3, y + .05, .015)
                m.m('matte', '#1e2622'); m.box(-.28, .25, -.008, .28, .98, .008); label(m, 'chalk', 0, .615, .01, .55, .73)
    m.m(*CHROME)
    for sx in (1, -1): m.rod((sx * .3, .4, -.16), (sx * .3, .4, .16), .004, 4)


@prop
def busstop(m):
    m.m('paint', '#7a7e80'); m.cyl(0, 0, 0, .04, 2.9, 10); rc(m, 0, 1.1, .06, .36, .6, .06, .01)
    label(m, 'timetable', 0, 1.4, .092, .3, .52)
    for s in (0, PI):
        with m.at(ry=s): label(m, 'stop', .27, 2.6, .012, .45, .45)
    m.m('plastic', '#e8e8e4'); bx(m, .27, 2.37, 0, .46, .46, .02)


@prop
def tolet(m):
    m.m('wood', '#c8c0b0'); m.cbox(0, 0, 0, .07, 2.6, .07); m.box(0, 2.45, -.03, .8, 2.51, .03)
    m.m('plastic', '#e8e8e4'); bx(m, .42, 1.9, 0, .66, .5, .015)
    label(m, 'tolet', .42, 2.15, .009, .65, .49)
    with m.at(.42, 2.15, -.009, ry=PI): label(m, 'tolet', 0, 0, 0, .65, .49)


@prop
def beercrate(m):
    m.m('plastic', '#a82a20'); w, d, h = .42, .32, .3
    m.box(-w / 2, 0, -d / 2, w / 2, .03, d / 2, bev=-1)
    for y, t in ((0, .1), (.24, .06)):
        for s in (1, -1): m.box(-w / 2, y, s * d / 2 - .01, w / 2, y + t, s * d / 2 + .01, bev=-1); m.box(s * w / 2 - .01, y, -d / 2, s * w / 2 + .01, y + t, d / 2, bev=-1)
    for i in range(5):
        for s in (1, -1): bx(m, -w / 2 + i * w / 4, .1, s * d / 2, .025, .14, .02)
    for i in range(4):
        for s in (1, -1): bx(m, s * w / 2, .1, -d / 2 + i * d / 3, .02, .14, .025)
    for i in range(4):
        for j in range(3):
            with m.at(-.15 + i * .1, .03, -.1 + j * .1): m.m('plastic', '#3a1c08'); m.lathe([(.035, 0), (.035, .16), (.014, .23), (.013, .27)], 8, smooth=True); m.m('plastic', '#c8a040'); m.cyl(0, .265, 0, .015, .012, 6)


@prop
def keg(m):
    m.m('chrome', '#9a9ea2'); m.lathe([(0, .02), (.17, 0), (.2, .03), (.2, .55), (.19, .6), (.17, .6), (.16, .54), (0, .53)], 18)
    for y in (.18, .38): m.lathe([(.2, y), (.212, y + .015), (.212, y + .035), (.2, y + .05)], 18)
    m.cyl(0, .53, 0, .04, .04, 8)


# ------------------------------------------------------------ gym and mischief
def plates_(m, x, r=.16, n=2):
    for i in range(n):
        rr = r * (1 - i * .15); xx = x + i * .035 * np.sign(x)
        with m.at(xx, 0, 0, rz=H90):
            m.m('paint', '#262628'); m.lathe([(0, -.016), (rr, -.016), (rr, .016), (0, .016)], 20, smooth=False)
        for s in (1, -1):
            with side(m, s, 0): disc(m, 0, 0, s * xx + .017, rr * .98, 20, 'weight')


@prop
def barbell(m):
    with m.at(0, .16, 0):
        m.m(*CHROME); m.rod((-.8, 0, 0), (.8, 0, 0), .014, 8)
        for s in (1, -1): plates_(m, s * .58); m.m(*CHROME); m.rod((s * .55, 0, 0), (s * .565, 0, 0), .03, 8)


@prop
def weightsbench(m):
    """Flat bench along Z, pad at 0.45, rack and bar at the -Z end."""
    m.m('vinyl', '#1c1c20'); rc(m, 0, .38, .05, .3, .08, 1.15, .03, 2)
    m.m('paint', '#8a1c1c'); m.box(-.03, .32, -.55, .03, .38, .6)
    for z in (-.45, .5): m.box(-.03, 0, z - .03, .03, .33, z + .03); m.box(-.25, 0, z - .03, .25, .05, z + .03)
    m.box(-.5, .3, -.48, .5, .35, -.42)
    for sx in (1, -1):
        m.box(sx * .48 - .025, 0, -.475, sx * .48 + .025, 1.05, -.425); m.box(sx * .48 - .03, 0, -.7, sx * .48 + .03, .05, -.2)
        m.m(*IRON); bx(m, sx * .48, .98, -.4, .04, .02, .08); bx(m, sx * .48, .98, -.365, .04, .07, .015); m.m('paint', '#8a1c1c')
    with m.at(0, .855, -.4): barbell(m)


@held
def dumbbell(m):
    """Lies along X."""
    with m.at(0, .06, 0):
        m.m(*CHROME); m.rod((-.17, 0, 0), (.17, 0, 0), .014, 8)
        for s in (1, -1):
            for i in range(2):
                x = s * (.09 + i * .03); m.m('paint', '#262628')
                with m.at(x, 0, 0, rz=H90): m.lathe([(0, -.013), (.055, -.013), (.06, -.008), (.06, .008), (.055, .013), (0, .013)], 14, smooth=False)
            m.m(*CHROME); m.rod((s * .135, 0, 0), (s * .155, 0, 0), .025, 6)


@held
def airrifle(m):
    """Break-barrel air rifle with a scope. Muzzle toward +Z, grip at the origin."""
    wood = ('wood', '#7a4a28')
    m.m(*wood); slabx(m, roundpoly([(-.36, -.12), (-.08, -.03), (-.03, -.06), (.01, -.05), (.03, .0), (.34, .015), (.37, .04), (.36, .06), (-.02, .06), (-.08, .02), (-.13, .035), (-.36, .02)], .012, 2), -.02, .02, .008)
    m.m(*IRON); bx(m, 0, -.12, -.365, .042, .145, .015)
    m.m('shine', '#1e2024'); m.rod((0, .07, -.02), (0, .07, .3), .016, 10); m.rod((0, .072, .3), (0, .072, .74), .009, 8)
    bx(m, 0, .078, .72, .004, .015, .015)
    m.tube([(0, .0, .03), (0, -.035, .05), (0, -.035, .1), (0, .01, .12)], .004, 4); m.rod((0, .0, .07), (0, -.025, .065), .003, 4)
    m.rod((0, .125, -.04), (0, .125, .2), .013, 10); m.rod((0, .125, .2), (0, .125, .27), .013, 10, .021); m.rod((0, .125, .27), (0, .125, .31), .021, 10)
    m.rod((0, .125, -.1), (0, .125, -.04), .018, 10, .013)
    for z in (.03, .15): bx(m, 0, .08, z, .015, .04, .015)
    m.m('window'); disc(m, 0, .125, .311, .018, 10)


@held
def binoculars(m):
    for sx in (1, -1):
        m.m(*IRON); m.rod((sx * .035, .03, -.07), (sx * .045, .03, .07), .02, 10, .028); m.m('window'); disc(m, sx * .045, .03, .071, .024, 10)
    m.m(*IRON); bx(m, 0, .025, 0, .06, .015, .05)


# ------------------------------------------------------------ institutions
def lockerdoor(m, x, y, w, h, z, k='locker'):
    m.m('plastic', '#6a7a84'); m.box(x - w / 2 + .005, y + .005, z, x + w / 2 - .005, y + h - .005, z + .015); label(m, k, x, y + h / 2, z + .017, w - .02, h - .02)


@prop
def locker(m):
    """One left-luggage locker, 0.45 x 0.6."""
    m.m('plastic', '#56646e'); m.box(-.225, 0, -.3, .225, .6, .3); lockerdoor(m, 0, 0, .45, .6, .3)


@prop
def lockers(m):
    """A bank of twelve left-luggage lockers."""
    m.m('plastic', '#56646e'); m.box(-.9, .1, -.3, .9, 1.9, .3); m.m(*IRON); m.box(-.88, 0, -.28, .88, .1, .26)
    for i in range(4):
        for j in range(3): lockerdoor(m, -.675 + i * .45, .1 + j * .6, .45, .6, .3, ('locker', 'locker2', 'locker3')[(i + j * 2) % 3])
    m.m('paint', '#1a2a5a'); m.box(-.9, 1.9, .2, .9, 2.2, .3); label(m, 'luggage', 0, 2.05, .303, 1.76, .27)


@prop
def lockeropen(m):
    """An open locker with a parcel of cash inside; same size as `locker`."""
    m.m('plastic', '#56646e'); w, h, d, t = .225, .6, .3, .015
    m.box(-w, 0, -d, w, t, d); m.box(-w, h - t, -d, w, h, d); m.box(-w, 0, -d, -w + t, h, d); m.box(w - t, 0, -d, w, h, d); m.box(-w, 0, -d, w, h, -d + t)
    with m.at(-w, 0, d, ry=-1.9): lockerdoor(m, w, 0, .45, .6, 0)
    with m.at(0, t, .05, ry=.3): stuffed(m)


def castor(m, x, z, r=.06):
    m.m('rubber', '#2a2a2a'); m.rod((x - .015, r, z), (x + .015, r, z), r, 12); m.m(*CHROME); m.cyl(x, r, z, .015, .1, 6); bx(m, x, r, z, .045, .03, .04)


@prop
def trolley(m):
    """Hospital trolley along Z, mattress top at 0.72, head toward -Z."""
    w, L, H = .7, 1.95, .72
    m.m(*CHROME)
    for sx in (1, -1):
        m.rod((sx * .3, .2, -.9), (sx * .3, .2, .9), .02, 8); m.rod((sx * .34, H - .12, -.97), (sx * .34, H - .12, .97), .018, 8)
        for sz in (1, -1): m.rod((sx * .3, .2, sz * .7), (sx * .3, H - .12, sz * .7), .022, 8)
        m.rod((sx * .3, .22, -.7), (sx * .3, H - .14, .7), .012, 6)
        pipe(m, [(sx * .37, H - .12, -.5), (sx * .37, H + .18, -.45), (sx * .37, H + .18, .45), (sx * .37, H - .12, .5)], .013, 6)
        m.rod((sx * .37, H + .04, -.48), (sx * .37, H + .04, .48), .01, 6)
    for sz in (1, -1):
        m.rod((-.3, .2, sz * .9), (.3, .2, sz * .9), .02, 8); m.rod((-.34, H - .12, sz * .97), (.34, H - .12, sz * .97), .018, 8)
        pipe(m, [(-.3, H - .12, sz * .98), (-.28, H + .15, sz * 1.02), (.28, H + .15, sz * 1.02), (.3, H - .12, sz * .98)], .015, 6)
    m.m('paint', '#c8ccc8'); m.box(-.33, H - .13, -.96, .33, H - .1, .96); m.box(-.28, .22, -.6, .28, .24, .6)
    m.m('vinyl', '#2a4a6a'); rc(m, 0, H - .1, 0, w - .04, .1, L - .05, .03, 2)
    m.m('linen', '#eef0ee'); rc(m, 0, H - .03, .1, w - .02, .035, L - .3, .015); pillowform(m, 0, H + .05, -.72, .55, .12, .36, seed=2)
    for sx in (1, -1):
        for sz in (1, -1): castor(m, sx * .3, sz * .88)
    with m.at(0, H - .05, 1.04): m.m('wood', '#8a6a4a'); bx(m, 0, -.16, 0, .24, .32, .01); label(m, 'chart', 0, -.01, .007, .21, .28)


@prop
def dripstand(m):
    m.m(*CHROME); m.cyl(0, .08, 0, .012, 1.85, 8)
    for i in range(5):
        a = i * 1.2566; m.rod((0, .12, 0), (.28 * math.cos(a), .06, .28 * math.sin(a)), .012, 6)
        with m.use('rubber', '#222222'): m.ball(.28 * math.cos(a), .03, .28 * math.sin(a), .03, 6)
    for s in (1, -1): pipe(m, [(0, 1.9, 0), (s * .12, 1.95, 0), (s * .16, 1.9, 0)], .006, 5)
    m.m('plastic', '#d8e4e8'); soft(m, .16, 1.76, 0, .12, .2, .04, .5, (12, 8))


@prop
def cot(m):
    """An empty cot, long axis along X."""
    w, d = 1.25, .65; m.m('paint', '#e4e0d4')
    for sx in (1, -1):
        for sz in (1, -1): m.cbox(sx * w / 2, 0, sz * d / 2, .045, 1.0, .045); m.ball(sx * w / 2, 1.02, sz * d / 2, .03, 8)
        m.box(sx * w / 2 - .012, .3, -d / 2, sx * w / 2 + .012, .95, d / 2)
    for sz in (1, -1):
        for y in (.3, .92): m.box(-w / 2, y, sz * d / 2 - .015, w / 2, y + .04, sz * d / 2 + .015)
        for i in range(1, 14): m.cyl(-w / 2 + i * w / 14, .34, sz * d / 2, .011, .58, 6, caps=False)
    m.box(-w / 2, .36, -d / 2, w / 2, .4, d / 2)
    m.m('linen', '#ece8e0'); rc(m, 0, .4, 0, w - .05, .1, d - .05, .03, 2)
    toplabel(m, 'cot', .25, .503, 0, .6, .56)


@held
def mobile(m):
    """A cot mobile hanging below its origin. Spin it about Y."""
    m.m('matte', '#d8d8d0'); m.rod((0, 0, 0), (0, -.25, 0), .003, 4)
    m.m('wood', '#d8b888')
    for a in (0, H90):
        with m.at(0, -.25, 0, ry=a): m.rod((-.25, 0, 0), (.25, 0, 0), .007, 6)
    star = [(math.cos(H90 + i * PI / 5) * (.07 if i % 2 == 0 else .03), math.sin(H90 + i * PI / 5) * (.07 if i % 2 == 0 else .03)) for i in range(10)]
    moon = arc(0, 0, .07, .9, 2 * PI - .9, 12) + arc(.035, 0, .055, 2 * PI - 1.5, 1.5, 10)
    cloud = [(x, y) for x, y in ((-.08, -.03), (.08, -.03), (.09, 0), (.06, .03), (.03, .03), (0, .06), (-.04, .04), (-.07, .03), (-.09, 0))]
    for i, (S, c, l) in enumerate(((star, '#e8c860', .2), (moon, '#e8d890', .3), (cloud, '#a8c4e0', .24), (star, '#d8a0b0', .32))):
        a = i * H90; x, z = .24 * math.cos(a), .24 * math.sin(a)
        m.m('matte', '#d8d8d0'); m.rod((x, -.25, z), (x, -.25 - l, z), .002, 3)
        with m.at(x, -.31 - l, z, ry=-a + H90): m.m('matte', c); m.extrude(S, -.008, .008)
    m.m('matte', '#a8c4e0'); m.ball(0, -.27, 0, .03, 8)


@prop
def coffin(m):
    """Polished coffin along Z, head toward -Z."""
    O = np.array([(-.2, -1.), (.2, -1.), (.32, -.45), (.2, 1.), (-.2, 1.), (-.32, -.45)])
    m.m('wood', '#6a3a20'); slaby(m, O, .03, .4, .01); slaby(m, inset(O, -.015), 0, .05, .012); slaby(m, inset(O, -.02), .39, .43, .012)
    cen = np.array([0, -.2]); ring = lambda d, y: (lambda q: np.stack([q[:, 0], np.full(6, y), q[:, 1]], 1))(inset(O, d))
    R = [ring(.0, .43), ring(.03, .45), ring(.1, .5)]
    for i in range(2):
        for k in range(6):
            a, b = R[i][k], R[i][(k + 1) % 6]; c, d = R[i + 1][(k + 1) % 6], R[i + 1][k]; m.face([a, b, c, d], ((a[0] + b[0]) / 2 - cen[0], .5, (a[2] + b[2]) / 2 - cen[1]))
    m.face(R[2], (0, 1, 0))
    for i in (1, 2, 4, 5):
        a, b = O[i], O[(i + 1) % 6]; t = nrm(b - a); n = np.array([t[1], -t[0]])
        if n @ ((a + b) / 2) < 0: n = -n
        for f in ((.5,) if i in (1, 5) else (.3, .72)):
            p = lerp(a, b, f)
            with m.at(p[0], .2, p[1], ry=math.atan2(n[0], n[1])):
                m.m(*BRASS); rc(m, 0, -.03, .005, .2, .06, .012, .005); m.rod((-.08, -.03, .04), (.08, -.03, .04), .012, 8)
                for s in (1, -1): m.rod((s * .07, 0, .01), (s * .07, -.03, .04), .008, 6)
    toplabel(m, 'plate', 0, .502, -.1, .16, .08, ry=H90)


# ------------------------------------------------------------ office
def deskphone(m, c='#d8d0bc'):
    m.m('plastic', c); slabx(m, roundpoly([(-.11, 0), (.11, 0), (.11, .04), (-.06, .08), (-.11, .08)], .01, 2), -.1, .1, .01)
    with m.at(.04, .06, .025, rx=-H90 + math.atan2(.04, .17)): label(m, 'keypad', 0, 0, .003, .08, .105)
    with m.at(-.05, .05, 0, rx=math.atan2(.04, .17) * .8): handset_(m, 0, 0, 0, c)
    m.m('plastic', c); P_ = spline([(-.055, .1, .1), (-.08, .03, .16), (-.14, .01, .12), (-.1, .02, .05)], 20); t = np.linspace(0, 1, len(P_))
    m.tube(P_ + np.stack([.008 * np.cos(t * 90), .008 * np.sin(t * 90), 0 * t], 1), .004, 4)


def handset_(m, x=0, y=0, z=0, c='#d8d0bc'):
    m.m('plastic', c)
    with m.at(x, y, z):
        sweep(m, spline([(0, .02, -.09), (0, .045, -.05), (0, .05, 0), (0, .045, .05), (0, .02, .09)], 3), rrect(.035, .022, .008, 1))
        for s in (1, -1): rc(m, 0, 0, s * .085, .055, .04, .055, .015)


@prop
def phone(m): deskphone(m)
alias('phone2', lambda m: deskphone(m, '#a82a24'))
@held
def handset(m): handset_(m)


@prop
def computer(m):
    """Beige desktop PC with a glowing monitor and keyboard."""
    B = ('plastic', '#cfc6ae'); m.m(*B); rc(m, 0, 0, -.05, .46, .13, .4, .008)
    m.m(*IRON); bx(m, .1, .07, .151, .15, .012, .004); bx(m, .1, .035, .151, .1, .008, .004)
    m.m(*B); m.cyl(0, .13, -.05, .12, .03, 14); rc(m, 0, .16, .06, .38, .34, .14, .02, 2)
    skin(m, [np.c_[O, np.full(len(O), z)] for O, z in ((rrect(.36, .32, .03, 3, 0, .33), 0), (rrect(.2, .2, .04, 3, 0, .32), -.24))], caps=(False, True))
    m.m('plastic', '#3a3834'); rc(m, 0, .2, .13, .31, .25, .006, .003); crt(m, .28, .215, 0, .325, .134, 'monitor', .008)
    m.m(*B); slabx(m, [(.2, 0), (.37, 0), (.37, .02), (.2, .04)], -.23, .23, .006)
    with m.at(0, .031, .285, rx=-H90 + .117): label(m, 'keyboard', 0, 0, .002, .43, .16)


def desk_(m, full=True):
    w, d, h = 1.5, .75, .74
    m.m('wood', '#a07a50'); rc(m, 0, h - .03, 0, w, .03, d, .006)
    m.m('paint', '#5a5e62'); m.box(-w / 2 + .03, 0, -d / 2 + .03, -w / 2 + .06, h - .03, d / 2 - .03); m.box(-w / 2 + .05, .3, -d / 2 + .05, w / 2 - .45, h - .03, -d / 2 + .07)
    m.box(w / 2 - .46, .04, -d / 2 + .04, w / 2 - .04, h - .03, d / 2 - .05); m.m(*IRON); m.box(w / 2 - .44, 0, -d / 2 + .06, w / 2 - .06, .04, d / 2 - .08)
    for i in range(3):
        y = .06 + i * .215; m.m('wood', '#a07a50'); m.box(w / 2 - .45, y, d / 2 - .05, w / 2 - .05, y + .2, d / 2 - .03); m.m(*CHROME); bx(m, w / 2 - .25, y + .14, d / 2 - .02, .14, .015, .02)
    if full:
        with m.at(-.15, h, -.08): computer(m)
        with m.at(.52, h, .12, ry=-.4): deskphone(m)
        m.m(*IRON)
        for i in range(2): m.box(-.72, h + i * .07, -.3, -.46, h + i * .07 + .01, .04, bev=-1); m.box(-.72, h + i * .07, -.3, -.46, h + i * .07 + .05, -.29, bev=-1)
        m.m('matte', '#ece8dc'); m.box(-.7, h + .08, -.27, -.49, h + .1, .02, bev=-1)
        with m.at(-.55, h, .22, ry=.2): card2(m, 'files', .24, .32, .03, '#d8c090')
        m.m('plastic', '#e8e4dc'); m.lathe([(0, h), (.04, h), (.04, h + .1), (.035, h + .1), (.035, h + .08), (0, h + .08)], 12, .3, 0, -.15)


@prop
def officedesk(m): desk_(m)
alias('officedesk2', lambda m: desk_(m, False))


@prop
def officechair(m):
    m.m('tweed', '#3a4250'); rc(m, 0, .42, 0, .46, .08, .44, .035, 2)
    with m.at(0, .58, -.24, rx=-.12): rc(m, 0, 0, 0, .42, .4, .07, .03, 2)
    m.m(*IRON); m.beam((0, .42, -.1), (0, .7, -.28), .05, .02); m.cyl(0, .1, 0, .025, .32, 8)
    for i in range(5):
        a = i * 1.2566; m.beam((0, .1, 0), (.3 * math.cos(a), .06, .3 * math.sin(a)), .04, .03); m.ball(.3 * math.cos(a), .03, .3 * math.sin(a), .03, 6)
