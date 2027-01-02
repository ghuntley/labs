"""Richer construction for the training builds: cheap struts, pierced webs, slatted panels,
contoured cushions, draped cable and irregular stone. Everything draws on Kit.q."""
from dress import *
from mathutils import noise as mnoise


def n3(x, y, z, s=1.0):
    return mnoise.noise(Vector((x * s, y * s, z * s)))


def fbm3(x, y, z, s=1.0, octaves=4):
    return mnoise.fractal(Vector((x * s, y * s, z * s)), 1.0, 2.0, octaves)


def ridge3(x, y, z, s=1.0, octaves=4):
    return mnoise.ridged_multi_fractal(Vector((x * s, y * s, z * s)), 1.0, 2.0, octaves, 1.0, 2.0)


def lerp(a, b, t): return a + (b - a) * t
def clampf(v, a=0.0, b=1.0): return a if v < a else b if v > b else v
def sstep(a, b, v): t = clampf((v - a) / (b - a)); return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ cheap solids
def strut(k, mat, a, b, w, d=None, up=(0, 1, 0), caps=False):
    """Square strut from a to b, eight triangles. `up` orients its depth axis."""
    a, b = V(a), V(b); d = d or w
    t = (b - a)
    if t.length < 1e-5: return
    t.normalize(); u = V(up)
    if abs(t.dot(u)) > 0.98: u = V((1, 0, 0)) if abs(t.x) < 0.9 else V((0, 0, 1))
    s = t.cross(u).normalized() * (w / 2); h = s.cross(t).normalized() * (d / 2)
    v = [p + s * i + h * j for p in (a, b) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F = [(i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4) for i in range(4)]
    # winding check
    if (v[4] - v[0]).cross(v[5] - v[0]).dot(v[0] - a) < 0: F = [f[::-1] for f in F]
    if caps:
        c0, c1 = (0, 1, 2, 3), (4, 5, 6, 7)
        if (v[1] - v[0]).cross(v[2] - v[0]).dot(t) > 0: c0 = c0[::-1]
        else: c1 = c1[::-1]
        F += [c0, c1]
    k.add(mat, v, F)


def cube(k, mat, x, y, z, sx, sy, sz):
    """Unbevelled box."""
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = [(x + a * hx, y + b * hy, z + c * hz) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    k.add(mat, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])


def quadz(k, mat, x, y, z, w, h, uv=None):
    """One quad facing +Z."""
    k.add(mat, [(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)], [(0, 1, 2, 3)], False, uv)


def stick(k, mat, a, b, r, n=6, r2=None):
    """Open cylinder from a to b."""
    with k.along(a, b) as l: k.lathe(mat, [(r, 0), (r if r2 is None else r2, l)], n=n)


def disc(k, mat, x, y, z, r, t=0.02, n=10):
    """Short boss standing off a wall facing +Z."""
    with k.at(x, y, z, pitch=PI / 2): k.lathe(mat, [(r, 0), (r, t), (0.001, t)], n=n, smooth=False)


def channel(k, mat, a, b, w=0.1, d=0.06, t=0.012, up=(0, 0, 1)):
    """C-channel from a to b, open toward `up`."""
    a, b = V(a), V(b); T_ = (b - a).normalized(); u = V(up); u = (u - T_ * u.dot(T_)).normalized(); s = T_.cross(u)
    strut(k, mat, a - u * d / 2, b - u * d / 2, w, t, u)
    for i in (-1, 1): strut(k, mat, a + s * i * w / 2, b + s * i * w / 2, t, d, u)


def truss(k, mat, a, b, w=0.3, h=0.3, step=0.5, c=0.04, up=(0, 1, 0), chords=4):
    """Lattice girder from a to b."""
    a, b = V(a), V(b); T_ = b - a; L_ = T_.length; T_.normalize()
    s = T_.cross(V(up)).normalized(); u = s.cross(T_)
    C = [s * w / 2 + u * h / 2, -s * w / 2 + u * h / 2, -s * w / 2 - u * h / 2, s * w / 2 - u * h / 2][:chords]
    for o in C: strut(k, mat, a + o, b + o, c, c, u)
    n = max(1, round(L_ / step))
    for i in range(n):
        p, q = a + T_ * (L_ * i / n), a + T_ * (L_ * (i + 1) / n)
        for j in range(len(C) if len(C) > 2 else 1):
            o1, o2 = C[j], C[(j + 1) % len(C)]
            if i % 2: o1, o2 = o2, o1
            strut(k, mat, p + o1, q + o2, c * .6, c * .6, u)


def pierced(k, mat, x, y, z, w, h, nx=1, ny=1, hole=0.7, t=0.03, n=12, back=True):
    """Plate facing +Z with a grid of round lightening holes, as in aircraft frames."""
    cw, ch = w / nx, h / ny
    for i in range(nx):
        for j in range(ny):
            cx, cy = x - w / 2 + (i + .5) * cw, y - h / 2 + (j + .5) * ch
            O, I = [], []
            for s in range(n):
                a = TAU * (s + .5) / n; dx, dy = math.cos(a), math.sin(a)
                e = 1 / max(abs(dx), abs(dy))
                O.append((cx + dx * e * cw / 2, cy + dy * e * ch / 2)); I.append((cx + dx * cw / 2 * hole, cy + dy * ch / 2 * hole))
            for zz, sg in ((z + t / 2, 1), (z - t / 2, -1))[:2 if back else 1]:
                v = [(p[0], p[1], zz) for p in O] + [(p[0], p[1], zz) for p in I]
                F = [(s, (s + 1) % n, n + (s + 1) % n, n + s) for s in range(n)]
                k.add(mat, v, F if sg > 0 else [f[::-1] for f in F])
            v = [(p[0], p[1], z + t / 2) for p in I] + [(p[0], p[1], z - t / 2) for p in I]
            k.add(mat, v, [(s, (s + 1) % n, n + (s + 1) % n, n + s) for s in range(n)], True)
    # outer rim
    X0, X1, Y0, Y1 = x - w / 2, x + w / 2, y - h / 2, y + h / 2
    R = [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]
    v = [(p[0], p[1], z - t / 2) for p in R] + [(p[0], p[1], z + t / 2) for p in R]
    k.add(mat, v, [(s, (s + 1) % 4, 4 + (s + 1) % 4, 4 + s) for s in range(4)])


def blades(k, mat, x, y, z, w, h, pitch=0.08, tilt=0.6, depth=None, both=False):
    """Angled louvre blades filling a rectangle facing +Z."""
    n = max(1, round(h / pitch)); p = h / n; d = depth or p * 1.1
    dy, dz = math.cos(tilt) * d / 2, math.sin(tilt) * d / 2
    v, F = [], []
    for i in range(n):
        cy = y - h / 2 + (i + .5) * p; o = len(v)
        v += [(x - w / 2, cy - dy, z + dz), (x + w / 2, cy - dy, z + dz), (x + w / 2, cy + dy, z - dz), (x - w / 2, cy + dy, z - dz)]
        F.append((o, o + 1, o + 2, o + 3))
    k.add(mat, v, F)
    if both: k.add(mat, v, [f[::-1] for f in F])


def bezel(k, mat, x, y, z, w, h, b=0.05, d=0.05):
    """Rectangular frame facing +Z, outer size w x h."""
    for s in (-1, 1):
        cube(k, mat, x, y + s * (h - b) / 2, z, w, b, d)
        cube(k, mat, x + s * (w - b) / 2, y, z, b, h - 2 * b, d)


# ------------------------------------------------------------------ soft forms
def cushion(k, mat, secs, n=12, power=3.0, caps=True, dish=0.0):
    """Contoured pad lofted along Z. secs: [(z, half width, y bottom, y top)]. `dish` sinks the middle of the top."""
    rings = []
    for z, hw, y0, y1 in secs:
        cy, hh = (y0 + y1) / 2, (y1 - y0) / 2; R = []
        for i in range(n):
            a = TAU * i / n; c, s = math.cos(a), math.sin(a)
            px = math.copysign(abs(c) ** (2 / power), c); py = math.copysign(abs(s) ** (2 / power), s)
            yy = cy + py * hh
            if dish and py > 0: yy -= dish * py * (1 - px * px)
            R.append((px * hw, yy, z))
        rings.append(R)
    if secs[-1][0] < secs[0][0]: rings.reverse()
    k.loft(mat, rings, True, True, caps)


def pillow(k, mat, x, y, z, sx, sy, sz, r=0.5, n=12, m=6, **kw):
    """Soft block with rounded ends, long axis Z."""
    e = min(sy, sx, sz) * r
    secs = []
    for i in range(m + 1):
        u = i / m; zz = (u - .5) * sz
        d = min(u, 1 - u) * sz; f = 1 if d >= e else math.sqrt(max(0.05, 1 - (1 - d / e) ** 2))
        secs.append((zz, sx / 2 - e * (1 - f) * .8, -sy / 2 + e * (1 - f) * .6, sy / 2 - e * (1 - f) * .8))
    with k.at(x, y, z, **kw): cushion(k, mat, secs, n)


def sagpts(a, b, sag, seg=8, wob=0.0, ph=0.0, floor=None):
    a, b = V(a), V(b); out = []
    for i in range(seg + 1):
        u = i / seg; w = 4 * u * (1 - u); p = a.lerp(b, u); p.y -= sag * w
        if wob: p.x += math.sin(u * 6 + ph) * wob * w; p.z += math.cos(u * 4.3 + ph * 1.7) * wob * w
        if floor is not None and p.y < floor: p.y = floor
        out.append(p)
    return out


def _hank(k, n):
    """Hanks keep `k.hank` of their strands on every tier; the rest appear from `high` up."""
    keep = n if k.g != 'static' else max(1, round(n * getattr(k, 'hank', 1.0)))
    for i in range(n):
        with k.detail(3 if i >= keep else 0): yield i


def swag(k, mats, a, b, sag=0.5, n=5, spread=0.08, r=0.012, seg=None, sides=3, vary=0.35, floor=None):
    """A loose hank of cables hanging between two points."""
    a, b = V(a), V(b); L_ = (b - a).length
    seg = seg or int(clampf(L_ * 3, 5, 10))
    for i in _hank(k, n):
        o1 = V((k.rnd(-1, 1), k.rnd(-1, 1), k.rnd(-1, 1))) * spread; o2 = V((k.rnd(-1, 1), k.rnd(-1, 1), k.rnd(-1, 1))) * spread
        s = sag * k.rnd(1 - vary, 1 + vary)
        rr = r * k.rnd(.6, 1.6)
        k.tube(k.any(mats), sagpts(a + o1, b + o2, s, seg, spread * .8, k.rnd(0, 6), floor), rr, 5 if rr > 0.022 else sides)


def run(k, mats, pts, n=5, spread=0.06, r=0.012, seg=4, sides=3, jit=0.02):
    """A hank of cables following a path."""
    for i in _hank(k, n):
        o = V((k.rnd(-1, 1), k.rnd(-1, 1), k.rnd(-1, 1))) * spread
        q = [V(p) + o + V((k.rnd(-1, 1), k.rnd(-1, 1), k.rnd(-1, 1))) * jit for p in pts]
        rr = r * k.rnd(.6, 1.5)
        k.tube(k.any(mats), catmull(q, seg), rr, 5 if rr > 0.022 else sides)


def snake(k, mat, a, b, r=0.015, wander=0.4, n=5, y=0.0, sides=4):
    """Cable lying across a floor from (x, z) to (x, z)."""
    dx, dz = b[0] - a[0], b[1] - a[1]; L_ = math.hypot(dx, dz) or 1; px, pz = -dz / L_, dx / L_
    pts = []
    for i in range(n + 1):
        u = i / n; o = k.rnd(-1, 1) * wander * math.sin(u * PI)
        pts.append((a[0] + dx * u + px * o, y + r, a[1] + dz * u + pz * o))
    k.tube(mat, catmull(pts, 4), r, sides)


# ------------------------------------------------------------------ stone
def boulder(k, mat, x, y, z, r, s=(1, 1, 1), sub=2, jag=0.35, seed=0.0, flat=None, smooth=True, cuts=3):
    """Noise-shaped rock with a few fracture planes. `flat` clips the underside at that height."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    rr = random.Random(int(seed * 1000) + 7)
    P = [(V((rr.uniform(-1, 1), rr.uniform(-.3, 1), rr.uniform(-1, 1))).normalized(), rr.uniform(.6, .85)) for _ in range(cuts)]
    for v in bm.verts:
        d = v.co.normalized()
        f = 1 + jag * fbm3(d.x + seed, d.y + seed * .7, d.z - seed, 1.3, 3)
        p = d * f
        for nrm, c in P:
            e = p.dot(nrm) - c
            if e > 0: p -= nrm * e * .9
        q = V((x + p.x * r * s[0], y + p.y * r * s[1], z + p.z * r * s[2]))
        if flat is not None and q.y < flat: q.y = flat
        v.co = q
    k.bm(mat, bm, smooth)


def terrain(k, mat, x0, z0, x1, z1, nx, nz, h, warp=None, uvk=1.0):
    """Height field h(x, z). `warp` maps 0..1 to 0..1 to crowd vertices."""
    W = warp or (lambda t: t)
    X = [lerp(x0, x1, W(i / nx)) for i in range(nx + 1)]; Z = [lerp(z0, z1, W(j / nz)) for j in range(nz + 1)]
    v = [(x, h(x, z), z) for z in Z for x in X]
    F = [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)]
    k.add(mat, v, F, True, [(p[0] * uvk, p[2] * uvk) for p in v])


# ------------------------------------------------------------------ painted surfaces
def rgb(h): return tuple(mxb._hex(h)[:3])
def mixc(a, b, t): t = clampf(t); return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def painted(k, mat, f, nu, nv, closed=False, flip=False, smooth=True):
    """Grid f(u, v) -> ((x, y, z), (r, g, b)) with per-vertex colour. `closed` wraps u."""
    w = nu if closed else nu + 1; P, C, F = [], [], []
    for j in range(nv + 1):
        for i in range(w):
            p, c = f(i / nu, j / nv); P.append(p); C.append(c)
    for j in range(nv):
        for i in range(nu):
            a, b = j * w + i, j * w + (i + 1) % w
            q = (a, b, b + w, a + w); F.append(q[::-1] if flip else q)
    k.add(mat, P, F, smooth, col=C)


def blob(k, mat, x, y, z, r, s=(1, 1, 1), col=(1, 1, 1), n=10, m=6, jag=0.0, seed=0.0, var=0.15):
    """Lumpy painted ellipsoid. `col` is rgb or fn(direction) -> rgb."""
    def f(u, v):
        a, b = u * TAU, (v - .5) * PI
        d = (math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b))
        q = fbm3(d[0] + seed, d[1] + seed * .3, d[2], 1.5, 2) if jag or var else 0
        e = 1 + jag * q
        c = col(d) if callable(col) else col
        g = clampf(1 + var * q * 2, 0, 1.2)
        return (x + d[0] * r * s[0] * e, y + d[1] * r * s[1] * e, z + d[2] * r * s[2] * e), tuple(min(1, t * g) for t in c)
    painted(k, mat, f, n, m, True)
