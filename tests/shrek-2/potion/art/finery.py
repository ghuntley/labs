"""Finer joinery and dressing: tooled books, stoppered phials, laid stone, heavy drapery, carved panels and gothic work."""
from parlour import *

SPINEC = ['#7a2a24', '#8a3a2a', '#5a1e22', '#2e4a6a', '#34506a', '#26384e', '#3a5a34', '#4a6a3a', '#2a4434', '#8a5a2a', '#a07a40', '#6a4426',
          '#5a2e4a', '#7a3a5a', '#4a3a6a', '#b08a48', '#c0a878', '#3a2a20', '#a04a30', '#2e5a5a', '#9a6a2a', '#6a2a3a', '#445a7a', '#7a6a3a']


def sub_uv(name, u=0.0, v=0.0, du=1.0, dv=1.0):
    u0, v0, u1, v1 = atlas(name)[0]
    return (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, u0 + (u1 - u0) * (u + du), v0 + (v1 - v0) * (v + dv))


def face(m, pts, uv, k=1.0, n=None):
    """One textured quad (bottom left, bottom right, top right, top left)."""
    u0, v0, u1, v1 = uv
    P = np.array([[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]], float)
    T = np.array([[(u0, v0), (u1, v0), (u1, v1)], [(u0, v0), (u1, v1), (u0, v1)]])
    N = np.broadcast_to(np.array(n, float) if n is not None else nrm(np.cross(P[0, 1] - P[0, 0], P[0, 2] - P[0, 0])), P.shape)
    return m.emit(P, N, T, np.full(P.shape, k) if np.isscalar(k) else np.broadcast_to(np.array(k), P.shape))


# ------------------------------------------------------------------ books
def volume(m, x, y, z, w, h, d, i, lean=0.0, k=1.0, sides=True, top=True):
    """A standing book, spine toward +Z at z. Everything samples the relief atlas, so a library is one draw."""
    uv = DECO3[f'sp{i % 24}']; edge = sub_uv(f'sp{i % 24}', .3, .4, .02, .02); pg = DECO3['leaves']
    with m.at(x, y, z, rz=lean):
        a, b = -w / 2, w / 2; bulge = min(.012, w * .2)
        face(m, [(a, 0, -bulge), (0, 0, 0), (0, h, 0), (a, h, -bulge)], sub_uv(f'sp{i % 24}', 0, 0, .5, 1), k)
        face(m, [(0, 0, 0), (b, 0, -bulge), (b, h, -bulge), (0, h, 0)], sub_uv(f'sp{i % 24}', .5, 0, .5, 1), k)
        if sides:
            face(m, [(b, 0, -bulge), (b, 0, -d), (b, h, -d), (b, h, -bulge)], edge, k * .7)
            face(m, [(a, 0, -d), (a, 0, -bulge), (a, h, -bulge), (a, h, -d)], edge, k * .7)
        if top: face(m, [(a, h - .004, -bulge), (b, h - .004, -bulge), (b, h - .004, -d), (a, h - .004, -d)], pg, k * .8)


def lying(m, x, y, z, w, t, d, i, ry=0.0, k=1.0, cover=None):
    """A book lying flat, spine toward +Z."""
    n = f'sp{i % 24}'; u0, v0, u1, v1 = DECO3[n]; edge = sub_uv(n, .3, .4, .02, .02); pg = DECO3['leaves']
    old = m.mat, m.tint; m.use('deco3')
    with m.at(x, y, z, ry):
        a, b, f, r = -w / 2, w / 2, d / 2, -d / 2
        P = np.array([[(a, 0, f), (b, 0, f), (b, t, f)], [(a, 0, f), (b, t, f), (a, t, f)]])
        T = np.array([[(u1, v0), (u1, v1), (u0, v1)], [(u1, v0), (u0, v1), (u0, v0)]])
        m.emit(P, np.broadcast_to([0, 0, 1.], P.shape), T, np.full(P.shape, k))
        face(m, [(a, t, f), (b, t, f), (b, t, r), (a, t, r)], DECO3[cover] if cover else edge, k * .9)
        face(m, [(b, 0, f), (b, 0, r), (b, t, r), (b, t, f)], pg, k * .85); face(m, [(a, 0, r), (a, 0, f), (a, t, f), (a, t, r)], pg, k * .85)
        face(m, [(b, 0, r), (a, 0, r), (a, t, r), (b, t, r)], pg, k * .8)
    m.mat, m.tint = old


def heap(m, x, y, z, n=4, s=1.0, cover=True):
    r = m.r
    for j in range(n):
        t = r.uniform(.04, .075) * s; w = r.uniform(.28, .36) * s
        lying(m, x + r.uniform(-.02, .02), y, z + r.uniform(-.02, .02), w, t, w * .75, r.randrange(24), r.uniform(-30, 30), 1.0, f'bk{r.randrange(4)}' if cover and j == n - 1 else None); y += t
    return y


def library(m, x0, x1, y, z, h=.34, d=.22, k=1.0, loose=.08, pick=None):
    """A shelf of real books: matched sets, odd volumes, the odd lying stack or leaning one."""
    r = m.r; old = m.mat, m.tint, m.flags; m.use('deco3'); m.flags = NO_OCC
    x = x0 + .01; pick = pick or (lambda: r.randrange(24))
    while x < x1 - .05:
        q = r.random()
        if q < loose * .5 and x1 - x > .4:
            yy = y
            for j in range(r.randint(2, 4)):
                t = r.uniform(.04, .06); lying(m, x + .17, yy, z - d / 2, r.uniform(.26, .31), t, d, pick(), r.uniform(-6, 6), k); yy += t
            x += .35; continue
        if q < loose and x1 - x > .5 and x > x0 + .1:
            hh = h * .85; volume(m, x + .17, y, z - .01, .05, hh, d, pick(), 20, k); x += .24 + r.uniform(0, .06); continue
        i = pick(); w = r.uniform(.035, .075); hh = h * r.uniform(.72, 1.0); n = r.randint(2, 6) if r.random() < .35 else 1
        for j in range(n):
            if x + w > x1: break
            volume(m, x + w / 2, y, z + r.uniform(-.02, .005), w - .002, hh, d, i, 0, k * r.uniform(.85, 1.1), sides=(j == 0 or j == n - 1)); x += w
    m.mat, m.tint, m.flags = old


def far_library(m, x0, x1, y, z, h=.36, k=.9):
    """A shelf of books drawn from the atlas, cropped to fit."""
    r = m.r; old = m.mat, m.tint, m.flags; m.use('deco3'); m.flags = NO_OCC
    L = h * 4.8; x = x0
    while x < x1 - .05:
        w = min(x1 - x, L * r.uniform(.5, 1)); f = w / L; o = r.uniform(0, 1 - f)
        uv = sub_uv(r.choice(('row0', 'row1')), o, 0, f, 1)
        if r.random() < .5: uv = (uv[2], uv[1], uv[0], uv[3])
        face(m, [(x, y, z), (x + w, y, z), (x + w, y + h, z), (x, y + h, z)], uv, k); x += w
    m.mat, m.tint, m.flags = old


def carved(m, name, x, y, z, w, h=None, tint='#c8c0b8', gain=1.0):
    """A carved panel from the relief atlas, tinted to match its joinery."""
    c = tuple(v / .55 * gain for v in lin(tint)); m.decal(name, x, y, z, w, h, tint=tuple(min(1.9, v) for v in c))


# ------------------------------------------------------------------ phials
PHIALS = [  # profile (r, y) in units of height, fill
    ([(.1, 0), (.22, .06), (.28, .18), (.27, .3), (.19, .41), (.08, .5), (.055, .6), (.05, .9)], .3),
    ([(.15, 0), (.17, .04), (.17, .46), (.14, .56), (.07, .65), (.06, .9)], .42),
    ([(.26, 0), (.28, .04), (.17, .32), (.08, .58), (.055, .9)], .3),
    ([(.2, 0), (.24, .05), (.25, .5), (.22, .62), (.16, .68), (.16, .76)], .5),
    ([(.08, 0), (.14, .12), (.17, .28), (.14, .42), (.07, .58), (.045, .72), (.04, .92)], .4),
    ([(.1, 0), (.24, .1), (.3, .22), (.25, .33), (.12, .43), (.06, .55), (.05, .9)], .3),
    ([(.09, 0), (.1, .03), (.1, .66), (.07, .76), (.055, .92)], .55),
    ([(.16, 0), (.3, .07), (.35, .18), (.3, .3), (.16, .39), (.09, .46), (.085, .6)], .26),
]


def phial(m, x=0, y=0, z=0, h=.4, c='#ffffff', kind=0, n=10, g=1.0, label=None, lo=False):
    """One-draw bottle for the phial shader. g scales its glow."""
    P, f = PHIALS[kind % len(PHIALS)]
    if lo:
        w = max(P); P = [P[0], w if w[1] > .1 else (w[0], .2), P[-2], P[-1]]
    def rat(t):
        for (r0, y0), (r1, y1) in zip(P, P[1:]):
            if y0 <= t <= y1: return r0 + (r1 - r0) * (t - y0) / max(y1 - y0, 1e-6)
        return P[-1][0]
    col = lin(c); mx = max(col); col = tuple(v / mx * g for v in col)
    old = m.mat, m.tint; m.use('phial', col)
    def band(Q, zone, v0, v1):
        ch = m.lathe([(r * h, t * h) for r, t in Q], x, y, z, n, sharp=75)
        if ch is not None:
            # recover height along the bottle from the lathe's own frame
            inv = np.linalg.inv(npm(m.stack[-1])); Y = (ch.P @ inv[:3, :3].T + inv[:3, 3])[..., 1]
            ch.UV = np.stack([np.full(Y.shape, zone), np.clip(((Y - y) / h - v0) / max(v1 - v0, 1e-6), 0, 1)], -1)
    low = [p for p in P if p[1] < f - .02] + [(rat(f), f)]; high = [(rat(f), f)] + [p for p in P if p[1] > f + .02]
    band(low, 0.0, 0, f); band(high, .5, f, 1)
    tr, ty = P[-1]; band([(tr * .85, ty - .02), (tr * 1.1, ty + .09), (0, ty + .09)], 1.0, ty, ty + .1)
    m.mat, m.tint = old
    if label is not None:
        t0, t1 = f * .25, f * .8; u0, v0, u1, v1 = DECO3[f'tag{label % 8}']
        m.use('deco3', .8); K = 4
        G = [[(x + (rat(t) * h + .004) * sin(a), y + t * h, z + (rat(t) * h + .004) * cos(a)) for a in np.linspace(-.9, .9, K + 1)] for t in (t0, t1)]
        m.grid(G, [[(u0 + (u1 - u0) * j / K, v) for j in range(K + 1)] for v in (v0, v1)]); m.mat, m.tint = old


# ------------------------------------------------------------------ stone
def block_(m, x, y, w, h, d, k=1.0, rough=.03, z=0.0, fine=True):
    """A rough-dressed stone whose face stands d proud of the wall plane z, looking +Z."""
    r = m.r; b = min(w, h) * r.uniform(.12, .22)
    j = lambda s=1: r.uniform(-rough, rough) * s
    xs = [x - w / 2, x - w / 2 + b, x, x + w / 2 - b, x + w / 2] if fine else [x - w / 2, x - w / 2 + b, x + w / 2 - b, x + w / 2]
    ys = [y, y + b, y + h - b, y + h]
    G, C = [], []; tone = k * r.uniform(.82, 1.14); warm = r.uniform(-.05, .05); tilt = j()
    for i, yy in enumerate(ys):
        row, rc = [], []
        for q, xx in enumerate(xs):
            rim = i in (0, 3) or q in (0, len(xs) - 1)
            zz = z + (-.02 if rim else d + j(.6) + tilt * (xx - x) / w)
            row.append((xx + j(.5), yy + j(.4), zz)); t = tone * (.62 if rim else 1.0 + .06 * (i - 1.5)); rc.append((t * (1 + warm), t, t * (1 - warm)))
        G.append(row); C.append(rc)
    return m.grid(G, None, C, sharp=70)


def laid(m, x0, x1, y0, y1, course=.32, size=(.35, .75), d=.06, skip=None, fine=True, k=1.0):
    """Coursed rubble across a wall face. skip(x, y) leaves stones out."""
    r = m.r; y = y0
    while y < y1 - .08:
        hh = min(y1 - y, course * r.uniform(.75, 1.3))
        if y1 - y - hh < course * .5: hh = y1 - y
        x = x0 - r.uniform(0, size[0])
        while x < x1 - .05:
            w = r.uniform(*size); a, b = max(x0, x), min(x1, x + w); x += w
            if b - a < .1 or (skip and skip((a + b) / 2, y + hh / 2)): continue
            if hh > .3 and r.random() < .15 and b - a > .4:
                s = hh * r.uniform(.4, .6); block_(m, (a + b) / 2, y, b - a, s, d, k, fine=fine); block_(m, (a + b) / 2, y + s, b - a, hh - s, d, k, fine=fine)
            else: block_(m, (a + b) / 2, y, b - a, hh, d * r.uniform(.7, 1.3), k, fine=fine)
        y += hh


# ------------------------------------------------------------------ cloth
def heavy_drape(m, x, y, z, w, h, folds=8, depth=.12, tie=None, pool=.0, rows=10, per=4, hem=None, seed=None):
    """Weighted drapery hanging from y. tie=(t, squeeze, side). Folds wander, deepen downward and pool at the floor."""
    r = random.Random(seed if seed is not None else m.r.random()); ph = r.uniform(0, 9); K = folds * per
    amp = [r.uniform(.7, 1.3) for _ in range(folds + 2)]; sc_ = MATS[m.mat].get('scale', 1)
    G, UV, C = [], [], []
    for i in range(rows + 1):
        t = 1 - i / rows; sq, off = 1.0, 0.0
        if tie:
            tt, kk, side = tie
            f = (t / tt) ** 1.7 if t < tt else 1 - .5 * ((t - tt) / (1 - tt)) ** .8
            sq = 1 - (1 - kk) * f; off = side * (1 - sq) * w / 2
        row, ru, rc = [], [], []
        for j in range(K + 1):
            u = j / K; q = u * folds + .25 * sin(t * 3 + ph + u * 5)
            a = amp[min(folds + 1, int(q + 1))]
            wv = sin(q * 2 * pi + ph) * a + .3 * sin(q * 4 * pi + ph * 2 + t * 2)
            dd = depth * (.55 + .7 * t) / max(sq, .45) ** .6
            pl = pool * max(0, (t - .9) / .1)
            row.append((x + (u - .5) * w * sq * (1 + pl * .3) + off, y - t * h, z + wv * dd + pl * (.6 + .4 * wv)))
            ru.append((u * w / sc_, -t * h / sc_)); c = .62 + .38 * max(0, min(1, wv * .5 + .5)); rc.append((c, c, c))
        G.append(row); UV.append(ru); C.append(rc)
    m.grid(G, UV, C, sharp=120)
    if hem:
        old = m.mat, m.tint; m.use(*hem[0]); i0 = max(1, int(rows * hem[1]))
        m.grid([[(a, b, c + .012) for a, b, c in G[i0 - 1]], [(a, b + .0, c + .012) for a, b, c in [(p[0], p[1] + .0, p[2]) for p in G[i0]]]], None, C[i0 - 1:i0 + 1], sharp=120)
        m.mat, m.tint = old
    return G


def festoon(m, x, y, w, drop, z=.2, n=3, depth=.12):
    """Swagged valance with real hanging folds."""
    sc_ = MATS[m.mat].get('scale', 1); sw = w / n
    for s in range(n):
        G, C, UV = [], [], []; R, K = 8, 10
        for i in range(R + 1):
            t = 1 - i / R; row, rc, ru = [], [], []
            for j in range(K + 1):
                u = j / K; sag = sin(pi * u) ** .8; f = sin(t * pi * 6)
                row.append((x - w / 2 + (s + u) * sw, y - t * drop * (.25 + .75 * sag), z + depth * sag * (.4 + .6 * t) + f * depth * .35 * (.3 + sag)))
                c = .65 + .35 * (f * .5 + .5); rc.append((c, c, c)); ru.append((u * sw / sc_, t * drop / sc_))
            G.append(row); C.append(rc); UV.append(ru)
        m.grid(G, UV, C, sharp=120)


def tassel(m, x, y, z, s=1.0):
    m.lathe([(0, -.22), (.045, -.22), (.02, -.08), (.035, -.05), (0, 0)], x, y, z, 6, sc=s, sharp=80)


def banner2(m, name, x, y, w, h=None, z=.1, rod=GILT, wave=.04):
    """A hanging banner with a gentle wave."""
    uv, mat = atlas(name); h = h or w * asp(name); old = m.mat, m.tint; m.use(mat, .95)
    G = [[(x + (j / 6 - .5) * w, y - (1 - i / 8) * h, z + wave * sin(j * 1.9 + i * .5) * (1.2 - i / 8)) for j in range(7)] for i in range(9)]
    UV = [[(uv[0] + (uv[2] - uv[0]) * j / 6, uv[1] + (uv[3] - uv[1]) * i / 8) for j in range(7)] for i in range(9)]
    C = [[(.85 + .15 * sin(j * 1.9 + i * .5),) * 3 for j in range(7)] for i in range(9)]
    m.grid(G, UV, C, sharp=100); m.grid(G, UV, C, sharp=100, flip=True); m.mat, m.tint = old
    if rod:
        m.use(*rod); m.rod((x - w / 2 - .12, y, z), (x + w / 2 + .12, y, z), .03, 6)
        for s in (-1, 1): m.ball(x + s * (w / 2 + .14), y, z, .06, 8)


def carpet(m, name, x, z, w, d=None, ry=0, tint=.9, y=0.0):
    """A rug with a little thickness and fringe."""
    uv, mat = atlas(name); d = d or w * asp(name)
    with m.at(x, y, z, ry):
        old = m.flags; m.flags = NO_OCC
        m.use(mat, tint); nx, nz_ = 6, 8
        G = [[((i / nx - .5) * w, .018 + .006 * sin(i * 2.1 + j * 1.3), (.5 - j / nz_) * d) for i in range(nx + 1)] for j in range(nz_ + 1)]
        m.grid(G, [[(uv[0] + (uv[2] - uv[0]) * i / nx, uv[1] + (uv[3] - uv[1]) * j / nz_) for i in range(nx + 1)] for j in range(nz_ + 1)], sharp=90)
        m.flags = old


# ------------------------------------------------------------------ joinery
def cusped(w, h, y=0, kind='point', n=16, cusps=2, depth=.12):
    """Outline of a gothic opening with foiled cusps in its head."""
    rise = arch_pts(w / 2, 0, kind, n); top = max(p[1] for p in rise); sp = max(0, h - top); sc = min(1, h / top)
    A = np.array([(px, y + sp + py * sc) for px, py in rise]); L = len(A); out = []
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]); seg /= seg[-1]
    for i in range(L):
        t = seg[i]; half = (t * 2) if t < .5 else (2 - t * 2)
        f = (half * cusps) % 1; c = depth * w * (1 - sin(pi * f) ** .5) * min(1, half * 6) * min(1, (1 - half) * 8)
        tan = nrm(A[min(L - 1, i + 1)] - A[max(0, i - 1)]); nn = np.array([tan[1], -tan[0]])
        out.append(tuple(A[i] + nn * c))
    return [(-w / 2, y), (w / 2, y)] + out[::-1]


def arch_top(P):
    """-> function giving the height of an outline's head at x."""
    top = sorted(p for p in P if p[1] > min(q[1] for q in P) + .01)
    xs, ys = np.array([p[0] for p in top]), np.array([p[1] for p in top])
    return lambda x: float(np.interp(x, xs, ys))


def arch_half(P, y):
    """Half width of a symmetric outline at height y."""
    R = sorted([(q[1], q[0]) for q in P if q[0] >= -1e-6])
    return float(np.interp(y, [a for a, _ in R], [b for _, b in R]))


def pinnacle(m, x, y, z, h, w=.2, mat=None):
    if mat: m.use(*mat)
    m.box(x, y, z, w, h * .4, w, bev=.015)
    m.lathe([(w * .75, 0), (w * .75, h * .05), (w * .5, h * .08), (w * .12, h * .55), (w * .2, h * .58), (0, h * .7)], x, y + h * .4, z, 4, phase=45, smooth=False)


def cabriole(m, x, z, h, s=1.0, out=(1, 1)):
    """A curved cabriole leg."""
    o = V((out[0], 0, out[1])).normalized(); b = V((x, 0, z))
    P = spline([b + o * .03 * s, b + o * -.01 * s + V((0, h * .3, 0)), b + o * .06 * s + V((0, h * .75, 0)), b + o * .02 * s + V((0, h, 0))], 3)
    m.tube(P, [(.022 + .03 * (i / (len(P) - 1)) ** 1.5) * s for i in range(len(P))], 6)
    m.ball(b.x + o.x * .035 * s, .025 * s, b.z + o.z * .035 * s, .032 * s, 6)


def scrollwork(m, x, y, z, R=.15, r=.015, sg=1, turns=1.3, a0=0.0):
    """A wrought scroll in the XY plane."""
    P = [(x + sg * R * (1 - .8 * t) * cos(a0 + t * turns * 2 * pi), y + R * (1 - .8 * t) * sin(a0 + t * turns * 2 * pi), z) for t in np.linspace(0, 1, 14)]
    m.tube(P, [r * (1 - .5 * t) for t in np.linspace(0, 1, 14)], 4, cap=False)


def lustre(m, r=1.2, drop=2.5, n=12, tiers=2, mat=GILT, light=20, c='#ffc080', crystal=True):
    """A branched chandelier with scrolled arms, candle cups and crystal drops. Hangs from the origin."""
    y = -drop; m.use(*mat)
    links(m, (0, 0, 0), (0, y + .9, 0), .06) if mat[0] == 'metal' else m.rod((0, 0, 0), (0, y + .9, 0), .02, 5)
    m.use(*mat)
    m.lathe([(0, -.7), (.05, -.6), (.04, -.5), (.14, -.35), (.16, -.2), (.08, -.05), (.06, .1), (.12, .3), (.1, .45), (.04, .6), (.06, .75), (.02, .95)], 0, y, 0, 10, sharp=70)
    for t in range(tiers):
        rr, yy, k = r * (1 - .42 * t), y + t * .5, max(5, n - 4 * t)
        m.use(*mat); m.torus(0, yy, 0, rr, .025, 28, 4)
        if not crystal: m.lathe([(rr, yy - .08), (rr, yy + .06)], n=28); m.lathe([(rr - .01, yy + .06), (rr - .01, yy - .08)], n=28)
        for i in range(k):
            a = 2 * pi * (i + .5 * t) / k; d = V((cos(a), 0, sin(a))); p = d * rr + V((0, yy, 0))
            m.use(*mat)
            m.tube(spline([d * .08 + V((0, yy - .25, 0)), d * rr * .45 + V((0, yy - .32, 0)), d * rr * .8 + V((0, yy - .12, 0)), p], 3), .016, 4, cap=False)
            m.lathe([(.015, 0), (.07, .03), (.075, .05), (.03, .05)], p.x, yy, p.z, 8)
            candle(m, p.x, yy + .05, p.z, .2, .025)
            if crystal:
                m.use('lamp', '#c8b8a0'); q = V((cos(a + pi / k), 0, sin(a + pi / k))) * rr
                m.lathe([(0, -.2), (.03, -.1), (0, -.02)], q.x, yy, q.z, 4, smooth=False)
                m.lathe([(0, -.14), (.022, -.07), (0, 0)], p.x, yy - .02, p.z, 4, smooth=False)
    halo(m, 0, y + .3, 0, c, r * 1.8, .25)
    if light: m.light(0, y - .3, 0, c, light, 16, kind='lamp', flicker=.06)


def torchere(m, h=1.8, mat=GILT, arms=5, k=.5):
    """A standing candelabrum on a tripod foot."""
    m.use(*mat)
    for i in range(3):
        a = i * 2.094; d = V((cos(a), 0, sin(a)))
        m.tube(spline([d * .03 + V((0, .35, 0)), d * .15 + V((0, .2, 0)), d * .26 + V((0, .02, 0))], 3), [.03, .03, .025, .022, .02, .02, .025], 5)
    m.lathe([(.04, .25), (.06, .35), (.025, .5), (.02, h * .5), (.045, h * .55), (.02, h * .6), (.018, h - .1), (.05, h)], n=8, sharp=70)
    candle(m, 0, h, 0, .22)
    for i in range(arms - 1):
        a = i * 2 * pi / (arms - 1); d = V((cos(a), 0, sin(a))); m.use(*mat)
        m.tube(spline([V((0, h - .25, 0)), d * .14 + V((0, h - .3, 0)), d * .26 + V((0, h - .12, 0))], 3), .012, 4, cap=False)
        p = d * .26; m.lathe([(.01, 0), (.05, .03), (.05, .04)], p.x, h - .13, p.z, 8); candle(m, p.x, h - .1, p.z, .18)
    halo(m, 0, h + .2, 0, '#ffb060', .7, .3)
    if k: spill(m, 0, h + .2, 0, '#ffb060', k, 4)


def girandole(m, mat=GILT, n=3, k=.5, light=0):
    """A scrolled wall sconce."""
    m.use(*mat); m.lathe([(.1, 0), (.09, .02), (.04, .05), (0, .06)], n=10, rx=90, sc=(1, 1, 2.2))
    for i in range(n):
        x = (i - (n - 1) / 2) * .24; m.use(*mat); up = .08 if abs(x) < .01 else 0
        m.tube(spline([(0, 0, .04), (x * .5, -.12, .16), (x, -.04, .26), (x, .06 + up, .26)], 3), .013, 4, cap=False)
        m.lathe([(.01, 0), (.05, .03), (.05, .04)], x, .05 + up, .26, 8); candle(m, x, .09 + up, .26)
    halo(m, 0, .35, .3, '#ffb060', .6, .3)
    if k: spill(m, 0, .4, .5, '#ffb060', k, 4)
    if light: m.light(0, .4, .6, '#ffb060', light, 9, kind='candle')
