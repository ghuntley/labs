# Bakes the tileable PBR material sheets for Trickle Down.
# python3 tests/bunker-crawl/art/textures.py   (needs numpy, scipy, pillow)
# Output: assets/albedo.webp (RGB) and assets/surface.webp (R,G = normal xy, B = roughness),
# 16 layers of 512 px in a 4x4 sheet. Layer order must match MAT in js/mesh.js.
import numpy as np, os, sys
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

N = 512
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../../games/bunker-crawl/assets')
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N


def noise(f, f2=None, seed=None):
    """Tileable band-limited noise in roughly -1..1. f = cycles per tile."""
    r = np.random.default_rng(seed) if seed is not None else rng
    w = r.standard_normal((N, N))
    F = np.fft.fft2(w)
    ky = np.fft.fftfreq(N)[:, None] * N
    kx = np.fft.fftfreq(N)[None, :] * N
    fy = f2 or f
    k = np.sqrt((kx / f) ** 2 + (ky / fy) ** 2)
    F *= np.exp(-k ** 2 * 2)
    o = np.real(np.fft.ifft2(F))
    return (o / (o.std() + 1e-9)).astype(np.float32)


def fbm(f=4, oct=5, g=0.5, aniso=1.0):
    o = np.zeros((N, N), np.float32); a = 1; t = 0
    for i in range(oct):
        ff = f * 2 ** i
        if ff > N / 2: break
        o += a * noise(ff, ff * aniso); t += a * a; a *= g
    return o / np.sqrt(t)


def cells(n, seed=0, jitter=1.0):
    r = np.random.default_rng(seed)
    p = r.random((n, 2))
    t = cKDTree(np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]))
    q = np.stack([xx.ravel(), yy.ravel()], 1)
    d, i = t.query(q, 2)
    return d[:, 0].reshape(N, N).astype(np.float32), (d[:, 1] - d[:, 0]).reshape(N, N).astype(np.float32), (i[:, 0] % n).reshape(N, N)


def warp(img, dx, dy):
    return ndi.map_coordinates(img, [(yy + dy) * N % N, (xx + dx) * N % N], order=1, mode='grid-wrap')


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def col(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) == 2 else t
    return a * (1 - t) + b * t


def fill(h): return np.ones((N, N, 3), np.float32) * col(h)


def blur(a, s): return ndi.gaussian_filter(a, s, mode='wrap')


def cracks(n=7, seed=1, width=0.004, amt=0.06):
    _, e, _ = cells(n, seed)
    e = warp(e, fbm(6, 4) * amt * 0.5, fbm(6, 4) * amt * 0.5)
    e = warp(e, fbm(30, 2) * 0.004, fbm(30, 2) * 0.004)
    return (1 - ss(0, width, e)) * ss(-0.2, 0.8, fbm(3, 2))


def speckle(n, rmin, rmax, seed=0):
    r = np.random.default_rng(seed); o = np.zeros((N, N), np.float32)
    for _ in range(n):
        cx, cy, rad = r.integers(0, N), r.integers(0, N), r.uniform(rmin, rmax)
        R = int(rad + 2); g = np.arange(-R, R + 1)
        d = np.sqrt(g[:, None] ** 2 + g[None, :] ** 2)
        v = np.clip(rad - d, 0, 1) * r.uniform(0.4, 1)
        o[np.ix_((g + cy) % N, (g + cx) % N)] = np.maximum(o[np.ix_((g + cy) % N, (g + cx) % N)], v)
    return o


def scratches(n, seed=0, length=80, ang=None):
    r = np.random.default_rng(seed); o = np.zeros((N, N), np.float32)
    for _ in range(n):
        x, y = r.random(2) * N; a = r.uniform(0, np.pi) if ang is None else ang + r.normal(0, 0.15)
        L = int(r.uniform(0.3, 1) * length); c = r.normal(0, 0.004); v = r.uniform(0.3, 1)
        for i in range(L):
            x += np.cos(a); y += np.sin(a); a += c
            o[int(y) % N, int(x) % N] = v
    return blur(o, 0.6) * 2


def tiles(nx, ny, off=0.0):
    v = yy * ny; row = np.floor(v); u = xx * nx + (row % 2) * off
    fu, fv = u % 1, v % 1
    id = (np.floor(u) % nx) * 7.13 + row * 3.71
    rnd = (np.sin(id * 12.9898) * 43758.5453) % 1
    e = np.minimum(np.minimum(fu, 1 - fu) / nx, np.minimum(fv, 1 - fv) / ny)
    return e, rnd.astype(np.float32), fu, fv


L = []
def add(alb, h, rough, bump=4.0, ao=0.5):
    h = h.astype(np.float32)
    cav = np.clip((blur(h, 6) - h) * 3, 0, 1)
    alb = np.clip(alb * (1 - cav[..., None] * ao), 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * bump; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * bump
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L.append((alb, np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough, 0.03, 1)], -1)))


# 0 concrete floor: slabs, stains, cracks, aggregate
e, rnd, fu, fv = tiles(2, 2)
big, mid, fine = fbm(3, 5), fbm(12, 4), fbm(90, 2)
seam = ss(0.002, 0.007, e + mid * 0.0015)
cr = cracks(6, 3, 0.005)
pits = speckle(500, 0.6, 2.2, 1)
stain = ss(0.2, 1.6, fbm(4, 5))
a = fill('#77736c') * (0.86 + 0.1 * big + 0.06 * mid + 0.05 * fine + (rnd - .5) * 0.1)[..., None]
a = mix(a, col('#3d3832'), stain * 0.55)
a = mix(a, col('#8f8a80'), speckle(900, 0.5, 1.4, 2) * 0.35)
a *= (1 - 0.6 * cr)[..., None] * (0.45 + 0.55 * seam)[..., None]
h = seam * 0.6 + mid * 0.03 + fine * 0.02 - cr * 0.4 - pits * 0.15 + big * 0.05
add(a * (1 - pits * 0.4)[..., None], h, 0.62 + 0.12 * mid - stain * 0.25 + (1 - seam) * 0.3, 5)

# 1 board-formed concrete wall with tie holes and water streaks
e, rnd, fu, fv = tiles(1, 4, 0.5)
e2, rnd2, fu2, fv2 = tiles(2, 2)
big, mid, fine = fbm(3, 5), fbm(14, 4), fbm(80, 2)
grain = fbm(4, 4, aniso=12)
streak = ss(0.3, 2.0, fbm(24, 3, aniso=0.08) + big * 0.5)
hole = np.zeros((N, N), np.float32)
for i in range(4):
    for j in range(4):
        d = np.sqrt(((xx - (i + .5) / 4)) ** 2 + ((yy - (j + .5) / 4)) ** 2); hole = np.maximum(hole, 1 - ss(0.008, 0.013, d))
seam = ss(0.001, 0.005, e2)
pits = speckle(700, 0.6, 2.5, 5)
a = fill('#6f6c68') * (0.85 + 0.1 * big + 0.05 * grain + 0.05 * fine + (rnd - .5) * .08)[..., None]
a = mix(a, col('#2e2a25'), streak * 0.5)
a *= ((1 - hole * 0.7) * (0.5 + .5 * seam) * (1 - pits * .4))[..., None]
add(a, seam * .5 - hole * .6 + grain * .04 + mid * .04 - pits * .2 + (rnd - .5) * .1, 0.8 + mid * .08 - streak * .2, 5)

# 2 painted / worn steel panels with rivets
e, rnd, fu, fv = tiles(2, 2)
seam = ss(0.002, 0.008, e)
mid, fine, big = fbm(10, 4), fbm(100, 2), fbm(3, 4)
rv = np.zeros((N, N), np.float32)
g = 16; cu = (xx * g) % 1 - .5; cv = (yy * g) % 1 - .5
near = (np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) < 0.07)
rv = np.where(near, np.clip(1 - np.sqrt(cu ** 2 + cv ** 2) * 4.5, 0, 1), 0) ** 0.5
wear = ss(0.9, 1.6, fbm(8, 5) + (1 - ss(0, 0.04, e)) * 1.0)
scr = scratches(120, 4)
a = fill('#8a8d90') * (0.9 + 0.06 * big + 0.04 * mid + (rnd - .5) * .08)[..., None]
a = mix(a, col('#c8c8c8'), np.clip(wear * .6 + scr * .5, 0, 1))
a = mix(a, col('#4a3526'), ss(0.8, 2.2, fbm(5, 5)) * 0.5)
a *= (0.35 + .65 * seam)[..., None]
add(a, seam * .5 + rv * .5 + mid * .015 - wear * .05 - scr * .05, 0.45 + mid * .08 - wear * .15 + big * .06, 5)

# 3 rust
big, mid, fine = fbm(4, 6), fbm(16, 4), fbm(100, 2)
r = ss(-0.6, 0.8, big + mid * 0.4)
a = mix(fill('#5d5a58'), mix(fill('#6b3418'), col('#a35a26'), ss(-1, 1.5, mid + fine * .5)), r)
a = mix(a, col('#2b1a12'), ss(0.8, 2, fbm(10, 4)) * .7)
p = speckle(600, 1, 3, 8)
add(a * (0.9 + .1 * fine)[..., None], r * .3 + mid * .12 + fine * .06 - p * .2, 0.55 + r * 0.35 + fine * .05, 5)

# 4 marble slabs
e, rnd, fu, fv = tiles(2, 2)
w1, w2 = fbm(3, 6), fbm(5, 5)
vein = np.abs(np.sin((xx * 2 + yy * 1 + w1 * 0.35 + rnd) * np.pi * 2))
vein2 = np.abs(np.sin((xx * 3 - yy * 2 + w2 * 0.5 + rnd * 3) * np.pi * 2))
v = (1 - ss(0, 0.06, vein)) * .8 + (1 - ss(0, 0.025, vein2)) * .5 + (1 - ss(0, 0.4, vein)) * .15
seam = ss(0.001, 0.003, e)
a = fill('#cfcac2') * (0.93 + .05 * w2 + (rnd - .5) * .08)[..., None]
a = mix(a, col('#5e5a58'), np.clip(v, 0, 1) * .75)
dirt = ss(0.6, 2.2, fbm(4, 5)); cr = cracks(5, 9, 0.003)
a = mix(a, col('#6d6455'), dirt * .35) * ((1 - cr * .5) * (.5 + .5 * seam))[..., None]
add(a, seam * .3 - cr * .3 + w2 * .01, 0.16 + dirt * .3 + fbm(20, 3) * .04 + (1 - seam) * .5, 4)

# 5 small glazed tiles, grimy grout, a few missing
e, rnd, fu, fv = tiles(8, 8)
grout = ss(0.004, 0.009, e)
miss = (rnd > 0.965).astype(np.float32)
mid, big = fbm(12, 4), fbm(3, 5)
a = fill('#b9c4c0') * (0.9 + (rnd - .5) * .14 + mid * .03)[..., None]
grime = ss(0.0, 1.8, big + mid * .3)
a = mix(a, col('#5a5444'), grime * .45)
a = mix(fill('#3b3833'), a, grout * (1 - miss))
cr = cracks(10, 4, 0.003, 0.03)
a *= (1 - cr * .5)[..., None]
add(a, grout * (1 - miss) * .6 + mid * .02 + (fu - .5) * (rnd - .5) * .2, 0.18 + grime * .35 + (1 - grout) * .7 + miss * .6, 4)

# 6 diamond tread plate
e, rnd, fu, fv = tiles(1, 1)
g = 12; u = xx * g; v = yy * g
ci, cj = np.floor(u), np.floor(v); a1 = (u % 1) - .5; b1 = (v % 1) - .5
s = np.where((ci + cj) % 2 == 0, 1, -1)
p = (a1 + b1 * s) * .707; q = (a1 - b1 * s) * .707
bumpm = ss(0.1, 0.04, np.abs(q)) * ss(0.42, 0.3, np.abs(p))
mid, big, fine = fbm(10, 4), fbm(3, 5), fbm(100, 2)
rust = ss(0.5, 1.8, big + mid * .5) * (1 - bumpm * .7)
a = fill('#6c6e70') * (0.85 + .1 * mid + bumpm * .25)[..., None]
a = mix(a, col('#5a3020'), rust * .8)
add(a, bumpm * .5 + fine * .02 + mid * .03, 0.42 - bumpm * .15 + rust * .4 + mid * .08, 5)

# 7 plush carpet with a deco pattern
big, fine = fbm(4, 4), fbm(160, 2)
u, v = (xx * 4) % 1 - .5, (yy * 4) % 1 - .5
d = np.abs(u) + np.abs(v)
pat = ss(0.03, 0.0, np.abs(d - .42)) + ss(0.02, 0, np.abs(d - .3)) * .7 + ss(0.1, 0.08, np.sqrt(u * u + v * v))
a = mix(fill('#5c1218'), col('#b08a48'), np.clip(pat, 0, 1) * .75)
wear = ss(0.3, 2, big)
a = mix(a, col('#2a1c18'), wear * .5) * (0.85 + .15 * fine)[..., None]
add(a, fine * .15 + pat * .2, np.full((N, N), .95, np.float32), 3)

# 8 wood planks
e, rnd, fu, fv = tiles(2, 8, 0.5)
seam = ss(0.001, 0.004, e)
gr = warp(fbm(3, 5, aniso=20), 0 * xx, rnd * .37)
rings = np.sin((yy * 60 + gr * 3 + rnd * 10) * np.pi) * .5 + .5
a = mix(fill('#4a2c18'), col('#7a4e2c'), rings * .5 + rnd * .4) * (0.4 + .6 * seam)[..., None]
add(a, seam * .4 + rings * .05, 0.4 + rings * .1 + fbm(6, 3) * .1, 4)

# 9 cloth weave (neutral, tinted in shader)
fine = fbm(160, 2); wv = np.sin((xx + yy) * N * np.pi / 3) * .5 + np.sin((xx - yy) * N * np.pi / 3) * .5
fold = warp(fbm(4, 3, aniso=3), fbm(3, 2) * .05, fbm(3, 2) * .05); big = fbm(2, 4)
crease = 1 - np.abs(fold) ; crease = ss(0.6, 1.0, crease)
a = fill('#b4b4b4') * (0.95 + .035 * fine + .03 * wv + .05 * fold + .04 * big - .06 * crease)[..., None]
a = mix(a, col('#7a7068'), ss(1.0, 2.6, fbm(4, 4)) * .35)
add(a, fold * .25 - crease * .15 + wv * .03 + fine * .03, np.full((N, N), .9, np.float32) + fine * .05, 3, 0.3)

# 10 asphalt / rubble ground
d, e, i = cells(900, 21)
fine, big, mid = fbm(120, 2), fbm(3, 5), fbm(14, 4)
cr = cracks(5, 12, 0.008)
a = fill('#4a4846') * (0.8 + .12 * big + .1 * mid + .12 * fine + ((i % 7) / 7 - .5) * .25)[..., None]
a *= (1 - cr * .6)[..., None]
add(a, (1 - np.clip(d * 40, 0, 1)) * .2 + fine * .1 + mid * .1 - cr * .5, 0.8 + mid * .1 - ss(0.5, 2, big) * .3, 4)

# 11 damask wallpaper over plaster, peeling
u, v = (xx * 4) % 1 - .5, ((yy * 4 + (np.floor(xx * 4) % 2) * .5)) % 1 - .5
r = np.sqrt(u * u + v * v * .6); th = np.arctan2(v, u)
orn = ss(0.02, 0, np.abs(r - (.25 + .06 * np.sin(th * 8)))) + ss(.12, .1, r + .04 * np.sin(th * 6))
stripe = ss(.02, 0, np.abs(np.abs(u) - .48))
big, mid, fine = fbm(3, 6), fbm(12, 4), fbm(90, 2)
peel = ss(0.9, 1.0, big + mid * .25)
a = mix(fill('#3e4a44'), col('#8c7a50'), np.clip(orn + stripe, 0, 1) * .55)
a = mix(a * (0.9 + .1 * mid)[..., None], fill('#77706a') * (0.8 + .2 * mid)[..., None], peel)
a = mix(a, col('#1e1a14'), ss(0.5, 2.2, fbm(20, 3, aniso=.1) + big * .5) * .5)
add(a, (1 - peel) * .3 + orn * .05 + fine * .03 + mid * .05, 0.7 - orn * .3 + peel * .2, 4)

# 12 brushed metal / generic worn metal (neutral)
br = fbm(4, 4, aniso=40); mid = fbm(8, 4); scr = scratches(150, 7, 60)
a = fill('#b0b0b0') * (0.95 + .03 * br + .04 * mid)[..., None]
a = mix(a, col('#5c5650'), ss(1.0, 2.6, fbm(5, 5)) * .4)
add(a + scr[..., None] * .06, br * .015 + mid * .03 - scr * .05, 0.4 + mid * .08 + br * .04 + ss(0.7, 2.2, mid) * .15, 2, 0.2)

# 13 leather / skin-ish organic grime (neutral)
d, e, i = cells(1500, 5)
pore = ss(0, 0.006, e); fold = fbm(6, 4); big = fbm(3, 4)
a = fill('#b0b0b0') * (0.93 + .05 * pore + .06 * fold + .05 * big)[..., None]
add(a, pore * .05 + fold * .2, 0.55 + fold * .08 - pore * .05, 3, 0.3)

# 14 server rack face / tech panel (used with emissive mask sparingly)
e, rnd, fu, fv = tiles(2, 12)
seam = ss(0.002, 0.005, e)
vent = ((fu * 40) % 1 < .5) & (fv > .3) & (fv < .7) & (fu > .1) & (fu < .6) & (rnd > .3)
led = (np.abs(((fu * 16) % 1) - .5) < .15) & (np.abs(fv - .5) < .12) & (fu > .68) & (fu < .92)
a = fill('#34373c') * (0.8 + rnd * .4)[..., None] * (0.3 + .7 * seam)[..., None]
a = np.where(vent[..., None], a * .25, a); a = np.where(led[..., None], col('#e0e0e0'), a)
add(a.astype(np.float32), seam * .4 - vent * .3 + fbm(40, 2) * .02, 0.45 + rnd * .2, 4)

# 15 cardboard / rough fibre, also general purpose matte grime
big, mid, fine = fbm(3, 5), fbm(16, 4), fbm(120, 2)
a = fill('#b0b0b0') * (0.93 + .06 * big + .04 * mid + .04 * fine)[..., None]
a = mix(a, col('#6c665e'), ss(0.9, 2.4, fbm(6, 5)) * .4)
add(a, mid * .06 + fine * .04 + big * .06, 0.7 + mid * .1, 2, 0.3)

A = np.zeros((N * 4, N * 4, 3), np.float32); S = A.copy()
for k, (a, s) in enumerate(L):
    y, x = (k // 4) * N, (k % 4) * N
    A[y:y + N, x:x + N] = a; S[y:y + N, x:x + N] = s
os.makedirs(OUT, exist_ok=True)
Image.fromarray((A * 255).astype(np.uint8)).save(f'{OUT}/albedo.webp', quality=86, method=6)
Image.fromarray((S * 255).astype(np.uint8)).save(f'{OUT}/surface.webp', quality=88, method=6)
print('ok', [os.path.getsize(f'{OUT}/{f}.webp') for f in ('albedo', 'surface')])
