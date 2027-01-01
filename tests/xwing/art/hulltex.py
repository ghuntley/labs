# python3 hulltex.py <outdir> : tileable plating for capital ships, rock and water maps.
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from noise import spectral, worley, norm01, warp, to8, normal_map

out = sys.argv[1]
def save(a, name, q=88):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def hull(n=1024, seed=1):
    rng = np.random.default_rng(seed)
    H = np.zeros((n, n), np.float32); C = np.ones((n, n), np.float32); R = np.full((n, n), 0.55, np.float32)
    Mt = np.full((n, n), 0.15, np.float32); W = np.zeros((n, n), np.float32)
    def rect(A, x, y, w, h, v, mode='set'):
        xs = np.arange(int(x), int(x + w)) % n; ys = np.arange(int(y), int(y + h)) % n
        if mode == 'set': A[np.ix_(ys, xs)] = v
        elif mode == 'add': A[np.ix_(ys, xs)] += v
        else: A[np.ix_(ys, xs)] *= v
    def split(x, y, w, h, d, acc):
        if d > 5 or (w < 70 and h < 36) or (d > 1 and rng.random() < 0.25): acc.append((x, y, w, h)); return
        k = rng.uniform(0.3, 0.7)
        if w > h * rng.uniform(1.6, 3.5):
            c = int(w * k); split(x, y, c, h, d + 1, acc); split(x + c, y, w - c, h, d + 1, acc)
        else:
            c = int(h * k); split(x, y, w, c, d + 1, acc); split(x, y + c, w, h - c, d + 1, acc)
    acc = []
    for i in range(4):
        for j in range(8): split(i * 256, j * 128, 256, 128, 1, acc)
    for (x, y, w, h) in acc:
        base = rng.uniform(0, 1.5); tone = rng.uniform(0.95, 1.04)
        if rng.random() < 0.05: tone *= 0.9
        rect(H, x, y, w, h, base); rect(C, x, y, w, h, tone); rect(R, x, y, w, h, rng.uniform(0.45, 0.62)); rect(Mt, x, y, w, h, rng.uniform(0.1, 0.3))
        rect(H, x, y, w, 2, base - 2); rect(H, x, y, 2, h, base - 2); rect(C, x, y, w, 2, 0.78, 'mul'); rect(C, x, y, 2, h, 0.78, 'mul')
        kind = rng.random()
        if w < 24 or h < 24: continue
        if kind < 0.16:   # greeble cluster
            for _ in range(int(w * h / 900) + 2):
                gw, gh = rng.integers(4, max(6, w // 3)), rng.integers(4, max(6, h // 3))
                gx, gy = x + rng.integers(3, max(4, w - gw - 3)), y + rng.integers(3, max(4, h - gh - 3))
                rect(H, gx, gy, gw, gh, rng.uniform(1.5, 4), 'add'); rect(C, gx, gy, gw, gh, rng.uniform(0.88, 1.08), 'mul')
        elif kind < 0.22:  # vents
            m = 6; horiz = w > h
            rect(H, x + m, y + m, w - 2 * m, h - 2 * m, -3, 'add'); rect(C, x + m, y + m, w - 2 * m, h - 2 * m, 0.75, 'mul')
            for s in range(m, (w if horiz else h) - m - 2, 6):
                if horiz: rect(H, x + s, y + m, 3, h - 2 * m, 3, 'add'); rect(C, x + s, y + m, 3, h - 2 * m, 1.25, 'mul')
                else: rect(H, x + m, y + s, w - 2 * m, 3, 3, 'add'); rect(C, x + m, y + s, w - 2 * m, 3, 1.25, 'mul')
        elif kind < 0.36:  # window rows
            rows = rng.integers(1, 4)
            for r in range(rows):
                yy = y + 8 + r * 9
                if yy > y + h - 8: break
                for s in range(8, w - 10, 7):
                    if rng.random() < 0.7:
                        rect(W, x + s, yy, 4, 3, rng.uniform(0.4, 1)); rect(H, x + s, yy, 4, 3, -1.5, 'add'); rect(C, x + s, yy, 4, 3, 0.4, 'mul')
        elif kind < 0.6:  # inset sub plate
            m = int(min(w, h) * 0.18)
            rect(H, x + m, y + m, w - 2 * m, h - 2 * m, rng.choice([-1.5, 1.5]), 'add'); rect(C, x + m, y + m, w - 2 * m, h - 2 * m, rng.uniform(0.94, 1.05), 'mul')
        elif kind < 0.66:  # pipes
            for s in range(6, h - 8, 8):
                if rng.random() < 0.6: rect(H, x + 4, y + s, w - 8, 4, 3, 'add'); rect(Mt, x + 4, y + s, w - 8, 4, 0.8); rect(C, x + 4, y + s, w - 8, 4, 0.8, 'mul')
    Hs = ndimage.gaussian_filter(H, 0.8, mode='wrap')
    cav = np.clip((ndimage.gaussian_filter(H, 6, mode='wrap') - H) / 6, 0, 1)
    grime = norm01(spectral(n, 2.2, seed + 5, lo=3)); streak = norm01(spectral(n, 1.8, seed + 6, lo=4, aniso=(6, 0.5)))
    fine = spectral(n, 1.0, seed + 7, lo=64)
    alb = C * 0.62 * (1 - 0.3 * cav) * (0.95 + 0.08 * grime) * (0.96 + 0.07 * streak) * (1 + 0.012 * fine)
    ao = 1 - 0.6 * cav
    rough = np.clip(R + (grime - 0.5) * 0.25 + cav * 0.2, 0.2, 1)
    nm = normal_map(Hs + fine * 0.08, 0.35)
    # A: albedo, cavity-tone, windows ; pack to avoid alpha
    save(np.stack([alb, W, np.clip(alb * 0 + grime, 0, 1)], -1), 'hull_a.webp', 88)
    save(np.stack([ao, rough, Mt], -1), 'hull_m.webp', 85)
    save(nm, 'hull_n.webp', 90)

def rock(n=1024):
    a = spectral(n, 3.0, 31, lo=2); b = spectral(n, 2.6, 32, lo=6)
    wx, wy = spectral(n, 3.0, 33, lo=2) * 40, spectral(n, 3.0, 34, lo=2) * 40
    r1 = warp(spectral(n, 2.8, 35, lo=3), wx, wy); r1 /= r1.std()
    ridged = (1 - np.minimum(np.abs(r1), 1.5) / 1.5) ** 3
    r2 = warp(spectral(n, 2.6, 45, lo=10), wx * .4, wy * .4); r2 /= r2.std()
    ridged2 = (1 - np.minimum(np.abs(r2), 1.5) / 1.5) ** 3
    # craters
    cr = np.zeros((n, n)); rng = np.random.default_rng(3); Y, X = np.mgrid[0:n, 0:n]
    for i in range(70):
        R = 6 + 110 * rng.random() ** 4; cx, cy = rng.integers(0, n, 2)
        dx = (X - cx + n / 2) % n - n / 2; dy = (Y - cy + n / 2) % n - n / 2; d = np.sqrt(dx * dx + dy * dy) / R
        cr += (np.where(d < 1, (d * d - 1) * 1.0, 0) + 0.35 * np.exp(-((d - 1) / 0.25) ** 2)) * (R / 60) ** 0.7
    d1, d2, idm = worley(n, 7, 36)
    facet = (np.random.default_rng(1).random(49)[idm] - 0.5)
    facet = ndimage.gaussian_filter(warp(facet, wx, wy), 3, mode='wrap')
    cracks = ss(0.06, 0.0, warp(d2 - d1, wx, wy))
    fine = spectral(n, 2.0, 39, lo=48)
    h = a * 1.0 + b * 0.4 + ridged * 0.9 + ridged2 * 0.25 + cr * 1.2 + facet * 0.8 - cracks * 0.4 + fine * 0.03
    h = norm01(h, 0.2, 99.8)
    cav = np.clip((ndimage.gaussian_filter(h, 10, mode='wrap') - h) * 7, 0, 1)
    cav2 = np.clip((ndimage.gaussian_filter(h, 40, mode='wrap') - h) * 3, 0, 1)
    tint = norm01(spectral(n, 3.0, 38, lo=2))
    c0, c1 = np.array([0.33, 0.31, 0.30]), np.array([0.55, 0.50, 0.45])
    col = c0 + (c1 - c0) * np.clip(0.45 * tint + 0.55 * h, 0, 1)[..., None]
    col = col * (1 - 0.5 * cav - 0.25 * cav2)[..., None] * (1 + 0.05 * fine)[..., None]
    save(col, 'rock_a.webp', 82)
    nm = normal_map(ndimage.gaussian_filter(h, 0.7, mode="wrap"), 22)
    save(np.stack([nm[..., 0], nm[..., 1], np.clip(1 - cav * 0.7 - cav2 * 0.4, 0, 1)], -1), 'rock_n.webp', 80)

def waves(n=512):
    # directional wave spectrum
    rng = np.random.default_rng(4)
    fy = np.fft.fftfreq(n)[:, None] * n; fx = np.fft.fftfreq(n)[None, :] * n
    f = np.sqrt(fx ** 2 + fy ** 2) + 1e-6
    dirn = (fx * 0.8 + fy * 0.6) / f
    amp = (f ** -1.8) * (0.5 + np.abs(dirn) ** 2) * np.clip((f - 4) / 6, 0, 1)
    ph = np.exp(2j * np.pi * rng.random((n, n))) * rng.rayleigh(1, (n, n))
    h = np.real(np.fft.ifft2(amp * ph)); h /= h.std()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    s = 0.45 / gx.std()
    save(np.stack([np.clip(gx * s, -1, 1) * .5 + .5, np.clip(gy * s, -1, 1) * .5 + .5, norm01(h)], -1), 'wave.webp', 92)

if __name__ == '__main__':
    for f in (sys.argv[2:] or ['hull', 'rock', 'waves']): globals()[f]()
