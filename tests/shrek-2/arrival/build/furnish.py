"""Interior craft: turned and lofted forms, joinery, soft furnishings, tableware, food and rustic clutter."""
from craft import *
import scans
from prints import uv as puv, CELLS as PRINTS
from scans import put


# ------------------------------------------------------------------ forms
class Lod:
    k = 1.0  # scales tessellation of the helpers below


def seg_(n, lo=4): return max(min(n, lo), int(round(n * Lod.k)))


@contextlib.contextmanager
def detail(f):
    old = Lod.k; Lod.k = f
    try: yield
    finally: Lod.k = old


def smooth(pts, n=4):
    """Catmull-Rom through a 2D profile, radii kept positive."""
    return [(max(0.0, float(a)), float(b)) for a, b in spline(pts, n)]


def turn(k, prof, x=0, y=0, z=0, n=16, sub=3, **kw):
    """Lathe through a smoothed profile."""
    if Lod.k < .8: sub = min(sub, 1 if sub < 3 else 2)
    k.lathe(smooth(prof, sub) if sub > 1 else prof, x, y, z, seg_(n, 6), hard=kw.pop('hard', 75), **kw)


def revolve(k, prof, x=0, y=0, z=0, n=24, lobes=0, amp=0.0, sx=1, sz=1, C=None, twist=0.0, a0=0.0, sharp=1.0, wob=0.0):
    """Revolved surface whose radius is modulated by `lobes` flutes or scallops. amp may be f(t)."""
    if Lod.k != 1: n = max(lobes * 2, seg_(n, 6)) if lobes else seg_(n, 6)
    P = np.asarray(prof, float); R = len(P); t = np.linspace(0, 1, R)[:, None]; a = np.linspace(0, TAU, n, endpoint=False)[None] + a0
    A = np.array([amp(q) for q in t[:, 0]])[:, None] if callable(amp) else amp
    m = np.cos((a + twist * t) * lobes) if lobes else np.zeros((1, n))
    if sharp != 1: m = np.sign(m) * np.abs(m) ** sharp
    r = P[:, :1] * (1 + A * m)
    if wob: ph = k.r.random() * 6; r = r * (1 + wob * np.sin(a * 3 + ph + t * 4) * np.sin(a * 2 - t * 5))
    G = np.stack([x + r * np.cos(a) * sx, np.broadcast_to(y + P[:, 1:], (R, n)), z - r * np.sin(a) * sz], -1)
    if callable(C): C = C(np.broadcast_to(t, (R, n)), np.broadcast_to(a, (R, n)), G)
    k.grid(G, C=C, wrap=True); return G


def loft(k, path, rx, ry=None, n=10, up=(0, 1, 0), C=None, e=1.0, cap=True):
    """Elliptical sections swept along a path. rx, ry: numbers, lists or f(t). e < 1 squares the section."""
    P = np.asarray(path, float); L = len(P); n = seg_(n)
    if Lod.k < .8 and L > 8: P = P[np.unique(np.linspace(0, L - 1, max(5, int(L * Lod.k))).round().astype(int))]; L = len(P)
    t = np.linspace(0, 1, L)
    ev = lambda v: np.array([v(q) for q in t]) if callable(v) else (np.full(L, v, float) if np.isscalar(v) else np.interp(t, np.linspace(0, 1, len(v)), v))
    A, B = ev(rx), ev(rx if ry is None else ry)
    D = nrm(np.gradient(P, axis=0)); u0 = V(up)
    if abs(u0 @ D[0]) > 0.95: u0 = V(1, 0, 0) if abs(D[0][0]) < 0.9 else V(0, 0, 1)
    X = nrm(np.cross(u0, D[0])); ang = np.linspace(0, TAU, n, endpoint=False); ca, sa = np.cos(ang), np.sin(ang)
    if e != 1: ca, sa = np.sign(ca) * np.abs(ca) ** e, np.sign(sa) * np.abs(sa) ** e
    G = np.zeros((L, n, 3))
    for i in range(L):
        X = nrm(X - D[i] * (X @ D[i])); Y = np.cross(D[i], X)
        G[i] = P[i] + ca[:, None] * X * max(A[i], 1e-4) + sa[:, None] * Y * max(B[i], 1e-4)
    if callable(C): C = C(np.broadcast_to(t[:, None], (L, n)), np.broadcast_to(sa[None], (L, n)), G)
    k.grid(G, C=C, wrap=True)
    if cap:
        if A[0] > 2e-3: k.poly(G[0], flip=True)
        if A[-1] > 2e-3: k.poly(G[-1])
    return G


def ramp(c0, c1, t):
    """Colour multipliers between two linear triples."""
    t = np.clip(t, 0, 1)[..., None]; return np.asarray(c0) * (1 - t) + np.asarray(c1) * t


def mottle(G, f=8.0, a=0.15, seed=0):
    x, y, z = G[..., 0] * f + seed, G[..., 1] * f, G[..., 2] * f
    return 1 + a * (np.sin(x * 1.3 + np.sin(z * 0.9) * 2 + y) * np.sin(y * 1.7 + z * 1.1 + np.sin(x) * 1.5))


def soft(k, x, y, z, w, h, d, r=0.05, n=3, puff=0.0, seg=1):
    """Rounded box standing on y, with an optional bulge on its faces."""
    H = V(w, h, d) / 2; r = min(r, *H * 0.98)
    def axis(i):
        inner = H[i] - r; m = max(1, seg if H[i] > r * 2 else 1)
        edge = [inner + r * math.tan(PI / 4 * j / n) for j in range(n + 1)]
        mid = list(np.linspace(-inner, inner, m + 1))[1:-1]
        return np.array([-e for e in edge[::-1]] + mid + edge)
    ax = [axis(i) for i in range(3)]
    for i in range(3):
        u, v = (i + 1) % 3, (i + 2) % 3
        for s in (1, -1):
            A, B = np.meshgrid(ax[u], ax[v]); Q = np.zeros(A.shape + (3,)); Q[..., i] = s * H[i]; Q[..., u] = A; Q[..., v] = B
            core = np.clip(Q, -(H - r), H - r); N = nrm(Q - core); G = core + N * r
            if puff:
                fu = 1 - (Q[..., u] / H[u]) ** 2; fv = 1 - (Q[..., v] / H[v]) ** 2; G[..., i] += s * puff * np.clip(fu * fv, 0, 1)
            k.grid(G + (x, y + h / 2, z), flip=s < 0, N=None if puff else N)


def pillow(k, x, y, z, w, h, d, n=8, pinch=0.5):
    """Stuffed pillow centred at (x, y, z), lying flat: thin pinched edges, full middle."""
    u = np.linspace(-1, 1, n + 1); A, B = np.meshgrid(u, u)
    f = (np.clip(1 - np.abs(A) ** 2.4, 0, 1) * np.clip(1 - np.abs(B) ** 2.4, 0, 1)) ** 0.6
    sx = 1 - 0.08 * pinch * (1 - B ** 2); sz = 1 - 0.08 * pinch * (1 - A ** 2)
    for s in (1, -1):
        G = np.stack([x + A * w / 2 * sx, y + s * h / 2 * f, z + B * d / 2 * sz], -1)
        k.grid(G, flip=s > 0, C=np.repeat((0.8 + 0.2 * f)[..., None], 3, -1))


def sheet(k, x0, x1, z0, z1, top, drop=0.3, over=(1, 1, 1, 1), cell=0.12, fold=0.03, wrinkle=0.01, C=None, r=0.06):
    """Cloth laid over a rectangle and hanging `drop` past the sides in `over` (x0, x1, z0, z1)."""
    ext = [drop * o for o in over]
    us = np.linspace(-ext[0], (x1 - x0) + ext[1], max(4, int((x1 - x0 + ext[0] + ext[1]) / cell) + 1))
    vs = np.linspace(-ext[2], (z1 - z0) + ext[3], max(4, int((z1 - z0 + ext[2] + ext[3]) / cell) + 1))
    U, W = np.meshgrid(us, vs); Lx, Lz = x1 - x0, z1 - z0
    ox = np.where(U < 0, U, np.where(U > Lx, U - Lx, 0)); oz = np.where(W < 0, W, np.where(W > Lz, W - Lz, 0))
    o = np.hypot(ox, oz); ph = k.r.random() * 9
    ang = np.minimum(o / r, PI / 2); out = r * np.sin(ang) + fold * np.sin((U + W) * 11 + ph + np.sin(U * 3) * 2) * np.clip(o / max(drop, 1e-3), 0, 1) + 0.01 * (o > 0)
    down = r * (1 - np.cos(ang)) + np.maximum(o - r * PI / 2, 0)
    dx, dz = ox / np.maximum(o, 1e-6), oz / np.maximum(o, 1e-6)
    wr = wrinkle * (np.sin(U * 7 + ph + np.sin(W * 3) * 2) * 0.6 + np.sin(W * 9 - U * 4 + ph) * 0.4)
    G = np.stack([x0 + np.clip(U, 0, Lx) + dx * out, top + wr * (o == 0) - down + wrinkle, z0 + np.clip(W, 0, Lz) + dz * out], -1)
    if callable(C): C = C(U, W, G)
    k.grid(G, np.stack([U, -W], -1), C=C, flip=True); return G


def hang(k, x0, x1, y0, y1, z=0.0, folds=6, depth=0.08, tie=None, rows=12, per=6, both=False, pool=0.0, hem=None):
    """Heavy curtain with uneven folds. tie=(t, side, pinch). `hem` colours a band at the bottom."""
    n = folds * per; ph = k.r.random() * 6; G = np.zeros((rows + 1, n + 1, 3)); C = np.ones((rows + 1, n + 1, 3))
    for i in range(rows + 1):
        t = i / rows; a, b, kk = x0, x1, 0.0
        if tie:
            tt, side, pinch = tie
            kk = pinch * ((1 - (t - tt) / (1 - tt)) ** 1.8 if t >= tt else 1 - 0.5 * ((tt - t) / tt) ** 0.7)
            w = (x1 - x0) * (1 - min(kk, 0.92))
            if side < 0: b = x0 + w
            else: a = x1 - w
        for j in range(n + 1):
            u = j / n; q = u * folds * TAU + ph + 0.8 * math.sin(u * 5 + ph) + t * 0.8
            f = math.sin(q) * 0.75 + 0.25 * math.sin(q * 2.3 + 1)
            amp = depth * (0.55 + 0.45 * (1 - t)) * (1 + kk * 1.2)
            sp = pool * max(0, 1 - t * 8) ** 2
            G[i, j] = (a + (b - a) * u + (u - 0.5) * sp, y0 + (y1 - y0) * t, z + amp * f + sp * 0.6)
            C[i, j] = 0.62 + 0.38 * (f * 0.5 + 0.5)
    k.grid(G, C=C)
    if both: k.grid(G, flip=True, C=C)
    if hem:
        fam, c = hem
        with k.use(fam, c): k.grid(G[:2] + (0, 0.004, 0.006), C=C[:2])
    return G


def swag(k, x0, x1, y, drop, z=0.0, folds=4, depth=0.05, n=14):
    """Festoon of cloth slung between two points."""
    rows = folds * 4; G = np.zeros((rows + 1, n + 1, 3)); C = np.ones((rows + 1, n + 1, 3))
    for i in range(rows + 1):
        v = i / rows
        for j in range(n + 1):
            u = j / n; s = math.sin(u * PI) ** 0.8; f = math.sin(v * folds * TAU)
            G[i, j] = (x0 + (x1 - x0) * u, y - (1 - v) * (drop * (0.15 + 0.85 * s)), z + depth * (0.5 + 0.5 * f) * (0.3 + s) + depth * (1 - v) * s)
            C[i, j] = 0.65 + 0.35 * (f * 0.5 + 0.5)
    k.grid(G, C=C); return G[0]


def tassel(k, x, y, z, s=1.0, c='#c8a048'):
    with k.use('satin', c): k.lathe([(0.03 * s, -0.14 * s), (0.012 * s, -0.04 * s), (0.022 * s, -0.02 * s), (0, 0)], x, y, z, 6, hard=80)


def cord(k, pts, r=0.015, c='#c8a048', fam='satin'):
    with k.use(fam, c): k.tube(spline(pts, 4), r, 5, cap=False)


# ------------------------------------------------------------------ prints and carpets
def printq(k, name, x, y, w, h=None, z=0.0, c=1.0, shape=None, curl=0.0):
    """A cell of the prints atlas centred at (x, y) facing +Z. shape: 'disc' or an outline in 0..1."""
    cw, ch = PRINTS[name][2:]; h = h or w * ch / cw; cc = (c, c, c) if np.isscalar(c) else tuple(col(c))
    if curl:
        n = 6; P, U, I = [], [], []
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = j / n, i / n; P.append((x + (u - .5) * w, y + (v - .5) * h, z + curl * (abs(u - .5) * 2) ** 3 * (1.2 - v))); U.append(puv(name, u, v))
                if i and j: q = i * (n + 1) + j; I += [(q - n - 2, q - n - 1, q), (q - n - 2, q, q - 1)]
    else:
        o = circle(0.5, 28, .5, .5) if shape == 'disc' else shape or [(0, 0), (1, 0), (1, 1), (0, 1)]
        P = [(x + (u - .5) * w, y + (v - .5) * h, z) for u, v in o]; U = [puv(name, u, v) for u, v in o]
        I = tri2(o) if len(o) > 4 and shape != 'disc' else [(0, i, i + 1) for i in range(1, len(o) - 1)]
        I = [t if area2([o[i] for i in t]) > 0 else t[::-1] for t in I]
    k.raw('prints', P, [(0, 0, 1)] * len(P), I, U, [cc] * len(P))


def printf(k, name, x, y, z, w, d=None, yaw=0, c=1.0, shape=None):
    """The same lying flat, top of the image toward -Z."""
    with k.at(x, y, z, yaw, rx=-PI / 2): printq(k, name, 0, 0, w, d, 0, c, shape)


CARPETS = {'hall': (0, 0, .5, 1), 'rose': (.5, .5, 1, 1), 'braid': (.5, 0, 1, .5)}


def carpet(k, kind, x, z, w, d, y=0.012, yaw=0, c='#ffffff', fringe=None, oval=False):
    u0, v0, u1, v1 = CARPETS[kind]; e = 0.003
    with k.at(x, y, z, yaw), k.use('carpets', c):
        if oval:
            n = 40; P = [(0, 0, 0)] + [(math.cos(a) * w / 2, 0, -math.sin(a) * d / 2) for a in np.linspace(0, TAU, n + 1)[:-1]]
            U = [((u0 + u1) / 2 + p[0] / w * (u1 - u0 - 2 * e), (v0 + v1) / 2 - p[2] / d * (v1 - v0 - 2 * e)) for p in P]
            k.emit(P, [(0, 1, 0)] * len(P), [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], U)
        else:
            nx, nz = max(1, int(w)), max(1, int(d)); A, B = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, nz + 1))
            G = np.stack([(A - .5) * w, np.zeros_like(A), (.5 - B) * d], -1)
            k.grid(G, np.stack([u0 + e + A * (u1 - u0 - 2 * e), v0 + e + B * (v1 - v0 - 2 * e)], -1), N=np.broadcast_to((0, 1, 0), G.shape))
        if fringe:
            with k.use('weave', fringe), k.fine():
                for s in (-1, 1):
                    m = int(w / 0.05)
                    for i in range(m):
                        px = -w / 2 + (i + .5) * w / m; L = 0.09 + k.r.uniform(-.015, .015)
                        q = [(px - .012, -0.004, s * d / 2), (px + .012, -0.004, s * d / 2), (px + .01, -0.008, s * (d / 2 + L)), (px - .01, -0.008, s * (d / 2 + L))]
                        k.poly(q if s < 0 else q[::-1])


def framed(k, name, x, y, w, h=None, z=0.0, fam='gold', c='#c8a048', fw=None, tilt=0.0):
    cw, ch = PRINTS[name][2:]; h = h or w * ch / cw; fw = fw or min(w, h) * 0.11
    with k.at(x, y, z, rz=tilt):
        o = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        with k.use(fam, c): mould(k, o, [(fw, 0), (fw, fw * .5), (fw * .8, fw * .7), (fw * .45, fw * .4), (fw * .15, fw * .5), (0, fw * .15)], 0, True)
        printq(k, name, 0, 0, w, h, fw * .15)


# ------------------------------------------------------------------ joinery
def panel(k, x, y, w, h, z=0.0, d=0.025, m=0.05, kind='raised'):
    """A framed panel on a face at z: moulded surround and a fielded centre. (x, y) is the centre."""
    o = [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
    mould(k, o, [(0, d), (-m * .3, d), (-m * .6, d * .4), (-m, 0)], z, True)
    if kind == 'raised':
        i = m * 1.5; mould(k, o, [(-i, 0), (-i - m, d * .8)], z, True)
        k.shape([(x - w / 2 + i + m, y - h / 2 + i + m), (x + w / 2 - i - m, y - h / 2 + i + m), (x + w / 2 - i - m, y + h / 2 - i - m), (x - w / 2 + i + m, y + h / 2 - i - m)], z + d * .8)


def panelling(k, x0, x1, y0, y1, cols=None, rows=1, z=0.0, stile=0.1, d=0.03, kind='raised', weights=None):
    """Frame-and-panel joinery filling a rectangle on a wall."""
    W, H = x1 - x0, y1 - y0; cols = cols or max(1, round(W / 0.8)); weights = weights or [1] * rows; rows = len(weights)
    k.face((x0, y0, z + 0.002), (W, 0, 0), (0, H, 0))
    with k.fine():
        pw = (W - stile) / cols; tot = sum(weights); avail = H - stile * (rows + 1)
        for i in range(cols + 1): fbox(k, x0 + stile / 2 + i * pw, y0, z, stile, H, d, skip='ntb')
        y = y0
        for j in range(rows + 1):
            fbox(k, (x0 + x1) / 2, y, z, W, stile, d * 0.98, skip='new')
            if j == rows: break
            ph = avail * weights[j] / tot; y += stile
            for i in range(cols): panel(k, x0 + stile + pw * i + (pw - stile) / 2, y + ph / 2, pw - stile, ph, z, d, min(0.05, ph * .12, pw * .12), kind)
            y += ph


def dado(k, w, h, cuts=(), rows=(1, 2.2), colw=0.9, z=0.0, cap=True):
    for a, b in spans(w, cuts):
        if b - a < 0.3: continue
        panelling(k, a, b, 0.18, h, max(1, round((b - a) / colw)), z=z, weights=list(rows))
        trim_x(k, a, b, 0, z, 0.2, 0.07, 'base')
        if cap: trim_x(k, a, b, h - 0.02, z, 0.1, 0.09, 'crown')


def turned(k, x, y, z, h, r, kind='baluster', n=10):
    """Turned leg or post."""
    P = {'baluster': [(.55, 0), (.7, .03), (.5, .08), (.6, .3), (1, .55), (.9, .68), (.5, .78), (.75, .82), (.5, .86), (.8, .9), (.8, 1)],
         'bun': [(.6, 0), (1, .4), (.9, .8), (.6, 1)],
         'spindle': [(.8, 0), (.8, .06), (.55, .1), (.9, .25), (.5, .5), (.45, .85), (.7, .9), (.5, .94), (.8, 1)],
         'bulb': [(.7, 0), (.7, .1), (.5, .15), (1.3, .4), (1.2, .55), (.5, .75), (.8, .8), (.6, .85), (.9, .9), (.9, 1)],
         'taper': [(.5, 0), (.65, .04), (.55, .08), (1, .85), (1.1, .88), (1, .92), (1, 1)]}[kind]
    k.lathe([(a * r, b * h) for a, b in P], x, y, z, n, hard=70)


def cabriole(k, x, z, h, r=0.04, sx=1, sz=1, y=0):
    d = V(sx, 0, sz) * 0.7071; o = V(x, y, z)
    pts = [o + d * a * h + (0, b * h, 0) for a, b in ((0.02, 0), (0.06, .04), (-.02, .3), (.0, .55), (.12, .82), (.06, 1))]
    loft(k, spline(pts, 3), [r * .8, r * .9, r * .55, r * .7, r * 1.3, r * 1.1], n=8)


def knob(k, x, y, z, r=0.018, c='#c8a048', fam='brass'):
    with k.use(fam, c), k.at(x, y, z, rx=PI / 2): k.lathe([(r * .8, 0), (r * .4, r * .5), (r, r * 1.2), (0, r * 1.7)], n=8, hard=80)


def slabtop(k, x, y, z, w, d, t=0.04, r=0.02):
    """Table top with a moulded edge, top at y."""
    o = [(px, pz) for px, pz in rrect(w, d, max(r, 0.005), 2, x, z)]
    k.slab(o, y - t, y, b=min(t * .4, 0.015))


def commode(k, w=1.2, h=0.9, d=0.5, c='#7a4a30', fam='walnut', rows=3, cols=1, top=None, feet='bun', doors=False):
    """Chest of drawers or cupboard with fielded fronts."""
    fh = 0.12 if feet != 'none' else 0.0
    with k.use(fam, c):
        k.box(0, fh, 0, w, h - fh - 0.04, d, b=0.012)
        if feet == 'bun':
            for sx in (-1, 1):
                for sz in (-1, 1): turned(k, sx * (w / 2 - .07), 0, sz * (d / 2 - .07), fh, .05, 'bun', 8)
        elif feet == 'cabriole':
            for sx in (-1, 1):
                for sz in (-1, 1): cabriole(k, sx * (w / 2 - .06), sz * (d / 2 - .06), fh, .035, sx, sz)
        fbox(k, 0, fh, d / 2 - 0.01, w + .02, .04, .025)
        bh = h - fh - 0.1; cw, rh = (w - .06) / cols, bh / rows
        for i in range(cols):
            for j in range(rows):
                cx, cy = -w / 2 + .03 + cw * (i + .5), fh + .05 + rh * (j + .5)
                fbox(k, cx, cy - rh / 2 + .008, d / 2, cw - .016, rh - .016, .012)
                with k.fine(): panel(k, cx, cy, cw - .05, rh - .05, d / 2 + .012, .012, .025)
                if doors: knob(k, cx + (cw / 2 - .07) * (1 if i % 2 == 0 else -1), cy, d / 2 + .02)
                else:
                    for o in ((-.25, .25) if cw > .7 else (0,)): knob(k, cx + o * cw, cy, d / 2 + .02)
    with k.use(*(top or (fam, c))): slabtop(k, 0, h, 0.01, w + .06, d + .05, .04)


def sidetable(k, w=1.2, d=0.6, h=0.8, c='#7a4a30', fam='walnut', legs='cabriole', top=None, drawer=True):
    with k.use(fam, c):
        k.box(0, h - .17, 0, w - .1, .13, d - .1, b=.01)
        for sx in (-1, 1):
            for sz in (-1, 1):
                px, pz = sx * (w / 2 - .09), sz * (d / 2 - .09)
                if legs == 'cabriole': cabriole(k, px, pz, h - .15, .035, sx, sz)
                else: turned(k, px, 0, pz, h - .15, .035, legs, 8)
        if drawer: fbox(k, 0, h - .155, d / 2 - .05, w * .5, .1, .012); knob(k, 0, h - .105, d / 2 - .04)
    with k.use(*(top or (fam, c))): slabtop(k, 0, h, 0, w, d, .04, .04)


def bookshelf(k, w, x=0, y=0, z=0, hmax=0.3, d=0.2, gaps=0.08):
    """A run of bound books with rounded spines, gilt bands and the odd leaning or stacked volume."""
    cx = x - w / 2
    def one(t, h, dd, c):
        with k.use('leather', c):
            k.box(0, 0, -0.01, t, h, dd - .02, b=0, skip='sb')
            G = np.array([[(math.sin(a) * t / 2 / math.sin(1), yy, dd / 2 - .02 + math.cos(a) * .012 - .004) for a in np.linspace(-1, 1, 4)] for yy in (0, h)])
            k.grid(G); k.poly([(-t / 2, h, -dd / 2), (-t / 2, h, dd / 2 - .01), (t / 2, h, dd / 2 - .01), (t / 2, h, -dd / 2)])
        if k.r.random() < .6:
            with k.use('brass', '#b89448'), k.fine():
                for f in (.15, .8, .86): k.quad((-t * .4, h * f, dd / 2 - .006), (t * .4, h * f, dd / 2 - .006), (t * .4, h * f + .008, dd / 2 - .006), (-t * .4, h * f + .008, dd / 2 - .006))
    pal = ['#6e2a24', '#2c4258', '#3a5234', '#7a5e2e', '#52304a', '#8a7050', '#3a3a44', '#8a4a2e']
    while cx < x + w / 2 - .06:
        q = k.r.random()
        if q < gaps and cx < x + w / 2 - .35:
            yy = y
            for i in range(k.r.randint(2, 4)):
                t = k.r.uniform(.03, .05)
                with k.at(cx + .15, yy + t / 2, z, k.r.uniform(-.1, .1), rz=-PI / 2):
                    with k.at(0, -.13, 0): one(t, .26, d * .9, k.vary(k.r.choice(pal), .2))
                yy += t
            cx += .32; continue
        t = k.r.uniform(.028, .065); h = k.r.uniform(.7, 1) * hmax; lean = .25 if q > .95 and cx > x - w / 2 + .2 else 0
        if lean: cx += h * .25
        with k.at(cx + t / 2, y, z + k.r.uniform(-.015, .01), rz=lean): one(t * .96, h, d * k.r.uniform(.8, 1), k.vary(k.r.choice(pal), .2))
        cx += t


# ------------------------------------------------------------------ light fittings
def taper(k, x, y, z, h=0.2, r=0.022, lit=True, c='#efe4c8', drip=True):
    """Wax candle with a melted lip, drips and a flame."""
    with k.use('wax', c):
        k.lathe([(r, 0), (r * .95, h * .9), (r, h), (r * .6, h * .97), (0, h * .96)], x, y, z, 8, hard=70)
        if drip:
            with k.fine():
                for i in range(2):
                    a = k.r.uniform(0, TAU); L = h * k.r.uniform(.2, .6); px, pz = x + math.cos(a) * r, z + math.sin(a) * r
                    k.tube([(px, y + h, pz), (px, y + h - L * .7, pz), (px, y + h - L, pz)], [r * .25, r * .3, r * .1], 4, cap=False)
    if lit: flamelet(k, x, y + h, z, max(r, .018))


def flamelet(k, x, y, z, r=0.02):
    with k.use('iron', '#201810'): k.rod((x, y - .005, z), (x, y + r * .6, z), .002, n=3, cap=False)
    with k.use('ember', '#ffb45a'):
        revolve(k, [(0, 0), (r * .45, r * .3), (r * .55, r * .8), (r * .35, r * 1.6), (0, r * 2.6)], x, y + r * .2, z, 6, C=lambda t, a, G: ramp((1, 1, 1.6), (1, .55, .25), t))


def candle_cluster(k, x, y, z, n=3, s=1.0):
    with k.use('wax', '#e6d8b8'): revolve(k, [(.1 * s, 0), (.09 * s, .012 * s), (0, .015 * s)], x, y, z, 10, wob=.2)
    for i in range(n):
        a = i * 2.4; q = .045 * s if i else 0; taper(k, x + math.cos(a) * q, y, z + math.sin(a) * q, (.22 - i * .06) * s, .03 * s)


def wall_sconce(k, x, y, z=0.0, s=1.0, arms=2, c='#c8a048'):
    with k.at(x, y, z, sc=s):
        with k.use('brass', c):
            with k.at(rx=PI / 2): k.lathe([(.09, 0), (.08, .015), (.04, .03), (0, .04)], n=8, sz=1.8, hard=70)
            pts = [0] if arms == 1 else [-.16, .16]
            for o in pts:
                k.tube(spline([(0, 0, .03), (o * .5, -.12, .14), (o, -.08, .22), (o, 0, .22)], 3), .012, 5, cap=False)
                k.lathe([(0, -.02), (.055, .01), (.025, .015), (.03, .05)], o, 0, .22, 8)
        for o in pts: taper(k, o, .04, .22, .18, .02, drip=False)
    return [tuple(k.world((x + o * s, y + .26 * s, z + .22 * s))) for o in pts]


def fire_bed(k, x, y, z, w=1.0, d=0.4, n=4, dogs=True):
    """Charred logs over glowing embers, with firedogs."""
    with k.use('ash', '#5a5450'): revolve(k, [(w * .6, 0), (w * .45, .05), (0, .08)], x, y, z, 12, sz=d / w * 1.3, wob=.1)
    with k.use('ember', '#ff5a18'):
        for i in range(int(10 * w) + 4):
            a, q = k.r.uniform(0, TAU), math.sqrt(k.r.random())
            k.blob(x + math.cos(a) * q * w * .42, y + .05, z + math.sin(a) * q * d * .5, k.r.uniform(.03, .06), (1, .6, 1), .3, sub=0, C=lambda Q: np.tile(k.r.uniform(.4, 1.2), (len(Q), 1)) * (1, .8, .6))
    for i in range(n):
        row = i >= (n + 1) // 2; f = (i % ((n + 1) // 2)) / max(1, (n + 1) // 2 - 1) - .5
        r = k.r.uniform(.06, .085) * min(1.4, .6 + w * .5); yy = y + .08 + r + (.11 if row else 0); zz = z + f * d * (.4 if row else .8); L = w * k.r.uniform(.38, .5); sk = k.r.uniform(-.12, .12)
        with k.use('bark', '#4a3a30'):
            loft(k, [(x - L, yy, zz - sk), (x, yy + .01, zz), (x + L, yy + (.04 if row else 0), zz + sk)], [r, r * 1.05, r * .9], n=8, C=lambda t, s, G: ramp((.35, .3, .3), (1, 1, 1), np.abs(t - .5) * 2.2))
    if dogs:
        with k.use('iron', '#3a3634'):
            for s in (-1, 1):
                px = x + s * w * .32; k.box(px, y + .06, z, .03, .03, d * 1.2, b=0)
                k.lathe([(.04, 0), (.02, .05), (.018, .3), (.035, .34), (0, .42)], px, y, z + d * .65, 8)


def glowpt(k, p, s=0.6, c=None):
    """Remember a glow for the view's halos."""
    w = [round(float(v), 3) for v in k.world(p)] + [s]
    if c: w.append(c)
    k.extras.setdefault('glows', []).append(w)


# ------------------------------------------------------------------ tableware
PEWTER = '#b4b4b8'


def charger(k, x, y, z, r=0.18, c=PEWTER, fam='pewter', lobes=12, n=36):
    """Scalloped serving plate."""
    prof = [(r * .62, 0), (r * .97, .02), (r * 1.01, .028), (r * .97, .032), (r * .76, .024), (r * .7, .012), (r * .62, .008), (0, .008)]
    with k.use(fam, c): revolve(k, prof, x, y, z, n if lobes else 18, lobes, (lambda t: .035 if .15 < t < .65 else 0) if lobes else 0)


def platter(k, x, y, z, rx, rz, c=PEWTER, fam='pewter', yaw=0):
    with k.at(x, y, z, yaw), k.use(fam, c):
        revolve(k, [(.7, 0), (.78, .012), (.98, .024), (1, .034), (.96, .034), (.78, .024), (.7, .01), (0, .01)], n=24, sx=rx, sz=rz)


def chalice(k, x, y, z, s=1.0, c=PEWTER, fam='pewter', fill='#4a0e18'):
    with k.at(x, y, z, sc=s):
        with k.use(fam, c): k.lathe([(0, 0), (.04, 0), (.04, .006), (.012, .025), (.008, .06), (.016, .075), (.008, .09), (.012, .11), (.035, .125), (.046, .16), (.048, .21), (.045, .21), (.04, .16), (0, .13)], n=12, hard=70)
        if fill:
            with k.use('glaze', fill): k.cyl(0, .185, 0, .044, .002, n=12)


def tumbler(k, x, y, z, s=1.0, c=PEWTER, fam='pewter', fill='#4a0e18'):
    with k.at(x, y, z, sc=s):
        with k.use(fam, c): k.lathe([(0, 0), (.032, 0), (.034, .008), (.03, .015), (.04, .11), (.037, .11), (.03, .02)], n=12)
        if fill:
            with k.use('glaze', fill): k.cyl(0, .09, 0, .036, .002, n=10)


def cutlery(k, kind, x, y, z, yaw=0, L=0.22, c='#c8c8cc', fam='silver'):
    """Fork, knife or spoon lying flat, handle toward +Z."""
    with k.at(x, y, z, yaw), k.use(fam, c):
        h = L * .55; z0 = L / 2 - h - L * .1
        loft(k, [(0, L * .02, L / 2), (0, L * .022, L / 2 - L * .05), (0, L * .025, L / 2 - L * .2), (0, L * .03, L / 2 - h), (0, L * .035, z0 - L * .02)],
             [L * .015, L * .04, L * .034, L * .016, L * .02], [L * .01, L * .016, L * .015, L * .012, L * .012], 6)
        if kind == 'fork':
            loft(k, [(0, L * .035, z0), (0, L * .02, z0 - L * .08), (0, L * .025, z0 - L * .15)], [L * .02, L * .05, L * .058], L * .01, 6)
            for i in range(4):
                o = (i - 1.5) * L * .034; loft(k, [(o, L * .025, z0 - L * .14), (o, L * .045, z0 - L * .25), (o, L * .09, -L / 2)], [L * .011, L * .009, L * .003], L * .007, 4, cap=False)
        elif kind == 'spoon':
            with k.at(0, .002, -L / 2 + L * .16, sc=(L * .1, L * .05, L * .16)): k.lathe([(0, 0), (.6, .2), (1, 1), (.93, 1), (.5, .4), (0, .25)], n=10, hard=80)
            loft(k, [(0, L * .035, z0), (0, L * .04, -L / 2 + L * .3)], L * .02, L * .012, 6, cap=False)
        else:
            b = L * (.07 if kind == 'knife' else .1)
            with k.at(0, L * .03, 0, rx=-PI / 2):
                o = [(-b * .3, -z0 - L * .03), (b * .6, -z0 + L * .02), (b * .8, L * .3), (b * .5, L * .45), (-b * .1, L / 2), (-b * .3, L * .4)]
                k.prism(o, -.002, .002)


def setting(k, x, y, z, yaw, r=0.17, full=True):
    """A formal place setting; the diner sits toward local +Z."""
    with k.at(x, y, z, yaw):
        charger(k, 0, 0, 0, r * 1.15, n=24); charger(k, 0, .008, 0, r * .85, '#c4c4c8', lobes=0)
        items = [('fork', -.25, .2), ('fork', -.3, .24), ('knife', .25, .25), ('spoon', .31, .22)] + ([('fork', -.35, .26), ('fish', .37, .22), ('spoon', .42, .16)] if full else [])
        for i, (kd, o, L) in enumerate(items):
            with k.fine(i >= 4): cutlery(k, kd, o, 0, .02, 0, L)
        chalice(k, .27, 0, -.2, 1.0); tumbler(k, .37, 0, -.16)


def tureen(k, x, y, z, s=1.0, c=PEWTER, fam='pewter'):
    with k.at(x, y, z, sc=s), k.use(fam, c):
        turn(k, [(.08, 0), (.09, .01), (.05, .04), (.06, .06), (.15, .1), (.18, .17), (.17, .22)], n=20, sub=2)
        revolve(k, [(.185, .22), (.17, .24), (.12, .29), (.04, .32), (.02, .33)], n=40, lobes=10, amp=.04)
        k.lathe([(.015, .32), (.03, .35), (0, .39)], n=8, hard=80)
        for sg in (-1, 1): k.tube(spline([(sg * .17, .19, 0), (sg * .25, .22, 0), (sg * .24, .15, 0), (sg * .16, .13, 0)], 3), .012, 6)


def ewer(k, x, y, z, s=1.0, c=PEWTER, fam='pewter', yaw=0):
    with k.at(x, y, z, yaw, sc=s), k.use(fam, c):
        turn(k, [(0, 0), (.06, 0), (.06, .015), (.03, .04), (.08, .12), (.085, .17), (.04, .27), (.035, .32), (.055, .38), (.05, .38), (.03, .33)], n=16, sub=2)
        k.tube(spline([(.04, .34, 0), (.13, .36, 0), (.14, .26, 0), (.08, .16, 0)], 4), .01, 6)


def votive(k, x, y, z, s=1.0):
    """Squat table lantern of red and amber glass."""
    with k.at(x, y, z, sc=s):
        with k.use('brass', '#8a6a38'):
            k.lathe([(0, 0), (.06, 0), (.065, .015), (.05, .03)], n=12); k.lathe([(.045, .17), (.05, .18), (.02, .21), (.012, .23), (0, .25)], n=12)
            for i in range(6):
                a = i * TAU / 6; k.tube([(math.cos(a) * r, yy, -math.sin(a) * r) for r, yy in ((.05, .03), (.075, .08), (.07, .12), (.045, .17))], .005, 4, cap=False)
        with k.use('ember', '#e8502a'): revolve(k, [(.048, .03), (.072, .08), (.067, .12), (.043, .17)], n=12, C=lambda t, a, G: ramp((1, 1.5, 1.2), (1, .6, .5), t) * (.7 + .3 * np.cos(a * 6))[..., None])


# ------------------------------------------------------------------ food
def garnish(k, x, y, z, rx, rz, n=14, c='#4e7a2a'):
    with k.use('food', c):
        for i in range(n):
            a = i / n * TAU + k.r.uniform(-.1, .1); px, pz = x + math.cos(a) * rx, z + math.sin(a) * rz; L = k.r.uniform(.05, .08); ca, sa = math.cos(a + .6), math.sin(a + .6)
            with k.use('food', k.vary(c, .2)): leafblade(k, (px - ca * L / 2, y, pz - sa * L / 2), (px + ca * L / 2, y + .015, pz + sa * L / 2), L * .35)


def leafblade(k, a, b, w, lift=0.01, n=4, both=False):
    a, b = V(a), V(b); d = b - a; s = nrm(np.cross(d, (0, 1, 0))); G = np.zeros((n + 1, 3, 3))
    for i in range(n + 1):
        t = i / n; ww = w * math.sin(PI * min(.98, max(.02, t))) ** .8; p = a + d * t + (0, lift * math.sin(PI * t), 0)
        G[i] = [p - s * ww + (0, ww * .3, 0), p, p + s * ww + (0, ww * .3, 0)]
    k.grid(G)
    if both: k.grid(G, flip=True)


def lobster_(k, s=1.0):
    """Boiled lobster lying along Z, claws toward +Z."""
    red = lambda t, q, G: ramp((1.5, 1.9, 1.6), (.85, .7, .7), q * .8 + .5) * mottle(G, 60, .12)[..., None]
    with k.at(sc=s), k.use('glaze', '#c8402a'):
        loft(k, spline([(0, .06, -.06), (0, .075, 0), (0, .08, .08), (0, .075, .15), (0, .07, .19)], 3), [.05, .062, .064, .05, .02], [.04, .055, .058, .045, .02], 12, C=red)
        loft(k, [(0, .09, .17), (0, .1, .25)], [.012, .001], n=5)
        for i in range(6):  # tail segments
            t = i / 5; zz = -.07 - i * .042; yy = .062 - t * t * .03; w = .056 - t * .018
            loft(k, [(0, yy, zz + .012), (0, yy + .004, zz - .02), (0, yy - .002, zz - .05)], [w * .92, w, w * .95], [w * .7, w * .8, w * .72], 10, C=red)
        for i in range(-2, 3):
            a = i * .38; loft(k, [(0, .035, -.31), (math.sin(a) * .05, .03, -.31 - math.cos(a) * .05), (math.sin(a) * .09, .022, -.31 - math.cos(a) * .09)], [.012, .026, .012], .006, 6, C=red)
        for sg in (-1, 1):
            big = 1.15 if sg > 0 else .95
            loft(k, spline([(sg * .04, .06, .1), (sg * .11, .05, .13), (sg * .15, .05, .2), (sg * .14, .05, .25)], 3), [.014, .018, .016, .02], n=8, C=red)
            with k.at(sg * .14, .05, .25, -sg * .35, sc=big):
                loft(k, spline([(0, 0, 0), (0, .005, .05), (0, .005, .11), (sg * .01, 0, .17), (-sg * .01, 0, .22)], 3), [.02, .045, .048, .022, .003], [.016, .03, .032, .016, .003], 10, C=red)
                loft(k, spline([(-sg * .03, 0, .1), (-sg * .045, 0, .16), (-sg * .025, 0, .21)], 3), [.016, .013, .002], n=6, C=red)
            for i in range(4):
                zz = .06 - i * .035; loft(k, [(sg * .05, .05, zz), (sg * .11, .07, zz + .02 - i * .01), (sg * .15, .01, zz + .04 - i * .03)], [.008, .007, .002], n=4, cap=False)
            loft(k, spline([(sg * .015, .08, .18), (sg * .06, .13, .32), (sg * .2, .12, .38), (sg * .3, .08, .25)], 4), lambda t: .005 * (1 - t) + .001, n=4, cap=False)
            with k.use('gloss', '#1a1010'): k.ball(sg * .022, .095, .175, .009, n=6)


def fowl(k, s=1.0, c='#b06a30'):
    """Roast bird, breast up, legs toward +Z."""
    skin_ = lambda t, q, G: ramp((1.35, 1.4, 1.3), (.7, .6, .55), q * .7 + .45) * mottle(G, 30, .15)[..., None]
    with k.at(sc=s), k.use('glaze', c):
        loft(k, spline([(0, .1, -.17), (0, .12, -.12), (0, .13, -.02), (0, .12, .08), (0, .09, .16), (0, .08, .2)], 3), [.03, .11, .14, .12, .06, .015], [.03, .1, .12, .1, .05, .015], 16, C=skin_)
        for sg in (-1, 1):
            loft(k, spline([(sg * .08, .1, .02), (sg * .14, .12, .08), (sg * .13, .15, .16), (sg * .09, .18, .22)], 3), [.04, .065, .045, .022], n=10, C=skin_)
            loft(k, spline([(sg * .1, .12, -.1), (sg * .15, .1, -.04), (sg * .14, .08, .04)], 3), [.03, .03, .01], [.025, .02, .008], 8, C=skin_)
            with k.use('bone', '#e8dcc0'): k.rod((sg * .09, .18, .22), (sg * .07, .2, .26), .012, n=6); k.ball(sg * .068, .202, .265, .018, n=6)


def ham(k, s=1.0):
    """Glazed ham, partly carved, shank toward +X."""
    with k.at(sc=s):
        with k.use('glaze', '#8a4424'):
            def cr(t, q, G): return ramp((1.2, 1.1, 1), (.75, .65, .6), q + .3) * mottle(G, 25, .18)[..., None]
            loft(k, spline([(-.12, .12, 0), (-.06, .13, 0), (.04, .13, 0), (.14, .12, 0), (.22, .12, 0)], 4), [.1, .125, .115, .07, .035], [.11, .13, .12, .07, .035], 20, C=cr, cap=False)
        with k.use('food', '#d88a84'):
            with k.at(-.12, .12, 0, -PI / 2): k.shape([(math.cos(a) * .1, math.sin(a) * .11) for a in np.linspace(0, TAU, 21)[:-1]], 0)
            for i in range(4):
                with k.at(-.16 - i * .035, .02 + (3 - i) * .012, (i % 2) * .02, rz=1.25 - i * .05): k.cyl(0, 0, 0, .09, .012, n=14)
        with k.use('food', '#f0dcc8'), k.at(-.121, .12, 0, -PI / 2): mould(k, [(math.cos(a) * .1, math.sin(a) * .11) for a in np.linspace(0, TAU, 21)[:-1]], [(0, 0), (-.012, 0)], 0, True)
        with k.use('bone', '#e8dcc0'): k.rod((.2, .12, 0), (.3, .13, 0), .02, .016, 8)
        with k.use('paper', '#f4f0e8'), k.at(.27, .127, 0, rz=-PI / 2): revolve(k, [(.025, 0), (.035, .05)], n=16, lobes=8, amp=.15)


def suckling(k, s=1.0):
    """Roast pig lying along Z, snout toward +Z, centred near the origin in Y."""
    skin_ = lambda t, q, G: ramp((1.3, 1.35, 1.3), (.72, .62, .58), q * .7 + .4) * mottle(G, 14, .14)[..., None]
    with k.at(sc=s):
        with k.use('glaze', '#a85a2c'):
            loft(k, spline([(0, 0, -.42), (0, .01, -.36), (0, .02, -.15), (0, .02, .1), (0, .02, .26), (0, .03, .36), (0, .0, .46), (0, -.03, .56)], 4),
                 [.03, .15, .2, .2, .16, .14, .1, .06], [.03, .15, .19, .19, .16, .14, .1, .058], 20, C=skin_)
            for sg in (-1, 1):
                loft(k, spline([(sg * .12, -.05, -.25), (sg * .19, -.1, -.2), (sg * .17, -.16, -.05)], 3), [.08, .07, .03], n=10, C=skin_)
                loft(k, spline([(sg * .12, -.06, .15), (sg * .16, -.13, .22), (sg * .12, -.17, .4)], 3), [.06, .045, .028], n=10, C=skin_)
                loft(k, spline([(sg * .08, .1, .33), (sg * .13, .17, .36), (sg * .16, .15, .44)], 3), [.04, .045, .005], .01, 8, C=skin_)
                with k.use('glaze', '#3a1a10'): k.ball(sg * .085, .05, .43, .014, n=6); k.ball(sg * .022, -.03, .565, .012, n=6)
            k.tube([(math.cos(a) * .03, .05 + a * .006, -.42 - math.sin(a) * .03 - a * .004) for a in np.linspace(0, 9, 14)], .01, 5)
        put(k, 'apple', 0, -.1, .6, h=.1)


def baguette(k, L=0.6, r=0.04):
    with k.use('crust', '#c88a48'):
        def cr(t, q, G): return ramp((1.3, 1.3, 1.2), (.8, .7, .6), q + .3) * (1 + .5 * ((np.sin(t * L * 60 + G[..., 0] * 50) > .7) & (q > .3)))[..., None]
        loft(k, [(0, r * .8, (t - .5) * L) for t in np.linspace(0, 1, 24)], lambda t: r * min(1, math.sin(PI * t) * 2.2) ** .7 + .004, lambda t: r * .8 * min(1, math.sin(PI * t) * 2.2) ** .7 + .004, 10, C=cr)


def loaf(k, r=0.1, c='#b87838'):
    with k.use('crust', c):
        revolve(k, [(r * .8, 0), (r, r * .25), (r * .95, r * .55), (r * .6, r * .85), (0, r * .95)], n=16, wob=.05, C=lambda t, a, G: ramp((1.25, 1.25, 1.2), (.75, .65, .6), t) * (1 + .4 * ((np.abs(np.sin(a * 2)) < .12) & (t > .5)))[..., None])


def grapes(k, x, y, z, s=1.0, c='#4a1e4a', n=16, d=(0, -1, 0)):
    with k.at(m=T(x, y, z) @ basis(-V(d)) @ S(s)):
        for i in range(n):
            t = i / n; a = i * 2.4; q = .05 * (1 - t * .8) * (.6 + .4 * ((i * .37) % 1))
            with k.use('glaze', k.vary(c, .2)): k.ball(math.cos(a) * q, -t * .16, math.sin(a) * q, .021, 1.1, n=6)


def fruitbowl(k, x, y, z, s=1.0, c=PEWTER, fam='pewter'):
    with k.at(x, y, z, sc=s):
        with k.use(fam, c): turn(k, [(0, 0), (.08, 0), (.08, .01), (.025, .05), (.02, .1), (.05, .13), (.16, .17), (.2, .22), (.19, .22), (.14, .18), (0, .15)], n=20, sub=2)
        kinds = ['apple', 'pomegranate', 'apple', 'lemon']
        for i in range(6):
            a = i * TAU / 5; q = .09 if i < 5 else 0
            put(k, kinds[i % 4], math.cos(a) * q, .17 if i < 5 else .24, math.sin(a) * q, a, h=.11)
        grapes(k, .15, .27, .08, 1.1, d=(.6, -1, .3)); grapes(k, -.14, .27, -.06, 1.0, '#8a9a40', d=(-.6, -1, -.2))


def pie_(k, r=0.16, fill='#7a1a2a'):
    with k.use('crust', '#c8904a'):
        revolve(k, [(0, 0), (r * .8, 0), (r, r * .4), (r * 1.05, r * .5), (r * .92, r * .52), (r * .88, r * .42)], n=40, lobes=20, amp=lambda t: .03 if t > .3 else 0)
        for i in range(-2, 3):
            o = i * r * .32; L = math.sqrt(max(0, (r * .9) ** 2 - o * o))
            k.box(o, r * .43, 0, r * .14, .012, L * 2, b=0); k.box(0, r * .45, o, L * 2, .012, r * .14, b=0)
    with k.use('glaze', fill): k.cyl(0, r * .3, 0, r * .9, r * .14, n=20)


def cheese(k, r=0.13):
    with k.use('food', '#d8a040'): k.lathe([(0, 0), (r, 0), (r * 1.04, r * .3), (r, r * .6), (0, r * .6)], n=20, a0=0, a1=TAU * .8, hard=50)
    with k.use('food', '#f0d080'):
        for a, f in ((0, True), (TAU * .8, False)):
            q = [(0, 0, 0), (math.cos(a) * r, 0, -math.sin(a) * r), (math.cos(a) * r, r * .6, -math.sin(a) * r), (0, r * .6, 0)]; k.poly(q, flip=not f)


def jelly_(k, r=0.13, c='#50b060'):
    with k.use('candy', c): revolve(k, smooth([(r, 0), (r * .95, r * .4), (r * .75, r * .55), (r * .7, r * .9), (r * .45, r * 1.05), (r * .35, r * 1.35), (0, r * 1.45)], 2), n=36, lobes=12, amp=.1)


def gateau(k, s=1.0, c='#f0e0d8', c2='#c86a80'):
    with k.at(sc=s):
        y = 0
        for r, h in ((.2, .13), (.13, .11)):
            with k.use('icing', c): k.lathe([(r, 0), (r, h - .01), (r - .012, h), (0, h)], 0, y, 0, 28)
            with k.use('icing', c2):
                revolve(k, [(r + .004, 0), (r + .012, h * .2), (r + .004, h * .3)], 0, y, 0, 32, lobes=16, amp=.03)
                for i in range(12): a = i * TAU / 12; k.ball(math.cos(a) * r * .85, y + h + .01, math.sin(a) * r * .85, .018, .8, n=6)
            y += h
        with k.use('glaze', '#b01828'): k.ball(0, y + .025, 0, .028, n=8)


def fondue(k, s=1.0):
    with k.at(sc=s):
        with k.use('pewter', PEWTER):
            turn(k, [(0, .1), (.08, .1), (.13, .15), (.14, .22), (.12, .27), (.13, .28), (.115, .28), (.11, .25)], n=20, sub=2)
            k.torus(0, .13, 0, .12, .008, 16, 4)
            for i in range(3): a = i * TAU / 3; k.tube([(math.cos(a) * .12, .13, math.sin(a) * .12), (math.cos(a) * .13, .06, math.sin(a) * .13), (math.cos(a) * .15, 0, math.sin(a) * .15)], .008, 5)
            for sg in (-1, 1): k.tube(spline([(sg * .13, .24, 0), (sg * .18, .25, 0), (sg * .14, .2, 0)], 3), .008, 5)
        with k.use('food', '#e8c060'): k.cyl(0, .25, 0, .115, .005, n=16)
        flamelet(k, 0, .03, 0, .025)
        for i in range(3):
            a = i * 2.1; p = V(math.cos(a) * .05, .25, math.sin(a) * .05); q = V(math.cos(a) * .2, .42, math.sin(a) * .2)
            with k.use('silver', '#c8c8cc'): k.rod(p, q, .003, n=4, cap=False)
            with k.use('walnut', '#5a3020'): k.rod(q, q + (q - p) * .3, .01, n=6)


def oysters(k, n=6, r=0.1):
    for i in range(n):
        a = i * TAU / n
        with k.at(math.cos(a) * r, .01, math.sin(a) * r, -a):
            with k.use('rock', '#8a8478', uv=.1): revolve(k, [(0, 0), (.03, .005), (.045, .025), (.04, .025), (0, .012)], n=10, sx=1.3, sz=.9, wob=.15)
            with k.use('glaze', '#c8b8a0'): k.ball(0, .02, 0, .022, .4, .8, 8, 1.3)


def veg(k, x, y, z, r=0.14, kind=0):
    """A serving dish of vegetables."""
    with k.use('pewter', PEWTER): turn(k, [(0, 0), (r * .5, 0), (r * .85, r * .3), (r, r * .5), (r * .95, r * .5), (r * .8, r * .3), (0, r * .1)], x, y, z, 18, 1)
    for i in range(12 if kind != 1 else 9):
        a = i * 2.4; q = r * .7 * math.sqrt((i + .5) / (12 if kind != 1 else 9)); px, pz, py = x + math.cos(a) * q, z + math.sin(a) * q, y + r * .42 + (1 - q / r) * r * .25
        if kind == 0:
            with k.use('food', k.vary('#5a8a2a', .2)): k.ball(px, py, pz, r * .17, n=6)
        elif kind == 1:
            with k.use('glaze', k.vary('#d8702a', .15)), k.at(px, py, pz, a): loft(k, [(-r * .4, 0, 0), (r * .4, .01, 0)], [r * .1, r * .03], n=6)
        else:
            with k.use('crust', k.vary('#d0a050', .15)): k.ball(px, py, pz, r * .2, .8, n=6)


# ------------------------------------------------------------------ flowers
def arrangement(k, x, y, z, r=0.4, cols=('#c8322a', '#e8702a', '#a8203a', '#f0a040'), n=26, green='#3e6a2a', tall=1.0):
    """A full floral arrangement of modelled blooms over leaf cards."""
    with k.use('leaf', k.tint(green, .6)): k.ball(x, y + r * .3 * tall, z, r * .62, .85 * tall, n=10)
    with foliage(k) as C:
        C.tuft((x, y + r * .3 * tall, z), r * .85, 'ivy', green, int(6 + r * 12), (1, .9 * tall, 1), .55)
        for i in range(10):
            a = i * 2.4 + 1; e = .2 + 1.1 * ((i * .41) % 1); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); t = nrm(np.cross(d, (.3, 1, .2)))
            C.add(V(x, y + r * .3 * tall, z) + d * V(r, r * tall, r) * .85, t * r * .45, np.cross(d, t) * r * .45, 'flower', k.vary(cols[i % len(cols)], .1), centre=(x, y, z), lo=.9)
    for i in range(n):
        a = i * 2.4; e = -.1 + 1.5 * ((i * .618) % 1); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
        p = V(x, y + r * .3 * tall, z) + d * V(r, r * tall, r) * k.r.uniform(.8, 1.0); s = r * k.r.uniform(.2, .3)
        with k.fine(i % 2 == 1), k.at(m=T(*p) @ basis(d)), k.use('petal', k.vary(cols[i % len(cols)], .12)):
            revolve(k, [(s * .3, -s * .3), (s, s * .2), (s * .55, s * .15), (s * .5, s * .5), (0, s * .4)], n=10, lobes=5, amp=.22, C=lambda t, a_, G: ramp((.6, .5, .5), (1.1, 1.05, 1), t))
    with k.fine(), k.use('petal', green):
        for i in range(8):
            a = i * TAU / 8 + .3; d = V(math.cos(a), 0, math.sin(a)); o = V(x, y + r * .2, z)
            leafblade(k, o + d * r * .5, o + d * r * 1.35 - (0, r * .3, 0), r * .16, r * .15)


def garden_urn(k, x, y, z, s=1.0, c='#cfc4b0', fam='honed', cols=None):
    with k.at(x, y, z, sc=s):
        with k.use(fam, c):
            k.box(0, 0, 0, .5, .1, .5, b=.015)
            turn(k, [(.2, .1), (.2, .14), (.1, .22), (.08, .32), (.14, .4), (.12, .44)], n=20, sub=2)
            revolve(k, smooth([(.12, .44), (.3, .55), (.4, .75), (.4, .95), (.46, 1.05), (.47, 1.1), (.4, 1.1), (.36, 1.0)], 2), n=36, lobes=12, amp=lambda t: .05 if t < .45 else 0)
            for sg in (-1, 1): k.tube(spline([(sg * .38, .95, 0), (sg * .55, 1.0, 0), (sg * .55, .8, 0), (sg * .36, .7, 0)], 4), .03, 6)
        if cols is not False: arrangement(k, 0, 1.05, 0, .55, cols or ('#c8322a', '#e8702a', '#a8203a', '#f0a040'), 22, tall=1.2)


# ------------------------------------------------------------------ rustic
def hewn(k, a, b, w=0.2, h=None, c='#6a5440', wob=0.015, seg=None, up=None, fam='rough'):
    """Hand-hewn timber with chamfered, wandering arrises and grain running along its length."""
    a, b = V(a), V(b); h = h or w; L = np.linalg.norm(b - a); d = (b - a) / L; seg = seg or max(1, min(6, int(L / .7)))
    u0 = V(up) if up is not None else (V(0, 0, 1) if abs(d[1]) > .9 else V(0, 1, 0)); X = nrm(np.cross(u0, d)); Y = np.cross(d, X)
    e = .16; prof = np.array([(-.5 + e, -.5), (.5 - e, -.5), (.5, -.5 + e), (.5, .5 - e), (.5 - e, .5), (-.5 + e, .5), (-.5, .5 - e), (-.5, -.5 + e)])
    ph = k.r.uniform(0, 9); rings = []
    for i in range(seg + 1):
        t = i / seg; o = (X * math.sin(t * 3 + ph) + Y * math.sin(t * 2.3 + ph * 2)) * wob * math.sin(t * PI); sc = 1 + .04 * math.sin(t * 7 + ph)
        rings.append(np.array([a + d * L * t + o + (X * p * w + Y * q * h) * sc for p, q in prof]))
    rings = np.array(rings); per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([prof, prof[:1]]) * (w, h), axis=0), axis=1))])
    with k.use(fam, k.vary(c, .1)):
        P, N, U, I = [], [], [], []
        for j in range(8):
            j2 = (j + 1) % 8; n_ = nrm((rings[0, j] + rings[0, j2]) / 2 - a); o = len(P)
            for i in range(seg + 1):
                P += [rings[i, j], rings[i, j2]]; N += [n_, n_]; U += [(per[j] + ph, L * i / seg), (per[j + 1] + ph, L * i / seg)]
                if i: q = o + i * 2; I += [(q - 2, q - 1, q + 1), (q - 2, q + 1, q)]
        k.emit(P, N, I, U); k._cap(rings[0], -d); k._cap(rings[-1], d)


def brace(k, a, b, bulge, w=0.16, c='#6a5440', fam='rough', up=(0, 0, 1)):
    """Curved knee brace between two points."""
    a, b, m = V(a), V(b), (V(a) + V(b)) / 2 + V(bulge)
    with k.use(fam, k.vary(c, .1)): loft(k, spline([a, m, b], 3), w / 2, w / 2, 8, up=up, e=.4)


def board(k, x, y, z, w, h, t=0.05, c='#7a6a58', lean=0.0, jag=0.03, fam='rough'):
    """One rough vertical plank with an uneven top."""
    j = lambda: k.r.uniform(-jag, jag)
    o = [(x - w / 2, y), (x + w / 2, y), (x + w / 2 + lean, y + h + j()), (x + lean + w * .1, y + h + j() + jag), (x - w / 2 + lean, y + h + j())]
    with k.use(fam, k.vary(c, .14)): k.prism(o, z - t / 2, z + t / 2, b=min(.012, t * .25))


def cask(k, r=0.4, h=1.0, c='#7a5a3e', n=16, face=None, fam='rough'):
    """Staved barrel standing on y=0. `face` paints the head at y=h."""
    R_ = lambda t: r * (.84 + .16 * math.sin(PI * t))
    prof = [(R_(t), h * t) for t in np.linspace(0, 1, 7)]
    with k.use(fam, k.vary(c, .1)):
        k.lathe(prof, n=n, hard=80)
        k.lathe([(R_(1), h), (R_(1) * .93, h), (R_(1) * .93, h - .03)], n=n); k.lathe([(R_(0) * .93, .03), (R_(0) * .93, 0), (R_(0), 0)], n=n)
        if not face: k.poly([(math.cos(a) * R_(1) * .94, h - .03, -math.sin(a) * R_(1) * .94) for a in np.linspace(0, TAU, n + 1)[:-1]])
        k.poly([(math.cos(a) * R_(0) * .94, .03, math.sin(a) * R_(0) * .94) for a in np.linspace(0, TAU, n + 1)[:-1]])
    if face: printf(k, face, 0, h - .03, 0, R_(1) * 1.9, R_(1) * 1.9, shape='disc')
    with k.use('iron', '#4a4440'):
        for t in (.1, .28, .72, .9):
            t0, t1 = t - .025, t + .025; k.lathe([(R_(t0) + .008, h * t0), (R_(t1) + .008, h * t1), (R_(t1), h * t1 + .004)], n=n)


def lying_cask(k, x, y, z, r=0.4, L=0.9, yaw=0, face=None, tap=True, **kw):
    """Cask on its side, head facing +Z."""
    with k.at(x, y + r, z, yaw):
        with k.at(0, 0, -L / 2, rx=PI / 2): cask(k, r, L, face=face, **kw)
        if tap:
            with k.use('brass', '#a8844a'): k.rod((0, -r * .5, L / 2 - .04), (0, -r * .5, L / 2 + .1), .018, n=6); k.rod((0, -r * .5, L / 2 + .09), (0, -r * .5 - .06, L / 2 + .09), .014, n=6); k.box(0, -r * .5, L / 2 + .05, .07, .05, .015, b=0)


def tankard(k, x, y, z, yaw=0, c='#7a5a3e', foam=True, s=1.0):
    with k.at(x, y, z, yaw, sc=s):
        lo = Lod.k < .8; n = 7 if lo else 10
        with k.use('rough', k.vary(c, .12), uv=.3): k.lathe([(.058, 0), (.05, .16), (.043, .16), (.043, .13)], n=n)
        with k.use('iron', '#55504c'):
            for yy, rr in ((.03, .058), (.12, .054)): k.lathe([(rr + .004, yy), (rr + .003, yy + .02)], n=n)
            k.tube(spline([(.05, .13, 0), (.1, .12, 0), (.1, .06, 0), (.055, .04, 0)], 1 if lo else 3), .009, 3 if lo else 5, cap=False)
        if foam:
            with k.use('food', '#e8dcc0'): k.blob(0, .16, 0, .05, (1, .5, 1), .2, 3, sub=1)


def flagon(k, x, y, z, c='#3a5a30', s=1.0, kind=None, label=False):
    kind = k.r.randrange(4) if kind is None else kind
    P = [[(0, 0), (.04, 0), (.042, .01), (.042, .17), (.03, .21), (.014, .24), (.014, .3), (.018, .305), (.016, .32)],
         [(0, 0), (.04, 0), (.075, .05), (.078, .09), (.05, .14), (.018, .17), (.018, .23), (.022, .24)],
         [(0, 0), (.05, 0), (.055, .02), (.05, .12), (.03, .15), (.02, .16), (.022, .19)],
         [(0, 0), (.03, 0), (.05, .08), (.045, .16), (.015, .26), (.013, .34), (.017, .35)]][kind]
    with k.at(x, y, z, k.r.uniform(0, 6), sc=s):
        if Lod.k < .8: P = P[1:-2:2] + [P[-1], (0, P[-1][1])]
        with k.use('gloss', k.vary(c, .15)): k.lathe(P, n=seg_(10, 6), hard=70)
        if Lod.k < .8: return
        top = P[-1][1]
        with k.use('crust', '#a08058'): k.cyl(0, top - .01, 0, .013, .035, .015, 6)
        if label and kind == 0:
            with k.use('paper', '#c8b898'): k.lathe([(.0435, .05), (.0435, .13)], n=6, a0=0, a1=2.5)


def crockery2(k, w, y, z=0.15, x=0.0, kind='rustic', s=1.0):
    """Fill a shelf with purposeful groups of wares."""
    cx = x - w / 2 + .05; end = x + w / 2 - .05
    glass = ['#2a4a2a', '#5a3418', '#4a1a20', '#34444e', '#6a5a20', '#3e2a4a']
    while cx < end - .12:
        q = k.r.random(); zz = z + k.r.uniform(-.03, .03)
        if kind == 'bar':
            if q < .55:
                kd, c, sc = k.r.randrange(4), k.r.choice(glass), k.r.uniform(1, 1.3) * s
                for i in range(k.r.randint(2, 5)):
                    if cx > end - .1: break
                    flagon(k, cx + .06, y, zz + k.r.uniform(-.03, .03), c if k.r.random() < .7 else k.r.choice(glass), sc * k.r.uniform(.92, 1.05), kd, True); cx += .17 * s
            elif q < .7:
                for i in range(3):
                    if cx > end - .1: break
                    tankard(k, cx + .07, y, zz, k.r.uniform(0, 6), foam=False); cx += .17
            elif q < .82 and cx < end - .3: stonejug(k, cx + .13, y, zz, k.r.choice(['#8a7058', '#6a5a48', '#7a6a50']), 1.1 * s); cx += .3
            elif q < .9 and cx < end - .25: skull_(k, cx + .11, y, zz, k.r.uniform(-.5, .5), 1.0); cx += .25
            else: cx += .25
            continue
        if q < .22 and cx < end - .3: stonejug(k, cx + .14, y, zz, k.r.choice(['#8a6448', '#6e6e54', '#9a8468', '#7a5444']), k.r.uniform(.85, 1.15) * s); cx += .34 * s
        elif q < .42:
            c = k.r.choice(['#a89870', '#8a8a58', '#a07858', '#7a8a68'])
            for i in range(k.r.randint(2, 3)):
                if cx > end - .1: break
                preserve(k, cx + .09, y, zz, c, k.r.uniform(.9, 1.3) * s); cx += .2 * s
        elif q < .58 and cx < end - .3:
            for i in range(k.r.randint(2, 4)): woodbowl(k, cx + .15, y + i * .035, zz, .14)
            cx += .34
        elif q < .7 and cx < end - .3:
            for i in range(k.r.randint(3, 6)):
                with k.use('wood', k.vary('#8a6c4c', .1)): k.lathe([(0, 0), (.08, 0), (.13, .02), (.12, .022), (0, .008)], cx + .14, y + i * .016, zz, 12)
            cx += .32
        elif q < .82: tankard(k, cx + .07, y, zz, k.r.uniform(0, 6), foam=False); cx += .18
        elif q < .92: flagon(k, cx + .06, y, zz, k.r.choice(glass), 1.1 * s); cx += .15
        else: cx += .1


def stonejug(k, x, y, z, c='#8a6448', s=1.0, yaw=None):
    with k.at(x, y, z, k.r.uniform(0, 6) if yaw is None else yaw, sc=s), k.use('gloss', k.vary(c, .1)):
        revolve(k, [(.07, 0), (.1, .04), (.115, .1), (.112, .16), (.08, .23), (.05, .27), (.065, .31), (.04, .27)], n=12, C=lambda t, a, G: ramp((1.25, 1.2, 1.1), (.7, .6, .55), (t - .35) * 6))
        k.tube(spline([(.05, .27, 0), (.14, .27, 0), (.15, .2, 0), (.11, .14, 0)], 1 if Lod.k < .8 else 3), .013, 4, cap=False)


def preserve(k, x, y, z, c='#a89870', s=1.0):
    with k.at(x, y, z, sc=s):
        with k.use('glaze', k.vary(c, .15)): k.lathe([(0, 0), (.06, 0), (.07, .015), (.07, .12), (.055, .14)], n=10, hard=70)
        with k.use('weave', k.vary(k.r.choice(['#a89878', '#8a5a48', '#7a7a58']), .1)): revolve(k, [(.085, .11), (.06, .145), (.062, .16), (0, .165)], n=12, lobes=6, amp=lambda t: .12 if t < .2 else 0)


def woodbowl(k, x, y, z, r=0.14, fill=None, c='#8a6a48'):
    with k.use('wood', k.vary(c, .12)): k.lathe([(0, 0), (r * .45, 0), (r * .8, r * .2), (r, r * .5), (r * .93, r * .52), (r * .75, r * .25), (0, r * .1)], x, y, z, seg_(14, 8), hard=70)
    if fill:
        with k.use('glaze', fill): k.cyl(x, y + r * .36, z, r * .86, .004, n=12)


def skull_(k, x, y, z, yaw=0, s=1.0, c='#cfc2a4'):
    with k.at(x, y, z, yaw, sc=s):
        if Lod.k < .8:
            with k.use('bone', k.vary(c, .08)): k.ball(0, .115, -.01, .085, .95, 1.12, 8); k.box(0, 0, .05, .09, .1, .08, b=0)
            with k.use('ash', '#1a1410'):
                for sg in (-1, 1): k.ball(sg * .032, .105, .078, .024, 1, .6, 5)
            return
        with k.use('bone', k.vary(c, .08)):
            k.ball(0, .115, -.01, .085, .95, 1.12, 12); soft(k, 0, .03, .05, .1, .07, .08, .025, 1); soft(k, 0, 0, .045, .085, .03, .08, .012, 1)
            for sg in (-1, 1): k.ball(sg * .05, .075, .06, .022, .8, 1, 6)
        with k.use('ash', '#1a1410'):
            for sg in (-1, 1): k.ball(sg * .032, .105, .078, .024, 1, .6, 8)
            k.ball(0, .07, .092, .011, 1.4, .5, 6); k.box(0, .028, .088, .06, .006, .01, b=0)


def kettle(k, x, y, z, r=0.3, fill='#4e5a2a', glow=False, handle=True):
    """Cast-iron cauldron."""
    with k.use('iron', '#3c3836'):
        turn(k, [(0, 0), (r * .55, r * .06), (r * .95, r * .4), (r, r * .65), (r * .86, r * 1.0), (r * .9, r * 1.1), (r * .96, r * 1.14), (r * .84, r * 1.14), (r * .8, r * 1.0)], x, y, z, 20, 2)
        if handle: k.tube([(x + px, y + r * 1.05 + py, z) for px, py in arc(0, 0, r * .92, 0, PI, 10)], r * .035, 5, cap=False)
    with k.use('ember' if glow else 'glaze', fill): k.cyl(x, y + r * .98, z, r * .84, .005, n=16)


def cage_lantern(k, x, y, z, s=1.0, c='#ffa848'):
    """Square iron lantern with barred sides; base at y."""
    with k.at(x, y, z, sc=s):
        with k.use('iron', '#34302e'):
            k.box(0, 0, 0, .2, .03, .2, b=.008); k.box(0, .3, 0, .22, .03, .22, b=.008)
            k.lathe([(.16, .33), (.03, .45), (0, .46)], n=4, a0=PI / 4, a1=PI / 4 + TAU)
            with k.at(0, .49, 0, rx=PI / 2): k.torus(0, 0, 0, .035, .008, 8, 4)
            for sx in (-1, 1):
                for sz in (-1, 1): k.box(sx * .09, .03, sz * .09, .02, .27, .02, b=0, skip='tb')
            for i in range(4):
                with k.at(yaw=i * PI / 2):
                    k.box(0, .03, .092, .012, .27, .012, b=0, skip='tb')
                    for yy in (.12, .21): k.box(0, yy, .092, .18, .012, .012, b=0, skip='ew')
        with k.use('ember', c):
            for i in range(4):
                with k.at(yaw=i * PI / 2):
                    G = np.array([[(u * .085, .03 + v * .27, .08) for u in (-1, 0, 1)] for v in (0, .5, 1)]); C = np.array([[.5, .8, .5], [.8, 1.5, .8], [.4, .6, .4]])[..., None] * np.ones(3)
                    k.grid(G, C=C)


def sack_(k, x, y, z, s=1.0, c='#a8946c', yaw=0):
    with k.at(x, y, z, yaw, sc=s):
        with k.use('weave', k.vary(c, .1)):
            revolve(k, smooth([(0, 0), (.24, .01), (.3, .15), (.28, .35), (.18, .52), (.06, .6), (.05, .64), (.11, .74), (.08, .76)], 2), n=16, lobes=7, amp=lambda t: .02 + .2 * max(0, t - .5), sz=.8, wob=.06)
        with k.use('rope', '#7a6444'): k.torus(0, .62, 0, .058, .014, 10, 4)


def herbs(k, x, y, z, top, c='#6a6a3a', n=9):
    """A drying bunch hung head down."""
    with k.use('rope', '#8a7450'): k.rod((x, y, z), (x, top, z), .006, n=3, cap=False)
    for i in range(n):
        a = i * 2.4; q = k.r.uniform(.04, .12); L = k.r.uniform(.3, .45)
        with k.use('petal', k.vary(c, .25)): loft(k, [(x, y, z), (x + math.cos(a) * q * .6, y - L * .5, z + math.sin(a) * q * .6), (x + math.cos(a) * q, y - L, z + math.sin(a) * q)], [.006, .03, .008], .012, 4, cap=False)


def onions(k, x, y, z, top, n=7, c='#c8a070'):
    with k.use('rope', '#8a7450'): k.rod((x, y - .05, z), (x, top, z), .01, n=4, cap=False)
    for i in range(n):
        a = i * 2.4
        with k.at(x + math.cos(a) * .05, y + i * .085, z + math.sin(a) * .05, -a, rz=-.5), k.use('food', k.vary(c, .15)):
            revolve(k, [(0, -.06), (.045, -.045), (.062, -.01), (.05, .03), (.015, .06), (0, .09)], n=10, lobes=5, amp=.04, C=lambda t, a_, G: (.85 + .15 * np.cos(a_ * 5))[..., None] * np.ones(3))


def stones(k, x0, x1, y0, y1, z=0.0, c='#7a7064', s=0.35, d=0.12, fam='rock', skip=None, j=.08):
    """Coursed fieldstones bulging from a wall face."""
    y = y0
    while y < y1 - s * .3:
        h = min(s * k.r.uniform(.55, .85), y1 - y); x = x0 - k.r.uniform(0, s * .5)
        while x < x1 - .05:
            w = s * k.r.uniform(.8, 1.6); a, b = max(x, x0), min(x + w, x1); x += w
            if b - a < s * .3: continue
            cx, cy = (a + b) / 2, y + h / 2
            if skip and skip(cx, cy): continue
            with k.use(fam, k.vary(c, .16), uv=.35): cobble(k, cx, cy + k.r.uniform(-.05, .05) * h, z, (b - a) * .54, h * .56, d * k.r.uniform(.7, 1.3), j=j)
        y += h


def cobble(k, x, y, z, rx, ry, d, n=8, e=.6, j=.08):
    """A rounded stone half sunk in a wall, facing +Z."""
    ph = k.r.uniform(0, 6); a = np.linspace(0, TAU, n, endpoint=False); ca, sa = np.cos(a), np.sin(a)
    ca, sa = np.sign(ca) * np.abs(ca) ** e, np.sign(sa) * np.abs(sa) ** e; w = 1 + j * np.sin(a * 2 + ph) + j * .6 * np.sin(a * 3 + ph * 2)
    G = np.array([[(x + ca[j] * rx * f * w[j], y + sa[j] * ry * f * w[j], z + d * g) for j in range(n)] for f, g in ((1, -.2), (.93, .45), (.65, .88), (.02, 1))])
    uv = np.stack([G[..., 0] + ph + G[..., 2] * .5, G[..., 1] + ph * .7 + G[..., 2] * .5], -1); uv = np.concatenate([uv, uv[:, :1]], 1)
    k.grid(G, uv, C=np.repeat(np.array([.55, .85, 1, 1.02])[:, None, None] * np.ones((1, n, 1)), 3, 2), wrap=True)


# Near-identical families folded together, so a room needs fewer draw calls.
FOLD = {'brass': 'gold', 'silver': 'pewter', 'plush': 'cloth', 'weave': 'fabric', 'icing': 'food', 'candy': 'glaze', 'bone': 'wax', 'plaster': 'paint', 'trim': 'paint'}


def wallskin(k, x0, x1, y0, y1, holes=(), depth=0.3, z=0.0, cell=1.0):
    """Like `skin`, but tessellated so baked light and occlusion can vary across the wall."""
    boxes = []
    for o in holes:
        A = np.array([p[:2] for p in o]); boxes.append((*A.min(0), *A.max(0), o))
    xs = sorted({x0, x1, *[v for b in boxes for v in (b[0], b[2]) if x0 < v < x1]})
    for a, b in zip(xs[:-1], xs[1:]):
        if b - a < 1e-4: continue
        col_ = sorted([q for q in boxes if q[0] <= a + 1e-6 and q[2] >= b - 1e-6], key=lambda q: q[1]); y = y0
        for bx0, by0, bx1, by1, o in col_:
            if by0 > y + 1e-4: k.face((a, y, z), (b - a, 0, 0), (0, by0 - y, 0), cell)
            skin(k, bx0, bx1, by0, by1, [o], depth, z); y = by1
        if y1 > y + 1e-4: k.face((a, y, z), (b - a, 0, 0), (0, y1 - y, 0), cell)


def plank(k, x, y, z, w, t, d, c='#7a6044', b=0.012, fam='rough'):
    """A board lying flat with its grain along the longer side."""
    with k.use(fam, k.vary(c, .12), rot=w > d): k.box(x, y, z, w, t, d, b=b)


def trestle(k, w=1.6, d=0.9, h=0.85, c='#7a6044', t=0.08):
    """Heavy plank table on splayed legs with pegged stretchers."""
    n = max(2, round(d / .3))
    for i in range(n): plank(k, k.r.uniform(-.02, .02), h - t, -d / 2 + (i + .5) * d / n, w + k.r.uniform(-.04, .03), t, d / n - .008, c)
    for sx in (-1, 1):
        x = sx * (w / 2 - .18)
        hewn(k, (x, h - t - .05, -d / 2 + .06), (x, h - t - .05, d / 2 - .06), .1, .1, c, .005)
        for sz in (-1, 1): hewn(k, (x + sx * .04, 0, sz * (d / 2 - .08)), (x, h - t - .05, sz * (d / 2 - .2)), .12, c=c, wob=.006)
        hewn(k, (x + sx * .02, h * .32, -d / 2 + .1), (x + sx * .02, h * .32, d / 2 - .1), .08, .1, c, .004)
    hewn(k, (-w / 2 + .02, h * .32, 0), (w / 2 - .02, h * .32, 0), .08, .12, c, .006)


def settle(k, w=1.6, h=0.48, d=0.42, c='#7a6044', back=False):
    """Plank bench on slab legs."""
    plank(k, 0, h - .07, 0, w, .07, d, c, b=.018)
    for sx in (-1, 1):
        with k.use('rough', k.vary(c, .1)), k.at(sx * (w / 2 - .22), 0, 0, PI / 2):
            k.prism([(-d * .48, 0), (-d * .15, 0), (0, .14), (d * .15, 0), (d * .48, 0), (d * .38, h - .07), (-d * .38, h - .07)], -.035, .035, b=.01)
        if back: hewn(k, (sx * (w / 2 - .22), h - .2, -d * .42), (sx * (w / 2 - .22), h + .55, -d * .62), .07, c=c, wob=.004)
    hewn(k, (-w / 2 + .15, h * .45, 0), (w / 2 - .15, h * .45, 0), .06, .1, c, .004)
    if back:
        for y in (h + .22, h + .44): hewn(k, (-w / 2 + .05, y, -d * (.48 + (y - h) * .25)), (w / 2 - .05, y, -d * (.48 + (y - h) * .25)), .05, .16, c, .006)


def joint_stool(k, r=0.22, h=0.5, c='#7a6044', legs=4):
    with k.use('rough', k.vary(c, .12)): k.lathe([(0, h - .06), (r * .95, h - .06), (r, h - .045), (r, h - .015), (r * .95, h), (0, h)], n=14)
    for i in range(legs):
        a = i * TAU / legs + .4; ca, sa = math.cos(a), math.sin(a)
        with k.use('rough', k.vary(c, .12)): k.rod((ca * r * .95, 0, sa * r * .95), (ca * r * .55, h - .05, sa * r * .55), .03, .035, 6, cap=False)
        b = a + TAU / legs; f = .4; q = r * (.95 - .4 * f)
        with k.use('rough', c): k.rod((ca * q, h * f, sa * q), (math.cos(b) * q, h * f, math.sin(b) * q), .018, n=4, cap=False)


def placard(k, name, x, y, w, h=None, z=0.0, tilt=0.0, c='#5a4434'):
    """A painted board hung on a wall."""
    cw, ch = PRINTS[name][2:]; h = h or w * ch / cw
    with k.at(x, y, z, rz=tilt):
        with k.use('rough', c, rot=True): fbox(k, 0, -h / 2 - .03, 0, w + .06, h + .06, .04)
        printq(k, name, 0, 0, w, h, .045)


def bill(k, name, x, y, w, h=None, z=0.01, tilt=0.0):
    with k.at(x, y, z, rz=tilt): printq(k, name, 0, 0, w, h, 0, .85, curl=.012)


def frond(k, o, a, L, rise=0.8, droop=0.4, w=0.12, n=9):
    """An arching fern frond of paired leaflets."""
    o = V(o); d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0])
    at = lambda t: o + d * L * t * .9 + V(0, L * (rise * t - (rise * .6 + droop) * t * t), 0)
    P, N, I, C = [], [], [], []
    for i in range(n):
        t = .12 + .85 * i / n; p = at(t); q = at(t + .85 / n); f = nrm(q - p); l = w * L * 2 * math.sin(PI * min(.97, t + .1)) ** .7
        for sg in (-1, 1):
            tip = p + s * sg * l + f * l * .5 - V(0, l * .25, 0); b = len(P)
            P += [p, q, tip, (p + tip) / 2 + f * l * .25]; C += [(.6, .6, .6), (.8, .8, .8), (1.1, 1.1, 1), (.9, .9, .9)]
            I += [(b, b + 1, b + 2), (b, b + 2, b + 1), (b, b + 2, b + 3), (b, b + 3, b + 2)]
            N += [nrm(V(0, 1, 0) + d * .4)] * 4
    k.emit(P, N, I, None, C)


def fernpot(k, x=0, y=0, z=0, s=1.0, c='#9a6444', dead=False):
    with k.at(x, y, z, sc=s):
        with k.use('earth', c, uv=.3): k.lathe([(.15, 0), (.21, .3), (.24, .31), (.24, .38), (.2, .38), (.19, .33)], n=14)
        with k.use('earth', '#3a2c20'): k.cyl(0, .33, 0, .195, .01, n=12)
        for i in range(11):
            a = i * 2.4; L = k.r.uniform(.45, .7)
            with k.use('petal', k.vary('#8a6a34' if dead else '#4e7a30', .2)):
                if dead: frond(k, (0, .34, 0), a, L, .9, .75, .08, 7)
                else: frond(k, (0, .34, 0), a, L, 1.1 + (i % 3) * .3, .1, .12, 9)


def toadstool(k, x, y, z, s=1.0, c='#b08858'):
    with k.at(x, y, z, k.r.uniform(0, 6), rz=k.r.uniform(-.2, .2), sc=s):
        with k.use('wax', '#d8ccb0'): k.lathe([(.045, 0), (.03, .08), (.028, .16)], n=6, hard=80)
        with k.use('wax', k.vary(c, .15)): revolve(k, [(.03, .15), (.12, .14), (.11, .19), (.06, .24), (0, .25)], n=8, wob=.1, C=lambda t, a, G: ramp((.7, .65, .6), (1.1, 1, .95), t))


def gnarl(k, pts, r0, r1=.05, c='#6e5a48', n=10, sub=4, fam='bark'):
    """A twisting root with fluted bark and knots."""
    ph = k.r.uniform(0, 6); P = spline(pts, sub)
    with k.use(fam, k.vary(c, .1)):
        loft(k, P, lambda t: (r0 + (r1 - r0) * t ** .8) * (1 + .14 * math.sin(t * 13 + ph) + .06 * math.sin(t * 31 + ph * 2)),
             lambda t: (r0 + (r1 - r0) * t ** .8) * .85 * (1 + .12 * math.sin(t * 9 + ph * 3)), n, cap=False, C=lambda t, q, G: np.repeat(mottle(G, 3, .15, ph)[..., None], 3, -1))


def log_(k, a, b, r=.1, c='#6e5a48', end='#a88a64'):
    a, b = V(a), V(b); d = nrm(b - a)
    with k.use('bark', k.vary(c, .12), uv=.5): loft(k, [a, (a + b) / 2 + V(k.r.uniform(-.01, .01), 0, k.r.uniform(-.01, .01)), b], [r, r * .97, r * .93], n=8, cap=False)
    with k.use('rough', k.vary(end, .1), uv=.3):
        for p, sg in ((a, -1), (b, 1)):
            with k.at(m=T(*p) @ basis(d * sg)): k.poly([(math.cos(q) * r * .95, 0, -math.sin(q) * r * .95) for q in np.linspace(0, TAU, 9)[:-1]])


def lashing(k, p, d=(0, 1, 0), r=.08, n=3):
    with k.at(m=T(*p) @ basis(d)), k.use('rope', '#8a7450'):
        k.lathe([(r, -n * .012), (r + .014, -n * .008), (r + .014, n * .008), (r, n * .012)], n=8, hard=80)


def pizza_box(k, x, y, z, yaw=0, kind='pizza', opened=False, s=.5):
    with k.at(x, y, z, yaw):
        c = '#8e3a50' if kind == 'pizza' else '#b89870'
        with k.use('paper', c): k.box(0, 0, 0, s, .05, s, b=0, skip='b')
        if opened:
            with k.use('paper', '#a88a68'): k.face((-s / 2 + .01, .052, s / 2 - .01), (s - .02, 0, 0), (0, 0, -s + .02))
            with k.use('food', '#c89a48'): k.lathe([(0, 0), (s * .42, 0), (s * .42, .015), (0, .012)], 0, .052, 0, 12, a0=0, a1=4)
            with k.at(0, .05, -s / 2, rx=-1.7):
                with k.use('paper', c): k.box(0, 0, s / 2, s, .012, s, b=0)
                printf(k, kind, 0, .014, s / 2, s, s)
        else: printf(k, kind, 0, .052, 0, s, s)
