"""Generated textures: detail layers for authored models, a foliage atlas and tileable noise."""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import OUT, SRC
from fetch import TEX, CACHE

rng = np.random.default_rng(12)


def noise(n, f, aniso=(1, 1)):
    F = np.fft.fft2(rng.normal(size=(n, n)))
    ky = np.fft.fftfreq(n)[:, None] * n * aniso[0]; kx = np.fft.fftfreq(n)[None, :] * n * aniso[1]
    F *= np.exp(-(np.hypot(kx, ky) / f) ** 2)
    o = np.real(np.fft.ifft2(F)); return o / (o.std() + 1e-9)


def fbm(n, f=4, o=5): return sum(noise(n, f * 2 ** i) * 0.5 ** i for i in range(o)) / 1.3
def norm01(a, k=0.16): a = (a - a.mean()) / (a.std() + 1e-9); return np.clip(0.5 + a * k, 0, 1)


def cells(n, g):
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g), indexing='ij'), -1) + rng.random((g, g, 2))) / g
    yy, xx = np.mgrid[0:n, 0:n] / n; cy, cx = (yy * g).astype(int), (xx * g).astype(int)
    f1 = np.full((n, n), 9.); f2 = f1.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            iy, ix = (cy + dy) % g, (cx + dx) % g
            d = np.hypot((pts[iy, ix, 0] - yy + .5) % 1 - .5, (pts[iy, ix, 1] - xx + .5) % 1 - .5) * g
            f2 = np.where(d < f1, f1, np.minimum(f2, d)); f1 = np.minimum(f1, d)
    return f1, f2


def scan(name, n=256):
    a = TEX[name]
    im = Image.open(f'{CACHE}/{a}_Diffuse.jpg').convert('L').resize((n, n), Image.LANCZOS)
    x = np.asarray(im, float) / 255
    return norm01(x - ndimage.gaussian_filter(x, n / 6, mode='wrap') * 0.7)


def detail():
    n = 256; yy, xx = np.mgrid[0:n, 0:n] / n
    L = [np.full((n, n), 0.5), scan('plaster'), scan('walnut')]
    L.append(norm01(noise(n, 60, (0.05, 1)) * 0.5 + fbm(n, 4) * 0.8, 0.1))
    L.append(scan('bark'))
    f1, f2 = cells(n, 14); L.append(norm01(-f1 + fbm(n, 8) * 0.3, 0.22))
    L.append(norm01(np.sin(xx * 2 * np.pi * 48) * np.sin(yy * 2 * np.pi * 48) * 0.4 + fbm(n, 6), 0.12))
    f1, f2 = cells(n, 20); L.append(norm01((f2 - f1) + fbm(n, 6) * 0.5, 0.14))
    # hull panels
    p = np.zeros((n, n)) + 0.5
    def split(x, y, w, h, d):
        if d > 4 or (d > 1 and rng.random() < 0.35) or min(w, h) < 40:
            p[y:y + h, x:x + w] = 0.5 + rng.uniform(-0.04, 0.04); p[y:y + 1, x:x + w] = 0.36; p[y:y + h, x:x + 1] = 0.36; return
        if w > h: c = int(w * rng.uniform(0.3, 0.7)); split(x, y, c, h, d + 1); split(x + c, y, w - c, h, d + 1)
        else: c = int(h * rng.uniform(0.3, 0.7)); split(x, y, w, c, d + 1); split(x, y + c, w, h - c, d + 1)
    split(0, 0, n, n, 0); L.append(np.clip(p + fbm(n, 8) * 0.05, 0, 1))
    L.append(scan('rock')); L.append(scan('blocks'))
    w = fbm(n, 3) * 0.08
    L.append(np.clip(0.62 + 0.45 * np.tanh(4 * np.sin((yy + w * 0.6) * 2 * np.pi * 5)), 0, 1) * 0.95 + fbm(n, 30) * 0.03)
    Image.fromarray((np.clip(np.concatenate(L), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/detail.webp', quality=85)


def noises():
    n = 256
    f1, f2 = cells(n, 8)
    a = np.dstack([norm01(fbm(n, 3, 6), 0.2), norm01(fbm(n, 10, 4), 0.2), norm01(f1, 0.25)])
    Image.fromarray((a * 255).astype(np.uint8)).save(f'{OUT}/noise.webp', quality=88)


def foliage():
    """4x3 atlas of 256px cells: 0 broadleaf, 1 conifer, 2 grass, 3 fern, 4 blossom, 5 dry scrub, 6 palm, 7 alien fronds,
    8 golden cinderbud, 9 autumn, 10 wildflowers, 11 straw."""
    S = 512; atlas = Image.new('RGBA', (S * 4, S * 3))

    def leaf(d, x, y, ang, L, W, col):
        ca, sa = math.cos(ang), math.sin(ang); pts = []
        for t in np.linspace(0, 1, 9): pts.append((t * L, W * math.sin(math.pi * t) ** 0.8))
        pts += [(u, -v) for u, v in pts[::-1]]
        P = [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in pts]
        d.polygon(P, fill=col)
        half = [(x + u * ca - v * sa, y + u * sa + v * ca) for u, v in pts[:9]]
        d.polygon(half, fill=tuple(int(c * 0.78) for c in col[:3]) + (255,))
        d.line([(x, y), (x + L * ca, y + L * sa)], fill=tuple(min(255, int(c * 1.2)) for c in col[:3]) + (255,), width=2)

    def jit(c, k=0.25):
        f = rng.uniform(1 - k, 1 + k); return tuple(int(np.clip(v * f + rng.uniform(-8, 8), 0, 255)) for v in c) + (255,)

    def cell(i, fn, bg):
        im = Image.new('RGBA', (S, S), bg + (0,)); d = ImageDraw.Draw(im); fn(d)
        atlas.paste(im, ((i % 4) * S, (i // 4) * S))

    def cluster(base, n=260, L=46, W=15, flower=None):
        def fn(d):
            for k in range(7):
                a = k / 7 * 6.28; d.line([(S / 2, S / 2), (S / 2 + 170 * math.cos(a), S / 2 + 170 * math.sin(a))], fill=(70, 55, 40, 255), width=6)
            for k in range(n):
                a = rng.uniform(0, 6.28); r = 200 * math.sqrt(rng.random()) * (0.85 + 0.15 * math.sin(a * 5)); sh = 0.55 + 0.6 * k / n
                c = tuple(v * sh for v in base)
                leaf(d, S / 2 + r * math.cos(a), S / 2 + r * math.sin(a), a + rng.uniform(-1, 1), L * rng.uniform(0.7, 1.2), W * rng.uniform(0.8, 1.2), jit(c))
            if flower:
                for k in range(26):
                    a = rng.uniform(0, 6.28); r = 190 * math.sqrt(rng.random()); x, y = S / 2 + r * math.cos(a), S / 2 + r * math.sin(a)
                    for j in range(5): leaf(d, x, y, j * 1.256, 20, 9, jit(flower, 0.1))
        return fn

    def conifer(d):
        d.line([(S / 2, S - 10), (S / 2, 20)], fill=(70, 55, 40, 255), width=8)
        for k in range(22):
            y = S - 40 - k * 20; L = 200 * (1 - k / 24) + 20
            for sg in (-1, 1):
                ex, ey = S / 2 + sg * L, y - L * 0.35
                for j in range(40):
                    t = j / 40; x, yy = S / 2 + (ex - S / 2) * t, y + (ey - y) * t
                    for q in (-1, 1):
                        a = math.atan2(ey - y, ex - S / 2) + q * 0.7
                        d.line([(x, yy), (x + 34 * math.cos(a), yy + 34 * math.sin(a))], fill=jit((52, 84, 50)), width=5)

    def grass(base, n=120, H=440):
        def fn(d):
            for k in range(n):
                x = S / 2 + rng.normal(0, 90); x = np.clip(x, 60, S - 60); h = H * rng.uniform(0.4, 1); lean = (x - S / 2) * 0.6 + rng.normal(0, 50)
                c = jit(tuple(v * (0.6 + 0.5 * k / n) for v in base)); pts = []
                for t in np.linspace(0, 1, 8): pts.append((x + lean * t * t - 7 * (1 - t), S - 4 - h * t))
                for t in np.linspace(1, 0, 8): pts.append((x + lean * t * t + 7 * (1 - t), S - 4 - h * t))
                d.polygon(pts, fill=c)
        return fn

    def frond(d, x, y, a, L, base, n=16, W=10):
        pts = [(x + math.cos(a) * L * t, y + math.sin(a) * L * t + 60 * t * t) for t in np.linspace(0, 1, n)]
        d.line(pts, fill=jit(base), width=5)
        for k, (px, py) in enumerate(pts[1:-1]):
            t = k / n; l = L * 0.28 * math.sin(math.pi * (0.15 + 0.85 * t))
            for sg in (-1, 1): leaf(d, px, py, a + sg * 1.0, l, W, jit(base))

    def fern(d):
        for k in range(9): frond(d, S / 2, S - 20, -math.pi / 2 + (k - 4) * 0.33, 230 + 150 * (1 - abs(k - 4) / 4), (70, 110, 45))

    def scrub(d):
        def br(x, y, a, L, w):
            ex, ey = x + L * math.cos(a), y + L * math.sin(a); d.line([(x, y), (ex, ey)], fill=jit((110, 85, 60)), width=max(2, int(w)))
            if L > 30:
                for _ in range(2): br(ex, ey, a + rng.uniform(-0.7, 0.7), L * 0.72, w * 0.7)
            else:
                for _ in range(3): leaf(d, ex, ey, rng.uniform(0, 6.28), 26, 7, jit((150, 130, 70)))
        for k in range(5): br(S / 2, S - 10, -math.pi / 2 + (k - 2) * 0.4, 130, 10)

    def palm(d):
        for k in range(34):
            t = k / 34; y = S - 20 - t * (S - 50); L = 230 * math.sin(math.pi * (0.12 + 0.88 * t)) ** 0.7
            for sg in (-1, 1): leaf(d, S / 2, y, -math.pi / 2 + sg * 1.05, L, 9, jit((84, 120, 50), 0.18))
        d.line([(S / 2, S - 5), (S / 2, 20)], fill=(120, 120, 70, 255), width=8)

    def alien(d):
        for k in range(11):
            a = -math.pi / 2 + (k - 5) * 0.2; L = rng.uniform(0.6, 1) * (470 - abs(k - 5) * 45); c = jit((150, 70, 90) if k % 2 else (200, 120, 60))
            pts = [(S / 2 + math.cos(a) * L * t + 25 * math.sin(t * 6 + k), S - 10 + math.sin(a) * L * t) for t in np.linspace(0, 1, 14)]
            for j in range(13): d.line([pts[j], pts[j + 1]], fill=c, width=int(22 * (1 - j / 14)) + 3)
            x, y = pts[-1]; d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(250, 200, 120, 255))

    cell(0, cluster((84, 116, 48)), (70, 95, 40)); cell(1, conifer, (45, 72, 45)); cell(2, grass((110, 130, 60)), (95, 110, 50))
    cell(3, fern, (60, 95, 40)); cell(4, cluster((80, 110, 50), flower=(235, 190, 200)), (90, 105, 60)); cell(5, scrub, (120, 100, 65))
    cell(6, palm, (70, 105, 45)); cell(7, alien, (150, 90, 80))

    def golden(d):
        cluster((214, 170, 52), 220, 60, 13)(d)
        for k in range(40):
            a = rng.uniform(0, 6.28); r = 190 * math.sqrt(rng.random())
            leaf(d, S / 2 + r * math.cos(a), S / 2 + r * math.sin(a), a, 50, 11, jit((236, 130, 40) if k % 3 else (250, 220, 110), 0.15))

    def autumn(d):
        cluster((176, 92, 36), 240, 46, 16)(d)
        for k in range(70):
            a = rng.uniform(0, 6.28); r = 190 * math.sqrt(rng.random())
            leaf(d, S / 2 + r * math.cos(a), S / 2 + r * math.sin(a), a, 44, 15, jit((200, 150, 50) if k % 2 else (140, 50, 30), 0.2))

    def wild(d):
        grass((96, 118, 56), 90, 360)(d)
        for k in range(16):
            x = S / 2 + rng.normal(0, 90); x = float(np.clip(x, 70, S - 70)); y = S - rng.uniform(200, 400); c = [(240, 236, 220), (240, 200, 70), (170, 120, 200), (230, 120, 110)][k % 4]
            d.line([(x, S - 5), (x, y)], fill=(80, 105, 50, 255), width=4)
            for j in range(5): leaf(d, x, y, j * 1.256, 18, 8, jit(c, 0.08))
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(200, 150, 40, 255))
    cell(8, golden, (190, 150, 50)); cell(9, autumn, (150, 80, 35)); cell(10, wild, (95, 110, 55)); cell(11, grass((176, 150, 96), 110, 420), (150, 128, 84))
    a = np.asarray(atlas.resize((1024, 768), Image.LANCZOS)).astype(float)
    Image.fromarray(a.astype(np.uint8)).save(f'{OUT}/foliage.webp', quality=85, method=6)


if __name__ == '__main__':
    detail(); noises(); foliage()
