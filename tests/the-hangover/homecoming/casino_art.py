"""Textures for the casino. python3 tests/the-hangover/homecoming/casino_art.py"""
import math, os, random, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
from art import *

OUT = 'homecoming/casino/'
R = random.Random(19)


def carpet():
    c = gen('carpet', 'homecoming', 1024)
    c = tileable(c, .12)
    c = grade(c, sat=.7, gain=1.2, contrast=1.0)
    wool = scan('Carpet016', 512)
    fib = np.tile(lum(wool['col']), (2, 2)); fib = (fib - fib.mean()) / fib.std()
    c = np.clip(c * (1 + fib[..., None] * .10), 0, 1)
    h = np.clip(.5 + fib * .12 + (lum(c) - lum(c).mean()) * .8, 0, 1)
    pbr(OUT + 'carpet', c, normal_from(h, 3), np.full_like(h, .92) - h * .05, cavity(h, .5))


# ------------------------------------------------------------------ playing cards
SUITS = ['♠', '♥', '♦', '♣']; RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
PIPS = {2: [(.5, .22), (.5, .78)], 3: [(.5, .22), (.5, .5), (.5, .78)], 4: [(.34, .22), (.66, .22), (.34, .78), (.66, .78)]}
PIPS[5] = PIPS[4] + [(.5, .5)]; PIPS[6] = PIPS[4] + [(.34, .5), (.66, .5)]; PIPS[7] = PIPS[6] + [(.5, .36)]; PIPS[8] = PIPS[7] + [(.5, .64)]
PIPS[9] = [(x, y) for x in (.34, .66) for y in (.2, .4, .6, .8)] + [(.5, .5)]; PIPS[10] = PIPS[9][:8] + [(.5, .3), (.5, .7)]


def card(r, s, W=128, H=180):
    im = Image.new('RGB', (W, H), (246, 244, 238)); d = ImageDraw.Draw(im)
    col = (190, 24, 30) if s in (1, 2) else (22, 22, 26); su = SUITS[s]; rk = RANKS[r]
    for flip in (0, 1):
        if flip: im = im.rotate(180); d = ImageDraw.Draw(im)
        text(d, (15, 20), rk, 'serifb', 26, col, fit=24); text(d, (15, 44), su, 'sym', 22, col)
    im = im.rotate(180); d = ImageDraw.Draw(im)
    if r == 0: text(d, (W / 2, H / 2), su, 'sym', 70 if s == 0 else 54, col)
    elif r < 10:
        for x, y in PIPS[r + 1]: text(d, (x * W, y * H), su, 'sym', 30, col)
    else:
        d.rectangle([30, 26, W - 30, H - 26], fill=(238, 226, 190), outline=col, width=2)
        for k in (0, 1):
            y0 = 30 if k == 0 else H / 2; sgn = 1 if k == 0 else -1; cy = 62 if k == 0 else H - 62
            d.polygon([(36, H / 2), (44, cy + sgn * 4), (W - 44, cy + sgn * 4), (W - 36, H / 2)], fill=(40, 60, 140) if r != 11 else (180, 40, 40))
            d.polygon([(W / 2 - 8, H / 2), (W / 2, cy + sgn * 6), (W / 2 + 8, H / 2)], fill=(220, 170, 40))
            d.ellipse([W / 2 - 11, cy - 12, W / 2 + 11, cy + 12], fill=(236, 196, 160), outline=(90, 60, 40))
            cy2 = cy - sgn * 14
            d.polygon([(W / 2 - 13, cy2 + sgn * 5), (W / 2 - 14, cy2 - sgn * 10), (W / 2 - 6, cy2 - sgn * 2), (W / 2, cy2 - sgn * 13), (W / 2 + 6, cy2 - sgn * 2), (W / 2 + 14, cy2 - sgn * 10), (W / 2 + 13, cy2 + sgn * 5)], fill=(225, 175, 40), outline=(120, 80, 20))
        d.line([30, H / 2, W - 30, H / 2], fill=col, width=1)
    return im


def back(W=128, H=180):
    im = Image.new('RGB', (W, H), (246, 244, 238)); d = ImageDraw.Draw(im)
    d.rectangle([8, 8, W - 8, H - 8], fill=(150, 26, 34))
    for i in range(-H, W + H, 10): d.line([i, 0, i + H, H], fill=(200, 90, 90)); d.line([i, H, i + H, 0], fill=(200, 90, 90))
    d.rectangle([0, 0, W, H], outline=(246, 244, 238), width=8); d.rectangle([14, 14, W - 14, H - 14], outline=(240, 220, 200), width=2)
    d.ellipse([W / 2 - 22, H / 2 - 22, W / 2 + 22, H / 2 + 22], fill=(150, 26, 34), outline=(240, 220, 200), width=2); text(d, (W / 2, H / 2), 'B', 'italic', 30, (240, 220, 200))
    return im


def cards():
    """13 columns x 4 rows of 78 x 110 (drawn at twice that), plus a back in a fifth row.
    Faces are Byron Knoll's public-domain deck."""
    W, H = 156, 220; A = Image.new('RGB', (2048, 1120), (240, 238, 232))
    names = ['ace'] + [str(i) for i in range(2, 11)] + ['jack', 'queen', 'king']; suits = ['spades', 'hearts', 'diamonds', 'clubs']
    def one(k):
        r, s = k; n = f'{names[r]}_of_{suits[s]}.png'; p = f'{SRC}/cards/{n}'
        get('https://raw.githubusercontent.com/hayeah/playing-cards-assets/master/png/' + n, p)
        im = Image.open(p).convert('RGBA'); bg = Image.new('RGBA', im.size, (250, 249, 245, 255)); bg.alpha_composite(im)
        return bg.convert('RGB').resize((W, H), Image.LANCZOS)
    ks = [(r, s) for s in range(4) for r in range(13)]
    for (r, s), im in zip(ks, many(one, ks)): A.paste(im, (r * W, s * H))
    A.paste(back().resize((W, H), Image.LANCZOS), (0, 4 * H))
    a = arr(A); a = a * .93 + (noise(2048, 200, 5, 2, H=1120)[..., None] - .5) * .02
    save(a, OUT + 'cards.webp', 84)


# ------------------------------------------------------------------ chips: 8 colours. Top half faces (4x2 of 128), bottom half edge strips.
CHIPS = [((150, 30, 34), (236, 230, 216), '5'), ((30, 100, 64), (236, 230, 216), '25'), ((30, 30, 34), (230, 226, 214), '100'), ((214, 168, 50), (110, 40, 30), '1K'),
         ((96, 52, 128), (232, 214, 150), '500'), ((214, 116, 44), (70, 40, 30), '5K'), ((44, 78, 146), (236, 230, 216), '10'), ((224, 220, 210), (50, 76, 140), '1')]


def chips():
    S = 2; A = Image.new('RGB', (1024 * S, 1024 * S)); d = ImageDraw.Draw(A); U = 2 * S
    for i, (c, e, v) in enumerate(CHIPS):
        x0, y0, n = (i % 4) * 128 * U, (i // 4) * 128 * U, 128 * U; cx, cy, r = x0 + n / 2, y0 + n / 2, n / 2
        d.rectangle([x0, y0, x0 + n, y0 + n], fill=c)
        for k in range(6): d.pieslice([cx - r * 1.5, cy - r * 1.5, cx + r * 1.5, cy + r * 1.5], k * 60 - 9, k * 60 + 9, fill=e)
        d.ellipse([cx - r * .76, cy - r * .76, cx + r * .76, cy + r * .76], fill=c)
        for k in range(12): d.arc([cx - r * .68, cy - r * .68, cx + r * .68, cy + r * .68], k * 30, k * 30 + 14, fill=e, width=3 * U)
        d.ellipse([cx - r * .56, cy - r * .56, cx + r * .56, cy + r * .56], fill=(236, 230, 214), outline=e, width=2 * U)
        d.ellipse([cx - r * .48, cy - r * .48, cx + r * .48, cy + r * .48], outline=c, width=U)
        text(d, (cx, cy + 2 * U), '$' + v, 'serifb', 24 * U, (40, 30, 30), fit=r * .8); text(d, (cx, cy - 17 * U), 'BELLAVISTA', 'bold', 7 * U, c)
        sy = (256 + i * 32) * U
        for j in range(8):
            y = sy + j * 4 * U; d.rectangle([0, y, 512 * U, y + 4 * U], fill=c); off = (j * .23) % 1
            e2 = tuple(int(p * .7 + q * .3) for p, q in zip(e, c))
            for k in range(7):
                x = ((k + off) / 6 - .1) * 512 * U; d.rectangle([x, y + U // 2, x + 512 * U * 11 / 360, y + 4 * U], fill=e2)
            d.line([0, y, 512 * U, y], fill=tuple(int(q * .5) for q in c), width=U // 2)
    a = arr(A.resize((1024, 1024), Image.LANCZOS))
    # clay speckle and the slight rounding of each chip's edge
    a = a * (.95 + .1 * noise(1024, 256, 8, 2)[..., None])
    y = (np.arange(512) % 8) / 8; a[512:] *= (.78 + .22 * np.sin(np.clip(y, 0, 1) * np.pi) ** .5)[:, None, None]
    save(a, OUT + 'chips.webp', 86)


# ------------------------------------------------------------------ slot screens
THEMES = [('#b01818', '#ffd040', 'PHOENIX'), ('#1838a0', '#ffd860', 'SCARAB'), ('#5a1890', '#ff80d0', 'ROYAL GEMS'), ('#0c6a40', '#e8ff90', 'JADE DRAGON'),
          ('#c04810', '#fff0a0', 'LUCKY 7s'), ('#10304c', '#60e0ff', 'HIGH TIDE'), ('#901048', '#ffd0e0', 'CHERRIES'), ('#3a2a08', '#ffc830', 'GOLD RUSH')]
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
dim = lambda c, k: tuple(max(0, min(255, int(v * k))) for v in c)


def grad(W, H, a, b):
    t = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]; return img(np.broadcast_to(np.array(a, np.float32) / 255 * (1 - t) + np.array(b, np.float32) / 255 * t, (H, W, 3)))


def symbol(d, kind, x, y, r, c):
    if kind == 0: text(d, (x, y), '7', 'heavy', r * 2.4, (210, 20, 20), stroke_width=3, stroke_fill=(255, 220, 120))
    elif kind == 1:
        d.rounded_rectangle([x - r, y - r * .5, x + r, y + r * .5], 4, fill=(20, 20, 24), outline=(230, 190, 80), width=2); text(d, (x, y), 'BAR', 'bold', r * .8, (255, 255, 255))
    elif kind == 2:
        for s in (-1, 1): d.line([x, y - r, x + s * r * .5, y + r * .3], fill=(50, 120, 40), width=3); d.ellipse([x + s * r * .5 - r * .45, y, x + s * r * .5 + r * .45, y + r * .9], fill=(210, 20, 40)); d.ellipse([x + s * r * .5 - r * .25, y + r * .15, x + s * r * .5 - r * .05, y + r * .35], fill=(255, 200, 200))
    elif kind == 3:
        d.pieslice([x - r * .8, y - r, x + r * .8, y + r * .8], 180, 360, fill=(240, 180, 30)); d.polygon([(x - r * .8, y - r * .1), (x + r * .8, y - r * .1), (x + r, y + r * .6), (x - r, y + r * .6)], fill=(240, 180, 30)); d.ellipse([x - r * .2, y + r * .55, x + r * .2, y + r * .95], fill=(180, 120, 20))
    elif kind == 4:
        d.polygon([(x - r, y - r * .3), (x - r * .5, y - r * .8), (x + r * .5, y - r * .8), (x + r, y - r * .3), (x, y + r)], fill=c, outline=(255, 255, 255)); d.line([x - r, y - r * .3, x + r, y - r * .3], fill=(255, 255, 255), width=2); d.line([x - r * .4, y - r * .3, x, y + r], fill=dim(c, 1.5), width=2)
    elif kind == 5:
        pts = [(x + math.sin(k * math.pi / 5) * r * (1 if k % 2 == 0 else .45), y - math.cos(k * math.pi / 5) * r * (1 if k % 2 == 0 else .45)) for k in range(10)]; d.polygon(pts, fill=(255, 210, 50), outline=(160, 90, 10))
    elif kind == 6: text(d, (x, y), R.choice('AKQJ'), 'serifb', r * 2.1, c, stroke_width=2, stroke_fill=(255, 240, 200))
    else:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(235, 180, 40), outline=(150, 100, 20), width=3); text(d, (x, y), '$', 'serifb', r * 1.5, (140, 80, 10))


GEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen')
_sym = []


def icons():
    """Reel symbols lifted off their black background."""
    if not _sym:
        for c in cells(gen('symbols', 'homecoming', 1024), 4, 4, 6):
            m = c.max(-1) > .09; m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
            lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 150])
            _sym.append(img(trim(np.dstack([c, blur(m.astype(np.float32), 1, 'nearest')]), 0)))
    return _sym


def icon(im, k, x, y, r):
    s = icons()[k]; q = 2 * r / max(s.size); s = s.resize((max(1, int(s.width * q)), max(1, int(s.height * q))), Image.LANCZOS)
    im.paste(s, (int(x - s.width / 2), int(y - s.height / 2)), s)


def panel(i):
    a = Image.open(f'{GEN}/{"slots" if i < 4 else "slots2"}.webp').convert('RGB').resize((1024, 1024)); i %= 4
    return a.crop(((i % 2) * 512 + 8, (i // 2) * 512 + 8, (i % 2) * 512 + 504, (i // 2) * 512 + 504))


SETS = [[7, 12, 15, 9, 14], [6, 12, 9, 5, 14], [4, 5, 12, 15, 14], [8, 9, 5, 14, 15], [0, 1, 10, 11], [4, 14, 15, 12], [2, 1, 13, 0], [3, 9, 14, 10]]


def reels(i, W=384, H=384):
    a, b, name = THEMES[i]; a, b = rgb(a), rgb(b)
    im = img(arr(panel(i).resize((W, H)).filter(ImageFilter.GaussianBlur(6))) * .7); d = ImageDraw.Draw(im, 'RGBA')
    classic = i in (4, 6, 7); n = 3 if classic else 5
    d.rectangle([0, 0, W, 46], fill=(0, 0, 0, 170))
    text(d, (W / 2, 24), name, 'heavy', 34, b, fit=W - 40, stroke_width=3, stroke_fill=(30, 10, 0))
    x0, x1, y0, y1 = 14, W - 14, 54, 300; cw = (x1 - x0) / n; ch = (y1 - y0) / 3
    d.rectangle([x0 - 5, y0 - 5, x1 + 5, y1 + 5], outline=(220, 180, 90), width=5)
    for k in range(n):
        rx = x0 + k * cw
        d.rectangle([rx + 2, y0, rx + cw - 2, y1], fill=(244, 240, 230, 255) if classic else (*dim(a, .35), 215))
        for j in range(3):
            cx, cy = rx + cw / 2, y0 + (j + .5) * ch
            if not classic and R.random() < .4: text(d, (cx, cy), R.choice(['A', 'K', 'Q', 'J', '10']), 'serifb', 50, b, fit=cw - 14, stroke_width=3, stroke_fill=(20, 10, 10))
            else: icon(im, R.choice(SETS[i]), cx, cy, min(cw, ch) * .42)
    if R.random() < .6:
        pts = [(x0 + (k + .5) * cw, y0 + (R.randrange(3) + .5) * ch) for k in range(n)]; d.line(pts, fill=(*b, 200), width=3)
    d.rectangle([0, 308, W, H], fill=(6, 6, 10, 235))
    for k, (lab, v) in enumerate((('CREDIT', f'${R.randint(40, 900)}.{R.randint(10, 99)}'), ('BET', f'${R.choice((1, 2, 5, 10, 25))}.00'), ('WIN', f'${R.choice((0, 0, 12, 50, 250))}.00'))):
        bx = 10 + k * 124; d.rounded_rectangle([bx, 318, bx + 116, 374], 6, fill=(18, 18, 26), outline=b, width=2)
        text(d, (bx + 58, 332), lab, 'bold', 15, b); text(d, (bx + 58, 357), v, 'mono', 24, (255, 255, 255), fit=106)
    arr_ = arr(im); y = np.arange(H)[:, None, None]
    shade = np.where((y > y0) & (y < y1), .6 + .4 * np.sin(np.clip((y - y0) / (y1 - y0), 0, 1) * np.pi) ** .5, 1)
    return img(arr_ * shade)


def topper(i, W=384, H=384):
    a, b, name = THEMES[i]; a, b = rgb(a), rgb(b)
    im = panel(i).resize((W, H), Image.LANCZOS); d = ImageDraw.Draw(im, 'RGBA')
    if i != 4:
        d.rectangle([0, H * .68, W, H * .9], fill=(0, 0, 0, 160))
        text(d, (W / 2, H * .79), name, 'heavy', 64, b, fit=W - 36, stroke_width=4, stroke_fill=(40, 10, 0))
    else:
        d.rounded_rectangle([50, H * .8, W - 50, H * .95], 8, fill=(10, 10, 10, 230), outline=b, width=3); text(d, (W / 2, H * .875), '$12,480.55', 'mono', 40, (255, 70, 40), fit=W - 120)
    return im


def slots():
    A = Image.new('RGB', (1536, 1536))
    for i in range(16): A.paste(reels(i) if i < 8 else topper(i - 8), ((i % 4) * 384, (i // 4) * 384))
    save(A, OUT + 'slots.webp', 80)


# ------------------------------------------------------------------ signage and light panels
def signs():
    """2048 x 1024 atlas. Rows of 128: jackpot boards; then belly glass, buttons, crystal fringe, far floor."""
    A = Image.new('RGB', (1024, 1024), (0, 0, 0)); d = ImageDraw.Draw(A)
    boards = [('MEGA FORTUNE', '$4,218,906', (255, 200, 60), (90, 10, 20)), ('PROGRESSIVE', '$862,440', (120, 220, 255), (10, 30, 80)), ('SUPER JACKPOT', '$1,250,000', (255, 120, 200), (60, 10, 70)), ('HIGH LIMIT', 'SLOTS', (255, 230, 170), (40, 30, 20))]
    for i, (t, v, c, bg) in enumerate(boards):
        y = i * 96; A.paste(grad(1024, 96, dim(bg, 1.6), dim(bg, .5)), (0, y)); d = ImageDraw.Draw(A)
        d.rectangle([3, y + 3, 1020, y + 92], outline=c, width=3)
        for x in range(12, 1020, 16): d.ellipse([x - 3, y + 8, x + 3, y + 14], fill=(255, 240, 200)); d.ellipse([x - 3, y + 82, x + 3, y + 88], fill=(255, 240, 200))
        text(d, (270, y + 48), t, 'heavy', 54, c, fit=480, stroke_width=3, stroke_fill=(20, 0, 0))
        d.rectangle([540, y + 20, 990, y + 76], fill=(8, 4, 4)); text(d, (765, y + 48), v, 'mono', 50, (255, 70, 40), fit=430)
    # belly glass: 8 panels 128 x 128 at y 384
    for i, (a, b, name) in enumerate(THEMES):
        a, b = rgb(a), rgb(b); x = i * 128; A.paste(img(arr(panel(i).resize((128, 128)).filter(ImageFilter.GaussianBlur(3))) * .6), (x, 384)); d = ImageDraw.Draw(A)
        d.rectangle([x + 6, 390, x + 121, 505], outline=b, width=3); icon(A, SETS[i][0], x + 64, 432, 30); text(d, (x + 64, 484), ['25¢', '$1', '$5', '1¢', '$1', '5¢', '25¢', '$25'][i], 'heavy', 28, (255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    # button deck 256 x 64 at y 512
    d.rectangle([0, 512, 255, 575], fill=(18, 18, 22))
    for k in range(6):
        c = [(240, 240, 230)] * 5 + [(60, 220, 90)]; x = 10 + k * 34 if k < 5 else 190
        d.rounded_rectangle([x, 530, x + (26 if k < 5 else 54), 558], 5, fill=c[k]); text(d, (x + (13 if k < 5 else 27), 544), str(k + 1) if k < 5 else 'SPIN', 'bold', 14, (20, 20, 20))
    d.rectangle([14, 518, 70, 524], fill=(60, 255, 120)); d.rectangle([150, 518, 200, 524], fill=(255, 160, 40))
    # roulette history and limit signs
    d.rectangle([256, 512, 320, 640], fill=(8, 8, 10))
    for k in range(7): text(d, (288, 522 + k * 17), str(R.randint(0, 36)), 'mono', 16, (255, 50, 40) if k % 2 else (240, 240, 240))
    d.rectangle([320, 512, 448, 640], fill=(20, 16, 12), outline=(210, 170, 90), width=4); text(d, (384, 545), 'TABLE', 'serifb', 22, (230, 200, 130)); text(d, (384, 580), '$100', 'serifb', 36, (255, 255, 255)); text(d, (384, 615), 'MINIMUM', 'serif', 16, (230, 200, 130))
    d.rectangle([448, 512, 1024, 640], fill=(24, 16, 10), outline=(210, 170, 90), width=5); text(d, (736, 578), 'CASHIER', 'serifb', 84, (255, 220, 150), fit=520)
    d.rectangle([0, 576, 256, 640], fill=(10, 30, 20), outline=(200, 170, 90), width=3); text(d, (128, 608), 'PLAYERS CLUB', 'bold', 30, (255, 230, 160), fit=230)
    # more lettering below y 640
    d.rectangle([0, 640, 1024, 800], fill=(16, 12, 10), outline=(200, 160, 90), width=5); text(d, (512, 722), 'B E L L A V I S T A', 'serif', 96, (255, 226, 170), fit=940)
    for i, (t, c) in enumerate((('HIGH LIMIT', (255, 220, 160)), ('BAR', (255, 120, 170)), ('POKER', (120, 200, 255)), ('EXIT', (255, 60, 50)))):
        x = i * 256; d.rectangle([x, 800, x + 255, 880], fill=(14, 12, 12), outline=c, width=3); text(d, (x + 128, 841), t, 'serifb', 44, c, fit=220)
    for i in range(8):
        x = i * 128; a, b, _ = THEMES[i]; d.rectangle([x, 880, x + 127, 1023], fill=(8, 6, 6), outline=rgb(b), width=3)
        text(d, (x + 64, 910), ['GRAND', 'MAJOR', 'MINOR', 'MINI'][i % 4], 'bold', 22, rgb(b)); text(d, (x + 64, 960), f'${R.randint(100, 9999):,}', 'mono', 30, (255, 80, 50), fit=112); text(d, (x + 64, 1000), 'JACKPOT', 'bold', 16, (230, 230, 230))
    save(glow(A, 4, .22), OUT + 'signs.webp', 84)


def views():
    """Photographed distance: more floor beyond the walls, the mezzanine and the back bar."""
    save(gen('casino_far', 'homecoming'), OUT + 'far.webp', 80)
    save(gen('mezz', 'homecoming'), OUT + 'mezz.webp', 80)
    b = gen('bar', 'homecoming'); save(b[:, 70:1200], OUT + 'bar.webp', 80)
    save(keyed('flowers', 'homecoming', 2, 2, 512), 'homecoming/flowers.webp', 84)


def fringe():
    """Strands of faceted crystal, mostly dim with scattered warm glints, wrapping sideways."""
    W, H, S = 1024, 512, 2; im = Image.new('RGBA', (W * S, H * S), (120, 80, 40, 0)); d = ImageDraw.Draw(im)
    n = 40; w = W * S / n
    for i in range(n):
        x = (i + .5) * w; L = H * S * (.74 + .1 * math.sin(i / n * math.tau * 2) + (.03 if i % 2 else 0))
        d.line([x, 0, x, L], fill=(150, 110, 60, 255), width=3)
        y = 20 * S; k = 0
        while y < L - 40 * S:
            r = w * .3; hh = r * 1.3; v = R.uniform(.12, .34) * (1.15 - .5 * y / (H * S))
            c = (int(255 * v), int(190 * v), int(110 * v), 255)
            oct_ = [(x + r * math.cos(t * math.pi / 4 + .39), y + hh * math.sin(t * math.pi / 4 + .39)) for t in range(8)]
            d.polygon(oct_, fill=c)
            d.polygon([oct_[4], oct_[5], oct_[6], (x, y)], fill=(min(255, int(c[0] * 1.7)), min(255, int(c[1] * 1.7)), min(255, int(c[2] * 1.6)), 255))
            if R.random() < .22:
                gx, gy, g = x + R.uniform(-r, r) * .5, y + R.uniform(-hh, hh) * .5, r * R.uniform(.35, .7)
                d.ellipse([gx - g, gy - g, gx + g, gy + g], fill=(255, 236, 190, 255))
            y += hh * 2.25; k += 1
        r = w * .46
        d.polygon([(x, y - 10), (x + r, y + 34 * S), (x, y + 62 * S), (x - r, y + 34 * S)], fill=(150, 105, 55, 255))
        d.polygon([(x, y - 10), (x - r, y + 34 * S), (x, y + 40 * S)], fill=(255, 225, 160, 255))
    # bulbs tucked behind the top of the strands
    for i in range(0, n, 4):
        x = (i + 2) * w; d.ellipse([x - 16 * S, 14 * S, x + 16 * S, 50 * S], fill=(255, 230, 170, 255))
    d.rectangle([0, 0, W * S, 14 * S], fill=(170, 125, 60, 255))
    a = arr(im.resize((W, H), Image.LANCZOS)); c = a[..., :3]
    c = np.clip(c + blur(c * (c > .8), 5) * 1.2, 0, 1)
    save(cutout(c, a[..., 3]), OUT + 'fringe.webp', 85)


def felt():
    """Blackjack layout for the 2.4 x 1.3 m felt, dealer edge at the top."""
    W, H = 2048, 1109; s = W / 2.4
    base = scan('Fabric030', 512); fib = np.tile(lum(base['col']), (3, 4))[:H, :W]; fib = (fib - fib.mean()) / fib.std()
    col = np.ones((H, W, 3), np.float32) * C('#b89a70') * (1 + fib[..., None] * .05) * (.92 + .12 * noise(W, 6, 2, 4, H=H))[..., None]
    ink = Image.new('L', (W, H), 0); d = ImageDraw.Draw(ink); cx = W / 2

    def arc(r, a0=.28, a1=math.pi - .28, w=7): d.arc([cx - r * s * 1.15, -r * s, cx + r * s * 1.15, r * s], math.degrees(a0), math.degrees(a1), fill=255, width=w)

    def along(t, r, size, spread):
        f = font('serifb', size)
        for i, ch in enumerate(t):
            a = (i / (len(t) - 1) - .5) * spread; g = Image.new('L', (int(size * 1.6),) * 2, 0); ImageDraw.Draw(g).text((g.width / 2, g.height / 2), ch, font=f, fill=255, anchor='mm')
            g = g.rotate(math.degrees(a), resample=Image.BICUBIC); x, y = cx + math.sin(a) * r * s * 1.15, math.cos(a) * r * s
            ink.paste(255, (int(x - g.width / 2), int(y - g.height / 2)), g)
    arc(.60); arc(.72); arc(.585, w=2)
    along('BLACKJACK PAYS 3 TO 2', .52, .075 * s, 1.75); along('INSURANCE  PAYS  2 TO 1', .66, .05 * s, 1.6)
    along('Dealer must draw to 16 and stand on all 17s', .455, .03 * s, 1.5)
    for x in (-.675, 0, .675):
        z = math.sqrt(max(0, 1.04 ** 2 - (x / .94) ** 2)); X, Y = cx + x * s, z * s
        d.ellipse([X - .065 * s, Y - .065 * s, X + .065 * s, Y + .065 * s], outline=255, width=6)
    for x in (-.98, .98):
        X, Y = cx + x * s, .62 * s; d.ellipse([X - .06 * s, Y - .06 * s, X + .06 * s, Y + .06 * s], outline=255, width=5)
    text(d, (cx, .395 * s), 'B', 'italic', .09 * s, 255)
    m = arr(ink.filter(ImageFilter.GaussianBlur(.9)))
    col = mix(col, C('#7c1a20') * (1 + fib[..., None] * .08), m * .9)
    # handled felt darkens where hands and chips rest
    x, y = grid(W, H); e = np.hypot((x - .5) * 2, y)
    col *= (1 - .16 * ss(.8, 1.0, e) - .12 * (1 - ss(0, .12, y)))[..., None]
    save(col, OUT + 'felt.webp', 76)
    save(resize(np.tile(base['nor'], (2, 2, 1)), 512), OUT + 'felt_n.webp', 80)


def ceiling():
    """A coffered, gilded ceiling panel."""
    S = 512; x, y = grid(S); e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)); r = np.hypot(x - .5, y - .5)
    h = np.where(e < .06, 1, np.where(e < .1, .7, np.where(e < .14, .45, .2))).astype(np.float32)
    ang = np.arctan2(y - .5, x - .5); ros = (r < .2 + .03 * np.sin(ang * 16)).astype(np.float32)
    h = blur(h + ros * .25 + (np.abs(r - .3) < .008) * .15, 1.5)
    gold = ((np.abs(e - .1) < .012) | (np.abs(e - .14) < .006) | (np.abs(r - .3) < .008) | (ros > 0)).astype(np.float32)
    col = mix(np.ones((S, S, 3), np.float32) * C('#6e6254'), C('#b08a48'), gold) * cavity(h, 1.2)[..., None]
    col *= (.9 + .2 * noise(S, 8, 4))[..., None]
    pbr(OUT + 'coffer', col, normal_from(h, 12), mix(np.full_like(h, .7), np.full_like(h, .35), gold), cavity(h), metal=gold * .9, small=256)


if __name__ == '__main__':
    for f in (carpet, cards, chips, slots, signs, views, fringe, felt, ceiling):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
