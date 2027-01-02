"""Quick stick-figure strips of raw takes, for choosing cuts.
  python3 sticks.py out.png c23_03 c26_09 ..."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocap import load, PAR, NB, BI, ry

N, S = 12, 110


def draw(d, P, x0, y0, ang=.7):
    Q = P @ ry(ang).T
    pt = lambda p: (x0 + S / 2 + p[0] * S * .42, y0 + S - 8 - p[1] * S * .42)
    for i in range(1, NB):
        c = (90, 160, 255) if 6 <= i < 10 or 14 <= i < 18 else (255, 120, 90) if i >= 10 else (230, 230, 230)
        d.line([pt(Q[PAR[i]]), pt(Q[i])], fill=c, width=2)
    x, y = pt(Q[5]); d.ellipse([x - 5, y - 9, x + 5, y + 1], outline=(230, 230, 230))


def sheet(out, rows):
    im = Image.new('RGB', (N * S, len(rows) * S), (25, 25, 28)); d = ImageDraw.Draw(im)
    for j, (name, t) in enumerate(rows):
        P = t.P()
        for i in range(N):
            f = int(i * (len(t) - 1) / (N - 1)); p = P[f].copy()
            fw = t.W[f, 0] @ [0, 0, 1.]; p[:, [0, 2]] -= p[0, [0, 2]]
            p = p @ ry(-np.arctan2(fw[0], fw[2])).T
            draw(d, p, i * S, j * S); d.text((i * S + 2, j * S + S - 11), f'{f / t.fps:.1f}', fill=(150, 150, 150))
        d.text((2, j * S + 1), name, fill=(255, 255, 0))
    im.save(out)


if __name__ == '__main__': sheet(sys.argv[1], [(n, load(n)) for n in sys.argv[2:]])
