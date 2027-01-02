# Bakes the flipbooks used for smoke, steam and fire.
#   python tests/neuromancer/art/fx.py [outdir]
# smoke.webp  8x8 frames: R density, G light from the right, B light from above
# smoke2.webp 8x8 frames: R light from the left, G light from below, B light from the front
# fire.webp   8x8 frames, looping: R heat, G soot, B a second, offset flame
import sys, os
import numpy as np
from scipy import ndimage as nd
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../../games/neuromancer/assets/fx')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
N, S = 8, 128

def atlas(frames):
    A = np.zeros((N * S, N * S, 3), np.float32)
    for i, f in enumerate(frames):
        A[(i // N) * S:(i // N + 1) * S, (i % N) * S:(i % N + 1) * S] = f
    return A

def save(A, name, q=88):
    Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)

def noise3(n, cells, seed):
    r = np.random.default_rng(seed).random((cells,) * 3).astype(np.float32)
    z = nd.zoom(np.tile(r, (1, 1, 1)), n / cells, order=3, mode='grid-wrap', grid_mode=True)
    return z[:n, :n, :n]

def fbm3(n, seed, base=4, oct=4):
    v = np.zeros((n,) * 3, np.float32); a = 1; t = 0
    for o in range(oct):
        v += a * noise3(n, base << o, seed + o); t += a; a *= 0.5
    v /= t
    return (v - v.min()) / (v.max() - v.min())

def worley3(n, cells, seed):
    # billowy cellular noise, tileable
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(*[np.arange(cells)] * 3, indexing='ij'), -1).reshape(-1, 3) + r.random((cells ** 3, 3))) / cells
    m = np.ones((n,) * 3, bool)
    idx = (pts * n).astype(int) % n
    m[idx[:, 0], idx[:, 1], idx[:, 2]] = False
    big = np.tile(m, (3, 3, 3))
    d = nd.distance_transform_edt(big)[n:2 * n, n:2 * n, n:2 * n].astype(np.float32)
    return 1 - np.clip(d / (n / cells), 0, 1)

def smoke():
    n = 64
    W = 0.55 * worley3(n, 4, 1) + 0.3 * worley3(n, 8, 2) + 0.15 * worley3(n, 14, 3)
    F = fbm3(n, 10, 4, 4)
    D = np.stack([fbm3(n, 20 + i * 7, 3, 2) - 0.5 for i in range(3)])
    g = np.stack(np.meshgrid(*[np.arange(n, dtype=np.float32)] * 3, indexing='ij'))  # x, y(up), z(depth)
    c = (g / (n - 1)) * 2 - 1
    rad = np.sqrt((c ** 2).sum(0))
    blobs = [(rng.normal(0, 0.25, 3), rng.uniform(0.35, 0.5)) for _ in range(8)] + [(np.zeros(3), 0.62)]
    A, B = [], []
    smp = lambda vol, q: nd.map_coordinates(vol, q % n, order=1, mode='grid-wrap')
    for i in range(N * N):
        t = i / (N * N - 1)
        grow = 0.85 + 0.4 * (1 - (1 - t) ** 2)
        q = c / grow + D * (0.3 + 0.5 * t)
        base = np.zeros((n,) * 3, np.float32)
        for o, r in blobs:
            o2 = o * (0.8 + 0.5 * t)
            base = np.maximum(base, 1 - np.sqrt(((q - o2[:, None, None, None]) ** 2).sum(0)) / (r * 1.3))
        # the billows roll outward as the puff grows
        k = (g - n / 2) / grow + n / 2 + D * n * 0.3 * t
        w = smp(W, k + np.array([6, -12, 4], np.float32)[:, None, None, None] * t)
        f = smp(F, k * 1.0 + np.array([-8, 10, -6], np.float32)[:, None, None, None] * t)
        er = 0.12 + 0.5 * t ** 1.2
        d = np.clip((base * 1.2 + (w - 0.5) * 0.9 + (f - 0.5) * 0.9 - er) * 1.8, 0, 1)
        d *= np.clip(base * 4, 0, 1) * np.clip((0.95 - rad) * 4, 0, 1)
        d = d * (0.26 - 0.19 * t)
        def shade(axis, sgn):
            x = d if sgn < 0 else np.flip(d, axis)  # light travelling toward +axis when sgn<0 (comes from -)
            acc = np.cumsum(x, axis) - x
            L = np.exp(-acc * 0.4) * 0.75 + np.exp(-acc * 0.1) * 0.25
            return L if sgn < 0 else np.flip(L, axis)
        a = 1 - np.exp(-d)
        T = np.cumprod(1 - a, 2); T = np.concatenate([np.ones((n, n, 1), np.float32), T[:, :, :-1]], 2)
        wgt = T * a; tot = wgt.sum(2)
        img = lambda L: (L * wgt).sum(2) / np.maximum(tot, 1e-3)
        # image rows run downward, columns to the right
        tr = lambda m: m.T[::-1]
        right, left, top, bot, front = img(shade(0, 1)), img(shade(0, -1)), img(shade(1, 1)), img(shade(1, -1)), img(shade(2, -1))
        up = lambda m: nd.zoom(tr(m), S / n, order=1)
        fill = lambda m: np.where(tot > 1e-3, m, 0.6)
        A.append(np.stack([up(tot), up(fill(right)), up(fill(top))], -1))
        B.append(np.stack([up(fill(left)), up(fill(bot)), up(fill(front))], -1))
    save(atlas(A), 'smoke'); save(atlas(B), 'smoke2', 80)

# ---- flames: turbulence carried upward and eaten away with height, looping seamlessly
def tile2(h, w, cy, cx, seed, oct=4):
    r = np.random.default_rng(seed); v = np.zeros((h, w), np.float32); a = 1; t = 0
    for o in range(oct):
        g = r.random((cy << o, cx << o)).astype(np.float32)
        v += a * nd.zoom(g, (h / (cy << o), w / (cx << o)), order=3, mode='grid-wrap', grid_mode=True); t += a; a *= 0.55
    v /= t
    return (v - v.mean()) / v.std()

def flame(seed):
    H = S * 2
    n1, n2, n3 = tile2(H, S, 4, 4, seed), tile2(H, S, 6, 8, seed + 1), tile2(H, S, 8, 12, seed + 2)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u = (xx / (S - 1)) * 2 - 1; v = 1 - (yy / (S - 1) - 0.06) / 0.86   # 0 at the base, 1 at the top
    r = np.random.default_rng(seed)
    tongues = [(r.uniform(-0.42, 0.42), r.uniform(0.16, 0.3), r.uniform(0.45, 1.0), r.uniform(0, 6.28), r.integers(1, 4)) for _ in range(7)]
    tongues.append((0, 0.34, 1.0, 0, 2))
    out = []
    for i in range(N * N):
        t = i / (N * N)
        def smp(n, sp, ox=0, oy=0):
            return nd.map_coordinates(n, [(yy + oy + t * H * sp) % H, (xx + ox) % S], order=1, mode='grid-wrap')
        w1, w2 = smp(n1, 1), smp(n2, 1, 40)
        d = smp(n3, 2, w1 * 10 * (0.3 + v), w2 * 8)
        e = smp(n2, 1, w1 * 14, 30)
        vv = np.clip(v, 0, 1.2)
        uu = u + (w1 * 0.16 + w2 * 0.06) * vv
        body = np.zeros_like(u)
        for (cx, wd, ht, ph, k) in tongues:
            h = ht * (0.78 + 0.22 * np.sin(t * 6.2832 * k + ph))
            q = np.clip(vv / h, 0, 1.5)
            width = wd * np.clip(1 - q, 0, 1) ** 0.8 + 1e-3
            c = cx * (1 - 0.5 * np.clip(q, 0, 1))
            body = np.maximum(body, np.clip(1 - np.abs(uu - c) / width, 0, 1) * np.clip(1.2 - q, 0, 1))
        env = np.clip(1 - np.abs(uu) / (0.62 * np.clip(1.05 - vv, 0.05, 1) ** 0.7 + 0.05), 0, 1) * np.clip(1.1 - vv, 0, 1)
        near = np.clip(nd.gaussian_filter(np.maximum(body, env * 0.5), 5) * 3, 0, 1)
        heat = np.maximum(body, env * 0.75) * 1.3 + (d * 0.3 + e * 0.28) * (0.2 + vv * 1.2) * near - 0.1 - vv * 0.3
        foot = np.clip((v - 0.02 - 0.1 * np.abs(u) ** 1.5 + e * 0.02) * 9, 0, 1)
        heat = np.clip(heat, 0, 1) * foot
        heat = nd.gaussian_filter(heat, 0.7)
        col = np.clip(1 - np.abs(uu) / (0.3 + vv * 0.4), 0, 1) * np.clip((vv - 0.3) * 2, 0, 1) * np.clip((1.05 - v) * 3, 0, 1)
        soot = np.clip(col * (0.5 + 0.5 * e) - heat, 0, 1)
        out.append((heat, soot))
    return out

def fire():
    a, b = flame(3), flame(11)
    yy, xx = np.mgrid[0:S, 0:S] / (S - 1)
    m = np.clip(np.minimum.reduce([xx, 1 - xx, yy, 1 - yy]) * 12, 0, 1)
    save(atlas([np.stack([t * m, d * m, t2 * m], -1) for (t, d), (t2, _) in zip(a, b)]), 'fire')

if __name__ == '__main__':
    which = sys.argv[2] if len(sys.argv) > 2 else 'smoke,fire'
    if 'fire' in which: fire()
    if 'smoke' in which: smoke()
