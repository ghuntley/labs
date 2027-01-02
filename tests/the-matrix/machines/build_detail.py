"""Tiling close-up detail for machine metal, taken from scanned worn steel.
detail_c: r, g slope along u and v, b tone around 0.5.  detail_o: r roughness around 0.5, g wear (bare scratches), b grime.
python3 tests/the-matrix/machines/build_detail.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
import bake, scans
from scans import F


def blur(a, r):
    """Wrapping Gaussian blur through the frequency domain."""
    H, W = a.shape; fy = np.fft.fftfreq(H)[:, None]; fx = np.fft.fftfreq(W)[None]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2)))).astype(F)


def z(a): return (a - a.mean()) / (a.std() + 1e-6)


def lum(c): return c @ np.array([0.3, 0.59, 0.11], F)


A, B, C = scans.scan('Metal063'), scans.scan('Metal064'), scans.scan('rusty_metal_02')
la, lb, lc = lum(A['c']), lum(B['c']), lum(C['c'])
# tone: the fine structure of aged steel with broader mottling from the damaged plate
tone = 0.6 * z(la - blur(la, 60)) + 0.4 * z(lb - blur(lb, 80))
rough = 0.55 * z(A['r']) + 0.3 * z(B['r'] - blur(B['r'], 80)) + 0.25 * z(C['r'] - blur(C['r'], 40))
# wear: bright, sharp scratches
hp = z(la - blur(la, 4)); hp2 = z(C['r'] - blur(C['r'], 6))
wear = np.clip((hp - 1.6) / 1.5, 0, 1) * 0.8 + np.clip((np.abs(hp2) - 1.8) / 1.5, 0, 1) * 0.5
grime = np.clip(z(blur(1 - B['m'], 6)) * 0.5 + 0.5 * z(blur(-lc, 10)) * 0.6, -2, 3)
grime = np.clip((grime - 0.3) / 1.6, 0, 1)
# relief from the scanned heights, with scratches cut in
h = z(B['h'] - blur(B['h'], 20)) * 0.6 + z(C['h'] - blur(C['h'], 12)) * 0.5 + z(A['h'] - blur(A['h'], 12)) * 0.4 - wear * 1.5
h = blur(h, 0.8)
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
n = np.dstack([-gx, -gy]); n = np.clip(n * (0.25 / n.std()), -1, 1)
bake.save(f'{bake.OUT}/detail_c.webp', np.dstack([n * 0.5 + 0.5, np.clip(0.5 + tone * 0.16, 0, 1)]), 88)
bake.save(f'{bake.OUT}/detail_o.webp', np.dstack([np.clip(0.5 + rough * 0.17, 0, 1), np.clip(wear, 0, 1), grime]), 85, 512)
