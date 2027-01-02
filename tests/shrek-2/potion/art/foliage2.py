"""Second foliage atlas: directional leaf sprays (stem at the bottom), scanned fronds and woodland plants.
Output: assets/potion/tex/leaves2.webp and leaves2.json."""
import json, math, random, glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import *
from fetch import acg, model, SRC
import foliage as F
from foliage import Cell, curve, recolor, bleed, C

CELL = 512
LEAVES2 = ['LeafSet016', 'LeafSet024', 'LeafSet019', 'LeafSet014', 'LeafSet012', 'LeafSet022', 'LeafSet017', 'LeafSet004']
PLANTS = ['fern_02', 'weed_plant_02', 'shrub_sorrel_01', 'nettle_plant']


def cut(col, al, rot=0, least=1500, box=None, order='area'):
    if box:
        H, W = al.shape; x0, y0, x1, y1 = [int(v * s) for v, s in zip(box, (W, H, W, H))]
        col, al = col[y0:y1, x0:x1], al[y0:y1, x0:x1]
    lab, n = ndimage.label(al > 100); out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = lab[sl] == i + 1
        if m.sum() < least: continue
        m = ndimage.binary_dilation(m, iterations=2)
        im = Image.fromarray(np.dstack([col[sl], al[sl] * m]).astype(np.uint8))
        if rot: im = im.rotate(rot, expand=True)
        out.append((m.sum(), sl[1].start, im))
    out.sort(key=lambda t: -t[0] if order == 'area' else t[1])
    return [t[2] for t in out]


def leaves(a, rot=0, col=None, con=1.1, keep=8):
    d = f'{acg(a)}/{a}_1K-JPG_'
    s = cut(np.asarray(Image.open(d + 'Color.jpg').convert('RGB')), np.asarray(Image.open(d + 'Opacity.jpg').convert('L')), rot)[:keep]
    return [recolor(i, col, con) if col else i for i in s]


def plant(a, rot=0, col=None, con=1.0, box=None, least=3000, keep=8):
    d = os.path.dirname(model(a))
    c = np.asarray(Image.open(glob.glob(d + '/textures/*diff*')[0]).convert('RGB')); al = np.asarray(Image.open(glob.glob(d + '/alpha*')[0]).convert('L'))
    s = cut(c, al, rot, least, box)[:keep]
    return [recolor(i, col, con) if col else i for i in s]


def prep(sps, L=160):
    return [s.resize((max(4, int(s.width * L / s.height)), L), Image.LANCZOS) for s in sps]


TWIG = (78, 60, 42)


def spray(seed, sps, L=70, n=7, side=5, spread=1.0, dens=1.0, var=.2, wide=1.0, twig=TWIG, lo=.62, hi=1.18, fan=1.0):
    """A branching twig growing up from the bottom centre, leaves alternating along each shoot."""
    c = Cell(seed); r = c.r; items = []
    shoots = []
    main = curve(C / 2 + r.uniform(-15, 15), C - 8, r.uniform(-.1, .1), C * .72, r.uniform(-.3, .3), 10)
    shoots.append((main, 7, 0))
    for i in range(side):
        u = .12 + .62 * i / max(1, side - 1); k = int(u * 10); sg = 1 if i % 2 else -1
        a = sg * (1.15 - u * .7) * fan + r.uniform(-.15, .15)
        ln = C * (.46 - u * .3) * spread * r.uniform(.85, 1.1)
        pts = curve(*main[k], a, ln, -sg * r.uniform(.2, .6), 6); shoots.append((pts, 4, 1))
        if ln > 120:
            for q in (2, 4):
                s2 = 1 if q == 2 else -1
                shoots.append((curve(*pts[q], a + s2 * .7, ln * .45, -s2 * .3, 4), 3, 2))
    for pts, w, lvl in shoots:
        c.line(pts, w, twig)
        cnt = int(n * dens * (1.3 if lvl == 0 else 1 if lvl == 1 else .6))
        for i in range(cnt + 1):
            u = (.25 if lvl == 0 else .15) + (1 - (.25 if lvl == 0 else .15)) * i / cnt
            f = min(len(pts) - 1.001, u * (len(pts) - 1)); j = int(f); t = f - j
            x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t; y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
            a = math.atan2(pts[j + 1][0] - x + 1e-6, -(pts[j + 1][1] - y))
            sg = 1 if i % 2 else -1
            aa = a + (0 if i == cnt else sg * r.uniform(.5, 1.2))
            items.append((r.random() * .6 + u * .4, x, y, aa, u))
    items.sort()
    for z, x, y, a, u in items:
        ln = L * r.uniform(.75, 1.2) * (1.1 - .3 * u)
        for _ in range(6):
            ex, ey = x + math.sin(a) * ln, y - math.cos(a) * ln
            if 8 < ex < C - 8 and 8 < ey < C - 4: break
            a = a * .6 + r.uniform(-.5, .5); ln *= .92
        c.put(r.choice(sps), x, y, a, ln, (lo + (hi - lo) * z) * r.uniform(1 - var / 2, 1 + var / 2), wide * r.uniform(.7, 1.05), r.uniform(-.1, .14))
    return c.im


def mass(seed, sps, L=48, count=420, rad=215, var=.2, lo=.58, hi=1.18):
    """Dense rounded mass of many small leaves, lit from above, for distant crowns."""
    c = Cell(seed); r = c.r
    lobes = [(C / 2 + math.cos(a) * rad * .5, C / 2 + math.sin(a) * rad * .42, rad * r.uniform(.42, .58)) for a in [i * 1.05 + r.uniform(0, .5) for i in range(6)]] + [(C / 2, C / 2, rad * .6)]
    items = []
    for i in range(count):
        lx, ly, lr = r.choice(lobes); a = r.uniform(0, 6.283); d = lr * r.random() ** .6
        x, y = lx + math.cos(a) * d, ly + math.sin(a) * d
        up = .5 - (y - ly) / lr * .35 - (y - C / 2) / rad * .3
        items.append((up + r.uniform(-.2, .2), x, y, math.atan2(x - lx, -(y - ly)) + r.uniform(-.8, .8)))
    items.sort()
    for z, x, y, a in items:
        z = max(0, min(1, z)); c.put(r.choice(sps), x, y, a, L * r.uniform(.75, 1.25), (lo + (hi - lo) * z) * r.uniform(1 - var / 2, 1 + var / 2), 1, r.uniform(-.1, .12))
    return c.im


def bough(seed, sps, L=95, side=11, lo=.5, hi=1.2):
    """Feathery conifer bough built from scanned sprigs."""
    c = Cell(seed); r = c.r
    main = curve(C / 2, C - 6, 0, C * .8, .06, 16); c.line(main, 8, TWIG)
    items = []
    for layer in range(2):
        for i in range(side):
            u = .06 + .86 * (i + layer * .5) / side; f = min(15.99, u * 16); j = int(f)
            x = main[j][0] + (main[j + 1][0] - main[j][0]) * (f - j); y = main[j][1] + (main[j + 1][1] - main[j][1]) * (f - j)
            ln = (C * .40) * (math.sin(math.pi * (u * .78 + .2)) ** .9) * r.uniform(.85, 1.08)
            for sg in (-1, 1):
                a = sg * (1.15 - u * .5) + r.uniform(-.1, .1)
                pts = curve(x, y, a, ln, -sg * .4, 5)
                if layer == 0: c.line(pts, 4, TWIG)
                for k in range(1, 6):
                    aa = a - sg * .4 * k / 5
                    for s2 in ((-1, 1) if k < 5 and ln > 90 else (0,)):
                        items.append((layer * .45 + k / 10 + r.random() * .1, *pts[k], aa + s2 * .45, L * (1.05 - .4 * u) * r.uniform(.85, 1.15)))
            items.append((layer * .45 + .5, x, y, r.uniform(-.25, .25), L))
    items.sort()
    for z, x, y, a, ln in items:
        for _ in range(5):
            ex, ey = x + math.sin(a) * ln, y - math.cos(a) * ln
            if 8 < ex < C - 8 and 8 < ey < C - 4: break
            ln *= .85
        c.put(r.choice(sps), x, y, a, ln, (lo + (hi - lo) * min(1, z)) * r.uniform(.9, 1.1), 1.25, r.uniform(-.06, .12))
    return c.im


def fernfan(seed, sps, n=9):
    """A whole fern seen from the side, for distant cover."""
    c = Cell(seed); r = c.r
    order = sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2))
    for q, i in enumerate(order):
        a = (i / (n - 1) - .5) * 2.5 + r.uniform(-.1, .1)
        ln = (400 if abs(a) < .6 else 300 if abs(a) < 1 else 250) * r.uniform(.85, 1)
        c.put(r.choice(sps), C / 2 + a * 20, C - 30, a, ln, .6 + .55 * q / n, 1.3)
    return c.im


def fronds(sps, n=4):
    """n fronds side by side, each filling its strip."""
    im = Image.new('RGBA', (C, C)); w = C // n
    for i in range(n):
        s = sps[i % len(sps)].resize((w - 8, C - 8), Image.LANCZOS); im.alpha_composite(s, (i * w + 4, 4))
    return im


def singles(sps):
    im = Image.new('RGBA', (C, C)); w = C // 2
    for i in range(4):
        s = sps[i % len(sps)]; k = (w - 12) / max(s.size); s = s.resize((int(s.width * k), int(s.height * k)), Image.LANCZOS)
        im.alpha_composite(s, ((i % 2) * w + (w - s.width) // 2, (i // 2) * w + w - 6 - s.height))
    return im


def rosette(seed, sps, n=40, L=110, rad=200):
    """Ground cover seen from above."""
    c = Cell(seed); r = c.r
    for i in range(n):
        a = r.uniform(0, 6.283); d = rad * .6 * r.random() ** .7; z = i / n
        c.put(r.choice(sps), C / 2 + math.cos(a) * d, C / 2 + math.sin(a) * d, math.atan2(math.cos(a), -math.sin(a)) + r.uniform(-1, 1), L * r.uniform(.7, 1.2), .55 + .6 * z, 1, r.uniform(-.1, .12))
    return c.im


def litter(seed, sps, n=46, L=70):
    c = Cell(seed); r = c.r
    for i in range(n):
        a = r.uniform(0, 6.283); d = 190 * r.random() ** .6
        c.put(r.choice(sps), C / 2 + math.cos(a) * d, C / 2 + math.sin(a) * d, r.uniform(0, 6.28), L * r.uniform(.7, 1.3), r.uniform(.6, 1.1))
    return c.im


def herb(seed, sps, n=9, L=150, heads=None, hcol=(240, 240, 235)):
    c = Cell(seed); r = c.r
    for i in range(n):
        x = C / 2 + r.uniform(-70, 70); a = (x - C / 2) / 220 + r.uniform(-.25, .25); H = r.uniform(160, 300)
        pts = curve(x, C - 4, a, H, r.uniform(-.4, .4), 6); c.line(pts, 6, (70, 92, 38))
        for k in range(1, 7):
            sg = 1 if k % 2 else -1
            aa = a + (sg * .8 if k < 6 else 0); ln = L * (1.1 - k * .08); px, py = pts[k]
            while ln > 30 and not (10 < px + math.sin(aa) * ln < C - 10 and py - math.cos(aa) * ln < C - 6): ln *= .85; aa *= .85
            c.put(r.choice(sps), px, py, aa, ln, .6 + .08 * k, 1, r.uniform(-.1, .1))
        if heads and r.random() < .7:
            d = ImageDraw.Draw(c.im); hx, hy = pts[-1]
            for q in range(heads):
                px, py = hx + r.uniform(-22, 22), hy - r.uniform(0, 70); F.flower(c, px, py, r.uniform(8, 12), hcol, (220, 190, 80), 5)
    return c.im


def hanging(seed, sps, n=9, L=60):
    c = Cell(seed); r = c.r
    for i in range(n):
        x = 60 + i * (C - 120) / (n - 1) + r.uniform(-10, 10); ln = r.uniform(260, 450) * (1 - abs(x - C / 2) / 700)
        pts = curve(x, 6, math.pi + r.uniform(-.1, .1), ln, r.uniform(-.4, .4), 16); c.line(pts, 4, TWIG)
        for k in range(0, 17):
            for sg in (-1, 1):
                if r.random() < .8: c.put(r.choice(sps), *pts[k], math.pi + sg * r.uniform(.3, 1.1), L * r.uniform(.8, 1.2) * (1 - k / 40), r.uniform(.65, 1.15), 1, r.uniform(-.1, .1))
    return c.im


def build():
    oak = prep(leaves('LeafSet016', 0, (.30, .40, .13), 1.2))
    beech = prep(leaves('LeafSet024', 0, (.31, .41, .13), 1.2))
    elm = prep(leaves('LeafSet014', 0, (.33, .42, .14), 1.2))
    fir = prep(leaves('LeafSet019', -90, (.19, .29, .12), 1.3), 200)
    dry = prep(leaves('LeafSet012', -90, (.36, .27, .16), 1.0), 100) + prep(leaves('LeafSet012', -90, (.42, .35, .17), 1.1, keep=3), 100)
    lance = prep(leaves('LeafSet022', 0, (.30, .40, .14), 1.1))
    ivy = prep(leaves('LeafSet017', 0, (.20, .33, .11), 1.2))
    heart = prep(leaves('LeafSet004', 0, (.32, .42, .14), 1.1))
    fern = plant('fern_02', 0, (.32, .45, .13), 1.2, keep=4)
    dock = []
    for bx, rot in (((.23, 0, .7, .29), -90), ((.13, .48, .7, .78), -90), ((.33, .765, .93, 1), -90)):
        dock += plant('weed_plant_02', rot, (.27, .40, .13), 1.0, box=bx, least=8000, keep=1)
    sorrel = prep(plant('shrub_sorrel_01', 0, (.27, .40, .14), 1.0, box=(0, 0, .85, .8), least=8000, keep=3))
    nettle = prep(plant('nettle_plant', -90, (.26, .39, .13), 1.1, box=(0, 0, .62, .9), least=6000, keep=6))
    gold = prep(leaves('LeafSet022', 0, (.46, .47, .16), 1.1))
    cells = {
        'oakspray': spray(1, oak, 62, 10, 8, 1.05, 1.4),
        'beechspray': spray(2, beech, 56, 11, 8, 1.05, 1.4),
        'elmspray': spray(3, elm + heart[:2], 54, 11, 8, 1.05, 1.5),
        'bough': bough(4, fir, 92, 11),
        'oakmass': mass(5, oak, 48, 640),
        'beechmass': mass(6, beech, 46, 640),
        'firmass': mass(7, fir, 120, 170, lo=.45, hi=1.25),
        'fronds': fronds(fern),
        'dock': singles(dock),
        'sorrel': rosette(10, sorrel, 90, 80),
        'litter': litter(11, dry, 14, 46),
        'nettle': herb(12, nettle, 8, 120),
        'vine': hanging(13, ivy, 9, 62),
        'willow2': hanging(14, gold, 13, 58),
        'shrub': spray(15, lance + beech[:3], 50, 12, 9, 1.1, 1.7, fan=1.2),
        'fernfan': fernfan(16, fern),
    }
    A = Image.new('RGBA', (CELL * 4, CELL * 4)); table = {}
    S = CELL * 4; e = 3 / S
    rect = lambda x0, y0, x1, y1: [round(x0 / 4 + e, 4), round(1 - y1 / 4 + e, 4), round(x1 / 4 - e, 4), round(1 - y0 / 4 - e, 4)]
    for i, (k, im) in enumerate(cells.items()):
        x, y = i % 4, i // 4
        A.paste(bleed(im).resize((CELL, CELL), Image.LANCZOS), (x * CELL, y * CELL))
        table[k] = rect(x, y, x + 1, y + 1)
        if k == 'fronds':
            for j in range(4): table[f'frond{j}'] = rect(x + j / 4, y, x + (j + 1) / 4, y + 1)
        if k == 'dock':
            for j in range(4): table[f'dock{j}'] = rect(x + (j % 2) / 2, y + (j // 2) / 2, x + (j % 2) / 2 + .5, y + (j // 2) / 2 + .5)
    print('leaves2', save(A, 'tex/leaves2', 80) // 1024, 'KB')
    bg = Image.new('RGBA', A.size, (120, 130, 160, 255)); bg.alpha_composite(A); bg.convert('RGB').resize((1200, 1200)).save('/tmp/leaves2.jpg')
    return table


if __name__ == '__main__':
    t = build(); open(f'{HERE}/leaves2.json', 'w').write(json.dumps(t))
