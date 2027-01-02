"""Tileable micro-surface and pattern textures shared by every character.
Each layer: R height, G tone, B pattern mask. Layers are stacked vertically in detail.webp."""
import numpy as np, os, sys
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import OUT, sstep
from PIL import Image

N = 256
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N] / N


def pnoise(cells, seed=0, cy=None):
    """Periodic value-ish noise via filtered white noise."""
    r = np.random.default_rng(seed); cy = cy or cells
    w = r.standard_normal((N, N)); fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None] * N
    f = np.exp(-(fx / cells) ** 2 - (fy / cy) ** 2)
    o = np.real(np.fft.ifft2(np.fft.fft2(w) * f)); return (o - o.mean()) / o.std()


def fbm(c, o=4, seed=0):
    return sum(pnoise(c * 2 ** i, seed + i) / 2 ** i for i in range(o)) / 1.4


def cells(n, seed=0, jit=1.0, aspect=1.0):
    r = np.random.default_rng(seed)
    if isinstance(n, tuple):
        gx, gy = n; g = np.stack(np.meshgrid(np.arange(gx), np.arange(gy)), -1).reshape(-1, 2).astype(float)
        g[:, 0] += (g[:, 1] % 2) * 0.5; g += (r.random(g.shape) - 0.5) * jit; pts = (g / [gx, gy]) % 1
    else: pts = r.random((n, 2))
    t = cKDTree(pts * [aspect, 1], boxsize=[aspect, 1])
    d, i = t.query(np.stack([x.ravel() * aspect, y.ravel()], 1), 3)
    return d.reshape(N, N, 3), i[:, 0].reshape(N, N), r.random(len(pts))[i[:, 0]].reshape(N, N)


def n01(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)


L = []
def layer(h, tone, mask=None): L.append(np.stack([np.clip(h, 0, 1), np.clip(tone, 0, 1), np.clip(np.zeros_like(h) if mask is None else mask, 0, 1)], 2))

# 0 skin: pores and fine creases
d, _, rv = cells(500, 1); d2, _, _ = cells(90, 2)
pore = sstep(0.0, 0.012, d[..., 0]); crease = sstep(0.0, 0.02, d2[..., 1] - d2[..., 0])
layer(ndimage.gaussian_filter(0.6 * pore * (0.6 + 0.4 * rv) + 0.06 * crease + 0.3 * n01(fbm(6, 3, 3)), 0.8, mode='wrap'), 0.5 + 0.18 * fbm(5, 4, 4))

# 1 plain weave (linen)
k = 32; u, v = x * k, y * k; iu, iv = np.floor(u), np.floor(v); fu, fv = u - iu, v - iv
over = ((iu + iv) % 2 == 0)
jit = np.random.default_rng(3).random(k)
wu = np.sin(np.pi * fu) ** 0.7 * (0.55 + 0.45 * np.sin(np.pi * fv)); wv = np.sin(np.pi * fv) ** 0.7 * (0.55 + 0.45 * np.sin(np.pi * fu))
h = np.where(over, wu, wv * 0.9) * (0.75 + 0.25 * np.where(over, jit[iu.astype(int)], jit[iv.astype(int)]))
slub = pnoise(40, 5, 3) * 0.5 + pnoise(3, 6, 40) * 0.5
layer(n01(h + 0.25 * slub), 0.5 + 0.12 * slub + 0.1 * fbm(4, 3, 8) + (h - 0.5) * 0.15)

# 2 leather grain
d, _, rv = cells(260, 11); d2, _, _ = cells(40, 12)
g = sstep(0.0, 0.03, d[..., 1] - d[..., 0]); g2 = sstep(0.0, 0.012, d2[..., 1] - d2[..., 0])
layer(n01(g * 0.6 * (0.7 + 0.3 * rv) + 0.4 * g2 + 0.3 * fbm(8, 3, 13)), 0.5 + 0.15 * fbm(6, 4, 14) - 0.15 * (1 - g))

# 3 hair strands along v
s1 = pnoise(90, 21, 1.5); s2 = pnoise(30, 22, 1.0); s3 = pnoise(128, 23, 4)
warp = (pnoise(3, 24, 2) * 3).astype(int)
st = np.stack([np.roll(s1[i] + 0.8 * s2[i] + 0.5 * s3[i], warp[i, 0]) for i in range(N)])
layer(n01(st), 0.5 + 0.2 * st / 1.5, n01(s2))

# 4 fur clumps along v
f1 = pnoise(70, 31, 8); f2 = pnoise(24, 32, 5); f3 = pnoise(120, 33, 16)
fur = f1 * 0.8 + f2 * 0.7 + f3 * 0.5
layer(n01(fur), 0.5 + 0.16 * fur, n01(pnoise(100, 34, 100)))

# 5 hammered / brushed metal with scratches
d, _, rv = cells(60, 41); hm = n01(d[..., 0])
sc = np.zeros((N, N)); r = np.random.default_rng(4)
for _ in range(70):
    p = r.random(2) * N; a = r.random() * np.pi; l = r.integers(10, 70); t = np.arange(l)
    sc[(p[1] + np.sin(a) * t).astype(int) % N, (p[0] + np.cos(a) * t).astype(int) % N] = r.random()
sc = ndimage.gaussian_filter(sc, 0.6, mode='wrap') * 2
layer(n01(hm * 0.5 + 0.3 * fbm(6, 3, 42)) - 0.3 * sc, 0.5 + 0.15 * fbm(5, 4, 43) + 0.3 * sc, np.clip(sc + 0.5 * sstep(0.8, 1.8, fbm(8, 4, 44)), 0, 1))

# 6 crocodile scales: staggered rounded plates
gx, gy = 6, 8
r = np.random.default_rng(51); pts = []
for j in range(gy):
    for i in range(gx): pts.append(((i + 0.5 * (j % 2) + r.uniform(-.25, .25)) / gx % 1, (j + r.uniform(-.2, .2)) / gy % 1))
pts = np.array(pts); t = cKDTree(pts, boxsize=1)
wx = (x + 0.012 * pnoise(6, 52)) % 1; wy = (y + 0.012 * pnoise(6, 53)) % 1
d, i = t.query(np.stack([wx.ravel(), wy.ravel()], 1), 2); d = d.reshape(N, N, 2); rv = r.random(len(pts))[i[:, 0]].reshape(N, N)
e = d[..., 1] - d[..., 0]; plate = sstep(0.004, 0.03, e); dome = np.sqrt(np.clip(e / 0.09, 0, 1))
fine, _, _ = cells(900, 54)
layer(plate * (0.55 + 0.45 * dome) * (0.85 + 0.15 * rv) + 0.04 * n01(fine[..., 0]), 0.25 + 0.4 * plate * (0.6 + 0.4 * rv) + 0.15 * dome, plate)

# 7 knit / wool
k = 16; u, v = x * k, y * k * 1.25; fu = (u % 1) - 0.5; fv = (v + np.abs(fu) * 1.2) % 1
kn = np.sin(np.pi * fv) * np.sin(np.pi * np.clip(np.abs(fu) * 2, 0, 1)) ** 0.6
fz = pnoise(80, 61)
layer(n01(kn + 0.15 * fz), 0.5 + 0.25 * (kn - 0.5) + 0.08 * fz)

# 8 brocade damask: mirrored floral scroll
def damask():
    # quarter-turn symmetric ornament built from polar petals and vines on a half-drop lattice
    m = np.zeros((N, N))
    for cx, cy in ((0.25, 0.25), (0.75, 0.75), (0.75, 0.25), (0.25, 0.75)):
        big = (cx == cy)
        dx = (x - cx + 0.5) % 1 - 0.5; dy = (y - cy + 0.5) % 1 - 0.5; ax = np.abs(dx)
        rr = np.hypot(dx, dy * 0.8); th = np.arctan2(dy, ax)
        if big:
            pet = 0.13 + 0.05 * np.cos(th * 6) ; m = np.maximum(m, sstep(pet, pet - 0.012, rr) * (1 - sstep(0.012, 0.0, np.abs(rr - pet * 0.62)) * 0.9))
            m = np.maximum(m, sstep(0.012, 0.004, np.abs(rr - 0.215 - 0.02 * np.cos(th * 4))))
            leaf = np.hypot((ax - 0.2) * 1.0, (dy - 0.17 - (ax - 0.2) * 0.8) * 2.2); m = np.maximum(m, sstep(0.07, 0.06, leaf))
            leaf = np.hypot((ax - 0.2) * 1.0, (dy + 0.17 + (ax - 0.2) * 0.8) * 2.2); m = np.maximum(m, sstep(0.07, 0.06, leaf))
        else:
            pet = 0.06 + 0.035 * np.cos(np.arctan2(dy, dx) * 4); m = np.maximum(m, sstep(pet, pet - 0.01, rr))
    return m
dm = damask(); tw = np.sin((x + y) * np.pi * 2 * 64) * 0.5 + 0.5
layer(ndimage.gaussian_filter(dm, 1.2, mode='wrap') * 0.8 + tw * 0.2, 0.5 + (tw - 0.5) * 0.1 + 0.06 * fbm(4, 3, 71), dm)

# 9 general grime / mottle (also used for effects)
gm = fbm(4, 5, 81); d, _, rv = cells(50, 82)
spots = sstep(0.05, 0.02, d[..., 0] * (0.6 + rv)) * (rv > 0.5)
layer(n01(gm), 0.5 + 0.2 * fbm(8, 4, 83), np.clip(spots + sstep(0.6, 1.4, fbm(6, 5, 84)), 0, 1))

# 10 mail rings
k = 12; u, v = x * k, y * k * 1.5; mh = np.zeros((N, N))
for ox, oy in ((0, 0), (0.5, 0.5)):
    vv = y * 16; uu = x * 12
    cu = (uu + ox * 0 + (np.floor(vv) % 2) * 0.5 + ox) % 1 - 0.5; cv = (vv + oy) % 1 - 0.5
    rr = np.hypot(cu, cv * 0.75); mh = np.maximum(mh, np.clip(1 - ((rr - 0.36) / 0.11) ** 2, 0, 1))
layer(np.sqrt(mh), 0.3 + 0.5 * mh, (mh > 0.05) * 1.0)

# 11 twill / fine suiting and silk slubs
tw = np.sin((x * 48 + y * 48) * 2 * np.pi) * 0.5 + 0.5; sl = pnoise(60, 91, 2)
layer(n01(tw * 0.6 + sl * 0.4), 0.5 + 0.08 * sl + 0.08 * (tw - 0.5))

# 12 quilting diamonds
q1 = np.abs(((x + y) * 6) % 1 - 0.5); q2 = np.abs(((x - y) * 6) % 1 - 0.5); qd = np.minimum(q1, q2)
layer(np.sqrt(np.clip(qd * 2.4, 0, 1)) * 0.9 + 0.1 * n01(pnoise(60, 95)), 0.35 + 0.25 * sstep(0, 0.15, qd), sstep(0.05, 0.0, qd))

# 13 fur strand noise for shells: R strand height, G random, B clump
r = np.random.default_rng(99); sn = r.random((N, N)); d, _, rv = cells(1400, 98)
strand = np.clip(1 - d[..., 0] / 0.016, 0, 1) * (0.45 + 0.55 * rv)
d3, _, rv3 = cells(120, 97)
layer(strand, rv, np.clip(1 - d3[..., 0] / 0.07, 0, 1))

# 14 felt
layer(n01(fbm(16, 4, 101) + pnoise(90, 102) * 0.5), 0.5 + 0.12 * fbm(10, 4, 103))

# 15 feather barbs
k = 4; fv = (y * k + np.abs(((x * k) % 1) - 0.5) * 0.8) % 1; fu = np.abs(((x * k + (np.floor(y * k) % 2) * 0.5) % 1) - 0.5)
barb = np.sin((y * 90 - fu * 60) * 2 * np.pi / 1.0 * 0.5) * 0.5 + 0.5
layer(n01(barb * 0.5 + pnoise(100, 111, 10) * 0.5), 0.5 + 0.1 * (barb - 0.5) + 0.1 * pnoise(50, 112, 6))

# 16 baked crumb: porous, lumpy, with fine cracks
d, _, rv = cells(700, 121); d2, _, _ = cells(160, 122); d3, _, _ = cells(30, 123)
pit = sstep(0.004, 0.02, d[..., 0] * (0.7 + 0.6 * rv)); lump = n01(1 - d2[..., 0])
wx = (x + 0.03 * pnoise(5, 124)) % 1; wy = (y + 0.03 * pnoise(5, 125)) % 1
r = np.random.default_rng(126); tc = cKDTree(r.random((22, 2)), boxsize=1); dc, _ = tc.query(np.stack([wx.ravel(), wy.ravel()], 1), 2); dc = dc.reshape(N, N, 2)
crack = sstep(0.0, 0.018, dc[..., 1] - dc[..., 0]) ; crack = np.maximum(crack, sstep(0.2, -0.6, fbm(4, 3, 127)))
hh = 0.35 * lump + 0.3 * pit + 0.35 * n01(fbm(10, 4, 128)) - 0.35 * (1 - crack)
layer(n01(ndimage.gaussian_filter(hh, 0.7, mode='wrap')), 0.5 + 0.16 * fbm(8, 4, 129) + 0.25 * (n01(hh) - 0.5))

# 17 wood grain along v
wg = pnoise(40, 131, 1.2); wg2 = pnoise(110, 132, 3); bend = pnoise(3, 133, 2)
ring = np.sin((x * 14 + bend * 0.5 + pnoise(6, 134, 1.5) * 0.15) * 2 * np.pi) * 0.5 + 0.5
layer(n01(ring * 0.5 + wg * 0.3 + wg2 * 0.25), 0.5 + 0.22 * (ring - 0.5) + 0.12 * wg + 0.08 * wg2)

# 18 bark: deep vertical furrows
d, _, rv = cells((14, 4), 141, 0.8, 1.0)
r = np.random.default_rng(142); pts = np.stack(np.meshgrid(np.arange(12), np.arange(4)), -1).reshape(-1, 2) + r.random((48, 2)) * 0.8; pts = pts / [12, 4]
tc = cKDTree(pts * [4, 1], boxsize=[4, 1]); wx = (x + 0.02 * pnoise(8, 143)) % 1; wy = (y + 0.02 * pnoise(8, 144)) % 1
d, i = tc.query(np.stack([wx.ravel() * 4, wy.ravel()], 1), 2); d = d.reshape(N, N, 2); rv = r.random(48)[i[:, 0]].reshape(N, N)
fur_ = sstep(0.0, 0.09, d[..., 1] - d[..., 0]); fib = pnoise(60, 145, 6)
layer(n01(fur_ * (0.7 + 0.3 * rv) + 0.15 * fib + 0.1 * fbm(12, 3, 146)), 0.25 + 0.4 * fur_ * (0.7 + 0.3 * rv) + 0.08 * fib)

# 19 overlapping scales, tips pointing toward +v
gx, gy = 8, 10; hh = np.zeros((N, N)); tt = np.zeros((N, N)); r = np.random.default_rng(151); rv = r.random((gy, gx))
for j in range(gy + 1, -2, -1):
    for i in range(-1, gx + 1):
        cx = (i + 0.5 * (j % 2)) / gx; cy = j / gy
        dx = (x - cx) * gx; dy = (y - cy) * gy
        q = np.hypot(dx * 1.0, np.maximum(dy, 0) * 0.85 + np.minimum(dy, 0) * 0.6)
        inside = (q < 0.72) & (dy > -1.2)
        val = np.clip(1 - (q / 0.72) ** 3, 0, 1) * (0.55 + 0.45 * sstep(-0.8, 0.6, dy)) + 0.08 * np.exp(-(dx / 0.08) ** 2)
        hh = np.where(inside, val, hh); tt = np.where(inside, 0.35 + 0.3 * rv[j % gy, i % gx] * 0.6 + 0.3 * val, tt)
hh = ndimage.gaussian_filter(hh, 1.0, mode='wrap')
layer(n01(hh + 0.03 * fbm(20, 3, 152)), tt + 0.05 * fbm(10, 3, 153))

# 20 sugar crystals
d, _, rv = cells(900, 161); cr = sstep(0.0, 0.012, d[..., 1] - d[..., 0])
layer(n01(cr * (0.4 + 0.6 * rv)), 0.35 + 0.3 * rv * cr + 0.1)

# 21 wicker
k = 8; u, v = x * k, y * k * 2; iu, iv = np.floor(u), np.floor(v); fu, fv = u - iu, v - iv
over = ((iu + iv) % 2 == 0)
strand = np.sin(np.pi * fv) ** 0.6 * np.where(over, 0.6 + 0.4 * np.sin(np.pi * fu), 0.35)
stake = np.where(~over, np.sin(np.pi * np.clip((fu - 0.3) / 0.4, 0, 1)) * 0.8, 0)
layer(n01(np.maximum(strand, stake) + 0.06 * pnoise(4, 171, 80)), 0.3 + 0.35 * np.maximum(strand, stake) + 0.06 * pnoise(4, 172, 60))

# 22 membrane veins
d, _, rv = cells(26, 181); d2, _, _ = cells(120, 182)
vein = sstep(0.012, 0.0, d[..., 1] - d[..., 0]); vein2 = sstep(0.008, 0.0, d2[..., 1] - d2[..., 0])
layer(n01(vein * 0.8 + vein2 * 0.3 + 0.3 * fbm(8, 4, 183)), 0.55 - 0.25 * vein - 0.1 * vein2 + 0.1 * fbm(6, 3, 184))

# 23 bubbles / pebbled amphibian skin
d, _, rv = cells(180, 191); d2, _, rv2 = cells(700, 192)
b1 = np.sqrt(np.clip(1 - (d[..., 0] / (0.02 + 0.025 * rv)) ** 2, 0, 1)); b2 = np.sqrt(np.clip(1 - (d2[..., 0] / (0.01 + 0.01 * rv2)) ** 2, 0, 1))
layer(n01(np.maximum(b1, b2 * 0.6) + 0.2 * fbm(8, 3, 193)), 0.45 + 0.15 * np.maximum(b1, b2) + 0.1 * fbm(6, 3, 194))

if __name__ == '__main__':
    img = np.concatenate(L, 0)
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'detail.webp'), quality=90, method=6)
    if not os.path.isdir('/tmp/bz'): sys.exit()
    sheet = np.concatenate([np.concatenate([np.repeat(l[..., :1], 3, 2) for l in L[i:i + 8]], 1) for i in (0, 8, 16)], 0)
    Image.fromarray((sheet * 255).astype(np.uint8)).save('/tmp/bz/detail.jpg')
    print(os.path.getsize(os.path.join(OUT, 'detail.webp')))
