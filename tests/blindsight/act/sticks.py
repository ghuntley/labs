"""Quick stick-figure sheets of retargeted takes, for choosing cuts.
  python sticks.py out.jpg c:79_73 c:140_08 ...   [--n 10] [--view 30]
"""
import sys, numpy as np
from PIL import Image, ImageDraw
from motion import Clip, TRACKS, BI, PI, yaw_of


def draw(d, c, P, f, x0, y0, S, view):
    a = np.radians(view); R = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    Q = (P[f] - [c.mid[f, 0], 0, c.mid[f, 2]]) @ R.T
    pt = lambda v: (x0 + v[0] * S, y0 - v[1] * S)
    d.line([(x0 - S * .6, y0), (x0 + S * .6, y0)], fill=(90, 90, 90))
    for i in np.argsort([Q[i, 2] for i in range(len(TRACKS))]):
        if PI[i] < 0: continue
        b = TRACKS[i]; col = (255, 120, 90) if i >= 6 and b[-1] == 'R' else (90, 170, 255) if i >= 6 else (230, 230, 230)
        d.line([pt(Q[PI[i]]), pt(Q[i])], fill=col, width=3)
    h = Q[5] + R @ c.W[f, 5] @ [0, .1, .02]; n = h + R @ c.W[f, 5] @ [0, 0, .14]
    x, y = pt(h); r = .1 * S; d.ellipse([x - r, y - r, x + r, y + r], outline=(230, 230, 230), width=2); d.line([pt(h), pt(n)], fill=(255, 255, 0), width=2)
    for s, g in (('L', 1), ('R', -1)):
        i = BI['hand' + s]; d.line([pt(Q[i]), pt(Q[i] + R @ c.W[f, i] @ [.1 * g, 0, 0])], fill=(120, 255, 120), width=2)


def sheet(rows, out, n=10, view=35, cell=150):
    im = Image.new('RGB', (cell * n, int(cell * 1.3) * len(rows)), (25, 25, 30)); d = ImageDraw.Draw(im)
    for r, (name, c) in enumerate(rows):
        P = c.fk(); y0 = int(cell * 1.3) * (r + 1) - 12
        for k in range(n):
            f = int(round(k * (len(c) - 1) / (n - 1))); draw(d, c, P, f, cell * k + cell / 2, y0, cell * .55, view)
            d.text((cell * k + 4, y0 - cell * 1.3 + 14), f'{f / c.fps:.1f}', fill=(160, 160, 160))
        d.text((30, y0 - cell * 1.3 + 14), name, fill=(255, 220, 100))
    im.save(out, quality=85)


if __name__ == '__main__':
    a = sys.argv[1:]; n, view = 10, 35
    if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
    if '--view' in a: i = a.index('--view'); view = float(a[i + 1]); del a[i:i + 2]
    rows = []
    for s in a[1:]:
        src, *cut = s.split('@'); c = Clip.load(src)
        if cut: c = c.cut(*map(float, cut[0].split('-')))
        rows.append((s, c.turn(-yaw_of(c.W[0, 0]))))
    sheet(rows, a[0], n, view)
