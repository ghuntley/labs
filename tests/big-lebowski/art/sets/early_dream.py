"""The Dude's first dream: the sky over Los Angeles (the city itself is drawn by js/acts/early/gfx/overcity.js)
and a bowling alley built some twelve times life size."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}


@reg
def overcity():
    s = land('overcity', 100, (-200, -200, 200, 200), ('tarmac', 'tarmac', 'tarmac', 'tarmac'), 7, 17, grass=0, skirt=0, bare=1)
    s.shape(lambda x, z: -300 + 0 * x)
    s.anchor('start', 0, 0, PI, 0)
    s.extra['opts'] = dict(shadowExt=8)
    dress_with(s, 'acts/early/gfx/overcity.js')
    return s


# ------------------------------------------------------------------ the giant alley
HALF, GUT, PITCH, LEN, TOP = 5.0, 2.6, 17.0, 280.0, 30.0
BACK, END = 70.0, -312.0
PIN = [(.0, 0), (.026, 0), (.04, .03), (.058, .09), (.0605, .115), (.055, .15), (.04, .19), (.026, .23), (.023, .25), (.026, .28), (.032, .31), (.032, .33), (.026, .36), (.014, .378), (0, .381)]


def pin(m, x, y, z, k=12., seg=20):
    """A bowling pin `k` times life size."""
    with m.at(x, y, z, sc=k):
        with m.use('gloss', '#f2eee6'): m.lathe(PIN[:8], seg); m.lathe(PIN[10:], seg)
        with m.use('gloss', '#f2eee6'): m.lathe([PIN[7], (.0245, .24)], seg); m.lathe([(.0235, .255), (.0245, .265)], seg); m.lathe([(.028, .29), PIN[10]], seg)
        with m.use('gloss', '#c01818'): m.lathe([(.0245, .24), (.023, .25), (.0235, .255)], seg); m.lathe([(.0245, .265), (.026, .28), (.028, .29)], seg)


def rack(cx, z, gap=2.3):
    return [(cx + (i - r / 2) * gap, z - r * gap * .866) for r in range(4) for i in range(r + 1)]


def boards(m, x0, x1, z0, z1, y=0, k=6., tint=None):
    """Maple boards running along Z, `k` metres to a tile."""
    with m.use('early_lane', tint):
        m.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), [(x0 / k, -z1 / k), (x1 / k, -z1 / k), (x1 / k, -z0 / k), (x0 / k, -z0 / k)], sub=8)


def arrow(m, x, z, w=1.0, L=4.0, y=.03):
    m.face([(x - w / 2, y, z), (x + w / 2, y, z), (x, y, z - L)], (0, 1, 0))


def lane(m, cx, hero=False):
    boards(m, cx - HALF, cx + HALF, END + 14, 0)
    with m.use('wood', '#3a1c10'):
        for i in range(-3, 4): arrow(m, cx + i * 1.25, -48 - (3 - abs(i)) * 2.5)
        for i in (-3, -2, -1, 1, 2, 3):
            m.cyl(cx + i * 1.3, 0, -22, .22, .03, 10)
        qb(m, cx - HALF, 0, -.15, cx + HALF, .03, .15)
    for s in (-1, 1):
        a = cx + s * HALF
        with m.use('metal', '#6a6c74'):
            G = [[(a + s * GUT * u, -.9 * math.sin(PI * u) ** .8, z) for u in np.linspace(0, 1, 9)] for z in np.linspace(END + 14, 0, 30)]
            m.sheet(G, (0, 1, 0))
    cap = (PITCH - 2 * HALF - 2 * GUT) / 2
    with m.use('gloss', '#5a4a8a'): bx(m, cx + HALF + GUT, -.5, END + 14, cx + HALF + GUT + 2 * cap, .25, 0, skip='d')
    # kickbacks and the pit
    with m.use('wood', '#5a3a28'):
        bx(m, cx + HALF + GUT, 0, END, cx + PITCH - HALF - GUT, 7, -LEN + 6)
    with m.use('matte', '#0c0c10'):
        m.quad((cx - HALF - GUT, -3, END + 14), (cx + HALF + GUT, -3, END + 14), (cx + HALF + GUT, -3, END), (cx - HALF - GUT, -3, END))
        m.quad((cx - HALF - GUT, -3, END + 14), (cx - HALF - GUT, 0, END + 14), (cx + HALF + GUT, 0, END + 14), (cx + HALF + GUT, -3, END + 14))
        m.card(cx, -3, END + 1, PITCH, 14)
    with m.use('glow', '#ffe8c8'): qb(m, cx - HALF, 10.5, -LEN + 3, cx + HALF, 10.8, -LEN + 4)
    if not hero:
        for x, z in rack(cx, -LEN): pin(m, x, 0, z, 12, 10)


def ballreturn(m):
    """The giant ball return: a chrome track on a grey body, with its hood at -Z."""
    L, W = 44., 8.
    with m.use('gloss', '#9a9ea6'):
        prof = [(-W / 2, 0), (W / 2, 0), (W / 2, 2.6), (W / 2 - .6, 3.2), (-W / 2 + .6, 3.2), (-W / 2, 2.6)]
        m.extrude(prof, -L / 2, L / 2)
    with m.use('matte', '#26282c'): qb(m, -2.4, 3.2, -L / 2, 2.4, 3.24, L / 2 - 1)
    with m.use('chrome', '#c8ccd0'):
        for s in (-1, 1):
            m.rod((s * 1.7, 3.7, -L / 2), (s * 1.7, 3.7, L / 2 - 2.5), .25, 12)
            m.tube([(s * 1.7, 3.7, L / 2 - 2.5), (s * 1.5, 3.7, L / 2 - 1.3), (s * .7, 3.7, L / 2 - .6), (0, 3.7, L / 2 - .5)], .25, 10)
            m.rod((s * 3.1, 3.3, -L / 2), (s * 3.1, 3.3, L / 2 - .5), .12, 8)
            for z in range(-20, 20, 6): m.rod((s * 1.7, 3.2, z), (s * 1.7, 3.7, z), .14, 8)
            m.rod((s * (W / 2 + .02), 1.4, -L / 2), (s * (W / 2 + .02), 1.4, L / 2), .08, 6)
    with m.use('rubber', '#c02818'):
        for s in (-1, 1): qb(m, s * .7 - .12, 3.24, -L / 2, s * .7 + .12, 3.4, L / 2 - 3)
    # the hood
    with m.at(0, 0, -L / 2):
        with m.use('gloss', '#b8bcc4'):
            G = []
            for j in range(13):
                v = j / 12; z = 2 - v * 14; h = 11 * (1 - v ** 2.2 * .75); w = 4.6 - v * 1.2
                G.append([(w * math.cos(a), h * math.sin(a) ** .7, z) for a in np.linspace(0, PI, 17)])
            m.sheet(G, (0, 1, 0))
        with m.use('matte', '#08080a'):
            m.face([(4.6 * math.cos(a), 11 * math.sin(a) ** .7, 1.6) for a in np.linspace(0, PI, 17)], (0, 0, 1))
        with m.use('chrome', '#c8ccd0'): m.tube([(4.6 * math.cos(a), 11 * math.sin(a) ** .7, 2) for a in np.linspace(0, PI, 17)], .3, 8)


@reg
def dream():
    X = PITCH * 2.5
    s = interior('dream', (-X, END, X, BACK), TOP, 11, 0, bare=1, probe=[0, 4, -30], env='room')
    s.meta['vb'] = [[-X, -3, END], [X, TOP, BACK]]
    for i in range(-2, 3): lane(s, i * PITCH, i == 0)
    boards(s, -X, X, 0, 56, 0, 6., (1.05, 1.0, .95))
    with s.use('wood', '#3a1c10'):
        for i in range(-2, 3):
            for j in (-2, -1, 0, 1, 2): s.cyl(i * PITCH + j * 1.3, 0, 30, .25, .03, 10)
    # carpet behind the approach
    with s.use('carpet', '#3a2a6a'): s.quad((-X, 0, BACK), (X, 0, BACK), (X, 0, 56), (-X, 0, 56), sub=8)
    with s.at(PITCH / 2, 0, 32): ballreturn(s)
    with s.at(-PITCH * 1.5, 0, 32): ballreturn(s)
    # ceiling in stepped baffles with rows of strip lights
    with s.use('acoustic', '#b0a898'): s.quad((-X, TOP, END), (X, TOP, END), (X, TOP, BACK), (-X, TOP, BACK), sub=12)
    for z in range(60, int(-LEN) + 8, -18):
        with s.use('paint', '#d8ccb4'): bx(s, -X, TOP - 5, z - 1, X, TOP, z + 1, skip='t')
        with s.use('glow', '#fff0dc'):
            for i in range(-2, 3): qb(s, i * PITCH - 6, TOP - 5.3, z - 2.2, i * PITCH + 6, TOP - 5, z - 1.2)
        fill(s, 0, TOP - 8, z, 3, 60, 0); fill(s, -PITCH * 1.5, TOP - 8, z, 2, 50, 1); fill(s, PITCH * 1.5, TOP - 8, z, 2, 50, 1)
    for z in range(40, int(-LEN) - 1, -40): s.light(0, 14, z, '#ffe0c0', 1.6, 45)
    s.light(0, 9, -LEN + 8, '#fff0e0', 1.2, 30)
    # side walls
    for sx in (-1, 1):
        with s.use('paint', '#8a6a7a'): s.face([(sx * X, -1, END), (sx * X, -1, BACK), (sx * X, TOP, BACK), (sx * X, TOP, END)], (-sx, 0, 0))
        with s.use('glow', '#c02860' if sx < 0 else '#2890c0'):
            for y in (12, 14): qb(s, sx * X - sx * .3, y, END + 30, sx * X, y + .3, BACK)
    with s.use('paint', '#4a3a5a'): s.face([(-X, 0, BACK), (X, 0, BACK), (X, TOP, BACK), (-X, TOP, BACK)], (0, 0, -1))
    # masking units over the pins
    zm = -LEN + 6
    for i in range(-2, 3):
        cx = i * PITCH
        with s.use('gloss', ['#2a3a8a', '#7a2a6a', '#1e6a7a'][i % 3]): bx(s, cx - PITCH / 2, 11, zm - 1, cx + PITCH / 2, TOP, zm)
        with s.use('gloss', '#e8a040'): s.face([(cx - PITCH / 2, 11, zm + .05), (cx + PITCH / 2, 11, zm + .05), (cx + PITCH / 2, 14, zm + .05), (cx - PITCH / 2, 18, zm + .05)], (0, 0, 1))
        with s.use('gloss', '#d8402a'): s.face([(cx - PITCH / 2, 18, zm + .08), (cx + PITCH / 2, 14, zm + .08), (cx + PITCH / 2, 16, zm + .08), (cx - PITCH / 2, 22, zm + .08)], (0, 0, 1))
        if i: 
            with s.at(cx + 3, 24, zm + .2): LA._starburst(s, 0, 0, 0, 4, '#ffd060', 12, 'glow')
        with s.use('glow', '#ff60a0'): qb(s, cx - PITCH / 2, 11, zm, cx + PITCH / 2, 11.5, zm + .3)
        with s.use('chrome', '#bbbbbb'): qb(s, cx + PITCH / 2 - .3, 11, zm - 1, cx + PITCH / 2 + .3, TOP, zm + .3)
    LA.lettering(s, 'DREAM LANES', 0, 24.5, zm + .4, 0, 15, 4, '#1a1040', '#ffcc40', 'neon', True)
    # score monitors hung over the approach
    for i in (-1, 1):
        with s.at(i * PITCH * 1.5, 16, 4):
            with s.use('plastic', '#2a2a30'): bx(s, -6, 0, -2, 6, 8, 2)
            with s.use('dimglow', '#203060'): s.card(0, .8, 2.05, 10.5, 6.4)
            with s.use('glow', '#ffb040'):
                for r in range(3):
                    for c in range(8): qb(s, -4.8 + c * 1.22, 1.6 + r * 1.8, 2.06, -3.9 + c * 1.22, 2.8 + r * 1.8, 2.1)
            with s.use('metal', '#333333'): s.rod((0, 8, 0), (0, TOP - 16, 0), .3, 8)
    contract(s, dict(start=(PITCH / 2, 38, N, 3.3), ret=(PITCH / 2, 38, N, 3.3), foul=(0, 0, N), pins=(0, -LEN, N)))
    s.floor(PITCH / 2 - 3.5, 10, PITCH / 2 + 3.5, 54, 3.3)
    cam(s, 'return', (PITCH / 2, 12, 56), (PITCH / 2, 4, 28), 50)
    cam(s, 'lane', (0, 6, 10), (0, 3, -100), 55)
    s.extra['lane'] = dict(half=HALF, len=LEN, gutter=GUT, pins=[[round(x, 2), round(z, 2)] for x, z in rack(0, -LEN)], ret=[PITCH / 2, 3.3])
    s.extra['opts'] = dict(inside='lit', ins=dict(bake=[1.0, .92, .85], bakeI=1.5, lampI=1.0, lamp=[1.0, .82, .7], amb=.35, exp=1.1, con=1.12, haze=.0006, bloom=.16, sat=1.15, glow=.0002))
    return fold(s)
