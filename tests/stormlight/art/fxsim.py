"""Bakes flipbooks of fire, explosions and smoke from a small fluid simulation.
   python fxsim.py [OUTDIR] [only]
Writes fx_fire.webp (8x16 cells: 64 frames of a looping flame, 64 of a fireball; R heat, G soot, B light from above)
and fx_smoke.webp (8x8 cells: 32 frames of a billow, 32 of a thin wisp; R light from above, G from the right, B density).
"""
import sys, os, numpy as np
from scipy import ndimage as nd
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../../games/stormlight/assets/fx')
ONLY = sys.argv[2] if len(sys.argv) > 2 else ''
os.makedirs(OUT, exist_ok=True)

class Sim:
    def __init__(s, w, h, seed):
        s.w, s.h = w, h; s.R = np.random.default_rng(seed)
        s.u = np.zeros((h, w), np.float32); s.v = np.zeros((h, w), np.float32)
        s.y, s.x = np.mgrid[0:h, 0:w].astype(np.float32)
        ky = np.fft.fftfreq(h)[:, None]; kx = np.fft.rfftfreq(w)[None, :]
        s.k2 = (4 - 2 * np.cos(2 * np.pi * kx) - 2 * np.cos(2 * np.pi * ky)); s.k2[0, 0] = 1
    def noise(s, scale):
        n = nd.gaussian_filter(s.R.standard_normal((s.h, s.w)).astype(np.float32), scale, mode='wrap'); return n / (n.std() + 1e-9)
    def adv(s, f, dt, u=None, v=None):
        u = s.u if u is None else u; v = s.v if v is None else v
        return nd.map_coordinates(f, [s.y - v * dt, s.x - u * dt], order=1, mode='constant')
    def mac(s, f, dt):
        a = s.adv(f, dt); b = nd.map_coordinates(a, [s.y + s.v * dt, s.x + s.u * dt], order=1, mode='constant')
        r = a + 0.5 * (f - b)
        return np.clip(r, nd.minimum_filter(a, 3), nd.maximum_filter(a, 3))
    def project(s, src=0):
        d = (np.roll(s.u, -1, 1) - np.roll(s.u, 1, 1) + np.roll(s.v, -1, 0) - np.roll(s.v, 1, 0)) * 0.5 - src
        p = np.fft.irfft2(-np.fft.rfft2(d) / s.k2, s=d.shape).astype(np.float32)
        s.u -= (np.roll(p, -1, 1) - np.roll(p, 1, 1)) * 0.5; s.v -= (np.roll(p, -1, 0) - np.roll(p, 1, 0)) * 0.5
    def confine(s, e, dt):
        w = (np.roll(s.v, -1, 1) - np.roll(s.v, 1, 1) - np.roll(s.u, -1, 0) + np.roll(s.u, 1, 0)) * 0.5
        a = np.abs(w); gy, gx = np.gradient(a); l = np.sqrt(gx * gx + gy * gy) + 1e-5
        s.u += e * dt * (gy / l) * w; s.v -= e * dt * (gx / l) * w
    def step(s, dt, e, src=0):
        s.confine(e, dt); s.project(src)
        s.u, s.v = s.adv(s.u, dt), s.adv(s.v, dt); s.project(src)

def window(w, h, m=0.08):
    y, x = np.mgrid[0:h, 0:w]; f = lambda t: np.clip(np.minimum(t, 1 - t) / m, 0, 1)
    k = f(x / (w - 1)) * f(y / (h - 1)); return (k * k * (3 - 2 * k)).astype(np.float32)

def sheet(frames, cols, name, q=88):
    h, w = frames[0].shape[:2]; rows = (len(frames) + cols - 1) // cols
    A = np.zeros((rows * h, cols * w, 3), np.uint8)
    for i, f in enumerate(frames): A[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = (np.clip(f, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(A).save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')

def flame(N=192, F=64):
    s = Sim(N, N, 3); T = np.zeros((N, N), np.float32); X = (s.x - N / 2) / N; Y = 1 - s.y / N
    base = np.exp(-((X / 0.19) ** 2 + ((Y - 0.13) / 0.07) ** 2)); nz = s.noise(4.5) * 0.7 + s.noise(2.2) * 0.5; nz2 = s.noise(8)
    out = []; win = window(N, N, 0.1)
    for i in range(100 + (F + 16) * 2):
        n = np.roll(nz, -i * 3, 0); m = np.roll(nz2, -i * 2, 0)
        T = np.maximum(T, np.clip(base * np.clip(0.9 + 0.8 * n, 0, 2) * 1.4, 0, 1.15))
        s.v -= T * 1.1; s.u -= X * 2.6 * (Y < 0.7)
        s.u += m * 0.35 * T; s.v += n * 0.3 * T
        s.u *= 0.95; s.v *= 0.97
        s.step(1.0, 0.45); T = s.mac(T, 1.0)
        T = np.maximum(T - 0.02 - 0.016 * np.clip(n + 1, 0, 3) * (0.35 + Y * 2.2), 0)
        if i >= 100 and i % 2 == 0: out.append(T.copy())
    fr = []
    for i in range(F):
        t = out[i] if i >= 16 else out[i] * (i / 16) + out[F + i] * (1 - i / 16)
        heat = np.clip(t, 0, 1) * win * np.clip((0.95 - Y) / 0.3, 0, 1)
        fr.append(np.dstack([heat, np.zeros_like(heat), np.zeros_like(heat)]))
    return fr

# Billows are volumes: a warped body carved by rolling 3D noise and marched through.
from multiprocessing import Pool
from scipy.spatial import cKDTree
G = 128
def norm(n): return ((n - n.mean()) / n.std()).astype(np.float32)
def gauss(R, sc, shape=(G, G, G)):
    return norm(nd.gaussian_filter(R.standard_normal(shape).astype(np.float32), sc, mode='wrap'))
def fbm3(seed, scales=((10, 1), (5, 0.6), (2.5, 0.35), (1.2, 0.2))):
    R = np.random.default_rng(seed); return norm(sum(w * gauss(R, sc) for sc, w in scales))
def billow3(seed, cells=((5, 1), (10, 0.55), (20, 0.3), (36, 0.15))):
    """Inverted Worley noise: rounded lobes with creases between them."""
    R = np.random.default_rng(seed); acc = np.zeros((G, G, G), np.float32)
    for c, w in cells:
        d = cKDTree(R.random((c ** 3, 3)) * G, boxsize=G).query(PTS, workers=4)[0].reshape(G, G, G).astype(np.float32)
        acc += w * norm(np.sqrt(np.clip(1 - d / (G / c * 0.9), 0, 1)))
    return norm(acc)
gz, gy, gx = np.mgrid[0:G, 0:G, 0:G].astype(np.float32)
cx, cy, cz = [(a - G / 2 + 0.5) / (G / 2) for a in (gx, gy, gz)]; cy = -cy
rad = np.sqrt(cx ** 2 + cy ** 2 + cz ** 2); PTS = np.stack([gz.ravel(), gy.ravel(), gx.ravel()], 1)

def samp(N3, z, y, x): return nd.map_coordinates(N3, [z, y, x], order=1, mode='wrap')
def through(D, axis, rev, k):
    d = np.flip(D, axis) if rev else D
    tr = np.exp(-np.cumsum(d, axis) * k)
    return np.flip(tr, axis) if rev else tr
def march(D, E, k):
    a = 1 - np.exp(-D * k); tr = np.cumprod(1 - a, 0); tr = np.concatenate([np.ones_like(tr[:1]), tr[:-1]])
    return (E * a * tr).sum(0), 1 - (tr[-1] * (1 - a[-1]))
def up(img, N): return np.dstack([np.clip(nd.zoom(img[..., c], N / G, order=3), 0, 1) for c in range(img.shape[2])])
edge = np.clip((0.98 - rad) / 0.25, 0, 1)
S = {}

def body(t, grow, warp, rise, swirl):
    """Noise in a frame that expands, twists and is folded by slow currents."""
    a = swirl * t; c, s = np.cos(a), np.sin(a)
    x, z = (cx * c - cz * s) / grow, (cx * s + cz * c) / grow; y = (cy - rise) / grow
    Z, Y, X = z * G / 2 + G / 2, -y * G / 2 + G / 2 + t * 10, x * G / 2 + G / 2
    w = warp * G / 2
    W = [samp(S['w'][i], Z + t * 6, Y + t * 8, X) * w for i in range(3)]
    return samp(S['a'], Z + W[0], Y + W[1], X + W[2]), samp(S['b'], Z + W[0] * 0.6 + 40, Y + W[1] * 0.6 + t * 12, X + W[2] * 0.6), samp(S['c'], Z + W[0] * 1.5, Y + W[1] * 1.5, X + W[2] * 1.5)

def setup(seed):
    R = np.random.default_rng(seed + 100)
    S.update(a=billow3(seed), b=fbm3(seed + 1), c=fbm3(seed + 2, ((18, 1), (9, 0.4))), w=[gauss(R, 11) for _ in range(3)])

def fire_frame(args):
    i, F, N = args; t = i / (F - 1); g = 0.5 + 0.5 * (1 - (1 - min(1, t * 2.5)) ** 3)
    n, m, c = body(t, g * (1 + 0.12 * t), 0.06 + 0.08 * t, 0.12 * t, 0.5)
    r = np.sqrt(cx ** 2 + (cy - 0.12 * t) ** 2 + cz ** 2) / (0.62 * g)
    f = (1 - r) * 1.8 + c * 0.25 + n * 0.4 + m * 0.12
    D = np.clip((f - max(0, t - 0.5) * 1.4) * 2.5, 0, 1) * edge
    # creases between lobes stay hot longest; the outer skin cools to soot
    cool = 0.05 + t * 2.2
    heat = np.clip(1.35 + (1 - r) * 0.5 - n * 0.38 + m * 0.22 - cool, 0, 1) * np.clip(f * 3 + 0.2, 0, 1)
    H, a = march(D, heat, 0.12); H = H / np.maximum(a, 1e-3)
    H = np.maximum(H, (heat * np.exp(-np.cumsum(D, 0) * 0.035)).max(0) * 0.85)
    L, _ = march(D, through(D, 1, False, 0.08), 0.12); L = np.where(a < 0.02, 0.8, L / np.maximum(a, 0.02))
    fade = np.clip((1 - t) * 3.5, 0, 1)
    return up(np.dstack([H * np.minimum(1, a * 1.3) * fade, a * fade, L]), N)

def puff_frame(args):
    i, F, N, thin = args; t = i / (F - 1)
    n, m, c = body(t, 1 + 0.15 * t, (0.16 if thin else 0.08) + 0.06 * t, 0.06 * t, 0.5)
    r = np.sqrt(cx ** 2 + ((cy - 0.06 * t) * 1.1) ** 2 + cz ** 2) / 0.66
    if thin:
        f = (1 - r) * 1.0 + c * 0.45 + m * 0.35 + n * 0.1 - t * 0.3
        D = np.clip(f * 0.9, 0, 1) * 0.5 * edge; k, kl = 0.07, 0.06
    else:
        f = (1 - r) * 1.8 + c * 0.3 + n * 0.45 + m * 0.15 - t * 0.4
        D = np.clip(f * 1.8, 0, 1) * edge; k, kl = 0.12, 0.09
    top, a = march(D, through(D, 1, False, kl), k); side, _ = march(D, through(D, 2, True, kl), k)
    fix = lambda v: np.where(a < 0.02, 0.8, v / np.maximum(a, 0.02))
    return up(np.dstack([fix(top), fix(side), a]), N)

def fireball(N=192, F=64):
    setup(4)
    with Pool(4) as p: return p.map(fire_frame, [(i, F, N) for i in range(F)])
def puff(N=256, F=32, seed=5, thin=False):
    setup(seed)
    with Pool(4) as p: return p.map(puff_frame, [(i, F, N, thin) for i in range(F)])

if not ONLY or 'fire' in ONLY: sheet(flame() + fireball(), 8, 'fx_fire')
if not ONLY or 'smoke' in ONLY: sheet(puff() + puff(seed=9, thin=True), 8, 'fx_smoke')
