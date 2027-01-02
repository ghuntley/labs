"""Painted alpha cards shared by the story sets: leaves, grass fringe, hanging moss, needles.
python3 tests/shrek/swamp/textures.py   (needs Pillow and numpy)"""
import os, sys, math, random
sys.path.insert(0, '/tmp/py')
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'games', 'shrek', 'assets', 'swamp', 'tex')
os.makedirs(OUT, exist_ok=True)
R = random.Random(3)
S = 1024


def col(c, k=1.0, j=10):
    return tuple(int(max(0, min(255, v * k + R.uniform(-j, j)))) for v in c) + (255,)


def leaf(d, x, y, L, W, a, c):
    pts = []
    for i in range(9):
        t = i / 8; w = math.sin(math.pi * t ** 0.8) * W
        pts.append((t * L, w))
    pts += [(px, -py) for px, py in reversed(pts[1:-1])]
    ca, sa = math.cos(a), math.sin(a)
    T = lambda p: (x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca)
    d.polygon([T(p) for p in pts], fill=c)
    dark = tuple(int(v * 0.82) for v in c[:3]) + (255,)
    d.polygon([T(p) for p in [(0, 0)] + pts[9:] + [(L, 0)]], fill=dark)
    d.line([T((0, 0)), T((L * .85, 0))], fill=tuple(min(255, int(v * 1.15)) for v in c[:3]) + (255,), width=3)


def leaves(base):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for layer in range(4):
        for _ in range(70):
            a = R.uniform(0, math.tau); r = math.sqrt(R.random()) * S * (0.36 - layer * 0.03)
            x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
            leaf(d, x, y, R.uniform(90, 150), R.uniform(26, 40), a + R.uniform(-.8, .8), col(base, 0.55 + layer * 0.17 + R.uniform(-.08, .08)))
    return im


def fringe(base, n=260, hang=False, clump=False):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n):
        k = 0.5 + 0.6 * i / n
        x = R.uniform(-20, S + 20); L = R.uniform(.35, .98) * S; w = R.uniform(7, 16); bend = R.uniform(-160, 160)
        if clump:
            x = R.gauss(S / 2, S * .13); o = (x - S / 2) / (S / 2); L = R.uniform(.4, .97) * S * (1 - abs(o) * .6); bend = o * 420 + R.uniform(-90, 90); bend = max(20 - x, min(S - 20 - x, bend)); w *= 1.3
        left, right = [], []
        for j in range(11):
            t = j / 10; cx = x + bend * t * t; cy = S - t * L; ww = w * (1 - t) ** .8
            left.append((cx - ww, cy)); right.append((cx + ww, cy))
        c = col(base, k)
        for off in ((0,) if clump else (-S, 0, S)):
            d.polygon([(px + off, py) for px, py in left + right[::-1]], fill=c)
    a = np.asarray(im).astype(np.float32)
    g = np.linspace(1.2, 0.65, S)[:, None, None]
    a[..., :3] = np.clip(a[..., :3] * g, 0, 255)
    im = Image.fromarray(a.astype(np.uint8))
    return im.transpose(Image.FLIP_TOP_BOTTOM) if hang else im


def moss(base):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(90):
        x = R.gauss(S / 2, S / 5); x = max(30, min(S - 30, x)); L = R.uniform(.3, 1) * S * (1 - abs(x - S / 2) / S)
        ph = R.uniform(0, 6); c = col(base, R.uniform(.6, 1.15))
        pts = [(x + math.sin(t * 9 + ph) * 10 + (t * 30 * math.sin(ph)), t * L) for t in np.linspace(0, 1, 30)]
        d.line(pts, fill=c, width=R.randint(4, 9))
        for (px, py) in pts[::2]:
            for _ in range(3):
                d.line([(px, py), (px + R.uniform(-30, 30), py + R.uniform(10, 60))], fill=c, width=4)
    return im


def needles(base):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def spray(x, y, a, L, k):
        for i in range(40):
            t = i / 40; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t
            for s in (-1, 1):
                b = a + s * R.uniform(.6, 1.1); l = (1 - t * .6) * 110
                d.line([(px, py), (px + math.cos(b) * l, py + math.sin(b) * l)], fill=col(base, k + t * .3), width=9)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=(70, 50, 35, 255), width=10)
    for i in range(9):
        a = i / 9 * math.tau
        spray(S / 2, S / 2, a, S * .44, R.uniform(.55, .85))
    return im


def save(im, name, size=512):
    im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    m = a[..., 3] > 100
    avg = a[m][:, :3].mean(0)
    a[~m, :3] = avg * 0.8
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(OUT, name + '.webp'), quality=88, method=6)


save(leaves((92, 128, 48)), 'leaves')
save(fringe((112, 146, 56)), 'fringe')
save(fringe((112, 146, 56), 150, clump=True), 'tuft')
save(fringe((96, 128, 48), hang=True), 'fringehang')
save(moss((120, 132, 96)), 'hangmoss')
save(needles((58, 96, 52)), 'needles')
