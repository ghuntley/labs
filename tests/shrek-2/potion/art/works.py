"""pot-works: the storybook cottage and the vast factory hidden behind it."""
from croft import *

STONE = ('dressed', '#847c72')


def cottage(B, m, C):
    cx, cz, w, d = C['x'], C['z'], C['w'], C['d']; fz = cz + d / 2
    r = random.Random(12)
    # ---- the tall front wing, gable to the path
    W, L, eave, top = 5.0, 7.0, 2.0, 8.0
    zc = fz - L / 2
    D = hole(0, 0, 1.5, 2.55, 'round', 14)
    with m.at(cx, 0, zc):
        m.use(*COB)
        gable_wall(m, W, eave, top, L / 2, .5, [hole(0, .02, 1.5, 2.53, 'round', 14)], inset=.4, over=.6)
        for s in (-1, 1):
            with m.at(s * W / 2, 0, 0, 90 * s): cob_wall(m, -L / 2, L / 2, 0, eave + .6, amp=.05, seed=s + 3)
        with m.at(0, 0, -L / 2, 180): gable_wall(m, W, eave, top, 0, .4, inset=.4, over=.6)
        m.use(*FIELD); m.box(0, -.4, -.3, W + .16, 1.25, L - .4, bev=.05, skip='yY')
        for s in (-1, 1):
            m.use(*FIELD); m.span(s * 1.0, -.4, L / 2 - .3, s * (W / 2 + .08), .85, L / 2 + .08, bev=.04, skip='y')
            a, b = ((1.05, L / 2 + .08), (W / 2 + .08, L / 2 + .08)) if s > 0 else ((-W / 2 - .08, L / 2 + .08), (-1.05, L / 2 + .08))
            course(m, a, b, -.05, .9, .2, 3, STONE, (.28, .5), .05)
        thatch_roof(m, W, L, eave, top, .9, 'gable', 'hip', .8, seed=3, sag=.3, lean=.2)
        with m.at(0, 0, L / 2):
            # doorway
            pane(m, D, -.45, mat='lamp', tint='#6a4024')
            arch_stones(m, 0, 1.8, .76, .32, .5, 8, 1.8, STONE, z=-.12)
            m.use(*STONE); m.box(0, -.2, .45, 2.3, .3, 1.0, bev=.06)
            # stones peeping through the render
            for x, y in ((-1.5, 3.2), (-1.2, 3.45), (1.3, 2.9), (.6, 5.3), (-.4, 4.0), (1.6, 1.6)):
                m.use(*STONE); fieldstone(m, x, y, -.02, r.uniform(.25, .4), .18, .12)
            casement(m, 0, 4.3, .8, 1.1, 'round', box=True)
            casement(m, -1.62, 1.5, .5, .8, 'round', lit=True)
            casement(m, 1.62, 2.75, .45, .65, 'round')
            # lantern by the door
            m.use(*IRON); m.tube(spline([(1.45, 2.35, 0), (1.45, 2.5, .3), (1.45, 2.42, .5)], 3), .02, 5)
            with m.at(1.45, 1.95, .5): lantern(m, .9, '#ffc070', 5)
            climber(m, -1.9, .3, 1.3, 2.6, 'roses', .16)
    croft_door(B, 'door', 1.5, 2.45, -100, col='#94683e')

    # ---- the long side wing to the east, its eave lifted over a window
    W2, L2, e2, t2 = 5.2, 6.4, 2.0, 7.0
    with m.at(cx + 3.3, 0, cz - .8, 90):
        # local +z runs east; local -x is the front (south)
        m.use(*COB)
        with m.at(-W2 / 2, 0, 0, -90):
            cob_wall(m, -L2 / 2, L2 / 2, 0, e2 + 1.6, amp=.05, seed=7)
            casement(m, 1.3, 1.55, .75, 1.05, 'round', box=True)
            casement(m, 2.6, 1.3, .4, .6, 'round')
            climber(m, .1, .4, 1.4, 2.2, 'ivy', .1)
        with m.at(W2 / 2, 0, 0, 90): cob_wall(m, -L2 / 2, L2 / 2, 0, e2 + .5, amp=.05, seed=8)
        gable_wall(m, W2, e2, t2, L2 / 2, .4, inset=.4, over=.6)
        with m.at(0, 0, L2 / 2):
            casement(m, -.6, 1.5, .7, 1.0, 'round', lit=True); casement(m, .3, 3.6, .55, .8, 'round')
            m.use(*FIELD); m.span(-W2 / 2 - .08, -.4, -.3, W2 / 2 + .08, .85, .08, bev=.04, skip='y')
            course(m, (-W2 / 2, .08), (W2 / 2, .08), -.05, .9, .2, 3, STONE, (.28, .5), .05)
        m.use(*FIELD); m.box(0, -.4, -.2, W2 + .16, 1.25, L2 - .3, bev=.05, skip='yY')
        course(m, (-W2 / 2 - .08, -1.0), (-W2 / 2 - .08, L2 / 2), -.05, .9, .2, 3, STONE, (.28, .5), .05)
        thatch_roof(m, W2, L2, e2, t2, .7, 'gable', 'gable', .8, brows=[(1.3, -1, 1.25, .75)], seed=5, sag=.3)
    # ---- a low west wing
    W3, L3, e3, t3 = 4.4, 4.4, 1.9, 5.6
    with m.at(cx - 2.9, 0, cz - .6, -90):
        m.use(*COB); m.box(0, 0, -.2, W3, e3 + 1.2, L3 - .6, bev=.2, skip='y')
        m.use(*FIELD); m.box(0, -.4, -.2, W3 + .16, 1.2, L3 - .44, bev=.05, skip='yY')
        with m.at(W3 / 2, 0, 0, 90):
            course(m, (-1.9, .08), (.4, .08), -.05, .85, .2, 3, STONE, (.28, .5), .05)
            casement(m, -.9, 1.25, .7, .95, 'round', box=True)
        thatch_roof(m, W3, L3, e3, t3, .6, 'hip', 'gable', .7, brows=[(.9, 1, .9, .7)], seed=8, sag=.1)
    # chimney on the ridge
    tp = chimney(m, cx - 1.3, 5.0, cz + 1.4, 4.0, .9, lean=(-.25, .05))
    m.mark('chimney', *tp)
    # planting round the foot of the walls
    for x, z, rx, rz, n in ((-2.1, fz + .6, .7, .3, 4), (2.1, fz + .55, .6, .3, 3), (4.2, cz + 2.3, 1.8, .4, 8), (-3.9, cz + 2.2, 1.0, .4, 5), (6.9, cz - 1, .4, 2, 6)):
        bed(m, cx + x, z, rx, rz, n, ('lupin', 'bloom', 'daisy', 'bloom'), .9)


def bridge(m):
    """Humpbacked footbridge over the stream at z=8."""
    r = random.Random(4); z0, z1 = 4.0, 12.0; f = lambda t: .02 + .36 * sin(pi * t) ** .7
    Z = lambda t: z0 + (z1 - z0) * t; n = 30
    for i in range(n):
        t = (i + .5) / n; slope = math.degrees(atan2(f(t + .01) - f(t - .01), (z1 - z0) * .02))
        m.use('hewn', mulc('#8a7058', r.uniform(.8, 1.15)))
        m.cbox(r.uniform(-.03, .03), f(t) - .04, Z(t), 2.6 + r.uniform(-.06, .06), .08, (z1 - z0) / n - .025, bev=.012, rx=-slope, grain=0)
    ts = [i / 16 for i in range(17)]
    for s in (-1, 1):
        m.use('hewn', '#6e5a46')
        m.sweep([(-.09, -.16), (.09, -.16), (.09, .1), (-.09, .1)], [(s * 1.22, f(t) - .16, Z(t)) for t in ts])
        m.sweep([(-.07, -.1), (.07, -.1), (.07, .1), (-.07, .1)], [(s * .5, f(t) - .2, Z(t)) for t in ts])
        rail = lambda t: f(t) + .95 + .55 * sin(pi * t) ** 1.2
        Q = [(s * 1.36, rail(t), Z(t)) for t in ts]
        m.use('hewn', '#84705a'); m.sweep([(-.07, -.05), (.07, -.05), (.08, .03), (.04, .07), (-.04, .07), (-.08, .03)], Q, sharp=60)
        m.use('hewn', '#76624e'); m.sweep([(-.04, -.04), (.04, -.04), (.04, .04), (-.04, .04)], [(s * 1.36, f(t) + .14, Z(t)) for t in ts])
        for i in range(0, 17):
            t = ts[i]; big = i % 4 == 0; w = .16 if big else .07
            m.use('hewn', mulc('#7a6650', r.uniform(.85, 1.1)))
            m.box(s * 1.36, f(t) - (.3 if big else -.1), Z(t), w, rail(t) - f(t) + (.3 if big else -.1), w, bev=.02 if big else 0)
            if i in (0, 16):
                m.box(s * 1.36, rail(t), Z(t), .2, .12, .2, bev=.03); m.ball(s * 1.36, rail(t) + .2, Z(t), .1, 8)
    for t in (.03, .97):
        m.use(*FIELD); m.box(0, -.9, Z(t), 3.3, .85, 1.0, bev=.08)


def mill(B, m, x, z, yaw):
    """A great wheel turning on its own in the grass."""
    R, Wd, y = 1.75, .9, 1.95; deg = math.degrees(yaw)
    w = B.spinner('mill', (x, y, z), 'z', .7, deg, ao=.6)
    wood = ('hewn', '#7a6450')
    w.use(*wood)
    for s in (-1, 1):
        zz = s * Wd / 2
        w.lathe([(R - .2, -.06), (R - .02, -.06), (R, -.04), (R, .04), (R - .02, .06), (R - .2, .06), (R - .2, -.06)], 0, 0, zz, 36, rx=90, sharp=40)
        w.lathe([(R * .52, -.04), (R * .58, -.04), (R * .58, .04), (R * .52, .04), (R * .52, -.04)], 0, 0, zz, 24, rx=90, sharp=40)
        for i in range(12):
            with w.at(0, 0, zz, rz=30 * i): w.box(0, .2, 0, .13, R - .35, .09, bev=0, taper=(.7, 1), skip='yY')
    for i in range(24):
        with w.at(rz=15 * i + 7): w.box(0, R - .42, 0, .05, .42, Wd, bev=0, rz=0, skip='zZ')
    w.use('hewn', '#5e4c3c'); w.lathe([(R - .44, -Wd / 2), (R - .44, Wd / 2)], n=24, rx=90)
    w.cyl(0, 0, -.85, .24, 1.7, 12, rx=90, bev=.04)
    w.use(*IRON)
    for s in (-1, 1):
        w.lathe([(R + .012, -.03), (R + .012, .03)], 0, 0, s * Wd / 2, 36, rx=90)
        w.lathe([(.25, -.05), (.25, .05)], 0, 0, s * .7, 12, rx=90)
        for i in range(12): a = radians(30 * i + 90); bolt(w, cos(a) * (R - .1), sin(a) * (R - .1), s * (Wd / 2 + .06), .035, (0, 0, s))
    with m.at(x, 0, z, deg):
        m.use(*IRON); m.rod((0, y, -1.0), (0, y, 1.0), .08, 8)
        for s in (-1, 1):
            m.use(*FIELD); m.box(0, -.3, s * .95, .9, y + .15, .5, bev=.06, taper=(.6, .9))
            m.use(*STONE); m.box(0, y - .18, s * .95, .7, .14, .6, bev=.03)
            m.use(*IRON); m.box(0, y - .05, s * .95, .3, .2, .3, bev=.03)
        m.use(*FIELD); m.box(0, -.3, 0, 3.4, .4, 2.4, bev=.08)
        for i in range(7):
            a = i * .9; stone(m, i, cos(a) * 1.9, -.05, sin(a) * 1.4, .6, .3, .5, i * 50, .3, tris=60, small=True)


def great_oak(m):
    """The old oak that leans over the cottage roof."""
    r = random.Random(91); m.use('oakbark', .9)
    path = spline([(0, -1, 0), (0, 0, 0), (-.2, 2, .2), (-.5, 4.5, .6), (-.9, 7, 1.2), (-1.1, 8.5, 1.6)], 3)
    bole(m, path, [1.35 - .45 * i / len(path) for i in range(len(path))], n=20, seed=91, furrows=7, depth=.09, roots=7, reach=.8, rootH=1.4, twist=.1, rough=.1)
    top = path[-1]; cr = Crown((-2, 11.5, 4), 11, 5.5, .5); masses = []
    for k, (tx, ty, tz) in enumerate(((-9, 10.5, 8), (-3, 11.5, 11), (4, 11, 10), (8, 10.5, 4), (5, 12, -5), (-4, 12, -6), (-10, 11, 1), (-2, 14.5, 4), (2, 14, 7))):
        t = V((tx, ty, tz)); o = top - UP * r.uniform(0, 1.5); d = t - o
        pts = spline([o, o + V((d.x * .4, d.y * .55, d.z * .4)), o + V((d.x * .75, d.y * .8, d.z * .75)) + rvec(r, .5), t], 3)
        limb(m, pts, .62, .18, 8, .1); masses.append((t, 1.15)); masses.append((pts[6] + UP * 1.0, 1.0)); masses.append((pts[4] + UP * 1.6, .8))
        for j in range(2):
            at = pts[5 + j * 2]; td = (pts[8] - pts[5]).normalized()
            sub = crook(r, at, (td + perp(td, (j * 2 - 1) * .4 + (pi if j else 0)) + UP * .4).normalized(), 3.6, 3, .3, .1)
            limb(m, sub, .25, .07, 5); masses.append((sub[-1], .8))
    m.use('leaf2')
    for t, s in masses: leafmass(m, r, cr, t, 3.2 * s, int(11 * s), 'oak', 3.2, core=3)


# ------------------------------------------------------------------ the works
WALL = ('rampart', '#a8957c'); WALL2 = ('rampart', '#9a8e80'); ROOF = ('rooftile', '#6e4c4c'); TRM = ('dressed', '#a89a86'); DARK = ('dressed', '#2e2a2a')


def big(ch, k):
    """Enlarges the texture on far buildings so the courses read at a distance."""
    if ch is not None and ch.mat != 'rampart': ch.UV = ch.UV / k
    return ch


def slabwall(m, x0, x1, y0, y1, z=0.0, k=3.0, seg=8.0, seed=0, foot=.6):
    """A far wall face with weathering painted in: dark at the foot, streaked below the eaves."""
    nx, ny = max(1, round((x1 - x0) / seg)), max(2, round((y1 - y0) / seg))
    G, C = [], []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny; row, rc = [], []
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx; row.append((x, y, z))
            v = (foot + (1 - foot) * sm(y / 22)) * (1 + .16 * nz(x * .05 + seed, y * .05, seed)) * (1 - .12 * sm((y - y1 + 5) / 5))
            rc.append((v, v, v * 1.02))
        G.append(row); C.append(rc)
    return big(m.grid(G, None, C, smooth=False), k)


def block_(m, x0, z0, x1, z1, y0, y1, mat=WALL, k=3.0, seed=0, cap=True):
    m.use(*mat)
    for f in sides(x0, z0, x1, z1, 0, False).values():
        with on(m, f): slabwall(m, -f[4] / 2, f[4] / 2, y0, y1, 0, k, 10, seed + f[3])
    if cap: m.use(*TRM); m.span(x0, y1 - .5, z0, x1, y1, z1, bev=0, skip='y')


def slit(m, x, y, w=1.3, h=4.5, lit=None):
    """A narrow lancet seen from afar."""
    P = [(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h - w * .7), (x, y + h), (x - w / 2, y + h - w * .7)]
    m.use(*TRM); pane(m, grow_poly(P, .35), .08, mat=TRM[0], tint=mulc(TRM[1], .8))
    if lit: pane(m, P, .16, mat='lamp', tint=lit)
    else: pane(m, P, .16, mat=DARK[0], tint=DARK[1])


def buttress(m, x, h, w=2.0, d=2.2):
    m.use(*WALL2); big(m.box(x, -2, d / 2, w, h * .6 + 2, d, bev=0, skip='yz', taper=(.9, .8)), 3)
    big(m.box(x, h * .6, d * .3, w * .85, h * .4, d * .6, bev=0, skip='z', taper=(.9, .5)), 3)


def merlons(m, x0, z0, x1, z1, y, s=1.6, mat=WALL2):
    m.use(*mat)
    for f in sides(x0, z0, x1, z1, 0, False).values():
        with on(m, f):
            n = max(2, int(f[4] / (s * 2)))
            for i in range(n): m.box(-f[4] / 2 + f[4] * (i + .5) / n, y, -.5, f[4] / n * .55, s * 1.1, 1.0, bev=0, skip='y')


def keep(m, x, z, w, d, h, seed=0, wins=True):
    block_(m, x - w / 2, z - d / 2, x + w / 2, z + d / 2, -4, h, WALL2, 3, seed)
    m.use(*TRM); m.box(x, h - 2.2, z, w + 1.6, 2.2, d + 1.6, bev=0)
    m.use(*WALL2); m.box(x, h - 3.4, z, w, 1.2, d, bev=0, taper=((w + 1.6) / w, (d + 1.6) / d), skip='yY')
    merlons(m, x - w / 2 - .8, z - d / 2 - .8, x + w / 2 + .8, z + d / 2 + .8, h)
    if wins:
        for f in sides(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, False).values():
            with on(m, f):
                for i in (-1, 1):
                    for y in (h - 12, h - 22):
                        if y > 8: slit(m, i * f[4] * .22, y, 1.4, 5)


def drum(m, x, z, R, h, roof=None, n=20):
    m.use(*WALL2); big(m.lathe([(R * 1.08, -4), (R, 8), (R, h - 3), (R * 1.1, h - 1.5), (R * 1.1, h)], x, 0, z, n, cols=[.6, .8, 1, .9, 1]), 3)
    if roof:
        m.use(*ROOF); big(m.lathe([(R * 1.2, h), (R * .7, h + roof * .35), (0, h + roof)], x, 0, z, n), 2.5)
    else:
        m.use(*TRM); m.lathe([(R * 1.1, h), (0, h)], x, 0, z, n)
        m.use(*WALL2)
        for i in range(n // 2):
            a = 360 * i / (n // 2)
            with m.at(x, h, z, a): m.box(0, 0, R * 1.05, R * .35, 1.8, 1.0, bev=0, skip='y')
    for i in range(5):
        with m.at(x, 0, z, -80 + i * 40): slit(m, 0, h - 13, 1.3, 4.5)


def flue(m, x, z, y0, y1, R, c, ornate=True):
    """A tall clustered chimney in the Tudor manner, with banded shafts and a corbelled crown."""
    n = 8; H = y1 - y0
    def shaft(ra, rb, a, b, k0=1, k1=1, mat=WALL2):
        m.use(*mat); big(m.lathe([(ra, a), (rb, b)], x, 0, z, n, phase=22.5, cols=[k0, k1], smooth=False), 2.2)
    shaft(R * 1.35, R * 1.25, y0, y0 + H * .3, .8, 1)
    shaft(R * 1.25, R * 1.05, y0 + H * .3, y0 + H * .33, 1, 1.1, TRM)
    shaft(R * 1.05, R * .92, y0 + H * .33, y0 + H * .68, 1, .95)
    shaft(R * .92, R * .82, y0 + H * .68, y1 - 2.5, .95, .6)
    m.use(*TRM)
    for t, rr in ((.5, R * 1.0), (.68, R * .93)):
        yy = y0 + H * t; m.lathe([(rr, yy), (rr * 1.12, yy + .3), (rr * 1.12, yy + 1.0), (rr * .97, yy + 1.3)], x, 0, z, n, phase=22.5, smooth=False)
    m.use(*WALL2); m.lathe([(R * .82, y1 - 2.5), (R * 1.05, y1 - 1.6), (R * 1.05, y1 - .6), (R * .95, y1 - .6)], x, 0, z, n, phase=22.5, cols=[.6, .55, .45, .4], smooth=False)
    m.lathe([(R * .8, y1 - .6), (R * .75, y1 - 4)], x, 0, z, n, phase=22.5, cols=[.3, .1])
    if ornate:
        m.use(*TRM)
        for i in range(n):
            a = 360 * i / n
            with m.at(x, 0, z, a):
                m.box(0, y1 - .7, R * .9, R * .4, 1.3, .6, bev=0, skip='y')
                m.beam((0, y0 + H * .34, R * .98), (0, y0 + H * .67, R * .87), .45, .4, bev=0)
                m.beam((0, y0 + H * .7, R * .86), (0, y1 - 2.6, R * .78), .4, .35, bev=0)
    m.use('glow', c); m.lathe([(R * .78, y1 - 1.2), (0, y1 - 1.2)], x, 0, z, n)


def crow_gable(m, w, h, rise, z, steps=7, t=1.6):
    """A stepped gable in the XY plane."""
    P = [(-w / 2, -2), (w / 2, -2), (w / 2, h)]; sw = (w / 2 - 2.5) / steps; sh_ = rise / steps
    right = []
    for i in range(steps):
        x = w / 2 - i * sw; y = h + (i + 1) * sh_ + 1.2; right += [(x, y), (x - sw, y)]
    P = [(-w / 2, -2), (w / 2, -2)] + right + [(-x, y) for x, y in right[::-1]]
    i0 = len(m.chunks); m.use(*WALL); m.extrude(P, t, z=z)
    for ch in m.chunks[i0:]: big(ch, 3); paint(ch, lambda P, N: .6 + .4 * np.clip(P[..., 1] / 22, 0, 1))
    m.use(*TRM)
    for i in range(steps):
        for s in (-1, 1): m.box(s * (w / 2 - (i + .5) * sw), h + (i + 1) * sh_ + 1.1, z, sw + .3, .5, t + .4, bev=0, skip='y')


def roof(m, x0, x1, zc, w, y, rise, over=1.0):
    """Long tiled roof with its ridge along x."""
    m.use(*ROOF); n = max(2, int((x1 - x0) / 8)); sc = MATS['rooftile']['scale'] * 2.5
    for s in (-1, 1):
        G, UV, C = [], [], []
        for j in range(4):
            u = j / 3; row, ru, rc = [], [], []
            for i in range(n + 1):
                x = x0 + (x1 - x0) * i / n; row.append((x, y - over * rise / (w / 2) + (rise + over * rise / (w / 2)) * u, zc + s * (w / 2 + over) * (1 - u)))
                ru.append((x / sc, u * hypot(w / 2, rise) / sc)); k = .85 + .2 * nz(x * .08, u * 2, s); rc.append((k, k, k))
            G.append(row); UV.append(ru); C.append(rc)
        m.grid(G, UV, C, smooth=False, flip=s < 0)
    m.use(*TRM); m.box((x0 + x1) / 2, y + rise - .3, zc, x1 - x0, .7, .9, bev=0, skip='y')


def works(m, F, flues):
    L, D, H, rise = F['len'], F['d'], F['h'], F['rise']; r = random.Random(5)
    with m.at(F['x'], 0, F['z'], F['yaw'], sc=F['k']):
        # the long range
        block_(m, -L / 2, -D, L / 2, 0, -4, H, WALL, 3, 1, False)
        roof(m, -L / 2, L / 2, -D / 2, D, H, rise)
        m.use(*TRM); m.box(0, H - 1.2, .3, L, 1.2, .8, bev=0, skip='z'); m.box(0, H * .42, .15, L, .6, .4, bev=0, skip='z')
        nb = 9
        for i in range(nb + 1):
            x = -L / 2 + 1 + (L - 2) * i / nb; buttress(m, x, H - 3)
            if i < nb:
                xc = x + (L - 2) / nb / 2
                slit(m, xc, H * .55, 1.5, 6.5)
                slit(m, xc, H * .16, 1.8, 5)
        with m.at(L / 2, 0, -D / 2, 90):
            crow_gable(m, D + .6, H, rise, 0)
            with m.at(0, 0, .8):
                slit(m, 0, H * .45, 3.2, 13); slit(m, -5.5, H * .5, 1.4, 6); slit(m, 5.5, H * .5, 1.4, 6)
                m.use(*TRM); m.box(0, H * .45, .1, .35, 12, .3, bev=0); m.box(0, H * .45 + 5, .1, 3.2, .35, .3, bev=0)
                buttress(m, -D / 2 + 1, H - 2); buttress(m, D / 2 - 1, H - 2)
        with m.at(-L / 2, 0, -D / 2, -90): crow_gable(m, D + .6, H, rise, 0)
        # a lower range in front of the far end and another behind
        block_(m, -L / 2 - 14, 0, -L / 2 + 16, 12, -4, 15, WALL2, 3, 2, False); roof(m, -L / 2 - 14, -L / 2 + 16, 6, 12, 15, 6)
        with m.at(0, 0, 12):
            for i in range(5): slit(m, -L / 2 - 10 + i * 6, 6, 1.4, 5)
        with m.at(-L / 2 + 16, 0, 6, 90): crow_gable(m, 12.4, 15, 6, 0, 4, 1.2)
        block_(m, -10, -D - 34, 50, -D - 16, -4, 30, WALL2, 3, 3, False); roof(m, -10, 50, -D - 25, 18, 30, 8)
        with m.at(0, 0, -D - 16):
            for i in range(7): slit(m, -5 + i * 8.5, 22, 1.4, 5)
        # the keep behind the west end
        keep(m, -68, -16, 20, 18, 48, 4); drum(m, -68, -16, 8, 54)
        keep(m, -86, -8, 13, 13, 38, 5); keep(m, -52, -12, 11, 11, 40, 6)
        drum(m, -76, 2, 5.5, 33, 12); drum(m, -56, -30, 5.5, 44, 13)
        block_(m, -86, -12, -52, -4, -4, 30, WALL2, 3, 7); merlons(m, -86, -12, -52, -4, 30)
        keep(m, 6, -70, 12, 12, 50, 8)
        block_(m, 60, -50, 90, -28, -4, 20, WALL2, 3, 9, False); roof(m, 60, 90, -39, 22, 20, 8)
        with m.at(0, 0, -28):
            for i in range(4): slit(m, 64 + i * 7, 10, 1.5, 6)
        for i, (lx, lz, y, c, R) in enumerate(flues):
            y0 = H + rise * .4 if i < 4 else H + rise - 6 if i == 4 else 50 if i < 7 else 22
            flue(m, lx, lz, y0, y, R, c, i < 5)


def build(B):
    L = B.layout('works'); r = random.Random(8)
    m = B.mesh('main', ao=1.8, rays=10, ground=-.8)
    cottage(B, m, L.COTTAGE); bridge(m); mill(B, m, *L.WHEEL, L.WHEEL_YAW)
    flagpath(m, L.WALK, 1.9, .035)
    t = B.mesh('trees', ao=2.5, rays=8)
    with t.at(L.WILLOW[0], 0, L.WILLOW[1], 30): goldwillow(t, 21, 10.5, .95, 5.2)
    with t.at(3.5, 0, -21): great_oak(t)
    # the forgotten tip jar on a stump under the willow
    with m.at(L.WELL[0], 0, L.WELL[1], 20): well(m)
    oldstump(m, -11.6, 0, -7.0, 1.1, .75, 0, 40, 400)
    flask(m, -11.6, .72, -7.0, .3, '#ffc040', 3, 10, fill=.15)
    # garden stores
    with m.at(-6.0, 0, -14.5, -90): logpile(m, 2.4, 1.2)
    put(m, 'barrel', 7.0, 0, -16.8); put(m, 'keg_s', 7.3, 0, -15.9, 40); put(m, 'chest', -5.4, 0, -17.6, 80)
    put(m, 'can', 2.9, 0, -11.2, 200); put(m, 'pail', -3.0, 0, -11.2); put(m, 'flowerpot', 1.5, 0, -9.9, 0, 1.3); put(m, 'basket', 5.6, 0, -11.3, 30, 1.2)
    put(m, 'handcart', 11.5, 0, -15, 60); put(m, 'sacks', 10.2, 0, -17.5, 20); put(m, 'steps', -5.0, 0, -11.9, 10)
    wattle(m, [(-13.5, -3.4), (-11.5, -3.6), (-9.5, -4.6)], .8); wattle(m, [(11, -5), (14, -6.5), (17, -9)], .8, seed=3)
    drystone(m, [(-18, -20), (-10, -22.5), (-4, -23)], .9)
    for x, z in ((-12.5, -4.3), (-10.5, -4.8), (13, -7), (15.5, -8.6)): bed(m, x, z, 1.4, .5, 6, ('lupin', 'daisy', 'bloom'))
    # the flat rock in the lawn
    sx, sz = L.SLAB
    stone(m, 2, sx, -.1, sz, 4.2, .75, 3.0, 20, .3, tris=700)
    stone(m, 4, sx + 2.2, -.05, sz + .8, 1.2, .4, 1.0, 80, .3, tris=200)
    stone(m, 1, -5.2, -.1, 2.6, 1.8, .7, 1.4, 50, .25, tris=300)
    for x, z in L.stream:
        if abs(x) < 3 or abs(x) > 36: continue
        for k in range(2):
            s = r.choice((-1, 1)); q = r.uniform(.4, 1.1); zz = z + s * r.uniform(1.2, 2.8)
            stone(m, r.randrange(7), x + r.uniform(-1, 1), L.h(x, zz) - .05, zz, q, q * .5, q * .8, r.uniform(0, 360), .3, tris=70, small=True)
    for x in (-9, 13, -20):
        z = dict((a, b) for a, b in L.stream).get(x - x % 2, 8); stone(m, x, x, -.7, z, 1.8, 1.0, 1.5, x * 10, .1, tris=250)
    remap(m, {'glow': 'lamp', 'rope': 'hewn', 'glass': 'gloss'})
    f = B.mesh('far', ao=0, ground=None, static=False, noshadow=True, noEdges=True)
    works(f, L.FACTORY, L.FLUES)
