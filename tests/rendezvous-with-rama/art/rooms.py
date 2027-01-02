# Interiors. Floor at y = 0, the main view toward -z. Lighting is baked by bake.py.
import math
from kit import *
AX = (90, 0, 0)
M('pad', '#a9a69c', .8, 0, 0, 18); M('pad2', '#5b6470', .8, 0, 0, 18); M('floor', '#3b3e42', .45, .2, 0, 19)
M('strip', '#ffe9cc', .5, 0, 5, 0); M('stripc', '#cfe4ff', .5, 0, 5, 0); M('marble', '#b8b2a6', .3, 0, 0, 20)
M('navy', '#1f2a3a', .7, 0, 0, 3); M('seat', '#2f3a48', .6, 0, 0, 17); M('redglow', '#ff2a1a', .5, 0, 3, 0)
M('canvasp', '#5a4a38', .7, 0, 0, 3)

def shell(m, w, d, h, ch=.8, mat='wall', front=True, back=True, floor='floor', z0=None):
    """Chamfered box room centred on the origin, normals inward."""
    z0 = -d / 2 if z0 is None else z0; z1 = z0 + d
    sec = [(-w / 2 + ch, 0), (w / 2 - ch, 0), (w / 2, ch), (w / 2, h - ch), (w / 2 - ch, h), (-w / 2 + ch, h), (-w / 2, h - ch), (-w / 2, ch)]
    for i in range(8):
        (x0, y0), (x1, y1) = sec[i], sec[(i + 1) % 8]
        m.mesh([(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], [(3, 2, 1, 0)], floor if i == 0 else mat, recalc=False, smooth=0)
    if front: m.mesh([(x, y, z0) for x, y in sec], [tuple(range(8))], mat, recalc=False)
    if back: m.mesh([(x, y, z1) for x, y in sec], [tuple(range(8))[::-1]], mat, recalc=False)
    return sec

def rib(m, w, h, ch, z, t=.12, mat='wall2'):
    sec = [(-w / 2 + ch, 0), (w / 2 - ch, 0), (w / 2, ch), (w / 2, h - ch), (w / 2 - ch, h), (-w / 2 + ch, h), (-w / 2, h - ch), (-w / 2, ch), (-w / 2 + ch, 0)]
    for i in range(1, 8):
        (x0, y0), (x1, y1) = sec[i], sec[i + 1]
        m.beam((x0, y0, z), (x1, y1, z), t * 1.6, t * 1.6, mat, bevel=.02)

def seat(m, pos, yaw=0, mat='seat'):
    with m.at(pos=pos, rot=(0, yaw, 0)):
        m.cyl(.2, .05, (0, .03, 0), 'dgrey', n=12); m.cyl(.06, .4, (0, .22, 0), 'steel', n=8)
        m.box((.52, .12, .5), (0, .46, 0), mat, bevel=.04, seg=2); m.box((.5, .7, .12), (0, .85, .26), mat, rot=(10, 0, 0), bevel=.04, seg=2)
        m.box((.28, .2, .1), (0, 1.3, .34), mat, rot=(10, 0, 0), bevel=.03)
        for sx in (-1, 1): m.box((.07, .06, .4), (sx * .3, .68, .02), 'dgrey', bevel=.02)

def desk(m, pos, yaw=0, w=1.6, screens=('screen', 'screen3')):
    with m.at(pos=pos, rot=(0, yaw, 0)):
        m.box((w, .7, .5), (0, .35, -.1), 'walld', bevel=.03)
        m.box((w, .06, .7), (0, .78, .05), 'wall2', rot=(12, 0, 0), bevel=.02)
        n = len(screens)
        for i, s in enumerate(screens):
            x = (i - (n - 1) / 2) * w / n
            m.box((w / n - .04, .5, .06), (x, 1.15, -.25), 'black', rot=(-15, 0, 0), bevel=.01)
            m.box((w / n - .1, .44, .01), (x, 1.158, -.218), s, rot=(-15, 0, 0), bevel=0)
        for i in range(10): m.box((.05, .02, .03), (-w / 2 + .15 + i * (w - .3) / 9, .83, .1), ('lampa', 'lampg', 'dgrey', 'dgrey')[i % 4], rot=(12, 0, 0), bevel=0)
        m.box((w * .4, .015, .18), (0, .8, .25), 'black', rot=(12, 0, 0), bevel=0)

def locker(m, pos, yaw, w=1, h=2, mat='wall2'):
    with m.at(pos=pos, rot=(0, yaw, 0)):
        m.box((w, h, .4), (0, h / 2, 0), mat, bevel=.02)
        for i in range(2):
            for j in range(3):
                m.box((w / 2 - .06, h / 3 - .06, .03), ((i - .5) * w / 2, (j + .5) * h / 3, .2), 'wall', bevel=.01)
                m.box((.1, .02, .03), ((i - .5) * w / 2, (j + .5) * h / 3 - .15, .225), 'dgrey', bevel=0)

def door(m, pos, yaw=0, glow='lampg'):
    with m.at(pos=pos, rot=(0, yaw, 0)):
        m.box((1.5, 2.4, .15), (0, 1.2, 0), 'walld', bevel=.05); m.box((1.1, 2.15, .1), (0, 1.1, .06), 'wall2', bevel=.04)
        m.box((.02, 2.1, .02), (0, 1.1, .115), 'black', bevel=0); m.box((.6, .05, .05), (0, 2.3, .09), glow, bevel=0)
        m.box((.12, .18, .03), (.9, 1.3, .05), 'screen', bevel=0)

def services(m, w, h, z0, z1, ch=.6):
    """Conduits, clamps and vents run along the upper chamfers of a cabin."""
    for sx in (-1, 1):
        for k, (o, r, mat) in enumerate(((.3, .035, 'alu'), (.5, .025, 'copper'), (.68, .03, 'dgrey'))):
            x, y = sx * (w / 2 - ch * o - .04), h - ch + ch * o - .04
            m.rod((x, y, z0), (x, y, z1), r, mat, 6)
        z = z0 + .4
        while z < z1 - .2:
            m.box((ch * .75, .03, .05), (sx * (w / 2 - ch / 2 - .07), h - ch / 2 - .07, z), 'dgrey', rot=(0, 0, sx * 45)); z += 1.1

def extinguisher(m, pos, yaw=0):
    with m.at(pos=pos, rot=(0, yaw, 0)):
        m.cyl(.07, .4, (0, 0, .09), 'red', n=12); m.ball(.07, (0, .2, .09), 'red', n=10); m.box((.04, .08, .1), (0, .3, .1), 'black')
        m.box((.16, .3, .02), (0, 0, .01), 'dgrey'); m.tube([(.02, .3, .12), (.1, .2, .14), (.09, -.05, .14)], .012, 'rubber', 4)

def clutter(m, c, w, d, k=6, kinds=('mug', 'pad', 'book', 'box', 'bottle')):
    """Small things left lying on a surface."""
    g = m.rng; x0, y, z0 = c
    for i in range(k):
        x = x0 + (i + g.uniform(.2, .8)) / k * w - w / 2 if w >= d else x0 + g.uniform(-w, w) / 2
        z = z0 + g.uniform(-d, d) / 2 if w >= d else z0 + (i + g.uniform(.2, .8)) / k * d - d / 2
        t = g.choice(kinds); a = g.uniform(0, 180)
        if t == 'mug': m.cyl(.04, .1, (x, y + .05, z), g.choice(['white', 'red', 'blue']), n=10); m.torus(.03, .008, (x + .045, y + .05, z), 'white', rot=AX, n=8, k=4)
        elif t == 'pad': m.box((.2, .012, .28), (x, y + .006, z), 'black', rot=(0, a, 0)); m.box((.17, .004, .24), (x, y + .014, z), 'screen', rot=(0, a, 0), bevel=0)
        elif t == 'book':
            for j in range(g.randint(1, 3)): m.box((.16, .035, .23), (x, y + .018 + j * .036, z), g.choice(['book1', 'book2', 'book3']), rot=(0, a + j * 15, 0), bevel=.004)
        elif t == 'box': s = g.uniform(.1, .2); m.box((s * 1.4, s, s), (x, y + s / 2, z), g.choice(['grey', 'offwhite', 'orange', 'olive']), rot=(0, a, 0))
        elif t == 'bottle':
            col = g.choice(['glass', 'white', 'blue']); m.cyl(.035, .18, (x, y + .09, z), col, n=10); m.cyl(.015, .06, (x, y + .21, z), 'dgrey', n=6)
        elif t == 'flask':
            m.lathe([(.06, 0), (.06, .02), (.02, .12), (.02, .18)], g.choice(['glass', 'crystal']), (x, y, z), n=10)
        elif t == 'tray': m.box((.3, .02, .2), (x, y + .01, z), 'steel', rot=(0, a, 0)); [m.rod((x - .1, y + .03, z - .05 + j * .05), (x + .1, y + .03, z - .05 + j * .05), .006, 'steel', 4) for j in range(3)]

def bridge():
    m = Model('bridge', ao=0); w, d, h = 9, 10, 3.6
    shell(m, w, d, h, 1.0, 'wall2', front=False)
    for z in (-4.9, -2.5, 0, 2.5): rib(m, w, h, 1.0, z, .14, 'walld')
    # panoramic window frame
    m.box((9, 1.0, .4), (0, .5, -5), 'walld'); m.box((9, .7, .4), (0, 3.3, -5), 'walld')
    for x in (-4.3, -1.6, 1.6, 4.3): m.box((.18 if abs(x) < 4 else .6, 2.4, .35), (x, 2, -5), 'walld', bevel=.03)
    m.box((8, .03, .05), (0, 1.02, -4.8), 'stripc', bevel=0)
    for x in (-2.6, 0, 2.6): desk(m, (x, 0, -3.9), 0, 2.2, ('screen', 'screen2' if x else 'screen3', 'screen'))
    for x in (-2.6, 2.6): seat(m, (x, 0, -2.9))
    m.cyl(1.6, .2, (0, .1, .8), 'walld', n=32); m.torus(1.6, .02, (0, .2, .8), 'stripc', n=40, k=4)
    seat(m, (0, .2, 1.0), 0, 'leather')
    for sx in (-1, 1):
        desk(m, (sx * 3.9, 0, .5), -sx * 90, 2.4, ('screen3', 'screen')); desk(m, (sx * 3.9, 0, 3.0), -sx * 90, 1.8, ('screen2', 'screen'))
        m.box((.12, .04, 8), (sx * 2.2, 3.57, 0), 'stripc', bevel=0)
        m.light((sx * 2.2, 3.3, -1.5), 90, (.8, .88, 1), 1.0); m.light((sx * 2.2, 3.3, 2.5), 90, (.8, .88, 1), 1.0)
        m.rod((sx * 3.3, 3.2, -4.5), (sx * 3.3, 3.2, 4.5), .03, 'yellow')
    # holo table
    m.cyl(.7, .9, (0, .45, -1.6), 'walld', n=24, r2=.8); m.cyl(.72, .02, (0, .91, -1.6), 'screen', n=24, bevel=0)
    m.light((0, 1.6, -1.6), 25, (.4, .7, 1), .5); m.light((0, 2, -6), 300, (.9, .95, 1), 3)
    door(m, (0, 0, 4.92), 180)
    m.greeble((0, 3.6, 0), 3, 8, 20, .12, ('walld', 'grey'), .3, .9, rot=(180, 0, 0))
    services(m, w, h, -4.8, 4.8, 1.0)
    for sx in (-1, 1):
        locker(m, (sx * 2.4, 0, 4.75), 180, 1.4, 2.0, 'walld')
        m.box((.5, .5, 1.6), (sx * 4.2, .25, -2.4), 'walld'); m.greeble((sx * 4.2, .5, -2.4), .4, 1.4, 6, .25, ('grey', 'dgrey'), .1, .3)
        extinguisher(m, (sx * 1.3, 1.0, 4.98), 180)
    m.torus(.78, .03, (0, .7, -1.6), 'steel', n=24, k=4)
    m.mark('calvert', (-1.6, 0, -2.6)); m.mark('mercer', (1.4, 0, -1.8)); m.mark('c0', (-1.6, 0, -2.6)); m.mark('c1', (1.5, 0, -1.6)); m.mark('c2', (2.6, 0, .6))
    m.mark('eye', (.3, 1.65, 3.2)); m.mark('look', (0, 1.7, -5))
    return m

def cabin():
    m = Model('cabin', ao=0); w, d, h = 5, 6, 2.9
    shell(m, w, d, h, .5, 'pad', front=False)
    # front wall with a round port
    N = 32; cx, cy, r = .6, 1.6, .6
    outer, inner = [], []
    for i in range(N):
        a = 2 * math.pi * i / N; c, s = math.cos(a), math.sin(a)
        t = min((w / 2 - cx) / c if c > 1e-6 else (-w / 2 - cx) / c if c < -1e-6 else 1e9, (h - cy) / s if s > 1e-6 else -cy / s if s < -1e-6 else 1e9)
        outer.append((cx + c * t, cy + s * t, -3)); inner.append((cx + c * r, cy + s * r, -3))
    m.mesh(inner + outer, [(i, N + i, N + (i + 1) % N, (i + 1) % N) for i in range(N)], 'pad', recalc=False, smooth=0)
    m.torus(r, .07, (cx, cy, -3), 'steel', rot=AX, n=40); m.lathe([(r, -3.4), (r, -3)], 'dgrey', (cx, cy, 0), AX, n=40, cap=False, two=True)
    for z in (-1.5, 0, 1.5): rib(m, w, h, .5, z, .06, 'wall2')
    # desk on the left
    m.box((.8, .05, 2.2), (-2.1, .78, -1.2), 'wood', bevel=.01); m.box((.7, .75, .5), (-2.1, .38, -2.0), 'wall2')
    m.box((.04, .45, .8), (-2.4, 1.2, -1.0), 'black', bevel=.01); m.box((.01, .4, .74), (-2.375, 1.2, -1.0), 'screen', bevel=0)
    m.cyl(.05, .12, (-1.95, .87, -.5), 'white', n=10); m.box((.2, .03, .3), (-2.0, .82, -1.6), 'paper', bevel=0); m.box((.12, .08, .2), (-2.0, .85, -2.0), 'dgrey')
    m.rod((-2.3, .8, -2.1), (-2.2, 1.2, -2.0), .01); m.ball(.07, (-2.15, 1.2, -1.95), 'lamp', n=10); m.light((-2.0, 1.3, -1.8), 12, (1, .8, .6), .1)
    seat(m, (-1.3, 0, -1.1), 90, 'leather')
    # portrait
    m.box((.8, 1.0, .05), (-1.2, 1.75, -2.97), 'brass', bevel=.015); m.box((.68, .88, .02), (-1.2, 1.75, -2.94), 'canvasp', bevel=0)
    # bunk and shelves on the right
    m.box((1.0, .4, 2.2), (2.0, .3, .6), 'wall2'); m.box((.95, .15, 2.1), (2.0, .57, .6), 'cloth_b', bevel=.05, seg=2); m.box((.6, .12, .4), (2.05, .7, -.2), 'cloth_w', bevel=.05, seg=2)
    m.box((.3, .03, 1.6), (2.35, 1.6, -1.6), 'wood', bevel=0); m.box((.3, .03, 1.6), (2.35, 2.0, -1.6), 'wood', bevel=0)
    g = m.rng
    for y in (1.615, 2.015):
        z = -2.35
        while z < -.9:
            t = g.uniform(.03, .07); hh = g.uniform(.2, .3); m.box((.2, hh, t), (2.35, y + hh / 2, z), g.choice(['book1', 'book2', 'book3', 'paper']), bevel=0); z += t + .005
    # chart table
    m.box((.04, .9, 1.3), (-2.47, 1.55, 1.3), 'black', bevel=.01); m.box((.01, .84, 1.24), (-2.445, 1.55, 1.3), 'screen2', bevel=0)
    locker(m, (1.6, 0, 2.78), 180, 1.2, 2.0)
    door(m, (-.6, 0, 2.93), 180, 'lampa')
    m.box((1.2, .03, .3), (0, 2.88, -.5), 'strip', bevel=0); m.box((1.2, .03, .3), (0, 2.88, 1.5), 'strip', bevel=0)
    m.light((0, 2.6, -.5), 60, (1, .88, .75), .6); m.light((0, 2.6, 1.5), 45, (1, .88, .75), .6); m.light((.6, 1.6, -3.6), 40, (.8, .9, 1), .6)
    for z in (-1.4, -.8): m.box((1.4, .01, .03), (-1.1, .005, z), 'steel', bevel=0)
    clutter(m, (-1.85, .805, -1.0), .1, .7, 3, ('book', 'pad', 'box'))
    m.box((.3, .03, 1.6), (2.35, 1.2, 1.4), 'wood'); clutter(m, (2.35, 1.215, 1.4), .1, 1.4, 5)
    m.box((.5, .3, .35), (1.9, .15, -1.4), 'olive', rot=(0, 20, 0), bevel=.04); m.box((.52, .04, .37), (1.9, .22, -1.4), 'dgrey', rot=(0, 20, 0))
    m.bolts((cx, cy, -2.95), r + .13, 12, .02, 'steel', rot=AX)
    extinguisher(m, (-1.9, 1.0, 2.98), 180)
    for sx in (-1, 1): m.rod((sx * 1.7, 2.86, -2.9), (sx * 1.7, 2.86, 2.9), .025, 'alu', 6)
    m.mark('desk', (-2.0, .9, -1.2)); m.mark('port', (cx, cy, -3)); m.mark('chart', (-2.4, 1.55, 1.3)); m.mark('cook', (-1.2, 1.75, -2.9))
    m.mark('c0', (.5, 0, -1.3)); m.mark('c1', (-.6, 0, -1.8)); m.mark('eye', (-.2, 1.6, 1.6)); m.mark('look', (.3, 1.45, -2))
    m.mark('bounds', (2.0, 0, 2.5))
    return m

def quarters():
    m = Model('cabin2', ao=0); w, d, h = 6, 8, 3
    shell(m, w, d, h, .6, 'wall')
    for z in (-2, 0, 2): rib(m, w, h, .6, z, .08, 'wall2')
    # climbing bars and perches
    for i in range(6): m.rod((-3, 2.3 + .2 * (i % 2), -3 + i * 1.1), (3, 2.4 - .2 * (i % 2), -2.6 + i * 1.1), .03, 'yellow' if i % 2 else 'alu')
    for i, (x, z) in enumerate(((-2.6, -2.5), (-2.6, -.5), (-2.6, 1.5), (2.6, 1.8))):
        m.box((.8, .7, 1.2), (x, 1.2, z), 'wall2', bevel=.05); m.box((.7, .1, 1.0), (x, 1.6, z), ('cloth_o', 'cloth_b', 'olive', 'cloth_g')[i], bevel=.04)
    m.cyl(.8, .05, (.8, .6, -1.5), 'offwhite', n=24); m.cyl(.1, .6, (.8, .3, -1.5), 'steel', n=10)
    for i in range(4): m.ball(.06, (.6 + .15 * i, .68, -1.5 + .2 * math.sin(i * 2)), ('red', 'yellow', 'olive', 'orange')[i], n=8)
    m.box((1.8, 1.1, .06), (.8, 1.7, -3.95), 'black'); m.box((1.7, 1.0, .02), (.8, 1.7, -3.91), 'screen3', bevel=0)
    desk(m, (2.6, 0, -1.5), -90, 1.4, ('screen2', 'screen'))
    door(m, (-1.6, 0, -3.93), 0, 'redglow')
    for x in (-2.45, -.75): m.box((.15, 2.5, .05), (x, 1.25, -3.9), 'redglow', bevel=0)
    m.box((1.85, .15, .05), (-1.6, 2.55, -3.9), 'redglow', bevel=0); m.box((1.8, .01, .8), (-1.6, .006, -3.5), 'red', bevel=0)
    m.light((-1.6, 1.5, -3.4), 15, (1, .2, .1), .5)
    for z in (-2.5, 0, 2.5): m.box((1.5, .03, .4), (0, 2.98, z), 'strip', bevel=0); m.light((0, 2.7, z), 70, (1, .92, .82), .7)
    services(m, w, h, -3.9, 3.9, .6)
    clutter(m, (.6, .625, -1.1), .6, .2, 3, ('mug', 'book', 'pad'))
    locker(m, (1.8, 0, 3.78), 180, 1.4, 2.0); extinguisher(m, (-2.0, 1.0, 3.98), 180)
    for i in range(3): m.torus(.15, .02, (-1 + i, 2.0, -1.9 + i * 1.1 + .2), 'red' if i % 2 else 'blue', rot=AX, n=14, k=5); m.rod((-1 + i, 2.15, -1.7 + i * 1.1), (-1 + i, 2.4, -1.7 + i * 1.1), .01, 'canvas', 4)
    m.box((.6, .4, .5), (2.5, .2, 3.0), 'olive', bevel=.04); m.ball(.12, (2.4, .52, 3.0), 'yellow', n=10)
    m.mark('goldie', (.8, 1.05, -1.5)); m.mark('mcandrews', (-.6, 0, -.8)); m.mark('red', (-1.6, 1.3, -3.8)); m.mark('study', (2.5, 1.1, -1.5))
    m.mark('eye', (0, 1.6, 3)); m.mark('look', (0, 1.3, -3)); m.mark('bounds', (2.1, 0, 3.4)); m.mark('c0', (-.6, 0, -.8))
    return m

def lab():
    m = Model('lab', ao=0); w, d, h = 6, 7, 3
    shell(m, w, d, h, .5, 'wall')
    m.box((1.0, .08, 2.0), (0, .95, -.5), 'steel', bevel=.02); m.box((.4, .9, .8), (0, .45, -.5), 'wall2')
    m.cyl(.5, .1, (0, 2.3, -.5), 'white', n=24); m.cyl(.42, .02, (0, 2.24, -.5), 'stripc', n=24, bevel=0); m.rod((0, 2.3, -.5), (0, 3, -.5), .05)
    m.light((0, 2.1, -.5), 60, (.9, .95, 1), .4)
    m.ball(.16, (0, 1.15, -.5), 'chitin2', n=16)
    for i in range(3): m.rod((-.3 + i * .25, 1.01, .1), (-.2 + i * .2, 1.01, .4), .015, 'chitin')
    m.box((.5, .03, .35), (.9, .9, -.3), 'steel'); m.rod((.9, 0, -.3), (.9, .9, -.3), .02)
    for sx in (-1, 1):
        m.box((.7, .9, 5), (sx * 2.6, .45, -.5), 'wall2'); m.box((.75, .04, 5), (sx * 2.6, .92, -.5), 'dgrey', bevel=.01)
        for k in range(4):
            z = -2.5 + k * 1.3
            m.box((.05, .5, .8), (sx * 2.95, 1.6, z), 'black', bevel=.01); m.box((.01, .44, .74), (sx * 2.92, 1.6, z), ('screen', 'screen3')[k % 2], bevel=0)
            m.box((.4, .3, .4), (sx * 2.6, 1.09, z + .2), 'offwhite' if k % 2 else 'grey', bevel=.03)
            m.cyl(.06, .25, (sx * 2.5, 1.07, z - .3), 'glass', n=10)
    locker(m, (-1.5, 0, -3.28), 0, 1.4, 2.1, 'wall2'); door(m, (1.2, 0, -3.43), 0)
    services(m, w, h, -3.4, 3.4, .5)
    clutter(m, (.9, .915, -.3), .3, .15, 2, ('tray', 'flask'))
    for sx in (-1, 1):
        clutter(m, (sx * 2.5, .94, -.5), .2, 4.6, 9, ('flask', 'bottle', 'tray', 'box'))
        m.box((.3, .03, 4.6), (sx * 2.83, 2.1, -.5), 'wall2'); clutter(m, (sx * 2.83, 2.115, -.5), .1, 4.4, 10, ('bottle', 'box', 'flask'))
    clutter(m, (-.3, .99, -1.2), .2, .3, 2, ('tray',))
    for x in (-1.6, 1.6): m.box((.2, .03, 5), (x, 2.98, 0), 'stripc', bevel=0); m.light((x, 2.7, -1.5), 60, (.85, .92, 1), .8); m.light((x, 2.7, 1.5), 60, (.85, .92, 1), .8)
    m.mark('eye', (1.3, 1.75, 1.3)); m.mark('look', (0, 1.0, -.5)); m.mark('c0', (-1.1, 0, -.6))
    return m

def council():
    """Domed chamber on the Moon. The dome itself is drawn by the game."""
    m = Model('council', ao=0); Rr = 14
    m.lathe([(Rr + 2, -.5), (Rr + 2, 0), (0, 0)], 'marble', n=64, cap=False, smooth=20)
    m.lathe([(9, .005), (0, .005)], 'carpet', n=64, cap=False)
    m.torus(9, .06, (0, 0, 0), 'brass', n=64, k=4); m.torus(12, .05, (0, 0, 0), 'brass', n=64, k=4)
    # low parapet and dome ribs
    m.lathe([(Rr, 0), (Rr, 1.1), (Rr + .3, 1.2), (Rr + .6, 1.1), (Rr + .6, 0)], 'wall', n=64, cap=False, two=True)
    m.torus(Rr - .02, .04, (0, .9, 0), 'strip', n=64, k=4)
    for i in range(16):
        a = i * math.pi / 8
        m.tube([(Rr * math.cos(t) * math.cos(a), 1.1 + 9 * math.sin(t), Rr * math.cos(t) * math.sin(a)) for t in [1.35 * k / 14 for k in range(15)]], .12, 'wall2', 6)
    for t in (.45, .9, 1.35): m.torus(Rr * math.cos(t), .1 if t < 1.3 else .3, (0, 1.1 + 9 * math.sin(t), 0), 'wall2', n=64, k=6)
    m.cyl(Rr * math.cos(1.35), .3, (0, 1.1 + 9 * math.sin(1.35), 0), 'wall', n=32); m.cyl(2.4, .05, (0, 1.1 + 9 * math.sin(1.35) - .17, 0), 'strip', n=32, bevel=0)
    m.light((0, 8.5, 0), 5000, (1, .93, .85), 2.5)
    # ring table
    m.lathe([(2.6, .72), (4.0, .72), (4.05, .76), (4.0, .8), (2.6, .8), (2.55, .76), (2.6, .72)], 'wood', n=64, cap=False, smooth=30)
    m.lathe([(3.0, 0), (3.1, .72), (3.3, .72), (3.4, 0)], 'walld', n=48, cap=False, two=True)
    m.torus(2.58, .02, (0, .7, 0), 'stripc', n=64, k=4)
    m.cyl(1.2, .5, (0, .25, 0), 'walld', n=32, r2=1.0); m.cyl(.9, .02, (0, .51, 0), 'screen', n=32, bevel=0)
    m.light((0, 2.2, 0), 300, (.5, .75, 1), 1)
    for i in range(12):
        a = i * 30 + 15
        with m.at(rot=(0, a, 0)):
            m.box((.5, .02, .32), (0, .81, 3.6), 'black', bevel=0); m.box((.44, .01, .26), (0, .822, 3.6), 'screen' if i % 3 else 'screen2', bevel=0)
            m.cyl(.04, .12, (.4, .86, 3.5), 'glass', n=8)
            m.rod((-.4, .8, 3.3), (-.4, 1.0, 3.4), .008, 'black', 4)
            m.ball(.02, (-.4, 1.01, 3.4), 'black', n=6); m.box((.3, .08, .06), (0, .84, 3.1), 'brass', taper=(1, .3))
            if i % 2: m.box((.21, .02, .3), (.75, .81, 3.55), 'paper', rot=(0, 20 + i * 7, 0), bevel=0)
            else: m.cyl(.05, .22, (-.75, .91, 3.4), 'crystal', n=10)
            m.mark(f'c{i}', (0, 0, 4.6))
    for i in range(8):
        a = i * math.pi / 4 + .39; x, z = 11 * math.cos(a), 11 * math.sin(a)
        m.cyl(.25, 3, (x, 1.5, z), 'wall', n=12); m.cyl(.27, .5, (x, 2.6, z), 'strip', n=12, bevel=0); m.light((x * .95, 2.6, z * .95), 250, (1, .85, .7), .4)
        m.cyl(.4, .2, (x, .1, z), 'wall2', n=12); m.cyl(.32, .08, (x, 3.02, z), 'brass', n=12); m.torus(.26, .03, (x, 2.3, z), 'brass', n=12, k=4)
    for i in range(7):  # banners of the seven worlds
        with m.at(rot=(0, 100 + i * 26, 0)):
            M(f'ban{i}', ['#b5651d', '#2c5f9e', '#9a9a9a', '#a33b20', '#7a6a55', '#c9962e', '#4f7f8f'][i], .8, 0, 0, 3)
            m.rod((0, 0, 12.5), (0, 4.2, 12.5), .04, 'brass'); m.box((1.0, 2.4, .03), (.55, 2.9, 12.5), f'ban{i}', bevel=0)
    m.light((0, 6, -30), 20000, (.6, .75, 1), 8)
    m.mark('eye', (0, 1.65, 8.5)); m.mark('look', (0, 1.6, 0)); m.mark('window', (0, 2.5, -13.5)); m.mark('holo', (0, 2.3, 0))
    return m

def lock():
    """Airlock corridor running toward -z for 120 m."""
    m = Model('lock', ao=0); r = 2.2
    prof = [(r * (1 + .04 * math.cos(6 * math.pi * i / 24)) * math.cos(2 * math.pi * i / 24), r * math.sin(2 * math.pi * i / 24)) for i in range(24)]
    zs = [6 - i * 3 for i in range(43)]
    verts = [(x, y, z) for z in zs for x, y in prof]; faces = []
    for j in range(len(zs) - 1):
        for i in range(24): faces.append((j * 24 + i, j * 24 + (i + 1) % 24, (j + 1) * 24 + (i + 1) % 24, (j + 1) * 24 + i))
    m.mesh(verts, faces, 'rama', recalc=False, smooth=60)
    for z in zs[::2]:
        m.torus(r - .02, .08, (0, 0, z), 'rama2', rot=AX, n=32, k=6)
        for i in range(3):
            a = math.radians(90 + i * 120); m.ball(.12, ((r - .1) * math.cos(a), (r - .1) * math.sin(a), z - 3), 'ramad', n=8)
    for sx in (-1, 1):
        for dy in (-.25, .25): m.box((.1, .04, 126), (sx * (r - .08), dy, -57), 'black', bevel=0)
    for k, z in enumerate((-10, -22, -34, -108)):
        m.lathe([(r + .1, z - 1), (1.3, z - .6), (1.2, z), (1.3, z + .6), (r + .1, z + 1)], 'rama3', rot=AX, n=40, cap=False, smooth=60, two=True)
        m.torus(1.25, .05, (0, 0, z + .5), 'ramab', rot=AX, n=40, k=6)
        m.mark(f'gate{k}', (0, 0, z + 2.5))
    # work lamps left by the crew
    for i, z in enumerate(range(0, -120, -12)):
        a = math.radians(200 + 140 * (i % 2)); p = (1.9 * math.cos(a), 1.9 * math.sin(a), z - 4)
        m.box((.2, .2, .3), p, 'yellow'); m.ball(.1, (p[0] * .93, p[1] * .93, p[2]), 'lamp', n=8); m.light((p[0] * .8, p[1] * .8, p[2]), 60, (1, .9, .8), .2)
    m.tube([(.8, -1.6, 6), (.8, -1.65, -60), (.8, -1.6, -120)], .015, 'orange', 4)
    m.sheet([(x, y, 6) for x, y in prof], [tuple(range(24))], 'ramad')
    m.mark('eye', (0, 0, 3)); m.mark('look', (0, 0, -10))
    return m

def scope():
    """Control gallery of the Farside observatory, open toward -z."""
    m = Model('scope', ao=0); w, d, h = 8, 6, 3.4
    shell(m, w, d, h, .6, 'wall2', front=False)
    m.box((8, .9, .3), (0, .45, -3), 'walld'); m.box((8, .5, .3), (0, 3.2, -3), 'walld')
    for x in (-3.9, -1.3, 1.3, 3.9): m.box((.15, 2.2, .25), (x, 2, -3), 'walld')
    desk(m, (0, 0, -2.2), 0, 3, ('screen', 'screen2', 'screen', 'screen3')); seat(m, (0, 0, -1.2))
    desk(m, (-3.5, 0, .8), 90, 2, ('screen3', 'screen'))
    for i in range(3):
        m.box((.7, 2.2, 1), (3.6, 1.1, -1 + i * 1.1), 'walld')
        for k in range(8): m.box((.02, .03, .5), (3.24, .4 + k * .22, -1 + i * 1.1), 'lampg' if (k + i) % 3 else 'lampa', bevel=0)
    m.box((3, .03, .2), (0, 3.38, 1), 'lampa', bevel=0)
    services(m, w, h, -2.8, 2.9, .6)
    m.box((.8, .75, .6), (2.4, .375, -2.5), 'walld'); clutter(m, (2.4, .75, -2.5), .6, .3, 3, ('mug', 'book', 'pad'))
    m.box((.8, .75, .6), (-2.4, .375, -2.5), 'walld'); clutter(m, (-2.4, .75, -2.5), .6, .3, 3, ('box', 'bottle'))
    m.tube(curve([(3.3, .05, 1.5), (2.5, .03, 2.2), (1, .03, 2.6), (-2, .03, 2.7)], 4), .03, 'rubber', 5)
    extinguisher(m, (1.5, 1.0, 2.98), 180)
    m.light((0, 3.1, 1), 50, (1, .7, .45), 1); m.light((0, 1.5, -1.6), 20, (.5, .7, 1), .8); m.light((0, 3, -8), 400, (.8, .85, 1), 4)
    m.mark('eye', (1.2, 1.6, 1.8)); m.mark('look', (0, 1.8, -5))
    return m

ALL = [bridge, cabin, quarters, lab, council, lock, scope]
