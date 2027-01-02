"""Remodelled furnishings of the ancient world inside Three Body, and the Pendulum Monument."""
import math, random
import numpy as np
from craft import *

REG = Registry(); model = REG.model


def moulding(m, mat, c, w, d, prof, r=.03):
    """A rectangular plinth whose outline steps through (inset, height) pairs."""
    R = []
    for ins, y in prof:
        q = np.array(rrect(w / 2 - ins, d / 2 - ins, r, 3)); R.append(np.column_stack([q[:, 0] + c[0], np.full(len(q), c[1] + y), q[:, 1] + c[2]]))
    return surf(m, mat, np.array(R), wrap=True, caps=True, recalc=True, smooth=35)


def band(m, mat, tile, c, w, h, n=1, face='+z', **k):
    """Repeat a border tile n times across a strip."""
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with at(m, *c, ry=ry):
        for i in range(n): m.decal(tile, (-w / 2 + (i + .5) * w / n, 0, 0), w / n, h, mat=mat, **k)


def finial(m, c, r, mat='gilt'):
    revolve(m, mat, [(0, 0), (r, 0), (r * 1.1, r * .3), (r * .6, r * .6), (r * 1.2, r * 1.3), (r * 1.1, r * 2), (r * .5, r * 2.6), (r * .3, r * 3), (0, r * 3.6)], c, 14, smooth=70)


def scrollwork(m, mat, c, s, flip=1, r=.02, ry=0):
    """A curling cloud bracket in the xy plane."""
    t = np.linspace(0, 1, 22); a = t * TAU * 1.4; rad = s * (1 - t * .8)
    P = [(flip * (s - math.cos(q) * rr_), math.sin(q) * rr_, 0) for q, rr_ in zip(a, rad)]
    with at(m, *c, ry=ry): sweep(m, mat, P, circle(r, 6), scale=np.linspace(1.2, .5, 22), smooth=80)


@model(lod=.08)
def throne(m):  # seat at 1.11
    moulding(m, 'basalt', (0, 0, 0), 3.2, 2.4, [(0, 0), (0, .12), (.05, .16), (.1, .2), (.1, .28), (.04, .33), (.04, .4)])
    moulding(m, 'basalt', (0, .4, -.1), 2.4, 1.8, [(0, 0), (0, .06), (.06, .1), (.06, .14), (.02, .17), (.02, .2)])
    band(m, 'gilt', 'fret', (0, .24, 1.1), 2.8, .08, 4); band(m, 'gilt', 'fret', (0, .52, .74), 2.0, .05, 4)
    for s in (1, -1): band(m, 'gilt', 'fret', (s * 1.5, .24, 0), 2.0, .08, 3, '+x' if s > 0 else '-x')
    # seat frame on hoofed legs
    moulding(m, 'lacquer', (0, .9, 0), 1.44, .94, [(.03, 0), (0, .03), (0, .1), (.02, .13)])
    moulding(m, 'blacklac', (0, .84, 0), 1.36, .86, [(.02, 0), (.02, .07)])
    band(m, 'gilt', 'fret', (0, .965, .471), 1.3, .06, 3)
    for sx in (1, -1):
        for sz in (1, -1):
            x, z = sx * .64, sz * .39
            sweep(m, 'lacquer', [(x, .6, z), (x - sx * .02, .66, z), (x, .78, z), (x, .9, z)], rect(.11, .11, .02), scale=[1.25, .8, .95, 1.15])
            m.box('gilt', (x, .62, z), (.145, .04, .145), .01, seg=1)
    m.extrude('lacquer', [(-.6, .86), (.6, .86), (.6, .7), (.5, .78), (.2, .8), (0, .74), (-.2, .8), (-.5, .78), (-.6, .7)], .04, (0, 0, .4), 'xy', .01, seg=1)
    cushion(m, 'silk', (0, 1.065, .03), (1.2, .08, .78), r=.035, puff=.015, sag=.01, crease=.005, res=.08, pipe='gilt', tile='brocade')
    # back: a tall centre panel between lower wings
    def panel(w, h, tile, y0=1.0):
        m.box('lacquer', (0, y0 + h / 2, 0), (w, h, .1), .02)
        m.box('blacklac', (0, y0 + h / 2, .05), (w - .14, h - .16, .02), .008, seg=1)
        iw, ih = w - .2, h - .22
        if tile == 'dragon':
            m.decal('dragon', (0, y0 + h - .11 - iw * .6, .06), iw, iw * 1.2, lift=.002)
            m.decal('suncloud', (0, y0 + .11 + (ih - iw * 1.2) / 2 - .02, .06), iw, ih - iw * 1.2 - .06, lift=.002, sub=(0, .15, 1, .85))
            m.box('gilt', (0, y0 + h - .14 - iw * 1.2, .065), (iw + .02, .03, .02), .005, seg=1)
        else:
            for k in range(3): m.decal(tile, (0, y0 + .11 + (k + .5) * ih / 3, .06), iw, ih / 3 - .03, lift=.002, sub=(.25, .1, .75, .9))
        for s in (1, -1):
            m.box('gilt', (s * (w / 2 - .085), y0 + h / 2, .065), (.025, h - .16, .025), .008, seg=1)
            m.box('gilt', (0, y0 + h / 2 + s * (h / 2 - .09), .065), (w - .15, .025, .025), .008, seg=1)
    with at(m, 0, 0, -.44):
        panel(1.0, 1.95, 'dragon')
        # crest
        crest = [(-.62, 0), (.62, 0), (.7, .12), (.5, .1), (.36, .2), (.18, .24), (0, .36), (-.18, .24), (-.36, .2), (-.5, .1), (-.7, .12)]
        m.extrude('lacquer', crest, .12, (0, 2.93, 0), 'xy', .02)
        sweep(m, 'gilt', [(x, 2.93 + y, .065) for x, y in crest[1:] + crest[:1]][::1], circle(.022, 6), smooth=80)
        m.cyl('gilt', (0, 3.08, .05), (0, 3.08, .09), .1, n=20); m.decal('suncloud', (0, 3.08, .09), .2, .2, n=20, sub=(.3, .3, .7, .7))
    for s in (1, -1):
        with at(m, s * .66, 0, -.36, ry=-s * 22):
            panel(.42, 1.5, 'suncloud')
            m.extrude('lacquer', [(-.24, 0), (.24, 0), (.28, .1), (0, .16), (-.28, .1)], .12, (0, 2.49, 0), 'xy', .015, seg=1)
        turned(m, 'lacquer', (s * .52, 1.0, -.4), 2.05, .06, 'column', 12); finial(m, (s * .52, 3.05, -.4), .085)
        turned(m, 'lacquer', (s * .9, 1.0, -.27), 1.6, .05, 'column', 12); finial(m, (s * .9, 2.6, -.27), .07)
        m.box('lacquer', (s * .72, .95, -.34), (.5, .14, .22), .02, rot=(0, -s * 22, 0))
        m.box('lacquer', (s * .86, .76, -.29), (.12, .34, .12), .015, seg=1); m.box('gilt', (s * .86, .62, -.29), (.15, .04, .15), .01, seg=1)
        # arms
        x = s * .68
        m.box('lacquer', (x, 1.2, 0), (.08, .34, .8), .015, seg=1)
        m.decal('fret', (x + s * .041, 1.2, .02), .7, .17, '+x' if s > 0 else '-x', mat='gilt')
        m.decal('fret', (x - s * .041, 1.22, .02), .7, .17, '-x' if s > 0 else '+x', mat='gilt')
        sweep(m, 'lacquer', spline([(x, 1.5, -.4), (x, 1.42, -.1), (x, 1.42, .25), (x, 1.47, .42)], 4), rect(.13, .07, .02))
        sweep(m, 'gilt', spline([(x, 1.47, .4), (x, 1.52, .48), (x, 1.47, .54), (x, 1.41, .5)], 4), circle(.05, 10), scale=np.linspace(1.1, .5, 13), smooth=80)
        turned(m, 'lacquer', (x, 1.02, .4), .42, .05, 'baluster', 10)


def hoof(m, mat, top, h, r, out):
    """The cabriole leg of a bronze vessel."""
    x, y, z = top; o = np.array([out[0], 0, out[1]])
    P = [np.array(top) + o * k * h + np.array([0, -f * h, 0]) for k, f in ((0, 0), (.1, .15), (.06, .45), (.04, .75), (.1, .93), (.13, 1))]
    path = spline(P, 3); t = np.linspace(0, 1, len(path))
    sc = 1.25 - .6 * ss(0, .5, t) + .45 * ss(.75, 1, t)
    return sweep(m, mat, path, circle(r, 10), scale=sc, smooth=70)


def flange(m, mat, prof, a, depth, th):
    """A notched rib standing off a vessel wall."""
    pts = [(r - .01, y) for r, y in prof]
    outer = []
    for i in range(len(prof) - 1):
        (r0, y0), (r1, y1) = prof[i], prof[i + 1]
        for k in range(3):
            f0, f1 = k / 3, (k + .7) / 3
            for f, dd in ((f0, depth), (f1, depth), (f1, depth * .5), ((k + 1) / 3, depth * .5)): outer.append((r0 + (r1 - r0) * f + dd, y0 + (y1 - y0) * f))
    with at(m, ry=math.degrees(a) - 90): m.extrude(mat, pts + outer[::-1], th, plane='xy', bevel=0)


@model(lod=.15)
def cauldron(m):  # a great bronze ding
    B = 'oldbronze'
    body = [(.0, .95), (.6, .98), (1.05, 1.1), (1.38, 1.35), (1.55, 1.7), (1.6, 2.0)]
    revolve(m, B, body, n=48, smooth=70)
    wall = [(1.6, 2.0), (1.62, 2.3), (1.66, 2.58)]
    for i in range(6): revolve(m, 'decal', wall, n=10, arc=TAU / 6, a0=i * TAU / 6, tile='taotie', sub=(0, .25, 1, .7), smooth=70)
    revolve(m, B, [(1.58, 1.97), (1.65, 1.98), (1.66, 2.03), (1.6, 2.05)], n=48)
    revolve(m, B, [(1.64, 2.55), (1.72, 2.58), (1.78, 2.66), (1.78, 2.72), (1.6, 2.72), (1.56, 2.66)], n=48)
    revolve(m, 'soot', [(1.56, 2.66), (1.5, 2.2), (1.3, 1.6), (0, 1.4)], n=40, smooth=70)
    revolve(m, 'broth', [(1.52, 2.35), (0, 2.35)], n=40)
    # lappets hanging below the band
    for i in range(18):
        a = i / 18 * TAU
        with at(m, ry=math.degrees(a)):
            P = np.array([[(u * w, y, r + .015 + .02 * (1 - abs(u))) for u in (-1, 0, 1)] for w, y, r in ((.01, 1.42, 1.43), (.12, 1.7, 1.555), (.2, 1.97, 1.605))])
            surf(m, B, P, two=True, smooth=60)
    for i in range(6): flange(m, B, [(1.55, 1.7), (1.6, 2.0), (1.62, 2.3), (1.66, 2.58)], i * TAU / 6, .09, .05)
    for i in range(3):
        a = i / 3 * TAU; o = (math.sin(a), math.cos(a))
        hoof(m, B, (o[0] * .95, 1.2, o[1] * .95), 1.2, .19, o)
        with at(m, o[0] * 1.2, 1.02, o[1] * 1.2, ry=math.degrees(a)):  # beast mask at the knee
            m.ball(B, (0, 0, .05), (.2, .2, .14), 12)
            for s in (1, -1): m.ball(B, (s * .09, .05, .17), .045, 8); sweep(m, B, spline([(s * .1, .14, .1), (s * .22, .24, .1), (s * .26, .16, .16)], 3), circle(.035, 6), scale=np.linspace(1, .4, 7))
            m.box(B, (0, -.03, .19), (.05, .16, .06), .015, seg=1)
    for s in (1, -1):  # upright loop handles
        path = fillet([(s * 1.68, 2.68, -.42), (s * 1.76, 3.3, -.4), (s * 1.76, 3.3, .4), (s * 1.68, 2.68, .42)], .16, 5)
        sweep(m, B, path, rect(.12, .16, .03))
        sweep(m, B, [(p[0] + s * .07, p[1], p[2] * .97) for p in path], rect(.03, .05), caps=True)


def coals(m, c, r, n=14, seed=0, size=.07):
    rr = random.Random(seed); x, y, z = c
    m.decal('coals', (x, y, z), r * 2, r * 2, '+y', n=20, lift=0)
    for i in range(n):
        a = rr.uniform(0, TAU); d = r * .8 * math.sqrt(rr.random()); s = size * rr.uniform(.6, 1.3)
        m.rock('ember' if i % 4 else 'char', (x + math.cos(a) * d, y + s * .2 + (1 - d / r) * size * .6, z + math.sin(a) * d), (s, s * .6, s * .8), i + seed, 1, .3)


@model(lod=.06)
def brazier(m):  # fire sits at 1.2
    B = 'oldbronze'
    revolve(m, B, [(0, .86), (.12, .87), (.26, .93), (.37, 1.03), (.43, 1.14), (.46, 1.17), (.46, 1.2), (.42, 1.2)], n=28, smooth=60)
    revolve(m, 'soot', [(.42, 1.2), (.38, 1.1), (0, 1.05)], n=24)
    for i in range(4): revolve(m, B, [(.385, 1.045), (.432, 1.13)], n=8, arc=TAU / 4, a0=i * TAU / 4, tile='fret')
    coals(m, (0, 1.15, 0), .4, 16, 3, .065)
    for i in range(3):
        a = i / 3 * TAU; c, s = math.sin(a), math.cos(a)
        P = [(c * k, y, s * k) for k, y in ((.42, .02), (.36, .08), (.24, .35), (.17, .6), (.22, .85), (.36, 1.02), (.47, 1.2), (.46, 1.27))]
        path = spline(P, 3); sweep(m, 'castiron', path, rect(.045, .035, .01), scale=np.linspace(1.2, .7, len(path)), up=(-s, 0, c))
        m.ball('castiron', (c * .42, .025, s * .42), (.05, .025, .05), 8)
    m.ring('castiron', (0, .6, 0), .17, .018, n=18, k=5); m.ring('castiron', (0, .3, 0), .265, .014, n=18, k=5)
    finial(m, (0, .6, 0), .05, B)


@model()
def campfire(m):
    rr = random.Random(4)
    for i in range(11):
        a = i / 11 * TAU; s = rr.uniform(.11, .17)
        m.tint(m.rock('fieldstone', (math.cos(a) * .6, .07, math.sin(a) * .6), (s * 1.2, s * .8, s), i, 1, .25), rr.uniform(.6, 1))
    revolve(m, 'ash', [(.55, 0), (.4, .04), (0, .06)], n=16)
    coals(m, (0, .065, 0), .36, 10, 7, .06)
    for i in range(6):
        a = i / 6 * TAU + rr.uniform(-.2, .2); b = (math.cos(a) * .48, .06, math.sin(a) * .48); t = (math.cos(a + .5) * .06, .42 + rr.uniform(-.05, .08), math.sin(a + .5) * .06)
        mid = tuple((p + q) / 2 for p, q in zip(b, t))
        m.cyl('bark', b, mid, .055, .05, 7); m.cyl('char', mid, t, .05, .035, 7)


def husk_shape(X, Z):
    """Thickness of a dried, flattened body lying with its head toward +z."""
    def cap(ax, az, bx, bz, r0, r1):
        dx, dz = bx - ax, bz - az; t = np.clip(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.hypot(X - ax - dx * t, Z - az - dz * t) / (r0 + (r1 - r0) * t); return np.clip(1 - d * d, 0, 1)
    f = np.maximum.reduce([cap(0, -.22, 0, .22, .15, .17), cap(-.17, .27, .17, .27, .09, .09), cap(0, .3, 0, .42, .05, .05), cap(0, .5, 0, .56, .1, .1),
                           cap(-.1, -.25, .1, -.25, .11, .11)])
    for s in (1, -1):
        f = np.maximum.reduce([f, cap(s * .2, .26, s * .3, -.02, .055, .045), cap(s * .3, -.02, s * .31 + .02 * s, -.28 + .04 * s, .045, .035), cap(s * .33, -.3 + .04 * s, s * .34, -.38 + .04 * s, .045, .03),
                               cap(s * .09, -.28, s * .12, -.62, .085, .06), cap(s * .12, -.62, s * .13, -.93, .058, .04), cap(s * .13, -.94, s * .17, -1.0, .04, .035)])
    return f


@model(ao=.4)
def husk(m):  # a dehydrated body, flat and creased like old leather; abstract, without a face
    xs, zs = np.linspace(-.42, .42, 43), np.linspace(-1.06, .7, 80); X, Z = np.meshgrid(xs, zs)
    f = husk_shape(X, Z); P0 = np.stack([X, X * 0, Z], -1)
    n1, n2 = nz(P0 * [1, 1, .45], 14, 3), nz(P0, 4, 8)
    wr = (1 - np.abs(n1) * 2.2).clip(0, 1)
    ribs = np.sin(Z * 70 + np.abs(X) * 20) * .5 * ((np.abs(X) < .15) & (Z > -.05) & (Z < .25))
    spine_ = np.exp(-(X / .02) ** 2) * ((Z > -.25) & (Z < .35))
    H = .008 + .065 * f ** .8 * (1 + n2 * .5) + (.014 * wr + .01 * ribs + .015 * spine_) * (f > .05)
    H = np.where(f > 0, H, 0)
    P = np.stack([X, H, Z], -1); V = P.reshape(-1, 3); nu = len(xs); F = []
    inside = (f > 0)
    for j in range(len(zs) - 1):
        for i in range(nu - 1):
            if inside[j:j + 2, i:i + 2].any(): a = j * nu + i; F.append((a, a + nu, a + nu + 1, a + 1))
    used = sorted({i for q in F for i in q}); ix = {o: k for k, o in enumerate(used)}
    tint = (.45 + .35 * f ** .5 - .25 * wr + n2 * .25).ravel()[used]
    m.mesh('parchment', V[used], [tuple(ix[i] for i in q) for q in F], tint=np.clip(tint, .3, 1.2), smooth=180)


def roll(m, c, L, r, seed, n=14, seg=8, ties=True):
    """A rolled hide showing its spiral at the ends."""
    rr = random.Random(seed); x, y, z = c
    t = np.linspace(0, 1, seg + 1); turns = 2.6; a = np.linspace(0, turns * TAU, int(n * turns))
    A, T = np.meshgrid(a, t); R = r * (.3 + .7 * A / A.max())
    wob = 1 + .05 * np.sin(A * 2 + seed) + .06 * np.sin(T * 9 + seed * 2) + .03 * np.sin(A * 5 + T * 13)
    for k in (.28, .72):
        if ties: wob = wob * (1 - .1 * np.exp(-((T - k) / .05) ** 2))
    end = (np.abs(T - .5) * 2) ** 6 * .03 * np.sin(A * 2 + seed * 3)
    P = np.stack([x + (T - .5) * L + end * np.sign(T - .5), y + np.sin(A) * R * wob, z + np.cos(A) * R * wob], -1)
    tint = (.62 + .15 * np.sin(A * 1.3 + T * 5 + seed) + .1 * np.sin(T * 17 + A * 3)) * rr.uniform(.8, 1.1) * (.6 + .4 * A / A.max())
    surf(m, 'parchment', P, tint=tint, two=True, smooth=80)
    m.cyl('leather', (x - L * .44, y, z), (x + L * .44, y, z), r * .62, n=10)
    if ties:
        for k in (-.22, .22): m.ring('rope', (x + k * L, y, z), r * .9, r * .09, 'x', n, 4)


@model()
def huskroll(m): roll(m, (0, .135, 0), .8, .135, 1)


@model()
def huskpile(m):
    rr = random.Random(2); k = 0
    for j in range(3):
        for i in range(4 - j):
            roll(m, (rr.uniform(-.04, .04), .135 + j * .235, (i - (3 - j) / 2) * .275), rr.uniform(.88, 1.0), .135, k, 8, 6); k += 1


def gearwheel(m, mat, c, R, n=16, th=.08, axis='y', spokes=5, lo=False):
    rot = {'y': (0, 0, 0), 'z': (90, 0, 0), 'x': (0, 0, -90)}[axis]
    with at(m, *c, rx=rot[0], rz=rot[2]):
        pts = []
        for i in range(n):
            for f, r in ((0, .9), (.12, 1), (.42, 1), (.54, .9)): a = (i + f) / n * TAU; pts.append((math.cos(a) * R * r, math.sin(a) * R * r))
        inner = R * .74; k = len(pts)
        O = np.array(pts); I = O / np.linalg.norm(O, axis=1, keepdims=True) * inner
        ring = lambda Q, y: np.column_stack([Q[:, 0], np.full(k, y), Q[:, 1]])
        surf(m, mat, np.array([ring(I, -th / 2), ring(O, -th / 2), ring(O, th / 2), ring(I, th / 2), ring(I, -th / 2)]), wrap=True, recalc=True, smooth=20)
        for i in range(spokes):
            a = i / spokes * 360; m.box(mat, (math.sin(math.radians(a)) * R * .45, 0, math.cos(math.radians(a)) * R * .45), (R * .12, th * .6, R * .65), 0 if lo else th * .1, rot=(0, a, 0), seg=1)
        m.cyl(mat, (0, -th * .8, 0), (0, th * .8, 0), R * .2, n=12); m.cyl('castiron', (0, -th * 1.3, 0), (0, th * 1.3, 0), R * .08, n=8)


def hoop(m, mat, c, R, w, th, rot=(0, 0, 0), n=64, segs=6, tile='scale'):
    """A flat graduated band."""
    for i in range(segs): revolve(m, mat, [(R, -w / 2), (R, w / 2)], c, n // segs, rot, TAU / segs, i * TAU / segs, tile=tile)
    revolve(m, mat, [(R, w / 2), (R - th, w / 2), (R - th, -w / 2), (R, -w / 2)], c, n, rot, smooth=30)


@model(lod=.08)
def armillary(m):  # Mozi's copper universe, driven by gears
    B = 'oldbronze'; c = (0, 1.9, 0)
    moulding(m, 'basalt', (0, 0, 0), 1.2, 1.2, [(0, 0), (0, .1), (.05, .14), (.08, .16), (.08, .24), (.04, .27), (.04, .3)])
    for f, p in (('+z', (0, .2, .521)), ('-z', (0, .2, -.521)), ('+x', (.521, .2, 0)), ('-x', (-.521, .2, 0))): band(m, 'brass2', 'fret', p, .96, .07, 2, f)
    for i in range(4):
        a = i / 4 * TAU + TAU / 8; o = (math.sin(a), math.cos(a))
        path = spline([(o[0] * .5, .3, o[1] * .5), (o[0] * .46, .5, o[1] * .46), (o[0] * .3, .75, o[1] * .3), (o[0] * .36, .95, o[1] * .36), (o[0] * .6, 1.3, o[1] * .6), (o[0] * .85, 1.88, o[1] * .85)], 4)
        sweep(m, B, path, circle(.05, 8), scale=np.linspace(1.3, .6, len(path)), smooth=80)
        m.ball(B, (o[0] * .85, 1.88, o[1] * .85), .05, 10)
    m.cyl('castiron', (0, .3, 0), (0, 1.3, 0), .04, n=10)
    gearwheel(m, 'copper', (0, .42, 0), .36, 28, .05); gearwheel(m, 'brass2', (0, .62, 0), .26, 20, .05); gearwheel(m, B, (0, .86, 0), .3, 24, .05)
    for i in range(3):
        a = i / 3 * TAU; x, z = math.sin(a) * .47, math.cos(a) * .47
        gearwheel(m, 'brass2', (x, .42, z), .13, 11, .05, spokes=4, lo=True); m.cyl('castiron', (x, .3, z), (x, .7, z), .02, n=6)
        gearwheel(m, 'copper', (x * .82, .62, z * .82), .14, 12, .04, spokes=4, lo=True)
    with at(m, 0, 0, .36): gearwheel(m, B, (0, .95, 0), .16, 14, .04, 'z', 5, True)
    hoop(m, 'copper', c, .88, .09, .03, n=48); hoop(m, 'copper', c, .875, .08, .03, (90, 0, 0), n=48)
    m.part('spin', c)
    prof = [(.62 * math.sin(t), -.62 * math.cos(t)) for t in np.linspace(.001, math.pi - .001, 25)]
    revolve(m, 'decal', prof, c, 48, tile='stars', smooth=80)
    hoop(m, 'brass', c, .75, .06, .02, (60, 0, 0), 48, 4); hoop(m, 'brass', c, .72, .05, .02, (-50, 40, 0), 48, 4); hoop(m, 'gilt', c, .69, .04, .015, (90, 0, 90), 48, 4)
    rr = random.Random(3)
    with fine(m):
        for i in range(90):
            v = np.array([rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1)]); v = v / np.linalg.norm(v) * .622
            o = v + (0, 1.9, 0); m.cyl('warmlamp', o - v * .01, o + v * .02, rr.uniform(.01, .018), .002, 5)
    d = np.array([.3, .2, .52]); d = d / np.linalg.norm(d) * .6; m.ball('hot', (d[0], 1.9 + d[1], d[2]), .07, 14)
    for s in (1, -1): m.ball('brass', (0, 1.9 + s * .64, 0), .04, 10)


@model(lod=.08)
def gears(m):
    for s in (1, -1):
        m.box('timber2', (s * 1.5, 1.3, -.2), (.2, 2.6, .3), .02, seg=1)
        rod(m, 'timber2', (s * 1.5, 2.0, -.2), (s * .95, 2.55, -.2), .12, .14)
        for y in (.1, 2.6): m.box('castiron', (s * 1.5, y if y < 1 else 2.45, -.2), (.23, .12, .33), .01, seg=1)
    m.box('timber2', (0, 2.6, -.2), (3.3, .2, .3), .02, seg=1); m.box('timber2', (0, .1, -.2), (3.3, .2, .5), .02, seg=1)
    G = ((-.6, 1.2, .8, 28), (.55, 1.75, .5, 18), (.95, .95, .42, 15), (.1, 2.2, .3, 12))
    for y in (1.2, 1.75, .95, 2.2): m.box('timber', (0, y, -.24), (2.9, .1, .1), .01, seg=1)
    for i, (x, y, r, n) in enumerate(G):
        m.cyl('castiron', (x, y, -.25), (x, y, 0), .04, n=8)
        m.part(f'g{i}', (x, y, 0)); gearwheel(m, 'oldbronze' if i % 2 else 'copper', (x, y, 0), r, n, .1, 'z', 6 if r > .4 else 4); m.part('body')


@model()
def lowtable(m):  # top at .43
    moulding(m, 'lacquer', (0, .37, 0), 1.6, .7, [(.03, 0), (.03, .015), (0, .03), (0, .055), (.006, .06)])
    for s in (1, -1):
        band(m, 'gilt', 'fret', (0, .412, s * .351), 1.5, .022, 8, '+z' if s > 0 else '-z')
        m.extrude('lacquer', [(-.7, .37), (.7, .37), (.7, .26), (.6, .32), (.3, .33), (0, .31), (-.3, .33), (-.6, .32), (-.7, .26)], .025, (0, 0, s * .3), 'xy', .005, seg=1)
        for z in (1, -1):
            sweep(m, 'lacquer', spline([(s * .7, .38, z * .28), (s * .74, .28, z * .3), (s * .71, .1, z * .285), (s * .69, .02, z * .275)], 3), rect(.07, .07, .012), scale=np.linspace(1.1, .8, 10))
            m.box('gilt', (s * .69, .015, z * .275), (.07, .03, .07), .008, seg=1)


@model('screenwall')
def screen_(m):
    for i in range(5):
        x = (i - 2) * .62; a = 15 if i % 2 else -15
        with at(m, x, 0, 0, ry=a):
            for s in (1, -1): m.box('blacklac', (s * .28, 1.1, 0), (.06, 2.2, .05), .01, seg=1)
            for y, h in ((.08, .1), (.42, .06), (1.95, .06), (2.17, .06)): m.box('blacklac', (0, y, 0), (.52, h, .05), .01, seg=1)
            m.box('blacklac', (0, 1.1, 0), (.52, 2.1, .03), 0)
            for f, z in (('+z', .016), ('-z', -.016)):
                u0 = i / 5 if z > 0 else (4 - i) / 5
                m.decal('inkscape', (0, 1.185, z), .5, 1.46, f, sub=(u0, 0, u0 + .2, 1))
                m.decal('carving', (0, .26, z), .46, .24, f, mat='gilt'); m.decal('fret', (0, 2.06, z), .5, .14, f, mat='gilt')


@model(lod=.06)
def censer(m):
    B = 'oldbronze'
    revolve(m, B, [(0, .42), (.3, .43), (.5, .52), (.6, .7), (.58, .88), (.54, .96), (.62, 1.02), (.62, 1.06), (.52, 1.06), (.5, .96), (0, .95)], n=32, smooth=60)
    for i in range(4): revolve(m, 'decal', [(.607, .7), (.59, .88)], n=8, arc=TAU / 4, a0=i * TAU / 4, tile='taotie', sub=(0, .35, 1, .6), smooth=60)
    revolve(m, 'ash', [(.51, .99), (0, 1.02)], n=20)
    for i in range(3):
        a = i / 3 * TAU; o = (math.sin(a), math.cos(a)); hoof(m, B, (o[0] * .36, .5, o[1] * .36), .5, .075, o)
    for s in (1, -1): sweep(m, B, fillet([(s * .56, 1.04, -.12), (s * .62, 1.28, -.12), (s * .62, 1.28, .12), (s * .56, 1.04, .12)], .06), rect(.04, .05, .01))
    for i in range(5):
        a, b = ((i - 2) * .05, .98, 0), ((i - 2) * .08, 1.38 + .03 * (i % 2), .02 * (i % 3 - 1))
        m.cyl('signal', a, b, .007, n=5); m.ball('ember', b, .011, 6)


@model(lod=.06)
def drum(m):
    c = (0, 1.3, 0)
    revolve(m, 'lacquer', [(.5, -.4), (.57, -.25), (.62, 0), (.57, .25), (.5, .4)], c, 32, (90, 0, 0), smooth=70)
    for i in range(4): revolve(m, 'gilt', [(.612, -.08), (.626, 0), (.612, .08)], c, 8, (90, 0, 0), TAU / 4, i * TAU / 4, tile='fret')
    for s in (1, -1):
        m.decal('drumskin', (0, 1.3, s * .402), 1.0, 1.0, '+z' if s > 0 else '-z', n=32, lift=0)
        with fine(m):
            for i in range(24): a = i / 24 * TAU; q = np.array([math.cos(a), math.sin(a), 0]); o = np.array(c) + q * .52 + (0, 0, s * .36); m.cyl('brass', o, o + q * .02, .016, .008, 5)
        x = s * .72
        sweep(m, 'timber2', spline([(x, 0, 0), (x * .98, .8, 0), (x, 1.4, 0), (x * 1.08, 1.65, 0)], 3), rect(.1, .12, .015))
        sweep(m, 'timber2', [(x, .08, -.5), (x, .05, -.3), (x, .05, .3), (x, .08, .5)], rect(.14, .1, .015))
        for z in (1, -1): rod(m, 'timber2', (x, .08, z * .35), (x, .5, 0), .06)
        m.cyl('castiron', (s * .6, 1.3, 0), (x, 1.3, 0), .03, n=8); finial(m, (x * 1.08, 1.64, 0), .05)
    m.box('timber2', (0, .3, 0), (1.44, .08, .08), .01, seg=1)


@model(lod=.05)
def banner(m):
    m.cyl('timber2', (0, 0, 0), (0, 5, 0), .055, .04, 8); m.cyl('timber2', (-.1, 4.8, 0), (1.32, 4.8, 0), .03, n=6)
    finial(m, (0, 4.98, 0), .06, 'brass2'); m.ball('brass2', (1.33, 4.8, 0), .045, 8)
    revolve(m, 'stone', [(0, 0), (.26, 0), (.26, .12), (.2, .18), (.2, .28), (.12, .32), (0, .32)], n=12)
    def f(u, v):
        tail = (1 - v) ** 8 * .35 * (1 - np.abs(u - .5) * 2)
        y = 2.2 + v * 2.58 + tail
        z = (np.sin(u * 9 + v * 2) * .035 + np.sin(v * 6 + u * 2) * .07) * (1.1 - v)
        return np.stack([.1 + u * 1.1 + np.sin(v * 5) * .02 * (1 - v), y, z], -1)
    u, v = np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 1, 22))
    edge = (np.minimum(u, 1 - u) < .1) | (v > .95)
    cloth(m, 'cloth', f, 13, 22, tint=np.where(edge, .55, 1.0))
    with fine(m):
        for i in range(5): m.ring('rope', (.15 + i * .25, 4.8, 0), .04, .01, 'x', 8, 4)


@model(lod=.04)
def candles(m):
    for i in range(3):
        a = i / 3 * TAU; c, s = math.sin(a), math.cos(a)
        sweep(m, 'castiron', spline([(0, .25, 0), (c * .12, .15, s * .12), (c * .2, .04, s * .2), (c * .26, .02, s * .26)], 3), circle(.018, 6), smooth=80)
    turned(m, 'castiron', (0, .2, 0), 1.15, .035, 'spool', 8)
    m.ring('castiron', (0, 1.36, 0), .26, .012, n=24, k=5)
    rr = random.Random(1)
    for i in range(6):
        a = i / 6 * TAU; x, z = math.sin(a) * .26, math.cos(a) * .26; h = rr.uniform(.16, .28)
        if i % 2 == 0: sweep(m, 'castiron', spline([(0, 1.25, 0), (x * .6, 1.28, z * .6), (x, 1.36, z)], 3), circle(.01, 5))
        revolve(m, 'castiron', [(0, 1.36), (.05, 1.38), (.055, 1.4), (0, 1.39)], (x, 0, z), 10, two=True)
        m.cyl('wax', (x, 1.39, z), (x, 1.39 + h, z), .024, .022, 8)
        revolve(m, 'warmlamp', [(0, 0), (.014, .015), (.012, .035), (0, .07)], (x, 1.4 + h, z), 8, smooth=80)


@model(ao=.3, lod=3)
def monument(m):  # the Pendulum Monument: two metal towers 150 tall, a mirror weight on a nearly invisible line
    for s in (1, -1):
        X = s * 40
        # each tower is a bundle of tapering blades around a core, like a drawn-out pylon
        def sec(y, k=1.0):
            t = y / 150; w, d = (7 - 3.5 * t) * k, (9 - 3.6 * t) * k; c = w * .35
            return [(X + px, y, pz) for px, pz in ((w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c), (-w + c, -d), (w - c, -d), (w, -d + c))]
        surf(m, 'monum', np.array([sec(y, .72) for y in (0, 50, 100, 150)]), wrap=True, caps=True, recalc=True, smooth=20)
        for i in range(4):
            a = i / 4 * TAU + TAU / 4 * .5; cx, cz = math.cos(a), math.sin(a)
            P = []
            for y in np.linspace(0, 150, 11):
                t = y / 150; flare = 1 + .25 * (1 - t) ** 4
                P.append((X + cx * (6.2 - 3 * t) * min(flare, 1.08), y, cz * (8 - 3.4 * t) * flare * .95))
            sweep(m, 'monum2', P, [(1.6, 0), (0, 2.4), (-1.6, 0), (0, -2.4)], scale=np.linspace(1.3, .6, 11), smooth=20)
        for y in range(12, 146, 24):
            surf(m, 'monum2', np.array([sec(y, .8), sec(y + .6, .86), sec(y + 1.6, .86), sec(y + 2.2, .8)]), wrap=True, caps=True, recalc=True, smooth=20)
        for y in range(12, 134, 24):
            for z in (1, -1):
                t0, t1 = y / 150, (y + 24) / 150
                rod(m, 'monum', (X - (5 - 2.5 * t0), y + 2, z * (6.6 - 2.8 * t0)), (X + (5 - 2.5 * t1), y + 24, z * (6.6 - 2.8 * t1)), .7)
        surf(m, 'monum', np.array([sec(0, 1.0), sec(4, 1.0), sec(8, .8)]), wrap=True, caps=True, recalc=True, smooth=20)
        m.cyl('dimcyan', (X - s * 5.3, 10, 0), (X - s * 3.0, 140, 0), .3, n=4)
        m.cyl('monum2', (X, 150, 0), (X, 162, 0), 2.2, .2, 4, smooth=0)
    # lenticular crossbeam
    xs = np.linspace(-44, 44, 17)
    sweep(m, 'monum', [(x, 150, 0) for x in xs], [(5, 0), (3, 3.5), (-3, 3.5), (-5, 0), (-3, -3.5), (3, -3.5)], scale=[(.6 + .4 * abs(x / 44) ** 1.5, .7 + .5 * abs(x / 44) ** 2) for x in xs], smooth=30)
    for s in (1, -1): sweep(m, 'monum2', spline([(s * 37, 128, 0), (s * 33, 140, 0), (s * 24, 147, 0), (s * 12, 148.5, 0)], 4), rect(2.5, 2, .4), scale=np.linspace(1.3, .5, 13))
    revolve(m, 'monum2', [(0, 143), (2, 144), (4, 147), (4, 153), (0, 155)], n=16)
    m.part('bob', (0, 146, 0))
    m.cyl('steel', (0, 146, 0), (0, 51, 0), .12, n=6)
    prof = [(10 * math.sin(t) ** 1.3 * (1 - .25 * math.cos(t)) * .93, 32 - 20 * math.cos(t)) for t in np.linspace(0, math.pi, 33)]
    prof[0] = (0, 12); prof[-1] = (0, 52)
    revolve(m, 'chrome', prof, n=48, smooth=80)
