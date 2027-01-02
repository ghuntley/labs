"""What gunfire leaves of the lobby: shattered pillar cladding over a gouged concrete core, broken wall
panels, fields of broken stone and a buckled lift door. ruin.glb.

The cladding breaks into angular shards and the core behind it takes its relief from a scanned rock face
(fracture.py). The heaviest damage faces +Z and +X.
"""
import sys, os, math, random, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise
from scans import scan, place

Lo = layout(); L = Lo['LOBBY']
b = B('ruin')
PS = L['pillarS']; h = PS / 2; TOP = 3.3
GR = T('granite', 1.1); RUB = T('rubble', 1.6)
LIP = 0.045
subprocess.run(['python3', os.path.join(HERE, 'fracture.py')], check=True)
FIELDS = np.load(os.path.join(TMP, 'fracture.npz'))


def nz(x, y, z, o=3): return noise.fractal(Vector((x, y, z)), 1.0, 2.1, o)


class Field:
    def __init__(s, name, W, H, wrap):
        s.A = FIELDS[name]; s.W, s.H, s.wrap = W, H, wrap
        s.nv, s.nu = s.A.shape[1:]

    def at(s, u, v, ch=None):
        x = u / s.W * (s.nu if s.wrap else s.nu - 1); y = min(s.nv - 1.001, max(0, v / s.H * (s.nv - 1)))
        if s.wrap: x %= s.nu
        else: x = min(s.nu - 1.001, max(0, x))
        i, j = int(x), int(y); fx, fy = x - i, y - j; i2 = (i + 1) % s.nu
        A = s.A if ch is None else s.A[ch:ch + 1]
        r = (A[:, j, i] * (1 - fx) + A[:, j, i2] * fx) * (1 - fy) + (A[:, j + 1, i] * (1 - fx) + A[:, j + 1, i2] * fx) * fy
        return r.tolist() if ch is None else float(r[0])


def carve(F, faces, cell, inward, seed=0, closed=False, rough=1.0):
    """faces: [(u0, u1, v0, v1, to3(u,v), normal, us, vs, off)]. us, vs are joint lines; off places the face in the field."""
    R = random.Random(seed)
    for (u0, u1, v0, v1, to3, nrm, us, vs, off) in faces:
        def lines(a, c, extra):
            cuts = [a] + [e for e in extra if a < e < c] + [c]; out = [a]
            for i in range(len(cuts) - 1):
                n = max(1, round((cuts[i + 1] - cuts[i]) / cell))
                out += [cuts[i] + (cuts[i + 1] - cuts[i]) * (k + 1) / n for k in range(n - 1)] + [cuts[i + 1]]
            return out
        U, V = lines(u0, u1, us), lines(v0, v1, vs)
        nu, nv = len(U), len(V)
        S = [[F.at(u + off, v) for u in U] for v in V]
        for j in range(nv):
            for i in range(nu):
                if (j == nv - 1 or j == 0 or (closed and (i == 0 or i == nu - 1))) and S[j][i][0] > -0.01: S[j][i][0] = -0.01
        N = Vector(nrm)
        slabs = {}
        def slab_of(u, v):
            k = (sum(1 for e in us if e < u), sum(1 for e in vs if e < v))
            if k not in slabs: slabs[k] = (R.uniform(0.9, 1.04), (R.random() * 5, R.random() * 5))
            return slabs[k]

        def whole(poly):
            cu = sum(p[0] for p in poly) / len(poly); cv = sum(p[1] for p in poly) / len(poly)
            k, o = slab_of(cu, cv)
            b.uvoff = o
            b.emit([to3(u, v) for u, v in poly], [tuple(range(len(poly)))], GR.k(k), normals=[tuple(N)] * len(poly))
            b.uvoff = (0, 0)

        BV, BF, BC, BU, key = [], [], [], [], {}
        def bvert(u, v, rim):
            kk = (round(u, 5), round(v, 5))
            if kk in key: return key[kk]
            p = Vector(to3(u, v)); d = inward(p)
            _, dep, sh = F.at(u + off, v)
            dd = LIP if rim else max(LIP + 0.004, LIP + (dep - LIP) * rough)
            key[kk] = len(BV); BV.append(tuple(p - d * dd)); BC.append(0.45 if rim else sh)
            BU.append(((u + off) / RUB.tile, v / RUB.tile)); return key[kk]

        LV, LF, LC = [], [], []
        def lip(a, c):
            # a -> c runs with the broken side on the left. The broken edge of the slab leans back a little.
            pa, pc = Vector(to3(*a)), Vector(to3(*c))
            o = len(LV); LV.extend([tuple(pa), tuple(pa - inward(pa) * LIP), tuple(pc - inward(pc) * LIP), tuple(pc)])
            LC.extend([0.95, 0.45, 0.45, 0.95])
            LF.append((o + 3, o + 2, o + 1, o))

        # whole runs of untouched cladding, merged down the rows too
        open_runs = {}
        def flush(upto):
            for (i0, i1), (j0, j1) in list(open_runs.items()):
                if j1 < upto: whole([(U[i0], V[j0]), (U[i1], V[j0]), (U[i1], V[j1]), (U[i0], V[j1])]); del open_runs[(i0, i1)]
        def run_(i0, i1, j):
            r = open_runs.get((i0, i1))
            if r and r[1] == j and V[j] not in vs: r[1] = j + 1
            else:
                if r: whole([(U[i0], V[r[0]]), (U[i1], V[r[0]]), (U[i1], V[r[1]]), (U[i0], V[r[1]])])
                open_runs[(i0, i1)] = [j, j + 1]

        for j in range(nv - 1):
            run = None
            for i in range(nu - 1):
                C = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                val = [S[cj][ci][0] for ci, cj in C]; ins = [x > 0 for x in val]
                if not any(ins):
                    if run is not None and U[i] in us: run_(run, i, j); run = None
                    if run is None: run = i
                    continue
                if run is not None: run_(run, i, j); run = None
                pts = [(U[ci], V[cj]) for ci, cj in C]
                if all(ins):
                    q = [bvert(U[ci], V[cj], False) for ci, cj in C]
                    BF += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if (i + j) % 2 else [(q[0], q[1], q[3]), (q[1], q[2], q[3])]
                    continue
                for tri in (((0, 1, 2), (0, 2, 3)) if ins[0] == ins[2] else ((0, 1, 3), (1, 2, 3))):
                    A, Bp = [], []
                    for k in range(3):
                        a, c = tri[k], tri[(k + 1) % 3]
                        (Bp if ins[a] else A).append((pts[a], False))
                        if ins[a] != ins[c]:
                            lo, hi = (a, c) if (C[a] < C[c]) else (c, a)
                            t = val[lo] / (val[lo] - val[hi]); t = min(0.97, max(0.03, t))
                            m = (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t)
                            A.append((m, True)); Bp.append((m, True))
                    if len(A) >= 3: whole([p for p, _ in A])
                    if len(Bp) >= 3:
                        q = [bvert(p[0], p[1], r) for p, r in Bp]
                        for k in range(1, len(q) - 1): BF.append((q[0], q[k], q[k + 1]))
                        for k in range(len(Bp)):
                            p0, p1 = Bp[k], Bp[(k + 1) % len(Bp)]
                            if p0[1] and p1[1]: lip(p0[0], p1[0])
            if run is not None: run_(run, nu - 1, j)
            flush(j + 1)
        flush(10 ** 9)
        b.emit(BV, BF, RUB, smooth=40, cols=BC, uvs=BU)
        b.emit(LV, LF, RUB.c('#c8ccc4'), cols=LC)
        # joints between the slabs that survive
        w = 0.004; o3 = N * 0.0015
        def seam(a, c, side):
            pa, pc = Vector(to3(*a)) + o3, Vector(to3(*c)) + o3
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
        out.append((-h, h, 0.0, TOP, to3, (sa, 0, ca), [0.0], ROWS, k * PS + h))
    return out


def inward(p):
    k = h - 0.42
    d = Vector((p.x - max(-k, min(k, p.x)), 0, p.z - max(-k, min(k, p.z))))
    return d.normalized()


for var, tag in ((0, 'a'), (1, 'b')):
    for stage in (1, 2):
        F = Field(f'skin{stage}{tag}', 4 * PS, TOP, True)
        for lo in (0, 1):
            b.part(f'skin{stage}{tag}' + ('lo' if lo else ''), solo=1, noao=1)
            carve(F, shaft_faces(), 0.13 if lo else 0.045, inward, seed=var)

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
    b.uvoff = (R.random() * 3, R.random() * 3)
    b.emit(V, F, RUB.k(tone * (R.uniform(0.4, 0.65) if kind == 1 else R.uniform(0.75, 1.0))), cols=[0.5] * n + [1.0] * n)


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


def heap(x, z, var, stage):
    """Height of the bank of crushed stone against the foot of the pillar."""
    d = math.hypot(max(0, abs(x) - h), max(0, abs(z) - h))
    a = math.atan2(z, x); w = 0.35 + 0.65 * max(0, math.cos(a - PI / 4)) ** 1.5
    top = (0.06 if stage == 1 else 0.22) * w * (0.7 + 0.5 * nz(x * 1.7 + var * 5, 0.3, z * 1.7, 2))
    return max(0.0, top) * max(0.0, 1 - d / (0.35 + 0.5 * w * (0.6 if stage == 1 else 1))) ** 1.6


def skirt(var, stage, lo):
    R = random.Random(300 + var * 10 + stage)
    reach = 0.45 if stage == 1 else 0.8
    # the bank itself
    n = 24 if lo else 56; rows = 3 if lo else 7; V, F, C = [], [], []
    for i in range(n):
        a = 2 * PI * i / n; ca, sa = math.cos(a), math.sin(a); e = (h - 0.03) / max(abs(ca), abs(sa))
        for j in range(rows + 1):
            d = 0.9 * (j / rows) ** 1.3; x, z = ca * (e + d), sa * (e + d)
            y = heap(x, z, var, stage) * (1 + 0.3 * nz(x * 9, 1.0, z * 9, 2)) - (0.01 if j == rows else 0.004)
            V.append((x, y, z)); C.append(0.7 + 0.3 * min(1, j / 2))
    for i in range(n):
        for j in range(rows):
            p, q = i * (rows + 1) + j, ((i + 1) % n) * (rows + 1) + j
            if max(V[p][1], V[q][1]) > 0.004: F.append((p, q, q + 1, p + 1))
    b.emit(V, F, RUB, smooth=50, cols=C)
    n = (60 if stage == 1 else 190) // (4 if lo else 1)
    for i in range(n):
        x, z, d = around(R, reach)
        s = (0.012 + 0.05 * R.random() ** 2.5) * (1.25 if d < 0.4 else 0.8) * (1.5 if lo else 1)
        shard(R, x, heap(x, z, var, stage) * 0.9, z, s, 1 if R.random() < 0.35 else 0, lo)
    # a few whole corners of slab and lumps of the core
    for i in range((2 if stage == 1 else 8) // (2 if lo else 1)):
        x, z, d = around(R, reach * 0.6, 0.8)
        shard(R, x, 0.01 + heap(x, z, var, stage), z, R.uniform(0.07, 0.15), 1, lo)
    if not lo:
        for i in range(3 if stage == 1 else 12):
            x, z, d = around(R, reach * 0.5, 0.8); lump(R, x, heap(x, z, var, stage), z, R.uniform(0.035, 0.09))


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
        F = Field(f'panel{stage}', 3.0, 2.4, False)
        carve(F, [(-1.5, 1.5, 0.0, 2.4, lambda u, v: (u, v, 0.0), (0, 0, 1), [-0.5, 0.5], [1.2], 1.5)], 0.16 if lo else 0.06, flat, seed=9, closed=True)
        for (a, c) in (((-1.5, 0), (1.5, 0)), ((1.5, 0), (1.5, 2.4)), ((1.5, 2.4), (-1.5, 2.4)), ((-1.5, 2.4), (-1.5, 0))):
            b.quad((a[0], a[1], -0.12), (c[0], c[1], -0.12), (c[0], c[1], 0), (a[0], a[1], 0), GR.k(0.8))
        # what fell out of it lies 0.6 m below
        R = random.Random(60 + stage)
        for i in range((50 if stage == 1 else 150) // (4 if lo else 1)):
            shard(R, R.gauss(0, 0.7), -0.6, 0.05 + abs(R.gauss(0, 0.5)), (0.012 + 0.045 * R.random() ** 2.5) * (1.5 if lo else 1), 1 if R.random() < 0.4 else 0, lo)


# ------------------------------------------------------------------ a lift door torn off its track, centred on its middle
b.part('blown', solo=1, noao=1)
DOOR = T('brushed', 1.2, '#3a3c3a')
mk = b.since()
b.grid(10, 24, lambda u, v: ((u - 0.5) * 0.8, (v - 0.5) * 2.5, 0.02), DOOR, smooth=50)
b.grid(10, 24, lambda u, v: ((0.5 - u) * 0.8, (v - 0.5) * 2.5, -0.02), DOOR.k(0.7), smooth=50)
for (a, c) in (((-0.4, -1.25), (0.4, -1.25)), ((0.4, -1.25), (0.4, 1.25)), ((0.4, 1.25), (-0.4, 1.25)), ((-0.4, 1.25), (-0.4, -1.25))):
    b.quad((a[0], a[1], -0.02), (c[0], c[1], -0.02), (c[0], c[1], 0.02), (a[0], a[1], 0.02), DOOR, grid=(12, 1))
# stiffeners on the back, the hanger rail and its rollers, a torn guide shoe
for y in (-0.9, -0.3, 0.3, 0.9): b.box(0, y, -0.04, 0.7, 0.06, 0.04, DOOR.k(0.6))
b.box(0.0, 1.3, 0, 0.74, 0.1, 0.03, DOOR.k(0.6))
for x in (-0.25, 0.25):
    with b.at(x, 1.38, 0, rx=PI / 2): b.cyl(0, -0.02, 0, 0.05, 0.04, DOOR.k(0.8), 10)
b.box(-0.2, -1.29, 0, 0.12, 0.08, 0.03, DOOR.k(0.6))
def buckle(p):
    p.z += 0.22 * math.cos(p.y * 1.3) + 0.14 * p.x * p.y + 0.04 * nz(p.x * 3, p.y * 3, 1.0, 2)
    p.z += 0.18 * max(0, p.x + 0.1) * max(0, -p.y - 0.6) * 4
    p.x += 0.04 * math.sin(p.y * 2.0)
    return p
b.warp(mk, buckle)

b.finish(ao=None)
