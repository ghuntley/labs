# Furnished interiors with light baked per vertex. The entrance is at -Y, the focus toward +Y.
from reg import *
from props import *
from nature import palm_tree


def room(): return model(1, False)


def shell(m, W, D, H, wall, floor, ceil=None, amb=(.08, .08, .09), grid=.8, bounce=.45, skip='', trim=None):
    """skip names walls left out: n (+Y), s, e (+X), w."""
    m.grid = grid; m.amb = amb; m.bounce = bounce
    m.meta['room'] = [W / 2, D / 2, H]
    t = .4
    m.box(floor, 0, 0, -t, W + 2 * t, D + 2 * t, t)
    if 'c' not in skip: m.box(ceil or M('plaster', '#f0f0f0'), 0, 0, H, W + 2 * t, D + 2 * t, t)
    for k, x, y, w, d in (('e', W / 2 + t / 2, 0, t, D), ('w', -W / 2 - t / 2, 0, t, D), ('n', 0, D / 2 + t / 2, W + 2 * t, t), ('s', 0, -D / 2 - t / 2, W + 2 * t, t)):
        if k in skip: continue
        m.box(wall, x, y, 0, w, d, H)
        if trim: m.box(trim, x * (1 - (t + .03) / (W + t)) if k in 'ew' else 0, y * (1 - (t + .03) / (D + t)) if k in 'ns' else 0, 0, .04 if k in 'ew' else W, D if k in 'ew' else .04, .12)


def glaze(m, W, D, H, side='n', z0=.6, z1=None, wall=None, frame=DARK, step=2.5, span=None):
    """A wall that is mostly open window, so the real sky shows through."""
    z1 = z1 or H - .3; wall = wall or PLASTER
    L, (x, y, rz) = {'n': (W, (0, D / 2, 0)), 's': (W, (0, -D / 2, 180)), 'e': (D, (W / 2, 0, -90)), 'w': (D, (-W / 2, 0, 90))}[side]
    span = span or L
    with m.at(x, y, 0, rz):
        m.box(wall, 0, .2, 0, L + .8, .4, z0); m.box(wall, 0, .2, z1, L + .8, .4, H - z1)
        if span < L:
            for s in (-1, 1): m.box(wall, s * (span / 2 + (L - span) / 4 + .2), .2, z0, (L - span) / 2 + .4, .4, z1 - z0)
        n = max(1, round(span / step))
        for i in range(n + 1): m.box(frame, -span / 2 + i * span / n, .1, z0, .1, .16, z1 - z0)
        m.box(frame, 0, .05, z0 - .04, span + .1, .3, .08); m.box(frame, 0, .1, z1 - .06, span, .16, .08)


def win(m, x, y, z, rz=0, w=1.4, h=1.6, c='#c8dcff', i=10, live=False, curtain=None, frame=WHITE, kind='pane', bars=True):
    with m.at(x, y, 0, rz):
        m.quad(M(kind, c), 0, -.03, z, w, h)
        for s in (-1, 1): m.box(frame, s * w / 2, -.06, z - .04, .08, .12, h + .08)
        for k in (0, 1): m.box(frame, 0, -.07, z - .06 + k * (h + .04), w + .16, .16, .08)
        if bars:
            m.box(frame, 0, -.05, z, .04, .05, h); m.box(frame, 0, -.05, z + h / 2, w, .05, .04)
        if curtain:
            m.rod(DARK, (-w / 2 - .6, -.18, z + h + .2), (w / 2 + .6, -.18, z + h + .2), .015, n=6)
            for s in (-1, 1):
                m.sheet(cloth(curtain), lambda u, v, s=s: (s * (w / 2 + .55 - u * .65), -.18 - .04 * math.sin(u * 25), z + h + .2 - v * min(h + .8, z + h + .15)), 16, 4, uvr=(0, 0, 1, 3))
        if i: m.light(0, -.9, z + h / 2, c, i, .6, live)


def doorway(m, x, y, rz=0, w=1.1, h=2.2, mat=None, frame=WHITE, slide=False):
    with m.at(x, y, 0, rz):
        if slide:
            m.box(DARK, 0, -.04, 0, w + .4, .1, h + .2, .03)
            for s in (-1, 1): m.box(mat or M('hullp', '#c0c8d0'), s * w / 4, -.1, 0, w / 2 - .02, .06, h, .02)
            m.box(glow('#40e0a0'), w / 2 + .35, -.05, 1.2, .12, .06, .2); m.box(glow('#60c0ff'), 0, -.1, h + .08, w, .04, .05)
            return
        m.box(mat or gloss('#e8e4dc'), 0, -.04, 0, w, .08, h)
        for z0, hh in ((.2, .8), (1.2, .8)): m.box(mat or gloss('#e8e4dc'), 0, -.09, z0, w - .3, .03, hh, .01)
        for s in (-1, 1): m.box(frame, s * (w / 2 + .05), -.06, 0, .1, .12, h + .1)
        m.box(frame, 0, -.06, h, w + .2, .12, .1); m.ball(CHROME, w * .38, -.14, 1.0, .035, sub=1)


def face_to(x, y, tx, ty): return math.degrees(math.atan2(tx - x, -(ty - y)))


def marks(m, cx=0, cy=0, gap=1.0, W=8, D=8, rot=0):
    """Default conversation cluster and spread spots."""
    P = {'a': (-gap, 0), 'b': (gap, 0), 'c': (-gap * .7, 1.4), 'd': (gap * .7, 1.4), 'e': (gap * 2.1, -.9), 'f': (-gap * 2.1, -.9), 'g': (0, 2.3)}
    c, s = math.cos(rad(rot)), math.sin(rad(rot))
    for n, (x, y) in P.items():
        X, Y = cx + x * c - y * s, cy + x * s + y * c
        if n not in m.marks: m.spot(n, X, Y, face_to(X, Y, cx - .3 * s, cy + .3 * c))
    for i, (x, y) in enumerate([(-.6, .5), (.6, .5), (-.6, -.4), (.6, -.4)]):
        if f's{i + 1}' not in m.marks: m.spot(f's{i + 1}', x * W / 2, y * D / 2, face_to(x, y, 0, 0))
    if 'start' not in m.marks: m.spot('start', 0, -D / 2 + 1.2, 180)
    if 'end' not in m.marks: m.spot('end', 0, -D / 2 + .7, 0)
    if 'far' not in m.marks: m.spot('far', 0, D / 2 - 1.2, 0)


def sit(m, n, x, y, face, kind='chair', **k):
    """Furnish a seat for whoever is cast seated on mark n."""
    if kind == 'chair': chair(m, x, y, face, **k)
    elif kind == 'pod': pod_chair(m, x, y, face, **k)
    elif kind == 'arm': armchair(m, x, y, face, **k)
    elif kind == 'stool': stool(m, x, y, **k)
    elif kind == 'lawn': lawn_chair(m, x, y, face)
    m.seat(n, x, y, face, k.get('z', 0) if kind == 'none' else 0)


def route(m, *pts): m.meta['route'] = [[round(x, 2), round(-y, 2)] for x, y in pts]


# ------------------------------------------------------------------ the moon
@room()
def r_cabin(m):
    """Shuttle cabin with a long window down each side."""
    W, D, H = 5.2, 14, 2.7
    shell(m, W, D, H, M('hullp', '#e4e6ea', .6), M('carpet', '#4a5470'), gloss('#e8eaee'), (.1, .1, .12), .6, skip='ew')
    for s in 'ew': glaze(m, W, D, H, s, .85, 1.95, M('hullp', '#e4e6ea', .6), WHITE, 1.4, 11)
    m.meta['open'] = 1
    for s in (-1, 1):
        m.box(WHITE, s * 2.15, 0, 2.15, .9, 12, .5, .12, seg=2); m.box(lit('#a8c8ff'), s * 1.68, 0, 2.3, .03, 11.5, .05)
        m.box(lit('#fff0e0'), s * .6, 0, H - .03, .25, 12, .03)
    for y in (-4, 0, 4): m.light(0, y, 2.3, '#e8eeff', 5, .6, y == 0)
    m.light(1.8, 0, 1.5, '#a0c0ff', 4, .6, True)
    def seat(x, y, n=None):
        with m.at(x, y, 0, 180):
            f = cloth('#3c4c8c')
            m.box(DARK, 0, 0, 0, .3, .4, .3); m.rbox(f, 0, 0, .32, .56, .55, .16, .06); m.rbox(f, 0, .3, .4, .56, .14, .85, .06, rx=-10)
            m.rbox(cloth('#e8e8f0'), 0, .36, 1.05, .36, .1, .2, .04, rx=-10)
            for s in (-1, 1): m.rbox(gloss('#c0c4cc'), s * .31, .02, .62, .06, .45, .05, .02, 8)
            m.quad(M('screen', '#4080ff'), 0, .47, .85, .3, .2, rz=180)
        if n != '-': m.seat(n, x, y, 180)
    cast = {(1, 1): 'b', (0, 1): 'c', (1, -1): 'a', (1, -2): 'd', (0, -1): 'e', (2, 1): 'f'}
    for row in range(-3, 4):
        y = row * 1.5 - .5
        for col in (-2, -1, 1, 2):
            x = math.copysign(1.05 if abs(col) == 1 else 1.75, col); n = cast.get((row, col))
            seat(x, y, n or (None if row in (-2, 3) and (row + col) % 2 else '-'))
    doorway(m, 0, D / 2, 0, 1.4, 2.1, slide=True); doorway(m, 0, -D / 2, 180, 1.4, 2.1, slide=True)
    m.cam('wide', (1.2, 2.6, 1.5), (30, 14, -6)); m.cam('out', (14, -16, 3), (0, 10, -4)); m.cam('rite', (-.2, 2.9, 1.75), (.3, .6, 1.45)); m.mark('focus', .2, 1.4, 1.6)
    m.spot('a', 0, .8, 180); m.spot('b', .3, 1.5, 0)
    marks(m, 0, 0, .4, W, D)


@room()
def r_terminal(m):
    W, D, H = 16, 64, 9
    shell(m, W, D, H, M('hullp', '#b8bcc8', 1.5), M('terrazzo', '#d8d8e0', 1.5), M('hullp', '#8088a0', 2), (.1, .1, .14), 2.0)
    r = random.Random(2)
    for i in range(8):
        y = -28 + i * 8
        for s in (-1, 1):
            m.tube(WHITE, curve([(s * 7.6, y, 0), (s * 7.4, y, 5), (s * 5, y, 8.2), (0, y, 8.8)], 5), .3, 8)
            if i < 7:
                c = NEON[(i + (s > 0) * 3) % 6]
                screen(m, s * 7.9, y + 4, 2.2, 5.5, 3.4, -s * 90, c)
                m.light(s * 5.5, y + 4, 4, c, 22, 1, i % 3 == 0)
                # soot-streaked vents under the glamour
                m.box(M('shutter', '#606060', .5), s * 7.95, y + 4, .3, .1, 3, 1.2); m.box(plain('#18181a'), s * 7.97, y + 4, 1.5, .06, 2.4, .5)
        m.box(lit('#c8d8ff'), 0, y + 4, H - .05, 3, 5, .05); m.light(0, y + 4, 7.5, '#d0dcff', 30, 1.5)
        m.box(glow('#ffc040'), 0, y + 4, 0, .15, 6, .01)
    for y, x in ((-14, -4.5), (2, 4.5), (14, -4.5)):
        m.cyl(WHITE, x, y, 0, .7, 4, .6, 16); m.cyl(M('pulse', '#ff40c0'), x, y, 1.5, .72, 1.6, n=16); m.solid(x, y, 1.3, 1.3)
    for y in (-20, -6, 8):
        for k in range(4): chair(m, 6.2, y + k * .6, -90, '#e08030')
        m.solid(6.2, y + .9, .6, 2.6)
    # baggage claim
    m.rbox(STEEL, 0, 27, 0, 9, 3.5, .5, .2, 16); m.rbox(plain('#202024'), 0, 27, .5, 8.4, 2.9, .08, .03, 16); m.rbox(WHITE, 0, 27, .5, 6, 1, .6, .1)
    for i in range(9): m.rbox(gloss(r.choice(NEON + ['#404048'])), r.uniform(-3.8, 3.8), 27 + r.choice((-1, 1)) * 1.0, .58, .6, .4, .3, .06, rz=r.uniform(0, 90))
    m.solid(0, 27, 9, 3.5); screen(m, 0, D / 2 - .1, 3.5, 10, 3, 0, '#ffb020'); m.light(0, 25, 5, '#ffc860', 40, 1, True)
    doorway(m, 0, -D / 2, 180, 4, 3, slide=True)
    m.spot('start', 0, -27, 180); m.spot('a', -.8, -24, 160); m.spot('b', .9, -23.4, -150); m.spot('c', .2, -22.2, 10); m.spot('end', 0, 23.5, 180)
    route(m, (0, -26), (3, -14), (-3, -2), (3, 11), (0, 23.5))
    m.meta['crowd'] = [[-5, 5, -20, 20, 14]]
    marks(m, 0, -24, 1, W, D)


@room()
def r_hotel(m):
    W, D, H = 10, 8, 3.0
    shell(m, W, D, H, M('wallpaper', '#c8b0c8'), M('carpet', '#7a4a6a'), M('ceiling'), (.07, .06, .08), .7, trim=WOOD)
    bed(m, -3.6, 2.8, 0, '#c86a3a', 1.5, M('wood')); bed(m, -1.2, 2.8, 0, '#3a8a8a', 1.5, M('wood'))
    cabinet(m, -2.4, 3.6, 0, .6, .55, .45, WOOD); desk_lamp(m, -2.4, 3.6, .55, i=4)
    win(m, 2.4, D / 2, .9, 0, 2.6, 1.5, '#ffffff', 6, True, '#8a3a5a', DARK, 'stars', False)
    sofa(m, 3.9, -.6, -90, 2.4, '#8a7a4a')
    sit(m, 'b', 3.85, -.1, -90, 'none'); sit(m, 'c', 3.85, -1.1, -90, 'none')
    table(m, 2.6, -.6, .7, 1.2, .42, mat=gloss('#d8d0c0'), leg=CHROME)
    for i in range(4): can(m, 2.5 + (i % 2) * .2, -1 + i * .25, .42, NEON[i])
    screen(m, -W / 2 + .1, -1.2, 1.1, 2.2, 1.25, 90, '#40c060')
    # the locked cabinet
    cabinet(m, 4.6, 2.6, -90, 1.0, 1.3, .6, gloss('#5a3a6a'), CHROME); m.box(GOLD, 4.27, 2.6, .7, .05, .14, .16); m.torus(CHROME, 4.27, 2.6, .88, .05, .012, 10, 4, ry=90)
    m.spot('s1', 3.4, 2.6, 90); m.cam('rite', (1.6, 1.2, 1.5), (4.3, 2.6, .8)); m.mark('focus', 4.3, 2.6, .8)
    # room service hatch
    m.box(CHROME, -1.8, -D / 2 + .05, .9, 1, .1, .8, .02); m.box(glow('#ff60a0'), -1.8, -D / 2 + .11, 1.55, .8, .03, .06); m.quad(M('screen', '#ff60a0'), -1.8, -D / 2 + .11, 1.0, .7, .45, 180)
    m.spot('s2', -1.8, -2.9, 0)
    doorway(m, 1.5, -D / 2, 180, 1.2, 2.2, gloss('#6a4a7a'))
    r = random.Random(4)
    for i in range(5): m.rbox(cloth(r.choice(NEON)), r.choice((-4.4, 4.3, -3.5)) + r.uniform(-.2, .2), r.uniform(-3.4, -2.6) if i % 2 else .9, 0, .7, .4, .35, .12, rz=r.uniform(0, 90))
    panel_light(m, -1, -.5, H, 1.4, 1.4, '#ffe0c0', 9, True); panel_light(m, 2.5, 1.5, H, 1, 1, '#ffd0e0', 5)
    m.box(glow('#c060ff'), 0, D / 2 - .05, H - .15, W - .4, .05, .05)
    m.spot('a', .6, -.6, 100); m.spot('b', 2.0, .6, -110); m.spot('c', 1.9, -1.9, -60); m.spot('d', -2.6, .6, 60); m.spot('e', -1.6, .9, -20); m.spot('f', -2.3, -.5, 150)
    m.spot('start', 1.2, -2.6, 180); m.spot('end', 1.5, -3.2, 0)
    marks(m, 0, -.5, 1, W, D)


@room()
def r_lounge(m):
    """The Ricochet Lounge: a padded drum 9 m in radius."""
    R, H = 9, 11
    m.grid = 1.6; m.amb = (.12, .1, .16); m.bounce = .5; m.meta['room'] = [R, R, H]; m.meta['drum'] = [R, H]
    N = 16
    for i in range(N):
        a = i * 360 / N
        with m.at(rz=a):
            w = 2 * R * math.tan(math.pi / N) + .05
            for k in range(4):
                c = ['#e85a8a', '#4a8ae8', '#f0b040', '#50c0a0'][(i + k) % 4]
                if i == 0 and k == 0:
                    m.box(DARK, 0, R + .6, 0, w, .3, 2.75); m.box(lit('#ffd8a0'), 0, R + .42, 0, 2, .05, 2.4); continue
                m.box(M('rubber', c), 0, R + .15, k * 2.75, w, .3, 2.75)
            m.box(glow(NEON[i % 2]), 0, R - .02, 2.72, w, .06, .08); m.box(glow(NEON[(i + 1) % 2]), 0, R - .02, 8.2, w, .06, .08)
            if i % 2: m.torus(WHITE, 0, R - .05, 5.5 + (i % 4), 1.0, .15, 20, 6, rx=90)
    m.cyl(M('rubber', '#6a5a9a'), 0, 0, -.3, R + .5, .3, n=32); m.cyl(M('rubber', '#5a6a9a'), 0, 0, H, R + .5, .3, n=32)
    for rr, c in ((3, '#ff40a0'), (6, '#40c0ff')): m.torus(glow(c), 0, 0, .02, rr, .06, 40, 4); m.torus(glow(c), 0, 0, H - .05, rr, .1, 40, 4)
    m.cyl(lit('#fff0f8'), 0, 0, H - .1, 2, .1, n=24)
    m.light(0, 0, 8, '#ffe8f4', 90, 2, True); m.light(5, 3, 3, '#ff60c0', 25, 1); m.light(-5, -3, 4, '#60a0ff', 25, 1, True); m.light(0, 7.5, 2, '#ffc080', 10, .5)
    m.spot('far', 0, R - .8, 0); m.cam('reveal', (1.5, 3.5, 1.6), (0, R - .8, 1.3))
    marks(m, 0, -1, 1.4, 12, 12)


@room()
def r_snack(m):
    """A snack bar in a glass bubble high over the moon."""
    R, H = 8, 6
    m.grid = 1.0; m.amb = (.1, .1, .14); m.bounce = .4; m.meta['room'] = [R * .8, R * .8, H]; m.meta['open'] = 1; m.meta['round'] = R - .6
    m.cyl(M('terrazzo', '#e0d8e8'), 0, 0, -.5, R + .3, .5, n=48); m.cyl(M('hullp'), 0, 0, -6, R * .5, 5.5, R + .3, 32)
    m.lathe(WHITE, [(R, 0), (R, .7), (R + .25, .7)], n=48); m.torus(glow('#ff50b0'), 0, 0, .72, R + .1, .05, 48, 4)
    for i in range(12):
        a = i * math.pi / 6; m.tube(WHITE, [((R + .1) * math.cos(u) * math.cos(a), (R + .1) * math.cos(u) * math.sin(a), .7 + H * math.sin(u)) for u in [k / 10 * 1.5708 for k in range(11)]], .09, 6)
    for u in (.45, .9): m.torus(WHITE, 0, 0, .7 + H * math.sin(u), (R + .1) * math.cos(u), .07, 48, 4)
    m.cyl(lit('#ffe8f0'), 0, 0, H + .3, 1.5, .1, n=20)
    m.light(0, 0, 5, '#fff0f0', 45, 1.5, True); m.light(0, -5, 3, '#ff80c0', 14, 1); m.light(3, 4, 3, '#90b0ff', 12, 1, True)
    # counter at the back
    with m.at(0, -5.2, 0, 180):
        counter(m, 0, 0, 0, 5, '#ff6a3a', WHITE, '#ffd040')
        for i in range(6): m.cyl(gloss(NEON[i]), -2 + i * .8, .1, 1.06, .12, .4, n=10); m.ball(glow(NEON[i]), -2 + i * .8, .1, 1.55, .1, sub=1)
        screen(m, 0, 1.2, 2.6, 4, 1.2, 0, '#ff8030')
    for i, (x, y) in enumerate(((-4.5, 1.5), (4.6, 2.2), (-3.5, -2.5), (4, -2.4))):
        round_table(m, x, y, .5, .76, gloss(NEON[i + 1])); cup(m, x + .1, y, .76, NEON[i])
        for k in range(2):
            a = k * 180 + i * 50; px, py = x + math.cos(rad(a)) * .95, y + math.sin(rad(a)) * .95
            pod_chair(m, px, py, face_to(px, py, x, y), NEON[(i + k) % 6])
            if i != 1 or k: m.seat(None, px, py, face_to(px, py, x, y))
    round_table(m, .9, 3.6, .4, .76, WHITE); cup(m, 1.0, 3.7, .76, '#9040e0')
    sit(m, 'b', 1.75, 4.1, -60, 'pod', c='#8060e0')
    m.spot('a', -.6, 2.6, 120); m.spot('b', 1.0, 2.9, -60)
    m.spot('c', -1.8, 3.6, 100); m.spot('d', -2.2, 1.6, 120); m.spot('e', .4, 1.0, 160); m.spot('f', 2.2, 1.6, -150); m.spot('g', -3.0, 5.0, 60)
    m.cam('wide', (-.5, 1.5, 2.3), (8, 30, -6)); m.cam('rite', (.2, 2.6, 1.5), (1.6, 4.0, 1.15)); m.mark('focus', 1.3, 3.85, 1.25)
    marks(m, 0, 2, 1, 10, 10)


@room()
def r_car(m):
    """Inside an upcar. The world outside is supplied by the game."""
    m.grid = .4; m.amb = (.12, .12, .15); m.bounce = .4; m.meta['room'] = [1.5, 2.2, 1.9]; m.meta['open'] = 1; m.meta['tight'] = 1
    L = hide('#3a3440'); T = gloss('#d8d4cc')
    m.rbox(M('carpet', '#303038'), 0, 0, -.1, 2.3, 3.8, .12, .05)
    for s in (-1, 1):
        m.rbox(T, s * 1.15, 0, -.1, .14, 3.6, .85, .06); m.rbox(L, s * 1.07, 0, .55, .1, 2.6, .1, .04)
        m.box(glow('#ff8040'), s * 1.07, 0, .72, .02, 3.0, .02)
        m.tube(T, curve([(s * 1.12, 1.5, .7), (s * 1.0, 1.0, 1.3), (s * .85, .4, 1.62)], 4), .05, 6)
        m.tube(T, curve([(s * 1.12, -1.6, .7), (s * 1.0, -1.3, 1.3), (s * .85, -.9, 1.62)], 4), .08, 6)
        m.tube(T, [(s * 1.13, -.55, .7), (s * .95, -.55, 1.58)], .04, 6)
    m.rbox(cloth('#c8c4c0'), 0, -.25, 1.62, 1.8, 1.5, .06, .03)
    m.rbox(L, 0, 1.35, .45, 2.2, .6, .4, .12); m.rbox(T, 0, 1.75, .0, 2.2, .5, .8, .15)
    with m.at(0, 1.08, .86, rx=-25): m.quad(M('screen', '#30c0ff'), 0, 0, 0, 1.5, .22)
    m.torus(L, -.5, .95, .95, .17, .025, 20, 6, rx=70); m.rod(DARK, (-.5, .97, .93), (-.5, 1.2, .8), .04)
    m.rbox(L, 0, .5, 0, .25, 1.0, .5, .06); m.rod(CHROME, (0, .6, .5), (0, .68, .72), .015); m.ball(glow('#ff6020'), 0, .68, .74, .035, sub=2)
    for s, n in ((-1, 'a'), (1, 'b')):
        with m.at(s * .52, .25, 0, 180):
            f = hide('#8a5a48'); m.rbox(f, 0, 0, .22, .56, .56, .16, .07); m.rbox(f, 0, .3, .3, .56, .16, .8, .07, rx=-12); m.rbox(f, 0, .45, 1.1, .3, .12, .2, .05)
            m.box(DARK, 0, 0, 0, .4, .4, .24)
        m.seat(n, s * .52, .25, 180, -.1)
    m.rbox(hide('#8a5a48'), 0, -1.0, .22, 1.9, .56, .16, .07); m.rbox(hide('#8a5a48'), 0, -1.32, .3, 1.9, .16, .8, .07, rx=12)
    m.rbox(T, 0, -1.7, 0, 2.2, .4, .85, .1)
    m.seat('c', 0, -1.0, 180, -.1)
    m.light(0, .9, 1.3, '#80c0ff', 1.2, .3); m.light(0, -.2, 1.5, '#fff0e0', 1.5, .4, True)
    m.spot('a', -.52, .25, 180); m.spot('b', .52, .25, 180); m.spot('c', 0, -1, 180)
    m.cam('wide', (4, 6, 2), (0, 0, .8)); m.cam('rite', (0, -.75, 1.35), (0, 2, 1.0))
    marks(m, 0, 0, .5, 2, 3)


@room()
def r_club(m):
    W, D, H = 26, 26, 12
    shell(m, W, D, H, M('ribbed', '#504868', 1.5), M('granite', '#808090', 1.5), M('concrete', '#403c50', 2), (.05, .04, .09), 2.2, .4)
    m.box(M('floorfx', '#c0c0c0'), 0, 0, 0, 16, 16, .02)
    for i in range(5):
        y = -10 + i * 5
        m.box(DARK, 0, y, H - 2, W, .4, .4); m.box(DARK, 0, y, H - 1, W, .3, .3)
        for k in range(13): m.beam(STEEL, (-12 + k * 2, y, H - 1.8), (-11 + k * 2, y, H - 1.0 + (0 if k % 2 else 0)), .08)
        for k in range(4): m.cyl(M('pulse', NEON[(i + k) % 6]), -9 + k * 6, y, H - 2.4, .3, .4, .2, 10)
    for s in (-1, 1):
        for i in range(4):
            y = -9 + i * 6; m.box(M('pulse', NEON[(i * 2 + (s > 0)) % 6]), s * (W / 2 - .1), y, 1, .1, .5, 8)
            m.box(DARK, s * (W / 2 - .6), y + 3, 0, 1.2, 1.6, 3, .05)
            for z in (.8, 2.1): m.cyl(plain('#18181c'), s * (W / 2 - 1.2), y + 3, z, .5, .05, n=16, ry=-s * 90)
        m.light(s * 8, -5, 6, '#ff30a0' if s < 0 else '#30a0ff', 90, 2, True); m.light(s * 8, 6, 6, '#9040ff' if s < 0 else '#ff6030', 90, 2, True)
    # the stage and the rig the band hangs from
    m.box(EBONY, 0, 10.5, 0, 14, 4, 1.0, .05); m.box(glow('#ff2080'), 0, 8.48, .8, 14, .05, .1); m.solid(0, 10.5, 14, 4)
    screen(m, 0, D / 2 - .1, 2, 16, 7, 0, '#c040ff')
    for i in range(4):
        x = -4.5 + i * 3; z = 4.5 + (i % 2) * 1.2
        for s in (-1, 1): m.rod(STEEL, (x + s * .4, 9.5, z + 2), (x + s * .6, 9.5, H - 2), .02, n=4)
        m.meta.setdefault('hang', []).append([x, z, -9.5])
    m.light(0, 7, 8, '#e0c0ff', 80, 2, True); m.light(0, -2, 9, '#c0c8ff', 60, 2)
    for i, (x, y, z) in enumerate(((-9, 3, 3.5), (9, -2, 4.5), (-8.5, -7, 5), (8.5, 6, 3.2))):
        m.cyl(EBONY, x, y, z, 1.8, .3, n=24); m.torus(M('pulse', NEON[i]), x, y, z + .15, 1.82, .06, 24, 4)
    counter(m, -11, -10.5, 135, 4, '#201830', EBONY, '#20e0ff')
    doorway(m, 0, -D / 2, 180, 3, 3, slide=True)
    m.spot('far', 3, 6.5, -20); m.spot('g', -6, 6.5, 40)
    m.meta['crowd'] = [[-8, 8, -7, 7, 26]]
    route(m, (6, 5), (-6, 3), (5, -6), (-5, -8))
    marks(m, 0, -3, 1.1, W, D)


@room()
def r_ward(m):
    """A five-walled hospital ward."""
    R, H = 7.5, 3.6
    m.grid = .9; m.amb = (.13, .14, .15); m.bounce = .5; m.meta['room'] = [R * .78, R * .78, H]; m.meta['round'] = R * .78
    wall, fl = M('plaster', '#d8e8e4'), M('lino', '#c8d8d8')
    pts = ngon(R, 5, 90 + 36)
    m.prism(fl, pts, .3, z=-.3); m.prism(M('ceiling', '#f0f4f4'), pts, .3, z=H)
    apo = R * math.cos(math.pi / 5); side = 2 * R * math.sin(math.pi / 5)
    for i in range(5):
        a = 90 + i * 72  # wall i faces inward; wall 0 is at +Y
        with m.at(rz=a - 90):
            m.box(wall, 0, apo + .2, 0, side + .6, .4, H); m.box(gloss('#7ab0b0'), 0, apo - .02, 0, side, .04, 1.0); m.box(WHITE, 0, apo - .05, 1.0, side, .08, .08)
            if i == 0:
                picture(m, 'boat', 0, apo, 1.3, 1.3, frame=OAK); m.spot('s1', 0, apo - 1.6, 180)
                win(m, -2.6, apo, 1.2, 0, 1.4, 1.5, '#ffffff', 5, kind='stars', bars=False); win(m, 2.6, apo, 1.2, 0, 1.4, 1.5, '#ffffff', 5, kind='stars', bars=False)
            elif i in (1, 4):
                for k, x in enumerate((-1.8, 1.8)):
                    float_bed(m, x, apo - 1.4); monitor(m, x + 1.0, apo - .5, 1.4, -20)
                    m.cyl(WHITE, x - 1.0, apo - .5, 0, .25, .7, n=12); cup(m, x - 1.0, apo - .5, .7, '#e8b040', .8)
                    if i == 1 and k == 0: m.spot('bedC', x, apo - 1.4, 0, .64)
                    if not (i == 1 and k == 0): m.rbox(cloth('#a8c8d8'), x, apo - 1.75, .6, 1.0, 1.4, .08, .03)
                m.rod(STEEL, (-3.6, apo - 2.6, 2.6), (3.6, apo - 2.6, 2.6), .02, n=5)
                m.sheet(cloth('#a8d0c8'), lambda u, v: (u * .1 + .05 * math.sin(u * 30), apo - .1 - u * 2.4, 2.6 - v * 2.2), 20, 3, uvr=(0, 0, 3, 3))
                if i == 4: m.spot('s3', 0, apo - 3.0, 180)
            elif i == 2:
                picture(m, 'chart', -1.5, apo, 1.1, 1.5, frame=STEEL); m.mark('focus', -1.5, apo - .05, 1.85)
                T_ = m.stack[-1]; m.cam('rite', T_ @ V((-.6, apo - 3.6, 1.6)), T_ @ V((-1.5, apo, 1.85)))
                cabinet(m, 1.8, apo - .35, 0, 2, 1.0, .6, WHITE, STEEL); screen(m, 1.8, apo - .1, 1.5, 1.4, .8, 0, '#40c0a0')
                m.spot('s2', 1.8, apo - 1.7, 180)
            else:
                doorway(m, 0, apo, 0, 2.2, 2.4, slide=True); m.spot('far', 0, apo - 1.0, 0); m.spot('end', 1.5, apo - 1.2, 0); m.spot('g', -1.8, apo - 1.6, 20)
            panel_light(m, 0, apo * .55, H, 1.6, .5, '#eef6ff', 9, i in (0, 2, 3))
    m.torus(lit('#e0f0ff'), 0, 0, H - .05, 1.5, .08, 30, 4); m.light(0, 0, 3, '#f0f8ff', 10, 1, True)
    m.light(-1.5, 1.5, 1.6, '#50ff90', 1.5, .3)
    # a loose ring of chairs
    ring = {'a': 200, 'b': 290, 'c': 20, 'd': 80, 'e': 140}
    for n, ang in ring.items():
        x, y = math.cos(rad(ang)) * 2.3, math.sin(rad(ang)) * 2.3 - .3; f = face_to(x, y, 0, -.3)
        sit(m, n, x, y, f, 'pod', c='#70b8c0')
        m.spot(n, x * .62, (y + .3) * .62 - .3, f)
    m.spot('start', 0, -1.6, 180)
    marks(m, 0, 0, 1, 9, 9)


@room()
def r_garden(m):
    """A hospital corridor that ends at the window of a dead terrarium."""
    W, D, H = 12, 44, 7
    m.grid = 1.6; m.amb = (.1, .11, .13); m.bounce = .45; m.meta['room'] = [W / 2, D / 2, H]; m.meta['open'] = 1
    wall, fl = M('plaster', '#dce6ea'), M('lino', '#c0ccd4')
    # corridor from y=-22 to y=8, 4.4 wide and 3.4 high; then a gallery
    m.box(fl, 0, 0, -.4, W, D, .4)
    for s in (-1, 1):
        m.box(wall, s * 2.4, -7, 0, .4, 30, 3.4); m.box(gloss('#6aa0b8'), s * 2.18, -7, .9, .05, 30, .12)
        m.solid(s * 4.2, -7, 4, 30)
        for i in range(5):
            y = -19 + i * 6 + (s > 0) * 2.5
            if y < 7: doorway(m, s * 2.2, y, -s * 90, 1.6, 2.3, slide=True)
        m.box(wall, s * (W / 2 + .2), 15, 0, .4, 14, H); m.box(wall, s * 4.1, 7.8, 0, 3.8, .4, H)
    m.box(wall, 0, -22.2, 0, 5, .4, 3.4); m.box(M('ceiling'), 0, -7, 3.4, 5.2, 30, .3); m.box(wall, 0, 7.8, 3.4, 5, .4, H - 3.4)
    m.box(M('ceiling'), 0, 15, H, W, 14.4, .3)
    for i in range(6): panel_light(m, 0, -20 + i * 5, 3.4, .8, 2, '#e8f4ff', 7, i % 2 == 0)
    # the uptube
    m.cyl(clear('#80c0ff'), 0, 6, 0, 1.6, 3.4, n=20, cap=False)
    for z in (.05, 3.3): m.torus(glow('#60c0ff'), 0, 6, z, 1.6, .06, 24, 4)
    # gallery window
    m.box(wall, 0, D / 2, 0, W, .4, .5); m.box(wall, 0, D / 2, H - .6, W, .4, .6)
    for i in range(5): m.box(DARK, -W / 2 + i * W / 4, D / 2, .5, .14, .2, H - 1.1)
    m.box(STEEL, 0, D / 2 - .5, 1.0, W, .06, .06)
    m.light(0, 19, 4, '#a8c0ff', 40, 2, True); m.light(0, 12, 6, '#e0e8ff', 14, 1)
    for s in (-1, 1): m.rbox(cloth('#5a7a90'), s * 5.3, 14, 0, .7, 4, .45, .08); m.solid(s * 5.3, 14, .7, 4)
    # the terrarium beyond
    cy = D / 2 + 13
    m.cyl(M('concrete', '#909090'), 0, cy, -3, 13, 2.6, n=40); m.cyl(M('mud', '#8a8a8a'), 0, cy, -.45, 12.6, .1, n=40)
    r = random.Random(7)
    for i in range(16):
        a = i * math.pi / 8; top = 1.5 if not (1.2 < a < 2.6) else r.uniform(.5, .9)
        if 1.2 < a < 2.6 and i % 2: top = .4
        m.tube(STEEL, [(12.8 * math.cos(u) * math.cos(a), cy + 12.8 * math.cos(u) * math.sin(a), -.4 + 13 * math.sin(u)) for u in [k / 10 * top for k in range(11)]], .12, 5)
    for u in (.3, .65): m.torus(STEEL, 0, cy, -.4 + 13 * math.sin(u), 12.8 * math.cos(u), .1, 40, 4)
    crack = V((-3, cy + 2, 12))
    for i in range(160):
        a, d = r.uniform(0, 6.28), 11 * math.sqrt(r.random()); base = V((math.cos(a) * d, cy + math.sin(a) * d, -.4))
        L = r.uniform(3, 10); to = (crack - base).normalized(); ph = r.uniform(0, 6)
        def f(u, v, base=base, L=L, to=to, ph=ph):
            p = base + to * L * v + V((math.sin(v * 6 + ph) * .4 * v, math.cos(v * 5 + ph) * .4 * v, 0))
            w = .1 * (1 - v * .8) + (.16 if int(v * 14) % 3 == 0 else 0) * (1 - v)
            return p + V(((u - .5) * 2 * w, (u - .5) * w, 0))
        m.sheet(M('vine', r.choice(['#8a8478', '#a09888', '#6e6a64'])), f, 1, 14)
    for i in range(6):
        a = i * 1.1; tips = []
        grow(m, r, (math.cos(a) * 7, cy + math.sin(a) * 6, -.5), (0, 0, 1), 2.5, .18, 2, tips, .6, 3, M('bark', '#8a8a8a'), .6, 6)
    m.spot('start', 0, -20, 180); m.spot('a', -1.0, 19.8, 120); m.spot('b', 1.0, 20.0, -120); m.spot('far', .5, -15, 0)
    route(m, (0, -20), (1, -8), (0, 6), (-.9, 19.6))
    m.cam('reveal', (-2.5, 15.5, 1.8), (0, cy, 5))
    marks(m, 0, 18, 1, W, D)


# ------------------------------------------------------------------ home
def wains(m, W, D, h=1.0, mat=PANEL):
    for s in (-1, 1):
        m.box(mat, s * (W / 2 - .02), 0, 0, .04, D, h); m.box(mat, 0, s * (D / 2 - .02), 0, W, .04, h)
        m.box(WHITE, s * (W / 2 - .04), 0, h, .06, D, .06); m.box(WHITE, 0, s * (D / 2 - .04), h, W, .06, .06)


def cove(m, W, D, H, c):
    for s in (-1, 1): m.box(glow(c), s * (W / 2 - .04), 0, H - .08, .04, D - .2, .04); m.box(glow(c), 0, s * (D / 2 - .04), H - .08, W - .2, .04, .04)


def stair(m, x, y, rz=0, w=1.2, n=12, mat=OAK):
    """A flight climbing toward +Y from (x, y)."""
    with m.at(x, y, 0, rz):
        m.stairs(mat, 0, 0, 0, w, n, .2, .3)
        for s in (-1, 1):
            m.beam(WOOD, (s * w / 2, 0, 1.1), (s * w / 2, n * .3, 1.1 + n * .2), .06)
            for i in range(0, n, 2): m.box(WHITE, s * w / 2, i * .3 + .15, i * .2, .04, .04, 1.1)
        m.solid(0, n * .15 + .3, w, n * .3 - .6)


@room()
def r_bedroom(m):
    W, D, H = 7, 6.4, 3.0
    shell(m, W, D, H, M('plaster', '#a8b8d8'), M('carpet', '#6a7088'), M('plaster'), (.08, .08, .1), .6, trim=WHITE)
    bed(m, -2.4, 1.9, 0, '#2c5fb8', 1.5, WHITE)
    m.spot('bed', -2.4, 1.8, 0, .55)
    cabinet(m, -1.2, 2.85, 0, .55, .55, .45, WHITE); desk_lamp(m, -1.3, 2.9, .55, i=3); can(m, -1.05, 2.75, .55, '#40a050')
    win(m, 1.2, D / 2, .8, 0, 2.6, 1.7, '#ffffff', 10, True, '#3a4a7a')
    # desk under the window
    table(m, 1.2, 2.75, 1.8, .7, .76, mat=WHITE, leg=CHROME); chair(m, 1.3, 2.15, 170, '#ff6020')
    m.box(gloss('#303038'), .7, 2.8, .76, .3, .2, .2, .03); m.ball(glow('#30c0ff'), 1.8, 2.85, .86, .1, sub=2)
    screen(m, -W / 2 + .1, -.8, 1.2, 1.0, 1.3, 90, '#ff5020')
    screen(m, W / 2 - .1, .8, 1.2, 1.8, 1.0, -90, '#3080ff')
    cabinet(m, W / 2 - .3, .8, -90, 1.8, .8, .5, WHITE)
    shelf(m, W / 2 - .25, -1.8, -90, 1.4, 1.8, 'goods', WHITE, 2)
    rug(m, .2, -.3, 3, 2.4, '#3a6ab0', '#e8e8f0')
    m.ball(cloth('#e06030'), -2.6, -1.6, .3, .5, (1, 1, .7), 3, jit=.1, seed=2, flat=-.3)
    r = random.Random(3)
    for i in range(5): m.rbox(cloth(r.choice(['#e8e8e8', '#c04040', '#4060a0'])), r.uniform(-3, -1.5), r.uniform(.2, .6), 0, .4, .3, .06, .03, 8, rz=r.uniform(0, 90))
    doorway(m, 1.6, -D / 2, 180)
    cove(m, W, D, H, '#4080ff')
    panel_light(m, 0, 0, H, 1, 1, '#fff0e0', 6, True)
    m.spot('a', -.4, .4, 40); m.spot('b', 1.2, -1.6, -140)
    m.cam('rite', (.6, -1.2, 1.6), (1.2, 3.2, 1.5)); m.cam('wide', (2.4, -2.4, 1.9), (-1.5, 1.8, 1.0)); m.mark('focus', .3, 1.0, 1.6)
    marks(m, 0, -.3, 1, W, D)


@room()
def r_home(m):
    W, D, H = 16, 12, 3.6
    shell(m, W, D, H, M('plaster', '#e8dcc8'), M('laminate'), M('plaster'), (.08, .075, .07), .9, trim=WHITE)
    # family room on the left
    hearth(m, -4, D / 2, 0, 1.8, 1.1, H, i=10)
    screen(m, -4, D / 2 - .72, 1.75, 2.0, 1.1, 0, '#e08040')
    rug(m, -4, 2.6, 5, 4, '#b08868', '#e8dcc8')
    sofa(m, -4, 1.0, 180, 2.8, '#8a9aa8')
    sit(m, 'a', -4.7, 1.05, 180, 'none'); sit(m, 'b', -3.3, 1.05, 180, 'none')
    sit(m, 'c', -6.6, 3.0, 100, 'arm', c='#a86a50')
    table(m, -4, 2.8, 1.4, .7, .42, mat=WOOD); bowl(m, -4, 2.8, .42, '#f0f0f0', '#d8a040')
    floor_lamp(m, -6.0, 1.0, i=5, live=True); plant(m, -7.3, 5.2, s=1.6, seed=1); plant(m, -1.6, 5.4, s=1.3, seed=2)
    win(m, -W / 2, 3.0, .9, 90, 2.4, 1.9, '#ffffff', 12, True, '#c8b8a0')
    win(m, -W / 2, -2.5, .9, 90, 2.4, 1.9, '#ffffff', 8, False, '#c8b8a0')
    # dining on the right
    tx, ty = 4, 1.5
    rug(m, tx, ty, 4.5, 3.6, '#6a7a8a', '#d8d8d0')
    table(m, tx, ty, 2.4, 1.1, .76, mat=gloss('#f0ece4'), leg=gloss('#d8d4cc'))
    for n, dx, dy, f in (('a', -.6, -.85, 180), ('b', .6, -.85, 180), ('d', .6, .85, 0), ('e', -.6, .85, 0), ('c', 1.6, 0, -90)):
        chair(m, tx + dx, ty + dy, f, '#e8e0d0'); m.meta.setdefault('table', {})[n] = [round(tx + dx, 2), 0, round(-(ty + dy), 2), round(rad(f), 3)]
        plate(m, tx + dx * (.75 if dx > 1 else 1), ty + dy * .38, .76, ['#c88a40', '#70a040', '#c05030'][ord(n) % 3])
    bowl(m, tx, ty, .76, '#f0f0f0', '#80b050', 1.8)
    lamp(m, tx, ty, 2.1, i=9, live=True, drop=1.5, r=.35)
    win(m, tx, D / 2, .8, 0, 3.2, 2.1, '#ffffff', 12, True, '#c8b8a0')
    cabinet(m, W / 2 - .3, 1.5, -90, 2.4, .9, .5, WOOD, M('marble')); screen(m, W / 2 - .1, 1.5, 1.4, 1.8, 1.1, -90, '#e0a060', WOOD)
    # kitchen run
    cabinet(m, W / 2 - .35, -3.6, -90, 4, .92, .6, WHITE, M('granite'))
    cabinet(m, 4.5, -3.4, 0, 2.6, .95, .9, gloss('#5a7088'), M('marble'))
    for i in range(3): stool(m, 3.7 + i * .8, -2.6, '#e8e0d0')
    for i in range(2): lamp(m, 3.9 + i * 1.2, -3.4, 2.3, i=4, drop=1.3)
    # stairs up the back wall between the rooms
    stair(m, .6, 1.6, 0, 1.3, 14)
    m.box(plain('#302820'), .6, D / 2 - .02, 2.6, 1.3, .04, 1.0)
    doorway(m, -1.5, -D / 2, 180, 1.6, 2.4, gloss('#6a3a2a'))
    panel_light(m, -4, -2.5, H, 1.4, 1.4, '#fff0e0', 8); panel_light(m, 0, -1, H, 1.2, 1.2, '#fff0e0', 8, True); panel_light(m, -4, 3, H, 1.2, 1.2, '#fff0e0', 6)
    m.spot('a', -3.0, -.6, 80); m.spot('b', -1.2, -.2, -100); m.spot('c', -2.4, .4, 20); m.spot('d', -1.6, -1.8, -140)
    m.spot('far', 2.0, -4.6, 180); m.spot('start', -5.5, -4.2, 120); m.spot('end', .6, 1.0, 180)
    route(m, (-5.5, -4.2), (-1.5, -3.0), (1.8, -1.6), (.6, 1.0))
    m.cam('wide', (1.5, -5, 2.2), (-3, 3, 1.2))
    marks(m, -2, -1, 1, W, D)


@room()
def r_party(m):
    W, D, H = 20, 16, 4.2
    shell(m, W, D, H, M('plaster', '#d8d0e0'), M('laminate', '#d0c0b0'), M('plaster'), (.08, .07, .09), 1.1, trim=WHITE)
    for x in (-6, 0, 6): win(m, x, D / 2, .4, 0, 4, 3.2, '#ffffff', 14, x == 0, '#6a5a8a', DARK)
    cove(m, W, D, H, '#c050ff')
    # strings of party lights
    r = random.Random(5)
    for i in range(5):
        y = -6 + i * 3
        pts = [(-W / 2 + k * 2, y + math.sin(k) * .3, H - .3 - .5 * math.sin(k / 10 * math.pi * 3) ** 2) for k in range(11)]
        m.tube(BLACK, pts, .01, 3)
        for p in pts[1:-1]: m.ball(M('pulse', r.choice(NEON)), p[0], p[1], p[2] - .08, .07, sub=1)
    # lounge and movie wall on the left
    screen(m, -W / 2 + .1, 2, 1.0, 5, 2.6, 90, '#60a0ff'); m.light(-8, 2, 2.2, '#80b0ff', 14, 1, True)
    sofa(m, -5.6, 2, -90, 3.4, '#7a6a9a'); sit(m, None, -5.65, 1.2, -90, 'none'); sit(m, None, -5.65, 2.8, -90, 'none')
    armchair(m, -7, 4.8, -40, '#c06080'); table(m, -7.2, 2, .8, 1.6, .4, mat=EBONY)
    for i in range(5): can(m, -7.2 + r.uniform(-.2, .2), 1.4 + i * .3, .4)
    m.spot('s2', -7.4, -.6, -130)
    # snack bar on the right
    counter(m, 8.6, 2.5, -90, 6, '#e8e4f0', M('marble'), '#ff40c0')
    for i in range(14): (can if i % 2 else cup)(m, 8.5 + r.uniform(-.15, .15), -.2 + i * .4, 1.06, r.choice(NEON))
    for i in range(4): bowl(m, 8.7, .3 + i * 1.4, 1.06, '#ffffff', '#e8b040', 1.6)
    shelf(m, W / 2 - .25, -3.5, -90, 3, 2.2, 'goods', WHITE, 4)
    m.spot('s1', 6.8, 4.8, 120)
    m.meta['huddle'] = [[7.2, -6.0], [6.4, -6.6], [7.4, -6.9]]
    # the open floor
    rug(m, 0, .5, 7, 7, '#5a4a7a', '#c8b8d8')
    for i, n in enumerate('abcdefg'):
        a = -90 + i * 360 / 7; x, y = math.cos(rad(a)) * 1.9, .5 + math.sin(rad(a)) * 1.9
        m.meta.setdefault('ring', {})[n] = [round(x, 2), 0, round(-y, 2), round(rad(face_to(x, y, 0, .5)), 3)]
    m.mark('focus', 0, .5, .05); m.cam('rite', (1.2, -3.2, 2.6), (0, .5, .4))
    stair(m, -8.8, -7.2, 0, 1.4, 14)
    doorway(m, 4, -D / 2, 180, 2, 2.6, gloss('#4a3a6a'))
    for x, y in ((-9, 7), (9, 7), (9, -7), (3, 7.2)): plant(m, x, y, s=1.8, seed=int(x))
    for i, (x, y) in enumerate(((-3, 4), (3, 4), (-3, -4), (3, -4))): m.light(x, y, 3.4, ['#ff90d0', '#90b0ff', '#ffc090', '#c090ff'][i], 14, 1, i % 3 == 0)
    m.light(0, 0, 3.5, '#fff0f0', 12, 1.5, True)
    m.spot('a', -.9, .2, 100); m.spot('b', 1.1, .6, -100); m.spot('c', -1.6, 2.6, 60); m.spot('d', 1.8, 2.8, -50)
    m.spot('e', 3.6, -3.2, -60); m.spot('f', -3.4, -3.0, 70); m.spot('g', .2, 4.4, 0); m.spot('far', 4, -6.8, 180); m.spot('start', 3.5, -6, 160)
    m.meta['crowd'] = [[-4.5, 6.5, -7, 7, 12]]
    marks(m, 0, .5, 1, W, D)


@room()
def r_mall(m):
    W, D, H = 26, 56, 14
    shell(m, W, D, H, M('stucco', '#f0e8e0', 2), M('terrazzo', '#f0ece8', 1.5), M('plaster', '#f0f0f0'), (.14, .14, .15), 2.4, .5)
    r = random.Random(8)
    for i in range(6):
        y = -22.5 + i * 9
        # skylight strips and arches
        m.box(lit('#e8f0ff'), 0, y, H - .05, 8, 6, .05); m.light(0, y, 11, '#fff8f0', 90, 3, i % 2 == 0)
        m.tube(WHITE, curve([(-8, y + 4.5, 0), (-8, y + 4.5, 8), (-4, y + 4.5, 12.8), (0, y + 4.5, 13.6), (4, y + 4.5, 12.8), (8, y + 4.5, 8), (8, y + 4.5, 0)], 4), .35, 8)
        for s in (-1, 1):
            c = NEON[(i + (s > 0) * 3) % 6]
            with m.at(s * (W / 2), y, 0, -s * 90):
                # shopfront
                m.quad(M('goods'), 0, -.05, .3, 7, 3.6, uvr=(i * .3, 0, i * .3 + 3.5, 1.8))
                for k in (-1, 1): m.box(gloss(c), k * 3.8, -.3, 0, .6, .6, 4.6, .05)
                m.box(DARK, 0, -.3, 4.0, 8.2, .6, 1.2); m.quad(M('screen', c), 0, -.62, 4.15, 6.5, .9)
                m.box(glow(c), 0, -.62, 5.2, 8.2, .05, .08)
                # upper gallery
                m.box(WHITE, 0, -2, 5.6, 9, 4, .5); m.box(clear('#a0d0ff'), 0, -3.95, 6.1, 9, .05, 1.1); m.box(CHROME, 0, -3.95, 7.2, 9, .1, .08)
                m.quad(M('goods'), 0, -.05, 6.4, 7, 3, uvr=(i * .7, 0, i * .7 + 3.5, 1.5)); m.quad(M('screen', NEON[(i + 2) % 6]), 0, -.1, 9.6, 5, 1.2)
                m.light(0, -2.5, 3.5, c, 16, 1)
            m.solid(s * 8, y + 4.5, .7, .7)
    # fountain
    fy = 4
    m.lathe(M('marble'), [(3.6, 0), (3.6, .6), (3.2, .6), (3.2, .4)], 0, fy, 0, 40); m.cyl(M('pool', '#40b0d0'), 0, fy, .4, 3.25, .05, n=40)
    m.lathe(CHROME, [(0, .4), (.6, .4), (.3, 1.5), (1.4, 2.0), (1.3, 2.1), (.2, 2.1), (.15, 3.2), (.7, 3.5), (0, 3.6)], 0, fy, 0, 24)
    m.torus(glow('#40e0ff'), 0, fy, .62, 3.4, .04, 40, 4); m.fx('spray', 0, fy, 3.6, 1.2)
    m.solid(0, fy, 6.2, 6.2)
    # air slides from the gallery
    for s in (-1, 1):
        pts = curve([(s * 9, 20, 6.5), (s * 6, 16, 5.5), (s * 7, 11, 3.5), (s * 5.5, 12, 1.5)], 6)
        m.tube(clear('#80e0ff'), pts, .9, 12, cap=False)
        for p in pts[::4]: m.ball(glow('#80e0ff'), p.x, p.y, p.z - .9, .08, sub=1)
    # kiosks to browse
    K = [(-4.5, -16), (4.5, -12), (-5, -6), (5.5, -2), (-5.5, 10), (4.5, 16)]
    for i, (x, y) in enumerate(K):
        kiosk(m, x, y, 90 if x < 0 else -90, i, i)
        m.meta.setdefault('kiosks', []).append([x, -y])
    m.spot('s1', -3.2, -17.2, 60); m.spot('s2', 3.2, 17.2, -60)
    rack(m, 6.5, 18.5, -90, 1); rack(m, 6.5, 21, -90, 2)
    # food court at the near end
    for i, (x, y) in enumerate(((-3, -23), (0.5, -21), (4, -23.5), (3.5, -19.5))):
        round_table(m, x, y, .55, .76, WHITE); plate(m, x - .25, y, .76); plate(m, x + .25, y + .05, .76, '#70a040'); cup(m, x, y + .3, .76, NEON[i])
        for s, n in ((-1, 'a'), (1, 'b')):
            f = 90 if s < 0 else -90; chair(m, x + s * .85, y, f, NEON[i + 1])
            if i == 1: m.meta.setdefault('table', {})[n] = [round(x + s * .85, 2), 0, -y, round(rad(f), 3)]
            elif i != 3: m.seat(None, x + s * .85, y, f)
    counter(m, 0, -D / 2 + 1, 180, 10, '#ff8a40', WHITE, '#ffd040'); screen(m, 0, -D / 2 + .1, 3, 10, 2.5, 180, '#ff8030')
    screen(m, 0, D / 2 - .1, 3, 16, 8, 0, '#ff40a0'); m.light(0, 24, 6, '#ff80c0', 60, 2, True)
    for i in range(6):
        x, y = (-10.5 if i % 2 else 10.5), -18 + i * 7.5
        m.cyl(WHITE, x, y, 0, .8, .6, .7, 16); palm_tree(m, x, y, .6, 5, i, .9); m.solid(x, y, 1.4, 1.4)
    # hanging banners
    for i in range(8):
        x, y = r.choice((-3, 3)), -20 + i * 5.5
        m.quad(M('screen', NEON[i % 6]), x, y, 7.5, 2.2, 4)
    m.spot('a', -1.0, -9, 110); m.spot('b', 1.0, -8.6, -110); m.spot('c', .2, -7, 0); m.spot('start', 0, -18.5, 180)
    m.meta['crowd'] = [[-10, 10, -24, 24, 22]]
    m.cam('wide', (6, -20, 6), (0, 6, 3))
    marks(m, 0, -9, 1, W, D)


@room()
def r_school(m):
    W, D, H = 14, 12, 3.8
    shell(m, W, D, H, M('plaster', '#f0f0e8'), M('lino', '#d8e0e8'), M('ceiling'), (.12, .12, .13), .9, trim=gloss('#3070d0'))
    screen(m, 0, D / 2 - .1, 1.0, 6, 2.4, 0, '#3080ff')
    for s in (-1, 1):
        screen(m, s * 5, D / 2 - .1, 1.2, 2, 2, 0, '#ff8030' if s < 0 else '#ff40a0')
        m.box(gloss('#3070d0'), 0, s * (D / 2 - .02), 0, W, .04, .9)
    for y in (-3.5, 0, 3.5): win(m, -W / 2, y, 1.0, 90, 2.6, 2.0, '#ffffff', 12, y == 0, None, DARK)
    # lockers
    for i in range(16):
        y = -5 + i * .62; m.box(gloss(['#e04040', '#f0a020', '#3070d0'][i % 3]), W / 2 - .25, y, 0, .5, .6, 2.0, .01); m.box(DARK, W / 2 - .51, y, 1.6, .02, .3, .1)
    m.solid(W / 2 - .25, 0, .5, 10)
    # desks in a loose arc, leaving the front open
    seats = {(1, 1): 'a', (1, 0): 'c', (1, 2): 'd'}
    for row in range(3):
        for col in range(5):
            x = (col - 1.5) * 1.9 + (row % 2) * .5 - .5; y = -1.2 - row * 1.7 + abs(col - 2) * .25
            if col == 4 and row == 2: continue
            f = 180 + (col - 1.5) * 8
            n = seats.get((row, col))
            pod_chair(m, x, y, f, NEON[(row + col) % 6])
            with m.at(x, y, 0, f): m.rbox(WHITE, .15, -.45, .7, .6, .35, .04, .02); m.cyl(CHROME, .35, -.4, 0, .02, .7, n=6)
            if n: m.seat(n, x, y, f)
            elif (row * 5 + col) % 3 == 0: m.seat(None, x, y, f)
    # teacher's plinth
    m.cyl(WHITE, 1.0, 3.6, 0, .8, .06, n=24); m.torus(glow('#40c0ff'), 1.0, 3.6, .06, .75, .03, 24, 4)
    table(m, -4, 4.6, 1.8, .8, .78, mat=WHITE, leg=CHROME)
    for i in range(4): m.box(plain('#e8e0d0'), -4.3, 4.6, .78 + i * .06, .45, .45, .05, rz=i * 7)
    for x in (-3.5, 3.5):
        for y in (-3, 2.5): panel_light(m, x, y, H, 2, .8, '#f8f8ff', 12, x < 0 and y > 0 or x > 0 and y < 0)
    doorway(m, 5, -D / 2, 180, 1.4, 2.4, slide=True)
    m.spot('a', -1.0, 1.6, 120); m.spot('b', 1.0, 3.6, -40); m.spot('c', .6, 1.4, -60); m.spot('d', 3.4, 2.6, -80); m.spot('e', 4.8, 1.2, -100)
    m.spot('start', 5, -5, 180)
    marks(m, 0, 2, 1, W, D)


@room()
def r_durn(m):
    W, D, H = 10, 8, 2.8
    shell(m, W, D, H, M('wallpaper', '#b0a890'), M('oldboards'), M('plaster', '#c8c0b0'), (.06, .055, .05), .7, trim=WOOD)
    r = random.Random(11)
    for i in range(3): shelf(m, -3.6 + i * 1.9, D / 2 - .25, 0, 1.8, 2.2, 'books', WOOD, i)
    shelf(m, -W / 2 + .25, -1.5, 90, 1.8, 2.2, 'books', WOOD, 5)
    win(m, -W / 2, 1.6, .9, 90, 1.6, 1.3, '#e8e0c8', 8, True, '#7a6a50', WOOD)
    stair(m, 4.2, -.6, 0, 1.3, 13, M('oldboards'))
    m.box(plain('#201c18'), 4.2, D / 2 - .02, 2.2, 1.3, .04, .6)
    # clutter
    for i in range(26):
        x, y = r.uniform(-4.5, 3.2), r.uniform(-3.6, 3.2)
        if (abs(x + .6) < 2.6 and abs(y) < 2.4) or (x > 2.4 and y < 0): continue
        (books if i % 2 else papers)(m, x, y, 0, r.randint(5, 14), seed=i)
    table(m, 2.2, 3.3, 1.8, .8, .76, mat=WOOD)
    m.box(plain('#c8c0a8'), 2.0, 3.4, .76, .45, .4, .4, .03); m.quad(M('monitor', '#40ff80'), 2.0, 3.19, .84, .34, .26); m.box(plain('#c8c0a8'), 2.0, 3.05, .76, .45, .16, .03)
    papers(m, 2.7, 3.2, .76, 6, .2, 3); desk_lamp(m, 1.5, 3.4, .76, i=3)
    for i in (0, 1, 4, 5):
        x = -4 + i * 1.3
        m.box(plain('#e8e0c8'), x, -D / 2 + .02, 1.2 + (i % 2) * .2, .6, .02, .8)
        for k in range(6): m.box(plain('#403830'), x, -D / 2 + .035, 1.3 + (i % 2) * .2 + k * .1, .45 - (k % 3) * .1, .01, .03)
    for i in range(4):
        y = -3.4 + i * .7; m.box(plain('#e8e0c8'), W / 2 - .02, y, 1.1 + (i % 2) * .3, .02, .55, .75)
        for k in range(5): m.box(plain('#403830'), W / 2 - .035, y, 1.2 + (i % 2) * .3 + k * .12, .01, .4 - (k % 2) * .12, .03)
    picture(m, 'poster', -W / 2, -.1, 1.2, .9, 90, WOOD)
    rug(m, -.6, 0, 4.4, 3.6, '#6a4a3a', '#a89070')
    sit(m, 'c', -1.2, 1.6, 15, 'lawn')
    sofa(m, -3.6, .2, 90, 2.0, '#6a6a50'); sit(m, 'a', -3.55, .2, 90, 'none')
    sit(m, 'b', -1.4, -.9, -120, 'arm', c='#7a5a48')
    table(m, -2.5, .9, .6, .6, .5, mat=WOOD); books(m, -2.5, .9, .5, 4, 9); cup(m, -2.35, .75, .5, '#e8e0d0')
    floor_lamp(m, -4.3, 2.9, i=5, live=True)
    lamp(m, -.4, 0, 2.3, i=4, live=True, drop=.5)
    doorway(m, -.5, -D / 2, 180, 1.1, 2.1, WOOD, WOOD)
    m.spot('a', .6, -1.3, -130); m.spot('b', .9, .5, -50); m.spot('c', -.9, 1.0, 30)
    m.spot('stairs', 3.6, -1.4, -60)
    m.cam('rite', (1.2, -2.9, 1.6), (3.6, -1.3, .5))
    marks(m, 0, 0, 1, W, D)


@room()
def r_vroom(m):
    W, D, H = 7, 6.4, 2.9
    shell(m, W, D, H, M('wallpaper', '#c0b8c8'), M('oldboards'), M('plaster', '#d0c8c0'), (.07, .07, .08), .6, trim=WOOD)
    float_bed(m, .6, 1.6, 0, z=.7); m.spot('bed', .6, 1.5, 0, .72)
    monitor(m, 1.8, 2.5, 1.3, -30, '#60c0ff'); monitor(m, -.5, 2.8, 1.5, 20, '#60ff90', True)
    for i in range(4): m.tube(plain('#e0e4e8'), curve([(1.8, 2.55, 1.3 - i * .05), (1.5, 2.4 - i * .1, .5), (1.0, 2.0 - i * .15, .75)], 4), .008, 4)
    win(m, -1.9, D / 2, .9, 0, 1.6, 1.4, '#fff4e0', 12, True, '#8a7aa0', WOOD)
    shelf(m, -W / 2 + .25, .5, 90, 1.8, 2.2, 'books', WOOD, 7); shelf(m, W / 2 - .25, -.5, -90, 1.8, 1.8, 'books', WOOD, 8)
    for i, (x, y) in enumerate(((-2.8, 2.6), (-2.4, 2.8), (2.8, 1.4), (2.9, -2.4), (-2.7, -1.4))): books(m, x, y, 0, 8 + i, i)
    table(m, -2.9, -2.4, .8, 1.2, .76, mat=WOOD); papers(m, -2.9, -2.4, .76, 6, .2, 1); desk_lamp(m, -3.0, -2.0, .76, i=3)
    plant(m, -1.9, 2.8, s=1.0, seed=4)
    rug(m, 0, -.6, 3.4, 2.6, '#5a5a78', '#b0a8b8')
    sit(m, 'a', -.7, 1.3, 80, 'chair', soft='#6a6080', leg=WOOD)
    m.spot('a', -.9, .9, 100); m.spot('c', 2.0, .2, -80)
    doorway(m, 1.2, -D / 2, 180, 1.1, 2.1, WOOD, WOOD)
    lamp(m, 0, -.5, 2.4, i=4, live=True, drop=.5)
    m.cam('wide', (-2.2, -2.2, 1.9), (.6, 1.6, .9)); m.cam('rite', (-.2, -.6, 1.6), (.4, 1.8, 1.0))
    marks(m, 0, -.5, 1, W, D)


@room()
def r_attic(m):
    W, D, H = 12, 22, 5
    m.grid = 1.0; m.amb = (.05, .045, .04); m.bounce = .4; m.meta['room'] = [W / 2 - 1.6, D / 2, 3.2]
    m.box(M('oldboards'), 0, 0, -.3, W, D, .3)
    K = 1.4
    for s in (-1, 1):
        m.box(M('raw', '#a09080'), s * (W / 2 + .1), 0, 0, .2, D, K)
        L = math.hypot(W / 2, H - K); a = math.degrees(math.atan2(H - K, W / 2))
        with m.at(s * W / 4, 0, (H + K) / 2, ry=s * a): m.box(M('raw', '#908070'), 0, 0, 0, L + .3, D, .2)
        for i in range(12): m.beam(TIMBER, (s * W / 2, -D / 2 + i * 2, K - .1), (0, -D / 2 + i * 2, H - .1), .14, .2)
        m.wall(M('raw', '#a09080'), [(-W / 2, 0), (W / 2, 0), (W / 2, K), (0, H), (-W / 2, K)], .2, 0, s * (D / 2 + .1))
    for i in range(6): m.box(TIMBER, 0, -10 + i * 4, 3.6, 4.8, .15, .2)
    m.box(TIMBER, 0, 0, H - .25, .2, D, .25)
    win(m, 0, D / 2, 1.6, 0, 1.2, 1.4, '#8090c0', 8, True, None, WOOD)
    # bulbs on strings
    for i, y in enumerate((-7, -1, 5, 9)):
        m.rod(BLACK, (0, y, H), (0, y, 2.9), .01, n=4); m.ball(glow('#ffb060'), 0, y, 2.85, .07, sub=2); m.rod(plain('#d0c0a0'), (.05, y, 2.95), (.05, y, 2.2), .005, n=3)
        m.light(0, y, 2.7, '#ffb070', 7, .2, i % 2 == 0 or i == 3)
    r = random.Random(21)
    def pile(x, y):
        k = r.randint(0, 3)
        if k == 0: trunk(m, x, y, r.uniform(-20, 20)); carton(m, x, y, .67, .6, 10)
        elif k == 1:
            for j in range(4): carton(m, x + (j % 2) * .6 - .3, y, (j // 2) * .42, .6, r.uniform(-10, 10))
            m.solid(x, y, 1.3, .7)
        elif k == 2:  # furniture under a sheet
            m.ball(cloth('#c8c0b0'), x, y, .5, .8, (1.2, .9, 1.1), 3, jit=.12, seed=int(x * 7 + y), flat=-.5); m.solid(x, y, 1.6, 1.2)
        else: crate(m, x, y, 0, .9, r.uniform(0, 40)); crate(m, x + .1, y, .9, .6, 20); m.solid(x, y, 1, 1)
    for x, y in ((-3.6, -8), (3.4, -6.5), (-1.2, -4.5), (3.6, -1.5), (-3.6, -1), (1.0, 1.6), (-3.4, 3.5), (3.8, 0.5), (-3.8, 9.5), (3.8, 9.8)): pile(x, y)
    # partitions of old wardrobes make the search wind
    for x, y, rz in ((1.0, -6.8, 0), (-1.5, -.5, 0), (2.6, 3.2, 90)):
        cabinet(m, x, y, rz, 2.2, 2.1, .7, WOOD)
    # the paintings, propped at the far end
    def easel(name, x, y, rz, h=1.3):
        with m.at(x, y, 0, rz):
            for s in (-1, 1): m.beam(WOOD, (s * .5, -.1, 0), (s * .1, .1, 2.4), .05)
            m.beam(WOOD, (0, .7, 0), (0, .1, 2.3), .05); m.box(WOOD, 0, -.12, .6, 1.3, .12, .05)
            picture(m, name, 0, -.12, .66, h, 0, GOLD, -5)
            m.solid(0, .1, 1.2, .6)
    easel('ships', -2.6, 7.6, 50, 1.0); m.spot('s1', -1.5, 6.7, -130)
    easel('anc1', 2.8, 7.4, -55, 1.2); easel('anc3', 2.2, 9.6, -30, 1.2)
    with m.at(3.4, 6.0, 0, -70): picture(m, 'anc2', 0, 0, .05, .9, 0, GOLD, -12)
    m.spot('s2', 1.5, 7.6, 120)
    easel('hope', -.4, 10.0, 0, 1.4); m.spot('s3', -.4, 8.6, 180); m.light(-.4, 8.8, 2.6, '#ffd8a8', 5, .3, True)
    m.box(BLACK, 0, -10, 0, 1.2, 1.4, .01)
    m.spot('start', 0, -9.5, 180); m.spot('a', -1.2, 6.4, 110); m.spot('b', .6, 6.8, -110)
    route(m, (0, -9.5), (-2.0, -6.5), (1.6, -3.5), (1.5, .3), (-1.6, 3.0), (.2, 6.6))
    marks(m, 0, 6.5, 1, 8, D)


@room()
def r_waiting(m):
    W, D, H = 18, 14, 4.5
    shell(m, W, D, H, M('plaster', '#e0e8ec'), M('terrazzo', '#d0d8dc'), M('ceiling'), (.12, .13, .14), 1.2)
    counter(m, 0, 5.6, 0, 6, '#e8eef0', M('white'), '#40c0e0'); screen(m, 0, D / 2 - .1, 2.2, 5, 1.4, 0, '#40c0e0')
    doorway(m, -6, D / 2, 0, 2.4, 2.6, slide=True); doorway(m, 6, D / 2, 0, 2.4, 2.6, slide=True)
    for y in (-4, 0, 4): win(m, -W / 2, y, .6, 90, 3, 3, '#ffffff', 14, y == 0, None, WHITE, bars=False)
    # islands of chairs to slalom around
    isl = [(-4.5, -3.5), (0, -3.0), (4.5, -3.5), (-2.5, .8), (2.8, .8)]
    for i, (x, y) in enumerate(isl):
        for k in range(3):
            for s in (-1, 1):
                cx, cy, f = x + (k - 1) * .7, y + s * .35, 180 if s > 0 else 0
                chair(m, cx, cy, f, '#60a0b8')
                if i == 4 and k == 0 and s > 0: m.seat('b', cx, cy, f)
                elif i == 3 and k == 2 and s > 0: m.seat('c', cx, cy, f)
                elif (i + k * 2 + s) % 4 == 0: m.seat(None, cx, cy, f)
        m.solid(x, y, 2.1, 1.3)
    route(m, (-7, -5.5), (-2.3, -1.6), (2.2, -5.2), (6.8, -1.5), (0, 2.8), (-6.5, 1.5))
    # the lane where the wheels roll past
    m.box(gloss('#a0c8d8'), 0, 3.8, 0, W, 1.6, .01); m.meta['lane'] = [[-8, -3.8], [8, -3.8]]
    for x, y in ((8, 6), (-8, -6), (8, -6)): plant(m, x, y, s=1.6, seed=x + y)
    screen(m, W / 2 - .1, -1, 1.5, 4, 2, -90, '#60d0a0')
    for x in (-5, 0, 5):
        for y in (-3.5, 2.5): panel_light(m, x, y, H, 2.4, 1, '#eef6ff', 16, x == 0 or (x < 0 and y < 0))
    m.spot('a', .8, 2.5, 170); m.spot('b', 1.2, 4.5, -10); m.spot('c', -1.6, 2.3, 140); m.spot('start', -7, -5.5, 90)
    marks(m, 0, 2, 1, W, D)


@room()
def r_icu(m):
    W, D, H = 7, 7, 3.2
    shell(m, W, D, H, M('plaster', '#dce6ec'), M('lino', '#c8d4dc'), M('ceiling'), (.1, .11, .13), .7)
    m.box(gloss('#8ab0c8'), 0, D / 2 - .02, 0, W, .04, 1.1)
    # floating chair
    with m.at(.6, 1.4, 0, -30):
        m.rbox(cloth('#d0dce8'), 0, 0, .36, .7, .65, .14, .06); m.rbox(cloth('#d0dce8'), 0, .35, .45, .7, .14, .9, .06, rx=-15)
        for s in (-1, 1): m.rbox(WHITE, s * .4, 0, .55, .1, .6, .1, .04)
        m.cyl(glow('#60c8ff'), 0, 0, .3, .25, .05, n=16); m.cyl(WHITE, 0, 0, 0, .6, .04, n=24)
    m.seat('b', .6, 1.4, -30)
    for i in range(7):
        a = i / 6 * 2 - 1
        m.tube(plain(['#e8e8e8', '#60a0e0', '#e0e0e0', '#80c0a0'][i % 4]), curve([(a * 1.2 + .6, 1.8 + abs(a) * .3, H), (a * .9 + .7, 1.9, 2.2), (.7 + a * .3, 1.75, 1.2)], 5), .012, 5)
    m.cyl(WHITE, .6, 1.9, H - .2, 1.0, .2, n=24); m.torus(lit('#c0e0ff'), .6, 1.9, H - .22, .9, .04, 24, 4)
    monitor(m, 2.3, 2.6, 1.4, -30); monitor(m, -1.2, 3.0, 1.5, 20, '#ffb040')
    screen(m, W / 2 - .1, 0, 1.2, 2.4, 1.3, -90, '#40a0ff')
    float_bed(m, -2.6, 1.8)
    win(m, 2.2, D / 2, 1.3, 0, 1.6, 1.2, '#ffffff', 6, kind='pane', bars=False)
    doorway(m, 0, -D / 2, 180, 1.6, 2.3, slide=True)
    m.light(.6, 1.2, 2.6, '#e8f4ff', 7, .6, True); panel_light(m, 0, -1.5, H, 1.2, .6, '#e8f4ff', 5, True)
    m.spot('a', -.8, -1.4, 150); m.spot('b', .6, .6, -30)
    marks(m, 0, 0, 1, W, D)


@room()
def r_lodge(m):
    W, D, H = 8, 7, 3.2
    shell(m, W, D, H, M('panel', '#c0a080'), M('oldboards'), M('raw', '#a08870'), (.06, .05, .045), .7)
    for i in range(5): m.box(TIMBER, 0, -3 + i * 1.5, H - .25, W, .2, .25)
    hearth(m, 0, D / 2, 0, 1.5, 1.0, H, M('stone'), 12)
    win(m, -2.7, D / 2, 1.0, 0, 1.3, 1.4, '#8090c0', 5, False, '#7a3a30', WOOD); win(m, 2.7, D / 2, 1.0, 0, 1.3, 1.4, '#8090c0', 5, False, '#7a3a30', WOOD)
    rug(m, 0, .8, 3.6, 2.8, '#7a3a2a', '#c8a878')
    sofa(m, -3.3, .6, 90, 2.2, '#6a5a40'); armchair(m, 2.4, 1.8, -50, '#4a5a48')
    table(m, 2.8, -1.8, 1.0, 1.0, .76, mat=WOOD); chair(m, 2.0, -1.8, 90, leg=WOOD, soft='#7a5a40'); chair(m, 2.8, -1.0, 0, leg=WOOD, soft='#7a5a40')
    cup(m, 2.7, -1.7, .76, '#e8e0d0'); cup(m, 3.0, -2.0, .76, '#a04030')
    m.box(WOOD, W / 2 - .05, 0, 1.3, .1, 1.4, .9); m.box(cloth('#3a5a48'), W / 2 - .11, 0, 1.4, .03, 1.2, .7)
    floor_lamp(m, -3.4, 2.4, i=4, live=True)
    lamp(m, 2.8, -1.8, 2.1, i=4, live=True, drop=1.1)
    doorway(m, -1.5, -D / 2, 180, 1.1, 2.1, WOOD, WOOD)
    m.rbox(cloth('#5a5a70'), -2.8, -2.8, 0, .6, .35, .4, .1)
    m.spot('a', -1.0, -.6, 120); m.spot('b', .9, 1.0, -50)
    marks(m, 0, 0, 1, W, D)
