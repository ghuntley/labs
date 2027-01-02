# Glazed wall tile, laid square: eight across a 1.5 m repeat. Drawn here because the scanned
# sets are floor tiles laid on the diagonal. Used by tex.py and relief.py.
import numpy as np
from scipy.ndimage import gaussian_filter

N, K = 512, 8
MEAN = np.array([0.415, 0.323, 0.24], np.float32)  # as recorded in js/gfx/matinfo.js


def _noise(rng, c):
    f = np.hypot(np.fft.fftfreq(N)[:, None], np.fft.fftfreq(N)[None, :]) * N
    v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-((f - c) / (c * 0.6)) ** 2)))
    return (v / v.std()).astype(np.float32)


def _ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def make():
    """colour (sRGB), normal xy + roughness, height"""
    rng = np.random.default_rng(64); s = N // K
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) + 0.5
    i, j = (x // s).astype(int), (y // s).astype(int); u, v = (x % s) / s * 2 - 1, (y % s) / s * 2 - 1
    e = (1 - np.maximum(abs(u), abs(v))) * s / 2  # texels from the joint
    face = _ss(1.0, 2.2, e); lip = _ss(1.0, 5.0, e)
    per = lambda k=1: rng.normal(0, k, (K, K)).astype(np.float32)[j, i]
    tone, warm, tx, ty, gl = per(), per(), per(), per(), per()
    wave, fine, cloud = _noise(rng, 20), _noise(rng, 120), _noise(rng, 4)
    # each tile sits a little proud and a little askew, and its glaze is faintly wavy
    h = 0.1 + lip * (0.72 + 0.04 * tone + 0.05 * (tx * u + ty * v) + 0.012 * wave + 0.03 * (1 - (u * u + v * v) / 2)) + (1 - lip) * 0.03 * fine
    h = np.clip(gaussian_filter(h, 0.6, mode='wrap'), 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    rough = 1.0 + (np.clip(0.58 + 0.06 * gl + 0.07 * cloud, 0.4, 0.85) - 1.0) * face
    glaze = np.ones((N, N, 3), np.float32) * (1 + 0.035 * tone + 0.02 * wave)[..., None]
    glaze *= np.stack([1 + 0.015 * warm, np.ones_like(warm), 1 - 0.02 * warm], 2)
    glaze *= (0.86 + 0.14 * lip)[..., None]
    grout = np.array([0.42, 0.42, 0.42], np.float32) * (1 + 0.12 * fine + 0.1 * cloud)[..., None]
    lin = grout + (glaze - grout) * face[..., None]
    lin = lin / lin.mean((0, 1)) * MEAN
    return np.clip(lin, 0, 1) ** (1 / 2.2), np.dstack([n[..., :2] * 0.5 + 0.5, rough]), h
