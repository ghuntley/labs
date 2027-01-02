"""Measure per-look colour balance from reference frames (one JPEG per second, NNNNNN.jpg).
The results are the MEASURED table in games/the-matrix/gfx/grade.js.

    python3 tests/the-matrix/gfx/measure_grades.py <frames dir>
"""
import sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

RANGES = {'matrix-noir': [(95, 124), (160, 225), (1520, 1880)], 'matrix-night': [(125, 160), (228, 395)], 'club': [(578, 712)],
          'office': [(775, 935), (955, 990)], 'interrogation': [(1030, 1285)], 'matrix-rain': [(1355, 1500)], 'pod': [(1955, 2115)],
          'real-world': [(2280, 2360), (2800, 2940), (3255, 3300), (3545, 3660), (5250, 5480)], 'construct': [(2370, 2440), (6000, 6060)],
          'wasteland': [(2462, 2534), (2556, 2598)], 'dojo': [(2955, 3140)], 'rooftop': [(6360, 6448), (6580, 6760)],
          'matrix-day': [(3395, 3540), (4060, 4180)], 'warm-interior': [(3824, 3905)], 'oracle': [(4250, 4660)],
          'matrix-interior': [(4735, 4800), (5030, 5100), (7220, 7250)], 'lobby': [(6075, 6320)], 'subway': [(6810, 7125)], 'code': [(7538, 7542)]}


def measure(d, ranges):
    load = lambda t: np.asarray(Image.open(f'{d}/{t:06d}.jpg').resize((160, 66), Image.BILINEAR)).astype(np.float32) / 255
    ts = [t for a, b in ranges for t in range(a, b, 1 if b - a < 10 else 2)]
    with ThreadPoolExecutor(8) as ex:
        A = np.stack(list(ex.map(load, ts)))
    L = (A * [.2126, .7152, .0722]).sum(-1)
    keep = L.mean((1, 2)) > 0.01; A, L = A[keep], L[keep]
    e = np.percentile(L, [0, 20, 50, 80, 95, 99.7])
    rb = []
    for i in range(5):
        c = A[(L >= e[i]) & (L <= e[i + 1])].mean(0); rb.append([round(float(c[0] / c[1]), 2), round(float(c[2] / c[1]), 2)])
    mx, mn = A.max(-1), A.min(-1)
    sat = ((mx - mn) / np.maximum(mx, 1e-3))[L > 0.08].mean()
    return {'p50': round(float(np.percentile(L, 50)) * 255), 'sat': round(float(sat), 2), 'rb': rb}


if __name__ == '__main__':
    for k, r in RANGES.items():
        print(f"  '{k}': {measure(sys.argv[1], r)},")
