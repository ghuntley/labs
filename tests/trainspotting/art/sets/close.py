"""The estate outside Swanney's close at dusk: harled council blocks under hipped slate, rough grass and empty tarmac.
The lens that matters lies at the origin looking north (-Z). Keep the anchors in step with js/acts/fall/overdose.js."""
from _south_out import *
from _south_fall import *

# The facade photograph spans FW x FH metres. Openings are in its pixels (1280 x 720).
FW, FH = 16., 9.
COLS = [(62, 150), (275, 364), (465, 554), (707, 797), (906, 996), (1124, 1213)]
COURSES = (220, 458)
ROWS = [(20, 152), (252, 392), (490, 635)]
DOOR = (585, 482, 690, 720)
BOARDED = {(1, 2), (2, 3)}
HARL = ('harling', '#615548')
TRIM = ('concrete', '#6e665c')
SLATE = ('slate', (.8, .82, .88))


def facade(m, r, lod=0, lit=.08, flip=False, part=(0, 1), depth=.16):
    """One run of photographed front from x=0, facing +Z, with its openings sunk into the wall."""
    mt, (u0, v0, u1, v1) = srect('estate'); a, b = part; W = FW * (b - a)
    X = lambda px: ((1 - px / 1280) if flip else px / 1280) * FW - a * FW
    Y = lambda py: (1 - py / 720) * FH
    def uv(x, y):
        f = (x + a * FW) / FW; f = 1 - f if flip else f; return (u0 + (u1 - u0) * f, v0 + (v1 - v0) * y / FH)
    def quad(x0, y0, x1, y1, z=0, src=None):
        if x1 - x0 < 1e-3 or y1 - y0 < 1e-3: return
        a0, b0, a1, b1 = src or (x0, y0, x1, y1)
        m.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), [uv(a0, b0), uv(a1, b0), uv(a1, b1), uv(a0, b1)], sub=1.6 if lod == 0 and y1 > FH - .1 else 0)
    def cell(j, i):
        (px0, px1), (py0, py1) = COLS[i], ROWS[j]; xa, xb = sorted((X(px0), X(px1))); return (xa, Y(py1), xb, Y(py0))
    ops = []
    for j, (py0, py1) in enumerate(ROWS):
        for i, (px0, px1) in enumerate(COLS):
            if j == 2 and i == 3: px0, px1 = 730, 812
            xa, xb = sorted((X(px0), X(px1)))
            if xa > .05 and xb < W - .05: ops.append((xa, Y(py1), xb, Y(py0), (j, i)))
    da, db = sorted((X(DOOR[0]), X(DOOR[2]))); door = (da, 0, db, Y(DOOR[1])) if da > .05 and db < W - .05 else None
    with fine(m, 0):
        m.m(mt)
        if lod > 0:
            quad(0, 0, W, FH)
            for (xa, ya, xb, yb, k) in ops:
                if k not in BOARDED and r.random() < lit: pic2(m, 'win%d' % r.choice((2, 3, 4)), (xa + xb) / 2, (ya + yb) / 2, xb - xa - .1, yb - ya - .1, .03, mat='s_outsidelit', tint=1.2)
            return W
        # wall between the openings, row by row
        y = 0
        for j in (2, 1, 0):
            row = sorted([o for o in ops if o[4][0] == j] + ([(*door, None)] if j == 2 and door else []))
            top = Y(ROWS[j][0]); bot = Y(ROWS[j][1])
            if j == 2: bot = 0
            m.m(mt); quad(0, y, W, bot); x = 0
            for (xa, ya, xb, yb, k) in row:
                quad(x, bot, xa, top); quad(xa, bot, xb, ya); quad(xa, yb, xb, top); x = xb
            quad(x, bot, W, top); y = top
            for (xa, ya, xb, yb, k) in row:
                d = depth if k else .5
                m.m(*HARL); m.tint = m.tint * .8
                m.quad((xa, ya, 0), (xa, ya, -d), (xa, yb, -d), (xa, yb, 0), sub=0); m.quad((xb, ya, -d), (xb, ya, 0), (xb, yb, 0), (xb, yb, -d), sub=0)
                m.quad((xa, yb, -d), (xb, yb, -d), (xb, yb, 0), (xa, yb, 0), sub=0)
                if k:
                    m.quad((xa, ya, 0), (xb, ya, 0), (xb, ya, -d), (xa, ya, -d), sub=0)
                    if k not in BOARDED and r.random() < lit:
                        pic2(m, 'win%d' % r.choice((2, 3, 4)), (xa + xb) / 2, (ya + yb) / 2, xb - xa, yb - ya, -d, mat='s_outsidelit', tint=1.2)
                        m.m('paint', '#8a867c'); cx = (xa + xb) / 2; ty = yb - (yb - ya) * .33
                        m.box(cx - .03, ya, -d, cx + .03, yb, -d + .04, skip='b'); m.box(xa, ty - .03, -d, xb, ty + .03, -d + .04, skip='b')
                        for q in ((xa, ya, xb, ya + .06), (xa, yb - .06, xb, yb), (xa, ya, xa + .06, yb), (xb - .06, ya, xb, yb)): m.box(q[0], q[1], -d, q[2], q[3], -d + .04, skip='b')
                    else:
                        m.m(mt); src = None
                        if k not in BOARDED and r.random() < .6:  # borrow another window, so that no two closes match
                            j2, i2 = r.randrange(3), r.choice((0, 1, 2, 4, 5))
                            if (j2, i2) not in BOARDED or r.random() < .3: src = cell(j2, i2)
                        quad(xa, ya, xb, yb, -d, src)
                    m.m(*TRIM); m.box(xa - .1, ya - .1, -d, xb + .1, ya, .09, skip='b')
                else:
                    m.m(mt); quad(xa, ya, xb, yb, -d); m.m(*TRIM); m.box(xa - .15, -.1, -.5, xb + .15, .1, .5, skip='d')
                m.m(mt)
        quad(0, y, W, FH)
        m.m(*TRIM)
        for py in COURSES: yy = Y(py); m.box(0, yy - .1, 0, W, yy + .1, .05, skip='b')
        m.m('metal', '#1c1c1c')
        for px in (216, 1060):
            xx = X(px)
            if .1 < xx < W - .1: m.rod((xx, 0, .1), (xx, FH, .1), .055, 6, caps=False)
    return W


def hipped(m, L, D, H, rise=3.2, over=.35):
    """A hipped slate roof over x 0..L, z -D..0."""
    x0, x1, z0, z1, e = -over, L + over, -D - over, over, H - over * .6; i = D / 2 + over
    m.m(*SLATE)
    A, B_, C_, Dd = (x0, e, z1), (x1, e, z1), (x1, e, z0), (x0, e, z0); r0, r1 = (x0 + i, H + rise, -D / 2), (x1 - i, H + rise, -D / 2)
    m.face([A, B_, r1, r0], (0, 1, 1)); m.face([C_, Dd, r0, r1], (0, 1, -1)); m.face([Dd, A, r0], (-1, 1, 0)); m.face([B_, C_, r1], (1, 1, 0))
    m.m('paint', '#2a2a2a'); m.box(x0, e - .18, z1 - .05, x1, e, z1, bev=-1); m.box(x0, e - .18, z0, x1, e, z0 + .05, bev=-1)
    m.box(x0, e - .18, z0, x0 + .05, e, z1, bev=-1); m.box(x1 - .05, e - .18, z0, x1, e, z1, bev=-1); down(m, x0, z0, x1, z1, e - .1)
    m.m(*SLATE)
    for p, q in ((A, r0), (Dd, r0), (B_, r1), (C_, r1), (r0, r1)): m.beam(p, q, .16, .12)


def block(m, n=3, D=10, seed=0, lod=0, lit=.08, bays=True, back=False):
    """A three-storey council block of n closes, from x=0 along +X, facing +Z."""
    r = random.Random(seed); L = n * FW; H = FH
    with fine(m, 0):
        for i in range(n):
            with m.at(i * FW, 0, 0): facade(m, r, lod, lit, flip=(i + seed) % 2 == 1)
        hipped(m, L, D, H)
        # gable ends
        for x, ry in ((0, -H90), (L, H90)):
            with m.at(x, 0, -D if ry < 0 else 0, ry=ry):
                facade(m, r, max(lod, 1) if lod else 0, lit, part=(0, D / FW / 2), flip=False)
                with m.at(D / 2, 0, 0): facade(m, r, max(lod, 1) if lod else 0, lit, part=(0, D / FW / 2), flip=True)
        with m.at(L, 0, -D, ry=PI):
            if back:
                for i in range(n):
                    with m.at(i * FW, 0, 0): facade(m, r, 1, lit, flip=i % 2 == 0)
            else: m.m(*HARL); Q(m, 0, -.5, L, H)
        m.m(*TRIM); m.box(-.03, -.6, -D - .03, L + .03, .05, .03, skip='dt')
        # projecting gabled bays at the ends
        if bays and n > 1:
            for x, part in ((0, (0, .325)), (L - FW * .325, (.675, 1))):
                w = FW * .325; p = 1.4
                with m.at(x, 0, p):
                    facade(m, r, lod, lit, part=part)
                    m.m(*HARL); m.box(0, -.5, -p, w, H, 0, skip='fdtb')
                    m.m(*TRIM)
                    for py in COURSES: yy = (1 - py / 720) * FH; m.box(-.05, yy - .1, -p, w + .05, yy + .1, 0, skip='fb')
                    m.m(*TRIM); m.box(-.03, -.6, -p, w + .03, .05, .03, skip='dt')
                    rise = 2.2; e = H - .25
                    m.m(*SLATE)
                    m.face([(-.3, e, .3), (w / 2, H + rise, .3), (w / 2, H + rise, -5), (-.3, e, -5)], (-1, 1, 0)); m.face([(w + .3, e, .3), (w / 2, H + rise, .3), (w / 2, H + rise, -5), (w + .3, e, -5)], (1, 1, 0))
                    m.m(*HARL); m.tri((0, H, 0), (w, H, 0), (w / 2, H + rise, 0)); m.m('paint', '#2a2a2a'); m.box(-.3, e - .1, -.0, w + .3, H, .3, bev=-1)
                    m.m('paint', '#2a2a2a'); m.beam((-.3, e - .05, .3), (w / 2, H + rise - .05, .3), .06, .2, (0, 1, 0)); m.beam((w + .3, e - .05, .3), (w / 2, H + rise - .05, .3), .06, .2)
        # stacks along the ridge and aerials
        for i in range(n * 2):
            x = (i + .5) * FW / 2 + r.uniform(-1, 1)
            z = -D / 2 + r.choice((0, 0, 1.2)); m.m(*HARL); m.cbox(x, H + 2, z, 1.3, 2.7, .7, skip='d')
            if lod < 2:
                m.m(*TRIM); m.cbox(x, H + 4.7, z, 1.45, .14, .85)
                m.m('matte', '#6a4030')
                for j in (-1, 0, 1): m.cyl(x + j * .4, H + 4.84, z, .12, r.uniform(.35, .55), 6, .1)
            if lod == 0 and r.random() < .5:
                m.m('metal', '#555555'); m.rod((x + .5, H + 4, -D / 2), (x + .5, H + 6.2, -D / 2), .02, 4, caps=False); m.rod((x - .2, H + 6, -D / 2), (x + 1.2, H + 6, -D / 2), .015, 3, caps=False)
                for k in range(5): m.rod((x + k * .25, H + 6, -D / 2 - .25), (x + k * .25, H + 6, -D / 2 + .25), .01, 3, caps=False)
    solid(m, 0, -D, L, 1.4 if bays else 0, H)
    return L


def kerbs(s, pts, w=2.0, h=.12, side=1, seed=0, mat=('asphalt', 1.3)):
    """Kerb stones and a footway along a polyline; the footway lies to the `side`."""
    r = random.Random(seed); P = [np.array(p, float) for p in pts]
    with fine(s, 0):
        for a, b in zip(P, P[1:]):
            L = np.linalg.norm(b - a); d = (b - a) / L; n = np.array([-d[1], d[0]]) * side
            ang = math.atan2(-d[1], d[0]); u = 0
            while u < L - .01:
                c = a + d * u; near = abs(c[0]) < 22 and -20 < c[1] < 30
                sl = min(.9 if near else 6, L - u); c = a + d * (u + sl / 2) + n * .075; u += sl
                with s.at(c[0], 0, c[1], ry=ang):
                    s.m('concrete', '#84827c'); s.tint = s.tint * r.uniform(.78, 1.1); t = h + r.uniform(-.006, .006)
                    if near: s.ebox(-sl / 2 + .004, -.1, -.075, sl / 2 - .004, t, .075, .012, 'd' + ('f' if side > 0 else 'b'))
                    else: s.box(-sl / 2, -.1, -.075, sl / 2, t, .075, skip='dlr' + ('f' if side > 0 else 'b'))
            q = [a + n * .15, b + n * .15, b + n * w, a + n * w]
            M(s, mat); s.face([(p[0], h - .008, p[1]) for p in q], (0, 1, 0))
            s.m('concrete', '#5a5854'); s.face([(q[3][0], -.1, q[3][1]), (q[2][0], -.1, q[2][1]), (q[2][0], h - .008, q[2][1]), (q[3][0], h - .008, q[3][1])], (n[0], 0, n[1]))
            c = (a + b) / 2 + n * w / 2
            with s.at(c[0], 0, c[1], ry=ang): s.floor(-L / 2, -w / 2, L / 2, w / 2, h)
            xs, zs = [p[0] for p in (a, b, q[2], q[3])], [p[1] for p in (a, b, q[2], q[3])]
            if abs(d[0]) < .01 or abs(d[1]) < .01: s.meta.setdefault('nograss', []).append([min(xs), min(zs), max(xs), max(zs)])


def column(s, x, z, ry=0, h=8, on=False, light=False, y=.12):
    """A tall steel lighting column with a long outreach."""
    with fine(s, 0), s.at(x, y, z, ry=ry):
        s.m('metal', '#6a6e70'); s.tube([(0, 0, 0), (0, 1.5, 0)], [.11, .1], 10); s.tube([(0, 1.5, 0), (0, h - .5, 0)], [.085, .05], 8)
        s.tube(spline([(0, h - .7, 0), (0, h - .15, .12), (0, h + .05, .7), (0, h + .1, 1.8)], 4), .035, 6)
        s.m('paint', '#5a5c5c'); soft(s, 0, h + .1, 2.1, .3, .16, .8, .5, (10, 6), 0, 0, 0)
        s.m('lamp' if on else 'gloss', '#ffa040' if on else '#6a6a68'); down(s, -.1, 1.8, .1, 2.4, h + .01)
        s.m('metal', '#55595a'); s.box(-.06, .6, .09, .06, 1.1, .115, skip='b')
        if on: s.effect('glow', 0, h - .1, 2.1, s=3, i=.5, c='#ffa040', night=1)
        if light: s.light(0, h - .5, 2.1, '#ffa040', 1.2, 16)
    s.post(x, z, .15)


def railfence(s, a, b, h=1.0, seed=0, gap=.14):
    """Low railings, some panels leaning or gone."""
    r = random.Random(seed); L = math.hypot(b[0] - a[0], b[1] - a[1])
    with fine(s, 0), s.at(a[0], 0, a[1], ry=math.atan2(-(b[1] - a[1]), b[0] - a[0])):
        n = max(1, round(L / 2.4)); w = L / n
        for i in range(n):
            s.m('metal', '#2a2e2c'); s.box(i * w, -.1, -.03, i * w + .05, h + .05, .03, skip='d')
            if r.random() < .12: continue
            with s.at(i * w, 0, 0, rx=r.uniform(-.1, .1)):
                for y in (.15, h - .15): s.box(0, y, -.015, w, y + .04, .015)
                for x in np.arange(gap, w, gap): s.box(x - .008, .05, -.008, x + .008, h, .008, skip='dt')


def dumped(s, x, z, ry=0, seed=0):
    """Fly-tipped furniture: a broken red settee, a mattress, boards and bags."""
    r = random.Random(seed)
    with s.on(x, z, ry, -.05):
        with s.at(0, 0, 0, rz=.08, rx=-.1): sofa_(s, 1.7, ('velvet', '#7a2418'), 2, seed=seed, col_=False)
        with s.at(1.8, .25, .6, ry=.6, rx=.3): mattress(s, .9, 1.9, '#8a8474', seed=seed, pillow=None)
        with s.at(-1.6, .1, .8, ry=1.2, rx=-1.3): chair_(s, ('wood', '#6a4a30'))
        with fine(s, 0):
            for i in range(8):
                s.m('planks', r.choice(('#6a5040', '#7a3a2a', '#5a5048'))); a = r.uniform(0, 6.3); c = np.array([r.uniform(-1.5, 2), 0, r.uniform(-1, 1.5)]); l = r.uniform(.5, 1.1)
                s.beam((c[0] - math.cos(a) * l, .05, c[2] - math.sin(a) * l), (c[0] + math.cos(a) * l, r.uniform(.05, .7), c[2] + math.sin(a) * l), .14, .03)
            for i in range(4): s.prop('binbag', r.uniform(-2, 2.5), 0, r.uniform(.6, 1.8), i * 2, solid=False)
            cbox_(s, -1.0, 0, 1.6, .5, .4, .4, .5, open_=True)
        s.prop('tyre', 2.6, .08, -.4, 0, rx=H90, solid=False)


# The long block seen past his head: where it starts and how it is turned.
LONG = (-36, -46, .45)


def build():
    s = city('close', 320, (-30, -30, 30, 40), 97, ('asphalt', 'grass', 'mud', 'meadow'), n=161, neglect=.8, hills=12, grass=.8, grassH=1.1, season='summer')
    s.meta['gtint'] = [.7, .75, .8]
    X, Z = s.X, s.Z
    # tarmac: a wide cross road along X (z -14..4), the street south (x -6..2), and the ambulance road (z -88..-80)
    road = ((Z > -15) & (Z < 5)) | ((X > -7) & (X < 3) & (Z > 0)) | ((X > -107) & (X < -97) & (Z > 0)) | ((Z > -89) & (Z < -79)) | ((X > 44) & (X < 54) & (Z < 0))
    nz = fbm(X, Z, .12, 3, 2)
    s.paint(1, np.where(road, 0, 1.)); s.paint(3, np.where(road, 0, sstep(.45, .6, nz))); s.paint(2, np.where(road, 0, sstep(.6, .72, fbm(X, Z, .2, 3, 7)) * .8))
    away = np.minimum.reduce([np.abs(Z + 5) - 10, np.where(Z > 0, np.abs(X + 2) - 5, 99), np.abs(Z + 84) - 5, np.where(Z < 0, np.abs(X - 49) - 5, 99), np.where(Z > 0, np.abs(X + 102) - 5, 99)])
    s.Hm = np.clip(fbm(X, Z, .08, 3, 5) - .35, 0, 1) * 1.4 * sstep(4, 16, away)
    r = random.Random(11)
    kerbs(s, [(-150, -14), (45, -14)], 2.2, side=-1, seed=1)
    kerbs(s, [(-106, 4), (-106, 80)], 2.2, side=1, seed=5); kerbs(s, [(-98, 80), (-98, 4)], 2.2, side=1, seed=6)
    kerbs(s, [(-98, 4), (-6, 4), (-6, 90)], 2.2, side=1, seed=2)
    kerbs(s, [(2, 90), (2, 4), (90, 4)], 2.2, side=1, seed=3)
    kerbs(s, [(-90, -88), (120, -88)], 2.5, side=-1, seed=4)

    # the long block across the grass
    lx, lz, la = LONG
    with s.at(lx, 0, lz, ry=la):
        block(s, 4, 10, 1, 0, .06)
        with s.at(0, 0, 5): railfence(s, (8, 0), (26, 0), .9, 3, .2); railfence(s, (34, 0), (56, 0), .9, 4, .2)
    with s.at(30, 0, -60, ry=-.3): block(s, 1, 10, 3, 1, .1, False)
    # the block the ambulance passes
    with s.at(58, 0, -94): block(s, 4, 10, 13, 0, .06)
    with s.at(135, 0, -70, ry=-H90): block(s, 2, 10, 4, 1, .1)
    with s.at(-10, 0, -100, ry=.1): block(s, 3, 10, 14, 1, .08)
    # blocks flanking the street south; Swanney's close is in the western one
    with s.at(-16, 0, 52, ry=H90): block(s, 2, 10, 5, 0, .06)
    with s.at(12, 0, 20, ry=-H90): block(s, 2, 10, 6, 0, .06)
    with s.at(-40, 0, 16, ry=PI): block(s, 2, 10, 7, 1, .07)
    with s.at(70, 0, 16, ry=PI): block(s, 2, 10, 8, 1, .07)
    with s.at(20, 0, 100, ry=PI): block(s, 3, 10, 9, 2, .1, False)
    # the street seen end on, between two blocks
    with s.at(-134, 0, -24): block(s, 4, 10, 11, 0, .06)
    with s.at(-111.5, 0, 44, ry=H90): block(s, 2, 10, 16, 0, .06, False)
    with s.at(-92.5, 0, 12, ry=-H90): block(s, 2, 10, 17, 0, .06, False)
    column(s, -106.6, 22, E); railfence(s, (-109.5, 14), (-109.5, 40), 1.0, 7, .2); railfence(s, (-94.5, 14), (-94.5, 40), 1.0, 8, .2)
    for z in (13, 20, 33): s.tree('bush', -110.5, z, r.uniform(.6, 1), solid=False); s.tree('bush', -93.5, z + 4, r.uniform(.6, 1), solid=False)
    with s.at(120, 0, -30, ry=-H90): block(s, 2, 10, 10, 2, .1, False)
    with s.at(-110, 0, -90, ry=.3): block(s, 3, 10, 12, 2, .1, False)
    with s.at(60, 0, 80, ry=PI + .3): block(s, 2, 10, 15, 2, .1, False)
    # path to the close
    slab(s, -16, 27.2, -8.2, 28.8, 'concretefloor', .08)

    column(s, -6.6, 24, E); column(s, 2.6, 48, W_); column(s, 22, -14.6, S_); column(s, -34, 4.6, N, on=True); column(s, 60, -79.4, N, on=True, y=0); column(s, 100, -88.6, S_)
    column(s, 40, 4.6, N, on=True); column(s, 14, -34, .5, y=0)
    railfence(s, (-12.5, 20), (-12.5, 26.5), 1.0, 1); railfence(s, (-12.5, 29.5), (-12.5, 50), 1.0, 5); railfence(s, (8.5, 22), (8.5, 50), 1.0, 2)

    for c, x, z, ry in (('hatch_s', -4.8, 44, S_), ('saloon2_s', .8, 62, N), ('estate_s', -52, 2.8, W_), ('hatch2_s', 38, -12.8, E), ('whitevan_s', -92, -12.8, E), ('hatch_s', -112, -12.8, E), ('hatch3_s', 112, -86.8, E), ('saloon_s', -20, -86.8, E)): s.put(c, x, z, ry)
    for i in range(22):
        x, z = r.uniform(-50, 40), r.uniform(-50, -20)
        if (z - lz) < -(x - lx) * math.tan(la) + 5 and x < 10: continue
        s.tree(r.choice(('bush', 'bush', 'bramble', 'bramble', 'hawthorn', 'elder')), x, z, r.uniform(.5, 1.0), solid=False)
    for x, z in ((-10, 12), (-11, 36), (6.5, 10), (6.5, 30), (-14, 10), (14, 12), (-20, 9), (24, 10)): s.tree('bush', x, z, r.uniform(.6, 1.1), solid=False)
    for x, z in ((-70, -40), (20, -75), (60, -30), (-90, -25), (40, 60), (130, -60), (50, -100)): s.tree(r.choice(('sycamore', 'ash', 'birch')), x, z, r.uniform(.6, .9), solid=False)
    for i in range(40): s.tree('reeds', r.uniform(-40, 40), r.uniform(-40, -18), r.uniform(.35, .6), solid=False)
    for i in range(30): s.tree(r.choice(('reeds', 'reeds', 'fern')), r.uniform(60, 110), r.uniform(-77, -60), r.uniform(.25, .4), solid=False)
    for x, z in ((64, -74), (108, -72), (76, -75)): s.tree('bush', x, z, r.uniform(.6, .9), solid=False)
    dumped(s, 86, -74, .3, 1); dumped(s, -14, -27, 2.6, 2)
    for i in range(3): s.put('wheeliebin', -14.2, 31 + i * .8, E + i * .2, solid=False)
    s.put('binbag', -14, 25.5, 0, solid=False); s.put('binbag', -14.4, 25, 2, solid=False)
    for i in range(22):
        x, z = (r.uniform(-5, 1), r.uniform(6, 50)) if i < 8 else (r.uniform(-25, 20), r.uniform(-13, 3))
        if math.hypot(x, z) < 2.5: continue
        stain(s, r.choice(('oil', 'manhole', 'repair', 'crack', 'crack2', 'repair')), x, z, r.uniform(.8, 2.4))
    stain(s, 'manhole', -3.5, -4, .8, rot=.2); stain(s, 'crack', 1.5, -5, 2.2); stain(s, 'repair', -6, -9, 2.5)
    for z in (10, 30): stain(s, 'grate', 1.7, z, .5, .4, .9, rot=0); stain(s, 'grate', -5.7, z + 8, .5, .4, .9, rot=0)
    for x in (-12, 6): stain(s, 'grate', x, -13.7, .5, .4, .9, rot=H90)
    for i in range(60):
        x = r.choice((1.8, -5.8)) + r.uniform(-.2, .2); bit(s, r.choice(('leaf', 'scrap', 'stub', 'wrapper', 'pebble', 'weed')), x, 0, r.uniform(5, 40))
    for i in range(50): bit(s, r.choice(('leaf', 'scrap', 'stub', 'pebble', 'weed')), r.uniform(-25, 25), 0, -13.8 + r.uniform(-.1, .3))
    for i in range(40): bit(s, r.choice(('pebble', 'pebble', 'stub', 'leaf')), r.uniform(-6, 6), 0, r.uniform(-8, 3), r.uniform(.5, 1))

    anc(s, 'close', -14, 28, E); anc(s, 'kerb', 0, 0, N); anc(s, 'taxi', -2.0, -7.0, .4)
    anc(s, 'start', 0, 2, N); anc(s, 'door', -13.5, 28, W_); anc(s, 'mid', -1, 1, E); anc(s, 'mid2', 0, 1, W_)
    return done(s)
