"""Bakes the textures used by games/dark-city/js/fx into games/dark-city/assets/fx.
   python3 tests/dark-city/fx/bake.py [noise smoke fire water detail]
Needs numpy, scipy and Pillow. Everything is procedural and seeded."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(__file__), '../../../games/dark-city/assets/fx')
os.makedirs(OUT, exist_ok=True)


def save(name, a, q=90, lossless=False):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    p = os.path.join(OUT, name + '.webp')
    Image.fromarray(a).save(p, quality=q, method=6, lossless=lossless, exact=True)
    print(name, a.shape, os.path.getsize(p) // 1024, 'K')


def norm(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi])
    return np.clip((a - l) / (h - l + 1e-9), 0, 1)


def spectral(n, beta, seed, fmin=1, fmax=1e9, shape=None):
    """Tileable noise with a 1/f^beta spectrum."""
    shape = shape or (n, n)
    r = np.random.default_rng(seed)
    f = np.meshgrid(*[np.fft.fftfreq(s) * s for s in shape], indexing='ij')
    k = np.sqrt(sum(x ** 2 for x in f))
    amp = np.where((k >= fmin) & (k <= fmax), 1 / np.maximum(k, 1) ** beta, 0)
    ph = r.standard_normal(shape) + 1j * r.standard_normal(shape)
    return np.real(np.fft.ifftn(amp * ph))


def worley(n, cells, seed, jitter=1.0):
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(range(cells), range(cells), indexing='ij'), -1) + 0.5 + (r.random((cells, cells, 2)) - 0.5) * jitter) / cells
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
    ci, cj = (y * cells).astype(int), (x * cells).astype(int)
    f1 = np.full((n, n), 9.0); f2 = f1.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            p = pts[(ci + di) % cells, (cj + dj) % cells]
            d = p - np.stack([y, x], -1); d -= np.round(d)
            d = np.sqrt((d ** 2).sum(-1)) * cells
            f2 = np.where(d < f1, f1, np.minimum(f2, d)); f1 = np.minimum(f1, d)
    return f1, f2


def warp(a, dx, dy):
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(float)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')


def noise():
    n = 512
    a = norm(spectral(n, 1.6, 1, 3))
    b = norm(spectral(n, 1.3, 2, 5))
    f1, f2 = worley(n, 10, 3)
    w1, w2 = spectral(n, 1.8, 4, 2) , spectral(n, 1.8, 5, 2)
    c = norm(warp(f2 - f1, w1 / w1.std() * 9, w2 / w2.std() * 9))
    save('noise', np.stack([a, b, c], -1), 92)


# ------------------------------------------------------------------ smoke
def worley3(n, cells, seed):
    r = np.random.default_rng(seed)
    g = np.stack(np.meshgrid(*[range(cells)] * 3, indexing='ij'), -1)
    pts = (g + r.random((cells, cells, cells, 3))) / cells
    c = (np.mgrid[0:n, 0:n, 0:n] + 0.5) / n
    ci = (c * cells).astype(int)
    f1 = np.full((n, n, n), 9.0)
    for d in np.stack(np.meshgrid(*[[-1, 0, 1]] * 3, indexing='ij'), -1).reshape(-1, 3):
        i = (ci + d[:, None, None, None]) % cells
        p = np.moveaxis(pts[i[0], i[1], i[2]], -1, 0) - c
        p -= np.round(p)
        f1 = np.minimum(f1, np.sqrt((p ** 2).sum(0)) * cells)
    return f1


def smoke():
    N, S = 96, 256
    shape = (N, N, N)
    w = [1 - np.clip(worley3(N, c, 10 + c) / 1.1, 0, 1) for c in (3, 6, 12)]
    billow = norm(w[0] * 0.6 + w[1] * 0.3 + w[2] * 0.1)
    fb = norm(spectral(N, 1.5, 21, 2, shape=shape))
    fine = norm(spectral(N, 1.1, 22, 8, shape=shape))
    wp = [spectral(N, 2.0, 30 + i, 2, shape=shape) for i in range(3)]
    wp = [x / x.std() for x in wp]
    g = np.stack(np.mgrid[0:N, 0:N, 0:N].astype(float))
    P = (g + 0.5) / N * 2 - 1  # axes: 0 = y (down), 1 = x, 2 = z (depth)
    A = np.zeros((2 * S, 4 * S, 3)); B = A.copy()
    r = np.random.default_rng(7)
    for i in range(8):
        sh = tuple(r.integers(0, N, 3))
        roll = lambda a, k=0: np.roll(a, tuple((s + k * 17) % N for s in sh), (0, 1, 2))
        wisp = i >= 6
        amt = 10 if wisp else 4
        Q = g + np.stack([roll(wp[k], k) for k in range(3)]) * amt
        bl = ndimage.map_coordinates(roll(billow, 1), Q, order=1, mode='grid-wrap')
        fn = ndimage.map_coordinates(roll(fb, 2), Q, order=1, mode='grid-wrap')
        # a cluster of lobes
        base = np.full(shape, -9.0)
        for k in range(9 if not wisp else 6):
            c = r.normal(0, 1, 3); c = c / np.linalg.norm(c) * r.uniform(0.3, 0.45) if k else np.zeros(3)
            rad = r.uniform(0.26, 0.38) if k else 0.55
            d = rad - np.sqrt(((P - c[:, None, None, None]) ** 2).sum(0))
            base = np.maximum(base, d) if k == 0 else np.logaddexp(base * 12, d * 12) / 12
        rr = np.sqrt((P ** 2).sum(0))
        edge = np.clip((0.95 - rr) / 0.25, 0, 1)
        if wisp:
            d = (base + (fn - 0.5) * 1.1 + (bl - 0.5) * 0.3)
            d = np.clip(d * 1.8, 0, 1) * edge
            d = d ** 1.6 * 0.07
        else:
            soft = [0.16, 0.22, 0.14, 0.28, 0.2, 0.34][i]
            d = base + (bl - 0.55) * 0.6 + (fn - 0.5) * 0.3 + (roll(fine, 3) - 0.5) * 0.05
            d = np.clip(d / soft, 0, 1) * edge * (0.13 if i % 2 == 0 else 0.09)

        def trans(axis, rev, k=1.0):
            v = np.flip(d, axis) if rev else d
            t = np.exp(-np.cumsum(v, axis) * k * 0.6)
            return np.flip(t, axis) if rev else t
        T = np.exp(-np.cumsum(d, 2))
        T = np.concatenate([np.ones((N, N, 1)), T[:, :, :-1]], 2)
        alpha = 1 - np.exp(-d.sum(2))
        wgt = T * (1 - np.exp(-d))

        def lit(axis, rev):
            t = trans(axis, rev) * 0.75 + trans(axis, rev, 0.25) * 0.25
            return (wgt * t).sum(2) / np.maximum(wgt.sum(2), 1e-5)
        chans = [lit(1, True), lit(0, False), lit(2, False), lit(1, False), lit(0, True)]
        mask = alpha > 0.02
        idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
        up = lambda a: np.clip(ndimage.zoom(a, S / N, order=3), 0, 1)
        chans = [up(ndimage.gaussian_filter(c[tuple(idx)], 0.7)) for c in chans]
        al = up(alpha)
        # fine erosion at full resolution
        det = norm(spectral(S, 1.7, 100 + i, 5))
        al = np.clip(al * (0.9 + 0.2 * det) - (1 - al) * 0.06 * det, 0, 1)
        yy, xx = (np.mgrid[0:S, 0:S] + 0.5) / S * 2 - 1
        al *= np.clip((1 - np.sqrt(xx ** 2 + yy ** 2)) / 0.12, 0, 1)
        y0, x0 = (i // 4) * S, (i % 4) * S
        A[y0:y0 + S, x0:x0 + S] = np.stack(chans[:3], -1)
        B[y0:y0 + S, x0:x0 + S] = np.stack([chans[3], chans[4], al], -1)
    # top half: light from right, top, front. bottom half: left, bottom, coverage.
    save('smoke', np.concatenate([A, B], 0), 90)


# ------------------------------------------------------------------ fire
def fire():
    """8 x 4 looping flipbook of one tongue of flame. R heat, G coverage, B a second, broader flame."""
    W, H, F = 128, 256, 32
    cols, rows = 8, 4
    out = np.zeros((H * rows, W * cols, 3))
    # tileable turbulence, scrolled upward a whole number of periods per loop
    def turb(seed, beta, fmin, fmax=40):
        a = spectral(0, beta, seed, fmin, fmax, shape=(256, 256))
        return a / a.std()
    t1, t2, t3, t4 = turb(1, 1.8, 2), turb(2, 1.8, 2), turb(3, 1.6, 3), turb(4, 1.5, 6, 60)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    v = 1 - (yy + 0.5) / H  # 0 at the base
    u = (xx + 0.5) / W * 2 - 1

    def samp(t, y, x):
        return ndimage.map_coordinates(t, [y, x], order=1, mode='grid-wrap')
    for f in range(F):
        ph = f / F
        res = []
        for width, off, tongues in ((0.8, 0, 1), (0.95, 97, 3)):
            Y = yy * 0.5 + ph * 256
            X = xx * 0.75 + off
            dx = samp(t1, Y, X) * (0.1 + v) * 0.22
            dy = samp(t2, Y, X) * 14 * v
            n = samp(t3, yy * 0.6 + ph * 512 + dy, xx * 1.1 + dx * 60 + off)
            n2 = samp(t4, yy * 0.8 + ph * 768 + dy, xx * 1.4 + dx * 60 + off)
            uu = u + dx
            heat = np.full_like(u, -1.0)
            for k in range(tongues):
                c = (k - (tongues - 1) / 2) * 0.42
                tall = 1.0 if k == tongues // 2 else 0.7 + 0.1 * k
                vv = v / tall
                wk = width * (1 if tongues == 1 else 0.62)
                prof = wk * np.sqrt(np.clip(vv / 0.18 + 0.15, 0, 1)) * np.clip(1 - vv, 0, 1) ** 0.9
                body = np.clip(1 - np.abs(uu - c * (1 - vv * 0.5)) / np.maximum(prof, 1e-3), -1, 1)
                heat = np.maximum(heat, body * 1.1 - vv * 0.55 + 0.15)
            heat = heat + (n * 0.28 + n2 * 0.14) * (0.15 + v * 1.4)
            heat = np.clip(heat, 0, 1.4) / 1.4
            heat *= np.clip(v / 0.1, 0, 1) * np.clip((1 - v) / 0.12, 0, 1) * np.clip((1 - np.abs(u)) / 0.2, 0, 1)
            res.append(ndimage.gaussian_filter(heat, 0.8))
        cov = np.clip(res[0] * 3, 0, 1)
        y0, x0 = (f // cols) * H, (f % cols) * W
        out[y0:y0 + H, x0:x0 + W] = np.stack([res[0], cov, res[1]], -1)
    save('fire', out, 88)


# ------------------------------------------------------------------ water
def waves(n, seed, kmin, kmax, beta=1.7, spread=None):
    r = np.random.default_rng(seed)
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')
    k = np.hypot(kx, ky)
    amp = np.where((k >= kmin) & (k <= kmax), 1 / np.maximum(k, 1) ** beta, 0)
    if spread is not None:
        amp = amp * (0.25 + 0.75 * (kx / np.maximum(k, 1)) ** 2)
    F = amp * (r.standard_normal((n, n)) + 1j * r.standard_normal((n, n)))
    h = np.real(np.fft.ifft2(F))
    gx = np.real(np.fft.ifft2(F * 1j * kx)); gy = np.real(np.fft.ifft2(F * 1j * ky))
    return h, gx, gy


def water():
    n = 512
    h, gx, gy = waves(n, 5, 4, 64, 1.9)
    s = 2.6 * np.sqrt((gx ** 2 + gy ** 2).mean() / 2)
    # image rows run downward; with flipY the green axis points along +v
    img = np.stack([gx / s * 0.5 + 0.5, -gy / s * 0.5 + 0.5, norm(h)], -1)
    save('water', img, 94)


def caustic(n=512, seed=11, kmin=3, kmax=11, D=16.0):
    """Photons refracted through a gently waving surface and gathered on a floor."""
    h, gx, gy = waves(n, seed, kmin, kmax, 2.2)
    s = np.sqrt((gx ** 2).mean())
    gx, gy = gx / s, gy / s
    up = 4
    m = n * up
    gx2 = ndimage.zoom(gx, up, order=1, mode='grid-wrap', grid_mode=True)
    gy2 = ndimage.zoom(gy, up, order=1, mode='grid-wrap', grid_mode=True)
    y, x = np.mgrid[0:m, 0:m] / up
    acc = np.zeros(n * n)
    X, Y = (x + gx2 * D) % n, (y + gy2 * D) % n
    x0, y0 = np.floor(X).astype(int), np.floor(Y).astype(int)
    fx, fy = X - x0, Y - y0
    for ox, oy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        acc += np.bincount((((y0 + oy) % n) * n + (x0 + ox) % n).ravel(), w.ravel(), n * n)
    c = acc.reshape(n, n) / (up * up)
    c = ndimage.gaussian_filter(c, 1.6, mode='wrap') * 0.8 + ndimage.gaussian_filter(c, 6, mode='wrap') * 0.4
    return np.clip((c - 0.5) / 5.0, 0, 1) ** 0.75


def detail():
    """R caustics, G foam lace, B bubbles and spatter."""
    n = 512
    c = caustic(n)
    w1, w2 = spectral(n, 1.7, 41, 3), spectral(n, 1.7, 42, 3)
    w1, w2 = w1 / w1.std() * 10, w2 / w2.std() * 10
    foam = np.zeros((n, n))
    for cells, wt in ((7, 0.5), (16, 0.3), (37, 0.2)):
        f1, f2 = worley(n, cells, 50 + cells)
        e = np.exp(-(f2 - f1) * 5)
        foam += wt * (e * 0.8 + np.clip(f1 - 0.3, 0, 1) * 0.6)
    foam = warp(foam, w1, w2)
    foam = norm(foam * 0.75 + norm(spectral(n, 1.5, 43, 3)) * 0.45)
    f1, _ = worley(n, 48, 60)
    f1b, _ = worley(n, 20, 61)
    bub = np.clip(1 - f1 * 2.2, 0, 1) * 0.6 + np.clip(1 - f1b * 2.5, 0, 1) * 0.6
    bub = norm(bub * (0.5 + norm(spectral(n, 1.5, 62, 4))))
    save('detail', np.stack([c, foam, bub], -1), 90)


if __name__ == '__main__':
    for name in sys.argv[1:] or ['noise', 'smoke', 'fire', 'water', 'detail']:
        globals()[name]()
