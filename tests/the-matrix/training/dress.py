"""Surface detail for the training builds: decals, seamed plating, trims and scattered clutter.

Decals read the atlases painted by decals.py. Clutter and fine trim go into detail groups
(Kit.detail), which lower quality tiers leave out. Everything here draws on Kit.q, a random
stream of its own, so adding it never moves what a build placed before."""
from kit import *
import decal_layout as DL

LIFT = 0.006   # decals float this far off their surface


# ------------------------------------------------------------------ decals
def _dmat(k, name):
    return T('decal_' + DL.CELLS[name][0])


def _dgroup(k):
    return k.group('decals', noshadow=1, nogi=1, mx_detail=1) if k.g == 'static' or k.g.startswith(('fine', 'clutter')) else k.group(k.g)


def _duv(name, flip=False, turn=0):
    u0, v0, u1, v1 = DL.uv(name)
    if flip: u0, u1 = u1, u0
    q = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    return q[turn:] + q[:turn]


def decal(k, name, x, y, z, w, h=None, yaw=0, pitch=0, roll=0, flip=False, lift=LIFT):
    """Decal on a wall facing +Z before `yaw`, centred at x, y, z on the surface."""
    h = h or w / DL.aspect(name)
    with _dgroup(k), k.at(x, y, z, yaw, pitch, roll):
        k.add(_dmat(k, name), [(-w / 2, -h / 2, lift), (w / 2, -h / 2, lift), (w / 2, h / 2, lift), (-w / 2, h / 2, lift)], [(0, 1, 2, 3)], False, _duv(name, flip))


def floor_decal(k, name, x, z, w, d=None, yaw=0, y=0.0, flip=False, lift=LIFT):
    """Decal lying on the floor. Its top points toward -Z before `yaw`."""
    d = d or w / DL.aspect(name)
    with _dgroup(k), k.at(x, y, z, yaw):
        k.add(_dmat(k, name), [(-w / 2, lift, d / 2), (w / 2, lift, d / 2), (w / 2, lift, -d / 2), (-w / 2, lift, -d / 2)], [(0, 1, 2, 3)], False, _duv(name, flip))


def decal_on(k, name, f, nu=6, nv=6):
    """Decal draped over a curved surface f(u, v) -> point, v up."""
    u0, v0, u1, v1 = DL.uv(name)
    with _dgroup(k):
        k.grid(_dmat(k, name), f, nu, nv, True, uv=lambda u, v: (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v))


def strip(k, name, a, b, h, y=0.0, lift=LIFT):
    """A run of a long decal along the floor from a to b, given as (x, z)."""
    dx, dz = b[0] - a[0], b[1] - a[1]; L_ = math.hypot(dx, dz)
    n = max(1, round(L_ / (h * DL.aspect(name)))); seg = L_ / n
    for i in range(n):
        t = (i + .5) / n
        floor_decal(k, name, a[0] + dx * t, a[1] + dz * t, seg, h, math.atan2(-dz, dx), y, lift=lift)


def wall_strip(k, name, x0, x1, y, z, h):
    n = max(1, round((x1 - x0) / (h * DL.aspect(name)))); seg = (x1 - x0) / n
    for i in range(n): decal(k, name, x0 + (i + .5) * seg, y, z, seg, h)


# ------------------------------------------------------------------ plating and trim
def plate(k, mat, x, y, z, w, h, t=0.015, b=None):
    """Raised plate on a wall facing +Z, with chamfered edges and no back."""
    b = min(b if b is not None else 0.008, t * 0.8, w * 0.2, h * 0.2)
    hw, hh = w / 2, h / 2
    S = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    if t <= 0.02:
        # Thin plates are one sloped edge all round, shaded as a rounded lip.
        v = [(x + i * hw, y + j * hh, z) for i, j in S] + [(x + i * (hw - b), y + j * (hh - b), z + t) for i, j in S]
        N = [(i * .7, j * .7, .2) for i, j in S] + [(0, 0, 1)] * 4
        k.add(mat, v, [(4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], True, nrm=N)
        return
    v = [(x + i * hw, y + j * hh, z) for i, j in S] + [(x + i * hw, y + j * hh, z + t - b) for i, j in S] + [(x + i * (hw - b), y + j * (hh - b), z + t) for i, j in S]
    F = [(8, 9, 10, 11)]
    for i in range(4):
        j = (i + 1) % 4
        F += [(i, j, 4 + j, 4 + i), (4 + i, 4 + j, 8 + j, 8 + i)]
    k.add(mat, v, F)


def recess(k, mat, x, y, z, w, h, rim=0.04, t=0.015, back=None):
    """A frame standing proud around a sunken field."""
    for s in (-1, 1):
        plate(k, mat, x, y + s * (h - rim) / 2, z, w, rim, t)
        plate(k, mat, x + s * (w - rim) / 2, y, z, rim, h - 2 * rim, t)
    if back: k.quad(back, (x - w / 2 + rim, y - h / 2 + rim, z + 0.002), (x + w / 2 - rim, y - h / 2 + rim, z + 0.002), (x + w / 2 - rim, y + h / 2 - rim, z + 0.002), (x - w / 2 + rim, y + h / 2 - rim, z + 0.002), uv=None)


def plating(k, mats, x0, y0, x1, y1, z=0.0, cell=(1.0, 0.8), gap=0.012, t=0.012, stagger=0.5, jitter=0.004, each=None):
    """Cover a wall rectangle with separate plates, leaving seams between them."""
    mats = mats if isinstance(mats, (list, tuple)) else [mats]
    ny = max(1, round((y1 - y0) / cell[1])); ch = (y1 - y0) / ny
    nx = max(1, round((x1 - x0) / cell[0])); cw = (x1 - x0) / nx
    for j in range(ny):
        cuts = [x0] + [x0 + (i + (stagger if j % 2 else 0)) * cw for i in range(0 if j % 2 and stagger else 1, nx)] + [x1]
        for a, b in zip(cuts, cuts[1:]):
            cx, cy, w, h, d = (a + b) / 2, y0 + (j + .5) * ch, b - a - gap, ch - gap, t + k.rnd(0, jitter)
            plate(k, k.any(mats), cx, cy, z, w, h, d)
            if each: each(cx, cy, z + d, w, h)


def decking(k, mats, x0, z0, x1, z1, y=0.0, **kw):
    """The same plates laid on a floor."""
    with k.at(0, y, 0, pitch=-PI / 2):   # local y runs toward -Z
        plating(k, mats, x0, -z1, x1, -z0, 0, **kw)


def ceiling(k, mats, x0, z0, x1, z1, y, **kw):
    with k.at(0, y, 0, pitch=PI / 2):    # local y runs toward +Z
        plating(k, mats, x0, z0, x1, z1, 0, **kw)


def bolt(k, mat, x, y, z, r=0.012):
    v = [(x + math.cos(a) * r, y + math.sin(a) * r, z) for a in [TAU * i / 6 for i in range(6)]]
    v += [(x + math.cos(a) * r * .7, y + math.sin(a) * r * .7, z + r * .7) for a in [TAU * i / 6 for i in range(6)]]
    k.add(mat, v, [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [tuple(range(6, 12))])


def bolts(k, mat, x, y, z, w, h, r=0.012):
    for i in (-1, 1):
        for j in (-1, 1): bolt(k, mat, x + i * w / 2, y + j * h / 2, z, r)


def louvre(k, mat, dark, x, y, z, w, h, n=6):
    recess(k, mat, x, y, z, w, h, 0.03, 0.02, dark)
    for i in range(n):
        yy = y - h / 2 + 0.03 + (i + .5) * (h - 0.06) / n; s = (h - 0.06) / n
        a, b = x - w / 2 + 0.03, x + w / 2 - 0.03
        k.add(mat, [(a, yy - s * .5, z + 0.022), (b, yy - s * .5, z + 0.022), (b, yy + s * .5, z + 0.004), (a, yy + s * .5, z + 0.004)], [(0, 1, 2, 3)])


def moulding(k, mat, x0, x1, y, z, prof):
    """Moulding along a wall facing +Z. prof: [(depth, height)] from bottom to top."""
    for (d0, h0), (d1, h1) in zip(prof, prof[1:]):
        k.add(mat, [(x0, y + h0, z + d0), (x1, y + h0, z + d0), (x1, y + h1, z + d1), (x0, y + h1, z + d1)], [(0, 1, 2, 3)])


CORNICE = [(0, 0), (0.03, 0), (0.03, 0.03), (0.06, 0.05), (0.08, 0.1), (0.13, 0.14), (0.16, 0.15), (0.16, 0.2)]
SKIRT = [(0.03, 0), (0.03, 0.14), (0.015, 0.16), (0.015, 0.18), (0, 0.19)]
RAIL = [(0, -0.04), (0.02, -0.03), (0.035, -0.01), (0.035, 0.02), (0.02, 0.04), (0, 0.04)]


def handle(k, mat, x, y, z, w=0.16, out=0.035, r=0.008, vertical=False):
    with k.at(x, y, z, roll=PI / 2 if vertical else 0):
        k.tube(mat, [(-w / 2, 0, 0), (-w / 2, 0, out * .8), (-w / 2 + .01, 0, out), (w / 2 - .01, 0, out), (w / 2, 0, out * .8), (w / 2, 0, 0)], r, 5)


def gusset(k, mat, x, y, z, s=0.2, t=0.02, yaw=0, flip=False):
    """Triangular brace in the corner between a wall (z=0) and a floor or ceiling."""
    with k.at(x, y, z, yaw):
        q = -1 if flip else 1
        k.side(mat, [(0, 0), (s, 0), (0, q * s)], t, bev=0)


def clamp(k, mat, p, d, r, back=None):
    """Band around a pipe, with an optional stay back to the wall."""
    p, d = V(p), V(d).normalized()
    k.rod(mat, p - d * 0.02, p + d * 0.02, r * 1.18, 10, cap=False)
    if back is not None: k.beam(mat, p, V(back), 0.03, 0.03)


def greebles(k, mats, x, y, z, w, h, n=8, depth=0.05):
    """Small fittings scattered over a wall rectangle facing +Z."""
    taken = []
    for _ in range(n * 4):
        if len(taken) >= n: break
        bw, bh = k.rnd(.04, min(.25, w * .5)), k.rnd(.03, min(.18, h * .5))
        if bw >= w or bh >= h: continue
        cx, cy = x + k.rnd(-1, 1) * (w - bw) / 2, y + k.rnd(-1, 1) * (h - bh) / 2
        if any(abs(cx - a) < (bw + c) / 2 + .01 and abs(cy - b) < (bh + d) / 2 + .01 for a, b, c, d in taken): continue
        taken.append((cx, cy, bw, bh)); t = k.rnd(.3, 1) * depth; m = k.any(mats)
        r = k.q.random()
        if r < 0.25:
            rr = min(bw, bh) / 2
            with k.at(cx, cy, z, pitch=PI / 2): k.lathe(m, [(rr, 0), (rr, t), (rr * .8, t * 1.15), (0.001, t * 1.15)], n=8)
        elif r < 0.45:
            for i in range(4): plate(k, m, cx, cy - bh / 2 + (i + .5) * bh / 4, z, bw, bh / 7, t * .6, 0.003)
        else: plate(k, m, cx, cy, z, bw, bh, t, min(0.008, t * .4))


def toggles(k, base, tip, x, y, z, n=5, step=0.05):
    """A row of toggle switches on a wall facing +Z."""
    plate(k, base, x, y, z, n * step + 0.03, 0.08, 0.012)
    for i in range(n):
        cx = x + (i - (n - 1) / 2) * step; s = 1 if k.q.random() < .6 else -1
        k.rod(tip, (cx, y, z + 0.01), (cx, y + s * 0.015, z + 0.045), 0.005, 4)


def knobs(k, mat, x, y, z, n=3, step=0.08, r=0.022):
    for i in range(n):
        with k.at(x + (i - (n - 1) / 2) * step, y, z, pitch=PI / 2):
            k.lathe(mat, [(r * 1.2, 0), (r * 1.2, 0.006), (r, 0.01), (r * .9, 0.03), (0.001, 0.032)], n=10)


# ------------------------------------------------------------------ clutter
def keep_spots(k, r=0.9, floor=0.0, set_id=None):
    """Reserve floor around every anchor and prop of this set (spots.json, written by spots.mjs)."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spots.json')) as f: S = json.load(f)[set_id or k.name]
    for x, y, z, s in S:
        if abs(y - floor) < 2.5: keep_clear(k, (x, z, r + s))


def keep_clear(k, *spots, r=0.8):
    """Reserve floor around (x, z) or (x, z, r) spots."""
    for s in spots: k.keepout.append(('c', s[0], s[1], s[2] if len(s) > 2 else r))


def keep_lane(k, a, b, r=0.7):
    k.keepout.append(('l', a[0], a[1], b[0], b[1], r))


def keep_box(k, x0, z0, x1, z1):
    k.keepout.append(('b', x0, z0, x1, z1))


def clear(k, x, z, pad=0.0):
    for s in k.keepout:
        if s[0] == 'c':
            if math.hypot(x - s[1], z - s[2]) < s[3] + pad: return False
        elif s[0] == 'l':
            ax, az, bx, bz, r = s[1:]; dx, dz = bx - ax, bz - az
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / max(1e-9, dx * dx + dz * dz)))
            if math.hypot(x - ax - dx * t, z - az - dz * t) < r + pad: return False
        elif s[1] - pad < x < s[3] + pad and s[2] - pad < z < s[4] + pad: return False
    return True


def scatter(k, n, area, fn, pad=0.15, gap=0.0, y=0.0, tier=2):
    """Call fn(x, y, z) at up to n clear spots in area (x0, z0, x1, z1) or from a sampler fn() -> (x, z).
    Clutter goes into its own group, which tests check against anchors."""
    placed = []
    pick = area if callable(area) else (lambda: (k.rnd(area[0], area[2]), k.rnd(area[1], area[3])))
    with k.detail(tier, name='clutter'):
        for _ in range(n * 12):
            if len(placed) >= n: break
            x, z = pick()
            if not clear(k, x, z, pad) or any(math.hypot(x - a, z - b) < gap for a, b in placed): continue
            placed.append((x, z)); fn(x, y(x, z) if callable(y) else y, z)
    return placed


def along_wall(k, a, b, depth=0.4, off=0.1):
    """Sampler for spots near the line a-b, offset toward (-dz, dx)."""
    dx, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dz); nx, nz = -dz / l, dx / l
    def f():
        t, d = k.q.random(), off + k.q.random() ** 1.5 * depth
        return a[0] + dx * t + nx * d, a[1] + dz * t + nz * d
    return f


def coil(k, mat, x, y, z, R=0.25, r=0.015, turns=4):
    pts = []
    for i in range(turns * 12 + 1):
        a = i / 12 * TAU; rr = R * (0.8 + 0.25 * math.sin(i * 0.21)) + k.rnd(-.005, .005)
        pts.append((x + math.cos(a) * rr, y + r + i / 12 * r * 1.3, z + math.sin(a) * rr))
    e = pts[-1]; a = k.rnd(0, TAU)
    pts += [(e[0] + math.cos(a) * .2, y + r, e[2] + math.sin(a) * .2), (e[0] + math.cos(a + .5) * .5, y + r, e[2] + math.sin(a + .5) * .5)]
    k.tube(mat, pts, r, 4)


def toolbox(k, mat, trim_, x, y, z, yaw=0, s=1):
    with k.at(x, y, z, yaw, s=s):
        k.blk(mat, 0, 0, 0, 0.46, 0.16, 0.2, bev=0.01); k.blk(mat, 0, 0.165, 0, 0.46, 0.06, 0.2, bev=0.015)
        with k.at(0, 0.225, 0, pitch=-PI / 2): handle(k, trim_, 0, 0, 0, 0.18)
        for q in (-1, 1): k.box(trim_, q * 0.14, 0.16, 0.103, 0.03, 0.05, 0.01)


def drum(k, mat, band, x, y, z, r=0.28, h=0.85, n=14):
    k.lathe(mat, [(r * .97, 0), (r, 0.02), (r, h - 0.02), (r * .97, h), (r * .93, h), (r * .93, h - 0.02), (0.001, h - 0.02)], x, y, z, n)
    for f in (0.33, 0.66): k.lathe(band, [(r, -0.02), (r + 0.012, 0), (r, 0.02)], x, y + h * f, z, n)
    k.cyl(band, x + r * .5, y + h - 0.02, z, 0.03, 0.02, 6)


def gasbottle(k, mat, top, x, y, z, r=0.11, h=1.2):
    k.lathe(mat, [(r, 0), (r, h * .8), (r * .8, h * .88), (r * .3, h * .93), (r * .25, h * .95)], x, y, z, 10)
    k.cyl(top, x, y + h * .95, z, r * .3, h * .06, 6); k.box(top, x, y + h * 1.02, z, r * .9, 0.02, 0.03)


def jerrycan(k, mat, x, y, z, yaw=0):
    with k.at(x, y, z, yaw):
        k.blk(mat, 0, 0, 0, 0.34, 0.4, 0.16, bev=0.025)
        for q in (-0.04, 0.04): k.box(mat, -0.03, 0.44, q, 0.18, 0.025, 0.02)
        for q in (-0.11, 0.05): k.box(mat, q, 0.42, 0, 0.02, 0.05, 0.1)
        k.rod(mat, (0.12, 0.39, 0), (0.16, 0.45, 0), 0.025, 6)


def bucket(k, mat, x, y, z, r=0.15, h=0.3):
    k.lathe(mat, [(r * .75, 0), (r, h), (r * 1.04, h), (r * .95, h), (r * .72, 0.02), (0.001, 0.02)], x, y, z, 12)


def spool(k, mat, core, x, y, z, R=0.3, w=0.3, yaw=0):
    with k.at(x, y + R, z, yaw, 0, PI / 2):
        for s in (-1, 1): k.cyl(mat, 0, s * w / 2 - 0.015, 0, R, 0.03, 14)
        k.cyl(core, 0, -w / 2, 0, R * .7, w, 12, cap=False)


def sack(k, mat, x, y, z, s=0.3, yaw=0):
    with k.at(x, y, z, yaw):
        k.lathe(mat, [(0.001, 0), (s * .8, 0.01), (s, s * .35), (s * .85, s * .8), (s * .3, s * 1.1), (s * .15, s * 1.2), (s * .3, s * 1.35), (0.001, s * 1.3)], n=9, sz=0.75)


def offcuts(k, mats, x, y, z, n=5, spread=0.3):
    for _ in range(n):
        px, pz, a = x + k.rnd(-spread, spread), z + k.rnd(-spread, spread), k.rnd(0, TAU)
        m = k.any(mats); r = k.q.random()
        if r < 0.4:
            l = k.rnd(.1, .35); rr = k.rnd(.015, .035)
            k.rod(m, (px, y + rr, pz), (px + math.cos(a) * l, y + rr, pz + math.sin(a) * l), rr, 6)
        elif r < 0.7: k.box(m, px, y + 0.008, pz, k.rnd(.08, .25), 0.016, k.rnd(.06, .2), yaw=a)
        else: k.cyl(m, px, y, pz, k.rnd(.015, .03), 0.02, 6)


def wrench(k, mat, x, y, z, yaw=0, l=0.25):
    with k.at(x, y, z, yaw):
        k.box(mat, 0, 0.006, 0, l, 0.012, 0.025)
        for s in (-1, 1): k.cyl(mat, s * l / 2, 0, 0, 0.025, 0.014, 6)


def carton(k, mat, x, y, z, s=(0.4, 0.3, 0.3), yaw=0, open_=False):
    with k.at(x, y, z, yaw):
        k.blk(mat, 0, 0, 0, *s, bev=0.008)
        if open_:
            for q in (-1, 1): k.box(mat, 0, s[1] + 0.04, q * (s[2] / 2 + 0.06), s[0], 0.006, 0.15, pitch=q * -0.6)


def rubble(k, mat, x, y, z, R=0.6, n=10, s=0.12):
    for _ in range(n):
        a, d = k.rnd(0, TAU), R * k.q.random() ** 0.8
        r = s * k.rnd(.3, 1.3) * (1.2 - d / R * .7)
        px, pz = x + math.cos(a) * d, z + math.sin(a) * d
        chunk(k, mat, px, y + r * .3, pz, r)


def chunk(k, mat, x, y, z, r, flat=0.6):
    """An angular fragment: a skewed, chipped block."""
    a = k.rnd(0, TAU); n = 5
    lo, hi = [], []
    for i in range(n):
        t = a + TAU * (i + k.rnd(-.25, .25)) / n; q = r * k.rnd(.7, 1.2)
        lo.append((x + math.sin(t) * q, y - r * flat * .6, z + math.cos(t) * q))
        q2 = q * k.rnd(.5, .9)
        hi.append((x + math.sin(t) * q2, y + r * flat * k.rnd(.5, 1.2), z + math.cos(t) * q2))
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]
    k.add(mat, lo + hi, F)


def slab(k, mat, x, y, z, w, d, t, yaw=0, pitch=0, roll=0, jag=0.15, rebar=None):
    """Broken concrete slab with a ragged outline."""
    with k.at(x, y, z, yaw, pitch, roll):
        P = []
        for i in range(10):
            a = TAU * i / 10; c, s = math.cos(a), math.sin(a); m = max(abs(c), abs(s)); q = 1 - k.rnd(0, jag) * 2
            P.append((c / m * w / 2 * q, s / m * d / 2 * q))
        k.extrude(mat, P, t, -t / 2, bev=min(0.03, t * .2))
        if rebar:
            for i in range(4):
                px, pz = P[k.q.randrange(10)]; o = V(px, 0, pz).normalized() * k.rnd(.2, .6)
                k.tube(rebar, [(px * .8, 0, pz * .8), (px + o.x * .5, 0.02, pz + o.z * .5), (px + o.x, k.rnd(-.15, .2), pz + o.z)], 0.012, 4)


def litter(k, mat, x, y, z, kind=None):
    kind = kind or k.any(['cup', 'can', 'wad'])
    a = k.rnd(0, TAU)
    if kind == 'cup':
        with k.at(x, y + 0.04, z, a, PI / 2 - 0.08): k.lathe(mat, [(0.001, 0), (0.03, 0), (0.042, 0.11), (0.038, 0.11), (0.001, 0.02)], n=8)
    elif kind == 'can':
        with k.at(x, y + 0.033, z, a, PI / 2): k.lathe(mat, [(0.001, 0), (0.028, 0), (0.033, 0.01), (0.033, 0.11), (0.027, 0.12), (0.001, 0.12)], n=8)
    else: chunk(k, mat, x, y + 0.03, z, 0.045, 0.9)


def leafspray(k, mat, x, y, z, n=7, L=0.6, w=0.08, rise=1.0, droop=0.6, seg=5):
    """Arching strap leaves from one root. Needs a two-sided material."""
    for i in range(n):
        a = i * 2.4 + k.rnd(-.3, .3); l = L * k.rnd(.7, 1.2); up = rise * k.rnd(.7, 1.2)
        c, s = math.cos(a), math.sin(a)
        def f(u, v, c=c, s=s, l=l, up=up):
            d = l * v * 0.8; hgt = l * (up * math.sin(v * 1.9) - droop * v * v * .6)
            ww = w * math.sin(PI * min(1, v * .95 + .05)) * (u - .5) * 2
            return (x + c * d - s * ww, y + hgt + abs(u - .5) * w * .5, z + s * d + c * ww)
        k.grid(mat, f, 2, seg)


def wrap_decal(k, name, cx, cz, r, y, a, w, h=None, lift=LIFT):
    """Decal wrapped around a vertical cylinder, centred at angle `a` (0 faces +Z)."""
    h = h or w / DL.aspect(name); R = r + lift
    decal_on(k, name, lambda u, v: (cx + math.sin(a + (u - .5) * w / R) * R, y + (v - .5) * h, cz + math.cos(a + (u - .5) * w / R) * R), 8, 1)


def ring_decal(k, name, cx, cz, r0, r1, n, y=0.0, lift=LIFT):
    """A long decal laid around a circle on the floor."""
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n
        decal_on(k, name, lambda u, v: (cx + math.sin(a0 + (a1 - a0) * u) * (r1 + (r0 - r1) * v), y + lift, cz + math.cos(a0 + (a1 - a0) * u) * (r1 + (r0 - r1) * v)), 4, 1)


def drape(k, name, x, z, w, d, height, yaw=0, n=6, lift=0.02):
    """Floor decal following uneven ground height(x, z)."""
    c, s = math.cos(yaw), math.sin(yaw)
    def f(u, v):
        lx, lz = (u - .5) * w, (.5 - v) * d
        X, Z = x + lx * c + lz * s, z - lx * s + lz * c
        return (X, height(X, Z) + lift, Z)
    decal_on(k, name, f, n, n)
