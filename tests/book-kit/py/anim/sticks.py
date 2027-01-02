"""Quick stick-figure contact sheets for reviewing motion without a browser.

  python sticks.py out.jpg spec[@t0-t1] ... [--n 8] [--view 35]
spec is a source spec (rb:..., ual:...) or a saved Motion .npz.
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *


def draw(d, m, i, P, box, yaw, scale, centre):
    x0, y0, w, h = box
    c, s = math.cos(yaw), math.sin(yaw)
    def pr(p):
        p = np.asarray(p) - centre
        x = p[0] * c - p[2] * s; z = p[0] * s + p[2] * c
        return (x0 + w / 2 + x * scale, y0 + h - 12 - (p[1] + z * 0.12) * scale), z
    d.line([pr([-1, 0, 0])[0], pr([1, 0, 0])[0]], fill=(90, 90, 90)); d.line([pr([0, 0, -1])[0], pr([0, 0, 1])[0]], fill=(70, 110, 70))
    segs = []
    for b in range(1, NB):
        a, za = pr(P[i, PAR[b]]); e, ze = pr(P[i, b])
        n = BODY[b]; col = (90, 170, 255) if n.endswith('L') else (255, 120, 90) if n.endswith('R') else (230, 230, 230)
        segs.append(((za + ze) / 2, a, e, col, 4))
    for sd, g, col in (('L', 1, (90, 170, 255)), ('R', -1, (255, 120, 90))):
        b = B['hand' + sd]; W = m.W[i, b]
        a, za = pr(P[i, b]); e, _ = pr(P[i, b] + W @ [0.1 * g, 0, 0]); t, _ = pr(P[i, b] + W @ [0.05 * g, 0, 0.07])
        segs.append((za, a, e, col, 3)); segs.append((za, a, t, (255, 255, 0), 2))
        b = B['toe' + sd]; a, za = pr(P[i, b]); e, _ = pr(P[i, b] + m.W[i, b] @ [0, 0, 0.06]); segs.append((za, a, e, col, 3))
    if 'sword' in m.aux:
        a, za = pr(m.aux['sword'][i]); e, _ = pr(m.aux['sword'][i] + m.aux['sword_dir'][i] * 0.9); segs.append((za, a, e, (255, 255, 255), 2))
    for _, a, e, col, wd in sorted(segs, key=lambda q: q[0]): d.line([a, e], fill=col, width=wd)
    hc = P[i, 5] + m.W[i, 5] @ [0, 0.09, 0.02]; a, _ = pr(hc); r = 0.1 * scale
    d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], outline=(230, 230, 230), width=2)
    e, _ = pr(hc + m.W[i, 5] @ [0, 0, 0.16]); d.line([a, e], fill=(120, 255, 120), width=2)


def sheet(items, out, n=8, view=35, cell=(150, 190), follow=True):
    w, h = cell; img = Image.new('RGB', (w * n, h * len(items)), (28, 30, 34)); d = ImageDraw.Draw(img)
    for r, (label, m) in enumerate(items):
        P = m.P()
        for k in range(n):
            i = int(round(k * (len(m) - 1) / max(1, n - 1)))
            ctr = np.array([m.root[i, 0], 0, m.root[i, 2]]) if follow else np.array([m.root[0, 0], 0, m.root[0, 2]])
            draw(d, m, i, P, (k * w, r * h, w, h), math.radians(view), h / 2.3, ctr)
            d.text((k * w + 3, r * h + h - 11), f'{i / m.fps:.2f}', fill=(150, 150, 150))
        d.text((3, r * h + 2), label, fill=(255, 255, 160)); d.line([(0, r * h), (w * n, r * h)], fill=(60, 60, 60))
    img.save(out, quality=88)


def get(spec):
    rng = None
    if '@' in spec: spec, rng = spec.rsplit('@', 1)
    if spec.endswith('.npz') and os.path.exists(spec): m = Motion.load(spec)
    elif os.path.exists(f'/tmp/kit/work/anim/clips/{spec}.npz'): m = Motion.load(f'/tmp/kit/work/anim/clips/{spec}.npz')
    else:
        import retarget; m = retarget.load(spec)
    if rng:
        a, b = rng.split('-'); m = m.cut(float(a or 0), float(b) if b else None)
    return m


if __name__ == '__main__':
    a = sys.argv[1:]; out = a.pop(0); n, view, face = 8, 35, False
    specs = []
    while a:
        x = a.pop(0)
        if x == '--n': n = int(a.pop(0))
        elif x == '--view': view = float(a.pop(0))
        elif x == '--face': face = True
        else: specs.append(x)
    items = []
    for s in specs:
        m = get(s)
        if face: m = m.copy().turn(-yaw_of(m.W[0, 0]))
        items.append((f'{s} {m.dur:.1f}s', m))
    sheet(items, out, n, view)
