"""pot-study: the Fairy Godmother's office and brewing alcove."""
from finery import *

BLUSH = ('paint', '#dcc0bc'); BLUSH2 = ('paint', '#ccaaac'); LILAC = ('paint', '#9a90b4'); LILAC2 = ('paint', '#aaa2c0')
WALLC = ('damask', '#c8b0b4'); BACKC = ('paint', '#4e3c48'); ROSE = ('silk', '#c88aa4'); PLUM = ('velvet', '#6e1838'); WINE = ('velvet', '#7e2448')
WARM = [0, 1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23, 10, 18, 1]
BREWS = ['#e040c0', '#a050f0', '#f070b0', '#5080f0', '#f0b040', '#50c0a0']


def gothic_case(m, w, h, d=.7, kind='books', real=7, drape=True, base=.95, crest=True):
    """Tall bookcase with a cusped gothic head. Back on z=0."""
    r = m.r; iw = w - .36; ih = h - base - .25
    O = cusped(iw, ih, base, 'point', 24, 2, .07); S = hole(0, base, iw, ih, 'point', 16)
    top = max(p[1] for p in S); spring = min(p[1] for p in S if p[1] > base + .01)
    # carcass
    m.use(*BLUSH)
    m.extrude([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], .12, z=d - .06, holes=[O], back=True)
    for s in (-1, 1): m.box(s * (w / 2 - .09), base, d / 2 - .06, .18, h - base, d - .12, bev=0, skip='zZ')
    m.box(0, 0, d / 2 - .06, w, base, d - .12, bev=0, skip='zyZ')
    m.use(*BACKC); m.box(0, base, .04, iw, ih, .04, bev=0, skip='z')
    m.use(*BLUSH2); m.extrude([(-iw / 2, spring), (-iw / 2, base + ih), (iw / 2, base + ih), (iw / 2, spring)] + [p for p in S if p[1] > spring + .01], d - .14, z=(d - .12) / 2 + .02, back=False)
    # mouldings
    m.use(*LILAC); moulding(m, O, [(0, 0), (.03, .05), (.09, 0)], d)
    m.use(*GILT); moulding(m, grow_poly(hole(0, base, iw, ih, 'point', 10), .1), [(0, 0), (.02, .02), (.04, 0)], d)
    m.use(*BLUSH); run(m, prof_base(.16, .05), -w / 2, w / 2, 0, d); run(m, [(0, 0), (.04, .02), (.08, .06), (.08, .1), (0, .1)], -w / 2, w / 2, base - .1, d)
    n = 2 if w > 1.8 else 1
    for i in range(n):
        cx = (i - (n - 1) / 2) * w / n; pw = w / n - .3
        carved(m, 'quatre', cx, .5, d + .006, min(pw, .9), .56, BLUSH2[1])
        m.use(*LILAC); moulding(m, rect(cx, .5, min(pw, .9), .56), [(0, 0), (0, .02), (.03, .03), (.05, 0)], d)
    # pilasters between cases
    for s in (-1, 1):
        x = s * (w / 2 - .07)
        m.use(*BLUSH2); m.box(x, base, d + .03, .14, spring - base, .08, bev=.015, skip='z')
        m.use(*LILAC); m.box(x, spring - .12, d + .05, .2, .14, .12, bev=.02); m.box(x, base, d + .05, .2, .12, .12, bev=.02)
    if crest:
        pinnacle(m, w / 2, h, d - .1, .9, .18, BLUSH)
        m.use(*GILT); m.lathe([(.04, 0), (.06, .05), (0, .25)], 0, h, d - .1, 6)
    # shelves
    y = base; i = 0; step = .44 if kind == 'books' else .52
    pick = lambda: r.choice(WARM)
    while y < top - .45:
        half = arch_half(S, y + .36) - .02
        if half < .2: break
        if i: m.use(*BLUSH); m.box(0, y - .035, d / 2 - .04, arch_half(S, y) * 2 + .04, .035, d - .16, bev=0, skip='z')
        if kind == 'books':
            if i < real: library(m, -half, half, y, d - .16, .35, .22, 1.0, .06, pick)
            else: far_library(m, -half, half, y, d - .2, .37, 1.05)
        else:
            x = -half + .1
            while x < half - .08:
                hh = r.uniform(.24, .4); k = r.choice((0, 1, 2, 5)); c = lin(r.choice(BREWS)); g = r.uniform(.4, 1.0) / max(c)
                m.put('b' + str(k), x, y, d * r.uniform(.45, .65), 0, round(hh / .4, 2), c=[round(v * g, 3) for v in c], tint=['phial'])
                x += r.uniform(.2, .36)
        y += step; i += 1
    if drape:
        head = arch_top(S)
        for s in (-1, 1):
            m.use(*ROSE); cw = iw * .46; y0 = top - .1; L_ = (top - spring) + 1.3
            tmp = Mesh('tmp', seed=r.randrange(999)); tmp.use(*ROSE)
            heavy_drape(tmp, s * (iw / 2 - cw / 2 + .08), y0, d - .2, cw, L_, 5, .04, tie=(.75, .2, s), rows=10, per=3)
            for ch in tmp.chunks:  # gathered up under the arch
                X_, Y_ = ch.P[..., 0], ch.P[..., 1]; lim = np.array([[head(max(-iw / 2 + .01, min(iw / 2 - .01, q))) for q in row] for row in X_]) + .12
                t = (y0 - Y_) / L_; ch.P[..., 1] = lim - t * (lim - (y0 - L_))
            m.merge(tmp)
            m.use(*GILT); tx = s * (iw / 2 - .02); ty = y0 - L_ * .75
            m.torus(tx, ty, d - .2, .07, .015, 8, 3); tassel(m, tx, ty, d - .14, .8)


def porter(m, wood=BLUSH, cloth=WINE):
    """A hooded porter's chair."""
    m.use(*wood)
    for i in range(4): a = i * pi / 2 + pi / 4; turned(m, cos(a) * .36, 0, sin(a) * .36, .26, .04, 8, 1)
    prof = [(.36, .24), (.46, .3), (.5, .5), (.52, .9), (.5, 1.2), (.42, 1.42), (.26, 1.58), (0, 1.64)]
    m.lathe(prof, n=20, a0=62, a1=298, sharp=80, cols=[.8, .9, 1, 1, 1, 1, 1, 1])
    m.lathe([(0, .24), (.36, .24), (.46, .3), (.49, .42), (.44, .42)], n=10, a0=-62, a1=62, sharp=80)
    m.use(*cloth); inner = [(max(0, r_ - .05), y - (.04 if y > 1.2 else 0)) for r_, y in prof[2:]][::-1]
    m.lathe(inner, n=20, a0=62, a1=298, sharp=80, cols=[.7, .75, .8, .85, .9, .8])
    m.cushion(0, .38, .06, .86, .16, .84, .32, 4)
    m.use(*GILT)
    for a in (62, 298):
        q = radians(a); m.tube(spline([(r_ * sin(q), y, r_ * cos(q)) for r_, y in prof[1:]], 2), .022, 5)
        m.tube(spline([(.49 * sin(q), .42, .49 * cos(q)), (.53 * sin(q * .95), .62, .53 * cos(q * .95)), (.52 * sin(q * 1.1), .7, .52 * cos(q * 1.1))], 3), .025, 5)
    finial(m, 0, 1.62, 0, .05)


def throne(m):
    """The high-backed chair behind the desk."""
    m.use(*GILT)
    for sx in (-1, 1):
        for sz in (-1, 1): cabriole(m, sx * .3, sz * .28, .4, 1.1, (sx, sz))
    m.box(0, .38, 0, .72, .08, .66, bev=.02)
    back = [(-.3, 0), (.3, 0), (.36, .5), (.4, .85), (.3, 1.05), (.12, 1.12), (0, 1.25), (-.12, 1.12), (-.3, 1.05), (-.4, .85), (-.36, .5)]
    with m.at(0, .45, -.32, rx=-6):
        m.use(*GILT); m.extrude(back, .06, bev=.015); finial(m, 0, 1.24, 0, .05)
        tuft = tuple(min(1.9, v * 2.6) for v in lin(WINE[1]))
        for z in (.035, -.035): pane(m, grow_poly(back, -.06), z, 'tuft', 'deco3', tuft)
    m.use(*GILT)
    for s in (-1, 1): m.tube(spline([(s * .34, .44, .26), (s * .38, .66, .3), (s * .37, .7, .1), (s * .34, .72, -.3)], 3), .028, 6)
    m.use(*WINE); m.cushion(0, .45, .02, .66, .14, .62, .28, 4)


def bureau(m, w=2.6, d=1.2, h=.95):
    """The writing desk, its carved front toward +Z."""
    m.use(*LILAC2); m.box(0, .12, 0, w - .12, h - .2, d - .12, bev=.02)
    m.use(*LILAC); m.box(0, 0, 0, w - .04, .14, d - .04, bev=.02)
    m.use(*BLUSH); m.box(0, h - .08, 0, w + .06, .08, d + .06, bev=.025); m.box(0, h - .13, 0, w - .04, .05, d - .04, bev=.015)
    m.use(*GILT); m.box(0, h - .1, 0, w + .07, .018, d + .07, bev=0); m.box(0, .13, 0, w - .03, .02, d - .03, bev=0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.use(*GILT); turned(m, sx * (w / 2 - .07), .14, sz * (d / 2 - .07), h - .27, .045, 8, 2)
    for f, ry in ((1, 0), (-1, 180)):
        with m.at(0, 0, f * (d / 2 - .06), ry):
            for i in (-1, 0, 1):
                x = i * .78
                if f > 0:
                    carved(m, 'cartouche' if i == 0 else 'quatre', x, .48, .006, .66, .5, LILAC2[1])
                    m.use(*GILT); moulding(m, rect(x, .48, .66, .5), [(0, 0), (0, .015), (.02, .025), (.04, 0)])
                else:
                    for j in range(3):
                        m.use(*LILAC); m.box(x, .2 + j * .2, .01, .68, .17, .02, bev=.006, skip='z'); m.use(*GILT); m.box(x, .27 + j * .2, .03, .12, .02, .02, bev=0)
    for s in (-1, 1):
        with m.at(s * (w / 2 - .06), 0, 0, 90 * s): carved(m, 'cartouche', 0, .48, .006, .8, .5, LILAC2[1])
    # blotter and the things kept at the ends, clear of where books land
    m.use('leather', '#8a5a70'); m.box(0, h, -.05, 1.1, .006, .6, bev=0)
    with m.at(1.12, h, -.38): candlestick(m, .3, GILT)
    with m.at(-1.12, h, -.38): posy(m, .4, '#c8b8d8')
    inkwell(m, .95, h, .3, '#e8a0c8')
    folio(m, -.85, h, .22, 15, .8, 'spread0', '#6a2a4a')


def kettle(m, r=1.3, lvl=1.54):
    """The great cauldron on a stand of three winged supports."""
    rim = lvl + .14; y0 = .5
    prof = [(0, y0), (r * .45, y0 + .03), (r * .8, y0 + .2), (r * .98, y0 + .5), (r, y0 + .72), (r * .92, rim - .22), (r * .88, rim - .1), (r * .95, rim - .05), (r * .96, rim), (r * .9, rim + .03), (r * .84, rim), (r * .82, lvl - .1)]
    m.use('metal', '#6a6070'); m.lathe(prof, n=40, sharp=60, cols=[.6, .6, .7, .85, 1, 1, .9, 1.1, 1.2, 1.2, 1, .6])
    m.use(*GILT); m.torus(0, y0 + .72, 0, r + .005, .035, 40, 6); m.torus(0, rim - .16, 0, r * .905, .025, 40, 5)
    for i in range(16):
        a = i * pi / 8; bolt(m, sin(a) * (r + .03), y0 + .72, cos(a) * (r + .03), .04, (sin(a), 0, cos(a)))
    for i in range(3):
        with m.at(ry=i * 120):
            m.use('metal', '#5a5260')
            m.tube(spline([(0, .05, r * .85), (0, .2, r * .7), (0, .45, r * .62), (0, .75, r * .9), (0, 1.0, r * 1.0)], 4), [.09 - .03 * sin(pi * k / 16) for k in range(17)], 8)
            m.ball(0, .07, r * .87, .11, 10, sc=(1, .7, 1.2))
            m.use(*GILT)
            for s in (-1, 1):
                wing = [(0, 0), (.12, .16), (.3, .3), (.52, .36), (.44, .24), (.48, .18), (.36, .12), (.38, .05), (.24, .03), (.22, -.04)]
                m.extrude([(s * px, .55 + py) for px, py in wing], .03, z=r * .86, bev=.01)
            m.ball(0, .6, r * .88, .08, 8)
    m.use('dressed', '#8a7c88'); m.lathe([(r * 1.25, 0), (r * 1.25, .05), (r * 1.2, .08), (0, .08)], n=40)


def vitrine(m, w=1.8, h=1.5, d=.5):
    """A low glazed cabinet."""
    m.use(*BLUSH); m.box(0, 0, 0, w, .3, d, bev=.015); m.box(0, h - .08, .02, w + .08, .08, d + .06, bev=.02)
    for s in (-1, 1): m.box(s * (w / 2 - .03), .3, 0, .06, h - .38, d, bev=0)
    m.use(*BACKC); m.box(0, .3, -d / 2 + .02, w - .1, h - .38, .03, bev=0)
    for j in range(3):
        y = .3 + j * (h - .4) / 3
        if j: m.use(*BLUSH); m.box(0, y - .03, 0, w - .1, .03, d - .06, bev=0)
        far_library(m, -w / 2 + .08, w / 2 - .08, y, .05, (h - .4) / 3 - .06)
    m.use(*BLUSH)
    for i in range(1, 4): m.box(-w / 2 + w * i / 4, .3, d / 2 - .02, .04, h - .38, .04, bev=0)
    for j in (1, 2): m.box(0, .3 + j * (h - .4) / 3 - .03, d / 2 - .02, w - .1, .04, .04, bev=0)


def trolley(m):
    """A little tea trolley on scrolled legs."""
    m.use('metal', '#b8b4c0'); m.box(0, .3, 0, 1.0, .5, .55, bev=.02); m.box(0, .8, 0, 1.08, .04, .62, bev=.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cabriole(m, sx * .42, sz * .2, .3, 1, (sx, sz)); m.torus(sx * .45, .07, sz * .23, .06, .015, 10, 4, rx=90)
    for s in (-1, 1): m.tube(spline([(s * .5, .75, -.15), (s * .65, .85, -.15), (s * .65, .85, .15), (s * .5, .75, .15)], 3), .015, 5)
    carved(m, 'quatre', 0, .55, .28, .4, .34, '#b8b4c0')
    m.use('gloss', '#e8dce4'); m.lathe([(0, 0), (.08, 0), (.13, .08), (.1, .17), (.04, .2), (.02, .24), (0, .25)], -.25, .84, 0, 12, sharp=70)
    m.tube(spline([(-.14, .92, 0), (-.06, .96, 0), (-.03, 1.03, 0)], 3), .018, 5)
    for i in range(3): m.lathe([(0, 0), (.03, 0), (.05, .06), (.045, .06), (0, .01)], .1 + i * .13, .84, .1 - .15 * (i % 2), 10)
    m.use(*GILT); m.lathe([(.16, 0), (.16, .01), (.12, .1), (.04, .15), (.02, .18), (0, .19)], .28, .84, -.1, 14, sharp=70)


def panelled(m, x0, x1, h=1.3, y1=6.6, step=2.0):
    """Dado below and tall moulded panels above."""
    wainscot(m, x0, x1, h, (), 1.3, BLUSH, LILAC)
    n = max(1, round((x1 - x0) / step)); w = (x1 - x0) / n
    for i in range(n):
        x = x0 + w * (i + .5); m.use(*BLUSH2)
        moulding(m, hole(x, h + .35, w - .5, y1 - h - .6, 'tudor', 12), [(0, 0), (0, .02), (.04, .04), (.08, .02), (.1, 0)])
        m.use(*GILT); moulding(m, hole(x, h + .55, w - .9, y1 - h - 1.0, 'tudor', 10), [(0, 0), (.015, .015), (.03, 0)])


def build(B):
    L = B.layout('study'); X, Z, H = L.ROOM['x'], L.ROOM['z'], L.ROOM['h']; A_ = L.ALCOVE; ax, az0 = A_['x'], A_['z0']
    m = B.mesh('main', ao=1.2, rays=10, flat=['deco3', 'deco2', 'matte', 'gloss', 'silk', 'gold', 'velvet']); sh = B.mesh('shell', ao=1.6, rays=8, noshadow=True)
    fl = B.mesh('floor', ao=1.0, noshadow=True, mirror=dict(kind='floor', strength=.16, rough=.3))
    fl.use('rosefloor', (.92, .95, .98))
    for b in ((-X, -Z, X, Z), (-ax, az0, ax, -Z), (1.6, Z, 4.4, 11.2)):
        ch = floor(fl, *b, 0, 1.5); u, v = ch.UV[..., 0].copy(), ch.UV[..., 1].copy()
        ch.UV = np.stack([(u - v) * .7071, (u + v) * .7071], -1)

    for k in (0, 1, 2, 5): phial(B.part(f'b{k}', ao=0, ground=None, noshadow=True), h=.4, kind=k, n=7)
    S = sides(-X, -Z, X, Z)
    alc = hole(0, 0, 9, 7.2, 'ell', 20); dr = hole(-3, 0, 2.2, 3.5, 'tudor', 12)
    wins = [(0.5, 1.5, 2.0, 4.8), (5.4, 1.5, 1.6, 4.6)]
    for k, f in S.items():
        hs = {'n': [alc], 's': [dr], 'e': [hole(*w, 'point') for w in wins]}.get(k, [])
        with on(sh, f): sh.use(*WALLC); wall(sh, f[4] + .8, H, .4, hs, seg=2)
        with on(m, f):
            m.use(*BLUSH); run(m, prof_cornice(.55, .45), -8, 8, H - .55)
            m.use(*GILT); run(m, prof_band(.06, .12), -8, 8, H - .62)

    # ribbed vault
    sh.use('damask', '#c8b0b0'); A = vault(sh, -8, 8, -8, 8, H, 2.6, 16, 2)
    for z in (-8, 8): sh.use(*WALLC); sh.extrude(A, .3, z=z + (.15 if z > 0 else -.15))
    rib = [(-.14, -.22), (.14, -.22), (.2, .05), (-.2, .05)]
    zs = (-7.8, -4, 0, 4, 7.8)
    for z in zs: m.use(*BLUSH); m.sweep(rib, [(x, y, z) for x, y in A], up=(0, 0, 1))
    yat = lambda x: float(np.interp(x, [p[0] for p in A], [p[1] for p in A]))
    for z0, z1 in zip(zs, zs[1:]):
        for s in (-1, 1):
            P = [(-7.8 + 15.6 * t, 0, z0 + (z1 - z0) * (t if s > 0 else 1 - t)) for t in np.linspace(0, 1, 13)]
            m.use(*BLUSH2); m.tube([(x, yat(x) - .05, z) for x, _, z in P], .08, 5, cap=False)
        m.use(*GILT); m.lathe([(0, -.3), (.15, -.2), (.3, -.05), (.3, .05)], 0, H + 2.6, (z0 + z1) / 2, 12)
    m.use(*BLUSH); m.box(0, H + 2.4, 0, .3, .25, 16, bev=.03)
    with m.at(0, H + 2.4, 2.0): lustre(m, 1.3, 3.4, 12, 2, GILT, 26, '#ffd0b0')
    spill(m, 0, 6.5, 2, '#ffd8c0', .5, 9, soft=1)

    # ---------------- west wall of shelves, with a niche for the sideboard in the middle
    with m.at(-8, 0, 0, 90):
        for x in (-6.6, -4.2, 4.2, 6.6):
            with m.at(x, 0, 0): gothic_case(m, 2.4, 6.9, .75, 'books', 6 if abs(x) > 5 else 9)
        for x in (-2.0, 2.0):
            with m.at(x, 0, 0): gothic_case(m, 2.0, 6.9, .75, 'books', 9, drape=False)
        # the niche
        O = hole(0, 0, 1.7, 6.5, 'point', 16)
        m.use(*BLUSH); m.extrude([(-1.0, 0)] + [O[0]] + O[:1:-1] + [O[1], (1.0, 0), (1.0, 6.9), (-1.0, 6.9)], .12, z=.69)
        for s in (-1, 1): m.box(s * .92, 0, .32, .15, 6.9, .64, bev=0)
        m.use(*LILAC); frame(m, O, .1, .05, .75, True, 2)
        with m.at(0, 0, .35): commode(m, 1.6, 1.05, .55, LILAC2, BLUSH, GILT, 0, 2, LILAC)
        carved(m, 'cartouche', 0, .58, .66, .9, .56, LILAC[1])
        gilt(m, 'bot0', 0, 3.0, 1.05, 1.42, .1, z=.02)
        gilt(m, 'bot2', 0, 4.9, .6, .8, .07, z=.02)
        with m.at(-.5, 1.05, .35): urn2(m, .45, '#8a90c0', 2)
        heap(m, .45, 1.05, .35, 4)
        spill(m, 0, 3.0, 1.2, '#ffd8b8', .5, 3.5)
        m.use(*BLUSH); run(m, prof_cornice(.3, .25), -7.8, 7.8, 6.9, .6); m.box(0, 6.9, .35, 15.6, .3, .7, bev=0)
        m.use(*GILT); run(m, prof_band(.05, .05), -7.8, 7.8, 6.86, .75)

    # ---------------- proscenium and alcove
    with on(m, S['n']):
        m.use(*BLUSH); frame(m, alc, .45, .3, open_bottom=True, steps=2)
        m.use(*GILT); frame(m, grow_poly(alc, .45), .07, .22, open_bottom=True); frame(m, grow_poly(alc, .12), .05, .33, open_bottom=True)
        m.use(*PLUM); festoon(m, 0, 7.45, 10.6, 1.5, .85, 5, .16)
        m.use(*GILT); m.box(0, 7.4, .8, 10.8, .16, .3, bev=.03)
        for i in range(6): tassel(m, -5.3 + i * 2.12, 7.1, 1.0, 1.8)
        for s, n in ((-1, 'bot3'), (1, 'bot1')):
            x0, x1 = sorted((s * 5.2, s * 8)); panelled(m, x0, x1, 1.3, 6.8, 3)
            gilt(m, n, s * 6.6, 3.6, 1.3, 1.76, .13, z=.03, rich=True)
            with m.at(s * 6.6, 0, .4):
                commode(m, 1.6, 1.0, .55, LILAC2, ('marble', '#d8ccd0'), GILT, 3, 2, LILAC)
                with m.at(0, 1.0, 0): posy(m, .6, '#d8c8d8', n=20)
                for q in (-1, 1):
                    with m.at(q * .6, 1.0, 0): candlestick(m, .3, GILT)
            spill(m, s * 6.6, 3.2, 1.0, '#ffd0b0', .45, 3.5)
    Q = sides(-ax, az0, ax, -Z)
    for k in 'nwe':
        with on(sh, Q[k]): sh.use('damask', '#8a7488'); wall(sh, Q[k][4] + .8, 7.6, .4)
    sh.use('damask', '#8a7488'); ceiling(sh, -ax, az0, ax, -Z, 7.4)
    m.use(*LILAC); ring_mould(m, prof_cornice(.4, .35), -ax, az0, ax, -Z, 7.0)
    with on(m, Q['n']):
        for i, x in enumerate((-3.3, -1.1, 1.1, 3.3)):
            with m.at(x, 0, 0): gothic_case(m, 2.2, 6.6 if i in (1, 2) else 5.8, .6, 'pots', 4, True, .8, False)
    for k in 'we':
        with on(m, Q[k]):
            for i in range(2):
                with m.at((i - .5) * 2.1 + (-.4 if k == 'e' else .4), 0, 0): gothic_case(m, 2.1, 5.8, .55, 'pots', 2, i == 0, .8, False)
    cx, cz, cr = L.CAULDRON
    with m.at(cx, 0, cz): kettle(m, cr, L.props['brew']['pos'][1])

    cur = B.prop('curtains', ao=0)
    for s, n in ((-1, 'l'), (1, 'r')):
        c = B.sub(cur, n, (s * 4.9, 0, .5), 0); c.use(*PLUM)
        G = heavy_drape(c, -s * 2.35, 7.3, 0, 4.7, 7.3, 12, .14, pool=.12, rows=12, per=4, seed=3 + s)
        c.use('gold', '#c8a050')
        c.grid([[(x, y + dy, z + .015) for x, y, z in G[1]] for dy in (0, .14)], sharp=120)
        c.tube([G[i][-1 if s < 0 else 0] for i in range(len(G))], .03, 4, cap=False)

    # ---------------- east wall
    with on(m, S['e']):
        wainscot(m, -8, 8, 1.3, (), 1.3, BLUSH, LILAC)
        for w in wins:
            window(m, *w, 'point', BLUSH, LILAC, 'decolit', 'glazing', 2, 3, .25, fw=.2)
            m.use(*ROSE)
            for s in (-1, 1): heavy_drape(m, w[0] + s * (w[2] / 2 + .35), 7.0, .3, .9, 6.95, 5, .08, tie=(.68, .35, s), pool=.1, rows=12)
            festoon(m, w[0], 7.2, w[2] + 1.8, .8, .42, 2)
            m.use(*GILT); m.rod((w[0] - w[2] / 2 - .95, 7.2, .4), (w[0] + w[2] / 2 + .95, 7.2, .4), .035, 6)
            spill(m, w[0], 3.5, 1.5, '#ffd8d0', .5, 6, soft=1)
        gilt(m, 'o_fairy', -4.2, 3.5, 1.9, 2.4, .2, z=.03, rich=True); piclamp(m, -4.2, 1.85, .03, k=.6, rng=3.5)
        for x in (-6.8, -1.9, 3.0, 7.2):
            m.use(*BLUSH); pilaster(m, x, H - .55, .5, .16, 0, LILAC)
        with m.at(3.0, 2.8, .16): girandole(m, GILT, 3, .5)
        with m.at(-1.9, 2.8, .16): girandole(m, GILT, 3, .5)
    m.rec('volumes', kind='shaft', pos=(8, 4.2, .5), to=(2.5, -.5, -.8), radius=1.0, radius2=1.6, density=.16, color='#ffd8c8', intensity=.45)
    with m.at(7.0, 0, -4.2, -90): settee(m, 2.8, WINE, GILT)
    with m.at(7.1, 0, 3.0, -90): trolley(m)

    # ---------------- south wall
    with on(m, S['s']):
        m.use(*BLUSH); frame(m, dr, .3, .16, open_bottom=True, steps=2); m.use(*GILT); frame(m, grow_poly(dr, .3), .05, .12, open_bottom=True)
        m.use(*PLUM)
        for s in (-1, 1): heavy_drape(m, -3 + s * 1.75, 5.0, .3, .8, 4.95, 5, .08, tie=(.62, .4, s), pool=.08)
        festoon(m, -3, 5.2, 4.4, .9, .42, 3)
        m.use(*GILT); m.box(-3, 5.15, .4, 4.6, .12, .2, bev=.02)
        carved(m, 'cartouche', -3, 4.05, .02, 1.0, .6, BLUSH[1])
        wainscot(m, -8, 8, 1.3, [(-4.45, -1.55)], 1.3, BLUSH, LILAC)
        gilt(m, 'o_prince', -6.5, 3.0, 1.0, 1.25, .12, z=.02, rich=True); piclamp(m, -6.5, 2.0, .02)
        gilt(m, 'bot2', .6, 3.2, 1.0, 1.36, .1, z=.02)
        for x in (2.6, 4.5, 6.4):
            with m.at(x, 0, .3): vitrine(m, 1.8, 1.6, .5)
        with m.at(3.5, 1.6, .3): urn2(m, .5, '#b08aa8', 0)
        with m.at(5.6, 1.6, .3): posy(m, .5, '#c0b0d0')
        heap(m, 2.3, 1.6, .3, 3); heap(m, 6.8, 1.6, .3, 5)
        gilt(m, 'o_flowers', 4.5, 3.6, 1.5, 1.9, .15, z=.02, rich=True); spill(m, 4.5, 3.4, 1.0, '#ffd8b8', .45, 3.5)
        for x in (2.6, 6.4):
            with m.at(x, 3.0, 0): girandole(m, GILT, 2, .4)
    root = B.prop('door', ao=0, swing=-100)
    for s, nm in ((1, 'l'), (-1, 'r')):
        d = B.sub(root, nm, (-s * 1.1, 0, 0), .4, swing=-100); door_leaf(d, 1.1, 3.5, .1, 'tudor', ('paint', '#a8708e'), GILT, 'panel', s, 2.2)
        with d.at(sc=(s, 1, 1)):
            for f in (1, -1):
                with d.at(.55, 0, 0, 0 if f > 0 else 180):
                    d.use(*GILT)
                    for y0, hh in ((.32, .62), (1.2, 1.0)): moulding(d, rect(0, y0 + hh / 2, .6, hh), [(0, 0), (.015, .015), (.03, 0)], .07)
                    d.decal('rosette', 0, 1.7, .085, .3, .3, tint=(1.3, .8, .3))
    sh.use('damask', '#8a7078')
    for k, f in sides(1.6, 8.4, 4.4, 11).items():
        if k != 'n':
            with on(sh, f): wall(sh, f[4] + .4, 3.8, .3)
    sh.use('damask', '#8a7078'); ceiling(sh, 1.6, 8, 4.4, 11.2, 3.7); m.light(3, 2.8, 9.8, '#ffc8a0', 8, 8)
    with m.at(3, 0, 10.95, 180):
        gilt(m, 'bot1', 0, 2.3, .7, .95, .08)
        with m.at(0, 0, .25): commode(m, 1.2, .9, .4, LILAC2, BLUSH, GILT, 2, 2)

    # ---------------- furniture
    for x, z, a in ((-1.5, 7.2, 180), (-.2, 6.6, 215), (-5.4, 6.2, 140), (5.4, -6.2, -40)):
        with m.at(x, 0, z, a): porter(m)
    with m.at(-4.3, 0, 6.9):
        gueridon(m, .35, .65, GILT, ('marble', '#d8ccd0'))
        with m.at(0, .65, 0): posy(m, .35, '#d0c0d8')
    dx, dz = L.DESK[0], L.DESK[1]
    with m.at(dx, 0, dz, 90): bureau(m)
    with m.at(dx - 1.25, 0, dz, 90): throne(m)
    for x, z in ((7.2, 6.9), (-6.6, 7.3), (-5.3, -7.3), (5.3, -7.3)):
        with m.at(x, 0, z): torchere(m, 1.8, GILT, 5, .45)
    for x, z in ((-6.6, 3.0), (-6.7, -5.2), (-6.5, 1.2)): heap(m, x, 0, z, m.r.randint(4, 7), 1.2)
    m.light(4.5, 3.5, 3, '#ffdcc8', 10, 12, kind='lamp', flicker=0, haze=0)
    m.light(-4.5, 4, -1.5, '#ffd8c0', 12, 11, kind='lamp', flicker=0, haze=0)
    for z in (-4, 3): spill(m, -6, 3.5, z, '#ffd0b8', .35, 5, soft=1)
    vapour(m, 0, 3, 0, '#ffd0e8', .025, 1.0, 40, 5, 6, .02, 'mote')
    remap(m, {'leather': 'matte', 'dressed': 'paint', 'paper': 'matte', 'marble': 'matte', 'gloss': 'matte'})
