"""Rasterise per-vertex attributes into texture space and other image helpers."""
import numpy as np
from scipy import ndimage


def raster(uv, attr, S, H=None):
    """uv: (T,3,2) in 0..1 with v up. attr: (T,3,C). Returns (H,S,C) image (row 0 = top) and coverage."""
    C = attr.shape[2]; H = H or S
    img = np.zeros((H, S, C), np.float32); cov = np.zeros((H, S), bool)
    P = np.stack([uv[..., 0] * S - 0.5, (1 - uv[..., 1]) * H - 0.5], -1)
    for t in range(len(P)):
        a, b, c = P[t]
        x0 = max(int(np.floor(min(a[0], b[0], c[0]))), 0); x1 = min(int(np.ceil(max(a[0], b[0], c[0]))), S - 1)
        y0 = max(int(np.floor(min(a[1], b[1], c[1]))), 0); y1 = min(int(np.ceil(max(a[1], b[1], c[1]))), H - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1
        e = -0.6 / max(np.sqrt(abs(d)), 1)
        m = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not m.any(): continue
        A = attr[t]
        v = w0[m, None] * A[0] + w1[m, None] * A[1] + w2[m, None] * A[2]
        img[ys[m], xs[m]] = v; cov[ys[m], xs[m]] = True
    return img, cov


def dilate(img, cov):
    """Fill uncovered texels from the nearest covered one."""
    if cov.all() or not cov.any(): return img
    idx = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


def to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def lab(c):
    """sRGB 0..1 -> CIE Lab."""
    l = to_lin(c)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], np.float32)
    x = l @ M.T / np.array([0.9505, 1.0, 1.089], np.float32)
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lum(l):
    return l @ np.array([0.2126, 0.7152, 0.0722], np.float32)
