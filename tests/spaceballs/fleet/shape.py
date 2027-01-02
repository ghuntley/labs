"""More modelling helpers: parametric skins, shells, curves, limbs and organic blobs."""
from mk import *


def curve(keys):
    """Smooth interpolation through [(t, v), ...] or [(t, v0, v1, ...)]. Returns f(t)."""
    K = np.array(keys, float); t = K[:, 0]; V = K[:, 1:]
    # monotone-ish cubic hermite
    d = np.diff(V, axis=0) / np.diff(t)[:, None]
    M = np.zeros_like(V)
    for i in range(1, len(t) - 1):
        a, b = d[i - 1], d[i]
        M[i] = np.where(a * b > 0, 2 * a * b / np.where(a + b == 0, 1, a + b), 0)
    def f(x):
        x = min(max(x, t[0]), t[-1]); i = min(max(np.searchsorted(t, x) - 1, 0), len(t) - 2)
        h = t[i + 1] - t[i]; u = (x - t[i]) / h
        r = (2 * u ** 3 - 3 * u ** 2 + 1) * V[i] + (u ** 3 - 2 * u ** 2 + u) * h * M[i] + (-2 * u ** 3 + 3 * u ** 2) * V[i + 1] + (u ** 3 - u ** 2) * h * M[i + 1]
        return float(r[0]) if len(r) == 1 else r
    return f


def patch(f, nu, nv, u=(0, 1), v=(0, 1)):
    """Sample f(u, v) -> (x, y, z) on a grid."""
    us, vs = np.linspace(*u, nu + 1), np.linspace(*v, nv + 1)
    return np.array([[f(a, b) for a in us] for b in vs], float)


def facing(g, out):
    """Flip g so that its normals point along `out` (a direction) on average."""
    return g.flip() if (g.N @ np.asarray(out, float)).sum() < 0 else g


def outward(g, c):
    return g.flip() if ((g.P - np.asarray(c, float)) * g.N).sum() < 0 else g


def skin(P, out=None, c=None, **k):
    g = g_grid(P, **k)
    if out is not None: g = facing(g, out)
    if c is not None: g = outward(g, c)
    return g


def shell(P, t, out=None, c=None, inner=True):
    """Give an open grid thickness. Returns (outer, inner, rim)."""
    P = np.asarray(P, float); nv, nu = P.shape[0] - 1, P.shape[1] - 1
    g = skin(P, out, c); N = g.N.reshape(nv + 1, nu + 1, 3)
    Q = P - N * t
    gi = skin(Q, -N.mean((0, 1))) if inner else None
    def edge(A): return np.concatenate([A[0, :-1], A[:-1, -1], A[-1, :0:-1], A[:0:-1, 0]])
    a, b = edge(P), edge(Q); a = np.concatenate([a, a[:1]]); b = np.concatenate([b, b[:1]])
    rim = g_grid(np.stack([a, b]), flat=True)
    rim = outward(rim, P.reshape(-1, 3).mean(0))
    return g, gi, rim


def slabg(P, t, out=None, c=None):
    return cat(shell(P, t, out, c))


def quadpatch(a, b, c, d, nu=4, nv=4, bulge=0., n=None):
    """Bilinear patch a->b along u, a->d along v."""
    a, b, c, d = map(lambda q: np.asarray(q, float), (a, b, c, d))
    nn = unit(np.cross(b - a, d - a)) if n is None else np.asarray(n, float)
    return patch(lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v + nn * bulge * math.sin(u * math.pi) * math.sin(v * math.pi), nu, nv)


def resample(pts, n):
    P = np.asarray(pts, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n); return np.stack([np.interp(s, d, P[:, i]) for i in range(P.shape[1])], 1)


def limb(pts, radii, n=12, k=4, flat=1., up=None, caps=True, prof=None):
    """A smooth tapered tube through control points. radii per control point."""
    P = spline(pts, k); t = np.linspace(0, len(pts) - 1, len(P))
    R_ = np.interp(t, np.arange(len(pts)), radii)
    return g_tube(P, R_, n, caps, flat, up, prof=prof)


def sweep(pts, secs, n=12, k=4, up=(0, 1, 0), caps=True, e=2.):
    """Sweep elliptical sections (half width, half height) along a smooth path."""
    P = spline(pts, k) if k > 1 else np.asarray(pts, float); t = np.linspace(0, len(pts) - 1, len(P))
    S_ = np.asarray(secs, float); W = np.interp(t, np.arange(len(pts)), S_[:, 0]); H = np.interp(t, np.arange(len(pts)), S_[:, 1])
    tg = unit(np.gradient(P, axis=0)); a = np.linspace(0, TAU, n, endpoint=False)
    ca, sa = np.cos(a), np.sin(a); ca = np.sign(ca) * np.abs(ca) ** (2 / e); sa = np.sign(sa) * np.abs(sa) ** (2 / e)
    rings = []
    for i, p in enumerate(P):
        u = unit(np.cross(up, tg[i])); w = np.cross(tg[i], u)
        rings.append(p + u * (ca * W[i])[:, None] + w * (sa * H[i])[:, None])
    return g_loft(rings, caps=caps)


def column(secs, n=16, e=2., **k):
    """Vertical loft: secs (y, halfw, halfd[, z[, x[, e]]])."""
    rings = []
    for s in secs:
        y, w, d = s[:3]; z = s[3] if len(s) > 3 else 0; x = s[4] if len(s) > 4 else 0; ee = s[5] if len(s) > 5 else e
        q = superellipse(max(w, 1e-4), max(d, 1e-4), ee, n, x, z); rings.append(np.column_stack([q[:, 0], np.full(n, y), q[:, 1]]))
    return g_loft(rings, **k)


def smoothsecs(secs, k=3):
    return spline(np.array(secs, float), k)


def blob(r, s=(1, 1, 1), n=16, f=None):
    """Ellipsoid, optionally displaced by f(P, N) -> P."""
    g = g_sphere(r, n, max(6, n * 2 // 3))
    g = weld(G(g.P, g.N, np.zeros_like(g.UV), g.I))
    P = g.P * np.asarray(s, float)
    if f is not None: P = f(P, unit(g.P))
    N = vnormals(P, g.I)
    return G(P, N, boxuv(P, N), g.I)


def tint(g, f):
    """Per-vertex colour multiplier f(P, N) -> (n, 3) or (n,)."""
    c = np.asarray(f(g.P, g.N), float)
    C = np.ones((len(g.P), 4)); C[:, :3] = c[:, None] if c.ndim == 1 else c
    return G(g.P, g.N, g.UV, g.I, g.E, C)


def mirrorx(g): return g.xf(S(-1, 1, 1))


def both(g): return cat([g, mirrorx(g)])


def louvers(m, mt, back, w, h, n, d=.02):
    """Slatted vent in local XY facing +Z."""
    m.box(back, (0, 0, 0), (w, h, d * .5), skip='-z')
    if not m.hi: n = max(2, n // 2)
    for i in range(n):
        m.box(mt, (0, -h / 2 + (i + .5) * h / n, d * .5), (w, h / n * .55, d * .6), rot=(25, 0, 0), skip='-z')


def rivets(m, mt, a, b, n, r, normal=(0, 1, 0)):
    if not m.hi: return
    a, b = np.asarray(a, float), np.asarray(b, float)
    g = g_sphere(r, 6, 2, True)
    for i in range(n): m.add(g, mt, frame(a + (b - a) * (i / max(1, n - 1)), normal))


def foil(x, y, z0, z1, t, n=None):
    c = z1 - z0
    return [(x, y, z1), (x, y + t * .4, z1 - c * .08), (x, y + t * .5, z1 - c * .25), (x, y + t * .35, z0 + c * .3), (x, y + t * .08, z0),
            (x, y - t * .08, z0), (x, y - t * .35, z0 + c * .3), (x, y - t * .5, z1 - c * .25), (x, y - t * .4, z1 - c * .08)]


def nozzle(m, p, r, L_, mt, col='#6aa8ff', ch=1, k=1., plume=6, n=16):
    """Small engine bell opening toward -Z with its mouth at p."""
    x, y, z = p
    m.lathe(mt, [(r * .75, -L_), (r * .9, -L_ * .5), (r * 1.05, 0), (r * .92, 0), (r * .65, -L_ * .6)], n, p, axis='-z')
    m.cyl(glow(col, 5, chan=ch), (x, y, z + L_ * .55), r * .7, r * .05, n, axis='-z')
    m.lamp((x, y, z - r * .3), col, r * 2.8, ch, (0, 0, -1), k=1.1 * k)
    if plume: m.lamp((x, y, z), col, r * 1.1, ch, (0, 0, -1), len=r * plume, k=.9 * k)


def seam(m, mt, pts, r=.006):
    if m.hi: m.tube(mt, pts, r, 4, caps=False)


def cushion(m, mt, p, size, r=.05, rot=(0, 0, 0), puff=0.):
    if not m.hi: return m.box(mt, p, size, rot=rot)
    return m.add(g_cushion(*size, r, 2, puff), mt, X(p, rot))
