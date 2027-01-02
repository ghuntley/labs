# Small modelled detail that breaks up the outline of buildings: quoins, corbels, rafter tails,
# finials, cresting, chimney pots, merlons, rooftop plant and the seams between cast panels.
from reg import *


def quoins(m, mat, W, D, z0, z1, step=.6):
    """Alternating long and short stones up each corner, laid course on course."""
    n = int((z1 - z0) / step)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(n):
                a, b = (.95, .66) if i % 2 else (.66, .95)
                m.box(mat, sx * (W / 2 - a / 2 + .33), sy * (D / 2 - b / 2 + .33), z0 + i * step, a, b, step - .03)


def corbels(m, mat, length, x, y, z, rz=0, gap=1.2, s=1.0):
    """A row of brackets under an eave; the wall face is at y, brackets reach toward -y."""
    with m.at(x, y, z, rz):
        n = max(2, int(length / gap))
        for i in range(n):
            u = (i - (n - 1) / 2) * length / n
            m.box(mat, u, -.15 * s, -.3 * s, .22 * s, .34 * s, .3 * s)
            m.box(mat, u, -.08 * s, -.55 * s, .18 * s, .2 * s, .26 * s)


def rafters(m, mat, W, D, z, rh, over=.6, gap=1.3):
    """Tails of the rafters showing beneath both eaves of a gable roof."""
    a = math.degrees(math.atan2(rh, W / 2)); n = int(D / gap)
    for s in (-1, 1):
        with m.at(0, 0, z + rh, ry=s * a):
            L = math.hypot(W / 2, rh)
            for i in range(n + 1): m.box(mat, s * (L + over / 2 - .15), -D / 2 + i * D / n, -.14, over + .3, .1, .14)


def barge(m, mat, W, D, z, rh, over=.6, t=.3):
    """Boards edging the gable ends, crossing above the ridge."""
    a = math.degrees(math.atan2(rh, W / 2)); L = math.hypot(W / 2, rh) + over
    for e in (-1, 1):
        for s in (-1, 1):
            with m.at(0, e * (D / 2 + over + .03), z + rh, ry=s * a): m.box(mat, s * (L / 2 - .35), 0, -.08, L + .7, .08, t + .14)


def finial(m, x, y, z, h=1.4, mat=None):
    mat = mat or IRONM
    m.rod(mat, (x, y, z - .2), (x, y, z + h), .05 * h, .01, 5)
    m.ball(mat, x, y, z + h * .35, .11 * h, sub=1)
    m.box(mat, x, y, z + h * .62, .5 * h, .03, .03)


def cresting(m, x, y, z, length, gap=1.1, h=.45, mat=None, rz=0):
    with m.at(x, y, z, rz):
        mat = mat or IRONM; n = int(length / gap)
        for i in range(n + 1): m.spike(mat, (0, -length / 2 + i * length / n, 0), (0, -length / 2 + i * length / n, h * (1.4 if i % 3 == 0 else 1)), .06, 3)
        m.box(mat, 0, 0, h * .45, .03, length, .03)


def pots(m, x, y, z, n=2):
    for i in range(n):
        u = (i - (n - 1) / 2) * .5
        m.cyl(M('red', '#c8a090', .4), x + u, y, z, .17, .6 + .15 * (i % 2), .13, 6)


def machicolation(m, mat, R, z, n=16, s=1.0):
    for i in range(n):
        with m.at(rz=i / n * 360):
            m.box(mat, 0, -R - .1 * s, z - .9 * s, .35 * s, .5 * s, .9 * s, top=(1, 1.6))


def sign(m, x, y, z, c='#7a2a24'):
    """A hanging trade sign on an iron arm."""
    with m.at(x, y, z):
        m.box(IRONM, 0, -.6, 0, .05, 1.2, .05); m.beam(IRONM, (0, 0, -.5), (0, -.7, 0), .04)
        m.box(WOOD, 0, -.7, -.75, .06, .7, .55, .01); m.cyl(plain(c), -.045, -.7, -.47, .18, .09, n=10, ry=90)
        for u in (-.45, -.95): m.box(IRONM, 0, u, -.2, .02, .02, .2)


def shutters(m, x, y, z, w=.8, h=1.5, rz=0, mat=None):
    with m.at(x, y, z, rz):
        for s in (-1, 1):
            with m.at(s * (w / 2 + .2), -.22, 0, s * 20): m.box(mat or M('planks', '#6a5040'), s * w / 4, 0, 0, w / 2, .05, h)


def plant(m, r, W, D, z, n=4):
    """Vents, tanks and masts on a flat roof."""
    for i in range(n):
        x, y = r.uniform(-W * .35, W * .35), r.uniform(-D * .35, D * .35); k = r.random()
        if k < .4: m.box(PLATE, x, y, z, r.uniform(1.2, 2.5), r.uniform(1, 2), r.uniform(.8, 1.6), .05); m.cyl(IRONM, x, y, z + 1, .3, 1.4, n=8)
        elif k < .7:
            for q in range(3): m.rod(IRONM, (x + math.cos(q * 2.1), y + math.sin(q * 2.1), z), (x + math.cos(q * 2.1), y + math.sin(q * 2.1), z + 1.5), .08, n=5)
            m.cyl(IRON, x, y, z + 1.5, 1.3, 2.2, n=12); m.cyl(IRON, x, y, z + 3.7, 1.4, .6, .1, 12)
        else:
            h = r.uniform(5, 10); m.rod(IRONM, (x, y, z), (x, y, z + h), .08, .03, 5)
            for q in range(3): m.box(IRONM, x, y, z + h * (.6 + q * .13), 1.6 - q * .4, .05, .05)


def flues(m, r, W, D, z, rh, n=3):
    """Stovepipes and louvred vents through a pitched roof."""
    for i in range(n):
        s = r.choice((-1, 1)); u = r.uniform(.3, .7); x = s * W / 2 * u; y = r.uniform(-D * .4, D * .4); base = z + rh * (1 - u)
        if r.random() < .6:
            h = r.uniform(1.5, 3.5); m.cyl(IRONM, x, y, base - 1, .18, h + 1, n=8); m.cyl(IRONM, x, y, base + h + .15, .35, .25, .02, 8)
        else:
            m.box(PLATE, x, y, base - 1.5, 1.4, 1.8, 2.8, .04); m.gable(IRON, x, y, base + 1.3, 1.4, 1.8, .6, .15, .08, PLATE)


def joints(m, mat, W, D, z0, z1, bays=(3.0, 4.0), lift=4.0, t=.12):
    """Raised cover strips over the joints between cast wall panels, falling between the windows."""
    for (L, off, rz, bay) in ((W, D / 2, 0, bays[0]), (W, D / 2, 180, bays[0]), (D, W / 2, 90, bays[1]), (D, W / 2, -90, bays[1])):
        with m.at(rz=rz):
            n = int(L // bay)
            for i in range(n + 1):
                u = (i - n / 2) * bay
                if abs(u) < L / 2 - .5: m.box(mat, u, -off - t / 2 + .02, z0, .22, t, z1 - z0)
            k = 1
            while z0 + k * lift < z1 - 1: m.box(mat, 0, -off - t / 2 + .02, z0 + k * lift, L, t, .25); k += 1


def downpipe(m, x, y, z0, z1):
    m.cyl(IRONM, x, y, z0, .07, z1 - z0, n=6)
    for k in range(int((z1 - z0) / 2.5)): m.box(IRONM, x, y, z0 + 1 + k * 2.5, .2, .2, .06)


def _optional(f):
    def g(m, *a, **k):
        with m.detail(): return f(m, *a, **k)
    return g


for _n, _f in list(globals().items()):
    if callable(_f) and getattr(_f, '__module__', '') == __name__ and _n != '_optional': globals()[_n] = _optional(_f)
