# blender -b --python ao.py -- in.npz out.npy radius rays
# Per-corner ambient occlusion for a triangle soup (V, N, occ), using Blender's BVH.
# Samples buried inside other parts are replaced by the best sample of their triangle.
import sys, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, dst, radius, rays = sys.argv[sys.argv.index('--') + 1:]
radius, rays = float(radius), int(rays)
d = np.load(src); V = d['V'].astype(np.float64); N = d['N'].astype(np.float64)
occ = d['occ'] if 'occ' in d else np.ones(len(V), bool)
O = V[occ]
tree = BVHTree.FromPolygons(O.reshape(-1, 3).tolist(), np.arange(len(O) * 3).reshape(-1, 3).tolist())
k = np.arange(rays) + 0.5
r = np.sqrt(k / rays); a = k * 2.39996
H = np.column_stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)])
eps = radius * 0.01
cache = {}

def sample(p, n):
    key = (round(p[0] / eps), round(p[1] / eps), round(p[2] / eps), round(n[0] * 5), round(n[1] * 5), round(n[2] * 5))
    if key in cache: return cache[key]
    t = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-12
    b = np.cross(n, t)
    D = (H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * n).tolist()
    o = Vector(p + n * eps); oc = 0.0; back = 0
    for dd in D:
        h = tree.ray_cast(o, dd, radius)
        if h[0] is not None:
            oc += 1 - (h[3] / radius) ** 2
            if h[1].dot(dd) > 0: back += 1
    res = -1.0 if back > rays * 0.4 else 1 - oc / rays
    cache[key] = res
    return res

out = np.ones((len(V), 3), np.float32)
for i in range(len(V)):
    c = V[i].mean(0); s = []
    for j in range(3):
        inward = c - V[i, j]; l = np.linalg.norm(inward)
        s.append(sample(V[i, j] + inward * min(0.5, eps * 8 / max(l, 1e-9)), N[i, j]))
    good = [x for x in s if x >= 0]
    if len(good) < 3:
        n = N[i].mean(0); n /= np.linalg.norm(n) + 1e-12
        m = sample(c, n)
        fill = m if m >= 0 else (max(good) if good else 0.5)
        s = [x if x >= 0 else fill for x in s]
    out[i] = s
np.save(dst, out)
print('ao done', len(cache))
