"""Bakes the textures that give will its body into games/dark-city/assets/fx.
   python3 tests/dark-city/fx/art/force.py [flow crack]
Needs numpy, scipy and Pillow. Everything is procedural and seeded.

flow.webp   tileable. R, G slope of a liquid surface; B dye folded by a simulated turbulent flow.
force.webp  tileable. R light gathered by that same surface; G fine schlieren; B broad warped mask.
crack.webp  2 x 2 variants of ground split by pressure. R fissure, G order of opening, B lift of each plate.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../games/dark-city/assets/fx')


def save(name, a, q=90):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    p = os.path.join(OUT, name + '.webp')
    Image.fromarray(a).save(p, quality=q, method=6, lossless=q >= 100)
    print(name, a.shape, os.path.getsize(p) // 1024, 'K')


def norm(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi])
    return np.clip((a - l) / (h - l + 1e-9), 0, 1)


def kgrid(n):
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')
    return ky, kx, np.hypot(kx, ky)


def spectral(n, beta, seed, fmin=1, fmax=1e9, stretch=1.0):
    r = np.random.default_rng(seed)
    ky, kx, _ = kgrid(n)
    k = np.hypot(kx * stretch, ky)
    amp = np.where((k >= fmin) & (k <= fmax), 1 / np.maximum(k, 1) ** beta, 0)
    a = np.real(np.fft.ifft2(amp * (r.standard_normal((n, n)) + 1j * r.standard_normal((n, n)))))
    return a / a.std()


def grad(a):
    return (np.roll(a, -1, 1) - np.roll(a, 1, 1)) / 2, (np.roll(a, -1, 0) - np.roll(a, 1, 0)) / 2


def warp(a, dx, dy, order=1):
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(float)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=order, mode='grid-wrap')


def turbulence(n=256, steps=160, seed=3):
    """Decaying 2D turbulence on a periodic grid, in vorticity form. Returns the velocity at intervals."""
    ky, kx, k = kgrid(n)
    k2 = np.maximum(k ** 2, 1)
    w = np.fft.fft2(spectral(n, 1.0, seed, 3, 14))
    dealias = (k < n / 3).astype(float)
    visc = np.exp(-4e-5 * k2)

    def vel(w):
        psi = w / k2
        return np.real(np.fft.ifft2(1j * ky * psi)), -np.real(np.fft.ifft2(1j * kx * psi))

    def rate(w):
        u, v = vel(w)
        gx, gy = np.real(np.fft.ifft2(1j * kx * w)), np.real(np.fft.ifft2(1j * ky * w))
        return -np.fft.fft2(u * gx + v * gy) * dealias
    u, v = vel(w)
    w = w / np.sqrt((u ** 2 + v ** 2).mean())  # unit speed on a 2 pi domain
    dt = 0.4 * (6.283 / n) / 2.5
    out = []
    for s in range(steps * 4):
        w1 = w + dt * 0.5 * rate(w)
        w = (w + dt * rate(w1)) * visc
        if s % 12 == 0 and s > 100:
            out.append(vel(w))
    return out


def advect(dye, flow, speed=1.0):
    n = dye.shape[0]
    for u, v in flow:
        if u.shape[0] != n:
            z = n / u.shape[0]
            u = ndimage.zoom(u, z, order=1, mode='grid-wrap', grid_mode=True) * z
            v = ndimage.zoom(v, z, order=1, mode='grid-wrap', grid_mode=True) * z
        m = np.sqrt((u ** 2 + v ** 2).mean())
        dye = warp(dye, -u / m * speed, -v / m * speed, 3)
    return dye


def caustic(h, D=14.0, up=3):
    n = h.shape[0]
    gx, gy = grad(h)
    s = np.sqrt((gx ** 2 + gy ** 2).mean() / 2)
    gx, gy = gx / s, gy / s
    gx2 = ndimage.zoom(gx, up, order=1, mode='grid-wrap', grid_mode=True)
    gy2 = ndimage.zoom(gy, up, order=1, mode='grid-wrap', grid_mode=True)
    y, x = np.mgrid[0:n * up, 0:n * up] / up
    X, Y = (x - gx2 * D) % n, (y - gy2 * D) % n
    x0, y0 = np.floor(X).astype(int) % n, np.floor(Y).astype(int) % n
    fx, fy = X - np.floor(X), Y - np.floor(Y)
    acc = np.zeros(n * n)
    for ox, oy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fx)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        acc += np.bincount((((y0 + oy) % n) * n + (x0 + ox) % n).ravel(), w.ravel(), n * n)
    return acc.reshape(n, n) / (up * up)


def flow():
    n = 512
    F = turbulence()
    # dye: cloudy noise folded into filaments
    d0 = spectral(n, 1.7, 11, 3, 80) + 0.35 * spectral(n, 1.2, 12, 12, 100)
    dye = advect(d0, F[:16], 1.3)
    dye = norm(dye * 0.8 + 0.35 * spectral(n, 1.6, 13, 3, 40), 1, 99.5)
    # a liquid surface, gently stirred
    h0 = spectral(n, 2.3, 21, 4, 22)
    h = advect(h0, F[:10], 1.2)
    h = ndimage.gaussian_filter(h, 3.0, mode='wrap')
    gx, gy = grad(h)
    s = 2.8 * np.sqrt((gx ** 2 + gy ** 2).mean() / 2)
    # image rows run downward; with flipY the green axis points along +v
    save('flow', np.stack([gx / s * 0.5 + 0.5, -gy / s * 0.5 + 0.5, dye], -1), 100)

    c = caustic(h, 13.0)
    c = ndimage.gaussian_filter(c, 1.3, mode='wrap') * 0.75 + ndimage.gaussian_filter(c, 5, mode='wrap') * 0.5
    c = np.clip((c - 0.6) / 4.5, 0, 1) ** 0.8
    # schlieren: thin creases in a second, finer stirring
    F2 = turbulence(256, 120, 8)
    e0 = spectral(n, 1.6, 31, 6, 50, stretch=2.0)
    e = advect(e0, F2[:14], 1.2)
    e = ndimage.gaussian_filter(e, 1.0, mode='wrap')
    e = e / e.std()
    e2 = advect(spectral(n, 1.5, 32, 12, 70, stretch=1.6), F2[:10], 1.0)
    e2 /= e2.std()
    sch = np.exp(-np.abs(e) * 1.6) * 0.6 + np.exp(-np.abs(e2) * 2.0) * 0.4
    sch = norm(ndimage.gaussian_filter(sch, 1.0, mode='wrap'), 1, 99.7) ** 1.3
    m = spectral(n, 2.0, 41, 2, 16)
    m = warp(m, spectral(n, 2.0, 42, 2, 8) * 30, spectral(n, 2.0, 43, 2, 8) * 30)
    save('force', np.stack([c, sch, norm(m)], -1), 100)


# ------------------------------------------------------------------ cracks
def crack_one(S, seed):
    r = np.random.default_rng(seed)
    SS = S * 2
    c = SS / 2
    R = SS * 0.47
    fis = Image.new('L', (SS, SS), 0); order = Image.new('L', (SS, SS), 255)
    df, do = ImageDraw.Draw(fis), ImageDraw.Draw(order)
    segs = []

    def run(x, y, a, length, w, t0, depth):
        pts = [(x, y)]
        step = SS / 60
        t = t0
        travelled = 0
        a_home = a
        while travelled < length:
            a += r.normal(0, 0.16) + (a_home - a) * 0.25
            if r.random() < 0.12: a += r.choice([-1, 1]) * r.uniform(0.3, 0.6)
            l = step * r.uniform(0.6, 1.4)
            nx, ny = x + np.cos(a) * l, y + np.sin(a) * l
            if np.hypot(nx - c, ny - c) > R: break
            f = travelled / length
            ww = max(1.5, w * (1 - f * 0.9) ** 0.9 * r.uniform(0.75, 1.25))
            t1 = t + l / R * 0.8
            segs.append((x, y, nx, ny, ww, t))
            if depth < 2 and r.random() < 0.09 and length - travelled > SS * 0.06:
                run(nx, ny, a + r.choice([-1, 1]) * r.uniform(0.4, 1.0), (length - travelled) * r.uniform(0.4, 0.9), ww * 0.7, t1, depth + 1)
            x, y, t = nx, ny, t1
            travelled += l
            pts.append((x, y))
        return pts

    arms = r.integers(7, 11)
    a0 = r.uniform(0, 6.28)
    mains = []
    for i in range(arms):
        a = a0 + (i + r.uniform(-0.35, 0.35)) / arms * 6.283
        mains.append(run(c + np.cos(a) * 4, c + np.sin(a) * 4, a, R * r.uniform(0.75, 1.2), SS * r.uniform(0.014, 0.022), 0.02, 0))
    # cross fractures between neighbouring arms
    for i in range(arms):
        A, B = mains[i], mains[(i + 1) % arms]
        for _ in range(r.integers(2, 5)):
            f = r.uniform(0.15, 0.7)
            p, q = np.array(A[int(f * (len(A) - 1))]), np.array(B[min(len(B) - 1, int(f * (len(A) - 1) * r.uniform(0.8, 1.2)))])
            d = q - p; L = np.hypot(*d)
            if L > R * 0.8 or L < 5: continue
            n = max(3, int(L / (SS / 80)))
            nrm = np.array([-d[1], d[0]]) / L
            off = np.cumsum(r.normal(0, SS / 160, n + 1)); off -= np.linspace(off[0], off[-1], n + 1)
            P = [p + d * k / n + nrm * off[k] for k in range(n + 1)]
            t = np.hypot(*(p - c)) / R * 0.8 + 0.08
            for k in range(n):
                segs.append((*P[k], *P[k + 1], SS * 0.007 * (1 - f * 0.6), t + k / n * 0.1))
    for x, y, nx, ny, w, t in sorted(segs, key=lambda s: -s[5]):
        df.line([x, y, nx, ny], fill=255, width=max(1, int(round(w))))
        rr = w / 2
        df.ellipse([nx - rr, ny - rr, nx + rr, ny + rr], fill=255)
        v = int(np.clip(t, 0, 0.97) * 255)
        wo = int(w + SS * 0.03)
        do.line([x, y, nx, ny], fill=v, width=wo)
    F = np.asarray(fis, float) / 255
    O = np.asarray(order, float) / 255
    # ragged edges
    nz = spectral(SS, 1.3, seed + 100, 20, 200)
    F = warp(F, nz * SS * 0.0025, np.roll(nz, 97, 0) * SS * 0.0025)
    yy, xx = (np.mgrid[0:SS, 0:SS] - c) / R
    rr = np.hypot(xx, yy)
    # crushed heart
    core = np.clip(1 - (rr + nz * 0.03) / 0.09, 0, 1)
    F = np.maximum(F, np.clip(core * 2, 0, 1) * 0.9)
    # plates: cells around the centre, each tilted its own way
    ang = r.uniform(0, 6.283, 70); rad = r.uniform(0, 1, 70) ** 0.8
    seeds = np.stack([np.cos(ang) * rad, np.sin(ang) * rad], 1)
    dist, idx = cKDTree(seeds).query(np.stack([xx.ravel(), yy.ravel()], 1))
    idx = idx.reshape(SS, SS)
    tilt = r.uniform(0, 6.283, 70); lift = r.uniform(0.2, 1, 70)
    rel = (xx - seeds[idx, 0]) * np.cos(tilt[idx]) + (yy - seeds[idx, 1]) * np.sin(tilt[idx])
    plate = np.clip(lift[idx] * 0.6 + rel * 2.5, 0, 1) * np.clip(1.1 - rr, 0, 1)
    # chipped lips around the fissures
    near = ndimage.gaussian_filter(F, SS * 0.006)
    B = np.clip(plate * 0.6 + np.clip(near * 2.2 - F, 0, 1) * 0.5 * (0.6 + 0.4 * np.clip(nz, -1, 1)), 0, 1)
    O = np.where(rr < 0.1, 0.02, O)
    # carry the order outward so that filtering never meets an edge
    ix = ndimage.distance_transform_edt(O > 0.99, return_distances=False, return_indices=True)
    O = np.minimum(O[tuple(ix)], 0.97)
    down = lambda a: a.reshape(S, 2, S, 2).mean((1, 3))
    return np.stack([down(F), down(O), down(B)], -1)


def crack():
    S = 512
    t = [crack_one(S, s) for s in (5, 17, 23, 41)]
    save('crack', np.concatenate([np.concatenate(t[:2], 1), np.concatenate(t[2:], 1)], 0), 95)


if __name__ == '__main__':
    for name in sys.argv[1:] or ['flow', 'crack']:
        globals()[name]()
