"""Crafted building blocks shared by act 2's sets: hewn timber, cooperage, millwork, glassware and clutter."""
from arch import *
from furn import *

IRON = ('metal', '#4a4644'); BRASS = ('gold', '#b08a48'); COP = ('copper', '#b07048'); OAK = ('hewn', '#6e4c30'); OAK2 = ('hewn', '#86603c')


# ------------------------------------------------------------------ records for the runtime
def spill(m, x, y, z, color, power=1.0, rng=8.0, **k):
    """Coloured light baked into the stage's light field (view/field.js). `to` stretches it along a line."""
    m.rec('spill', pos=(x, y, z), color=color, power=power, range=rng, **k)


def halo(m, x, y, z, color, size=1.0, k=.5, **kw): m.rec('air', pos=(x, y, z), color=color, size=size, k=k, **kw)


def vapour(m, x, y, z, color, size=1.0, k=.3, n=8, rise=4, spread=1, speed=.12, kind='vapour', **kw):
    m.rec('air', kind=kind, pos=(x, y, z), color=color, size=size, k=k, n=n, rise=rise, spread=spread, speed=speed, **kw)


def put(m, name, x=0, y=0, z=0, ry=0, sc=1, **k):
    """An instance from the shared clutter kit."""
    k.setdefault('merge', 1); m.put('clutter/' + name, x, y, z, ry, sc, **k)


def paint(ch, f):
    """Multiplies a chunk's colours by f(P, N) -> (T,3) or (T,3,3), in world space."""
    if ch is None: return
    v = np.asarray(f(ch.P, ch.N), float)
    ch.C = ch.C * (v[..., None] if v.ndim == 2 else v); return ch


def paint_since(m, i, f):
    for ch in m.chunks[i:]:
        if not MATS[ch.mat].get('clear'): paint(ch, f)


def remap(m, table):
    """Folds rarely used materials into others to save draw calls. table: {from: to} or {from: (to, k)}."""
    for ch in m.chunks:
        if ch.mat in table:
            to = table[ch.mat]; to, k = to if isinstance(to, tuple) else (to, 1)
            a, b = MATS[ch.mat], MATS[to]
            ch.C = ch.C * np.array(a['mean']) / np.array(b['mean']) * k
            if not a.get('atlas') and not b.get('atlas'): ch.UV = ch.UV * a['scale'] / b['scale']
            ch.mat = to


# ------------------------------------------------------------------ timber
def hewn(m, a, b, w, h=None, wob=.04, seg=2.5, bev=None, up=(0, 1, 0), taper=1.0, ext=0.0, caps=True, k=None):
    """A hand-hewn beam with chamfered corners and a slight wander."""
    a, b = V(a), V(b); d = b - a; L = d.length
    if L < 1e-4: return
    d = d / L; a = a - d * ext; L += 2 * ext; h = h or w
    if max(w, h) < .32 and bev is None:
        return m.box(0, 0, 0, w, L, h, bev=0, m=look(a, b, up), grain=1, taper=taper)
    c = min(w, h) * .16 if bev is None else bev
    r = m.r; n = max(1, min(6, int(round(L / seg)))) if wob else 1
    prof = [(-1, -1, 1, 0), (1, -1, -1, 0), (1, -1, 0, 1), (1, 1, 0, -1), (1, 1, -1, 0), (-1, 1, 1, 0), (-1, 1, 0, -1), (-1, -1, 0, 1)]
    G = []; UVs = []; C = []
    sc = MATS[m.mat].get('scale', 2); o = r.random() * 4; tone = k if k is not None else r.uniform(.85, 1.12)
    per = 0; us = []
    base = [(sx * w / 2 + ox * c, sz * h / 2 + oz * c) for sx, sz, ox, oz in prof]
    for i in range(9):
        if i: us_d = hypot(base[i % 8][0] - base[i - 1][0], base[i % 8][1] - base[i - 1][1]); per += us_d
        us.append(per / sc + o)
    bx, bz = r.uniform(-1, 1) * wob, r.uniform(-1, 1) * wob
    for i in range(n + 1):
        t = i / n; s = 1 + (taper - 1) * t; bow = sin(pi * t)
        jx = (bx * bow + (r.uniform(-.3, .3) * wob if 0 < i < n else 0)); jz = bz * bow
        G.append([(px * s + jx, L * t, pz * s + jz) for px, pz in base + base[:1]])
        UVs.append([(u, L * t / sc + o) for u in us])
        C.append([(tone * (1.15 if j in (2, 3, 6, 7) else 1.0),) * 3 for j in range(9)])
    G = np.array(G)
    # winding: profile runs counter-clockwise in (x, z), which faces inward when rows go up
    T = look(a, b, up)
    ch = m.grid(G, UVs, C, xf=T, sharp=50, wrap=True, flip=True)
    if caps:
        for i, sg in ((0, -1), (n, 1)):
            ring = G[i, :8]; ctr = ring.mean(0); tri = np.stack([np.broadcast_to(ctr, ring.shape), ring, np.roll(ring, -1, 0)], 1)
            fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            tri = np.where((fn[:, 1] * sg < 0)[:, None, None], tri[:, ::-1], tri)
            m.emit(tri, np.broadcast_to([0, sg, 0.], tri.shape), C=np.full(tri.shape, tone * .8), xf=T)
    return ch


def post_(m, x, z, y0, y1, w, **k): return hewn(m, (x, y0, z), (x, y1, z), w, **k)


def brace(m, a, b, w, bend=.25, toward=None, n=5):
    """A curved knee brace from a to b, bowing toward `toward`."""
    a, b = V(a), V(b); mid = a.lerp(b, .5)
    if toward is not None: mid = mid.lerp(V(toward), bend)
    P = [a * (1 - t) ** 2 + mid * 2 * t * (1 - t) + b * t * t for t in np.linspace(0, 1, n + 1)]
    side = (b - a).cross(mid - a)
    if side.length < 1e-5: return hewn(m, a, b, w)
    q = w / 2; m.sweep([(-q, -q), (q, -q), (q, q), (-q, q)], P, up=side.normalized())


def strap(m, p, d, w, h=None, L=.12, mat=IRON, up=(0, 1, 0)):
    """An iron band around a beam at p running along d."""
    old = m.mat, m.tint; m.use(*mat); d = V(d).normalized(); p = V(p)
    m.beam(p - d * L / 2, p + d * L / 2, w * 1.08 + .01, (h or w) * 1.08 + .01, bev=0, up=up); m.mat, m.tint = old


def bolt(m, x, y, z, r=.04, n=(0, 0, 1)):
    """A cheap rivet head facing along n."""
    n = V(n).normalized(); s = n.orthogonal().normalized(); t = n.cross(s); c = V((x, y, z))
    ring = [c + (s * cos(a) + t * sin(a)) * r for a in (0, pi / 2, pi, 3 * pi / 2)]; tip = c + n * r * .7
    P = np.array([[ring[i][:], ring[(i + 1) % 4][:], tip[:]] for i in range(4)])
    N = nrm(P - np.array((c - n * r * .3)[:])); m.emit(P, N, np.zeros((4, 3, 2)))


def plank_deck(m, x0, z0, x1, z1, y, w=.4, t=.12, along='x', gap=.015, jit=.12, mat=None, under=True):
    """Individual boards whose tops lie at y."""
    r = m.r
    if mat: m.use(*mat)
    base = m.tint
    if along == 'x':
        n = max(1, round((z1 - z0) / w)); ww = (z1 - z0) / n
        for i in range(n):
            k = r.uniform(1 - jit, 1 + jit); m.tint = tuple(c * k for c in base)
            m.span(x0 - r.uniform(0, .04), y - t, z0 + i * ww + gap, x1 + r.uniform(0, .04), y - r.uniform(0, .008), z0 + (i + 1) * ww - gap, bev=0, skip='y', grain=0)
    else:
        n = max(1, round((x1 - x0) / w)); ww = (x1 - x0) / n
        for i in range(n):
            k = r.uniform(1 - jit, 1 + jit); m.tint = tuple(c * k for c in base)
            m.span(x0 + i * ww + gap, y - t, z0 - r.uniform(0, .04), x0 + (i + 1) * ww - gap, y - r.uniform(0, .008), z1 + r.uniform(0, .04), bev=0, skip='y', grain=2)
    m.tint = base
    if under: m.span(x0, y - t - .02, z0, x1, y - t + .01, z1, bev=0, skip='Y')


def rail2(m, a, b, h=1.05, gap=2.2, w=.14, mat=OAK, mid=1, x=False):
    """Stout timber balustrade."""
    a, b = V(a), V(b); L = (b - a).length; up = V((0, 1, 0)); n = max(1, round(L / gap))
    m.use(*mat)
    m.beam(a + up * h, b + up * h, w * 1.15, w * .8, bev=w * .15)
    for i in range(1, mid + 1): m.beam(a + up * h * i / (mid + 1), b + up * h * i / (mid + 1), w * .5, w * .7, bev=0)
    for i in range(n + 1):
        p = a.lerp(b, i / n); m.beam(p, p + up * (h + w * .6), w, w, bev=0)
        if x and i < n:
            q = a.lerp(b, (i + 1) / n); m.beam(p + up * .1, q + up * (h - .1), w * .4, w * .5, bev=0)


# ------------------------------------------------------------------ cooperage and millwork
def hoop(m, r, y, w=.15, t=.03, n=24, mat=IRON, studs=0):
    m.use(*mat); m.lathe([(r - .01, y - w / 2 - t * .3), (r + t, y - w / 2 + t * .5), (r + t, y + w / 2 - t * .5), (r - .01, y + w / 2 + t * .3)] if n > 30 else [(r + t, y - w / 2), (r + t, y + w / 2), (r - .01, y + w / 2 + t)], n=n, sharp=40)
    for i in range(studs):
        a = 2 * pi * (i + .5) / studs; bolt(m, sin(a) * (r + t), y, cos(a) * (r + t), w * .28, (sin(a), 0, cos(a)))


def tun(m, r, y0, y1, r2=None, n=28, bulge=0.0, col='#8a5c34', hoops=(.1, .5, .9), thick=None, depth=None, studs=0, rows=4, bottom=True, hw=None, hm=IRON, jag=0.0):
    """A great staved vessel, open at the top. Returns radius(t)."""
    r2 = r2 or r; thick = thick or max(.04, r * .07); depth = depth if depth is not None else min((y1 - y0) * .5, r * .8)
    R = lambda t: r + (r2 - r) * t + bulge * sin(pi * t)
    Y = lambda t: y0 + (y1 - y0) * t
    m.use('staves', col)
    prof = [(R(i / rows), Y(i / rows)) for i in range(rows + 1)]
    cols = [.62 + .38 * min(1, i / rows * 2.2) for i in range(rows + 1)]
    if jag:
        sc = MATS['staves']['scale']; circ = max(1, round(2 * pi * r / sc)); G, UV, C = [], [], []
        tops = [m.r.uniform(-jag, jag) for _ in range(n)]
        for i, (rr, yy) in enumerate(prof):
            G.append([(rr * sin(2 * pi * j / n), yy + (tops[j % n] if i == rows else 0), rr * cos(2 * pi * j / n)) for j in range(n + 1)])
            UV.append([(j / n * circ, yy / sc) for j in range(n + 1)]); C.append([(cols[i],) * 3] * (n + 1))
        m.grid(G, UV, C, wrap=True, sharp=60)
        rt = r2
        G2 = [G[-1], [(x * (rt - thick) / rt, y, z * (rt - thick) / rt) for x, y, z in G[-1]], [(x * .97, y1 - depth, z * .97) for x, y, z in [(x * (rt - thick) / rt, 0, z * (rt - thick) / rt) for x, y, z in G[-1]]]]
        m.grid(G2, None, [[(1.1,) * 3] * (n + 1), [(1.0,) * 3] * (n + 1), [(.4,) * 3] * (n + 1)], sharp=50)
    else:
        m.lathe(prof, n=n, cols=cols, sharp=60)
        m.lathe([(r2, y1), (r2 - thick, y1), (r2 - thick - .01, y1 - depth)], n=n, cols=[1.15, 1.1, .45], sharp=40)
    if bottom: m.lathe([(0, y0 + .02), (r, y0 + .02)], n=n, cols=[.5, .6])
    hw = hw or max(.05, min(.3, (y1 - y0) * .05))
    for t in hoops: hoop(m, R(t), Y(t), hw, max(.012, r * .018), n, hm, studs)
    return R


def pool(m, r, y, c, n=28, rings=4, x=0, z=0, mat='brew'):
    """Liquid surface with UVs centred for the brew shader."""
    m.use(mat, c)
    G = [[(x + r * (i / rings) * cos(j / n * 2 * pi), y, z + r * (i / rings) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(rings + 1)]
    UV = [[(.5 + .5 * (i / rings) * cos(j / n * 2 * pi), .5 + .5 * (i / rings) * sin(j / n * 2 * pi)) for j in range(n + 1)] for i in range(rings + 1)]
    m.grid(G, UV, vn=np.broadcast_to([0, 1., 0], (rings + 1, n + 1, 3)))


def stream(m, pts, r0, r1, c, n=10, wob=.15):
    """A falling column of glowing liquid."""
    P = spline(pts, 4) if len(pts) > 2 else [V(pts[0]).lerp(V(pts[1]), i / 8) for i in range(9)]
    m.use('flow', c); L = len(P)
    rad = [(r0 + (r1 - r0) * (i / (L - 1)) ** .7) * (1 + wob * sin(i * 1.7)) for i in range(L)]
    m.tube(P, rad, n, cap=False)


def cog(m, R, teeth=None, t=.3, mat=OAK2, spokes=6, hub=IRON, n=None, pegs=False):
    """A timber mill gear in the XY plane: felloe ring, separate cogs, cross spokes, iron hub."""
    teeth = teeth or max(8, int(R * 8)); d = min(R * .16, 2 * pi * R / teeth * .55); rim = R - d; f = max(d * 1.1, R * .1); n = n or max(16, min(40, teeth))
    m.use(*mat)
    b = t * .12
    m.lathe([(rim - f, -t / 2), (rim - b, -t / 2), (rim, -t / 2 + b), (rim, t / 2 - b), (rim - b, t / 2), (rim - f, t / 2), (rim - f, -t / 2)], n=n, rx=90, sharp=40)
    tw = 2 * pi * R / teeth * .5
    for i in range(teeth):
        with m.at(rz=360 * i / teeth):
            if pegs: m.rod((rim - f / 2, 0, t / 2 - .02), (rim - f / 2, 0, t / 2 + d * 1.3), tw * .45, 6)
            else: m.box(0, rim - .03, 0, tw, d + .03, t * .8, bev=0, taper=(.6, .9), skip='y')
    inner = rim - f
    for i in range(spokes):
        with m.at(rz=360 * (i + .5) / spokes):
            m.box(0, R * .1, 0, R * .13, inner - R * .1 + .04, t * .62, bev=0, taper=(.7, 1), skip='yY')
    m.cyl(0, 0, -t * .75, R * .2, t * 1.5, 12, rx=90, bev=t * .1)
    if hub:
        m.use(*hub); m.cyl(0, 0, -t * .85, R * .11, t * 1.7, 10, rx=90, bev=0)
        for i in range(spokes):
            a = 2 * pi * (i + .5) / spokes + pi / 2
            for s in (-1, 1): bolt(m, cos(a) * (rim - f / 2), sin(a) * (rim - f / 2), s * t / 2, f * .22, (0, 0, s))


def millwheel(m, R, w=1.2, n=10, mat=OAK2, paddles=None):
    """A heavy spoked wheel in the XY plane."""
    seg = max(20, n * 3); f = R * .09; t = max(.12, R * .06)
    m.use(*mat)
    for s in (-1, 1):
        m.lathe([(R - f, -t / 2), (R, -t / 2), (R, t / 2), (R - f, t / 2), (R - f, -t / 2)], 0, 0, s * w / 2, seg, rx=90, sharp=40)
        for i in range(n):
            with m.at(0, 0, s * w / 2, rz=360 * i / n): m.box(0, R * .08, 0, R * .09, R * .92 - f * .5 - R * .08, t * .8, bev=0, taper=(.65, 1), skip='yY')
        m.lathe([(R * .5, -t * .35), (R * .56, -t * .35), (R * .56, t * .35), (R * .5, t * .35), (R * .5, -t * .35)], 0, 0, s * w / 2, seg // 2 + 4, rx=90, sharp=40)
    m.cyl(0, 0, -w * .9, R * .13, w * 1.8, 12, rx=90, bev=.03)
    k = paddles or n * 2
    for i in range(k):
        with m.at(rz=360 * (i + .5) / k): m.box(0, R * .8, 0, max(.05, R * .025), R * .2, w, bev=0, rz=0, skip='zZ')
    m.use(*IRON)
    for s in (-1, 1): m.lathe([(R * .135, -.06), (R * .135, .06)], 0, 0, s * w * .75, 12, rx=90)


def duct(m, pts, r=.2, mat=COP, bend=.6, every=3.0, n=10, band=None, steps=4):
    """Pipework with swept elbows and bolted collars."""
    P = [V(p) for p in pts]; out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; k = min(bend, (a - b).length / 2, (c - b).length / 2)
        p0, p1 = b + (a - b).normalized() * k, b + (c - b).normalized() * k
        for j in range(steps + 1): t = j / steps; out.append(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t)
    out.append(P[-1]); m.use(*mat); m.tube(out, r, n, cap=False)
    if every:
        m.use(*(band or mat))
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; L = (b - a).length; d = (b - a).normalized()
            if L < 2 * bend + .4: continue
            k = max(1, int((L - 2 * bend) / every))
            for j in range(k + 1):
                q = a + d * (bend + .15 + (L - 2 * bend - .3) * j / k); collar(m, q, d, r, n)
    return out


def collar(m, q, d, r, n=10):
    w = max(.04, r * .35)
    m.lathe([(r, -w * 1.3), (r * 1.25, -w * .5), (r * 1.25, w * .5), (r, w * 1.3)] if r > .3 else [(r, -w * 1.4), (r * 1.3, 0), (r, w * 1.4)], n=n, m=look(q, V(q) + V(d)), sharp=70)


def valve(m, x, y, z, R=.3, ry=0, rx=0, mat=('paint', '#8a2a20')):
    with m.at(x, y, z, ry, rx):
        m.use(*IRON); m.rod((0, 0, -.3 * R * 2), (0, 0, 0), R * .15, 6)
        m.use(*mat); m.torus(0, 0, 0, R, R * .12, 14, 4, rx=90)
        for i in range(4): a = i * pi / 2 + .4; m.rod((0, 0, 0), (cos(a) * R, sin(a) * R, 0), R * .07, 4, cap=False)


def dial(m, x, y, z, R=.3, ry=0, rx=0):
    with m.at(x, y, z, ry, rx):
        m.use(*BRASS); m.lathe([(R * .9, -.12 * R * 2), (R * 1.1, 0), (R * 1.1, R * .3), (R, R * .35)], n=14, rx=90)
        m.decal('dial', 0, 0, R * .3, R * 2)


def links(m, a, b, w=.08):
    """A chain drawn as two crossed strips."""
    a, b = V(a), V(b); L = (b - a).length; d = (b - a) / L; s = d.orthogonal().normalized(); t = d.cross(s)
    u0, v0, u1, v1 = DECO2['chainlink']; n = max(1, round(L / (w * 8)))
    old = m.mat, m.tint; m.use('deco2', .8)
    for ax in (s, t):
        for i in range(n):
            p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
            vs = [p - ax * w / 2, p + ax * w / 2, q + ax * w / 2, q - ax * w / 2]
            m.tris(vs, [(0, 1, 2, 3), (3, 2, 1, 0)], uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    m.mat, m.tint = old


def catenary(a, b, sag, n=10):
    a, b = V(a), V(b); return [a.lerp(b, i / n) - V((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]


def cord(m, a, b, sag=.3, r=.025, n=8, mat=('rope', None)):
    m.use(*mat); m.tube(catenary(a, b, sag, n), r, 4, cap=False)


def coil(m, x, y, z, R=.3, turns=3, r=.03):
    m.use('rope'); P = []
    for i in range(turns * 12 + 1):
        a = i / 12 * 2 * pi; rr = R * (1 - .12 * (i / 12)); P.append((x + cos(a) * rr, y + r + i / 12 * r * 1.2, z + sin(a) * rr))
    m.tube(P, r, 4, cap=False)


# ------------------------------------------------------------------ glassware
SHAPES = [  # (r, y) in units of height, fill level
    ([(.16, 0), (.3, .12), (.32, .3), (.24, .48), (.09, .6), (.08, .86), (.11, .9)], .42),
    ([(.2, 0), (.22, .05), (.22, .55), (.16, .66), (.08, .72), (.08, .88), (.1, .9)], .5),
    ([(.3, 0), (.32, .06), (.1, .62), (.08, .86), (.11, .9)], .36),
    ([(.24, 0), (.28, .08), (.28, .6), (.2, .7), (.22, .76)], .55),
    ([(.1, 0), (.2, .25), (.2, .4), (.07, .7), (.06, .9), (.09, .93)], .45),
    ([(.12, 0), (.14, .1), (.34, .28), (.3, .42), (.1, .55), (.07, .85), (.12, .92)], .38),
]


def flask(m, x, y, z, h=.3, c='#40e070', kind=0, n=10, glass=True, label=False, cork=True, fill=None):
    """A stoppered bottle: liquid inside, clear glass above it."""
    P, f = SHAPES[kind % len(SHAPES)]; f = fill or f
    def rat(t):
        for (r0, y0), (r1, y1) in zip(P, P[1:]):
            if y0 <= t <= y1: return r0 + (r1 - r0) * (t - y0) / (y1 - y0)
        return P[-1][0]
    lo = [(r * h, t * h) for r, t in P if t < f] + [(rat(f) * h, f * h)]
    hi = [(rat(f) * h, f * h)] + [(r * h, t * h) for r, t in P if t > f]
    m.use('potion', c); m.lathe(lo + [(0, f * h)], x, y, z, n, sharp=70, cols=[.7] + [1] * (len(lo) - 1) + [1.5])
    if glass: m.use('glass', '#d8e8e8'); m.lathe(hi, x, y, z, n, sharp=70)
    else: m.use('gloss', mixc(c, '#c8d0d0', .6)); m.lathe(hi, x, y, z, n, sharp=70)
    top = P[-1]
    if cork: m.use('matte', '#8a6440'); m.lathe([(top[0] * .8 * h, (top[1] - .03) * h), (top[0] * .95 * h, (top[1] + .1) * h), (0, (top[1] + .1) * h)], x, y, z, 6)
    if label:
        t0, t1 = f * .3, f * .8; m.use('paper', '#d8c8a8'); m.lathe([(rat(t0) * h * 1.04, t0 * h), (rat(t1) * h * 1.04, t1 * h)], x, y, z, n, a0=-55 + m.r.uniform(-40, 40), a1=55)


def vial(m, x, y, z, h=.3, c='#40e070', kind=0, n=6):
    """Cheaper bottle for crowds of them."""
    P, f = SHAPES[kind % len(SHAPES)]
    Q = [P[0], P[len(P) // 3], P[-3], P[-1]] if len(P) > 5 else [P[0], P[2], P[3], P[4]]
    m.use('potion', c); m.lathe([(r * h, t * h) for r, t in Q] + [(0, (Q[-1][1] + .08) * h)], x, y, z, n, sharp=80, cols=[.75, 1.1, .45, .35, .2])


def crock(m, x, y, z, h=.4, c='#8a6a4a', kind=0, n=10):
    r = h * (.36 if kind % 2 else .42)
    m.use('gloss', c)
    P = [(.7, 0), (1, .45), (.8, .85), (.62, .9), (.68, 1)] if kind % 2 else [(.75, 0), (1, .3), (.95, .7), (.6, .88), (.66, 1)]
    m.lathe([(a * r, b * h) for a, b in P], x, y, z, n, sharp=70, cols=[.7, 1, 1, .9, 1.1])
    m.use('cloth', '#b8a888'); m.lathe([(r * .78, h * .86), (r * .74, h * 1.02), (0, h * 1.08)], x, y, z, 8, sharp=80)


# ------------------------------------------------------------------ soft goods
def sack2(m, s=1.0, c='#a08a68', lie=False, seed=None):
    """A slumped, tied grain sack."""
    r = random.Random(seed if seed is not None else m.r.random()); o = r.uniform(0, 30)
    prof = [(0, 0), (.24, .01), (.31, .08), (.33, .25), (.3, .45), (.22, .6), (.08, .7), (.06, .74), (.12, .82), (.1, .86), (0, .84)]
    n = 12; G, C = [], []
    for i, (rr, yy) in enumerate(prof):
        row, rc = [], []
        for j in range(n + 1):
            a = 2 * pi * (j % n) / n; q = V((cos(a) * 1.5 + o, yy * 3, sin(a) * 1.5))
            fold = .06 * sin(a * 5 + o) * (yy / .8) + .1 * noise.noise(q)
            k = rr * (1 + fold * 1.5) * s
            row.append((sin(a) * k * 1.1, yy * s, cos(a) * k * .85)); t = .6 + .4 * min(1, yy * 2.5) - (.25 if i in (6, 7) else 0); rc.append((t, t, t))
        G.append(row); C.append(rc)
    m.use('cloth', c)
    T = M(0, .24 * s, -.4 * s, rx=90, s=(1.15, 1, .8)) if lie else None
    m.grid(G, None, C, xf=T, wrap=True, sharp=100)
    m.use('rope'); m.lathe([(.075 * s, .69 * s), (.08 * s, .72 * s), (.07 * s, .75 * s)], n=8, m=T)


def bolster(m, w=.8, h=.3, d=.5, c='#a08a68'):
    """A filled sack lying flat."""
    m.use('cloth', c); ch = m.cushion(0, 0, 0, w, h, d, .3, 3)
    paint(ch, lambda P, N: .65 + .35 * np.clip(N[..., 1] * .5 + .6, 0, 1))


def hanging_sack(m, s=1.0, c='#8a7c68', drop=8):
    """A netted bundle on a hoist rope; origin at its foot."""
    o = m.r.uniform(0, 20); n = 12
    prof = [(0, 0), (.25, .05), (.42, .25), (.5, .6), (.48, 1.0), (.38, 1.4), (.2, 1.75), (.1, 1.95), (.14, 2.1), (0, 2.15)]
    G, C = [], []
    for rr, yy in prof:
        row, rc = [], []
        for j in range(n + 1):
            a = 2 * pi * (j % n) / n; f = .12 * noise.noise(V((cos(a) + o, yy * 1.5, sin(a)))) + .05 * sin(a * 6)
            k = rr * (1 + f) * s; row.append((sin(a) * k, yy * s, cos(a) * k)); t = .55 + .45 * min(1, yy / 1.2); rc.append((t, t, t))
        G.append(row); C.append(rc)
    m.use('cloth', c); m.grid(G, None, C, wrap=True, sharp=100)
    m.use('rope')
    for yy, rr in ((.6, .52), (1.3, .43), (1.93, .12)): m.lathe([(rr * s, (yy - .03) * s), (rr * s, (yy + .03) * s)], n=n)
    for i in range(4):
        a = i * pi / 2 + .3; m.tube([(sin(a) * rr * 1.04 * s, yy * s, cos(a) * rr * 1.04 * s) for rr, yy in prof[1:8]], .018 * s, 3, cap=False)
    m.rod((0, 2.0 * s, 0), (0, 2.0 * s + drop, 0), .025, 4, cap=False)


# ------------------------------------------------------------------ boxes and stores
def crate2(m, w=1.0, h=None, d=None, col='#8a6644', mark=None, seed=None, lid=True, lo=False):
    """A framed shipping crate with separate slats."""
    h = h or w; d = d or w; r = random.Random(seed if seed is not None else m.r.random()); e = min(.11, min(w, h, d) * .12)
    if lo:
        m.use('staves', mulc(col, .95)); ch = m.box(0, 0, 0, w - .05, h - .03, d - .05, bev=0, skip='y'); ch.UV = ch.UV * 2.2
        m.use('hewn', mulc(col, .75))
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(sx * (w / 2 - e / 2), 0, sz * (d / 2 - e / 2), e, h, e, bev=0, skip='y')
        for y in (0, h - e):
            m.box(0, y, 0, w - .01, e, d - .01, bev=0, skip='y' if y == 0 else 'yY')
        for s in (-1, 1): m.beam((-w / 2 + e, e, s * (d / 2 - .02)), (w / 2 - e, h - e, s * (d / 2 - .02)), e * .8, .03, bev=0, up=(0, 0, 1))
        if mark: m.decal(mark, w / 2 - .02, h / 2, 0, min(d * .7, h * 1.2), ry=90)
        return
    m.use('hewn', mulc(col, .45)); m.box(0, .01, 0, w - .06, h - .03, d - .06, bev=0, skip='y')
    nsl = max(2, round(h / .24)); sh_ = (h - .02) / nsl
    for i in range(nsl):
        m.use('hewn', mulc(col, r.uniform(.8, 1.15))); y = .01 + i * sh_
        m.box(0, y + .006, 0, w - .04, sh_ - .012, d - .04, bev=0, skip='yY', grain=0)
    if lid:
        k = max(2, round(d / .25))
        for i in range(k): m.use('hewn', mulc(col, r.uniform(.85, 1.15))); m.box(0, h - .04, -d / 2 + d * (i + .5) / k, w - .04, .025, d / k - .012, bev=0, skip='y', grain=0)
    m.use('hewn', mulc(col, .78))
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(sx * (w / 2 - e / 2), 0, sz * (d / 2 - e / 2), e, h, e, bev=e * .15, skip='y')
    for y in (0, h - e):
        for s in (-1, 1):
            m.box(0, y, s * (d / 2 - .015), w - 2 * e, e, .035, bev=0, skip='xX'); m.box(s * (w / 2 - .015), y, 0, .035, e, d - 2 * e, bev=0, skip='zZ')
    for s in (-1, 1):
        if w > .5 and h > .5: m.beam((-w / 2 + e, e, s * (d / 2 - .012)), (w / 2 - e, h - e, s * (d / 2 - .012)), e * .8, .03, bev=0, up=(0, 0, 1))
    if mark:
        for s in (-1, 1): m.decal(mark, s * (w / 2 - .017), h / 2, 0, min(d * .7, h * 1.2), ry=90 * s)


def keg(m, r=.4, h=1.0, col='#7a5434', n=14, hoops=4):
    R = lambda t: r * (.82 + .18 * sin(pi * t))
    m.use('staves', col)
    ts = [0, .2, .5, .8, 1]
    sc = 1.6; circ = 1.5
    G = [[(R(t) * sin(2 * pi * j / n), h * t, R(t) * cos(2 * pi * j / n)) for j in range(n + 1)] for t in ts]
    m.grid(G, [[(j / n * circ, h * t / sc) for j in range(n + 1)] for t in ts], [[(k,) * 3] * (n + 1) for k in (.65, .9, 1, 1, .95)], wrap=True, sharp=60)
    m.use('hewn', mulc(col, .9)); m.lathe([(R(1), h), (R(1) * .9, h), (R(1) * .9, h - .04), (0, h - .04)], n=n, sharp=40)
    m.use(*IRON)
    for t in ((.12, .3, .7, .88) if hoops == 4 else (.2, .8)):
        m.lathe([(R(t - .03) + .008, h * (t - .03)), (R(t + .03) + .008, h * (t + .03))], n=n)


def pallet(m, w=1.4, d=1.2, col='#7a5c40'):
    m.use('hewn', col)
    for i in (-1, 0, 1): m.box(i * (w / 2 - .06), 0, 0, .1, .1, d, bev=0, skip='y')
    for i in range(5): m.box(0, .1, -d / 2 + d * (i + .5) / 5, w, .03, d / 5 - .04, bev=0, skip='y')
    return .13


def rack(m, w=3, h=3, d=.7, rows=4, mat=OAK, fill=None, back=True):
    """Open shelving; fill(i, y, gap) dresses each shelf."""
    m.use(*mat)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(sx * w / 2, 0, sz * d / 2, .1, h, .1, bev=0)
    if back: m.use(mat[0], mulc(mat[1], .6)); m.box(0, 0, -d / 2, w, h, .03, bev=0)
    gap = (h - .2) / rows
    for i in range(rows + 1):
        y = .15 + i * gap; m.use(*mat); m.box(0, y - .05, 0, w + .06, .05, d + .04, bev=0)
        if fill and i < rows: fill(i, y, gap - .05)


def worktable(m, w=2.4, d=1.0, h=.95, mat=OAK, top=OAK2, shelf=True):
    m.use(*top); plank_deck(m, -w / 2, -d / 2, w / 2, d / 2, h, .26, .08)
    m.use(*mat)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(sx * (w / 2 - .15), 0, sz * (d / 2 - .12), .12, h - .08, .12, bev=.015, skip='yY')
        m.box(sx * (w / 2 - .15), .22, 0, .08, .1, d - .2, bev=0)
    for sz in (-1, 1): m.box(0, h - .22, sz * (d / 2 - .12), w - .3, .13, .05, bev=0)
    if shelf: m.box(0, .3, 0, w - .3, .04, d - .3, bev=0)
    else: m.box(0, .24, 0, w - .3, .08, .08, bev=0)


def signboard(m, name, x, y, z, w, h=None, ry=0, mat=OAK, t=.06, lit=False, tint=None):
    uv = DECO.get(name) or DECO2[name]; h = h or w * (uv[3] - uv[1]) / (uv[2] - uv[0])
    with m.at(x, y, z, ry):
        m.use(*mat); m.box(0, -h / 2 - .05, t / 2, w + .1, h + .1, t, bev=.012)
        m.decal(name, 0, 0, t + .006, w, h, mat='decolit' if lit else 'deco', tint=tint)


def flat(m, name, x, y, z, w, d=None, ry=0, tint=None, mat='deco'):
    """A cut-out lying on the floor."""
    old = m.flags; m.flags = NO_AO | NO_OCC
    with m.at(x, y, z, ry): m.decal(name, 0, 0, 0, w, d, rx=-90, tint=tint, mat=mat)
    m.flags = old


def cardx(m, name, x, y, z, w, h=None, ry=0, tint=None, n=2):
    """Crossed cut-out cards hanging from (x, y, z)."""
    uv = DECO.get(name) or DECO2[name]; h = h or w * (uv[3] - uv[1]) / (uv[2] - uv[0])
    for i in range(n): m.decal(name, x, y - h / 2, z, w, h, ry=ry + 180 * i / n, two=True, tint=tint)
