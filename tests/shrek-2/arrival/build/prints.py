"""Painted odds and ends for the interiors, packed in one atlas (`prints`): cask ends and signs for the
Poison Apple, posters and pennants for Fiona's room, pizza boxes and notices for the swamp house.
   python3 prints.py"""
import os, math, random, json

# name: (x, y, w, h) in eighths of the atlas
CELLS = {
    'cask0': (0, 0, 2, 2), 'cask1': (2, 0, 2, 2), 'cask2': (4, 0, 2, 2), 'cask3': (6, 0, 2, 2),
    'poster0': (0, 2, 2, 2), 'poster1': (2, 2, 1, 1.5), 'poster2': (3, 2, 1, 1.5), 'poster3': (4, 2, 1, 1.5), 'wanted': (5, 2, 1, 1.5),
    'view0': (6, 2, 2, 2),
    'pennant0': (2, 3.5, 2, .5), 'pennant1': (4, 3.5, 2, .5),
    'sign0': (0, 4, 2, .5), 'sign1': (0, 4.5, 2, .5), 'sign2': (2, 4, 2, .5), 'sign3': (2, 4.5, 2, .5), 'sign4': (4, 4, 2, 1),
    'pizza': (6, 4, 1, 1), 'pizza2': (7, 4, 1, 1),
    'music': (0, 5, 1, 1), 'notice': (1, 5, 1, 1), 'map': (2, 5, 1.5, 1), 'cards': (3.5, 5, .5, .5), 'label': (3.5, 5.5, .5, .5),
    'crown': (4, 5, 1, 1), 'clock': (5, 5, 1, 1), 'plate': (6, 5, 1, 1), 'toychest': (7, 5, 1, 1),
    'flowers': (0, 6, 1.5, 2), 'roses': (1.5, 6, 1.5, 2), 'still': (3, 6, 2, 1.5), 'darts': (5, 6, 1, 1), 'menu': (6, 6, 1, 1.5), 'books': (7, 6, 1, 1),
    'mag': (3, 7.5, .5, .5), 'mag2': (3.5, 7.5, .5, .5), 'letter': (4, 7.5, .5, .5), 'keys': (4.5, 7.5, .5, .5), 'stars': (5, 7, 1, 1), 'swamp': (7, 7, 1, 1), 'plain': (6, 7.5, 1, .5),
}

# cell: Cleveland Museum of Art id (CC0)
ART = {'view0': 150038, 'flowers': 150840, 'roses': 120286, 'still': 166510, 'swamp': 148968}


def uv(name, u, v, e=0.004):
    """Atlas coordinates (v up) of a point inside a cell."""
    x, y, w, h = CELLS[name]
    return ((x + w * (e + u * (1 - 2 * e))) / 8, 1 - (y + h * (1 - (e + v * (1 - 2 * e)))) / 8)


if __name__ == '__main__':
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    import fetch
    from painted import OUT, fbm
    from scanned import lib, lum, blur

    FONTS = {'black': 'unifrakturmaguntia/UnifrakturMaguntia-Book.ttf', 'fell': 'imfellenglishsc/IMFeENsc28P.ttf', 'hand': 'imfellenglish/IMFeENrm28P.ttf', 'pirate': 'pirataone/PirataOne-Regular.ttf', 'round': 'almendra/Almendra-Bold.ttf'}
    def font(k, s): return ImageFont.truetype(fetch.get('https://raw.githubusercontent.com/google/fonts/main/ofl/' + FONTS[k], f'{fetch.CACHE}/fonts/{os.path.basename(FONTS[k])}'), int(s))
    U = 256; A = Image.new('RGB', (U * 8, U * 8), (200, 190, 170)); R = random.Random(12)
    NOISE = fbm(1024, 8, 5, 91); FINE = fbm(1024, 64, 3, 92); WOOD = lib('wood_rough', 1024)[0]; PAPER = lib('parchment', 1024, 2)[0]; CLOTH = lib('fabric', 1024, 4)[0]

    def hx(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    def sh(c, k): return tuple(int(max(0, min(255, v * k))) for v in c)

    class Cell:
        def __init__(s, name, bg='#c8b898', S=2):
            s.name = name; x, y, w, h = CELLS[name]; s.box = (int(x * U), int(y * U)); s.W, s.H = int(w * U), int(h * U); s.w, s.h = s.W * S, s.H * S
            s.im = Image.new('RGB', (s.w, s.h), hx(bg) if isinstance(bg, str) else bg); s.d = ImageDraw.Draw(s.im)
        def text(s, t, cx, cy, w, h, c, f='fell', stroke=None):
            lines = t.split('\n'); size = h * s.h / len(lines)
            F = font(f, size); mw = max(s.d.textlength(l, font=F) for l in lines)
            if mw > w * s.w: size *= w * s.w / mw; F = font(f, size)
            for i, l in enumerate(lines):
                s.d.text((cx * s.w, cy * s.h + (i - (len(lines) - 1) / 2) * size * 1.05), l, font=F, fill=hx(c) if isinstance(c, str) else c, anchor='mm', stroke_width=int(size * .06) if stroke else 0, stroke_fill=hx(stroke) if stroke else None)
        def P(s, pts): return [(a * s.w, b * s.h) for a, b in pts]
        def poly(s, pts, c): s.d.polygon(s.P(pts), fill=hx(c) if isinstance(c, str) else c)
        def circ(s, cx, cy, r, c, ry=None, outline=None, wd=0):
            X, Y, rx = cx * s.w, cy * s.h, r * s.w; ry = rx if ry is None else ry * s.h
            s.d.ellipse([X - rx, Y - ry, X + rx, Y + ry], fill=(hx(c) if isinstance(c, str) else c) if c else None, outline=hx(outline) if outline else None, width=int(wd * s.w))
        def rect(s, x0, y0, x1, y1, c): s.d.rectangle([x0 * s.w, y0 * s.h, x1 * s.w, y1 * s.h], fill=hx(c) if isinstance(c, str) else c)
        def line(s, pts, c, wd=.01): s.d.line(s.P(pts), fill=hx(c) if isinstance(c, str) else c, width=max(1, int(wd * s.w)), joint='curve')
        def grad(s, a, b, y0=0, y1=1):
            a, b = hx(a), hx(b)
            for y in range(int(y0 * s.h), int(y1 * s.h)): t = (y / s.h - y0) / (y1 - y0); s.d.line([0, y, s.w, y], fill=tuple(int(p + (q - p) * t) for p, q in zip(a, b)))
        def done(s, grain=PAPER, k=.6, age=.25, soft=0.0, vig=.3, wear=0.0):
            im = s.im.resize((s.W, s.H), Image.LANCZOS)
            if soft: im = im.filter(ImageFilter.GaussianBlur(soft))
            a = np.asarray(im, np.float32) / 255; ox, oy = R.randrange(400), R.randrange(400)
            cut = lambda g: np.roll(g, (oy, ox), (0, 1))[:s.H, :s.W]
            n, f, g = cut(NOISE), cut(FINE), cut(grain)
            y, x = np.mgrid[0:s.H, 0:s.W] / np.array([s.H, s.W])[:, None, None]
            a = a * (1 + (g[..., None] - 1) * k * .6) * (1 - age + age * 1.6 * n[..., None] * .9 + age * .2)
            if wear: m = np.clip((f * .6 + n * .6 - (1.0 - wear)) * 6, 0, 1)[..., None]; a = a * (1 - m) + np.array([.36, .27, .19]) * g[..., None] * m
            v = 1 - vig * (((x - .5) ** 2 + (y - .5) ** 2) * 2.2); a = a * v[..., None]
            A.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), s.box)

    def skull(c, x, y, r, col='#e0d4b8', bg='#201810'):
        c.circ(x, y, r, col); c.rect(x - r * .55, y + r * .5, x + r * .55, y + r * 1.25, col)
        for sg in (-1, 1): c.circ(x + sg * r * .4, y + r * .15, r * .26, bg)
        c.poly([(x, y + r * .4), (x + r * .13, y + r * .7), (x - r * .13, y + r * .7)], bg)
        for i in range(-2, 3): c.line([(x + i * r * .2, y + r * .95), (x + i * r * .2, y + r * 1.25)], bg, r * .07)

    def bones(c, x, y, r, col='#e0d4b8'):
        for sg in (-1, 1):
            c.line([(x - r, y - sg * r * .7), (x + r, y + sg * r * .7)], col, r * .22)
            for e in (-1, 1): c.circ(x + e * r, y + e * sg * r * .7, r * .2, col)

    def crown(c, x, y, r, col='#d8b050'):
        c.poly([(x - r, y + r * .5), (x - r * 1.1, y - r * .5), (x - r * .5, y), (x, y - r * .8), (x + r * .5, y), (x + r * 1.1, y - r * .5), (x + r, y + r * .5)], col)
        c.rect(x - r, y + r * .6, x + r, y + r * .8, col)
        for px, py in ((-1.1, -.6), (0, -.9), (1.1, -.6)): c.circ(x + px * r, y + py * r, r * .14, col)

    def starp(c, x, y, r, col, n=5, k=.45): c.poly([(x + math.cos(i * math.pi / n - math.pi / 2) * r * (1 if i % 2 == 0 else k), y + math.sin(i * math.pi / n - math.pi / 2) * r * c.w / c.h * (1 if i % 2 == 0 else k)) for i in range(n * 2)], col)

    # cask ends
    for i, (bg, fg, t, f, ic) in enumerate((('#7a1e1c', '#e8c860', 'Poison\nApple', 'pirate', 'apple'), ('#3e5226', '#d8c890', "Viper's\nVenom", 'black', 'snake'), ('#3a4a5e', '#d8c8a0', "Death's\nBrew", 'black', 'skull'), ('#6a4a1e', '#e8d8a8', 'Old\nGallows', 'pirate', 'apple2'))):
        c = Cell(f'cask{i}', bg)
        for j in range(1, 6): c.line([(j / 6, 0), (j / 6, 1)], sh(hx(bg), .6), .008)
        c.circ(.5, .5, .42, None, outline=fg, wd=.015); c.circ(.5, .5, .39, None, outline=fg, wd=.006)
        if ic == 'apple':
            c.circ(.5, .27, .09, '#c83a2a'); c.line([(.5, .19), (.52, .13)], '#3a2a1a', .02); c.poly([(.52, .16), (.6, .12), (.57, .18)], '#6a8a3a'); c.text(t, .5, .52, .62, .32, fg, f, '#2a0e0a'); c.text('C I D E R', .5, .76, .4, .08, fg)
        elif ic == 'snake':
            c.text(t, .5, .42, .62, .32, fg, f, '#141a0c'); c.line([(.3 + u * .4, .7 + .04 * math.sin(u * 12)) for u in np.linspace(0, 1, 30)], fg, .025); c.circ(.71, .69, .03, fg)
        elif ic == 'skull':
            bones(c, .5, .3, .1, fg); skull(c, .5, .27, .08, fg, bg); c.text(t, .5, .6, .56, .3, fg, f, '#10141a')
        else:
            c.text(t, .5, .45, .6, .34, fg, f, '#20140a'); c.text('EST. 1348', .5, .72, .4, .08, fg); starp(c, .5, .2, .05, fg)
        c.done(WOOD, .7, .35, .6, .6, .12)

    # signs
    for i, (t, bg, fg) in enumerate((('No Heroes Allowed', '#5a4030', '#d8c8a0'), ('Happy Hour XXI', '#4a3a2e', '#c8a860'), ('Staff Only', '#3e3028', '#c8b898'), ('Mind Thy Head', '#5e2a22', '#d8c090'))):
        c = Cell(f'sign{i}', bg); c.d.rectangle([8, 8, c.w - 8, c.h - 8], outline=sh(hx(fg), .7), width=6); c.text(t, .5, .52, .86, .62, fg, 'pirate' if i % 2 else 'fell'); c.done(WOOD, .8, .3, .5, .4, .15)
    c = Cell('sign4', '#4a1c18'); c.d.rectangle([14, 14, c.w - 14, c.h - 14], outline=hx('#c8a050'), width=10)
    c.text('The Poison Apple', .5, .42, .84, .4, '#e0c070', 'black', '#1a0806'); c.text('Fine Ales & Foul Company', .5, .76, .6, .16, '#c8a870'); c.done(WOOD, .6, .3, .5, .5, .1)

    # Fiona's posters
    def knight(c, x, y, s, arm='#b8bcc8', cape='#a02a30', hair='#e8c860'):
        k = c.w / c.h; Q = lambda pts: [(x + a * s, y + b * s * k) for a, b in pts]
        c.poly(Q([(-.1, -.2), (.1, -.2), (.26, .46), (0, .4), (-.26, .46)]), cape)
        c.poly(Q([(-.09, .1), (-.01, .1), (-.03, .46), (-.1, .46)]), sh(hx(arm), .7)); c.poly(Q([(.09, .1), (.01, .1), (.03, .46), (.1, .46)]), sh(hx(arm), .7))
        c.poly(Q([(-.15, -.2), (.15, -.2), (.1, .14), (-.1, .14)]), arm); c.poly(Q([(0, -.2), (.15, -.2), (.1, .14), (0, .14)]), sh(hx(arm), .78))
        c.poly(Q([(.13, -.2), (.3, -.36), (.27, -.4), (.1, -.24)]), sh(hx(arm), .85))
        c.poly(Q([(.27, -.4), (.31, -.4), (.36, -.85)]), '#eef0f6'); c.poly(Q([(.22, -.42), (.36, -.4), (.36, -.37), (.22, -.39)]), '#d8b050')
        c.poly(Q([(-.3, -.14), (-.08, -.14), (-.09, .06), (-.19, .2), (-.29, .06)]), '#2a3a7a'); c.poly(Q([(-.21, -.14), (-.17, -.14), (-.17, .17), (-.19, .2), (-.21, .17)]), '#d8b050'); c.poly(Q([(-.3, -.06), (-.08, -.06), (-.08, -.02), (-.3, -.02)]), '#d8b050')
        c.poly(Q([(-.08, -.22), (-.09, -.36), (0, -.44), (.09, -.36), (.08, -.22)]), arm); c.poly(Q([(-.07, -.34), (.07, -.34), (.07, -.32), (-.07, -.32)]), '#2a2430')
        c.poly(Q([(0, -.43), (-.06, -.56), (-.2, -.5), (-.1, -.46)]), hair)

    c = Cell('poster0', '#2a1e3a'); c.grad('#3a2450', '#1e1630')
    for i in range(12):
        a0, a1 = i * math.tau / 12, (i + .5) * math.tau / 12; c.poly([(.5, .58), (.5 + math.cos(a0), .58 + math.sin(a0)), (.5 + math.cos(a1), .58 + math.sin(a1))], '#6a2a4a')
    c.circ(.5, .58, .3, '#d87a3a'); c.circ(.5, .58, .24, '#e8a848')
    for x in (.3, .5, .7): c.rect(x - .04, .55, x + .04, .9, '#5a4a6a')
    c.rect(.25, .5, .75, .56, '#6a5a7a'); knight(c, .5, .64, .6)
    c.rect(0, 0, 1, .2, '#1e1630'); c.text('Stonehenge', .5, .11, .86, .17, '#e8c860', 'black', '#6a1a2a')
    for i in range(16): c.poly([(i / 16, 1), (i / 16 + 1 / 32, .93), ((i + 1) / 16, 1)], '#d87a3a')
    c.d.rectangle([6, 6, c.w - 6, c.h - 6], outline=hx('#d8c8a8'), width=12); c.done(PAPER, .5, .15, .6, .3)

    c = Cell('poster1'); c.grad('#e8a8b8', '#f4dcc0', 0, .7); c.rect(0, .7, 1, 1, '#7a9a5a'); c.circ(.5, .78, .7, '#6a8a4e', .14)
    c.circ(.5, .42, .36, '#f8e8d8'); c.circ(.5, .42, .33, None, outline='#c8a050', wd=.02)
    hp = [(16 * math.sin(t) ** 3, -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, math.tau, 60)]
    c.poly([(.5 + a / 80, .45 + b / 120) for a, b in hp], '#c84a6a')
    c.poly([(.36, .33), (.34, .25), (.43, .29), (.5, .23), (.57, .29), (.66, .25), (.64, .33)], '#d8b050')
    for i in range(24): c.circ(R.random(), R.uniform(.78, .98), .02, R.choice(['#f0e0e0', '#e8c860', '#e88aa0']))
    c.done(PAPER, .5, .15, .8, .3)
    c = Cell('poster2'); c.grad('#2a3a7a', '#6a8ac8')
    for i in range(20): starp(c, R.random(), R.random() * .6, .02, '#f0e0a0')
    knight(c, .5, .64, 1.05, '#c8ccd8', '#a02a40'); c.text('Sir Justin', .5, .1, .8, .12, '#f0d070', 'round', '#1a1a3a'); c.done(PAPER, .5, .15, .8, .3)
    c = Cell('poster3'); c.grad('#f0c890', '#e89070')
    c.rect(.3, .45, .7, .9, '#e8dcc8')
    for x, h in ((.28, .3), (.5, .2), (.72, .32)): c.rect(x - .08, h + .1, x + .08, .9, '#d8ccb8'); c.poly([(x - .11, h + .1), (x + .11, h + .1), (x, h - .08)], '#6a5aa8')
    c.circ(.5, .82, .08, '#6a4a3a'); c.rect(.42, .82, .58, .9, '#6a4a3a'); c.rect(0, .88, 1, 1, '#6a8a4a'); c.text('Far Far Away', .5, .96 - .0 - .03, .8, .07, '#f8f0e0', 'round'); c.done(PAPER, .5, .15, .8, .3)
    c = Cell('wanted', '#c8b088'); c.text('WANTED', .5, .12, .84, .14, '#3a2418', 'fell'); c.rect(.2, .24, .8, .66, '#a8906a')
    c.circ(.5, .42, .14, '#4a3424'); c.circ(.5, .66, .26, '#4a3424', .1); c.rect(.2, .66, .8, .8, '#c8b088'); c.text('Dead or Alive', .5, .74, .7, .08, '#3a2418', 'hand'); c.text('500 Gold', .5, .87, .7, .11, '#6a1a14', 'fell'); c.done(PAPER, 1, .4, .6, .6)

    for i, (bg, fg, t) in enumerate((('#c89a30', '#6a2a6a', 'DRAGONS'), ('#5a3a7a', '#e8d8a0', 'KNIGHTS'))):
        c = Cell(f'pennant{i}', bg); c.rect(0, 0, .06, 1, fg); c.text(t, .36, .52, .5, .42, fg, 'round'); c.done(CLOTH, .8, .2, .5, .1)

    for n_, i in ART.items():
        c = Cell(n_); im = Image.open(fetch.artwork(i)[0]).convert('RGB'); w, h = im.size; t = c.w / c.h
        cw, ch = (h * t, h) if w / h > t else (w, w / t); cw, ch = cw * .97, ch * .97
        c.im = im.crop((int((w - cw) / 2), int((h - ch) / 2), int((w + cw) / 2), int((h + ch) / 2))).resize((c.w, c.h), Image.LANCZOS); c.done(CLOTH, .2, .05, 0, .25)

    # pizza boxes and clutter
    for n_, bg, fg, t in (('pizza', '#a82a5a', '#f0d040', 'PIZZA'), ('pizza2', '#c8a878', '#a82a20', 'HOT\nPIZZA')):
        c = Cell(n_, bg); c.circ(.5, .5, .4, '#e8a040'); c.circ(.5, .5, .34, '#d86a2a')
        for i in range(9): c.circ(.5 + R.uniform(-.22, .22), .5 + R.uniform(-.22, .22), .05, '#8a1e1a')
        c.text(t, .5, .5, .8, .3 if '\n' not in t else .5, fg, 'pirate', '#3a0a1a'); c.done(PAPER, .6, .25, .5, .3)
    c = Cell('music', '#d8ccb0')
    for s_ in range(6):
        y0 = .1 + s_ * .15
        for l in range(5): c.line([(.08, y0 + l * .018), (.92, y0 + l * .018)], '#4a4038', .004)
        for i in range(12): x = .12 + i * .065; y = y0 + R.randrange(9) * .009; c.circ(x, y, .014, '#2a2420', .01); c.line([(x + .012, y), (x + .012, y - .06)], '#2a2420', .004)
    c.done(PAPER, .8, .3)
    c = Cell('notice', '#c8b898'); c.text('Notice', .5, .14, .6, .14, '#3a2a20', 'black')
    for i in range(12): c.line([(.12, .3 + i * .05), (R.uniform(.6, .88), .3 + i * .05)], '#5a4a3a', .012)
    c.circ(.78, .86, .07, '#8a1e1a'); c.done(PAPER, 1, .35, .5, .5)
    c = Cell('map', '#c0a878')
    for cx, cy, r in ((.3, .5, .2), (.7, .4, .16), (.62, .78, .08)):
        ph = R.random() * 6; pts = [(cx + math.cos(a) * r * (1 + .25 * math.sin(a * 3 + ph) + .1 * math.sin(a * 7)), cy + math.sin(a) * r * 1.4 * (1 + .2 * math.sin(a * 4 + ph))) for a in np.linspace(0, math.tau, 60)]
        c.poly(pts, '#a89468'); c.line(pts, '#5a4028', .006)
    for i in range(14): c.circ(.3 + i * .03, .5 + .1 * math.sin(i * .5), .006, '#8a2a1a')
    starp(c, .88, .8, .06, '#5a4028', 4, .25); c.line([(.7, .42), (.74, .48)], '#8a2a1a', .012); c.line([(.74, .42), (.7, .48)], '#8a2a1a', .012); c.done(PAPER, 1, .4, .5, .6)
    c = Cell('cards', '#e8e0d0'); c.poly([(.5, .25), (.7, .5), (.5, .75), (.3, .5)], '#a02020'); c.done(PAPER, .4, .1)
    c = Cell('label', '#d8c8a0'); c.rect(.05, .1, .95, .3, '#6a1a1a'); skull(c, .5, .55, .16, '#2a2018', '#d8c8a0'); c.done(PAPER, .8, .3)
    c = Cell('crown', '#7a1820'); crown(c, .5, .52, .3, '#d8b050')
    for i in (-1, 0, 1): c.circ(.5 + i * .18, .73, .025, '#7a1820')
    c.done(CLOTH, 1.2, .15, .6, .2)
    c = Cell('clock', '#e8dcc0'); c.circ(.5, .5, .47, None, outline='#6a5030', wd=.03)
    for i in range(12): a = i * math.tau / 12; c.line([(.5 + math.sin(a) * .36, .5 - math.cos(a) * .36), (.5 + math.sin(a) * .42, .5 - math.cos(a) * .42)], '#2a2018', .025)
    c.line([(.5, .5), (.5, .2)], '#2a2018', .025); c.line([(.5, .5), (.68, .58)], '#2a2018', .035); c.done(PAPER, .4, .15)
    c = Cell('plate', '#e8e2d8'); c.circ(.5, .5, .46, None, outline='#b89a50', wd=.02); c.circ(.5, .5, .3, None, outline='#b89a50', wd=.01)
    for i in range(24): a = i * math.tau / 24; c.circ(.5 + math.cos(a) * .38, .5 + math.sin(a) * .38, .02, '#5a6a9a')
    c.done(PAPER, .1, .05, .5, 0)
    c = Cell('toychest', '#c8a0b0'); c.d.rectangle([20, 20, c.w - 20, c.h - 20], outline=hx('#f0e4d0'), width=16)
    for x, y in ((.25, .3), (.75, .3), (.5, .7)): starp(c, x, y, .1, '#e8c870')
    c.text('Toys', .5, .45, .5, .25, '#f8f0e8', 'round', '#8a5a70'); c.done(WOOD, .3, .15, .5, .3)

    c = Cell('darts', '#1a1614')
    for i in range(20):
        for r, cols in ((.46, ('#2a2420', '#c8b890')), (.44, ('#8a2a24', '#2e5a34')), (.4, ('#2a2420', '#c8b890')), (.27, ('#8a2a24', '#2e5a34')), (.24, ('#2a2420', '#c8b890'))):
            c.d.pieslice([(.5 - r) * c.w, (.5 - r) * c.h, (.5 + r) * c.w, (.5 + r) * c.h], i * 18, i * 18 + 18, fill=hx(cols[i % 2]))
    c.circ(.5, .5, .05, '#2e5a34'); c.circ(.5, .5, .025, '#8a2a24'); c.done(CLOTH, 1, .3, .5, .3)
    c = Cell('menu', '#24282a'); c.text("Toad in\nthe Hole", .5, .16, .8, .2, '#d8d4c8', 'hand')
    for i, t in enumerate(('Eye of Newt', 'Swamp Stew', 'Bat Wings', 'Gruel')): c.text(t, .45, .38 + i * .14, .7, .09, '#c8c4b8', 'hand')
    c.done(PAPER, 1.5, .4, .6, .3)
    c = Cell('books', '#201810'); x = 0
    while x < 1:
        w = R.uniform(.05, .1); h = R.uniform(.7, 1); col = hx(R.choice(['#6a2a24', '#2c4a5a', '#3a5a34', '#7a5a2a', '#5a2e50', '#8a7050']))
        c.rect(x, 1 - h, x + w - .006, 1, col); c.rect(x + w * .2, 1 - h, x + w * .4, 1, sh(col, 1.2))
        for y in (.1, .2, .8): c.rect(x, 1 - h * (1 - y), x + w - .006, 1 - h * (1 - y) + .02, '#b8944a')
        x += w
    c.done(PAPER, .6, .2, .4, .2)
    for n_, bg in (('mag', '#c84a7a'), ('mag2', '#3a7ab8')):
        c = Cell(n_, bg); c.rect(.1, .08, .9, .28, '#f0e8d8'); c.circ(.5, .62, .25, '#e8c8a0'); c.done(PAPER, .3, .1)
    c = Cell('letter', '#d8ccb0'); c.line([(0, 0), (.5, .55), (1, 0)], '#a89878', .03); c.circ(.5, .55, .1, '#8a1e1a'); c.done(PAPER, .8, .3)
    c = Cell('keys', '#e0d8c0')
    for i in range(14):
        c.line([(i / 14, 0), (i / 14, 1)], '#6a6458', .01)
        if i % 7 not in (2, 6) and i < 13: c.rect((i + .7) / 14, 0, (i + 1.3) / 14, .62, '#1a1816')
    c.done(PAPER, .3, .15, 0, 0)
    c = Cell('stars', '#3a3a6a')
    for i in range(30): starp(c, R.random(), R.random(), R.uniform(.02, .06), '#e8d090')
    c.done(CLOTH, .8, .2)
    c = Cell('plain', '#ffffff'); c.done(PAPER, 0, 0, 0, 0)
    A.resize((1536, 1536), Image.LANCZOS).save(f'{OUT}/prints.webp', 'WEBP', quality=80, method=6); print('prints')
