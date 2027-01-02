"""Richer building vocabulary: pierced facades with real reveals, rooms behind glass, carved ornament,
leaf cards baked into kits and hand-made irregularity."""
from more import *

# Rooms in the atlas painted by interiors.py.
SHOP_ROOMS = {'gowns': 0, 'potions': 1, 'cakes': 2, 'books': 3, 'gifts': 4, 'china': 5, 'shoes': 6, 'cafe': 7, 'flowers': 8, 'armour': 9}
HOMES = [10, 11, 12, 13]
ROYAL_ROOMS = [14, 15]
CELLS = {'leaf': 0, 'pine': 1, 'grass': 2, 'palm': 3, 'willow': 4, 'flower': 5, 'fern': 6, 'ivy': 7}


# ------------------------------------------------------------------ glazing and cards
def pane(k, outline, z=0.0, room=None, lit=None, box=None):
    """Glass filling an outline in XY, with a room seen through it."""
    if room is None: room = k.r.choice(HOMES)
    if isinstance(room, str): room = SHOP_ROOMS[room]
    if lit is None: lit = k.r.random() < 0.6
    A = np.array([p[:2] for p in outline], float)
    x0, y0, x1, y1 = box or (*A.min(0), *A.max(0))
    I = np.array(tri2([tuple(p) for p in A]))
    if not len(I): return
    a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]
    cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); I[cr < 0] = I[cr < 0][:, ::-1]
    uv = (A - (x0, y0)) / (x1 - x0, y1 - y0)
    asp = np.clip((math.log2((x1 - x0) / (y1 - y0)) + 2) / 4, 0, 1)
    d = ((room + 0.5) / 16, asp, (0.5 if lit else 0) + 0.02 + k.r.random() * 0.46)
    k.raw('pane', np.column_stack([A, np.full(len(A), z)]), np.tile((0, 0, 1), (len(A), 1)), I, uv, np.tile(d, (len(A), 1)))


class Cards:
    """Collects leaf cards and emits them in one go."""
    def __init__(s, k): s.k = k; s.P, s.N, s.U, s.C, s.I = [], [], [], [], []

    def add(s, p, R, U, cell, c, n=None, centre=None, lo=0.7, hi=1.0):
        p, R, U = V(p), V(R), V(U); i = CELLS[cell]; e = 0.004
        u0, v0 = (i % 4) / 4, 1 - (i // 4 + 1) / 2
        o = len(s.P); c = col(c) if isinstance(c, str) else np.asarray(c)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = p + R * sx + U * sy; s.P.append(q)
            s.N.append(nrm(q - V(centre) + (0, 0.3, 0)) if centre is not None else (n if n is not None else (0, 1, 0)))
            s.U.append((u0 + e + (sx + 1) / 2 * (0.25 - 2 * e), v0 + e + (sy + 1) / 2 * (0.5 - 2 * e)))
            s.C.append(c * (lo if sy < 0 else hi))
        s.I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]

    def tuft(s, p, r, cell='ivy', c='#4e7a34', n=6, sc=(1, 1, 1), size=0.8):
        p = V(p); sc = V(sc); c0 = col(c) if isinstance(c, str) else c
        for i in range(n):
            d = nrm(V(s.k.r.gauss(0, 1), s.k.r.gauss(0.3, 1), s.k.r.gauss(0, 1)))
            t = nrm(np.cross(d, V(s.k.r.uniform(-1, 1), s.k.r.uniform(-1, 1), s.k.r.uniform(-1, 1)) + 1e-3)); b = np.cross(d, t)
            q = p + d * r * sc * s.k.r.uniform(0.3, 0.75); w = r * size * s.k.r.uniform(0.8, 1.2)
            kk = s.k.r.uniform(0.8, 1.15) * (0.75 + 0.3 * (d[1] * 0.5 + 0.5))
            s.add(q, t * w + d * w * 0.4, b * w, cell, c0 * kk, centre=p - (0, r * 0.4, 0), lo=0.85)

    def done(s):
        if s.P: s.k.raw('cards', s.P, s.N, s.I, s.U, np.minimum(np.array(s.C), 1))
        s.P, s.N, s.U, s.C, s.I = [], [], [], [], []


@contextlib.contextmanager
def foliage(k):
    C = Cards(k)
    yield C
    C.done()


def bloom(k, x, y, z, r, cols=('#e04a5a', '#f0c040', '#ffffff'), n=10, green='#4a7a30', sc=(1, 0.8, 1)):
    """A mound of leaves and flowers."""
    with foliage(k) as C:
        C.tuft((x, y, z), r, 'ivy', green, max(4, n // 2 + 2), sc, 0.75)
        for i in range(n):
            a = i * 2.4; e = 0.1 + 1.3 * ((i * 0.618) % 1); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
            q = V(x, y, z) + d * r * V(sc) * 0.95; t = nrm(np.cross(d, (0.3, 1, 0.2))); b = np.cross(d, t); w = r * 0.42
            C.add(q, t * w, b * w, 'flower', k.vary(cols[i % len(cols)], 0.1), centre=(x, y - r * 0.5, z), lo=0.8)


def ivy(k, x, y, w, h, z=0.05, c='#4a6e2e', dens=1.0, cols=None):
    """Creeper climbing a wall from (x, y)."""
    with foliage(k) as C:
        for s in range(max(2, int(w * 1.5))):
            px, py = x + k.r.uniform(-w / 3, w / 3), y; top = h * k.r.uniform(0.5, 1)
            while py < y + top:
                t = (py - y) / h; r = (0.55 - 0.3 * t) * k.r.uniform(0.8, 1.2)
                a = k.r.uniform(-0.6, 0.6); R_ = V(math.cos(a), math.sin(a), k.r.uniform(-0.3, 0.3)) * r; U = V(-math.sin(a), math.cos(a), 0.25) * r
                C.add((px, py, z + k.r.uniform(0, 0.15)), R_, U, 'ivy', k.vary(c, 0.2), n=nrm((k.r.uniform(-0.4, 0.4), 0.5, 1)))
                if cols and k.r.random() < 0.4: C.add((px, py, z + 0.2), R_ * 0.6, U * 0.6, 'flower', k.r.choice(cols), n=(0, 0.5, 0.86))
                py += 0.45 / dens; px = min(x + w / 2, max(x - w / 2, px + k.r.uniform(-0.4, 0.4)))


def shrub(k, x, y, z, r, c='#4a7a30', sc=(1, 1, 1), n=None):
    """Clipped shrub: a dark core under leaf cards."""
    with k.use('leaf', k.tint(c, 0.6)): k.ball(x, y, z, r * 0.8, sc[1], sc[2], 8, sc[0])
    with foliage(k) as C: C.tuft((x, y, z), r * 1.15, 'ivy', c, n or int(10 + r * 14), sc, 0.6)


# ------------------------------------------------------------------ irregularity
def wobble(amp=0.05, freq=0.4, seed=0, lean=(0, 0), y0=0.0):
    """Low-frequency displacement for `k.bent`, plus a lean per metre of height."""
    ph = np.random.default_rng(seed).uniform(0, 6.3, 6)
    def f(W):
        x, y, z = W[:, 0] * freq, W[:, 1] * freq, W[:, 2] * freq; h = np.maximum(W[:, 1] - y0, 0)
        return W + np.stack([(np.sin(y * 1.3 + z + ph[0]) + 0.5 * np.sin(x * 2.1 + y * 1.7 + ph[1])) * amp + lean[0] * h,
                             (np.sin(x * 1.1 + z * 0.9 + ph[2]) + 0.5 * np.sin(z * 2.3 + ph[3])) * amp * 0.6 * np.minimum(h, 1),
                             (np.sin(y * 1.2 + x + ph[4]) + 0.5 * np.sin(z * 1.9 + y * 2.2 + ph[5])) * amp + lean[1] * h], 1)
    return f


def weather(y0=0.0, h=2.0, dark=0.25, var=0.06, freq=0.3, top=None):
    """Cheap shader for `k.shaded`: darker toward the ground, broad mottling."""
    def f(W, N, C):
        x, y, z = W[:, 0] * freq, W[:, 1] * freq, W[:, 2] * freq
        n = np.sin(x * 1.7 + z * 1.3 + y * 0.7) * np.sin(y * 1.9 - x * 0.8 + z * 1.1)
        t = np.clip(1 - (W[:, 1] - y0) / h, 0, 1)
        g = (1 - dark * t * t) * (1 + var * n)
        return C * g[:, None]
    return f


# ------------------------------------------------------------------ cheap solids
def fbox(k, x, y, z, w, h, d, b=0.0, skip='n'):
    """Box against a wall at z, projecting d toward +Z."""
    k.box(x, y, z + d / 2, w, h, d, b=b, skip=skip if not b else '')


def relief(k, pts, z, d, b=0.0):
    """Raised outline on a wall, no back face."""
    k.prism(pts, z, z + d, b=b, caps=(False, True))


def bar(k, a, b, w, z=0.0, d=0.05):
    """Flat strip between two points in XY, standing proud of z."""
    if d <= 0: return flat_bar(k, a, b, w, z)
    a, b = V(a), V(b); e = nrm(b - a); n = V(-e[1], e[0]) * w / 2
    A, B, C, D = a - n, b - n, b + n, a + n
    k.emit([(*A, z + d), (*B, z + d), (*C, z + d), (*D, z + d)], [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)])
    for p, q, s in ((A, B, -1), (C, D, 1)):
        k.emit([(*p, z), (*q, z), (*q, z + d), (*p, z + d)], [(*(nrm(n) * s), 0)] * 4, [(0, 1, 2), (0, 2, 3)])


_bar = bar


def mould(k, outline, prof, z=0.0, closed=False, smooth=False):
    """Sweep a profile [(out, depth), ...] around an outline in XY. Open outlines run clockwise (left jamb up, over, down)."""
    o = [V(p[:2]) for p in outline]
    if closed and area2(o) > 0: o = o[::-1]
    n = len(o); N = []
    for i in range(n):
        a = o[i - 1] if closed or i else o[0]; b = o[(i + 1) % n] if closed or i < n - 1 else o[-1]
        d0 = nrm(o[i] - a) if (closed or i) else nrm(b - o[i]); d1 = nrm(b - o[i]) if (closed or i < n - 1) else d0
        n0, n1 = V(-d0[1], d0[0]), V(-d1[1], d1[0]); m = nrm(n0 + n1); N.append(m / max(0.5, m @ n0))
    if closed: o = o + [o[0]]; N = N + [N[0]]
    o, N = np.array(o), np.array(N); P = np.array(prof, float)
    G = np.zeros((n + (1 if closed else 0), len(P), 3))
    G[..., :2] = o[:, None] + N[:, None] * P[None, :, 0:1]; G[..., 2] = z + P[None, :, 1]
    # profile listed from the outside in faces forward
    flip = P[0, 0] < P[-1, 0]
    if smooth: k.grid(G, flip=flip); return
    A = np.stack([G[:-1, :-1], G[:-1, 1:], G[1:, 1:], G[1:, :-1]], 2).reshape(-1, 4, 3)
    n_ = nrm(np.cross(A[:, 1] - A[:, 0], A[:, 3] - A[:, 0]) + np.cross(A[:, 2] - A[:, 1], A[:, 3] - A[:, 2]))
    I = (np.arange(len(A))[:, None, None] * 4 + np.array([[0, 1, 2], [0, 2, 3]])).reshape(-1, 3)
    if flip: n_, I = -n_, I[:, ::-1]
    k.emit(A.reshape(-1, 3), np.repeat(n_, 4, 0), I)


def architrave(k, o, w=0.2, d=0.12, z=0.0, closed=False, rich=True):
    prof = [(w, 0), (w * 0.9, d), (w * 0.55, d * 0.55), (w * 0.15, d * 0.7), (0, 0)] if rich else [(w, 0), (w * 0.8, d), (0, d * 0.6)]
    mould(k, o, prof, z, closed)


def skin(k, x0, x1, y0, y1, holes=(), depth=0.3, z=0.0):
    """Front face of a wall pierced by openings, with reveals running back by `depth`."""
    outer = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    notches = sorted([o for o in holes if min(p[1] for p in o) <= y0 + 1e-4], key=lambda o: o[0][0]); inner = [o for o in holes if min(p[1] for p in o) > y0 + 1e-4]
    if notches:
        outer = [(x0, y0)]
        for o in notches: outer += [tuple(p) for p in o]
        outer += [(x1, y0), (x1, y1), (x0, y1)]
    k.shape(outer, z, inner)
    for o in holes: reveal(k, o, z, depth, min(p[1] for p in o) > y0 + 1e-4)


def reveal(k, o, z, depth, bottom=True):
    pts = [tuple(p[:2]) for p in o]
    if area2(pts) > 0: pts = pts[::-1]
    if bottom: k._wall(pts, z - depth, z)
    else:
        # drop the floor edge
        i = min(range(len(pts)), key=lambda i: pts[i][1] + pts[(i + 1) % len(pts)][1])
        loop = pts[i + 1:] + pts[:i + 1]
        for a, b in zip(loop[:-1], loop[1:]):
            e = V(b) - V(a); l = np.linalg.norm(e)
            if l < 1e-6: continue
            k.emit([(*a, z - depth), (*b, z - depth), (*b, z), (*a, z)], [(e[1] / l, -e[0] / l, 0)] * 4, [(0, 1, 2), (0, 2, 3)])


def course(k, x0, x1, y, h=0.3, d=0.2, z=0.0, kind='crown', ret=0.0):
    """Horizontal moulding, optionally returned around both ends."""
    path = ([(x0, y, z - ret)] if ret else []) + [(x0, y, z), (x1, y, z)] + ([(x1, y, z - ret)] if ret else [])
    trim(k, path, h, d, kind)


def dentils(k, x0, x1, y, z=0.0, s=0.15, d=0.15):
    n = max(1, int((x1 - x0) / (s * 2)))
    for i in range(n): fbox(k, x0 + (i + 0.5) * (x1 - x0) / n, y - s * 1.3, z, s, s * 1.3, d, skip='nt')


def bracket(k, x, y, z=0.0, h=0.6, d=0.5, w=0.2):
    """Console bracket under a ledge at y."""
    prof = [(d, 0), (d, -h * 0.18), (d * 0.55, -h * 0.35), (d * 0.25, -h), (0, -h)]
    with k.at(x, y, z, -PI / 2):
        k.prism([(0, 0)] + prof, -w / 2, w / 2) if w > 0.3 else _cheek(k, prof, w)


def _cheek(k, prof, w):
    G = np.array([[(px, py, -w / 2), (px, py, w / 2)] for px, py in prof]); k.grid(G)
    o = [(0, 0)] + prof; k.shape(o, w / 2); k.shape(o, -w / 2, back=True)


def pilaster(k, x, y, h, w=0.5, d=0.15, z=0.0, flutes=0):
    fbox(k, x, y, z, w * 1.3, w * 0.8, d * 1.5, skip='nb')
    fbox(k, x, y + w * 0.8, z, w, h - w * 1.55, d, skip='ntb')
    fbox(k, x, y + h - w * 0.75, z, w * 1.3, w * 0.75, d * 1.6)
    with k.fine(): fbox(k, x, y + w * 0.8, z, w * 1.12, w * 0.15, d * 1.2, skip='nb'); fbox(k, x, y + h - w * 0.95, z, w * 1.1, w * 0.2, d * 1.2, skip='nt')
    for i in range(flutes): fbox(k, x + (i - (flutes - 1) / 2) * w / (flutes + 1), y + w, z + d, w / (flutes * 2.5), h - w * 2.1, 0.03)


def keystone(k, x, y, z=0.0, s=0.3, d=0.2):
    with k.fine(): relief(k, [(x - s * 0.35, y - s * 0.5), (x + s * 0.35, y - s * 0.5), (x + s * 0.55, y + s * 0.7), (x - s * 0.55, y + s * 0.7)], z, d)


def rusticate(k, x0, x1, y0, y1, z=0.0, rows=None, d=0.06, block=1.4):
    """Banded stone courses with deep joints."""
    rows = rows or max(1, round((y1 - y0) / 0.5)); h = (y1 - y0) / rows
    for i in range(rows):
        n = max(1, round((x1 - x0) / block)); off = 0.5 if i % 2 else 0
        xs = sorted({x0, x1, *[x0 + (j + off) * (x1 - x0) / n for j in range(n + 1) if x0 < x0 + (j + off) * (x1 - x0) / n < x1]})
        for a, b in zip(xs[:-1], xs[1:]):
            if b - a > 0.1: k.box((a + b) / 2, y0 + i * h + 0.02, z + d / 2 - 0.02, b - a - 0.04, h - 0.04, d + 0.04, b=min(0.03, d * 0.6))


def quoin_strip(k, x, y0, y1, side=1, z=0.0, s=0.45, d=0.06):
    n = int((y1 - y0) / s)
    with k.fine():
        for i in range(n):
            w = s * (1.7 if i % 2 else 1.1); fbox(k, x + side * w / 2, y0 + i * (y1 - y0) / n, z, w, (y1 - y0) / n - 0.05, d)
    with k.coarse(): fbox(k, x + side * s * 0.7, y0, z, s * 1.4, y1 - y0, d, skip='ntb')


def finial(k, x, y, z, s=1.0, n=5):
    k.lathe([(0.14 * s, 0), (0.06 * s, 0.22 * s), (0.15 * s, 0.42 * s), (0.05 * s, 0.6 * s), (0, 1.3 * s)], x, y, z, n, hard=80)


def flat_bar(k, a, b, w, z=0.0):
    a, b = V(a), V(b); e = nrm(b - a); n = V(-e[1], e[0]) * w / 2
    k.emit([(*(a - n), z), (*(b - n), z), (*(b + n), z), (*(a + n), z)], [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)])


def flat_ring(k, o, w, z=0.0):
    mould(k, o, [(w, 0), (0, 0)], z)


def pinnacle(k, x, y, z, w=0.6, h=3.0, crockets=False):
    k.box(x, y, z, w, h * 0.4, w, b=0, skip='b'); k.box(x, y + h * 0.4, z, w * 1.2, h * 0.05, w * 1.2, b=0)
    k.lathe([(w * 0.7, 0), (0.02, h * 0.55)], x, y + h * 0.45, z, 4, PI / 4, PI / 4 + TAU)
    if crockets:
        with k.fine():
            for i in range(4):
                a = PI / 4 + i * PI / 2
                for t in (0.3, 0.6):
                    r = w * 0.7 * (1 - t) + 0.05; k.box(x + math.cos(a) * r, y + h * 0.45 + h * 0.55 * t, z - math.sin(a) * r, w * 0.18, w * 0.18, w * 0.18, b=0, yaw=a)


def railing(k, a, b, h=1.0, gap=0.25, fancy=True):
    """Wrought-iron railing between two points."""
    a, b = V(a), V(b); L = np.linalg.norm(b - a); d = (b - a) / L
    with k.at(a, yaw=math.atan2(-d[2], d[0])):
        k.box(L / 2, h - 0.05, 0, L, 0.05, 0.06, b=0); k.box(L / 2, 0.08, 0, L, 0.03, 0.03, b=0)
        n = max(2, round(L / gap))
        for i in range(n + 1):
            with k.fine(i % 2 == 1): k.box(i * L / n, 0, 0, 0.025, h, 0.025, b=0, skip='tb')
        if fancy:
            with k.fine():
                k.box(L / 2, h - 0.25, 0, L, 0.025, 0.03, b=0)
                for i in range(0, n, 2):
                    cx = (i + 1) * L / n; r = L / n * 0.8
                    o = circle(min(r, h * 0.25), 8, cx, h * 0.45); mould(k, o, [(0.02, 0), (-0.02, 0.01)], 0, True); mould(k, o, [(-0.02, 0), (0.02, -0.01)], 0, True)


def balusters(k, a, b, h=1.0, gap=0.35, w=0.25, n=4):
    """Lighter stone balustrade."""
    a, b = V(a), V(b); L = np.linalg.norm(b - a); d = (b - a) / L
    with k.at(a, yaw=math.atan2(-d[2], d[0])):
        k.box(L / 2, 0, 0, L, h * 0.12, w, b=0, skip='b'); k.box(L / 2, h * 0.86, 0, L, h * 0.14, w * 1.15, b=0)
        m = max(1, int(L / gap)); r = w * 0.32; hh = h * 0.74
        with k.fine():
            for i in range(m): k.lathe([(r, 0), (r * 1.3, hh * 0.3), (r * 0.55, hh * 0.75), (r, hh)], (i + 0.5) * L / m, h * 0.12, 0, n, hard=80)
        with k.coarse():
            for i in range(0, m, 2): k.box((i + 0.5) * L / m, h * 0.12, 0, r * 2.6, hh, r * 2, b=0, skip='tb')


def glazing(k, cx, y0, w, h, kind, z, nx=2, ny=3, t=0.05, fan=True, flat=False):
    """Mullions and glazing bars inside an opening."""
    bar = (lambda k, a, b, w, z, d: flat_bar(k, a, b, w, z + d)) if flat else _bar
    if kind == 'gothic' and w > 2.5:
        for s in (-1, 1): mould(k, opening(cx + s * w / 4, y0, w / 2 - t, h - w * 0.42, 'gothic', 6), [(t, 0), (0, t), (-t, 0)], z)
        bar(k, (cx, y0), (cx, y0 + h), t * 1.5, z, t); return
    rise = {'round': w / 2, 'gothic': w * 0.69, 'ogee': w * 0.75, 'seg': w * 0.18, 'flat': 0}[kind]; top = y0 + h - rise
    for i in range(1, nx):
        x = cx - w / 2 + w * i / nx; u = abs(x - cx) / (w / 2)
        hh = (top - y0) + (rise * math.sqrt(max(0, 1 - u * u)) if kind in ('round', 'seg') else rise * (1 - u))
        bar(k, (x, y0), (x, y0 + hh), t * (1.6 if i * 2 == nx else 1), z, t)
    for j in range(1, ny + (1 if rise else 0)): bar(k, (cx - w / 2, y0 + (top - y0) * j / ny), (cx + w / 2, y0 + (top - y0) * j / ny), t, z, t * 0.8)
    if fan and kind == 'round' and w > 1.2:
        with k.fine():
            for a in (PI / 4, 3 * PI / 4): bar(k, (cx, top), (cx + math.cos(a) * w / 2, top + math.sin(a) * w / 2), t, z, t * 0.8)


def tracery(k, cx, y0, w, h, z, t=0.12):
    """Two lancets and a roundel inside a gothic opening."""
    sw = w / 2; sh = h - w * 0.45
    for s in (-1, 1): mould(k, opening(cx + s * sw / 2, y0, sw - t * 0.5, sh, 'gothic', 4)[1:-1], [(t / 2, 0), (0, t), (-t / 2, 0)], z)
    bar(k, (cx, y0), (cx, y0 + sh - sw * 0.6), t * 1.2, z, t)
    r = w * 0.2; mould(k, circle(r, 8, cx, y0 + sh + r * 0.55), [(t / 2, 0), (0, t), (-t / 2, 0)], z, True)


def shutters(k, cx, y0, w, h, c, z=0.0, ajar=0.0):
    with k.use('painted', c):
        for s in (-1, 1):
            with k.at(cx + s * (w / 2 + 0.12), y0, z + 0.03, -s * ajar * k.r.uniform(0.3, 1)):
                sw = w / 2; fbox(k, s * sw / 2, 0, 0, sw, h, 0.04)
                with k.fine():
                    for j in range(int(h / 0.22)):
                        yy = 0.12 + j * 0.22
                        if yy < h - 0.15: k.quad((s * sw / 2 - sw / 2 + 0.07, yy, 0.08), (s * sw / 2 + sw / 2 - 0.07, yy, 0.08), (s * sw / 2 + sw / 2 - 0.07, yy + 0.16, 0.04), (s * sw / 2 - sw / 2 + 0.07, yy + 0.16, 0.04))


def window_box(k, cx, y, w, z=0.0, cols=('#e04a5a', '#f080b0', '#ffffff'), c='#6a4a30'):
    with k.use('painted', c): fbox(k, cx, y - 0.3, z, w, 0.3, 0.36)
    with foliage(k) as C:
        n = max(3, int(w / 0.3))
        for i in range(n):
            x = cx - w / 2 + (i + 0.5) * w / n
            C.tuft((x, y + 0.08, z + 0.2), 0.24, 'ivy', '#4a7a30', 3)
            C.add((x, y + 0.16, z + 0.3), (0.2, 0, 0), (0, 0.17, -0.08), 'flower', k.vary(cols[i % len(cols)], 0.1), n=(0, 0.6, 0.8))
            if i % 2: C.add((x, y - 0.2, z + 0.4), (0.18, 0, 0), (0, 0.25, 0), 'willow', '#4a7a30', n=(0, 0.4, 0.9))


def canopy_awning(k, x, y, w, d=1.5, drop=0.8, c1='#8a2a3a', c2=None, z=0.0, kind='slope'):
    """Cloth awning with a scalloped valance and closed cheeks."""
    n = max(4, round(w / 0.45)); sw = w / n
    def prof(v):
        if kind == 'dome': a = v * PI / 2; return (z + d * math.sin(a), y - drop * (1 - math.cos(a)))
        return (z + d * v, y - drop * v - 0.06 * math.sin(v * PI))
    vs = np.linspace(0, 1, 5 if kind == 'dome' else 3)
    for i in range(n):
        x0 = x - w / 2 + i * sw
        with k.use('fabric', c2 if (c2 and i % 2) else c1):
            G = np.array([[(x0 + u * sw, prof(v)[1], prof(v)[0]) for u in (0, 1)] for v in vs[::-1]])
            k.grid(G); k.grid(G, flip=True)
            val = [(x0, y - drop), (x0, y - drop - 0.18), (x0 + sw / 2, y - drop - 0.28), (x0 + sw, y - drop - 0.18), (x0 + sw, y - drop)]
            k.shape(val, z + d); k.shape(val, z + d, back=True)
    with k.use('fabric', k.tint(c1, 0.85)):
        side = [(prof(v)[0], prof(v)[1]) for v in vs] + [(z + d, y - drop - 0.18), (z, y - drop - 0.18)]
        for s in (-1, 1):
            with k.at(x + s * w / 2, 0, 0, -PI / 2): k.shape(side, 0); k.shape(side, 0, back=True)
    with k.use('metal', '#2e2e32'), k.fine():
        k.rod((x - w / 2, y - drop, z + d), (x + w / 2, y - drop, z + d), 0.02, n=4, cap=False)


BANNERS = {'royal': 0, 'gold': 1, 'chevron': 2, 'diamond': 3, 'green': 4, 'purple': 5, 'white': 6, 'star': 7}


def cloth_banner(k, x, y, z, w, h, c1='#2c4a9a', c2=None, kind='royal', wave=0.06, rod=True):
    """Hanging heraldic banner from the deco atlas, with soft folds."""
    i = BANNERS.get(kind, kind if isinstance(kind, int) else 0); tall = h / w > 2.8
    rows, cols = (10 if tall else 6), 6; ph = k.r.random() * 6
    P, N, U, C, I = [], [], [], [], []
    v0, vh = (0.5, 0.5) if tall else (0.25, 0.25)
    for a in range(rows + 1):
        v = a / rows
        for b in range(cols + 1):
            u = b / cols; ph2 = u * 9 + ph + v * 1.5; amp = wave * (1.2 - v)
            f = math.sin(ph2); P.append((x + (u - 0.5) * w, y - h * (1 - v), z + wave + amp * f + wave * 1.5 * math.sin(v * 4 + ph) * (1 - v)))
            N.append(nrm((-math.cos(ph2) * amp * 9 / w, 0, 1))); U.append(((i + 0.01 + u * 0.98) / 8, v0 + 0.002 + v * (vh - 0.004))); C.append((0.86 + 0.14 * f,) * 3)
            if a and b: q = a * (cols + 1) + b; I += [(q - cols - 2, q - cols - 1, q), (q - cols - 2, q, q - 1)]
    k.raw('deco', P, N, I, U, C)
    if rod:
        with k.use('gold', '#c8a040'):
            k.rod((x - w / 2 - 0.15, y, z + wave), (x + w / 2 + 0.15, y, z + wave), 0.05, n=5)
            for s in (-1, 1): k.ball(x + s * (w / 2 + 0.18), y, z + wave, 0.09, n=6)


def pennant(k, x, y, z, L=3.0, c='#2c4a9a', yaw=0.0):
    ph = k.r.random() * 6
    with k.at(x, y, z, yaw), k.use('fabric', c):
        G = np.array([[(u * L, -v * L * 0.28 * (1 - u * 0.85) - u * u * L * 0.12, math.sin(u * 7 + ph) * L * 0.08 * u) for u in np.linspace(0, 1, 7)] for v in (1, 0)])
        k.grid(G); k.grid(G, flip=True)


def curved_roof(k, w, d, h, x=0, y=0, z=0, over=0.5, flare=0.25, n=6, ridge=None, sag=0.0):
    """Hipped roof with a concave sweep toward the eaves."""
    W, D = w / 2 + over, d / 2 + over; r = max(0, W - D) if ridge is None else ridge; rz = max(0, D - W) if ridge is None else 0
    ts = np.linspace(0, 1, n + 1)
    def ring(t):
        s = t; yy = h * (t * (1 - flare) + flare * t * t) if flare else h * t
        s = 1 - (1 - t) ** (1 + flare * 2)
        return W + (r - W) * s, D + (rz - D) * s, y + h * t
    rings = [ring(t) for t in ts]
    corners = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
    for i in range(4):
        (ax, az), (bx, bz) = corners[i], corners[(i + 1) % 4]
        G = np.array([[(x + (ax + (bx - ax) * u) * rw, yy - sag * math.sin(u * PI) * (t / n), z + (az + (bz - az) * u) * rd) for u in np.linspace(0, 1, 5 if sag else 3)] for t, (rw, rd, yy) in enumerate(rings)])
        L = np.linalg.norm(G[0, -1] - G[0, 0]); acc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[:, G.shape[1] // 2], axis=0), axis=1))])
        uv = np.stack([G[..., 0] * abs(bx - ax) / 2 + G[..., 2] * abs(bz - az) / 2, np.broadcast_to(acc[:, None], G.shape[:2])], -1)
        k.grid(G, uv)
    k.poly([(x - W, y, z - D), (x + W, y, z - D), (x + W, y, z + D), (x - W, y, z + D)])
    return rings


def pitched(k, w, d, h, x=0, y=0, z=0, over=0.5, t=0.2, flare=0.2, sag=0.15, gable=None, n=6):
    """Gabled roof, ridge along X, with swept eaves and a slight sag."""
    W, D = w / 2 + over * 0.6, d / 2 + over
    for s in (1, -1):
        G = np.zeros((n + 1, 7, 3))
        for i in range(n + 1):
            v = i / n; prof = v ** (1 + flare * 1.5)
            for j in range(7):
                u = j / 6; G[i, j] = (x + (u - 0.5) * 2 * W * s, y - over * 0.5 + (h + over * 0.5) * prof - sag * math.sin(u * PI) * (0.3 + v), z + s * D * (1 - v))
        k.grid(G); k.grid(G - (0, t, 0), flip=True)
        k.grid(np.array([G[0] - (0, t, 0), G[0]]))
        for j, f in ((0, False), (6, True)): k.grid(np.stack([G[:, j] - (0, t, 0), G[:, j]], 1), flip=f)
    if gable:
        with k.use(*gable):
            for s in (1, -1):
                with k.at(x + s * w / 2, y, z, s * PI / 2):
                    pts = [(-d / 2, -0.1), (d / 2, -0.1)] + [(d / 2 * (1 - v) * sg, (h + over * 0.5) * ((1 - (d / 2 * (1 - v)) / D) ** (1 + flare * 1.5)) - over * 0.5 - t * 0.5) for sg, vs in ((1, np.linspace(0, 1, 6)), (-1, np.linspace(1, 0, 6)[1:])) for v in vs]
                    k.shape(pts, 0)
    return y + h


def cone_roof(k, x, y, z, r, h, n=16, flare=1.2, curve=1.35, rows=7, twist=0.0):
    G = np.zeros((rows + 1, n, 3))
    for i in range(rows + 1):
        t = i / rows; rr = r * flare * (1 - t) ** curve + 0.03
        for j in range(n):
            a = j / n * TAU; G[i, j] = (x + math.cos(a) * rr + twist * t * t * r, y + h * t, z - math.sin(a) * rr)
    k.grid(G, wrap=True); k.lathe([(r * 0.8, y + 0.1), (r * flare + 0.03, y)], x, 0, z, n)
