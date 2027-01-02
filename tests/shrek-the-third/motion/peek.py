"""Stick-figure strips of source clips, for choosing cuts.
   python3 peek.py out.png c:141_22 rb:m_cheer_03@0.5-2.5 ... [--n 10] [--yaw 40]"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial.transform import Rotation as Rot
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from library import src
from sources import PAR, BONES

LINKS = [('thighL', 'thighR'), ('armL', 'armR'), ('head', 'neck')] + [(a + s, b + s) for s in 'LR' for a, b in (('arm', 'fore'), ('fore', 'hand'), ('thigh', 'shin'), ('shin', 'foot'), ('foot', 'toe'))]


def sheet(path, items, n=10, yaw=40, S=130):
    im = Image.new('RGB', (n * S, len(items) * S), 'white'); d = ImageDraw.Draw(im)
    V = Rot.from_euler('yx', [-yaw, 10], degrees=True).as_matrix()
    for r, (label, c, times) in enumerate(items):
        oy = r * S; sc = S / 2.9
        for i, t in enumerate(times):
            f = min(len(c) - 1, int(round(t * c.fps))); ox = i * S
            ctr = c.P['hips'][f] * [1, 0, 1]
            pr = lambda p: (lambda q: (ox + S / 2 + q[0] * sc, oy + S - 12 - q[1] * sc))(V @ (p - ctr))
            P = {b: c.P[b][f] for b in BONES}
            d.line([pr(ctr), pr(ctr + [0, 0, .7])], fill='green', width=2)
            d.line([(ox, oy + S - 12), (ox + S, oy + S - 12)], fill='#ddd')
            mid = (P['thighL'] + P['thighR']) / 2; sh = (P['armL'] + P['armR']) / 2
            d.line([pr(mid), pr(sh), pr(P['head'])], fill='black', width=3)
            for a, b in LINKS: d.line([pr(P[a]), pr(P[b])], fill='blue' if b.endswith('L') and a.endswith('L') else 'red' if b.endswith('R') and a.endswith('R') else 'black', width=2)
            h = P['head'] + c.W['head'][f] @ [0, .1, 0]; x, y = pr(h); d.ellipse([x - 6, y - 6, x + 6, y + 6], outline='black', width=2)
            d.line([(x, y), pr(h + c.W['head'][f] @ [0, 0, .3])], fill='orange', width=2)
            for s in 'LR':
                k = 1 if s == 'L' else -1
                d.line([pr(P['hand' + s]), pr(P['hand' + s] + c.W['hand' + s][f] @ [k * .15, 0, 0])], fill='purple', width=2)
            d.text((ox + 2, oy + S - 11), f'{t:.2f}', fill='gray')
        d.text((2, oy + 1), label, fill='black')
    im.save(path)


if __name__ == '__main__':
    a = sys.argv[1:]; n, yaw = 10, 40
    if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
    if '--yaw' in a: i = a.index('--yaw'); yaw = float(a[i + 1]); del a[i:i + 2]
    items = []
    for k in a[1:]:
        key, _, rng = k.partition('@'); c = src(key)
        t0, t1 = (map(float, rng.split('-')) if rng else (0, c.dur))
        c = c.yaw(-c.facing(int(t0 * c.fps)))
        items.append((f'{key} {c.dur:.1f}s', c, np.linspace(t0, min(t1, c.dur), n)))
    sheet(a[0], items, n, yaw)
