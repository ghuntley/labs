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


def _creases(x, z, seed, n=9, span=1.0, amp=.02, w=.035):
    """Long, soft creases pulled across a sheet."""
    r = np.random.default_rng(seed); out = np.zeros_like(x)
    for i in range(n):
        cx, cz, a, L = r.uniform(-span, span), r.uniform(-span, span), r.uniform(0, PI), r.uniform(.25, .7)
        ca, sa = math.cos(a), math.sin(a); dx, dz = x - cx, z - cz
        al, ac = dx * ca + dz * sa, -dx * sa + dz * ca + .05 * np.sin((dx * ca + dz * sa) * 5 + i)
        ww = w * r.uniform(.7, 1.5)
        out = out + amp * r.uniform(.5, 1.3) * np.exp(-(ac / ww) ** 2) * np.exp(-(al / L) ** 2)
    return out


def _draped(m, U, V, hw, z1, top, lift, r=.06, hang=1.0):
    """Lay a flat cloth (U across, V along) over a mattress of half width hw ending at z1, so that it falls over the edges."""
    def fall(d, k):
        d = np.maximum(d, 0); a = np.minimum(d / r, PI / 2)
        return r * np.sin(a) + np.maximum(d - r * PI / 2, 0) * .08 * k, r * (1 - np.cos(a)) + np.maximum(d - r * PI / 2, 0)
    ex, ez = np.abs(U) - (hw - r), V - (z1 - r)
    ox, dx = fall(ex, hang); oz, dz = fall(ez, hang)
    drop = np.maximum(dx, dz) + .3 * np.minimum(dx, dz)
    wave = (.018 * np.sin(V * 16 + U * 3) + .012 * np.sin(U * 19 + V * 2)) * sstep(0, .2, drop)
    X = np.sign(U) * (np.minimum(np.abs(U), hw - r) + ox + wave * (ex > 0))
    Z = np.minimum(V, z1 - r) + oz + wave * (ez > 0)
    flat_ = 1 - sstep(-.02, .12, np.maximum(ex, ez))
    return np.stack([X, top + lift * flat_ - drop, Z], -1), drop


@prop
def n_bedding(m):
    """Slept-in bedding on a double bed, long axis Z: a creased sheet and a duvet kicked back toward the foot."""
    hw, z1, top = .70, 1.03, .515
    U, V = np.meshgrid(np.linspace(-.95, .95, 61), np.linspace(-.62, 1.25, 61))
    c = _creases(U, V, 4, 40, 1.0, .022, .028) + .008 * np.sin(U * 7 + V * 5)
    G, drop = _draped(m, U, V, hw, z1, top, c + .006)
    m.m('cloth', '#dcaeb4'); base = m.tint.copy()
    stain_ = np.exp(-(((U - .05) / .22) ** 2 + ((V + .05) / .25) ** 2)) * (.6 + .4 * np.sin(U * 23 + V * 17))
    C = base * np.clip(.78 + 12 * c - .3 * drop, .65, 1.2)[..., None]
    C = C * (1 - .45 * stain_[..., None] * np.array([.5, .8, 1.3]))
    m.sheet(G, (0, 1, 0), c=C, both=True)
    # the duvet, pushed down the bed on a slant with its top edge rolled back
    u, v = np.meshgrid(np.linspace(-1.02, 1.0, 65), np.linspace(0, 1, 49))
    edge = .42 + .16 * u + .06 * np.sin(u * 5)
    V2 = edge + v * (1.32 - edge)
    U2 = u + .04 * np.sin(v * 6)
    roll = .08 * np.exp(-((v - .1) / .08) ** 2) * (.7 + .3 * np.sin(u * 4 + 1))
    folds = .035 * (np.sin(V2 * 17 + 3 * np.sin(U2 * 3)) * .5 + .5) ** 3 * (1 - v * .5) + _creases(U2, V2, 9, 24, 1.1, .03, .03)
    puff = .035 * sstep(0, .06, v)
    lift = puff + roll + folds
    G2, drop2 = _draped(m, U2, V2, hw + .03, z1 + .03, top + .012, lift, r=.09, hang=1.6)
    m.m('cloth', '#c8a8b8'); base = m.tint.copy()
    stripe = .9 + .1 * (np.sin(u * 22) > .3)
    C2 = base * (np.clip(.7 + 4.5 * (lift - .02), .62, 1.2) * stripe)[..., None]
    m.sheet(G2, (0, 1, 0), c=C2, both=True)


@prop
def n_mess(m):
    """What is left on the floor after the sheets give way."""
    u, v = np.meshgrid(np.linspace(-.8, .8, 41), np.linspace(-.55, .55, 31))
    q = 1 - .3 * (np.abs(u / .8) * np.abs(v / .55)) ** 1.5
    X = u * q * (1 + .15 * np.sin(v * 9)) + .06 * np.sin(v * 17); Z = v * q * (1 + .2 * np.sin(u * 6 + 1)) + .05 * np.sin(u * 15)
    e = sstep(0, .3, np.minimum(.8 - np.abs(u), .55 - np.abs(v)))
    c = (_creases(X, Z, 11, 30, .8, .06, .035) + .08 * np.exp(-((X - .1) ** 2 + Z ** 2) / .06)) * e
    m.m('cloth', '#c898a0'); base = m.tint.copy()
    dirt = sstep(.4, .55, fbm(X, Z, 4., 3, 5))
    C = base * np.clip(.8 + 5 * c, .75, 1.15)[..., None] * (1 - .6 * dirt[..., None] * np.array([.7, .9, 1.2]))
    m.sheet(np.stack([X, .012 + c, Z], -1), (0, 1, 0), c=C, both=True)
    r = random.Random(3); m.m('matte', '#4a3018')
    for i in range(22):
        x, z, d = r.uniform(-1, 1), r.uniform(-.8, .8), r.uniform(.02, .09)
        a0, st = r.uniform(0, PI), r.uniform(1, 2.4)
        pts = []
        for a in np.linspace(0, 2 * PI, 13)[:-1]:
            q = d * r.uniform(.5, 1.3); px, pz = q * st * math.cos(a), q * math.sin(a)
            pts.append((x + px * math.cos(a0) - pz * math.sin(a0), .01, z + px * math.sin(a0) + pz * math.cos(a0)))
        m.face(pts, (0, 1, 0))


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


# ---- a full-time business
import shapes as SH


def _bag(m, w, h, d, c, c2=None, text=None, seed=1, frost=0.):
    """A pillow pack lying flat."""
    u, v = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(-1, 1, 15))
    puff = (np.clip(1 - u ** 4, 0, 1) * np.clip(1 - np.abs(v) ** 3, 0, 1)) ** .6
    f = rumple(u * .3, v * .3, seed) * puff
    m.m('plastic', c); base = m.tint.copy(); C = base * np.clip(1 + .15 * f, .7, 1.2)[..., None]
    if c2: C = np.where(((np.abs(v) < .45) & (np.abs(u) < .8))[..., None], col(c2) * (1 + .15 * f)[..., None], C)
    if frost: C = C + (col('#e8f0f4') - C) * (frost * sstep(.45, .7, fbm(u * 3 + seed, v * 3, 1., 2, seed)))[..., None]
    for s in (1, -1):
        G = np.stack([u * w / 2 * (1 - .06 * (1 - v ** 2)), h / 2 * .9 + s * (h / 2 * puff + .006 * f) * (1 if s > 0 else .9), v * d / 2], -1)
        m.sheet(G, (0, s, 0), c=C)
    m.m('plastic', c); m.cbox(0, h * .45 - .002, d / 2, w, .004, .02, bev=-1); m.cbox(0, h * .45 - .002, -d / 2, w, .004, .02, bev=-1)
    if text:
        with m.at(0, h * .95 + .004, 0, rx=-PI / 2): m.m('matte', '#f4f4f0'); letters(m, text, 0, -.015, .03, 0)


@held
def n_salmon(m):
    """Smoked salmon on a gold card."""
    m.m('gold', '#c8a048'); m.cbox(0, 0, 0, .16, .006, .22, bev=-1)
    m.m('wax', '#e87a50'); SH.soft(m, 0, .01, .02, .12, .012, .15, .6, (14, 6), wob=.05)
    m.m('wax', '#f4b090')
    for i in range(5): m.cbox(0, .0155, -.03 + i * .025, .09, .001, .004, bev=-1)
    m.m('matte', '#1a2a4a'); m.cbox(0, .006, -.075, .15, .004, .05, bev=-1)
    with m.at(0, .0105, -.075, rx=-PI / 2): m.m('matte', '#e8c860'); letters(m, 'SALMON', 0, -.008, .016, 0)


@held
def n_razors(m):
    """A blister card of razor blades."""
    m.m('matte', '#1a4a9a'); m.cbox(0, 0, 0, .11, .004, .17, bev=-1)
    m.m('matte', '#f0f0f0'); ground(m, -.05, -.08, .05, -.045, .0045)
    with m.at(0, .005, -.062, rx=-PI / 2): m.m('matte', '#1a4a9a'); letters(m, 'RAZOR', 0, -.008, .016, 0)
    for i in range(4):
        m.m('plastic', '#d8d8d8'); rc(m, 0, .004, -.025 + i * .026, .07, .014, .02, .004)
        m.m('chrome', '#c0c0c0'); m.cbox(0, .018, -.025 + i * .026, .05, .002, .008, bev=-1)


@held
def n_cheese(m):
    """A ball of waxed cheese in a red net."""
    m.m('wax', '#b81c18'); m.ball(0, .075, 0, .08, 18, sy=.92)
    m.m('matte', '#e8d8b0')
    for i in range(8):
        a = i * PI / 8
        m.tube([(.0815 * math.cos(t) * math.cos(a), .075 + .075 * math.sin(t), .0815 * math.cos(t) * math.sin(a)) for t in np.linspace(0, 2 * PI, 21)], .0025, 3)
    for y in (-.04, 0, .04): hoop(m, 0, .075 + y, 0, .0815 * math.sqrt(1 - (y / .075) ** 2), .0025, 18, 3)
    m.rod((0, .148, 0), (0, .19, 0), .006, 5)
    m.m('matte', '#e8c040'); m.cyl(0, .146, 0, .03, .004, 12)


@held
def n_birds(m):
    """A hardback on Scottish birds."""
    m.m('gloss', '#2a5a6a'); rc(m, 0, 0, 0, .19, .04, .25, .004)
    m.m('matte', '#ece6d4'); m.cbox(.004, .004, 0, .186, .032, .24, bev=-1)
    with m.at(0, .0405, 0, rx=-PI / 2):
        m.m('matte', '#f0e8d0'); letters(m, 'BIRDS', 0, .06, .032, 0); letters(m, 'OF SCOTLAND', 0, .035, .014, 0)
        m.m('matte', '#1a1a1a'); m.face([(.04 * math.cos(a), -.04 + .05 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 15)[:-1]], (0, 0, 1))
        m.m('matte', '#f0f0f0'); disc(m, .005, -.045, .0005, .025, 12); disc(m, .01, .005, .0005, .016, 10)
        m.m('matte', '#e86a10'); m.face([(.022, .012, .001), (.022, -.004, .001), (.05, .002, .001)], (0, 0, 1))


@held
def n_orange(m):
    m.m('wax', '#e87a10'); m.ball(0, .04, 0, .04, 12, sy=.95); m.m('matte', '#3a5a1a'); m.cyl(0, .077, 0, .006, .003, 6)


@held
def n_xmas(m):
    """A fat envelope marked for Christmas."""
    m.m('matte', '#c8a878'); SH.soft(m, 0, .012, 0, .23, .024, .12, .25, (16, 6))
    with m.at(0, .0245, 0, rx=-PI / 2):
        m.m('matte', '#1a2a7a'); letters(m, 'XMAS', 0, -.015, .03, 0, jit=.1, seed=2)
    SH.toplabel(m, 'note20', .1, .012, 0, .1, .06, ry=.2)


@held
def n_socks(m):
    for i, c in enumerate(('#4a4a50', '#5a4a3a', '#2a3a5a')):
        m.m('knit', c); SH.soft(m, (i - 1) * .07, .035, (i % 2) * .03, .08, .07, .1, .8, (12, 8), wob=.08, seed=i)


@held
def n_tenner(m):
    """A ten pound note, folded and crumpled, lying along X."""
    u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 11))
    f = rumple(u * .8, v * .5, 5, 2.)
    crease = .012 * np.abs(u - .5) * 2 + .006 * np.abs(v - .5) * 2
    G = np.stack([(u - .5) * .13, .006 + .005 * f + crease, (.5 - v) * .066], -1)
    with m.use('labels', .6): m.sheet(G, (0, 1, 0), SH.luv('note10', u, v), both=True)


@held
def n_crowbar(m):
    """A crowbar along Y, hooked at the top. Origin a third of the way up."""
    m.m('metal', '#8a1c18'); m.rod((0, -.25, 0), (0, .4, 0), .011, 8)
    m.m('metal', '#6a6a70')
    m.tube([(0, .4, 0), (0, .45, .01), (0, .48, .05), (0, .46, .09), (0, .42, .1)], [.011, .011, .011, .009, .005], 8, caps=True)
    m.tube([(0, -.25, 0), (0, -.3, -.01), (0, -.33, -.03)], [.011, .01, .005], 8, caps=True)


@held
def n_peas(m): _bag(m, .2, .07, .26, '#2a7a3a', '#e8c020', 'PEAS', 3, .6)


JL, JH, JD = .13, .15, .1     # half length, height, half depth of the joint
TIES = (-.62, -.2, .2, .62)


def _rib(t, a, grow=1.):
    """A point on the surface of a fore rib: t along its length (-1..1), a round its girth (0 at +Z, PI/2 on top)."""
    t, a = np.asarray(t, float), np.asarray(a, float)
    q = lambda v, e: np.sign(v) * np.abs(v) ** e
    cz, sy = q(np.cos(a), .75), q(np.sin(a), .8)
    # fuller at one end, the shoulder of fat sloping down toward +Z, pinched where the twine bites
    k = (1 + .08 * t) * (1 - .16 * sstep(.75, 1., np.abs(t)))
    for tie in TIES: k = k - .07 * np.exp(-((t - tie) / .07) ** 2)
    k = k * (1 + .05 * np.sin(a * 3 + t * 4) + .03 * np.sin(a * 7 - t * 9)) * grow
    z = cz * JD * k; y = JH * .5 + sy * JH * .5 * k
    y = y - .03 * sstep(-.2, 1., cz) * sstep(-.3, .8, sy)
    y = np.maximum(y, .012 + .004 * np.sin(t * 5))
    return np.stack(np.broadcast_arrays(t * JL, y, z), -1)


def _beef(u, v, cap, seed=2):
    """Frozen beef: dark muscle, seams of fat, a bloom of frost."""
    meat, deep, fat, ice = col('#8a1e24'), col('#4e0e16'), col('#c8ae96'), col('#c8d4dc')
    n = fbm(u * 9 + seed, v * 9, 1., 3, seed); g = fbm(u * 30, v * 14, 1., 2, seed + 3)
    C = deep + (meat - deep) * sstep(.35, .65, n)[..., None]
    seam = 1 - sstep(.0, .035, np.abs(fbm(u * 6 + 3, v * 6, 1., 2, seed + 7) - .5))
    C = C + (fat - C) * np.clip(np.maximum(cap, seam * .7 + sstep(.64, .72, g) * .3), 0, 1)[..., None]
    fr = .04 + .3 * sstep(.55, .75, fbm(u * 12 + 5, v * 12, 1., 3, seed + 11)) + .15 * sstep(.62, .75, g)
    return C + (ice - C) * np.clip(fr, 0, .8)[..., None]


def _cut(m, t, out, hollow=0., jag=0., seed=2):
    """The cut face across the joint at t, facing `out` along X."""
    a, r = np.meshgrid(np.linspace(0, 2 * PI, 49), np.linspace(0, 1, 14))
    edge = _rib(np.full_like(a, t), a); c = np.array([t * JL, JH * .45, 0])
    G = c + (edge - c) * r[..., None]
    G[..., 0] += out * (.006 * (1 - r) - hollow * (1 - sstep(.35, .6, r))) + jag * (fbm(G[..., 1] * 40, G[..., 2] * 40, 1., 2, seed) - .5) * (1 - r)
    cap = sstep(.86, .9, r + .06 * (fbm(a * 2, r, 1., 2, seed) - .5)) * sstep(-.3, .3, np.sin(a))
    C = _beef(G[..., 2] * 1.6 + t, G[..., 1] * 1.6, cap, seed + 1)
    if hollow: C = C * (.25 + .75 * sstep(.4, .62, r))[..., None]
    m.m('wax', '#ffffff'); m.sheet(G, (out, 0, 0), c=C)


def _joint(m, t0=-1., t1=1., seed=2, hollow=0.):
    """A frozen fore rib of beef on the bone, lying along X, or the part between t0 and t1."""
    a, t = np.meshgrid(np.linspace(0, 2 * PI, 49), np.linspace(t0, t1, max(8, int(22 * (t1 - t0)))))
    G = _rib(t, a)
    cap = sstep(.72, .85, np.sin(a) + .7 * (fbm(t * 4, a * 3, 1., 2, seed) - .5)) * .9
    m.m('wax', '#ffffff'); m.sheet(G, lambda c: c * [0, 1, 1] - [0, JH * .45, 0], c=_beef(t * JL, a * .1, cap, seed))
    for e, o in ((t0, -1), (t1, 1)):
        cut = abs(e) < .99; _cut(m, e, o, hollow if cut else 0, .03 if cut else 0, seed + (3 if cut else 0))
    # butcher's twine
    m.m('matte', '#d8ccb0')
    for tie in TIES:
        if t0 < tie < t1:
            aa = np.linspace(0, 2 * PI, 33); m.tube(_rib(np.full_like(aa, tie), aa, 1.02), .0028, 4)
            p = _rib(tie, .9, 1.03); m.ball(*p, .006, 6); m.tube([p, p + [.012, -.01, .012], p + [.016, -.03, .016]], .0022, 3)
    # the ribs, scraped clean where they stand proud
    for k in (-.8, -.4, 0, .4, .8):
        if not t0 < k < t1: continue
        x = k * JL; P = spline([(x, .02, .0), (x, .025, -JD * .8), (x, .09, -JD * 1.08), (x, .15, -JD * 1.04), (x, .185, -JD * .95)], 4)
        m.m('wax', '#c0b098'); SH.sweep(m, P, SH.oval(.016, .03, 8), up=(1, 0, 0), scale=np.linspace(1.1, .85, len(P)))
        m.m('matte', '#a87870'); m.ball(*P[-1], .008, 6, sy=.4)


def _frost(m, n, seed=4, t0=-.9, t1=.9):
    r = random.Random(seed); m.m('shine', '#c8dce8')
    for i in range(n):
        p = _rib(r.uniform(t0, t1), r.uniform(.2, 2.6), 1.0)
        with m.at(*p, ry=r.uniform(0, 6), rx=r.uniform(-.6, .6)): m.cyl(0, -.002, 0, r.uniform(.003, .006), r.uniform(.003, .006), 4, .001)


@held
def n_joint(m):
    """A frozen joint of beef, one end still stuffed in a sock and the torn carrier bag under it."""
    _joint(m); _frost(m, 14)
    # the sock, peeled half off
    a, t = np.meshgrid(np.linspace(0, 2 * PI, 33), np.linspace(.5, 1.0, 10))
    G = _rib(t, a, 1.1); G[..., 1] = np.maximum(G[..., 1], .004)
    m.m('knit', '#4a5a78'); base = m.tint.copy(); rib_ = (.85 + .15 * np.sin(a * 16))[..., None]
    C = np.where(((t > .62) & (t < .7) | (t > .76) & (t < .82))[..., None], tintfor('knit', '#b8a890') * rib_, base * rib_)
    m.sheet(G, lambda c: c * [0, 1, 1] - [0, JH * .45, 0], c=C)
    r = np.linspace(1, 0, 6)[:, None]; E = G[-1][None]; c = np.array([JL, JH * .45, 0])
    cap = c + (E - c) * r[..., None]; cap[..., 0] += .03 * (1 - r ** 2); m.sheet(cap, (1, 0, 0), c=base * np.ones(cap.shape))
    m.m('knit', '#3a4860'); aa = np.linspace(0, 2 * PI, 33); m.tube(_rib(np.full_like(aa, .5), aa, 1.12), .009, 6)
    # the carrier bag it came in, torn open underneath
    a, d = np.meshgrid(np.linspace(0, 2 * PI, 41), np.linspace(.3, 1, 9))
    e = 1 + .12 * np.sin(a * 5 + 1) + .08 * np.sin(a * 11)
    X, Z = np.cos(a) * d * e * .21 - .02, np.sin(a) * d * e * .16
    f = rumple(X * 3, Z * 3, 6, 1.4)
    lift = sstep(.6, 1., d) * (.02 + .025 * f + .03 * sstep(0, 1, -np.cos(a)))
    B = np.stack([X, .004 + .005 * np.abs(f) + np.maximum(lift, 0), Z], -1)
    m.m('plastic', '#b8c4cc'); m.sheet(B, (0, 1, 0), c=m.tint * np.clip(.75 + .35 * f, .4, 1.1)[..., None], both=True)
    m.m('plastic', '#a83a2a'); m.tube([(-.2, .05, -.05), (-.25, .012, -.04), (-.26, .008, .03), (-.2, .05, .05)], .005, 4)


def _jewels(m, n=1., seed=5, spread=.12):
    r = random.Random(seed)
    # a rope of pearls
    m.m('ceramic', '#f0ece0')
    for i in range(int(46 * n)):
        a = i * .32; d = spread * (.5 + .45 * math.sin(i * .11))
        m.ball(math.cos(a) * d, .007 + (i % 5) * .002, math.sin(a) * d * .8, .0065, 6)
    # gold chains
    m.m('gold', '#e0b040')
    for k in range(2):
        P = [(math.cos(i * .4 + k * 2) * spread * (.7 + .3 * math.sin(i * .5 + k)), .006 + .004 * math.sin(i), math.sin(i * .37 + k) * spread * .7) for i in range(24)]
        m.tube(spline(P, 2), .0035, 4)
    for i in range(int(7 * n)):
        a, d = r.uniform(0, 6.3), r.uniform(0, spread)
        with m.at(math.cos(a) * d, .012, math.sin(a) * d, ry=r.uniform(0, 3), rx=r.uniform(.3, 1.4)):
            m.m('gold' if i % 3 else 'chrome', '#e8b848' if i % 3 else '#d0d0d8'); hoop(m, 0, 0, 0, .011, .0028, 12, 5)
            m.m('shine', ['#e8f0ff', '#c01830', '#18a060', '#2850d0'][i % 4]); m.ball(0, .0, .015, .006, 6)
    m.m('gold', '#e0b040'); m.cyl(spread * .3, 0, -spread * .2, .02, .008, 14); m.m('shine', '#a01030'); m.ball(spread * .3, .009, -spread * .2, .01, 8, sy=.5)


@prop
def n_jewels(m): _jewels(m)


@prop
def n_split(m):
    """The joint broken open, jewellery spilling out between the halves."""
    r = random.Random(8)
    for s in (-1, 1):
        with m.at(s * .09, .0, s * .015, ry=s * .55):
            with m.at(0, .02, 0, rz=-s * .18):
                _joint(m, 0, 1, hollow=.05) if s > 0 else _joint(m, -1, 0, hollow=.05)
                _frost(m, 10, 5 + s, *((.1, .9) if s > 0 else (-.9, -.1)))
                with m.at(-s * .005, .045, 0, sc=.7): _jewels(m, .5, 9 + s, .05)
    with m.at(sc=1.4): _jewels(m, 1.2, 5, .1)
    for i in range(18):
        a, d = r.uniform(0, 6.3), r.uniform(.16, .3); k = r.uniform(.006, .016)
        m.m('shine' if i % 3 else 'wax', '#c8dce8' if i % 3 else '#6a1e22')
        with m.at(math.cos(a) * d, 0, math.sin(a) * d * .8, ry=r.uniform(0, 6)): m.prism([(k, 0), (-k * .6, k * .7), (-k * .4, -k * .8)], 0, k * .6)


@held
def n_clock(m):
    """A brass carriage clock."""
    m.m('gold', '#c8a048'); rc(m, 0, 0, 0, .12, .015, .1, .004); rc(m, 0, .14, 0, .115, .015, .095, .004)
    for x in (-.05, .05):
        for z in (-.04, .04): m.cyl(x, .015, z, .006, .125, 6)
    m.tube([(-.04, .155, 0), (-.03, .19, 0), (.03, .19, 0), (.04, .155, 0)], .004, 5)
    m.cbox(0, .015, 0, .09, .125, .07, bev=-1)
    m.m('matte', '#f0ece0'); disc(m, 0, .08, .036, .036, 18)
    m.m('matte', '#111111')
    for i in range(12): a = i * PI / 6; disc(m, math.sin(a) * .03, .08 + math.cos(a) * .03, .037, .002, 4)
    m.rod((0, .08, .038), (.015, .09, .038), .0015, 3); m.rod((0, .08, .038), (-.005, .105, .038), .0015, 3)


@held
def n_stereo(m):
    """A car stereo torn from its dashboard, wires trailing behind."""
    m.m('metal', '#8a8c90'); m.cbox(0, .004, -.01, .175, .046, .14)
    m.m('plastic', '#1c1c1e'); rc(m, 0, 0, .07, .19, .056, .025, .005)
    m.m('plastic', '#050505'); flat(m, -.05, .036, .03, .046, .0832)
    m.m('glow', '#2a8a50'); flat(m, -.045, .014, .02, .03, .0832)
    m.m('plastic', '#6a6a70')
    for i in range(6): m.cbox(-.045 + i * .014, .004, .084, .01, .006, .004, bev=-1)
    m.m('chrome', '#b0b0b0')
    for x in (-.072, .062): m.rod((x, .028, .08), (x, .028, .098), .012, 12)
    r = random.Random(3)
    for i, c in enumerate(('#c02020', '#e0c020', '#202020', '#2050c0', '#e8e8e8', '#30a040')):
        m.m('plastic', c); x = -.04 + i * .016
        m.tube(spline([(x, .03, -.08), (x * 1.4, .03 + r.uniform(-.01, .02), -.13), (x * 2.2 + r.uniform(-.02, .02), .01, -.19 - r.uniform(0, .06))], 4), .0025, 4, caps=True)


@prop
def n_door(m):
    """A flat's front door, hinged at the origin and running along +X."""
    w, h = .95, 2.1
    m.m('paint', '#6a2a24'); m.box(0, 0, -.022, w, h, .022)
    for i in range(2):
        for a, b in ((.1, .42), (.52, .92)):
            x0 = .1 + i * .41
            for s in (-1, 1): m.box(x0, h * a, s * .022, x0 + .34, h * b, s * .034)
    m.m('gold', '#c0a050')
    for s in (-1, 1):
        m.ball(w - .08, 1.0, s * .06, .03, 10); m.cbox(w / 2, .95, s * .026, .26, .06, .01, bev=-1)
    m.m('wood', '#c8a878')
    for i in range(5): m.cbox(w + .005, .9 + i * .05, (i % 3 - 1) * .012, .03 + (i % 2) * .03, .02, .012, bev=-1)


def _quilted(m, path, rad, c, n=10, puff=.1, flat=.8):
    """A padded tube, as on a quilted jacket."""
    P = spline(path, 8); k = len(P); t = np.linspace(0, 1, k)
    q = np.abs(np.sin(t * PI * n)) ** .5
    R = np.interp(t, np.linspace(0, 1, len(rad)), rad) * (1 - puff + puff * q)
    T = nrm(np.gradient(P, axis=0)); S = nrm(np.cross(T, [0, 1, 0])); U = np.cross(S, T)
    a = np.linspace(0, 2 * PI, 15)[:-1]
    rings = [P[i] + (np.cos(a)[:, None] * S[i] + np.sin(a)[:, None] * U[i] * flat) * R[i] for i in range(k)]
    m.m('plastic', c); C = np.broadcast_to((m.tint * (.65 + .4 * q)[:, None])[:, None], (k, 14, 3))
    SH.skin(m, rings, caps=(True, True), c=C)


@held
def n_anorak(m):
    """A bulky red anorak dropped open, lining up. Collar toward -Z."""
    red, navy = '#b81a1a', '#26345e'
    u, v = np.meshgrid(np.linspace(-1, 1, 33), np.linspace(-1, 1, 41))
    f = rumple(u * .5, v * .6, 12, .7)
    half = .25 - .03 * sstep(-.5, -1, v) + .01 * v
    body = (np.clip(1 - np.abs(u) ** 6, 0, 1) * np.clip(1 - np.abs(v) ** 8, 0, 1)) ** .5
    quilt = np.abs(np.sin(v * PI * 4)) ** .5
    Y = .015 + body * (.05 + .025 * quilt) + .02 * f * body + .05 * np.exp(-((u + .5) ** 2 * 8 + (v - .3) ** 2 * 5))
    X = u * half; Z = v * .32
    m.m('plastic', red); m.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), c=m.tint * np.clip(.6 + .45 * quilt + .2 * f, .5, 1.2)[..., None], both=True)
    # one front folded back to show the lining
    i0 = 18; L = Y[:, i0:] + .012
    m.m('plastic', navy); m.sheet(np.stack([X[:, i0:] * .96, L + .01 * np.sin(v[:, i0:] * 9), Z[:, i0:] * .97], -1), (0, 1, 0), c=m.tint * np.clip(.8 + .3 * quilt[:, i0:], .6, 1.2)[..., None])
    m.m('metal', '#8a8a8a')
    for i in (15, i0): m.tube([(float(X[j, i]), float(Y[j, i]) + .008, float(Z[j, i])) for j in range(4, 37)], .0025, 4)
    m.m('matte', '#e8e4d8'); j = 6; ground(m, -.04, float(Z[j, 16]), .04, float(Z[j, 16]) + .03, float(Y[j, 16]) + .02)
    _quilted(m, [(.2, .05, -.22), (.33, .05, -.12), (.38, .045, .08), (.34, .04, .26)], [.065, .06, .055, .042], red, 6)
    _quilted(m, [(-.2, .05, -.22), (-.33, .05, -.1), (-.3, .09, .06), (-.14, .12, .14)], [.065, .06, .055, .042], red, 6)
    m.m('knit', '#7a1010')
    m.tube([(.345, .04, .25), (.335, .04, .3)], .036, 10, caps=True); m.tube([(-.15, .12, .135), (-.1, .12, .16)], .036, 10, caps=True)
    # hood
    m.m('plastic', red); SH.soft(m, 0, .06, -.38, .3, .12, .2, .8, (18, 10), wob=.06, seed=3)
    m.m('plastic', navy); SH.soft(m, 0, .1, -.37, .22, .06, .14, .9, (14, 8))
    m.m('matte', '#e8e8e8')


@held
def n_passport(m):
    """An open passport. The pages (painted in the scene) lie at y=.012, 0.25 x 0.088 overall."""
    m.m('leather', '#16244a'); rc(m, 0, 0, 0, .26, .005, .094, .002)
    m.m('matte', '#d8e0dc'); m.cbox(0, .005, 0, .252, .006, .088, bev=-1)


@held
def n_specs(m):
    """Wire-rimmed spectacles."""
    m.m('gold', '#b8a070')
    for s in (-1, 1):
        hoop(m, s * .032, .025, 0, .024, .0025, 16, 4, 'z'); m.rod((s * .056, .032, 0), (s * .07, .03, -.12), .0022, 4)
    m.rod((-.01, .03, 0), (.01, .03, 0), .0025, 4)


@held
def n_camera(m):
    m.m('plastic', '#1c1c1e'); rc(m, 0, 0, 0, .13, .075, .045, .008)
    m.rod((.01, .036, .02), (.01, .036, .05), .024, 14); m.m('shine', '#101820'); disc(m, .01, .036, .051, .018, 14)
    m.m('chrome', '#c0c0c0'); flat(m, -.055, .052, -.025, .066, .0232); m.cyl(-.04, .075, 0, .008, .006, 8)


@held
def n_tin(m):
    """A charity collection tin."""
    m.m('plastic', '#e8c020'); m.cyl(0, 0, 0, .055, .16, 18)
    m.m('plastic', '#c02020'); m.cyl(0, .16, 0, .058, .015, 18); m.cyl(0, .04, 0, .056, .08, 18, caps=False)
    m.m('matte', '#111111'); m.cbox(0, .175, 0, .04, .002, .006, bev=-1)
    m.m('matte', '#ffffff'); letters(m, 'GIVE', 0, .07, .02, .057)
    m.m('plastic', '#c02020'); m.tube([(-.055, .15, 0), (-.04, .22, 0), (.04, .22, 0), (.055, .15, 0)], .005, 4)


@held
def n_meter(m):
    """A coin gas meter with its cash box forced."""
    m.m('paint', '#8a8c88'); rc(m, 0, 0, 0, .22, .26, .16, .015)
    m.m('matte', '#e8e4d8'); flat(m, -.07, .17, .07, .22, .082)
    m.m('matte', '#111111')
    for i in range(5): flat(m, -.06 + i * .025, .185, -.045 + i * .025, .205, .083)
    m.m('metal', '#55585a'); m.cbox(0, .03, .09, .14, .1, .03)
    with m.at(-.07, .03, .105, ry=-1.1): m.m('metal', '#6a6c70'); m.box(0, 0, 0, .14, .1, .008)
    m.m('matte', '#0a0a0a'); flat(m, -.06, .04, .06, .12, .106)
    m.m('gold', '#b09050')
    for x in (-.07, .07): m.cyl(x, .26, 0, .015, .05, 8)


@held
def n_raffle(m):
    """A book of raffle tickets."""
    for i, c in enumerate(('#e88aa0', '#8ac0e8', '#e8d070', '#a0d090')):
        with m.at(ry=i * .12): m.m('matte', c); m.cbox(0, i * .006, 0, .16, .005, .07, bev=-1)
    with m.at(0, .024, 0, ry=.36, rx=-PI / 2): m.m('matte', '#222222'); letters(m, 'RAFFLE', 0, -.01, .02, 0)


@held
def n_hifi(m): hifi(m)


@held
def n_micro(m):
    """A microwave oven."""
    m.m('gloss', '#e4e0d4'); rc(m, 0, .01, 0, .48, .28, .34, .012)
    m.m('window', '#1a1c1e'); flat(m, -.21, .05, .1, .25, .172)
    m.m('plastic', '#3a3a3c'); flat(m, .13, .04, .22, .26, .172)
    m.m('glow', '#30a060'); flat(m, .145, .21, .205, .24, .173)
    m.m('plastic', '#c8c4b8'); m.cbox(.1, .08, .18, .015, .14, .02, bev=-1)


@prop
def n_hoard(m):
    """A week's takings heaped against a wall (the wall is at -Z)."""
    r = random.Random(21)
    def put(fn, x, y, z, ry=0, **k):
        with m.at(x, y, z, ry=ry, **k): fn()
    put(lambda: tv(m, .62, None, ('wood', '#5a3a24')), -.7, 0, 0, .1)
    put(lambda: tv(m, .5, None, ('matte', '#2a2a2c')), -.72, .5, .02, -.15)
    put(lambda: n_micro(m), .1, 0, .05, -.1)
    for i in range(3): put(lambda: vcr(m), .1 + r.uniform(-.03, .03), .29 + i * .09, .05, r.uniform(-.2, .2))
    put(lambda: hifi(m), .7, 0, 0, -.2)
    put(lambda: speaker(m, .7), 1.15, 0, -.05, -.3)
    put(lambda: ghetto(m, '#8a8c90'), .72, .49, 0, .2)
    put(lambda: ghetto(m), -.1, 0, .5, .4)
    put(lambda: tv(m, .4, None, ('matte', '#8a2a20')), .55, 0, .5, -.5)
    put(lambda: n_meter(m), -1.3, 0, .2, .5)
    put(lambda: n_tin(m), .1, .56, .05, .3)
    put(lambda: n_clock(m), -1.2, 0, .55, .4)
    for i in range(9): vhs(m, -.6 + r.uniform(-.3, .3), (i // 5) * .027, .55 + r.uniform(-.1, .1), r.uniform(0, 3), r.choice(['#1a1a1a', '#8a1a1a', '#1a3a7a']))
    # a vacuum cleaner and a kettle
    m.m('gloss', '#c84a20'); SH.soft(m, 1.2, .16, .5, .4, .32, .3, .7, (14, 8))
    m.m('rubber', '#2a2a2a'); m.tube(spline([(1.0, .2, .5), (.85, .05, .7), (1.1, .03, .85), (1.4, .03, .75)], 5), .02, 6)
    put(lambda: kettle(m, '#c8c0b0'), 1.15, .7, -.05, .5)


@prop
def n_bench(m):
    """A long pub bench with a padded back, seats at 0.46. Runs along X."""
    L = 3.6
    m.m('wood', '#4a2a18'); m.cbox(0, 0, -.02, L, .36, .5); m.cbox(0, .36, -.25, L, .75, .06)
    m.m('vinyl', '#5a2e1c'); rc(m, 0, .36, .02, L, .11, .5, .04, 2); rc(m, 0, .5, -.2, L, .55, .1, .04, 2)
    m.m('vinyl', '#3a1c10')
    for i in range(12):
        for j in range(2): m.ball(-L / 2 + .15 + i * .3 + j * .15 * (i < 11), .68 + j * .2, -.148, .012, 6)
    m.m('wood', '#4a2a18'); m.cbox(0, 1.1, -.25, L + .04, .05, .1)
    for s in (-1, 1): m.cbox(s * L / 2, 0, 0, .06, .7, .56)


@prop
def n_longtable(m):
    """A long pub table laid with five pints."""
    table(m, 3.2, .6, .74, ('wood', '#5a3420'), ('metal', '#1a1a1a'))
    for i in range(5):
        x = -1.3 + i * .65
        pint(m, x + .1, .74, -.08, [.9, .6, 1, .7, .4][i], ['#b86a14', '#2a1208', '#c89020', '#b86a14', '#2a1208'][i])
        m.m('matte', '#c8b890'); m.cbox(x + .1, .74, -.08, .1, .002, .1, bev=-1)
    ashtray(m, -.3, .74, .12); ashtray(m, .95, .74, .1); cigs(m, .3, .74, .15, .4); crisps(m, -1.0, .74, .15, '#2a5a9a')
    pint(m, .6, .74, .15, 0); pint(m, -.65, .74, .16, 0)


@held
def n_dash(m):
    """The inside of a hatchback for close work: dashboard facing +Z, the stereo slot centred at (0, .78, 0)."""
    dark, mid = '#2c2c30', '#45454a'
    m.m('plastic', mid)
    # fascia around the slot
    m.box(-.75, .55, -.3, -.1, .95, 0); m.box(.1, .55, -.3, .75, .95, 0); m.box(-.1, .55, -.3, .1, .75, 0); m.box(-.1, .81, -.3, .1, .95, 0)
    rc(m, 0, .93, -.2, 1.6, .08, .5, .03, 2)
    m.m('matte', '#050505'); flat(m, -.1, .75, .1, .81, -.2)
    m.m('plastic', '#202024'); m.box(-.16, .3, -.2, .16, .56, .04)
    m.m('plastic', '#26262a'); m.box(-.15, .6, 0, -.1, .93, .008); m.box(.1, .6, 0, .15, .93, .008); m.box(-.1, .6, 0, .1, .75, .008); m.box(-.1, .81, 0, .1, .93, .008)
    for i in range(3): m.m('plastic', '#3a3a40'); m.rod((-.09 + i * .09, .65, .008), (-.09 + i * .09, .65, .03), .025, 14)
    m.m('matte', '#c03020'); flat(m, .085, .655, .095, .672, .031); m.m('matte', '#3060c0'); flat(m, .085, .628, .095, .643, .031)
    for x in (-.07, .07):
        m.m('plastic', '#101012'); flat(m, x - .055, .84, x + .055, .91, .01); m.m('plastic', '#3a3a40')
        for j in range(5): m.cbox(x, .848 + j * .013, .013, .1, .005, .01, bev=-1)
    m.m('glow', '#a01008'); m.extrude([(-.012, .7), (.012, .7), (0, .722)], .008, .014)
    # binnacle and wheel on the driver's side (-X when facing the dash is the car's right)
    m.m('plastic', dark); rc(m, .4, .9, -.1, .42, .16, .3, .05, 2)
    m.m('matte', '#080808'); flat(m, .22, .8, .58, 1.0, .052)
    for x in (.32, .48):
        m.m('matte', '#18181a'); disc(m, x, .9, .054, .065, 20); m.m('glow', '#a06020')
        for i in range(9):
            a = -2.2 + i * .55; disc(m, x + math.sin(a) * .055, .9 + math.cos(a) * .055, .056, .004, 4)
        m.rod((x, .9, .058), (x - .04, .87, .058), .003, 3)
    with m.at(.4, .86, .28, rx=-.4):
        m.m('rubber', '#151517'); hoop(m, 0, 0, 0, .18, .017, 28, 8, 'z'); rc(m, 0, -.05, 0, .13, .1, .05, .02)
        m.cbox(0, -.015, 0, .34, .03, .02, bev=-1); m.cbox(0, -.17, 0, .04, .13, .02, bev=-1); m.rod((0, 0, 0), (0, 0, -.3), .035, 10)
    # glovebox, gearstick, console
    m.m('plastic', dark); m.box(-.65, .62, 0, -.25, .82, .012); m.m('chrome', '#888888'); m.cbox(-.45, .79, .015, .06, .015, .01, bev=-1)
    m.m('plastic', dark); m.box(-.12, .1, 0, .12, .32, .8); m.m('rubber', '#151517'); m.rod((0, .32, .35), (0, .5, .32), .012, 8); m.ball(0, .52, .315, .03, 10)
    for i in range(3):
        with m.at(-.02 + i * .01, .32 + i * .017, .6, ry=i * .3): m.m('plastic', ['#8a2a2a', '#2a4a8a', '#c8c8c0'][i]); m.cbox(0, 0, 0, .1, .016, .065, bev=-1)
    # shell of the cabin
    m.m('tweed', '#3a3a40'); ground(m, -.8, -.4, .8, 1.6, .1)
    m.m('cloth', '#6a6660'); m.quad((-.8, 1.42, -.1), (.8, 1.42, -.1), (.8, 1.42, 1.6), (-.8, 1.42, 1.6), sub=0)
    for k in (-1, 1):
        with m.at(k * .8, 0, .6, ry=-k * PI / 2):
            m.m('plastic', mid); flat(m, -1.0, .1, 1.0, .98, 0); m.cbox(0, .6, .04, .6, .06, .08)
            m.m('glow', '#2a2030'); flat(m, -1.0, .98, 1.0, 1.42, -.01)
        m.m('plastic', dark); m.beam((k * .78, .98, -.4), (k * .7, 1.42, -.05), .07)
        with m.at(k * .4, 0, .85):
            m.m('moquette', (.6, .6, .7)); rc(m, 0, .25, 0, .5, .16, .5, .05, 2); rc(m, 0, .35, .28, .5, .7, .14, .05, 2)
    m.m('glow', '#1c2030'); m.quad((-.8, .98, -.45), (.8, .98, -.45), (.8, 1.45, -.1), (-.8, 1.45, -.1), sub=0)
    m.m('matte', '#101012'); m.quad((.8, 0, 1.6), (-.8, 0, 1.6), (-.8, 1.5, 1.6), (.8, 1.5, 1.6), sub=0); flat(m, -.8, 0, .8, 1.0, -.42)
    m.m('plastic', '#151517'); rc(m, 0, 1.28, -.05, .2, .06, .03, .01)
    # a tree-shaped air freshener
    m.m('matte', '#d8d8d0'); m.rod((0, 1.28, -.05), (0, 1.2, -.05), .002, 3)
    m.m('matte', '#2a8a3a'); m.extrude([(-.035, 1.1), (.035, 1.1), (0, 1.2)], -.052, -.048)
    # broken glass on the passenger seat
    r = random.Random(2); m.m('shine', '#a8c0c8')
    for i in range(30): m.cbox(-.4 + r.uniform(-.2, .2), .41, .85 + r.uniform(-.2, .2), .012, .008, .012, bev=-1)


@held
def n_hands(m):
    """Two hands gripping the ends of a car stereo, sleeves running back toward +Z."""
    for s in (-1, 1):
        m.m('matte', '#a07864')
        # back of the hand
        with m.at(s * .118, .028, .1, ry=s * .35):
            SH.soft(m, 0, 0, 0, .03, .085, .1, .6, (14, 10))
            for i in range(4):
                y = .03 - i * .02
                P = spline([(0, y, -.04), (-s * .004, y, -.075), (-s * .02, y, -.09)], 3); m.tube(P, np.linspace(.0095, .0075, len(P)), 8, caps=True)
            P = spline([(-s * .005, .03, .0), (-s * .03, .035, -.02), (-s * .05, .022, -.005)], 3)
            m.tube(P, np.linspace(.012, .009, len(P)), 8, caps=True)
            m.tube([(0, 0, .03), (s * .01, -.005, .1)], .028, 10)
        P = spline([(s * .15, .022, .17), (s * .2, -.05, .3), (s * .3, -.25, .5)], 5)
        m.m('cloth', '#3e2e22'); m.tube(P, np.linspace(.038, .052, len(P)), 12, caps=True)
        m.m('knit', '#3a2a1e'); m.tube([tuple(P[0] - (P[1] - P[0]) * .4), tuple(P[1])], .04, 12, caps=True)


@held
def n_smash(m):
    """A broken side window: a ragged hole with teeth of glass round it, in the XY plane facing +Z."""
    r = random.Random(7); n = 26; w, h = .36, .16
    ang = np.linspace(0, 2 * PI, n, endpoint=False)
    rad = [r.uniform(.7, 1.0) for _ in ang]
    P = [(w * rad[i] * math.cos(a), h * rad[i] * math.sin(a)) for i, a in enumerate(ang)]
    m.m('matte', '#08080a'); m.face([(x, y, 0) for x, y in P], (0, 0, 1))
    m.m('shine', '#5a6a74')
    for i in range(n):
        (ax, ay), (bx_, by) = P[i], P[(i + 1) % n]; d = r.uniform(.6, .9)
        m.face([(ax * 1.03, ay * 1.05, .003), (bx_ * 1.03, by * 1.05, .003), ((ax + bx_) / 2 * d, (ay + by) / 2 * d, .003)], (0, 0, 1))


@held
def n_gangway(m):
    """The pleated gangway and couplings between two carriages, running along Z. Origin on the rail head."""
    m.m('rubber', '#3a3a3c')
    n = 12
    for i in range(n):
        z = -.6 + i * 1.2 / n; e = .05 if i % 2 else 0
        m.box(-.62 - e, 1.2, z, .62 + e, 3.35 + e, z + 1.2 / n, bev=-1)
    m.m('metal', '#55585c')
    for z in (-.04,): m.box(-.72, 1.15, z, .72, 3.45, z + .08, bev=-1)
    m.box(-.5, 1.12, -.6, .5, 1.2, .6, bev=-1)
    m.m('metal', '#2e2e30'); m.rod((0, 1.0, -.6), (0, 1.0, .6), .07, 8); m.cbox(0, .9, 0, .3, .22, .25)
    for s in (-1, 1):
        for k, c in enumerate(('#1c1c1c', '#8a1c18', '#c8a020')):
            m.m('rubber', c); x = s * (.85 + k * .1)
            m.tube(spline([(x, 1.6 - k * .15, -.55), (x * 1.05, 1.15 - k * .1, 0), (x, 1.6 - k * .15, .55)], 5), .018, 5)


# ---- the street going by outside a cab
def _street(m, shops, seed, mats):
    """Forty metres of tenements and pavement, running along X and facing +Z. The kerb is at z=3.2."""
    m.rng = r = random.Random(seed)
    with m.at(-20, 0, 0):
        x = 0
        for i, (L, fl) in enumerate(((13, 4), (14, 5), (13, 4))):
            def g_(mm, L=L, i=i):
                (c, t, fg, k), (c2, t2, fg2, k2) = shops[i * 2], shops[i * 2 + 1]
                shopfront(mm, .3, L / 2 - 1.3, c, t, fg, k, 3.6, awning=c if k == 'cafe' else None)
                close(mm, L / 2, r.choice(['#3a1a14', '#1a2a3a', '#1e3a2a']), trim=('stone', '#a89c88'))
                shopfront(mm, L / 2 + 1.3, L - .3, c2, t2, fg2, k2, 3.6)
            with m.at(x, 0, 0): tenement(m, L, fl, 8, mats[i % len(mats)], g_, lit=.12, sides=False)
            x += L
        m.m('slab', .8); m.box(0, -.2, 0, 40, 0, 3.2, skip='db', bev=-1)
        m.m('stone', '#8a8478'); m.box(0, -.2, 3.05, 40, .01, 3.25, skip='d', bev=-1)
        for lx in (6, 26):
            with m.at(lx, 0, 2.8):
                m.m('metal', '#4a4e50'); m.cyl(0, 0, 0, .12, 1.2, 8, .09); m.cyl(0, 1.2, 0, .08, 5.5, 6, .06, caps=False)
                m.tube([(0, 6.6, 0), (0, 7.0, .3), (0, 7.1, 1.2)], .05, 5); m.box(-.16, 7.05, 1.0, .16, 7.2, 1.8, bev=-1)
        # a pillar box, bins, bollards
        m.m('gloss', '#a01a14'); m.cyl(16, 0, 2.6, .26, 1.4, 12); m.ball(16, 1.4, 2.6, .28, 10, sy=.5); m.m('matte', '#111111'); m.cyl(16, 0, 2.6, .29, .15, 12); bx(m, 15.85, 1.15, 2.84, 16.15, 1.2, 2.87)
        for bxx in (10, 33): m.m('plastic', '#1c2a22'); m.cyl(bxx, 0, 2.7, .25, .95, 10); m.m('gold', '#a08040'); m.cyl(bxx, .8, 2.7, .255, .06, 10, caps=False)
        m.m('metal', '#1c1c1c')
        for k in range(5): m.cyl(20 + k * 1.2, 0, 2.9, .06, .9, 6)


@held
def n_street(m):
    _street(m, [('#1e3a2e', 'GROCER', '#e8d8a8', 'goods'), ('#6a1a1a', 'THE ANCHOR', '#e8c870', 'pub'), ('#1c3a6a', 'RENTALS', '#f0f0f0', 'tv'), ('#8a5a1a', 'CAFE', '#f4ecd8', 'cafe'),
                ('#3a3a40', 'TO LET', '#d8d8d0', 'shut'), ('#4a2a4a', 'FASHIONS', '#f0d8e0', 'fashion')], 3, [('sandstone', None), ('tenement', None), ('sandstone', (.8, .78, .75))])


@held
def n_street2(m):
    _street(m, [('#2a4a6a', 'BOOKMAKER', '#f0e0a0', 'bookie'), ('#7a2a20', 'BUTCHER', '#f0e8d8', 'goods'), ('#1a1a1a', 'VIDEO', '#e8c020', 'video'), ('#2a4a3a', 'CHEMIST', '#f0f0f0', 'goods'),
                ('#5a1a24', 'LOUNGE BAR', '#e8c870', 'pub'), ('#6a6a5a', '', '#ffffff', 'dark')], 8, [('tenement', None), ('sandstone', (.9, .85, .8)), ('sootstone', None)])
