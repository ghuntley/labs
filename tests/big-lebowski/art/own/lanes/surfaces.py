"""Surfaces for the `alley` and `lot` sets (pack `lanes`).
/tmp/bl/env/bin/python tests/big-lebowski/art/own/lanes/surfaces.py"""
from paint import *

O = 'lanes'
def S(name, *a, **k):
    if name in ('carpet', 'tile', 'maple', 'panel', 'oakbar', 'mask'):
        for q in ('height', 'rough'):
            if q in k: k[q] = half(k[q])
    return extkit.surface(O, 'lanes_' + name, *a, **k)
RECTS = {}
HOUSE = 'Starlite Lanes'


def wood(N, boards, base, var, seed, joints=2, contrast=.12, seam=.35):
    """Strips running along v (image y). Returns colour, height, per-board tone."""
    r = np.random.default_rng(seed); x, y = grid(N)
    bw = N / boards; bi = (x // bw).astype(int); fx = (x % bw) / bw
    col = np.zeros((N, N, 3), np.float32); tone = np.zeros((N, N), np.float32); joint = np.zeros((N, N), np.float32)
    g1 = noise(N, N, (3, 160), 3, seed); g2 = noise(N, N, (6, 60), 3, seed + 7); g3 = noise(N, N, (2, 24), 3, seed + 9)
    for i in range(boards):
        x0, x1 = int(round(i * bw)), int(round((i + 1) * bw))
        cuts = np.sort(r.integers(0, N, joints)); yy = np.arange(N)
        seg = np.searchsorted(cuts, yy) % joints
        t = r.normal(0, 1, joints)[seg]; hue = r.normal(0, 1, joints)[seg]
        sh = r.integers(0, N, joints)[seg]
        cols = (np.arange(x1 - x0)[None, :] + sh[:, None]) % N
        gg = g1[yy[:, None], cols] * .6 + g2[yy[:, None], cols] * .4
        fig = np.sin((g3[yy[:, None], cols] * 9 + fx[:1, x0:x1] * 1.5) * 3.14) * .5 + .5
        v = 1 + var * t[:, None] + contrast * ((gg - .5) * 1.6 + (fig - .5) * .5)
        c = f3(base)[None, None] * v[..., None] * (1 + np.stack([hue * .02, hue * 0, -hue * .04], 1)[:, None])
        col[:, x0:x1] = c; tone[:, x0:x1] = gg
        for cu in cuts: joint[cu, x0:x1] = 1
    edge = np.minimum(fx, 1 - fx) * bw
    sm = np.maximum(1 - ss(.3, 1.3, edge), joint)
    col = col * (1 - seam * sm[..., None])
    return col, np.clip(.6 + (tone - .5) * .25 - sm * .5, 0, 1)


def maple():
    # 39 boards across one lane width; the shader and the approach both use it
    col, h = wood(1024, 39, '#d9a868', .05, 3, 1, .10, .22)
    n = noise(1024, 1024, (8, 40), 3, 11)
    S('maple', col, 'polish', tile=1.054, rough=.22 + .08 * n, height=h, depth=.0008, bump=.35, relief=1.2, coat=.5)


def walnut():
    col, h = wood(1024, 12, '#8a5530', .09, 5, 1, .2, .6)
    x, y = grid(1024); bw = 1024 / 12; fx = (x % bw) / bw; e = np.minimum(fx, 1 - fx) * bw
    groove = ss(0, 5, e)
    S('panel', col * (.55 + .45 * groove[..., None]), 'polish', tile=1.6, rough=.38 + .3 * (1 - groove), height=groove * .8 + h * .2, depth=.012, relief=3, clip=1)


def barwood():
    c = ph('oak_veneer_02', 512); l = lum(c); l = (l - l.mean()) / l.std()
    col = f3('#a8682e')[None, None] * (1 + .09 * l[..., None])
    n = noise(512, 512, 6, 4, 21)
    S('oakbar', col, 'polish', tile=1.2, rough=.3 + .15 * n, height=np.clip(.5 + l * .12, 0, 1), depth=.001, bump=.5, coat=.35)


def tiles():
    N = 1024; n = 8; x, y = grid(N); c = N / n; i = (x // c).astype(int); j = (y // c).astype(int)
    r = np.random.default_rng(4)
    pal = np.array([f3('#d8c8a4'), f3('#c4ad84'), f3('#3d4f8a'), f3('#b5562c')])
    idx = (np.add.outer(np.arange(n), np.arange(n)) % 2)
    for a in range(n):
        for b in range(n):
            if (a % 4 == 1 and b % 4 == 1) or (a % 4 == 3 and b % 4 == 3): idx[a, b] = 2
    idx[5, 2] = 3; idx[1, 6] = 3
    tone = r.normal(1, .03, (n, n))
    col = pal[idx[j, i]] * tone[j, i][..., None]
    # marbled flecks of vinyl composition tile, turned per tile
    m1 = noise(N, N, (10, 60), 4, 31); m2 = m1.T
    m = np.where((i + j) % 2 == 0, m1, m2)
    col = col * (1 + (ss(.55, .8, m) * .04 - ss(.45, .2, m) * .04)[..., None]) * (1 + .02 * grain(N, N, 2)[..., None])
    fx = (x % c); fy = (y % c); e = np.minimum(np.minimum(fx, c - fx), np.minimum(fy, c - fy))
    sm = 1 - ss(.4, 2.2, e)
    col = col * (1 - .35 * sm[..., None])
    scuff = noise(N, N, 5, 5, 8)
    S('tile', col, 'floor', tile=2.44, rough=.28 + .25 * scuff + .3 * sm, height=1 - sm * .8 - .1 * m, depth=.003, relief=2)


def carpet():
    N = 1024; im = Image.new('RGB', (N, N), rgb('#2a1630')); d = ImageDraw.Draw(im); r = random.Random(7)
    cols = ['#c2452d', '#e09a2c', '#2f8f8a', '#7a3f9a', '#d9c08a', '#3a5fb0']

    def wrap(fn, cx, cy):
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): fn(cx + ox, cy + oy)
    # broad lozenges
    for a in range(4):
        for b in range(4):
            cx, cy = a * 256 + (128 if b % 2 else 0), b * 256
            wrap(lambda X, Y: d.polygon([(X, Y - 120), (X + 120, Y), (X, Y + 120), (X - 120, Y)], fill=rgb('#3d1c3c'), outline=rgb('#6a2c48'), width=6), cx, cy)
            wrap(lambda X, Y: d.polygon(star(X, Y, 14, 70, 8, 0, 40), fill=rgb('#b8742a')), cx, cy)
            wrap(lambda X, Y: d.ellipse([X - 14, Y - 14, X + 14, Y + 14], fill=rgb('#2f8f8a')), cx, cy)
    for _ in range(70):
        cx, cy, k, c = r.uniform(0, N), r.uniform(0, N), r.randrange(4), rgb(r.choice(cols)); s = r.uniform(12, 30); a0 = r.uniform(0, 6.3)
        def f(X, Y):
            if k == 0: d.ellipse([X - s, Y - s, X + s, Y + s], outline=c, width=7)
            elif k == 1: d.polygon([(X + s * math.cos(a0 + q * 2.094), Y + s * math.sin(a0 + q * 2.094)) for q in range(3)], fill=c)
            elif k == 2: d.line([(X + (q - 3) * s * .5, Y + (8 if q % 2 else -8)) for q in range(7)], fill=c, width=7)
            else: d.polygon(star(X, Y, s * .3, s, 4, a0), fill=c)
        wrap(f, cx, cy)
    a = arr(im); g = grain(N, N, 5, 1.0); n = noise(N, N, 4, 4, 6)
    a = a * (1 + .12 * g[..., None]) * (.85 + .2 * n[..., None])
    S('carpet', a, 'cloth', tile=2.6, rough=.95, height=np.clip(.5 + g * .15 + lum(a) * .3, 0, 1), depth=.006, relief=2.5, sheen=.4)


def ceiling():
    N = 512; x, y = grid(N); c = 256; fx = x % c; fy = y % c
    e = np.minimum(np.minimum(fx, c - fx), np.minimum(fy, c - fy))
    bar = 1 - ss(3, 5, e)
    fiss = noise(N, N, 40, 3, 12); pits = ss(.62, .8, fiss) * .6 + ss(1.6, 2.4, grain(N, N, 3, 1.2))
    stain = ss(.7, .95, noise(N, N, 2, 4, 14))
    col = f3('#cfc6b4')[None, None] * (1 - .14 * pits[..., None])
    col = lerp(col, f3('#a88a60'), stain * .12)
    col = lerp(col, f3('#e2ddd2'), bar)
    S('ceil', col, 'plaster', tile=1.22, rough=.9 - .4 * bar, height=np.clip(.4 - pits * .3 + bar * .6, 0, 1), depth=.012, relief=3)


def block():
    """Painted concrete block, running bond. One tile is 1.6 m: 4 blocks by 8 courses."""
    N = 1024; x, y = grid(N); bw, bh = 256, 128
    row = (y // bh).astype(int); xx = (x + (row % 2) * 128) % N; ci = (xx // bw).astype(int)
    fx, fy = xx % bw, y % bh; e = np.minimum(np.minimum(fx, bw - fx), np.minimum(fy, bh - fy))
    wob = noise(N, N, 30, 2, 3) * 3
    face = ss(3, 10, e + wob - 1.5)
    r = np.random.default_rng(2); tone = r.normal(1, .018, (8, 4))[row, ci]
    pits = grain(N, N, 4, 1.3); coarse = noise(N, N, 16, 4, 5); broad = noise(N, N, 3, 4, 6)
    h = face * (.75 + .08 * coarse + .04 * pits) + .1
    col = f3('#d9d0bc')[None, None] * (tone * (.93 + .1 * broad) * (1 + .025 * pits) * (.8 + .2 * face))[..., None]
    S('block', col, 'plaster', tile=1.6, rough=.85, height=np.clip(h, 0, 1), depth=.014, relief=4, clip=1)


def concrete():
    extkit.haven(O, 'lanes_concrete', 'asphalt_04', kind='floor', tile=3, depth=.006, size=512, sat=.3, gain=1.25, rough=.85)


def mask():
    """Masking unit over a pair of lanes: 3.4 x 1.5 m."""
    W, H = 1360, 600; im = Image.new('RGB', (W, H), rgb('#e8a878')); d = ImageDraw.Draw(im)
    a = np.zeros((H, W, 3), np.float32); x, y = grid(H, W)
    a = lerp(np.broadcast_to(f3('#f0b48a'), (H, W, 3)), f3('#d97a58'), (y / H) ** 1.5)
    im = img(a); d = ImageDraw.Draw(im)
    # sunburst rays from the lower centre
    for k in range(18):
        a0 = math.pi + k * math.pi / 18; a1 = a0 + math.pi / 36
        d.polygon([(W / 2, H), (W / 2 + 1600 * math.cos(a0), H + 1600 * math.sin(a0)), (W / 2 + 1600 * math.cos(a1), H + 1600 * math.sin(a1))], fill=rgb('#eeb48c'))
    # bands
    for i, c in enumerate(['#1f6f78', '#e9b23a', '#c8402c']):
        d.rectangle([0, 470 + i * 22, W, 488 + i * 22], fill=rgb(c))
    d.rectangle([0, 540, W, H], fill=rgb('#3a2420'))
    d.rectangle([0, 0, W, 26], fill=rgb('#1f6f78')); d.rectangle([0, 26, W, 36], fill=rgb('#e9b23a'))
    # lens-shaped grille
    lens = [(W / 2 + 560 * math.cos(t), 270 + 150 * math.sin(t) * (1 - .25 * abs(math.cos(t)))) for t in np.linspace(0, 2 * math.pi, 80)]
    d.polygon([(W / 2 + (px - W / 2) * 1.04, 270 + (py - 270) * 1.12) for px, py in lens], fill=rgb('#c99a3a'))
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(lens, fill=255)
    gr = Image.new('RGB', (W, H), rgb('#1d4f6a')); gd = ImageDraw.Draw(gr)
    for k in range(-600, 1500, 34):
        gd.line([(k, 100), (k + 340, 440)], fill=rgb('#8fc6c8'), width=7); gd.line([(k + 340, 100), (k, 440)], fill=rgb('#6aa8b4'), width=7)
    im.paste(gr, (0, 0), m); d = ImageDraw.Draw(im)
    d.line(lens, fill=rgb('#f2d27a'), width=8)
    # diamonds at the seams
    for cx in (0, W):
        d.polygon([(cx, 40), (cx + 95, 290), (cx, 540), (cx - 95, 290)], fill=rgb('#b8452e'))
        d.polygon([(cx, 40), (cx + 95, 290), (cx, 540)], fill=rgb('#d0603e'))
        d.polygon([(cx, 170), (cx + 40, 290), (cx, 410), (cx - 40, 290)], fill=rgb('#f0c060'))
    # starburst emblem
    d.polygon(star(W / 2, 270, 34, 150, 12, -math.pi / 2, 90), fill=rgb('#f2c040'))
    d.ellipse([W / 2 - 58, 212, W / 2 + 58, 328], fill=rgb('#2a3fa0'), outline=rgb('#f4e6c0'), width=7)
    for ox, oy, rr in ((-14, -18, 10), (14, -20, 10), (2, 16, 13)): d.ellipse([W / 2 + ox - rr, 270 + oy - rr, W / 2 + ox + rr, 270 + oy + rr], fill=rgb('#101848'))
    for cx in (330, 1030):
        d.polygon(star(cx, 270, 12, 52, 8, 0, 30), fill=rgb('#f4e6c0'))
    for cx in (250, 1110):
        d.rounded_rectangle([cx - 70, 50, cx + 70, 118], 12, fill=rgb('#f4e6c0'), outline=rgb('#8a3a28'), width=4)
    im = age(im, .25, 3, False)
    a = arr(im); hm = np.asarray(m, np.float32) / 255
    h = .7 - hm * (.3 - lum(a) * .3) + (y > 540) * -.2
    S('mask', a, 'paint', tile=0, rough=.4 + .3 * hm, height=np.clip(blur(h, 1.5, False), 0, 1), depth=.01, relief=3, coat=.2)


def banners():
    A = Atlas(1024, 1024, '#302820')
    def ban(name, bg, fg, l1, l2, k='tall', acc='#f0c040', pins=True):
        W, H = 1000, 150; im = Image.new('RGB', (W, H), rgb(bg)); d = ImageDraw.Draw(im)
        d.rectangle([6, 6, W - 7, H - 7], outline=rgb(acc), width=5)
        if pins:
            for cx in (60, W - 60): draw_pin(d, cx, 132, 114)
            for cx in (110, W - 110): d.polygon(star(cx, 75, 8, 30, 8, 0, 18), fill=rgb(acc))
        text(d, (W / 2, 58 if l2 else 75), l1, k, 78, fg, 700)
        if l2: text(d, (W / 2, 118), l2, 'sans', 28, acc, 700)
        A.add(name, age(im, .3, len(name)), .7)
    ban('b1', '#d8501e', '#fff0c8', 'COSMIC BOWLING', 'FRIDAYS AFTER NINE  ·  GLOW ALL NIGHT', 'round', '#ffe070')
    ban('b2', '#1c2a5a', '#f0c040', 'VALLEY CLASSIC', 'CITY CHAMPIONSHIP  ·  SEMIFINALS SATURDAY', 'slab', '#e8e0c8')
    ban('b3', '#f0e6cc', '#b02a20', 'OPEN BOWLING', 'THREE GAMES FOR THE PRICE OF TWO', 'tall', '#1f5f6a')
    ban('b4', '#1f6f78', '#fff4d8', 'JOIN A LEAGUE!', 'ASK AT THE FRONT DESK', 'lobster', '#f0c040')
    ban('b5', '#7a1e3a', '#ffe8c0', 'MOONBEAM COLA', 'THE FIZZ THAT TAKES YOU PLACES', 'script', '#f0c040', False)
    ban('b6', '#e9b23a', '#3a1c10', 'STRIKE IT RICH', 'LUCKY STRIKE JACKPOT EVERY THURSDAY', 'slab', '#8a2a18')
    S('banners', A.done().im, 'chalk', tile=0, rough=A.rough, depth=.001, bump=.3); RECTS['banners'] = A.rects()


def signs():
    A = Atlas(1536, 800, '#2a2420')
    def card(name, W, H, bg, fn, rough=.6, k=.25):
        im = Image.new('RGB', (W, H), rgb(bg)); d = ImageDraw.Draw(im); fn(d, W, H, im); A.add(name, age(im, k, len(name) * 7), rough)

    def menu(d, W, H, im):
        d.rectangle([8, 8, W - 9, H - 9], outline=rgb('#c8a060'), width=8)
        text(d, (W / 2, 52), 'Snack Bar', 'lobster', 60, '#f0c040')
        for i, (a, b) in enumerate([('HOT DOG', '1.50'), ('NACHOS', '2.25'), ('CHILI FRIES', '2.75'), ('PRETZEL', '1.25'), ('DRAFT', '1.75'), ('WHITE RUSSIAN', '3.50')]):
            text(d, (40, 115 + i * 38), a, 'tall', 36, '#f4ecd8', anchor='lm'); text(d, (W - 40, 115 + i * 38), b, 'tall', 36, '#f0c040', anchor='rm')
    card('menu', 420, 360, '#1e1c1a', menu)

    def board(d, W, H, im):
        d.rectangle([0, 0, W, H], fill=rgb('#a87a48')); d.rectangle([6, 6, W - 7, H - 7], outline=rgb('#5a3a20'), width=14)
        d.rectangle([60, 30, W - 60, H - 30], fill=rgb('#f2ecd8'))
        text(d, (W / 2, 62), 'TUESDAY MIXED LEAGUE', 'tall', 40, '#1c2a5a', 380); text(d, (W / 2, 98), 'STANDINGS', 'sans', 20, '#b02a20')
        rows = [('GUTTER SNIPES', '31-9'), ('LOS AMIGOS', '29-11'), ('PIN PALS', '24-16'), ('SPLIT HAPPENS', '20-20'), ('THE ROLL MODELS', '17-23'), ('ALLEY CATS', '12-28'), ('TEAM SOBCHAK', '4-36')]
        for i, (a, b) in enumerate(rows):
            y = 135 + i * 30; text(d, (85, y), f'{i + 1}. {a}', 'mono', 19, '#222222', anchor='lm'); text(d, (W - 85, y), b, 'mono', 19, '#222222', anchor='rm')
        d.ellipse([70, 300, W - 70, 332], outline=rgb('#c8281e'), width=4)
        for cx in (80, W - 80): d.ellipse([cx - 8, 38, cx + 8, 54], fill=rgb('#c8281e'))
    card('board', 500, 360, '#a87a48', board, .9)

    def sheet(d, W, H, im):
        r = random.Random(3)
        for i in range(11): d.line([(60 + i * 36, 30), (60 + i * 36, 230)], fill=(90, 110, 160), width=2)
        for j in range(6): d.line([(10, 30 + j * 40), (420, 30 + j * 40)], fill=(90, 110, 160), width=2)
        for j in range(5):
            d.line([(16, 52 + j * 40), (52, 50 + j * 40)], fill=(40, 40, 40), width=4)
            for i in range(r.randrange(4, 9)):
                x, y = 60 + i * 36, 30 + j * 40
                text(d, (x + 26, y + 11), r.choice('X/8976'), 'marker', 16, '#222222'); text(d, (x + 18, y + 28), str(r.randrange(10, 180)), 'brush', 18, '#222222')
    card('sheet', 430, 250, '#e8e4c8', sheet, .4, .1)

    def poster(d, W, H, im):
        d.polygon(star(W / 2, 150, 40, 150, 16, 0, 100), fill=rgb('#e9b23a')); draw_pin(d, W / 2, 250, 200)
        text(d, (W / 2, 290), 'BOWL 300', 'slab', 44, '#fff0c8', 240); text(d, (W / 2, 335), 'WIN A FREE YEAR', 'tall', 34, '#f0c040', 240)
    card('poster1', 270, 370, '#b8321e', poster)

    def poster2(d, W, H, im):
        d.ellipse([45, 50, 225, 230], fill=rgb('#d6337a')); d.ellipse([80, 80, 120, 110], fill=rgb('#f08ab8'))
        for ox, oy in ((130, 120), (165, 125), (150, 170)): d.ellipse([ox - 11, oy - 11, ox + 11, oy + 11], fill=(30, 10, 20))
        text(d, (W / 2, 280), 'Comet', 'script', 56, '#8fe0e0'); text(d, (W / 2, 338), 'CUSTOM BALLS', 'tall', 36, '#ffffff')
    card('poster2', 270, 370, '#1c2050', poster2)

    def rates(d, W, H, im):
        text(d, (W / 2, 40), 'RATES', 'tall', 54, '#ffffff')
        for i, (a, b) in enumerate([('PER GAME', '$2.50'), ('SHOE RENTAL', '$1.50'), ('KIDS', '$1.25')]):
            text(d, (24, 100 + i * 44), a, 'tall', 36, '#f4ecd8', anchor='lm'); text(d, (W - 24, 100 + i * 44), b, 'tall', 36, '#f0c040', anchor='rm')
    card('rates', 270, 240, '#1f4f5a', rates)

    def closed(d, W, H, im):
        d.rectangle([6, 6, W - 7, H - 7], outline=(30, 30, 30), width=6)
        text(d, (W / 2, 70), 'LANES CLOSED', 'tall', 80, '#1a1a1a', 300); text(d, (W / 2, 150), 'FOR CLEANING', 'tall', 60, '#b02a20', 300)
    card('closed', 340, 200, '#f0c020', closed)

    def rules(d, W, H, im):
        text(d, (W / 2, 45), 'NO STREET SHOES', 'tall', 48, '#b02a20', 300); text(d, (W / 2, 100), 'BEYOND THIS POINT', 'tall', 40, '#222222', 300)
    card('rules', 340, 140, '#f4ecd8', rules)

    def emblem(d, W, H, im):
        d.ellipse([10, 10, W - 10, H - 10], fill=rgb('#e8dcc0'), outline=rgb('#8a7a60'), width=5)
        d.polygon(star(W / 2, H / 2, 16, 58, 8, 0, 34), fill=rgb('#2a3fa0'))
    card('emblem', 150, 150, '#d8c8a8', emblem, .3, .05)

    def keys(d, W, H, im):
        r = random.Random(1)
        for i in range(6):
            for j in range(4): d.rounded_rectangle([14 + i * 38, 14 + j * 32, 44 + i * 38, 38 + j * 32], 5, fill=rgb(r.choice(['#d8d0c0', '#d8d0c0', '#c8402c', '#2a5fa0', '#e0a030'])))
    card('keys', 250, 150, '#2a2a2e', keys, .4, .1)

    def clock(d, W, H, im):
        d.ellipse([4, 4, W - 4, H - 4], fill=rgb('#f4ecd8'), outline=(40, 40, 40), width=10)
        for i in range(12):
            a = i * math.pi / 6; d.line([(W / 2 + 90 * math.cos(a), H / 2 + 90 * math.sin(a)), (W / 2 + 105 * math.cos(a), H / 2 + 105 * math.sin(a))], fill=(30, 30, 30), width=6)
        d.line([(W / 2, H / 2), (W / 2 - 50, H / 2 - 30)], fill=(20, 20, 20), width=9); d.line([(W / 2, H / 2), (W / 2 + 60, H / 2 - 60)], fill=(20, 20, 20), width=6)
    card('clock', 250, 250, '#c8402c', clock, .3, .1)

    # lane numbers 13..28
    for n in range(13, 29):
        im = Image.new('RGB', (112, 54), rgb('#f4e6c0')); d = ImageDraw.Draw(im); text(d, (56, 29), str(n), 'tall', 54, '#8a2a1c'); A.add(f'n{n}', im, .4)
    S('signs', A.done().im, 'chalk', tile=0, rough=A.rough, depth=.001, bump=.3); RECTS['signs'] = A.rects()


def neon():
    A = Atlas(1024, 1024, '#000000')
    def add(name, W, H, fn, spread=9): A.add(name, glowtext((W, H), lambda d: fn(d, W, H), '#050404', spread).resize((int(W * .88), int(H * .88)), Image.LANCZOS))
    add('cocktails', 500, 150, lambda d, W, H: text(d, (W / 2, H / 2), 'Cocktails', 'script', 84, '#ff3a7a', 440))
    add('bar', 240, 150, lambda d, W, H: (d.rounded_rectangle([20, 20, W - 20, H - 20], 30, outline=rgb('#30d0ff'), width=7), text(d, (W / 2, H / 2 + 4), 'BAR', 'round', 80, '#ffb030')))
    add('open', 240, 150, lambda d, W, H: (d.ellipse([16, 20, W - 16, H - 20], outline=rgb('#4060ff'), width=7), text(d, (W / 2, H / 2), 'OPEN', 'round', 62, '#ff3030')))

    def beer(d, W, H):
        d.ellipse([20, 20, W - 20, H - 20], outline=rgb('#30ff70'), width=8); d.ellipse([40, 40, W - 40, H - 40], outline=rgb('#ffd030'), width=5)
        text(d, (W / 2, H / 2 - 18), 'COLD', 'round', 54, '#ff4030'); text(d, (W / 2, H / 2 + 36), 'LAGER', 'round', 40, '#40c0ff')
    add('beer', 260, 260, beer)

    def glass(d, W, H):
        c = rgb('#40ffd0'); d.line([(50, 60), (210, 60), (130, 150), (50, 60)], fill=c, width=8, joint='curve'); d.line([(130, 150), (130, 215)], fill=c, width=8); d.line([(90, 220), (170, 220)], fill=c, width=8)
        d.ellipse([135, 70, 165, 100], outline=rgb('#ff4060'), width=7); d.line([(150, 85), (200, 25)], fill=rgb('#ffe040'), width=6)
    add('glass', 260, 260, glass)

    def bowlpin(d, W, H):
        d.line(pin_shape(W / 2, 240, 220) + [pin_shape(W / 2, 240, 220)[0]], fill=rgb('#fff0e0'), width=7)
        d.line([(W / 2 - 14, 95), (W / 2 + 14, 95)], fill=rgb('#ff3030'), width=8)
    add('pin', 200, 260, bowlpin)
    add('house', 760, 170, lambda d, W, H: text(d, (W / 2, H / 2), HOUSE, 'lobster', 110, '#ff8a30', 700), 12)
    add('exit', 220, 110, lambda d, W, H: text(d, (W / 2, H / 2), 'EXIT', 'sans', 64, '#ff2010'), 5)
    add('shoes', 500, 120, lambda d, W, H: text(d, (W / 2, H / 2), 'SHOE RENTAL', 'round', 70, '#40d8ff', 460), 7)
    add('arcade', 480, 120, lambda d, W, H: text(d, (W / 2, H / 2), 'GAMES', 'round', 80, '#d050ff', 440), 8)

    # jukebox face and arcade screens
    im = Image.new('RGB', (240, 240), (20, 8, 30)); d = ImageDraw.Draw(im)
    for i, c in enumerate(['#ff3030', '#ff9020', '#ffe040', '#40e080', '#40a0ff', '#c050ff']): d.arc([10 + i * 12, 10 + i * 12, 230 - i * 12, 230 - i * 12], 180, 360, fill=rgb(c), width=10)
    for i in range(6): d.rectangle([50 + (i % 2) * 75, 125 + (i // 2) * 34, 115 + (i % 2) * 75, 150 + (i // 2) * 34], fill=(240, 220, 180))
    A.add('juke', im.resize((200, 200), Image.LANCZOS))
    im = Image.new('RGB', (240, 240), (5, 5, 20)); d = ImageDraw.Draw(im); r = random.Random(5)
    for j in range(4):
        for i in range(7):
            x, y = 30 + i * 28, 40 + j * 26; c = [(255, 80, 80), (255, 200, 60), (80, 255, 120), (80, 180, 255)][j]
            d.rectangle([x, y, x + 16, y + 10], fill=c); d.rectangle([x + 3, y + 10, x + 6, y + 14], fill=c); d.rectangle([x + 10, y + 10, x + 13, y + 14], fill=c)
    d.polygon([(120, 200), (135, 222), (105, 222)], fill=(240, 240, 240)); d.rectangle([119, 160, 121, 175], fill=(255, 255, 255))
    text(d, (120, 16), '004250', 'mono', 18, '#ffffff'); A.add('game', im.resize((200, 200), Image.LANCZOS))
    # backlit bottle shelf glow
    x, y = grid(120, 240); g = np.exp(-((y - 110) / 70) ** 2) * (.8 + .2 * np.sin(x / 30))
    A.add('shelf', img(f3('#ffb060')[None, None] * g[..., None] * .8))
    S('neon', A.done().im, tile=0, emit=2.2); RECTS['neon'] = A.rects()


def screens():
    """Idle overhead score monitors."""
    A = Atlas(512, 512, '#000000')
    for k in range(2):
        W, H = 500, 244; im = Image.new('RGB', (W, H), (12, 24, 90)); d = ImageDraw.Draw(im); r = random.Random(k + 4)
        d.rectangle([0, 0, W, 30], fill=(170, 30, 40)); text(d, (W / 2, 16), f'LANE {17 + k * 6}', 'mono', 20, '#ffe060')
        for j, nm in enumerate(['ROZ', 'HAL', 'BEV', 'GUS'] if k else ['MAE', 'LOU', 'SID', 'DOT']):
            y = 40 + j * 50; d.rectangle([6, y, W - 6, y + 44], outline=(90, 130, 255), width=2); text(d, (40, y + 22), nm, 'mono', 20, '#ffffff'); tot = 0
            for i in range(10):
                x = 76 + i * 36; d.line([(x, y), (x, y + 44)], fill=(90, 130, 255), width=1)
                if i < 6 + k * 2:
                    v = r.choice(['X', '9/', '8/', '72', 'X', '81']); tot += 18 if 'X' in v else 14 if '/' in v else int(v[0]) + int(v[1])
                    text(d, (x + 18, y + 12), v, 'mono', 15, '#ffe060'); text(d, (x + 18, y + 32), str(tot), 'mono', 14, '#ffffff')
            text(d, (464, y + 22), str(tot), 'mono', 20, '#60ff90')
        a = arr(im); a[::3] *= .7; A.add(f's{k}', img(a))
    S('screen', A.done().im, tile=0, emit=1.3); RECTS['screen'] = A.rects()


def lotsigns():
    A = Atlas(1024, 1024, '#202020')
    def card(name, W, H, bg, fn, rough=.7, k=.4):
        im = Image.new('RGB', (W, H), rgb(bg)); d = ImageDraw.Draw(im); fn(d, W, H); A.add(name, age(im, k, len(name) * 3), rough)

    def repair(d, W, H):
        d.rectangle([8, 8, W - 9, H - 9], outline=rgb('#b02a20'), width=10)
        text(d, (W / 2, 70), 'HALVORSEN BROS.', 'slab', 78, '#1e2a50', 900); text(d, (W / 2, 160), 'AUTO REPAIR & BODY', 'tall', 90, '#b02a20', 900)
        text(d, (W / 2, 240), 'BRAKES · TUNE-UPS · TRANSMISSIONS · TOWING', 'sans', 34, '#1e2a50', 900)
    card('repair', 1000, 290, '#e6e0d0', repair)

    def tow(d, W, H):
        d.rectangle([0, 0, W, 70], fill=rgb('#c02020')); text(d, (W / 2, 38), 'TOW AWAY', 'tall', 60, '#ffffff', 220)
        for i, s in enumerate(['CUSTOMER', 'PARKING ONLY', 'VIOLATORS TOWED', 'AT OWNER\'S COST']): text(d, (W / 2, 105 + i * 48), s, 'tall', 44, '#1a1a1a', 220)
    card('tow', 250, 300, '#eeeeea', tow)

    def access(d, W, H):
        c = (240, 240, 240); d.ellipse([105, 30, 145, 70], fill=c); d.line([(122, 80), (122, 150), (180, 150), (205, 210)], fill=c, width=20, joint='curve')
        d.line([(122, 110), (170, 110)], fill=c, width=16); d.arc([60, 120, 170, 230], 300 - 360 + 200, 440, fill=c, width=18)
    card('access', 250, 260, '#2a4a9a', access, .8, .6)

    def liquor(d, W, H):
        text(d, (W / 2, 80), 'LIQUOR', 'slab', 110, '#c02020', 440); text(d, (W / 2, 190), 'COLD BEER · WINE · ICE', 'tall', 60, '#1e2a50', 440)
    card('liquor', 480, 250, '#f0e8d0', liquor)

    def mural(d, W, H):
        d.polygon(star(W / 2, H / 2, 30, 150, 12, 0, 90), fill=rgb('#e9b23a')); text(d, (W / 2, H / 2), 'Starlite', 'script', 90, '#c8402c', 440, stroke_width=5, stroke_fill=(250, 240, 220))
    card('mural', 480, 300, '#1f5f6a', mural)

    def phone(d, W, H): text(d, (W / 2, H / 2), 'PHONE', 'sans', 70, '#ffffff', 400)
    card('phone', 480, 110, '#1e4aa0', phone, .4, .2)

    def nopark(d, W, H): text(d, (W / 2, H / 2), 'NO PARKING', 'tall', 90, '#e8e0d0', 460)
    card('nopark', 500, 110, '#3a3a3a', nopark, .9, .7)
    S('lotsigns', A.done().im, 'chalk', tile=0, rough=A.rough, depth=.001, bump=.3); RECTS['lotsigns'] = A.rects()

    B = Atlas(1024, 512, '#000000')
    B.add('bowl', glowtext((1000, 300), lambda d: (d.rounded_rectangle([20, 20, 980, 280], 60, outline=rgb('#ff3a8a'), width=10), text(d, (500, 155), 'BOWL', 'round', 230, '#40e0ff', 860)), '#08060c', 16, 1.6))
    B.add('name', glowtext((700, 180), lambda d: text(d, (350, 90), 'Starlite', 'script', 120, '#ffc040', 640), '#08060c', 12, 1.5))
    B.add('open', glowtext((290, 180), lambda d: (d.ellipse([16, 24, 274, 156], outline=rgb('#4060ff'), width=8), text(d, (145, 92), 'OPEN', 'round', 70, '#ff3030')), '#08060c', 8))
    S('lotneon', B.im, tile=0, emit=3.0); RECTS['lotneon'] = B.rects()


if __name__ == '__main__':
    only = sys.argv[1:]
    p = os.path.join(HERE, 'rects.json')
    if os.path.exists(p): RECTS.update(json.load(open(p)))
    for f in (maple, walnut, barwood, tiles, carpet, ceiling, block, concrete, mask, banners, signs, neon, screens, lotsigns):
        if not only or f.__name__ in only: f(); print(f.__name__)
    json.dump(RECTS, open(p, 'w'), indent=0)
