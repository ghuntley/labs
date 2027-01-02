"""Tileable fabric micro-detail for period clothing: (nx, ny, shade, height). Each entry has a physical tile size in metres.
All fabrics go into one strip, fabric/all.webp, in the order of TILE; fabric/marks.webp holds smudges, scratches, creases and grime."""
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *

N = 256
yy, xx = np.mgrid[0:N, 0:N] / N
G = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')


def weave(n, kind='plain'):
    u, v = xx * n, yy * n; i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j
    if kind == 'plain': o = (i + j) % 2
    elif kind == 'twill': o = ((i + j) % 4 < 2).astype(float)
    else: o = ((i + 2 * j) % 5 < 1).astype(float)
    warp = np.sin(np.pi * fu) ** 0.7; weft = np.sin(np.pi * fv) ** 0.7
    return np.where(o > 0, warp * (0.7 + 0.3 * np.sin(np.pi * fv)), weft * (0.7 + 0.3 * np.sin(np.pi * fu)))


def slub(n, seed, amt=0.5):
    """Uneven thickness along warp and weft threads."""
    rng = np.random.default_rng(seed)
    a = rng.normal(0, 1, n)[(xx * n).astype(int) % n]; b = rng.normal(0, 1, n)[(yy * n).astype(int) % n]
    return (a * fbm2(N, 4, 2, seed) + b * fbm2(N, 4, 2, seed + 1)) * amt


def knit(n=12, m=16):
    u, v = xx * n, yy * m; fu = u % 1; side = np.where(fu < 0.5, 1, -1); c = np.abs(fu - 0.5) * 2  # 0 centre .. 1 edge
    ph = (v - c * 0.9) % 1
    lobe = np.sin(np.pi * ph) ** 0.8 * np.sin(np.pi * np.clip(c, 0, 1)) ** 0.6
    fib = np.sin((u * 6 + v * 3 * side) * 2 * np.pi) * 0.08
    return lobe + fib


def stockinette(n=8, m=10, seed=0, uneven=0.1):
    """Chunky knit: each stitch is two plump, twisted legs of yarn leaning into a V."""
    rng = np.random.default_rng(seed)
    u, v = xx * n, yy * m
    jit = rng.normal(0, uneven, (m, n, 2)); size = 1 + rng.normal(0, uneven, (m, n))
    h = np.zeros((N, N))
    for dj in (-1, 0, 1):
        j = np.floor(v) + dj; i = np.floor(u)
        J, I = j.astype(int) % m, i.astype(int) % n
        for sg in (-1, 1):
            cx = u - i - 0.5 - sg * 0.23 - jit[J, I, 0] * 0.3; cy = v - j - 0.5 - jit[J, I, 1] * 0.3
            a = sg * 0.5; ca, sa = np.cos(a), np.sin(a)
            px, py = cx * ca + cy * sa, -cx * sa + cy * ca
            k = size[J, I]
            d = (px / (0.27 * k)) ** 2 + (py / (0.78 * k)) ** 2
            leg = np.sqrt(np.clip(1 - d, 0, 1))
            ply = 0.06 * np.sin((py * 5 + px * 9) * 2 * np.pi)
            h = np.maximum(h, leg * (1 + ply))
    return h


def rib(n=8):
    k = stockinette(n * 2, 14, 3, 0.05)
    col = 0.5 + 0.5 * np.cos(xx * n * 2 * np.pi)
    return ss(0.1, 0.9, col) * 0.75 + k * (0.1 + 0.2 * col)


def cells(n, m, seed, jit=0.2):
    """Distance to the border of jittered grid cells, in cell units, and the cell id."""
    rng = np.random.default_rng(seed)
    pts = np.array([[(i + 0.5 + rng.uniform(-jit, jit)) / n, (j + 0.5 + rng.uniform(-jit, jit)) / m] for i in range(n) for j in range(m)])
    t = np.concatenate([pts + [a, b] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    d, idx = cKDTree(t).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
    return ((d[:, 1] - d[:, 0]) * n).reshape(N, N), (d[:, 0] * n).reshape(N, N), (idx[:, 0] % len(pts)).reshape(N, N)


def strokes(n, count, length, width, seed, angle=None, spread=3.14, bend=0.2, val=(0.4, 1.0)):
    """Tileable field of short curved strokes."""
    rng = np.random.default_rng(seed); S = 2; M = n * S; img = np.zeros((M, M), np.float32)
    for _ in range(count):
        p = rng.random(2) * M; a = rng.uniform(0, 6.283) if angle is None else angle + rng.normal(0, spread)
        L = rng.uniform(*length) * M; w = max(1, int(round(rng.uniform(*width) * S))); v = rng.uniform(*val)
        t = np.linspace(0, 1, 12); turn = a + rng.normal(0, bend) * t * 3
        P = p + np.cumsum(np.stack([np.cos(turn), np.sin(turn)], 1) * L / 11, 0)
        Q = (P * 16).astype(np.int32)
        for k in range(11):
            f = float(v * np.sin(np.pi * (k + 0.5) / 11) ** 0.7)
            for ox in (-M, 0, M):
                for oy in (-M, 0, M):
                    q = P[k:k + 2] + [ox, oy]
                    if (q.max(0) < -w).any() or (q.min(0) > M + w).any(): continue
                    o = np.array([ox, oy]) * 16
                    cv2.line(img, tuple(int(c) for c in Q[k] + o), tuple(int(c) for c in Q[k + 1] + o), f, w, cv2.LINE_AA, 4)
    return cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA).astype(float)


def leather(seed=1, n=26):
    e, d, _ = cells(n, n, seed, 0.5)
    pebble = ss(0.0, 0.5, e) ** 0.7
    fold = strokes(N, 14, (0.15, 0.4), (1.0, 2.0), seed + 5, 0.3, 0.5, 0.3)
    return pebble * 0.55 + fbm2(N, 6, 4, seed) * 0.35 - G(fold, 2.0) * 0.4


def over(n, kind='twill'):
    """Which thread lies on top, and the relief of the weave."""
    u, v = xx * n, yy * n; i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j
    if kind == 'plain': o = (i + j) % 2
    elif kind == 'herring':
        band = np.floor(i / 8) % 2; o = ((np.where(band > 0, i, -i) + j) % 4 < 2).astype(float)
    else: o = ((i + j) % 4 < 2).astype(float)
    warp = np.sin(np.pi * fu) ** 0.7; weft = np.sin(np.pi * fv) ** 0.7
    return o, np.where(o > 0, warp * (0.7 + 0.3 * np.sin(np.pi * fv)), weft * (0.7 + 0.3 * np.sin(np.pi * fu))), i.astype(int) % n, j.astype(int) % n


def unit(h): return (h - h.min()) / max(np.ptp(h), 1e-9)


# name: (tile metres, height, shade, strength)
def defs():
    nz = fbm2(N, 8, 4, 1); fine = fbm2(N, 32, 2, 2); rng = np.random.default_rng(7)
    D = {}
    w = weave(32); s = slub(32, 1); D['cotton'] = (0.03, w + 0.3 * fine + 0.3 * s, 0.5 + 0.12 * (w - 0.5) + 0.12 * (nz - 0.5) + 0.06 * s, 1.4)
    w = weave(32, 'twill'); fuzz = strokes(N, 500, (0.02, 0.06), (0.6, 1.0), 4)
    D['wool'] = (0.035, G(w, 0.6) + 0.5 * fine + 0.5 * fuzz, 0.5 + 0.10 * (w - 0.5) + 0.16 * (nz - 0.5) + 0.06 * fuzz, 1.3)
    # heavy army serge: a pronounced twill under a nap
    o, w, _, _ = over(24, 'twill'); nap = strokes(N, 700, (0.02, 0.07), (0.7, 1.2), 5)
    D['serge'] = (0.04, G(w + 0.5 * o, 0.8) + 0.5 * fine + 0.6 * nap, 0.5 + 0.16 * (G(o, 1) - 0.5) + 0.18 * (nz - 0.5) + 0.08 * nap, 1.8)
    # tweed: two-tone herringbone with flecks
    o, w, i, j = over(32, 'herring'); fleck = G((rng.random((N, N)) > 0.992).astype(float), 1.2) * 8
    tone = np.where(o > 0, rng.normal(0.12, 0.06, 32)[i], rng.normal(-0.12, 0.06, 32)[j])
    D['tweed'] = (0.06, G(w + 0.4 * o, 0.7) + 0.5 * fine + 0.6 * nap + 0.3 * fleck, 0.5 + G(tone, 0.8) * 1.3 + 0.15 * (nz - 0.5) + 0.25 * np.clip(fleck, 0, 1), 2.0)
    w = weave(24, 'twill'); s = slub(24, 2, 0.8); D['twill'] = (0.03, w + 0.4 * fine + 0.4 * s, 0.5 + 0.3 * (w - 0.5) + 0.2 * (nz - 0.5) + 0.12 * s, 1.8)
    k = stockinette(8, 10, 1); D['knit'] = (0.06, k + 0.06 * fine, 0.28 + 0.42 * k + 0.1 * (nz - 0.5), 4.0)
    k = knit(16, 22); D['jersey'] = (0.04, k + 0.2 * fine, 0.42 + 0.2 * k + 0.1 * (nz - 0.5), 2.2)
    r = rib(8); D['rib'] = (0.06, r, 0.32 + 0.36 * r, 4.0)
    l = leather(); D['leather'] = (0.08, l, 0.5 + 0.2 * (l - l.mean()) + 0.15 * (nz - 0.5), 1.5)
    fl = G(np.random.default_rng(6).random((N, N)), (10, 0.6)); fl = (fl - fl.mean()) / fl.std()
    D['satin'] = (0.2, G(fbm2(N, 3, 3, 4), 3) + 0.004 * fl, 0.5 + 0.06 * (nz - 0.5) + 0.015 * fl, 5.0)
    D['smooth'] = (0.1, fine * 0.2 + 0.3 * fbm2(N, 6, 3, 13), 0.5 + 0.05 * (nz - 0.5), 0.6)
    # worn, pilled wool with slubs and dropped stitches
    k = stockinette(10, 12, 5, 0.2); sl = fbm2(N, 6, 4, 11)
    d1, _, _ = worley2(N, 14, 15); pills = ss(0.22, 0.05, d1) * ss(0.45, 0.6, fbm2(N, 5, 2, 16))
    felt = ss(0.45, 0.65, fbm2(N, 4, 3, 17))
    k = lerp(k, G(k, 4) * 0.8 + 0.1, felt * 0.8)
    D['worn'] = (0.07, k * (0.6 + 0.6 * sl) + 0.2 * fine + 0.4 * pills, 0.32 + 0.28 * k + 0.35 * (sl - 0.5) + 0.1 * pills, 3.5)
    a = G(np.random.default_rng(1).random((N, N)), (0.6, 12)); b = G(np.random.default_rng(2).random((N, N)), (12, 0.6))
    l2 = (a - a.mean()) / a.std() + (b - b.mean()) / b.std()
    D['linen'] = (0.06, l2 * 0.3 + weave(32) * 0.5, 0.5 + 0.07 * l2, 1.7)
    st = ss(0.06, 0.0, np.abs((xx * 4) % 1 - 0.5)); w = weave(32, 'twill')
    D['stripe'] = (0.05, w + 0.3 * st, 0.45 + 0.08 * (w - 0.5) + 0.4 * st, 1.0)
    c1 = ((xx * 2) % 1 < 0.5).astype(float); c2 = ((yy * 2) % 1 < 0.5).astype(float); c3 = (np.abs((xx * 2) % 1 - 0.75) < 0.03) | (np.abs((yy * 2) % 1 - 0.75) < 0.03)
    o, w, _, _ = over(48, 'twill')
    D['check'] = (0.12, w + 0.3 * fuzz, G(0.32 + 0.18 * c1 + 0.18 * c2 + 0.2 * c3, 0.8) + 0.08 * (o - 0.5), 1.2)
    # felt and velvet: matted fibres, crushed pile
    pile = fbm2(N, 4, 5, 23)
    D['felt'] = (0.08, 0.5 * fine + 0.8 * nap + 0.4 * pile, 0.5 + 0.2 * (pile - 0.5) + 0.1 * (nap - 0.2), 1.0)
    br = G(np.random.default_rng(3).random((N, N)), (0.5, 20)); br = (br - br.mean()) / br.std()
    scr = strokes(N, 30, (0.05, 0.25), (0.6, 1.0), 9, bend=0.1)
    D['metal'] = (0.1, br * 0.1 - scr * 0.5, 0.5 + 0.05 * br + 0.1 * scr, 1.0)
    w = weave(20); s = slub(20, 3, 0.7)
    D['canvas'] = (0.04, w + 0.5 * fine + 0.4 * s, 0.5 + 0.2 * (w - 0.5) + 0.16 * (nz - 0.5) + 0.08 * s, 2.3)
    # sheepskin
    curl = strokes(N, 900, (0.04, 0.1), (1.5, 3), 11, bend=1.2)
    D['fleece'] = (0.08, G(curl, 1.2) + 0.5 * fbm2(N, 10, 3, 12), 0.3 + 0.4 * unit(G(curl, 1.5)), 3.0)
    return D


def marks(n=512):
    """Shared tile of surface marks. R smudges and uneven sheen, G scratches and scuffs, B creases, A grime and stains."""
    rng = np.random.default_rng(21)
    even = lambda a: (np.argsort(np.argsort(a.ravel())) / a.size).reshape(a.shape)  # uniform over 0..1
    smudge = even(fbm2(n, 4, 5, 31) + 0.5 * G(strokes(n, 40, (0.1, 0.3), (8, 20), 32), 6))
    scr = np.maximum(strokes(n, 160, (0.02, 0.12), (0.7, 1.4), 33, 0.5, 0.7, 0.15), strokes(n, 60, (0.05, 0.2), (0.7, 1.2), 34, bend=0.2))
    # rubbed patches made of many short strokes
    rub = np.zeros((n, n)); Y, X = np.mgrid[0:n, 0:n]
    fields = [strokes(n, 1500, (0.01, 0.04), (0.8, 1.6), 40 + c, a, 0.25, 0.1, (0.2, 0.8)) for c, a in enumerate((0.2, 1.3, 2.4))]
    for c in range(9):
        cx, cy = rng.random(2) * n
        dx = (X - cx + n / 2) % n - n / 2; dy = (Y - cy + n / 2) % n - n / 2
        rub = np.maximum(rub, fields[c % 3] * np.exp(-(dx ** 2 + dy ** 2) / (n * rng.uniform(0.04, 0.09)) ** 2))
    scr = np.clip(np.maximum(scr, rub * 1.3), 0, 1)
    # creases: a few groups of soft, roughly parallel folds, as cloth gathers where it bends
    cr = np.zeros((n, n), np.float32)
    for c in range(16):
        cx, cy = rng.random(2) * n; a = rng.normal(0, 0.35) + (1.2 if c % 4 == 3 else 0)
        ca, sa = np.cos(a), np.sin(a); L = n * rng.uniform(0.07, 0.16); W = n * rng.uniform(0.008, 0.016)
        k = rng.integers(2, 5); gap = W * rng.uniform(3.0, 4.5); curve = rng.normal(0, 0.25)
        dx = (X - cx + n / 2) % n - n / 2; dy = (Y - cy + n / 2) % n - n / 2
        u = dx * ca + dy * sa; v = -dx * sa + dy * ca; v = v - curve * u * u / L
        for i in range(k):
            l = L * rng.uniform(0.6, 1.1); o = (i - (k - 1) / 2) * gap + rng.normal(0, W * 0.5); sh = rng.normal(0, L * 0.25)
            t = np.clip(1 - ((u - sh) / l) ** 2, 0, 1)
            cr = np.maximum(cr, (np.exp(-((v - o) / (W * (0.5 + 0.5 * t))) ** 2) * t ** 0.8 * rng.uniform(0.5, 1.0)).astype(np.float32))
    cr = np.clip(G(cr.astype(float), 1.5), 0, 1)
    # grime: soft soiling with harder-edged stains and specks
    base = fbm2(n, 3, 6, 37); st = fbm2(n, 6, 5, 38)
    stain = ss(0.56, 0.68, st) * 0.5 + np.exp(-((st - 0.6) / 0.02) ** 2) * 0.15
    d1, _, i1 = worley2(n, 24, 39); rad = rng.uniform(0.03, 0.16, i1.max() + 1)[i1] * (rng.random(i1.max() + 1) < 0.3)[i1]
    speck = G(ss(1.0, 0.3, d1 / np.maximum(rad, 1e-3)), 1.0) * ss(0.45, 0.65, fbm2(n, 5, 2, 40))
    grime = np.clip(0.75 * even(base) + 0.3 * G(stain, 2.5) * ss(0.3, 0.7, base) + 0.2 * speck, 0, 1)
    return [smudge, scr, cr, grime]


def stack4(a): return np.concatenate([a[..., :3], np.repeat(a[..., 3:], 3, -1)], 0)


def main():
    tiles, out = [], {}
    for name, (size, h, shade, k) in defs().items():
        h = np.asarray(h, float) * np.ones((N, N))
        n = height_to_normal(h, k, True)
        tiles.append(stack4(np.stack([n[..., 0], n[..., 1], np.clip(shade, 0, 1) * np.ones((N, N)), unit(G(h, 0.8))], -1)))
        out[name] = size
    assert out == TILE, out
    save_img(np.concatenate(tiles, 0), 'fabric/all.webp', 88)
    save_img(stack4(np.stack(marks(), -1)), 'fabric/marks.webp', 88)
    return out


TILE = {'cotton': 0.03, 'wool': 0.035, 'serge': 0.04, 'tweed': 0.06, 'twill': 0.03, 'knit': 0.06, 'jersey': 0.04, 'rib': 0.06, 'leather': 0.08,
        'satin': 0.2, 'smooth': 0.1, 'worn': 0.07, 'linen': 0.06, 'stripe': 0.05, 'check': 0.12, 'felt': 0.08, 'metal': 0.1, 'canvas': 0.04, 'fleece': 0.08}

if __name__ == '__main__': main()
