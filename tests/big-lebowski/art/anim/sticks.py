"""Stick-figure strips of retargeted takes, for choosing stretches.
python sticks.py OUT.jpg N take[@a-b] ..."""
import sys
import numpy as np
from PIL import Image, ImageDraw
from motion import take, BI, PAR, NB, BODY, to_m, world


def draw(d, P, W, ox, oy, s, yaw=0.6):
    c, sn = np.cos(yaw), np.sin(yaw)
    pr = lambda p: (ox + (p[0] * c - p[2] * sn) * s, oy - p[1] * s)
    d.line([(ox - 50, oy), (ox + 50, oy)], fill=(90, 90, 90))
    for i in range(1, NB):
        n = BODY[i]; col = (90, 200, 255) if n.endswith('L') else (255, 140, 90) if n.endswith('R') else (230, 230, 230)
        d.line([pr(P[PAR[i]]), pr(P[i])], fill=col, width=3)
    for i, g in ((BI['handL'], 1), (BI['handR'], -1)):
        d.line([pr(P[i]), pr(P[i] + W[i] @ [0.1 * g, 0, 0])], fill=(255, 255, 0), width=2)
    h = P[5] + W[5] @ [0, 0.09, 0.02]; x, y = pr(h); r = 0.1 * s
    d.ellipse([x - r, y - r, x + r, y + r], outline=(230, 230, 230), width=2); d.line([pr(h), pr(h + W[5] @ [0, 0, 0.16])], fill=(0, 255, 0), width=2)


def sheet(out, rows, n=10, cw=120, ch=170):
    im = Image.new('RGB', (cw * n, ch * len(rows)), (25, 25, 30)); d = ImageDraw.Draw(im)
    for j, (label, t, a) in enumerate(rows):
        ts = np.linspace(0, t.dur, n); s = t.at(ts); P = s.pos(); W = to_m(world(s.q))
        for i in range(n):
            p = P[i] - [P[i, 0, 0], 0, P[i, 0, 2]]
            draw(d, p, W[i], i * cw + cw / 2, j * ch + ch - 8, 78)
            d.text((i * cw + 3, j * ch + 12), f'{a + ts[i]:.1f}', fill=(150, 150, 150))
        d.text((3, j * ch + 1), label, fill=(255, 255, 255))
    im.save(out, quality=88)


if __name__ == '__main__':
    rows = []
    for a in sys.argv[3:]:
        name, _, span = a.partition('@'); t = take(name); t0 = 0
        if span: t0, t1 = map(float, span.split('-')); t = t.cut(t0, t1)
        if name[0] == 'c': t.centre().face()
        rows.append((a, t, t0))
    sheet(sys.argv[1], rows, int(sys.argv[2]))
