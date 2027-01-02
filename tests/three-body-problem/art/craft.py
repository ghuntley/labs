"""Richer building blocks for remodelled props: cushions, draped cloth, joinery, turned legs, swept sections and fittings.
Every function takes the bkit Model first. Game space: +Y up, +Z forward."""
import math, random
from contextlib import contextmanager
import numpy as np
from mathutils import Vector, Matrix, noise
from bkit import M, ATLAS, FACES

TAU = math.tau


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def nz(P, f=1.0, seed=0):
    """Smooth noise in about -1..1 at each point."""
    o = Vector((seed * 3.17, seed * 1.31, seed * 7.7))
    return np.array([noise.noise(Vector(p) * f + o) for p in np.asarray(P).reshape(-1, 3)]).reshape(np.shape(P)[:-1])


@contextmanager
def at(m, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    """Build in a local frame."""
    part = m.cur; k = len(m.parts[part]); yield
    mx = M((x, y, z), (rx, ry, rz), s); R = np.array(mx.to_3x3())
    for ob, _ in m.parts[part][k:]:
        ob.data.transform(mx); ob.data.update()
        ex = m.extra.get(ob.name)
        if ex:
            if 'facing' in ex: v = R @ ex['facing']; ex['facing'] = v / np.linalg.norm(v)
            if 'grain' in ex: ex['grain'] = int(np.argmax(np.abs(R[:, ex['grain']])))


@contextmanager
def fine(m):
    m.fine(True); yield; m.fine(False)


def grid_faces(nu, nv, wrap=False, off=0):
    F = []
    for j in range(nv - 1):
        for i in range(nu if wrap else nu - 1):
            a, b = off + j * nu + i, off + j * nu + (i + 1) % nu
            F.append((a, b, b + nu, a + nu))
    return F


def surf(m, mat, P, wrap=False, uv=None, caps=False, **k):
    """A sheet through a (rows, cols, 3) array of points."""
    P = np.asarray(P, float); nv, nu = P.shape[:2]; V = P.reshape(-1, 3); F = grid_faces(nu, nv, wrap)
    if caps and wrap: F += [tuple(range(nu))[::-1], tuple(range((nv - 1) * nu, nv * nu))]
    if uv is None and k.get('tile'):
        u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)); uv = np.stack([u, v], -1)
    for key in ('tint', 'wear'):
        if k.get(key) is not None and not isinstance(k[key], (int, float, tuple)): q = np.asarray(k[key]).reshape(len(V), -1); k[key] = q[:, 0] if q.shape[1] == 1 else q
    return m.mesh(mat, V, F, None if uv is None else np.asarray(uv).reshape(-1, 2), **k)


# ---------------------------------------------------------------- soft goods
def _axis(h, r, n, e=3):
    """Samples across a rounded box, denser in the rounding."""
    inner = np.linspace(-h + r, h - r, max(2, n))
    t = np.tan(np.linspace(0, math.pi / 4, e + 1))[1:] * r
    return np.concatenate([(-h + r - t)[::-1], inner, h - r + t])


def cushion(m, mat, c, s, r=.05, puff=.03, sag=0, crease=.008, seed=0, rot=(0, 0, 0), res=.07, tuft=None, pipe=None, pinch=0, bend=0, taper=0, under=.3, wear=.5, e=2, shape=None, tile=None, flat_bottom=False):
    """An upholstered cushion of size s. Its broad face looks along +y.
    puff swells the middle, sag presses a hollow into it, pinch thins the edges like a pillow,
    tuft=(nx, nz, depth) buttons it, bend curves it about x, shape(P) may move points."""
    h = np.array(s, float) / 2; r = min(r, *(h * .98))
    ax = [_axis(h[i], r, int(round((2 * h[i] - 2 * r) / res)) + 1, e) for i in range(3)]
    V, F, key = [], [], {}
    def vid(i, j, k):
        q = (i, j, k)
        if q not in key: key[q] = len(V); V.append((ax[0][i], ax[1][j], ax[2][k]))
        return key[q]
    n = [len(a) for a in ax]
    for a in range(3):
        b, cc = (a + 1) % 3, (a + 2) % 3
        for side in (0, n[a] - 1):
            for i in range(n[b] - 1):
                for j in range(n[cc] - 1):
                    q = []
                    for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        t = [0, 0, 0]; t[a] = side; t[b] = i + di; t[cc] = j + dj; q.append(vid(*t))
                    F.append(tuple(q) if side else tuple(q[::-1]))
    V = np.array(V); core = np.clip(V, -h + r, h - r); d = V - core; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    P = core + d * r
    u, w = P[:, 0] / h[0], P[:, 2] / h[2]
    dome = np.clip(1 - np.abs(u) ** 2.5, 0, 1) * np.clip(1 - np.abs(w) ** 2.5, 0, 1)
    top = np.clip(d[:, 1], 0, 1); bot = np.clip(-d[:, 1], 0, 1)
    rng = random.Random(seed); ox, oz = rng.uniform(-.2, .2), rng.uniform(-.1, .25)
    hollow = np.exp(-(((u - ox) / .55) ** 2 + ((w - oz) / .55) ** 2))
    disp = puff * dome * (top + bot * (0 if flat_bottom else under)) - sag * hollow * top
    # sides bulge a little
    side = np.clip(1 - (P[:, 1] / h[1]) ** 2, 0, 1)
    P = P + d * (puff * .25 * side * (1 - np.abs(d[:, 1])))[:, None]
    cav = np.zeros(len(P))
    if tuft:
        tx, tz, td = tuft
        for i in range(tx):
            for j in range(tz):
                cx = ((i + .5 + (.25 if j % 2 else -.25) * (tz > 1)) / tx * 2 - 1) * .85 * h[0]; cz = ((j + .5) / tz * 2 - 1) * .8 * h[2]
                dx, dz = P[:, 0] - cx, P[:, 2] - cz; rr = np.hypot(dx, dz); sp = min(2 * h[0] / tx, 2 * h[2] / tz)
                g = np.exp(-(rr / (sp * .28)) ** 2)
                fold = np.exp(-(np.minimum(np.abs(dx - dz), np.abs(dx + dz)) / (sp * .07)) ** 2) * np.exp(-(rr / (sp * .8)) ** 2)
                disp -= (g + fold * .45) * td * top; cav = np.maximum(cav, (g + fold * .5) * top)
        disp += td * .4 * top * dome
    if crease:
        # puckers run in from the seams
        edge = np.maximum(np.abs(u), np.abs(w)); near = ss(.45, .95, edge)
        along = np.where(np.abs(u) > np.abs(w), P[:, 2], P[:, 0])
        Q = np.stack([along * 9, P[:, 1] * 3 + (np.abs(u) > np.abs(w)) * 5, np.sign(u + w) * 3], 1)
        cr = nz(Q, 1.0, seed); broad = nz(P, 3.0, seed + 11)
        ridge = -np.abs(cr) * 1.6 + .5
        amt = crease * (ridge * near * 1.3 + broad * .9) * (1 - bot * (1 if flat_bottom else .5))
        P = P + d * amt[:, None]; cav = np.maximum(cav, np.clip(-amt / (crease * 1.5), 0, 1) * .5)
    P[:, 1] += disp * np.where(d[:, 1] >= 0, 1, -1)
    if pinch:
        k = 1 - pinch * (1 - dome ** .6); P[:, 1] *= k
    if taper: P[:, 0] *= 1 - taper * (w * .5 + .5)
    if bend: P[:, 1] += bend * u ** 2
    if shape: P = shape(P)
    cav = np.clip(cav + hollow * top * min(1, sag * 15) * .5, 0, 1)
    tint = 1 - cav * .35
    wr = np.clip((dome * top * .8 + (1 - np.abs(d[:, 1])) * .3) * wear, 0, 1) * (1 - cav)
    mx = M(c, rot)
    if tile:
        uv = np.stack([u * .5 + .5, .5 - w * .5], 1); ob = m.mesh(mat, P, F, uv, tile, tint=tint, wear=wr, smooth=180, mx=mx)
    else: ob = m.mesh(mat, P, F, tint=tint, wear=wr, smooth=180, mx=mx)
    if pipe:
        pm, pr = pipe if isinstance(pipe, tuple) else (mat, .006)
        for sy in ((1,) if pinch else (1, -1)):
            yy = 0 if pinch else sy * (h[1] - r * .3); ins = 0 if pinch else r * .3
            path = rrect(h[0] - ins, h[2] - ins, max(r - ins, .01) + (.0), 4)
            path = np.array([(x, yy, z) for x, z in path])
            if taper: path[:, 0] *= 1 - taper * (path[:, 2] / h[2] * .5 + .5)
            if bend: path[:, 1] += bend * (path[:, 0] / h[0]) ** 2
            if shape: path = shape(path)
            with fine(m): sweep(m, pm, path, circle(pr, 4), closed=True, mx=mx)
    return ob


def rrect(hx, hz, r, n=4):
    """Outline of a rounded rectangle."""
    r = min(r, hx, hz); out = []
    for cx, cz, a0 in ((hx - r, hz - r, 0), (-hx + r, hz - r, 90), (-hx + r, -hz + r, 180), (hx - r, -hz + r, 270)):
        for a in np.linspace(a0, a0 + 90, n): out.append((cx + r * math.cos(math.radians(a)), cz + r * math.sin(math.radians(a))))
    return out


def drape(m, mat, c, w, l, drop=(.2, .2, .2, 0), fold=.02, seed=0, res=.06, th=.015, rot=(0, 0, 0), rumple=.02, tile=None, r=.05):
    """Cloth laid over a w x l top at c, hanging down on the -x, +x, +z, -z sides."""
    dl, dr, df, db = drop
    xs = np.linspace(-w / 2 - dl, w / 2 + dr, max(6, int((w + dl + dr) / res))); zs = np.linspace(-l / 2 - db, l / 2 + df, max(6, int((l + df + db) / res)))
    X, Z = np.meshgrid(xs, zs)
    ox = np.maximum(np.abs(X) - (w / 2 - r), 0); oz = np.maximum(np.abs(Z) - (l / 2 - r), 0); o = np.hypot(ox, oz)
    ang = np.minimum(o / r, math.pi / 2); out = r * np.sin(ang); down = r * (1 - np.cos(ang)) + np.maximum(o - r * math.pi / 2, 0)
    P0 = np.stack([X, np.zeros_like(X), Z], -1)
    n1 = nz(P0, 2.2, seed); n2 = nz(P0 * [1, 1, .5], 5, seed + 3)
    hang = ss(0, .25, down)
    ripple = np.sin((X + Z) * 22 + n1 * 4) * fold * hang + n2 * fold * .5 * hang
    k = (out + ripple + hang * .01) / np.maximum(o, 1e-6)
    px = np.where(ox > 0, np.sign(X) * (w / 2 - r + ox * k), X); pz = np.where(oz > 0, np.sign(Z) * (l / 2 - r + oz * k), Z)
    lift = (n1 * .6 + .4 + (np.abs(n2) - .3)) * rumple * (1 - hang)
    P = np.stack([px, -down + lift + th, pz], -1)
    tint = 1 - np.clip(-n2, 0, 1) * .25 - hang * .1
    # underside so that hems have thickness
    Q = P.copy(); Q[..., 1] -= th * (1 - hang); Q[..., 0] -= np.sign(X) * th * hang * (ox > 0); Q[..., 2] -= np.sign(Z) * th * hang * (oz > 0)
    mx = M(c, rot)
    uv = np.stack([(X - xs[0]) / (xs[-1] - xs[0]), 1 - (Z - zs[0]) / (zs[-1] - zs[0])], -1) if tile else None
    surf(m, mat, P[:, ::-1], tint=tint[:, ::-1], mx=mx, smooth=180, tile=tile, uv=None if uv is None else uv[:, ::-1])
    surf(m, mat, Q, tint=.6, mx=mx, smooth=180)
    ring = lambda A: np.concatenate([A[0, :], A[1:, -1], A[-1, -2::-1], A[-2:0:-1, 0]])
    surf(m, mat, np.stack([ring(P), ring(Q)]), wrap=True, mx=mx, smooth=180, recalc=False, two=True)


def cloth(m, mat, fn, nu, nv, th=.01, **k):
    """A two-sided sheet from fn(u, v) -> points, u and v in 0..1."""
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    P = np.asarray(fn(u, v), float)
    if k.get('tile'): k.setdefault('uv', np.stack([u, v], -1))
    return surf(m, mat, P, two=True, smooth=180, **k)


# ---------------------------------------------------------------- sweeps
def circle(r, n=8): return [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, TAU, n, endpoint=False)]


def rect(w, h, b=0):
    x, y = w / 2, h / 2
    if not b: return [(x, y), (-x, y), (-x, -y), (x, -y)]
    return [(x, y - b), (x - b, y), (-x + b, y), (-x, y - b), (-x, -y + b), (-x + b, -y), (x - b, -y), (x, -y + b)]


def spline(pts, sub=4):
    P = [np.array(p, float) for p in pts]; E = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out = []
    for i in range(len(P) - 1):
        a, b, c, d = E[i:i + 4]
        for j in range(sub):
            t = j / sub; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-1]); return np.array(out)


def fillet(pts, r, n=4):
    """Round the corners of a polyline."""
    P = [np.array(p, float) for p in pts]; out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); k = min(r, la / 2, lc / 2)
        p, q = b + (a - b) / la * k, b + (c - b) / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    out.append(P[-1]); return np.array(out)


def sweep(m, mat, path, prof, closed=False, scale=None, up=None, smooth=50, caps=True, **k):
    """Carry a 2D section along a path. scale: one factor (or pair) per path point."""
    P = np.asarray(path, float); S = np.asarray(prof, float); n = len(P)
    if closed: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    else: T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    if up is None:
        up = np.array([0, 1., 0]) if abs(T[0][1]) < .9 else np.array([0, 0, 1.])
        if closed:
            nn = np.cross(P[1] - P[0], P[n // 2] - P[0]) + np.cross(P[n // 3] - P[0], P[2 * n // 3] - P[0])
            if np.linalg.norm(nn) > 1e-9: up = nn / np.linalg.norm(nn)
    up = np.asarray(up, float); A = np.cross(T[0], up)
    if np.linalg.norm(A) < 1e-6: A = np.cross(T[0], [1., 0, 0])
    A /= np.linalg.norm(A); rings = []
    sc = np.ones((n, 2)) if scale is None else np.broadcast_to(np.asarray(scale, float).reshape(n, -1), (n, 2))
    for i in range(n):
        if closed: A = np.cross(T[i], up)
        else: A = A - T[i] * (A @ T[i])
        A = A / (np.linalg.norm(A) + 1e-12); B = np.cross(A, T[i])
        rings.append(P[i] + S[:, :1] * sc[i, 0] * A + S[:, 1:] * sc[i, 1] * B)
    R = np.array(rings)
    if closed: R = np.concatenate([R, R[:1]])
    nu = len(S); nv = len(R)
    V = R.reshape(-1, 3); F = grid_faces(nu, nv, True)
    if closed:
        V = V[:-nu]; F = [tuple(i % (nu * n) for i in f) for f in F]
    elif caps: F += [tuple(range(nu)), tuple(range((nv - 1) * nu, nv * nu))]
    return m.mesh(mat, V, F, smooth=smooth, recalc=True, **k)


def pipe(m, mat, pts, r, n=8, bend=None, seg=3, **k):
    """A pipe with rounded elbows."""
    return sweep(m, mat, fillet(pts, bend if bend is not None else r * 2.5, seg), circle(r, n), smooth=70, **k)


def rod(m, mat, a, b, w, h=None, bev=0, **k):
    """A squared bar between two points."""
    return sweep(m, mat, [a, b], rect(w, h or w, bev), smooth=30, **k)


def revolve(m, mat, prof, c=(0, 0, 0), n=24, rot=(0, 0, 0), arc=TAU, a0=0, wob=None, tile=None, sub=None, smooth=50, **k):
    """Turn a (radius, height) profile about y. wob(angle, t) scales the radius. With a tile, u runs around and v along the profile."""
    prof = np.asarray(prof, float); full = arc >= TAU - 1e-6
    cols = n + 1 if (tile or not full) else n
    a = a0 + np.linspace(0, arc, n + 1)[:cols]
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); t = L / max(L[-1], 1e-9)
    A, Tt = np.meshgrid(a, t); R = np.repeat(prof[:, :1], cols, 1); Y = np.repeat(prof[:, 1:], cols, 1)
    if wob: R = R * wob(A, Tt)
    P = np.stack([np.sin(A) * R, Y, np.cos(A) * R], -1)
    uv = np.stack([(A - a0) / arc, Tt], -1) if tile else None
    return surf(m, mat, P, wrap=full and not tile, uv=uv, tile=tile, sub=sub, smooth=smooth, mx=M(c, rot), **k)


def turned(m, mat, c, h, r, style='baluster', n=12, **k):
    """A turned leg or post standing on c."""
    S = {'baluster': [(0, 0), (.6, 0), (.7, .04), (.55, .1), (.6, .3), (1, .55), (.9, .68), (.55, .78), (.8, .82), (.8, .86), (.6, .9), (.9, 1), (0, 1)],
         'taper': [(0, 0), (.55, 0), (.6, .03), (1, .9), (1, 1), (0, 1)],
         'spool': [(0, 0), (.8, 0), (1, .08), (.6, .2), (.6, .4), (.95, .5), (.6, .6), (.6, .8), (1, .92), (.8, 1), (0, 1)],
         'bun': [(0, 0), (.6, 0), (1, .4), (.95, .7), (.7, 1), (0, 1)],
         'column': [(0, 0), (1, 0), (1, .05), (.8, .08), (.9, .11), (.7, .14), (.65, .86), (.85, .9), (.75, .93), (1, .96), (1, 1), (0, 1)]}[style]
    return revolve(m, mat, [(a * r, b * h) for a, b in S], c, n, **k)


# ---------------------------------------------------------------- joinery
def slab(m, mat, c, w, d, t, r=.02, edge=.008, n=4, rot=(0, 0, 0), **k):
    """A top with rounded corners and eased edges; c is its centre."""
    o = np.array(rrect(w / 2, d / 2, max(r, edge * 1.01), n)); e = min(edge, t / 2.2)
    def ring(ins, y):
        q = np.array(rrect(w / 2 - ins, d / 2 - ins, max(r - ins, .002), n)); return np.column_stack([q[:, 0], np.full(len(q), y), q[:, 1]])
    R = [ring(e, -t / 2), ring(e * .3, -t / 2 + e * .3), ring(0, -t / 2 + e), ring(0, t / 2 - e), ring(e * .3, t / 2 - e * .3), ring(e, t / 2)]
    return surf(m, mat, np.array(R), wrap=True, caps=True, recalc=True, smooth=50, mx=M(c, rot), **k)


def planks(m, mat, c, w, d, t, n=4, gap=.003, seed=0, along='x', bev=.004, jit=.0015):
    rng = random.Random(seed); mats = mat if isinstance(mat, (list, tuple)) else [mat]
    span = d if along == 'x' else w; pw = span / n
    for i in range(n):
        o = -span / 2 + pw * (i + .5); L = (w if along == 'x' else d) - rng.uniform(0, jit * 6); y = c[1] - rng.uniform(0, jit)
        p, s = ((c[0], y, c[2] + o), (L, t, pw - gap)) if along == 'x' else ((c[0] + o, y, c[2]), (pw - gap, t, L))
        m.tint(m.box(rng.choice(mats), p, s, bev, seg=1), rng.uniform(.85, 1.12))


def leg(m, mat, x, z, h, r, foot=.65, y0=0, splay=(0, 0), bev=.005):
    """A square tapered leg whose top is at (x, y0 + h, z)."""
    top = np.array(rect(r * 2, r * 2, bev)); bot = top * foot
    R = np.array([np.column_stack([bot[:, 0] + x + splay[0], np.full(8, y0), bot[:, 1] + z + splay[1]]),
                  np.column_stack([top[:, 0] + x, np.full(8, y0 + h * .8), top[:, 1] + z]), np.column_stack([top[:, 0] + x, np.full(8, y0 + h), top[:, 1] + z])])
    return surf(m, mat, R, wrap=True, caps=True, recalc=True, smooth=30)


def framed(m, mat, c, w, h, t=.02, rail=.06, inner=None, face='+z', raise_=.006):
    """A frame-and-panel door or side. c is the centre of its back."""
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with at(m, *c, ry=ry):
        for s in (1, -1):
            m.box(mat, (s * (w / 2 - rail / 2), 0, t / 2), (rail, h, t), .004, seg=1)
            m.box(mat, (0, s * (h / 2 - rail / 2), t / 2), (w - 2 * rail, rail, t * .96), .004, seg=1)
        m.box(inner or mat, (0, 0, t * .3), (w - 2 * rail + .01, h - 2 * rail + .01, t * .5), 0)
        if raise_: m.box(inner or mat, (0, 0, t * .55), (w - 2 * rail - .05, h - 2 * rail - .05, t * .3 + raise_), min(.012, t * .4), seg=1)


def pull(m, c, w=.12, mat='brass', face='+z', vert=False, out=.025, r=.006):
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with at(m, *c, ry=ry, rz=90 if vert else 0), fine(m):
        pipe(m, mat, [(-w / 2, 0, 0), (-w / 2, 0, out), (w / 2, 0, out), (w / 2, 0, 0)], r, 5, bend=out * .5, seg=2)


def knob(m, c, r=.015, mat='brass', face='+z'):
    rot = {'+z': (90, 0, 0), '-z': (-90, 0, 0), '+x': (0, 0, -90), '-x': (0, 0, 90), '+y': (0, 0, 0)}[face]
    with fine(m): revolve(m, mat, [(0, 0), (r * .7, 0), (r * .4, r * .5), (r, r * 1.1), (r * .8, r * 1.6), (0, r * 1.7)], c, 10, rot)


def drawer(m, mat, c, w, h, t=.02, handle='brass', kind='pull', face='+z'):
    ry = {'+z': 0, '-z': 180, '+x': 90, '-x': -90}[face]
    with at(m, *c, ry=ry):
        m.box(mat, (0, 0, t / 2), (w, h, t), .005, seg=1)
        m.box(mat, (0, 0, t), (w - .05, h - .05, .008), .004, seg=1)
        if kind == 'pull': pull(m, (0, 0, t + .004), min(.14, w * .35), handle)
        elif kind == 'knob': knob(m, (0, 0, t + .004), .016, handle)
        elif kind == 'two':
            for s in (1, -1): knob(m, (s * w * .28, 0, t + .004), .015, handle)


def bolts(m, mat, pts, r, axis=(0, 0, 1), h=None):
    a = np.array(axis, float); h = h or r * .7
    with fine(m):
        for p in pts: p = np.array(p, float); m.cyl(mat, p, p + a * h, r, r * .85, 6, smooth=0)


def bolt_ring(m, mat, c, R, n, r, axis='y'):
    for i in range(n):
        a = i / n * TAU; u, v = math.cos(a) * R, math.sin(a) * R
        d, o = {'y': ((0, 1, 0), (u, 0, v)), 'z': ((0, 0, 1), (u, v, 0)), 'x': ((1, 0, 0), (0, u, v)), '-x': ((-1, 0, 0), (0, u, v))}[axis]
        bolts(m, mat, [np.add(c, o)], r, d)


def book(m, c, t, h, d, i, lean=0, ry=0, cover=None):
    """A standing book with its spine toward +z; c is the middle of its foot."""
    cols = ['book1', 'book2', 'book3', 'book4', 'book5', 'oldpaper', 'wood', 'slate', 'book1', 'book5', 'kraft', 'book5']
    i %= 32; col = cover or cols[(i * 5 + i // 12) % 12]
    with at(m, *c, ry=ry, rz=lean):
        x, z = t / 2, d / 2; b = min(t * .18, .006)
        # spine bulges; covers and page block
        sec = [(-x, -z), (-x, z - b), (-x * .5, z), (x * .5, z), (x, z - b), (x, -z)]
        V = [(px, y, pz) for y in (0, h) for px, pz in sec]
        F = [(k, k + 1, k + 7, k + 6) for k in (1, 2, 3)]
        us = [0, 0, .25, .75, 1, 1]; uv = [(us[k], 0) for k in range(6)] + [(us[k], 1) for k in range(6)]
        m.mesh('decal', V, F, uv, 'spines', (i / 32 + .002, 0, (i + 1) / 32 - .002, 1), smooth=60)
        m.mesh(col, V, [(0, 1, 7, 6), (4, 5, 11, 10)], smooth=0)
        q = [(-x, h - .004, -z + .004), (-x, h - .004, z - b), (x, h - .004, z - b), (x, h - .004, -z + .004)]
        m.mesh('oldpaper', q, [(0, 1, 2, 3)], smooth=0)


def lying_book(m, c, w, t, d, i=0, ry=0, cover=None, top=None):
    cols = ['book1', 'book2', 'book3', 'book4', 'book5', 'oldpaper', 'wood', 'slate', 'book1', 'book5', 'kraft', 'book5']
    i %= 32; col = cover or cols[(i * 5 + i // 12) % 12]; b = min(.004, t * .15)
    with at(m, *c, ry=ry):
        for y in (b / 2, t - b / 2): m.box(col, (0, y, 0), (w, b, d), b * .4, seg=1)
        m.box('oldpaper', (-.002, t / 2, 0), (w - .01, t - 2 * b, d - .01), 0)
        m.box(col, (w / 2 - b, t / 2, 0), (b * 2, t, d), b * .8, seg=1)
        # spine reads along z
        x = w / 2 + .0005
        m.mesh('decal', [(x, 0, d / 2), (x, t, d / 2), (x, t, -d / 2), (x, 0, -d / 2)], [(0, 3, 2, 1)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'spines', (i / 32 + .002, 0, (i + 1) / 32 - .002, 1), smooth=0)
        if top: m.decal(top, (0, t, 0), w * .98, d * .98, '+y', mat=col, lift=.0008)


class Registry(dict):
    def model(self, name=None, ao=.6, lod=0):
        def deco(f):
            def run(m): m.lod = lod; f(m)
            self.setdefault('remodel', []).append((name or f.__name__, ao, run)); return f
        return deco
