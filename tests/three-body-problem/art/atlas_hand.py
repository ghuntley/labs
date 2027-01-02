"""Higher-resolution tiles for the small props seen close up. atlas.py packs these after the older tiles,
so that models already built keep their UVs."""
import math
import numpy as np, cv2
from PIL import Image


def add(A):
    tile, from_image = A.late, A.from_image

    def src(sheet, i, crop=0):
        im = Image.open(f'{A.here}/src/hand{sheet}.webp').convert('RGB'); W = im.width // 2; x, y = (i % 2) * W, (i // 2) * W; c = 8 + crop
        return im.crop((x + c, y + c, x + W - c, y + W - c))

    def ground(t, sheet, i, gain=1.0, depth=.3):
        from_image(t, src(sheet, i), depth); t.put(t.arr() * gain)

    def ink(t, draw, blur=.5, alpha=.9):
        """Lay ink over the ground so that the paper shows through."""
        base = t.arr(); t.put(np.ones_like(base)); draw()
        k = cv2.GaussianBlur(t.arr(), (0, 0), blur * A.SS); t.put(base * (1 - alpha + alpha * k))

    def hand(t, x, y, n, g, col=(40, 50, 110), vert=False):
        """Handwriting: each character a little off the line."""
        R = t.rng
        for i in range(n):
            s = g * R.uniform(.85, 1.1); o = i * g * 1.15; j = R.uniform(-.1, .1) * g
            t.glyph(x + (j if vert else o), y + (o if vert else j), s, col)

    def seal(t, x, y, R):
        red = (190, 50, 45); t.circ(x, y, R, red, outline=True, width=R * .1)
        t.poly([(x + math.cos(a) * (R * .4 if i % 2 == 0 else R * .16), y + math.sin(a) * (R * .4 if i % 2 == 0 else R * .16)) for i, a in enumerate(np.linspace(-math.pi / 2, math.pi * 1.5, 11)[:-1])], red)
        for i in range(9):
            a = math.radians(200 + i * 17.5); g = R * .3; t.glyph(x + math.cos(a) * R * .7 - g / 2, y + math.sin(a) * R * .7 - g / 2, g, red)

    def folds(t, n=1):
        y, x = np.mgrid[0:t.H, 0:t.W] / np.float32(t.H); z = t.zarr(); a = t.arr()
        for k in range(1, n + 1):
            d = (y - k / (n + 1)) * 300; z = z + np.exp(-d * d) * 40; a = a * (1 - .05 * np.exp(-d * d * .3))[..., None]
        t.putz(z); t.put(a)

    @tile('h_doc', 3, 4, 2, rough=.8, seed=201)
    def _(t):  # a typed notice
        ground(t, 1, 3, 1.04); red = (170, 40, 35); k = (45, 45, 50)
        def d():
            t.text(132, 34, '通知', 44, red, 1.6); t.line([(36, 96), (348, 96)], red, width=3); t.line([(36, 102), (348, 102)], red, width=1)
            t.text(40, 110, '编号', 11, k); t.text(72, 110, '1971', 11, k, .7)
            t.text(112, 136, '科学研究工作', 22, k)
            for j in range(17):
                n = 26 if j % 6 != 5 else t.rng.randint(8, 18); x0 = 40 + (24 if j % 6 == 0 else 0)
                t.text(x0, 180 + j * 16, n - (2 if j % 6 == 0 else 0), 10, k, 1.17)
            t.text(250, 462, '1971', 12, k, .7)
        ink(t, d, .4, .85); ink(t, lambda: seal(t, 290, 440, 34), .7, .7); folds(t, 2); t.age(.03, .15)

    @tile('h_data', 2, 3, 2, rough=.8, seed=202, design=(384, 512))
    def _(t):  # a record sheet with a table and a plotted curve
        ground(t, 1, 3, 1.06); k = (50, 55, 60); pen = (35, 50, 120)
        def d():
            t.text(130, 28, '监测记录', 26, k)
            for i in range(7): t.line([(36 + i * 52, 80), (36 + i * 52, 290)], k, width=1)
            for j in range(15): t.line([(36, 80 + j * 15), (348, 80 + j * 15)], k, width=1.6 if j < 2 else .8)
            for i, w in enumerate(['编号', '日期', '频率', '增益', '信号', '记录']): t.text(48 + i * 52, 82, w, 11, k)
            t.rect(50, 320, 334, 470, k, outline=True, width=1.2)
            for i in range(1, 10): t.line([(50 + i * 28.4, 320), (50 + i * 28.4, 470)], (170, 180, 175), width=.6)
            for j in range(1, 6): t.line([(50, 320 + j * 25), (334, 320 + j * 25)], (170, 180, 175), width=.6)
        ink(t, d, .3, .85)
        def e():
            for j in range(11):
                for i in range(6): t.text(44 + i * 52, 98 + j * 15, ''.join(t.rng.choice('0123456789') for _ in range(4)), 10, pen, .75)
            t.line([(52 + i * 4, 400 - 50 * math.sin(i / 9) * math.exp(-i / 60) + t.rng.uniform(-6, 6)) for i in range(70)], pen, width=1.6)
            t.line([(52 + i * 4, 430 - 20 * math.cos(i / 6)) for i in range(70)], (160, 40, 40), width=1.2)
        ink(t, e, .4, .85); t.age(.03, .15)

    @tile('h_hand', 2, 3, 2, rough=.85, seed=203, design=(384, 512))
    def _(t):  # manuscript grid paper, half filled in
        ground(t, 1, 3, 1.0); g = (200, 120, 105)
        ink(t, lambda: [[t.rect(32 + i * 20, 40 + j * 27, 52 + i * 20, 60 + j * 27, g, outline=True, width=.7) for i in range(16)] for j in range(16)], .3, .8)
        def e():
            for j in range(11):
                for i in range(2 if j % 4 == 0 else 0, 16 if j % 4 != 3 else 7): hand(t, 35 + i * 20, 43 + j * 27, 1, 14)
            t.line([(100, 180), (180, 178)], (35, 45, 110), width=2); t.line([(100, 185), (180, 186)], (35, 45, 110), width=2)
        ink(t, e, .6, .85); t.age(.04, .2)

    @tile('h_file', 2, 3, 2, rough=.85, seed=204, design=(384, 512))
    def _(t):  # a kraft archive envelope
        ground(t, 2, 3, 1.12, .5); k = (110, 45, 35)
        def d():
            t.rect(50, 70, 334, 420, k, outline=True, width=3); t.rect(56, 76, 328, 414, k, outline=True, width=1)
            t.text(102, 100, '档案资料', 38, k)
            for j, w in enumerate(['编号', '单位', '姓名', '日期', '文件', '记录']):
                y = 180 + j * 36; t.text(76, y, w, 16, k); t.line([(124, y + 20), (308, y + 20)], k, width=1)
            t.rect(230, 20, 360, 56, (170, 40, 35), outline=True, width=2.5); t.text(244, 26, '机密文件', 24, (170, 40, 35), 1.1)
        ink(t, d, .5, .85)
        ink(t, lambda: [hand(t, 134, 180 + j * 36, t.rng.randint(3, 8), 16) for j in range(5)], .6, .85)
        t.age(.06, .35)

    @tile('h_birch', 2, 3, 2, rough=.7, seed=205, design=(384, 512))
    def _(t):
        im = src(1, 0); from_image(t, im.crop((0, 0, im.width * 3 // 4, im.height)), 1.2); t.put(t.arr() * np.float32([1.0, .97, .92])); t.age(.05, .3)

    @tile('h_scroll', 3, 2, 2, rough=.85, seed=206, design=(512, 384))
    def _(t):  # an old handscroll with a silk mount
        ground(t, 1, 3, .92, .4); a = t.arr() * np.float32([1.0, .93, .78]); t.put(a)
        ink(t, lambda: [t.line([(60 + i * 28, 40), (60 + i * 28, 344)], (190, 120, 100), width=.8) for i in range(15)], .4, .6)
        ink(t, lambda: [hand(t, 64 + i * 28, 50 + t.rng.randint(0, 6), t.rng.randint(9, 12) if i % 5 else 12, 20, (30, 26, 24), True) for i in range(1, 14)], .8, .9)
        ink(t, lambda: (t.rect(66, 290, 100, 324, (180, 50, 40)), t.rect(420, 300, 444, 324, (180, 50, 40), outline=True, width=3)), .7, .75)
        for y in (0, 356): t.rect(0, y, 512, y + 28, (96, 104, 92), 150, .6)
        for x in (0, 480): t.rect(x, 0, x + 32, 384, (120, 104, 76), 150, .6)
        t.age(.1, .4)

    @tile('h_dial', 2, 2, 2, rough=.25, seed=207)
    def _(t):  # the number ring under a rotary dial
        t.rect(0, 0, 256, 256, (18, 16, 15)); t.circ(128, 128, 126, (222, 216, 200), 140, .3)
        for i in range(10):
            a = math.radians(-30 - i * 30)
            x, y = 128 + math.cos(a) * 88, 128 + math.sin(a) * 88
            t.glyph(x - 15, y - 15, 30, (25, 25, 25) if i < 9 else (170, 30, 25), ch=str((i + 1) % 10))
        t.circ(128, 128, 52, (236, 230, 214), 150, .7); t.circ(128, 128, 52, (150, 150, 150), 200, .2, outline=True, width=5)
        t.circ(128, 128, 42, (160, 40, 35), outline=True, width=2); t.text(100, 116, '2836', 22, (50, 50, 60), .65)
        t.age(.03)

    @tile('h_enamel', 4, 2, 2, rough=.18, seed=208)
    def _(t):  # wraps twice round a mug: plum blossom, chipped edges
        im = src(2, 1); bg = im.getpixel((20, 20)); t.rect(0, 0, 512, 256, bg)
        t.c.paste(im.resize((256 * A.SS, 256 * A.SS), Image.LANCZOS), (0, 0)); t.dc = A.ImageDraw.Draw(t.c)
        t.c.paste(im.transpose(Image.FLIP_LEFT_RIGHT).resize((200 * A.SS, 200 * A.SS), Image.LANCZOS), (284 * A.SS, 28 * A.SS)); t.dc = A.ImageDraw.Draw(t.c)
        for _ in range(9):
            x = t.rng.uniform(0, 512); y = t.rng.choice([t.rng.uniform(0, 6), t.rng.uniform(250, 256)]); r = t.rng.uniform(1, 3)
            t.ell(x - r * 1.5, y - r, x + r * 1.5, y + r, (50, 48, 52), 90, .5)
        t.age(.03)

    @tile('h_china', 4, 2, 2, rough=.1, seed=209)
    def _(t):  # blue and white porcelain, wrapped round a pot
        im = src(2, 0); bg = im.getpixel((10, 10)); t.rect(0, 0, 512, 256, bg)
        for i in range(2): t.c.paste((im if i else im.transpose(Image.FLIP_LEFT_RIGHT)).resize((256 * A.SS, 256 * A.SS), Image.LANCZOS), (i * 256 * A.SS, 0))
        t.dc = A.ImageDraw.Draw(t.c); b = (40, 70, 150)
        for y in (8, 16, 240, 248): t.rect(0, y, 512, y + 3, b)
        for i in range(32): t.arc(i * 16 + 8, 20, 8, 0, 180, b, width=2); t.arc(i * 16 + 8, 238, 8, 180, 360, b, width=2)

    @tile('h_flask', 2, 1, 2, rough=.3, seed=210, design=(512, 256))
    def _(t):  # printed tin of a vacuum flask
        im = src(2, 1); bg = im.getpixel((20, 20)); t.rect(0, 0, 512, 256, bg)
        for i in range(2): t.c.paste(im.resize((256 * A.SS, 256 * A.SS), Image.LANCZOS), (i * 256 * A.SS, 0))
        t.dc = A.ImageDraw.Draw(t.c)
        red = (165, 38, 32)
        for y0, y1 in ((0, 26), (226, 256)): t.rect(0, y0, 512, y1, red)
        for y in (30, 220): t.rect(0, y, 512, y + 3, (190, 150, 70))
        t.age(.05)

    @tile('h_tea', 1, 1, 2, rough=.06, seed=211)
    def _(t): from_image(t, src(2, 2), .3); t.put(t.arr() * np.float32([1.7, 1.5, 1.2]))

    @tile('h_rice', 1, 1, 2, rough=.6, seed=212)
    def _(t): from_image(t, src(1, 1, 100), 1.5)

    @tile('h_cover', 2, 2, 1, rough=.6, seed=214, design=(256, 384))
    def _(t):  # cloth binding with a paper title slip; tints the cover colour
        t.rect(0, 0, 256, 384, (128, 128, 128)); t.rect(22, 0, 28, 384, (90, 90, 90), 70)
        t.rect(48, 24, 236, 360, (175, 170, 150), 160, .35, outline=True, width=2.5); t.rect(56, 32, 228, 352, (160, 155, 140), 150, outline=True, width=1)
        t.rect(176, 50, 214, 230, (235, 230, 215), 170, .8); t.text(183, 62, '物理学报', 24, (60, 60, 60), 1.6, vert=True)
        t.circ(110, 270, 30, (180, 175, 150), 160, .35, outline=True, width=3); t.circ(110, 270, 8, (180, 175, 150), 160)
        a = t.arr(); w = (np.indices((t.H, t.W)).sum(0) // 2 % 2) * .04; t.put(a * (1 - w[..., None])); t.age(.08, .5, (.8, .8, .8))

    @tile('h_lens', 1, 1, 2, rough=.05, seed=216)
    def _(t):  # front of a camera lens
        t.rect(0, 0, 128, 128, (15, 15, 16), 128, .4); y, x = (np.mgrid[0:t.H, 0:t.W] / t.W - .5) * 2; r = np.hypot(x, y)
        c = np.dstack([.05 + .1 * r, .04 + .05 * (1 - r), .12 + .15 * r]) * (r < .72)[..., None] + (r >= .72)[..., None] * .06
        c += (np.exp(-((x + .25) ** 2 + (y + .3) ** 2) * 40) * .5)[..., None]; c += (np.exp(-((r - .45) ** 2) * 300) * .08)[..., None]
        t.put(c)
        for i in range(24):
            a = i / 24 * math.tau; t.line([(64 + math.cos(a) * 52, 64 + math.sin(a) * 52), (64 + math.cos(a) * 57, 64 + math.sin(a) * 57)], (210, 210, 205), width=1.5)

    @tile('h_lamp', 1, 1, 3, rough=.2, seed=217)
    def _(t):  # a flame seen through a glass chimney
        y, x = np.mgrid[0:t.H, 0:t.W] / np.float32(t.H); dx = np.abs(((x * 2) % 1) - .5) * 2
        f = np.exp(-((dx / (.16 * np.clip(1.1 - (0.75 - y) * 2.2, .05, 1))) ** 2 + ((y - .62) / .16) ** 2))
        halo = .75 + .25 * np.exp(-((y - .6) / .4) ** 2); soot = np.clip(.6 + y * 2, .6, 1)
        v = halo * soot; t.put(np.dstack([v + f, v * .72 + f * .3, v * .4 + f * .4]))

    @tile('h_radio', 1, 2, 2, rough=.5, seed=219)
    def _(t):  # face of a handheld transceiver
        t.rect(0, 0, 128, 256, (38, 40, 40))
        for j in range(7): t.rect(18, 16 + j * 11, 110, 22 + j * 11, (10, 10, 10), 40, .8, radius=3)
        t.rect(20, 104, 108, 140, (120, 140, 110), 100, .15, radius=3); t.text(34, 112, '145', 20, (30, 40, 30), .9)
        for i in range(3):
            for j in range(4): t.rect(22 + i * 30, 154 + j * 23, 46 + i * 30, 172 + j * 23, (70, 72, 74), 220, .6, radius=4)
        t.age(.05, .3, (.8, .8, .8))
