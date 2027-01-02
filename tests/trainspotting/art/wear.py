"""Things worn: hats, a judge's wig, collars, rucksacks, shackles. Each is named in a cast entry's `wear` list."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import BONES, BI, norm
from paintkit import C, ss
import groom, locks
from locks import dirs, sph, look, smooth


def B(): return groom.B


class Dome:
    """The shape of a skull, for fitting hats."""
    def __init__(s, head, d):
        s.sc = locks.Scalp(head, d, np.zeros((8, 8)), {'bald': 1}); s.c = s.sc.c; s.F = s.sc.F
        R = s.sc.R.copy()
        # ignore the ears and the nose
        low = s.sc.el < .15
        ref = R[np.argmin(np.abs(s.sc.el[:, 0] - .2))]
        R = np.where(low, np.minimum(R, ref[None] * 1.02), R)
        # a hat keeps the shape of a skull, whatever hair lies beneath
        lim = 1 / np.sqrt((s.sc.D[..., 0] / .084) ** 2 + (s.sc.D[..., 1] / .118) ** 2 + (s.sc.D[..., 2] / .112) ** 2)
        s.raw = smooth(R, 3.); s.R = smooth(np.minimum(R, lim), 3.)

    def r(s, D): return look(s.R, D)

    def shell(s, edge, rows=12, cols=48, off=lambda s_, a: .01, top=np.pi / 2 - .02):
        """A grid over the skull from an edge elevation (per azimuth) up to the crown."""
        a = np.linspace(0, 2 * np.pi, cols, endpoint=False); e0 = edge(a)
        G = np.zeros((rows, cols, 3)); S = np.zeros((rows, cols))
        for i in range(rows):
            u = i / (rows - 1); D = dirs(a, e0 + (top - e0) * u)
            G[i] = s.c + D * (s.r(D) + off(u, a))[..., None]; S[i] = u
        return G, S, a


def tilt(front, back):
    return lambda a: (front + back) / 2 + (front - back) / 2 * np.cos(a)


def cloth(G, col, c, tile=(3, 1), shade=None, closed=True, W=None, bone='head'):
    v, t, uv = B().grid(G, closed)
    p = B().garment(v, t, uv, B().rigid(v, bone) if W is None else W(v), col, c, tile)
    if shade is not None:
        sh = np.concatenate([shade, shade[:, :1]], 1) if closed else shade
        p.shade = np.clip(sh, .3, 1.4).ravel()
    return p


def cap_top(G):
    """Closes the crown of a shell."""
    return np.concatenate([G, np.repeat(G[-1].mean(0)[None, None], G.shape[1], 1)], 0)


# ------------------------------------------------------------------ on the head
def beanie(K, head, d, col, cuff=None, slouch=.0, front=.36, back=-.4, pom=None):
    dm = Dome(head, d); cols = 72
    def off(u, a):
        rib = .0012 * np.cos(a * 36)
        return .007 + .006 * ss(0, .5, u) + rib + slouch * ss(.4, 1, u) * (.6 - .4 * np.cos(a))
    G, S, a = dm.shell(tilt(front, back), 14, cols, off)
    G = cap_top(G); S = np.concatenate([S, S[-1:]])
    rib = np.cos(a * 36)[None] * np.ones_like(S)
    out = [cloth(G, col, dm.c, (4, 1.5), .92 + .1 * rib)]
    # the turned-up cuff
    prof = [(-.02, .002), (0, .012), (.04, .015), (.22, .015), (.27, .012), (.29, .005)]
    e0 = tilt(front, back)(a); Gc = np.zeros((len(prof), cols, 3))
    for i, (u, o) in enumerate(prof):
        D = dirs(a, e0 + (np.pi / 2 - e0) * u); Gc[i] = dm.c + D * (dm.r(D) + o + .0015 * np.cos(a * 36))[:, None]
    out.append(cloth(Gc, cuff or col, dm.c, (4, .5), np.array([.7, .95, 1, 1, .95, .7])[:, None] * (1 + .1 * np.cos(a * 36))[None]))
    if pom: out.append(B().blob(G[-1, 0] + [0, .015, 0], (.035, .032, .035), pom, 'head', 12, 8))
    return out


def headband(K, head, d, col, w=.03, front=.5, back=.1, stripe=None):
    dm = Dome(head, d); dm.R = dm.raw; cols = 48; a = np.linspace(0, 2 * np.pi, cols, endpoint=False); e0 = tilt(front, back)(a)
    prof = [(0, .002), (.08, .009), (.3, .011), (.7, .011), (.92, .009), (1, .002)]
    G = np.zeros((len(prof), cols, 3)); Cc = np.zeros_like(G)
    for i, (u, o) in enumerate(prof):
        D = dirs(a, e0 + (u - .5) * w / .1); G[i] = dm.c + D * (dm.r(D) + o)[:, None]
        Cc[i] = C(stripe) if stripe and i in (2, 3) else C(col)
    K.sheet(G, Cc, gloss=.05, closed=True, out=dm.c)


def ring(dm, y, cols=40, pad=.008):
    """An oval round the head at height y above the eyes: centre z, half width, half depth."""
    a = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    # find the elevation that lands at this height
    el = np.full(64, .4)
    for _ in range(6):
        D = dirs(a, el); P = D * dm.r(D)[:, None] + locks.C0; el = el + (y - P[:, 1]) / .1
    D = dirs(a, el); P = D * dm.r(D)[:, None] + locks.C0
    z0, z1 = P[:, 2].min(), P[:, 2].max()
    return (z0 + z1) / 2, np.abs(P[:, 0]).max() + pad, (z1 - z0) / 2 + pad


def lathe(prof, cz, rx, rz, F, cols=40, lean=0.):
    """prof: [(dy, scale)] round an oval."""
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False); G = np.zeros((len(prof), cols, 3))
    for i, (y, k) in enumerate(prof):
        G[i] = np.stack([np.sin(a) * rx * k, y - lean * np.cos(a), cz + np.cos(a) * rz * k], 1) + F
    return G, a


def peak(cz, rx, rz, y, F, length=.06, drop=.02, span=1.1, n=16):
    a = np.linspace(-span, span, n); G = np.zeros((4, n, 3))
    for i, u in enumerate(np.linspace(0, 1, 4)):
        L = length * np.cos(a / span * np.pi / 2) ** .7 * u
        G[i] = np.stack([np.sin(a) * (rx + L * .6), y - drop * u * np.cos(a / span * 1.5) - .004 * np.abs(np.sin(a)), cz + np.cos(a) * (rz + L)], 1) + F
    return G


def policecap(K, head, d, col='#1c1e26'):
    """A peaked cap with a diced band."""
    dm = Dome(head, d); y = .058; cz, rx, rz = ring(dm, y, pad=.007); F = dm.F; c = F + [0, y, cz]
    cols = 96
    G, a = lathe([(y - .004, .97), (y, 1), (y + .012, 1), (y + .024, 1), (y + .036, 1.005)], cz, rx, rz, F, cols, .012)
    # diced squares, each its own quad so that the edges stay crisp
    for i in range(1, 4):
        for j in range(0, cols, 2):
            q = np.array([[G[i, j], G[i, (j + 2) % cols]], [G[i + 1, j], G[i + 1, (j + 2) % cols]]])
            K.sheet(q, '#e4e4e0' if (i + j // 2) % 2 else '#141418', gloss=.2, out=c)
    K.sheet(G[:2], col, gloss=.3, closed=True, out=c)
    G2, _ = lathe([(y + .036, 1.005), (y + .05, 1.1), (y + .066, 1.24), (y + .074, 1.24), (y + .08, 1.1), (y + .084, .6), (y + .086, .02)], cz, rx, rz, F, 40, .012)
    G2[1:, :, 1] += (.012 * np.cos(np.linspace(0, 2 * np.pi, 40, endpoint=False)))[None] * np.array([.3, .8, 1, 1, .5, 0])[:, None]
    K.sheet(G2, col, gloss=.15, closed=True, out=c)
    K.sheet(peak(cz, rx, rz, y - .01, F, .055, .02), '#101012', gloss=.9, out=c - [0, .2, 0])
    K.ball(F + [0, y + .046, cz + rz * 1.16 + .004], (.012, .015, .006), '#c8c8c0', gloss=.9)


def flatcap(K, head, d, col):
    dm = Dome(head, d)
    G, S, a = dm.shell(tilt(.55, .15), 10, 40, lambda u, a: .01 + .012 * np.sin(u * 3) + .02 * np.maximum(np.cos(a), 0) * np.sin(u * 3.1))
    G[..., 1] -= .012 * S * np.maximum(np.cos(a), 0)[None]
    G = cap_top(G); S = np.concatenate([S, S[-1:]])
    y = .065; cz, rx, rz = ring(dm, y)
    return [cloth(G, col, dm.c, (3, 1), .85 + .15 * S), cloth(peak(cz, rx * .98, rz, y - .004, dm.F, .045, .018, 1.0), col, dm.c - [0, .2, 0], (1, .5), np.full((4, 16), .8), False)]


def bucket(K, head, d, col):
    dm = Dome(head, d); y = .058; cz, rx, rz = ring(dm, y, pad=.01)
    top = min(head.v[:, 1].max() - dm.F[1], .135) + .01
    prof = [(y - .028, 1.42), (y - .026, 1.44), (y - .01, 1.2), (y + .005, 1.02), (y + .03, 1.0), (top - .015, .9), (top, .75), (top + .004, .4), (top + .005, .02)]
    G, a = lathe(prof, cz, rx, rz, dm.F, 40, .012)
    sh = np.array([.75, .9, .95, .8, 1, 1, 1, 1, 1])[:, None] * np.ones((1, 40))
    return [cloth(G, col, dm.F + [0, y - .1, cz], (4, 1), sh)]


def nursecap(K, head, d, col='#ecebe6', band=None):
    dm = Dome(head, d); dm.R = dm.raw; a = np.linspace(-1.25, 1.25, 20)
    prof = [(.75, .004), (.8, .02), (.95, .03), (1.2, .028), (1.5, .018), (1.75, .004)]
    G = np.zeros((len(prof), len(a), 3))
    for i, (el, o) in enumerate(prof):
        aa = a * (1 - .4 * i / 5); D = np.stack([np.sin(aa) * .8, np.cos(aa) * np.sin(el), np.cos(aa) * np.cos(el)], 1); D = norm(D)
        k = np.cos(a / 1.25 * 1.4) ** .5
        G[i] = dm.c + D * (dm.r(D) + .006 + o * k)[:, None]
    K.sheet(G, col, gloss=.1, out=dm.c)
    if band: K.sheet(G[1:3] + norm(G[1:3] - dm.c) * .001, band, gloss=.1, out=dm.c)


def beret(K, head, d, col):
    dm = Dome(head, d)
    G, S, a = dm.shell(tilt(.62, .3), 10, 40, lambda u, a: .008 + .03 * np.sin(min(u * 1.6, 1) * np.pi) * (.6 + .4 * np.sin(a)) + .01 * u)
    G = cap_top(G); S = np.concatenate([S, S[-1:]])
    return [cloth(G, col, dm.c, (3, 1), .8 + .2 * S)]


def peruke(K, head, d, col='#cfc8b8'):
    """A judge's wig: close rows of small curls over the crown and down past the ears, with two short tails behind."""
    dm = Dome(head, d); base = C(col); r = np.random.default_rng(4)
    G, S, a = dm.shell(tilt(.6, -.75), 12, 40, lambda u, a: .008 + .004 * u)
    K.sheet(cap_top(G), base * .75, gloss=.05, closed=True, out=dm.c)
    def curl(c, t, n, L=.016, rad=.0095):
        """One short horizontal roll."""
        t = norm(t); u = np.array([-1, -.5, .5, 1.]); P = c + u[:, None] * t * L + (1 - u[:, None] ** 2) * n * .002
        K.tube(P, rad * np.array([.4, 1, 1, .4]), base * r.uniform(.9, 1.04), gloss=.05, m=5)
    # rows round the head, each curl lying level
    rows = 8
    for i in range(rows):
        s = i / rows
        for j in range(n := max(5, int(22 * (1 - s * .8)))):
            az = (j + .5 * (i % 2)) / n * 2 * np.pi
            e0 = tilt(.62, -.5)(az); el = e0 + (1.5 - e0) * (s + .04)
            D = dirs(np.array(az), np.array(el)); c = dm.c + D * (dm.r(D[None])[0] + .012 + .004 * s)
            curl(c, np.array([np.cos(az), 0, -np.sin(az)]), D, .018 if s < .7 else .014, .0105)
    # the falls beside the face
    for sg in (1, -1):
        for i in range(5):
            y = .035 - i * .019
            for j in range(4):
                z = -.04 - j * .024 - .01 * (i % 2)
                x = .09 - .022 * ((z + .085) / .06) ** 2 - .004 * i / 4
                c = dm.F + [sg * x, y, z]; n_ = norm(np.array([sg, 0, (z + .085) * 8]))
                curl(c, np.array([0, 0, 1.]) + [sg * -(z + .085) * 8, 0, 0], n_, .014)
        G = np.array([[dm.F + [sg * (.084 - .022 * ((z + .085) / .06) ** 2), y, z] for z in np.linspace(-.03, -.135, 6)] for y in (.05, 0, -.05)])
        K.sheet(G, base * .7, gloss=.05, out=dm.c)
    for i in range(4):  # across the nape
        y = .0 - i * .019
        for j in range(7):
            az = 2.25 + (j + .5 * (i % 2)) / 7 * 1.8; D = np.array([np.sin(az), 0, np.cos(az)])
            curl(dm.F + [D[0] * .086, y, -.075 + D[2] * .112], np.array([np.cos(az), 0, -np.sin(az)]), D, .015)
    for sg in (1, -1):  # tails
        for i in range(3): curl(dm.F + [sg * .014, -.075 - i * .017, -.178], np.array([1., 0, 0]), np.array([0, 0, -1.]), .011, .009)
    K.ball(dm.F + [0, -.07, -.186], (.02, .008, .006), '#1a1a1c', gloss=.3, n=8, m=4)


def shades(K, head, d, col='#15130f', **kw):
    groom.glasses(K, head, d, col, **{'kind': 'square', 'lens': '#0c0d10', 'th': .003, **kw})


def earrings(K, head, d, col='#c8a040'):
    q = head.v - groom.frame(d)
    for sg in (1, -1):
        s = q[(q[:, 0] * sg > .06) & (q[:, 1] < -.02) & (q[:, 1] > -.06) & (q[:, 2] < -.05) & (q[:, 2] > -.11)]
        if len(s): p = s[(s[:, 0] * sg).argmax()]; K.ball(p + groom.frame(d) + [0, -.008, 0], .006, col, gloss=.9, n=8, m=6)


# ------------------------------------------------------------------ on the body
def surf(body):
    """Nearest points and weights on a body."""
    tree = cKDTree(body.v)
    def W(v):
        dist, i = tree.query(v, 4); w = 1 / (dist + .005); w /= w.sum(1, keepdims=True)
        return (body.W[i] * w[..., None]).sum(1)
    return tree, W


def front_z(body, x, y, back=False, r=.03):
    m = (np.abs(body.v[:, 0] - x) < r) & (np.abs(body.v[:, 1] - y) < r) & (B().wsum(body, B().ARMS) < .5)
    if not m.any(): return -.12 if back else .12
    return body.v[m, 2].min() if back else body.v[m, 2].max()


def neckring(body, d, dy=0., pad=.008, n=32):
    nk = d['T']['neck']; a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    m = (np.abs(body.v[:, 1] - (nk[1] + dy)) < .02) & (np.hypot(body.v[:, 0], body.v[:, 2] - nk[2]) < .1)
    q = body.v[m]; rx = max(.062, np.percentile(np.abs(q[:, 0]), 80) if len(q) > 8 else 0); rx = min(rx, .08) + pad
    cz = nk[2] + .012; rz = .066 + pad
    return a, rx, rz, cz


def collar(K, body, d, col='#e8e6e0', kind='dog'):
    """A band round the neck: a clerical collar, or a judge's bands."""
    nk = d['T']['neck']; a, rx, rz, cz = neckring(body, d)
    W = lambda v: B().rigid(v, 'upperChest', 'neck', .5)
    y = nk[1] + .012
    def band(y0, y1, k, c):
        G = np.array([np.stack([np.sin(a) * rx * s, yy - .018 * np.cos(a), cz + np.cos(a) * rz * s], 1) for yy, s in ((y0, k * 1.04), (y1, k))])
        K.sheet(G, c, gloss=.1, closed=True, out=[0, y, cz], W=W)
    if kind == 'dog':
        band(y - .03, y + .012, 1., '#141416')
        t = np.linspace(-.3, .3, 6)
        G = np.array([np.stack([np.sin(t) * (rx + .002), yy - .018 * np.cos(t), cz + np.cos(t) * (rz * 1.02 + .003)], 1) for yy in (y - .022, y + .01)])
        K.sheet(G, col, gloss=.1, out=[0, y, cz], W=W)
    elif kind == 'bands':
        band(y - .03, y + .005, 1., col)
        for sg in (1, -1):
            G = np.zeros((6, 2, 3))
            for i in range(6):
                u = i / 5; yy = y - .03 - u * .13; x0 = sg * (.003 + .006 * u); x1 = sg * (.022 + .016 * u)
                z = max(front_z(body, sg * .02, yy), cz + rz * (1 - u)) + .012
                G[i] = [[x0, yy, z], [x1, yy, z]]
            G[..., 2] = ndimage.maximum_filter1d(G[..., 2], 3, axis=0)
            K.sheet(G, col, gloss=.1, out=[0, y - .1, 0], W=lambda v: B().rigid(v, 'upperChest'))


def bowtie(K, body, d, col):
    nk = d['T']['neck']; y = nk[1] - .03; z = front_z(body, 0, y) + .012; c = np.array([0, y, z])
    for sg in (1, -1):
        G = np.array([[c + [sg * x, s * h, -.01 * x / .05] for s in (-1, 0, 1)] for x, h in ((0, .008), (.025, .016), (.05, .024), (.055, .0))])
        K.sheet(G, col, 'upperChest', .5, out=c - [0, 0, .1])
    K.ball(c + [0, 0, .004], (.011, .012, .008), col, 'upperChest', .5, 8, 6)


def beads(K, body, d, col, n=22, r=.006):
    nk = d['T']['neck']; rng = np.random.default_rng(2)
    for i, t in enumerate(np.linspace(-1.9, 1.9, n)):
        x = np.sin(t) * .075; y = nk[1] - .02 - .07 * max(np.cos(t), 0) ** 2
        z = max(nk[2] + .01 + np.cos(t) * .07, front_z(body, x, y, r=.025) if np.cos(t) > .2 else -1) + r
        c = C(col[i % len(col)]) if isinstance(col, (list, tuple)) else C(col)
        K.ball([x, y, z], r * rng.uniform(.8, 1.2), c, 'upperChest', .6, 8, 5)


def softbox(c, h, sq=.45, n=20, m=12):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); G = np.zeros((m, n, 3)); f = lambda v: np.sign(v) * np.abs(v) ** sq
    for i in range(m):
        th = np.pi * (.01 + .98 * i / (m - 1)); s = f(np.sin(th))
        G[i] = np.stack([f(np.sin(a)) * s * h[0], np.full(n, f(np.cos(th)) * h[1]), f(np.cos(a)) * s * h[2]], 1)
    return G + c


def rucksack(K, body, d, col, trim='#2a2a2c', size=1., roll=None):
    T = d['T']; sh = T['upperArmL']; y = sh[1] - .2; zb = front_z(body, 0, y, True, .08)
    W = lambda v: B().rigid(v, 'upperChest', 'chest', .4)
    h = np.array([.15, .21, .09]) * size; c = np.array([0, y, zb - h[2] + .015])
    K.sheet(softbox(c, h), col, gloss=.25, closed=True, out=c, W=W)
    c2 = c + [0, h[1] * .85, .0]; K.sheet(softbox(c2, h * [1.04, .28, 1.06]), C(col) * .8, gloss=.25, closed=True, out=c2, W=W)
    c3 = c + [0, -h[1] * .35, -h[2] * .95]; K.sheet(softbox(c3, h * [.7, .4, .35]), C(col) * .85, gloss=.25, closed=True, out=c3, W=W)
    if roll:
        c4 = c + [0, -h[1] - .05, 0]; K.tube([c4 - [.24, 0, 0], c4 - [.235, 0, 0], c4 + [.235, 0, 0], c4 + [.24, 0, 0]], [.01, .065, .065, .01], roll, gloss=.1, m=14, W=W)
    _, SW = surf(body)
    for sg in (1, -1):
        x = sg * .1; top = body.v[(np.abs(body.v[:, 0] - x) < .02) & (np.abs(body.v[:, 2]) < .05), 1].max()
        P = [[x, y + h[1] * .7, zb], [x, top - .02, zb * .6], [x, top + .01, 0]]
        for yy in np.linspace(top - .06, y - .12, 5): P.append([x * 1.1, yy, front_z(body, x * 1.1, yy) + .01])
        P.append([sg * .17, y - .16, 0]); P.append([x, y - h[1] * .8, zb])
        P = np.array(P); u = np.linspace(0, len(P) - 1, 30)
        P = np.stack([ndimage.gaussian_filter1d(np.interp(u, np.arange(len(P)), P[:, k]), 1.2, mode='nearest') for k in range(3)], 1)
        G = np.stack([P - [.022, 0, 0], P + [.022, 0, 0]], 1)
        K.sheet(G, trim, gloss=.1, out=[0, y, 0], W=SW)


def link(K, c, t, n, col, bone, L=.022, w=.013, r=.0045, **kw):
    t = norm(t); n = norm(n - t * (n @ t)); a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    K.tube(c + np.cos(a)[:, None] * t * L + np.sin(a)[:, None] * n * w, r, col, bone, .6, 5, True, **kw)


def chain(K, P, col, bone, step=.034, **kw):
    P = np.asarray(P, float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.r_[0, np.cumsum(seg)]
    at = lambda q: np.array([np.interp(q, s, P[:, k]) for k in range(3)])
    for i, q in enumerate(np.arange(step / 2, s[-1], step)):
        t = norm(at(q + .01) - at(q - .01)); n = np.cross(t, [0, 1., 0] if abs(t[1]) < .9 else [1., 0, 0])
        if i % 2: n = np.cross(t, n)
        link(K, at(q), t, n, col, bone, **kw)


def cuff(K, c, axis, R, col, bone, w=.035):
    axis = norm(axis); X = norm(np.cross(axis, [0, 0, 1.] if abs(axis[2]) < .9 else [1., 0, 0])); Y = np.cross(axis, X)
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False); ring_ = np.cos(a)[:, None] * X + np.sin(a)[:, None] * Y
    G = np.array([c + axis * o + ring_ * (R + e) for o, e in ((-w / 2, -.006), (-w / 2, 0), (w / 2, 0), (w / 2, -.006))])
    K.sheet(G, col, bone, .6, True, c)


def shackles(K, body, d, col='#3a3a3c', ball=True):
    """Irons on the wrists and one ankle, with a ball and chain. The ball and its chain ride on two spare bones,
    which Actor moves so that the ball drags along the ground or dangles."""
    T = d['T']
    for s, sg in (('L', 1), ('R', -1)):
        h = T['hand' + s]; c = h - [sg * .04, 0, 0]
        cuff(K, c, [1, 0, 0], .04, col, 'foreArm' + s)
        link(K, c + [0, -.055, 0], np.array([0, -1., 0]), np.array([1., 0, 0]), col, 'foreArm' + s)
    f = T['footL']; c = f + [0, .07, -.01]
    cuff(K, c, [0, 1, 0], .062, col, 'shinL', .045)
    if ball:
        hp = T['hips']; a = hp + [.15, 0, 0]; b = hp + [-.15, 0, 0]; L, R = .36, .1
        K.ball(a, R, col, 'skirtL', .55, 16, 10)
        link(K, a + [0, R + .01, 0], np.array([0, 1., 0]), np.array([1., 0, 0]), col, 'skirtL', .02, .016, .006)
        chain(K, [b, b - [0, L, 0]], col, 'skirtR')
        K.meta = dict(tether=dict(bone='shinL', at=[round(float(v), 4) for v in c + [.065, 0, 0] - T['shinL']], len=L, r=R))

groom.ON_HEAD.update(beanie=beanie, headband=headband, policecap=policecap, flatcap=flatcap, bucket=bucket, nursecap=nursecap, beret=beret, peruke=peruke, shades=shades, earrings=earrings)
groom.ON_BODY.update(collar=collar, bowtie=bowtie, beads=beads, rucksack=rucksack, shackles=shackles)
