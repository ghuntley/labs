"""Contact sheet of clips as stick figures, for checking poses. python sticks.py out.png [names...]"""
import sys, pickle, os
sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cast', 'art'))
import numpy as np
from PIL import Image, ImageDraw
from common import WORK
from mocap import TRACKS, PARENT


def draw(d, c, i, ox, oy, sc, yaw):
    P = {k: v[i] for k, v in c.P().items()}; P['top'] = P['head'] + c.W['head'][i] @ [0, .16, .06]; P['nose'] = P['head'] + c.W['head'][i] @ [0, .04, .2]
    for s, sg in (('L', 1), ('R', -1)): P['tip' + s] = P['hand' + s] + c.W['hand' + s][i] @ [sg * .15, 0, 0]
    ca, sa = np.cos(yaw), np.sin(yaw); f = lambda p: (ox + (p[0] * ca - p[2] * sa) * sc, oy - p[1] * sc)
    d.line([ox - sc * .8, oy, ox + sc * .8, oy], fill=(70, 70, 70))
    E = [(PARENT[b], b) for b in TRACKS[1:]] + [('head', 'top'), ('head', 'nose'), ('handL', 'tipL'), ('handR', 'tipR')]
    for a, b in E:
        col = (255, 120, 90) if b.endswith('L') else (90, 170, 255) if b.endswith('R') else (230, 230, 230)
        d.line([f(P[a]), f(P[b])], fill=col, width=2)


def sheet(names, out, n=4):
    W, H = 110, 130; cols = 4; im = Image.new('RGB', (W * n * cols, H * ((len(names) + cols - 1) // cols)), (20, 20, 20)); d = ImageDraw.Draw(im)
    for k, nm in enumerate(names):
        c = pickle.load(open(f'{WORK}/anim/{nm}.pkl', 'rb')); x0, y0 = (k % cols) * W * n, (k // cols) * H
        for j in range(n):
            i = int((j + (.5 if c.loop else 0)) / (n if c.loop else n - 1) * (len(c) - 1)) if not c.loop else int(j / n * len(c))
            if not c.loop: i = int([.15, .35, .5, .95][j] * (len(c) - 1)) if not c.meta.get('hold') else int([.2, .4, .6, 1][j] * (len(c) - 1))
            draw(d, c, i, x0 + j * W + W / 2, y0 + H - 12, 46, .6 if j % 2 == 0 or not c.loop else 1.57)
        d.text((x0 + 3, y0 + 2), nm, fill=(255, 255, 0)); d.rectangle([x0, y0, x0 + W * n - 1, y0 + H - 1], outline=(50, 50, 50))
    im.save(out)


if __name__ == '__main__':
    import anims
    names = sys.argv[2:] or [n for n in anims.CLIPS if not n[:2] in ('m_', 'f_')]
    sheet(names, sys.argv[1])
