# Furnished interiors with light baked per vertex. The entrance is at -Y, the focus toward +Y.
from reg import *
from props import chair, armchair, stool, table, tankard, jug, bowl, plate, candle, hearth, shelf, chest, rug, barrel, crate, sack, banner, lamp, chandelier
import props


def room(): return model(1, False)


def shell(m, W, D, H, wall, floor, ceil=None, beams=None, wains=None, amb=(.05, .05, .06), grid=.7, bounce=.4):
    m.grid = grid; m.amb = amb; m.bounce = bounce
    m.meta['room'] = [W / 2, D / 2, H]
    t = .4
    m.box(floor, 0, 0, -t, W + 2 * t, D + 2 * t, t)
    m.box(ceil or wall, 0, 0, H, W + 2 * t, D + 2 * t, t)
    for s in (-1, 1):
        m.box(wall, s * (W / 2 + t / 2), 0, 0, t, D, H); m.box(wall, 0, s * (D / 2 + t / 2), 0, W + 2 * t, t, H)
        if wains:
            m.box(wains, s * (W / 2 - .03), 0, 0, .06, D, 1.2); m.box(wains, 0, s * (D / 2 - .03), 0, W, .06, 1.2)
            m.box(WOOD, s * (W / 2 - .06), 0, 1.2, .1, D, .08); m.box(WOOD, 0, s * (D / 2 - .06), 1.2, W, .1, .08)
    if beams:
        n = int(D // 2.2)
        for i in range(n + 1): m.box(beams, 0, -D / 2 + .3 + i * (D - .6) / n, H - .35, W, .28, .35)


def win(m, x, y, z, rz=0, w=1, h=1.8, c='#a8c0e8', i=10, live=False, curtain=None):
    """A window on the inside of a wall, facing -Y in its own frame."""
    with m.at(x, y, 0, rz):
        m.sheet(M('pane', c), lambda u, v: ((u - .5) * w, -.03, z + v * h), 1, 1, two=False)
        for s in (-1, 1): m.box(WOOD, s * w / 2, -.1, z - .05, .12, .2, h + .1, .015)
        for k in (0, 1): m.box(WOOD, 0, -.12, z - .1 + k * (h + .1), w + .3, .26, .1, .015)
        m.box(WOOD, 0, -.18, z - .14, w + .4, .36, .06, .015)
        if w > .7: m.box(WOOD, 0, -.07, z, .05, .06, h)
        n = max(1, round(h / .9))
        for k in range(1, n): m.box(WOOD, 0, -.07, z + h * k / n, w, .06, .05)
        if curtain:
            m.rod(BRONZE, (-w / 2 - .9, -.3, z + h + .32), (w / 2 + .9, -.3, z + h + .32), .025, n=6)
            for s in (-1, 1):
                def cf(u, v, s=s):
                    pinch = 1 - .45 * math.exp(-((v - .62) / .15) ** 2)
                    return (s * (w / 2 + .75 - (1 - u) * .8 * pinch), -.3 - .06 * math.sin(u * 22), z + h + .3 - v * min(h + .9, z + h + .28))
                m.sheet(cloth(curtain), cf, 20, 8, two=True, uvr=(0, 0, 1.5, 3))
        m.light(0, -.8, z + h / 2, c, i, .5, live)


def doorway(m, x, y, rz=0, w=1.3, h=2.3, mat=WOOD, frame=ASHLAR):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, -.05, 0, w, .1, h)
        leaves = 2 if w > 1.5 else 1
        for i in range(leaves):
            lw = w / leaves; cx = -w / 2 + (i + .5) * lw
            for z0, hh in ((.2, h * .32), (h * .5, h * .42)): m.box(mat, cx, -.11, z0, lw - .3, .04, hh, .02)
        for s in (-1, 1): m.box(frame, s * (w / 2 + .12), -.1, 0, .25, .25, h + .25)
        m.box(frame, 0, -.1, h, w + .5, .28, .28)
        m.ball(BRONZE, w * .35 if leaves == 1 else .12, -.16, 1.05, .05, sub=1)


def seat(m, n, x, y, face, kind='chair', **k):
    {'chair': chair, 'arm': armchair}.get(kind, lambda m, x, y, rz: stool(m, x, y))(m, x, y, face, **k)
    m.spot(n, x, y, face)


def face_to(x, y, tx, ty): return math.degrees(math.atan2(tx - x, -(ty - y)))


def marks(m, cx=0, cy=0, gap=1.0, W=8, D=8):
    """Default conversation cluster and spread spots."""
    P = {'a': (-gap, 0), 'b': (gap, 0), 'c': (-gap * .6, 1.3), 'd': (gap * .6, 1.3), 'e': (gap * 1.8, -1.2), 'f': (-gap * 1.8, -1.2)}
    for n, (x, y) in P.items():
        if n not in m.marks: m.spot(n, cx + x, cy + y, face_to(x, y, 0, .2))
    S = [(-.6, .5), (.6, .5), (-.6, -.3), (.6, -.3), (0, .7), (0, -.5)]
    for i, (x, y) in enumerate(S):
        n = f's{i + 1}'
        if n not in m.marks: m.spot(n, x * W / 2, y * D / 2, face_to(x, y, 0, 0))
    if 'start' not in m.marks: m.spot('start', 0, -D / 2 + 1.2, 180)
    if 'end' not in m.marks: m.spot('end', 0, -D / 2 + .8, 0)


def tbl(m, x, y, w=2, d=1, **k):
    table(m, x, y, w, d, **k); m.solid(x, y, w, d, k.get('rz', 0))




def office_lamp(m, x, y, H, i=14, live=False, c='#e8f0ff'):
    m.box(PLATE, x, y, H - .5, 1.6, .4, .1); m.box(glow(c), x, y, H - .53, 1.5, .3, .04); m.rod(IRONM, (x, y, H - .4), (x, y, H), .02, n=4)
    m.light(x, y, H - .8, c, i, .5, live)




def cavern(m, W, D, H, mat, floor, seed=1, amb=(.04, .035, .035), grid=1.0, rough=.12):
    """A hollow in the rock around a walkable rectangle."""
    m.grid = grid; m.amb = amb; m.bounce = .45; m.meta['room'] = [W / 2, D / 2, H]
    o = V((seed * 3.7, seed * 1.3, 0)); RX, RY = W / 2 * 1.25 + .8, D / 2 * 1.25 + .8
    def f(u, v):
        a = -u * 6.2832; c, s = math.cos(a), math.sin(a)
        e = v * 1.5708; k = max(0, math.cos(e)) ** .6
        sq = lambda t: math.copysign(abs(t) ** .7, t)
        n = 1 + rough * noise.fractal(V((c * 2, s * 2, v * 3)) + o, 1, 2, 3) + rough * .5
        return (sq(c) * RX * k * n, sq(s) * RY * k * n, -.3 + (H * 1.25 + .3) * math.sin(e) * (1 + rough * .5 * noise.noise(V((c, s, v * 4)) + o)))
    m.sheet(mat, f, 48, 16, two=False, uvr=(0, 0, (W + D) / 3, H / 3))
    m.box(floor, 0, 0, -.4, RX * 2.6, RY * 2.6, .4)


def torch(m, x, y, z=2.2, rz=0, i=8, live=False):
    with m.at(x, y, 0, rz):
        m.rod(IRONM, (0, 0, z - .5), (0, -.3, z), .03, n=5); m.cyl(IRONM, 0, -.3, z - .05, .05, .15, .1, 8)
        m.ball(glow('#ff8030'), 0, -.3, z + .2, .08, (1, 1, 1.6), 1)
        m.fx('fire', 0, -.3, z + .1, .35); m.light(0, -.6, z + .3, '#ff9040', i, .2, live, True)


def campfire(m, x, y, i=10):
    for k in range(9):
        a = k * .7; m.rock(ROCK, x + math.cos(a) * .55, y + math.sin(a) * .55, .05, .16, (1.2, 1, .8), k, 1)
    for k in range(4): a = k * 1.57; m.rod(M('bark', '#403830'), (x + math.cos(a) * .4, y + math.sin(a) * .4, .05), (x, y, .45), .05, .03, 6)
    m.cyl(glow('#a03008'), x, y, 0, .35, .05, n=10)
    m.fx('fire', x, y, .15, .9); m.light(x, y, .9, '#ff8a3a', i, .3, True, True); m.solid(x, y, 1, 1)


def screen(m, x, y, z, w, h, rz=0, c='#60c0ff', i=3):
    with m.at(x, y, z, rz):
        m.box(DARK, 0, .03, -.05, w + .1, .06, h + .1)
        m.sheet(M('holo', c), lambda u, v: ((u - .5) * w, -.01, v * h), 1, 1, two=False)
        if i: m.light(0, -.6, h / 2, c, i, .4)


def vista(m, x, y, z, w, h, rz=0, c='#c8d8f0', i=20, live=False, bars=3, frame=None):
    """A broad modern window."""
    frame = frame or DARK
    with m.at(x, y, 0, rz):
        m.sheet(M('vista', c), lambda u, v: ((u - .5) * w, -.03, z + v * h), 1, 1, two=False)
        for k in range(bars + 1): m.box(frame, -w / 2 + k * w / bars, -.08, z, .1, .14, h)
        for q in (0, 1): m.box(frame, 0, -.08, z - .05 + q * h, w + .1, .16, .1)
        n = max(1, round(w / 4))
        for k in range(n): m.light(-w / 2 + (k + .5) * w / n, -1, z + h / 2, c, i, .8, live and k == n // 2)


def strip(m, x, y, H, L=2, c='#f0f4ff', i=12, live=False, rz=0):
    m.box(glow(c), x, y, H - .04, L, .25, .04, rz=rz); m.light(x, y, H - .4, c, i, .6, live)


def console(m, x, y, rz=0, c='#60c0ff'):
    with m.at(x, y, 0, rz):
        m.box(DARK, 0, 0, 0, 1.6, .7, .9, .03); m.box(glow(c), 0, -.1, .9, 1.3, .35, .02)
        screen(m, 0, .25, 1.1, 1.4, .8, 0, c, 2); m.solid(0, 0, 1.6, .7)


def bench_(m, x, y, L=3, rz=0, mat=TIMBER):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, .4, L, .38, .07, .01)
        for s in (-1, 1): m.box(mat, s * (L / 2 - .3), 0, 0, .1, .32, .4)


def pod(m, x, y, face, c='#3a3e48'):
    """A padded modern seat."""
    with m.at(x, y, 0, face):
        f = M('leather', c)
        m.box(DARK, 0, 0, 0, .3, .3, .35); m.box(f, 0, 0, .36, .6, .56, .14, .05, seg=2); m.box(f, 0, .3, .45, .6, .14, .85, .05, rx=-8, seg=2)
        for s in (-1, 1): m.box(f, s * .33, 0, .55, .08, .5, .1, .03)


def crowd_seat(m, x, y, face, z=0):
    m.meta.setdefault('seats', []).append([round(x, 2), round(z, 2), round(-y, 2), round(rad(face), 3)])


# ------------------------------------------------------------------ below
@room()
def r_mine(m):
    from under import bit, HULLM, PAINT
    W, D, H = 12, 12, 9
    cavern(m, W, D, H, M('cave', '#e8d0c0'), M('mars', '#d0c0b8'), 3, (.06, .035, .025), 1.2, .15)
    for i, (x, y) in enumerate(((-4.5, 4), (4.5, 3.5), (0, 6.5), (-6, -2.5), (6, -3))):
        bit(m, x, y, 8, 1.5, 8.3); m.cyl(HULLM, x, y, 8, 1.1, 6, n=12); m.ball(PAINT, x, y, 8.2, 1.6, sub=2)
        m.lathe(M('lava'), [(2.6, .02), (1.4, .2), (.3, .4)], x, y, n=14, jit=.15)
        m.light(x * .7, y * .7, 1.2, '#ff9050', 10, .6, i < 2, True); m.solid(x, y, 2.6, 2.6)
        if i < 3: m.fx('steam', x * .8, y * .8, .5, 1.2)
    for k in range(12):
        a = k * .52; m.torus(DARK, 0, 6.5, 1.0, 2.2, .2, 16, 4) if k == 0 else m.box(DARK, math.cos(a) * 2.4, 6.5 + math.sin(a) * 2.4, .8, .4, .4, .4, rz=k * 30)
    m.light(0, -3, 5, '#ffe0c0', 12, 1)
    m.spot('a', 0, 1.5, 180)
    marks(m, 0, 0, 1.2, W, D)


@room()
def r_home(m):
    W, D, H = 7, 6, 3
    cavern(m, W, D, H, M('cave', '#e8b8a0', .7), M('dirt', '#c0a090'), 5, (.07, .05, .045), .6, .06)
    # stove and shelves
    m.box(RUST, -2.2, 3.2, 0, 1.2, .8, .9, .03); m.box(glow('#c04a10'), -2.2, 2.79, .3, .5, .02, .25); m.cyl(IRONM, -2.2, 3.4, .9, .1, 3, n=8)
    m.lathe(IRONM, [(0, .9), (.18, .9), (.2, 1.1), (.18, 1.1), (0, 1.05)], -2.2, 3.1, n=12); m.light(-2.2, 2.3, .6, '#ff7030', 4, .2, False, True); m.solid(-2.2, 3.2, 1.2, .8)
    shelf(m, 1.2, 3.3, 0, 1.8, 1.8, 4, 'pots')
    tbl(m, 2.6, .6, 1.0, 1.6, mat=PLANK); bowl(m, 2.5, .2, .78, plain('#8a6a50')); bowl(m, 2.6, 1.0, .78, plain('#8a6a50')); jug(m, 2.8, .6, .78); candle(m, 2.7, 1.25, .78, i=2)
    stool(m, 1.8, 1.3, mat=PLANK); stool(m, 2.6, -.6, mat=PLANK)
    # cots and a patched quilt
    for k, y in enumerate((-1.2, 1.4)):
        m.box(PLANK, -3.3, y, 0, 1.1, 2.1, .35); m.box(cloth('#a89880'), -3.3, y, .35, 1.0, 2.0, .12, .04); m.box(cloth(['#8a2a1a', '#a0602a'][k]), -3.3, y - .3, .42, 1.06, 1.4, .1, .04)
        m.solid(-3.3, y, 1.1, 2.1)
    rug(m, 0, 0, 3, 2.4, '#8a3a20')
    m.sheet(cloth('#7a2a20'), lambda u, v: (-.6 + u * 1.4, 3.45 + .04 * math.sin(u * 20), 2.3 - v * 1.3), 10, 4)
    # a zither on the wall
    m.box(WOOD, 3.9, -1.5, 1.3, .1, .5, .8, .03); [m.box(SILVER, 3.84, -1.65 + k * .08, 1.35, .01, .005, .7) for k in range(5)]
    lamp(m, 0, .3, 2.5, '#ffb060', 9, True, 1.5)
    m.box(PLANK, 0, -3.75, 0, 1.2, .2, 2.1); m.box(TIMBER, 0, -3.7, 2.1, 1.6, .3, .2)
    marks(m, -.3, 0, 1, W, D)


@room()
def r_grave(m):
    W, D, H = 10, 12, 5
    cavern(m, W, D, H, M('cave', '#b0a098'), M('dirt', '#a09088'), 7, (.02, .02, .025), 1.0, .18)
    for y in (-3, 2):
        for s in (-1, 1): m.beam(TIMBER, (s * 4.5, y, 0), (s * 3.8, y, 4.2), .3)
        m.box(TIMBER, 0, y, 4.1, 8.4, .3, .3)
    m.ball(M('dirt', '#a08070'), -1.2, -.3, 0, 1, (.8, 1.4, .3), 3, jit=.25, seed=2, flat=-.05)
    m.rod(TIMBER, (2.5, 2, 0), (2.5, 2, 1.8), .04, n=5); m.ball(glow('#ff8030'), 2.5, 2, 1.95, .1, (1, 1, 1.5), 1)
    m.fx('fire', 2.5, 2, 1.9, .4); m.light(2.5, 1.8, 2.3, '#ff9040', 10, .2, True, True)
    r = random.Random(1)
    for i in range(12):
        a = r.uniform(0, 6.28); m.rock(CAVE, math.cos(a) * 5.5, math.sin(a) * 6.5, 0, r.uniform(.4, 1.2), seed=i, sub=2)
    m.light(0, 6, 1.5, '#c0d0ff', 6, .5, True)
    for s in (-1, 1): m.ball(glow('#e0e8ff'), s * .9, 7.5, 1.3, .18, sub=1)
    marks(m, 0, 0, 1.3, W, D)


@room()
def r_hideout(m):
    W, D, H = 14, 14, 6
    shell(m, W, D, H, M('ribbed', '#b0a8a0'), M('floor'), CONC, None, None, (.07, .065, .065), 1.1)
    for y in (-4, 0, 4): m.box(IRONM, 0, y, H - .4, W, .3, .4)
    # the helm of Ares daubed on the wall
    red = plain('#b01c10')
    m.cyl(red, 0, D / 2, 3.4, 1.0, .05, n=20, rx=90); m.box(M('ribbed', '#b0a8a0'), 0, D / 2 - .06, 3.3, 1.3, .02, .18); m.box(M('ribbed', '#b0a8a0'), 0, D / 2 - .06, 2.4, .18, .02, 1)
    for k in range(11):
        a = rad(-20 + k * 22); m.spike(red, (math.cos(a) * 1.1, D / 2 - .03, 3.4 + math.sin(a) * 1.1), (math.cos(a) * 2.2, D / 2 - .03, 3.4 + math.sin(a) * 2.2), .15, 4, .1)
    tbl(m, 0, 2.6, 2.4, 1.2, mat=PLATE)
    for k in range(6): m.box(plain('#e8e0d0'), -.5 + k * .2, 2.5 + (k % 2) * .2, .78, .1, .14, .005, rz=k * 25)
    m.box(plain('#a01c14'), .1, 2.4, .786, .08, .1, .003); tankard(m, .9, 2.8, .78, STEEL)
    lamp(m, 0, 2.6, 2.8, '#ffc080', 16, True, 3.2)
    for i in range(3): console(m, -W / 2 + .6, -2 + i * 2.4, 90, ['#ff6040', '#60c0ff', '#60ff90'][i])
    screen(m, 4.5, D / 2 - .1, 1.8, 3, 1.8, 0, '#ff5030', 6)
    for i in range(6): crate(m, 5.8 - (i % 2) * 1.1, -4 + (i // 2) * 1.2, 0, 1, i * 7)
    crate(m, 5.6, -3.5, 1, .9, 20); m.solid(5.3, -2.8, 2.2, 3.6)
    for i in range(3): barrel(m, -5.5 + i * .8, 6, 0)
    for k in range(2): m.box(cloth('#5a5040'), 5.8, 2 + k * 2.4, 0, 1, 2, .3, .05)
    office_lamp(m, -3, -3, H, 14, True, '#ffd8b0'); office_lamp(m, 3, 5, H, 12, False, '#ffb080')
    doorway(m, 0, -D / 2, 180, 3, 3.4, PLATE, IRONM)
    marks(m, 0, 0, 1.2, W, D)


@room()
def r_club(m):
    W, D, H = 14, 14, 6
    shell(m, W, D, H, M('panel', '#8060a0'), gloss('#15101c'), plain('#100c16'), None, None, (.06, .03, .08), 1.1)
    for i in range(8):
        a = i * .785 + .39; x, y = math.cos(a) * 5.6, math.sin(a) * 5.6; c = ['#c040ff', '#ff3080', '#4080ff'][i % 3]
        m.cyl(glow(c), x, y, 0, .22, H, n=12); m.cyl(DARK, x, y, 0, .35, .3, n=12); m.cyl(DARK, x, y, H - .3, .35, .3, n=12)
        m.light(x * .9, y * .9, 2.5, c, 9, .5, i in (1, 5)); m.solid(x, y, .6, .6)
    # Mickey's booth
    m.lathe(M('leather', '#5a1a6a'), [(3.2, 0), (3.2, .45), (3.8, .45), (3.9, 1.3), (4.1, 1.3), (4.1, 0)], 0, 1.5, n=24, arc=180, smooth=False)
    m.cyl(EBONY, 0, 3.0, .72, 1.0, .06, n=24); m.cyl(GOLD, 0, 3.0, 0, .12, .72, n=10); m.solid(0, 3.0, 1.6, 1.6)
    for k in range(4): props.goblet(m, math.cos(k * 1.7) * .6, 3 + math.sin(k * 1.7) * .6, .78)
    for k in range(9): m.cbox(glow(['#ff4060', '#40c0ff', '#ffc040'][k % 3]), (k % 3 - 1) * .06, 2.9 + (k // 3 - 1) * .06, .82 + (k % 2) * .06, .05, .05, .05)
    m.box(EBONY, .5, 3.3, .78, .3, .2, .1, .01); m.box(GOLD, .5, 3.3, .88, .2, .1, .01)
    m.light(0, 2.5, 3.5, '#ffc0e0', 10, .6, True)
    for s in (-1, 1):
        m.box(EBONY, s * 6.3, 0, 0, .8, 6, 1.1); m.box(glow('#ff3080'), s * 5.88, 0, .9, .03, 6, .06)
        for k in range(14): m.cyl(glow(['#60ff90', '#ffb040', '#c060ff'][k % 3]), s * 6.9, -2.6 + k * .4, 1.6 + (k % 2) * .5, .05, .3, n=6)
        m.solid(s * 6.3, 0, .8, 6)
    for k in range(3): m.torus(glow('#8040ff'), 0, 0, H - .1, 1.5 + k * 1.5, .04, 32, 4)
    m.fx('mist', 0, 0, 1, 1.2)
    m.spot('b', 0, 4.6, 0); m.spot('a', -.4, 1.2, 175); m.spot('c', 1.2, 1.0, 195); m.spot('d', -1.8, .6, 150); m.spot('e', 3.0, 3.6, -60)
    m.cyl(M('leather', '#5a1a6a'), 0, 4.6, 0, .4, .45, n=12); m.cyl(M('leather', '#5a1a6a'), 3.0, 3.6, 0, .35, .45, n=12)
    marks(m, 0, 0, 1, W, D)


@room()
def r_lab(m):
    W, D, H = 10, 12, 4.5
    shell(m, W, D, H, M('plaster', '#d0d0d8'), M('floor', '#c0c0c8'), PLASTER, None, M('metal', '#a0a0b0'), (.12, .12, .14), .9)
    # operating table under a ring of lamps and arms
    m.box(STEEL, 0, 2.5, .8, 1.1, 2.4, .1, .03); m.box(M('leather', '#3a3040'), 0, 2.5, .9, 1, 2.3, .08, .03); m.cyl(STEEL, 0, 2.5, 0, .25, .8, n=12); m.solid(0, 2.5, 1.1, 2.4)
    m.torus(STEEL, 0, 2.5, 3.2, 1.3, .08, 28, 6); m.torus(glow('#e0f0ff'), 0, 2.5, 3.12, 1.3, .04, 28, 4); m.light(0, 2.5, 2.9, '#e0f0ff', 14, .6, True)
    for k in range(4):
        a = k * 1.57 + .78; c, s = math.cos(a), math.sin(a)
        m.tube(SILVER, [(c * 1.3, 2.5 + s * 1.3, 3.2), (c * 1.5, 2.5 + s * 1.5, 2.4), (c * .8, 2.5 + s * .8, 1.9)], .04, 6); m.ball(DARK, c * 1.5, 2.5 + s * 1.5, 2.4, .08, sub=1)
        m.spike(STEEL, (c * .8, 2.5 + s * .8, 1.9), (c * .6, 2.5 + s * .6, 1.6), .03)
        m.rod(STEEL, (c * 1.3, 2.5 + s * 1.3, 3.2), (c * 1.3, 2.5 + s * 1.3, H), .03, n=5)
    for k in range(4):
        y = -3 + k * 2.2; c = ['#a060ff', '#60c0ff', '#ffc060', '#60ffa0'][k]
        m.cyl(DARK, -4.2, y, 0, .6, .4, n=16); m.cyl(glow(c), -4.2, y, .4, .4, 2.2, n=16); m.cyl(DARK, -4.2, y, 2.6, .6, .3, n=16); m.light(-3.4, y, 1.5, c, 3, .4)
        for q in range(4): m.rod(STEEL, (-4.2 + math.cos(q * 1.57) * .5, y + math.sin(q * 1.57) * .5, .4), (-4.2 + math.cos(q * 1.57) * .5, y + math.sin(q * 1.57) * .5, 2.6), .03, n=4)
    m.solid(-4.2, .3, 1.2, 8)
    console(m, 4.4, 3, -90, '#a060ff'); console(m, 4.4, .8, -90, '#60c0ff')
    # the mirror
    m.box(GOLD, 0, D / 2 - .05, .3, 2.4, .1, 3); m.box(metal('#e0e8f0'), 0, D / 2 - .11, .4, 2.2, .02, 2.8)
    screen(m, -3, D / 2 - .1, 1.5, 1.8, 1.4, 0, '#ffc060'); screen(m, 3, D / 2 - .1, 1.5, 1.8, 1.4, 0, '#ffc060')
    tbl(m, 3.8, -2.5, .8, 1.6, mat=STEEL)
    for k in range(12): m.ball(gloss(['#c02020', '#2040c0', '#20a040', '#e0c020'][k % 4]), 3.7 + (k % 3) * .1, -2.9 + (k // 3) * .12, .81, .03, sub=1)
    strip(m, 0, -2.5, H, 3, '#e8e0ff', 12, True); strip(m, 0, 0, H, 3, '#e8e0ff', 8)
    doorway(m, 0, -D / 2, 180, 1.8, 2.6, PLATE, STEEL)
    marks(m, 0, -1.2, 1.1, W, D)


@room()
def r_gym(m):
    W, D, H = 16, 18, 7
    shell(m, W, D, H, M('concrete', '#a0a0a8'), M('floor', '#808088'), CONC, None, None, (.1, .1, .11), 1.3)
    m.cyl(plain('#5a1a1a'), 0, 0, 0, 5.5, .02, n=40); m.torus(plain('#d8c8a0'), 0, 0, .02, 5.2, .05, 40, 3)
    for s in (-1, 1):
        # concenter rigs
        with m.at(s * 6.5, 5.5, 0, -s * 40):
            m.cyl(DARK, 0, 0, 0, 1.4, .3, n=20); m.torus(STEEL, 0, 0, 1.8, 1.4, .08, 24, 6, rx=90); m.torus(STEEL, 0, 0, 1.8, 1.3, .06, 24, 6, ry=90)
            m.torus(glow('#ff6030'), 0, 0, .32, 1.2, .03, 24, 4); m.box(M('leather', '#202020'), 0, 0, 1.2, .5, .2, .8, .05)
        m.solid(s * 6.5, 5.5, 2.6, 2.6)
        for k in range(3):
            y = -5 + k * 2.5; m.rod(IRONM, (s * 7, y, 2.4), (s * 7, y, H), .02, n=4); m.cyl(M('leather', '#6a2a20'), s * 7, y, 1.0, .25, 1.3, n=12, b=.05)
        m.box(DARK, s * 7.4, 2, 0, .6, 2.4, .8)
        for k in range(6): m.cyl(IRONM, s * 7.4, 1 + k * .4, .8, .12, .15, n=10)
    for y in (-5, 0, 5):
        for s in (-1, 1): strip(m, s * 3.5, y, H, 4, '#f0f0ff', 30, y == 0 and s > 0 or y == -5 and s < 0)
    screen(m, 0, D / 2 - .1, 2.5, 6, 3, 0, '#ff7040', 10)
    m.spot('a', 0, -2, 180); m.spot('b', 0, 1, 0); m.meta['arena'] = [0, 0, 6.5]
    marks(m, 0, 0, 1.2, W, D)


# ------------------------------------------------------------------ above
@room()
def r_exam(m):
    W, D, H = 14, 16, 5
    shell(m, W, D, H, M('plaster', '#f0ece4'), M('marble'), PLASTER, None, None, (.2, .2, .2), 1.2)
    for i in range(4):
        for j in range(4):
            x, y = -5.4 + i * 3.6, -4.5 + j * 3.2
            if i in (1, 2) and j in (1, 2): continue
            m.box(gloss('#e8e8e8'), x, y, .74, 1.4, .7, .05, .02); m.box(GOLD, x, y, 0, .1, .4, .74); m.box(glow('#80b0ff'), x, y, .79, .6, .4, .01)
            pod(m, x, y - .8, 180, '#8a8078'); m.solid(x, y - .3, 1.4, 1.3)
    for s in (-1, 1): vista(m, s * W / 2, 0, 1, 12, 3, -s * 90, '#d0e0ff', 25, s > 0, 6, GOLD)
    sigil(m, 0, D / 2 - .1, 3, 1.1)
    for y in (-4, 0, 4): strip(m, 0, y, H, 6, '#fff8f0', 25, y == 0)
    marks(m, 0, 0, 1.1, W, D)


@room()
def r_shuttle(m):
    W, D, H = 4.4, 10, 2.8
    shell(m, W, D, H, M('plaster', '#e8e4dc'), M('carpet', '#6a5a50'), PLASTER, None, None, (.14, .14, .15), .6)
    for s in (-1, 1):
        for k in range(5):
            y = -3.6 + k * 1.8; vista(m, s * W / 2, y, 1.1, 1.1, .7, -s * 90, '#c8dcff', 4, k == 2 and s > 0, 1, GOLD)
            if k != 2: pod(m, s * 1.5, y, 180 if k % 2 else 0, '#7a6a58')
    pod(m, -1.3, 0, 90, '#7a6a58'); pod(m, 1.3, 0, -90, '#7a6a58'); pod(m, 1.3, 1.0, -90, '#7a6a58')
    m.spot('a', -1.3, 0, 90); m.spot('b', 1.3, 0, -90); m.spot('c', 1.3, 1.0, -90)
    m.box(glow('#fff0e0'), 0, 0, H - .03, .3, 8, .03); m.light(0, 0, 2.4, '#fff0e0', 5, .6, True); m.light(0, -3, 2.4, '#fff0e0', 3, .6); m.light(0, 3, 2.4, '#fff0e0', 3, .6)
    m.meta['tight'] = 1
    marks(m, 0, -1, .6, W, D)


@room()
def r_draft(m):
    W, D, H = 30, 30, 16
    shell(m, W, D, H, M('marble', '#f0e8e0', 2), M('marble', '#c8c0b8', 2), PLASTER, None, None, (.16, .15, .14), 2.2)
    cols = ['#c02020', '#3050c0', '#e0b020', '#308040', '#8040c0', '#e0e0e0', '#e07020', '#20a0a0', '#404040', '#e060a0', '#a08060', '#80c0ff']
    for i in range(12):
        a = i * 30; 
        with m.at(rz=a):
            m.box(MARBLE, 0, 12, 0, 5, 2.5, 1.2, .05); m.box(GOLD, 0, 10.73, .9, 5, .05, .15)
            banner(m, 0, 13.2, 9, 3, 6, cols[i], '#e0c060', seed=i)
            column(m, 3.2, 13, 0, 12, .6)
    # the floating grid of candidates
    for i in range(7):
        for j in range(7):
            if (i, j) == (3, 3): continue
            x, y = (i - 3) * 2.6, (j - 3) * 2.6
            m.box(GOLD, x, y, 5.8, 1.6, 1.6, .12); m.box(glow('#ffe0a0'), x, y, 5.76, 1.2, 1.2, .04)
            for q in range(4): m.box(GOLD, x + (q % 2 - .5) * 1.55, y + (q // 2 - .5) * 1.55, 5.9, .04, .04, 2.4)
            if (i * 3 + j) % 2: crowd_seat(m, x, y, 0, 5.92)
    m.box(GOLD, 0, 0, 5.8, 1.8, 1.8, .12); m.box(glow('#ff6040'), 0, 0, 5.76, 1.4, 1.4, .04)
    for q in range(4): m.box(GOLD, (q % 2 - .5) * 1.75, (q // 2 - .5) * 1.75, 5.9, .04, .04, 2.6)
    m.meta['standing'] = 1; m.meta['steps'] = [[-.9, -.9, .9, .9, 5.92]]
    m.cyl(GOLD, 0, 0, 0, 4, .03, n=32); m.cyl(M('marble', '#403838'), 0, 0, .01, 3.7, .03, n=32)
    for k in range(6): m.light(math.cos(k) * 8, math.sin(k) * 8, 13, '#fff0d8', 160, 2, k % 3 == 0)
    m.light(0, -3, 8, '#fff0d8', 20, 1, True)
    m.cyl(glow('#fff0d8'), 0, 0, H - .1, 8, .1, n=32)
    m.spot('a', 0, 0, 0, 5.92)
    marks(m, 0, -6, 1.2, W, D)


def feast(m, x, y, L, z=.79, fine=True):
    n = int(L / 1.6)
    for i in range(n):
        yy = y - L / 2 + (i + .5) * L / n
        if fine:
            [lambda: props.fruit(m, x, yy, z, seed=i), lambda: props.roast(m, x, yy, z, 90), lambda: (props.loaf(m, x, yy, z, 1, 40, i), jug(m, x + .2, yy + .4, z, GOLD, .8))][i % 3]()
            for s in (-1, 1): plate(m, x + s * .55, yy, z); props.goblet(m, x + s * .4, yy + .3, z)
        else:
            (props.loaf(m, x, yy, z, 1.1, 30 * i, i) if i % 2 else bowl(m, x, yy, z, WOOD, '#6a4a2a', 1.3)); tankard(m, x + .4, yy + .3, z, BRONZE); tankard(m, x - .4, yy - .2, z, IRONM)


@room()
def r_banquet(m):
    W, D, H = 16, 22, 8
    shell(m, W, D, H, M('marble'), M('marble', '#d8d0c8'), M('plaster', '#f4ece0'), None, None, (.18, .17, .15), 1.4)
    for s in (-1, 1):
        x = s * 4.5
        tbl(m, x, 2, 1.6, 12, cover='#f0ece4'); m.box(cloth('#8a1414'), x, 2, .79, .4, 12.06, .006); feast(m, x, 2, 11.5)
        for k in range(7):
            y = -3.2 + k * 1.7
            for q in (-1, 1):
                f = -q * 90; chair(m, x + q * 1.25, y, f, GOLD, '#8a1414', 1.3)
                if (k + q + s) % 3: crowd_seat(m, x + q * 1.25, y, f)
                m.box(glow('#ffc060'), x + q * .8, y, 1.5, .02, .4, .08)
        for y in (-6, 0, 6): column(m, s * 7.4, y, 0, H, .45)
        for y in (-3, 3, 9): vista(m, s * W / 2, y, 1.5, 3, 5, -s * 90, '#e0e8ff', 30, False, 2, GOLD)
    for y in (-5, 1, 7):
        m.torus(GOLD, 0, y, 6, 1.6, .08, 28, 5); m.torus(glow('#ffe0a0'), 0, y, 5.9, 1.6, .05, 28, 4); m.rod(GOLD, (0, y, 6), (0, y, H), .04, n=5)
        m.light(0, y, 5.5, '#ffe8c8', 60, 1, y != 1)
    banner(m, 0, D / 2 - .1, 7, 3.5, 5.5, '#8a1414', '#e0b040'); doorway(m, 0, -D / 2, 180, 3, 4, WOOD, GOLD)
    rug(m, 0, 2, 3, 14, '#8a1a1a')
    m.spot('s1', -1.6, 5, 60); m.spot('s2', 1.6, 8, -40)
    marks(m, 0, -6.5, 1.1, W, D)


@room()
def r_suite(m):
    W, D, H = 9, 9, 4.2
    shell(m, W, D, H, M('plaster', '#f0e4d4'), M('boards', '#e0c0a0'), PLASTER, None, MARBLE, (.1, .09, .08), .8)
    vista(m, 0, D / 2, .6, 5, 3, 0, '#ffd0a0', 25, True, 3, GOLD)
    for s in (-1, 1): m.sheet(cloth('#8a1a1a'), lambda u, v, s=s: (s * (2.6 + u * 1.0), D / 2 - .25 - .06 * math.sin(u * 20), 4 - v * 4), 12, 4)
    props.bed(m, -3.2, 1.5, 0, '#a01818', 1.8, False); m.box(GOLD, -3.2, 2.6, 1.2, 2, .1, .15)
    m.box(WOOD, -1.9, -.2, 0, .5, .5, .6); m.cyl(glow('#ffc080'), -1.9, -.2, .8, .12, .25, .08, 10); m.cyl(GOLD, -1.9, -.2, .6, .03, .2, n=6); m.light(-1.9, -.2, 1.3, '#ffc080', 4, .2)
    rug(m, .5, 0, 4.5, 4.5, '#7a1a1a')
    armchair(m, 3.2, 2.2, -60, '#c8b8a0'); armchair(m, 3.4, .2, -110, '#c8b8a0')
    m.cyl(MARBLE, 2.2, 1.3, .6, .5, .05, n=20); m.cyl(GOLD, 2.2, 1.3, 0, .06, .6, n=8); props.fruit(m, 2.2, 1.3, .65); m.solid(2.2, 1.3, .9, .9)
    screen(m, W / 2 - .1, -2.2, 1.3, 2.4, 1.4, -90, '#ff7040', 4)
    props.sideboard(m, -W / 2 + .35, -2.5, 90, 1.8)
    m.box(GOLD, 0, 0, H - .1, W, .1, .1); chandelier(m, .5, -.5, 3.4, .7, 10, .8)
    doorway(m, 0, -D / 2, 180, 1.4, 2.6, WOOD, GOLD)
    marks(m, .2, -1.2, 1, W, D)


# ------------------------------------------------------------------ the valley
@room()
def r_cell(m):
    W, D, H = 9, 9, 4.5
    shell(m, W, D, H, M('castle', '#a8a098'), M('flag', '#a09890'), CASTLE, None, None, (.05, .05, .055), .8)
    m.box(BLACK, 0, 0, H - .02, 1, 1, .02); m.box(glow('#c8d0e0'), 0, 0, H - .05, .6, .6, .03)
    m.light(0, 0, H - .5, '#d0d8f0', 16, .4, True); m.light(2.5, -2.5, 2.5, '#8090b0', 3, 1)
    doorway(m, 0, D / 2, 0, 1.6, 2.6, PLATE, CASTLE)
    for s in (-1, 1): m.torus(IRONM, s * (W / 2 - .05), 1, 1.6, .12, .02, 10, 4, ry=90)
    m.torus(GOLD, 0, .8, .02, .03, .008, 10, 4)
    m.spot('a', 0, -1.4, 180); m.spot('b', 0, 1.4, 0); m.spot('c', 1.6, 3.2, -20); m.meta['arena'] = [0, 0, 3.8]
    marks(m, 0, 0, 1.2, W, D)


@room()
def r_hall(m):
    """The war hall of Castle Mars."""
    W, D, H = 16, 26, 9
    st = M('castle', '#c0b0a8')
    shell(m, W, D, H, st, M('flag', '#b0a8a0'), PLANK, None, None, (.06, .055, .055), 1.3, .5)
    for i in range(6):
        y = -11 + i * 4.4
        m.box(TIMBER, 0, y, H - .6, W, .4, .6)
        for s in (-1, 1):
            m.box(st, s * (W / 2 - .3), y, 0, .7, 1, H); m.beam(TIMBER, (s * (W / 2 - .5), y, H - 3), (s * (W / 2 - 3), y, H - .5), .3)
            if i < 5:
                win(m, s * W / 2, y + 2.2, 4.5, -s * 90, .7, 2.6, '#a0b0d0', 14)
                if i % 2 == 0: banner(m, s * (W / 2 - .7), y, 7, 1.5, 3.6, '#8a1414', '#d8b050', -s * 90, .2, i + s)
                torch(m, s * (W / 2 - .1), y + 2.2, 2.4, -s * 90, 10, i == 2 and s > 0 or i == 3 and s < 0)
    # dais, the Primus's chair and the golden hand over the war map
    m.box(M('flag', '#c0b8b0'), 0, 10.5, 0, 12, 5, .4); m.box(M('flag', '#c0b8b0'), 0, 7.7, 0, 8, .6, .2)
    m.meta['steps'] = [[-6, -13, 6, -8, .4]]
    m.box(gloss('#141416'), 0, D / 2 - .15, 2.5, 6, .3, 4.5, .05)
    m.sheet(M('holo', '#c08040'), lambda u, v: ((u - .5) * 5, D / 2 - .32, 2.8 + v * 2.4), 1, 1, two=False)
    with m.at(0, D / 2 - .4, 6.1):
        m.box(GOLD, 0, 0, -.4, .7, .15, .7, .06)
        for k in range(4): m.box(GOLD, -.27 + k * .18, 0, .3, .14, .12, .55 - abs(k - 1.5) * .08, .04)
        m.box(GOLD, -.5, 0, -.2, .14, .12, .45, .04, ry=-40)
    with m.at(0, 11.6, .4): chair(m, 0, 0, 0, M('wood', '#806050'), '#8a1414', 2.2)
    m.solid(0, 11.6, 1, 1)
    for s in (-1, 1): torch(m, s * 4.2, D / 2, 3, 0, 14, s > 0)
    hearth(m, -W / 2, -4.4, 90, 3, 2, H, M('ashlar', '#b0a8a0'), 1.2, 30)
    # long tables down the sides leave the floor open
    for s in (-1, 1):
        x = s * 5.6; y0 = 2.5 if s < 0 else 0; L = 7 if s < 0 else 12
        tbl(m, x, y0, 1.3, L, mat=TIMBER); feast(m, x, y0, L, .78, False)
        for q in (-1, 1): bench_(m, x + q * 1.05, y0, L, 90)
        for k in range(3): candle(m, x, y0 - L / 3 + k * L / 3 + .4, .78, i=2)
    for k in range(5): crowd_seat(m, 4.55, -4.5 + k * 2.2, 90); crowd_seat(m, 6.65, -3.6 + k * 2.1, -90)
    crowd_seat(m, -4.55, 4.5, -90); crowd_seat(m, -6.65, 1.5, 90)
    # war table
    m.box(M('ashlar', '#a09890'), 0, 5.2, .8, 3, 1.6, .15, .03); m.box(M('ashlar', '#a09890'), 0, 5.2, 0, 2, .8, .8); m.solid(0, 5.2, 3, 1.6)
    m.box(plain('#b8a888'), 0, 5.2, .95, 2.6, 1.3, .01)
    for k in range(8): m.cyl(plain(['#a01c14', '#2a4a9a', '#c89a20', '#2a6a3a'][k % 4]), -1 + (k * .37) % 2, 4.8 + (k * .23) % .8, .96, .04, .1, n=6)
    m.rod(IRONM, (-1, 5.5, .99), (1, 5.4, .99), .025, n=5); m.ball(IRONM, 1.1, 5.4, 1.02, .08, sub=1)
    for y in (-6, 1): chandelier(m, 0, y, 6, 1.5, 30, 3)
    doorway(m, 0, -D / 2, 180, 3, 4, PLANK, CASTLE)
    # a stone trough
    m.box(ASHLAR, 6.8, -10, 0, 1, 2.4, .8, .04); m.box(M('pool'), 6.8, -10, .78, .7, 2.1, .03)
    m.spot('top', 0, 9.6, 0, .4); m.spot('s1', -2.5, -7, 60); m.spot('s2', -4.55, 1.2, -90); m.spot('s3', 2.8, 3.5, -70)
    m.spot('start', 0, -10, 180); m.spot('far', 0, 6.8, 0); m.meta['arena'] = [0, 4, 4.2]
    marks(m, 0, -2, 1.2, W, D)


@room()
def r_cave(m):
    W, D, H = 8, 8, 3.6
    cavern(m, W, D, H, M('rock', '#b0a8a0'), M('dirt', '#a09890'), 11, (.04, .04, .05), .7, .14)
    campfire(m, 0, .8, 12)
    m.rod(TIMBER, (-.8, .8, 0), (-.7, .8, 1), .03, n=4); m.rod(TIMBER, (.8, .8, 0), (.7, .8, 1), .03, n=4); m.rod(TIMBER, (-.8, .8, .95), (.8, .8, .95), .02, n=4)
    m.ball(gloss('#6a3414'), 0, .8, .95, .14, (1.8, 1, 1), 2, jit=.1)
    props.pelt(m, -1.6, -.6, 1.4, 2.2, 0, '#8a8078', .06, 20, 1); props.pelt(m, 1.6, -.4, 1.4, 2, 0, '#6a5a4a', .06, -20, 2); props.pelt(m, 0, 2.8, 2, 1.4, 0, '#a09890', .05, 5, 3)
    for i in range(8): m.rod(BARK, (2.8 + (i % 4) * .18, 2, .09 + (i // 4) * .16), (2.8 + (i % 4) * .18, 3, .09 + (i // 4) * .16), .09, n=6)
    sack(m, -2.8, 2.2, 0, 30, '#6a5a48'); bowl(m, -.8, -.3, 0, WOOD); m.box(STEEL, 2.4, -2, 0, .5, .35, .3, .03)
    # daylight at the mouth
    m.wall(glow('#8098c0'), [(-1.3, 0), (1.3, 0), (1, 1.8), (0, 2.4), (-1, 1.8)], .2, 0, -5.0)
    m.light(0, -3.8, 1.5, '#90a8e0', 5, .6, True)
    m.spot('a', -1.4, -.6, 110); m.spot('b', 1.4, -.3, -100)
    marks(m, 0, -1.5, 1, W, D)


@room()
def r_olympian(m):
    W, D, H = 20, 30, 12
    shell(m, W, D, H, M('marble', '#ffffff', 1.5), M('marble', '#e8e0d8', 1.5), M('plaster', '#fff4e0'), None, None, (.18, .17, .15), 1.8, .5)
    for i in range(6):
        y = -12.5 + i * 5
        for s in (-1, 1):
            column(m, s * 7, y, 0, H, .6); m.solid(s * 7, y, 1.4, 1.4)
            if i < 5: vista(m, s * W / 2, y + 2.5, 2, 3, 7, -s * 90, '#d8e4ff', 50, i == 2 and s > 0, 2, GOLD)
        m.box(GOLD, 0, y, H - .4, W, .5, .4)
    # a floor of condensed air over the abyss
    m.cyl(gloss('#1a2434'), 0, 0, 0, 5, .02, n=40); m.torus(GOLD, 0, 0, .02, 5, .1, 40, 4); m.torus(GOLD, 0, 0, .02, 3, .05, 32, 4)
    for k in range(12): m.box(GOLD, math.cos(k * .5236) * 4, math.sin(k * .5236) * 4, 0, 2, .06, .03, rz=k * 30)
    for i, y in enumerate((-9, 9)):
        for s in (-1, 1): screen(m, s * 4.5, y, 1.2, 2.4, 1.5, -s * 60, ['#60c0ff', '#ffc060'][(i + (s > 0)) % 2], 5); m.cyl(GOLD, s * 4.5, y, 0, .3, 1.1, .15, 10); m.solid(s * 4.5, y, .8, .8)
    m.box(MARBLE, 0, 13, 0, 10, 4, .6); m.stairs(MARBLE, 0, 9.9, 0, 6, 3, .2, .37)
    with m.at(0, 13.5, .6): chair(m, 0, 0, 0, GOLD, '#e8e0d0', 2.6)
    sigil(m, 0, D / 2 - .2, 7.5, 2.4); m.solid(0, 13, 10, 4)
    for s in (-1, 1):
        banner(m, s * 6, D / 2 - .15, 10.5, 2.5, 7, '#e8e0d0', '#d8a030', seed=s)
        m.lathe(GOLD, [(0, 0), (.4, 0), (.15, .3), (.1, 1.2), (.6, 1.5), (.6, 1.6), (0, 1.5)], s * 5.5, -5, n=14); m.fx('fire', s * 5.5, -5, 1.6, .8); m.light(s * 5.5, -5, 2.4, '#ffb060', 12, .3, False, True); m.solid(s * 5.5, -5, 1, 1)
    for y in (-8, 0, 8): m.light(0, y, 10, '#fff0d8', 120, 2, y != 8); m.torus(glow('#ffe8c0'), 0, y, H - .5, 2.5, .1, 32, 4)
    doorway(m, 0, -D / 2, 180, 4, 6, GOLD, MARBLE)
    m.spot('far', 0, 8.5, 0); m.meta['arena'] = [0, 0, 6.5]
    marks(m, 0, -1, 1.3, W, D)
