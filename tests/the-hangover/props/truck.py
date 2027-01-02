"""A bonneted tractor unit pulling a refrigerated box trailer. 16 m overall, nose at z = 8."""
import numpy as np
from fleet import *


def build(lite=False):
    hero = not lite; m = Model('truck', .5 if lite else .8); b = m.part('body')
    seg = 2 if hero else 1; k = 1 if hero else 0
    paint = M['car']; dark = M['paint']('#1c1c1e', r=.6); ch = M['chrome']; alu = M['alu']('#c4c6c8')
    B = lambda c, s, r=.03, mat=None: b.box(c, s, r * k if r > .02 or hero else 0, seg, mat)
    wr = .52

    # ---- tractor chassis
    for sd in (1, -1): B((sd * .45, .95, 4.9), (.1, .28, 6.0), .01, dark)
    B((0, 1.15, 3.4), (1.3, .12, 1.2), .03, dark)
    # bonnet from z 6.75 to 7.95
    H = Hull(L=.62, W=.82, H=1.1, top=[(-.62, 2.12), (.3, 2.05), (.62, 1.98)], bot=.95, wid=[(-.62, 1.08), (.62, .95)], rplan=(.2, .04), rsh=.16, rnose=.12, rtail=.03,
             prof=[(0, .04), (.5, 0), (1, .06)], crown=.05, bow=(.04, 0), lean=([(0, 0), (1, -.06)], 0))
    S = H.skin(.12 if hero else .3, .04 if hero else .1); zc = 7.33
    Skin(S.v + [0, 0, zc], S.n, S.t).both().put(b, paint)
    zg = zc + .62
    b.m(ch); b.extrude(rrect(1.15, .95, .1, 3, 0, 1.45), zg - .1, zg + .03, bev=.02 * k, holes=[rrect(1.0, .8, .06, 3, 0, 1.45)], back=False)
    sticker(b, 'mesh', (0, 1.45, zg), 1.02, .82, rough=.4, metal=.6)
    if hero:
        for i in range(11): B(((i - 5) * .09, 1.45, zg + .01), (.02, .8, .03), 0, ch)
    B((0, .72, 7.93), (2.45, .36, .16), .04, ch)
    plate(b, 'plate1', (0, .72, 8.02))
    for sd in (1, -1):
        # wing over the front wheel
        a = np.linspace(-.1, PI + .1, 14 if hero else 7)
        G = np.array([[[sd * x, .52 + math.sin(t) * r + dy, 7.05 + math.cos(t) * r] for t in a] for x, r, dy in ((.7, .78, .1), (1.0, .74, .05), (1.2, .68, 0), (1.24, .62, 0))])
        W = sheet(G, lambda q: q - [sd * .9, .52, 7.05]); W.put(b, paint); W.flipped().put(b, UNDER)
        B((sd * .95, 1.12, 7.72), (.4, .2, .3), .05, paint)
        B((sd * .95, 1.12, 7.875), (.32, .12, .02), .01, Mat('#c8c8c0', .1, .5, x=HEAD))
        B((sd * 1.17, 1.12, 7.8), (.04, .1, .12), 0, Mat('#c87010', .2, x=AMBER))
        # tank, steps, stack, mirror
        b.cyl((sd * .95, .78, 5.0), (sd * .95, .78, 6.3), .32, seg=20, bev=.04 * k, mat=alu)
        for z in (5.3, 6.0): b.cyl((sd * .95, .78, z), (sd * .95, .78, z + .05), .33, seg=20, caps=False, mat=dark)
        B((sd * 1.0, 1.2, 6.2), (.4, .04, .6), .01, alu)
        b.cyl((sd * 1.12, 1.2, 4.75), (sd * 1.12, 3.9, 4.75), .08, seg=14, mat=ch)
        if hero: b.cyl((sd * 1.12, 1.8, 4.75), (sd * 1.12, 2.8, 4.75), .1, seg=14, mat=M['steel'])
        b.cyl((sd * .95, 1.75, 6.85), (sd * .95, 2.2, 6.85), .17, seg=16, bev=.03, mat=ch)
        B((sd * 1.42, 2.5, 6.6), (.06, .5, .22), .02, ch); b.beam((sd * 1.15, 2.4, 6.6), (sd * 1.42, 2.4, 6.6), .03, .03, 0, mat=ch); b.beam((sd * 1.15, 2.7, 6.6), (sd * 1.42, 2.7, 6.6), .03, .03, 0, mat=ch)
        B((sd * .95, .75, 2.2), (.6, .6, .02), 0, M['rubber'])

    # ---- cab and sleeper
    B((0, 1.65, 5.85), (2.3, 1.0, 1.9), .06, paint)                     # lower cab z 4.9..6.8
    C = Cabin(6.78, 6.6, 4.92, 4.9, 2.14, 3.0, 1.13, 1.05, bow=.06, rbow=0, crown=.04, bulge=0)
    out = lambda q: q - [0, 2, 5.8]
    glass = M['glass']
    sheet(C.screen(True, 8, 3), out).put(b, glass); sheet(C.screen(False, 4, 2), out).put(b, paint)
    R = sheet(C.roof(8, 4), (0, 1, 0)); R.put(b, paint); R.moved(-.04).flipped().put(b, M['cloth']('#777068'))
    SS = sheet(C.sidegrid(10, 4), (1, 0, 0)); g, f = SS.cut(lambda q: box2(q.z, q.y, 5.85, 6.62, 2.25, 2.9, .06))
    g.both().put(b, glass); f.both().put(b, paint); f.both().moved(-.03).flipped().put(b, M['cloth']('#777068'))
    B((0, 2.57, 6.83), (.05, .86, .05), 0, dark)
    B((0, 3.02, 6.72), (2.2, .06, .3), .02, ch)
    for i in range(5): B(((i - 2) * .4, 3.08, 6.6), (.1, .06, .06), .01, Mat('#e09020', .2, x=ALWAYS if hero else 0))
    # roof fairing
    G = []
    for z, h, w in ((6.5, 3.02, 1.0), (6.0, 3.4, 1.08), (5.4, 3.8, 1.14), (4.9, 3.95, 1.16)):
        G.append([(-w, 2.98, z), (-w, h - .15, z), (-w + .2, h, z), (w - .2, h, z), (w, h - .15, z), (w, 2.98, z)])
    G = np.array(G)
    if hero: G = np.stack([spline(G[:, j], 4) for j in range(6)], 1)
    b.solid(G, mat=paint)
    for sd in (1, -1):
        B((sd * 1.155, 1.7, 5.8), (.01, .9, .012), 0, GAP); B((sd * 1.16, 2.05, 5.95), (.03, .04, .16), 0, ch)
    if hero:
        b.quad((-1.1, 2.16, 6.75), (1.1, 2.16, 6.75), (1.1, 2.16, 4.95), (-1.1, 2.16, 4.95), mat=dark)
        B((0, 2.2, 6.6), (2.1, .15, .35), .04, dark)
        for x in (.6, -.6): B((x, 2.35, 5.95), (.55, .5, .14), .06, M['vinyl']('#3a3430'))
        add_steering(m, (.6, 2.3, 6.5), tilt=.8, r=.22, spokes=4)

    # ---- trailer z -8 .. 4.5
    z0, z1, y0, y1, w = -7.95, 4.4, 1.3, 4.0, 1.25; zm, L = (z0 + z1) / 2, z1 - z0
    white = M['enamel']('#e4e4e0', r=.4)
    B((0, (y0 + y1) / 2, zm), (w * 2, y1 - y0, L), .04, white)
    for sd in (1, -1):
        for y in (y0 + .05, y1 - .05): B((sd * w, y, zm), (.05, .12, L), .01, alu)
        for z in (z0 + .04, z1 - .04): B((sd * w, (y0 + y1) / 2, z), (.06, y1 - y0, .1), .01, alu)
        if hero:
            for z in np.arange(z0 + .6, z1 - .3, .6): B((sd * (w + .004), (y0 + y1) / 2, z), (.012, y1 - y0 - .2, .04), 0, M['enamel']('#d4d4d0', r=.4))
        sticker(b, 'freight', (sd * (w + .015), 2.75, zm), 8.4, 2.1, (sd, 0, 0), rough=.4)
        for i in range(12): B((sd * (w + .03), y0 + .05, z0 + .5 + i), (.01, .05, .5 if i % 2 else .3), 0, M['gloss']('#c01818' if i % 2 else '#f0f0f0'))
        B((sd * .8, .7, 1.5), (.1, 1.2, .1), .01, dark); B((sd * .8, .12, 1.5), (.25, .04, .25), 0, dark)
        B((sd * .5, 1.1, zm), (.1, .3, L - 1), 0, dark)
        B((sd * .95, 1.12, z0 - .02), (.4, .14, .04), .01, Mat('#a01008', .2, x=TAIL))
        for j in range(2): B((sd * (.45 + j * .2), 2.65, z0 - .03), (.03, 2.5, .03), 0, ch)
        B((sd * 1.0, .6, z0 + .25), (.55, .7, .02), 0, M['rubber'])
        if hero: B((sd * 1.15, .85, -.5), (.03, .7, 5), .01, M['enamel']('#d0d0cc'))
    B((0, 2.65, z0 - .01), (.02, 2.6, .02), 0, GAP)
    B((0, .6, z0 + .1), (2.3, .12, .12), .01, M['paint']('#b0b0b0'))
    for sd in (1, -1): B((sd * .5, .95, z0 + .15), (.1, .7, .1), 0, dark)
    B((0, 3.0, z1 + .2), (1.8, 1.5, .4), .08, M['enamel']('#d8d8d4'))
    sticker(b, 'slats', (0, 3.1, z1 + .405), 1.4, .9)
    plate(b, 'plate1', (-.5, 1.12, z0 - .03), (0, 0, -1))

    p = m.part('wheel', (0, 0, 0), None, rigid=1); wheel(p, wr, .3, 'truck', rim=.6, seg=28 if hero else 14)
    # inner duals are part of the body
    axles = [7.05, 4.0, 2.8, -5.7, -6.9]
    for z in axles[1:]:
        b.cyl((-.95, wr, z), (.95, wr, z), .1, seg=8, mat=dark)
        for sd in (1, -1): b.cyl((sd * .55, wr, z), (sd * .85, wr, z), wr, seg=20 if hero else 10, mat=M['rubber'])
    m.extra.update(wheels=[[sd * 1.05, wr, z] for z in axles for sd in (1, -1)], wheelR=wr, paint='#7a1a1a', paints=['#7a1a1a', '#1c3a6a', '#e0e0dc', '#1e4a34', '#c8a020', '#30343a'],
                   metal=.4, rough=.35, head=[[.95, 1.12, 7.9], [-.95, 1.12, 7.9]])
    if hero: bake_ao(m, 1.0, 8, skip=('wheel', 'steer'), strength=.8, least=.3)
    return m
