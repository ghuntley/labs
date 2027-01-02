"""Paints the foliage atlas: python3 tests/shrek-the-third/world/foliage.py
Leaves are painted near neutral so the shader can colour them; R carries brightness, G a warm/cool shift, B per-leaf variation."""
import math, os, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cells import LEAF, LEAF_GRID

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/shrek-the-third/assets/world')
C = 512; SS = 2; W = C * SS


class Cv:
    def __init__(s, seed):
        s.im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im); s.r = random.Random(seed)
    def col(s, l, warm=.5, var=None):
        warm = max(.15, min(.85, warm))
        var = s.r.random() * .9 if var is None else var
        return (int(max(0, min(1, l)) * 255), int(max(0, min(1, warm)) * 255), int(var * 255), 255)
    def poly(s, pts, c): s.d.polygon([(x * W, y * W) for x, y in pts], fill=c)
    def line(s, pts, c, w): s.d.line([(x * W, y * W) for x, y in pts], fill=c, width=max(1, int(w * W)), joint='curve')
    def disc(s, x, y, r, c): s.d.ellipse([(x - r) * W, (y - r) * W, (x + r) * W, (y + r) * W], fill=c)

    def leaf(s, x, y, a, L, wd, l, shape='oval', warm=None, vein=True):
        warm = s.r.uniform(.3, .7) if warm is None else warm; var = s.r.random()
        ca, sa = math.cos(a), math.sin(a); bend = s.r.uniform(-.15, .15)
        def P(t, o):
            o += bend * t * t * L; return (x + ca * t * L - sa * o, y + sa * t * L + ca * o)
        n = 10; left, right, mid = [], [], []
        for i in range(n + 1):
            t = i / n
            if shape == 'oval': w = math.sin(math.pi * t ** .8) ** .8
            elif shape == 'oak': w = math.sin(math.pi * t ** 1.2) * (.72 + .28 * math.cos(t * 22))
            elif shape == 'lance': w = math.sin(math.pi * t ** .7) ** 1.2
            elif shape == 'heart': w = math.sin(math.pi * min(1, t * .9 + .1) ** .6) ** 1.1
            elif shape == 'round': w = math.sqrt(max(0, 1 - (2 * t - 1) ** 2))
            elif shape == 'blade': w = (1 - t) ** .7
            else: w = math.sin(math.pi * t)
            w *= wd * L * .5; left.append(P(t, w)); right.append(P(t, -w)); mid.append(P(t, 0))
        s.poly(left + right[::-1], s.col(l * .88, warm, var))
        s.poly(left + mid[::-1], s.col(l, warm, var))
        if vein and L > .05: s.line(mid[:-2], s.col(l * 1.12, warm, var), .004)


def cluster(c, n, L, wd, shape, R=.4, lobes=6):
    """A rounded clump of leaves, dark inside and lighter toward the lit top."""
    r = c.r
    a0 = r.random() * 6; cs = [(.5 + math.cos(a0 + i * 6.283 / lobes) * R * r.uniform(.45, .7), .5 + math.sin(a0 + i * 6.283 / lobes) * R * r.uniform(.45, .7)) for i in range(lobes)] + [(.5, .5)]
    for x, y in cs: c.line([(.5, .62), (x, y)], c.col(.3, .9, .5), .012)
    items = []
    for i in range(n):
        cx, cy = r.choice(cs); a = r.uniform(0, 6.283); d = math.sqrt(r.random()) * R * .42
        x, y = cx + math.cos(a) * d, cy + math.sin(a) * d
        k = math.hypot(x - .5, y - .5); lim = .47 - L * .9
        if k > lim: x, y = .5 + (x - .5) / k * lim, .5 + (y - .5) / k * lim
        items.append((x, y, cx, cy))
    for i, (x, y, cx, cy) in enumerate(items):
        depth = i / n; a = math.atan2(y - cy + (y - .5) * .5, x - cx + (x - .5) * .5) + r.uniform(-.8, .8)
        l = (.5 + .38 * depth ** .8) * (1.03 - (y - .5) * .3) * r.uniform(.9, 1.1)
        c.leaf(x - math.cos(a) * L * .3, y - math.sin(a) * L * .3, a, L * r.uniform(.8, 1.2), wd, l, shape, warm=.5 + (r.random() - .5) * .5 + (.5 - y) * .5)


def oak(c): cluster(c, 420, .085, .62, 'oak', .46, 7)
def birch(c): cluster(c, 380, .07, .72, 'heart', .46, 8)
def bush(c): cluster(c, 520, .075, .6, 'oval', .46, 7)
def broad(c): cluster(c, 110, .15, .6, 'oval', .42, 6)

def blossom(c):
    cluster(c, 380, .08, .55, 'oval', .46, 7)
    # petals are marked with var=1 and drawn bright; the shader keeps them pale
    for i in range(110):
        a = c.r.uniform(0, 6.283); d = math.sqrt(c.r.random()) * .36; x, y = .5 + math.cos(a) * d, .5 + math.sin(a) * d; s = c.r.uniform(.02, .032)
        for k in range(5): c.disc(x + math.cos(k * 1.2566 + i) * s * .6, y + math.sin(k * 1.2566 + i) * s * .6, s * .55, (255, 255, 255, 255))
        c.disc(x, y, s * .3, (255, 0, 255, 255))

def pine(c):
    r = c.r
    def branch(x, y, a, L, depth, l):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L
        c.line([(x, y), (ex, ey)], c.col(.3, .9), .012 if depth == 0 else .006)
        n = int(L * 110)
        for i in range(n):
            t = i / n; px, py = x + (ex - x) * t, y + (ey - y) * t
            for sg in (-1, 1):
                b = a + sg * r.uniform(.5, 1.1); ll = (.13 if depth == 0 else .1) * (1 - t * .4) * r.uniform(.8, 1.2)
                c.line([(px, py), (px + math.cos(b) * ll, py + math.sin(b) * ll)], c.col(l * (.7 + .45 * t) * r.uniform(.85, 1.15), .3 + t * .4), .016)
        if depth == 0:
            for i in range(1, 9):
                t = i / 10
                for sg in (-1, 1): branch(x + (ex - x) * t, y + (ey - y) * t, a + sg * .95, .4 * (1 - t * .7) * (.6 + .4 * min(1, t * 4)) + .03, 1, l * r.uniform(.85, 1.1))
    branch(.5, .97, -math.pi / 2, .9, 0, .8)

def cypress(c):
    r = c.r
    for i in range(420):
        t = r.random(); y = .95 - t * .9; half = .3 * math.sin(math.pi * min(1, t * .85 + .12)) ** .8
        x = .5 + r.uniform(-1, 1) * half; a = -math.pi / 2 + (x - .5) * 2.2 + r.uniform(-.3, .3)
        l = .45 + .5 * (i / 420) * r.uniform(.8, 1.1)
        for k in range(4): c.leaf(x, y, a + (k - 1.5) * .35, .07, .3, l, 'lance', vein=False)

def willow(c):
    r = c.r
    for i in range(11):
        x0 = .1 + i / 10 * .8 + r.uniform(-.03, .03); L = r.uniform(.45, .93); ph = r.uniform(0, 6); l0 = r.uniform(.55, .95)
        pts = [(x0 + math.sin(t * 5 + ph) * .02, .02 + t * L) for t in np.linspace(0, 1, 34)]
        c.line(pts, c.col(.4, .8), .005)
        for j, (x, y) in enumerate(pts[1:]):
            sg = 1 if j % 2 else -1
            c.leaf(x, y, math.pi / 2 + sg * .45, .075, .28, l0 * (.75 + .35 * j / 30), 'lance', vein=False)

def hangmoss(c):
    r = c.r
    for i in range(40):
        x0 = .5 + r.gauss(0, .16); L = r.uniform(.3, .95) * (1 - abs(x0 - .5)); ph = r.uniform(0, 6); l = r.uniform(.5, .9)
        pts = [(x0 + math.sin(t * 9 + ph) * .02 + (x0 - .5) * -.3 * t, t * L) for t in np.linspace(0, 1, 24)]
        for j in range(23): c.line(pts[j:j + 2], c.col(l * r.uniform(.8, 1.1)), .016 * (1 - j / 26))

def palm(c):
    r = c.r; n = 34
    for i in range(n):
        t = .06 + i / n * .9; y = .98 - t * .95; L = .46 * math.sin(math.pi * min(1, t * .9 + .08)) ** .7
        for sg in (-1, 1):
            a = -math.pi / 2 + sg * (1.15 - t * .6) + r.uniform(-.05, .05)
            c.leaf(.5, y, a, L * r.uniform(.9, 1.05), .13, r.uniform(.7, .95), 'lance', vein=False)
    c.line([(.5, 1), (.5, .04)], c.col(.95, .9), .014)

def fern(c):
    r = c.r; n = 22
    for i in range(n):
        t = .08 + i / n * .88; y = .98 - t * .94; L = .3 * math.sin(math.pi * min(1, t * .85 + .15)) ** .8 * (1.1 - t * .5)
        for sg in (-1, 1):
            a = -math.pi / 2 + sg * 1.25
            for k in range(6):
                u = k / 6; px, py = .5 + math.cos(a) * L * u, y + math.sin(a) * L * u
                for s2 in (-1, 1): c.leaf(px, py, a + s2 * .9, .05 * (1 - u * .5), .5, .6 + .35 * u + r.uniform(-.05, .05), 'oval', vein=False)
    c.line([(.5, 1), (.5, .05)], c.col(.8, .8), .01)

def grass(c):
    r = c.r
    for i in range(70):
        x = .5 + r.gauss(0, .17); x = min(.9, max(.1, x)); L = r.uniform(.35, .92); lean = (x - .5) * 1.2 + r.uniform(-.25, .25); l = r.uniform(.6, 1)
        w = r.uniform(.012, .022); left, right = [], []
        for k in range(7):
            t = k / 6; px = x + lean * t * t * L * .6; py = 1 - L * t * (1 - abs(lean) * .3 * t); ww = w * (1 - t) ** .8
            left.append((px - ww, py)); right.append((px + ww, py))
        for k in range(6): c.poly([left[k], left[k + 1], right[k + 1], right[k]], c.col(l * (.45 + .6 * k / 5), .3 + k * .1))

def flowers(c):
    r = c.r
    for i in range(26):
        x = r.uniform(.15, .85); c.leaf(x, 1, -math.pi / 2 + r.uniform(-.5, .5), r.uniform(.2, .45), .12, r.uniform(.5, .8), 'blade', vein=False)
    for i in range(11):
        x = .12 + i / 10 * .76 + r.uniform(-.03, .03); y = r.uniform(.12, .55); s = r.uniform(.045, .065)
        c.line([(x + r.uniform(-.05, .05), 1), (x, y)], c.col(.6), .01)
        for k in range(6):
            a = k * 1.047 + i; c.disc(x + math.cos(a) * s * .62, y + math.sin(a) * s * .62, s * .42, (255, 255, 255, 255))
        c.disc(x, y, s * .36, (255, 0, 255, 255))

def reeds(c):
    r = c.r
    for i in range(30):
        x = r.uniform(.15, .85); L = r.uniform(.5, .95); lean = r.uniform(-.12, .12); l = r.uniform(.55, .95)
        pts = [(x + lean * t * t, 1 - L * t) for t in np.linspace(0, 1, 8)]
        for k in range(7): c.line(pts[k:k + 2], c.col(l * (.5 + .5 * k / 6), .3 + k * .08), .022 * (1 - k / 8))
    for i in range(6):
        x = r.uniform(.2, .8); y = r.uniform(.12, .35)
        c.line([(x, 1), (x, y - .08)], c.col(.6), .008); c.line([(x, y), (x, y + .13)], (120, 255, 255, 255), .035)

def ivy(c):
    r = c.r
    for i in range(16):
        x, y = .5 + r.uniform(-.3, .3), .98; a = -math.pi / 2 + (i - 8) * .12
        for k in range(14):
            a += r.uniform(-.35, .35); nx, ny = x + math.cos(a) * .06, y + math.sin(a) * .06
            if not (.08 < nx < .92 and .08 < ny): break
            c.line([(x, y), (nx, ny)], c.col(.35, .9), .008); x, y = nx, ny
            for sg in (-1, 1): c.leaf(x, y, a + sg * 1.1, r.uniform(.07, .11) * (1 - k / 22), .95, r.uniform(.55, 1), 'heart')

def twigs(c):
    r = c.r
    def br(x, y, a, L, w, d):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L; c.line([(x, y), (ex, ey)], c.col(.5 + d * .08, .8), w)
        if d < 5:
            for k in range(2 if d else 3): br(ex, ey, a + r.uniform(-.7, .7), L * r.uniform(.6, .8), w * .65, d + 1)
    br(.5, 1, -math.pi / 2, .24, .03, 0)


def main():
    gx, gy = LEAF_GRID; A = np.zeros((gy * C, gx * C, 4), np.float32)
    for name, i in LEAF.items():
        c = Cv(i * 17 + 3); globals()[name](c)
        a = np.asarray(c.im, np.float32) / 255
        # premultiplied downsample, then bleed colour outward so mips stay clean
        pm = a.copy(); pm[..., :3] *= a[..., 3:]
        pm = pm.reshape(C, SS, C, SS, 4).mean((1, 3)); al = pm[..., 3]
        rgb = pm[..., :3] / np.maximum(al[..., None], 1e-3)
        mask = al > .3
        idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
        rgb = rgb[idx[0], idx[1]]
        x, y = i % gx, i // gx; A[y * C:(y + 1) * C, x * C:(x + 1) * C, :3] = rgb; A[y * C:(y + 1) * C, x * C:(x + 1) * C, 3] = al
    os.makedirs(OUT, exist_ok=True)
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    im.save(os.path.join(OUT, 'foliage.webp'), quality=88, alpha_quality=90, exact=True, method=5)
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', im.size, (40, 60, 90, 255)); g = im.copy(); r, gg, b, al = g.split(); g = Image.merge('RGBA', (r, r, r, al)); bg.alpha_composite(g); bg.convert('RGB').resize((1024, 1024)).save(sys.argv[1])

if __name__ == '__main__': main()
