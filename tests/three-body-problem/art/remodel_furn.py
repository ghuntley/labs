"""Remodelled furniture. Footprints, seat heights and top heights follow the models they replace."""
import math, random
import numpy as np
from craft import *

REG = Registry(); model = REG.model
UP = 'upholstery'


def back(m, mat, c, w, h, t, lean=10, **k):
    """An upright cushion facing +z."""
    return cushion(m, mat, c, (w, t, h), rot=(90 - lean, 0, 0), **k)


@model(lod=.0)
def sofa(m):
    cushion(m, UP, (0, .245, .01), (2.06, .24, .88), r=.04, puff=.008, crease=.004, res=.2, seed=1, wear=.2)
    back(m, UP, (0, .62, -.37), 2.06, .6, .2, 4, r=.07, puff=.015, crease=.005, res=.2, seed=2, wear=.2)
    for i in range(3):
        x = (i - 1) * .605
        cushion(m, UP, (x, .435, .09), (.6, .15, .7), r=.05, puff=.025, sag=.022 + .008 * (i == 1), crease=.009, seed=10 + i, res=0.065, pipe='piping', rot=(0, (i - 1) * .8, 0))
        back(m, UP, (x, .71, -.2), .59, .42, .17, 13, r=.07, puff=.04, sag=.02, crease=.012, seed=20 + i, res=0.065, pinch=.35, pipe='piping', under=.6)
    for s in (1, -1):
        cushion(m, UP, (s * 1.0, .42, 0), (.2, .46, .92), r=.08, puff=.02, crease=.007, res=0.087, seed=30 + s, wear=.9,
                shape=lambda P, s=s: P + np.stack([s * .02 * ss(0, .23, P[:, 1]), .02 * -P[:, 2] / .46 * ss(0, .2, P[:, 1]), 0 * P[:, 0]], 1))
        # throw pillows tucked into the corners
        cushion(m, 'mustard' if s > 0 else 'book1', (s * .7, .68, -.04), (.36, .13, .36), r=.06, puff=.03, pinch=.85, crease=.012, seed=40 + s, res=0.058, under=1, rot=(62, -s * 28, s * 8), tile='plaid')
        for z in (.36, -.36): turned(m, 'walnut', (s * .95, 0, z), .14, .035, 'taper', 10)
    m.box('walnut', (0, .125, .01), (2.0, .03, .82), .008, seg=1)


@model()
def armchair(m):
    L = 'suede'
    cushion(m, L, (0, .26, .02), (.98, .28, .86), r=.05, puff=.01, crease=.005, res=.16, seed=3, wear=.2)
    cushion(m, L, (0, .465, .1), (.64, .16, .7), r=.055, puff=.03, sag=.025, crease=.01, seed=4, res=0.058, pipe=L)
    back(m, L, (0, .76, -.35), (.96), .86, .22, 10, r=.09, puff=.03, crease=.008, res=0.102, seed=5, wear=.3, taper=-.06)
    back(m, L, (0, .82, -.25), .66, .6, .14, 11, r=.06, puff=.03, tuft=(3, 3, .035), crease=.006, res=0.043, seed=6, pinch=.2)
    for s in (1, -1):
        cushion(m, L, (s * .41, .47, .02), (.2, .36, .86), r=.06, puff=.012, crease=.006, res=0.116, seed=7 + s, wear=.3)
        # rolled arm, flaring at the front
        zs = [-.38, -.2, 0, .15, .28, .37, .41, .435, .45, .458, .46]
        sc = [.85, .92, .95, 1, 1.05, 1.08, 1.06, .98, .82, .55, .05]
        path = [(s * (.42 + .02 * ss(0, .4, z)), .665, z) for z in zs]
        prof = [(math.cos(a) * .12, math.sin(a) * .105) for a in np.linspace(0, TAU, 16, endpoint=False)]
        sweep(m, L, path, prof, scale=sc, smooth=80)
        with fine(m):
            ring = [(s * .44 + math.cos(a) * .1, .665 + math.sin(a) * .087, .45) for a in np.linspace(0, TAU, 20, endpoint=False)]
            sweep(m, L, ring, circle(.006, 4), closed=True)
            for k in range(9): m.ball('brass2', (s * .505, .2 + k * .045, .452), .007, 6)
        for z in (.35, -.33): turned(m, 'walnut', (s * .4, 0, z), .13, .045, 'bun', 12)


@model(lod=.06)
def officechair(m):
    for i in range(5):
        a = i * 72 + 18
        with at(m, ry=a):
            sweep(m, 'trim', [(0, .13, .03), (0, .125, .12), (0, .11, .21), (0, .09, .3)], rect(.05, .035, .008), scale=[(1.2, 1.3), (1.05, 1.1), (.9, .95), (.7, .8)])
            m.cyl('trim', (0, .05, .29), (0, .09, .29), .014, n=8)
            for s in (1, -1): m.cyl('rubber', (s * .008, .028, .3), (s * .026, .028, .3), .028, n=10)
    revolve(m, 'trim', [(0, .09), (.05, .09), (.055, .13), (.04, .17), (.035, .3), (.028, .31), (0, .31)], n=14)
    m.cyl('chrome', (0, .3, 0), (0, .4, 0), .018, n=10)
    m.box('trim', (0, .405, 0), (.2, .04, .24), .01, seg=1)
    with fine(m): pipe(m, 'dark', [(.08, .4, .02), (.2, .39, .06), (.24, .39, .08)], .006, 5); m.box('trim', (.25, .39, .085), (.05, .015, .03), .005, seg=1)
    slab(m, 'trim', (0, .43, .01), .46, .44, .025, .08, n=3)
    cushion(m, 'office', (0, .465, .01), (.5, .075, .48), r=.035, puff=.015, sag=.012, crease=.003, res=.12, e=2, seed=3, taper=-.06,
            shape=lambda P: P - np.stack([0 * P[:, 0], .025 * ss(.12, .24, P[:, 2]), 0 * P[:, 0]], 1))
    waist = lambda P: P * np.stack([1 - .1 * np.exp(-((P[:, 2] - .08) / .1) ** 2) - .12 * ss(-.15, -.28, P[:, 2]), 0 * P[:, 0] + 1, 0 * P[:, 0] + 1], 1) + \
        np.stack([0 * P[:, 0], .025 * np.exp(-((P[:, 2] - .12) / .1) ** 2), 0 * P[:, 0]], 1)
    back(m, 'office', (0, .83, -.245), .47, .54, .07, 9, r=.03, puff=.015, crease=.003, res=.11, e=2, seed=4, bend=.035, shape=waist)
    back(m, 'trim', (0, .83, -.285), .44, .5, .03, 9, r=.014, puff=0, crease=0, res=.2, e=1, bend=.035, shape=waist, wear=0)
    sweep(m, 'trim', spline([(0, .41, -.08), (0, .42, -.24), (0, .5, -.31), (0, .75, -.32)], 3), rect(.07, .022, .006))
    for s in (1, -1):
        sweep(m, 'trim', spline([(s * .18, .42, -.06), (s * .27, .45, -.07), (s * .285, .56, -.06), (s * .28, .655, -.03)], 3), rect(.04, .022, .006), up=(0, 0, 1))
        slab(m, 'trim', (s * .28, .67, .02), .065, .26, .03, .03, .01, n=3)


@model(lod=.05)
def chair(m):
    for s in (1, -1):
        x = s * .2
        pipe(m, 'steel', [(x, 0, .21), (x, .425, .19), (x, .425, -.19), (x, 0, -.23)], .013, 6, bend=.04)
        pipe(m, 'steel', [(x, .42, -.17), (x, .6, -.215), (x, .86, -.25)], .012, 6, bend=.08)
        m.cyl('steel', (x, .16, .2), (x, .16, -.215), .009, n=6)
        for z in (.21, -.23): m.cyl('rubber', (x, 0, z), (x, .025, z), .016, n=8)
    for z in (.15, -.15): m.cyl('steel', (-.2, .42, z), (.2, .42, z), .011, n=6)
    slab(m, 'timber2', (0, .44, 0), .45, .43, .015, .05)
    cushion(m, 'office', (0, .462, 0), (.46, .045, .44), r=.02, puff=.012, sag=.008, crease=.003, res=.11, e=2, seed=8)
    back(m, 'timber2', (0, .78, -.245), .44, .25, .016, 8, r=.007, puff=0, crease=0, res=.11, e=1, bend=.03, wear=0)
    back(m, 'office', (0, .78, -.228), (.43), .25, .035, 8, r=.016, puff=.01, crease=.003, res=.11, e=2, bend=.03, seed=9)


def apron(m, mat, x, z, y, h=.09, t=.022):
    for s in (1, -1):
        m.box(mat, (0, y - h / 2, s * z), (2 * x, h, t), .004, seg=1); m.box(mat, (s * x, y - h / 2, 0), (t, h, 2 * z), .004, seg=1)


@model()
def table(m):  # top at .76
    slab(m, 'oak', (0, .742, 0), 1.6, .9, .036, .04, .008)
    slab(m, 'walnut', (0, .72, 0), 1.56, .86, .012, .03, .004)
    apron(m, 'dark', .72, .38, .716, .06, .02)
    for sx in (1, -1):
        for sz in (1, -1):
            leg(m, 'dark', sx * .72, sz * .38, .716, .022, .7, bev=.004)
            m.box('rubber', (sx * .72, .008, sz * .38), (.034, .016, .034), .003, seg=1)
            with fine(m): rod(m, 'dark', (sx * .72, .66, sz * .26), (sx * .6, .66, sz * .38), .015)


@model()
def longtable(m):  # top at .775
    def outline(k, n=64):
        a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
        return np.stack([.8 * k * np.sign(c) * np.abs(c) ** .8, 2.6 * (1 - (1 - k) * .31) * np.sign(s) * np.abs(s) ** .8], 1)
    def ring(k, y): o = outline(k); return np.column_stack([o[:, 0], np.full(len(o), y), o[:, 1]])
    surf(m, 'walnut', np.array([ring(.985, .725), ring(1, .735), ring(1.008, .752), ring(1, .768), ring(.985, .775)]), wrap=True, caps=True, recalc=True, grain=2)
    surf(m, 'rosewood', np.array([ring(.9, .69), ring(.93, .725)]), wrap=True, caps=True, recalc=True, grain=2)
    with fine(m):
        o = outline(.93); sweep(m, 'brass2', np.column_stack([o[:, 0], np.full(len(o), .7755), o[:, 1]]), rect(.008, .002), closed=True)
    for z in (-1.4, 1.4):
        revolve(m, 'walnut', [(0, 0), (.36, 0), (.37, .02), (.34, .05), (.16, .09), (.11, .16), (.1, .3), (.13, .36), (.1, .42), (.1, .6), (.2, .69), (0, .7)], (0, 0, z), 24)
        m.ring('brass2', (0, .36, z), .13, .008, n=24, k=5); m.ring('dark', (0, .012, z), .37, .012, n=24, k=5)
    m.box('walnut', (0, .6, 0), (.08, .16, 2.8), .01, seg=1)


@model(lod=.05)
def desk(m):  # top at .76
    slab(m, 'oak', (0, .742, 0), 1.6, .8, .036, .025, .007)
    m.box('slate', (.55, .37, -.01), (.42, .7, .68), .008, seg=1)
    m.box('trim', (.55, .03, 0), (.4, .06, .66), 0)
    for i, (y, h) in enumerate(((.2, .27), (.45, .2), (.63, .14))):
        m.box('putty', (.55, y, .335), (.4, h - .012, .02), .005, seg=1)
        m.box('trim', (.55, y + h * .22, .346), (.16, .03, .004), 0)
        pull(m, (.55, y + h * .22, .345), .14, 'alu', out=.02)
        with fine(m): m.decal('label', (.55, y - h * .12, .345), .08, .045, lift=.001)
    with fine(m): m.cyl('chrome', (.71, .66, .345), (.71, .66, .352), .01, n=8)
    for z in (.34, -.34):
        m.box('slate', (-.75, .36, z), (.04, .72, .04), .006, seg=1); m.box('rubber', (-.75, .01, z), (.045, .02, .045), .004, seg=1)
    m.box('slate', (-.75, .12, 0), (.03, .04, .68), .005, seg=1); m.box('slate', (-.75, .7, 0), (.03, .05, .68), .005, seg=1)
    m.box('slate', (-.2, .5, -.35), (1.1, .42, .018), .005, seg=1)
    m.box('putty', (-.2, .68, .0), (1.0, .07, .64), .005, seg=1); pull(m, (-.2, .68, .32), .16, 'alu', out=.018)


@model(lod=.05)
def woodtable(m):  # top at .775
    planks(m, ['timber', 'wood'], (0, .752, 0), 1.3, .8, .046, 5, seed=3)
    for sx in (1, -1):
        for sz in (1, -1):
            leg(m, 'timber', sx * .58, sz * .33, .73, .032, .75)
            with fine(m): m.cyl('timber2', (sx * .58, .67, sz * .36), (sx * .58, .67, sz * .364), .008, n=6)
    apron(m, 'timber', .58, .33, .73, .11, .025)
    for s in (1, -1): m.box('timber', (s * .58, .2, 0), (.03, .045, .66), .005, seg=1)
    m.box('timber', (0, .2, 0), (1.16, .04, .035), .005, seg=1)


@model(lod=.05)
def wooddesk(m):  # top at .785
    slab(m, 'wood2', (0, .765, 0), 1.4, .7, .04, .015, .01)
    m.box('timber2', (0, .738, 0), (1.36, .016, .66), .004, seg=1)
    for sx in (1, -1):
        for sz in (1, -1): leg(m, 'timber', sx * .64, sz * .3, .74, .03, .7)
    m.box('timber', (.41, .54, 0), (.44, .4, .6), .006, seg=1)
    for y in (.445, .635): drawer(m, 'wood2', (.41, y, .295), .41, .175)
    m.box('timber', (-.22, .685, 0), (.82, .11, .6), .005, seg=1)
    drawer(m, 'wood2', (-.22, .685, .295), .6, .09, kind='two')
    m.box('timber', (-.22, .5, -.29), (.84, .3, .018), .004, seg=1)
    m.box('timber', (-.64, .66, 0), (.025, .14, .6), .004, seg=1); m.box('timber', (-.64, .18, 0), (.03, .04, .6), .004, seg=1)
    framed(m, 'timber', (.63, .54, 0), .56, .38, .012, .05, face='+x', raise_=0)


@model(lod=.05)
def woodchair(m):  # seat at .47
    slab(m, 'timber', (0, .452, .005), .44, .42, .036, .03, .008)
    for s in (1, -1):
        leg(m, 'timber', s * .19, .18, .44, .021, .7)
        sweep(m, 'timber', spline([(s * .19, 0, -.22), (s * .19, .44, -.18), (s * .19, .7, -.2), (s * .185, .95, -.235)], 4), rect(.04, .04, .006),
              scale=[.75] + [.8 + .2 * min(1, k / 4) - .15 * max(0, (k - 8) / 4) for k in range(12)])
        m.box('timber', (s * .19, .4, 0), (.02, .07, .36), .003, seg=1); m.box('timber', (0, .4, s * .18), (.38, .07, .02), .003, seg=1)
        m.cyl('timber', (s * .19, .16, -.2), (s * .19, .16, .18), .011, n=6)
    m.cyl('timber', (-.19, .22, .18), (.19, .22, .18), .011, n=6)
    arc = lambda y, w=.19: [(x, y, -.2 - (y - .44) * .07 - .03 * (1 - (x / w) ** 2)) for x in np.linspace(-w, w, 9)]
    sweep(m, 'timber', arc(.89), rect(.022, .1, .006)); sweep(m, 'timber', arc(.6), rect(.02, .04, .005))
    for x in (-.09, 0, .09):
        z = -.03 * (1 - (x / .19) ** 2); rod(m, 'timber', (x, .6, -.211 + z), (x, .86, -.229 + z), .045 if x == 0 else .025, .014, .004)


@model()
def stool(m):  # top at .46
    revolve(m, 'timber', [(0, .425), (.16, .425), (.178, .432), (.18, .45), (.172, .46), (0, .46)], n=24)
    for i in range(4):
        a = i / 4 * TAU + .78; c, s = math.cos(a), math.sin(a); b = a + TAU / 4
        sweep(m, 'timber', [(c * .165, 0, s * .165), (c * .14, .17, s * .14), (c * .1, .43, s * .1)], circle(.02, 8), scale=[.75, 1.05, .9], smooth=70)
        y = .17 if i % 2 else .22; k = .165 - .065 * y / .43
        m.cyl('timber', (c * k, y, s * k), (math.cos(b) * k, y, math.sin(b) * k), .01, n=6)


def case(m, w, h, d, mat, rows, y0=.08):
    for s in (1, -1):
        m.box(mat, (s * w / 2, h / 2, 0), (.04, h, d), .006, seg=1)
        m.box(mat, (s * w / 2, h / 2, d / 2 + .004), (.05, h, .012), .004, seg=1)
    n = int(w / .15)
    for i in range(n): m.tint(m.box(mat, (-w / 2 + (i + .5) * w / n, h / 2, -d / 2 + .01), (w / n - .003, h - .02, .015), 0), .55 + .1 * (i % 3) / 2)
    m.box(mat, (0, h / 2, -d / 2), (w, h, .006), 0)
    m.box(mat, (0, y0 / 2, 0), (w, y0, d - .02), .004, seg=1)
    m.box(mat, (0, h + .005, .01), (w + .08, .03, d + .04), .008, seg=1); m.box(mat, (0, h - .025, .005), (w + .05, .03, d + .02), .01, seg=1)
    ys = [y0 + i * (h - y0 - .04) / rows for i in range(rows)]
    for y in ys: m.box(mat, (0, y, 0), (w - .03, .028, d - .01), .005, seg=1)
    m.box(mat, (0, h - .03, 0), (w - .03, .03, d - .01), 0)
    return [y + .014 for y in ys], (h - y0 - .04) / rows - .03


@model()
def bookcase(m):
    ys, gap = case(m, 1.2, 2.18, .34, 'walnut', 6); rr = random.Random(4)
    for r, y in enumerate(ys):
        x = -.575; end = .575
        if r in (1, 4):  # a stack lying flat at one end
            yy = y
            for k in range(rr.randint(3, 5)):
                t = rr.uniform(.03, .05); lying_book(m, (.44 + rr.uniform(-.01, .01), yy, .02), .2, t, .25, rr.randrange(32), -90 + rr.uniform(-6, 6)); yy += t
            end = .3
        while x < end - .03:
            i0, h0, run = rr.randrange(32), rr.uniform(.2, min(.3, gap - .02)), rr.randint(1, 6); t0 = rr.uniform(.025, .055)
            for _ in range(run):
                t = t0 * rr.uniform(.85, 1.15)
                if x + t > end: break
                d = rr.uniform(.17, .23) if run < 3 else .21
                book(m, (x + t / 2, y, .13 - d / 2 - rr.uniform(0, .02)), t - .002, h0, d, i0 if run > 2 else rr.randrange(32)); x += t
            if rr.random() < .12 and x < end - .2:
                book(m, (x + .1, y + .005, .02), .035, .26, .2, rr.randrange(32), lean=18); x += .14
            elif rr.random() < .08: x += .06


@model()
def oldshelf(m):
    ys, gap = case(m, 1.4, 2.28, .45, 'timber2', 5); rr = random.Random(9)
    for r, y in enumerate(ys):
        x = -.67
        while x < .5:
            q = rr.random()
            if q < .4:
                w, h = rr.uniform(.24, .34), rr.uniform(.22, .32)
                if x + w > .68: break
                m.box('kraft', (x + w / 2, y + h / 2, 0), (w - .01, h, .36), .006, seg=1); m.decal('carton', (x + w / 2, y + h / 2, .18), w - .02, h - .01); x += w
            elif q < .75:
                for _ in range(rr.randint(4, 9)):
                    if x > .62: break
                    t = rr.uniform(.03, .06); book(m, (x + t / 2, y, .05), t, rr.uniform(.26, .34), .24, rr.choice([0, 3, 4, 8, 12, 16, 7, 11, 15])); x += t
                x += .02
            else:
                w = .26
                if x + w > .68: break
                yy = y
                for k in range(rr.randint(4, 8)):
                    t = rr.uniform(.02, .045); m.box(rr.choice(['manila', 'kraft', 'oldpaper', 'manila']), (x + w / 2 + rr.uniform(-.01, .01), yy + t / 2, .02), (w - .02, t, .32), .003, rot=(0, rr.uniform(-5, 5), 0), seg=1); yy += t
                with fine(m): m.box('linen', (x + w / 2, (y + yy) / 2, .02), (.008, yy - y + .004, .33), 0)
                x += w + .02


@model()
def pooltable(m):  # cloth at y = .8, 2.2 x 1.1 inside the cushions
    W, D = 1.1, .55
    m.box('baize', (0, .79, 0), (2.3, .02, 1.2), 0)
    # body with a moulded apron
    slab(m, 'rosewood', (0, .69, 0), 2.46, 1.36, .18, .08, .02, grain=0)
    slab(m, 'walnut', (0, .595, 0), 2.36, 1.26, .04, .08, .015, grain=0)
    slab(m, 'walnut', (0, .565, 0), 2.2, 1.1, .03, .08, .01, grain=0)
    for s in (1, -1):
        f = '+z' if s > 0 else '-z'
        for x in (-.55, .55): framed(m, 'walnut', (x, .69, s * .675), .8, .13, .012, .025, 'rosewood', f, .004)
        framed(m, 'walnut', (s * 1.225, .69, 0), .8, .13, .012, .025, 'rosewood', '+x' if s > 0 else '-x', .004)
    pockets = [(x, s * D) for x in (-W, 0, W) for s in (1, -1)]
    # rails between the pockets, cushions with a sloped nose
    rail = [(-.07, -.03), (.07, -.03), (.075, .0), (.07, .025), (.055, .035), (-.06, .035), (-.07, .025)]
    nose = [(.0, -.02), (.05, -.02), (.05, .03), (.012, .032), (0, .022), (.02, -.01)]
    def run(a, b, out):
        a, b, out = np.array(a, float), np.array(b, float), np.array(out, float)
        def strip(mat, prof, off, y, inset=0, **k):
            d = (b - a) / np.linalg.norm(b - a); A, B = a + d * inset, b - d * inset
            R = [[(p[0] + out[0] * (off + u), y + v, p[1] + out[1] * (off + u)) for u, v in prof] for p in (A, B)]
            return surf(m, mat, np.array(R), wrap=True, caps=True, recalc=True, smooth=40, **k)
        strip('rosewood', rail, .09, .815, .05); strip('baize', nose, 0, .805, .075)
    for s in (1, -1):
        run((-W, s * D), (0, s * D), (0, s)); run((0, s * D), (W, s * D), (0, s)); run((s * W, -D), (s * W, D), (s, 0))
        with fine(m):
            for k in (1, 2, 3, 5, 6, 7):
                m.box('ivory', (-W + k * W / 4, .8505, s * (D + .1)), (.022, .002, .012), 0, rot=(0, 45, 0))
            for k in (1, 2, 3): m.box('ivory', (s * (W + .1), .8505, -D + k * D / 2), (.022, .002, .012), 0, rot=(0, 45, 0))
    for x, z in pockets:
        sx, sz = np.sign(x), np.sign(z); cx, cz = x + sx * .03, z + sz * (.03 if x else .04)
        m.cyl('void', (cx, .8, cz), (cx, .8015, cz), .058, n=20)
        a0 = math.atan2(sx, sz) if x else (0 if sz > 0 else math.pi); arc = math.radians(270 if x else 190)
        # leather hood around the outside of the pocket, closing the corner of the rail
        R = .14 if x else .125
        revolve(m, 'leather', [(.057, .78), (.057, .84), (.066, .852), (R - .015, .852), (R, .84), (R, .785), (.057, .78)], (cx, 0, cz), 14, arc=arc, a0=a0 - arc / 2, recalc=True)
        for a in (a0 - arc / 2, a0 + arc / 2):
            m.mesh('leather', [(cx + math.sin(a) * r, y, cz + math.cos(a) * r) for r, y in ((.06, .78), (R, .785), (R, .838), (R - .02, .853), (.068, .853), (.06, .84))], [tuple(range(6))], two=True, smooth=0)
        revolve(m, 'leather', [(0, .64), (.03, .65), (.045, .7), (.05, .79)], (cx + sx * .075, 0, cz + sz * (.075 if x else .1)), 10)
    for x in (-.98, 0, .98):
        for s in (1, -1):
            z = s * .48
            m.box('rosewood', (x, .53, z), (.17, .1, .17), .012, seg=1)
            revolve(m, 'rosewood', [(0, .03), (.06, .03), (.075, .07), (.06, .11), (.05, .16), (.065, .26), (.095, .36), (.09, .42), (.06, .46), (.08, .48), (0, .49)], (x, 0, z), 16,
                    wob=lambda A, T: 1 + .05 * np.cos(A * 8) * ((T > .4) & (T < .75)))
            revolve(m, 'brass2', [(0, 0), (.065, 0), (.07, .015), (.06, .04), (0, .04)], (x, 0, z), 14)


@model()
def bed(m):
    m.box('walnut', (0, .22, 0), (1.7, .2, 2.15), .015)
    for s in (1, -1):
        for z in (1, -1): leg(m, 'walnut', s * .8, z * 1.02, .14, .04)
        m.box('walnut', (s * .87, .6, -1.08), (.07, 1.2, .09), .012)
    m.box('walnut', (0, .7, -1.09), (1.7, .9, .05), .01); m.box('walnut', (0, 1.17, -1.08), (1.84, .05, .11), .015)
    back(m, UP, (0, .85, -1.05), 1.6, .5, .06, 0, r=.03, puff=.01, tuft=(7, 2, .02), crease=.003, res=0.072)
    cushion(m, 'linen', (0, .44, 0), (1.6, .24, 2.05), r=.07, puff=.01, crease=.006, res=.25, seed=2)
    drape(m, UP, (0, .565, .33), 1.62, 1.42, (.24, .24, .24, 0), .02, 5, .09, .03, rumple=.035)
    cushion(m, 'linen', (0, .6, -.36), (1.66, .05, .22), r=.024, puff=.01, crease=.01, res=0.116, seed=6)
    for s in (1, -1): cushion(m, 'linen', (s * .4, .64, -.74), (.66, .15, .42), r=.07, puff=.03, pinch=.8, sag=.015, crease=.012, res=0.072, seed=7 + s, under=.8, rot=(10, s * 4, 0))


@model()
def plankbed(m):
    planks(m, 'timber', (0, .42, 0), .95, 2.0, .04, 5, along='z', seed=2)
    for s in (1, -1):
        m.box('timber2', (s * .45, .36, 0), (.05, .1, 2.0), .006, seg=1); m.box('timber2', (0, .36, s * .96), (.95, .1, .05), .006, seg=1)
        for z in (1, -1): m.box('timber2', (s * .43, .2, z * .95), (.08, .4, .08), .008, seg=1)
    cushion(m, 'canvas', (0, .49, 0), (.9, .1, 1.94), r=.04, puff=.01, crease=.008, res=.2, seed=3)
    drape(m, UP, (0, .545, .28), .9, 1.36, (.1, .1, .08, 0), .015, 8, .06, .04, rumple=.04)
    cushion(m, 'linen', (0, .59, -.74), (.56, .12, .32), r=.055, puff=.02, pinch=.8, sag=.015, crease=.01, res=0.072, seed=4, under=.8)


@model(lod=.05)
def cabinet(m):
    m.box('army', (0, .67, -.01), (.47, 1.3, .6), .01, seg=2); m.box('army2', (0, .03, 0), (.45, .06, .58), 0)
    for i in range(4):
        y = .2 + i * .305
        m.box('army', (0, y, .3), (.43, .285, .025), .008, seg=1)
        m.box('army2', (0, y, .313), (.36, .21, .004), .002, seg=1)
        pull(m, (0, y - .01, .313), .14, 'chrome', out=.028, r=.008)
        with fine(m):
            m.box('chrome', (0, y + .07, .315), (.11, .055, .006), .002, seg=1); m.decal('label', (0, y + .07, .318), .095, .042, lift=.001)
    with fine(m): m.cyl('chrome', (.17, 1.27, .29), (.17, 1.27, .3), .012, n=8)


@model(lod=.05)
def drawers(m):  # top at .9
    slab(m, 'oak', (0, .885, 0), 1.12, .52, .03, .01, .008)
    m.box('oak', (0, .48, -.01), (1.08, .78, .47), .006, seg=1)
    for sx in (1, -1):
        for sz in (1, -1): leg(m, 'oak', sx * .5, sz * .2, .1, .025)
    for i in range(3):
        for s in (1, -1): drawer(m, 'wood2', (s * .265, .225 + i * .255, .222), .51, .24, kind='pull')


@model(lod=.05)
def floorlamp(m):
    revolve(m, 'dark', [(0, 0), (.15, 0), (.15, .015), (.12, .03), (.03, .045), (0, .05)], n=24)
    m.cyl('brass', (0, .04, 0), (0, 1.5, 0), .011, n=8)
    for y in (.5, 1.0): revolve(m, 'brass', [(.011, y), (.02, y + .015), (.011, y + .03)], n=10)
    revolve(m, 'lit', [(.22, 1.4), (.15, 1.68)], n=32, tile='shade', two=True)
    m.ring('brass', (0, 1.4, 0), .22, .005, n=32, k=4); m.ring('brass', (0, 1.68, 0), .15, .005, n=32, k=4)


@model()
def desklamp(m):
    revolve(m, 'brass', [(0, 0), (.08, 0), (.08, .012), (.06, .025), (.02, .035), (0, .04)], n=20)
    sweep(m, 'brass', spline([(0, .03, 0), (0, .2, -.04), (0, .36, -.03), (0, .43, .05), (0, .44, .12)], 5), circle(.009, 8), smooth=80)
    revolve(m, 'green', [(.012, .09), (.035, .085), (.05, .06), (.09, .02), (.1, 0), (.096, 0), (.085, .018), (.046, .056), (.03, .08)], (0, .36, .12), 24, two=True)
    m.ball('warmlamp', (0, .385, .12), .03, 12)
    with fine(m): m.cyl('brass', (.03, .39, .14), (.03, .31, .14), .002, n=4); m.ball('brass', (.03, .31, .14), .006, 6)


@model()
def monitor(m):
    m.box('trim', (0, .3, 0), (.56, .35, .028), .006, seg=2)
    m.box('trim', (0, .3, -.03), (.36, .22, .05), .02, seg=2)
    m.decal('screen0', (0, .305, .014), .53, .31, lift=.001)
    with fine(m): m.box('lgreen', (.24, .135, .0145), (.008, .004, .002), 0)
    sweep(m, 'dark', [(0, .01, -.06), (0, .15, -.07), (0, .3, -.05)], rect(.06, .02, .005))
    slab(m, 'dark', (0, .008, -.03), .22, .17, .016, .05, .005)
    m.box('trim', (0, .011, .25), (.43, .02, .14), .005, seg=1); m.decal('keyboard', (0, .021, .25), .42, .13, '+y', lift=.001)
    m.ball('trim', (.3, .015, .26), (.03, .018, .05), 10)


@model()
def laptop(m):
    slab(m, 'alloy2', (0, .01, 0), .34, .24, .018, .012, .004)
    m.decal('keyboard', (0, .019, -.03), .29, .11, '+y', lift=.0008); m.box('grey', (0, .0195, .07), (.09, .001, .055), 0)
    with at(m, 0, .13, -.14, rx=-12):
        m.box('alloy2', (0, 0, 0), (.34, .23, .01), .004, seg=1); m.box('trim', (0, 0, .0052), (.33, .22, .001), 0)
        m.decal('screen2', (0, .003, .0057), .31, .195, lift=.0008)


@model()
def door(m):  # origin bottom centre, 1.0 x 2.1
    m.box('paint', (0, 1.05, 0), (.96, 2.08, .04), .006, seg=1)
    for s in (1, -1):
        m.box('dark', (s * .52, 1.07, 0), (.07, 2.14, .16), .008, seg=1)
        f = '+z' if s > 0 else '-z'
        with at(m, 0, 0, s * .02, ry=0 if s > 0 else 180):
            for y, h in ((.55, .7), (1.5, .9)):
                for sx in (1, -1): m.box('paint2', (sx * .3, y, .004), (.03, h, .01), .004, seg=1); m.box('paint2', (0, y + sx * h / 2, .004), (.63, .03, .01), .004, seg=1)
                m.box('paint', (0, y, .003), (.5, h - .1, .008), .004, seg=1)
            hx = .4 * s
            m.box('chrome', (hx, 1.02, .005), (.045, .16, .01), .004, seg=1)
            pipe(m, 'chrome', [(hx, 1.04, 0), (hx, 1.04, .05), (hx - s * .12, 1.04, .05)], .01, 8, bend=.02)
            with fine(m): m.cyl('void', (hx, .97, .01), (hx, .97, .011), .007, n=8)
    m.box('dark', (0, 2.15, 0), (1.11, .07, .16), .008, seg=1)
    for y in (.3, 1.05, 1.8): m.cyl('steel', (-.482, y, .025), (-.482, y + .1, .025), .008, n=6)


@model(ao=.5)
def books(m):
    rr = random.Random(3); y = 0
    for i in range(6):
        h = rr.uniform(.03, .05); k = 1 - i * .04
        lying_book(m, (rr.uniform(-.015, .015), y, rr.uniform(-.01, .01)), .2 * k, h, .27 * k, [0, 5, 9, 2, 14, 21][i], rr.uniform(-14, 14), top='cover2' if i == 5 else None); y += h


@model('book', ao=.4)
def book_(m): lying_book(m, (0, 0, 0), .15, .036, .22, 4, cover='matte', top='cover')


@model(lod=.05)
def rack(m):
    m.box('trim', (0, 1.0, -.02), (.62, 2.0, .86), .012, seg=1)
    m.box('void', (0, 1.0, .412), (.54, 1.84, .01), 0)
    m.decal('rackface', (0, 1.0, .418), .52, 1.8, lift=.002)
    for s in (1, -1):
        m.box('dark', (s * .285, 1.0, .43), (.05, 2.0, .05), .008, seg=1); m.box('dark', (0, 1.0 + s * .96, .43), (.62, .08, .05), .008, seg=1)
    pull(m, (.24, 1.0, .425), .2, 'alu', vert=True)
    rr = random.Random(11)
    with fine(m):
        for i in range(14): m.box(rr.choice(['lgreen', 'lgreen', 'dimamber', 'lblue']), (rr.uniform(-.22, .22), .2 + i * .12, .423), (.012, .008, .004), 0)
        for i in range(3): m.box('dark', (0, .45 + i * .5, .43), (.52, .03, .02), .004, seg=1)


@model()
def roundtable(m):  # top at .76
    revolve(m, 'walnut', [(0, .72), (.57, .72), (.6, .735), (.6, .75), (.59, .76), (0, .76)], n=40, grain=0)
    revolve(m, 'walnut', [(.45, .64), (.47, .66), (.47, .72)], n=32)
    turned(m, 'walnut', (0, .12, 0), .6, .09, 'baluster', 16)
    for i in range(4):
        with at(m, ry=i * 90 + 45): sweep(m, 'walnut', spline([(0, .2, 0), (0, .14, .15), (0, .05, .26), (0, .03, .32)], 3), rect(.06, .06, .012), scale=np.linspace(1.2, .7, 10))
