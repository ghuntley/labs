"""Builds the weathering decal atlas: `marks.webp` (colour and coverage), `marks_n.webp` and `marks_o.webp`.
A 4 x 4 grid of cells; `CELLS` in detail.py names them in the same order.
  python3 marks.py
"""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/betrayal/tex'))
N = 256
yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) + 0.5) / N
rr = np.hypot(xx - 0.5, yy - 0.5) * 2
# Every cell fades out before its border so neighbours never bleed.
EDGE = np.clip((1 - np.maximum(abs(xx - 0.5), abs(yy - 0.5)) * 2) * 12, 0, 1)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def C(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def noise(f, seed, oct=5, fy=None):
    r = np.random.default_rng(seed); out = np.zeros((N, N), np.float32); amp = 1
    for o in range(oct):
        kx, ky = min(N, int(f * 2 ** o)), min(N, int((fy or f) * 2 ** o))
        g = r.random((ky + 1, kx + 1)).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g, 'F').resize((N, N), Image.BICUBIC)); amp *= 0.5
    return (out - out.min()) / (out.max() - out.min())
def blur(a, s):
    fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.rfftfreq(N)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * s) ** 2 * (fx * fx + fy * fy)), s=(N, N)).astype(np.float32)
def canvas(): im = Image.new('L', (N, N), 0); return im, ImageDraw.Draw(im)
def A(im, b=0): return np.asarray(im.filter(ImageFilter.GaussianBlur(b)) if b else im).astype(np.float32) / 255
def solid(c, var=None, k=0.3):
    a = np.ones((N, N, 3), np.float32) * C(c)
    return a * (1 - k / 2 + k * var[..., None]) if var is not None else a
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]


def crack(seed, an0, n=2, w=3):
    """A wandering split through the middle of the cell with a few short branches."""
    R = random.Random(seed); im, d = canvas()
    def walk(x, y, an, L, w, depth):
        base = an
        for i in range(L):
            an += R.uniform(-0.45, 0.45) + (base - an) * 0.25; x2, y2 = x + math.cos(an) * 5, y + math.sin(an) * 5
            d.line([(x, y), (x2, y2)], fill=255, width=max(1, round(w * (1 - i / L) + 0.3))); x, y = x2, y2
            if depth < 2 and R.random() < 0.07: walk(x, y, an + R.choice((-1, 1)) * R.uniform(0.5, 1.0), L // 3, max(1, w - 1), depth + 1)
    for k in range(n): walk(N / 2, N / 2, an0 + k * math.tau / n + R.uniform(-0.3, 0.3), 24, w, 0)
    return A(im, 0.6)


def drips(seed, n=26, top=0.06):
    R = random.Random(seed); im, d = canvas()
    for i in range(n):
        x = R.gauss(N / 2, N / 6); L = R.uniform(0.2, 0.85) * N; w = R.uniform(1.5, 6); y0 = top * N + R.uniform(0, 12)
        for j in range(12):
            t0, t1 = j / 12, (j + 1) / 12
            d.line([(x + math.sin(j + i) * 0.8, y0 + L * t0), (x + math.sin(j + 1 + i) * 0.8, y0 + L * t1)], fill=int(255 * (1 - t0) ** 1.2), width=max(1, int(w * (1 - t0 * 0.6))))
    return A(im, 1.2)


cells = []
def cell(col, alpha, rough=0.85, h=None, ao=None, k=3.0):
    h = np.zeros((N, N), np.float32) if h is None else h
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    f = lambda c: np.broadcast_to(np.asarray(c, np.float32), (N, N))
    cells.append((np.dstack([np.clip(col, 0, 1), np.clip(alpha, 0, 1) * EDGE]), n * 0.5 + 0.5, np.dstack([f(1.0 if ao is None else ao), f(rough), f(0.0)])))


n1, n2, n3, n4 = noise(4, 1), noise(8, 2), noise(16, 3), noise(32, 4, 3)
blob = lambda s, r=0.75, soft=0.25: ss(r, r - soft, rr + (noise(4, s) - 0.5) * 0.7)

# 0 crack
c = crack(11, 1.3, 2, 3); cell(solid('#1c1814', n3), np.maximum(c * 0.85, blur(c, 5) * 0.8), 0.95, -blur(c, 1), 1 - 0.5 * c, 5)
# 1 crack2: a long split with branches
c = crack(12, 0.3, 3, 3); c = np.maximum(c, crack(17, 2.0, 2, 2) * 0.7); cell(solid('#201a14', n3), np.maximum(c * 0.85, blur(c, 6) * 1.0), 0.95, -blur(c, 1), 1 - 0.5 * c, 5)
# 2 stain: water mark with tide lines
m = rr + (noise(3, 20) - 0.5) * 0.9; tide = ss(0.06, 0, abs(m - 0.62)) + 0.6 * ss(0.05, 0, abs(m - 0.4))
cell(solid('#4a3a24', n2), ss(0.66, 0.5, m) * (0.15 + 0.25 * n2) + tide * 0.28, 0.8)
# 3 leak: streaks running down from the top
s = drips(30, 40); top = ss(0.45, 0.05, yy) * ss(0.5, 0.2, abs(xx - 0.5) + (n2 - 0.5) * 0.2)
cell(solid('#2e261c', n2), np.clip(s * 0.7 + top * 0.55 * (0.5 + n2), 0, 0.85), 0.6 - 0.3 * s)
# 4 rust run
s = drips(40, 30); cell(mix(solid('#6a3414', n3), solid('#3a1c0c'), n2), np.clip(s * 0.85 + ss(0.3, 0.05, yy) * ss(0.4, 0.1, abs(xx - 0.5)) * 0.6, 0, 0.9), 0.9)
# 5 damp rising from the floor
m = (1 - yy) * 1.3 + (noise(5, 50) - 0.5) * 0.8; side = ss(0.5, 0.15, abs(xx - 0.5) + (n2 - 0.5) * 0.2)
cell(solid('#1e1c14', n3), (ss(0.75, 0.3, m) * 0.6 + ss(0.05, 0, abs(m - 0.72)) * 0.25) * side * (0.7 + 0.5 * n3), 0.55)
# 6 soot
m = blob(60, 0.85, 0.7); cell(solid('#0e0c0a', n3), m * (0.55 + 0.45 * n2) * 0.85, 0.95)
# 7 oil
m = blob(70, 0.7, 0.2); m = blob(70, 0.7, 0.35); cell(solid('#0c0c0c', n2), np.clip(m * (0.45 + 0.35 * n2) + blob(71, 0.9, 0.5) * 0.25, 0, 0.8), 0.18 + 0.3 * n2)
# 8 peel: paint flaked off to bare plaster
m = blob(80, 0.7, 0.02) * ss(0.35, 0.4, n2 + 0.25 * (1 - rr)); lip = np.clip(blur(m, 2) - m, 0, 1)
cell(mix(solid('#7a7264', n3, 0.4), solid('#3a342a'), np.clip(lip * 3, 0, 1)), np.maximum(m * 0.85, np.clip(lip * 2.5, 0, 0.7)), 0.92, -blur(m, 1.2) + n3 * 0.2 * m, 1 - 0.4 * np.clip(m - blur(m, 3), 0, 1) * 2, 4)
# 9 scuff
im, d = canvas(); R = random.Random(90)
for i in range(60):
    x, y, l, an = R.gauss(128, 45), R.gauss(128, 30), R.uniform(10, 60), R.gauss(0, 0.25); d.line([(x, y), (x + math.cos(an) * l, y + math.sin(an) * l)], fill=R.randrange(80, 255), width=R.randrange(1, 4))
s = A(im, 0.8); cell(solid('#1e1a16', n3), s * 0.6 + blob(91, 0.8, 0.6) * 0.15 * n2, 0.7, -s * 0.4)
# 10 dust and grit
m = blob(100, 0.85, 0.6); g = ss(0.62, 0.7, n4); cell(mix(solid('#8a8070', n3), solid('#4a443a'), g), m * (0.3 + 0.3 * n2 + 0.4 * g), 0.95, g * m)
# 11 moss and mould
m = blob(110, 0.8, 0.4) * ss(0.35, 0.6, n3); cell(mix(solid('#2a3418', n4, 0.6), solid('#4a5424'), n2), m * 0.85, 0.9, n4 * m)
# 12 flyers: pasted bills, torn
im = Image.new('RGB', (N, N), (150, 140, 120)); mk, md = canvas(); d = ImageDraw.Draw(im); R = random.Random(120)
for i in range(5):
    x, y, w, h = R.randrange(20, 130), R.randrange(20, 110), R.randrange(70, 110), R.randrange(90, 130)
    bg = R.choice([(190, 180, 150), (170, 150, 90), (150, 160, 165), (180, 120, 100), (200, 196, 180)]); fg = R.choice([(40, 30, 30), (120, 30, 20), (30, 50, 90)])
    d.rectangle([x, y, x + w, y + h], fill=bg); md.rectangle([x, y, x + w, y + h], fill=255)
    d.rectangle([x + 8, y + 8, x + w - 8, y + 26], fill=fg); d.ellipse([x + w / 2 - 16, y + 34, x + w / 2 + 16, y + 66], fill=fg)
    for j in range(74, h - 8, 8): d.line([(x + 10, y + j), (x + w - R.randrange(10, 40), y + j)], fill=fg, width=2)
m = A(mk) * ss(0.4, 0.43, n2 + 0.1 * n4); col = np.asarray(im).astype(np.float32) / 255; l = col.mean(-1, keepdims=True); col = (l + (col - l) * 0.5) * (0.5 + 0.4 * n1[..., None]) * (0.85 + 0.2 * n4[..., None])
cell(col, m, 0.8, blur(m, 1) + n3 * 0.5 * m, k=2)
# 13 gum and spots
im, d = canvas(); R = random.Random(130)
for i in range(70):
    a, q = R.uniform(0, 6.3), abs(R.gauss(0, 50)); x, y, r = 128 + math.cos(a) * q, 128 + math.sin(a) * q, R.uniform(1.5, 5); d.ellipse([x - r, y - r, x + r, y + r * 0.8], fill=R.randrange(120, 255))
s = A(im, 0.7); cell(solid('#1a1816', n3), s * 0.8, 0.6, s)
# 14 tyre marks
t = (ss(0.09, 0.06, abs(xx - 0.3 - 0.05 * np.sin(yy * 3))) + ss(0.09, 0.06, abs(xx - 0.7 - 0.05 * np.sin(yy * 3)))) * ss(0, 0.3, yy) * ss(1, 0.7, yy)
cell(solid('#101010'), t * (0.35 + 0.4 * noise(40, 140, 3, 3)) * (0.7 + 0.3 * np.sin(xx * 160)), 0.6)
# 15 spall: chipped render showing brick
m = blob(150, 0.65, 0.02); row = (yy * 14).astype(int); bx = (xx * 6 + (row % 2) * 0.5) % 1; by = (yy * 14) % 1
mort = ((bx < 0.06) | (by < 0.14)).astype(np.float32); lip = np.clip(blur(m, 3) - m, 0, 1)
br = mix(solid('#5a4034', noise(12, 151, 3), 0.6), solid('#6a645a', n4), mort); br = mix(br, solid('#7a7264', n3), ss(0.5, 0.7, n3) * 0.7)
cell(mix(br, solid('#2a2620'), np.clip(lip * 3, 0, 1)), np.maximum(m, np.clip(lip * 2.5, 0, 0.85)), 0.9, -blur(m, 1.5) * 1.5 - mort * 0.4 * m, 1 - 0.5 * np.clip(m - blur(m, 4), 0, 1) * 2, 4)

grid = lambda i, ch: np.vstack([np.hstack([cells[r * 4 + c][i] for c in range(4)]) for r in range(4)])
u8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
u8(grid(0, 4)).save(f'{OUT}/marks.webp', quality=80, alpha_quality=80, method=6, exact=True)
u8(grid(1, 3)).save(f'{OUT}/marks_n.webp', quality=75, method=6)
u8(grid(2, 3)).resize((512, 512), Image.BILINEAR).save(f'{OUT}/marks_o.webp', quality=75, method=6)
print('marks', sum(os.path.getsize(f'{OUT}/marks{s}.webp') for s in ('', '_n', '_o')) // 1024, 'KiB')
