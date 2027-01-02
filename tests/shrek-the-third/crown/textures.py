"""Tileable detail textures for the crown sets' vertex-coloured materials.
python3 tests/shrek-the-third/crown/textures.py
Writes assets/crown/tex/<name>.webp (neutral albedo) and <name>_n.webp (tangent-space normal)."""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '../../../games/shrek-the-third/assets/crown/tex')
os.makedirs(OUT, exist_ok=True)
N = 512
rng = np.random.default_rng(7)
Y, X = np.mgrid[0:N, 0:N] / N


def noise(fx, fy=None, octaves=4, seed=0):
    """Tileable fractal value noise in 0..1."""
    fy = fy or fx
    r = np.random.default_rng(seed)
    out = np.zeros((N, N)); amp = 1; tot = 0
    for o in range(octaves):
        gx, gy = int(fx * 2 ** o), int(fy * 2 ** o)
        g = r.random((gy, gx))
        u, v = X * gx, Y * gy
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        i1, j1 = (i + 1) % gx, (j + 1) % gy
        i, j = i % gx, j % gy
        out += amp * ((g[j, i] * (1 - a) + g[j, i1] * a) * (1 - b) + (g[j1, i] * (1 - a) + g[j1, i1] * a) * b)
        tot += amp; amp *= 0.5
    return out / tot


def cells(n, seed=0, jitter=1.0):
    """Tileable Voronoi: (f1, f2, id)."""
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1) + 0.5 + (r.random((n, n, 2)) - 0.5) * jitter) / n
    ci, cj = np.floor(X * n).astype(int), np.floor(Y * n).astype(int)
    f1 = np.full((N, N), 9.0); f2 = f1.copy(); idn = np.zeros((N, N))
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a, b = (ci + di) % n, (cj + dj) % n
            px = pts[b, a, 0] + (ci + di - a) / n; py = pts[b, a, 1] + (cj + dj - b) / n
            d = np.hypot(X - px, Y - py)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d)); idn = np.where(closer, (b * n + a) / (n * n), idn); f1 = np.where(closer, d, f1)
    return f1 * n, f2 * n, idn


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def save(name, alb, h, strength=4.0):
    h = (h - h.min()) / (h.max() - h.min() + 1e-9)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nx, ny, nz = -dx, dy, np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, nz / l * 0.5 + 0.5], -1)
    Image.fromarray((np.clip(nrm, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}_n.webp', quality=88)
    if alb.ndim == 2: alb = np.stack([alb] * 3, -1)
    Image.fromarray((np.clip(alb, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=85)


# plaster / painted surfaces: soft mottling, fine pits
m = noise(4, octaves=5, seed=1); f = noise(64, octaves=2, seed=2)
c1, _, cid = cells(24, 3)
pits = (1 - ss(0.0, 0.18, c1)) * (np.sin(cid * 900) > 0.6)
save('plaster', 0.80 + 0.2 * m + 0.06 * (f - 0.5) - pits * 0.15, m * 0.6 + f * 0.3 - pits * 0.5, 3)

# wood grain running along V
w = noise(3, 2, 3, 4)
grain = np.sin((X * 22 + w * 3.0) * 2 * np.pi) * 0.5 + 0.5
streak = noise(48, 3, 3, 5)
boards = np.floor(X * 4); seam = ss(0.0, 0.012, np.minimum((X * 4) % 1, 1 - (X * 4) % 1))
tone = 0.9 + 0.1 * np.sin(boards * 12.9)
save('wood', (0.72 + 0.14 * grain + 0.22 * (streak - 0.3)) * tone * (0.55 + 0.45 * seam), grain * 0.25 + streak * 0.5 + seam * 0.6, 3)

# cloth weave
k = 64
wx = np.sin(X * k * 2 * np.pi); wy = np.sin(Y * k * 2 * np.pi)
chk = (np.floor(X * k) + np.floor(Y * k)) % 2
weave = np.where(chk > 0, np.abs(wx), np.abs(wy))
mm = noise(6, octaves=3, seed=6)
save('cloth', 0.86 + 0.06 * weave + 0.12 * (mm - 0.5), weave * 0.5 + mm * 0.5, 0.8)

# hammered metal with scratches
c1, c2, cid = cells(10, 7)
scr = noise(128, 4, 2, 8)
mm = noise(5, octaves=4, seed=9)
save('metal', 0.78 + 0.22 * mm + 0.1 * (scr - 0.5), c1 * 0.6 + mm * 0.5 + scr * 0.1, 2.5)

# ashlar stone blocks
rows = 6
ry = np.floor(Y * rows); off = (ry % 2) * 0.5 + np.sin(ry * 3.3) * 0.2
bx = (X * 3 + off) % 3; bi = np.floor(bx)
fu, fv = bx % 1, (Y * rows) % 1
edge = np.minimum(np.minimum(fu, 1 - fu) * 2, np.minimum(fv, 1 - fv))
mm = noise(8, octaves=5, seed=10)
blk = ss(0.02, 0.12, edge + (mm - 0.5) * 0.06)
tone = 0.86 + 0.14 * np.sin(ry * 7.1 + bi * 3.7)
save('stone', (0.5 + 0.5 * blk) * tone * (0.82 + 0.25 * mm), blk * 0.8 + mm * 0.3, 5)

# foliage clumps
c1, c2, cid = cells(14, 11)
c3, _, cid2 = cells(28, 12)
leaf = np.clip(1 - c1, 0, 1) * 0.6 + np.clip(1 - c3, 0, 1) * 0.5
mm = noise(6, octaves=3, seed=13)
save('leaf', 0.55 + 0.5 * leaf + 0.15 * (np.sin(cid * 400)) * 0.5 + 0.1 * (mm - 0.5), leaf + mm * 0.2, 6)

# rough rock: warped strata and fractures
w1 = noise(3, octaves=4, seed=14); mm = noise(5, octaves=6, seed=15)
strata = np.sin((Y * 7 + w1 * 1.6) * 2 * np.pi) * 0.5 + 0.5
ridge = 1 - np.abs(noise(4, 6, 5, 21) * 2 - 1)
c1, c2, cid = cells(5, 22)
crack = ss(0.0, 0.08, c2 - c1 + (mm - 0.5) * 0.5)
hh = mm * 0.6 + strata * 0.25 + ridge ** 3 * 0.3 + crack * 0.2
save('rock', (0.62 + 0.5 * (hh - 0.4)) * (0.8 + 0.2 * crack), hh, 7)

# damask wallpaper motif
u = (X * 4) % 1 - 0.5; v = (Y * 4) % 1 - 0.5
u2 = (X * 4 + 0.5) % 1 - 0.5; v2 = (Y * 4 + 0.5) % 1 - 0.5
def motif(u, v):
    r = np.hypot(u * 1.3, v); a = np.arctan2(v, u)
    petal = 0.2 + 0.08 * np.cos(a * 6) + 0.04 * np.cos(a * 12)
    outer = ss(petal, petal - 0.02, r) - ss(petal - 0.05, petal - 0.07, r) * 0.7
    return np.clip(outer + ss(0.07, 0.05, r), 0, 1)
lat = ss(0.03, 0.01, np.abs(np.abs(u) + np.abs(v) - 0.5))
d = np.clip(motif(u, v) + motif(u2 * 1.8, v2 * 1.8) * 0.8 + lat * 0.5, 0, 1)
mm = noise(8, octaves=3, seed=16)
save('damask', 0.78 + 0.22 * d + 0.05 * (mm - 0.5), d * 0.8 + mm * 0.2, 1.5)

# roof shingles
rows = 8
ry = np.floor(Y * rows); bx = X * 6 + (ry % 2) * 0.5; bi = np.floor(bx) % 6
fu, fv = bx % 1, (Y * rows) % 1
prof = fv  # image y down: thicker at the bottom of each shingle
gap = ss(0.0, 0.06, np.minimum(fu, 1 - fu))
mm = noise(10, octaves=4, seed=17)
tone = 0.8 + 0.2 * np.sin(ry * 5.3 + bi * 2.1)
save('shingle', (0.55 + 0.45 * prof) * tone * (0.6 + 0.4 * gap) * (0.9 + 0.2 * mm), prof * gap + mm * 0.15, 5)
print('ok')
