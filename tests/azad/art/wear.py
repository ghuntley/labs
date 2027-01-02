"""Generates the shared wear, pattern and decal textures.
  python3 wear.py
wear.webp stacks four tileable 512 px layers:
  0  broad mottle, smudges, scratches
  1  rain streaks, chips, hairline cracks
  2  cell edge distance, cell id, distance to cell centre
  3  finer cell edge distance, cell id, billowing noise
decals.webp is a 4x4 atlas of stains, cracks, scorch, moss, leaves, inlays and markings."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pack import OUT

N = 512
rng = np.random.default_rng(11)
y, x = np.mgrid[0:N, 0:N] / N
F = np.fft.fftfreq(N) * N; KX, KY = np.meshgrid(F, F)


def noise(f, fx=None):
    k = np.hypot(KX / (fx or f), KY / f)
    n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-k ** 2)).real
    return (n - n.mean()) / n.std()


def fbm(f, o=5, g=0.55, fx=None):
    s = sum(noise(f * 2 ** i, fx and fx * 2 ** i) * g ** i for i in range(o))
    return (s - s.mean()) / s.std()


def unit(a, lo=1, hi=99):
    a0, a1 = np.percentile(a, [lo, hi]); return np.clip((a - a0) / (a1 - a0), 0, 1)


def cells(n, jit=0.8):
    """Tileable Voronoi on an n x n grid: edge distance, id, centre distance (in cell units)."""
    J = 0.5 + (rng.random((n, n, 2)) - 0.5) * jit; ids = rng.random((n, n))
    px, py = x * n, y * n; ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    def near(i, j):
        a, b = (ix + i) % n, (iy + j) % n
        return ix + i + J[b, a, 0] - px, iy + j + J[b, a, 1] - py, ids[b, a]
    best = np.full((N, N), 9.); bx = by = np.zeros((N, N)); bid = np.zeros((N, N))
    offs = [(i, j) for i in range(-1, 2) for j in range(-1, 2)]
    for i, j in offs:
        dx, dy, k = near(i, j); d = np.hypot(dx, dy); m = d < best
        best = np.where(m, d, best); bx = np.where(m, dx, bx); by = np.where(m, dy, by); bid = np.where(m, k, bid)
    edge = np.full((N, N), 9.)
    for i in range(-2, 3):
        for j in range(-2, 3):
            dx, dy, _ = near(i, j); ex, ey = dx - bx, dy - by; l = np.hypot(ex, ey)
            e = ((bx + dx) / 2 * ex + (by + dy) / 2 * ey) / np.maximum(l, 1e-6)
            edge = np.where(l > 1e-4, np.minimum(edge, e), edge)
    return edge, bid, best


def strokes(count, length, width, wobble=0.0, blur=0.6, branch=False):
    im = Image.new('L', (N * 3, N * 3)); d = ImageDraw.Draw(im)
    def run(px, py, a, L, w, v, depth=0):
        pts = [(px, py)]
        for _ in range(int(L / 6)):
            a += rng.normal(0, wobble); px += math.cos(a) * 6; py += math.sin(a) * 6; pts.append((px, py))
            if branch and depth < 2 and rng.random() < 0.06: run(px, py, a + rng.choice([-1, 1]) * 0.8, L * 0.4, max(1, w - 1), v, depth + 1)
        for ox in (0, N, 2 * N):
            for oy in (0, N, 2 * N): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=w)
    for _ in range(count): run(rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0, 6.28), rng.uniform(*length), width, int(rng.uniform(90, 255)))
    return np.asarray(im.crop((N, N, 2 * N, 2 * N)).filter(ImageFilter.GaussianBlur(blur)), float) / 255


def wear():
    e1, i1, c1 = cells(8); e2, i2, _ = cells(16, 0.9)
    scr = np.maximum(strokes(70, (30, 160), 1, 0.03), strokes(25, (60, 200), 2, 0.12, 1.0) * 0.6)
    chips = unit(fbm(24, 3) + noise(70) * 0.4)
    L = [(unit(fbm(3)), unit(fbm(9, 4) * 0.8 + noise(40, 6) * 0.3), scr),
         (unit(fbm(2, 4, fx=22) + noise(1.5) * 0.6), chips, strokes(9, (150, 380), 2, 0.35, 0.8, True)),
         (np.clip(e1 * 2, 0, 1), i1, np.clip(c1, 0, 1)),
         (np.clip(e2 * 2, 0, 1), i2, unit(np.abs(fbm(5, 4))))]
    a = np.vstack([np.dstack(l) for l in L])
    Image.fromarray((a * 255).round().astype(np.uint8)).save(f'{OUT}/wear.webp', quality=92)


# ------------------------------------------------------------ decals
M = 256
dy, dx = (np.mgrid[0:M, 0:M] + 0.5) / M * 2 - 1
R = np.hypot(dx, dy); A = np.arctan2(dy, dx)
def cut(a, i=0): return np.roll(a, i * 97, (0, 1))[::2, ::2] if i % 2 else np.roll(a, i * 61, 0)[:M, :M]
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgba(col, alpha):
    col = np.broadcast_to(np.asarray(col, float), (M, M, 3)); return np.dstack([col, np.clip(alpha, 0, 1) * ss(1.0, 0.9, np.maximum(abs(dx), abs(dy)))])
def canvas():
    im = Image.new('L', (M * 2, M * 2)); return im, ImageDraw.Draw(im)
def done(im, blur=0):
    im = im.resize((M, M), Image.LANCZOS)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im, float) / 255


def decals():
    n1, n2, n3 = fbm(5, 3, 0.4), fbm(10, 3, 0.45), fbm(40, 3)
    out = []
    # 0 grime stain
    out.append(rgba((0.10, 0.08, 0.06), ss(0.95, 0.1, R + cut(n1) * 0.2) * (0.5 + 0.1 * cut(n3) + 0.1 * cut(n2)) ))
    # 1 water stain with tide rings
    r = R + cut(n1, 1) * 0.12
    out.append(rgba((0.22, 0.16, 0.10), ss(0.85, 0.75, r) * 0.25 + np.exp(-((r - 0.78) / 0.03) ** 2) * 0.45 + np.exp(-((r - 0.5) / 0.04) ** 2) * 0.2))
    # 2, 3 cracks
    for seed in (0, 1):
        im, d = canvas()
        def run(px, py, a, L, w, depth=0):
            for _ in range(int(L / 10)):
                a += rng.normal(0, 0.4); qx, qy = px + math.cos(a) * 10, py + math.sin(a) * 10
                d.line([(px, py), (qx, qy)], fill=255, width=max(1, int(w))); px, py = qx, qy; w *= 0.96
                if depth < 3 and rng.random() < 0.12: run(px, py, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.1), L * 0.5, w * 0.8, depth + 1)
        if seed: run(40, 200, 0.3, 440, 7)
        else:
            for k in range(6): run(256, 256, k * 1.05 + rng.uniform(0, .5), 230, 7)
        c = done(im); out.append(rgba((0.05, 0.04, 0.035), np.maximum(c * 0.9, done(im, 5) * 0.5)))
    # 4 scorch
    rays = np.interp(A, np.linspace(-3.2, 3.2, 40), rng.random(40))
    out.append(rgba((0.03, 0.025, 0.02), ss(1.0, 0.2, R + cut(n1, 2) * 0.12 - (rays - 0.5) * 0.25) * 0.9))
    # 5 moss
    m = ss(0.9, 0.3, R + cut(n1, 3) * 0.2) * ss(-1.2, 0.8, cut(n3, 1) * 0.6 + cut(n2) * 0.8 + 0.5)
    out.append(rgba(np.dstack([0.16 + 0.05 * cut(n3), 0.24 + 0.06 * cut(n2, 1), 0.07 + 0 * R]), m * 0.9))
    # 6 drip streaks
    st = unit(cut(fbm(2, 4, fx=30)))
    out.append(rgba((0.12, 0.10, 0.08), ss(0.45, 0.9, st) * ss(1, -0.8, dy + cut(n1, 2) * 0.3) * ss(1, 0.6, abs(dx)) * 0.7))
    # 7 fallen leaves
    im = Image.new('RGBA', (M * 2, M * 2)); d = ImageDraw.Draw(im)
    for _ in range(60):
        a, rr = rng.uniform(0, 6.28), abs(rng.normal(0, 90)); cx, cy = 256 + math.cos(a) * rr, 256 + math.sin(a) * rr
        t, L = rng.uniform(0, 6.28), rng.uniform(12, 24); col = [(150, 90, 30), (170, 130, 40), (110, 60, 25), (120, 110, 40)][rng.integers(4)]
        pts = [(cx + math.cos(t) * L * u - math.sin(t) * L * 0.45 * v, cy + math.sin(t) * L * u + math.cos(t) * L * 0.45 * v) for u, v in ((-1, 0), (-.4, 1), (.4, .8), (1, 0), (.4, -.8), (-.4, -1))]
        d.polygon(pts, fill=col + (255,)); d.line([pts[0], pts[3]], fill=(70, 45, 20, 255), width=2)
    out.append(np.asarray(im.resize((M, M), Image.LANCZOS), float) / 255)
    # 8 inlaid rosette
    im, d = canvas(); C = 256
    for rr, w in ((240, 10), (215, 4), (120, 6), (60, 5)): d.ellipse([C - rr, C - rr, C + rr, C + rr], outline=255, width=w)
    for k in range(12):
        a = k * math.pi / 6; P = lambda r, o=0: (C + math.cos(a + o) * r, C + math.sin(a + o) * r)
        d.polygon([P(60), P(150, 0.2), P(212), P(150, -0.2)], outline=255, width=4)
        if k % 2: d.polygon([P(125), P(150, 0.12), P(190), P(150, -0.12)], fill=255)
    worn = ss(-1.6, -0.4, cut(n2, 3) + cut(n3) * 0.5)
    out.append(rgba((0.62, 0.46, 0.22), done(im) * worn * 0.85))
    # 9 hex sigil
    im, d = canvas()
    H = lambda r, o=0, cx=256, cy=256: [(cx + math.cos(o + k * math.pi / 3) * r, cy + math.sin(o + k * math.pi / 3) * r) for k in range(7)]
    d.line(H(235), fill=255, width=10); d.line(H(205), fill=255, width=4)
    for k in range(6): d.line(H(55, 0, 256 + math.cos(k * math.pi / 3 + math.pi / 6) * 100, 256 + math.sin(k * math.pi / 3 + math.pi / 6) * 100), fill=255, width=5)
    d.polygon(H(50), fill=255)
    out.append(rgba((0.75, 0.70, 0.60), done(im) * worn * 0.8))
    # 10 hazard chevrons
    ch = (np.mod((dx + abs(dy) * 0.8) * 3, 1) < 0.5) & (abs(dy) < 0.35)
    out.append(rgba((0.75, 0.55, 0.12), ch * ss(-1.2, 0.2, cut(n2, 1) + cut(n3, 2) * 0.6) * 0.8))
    # 11 floor grate
    g = ((np.mod(dx * 8, 1) < 0.55) & (abs(dx) < 0.8) & (abs(dy) < 0.5)).astype(float); fr = ((abs(dx) < 0.9) & (abs(dy) < 0.6)).astype(float)
    out.append(rgba(np.where(g[..., None] > 0, 0.02, 0.25) + 0 * R[..., None] * np.ones(3), fr * 0.95))
    # 12 scuffs and footprints
    im, d = canvas()
    for k in range(7):
        cx, cy = 256 + (28 if k % 2 else -28) + rng.normal(0, 6), 60 + k * 62
        d.ellipse([cx - 14, cy - 26, cx + 14, cy + 10], fill=200); d.ellipse([cx - 11, cy + 14, cx + 11, cy + 34], fill=170)
    out.append(rgba((0.12, 0.10, 0.08), done(im, 2.5) * ss(-1, 1, cut(n3, 3)) * 0.5))
    # 13 ash drift
    out.append(rgba(np.dstack([0.42 + 0.08 * cut(n3)] * 3), ss(0.95, 0.2, R + cut(n1, 4) * 0.2) * (0.6 + 0.12 * cut(n3, 1))))
    # 14 puddle
    out.append(rgba((0.04, 0.05, 0.06), ss(0.72, 0.64, R + cut(n1, 5) * 0.13) * 0.7))
    # 15 spalled plaster
    s = ss(0.75, 0.68, R + cut(n1, 4) * 0.15 + cut(n2, 4) * 0.06); rim = s - ss(0.66, 0.58, R + cut(n1, 4) * 0.15 + cut(n2, 4) * 0.06)
    out.append(rgba(np.dstack([0.36 + 0.06 * cut(n3, 2) - rim * 0.2, 0.33 + 0.06 * cut(n3, 2) - rim * 0.2, 0.29 + 0.05 * cut(n3, 2) - rim * 0.18]), s * 0.85))
    sheet = np.vstack([np.hstack(out[i * 4:i * 4 + 4]) for i in range(4)])
    Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/decals.webp', quality=85, exact=True)


if __name__ == '__main__':
    wear(); decals()
