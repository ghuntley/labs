"""Paint the foliage atlas (4x2 cells of 512) and the tileable detail maps.
usage: python3 foliage.py OUTDIR"""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = sys.argv[1]; C = 1024  # supersampled cell
rng = random.Random(1)

def leaf(d, x, y, a, L, W, g):
    pts = []
    for i in range(9):
        t = i / 8; w = W * math.sin(t * math.pi) ** .8
        pts.append((t * L, w))
    pts += [(u, -w) for u, w in reversed(pts[1:-1])]
    ca, sa = math.cos(a), math.sin(a)
    P = [(x + u * ca - w * sa, y + u * sa + w * ca) for u, w in pts]
    d.polygon(P, fill=(g, g, g, 255))
    half = P[:9]; g2 = int(g * .82); d.polygon(half, fill=(g2, g2, g2, 255))
    d.line([P[0], P[8]], fill=(min(255, g + 25),) * 3 + (255,), width=2)

def cell(): im = Image.new('RGBA', (C, C), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def twigs(d, x, y, a, L, w, depth, out, spread=.6, col=(90, 80, 70, 255)):
    pts = [(x, y)]
    for i in range(5):
        a += rng.uniform(-.15, .15); x += math.cos(a) * L / 5; y += math.sin(a) * L / 5; pts.append((x, y))
        d.line([pts[-2], pts[-1]], fill=col, width=max(2, int(w * (1 - i * .12))))
        out.append((x, y, a))
    if depth:
        for k in range(3):
            px, py = pts[2 + k]; twigs(d, px, py, a + rng.choice((-1, 1)) * rng.uniform(.3, spread + .3), L * .62, w * .6, depth - 1, out, spread, col)

def leaves():
    im, d = cell(); out = []
    for k in range(5): twigs(d, C / 2, C - 20, -math.pi / 2 + (k - 2) * .38, 430, 12, 2, out)
    rng.shuffle(out)
    for i, (x, y, a) in enumerate(out):
        if math.hypot(x - C / 2, y - C / 2) > 430: continue
        for _ in range(2):
            g = int(120 + 120 * i / len(out) + rng.uniform(-20, 15)); leaf(d, x, y, a + rng.uniform(-1.3, 1.3), rng.uniform(70, 120), rng.uniform(18, 30), max(60, min(255, g)))
    return im

def needles():
    im, d = cell()
    def spray(x, y, a, L, n):
        for i in range(n):
            t = i / n; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t
            for s in (-1, 1):
                b = a + s * rng.uniform(.5, 1.0); l = rng.uniform(40, 75) * (1 - .5 * t); g = int(rng.uniform(130, 250))
                d.line([(px, py), (px + math.cos(b) * l, py + math.sin(b) * l)], fill=(g, g, g, 255), width=7)
    d.line([(C / 2, C), (C / 2, 60)], fill=(90, 80, 70, 255), width=14)
    for i in range(13):
        t = i / 13; y = C - 80 - t * 820; L = 430 * math.sin(min(1, (t + .15)) * math.pi * .95) + 60
        for s in (-1, 1): spray(C / 2, y, -math.pi / 2 + s * 1.0, min(L, 480), 26)
    spray(C / 2, C - 40, -math.pi / 2, 940, 60)
    return im

def frond():
    im, d = cell()
    for i in range(46):
        t = i / 46; y = C - 30 - t * 960; L = 470 * math.sin((t * .9 + .08) * math.pi) ** .7
        for s in (-1, 1): leaf(d, C / 2, y, -math.pi / 2 + s * (1.15 - .5 * t), L, 13, int(rng.uniform(170, 250)))
    d.line([(C / 2, C), (C / 2, 30)], fill=(200, 200, 170, 255), width=12)
    return im

def tuft():
    im, d = cell()
    for i in range(70):
        x = C / 2 + rng.gauss(0, 170); x = min(max(x, 80), C - 80); h = rng.uniform(350, 980); lean = rng.uniform(-260, 260) + (x - C / 2) * .6; w = rng.uniform(9, 18); g = rng.uniform(140, 255)
        L, R = [], []
        for k in range(9):
            t = k / 8; px = min(max(x + lean * t * t, 5), C - 5); py = C - h * t; ww = w * (1 - t)
            L.append((px - ww, py)); R.append((px + ww, py))
        for k in range(8):
            gg = int(g * (.55 + .45 * k / 8)); d.polygon([L[k], L[k + 1], R[k + 1], R[k]], fill=(gg, gg, gg, 255))
    return im

def bare():
    im, d = cell(); out = []
    for k in range(4): twigs(d, C / 2 + rng.uniform(-30, 30), C - 10, -math.pi / 2 + (k - 1.5) * .4, 400, 16, 3, out, .8, (220, 220, 220, 255))
    return im

def blossom():
    im = tuft(); a = np.asarray(im).astype(np.float32); a[..., 0] *= .45; a[..., 1] *= .6; a[..., 2] *= .25
    im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im)
    for i in range(16):
        x, y = rng.uniform(150, 870), rng.uniform(150, 600); col = rng.choice([(250, 240, 230), (250, 200, 60), (230, 90, 80), (200, 140, 230)])
        d.line([(x, y), (x + rng.uniform(-40, 40), C)], fill=(80, 110, 50, 255), width=8)
        for k in range(5):
            b = k * 1.2566; px, py = x + math.cos(b) * 26, y + math.sin(b) * 26; d.ellipse([px - 22, py - 22, px + 22, py + 22], fill=col + (255,))
        d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(240, 170, 40, 255))
    return im

def finish(im):
    a = np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(np.float32)
    al = a[..., 3] / 255; rgb = a[..., :3]
    # bleed colour into empty texels
    idx = ndimage.distance_transform_edt(al < .3, return_distances=False, return_indices=True)
    rgb = rgb[idx[0], idx[1]]
    return np.dstack([rgb, np.clip(al * 1.3, 0, 1) * 255]).astype(np.uint8)

atlas = np.zeros((1024, 2048, 4), np.uint8)
for i, f in enumerate([leaves, needles, frond, tuft, bare, blossom]):
    atlas[(i // 4) * 512:(i // 4 + 1) * 512, (i % 4) * 512:(i % 4 + 1) * 512] = finish(f())
Image.fromarray(atlas, 'RGBA').save(f'{OUT}/foliage.webp', quality=78, alpha_quality=70, method=6, exact=True)

# ---- tileable noise
N = 512; R = np.random.default_rng(7)
def fbm(beta=2.0, ax=1, ay=1, seed=0):
    r = np.random.default_rng(seed); w = r.standard_normal((N, N)); F = np.fft.fft2(w)
    fy = np.fft.fftfreq(N)[:, None] * ay; fx = np.fft.fftfreq(N)[None, :] * ax; f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    o = np.real(np.fft.ifft2(F / f ** (beta / 2))); o = (o - o.mean()) / o.std(); return o
def cells(n, seed):
    r = np.random.default_rng(seed); p = r.random((n, 2)) * N; yy, xx = np.mgrid[0:N, 0:N]; best = np.full((N, N), 1e9)
    for px, py in p:
        dx = np.abs(xx - px); dx = np.minimum(dx, N - dx); dy = np.abs(yy - py); dy = np.minimum(dy, N - dy); best = np.minimum(best, dx * dx + dy * dy)
    return np.sqrt(best) / (N / math.sqrt(n))
def nrm(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n
u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)

# generic 4-channel noise for shaders
nz = np.dstack([fbm(2.4, seed=1), fbm(2.0, seed=2), fbm(3.0, seed=3)])
Image.fromarray(u8(nz * .2 + .5)).resize((256, 256), Image.LANCZOS).save(f'{OUT}/noise.webp', quality=92, method=6)

# detail atlas: 4x2 tiles of 256, each rg = normal, b = cavity. layers 1..7
yy, xx = np.mgrid[0:N, 0:N] / N
H = {
    1: fbm(1.8, seed=11) * .5 + fbm(1.0, 8, 1, 12) * .15,                      # grime
    2: fbm(2.0, seed=13) + np.abs(fbm(2.2, seed=14)) * .8,                     # stone
    3: fbm(1.8, 1, 10, 15) + np.sin(xx * 60 + fbm(2.5, seed=16) * 3) * .4,     # wood
    4: (np.sin(xx * math.pi * 128) * np.sin(yy * math.pi * 128)) * .6 + fbm(2.4, seed=17) * .8,  # cloth
    5: fbm(2.0, seed=18),                                                      # foliage
    6: fbm(1.8, 1, 6, 19),                                                     # fur
    7: cells(140, 20) * 2 + fbm(2.5, seed=21) * .3,                            # hammered
}
K = {1: 1.5, 2: 5, 3: 3, 4: 2.5, 5: 3, 6: 2.5, 7: 9}
det = np.zeros((512, 1024, 3), np.uint8); det[:] = (128, 128, 128)
for i, h in H.items():
    h = (h - h.mean()) / h.std(); n = nrm(h, K[i] * .5)
    t = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, h * .2 + .5])
    t = np.asarray(Image.fromarray(u8(t)).resize((256, 256), Image.LANCZOS))
    det[(i // 4) * 256:(i // 4 + 1) * 256, (i % 4) * 256:(i % 4 + 1) * 256] = t
Image.fromarray(det).save(f'{OUT}/detail.webp', quality=70, method=6)

# water normals
w = fbm(3.0, 1, 1.6, 31) + .4 * fbm(2.6, 1.5, 1, 32); n = nrm(w, 8)
Image.fromarray(u8(n * .5 + .5)).resize((256, 256), Image.LANCZOS).save(f'{OUT}/water_n.webp', quality=85, method=6)

# smoke / puff sprite sheet 2x2
S = 256; sheet = np.zeros((S * 2, S * 2, 4), np.uint8); y, x = (np.mgrid[0:S, 0:S] - S / 2) / (S / 2); r = np.hypot(x, y)
for i in range(4):
    f = fbm(2.4, seed=40 + i)[::2, ::2]; g = fbm(1.8, seed=50 + i)[::2, ::2]
    a = np.clip((1 - r) * 1.8 + f * .35 - .25, 0, 1) * np.clip((1 - r) * 4, 0, 1)
    hgt = ndimage.gaussian_filter(a + g * .08, 3); sh = np.clip(.65 + (np.roll(hgt, 6, 0) - hgt) * -6 + g * .08, .3, 1)
    sheet[(i // 2) * S:(i // 2 + 1) * S, (i % 2) * S:(i % 2 + 1) * S] = u8(np.dstack([sh, sh, sh, a]))
Image.fromarray(sheet, 'RGBA').save(f'{OUT}/puff.webp', quality=70, alpha_quality=60, method=6, exact=True)
