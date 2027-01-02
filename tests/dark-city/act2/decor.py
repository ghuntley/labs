"""Decorative surfaces for the houses: a knotted rug and a pressed-tin ceiling.
python3 tests/dark-city/act2/decor.py"""
import os, sys, math
import numpy as np
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *


def rug():
    W, H = 1024, 704
    sh = (H, W)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    # mirrored quadrant coordinates in units of half the height
    u = np.abs(xx - W / 2) / (H / 2); v = np.abs(yy - H / 2) / (H / 2)
    A = W / H
    edge = np.minimum(A - u, 1 - v)
    red, navy, ivory, gold, teal, rose, dark = [np.array(c) for c in [(0.36, 0.05, 0.04), (0.03, 0.05, 0.12), (0.62, 0.55, 0.42), (0.5, 0.3, 0.1), (0.08, 0.2, 0.2), (0.5, 0.18, 0.14), (0.05, 0.03, 0.03)]]
    col = np.zeros(sh + (3,)) + red

    def put(m, c):
        nonlocal col
        col = mix(col, c, np.clip(m, 0, 1))

    def rosette(cx, cy, R, n=8, rot=0.0):
        dx, dy = cx, cy
        r = np.hypot(dx, dy); a = np.arctan2(dy, dx) + rot
        return r, a, R * (0.75 + 0.25 * np.cos(a * n))

    def flower(dx, dy, R, c1, c2, c3, n=8):
        r, a, rr = rosette(dx, dy, R, n)
        put(ss(rr + 0.01, rr, r), dark)
        put(ss(rr, rr - 0.012, r), c1)
        r2 = R * (0.45 + 0.15 * np.cos(a * n + math.pi))
        put(ss(r2, r2 - 0.01, r), c2)
        put(ss(R * 0.22, R * 0.18, r), c3)

    # field lattice of vines
    s = 0.12
    gx, gy = u / s, v / s
    cx, cy = (gx % 1 - 0.5), (gy % 1 - 0.5)
    par = (np.floor(gx) + np.floor(gy)) % 2
    vine = np.abs(np.sin((gx + gy) * math.pi) * np.sin((gx - gy) * math.pi))
    put(ss(0.12, 0.05, vine) * 0.8, gold * 0.8)
    leaf = np.hypot((cx + cy) * 1.6, (cx - cy) * 0.8)
    put(ss(0.42, 0.38, leaf) * par * 0.9, teal)
    put(ss(0.42, 0.38, np.hypot((cx - cy) * 1.6, (cx + cy) * 0.8)) * (1 - par) * 0.9, navy)
    r = np.hypot(cx, cy); a = np.arctan2(cy, cx)
    pet = 0.2 + 0.07 * np.cos(a * 6)
    put(ss(pet, pet - 0.04, r), ivory * 0.85); put(ss(0.1, 0.07, r), rose)

    # corner spandrels
    B = 0.3
    fu, fv = A - B, 1 - B
    r, a, rr = rosette(fu - u, fv - v, 0.42, 16)
    rr = 0.36 + 0.025 * np.cos(a * 20) + 0.04 * np.cos(a * 8)
    put(ss(rr + 0.03, rr + 0.02, r), gold); put(ss(rr, rr - 0.01, r), ivory * 0.8)
    put(ss(rr - 0.03, rr - 0.04, r), navy)
    inner = ss(rr - 0.04, rr - 0.05, r)
    put(inner * ss(0.1, 0.05, np.abs(np.sin(r * 40 + np.cos(a * 24)))), rose * 0.8)
    flower(fu - u, fv - v, 0.16, red, gold, ivory)

    # central medallion
    mu, mv = u / 1.35, v
    r = np.hypot(mu, mv); a = np.arctan2(mv, mu)
    shape = 0.4 + 0.06 * np.cos(a * 8) + 0.015 * np.cos(a * 32)
    put(ss(shape + 0.05, shape + 0.04, r), dark)
    put(ss(shape + 0.035, shape + 0.025, r), ivory)
    put(ss(shape, shape - 0.01, r), navy)
    m = ss(shape - 0.01, shape - 0.02, r)
    put(m * ss(0.15, 0.08, np.abs(np.sin(r * 45 - np.cos(a * 16) * 1.5))), gold * 0.8)
    put(m * ss(0.5, 0.6, np.sin(a * 16) * np.sin(r * 30)), teal)
    r2 = 0.2 + 0.05 * np.cos(a * 8)
    put(ss(r2 + 0.02, r2 + 0.01, r), ivory); put(ss(r2, r2 - 0.01, r), red)
    flower(u, v, 0.13, gold, navy, ivory, 12)
    for k in (0.72,):
        flower(u - k, v, 0.1, navy, ivory, red)
        put(ss(0.02, 0.01, v) * ((u > 0.55) & (u < k)), ivory)

    # borders
    along = np.where(A - u < 1 - v, yy, xx) / (H / 2)
    def band(e0, e1, c):
        put(((edge >= e0) & (edge < e1)).astype(float), c)
    band(0, 0.3, dark)
    band(0.0, 0.025, red * 0.7)
    for e0, e1 in ((0.03, 0.075), (0.25, 0.295)):
        m = ((edge >= e0) & (edge < e1)).astype(float)
        t = (edge - e0) / (e1 - e0) - 0.5; q = (along / 0.06) % 1 - 0.5
        put(m, ivory * 0.8)
        put(m * ss(0.35, 0.3, np.abs(t) + np.abs(q)), red)
        put(m * ss(0.15, 0.1, np.abs(t) + np.abs(q)), navy)
    e0, e1 = 0.09, 0.235
    m = ((edge >= e0) & (edge < e1)).astype(float)
    put(m, navy)
    t = (edge - (e0 + e1) / 2); P = 0.2
    q = (along / P) % 1 - 0.5; k = np.floor(along / P) % 2
    put(m * ss(0.008, 0.004, np.abs(t - 0.04 * np.sin(along / P * math.pi))), gold)
    keep = col.copy()
    flower(q * P, t, 0.058, red, ivory, gold)
    c1 = col; col = keep
    flower(q * P, t, 0.058, teal, rose, ivory, 6)
    col = np.where((m > 0)[..., None], np.where((k > 0)[..., None], c1, col), keep)
    band(0.078, 0.086, gold); band(0.239, 0.247, gold)

    # knots, abrash and wear
    knot = np.random.default_rng(3).random((H // 2, W // 2)).repeat(2, 0).repeat(2, 1)
    abrash = noise(sh, (40, 2000), 5)
    wear = fbm(sh, 200, 5, 9)
    col = nd.gaussian_filter(col, (0.7, 0.7, 0))
    col *= (0.8 + 0.35 * knot)[..., None] * (0.88 + 0.24 * abrash)[..., None]
    col = mix(col, col.mean(-1, keepdims=True) * 1.3 + 0.02, ss(0.5, 0.9, wear) * 0.25)
    save('rug_c.webp', srgb(col), 84)
    h = nd.gaussian_filter(col.mean(-1), 1.2) * 1.5 + knot * 0.25
    save('rug_n.webp', normal_map(h, 5)[::2, ::2], 85)


def tin():
    N = 512; sh = (N, N)
    yy, xx = (np.mgrid[0:N, 0:N] + 0.5) / N * 2 - 1
    ax, ay = np.abs(xx), np.abs(yy); e = 1 - np.maximum(ax, ay)
    r = np.hypot(xx, yy); a = np.arctan2(yy, xx)
    h = ss(0.0, 0.03, e) * 0.3 + ss(0.08, 0.1, e) * 0.3 - ss(0.14, 0.16, e) * 0.4
    along = np.where(ax > ay, yy, xx)
    h += ss(0.03, 0.015, np.hypot((along * 8) % 1 / 8 - 1 / 16, e - 0.12)) * 0.3
    pet = 0.5 + 0.12 * np.cos(a * 8)
    h += ss(pet, pet - 0.08, r) * 0.4 + ss(pet - 0.1, pet - 0.2, r) * 0.2 * (0.5 + 0.5 * np.cos(a * 16))
    h += ss(0.2, 0.1, r) * 0.4
    cr = np.hypot(ax - 0.62, ay - 0.62)
    h += ss(0.16, 0.08, cr) * 0.4 + ss(0.02, 0.0, np.abs(np.maximum(ax, ay) + np.minimum(ax, ay) - 1.0)) * 0.0
    h += ss(0.025, 0.0, np.abs(r - 0.72)) * 0.3
    h = nd.gaussian_filter(h, 1.5, mode='wrap')
    n = fbm(sh, 128, 5, 21, tile=True)
    cav = np.clip((nd.gaussian_filter(h, 6, mode='wrap') - h) * 5, 0, 1)
    col = np.ones(sh + (3,)) * np.array([0.5, 0.47, 0.4])
    col *= (0.85 + 0.25 * n)[..., None] * (1 - cav * 0.6)[..., None]
    col = mix(col, np.array([0.2, 0.12, 0.06]), ss(0.5, 0.9, n) * 0.25)
    save('tin_c.webp', srgb(col), 84)
    save('tin_n.webp', normal_map(h, 10, tile=True), 88)
    save('tin_m.webp', np.stack([1 - cav * 0.7, 0.45 + 0.3 * n, np.full(sh, 0.2)], -1)[::2, ::2], 80)


rug(); tin()
