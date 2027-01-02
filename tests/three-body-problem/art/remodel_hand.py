"""Remodelled small props: the things on desks and tables that the camera comes close to, and what people hold."""
import math, random
import numpy as np
from craft import *

REG = Registry()


def model(name=None, ao=.5, lod=.02, grain=4):
    """Small things carry finer grain than furniture."""
    def deco(f):
        def run(m): m.opts['grain'] = grain; f(m)
        run.__name__ = f.__name__; REG.model(name, ao, lod)(run); return f
    return deco


def curve(pts, n=3): return [tuple(p) for p in spline(pts, n)]


def oval(a, b, n=8): return [(a * math.cos(t), b * math.sin(t)) for t in np.linspace(0, TAU, n, endpoint=False)]


def disc(m, mat, c, r, n=24, tile=None, dome=0, rings=1, **k):
    """A flat or domed round face looking up, with a tile laid across it."""
    a = np.linspace(0, TAU, n, endpoint=False); V = [(0, dome, 0)]; uv = [(.5, .5)]
    for j in range(1, rings + 1):
        t = j / rings
        for q in a: V.append((math.cos(q) * r * t, dome * (1 - t * t), -math.sin(q) * r * t)); uv.append((.5 + .5 * t * math.cos(q), .5 + .5 * t * math.sin(q)))
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    for j in range(rings - 1):
        o = 1 + j * n; F += [(o + i, o + n + i, o + n + (i + 1) % n, o + (i + 1) % n) for i in range(n)]
    return m.mesh(mat, V, F, uv if tile else None, tile, mx=M(c), smooth=80, **k)


def sheet(m, tile, c, w, d, ry=0, curl=.006, wave=.0015, seed=0, n=(7, 9), mat='decal', sub=None, tint=None, corner=None):
    """A loose sheet of paper, its head toward -z, lifting at one corner."""
    rr = random.Random(seed); cx, cz = corner or (rr.choice((0, 1)), rr.choice((0, 1))); ph = rr.uniform(0, 6)
    u, v = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]))
    k = np.clip(1 - np.hypot(u - cx, v - cz) / .6, 0, 1) ** 2
    y = curl * k + wave * (1 + np.sin(u * 3 + v * 2 + ph)) * .5 + wave * .5 * np.sin(v * math.pi)
    P = np.stack([(u - .5) * w, y, (.5 - v) * d], -1)
    return surf(m, mat, P, uv=np.stack([u, v], -1) if tile else None, tile=tile, sub=sub, mx=M(c, (0, ry, 0)), smooth=80, tint=tint, two=True)


def stack(m, c, w, h, d, ry=0, mat='oldpaper', n=5, seed=0, jit=.003):
    """A block of paper whose edges show separate gatherings."""
    rr = random.Random(seed)
    with at(m, *c, ry=ry):
        for i in range(n):
            t = h / n; ob = m.box(mat, (rr.uniform(-jit, jit), t * (i + .5), rr.uniform(-jit, jit)), (w, t * .96, d), 0, rot=(0, rr.uniform(-.8, .8), 0))
            m.tint(ob, rr.uniform(.82, 1.02))
        m.decal('pages', (0, h / 2, d / 2 + jit), w * .99, h, '+z', lift=.0005); m.decal('pages', (w / 2 + jit, h / 2, 0), d * .99, h, '+x', lift=.0005)


def pen(m, c, ry=0, mat='bakelite', L=.135):
    with at(m, *c, ry=ry):
        R = lambda mt, prof: revolve(m, mt, prof, n=10, rot=(0, 0, -90))
        R(mat, [(0, -L / 2), (.004, -L / 2 + .004), (.0055, -L * .1), (.0055, L * .25), (.004, L * .4), (0, L / 2)])
        R('gilt', [(.0057, L * .22), (.0057, L * .25)]); m.box('gilt', (-L * .25, .006, 0), (L * .3, .0015, .003), 0)


def clip(m, c, ry=0):
    with at(m, *c, ry=ry), fine(m):
        p = [(-.003, 0, .008), (-.003, 0, -.01), (.003, 0, -.01), (.003, 0, .014), (-.005, 0, .014), (-.005, 0, -.014), (.005, 0, -.014), (.005, 0, .004)]
        pipe(m, 'steel', p, .0006, 4, bend=.003, seg=2)


# ---------------------------------------------------------------- tea things
@model()
def mug(m):  # an enamelled tin mug with a blue rolled rim
    r = .041
    revolve(m, 'enamelw', [(0, .002), (r - .006, .002), (r - .004, 0), (r - .002, .001), (r, .006)], n=32)
    revolve(m, 'enamelw', [(r, .006), (r, .05), (r + .0005, .097)], n=32, tile='h_enamel', a0=math.pi / 2, wear=0)
    revolve(m, 'cobalt', [(r + .0005, .096), (r + .0025, .098), (r + .0025, .1), (r, .1015), (r - .0025, .1), (r - .0025, .097)], n=32, smooth=80)
    revolve(m, 'enamelw', [(r - .0025, .097), (r - .0025, .01), (r - .008, .006), (0, .006)], n=32, tint=np.repeat([1, .8, .7, .7], 32))
    disc(m, 'decal', (0, .082, 0), r - .0024, 32, 'h_tea')
    path = spline([(r - .002, .084, 0), (r + .018, .086, 0), (r + .03, .074, 0), (r + .029, .04, 0), (r + .016, .026, 0), (r - .002, .024, 0)], 4)
    sweep(m, 'enamelw', path, oval(.0045, .008, 8), up=(0, 0, 1), smooth=80)


def cup(m, c, seed=0, tea=True):
    with at(m, *c, ry=seed * 70):
        prof = curve([(.017, .006), (.024, .012), (.03, .026), (.033, .04), (.035, .046)], 2)
        revolve(m, 'porcelain', [(0, .003), (.014, .003), (.015, 0), (.017, 0), (.017, .006)], n=20)
        revolve(m, 'porcelain', prof, n=20, tile='h_china', sub=(0, 0, .5, 1), wear=0, smooth=80)
        revolve(m, 'porcelain', [(.035, .046), (.034, .0475), (.0325, .046), (.03, .038), (.027, .026), (.02, .014), (0, .01)], n=20, smooth=80)
        if tea: disc(m, 'decal', (0, .037, 0), .0298, 20, 'h_tea', sub=(.1, .1, .8, .8))


@model()
def teapot(m):  # blue and white porcelain with three cups
    body = curve([(.045, .008), (.066, .022), (.08, .05), (.078, .075), (.064, .098), (.044, .108)], 3)
    revolve(m, 'porcelain', [(0, .004), (.04, .004), (.041, 0), (.045, 0), (.045, .008)], n=36)
    revolve(m, 'porcelain', body, n=36, tile='h_china', a0=math.pi / 2, wear=0, smooth=80)
    revolve(m, 'porcelain', [(.044, .108), (.043, .114), (.04, .114)], n=36)
    revolve(m, 'porcelain', curve([(.042, .112), (.036, .12), (.02, .126), (.008, .128)], 2), n=36, tile='h_china', sub=(0, .1, 1, .5), wear=0, smooth=80)
    revolve(m, 'cobalt', curve([(.008, .127), (.006, .132), (.011, .138), (.008, .144), (0, .146)], 2), n=14, smooth=80)
    # spout
    sp = spline([(.06, .04, 0), (.09, .05, 0), (.108, .075, 0), (.122, .098, 0), (.134, .108, 0)], 4)
    sc = np.interp(np.linspace(0, 1, len(sp)), [0, .3, .8, 1], [1, .62, .4, .45])
    sweep(m, 'porcelain', sp, circle(.022, 12), scale=sc, smooth=80, caps=False)
    d = sp[-1] - sp[-2]; d /= np.linalg.norm(d); m.cyl('void', sp[-1] - d * .006, sp[-1] - d * .004, .0085, n=10)
    hp = spline([(-.066, .088, 0), (-.1, .1, 0), (-.124, .082, 0), (-.118, .05, 0), (-.095, .032, 0), (-.066, .03, 0)], 4)
    sweep(m, 'porcelain', hp, oval(.0065, .008, 8), up=(0, 0, 1), smooth=80)
    for i, (x, z) in enumerate(((.2, .12), (-.15, .16), (.05, .22))): cup(m, (x, 0, z), i)


@model()
def thermos(m):  # a printed tin vacuum flask with an aluminium shoulder and a cork
    r = .064
    revolve(m, 'alu', [(0, 0), (r - .004, 0), (r + .002, .003), (r + .002, .018), (r, .02)], n=32)
    revolve(m, 'enamelw', [(r, .02), (r, .15), (r, .275)], n=32, tile='h_flask', a0=math.pi, wear=0)
    revolve(m, 'alu', curve([(r, .275), (r + .002, .28), (r - .004, .295), (.045, .322), (.032, .335), (.03, .35)], 2) + [(.033, .352), (.033, .358), (.026, .36)], n=32, smooth=60)
    revolve(m, 'cork', [(.022, .355), (.024, .37), (.026, .385), (.022, .39), (0, .391)], n=16, wear=0)
    path = spline([(r - .002, .25, 0), (r + .025, .25, 0), (r + .04, .23, 0), (r + .04, .12, 0), (r + .025, .095, 0), (r - .002, .09, 0)], 4)
    sweep(m, 'alu', path, rect(.004, .016, .0015), up=(0, 0, 1), smooth=50)
    sweep(m, 'bakelite', [(r + .04, .13, 0), (r + .04, .22, 0)], oval(.007, .011, 10), up=(0, 0, 1), smooth=80)
    with fine(m):
        for y in (.25, .09): m.box('alu', (r, y, 0), (.006, .025, .024), .002, seg=1)


# ---------------------------------------------------------------- paper
@model(ao=.4)
def papers(m):  # a working pile of files and loose sheets
    stack(m, (0, 0, 0), .21, .014, .29, -4, seed=1)
    m.box('kraft', (.006, .015, .004), (.225, .002, .305), 0, rot=(0, 3, 0))
    stack(m, (.004, .016, 0), .21, .01, .29, 3, 'paper', 4, seed=2)
    m.box('kraft', (.006, .027, .004), (.225, .002, .305), 0, rot=(0, 4, 0))
    stack(m, (-.006, .028, .004), .21, .012, .29, -8, seed=3)
    sheet(m, 'h_data', (.012, .0405, -.006), .21, .29, 6, .003, seed=4)
    sheet(m, 'h_hand', (-.012, .043, .008), .21, .29, -12, .004, seed=5)
    sheet(m, 'h_doc', (.004, .046, .002), .21, .29, -2, .008, seed=6, corner=(1, 0))
    clip(m, (-.07, .049, -.13), -2)
    with fine(m): pen(m, (.04, .054, .05), 60, 'book1')


@model(ao=.3)
def folder(m):  # a kraft archive folder tied with string
    w, d = .235, .315
    m.box('kraft', (0, .0012, 0), (w, .0024, d), 0)
    stack(m, (.006, .0024, .002), w - .02, .007, d - .02, 1.2, 'paper', 3, 7, .002)
    sheet(m, 'h_data', (.014, .0095, .006), w - .025, d - .025, 2.5, .001, .0005, 8, (3, 3))
    # rounded spine
    sweep(m, 'kraft', [(-w / 2, .007, -d / 2), (-w / 2, .007, d / 2)], [(math.cos(a) * .004, math.sin(a) * .007) for a in np.linspace(-math.pi / 2, math.pi / 2, 7)], up=(0, 1, 0), two=True)
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 9))
    y = .0125 + .003 * u ** 2 + .004 * np.clip(1 - np.hypot(1 - u, v) / .4, 0, 1) ** 2
    P = np.stack([(u - .5) * w, y, (.5 - v) * d], -1)
    surf(m, 'decal', P, uv=np.stack([u, v], -1), tile='h_file', smooth=80)
    surf(m, 'kraft', P[:, ::-1] - (0, .0012, 0), smooth=80)
    with fine(m):
        # string wound round two buttons
        for x in (.07, .1):
            disc(m, 'ivory', (x, .0162, .02), .011, 14, tint=.8)
        t = np.linspace(0, TAU * 2, 40); P = np.stack([.085 + .026 * np.sin(t), .0168 + t * .0001, .02 + .008 * np.sin(2 * t)], 1)
        sweep(m, 'linen', P, circle(.0008, 4), caps=False)
        sweep(m, 'linen', spline([(.1, .017, .02), (.12, .016, .04), (.135, .004, .06), (.15, .001, .05)], 4), circle(.0008, 4), caps=False)


@model(ao=.3)
def book(m):  # a cloth-bound hardback, spine toward -x
    w, t, d, b = .15, .036, .22, .0035
    for y in (b / 2, t - b / 2): slab(m, 'binding', (.002, y, 0), w - .004, d, b, .004, .0012, 3)
    m.decal('h_cover', (.002, t, 0), w - .01, d - .006, '+y', mat='binding', lift=.0004)
    # rounded spine
    sec = [(.006, -t / 2), (0, -t / 2 + .002), (-.004, -t / 4), (-.005, 0), (-.004, t / 4), (0, t / 2 - .002), (.006, t / 2)]
    R = np.array([[(-w / 2 + 0.006 + x, t / 2 + y, z) for x, y in sec] for z in (-d / 2, d / 2)])
    surf(m, 'binding', R, two=True, smooth=80)
    with fine(m):
        for z in (-.07, -.03, .03, .07): surf(m, 'binding', np.array([[(-w / 2 + .005 + x * 1.3, t / 2 + y * .98, z + o) for x, y in sec[1:-1]] for o in (-.003, .003)]), two=True, tint=.8)
    # page block with a hollowed fore-edge
    x0, x1, z0 = -w / 2 + .006, w / 2 - .005, d / 2 - .005
    ys = np.linspace(b, t - b, 5); xs = x1 - .003 * np.sin(np.linspace(0, math.pi, 5))
    P = np.array([[(x, y, z) for z in (z0, -z0)] for x, y in zip(xs, ys)])
    surf(m, 'decal', P, tile='pages', smooth=80)
    for s in (1, -1):
        Q = np.array([[(x0 if s > 0 else x, y, s * z0), (x if s > 0 else x0, y, s * z0)] for x, y in zip(xs, ys)])
        surf(m, 'decal', Q, tile='pages', smooth=0)
    m.box('oldpaper', (0, t / 2, 0), (w - .02, t - 2 * b, d - .012), 0)
    with fine(m): cloth(m, 'velvet', lambda u, v: np.stack([.01 + u * .006 + v * .01, t * .6 * (1 - v) ** 2 + .001, z0 - .002 + v * .03], -1), 2, 5)


@model(ao=.3)
def birchbook(m):  # a notebook bound in birch bark and stitched along the spine
    w, t, d = .16, .024, .22; rr = random.Random(3)
    for i in range(6):
        m.tint(m.box('oldpaper', (.003 + rr.uniform(-.002, .002), .004 + i * .0032, rr.uniform(-.002, .002)), (w - .012, .003, d - .012), 0, rot=(0, rr.uniform(-1.5, 1.5), 0)), rr.uniform(.85, 1.05))
    m.box('birch', (0, .0015, 0), (w, .003, d), .001, seg=1)
    u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 11))
    y = t - .002 + .006 * u ** 3 * (.6 + .4 * np.sin(v * 5)) + .001 * np.sin(u * 9 + v * 7)
    P = np.stack([(u - .5) * w, y, (.5 - v) * d], -1)
    surf(m, 'decal', P, uv=np.stack([u, v], -1), tile='h_birch', smooth=80, wear=0)
    surf(m, 'birch', P[:, ::-1] - (0, .002, 0), tint=.7)
    m.box('birch', (-w / 2 + .001, t / 2 - .001, 0), (.003, t - .002, d), .001, seg=1)
    for z in (-.08, -.027, .027, .08):
        pipe(m, 'rope', [(-w / 2 + .018, .0005, z), (-w / 2 - .0015, .0005, z), (-w / 2 - .0015, t - .0005, z), (-w / 2 + .018, t - .0005, z)], .0013, 5, bend=.002, seg=2)
    m.cyl('rope', (-w / 2 + .018, t - .0005, -.08), (-w / 2 + .018, t - .0005, .08), .0012, n=5)


@model(ao=.3)
def scroll(m):  # a handscroll opened between its rollers
    u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 5))
    e = np.abs(u - .5) * 2; y = .003 + .018 * ss(.75, 1, e) ** 2 + .0015 * np.sin(u * 14) * (1 - e)
    P = np.stack([(u - .5) * .5, y, (.5 - v) * .3], -1)
    surf(m, 'decal', P, uv=np.stack([u, v], -1), tile='h_scroll', smooth=80, two=True)
    for s, r in ((1, .016), (-1, .022)):
        c = (s * .258, r, 0)
        revolve(m, 'oldpaper', [(0, -.15), (r, -.15), (r, .15), (0, .15)], c, 16, (90, 0, 0), wob=lambda A, T: 1 + .03 * A / TAU)
        revolve(m, 'rosewood', [(0, -.18), (.008, -.18), (.009, -.15), (.009, .15), (.008, .18), (0, .18)], c, 10, (90, 0, 0))
        for k in (1, -1): revolve(m, 'jade', [(0, 0), (.011, 0), (.013, .012), (.01, .022), (0, .024)], (s * .258, r, k * .165), 12, (90 * k, 0, 0))


# ---------------------------------------------------------------- desk machines
@model(ao=.5)
def rotary(m):  # a bakelite desk telephone
    B = 'bakelite'
    # body: a rounded wedge rising toward the cradle
    def ring(y, hx, z0, z1, r):
        return [(x, y, z + (z0 + z1) / 2) for x, z in rrect(hx, (z1 - z0) / 2, r, 5)]
    R = np.array([ring(0, .092, -.095, .095, .03), ring(.006, .1, -.1, .1, .035), ring(.02, .1, -.1, .1, .035), ring(.028, .096, -.097, .097, .035),
                  ring(.05, .09, -.09, .075, .035), ring(.075, .08, -.08, .04, .03), ring(.092, .07, -.072, .01, .025), ring(.098, .062, -.066, 0, .02)])
    surf(m, B, R, wrap=True, caps=True, recalc=True, smooth=60)
    # cradle horns
    for s in (1, -1):
        for z in (-.058, -.012): m.box(B, (s * .045, .106, z), (.016, .026, .012), .005, seg=2)
        m.cyl('ivory', (s * .045, .096, -.035), (s * .045, .108, -.035), .005, n=8)
    # dial on the sloping front
    with at(m, 0, .066, .058, rx=52):
        revolve(m, B, [(.05, -.02), (.05, .004), (.047, .008), (.044, .008)], n=32)
        disc(m, 'decal', (0, .008, 0), .045, 32, 'h_dial')
        # finger wheel: a rim and spokes between the holes
        revolve(m, 'chrome', [(.045, .008), (.045, .013), (.041, .014), (.04, .012)], n=32)
        revolve(m, 'chrome', [(.022, .012), (.022, .014), (.018, .0145), (.018, .013)], n=24)
        with fine(m):
            for i in range(11):
                a = math.radians(-15 - i * 30); c, s_ = math.cos(a), math.sin(a)
                rod(m, 'chrome', (c * .021, .013, s_ * .021), (c * .041, .013, s_ * .041), .004, .002)
        revolve(m, 'chrome', [(.031 - .009, .0115), (.031 - .009, .0125)], n=24, two=True)
        a = math.radians(35); rod(m, 'chrome', (math.cos(a) * .026, .018, math.sin(a) * .026), (math.cos(a) * .05, .016, math.sin(a) * .05), .006, .003)
        m.cyl('chrome', (math.cos(a) * .048, .006, math.sin(a) * .048), (math.cos(a) * .048, .017, math.sin(a) * .048), .003, n=6)
    # handset
    hp = spline([(-.1, .112, -.035), (-.07, .132, -.035), (0, .138, -.035), (.07, .132, -.035), (.1, .112, -.035)], 4)
    sweep(m, B, hp, oval(.011, .015, 10), up=(0, 0, 1), scale=1 + .3 * np.abs(np.linspace(-1, 1, len(hp))) ** 3, smooth=80)
    for s in (1, -1):
        revolve(m, B, [(0, 0), (.026, 0), (.03, .004), (.03, .014), (.024, .026), (.014, .034), (0, .036)], (s * .102, .094, -.035), 20, (0, 0, s * 12), smooth=70)
    # coiled cord
    path = spline([(-.11, .1, -.035), (-.13, .06, -.04), (-.135, .012, -.02), (-.128, .008, .05), (-.108, .008, .095), (-.095, .02, .06)], 40)
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    A = np.cross(T, (0, 1, .3)); A /= np.linalg.norm(A, axis=1, keepdims=True); C = np.cross(T, A); ph = np.arange(len(path)) * TAU / 6
    sweep(m, 'cable', path + (A * np.cos(ph)[:, None] + C * np.sin(ph)[:, None]) * .0035, circle(.0022, 4), smooth=90, caps=False)


@model(ao=.4, grain=6)
def camera(m):  # a mechanical rangefinder camera
    L = .069; D = .017
    def body(mat, y0, y1, g=0):
        o = np.array(rrect(L + g, D + g, .012, 6)); e = .0015
        R = [np.column_stack([o[:, 0] * k, np.full(len(o), y), o[:, 1] * (k * 3 - 2)]) for y, k in ((y0, .985), (y0 + e, 1), (y1 - e, 1), (y1, .985))]
        surf(m, mat, np.array(R), wrap=True, caps=True, recalc=True, smooth=50)
    body('chrome', 0, .008); body('rubber', .008, .058, -.0005); body('chrome', .058, .08)
    # windows
    m.box('trim', (-.045, .069, D), (.022, .015, .002), .001, seg=1); m.box('visor', (-.045, .069, D + .0012), (.018, .011, .001), 0)
    m.box('frost', (-.016, .069, D + .0005), (.018, .012, .001), 0); m.tint(m.parts['body'][-1][0], .5)
    m.box('visor', (.012, .069, D + .0005), (.01, .011, .001), 0)
    m.box('visor', (-.045, .069, -D - .0005), (.014, .01, .001), 0)
    # top controls
    revolve(m, 'chrome', [(.011, .08), (.011, .088), (.01, .089), (0, .089)], (.035, 0, 0), 20, wob=lambda A, T: 1 + .04 * np.sin(A * 10))
    revolve(m, 'chrome', [(.005, .08), (.005, .085), (.003, .086), (0, .086)], (.052, 0, .004), 10)
    revolve(m, 'chrome', [(.01, .08), (.01, .087), (.009, .088), (0, .088)], (-.052, 0, 0), 16)
    m.box('chrome', (-.01, .0815, 0), (.02, .003, .018), .0005, seg=1)
    rod(m, 'chrome', (.05, .083, -.005), (.025, .083, -.022), .006, .003)
    # lens
    with at(m, .004, .036, D, rx=90):
        revolve(m, 'chrome', [(.027, 0), (.027, .006), (.024, .008)], n=28)
        revolve(m, 'black', [(.024, .008), (.026, .01), (.026, .022), (.024, .024)], n=40, wob=lambda A, T: 1 + .025 * np.sin(A * 20))
        revolve(m, 'chrome', [(.024, .024), (.025, .026), (.025, .034), (.023, .036)], n=28)
        revolve(m, 'black', [(.023, .036), (.024, .038), (.024, .05), (.021, .05), (.02, .046)], n=28)
        disc(m, 'decal', (0, .046, 0), .0205, 24, 'h_lens', dome=.002, rings=3)
        m.box('chrome', (-.028, .016, .012), (.012, .006, .006), .002, seg=1)
    with fine(m):
        for s in (1, -1): m.ring('chrome', (s * (L + .002), .062, 0), .004, .0012, 'z', 8, 4)


@model(ao=.4)
def radio(m):  # a handheld transceiver
    m.box('trim', (0, 0, 0), (.058, .13, .034), .007, seg=3)
    m.box('rubber', (0, -.035, -.004), (.06, .06, .03), .006, seg=2)
    m.decal('h_radio', (0, .002, .017), .046, .1, lift=.0006)
    revolve(m, 'rubber', [(.008, .064), (.008, .08), (.006, .085), (.005, .19), (.004, .2), (0, .2)], (.016, 0, 0), 10)
    revolve(m, 'rubber', [(.008, .064), (.008, .08), (.007, .082), (0, .082)], (-.014, 0, 0), 16, wob=lambda A, T: 1 + .08 * np.sin(A * 8))
    m.cyl('lred', (.002, .064, .008), (.002, .068, .008), .0025, n=8)
    m.box('rubber', (-.031, .02, 0), (.006, .035, .016), .002, seg=1)
    m.box('dark', (0, 0, -.022), (.03, .08, .004), .001, seg=1)


@model(ao=.5, grain=2)
def vsuit(m):  # a panoramic viewing helmet
    # shell: an egg cut away at the neck
    n = 36; a = np.linspace(0, TAU, n, endpoint=False); t = np.linspace(0, 1, 16)
    A, T = np.meshgrid(a, t); el = -.75 + T * (math.pi / 2 + .75)
    front = np.cos(A); R = np.cos(el)
    X = np.sin(A) * R * .118; Z = front * R * (.135 + .012 * np.clip(front, 0, 1)); Y = .135 + np.sin(el) * .125
    P = np.stack([X, Y, Z], -1)
    surf(m, 'vshell', P, wrap=True, smooth=80, wear=0)
    surf(m, 'trim', (P[:3] * [.97, 1, .97])[::-1], wrap=True, smooth=80)
    # wraparound visor
    def band(a0, a1, e0, e1, k, nu=24, nv=6):
        A, E = np.meshgrid(np.linspace(a0, a1, nu), np.linspace(e0, e1, nv)); f = np.cos(A); R = np.cos(E)
        return np.stack([np.sin(A) * R * .118 * k, .135 + np.sin(E) * .125 * k, f * R * (.135 + .012 * np.clip(f, 0, 1)) * k], -1)
    surf(m, 'trim', band(-1.35, 1.35, -.28, .36, 1.012), smooth=80)
    surf(m, 'visor', band(-1.28, 1.28, -.23, .31, 1.025), smooth=80)
    surf(m, 'dimcyan', band(-.9, .9, .22, .26, 1.03, 16, 2), smooth=80)
    # seam over the crown, ear pods, neck ring
    arc = [(0, .135 + math.sin(e) * .127, math.cos(e) * (.137 + .012 * max(0, math.cos(e)))) for e in np.linspace(.4, 3.6, 20)]
    sweep(m, 'trim', arc, rect(.012, .004, .001))
    for s in (1, -1):
        revolve(m, 'trim', [(.045, 0), (.045, .012), (.038, .02), (0, .022)], (s * .105, .12, -.01), 20, (0, 0, -90 * s))
        revolve(m, 'alu', [(.03, .021), (.03, .024), (0, .025)], (s * .105, .12, -.01), 20, (0, 0, -90 * s))
    revolve(m, 'rubber', [(.06, 0), (.085, 0), (.092, .012), (.09, .035), (.085, .055), (.07, .055)], n=32, smooth=80)
    with fine(m):
        for i in range(5): m.box('trim', (0, .17 + i * .012, -.128 + i * .004), (.06, .005, .01), 0, rot=(-20, 0, 0))
        sweep(m, 'cable', spline([(0, .08, -.12), (0, .03, -.16), (.04, .006, -.18), (.1, .006, -.17)], 5), circle(.006, 6))


@model(ao=.4, grain=3)
def goggles(m):  # the 3K viewing goggles in their open case
    slab(m, 'trim', (0, .018, 0), .3, .2, .036, .02, .006)
    m.box('wool', (0, .036, 0), (.27, .004, .17), 0); m.tint(m.parts['body'][-1][0], .35)
    for s in (1, -1):
        m.box('steel', (s * .08, .025, .101), (.03, .02, .006), .002, seg=1)
        with at(m, s * .042, .075, -.01, rx=90):
            revolve(m, 'crinkle', [(0, -.05), (.03, -.05), (.036, -.04), (.034, 0), (.036, .05), (.04, .06), (.04, .072), (.034, .072), (.033, .064)], n=24)
            revolve(m, 'rubber', [(.036, .01), (.039, .015), (.039, .035), (.036, .04)], n=32, wob=lambda A, T: 1 + .03 * np.sin(A * 16))
            disc(m, 'decal', (0, .065, 0), .034, 24, 'h_lens', dome=.004, rings=3, tint=(2, .5, .5))
            m.ring('dimred', (0, .066, 0), .031, .0015, n=24, k=4)
    m.box('crinkle', (0, .08, 0), (.05, .03, .05), .008, seg=2); m.cyl('steel', (0, .095, 0), (0, .105, 0), .01, n=12)
    m.box('crinkle', (0, .075, -.06), (.15, .06, .02), .008, seg=2)
    sweep(m, 'cable', spline([(-.07, .07, -.07), (-.12, .045, -.07), (-.13, .042, .02), (-.1, .042, .07)], 5), rect(.02, .004), up=(0, 1, 0))


# ---------------------------------------------------------------- older things
@model(ao=.4)
def oilamp(m):  # a kerosene lamp
    revolve(m, 'brass2', curve([(0, 0), (.06, 0), (.062, .008), (.04, .02), (.03, .03), (.06, .05), (.068, .07), (.055, .09), (.028, .1)], 2), n=28, smooth=70)
    revolve(m, 'brass', [(.028, .1), (.03, .105), (.026, .115), (.036, .125), (.034, .135)], n=24, wob=lambda A, T: 1 + .05 * np.sin(A * 12) * (T > .6))
    m.cyl('brass', (.02, .112, 0), (.05, .112, 0), .003, n=6); m.cyl('brass', (.05, .112, 0), (.054, .112, 0), .01, n=12)
    chim = curve([(.03, .13), (.045, .155), (.05, .185), (.04, .225), (.026, .265), (.024, .32)], 3)
    revolve(m, 'lit', chim, n=28, tile='h_lamp', a0=-math.pi / 2, smooth=80)
    revolve(m, 'soot', [(.024, .32), (.022, .32), (.022, .3), (0, .3)], n=20)
    with fine(m):
        for i in range(4):
            a = i / 4 * TAU + .4; sweep(m, 'brass', [(math.sin(a) * r, y, math.cos(a) * r) for r, y in ((.034, .13), (.047, .155), (.052, .17))], circle(.0015, 4))


@model(ao=.4, grain=2)
def hourglass(m):
    for y, s in ((0, 1), (.53, -1)):
        prof = [(0, 0), (.135, 0), (.14, .006), (.14, .018), (.13, .024), (.128, .032), (0, .032)]
        revolve(m, 'walnut', [(r, y + s * h) for r, h in (prof if s > 0 else prof[::-1])], n=36)
    for i in range(3):
        a = i / 3 * TAU + .5; turned(m, 'walnut', (math.sin(a) * .118, .03, math.cos(a) * .118), .47, .014, 'baluster', 10)
    glass = curve([(.02, .032), (.08, .045), (.1, .09), (.095, .15), (.06, .21), (.016, .255), (.012, .265)], 3)
    full = glass + [(r, .53 - y) for r, y in glass[::-1]][1:]
    rad = lambda y: np.interp(y, [p[1] for p in full], [p[0] for p in full])
    # The material is opaque, so the glass is one shell: sand shows where it lies against the wall and the empty part mirrors the room.
    def wall(mat, y0, y1, n=8, **k): revolve(m, mat, [(rad(y), y) for y in np.linspace(y0, y1, n)], n=32, smooth=80, wear=0, **k)
    wall('sand', .034, .17); wall('smoked', .17, .268, 10, tint=np.repeat(np.linspace(.8, 1.1, 10), 32)); wall('sand', .268, .36); wall('smoked', .36, .497, 10, tint=np.repeat(np.linspace(.9, 1.2, 10), 32))
    revolve(m, 'brass2', [(.014, .255), (.02, .258), (.02, .272), (.014, .275)], n=16)


def briar(m, bowl='briar', stem='ebony'):
    revolve(m, bowl, curve([(0, 0), (.012, .002), (.019, .012), (.02, .028), (.018, .044)], 3) + [(.016, .046), (.012, .045), (.011, .03), (0, .025)], (0, 0, .06), 20, smooth=70)
    disc(m, 'char', (0, .038, .06), .0115, 12)
    p = spline([(0, .014, .05), (0, .014, .02), (0, .016, 0)], 3); sweep(m, bowl, p, circle(.009, 10), scale=np.linspace(1.15, .85, len(p)), smooth=80)
    revolve(m, 'chrome', [(.0082, 0), (.0082, .006)], (0, .016, .002), 12, (-90, 0, 0))
    p = spline([(0, .016, -.004), (0, .018, -.03), (0, .026, -.05), (0, .03, -.062)], 4)
    sweep(m, stem, p, circle(.0075, 8), scale=np.stack([np.linspace(1, .9, len(p)), np.linspace(1, .4, len(p))], 1), smooth=80)


@model('pipe', ao=.3, grain=8)
def pipe_(m): briar(m)


@model(ao=.4)
def piperack(m):  # a delicate stand of briar and meerschaum pipes
    slab(m, 'rosewood', (0, .01, 0), .3, .1, .02, .02, .005)
    m.box('rosewood', (0, .08, -.035), (.28, .13, .012), .004, seg=2)
    slab(m, 'rosewood', (0, .125, -.01), .29, .06, .012, .01, .003)
    for s in (1, -1): turned(m, 'rosewood', (s * .135, .02, .01), .1, .008, 'baluster', 8)
    for i, b in enumerate(('briar', 'meerschaum', 'briar', 'walnut', 'meerschaum')):
        # bowls rest on the base and stems lean back into the rail
        with at(m, -.1 + i * .05, .02, .025, rx=62, s=.95):
            with at(m, 0, 0, -.06): briar(m, b, 'amberglass' if b == 'meerschaum' else 'ebony')


@model(ao=.3)
def casings(m):
    rr = random.Random(2)
    for i in range(7):
        x, z, a = rr.uniform(-.4, .4), rr.uniform(-.3, .3), rr.uniform(0, 6)
        with at(m, x, .006, z, ry=math.degrees(a)):
            revolve(m, 'brass', [(0, 0), (.006, 0), (.006, .0015), (.005, .002), (.0058, .003), (.0056, .024), (.0048, .024), (.0048, .01)], n=10, rot=(90, 0, 0))
    for i, (x, z) in enumerate(((.5, .2), (-.4, -.4))):
        with at(m, x, 0, z, ry=i * 50):
            for s in (1, -1):
                with at(m, 0, .05, s * .018, rx=-s * 20):
                    m.box('mustard', (0, 0, 0), (.08, .105, .003), 0)
                    m.box('trim', (0, .01, s * .0018), (.04, .008, .001), 0); m.box('trim', (0, -.005, s * .0018), (.008, .03, .001), 0, rot=(0, 0, 20))


# ---------------------------------------------------------------- held things
@model(ao=0, grain=2)
def axe(m):  # a felling axe: hickory haft and forged head
    p = spline([(0, -.25, .012), (0, -.22, .006), (0, -.05, 0), (0, .2, .012), (0, .4, .004), (0, .64, 0)], 5)
    t = np.linspace(0, 1, len(p)); sc = np.stack([np.interp(t, [0, .05, .3, .8, 1], [1.1, 1.25, .95, .95, 1.05]), np.interp(t, [0, .05, .3, .8, 1], [1.2, 1.4, 1, 1, 1.15])], 1)
    sweep(m, 'oak', p, oval(.014, .019, 10), up=(0, 0, 1), scale=sc, smooth=80, grain=1)
    # head: thick at the eye, thinning to the bit
    zs = np.array([-.1, -.095, -.04, .03, .07, .11, .14, .158]); th = np.array([.014, .017, .019, .018, .011, .006, .003, .0008])
    lo = np.array([.565, .56, .555, .55, .535, .51, .495, .5]); hi = np.array([.605, .61, .62, .625, .63, .65, .665, .66])
    def sec(i, k=1):
        a, b, w = lo[i], hi[i], th[i] * k; bow = .012 * max(0, (i - 4) / 3)
        return [(w * sx, a + (b - a) * f, zs[i] + bow * math.sin(f * math.pi)) for sx, f in ((1, .5), (.9, .95), (0, 1), (-.9, .95), (-1, .5), (-.9, .05), (0, 0), (.9, .05))]
    surf(m, 'castiron', np.array([sec(i) for i in range(7)]), wrap=True, caps=True, recalc=True, smooth=50)
    surf(m, 'steel', np.array([sec(6, 1.05), sec(7)]), wrap=True, caps=True, recalc=True, smooth=50)


@model(ao=0, lod=0, grain=2)
def flag(m):  # a signal flag on a short staff
    m.cyl('bamboo', (0, -.2, 0), (0, .9, 0), .012, .01, 8); m.ball('brass2', (0, .905, 0), .016, 8)
    for y in (.1, .4, .7): m.cyl('bamboo', (0, y, 0), (0, y + .008, 0), .0135, n=8)
    def f(u, v):
        z = (np.sin(u * 8 - v * 2) * .025 + np.sin(u * 17 + v * 5) * .006) * u
        return np.stack([.01 + u * .48, .55 + v * .34 - u * u * .05, z], -1)
    u, v = np.meshgrid(np.linspace(0, 1, 14), np.linspace(0, 1, 8))
    cloth(m, 'cloth', f, 14, 8, tint=(.85 + .15 * np.cos(u * 8 - v * 2)) * np.where((u > .95) | (v < .05) | (v > .95), .8, 1))


@model(ao=0, grain=3)
def cue(m):
    R = lambda mat, a, b, r0, r1: revolve(m, mat, [(r0, a), (r1, b)], n=14, rot=(90, 0, 0), grain=2)
    rad = lambda z: .015 - (z + .7) / 1.4 * .009
    seg = lambda mat, a, b, g=0: R(mat, a, b, rad(a) + g, rad(b) + g)
    revolve(m, 'rubber', [(0, -.7), (.013, -.7), (.015, -.69)], n=14, rot=(90, 0, 0))
    seg('ebony', -.69, -.6); seg('ivory', -.6, -.595, .0003); seg('leather', -.595, -.36, .0004); seg('ivory', -.36, -.355, .0003); seg('rosewood', -.355, -.05)
    seg('brass', -.05, -.035, .0003); seg('maple', -.035, .675); seg('ivory', .675, .694); revolve(m, 'chalk', [(rad(.694), .694), (rad(.694) * .8, .7), (0, .701)], n=14, rot=(90, 0, 0))


@model(ao=0, lod=0)
def poolball(m): m.ball('resin', (0, 0, 0), .04, 32)


@model(ao=.3, grain=3)
def violin(m):  # body along +y, strings toward +z
    # half outline from tail to neck
    half = spline([(0, -.178), (.07, -.165), (.102, -.11), (.098, -.06), (.075, -.03), (.058, .0), (.06, .04), (.08, .065), (.084, .11), (.06, .16), (0, .178)], 4)
    out = np.vstack([half, (half * [-1, 1])[-2:0:-1]])
    def plate(z, s):
        R = [np.column_stack([out * k, np.full(len(out), z + s * h)]) for k, h in ((1, 0), (.97, .003), (.8, .006), (.55, .011), (.25, .014), (.02, .015))]
        R = np.array(R); surf(m, 'varnish', R if s > 0 else R[:, ::-1], wrap=True, smooth=80, grain=1, tint=np.repeat([.7, .8, .95, 1.1, 1.2, 1.2], len(out)))
    plate(.016, 1); plate(-.016, -1)
    surf(m, 'varnish', np.array([np.column_stack([out * .97, np.full(len(out), z)]) for z in (-.016, .016)]), wrap=True, smooth=60, tint=.8, grain=1)
    for s in (1, -1):
        sweep(m, 'void', spline([(s * .03, .03, .027), (s * .036, .01, .027), (s * .04, -.02, .027), (s * .048, -.04, .026)], 3), rect(.004, .003), up=(0, 0, 1))
    m.extrude('maple', [(-.02, .028), (.02, .028), (.014, .05), (0, .053), (-.014, .05)], .003, (0, -.02, 0), plane='xy', bevel=0, rot=(90, 0, 0))
    sweep(m, 'ebony', [(0, .06, .04), (0, .2, .034), (0, .32, .028)], rect(.04, .008, .003), scale=np.array([[1.05, 1], [.8, 1], [.6, 1]]), up=(0, 0, 1))
    sweep(m, 'varnish', [(0, .16, .012), (0, .25, .022), (0, .32, .022)], oval(.013, .012, 8), up=(0, 0, 1), smooth=80)
    m.box('varnish', (0, .35, .012), (.024, .07, .024), .004, rot=(15, 0, 0), seg=1)
    revolve(m, 'varnish', [(0, -.016), (.012, -.016), (.018, -.01), (.02, 0), (.018, .01), (.012, .016), (0, .016)], (0, .392, -.002), 14, (0, 0, 90))
    for i in range(4):
        s = 1 if i % 2 else -1; y = .33 + i * .013; m.cyl('ebony', (0, y, .014), (s * .03, y, .014), .004, n=6); m.ball('ebony', (s * .033, y, .014), (.005, .009, .006), 8)
    sweep(m, 'ebony', [(0, -.165, .026), (0, -.11, .036), (0, -.065, .042)], rect(.03, .008, .003), scale=np.array([[.4, 1], [.8, 1], [1.3, 1]]), up=(0, 0, 1))
    m.ball('ebony', (-.05, -.14, .03), (.04, .025, .008), 12)
    for i in range(4):
        x = (i - 1.5); m.cyl('steel', (x * .01, -.07, .046), (x * .011, -.02, .053), .0007, n=3, cap=False); m.cyl('steel', (x * .011, -.02, .053), (x * .005, .32, .033), .0007, n=3, cap=False)


@model(ao=0, lod=0)
def bow(m):
    sweep(m, 'varnish', spline([(0, -.05, 0), (0, .3, .004), (0, .68, 0)], 6), circle(.004, 6), scale=np.linspace(1.1, .7, 13))
    m.box('linen', (0, .33, .013), (.009, .6, .0012), 0); m.box('ebony', (0, .02, .008), (.011, .045, .018), .002, seg=1)
    m.box('varnish', (0, .665, .008), (.008, .03, .016), .002, seg=1); m.cyl('steel', (0, .06, .001), (0, .12, .0015), .0048, n=6)


# ---------------------------------------------------------------- country table
def bowl(m, c, r=.08):
    k = r / .08
    with at(m, *c, s=k):
        revolve(m, 'porcelain', [(0, .006), (.034, .006), (.036, 0), (.04, 0), (.041, .01)], n=24)
        revolve(m, 'porcelain', curve([(.041, .01), (.06, .022), (.074, .042), (.08, .06)], 2), n=24, tile='h_china', wear=0, smooth=80)
        revolve(m, 'porcelain', [(.08, .06), (.078, .062), (.076, .06), (.07, .042), (.055, .024), (0, .016)], n=24, smooth=80)


@model(ao=.4, grain=3)
def meal(m):  # a village supper: sorghum, greens, steamed buns and baijiu
    rr = random.Random(5)
    bowl(m, (-.2, 0, .1)); disc(m, 'decal', (-.2, .05, .1), .073, 24, 'h_rice', dome=.03, rings=4, tint=(.75, .5, .4))
    bowl(m, (.2, 0, -.08)); disc(m, 'broth', (.2, .048, -.08), .073, 24)
    for i in range(14):
        a = rr.uniform(0, TAU); d = rr.uniform(0, .05); c = (.2 + math.cos(a) * d, .052 + rr.uniform(0, .012), -.08 + math.sin(a) * d)
        m.tint(m.rock('leaf2' if i % 3 else 'meat', c, (.018, .008, .012), i, 1, .3), rr.uniform(.9, 1.5))
    for x, z, a in ((-.2, .1, 20), (.2, -.08, -30)):
        with at(m, x, .064, z, ry=a):
            for o in (-.006, .006): m.cyl('bamboo', (-.11, 0, o), (.11, 0, o * 1.6), .002, .004, 6)
    revolve(m, 'porcelain', [(0, .004), (.07, .004), (.075, 0), (.08, 0), (.085, .008), (.13, .024), (.128, .027), (.09, .012), (0, .01)], (0, 0, -.12), 32, smooth=70)
    revolve(m, 'cobalt', [(.118, .0225), (.124, .0255)], (0, 0, -.12), 32)
    for i in range(5):
        a = i / 5 * TAU; c = (math.cos(a) * .055, .01, -.12 + math.sin(a) * .055)
        revolve(m, 'dough', curve([(0, 0), (.028, .002), (.033, .015), (.026, .032), (0, .04)], 2), c, 14, smooth=80, wob=lambda A, T: 1 + .04 * np.sin(A * 3 + i))
    revolve(m, 'porcelain', curve([(0, 0), (.034, .002), (.038, .03), (.038, .14), (.03, .18), (.015, .21), (.013, .26)], 2), (.05, 0, .15), 20, smooth=70)
    revolve(m, 'decal', [(.0386, .05), (.0386, .13)], (.05, 0, .15), 12, arc=2.2, a0=-1.1, tile='bottlelabel')
    revolve(m, 'signal', [(.0145, .25), (.015, .28), (0, .282)], (.05, 0, .15), 14)
    for x in (-.1, .25): bowl(m, (x, 0, .2), .026)


@model(ao=.5, grain=1.5)
def basket(m):
    prof = curve([(.14, .005), (.17, .06), (.2, .14), (.215, .22)], 3)
    revolve(m, 'wicker', [(0, .005)] + prof, n=28, smooth=80)
    revolve(m, 'wicker', [(r - .01, y + .01) for r, y in prof[::-1]] + [(0, .02)], n=28, tint=.6, smooth=80)
    t = np.linspace(0, TAU, 97); sweep(m, 'wicker', np.stack([np.sin(t) * .212, .222 + .004 * np.sin(t * 24), np.cos(t) * .212], 1), circle(.013, 6), caps=False, smooth=90)
    sweep(m, 'wicker', [(math.cos(a) * .205, .21 + math.sin(a) * .19, 0) for a in np.linspace(0, math.pi, 17)], circle(.011, 6), smooth=90)
    rr = random.Random(2)
    for i, c in enumerate(('veg', 'signal', 'veg', 'orange', 'leaf2', 'signal', 'dough')):
        a = i * 2.4; d = .11 if i < 6 else 0; p = (math.cos(a) * d, .19 + (.04 if i == 6 else rr.uniform(-.01, .02)), math.sin(a) * d)
        if c in ('veg', 'leaf2'): m.tint(m.rock('leaf2', p, (.075, .065, .07), i, 2, .2), (1.5, 1.5, 1.1))
        else: m.tint(m.ball(c, p, (.045, .04, .045), 12), {'signal': (.6, 1.2, 1.2), 'orange': (.7, .8, 1.2), 'dough': (.7, .6, .5)}[c])


# ---------------------------------------------------------------- companions of the small things
@model(ao=.5, lod=.03, grain=1.5)
def crt(m):  # a beige tube monitor
    C = 'putty'
    revolve(m, C, [(0, 0), (.12, 0), (.125, .01), (.11, .025), (.06, .035), (.06, .05)], n=24)
    m.box(C, (0, .215, .08), (.4, .33, .14), .015, seg=2)
    m.hull(C, [(.02, .19, .06, .37, 8), (-.1, .17, .08, .35, 6), (-.22, .11, .12, .3, 5), (-.3, .08, .15, .27, 4)], 24, smooth=50)
    m.box('trim', (0, .225, .15), (.34, .26, .006), .01, seg=1)
    m.decal('screen1', (0, .225, .153), .32, .24, grid=6, bulge=.008, lift=.001)
    with fine(m):
        for i in range(4): m.box('dove', (.06 + i * .025, .075, .151), (.015, .008, .006), 0)
        m.box('dimg', (.16, .075, .151), (.006, .006, .004), 0)
    

@model(ao=.5, lod=.08, grain=1)
def orrery(m):  # the metal base over which three spheres float
    revolve(m, 'dark', [(0, 0), (.7, 0), (.7, .06), (.66, .1), (.5, .14), (.42, .2)], n=48)
    revolve(m, 'alu', curve([(.42, .2), (.34, .35), (.3, .6), (.32, .85), (.45, .98), (.58, 1.03)], 3), n=48, smooth=70)
    for i in range(12):
        a = i / 12 * TAU; rod(m, 'dark', (math.sin(a) * .4, .2, math.cos(a) * .4), (math.sin(a) * .31, .5, math.cos(a) * .31), .03, .05)
    revolve(m, 'dark', [(.58, 1.03), (.61, 1.05), (.61, 1.09), (.59, 1.1), (.52, 1.1)], n=48)
    revolve(m, 'copper', [(.52, 1.1), (.5, 1.09), (.3, 1.07), (0, 1.06)], n=48)
    for r in (.15, .25, .35, .45): m.ring('brass', (0, 1.065 + r * .06, 0), r, .012, n=40, k=4)
    m.ring('dimamber', (0, 1.1, 0), .55, .012, n=48, k=4)


@model(ao=.5, lod=.03, grain=1.5)
def bucket(m):  # galvanised pail
    revolve(m, 'zinc', [(0, .01), (.115, .01), (.12, 0), (.125, .01), (.16, .3)], n=24)
    revolve(m, 'zinc', [(.155, .3), (.118, .02), (0, .02)], n=24, tint=.7)
    m.ring('zinc', (0, .3, 0), .16, .007, n=24, k=5)
    for y in (.2, .23): m.ring('zinc', (0, y, 0), .125 + .035 * y / .3, .004, n=24, k=4)
    sweep(m, 'steel', [(math.cos(a) * .165, .29 + math.sin(a) * .15, 0) for a in np.linspace(0, math.pi, 15)], circle(.004, 5))
    m.cyl('timber', (-.05, .438, 0), (.05, .438, 0), .013, n=8)
