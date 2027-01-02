"""Country building: thick thatch, hand-laid stone, soft cob walls, plank doors, wattle and garden planting."""
from craft import *
from wild import *
from arch import along

REED = ('reed', '#857868'); COB = ('render', '#d6bc8c'); FIELD = ('rubble', '#8c8478'); GREY = ('hewn', '#7e6c5a')


def sm(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


def nz(x, y, z=0.0): return noise.noise(V((x, y, z)))


# ------------------------------------------------------------------ thatch
def thatch_prof(u, bell=1.0):
    """Cross-section of a thatch: u 0 at the eave .. 1 at the ridge -> (x fraction, y fraction)."""
    a = u * pi / 2
    return cos(a) ** .8 * (1 - .1 * sin(pi * u) * bell) + .06 * bell * (1 - u) ** 4, sin(a) ** 1.15


def thatch_roof(m, W, L, eave, top, t=.6, front='gable', back='hip', over=.7, brows=(), mat=REED, seed=1, bell=1.0, sag=.15, fringe=1.0, step=.4, lean=0.0, moss=.5):
    """A deep, soft thatch with its ridge along local Z. W, L: wall footprint. eave, top: heights of the outer skin.
    Ends are 'gable' (a rolled verge overhanging the wall) or 'hip'. brows: [(z, side, lift, width)] raise the eave."""
    r = random.Random(seed); o = seed * 7.3
    hw = W / 2 + over * .75; H = top - eave
    zf = L / 2 + (over if front == 'gable' else over * .75); zb = -L / 2 - (over if back == 'gable' else over * .75)
    hipL = hw * 1.05

    prof = lambda u: thatch_prof(u, bell)

    def surf(z, u, s):
        """Outer skin point for side s (-1, 1)."""
        fx, fy = prof(u)
        k = 1.0; kx = 1.0
        for end, ze, sg in ((front, zf, 1), (back, zb, -1)):
            d = (ze - z) * sg
            if end == 'hip' and d < hipL:
                q = max(0, d) / hipL; k = min(k, (1 - (1 - q) ** 2.2) ** .6); kx = min(kx, .82 + .18 * sm(q * 2.5))
            if end == 'gable' and d < 1.2: k = min(k, 1 - .03 * (1 - d / 1.2))
        lift = 0.0
        for bz, bs, bl, bw in brows:
            if bs == s: lift += bl * math.exp(-((z - bz) / bw) ** 2)
        v = (z - zb) / (zf - zb)
        yy = eave + H * fy * k - sag * sin(pi * v) * u
        yy += lift * (1 - u) ** 1.6
        xx = s * hw * fx * kx * (1 - .06 * lift / max(H, 1) * (1 - u))
        xx += lean * u * u
        w = .13 * nz(xx * .5 + o, yy * .5, z * .5) + .04 * nz(xx * 2 + o, yy * 2, z * 2)
        return V((xx + s * w * fx, yy + w * .7, z))

    nzs = max(6, int((zf - zb) / step)); nu = 12
    zs = [zb + (zf - zb) * i / nzs for i in range(nzs + 1)]
    us = [(i / nu) ** 1.15 for i in range(nu + 1)]
    cols = [(-1, u) for u in us] + [(1, u) for u in us[-2::-1]]
    sc = MATS[mat[0]]['scale']
    # arc length for v
    arc = [0.0]; prev = surf(0, 0, 1)
    for u in us[1:]:
        p = surf(0, u, 1); arc.append(arc[-1] + (p - prev).length); prev = p
    G, UV, C = [], [], []
    for z in zs:
        row, ru, rc = [], [], []
        for j, (s, u) in enumerate(cols):
            p = surf(z, u, s); row.append(p[:])
            i = j if j <= nu else 2 * nu - j
            ru.append((z / sc * s, arc[i] / sc))
            n1 = nz(p.x * .35 + o, p.y * .35, p.z * .35); n2 = nz(p.x * 1.5, p.y * .4 + o, p.z * 1.5)
            k = (.78 + .25 * u) * (1 + .18 * n2)
            g = max(0, n1 - .05) * 2.2 * moss * (1 - u * .5)
            rc.append((k * (1 - .25 * g), k * (1 + .02 * g), k * (1 - .45 * g)))
        G.append(row); UV.append(ru); C.append(rc)
    m.use(*mat)
    # rows run along +z, columns from -x over the ridge to +x
    m.grid(G, UV, C, sharp=100, flip=True)

    def inner(z, u, s):
        p = surf(z, u, s); fx, fy = prof(u)
        return V((p.x - s * t * .9 * (fx ** .7), p.y - t * (.35 + .75 * fy) + .0, z))

    # underside
    sub = cols[::2] if len(cols) % 2 else cols
    G2 = [[inner(z, u, s)[:] for s, u in sub] for z in zs[::2] + ([zs[-1]] if nzs % 2 else [])]
    m.grid(G2, None, [[(.42,) * 3] * len(sub)] * len(G2), sharp=100)

    def roll(A, B, out, k0=1.0, n=4):
        """Rounded edge joining outer points A to inner points B, bulging along `out`."""
        rows, uvs, cs = [], [], []
        d = 0; ds = [0]
        for i in range(1, len(A)): d += (A[i] - A[i - 1]).length; ds.append(d)
        for q in range(n + 1):
            f = q / n; row, ru, rc = [], [], []
            for i, (a, b) in enumerate(zip(A, B)):
                th = (a - b).length; p = a.lerp(b, f) + out * (sin(pi * f) * th * .45)
                row.append(p[:]); ru.append((ds[i] / sc, -f * th * 1.4 / sc)); kk = k0 * (.85 - .4 * f); rc.append((kk, kk, kk))
            rows.append(row); uvs.append(ru); cs.append(rc)
        # pick winding so faces look along `out`
        R = np.array(rows); i = len(A) // 2
        fn = np.cross(R[0, i + 1] - R[0, i], R[n // 2, i] - R[0, i])
        ctr = np.array(A[i].lerp(B[i], .5)[:]) - np.array(out[:]) * .2
        flip = fn.dot(R[n // 2, i] - ctr) < 0
        m.grid(rows, uvs, cs, sharp=120, flip=flip)

    for s in (-1, 1):
        A = [surf(z, 0, s) for z in zs]; B = [inner(z, 0, s) for z in zs]
        roll(A, B, V((s * .5, -1, 0)).normalized())
    for end, ze, sg in ((front, zf, 1), (back, zb, -1)):
        A = [surf(ze, u, s) for s, u in cols]; B = [inner(ze, u, s) for s, u in cols]
        roll(A, B, V((0, -.3 if end == 'hip' else 0, sg)).normalized(), n=5)

    # shaggy fringes along the eaves and in loose courses up the flanks
    if fringe:
        u0, v0, u1, v1 = LEAF['thatchf']
        old = m.mat, m.tint; m.use('shag')
        mean = (.30, .235, .165); want = lin(mat[1]); m.tint = tuple(w / q for w, q in zip(want, mean))

        def strip(z0, z1, u, s, drop, k=.9, out=.05):
            n = 3; rows = [[], []]; uvs = [[], []]; cs = [[], []]; ns = [[], []]
            fl = r.random() < .5
            for i in range(n + 1):
                z = z0 + (z1 - z0) * i / n; a = surf(z, u, s); b = surf(z, min(.98, u + .08), s)
                dn = (a - b).normalized(); nn = V((s * abs(dn.y), abs(dn.x), 0)).normalized()
                top_ = a + nn * out - dn * .1; bot = a + dn * drop + nn * (out + .06) - UP * drop * .15
                uu = i / n; uu = 1 - uu if fl else uu
                for q, p, vv, kk in ((0, bot, v0, k * 1.05), (1, top_, v1, k * .8)):
                    rows[q].append(p[:]); uvs[q].append((u0 + (u1 - u0) * uu, vv)); cs[q].append((kk,) * 3); ns[q].append((nn + UP * .4).normalized()[:])
            m.grid(rows, uvs, cs, vn=ns)
        for s in (-1, 1):
            z = zb
            while z < zf - .3:
                w = r.uniform(1.1, 1.6); strip(z, min(zf, z + w), 0, s, r.uniform(.4, .6), .85, .12); z += w * .8
            for u in (.16, .32, .5, .68):
                z = zb + r.uniform(0, .8)
                while z < zf - .6:
                    w = r.uniform(1.0, 1.5)
                    if r.random() < .6 * fringe: strip(z, min(zf, z + w), u + r.uniform(-.05, .05), s, r.uniform(.5, .8), .95, .04)
                    z += w * .9
        for end, ze, sg in ((front, zf, 1), (back, zb, -1)):
            if end != 'gable': continue
            for i in range(0, len(cols) - 2, 2):
                (s0, a0), (s1, a1) = cols[i], cols[i + 2]
                p0, p1 = surf(ze, a0, s0), surf(ze, a1, s1); q0, q1 = inner(ze, a0, s0), inner(ze, a1, s1)
                o_ = V((0, 0, sg * t * .4)); dr = UP * r.uniform(.1, .22)
                A0, A1 = p0.lerp(q0, .55) + o_, p1.lerp(q1, .55) + o_
                B0, B1 = q0 + o_ * .6 - dr, q1 + o_ * .6 - dr
                nn = (0, .3, sg); ua = u0 + (u1 - u0) * r.uniform(0, .5); ub = ua + (u1 - u0) * .5
                m.grid([[B0[:], B1[:]], [A0[:], A1[:]]], [[(ua, v0), (ub, v0)], [(ua, v1), (ub, v1)]], [[(.8,) * 3] * 2, [(.7,) * 3] * 2], vn=[[nn] * 2] * 2)
        m.mat, m.tint = old
    return lambda z, u, s: surf(z, u, s)


def gable_wall(m, W, eave, top, z, t=.4, holes=(), inset=.25, y0=0.0, over=.5):
    """The wall that fills a gable end under thatch_roof, face at z looking +Z."""
    hw = W / 2; H = top - eave; P = [(-hw, y0), (hw, y0)]
    for i in range(0, 11):
        u = i / 10; fx, fy = thatch_prof(u)
        P.append((max(0, min(hw, (hw + over) * fx - inset)), eave + H * fy - inset))
    P += [(-x, y) for x, y in P[:1:-1] if x > 1e-3]
    m.extrude(P, t, z=z - t / 2, holes=holes)


# ------------------------------------------------------------------ stone and cob
def fieldstone(m, x, y, z, w, h, d, ry=0, k=1.0, mat=None):
    """One rough, rounded stone."""
    r = m.r; old = m.tint
    if mat: m.use(*mat); old = m.tint
    v = k * r.uniform(.82, 1.15); w_ = r.uniform(-.05, .05); m.tint = (old[0] * v * (1 + w_), old[1] * v, old[2] * v * (1 - w_))
    ch = m.box(x, y, z, w, h, d, bev=min(w, h, d) * .28, ry=ry + r.uniform(-4, 4), rz=r.uniform(-3, 3), taper=r.uniform(.85, 1.0))
    m.tint = old; return ch


def course(m, a, b, y, h, d=.3, rows=None, mat=('dressed', '#8a8276'), size=(.3, .6), out=.06):
    """Courses rubble facing from a to b (x, z), stones standing proud to the right of travel."""
    r = m.r; a, b = V((a[0], 0, a[1])), V((b[0], 0, b[1])); L = (b - a).length; dr = (b - a) / L; nn = V((-dr.z, 0, dr.x))
    ry = math.degrees(atan2(nn.x, nn.z)); rows = rows or max(1, round(h / .28)); m.use(*mat)
    for i in range(rows):
        s = -r.uniform(0, .2) if i % 2 else 0
        while s < L - .05:
            w = r.uniform(*size); s0, s1 = max(0, s), min(L, s + w); s += w
            if s1 - s0 < .1: continue
            hh = h / rows; p = a + dr * ((s0 + s1) / 2) + nn * (out - d / 2 + r.uniform(-.02, .03))
            fieldstone(m, p.x, y + i * hh, p.z, s1 - s0 - .02, hh * r.uniform(.85, 1.0), d, ry)


def arch_stones(m, x, y, r, w=.32, d=.3, n=9, jamb=0.0, mat=('dressed', '#8a8276'), z=0.0, kind='round'):
    """Rough voussoirs and jamb stones around an opening springing at y."""
    rr = m.r; m.use(*mat); base = m.tint
    A = arch_pts(r, y, kind, n); B = arch_pts(r + w, y, kind, n)
    if kind not in ('round', 'seg', 'ell'): B = [(px * (r + w) / r, y + (py - y) * (r + w * .8) / r) for px, py in A]
    for i in range(len(A) - 1):
        e = rr.uniform(.8, 1.3)
        q = [A[i], tuple(np.add(A[i], np.subtract(B[i], A[i]) * e)), tuple(np.add(A[i + 1], np.subtract(B[i + 1], A[i + 1]) * e)), A[i + 1]]
        c = np.mean(q, 0); q = [tuple(c + (np.array(p) - c) * .94) for p in q]
        v = rr.uniform(.78, 1.15); m.tint = tuple(t * v for t in base)
        dd = d * rr.uniform(.85, 1.15); m.extrude([(x + px, py) for px, py in q], dd, z=z, bev=.05)
    m.tint = base
    if jamb:
        k = max(1, round(jamb / .36))
        for s in (-1, 1):
            for i in range(k):
                ww = w * (1.25 if (i + (s > 0)) % 2 else .9)
                fieldstone(m, x + s * (r + ww / 2), y - jamb + i * jamb / k, z, ww, jamb / k - .015, d)


def cob_wall(m, x0, x1, y0, y1, z=0.0, amp=.04, step=.5, seed=0, batter=0.0, holes=()):
    """A softly uneven wall face looking +Z. holes: [(x0, y0, x1, y1)] left open."""
    nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))
    P = lambda i, j: (x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)
    def pt(i, j):
        x, y = P(i, j); e = min(i, nx - i) > 0
        return (x, y, z + (amp * nz(x * .8 + seed, y * .8, seed) if e else 0) - batter * (y - y0))
    G = [[pt(i, j) for i in range(nx + 1)] for j in range(ny + 1)]
    if not holes: return m.grid(G, sharp=80)
    for j in range(ny):
        for i in range(nx):
            cx, cy = (G[j][i][0] + G[j][i + 1][0]) / 2, (G[j][i][1] + G[j + 1][i][1]) / 2
            if any(a < cx < c and b < cy < d for a, b, c, d in holes): continue
            m.grid([[G[j][i], G[j][i + 1]], [G[j + 1][i], G[j + 1][i + 1]]], sharp=80)


def casement(m, x, y, w=.7, h=1.0, kind='round', lit=False, trim=('hewn', '#6a5440'), sill=('dressed', '#8a8276'), box=False, depth=.0, hood=False):
    """A small deep-set cottage window on a wall face."""
    P = hole(x, y, w, h, kind, 8)
    m.use('matte', '#1e1a16'); pane(m, grow_poly(P, .04), .012 + depth, mat='matte', tint='#1a1612')
    pane(m, P, .025 + depth, 'quarrylit' if lit else 'quarry', 'decolit' if lit else 'deco', .7 if lit else 1.0)
    m.use(*trim); frame(m, P, .1, .14 + depth, steps=2)
    m.box(x, y, .05 + depth, .045, h - .02, .05, bev=0); m.box(x, y + h * .5, .05 + depth, w, .045, .05, bev=0)
    m.use(*sill); m.box(x, y - .2, .08 + depth, w + .4, .13, .3, bev=.03)
    if hood:
        m.use(*trim); m.box(x, y + h + .08, .1 + depth, w + .5, .14, .26, bev=.02)
    if box: windowbox(m, x, y - .22, w + .2, depth)


def windowbox(m, x, y, w=1.0, z=0.0, seed=None):
    r = random.Random(seed if seed is not None else m.r.random())
    m.use('hewn', '#6e5640'); m.box(x, y - .26, z + .2, w, .24, .3, bev=.02)
    for s in (-1, 1): m.beam((x + s * w * .35, y - .5, z + .02), (x + s * w * .35, y - .26, z + .3), .05, bev=0)
    m.use('leaf')
    n = max(2, round(w / .4))
    for i in range(n):
        px = x + (i + .5) / n * w - w / 2
        m.card((px, y + .08, z + .24), (.32, 0, r.uniform(-.1, .1)), (0, .24, .12), 'bloom', nfix=(0, .7, .7), shade=1.1, shade0=.7)
        m.card((px, y + .1, z + .22), (.3, 0, 0), (0, .08, .25), 'bloom', nfix=(0, 1, .2), shade=1.05)


def plank_door(m, w, h, t=.09, kind='round', col='#9a6a40', side=1, studs=True):
    """A ledged door of separate boards with strap hinges, hinged at the origin."""
    r = m.r
    with m.at(sc=(side, 1, 1)):
        O = hole(w / 2, 0, w, h, kind, 16) if kind != 'flat' else [(0, 0), (w, 0), (w, h), (0, h)]
        top = [p for p in O if p[1] > .01]; spring = min(p[1] for p in top)
        def yat(x):
            best = spring
            S = sorted(top)
            for (xa, ya), (xb, yb) in zip(S, S[1:]):
                if xa - 1e-6 <= x <= xb + 1e-6 and xb > xa: best = max(best, ya + (yb - ya) * (x - xa) / (xb - xa))
            return best
        n = max(4, round(w / .24))
        m.use('hewn', mulc(col, .4)); m.extrude([(px * .99 + w * .005, py * .995) for px, py in O], t * .6)
        for i in range(n):
            a, b = w * i / n + .006, w * (i + 1) / n - .006
            xs = np.linspace(b, a, 4)
            m.use('hewn', mulc(col, r.uniform(.82, 1.15)))
            m.extrude([(a, .01), (b, .01)] + [(q, yat(q) - .01) for q in xs], t * r.uniform(.9, 1.05), bev=.012, grain=1)
        for f in (1, -1):
            z = f * (t / 2 + .012)
            if f < 0:
                m.use('hewn', mulc(col, .8))
                for yy in (.4, spring - .35): m.box(w / 2, yy, z - .02, w - .1, .16, .05, bev=.01)
            else:
                m.use(*IRON)
                for yy in (.45, spring - .3):
                    m.extrude([(0, yy - .06), (w * .7, yy - .03), (w * .8, yy), (w * .7, yy + .03), (0, yy + .06)], .02, z=z)
                    if studs:
                        for i in range(n):
                            if (i + .5) / n < .75: bolt(m, w * (i + .5) / n, yy, z + .01, .022)
                m.box(w - .2, 1.0, z, .1, .2, .02, bev=0); m.torus(w - .2, 1.02, z + .03, .08, .014, 12, 4, rx=90)


def croft_door(B, name, w, h, swing=-100, **k):
    root = B.prop(name, ao=0, swing=swing)
    plank_door(B.sub(root, 'l', (-w / 2, 0, 0), swing=swing), w, h, **k)
    return root


def chimney(m, x, y, z, h, w=.9, mat=('rubble', '#8a8276'), lean=(.15, 0), pot=True):
    """A crooked stone stack. Returns the top."""
    n = max(2, int(h / .8)); m.use(*mat)
    G = []; K = 12
    for i in range(n + 1):
        t = i / n; s = w / 2 * (1 - .2 * t); cx, cz = x + lean[0] * t * t, z + lean[1] * t * t
        G.append([(cx + s * math.copysign(abs(sin(a)) ** .5, sin(a)), y + h * t, cz + s * math.copysign(abs(cos(a)) ** .5, cos(a))) for a in [2 * pi * j / K + pi / 4 for j in range(K + 1)]])
    sc = MATS[mat[0]]['scale']
    m.grid(G, [[(j / K * 4 * w / sc, h * i / n / sc) for j in range(K + 1)] for i in range(n + 1)], [[(1 - .5 * sm((i / n - .7) / .3),) * 3] * (K + 1) for i in range(n + 1)], wrap=True, sharp=50)
    tx, tz, ty = x + lean[0], z + lean[1], y + h
    m.use('dressed', '#7a746c'); m.box(tx, ty - .1, tz, w * 1.05, .18, w * 1.05, bev=.04)
    if pot:
        m.use('matte', '#8a5a44'); m.lathe([(.24, 0), (.2, .45), (.25, .5), (.25, .58), (.17, .58), (.15, .3)], tx, ty + .08, tz, 10, cols=[1, .9, .7, .5, .3, .1])
        return (tx, ty + .7, tz)
    return (tx, ty + .1, tz)


# ------------------------------------------------------------------ garden
def wattle(m, pts, h=.8, H=None, seed=1):
    """A woven hurdle fence."""
    r = random.Random(seed); H = H or (lambda x, z: 0)
    P = [V((x, 0, z)) for x, z in pts]; path = []
    for a, b in zip(P, P[1:]):
        n = max(1, round((b - a).length / .6)); path += [a.lerp(b, i / n) for i in range(n)]
    path.append(P[-1])
    m.use('hewn', '#6a5844')
    for p in path: m.rod((p.x, H(p.x, p.z) - .2, p.z), (p.x + r.uniform(-.04, .04), H(p.x, p.z) + h + r.uniform(.05, .15), p.z), .04, 5, r2=.03)
    rows = int(h / .11)
    for k in range(rows):
        m.use('hewn', mulc('#7a6448', r.uniform(.75, 1.1))); Q = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); s = V((-d.z, 0, d.x)) * (.045 if (i + k) % 2 else -.045)
            Q.append((p.x + s.x, H(p.x, p.z) + .12 + k * .1 + r.uniform(-.015, .015), p.z + s.z))
        m.tube(Q, .035, 3, cap=False)


def drystone(m, pts, h=.8, d=.6, H=None, seed=2, mat=('rubble', '#8a8478')):
    """A dry-stone wall with coping stones on edge."""
    r = random.Random(seed); H = H or (lambda x, z: 0)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        a, b = V((x0, 0, z0)), V((x1, 0, z1)); L = (b - a).length; dr = (b - a) / L; s = V((-dr.z, 0, dr.x)); n = max(1, round(L / .8))
        G, UV = [], []; sc = MATS[mat[0]]['scale']
        for i in range(n + 1):
            p = a.lerp(b, i / n); y = H(p.x, p.z); hh = h * (1 + .08 * nz(p.x, p.z, seed))
            G.append([(p + s * o + UP * (y + q))[:] for o, q in ((d / 2, -.3), (d * .4, hh * .6), (d * .3, hh), (-d * .3, hh), (-d * .4, hh * .6), (-d / 2, -.3))])
            UV.append([(L * i / n / sc, v / sc) for v in (0, hh * .6 + .3, hh + .3, hh + .3 + d * .6, hh * 1.4 + .3 + d * .6, hh * 2 + .6 + d * .6)])
        m.use(*mat); m.grid(G, UV, sharp=50, flip=True)
        for e, sg in ((G[0], 1), (G[-1], -1)):
            m.tris(e, [tuple(range(6)) if sg > 0 else tuple(range(6))[::-1]])
        m.use('dressed', mat[1]); ry = math.degrees(atan2(s.x, s.z)); q = 0
        while q < L:
            p = a + dr * (q / L); m.box(p.x, H(p.x, p.z) + h - .05, p.z, .16, r.uniform(.2, .3), d * .62, bev=0, ry=ry, rz=r.uniform(8, 20), skip='y'); q += .2


def bed(m, x, z, rx, rz, n=8, kinds=('lupin', 'daisy'), s=1.0, y=0.0, seed=None, ry=0):
    """A clump of garden flowers."""
    r = random.Random(seed if seed is not None else m.r.random())
    with m.at(x, y, z, ry):
        m.use('leaf')
        for i in range(n):
            a = r.uniform(0, 6.28); d = sqrt(r.random()); px, pz = cos(a) * rx * d, sin(a) * rz * d; k = r.choice(kinds); q = s * r.uniform(.7, 1.15)
            w, h = {'lupin': (1.0, 1.2), 'daisy': (.9, .7), 'bloom': (.9, .8), 'grass': (.9, .6), 'reeds': (1, 1.5)}.get(k, (1, 1))
            for j in range(2):
                b = r.uniform(0, 3.14) + j * 1.57; ax = V((cos(b), 0, sin(b))) * w * q / 2
                lift = h * q / 2 - (.1 if k == 'bloom' else .03)
                m.card((px, lift, pz), ax, (0, h * q / 2, 0), k, shade=1.1, shade0=.6, nfix=(cos(b + 1.57) * .3, 1, sin(b + 1.57) * .3))


def climber(m, x, y, w, h, kind='roses', z=.12):
    """Climbing growth on a wall face."""
    m.use('leaf')
    m.card((x, y + h / 2, z), (w / 2, 0, 0), (0, h / 2, .05), kind, nfix=(0, .4, 1), shade=1.05, shade0=.75, n=2, bend=.08)
    m.card((x + w * .1, y + h * .45, z + .12), (w * .4, 0, .12), (0, h * .42, .1), kind, nfix=(.2, .4, 1), shade=1.1, shade0=.8)


def well(m, seed=3):
    """A stone well with a little roof and windlass."""
    r = random.Random(seed)
    m.use('rubble', '#8a8478'); m.lathe([(1.0, -.2), (.95, .8), (1.02, .82), (1.02, .95), (.72, .95), (.7, .2)], n=16, cols=[.7, 1, 1.1, 1.1, 1, .3])
    m.use('gloss', '#1c2422'); m.lathe([(.72, .3), (0, .3)], n=12)
    m.use('hewn', '#6e5a46')
    for s in (-1, 1): hewn(m, (s * .95, 0, 0), (s * .95, 2.5, 0), .16, bev=.02)
    m.rod((-1.1, 1.5, 0), (1.2, 1.5, 0), .08, 8)
    m.use('rope'); m.rod((-.3, 1.5, 0), (.3, 1.5, 0), .11, 8); m.rod((0, 1.5, .1), (0, 1.25, .1), .015, 4, cap=False)
    m.use(*IRON); m.beam((1.2, 1.5, 0), (1.2, 1.2, .15), .04, bev=0); m.rod((1.2, 1.2, .15), (1.4, 1.2, .15), .025, 5)
    with m.at(0, .75, .1): keg(m, .18, .36, '#7a5a3c', 10, 2)
    with m.at(0, 0, 0, 90): thatch_roof(m, 1.9, 2.3, 2.3, 3.5, .25, 'gable', 'gable', .3, seed=seed, fringe=.5, step=.6, sag=.05)


def logpile(m, w=2.0, h=1.1, d=.8, seed=4):
    r = random.Random(seed); y = .12; row = 0
    while y < h:
        x = -w / 2 + (row % 2) * .1
        while x < w / 2 - .1:
            q = r.uniform(.1, .15); L = d * r.uniform(.9, 1.1)
            m.use('oakbark', r.uniform(.8, 1.1)); m.rod((x + q, y, -L / 2), (x + q, y, L / 2), q, 6, cap=False)
            m.decal('endgrain', x + q, y, L / 2, q * 2, q * 2, rz=r.uniform(0, 360), tint=r.uniform(.7, 1))
            x += q * 2
        y += .22; row += 1


def flagpath(m, pts, w=1.8, y=.03, mat=('crazy2', '#9a9080'), seed=5, H=None):
    """A ribbon of crazy paving whose edges sink into the turf."""
    P = spline([(x, 0, z) for x, z in pts], 6); H = H or (lambda x, z: 0)
    G, C = [], []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); s = V((d.z, 0, -d.x))
        row, rc = [], []
        for f in (-1.15, -.8, 0, .8, 1.15):
            ww = w / 2 * (1 + .18 * nz(p.x * .5 + f, p.z * .5, seed)); q = p + s * f * ww
            row.append((q.x, H(q.x, q.z) + (y if abs(f) < 1 else -.12), q.z)); k = 1 if abs(f) < .5 else .85; rc.append((k, k, k))
        G.append(row); C.append(rc)
    m.use(*mat)
    R = np.array(G); fn = np.cross(R[0, 1] - R[0, 0], R[1, 0] - R[0, 0])
    old = m.flags; m.flags = NO_OCC
    m.grid(G, None, C, sharp=80, flip=fn[1] < 0); m.flags = old


def goldwillow(m, seed, H=10, R=.9, W=5.0):
    """A broad weeping willow in autumn gold."""
    r = random.Random(seed); m.use('oakbark', (1.05, 1.0, .95))
    path = spline([(0, -.6, 0), (.15, 1.2, 0), (-.15, 2.6, .15), (.2, H * .4, 0)], 3)
    bole(m, path, [R * (1.1 - .35 * i / len(path)) for i in range(len(path))], n=18, seed=seed, furrows=6, depth=.12, roots=6, reach=.7, rootH=.9, twist=.2, rough=.12)
    tips = []
    for k in range(7):
        a = k * 2 * pi / 7 + r.uniform(-.2, .2); d = dirv(a); o = path[-1] - UP * .4
        reach = W * r.uniform(.7, 1.1); hi = H * r.uniform(.72, 1.0)
        pts = spline([o, o + d * reach * .3 + UP * (hi - o.y) * .6, d * reach * .7 + UP * hi, d * reach + UP * (hi - 1.0)], 3)
        limb(m, pts, R * .45, R * .1, 7, .1); tips.append((pts, a))
        for j in (-1, 1):
            b = pts[6]; e = dirv(a + j * .45) * reach * .95 + UP * (hi - r.uniform(.6, 1.6))
            sub = spline([b, b.lerp(e, .5) + UP * .8, e], 3); limb(m, sub, R * .2, R * .06, 5); tips.append((sub, a + j * .45))
    c = V((0, H * .55, 0)); m.use('leaf', (.92, .95, .9))
    nf = lambda q: ((q - c) * V((1, 1.3, 1))).normalized()
    for ti, (pts, a) in enumerate(tips):
        gap = r.random() < .25
        for u in (.5, .75, 1.0):
            p = pts[int(u * (len(pts) - 1))]; out = V((p.x, 0, p.z)).normalized()
            puff(m, p + UP * .2, 1.6, 'goldmass', nf, .6 + .45 * u, out + UP * .9 + rvec(r, .4), r, sq=.8)
            for i in range((1 if gap else 3) if u > .6 else 2):
                q = p + rvec(r, 1.0) * V((1, .5, 1)) + out * .4 + UP * .5
                L = min(q.y - r.uniform(1.2, 3.4), r.uniform(2.5, 6.5) * (.6 + .4 * u)); side = perp(out + rvec(r, .7)); k = (.55 + .55 * u) * r.uniform(.85, 1.12)
                m.card(q - UP * L / 2 + out * .3, side * r.uniform(.9, 1.4), UP * L / 2 - out * .3, 'willow', center=c - UP, shade=k, shade0=k * .8, n=3, bend=.15)
    for i in range(6): puff(m, c + dirv(i, .9) * 2.5 + UP * 1.5, 2.4, 'goldmass', nf, 1.0, dirv(i, .8), r)
