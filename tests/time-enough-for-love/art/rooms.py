# Furnished interiors with light baked per vertex. The entrance is at -Y, the focus toward +Y.
from reg import *
from props import *
import props


def room(): return model(1, False)


def shell(m, W, D, H, wall, floor, ceil=None, beams=None, wains=None, amb=(.05, .05, .06), grid=.7, bounce=.4):
    m.grid = grid; m.amb = amb; m.bounce = bounce
    m.meta['room'] = [W / 2, D / 2, H]
    t = .4
    m.box(floor, 0, 0, -t, W + 2 * t, D + 2 * t, t, -1)
    m.box(ceil or wall, 0, 0, H, W + 2 * t, D + 2 * t, t, -1)
    modern = wains is not None and wains.tex == 'gloss'
    trim = gloss('#5a626a') if modern else IRONM if wains is not None and wains.tex == 'rust' else WOOD
    def run(mat, z, t_, h):
        # a moulding carried round all four walls
        for s in (-1, 1): m.box(mat, s * (W / 2 - t_ / 2), 0, z, t_, D, h, .012); m.box(mat, 0, s * (D / 2 - t_ / 2), z, W, t_, h, .012)
    for s in (-1, 1):
        m.box(wall, s * (W / 2 + t / 2), 0, 0, t, D, H, -1); m.box(wall, 0, s * (D / 2 + t / 2), 0, W + 2 * t, t, H, -1)
        if wains:
            m.box(wains, s * (W / 2 - .03), 0, 0, .06, D, 1.2, -1); m.box(wains, 0, s * (D / 2 - .03), 0, W, .06, 1.2, -1)
    if wains: run(trim, 1.2, .11, .08); run(trim, 0, .09, .14)
    else: run(trim, 0, .04, .18)
    if trim is WOOD: run(trim, H - .16, .08, .16); run(trim, H - .06, .16, .06)
    if beams:
        n = int(D // 2.2)
        for i in range(n + 1): m.box(beams, 0, -D / 2 + .3 + i * (D - .6) / n, H - .35, W, .28, .35)


def win(m, x, y, z, rz=0, w=1, h=1.8, c='#a8c0e8', i=10, live=False, curtain=None, frame=WOOD, kind='pane', bars=True):
    """A window on the inside of a wall, facing -Y in its own frame."""
    with m.at(x, y, 0, rz):
        m.sheet(M(kind, c), lambda u, v: ((u - .5) * w, -.03, z + v * h), 1, 1, two=False)
        for s in (-1, 1): m.box(frame, s * w / 2, -.1, z - .05, .12, .2, h + .1, .015)
        for k in (0, 1): m.box(frame, 0, -.12, z - .1 + k * (h + .1), w + .3, .26, .1, .015)
        m.box(frame, 0, -.18, z - .14, w + .4, .36, .06, .015)
        if bars and w > .7: m.box(frame, 0, -.07, z, .05, .06, h)
        n = max(1, round(h / .9)) if bars else 1
        for k in range(1, n): m.box(frame, 0, -.07, z + h * k / n, w, .06, .05)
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
    {'chair': chair, 'arm': armchair, 'lounge': lounge}.get(kind, lambda m, x, y, rz: stool(m, x, y))(m, x, y, face, **k)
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




def panel_light(m, x, y, H, w=1.6, d=1.6, i=14, live=False, c='#e8f0ff'):
    m.box(glow(c), x, y, H - .04, w, d, .04); m.light(x, y, H - .6, c, i, .5, live)
    for s in (-1, 1): m.box(STEEL, x + s * (w / 2 + .03), y, H - .07, .06, d + .12, .07); m.box(STEEL, x, y + s * (d / 2 + .03), H - .07, w, .06, .07)


def strip(m, W, D, z, c='#4080c0'):
    for s in (-1, 1): m.box(glow(c), s * (W / 2 - .02), 0, z, .04, D, .05); m.box(glow(c), 0, s * (D / 2 - .02), z, W, .04, .05)


def slider(m, x, y, rz=0, w=1.8, h=2.5):
    with m.at(x, y, 0, rz):
        m.box(gloss('#8a949c'), 0, -.05, 0, w, .1, h, .02); m.box(DARK, 0, -.1, 0, .03, .02, h)
        for s in (-1, 1): m.box(WHITE, s * (w / 2 + .1), -.1, 0, .2, .2, h + .2, .04)
        m.box(WHITE, 0, -.1, h, w + .4, .2, .2, .04); m.box(glow('#40c080'), w / 2 + .35, -.05, 1.2, .1, .05, .2)


def ribs(m, W, D, H, step=2.5, mat=None):
    mat = mat or gloss('#b8c0c4'); n = int(D / step)
    for i in range(n + 1):
        y = -D / 2 + .2 + i * (D - .4) / n
        for s in (-1, 1): m.box(mat, s * (W / 2 - .1), y, 0, .2, .3, H, .04)
        m.box(mat, 0, y, H - .2, W, .3, .2, .04)


def cam(m, k, p, t):
    f = lambda v: [v[0], v[2], -v[1]]
    m.meta.setdefault('cams', {})[k] = [f(p), f(t)]


# ------------------------------------------------------------------ Secundus
@room()
def r_clinic(m):
    W, D, H = 10, 10, 3.8
    shell(m, W, D, H, M('plaster', '#d0d8dc'), M('tiles', '#c8ccd0', .6), M('plaster', '#e0e4e8'), None, gloss('#7a98a4'), (.16, .17, .18), .7)
    ribs(m, W, D, H); strip(m, W, D, 3.3)
    win(m, 0, D / 2, 1.3, 0, 5, 1.8, '#b8d0f0', 26, True, frame=WHITE, bars=False)
    for x in (-.85, .85): m.box(WHITE, x, D / 2 - .08, 1.3, .08, .12, 1.8)
    medbed(m, -3.6, 2.2, 0)
    # the scanner arch over the bed
    m.torus(WHITE, -3.6, 2.4, 1.0, 1.1, .14, 32, 8, rx=90); m.torus(glow('#50b0ff'), -3.6, 2.4, 1.0, .95, .03, 32, 5, rx=90)
    monitor(m, -W / 2 + .05, .2, 1.4, 90, 1.4, .8, '#50e0b0'); monitor(m, -W / 2 + .05, 4.0, 1.6, 90, .8, .6)
    desk(m, W / 2 - .6, 2.5, -90, 2.4, .8, '#50c0ff', gloss('#c8d0d4'), 1)
    # the recorder that chatters
    with m.at(3.6, -.8, 0, -70):
        m.box(WHITE, 0, 0, 0, .8, .6, 1.0, .06, seg=2); monitor(m, 0, -.1, 1.05, 0, .6, .4, '#ffb060', 15)
        m.sheet(plain('#f0f0e8'), lambda u, v: ((u - .5) * .4, -.31 - v * .5, .8 - v * .8 + .03 * math.sin(v * 20)), 2, 12)
        m.ball(glow('#ff4030'), .3, -.2, 1.03, .04, sub=1); m.solid(0, 0, .8, .6)
    m.cyl(M('carpet', '#6a7a88'), 0, .8, 0, 2.4, .015, n=40)
    seat(m, 'seat1', -1.3, 1.0, 100, 'lounge', c='#6a7a8a'); seat(m, 'seat2', 1.3, 1.0, -100, 'lounge', c='#8a6a5a')
    roundtable(m, 0, 1.9, .4, .6, WHITE); cup(m, -.15, 1.8, .6); cup(m, .15, 1.95, .6); jug(m, 0, 2.1, .6, SILVER, .7)
    plant(m, 4.2, 4.3, 1.4, 1); plant(m, -4.2, -4.2, 1.3, 2)
    for x in (-2, 2):
        for y in (-2, 2): panel_light(m, x, y, H, 1.4, 1.4, 10, x > 0 and y < 0)
    slider(m, 0, -D / 2, 180)
    m.spot('far', 0, -4.0, 180); m.spot('c', 2.6, -1.8, -120); m.spot('d', -2.4, -1.6, 120)
    m.spot('a', -1.0, -.8, 90); m.spot('b', 1.0, -.6, -90)
    marks(m, 0, -.8, 1, W, D)


@room()
def r_ward(m):
    """A long clinic floor to sneak through."""
    W, D, H = 16, 30, 4.2
    shell(m, W, D, H, M('plaster', '#c8d4d8'), M('tiles', '#b0b8c0', .7), M('plaster', '#d8dce0'), None, gloss('#6a8a98'), (.14, .15, .17), 1.1)
    ribs(m, W, D, H, 3.75); strip(m, W, D, 3.6)
    cover = []
    for i, (x, y) in enumerate(((-4, -7), (4, -3), (-4, 2), (4, 6.5), (-3.5, 10.5), (0.5, -10.5))):
        # a bank of equipment to hide behind
        with m.at(x, y, 0, 0 if i % 2 else 90):
            m.box(WHITE, 0, 0, 0, 2.6, 1.0, 1.7, .08, seg=2); m.box(gloss('#6a8a98'), 0, 0, 0, 2.64, 1.04, .3)
            for s in (0, 180):
                with m.at(rz=s): monitor(m, -.5, -.52, .9, 0, 1.0, .55, '#50e0b0' if i % 2 else '#50b0ff'); m.box(glow('#ffb050'), .7, -.51, 1.2, .5, .02, .06)
            m.solid(0, 0, 2.6, 1.0)
        cover.append([x, -y])
    m.meta['cover'] = cover
    for s in (-1, 1):
        for k in range(4):
            y = -11 + k * 7.5 + (1.5 if s > 0 else 0)
            if y > 13: continue
            medbed(m, s * (W / 2 - 1.3), y, 90 if s < 0 else -90)
            monitor(m, s * (W / 2 - .05), y + 1.6, 1.5, -s * 90, 1, .6, '#50e0b0')
    for y in (-11, -4, 3, 10): panel_light(m, 0, y, H, 3, 1, 22, y in (-4, 3))
    slider(m, 0, -D / 2, 180, 2.4); slider(m, 0, D / 2, 0, 2.4)
    win(m, -4.5, D / 2, 1.2, 0, 3, 2, '#a8c0e8', 14, frame=WHITE, bars=False); win(m, 4.5, D / 2, 1.2, 0, 3, 2, '#a8c0e8', 14, frame=WHITE, bars=False)
    m.spot('t1', -6.5, -4, -90); m.spot('t2', 6.5, 3.5, 90); m.spot('t3', -1, 13.5, 180)
    m.spot('a', -1, -12.5, 150); m.spot('b', .6, -11.6, -60); m.spot('c', 1.4, -13.2, -110)
    marks(m, 0, -12, 1, W, D)


# ------------------------------------------------------------------ Mars
@room()
def r_mars(m):
    W, D, H = 12, 10, 4
    shell(m, W, D, H, M('adobe', '#c88a68'), M('metal', '#a89888'), M('metal', '#8a8078'), IRONM, M('rust'), (.08, .06, .05), .8)
    for s in (-1, 1):
        m.tube(BRONZE, [(s * (W / 2 - .2), -5, 3.3), (s * (W / 2 - .2), 5, 3.3)], .1, 8); m.tube(IRONM, [(s * (W / 2 - .25), -5, 3.0), (s * (W / 2 - .25), 5, 3.0)], .14, 8)
    # bar
    m.box(M('rust', '#c0a090'), -1.5, 2.8, 0, 7, .7, 1.05, .03); m.box(WOOD, -1.5, 2.8, 1.05, 7.3, .95, .08, .02); m.solid(-1.5, 2.8, 7, .9)
    m.rod(BRONZE, (-5, 2.3, .25), (2, 2.3, .25), .03, n=6)
    bottles(m, -1.5, D / 2 - .2, 1.2, 6, 0, 3)
    m.box(glow('#c06030'), -1.5, D / 2 - .1, 2.75, 6, .05, .06); m.light(-1.5, D / 2 - 1, 2.6, '#ff9050', 8, .8)
    for k in range(5):
        stool(m, -4.2 + k * 1.4, 1.9, .7, IRONM); tankard(m, -4.2 + k * 1.4 + .2, 2.7, 1.13, STEEL)
    # portholes onto the red desert
    for y in (-2.5, 1.5):
        with m.at(-W / 2, y, 2.0, 90):
            m.sheet(M('pane', '#e08a58'), lambda u, v: (math.cos(u * 6.283) * .8 * v, -.04, math.sin(u * 6.283) * .8 * v), 20, 2, two=False, uvr=(.3, .3, .7, .7))
            m.torus(BRONZE, 0, -.08, 0, .85, .1, 28, 6, rx=90); m.light(0, -1, 0, '#ff9060', 8, .5)
    # stage
    m.box(PLANK, 4, 3.3, 0, 3.6, 3, .3); m.meta['steps'] = [[2.2, -4.8, 5.8, -1.8, .3]]
    with m.at(0, 0, .3): stool(m, 4.3, 3.8)
    m.sheet(cloth('#7a2a24'), lambda u, v: (2.2 + u * 3.7, D / 2 - .15 - .06 * math.sin(u * 40), 3.6 - v * 3.3), 40, 3, uvr=(0, 0, 4, 3))
    m.light(3.5, 1.5, 3.2, '#ffc890', 10, .3, True)
    seats = []
    for i, (x, y) in enumerate(((-3.8, -1.8), (3.8, -1.5), (-1.5, -3.4))):
        roundtable(m, x, y, .6, .76, WOOD, IRONM); tankard(m, x + .2, y, .76, STEEL); bottle(m, x - .2, y + .1, .76, '#6a3a14'); candle(m, x, y - .25, .76, i=1.5)
        for a in (200, 320):
            cx, cy = x + math.cos(rad(a)) * 1.0, y + math.sin(rad(a)) * 1.0; f = face_to(cx, cy, x, y)
            stool(m, cx, cy)
            if i < 2: seats.append([round(cx, 2), 0, round(-cy, 2), round(rad(f), 3)])
    m.meta['seats'] = seats
    for x, y in ((-3, 0), (0, -1.5), (3.5, -1.5)): lamp(m, x, y, 3.0, '#ffb070', 9, x == 0, 1)
    barrel(m, 5.3, -4.2); crate(m, -5.3, -4.3); crate(m, -5.3, 4.3, 0, .7)
    slider(m, 1.5, -D / 2, 180)
    m.spot('a', .2, -.4, 100); m.spot('b', 2.0, .2, -80)
    marks(m, 1, 0, 1, W, D)


# ------------------------------------------------------------------ ship
@room()
def r_bridge(m):
    W, D, H = 11, 10, 3.6
    shell(m, W, D, H, M('metal', '#b0b8c0'), M('floor', '#a0a8b0'), gloss('#4a5058'), None, gloss('#3a4048'), (.1, .11, .13), .7)
    ribs(m, W, D, H, 2.5, gloss('#5a626c')); strip(m, W, D, 1.32, '#3060c0')
    win(m, 0, D / 2, 1.3, 0, 8.5, 1.9, '#6080ff', 0.1, frame=DARK, kind='stars', bars=False)
    for x in (-2.2, 2.2): m.box(DARK, x, D / 2 - .1, 1.3, .15, .2, 1.9)
    m.light(0, D / 2 - 1.2, 2, '#7090ff', 12, 1.5, True)
    desk(m, -2.6, 3.9, 0, 3, .9, '#50b0ff', seed=1); desk(m, 2.6, 3.9, 0, 3, .9, '#ffb060', seed=2)
    lounge(m, -2.6, 2.8, 180, '#4a4a50'); lounge(m, 2.6, 2.8, 180, '#4a4a50')
    desk(m, W / 2 - .6, .5, -90, 3, .8, '#60e0a0', seed=3)
    # chart table
    m.cyl(gloss('#3a4048'), 3.0, -2.6, 0, .5, .9, .8, 20); m.cyl(glow('#2050a0'), 3.0, -2.6, .9, .75, .02, n=24); m.solid(3.0, -2.6, 1.5, 1.5)
    m.ball(glow('#ffb050'), 3.0, -2.6, 1.4, .1, sub=2)
    for k, r in enumerate((.3, .45, .6)): m.torus(glow('#4080ff'), 3.0, -2.6, 1.4, r, .006, 32, 3); m.ball(glow('#80c0ff'), 3.0 + math.cos(k * 2) * r, -2.6 + math.sin(k * 2) * r, 1.4, .04, sub=1)
    # medical couch along the port side
    medbed(m, -3.4, -.6, 0, '#6a8aa0')
    monitor(m, -W / 2 + .05, -.6, 1.5, 90, 1.6, .8, '#50e0b0')
    m.box(WHITE, -4.8, 1.4, 0, .6, 1.2, 1.0, .05); m.solid(-4.8, 1.4, .6, 1.2)
    m.torus(glow('#50b0ff'), -3.4, -.6, H - .1, .8, .04, 28, 4)
    for y in (-2.5, 1): panel_light(m, 0, y, H, 2.5, .5, 12, y > 0, '#d8e4ff')
    m.light(-3.2, -.6, 2.8, '#e8f0ff', 6, .5)
    slider(m, 0, -D / 2, 180)
    m.spot('bedA', -3.4, -.6, 0, .67); m.spot('byBed', -2.2, -.2, -90)
    m.spot('a', -.6, .8, 160); m.spot('b', .9, 1.2, -110); m.spot('c', -2.1, -1.4, -70); m.spot('d', -1.6, .9, -50); m.spot('e', -1.2, -2.6, -110)
    m.meta['bedCams'] = [[[-.2, 1.9, 2.6], [-3.0, .9, .5]], [[-.4, 1.7, -2.2], [-3.0, .9, .7]]]
    marks(m, 0, 0, 1, W, D)


# ------------------------------------------------------------------ Top Dollar
@room()
def r_bank(m):
    W, D, H = 11, 11, 4.6
    shell(m, W, D, H, M('plaster', '#d8c8a8'), M('boards', '#c0a080'), M('plaster', '#e0d8c8'), WOOD, PANEL, (.12, .11, .1), .8)
    # teller counter with brass bars
    m.box(PANEL, -1.5, 1.5, 0, 7.5, .7, 1.1); m.box(MARBLE, -1.5, 1.5, 1.1, 7.7, .9, .07, .02); m.solid(-1.5, 1.5, 7.5, .8)
    for k in range(50):
        x = -5.2 + k * .15
        if k % 16 in range(6, 10): continue
        m.rod(BRONZE, (x, 1.6, 1.17), (x, 1.6, 2.1), .012, n=4)
    m.box(WOOD, -1.5, 1.6, 2.1, 7.5, .1, .12)
    for x in (-5.2, 2.2): m.box(WOOD, x, 1.6, 1.1, .12, .12, 1.1)
    # vault
    m.box(M('blocks', '#a8a8a0'), 2.5, D / 2 - .3, 0, 4.5, .6, 3.6)
    m.cyl(BLACK, 2.5, D / 2 - .58, 1.5, 1.2, .05, n=32, rx=90); m.torus(STEEL, 2.5, D / 2 - .65, 1.5, 1.3, .15, 32, 6, rx=90)
    with m.at(3.9, D / 2 - .8, 1.5, -70):
        m.cyl(STEEL, -1.3, 0, 0, 1.25, .4, n=32, rx=90, b=.05); m.torus(BRONZE, -1.3, -.5, 0, .5, .05, 20, 5, rx=90)
        for k in range(3): m.cbox(BRONZE, -1.3, -.5, 0, 1.0, .05, .05, ry=k * 60)
        for k in range(12): a = k * .5236; m.cyl(BRONZE, -1.3 + math.cos(a) * 1.05, -.4, math.sin(a) * 1.05, .05, .06, n=6, rx=90)
    m.box(GOLD, 2.3, D / 2 - .66, .6, .3, .1, .1)
    shelf(m, -3.5, D / 2 - .25, 0, 2.4, 2.6, 12); shelf(m, -1, D / 2 - .25, 0, 2, 2.6, 13)
    tbl(m, -2.5, 3.4, 1.8, .9); books(m, -3, 3.4, .78, 4); papers(m, -2.2, 3.4, .78)
    # the banker's desk out front
    tbl(m, 3.8, -1.5, 1.0, 1.8); m.box(M('leather', '#2e4a30'), 3.7, -1.5, .78, .4, .55, .05); m.box(plain('#e0d8c0'), 3.7, -1.5, .83, .36, .5, .01)
    for k in range(5): m.cyl(GOLD, 4.0, -2.1 + k * .07, .78, .025, .03 + k * .015, n=8)
    chair(m, 4.7, -1.5, -90, seat='#2e4a30')
    for y in (-3.5, -.5): win(m, -W / 2, y, 1.1, 90, 1.3, 2.4, '#e8e0c8', 22, y > -1)
    win(m, W / 2, 2, 1.1, -90, 1.3, 2.4, '#e8e0c8', 16)
    potbelly(m, -4.6, -4.6, H); picture(m, W / 2, -1.5, 1.8, -90, 1.6, 1.1, 3)
    m.box(WOOD, -4.9, -2, .4, .5, 2, .06); m.box(WOOD, -5.1, -2, .4, .06, 2, .6)
    for x in (-2, 2): lamp(m, x, -1.5, 3.4, '#ffe0b0', 10, x > 0, 1.2)
    doorway(m, 0, -D / 2, 180, 1.8, 2.8, WOOD, WOOD)
    m.spot('a', 1.6, -.6, -100); m.spot('b', -.6, -.8, 95); m.spot('c', -1.4, .2, 110)
    marks(m, .5, -.8, 1, W, D)


# ------------------------------------------------------------------ Kansas City
@room()
def r_poolhall(m):
    W, D, H = 12, 14, 4
    shell(m, W, D, H, M('plaster', '#a89878'), M('boards', '#b09880'), M('panel', '#c0a080'), WOOD, PANEL, (.07, .06, .05), .8)
    for i, (x, y) in enumerate(((-3, -3.5), (3, -3.5), (-3, 1.5))):
        pooltable(m, x, y, 0, i)
        m.rod(BRONZE, (x, y - .8, 2.1), (x, y + .8, 2.1), .02, n=5)
        for k in (-.7, 0, .7):
            m.lathe(gloss('#1e5a3a'), [(.05, .2), (.25, .02), (.26, 0)], x, y + k, 1.85, 16); m.ball(glow('#ffd090'), x, y + k, 1.88, .07, sub=1)
            m.rod(IRONM, (x, y + k * 1.1, 2.05), (x, y + k * 1.1, H), .01, n=4)
        m.light(x, y, 1.7, '#ffd8a0', 9, .5, i == 2)
    # cue rack
    m.box(WOOD, -W / 2 + .08, -1, .3, .12, 2.4, 1.6)
    for k in range(12): m.rod(RAW, (-W / 2 + .18, -2.1 + k * .2, .3), (-W / 2 + .18, -2.1 + k * .2, 1.8), .015, .008, 5)
    # the quiet corner
    rug(m, 2.8, 4.2, 4.5, 4, '#6a2a24')
    tbl(m, 2.8, 4.2, .8, .8, h=.74); chessboard(m, 2.8, 4.2, .74, .55)
    seat(m, 'seat1', 1.95, 4.2, 90, seat='#5a2a20'); seat(m, 'seat2', 3.65, 4.2, -90, seat='#5a2a20')
    lamp(m, 2.8, 4.2, 2.5, '#ffc080', 9, True, 1.5)
    shelf(m, 2.8, D / 2 - .25, 0, 3, 2.4, 21); armchair(m, 5.2, 6.2, -40, '#5a3a2a')
    # counter
    m.box(PANEL, -3.5, 5.2, 0, 4, .7, 1.05); m.box(WOOD, -3.5, 5.2, 1.05, 4.2, .9, .07); m.solid(-3.5, 5.2, 4, .8)
    bottles(m, -3.5, D / 2 - .2, 1.3, 3.5, 0, 8, 2)
    m.box(BRONZE, -4.5, 5.2, 1.12, .4, .4, .35, .04)
    for y in (-4, 0, 4): picture(m, W / 2, y, 1.8, -90, 1.3, .9, y + 9); sconce(m, W / 2, y + 1.6, 2.3, -90, 4)
    for x in (-3.5, 3.5): win(m, x, -D / 2, 1.2, 180, 2.2, 1.8, '#5068a0', 4)
    doorway(m, 0, -D / 2, 180, 1.6, 2.6, WOOD, WOOD)
    potbelly(m, 5.2, -6.2, H)
    m.spot('a', -1.4, 1.2, 80); m.spot('b', .6, 1.6, -100)
    cam(m, 'pool', (.5, -1.8, 2.4), (-3, 1.5, .8)); cam(m, 'chess', (2.8, 1.6, 1.7), (2.8, 4.2, .95))
    marks(m, -.4, 1.4, 1, W, D)


@room()
def r_office(m):
    W, D, H = 8, 7, 3.4
    shell(m, W, D, H, M('planks', '#c8b898'), M('boards', '#b0a088'), PLANK, TIMBER, None, (.12, .115, .1), .6)
    for x in (-2.2, 2.2): win(m, x, D / 2, 1.1, 0, 1.2, 1.6, '#d8e0e8', 18, x > 0)
    win(m, -W / 2, 0, 1.1, 90, 1.2, 1.6, '#d8e0e8', 12)
    # the captain's desk
    m.box(WOOD, 0, 1.4, .72, 2.0, 1.0, .06, .015)
    for s in (-1, 1): cabinet(m, s * .7, 1.4, 180, .55, .72, WOOD, 3)
    m.box(WOOD, 0, .95, .3, 1, .04, .42); m.solid(0, 1.4, 2, 1)
    papers(m, -.3, 1.4, .78, 6); papers(m, .4, 1.3, .78, 3, 2); books(m, .75, 1.65, .78, 3, 4)
    m.box(cloth('#3a5a3a'), 0, 1.4, .78, .7, .5, .005)
    m.cyl(BRONZE, -.75, 1.65, .78, .08, .35, .02, 10); m.cyl(gloss('#1e5a3a'), -.9, 1.65, 1.15, .07, .3, n=10, ry=90)
    m.box(EBONY, .3, 1.75, .78, .15, .15, .1); m.rod(EBONY, (.2, 1.75, .93), (.4, 1.75, .93), .025, n=6)
    chair(m, 0, 2.3, 0, seat='#4a3a28')
    # map of the front
    m.box(WOOD, 0, D / 2 - .04, 1.3, 2.2, .06, 1.5); m.box(plain('#c8bc98'), 0, D / 2 - .08, 1.4, 2.0, .02, 1.3)
    r = random.Random(3); p = V((-.9, D / 2 - .1, 1.6))
    for k in range(12):
        q = p + V((.15, 0, r.uniform(-.05, .2) - (p.z - 2) * .2)); m.rod(plain('#a02020'), p, q, .012, n=4); m.rod(plain('#2040a0'), p - V((0, 0, .08)), q - V((0, 0, .08)), .012, n=4); p = q
    for k in range(3): cabinet(m, W / 2 - .35, -.5 + k * .9, -90, .8, 1.5)
    # flag in the corner
    m.cyl(WOOD, -3.4, 2.9, 0, .025, 2.6, n=6); m.cyl(BRONZE, -3.4, 2.9, 0, .2, .08, .1, 10)
    m.sheet(cloth('#ffffff'), lambda u, v: (-3.4 + u * .5, 2.9 - u * .3 + .05 * math.sin(u * 15), 2.5 - v * 1.5), 13, 6, shade=lambda u, v: (.15, .2, .5) if u < .5 and v < .4 else ((.7, .1, .1) if int(u * 13) % 2 else (.9, .9, .9)))
    potbelly(m, 3.2, -2.6, H); tbl(m, -3.3, -2.2, .8, 1.4); m.box(EBONY, -3.3, -2.2, .78, .35, .4, .15, .02); chair(m, -2.6, -2.2, -90)
    lamp(m, 0, 0, 2.7, '#ffe0b0', 8, True, .7)
    doorway(m, 0, -D / 2, 180, 1.1, 2.2, PLANK, TIMBER)
    m.spot('a', -.3, -.6, 170); m.spot('b', 1.5, .6, -50)
    marks(m, .5, 0, 1, W, D)
