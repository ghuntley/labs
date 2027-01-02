"""Per-sample loops for dsp.py."""
import numpy as np
from numba import njit


@njit(cache=True)
def svf(x, fc, q, mode, sr):
    y = np.empty_like(x); a = 0.0; b = 0.0; k = 1.0 / q; g = 0.0
    for i in range(len(x)):
        if i % 16 == 0:
            f = min(max(fc[i], 15.0), sr * .45); g = np.tan(np.pi * f / sr)
        a1 = 1.0 / (1.0 + g * (g + k)); v3 = x[i] - b; v1 = a1 * a + g * a1 * v3; v2 = b + g * v1
        a = 2 * v1 - a; b = 2 * v2 - b
        y[i] = v2 if mode == 0 else (v1 if mode == 1 else x[i] - k * v1 - v2)
    return y


@njit(cache=True)
def read(x, pos):
    y = np.empty(len(pos), np.float32); n = len(x)
    for i in range(len(pos)):
        p = pos[i]; j = int(p); t = p - j
        if j + 2 >= n:
            y[i] = 0; continue
        x0 = x[j - 1] if j > 0 else x[0]; x1 = x[j]; x2 = x[j + 1]; x3 = x[j + 2]
        c1 = .5 * (x2 - x0); c2 = x0 - 2.5 * x1 + 2 * x2 - .5 * x3; c3 = .5 * (x3 - x0) + 1.5 * (x1 - x2)
        y[i] = ((c3 * t + c2) * t + c1) * t + x1
    return y


@njit(cache=True)
def gainride(gr, att, rel):
    y = np.empty_like(gr); s = 0.0
    for i in range(len(gr)):
        c = att if gr[i] > s else rel
        s = c * s + (1 - c) * gr[i]; y[i] = s
    return y


@njit(cache=True)
def modal(exc, freqs, decays, gains, sr):
    """Bank of two-pole resonators driven by an excitation."""
    y = np.zeros_like(exc)
    for m in range(len(freqs)):
        if freqs[m] > sr * .45: continue
        r = np.exp(-1.0 / (decays[m] * sr)); w = 2 * np.pi * freqs[m] / sr
        c1 = 2 * r * np.cos(w); c2 = -r * r; g = gains[m] * np.sin(w); y1 = 0.0; y2 = 0.0
        for i in range(len(exc)):
            v = g * exc[i] + c1 * y1 + c2 * y2; y2 = y1; y1 = v; y[i] += v
    return y
