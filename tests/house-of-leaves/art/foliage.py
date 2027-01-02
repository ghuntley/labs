# Paints alpha-cut foliage cards for the shared atlas.
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 512
def jit(c, k=0.25, R=random):
    f = 1 + R.uniform(-k, k); return tuple(int(max(0, min(255, v * f + R.uniform(-8, 8)))) for v in c) + (255,)
def leaf(d, x, y, a, L, W, c):
    ca, sa = math.cos(a), math.sin(a); pts = []
    for i in range(9):
        t = i / 8; w = math.sin(t * math.pi) ** 0.8 * W; pts.append((t * L, w))
    pts += [(px, -py) for px, py in pts[-2:0:-1]]
    P = [(x + px * ca - py * sa, y + px * sa + py * ca) for px, py in pts]
    d.polygon(P, fill=c)
    dk = tuple(int(v * 0.72) for v in c[:3]) + (255,)
    d.polygon(P[:9], fill=dk)
    d.line([P[0], P[8]], fill=tuple(min(255, int(v * 1.2)) for v in c[:3]) + (255,), width=2)

def cluster(R, cols, n=170, L=(34, 60), W=0.32, flowers=None):
    n = int(n * 1.8)
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(7):
        a = i / 7 * 6.28 + R.random(); d.line([(256, 256), (256 + math.cos(a) * 190, 256 + math.sin(a) * 190)], fill=(60, 45, 30, 255), width=5)
    for i in range(n):
        r = math.sqrt(R.random()) * 200; a = R.uniform(0, 6.28); x, y = 256 + math.cos(a) * r, 256 + math.sin(a) * r
        depth = 0.55 + 0.55 * i / n
        c = tuple(v * depth for v in R.choice(cols)); l = R.uniform(*L)
        leaf(d, x, y, a + R.uniform(-1, 1), l, l * W, jit(c, 0.2, R))
    if flowers:
        for i in range(flowers[1]):
            r = math.sqrt(R.random()) * 200; a = R.uniform(0, 6.28); bloom(d, 256 + math.cos(a) * r, 256 + math.sin(a) * r, flowers[2] * R.uniform(.7, 1.2), R.choice(flowers[0]), R)
    return im
def bloom(d, x, y, r, c, R, k=6):
    for i in range(k):
        a = i / k * 6.28; px, py = x + math.cos(a) * r * .55, y + math.sin(a) * r * .55
        d.ellipse([px - r * .5, py - r * .5, px + r * .5, py + r * .5], fill=jit(c, .15, R))
    d.ellipse([x - r * .3, y - r * .3, x + r * .3, y + r * .3], fill=jit(tuple(v * .6 for v in c) if c[2] < 150 and c[1] < 100 else (220, 170, 40), .1, R))
def pine(R, snow=False):
    """One spruce bough seen from above, root at the bottom."""
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); twigs = []
    def sprig(x, y, a, L, w, depth, tone):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L
        if depth < 2:
            n = int(L / (26 if depth == 0 else 22))
            for i in range(n):
                t = (i + 0.5) / n; s = 1 if i % 2 else -1
                l = (L * (0.52 if depth == 0 else 0.45)) * (math.sin(min(1, t * 1.15 + 0.25) * math.pi) * 0.75 + 0.25) * R.uniform(0.8, 1.15)
                if l > 18: sprig(x + (ex - x) * t, y + (ey - y) * t, a + s * R.uniform(0.6, 1.0), l, w * 0.55, depth + 1, tone + 0.12 * t)
        d.line([(x, y), (ex, ey)], fill=(62, 46, 34, 255), width=max(2, int(w)))
        for i in range(int(L / 3)):
            t = i * 3 / L; px, py = x + (ex - x) * t, y + (ey - y) * t
            for s in (-1, 1):
                b = a + s * R.uniform(.6, 1.2); l = R.uniform(13, 22) * (1 - 0.4 * t)
                k = tone + 0.3 * t
                d.line([(px, py), (px + math.cos(b) * l, py + math.sin(b) * l)], fill=jit((44 * k, 70 * k, 50 * k), .25, R), width=4)
        twigs.append((x, y, ex, ey, depth))
    sprig(256, 505, -1.5708, 480, 9, 0, 0.7)
    if snow:
        for x, y, ex, ey, depth in twigs:
            if depth > 1 or R.random() < 0.25: continue
            for i in range(6):
                t = R.uniform(0.1, 0.85); px, py = x + (ex - x) * t, y + (ey - y) * t; r = R.uniform(8, 17) * (1.3 - t * 0.6)
                d.ellipse([px - r * 1.3, py - r, px + r * 1.3, py + r], fill=jit((205, 212, 222), .05, R))
    return im
def grass(R, cols, n=90, H=(200, 480), W=9, heads=None, kind=None):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(n):
        x = 256 + R.gauss(0, 90); x = max(40, min(470, x)); h = R.uniform(*H) * (1 - abs(x - 256) / 500); bend = (x - 256) * 0.6 + R.uniform(-70, 70)
        c = jit(tuple(v * (0.6 + 0.5 * i / n) for v in R.choice(cols)), .15, R); L, Rr = [], []
        for k in range(7):
            t = k / 6; px = x + bend * t * t; py = 510 - h * t; w = W * (1 - t) + 0.5; L.append((px - w, py)); Rr.append((px + w, py))
        d.polygon(L + Rr[::-1], fill=c)
        if kind == 'reed' and i % 6 == 0: d.rounded_rectangle([px - 9, py + 30, px + 9, py + 110], 8, fill=jit((80, 50, 30), .2, R))
        if kind == 'weed' and i % 2 == 0:
            for k in range(4): leaf(d, x + bend * (k / 5) ** 2, 510 - h * (k / 5 + .15), R.choice((-.5, -2.6)), 50, 16, c)
        if heads and i % 4 == 0: bloom(d, px, py, R.uniform(10, 16), R.choice(heads), R)
    return im
def frond(R):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(34):
        t = i / 34; y = 490 - t * 460; L = 60 + 190 * math.sin(min(1, t * 1.1 + .08) * math.pi)
        for s in (-1, 1): leaf(d, 256, y, -1.5708 + s * 1.15, L, 11, jit((70, 105, 45), .2, R))
    d.line([(256, 510), (256, 20)], fill=(120, 110, 60, 255), width=8); return im
def twig(R):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    def b(x, y, a, L, w):
        if L < 15: return
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L; d.line([(x, y), (ex, ey)], fill=(60, 50, 42, 255), width=int(w) + 1)
        for _ in range(2): b(ex, ey, a + R.uniform(-.7, .7), L * .72, w * .7)
    b(256, 510, -1.57, 130, 12); return im

G = [(62, 92, 36), (78, 104, 40), (52, 80, 38)]
def paint(name):
    R = random.Random(name)
    f = {
        'leaf': lambda: cluster(R, G), 'leaf2': lambda: cluster(R, [(50, 78, 40), (66, 90, 44)], 220, (26, 44), .4),
        'autumn': lambda: cluster(R, [(170, 80, 25), (190, 130, 30), (140, 50, 25)]),
        'jacaranda': lambda: cluster(R, G, 110, flowers=([(130, 100, 190), (150, 120, 205)], 160, 20)),
        'blossom': lambda: cluster(R, G, 80, flowers=([(235, 190, 200), (240, 225, 225)], 120, 20)),
        'rose': lambda: cluster(R, [(45, 75, 35)], 200, (26, 40), .4, flowers=([(170, 20, 30), (200, 60, 80), (230, 220, 210)], 22, 26)),
        'ivy': lambda: cluster(R, [(40, 70, 35), (55, 85, 40)], 200, (30, 46), .5),
        'pine': lambda: pine(R), 'snowpine': lambda: pine(R, True),
        'grass': lambda: grass(R, [(80, 110, 45), (100, 120, 50), (70, 95, 40)], 130),
        'drygrass': lambda: grass(R, [(170, 145, 90), (150, 125, 75)], 110, W=6),
        'flower': lambda: grass(R, G, 70, heads=[(222, 196, 80), (228, 226, 214), (228, 226, 214), (176, 110, 140), (140, 120, 180)]),
        'reed': lambda: grass(R, [(95, 110, 55), (120, 115, 65)], 50, (300, 500), 7, kind='reed'),
        'weed': lambda: grass(R, [(85, 100, 50), (110, 105, 60)], 40, kind='weed'),
        'frond': lambda: frond(R), 'twig': lambda: twig(R),
    }[name]
    return f().resize((256, 256), Image.LANCZOS)
