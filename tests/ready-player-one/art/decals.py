"""Paints the decal atlas, 4 x 4 cells in the order js/gfx/clutter.js names them."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, distance_transform_edt
from pack import OUT

S = 256
rs = np.random.RandomState(5); R = random.Random(5)
Y, X = (np.mgrid[0:S, 0:S] + 0.5) / S * 2 - 1
RAD = np.hypot(X, Y)

def nz(s, o=4, an=(1, 1)):
    a = sum(gaussian_filter(rs.randn(S, S), (s / 2 ** i * an[0], s / 2 ** i * an[1]), mode='wrap') * 0.55 ** i * (s / 2 ** i) for i in range(o))
    return (a - a.mean()) / a.std()
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def canvas(): im = Image.new('L', (S * 2, S * 2), 0); return im, ImageDraw.Draw(im)
def arr(im): return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def flat(c, v=None):
    c = np.ones((S, S, 3)) * np.array(c) / 255
    return c if v is None else c * v[..., None]
def rgba(c, a): return np.dstack([np.clip(c, 0, 1), np.clip(a, 0, 1) * ss(1.0, 0.9, np.maximum(abs(X), abs(Y)))])
P = lambda x, y: ((x + 1) * S, (y + 1) * S)

def crack():
    im, d = canvas()
    def run(x, y, a, L, w, depth=0):
        base = a
        for i in range(L):
            a = a + R.gauss(0, 0.3) + (base - a) * 0.25; nx, ny = x + math.cos(a) * 0.03, y + math.sin(a) * 0.03
            d.line([P(x, y), P(nx, ny)], fill=255, width=max(2, int(w * (1 - i / L)))); x, y = nx, ny
            if depth < 2 and R.random() < 0.1: run(x, y, a + R.choice([-1, 1]) * R.uniform(0.5, 1.0), max(4, (L - i) // 2), w * 0.6 * (1 - i / L) + 2, depth + 1)
    for i in range(4): run(0, 0, i / 4 * 6.28 + R.random(), 28, 9)
    a = arr(im); halo = gaussian_filter(a, 6)
    return rgba(flat((16, 14, 12)), np.maximum(a * 0.95, halo * 0.7))

def stain():
    r = RAD + nz(30, 3) * 0.15; a = ss(0.85, 0.2, r) * 0.5 + ss(0.1, 0, abs(r - 0.6)) * 0.12
    return rgba(flat((40, 32, 24)), a * (0.85 + nz(12, 3) * 0.15))

def oil():
    r = RAD + nz(30, 3) * 0.13; a = ss(0.68, 0.5, r) * (0.75 + 0.25 * ss(0.6, 0.1, r))
    for _ in range(8):
        t, q, z = R.random() * 6.28, R.uniform(0.68, 0.85), R.uniform(0.015, 0.04); a = np.maximum(a, ss(z, z * 0.6, np.hypot(X - math.cos(t) * q, Y - math.sin(t) * q)) * 0.8)
    return rgba(flat((12, 11, 12)), a * 0.85)

def drips():
    a = np.zeros((S, S)); col = gaussian_filter(rs.rand(S), 2.5); col = (col - col.min()) / np.ptp(col)
    L = gaussian_filter(rs.rand(S), 6); L = (L - L.min()) / np.ptp(L)
    v = (Y + 1) / 2
    a = ss(0.45, 0.8, col)[None, :] * ss(1.0, 0.0, v / (0.3 + L[None, :] * 0.7)) + ss(0.25, 0.0, v) * 0.6
    a *= ss(0.95, 0.4, abs(X) + nz(12) * 0.1) * ss(0.02, 0.15, v)
    return rgba(flat((30, 26, 20)), a * (0.75 + nz(6, 3, (4, 1)) * 0.2))

def moss():
    r = RAD + nz(24, 3) * 0.2; f = nz(2.5, 2); a = ss(0.8, 0.35, r + f * 0.1)
    return rgba(flat((58, 68, 30), 1 + f * 0.18 + nz(14) * 0.12), a * 0.85)

def scorch():
    ang = np.arctan2(Y, X); rays = gaussian_filter(rs.randn(360), 3, mode='wrap'); rays /= rays.std()
    r = RAD * (1 + 0.15 * rays[((ang + 3.1416) / 6.2832 * 359).astype(int)]) + nz(14) * 0.12
    return rgba(flat((12, 10, 9)), ss(0.9, 0.2, r) * 0.9)

def leaves():
    im = Image.new('RGBA', (S * 2, S * 2), (90, 60, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(160):
        t, q = R.random() * 6.28, abs(R.gauss(0, 0.35)); x, y = P(math.cos(t) * min(q, 0.8), math.sin(t) * min(q, 0.8))
        a = R.random() * 6.28; L = R.uniform(18, 32); W = L * 0.32
        c = R.choice([(130, 80, 35), (105, 65, 30), (150, 110, 45), (85, 62, 38), (115, 55, 30)]); k = R.uniform(0.7, 1.1)
        pts = [(x + math.cos(a) * L * u - math.sin(a) * W * math.sin(u * 3.14) * s, y + math.sin(a) * L * u + math.cos(a) * W * math.sin(u * 3.14) * s) for s in (1, -1) for u in ([i / 8 for i in range(9)] if s > 0 else [1 - i / 8 for i in range(9)])]
        d.polygon(pts, fill=tuple(int(v * k) for v in c) + (255,))
    return fromim(im)

def fromim(im):
    a = np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    return rgba(a[..., :3], a[..., 3])

def manhole():
    ring = ss(0.86, 0.84, RAD); g = (np.sin((X + Y) * 40) * np.sin((X - Y) * 40)) > 0.2
    v = 0.8 + 0.4 * g * (RAD < 0.7) + nz(8) * 0.1 - 0.6 * ss(0.03, 0.0, abs(RAD - 0.74)) - 0.5 * ss(0.8, 0.86, RAD)
    return rgba(flat((70, 66, 62), v), ring)

def grate():
    m = (abs(X) < 0.85) & (abs(Y) < 0.6); inner = (abs(X) < 0.75) & (abs(Y) < 0.5); bars = (np.sin(X * 45) > 0.2)
    v = np.where(inner, np.where(bars, 0.9, 0.08), 1.0) * (1 + nz(8) * 0.15)
    return rgba(flat((75, 74, 72), gaussian_filter(v, 0.7)), gaussian_filter(m.astype(float), 0.7))

def hazard():
    m = ((abs(X) < 0.95) & (abs(Y) < 0.3)).astype(float); st = (((X + Y) * 4) % 1 < 0.5)
    c = np.where(st[..., None], flat((200, 150, 20)), flat((20, 20, 20)))
    wear = 0.35 + 0.65 * ss(-1.8, -0.4, nz(10) + nz(2, 1) * 0.6)
    return rgba(c * (1 + nz(10)[..., None] * 0.1), gaussian_filter(m, 0.7) * wear * 0.9)

def arrow():
    im, d = canvas()
    for o in (-0.45, 0.05, 0.55): d.polygon([P(-0.6, o + 0.2), P(0, o - 0.3), P(0.6, o + 0.2), P(0.6, o + 0.4), P(0, o - 0.1), P(-0.6, o + 0.4)], fill=255)
    return rgba(flat((210, 205, 190)), arr(im) * (0.4 + 0.6 * ss(-1.8, -0.5, nz(8) + nz(2, 1) * 0.6)) * 0.8)

def scuffs():
    im, d = canvas()
    for _ in range(60):
        x, y, a = R.gauss(0, 0.35), R.gauss(0, 0.25), R.gauss(0, 0.4); L = R.uniform(0.1, 0.4); b = R.gauss(0, 0.3); pts = []
        for i in range(8): pts.append(P(x, y)); x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; a += b / 4
        d.line(pts, fill=R.randint(80, 220), width=R.randint(3, 10))
    return rgba(flat((25, 23, 22)), gaussian_filter(arr(im), 1.2) * 0.6)

def tag():
    im, d = canvas(); x = -0.8; ends = []
    while x < 0.6:
        w = R.uniform(0.18, 0.3); h = R.uniform(0.25, 0.45); y = R.uniform(-0.1, 0.1)
        pts = [(-0.0, 1), (0.3, -1), (0.6, 0.6), (1.0, -0.8)] if R.random() < 0.5 else [(1, -1), (0.1, -0.8), (0.8, 0.1), (0.1, 0.9), (1, 0.7)] if R.random() < 0.5 else [(0.2, 1), (0.4, -1), (1, -0.3), (0.3, 0.1), (1, 1)]
        pts = [P(x + u * w + R.gauss(0, 0.03), y + v * h + R.gauss(0, 0.04)) for u, v in pts]
        d.line(pts, fill=255, width=13, joint='curve'); ends += pts; x += w * 0.95
    d.line([P(-0.8, 0.6), P(0, 0.52), P(0.8, 0.58)], fill=255, width=10)
    for _ in range(7):
        px, py = R.choice(ends); d.line([(px, py), (px, py + R.uniform(20, 80))], fill=230, width=4)
    a = arr(im); return rgba(flat((235, 235, 235)), np.maximum(a, gaussian_filter(a, 4) * 0.45) * 0.85)

def poster():
    im = Image.new('RGBA', (S * 2, S * 2), (200, 195, 180, 0)); d = ImageDraw.Draw(im)
    for (x, y, w, h) in [(60, 50, 220, 300), (250, 150, 200, 280), (110, 280, 180, 180)]:
        c = R.choice([(220, 215, 200), (230, 200, 120), (180, 200, 220), (225, 170, 160)])
        d.rectangle([x, y, x + w, y + h], fill=c + (255,)); d.rectangle([x + 15, y + 15, x + w - 15, y + 60], fill=(40, 40, 50, 255))
        d.ellipse([x + w / 2 - 40, y + 75, x + w / 2 + 40, y + 155], fill=(150, 50, 40, 255))
        for i in range(int((h - 180) / 16)): d.rectangle([x + 20, y + 170 + i * 16, x + w - R.randint(20, 80), y + 177 + i * 16], fill=(70, 70, 70, 255))
    a = fromim(im); a[..., 3] *= ss(-2.0, -1.7, nz(10)); a[..., :3] = (a[..., :3] * 0.6 + a[..., :3].mean(2, keepdims=True) * 0.4) * (0.75 + nz(16) * 0.1)[..., None]
    return a

def rune():
    im, d = canvas()
    for r, w in ((0.9, 8), (0.82, 4), (0.55, 6), (0.2, 5)): d.ellipse([P(-r, -r), P(r, r)], outline=255, width=w)
    for k in range(2):
        pts = [P(math.cos(i * 2.094 + k * 1.047) * 0.8, math.sin(i * 2.094 + k * 1.047) * 0.8) for i in range(4)]; d.line(pts, fill=255, width=5)
    for i in range(24):
        a = i / 24 * 6.283; cx, cy = math.cos(a) * 0.68, math.sin(a) * 0.68
        d.line([P(cx + R.uniform(-0.05, 0.05), cy + R.uniform(-0.05, 0.05)) for _ in range(3)], fill=255, width=4)
    return rgba(flat((200, 190, 170)), arr(im) * (0.3 + 0.7 * ss(-1.5, 0.5, nz(10))) * 0.8)

def papers():
    im = Image.new('RGBA', (S * 2, S * 2), (200, 200, 190, 0)); d = ImageDraw.Draw(im)
    for _ in range(9):
        t, q = R.random() * 6.28, R.random() * 0.6; x, y = P(math.cos(t) * q, math.sin(t) * q); a = R.random() * 6.28; w, h = R.uniform(25, 45), R.uniform(30, 55)
        T = lambda u, v: (x + math.cos(a) * u - math.sin(a) * v, y + math.sin(a) * u + math.cos(a) * v)
        k = R.randint(150, 200); d.polygon([T(-w, -h), T(w, -h), T(w, h), T(-w, h)], fill=(k, k - 5, k - 20, 255))
        for i in range(6): d.line([T(-w * 0.7, -h * 0.7 + i * h * 0.25), T(w * R.uniform(0.2, 0.7), -h * 0.7 + i * h * 0.25)], fill=(90, 90, 95, 255), width=3)
    return fromim(im)

cells = [crack(), stain(), oil(), drips(), moss(), scorch(), leaves(), manhole(), grate(), hazard(), arrow(), scuffs(), tag(), poster(), rune(), papers()]
out = np.zeros((S * 4, S * 4, 4))
for i, c in enumerate(cells):
    c = c.copy(); hole = c[..., 3] < 0.05
    if hole.any() and not hole.all():  # bleed colour outward so that mips keep clean edges
        idx = distance_transform_edt(hole, return_distances=False, return_indices=True); c[..., :3] = c[..., :3][idx[0], idx[1]]
    out[i // 4 * S:i // 4 * S + S, i % 4 * S:i % 4 * S + S] = c
Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/decals.webp', quality=80, method=6, exact=True)
