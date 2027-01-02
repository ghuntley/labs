import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *

k = Kit('tr-drain', 12); k.micro = 0.03; k.micro_min = 0.15; k.micro_max = 31
slime = L('concrete_dark', 'slime', tint='#3a4a48', wet=1, grime=1)
rust = L('metal_dark', 'drain', tint='#3a4448', wet=0.8, grime=1)
dark = L('metal_dark', 'drain', tint='#2a3236', wet=0.5)
steel = L('metal_brushed', 'drain', tint='#70787c')
gunk = T('gunk'); k.wrap.add(gunk.name)
black = M('void', '#000000', 1)
lampm = E('search', '#d8ecff', 8)
hatchm = E('hatch', '#e0f0ff', 6)
glint = E('glint', '#7cc8ff', 3)
red = E('pipered', '#ff3a30', 2.5)
bore = L('metal_dark', 'bore', tint='#3a4448', wet=0.6, grime=0.7, scale=1.5)
rib = L('metal_brushed', 'ribs', tint='#4c565a', wet=0.5, grime=0.6)


def path(u):
    return V((math.sin(u * 7) * 6, 60 - u * 60, u * 130 + math.cos(u * 5) * 3))


# pipe: radius 3.2, inward faces
N, M_ = 120, 20
rings, frames = [], []
for i in range(N + 1):
    u = -0.05 + 1.1 * i / N; p = path(u); t = (path(u + 0.005) - p).normalized()
    a = t.cross(V((0, 1, 0))).normalized(); b = a.cross(t)
    if b.y < 0: b = -b
    frames.append((p, a, b, t))
    r = 3.4 + (0.25 if i % 6 == 0 else 0)
    rings.append([p + (a * math.cos(TAU * j / M_) + b * math.sin(TAU * j / M_)) * r for j in range(M_)])
    if i % 6 == 0:
        k.tube(rib, [p + (a * math.cos(TAU * j / M_) + b * math.sin(TAU * j / M_)) * 3.3 for j in range(M_ + 1)], 0.2, 6)
        for s in (-1, 1):
            d = (a * s * 0.8 + b * 0.6).normalized()
            k.box(rib, *(p + d * 3.15), 0.5, 0.3, 0.5)
        # bolted gussets around the rib
        with k.detail(2):
            for j in range(8):
                ang = (j + .5) * TAU / 8; d = a * math.cos(ang) + b * math.sin(ang)
                k.beam(rib, p + d * 3.45 - t * 0.7, p + d * 3.15, 0.12, 0.2); k.beam(rib, p + d * 3.45 + t * 0.7, p + d * 3.15, 0.12, 0.2)
            k.sphere(red if (i // 6) % 3 == 2 else glint, *(p + d * 2.9), 0.13, 8, 4)
# conduits running the length of the bore
for ang, rr in ((0.15, 0.12), (0.3, 0.08), (PI - 0.2, 0.14), (PI * 0.45, 0.1), (PI * 0.56, 0.07)):
    k.tube(rib, [p + (a * math.cos(ang) + b * math.sin(ang)) * 3.2 for p, a, b, t in frames[::2]], rr, 5)
# sludge gathered in the lower flanks of the bore, beside the torrent
with k.group('bore', noshadow=1, nogi=1):
    for i in range(0, N - 6, 6):
        for side in (0, 1):
            span = k.rnd(0.35, 0.6); a0 = -0.75 if side == 0 else PI + 0.75 - span
            def f(u, v, i=i, a0=a0, span=span):
                g = i + 0.5 + v * 5.0; j = min(N - 1, int(g)); w = g - j
                p, a, b, t = (frames[j][c].lerp(frames[j + 1][c], w) for c in range(4))
                ang = a0 + u * span; r = 3.45 - 0.2 * math.sin(u * PI) * min(1, 4 * min(v, 1 - v))
                return p + (a * math.cos(ang) + b * math.sin(ang)) * r
            o = f(0, 0); n_ = (f(.1, 0) - o).cross(f(0, .1) - o)
            # runs follow the flow down the pipe
            k.grid(gunk, f, 5, 6, flip=n_.dot(frames[i][0] - o) < 0, uv=lambda u, v, i=i, span=span: (u * span * 3.4 + i, v * 7))
# choose winding so faces point inward
r0 = rings[0]; n = (r0[1] - r0[0]).cross(rings[1][0] - r0[0])
if n.dot(path(-0.05) - r0[0]) < 0: rings = [r[::-1] for r in rings]
with k.group('bore', noshadow=1, nogi=1):
    k.loft(bore, [r + [r[0]] for r in rings], closed=False, uv=[(j / M_ * 21, i * 1.45) for i in range(N + 1) for j in range(M_ + 1)])

with k.group('junk'):
    k.rock(L('metal_rust', 'junk', tint='#a08068', grime=0.4), 0, 0, 0, 0.55, (1.2, 0.8, 1), 1, 0.35)
    k.rod(steel, (-0.9, -0.3, 0), (0.9, 0.4, 0.2), 0.08, 6)
    k.rod(steel, (0, -0.8, 0.2), (0.2, 0.8, -0.2), 0.06, 6)
    k.box(rib, 0.2, 0.1, -0.3, 0.9, 0.08, 0.6, yaw=0.5, pitch=0.4)
    k.sphere(red, 0, 0.1, -0.55, 0.13, 6, 4); k.sphere(red, 0.3, 0.4, -0.2, 0.08, 6, 4)

# sump basin around (0, 0, 200)
CZ = 200
def wr(a, y):
    r = 16 + 1.2 * math.sin(a * 7 + y * 0.3) + 0.6 * math.sin(a * 17 - y * 0.7) + max(0, y - 18) * 0.8
    # held flat behind the main outflow so the wall never swallows its mouth
    d = abs((a + PI / 2 + PI) % TAU - PI); t = min(1, max(0, (d - 0.3) / 0.3)); t = t * t * (3 - 2 * t)
    h = min(1, max(0, (y - 4.5) / 2.5)); h = h * h * (3 - 2 * h)
    return 15.6 + 1.8 * h + (r - 15.6 - 1.8 * h) * t
def wp(a, y, off=0.0):
    r = wr(a, y) - off; return (math.cos(a) * r, y, CZ + math.sin(a) * r)
def wall(u, v): return wp(u * TAU, -8 + v * 40)
# u runs with the angle and v upward, so u x v faces the middle of the sump.
k.grid(slime, wall, 96, 40)
# outflow mouth at (0, 9, 186)
with k.at(0, 9, 185, pitch=PI / 2):
    k.lathe(rust, [(3.6, -4), (3.6, 1.5), (3.2, 1.8), (2.8, 1.6), (2.8, -3)], n=24)
    k.cyl(black, 0, -0.5, 0, 2.9, 0.1, 20)
    for y in (-0.6, 0.6): k.lathe(rust, [(3.6, y), (3.85, y + .05), (3.85, y + .3), (3.6, y + .35)], n=24, smooth=False)
    for i, x, z, a in k.ring_of(16, 3.4): k.cyl(steel, x, 1.6, z, 0.1, 0.2, 6)
    for i, x, z, a in k.ring_of(8, 3.6, 0.4):
        with k.at(x, 0, z, a): k.side(rust, [(0, -2.5), (1.6, -2.5), (0, 0.5)], 0.25)


def flow(a, y0, y1, w, th=0.5, nu=10, nv=12, seed=0.0, flare=1.3):
    """A sheet of sludge clinging to the wall from y0 down to y1. It swells into runs across its
    width and sinks back into the wall at its edges and its head."""
    H = y0 - y1; runs = max(2, round(w / 0.9))
    def f(u, v):
        t = 1 - v                                   # 0 at the head, 1 at the foot
        y = y0 - H * t
        ww = w * (0.7 + (flare - 0.7) * t) * (1 + 0.12 * math.sin(t * 7 + seed * 1.7))
        ang = a + (u - .5) * ww / 16 + 0.015 * math.sin(t * 4 + seed)
        edge = math.sin(u * PI) ** 0.6
        head = min(1, t * H / 1.6); head = head * head * (3 - 2 * head)
        ridge = 0.72 + 0.28 * math.sin(u * runs * TAU + seed + t * 2.5)
        clot = 0.85 + 0.15 * math.sin(t * H * 1.3 + u * 5 + seed * 3)
        foot = 1 + 0.4 * max(0, 1 - y / 2.5)        # it gathers where it meets the water
        return wp(ang, y, -0.25 + (th * foot + 0.25) * edge * head * ridge * clot)
    # u runs with the angle and v upward, so u x v faces the middle of the sump.
    k.grid(gunk, f, nu, nv, uv=lambda u, v: (u * w + seed * 1.37, v * H + seed * 0.71))


# the apron of sludge under the outflow
flow(-PI / 2, 6.0, -1.5, 8, 0.7, 24, 14, 0.5, 1.3)
for i in range(12):
    x = k.rand(-3.6, 3.6); l = k.rand(3, 7); o = k.rand(0, .5); r = k.rnd(0.12, 0.24)
    a = -PI / 2 + x / 16
    k.spline(gunk, [wp(a, 5.8 - abs(x) * .2, 0.3), wp(a, 4.4, 0.6 + o * .3), wp(a + .01, 2.4, 0.6 + o * .3), wp(a + .01, max(-1, 6 - l), 0.6)], lambda u, r=r: r * (1 - u * 0.5) * (1 + .2 * math.sin(u * 11)), 4, 8)
mouths = []
for i in range(5):
    a = 0.6 + i * 1.1; y = k.rand(4, 14); mouths.append((a, y))
    with k.at(math.cos(a) * 15, y, CZ + math.sin(a) * 15, math.atan2(-math.cos(a), -math.sin(a)), PI / 2):
        k.lathe(rust, [(1.6, -4), (1.6, 0.4), (1.85, 0.45), (1.85, 0.7), (1.6, 0.75), (1.6, 1), (1.5, 1.1), (1.35, 1.1), (1.3, 1.0), (1.3, -2)], n=20, smooth=False); k.cyl(black, 0, 0, 0, 1.35, 0.1, 16)
        for j, x, z, _ in k.ring_of(8, 1.72): k.cyl(steel, x, 0.7, z, 0.06, 0.1, 5)
        if i % 2:
            for j in (-0.8, -0.4, 0, 0.4, 0.8): k.rod(steel, (j, 0.8, -1.3), (j, 0.8, 1.3), 0.05, 5, cap=False)
    flow(a, y - 0.8, -1.5, 3.0, 0.5, 12, 16, i + 1, 1.6)
for i in range(22):
    a = -PI / 2 + 0.6 + (TAU - 1.2) * (i + k.rnd(0.1, 0.9)) / 22
    y = k.rnd(5, 17); w = k.rnd(1.6, 4.0)
    # keep clear of the side outflows, which have flows of their own
    if any(abs((a - b + PI) % TAU - PI) * 16 < w * 0.8 + 2.2 for b, _ in mouths): continue
    with k.detail(0 if i % 2 else 2):
        flow(a, y, -1.5, w, k.rnd(0.2, 0.4), 10, 16, i + 7, k.rnd(1.1, 1.5))
# slime runs painted between the flows
for i in range(24):
    a, y, w, h = k.rnd(0, TAU), k.rnd(3, 17), k.rnd(2.5, 5), k.rnd(4, 8)
    kind = k.any(['slime', 'slime', 'damp', 'stain'])
    decal_on(k, kind, lambda u, v: wp(a + (u - .5) * w / 16, y - h * (1 - v), 0.15), 8, 8)
# ironwork: ring girders, risers and a broken catwalk
for y in (11.5, 17):
    pts = [(math.cos(a) * 14.3, y, CZ + math.sin(a) * 14.3) for a in [-PI / 2 + 0.45 + (TAU - 0.9) * j / 48 for j in range(49)]]
    k.tube(rust, pts, 0.35, 8)
    for j in range(0, 49, 4):
        a = -PI / 2 + 0.45 + (TAU - 0.9) * j / 48
        k.beam(rust, pts[j], wp(a, y - 1.5, -0.5), 0.3, 0.4)
        with k.along(V(pts[max(0, j - 1)]).lerp(V(pts[j]), .8) if j else V(pts[j]), V(pts[min(48, j + 1)]).lerp(V(pts[j]), .8) if j < 48 else V(pts[j])):
            k.cyl(steel, 0, 0, 0, 0.48, 0.3, 10)
for a in (0.2, 1.2, 2.3, 3.4, 5.6):
    x, z = math.cos(a) * 14.0, CZ + math.sin(a) * 14.0
    k.rod(rust, (x, -2, z), (x, 26, z), 0.5, 12, cap=False)
    for y in range(1, 24, 4): k.lathe(steel, [(0.5, 0), (0.68, .05), (0.68, .3), (0.5, .35)], x, y, z, 12, smooth=False)
for a0, a1, y in ((0.3, 1.1, 7.5), (2.4, 3.3, 5.0)):
    n = 10
    for j in range(n):
        a = a0 + (a1 - a0) * j / n; b = a0 + (a1 - a0) * (j + 1) / n
        P = lambda t, r, h=0: (math.cos(t) * r, y + h, CZ + math.sin(t) * r)
        sag = -0.08 * max(0, j - 6) ** 2
        if j == 8: continue
        c = (a + b) / 2; k.box(rust, *P(c, 13.6, sag), 13.6 * (b - a) - 0.05, 0.12, 1.4, yaw=math.atan2(-math.cos(c), -math.sin(c)))
        k.rod(steel, P(a, 12.95, sag), P(a, 12.95, sag + 1.1), 0.04, 5)
        if j < 7: k.rod(steel, P(a, 12.95, 1.1), P(b, 12.95, 1.1), 0.04, 5, cap=False); k.rod(steel, P(a, 12.95, .55), P(b, 12.95, .55), 0.025, 4, cap=False)
        if j % 3 == 0: k.beam(rust, P(a, 13.0, sag), wp(a, y - 2.5, -0.5), 0.2, 0.25)
# refuse washed up against the walls
def flotsam(x, y, z):
    r = k.q.random(); a = k.rnd(0, TAU)
    if r < .3:
        with k.at(x, y, z, a, k.rnd(1.2, 1.8)): drum(k, rust, steel, 0, -0.4, 0, 0.4, 1.1, 10)
    elif r < .55: slab(k, slime, x, y, z, k.rnd(1, 2.2), k.rnd(.8, 1.5), 0.3, a, k.rnd(-.5, .5), k.rnd(-.4, .4), rebar=rust)
    elif r < .75: k.tube(steel, [(x, y - .5, z), (x + .5, y + .6, z + .3), (x + 1.4, y + .9, z + .2)], 0.12, 6)
    else: k.sphere(gunk, x, y - 0.1, z, k.rnd(.6, 1.2), 10, 5, (1.3, .35, 1))
def shore():
    a = k.rnd(-PI / 2 + 0.5, 3 * PI / 2 - 0.5); r = k.rnd(11.5, 14.5); return math.cos(a) * r, CZ + math.sin(a) * r
scatter(k, 22, shore, flotsam, 0, 1.5, y=0.0, tier=1)
scatter(k, 14, shore, flotsam, 0, 1.2, y=0.0, tier=2)

# underside of the ship with the square hatch
with k.group('belly'):
    y = 17
    for sx, sz, w, d in ((-8, 0, 12, 30), (8, 0, 12, 30), (0, -8.5, 4, 13), (0, 8.5, 4, 13)):
        k.box(dark, sx, y + 1, CZ + sz, w, 2, d)
    k.box(hatchm, 0, y + 3, CZ, 4, 0.1, 4)
    for s in (-1, 1):
        k.box(steel, s * 2.1, y + 1.5, CZ, 0.2, 3, 4.4); k.box(steel, 0, y + 1.5, CZ + s * 2.1, 4.4, 3, 0.2)
    for i in range(12):
        if abs(i * 2.5 - 14) > 3: k.box(steel, 0, y - 0.1, CZ - 14 + i * 2.5, 28, 0.3, 0.3)
    for sx, sz, w, d in ((-8, 0, 12, 30), (8, 0, 12, 30), (0, -8.5, 4, 13), (0, 8.5, 4, 13)):
        ceiling(k, [dark, dark, rib], sx - w / 2, CZ + sz - d / 2, sx + w / 2, CZ + sz + d / 2, y, cell=(3, 2.5), gap=0.08, t=0.06, jitter=0.03)
    for x in (-7, 7, -11, 11): k.rod(rib, (x, y - 0.45, CZ - 15), (x, y - 0.45, CZ + 15), 0.2, 8, cap=False)
    for s in (-1, 1):
        k.box(steel, s * 2.4, y - 0.15, CZ, 0.5, 0.3, 5.3); k.box(steel, 0, y - 0.15, CZ + s * 2.4, 5.3, 0.3, 0.5)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.cyl(steel, sx * 4, y - 0.6, CZ + sz * 4, 0.5, 0.6, 12); k.cyl(lampm, sx * 4, y - 0.65, CZ + sz * 4, 0.4, 0.05, 12)

with k.group('claw'):
    k.lathe(dark, [(0.2, 0.6), (0.45, 0.8), (0.4, 1.4), (0.15, 1.7), (0.001, 1.7)], n=12)
    k.torus(steel, 0, 0.7, 0, 0.4, 0.06, 16, 6)
    k.torus(steel, 0, 1.3, 0, 0.41, 0.04, 16, 5); k.cyl(steel, 0, 1.6, 0, 0.12, 0.3, 10)
    for i, x, z, a in k.ring_of(8, 0.44): k.box(steel, x, 1.05, z, 0.06, 0.3, 0.06, yaw=a)
with k.group('finger'):
    k.tube(steel, [(0, 0, 0), (0.5, -0.5, 0), (0.55, -1.3, 0), (0.2, -1.9, 0)], lambda u: 0.08 - u * 0.04, 6)
    for y, x in ((-0.5, 0.5), (-1.3, 0.55)):
        k.sphere(dark, x, y, 0, 0.11, 8, 6); k.rod(steel, (x, y, -0.13), (x, y, 0.13), 0.05, 6)
    k.rod(dark, (0.1, 0.05, 0), (0.62, -0.9, 0), 0.03, 5)
k.export()
