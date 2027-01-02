# What the creatures of the dark are covered in.
#   assets/m/coats.webp  eight tileable surfaces, four across and two down, in the order of COATS in js/gfx/coats.js
#   R, G: lean of the normal along u and v. B: height.
#   python coats.py
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from fetch import OUT, tex, height

N = 512
rng = np.random.default_rng(1990)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)


def fbm(base=4, octaves=5, gain=0.55, stretch=(1, 1)):
    """Tileable fractal noise, zero mean and unit spread. stretch[1] > 1 draws it out along v."""
    acc = np.zeros((N, N)); amp = 1.0
    fy = np.fft.fftfreq(N)[:, None] * N * stretch[1]; fx = np.fft.fftfreq(N)[None, :] * N * stretch[0]; f = np.hypot(fx, fy)
    for o in range(octaves):
        c = base * 2 ** o
        v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-((f - c) / (c * 0.6)) ** 2)))
        acc += v / v.std() * amp; amp *= gain
    return (acc / acc.std()).astype(np.float32)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(a, lo=1, hi=99): l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1).astype(np.float32)
def blur(a, s): return gaussian_filter(a, s, mode='wrap')
def warp(a, dx, dy): return map_coordinates(a, [yy + dy, xx + dx], order=1, mode='grid-wrap').astype(np.float32)
def scan(p): return np.asarray(Image.open(p).convert('L').resize((N, N), Image.LANCZOS), np.float32) / 255
def high(a, s=40): return a - blur(a, s)


def cells(n, dx=0, dy=0, aspect=1.0):
    """Tileable cells: distance to the nearest and second nearest centre, and the cell's number."""
    pts = rng.random((n, 2)) * N
    tree = cKDTree(np.mod(pts * [1, aspect], N * np.array([1, aspect])), boxsize=[N, N * aspect])
    q = np.stack([np.mod(yy + dy, N).ravel(), np.mod(xx + dx, N).ravel() * aspect], 1)
    q = np.minimum(q, [N - 1e-3, N * aspect - 1e-3])
    d, i = tree.query(q, 2)
    return d[:, 0].reshape(N, N).astype(np.float32), d[:, 1].reshape(N, N).astype(np.float32), i[:, 0].reshape(N, N)


def hide():
    # pebbled grain over soft folds and a web of creases
    grain = high(scan(height('leather_red_02')), 6); grain /= grain.std()
    wx, wy = fbm(2, 2) * 16, fbm(2, 2) * 16
    a, b, _ = cells(22, wx, wy, 2.0)
    crease = ss(0, 22, b - a) ** 0.7 * (0.6 + 0.4 * ss(-1, 1, fbm(3, 2)))
    a2, b2, _ = cells(180, wx * 0.6, wy * 0.6, 1.5)
    fine = ss(0, 9, b2 - a2) ** 0.6
    folds = warp(fbm(4, 3, 0.45, (1, 3)), wx, wy)
    return 0.5 * crease + 0.22 * fine + 0.3 * folds + 0.06 * grain


def fur():
    # clumps of coarse hair lying along v, drawn back to front
    S = 2; im = Image.new('L', (N * S, N * S), 20); d = ImageDraw.Draw(im)
    flow = fbm(2, 2)
    clumps = [(rng.uniform(0, N), rng.uniform(0, N), rng.uniform(50, 110), rng.uniform(10, 22), rng.uniform(0.55, 1)) for _ in range(1100)]
    clumps.sort(key=lambda c: -c[1])
    for layer in range(3):
        for cx, cy, L, W, k in clumps[layer::3]:
            ang = 0.35 * flow[int(cy) % N, int(cx) % N] + rng.normal(0, 0.12); bend = rng.normal(0, 0.25)
            ca, sa = math.cos(ang), math.sin(ang)
            for _ in range(18):
                o = rng.normal(0, W * 0.5); l = L * rng.uniform(0.6, 1.1); v = k * rng.uniform(0.7, 1.0) * (0.6 + 0.2 * layer)
                ts = np.linspace(0, 1, 7)
                for ox in (-N, 0, N):
                    for oy in (-N, 0, N):
                        X, Y = cx + ox, cy + oy
                        if X < -150 or X > N + 150 or Y < -150 or Y > N + 60: continue
                        side = o * (1 - ts * 0.85) + bend * l * ts * ts
                        px = (X + side * ca + sa * l * ts) * S; py = (Y - side * sa + ca * l * ts) * S
                        for i in range(6):
                            d.line([px[i], py[i], px[i + 1], py[i + 1]], fill=int(255 * v * (0.35 + 0.65 * math.sin(min(1, ts[i] * 1.1 + 0.1) * 2.6))), width=3)
    a = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    return blur(a, 0.7) + 0.5 * blur(a, 6)


def char():
    # plates of burnt crust split by deep fissures
    wx, wy = fbm(3, 3) * 10 + fbm(16, 2) * 1.5, fbm(3, 3) * 10 + fbm(16, 2) * 1.5
    a, b, i = cells(40, wx, wy)
    lift = rng.uniform(-0.2, 0.2, 40).astype(np.float32)[i]
    e = b - a
    plate = ss(0, 10, e) * (0.75 + lift) + 0.2 * ss(6, 60, e)
    mud = norm(high(scan(height('mud_cracked_dry_03')), 30))
    grit = high(scan(height('burned_ground_01')), 16); grit /= grit.std()
    return plate + 0.25 * mud + 0.07 * grit


def stone():
    h = scan(height('rock_face_03')); c = scan(height('rock_boulder_cracked'))
    return norm(high(h, 80)) * 0.7 + norm(high(c, 60)) * 0.5


def horn():
    # growth rings across the length and fibres along it
    w = fbm(3, 3) * 10
    t = (yy + w) / N * 14
    ring = np.abs(np.sin(t * math.pi)) ** 0.6 * (0.7 + 0.3 * fbm(4, 2))
    fib = fbm(40, 3, 0.6, (1, 10))
    pit = ss(1.6, 2.6, fbm(50, 2))
    return 0.6 * ring + 0.16 * fib - 0.3 * pit


def shroud():
    weave = high(scan(height('rough_linen')), 4); weave /= weave.std()
    wx = fbm(2, 2) * 14
    drape = warp(fbm(8, 3, 0.4, (1, 6)), wx, wx * 0.3)
    return np.tanh(drape) + 0.1 * weave


def slab():
    # cast concrete, spalled and cracked
    c = scan(height('cracked_concrete')); g = scan(height('cracked_concrete_02')); r = scan(height('concrete_wall_006'))
    spall = ss(0.9, 1.1, fbm(4, 5, 0.6))
    return norm(high(c, 50)) * 0.8 + norm(high(g, 30)) * 0.4 + norm(high(r, 30)) * 0.3 - 0.5 * spall


def sinew():
    # cords of dried muscle under taut skin
    wx, wy = fbm(2, 2) * 14, fbm(2, 2) * 14
    a, b, i = cells(40, wx, wy, 4.0)
    cord = ss(0, 60, b - a) ** 0.6
    fib = warp(fbm(50, 2, 0.5, (1, 10)), wx, wy)
    a, b, _ = cells(14, wx * 1.5, wy * 1.5)
    vein = (1 - ss(0, 6, b - a)) * ss(-0.2, 0.8, fbm(3, 2))
    return cord + 0.07 * fib + 0.2 * blur(vein, 1.5)


COATS = [(hide, 0.16), (fur, 0.17), (char, 0.2), (stone, 0.2), (horn, 0.13), (shroud, 0.14), (slab, 0.17), (sinew, 0.16)]


def pack(fn, spread):
    h = norm(fn())
    s = blur(h, 0.8)
    gx = (np.roll(s, -1, 1) - np.roll(s, 1, 1)) * 0.5; gy = (np.roll(s, -1, 0) - np.roll(s, 1, 0)) * 0.5
    k = spread / max(np.sqrt((gx.var() + gy.var()) / 2), 1e-6)
    nx, ny = -gx * k, -gy * k
    l = np.sqrt(nx * nx + ny * ny + 1)
    return np.dstack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, h])


if __name__ == '__main__':
    tiles = [pack(f, s) for f, s in COATS]
    sheet = np.concatenate([np.concatenate(tiles[:4], 1), np.concatenate(tiles[4:], 1)], 0)
    Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/m/coats.webp', quality=84, method=6)
