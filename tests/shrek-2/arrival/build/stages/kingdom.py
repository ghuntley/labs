"""Landmarks of the kingdom seen from several stages: background houses, the billboard frame and the distant palace."""
import castle as C
from craft import *

GILT, CREAM = '#c8a050', '#f2e8d6'
WALLS = ['#eadcc4', '#e2c4a4', '#d8d0dc', '#ecd4b4', '#dcd8c0', '#d0d8c4']
ROOFS = [('#a8603e', 'roof'), ('#8a5040', 'roof'), ('#5e6a80', 'roof'), ('#b06a44', 'roof')]


def far_block(k, i):
    """Background houses, cheap enough to scatter by the hundred."""
    with k.obj(f'lib_far{i}', noao=True):
        wallc = WALLS[(i * 2 + 1) % 6]; rc, rf = ROOFS[i % 4]; w, h, d = (10, 12, 12, 9, 14)[i], (9, 12, 14, 8, 11)[i], 10
        with k.use('stucco', wallc): k.box(0, -3, 0, w, h + 3, d, b=0, skip='bt')
        with k.use('stucco', CREAM): k.box(0, h - 0.5, 0, w + 0.6, 0.5, d + 0.6, b=0, skip='t'); k.box(0, 4.6, 0, w + 0.3, 0.3, d + 0.3, b=0, skip='tb') if i % 2 == 0 else None
        with k.use(rf, rc):
            if i == 3: gable_roof(k, w, d, 6, 0.4, 0.3, 0, h, 0, gable=('stucco', wallc))
            elif i == 1: hip_roof(k, w, d, 4, 0.3, 0, h, 0, mansard=1.5)
            else: hip_roof(k, w, d, 5 + i * 0.5, 0.5, 0, h, 0)
            if i in (0, 4):
                for x in (-2.5, 2.5):
                    with k.use('stucco', CREAM): k.box(x, h + 0.8, d / 2 - 1.5, 1.6, 1.8, 2, b=0, skip='bn')
                    k.prism([(x - 1, h + 2.6), (x + 1, h + 2.6), (x, h + 3.6)], d / 2 - 2.5, d / 2 - 0.4)
                    pane(k, [(x - 0.45, h + 1.1), (x + 0.45, h + 1.1), (x + 0.45, h + 2.4), (x - 0.45, h + 2.4)], d / 2 - 0.45)
        with k.use('stucco', '#b08a70'): k.box(w * 0.25, h, -2, 1.2, 6, 1.2, b=0, skip='b')
        for s in range(4):
            with k.at(yaw=s * PI / 2):
                zz = d / 2 if s % 2 == 0 else w / 2; fw = w if s % 2 == 0 else d; n = 3 if fw > 11 else 2
                for r in range(int(h / 4)):
                    for c in range(n):
                        x = (c - (n - 1) / 2) * fw / (n + 0.5); y = 1.4 + r * 4
                        pane(k, [(x - 0.6, y), (x + 0.6, y), (x + 0.6, y + 2.3), (x - 0.6, y + 2.3)], zz + 0.05, lit=k.r.random() < 0.5)
                        if i % 2:
                            with k.use('stucco', '#4a6a6a' if i == 1 else '#6a4a3a'):
                                for e in (-1, 1): flat_bar(k, (x + e * 0.95, y), (x + e * 0.95, y + 2.1), 0.5, zz + 0.06)
        if i == 2:
            with k.use('stucco', wallc): k.cyl(w / 2, -3, d / 2, 2.2, h + 7, n=8, cap=False)
            with k.use('stucco', CREAM): k.cyl(w / 2, h + 3.4, d / 2, 2.6, 0.8, n=8, cap=False)
            with k.use(rf, rc): k.lathe([(2.9, 0), (1.6, 2.5), (0, 8)], w / 2, h + 4.2, d / 2, 8)
        if i == 4:
            with k.use('stucco', wallc): k.box(0, h, 0, 5, 6, 5, b=0, skip='bt')
            with k.use('roof', '#4e7a70'): k.lathe([(3.2, 0), (2.8, 1.8), (1.4, 3.2), (0, 5)], 0, h + 6, 0, 8)


def build(k):
    k.minbevel = 0.6
    for i in range(5): far_block(k, i)
    with k.obj('billboard', noao=True):
        with k.use('metal', '#3a3a40'):
            for x in (-5, 0, 5): k.box(x, -4, -0.3, 0.3, 13, 0.3, b=0); k.beam((x, -1, -3), (x, 6, -0.3), 0.2, bev=0)
            k.beam((-5, 0.5, -0.4), (0, 3, -0.4), 0.12, bev=0); k.beam((5, 0.5, -0.4), (0, 3, -0.4), 0.12, bev=0)
            k.box(0, 2.6, 0.5, 14, 0.12, 1.2, b=0); railing(k, (-7, 2.7, 1.05), (7, 2.7, 1.05), 0.8, 1.0, False)
            for x in (-5, -1.7, 1.7, 5):
                k.tube([(x, 2.7, 1.0), (x, 2.9, 1.8), (x, 3.3, 2.0)], 0.04, 4)
                with k.use('lamp', '#ffe0a0'): k.box(x, 3.25, 2.0, 0.5, 0.2, 0.3, b=0)
        with k.use('wood', '#3a2a40'): k.box(0, 3, -0.1, 14, 6.5, 0.3, b=0)
        with k.use('gold', GILT): mould(k, [(-6.75, 3.2), (-6.75, 9.3), (6.75, 9.3), (6.75, 3.2)], [(0.35, 0), (0.25, 0.3), (0, 0.2)], 0, True)
        ov = [(px * 3.6, 10.2 + py * 1.1) for px, py in circle(1, 24)]
        with k.use('paint', '#b02a4a'): k.prism(ov, -0.2, 0.1)
        with k.use('gold', GILT): mould(k, ov, [(0.2, 0), (0.1, 0.25), (0, 0.15)], 0, True)
        with k.use('lamp', '#ffe8b0'):
            for j in range(20): k.ball(-6.6 + j * 0.695, 3.05, 0.3, 0.09, n=4)
    with k.obj('palace_far', noao=True, noshadow=True): C.palace2(k, False)
