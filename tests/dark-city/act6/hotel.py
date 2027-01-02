"""Models the hotel of the opening in Blender: a narrow tower with a sunk strip up its front, one round window,
a moulded cornice and a sign hung on its flank.
   blender -b --python hotel.py [-- preview]
The origin is the middle of the lit window; the front faces +Z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import WORK, HW, SW, WIN_R, CORNICE, ROOF, UPPER, LOWER
from bl import *

DEEP, SINK, FOOT = 12., .4, -30.
SIGN = (HW + 1.35, CORNICE - 1.6, -.6)      # top middle of the sign
SIGN_W, SIGN_H = 1.7, 8.5


def face(m, x0, y0, x1, y1, z=0.):
    m.add([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)])


def stage(m, hi, box, hole=False):
    x0, y0, x1, y1 = box
    face(m, x0, y0, -SW, y1); face(m, SW, y0, x1, y1)
    for s in (-1, 1):   # reveals of the strip
        q = [(s * SW, y0, 0), (s * SW, y0, -SINK), (s * SW, y1, -SINK), (s * SW, y1, 0)]
        m.add(q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])
    if not hole: face(m, -SW, y0, SW, y1, -SINK); return
    face(m, -SW, y0, SW, -1.2, -SINK); face(m, -SW, 1.2, SW, y1, -SINK)
    n = 48 if hi else 20
    # corners of the square must be met exactly
    a = np.unique(np.r_[np.linspace(0, TAU, n + 1)[:-1], [(math.atan2(sy * 1.2, sx * SW)) % TAU for sx in (-1, 1) for sy in (-1, 1)]]); a = np.r_[a, TAU]
    k = np.minimum(SW / np.maximum(np.abs(np.cos(a)), 1e-6), 1.2 / np.maximum(np.abs(np.sin(a)), 1e-6))
    G = np.array([[(math.cos(t) * r, math.sin(t) * r, -SINK) for t, r in zip(a, rr)] for rr in (np.full(len(a), WIN_R), k)])
    m.grid(G, flip=True)


def moulding(m, prof, y, hw=HW, deep=DEEP, z=0.):
    """Runs a section [(out, up)] round the front and flanks."""
    path = [(-hw, y, -deep), (-hw, y, z), (hw, y, z), (hw, y, -deep)]
    # with up = +Y, section x is height and section y points outward
    m.sweep(path, [(v, o) for o, v in prof], up=(0, 1, 0))


CORN = [(-.5, -1.15), (0, -1.15), (.1, -1.1), (.1, -.9), (.18, -.85), (.18, -.55), (.3, -.5), (.42, -.4), (.55, -.34), (.55, -.16), (.62, -.12), (.68, -.05), (.68, .02), (.6, .06), (-.5, .1)]


def tower(m, hi):
    m.use('front'); stage(m, hi, UPPER, True)
    m.use('below'); stage(m, hi, LOWER)
    m.use('wall')
    face(m, -HW, FOOT, HW, LOWER[1]); face(m, -SW, CORNICE - 1, SW, CORNICE, -SINK)
    for s in (-1, 1):
        q = [(s * HW, FOOT, 0), (s * HW, FOOT, -DEEP), (s * HW, ROOF, -DEEP), (s * HW, ROOF, 0)]
        m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
    # buttress sloping off the right flank
    m.prism([(HW - .1, FOOT), (HW + 2.0, FOOT), (HW + 2.0, CORNICE + 1.5), (HW - .1, CORNICE + 5.5)], -8, -1.2)
    m.use('trim')
    moulding(m, CORN, CORNICE)
    if hi:
        for x in np.arange(-HW + .05, HW - .1, .26): m.slab((x, CORNICE - .84, .17), (x + .14, CORNICE - .56, .34))
        for z in np.arange(-DEEP + 6, -.2, .26): m.slab((-HW - .34, CORNICE - .84, z), (-HW - .17, CORNICE - .56, z + .14))
    moulding(m, [(o * 1.2, v * 1.1) for o, v in CORN], ROOF)
    moulding(m, [(-.5, -.2), (.12, -.2), (.16, -.12), (.16, .1), (.1, .16), (-.5, .2)], LOWER[1])
    # parapet and a raised attic over the strip
    m.slab((-HW, ROOF, -DEEP), (HW, ROOF + 1.1, -.05), .03)
    m.slab((-HW - .12, ROOF + 1.1, -DEEP), (HW + .12, ROOF + 1.3, .08), .04)
    m.prism([(-2.2, ROOF + 1.2), (2.2, ROOF + 1.2), (2.2, ROOF + 2.2), (1.2, ROOF + 2.2), (1.2, ROOF + 2.9), (-1.2, ROOF + 2.9), (-1.2, ROOF + 2.2), (-2.2, ROOF + 2.2)], -.8, -.1)
    # coping of the buttress
    m.beam((HW + 2.1, CORNICE + 1.4, -4.6), (HW, CORNICE + 5.4, -4.6), 7.0, .2, up=(0, 1, 0))
    # pilaster strips at the corners
    for s in (-1, 1):
        m.slab((s * HW - s * .35, CORNICE, -.02), (s * HW + s * .04, ROOF - 1.2, .08), .02 if hi else 0)

    # ---- openings
    k = 48 if hi else 20
    with m.at(frame((0, 0, -SINK), (0, 0, 1))):
        m.use('iron')
        m.lathe([(WIN_R + .16, -.01), (WIN_R + .16, .03), (WIN_R + .12, .05), (WIN_R + .1, .09), (WIN_R + .04, .1), (WIN_R, .07), (WIN_R - .03, .05), (WIN_R - .03, -.1), (WIN_R - .07, -.12)], k)
        if hi:
            for i in range(16): a = i / 16 * TAU; m.stud((math.cos(a) * (WIN_R + .13), .04, math.sin(a) * (WIN_R + .13)), (0, 1, 0), .016)
    for y, kind in ((8.5, 'o'), (13.5, 's'), (-6, 's'), (-8.2, 'o'), (-13, 'o'), (-18, 's')):
        if kind == 'o':
            with m.at(frame((0, y, -SINK), (0, 0, 1))):
                m.use('trim'); m.lathe([(.62, 0), (.62, .05), (.55, .1), (.46, .08), (.44, .02)], 24 if hi else 12)
                m.use('dark'); m.lathe([(.45, .02), (0, .02)], 24 if hi else 12)
        else:
            m.use('trim'); m.slab((-.7, y - 1.0, -SINK), (.7, y - .88, -SINK + .16), .02, axis=0); m.slab((-.7, y + .85, -SINK), (.7, y + 1.05, -SINK + .12), .02, axis=0)
            m.use('dark'); face(m, -.55, y - .88, .55, y + .85, -SINK + .01)
            m.use('iron'); m.slab((-.55, y, -SINK), (.55, y + .05, -SINK + .05))
    # downpipe
    m.use('iron'); x = HW - .6
    pts = fillet([(x, ROOF - 1.3, .22), (x, CORNICE + .7, .22), (x, CORNICE + .3, .85), (x, CORNICE - 1.3, .85), (x, CORNICE - 1.8, .22), (x, FOOT, .22)], .2, 3 if hi else 1)
    m.tube(pts, .11, 10 if hi else 6)
    m.slab((x - .25, ROOF - 1.9, 0), (x + .25, ROOF - 1.3, .45), .03)
    if hi:
        for y in np.arange(CORNICE + 2, ROOF - 2, 3): m.slab((x - .15, y, 0), (x + .15, y + .08, .36))
    # vent grille
    m.slab((-4.2, CORNICE + .15, 0), (-3.3, CORNICE + .75, .08))
    if hi:
        for i in range(5): m.slab((-4.15, CORNICE + .2 + i * .11, .08), (-3.35, CORNICE + .24 + i * .11, .12))
    # flues on the roof
    for x in (-1.5, .5): m.cyl((x, ROOF + 1, -6), (x, ROOF + 6, -6), .28, 10 if hi else 6); m.cyl((x, ROOF + 5.6, -6), (x, ROOF + 5.8, -6), .36, 10 if hi else 6)


def sign(m, hi):
    """The case of the sign, hanging from its top middle. Its lit face lies at z = .26."""
    w, h = SIGN_W / 2, SIGN_H
    m.use('case')
    m.prism([(-w - .12, .1), (-w - .12, -h - .1), (-w + .3, -h - .5), (w - .3, -h - .5), (w + .12, -h - .1), (w + .12, .1), (w - .3, .5), (-w + .3, .5)], -.25, .25, bev=.03 if hi else 0)
    for s in (-1, 1): m.slab((s * w, -h - .05, .25), (s * (w + .1), .05, .32))
    for y in (0, -h - .08): m.slab((-w, y, .25), (w, y + .08, .32))
    m.use('iron')
    for y in (-.8, -h / 2, -h + .8):
        m.beam((-w, y, 0), (-w - 1.2, y, 0), .12, .12)
        m.beam((-w, y, 0), (-w - 1.2, y + 1.0, 0), .06, .06)
    m.cyl((0, .5, 0), (0, 1.3, 0), .06, 8, .02)


def main():
    reset()
    K = Kit(['front', 'below', 'wall', 'trim', 'iron', 'dark', 'case'], sign=list(SIGN), signSize=[SIGN_W, SIGN_H], sink=SINK)
    K.piece('tower', tower, 1.5, 20, sharp=35)
    K.piece('sign', sign, .6)
    K.save('hotel')
    if 'preview' in sys.argv:
        K.objs[1].location = SIGN
        preview(f'{WORK}/hotel_prev.png', (18, 12, 60), (0, 0, 0), 35, (600, 800), 12)


main()
