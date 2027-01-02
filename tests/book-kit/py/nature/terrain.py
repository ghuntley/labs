"""Eroded heightfield generator.

  python -m nature.terrain --shape mountains --size 8000 --res 1024 --seed 3 --out alps.bin [--preview alps.jpg]
  python -m nature.terrain --guide heights.npy --mask keep.png --size 2000 --out ext.bin

Arrays are indexed [z, x]; the field is centred on the origin.
"""
import argparse, math, os
import numpy as np
import cv2
from scipy import ndimage
from .common import kitpack, smooth, save, out_path
from . import noise as N, erosion as E


def grid(res, size):
    c = (np.arange(res) / (res - 1) - 0.5) * size
    return np.meshgrid(c, c)


def up(a, res):
    if a.shape[0] == res: return a
    return cv2.resize(a.astype(np.float32), (res, res), interpolation=cv2.INTER_CUBIC).astype(np.float64)


def blur(a, s):
    return ndimage.gaussian_filter(a, s, mode='nearest') if s > 0 else a


def warp(X, Z, f, amt, seed, octaves=3):
    return X + N.fbm(X * f, Z * f, seed + 101, octaves) * amt, Z + N.fbm(X * f + 31.7, Z * f - 11.3, seed + 202, octaves) * amt


def norm01(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(1e-9, h - l), 0, 1)


# ------------------------------------------------------------------ evolved relief
def grown(U, S, R, seed, k=0.025, iters=140, max_slope=1.0, diffuse=0.03, res=320, hard=None):
    """Drained mountain relief following uplift map U, scaled so its top sits near R.
    The simulation runs on a padded domain so the comb of gullies along the outlet border is cropped away."""
    n = U.shape[0]; cr = min(n, res); pad = cr // 8

    def padded(a, r, p):
        b = np.pad(up(a, r), p, mode='reflect')
        e = np.minimum.reduce(np.meshgrid(np.arange(r + 2 * p), np.arange(r + 2 * p)))
        e = np.minimum(e, r + 2 * p - 1 - e)
        return b * (0.15 + 0.85 * smooth(0, p * 1.2, e))
    c0 = min(cr, 192); p0 = c0 // 8; cc0 = S / (c0 - 1)
    u0 = padded(np.maximum(U, 0), c0, p0)
    X0, Z0 = np.meshgrid(np.arange(u0.shape[0]) / 12.0, np.arange(u0.shape[0]) / 12.0)
    r = np.random.default_rng(seed)
    h0 = (N.fbm(X0, Z0, seed + 5, 4) + 0.5) * cc0 * 3 + r.random(u0.shape) * cc0 * 0.3
    # choose the uplift rate so the result lands near R without rescaling slopes much
    rate = cc0 * 0.35 * (R / S) / 0.2
    hd0 = None if hard is None else np.pad(up(hard, c0), p0, mode='reflect')
    h = E.evolve(u0, cc0, iters=iters, k=k, rate=rate, h0=h0, max_slope=max_slope, diffuse=diffuse, seed=seed, hard=hd0)
    if cr > c0:
        cc = S / (cr - 1); u1 = padded(np.maximum(U, 0), cr, pad)
        h = up(h, cr + 2 * pad) + r.random(u1.shape) * cc * 0.4
        hd1 = None if hard is None else np.pad(up(hard, cr), pad, mode='reflect')
        h = E.evolve(u1, cc, iters=24, k=k, rate=rate, h0=h, max_slope=max_slope, diffuse=diffuse, seed=seed + 1, hard=hd1)
        h = h[pad:-pad, pad:-pad]
    else:
        h = h[p0:-p0, p0:-p0]
    h = h - np.percentile(h, 0.5)
    h *= R / max(1e-6, np.percentile(h, 99.7))
    return up(blur(h, 0.6), n)


def _uplift(X, Z, S, seed, f=1.6, lo=0.5, contrast=1.3):
    x, z = warp(X, Z, 2 / S, S * 0.12, seed)
    return np.clip(N.fbm(x / S * f, z / S * f, seed, 4) * contrast + lo, 0.02, 1.3)


def _detail(X, Z, S, h, R, seed, amt=1.0):
    n = h.shape[0]; c = S / (n - 1)
    gz, gx = np.gradient(blur(h, 2), c); sl = np.clip(np.hypot(gx, gz), 0, 1.5)
    f = 40 / S
    return h + ((N.ridged(X * f, Z * f, seed + 50, 5) - 0.35) * 1.0 + N.fbm(X * f * 2, Z * f * 2, seed + 51, 4) * 0.5) * sl * R * 0.025 * amt


def _valley_axis(Z, S, seed, wander=0.12):
    return (N.fbm(Z / S * 1.5, np.full_like(Z, 3.3), seed + 11, 3)) * S * wander * 2


# ------------------------------------------------------------------ shapes -> (height m, hardness|None, erosion params)
def s_flat(X, Z, S, R, seed, o): return np.zeros_like(X), None, dict(drops=0)


def s_plains(X, Z, S, R, seed, o):
    f = 3 / S; x, z = warp(X, Z, f, S * 0.1, seed)
    return N.fbm(x * f, z * f, seed, 6) * R + N.fbm(X * f * 8, Z * f * 8, seed + 5, 4) * R * 0.08, None, dict(drops=0.2)


def s_hills(X, Z, S, R, seed, o):
    U = _uplift(X, Z, S, seed, 2.2, 0.6, 1.0)
    h = grown(U, S, R, seed, k=0.03, diffuse=0.2, max_slope=0.6, res=256)
    h = blur(h, h.shape[0] / 300)
    return h + N.fbm(X * 10 / S, Z * 10 / S, seed + 3, 5) * R * 0.04, None, dict(drops=0.4, strength=0.5)


def s_mountains(X, Z, S, R, seed, o):
    h = grown(_uplift(X, Z, S, seed), S, R, seed)
    return _detail(X, Z, S, h, R, seed), None, dict(drops=1.0, talus=50)


def s_alpine(X, Z, S, R, seed, o):
    h = grown(_uplift(X, Z, S, seed, 1.4, 0.6), S, R, seed, k=0.015, max_slope=1.4, diffuse=0.01)
    return _detail(X, Z, S, h, R, seed, 1.5), None, dict(drops=1.3, talus=58)


def s_valley(X, Z, S, R, seed, o):
    """A valley along z between two ranges. The floor falls gently toward -z."""
    ax = _valley_axis(Z, S, seed, o.get('wander', 0.06))
    x, z = warp(X, Z, 4 / S, S * 0.05, seed)
    w = o.get('width', 0.06)
    d = np.abs(x - ax) / S
    wall = smooth(w, w + 0.22, d)
    back = smooth(o.get('back', 0.18), o.get('back', 0.18) + 0.25, -z / S) * o.get('head', 0.0)
    U = np.maximum(wall, back) * (0.45 + 0.75 * _uplift(X, Z, S, seed, 2.0, 0.6)) + 0.01
    h = grown(U, S, R, seed, k=0.02, max_slope=o.get('max_slope', 1.0))
    h = _detail(X, Z, S, h, R, seed)
    floor = (Z / S + 0.5) * S * o.get('grade', 0.01)
    roll = N.fbm(X * 14 / S, Z * 14 / S, seed + 2, 5) * R * 0.012
    return h + floor + roll, None, dict(drops=1.0, talus=52)


def strata(h, R, seed, layers=9, sharp=0.75, tilt=0.0):
    """Remaps height into alternating cliffs and benches. Returns (h, hardness)."""
    r = np.random.default_rng(seed)
    cnt = int(layers * 3)
    th = r.uniform(0.4, 1.8, cnt); edges = np.concatenate([[0], np.cumsum(th)]); edges = edges / edges[layers] * R
    hard = np.where(np.arange(cnt + 1) % 2 == 0, r.uniform(0.75, 1.0, cnt + 1), r.uniform(0.15, 0.6, cnt + 1))
    t = h + tilt
    i = np.clip(np.searchsorted(edges, t) - 1, 0, cnt - 1)
    a, b = edges[i], edges[i + 1]; u = np.clip((t - a) / (b - a), 0, 1); k = hard[i] * sharp
    # a ramp of debris, then a cliff
    c = 0.55 - 0.25 * k
    ramp = 0.35 * (1 - k * 0.6)
    v = np.where(u < c, u / c * ramp, ramp + (1 - ramp) * smooth(c, c + (1 - c) * (1.0 - 0.75 * k), u))
    v = u * (1 - k) * 0.6 + v * (1 - (1 - k) * 0.6)
    out = np.where(t < 0, t, a + v * (b - a)) - tilt
    return out, np.where(u > c * 0.9, k, k * 0.2)


def _canyon_field(X, Z, S, seed, o):
    """Signed distance (m) outside the canyon floor; positive into the rock."""
    wander = o.get('wander', 0.07)
    ax = _valley_axis(Z, S, seed, wander)
    x, z = warp(X, Z, 6 / S, S * 0.035, seed, 5)
    x2, z2 = warp(x, z, 30 / S, S * 0.008, seed + 9, 3)
    w = o.get('width', 0.05) * S
    wid = w * (0.8 + 0.7 * (N.fbm(Z / S * 3, np.full_like(Z, 9.1), seed + 4, 3) + 0.3))
    d = np.abs(x2 - ax) - wid
    axis = lambda zz: float(_valley_axis(np.array([[zz]]), S, seed, wander)[0, 0])
    r = np.random.default_rng(seed)
    for k in range(int(o.get('branches', 8))):
        z0 = (k / 8 - 0.5) * S * 0.9 + r.uniform(-0.04, 0.04) * S; side = 1 if k % 2 else -1
        ang = r.uniform(-0.2, 0.9) * (1 if r.random() < 0.7 else -1); L = r.uniform(0.15, 0.4) * S; x0 = axis(z0)
        dx, dz = side * math.cos(ang), math.sin(ang)
        t = np.clip(((x2 - x0) * dx + (z2 - z0) * dz) / L, 0, 1)
        dd = np.hypot(x2 - x0 - dx * L * t, z2 - z0 - dz * L * t) - w * r.uniform(0.25, 0.5) * (1 - t * 0.85)
        d = np.minimum(d, dd + t ** 2 * w * 1.2)
    for k in range(int(o.get('buttes', 4))):
        z0 = r.uniform(-0.4, 0.25) * S
        if abs(z0 - o.get('clear_z', 0.0) * S) < 0.06 * S: z0 -= 0.12 * S
        x0 = axis(z0) + (1 if k % 2 else -1) * w * r.uniform(0.55, 1.0)
        rad = w * r.uniform(0.15, 0.32)
        d = np.maximum(d, (rad - np.hypot((x2 - x0), (z2 - z0) * r.uniform(0.6, 1.2))) * 2.0)
    return d, w, x, z


def _stepped(d, w, X, Z, S, R, seed, o, wall=1.6):
    """Cliff bands separated by talus ramps, each band set back from the one below. d = metres into the rock."""
    r = np.random.default_rng(seed + 300)
    L = int(o.get('layers', 5))
    reach = w * o.get('wall', wall)
    top = 0.85 + 0.3 * N.fbm(X * 1.5 / S, Z * 1.5 / S, seed + 8, 3)
    th = r.uniform(0.6, 1.5, L); th /= th.sum()
    spread = 0.6 + 0.9 * (N.fbm(X * 5 / S, Z * 5 / S, seed + 21, 3) + 0.5)
    gully = N.ridged(X * 30 / S, Z * 30 / S, seed + 12, 4) - 0.35
    fine = N.fbm(X * 90 / S, Z * 90 / S, seed + 13, 3)
    cellw = N.worley(X * 45 / S, Z * 45 / S, seed + 14)
    blocks = (cellw[..., 2] - 0.5) * 0.5 + (cellw[..., 1] - cellw[..., 0]) * 0.3
    h = np.zeros_like(d); hard = np.zeros_like(d); back = -0.25 * reach * np.ones_like(d)
    for i in range(L):
        H = th[i] * R * top
        own = N.fbm(X * 9 / S + i * 7.1, Z * 9 / S, seed + 40 + i, 4)
        cliffy = min(0.95, (r.uniform(0.55, 0.85) if i else r.uniform(0.3, 0.55)) + o.get('steep', 0.0))
        ramp_len = H * (1 - cliffy) * 1.5 + 1e-3          # ~34 degree apron
        face_len = H * cliffy * r.uniform(0.12, 0.3)
        dd = d - back - own * reach * 0.35 - gully * H * 0.9
        ramp = np.clip(dd / ramp_len, 0, 1)
        face = np.clip((dd - ramp_len + (fine * 0.5 + blocks * 0.6) * H * 0.35) / (face_len + 1e-3), 0, 1)
        # small ledges inside the face
        led = face * 3; face2 = (np.floor(led) + smooth(0.3, 0.8, led - np.floor(led))) / 3
        face = np.where(face >= 1, 1, face * 0.5 + face2 * 0.5)
        h += H * ((1 - cliffy) * ramp ** 1.5 + cliffy * face)
        hard = np.maximum(hard, ((face > 0.02) & (face < 0.98)) * 1.0)
        back = back + (ramp_len + face_len) * 0.8 + reach / L * r.uniform(0.1, 0.9) * spread
    tilt = (N.fbm(X * 2 / S, Z * 2 / S, seed + 77, 2) * 0.05) * R * smooth(0, R * 0.3, h)
    return h + tilt, blur(hard, 1.0)


def s_canyon(X, Z, S, R, seed, o):
    """Plateau cut by a meandering trunk canyon along z, with side canyons and buttes."""
    d, w, x, z = _canyon_field(X, Z, S, seed, o)
    h, hard = _stepped(d, w, x, z, S, R, seed, o)
    floor = (Z / S + 0.5) * S * 0.008 + N.fbm(X * 16 / S, Z * 16 / S, seed + 6, 5) * R * 0.015
    # a dry wash down the middle
    wash = smooth(-w * 0.55, -w * 0.8, d + N.fbm(X * 20 / S, Z * 20 / S, seed, 3) * w * 0.3) * R * 0.012
    cap = N.fbm(X * 12 / S, Z * 12 / S, seed + 30, 5) * R * 0.03 * smooth(R * 0.5, R * 0.8, h)
    return h + floor - wash + cap, hard, dict(drops=0.5, strength=0.5, talus=37, limit=1.5)


def s_mesa(X, Z, S, R, seed, o):
    x, z = warp(X, Z, 4 / S, S * 0.08, seed, 5)
    x2, z2 = warp(x, z, 30 / S, S * 0.01, seed + 9, 3)
    n = N.fbm(x2 * 3.2 / S, z2 * 3.2 / S, seed, 5)
    w = S * 0.06
    d = (n - o.get('level', 0.08)) * S * 0.5
    h, hard = _stepped(d, w, x, z, S, R, seed, o, 1.2)
    return h + N.fbm(X * 10 / S, Z * 10 / S, seed + 3, 5) * R * 0.03, hard, dict(drops=0.5, strength=0.5, talus=37, limit=1.5)


def s_badlands(X, Z, S, R, seed, o):
    h = grown(_uplift(X, Z, S, seed, 3, 0.6), S, R, seed, k=0.03, diffuse=0.01, max_slope=1.5)
    hs, hard = strata(h, R, seed, 16, 0.45)
    return hs, hard * 0.5, dict(drops=1.3, talus=50)


def s_dunes(X, Z, S, R, seed, o):
    a = o.get('wind', 0.4); ca, sa = math.cos(a), math.sin(a)
    x, z = warp(X, Z, 3 / S, S * 0.12, seed, 3)
    cnt = o.get('count', 9)
    u = (x * ca + z * sa) / S * cnt; v = (-x * sa + z * ca) / S * cnt
    def wave(u, lee=0.75):
        t = u - np.floor(u)
        return np.where(t < lee, (t / lee) ** 1.7, np.clip(1 - (t - lee) / (1 - lee), 0, 1) ** 1.1)
    amp = 0.35 + 0.65 * smooth(-0.4, 0.4, N.fbm(X * 2 / S, Z * 2 / S, seed, 3))
    seg = 0.6 + 0.4 * N.perlin(v * 0.6, np.floor(u) * 3.7, seed + 2)
    h = wave(u + 0.25 * N.perlin(v * 0.7, u * 0.3, seed)) * amp * seg
    h = np.maximum(h, 0.45 * wave(u * 1.9 + v * 1.1 + 3.1) * amp)
    return blur(h * R, max(0.6, X.shape[0] / 900)), None, dict(drops=0, talus=34)


def s_craters(X, Z, S, R, seed, o):
    r = np.random.default_rng(seed)
    h = N.fbm(X * 3 / S, Z * 3 / S, seed, 6) * R * 0.5
    for k in range(int(o.get('count', 70))):
        rad = S * 0.22 * (0.04 + 0.96 * r.random() ** 4); cx, cz = r.uniform(-0.5, 0.5, 2) * S
        d = np.hypot(X - cx, Z - cz) / rad; dep = rad * 0.3
        fresh = r.uniform(0.3, 1)
        bowl = -dep * np.clip(1 - d ** 2, 0, 0.75) * fresh
        rim = np.where(d < 1, d ** 4, np.maximum(d, 1) ** -3) * dep * 0.25 * fresh
        h = h + bowl + rim
    return h, None, dict(drops=0.15, talus=35)


def s_coast(X, Z, S, R, seed, o):
    """Sea toward -z and land toward +z, with a cove at the origin between two headlands."""
    x, z = warp(X, Z, 3 / S, S * 0.07, seed, 5)
    x2, z2 = warp(x, z, 16 / S, S * 0.015, seed + 5, 4)
    u = x / S
    cove = o.get('cove', 1.0)
    line = (z2 / S) - 0.0
    line = line - cove * 0.07 * np.exp(-(u / 0.07) ** 2)            # bay
    line = line + cove * 0.16 * np.exp(-((u - 0.17) / 0.07) ** 2)   # long headland on +x
    line = line + cove * 0.07 * np.exp(-((u + 0.16) / 0.06) ** 2)
    line = line + o.get('sweep', 0.25) * np.clip(u - 0.2, 0, 1)     # coast recedes into the distance on +x
    bay = np.exp(-(u / 0.075) ** 2) * min(1, cove)
    cl = o.get('cliffs', 0.75)
    cliffy = np.clip(smooth(-0.2, 0.1, N.fbm(X * 5 / S, np.full_like(X, 1.7), seed + 3, 3) + (cl - 0.5) * 0.8), 0, 1) * (1 - bay)
    U = smooth(0.0, 0.3, line) * (0.5 + 0.7 * _uplift(X, Z, S, seed, 2.0, 0.6)) + 0.01
    inland = _detail(X, Z, S, grown(U, S, R, seed, k=0.02, max_slope=0.9), R, seed)
    ch = R * o.get('cliff_h', 0.16) * (0.6 + 0.8 * (N.fbm(X * 6 / S, Z * 6 / S, seed + 4, 3) + 0.5))
    dm = line * S                                                    # metres inland
    # beach profile
    bw = o.get('beach_w', 60.0)
    beach = np.where(dm > 0, dm * o.get('beach_s', 0.07) + np.maximum(dm - bw, 0) * 0.14, dm * 0.045 - np.maximum(-dm - 150, 0) * 0.05)
    beach = np.minimum(beach, ch)
    # cliff profile with a wave-cut notch
    rough = N.ridged(X * 60 / S, Z * 60 / S, seed + 8, 4)
    cliff = np.where(dm > -10, ch * smooth(-5, ch * 0.45 + 5, dm + (rough - 0.4) * ch * 0.5), 0) + np.minimum(dm, 0) * 0.12
    cliff = cliff + np.maximum(dm, 0) * 0.05
    h = beach * (1 - cliffy) + cliff * cliffy
    h = np.minimum(h, ch * 1.6 + np.maximum(dm, 0) * 0.02)
    h = h + inland * smooth(0, S * 0.08, dm)
    h = np.maximum(h, -45.0) + np.minimum(0, h + 45) * 0.05
    r = np.random.default_rng(seed + 1)
    for k in range(int(o.get('stacks', 7))):
        side = 1 if k % 3 else -1
        cx = side * r.uniform(0.07, 0.3) * S; cz = -r.uniform(0.03, 0.16) * S - (0.08 * S if side > 0 else 0)
        rad = r.uniform(0.004, 0.011) * S; ht = R * r.uniform(0.06, 0.16)
        dd = np.hypot((x2 - cx) * r.uniform(0.7, 1.3), z2 - cz) / rad + (rough - 0.4) * 0.8
        h = np.maximum(h, (ht + 20) * smooth(1.5, 0.75, dd) ** 0.8 - 20 + (N.fbm(X / rad, Z / rad, k, 3)) * ht * 0.15)
    return h, None, dict(drops=o.get('drops', 0.8), strength=o.get('strength', 1.0), talus=62, water=0.0, keep_sea=True)


def s_island(X, Z, S, R, seed, o):
    x, z = warp(X, Z, 3 / S, S * 0.1, seed, 4)
    d = np.hypot(x, z) / (S * 0.36)
    U = smooth(1.0, 0.2, d) * (0.5 + _uplift(X, Z, S, seed, 2.5, 0.5)) + 0.01
    h = _detail(X, Z, S, grown(U, S, R, seed), R, seed)
    h = h * smooth(1.1, 0.85, d) + (1 - d) * R * 0.08 - R * 0.01
    return np.maximum(h, -50), None, dict(drops=1.0, talus=50, water=0.0, keep_sea=True)


def s_fjord(X, Z, S, R, seed, o):
    ax = _valley_axis(Z, S, seed, 0.1); x, z = warp(X, Z, 4 / S, S * 0.05, seed)
    d = np.abs(x - ax) / S; w = o.get('width', 0.06)
    U = smooth(w, w * 3, d) * (0.6 + 0.6 * _uplift(X, Z, S, seed)) + 0.01
    m = _detail(X, Z, S, grown(U, S, R * 0.7, seed, max_slope=1.8), R, seed)
    h = -60 * (1 - smooth(w * 0.5, w * 1.1, d)) + smooth(w * 0.8, w * 2.0, d) * R * 0.35 + m
    return h, None, dict(drops=1.0, talus=60, water=0.0, keep_sea=True)


def s_glacier(X, Z, S, R, seed, o):
    ax = _valley_axis(Z, S, seed, 0.06); x, z = warp(X, Z, 4 / S, S * 0.05, seed)
    d = np.abs(x - ax) / S; w = o.get('width', 0.08)
    U = smooth(w, w * 3, d) * (0.6 + 0.6 * _uplift(X, Z, S, seed)) + 0.01
    m = _detail(X, Z, S, grown(U, S, R, seed, k=0.015, max_slope=1.8, diffuse=0.01), R, seed, 1.4)
    trough = R * 0.3 * np.clip(d / (w * 2.2), 0, 1.2) ** 3
    return np.maximum(trough, 0) * 0.6 + m * 0.8 + (Z / S + 0.5) * R * 0.2, None, dict(drops=1.2, talus=58)


def s_vista(X, Z, S, R, seed, o):
    """Composed outlook: a bench at the origin falls toward -z into a broad valley, closed by a range on the horizon."""
    x, z = warp(X, Z, 3 / S, S * 0.06, seed)
    u, v = x / S, z / S
    ax = _valley_axis(Z, S, seed, 0.05) / S + o.get('shift', 0.04)
    side = smooth(0.07, 0.3, np.abs(u - ax)) * o.get('sides', 0.45)
    head = smooth(0.16, 0.36, -v) * 1.0
    behind = smooth(0.08, 0.3, v) * 0.5
    U = np.maximum.reduce([side, head, behind]) * (0.35 + 0.9 * _uplift(X, Z, S, seed, 2.2, 0.55)) + 0.01
    # one dominant massif
    pk = np.exp(-(((u - o.get('peak_x', 0.12)) / 0.09) ** 2 + ((v + 0.36) / 0.07) ** 2))
    U = U + pk * o.get('peak', 0.8)
    m = _detail(X, Z, S, grown(U, S, R, seed, k=0.018, max_slope=1.25, diffuse=0.02), R, seed, 1.2)
    # rolling foothills
    Uh = _uplift(X, Z, S, seed + 7, 5, 0.6, 1.2)
    hills = blur(grown(Uh, S, R * o.get('hills', 0.07), seed + 7, k=0.03, diffuse=0.15, max_slope=0.6, res=256), X.shape[0] / 500)
    drop = R * o.get('drop', 0.06)
    bench = drop * smooth(-0.09, 0.01, v) 
    return m + hills * (0.35 + 0.65 * smooth(0.0, 0.08, np.hypot(u, v))) + bench, None, dict(drops=1.0, talus=55)


SHAPES = {k[2:]: v for k, v in list(globals().items()) if k.startswith('s_')}
RELIEF = dict(flat=0, plains=0.01, hills=0.04, mountains=0.13, alpine=0.17, valley=0.11, canyon=0.07, mesa=0.06, badlands=0.05,
              dunes=0.015, craters=0.04, coast=0.09, island=0.12, fjord=0.16, glacier=0.15, vista=0.14)


class Terrain:
    def __init__(self, height, size, shape='custom', water=None, **masks):
        self.height = np.asarray(height, np.float64); self.size = float(size); self.shape = shape; self.water = water
        self.cell = self.size / (self.height.shape[0] - 1)
        self.__dict__.update(masks); self.meta = {}

    def analyse(self, dep=None, loose=None):
        h, c = self.height, self.cell; n = h.shape[0]
        A = E.flow_multi(h)
        self.flow = np.clip(np.log(A) / np.log(n * n * 0.02), 0, 1)
        gz, gx = np.gradient(h, c); self.slope = np.hypot(gx, gz)
        twi = np.log(A * c / (self.slope + 0.02))
        wet = norm01(blur(twi, n / 400), 5, 99)
        rel = h - blur(h, n / 16)
        self.moisture = np.clip(0.65 * wet + 0.35 * norm01(-rel, 5, 95), 0, 1)
        sed = np.zeros_like(h)
        if dep is not None: sed += np.clip(blur(dep, 1.0) / (c * 0.6), 0, 1)
        if loose is not None: sed += np.clip(blur(loose, 1.0) / (c * 1.5), 0, 1)
        sed = np.maximum(sed, smooth(0.45, 0.8, self.flow) * (1 - smooth(0.2, 0.5, self.slope)))
        self.sediment = np.clip(sed, 0, 1)
        self.ao = E.sky_view(h, c, radius=max(24, n // 10))
        return self

    def sample(self, x, z, a=None):
        a = self.height if a is None else a; n = a.shape[0]
        return ndimage.map_coordinates(a, [(np.asarray(z) / self.size + 0.5) * (n - 1), (np.asarray(x) / self.size + 0.5) * (n - 1)], order=1, mode='nearest')

    def save(self, path, mask_res=512, step=None):
        """step: coarsest acceptable height quantum in metres; larger steps compress better."""
        h = self.height; lo, hi = float(h.min()), float(h.max())
        top = 65535
        if step: top = int(min(65535, max(1024, np.ceil((hi - lo) / step)))); hi = lo + (hi - lo) * 65535 / top
        q = np.round((h - lo) / max(1e-6, hi - lo) * 65535).astype(np.int64)
        # planar prediction, zigzag, split into byte planes
        p = np.zeros_like(q); p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]; p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]
        d = q - p; zz = ((d << 1) ^ (d >> 63)) & 0x1FFFF
        zz = (zz & 0xFFFF).astype(np.uint16) if zz.max() < 65536 else None
        pk = kitpack.Pack(kind='terrain', v=1, nx=h.shape[1], nz=h.shape[0], sizeM=[self.size, self.size], minM=lo, maxM=hi, shape=self.shape, **self.meta)
        if self.water is not None: pk.meta['waterLevelM'] = self.water
        if zz is not None:
            pk.meta['enc'] = 'grad16'; pk.add('height', np.concatenate([(zz & 255).astype(np.uint8).ravel(), (zz >> 8).astype(np.uint8).ravel()]))
        else:
            pk.meta['enc'] = 'u16'; pk.add('height', q.astype(np.uint16).ravel())
        mr = min(mask_res, h.shape[0]); pk.meta['maskRes'] = mr
        M = np.dstack([cv2.resize(a.astype(np.float32), (mr, mr), interpolation=cv2.INTER_AREA) for a in (self.flow, self.moisture, self.sediment, self.ao)])
        qz = (lambda a: np.round(np.clip(a, 0, 1) * 63) * (255 / 63)) if step else (lambda a: np.clip(a, 0, 1) * 255)
        pk.add('masks', (qz(M) + 0.5).astype(np.uint8).reshape(-1, 4))
        if getattr(self, 'cover', None) is not None:
            C = cv2.resize(self.cover.astype(np.float32), (mr, mr), interpolation=cv2.INTER_AREA)
            pk.meta['cover'] = ['forest', 'rock', 'alt', 'scree']
            pk.add('cover', (np.round(np.clip(C, 0, 1) * 63) * (255 / 63) + 0.5).astype(np.uint8).reshape(-1, 4))
        return pk.save(path)

    def preview(self, path, res=768):
        h = up(self.height, res); c = self.size / res
        gz, gx = np.gradient(h, c); n = np.dstack([-gx, np.ones_like(h), -gz]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        L = np.array([-0.6, 0.5, -0.4]); L /= np.linalg.norm(L)
        sh = np.clip((n * L).sum(2), 0, 1)
        t = norm01(h)[..., None]
        col = np.array([0.35, 0.42, 0.25]) * (1 - t) + np.array([0.75, 0.72, 0.68]) * t
        if hasattr(self, 'flow'):
            ao = up(self.ao, res)[..., None]; fl = up(self.flow, res)[..., None]
            col = col * (1 - 0.5 * smooth(0.5, 0.9, fl)) + np.array([0.1, 0.2, 0.5]) * 0.5 * smooth(0.5, 0.9, fl)
        else: ao = 1
        img = col * (0.25 * ao + 0.95 * sh[..., None])
        if self.water is not None: img = np.where((h < self.water)[..., None], img * 0.3 + np.array([0.05, 0.15, 0.25]), img)
        save(path, img)


def erode(h, size, p, seed=0, R=100.0, hard=None):
    n = h.shape[0]; cell = size / (n - 1)
    orig = h
    if p.get('sp', 0) > 0:   # carve drainage into a supplied guide
        cr = min(n, 384); g = up(h, cr); cc = size / (cr - 1)
        e = E.evolve(np.zeros_like(g), cc, iters=int(25 * p['sp']), k=0.01, h0=g, max_slope=3, diffuse=0.03, seed=seed)
        h = h + up(blur(e - g, 0.7), n)
    dep = loose = None
    if p.get('drops', 1) > 0:
        rad = max(2, int(round(n / 300)))
        hd = None if hard is None else np.clip(hard * 0.8, 0, 0.95)
        h, fl, dep = E.droplets(h, cell, density=p.get('drops', 1.0), hard=hd, seed=seed, radius=rad, life=int(40 + n / 20), strength=p.get('strength', 1.0), limit=p.get('limit'))
    if p.get('talus'):
        ang = p['talus'] if hard is None else p['talus'] + 50 * smooth(0.1, 0.5, hard)
        h, loose = E.thermal(h, cell, ang, iters=int(12 + n / 40))
    if p.get('keep_sea'):
        w = blur((orig < p.get('water', 0) - 1).astype(float), 2)
        h = h * (1 - w) + orig * w
    return h, dep, loose


def generate(shape='hills', size_m=4000, res=1024, seed=1, relief=None, guide=None, mask=None, erosion=1.0, **opts):
    """guide: optional height array (metres) to start from. mask: 1 keeps the guide untouched, 0 lets erosion act."""
    R = relief if relief is not None else RELIEF.get(shape, 0.08) * size_m
    X, Z = grid(res, size_m)
    if guide is not None and (mask is None or opts.get('guide_only', False)):
        g = up(np.asarray(guide, np.float64), res); h, hard, p = g, None, dict(sp=1.0, drops=1.0, talus=50); R = max(1.0, np.ptp(g))
    else:
        h, hard, p = SHAPES[shape](X, Z, size_m, R, seed, opts)
        if guide is not None:   # keep the guide under the mask and grow the generated land around it
            g = up(np.asarray(guide, np.float64), res); m = up(np.asarray(mask, np.float64), res)
            inside = m > 0.5
            dist, (iy, ix) = ndimage.distance_transform_edt(~inside, return_indices=True)
            edge = blur(g[iy, ix], res / 40)
            h = edge + (h - np.median(h[inside])) * smooth(0, res * 0.15, dist)
            h = np.where(inside, g, h)
    p = dict(p); p.update({k: v for k, v in opts.items() if k in ('sp', 'drops', 'talus', 'water', 'strength')})
    p['sp'] = p.get('sp', 0) * erosion; p['drops'] = p.get('drops', 1) * erosion
    out, dep, loose = erode(h, size_m, p, seed, R, hard)
    if guide is not None and mask is not None:
        m = up(np.asarray(mask, np.float64), res); out = out * (1 - m) + g * m
    if 'offset' in opts: out = out + opts['offset']
    return Terrain(out, size_m, shape, p.get('water')).analyse(dep, loose)


def refine(far, size_m, res=1024, seed=1, center=(0, 0), detail=1.0, drops=0.8, shape_fn=None, p=None):
    """A finer field nested in `far`, matching it at the border."""
    X, Z = grid(res, size_m); X = X + center[0]; Z = Z + center[1]
    n = far.height.shape[0]
    co = [(Z / far.size + 0.5) * (n - 1), (X / far.size + 0.5) * (n - 1)]
    base = ndimage.map_coordinates(blur(far.height, 0.7), co, order=3, mode='nearest')
    cell = size_m / (res - 1)
    gz, gx = np.gradient(blur(base, 4), cell); sl = np.hypot(gx, gz)
    f = 1 / (far.cell * 6)
    amp = far.cell * 0.25 * detail
    h = base + (N.fbm(X * f, Z * f, seed + 40, 6) * (0.4 + sl * 2) + (N.ridged(X * f * 0.7, Z * f * 0.7, seed + 41, 5) - 0.3) * sl * 3) * amp
    if shape_fn is not None: h = shape_fn(X - center[0], Z - center[1], h)
    dep = loose = None
    if drops > 0:
        h, _, dep = E.droplets(h, cell, density=drops, seed=seed + 5, radius=max(2, res // 340), strength=0.7)
    if p and p.get('talus'): h, loose = E.thermal(h, cell, p['talus'], 12)
    e = np.maximum(np.abs(X - center[0]), np.abs(Z - center[1])) / (size_m / 2)
    w = smooth(0.8, 0.98, e)
    exact = ndimage.map_coordinates(far.height, co, order=1, mode='nearest')
    h = h * (1 - w) + exact * w
    t = Terrain(h, size_m, far.shape, far.water).analyse(dep, loose)
    t.meta['center'] = list(center)
    return t


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--shape', default='hills', choices=sorted(SHAPES)); ap.add_argument('--size', type=float, default=4000)
    ap.add_argument('--res', type=int, default=1024); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--relief', type=float)
    ap.add_argument('--erosion', type=float, default=1.0); ap.add_argument('--guide'); ap.add_argument('--mask')
    ap.add_argument('--opt', action='append', default=[], help='key=value passed to the shape')
    ap.add_argument('--out', required=True); ap.add_argument('--preview')
    a = ap.parse_args()
    guide = np.load(a.guide) if a.guide else None
    mask = cv2.imread(a.mask, 0) / 255.0 if a.mask else None
    opts = {k: float(v) for k, v in (s.split('=') for s in a.opt)}
    t = generate(a.shape, a.size, a.res, a.seed, a.relief, guide, mask, a.erosion, **opts)
    print(a.out, t.save(a.out) // 1024, 'KB', f'{t.height.min():.1f}..{t.height.max():.1f} m')
    if a.preview: t.preview(a.preview)


if __name__ == '__main__':
    main()
