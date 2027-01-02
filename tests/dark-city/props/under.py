"""The Strangers' works beneath the city: dark machined metal, spirals and cold light."""
from joinery import *
from kit import gear as teeth_
from small import vial, LUME

K = dict(pack='under', kind='metal')
MET, PLAIN, EDGE, COLD = '*alien#7a8a90', 'alienplain#66727a', 'steel#a8b4b8', '#30c0e0'


def boss(m, x, y, z, r, f='f', d=.03, lit=False):
    """A round medallion cut with a spiral, standing out of side f."""
    with m.face(f, x, y, z):
        with m.at(rx=H), m.use(PLAIN): m.lathe([(r * 1.12, 0), (r * 1.12, d * .6), (r * 1.04, d), (r, d), (r, d * .7)], 28)
        m.disc('medallion', 0, 0, d * .7, r, 'f', 'lit' if lit else 'relief', 28)
        if lit:
            with m.use('fluid', COLD), m.at(rx=H): m.ring(0, d * .75, 0, r * .93, r * .03, 28, 4)


def coilrelief(m, x, y, z, R, r=.012, turns=3, f='f', mat=EDGE, d=1):
    """A raised spiral."""
    p = spiral(R, turns, int(14 * turns) if m.hi else 16, 0, d, R * .08)
    with m.face(f, x, y, z), m.use(mat): m.tube(np.c_[p, np.zeros(len(p))], np.linspace(r * .6, r, len(p)), 5)


def ribs(m, x0, x1, y0, y1, z, n=8, d=.02):
    for i in range(n):
        x = lerp(x0, x1, (i + .5) / n); w = (x1 - x0) / n * .3; m.box(x - w, y0, z, x + w, y1, z + d, b=.004 if m.hi else 0, skip='b', sub=0)


def strip(m, x0, y0, x1, y1, z, c=COLD):
    """A slot of cold light."""
    with m.use('matte#080a0c'): m.box(x0 - .01, y0 - .01, z, x1 + .01, y1 + .01, z + .004, b=0, skip='b')
    with m.use('fluid', c): m.box(x0, y0, z, x1, y1, z + .008, b=0, skip='b')


def rivets(m, a, b, n, r=.012):
    if not m.hi: return
    with m.use(EDGE):
        for t in np.linspace(0, 1, n): m.ball(*lerp(V(a), V(b), t), r, 6)


def conduit(m, pts, r=.03, mat=PLAIN, rings=True):
    P = spline(pts, m.n(6, 3))
    with m.use(mat): m.tube(P, r, 10)
    if rings and m.hi:
        with m.use(EDGE):
            for i in range(3, len(P) - 2, 6): m.rod(P[i], P[i] + nrm(P[i + 1] - P[i]) * r * .6, r * 1.25, 10)


def octo(w, d, c):
    return [(-w / 2 + c, -d / 2), (w / 2 - c, -d / 2), (w / 2, -d / 2 + c), (w / 2, d / 2 - c), (w / 2 - c, d / 2), (-w / 2 + c, d / 2), (-w / 2, d / 2 - c), (-w / 2, -d / 2 + c)]


@prop(v=('plain', 'bare'), **K)
def slab(m):
    """Restraint table along Z, head at -Z. `open` releases the clamps."""
    top = .82 if m.v == 'plain' else .9
    m(PLAIN); m.exty(octo(.7, 1.5, .2), 0, .08, b=.015); m.exty(octo(.5, 1.2, .15), .08, .14, b=.01)
    m(MET); m.stack(octo(.36, .9, .1), [(.14, 1.2), (.3, .8), (.55, .8), (top - .1, 1.5, 1.6)], crease=.3)
    for f in 'lr': boss(m, .145 if f == 'r' else -.145, .42, 0, .16, f)
    for s in (-1, 1): conduit(m, [(s * .1, .1, s * .6), (s * .2, .35, s * .55), (s * .25, .6, s * .7), (s * .2, top - .08, s * .8)], .025)
    # the table itself
    m(PLAIN); m.stack(octo(.9, 2.1, .25), [(top - .12, .8, .9), (top - .06, 1, 1), (top - .01, 1, 1), (top, .97, .985)], caps='ab', crease=.3)
    m('leather#2c3438'); m.stack(octo(.66, 1.8, .2), [(top, 1), (top + .025, .97)], caps='b')
    if m.hi:
        m(PLAIN)
        for i in range(9): z = -.55 + i * .16; m.box(-.3, top + .025, z, .3, top + .03, z + .012, b=0, skip='d')
    coilrelief(m, 0, top + .03, -.3, .2, .008, 3, 't', PLAIN)
    if m.hi:
        m(EDGE)
        for i in range(12):
            z = -.7 + i * .127
            for s in (-1, 1): m.box(s * .36, top, z, s * .42, top + .012, z + .06, b=0, skip='d')
    with m.use('fluid', COLD):
        for s in (-1, 1): m.box(s * .448, top - .045, -.75, s * .452, top - .03, .75, b=0)
    # head cradle and halo
    m(EDGE)
    with m.at(0, top + .03, -.78): m.ring(0, 0, 0, .12, .018, 20, 6)
    m(PLAIN)
    for s in (-1, 1): m.tube(spline([(s * .3, top - .08, -.95), (s * .3, top + .02, -1.02), (0, top + .1, -1.02)], 5), .02, 8)
    with m.part('halo', (0, top + .1, -1.02), rot=(-.9, 0, 0)):
        m(EDGE); m.tube([(.16 * math.cos(a), top + .06 + .07 * math.sin(a), -.82) for a in np.linspace(0, PI, 11)], .012, 6)
        m.rod((0, top + .13, -.82), (0, top + .1, -1.02), .012, 6)
        m('fluid', COLD); m.ball(0, top + .13, -.82, .02, 8)
    # clamps
    for i, z in enumerate((-.3, .25, .7) if m.v == 'plain' else ()):
        for s in (-1, 1):
            with m.part(f'clamp{i}{"L" if s > 0 else "R"}', (s * .36, top, z), rot=(0, 0, -s * 1.3), lag=i * .1):
                m(EDGE); m.strap([(s * .36 * math.cos(a), top + .13 * math.sin(a) ** .7, z) for a in np.linspace(0, 1.5, 9)], .07, .02, (0, 0, 1))
                m(PLAIN); m.rod((s * .36, top + .01, z - .05), (s * .36, top + .01, z + .05), .025, 8)
    m.anchor('lie', (0, top + .03, 0)); m.anchor('head', (0, top + .12, -.78))
    m.light((0, .6, 0), COLD, 2, 3)


@prop(sfx='switchThrow', **K)
def lever(m):
    """`open` throws the lever toward +Z."""
    m(PLAIN); m.exty(octo(.5, .4, .08), 0, .06, b=.01)
    m(MET); m.stack(octo(.3, .26, .06), [(.06, 1.2), (.15, 1), (.6, .8), (.7, 1.1)], caps='b', crease=.3)
    boss(m, 0, .38, .11, .09)
    for s in (-1, 1): conduit(m, [(s * .2, .05, -.12), (s * .2, .3, -.12), (s * .13, .6, -.08)], .02)
    py = .78
    # toothed quadrant
    m(PLAIN)
    for s in (-1, 1): m.extx([(.19 * math.cos(a), py + .19 * math.sin(a)) for a in np.linspace(.15, PI - .15, 13)] + [(-.1, py - .1), (.1, py - .1)], s * .05, s * .08, b=.006)
    m(EDGE); m.rod((-.11, py, 0), (.11, py, 0), .035, 12)
    if m.hi:
        for a in np.linspace(.5, PI - .5, 9): m.rod((-.05, py + .17 * math.sin(a), .17 * math.cos(a)), (.05, py + .17 * math.sin(a), .17 * math.cos(a)), .008, 5)
    with m.part('arm', (0, py, 0), rot=(.7, 0, 0)):
        with m.at(0, py, 0, rx=-.35):
            L = .51
            m(EDGE); m.taper(0, 0, 0, .05, .03, L - .1, .06, .035)
            m(PLAIN); m.cyl(0, L - .16, 0, .028, .03, 10)
            m('leather#1a1e20'); m.lathe([(.02, L - .13), (.026, L - .1), (.026, L - .02), (.02, L)], 12)
            m('fluid', COLD); m.ball(0, L + .015, 0, .025, 10)
            m.anchor('handle', (0, L - .07, 0))
    strip(m, -.06, .62, .06, .64, .125)


@prop(**K)
def workbench(m):
    """Schreber's bench for mixing memories. The worker stands at +Z."""
    top = .9
    m(PLAIN); m.exty(octo(2.4, .9, .15), top - .07, top, b=.012)
    m(EDGE); m.exty(octo(2.3, .8, .13), top, top + .005, b=0)
    m('alienplain#4a545a'); m.exty(octo(2.2, .7, .12), top + .005, top + .008, b=0)
    for s in (-1, 1):
        x = s * .85
        m(MET); m.stack(octo(.5, .7, .08), [(0, 1.05), (.08, 1.05), (.1, .95), (top - .07, .95)], x=x, crease=.3)
        with m.at(x, 0, .335):
            m(PLAIN); ribs(m, -.16, .16, .15, .45, -.005, 7)
            for i in range(3): strip(m, -.14, .55 + i * .07, .14, .575 + i * .07, -.005)
        with m.at(x, 0, -.335, ry=PI): m(PLAIN); ribs(m, -.16, .16, .15, .7, -.005, 7)
    m(MET); m.box(-.62, .3, -.3, .62, top - .07, -.2)
    m.pic('glyphs', 0, .58, -.2, .5, .45, 'f', 'lit')
    conduit(m, [(-.62, .2, 0), (-.2, .12, .05), (.2, .12, .05), (.62, .2, 0)], .035)
    conduit(m, [(-.62, .25, -.1), (0, .2, -.12), (.62, .25, -.1)], .02)
    # a sunken mixing well and a channel of light let into the top
    y = top + .008
    m(PLAIN); m.lathe([(.2, 0), (.2, .02), (.18, .03), (.16, .03), (.15, .005)], 28, 0, y, .05)
    m.disc('alienclock', 0, y + .008, .05, .155, 't', 'lit', 28)
    with m.part('mixer', (0, y, .05), spin=(0, 1.5, 0)):
        m(EDGE)
        for i in range(6):
            a = i * TAU / 6; m.cyl(.1 * math.cos(a), y + .005, .05 + .1 * math.sin(a), .012, .035, 6, caps='t')
    m('fluid', COLD)
    for s in (-1, 1):
        m.box(s * .25, y, .3, s * 1.0, y + .004, .32, b=0, skip='d')
        # racks of vials lying in channels
        m(PLAIN); m.box(s * .4, y, -.3, s * 1.0, y + .015, -.12, b=.003)
        for i in range(10 if m.hi else 5):
            x = s * (.44 + i * (.058 if m.hi else .12))
            with m.at(x, y + .028, -.28, rx=H): vial(m, 0, 0, 0, .013, .13, .7, LUME[i % 4], 6, m.hi, EDGE)
        m('fluid', COLD)
    m.pic('glyphs', -.7, y, .1, .3, .25, 't', 'lit'); boss(m, .7, y, .1, .12, 't', .02)
    for s in (-1, 1):
        conduit(m, [(s * 1.1, .1, -.3), (s * 1.16, .5, -.36), (s * 1.12, top - .1, -.3)], .03)
        m(EDGE); m.box(s * .3, y, -.05, s * .34, y + .03, .25, b=.004)
    m.anchor('top', (0, y, .05)); m.anchor('user', (0, 0, .8))
    m.light((0, 1.3, .1), COLD, 4, 4)


@prop(**K)
def podium(m):
    """The speaker stands at -Z and faces +Z."""
    m(PLAIN); m.exty(octo(.8, .6, .15), 0, .06, b=.012); m.exty(octo(.66, .5, .12), .06, .1, b=.008)
    m(MET); m.stack(octo(.5, .36, .1), [(.1, 1.15), (.25, .9), (.7, .8), (.95, 1.3, 1.3)], z=.03, crease=.3)
    boss(m, 0, .55, .18, .15, 'f', .04, True)
    for s in (-1, 1):
        m(EDGE); m.tube(spline([(s * .3, .08, .2), (s * .22, .4, .14), (s * .2, .7, .13), (s * .36, 1.05, .24)], 5), [.03, .022, .02, .03], 8)
        coilrelief(m, s * .12, .85, .2, .05, .007, 2, 'f', d=s)
    # sloping desk, high at the front
    m(PLAIN); m.extx([(-.3, .98), (.3, 1.12), (.3, 1.2), (-.3, 1.04)], -.4, .4, b=.012)
    m.extx([(-.15, .93), (.2, .93), (.28, 1.12), (-.25, 1.0)], -.3, .3)
    with m.at(0, 1.12, 0, rx=.23):
        m.pic('glyphs', 0, 0, 0, .6, .42, 't', 'lit', lift=.003)
        m(EDGE); m.box(-.38, 0, .26, .38, .03, .29)
    with m.at(0, 0, .3):
        for i in range(5): x = (i - 2) * .12; strip(m, x - .03, 1.15, x + .03, 1.17, 0)
    m(PLAIN)
    for s in (-1, 1):  # swept fins
        m.ext([(s * .2, .12), (s * .36, .1), (s * .3, .3), (s * .24, .6), (s * .3, .9), (s * .4, 1.1), (s * .3, 1.0), (s * .18, .7)], -.02, .06, b=.008)
    m.anchor('user', (0, 0, -.6)); m.anchor('top', (0, 1.13, 0))
    m.light((0, 1.4, -.1), COLD, 2, 3)


def cog(m, R, teeth, t, spokes=6, mat=MET):
    """A spoked wheel in the XY plane."""
    dep = R * .09; rim = R * .16
    out = np.array(teeth_(R, teeth if m.hi else max(8, teeth * 2 // 3), dep))
    ang = np.arctan2(out[:, 1], out[:, 0]); inn = np.c_[np.cos(ang), np.sin(ang)] * (R - dep - rim)
    Z = lambda p, z: np.c_[p, np.full(len(p), z)]
    with m.use(mat):
        m.ext(out, -t / 2, t / 2, b=0, caps='', smooth=.95)
        for sg in (-1, 1):
            n = len(out); idx = np.r_[np.arange(n), 0]
            v = np.vstack([Z(out[idx], sg * t / 2), Z(inn[idx], sg * t / 2)]); tr = gridtri(2, n + 1)
            f = np.cross(v[tr[5, 1]] - v[tr[5, 0]], v[tr[5, 2]] - v[tr[5, 0]])
            m.add(v, tr if f[2] * sg > 0 else tr[:, ::-1], (0, 0, sg), v[:, :2], lim=.01)
        m.loft([Z(inn[::4], -t / 2), Z(inn[::4], t / 2)], inside=True)
    with m.use(PLAIN):
        with m.at(rx=H):
            m.lathe([(R - dep - rim * .3, t / 2), (R - dep - rim * .4, t * .7), (R - dep - rim * .7, t * .7), (R - dep - rim * .8, t / 2)], 40)
            m.lathe([(0, -t * .8), (R * .2, -t * .8), (R * .22, -t * .6), (R * .22, t * .6), (R * .2, t * .8), (0, t * .8)], 24)
        for i in range(spokes):  # spokes swept like the arms of a spiral
            a = i / spokes * TAU
            P = [(r * math.cos(a + .5 * (r / R)), r * math.sin(a + .5 * (r / R)), 0) for r in np.linspace(R * .18, R - dep - rim + .02, 6)]
            Q = np.array(P); T = nrm(np.gradient(Q, axis=0)); N = np.c_[-T[:, 1], T[:, 0], T[:, 0] * 0]
            w = np.linspace(R * .07, R * .045, len(Q))[:, None]; zz = V(0, 0, t * .3)
            m.skin([[q + n * k + zz, q - n * k + zz, q - n * k - zz, q + n * k - zz] for q, n, k in zip(Q, N, w)], '')
    m.disc('medallion', 0, 0, t * .8, R * .19, 'f', 'relief', 24); m.disc('medallion', 0, 0, -t * .8, R * .19, 'b', 'relief', 24)


@prop(v=('plain', 'still'), sfx='machineStart', contact=0, mount='free', **K)
def gear(m):
    """A great wheel standing in the XY plane. `on` turns it; `t` turns it by hand, one unit a revolution."""
    mo = dict(spin=(0, 0, .4)) if m.v == 'plain' else dict(by='t', rot=(0, 0, -TAU))
    with m.part('wheel', (0, 1, 0), **mo):
        with m.at(0, 1, 0):
            cog(m, 1.0, 36, .18, 6)
            if m.hi:
                m(EDGE)
                for i in range(12): a = i / 12 * TAU; m.ball(.83 * math.cos(a), .83 * math.sin(a), .13, .02, 6)


@prop(v=('plain', 'valve', 'bundle'), **K)
def pipe(m):
    if m.v == 'bundle':
        for i, (x, z, r) in enumerate(((-.07, -.05, .06), (.08, -.04, .045), (0, .08, .05), (.1, .08, .025), (-.1, .08, .025))):
            m(PLAIN if i % 2 else '*alienplain#8a7a60'); m.cyl(x, 0, z, r, 3, 12, caps='')
            m(EDGE)
            for y in (.4 + i * .1, 1.5, 2.5 - i * .1): m.cyl(x, y, z, r * 1.2, .05, 12)
        m(MET)
        for y in (1.0, 2.1): m.cyl(0, y, 0, .15, .08, 8)
        return
    r = .1; m('*alienplain#6a767c'); m.cyl(0, 0, 0, r, 3, 20, caps='')
    for y in (.0, 1.0, 2.0, 2.92):
        m(PLAIN); m.lathe([(r, y), (.15, y + .01), (.15, y + .07), (r, y + .08)], 20)
        if m.hi:
            m(EDGE)
            for i in range(8): a = i / 8 * TAU; m.cyl(.128 * math.cos(a), y - .005 if y else 0, .128 * math.sin(a), .01, .09 if y < 2.9 else .085, 6)
    m(MET); m.cyl(0, 2.3, 0, .115, .4, 20)
    m(EDGE)
    if m.hi: m.coil((0, .2, 0), (0, .9, 0), r + .008, .01, 5, 4, 12)
    if m.v == 'valve':
        m(PLAIN); m.lathe([(r, 1.2), (.14, 1.28), (.14, 1.42), (r, 1.5)], 20); m.rod((0, 1.35, .1), (0, 1.35, .3), .025, 8)
        with m.part('wheel', (0, 1.35, .3), rot=(0, 0, -TAU)):
            m('paint#6a2a20')
            with m.at(0, 1.35, .3, rx=H): m.ring(0, 0, 0, .16, .015, 24, 6)
            for i in range(5): a = i / 5 * TAU; m.rod((0, 1.35, .3), (.16 * math.cos(a), 1.35 + .16 * math.sin(a), .3), .01, 5)
        with m.at(0, 1.75, .1, rx=H): m('brass'); m.cyl(0, 0, 0, .07, .04, 16)
        m.disc('gauge', 0, 1.75, .141, .06)
    else:
        m(PLAIN); m.box(-.06, 1.3, .08, .06, 1.6, .14, b=.01); strip(m, -.015, 1.35, .015, 1.55, .14)


@prop(**K)
def vialShelf(m):
    """Ranks of stored memories."""
    w, h, d = 2.0, 2.6, .4
    m(MET)
    for s in (-1, 1): m.box(s * .9, 0, -d / 2, s * 1.0, h, d / 2, b=.01)
    m.box(-.9, 0, -d / 2, .9, .4, d / 2 - .02, skip='lr'); m.box(-.9, 2.4, -d / 2, .9, h, d / 2, skip='lr')
    m('alienplain#2a3236'); m.box(-.9, .4, -d / 2, .9, 2.4, -d / 2 + .03, b=0)
    m(PLAIN); m.box(-.03, .4, -d / 2, .03, 2.4, d / 2 - .04)
    for s in (-1, 1):
        boss(m, s * .45, .2, d / 2 - .02, .13, 'f', .02)
        coilrelief(m, s * .95, 2.5, d / 2, .04, .006, 2)
    for i in range(8): x = -.7 + i * .2; strip(m, x - .06, 2.49, x + .06, 2.51, d / 2 - .005)
    rows = 7
    for j in range(rows):
        y = .4 + j * (2.0 / rows)
        m(PLAIN); m.box(-.9, y, -d / 2 + .03, .9, y + .025, d / 2 - .04, b=0, skip='lr')
        m(EDGE); m.box(-.9, y + .005, d / 2 - .04, .9, y + .02, d / 2 - .03, b=0)
        for s in (-1, 1):
            cx = s * .465
            m.pic('vialrow', cx, y + .14, -.12, .84, .2, 'f', 'lit', c='#a0b0b8')
            if m.hi and j in (2, 3, 4):
                m.pic('vialrow', cx, y + .13, -.03, .8, .18, 'f', 'lit', sub=(.1, 0, 1, 1), c='#c0d0d8')
                for i in range(12):
                    if m.rng.random() < .12: continue
                    vial(m, cx - .38 + i * .069, y + .025, .08, .02, .2, m.rng.uniform(.4, .85), LUME[(i + j) % 4], 6, j == 3, EDGE)
            else: m.pic('vialrow', cx, y + .13, .06, .84, .2, 'f', 'lit', sub=(0, 0, .9, 1))
    m.light((0, 1.4, .6), COLD, 5, 5)
