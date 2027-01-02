"""Builds the shared texture pack in games/the-matrix/assets/betrayal/tex/.
CC0 scans from Poly Haven are fetched into a cache, resized and graded; the rest is procedural.
  PYTHONPATH=<numpy,pillow> python3 textures.py [cache_dir]
"""
import json, os, sys, math, subprocess, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/betrayal/tex'))
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ph'
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
rng = np.random.default_rng(7)


def fetch(u, o):
    if not os.path.exists(o): subprocess.run(['curl', '-sfL', '-A', 'matrix-build/1.0', u, '-o', o], check=True)
    return o


def scan(t, m):
    d = json.load(open(fetch(f'https://api.polyhaven.com/files/{t}', f'{CACHE}/{t}.json')))
    e = d[{'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough'}[m]]['1k']; e = e.get('jpg') or e.get('png')
    return Image.open(fetch(e['url'], f'{CACHE}/{t}_{m}.jpg')).convert('RGB')


def arr(im, n=512): return np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def save(a, name, q=75): (a if isinstance(a, Image.Image) else img(a)).save(f'{OUT}/{name}.webp', quality=q, method=6)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def noise(n, f, seed=0, oct=4):
    """Tileable fractal noise in 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(oct):
        k = int(f * 2 ** o)
        if k > n: break
        g = r.random((k, k)).astype(np.float32)
        x = np.arange(n) * k / n; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); j = (i + 1) % k
        a = g[i][:, i] * (1 - t)[None] + g[i][:, j] * t[None]; b = g[j][:, i] * (1 - t)[None] + g[j][:, j] * t[None]
        out += amp * (a * (1 - t)[:, None] + b * t[:, None]); tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min() + 1e-6)


def normal(h, k=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 0.5 + 0.5


def neutral(a, mean=0.72, con=1.0, sat=0.0):
    l = a @ np.array([0.3, 0.59, 0.11], np.float32); m = l.mean()
    g = (l - m) * con + mean; c = a - a.mean((0, 1))
    return np.clip(g[..., None] * (1 - sat) + (c * con + mean) * sat, 0, 1)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# name: (source, size, treatment, normal size)
SCANS = {
    'brick': ('red_brick_03', 1024, None, 512),
    'brick2': ('factory_brick', 1024, None, 512),
    'brickold': ('dark_brick_wall', 512, lambda a: a * 1.25, 512),
    'plaster': ('painted_plaster_wall', 512, lambda a: neutral(a, 0.8, 2.2), 256),
    'grime': ('worn_plaster_wall', 1024, lambda a: neutral(a, 0.72, 0.7, 0.35), 512),
    'peeling': ('damaged_plaster', 1024, lambda a: neutral(a, 0.7, 0.85, 0.6), 512),
    'concrete': ('concrete_wall_008', 1024, lambda a: neutral(a, 0.7, 2.0, 0.2), 512),
    'floorc': ('concrete_floor_worn_001', 512, lambda a: neutral(a, 0.62, 2.0, 0.2), 512),
    'pave': ('concrete_pavement', 512, lambda a: neutral(a, 0.65, 1.6, 0.3), 256),
    'asphalt': ('asphalt_02', 1024, lambda a: neutral(a, 0.42, 1.5, 0.4), 512),
    'parquet': ('herringbone_parquet', 1024, lambda a: a * [0.85, 0.8, 0.75], 512),
    'boards': ('wood_floor', 512, lambda a: neutral(a, 0.62, 1.6, 0.5), 0),
    'oldboards': ('old_wood_floor', 1024, lambda a: a * 1.5, 512),
    'wood': ('oak_veneer_01', 512, lambda a: neutral(a, 0.7, 1.8, 0.4), 0),
    'planks': ('weathered_planks', 512, lambda a: neutral(a, 0.6, 1.3, 0.6), 512),
    'carpet': ('dirty_carpet', 256, lambda a: neutral(a, 0.6, 2.5, 0.3), 0),
    'rust': ('rusty_metal_02', 512, lambda a: a * [0.62, 0.5, 0.42], 256),
    'paintmetal': ('green_metal_rust', 512, lambda a: neutral(a, 0.7, 2.5, 0.2), 0),
    'shutter': ('painted_metal_shutter', 512, lambda a: neutral(a, 0.65, 1.8, 0.3), 256),
    'corrugated': ('corrugated_iron_02', 512, lambda a: neutral(a, 0.65, 1.6, 0.3), 256),
    'brocade': ('quatrefoil_jacquard_fabric', 256, lambda a: neutral(a, 0.7, 3.0), 0),
    'leather': ('brown_leather', 256, lambda a: neutral(a, 0.7, 2.5), 0),
}


def boost(n, target=0.09):
    """Scanned normals are often too faint to survive compression; scale them to a useful strength."""
    xy = n[..., :2] * 2 - 1; k = min(8.0, max(1.0, target / max(xy.std(), 1e-4))); xy = xy * k
    v = np.concatenate([xy, np.ones_like(xy[..., :1])], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True); return v * 0.5 + 0.5


for name, (src, n, fn, nn) in SCANS.items():
    a = arr(scan(src, 'diff'), n)
    save(fn(a) if fn else a, name, 70 if n > 512 else 75)
    if nn: save(boost(arr(scan(src, 'nor'), nn)), name + '_n', 70)

N = 512
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N


def tiles(nx, ny, cols, grout, gw=0.04, off=0.0, seed=1, var=0.08, dirt=0.3, pick=None, bevel=0.06, n=N):
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    row = np.floor(y * ny).astype(int); fx = x * nx + (row % 2) * off; col = np.floor(fx).astype(int) % nx
    u, v = fx % 1, (y * ny) % 1
    e = np.minimum(np.minimum(u, 1 - u) * max(1, ny / nx), np.minimum(v, 1 - v) * max(1, nx / ny))
    idx = pick(row, col) if pick else r.integers(0, len(cols), (ny, nx))[row, col]
    pal = np.array([C(c) for c in cols]); jit = (1 + (r.random((ny, nx)) - 0.5) * 2 * var)[row, col]
    base = pal[idx] * jit[..., None]
    g = ss(gw * 0.6, gw, e)
    h = ss(gw * 0.5, gw + bevel, e)
    d = noise(n, 4, seed) ; f = noise(n, 32, seed + 1, 2)
    base = base * (1 - dirt * (d[..., None] - 0.3)) * (0.95 + 0.1 * f[..., None])
    base = base * (0.85 + 0.15 * ss(gw, gw * 4, e))[..., None]
    out = C(grout) * (0.8 + 0.4 * f[..., None]) * (1 - g[..., None]) + base * g[..., None]
    return out, h + f * 0.05


# checkerboard marble
a, h = tiles(4, 4, ['#d8d4c4', '#1c1d1c'], '#55524a', 0.015, pick=lambda r, c: (r + c) % 2, var=0.06, dirt=0.5)
vein = ss(0.02, 0.0, np.abs(noise(N, 3, 11, 5) - 0.5)) * 0.12
save(a + vein[..., None] * (a < 0.3) - vein[..., None] * (a > 0.5), 'checker')
# grimy wall tile with missing patches
a, h = tiles(6, 12, ['#cfc9a8', '#c4c0a0', '#d6d0b4', '#b8b49a'], '#5a5646', 0.05, off=0.5, seed=3, dirt=0.45)
miss = ss(0.80, 0.82, noise(N, 4, 21, 4)); under = arr(scan('worn_plaster_wall', 'diff')) * 0.7
streak = np.repeat(noise(N, 16, 5, 2)[:1], N, 0); a = a * (0.88 + 0.15 * streak[..., None])
save(a * (1 - miss[..., None]) + under * miss[..., None], 'tileold'); save(img(normal(h * (1 - miss) + miss * 0.2, 3)).resize((256, 256)), 'tileold_n', 60)
# green kitchen tile
a, h = tiles(8, 8, ['#6f8a72', '#7d9478', '#66806c', '#86987e'], '#b8b8a0', 0.05, seed=4, dirt=0.25)
save(img(a).resize((256, 256)), 'tilegreen')
# lobby mosaic
a, h = tiles(12, 12, ['#8e2a1e', '#a33a24', '#d8c8a0', '#c8b48a', '#b8742c', '#6e2018', '#d8c8a0', '#9a3020'], '#6a5c4c', 0.05, seed=8, dirt=0.4)
save(a, 'mosaic'); save(img(normal(h, 3)).resize((256, 256)), 'mosaic_n', 60)
# painted cinder block
a, h = tiles(4, 8, ['#b4b8b0'], '#a0a49c', 0.025, off=0.5, seed=9, var=0.02, dirt=0.3, bevel=0.04)
pits = noise(N, 64, 3, 2); save(a * (0.9 + 0.15 * pits[..., None]), 'cinder'); save(img(normal(h + pits * 0.25, 3)).resize((256, 256)), 'cinder_n', 60)
# mottled red linoleum
m1, m2, m3 = noise(N, 16, 31, 4), noise(N, 48, 32, 2), noise(N, 3, 33, 3)
a = C('#5e3e32') * (0.85 + 0.3 * m1[..., None]) + C('#8a6048') * ss(0.55, 0.8, m2)[..., None] * 0.15
seam = ss(0.004, 0.0, np.minimum(np.minimum((xx * 2) % 1, 1 - (xx * 2) % 1), np.minimum((yy * 2) % 1, 1 - (yy * 2) % 1)))
save(a * (1 - 0.4 * seam[..., None]) * (0.85 + 0.3 * m3[..., None]), 'lino')
# floral wallpaper
im = Image.new('RGB', (N, N), (150, 150, 96)); d = ImageDraw.Draw(im); R = random.Random(4)
for i in range(260):
    x, y, s = R.randrange(N), R.randrange(N), R.randrange(6, 13); c = R.choice([(176, 160, 100), (128, 136, 84), (166, 130, 90), (184, 180, 140)])
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            for k in range(5):
                an = k * 1.2566; px, py = x + ox + math.cos(an) * s * .6, y + oy + math.sin(an) * s * .6; d.ellipse([px - s * .45, py - s * .45, px + s * .45, py + s * .45], fill=c)
            d.ellipse([x + ox - 4, y + oy - 4, x + ox + 4, y + oy + 4], fill=(130, 110, 70))
save(img(arr(im.filter(ImageFilter.GaussianBlur(1))) * (0.85 + 0.2 * noise(N, 8, 2)[..., None])).resize((256, 256)), 'floral')
# fabric weave
w = (np.sin(xx * math.tau * 96) * np.sin(yy * math.tau * 96)) * 0.5 + 0.5
save(img(np.repeat((0.72 + 0.08 * w + 0.12 * (noise(N, 8, 5) - 0.5))[..., None], 3, 2)).resize((256, 256)), 'fabric')
# pressed tin ceiling
u, v = (xx * 2) % 1 - 0.5, (yy * 2) % 1 - 0.5; rr = np.hypot(u, v); an = np.arctan2(v, u); sq = np.maximum(abs(u), abs(v))
h = ss(0.46, 0.44, sq) * 0.5 + ss(0.40, 0.38, sq) * -0.3 + ss(0.3, 0.28, rr) * 0.4 + (np.cos(an * 8) * 0.5 + 0.5) * ss(0.26, 0.1, rr) * 0.5 + ss(0.08, 0.05, rr) * 0.4
g = noise(N, 5, 40); save(img(C('#8a8c80') * (0.6 + 0.4 * h[..., None]) * (0.7 + 0.5 * g[..., None])).resize((256, 256)), 'tin'); save(img(normal(h, 6)).resize((256, 256)), 'tin_n', 60)
# grate
gx, gy = (xx * 16) % 1, (yy * 4) % 1; bar = ((gx < 0.3) | (gy < 0.06)).astype(np.float32)
save(img(C('#5a5048') * bar[..., None] * (0.6 + 0.6 * noise(N, 8, 1)[..., None]) + 0.02).resize((256, 256)), 'grate')
# generic detail noise for vertex-coloured surfaces
save(img(np.repeat((0.78 + 0.3 * (noise(N, 6, 77, 6) - 0.5))[..., None], 3, 2)).resize((256, 256)), 'noise')

# back of a lath wall: timber strips with plaster keys squeezed through
r = np.random.default_rng(90); rows = 32; row = (yy * rows).astype(int); v = (yy * rows) % 1
smear = lambda n, f, s: np.asarray(img(noise(n, f, s, 3)).resize((max(8, n // 12), n), Image.BILINEAR).resize((n, n), Image.BILINEAR)).astype(np.float32) / 255
grain = smear(N, 64, 91); tone = (0.7 + 0.5 * r.random(rows))[row]
strip = ss(0.0, 0.1, v) * ss(0.8, 0.7, v)
wood = C('#5e4c3a') * (tone * (0.65 + 0.7 * grain))[..., None]
shift = r.integers(0, N, rows); kn = smear(N, 48, 92); kn = np.take_along_axis(kn, (np.arange(N)[None] + shift[row]) % N, 1)
lump = noise(N, 48, 95, 3)
gap = np.minimum(v, 1 - v + 0.2) ; near = np.exp(-((v - 0.88) / 0.16) ** 2) + np.exp(-((v + 0.12) / 0.16) ** 2)
keys = np.clip(ss(0.5, 0.62, kn) * near * 1.6 + ss(0.7, 0.78, noise(N, 6, 94, 5)) * 0.9, 0, 1)
pl = C('#7c7466') * (0.55 + 0.7 * lump[..., None])
a = (C('#16120e') * (1 - strip[..., None]) + wood * strip[..., None]) * (1 - keys[..., None]) + pl * keys[..., None]
a *= (0.55 + 0.7 * noise(N, 4, 96, 4))[..., None]
save(a, 'lath'); save(normal(strip * 0.5 + keys * (0.6 + lump * 0.5), 4), 'lath_n', 70)

# ---------------------------------------------------------------- rug
W, H = 640, 512
im = Image.new('RGB', (W, H), (112, 44, 36)); d = ImageDraw.Draw(im)
for i, c in enumerate([(50, 30, 30), (170, 130, 80), (40, 52, 70), (170, 130, 80), (120, 50, 40)]):
    k = [0, 10, 18, 52, 60][i]; d.rectangle([k, k, W - k, H - k], fill=c)
for x in range(40, W - 30, 28):
    for y in (35, H - 35): d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], fill=(170, 120, 70))
for y in range(63, H - 50, 28):
    for x in (35, W - 35): d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], fill=(170, 120, 70))
R = random.Random(2)
for i in range(900):
    x, y, s = R.randrange(70, W - 70), R.randrange(70, H - 70), R.randrange(2, 6)
    d.polygon([(x, y - s), (x + s, y), (x, y + s), (x - s, y)], fill=R.choice([(60, 40, 50), (160, 110, 70), (90, 90, 70), (150, 70, 50)]))
cx, cy = W // 2, H // 2
for s, c in [(150, (40, 52, 70)), (125, (170, 130, 80)), (105, (120, 50, 40)), (70, (50, 60, 70)), (40, (180, 150, 100)), (18, (110, 40, 30))]:
    d.polygon([(cx + math.cos(t) * s * (1.3 if k % 2 else 1.0) * 1.2, cy + math.sin(t) * s * (1.0 if k % 2 else 0.8)) for k, t in enumerate(np.linspace(0, math.tau, 17)[:-1])], fill=c)
a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
nz = np.asarray(img(noise(512, 6, 50, 5)).resize((W, H))).astype(np.float32) / 255
fade = np.asarray(img(noise(512, 2, 51, 3)).resize((W, H))).astype(np.float32) / 255
a = a * (0.75 + 0.4 * nz[..., None]); a = a * (1 - 0.35 * fade[..., None]) + C('#8a7058') * 0.35 * fade[..., None]
l = a.mean(-1, keepdims=True); a = (l + (a - l) * 0.6) * 0.85 + 0.04
save(a, 'rug')

# ---------------------------------------------------------------- hammered copper relief
W, H = 512, 256
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
nz = np.asarray(img(noise(512, 8, 60, 5)).resize((W, H))).astype(np.float32) / 255
fine = np.asarray(img(noise(512, 48, 61, 2)).resize((W, H))).astype(np.float32) / 255
px = (x % (W / 3)) / (W / 3) - 0.5; py = y / H - 0.5
h = np.zeros((H, W), np.float32)
for k in range(7):
    cxk, cyk, rk = math.sin(k * 2.4) * 0.3, math.cos(k * 1.7) * 0.3, 0.08 + 0.03 * (k % 3)
    dd = np.hypot(px - cxk, py - cyk); h += np.exp(-(dd / rk) ** 2) * 0.8 + 0.3 * np.exp(-((dd - rk * 1.3) / 0.02) ** 2)
h = h + nz * 0.8 + fine * 0.15
edge = ss(0.5, 0.47, np.maximum(abs(px), abs(py)))
sh = np.clip(0.5 + (np.roll(h, 2, 0) - h) * 6 + (np.roll(h, 2, 1) - h) * 4, 0, 1)
a = (C('#5a2c18') * (1 - sh[..., None]) + C('#e0a070') * sh[..., None]) * (0.6 + 0.5 * np.clip(h, 0, 1.5)[..., None] / 1.5)
save(a * edge[..., None], 'relief')

# ---------------------------------------------------------------- facades for distant buildings
def facade(name, wall, win, nx, ny, fw, fh, seed, lit=0.15):
    r = np.random.default_rng(seed); a = np.ones((N, N, 3), np.float32) * C(wall) * (0.85 + 0.3 * noise(N, 6, seed)[..., None])
    u, v = (xx * nx) % 1, (yy * ny) % 1; ci, ri = (xx * nx).astype(int), (yy * ny).astype(int)
    m = (abs(u - 0.5) < fw / 2) & (abs(v - 0.5) < fh / 2)
    val = r.random((ny, nx)); tone = (0.6 + 0.8 * r.random((ny, nx)))[ri, ci]
    glass = C(win) * tone[..., None] * (1.3 - 0.6 * v[..., None])
    glass = np.where((val[ri, ci] < lit)[..., None], C('#c8b080') * 0.8 * tone[..., None], glass)
    blind = ((r.random((ny, nx))[ri, ci] < 0.3) & (v < 0.5))[..., None]; glass = np.where(blind, C('#8a8a80') * 0.7, glass)
    a = np.where(m[..., None], glass, a)
    mull = m & ((abs(u - 0.5) < 0.02) | (abs(v - 0.5) < 0.015)); a[mull] *= 0.5
    a[(abs(v - (0.5 + fh / 2 + 0.03)) < 0.025) & (abs(u - 0.5) < fw / 2 + 0.05)] *= 1.25
    a[(v > 0.5 + fh / 2 + 0.05) & (abs(u - 0.5) < fw / 2)] *= 0.85
    save(a, name)
facade('fac1', '#7a5444', '#2a3436', 4, 4, 0.5, 0.6, 1)
facade('fac2', '#8c8a80', '#34403f', 6, 6, 0.7, 0.55, 2, 0.1)
facade('fac3', '#4a5558', '#3c5058', 8, 8, 0.92, 0.8, 3, 0.08)
facade('fac4', '#a09078', '#262c2c', 4, 4, 0.42, 0.62, 4)

tot = sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)); print(f'{len(os.listdir(OUT))} textures, {tot / 1024:.0f} KiB')
