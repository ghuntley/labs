"""Fine interiors: gilt frames, carved and upholstered furniture, turned wood, bound books, lamps and house plants."""
from craft import *

GILT = ('gold', '#d8a850'); MAHOG = ('veneer', '#5e3624'); WALNUT = ('veneer', '#7a5434'); BIRCH = ('veneer', '#b08c5c')


def asp(name):
    uv = DECO.get(name) or DECO2[name]; return (uv[3] - uv[1]) / (uv[2] - uv[0])


def rect(x, y, w, h): return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]


def moulding(m, poly, prof, z=0.0, closed=True):
    """Sweep an (out, up) profile around an outline on a wall."""
    m.sweep(prof, [(px, py, z) for px, py in ccw(poly)], closed=closed, up=(0, 0, 1), sharp=50)


def ogee(w, d):
    return [(0, 0), (0, d * .45), (w * .12, d * .6), (w * .2, d * .5), (w * .45, d * .62), (w * .7, d), (w * .88, d * .95), (w, d * .6), (w, 0)]


def gilt(m, name, x, y, w, h=None, fw=None, z=0.0, fr=GILT, rich=False, tint=.9, plate=None):
    """A painting in a moulded gilt frame. rich adds corner bosses and a crest."""
    h = h or w * asp(name); fw = fw or max(.06, w * .1); d = fw * .7
    m.decal(name, x, y, z + d * .35, w, h, tint=tint)
    m.use(*fr); moulding(m, rect(x, y, w, h), ogee(fw, d) if rich or w > 1 else [(0, 0), (0, d * .5), (fw * .3, d * .55), (fw * .7, d), (fw, d * .7), (fw, 0)], z)
    if rich:
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx, cy = x + sx * (w / 2 + fw * .6), y + sy * (h / 2 + fw * .6)
                m.lathe([(fw * .55, 0), (fw * .45, d * .4), (fw * .2, d * .6), (0, d * .65)], cx, cy, z + d * .8, 8, rx=90, sharp=70)
        for sy in (-1, 1):
            cy = y + sy * (h / 2 + fw * .6)
            m.ball(x, cy, z + d, fw * .5, 8, sc=(1.8, .8, .5))
            for sx in (-1, 1): m.tube(spline([(x + sx * fw * .6, cy, z + d), (x + sx * fw * 1.8, cy + sy * fw * .35, z + d), (x + sx * fw * 3, cy, z + d * .9)], 3), [fw * .16] * 2 + [fw * .12] * 3 + [fw * .06] * 2, 4, cap=False)
    if plate:
        m.use(*GILT); m.box(x, y - h / 2 - fw - .16, z + .01, .46, .12, .02, bev=0)
        m.decal(plate, x, y - h / 2 - fw - .1, z + .022, .42, .09)


def piclamp(m, x, y, z=0.0, c='#ffd8a0', k=.5, rng=2.2):
    """A small brass uplighter under a painting."""
    m.use(*GILT); m.lathe([(.07, 0), (.06, .02), (.02, .04)], x, y, z, 10, rx=90, sc=(1, 1, 1.4))
    m.tube(spline([(x, y, z + .03), (x, y - .05, z + .16), (x, y + .02, z + .22)], 3), .012, 4, cap=False)
    m.lathe([(.015, 0), (.04, .03), (.065, .09), (.06, .095)], x, y, z + .22, 10, rx=-25, sharp=70)
    m.use('lamp', c); m.ball(x, y + .07, z + .19, .03, 6)
    if k: spill(m, x, y + .45, z + .5, c, k, rng)


def turned(m, x, y, z, h, r, n=8, kind=0):
    """A turned leg or post."""
    P = [[(.7, 0), (1, .04), (.6, .1), (.55, .55), (1.1, .68), (.7, .78), (1, .84), (1, 1)],
         [(.6, 0), (.9, .08), (1.1, .3), (.6, .7), (.9, .8), (.6, .88), (1, .92), (1, 1)],
         [(1, 0), (1, .08), (.6, .14), (.6, .45), (1, .5), (.6, .55), (.6, .86), (1, .92), (1, 1)],
         [(.5, 0), (1, .06), (.7, .12), (1.2, .25), (.5, .6), (.45, .9), (.8, 1)]][kind % 4]
    m.lathe([(a * r, b * h) for a, b in P], x, y, z, n, sharp=70)


def finial(m, x, y, z, r=.035):
    m.lathe([(r * .6, 0), (r * .5, r * .4), (r, r), (r * .7, r * 1.7), (0, r * 2.1)], x, y, z, 8, sharp=80)


def curule(m, wood=('veneer', '#8a6a3c'), seat=('velvet', '#8e2e5a'), w=.62, d=.55, h=1.05):
    """A cross-legged armchair with velvet cushions and ball finials."""
    m.use(*wood); q = .028; pr = [(-q, -q), (q, -q), (q, q), (-q, q)]
    for z in (-d / 2 + .03, d / 2 - .03):
        for s in (-1, 1):
            m.sweep(pr, spline([(s * w / 2, 0, z), (s * w * .3, .12, z), (0, .26, z), (-s * w * .3, .38, z), (-s * w / 2, .5, z), (-s * w / 2, .7, z)], 2), up=(0, 0, 1))
    for s in (-1, 1):
        m.box(s * w / 2, .68, 0, .07, .045, d + .04, bev=.012)
        m.box(s * w / 2, 0, 0, .06, .05, d, bev=0); m.box(s * w / 2, .44, 0, .05, .05, d, bev=0)
        m.box(s * w / 2, .7, -d / 2 + .03, .055, h - .7, .055, bev=0)
        finial(m, s * w / 2, h, -d / 2 + .03); finial(m, s * w / 2, .725, d / 2 - .03, .028)
    m.rod((0, .26, -d / 2), (0, .26, d / 2), .025, 6)
    m.box(0, h - .1, -d / 2 + .03, w, .09, .04, bev=.01)
    m.use(*seat); m.cushion(0, .42, .01, w - .06, .12, d - .02, .22, 3); m.cushion(0, .6, -d / 2 + .07, w - .14, h - .72, .08, .25, 3)


def sidechair(m, wood=MAHOG, seat=('velvet', '#7a1e2a'), h=1.1, w=.5, trim=None):
    """A carved dining chair."""
    m.use(*wood)
    for s in (-1, 1):
        turned(m, s * (w / 2 - .03), 0, w / 2 - .03, .44, .028, 6)
        m.tube([(s * (w / 2 - .03), 0, -w / 2 - .03), (s * (w / 2 - .03), .45, -w / 2 + .03), (s * (w / 2 - .04), h, -w / 2 - .04)], .024, 5)
    m.box(0, .4, 0, w, .06, w, bev=.01)
    m.extrude([(-w / 2, h - .1), (w / 2, h - .1), (w / 2, h), (w * .2, h + .02), (0, h + .07), (-w * .2, h + .02), (-w / 2, h)], .04, z=-w / 2 - .03, bev=.01)
    m.use(*seat); m.cushion(0, .44, .01, w - .02, .08, w - .02, .2, 3)
    with m.at(0, .6, -w / 2 + .01, rx=-6): m.cushion(0, 0, 0, w - .12, h - .74, .06, .2, 2)
    if trim: m.use(*trim); m.ball(0, h + .02, -w / 2, .03, 6)


def bergere(m, cloth=('velvet', '#7a2a4a'), wood=GILT, w=.85, h=1.15):
    """An upholstered armchair in a carved frame."""
    d = .8; m.use(*wood)
    for sx in (-1, 1):
        for sz in (-1, 1): turned(m, sx * (w / 2 - .07), 0, sz * (d / 2 - .07), .24, .035, 8, 1)
    m.box(0, .22, 0, w - .06, .08, d - .06, bev=.02)
    back = spline([(-w / 2 + .1, .3, -d / 2 + .12), (-w / 2 + .08, h * .75, -d / 2 + .04), (-w * .25, h - .05, -d / 2), (0, h, -d / 2 - .01), (w * .25, h - .05, -d / 2), (w / 2 - .08, h * .75, -d / 2 + .04), (w / 2 - .1, .3, -d / 2 + .12)], 3)
    m.tube(back, .035, 6)
    for s in (-1, 1): m.tube(spline([(s * (w / 2 - .06), .3, d / 2 - .1), (s * (w / 2 - .05), .55, d / 2 - .06), (s * (w / 2 - .06), .66, d / 2 - .2), (s * (w / 2 - .08), .68, -d / 2 + .1)], 3), .03, 6)
    m.use(*cloth)
    m.cushion(0, .28, .02, w - .1, .14, d - .1, .15, 3); m.cushion(0, .38, .06, w - .24, .14, d - .2, .28, 4)
    with m.at(0, .36, -d / 2 + .14, rx=-8): m.cushion(0, 0, 0, w - .2, h - .42, .16, .3, 4)
    for s in (-1, 1): m.cushion(s * (w / 2 - .08), .36, -.05, .1, .3, d - .3, .3, 2)


def settee(m, w=2.0, cloth=('velvet', '#7a2a4a'), wood=GILT):
    d = .85; m.use(*wood)
    for x in (-w / 2 + .08, 0, w / 2 - .08):
        for s in (-1, 1): turned(m, x, 0, s * (d / 2 - .08), .24, .035, 8, 1)
    m.box(0, .22, 0, w - .04, .09, d - .04, bev=.02)
    m.tube(spline([(-w / 2 + .05, .6, -d / 2 + .08), (-w * .3, .98, -d / 2 + .02), (0, 1.12, -d / 2), (w * .3, .98, -d / 2 + .02), (w / 2 - .05, .6, -d / 2 + .08)], 4), .035, 6)
    m.use(*cloth); m.cushion(0, .28, 0, w - .06, .14, d - .06, .12, 3)
    n = max(2, round(w / .8))
    for i in range(n):
        cw = (w - .36) / n; m.cushion(-w / 2 + .18 + cw * (i + .5), .38, .08, cw - .02, .14, d - .22, .25, 3)
        with m.at(-w / 2 + .18 + cw * (i + .5), .42, -d / 2 + .16, rx=-8): m.cushion(0, 0, 0, cw, .55 + (.1 if i == n // 2 else 0), .18, .3, 3)
    for s in (-1, 1): m.cushion(s * (w / 2 - .1), .36, 0, .18, .34, d - .08, .3, 3)


def sidetable(m, w=1.0, d=.6, h=.55, wood=WALNUT, top=None, shelf=True):
    m.use(*(top or wood)); m.box(0, h - .04, 0, w, .04, d, bev=.015)
    m.use(*wood); m.box(0, h - .13, 0, w - .1, .09, d - .1, bev=.01)
    for sx in (-1, 1):
        for sz in (-1, 1): turned(m, sx * (w / 2 - .08), 0, sz * (d / 2 - .08), h - .04, .03, 8, 1)
    if shelf: m.box(0, .14, 0, w - .16, .025, d - .16, bev=.005)


def gueridon(m, r=.45, h=.75, wood=WALNUT, top=('marble', '#d8d0c8')):
    m.use(*top); m.lathe([(0, h - .04), (r - .01, h - .04), (r, h - .02), (r - .01, h), (0, h)], n=24)
    m.use(*wood); m.lathe([(r * .8, h - .12), (r * .85, h - .04)], n=20)
    m.lathe([(.08, .15), (.05, .3), (.08, .4), (.04, .55), (.06, h - .1)], n=10, sharp=70)
    for i in range(3):
        a = i * 2.094; d = V((cos(a), 0, sin(a)))
        m.tube(spline([d * .04 + V((0, .25, 0)), d * r * .5 + V((0, .2, 0)), d * r * .7 + V((0, .03, 0))], 3), .03, 5)


def commode(m, w=1.6, h=.95, d=.5, wood=WALNUT, top=None, knob=GILT, drawers=3, cols=None, inset=None):
    """A chest of drawers or a panelled sideboard on short feet."""
    cols = cols or max(1, round(w / .7)); cw = (w - .08) / cols
    m.use(*wood)
    for sx in (-1, 1):
        for sz in (-1, 1): turned(m, sx * (w / 2 - .06), 0, sz * (d / 2 - .06), .12, .04, 8, 1)
    m.box(0, .1, 0, w, h - .15, d, bev=.015)
    m.use(*(top or wood)); m.box(0, h - .05, .01, w + .06, .05, d + .06, bev=.018)
    rows = drawers or 1; rh = (h - .22) / rows
    for i in range(cols):
        for j in range(rows):
            x = -w / 2 + .04 + cw * (i + .5); y = .14 + j * rh
            m.use(*(inset or wood)); m.box(x, y + .01, d / 2, cw - .04, rh - .03, .025, bev=.01, skip='z')
            if not drawers: panel(m, x, y + .06, cw - .16, rh - .14, .02, .04, d / 2 + .012)
            m.use(*knob)
            for k in ((-.25, .25) if drawers and cw > .7 else (0,) if drawers else ((.36 if i % 2 == 0 else -.36),)):
                m.lathe([(.012, 0), (.01, .02), (.025, .03), (0, .045)], x + k * cw, y + rh / 2, d / 2 + .012, 6, rx=90)


def tome(m, x, y, z, w, h, d, c, ry=0, lying=False, band='#c8a050', lean=0):
    """A bound book with boards, page block and gilt bands. Spine faces +Z when standing."""
    with m.at(x, y, z, ry):
        if lying:
            m.use('leather', c); m.box(0, 0, 0, w, .008, d, bev=0); m.box(0, h - .008, 0, w, .008, d, bev=0); m.box(-w / 2 + .006, 0, 0, .014, h, d, bev=0)
            m.use('paper', '#d8ccb0'); m.box(.004, .008, 0, w - .02, h - .016, d - .016, bev=0, skip='yYx')
            if band:
                m.use('paint', band)
                for k in (-.3, .3): m.box(-w / 2 - .002, h * .15, k * d, .004, h * .7, .012, bev=0)
        else:
            with m.at(rz=lean):
                m.use('leather', c); m.box(0, 0, 0, w, h, d, bev=0, skip='yz')
                if band and w > .035:
                    m.use('paint', band)
                    for k in (.15, .82): m.quad(0, h * k, d / 2 + .002, w * .9, .012)


def pile(m, x, y, z, n=4, pal=BOOKC, s=1.0):
    r = m.r; yy = y
    for i in range(n):
        h = r.uniform(.04, .07) * s; tome(m, x + r.uniform(-.02, .02), yy, z + r.uniform(-.02, .02), r.uniform(.2, .26) * s, h, r.uniform(.27, .33) * s, r.choice(pal), r.uniform(-25, 25), True); yy += h
    return yy


def shelfrow(m, x0, x1, y, z, h=.3, d=.2, pal=BOOKC, fill=.95):
    r = m.r; x = x0
    while x < x1 - .04:
        w = r.uniform(.03, .07)
        if x + w > x1: break
        if r.random() < fill:
            hh = h * r.uniform(.7, 1); tome(m, x + w / 2, y, z + r.uniform(-.015, .01), w - .003, hh, d, r.choice(pal))
        elif x1 - x > .35 and r.random() < .5:
            pile(m, x + .16, y, z, 3, pal, .9); x += .3
        x += w


def folio(m, x, y, z, ry=0, s=1.0, page='ledger', c='#5a2a2a'):
    """An open book with curved pages."""
    uv = DECO.get(page) or DECO2[page]; mat = 'deco' if page in DECO else 'deco2'
    with m.at(x, y, z, ry, sc=s):
        m.use('leather', c); m.box(0, 0, 0, .52, .012, .36, bev=.004)
        prof = lambda u: .012 + .035 * sin(min(1, u * 1.0) * pi * .85) ** .6 * (1 - .3 * u) + .004
        for sg in (-1, 1):
            us = [i / 6 for i in range(7)]
            G = [[(sg * .24 * u, prof(u), zz) for u in us] for zz in (.165, -.165)]
            UV = [[(uv[0] + (uv[2] - uv[0]) * (.5 + sg * .5 * u), v) for u in us] for v in (uv[1], uv[3])]
            m.use(mat, .95); m.grid(G, UV, flip=sg < 0, sharp=80)
            m.use('paper', '#d0c4a8')
            for zz in (.165, -.165): m.grid([[(sg * .24 * u, .012, zz) for u in us], [(sg * .24 * u, prof(u), zz) for u in us]], flip=(sg < 0) != (zz < 0), smooth=False)
            m.box(sg * .24, .012, 0, .004, prof(1) - .012, .33, bev=0)


def sheets(m, x, y, z, n=4, spread=.15, names=('form0', 'form1', 'form2'), ry=0):
    r = m.r
    for i in range(n):
        with m.at(x + r.uniform(-spread, spread), y + .003 + i * .0025, z + r.uniform(-spread, spread) * .6, ry + r.uniform(-30, 30)):
            old = m.flags; m.flags = NO_OCC; m.decal(r.choice(names), 0, 0, 0, .21, .27, rx=-90, tint=.9); m.flags = old


def tray(m, x, y, z, ry=0, wood=WALNUT, n=6):
    with m.at(x, y, z, ry):
        m.use(*wood); m.box(0, 0, 0, .3, .015, .38, bev=0)
        for s in (-1, 1): m.box(s * .145, 0, 0, .015, .08, .38, bev=0)
        m.box(0, 0, -.185, .3, .08, .015, bev=0); m.box(0, 0, .185, .3, .04, .015, bev=0)
        m.use('paper', '#d8d0c0'); m.box(0, .015, 0, .23, .008 * n, .3, bev=0)
        sheets(m, 0, .015 + .008 * n, 0, 2, .01)


def inkwell(m, x, y, z, quill='#e070a0'):
    m.use('gloss', '#2a3050'); m.lathe([(.04, 0), (.05, .015), (.05, .045), (.025, .065), (.025, .075)], x, y, z, 10)
    m.use(*GILT); m.lathe([(.03, .07), (.03, .085), (0, .085)], x, y, z, 10)
    if quill: plume(m, (x, y + .06, z), (x + .08, y + .36, z - .05), quill)


def plume(m, a, b, c='#f0ece4', w=.07):
    a, b = V(a), V(b); d = b - a; s = d.cross(V((0, 0, 1)))
    s = s.normalized() if s.length > 1e-3 else V((1, 0, 0)); n = s.cross(d).normalized()
    m.use('matte', '#e8e0d0'); m.rod(a, b, .004, 3, cap=False)
    G = []
    for i in range(7):
        t = i / 6; p = a + d * (.3 + .7 * t) + n * d.length * .08 * t * t; ww = w * .5 * sin(pi * min(.97, .1 + t * .9)) ** .7
        G.append([(p - s * ww + d * .05)[:], (p + n * ww * .3)[:], (p + s * ww * .7 + d * .05)[:]])
    C = [[(.8 + .2 * i / 6,) * 3] * 3 for i in range(7)]
    m.use('matte', c); m.grid(G, None, C, sharp=90); m.grid(G, None, C, sharp=90, flip=True)


def horn(m, R=.3, L=.5, mat=GILT, n=16, petals=0):
    """A flared brass horn opening along +Y."""
    m.use(*mat)
    P = [(R * (.08 + .92 * (i / 7) ** 3), L * (i / 7) ** .8) for i in range(8)]
    if petals:
        G = [[(r * (1 + .06 * cos(petals * a) * (i / 7) ** 2) * sin(a), y, r * (1 + .06 * cos(petals * a) * (i / 7) ** 2) * cos(a)) for a in [2 * pi * j / n for j in range(n + 1)]] for i, (r, y) in enumerate(P)]
        m.grid(G, wrap=True, sharp=80); m.grid(G, None, [[(.75 - .5 * (1 - i / 7),) * 3] * (n + 1) for i in range(8)], wrap=True, sharp=80, flip=True)
    else:
        m.lathe(P, n=n, sharp=80); m.lathe(P[::-1], n=n, sharp=80, cols=[.8 - .08 * i for i in range(8)])


def blade(m, base, a, L, W, rise=1.2, fall=.6, c='#3e6a2c', segs=6, mat='matte'):
    """A single arching leaf, folded along its midrib."""
    d = V((cos(a), 0, sin(a))); s = V((-d.z, 0, d.x)); base = V(base); G, C = [], []
    for i in range(segs + 1):
        t = i / segs; p = base + d * L * t * (1.1 - rise * .5) + V((0, L * (rise * t - fall * t * t), 0))
        w = W * sin(pi * min(.98, .08 + t * .92)) ** .8
        G.append([(p - s * w + V((0, w * .3, 0)))[:], p[:], (p + s * w + V((0, w * .3, 0)))[:]]); k = .55 + .5 * t; C.append([(k,) * 3, (k * 1.15,) * 3, (k,) * 3])
    m.use(mat, c); m.grid(G, None, C, sharp=80); m.grid(G, None, C, sharp=80, flip=True)


def houseplant(m, h=1.4, pot=('gloss', '#7a6a8a'), kind='fern', seed=None, pr=.24):
    r = random.Random(seed if seed is not None else m.r.random()); ph = pr * 1.7
    m.use(*pot); m.lathe([(0, 0), (pr * .65, 0), (pr * .7, .03), (pr, ph * .8), (pr * 1.1, ph * .85), (pr * 1.1, ph), (pr * .95, ph), (pr * .92, ph * .9)], n=16, sharp=50, cols=[.7, .7, .8, 1, 1.1, 1.1, 1, .6])
    m.use('matte', '#3a2a1c'); m.lathe([(pr * .93, ph * .9), (0, ph * .92)], n=12)
    top = ph * .9
    if kind == 'reeds':
        for i in range(11): blade(m, (r.uniform(-.08, .08), top, r.uniform(-.08, .08)), i * 2.4, h * r.uniform(.5, .9), .05, 1.3, .5, r.choice(['#3e6a2c', '#4a7430', '#365e2a']))
        for i in range(4):
            a = i * 1.7 + r.random(); tip = V((cos(a) * .2, top + h * r.uniform(.9, 1.2), sin(a) * .2))
            m.use('matte', '#6a6a3a'); m.tube(spline([(0, top, 0), (tip.x * .4, top + h * .6, tip.z * .4), tip], 3), .012, 4, cap=False)
            m.use('matte', '#b8a070'); m.ball(tip.x, tip.y, tip.z, .035, 6, sc=(1, 5, 1))
    elif kind == 'palm':
        from wild import frond
        m.use('matte', '#6a5a3a'); m.tube([(0, top, 0), (.03, top + h * .4, 0), (0, top + h * .7, .02)], [.05, .04, .03], 6)
        m.use('leaf2')
        for i in range(12): frond(m, (0, top + h * (.45 + .25 * (i % 3) / 2), 0), i * 2.4, h * .6, r.uniform(.7, 1.1), f'frond{i % 4}', .4, 4, fold=.2)
    else:
        from wild import fern2
        with m.at(0, top, 0): fern2(m, r.randrange(99), h * .6, 12)


def posy(m, h=.4, pot='#6a78a8', cols=('#e8a0b8', '#f4ecec', '#d86a8a'), n=14):
    """A low bowl of small flowers."""
    m.use('gloss', pot); m.lathe([(0, 0), (h * .2, 0), (h * .32, h * .2), (h * .26, h * .42), (h * .28, h * .46)], n=12, sharp=70)
    r = m.r; m.use('matte', '#3e6a2c'); m.blob(0, h * .55, 0, h * .36, (1, .6, 1), 1, .25)
    for i in range(n):
        a = i * 2.4; e = .15 + 1.3 * (i / n); p = V((cos(a) * cos(e) * h * .38, h * .55 + sin(e) * h * .25, sin(a) * cos(e) * h * .38))
        m.use('matte', r.choice(cols)); m.lathe([(0, -h * .03), (h * .1, 0), (h * .06, h * .05), (0, h * .04)], p.x, p.y, p.z, 6, sharp=100, cols=[.7, 1, 1.05, .8])


def urn2(m, h=.5, c='#4a6aa0', kind=0, mat='gloss', band=GILT):
    r = h * .3
    P = [[(.5, 0), (.55, .05), (.45, .1), (.9, .35), (1, .55), (.6, .8), (.45, .9), (.6, 1)], [(.6, 0), (1.05, .3), (1.1, .6), (.8, .85), (.9, 1)], [(.5, 0), (.5, .08), (.3, .15), (.95, .4), (.8, .65), (.3, .8), (.28, .95), (.45, 1)]][kind % 3]
    m.use(mat, c); m.lathe([(0, 0)] + [(a * r, b * h) for a, b in P] + [(P[-1][0] * r * .85, h), (0, h * .85)], n=16, sharp=70)
    if band: m.use(*band); k = max(P); m.lathe([(k[0] * r * 1.01, k[1] * h - .01), (k[0] * r * 1.02, k[1] * h + .01)], n=16)


def lightpanel(m, x, y, z, w=1.6, d=.5, ry=0, c='#fff2e0', fr=('metal', '#4a4448')):
    """A louvred ceiling light, quaintly out of place."""
    with m.at(x, y, z, ry):
        m.use(*fr); m.box(0, -.08, 0, w + .1, .08, d + .1, bev=.01, skip='Y')
        m.use('lamp', c); m.box(0, -.09, 0, w, .02, d, bev=0, skip='Y')
        m.use(*fr); n = int(w / .2)
        for i in range(1, n): m.box(-w / 2 + w * i / n, -.11, 0, .015, .03, d, bev=0, skip='Y')
        m.box(0, -.11, 0, w, .03, .015, bev=0, skip='Y')


def batten(m, x, h, w=.22, d=.06, mat=('paint', '#8a5a78'), y=0):
    """A flat timber strip on a wall."""
    m.use(*mat); m.box(x, y, d / 2, w, h, d, bev=.012, skip='z')


def dado(m, x0, x1, h=1.0, gaps=(), mat=('paint', '#8a5a78'), step=1.0, w=.12, fill=None):
    """Rail-and-stile dado panelling."""
    a = x0
    for g0, g1 in sorted(gaps) + [(x1, x1)]:
        g0 = min(g0, x1)
        if g0 - a > .2:
            if fill: m.use(*fill); m.span(a, 0, 0, g0, h, .015, bev=0, skip='zyY')
            m.use(*mat); run(m, prof_base(.2, .05), a, g0); run(m, [(0, 0), (.03, 0), (.03, .1), (.06, .12), (.06, .16), (0, .17)], a, g0, h - .12)
            n = max(1, round((g0 - a) / step))
            for i in range(n + 1): m.box(a + w / 2 + (g0 - a - w) * i / n, .2, .015, w, h - .32, .03, bev=0, skip='zyY')
        a = max(a, g1)
