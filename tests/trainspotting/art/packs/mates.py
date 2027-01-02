"""Props made by the mates owner. Build: blender -b --python build_props.py -- mates
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _north import *

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): HELD.add(fn.__name__); return prop(fn)


# ---- Tommy's tapes and weights
def _cover(m, fn):
    """Draw on the top face of a box lying along Z (top of the picture toward -Z)."""
    with m.at(0, .0315, 0, rx=-PI / 2): fn()


@held
def n_goals(m):
    """The green box of a hundred great goals, lying flat, open end at +Z."""
    m.m('plastic', '#1c5a2c'); rc(m, 0, 0, 0, .125, .031, .205, .003)
    m.m('matte', '#0a0a0a'); flat(m, -.055, .004, .055, .027, .1032)
    def art_():
        m.m('matte', '#f0f0e8'); letters(m, '100', 0, .035, .045, 0, .008)
        letters(m, 'GREAT', 0, .008, .016, 0); letters(m, 'GOALS', 0, -.014, .016, 0)
        m.m('matte', '#e8c020'); flat(m, -.05, -.024, .05, -.02, 0)
        m.m('matte', '#f0f0e8'); disc(m, 0, -.06, 0, .026, 16)
        m.m('matte', '#111111'); disc(m, 0, -.06, .0005, .01, 5)
        for i in range(5): a = i * 1.2566; disc(m, .022 * math.cos(a), -.06 + .022 * math.sin(a), .0005, .006, 5)
    _cover(m, art_)


def _cassette(m, text, c='#e8e4d8', ink='#1a2a6a'):
    m.m('plastic', '#161618'); rc(m, 0, 0, 0, .103, .025, .187, .003)
    m.m('matte', '#2a2a2e'); ground(m, -.05, -.09, -.03, .09, .0253)
    for z in (-.05, .05):
        m.m('gloss', '#3a3a40'); m.cbox(-.005, .025, z, .04, .001, .045, bev=-1); m.m('matte', '#d8d8d0'); m.cyl(-.005, .0255, z, .012, .001, 10)
    m.m('matte', c); ground(m, .02, -.08, .046, .08, .0256)
    with m.at(.033, .026, 0, rx=-PI / 2):
        with m.at(0, 0, 0, rz=PI / 2): m.m('matte', ink); letters(m, text, 0, -.007, .014, 0, jit=.12, seed=3)


@held
def n_private(m): _cassette(m, 'PRIVATE', '#f0e8c8', '#a01818')


@held
def n_cassette(m): _cassette(m, 'GOALS 100')


@prop
def n_tapes(m):
    """Tapes flung across the floor."""
    r = random.Random(4)
    for i in range(14):
        a, d = r.uniform(0, 6.3), r.uniform(.1, .8)
        vhs(m, math.cos(a) * d, (i % 3) * .004 + (0 if i < 10 else .026), math.sin(a) * d * .7, r.uniform(0, 6), r.choice(['#1a1a1a', '#1a1a1a', '#8a1a1a', '#1a3a7a', '#c8a020']), r.choice(['#e8e4d8', '#e8c040', '#d04030']))


@held
def n_barbell(m):
    """A barbell with bright plastic plates. The bar runs along X through the origin."""
    m.m('chrome', '#c0c0c0'); m.rod((-.8, 0, 0), (.8, 0, 0), .015, 8)
    for s in (-1, 1):
        x = .56
        for r, c in ((.13, '#c8b898'), (.13, '#8a9aa8'), (.11, '#b8a888'), (.08, '#b03020')):
            m.m('plastic', c)
            with m.at(s * x, 0, 0, rz=PI / 2): m.lathe([(0, -.02), (r - .01, -.02), (r, -.012), (r, .012), (r - .01, .02), (0, .02)], 20, smooth=False)
            x += .042
        m.m('chrome', '#aaaaaa'); m.rod((s * .53, 0, 0), (s * .54, 0, 0), .03, 8)


@held
def n_empty(m):
    """An empty dimpled pint glass, centred on its middle so it tumbles about it."""
    with m.at(0, -.07, 0):
        m.m('clear'); m.lathe([(0, 0), (.042, 0), (.045, .01), (.044, .14)], 16)
        m.m('clear'); m.lathe([(.04, .14), (.039, .014), (0, .014)], 16)
        m.tube([(.043, .115, 0), (.075, .11, 0), (.08, .07, 0), (.07, .035, 0), (.043, .03, 0)], .007, 6)
        for j in range(3):
            for i in range(10):
                a = (i + j * .5) * PI / 5
                with m.at(.044 * math.cos(a), .035 + j * .032, .044 * math.sin(a), ry=PI / 2 - a): m.ball(0, 0, 0, .009, 6, sy=1.5, sz=.3)
        m.m('clear'); m.lathe([(0, 0), (.042, 0), (.043, .01), (0, .01)], 16)
        m.m('chrome', '#8a908c'); hoop(m, 0, .008, 0, .043, .002, 20, 4)
        hoop(m, 0, .14, 0, .043, .0018, 20, 4)
        m.m('shine', '#b87a20'); m.cyl(0, .012, 0, .039, .006, 12)


# ---- the morning after
def _fryup(m, x=0, y=0, z=0, ry=0, n=70, seed=1):
    """A full Scottish on a blue-rimmed plate."""
    r = random.Random(seed)
    with m.at(x, y, z, ry=ry):
        m.m('ceramic', '#f0eee8'); m.lathe([(0, 0), (.08, 0), (.13, .018), (.135, .022), (.09, .008), (0, .008)], 8, smooth=False)
        m.m('ceramic', '#3a5a9a'); m.lathe([(.128, .0235), (.118, .0205)], 8, smooth=False)
        m.m('shine', '#b04a14'); m.ball(.0, .012, .045, .055, 12, sy=.2, sz=.75)
        m.m('shine', '#c86a24')
        for i in range(n):
            a = r.uniform(0, 6.3); d = math.sqrt(r.random()) * .052
            with m.at(math.cos(a) * d, .016 + .008 * (1 - d / .055), .045 + math.sin(a) * d * .75, ry=r.uniform(0, 3)): m.ball(0, 0, 0, .006, 5, sx=1.4, sy=.8)
        m.m('ceramic', '#f4f0e4'); m.ball(.04, .012, -.04, .04, 10, sy=.12, sz=.85)
        m.m('shine', '#f0a010'); m.ball(.042, .016, -.04, .016, 10, sy=.55)
        m.m('shine', '#7a3a18'); m.rod((-.075, .022, .0), (-.01, .022, -.005), .012, 8)
        m.m('shine', '#a04a3a'); m.box(-.08, .01, -.07, -.01, .016, -.025, bev=-1)
        m.m('matte', '#2a1814'); m.cyl(-.02, .01, -.075, .025, .012, 10)


@prop
def n_fryup(m): _fryup(m, n=110)


@held
def n_sheets(m):
    """A knotted bundle of pink bedsheets."""
    a, b = np.meshgrid(np.linspace(0, 2 * PI, 41), np.linspace(0, 1, 17))
    prof = np.interp(b, [0, .1, .35, .6, .8, .88, 1], [.05, .17, .21, .19, .09, .04, .07])
    f = rumple(np.cos(a) * .6, np.sin(a) * .6 + b * 1.5, 7)
    gather = np.sin(a * 11 + b * 3) * .12 * b
    R = prof * (1 + .12 * f + gather)
    G = np.stack([np.cos(a) * R * 1.15, b * .36 + .02 * f, np.sin(a) * R * .85], -1)
    m.m('cloth', '#d8a0a8'); m.sheet(G, lambda p: p * np.array([1, 0, 1]), c=m.tint * np.clip(.85 + .25 * f + gather, .5, 1.2)[..., None], both=True)
    # a loose tail hanging off one side
    u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 9))
    T = np.stack([.17 + .1 * np.sin(v * 2) + .02 * np.sin(u * 8), .25 - v * .25, u * (.14 - .08 * v)], -1)
    m.m('cloth', '#c8909a'); m.sheet(T, (1, 0, 0), both=True)


@prop
def n_bedding(m):
    """Rumpled bedding on a stripped-to-be bed, long axis Z."""
    cloth_over(m, -.72, -.5, .75, 1.05, .56, '#d8a0a8', 'cloth', 4, .07, (16, 20), drop=.3, edge=.15)
    cloth_over(m, -.5, .2, .6, .95, .63, '#a89aa8', 'fleece', 6, .06, (12, 12), drop=.15, edge=.15)


@prop
def n_mess(m):
    """What is left on the floor after the sheets give way."""
    cloth_over(m, -.8, -.5, .8, .6, .08, '#c898a0', 'cloth', 11, .08, (16, 12), drop=.08, edge=.2)
    r = random.Random(3); m.m('matte', '#4a3018')
    for i in range(16):
        x, z, d = r.uniform(-1, 1), r.uniform(-.8, .8), r.uniform(.03, .12)
        m.face([(x + d * r.uniform(.6, 1.3) * math.cos(a), .012, z + d * r.uniform(.6, 1.3) * math.sin(a)) for a in np.linspace(0, 2 * PI, 9)[:-1]], (0, 1, 0))


# ---- the great outdoors
def _wool(m, c, rx, ry, rz, seed, n=18, k=.12):
    a, b = np.meshgrid(np.linspace(0, 2 * PI, n + 1), np.linspace(-PI / 2, PI / 2, n // 2 + 2))
    X, Y, Z = np.cos(b) * np.cos(a), np.sin(b), np.cos(b) * np.sin(a)
    f = fbm(X * 3 + Y * 2 + seed, Z * 3 - Y * 2, 1., 3, seed) - .5; g = fbm(X * 9 + seed, Z * 9 + Y * 7, 1., 2, seed + 1) - .5
    q = 1 + f * k * 2 + g * k
    G = np.stack([c[0] + X * rx * q, c[1] + Y * ry * q, c[2] + Z * rz * q], -1)
    m.m('fleece', '#b8ae98'); C = m.tint * np.clip(.75 + .3 * Y + f + g, .45, 1.2)[..., None]
    C = C * (1 - .35 * sstep(0, -.8, Y))[..., None] * np.where((Y < -.3)[..., None], [1, .9, .8], [1, 1, 1])
    m.sheet(G, lambda p: p - c, np.stack([a * .8, b * .8], -1), C)


@prop
def n_sheep(m):
    """A blackface ewe without her head, which turns separately (n_sheephead at 0, .62, .4)."""
    _wool(m, (0, .58, 0), .27, .25, .46, 3)
    _wool(m, (0, .62, .3), .19, .19, .2, 5, 12)
    _wool(m, (0, .55, -.46), .07, .14, .07, 7, 8)
    m.m('matte', '#a02a2a'); m.ball(.2, .7, -.1, .09, 8, sx=.9, sy=.6)  # the owner's mark
    for x in (-.13, .13):
        for z in (-.28, .26):
            m.m('matte', '#2a2624'); m.tube([(x, .45, z), (x, .22, z + .01), (x * 1.05, .03, z)], [.05, .032, .026], 6)
            m.m('matte', '#151515'); m.cyl(x * 1.05, 0, z + .01, .032, .04, 6)


@prop
def n_sheephead(m):
    """Her head, pivoting at the neck and looking along +Z."""
    m.m('matte', '#26221f'); m.tube([(0, 0, -.08), (0, .04, .06), (0, .06, .16), (0, .02, .27), (0, -.01, .33)], [.1, .1, .085, .055, .035], 10, caps=True)
    m.m('matte', '#c8c0b0'); m.ball(0, .0, .325, .03, 8, sy=.8)
    for s in (-1, 1):
        m.m('matte', '#26221f')
        with m.at(s * .1, .1, .12, rz=s * -.4): m.ball(s * .04, 0, 0, .05, 6, sy=.3, sz=.6)
        m.m('shine', '#c8a040'); m.ball(s * .07, .1, .19, .014, 6)
        m.m('matte', '#8a7a60'); m.tube([(s * .05, .13, .12), (s * .12, .17, .08), (s * .17, .1, .03), (s * .16, .02, .08), (s * .19, .03, .15)], [.03, .028, .022, .015, .006], 6)
    _wool(m, (0, .15, .08), .08, .05, .08, 9, 8)


def _pack(m, c, c2):
    """A serious walker's rucksack. Origin at the middle of the back panel; it bulges toward -Z."""
    m.m('cloth', c); heapof(m, 0, 0, -.14, .36, .62, .28, seed=2, sq=.5)
    m.m('cloth', c2); heapof(m, 0, .3, -.14, .34, .16, .3, seed=3, sq=.6)
    heapof(m, 0, -.08, -.29, .24, .3, .1, seed=4, sq=.6)
    for s in (-1, 1): m.m('cloth', c2); heapof(m, s * .19, -.12, -.14, .08, .24, .16, seed=5)
    m.m('matte', '#3a6a4a' if c2 != '#2a6a4a' else '#c8a020'); m.rod((-.24, -.36, -.14), (.24, -.36, -.14), .075, 10)
    m.m('matte', '#1a1a1a')
    for s in (-1, 1):
        m.box(s * .1 - .015, -.45, -.225, s * .1 + .015, -.28, -.06, bev=-1)
        m.tube([(s * .1, .2, -.02), (s * .11, .27, .1), (s * .12, .22, .2), (s * .13, .05, .25), (s * .15, -.15, .2), (s * .16, -.22, .02)], .016, 5)


@held
def n_pack(m): _pack(m, '#b02a24', '#2a2e3a')


@held
def n_pack2(m): _pack(m, '#2a5aa0', '#2a6a4a')


@held
def n_pole(m):
    m.m('metal', '#8a8c90'); m.cyl(0, -.9, 0, .008, .9, 5, .01); m.m('rubber', '#1a1a1a'); m.cyl(0, -.05, 0, .018, .14, 6); m.cyl(0, -.82, 0, .03, .01, 6)
