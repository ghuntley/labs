"""Tileable surface detail shared by every character. One layer per pattern:
R, G = normal x, y; B = height (drives albedo and roughness breakup)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdf import *
from geo import save
from scipy import ndimage
from scipy.spatial import cKDTree

N = 256
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N] / N


def fnoise(f, aniso=(1, 1), seed=None, beta=0.0):
    """Periodic band noise around frequency f (cycles per tile)."""
    r = np.random.default_rng(seed) if seed is not None else rng
    w = r.standard_normal((N, N)); F = np.fft.fft2(w)
    ky, kx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
    k = np.hypot(kx * aniso[0], ky * aniso[1])
    g = np.exp(-((k - f) / (f * 0.5)) ** 2) if not beta else 1 / (1 + (k / f) ** beta)
    o = np.real(np.fft.ifft2(F * g)); return (o - o.mean()) / (o.std() + 1e-9)


def fbm(f=4, o=4, aniso=(1, 1)):
    s = sum(fnoise(f * 2 ** i, aniso) / 1.8 ** i for i in range(o) if f * 2 ** i < N / 2); return s / s.std()


def worley(n, jit=1.0, aniso=(1, 1), warp=None, grid_=None):
    if grid_:
        gx, gy = grid_; P = np.array([((i + 0.5 * (j % 2) + 0.5) / gx, (j + 0.5) / gy) for j in range(gy) for i in range(gx)])
        P = (P + rng.uniform(-0.5, 0.5, P.shape) * jit / [gx, gy]) % 1
    else: P = rng.uniform(0, 1, (n, 2))
    T = np.concatenate([P + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]) * aniso
    ids = np.tile(rng.uniform(0, 1, len(P)), 9)
    q = np.stack([x, y], -1).reshape(-1, 2)
    if warp is not None: q = q + warp.reshape(-1, 2)
    d, i = cKDTree(T).query(q * aniso, k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), ids[i[:, 0]].reshape(N, N)


def warp(a, f=6): return np.stack([fnoise(f), fnoise(f)], -1) * a
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def nrm(a): a = a - a.min(); return a / (a.max() + 1e-9)


L = {}
def layer(f): L[f.__name__] = f; return f

@layer
def skin():
    d1, d2, i = worley(900); pores = sstep(0.0, 0.012, d1)
    e1, e2, _ = worley(160, warp=warp(0.01)); cr = sstep(0, 0.012, e2 - e1)
    return 0.5 * pores * (i > 0.3) + 0.25 * cr + 0.25 * fbm(6) + 0.5 * (i <= 0.3)

@layer
def cloth():
    k = 32; u, v = x * k, y * k; c = (np.floor(u) + np.floor(v)) % 2
    w = np.where(c > 0, np.sin(np.pi * (u % 1)) * (0.6 + 0.4 * np.sin(np.pi * (v % 1))), np.sin(np.pi * (v % 1)) * (0.6 + 0.4 * np.sin(np.pi * (u % 1))))
    return w * 0.6 + 0.25 * fnoise(24, (1, 6)) + 0.25 * fnoise(24, (6, 1)) + 0.3 * fbm(3)

@layer
def linen():
    k = 24; u = x * k + 0.15 * fnoise(8); v = y * k + 0.15 * fnoise(8); c = (np.floor(u) + np.floor(v)) % 2
    a = np.sin(np.pi * (u % 1)) ** 0.7; b = np.sin(np.pi * (v % 1)) ** 0.7
    slub = fnoise(20, (1, 8)) * 0.5 + fnoise(20, (8, 1)) * 0.5
    return np.where(c > 0, a, b) * 0.7 + 0.35 * slub + 0.3 * fbm(3)

@layer
def velvet():
    return 0.5 * fbm(4) + 0.35 * fnoise(60) + 0.3 * fnoise(10, (1, 3))

@layer
def leather():
    d1, d2, i = worley(500, warp=warp(0.006, 10)); cell = sstep(0, 0.02, d2 - d1)
    fold = np.abs(fbm(4, 3)); return cell * 0.5 + 0.5 * np.minimum(fold, 1) + 0.2 * i

@layer
def croc():
    # pebbled hide: rounded bumps of mixed size in loose rows
    d1, d2, i = worley(0, 0.7, grid_=(9, 11), warp=warp(0.012, 5))
    e = (d2 - d1); bump = np.sqrt(np.clip(e / 0.07, 0, 1))
    f1, f2, _ = worley(400); fine = sstep(0, 0.015, f2 - f1)
    return bump * (0.75 + 0.35 * i) + 0.08 * fine + 0.1 * fbm(4)

@layer
def metal():
    d1, _, i = worley(60); dent = sstep(0, 0.09, d1) * (i > 0.5) + (i <= 0.5)
    sc = np.zeros((N, N))
    for _ in range(40):
        p = rng.uniform(0, N, 2); a = rng.uniform(0, math.pi); l = rng.uniform(10, 60)
        t = np.arange(l); px = (p[0] + np.cos(a) * t).astype(int) % N; py = (p[1] + np.sin(a) * t).astype(int) % N; sc[py, px] = 1
    return 0.5 * blur(dent, 2) + 0.15 * fbm(5) - 0.5 * blur(sc, 0.6) + 0.05 * fnoise(50, (8, 1))

@layer
def hammered():
    d1, _, _ = worley(120); return blur(d1, 1.5) * 10 + 0.1 * fbm(6)

@layer
def hair():
    # strands run along v
    s = fnoise(48, (1, 12)) * 0.6 + fnoise(90, (1, 10)) * 0.4 + fnoise(14, (1, 6)) * 0.8
    sh = (fnoise(3) * 6).astype(float)
    return ndimage.map_coordinates(s, [y * N, x * N + sh], order=1, mode='grid-wrap')

@layer
def fur():
    s = fnoise(40, (1, 5)) + 0.7 * fnoise(80, (1, 5)) + 0.6 * fnoise(12, (1, 3))
    sh = fnoise(5) * 5
    return ndimage.map_coordinates(s, [y * N, x * N + sh], order=1, mode='grid-wrap')

@layer
def scale():
    # overlapping rounded scales in offset rows; rows advance along v
    k = 8; u, v = x * k, y * k
    out = np.zeros((N, N)); done = np.zeros((N, N), bool)
    row = np.floor(v)
    for dj in (-1, 0, 1):
        r = row + dj; off = (r % 2) * 0.5; cidx = np.floor(u - off + 0.5)
        for di in (-1, 0, 1):
            cx = cidx + di + off; cy = r
            dx, dy = u - cx, v - cy
            d = np.hypot(dx * 1.0, np.maximum(dy, 0) * 0.85 + np.minimum(dy, 0) * 0.3)
            ins = (d < 0.72) & (dy > -0.6) & ~done
            idv = ((cidx + di) % k * 7.13 + (r % k) * 3.71) % 1
            val = (1 - (d / 0.72) ** 3) * 0.7 + 0.3 * np.clip(dy + 0.3, 0, 1) + 0.15 * idv + 0.1 * np.exp(-(dx / 0.08) ** 2)
            out = np.where(ins, val, out); done |= ins
    return blur(out, 0.8) + 0.04 * fbm(16, 2)

@layer
def wood():
    g = fbm(3, 3, (1, 6)); r = np.sin((x * 10 + g * 0.5) * math.tau)
    return r * 0.4 + 0.5 * fnoise(60, (1, 12)) + 0.3 * g

@layer
def pores():
    return fbm(8) * 0.6 + fnoise(50) * 0.4

@layer
def membrane():
    d1, d2, _ = worley(14, warp=warp(0.03, 4)); v1 = 1 - sstep(0, 0.02, d2 - d1)
    e1, e2, _ = worley(70, warp=warp(0.015, 8)); v2 = 1 - sstep(0, 0.012, e2 - e1)
    return v1 + 0.4 * v2 + 0.3 * fbm(5) + 0.3 * fnoise(20, (1, 4))

@layer
def mail():
    out = np.zeros((N, N))
    kk = 16; vv = y * kk; rr = np.floor(vv)
    for dj in (-1, 0, 1):
        r = rr + dj; uu = x * 12 - (r % 2) * 0.5
        for di in (-1, 0, 1):
            cx = np.floor(uu) + di + 0.5; dx = (uu - cx) / 12 * 16; dy = vv - (r + 0.5)
            d = np.abs(np.hypot(dx, dy) - 0.62); out = np.maximum(out, np.sqrt(np.clip(1 - (d / 0.2) ** 2, 0, 1)) * (0.8 + 0.2 * np.sign(dx)))
    return out

@layer
def brocade():
    # damask: mirrored scrolling motif on a half-drop lattice
    def motif(u, v):
        au = np.abs(u); r = np.hypot(au, v); a = np.arctan2(v, au)
        petal = sstep(0.02, -0.02, r - (0.16 + 0.07 * np.cos(a * 5)))
        core = sstep(0.02, -0.02, np.abs(r - 0.08) - 0.012)
        # ogee frame
        fr = np.abs(au - 0.36 * np.cos(np.clip(v / 0.5, -1, 1) * math.pi / 2) ** 0.8)
        frame_ = sstep(0.03, 0.01, fr) * (np.abs(v) < 0.5)
        # curls
        cu, cv = au - 0.2, v - 0.27; cr = np.hypot(cu, cv); ca = np.arctan2(cv, cu)
        curl = sstep(0.025, 0.008, np.abs(cr - (0.05 + 0.012 * ca))) * (cr < 0.11)
        cu2, cv2 = au - 0.2, -v - 0.27; cr2 = np.hypot(cu2, cv2); ca2 = np.arctan2(cv2, cu2)
        curl2 = sstep(0.025, 0.008, np.abs(cr2 - (0.05 + 0.012 * ca2))) * (cr2 < 0.11)
        leaf = sstep(0.02, 0, np.hypot((au - 0.27) * 1.0, v * 2.5) - 0.07)
        return np.clip(petal - core + frame_ + curl + curl2 + leaf, 0, 1)
    u = (x * 2) % 1 - 0.5; v = (y * 2 + 0.5 * (np.floor(x * 2) % 2)) % 1 - 0.5
    m = motif(u * 1.0, v * 1.0)
    tw = np.sin((x + y) * 64 * math.tau) * 0.5 + 0.5
    return blur(m, 0.7) * 0.85 + 0.1 * tw + 0.05 * fnoise(8)

@layer
def straw():
    s = fnoise(30, (1, 10)); return np.abs(s) * -1 + 0.4 * fnoise(70, (1, 8)) + 0.3 * fbm(4)

@layer
def cookie():
    d1, d2, i = worley(300); pits = sstep(0.004, 0.02, d1) + (i > 0.6)
    e1, e2, _ = worley(18, warp=warp(0.03, 6)); crack = sstep(0, 0.015, e2 - e1)
    return np.minimum(pits, 1) * 0.4 + 0.5 * fbm(6) + 0.4 * np.maximum(crack, sstep(0, 1, fnoise(4)))

@layer
def rope():
    t = (x * 3 + y * 6) % 1; return np.sin(np.pi * t) ** 0.6 + 0.12 * np.sin((x * 24 - y * 12) * math.tau) + 0.1 * fnoise(40)

@layer
def horn():
    return np.sin((y * 14 + 0.3 * fnoise(3)) * math.tau) * 0.4 + 0.5 * fnoise(30, (1, 8)) + 0.3 * fbm(4)

@layer
def knit():
    k = 12; u = (x * k) % 1 - 0.5; v = (y * k * 1.5 + np.abs(u) * 1.2) % 1
    return np.sin(np.pi * v) * np.sin(np.pi * np.clip(np.abs(u) * 2, 0, 1)) ** 0.5 + 0.15 * fnoise(50)

@layer
def plaid():
    def band(t): t = (t * 2) % 1; return 0.5 * (np.abs(t - 0.25) < 0.12) + 0.35 * (np.abs(t - 0.7) < 0.03) + 0.35 * (np.abs(t - 0.8) < 0.015)
    tw = ((np.floor(x * 128) + np.floor(y * 128)) % 4 < 2)
    return blur(np.where(tw, band(x) * 0.7 + band(y) * 0.3, band(y) * 0.7 + band(x) * 0.3) + 0, 0.6) + 0.08 * fnoise(40)

@layer
def lace():
    u = (x * 6) % 1 - 0.5; v = (y * 6) % 1 - 0.5; r = np.hypot(u, v); a = np.arctan2(v, u)
    fl = sstep(0.06, 0.0, np.abs(r - 0.25 - 0.1 * np.cos(6 * a)))
    return np.maximum(fl, 0.5 * sstep(0.1, 0.03, np.abs(((x * 24 + y * 24) % 1) - 0.5))) + sstep(0.1, 0.06, r)

@layer
def mud():
    d1, _, i = worley(40); return fbm(4) + 0.8 * np.exp(-(d1 / 0.05) ** 2) * (i > 0.4)

@layer
def feather():
    k = 6; v = y * k; r = np.floor(v); out = np.zeros((N, N)); done = np.zeros((N, N), bool)
    for dj in (-1, 0, 1):
        rr = r + dj; u = x * k - (rr % 2) * 0.5; c = np.floor(u); dx = u - c - 0.5; dy = v - rr
        d = np.hypot(dx * 1.1, np.maximum(dy - 0.3, 0)); ins = (d < 0.55) & (dy > -0.5) & ~done
        out = np.where(ins, 0.4 + 0.5 * dy + 0.08 * np.sin((dy * 14 - np.abs(dx) * 14) * math.tau) - 0.2 * np.exp(-(dx / 0.03) ** 2), out); done |= ins
    return out

@layer
def stone():
    return fbm(4, 5) + 0.5 * np.abs(fnoise(10))

@layer
def grime():
    return fbm(3, 5)


@layer
def hide():
    # Dragon hide: plump, slightly irregular overlapping scales with a soft keel. Rows advance along v.
    k = 8; w = warp(0.012, 4); u, v = (x + w[..., 0]) * k, (y + w[..., 1]) * k
    out = np.zeros((N, N)); done = np.zeros((N, N), bool); row = np.floor(v)
    for dj in (-1, 0, 1):
        r = row + dj; off = (r % 2) * 0.5; cidx = np.floor(u - off + 0.5)
        for di in (-1, 0, 1):
            idv = ((cidx + di) % k * 7.13 + (r % k) * 3.71) % 1; idw = (idv * 13.7) % 1
            cx = cidx + di + off + (idw - 0.5) * 0.15; cy = r + (idv - 0.5) * 0.15
            dx, dy = u - cx, v - cy; R_ = 0.74 + 0.08 * (idw - 0.5)
            d = np.hypot(dx, np.maximum(dy, 0) * 0.9 + np.minimum(dy, 0) * 0.35)
            ins = (d < R_) & (dy > -0.7) & ~done
            dome = np.sqrt(np.clip(1 - (d / R_) ** 2.5, 0, 1))
            val = dome * 0.55 + 0.35 * np.clip(dy + 0.4, 0, 1.1) + 0.12 * idv + 0.06 * np.exp(-(dx / 0.12) ** 2)
            out = np.where(ins, val, out); done |= ins
    return blur(out, 1.0) + 0.03 * fbm(20, 2)

ORDER = ['skin', 'cloth', 'linen', 'velvet', 'leather', 'croc', 'metal', 'hammered', 'hair', 'fur', 'scale', 'wood', 'pores', 'membrane', 'mail', 'brocade',
         'straw', 'cookie', 'rope', 'horn', 'knit', 'plaid', 'lace', 'mud', 'feather', 'stone', 'grime', 'hide']
STRENGTH = dict(skin=1.2, cloth=1.5, linen=2.0, velvet=0.8, leather=1.6, croc=5, metal=2.5, hammered=2, hair=2.5, fur=2.5, scale=5, wood=1.5, pores=1, membrane=2.5,
                mail=5, brocade=2, straw=2.5, cookie=3, rope=5, horn=2, knit=4, plaid=0.8, lace=2, mud=3, feather=3, stone=3, grime=1, hide=4.5)


def build(out):
    tiles = []
    for name in ORDER:
        h = nrm(L[name]().astype(float))
        s = STRENGTH[name]
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
        n = unit(np.stack([-dx, -dy, np.ones_like(h)], -1))
        tiles.append(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, h], -1))
    save(out, np.concatenate(tiles, 0), 90)
    return tiles


if __name__ == '__main__':
    from model import GAME
    t = build(os.path.join(GAME, 'assets/heroes/detail.webp'))
    print(os.path.getsize(os.path.join(GAME, 'assets/heroes/detail.webp')) // 1024, 'KiB', len(t))
    if len(sys.argv) > 1:
        rows = [np.concatenate([np.repeat(q[..., 2:], 3, 2) for q in (t + [t[0]] * 9)[i * 9:i * 9 + 9]], 1) for i in range(3)]
        save('/tmp/cast/out/detail.png', np.concatenate(rows, 0))
