"""Repaints the first foliage atlas (tex/leaves.webp) in place: garden flowers, meadow grass, reeds, a golden
willow, thatch fringes and climbing roses. Cells keep their positions; three unused ones gain new names."""
import json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import *
from foliage import Cell, curve, recolor, bleed, C, CELL, shade_up, TWIG
from foliage2 import leaves, plant, prep, mass, hanging, spray

ALIAS = {'pine': 'thatchf', 'fern': 'goldmass', 'cypress': 'roses'}
LEAVES3 = ['LeafSet016', 'LeafSet024', 'LeafSet014', 'LeafSet022', 'LeafSet017', 'LeafSet004']


def col(c, k=1.0): return tuple(int(max(0, min(255, v * k))) for v in c[:3]) + (255,)
def lerp(a, b, t): return tuple(x + (y - x) * t for x, y in zip(a, b))


def blades(c, n, H, spread=160, lean=.45, base=(48, 74, 26), tip=(120, 142, 52), w=(3, 6.5), even=False, dry=.08, lo=0.0):
    r = c.r
    for i in range(n):
        x = r.uniform(-spread, spread) if even else max(-spread, min(spread, r.gauss(0, spread * .5))); z = lo + (1 - lo) * i / n
        L = H * r.uniform(.4, 1) * (1 if even else 1 - abs(x) / spread * .45)
        v = (.62 + .5 * z) * r.uniform(.85, 1.15)
        t = (170, 150, 90) if r.random() < dry else lerp(tip, (150, 150, 60), r.random() * .4)
        ang = (0 if even else x / spread * lean) + r.uniform(-.22, .22)
        c.blade(curve(C / 2 + x, C + 2, ang, L, r.uniform(-.8, .8) + ang * 1.2, 9), r.uniform(*w), col(base, v)[:3], col(t, v)[:3], lambda u: (1 - u ** 1.5) * .95 + .05)


def petal(d, x, y, a, L, W, c0, c1, steps=5):
    """One shaded petal from the flower centre outward."""
    ca, sa = math.cos(a), math.sin(a)
    for i in range(steps):
        u0, u1 = i / steps, (i + 1) / steps + .04
        w0, w1 = [W * math.sin(math.pi * min(.97, .12 + u * .86)) ** .7 for u in (u0, u1)]
        P = lambda u, w: (x + ca * L * u - sa * w, y + sa * L * u + ca * w)
        d.polygon([P(u0, w0), P(u1, w1), P(u1, -w1), P(u0, -w0)], fill=col(lerp(c0, c1, u1)))


def daisy(c, x, y, R, pc=(240, 238, 228), mid=(225, 165, 35), n=13, k=1.0):
    d = ImageDraw.Draw(c.im); o = c.r.uniform(0, 6); sq = c.r.uniform(.75, 1)
    for i in range(n):
        a = o + i * 6.283 / n + c.r.uniform(-.08, .08); L = R * (1 - (1 - sq) * abs(math.sin(a)))
        petal(d, x, y, a, L, R * .2, col(pc, .62 * k)[:3], col(pc, k * c.r.uniform(.9, 1.05))[:3], 3)
    q = R * .3; d.ellipse([x - q, y - q * sq, x + q, y + q * sq], fill=col(mid, .75 * k)); d.ellipse([x - q * .8, y - q * .8 * sq, x + q * .5, y + q * .4 * sq], fill=col(mid, 1.1 * k))


def cup(c, x, y, R, pc, mid=(120, 80, 20), n=5, k=1.0):
    """A cupped five-petal bloom: buttercup, poppy, wild rose."""
    d = ImageDraw.Draw(c.im); o = c.r.uniform(0, 6)
    for i in range(n): petal(d, x, y, o + i * 6.283 / n, R, R * .62, col(pc, .55 * k)[:3], col(pc, k * c.r.uniform(.92, 1.08))[:3], 4)
    q = R * .24; d.ellipse([x - q, y - q, x + q, y + q], fill=col(mid, k))


def rose(c, x, y, R, pc, k=1.0):
    d = ImageDraw.Draw(c.im); r = c.r
    for ring, (s, n, v) in enumerate(((1, 6, 1.0), (.72, 5, .9), (.48, 4, .78), (.26, 3, .65))):
        o = r.uniform(0, 6)
        for i in range(n):
            a = o + i * 6.283 / n; px, py = x + math.cos(a) * R * s * .45, y + math.sin(a) * R * s * .45; q = R * s * .58
            d.ellipse([px - q, py - q, px + q, py + q], fill=col(pc, v * .7 * k))
            q2 = q * .82; d.ellipse([px - q2 - 1, py - q2 - 1.5, px + q2 - 1, py + q2 - 1.5], fill=col(pc, v * k * r.uniform(.92, 1.08)))


def spike(c, x, y, L, W, pc, tipc=None, k=1.0, lean=0.0):
    """A lupin or foxglove spike rising from x, y."""
    d = ImageDraw.Draw(c.im); r = c.r; n = int(L / (W * .45)); tipc = tipc or pc
    for i in range(n):
        u = i / n; w = W * (1 - u * .8) * (.8 + .2 * math.sin(u * 3)); yy = y - u * L; xx = x + lean * u * L
        for j in range(4):
            s = (j - 1.5) / 1.5; px = xx + s * w * .7 + r.uniform(-2, 2); q = max(3, w * .42)
            cc = lerp(pc, tipc, u * .8); v = k * (.7 + .35 * (1 - abs(s + .4) / 1.5)) * r.uniform(.9, 1.1)
            d.ellipse([px - q, yy - q * .8, px + q, yy + q * .8], fill=col(cc, v * .8)); d.ellipse([px - q * .7, yy - q * .75, px + q * .6, yy + q * .2], fill=col(cc, v * 1.12))


def stem(c, x0, x1, y1, w=4, cc=(70, 96, 38)):
    pts = [(x0 + (x1 - x0) * (i / 6) ** 1.3, C - (C - y1) * i / 6) for i in range(7)]; c.line(pts, w, cc); return pts


def leafy_base(c, sps, n=26, L=90, H=170):
    r = c.r
    for i in range(n):
        x = C / 2 + r.gauss(0, 70); y = C - r.uniform(0, H) * (1 - abs(x - C / 2) / 260)
        c.put(r.choice(sps), x, y, (x - C / 2) / 160 + r.uniform(-.6, .6), L * r.uniform(.7, 1.2), .55 + .5 * i / n, 1, r.uniform(-.1, .1))


def meadow(seed, sps, kind):
    c = Cell(seed); r = c.r
    blades(c, 70, 330 if kind == 'daisy' else 260, 190)
    if kind == 'daisy':
        for y, x in sorted([(r.uniform(110, 360), C / 2 + r.uniform(-190, 190)) for _ in range(16)]):
            stem(c, C / 2 + (x - C / 2) * .6, x, y, 3.5)
            if r.random() < .55: cup(c, x, y, r.uniform(11, 16), (245, 200, 40), (190, 140, 20), 5, r.uniform(.85, 1.05))
            else: daisy(c, x, y, r.uniform(15, 22), k=r.uniform(.85, 1))
    else:
        leafy_base(c, sps, 40, 70, 140)
        pal = [((190, 110, 150), (215, 160, 185)), ((140, 115, 180), (180, 155, 205)), ((210, 140, 165), (230, 190, 200)), ((125, 120, 185), (170, 165, 210))]
        for y, x in sorted([(r.uniform(230, 360), C / 2 + r.uniform(-170, 170)) for _ in range(9)]):
            stem(c, C / 2 + (x - C / 2) * .6, x, y, 6); a, b = r.choice(pal); spike(c, x, y + 20, r.uniform(130, 190), 18, a, b, r.uniform(.85, 1.05), (x - C / 2) / 900)
    blades(c, 30, 200, 190, lo=.6)
    return shade_up(c.im, .75)


def reeds(seed):
    c = Cell(seed); r = c.r
    blades(c, 60, 500, 120, .25, (50, 78, 30), (128, 140, 62), (5, 9), dry=.15)
    d = ImageDraw.Draw(c.im)
    for i in range(5):
        x = C / 2 + r.uniform(-140, 140); y = r.uniform(30, 140); d.line([(C / 2 + (x - C / 2) * .5, C), (x, y)], fill=(96, 104, 50, 255), width=5)
        for k in range(6):
            o = -8 + k * 2.6; d.rounded_rectangle([x + o, y + 24, x + o + 4, y + 96], 3, fill=col((104, 66, 40), .6 + .6 * math.sin((k + 1) / 7 * 3.1)))
    blades(c, 20, 380, 130, .3, (50, 78, 30), (128, 140, 62), (5, 8), lo=.6)
    return shade_up(c.im, .65)


def grass(seed, even=False):
    c = Cell(seed)
    if even: blades(c, 420, 340, 250, even=True, w=(2.5, 5))
    else: blades(c, 190, 450, 190, .4)
    r = c.r; d = ImageDraw.Draw(c.im)
    for i in range(7):  # seed heads
        x = C / 2 + r.uniform(-150, 150); y = r.uniform(60 if not even else 150, 200 if not even else 260)
        d.line([(C / 2 + (x - C / 2) * .7, C), (x, y)], fill=(110, 120, 60, 255), width=3)
        for k in range(8): d.ellipse([x - 5 + (k % 2) * 4, y + k * 7, x + 1 + (k % 2) * 4, y + k * 7 + 10], fill=(160, 150, 100, 255))
    return shade_up(c.im, .7)


def willow(seed, sps):
    c = Cell(seed); r = c.r; items = []
    for i in range(22):
        x = 40 + i * (C - 80) / 21 + r.uniform(-8, 8); L = r.uniform(300, 470) * (1 - (abs(x - C / 2) / 400) ** 2); z = r.random()
        pts = curve(x, 4, math.pi + r.uniform(-.08, .08), L, r.uniform(-.25, .25), 30); items.append((z, pts))
    items.sort(key=lambda t: t[0])
    for z, pts in items:
        c.line(pts, 3, (120, 96, 40))
        for k in range(0, 31):
            for sg in (-1, 1):
                if r.random() < .85: c.put(r.choice(sps), *pts[k], math.pi + sg * r.uniform(.2, .65), r.uniform(34, 50) * (1 - k / 70), (.6 + .6 * z) * r.uniform(.9, 1.1), .6, r.uniform(-.08, .16))
    return c.im


def thatchf(seed):
    """Shaggy ends of thatch hanging from the top edge."""
    c = Cell(seed); r = c.r; d = ImageDraw.Draw(c.im); base = (150, 134, 112)
    ph = [r.uniform(0, 6) for _ in range(3)]
    edge = lambda x: 250 + 60 * math.sin(x / 60 + ph[0]) + 35 * math.sin(x / 23 + ph[1])
    d.polygon([(0, 0), (C, 0)] + [(x, edge(x) * .55) for x in range(C, -1, -16)], fill=col(base, .6))
    for i in range(900):
        x = r.uniform(-10, C + 10); z = i / 900; L = min(C - 6, edge(x) * r.uniform(.6, 1.35)); y0 = r.uniform(-20, 60)
        v = (.55 + .6 * z) * r.uniform(.8, 1.2); lean = r.uniform(-.12, .12)
        c.blade(curve(x, y0, math.pi + lean, L - y0, r.uniform(-.15, .15), 5), r.uniform(2.5, 4.5), col(base, v * .75)[:3], col(base, v * 1.1)[:3], lambda u: 1 - u * .6)
    return c.im


def straw(seed):
    c = Cell(seed); r = c.r
    for i in range(260):
        x = C / 2 + r.uniform(-210, 210); v = (.6 + .5 * i / 260) * r.uniform(.85, 1.15)
        c.blade(curve(x, C - 2, (x - C / 2) / 320 + r.uniform(-.6, .6), r.uniform(100, 320), r.uniform(-.9, .9), 5), r.uniform(2.2, 3.6), col((150, 118, 62), v)[:3], col((222, 192, 124), v)[:3], lambda u: 1 - u * .5)
    return c.im


def bloom(seed, sps, pal, n=22, R=(15, 24), kind='rose'):
    c = Cell(seed); c.im.alpha_composite(mass(seed, sps, 50, 520, 205)); r = c.r
    pts = sorted([(r.uniform(0, 6.28), 185 * math.sqrt(r.random())) for _ in range(n)], key=lambda t: -t[1])
    for a, dd in pts:
        x, y = C / 2 + math.cos(a) * dd, C / 2 + math.sin(a) * dd * .9; k = .8 + .3 * (.5 - (y - C / 2) / 400)
        pc = r.choice(pal)
        if kind == 'rose': rose(c, x, y, r.uniform(*R), pc, k)
        else:
            for _ in range(9): cup(c, x + r.gauss(0, 13), y + r.gauss(0, 11), r.uniform(7, 10), pc, lerp(pc, (255, 255, 255), .5), 5, k * r.uniform(.85, 1.1))
    return c.im


def climber(seed, sps, pal):
    """A climbing rose spreading up a wall."""
    c = Cell(seed); r = c.r; spots = []
    for i in range(7):
        a = (i - 3) * .28; pts = curve(C / 2 + r.uniform(-40, 40), C - 4, a, r.uniform(330, 470), r.uniform(-.7, .7) - a * .5, 18); c.line(pts, 6, (80, 70, 45))
        for k in range(2, 19):
            px, py = pts[k]
            if not (40 < px < C - 40 and py > 40): continue
            for sg in (-1, 1): c.put(r.choice(sps), px, py, a + sg * r.uniform(.4, 1.6), r.uniform(45, 70), r.uniform(.6, 1.15))
            if r.random() < .3: spots.append((px + r.uniform(-20, 20), py))
    for x, y in spots: rose(c, x, y, r.uniform(13, 21), r.choice(pal), r.uniform(.85, 1.05))
    return c.im


def broad(seed, sps):
    c = Cell(seed); r = c.r
    for i in range(16):
        a = -1.15 + 2.3 * ((i * 7) % 16) / 15 + r.uniform(-.1, .1); ln = r.uniform(80, 240) * (1 - abs(a) * .3)
        pts = curve(C / 2, C - 4, a * .7, ln, a * .5); c.line(pts, 6, (70, 95, 40))
        c.put(r.choice(sps), *pts[-1], a * 1.2, r.uniform(150, 210), .6 + .5 * i / 16, 1, r.uniform(-.1, .1))
    return c.im


def build():
    oak = prep(leaves('LeafSet016', 0, (.30, .40, .13), 1.2)); beech = prep(leaves('LeafSet024', 0, (.31, .41, .13), 1.2))
    elm = prep(leaves('LeafSet014', 0, (.27, .38, .13), 1.2)); lance = prep(leaves('LeafSet022', 0, (.30, .40, .14), 1.1))
    gold = prep(leaves('LeafSet022', 0, (.56, .46, .17), 1.15)) + prep(leaves('LeafSet022', 0, (.50, .45, .17), 1.15, keep=3))
    ivy = prep(leaves('LeafSet017', 0, (.20, .33, .11), 1.2))
    dock = []
    for bx in ((.23, 0, .7, .29), (.13, .48, .7, .78), (.33, .765, .93, 1)): dock += plant('weed_plant_02', -90, (.25, .38, .13), 1.0, box=bx, least=8000, keep=1)
    pink = [(222, 110, 140), (236, 160, 170), (240, 228, 220), (200, 70, 100)]
    cells = {
        'oak': mass(21, oak, 64, 420), 'beech': mass(22, beech, 56, 480), 'small': mass(23, elm, 40, 800),
        'pine': thatchf(24), 'fern': mass(25, gold, 40, 1300), 'grass': grass(26), 'tuft': grass(27, True), 'broad': broad(28, dock),
        'daisy': meadow(29, lance, 'daisy'), 'lupin': meadow(30, lance, 'spike'), 'willow': willow(31, gold), 'ivy': hanging(32, ivy, 10, 70),
        'reeds': reeds(33), 'straw': straw(34), 'bloom': bloom(35, elm, pink), 'cypress': climber(36, elm, pink),
    }
    A = Image.new('RGBA', (CELL * 4, CELL * 4)); table = {}; e = 3 / (CELL * 4)
    for i, (k, im) in enumerate(cells.items()):
        x, y = i % 4, i // 4
        A.paste(bleed(im).resize((CELL, CELL), Image.LANCZOS), (x * CELL, y * CELL))
        table[k] = [round(x / 4 + e, 4), round(1 - (y + 1) / 4 + e, 4), round((x + 1) / 4 - e, 4), round(1 - y / 4 - e, 4)]
    for k, a in ALIAS.items(): table[a] = table[k]
    print('leaves', save(A, 'tex/leaves', 78) // 1024, 'KB')
    bg = Image.new('RGBA', A.size, (120, 130, 160, 255)); bg.alpha_composite(A); bg.convert('RGB').resize((1200, 1200)).save('/tmp/leaves.jpg')
    return table


if __name__ == '__main__':
    open(f'{HERE}/leaves.json', 'w').write(json.dumps(build()))
