"""Wrinkle relief sampled from tileable height maps (data/wr_*.png), laid out in anatomical coordinates
so that geometry and baked normals agree and nothing breaks at UV seams."""
import os, functools
import numpy as np, cv2
from scipy import ndimage
from .geo import HERE, ss, lerp


@functools.lru_cache(None)
def relief(name, blur=1.0):
    a = cv2.imread(os.path.join(HERE, 'data', f'wr_{name}.png'), cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255
    a = ndimage.gaussian_filter((a - 0.5) * 8, blur, mode='wrap')
    return a / a.std()


def at(name, u, v, size=0.4, circ=0.0, seed=0, blur=1.0, aspect=1.0):
    """Relief (unit deviation) at (u, v) metres. size: metres per tile. circ: wrap length along u."""
    img = relief(name, blur); n = img.shape[0]
    su = circ / max(1, round(circ / size)) if circ else size
    r = np.random.default_rng(seed + 101).random(2)
    x = (u / su + r[0]) * n; y = (-v / (size * aspect) + r[1]) * n
    return ndimage.map_coordinates(img, [y, x], order=1, mode='grid-wrap').astype(float)


def g1(x, r): return np.exp(-(x / r) ** 2)


def garment(F, fs, P, C, seed=0, blur=1.0, k=1.0):
    """Relief for a FoldSet's garment, in metres. Returns (hanging, stacked, fine)."""
    s = F.s; a = fs.args; sc = fs.c['scale'] * k * s; amp = fs.c['amp'] * a['amt'] * s
    hang = np.zeros(len(P)); stack = np.zeros(len(P)); fine = np.zeros(len(P))
    if fs.kind == 'top':
        arm = C['arm']; la, ra = fs.la, fs.ra; ca = 2 * np.pi * ra; sl = a['sleeve'] or 0
        for sd in (1, -1):
            i = np.where((P[:, 0] * sd > 0) & (arm > 0.01))[0]
            if not len(i): continue
            t, an = C['ta'][i], C['aa'][i]; u, v = an * ra, -t * la; w = arm[i]; q = seed * 5 + sd
            inner = 0.35 + 0.65 * ss(2.6, 0.6, np.abs(an))
            m = g1(t - 1.0, 0.28) * inner if sl > 1.1 else 0 * t
            if sl > 1.5: m = m + g1(t - (sl - 0.28), 0.25) * 0.9
            m = m + 0.35 * g1(t - 0.3, 0.2) * ss(0.5, -1.5, np.sin(an))
            stack[i] += w * m * at('stack', u + 0.25 * v * sd, v, 0.4 * sc, ca, q, blur, 0.9) * 0.0022 * amp * a['stack']
            hang[i] += w * (1 - np.minimum(m, 1) * 0.7) * at('hang', u, v, 0.45 * sc, ca, q + 1, blur) * 0.0012 * amp * a['hang']
            fine[i] += w * at('fine', u, v, 0.3 * sc, ca, q + 2, blur) * 0.0005 * amp
        i = np.where(arm < 0.99)[0]
        if len(i):
            rt = fs.rt; ct = 2 * np.pi * rt; th = C['th'][i]; y = P[i, 1]; u = th * rt; w = 1 - arm[i]; q = seed * 5 + 3
            side = np.abs(np.sin(th)) ** 2; wy = F.y_waist
            m = g1(y - wy, 0.08 * s) * (0.15 + 0.6 * side)
            if a['belt'] is not None: m = m * 0.5
            stack[i] += w * m * at('stack', u, y, 0.5 * sc, ct, q, blur, 0.8) * 0.0015 * amp * a['stack']
            low = 0.3 + 0.7 * ss(F.y_chest + 0.05 * s, wy - 0.05 * s, y)
            hang[i] += w * low * at('hang', u, y, 0.7 * sc, ct, q + 1, blur) * 0.0018 * amp * a['hang']
            fine[i] += w * at('fine', u, y, 0.35 * sc, ct, q + 2, blur) * 0.0005 * amp
    else:
        ll, rl = fs.ll, fs.rl; cl = 2 * np.pi * rl; L = a['length']
        w0 = ss(0.1, 0.4, C['tl'])
        for sd in (1, -1):
            i = np.where((P[:, 0] * sd > 0) & (w0 > 0.01))[0]
            if not len(i): continue
            t, an = C['tl'][i], C['al'][i]; u, v = an * rl, -t * ll; w = w0[i]; q = seed * 5 + sd
            back = ss(0.3, -0.7, np.cos(an))
            m = g1(t - 0.45, 0.14) * back * 0.8
            if L > 1.1: m = m + g1(t - 1.0, 0.17) * (0.3 + 0.7 * back)
            if L > 1.6: m = m + g1(t - (L - 0.2), 0.2)
            stack[i] += w * m * at('stack', u + 0.2 * v * sd, v, 0.45 * sc, cl, q, blur, 0.8) * 0.0024 * amp * a['stack']
            hang[i] += w * (1 - np.minimum(m, 1) * 0.7) * at('hang', u, v, 0.6 * sc, cl, q + 1, blur) * 0.0015 * amp * a['hang']
            fine[i] += w * at('fine', u, v, 0.35 * sc, cl, q + 2, blur) * 0.0005 * amp
        i = np.where(w0 < 0.99)[0]
        if len(i):
            ct = 2 * np.pi * 0.16 * s; u = C['th'][i] * 0.16 * s; y = P[i, 1]; w = 1 - w0[i]
            fine[i] += w * at('fine', u, y, 0.35 * sc, ct, seed, blur) * 0.0005 * amp
            hang[i] += w * at('hang', u, y, 0.5 * sc, ct, seed, blur) * 0.0012 * amp * a['hang']
    return hang, stack, fine
