"""Tiling close-up detail for ship plating: one tile is 4 m of welded, riveted and patched hull,
weathered with scanned surfaces. Same layout as build_detail.py.
plating_c: r, g slope along u and v, b tone around 0.5.  plating_o: r roughness around 0.5, g bare wear, b grime.
python3 tests/the-matrix/machines/build_plating.py"""
import sys, os, random, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
import bake, scans
from scans import F, blur, z

N = 1024; M = 4.0; px = M / N
rng = random.Random(2069)
Y, X = np.mgrid[0:N, 0:N].astype(F)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def sdbox(x, y, cx, cy, hw, hh, r=0.0):
    qx = np.abs(x - cx) - hw + r; qy = np.abs(y - cy) - hh + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


H = np.zeros((N, N), F); tone = np.zeros((N, N), F); rough = np.zeros((N, N), F); edge = np.zeros((N, N), F); cav = np.zeros((N, N), F)


def rivets(x, y, x0, y0, x1, y1, m=9, pitch=22, r=3.2, h=2.2):
    out = np.zeros_like(x)
    def row(a, b, a0, a1, off):
        n = max(2, int((a1 - a0 - 2 * m) / pitch) + 1); st = (a1 - a0 - 2 * m) / (n - 1)
        i = np.clip(np.round((a - a0 - m) / st), 0, n - 1); d = np.hypot(a - (a0 + m + i * st), b - off)
        return h * np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))
    out = np.maximum(row(x, y, x0, x1, y0 + m), row(x, y, x0, x1, y1 - m))
    return np.maximum(out, np.maximum(row(y, x, y0, y1, x0 + m), row(y, x, y0, y1, x1 - m)))


def cell(x0, y0, x1, y1):
    s = (slice(y0, y1), slice(x0, x1)); x, y = X[s] + 0.5, Y[s] + 0.5
    w, h = x1 - x0, y1 - y0; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    d = -sdbox(x, y, cx, cy, w / 2, h / 2)          # distance inside the plate
    lvl = rng.uniform(-1.0, 1.5)
    hh = lvl * ss(0, 5, d) - 4.0 * ss(4, 0.5, d)
    # slight oil-canning of each plate
    hh += rng.uniform(-1.5, 2.0) * np.sin((x - x0) / w * math.pi) * np.sin((y - y0) / h * math.pi)
    t = np.full_like(x, rng.uniform(-0.09, 0.09)); r = np.full_like(x, rng.uniform(-0.08, 0.08))
    e = ss(14, 2, d) * ss(0, 3, d); c = ss(7, 0, d)
    kind = rng.random()
    if min(w, h) > 60 and rng.random() < 0.7:
        rv = rivets(x, y, x0, y0, x1, y1, pitch=rng.choice([18, 24, 30])); hh += rv; e = np.maximum(e, rv * 0.3)
    m = min(w, h) * rng.uniform(0.18, 0.3)
    sd = sdbox(x, y, cx, cy, w / 2 - m, h / 2 - m, 6); ins = ss(1.5, -2.5, sd)
    if min(w, h) < 70: kind = 1
    if kind < 0.16:      # louvres
        n = max(4, int((h - 2 * m) / 11)); q = ((y - y0 - m) / (h - 2 * m) * n) % 1
        hh += ins * (-5 + 4 * q); c = np.maximum(c, ins * (1 - q) * 0.9); t -= ins * 0.12
    elif kind < 0.32:    # bolted access hatch
        g = ss(3, 0, np.abs(sd)); hh += -3.5 * g + 1.5 * ins; c = np.maximum(c, g); e = np.maximum(e, ss(8, 2, np.abs(sd)) * 0.7)
        t += ins * rng.uniform(-0.08, 0.08)
        hh += rivets(x, y, x0 + m, y0 + m, x1 - m, y1 - m, 7, max(20, (w - 2 * m) / 2), 3.5, 2.5)
        hs = sdbox(x, y, cx + (w / 2 - m) * 0.6, cy, 3, min(14, h / 6), 2); hh += 3 * ss(1, -2, hs)
    elif kind < 0.44:    # pressed stiffening ribs
        n = max(3, int((w - 2 * m) / 16)); q = ((x - x0 - m) / (w - 2 * m) * n) % 1
        rb = ss(0.1, 0.3, q) * ss(0.8, 0.6, q); hh += 3 * rb * ins; c = np.maximum(c, ins * (1 - rb) * 0.5)
    elif kind < 0.56:    # doubler welded on
        hh += 3.5 * ins; e = np.maximum(e, ss(8, 1, np.abs(sd))); c = np.maximum(c, ss(8, 0, sd) * (1 - ins) * 0.8)
        t += ins * rng.choice([-0.12, 0.1, 0.14]); r += ins * rng.uniform(-0.1, 0.1)
    elif kind < 0.64:    # perforations
        p = 12; qx = ((x - x0) % p) - p / 2; qy = ((y - y0) % p) - p / 2; ho = ss(4, 2.5, np.hypot(qx, qy)) * ins
        hh -= 5 * ho; c = np.maximum(c, ho); t -= ho * 0.25
    elif kind < 0.74:    # stencilled bars
        bars = ((np.floor((x - x0) / 9) % 3) > 0) & (np.abs(y - cy) < 7) & (np.abs(x - cx) < w * 0.25) & (((x - x0) * 7 + y) % 5 > 0.5)
        t += bars * 0.22
    H[s], tone[s], rough[s], edge[s], cav[s] = hh, t, r, e, c


def split(x0, y0, x1, y1, lv=0):
    w, h = x1 - x0, y1 - y0
    if (max(w, h) < 150 or (lv > 2 and rng.random() < 0.25 and max(w, h) < 420)) and lv > 0: return cell(x0, y0, x1, y1)
    f = rng.uniform(0.3, 0.7)
    if w * rng.uniform(0.8, 1.6) > h and w > 120: s = int(x0 + w * f); split(x0, y0, s, y1, lv + 1); split(s, y0, x1, y1, lv + 1)
    elif h > 120: s = int(y0 + h * f); split(x0, y0, x1, s, lv + 1); split(x0, s, x1, y1, lv + 1)
    else: cell(x0, y0, x1, y1)


split(0, 0, N, N)

A, B, C, D = (scans.layers(i, N) for i in ('green_metal_rust', 'rusty_metal_04', 'Metal063', 'rusty_metal_05'))
# scratches dragged along the hull
nr = np.random.default_rng(7); scr = np.zeros((N, N), F)
for _ in range(260):
    x0, y0 = nr.uniform(0, N, 2); a = nr.normal(0, 0.25) if nr.random() < 0.8 else nr.uniform(0, 3.14); L = int(nr.uniform(15, 140))
    t = np.arange(L); xs = ((x0 + np.cos(a) * t).astype(int)) % N; ys = ((y0 + np.sin(a) * t + np.sin(t * 0.05) * 2).astype(int)) % N
    scr[ys, xs] = np.maximum(scr[ys, xs], np.sin(t / L * math.pi) * nr.uniform(0.4, 1))
scr = np.clip(blur(scr, 0.6) * 1.8, 0, 1)

wear = np.clip(ss(0.3, 1.3, edge * 1.6 + B['rust'] * 0.7 + D['tone'] * 0.3 - 0.5), 0, 1)
wear = np.maximum(wear, scr * 0.8)
# grime collects in seams and runs down from them (v points up the hull)
run = np.zeros_like(cav); acc = np.zeros(N, F)
for _ in range(2):
    for j in range(N - 1, -1, -1): acc = np.maximum(acc * 0.975, cav[j]); run[j] = acc
streak = np.clip(0.5 + A['tone'] * 0.3 + B['tone'] * 0.2, 0, 1)
grime = np.clip(cav * 0.9 + run * streak * 0.55 + ss(0.8, 2.2, D['rust']) * 0.5, 0, 1)

h = H + C['h'] * 0.25 + D['h'] * 0.35 + A['h'] * 0.2 - wear * 0.8 - scr
h = blur(h, 0.7)
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
n = np.clip(np.dstack([-gx, -gy]) * 0.9, -1, 1)
tn = tone + A['tone'] * 0.06 + C['tone'] * 0.05 + D['tone'] * 0.04 - cav * 0.2
tn = np.where(tone > 0.2, tn - ss(0, 1.5, B['rust']) * 0.2, tn)
rg = rough + C['rough'] * 0.1 + A['rough'] * 0.08
bake.save(f'{bake.OUT}/plating_c.webp', np.dstack([n * 0.5 + 0.5, np.clip(0.5 + tn, 0, 1)]), 82)
bake.save(f'{bake.OUT}/plating_o.webp', np.dstack([np.clip(0.5 + rg, 0, 1), wear, grime]), 80, 768)
