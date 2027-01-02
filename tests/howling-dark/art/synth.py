# Procedural surfaces for starship interiors: hull plating, deck grating, black marble and lit facades.
import numpy as np, cv2
from PIL import Image

rng = np.random.default_rng(7)
HEIGHT = {}  # relief of each surface, kept for relief.py


def fbm(n, base=4, oct=5, seed=0):
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); a = .5
    for o in range(oct):
        c = base << o; g = r.random((c, c)).astype(np.float32)
        g = np.tile(g, (3, 3)); up = cv2.resize(g, (n * 3, n * 3), interpolation=cv2.INTER_CUBIC)[n:2 * n, n:2 * n]
        out += up * a; a *= .5
    return (out - out.min()) / (out.max() - out.min())


def save(out, name, D, H, R, k=4.0):
    HEIGHT[name] = np.array(H, np.float32)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
    N = np.dstack([-gx, gy, np.ones_like(H)]); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    D = np.clip(D, 0, 1)
    Image.fromarray((D * 255).astype(np.uint8)).save(f'{out}/{name}.webp', quality=82, method=6)
    P = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, np.clip(R, 0, 1)])
    Image.fromarray((P * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{out}/{name}_n.webp', quality=82, method=6)
    return [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]


def split(x, y, w, h, depth, r, out):
    if depth == 0 or (min(w, h) < 90): out.append((x, y, w, h)); return
    t = r.uniform(.3, .7)
    if w > h or (w == h and r.random() < .5):
        c = int(w * t); split(x, y, c, h, depth - 1, r, out); split(x + c, y, w - c, h, depth - 1, r, out)
    else:
        c = int(h * t); split(x, y, w, c, depth - 1, r, out); split(x, y + c, w, h - c, depth - 1, r, out)


def hull(out):
    n = 1024; r = np.random.default_rng(3); cells = []; split(0, 0, n, n, 5, r, cells)
    H = np.zeros((n, n), np.float32); C = np.full((n, n), .2, np.float32); R = np.full((n, n), .6, np.float32)
    for x, y, w, h in cells:
        g = 3; v = r.uniform(.5, .62); hh = r.uniform(.6, 1)
        H[y + g:y + h - g, x + g:x + w - g] = hh; C[y + g:y + h - g, x + g:x + w - g] = v; R[y + g:y + h - g, x + g:x + w - g] = r.uniform(.3, .5)
        kind = r.random()
        if kind < .2:  # vent
            for i in range(y + 16, y + h - 16, 10): H[i:i + 5, x + 16:x + w - 16] = .1; C[i:i + 5, x + 16:x + w - 16] = .12
        elif kind < .45:
            m = 14; cv2.rectangle(H, (x + m, y + m), (x + w - m, y + h - m), hh * .6, 2); cv2.rectangle(C, (x + m, y + m), (x + w - m, y + h - m), v * .7, 2)
        elif kind < .6:
            cv2.rectangle(H, (x + w // 4, y + h // 4), (x + w * 3 // 4, y + h * 3 // 4), hh + .3, -1)
        for cx, cy in ((x + 9, y + 9), (x + w - 10, y + 9), (x + 9, y + h - 10), (x + w - 10, y + h - 10)):
            cv2.circle(H, (cx, cy), 3, hh + .25, -1); cv2.circle(C, (cx, cy), 3, v * .8, -1)
    H = cv2.GaussianBlur(H, (0, 0), 1.2)
    d = fbm(n, 4, 6, 1); s = cv2.resize(fbm(256, 8, 4, 2), (n, n))
    streak = cv2.blur(fbm(n, 16, 4, 5), (1, 61))
    C = C * (.82 + .3 * d) * (.9 + .2 * streak)
    D = np.dstack([C * .97, C, C * 1.04])
    return save(out, 'hull', D, H + d * .05, R + (s - .5) * .25, 3)


def deck(out):
    n = 1024; y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    cell = 256; cx, cy = x % cell, y % cell
    seam = (cx < 4) | (cy < 4)
    inner = (cx > 28) & (cx < 228) & (cy > 28) & (cy < 228)
    alt = ((x // cell + y // cell) % 2) == 0
    u, v = (cx + cy) % 24, (cx - cy) % 24
    tread = np.where(alt, (u < 7) & ((cx // 24 + cy // 24) % 2 == 0), (v < 7) & ((cx // 24 + cy // 24) % 2 == 1)) & inner
    H = np.where(seam, 0, 1.).astype(np.float32) + tread * .5 - (inner & ~alt) * .2
    H = cv2.GaussianBlur(H, (0, 0), 1.3)
    d = fbm(n, 4, 6, 11)
    C = (.34 + .12 * tread) * (.75 + .45 * d); C[seam] = .08
    return save(out, 'deck', np.dstack([C, C, C * 1.05]), H, .55 - tread * .2 + (d - .5) * .3, 2.5)


def onyx(out):
    n = 1024; y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    w = fbm(n, 3, 6, 21); w2 = fbm(n, 6, 6, 22)
    t = np.sin((x * 2 + y * 1) * 2 * np.pi + w * 9)
    vein = np.exp(-np.abs(t) * 28) * (w2 > .35)
    t2 = np.sin((x * 1 - y * 3) * 2 * np.pi + w2 * 12)
    vein = np.maximum(vein, np.exp(-np.abs(t2) * 60) * .5)
    C = .05 + .05 * w2 + vein * .55
    cx, cy = (x * 2) % 1, (y * 2) % 1; seam = (cx < .004) | (cy < .004)
    C = np.where(seam, .01, C)
    H = cv2.GaussianBlur(np.where(seam, 0, 1.).astype(np.float32), (0, 0), 1)
    return save(out, 'onyx', np.dstack([C, C, C * 1.08]), H, .16 + w * .12 + seam * .4, 1.5)


def facade(out):
    n = 1024; r = np.random.default_rng(9)
    D = np.full((n, n, 3), .07, np.float32); H = np.ones((n, n), np.float32); R = np.full((n, n), .7, np.float32)
    pal = np.array([[1, .75, .45], [1, .9, .75], [.55, .8, 1], [1, .5, .3]])
    for j in range(16):
        rowon = r.uniform(.1, .7); pc = pal[r.integers(4)]
        for i in range(16):
            x, y = i * 64, j * 64
            on = r.random() < rowon
            c = (pc if r.random() < .8 else pal[r.integers(4)]) * r.uniform(.35, 1) if on else np.array([.03, .035, .045])
            D[y + 14:y + 50, x + 8:x + 56] = c; H[y + 14:y + 50, x + 8:x + 56] = 0; R[y + 14:y + 50, x + 8:x + 56] = .15
            D[y + 14:y + 50, x + 31:x + 33] *= .2
    d = fbm(n, 4, 5, 4)
    return save(out, 'facade', D * (.8 + .3 * d[..., None]), cv2.GaussianBlur(H, (0, 0), 1), R, 2)


def build(out):
    return {'hull': hull(out), 'deck': deck(out), 'onyx': onyx(out), 'facade': facade(out)}
