# Generates the sprite, decal and noise textures for fx.
#   python3 sprites.py [outdir]
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree

here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '../../../../games/the-matrix/assets/fx')
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(1999)

def sstep(a, b, x):
    t = np.clip((x - a) / np.where(np.abs(np.subtract(b, a)) < 1e-9, 1e-9, np.subtract(b, a)), 0, 1); return t * t * (3 - 2 * t)

def grid(n):
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    return x, -y

def fnoise(n, beta=2.0, seed=None, aniso=(1, 1)):
    """Tileable fractal noise in 0..1 via spectral synthesis."""
    r = np.random.default_rng(seed) if seed is not None else rng
    fy = np.fft.fftfreq(n)[:, None] * aniso[1]; fx = np.fft.fftfreq(n)[None, :] * aniso[0]
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    spec = (r.normal(size=(n, n)) + 1j * r.normal(size=(n, n))) / f ** (beta / 2)
    spec[0, 0] = 0
    a = np.real(np.fft.ifft2(spec)); a -= a.min(); return a / a.max()

def vnoise(n, cells, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    g = r.random((cells, cells))
    return ndimage.zoom(np.tile(g, (3, 3)), n / cells, order=3, mode='grid-wrap')[n:2 * n, n:2 * n]

def fbm(n, base=4, oct=5, seed=0):
    s = np.zeros((n, n)); a = 0.5; tot = 0
    for o in range(oct):
        c = base * 2 ** o
        if c > n // 2: break
        s += a * vnoise(n, c, seed + o); tot += a; a *= 0.5
    s /= tot; return (s - s.min()) / (s.max() - s.min())

def worley(n, cells, seed=0):
    r = np.random.default_rng(seed); pts = r.random((cells, 2)) * n
    pts = np.concatenate([pts + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:n, 0:n]
    d, _ = cKDTree(pts).query(np.stack([x.ravel(), y.ravel()], 1), k=2)
    return d[:, 0].reshape(n, n), (d[:, 1] - d[:, 0]).reshape(n, n)

def save(a, name, q=88, lossless=False):
    p = os.path.join(out, name)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(p, quality=q, method=6, lossless=lossless, exact=True, alpha_quality=95)
    print(name, os.path.getsize(p) // 1024, 'KB')

def sheet(tiles, cols):
    n = tiles[0].shape[0]; rows = (len(tiles) + cols - 1) // cols
    o = np.zeros((rows * n, cols * n) + tiles[0].shape[2:])
    for i, t in enumerate(tiles): o[(i // cols) * n:(i // cols + 1) * n, (i % cols) * n:(i % cols + 1) * n] = t
    return o

# ------------------------------------------------------------------ noise
N = 256
w1, w2 = worley(N, 40, 3)
# Opaque RGB: some browsers premultiply alpha while decoding, which would destroy data stored beside it.
noise = np.dstack([fbm(N, 4, 6, 10), fbm(N, 8, 5, 20), np.clip(w2 / (N / 20), 0, 1)])
save(noise, 'noise.webp', lossless=True)

# ------------------------------------------------------------------ sprites (8 x 4 tiles, single channel packed in RGB? one grey sheet)
S = 128
x, y = grid(S); r = np.sqrt(x * x + y * y); th = np.arctan2(y, x)
edge = sstep(1.0, 0.85, r)
tiles = []
def T(a): tiles.append(np.clip(a, 0, 1) * sstep(1.0, 0.94, np.maximum(abs(x), abs(y))))

T(np.exp(-r * r * 5) * edge)                                   # 0 glow
T(np.exp(-r * r * 40) * 1.0 + np.exp(-r * 5) * 0.35 * edge)    # 1 hot dot
T(sstep(0.9, 0.6, r))                                          # 2 disc
T(np.exp(-((r - 0.8) / 0.06) ** 2) * edge + np.exp(-((r - 0.8) / 0.2) ** 2) * 0.2 * edge)  # 3 ring
# 4 streak (along x, head at +x)
T(np.exp(-(y / 0.35) ** 2) * sstep(-1, 0.7, x) ** 1.5 * sstep(1, 0.8, x))
# 5 star glint
T((np.exp(-abs(x) * 30) * np.exp(-abs(y) * 3.5) + np.exp(-abs(y) * 30) * np.exp(-abs(x) * 3.5) + np.exp(-r * r * 60)) * edge)
# 6,7 muzzle side flame (along +x from the left edge)
def side_flame(seed, petals):
    rr = np.random.default_rng(seed); u = (x + 1) / 2
    n = fbm(S, 5, 5, seed); n2 = fnoise(S, 1.8, seed, aniso=(4, 1))
    width = 0.05 + 0.30 * np.sin(np.clip(u * 1.05, 0, 1) ** 0.55 * np.pi) ** 1.2
    yy = y + (n - .5) * .35 * u
    body = np.exp(-(yy / width) ** 2 * 1.6) * sstep(1.0, 0.25, u + (n2 - .5) * .7)
    body = body * (0.35 + 1.3 * n2 * n * 1.6)
    for k in range(petals):
        a = (1 if k % 2 else -1) * rr.uniform(.5, 1.2); L = rr.uniform(.35, .65)
        px, py = x + 0.8, y; along = px * math.cos(a) + py * math.sin(a); acr = -px * math.sin(a) + py * math.cos(a)
        pet = np.exp(-(acr / (0.04 + 0.12 * np.clip(along, 0, 1))) ** 2) * sstep(L, 0.05, along + (n - .5) * .3) * (along > -.02)
        body = np.maximum(body, pet * (0.5 + n))
    core = np.exp(-(((x + 0.62) / 0.42) ** 2 + (y / 0.11) ** 2)) * 1.2
    return np.clip(body + core, 0, 1) * sstep(0, 0.05, u)
T(side_flame(5, 3)); T(side_flame(9, 5))
# 8,9 muzzle front star
def front_star(seed, k):
    rr = np.random.default_rng(seed); a = np.exp(-r * r * 14); n = fbm(S, 6, 4, seed)
    for i in range(k):
        ang = i / k * 2 * np.pi + rr.uniform(-.3, .3); L = rr.uniform(.5, .95)
        d = np.angle(np.exp(1j * (th - ang)))
        a = np.maximum(a, np.exp(-(d * r / (0.05 + 0.06 * (1 - r))) ** 2) * sstep(L, 0.1, r))
    return a * (0.6 + 0.8 * n) * edge + np.exp(-r * r * 30)
T(front_star(3, 5)); T(front_star(8, 7))
# 10 droplet / blob
T(sstep(0.85, 0.55, r) * (0.7 + 0.3 * sstep(0.6, 0, np.hypot(x + .25, y - .25))))
# 11 bubble
T((np.exp(-((r - 0.75) / 0.08) ** 2) * 0.8 + 0.12 * sstep(0.8, 0.7, r) + np.exp(-(((x + .3) / .15) ** 2 + ((y - .35) / .1) ** 2))) * edge)
# 12,13 blood / liquid splatter burst
def burst(seed, k=26):
    rr = np.random.default_rng(seed); a = np.zeros_like(x); n = fbm(S, 8, 4, seed)
    a = sstep(0.45, 0.2, r + (n - .5) * .5)
    for i in range(k):
        ang = rr.uniform(0, 2 * np.pi); d = rr.uniform(.2, .85); s = rr.uniform(.02, .09) * (1.2 - d)
        cx, cy = math.cos(ang) * d, math.sin(ang) * d
        a = np.maximum(a, sstep(s, s * .5, np.hypot(x - cx, y - cy)))
        if i % 3 == 0:
            dd = np.angle(np.exp(1j * (th - ang)))
            a = np.maximum(a, np.exp(-(dd * r / 0.025) ** 2) * sstep(d, d * .3, r) * .8)
    return a * edge
T(burst(1)); T(burst(2, 40))
# 14 splash crown (side view, base at bottom)
def crown(seed):
    rr = np.random.default_rng(seed); a = np.zeros_like(x); n = fbm(S, 8, 4, seed)
    for i in range(22):
        ang = rr.uniform(0.35, np.pi - 0.35); L = rr.uniform(.6, 1.6); w = rr.uniform(.03, .08)
        px, py = x, y + 0.8; al = px * math.cos(ang) + py * math.sin(ang); ac = -px * math.sin(ang) + py * math.cos(ang)
        a = np.maximum(a, np.exp(-(ac / (w * (1 + al))) ** 2) * sstep(L, L * .2, al) * (al > 0))
        cx, cy = math.cos(ang) * L, -0.8 + math.sin(ang) * L
        a = np.maximum(a, sstep(.06, .03, np.hypot(x - cx, y - cy)))
    return a * (0.4 + n)
T(crown(4))
# 15 grit cluster (many tiny chips)
def grit(seed, k=70, smax=.07):
    rr = np.random.default_rng(seed); a = np.zeros_like(x)
    for i in range(k):
        d = abs(rr.normal(0, .38)); ang = rr.uniform(0, 6.3); s = .015 + (smax - .015) * rr.random() ** 2
        cx, cy = math.cos(ang) * d, math.sin(ang) * d
        t = rr.uniform(0, 6.3); st = rr.uniform(1, 1.8); dx, dy = x - cx, y - cy
        u, v = (dx * math.cos(t) + dy * math.sin(t)) / st, dy * math.cos(t) - dx * math.sin(t)
        a = np.maximum(a, sstep(s, s * .3, np.hypot(u, v) * (1 + .25 * np.sin(3 * np.arctan2(v, u) + t))) * rr.uniform(.4, 1))
    return a * edge
T(grit(3, 110, .045))
# 16 chip
def chip(seed):
    rr = np.random.default_rng(seed); a = np.ones_like(x)
    for i in range(6):
        ang = i / 6 * 6.28 + rr.uniform(-.4, .4); d = rr.uniform(.4, .75)
        a *= sstep(d, d - .06, x * math.cos(ang) + y * math.sin(ang))
    return a * (0.65 + 0.35 * (y * .5 + .5))
T(chip(1))
# 17 shard (thin triangle)
T(sstep(0, .05, np.minimum.reduce([y + .6, .9 - y - 2.2 * x, .9 - y + 3.5 * x - .3])) * (0.5 + 0.5 * sstep(-.5, .8, x + y)))
# 18 feather
def feather():
    bend = x - 0.15 * y * y
    w = 0.32 * np.sqrt(np.clip(1 - ((y - .1) / .85) ** 2, 0, 1))
    barbs = 0.75 + 0.25 * np.sin((y - abs(bend) * .8) * 70)
    return np.maximum(sstep(w, w * .6, abs(bend)) * barbs * (y > -.6) * (w > .01), np.exp(-(bend / .02) ** 2) * (abs(y) < .9))
T(feather())
# 19 leaf
def leaf():
    w = 0.5 * np.clip(1 - (y / .85) ** 2, 0, 1) ** .8
    return sstep(w, w - .05, abs(x)) * (w > .01) * (0.7 + 0.3 * np.exp(-(x / .03) ** 2) + 0.1 * np.sin((y - abs(x)) * 30))
T(leaf())
# 20 anamorphic flare
T(np.exp(-(y / .05) ** 2) * np.exp(-abs(x) * 3) + np.exp(-r * r * 50))
# 21 light ray (vertical beam, bright at bottom)
T(np.exp(-(x / (0.25 + 0.3 * (y + 1) / 2)) ** 2) * sstep(1, -0.6, y) * sstep(-1, -0.85, y))
# 22 shock ring with inner haze
T((np.exp(-((r - 0.82) / 0.05) ** 2) + sstep(0.2, 0.85, r) * 0.35 * (r < .85)) * sstep(.95, .85, r))
# 23 electric crackle
def crackle(seed):
    rr = np.random.default_rng(seed); im = Image.new('L', (S * 2, S * 2)); d = ImageDraw.Draw(im)
    def bolt(px, py, ang, L, w, depth):
        for _ in range(int(L / 8)):
            ang += rr.normal(0, .5); nx, ny = px + math.cos(ang) * 8, py + math.sin(ang) * 8
            d.line([px, py, nx, ny], fill=255, width=max(1, int(w))); px, py = nx, ny
            if depth < 2 and rr.random() < .15: bolt(px, py, ang + rr.choice([-1, 1]) * .8, L * .5, w * .6, depth + 1)
    for i in range(6): bolt(S, S, i / 6 * 6.28 + rr.uniform(0, 1), S * .9, 4, 0)
    a = np.asarray(im.resize((S, S), Image.LANCZOS)) / 255.
    return np.clip(a + ndimage.gaussian_filter(a, 4) * 1.5, 0, 1) * edge
T(crackle(2))
# 24 mist speckle
T(grit(11, 260, .03) + np.exp(-r * r * 6) * .25)
# 25 square pixel (digital)
T(((abs(x) < .7) & (abs(y) < .7)).astype(float))
# 26 soft bar (horizontal scanline)
T(sstep(.5, .3, abs(y)) * sstep(1, .7, abs(x)))
# 27 dust streak / jet along +x
n = fbm(S, 4, 5, 77); u = (x + 1) / 2
T(np.exp(-(y / (0.08 + 0.5 * u)) ** 2) * sstep(1, .3, u) * sstep(0, .1, u) * (0.3 + 1.2 * n))
# 28 impact flash: irregular radial spikes
def spikes(seed, k=14):
    rr = np.random.default_rng(seed); a = np.zeros_like(x)
    for i in range(k):
        ang = rr.uniform(0, 6.28); L = rr.uniform(.4, .95); r0 = rr.uniform(0, .3)
        d = np.angle(np.exp(1j * (th - ang)))
        a = np.maximum(a, np.exp(-(d * r / .025) ** 2) * sstep(L, r0, r) * (r > r0))
    return a
T(spikes(5))
# 29 bokeh disc
T(sstep(.85, .78, r) * (0.6 + 0.4 * sstep(.4, .8, r)))
# 30 water ripple (several rings)
T((np.exp(-((r - .8) / .04) ** 2) + .6 * np.exp(-((r - .6) / .04) ** 2) + .3 * np.exp(-((r - .42) / .04) ** 2)) * edge)
# 31 wisp noise blob
T(sstep(.9, .1, r) * sstep(.3, .8, fbm(S, 4, 5, 91)))
save(sheet(tiles, 8), 'sprites.webp', q=90)

# ------------------------------------------------------------------ decals
# 4 x 4 tiles of 256. Colour sheet (RGBA) and a normal/roughness sheet (nx, ny, rough, metal-ish cavity in A? keep RGB).
D = 256
x, y = grid(D); r = np.sqrt(x * x + y * y); th = np.arctan2(y, x)
dedge = sstep(1.0, 0.8, r)
dec = []

def cracks(seed, k=9, L=1.0, rings=0, w=2.0, jag=.25, branch=.12, n=D):
    rr = np.random.default_rng(seed); M = n * 2; im = Image.new('L', (M, M)); d = ImageDraw.Draw(im)
    paths = []
    def walk(px, py, ang, length, width, depth):
        pts = [(px, py)]; steps = int(length / 10)
        for s in range(steps):
            ang += rr.normal(0, jag); st = 10 * rr.uniform(.6, 1.4)
            nx, ny = px + math.cos(ang) * st, py + math.sin(ang) * st
            ww = max(1, width * (1 - s / steps * .8)); d.line([px, py, nx, ny], fill=255, width=int(round(ww)))
            px, py = nx, ny; pts.append((px, py))
            if depth < 2 and rr.random() < branch: walk(px, py, ang + rr.choice([-1, 1]) * rr.uniform(.4, 1), length * .45, ww * .7, depth + 1)
        return pts
    angs = np.sort([(i + rr.uniform(-.35, .35)) / k * 2 * np.pi for i in range(k)])
    for a in angs: paths.append(walk(M / 2, M / 2, a, M / 2 * L * rr.uniform(.55, 1), w * 2, 0))
    for ring in range(rings):
        idx = int(3 + ring * (4 + ring * 1.5))
        for i in range(k):
            if rr.random() < .3 + ring * .08: continue
            p, q = paths[i], paths[(i + 1) % k]
            j2 = idx + rr.integers(-1, 2)
            if idx < len(p) and 0 < j2 < len(q):
                a, b = np.array(p[idx]), np.array(q[j2]); m = (a + b) / 2; m = m + (np.array([M / 2, M / 2]) - m) * rr.uniform(0, .12)
                d.line([tuple(a), tuple(m), tuple(b)], fill=255, width=max(1, int(w * 1.4 - ring * .3)))
    return np.asarray(im.resize((n, n), Image.LANCZOS)) / 255.

def add(col, alpha, height, rough):
    if np.ndim(col) == 1: col = np.broadcast_to(col, (D, D, 3))
    if np.ndim(rough) == 0: rough = np.full((D, D), rough)
    alpha = np.clip(alpha, 0, 1) * sstep(1, .9, np.maximum(abs(x), abs(y)))
    dec.append((np.clip(col, 0, 1), alpha, height, rough))

def gray(v, tint=(1, 1, 1)): return v[..., None] * np.array(tint)

def crater(seed, hole=.13, rim=.45, ncr=7, base=.5, dark=.03, rough=.9, jag=.45, crk=1.0):
    n1 = fbm(D, 6, 5, seed); n2 = fbm(D, 16, 3, seed + 1)
    rr = r + (n1 - .5) * jag
    h = sstep(hole * 1.3, hole * .6, rr)
    bowl = sstep(rim, hole, rr)
    c = cracks(seed, ncr, .85, 0, 1.5, branch=.06) * crk * sstep(.95, .4, r)
    halo = sstep(rim * 1.7, rim * .6, rr) * (.5 + .5 * n2)
    col = base * (0.75 + 0.5 * n2) * (1 - .45 * bowl)
    col = col * (1 - h) + dark * h
    col = col * (1 - .8 * c)
    colr = gray(col)
    # outside the bowl: a faint dusty/sooty halo
    outside = sstep(rim * .9, rim * 1.1, rr)
    colr = colr * (1 - outside[..., None]) + gray(np.full_like(r, base * .55) * (1 - .8 * c)) * outside[..., None]
    alpha = np.maximum.reduce([sstep(rim * 1.08, rim * .92, rr), c * .9, halo * .35])
    height = -bowl * 1.0 - h * 1.5 + (n2 - .5) * .5 * bowl - c * .5
    add(colr, alpha, height, rough)

crater(1)                                                     # 0 hole_concrete
crater(2, hole=.12, rim=.6, ncr=5, base=.6, jag=.5, crk=.7)  # 1 hole_stone (big spall)
crater(3, hole=.16, rim=.55, ncr=10, base=.68, jag=.55)        # 2 hole_plaster
# 3 hole_wood
n1 = fnoise(D, 2.2, 4, aniso=(6, 1)); n2 = fbm(D, 8, 4, 5)
rw = np.sqrt((x * .8) ** 2 + (y * 1.9) ** 2) + (n1 - .5) * .5
h = sstep(.17, .1, r + (n2 - .5) * .1); sp = sstep(.45, .38, rw)
fib = sstep(.6, .7, n1) * sstep(.75, .4, rw)
col = gray(.45 + .4 * n1, (1, .78, .55)) * (1 - h[..., None]) + .02
add(col, np.maximum.reduce([h, sp, fib * .9]), -sp * .6 - h * 1.5 + n1 * .4, .85)
# 4 hole_metal
n2 = fbm(D, 12, 3, 6); n3 = fbm(D, 5, 4, 16); rr = r + (n2 - .5) * .12 + (n3 - .5) * .1
h = sstep(.2, .16, rr); ring = sstep(.36, .26, rr); dent = sstep(.85, .2, r)
col = .6 * (0.6 + .7 * n2) * ring + .06 * (1 - ring); col = col * (1 - h) + .02 * h
add(gray(col, (1, .98, .95)), np.maximum(ring, dent * (.4 + .4 * n3)), -dent * 1.5 - h + (n2 - .5) * .3 * ring, .3 + .5 * (1 - ring))
# 5 hole_glass
c = cracks(7, 16, 1.0, 6, 1.3, jag=.06, branch=.03)
frost = sstep(.35, .05, r) * (.5 + .5 * fbm(D, 16, 3, 8)); h = sstep(.1, .07, r + (fbm(D, 8, 3, 9) - .5) * .08)
a = np.clip(c * .95 + frost * .8, 0, 1)
add(gray(np.ones_like(r) * .9 * (1 - h), (.92, 1, 1)), np.maximum(a, h * .8) * sstep(1, .7, r), c * .5 + frost * .3, .3)
# 6 hole_tile
c = cracks(10, 7, 1, 1, 1.8, jag=.12, branch=.08); n1 = fbm(D, 6, 4, 11)
rr = r + (n1 - .5) * .4; sp = sstep(.42, .38, rr); h = sstep(.16, .1, rr)
col = gray(np.where(sp > .5, .62 + .2 * n1, .05)) * (1 - h[..., None])
add(col, np.maximum(sp, c * sstep(1, .6, r)), -sp - h - c * .4, np.where(sp > .5, .9, .3))
# 7 hole_soft
n1 = fbm(D, 10, 4, 12); rr = r + (n1 - .5) * .3
add(gray(np.full_like(r, .04) + .1 * sstep(.2, .5, rr)), sstep(.6, .2, rr) * .9, -sstep(.5, .1, rr), 1.0)
# 8 hole_dirt
n1 = fbm(D, 6, 5, 13); rr = r + (n1 - .5) * .5
add(gray(.12 + .2 * n1 * sstep(.1, .6, rr), (1, .85, .7)), sstep(.85, .3, rr) * .85, -sstep(.6, 0, rr) + .3 * np.exp(-((rr - .6) / .15) ** 2), 1.0)

def splatter(seed, k=60, spread=1.0, directional=0.0):
    rr = np.random.default_rng(seed); M = D * 2; im = Image.new('L', (M, M)); d = ImageDraw.Draw(im)
    def blob(cx, cy, s): d.ellipse([cx - s, cy - s, cx + s, cy + s], fill=255)
    c0 = M / 2
    if directional: c0 = M * .3
    cy0 = M / 2
    for i in range(22): blob(c0 + rr.normal(0, 26), cy0 + rr.normal(0, 26), rr.uniform(8, 34) * spread)
    for i in range(k):
        ang = rr.normal(0, .38) if directional else rr.uniform(0, 6.28)
        far = 330 if directional else 235
        dist = (rr.random() ** .8 * .85 + .15) * far * spread; s = max(2.5, rr.uniform(3, 13) * (1.15 - dist / far))
        ca, sa = math.cos(ang), math.sin(ang)
        cx, cy = c0 + ca * dist, cy0 + sa * dist
        blob(cx, cy, s)
        el = s * rr.uniform(1, 4 if directional else 2.5)
        d.line([cx - ca * el, cy - sa * el, cx, cy], fill=255, width=int(max(2, s * 1.3)))
        if rr.random() < .18: d.line([c0, cy0, c0 + ca * dist * .7, cy0 + sa * dist * .7], fill=255, width=int(max(3, s * .9)))
    a = np.asarray(im.resize((D, D), Image.LANCZOS)) / 255.
    a = ndimage.gaussian_filter(a, 1.3) + (fbm(D, 16, 3, seed) - .5) * .45 * (ndimage.gaussian_filter(a, 3) > .05)
    return sstep(.35, .55, a)
for i, (sd, dr) in enumerate([(21, 0), (22, 1)]):              # 9, 10 blood
    a = splatter(sd, 160, 1, dr); th_ = ndimage.gaussian_filter(a, 5)
    add(gray(.55 + .45 * (1 - th_), (1, 1, 1)), a * (.75 + .25 * th_), th_ * .6, .15)
# 11 blood pool
n1 = fbm(D, 3, 5, 23); a = sstep(.72, .68, r + (n1 - .5) * .7); th_ = ndimage.gaussian_filter(a, 10)
add(gray(.5 + .5 * (1 - th_)), a * .95, th_ * .5, .08)
# 12 scorch
n1 = fbm(D, 5, 6, 24); rv = np.random.default_rng(3).random(40); rv = ndimage.gaussian_filter1d(rv, 1.2, mode='wrap'); rv = (rv - rv.min()) / (np.ptp(rv))
rays = np.interp(th, np.linspace(-np.pi, np.pi, 41), np.append(rv, rv[0]))
a = sstep(.95, .2, r + (n1 - .5) * .7 + (rays - .5) * .18) * (.7 + .3 * fbm(D, 16, 3, 25))
add(gray(.03 + .05 * n1), a * .92, (n1 - .5) * .3 * a, 1.0)
# 13 ground crack (large): shattered slabs around a crushed centre, with radial fissures
crng = np.random.default_rng(31)
angs = crng.uniform(0, 2 * np.pi, 70); rads = crng.uniform(.08, 1.1, 70) ** 1.3
pts = np.stack([np.cos(angs) * rads, np.sin(angs) * rads], 1)
n1 = fbm(D, 6, 5, 32); n2 = fbm(D, 14, 3, 33)
wx, wy = x + (n2 - .5) * .08, y + (n2[::-1] - .5) * .08
# stretch cells radially by measuring in a warped space
def warp(px, py):
    q = np.sqrt(px ** 2 + py ** 2) + 1e-6; k = q ** .6 / q; return px * k, py * k
dd, ii = cKDTree(np.stack(warp(pts[:, 0], pts[:, 1]), 1)).query(np.stack(warp(wx.ravel(), wy.ravel()), 1), k=2)
gap = (dd[:, 1] - dd[:, 0]).reshape(D, D); cell = ii[:, 0].reshape(D, D)
reach = sstep(1.0, .35, r + (n1 - .5) * .5)
fis = sstep(.012 + .05 * reach ** 2, .004, gap) * sstep(.05, .3, reach)
c = np.clip(cracks(31, 11, 1.0, 0, 6.0, jag=.2, branch=.07) * 1.4, 0, 1)
cen = sstep(.32, .12, r + (n1 - .5) * .35)
shade = crng.uniform(-1, 1, 70)[cell]
dark = np.maximum.reduce([fis, c, cen * .85])
slab = reach * .55
dust = sstep(1.0, .3, r + (n1 - .5) * .5) * .3
base = .32 + .16 * shade * reach + .1 * (n2 - .5)
add(gray(base * (1 - dark) + .02 * dark), np.maximum.reduce([dark, slab, dust]) * sstep(1, .8, r), -dark * 1.6 + shade * .5 * reach - sstep(.8, 0, r), .95)
# 14 spall / chipped patch (sustained fire damage)
n1 = fbm(D, 5, 6, 41); n2 = fbm(D, 20, 3, 42); _, wv = worley(D, 60, 43)
rr = r + (n1 - .5) * .7; a = sstep(.75, .68, rr)
pits = np.zeros_like(r); prng = np.random.default_rng(4)
for i in range(7):
    cx, cy = prng.normal(0, .25, 2); pits = np.maximum(pits, sstep(prng.uniform(.06, .13), .02, np.hypot(x - cx, y - cy) + (n2 - .5) * .15))
hgt = -sstep(.75, .3, rr) * 1.5 + (n1 - .5) * 1.2 + (n2 - .5) * .4 - pits
c = cracks(44, 8, 1, 0, 1.5) * sstep(1, .6, r)
add(gray((.5 + .3 * n2 + .2 * (n1 - .5)) * (1 - .55 * pits) * (1 - .25 * sstep(.7, .2, rr)) * np.where(a > .5, 1, .1)), np.maximum(a, c * .8), hgt - c * .5, .95)
# 15 wet / goo stain
n1 = fbm(D, 4, 5, 51); a = np.maximum(sstep(.6, .5, r + (n1 - .5) * .8), splatter(52, 30, .9) * .9)
add(gray(np.full_like(r, .8)), a * .8, ndimage.gaussian_filter(a, 4) * .5, .1)

cols, nors = [], []
for col, a, h, ro in dec:
    m = a > .05
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    colf = col[idx[0], idx[1]]
    cols.append(np.dstack([colf, a]))
    hs = ndimage.gaussian_filter(h, 1.2) * 6
    gy, gx = np.gradient(hs)
    nx, ny, nz = -gx, gy, np.ones_like(gx); l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nors.append(np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, ro]))
save(sheet(cols, 4), 'decals.webp', q=88)
save(sheet(nors, 4), 'decals_n.webp', q=85)
