"""Sculpted rock and cheap bevelled masonry for the wilds sets."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np

UP = V((0, 1, 0))


def ridge(x, y, z=0.0, f=1.0, o=4):
    """Sharp-crested noise, roughly 0..1."""
    return clamp(noise.ridged_multi_fractal(V((x * f + 7.3, y * f + 2.1, z * f + 4.7)), 1.0, 2.1, o, 1.0, 2.0) * .5)


def cell(x, y, z=0.0, f=1.0):
    return noise.cell(V((x * f, y * f, z * f)))


def skin(s, m, G, closed=False, crease=40, cols=None, uv=None, flip=False, cap=None, base=None, out=None):
    """Mesh a grid of points G[row][col]. Normals split where faces meet sharper than `crease` degrees.
    cols[row][col] multiplies colour. uv: (u scale, v scale) or a grid of (u, v). cap/base: apex point closing the last/first row.
    out(p) -> outward direction, used to orient the faces."""
    m = mat(m); R_, C_ = len(G), len(G[0])
    P = [V(p) for row in G for p in row]
    C = [c for row in cols for c in row] if cols is not None else [1.0] * len(P)
    if uv is None or isinstance(uv[0], (int, float)):
        ku, kv = uv if uv is not None else (m.uvs, m.uvs)
        U = [0.0]
        mid = G[R_ // 2]
        for i in range(C_): U.append(U[-1] + (V(mid[i]) - V(mid[(i + 1) % C_])).length * ku)
        W = [0.0]
        for j in range(1, R_): W.append(W[-1] + (V(G[j][C_ // 2]) - V(G[j - 1][C_ // 2])).length * kv)
        UV = lambda j, i: (U[i], W[j])
    else: UV = lambda j, i: uv[j][i % C_]
    F, T = [], []
    for j in range(R_ - 1):
        for i in range(C_ if closed else C_ - 1):
            i2 = (i + 1) % C_
            F.append((j * C_ + i, j * C_ + i2, (j + 1) * C_ + i2, (j + 1) * C_ + i)); T.append([UV(j, i), UV(j, i + 1), UV(j + 1, i + 1), UV(j + 1, i)])
    if out is not None:
        k = len(F) // 2 + C_ // 3; a, b, c, d = (P[q] for q in F[k])
        if (c - a).cross(d - b).dot(V(out((a + c) / 2))) < 0: flip = not flip
    if cap is not None:
        P.append(V(cap)); C.append(C[-1]); j = R_ - 1
        for i in range(C_): F.append((j * C_ + i, j * C_ + (i + 1) % C_, len(P) - 1)); T.append([UV(j, i), UV(j, i + 1), (UV(j, i)[0], UV(j, i)[1] + .5)])
    if base is not None:
        P.append(V(base)); C.append(C[0])
        for i in range(C_): F.append(((i + 1) % C_, i, len(P) - 1)); T.append([UV(0, i + 1), UV(0, i), (UV(0, i)[0], -.5)])
    if flip: F = [f[::-1] for f in F]; T = [t[::-1] for t in T]
    emit(s, m, P, F, T, C, crease)


def emit(s, m, P, F, T=None, C=None, crease=40):
    """Emit polygons with crease-split smooth normals."""
    m = mat(m)
    if m.ex.get('facet'): crease = 180
    if crease <= 0: return s.mesh(m, P, F, T, False, C)
    if crease >= 180: return s.mesh(m, P, F, T, True, C)
    lim = math.cos(math.radians(crease))
    N = []
    for f in F:
        a, b, c = P[f[0]], P[f[1]], P[f[2]]
        n = (c - a).cross(P[f[3]] - b) if len(f) == 4 else (b - a).cross(c - a)
        N.append(n)
    groups = {}
    out, oc, faces = [], [], []
    for f, n in zip(F, N):
        nn = n.normalized(); idx = []
        for i in f:
            g = groups.setdefault(i, [])
            for e in g:
                if e[1].dot(nn) > lim: idx.append(e[0]); break
            else:
                k = len(out); out.append(P[i]); g.append((k, nn)); idx.append(k)
                if C is not None: oc.append(C[i])
        faces.append(idx)
    return s.mesh(m, out, faces, T, True, oc if C is not None else None)


# ------------------------------------------------------------------ rock
def blade(s, m, base, axis, across, H, W, T, lod=0, sd=None, taper=.6, cut=.5, layers=None, dark=.55):
    """One fractured slab of layered rock, leaning along `axis`, W half-wide along `across`, T half-thick."""
    g = random.Random(R.random() if sd is None else sd)
    base = V(base); axis = V(axis).normalized(); t1 = V(across); t1 = (t1 - axis * t1.dot(axis)).normalized(); t2 = axis.cross(t1)
    K = (12, 8, 6)[lod]
    ang = [k / K * TAU + g.uniform(-.15, .15) for k in range(K)]
    prof = [g.uniform(.95, 1.2) if k % 2 == 0 else g.uniform(.68, .9) for k in range(K)]
    prof[0] = prof[K // 2] = 1.2
    sg = 1 if g.random() < .6 else -1; ct = g.uniform(.2, .45) * cut * 2
    top = [1 - ct * (.5 - .5 * sg * math.cos(a)) - g.uniform(0, .07) for a in ang]
    L = layers or (5, 3, 1)[lod]
    cuts = [0] + sorted(g.uniform(.12, .88) for _ in range(L - 1)) + [1]
    bow = g.uniform(-.07, .07)
    G, C = [], []
    for l in range(L):
        lay = [g.uniform(.88, 1.12) for _ in range(K)]; o1, o2 = g.uniform(-.08, .08) * W, g.uniform(-.18, .18) * T
        a0, a1 = cuts[l], cuts[l + 1]
        rings = [(a0, .93, .8), (lerp(a0, a1, .5), 1.0, 1), (a1, 1.07 if l < L - 1 else .88, 1.05)] if lod == 0 else [(a0, .95, .85), (a1, 1.05 if l < L - 1 else .9, 1)] if lod == 1 else [(a0, 1, .9), (a1, .9, 1)]
        for u, lip, sh in rings:
            c = base + axis * H * u + t1 * (bow * H * u * u + o1) + t2 * o2
            k_ = (1 - taper * u ** 1.2) * (1 + .3 * (1 - u) ** 4)
            row, cr = [], []
            for k in range(K):
                f = prof[k] * lay[k] * lip * k_
                row.append(c + (t1 * math.cos(ang[k]) * W + t2 * math.sin(ang[k]) * T) * f - axis * (1 - top[k]) * H * u * u)
                cr.append(lerp(dark, 1, min(1, u * 2.5)) * sh * (1 if k % 2 == 0 else .72))
            G.append(row); C.append(cr)
    cen = sum(G[-1], V()) / K
    mid = base + axis * H * .5
    skin(s, m, G, True, 28, C, cap=cen + axis * H * .015, out=lambda p: (p - (base + axis * (p - base).dot(axis))))


def crags(s, m, x, y, z, H, n=6, lean=(.3, 0), lod=0, sd=None, spread=1.0, wide=1.0):
    """A bundle of leaning slabs stacked like tilted strata."""
    g = random.Random(R.random() if sd is None else sd)
    main = V((lean[0], 0, lean[1])); L = main.length
    main = main.normalized() if L > 1e-4 else V((1, 0, 0)); side = V((-main.z, 0, main.x))
    o = V((x, y, z))
    for k in range(n + (2 if lod == 0 else 0)):
        small = k >= n; j = (k + 1) // 2 * (1 if k % 2 else -1)
        h = H if k == 0 else H * g.uniform(.5, .9) * (1 - abs(j) * .08)
        pos = main * (j * H * .1 * spread + g.uniform(-.03, .03) * H) + side * g.uniform(-.22, .22) * H * min(1, k / 2) * spread
        if small:
            a = g.uniform(0, TAU); pos = V((math.cos(a), 0, math.sin(a))) * H * g.uniform(.2, .3); h = H * g.uniform(.15, .3)
        ax = UP + main * (L + g.uniform(-.1, .12)) + side * g.uniform(-.12, .12) + pos / H * (.8 if small else .3)
        W = (h * g.uniform(.17, .26) + H * .03) * wide
        blade(s, m, o + pos - UP * H * .1, ax, side + main * g.uniform(-.5, .5), h * 1.1, W, W * g.uniform(.35, .55), lod if k < 4 else min(2, lod + 1))


def stack(s, m, x, y, z, r, h, prof=None, n=20, k=12, jag=.3, flute=.18, ledge=.08, sd=None, lean=(0, 0), top=None, crease=45, sq=1.0, yaw=0, dark=.6, arc=None):
    """A sculpted rock pillar: fluted sides, ledges and a broken crown. prof(t) scales r along the height."""
    sd = rnd(0, 90) if sd is None else sd
    prof = prof or (lambda t: (1 - .75 * t ** 1.1) * (1 + .4 * (1 - t) ** 4))
    G, C = [], []
    cy, sy = math.cos(yaw), math.sin(yaw)
    nf = max(3, int(n / 3))
    for j in range(k + 1):
        t = j / k; row, cr = [], []
        cx, cz = x + lean[0] * t * t, z + lean[1] * t * t
        band = math.floor(t * 5 + .3 * nz(sd, t)); bl = 1 + ledge * (cell(band * 1.7, sd) - .5) * 2
        for i in range(n):
            a = TAU * i / n; ca, sa = math.cos(a), math.sin(a)
            big = nz(ca * 1.2 + sd, t * 1.8, sa * 1.2)
            fl = abs(math.sin(a * nf * .5 + sd + nz(ca + sd, t * 2, sa) * 1.5))
            fine = nz(ca * 4 + sd, t * 7, sa * 4)
            q = r * prof(t) * bl * (1 + jag * big * 1.6 + flute * (fl - .6) * 2 + .08 * fine)
            yy = y + h * t
            if j == k and top is None: yy += h * .04 * fine
            px, pz = sa * q, ca * q * sq
            row.append(V((cx + px * cy + pz * sy, yy, cz - px * sy + pz * cy)))
            cr.append(lerp(dark, 1, min(1, t * 2)) * (.7 + .3 * fl) * (.9 + .2 * fine))
        G.append(row); C.append(cr)
    cen = sum(G[-1], V()) / n
    skin(s, m, G, True, crease, C, cap=cen + UP * (h * .03 if top is None else top), out=lambda p: V((p.x - x - lean[0] * .25, 0, p.z - z - lean[1] * .25)))
    return G[-1]


def cliff(s, m, path, h, depth=4.0, nu=None, nv=10, jag=1.0, flute=1.0, lean=.25, sd=0.0, crease=50, back=6.0, dark=.55, lod=1.0, shelf=.6, tint=None):
    """A sculpted cliff face along a polyline of base points. The face looks to the left of travel (out = (-dz, dx)).
    h: height or fn(u). The top rolls back `back` metres."""
    P = [V(p) for p in path]
    acc = [0.0]
    for a, b in zip(P, P[1:]): acc.append(acc[-1] + (b - a).length)
    L = acc[-1]; nu = nu or max(4, int(L / lod))
    H = h if callable(h) else (lambda u: h)

    def at(d):
        d = clamp(d, 0, L); i = 0
        while i < len(P) - 2 and acc[i + 1] < d: i += 1
        t = (d - acc[i]) / max(1e-6, acc[i + 1] - acc[i]); return P[i].lerp(P[i + 1], t)

    def nrm(d):
        e = max(1.0, L / nu * 2); t = at(d + e) - at(d - e); t.y = 0; t.normalize(); return V((-t.z, 0, t.x))
    cols_, rows = [], []
    for i in range(nu + 1):
        u = i / nu; d = u * L; b = at(d); o = nrm(d)
        hh = H(u) * (.8 + .4 * ridge(d * .08 + sd, 3.3, 1.1, 1, 3))
        col, cc = [], []
        for j in range(nv + 1):
            t = j / nv; yy = hh * t
            big = fbm(d * .07 + sd, yy * .06, sd, 1, 3)
            fl = ridge(d * .35 + sd, yy * .05, 5.0, 1, 3)
            band = math.floor((yy + big * 3) / 3.2); sh = (cell(band * 3.1, math.floor(d / 7) + sd) - .5) * shelf
            off = depth * (big * jag * 1.2 + (fl - .45) * flute) + sh * depth * .5 - lean * yy + depth * .8 * (1 - t) ** 5
            col.append(b + o * off + UP * (yy - (1.0 if j == 0 else 0)))
            c = lerp(dark, 1, min(1, t * 3)) * (.62 + .5 * clamp(fl))
            cc.append(c if tint is None else tint(col[-1], c))
        top = col[-1]
        col.append(top - o * back * .4 + UP * hh * .04); cc.append(cc[-1])
        col.append(top - o * back - UP * hh * .5); cc.append(cc[-1])
        cols_.append(col); rows.append(cc)
    G = [[cols_[i][j] for i in range(nu + 1)] for j in range(nv + 3)]
    C = [[rows[i][j] for i in range(nu + 1)] for j in range(nv + 3)]
    o = nrm(L * .5)
    # orientation from the first quad
    a, b, c = G[0][0], G[0][1], G[1][1]
    skin(s, m, G, False, crease, C, flip=(b - a).cross(c - a).dot(nrm(L / nu)) < 0)


def boulder(s, m, x, y, z, r, sc=(1, .75, 1), sub=3, sd=None, cuts=9, rough=.18, crease=35, yaw=None, sink=.3):
    """Chiselled boulder with crisp facets."""
    sd = rnd(0, 100) if sd is None else sd
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    g = random.Random(sd); o = V((sd * 1.3, sd * .7, sd * 2.1))
    planes = [(V((g.uniform(-1, 1), g.uniform(-.2, 1), g.uniform(-1, 1))).normalized(), g.uniform(.6, .88)) for _ in range(cuts)]
    P, C = [], []
    for v in bm.verts:
        p = v.co * (1 + rough * noise.fractal(v.co * 1.3 + o, .9, 2, 3))
        for n, d in planes:
            e = p.dot(n) - d
            if e > 0: p = p - n * e * .95
        p = p + v.co * rough * .25 * noise.noise(v.co * 5 + o)
        q = V((p.x * sc[0] * r, p.y * sc[1] * r, p.z * sc[2] * r))
        q.y = max(q.y, -sink * r * sc[1] * 1.5)
        P.append(q); C.append(.65 + .35 * clamp(v.co.y * .8 + .6))
    F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    with s.at(x, y, z, rnd(0, TAU) if yaw is None else yaw): emit(s, m, P, F, None, C, crease)


def scree(s, m, G, x, z, r, n, size=.3, sub=1):
    for _ in range(n):
        a, d = rnd(0, TAU), r * math.sqrt(R.random()); px, pz = x + math.sin(a) * d, z + math.cos(a) * d
        k = size * rnd(.4, 1.5)
        s.blob(m, px, G(px, pz) + k * .1, pz, k, (1.2, .7, 1), sub=sub, rough=.3, cuts=5, sm=False, yaw=rnd(0, 6))


def dead_tree(s, m, x, y, z, h=6, r=.35, sd=None, lean=(0, 0)):
    """A bleached, twisted dead tree with clawing roots."""
    g = random.Random(R.random() if sd is None else sd); b = V((x, y, z))
    w = V((g.uniform(-1, 1), 0, g.uniform(-1, 1))).normalized() * h * .12
    L = V((lean[0], 0, lean[1]))
    pts = [b - UP * .5, b + UP * h * .25 + w + L * .2, b + UP * h * .5 - w * .8 + L * .5, b + UP * h * .72 + w * .6 + L * .8, b + UP * h + L - w * .5]
    c = curve(pts, 4); N = len(c)
    s.tube(m, c, [r * (1.5 - 1.45 * (i / (N - 1)) ** .7) for i in range(N)], 9, wob=.15, twist=.25, rfn=lambda a, t, q: q * (1 + .22 * math.sin(a * 4)))
    for i in range(6):
        a = i * 1.05 + g.uniform(0, .5); d = V((math.sin(a), 0, math.cos(a))); e = r * g.uniform(3, 5)
        s.limb(m, [b + UP * r * 1.5, b + d * e * .4 + UP * r * .6, b + d * e * .75 + V((d.z, 0, -d.x)) * r, b + d * e - UP * .3], r * .5, r * .08, n=6, k=3)

    def arm(p, d, L, q, depth):
        side = d.cross(UP).normalized() if abs(d.y) < .95 else V((1, 0, 0))
        k1 = p + d * L * .35 + side * L * g.uniform(-.2, .2); k2 = p + d * L * .7 + UP * L * g.uniform(-.1, .25) - side * L * g.uniform(-.2, .2); e = p + d * L + UP * L * .2
        s.limb(m, [p, k1, k2, e], q, q * .15, n=6 if depth else 4, k=3, wob=.1)
        if depth:
            for f in (.4, .7):
                nd = (d + side * g.choice((-1, 1)) * .9 + UP * g.uniform(0, .6)).normalized()
                arm(p.lerp(e, f), nd, L * .5, q * .5, depth - 1)
    for i in range(5):
        a = i * 2.4 + g.uniform(0, 1); t = .35 + i * .11
        arm(c[int(t * (N - 1))], V((math.sin(a), g.uniform(.2, .8), math.cos(a))).normalized(), h * g.uniform(.3, .45) * (1.2 - t * .6), r * .4, 1)


# ------------------------------------------------------------------ masonry
def block(s, m, x, y, z, w, h, d, c=.04, yaw=0, rx=0, rz=0, back=False, bottom=False, j=0.0):
    """Cheap chamfered block standing on (x, y, z): 26 triangles, open underneath."""
    c = min(c, w * .3, h * .3, d * .3); X, Z = w / 2, d / 2
    def ring(ix, iz, yy): return [(-X + ix, yy, -Z + iz), (X - ix, yy, -Z + iz), (X - ix, yy, Z - iz), (-X + ix, yy, Z - iz)]
    def octo(yy):
        return [(-X + c, yy, -Z), (X - c, yy, -Z), (X, yy, -Z + c), (X, yy, Z - c), (X - c, yy, Z), (-X + c, yy, Z), (-X, yy, Z - c), (-X, yy, -Z + c)]
    A = octo(0); B = octo(h - c); T = ring(c, c, h)
    if j: T = [(p[0] + jit(j), p[1] + jit(j), p[2] + jit(j)) for p in T]; B = [(p[0], p[1] + jit(j * .5), p[2]) for p in B]
    P = A + B + T; F = []
    for i in range(8):
        if back and i == 0: continue
        k = (i + 1) % 8; F.append((k, i, 8 + i, 8 + k))
    tm = [16, 17, 17, 18, 18, 19, 19, 16]
    for i in range(8):
        k = (i + 1) % 8
        if back and i == 0: continue
        if tm[i] == tm[k]: F.append((8 + k, 8 + i, tm[i]))
        else: F.append((8 + k, 8 + i, tm[i], tm[k]))
    F.append((19, 18, 17, 16))
    if bottom: F.append(tuple(range(8)))
    with s.at(x, y, z, yaw, rx, rz): s.mesh(m, P, F)


def face_block(s, m, x, y, z, w, h, d=.08, c=.03):
    """A proud stone on a wall facing +Z, centred on (x, y), back at z. 10 triangles."""
    X, Y = w / 2, h / 2; c = min(c, X * .5, Y * .5)
    P = [(x - X, y - Y, z), (x + X, y - Y, z), (x + X, y + Y, z), (x - X, y + Y, z), (x - X + c, y - Y + c, z + d), (x + X - c, y - Y + c, z + d), (x + X - c, y + Y - c, z + d), (x - X + c, y + Y - c, z + d)]
    s.mesh(m, P, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])


def masonry(s, m, x0, x1, y0, y1, z=0, size=.5, cover=.3, d=.08, skip=None, top=None):
    """Courses of proud, uneven stones over a wall face looking toward +Z."""
    y = y0
    while y < y1 - size * .3:
        bh = size * rnd(.65, .95); x = x0 - rnd(0, size)
        while x < x1:
            bw = size * rnd(1.1, 2.2); a, b = max(x0, x), min(x1, x + bw); cx, cy = (a + b) / 2, y + bh / 2
            if b - a > size * .4 and R.random() < cover and not (skip and skip(cx, cy)) and not (top and cy + bh / 2 > top(cx)):
                face_block(s, m, cx, cy, z - .01, b - a - .03, bh - .03, d * rnd(.5, 1.6), min(.05, bh * .15))
            x += bw
        y += bh


def paving(s, m, x0, x1, z0, z1, y=0, size=1.0, gap=.03, lift=.03, skip=None, miss=0.0, tilt=.01, c=.04):
    """Individually laid flagstones."""
    z = z0
    while z < z1 - .1:
        dz = min(size * rnd(.7, 1.1), z1 - z); x = x0; first = True
        while x < x1 - .1:
            dx = min(size * (rnd(.4, 1) if first else rnd(.8, 1.6)), x1 - x); first = False
            cx, cz = x + dx / 2, z + dz / 2
            if not (skip and skip(cx, cz)) and R.random() >= miss:
                block(s, m, cx, y - .15, cz, dx - gap, .15 + rnd(-lift, lift) * .5 + lift * .5, dz - gap, c, rx=jit(tilt), rz=jit(tilt))
            x += dx
        z += dz


def spike(s, m, a, b, r, n=5, bend=None):
    a, b = V(a), V(b)
    if bend is None: s.tube(m, [a, a.lerp(b, .6), b], [r, r * .55, 0], n, cap=False, sm=False)
    else:
        c = curve([a, a.lerp(b, .5) + V(bend), b], 3); s.tube(m, c, [r * (1 - i / (len(c) - 1)) ** .8 for i in range(len(c))], n, cap=False, sm=False)


def prism(s, m, pts, y0, y1, top=True, bottom=False, k=1.0, sm=False):
    """Vertical extrusion of an XZ outline without bevels. k scales the top."""
    n = len(pts); cx = sum(p[0] for p in pts) / n; cz = sum(p[1] for p in pts) / n
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    if area < 0: pts = pts[::-1]
    P = [(p[0], y0, p[1]) for p in pts] + [(cx + (p[0] - cx) * k, y1, cz + (p[1] - cz) * k) for p in pts]
    F = [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)]
    if top: F.append(tuple(range(2 * n - 1, n - 1, -1)))
    if bottom: F.append(tuple(range(n)))
    s.mesh(m, P, F, sm=sm)


def plate(s, m, pts, d, x=0, y=0, z=0, yaw=0, rx=0, rz=0):
    """Unbevelled extrusion of an XY outline (may be concave)."""
    s.extrude(m, pts, d, x, y, z, yaw, rx, rz, b=0)


def decal_quad(s, m, pts, y, z=0):
    """Flat polygon in XY facing +Z."""
    s.mesh(m, [(p[0], p[1] + y, z) for p in pts], [tuple(range(len(pts)))])


def chunk(s, name, x, z, size=60, **ex):
    """Put far or bulky geometry into spatial chunks so the renderer can cull it."""
    return s.part(f'{name}_{int(math.floor(x / size))}_{int(math.floor(z / size))}'.replace('-', 'm'), **ex)
