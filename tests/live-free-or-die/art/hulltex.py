# python3 hulltex.py <outdir> : tileable hull plating and asteroid rock.
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from noise import spectral, worley, norm01, warp, to8, normal_map

out = sys.argv[1]
def save(a, name, q=88):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def hull(n=1024, seed=17):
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
    save(norm01(ndimage.gaussian_filter(H, 1.0, mode='wrap'), 0.5, 99.7)[::2, ::2], 'hull_h.webp', 85)

def rock(n=1024):
    a = spectral(n, 3.0, 31, lo=2); b = spectral(n, 2.6, 32, lo=6)
    wx, wy = spectral(n, 3.0, 33, lo=2) * 40, spectral(n, 3.0, 34, lo=2) * 40
    r1 = warp(spectral(n, 2.8, 35, lo=3), wx, wy); r1 /= r1.std()
    ridged = (1 - np.minimum(np.abs(r1), 1.5) / 1.5) ** 3
    r2 = warp(spectral(n, 2.6, 45, lo=10), wx * .4, wy * .4); r2 /= r2.std()
    ridged2 = (1 - np.minimum(np.abs(r2), 1.5) / 1.5) ** 3
    # craters
    cr = np.zeros((n, n)); rng = np.random.default_rng(8); Y, X = np.mgrid[0:n, 0:n]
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
    c0, c1 = np.array([0.34, 0.33, 0.32]), np.array([0.56, 0.53, 0.50])
    col = c0 + (c1 - c0) * np.clip(0.45 * tint + 0.55 * h, 0, 1)[..., None]
    col = col * (1 - 0.5 * cav - 0.25 * cav2)[..., None] * (1 + 0.05 * fine)[..., None]
    save(col, 'rock_a.webp', 82)
    nm = normal_map(ndimage.gaussian_filter(h, 0.7, mode="wrap"), 22)
    save(np.stack([nm[..., 0], nm[..., 1], np.clip(1 - cav * 0.7 - cav2 * 0.4, 0, 1)], -1), 'rock_n.webp', 80)
    save(ndimage.gaussian_filter(h, 1.2, mode='wrap')[::2, ::2], 'rock_h.webp', 88)

def iron(n=1024, seed=61):
    """Troy's skin: nickel iron frozen in flow, cut by trenches, banks of missile ports and works.
    iron_a: albedo, lights, roughness. iron_n: normal xy, cavity."""
    rng = np.random.default_rng(seed)
    wx, wy = spectral(n, 3.0, seed, lo=2) * 60, spectral(n, 3.0, seed + 1, lo=2) * 60
    flow = warp(spectral(n, 2.6, seed + 2, lo=3, aniso=(4, 1)), wx, wy); flow /= flow.std()
    fine = warp(spectral(n, 2.0, seed + 3, lo=12, aniso=(5, 1)), wx * .5, wy * .5)
    broad = spectral(n, 3.0, seed + 4, lo=2)
    H = 0.55 + 0.10 * flow + 0.025 * fine + 0.08 * broad
    A = 0.62 + 0.07 * flow + 0.03 * fine + 0.06 * broad
    R = 0.42 + 0.08 * broad + 0.05 * flow
    L = np.zeros((n, n))
    def box(x, y, w, h): return np.ix_(np.arange(int(y), int(y + h)) % n, np.arange(int(x), int(x + w)) % n)
    def disc(cx, cy, r):
        k = int(r * 1.6) + 2; ys, xs = np.mgrid[-k:k + 1, -k:k + 1]; d = np.sqrt(xs ** 2 + ys ** 2) / r
        return np.ix_((ys[:, 0] + int(cy)) % n, (xs[0] + int(cx)) % n), d
    # service trenches with conduits and lamps
    for _ in range(7):
        y = rng.integers(0, n); x = rng.integers(0, n); w = rng.integers(5, 12); ln = rng.integers(300, 900); horiz = rng.random() < 0.7
        sl = box(x, y, ln, w) if horiz else box(x, y, w, ln)
        H[sl] = 0.22; A[sl] = 0.30; R[sl] = 0.6
        c = box(x, y + w // 2, ln, 2) if horiz else box(x + w // 2, y, 2, ln); H[c] = 0.36; A[c] = 0.5
        for t in range(0, ln, 14):
            if rng.random() < 0.6: L[box(x + t, y + 1, 3, 2) if horiz else box(x + 1, y + t, 2, 3)] = rng.uniform(.4, 1)
    for _ in range(16):
        x, y = rng.integers(0, n, 2); kind = rng.random()
        if kind < 0.4:   # bank of missile ports on a machined pad
            nx, ny, p = rng.integers(4, 9), rng.integers(3, 6), 13
            sl = box(x - 8, y - 8, nx * p + 16, ny * p + 16); H[sl] = 0.62; A[sl] = 0.70; R[sl] = 0.3
            for i in range(nx):
                for j in range(ny):
                    s2, d = disc(x + i * p + p / 2, y + j * p + p / 2, 4.2)
                    H[s2] = np.where(d < 1, 0.05, np.where(d < 1.35, 0.7, H[s2])); A[s2] = np.where(d < 1, 0.06, A[s2])
        elif kind < 0.8:  # works
            w, h = rng.integers(60, 180), rng.integers(40, 120)
            sl = box(x, y, w, h); H[sl] = 0.45; A[sl] = 0.42
            for _ in range(w * h // 90):
                bw, bh = rng.integers(4, 22), rng.integers(4, 16); bx, by = x + rng.integers(0, w - bw), y + rng.integers(0, h - bh)
                s2 = box(bx, by, bw, bh); H[s2] = rng.uniform(.55, 1.0); A[s2] = rng.uniform(.45, .85); R[s2] = rng.uniform(.3, .6)
                if rng.random() < 0.3: L[box(bx + 1, by + 1, max(2, bw - 3), 2)] = rng.uniform(.3, 1)
        else:            # a great hatch
            r = rng.uniform(22, 40); s2, d = disc(x, y, r)
            H[s2] = np.where(d < 1.3, 0.7, H[s2]); H[s2] = np.where(d < 1, 0.4 + 0.1 * (np.sin(d * 18) > 0), H[s2]); H[s2] = np.where(d < .35, .1, H[s2])
            A[s2] = np.where(d < 1.3, .72, A[s2]); A[s2] = np.where(d < 1, .45, A[s2]); A[s2] = np.where(d < .35, .08, A[s2])
            L[s2] = np.where((d > 1.08) & (d < 1.16), .8, L[s2]); R[s2] = np.where(d < 1.3, .3, R[s2])
    H = np.clip(H, 0, 1); Hs = ndimage.gaussian_filter(H, 0.8, mode='wrap')
    cav = np.clip((ndimage.gaussian_filter(H, 8, mode='wrap') - H) * 4, 0, 1)
    A = np.clip(A * (1 - 0.5 * cav), 0, 1)
    save(np.stack([A, L, np.clip(R + cav * .2, 0, 1)], -1), 'iron_a.webp', 86)
    nm = normal_map(Hs, 14)
    save(np.stack([nm[..., 0], nm[..., 1], 1 - cav * 0.8], -1), 'iron_n.webp', 84)
    save(ndimage.gaussian_filter(H, 1.2, mode='wrap')[::2, ::2], 'iron_h.webp', 88)

def melt(n=512, seed=90):
    """Molten rock: r order in which the crust opens (veins first), g churning flow, b fine grain."""
    wx, wy = spectral(n, 3.4, seed, lo=2, hi=8) * 14, spectral(n, 3.4, seed + 1, lo=2, hi=8) * 14
    fx, fy = spectral(n, 2.6, seed + 2, lo=8, hi=40) * 2, spectral(n, 2.6, seed + 3, lo=8, hi=40) * 2
    d1, d2, idm = worley(n, 7, seed + 4); e1, e2, _ = worley(n, 19, seed + 5)
    plate = np.random.default_rng(seed).random(49)[idm]
    edge = np.clip((d2 - d1) * 1.6, 0, 1) ** .7; fine = np.clip((e2 - e1) * 2, 0, 1)
    broad = norm01(spectral(n, 3, seed + 6, lo=2))
    order = edge * .6 + fine * .1 + plate * .15 + broad * .3
    order = warp(order, wx + fx, wy + fy)
    # equalise so that a threshold opens a known share of the surface
    order = (np.argsort(np.argsort(order.ravel())).reshape(n, n) / (n * n - 1))
    flow = spectral(n, 3.0, seed + 7, lo=3)
    for k in range(3): flow = warp(flow, spectral(n, 3.4, seed + 10 + k, lo=2, hi=10) * 24, spectral(n, 3.4, seed + 20 + k, lo=2, hi=10) * 24)
    flow = norm01(flow * .7 + (1 - np.abs(flow)) * .5)
    grain = norm01(spectral(n, 2.2, seed + 8, lo=16, hi=120))
    save(np.stack([ndimage.gaussian_filter(order, .7, mode='wrap'), flow, grain], -1), 'melt.webp', 88)

if __name__ == '__main__':
    for f in (sys.argv[2:] or ['hull', 'rock', 'iron', 'melt']): globals()[f]()
