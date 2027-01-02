"""Surfaces for the shared props and vehicles (pack `look`).
/tmp/bl/env/bin/python tests/big-lebowski/art/own/lanes/looktex.py"""
from paint import *
import rugs

O = 'look'
S = lambda name, *a, **k: extkit.surface(O, 'look_' + name, *a, **k)
RECTS = {}


def mute(a, k, g=1.):
    a = np.asarray(a, np.float32); l = lum(a)[..., None]; return np.clip((l + (a - l) * k) * g, 0, 1)


def rugmaps():
    a, h = rugs.heriz(); S('rug', mute(a, .7, .95), 'cloth', tile=0, rough=.95, height=h, depth=.006, relief=2, sheen=.5)
    a, h = rugs.kashan(); S('rug2', mute(a, .85, .95), 'cloth', tile=0, rough=.85, height=h, depth=.006, relief=2, sheen=.7, big=1)


# ---------------------------------------------------------------- car paint
def carpaint(name, base, rust, seed, char=0., dents=0.):
    """Livery for the Torino. Top 600 rows are the side (u along the car, v up), the rest the top view."""
    W, H = 1024, 1024; x, y = grid(H, W)
    side = y < 600; v = np.where(side, 1 - y / 596, 0)  # 0 on the ground, 1 at the roof
    u = x / W; L, Hc = 5.2, 1.4
    Z = (u - .5) * L; Y = v * Hc; X = ((y - 600) / 420 - .5) * 2.0
    n1 = noise(H, W, (6, 12), 6, seed); n2 = noise(H, W, (30, 60), 4, seed + 1); n3 = noise(H, W, (6, 90), 3, seed + 2); g = grain(H, W, seed, 1)
    hs = noise(H, W, (60, 10), 4, seed + 3); n4 = noise(H, W, (10, 20), 5, seed + 4)
    col = np.broadcast_to(f3(base), (H, W, 3)).copy() * (.92 + .14 * n1)[..., None]
    # sun-baked upper surfaces go tan
    fade = np.where(side, ss(1.0, 1.4, Y) * .5, .45 + .3 * n1)
    col = lerp(col, f3('#b8a888'), fade * (.6 + .4 * n4))
    col = lerp(col, f3('#c8c8b4'), ss(.5, .9, n4) * .25)
    # rust gathers along the crease, over the arches, at the sills and door bottoms
    crease = np.exp(-((Y - .665) / .05) ** 2) * (.35 + .65 * ss(.25, .55, n4))
    low = (1 - ss(.25, .58, Y + (n1 - .5) * .25))
    arch = sum(np.exp(-((np.hypot(Z - c, Y - .35) - .42) / .09) ** 2) for c in (1.62, -1.38))
    doors = sum(np.exp(-((Z - c) / .04) ** 2) * (Y < .9) for c in (.74, -.47, -1.2))
    drip = ss(.55, .9, n3) * ss(.68, .6, Y) * ss(.3, .5, Y)
    fs = crease * .55 + low * .5 + arch * .5 + doors * .25 + drip * .25 + (n1 - .5) * .5 + (hs - .5) * .35 + (n2 - .5) * .3
    edge = ss(.6, .95, np.abs(X)) + ss(2.3, 2.6, np.abs(Z)) * .7 + np.exp(-((Z - .95) / .1) ** 2) * .5 + np.exp(-((Z + 1.85) / .1) ** 2) * .4
    ft = edge * .35 + (n1 - .5) * .6 + (n2 - .5) * .35 - .2
    f = np.where(side, fs, ft)
    th = .62 - rust * .5
    rm = ss(th, th + .08, f); halo = ss(th - .18, th, f)
    rc = lerp(np.broadcast_to(f3('#4a2614'), (H, W, 3)), f3('#8e4e26'), n2 * .7 + hs * .3) * (1 + .12 * g[..., None])
    col = lerp(col, f3('#8a6a48'), halo * .5); col = lerp(col, rc, rm)
    dirt = np.where(side, (1 - ss(.2, .7, Y)) * (.5 + .5 * n2), n1 * .25)
    col = lerp(col, f3('#6e604c'), np.clip(dirt, 0, 1) * .4)
    rough = .5 + .15 * n1 + .4 * rm; h = .6 + (n2 - .5) * .06 - rm * .15 + rm * g * .04
    if char:
        c = lerp(np.broadcast_to(f3('#1a1715'), (H, W, 3)), f3('#4a3c32'), ss(.4, .9, n2)) * (1 + .25 * g[..., None])
        c = lerp(c, f3('#8a847c'), ss(.65, .95, n1 * .6 + n2 * .5) * .55)
        c = lerp(c, f3('#6a3418'), ss(.55, .8, n4 * .5 + n2 * .5) * .7)
        keep = np.where(side, (1 - ss(.3, .55, Y + (n1 - .5) * .3)), 0) * .7
        col = lerp(c, col * .55, keep); rough = .85 + .1 * n2; h = .5 + (n2 - .5) * .4 + g * .05
    if dents:
        r = np.random.default_rng(seed)
        for _ in range(int(50 * dents)):
            cx, cy, rr = r.uniform(0, W), r.uniform(0, H), r.uniform(15, 45)
            h = h - .4 * np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / rr ** 2)
        im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
        for _ in range(int(70 * dents)):
            cx, cy, l = r.uniform(0, W), r.uniform(0, H), r.uniform(20, 120); d.line([(cx, cy), (cx + l, cy + r.uniform(-15, 15))], fill=200, width=2)
        sc = np.asarray(im, np.float32) / 255; col = lerp(col, f3('#8a8884'), sc * .7); h = h - sc * .1
    S(name, col, 'car' if not char else 'chalk', tile=0, rough=np.clip(rough, 0, 1), height=np.clip(h, 0, 1), depth=.004, relief=3, bump=1.2)


def paints():
    carpaint('torino', '#93a58a', .62, 11)
    carpaint('torinow', '#8f9e84', .78, 11, dents=1)
    carpaint('burnt', '#8a9e84', .7, 12, char=1, dents=.6)


# ---------------------------------------------------------------- labels and trim
def labels():
    A = Atlas(2048, 2048, '#808080', 6)

    def card(name, W, H, bg, fn, rough=.5, metal=0., k=.15, hgt=None, edge=False):
        im = Image.new('RGB', (W, H), rgb(bg)); d = ImageDraw.Draw(im); fn(d, W, H, im)
        if k: im = age(im, k, sum(map(ord, name)), edge)
        A.add(name, im, rough, hgt, metal)

    def twice(fn):
        def g(d, W, H, im):
            for o in (0, W // 2): fn(d, o + W // 4, W // 2, H)
        return g

    # coffee can
    def can(d, cx, W, H):
        d.rectangle([cx - W / 2, 0, cx + W / 2, 26], fill=rgb('#e8b830')); d.rectangle([cx - W / 2, H - 30, cx + W / 2, H], fill=rgb('#e8b830'))
        d.pieslice([cx - 110, 40, cx + 110, 260], 180, 360, fill=rgb('#f0a020'))
        d.polygon([(cx - 200, 160), (cx - 90, 80), (cx - 30, 130), (cx + 50, 70), (cx + 200, 160)], fill=rgb('#7a1010'))
        text(d, (cx, 215), 'Hillcrest', 'lobster', 110, '#ffffff', W - 60, stroke_width=4, stroke_fill=rgb('#5a0a0a'))
        text(d, (cx, 300), 'COFFEE', 'slab', 64, '#ffe9a0', W - 80); text(d, (cx, 352), 'MOUNTAIN ROASTED', 'sans', 24, '#ffffff', W - 100)
    card('can', 1024, 400, '#c01818', twice(can), .35, .3, .1)

    def beer(d, cx, W, H):
        d.ellipse([cx - 100, 20, cx + 100, H - 20], fill=rgb('#b02020'), outline=rgb('#e0b040'), width=8)
        text(d, (cx, H / 2 - 10), 'Sierra', 'script', 54, '#fff4d8', 170); text(d, (cx, H / 2 + 40), 'LAGER', 'sans', 22, '#f0c040')
    card('beer', 512, 180, '#efe6cc', twice(beer), .6)

    def sarsa(d, cx, W, H):
        d.rectangle([cx - W / 2 + 8, 8, cx + W / 2 - 8, H - 8], outline=rgb('#5a2a14'), width=5)
        text(d, (cx, 50), 'Prairie Rose', 'script', 40, '#7a1a2a', W - 40)
        for i in range(6): a = i * 1.047; d.ellipse([cx + 16 * math.cos(a) - 14, 115 + 16 * math.sin(a) - 14, cx + 16 * math.cos(a) + 14, 115 + 16 * math.sin(a) + 14], fill=rgb('#b03a4a'))
        d.ellipse([cx - 10, 105, cx + 10, 125], fill=rgb('#e0b040')); text(d, (cx, 170), 'SARSAPARILLA', 'serif', 28, '#3a1a0a', W - 40)
    card('sarsa', 512, 200, '#e6d2a8', twice(sarsa), .7, k=.3)

    def kahlua(d, cx, W, H):
        d.rectangle([cx - W / 2, 0, cx + W / 2, 40], fill=rgb('#b02018')); d.rectangle([cx - W / 2, H - 40, cx + W / 2, H], fill=rgb('#b02018'))
        d.pieslice([cx - 90, 60, cx + 90, 240], 180, 360, fill=rgb('#b02018')); d.rectangle([cx - 90, 150, cx + 90, 230], fill=rgb('#b02018'))
        text(d, (cx, 180), 'Cafeluna', 'lobster', 70, '#f6d060', 170); text(d, (cx, 262), 'COFFEE LIQUEUR', 'serif', 24, '#3a1a0a', W - 40)
    card('kahlua', 512, 330, '#e8b830', twice(kahlua), .5)

    def vodka(d, cx, W, H):
        d.rectangle([cx - W / 2, 20, cx + W / 2, 34], fill=rgb('#c01818')); d.rectangle([cx - W / 2, H - 34, cx + W / 2, H - 20], fill=rgb('#c01818'))
        d.polygon(star(cx, 90, 14, 36, 8), fill=rgb('#c01818')); text(d, (cx, 165), 'ZIMOV', 'serif', 54, '#1a1a1a', W - 40)
        text(d, (cx, 225), 'VODKA', 'serif', 44, '#c01818', W - 60)
    card('vodka', 512, 300, '#f4f2ec', twice(vodka), .5)

    def carton(d, W, H, im):
        d.rectangle([0, 150, W, 330], fill=rgb('#2a5ab0')); text(d, (W / 2, 80), 'Meadow', 'script', 60, '#2a5ab0', W - 30)
        text(d, (W / 2, 205), 'HALF', 'slab', 70, '#ffffff'); text(d, (W / 2, 280), '& HALF', 'slab', 60, '#ffffff', W - 30)
        text(d, (W / 2, 400), 'ONE PINT', 'sans', 30, '#2a5ab0'); d.ellipse([W / 2 - 50, 440, W / 2 + 50, 520], fill=rgb('#e8c040'))
    card('carton', 256, 560, '#f4f4f0', carton, .4)

    def keys(d, W, H, im):
        d.rectangle([20, 20, W - 20, 80], fill=(20, 10, 10)); text(d, (W / 2, 50), '555 0142', 'mono', 30, '#ff3020', W - 50)
        for i, s in enumerate('123456789*0#'):
            x, y = 28 + (i % 3) * 52, 170 + (i // 3) * 50; d.rounded_rectangle([x, y, x + 40, y + 36], 6, fill=(150, 150, 150)); text(d, (x + 20, y + 18), s, 'sans', 22, '#111111')
        for i, c in enumerate(('#30a040', '#c02020', '#808080')): d.rounded_rectangle([28 + i * 52, 110, 68 + i * 52, 145], 6, fill=rgb(c))
    card('keys', 200, 400, '#2a2a2c', keys, .4, k=.05)

    def beeper(d, W, H, im):
        d.rectangle([20, 30, W - 20, 110], fill=(120, 140, 100)); text(d, (W / 2, 70), '555-0199', 'mono', 30, '#1a2010', W - 50)
        for i in range(3): d.ellipse([40 + i * 50, 150, 70 + i * 50, 180], fill=(90, 90, 90))
    card('beeper', 200, 260, '#1c1c1e', beeper, .4, k=.05)

    def remote(d, W, H, im):
        r = random.Random(2); d.ellipse([20, 20, 50, 50], fill=(200, 30, 30))
        for j in range(10):
            for i in range(3): d.rounded_rectangle([18 + i * 36, 80 + j * 36, 44 + i * 36, 102 + j * 36], 5, fill=r.choice([(120, 120, 120), (90, 90, 90), (60, 90, 160)]))
    card('remote', 140, 480, '#1e1e20', remote, .4, k=.05)

    def scribble(d, x0, y0, x1, y1, c='#333344', gap=22, seed=1):
        r = random.Random(seed); y = y0
        while y < y1:
            x = x0; end = x1 - r.uniform(0, (x1 - x0) * .4)
            while x < end:
                l = r.uniform(15, 50); d.line([(x + t, y + r.uniform(-3, 3)) for t in range(0, int(l), 5)], fill=rgb(c), width=3); x += l + 10
            y += gap

    def sheet(d, W, H, im):
        text(d, (W / 2, 40), 'MEMORANDUM', 'serif', 28, '#222222'); scribble(d, 30, 90, W - 30, H - 40, seed=3)
    card('sheet', 300, 400, '#f2efe6', sheet, .85)

    def form(d, W, H, im):
        text(d, (W / 2, 34), 'INCIDENT REPORT', 'sans', 26, '#1a2a5a', W - 40)
        for j in range(9): d.rectangle([20, 70 + j * 34, W - 20, 104 + j * 34], outline=(90, 100, 140), width=2)
        scribble(d, 30, 90, W - 40, 250, '#1a2a8a', 34, 5)
    card('form', 300, 400, '#f4f4f0', form, .85)

    def notepad(d, W, H, im):
        for y in range(60, H, 26): d.line([(0, y), (W, y)], fill=(150, 170, 210), width=2)
        d.line([(40, 0), (40, H)], fill=(220, 120, 120), width=2)
    card('notepad', 240, 360, '#f6f0d8', notepad, .85, k=.05)

    def envelope(d, W, H, im):
        d.line([(0, 0), (W / 2, 110), (W, 0)], fill=rgb('#a88850'), width=4); d.ellipse([W / 2 - 14, 80, W / 2 + 14, 108], fill=rgb('#8a2a20'))
        scribble(d, 70, 200, W - 70, 280, '#2a2a40', 30, 8)
    card('envelope', 320, 400, '#c8a870', envelope, .85, k=.3, edge=True)

    def news(d, W, H, im):
        r = random.Random(4); text(d, (W / 2, 36), 'The Valley Courier', 'serif', 44, '#222222', W - 40); d.line([(20, 66), (W - 20, 66)], fill=(30, 30, 30), width=3)
        text(d, (W / 2, 100), 'COUNCIL DELAYS VOTE AGAIN', 'serif', 34, '#222222', W - 40)
        for c in range(5):
            for y in range(135, H - 10, 9): d.line([(20 + c * 96, y), (20 + c * 96 + r.uniform(60, 86), y)], fill=(110, 108, 100), width=3)
        d.rectangle([116, 200, 300, 330], fill=(120, 118, 110)); d.ellipse([170, 220, 240, 290], fill=(70, 70, 66))
    card('news', 512, 512, '#d8d2c0', news, .9, k=.4)

    def record(d, W, H, im):
        d.rectangle([0, 0, W, H], fill=rgb('#141414'))
        for i in range(3):  # three stark figures in red
            cx = 136 + i * 120
            d.polygon([(cx - 55, 470), (cx - 45, 340), (cx, 320), (cx + 45, 340), (cx + 55, 470)], fill=rgb('#c01818'))
            d.polygon([(cx - 8, 330), (cx + 8, 330), (cx + 5, 420), (cx, 430), (cx - 5, 420)], fill=(15, 15, 15))
            d.ellipse([cx - 30, 245, cx + 30, 325], fill=rgb('#e8e0d0')); d.pieslice([cx - 32, 240, cx + 32, 310], 180, 360, fill=(90, 90, 90))
            d.rectangle([cx - 16, 282, cx - 6, 287], fill=(20, 20, 20)); d.rectangle([cx + 6, 282, cx + 16, 287], fill=(20, 20, 20)); d.rectangle([cx - 8, 306, cx + 8, 309], fill=(90, 30, 30))
        d.rectangle([0, 470, W, 480], fill=rgb('#f0f0f0'))
        text(d, (W / 2, 100), 'AUTOBAHN', 'slab', 70, '#f0f0f0', W - 60); text(d, (W / 2, 175), 'SCHRAUBEN & STROM', 'mono', 36, '#e02020', W - 80)
    card('record', 512, 512, '#141414', record, .45, k=.25, edge=True)

    def menu(d, W, H, im):
        d.rectangle([14, 14, W - 14, H - 14], outline=rgb('#e0b860'), width=5)
        text(d, (W / 2, 120), 'Menu', 'script', 90, '#f0d080'); 
        for i in range(4): d.ellipse([W / 2 - 80, 330 - i * 22, W / 2 + 80, 370 - i * 22], fill=rgb('#d8a050'), outline=rgb('#8a5a20'), width=3)
        d.rectangle([W / 2 - 18, 270, W / 2 + 18, 286], fill=rgb('#fff0a0'))
    card('menu', 320, 450, '#8a2420', menu, .3, k=.2, edge=True)

    def tape(d, W, H, im):
        d.rounded_rectangle([16, 16, W - 16, H - 60], 10, fill=rgb('#e8e0c8')); d.rectangle([16, 16, W - 16, 50], fill=rgb('#d8602a'))
        text(d, (W / 2, 75), 'League playoffs 87', 'brush', 34, '#1a2a8a', W - 60); d.rounded_rectangle([90, 100, W - 90, 160], 12, fill=(30, 30, 30))
        for x in (130, W - 130): d.ellipse([x - 22, 108, x + 22, 152], fill=(230, 230, 230)); d.ellipse([x - 10, 120, x + 10, 140], fill=(30, 30, 30))
    card('tape', 400, 260, '#262628', tape, .4)

    def photo(d, W, H, im):
        d.rectangle([16, 16, W - 16, H - 60], fill=rgb('#8ab0d8')); d.rectangle([16, 200, W - 16, H - 60], fill=rgb('#c8a850'))
        d.rectangle([150, 120, 270, 210], fill=rgb('#a02a20')); d.polygon([(140, 122), (210, 70), (280, 122)], fill=rgb('#5a5a5a')); d.rectangle([195, 160, 225, 210], fill=(240, 240, 230))
        d.rectangle([90, 100, 125, 210], fill=rgb('#b8b8b0')); d.pieslice([90, 82, 125, 118], 180, 360, fill=rgb('#888888'))
        for x in range(30, 280, 40): d.polygon([(x, 40), (x + 30, 40), (x + 15, 70)], fill=rgb(['#d03a30', '#f0c030', '#3a70c0'][(x // 40) % 3]))
        d.line([(16, 40), (W - 16, 40)], fill=(60, 50, 40), width=3)
        x = 140  # a young woman at the county fair
        d.ellipse([x - 34, 150, x + 34, 250], fill=rgb('#e0c070')); d.polygon([(x - 50, H - 60), (x - 34, 240), (x + 34, 240), (x + 50, H - 60)], fill=rgb('#c83a30'))
        d.ellipse([x - 24, 168, x + 24, 228], fill=rgb('#e8b898')); d.rectangle([x - 8, 224, x + 8, 244], fill=rgb('#e8b898'))
        d.arc([x - 10, 196, x + 10, 214], 20, 160, fill=rgb('#a02020'), width=3)
        for e in (-9, 9): d.ellipse([x + e - 3, 190, x + e + 3, 196], fill=(50, 40, 40))
        d.ellipse([x + 8, 262, x + 28, 282], fill=rgb('#2a50b0'))
    card('photo', 300, 400, '#f4f0e6', photo, .3)

    def cash(d, W, H, im):
        d.rectangle([8, 8, W - 8, H - 8], outline=rgb('#2a4a30'), width=6); d.ellipse([W / 2 - 45, 25, W / 2 + 45, H - 25], fill=rgb('#b8c4a8'), outline=rgb('#2a4a30'), width=4)
        d.ellipse([W / 2 - 18, 50, W / 2 + 18, 92], fill=rgb('#5a6a58')); d.pieslice([W / 2 - 34, 90, W / 2 + 34, 160], 180, 360, fill=rgb('#5a6a58'))
        for x, y in ((40, 36), (W - 40, 36), (40, H - 36), (W - 40, H - 36)): text(d, (x, y), '1', 'serif', 40, '#2a4a30')
        d.ellipse([W - 120, 60, W - 70, 110], outline=rgb('#2a7a40'), width=6)
    card('cash', 400, 170, '#d4d8c0', cash, .8, k=.3)

    def grocery(d, W, H, im):
        d.ellipse([W / 2 - 110, 120, W / 2 + 110, 340], outline=rgb('#a02a20'), width=10); text(d, (W / 2, 215), 'Fresh', 'script', 70, '#a02a20', 190); text(d, (W / 2, 280), 'MARKET', 'sans', 34, '#a02a20')
    card('grocery', 400, 512, '#b08a5a', grocery, .9, k=.4, edge=True)

    def boom(d, W, H, im):
        d.rectangle([0, 0, W, 70], fill=(20, 20, 22))
        for i in range(30): d.line([(40 + i * 14, 30), (40 + i * 14, 50 if i % 5 else 60)], fill=(220, 220, 200), width=2)
        d.line([(200, 20), (200, 64)], fill=(255, 60, 40), width=4)
        d.rectangle([190, 110, 322, 230], fill=(25, 25, 28)); d.rectangle([215, 135, 297, 185], fill=(90, 100, 110))
        for i in range(5): d.rectangle([192 + i * 26, 240, 214 + i * 26, 262], fill=(180, 180, 180))
    card('boom', 512, 270, '#3a3a40', boom, .4, .3)

    def speaker(d, W, H, im):
        for y in range(0, H, 8):
            for x in range((y // 8 % 2) * 4, W, 8): d.ellipse([x, y, x + 4, y + 4], fill=(10, 10, 10))
        d.ellipse([4, 4, W - 4, H - 4], outline=(190, 190, 190), width=8); d.ellipse([W / 2 - 30, H / 2 - 30, W / 2 + 30, H / 2 + 30], outline=(120, 120, 120), width=4)
    card('speaker', 200, 200, '#4a4a4e', speaker, .5, .5, 0)

    def pin(d, W, H, im):
        Y = lambda h: H * (1 - h / .381); red = rgb('#c4161c')
        d.rectangle([0, Y(.292), W, Y(.284)], fill=red); d.rectangle([0, Y(.232), W, Y(.224)], fill=red)
        for i in range(10):
            a, w = i * W / 10, W / 10
            d.polygon([(a, Y(.238)), (a + w, Y(.238)), (a + w, Y(.25)), (a + w * .82, Y(.272)), (a + w * .68, Y(.256)), (a + w * .5, Y(.278)), (a + w * .32, Y(.256)), (a + w * .18, Y(.272)), (a, Y(.25))], fill=red)
        for c in (.25, .75): d.polygon(star(c * W, Y(.125), 8, 26, 8, 0, 17), fill=red)
        d.rectangle([0, Y(.012), W, H], fill=(28, 26, 24))
    card('pin', 400, 400, '#f3efe6', pin, .25, k=.08)

    # swirled ball
    N = 400; x, y = grid(N); q = noise(N, N, 3, 5, 21); q2 = noise(N, N, 4, 4, 22); b = .5 + .5 * np.sin(q * 18 + q2 * 8)
    A.add('ball', img(lerp(lerp(np.broadcast_to(f3('#101c40'), (N, N, 3)), f3('#2a4a8a'), ss(.3, .7, q)), f3('#7a9ad0'), ss(.7, 1, b) * .7)), .15)

    def bagpatch(d, W, H, im):
        d.ellipse([6, 6, W - 6, H - 6], fill=rgb('#e0d0b0'), outline=rgb('#6a1a14'), width=8); draw_pin(d, W / 2 - 25, 160, 120); d.ellipse([95, 100, 160, 165], fill=rgb('#1a2a5a'))
    card('bagpatch', 200, 200, '#5a3a24', bagpatch, .6)

    # brushed aluminium with ribs
    x, y = grid(256, 512); rib = .5 + .5 * np.sin(y / 256 * 2 * math.pi * 8); br = noise(256, 512, (128, 2), 2, 5)
    A.add('alu', img(np.broadcast_to(f3('#b4b6b8'), (256, 512, 3)) * (.8 + .2 * rib + .1 * br)[..., None]), .4, rib, .6)

    # ---- vehicle trim
    def plate(txt, bg='#e8e8e4', fg='#1a2a6a', top='California', tc='#c02020'):
        def f(d, W, H, im):
            d.rounded_rectangle([4, 4, W - 4, H - 4], 12, outline=rgb(fg), width=4); text(d, (W / 2, 26), top, 'script', 28, tc, W - 60); text(d, (W / 2, 80), txt, 'tall', 76, fg, W - 30)
        return f
    card('plate1', 256, 128, '#1e3a8a', plate('576 UKE', fg='#f0c020', tc='#f0c020'), .5, k=.5)
    card('plate2', 256, 128, '#e8e8e4', plate('2LMB 418'), .4)
    card('plate3', 256, 128, '#e8e8e4', plate('2RDL 907'), .4)
    card('plate4', 256, 128, '#e8e8e4', plate('1044217', top='CA EXEMPT'), .4)
    card('plate5', 256, 128, '#e8e8e4', plate('3KXT 260'), .4)

    def grille(kind):
        W, H = 512, 128; x, y = grid(H, W)
        if kind == 'bars': m = (np.sin(y / 16 * 6.283) > .2).astype(np.float32)
        elif kind == 'egg': m = (((x % 32) < 7) | ((y % 32) < 7)).astype(np.float32)
        elif kind == 'vert': m = ((x % 14) < 6).astype(np.float32)
        else: m = (((x % 20) < 5) | ((y % 20) < 5)).astype(np.float32) * .6
        m = np.maximum(m, ((x < 8) | (x > W - 8) | (y < 8) | (y > H - 8)).astype(np.float32))
        c = f3('#c8c8c8') if kind != 'mesh' else f3('#505050')
        A.add('g_' + kind, img(lerp(np.broadcast_to(f3('#0c0c0c'), (H, W, 3)), c, m)), .3, blur(m, 1.5, False), m)
    for k in ('bars', 'egg', 'vert', 'mesh'): grille(k)

    x, y = grid(128, 256); fl = .5 + .5 * np.sin(x / 8 * 6.283)
    A.add('lens', img(np.broadcast_to(f3('#e8e8e8'), (128, 256, 3)) * (.75 + .25 * fl)[..., None]), .1, fl, 0.)
    x, y = grid(200); rr = np.hypot(x - 100, y - 100); ring = .5 + .5 * np.sin(rr / 5)
    A.add('roundlens', img(np.broadcast_to(f3('#e8e8e8'), (200, 200, 3)) * (.7 + .3 * ring)[..., None]), .1, ring, 0.)

    def gauges(d, W, H, im):
        for i, cx in enumerate((80, 200, 300, 370, 440)):
            r = 55 if i < 2 else 28; d.ellipse([cx - r, H / 2 - r, cx + r, H / 2 + r], fill=(15, 15, 15), outline=(180, 180, 180), width=4)
            for t in range(9): a = 2.4 + t * .58; d.line([(cx + r * .75 * math.cos(a), H / 2 + r * .75 * math.sin(a)), (cx + r * .9 * math.cos(a), H / 2 + r * .9 * math.sin(a))], fill=(230, 230, 230), width=3)
            d.line([(cx, H / 2), (cx - r * .6, H / 2 + r * .2)], fill=(255, 90, 30), width=4)
    card('gauges', 512, 140, '#2a2622', gauges, .4, k=0)

    def police(d, W, H, im):
        text(d, (W / 2, H / 2 - 10), 'POLICE', 'slab', 110, '#14161c', W - 40); text(d, (W / 2, H - 30), 'TO SERVE AND SAFEGUARD', 'sans', 24, '#14161c', W - 80)
    card('police', 512, 180, '#e8e8e6', police, .35, k=.05)

    def cab(d, W, H, im):
        for i in range(32):
            for j in range(2):
                if (i + j) % 2: d.rectangle([i * 16, j * 16, i * 16 + 16, j * 16 + 16], fill=(240, 240, 240))
        text(d, (W / 2, 100), 'Sunset Cab Co.', 'lobster', 70, '#ffffff', W - 40); text(d, (W / 2, 155), '555-0188', 'sans', 30, '#ffe0a0')
    card('cab', 512, 180, '#9a1c1c', cab, .35, k=.1)

    def taxisign(d, W, H, im): text(d, (W / 2, H / 2), 'TAXI', 'slab', 90, '#141414', W - 40)
    card('taxisign', 300, 128, '#f4ecd0', taxisign, .3, k=.05)

    def security(d, W, H, im):
        d.polygon([(40, 40), (160, 40), (160, 130), (100, 200), (40, 130)], fill=rgb('#1e3a6a')); d.polygon(star(100, 105, 18, 44, 5, -1.5708), fill=rgb('#e0b040'))
        text(d, (400, 90), 'SOBCHAK', 'slab', 100, '#1e3a6a', 420); text(d, (400, 175), 'SECURITY', 'sans', 60, '#a02a20', 420)
    card('security', 640, 240, '#d8d2c0', security, .45, k=.25)

    def checker(d, W, H, im):
        for i in range(32):
            for j in range(2):
                if (i + j) % 2: d.rectangle([i * 16, j * 16, i * 16 + 16, j * 16 + 16], fill=(20, 20, 20))
    card('checker', 512, 32, '#f0f0f0', checker, .4, k=0)

    # pleated upholstery
    x, y = grid(256); pl = np.abs(np.sin(x / 256 * math.pi * 8)) ** .5
    A.add('pleat', img(np.broadcast_to(f3('#c8c0b0'), (256, 256, 3)) * (.7 + .3 * pl)[..., None]), .6, pl, 0.)
    # tyre tread
    x, y = grid(128, 512); tr = (((x + np.abs(y - 64) * .6) % 32) < 22).astype(np.float32) * (((y % 42) > 6).astype(np.float32))
    A.add('tread', img(np.broadcast_to(f3('#262626'), (128, 512, 3)) * (.6 + .5 * tr)[..., None]), .9, blur(tr, 1.5), 0.)

    # cream folding into coffee liqueur
    N = 256; x, y = grid(N); q = noise(N, N, 3, 5, 31); q2 = noise(N, N, (2, 6), 4, 32)
    t = np.clip(y / N * 1.2 - .35 + (q - .5) * .7 + (q2 - .5) * .4, 0, 1)
    A.add('cream', img(lerp(lerp(np.broadcast_to(f3('#efe2cc'), (N, N, 3)), f3('#c8a684'), ss(.1, .6, t)), f3('#7a5236'), ss(.6, 1, t))), .3)
    # rug backing and fringe
    x, y = grid(128, 256); wv = .5 + .25 * np.sin(x * 1.3) + .25 * np.sin(y * 1.3)
    A.add('fringe', img(np.broadcast_to(f3('#d8ccb0'), (128, 256, 3)) * (.7 + .3 * (.5 + .5 * np.sin(x / 3)))[..., None]), .95, .5 + .5 * np.sin(x / 3))
    # wood grain swatch for small handles
    x, y = grid(256); wg = noise(256, 256, (3, 40), 4, 41)
    A.add('grain', img(lerp(np.broadcast_to(f3('#a87a48'), (256, 256, 3)), f3('#d8b080'), wg)), .45, wg)
    # bun and pancake crumb
    x, y = grid(200); rr = np.hypot(x - 100, y - 100) / 100; q = noise(200, 200, 8, 4, 51)
    A.add('cake', img(lerp(np.broadcast_to(f3('#a8642a'), (200, 200, 3)), f3('#e0b070'), np.clip(ss(.6, .95, rr) + (q - .5) * .8, 0, 1))), .8, q)
    # kraft paper
    q = noise(256, 256, 6, 5, 61); A.add('kraft', img(np.broadcast_to(f3('#b08a5a'), (256, 256, 3)) * (.85 + .2 * q)[..., None]), .9, q)
    # cereal box
    def cereal(d, W, H, im):
        text(d, (W / 2, 60), 'Oat', 'lobster', 80, '#ffffff'); text(d, (W / 2, 130), 'CRUNCH', 'slab', 50, '#ffe060', W - 30)
        d.pieslice([40, 160, W - 40, 300], 0, 180, fill=(250, 250, 250))
        for i in range(9): d.ellipse([60 + i * 14, 215 - (i % 3) * 8, 80 + i * 14, 235 - (i % 3) * 8], outline=rgb('#c88a30'), width=5)
    card('cereal', 240, 320, '#d8502a', cereal, .5)

    A.done()
    h = np.where(A.hgt == .5, .5 + (lum(arr(A.im)) - .5) * .1, A.hgt)
    S('atlas', A.im, 'scan', tile=0, rough=A.rough, height=h, metal=A.metal, depth=.002, relief=3)
    RECTS['atlas'] = A.rects()


if __name__ == '__main__':
    only = sys.argv[1:]; p = os.path.join(HERE, 'look_rects.json')
    if os.path.exists(p): RECTS.update(json.load(open(p)))
    for f in (rugmaps, paints, labels):
        if not only or f.__name__ in only: f(); print(f.__name__)
    json.dump(RECTS, open(p, 'w'), indent=0)
