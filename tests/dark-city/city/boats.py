"""Rowboat and river ferry."""
import math
from bl import *
import bl
from cars import WHITE, lamp, CHROME, GLASS, DARK, stations
from coaches import Plan, band, cell, wall, roof, plate, rail


def boat(name='boat'):
    """Clinker rowboat. The waterline sits about 0.12 above the origin; boards lie clear of it."""
    m = Model(name)
    L, W = 3.9, 1.45
    zf, zr = L / 2, -L / 2 + .1
    hw = W / 2
    beam = curve([(zr, .46), (-1.1, .66), (-.2, hw), (.8, .66), (1.5, .40), (zf, .02)])
    sheer = curve([(zr, .70), (-.8, .64), (0, .63), (1.0, .68), (zf, .82)])
    keel = curve([(zr, .12), (-1.0, .0), (.8, .0), (1.5, .12), (zf, .5)])
    def sec(z, t):
        """t 0 keel .. 1 gunwale"""
        b, k, s = beam(z), keel(z), sheer(z)
        a = t * PI / 2
        full = mix(2.6, 1.6, sstep(.6, zf, z))
        x = b * (math.sin(a) ** (2 / full)); y = k + (s - k) * (1 - math.cos(a) ** (2 / full * 1.2))
        return x, y
    zs = lin(zr, zf, 22 if hi() else 8)
    OUT, IN, TRIM = ('paint', WHITE), ('wood', 0x7a5c40), ('wood', 0x4a3020)
    n = 6 if hi() else 3
    m.both()
    for i in range(n):  # overlapping strakes
        t0, t1 = i / n, (i + 1) / n
        def pt(z, t, o):
            x, y = sec(z, t); return (x + o, y - o * .3, z)
        lap = .012 if hi() else 0
        rows = [[pt(z, t0, lap), pt(z, (t0 + t1) / 2, lap * .5), pt(z, t1, 0)] if hi() else [pt(z, t0, 0), pt(z, t1, 0)] for z in zs]
        m.mat(*(OUT if i < n - 1 else ('paint2', WHITE)))
        m.skin(rows, out=lambda c: Vector((c.x, c.y - .8, 0)), smooth=50)
    m.mat(*IN)
    m.skin([[(lambda p: (max(0, p[0] - .025), p[1] + .02, z))(sec(z, t)) for t in lin(0, 1, 6 if hi() else 3)] for z in zs], out=lambda c: Vector((-c.x, .9 - c.y, 0)), smooth=60)
    m.both(False)
    tr = [(sec(zr, t)[0], sec(zr, t)[1], zr) for t in lin(0, 1, 6)]
    ring = tr + [(-x, y, z) for x, y, z in reversed(tr[1:])]
    m.mat(*OUT); m.poly(ring, out=away((0, 0, -1))); m.mat(*IN); m.poly([(x * .97, y, z + .03) for x, y, z in ring], out=away((0, 0, 1)))
    # gunwales, keel, stem
    m.mat(*TRIM); m.both()
    g = [(sec(z, 1)[0], sec(z, 1)[1], z) for z in zs]
    m.loft([[(x - .03, y - .03, z), (x + .035, y - .03, z), (x + .035, y + .025, z), (x - .03, y + .025, z)] for x, y, z in g], smooth=30)
    m.both(False)
    m.box((0, sheer(zr), zr), (beam(zr) * 2 + .06, .055, .07))
    m.tube([(0, keel(z) - .01, z) for z in zs] + [(0, sheer(zf) + .04, zf + .03)], .03, 5)

    def width(z, y):
        lo, hi_ = 0.0, 1.0
        for _ in range(18):
            mid = (lo + hi_) / 2
            if sec(z, mid)[1] < y: lo = mid
            else: hi_ = mid
        return sec(z, lo)[0]
    fl = .24
    fz = [z for z in lin(zr + .05, 1.6, 10) if keel(z) < fl - .05]
    m.mat('planks', 0x6a4e36)
    m.skin([[(-width(z, fl) + .01, fl, z), (width(z, fl) - .01, fl, z)] for z in fz], out=away((0, 1, 0)), smooth=0)
    if hi():
        m.mat(*TRIM)
        for i in range(-3, 4): m.box((i * .13, fl + .008, -.2), (.1, .015, 2.6 - abs(i) * .35))
        for z in lin(zr + .3, 1.5, 9):  # frames
            m.both(); m.tube([(lambda p: (max(0, p[0] - .04), p[1] + .03, z))(sec(z, t)) for t in lin(.3, .97, 5)], .018, 4); m.both(False)
    seatY = .40
    m.mat('wood', 0x8a6a48)
    for z, d in ((.1, .26), (-1.1, .3), (1.1, .28)):
        w = width(z, seatY - .08) - .02
        w2 = width(z + d / 2, seatY - .08) - .02; w1 = width(z - d / 2, seatY - .08) - .02
        m.prism([(-w1, z - d / 2), (w1, z - d / 2), (w2, z + d / 2), (-w2, z + d / 2)], seatY - .1, seatY - .06, 'xz', bevel=.008)
    # stern sheets and breasthook
    m.prism([(-.44, zr + .05), (.44, zr + .05), (.56, zr + .45), (-.56, zr + .45)], seatY - .1, seatY - .06, 'xz')
    m.prism([(-.2, zf - .45), (.2, zf - .45), (0, zf - .02)], sheer(zf - .3) - .03, sheer(zf - .3), 'xz')
    if hi():
        m.mat('cloth', 0x8a7a5a)  # coil of rope and a painter
        for i in range(3): m.hoop((.1, fl + .03 + i * .025, -.55), .16 - i * .02, .016, 12, m=4)
        m.tube(spline([(0, sheer(zf), zf - .1), (.1, .5, 1.5), (.2, fl + .03, 1.3)], 4), .012, 4)
        m.mat('steel', 0x6a6a66); m.lathe([(.1, 0), (.13, .24), (.12, .24), (.09, .02)], 12, (-.25, fl, -1.45))
    # lantern on a post at the bow
    lz = zf - .35
    m.mat('iron', 0x222222); m.tube([(0, sheer(lz) - .05, lz), (0, 1.35, lz), (0, 1.42, lz - .1), (0, 1.38, lz - .2)], .015, 5)
    m.cyl((0, 1.12, lz - .2), .07, .03, 10); m.lathe([(.08, 0), (.03, .06), (0, .07)], 10, (0, 1.31, lz - .2))
    if hi():
        for i in range(4): a = i * PI / 2 + .7; m.rod((math.cos(a) * .065, 1.14, lz - .2 + math.sin(a) * .065), (math.cos(a) * .065, 1.32, lz - .2 + math.sin(a) * .065), .006, 3)
    m.mat('lamp', 0xffb060, 'cabin'); m.lathe([(.04, 0), (.055, .08), (.04, .16)], 10, (0, 1.15, lz - .2), smooth=80)

    # oars: the rower faces aft, so the locks sit astern of the thwart
    oz = -.25
    for sd, nm in ((1, 'oarL'), (-1, 'oarR')):
        x, y = sec(oz, 1); piv = (sd * x, y + .07, oz)
        m.mat('brass', 0xa08040); m.cyl((sd * x, y + .02, oz), .015, .05, 6)
        if hi(): m.hoop(piv, .035, .008, 8, 'x', 3, arc=(PI * .5, PI * 1.5 + PI))
        m.part(nm, piv, kind='oar', side=sd, parent='body')
        m.mat('wood', 0x9a7a54)
        m.tube([(piv[0] - sd * .55, piv[1], oz), (piv[0], piv[1], oz), (piv[0] + sd * 1.3, piv[1], oz)], lambda t: .022 if t < .1 else .028 - .008 * t, 8)
        m.loft([[(piv[0] + sd * d, piv[1] + h * a, oz + t * b) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))] for d, h, t in ((1.2, .025, .02), (1.45, .07, .012), (1.9, .075, .008), (1.95, .05, .005))], smooth=40)
        m.mat('cloth', 0x4a3020); m.rod((piv[0] - sd * .08, piv[1], oz), (piv[0] + sd * .08, piv[1], oz), .032, 8)
        m.part('body')
    m.meta.update(seats=[[0, seatY, .1], [0, seatY, -1.1], [0, seatY, 1.1]], seatYaw=[PI, 0, PI], size=[W, .8, L], cabinLight=[0, 1.23, lz - .2], exits=[[1.3, 0, 0]])
    return m


def ferry(name='ferry'):
    """Double-ended river ferry, tiered and strung with lights."""
    m = Model(name)
    L, W = 40.0, 10.0
    hw = W / 2; deck = 1.8
    HULL, UP, WOOD = ('paint', WHITE), ('paint2', WHITE), ('planks', 0x6a5440)
    GLOW = ('lamp', 0xffc880, 'cabin')
    def beam(z):
        u = abs(z) / (L / 2); return hw * max(.02, (1 - u ** 3.2) ** .55)
    def sheer(z): u = abs(z) / (L / 2); return deck + .5 * u ** 3
    zs = stations(-L / 2, L / 2, 28 if hi() else 12)
    prof = [(0, -1.6), (.55, -1.5), (.85, -1.0), (.96, -.2), (.99, .35), (1.0, 1.0), (1.0, 1.0)]
    def ring(z):
        b, s = beam(z), sheer(z); out = []
        for i, (k, y) in enumerate(prof):
            yy = y if i < 5 else (s - .35 if i == 5 else s)
            if i < 4: yy = mix(y, -.1, sstep(.75, 1, abs(z) / 20) * .8)
            out.append((b * k, yy, z))
        return out
    m.both()
    m.skin([ring(z) for z in zs], lambda j, i, c: ('matte', 0x5a1c16) if i < 3 else ('paint2', WHITE) if i == 3 else HULL, out=lambda c: Vector((c.x, c.y - 1, c.z * .05)), smooth=50)
    m.mat('wood', 0x3a2a20); m.tube([(beam(z) + .08, sheer(z) - .15, z) for z in zs], .16, 6)
    m.mat(*UP); m.tube([(beam(z) + .02, sheer(z) + .02, z) for z in zs], .08, 4)
    m.both(False)
    m.mat(*WOOD); m.skin([[(-beam(z), sheer(z), z), (beam(z), sheer(z), z)] for z in zs], out=away((0, 1, 0)), smooth=30)

    def railing(pts, h=1.0, gap=1.6, mat=UP, closed=False):
        m.mat(*mat)
        P = pts + ([pts[0]] if closed else [])
        m.tube([(x, y + h, z) for x, y, z in P], .04, 4, caps=False)
        if hi():
            m.tube([(x, y + h * .5, z) for x, y, z in P], .025, 3, caps=False)
            acc = 0
            for a, b in zip(P, P[1:]):
                d = math.dist(a, b); n = max(1, round(d / gap))
                for i in range(n):
                    q = [mix(a[k], b[k], i / n) for k in range(3)]; m.rod(q, (q[0], q[1] + h, q[2]), .03, 3, caps=False)

    def loop(plan, y, o=0, step=3):
        ts = plan.samples(step=step)
        return [plan.P(t, y, o, 1) for t in ts] + [plan.P(t, y, o, -1) for t in reversed(ts[1:-1])]

    def saloon(plan, y0, h, bay=1.6, lit=True):
        for sd in (1, -1):
            wall(m, plan, sd, 0, plan.len, y0, y0 + .9, UP)
            wall(m, plan, sd, 0, plan.len, y0 + h - .45, y0 + h, UP)
            n = max(2, round(plan.len / bay))
            cuts = [0]
            for c0, c1 in ((0, plan.a), (plan.a, plan.side0), (plan.side0, plan.side1), (plan.side1, plan.side1 + plan.d), (plan.side1 + plan.d, plan.len)):
                k = max(1, round((c1 - c0) / bay)) if c1 - c0 > .3 else 0
                cuts += [mix(c0, c1, i / k) for i in range(1, k + 1)]
            for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
                g = ('lamp', (0xffc880, 0xffb868, 0xf0c890, 0x6a5030)[(i * 7 + sd) % 4 if i % 5 else 3], 'cabin')
                cell(m, plan, sd, a, b, y0 + .9, y0 + h - .45, UP, (.16, .06), .25, g, k=2)
        # overhanging deck above
        roof(m, plan, y0 + h, [(-.7, -.12), (-.7, .06), (plan.hw, .1)], UP, step=4)
        ts = plan.samples(step=4); rg = [(t, 1) for t in ts] + [(t, -1) for t in reversed(ts[1:-1])]
        m.mat('paint2', 0x909090); m.skin([[plan.P(t, y0 + h - .12, .7, s) for t, s in rg], [plan.P(t, y0 + h - .12, 0, s) for t, s in rg]], close=True, out=away((0, -1, 0)), smooth=0)

    def bulbs(pts, gap=1.0, r=.07, ch='chase', col=0xffd8a0):
        m.mat('lamp', col, ch)
        if not hi(): gap *= 3; r *= 1.8
        for a, b in zip(pts, pts[1:]):
            n = max(1, round(math.dist(a, b) / gap))
            for i in range(n):
                q = [mix(a[k], b[k], i / n) for k in range(3)]
                m.lathe([(0, -r), (r, 0), (0, r)], 4 if not hi() else 8, q) if hi() else m.box(q, (r, r, r))

    # main deck saloon, promenade saloon, wheelhouses
    A = Plan(4.0, 15.5, -15.5, 3.0, 3.0); saloon(A, deck, 2.7)
    y2 = deck + 2.8
    railing(loop(A, y2, .6), closed=True)
    bulbs(loop(A, y2 - .05, .74) + [loop(A, y2 - .05, .74)[0]], 1.1)
    Bp = Plan(3.1, 10.5, -10.5, 2.2, 2.2); saloon(Bp, y2, 2.5, 1.5)
    y3 = y2 + 2.6
    railing(loop(Bp, y3, .6), .9, closed=True)
    bulbs(loop(Bp, y3 - .05, .74) + [loop(Bp, y3 - .05, .74)[0]], 1.1)
    for sg in (1, -1):
        zc = sg * 7.5
        C = Plan(1.6, zc + 1.6, zc - 1.6, .8, .8); saloon(C, y3, 2.3, 1.0)
        lamp(m, (0, y3 + 2.7, zc + sg * 1.0), .25, 'z' if sg > 0 else '-z', depth=.4, shell=('iron', 0x222222))
        # end rails
        ez = [z for z in zs if z * sg > 15.8]
        railing([(beam(z) - .15, sheer(z), z) for z in ez]); railing([(-beam(z) + .15, sheer(z), z) for z in ez])
        # mast
        m.mat(*UP); m.cyl((0, y3 + 2.3, zc - sg * .5), .1, 4.0, 8, r2=.05)
        m.rod((-.9, y3 + 5.2, zc - sg * .5), (.9, y3 + 5.2, zc - sg * .5), .04)
        m.mat('lamp', 0xfff0d0, ''); m.ball((0, y3 + 6.4, zc - sg * .5), .16, 8)
        # festoon from masthead to the end of the promenade
        a, b = Vector((0, y3 + 6.2, zc - sg * .5)), Vector((0, y2 + 1.0, sg * 16.1))
        pts = [tuple(a.lerp(b, t) - Vector((0, math.sin(t * PI) * .8, 0))) for t in lin(0, 1, 12)]
        m.mat('dark', 0x111111); m.tube(pts, .02, 3, caps=False); bulbs(pts, .9)
        # benches on the open deck
        if hi():
            m.mat('wood', 0x6a4a30)
            for x in (-2, 0, 2): m.box((x, y2 + .45, sg * 13), (1.5, .08, .45)); m.box((x, y2 + .75, sg * 12.8), (1.5, .4, .06))
            m.mat('iron', 0x222222)
            for x in (-2.5, 2.5): m.cyl((x, sheer(17.5), sg * 17.5), .18, .5, 8)
    # funnel
    m.push(T(0, y3, 0, s=(1, 1, 1.35)))
    m.mat('paint', 0xffffff); m.lathe([(1.25, 0), (1.1, 4.2)], 18)
    m.mat('enamel', 0xa02a20); m.lathe([(1.15, 2.6), (1.13, 3.4)], 18)
    m.mat('dark', 0x111111); m.lathe([(1.13, 3.6), (1.16, 4.3), (1.0, 4.3), (1.0, 3.8)], 18)
    m.pop()
    a, b = Vector((0, y3 + 6.2, 7)), Vector((0, y3 + 6.2, -7))
    pts = [tuple(a.lerp(b, t) - Vector((0, math.sin(t * PI) * 1.0, 0))) for t in lin(0, 1, 14)]
    m.mat('dark', 0x111111); m.tube(pts, .02, 3, caps=False); bulbs(pts, .9)
    # lifeboats, ventilators, rings, side lights
    m.both()
    for z in (-3.5, 3.5):
        m.mat(*UP); m.loft([[(2.6 + math.cos(a) * w, y3 + .9 - math.sin(a) * d, z + dz) for a in lin(0, PI, 6)] for dz, w, d in ((-2.2, .05, .2), (-1.4, .6, .6), (0, .75, .7), (1.4, .6, .6), (2.2, .05, .2))], smooth=60)
        m.mat('iron', 0x2a2a2a)
        for dz in (-1.6, 1.6): m.tube([(1.9, y3, z + dz), (1.9, y3 + 1.6, z + dz), (2.6, y3 + 1.9, z + dz), (2.6, y3 + .9, z + dz)], .05, 4)
    m.mat(*UP)
    for z in (-3, 3):
        m.tube([(1.0, y3, z), (1.0, y3 + 1.2, z), (1.0, y3 + 1.5, z + .3 * (1 if z > 0 else -1))], lambda t: .2 + .15 * t, 8)
    if hi():
        m.mat('enamel', 0xd8d0c0)
        for z in (-12, -6, 0, 6, 12): m.hoop((4.68, y2 + .55, z), .32, .08, 12, 'x', 5)
        m.mat('rubber', 0x151515)
        for z in (-12, -4, 4, 12): m.hoop((beam(z) + .25, 1.2, z), .4, .14, 10, 'x', 5)
    m.both(False)
    m.mat('lamp', 0xff2010, ''); m.ball((1.7, y3 + 1.5, 7.5), .15, 8); m.mat('lamp', 0x20ff60, ''); m.ball((-1.7, y3 + 1.5, 7.5), .15, 8)
    for sd in (1, -1):
        m.mat(*HULL); m.box((sd * 4.72, y2 - .02, 0), (.06, .7, 7))
        m.label('FERRY', (sd * 4.76, y2 - .02, 0), 6, .5, sd * PI / 2, color=0xf0e0b0, glow=.8, font='slab')
    m.meta.update(seats=[[0, y2 + .55, 13], [2, y2 + .55, 13], [-2, y2 + .55, 13], [0, y2 + .55, -13]], seatYaw=[0, 0, 0, PI], size=[W, 10, L], heads=[[0, y3 + 2.7, 8.5]],
                  cabinLight=[0, 6, 0], smoke=[0, y3 + 4.4, 0], deck=deck)
    return m
