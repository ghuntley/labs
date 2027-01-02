"""Paints the foliage atlas: 0 broadleaf, 1 maple, 2 conifer bough, 3 fern, 4 grass tuft, 5 flowers, 6 twigs, 7 dense shrub.
Cells are near-neutral so the shader can tint them."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pack import OUT
S = 512; K = 2; N = S * K
R = random.Random(4)

def cell(): im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def col(v, warm=0): v = max(0, min(255, int(v))); return (min(255, int(v * (1 + warm))), v, max(0, int(v * (1 - warm))), 255)
def leaf(d, x, y, a, L, W, c, lobes=0):
    pts = []
    for side in (1, -1):
        for i in range(0, 13):
            t = i / 12 if side > 0 else 1 - i / 12
            w = math.sin(t * math.pi) ** 0.8 * W * (1 + (0.45 * math.sin(t * lobes * 6.28) if lobes else 0))
            pts.append((x + math.cos(a) * L * t - math.sin(a) * w * side, y + math.sin(a) * L * t + math.cos(a) * w * side))
    d.polygon(pts, fill=c)
    d.line([(x, y), (x + math.cos(a) * L * 0.9, y + math.sin(a) * L * 0.9)], fill=tuple(int(v * 0.8) for v in c[:3]) + (255,), width=3)

def cluster(n, L, W, lobes=0, spread=0.42):
    im, d = cell(); c = N / 2
    for i in range(9):
        a = i / 9 * 6.28 + R.random(); d.line([(c, c), (c + math.cos(a) * N * 0.3, c + math.sin(a) * N * 0.3)], fill=(90, 75, 60, 255), width=7)
    for i in range(n):
        a = R.random() * 6.28; r = math.sqrt(R.random()) * N * spread * 0.85
        depth = i / n
        leaf(d, c + math.cos(a) * r, c + math.sin(a) * r, a + R.uniform(-1, 1), L * R.uniform(0.7, 1.2), W * R.uniform(0.8, 1.2), col(90 + 130 * depth + R.uniform(-30, 30), R.uniform(-0.08, 0.12)), lobes)
    return im

def bough():
    im, d = cell()
    def twig(x, y, a, L, depth):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L
        d.line([(x, y), (ex, ey)], fill=(80, 65, 50, 255), width=10 if depth == 0 else 5)
        steps = int(L / 9)
        for i in range(steps):
            t = i / steps; px, py = x + (ex - x) * t, y + (ey - y) * t
            for s in (1, -1):
                b = a + s * R.uniform(0.6, 1.0); l = R.uniform(30, 48)
                d.line([(px, py), (px + math.cos(b) * l, py + math.sin(b) * l)], fill=col(R.uniform(110, 220), R.uniform(-0.1, 0.05)), width=6)
            if depth == 0 and i % 5 == 2 and t < 0.9:
                for s in (1, -1): twig(px, py, a + s * 0.75, (1 - t) * N * 0.42 + 60, 1)
    twig(20, N / 2, 0, N - 60, 0); return im

def fern():
    im, d = cell()
    for k in range(7):
        a0 = -math.pi / 2 + (k - 3) * 0.38; x, y = N / 2, N - 10; a = a0
        for i in range(40):
            t = i / 40; a += (k - 3) * 0.012; nx, ny = x + math.cos(a) * 20, y + math.sin(a) * 20
            d.line([(x, y), (nx, ny)], fill=col(120), width=5)
            if i > 5:
                for s in (1, -1): leaf(d, nx, ny, a + s * 1.1, 90 * math.sin(t * 3.1) + 10, 11, col(R.uniform(120, 220)))
            x, y = nx, ny
    return im

def grass(flowers=False):
    im, d = cell()
    for i in range(90 if not flowers else 40):
        x = N / 2 + R.gauss(0, N * 0.16); h = R.uniform(0.35, 0.95) * N; lean = R.uniform(-0.3, 0.3) * N; w = R.uniform(8, 16); v = R.uniform(130, 230)
        L, Rr = [], []
        for k in range(9):
            t = k / 8; px = x + lean * t * t; py = N - h * t; ww = w * (1 - t)
            L.append((px - ww, py)); Rr.append((px + ww, py))
        d.polygon(L + Rr[::-1], fill=col(v, R.uniform(-0.05, 0.15)))
    if flowers:
        for i in range(16):
            x = N / 2 + R.gauss(0, N * 0.18); y = R.uniform(0.1, 0.6) * N; c = R.choice([(250, 240, 220), (250, 210, 60), (200, 120, 230), (240, 110, 90)]) + (255,)
            d.line([(x, y), (x + R.uniform(-30, 30), N)], fill=(90, 130, 60, 255), width=6)
            for k in range(6): a = k * 1.047; d.ellipse([x + math.cos(a) * 16 - 12, y + math.sin(a) * 16 - 12, x + math.cos(a) * 16 + 12, y + math.sin(a) * 16 + 12], fill=c)
            d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=(230, 160, 30, 255))
    return im

def twigs():
    im, d = cell()
    def br(x, y, a, L, w):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L; d.line([(x, y), (ex, ey)], fill=col(R.uniform(120, 180)), width=max(2, int(w)))
        if w > 3:
            for _ in range(3): br(ex, ey, a + R.uniform(-0.7, 0.7), L * 0.72, w * 0.65)
    br(N / 2, N - 10, -math.pi / 2, N * 0.28, 22); return im

cells = [cluster(260, 95, 30), cluster(200, 110, 42, 2.5), bough(), fern(), grass(), grass(True), twigs(), cluster(420, 70, 26)]
atlas = Image.new('RGBA', (S * 4, S * 2))
for i, c in enumerate(cells):
    c = c.resize((S, S), Image.LANCZOS); a = np.asarray(c).astype(np.float32)
    m = a[..., 3:] / 255; mean = (a[..., :3] * m).sum((0, 1)) / max(m.sum(), 1)
    rgb = a[..., :3] * m + mean * (1 - m)  # bleed colour into the transparent texels
    if i in (2, 3, 4, 5, 6):
        a[0, :, 3] = a[-1, :, 3] = 0; a[:, 0, 3] = a[:, -1, 3] = 0
    atlas.paste(Image.fromarray(np.dstack([rgb, a[..., 3]]).astype(np.uint8)), ((i % 4) * S, (i // 4) * S))
atlas.save(f'{OUT}/foliage.webp', quality=85, method=6, exact=True)
