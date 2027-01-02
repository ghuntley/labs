"""pot-vault: the round tower of potion shelves."""
from finery import *
from croft import arch_stones

WOOD = ('hewn', '#7e5a36'); WOOD2 = ('hewn', '#94703f'); BACK = ('staves', '#5a422c')
STONEC = '#8e7c60'; WALL = ('keepwall', '#8a7a60')
HUES = ['#e030b8', '#38c860', '#3070f0', '#f0b020', '#a048f0', '#28c0d0', '#f070b0', '#88d028', '#f08030']


def build(B):
    L = B.layout('vault'); T = L.TOWER; R, H, base, row, rows, bays, dep = T['r'], T['h'], T['base'], T['row'], T['rows'], T['bays'], T['depth']
    CR = R - dep - .18
    ang = lambda u: pi - u / CR
    P = lambda a, y, r: (sin(a) * r, y, cos(a) * r)
    face_in = lambda a: math.degrees(a) + 180
    m = B.mesh('main', ao=1.0, rays=8, flat=['dressed', 'deco3', 'keepwall']); sh = B.mesh('shell', ao=1.5, rays=8, noshadow=True)
    hi = B.mesh('upper', ao=0, ground=None, noshadow=True, noocc=True)
    r = random.Random(7)
    top = base + rows * row; gap = .3; g = math.degrees(gap); WR = R - dep + .08  # face of the plinth
    circ = 2 * pi * CR; bw = circ / bays
    pu, prow = L.PRIZE['u'], L.PRIZE['row']; py = base + prow * row

    # ---------------- floor
    sh.use('vaultfloor', '#86745a'); n, K = 48, 8; FR = WR + .3
    G = [[(FR * (i / K) * cos(j / n * 2 * pi), 0, FR * (i / K) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(K + 1)]
    UV = [[(.5 + .498 * (i / K) * cos(j / n * 2 * pi), .5 + .498 * (i / K) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(K + 1)]
    sh.grid(G, UV, [[(1 - .35 * max(0, i / K - .6) / .4,) * 3] * (n + 1) for i in range(K + 1)], vn=np.broadcast_to([0, 1., 0], (K + 1, n + 1, 3)))

    def drum(mm, r_, y0, y1, a0=0, a1=360, n=48, cols=None, seg=2):
        prof = [(r_, y1 - (y1 - y0) * i / seg) for i in range(seg + 1)]
        return mm.lathe(prof, n=n, a0=a0, a1=a1, cols=cols)

    # ---------------- plinth of laid stone
    sh.use('dressed', '#4a443a'); drum(sh, WR + .06, 0, base, g, 360 - g)
    m.use('dressed', STONEC)
    nb = 24; arc = 2 * pi * WR / nb
    for i in range(nb):
        a = (i + .5) * 2 * pi / nb
        if abs(atan2(sin(a), cos(a))) < gap + .05: continue
        with m.at(*P(a, 0, WR + .06), face_in(a)): laid(m, -arc / 2 - .01, arc / 2 + .01, 0, base - .22, .36, (.4, .8), .09)
    m.use('dressed', '#94886f')
    m.lathe([(WR + .1, base - .3), (WR - .1, base - .26), (WR - .16, base - .2), (WR - .16, base - .1), (R, base - .1)], n=64, a0=g, a1=360 - g, cols=[.6, .8, 1, 1.1, 1])

    # ---------------- back of the shelving and the crown
    sh.use(*BACK); drum(sh, R + .05, base - .1, top + .3, 0, 360, 48, [.8, 1, .9, .8], 3)
    sh.use(*WALL); drum(sh, WR, top, H - 3.2, cols=[.9, 1, .8])
    dome_ = [(2.0, H), (2.6, H - .15), (3.4, H - .6), (4.2, H - 1.3), (4.9, H - 2.2), (WR, H - 3.2)]
    sh.lathe(dome_, n=40, cols=[1.2, 1.1, 1, .95, .9, .85], sharp=70)
    sh.use('dressed', '#8a8070'); sh.lathe([(2.0, H + 1.5), (2.0, H)], n=32)
    hi.use('lamp', '#fff0d8'); hi.lathe([(0, H + 1.4), (2.1, H + 1.4)], n=24)
    hi.use(*IRON)
    for i in range(12): a = i * pi / 6; hi.rod(P(a, H + .3, .3), P(a, H + .3, 2.0), .035, 4, cap=False)
    for rr in (.35, 1.1, 1.95): hi.torus(0, H + .3, 0, rr, .05, 24, 4)
    hi.use('dressed', '#8e8472')
    for i in range(16):
        a = i * pi / 8; hi.sweep([(-.12, -.14), (.12, -.14), (.16, .05), (-.16, .05)], [P(a, y - .02, rr) for rr, y in dome_], up=(0, -1, 0))
    hi.lathe([(2.3, H - .2), (2.1, H - .3), (1.95, H - .15), (2.0, H + .1)], n=32)
    for i in range(8):
        a = (i + .5) * pi / 4
        with hi.at(*P(a, top + .9, WR - .02), face_in(a)):
            O = hole(0, 0, 1.0, 1.9, 'point', 10)
            pane(hi, O, .03, 'quarrylit', 'decolit', (.55, .5, .42))
            hi.use('dressed', '#948a78'); frame(hi, O, .18, .16, steps=2); hi.box(0, -.3, .1, 1.5, .14, .3, bev=.02); hi.box(0, 0, .06, .06, 1.8, .06, bev=0)

    # ---------------- joinery
    def shelf(mm, y, u0, u1, near=True):
        a0, a1 = math.degrees(ang(u1)), math.degrees(ang(u0)); n = max(1, int((u1 - u0) / (.6 if near else 1.0)))
        f = R - dep
        if near: prof = [(R + .05, y - .09), (f + .06, y - .09), (f + .05, y - .14), (f, y - .14), (f - .015, y - .12), (f - .015, y - .015), (f, y), (R + .05, y)]
        else: prof = [(R + .05, y - .12), (f, y - .12), (f, y), (R + .05, y)]
        cols = [.5, .55, .7, .85, 1.05, 1.1, 1.15, .8] if near else [.5, .8, 1.05, .8]
        mm.use(WOOD2[0], mulc(WOOD2[1], r.uniform(.9, 1.08))); mm.lathe(prof, n=n, a0=a0, a1=a1, sharp=35, cols=cols)

    def free(i, u):
        if any(q[0] == i and q[1] - .05 < u < q[2] + .05 for q in L.GAPS): return False
        if abs(u) > circ / 2 - 2.2 and base + i * row < 4.3: return False
        return True

    door_row = next(i for i in range(rows) if base + i * row >= 4.3)
    # uprights, with a moulded face and brackets under each shelf
    for j in range(bays):
        u = (j + 1) * bw - circ / 2; a = ang(u); y0 = base - .1 if abs(u) < circ / 2 - 2.2 else base + door_row * row - .1
        near = abs(u) < L.SPAN + 1.5
        spans = [(y0, py - .05), (py + row - .1, top)] if abs(u - pu) < .9 else [(y0, top)]
        with m.at(*P(a, 0, R - dep / 2), face_in(a)):
            for s0, s1 in spans:
                m.use(*WOOD); m.box(0, s0, -.04, .14, s1 - s0, dep - .02, bev=0, skip='z', grain=1)
                m.use(*WOOD2); m.box(0, s0, dep / 2 - .02, .2, s1 - s0, .1, bev=.025 if near else 0, skip='z', grain=1)
                if near: m.box(0, s0, dep / 2 + .04, .07, s1 - s0, .03, bev=0, skip='z', grain=1)
            if near:
                m.use(*WOOD)
                for i in range(1, rows):
                    y = base + i * row
                    if any(s0 < y - .3 and y < s1 for s0, s1 in spans):
                        for s in (-1, 1):
                            if free(i, u + s * .3): m.extrude([(s * .07, y - .09), (s * .3, y - .09), (s * .07, y - .34)], .06, z=dep / 2 - .14)
                m.use(*BRASS)
                for i in range(0, rows, 3):
                    y = base + i * row + .4
                    if any(s0 < y < s1 for s0, s1 in spans): m.box(0, y, dep / 2 + .06, .1, .14, .01, bev=0)

    # cornice over the shelving
    m.use(*WOOD2); m.lathe([(R + .1, top - .1), (R - dep - .05, top - .1), (R - dep - .08, top), (R - dep - .2, top + .12), (R - dep - .25, top + .3), (R - dep - .3, top + .34), (R - dep - .3, top + .45), (R, top + .45)], n=64, cols=[.5, .6, .8, .9, 1, 1.1, 1.1, 1])
    for j in range(bays * 2):
        a = j * pi / bays
        with m.at(*P(a, top - .1, R - dep), face_in(a)): m.extrude([(0, 0), (.2, 0), (.2, -.06), (.05, -.3), (0, -.3)], .1, ry=-90)

    # ---------------- bottles
    kinds = 8
    for k in range(kinds):
        b = B.part(f'b{k}', ao=0, ground=None, noshadow=True); phial(b, h=.5, kind=k, n=9)
        b = B.part(f'c{k}', ao=0, ground=None, noshadow=True); phial(b, h=.5, kind=k, n=6, lo=True)
    for k in (1, 3, 7):
        b = B.part(f'l{k}', ao=0, ground=None, noshadow=True); phial(b, h=.5, kind=k, n=10, label=k)
    hue = {c: lin(c) for c in HUES}

    def stock(i, u, near, rr):
        a = ang(u); x, _, z = P(a, 0, rr); y = base + i * row
        k = r.randrange(kinds); c = r.choice(HUES) if r.random() < .6 else theme
        gl = r.choice((.3, .4, .5, .65, .85, 1.15)) if near else r.choice((.6, .75, .9, 1.1, 1.3))
        mx = max(hue[c]); col = [round(v / mx * gl, 3) for v in hue[c]]
        s = round(r.uniform(.8, 1.4) * (.85 if k in (3, 7) else 1), 2)
        name = (f'l{k}' if k in (1, 3, 7) and r.random() < .5 else f'b{k}') if near else f'c{k}'
        m.put(name, x, y, z, round(face_in(a) + r.uniform(-25, 25)), s, c=col, tint=['phial'])
        return max(p[0] for p in PHIALS[k][0]) * .5 * s

    busy = [(q[0], q[1], .75) for q in L.JARS] + [(q[0], q[1], 1.0) for q in L.STOPS] + [(prow, pu - .3, 1.5)]
    for i in range(rows):
        y = base + i * row
        # runs of shelf between the gaps
        cuts = sorted([(q[1], q[2]) for q in L.GAPS if q[0] == i] + ([(-circ, -circ / 2 + 2.2), (circ / 2 - 2.2, circ)] if i < door_row else []))
        a_ = -circ / 2; runs_ = []
        for c0, c1 in cuts + [(circ / 2, circ)]:
            if min(c0, circ / 2) - a_ > .2: runs_.append((a_, min(c0, circ / 2)))
            a_ = max(a_, c1)
        for u0, u1 in runs_:
            lim = L.SPAN + 1.5
            for s0, s1, near in ((u0, min(u1, -lim), False), (max(u0, -lim), min(u1, lim), True), (max(u0, lim), u1, False)):
                if s1 - s0 > .05: shelf(m, y, s0, s1, near)
            u = u0 + .2; theme = r.choice(HUES)
            while u < u1 - .2:
                if r.random() < .12: theme = r.choice(HUES)
                climb = abs(u) < lim
                edge = abs(((u / bw) % 1 + 1) % 1 - .5) * bw
                if edge < .22: u += .25; continue
                if any(q[0] == i and abs(q[1] - u) < q[2] for q in busy):
                    # keep the back of the shelf stocked behind the places Puss stops
                    if not (i == prow and abs(u - pu) < .75) and r.random() < .6: stock(i, u, True, R - .12)
                    u += r.uniform(.3, .45); continue
                if climb:
                    w = stock(i, u, True, R - r.uniform(.16, .3))
                    if r.random() < .3: stock(i, u + .15, True, R - .1)
                    u += w + r.uniform(.14, .4)
                elif i < 6:
                    w = stock(i, u, False, R - r.uniform(.2, .4)); u += w + r.uniform(.16, .4)
                else:
                    w = min(2.6, u1 - .15 - u)
                    if w > .8:
                        a = ang(u + w / 2); f = w / 3.2; o = r.uniform(0, 1 - f)
                        with hi.at(*P(a, y, R - .3), face_in(a)):
                            hi.use('deco3lit', r.uniform(.55, .8)); face(hi, [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, .66, 0), (-w / 2, .66, 0)], sub_uv(r.choice(('far0', 'far1')), o, 0, f, 1))
                    u += w + .1
    # sawn ends at each gap, marked in ochre
    for i, u0, u1 in L.GAPS:
        y = base + i * row
        for u, s in ((u0, 1), (u1, -1)):
            a = ang(u)
            with m.at(*P(a, y, R - dep / 2), face_in(a)):
                m.use(*WOOD); m.box(-s * .04, -.4, 0, .08, .4, dep, bev=0)
                m.use('hewn', '#a08058')
                for q in range(3): m.box(s * .06, -.08, -.2 + q * .2, r.uniform(.08, .2), .05, .08, bev=0, ry=r.uniform(-10, 10))
                m.use('paint', '#b08a30'); m.box(-s * .04, -.14, dep / 2 + .02, .1, .14, .01, bev=0)

    # ---------------- the prize case
    a = ang(pu)
    with m.at(*P(a, py, CR + .2), face_in(a)):
        m.use('veneer', '#4a2c1c')
        for s in (-1, 1):
            m.box(s * .6, 0, -.32, .07, .8, .68, bev=.012)
            m.use(*GILT); turned(m, s * .6, 0, .03, .8, .03, 8, 2); m.use('veneer', '#4a2c1c')
        m.box(0, .79, -.32, 1.3, .05, .72, bev=.012); m.box(0, 0, -.66, 1.2, .8, .04, bev=0)
        m.use(*GILT); m.box(0, .8, .05, 1.32, .03, .03, bev=0); m.box(0, 0, .03, 1.25, .025, .04, bev=0)
        m.use('velvet', '#141830'); heavy_drape(m, 0, .79, -.6, 1.14, .79, 9, .025, rows=3, per=3)
        m.use('velvet', '#3a2448'); m.cushion(0, 0, -.25, .36, .05, .36, .3, 3)
        m.use(*GILT)
        for sx in (-1, 1):
            for sz in (-1, 1): m.ball(sx * .17, .03, -.25 + sz * .17, .018, 6)
    m.light(*P(a, py + .5, CR - .5), '#4088ff', 2.5, 4.5, kind='magic', haze=.2, tag='prize')
    halo(m, *P(a, py + .3, CR + .5), '#3070ff', .7, .25); spill(m, *P(a, py + .4, CR - .4), '#3070ff', .5, 3.5)

    # ---------------- doorway
    D = hole(0, 0, 3, 3.7, 'seg', 12)
    with m.at(0, 0, 5.15, 180):
        m.use(*WALL); wall(m, 4.6, 4.6, 1.6, [D])
        arch_stones(m, 0, 3.1, 1.5, .45, .3, 9, 3.1, ('dressed', '#8e826c'), z=.05, kind='seg')
        m.use(*WOOD2); m.box(0, base + door_row * row - .45, -.3, 4.8, .35, .9, bev=.03)
    with m.at(0, 0, 6.75, 0):
        arch_stones(m, 0, 3.1, 1.5, .3, .2, 9, 3.1, ('dressed', '#8e826c'), z=.02, kind='seg')
    root = B.prop('door', ao=0, swing=-100)
    for s, nm in ((1, 'l'), (-1, 'r')):
        d = B.sub(root, nm, (-s * 1.5, 0, 0), .5, swing=-100)
        with d.at(sc=(s, 1, 1)):
            O = hole(1.5, 0, 3, 3.7, 'seg', 16); yat = arch_top([(px - 1.5, q) for px, q in O])
            d.use('hewn', '#2a1c12'); d.extrude([(0, 0), (1.5, 0)] + [(px, py_) for px, py_ in O if px <= 1.5 + 1e-4 and py_ > .01], .08)
            for i in range(6):
                x0, x1 = i * .25 + .008, (i + 1) * .25 - .008
                d.use('hewn', mulc('#7a5632', r.uniform(.8, 1.15))); d.extrude([(x0, .01), (x1, .01), (x1, yat(x1 - 1.5) - .01), (x0, yat(max(-1.49, x0 - 1.5)) - .01)], .14, bev=.015, grain=1)
            for f in (1, -1):
                z = f * .08; d.use('metal', '#3a3634')
                for yy in (.6, 1.7, 2.8):
                    d.extrude([(0, yy - .09), (1.0, yy - .06), (1.15, yy - .14), (1.3, yy), (1.15, yy + .14), (1.0, yy + .06), (0, yy + .09)], .025, z=z)
                    for i in range(5): bolt(d, .15 + i * .25, yy, z + f * .012, .03, (0, 0, f))
                    scrollwork(d, .55, yy + .2, z, .13, .02, 1, 1.1, -pi / 2); scrollwork(d, .55, yy - .2, z, .13, .02, 1, -1.1, pi / 2)
                d.cyl(1.25, 1.25, z, .1, .02, 10, rx=90 * f, bev=0); d.torus(1.25, 1.12, z + f * .04, .13, .022, 14, 5, rx=90)
    gt = B.prop('gate', ao=.3, ground=None); gt.use('metal', '#4a4440')
    for i in range(11):
        x = -1.5 + i * .3; gt.box(x, .25, 0, .07, 3.5, .07, bev=0); gt.lathe([(0, 0), (.06, .26)], x, 0, 0, 4, smooth=False)
    for j in range(7):
        gt.box(0, .45 + j * .5, 0, 3.1, .09, .11, bev=0)
        for i in range(0, 11, 1 if j < 4 else 2): bolt(gt, -1.5 + i * .3, .495 + j * .5, .056, .03); bolt(gt, -1.5 + i * .3, .495 + j * .5, -.056, .03, (0, 0, -1))

    # ---------------- corridor out to the works
    C = sides(-1.8, 6.7, 1.8, 20)
    sh.use('setts', '#847c70'); floor(sh, -1.9, 5, 1.9, 20.5, -.006)
    for k in 'we':
        with on(sh, C[k]): sh.use(*WALL); wall(sh, 14, 3.2, .4)
    sh.use('keepwall', '#7a7062'); A = vault(sh, -1.8, 1.8, 6.7, 20.2, 3.0, 1.2, 10, 2)
    m.use('dressed', '#8a7e6c')
    for z in (8.2, 11.8, 15.4, 19):
        m.sweep([(-.2, -.18), (.2, -.18), (.22, .05), (-.22, .05)], [(x, y, z) for x, y in A], up=(0, 0, 1))
        for s in (-1, 1):
            for q in range(6): m.box(s * 1.74, q * .5, z, .2 + .04 * (q % 2), .48, .42 + .08 * (q % 2), bev=.03)
    for z, s in ((10, 1), (13.6, -1), (17.2, 1)):
        with m.at(s * 1.8, 2.0, z, -90 * s):
            m.use(*IRON); m.box(0, -.2, .02, .12, .4, .04, bev=0); m.tube(spline([(0, 0, .03), (0, .05, .25), (0, .2, .35)], 3), .02, 5)
            with m.at(0, -.25, .35): lantern(m, 1.0, '#ffb860')
            halo(m, 0, -.05, .4, '#ffb060', 1.0, .35); m.light(0, 0, .8, '#ffb060', 7, 9, kind='lantern')
    # daylight and a glimpse of the works beyond
    sh.use('lamp', '#c8b898'); sh.box(0, 0, 20.3, 4.4, 4.6, .1, bev=0)
    hi.use('hewn', '#3a3028')
    for x, w_, h_ in ((-1.3, .5, 4.4), (.9, .35, 4.4), (1.6, .6, 2.2)): hi.box(x, 0, 20.2, w_, h_, .1, bev=0)
    hi.box(0, 2.6, 20.2, 4, .3, .1, bev=0); hi.beam((-1.3, 2.6, 20.2), (.9, 4.2, 20.2), .2, .1, bev=0)
    for i, c in enumerate(('#40c080', '#c050c0', '#4080e0')): halo(m, -1 + i, 1.2 + .5 * (i % 2), 19.8, c, 1.2, .3)
    m.light(0, 2.5, 18.5, '#ffe8c8', 12, 14, kind='window')
    put(m, 'keg_s', 1.35, 0, 14.3, 20); put(m, 'crate_c', -1.35, 0, 16.5, 10); put(m, 'bottles', -1.35, .7, 16.5, 80)

    # ---------------- odds and ends against the plinth, clear of where anyone walks
    for deg, what in ((62, 'a'), (-118, 'b'), (128, 'c'), (-48, 'd')):
        a = radians(deg)
        with m.at(*P(a, 0, WR - .45), face_in(a)):
            if what == 'a': put(m, 'keg', -.3, 0, 0, 10, .9); put(m, 'bottles', .55, 0, .05, 8); put(m, 'crock1', .5, .3, .05, 0, .7)
            elif what == 'b': put(m, 'crate_c', 0, 0, 0, 12); put(m, 'bottles', 0, .7, 0, -6, .9); put(m, 'sack', .75, 0, 0, 40, .8)
            elif what == 'c': put(m, 'steps', 0, 0, .1, 0, 1.1); put(m, 'basket', .7, 0, .1, 30)
            else: put(m, 'crock2', 0, 0, 0, 0, 1.2); put(m, 'crock0', .55, 0, .1, 50); put(m, 'pail', -.6, 0, .1, 0, .9)

    # ---------------- light
    m.rec('volumes', kind='shaft', pos=(1.2, H, .8), to=(-.4, -1, -.3), radius=1.8, radius2=3.0, density=.4, intensity=1.1, tag='sun')
    m.light(.6, 14, .4, '#ffe6c0', 90, 30, kind='window', haze=.4, tag='fill', target=(-.3, 0, -.2), angle=.42, penumbra=.9)
    m.light(0, 3.2, 1, '#ffd8a8', 8, 11, kind='lamp', flicker=0, haze=0)
    halo(m, 0, H - .5, 0, '#fff0d0', 4, .5)
    spill(m, 0, 1.0, 0, '#ffd8a0', .5, 6, soft=1)
    spill(m, 0, H - 2, 0, '#ffe8c8', .7, 9, soft=1)
    vapour(m, 0, 6, 0, '#ffe8c8', .03, 1.4, 70, 12, 2.6, .02, 'mote')
    # coloured spill from the shelves
    for i in range(14):
        a = i * 2.4; y = base + 1 + (i * 3.7) % 14
        spill(m, *P(a, y, CR - .4), HUES[i % len(HUES)], .35, 3.2)
    for i in range(5): m.stain('stain' if i % 2 else 'cracks', r.uniform(-3, 3), 0, r.uniform(-3, 3), r.uniform(1.2, 2.2), opacity=.35)
    remap(m, {'veneer': 'hewn', 'paint': 'dressed'})
