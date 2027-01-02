"""Tileable cloth prints. Each texel holds the share of the second colour (r), of the third (g) and a shade (b, 0.5 neutral).
Tile sizes in metres must match PATTERNS in games/big-lebowski/js/cast/fig/materials.js."""
import numpy as np, cv2
from scipy import ndimage
from geo import *

N = 512
yy, xx = np.mgrid[0:N, 0:N] / N


def band(t, a, b, soft=0.004):
    t = t % 1.0
    return ss(a - soft, a + soft, t) * ss(b + soft, b - soft, t)


def sett(t, spec):
    """spec: list of (width, value)."""
    tot = sum(w for w, _ in spec); out = np.zeros_like(t); x = 0
    for w, v in spec:
        if v: out = np.maximum(out, band(t, x / tot, (x + w) / tot) * v)
        x += w
    return out


def plaid(a, b):
    tw = 0.5 + 0.5 * np.sin((xx + yy) * 2 * np.pi * 96)
    A = lerp(sett(xx, a), sett(yy, a), 0.35 + 0.3 * tw); B = lerp(sett(xx, b), sett(yy, b), 0.35 + 0.3 * tw)
    return A, B, 0.5 + 0.04 * (tw - 0.5)


def canvas():
    return np.zeros((N, N), np.float32)


def wrapdraw(img, fn, x, y):
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): fn(img, int(x + i * N), int(y + j * N))


def scatter(n, seed, jit=0.35):
    rng = np.random.default_rng(seed); k = int(np.ceil(np.sqrt(n)))
    return [(((i + 0.5 * (j % 2) + rng.uniform(-jit, jit)) / k % 1) * N, ((j + rng.uniform(-jit, jit)) / k % 1) * N) for i in range(k) for j in range(k)]


def flower(img, x, y, r, petals=5, rot=0.0, v=1.0):
    for p in range(petals):
        a = rot + p * 2 * np.pi / petals
        cv2.ellipse(img, (int(x + np.cos(a) * r * 0.55), int(y + np.sin(a) * r * 0.55)), (int(r * 0.5), int(r * 0.32)), np.degrees(a), 0, 360, v, -1, cv2.LINE_AA)


def leaf(img, x, y, r, rot, v=1.0):
    cv2.ellipse(img, (int(x), int(y)), (int(r), int(r * 0.35)), np.degrees(rot), 0, 360, v, -1, cv2.LINE_AA)


def defs():
    D = {}
    D['plaid'] = plaid([(10, 0), (8, 1), (3, 0), (2, 0.7), (3, 0), (8, 1)], [(13, 0), (2, 1), (8, 0), (1, 1), (10, 0)])
    D['madras'] = plaid([(6, 0), (10, 0.8), (2, 0), (4, 0.5), (8, 0), (3, 1)], [(3, 0), (1, 1), (8, 0), (3, 0.8), (10, 0), (5, 0.6), (3, 0)])
    D['check'] = plaid([(1, 0), (1, 1)], [(1, 0)])
    D['buffalo'] = plaid([(1, 0), (1, 1)], [(20, 0), (1, 0.5), (19, 0)])
    D['window'] = plaid([(30, 0), (1.5, 1)], [(14, 0), (1, 0.8), (16, 0)])
    D['stripe'] = (band(yy, 0.25, 0.75), band(yy, 0.05, 0.12), 0.5 + 0 * xx)
    D['vstripe'] = (band(xx, 0.3, 0.7), band(xx, 0.1, 0.16), 0.5 + 0 * xx)
    D['awning'] = (sett(xx, [(5, 0), (5, 1), (1, 0), (1, 1), (1, 0), (5, 1)]), sett(xx, [(2, 0), (1, 1), (15, 0)]), 0.5 + 0 * xx)
    D['diag'] = (band(xx + yy, 0.2, 0.5), band(xx + yy, 0.6, 0.68), 0.5 + 0 * xx)
    # polka dots
    u, v = (xx * 4) % 1 - 0.5, (yy * 4) % 1 - 0.5; u2 = ((xx * 4) + 0.5) % 1 - 0.5; v2 = ((yy * 4) + 0.5) % 1 - 0.5
    D['dots'] = (ss(0.2, 0.17, np.hypot(u, v)), ss(0.12, 0.09, np.hypot(u2, v2)), 0.5 + 0 * xx)
    # small blossoms
    rng = np.random.default_rng(3); A, B = canvas(), canvas()
    for x, y in scatter(25, 3):
        r = rng.uniform(22, 34); a = rng.uniform(0, 6.28)
        for k in range(2): wrapdraw(B, lambda im, X, Y, k=k: leaf(im, X + np.cos(a + k * 2) * r * 1.2, Y + np.sin(a + k * 2) * r * 1.2, r * 0.7, a + k * 2), x, y)
        wrapdraw(A, lambda im, X, Y: flower(im, X, Y, r, 5, a), x, y)
        wrapdraw(B, lambda im, X, Y: cv2.circle(im, (X, Y), int(r * 0.22), 1.0, -1, cv2.LINE_AA), x, y)
    D['floral'] = (A, B, 0.5 + 0.1 * (fbm2(N, 16, 2, 1) - 0.5))
    # hibiscus and palm leaves
    rng = np.random.default_rng(5); A, B, S = canvas(), canvas(), canvas()
    for x, y in scatter(9, 5, 0.3):
        a = rng.uniform(0, 6.28)
        def frond(im, X, Y, a=a):
            for k in range(9):
                t = k / 9; px, py = X + np.cos(a) * t * 150, Y + np.sin(a) * t * 150
                for sg in (-1, 1): leaf(im, px + np.cos(a + sg) * 22, py + np.sin(a + sg) * 22, 34 * (1 - t * 0.6) + 6, a + sg * 0.9)
        wrapdraw(B, frond, x, y)
    for x, y in scatter(9, 6, 0.3):
        r = rng.uniform(50, 70); a = rng.uniform(0, 6.28)
        wrapdraw(A, lambda im, X, Y: flower(im, X, Y, r, 5, a), x, y)
        wrapdraw(S, lambda im, X, Y: flower(im, X, Y, r * 0.45, 5, a + 0.6), x, y)
        wrapdraw(S, lambda im, X, Y: cv2.circle(im, (X, Y), int(r * 0.12), -1.0, -1, cv2.LINE_AA), x, y)
    D['aloha'] = (A, B * (1 - A), 0.5 + 0.25 * S)
    # nineties geometric surf print
    rng = np.random.default_rng(8); A, B, S = canvas(), canvas(), canvas()
    for i, (x, y) in enumerate(scatter(36, 8, 0.4)):
        r = rng.uniform(18, 40); a = rng.uniform(0, 6.28); im = A if i % 2 else B; kind = i % 3
        def shape(im, X, Y, r=r, a=a, kind=kind):
            if kind == 0: cv2.fillPoly(im, [np.array([[X + np.cos(a + k * 2.1) * r, Y + np.sin(a + k * 2.1) * r] for k in range(3)], np.int32)], 1.0, cv2.LINE_AA)
            elif kind == 1: cv2.circle(im, (X, Y), int(r * 0.6), 1.0, int(r * 0.3), cv2.LINE_AA)
            else: cv2.polylines(im, [np.array([[X + np.cos(a) * (k - 3) * r * 0.4 - np.sin(a) * (k % 2 - 0.5) * r * 0.7, Y + np.sin(a) * (k - 3) * r * 0.4 + np.cos(a) * (k % 2 - 0.5) * r * 0.7] for k in range(7)], np.int32)], False, 1.0, 8, cv2.LINE_AA)
        wrapdraw(im, shape, x, y)
    D['surf'] = (A, B, 0.5 + 0.12 * (fbm2(N, 8, 3, 2) - 0.5))
    # paisley-ish swirls
    n1 = fbm2(N, 4, 3, 11); n2 = fbm2(N, 6, 2, 12)
    w = np.sin((n1 * 9 + xx * 2) * np.pi * 2 * 0.5 + 0) ; w = np.sin(n1 * 28)
    D['swirl'] = (ss(0.2, 0.5, w) * ss(0.35, 0.5, n2), ss(0.75, 0.9, np.sin(n2 * 34)), 0.5 + 0.1 * w)
    # camouflage
    c1, c2, c3 = fbm2(N, 5, 3, 21), fbm2(N, 6, 3, 22), fbm2(N, 8, 3, 23)
    D['camo'] = (ss(0.5, 0.52, c1), ss(0.58, 0.6, c2), 0.5 - 0.3 * ss(0.62, 0.64, c3))
    # leopard
    d1, d2, i = worley2(N, 8, 4); nz = fbm2(N, 16, 2, 5)
    ring = ss(0.42, 0.36, d1 + (nz - 0.5) * 0.3) * ss(0.2, 0.26, d1 + (nz - 0.5) * 0.3) * ss(0.35, 0.45, fbm2(N, 24, 2, 6))
    D['leopard'] = (ring, ss(0.26, 0.2, d1 + (nz - 0.5) * 0.3), 0.5 + 0 * xx)
    # argyle
    u, v = (xx + yy) * 2, (xx - yy) * 2
    D['argyle'] = (((np.floor(u) + np.floor(v)) % 2), np.maximum(band(u + 0.5, 0.0, 0.03), band(v + 0.5, 0.0, 0.03)), 0.5 + 0 * xx)
    # herringbone
    col = np.floor(xx * 8); s = np.where(col % 2, 1, -1)
    D['tweed'] = (0.5 * band(yy * 24 + s * xx * 24, 0.2, 0.6, 0.08), 0.6 * ss(0.62, 0.7, fbm2(N, 64, 1, 9)), 0.5 + 0.2 * (fbm2(N, 32, 2, 10) - 0.5))
    # zigzag knit
    z = np.abs((xx * 4) % 1 - 0.5)
    D['zigzag'] = (band(yy * 2 + z * 0.5, 0.2, 0.45), band(yy * 2 + z * 0.5, 0.6, 0.7), 0.5 + 0 * xx)
    # houndstooth-like small motif for ties
    u, v = ((xx + yy) * 6) % 1 - 0.5, ((xx - yy) * 6) % 1 - 0.5
    D['motif'] = (ss(0.2, 0.16, np.maximum(abs(u), abs(v))), ss(0.08, 0.05, np.hypot(u, v)), 0.5 + 0 * xx)
    # batik / tie dye
    t = fbm2(N, 3, 4, 31); t2 = fbm2(N, 5, 3, 32)
    D['batik'] = (ss(0.4, 0.6, t), ss(0.55, 0.7, t2), 0.5 + 0.3 * (fbm2(N, 12, 3, 33) - 0.5))
    # heather
    D['heather'] = (0.6 * ss(0.45, 0.65, ndimage.gaussian_filter(np.random.default_rng(1).random((N, N)), (1, 3), mode='wrap') * 6 - 2.5), 0 * xx, 0.5 + 0.1 * (fbm2(N, 16, 2, 3) - 0.5))
    # paint spatter
    rng = np.random.default_rng(12); A, B = canvas(), canvas()
    for i in range(140):
        x, y = rng.uniform(0, N, 2); r = rng.pareto(2.5) * 3 + 1.5; im = A if i % 2 else B
        wrapdraw(im, lambda im, X, Y, r=r: cv2.circle(im, (X, Y), int(min(r, 26)), 1.0, -1, cv2.LINE_AA), x, y)
    D['spatter'] = (A, B, 0.5 + 0 * xx)
    # sequins
    d1, _, i = worley2(N, 16, 7)
    D['sequin'] = ((i % 3 == 0) * 0.7, (i % 5 == 0) * 0.8, 0.25 + 0.5 * ((i * 0.618) % 1) * ss(0.6, 0.3, d1))
    return D


TILE = {'plaid': 0.12, 'madras': 0.14, 'check': 0.02, 'buffalo': 0.08, 'window': 0.08, 'stripe': 0.04, 'vstripe': 0.04, 'awning': 0.12, 'diag': 0.05, 'dots': 0.08,
        'floral': 0.2, 'aloha': 0.36, 'surf': 0.3, 'swirl': 0.25, 'camo': 0.4, 'leopard': 0.2, 'argyle': 0.16, 'tweed': 0.06, 'zigzag': 0.12, 'motif': 0.08,
        'batik': 0.4, 'heather': 0.15, 'spatter': 0.4, 'sequin': 0.1}


def main():
    D = defs(); assert set(D) == set(TILE)
    for k, (a, b, s) in D.items():
        img = np.stack([np.broadcast_to(np.asarray(c, float), (N, N)) for c in (a, b, s)], -1)
        save_img(cv2.resize(img.astype(np.float32), (256, 256), interpolation=cv2.INTER_AREA), f'pattern/{k}.webp', 90)


if __name__ == '__main__': main()
