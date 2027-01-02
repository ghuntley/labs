# Generates the shared surface-detail map and the decal atlas.
# python3 detail.py
# mat/detail.webp   tileable: normal x, normal y, grime and smudge mask
# mat/scratch.webp  tileable: scratches, scuffs, fine speckle
# mat/decals.webp   4x4 atlas of stains, cracks, leaks, contact shadows and litter
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT

R = np.random.default_rng(7)
S = 512
def fbm(s=S, scales=(64, 32, 16, 8, 4, 2), gain=0.55):
    o = np.zeros((s, s), np.float32); a = 1
    for sc in scales:
        n = gaussian_filter(R.standard_normal((s, s)).astype(np.float32), sc, mode='wrap'); o += a * n / n.std(); a *= gain
    return (o - o.min()) / (o.max() - o.min())
def save(a, f, q=85): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{ROOT}/mat/{f}.webp', quality=q, method=5)

def strokes(n, length, width, curve, blur, val=(80, 255)):
    im = Image.new('L', (S * 3, S * 3)); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = R.uniform(S, 2 * S, 2); a = R.uniform(0, 6.28); L = R.uniform(*length); c = R.uniform(-curve, curve); v = int(R.uniform(*val)); w = int(R.integers(width[0], width[1] + 1))
        pts = [(x, y)]
        for _ in range(8): a += c; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=w)
    a = np.asarray(im, np.float32)[S:2 * S, S:2 * S] / 255
    return gaussian_filter(a, blur, mode='wrap')

scr = np.maximum(strokes(90, (20, 140), (1, 1), 0.08, 0.6), strokes(25, (60, 220), (1, 2), 0.25, 0.7) * 0.8)
scuff = np.clip(strokes(60, (10, 50), (3, 8), 0.2, 3, (40, 160)) * fbm(scales=(32, 16, 8)) * 2.2, 0, 1)
speck = fbm(scales=(3, 1.5, 0.8), gain=0.8)
speck = np.clip((speck - 0.5) * 2.5 + 0.5, 0, 1)
save(np.dstack([scr, scuff, speck]), 'scratch')

# micro relief: orange peel, pits and the scratches
h = fbm(scales=(12, 6, 3, 1.2), gain=0.7) * 1.0
pits = np.zeros((S, S), np.float32); idx = R.integers(0, S, (500, 2)); pits[idx[:, 0], idx[:, 1]] = 1
h = h - gaussian_filter(pits, 1.5, mode='wrap') * 4 - scr * 0.5
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 3; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 3
n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
grime = fbm(scales=(48, 24, 12, 6, 3)); grime = np.clip((grime - 0.5) * 1.8 + 0.5, 0, 1)
save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, grime]), 'detail')

# ---------------------------------------------------------------- decals
C = 256
yy, xx = np.mgrid[0:C, 0:C].astype(np.float32); u = (xx + .5) / C * 2 - 1; v = (yy + .5) / C * 2 - 1; rr = np.hypot(u, v)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
edge = ss(1, 0.85, np.maximum(abs(u), abs(v)))
cells = []
def cell(rgb, a):
    rgb = np.broadcast_to(np.array(rgb, np.float32), (C, C, 3)) if np.ndim(rgb) == 1 else rgb
    cells.append(np.dstack([rgb, np.clip(a * edge, 0, 1)]))
def canvas(): im = Image.new('L', (C * 2, C * 2)); return im, ImageDraw.Draw(im)
def arr(im, b=0.6): return np.asarray(im.filter(ImageFilter.GaussianBlur(b)).resize((C, C), Image.LANCZOS), np.float32) / 255
N = lambda: fbm(C, (24, 12, 6, 3, 1.5))

# 0 soft contact shadow (rounded rectangle)
q = np.maximum(np.maximum(abs(u), abs(v)) - 0.55, 0) / 0.4
cell((0, 0, 0), (1 - ss(0, 1, q)) ** 1.5)
# 1 round contact shadow
cell((0, 0, 0), (1 - ss(0.3, 0.95, rr)) ** 1.3)
# 2, 3 stains
for col in ((0.12, 0.09, 0.06), (0.05, 0.05, 0.05)):
    n = N(); m = ss(0.0, 0.25, 0.75 - rr + (n - 0.5) * 0.9); ring = ss(0.0, 0.08, 0.75 - rr + (n - 0.5) * 0.9) - ss(0.08, 0.3, 0.75 - rr + (n - 0.5) * 0.9)
    cell(col, m * (0.35 + 0.4 * N()) + ring * 0.25)
# 4, 5 cracks
def crack(seed):
    im, d = canvas()
    def br(x, y, a, L, w, depth):
        for _ in range(int(L)):
            a += R.normal(0, 0.35); nx, ny = x + math.cos(a) * 12, y + math.sin(a) * 12
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= 0.95
            if depth < 3 and R.random() < 0.12: br(x, y, a + R.choice([-1, 1]) * R.uniform(0.5, 1.1), L * 0.5, w * 0.8, depth + 1)
    br(256, 256, R.uniform(0, 6), 18, 6, 0); br(256, 256, R.uniform(0, 6), 18, 6, 0); br(256, 256, R.uniform(0, 6), 12, 4, 1)
    return arr(im, 1.2)
cell((0.03, 0.03, 0.03), crack(1) * 0.9); cell((0.04, 0.035, 0.03), crack(2) * 0.85)
# 6, 7 leaks running down a wall
for col in ((0.16, 0.11, 0.06), (0.06, 0.06, 0.06)):
    st = gaussian_filter(R.standard_normal((C, C)).astype(np.float32), (40, 3)); st = (st - st.mean()) / st.std()
    ln = gaussian_filter(R.standard_normal(C).astype(np.float32), 6); ln = (ln - ln.min()) / (ln.max() - ln.min())
    t = (v + 1) / 2
    a = ss(1.0, 0.2, t / (0.25 + ln[None] * 0.75)) * ss(0.95, 0.4, abs(u)) * np.clip(0.55 + st * 0.5, 0, 1) * ss(0, 0.06, t)
    cell(col, a * 0.8)
# 8 grime along the foot of a wall
t = (v + 1) / 2; n = N()
cell((0.1, 0.08, 0.06), ss(0.3, 1.0, t + (n - 0.5) * 0.6) * ss(1, 0.5, abs(u)) * 0.8)
# 9 scuff marks
im, d = canvas()
for _ in range(40):
    x, y = R.uniform(80, 400, 2); a = R.normal(0, 0.3); L = R.uniform(20, 90)
    d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=int(R.uniform(80, 220)), width=int(R.integers(2, 7)))
cell((0.05, 0.05, 0.05), arr(im, 2) * ss(1, 0.5, rr))
# 10 manhole cover
ang = np.arctan2(v, u); grid = ((np.sin((u + v) * 40) > 0.3) ^ (np.sin((u - v) * 40) > 0.3)).astype(np.float32)
g = 0.10 + 0.08 * grid * (rr < 0.7) + 0.1 * ((rr > 0.74) & (rr < 0.8)) - 0.08 * ((rr > 0.82) & (rr < 0.88))
g = g * (0.7 + 0.6 * N()); cell(np.dstack([g, g * 0.95, g * 0.9]), ss(0.92, 0.9, rr))
# 11 fallen leaves
im = Image.new('RGBA', (C * 2, C * 2), (90, 50, 20, 0)); d = ImageDraw.Draw(im)
for _ in range(70):
    a = R.uniform(0, 6.28); rad = abs(R.normal(0, 90)); x, y = 256 + math.cos(a) * rad, 256 + math.sin(a) * rad
    b = R.uniform(0, 6.28); L = R.uniform(12, 22); col = [(150, 80, 25), (170, 120, 30), (120, 45, 20), (100, 70, 35)][R.integers(4)]
    k = R.uniform(0.6, 1.1); pts = [(x + math.cos(b + t) * L * (1 if abs(math.cos(t)) > 0.7 else 0.5), y + math.sin(b + t) * L * (1 if abs(math.cos(t)) > 0.7 else 0.5)) for t in np.linspace(0, 6.28, 9)[:-1]]
    d.polygon(pts, fill=tuple(int(c * k) for c in col) + (255,))
a = np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255; cell(a[..., :3], a[..., 3])
# 12 drain grate
bars = (np.sin(u * 45) > -0.2).astype(np.float32); fr = (np.maximum(abs(u), abs(v)) > 0.72).astype(np.float32)
g = np.maximum(bars * 0.16, fr * 0.2) * (0.7 + 0.6 * N()) + 0.01; cell(np.dstack([g, g, g]), ss(0.9, 0.88, np.maximum(abs(u), abs(v))))
# 13 moss and damp
n = N(); m = ss(0.0, 0.3, 0.7 - rr + (n - 0.5) * 1.2); k = N()
cell(np.dstack([0.12 + k * 0.1, 0.16 + k * 0.14, 0.05 + k * 0.04]), m * 0.85)
# 14 litter and grit
im = Image.new('RGBA', (C * 2, C * 2), (120, 115, 105, 0)); d = ImageDraw.Draw(im)
for _ in range(160):
    x, y = R.normal(256, 80, 2); s = R.uniform(2, 9) if R.random() < 0.9 else R.uniform(10, 18); c = int(R.uniform(60, 210))
    d.polygon([(x + R.uniform(-s, s), y + R.uniform(-s, s)) for _ in range(4)], fill=(c, int(c * 0.97), int(c * 0.9), 255))
a = np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255; cell(a[..., :3], a[..., 3])
# 15 wall vent
sl = (np.sin(v * 50) * 0.5 + 0.5) ** 2; fr = (np.maximum(abs(u), abs(v)) > 0.75).astype(np.float32)
g = np.where(fr > 0, 0.55, 0.08 + sl * 0.4) * (0.8 + 0.3 * N()); cell(np.dstack([g, g, g * 0.97]), ss(0.9, 0.88, np.maximum(abs(u), abs(v))))

atlas = np.zeros((C * 4, C * 4, 4), np.float32)
for i, c in enumerate(cells): atlas[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = c
Image.fromarray((atlas * 255 + .5).astype(np.uint8), 'RGBA').save(f'{ROOT}/mat/decals.webp', quality=82, method=5)

# ---------------------------------------------------------------- open water, from a wave spectrum
W = 512
fy, fx = np.meshgrid(np.fft.fftfreq(W) * W, np.fft.fftfreq(W) * W, indexing='ij')
kk = np.hypot(fx, fy) + 1e-6
wind = (fx * 0.8 + fy * 0.6) / kk
spec = np.exp(-1 / (kk / 5) ** 2) / kk ** 3.6 * (0.25 + 0.75 * wind ** 2) * np.exp(-(kk / 120) ** 2)
spec[0, 0] = 0
hw = np.real(np.fft.ifft2((R.standard_normal((W, W)) + 1j * R.standard_normal((W, W))) * np.sqrt(spec)))
hw = (hw - hw.mean()) / hw.std()
gx = (np.roll(hw, -1, 1) - np.roll(hw, 1, 1)) * 0.5; gy = (np.roll(hw, -1, 0) - np.roll(hw, 1, 0)) * 0.5
s = 0.35 / np.sqrt((gx ** 2).mean())
save(np.dstack([np.clip(gx * s, -1, 1) * .5 + .5, np.clip(gy * s, -1, 1) * .5 + .5, np.clip(hw * 0.2 + 0.5, 0, 1)]), 'waves', 90)
