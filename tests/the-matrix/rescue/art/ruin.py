"""What gunfire leaves of the lobby: cratered pillar cladding, gouged wall panels, fields of broken stone
and a buckled lift door. ruin.glb.

Each damaged pillar is one closed surface. A field of craters and gouges is cut into the square shaft;
the outline of every bite is traced exactly, the cladding keeps its thickness at the lip, and the
concrete behind it breaks away in facets. The heaviest damage faces +Z and +X.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise
from scans import scan, place

Lo = layout(); L = Lo['LOBBY']
b = B('ruin')
PS = L['pillarS']; h = PS / 2; TOP = 3.3
GR = T('granite', 1.1); RUB = T('rubble', 1.3)
LIP = 0.035


def nz(x, y, z, o=3): return noise.fractal(Vector((x, y, z)), 1.0, 2.1, o)


class Field:
    """Bites taken out of a surface. Each is an ellipsoid (c, radii, depth) that wanders at its rim."""
    def __init__(s, seed):
        s.bites = []; s.r = random.Random(seed); s.o = seed * 3.17

    def bite(s, c, r, depth, sy=1.0, sx=1.0, ax=(1, 0, 0)):
        s.bites.append((Vector(c), r, depth, sy, sx, Vector(ax).normalized()))

    def gouge(s, c0, c1, r, depth, n=6):
        a, c = Vector(c0), Vector(c1)
        for i in range(n):
            t = (i + s.r.uniform(-0.3, 0.3)) / (n - 1); k = 0.5 + 0.5 * math.sin(PI * min(1, max(0, 0.1 + 0.8 * t)))
            p = a.lerp(c, t) + Vector((s.r.uniform(-0.06, 0.06), s.r.uniform(-0.04, 0.04), s.r.uniform(-0.06, 0.06)))
            s.bite(p, r * k * s.r.uniform(0.8, 1.2), depth * k * s.r.uniform(0.7, 1.2), s.r.uniform(1.0, 1.4))

    def at(s, p):
        """-> (signed distance inside the outline in metres, depth in metres)"""
        P = Vector(p); best, dep = -9.0, 0.0; w = None
        for c, r, depth, sy, sx, ax in s.bites:
            d = P - c
            if abs(d.y) > r * sy * 1.5 + 0.1: continue
            u = d.dot(ax); v = d - ax * u
            q = math.sqrt((u / sx) ** 2 + (v.y / sy) ** 2 + v.x ** 2 + v.z ** 2) / r
            if q > 1.6: continue
            if w is None:
                # stone breaks along straight-ish facets
                cell = noise.cell(Vector((P.x * 9 + s.o, P.y * 9, P.z * 9)))
                w = 1 + 0.35 * nz(P.x * 3.1 + s.o, P.y * 3.1, P.z * 3.1, 3) + 0.22 * (cell - 0.5) + 0.1 * nz(P.x * 13, P.y * 13 + s.o, P.z * 13, 2)
            q /= w
            best = max(best, (1 - q) * r)
            if q < 1: dep = max(dep, depth * (1 - q * q) ** 0.9)
        return best, dep


def carve(F, faces, cell, inward, rough=1.0, slab=None, seed=0, back=None):
    """faces: [(u0, u1, v0, v1, to3(u,v), normal, us, vs)]. us, vs are joint lines."""
    R = random.Random(seed)
    for (u0, u1, v0, v1, to3, nrm, us, vs) in faces:
        def lines(a, c, extra):
            cuts = [a] + [e for e in extra if a < e < c] + [c]; out = [a]
            for i in range(len(cuts) - 1):
                n = max(1, round((cuts[i + 1] - cuts[i]) / cell))
                out += [cuts[i] + (cuts[i + 1] - cuts[i]) * (k + 1) / n for k in range(n - 1)] + [cuts[i + 1]]
            return out
        U, V = lines(u0, u1, us), lines(v0, v1, vs)
        nu, nv = len(U), len(V)
        S = [[F.at(to3(u, v)) for u in U] for v in V]
        # keep the outer rim of the sheet whole where it meets untouched stone
        for j in range(nv):
            for i in range(nu):
                if (j == nv - 1 or j == 0 or (back and (i == 0 or i == nu - 1))) and S[j][i][0] > -0.01: S[j][i] = (-0.01, 0.0)
        N = Vector(nrm)
        slabs = {}
        def slab_of(u, v):
            k = (sum(1 for e in us if e < u), sum(1 for e in vs if e < v))
            if k not in slabs: slabs[k] = (R.uniform(0.9, 1.04), (R.random() * 5, R.random() * 5))
            return slabs[k]

        def whole(poly):
            cu = sum(p[0] for p in poly) / len(poly); cv = sum(p[1] for p in poly) / len(poly)
            k, off = slab_of(cu, cv)
            b.uvoff = off
            b.emit([to3(u, v) for u, v in poly], [tuple(range(len(poly)))], GR.k(k), normals=[tuple(N)] * len(poly))
            b.uvoff = (0, 0)

        BV, BF, BC, key = [], [], [], {}
        def bvert(u, v, dep, rim):
            kk = (round(u, 5), round(v, 5))
            if kk in key: return key[kk]
            p = Vector(to3(u, v)); d = inward(p)
            f = nz(p.x * 7 + 3, p.y * 7, p.z * 7, 3); g = nz(p.x * 19, p.y * 19 + 5, p.z * 19, 2)
            # each broken facet lies on its own tilted plane
            q3 = Vector((p.x * 6 + f * 0.4, p.y * 6 + g * 0.3, p.z * 6)); cc = noise.cell_vector(q3)
            fac = (cc.x * 0.5 + 0.5 * (cc.y * (q3.y % 1 - 0.5) + cc.z * (q3.x % 1 - 0.5)))
            dd = LIP if rim else max(LIP + 0.004, LIP + dep * (1 + 0.35 * f * rough) + (0.03 * fac * min(1, dep * 12) + 0.01 * g) * rough)
            q = p - d * dd
            # fresh breaks are pale; the deep middle of a crater holds shadow and soot
            # light falls from above: the upper wall of a crater is in shadow, its floor catches the light
            slope = 0.0 if rim else (F.at(to3(u, v + 0.05))[1] - F.at(to3(u, v - 0.05))[1]) / 0.1
            c = (1.0 - 0.55 * min(1, max(0, dep - 0.01) / 0.18) ** 0.8) * (0.92 + 0.12 * f + 0.1 * fac) * max(0.45, min(1.25, 0.85 + 0.45 * slope))
            if rim: c = 1.0
            key[kk] = len(BV); BV.append(tuple(q)); BC.append(max(0.25, min(1.0, c))); return key[kk]

        LV, LF = [], []
        def lip(a, c):
            # a -> c runs with the broken side on the left
            pa, pc = Vector(to3(*a)), Vector(to3(*c))
            o = len(LV); LV.extend([tuple(pa), tuple(pa - inward(pa) * LIP), tuple(pc - inward(pc) * LIP), tuple(pc)])
            LF.append((o + 3, o + 2, o + 1, o))

        for j in range(nv - 1):
            run = None
            for i in range(nu - 1):
                C = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                val = [S[cj][ci][0] for ci, cj in C]; ins = [x > 0 for x in val]
                if not any(ins):
                    if run is not None and U[i] in us: whole([(U[run], V[j]), (U[i], V[j]), (U[i], V[j + 1]), (U[run], V[j + 1])]); run = None
                    if run is None: run = i
                    continue
                if run is not None: whole([(U[run], V[j]), (U[i], V[j]), (U[i], V[j + 1]), (U[run], V[j + 1])]); run = None
                pts = [(U[ci], V[cj]) for ci, cj in C]
                if all(ins):
                    q = [bvert(U[ci], V[cj], S[cj][ci][1], False) for ci, cj in C]
                    BF += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if (i + j) % 2 else [(q[0], q[1], q[3]), (q[1], q[2], q[3])]
                    continue
                # split the cell into two triangles and clip each
                for tri in (((0, 1, 2), (0, 2, 3)) if ins[0] == ins[2] else ((0, 1, 3), (1, 2, 3))):
                    A, Bp = [], []
                    for k in range(3):
                        a, c = tri[k], tri[(k + 1) % 3]
                        (Bp if ins[a] else A).append((pts[a], S[C[a][1]][C[a][0]][1], False))
                        if ins[a] != ins[c]:
                            lo, hi = (a, c) if (C[a] < C[c]) else (c, a)
                            t = val[lo] / (val[lo] - val[hi]); t = min(0.97, max(0.03, t))
                            m = (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t)
                            A.append((m, 0, True)); Bp.append((m, 0, True))
                    if len(A) >= 3: whole([p for p, _, _ in A])
                    if len(Bp) >= 3:
                        q = [bvert(p[0], p[1], d, r) for p, d, r in Bp]
                        for k in range(1, len(q) - 1): BF.append((q[0], q[k], q[k + 1]))
                        for k in range(len(Bp)):
                            p0, p1 = Bp[k], Bp[(k + 1) % len(Bp)]
                            if p0[2] and p1[2]: lip(p0[0], p1[0])
            if run is not None: whole([(U[run], V[j]), (U[nu - 1], V[j]), (U[nu - 1], V[j + 1]), (U[run], V[j + 1])])
        b.emit(BV, BF, RUB, smooth=25, cols=BC)
        b.emit(LV, LF, RUB.k(0.7))
        # joints between the slabs that survive
        w = 0.004; off = N * 0.0015
        def seam(a, c, side):
            pa, pc = Vector(to3(*a)) + off, Vector(to3(*c)) + off
            sd = (Vector(to3(a[0] + side[0], a[1] + side[1])) - Vector(to3(*a)))
            b.emit([tuple(pa - sd), tuple(pc - sd), tuple(pc + sd), tuple(pa + sd)], [(0, 1, 2, 3)], GR.k(0.3), normals=[tuple(N)] * 4)
        for e in us:
            i = U.index(e); st = None
            for j in range(nv):
                ok = j < nv - 1 and S[j][i][0] <= 0 and S[j + 1][i][0] <= 0
                if ok and st is None: st = j
                if not ok and st is not None: seam((e, V[j]), (e, V[st]), (-w, 0)); st = None
        for e in vs:
            j = V.index(e); st = None
            for i in range(nu):
                ok = i < nu - 1 and S[j][i][0] <= 0 and S[j][i + 1][0] <= 0
                if ok and st is None: st = i
                if not ok and st is not None: seam((U[st], e), (U[i], e), (0, w)); st = None


# ------------------------------------------------------------------ pillars
ROWS = [0.6, 1.95]


def shaft_faces():
    out = []
    for k in range(4):
        a = k * PI / 2; ca, sa = round(math.cos(a)), round(math.sin(a))
        to3 = (lambda ca, sa: lambda u, v: (u * ca + h * sa, v, -u * sa + h * ca))(ca, sa)
        out.append((-h, h, 0.0, TOP, to3, (sa, 0, ca), [0.0], ROWS))
    return out


def inward(p):
    k = h - 0.42
    d = Vector((p.x - max(-k, min(k, p.x)), 0, p.z - max(-k, min(k, p.z))))
    return d.normalized()


def pillar_field(var, stage):
    F = Field(11 + var * 7); R = random.Random(100 + var)
    big = stage == 2
    # the long gouge down the leading arris
    y0, y1 = ((0.75, 2.55), (1.0, 2.9))[var]
    if big: F.gouge((h, y0, h), (h, y1, h), 0.33, 0.28, 8)
    else: F.gouge((h, y0 + 0.5, h), (h, y0 + 1.15, h), 0.22, 0.15, 4)
    # the opposite leading arris
    c2 = ((-h, h), (h, -h))[var]
    if big: F.gouge((c2[0], 1.1 + var * 0.3, c2[1]), (c2[0], 2.2 + var * 0.2, c2[1]), 0.28, 0.24, 6)
    else: F.bite((c2[0], 1.7, c2[1]), 0.17, 0.11, 1.3)
    if big: F.gouge((-h, 1.3, -h), (-h, 2.0, -h), 0.2, 0.16, 4)
    # craters in the faces, most of them toward the fire
    spots = []
    for f, n in ((0, 7), (1, 6), (2, 3), (3, 3)):
        for i in range(n):
            u, v, r = R.uniform(-0.5, 0.5), R.uniform(0.7, 2.8), R.uniform(0.09, 0.2)
            spots.append((f, u, v, r, i))
    faces = shaft_faces()
    for f, u, v, r, i in spots:
        if not big and i >= (3 if f < 2 else 1): continue
        to3 = faces[f][4]; ax = Vector(to3(1, 0)) - Vector(to3(0, 0))
        rr = r * (1.35 if big else 1.0)
        F.bite(to3(u, v), rr, rr * 0.9, R.uniform(0.9, 1.5), R.uniform(0.8, 1.3), ax)
    if big:
        # one broad scar where a burst walked across the front
        to3 = faces[var][4]
        F.gouge(to3(-0.35, 1.25 + var * 0.5), to3(0.4, 1.75 + var * 0.2), 0.2, 0.17, 6)
    return F


def rebar(F, lo):
    """A length of reinforcing bar laid bare in the deepest bite."""
    rust = RUB.c('#5a4638'); k = h - 0.12
    for sx, sz in ((1, 1), (-1, 1), (1, -1)):
        x, z = sx * k, sz * k; t = (h - k) * 1.414
        st = None
        for i in range(58):
            y = 0.3 + i * 0.05
            on = i < 57 and F.at((sx * h, y, sz * h))[1] + LIP > t + 0.02
            if on and st is None: st = y
            if not on and st is not None:
                if y - st > 0.2: b.tube([(x, st - 0.1, z), (x + sx * 0.015, (st + y) / 2, z + sz * 0.01), (x, y + 0.1, z)], 0.011, rust, 4 if lo else 6)
                st = None


for var, tag in ((0, 'a'), (1, 'b')):
    for stage in (1, 2):
        F = pillar_field(var, stage)
        for lo in (0, 1):
            b.part(f'skin{stage}{tag}' + ('lo' if lo else ''), solo=1, noao=1)
            carve(F, shaft_faces(), 0.16 if lo else 0.065, inward, 0.6 if lo else 1.0, seed=var)
            if stage == 2 or not lo: rebar(F, lo)

# whole cladding
for lo in (0, 1):
    b.part('skin0' + ('lo' if lo else ''), solo=1, noao=1); R = random.Random(5)
    for f in range(4):
        with b.at(ry=f * PI / 2):
            with b.at(0, 0, h):
                for v0, v1 in ((0, 0.6), (0.6, 1.95), (1.95, TOP)):
                    for ci in range(2):
                        u0 = -h + ci * h; b.jit()
                        if lo: b.mm(u0 + 0.004, v0 + 0.004, -0.05, u0 + h - 0.004, v1 - 0.004, 0, GR.k(R.uniform(0.92, 1.04)), skip='z')
                        else: b.cbox(u0 + h / 2, (v0 + v1) / 2, -0.025, h - 0.008, v1 - v0 - 0.008, 0.05, 0.006, GR.k(R.uniform(0.92, 1.04)), 'z')
                b.quad((-h, 0, -0.02), (h, 0, -0.02), (h, TOP, -0.02), (-h, TOP, -0.02), GR.k(0.12))
    b.uvoff = (0, 0)


# ------------------------------------------------------------------ broken stone on the floor
def shard(R, x, y, z, s, kind=0, lo=False, tone=1.0):
    """One fragment lying on the floor: a flake of cladding or a lump of concrete."""
    n = (4 if lo else R.choice((4, 5, 6)))
    a0 = R.uniform(0, 6.3); ex = R.uniform(0.6, 1.4)
    ring = []
    for i in range(n):
        a = a0 + (i + R.uniform(-0.25, 0.25)) * 2 * PI / n; r = s * R.uniform(0.65, 1.15)
        ring.append((math.cos(a) * r * ex, math.sin(a) * r))
    th = s * (R.uniform(0.25, 0.45) if kind else R.uniform(0.5, 0.9))
    tx, tz = R.uniform(-0.35, 0.35), R.uniform(-0.35, 0.35)
    ca, sa = math.cos(a0 * 3), math.sin(a0 * 3)
    def P(px, py, pz):
        X, Z = px * ca - pz * sa, px * sa + pz * ca
        return (x + X, max(0.0, y + py + X * tx + Z * tz), z + Z)
    bot = [P(px, -th * 0.3, pz) for px, pz in ring]
    if kind: top = [P(px * 0.85, th, pz * 0.85) for px, pz in ring]
    else: top = [P(px * R.uniform(0.4, 0.8), th * R.uniform(0.6, 1.1), pz * R.uniform(0.4, 0.8)) for px, pz in ring]
    V = bot + top; F = []
    # ring runs clockwise seen from above (x -> z), so reverse
    for i in range(n):
        j = (i + 1) % n; F.append((j, i, i + n, j + n))
    F.append(tuple(range(2 * n - 1, n - 1, -1)))
    m = RUB.k(tone * (R.uniform(0.35, 0.6) if kind == 1 else R.uniform(0.7, 1.0)))
    b.uvoff = (R.random() * 3, R.random() * 3)
    b.emit(V, F, m)


# Larger lumps take their shape from scanned stones.
LUMPS = [scan(a, tris=90, size=2.0) for a in ('moon_rock_03', 'moon_rock_01', 'rock_07')]


def lump(R, x, y, z, s, tone=1.0):
    S = R.choice(LUMPS); b.uvoff = (R.random() * 3, R.random() * 3)
    with b.at(x, y - s * 0.15, z, ry=R.uniform(0, 6.3), rx=R.uniform(-0.3, 0.3), sc=(s, s * R.uniform(0.7, 1.1), s)):
        place(b, S, RUB.k(tone * R.uniform(0.75, 1.0)), smooth=False, drop=lambda c, n: n[:, 1] < -0.6 * np.linalg.norm(n, axis=1))


def around(R, reach, bias=0.6):
    """A spot on the floor beside the pillar, most often off its damaged corner."""
    a = PI / 4 + R.gauss(0, 1.0) if R.random() < bias else R.uniform(0, 2 * PI)
    ca, sa = math.cos(a), math.sin(a); m = max(abs(ca), abs(sa))
    d = abs(R.gauss(0, reach)) + 0.02
    e = h / m
    return ca * (e + d), sa * (e + d), d


def skirt(var, stage, lo):
    R = random.Random(300 + var * 10 + stage)
    reach = 0.45 if stage == 1 else 0.8
    n = (60 if stage == 1 else 170) // (4 if lo else 1)
    for i in range(n):
        x, z, d = around(R, reach)
        s = (0.012 + 0.045 * R.random() ** 2.5) * (1.25 if d < 0.4 else 0.8) * (1.5 if lo else 1)
        shard(R, x, 0.0, z, s, 1 if R.random() < 0.35 else 0, lo)
    # a few whole corners of slab and lumps of the core
    for i in range((2 if stage == 1 else 6) // (2 if lo else 1)):
        x, z, d = around(R, reach * 0.6, 0.8)
        shard(R, x, 0.01, z, R.uniform(0.07, 0.13), 1, lo)
    if not lo:
        for i in range(3 if stage == 1 else 10):
            x, z, d = around(R, reach * 0.5, 0.8); lump(R, x, 0, z, R.uniform(0.035, 0.08))


for var, tag in ((0, 'a'), (1, 'b')):
    for stage in (1, 2):
        for lo in (0, 1):
            b.part(f'skirt{stage}{tag}' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1); skirt(var, stage, lo)

# loose drifts for the open floor, about 2 m across
for k in range(3):
    for lo in (0, 1):
        b.part(f'drift{k}' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1); R = random.Random(500 + k)
        if not lo:
            for i in range(3 - k): lump(R, R.gauss(0, 0.3), 0, R.gauss(0, 0.3), R.uniform(0.03, 0.06))
        for i in range((70, 50, 34)[k] // (4 if lo else 1)):
            x, z = R.gauss(0, 0.45), R.gauss(0, 0.45 if k else 0.9)
            shard(R, x, 0, z, (0.01 + 0.04 * R.random() ** 2.5) * (1.5 if lo else 1), 1 if R.random() < 0.35 else 0, lo)


# ------------------------------------------------------------------ wall panels (3 x 2.4, facing +Z)
def panel_field(stage):
    F = Field(41); R = random.Random(77)
    for i in range(16):
        u, v, r = R.uniform(-1.2, 1.2), R.uniform(0.4, 2.0), R.uniform(0.1, 0.22)
        if stage == 1 and i >= 6: continue
        rr = r * (1.4 if stage == 2 else 1)
        F.bite((u, v, 0), rr, min(0.1, rr * 0.5), R.uniform(0.9, 1.4), R.uniform(0.9, 1.4))
    if stage == 2: F.gouge((-0.9, 0.9, 0), (0.7, 1.5, 0), 0.24, 0.1, 8)
    return F


flat = lambda p: Vector((0, 0, 1))
for lo in (0, 1):
    b.part('panel0' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1); R = random.Random(9)
    for i in range(3):
        for j in range(2):
            b.jit(); u0, v0 = -1.5 + i, j * 1.2
            if lo: b.mm(u0 + 0.005, v0 + 0.005, -0.12, u0 + 0.995, v0 + 1.195, 0, GR, skip='z')
            else: b.cbox(u0 + 0.5, v0 + 0.6, -0.06, 0.99, 1.19, 0.12, 0.006, GR.k(R.uniform(0.92, 1.04)), 'z')
    b.uvoff = (0, 0)
    b.quad((-1.5, 0, -0.02), (1.5, 0, -0.02), (1.5, 2.4, -0.02), (-1.5, 2.4, -0.02), GR.k(0.12))
    for stage in (1, 2):
        b.part(f'panel{stage}' + ('lo' if lo else ''), solo=1, noao=1, noshadow=1)
        F = panel_field(stage)
        carve(F, [(-1.5, 1.5, 0.0, 2.4, lambda u, v: (u, v, 0.0), (0, 0, 1), [-0.5, 0.5], [1.2])], 0.2 if lo else 0.08, flat, 0.5, seed=9, back=True)
        for (a, c) in (((-1.5, 0), (1.5, 0)), ((1.5, 0), (1.5, 2.4)), ((1.5, 2.4), (-1.5, 2.4)), ((-1.5, 2.4), (-1.5, 0))):
            b.quad((a[0], a[1], -0.12), (c[0], c[1], -0.12), (c[0], c[1], 0), (a[0], a[1], 0), GR.k(0.8))
        # what fell out of it lies 0.6 m below
        R = random.Random(60 + stage)
        for i in range((50 if stage == 1 else 150) // (4 if lo else 1)):
            shard(R, R.gauss(0, 0.7), -0.6, 0.05 + abs(R.gauss(0, 0.5)), (0.012 + 0.045 * R.random() ** 2.5) * (1.5 if lo else 1), 1 if R.random() < 0.4 else 0, lo)


# ------------------------------------------------------------------ a lift door torn off its track, centred on its middle
b.part('blown', solo=1, noao=1)
DOOR = T('brushed', 1.2, '#4a4c4a')
mk = b.since()
b.grid(8, 16, lambda u, v: ((u - 0.5) * 0.8, (v - 0.5) * 2.5, 0.02), DOOR, smooth=50)
b.grid(8, 16, lambda u, v: ((0.5 - u) * 0.8, (v - 0.5) * 2.5, -0.02), DOOR, smooth=50)
for (a, c) in (((-0.4, -1.25), (0.4, -1.25)), ((0.4, -1.25), (0.4, 1.25)), ((0.4, 1.25), (-0.4, 1.25)), ((-0.4, 1.25), (-0.4, -1.25))):
    b.quad((a[0], a[1], -0.02), (c[0], c[1], -0.02), (c[0], c[1], 0.02), (a[0], a[1], 0.02), DOOR, grid=(12, 1))
b.box(0.0, 1.28, 0, 0.7, 0.08, 0.05, DOOR.k(0.6))
def buckle(p):
    p.z += 0.16 * math.cos(p.y * 1.3) + 0.1 * p.x * p.y + 0.03 * nz(p.x * 3, p.y * 3, 1.0, 2)
    p.x += 0.04 * math.sin(p.y * 2.0)
    return p
b.warp(mk, buckle)

b.finish(ao=None)
