"""Bakes the webbed dial of the great clock, the floor grating and the Strangers' tracery."""
import os, sys, math
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import Voronoi, cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

rng = np.random.default_rng(12)

# ------------------------------------------------------------------ dial
N = 1024; sh = (N, N); c = N / 2
yy, xx = np.mgrid[0:N, 0:N]; X = (xx - c) / c; Y = (yy - c) / c; R = np.hypot(X, Y); A = np.arctan2(Y, X)

# A web of bowed arcs and crooked spokes, drawn by hand.
im, dr = canvas(sh, 2)
def P2(r, a): return (N + math.cos(a) * r * N, N + math.sin(a) * r * N)
def stroke(pts, w0, w1=None):
    w1 = w0 if w1 is None else w1
    for i in range(len(pts) - 1):
        w = w0 + (w1 - w0) * i / (len(pts) - 1)
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        dr.line([x0, y0, x1, y1], fill=255, width=max(1, int(w))); dr.ellipse([x1 - w / 2, y1 - w / 2, x1 + w / 2, y1 + w / 2], fill=255)
def crook(p, q, bow=0.0, n=16, jit=0.004):
    (r0, a0), (r1, a1) = p, q; out = []; o = 0
    for i in range(n + 1):
        t = i / n; o = o * 0.7 + rng.normal(0, jit)
        out.append(P2(r0 + (r1 - r0) * t + bow * math.sin(t * math.pi) + o, a0 + (a1 - a0) * t + o))
    return out
rings = [(0.12, 6), (0.26, 9), (0.44, 12), (0.64, 16), (0.84, 22), (1.0, 22)]
nodes = []
for ri, (r, n) in enumerate(rings):
    o = rng.random() * 6.28; row = []
    for i in range(n):
        a = o + (i + rng.uniform(-0.28, 0.28)) / n * 6.2832
        rr = r + (rng.uniform(-0.05, 0.05) * (0.4 + r) if 0 < ri < 5 else 0)
        row.append((rr, a % 6.2832))
    nodes.append(sorted(row, key=lambda q: q[1]))
for ri, row in enumerate(nodes):
    n = len(row)
    for i in range(n):
        p, q = row[i], row[(i + 1) % n]
        if q[1] < p[1]: q = (q[0], q[1] + 6.2832)
        if ri == 0 or ri == 5: stroke(crook(p, q, 0, 12, 0), 16 if ri == 0 else 40)
        elif rng.random() < 0.85: stroke(crook(p, q, rng.uniform(-0.03, 0.05)), rng.uniform(9, 17), rng.uniform(9, 17))
        if ri < 5:
            nxt = nodes[ri + 1]
            best = sorted(nxt, key=lambda m: abs((m[1] - p[1] + math.pi) % 6.2832 - math.pi))
            for m in best[:1 + (rng.random() < 0.45)]:
                da = (m[1] - p[1] + math.pi) % 6.2832 - math.pi
                stroke(crook(p, (m[0], p[1] + da), rng.uniform(-0.02, 0.02)), rng.uniform(14, 20), rng.uniform(8, 14))
# sweeping arcs like the ribs of a leaf
for i in range(5):
    a0 = i / 7 * 6.28 + rng.uniform(0, 0.5)
    stroke([P2(0.12 + 0.88 * t, a0 + 1.3 * t ** 1.3) for t in np.linspace(0, 1, 60)], 16, 7)
for i in range(60):
    a = i / 60 * 6.2832; big = i % 5 == 0
    stroke([P2(0.88 if big else 0.94, a), P2(1.0, a)], 18 if big else 7)
stroke([P2(0.95, t) for t in np.linspace(0, 6.2832, 200)], 9)
lead = arr(im, sh)
lead = ss(0.35, 0.65, nd.gaussian_filter(lead, 2.5))  # fillets at the joints
lab, nl = nd.label(lead < 0.5)
dist = nd.distance_transform_edt(lead < 0.5) / c

im, dr = canvas(sh, 2)
def vein(x, y, a, L, w, depth):
    for _ in range(int(L)):
        nx, ny = x + math.cos(a) * 7, y + math.sin(a) * 7
        dr.line([x, y, nx, ny], fill=255, width=max(1, int(w)))
        x, y = nx, ny; a += rng.normal(0, 0.22); w *= 0.965
        if depth < 4 and rng.random() < 0.1: vein(x, y, a + rng.choice([-1, 1]) * rng.uniform(0.4, 1.0), L * 0.6, w * 0.8, depth + 1)
for i in range(160):
    a = rng.random() * 6.28; r = rng.uniform(0.1, 0.98) * N
    vein(N + math.cos(a) * r, N + math.sin(a) * r, rng.random() * 6.28, rng.uniform(15, 50), 4.5, 0)
veins = arr(im, sh)

cloud = fbm(sh, 200, 6, 11); fine = fbm(sh, 40, 4, 12)
marble = 1 - np.abs(fbm(sh, 260, 5, 13) - 0.5) * 2
tone = rng.random(nl + 1)[lab]
inner = ss(0.0, 0.1, nd.gaussian_filter(dist, 6))
lum = (0.7 + 0.35 * inner) * (0.55 + 0.75 * cloud) * (0.8 + 0.35 * tone) * (0.85 + 0.3 * fine)
lum *= 1.2 - 0.4 * R
milky = ss(0.8, 0.9, tone) * 0.7 + ss(0.93, 0.99, marble) * 0.3
cyan = np.array([0.04, 0.55, 0.55]); pale = np.array([0.7, 0.95, 0.85]); olive = np.array([0.3, 0.32, 0.12])
col = mix(olive, cyan, ss(0.3, 0.65, lum))
col = mix(col, pale, np.clip(ss(1.05, 1.5, lum) + milky * inner, 0, 1))
col = col * np.clip(lum + milky * 0.3, 0, 1.3)[..., None]
col = mix(col, np.array([0.3, 0.22, 0.08]), veins * 0.55)
grime = ss(0.025, 0.0, dist) * (0.3 + cloud)
col = mix(col, np.array([0.14, 0.11, 0.04]), np.clip(grime * 0.75, 0, 1))
col = mix(col, np.array([0.012, 0.012, 0.01]), lead)
col *= (R < 1)[..., None]
save('dial.webp', srgb(col), 88)

# ------------------------------------------------------------------ grating (tiles)
N = 512; sh = (N, N); yy, xx = np.mgrid[0:N, 0:N] / N
# bearing bars one way, cross rods the other, with a heavier frame
u = (xx * 12) % 1; v = (yy * 6) % 1
bar = ss(0.27, 0.2, np.abs(u - 0.5))
rod = ss(0.12, 0.08, np.abs(v - 0.5))
frame = np.maximum(ss(0.03, 0.022, np.minimum(xx, 1 - xx)), ss(0.03, 0.022, np.minimum(yy, 1 - yy)))
solid = np.maximum.reduce([bar, rod, frame])
n = fbm(sh, 128, 5, 21, tile=True)
# light from below, uneven
glow = (1 - solid) * (0.55 + 0.6 * fbm(sh, 256, 3, 22, tile=True)) * (0.5 + 0.5 * np.abs(np.cos(u * 3.1416)))
metal = (0.05 + 0.08 * n) * solid
save('grate_e.webp', np.stack([glow, glow, glow], -1), 85)
h = nd.gaussian_filter(bar * 0.8 + rod * 0.6 + frame, 1.2, mode='wrap')
save('grate_n.webp', normal_map(h, 6, tile=True), 88)
alb = np.stack([metal * 0.9, metal, metal * 1.05], -1) + 0.005
save('grate_c.webp', srgb(alb), 85)

# ------------------------------------------------------------------ tracery: pierced organic lattice (alpha in the image)
N = 512; sh = (N, N); yy, xx = np.mgrid[0:N, 0:N] / N
s3 = rng.random((60, 2))
tiled = np.concatenate([s3 + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
wx = (fbm(sh, 200, 3, 31, tile=True) - 0.5) * 0.1; wy = (fbm(sh, 200, 3, 32, tile=True) - 0.5) * 0.1
d3, _ = cKDTree(tiled).query(np.stack([(xx + wx).ravel(), (yy + wy).ravel()], 1), k=3)
e3 = (d3[:, 1] - d3[:, 0]).reshape(sh); j3 = (d3[:, 2] - d3[:, 0]).reshape(sh)
w3 = 0.009 + 0.014 * ss(0.06, 0.0, j3) + 0.006 * fbm(sh, 128, 3, 33, tile=True)
web = ss(w3, w3 * 0.7, e3)
h = nd.gaussian_filter(ss(w3 * 1.2, 0, e3), 1.5, mode='wrap')
n = fbm(sh, 64, 4, 34, tile=True)
col = mix(np.array([0.03, 0.035, 0.035]), np.array([0.16, 0.13, 0.08]), np.clip(h * 0.8 + (n - 0.5), 0, 1))
save('web.webp', np.dstack([srgb(col), web]), 85)
