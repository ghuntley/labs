"""Paints the foliage atlas: 4x2 cells of 512 px.
0 broadleaf cluster, 1 conifer bough, 2 jungle leaves, 3 palm frond, 4 grass, 5 reeds, 6 bush, 7 fern."""
import math, numpy as np, cv2
from scipy import ndimage
from common import save

S = 1024  # drawn at 2x
rng = np.random.default_rng(4)

class Cell:
    def __init__(s): s.c = np.zeros((S, S, 3), np.float32); s.a = np.zeros((S, S), np.float32)
    def poly(s, pts, col):
        p = np.round(np.array(pts) * 4).astype(np.int32)
        x0, y0 = np.maximum(p.min(0) // 4 - 2, 0); x1, y1 = np.minimum(p.max(0) // 4 + 3, S)
        if x1 <= x0 or y1 <= y0: return
        m = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillPoly(m, [p - [x0 * 4, y0 * 4]], 255, cv2.LINE_AA, 2)
        m = m[..., None].astype(np.float32) / 255
        s.c[y0:y1, x0:x1] = s.c[y0:y1, x0:x1] * (1 - m) + np.array(col, np.float32) * m
        s.a[y0:y1, x0:x1] = np.maximum(s.a[y0:y1, x0:x1], m[..., 0])
    def line(s, pts, w0, w1, col):
        pts = np.array(pts, float); n = len(pts)
        d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; nr = np.stack([-d[:, 1], d[:, 0]], 1)
        w = np.linspace(w0, w1, n)[:, None]
        s.poly(np.concatenate([pts + nr * w, (pts - nr * w)[::-1]]), col)
    def leaf(s, x, y, ang, L, W, col, n=7, fold=.78, shape=.8):
        d = np.array([math.cos(ang), math.sin(ang)]); nr = np.array([-d[1], d[0]]); o = np.array([x, y])
        t = np.linspace(0, 1, n); w = np.sin(t * math.pi) ** shape * W * (1.15 - .4 * t)
        mid = o + d * (t[:, None] * L); bend = rng.normal(0, .08) * L
        mid = mid + nr * (np.sin(t * math.pi) * bend)[:, None]
        col = np.array(col)
        s.poly(np.concatenate([mid, (mid + nr * w[:, None])[::-1]]), col)
        s.poly(np.concatenate([mid, (mid - nr * w[:, None])[::-1]]), col * fold)

def jit(c, k=.15): c = np.array(c) * rng.uniform(1 - k, 1 + k); return np.clip(c + rng.normal(0, .015, 3), 0, 1)
G1 = (.30, .40, .14); BARK = (.25, .19, .13)

def cluster(base, n=900, L=(40, 70), W=.32, spread=400):
    c = Cell(); ctr = np.array([S / 2, S / 2])
    tips = []
    for i in range(9):
        a = i / 9 * 6.283 + rng.uniform(-.3, .3); r = spread * rng.uniform(.6, 1)
        e = ctr + np.array([math.cos(a), math.sin(a)]) * r; m = (ctr + e) / 2 + rng.normal(0, 30, 2)
        c.line([ctr + [0, 120], m, e], 9, 2, BARK); tips.append((m, e))
    for i in range(n):
        depth = i / n
        if rng.random() < .6: m, e = tips[rng.integers(9)]; p = m + (e - m) * rng.uniform(-.6, 1.05) + rng.normal(0, 70, 2)
        else: a = rng.uniform(0, 6.283); r = spread * math.sqrt(rng.random()); p = ctr + np.array([math.cos(a), math.sin(a)]) * r
        v = p - ctr; l = np.linalg.norm(v)
        if l > 440: p = ctr + v / l * 440
        shade = (.45 + .75 * depth) * (1.1 - .25 * (p[1] / S))
        c.leaf(*p, math.atan2(v[1], v[0]) + rng.normal(0, .9), rng.uniform(*L), rng.uniform(*L) * W, jit(base) * shade)
    return c

def conifer():
    c = Cell(); base = np.array([.17, .28, .14])
    # bough hanging from top centre downward
    def twig(p, a, L, w, lvl):
        n = 16 if lvl == 0 else 6; pts = [np.array(p, float)]; a0 = a
        for i in range(n): a = a0 + (a - a0) * .7 + rng.normal(0, .05); pts.append(pts[-1] + np.array([math.cos(a), math.sin(a)]) * L / n)
        c.line(pts, w, 1.5, BARK)
        for i in range(1, n + 1):
            for sd in (-1, 1):
                if lvl < 1 and i < n: twig(pts[i], a + sd * rng.uniform(.75, 1.05), min(L * (.5 - .4 * i / n), 430) * rng.uniform(.85, 1.1), w * .5, lvl + 1)
                for _ in range(16 if lvl else 10):
                    q = pts[i - 1] + (pts[i] - pts[i - 1]) * rng.random(); b = a + sd * rng.uniform(.3, 1.3); l = rng.uniform(34, 62)
                    c.line([q, q + np.array([math.cos(b), math.sin(b)]) * l], 5, 2, jit(base, .25) * rng.uniform(.7, 1.6))
    twig((S / 2, 20), math.pi / 2, 950, 12, 0)
    return c

def frond(base=(.28, .40, .13), n=46, W=13, droop=.5):
    c = Cell(); pts = [np.array([S / 2 + math.sin(t * 2) * 40, 1000 - t * 960]) for t in np.linspace(0, 1, 40)]
    for i in range(n):
        t = .08 + .9 * i / n; p = pts[int(t * 39)]; L = 470 * math.sin(min(1, t * 1.1 + .1) * math.pi) ** .7 + 40
        for sd in (-1, 1):
            a = -math.pi / 2 + sd * (1.25 - .6 * t); q = [p.copy()]
            for k in range(6): a += sd * droop * .12; q.append(q[-1] + np.array([math.cos(a), math.sin(a)]) * L / 6)
            c.line(q, W, 1.5, jit(base) * rng.uniform(.75, 1.2))
    c.line(pts, 9, 2, (.42, .42, .22))
    return c

def grass(n=110, H=(250, 950), W=9, base=(.36, .42, .17), lean=200, heads=False):
    c = Cell()
    for i in range(n):
        x = rng.uniform(60, 960); h = rng.uniform(*H) * (.45 + .55 * math.sin(x / S * math.pi)); b = np.clip(rng.normal(0, lean) + (x - S / 2) * .5, 20 - x, 1000 - x)
        t = np.linspace(0, 1, 8); pts = np.stack([x + b * t ** 2, 1020 - h * t * (1 - .15 * abs(b) / 300)], 1)
        col = jit(base, .2) * (.75 + .4 * i / n)
        if rng.random() < .15: col = jit((.55, .48, .28)) * (.6 + .5 * i / n)
        for k in range(7): c.line(pts[k:k + 2], W * (1 - t[k] * .9), W * (1 - t[k + 1] * .9), col * (.65 + .5 * t[k]))
        if heads and rng.random() < .12: c.line([pts[-2] + [0, 40], pts[-2] + [b * .03, -50]], 11, 9, jit((.30, .21, .13)))
    return c

def jungle():
    c = Cell(); ctr = np.array([S / 2, S / 2 + 60])
    for i in range(44):
        a = i * 2.4 + rng.uniform(-.2, .2); r = rng.uniform(20, 260); p = ctr + np.array([math.cos(a), math.sin(a)]) * r
        c.line([ctr, p], 6, 4, (.25, .3, .12))
        L = min(rng.uniform(170, 280), 500 - r); col = jit((.2, .34, .12), .2) * (.55 + .7 * i / 44)
        c.leaf(*p, a + rng.normal(0, .3), L, L * .24, col, 12, .72, .7)
    return c

def fern(): return frond((.24, .40, .12), 30, 20, .2)

cells = [cluster(G1), conifer(), jungle(), frond(), grass(), grass(60, (600, 960), 9, (.38, .42, .2), 70, True), cluster((.33, .38, .17), 1300, (28, 50), .35, 420), fern()]
A = np.zeros((1024, 2048, 4), np.float32)
for i, c in enumerate(cells):
    # un-premultiply edges and bleed colour into empty texels
    a = c.a
    small = cv2.resize(np.dstack([c.c, a]), (512, 512), interpolation=cv2.INTER_AREA)
    rgb, al = small[..., :3], small[..., 3]
    acc = rgb.copy(); w = al.copy(); out = rgb / np.maximum(al, 1e-3)[..., None]
    fill = np.zeros_like(rgb); done = al > .3
    fill[done] = out[done]
    for sg in (4, 12, 40):
        num = ndimage.gaussian_filter(acc, (sg, sg, 0)); den = ndimage.gaussian_filter(w, sg)
        m = ~done & (den > 1e-3); fill[m] = num[m] / den[m][:, None]; done |= m
    fill[~done] = out[al > .5].mean(0) if (al > .5).any() else .3
    A[(i // 4) * 512:(i // 4 + 1) * 512, (i % 4) * 512:(i % 4 + 1) * 512] = np.dstack([np.clip(fill, 0, 1), np.clip(al * 1.25, 0, 1)])
save(A, 'tex/foliage.webp', 88, exact=True, alpha_quality=90)
