"""Prototypes for the fetus fields. view/tr-fields.js instances them along the flight laid out in fields.js.
Hang points for sacs travel in each group's `s` extra as flat [x, y, z, size, ...]."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *
from mathutils import noise
from sculpt import fetus_shape

k = Kit('tr-fields', 61)
chit = T('chitin')      # dark wet biomechanical hide
hose = T('hose')        # pale ribbed feed hose
iron = T('iron')        # bare machined metal
eye = E('harveye', '#70e0ff', 5)
lamp = E('harvlamp', '#fff0d0', 8)
ember = E('ember', '#ff5a30', 1.6)
flesh = T('fetus')
cord = T('cord')
armour = T('armour')    # seamed plating
k.wrap = {m.name for m in (chit, hose, iron, armour)}
SACS = {}


def hang(x, y, z, s=1.0):
    p = k.xf @ V(x, y, z)
    SACS.setdefault(k.g, []).extend([round(p.x, 3), round(p.y, 3), round(p.z, 3), round(s, 3)])


def sweep(mat, pts, r, n=8, seg=4, ribs=0, ribf=0, flat=1.0, lump=0.0, cap=True, seed=0):
    """Organic limb along a spline. r(u) radius; ribs swell periodically; flat squashes the section."""
    P = catmull(pts, seg) if seg else [V(p) for p in pts]
    t0 = (P[1] - P[0]).normalized()
    up = V(0, 1, 0) if abs(t0.y) < 0.9 else V(1, 0, 0)
    N = t0.cross(up).normalized()
    vs, F = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        N = N - t * N.dot(t)
        if N.length < 1e-5: N = t.orthogonal()
        N.normalize(); B = t.cross(N)
        u = i / (len(P) - 1)
        rr = r(u) if callable(r) else r
        if ribs: rr *= 1 + ribs * (abs(math.sin(u * ribf * PI)) ** 0.7 - 0.5) * 2
        for j in range(n):
            a = TAU * j / n
            d = N * math.cos(a) + B * math.sin(a) * flat
            q = rr * (1 + lump * noise.noise(p * 1.7 + d * 1.3 + V(seed, 0, 0))) if lump else rr
            vs.append(p + d * q)
    for i in range(len(P) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            F.append((i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j))
    if k.wraps(mat): k.skin(mat, vs, F, len(P), n, True)
    else: k.add(mat, vs, F, True)
    if cap:
        k.add(mat, vs[:n], [list(range(n))[::-1]]); k.add(mat, vs[-n:], [list(range(n))])
    return P


def thorn(mat, a, b, r, n=4, bend=0.3):
    a, b = V(a), V(b); m = a.lerp(b, 0.5) + V(0, (b - a).length * bend, 0)
    sweep(mat, [a, m, b], lambda u: r * (1 - u) + 0.004, n, 2 if n > 3 else 1, cap=False)


def collar(x, y, z, s, n=8):
    """The clawed socket a sac hangs from."""
    k.lathe(chit, [(0.13 * s, -0.1 * s), (0.15 * s, -0.04 * s), (0.09 * s, 0.03 * s), (0.05 * s, 0.1 * s)], x, y, z, n)
    if n >= 8:
        for i in range(4):
            a = i * TAU / 4 + 0.4
            c, d = math.cos(a), math.sin(a)
            sweep(chit, [(x + c * .1 * s, y, z + d * .1 * s), (x + c * .22 * s, y - .16 * s, z + d * .22 * s), (x + c * .29 * s, y - .34 * s, z + d * .29 * s)], lambda u: 0.025 * s * (1 - u) + 0.004, 3, 2, cap=False)


def bulb(mat, x, y, z, r, s=(1, 1, 1), n=8, m=5, lump=0.15):
    vs, F = [], []
    for j in range(m + 1):
        e = -PI / 2 + PI * j / m
        for i in range(n):
            a = TAU * i / n
            d = V(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))
            q = r * (1 + lump * noise.noise(d * 1.8 + V(x, y, z)))
            vs.append((x + d.x * q * s[0], y + d.y * q * s[1], z + d.z * q * s[2]))
    for j in range(m):
        for i in range(n):
            i2 = (i + 1) % n
            F.append((j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i))
    k.skin(mat, vs, F, m + 1, n, True)


def cuff(x, y, z, r, h, n=10, mat=None):
    """A chamfered band of plating around an upright."""
    b = min(h, r) * 0.2
    k.lathe(mat or armour, [(r * .8, 0), (r - b, 0), (r, b), (r, h - b), (r - b, h), (r * .8, h)], x, y, z, n, smooth=False)


def housing(x, y, z, w, h, d, yaw=0):
    k.blk(armour, x, y, z, w, h, d, bev=min(w, h, d) * 0.1, yaw=yaw)


def trunk_pts(H, sway, ph, n=6):
    return [(math.sin(ph + i * 1.1) * sway * (0.4 + i / n), -0.6 + (H + 0.6) * i / n, math.cos(ph * 1.3 + i * 0.9) * sway * (0.4 + i / n)) for i in range(n + 1)]


def at_u(pts, u):
    f = u * (len(pts) - 1); i = min(len(pts) - 2, int(f))
    return V(pts[i]).lerp(V(pts[i + 1]), f - i)


def at_h(P, y):
    for a, b in zip(P, P[1:]):
        if b.y >= y: return a.lerp(b, max(0, (y - a.y) / max(1e-4, b.y - a.y)))
    return P[-1]


# ------------------------------------------------------------------ tall growth columns for the thicket
def column(name, H, R, n_sac, lod, seed):
    k.r.seed(seed); Q = random.Random(seed * 7 + 1); rnd = Q.uniform
    with k.group(name, noshadow=1, nogi=1):
        ph = rnd(0, 6)
        pts = trunk_pts(H, 0.35, ph)
        rad = lambda u: R * (1.5 - 1.1 * u) * (1 + 4 * max(0, 0.12 - u))
        hi = lod > 1
        P = sweep(chit, pts, rad, 7 if hi else 4, 4 if hi else 1, ribs=0.12 if hi else 0, ribf=H * 1.3, lump=0.25 if hi else 0, seed=seed, cap=False)
        for i in range(5):
            a = i * TAU / 5 + rnd(-.3, .3); c, d = math.cos(a), math.sin(a)
            if not hi: continue
            sweep(chit, [(c * R * .5, 1.2, d * R * .5), (c * 0.9, 0.35, d * 0.9), (c * 1.8, -0.3, d * 1.8)], lambda u: R * (0.6 - 0.45 * u), 4, 2, cap=False)
        # braided feed lines climbing the trunk
        for i in range(2 if hi else 0):
            a0 = i * TAU / 2; L = []
            for j in range(13):
                y = j / 12 * H * 0.95; c = at_h(P, y); rr = rad(y / H) * 1.15 + 0.08 * math.sin(j * 1.7 + i)
                a = a0 + j * 0.75
                L.append((c.x + math.cos(a) * rr, y, c.z + math.sin(a) * rr))
            sweep(hose if i == 0 else chit, L, 0.07 if i == 0 else 0.05, 4 if hi else 3, 2 if hi else 1, cap=False)
        # knots of machinery on the trunk
        for i in range(4):
            y = H * (0.2 + i * 0.2) + rnd(-.3, .3); c = at_h(P, y); a = rnd(0, TAU); rr = rad(y / H)
            if hi:
                bulb(chit, c.x + math.cos(a) * rr, y, c.z + math.sin(a) * rr, rr * 0.9, (1, 1.5, 1), 7, 5, 0.3)
                if i % 2: k.lathe(iron, [(rr * 1.05, 0), (rr * 1.35, 0.05), (rr * 1.35, 0.16), (rr * 1.05, 0.2)], c.x, y + 0.5, c.z, 8)
                else: cuff(c.x, y - 0.7, c.z, rr * 1.3, 0.35, 8)
        # branches with hanging sacs
        for i in range(n_sac):
            y = 1.6 + (H - 2.2) * (i + rnd(0, .7)) / n_sac; c = at_h(P, y); a = i * 2.4 + rnd(-.4, .4)
            L = rnd(0.8, 1.5); s = rnd(0.75, 1.15)
            e = V(c.x + math.cos(a) * L, y + rnd(-.1, .4), c.z + math.sin(a) * L)
            m = c.lerp(e, 0.55) + V(0, 0.45, 0)
            sweep(chit, [c - V(0, 0.3, 0), m, e + V(0, 0.08, 0)], lambda u: 0.09 - 0.05 * u, 4 if hi else 3, 3 if hi else 1, cap=False)
            if hi:
                collar(e.x, e.y, e.z, s, 8 if i % 3 == 0 else 5)
                if i % 2: k.cable(chit, c - V(0, 0.9, 0), e + V(0, 0.05, 0), 0.35, 0.018, 4, 3)
                else: thorn(chit, m, m + V(math.cos(a + 1) * .4, .5, math.sin(a + 1) * .4), 0.04, 3)
            hang(e.x, e.y, e.z, s)
        for i in range(12):
            y = rnd(0.8, H); c = at_h(P, y); a = rnd(0, TAU); L = rnd(.4, 1.0); up = rnd(.1, .7)
            if hi or i % 4 == 0: thorn(chit, c, c + V(math.cos(a) * L, up, math.sin(a) * L), 0.06, 3)
        top = P[-1]
        for i in range(3):
            a = i * 2.1 + ph
            sweep(chit, [top - V(0, .6, 0), top + V(math.cos(a) * .6, .6, math.sin(a) * .6), top + V(math.cos(a) * 1.3, .5, math.sin(a) * 1.3)], lambda u: R * .4 * (1 - u) + .01, 4 if hi else 3, 3 if hi else 1, cap=False)


column('colA', 9, 0.32, 9, 2, 1); column('colB', 7, 0.26, 7, 2, 2)
column('colAlo', 9, 0.32, 9, 1, 1); column('colBlo', 7, 0.26, 7, 1, 2)


# ------------------------------------------------------------------ hero column for the opening close-up
with k.group('hero', noshadow=1, nogi=1):
    k.r.seed(7)
    pts = [(0, -0.6, 0), (0.15, 1.2, 0.05), (-0.1, 2.6, -0.05), (0.1, 4.2, 0.1), (0, 6, 0), (0.3, 8, 0)]
    rad = lambda u: 0.36 - 0.24 * u
    P = sweep(chit, pts, rad, 12, 8, ribs=0.1, ribf=20, lump=0.3, seed=3)
    for i in range(7):
        a0 = i * TAU / 7; L = []
        for j in range(17):
            y = j / 16 * 7.5; c = at_h(P, y); rr = rad(y / 8) * 1.12 + 0.1 * math.sin(j * 1.3 + i * 2)
            a = a0 + j * (0.5 if i % 2 else -0.35)
            L.append((c.x + math.cos(a) * rr, y, c.z + math.sin(a) * rr))
        sweep(hose if i % 3 == 0 else chit, L, 0.06 if i % 3 == 0 else 0.035, 5, 2, ribs=0.15, ribf=16, cap=False)
    for i in range(6):
        y = 1 + i * 1.1; c = at_h(P, y); a = i * 2.2; rr = rad(y / 8)
        bulb(chit, c.x + math.cos(a) * rr, y, c.z + math.sin(a) * rr, 0.28, (1, 1.6, 1), 12, 8, 0.3)
        k.lathe(iron, [(rr * 1.05, 0), (rr * 1.4, 0.04), (rr * 1.45, 0.1), (rr * 1.4, 0.16), (rr * 1.05, 0.2)], c.x, y + 0.55, c.z, 14)
        for j, bx, bz, _ in k.ring_of(8, rr * 1.3, cx=c.x, cz=c.z): k.cyl(iron, bx, y + 0.72, bz, 0.018, 0.04, 6)
        if i % 2 == 0: cuff(c.x, y - 0.75, c.z, rr * 1.35, 0.4, 14)
    # roots and a junction housing at the foot
    for i in range(6):
        a = i * TAU / 6 + 0.3; c, d = math.cos(a), math.sin(a)
        sweep(chit, [(c * .2, 1.0, d * .2), (c * .9, 0.3, d * .9), (c * 2.0, -0.2, d * 2.0)], lambda u: 0.2 - 0.15 * u, 7, 4, cap=False)
    housing(0.9, -0.1, 0.9, 0.8, 0.7, 0.6, 0.7)
    sweep(hose, [(0.9, 0.5, 0.9), (0.8, 1.2, 0.7), (0.2, 1.8, 0.1)], 0.06, 7, 6, cap=False)
    # The first sac is the one the opening shot starts on (see fields.js).
    for (ex, ey, ez, s) in ((0.2, 3.3, -1.5, 1.25), (-1.3, 4.3, -0.5, 1.0), (1.3, 2.4, -0.4, 0.95), (-1.0, 2.2, 0.8, 0.9), (0.9, 5.2, 0.6, 1.0), (1.1, 4.4, -0.9, 0.85), (-0.4, 6.2, -1.0, 0.9)):
        c = at_h(P, ey); e = V(ex, ey, ez); m = c.lerp(e, 0.5) + V(0, 0.55, 0)
        sweep(chit, [c - V(0, .3, 0), m, e + V(0, .1, 0)], lambda u: 0.11 - 0.06 * u, 8, 8, ribs=0.12, ribf=8, cap=False)
        sweep(hose, [c - V(0, .8, 0), c.lerp(e, .5) + V(.15, -.1, .15), e + V(0.05, .12, 0)], 0.03, 6, 10, ribs=0.2, ribf=10, cap=False)
        k.cable(chit, c + V(0, .8, 0), e + V(0, .1, 0), 0.2, 0.015, 8, 4)
        collar(ex, ey, ez, s, 12)
        hang(ex, ey, ez, s)
    for i in range(22):
        y = k.rand(0.8, 7.5); c = at_h(P, y); a = k.rand(0, TAU); L = k.rand(.5, 1.1)
        thorn(chit, c, c + V(math.cos(a) * L, k.rand(.1, .8), math.sin(a) * L), 0.06, 5)


shape = fetus_shape()
with k.group('fetus', noshadow=1, nogi=1):
    k.add(flesh, *shape.mesh(5000), True)
with k.group('fetuslo', noshadow=1, nogi=1):
    k.add(flesh, *shape.mesh(360), True)
# The jack at the back of the neck and the lines feeding it.
with k.group('jack', noshadow=1, nogi=1):
    a, b = V(-0.07, -0.47, 0), V(-0.15, -0.41, 0)
    with k.along(a, b) as l:
        k.lathe(cord, [(0.02, 0), (0.03, 0.01), (0.03, 0.03), (0.022, 0.035), (0.026, 0.05), (0.026, 0.06), (0.018, 0.07), (0.02, 0.08), (0.014, l)], n=12)
    sweep(cord, [b, (-0.2, -0.34, 0.02), (-0.13, -0.2, 0.03), (0, -0.02, 0)], 0.013, 6, 10, ribs=0.15, ribf=10, cap=False)
    sweep(cord, [(0.0, -0.7, 0), (0.08, -0.72, -0.12), (0.0, -0.6, -0.2), (-0.15, -0.45, -0.16), (-0.1, -0.22, -0.06), (0, -0.02, 0)], 0.011, 6, 8, cap=False)
    for q in (-1, 1):
        sweep(cord, [(-0.19, -0.62 - q * .05, q * .02), (-0.25, -0.55, q * .08), (-0.2, -0.35, q * .1), (-0.08, -0.15, q * .04), (0, -0.02, 0)], 0.007, 4, 8, cap=False)


# ------------------------------------------------------------------ cultivated rows: an 8 m bed along Z
def bed(name, lod):
    k.r.seed(11); Q = random.Random(11 * 7 + 1); rnd = Q.uniform
    hi = lod > 1
    with k.group(name, noshadow=1, nogi=1):
        sweep(chit, [(0, 0.05, -4.1), (0.08, 0.12, -1.3), (-0.08, 0.08, 1.3), (0, 0.05, 4.1)], 0.24, 6 if hi else 3, 4 if hi else 1, ribs=0.1 if hi else 0, ribf=6, cap=False)
        if hi: sweep(hose, [(0.4, 0.0, -4.1), (0.45, 0.1, 0), (0.4, 0.0, 4.1)], 0.08, 4, 4, cap=False)
        for i in range(5):
            z = -3.2 + i * 1.6 + rnd(-.2, .2); H = rnd(2.4, 3.6); s_ = 1 if i % 2 else -1
            b = rnd(.5, .8) * s_
            pts = [(0, 0.1, z), (b * .2, H * .5, z + .1), (b * .3, H * .9, z), (b * .8, H + .15, z - .1), (b * 1.25, H - .15, z - .1)]
            P = sweep(chit, pts if hi else [pts[0], pts[2], pts[3], pts[4]], lambda u: 0.13 - 0.09 * u, 5 if hi else 3, 2 if hi else 0, ribs=0.1 if hi else 0, ribf=4, cap=False)
            e = P[-1]
            if hi:
                collar(e.x, e.y, e.z, 0.85, 5)
                if i % 2: bulb(chit, 0, 0.25, z, 0.3, (1, 0.8, 1.2), 6, 3, 0.3)
                sweep(chit, [(math.cos(j * 1.6) * .14 + b * .25 * j / 6, j * H * .13, z + math.sin(j * 1.6) * .14) for j in range(7)], 0.03, 3, 1, cap=False)
                for j in range(2): thorn(chit, P[3 + j * 2], P[3 + j * 2] + V(-s_ * .35, .35, rnd(-.3, .3)), 0.035, 3)
            hang(e.x, e.y, e.z, 0.85)
            c = at_h(P, H * .55) if hi else V(pts[1]); e2 = V(-b * .9, H * .62, z + .3)
            sweep(chit, [c, c.lerp(e2, .5) + V(0, .35, 0), e2], lambda u: 0.06 - 0.03 * u, 4 if hi else 3, 2 if hi else 0, cap=False)
            hang(e2.x, e2.y, e2.z, 0.7)


bed('bed', 2); bed('bedlo', 1)


# Low creepers and feed lines across the floor of the lane, 8 m along Z.
with k.group('creep', noshadow=1, nogi=1):
    k.r.seed(91)
    for i in range(5):
        x = -4.4 + i * 2.2 + k.rand(-.5, .5)
        pts = [(x + math.sin(j * 1.3 + i) * 0.7, 0.02 + 0.14 * abs(math.sin(j + i)), -4.2 + j * 2.1) for j in range(5)]
        sweep(hose if i == 3 else chit, pts, 0.1 + 0.07 * (i % 3), 4, 2, cap=False)
    # Low growth down the middle of the lane, kept under 1.8 m.
    for i in range(5):
        x, z = k.rand(-3, 3), -3.2 + i * 1.6; H = k.rand(1.2, 1.7); b = k.pick([-1, 1]) * 0.5
        sweep(chit, [(x, 0, z), (x + b * .2, H * .8, z), (x + b * .6, H + .1, z), (x + b, H - .1, z)], lambda u: 0.08 - 0.05 * u, 4, 2, cap=False)
        hang(x + b, H - .1, z, 0.7)
    for i in range(3):
        z = -3 + i * 3; s = 1 if i % 2 else -1
        sweep(chit, [(s * 7, 0.3, z), (s * 4, 0.15, z + .8), (s * 1.5, 0.05, z + .2), (0, -0.2, z + 1)], lambda u: 0.2 - 0.15 * u, 4, 2, cap=False)
    for i in range(8):
        x, z = k.pick([-1, 1]) * k.rand(2.5, 6), k.rand(-4, 4)
        thorn(chit, (x, 0, z), (x * 0.92, k.rand(.6, 1.4), z + k.rand(-.4, .4)), 0.08, 3)
        if i % 2: bulb(chit, x, 0.1, z, 0.4, (1.2, 0.6, 1.2), 6, 3, 0.3)
    # couplings along the feed lines and spent husks in the mud
    for i in range(3):
        x, z = k.rnd(-4, 4), k.rnd(-3.5, 3.5)
        with k.at(x, 0.12, z, k.rnd(-.3, .3), PI / 2): cuff(0, -0.15, 0, 0.2, 0.3, 8)
    for i in range(6):
        x, z = k.rnd(-5, 5), k.rnd(-4, 4)
        bulb(chit, x, 0.05, z, k.rnd(.15, .3), (1, 0.5, 1.4), 6, 3, 0.35)


# Litter of the fields: clods, shed husks, scrap and the stains they leave. Kept under 0.6 m.
with k.group('litter', noshadow=1, nogi=1):
    for i in range(9): chunk(k, chit, k.rnd(-1.5, 1.5), 0.03, k.rnd(-1.5, 1.5), k.rnd(.06, .18))
    for i in range(2): bulb(chit, k.rnd(-1, 1), 0.08, k.rnd(-1, 1), k.rnd(.2, .3), (1, .55, 1.5), 7, 4, 0.3)
    housing(0.6, -0.05, -0.5, 0.5, 0.3, 0.35, 0.6)
    sweep(hose, [(-1.2, 0.05, 0.8), (-0.3, 0.12, 0.5), (0.4, 0.1, -0.4)], 0.05, 5, 3, cap=False)
    floor_decal(k, 'scorch', 0, 0, 3.2, lift=0.02)
    floor_decal(k, 'slime', 0.8, 0.9, 1.4, yaw=1.0, lift=0.025)


# ------------------------------------------------------------------ great feed arches spanning the rows
def arch(name, lod):
    k.r.seed(21); Q = random.Random(21 * 7 + 1); rnd = Q.uniform
    hi = lod > 1
    with k.group(name, noshadow=1, nogi=1):
        W, H = 18, 17
        pts = [(-W + 2 * W * i / 10, -1 + (H + 1) * math.sin(PI * i / 10) ** 0.7, math.sin(i * 0.9) * 1.2) for i in range(11)]
        rad = lambda u: 0.6 + 1.8 * (abs(u - .5) * 2) ** 1.5
        P = sweep(chit, pts, rad, 10 if hi else 6, 5 if hi else 2, ribs=0.1 if hi else 0, ribf=25, lump=0.2 if hi else 0, cap=False)
        for i in range(4 if hi else 2):
            L = []
            for j in range(0, len(P), 3 if hi else 2):
                u = j / (len(P) - 1); a = i * 1.6 + u * 14; rr = rad(u) * 1.2
                L.append(P[j] + V(0, math.cos(a) * rr, math.sin(a) * rr))
            sweep(hose if i % 2 == 0 else chit, L, 0.22 if i % 2 == 0 else 0.15, 5 if hi else 4, 2 if hi else 1, cap=False)
        c = P[len(P) // 2]
        bulb(chit, c.x, c.y - 0.3, c.z, 1.3, (1.5, 1, 1.1), 12 if hi else 6, 8 if hi else 4, 0.25)
        for i in range(6 if hi else 3):
            a = i * TAU / 6
            k.sphere(ember, c.x + math.cos(a) * 1.1, c.y - 1.4, c.z + math.sin(a) * 0.8, 0.12, 6, 4)
        # Nothing hangs below 11 m over the middle, where the flight passes.
        n = 16
        for i in range(n):
            u = 0.15 + 0.7 * (i + rnd(0, 1)) / n; p = at_u(pts, u)
            L = rnd(1.2, 3.0); e = p + V(rnd(-.5, .5), -L, rnd(-1, 1))
            sweep(chit, [p, p.lerp(e, .5) + V(.3, 0, .2), e], lambda u: 0.1 - 0.05 * u, 4 if hi else 3, 3 if hi else 1, cap=False)
            if hi: collar(e.x, e.y, e.z, 1.3, 6)
            hang(e.x, e.y, e.z, 1.3)
        for i in range(10 if hi else 5):
            u = rnd(.1, .9); p = P[int(u * (len(P) - 1))]
            thorn(chit, p, p + V(rnd(-1, 1), rnd(1.5, 3.5), rnd(-1.5, 1.5)), 0.3, 5 if hi else 3, 0.1)
        for s in (-1, 1):
            bulb(chit, s * W, 0.5, 0, 3.4, (1.2, 0.7, 1.2), 10 if hi else 6, 6 if hi else 3, 0.3)


arch('arch', 2); arch('archlo', 1)


# ------------------------------------------------------------------ nursery thicket: a stand of intertwined growth heavy with sacs
def rack(name, lod):
    k.r.seed(31); Q = random.Random(31 * 7 + 1); rnd = Q.uniform
    hi = lod > 1
    with k.group(name, noshadow=1, nogi=1):
        tops = []
        for i in range(4):
            z = -5.5 + i * 3.7 + rnd(-.6, .6); H = rnd(6, 10); x = rnd(-.8, .8); ph = rnd(0, 6)
            pts = [(x + math.sin(ph + j) * .5, -0.5 + (H + .5) * j / 4, z + math.cos(ph + j * 1.2) * .6) for j in range(5)]
            sweep(chit, pts, lambda u: 0.42 * (1 - u) ** 0.8 + 0.04, 7 if hi else 4, 4 if hi else 1, ribs=0.12 if hi else 0, ribf=8, lump=0.2 if hi else 0, cap=False)
            tops.append(pts)
            for j in range(7):
                c = at_u(pts, 0.3 + 0.65 * j / 7); a = j * 2.4 + ph; L = rnd(1.0, 2.0); s = rnd(0.8, 1.2)
                e = c + V(math.cos(a) * L, rnd(-.3, .5), math.sin(a) * L)
                sweep(chit, [c - V(0, .3, 0), c.lerp(e, .5) + V(0, .6, 0), e], lambda u: 0.1 - 0.06 * u, 4 if hi else 3, 2 if hi else 1, cap=False)
                if hi: collar(e.x, e.y, e.z, s, 5)
                hang(e.x, e.y, e.z, s)
            if hi:
                for j in range(5):
                    c = at_u(pts, rnd(.2, .9)); a = rnd(0, TAU)
                    thorn(chit, c, c + V(math.cos(a), rnd(.2, .9), math.sin(a)), 0.07, 3)
        # Feed lines slung between the trunks.
        for a, b in zip(tops, tops[1:]):
            for j, u in enumerate((0.45, 0.75)):
                p, q = at_u(a, u + rnd(-.08, .08)), at_u(b, u + rnd(-.08, .08)); sag = rnd(0.8, 1.6)
                L = [p.lerp(q, t / 4) - V(0, sag * math.sin(PI * t / 4), 0) for t in range(5)]
                sweep(hose if j else chit, L, 0.1 if j else 0.14, 5 if hi else 3, 2 if hi else 1, cap=False)
                for t in (1, 3):
                    e = L[t] - V(0, rnd(.3, .9), 0)
                    if hi: k.rod(chit, L[t], e, 0.03, 3, cap=False)
                    hang(e.x, e.y, e.z, rnd(0.8, 1.1))
        for z in (-3.5, 0, 3.5):
            bulb(chit, 0, 0.5, z, 1.0, (1, 0.8, 1.5), 8 if hi else 5, 5 if hi else 3, 0.25)
            if hi:
                k.sphere(ember, 0.6, 1.0, z, 0.1, 6, 4)
                housing(-0.9, -0.1, z + 0.8, 0.9, 1.1, 1.2, 0.2)
                cuff(-0.9, 1.0, z + 0.8, 0.3, 0.3, 8)


rack('rack', 2); rack('racklo', 1)


# ------------------------------------------------------------------ pumping station
with k.group('pump', noshadow=1, nogi=1):
    k.r.seed(41)
    bulb(chit, 0, 5, 0, 4, (1, 1.4, 1), 12, 9, 0.18)
    for i in range(5):
        y = 1.8 + i * 1.7; r = 4 * math.sqrt(max(0.05, 1 - ((y - 5) / 5.6) ** 2))
        if i % 2 == 1: cuff(0, y - 0.4, 0, r * 1.08, 0.8, 16)
        else: k.torus(chit, 0, y, 0, r * 1.02, 0.25, 16, 3)
    for i in range(4):
        a = i * TAU / 4 + 0.4; housing(math.cos(a) * 5, -0.5, math.sin(a) * 5, 2.2, 3.5 + i % 2, 2.0, -a)
        cuff(math.cos(a) * 5, 3.0 + i % 2, math.sin(a) * 5, 0.7, 0.6, 8)
    for i in range(8):
        a = i * TAU / 8; k.sphere(ember, math.cos(a) * 4.05, 4.75, math.sin(a) * 4.05, 0.22, 6, 4)
    sweep(chit, [(0, 9, 0), (0.5, 14, 0), (-0.5, 20, 0.5), (0, 30, 0)], lambda u: 1.6 - 1.3 * u, 8, 6, ribs=0.12, ribf=9, cap=False)
    for i in range(8):
        a = i * TAU / 8; c, d = math.cos(a), math.sin(a); y = 3 + (i % 3) * 2
        sweep(hose if i % 2 else chit, [(c * 3, y, d * 3), (c * 6, y + 1.5, d * 6), (c * 8, 2, d * 8), (c * 11, -0.5, d * 11)], lambda u: 0.6 - 0.2 * u, 6, 5, ribs=0.12, ribf=7, cap=False)
    for i in range(10):
        a = i * 2.4; y = 12 + i * 1.3; e = V(math.cos(a) * 2.8, y, math.sin(a) * 2.8)
        sweep(chit, [(0, y - .5, 0), V(e.x * .6, y + .8, e.z * .6), e], lambda u: 0.2 - 0.1 * u, 5, 3, cap=False)
        hang(e.x, e.y, e.z, 1.8)


# ------------------------------------------------------------------ harvester: origin at the body, +Z forward
def drum(x, y, z, r, l, yaw=0, pitch=0, roll=0, n=16, fins=9):
    """Ribbed cylindrical engine pod."""
    with k.at(x, y, z, yaw, pitch, roll):
        prof = [(r * .3, -l / 2), (r * .8, -l / 2)]
        for j in range(fins):
            y0 = -l / 2 + l * j / fins; st = l / fins
            prof += [(r, y0 + st * .15), (r, y0 + st * .6), (r * .86, y0 + st * .75), (r * .86, y0 + st)]
        prof += [(r * .7, l / 2 + r * .1), (r * .2, l / 2 + r * .15)]
        k.lathe(iron, prof, n=n, smooth=False)


def limb(pts, r, n=6, hi=True):
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        f = 1 - i / len(pts) * 0.7
        sweep(chit, [a, V(a).lerp(V(b), .5), b], lambda u: r * f * (1.15 - 0.5 * u + 0.35 * math.sin(u * PI)), n, 3 if hi else 1, ribs=0.12 if hi else 0, ribf=3, cap=False)
        if hi and i < len(pts) - 2: bulb(iron, *b, r * f * 0.95, n=n, m=4, lump=0)


def harvester(lod):
    k.r.seed(51); Q = random.Random(51 * 7 + 1); rnd = Q.uniform
    hi = lod > 1; n = 14 if hi else 8; sg = 6 if hi else 2
    with k.group('harvester' if hi else 'harvlo', noshadow=1, nogi=1):
        sweep(chit, [(0, 1.5, -7), (0, 1.2, -4), (0, 0.4, -1), (0, 0, 2), (0, -0.6, 4)], lambda u: 0.8 + 2.4 * math.sin(min(1, u * 1.1 + .08) * PI) ** 0.8, n + 2, sg, ribs=0.08, ribf=9, flat=0.8, lump=0.12 if hi else 0)
        np_ = 7 if hi else 4
        for i in range(np_):
            z = -5.5 + i * (8.1 / (np_ - 1)); r = 1.8 + 1.6 * math.sin((i + 1) / (np_ + 1) * PI)
            # with pitch +90 degrees local -Z points up
            with k.at(0, 1.0 - (z + 5.5) * 0.15, z, pitch=PI / 2 - 0.12):
                if hi: k.lathe(armour if i % 2 else chit, [(r * .9, -0.9), (r * 1.1, -0.58), (r * 1.13, -0.5), (r * 1.12, -0.4), (r * 1.05, 0.3), (r * .8, 0.9)], n=n, a0=PI * 0.45, a1=PI * 1.55, sz=0.8)
                else: k.lathe(chit, [(r * .9, -0.9), (r * 1.12, -0.5), (r * 1.05, 0.3), (r * .8, 0.9)], n=n, a0=PI * 0.45, a1=PI * 1.55, sz=0.8)
        bulb(chit, 0, -1.0, 4.8, 1.7, (1.05, 0.85, 1.2), n, 9 if hi else 5, 0.15)
        for i, (ex, ey, er) in enumerate(((0.7, -0.9, 0.32), (-0.7, -0.9, 0.32), (1.2, -0.5, 0.16), (-1.2, -0.5, 0.16), (0.4, -0.3, 0.14), (-0.4, -0.3, 0.14))):
            if not hi and i > 1: break
            ez = 6.6 - abs(ex) * 0.45 - (0.3 if ey > -0.4 else 0)
            k.sphere(eye, ex, ey, ez, er, 10 if hi else 6, 6 if hi else 4)
            if hi:
                with k.at(ex, ey, ez - 0.1, pitch=PI / 2): k.torus(iron, 0, 0, 0, er * 1.15, er * 0.3, 12, 4)
        # searchlight under the chin; view/tr-fields.js hangs the beam here
        with k.at(0, -2.2, 5.6, pitch=PI * 0.72):
            k.cyl(iron, 0, -0.4, 0, 0.5, 0.8, 12 if hi else 6, 0.6); k.cyl(lamp, 0, 0.4, 0, 0.48, 0.05, 12 if hi else 6)
        for s in (-1, 1):
            sweep(chit, [(s * .9, -1.8, 5.6), (s * 1.9, -2.8, 7.2), (s * 1.3, -3.8, 8.4), (s * .3, -4.2, 8.6)], lambda u: 0.35 * (1 - u) + 0.03, 7 if hi else 4, sg, ribs=0.1, ribf=8, cap=False)
            if hi:
                sweep(chit, [(s * .6, 0, 5.8), (s * 1.5, 1.5, 7.5), (s * 3, 2, 9.5)], lambda u: 0.1 * (1 - u) + 0.02, 4, 5, cap=False)
                limb([(s * 1.4, -1.5, 3.5), (s * 3, -2.5, 5), (s * 2.6, -5, 6.5), (s * 1.8, -6.5, 6.8)], 0.28)
            limb([(s * 2, 0.8, -1), (s * 4.2, 3.2, -1.5), (s * 6, 3.0, -0.5)], 0.5, 7 if hi else 4, hi)
            drum(s * 6.8, 3.6, -0.3, 1.7, 3.6, 0, 0.5, -s * 0.6, 14 if hi else 8, 8 if hi else 3)
            if hi:
                with k.at(s * 6.8, 3.6, -0.3, 0, 0.5, -s * 0.6):
                    cuff(0, -0.3, 0, 1.9, 0.6, 14)
                    for j in range(4):
                        with k.at(0, 0, 0, j * TAU / 4): k.side(armour, [(1.6, -1.6), (2.5, -2.0), (2.3, -0.8), (1.6, -0.4)], 0.15, bev=0.03)
                housing(s * 2.6, -1.2, -2.6, 1.2, 1.4, 2.2, s * 0.2)
                limb([(s * 1.8, 0.5, -4), (s * 3.8, 1.5, -5.5), (s * 4.8, 0.5, -6)], 0.35)
                drum(s * 5.3, 0.6, -6.3, 1.0, 2.4, 0, 1.2, -s * 0.4, 12, 6)
                for i in range(3): k.cable(chit, (s * 2, 1.5 - i * .5, -1 + i * .4), (s * 6, 2.5, -0.5 + i * .3), 1.2, 0.1, 8, 4)
            for i in range(3 if hi else 2):
                z = 1.5 - i * 2.6
                # Jointed grasping legs, folded under the body.
                limb([(s * 2.2, -0.5, z), (s * 5.0, 0.8 - i * .4, z + .8), (s * 6.2, -3.5, z + 1.6 - i), (s * 4.6, -7.5 + i, z + 2.6 - i * 1.5), (s * 3.6, -8.6 + i, z + 3.4 - i * 1.5)], 0.42, 6 if hi else 4, hi)
            # trailing feed hoses, the harvester's signature
            for i in range(4 if hi else 3):
                z = 2.5 - i * 2.0; x0 = s * (0.8 + (i % 2) * 0.9); L = 20 + rnd(0, 6)
                pts = [(x0, -1.5, z), (x0 * 1.6, -6, z + .5), (x0 * 2.2 + rnd(-1, 1), -12, z - 2 - i), (x0 * 2.6 + rnd(-1.5, 1.5), -L + 3, z - 6 - i), (x0 * 3, -L, z - 11 - i)]
                sweep(hose, pts, lambda u: 0.42 - 0.12 * u, 8 if hi else 5, 8 if hi else 3, ribs=0.06 if hi else 0, ribf=16, cap=False)
        for i in range(8 if hi else 4):
            z = -5 + i * (1.1 if hi else 2.2)
            thorn(chit, (0, 2.6, z), (0, 4.8 + math.sin(i) * .8, z - 1.5), 0.3, 5 if hi else 3, 0.1)
        if hi:
            for i in range(12):
                a = i / 12 * TAU
                sweep(hose if i % 4 == 0 else chit, [(math.cos(a) * 1.4, math.sin(a) * 1.1 - .5, 4), (math.cos(a + .4) * 3.3, math.sin(a + .4) * 2.6 + .3, 0.5), (math.cos(a) * 2.8, math.sin(a) * 2.2 + 1, -3.5), (math.cos(a) * 1, math.sin(a) * .8 + 1.4, -6.5)], 0.14, 4, 6, ribs=0.15, ribf=9, cap=False)
            for i in range(8):
                x, z = rnd(-1.5, 1.5), rnd(-3, 2); y = -3.2 - rnd(0, 1.5)
                k.rod(chit, (x * .7, -1.5, z), (x, y, z), 0.06, 4, cap=False); collar(x, y, z, 1.2, 6); hang(x, y, z, 1.2)


harvester(2); harvester(1)

# ------------------------------------------------------------------ tender drone that works among the stalks
with k.group('tender', noshadow=1, nogi=1):
    sweep(chit, [(0, 0.1, -0.9), (0, 0.15, -0.3), (0, 0.05, 0.3), (0, 0, 0.7)], lambda u: 0.08 + 0.25 * math.sin(u * PI) ** 0.7, 8, 4, ribs=0.1, ribf=6, flat=0.8)
    bulb(chit, 0, 0, 0.75, 0.2, (1, 0.9, 1.1), 10, 6, 0.1)
    for s in (-1, 1):
        k.sphere(eye, s * 0.1, 0.03, 0.93, 0.05, 6, 4)
        for i in range(3):
            z = 0.4 - i * 0.35
            limb([(s * .2, 0, z), (s * .6, .35, z + .15 - i * .15), (s * .85, -.3, z + .3 - i * .3), (s * .8, -.8, z + .35 - i * .35)], 0.045, 4, False)
        sweep(chit, [(s * .1, -.1, .8), (s * .3, -.3, 1.2), (s * .1, -.4, 1.5)], lambda u: 0.04 * (1 - u) + .005, 4, 3, cap=False)
        drum(s * 0.35, 0.35, -0.3, 0.14, 0.4, 0, 1.2, -s * .5, 8, 4)
    for i in range(3): sweep(hose if i == 1 else chit, [(i * .1 - .1, 0, -.8), (i * .2 - .2, -.4, -1.5), (i * .3 - .3, -1.4, -1.8)], lambda u: 0.04 - .02 * u, 3, 4, cap=False)

for g, l in SACS.items(): k.groups[g]['s'] = json.dumps(l)
# Flesh and cord are shaded from position alone, so they need no UVs, which would split vertices.
for (g, m), P in k.parts.items():
    if m in ('rt_fetus', 'rt_cord'): P[3] = [[(0, 0)] * len(f) for f in P[1]]
k.export()
