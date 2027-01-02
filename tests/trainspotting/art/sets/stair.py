"""The close: one narrow straight flight between gloss-painted walls, scrawled over, worn treads and a rail each side.
Geometry of the flight is mirrored in js/acts/fall/overdose.js."""
from _south_fall import *

HW, N_, RISE, RUN, Z0 = .72, 18, .175, .29, 3.0   # half width, steps, rise, going, foot of the flight
TOP = N_ * RISE; Z1 = Z0 - N_ * RUN
WALL = ('s_closewall', (.7, .78, .72))
LOW = ('s_closewall', (.45, .5, .45))
TREAD = ('s_steps', 1.4)


def tread(s, x0, x1, z, y, run, rise, r):
    """One granolithic step, its nosing rounded and the middle worn hollow."""
    M(s, TREAD); s.tint = s.tint * r.uniform(.88, 1.08); t0 = s.tint.copy()
    nx = 8; X = np.linspace(x0, x1, nx + 1); mid = (x0 + x1) / 2
    wear = np.exp(-((X - mid) / ((x1 - x0) * .3)) ** 2)
    # profile from the back of the tread over the nosing and down the riser
    prof = [(-run - .01, 0), (-run * .6, 0), (-run * .25, 0), (-.03, 0), (-.008, -.006), (.004, -.02), (.004, -.04), (-.012, -.055), (-.012, -rise - .01)]
    k = TILE['s_steps']; G, C_, U = [], [], []; L = 0; o = r.random()
    for j, (dz, dy) in enumerate(prof):
        if j: L += math.hypot(dz - prof[j - 1][0], dy - prof[j - 1][1])
        dip = wear * (.018 if j in (1, 2, 3) else .01 if j < 6 else 0.)
        G.append(np.stack([X, y + dy - dip, z + dz - (wear * (.008 if 3 <= j <= 6 else 0.))], 1))
        edge = np.minimum(X - x0, x1 - X); g = (.6 + .4 * sstep(0, .3, edge)) * (1 + .15 * wear) * (.7 if j > 6 else 1) * (.8 if j == 0 else 1)
        C_.append(t0 * g[:, None]); U.append(np.stack([X / k + o, np.full_like(X, L / k + o)], 1))
    s.sheet(np.array(G), (0, 1, 1), np.array(U), np.array(C_))


def flight(s, x0, x1, z0, n, y0, seed=0):
    r = random.Random(seed)
    for i in range(n): tread(s, x0, x1, z0 - i * RUN, y0 + (i + 1) * RISE, RUN, RISE, r)


def slopewall(s, x, za, zb, ya, yb, h0, h1, mat, out, off=0., sub=.45):
    """A band of wall on the plane x, following a slope from (za, ya) to (zb, yb)."""
    M(s, mat); k = TILE.get(mat[0], 1) or 1; n = max(1, round(abs(zb - za) / sub)); m_ = max(1, round((h1 - h0) / sub))
    T, Hh = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(h0, h1, m_ + 1))
    Z = za + (zb - za) * T; Y = ya + (yb - ya) * T + Hh
    G = np.stack([np.full_like(Z, x + out * off), Y, Z], -1)
    s.sheet(G, (out, 0, 0), np.stack([Z / k * -out, Y / k], -1))


def build():
    zb, zt = Z0 + 3.4, Z1 - 2.2          # street end and the back of the half landing
    z3 = zt - 12 * RUN; top2 = TOP + 12 * RISE
    s = interior('stair', (-1.6, z3 - 1.5, 1.6, zb), top2 + 2.8, None, 1.0, 91, sub=.45)
    s.nodress = True
    r = random.Random(3)
    H = 2.7
    # floors
    flight(s, -HW, HW, Z0, N_, 0, 1); s.floor(-HW, Z0, HW, Z1, 0, TOP)
    M(s, TREAD); F(s, -HW, Z0, HW, zb, 0, sub=.4); F(s, -HW, zt, HW, Z1, TOP, sub=.4); s.floor(-HW, zt, HW, Z1, TOP)
    flight(s, -HW, HW, zt, 12, TOP, 2); s.floor(-HW, zt, HW, z3, TOP, top2)
    M(s, TREAD); F(s, -HW, z3 - 1.5, HW, z3, top2, sub=.5)

    # walls in two tones, the darker dado following the pitch
    segs = [(zb, Z0, 0, 0), (Z0, Z1, 0, TOP), (Z1, zt, TOP, TOP), (zt, z3, TOP, top2), (z3, z3 - 1.5, top2, top2)]
    for sg in (-1, 1):
        x = sg * HW
        for i, (za, zc, ya, yc) in enumerate(segs):
            if sg > 0 and i == 2: continue  # a passage opens off the landing here
            slopewall(s, x, za, zc, ya, yc, -.2, 1.25, LOW, -sg)
            slopewall(s, x, za, zc, ya, yc, 1.25, H + .6, WALL, -sg)
            with fine(s, 0):
                s.m('paint', '#2a2018'); s.beam((x - sg * .004, ya + 1.25, za), (x - sg * .004, yc + 1.25, zc), .01, .035)
                s.m('paint', '#1e1a16'); s.beam((x - sg * .006, ya + .12, za), (x - sg * .006, yc + .12, zc), .014, .3)
        handrail(s, (x, .95, Z0 + .1), (x, TOP + .95, Z1), (-sg, 0, 0), '#3a2818')
        handrail(s, (x, TOP + .95, zt + .1), (x, top2 + .95, z3), (-sg, 0, 0), '#5a3c24')
    # soffits
    CE = ('s_flake', .6)
    def ceil(za, zc, ya, yc, x0=-HW, x1=HW):
        M(s, CE); s.quad((x0, yc, zc), (x1, yc, zc), (x1, ya, za), (x0, ya, za), sub=.5)
    ceil(zb, Z0, H, H); ceil(Z0, Z1, H, TOP + H); ceil(Z1, zt, TOP + H, TOP + H, -HW, 2.6); ceil(zt, z3, TOP + H, top2 + H); ceil(z3, z3 - 1.5, top2 + H, top2 + H)
    with s.at(0, TOP + H, (Z1 + zt) / 2, rx=H90): mark(s, 'tagB', 0, -.3, 1.3, .95); mark(s, 'tagE', .1, .6, .8, .9)
    with s.at(0, H + TOP * .5, (Z0 + Z1) / 2, rx=H90 + math.atan2(RISE, RUN)): mark(s, 'tagD', 0, 0, 1.3, .9)

    # the passage off the half landing, with a wired-glass window
    M(s, TREAD); F(s, HW, zt, 2.6, Z1, TOP, sub=.5)
    for z, ry in ((Z1, PI), (zt, 0)):
        with s.at(HW, TOP, z, ry=ry):
            a, b = (0, 2.6 - HW) if ry == 0 else (-(2.6 - HW), 0)
            M(s, LOW); sheetwall(s, a, b, 0, 1.25); M(s, WALL); sheetwall(s, a, b, 1.25, H)
            s.m('paint', '#2a2018'); s.box(a, 1.23, 0, b, 1.27, .008, bev=-1); s.m('paint', '#1e1a16'); s.box(a, 0, 0, b, .2, .012, bev=-1)
    with s.at(2.6, TOP, (Z1 + zt) / 2, ry=-H90):
        M(s, WALL)
        with s.at(-1.1, 0, 0): wall(s, 2.2, H, [dict(x=1.1, y=1.0, w=1.0, h=1.3)], .2, reveal=('plaster', '#6a6454'))
        sashwin(s, 1.0, 1.3, 1.0, '#4a463c', ('pane', (.7, .8, .9)), .15, 2, 2)
        with fine(s, 0):
            s.m('metal', '#222222')
            for i in range(1, 10): xx = -.5 + i * .1; s.box(xx - .004, 1.0, -.16, xx + .004, 2.3, -.155, bev=-1)
            for i in range(1, 13): yy = 1.0 + i * .1; s.box(-.5, yy - .004, -.16, .5, yy + .004, -.155, bev=-1)
        s.light(0, 1.6, .6, '#b8c8d8', .8, 6, 'window', 0, 1.2)
    with s.at(1.7, TOP, zt): mark(s, 'tagC', 0, 1.7, 1.2)

    # ends: the door to Swanney's landing above, the street door below
    with s.at(0, top2, z3 - 1.5):
        M(s, WALL); sheetwall(s, -HW, HW, 0, H); paneldoor(s, .9, 2.05, ('paint', '#5a5040'), ('paint', '#3a3026'), letter=True)
    with s.at(0, 0, zb, ry=PI):
        M(s, WALL)
        with s.at(-HW, 0, 0): wall(s, 2 * HW, H, [dict(x=HW, y=0, w=1.1, h=2.2)], .3, reveal=('plaster', '#5a5448'))
        with s.at(-.55, 0, -.1): leaf_door(s, 1.0, 2.15, '#2a2420', 'paint', ang=1.45)
        s.m('pane', (.5, .6, .8)); Q(s, -3, -1, 3, 5, -4)
        M(s, TREAD); F(s, -3, -4, 3, 0, 0)
        s.light(0, 1.6, .8, '#a8b8d0', .7, 6, 'window', 0, 1.0)

    # services
    conduit(s, [(-HW + .03, TOP + H - .15, Z1), (-HW + .03, TOP + H - .15, zt + .1), (-HW + .03, TOP + 1.9, zt + .1)], .012, '#7a7a74')
    conduit(s, [(-HW + .05, 2.4, zb), (-HW + .05, 2.4, Z0), (-HW + .05, TOP + 2.4, Z1)], .02, '#3a3a38', 'paint', 1.2)
    with s.at(-HW, TOP, zt + .45, ry=H90), fine(s):
        s.m('paint', '#6a6a64'); s.box(-.2, 1.5, 0, .2, 2.0, .14, skip='b'); s.m('matte', '#1a1a1a'); Q(s, -.12, 1.75, .12, 1.9, .142)
        s.m('paint', '#b89a20'); s.tri((-.05, 1.58, .143), (.05, 1.58, .143), (0, 1.67, .143))
        conduit(s, [(-.1, 1.5, .05), (-.1, 0, .05)], .015, '#2a2a2a'); conduit(s, [(.08, 1.5, .05), (.08, 0, .05)], .015, '#2a2a2a')
    bulkhead(s, 0, TOP + H, Z1 - .5, '#ffd8a0', .6); s.light(0, TOP + H - .35, Z1 - .5, '#ffd8a8', 1.0, 6)
    bulkhead(s, 0, top2 + H, z3 - .7, '#ffd8a0', .5); s.light(0, top2 + H - .35, z3 - .7, '#ffd8a8', .8, 6)
    bulkhead(s, 0, H, Z0 + 1.6, '#ffd8a0', .4); s.light(0, H - .35, Z0 + 1.6, '#ffd8a8', .35, 4)
    s.light(.2, TOP * .5 + 2.2, (Z0 + Z1) / 2 + .6, '#e8e0c8', .5, 4.5, 'fill', 1)

    # scrawl and wear
    tags = ['tagA', 'tagB', 'tagC', 'tagD', 'tagE', 'tagF']
    for i in range(9):
        t = (i + .5) / 9; sg = -1 if i % 3 else 1; z = Z0 + (Z1 - Z0) * t; y = TOP * t
        with s.at(sg * HW, y, z, ry=-sg * H90):
            k = tags[(i * 5) % 6]; mark(s, k, 0, 1.75 if i % 2 else .75, r.uniform(.8, 1.2) if k < 'tagE' else .6, .9, rot=r.uniform(-.1, .1))
            if i % 2: decal(s, r.choice(('scuff', 'smear', 'grime')), .2, .5, 1.0, .7, .6)
            else: decal(s, r.choice(('damp', 'crack', 'drip')), 0, 2.3, 1.0, None, .5)
            
    with s.at(-HW, TOP, (Z1 + zt) / 2 - .3, ry=H90): mark(s, 'tagA', 0, 1.8, 1.3); mark(s, 'tagF', .3, .8, .5)
    for i in range(4):
        t = (i + .5) / 4; sg = 1 if i % 2 else -1
        with s.at(sg * HW, TOP + 12 * RISE * t, zt + (z3 - zt) * t, ry=-sg * H90): mark(s, tags[(i + 1) % 6], 0, 1.7, .9)
    with s.at(-HW, 0, Z0 + 1.8, ry=H90): mark(s, 'tagD', 0, 1.7, 1.2)
    for i in range(N_):
        if r.random() < .5: bit(s, r.choice(('stub', 'scrap', 'wad', 'chip')), r.choice((-1, 1)) * (HW - .1), (i + 1) * RISE, Z0 - (i + .6) * RUN)
    for i in range(10): bit(s, r.choice(('stub', 'scrap', 'wrapper')), r.uniform(-.6, .6), 0, r.uniform(Z0 + .3, zb - .3))
    s.prop('can', -.55, TOP, zt + .2, 1, solid=False); s.prop('newspaper', .4, .002, Z0 + 2.2, .5, solid=False); s.prop('binbag', 2.2, TOP, zt + .4, 2, solid=False)
    s.prop('bottle', -.6, 0, Z0 + .8, 0, solid=False)
    s.effect('motes', 0, TOP, Z1 - 1, r=1.2)
    dim(s, lambda v, n: .7 + .5 * fbm(v[:, 2] + v[:, 0], v[:, 1], 1.3, 3, 4), ['s_closewall'])

    anc(s, 'top', 0, Z1 - 1.2, S_, TOP); anc(s, 'brink', 0, Z1 - .3, S_, TOP); anc(s, 'half', 0, (Z0 + Z1) / 2, S_, TOP / 2); anc(s, 'foot', 0, Z0 + .6, S_)
    anc(s, 'bottom', 0, zb - .8, S_); anc(s, 'start', 0, zb - 1.0, N); anc(s, 'door', 0, zb - .5, S_); anc(s, 'mid', 0, Z0 + 1.2, S_); anc(s, 'mid2', 0, Z0 + 2.2, N)
    for i in range(6): anc(s, f's{i}', (i % 2 - .5) * .6, Z0 + 1 + (i // 2) * .7, N)
    return done(s)
