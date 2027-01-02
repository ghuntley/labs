"""Close-up detail for skin and eyes on desktop tiers.
    python detail.py [skin] [eye]
"""
import sys
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from skin import save4, blur


def cells(n, k, seed, warp=None, stretch=(1.0, 1.0)):
    """Tileable cells: distance to the nearest and second nearest centre (in cell widths) and the cell's index."""
    rng = np.random.default_rng(seed)
    g = np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2)
    pts = (g + 0.1 + 0.8 * rng.random(g.shape)) / k * n
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    if warp is not None: xx, yy = xx + warp[0], yy + warp[1]
    q = np.stack([xx.ravel() % n, yy.ravel() % n], 1)
    d, i = cKDTree(pts, boxsize=n).query(q, k=2, workers=4)
    s = n / k
    return d[:, 0].reshape(n, n) / s, d[:, 1].reshape(n, n) / s, i[:, 0].reshape(n, n)


def micro(n=512):
    """Tileable relief of skin, about 2 cm across.
    Layer 0: R,G normal, B cavity, A mottling.  Layer 1: R,G normal of finer creased skin, B cavity, A speckle for roughness."""
    rng = np.random.default_rng(21)
    w = lambda f, a, s: ((fbm2(n, f, 3, s) - 0.5) * a, (fbm2(n, f, 3, s + 1) - 0.5) * a)
    # pores of uneven size and depth, each with a faint raised lip
    k = 26; d1, d2, i = cells(n, k, 3, w(8, 14, 10))
    size = rng.uniform(0.12, 0.26, k * k)[i]; depth = rng.uniform(0.3, 1.0, k * k)[i] * (rng.random(k * k)[i] > 0.15)
    pore = -np.exp(-(d1 / size) ** 2) * depth + 0.12 * np.exp(-((d1 - size * 1.6) / (size * 0.7)) ** 2) * depth
    # the net of fine furrows between them
    e1, e2, j = cells(n, 18, 4, w(6, 40, 20))
    net = -np.exp(-((e2 - e1) / 0.10) ** 2) * (0.3 + 0.7 * fbm2(n, 5, 2, 30))
    dome = np.clip((e2 - e1) * 1.5, 0, 1) * 0.25
    und = (fbm2(n, 6, 4, 31) - 0.5) * 0.8
    h = ndimage.gaussian_filter(pore + 0.35 * net + dome + und, 1.1, mode='wrap')
    nr = height_to_normal(h, 2.2, True)
    cav = np.clip(1 + 0.9 * np.minimum(h - ndimage.gaussian_filter(h, 5, mode='wrap'), 0), 0.3, 1)
    save4([nr[..., 0], nr[..., 1], cav, fbm2(n, 5, 4, 9)], 'skin/micro0.hi.webp', 92)

    # crossed furrows, as on the back of the hand and the neck
    yy, xx = np.mgrid[0:n, 0:n] / n
    def furrows(a, b, s, amt):
        ph = (xx * a + yy * b) + (fbm2(n, 4, 3, s) - 0.5) * 3.0
        f = np.abs((ph % 1) - 0.5) * 2
        return -np.exp(-(f / 0.16) ** 2) * ss(0.3, 0.7, fbm2(n, 6, 3, s + 5)) * amt
    f1, f2, _ = cells(n, 34, 5, w(8, 20, 40))
    h2 = furrows(14, 9, 50, 0.8) + furrows(-11, 12, 60, 0.6) + furrows(3, 20, 70, 0.4) - 0.3 * np.exp(-((f2 - f1) / 0.12) ** 2) + (fbm2(n, 8, 4, 80) - 0.5) * 0.6
    h2 = ndimage.gaussian_filter(h2, 1.0, mode='wrap')
    nr2 = height_to_normal(h2, 1.8, True)
    cav2 = np.clip(1 + 0.8 * np.minimum(h2 - ndimage.gaussian_filter(h2, 5, mode='wrap'), 0), 0.3, 1)
    sp = ndimage.gaussian_filter(rng.standard_normal((n, n)), 1.5, mode='wrap'); sp = np.clip(0.5 + sp / sp.std() * 0.2, 0, 1)
    save4([nr2[..., 0], nr2[..., 1], cav2, sp], 'skin/micro1.hi.webp', 92)


def eye(n=1024):
    """Same layout as skin.eye_tex, drawn from single fibres of the iris."""
    from strands import draw
    S = n * 2; rng = np.random.default_rng(8)
    c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r, th = np.hypot(u, v), np.arctan2(v, u)
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1); bend = 0.0
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        g = np.concatenate([g, g[:, :1]], 1)
        return ndimage.map_coordinates(g, [t * (nr - 1), ((th + bend + np.pi) / (2 * np.pi) % 1) * nt], order=1, mode='nearest')
    bend = 0.025 * polar(10, 40, 1.5, 2.5)
    wav = polar(4, 90, 0, 3.0); jag = polar(3, 160, 0, 1.0)
    base = polar(30, 300, 6, 1.2)
    # fibres laid in layers, wandering outward
    m, K = 2600, 24
    a0 = rng.uniform(0, 2 * np.pi, m); t0 = rng.uniform(-0.05, 0.5, m) * (rng.random(m) < 0.6); t1 = np.clip(t0 + rng.uniform(0.3, 1.0, m), 0, 1.05)
    tt = t0[:, None] + (t1 - t0)[:, None] * np.linspace(0, 1, K)[None]
    drift = np.cumsum(rng.normal(0, 0.004, (m, K)), 1)
    aa = a0[:, None] + drift + 0.03 * np.sin(tt * 9 + rng.uniform(0, 6, (m, 1)))
    rr = (PR + tt * (IR - PR)) * S
    P = np.stack([S / 2 + rr * np.cos(aa), S / 2 - rr * np.sin(aa)], -1)
    val = np.clip(rng.normal(0.5, 0.22, m), 0, 1)
    img, acc = draw(P, np.broadcast_to(val[:, None, None], (m, K, 3)), rng.uniform(1.0, 3.2, m) * n / 1024, rng.uniform(0.3, 0.8, m), S, S, taper=0.3, fade_in=0.2, fade_out=0.3)
    fib = (img[..., 0] - 0.5) * 2 * acc
    fib = fib / (fib[(r > PR) & (r < IR)].std() + 1e-6)
    inner = 1 - ss(0.18, 0.4, t + 0.1 * jag + 0.05 * wav)
    crypts = ss(0.3, 1.2, -polar(16, 80, 1.0, 1.2)) * ss(0.22, 0.36, t) * (1 - ss(0.55, 0.8, t))
    coll = np.exp(-((t - 0.30 - 0.06 * wav - 0.03 * jag) / 0.035) ** 2)
    furrows = sum(np.exp(-((t - q - 0.02 * wav) / 0.015) ** 2) for q in (0.66, 0.78, 0.88)) * ss(-0.5, 0.8, polar(3, 30, 0, 2))
    ruff = 1 - 0.6 * (1 - ss(0.0, 0.06, t))
    shade = (1 + 0.22 * fib + 0.15 * base) * (1 - 0.45 * crypts) * (1 + 0.2 * coll) * (1 - 0.15 * furrows) * ruff * (1 - 0.55 * ss(0.74, 1.0, t))
    shade = np.clip(shade, 0.05, 2.0) * 0.5
    # veins branching in from the corners
    paths, wids = [], []
    def walk(a, rad, w, stop, depth=0):
        pts = []; turn = 0.0
        while rad > stop:
            turn = 0.95 * turn + rng.normal(0, 0.0015); a += turn; rad -= 0.004
            pts.append((S / 2 + rad * S * np.cos(a), S / 2 - rad * S * np.sin(a)))
            if depth < 3 and rng.random() < 0.05: walk(a + rng.choice([-1, 1]) * 0.08, rad, w * 0.65, rad - rng.uniform(0.03, 0.1), depth + 1)
        if len(pts) > 2: paths.append(np.array(pts)); wids.append(w)
    for _ in range(60): walk(rng.choice([0, np.pi]) + rng.normal(0, 0.7), 0.5, rng.uniform(0.8, 2.2) * n / 1024, IR + rng.uniform(0.04, 0.14))
    L = max(len(p) for p in paths); Q = np.zeros((len(paths), L, 2))
    for i, p in enumerate(paths): Q[i, :len(p)] = p; Q[i, len(p):] = p[-1]
    _, veins = draw(Q, np.zeros((len(paths), L, 3)), np.array(wids), 0.8, S, S, lens=[len(p) for p in paths], taper=0.7, fade_in=0, fade_out=0.3)
    halo = blur(veins, 8); veins = np.clip(blur(veins, 1.0) * 0.8 + halo * 1.5, 0, 1) * ss(IR, IR + 0.08, r)
    out = np.stack([shade, inner, veins], -1).astype(np.float32)
    save_img(cv2.resize(out, (n, n), interpolation=cv2.INTER_AREA), 'skin/eye.hi.webp', 92)


if __name__ == '__main__':
    a = sys.argv[1:] or ['skin', 'eye']
    if 'skin' in a: micro()
    if 'eye' in a: eye()
