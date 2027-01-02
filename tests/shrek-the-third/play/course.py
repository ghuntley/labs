"""Builds the furniture of riding and flying courses: tournament posts, woodland waymarks, a jousting ring and a sky hoop.
  blender -b --python tests/shrek-the-third/play/course.py
Each piece is a named node centred on the origin. games/shrek-the-third/play/course.js places them."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
from kit import Model, TAU
from mathutils import Vector, Matrix, Euler

R = random.Random(11)
m = Model('course', 11); m.jitter = 0.06
RED, CREAM, BLUE = 'b02a30', 'f0e6cc', '2c4c90'
PI = math.pi


def hoop(spec, R0, prof, n=48, a0=0, a1=TAU, twist=0, z=0):
    """Sweep a closed profile [(dr, dz), ...] round the Z axis."""
    full = abs(a1 - a0 - TAU) < 1e-4
    bm = bmesh.new(); rings = []
    for i in range(n if full else n + 1):
        a = a0 + (a1 - a0) * i / n; tw = twist * TAU * i / n; c, s = math.cos(tw), math.sin(tw)
        rings.append([bm.verts.new((math.cos(a) * (R0 + dr * c - dz * s), math.sin(a) * (R0 + dr * c - dz * s), z + dr * s + dz * c)) for dr, dz in prof])
    k = len(prof)
    for i in range(n):
        A, B = rings[i], rings[(i + 1) % len(rings)]
        for j in range(k): bm.faces.new((A[j], A[(j + 1) % k], B[(j + 1) % k], B[j]))
    if not full: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m.emit(spec, bm, smooth=True)


circ = lambda r, n=8, dr=0, dz=0: [(dr + r * math.cos(TAU * i / n), dz + r * math.sin(TAU * i / n)) for i in range(n)]
def star(r0, r1, n=8): return [(math.sin(i * PI / n) * (r0 if i % 2 == 0 else r1), math.cos(i * PI / n) * (r0 if i % 2 == 0 else r1)) for i in range(2 * n)]
def at(a, r, z=0): return (math.cos(a) * r, math.sin(a) * r, z)


def leaf(spec, p, yaw, pitch, roll, L, W):
    with m(*p, ry=yaw, rx=pitch, rz=roll):
        m.grid(spec, 2, 3, lambda u, v: ((u - .5) * W * math.sin(PI * min(.97, max(.03, v))) ** .8, v * L, abs(u - .5) * W * .5 - v * v * L * .35))


def lantern(x, y, z, s=1.0):
    with m(x, y, z, s=s):
        m.lathe('bark#4a4038', 0, -.3, 0, [(0, -.08), (.05, -.04), (.13, 0), (.14, .04)], n=6, smooth=False)
        m.lathe('glow', 0, -.27, 0, [(.1, 0), (.13, .26)], n=6, smooth=False)
        for i in range(6):
            a = i * TAU / 6; m.beam('bark#4a4038', (math.sin(a) * .115, -.28, math.cos(a) * .115), (math.sin(a) * .145, 0, math.cos(a) * .145), .022, bev=0)
        m.lathe('bark#4a4038', 0, -.01, 0, [(.18, 0), (.17, .03), (.07, .12), (.04, .16), (0, .2)], n=6, smooth=False)
        m.torus('bark#4a4038', 0, .22, 0, .04, .01, n=8, m=4, rx=PI / 2)


# ---------------------------------------------------------------- tournament post (pennant hangs from y = 3.3)
m.group = 'post'
m.lathe('paint#6a4a30', 0, -.3, 0, [(.2, 0), (.2, .4), (.15, .46), (.13, .62), (.09, .7)], n=8, smooth=False)
m.lathe('gilt', 0, .08, 0, [(.205, 0), (.215, .03), (.2, .06)], n=8, smooth=False, cap=False)
# spiral-painted shaft
H0, H1 = .38, 3.35
for k in range(4):
    def fn(u, v, k=k):
        y = H0 + (H1 - H0) * v; a = (k + u) * TAU / 4 + y * 3.0; r = .075 - .03 * v
        return (math.sin(a) * r, y, math.cos(a) * r)
    m.grid('paint#' + (RED if k % 2 else CREAM), 3, 28, fn)
for y, r in ((.4, .085), (2.6, .065)):
    m.lathe('gilt', 0, y, 0, [(r, 0), (r + .02, .03), (r + .02, .07), (r, .1)], n=10)
m.lathe('gilt', 0, 3.35, 0, [(.045, 0), (.075, .03), (.04, .07), (.08, .13), (.065, .19), (.02, .24), (0, .38)], n=10)
SH = [(-.4, .45), (.4, .45), (.4, .05), (.32, -.2), (.18, -.38), (0, -.5), (-.18, -.38), (-.32, -.2), (-.4, .05)]
with m(0, 2.2, -.09, ry=PI, s=.4):
    m.prism('gilt', SH, .05, b=0)
    m.prism('paint#' + BLUE, [(x * .86, y * .86) for x, y in SH], .05, 0, 0, .025, b=.01)
    m.prism('gilt', star(.24, .1, 6), .04, 0, .05, .06, b=0)

# ---------------------------------------------------------------- woodland waymark: a crooked staff with a hanging lantern
m.group = 'waymark'
staff = [(0, -.3, 0), (.03, .8, 0), (-.05, 1.8, .03), (.02, 2.7, 0), (-.2, 3.3, 0), (-.6, 3.45, 0), (-.85, 3.25, 0)]
m.tube('bark', staff, lambda u: .1 - .065 * u, n=8, steps=22, lump=.12)
m.tube('bark', [(-.02, 2.1, 0), (.2, 2.4, .05), (.3, 2.75, .02)], lambda u: .04 - .03 * u, n=6, steps=6)
for i in range(5):
    m.torus('bark#e0c090', 0, 1.2 + i * .045, 0, .095, .025, n=10, m=4)
for i in range(3):
    m.torus('bark#e0c090', -.04, 2.0 + i * .045, .02, .08, .022, n=10, m=4)
m.cyl('bark#4a4038', -.78, 3.12, 0, .012, .2, n=4)
lantern(-.78, 2.82, 0, 1.35)
for i in range(9):
    y = .3 + i * .27; a = i * 2.4
    leaf('leaf#' + R.choice(['5c8a34', '6f9a3a', '4a7a30']), (math.sin(a) * .08, y, math.cos(a) * .08), a, .9, 0, .26, .14)

# ---------------------------------------------------------------- jousting ring
m.group = 'ring'
hoop('gilt', .62, [(.07, 0), (.05, .05), (0, .065), (-.05, .05), (-.07, 0), (-.05, -.05), (0, -.065), (.05, -.05)], n=40)
hoop('glow', .53, circ(.018, 5), n=40)
for i in range(8):
    a = i * TAU / 8
    with m(*at(a, .7), rz=a - PI / 2):
        m.lathe('gilt', 0, -.02, 0, [(.05, 0), (.07, .05), (.03, .1), (0, .24 if i % 2 == 0 else .16)], n=6, smooth=False, sz=.6)
    with m(*at(a + TAU / 16, .62)):
        m.ball('glow', 0, 0, 0, .04, .04, .085, n=1, smooth=False)
# crown on top
crown = [(-.2, 0), (.2, 0), (.25, .26), (.12, .13), (0, .32), (-.12, .13), (-.25, .26)]
m.prism('gilt', [(x * .7, y * .7) for x, y in crown], .06, 0, .67, 0, b=.012)

# ---------------------------------------------------------------- woodland wreath
m.group = 'wreath'
for k in range(3):
    pts = [at(TAU * i / 48, .62 + .035 * math.cos(TAU * i / 8 + k * TAU / 3), .035 * math.sin(TAU * i / 8 + k * TAU / 3)) for i in range(49)]
    m.tube('bark', pts, .035, n=5, steps=48, cap=False)
hoop('glow', .55, circ(.016, 5), n=40)
for i in range(34):
    a = TAU * i / 34 + R.uniform(-.05, .05); side = 1 if i % 2 else -1
    with m(*at(a, .62), rz=a - PI / 2):
        leaf('leaf#' + R.choice(['5c8a34', '7aa040', '4a7a30', 'c8a030']), (0, 0, R.uniform(-.04, .04)), R.uniform(-.6, .6), 0, 1.57 + side * .7, .3, .15)
for i in range(5):
    a = TAU * i / 5 + .3
    with m(*at(a, .63, -.07)):
        for j in range(5):
            b = j * TAU / 5; m.ball('glow', math.cos(b) * .05, math.sin(b) * .05, 0, .04, .04, .02, n=0)
        m.ball('glow', 0, 0, -.02, .035, n=0)

# ---------------------------------------------------------------- sky hoop (radius 2.7)
m.group = 'hoop'
R0 = 2.7
for k in range(2):
    hoop('gilt', R0, circ(.07, 6, .06), n=96, twist=16, a0=k * PI / 16, a1=k * PI / 16 + TAU)
hoop('gilt', R0 + .2, [(.05, 0), (0, .04), (-.05, 0), (0, -.04)], n=72)
hoop('glow', R0 - .17, circ(.035, 5), n=72)
for i in range(16):
    a = i * TAU / 16
    with m(*at(a, R0 + .22), rz=a - PI / 2):
        L = .75 if i % 2 == 0 else .4
        m.lathe('gilt', 0, 0, 0, [(.1, 0), (.13, .08), (.05, .2), (0, L)], n=4, smooth=False, sz=.5)
    if i % 2 == 0:
        with m(*at(a, R0), rz=a):
            m.lathe('gilt', 0, -.14, 0, [(.13, 0), (.19, .06), (.19, .22), (.13, .28)], n=8, smooth=False)
            m.ball('glow', 0, 0, 0, .11, .11, .25, n=1, smooth=False)
    else:
        with m(*at(a, R0 - .2), rz=a + PI / 2):
            m.lathe('gilt', 0, 0, 0, [(.05, 0), (0, .22)], n=4, smooth=False)
# scrolls between the rays
for i in range(8):
    a = (2 * i + .5) * TAU / 16
    for s in (-1, 1):
        with m(*at(a, R0 + .22), rz=a - PI / 2):
            pts = [(s * (.05 + .32 * (1 - t * .7) * math.sin(t * 5)), .02 + .3 * (1 - t * .6) * (1 - math.cos(t * 5)) * .6, 0) for t in [j / 8 for j in range(9)]]
            m.tube('gilt', pts, lambda u: .035 - .02 * u, n=4, steps=10)

# ---------------------------------------------------------------- hurdle for the gallop
m.group = 'hurdle'
for s in (-1, 1):
    x = s * 1.35
    m.box('paint#6a4a30', x, 0, 0, .5, .1, .9, b=.02)
    m.box('paint#' + CREAM, x, .1, 0, .16, 1.25, .16, b=.02)
    m.lathe('paint#d8a83a', x, 1.35, 0, [(.1, 0), (.12, .05), (.06, .1), (.1, .18), (0, .3)], n=8)
    m.beam('paint#6a4a30', (x, .6, 0), (x, .08, .4), .07, bev=0); m.beam('paint#6a4a30', (x, .6, 0), (x, .08, -.4), .07, bev=0)
for y in (.45, .85):
    for i in range(6):
        with m(-1.3 + i * 2.6 / 6, y, 0, rz=-PI / 2):
            m.cyl('paint#' + (RED if (i + (y > .5)) % 2 else CREAM), 0, 0, 0, .065, 2.6 / 6, n=8)

m.occlude(reach=.4, rays=10, floor=.55)
m.save()
