"""The landmarks of the `london` set, built for the camera: carved relief, traceried windows and weathered stone.
They stand beyond the reach of the shadow map, so the shade in every recess and under every ledge is painted in."""
from _south_london import *
from kit import TILE, tintfor
import scene as _scene

HONEY = ('sandstone', '#b8945e')
HONEY2 = ('sandstone', '#d2b07c')
PORTLAND = ('stone', '#aaa090')
PORTLAND2 = ('stone', '#cfc6b4')
GILT = ('paint', '#c89a38')
GILT2 = ('paint', '#e0b850')
PRUSSIAN = ('paint', '#1e3466')
IRON = ('slate', '#3e4652')
SUN = (38, 55)   # the sun of the `sights` scene, whose shadows are painted onto the stone
_cache = {}


def _tint(mat):
    k = (mat[0], mat[1] if isinstance(mat[1], (str, type(None))) else tuple(mat[1]))
    if k not in _cache: _cache[k] = tintfor(mat[0], mat[1])
    return _cache[k]


class Mason:
    """Gathers flat-shaded faces with a colour at every corner and hands them over in one piece per surface."""
    def __init__(s, m, seed=0, light=.6):
        s.m, s.r, s.seed, s.light = m, random.Random(seed), seed, light
        s.buf = {}; s.use(HONEY)

    def use(s, mat, k=1.):
        s.mat, s.c = mat[0], _tint(mat) * k; return s

    def _put(s, P, C, T, N):
        b = s.buf.setdefault(s.mat, [[], [], [], [], 0])
        P = np.asarray(P, float); W = P @ s.m.R.T + s.m.T
        n = np.asarray(N, float) @ s.m.R.T; n /= max(np.linalg.norm(n), 1e-9)
        b[0].append(W); b[1].append(np.broadcast_to(n, W.shape)); b[2].append(np.broadcast_to(C, W.shape)); b[3].append(np.asarray(T) + b[4]); b[4] += len(W)

    def poly(s, P, k=1., out=None, c=None):
        """Convex polygon. k scales the colour, one value or one per corner."""
        P = np.asarray(P, float); n = np.cross(P[1] - P[0], P[2] - P[0])
        if len(P) > 3 and np.linalg.norm(n) < 1e-9: n = np.cross(P[2] - P[0], P[3] - P[0])
        T = np.array([[0, i, i + 1] for i in range(1, len(P) - 1)])
        if out is not None and n @ np.asarray(out, float) < 0: n = -n; T = T[:, ::-1]
        C = (s.c if c is None else np.asarray(c)) * np.reshape(np.asarray(k, float), (-1, 1))
        s._put(P, C, T, n)

    def q(s, x0, y0, x1, y1, z=0, k=1., kt=None):
        """Front-facing rectangle, shaded from k below to kt above."""
        kt = k if kt is None else kt
        s.poly([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (k, k, kt, kt))

    def qs(s, x0, y0, x1, y1, z, kl, kr):
        s.poly([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (kl, kr, kr, kl))

    def box(s, x0, y0, z0, x1, y1, z1, skip='b', k=1., kt=None):
        """A block standing out from a wall. Its flanks and underside are darkened."""
        kt = k if kt is None else kt; L = s.light
        if 'f' not in skip: s.q(x0, y0, x1, y1, z1, k, kt)
        if 'l' not in skip: s.poly([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (k * L * .8, k * L, kt * L, kt * L * .8))
        if 'r' not in skip: s.poly([(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], (k * .85, k * .7, kt * .7, kt * .85))
        if 't' not in skip: s.poly([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], kt * 1.12)
        if 'd' not in skip: s.poly([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], k * .4)
        if 'b' not in skip: s.poly([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], (k, k, kt, kt))

    def ledge(s, x0, x1, y, h, d, z=0, k=1., drop=None):
        """A string course with the shade it throws on the wall below."""
        s.box(x0, y, z, x1, y + h, z + d, 'b', k * .92, k * 1.05)
        s.q(x0, y - (drop or d * 1.6 + .2), x1, y, z + .04, k * .78, k * .42)

    def wall(s, x0, y0, x1, y1, z=0, step=3., k=1., top=.3, foot=.3, soot=.5):
        """A broad wall carrying streaks of soot, grime at its foot and shade under its head."""
        nx, ny = max(1, int((x1 - x0) / step)), max(1, int((y1 - y0) / step))
        X, Y = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1)); P = np.stack([X, Y, np.full_like(X, z)], -1).reshape(-1, 3)
        W = P @ s.m.R.T + s.m.T; u = W[:, 0] * .8 + W[:, 2] * .6; y = W[:, 1]
        st = fbm(u * .45, y * .05, 1., 2, s.seed); bl = fbm(u * .09, y * .1, 1., 2, s.seed + 7)
        t = (P[:, 1] - y0) / max(y1 - y0, 1e-6)
        d = np.clip((st - .42) * 2.6, 0, 1) * soot + (bl - .5) * .6 + (1 - sstep(0, .25, t)) * foot + sstep(.8, 1, t) * top
        C = s.c * (k * (1 - np.clip(d, -.15, .75)))[:, None]
        C = C * (1 - np.clip(d, 0, .6)[:, None] * np.array([.05, .0, -.12]))
        s._put(P, C, gridtri(ny + 1, nx + 1), (0, 0, 1))

    def streak(s, x, y, w, L, z=.05, k=.55):
        """A run of dirt down from a sill."""
        k = .5 + k * .5; s.poly([(x, y - L, z), (x + w / 2, y, z), (x, y, z)], (.95, .9, k)); s.poly([(x, y - L, z), (x, y, z), (x - w / 2, y, z)], (.95, k, .9))

    def arch(s, w, h, n=3, kind='g'):
        """Right half of an arch head, from springing to crown: [(dx, dy)]."""
        if kind == 'r':
            sp = h - w / 2; return [(w / 2 * math.cos(a), sp + w / 2 * math.sin(a)) for a in np.linspace(0, H90, n + 1)]
        R = w * (.8 if kind == 'g' else 1.1); rise = math.sqrt(R * R - (R - w / 2) ** 2); sp = max(h - rise, 0); a = math.acos((R - w / 2) / R)
        return [(w / 2 - R + R * math.cos(a * i / n), sp + R * math.sin(a * i / n)) for i in range(n + 1)]

    def fill_(s, x, y, w, h, z=0, n=3, kind='g', lo=1., hi=.45):
        """Fills a pointed opening, darker toward its head."""
        A = s.arch(w, h, n, kind); sp = A[0][1]
        if sp > 0: s.q(x - w / 2, y, x + w / 2, y + sp, z, lo, (lo + hi) / 2)
        P = [(x + a, y + b, z) for a, b in A] + [(x - a, y + b, z) for a, b in A[-2::-1]]
        s.poly(P, [(lo + hi) / 2 + (hi - lo) / 2 * (b - sp) / max(h - sp, 1e-6) for _, b in A] + [(lo + hi) / 2 + (hi - lo) / 2 * (b - sp) / max(h - sp, 1e-6) for _, b in A[-2::-1]])

    def hood(s, x, y, w, h, t, z0, z1, n=3, kind='g', k=1., jambs=True):
        """A moulded surround standing proud of the wall round an opening."""
        A = s.arch(w, h, n, kind); B_ = s.arch(w + 2 * t, h + t * 1.3, n, kind)
        B_ = [(b[0], max(b[1], a[1])) for a, b in zip(A, B_)]
        for sg in (1, -1):
            for i in range(n):
                a0, a1, b0, b1 = A[i], A[i + 1], B_[i], B_[i + 1]
                P = lambda p, z: (x + sg * p[0], y + p[1], z)
                s.poly([P(a0, z1), P(b0, z1), P(b1, z1), P(a1, z1)], k * 1.05, (0, 0, 1))
                s.poly([P(a0, z0), P(a0, z1), P(a1, z1), P(a1, z0)], (k * .35, k * .55, k * .55, k * .35), (-sg, -.6, 0))
            if jambs and A[0][1] > 0:
                e = x + sg * w / 2; o = e + sg * t
                s.box(min(e, o), y, z0, max(e, o), y + A[0][1], z1, 'btd' + ('r' if sg > 0 else 'l'), k * .95, k)

    def glass(s, x, y, w, h, z=.06, lights=2, rows=3, trim=HONEY2, n=3, kind='g', d=.5, bar=.14, sill=True, hood=.3, lit=0.):
        """A traceried window sunk behind a moulded surround."""
        r = s.r; g = r.choice(('#24303c', '#2c3a4a', '#1e262e', '#34424e', '#222a32'))
        if r.random() < lit: s.use(('matte', '#b88a50')); s.fill_(x, y, w, h, z, n, kind, 1.1, .6)
        else: s.use(('matte', g)); s.fill_(x, y, w, h, z, n, kind, 1.5, .45)
        sp = s.arch(w, h, n, kind)[0][1]
        s.use(trim)
        for i in range(1, lights): xx = x - w / 2 + w * i / lights; s.q(xx - bar / 2, y, xx + bar / 2, y + sp + (h - sp) * .7 * (1 - abs(2 * i / lights - 1)), z + .1, .95, .7)
        for j in range(1, rows): yy = y + sp * j / rows; s.q(x - w / 2, yy - bar / 2, x + w / 2, yy + bar / 2, z + .12, .95)
        if hood: s.hood(x, y, w, h, hood, 0, z + d, n, kind)
        if sill:
            s.box(x - w / 2 - hood - .1, y - .3, 0, x + w / 2 + hood + .1, y, z + d + .15, 'blr', 1.05)
            if r.random() < .6: s.streak(x + r.uniform(-.2, .2) * w, y - .3, w * r.uniform(.5, 1), r.uniform(1, 2.6), .04, .6)

    def panel(s, x, y, w, h, z=.05, k=.62, n=2):
        """Blind tracery: a sunk panel with a pale edge."""
        s.fill_(x, y, w, h, z, n, 'g', k * 1.25, k * .7)

    def pin(s, x, y, z, w, h, mat=HONEY2, shaft=.35, tip=None, back=False):
        """A pinnacle: square shaft and spirelet."""
        s.use(mat); a = w / 2; ys = y + h * shaft
        if shaft: s.box(x - a, y, z - a, x + a, ys, z + a, 'td' if back else 'tdb', .9, 1.05)
        C = [(x - a, ys, z + a), (x + a, ys, z + a), (x + a, ys, z - a), (x - a, ys, z - a)]
        for i in range(4):
            if i == 2 and not back: continue
            s.poly([C[i], C[(i + 1) % 4], (x, y + h, z)], (.85, .85, 1.15))
        if tip: s.use(tip); s.poly([(x - a * .3, y + h * .9, z + a * .35), (x + a * .3, y + h * .9, z + a * .35), (x, y + h * 1.08, z)], 1.1, out=(0, 0, 1))

    def buttress(s, x, y0, y1, w, d, mat=HONEY2, steps=3):
        """A buttress stepping back as it rises, with a cast shadow to its left."""
        s.use(mat); H = (y1 - y0) / steps
        for i in range(steps):
            dd = d * (1 - i * .6 / steps); ww = w * (1 - i * .12); a, b = y0 + i * H, y0 + (i + 1) * H
            s.box(x - ww / 2, a, 0, x + ww / 2, b - .5, dd, 'btd', .85, 1.05)
            nd = d * (1 - (i + 1) * .6 / steps) if i < steps - 1 else dd * .6
            s.poly([(x - ww / 2, b - .5, dd), (x + ww / 2, b - .5, dd), (x + ww / 2, b, nd), (x - ww / 2, b, nd)], 1.15)
            s.qs(x - ww / 2 - dd * .8, a, x - ww / 2, b, .03, .8, .5)

    def ring(s, x, y, z, r0, r1, n=32, k=1., k1=None):
        k1 = k if k1 is None else k1
        for i in range(n):
            a, b = i / n * 2 * PI, (i + 1) / n * 2 * PI
            P = lambda r, t: (x + r * math.cos(t), y + r * math.sin(t), z)
            if r0 <= 0: s.poly([(x, y, z), P(r1, a), P(r1, b)], (k, k1, k1))
            else: s.poly([P(r0, a), P(r1, a), P(r1, b), P(r0, b)], (k, k1, k1, k))

    def bar(s, a, b, w, z, k=1.):
        """A flat strut in the wall plane."""
        dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy) or 1; ox, oy = dy / l * w / 2, -dx / l * w / 2
        s.poly([(a[0] - ox, a[1] - oy, z), (a[0] + ox, a[1] + oy, z), (b[0] + ox, b[1] + oy, z), (b[0] - ox, b[1] - oy, z)], k, (0, 0, 1))

    def drum(s, x, z, prof, n=8, a0=0., k=1., kt=None, shade_=.25):
        """A faceted tower or spire through [(r, y)]."""
        kt = k if kt is None else kt; y0, y1 = prof[0][1], prof[-1][1]
        K = lambda y: k + (kt - k) * (y - y0) / max(y1 - y0, 1e-6)
        for i in range(n):
            a, b = a0 + i / n * 2 * PI, a0 + (i + 1) / n * 2 * PI; j = 1 + (s.r.random() - .5) * shade_ * .3
            for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
                P = [(x + r0 * math.sin(a), h0, z + r0 * math.cos(a)), (x + r0 * math.sin(b), h0, z + r0 * math.cos(b)), (x + r1 * math.sin(b), h1, z + r1 * math.cos(b)), (x + r1 * math.sin(a), h1, z + r1 * math.cos(a))]
                kk = (K(h0) * j, K(h0) * j, K(h1) * j, K(h1) * j)
                if r1 < 1e-4: s.poly(P[:3], kk[:3])
                elif r0 < 1e-4: s.poly([P[0], P[2], P[3]], (kk[0], kk[2], kk[3]))
                else: s.poly(P, kk)

    def strut(s, a, b, w, h=None, k=1.):
        """A square member between two points."""
        a, b = V(a), V(b); h = h or w; d = nrm(b - a); up = V(0, 1, 0) if abs(d[1]) < .95 else V(1, 0, 0)
        X = nrm(np.cross(up, d)) * w / 2; Y = nrm(np.cross(d, X)) * h / 2
        C = [X + Y, -X + Y, -X - Y, X - Y]
        for i in range(4):
            p, q = C[i], C[(i + 1) % 4]; o = p + q
            s.poly([a + p, a + q, b + q, b + p], k * (1.1 if o[1] > .01 else .55 if o[1] < -.01 else .95), o)

    def flush(s, weather=.6, sun=SUN, depth=.5):
        G = {mat: [np.concatenate(a) for a in b[:4]] for mat, b in s.buf.items()}
        shade_ = s.shadows(G, sun) if sun and _scene.BVHTree else {}
        for mat, (P, N, C, T) in G.items():
            if weather and mat in ('sandstone', 'stone', 'ashlar', 'slate', 'stockbrick', 'brick'):
                u = P[:, 0] * .7 + P[:, 2] * .7
                f = fbm(u * .12, P[:, 1] * .08, 1., 2, s.seed + 11) - .5; g = fbm(u * .6, P[:, 1] * .06, 1., 1, s.seed + 13) - .5
                C = C * (1 + (f * 1.2 + g * .8) * weather)[:, None]
            if mat in shade_:
                d = shade_[mat][:, None] * depth; C = C * (1 - d * np.array([1.08, 1.0, .82]))
            s.m.add(P, T, N, boxuv(P, N, (TILE.get(mat, 1) or 1) * 1.6), C, mat, world=True)
        s.buf = {}

    def shadows(s, G, sun, reach=30.):
        """How far each corner lies in the shadow of the building itself."""
        el, az = math.radians(sun[0]), math.radians(sun[1]); D = np.array([math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az)])
        bvh = _scene.bvh_of({k: (P, N, None, C, T) for k, (P, N, C, T) in G.items()}); rc = bvh.ray_cast; dv = _scene.Vector(D); out = {}
        for mat, (P, N, C, T) in G.items():
            o = np.zeros(len(P)); lit = N @ D > .05
            # one ray for each small face, one per corner for broad ones
            start = 0
            for piece in s.buf[mat][0]:
                n = len(piece); a, b = start, start + n; start = b
                if not lit[a]: o[a:b] = .6; continue
                Q_ = P[a:b]; nn = N[a] * .08
                if n <= 6 and np.ptp(Q_, 0).max() < 5:
                    if rc(_scene.Vector(Q_.mean(0) + nn), dv, reach)[0] is not None: o[a:b] = 1
                else:
                    c = Q_.mean(0)
                    for i in range(n):
                        p = Q_[i] + (c - Q_[i]) * (.15 if n <= 6 else 0) + nn
                        if rc(_scene.Vector(p), dv, reach)[0] is not None: o[a + i] = 1
            out[mat] = o
        return out


def sides(m, w, d=None, which=(0, 1, 2, 3)):
    """Yields (index, width) with the frame on each face of a w by d block, facing out."""
    d = d or w
    for f in which:
        L, o = (w, d / 2) if f % 2 == 0 else (d, w / 2)
        with m.at(ry=f * H90), m.at(0, 0, o): yield f, L


# ------------------------------------------------------------ Westminster
def dial(b, x, y, R, z):
    """The clock: gilt frame, Prussian blue spandrels, opal glass."""
    h = R * 1.32
    b.use(GILT); b.box(x - h - .35, y - h - .35, 0, x + h + .35, y + h + .35, z, 'b', .9, 1.1)
    b.use(PRUSSIAN); b.q(x - h + .25, y - h + .25, x + h - .25, y + h - .25, z + .08, .8, 1.2)
    b.use(GILT2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = x + sx * h * .72, y + sy * h * .72; e = h * .13
            b.poly([(cx, cy - e, z + .16), (cx + e, cy, z + .16), (cx, cy + e, z + .16), (cx - e, cy, z + .16)])
            b.bar((cx - sx * e * 1.8, cy + sy * e * 1.2), (cx + sx * e * 1.2, cy + sy * e * 1.2), .14, z + .16); b.bar((cx + sx * e * 1.2, cy - sy * e * 1.8), (cx + sx * e * 1.2, cy + sy * e * 1.2), .14, z + .16)
    b.ring(x, y, z + .2, R, R * 1.1, 40, 1.1, .8)
    b.use(('matte', '#f4ecd4')); b.ring(x, y, z + .22, 0, R, 40, 1.25, 1.0)
    b.use(('matte', '#1c1c20')); b.ring(x, y, z + .3, R * .93, R, 40); b.ring(x, y, z + .3, R * .7, R * .74, 40); b.ring(x, y, z + .3, R * .4, R * .43, 24)
    for i in range(24):
        a = i / 24 * PI; c, s_ = math.cos(a), math.sin(a)
        b.bar((x + c * R * .15, y + s_ * R * .15), (x + c * R * .72, y + s_ * R * .72), .05 if i % 2 else .08, z + .3)
    for i in range(12):
        a = i / 12 * 2 * PI; c, s_ = math.sin(a), math.cos(a)
        for o in ((-.12, .12) if i % 3 else (-.16, 0, .16)):
            b.bar((x + c * R * .77 + s_ * o, y + s_ * R * .77 - c * o), (x + c * R * .9 + s_ * o, y + s_ * R * .9 - c * o), .08, z + .3)
    b.ring(x, y, z + .36, 0, R * .16, 12)
    b.use(PRUSSIAN, .6)
    for a, L, w in ((-.9, .58, .3), (1.05, .86, .2)):
        c, s_ = math.sin(a), math.cos(a)
        b.bar((x - c * R * .15, y - s_ * R * .15), (x + c * R * L, y + s_ * R * L), w, z + .42)
        b.bar((x + c * R * L * .6, y + s_ * R * L * .6), (x + c * R * L * .8, y + s_ * R * L * .8), w * 2, z + .44)


def bigben(m, k=1., seen=(0, 1, 3)):
    """The Elizabeth Tower. Faces in `seen` get the full carving."""
    b = Mason(m, 3); w, H = 12., 50.
    with fine(m, 0), m.at(sc=k):
        for f, L in sides(m, w):
            full = f in seen; h = L / 2
            b.use(HONEY); b.wall(-h, -2, h, H, 0, 2. if full else 6, .92, .35, .4, .45)
            # plinth and doorway
            b.use(HONEY, .8); b.box(-h - .5, -2, 0, h + .5, 3.5, .5, 'bd', .7, 1); b.ledge(-h - .6, h + .6, 3.5, .6, .7)
            # three bays of paired lights in seven stages
            bw = 3.5
            for j in range(7):
                y = 6 + j * 6.1
                for i in (-1, 0, 1):
                    x = i * bw
                    if not full:
                        b.use(('matte', '#2c3640')); b.q(x - 1, y, x + 1, y + 4.2, .08); continue
                    b.use(HONEY); b.q(x - 1.45, y - .6, x + 1.45, y + 5.2, .06, .85, .55)
                    for o in (-.68, .68):
                        b.glass(x + o, y, 1.0, 4.3, .14, 1, 3, HONEY2, 2, 'l', .35, .14, False, .16, .04)
                    b.use(HONEY2); b.box(x - 1.5, y - .35, 0, x + 1.5, y, .6, 'b', 1.05)
                    if b.r.random() < .7: b.use(HONEY); b.streak(x + b.r.uniform(-.8, .8), y - .35, 1.4, b.r.uniform(1.2, 2.2), .05, .5)
                b.use(HONEY2); b.ledge(-h, h, y - 1.0, .4, .35)
            for x in (-5.25, -1.75, 1.75, 5.25):
                b.use(HONEY2); ww = 1.0 if abs(x) > 5 else .6
                b.box(x - ww / 2, 4, 0, x + ww / 2, H - 1.5, .7 if abs(x) > 5 else .55, 'btd', .85, 1.08)
                if full: b.qs(x - ww / 2 - .45, 4, x - ww / 2, H - 1.5, .1, .75, .5)
            # corbelled cornice under the clock stage
            b.use(HONEY2); b.ledge(-h - .3, h + .3, H - 1.6, .6, .8, drop=1.6); b.box(-h - .7, H - 1.0, 0, h + .7, H, 1.1, 'b', .8, 1.05)
            if full:
                for i in range(12): xx = -h + .5 + i; b.use(HONEY); b.box(xx - .25, H - 2.6, 0, xx + .25, H - 1.6, .6, 'btd', .6, .9)
        # clock stage
        cw = w + 1.8
        for f, L in sides(m, cw):
            full = f in seen; h = L / 2
            b.use(HONEY); b.wall(-h, H, h, H + 15, 0, 3 if full else 14, 1., .1, .3, .3)
            b.use(PRUSSIAN); b.box(-h, H + .2, 0, h, H + 1.3, .15, 'btd'); b.use(GILT2)
            for i in range(18 if full else 6): n = 18 if full else 6; xx = -h + .6 + i * (L - 1.2) / n; b.q(xx, H + .55, xx + (L - 1.2) / n * .6, H + .95, .25)
            if full: dial(b, 0, H + 7.6, 4.1, .3)
            else:
                b.use(GILT); b.q(-5.4, H + 2.2, 5.4, H + 13, .1); b.use(('matte', '#f0e8d0')); b.ring(0, H + 7.6, .2, 0, 4.1, 16)
            b.use(HONEY2)
            for sx in (-1, 1): b.box(sx * (h - .5) - .6, H, -.2, sx * (h - .5) + .6, H + 15, .7, 'btd', .9, 1.1)
            b.ledge(-h - .4, h + .4, H + 14.2, 1.0, .9, drop=1.2)
            # shields above the dial
            for i in range(7):
                xx = -4.8 + i * 1.6; b.use(('paint', ('#a82a24', '#1e3466', '#c89a38')[i % 3])); b.poly([(xx - .4, H + 14.1, .2), (xx - .4, H + 13.8, .2), (xx, H + 13.4, .2), (xx + .4, H + 13.8, .2), (xx + .4, H + 14.1, .2)])
            b.use(HONEY2); b.box(-h, H + 15.2, -.5, h, H + 16.2, .3, 'd')
            for i in range(9): b.pin(-h + .8 + i * (L - 1.6) / 8, H + 16.2, -.1, .6, 2.4, HONEY2, .3, GILT2 if full else None)
        # belfry
        bw_ = w - .4; y0 = H + 15
        for f, L in sides(m, bw_):
            full = f in seen; h = L / 2
            b.use(HONEY); b.wall(-h, y0, h, y0 + 9, 0, 4, .95, .3, .3, .3)
            for i in range(5):
                x = -4 + i * 2
                b.use(('matte', '#1a1c20')); b.fill_(x, y0 + 2, 1.3, 5.6, .08, 2, 'l', 1.6, .5)
                if full:
                    b.use(HONEY2); b.hood(x, y0 + 2, 1.3, 5.6, .2, 0, .5, 2, 'l')
                    b.use(('matte', '#5a5a58'))
                    for j in range(4): b.q(x - .65, y0 + 2.5 + j * .9, x + .65, y0 + 2.7 + j * .9, .16)
                    b.use(GILT2); b.bar((x - .95, y0 + 7.0), (x, y0 + 8.5), .22, .6); b.bar((x + .95, y0 + 7.0), (x, y0 + 8.5), .22, .6)
            b.use(HONEY2); b.ledge(-h - .3, h + .3, y0 + 8.6, .8, .6)
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.use(HONEY2); b.drum(sx * 6.2, sz * 6.2, [(1.1, H + 15), (1.1, H + 21), (1.3, H + 21), (1.3, H + 21.6), (1.0, H + 21.6)], 8, PI / 8, .85, 1.05)
                b.drum(sx * 6.2, sz * 6.2, [(1.0, H + 21.6), (0, H + 29)], 8, PI / 8, .9, 1.2)
                b.use(GILT2); b.drum(sx * 6.2, sz * 6.2, [(.25, H + 27.5), (.25, H + 29.5), (0, H + 30.5)], 4)
        # the iron roof, with dormers and gilt ribs
        r0 = H + 24.4; a = 8.3
        b.use(IRON); b.drum(0, 0, [(a, r0), (a * .82, r0 + 3), (a * .62, r0 + 7), (a * .55, r0 + 10)], 4, PI / 4, .8, 1.2)
        for i in range(4):
            t = PI / 4 + i * H90; b.use(GILT)
            P = [(a * kk * math.sin(t), r0 + yy, a * kk * math.cos(t)) for kk, yy in ((1, 0), (.82, 3), (.62, 7), (.55, 10))]
            for p, q in zip(P, P[1:]): b.strut(p, q, .35)
        for f, L in sides(m, a * 1.414):
            for i in range(7): b.pin(-5 + i * 10 / 6, r0, -.1, .45, 2.6, GILT, .2)
            for x in (-2.6, 0, 2.6):
                b.use(IRON, 1.1); b.box(x - .8, r0 + 2.5, -2.5, x + .8, r0 + 4.6, -.6, 'bd')
                b.poly([(x - .9, r0 + 4.6, -.55), (x + .9, r0 + 4.6, -.55), (x, r0 + 6.2, -.55)], 1.1)
                for sg in (-1, 1): b.poly([(x + sg * .9, r0 + 4.6, -.55), (x + sg * .9, r0 + 4.6, -3), (x, r0 + 6.2, -3), (x, r0 + 6.2, -.55)], 1, (sg, 1, 0))
                b.use(GILT2); b.fill_(x, r0 + 2.8, 1.1, 2.6, -.45, 2, 'l'); b.use(('matte', '#20242a')); b.fill_(x, r0 + 3, .6, 1.9, -.35, 2, 'l')
        b.use(GILT); b.drum(0, 0, [(a * .58, r0 + 9.6), (a * .58, r0 + 10.4), (0, r0 + 10.4)], 4, PI / 4)
        # lantern and spire
        l0 = r0 + 10.4
        for f, L in sides(m, 5.6):
            b.use(('matte', '#22262c')); b.q(-2.8, l0, 2.8, l0 + 4.5, -.3, 1.4, .5)
            b.use(GILT)
            for i in range(5): xx = -2.8 + i * 1.4; b.box(xx - .2, l0, -.3, xx + .2, l0 + 4.5, .1, 'btd')
            for i in range(4): b.hood(-2.1 + i * 1.4, l0 + 2.6, 1.0, 1.6, .18, -.3, .1, 2, 'g', 1, False)
        b.use(GILT); b.drum(0, 0, [(4.6, l0 + 4.5), (4.6, l0 + 5.3), (0, l0 + 5.3)], 4, PI / 4)
        s0 = l0 + 5.3; prof = [(4.2, s0), (2.6, s0 + 4), (1.4, s0 + 9), (.5, s0 + 14), (0, s0 + 16)]
        b.use(IRON); b.drum(0, 0, prof, 4, PI / 4, .85, 1.3)
        b.use(GILT)
        for i in range(4):
            t = PI / 4 + i * H90
            for (ra, ya), (rb, yb) in zip(prof[:3], prof[1:4]): b.strut((ra * math.sin(t), ya, ra * math.cos(t)), (rb * math.sin(t), yb, rb * math.cos(t)), .3)
            b.pin(3.1 * math.sin(t), s0, 3.1 * math.cos(t), .5, 3.5, GILT2, .3, None, True)
        b.use(GILT2); b.drum(0, 0, [(.5, s0 + 14), (.8, s0 + 14.8), (.3, s0 + 15.6), (.2, s0 + 18), (.7, s0 + 18.3), (.2, s0 + 18.6), (0, s0 + 21)], 6)
    b.flush()


def gothic_front(b, L, H, bw=4.2, floors=3, full=True, y0=3., pins=True):
    """Perpendicular bays between buttresses, from x=0 to L on the wall plane."""
    n = max(1, round(L / bw)); bw = L / n
    b.use(HONEY); b.wall(0, -1, L, H, 0, 3.5 if full else 8, .9, .35, .4, .5)
    b.use(HONEY, .78); b.box(0, -1, 0, L, y0 - .4, .4, 'bd', .7, 1); b.use(HONEY2); b.ledge(0, L, y0 - .4, .5, .6)
    fh = (H - y0 - 1.5) / floors
    for f in range(floors):
        y = y0 + f * fh
        if f: b.use(HONEY2); b.ledge(0, L, y - .2, .4, .4)
        for i in range(n):
            x = (i + .5) * bw; ww = bw * .56; wh = fh - 2.0
            if full:
                b.glass(x, y + 1.1, ww, wh, .08, 3 if f == 1 else 2, 2, HONEY2, 2, 'g', .45, .16, True, .25, .05)
            else:
                b.use(('matte', '#2c3640')); b.fill_(x, y + 1.1, ww, wh, .1, 1, 'g', 1.4, .5)
                b.use(HONEY2); b.q(x - .1, y + 1.1, x + .1, y + 1.1 + wh * .9, .2); b.q(x - ww / 2, y + 1.1 + wh * .4, x + ww / 2, y + 1.3 + wh * .4, .2)
    for i in range(n + 1):
        x = i * bw
        if full: b.buttress(x, -1, H + .5, .9, 1.2, HONEY2, 3)
        else: b.use(HONEY2); b.box(x - .45, -1, 0, x + .45, H + .5, .8, 'bd')
        if pins: b.pin(x, H + .5, .3, .8, 4.5 if i % 2 else 5.5, HONEY2, .4)
    b.use(HONEY2); b.ledge(0, L, H - 1.0, .8, .6)
    b.use(HONEY); b.box(0, H - .2, -.4, L, H + 1.2, .1, 'd')
    if full:
        for i in range(n * 2): b.use(HONEY); b.q((i + .2) * bw / 2, H, (i + .8) * bw / 2, H + .9, .18, .7, .45)


def pitched_(b, x0, x1, z0, z1, y, rise, mat=IRON):
    b.use(mat); zm = (z0 + z1) / 2; n = max(1, int((x1 - x0) / 8))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; j = b.r.uniform(.9, 1.1)
        b.poly([(a, y, z1), (c, y, z1), (c, y + rise, zm), (a, y + rise, zm)], (.75 * j, .75 * j, 1.2 * j, 1.2 * j))
        b.poly([(c, y, z0), (a, y, z0), (a, y + rise, zm), (c, y + rise, zm)], (.75, .75, 1.1, 1.1))
    b.use(HONEY); b.poly([(x0, y, z0), (x0, y, z1), (x0, y + rise, zm)]); b.poly([(x1, y, z1), (x1, y, z0), (x1, y + rise, zm)])
    b.use(GILT, .8); b.box(x0, y + rise - .1, zm - .15, x1, y + rise + .5, zm + .15, 'd')


def turret(b, x, z, r, y0, y1, spire, roof=IRON, n=8):
    b.use(HONEY2); b.drum(x, z, [(r, y0), (r, y1), (r * 1.2, y1), (r * 1.2, y1 + .8), (r, y1 + .8)], n, PI / n, .8, 1.05)
    b.use(HONEY, .7)
    for y in np.arange(y0 + 6, y1 - 2, max(7, (y1 - y0) / 6)): b.drum(x, z, [(r * 1.1, y), (r * 1.1, y + .4)], n, PI / n)
    b.use(roof); b.drum(x, z, [(r * 1.05, y1 + .8), (r * .5, y1 + .8 + spire * .4), (0, y1 + .8 + spire)], n, PI / n, .8, 1.3)
    b.use(GILT2); b.drum(x, z, [(.2, y1 + spire), (.2, y1 + spire + 2), (0, y1 + spire + 3)], 4)


def westminster(m, L=150, H=21, near=90):
    """The river front of the Palace of Westminster along +X, with pavilions, a central spire and the Victoria Tower."""
    b = Mason(m, 8); D = 22
    with fine(m, 0):
        gothic_front(b, min(L, near), H, 4.5, 3, True)
        if L > near:
            with m.at(near): gothic_front(b, L - near, H, 4.5, 3, False)
        with m.at(0, 0, -D, ry=-H90): gothic_front(b, D, H, 4.4, 3, True)
        b.use(HONEY, .8); b.box(0, -1, -D, L, H, 0, 'ftld')
        pitched_(b, 0, L, -D, -.5, H, 7)
        # dormers and stacks along the roof
        for x in np.arange(6, L - 4, 9):
            b.use(IRON, 1.1); b.box(x - 1, H + 1.5, -6, x + 1, H + 3.6, -3, 'bd'); b.poly([(x - 1.1, H + 3.6, -2.95), (x + 1.1, H + 3.6, -2.95), (x, H + 5.2, -2.95)])
            for sg in (-1, 1): b.poly([(x + sg * 1.1, H + 3.6, -2.95), (x + sg * 1.1, H + 3.6, -9), (x, H + 5.2, -9), (x, H + 5.2, -2.95)], 1, (sg, 1, 0))
            b.use(('matte', '#26303a')); b.fill_(x, H + 2.2, 1.1, 2.2, -2.85, 1)
            if int(x) % 2 == 0: b.use(HONEY); b.box(x + 3.5, H + 3, -9, x + 5, H + 10, -7.5, 'd', .8, 1); b.use(HONEY2); b.box(x + 3.3, H + 10, -9.2, x + 5.2, H + 10.6, -7.3, '')
        # pavilions breaking forward
        for cx, pw in ((10, 16), (52, 14), (96, 14), (L - 9, 16)):
            if cx + pw / 2 > L + .1: continue
            ph = H + 6; full = cx < near
            with m.at(cx - pw / 2, 0, 3):
                gothic_front(b, pw, ph, pw / 3, 3, full, 3, False)
                b.use(HONEY, .75); b.box(0, -1, -D, pw, ph, 0, 'fd', .8, .9)
                b.use(IRON); i_ = 5
                b.poly([(.5, ph, -.5), (pw - .5, ph, -.5), (pw - i_, ph + 11, -i_), (i_, ph + 11, -i_)], (.8, .8, 1.25, 1.25))
                b.poly([(.5, ph, -D + .5), (.5, ph, -.5), (i_, ph + 11, -i_), (i_, ph + 11, -D + i_)], (.7, .7, 1.1, 1.1))
                b.poly([(pw - .5, ph, -.5), (pw - .5, ph, -D + .5), (pw - i_, ph + 11, -D + i_), (pw - i_, ph + 11, -i_)], (.8, .8, 1.2, 1.2))
                b.poly([(pw - .5, ph, -D + .5), (.5, ph, -D + .5), (i_, ph + 11, -D + i_), (pw - i_, ph + 11, -D + i_)])
                b.poly([(i_, ph + 11, -i_), (pw - i_, ph + 11, -i_), (pw - i_, ph + 11, -D + i_), (i_, ph + 11, -D + i_)])
                b.use(GILT); b.box(i_, ph + 11, -i_ - .2, pw - i_, ph + 12.2, -i_ + .2, 'd')
                for x in (0, pw): turret(b, x, 0, 1.7, -1, ph + 3, 11)
                b.use(HONEY2); b.poly([(pw / 2 - 3, ph, .2), (pw / 2 + 3, ph, .2), (pw / 2, ph + 6, .2)], 1.05)
                b.use(('matte', '#26303a')); b.fill_(pw / 2, ph + .5, 2, 3.4, .3, 2)
        # the central tower and its spire
        cx, cz = L * .5, -D - 14
        b.use(HONEY); b.drum(cx, cz, [(9, 0), (9, H + 16), (9.6, H + 16), (9.6, H + 17.5), (8, H + 17.5)], 8, PI / 8, .8, 1.05)
        for i in range(8):
            t = i * PI / 4
            with m.at(cx, 0, cz, ry=t), m.at(0, 0, 9 * math.cos(PI / 8)):
                for o in (-1.4, 1.4): b.use(('matte', '#26303a')); b.fill_(o, H + 5, 1.8, 8, .1, 2, 'l', 1.4, .5)
            turret(b, cx + 9.3 * math.sin(t + PI / 8), cz + 9.3 * math.cos(t + PI / 8), 1.2, H, H + 20, 8, HONEY2, 6)
        b.use(IRON); b.drum(cx, cz, [(8, H + 17.5), (5, H + 26), (2.5, H + 36), (0, H + 52)], 8, PI / 8, .8, 1.3)
        b.use(GILT); b.drum(cx, cz, [(5.3, H + 25.5), (5.3, H + 26.5)], 8, PI / 8); b.drum(cx, cz, [(.4, H + 50), (.4, H + 54), (0, H + 56)], 4)
        # Victoria Tower at the far end
        with m.at(L + 8, 0, -10):
            vw, vh = 22, 78
            for f, W_ in sides(m, vw, None, (0, 3)):
                gothic_front_c(b, W_, vh)
            b.use(HONEY, .8); b.box(-vw / 2, -1, -vw / 2, vw / 2, vh, vw / 2, 'fld')
            for sx in (-1, 1):
                for sz in (-1, 1): turret(b, sx * vw / 2, sz * vw / 2, 2.6, -1, vh + 6, 14, HONEY2)
            b.use(HONEY2); b.drum(0, 0, [(8, vh), (6, vh + 8), (0, vh + 8)], 8, PI / 8)
            b.use(('paint', '#e0e0e0')); b.strut((0, vh + 8, 0), (0, vh + 24, 0), .5)
            b.use(('paint', '#1c2a7a')); b.box(.2, vh + 18, -.1, 9, vh + 23, .1, 'tdlr')
            b.use(('paint', '#c01820')); b.q(.2, vh + 20, 9, vh + 21, .25); b.q(4.1, vh + 18, 5.1, vh + 23, .25)
    b.flush()


def gothic_front_c(b, W_, vh):
    with b.m.at(-W_ / 2):
        gothic_front(b, W_, vh, W_ / 4, 6, False, 6, False)


# ------------------------------------------------------------ Tower Bridge
BLUE, WHITE = ('paint', '#4a8cc4'), ('paint', '#e4ecf0')


def towerbridge2(m, k=1., seen=(0, 1, 3)):
    """Spans along X, centred on the origin, roadway at y=10. Only the +Z side is dressed."""
    b = Mason(m, 21); S1, S2 = PORTLAND, PORTLAND2; GR = ('stone', '#8e887e'); RF = ('slate', '#465060')
    with fine(m, 0), m.at(sc=k):
        for sx in (-1, 1):
            with m.at(sx * 38):
                # the pier, with cutwaters and a tide mark
                outline = [(-11, 14), (0, 22), (11, 14), (11, -14), (0, -22), (-11, -14)]
                for i in range(6):
                    (x0, z0), (x1, z1) = outline[i], outline[(i + 1) % 6]
                    o = ((x0 + x1) / 2, 0, (z0 + z1) / 2)
                    for (ya, yb, mat, ka, kb) in ((-3, 2.2, ('stone', '#4e5440'), .6, 1.), (2.2, 8.6, GR, .75, 1.05), (8.6, 10, S1, .9, 1.1)):
                        b.use(mat); e = 1.04 if ya > 8 else 1
                        for t in range(4):
                            u0, u1 = t / 4, (t + 1) / 4; j = b.r.uniform(.88, 1.08)
                            P = lambda u, y: ((x0 + (x1 - x0) * u) * e, y, (z0 + (z1 - z0) * u) * e)
                            b.poly([P(u0, ya), P(u1, ya), P(u1, yb), P(u0, yb)], (ka * j, ka * j, kb * j, kb * j), o)
                    b.use(S1, .9); b.poly([(0, 10, 0), (x0 * 1.04, 10, z0 * 1.04), (x1 * 1.04, 10, z1 * 1.04)], 1, (0, 1, 0))
                    b.use(S2, .9); b.strut((x0, 10.6, z0), (x1, 10.6, z1), .8, 1.2)
                for sz in (-1, 1):  # lamps on the cutwaters
                    b.use(('paint', '#1c2420')); b.strut((0, 10, sz * 19), (0, 16, sz * 19), .5); b.use(('matte', '#f0e0b0')); b.drum(0, sz * 19, [(.5, 16), (.8, 17.5), (0, 18.3)], 6)
                # the tower
                W_, D_, T = 16, 20, 54
                for f, L in sides(m, W_, D_):
                    full = f in seen; h = L / 2; road = f % 2 == 1
                    b.use(S1); b.wall(-h, 10, h, T, 0, 2.5 if full else 8, .95, .35, .25, .55)
                    b.use(S1, .85); b.box(-h, 10, 0, h, 13, .5, 'bd', .8, 1)
                    for y in (25, 34.5, 44):
                        b.use(S2); b.ledge(-h, h, y, .7, .6)
                    if road:
                        # the arch the road runs through
                        b.use(('matte', '#15171a')); b.fill_(0, 10.5, 10, 13, .6, 4, 'g', 1.8, .5)
                        b.use(S2); b.hood(0, 10.5, 10, 13, 1.0, 0, 1.3, 4, 'g'); b.use(S1, .8); b.hood(0, 10.5, 12, 15.2, .5, 0, .9, 4, 'g', 1, False)
                    else:
                        for x in (-3.2, 0, 3.2):
                            b.glass(x, 15, 1.8, 7.5, .1, 2, 3, S2, 2, 'l', .6, .2, True, .35) if full else (b.use(('matte', '#2c3640')), b.q(x - .9, 15, x + .9, 22, .1))
                    for j, (y, wh) in enumerate(((27, 6), (36.5, 6), (46, 5.5))):
                        xs = (-4.6, -1.6, 1.6, 4.6) if road else (-3.4, 0, 3.4)
                        for x in xs:
                            if full: b.glass(x, y, 1.9 if road else 2.1, wh, .1, 2, 3, S2, 2, 'g', .6, .2, True, .32, .05)
                            else: b.use(('matte', '#2c3640')); b.fill_(x, y, 1.9, wh, .1, 1)
                    if full:
                        # an oriel on the river face, and the City's arms over the road
                        if not road:
                            b.use(S2); b.box(-2.2, 35.5, 0, 2.2, 43.5, 1.8, 'b', .9, 1.05)
                            b.poly([(-2.2, 35.5, 1.8), (2.2, 35.5, 1.8), (0, 32.5, .2)], (.6, .6, .4), (0, -.5, 1))
                            for sg in (-1, 1): b.poly([(sg * 2.2, 35.5, 1.8), (sg * 2.2, 35.5, 0), (0, 32.5, .2)], .5, (sg, -.5, 0))
                            for x in (-1, 1): b.use(('matte', '#2c3a48')); b.fill_(x, 37, 1.3, 5, 1.9, 2, 'l', 1.5, .5)
                            b.use(RF); b.poly([(-2.4, 43.5, 2), (2.4, 43.5, 2), (0, 46.5, 0)], (1, 1, 1.3), (0, .5, 1))
                            for sg in (-1, 1): b.poly([(sg * 2.4, 43.5, 2), (sg * 2.4, 43.5, 0), (0, 46.5, 0)], .8, (sg, .5, 0))
                        else:
                            b.use(WHITE); b.poly([(-1.3, 26.6, 1.0), (0, 25.2, 1.0), (1.3, 26.6, 1.0), (1.3, 28, 1.0), (-1.3, 28, 1.0)])
                            b.use(('paint', '#b01c20')); b.q(-.25, 25.6, .25, 28, 1.1); b.q(-1.3, 26.8, 1.3, 27.3, 1.1)
                    # machicolated parapet and gable
                    b.use(S2); b.ledge(-h - .3, h + .3, T - 1.2, 1.2, 1.0, drop=1.8)
                    if full:
                        for x in np.arange(-h + 1.5, h - 1, 2.2): b.use(S1); b.box(x - .3, T - 2.6, 0, x + .3, T - 1.2, .8, 'btd', .6, .9)
                    b.use(S1); b.box(-h, T, -.6, h, T + 1.6, .5, 'd')
                    for x in np.arange(-h + .8, h, 2.2): b.box(x - .6, T + 1.6, -.6, x + .6, T + 2.6, .5, 'd', 1.05)
                    g = h * .55
                    b.use(S2); b.poly([(-g, T, .7), (g, T, .7), (0, T + g * 1.5, .7)], (.95, .95, 1.1))
                    for sg in (-1, 1):
                        b.use(RF); b.poly([(sg * g, T, .7), (sg * g, T, -6), (0, T + g * 1.5, -6), (0, T + g * 1.5, .7)], 1, (sg, .7, 0))
                        b.use(S2); b.bar((sg * g, T), (0, T + g * 1.5), .6, .85, 1.15)
                    b.use(('matte', '#2c3640')); b.fill_(0, T + 1.2, g * .5, g * .8, .8, 2, 'g', 1.4, .5)
                    b.pin(0, T + g * 1.5 - .5, .5, .7, 3.5, S2, .3, GILT2)
                # corner turrets
                for a in (-1, 1):
                    for c in (-1, 1):
                        x, z = a * W_ / 2, c * D_ / 2; r = 2.7
                        b.use(S1); b.drum(x, z, [(r * 1.15, 10), (r * 1.15, 14), (r, 14.5), (r, 30), (r, 46), (r, 58)], 8, PI / 8, .8, 1.08)
                        b.use(S2)
                        for y in (25, 34.5, 44, 53): b.drum(x, z, [(r * 1.15, y), (r * 1.15, y + .7)], 8, PI / 8)
                        b.drum(x, z, [(r, 57), (r * 1.25, 58.5), (r * 1.25, 60), (r, 60)], 8, PI / 8, .7, 1.05)
                        for i in range(8):
                            t = i * PI / 4
                            with m.at(x, 0, z, ry=t), m.at(0, 0, r * .93):
                                b.use(('matte', '#2a3440'))
                                for y in (18, 29, 38.5, 48): b.fill_(0, y, .8, 3.2, .08, 1, 'l', 1.4, .5)
                            if i % 2 == 0: b.pin(x + r * 1.15 * math.sin(t), 60, z + r * 1.15 * math.cos(t), .7, 2.8, S2, 0, None, True)
                        b.use(RF); b.drum(x, z, [(r, 60), (r * .62, 64), (r * .3, 69), (0, 74)], 8, PI / 8, .8, 1.3)
                        b.use(GILT2); b.drum(x, z, [(.3, 73), (.5, 74), (.2, 74.6), (0, 77.5)], 4)
                # steep central roof with a lantern
                b.use(RF); hw, hd = W_ / 2 - .5, D_ / 2 - .5
                C = [(-hw, T, hd), (hw, T, hd), (hw, T, -hd), (-hw, T, -hd)]; U = [(-1.8, T + 13, 2.4), (1.8, T + 13, 2.4), (1.8, T + 13, -2.4), (-1.8, T + 13, -2.4)]
                for i in range(4): b.poly([C[i], C[(i + 1) % 4], U[(i + 1) % 4], U[i]], (.8, .8, 1.25, 1.25))
                b.use(S2); b.drum(0, 0, [(2.4, T + 12.5), (2.4, T + 13.5), (1.9, T + 13.5)], 8, PI / 8)
                b.use(('matte', '#2a3038')); b.drum(0, 0, [(1.8, T + 13.5), (1.8, T + 17)], 8, PI / 8, 1.4, .6)
                b.use(RF); b.drum(0, 0, [(2.3, T + 17), (1.2, T + 20), (0, T + 26)], 8, PI / 8, .9, 1.3)
                b.use(GILT2); b.drum(0, 0, [(.3, T + 25), (.5, T + 26), (.2, T + 26.5), (0, T + 30)], 4)
                b.use(GILT)
                for i in range(4): b.strut(C[i], U[i], .35)

            # suspension chains: deep curved girders with lattice
            for sz in (-7.5, 7.5):
                N_ = 16; P = []
                for i in range(N_ + 1):
                    t = i / N_; x = sx * (46 + t * 66); y = 13 + 27 * (1 - t) ** 2 + 4 * t ** 6; d = 1.6 + 2.2 * (1 - t) ** 2
                    P.append((x, y, d))
                for (x0, y0, d0), (x1, y1, d1) in zip(P, P[1:]):
                    b.use(BLUE); b.strut((x0, y0 + d0 / 2, sz), (x1, y1 + d1 / 2, sz), 1.4, .8); b.strut((x0, y0 - d0 / 2, sz), (x1, y1 - d1 / 2, sz), 1.4, .8)
                    b.use(WHITE)
                    b.bar((x0, y0 - d0 / 2), (x1, y1 + d1 / 2), .4, sz + .3); b.bar((x0, y0 + d0 / 2), (x1, y1 - d1 / 2), .4, sz + .3)
                    b.use(BLUE, .85)
                    if y1 - d1 / 2 > 12.5: b.strut((x1, y1 - d1 / 2, sz), (x1, 11, sz), .35)
            # abutment towers
            with m.at(sx * 116):
                for f, L in sides(m, 10, 20, (0, 1, 3)):
                    b.use(S1); b.wall(-L / 2, -3, L / 2, 24, 0, 5, .9, .3, .5, .5)
                    b.use(('matte', '#1a1c20')); b.fill_(0, 11 if f % 2 else 14, 8 if f % 2 else 3, 10 if f % 2 else 6, .1, 3, 'g', 1.5, .5)
                    b.use(S2); b.ledge(-L / 2, L / 2, 23, 1, .6)
                for a in (-1, 1):
                    for c in (-1, 1):
                        b.use(S1); b.drum(a * 5, c * 10, [(1.8, -3), (1.8, 27)], 8, 0, .7, 1.05); b.use(RF); b.drum(a * 5, c * 10, [(2, 27), (0, 34)], 8)
                b.use(RF); b.drum(0, 0, [(8, 24), (0, 32)], 4, PI / 4)

        # roadway and bascules
        b.use(('matte', '#3a3a3c')); b.poly([(-116, 10.6, 8), (116, 10.6, 8), (116, 10.6, -8), (-116, 10.6, -8)])
        b.use(BLUE, .5); b.poly([(-116, 8, -8), (116, 8, -8), (116, 8, 8), (-116, 8, 8)])
        b.use(BLUE, .8); b.poly([(116, 8, -8), (-116, 8, -8), (-116, 11, -8), (116, 11, -8)])
        with m.at(0, 0, 8):
            b.use(BLUE); b.q(-116, 8, 116, 11, 0, .7, 1.05); b.box(-116, 10.8, -.2, 116, 11.3, .4, 'b', 1.1)
            b.use(WHITE)
            for x in np.arange(-114, 114, 4):
                if abs(x) > 29 and abs(x) < 47: continue
                b.bar((x, 8.3), (x + 4, 10.6), .3, .1); b.bar((x, 10.6), (x + 4, 8.3), .3, .1)
            b.use(BLUE, 1.1); b.box(-116, 12.6, -.2, 116, 12.9, .1, 'b')
            for x in np.arange(-116, 116, 4): b.q(x - .15, 11.3, x + .15, 12.6, 0)
            # the curved brackets under the bascules
            b.use(BLUE, .8)
            for sx in (-1, 1): b.poly([(sx * 27, 8, 0), (sx * 27, 4, 0), (sx * 14, 8, 0)], .8, (0, 0, 1))
        # high-level walkways
        for sz in (-5, 5):
            b.use(BLUE, .9); b.box(-30, 41.5, sz - 1.8, 30, 42.5, sz + 1.8, 'lr'); b.box(-30, 47, sz - 1.8, 30, 48, sz + 1.8, 'lr', 1.1)
            b.use(RF); b.poly([(-30, 48, sz + 2), (30, 48, sz + 2), (30, 49.5, sz), (-30, 49.5, sz)], 1.1); b.poly([(30, 48, sz - 2), (-30, 48, sz - 2), (-30, 49.5, sz), (30, 49.5, sz)])
            b.use(('matte', '#26303a')); b.poly([(30, 42.5, sz - 1.6), (-30, 42.5, sz - 1.6), (-30, 47, sz - 1.6), (30, 47, sz - 1.6)])
            with m.at(0, 0, sz + 1.7):
                b.use(('matte', '#26303a')); b.q(-30, 42.5, 30, 47, -.6, 1.3, .6)
                for i in range(20):
                    x = -30 + i * 3
                    b.use(BLUE); b.box(x - .25, 42.5, -.3, x + .25, 47, .1, 'btd')
                    b.use(WHITE); b.bar((x, 42.5), (x + 3, 47), .35, 0); b.bar((x, 47), (x + 3, 42.5), .35, .02)
                b.use(BLUE, .85)
                for sx in (-1, 1):
                    for i in range(6):
                        t0, t1 = i / 6, (i + 1) / 6
                        Y = lambda t: 41.5 - 9 * (1 - t) ** 2
                        b.bar((sx * (30 - t0 * 16), Y(t0)), (sx * (30 - t1 * 16), Y(t1)), .9, 0)
                        if i < 5: b.bar((sx * (30 - t1 * 16), Y(t1)), (sx * (30 - t1 * 16), 41.5), .4, 0)
                b.use(GILT2); b.ring(0, 44.75, .2, 0, 1.4, 12); b.use(('paint', '#b01c20')); b.ring(0, 44.75, .3, 0, .8, 10)
    b.flush()


# ------------------------------------------------------------ the rest of the bank
def riverfront(m, L, H=18, D=16, seed=0, mat=PORTLAND, kind=0, full=True):
    """A public building or warehouse on the far bank, along +X facing +Z."""
    b = Mason(m, seed); r = b.r; trim = PORTLAND2 if mat[0] != 'brick' else ('stone', '#b8ae9a')
    with fine(m, 0):
        b.use(mat); b.wall(0, -1, L, H, 0, 3 if full else 8, .95, .4, .4, .4)
        b.use(mat, .8); b.box(0, -1, -D, L, H, 0, 'fd')
        n = max(2, round(L / 4)); bw = L / n; fl = max(2, int(H / 4.5)); fh = (H - 1.5) / fl
        b.use(mat, .8); b.box(0, -1, 0, L, fh, .3, 'bd', .75, 1)
        for f in range(fl):
            y = f * fh
            if f in (1, fl - 1) or kind == 1: b.use(trim); b.ledge(0, L, y - .2, .45, .5)
            for i in range(n):
                x = (i + .5) * bw; ww = bw * (.6 if kind == 1 else .45); wh = fh * .62; z = .38 if f == 0 else .08
                g = r.choice(('#24303c', '#2c3a4a', '#1e262e', '#3a4856'))
                b.use(('matte', g) if r.random() > .06 else ('matte', '#a88450'))
                if (f == 0 or kind == 1) and full: b.fill_(x, y + fh * .2, ww, wh, z, 2, 'r', 1.5, .45)
                else: b.q(x - ww / 2, y + fh * .2, x + ww / 2, y + fh * .2 + wh, z, 1.5, .45)
                if full:
                    b.use(('paint', '#d8d4c8')); b.q(x - .08, y + fh * .2, x + .08, y + fh * .2 + wh * .95, z + .1); b.q(x - ww / 2, y + fh * .5, x + ww / 2, y + fh * .5 + .14, z + .1)
                    b.use(trim); b.box(x - ww / 2 - .2, y + fh * .2 - .3, z - .08, x + ww / 2 + .2, y + fh * .2, z + .35, 'b', 1.05)
                    if f == 1 and kind == 0: b.poly([(x - ww / 2 - .4, y + fh * .86, .4), (x + ww / 2 + .4, y + fh * .86, .4), (x, y + fh * .86 + .9, .4)], 1.1)
        if full:
            for i in range(0, n + 1, 3 if kind == 0 else 2): b.use(trim); b.box(i * bw - .4, fh, 0, i * bw + .4, H - 1, .5, 'btd', .9, 1.05)
        b.use(trim); b.ledge(-.4, L + .4, H - 1.1, 1.1, 1.0, drop=1.5); b.use(mat); b.box(0, H, -.5, L, H + 1.2, .1, 'd')
        if kind == 0:
            b.use(IRON); b.poly([(.5, H, -.6), (L - .5, H, -.6), (L - 2.5, H + 4.5, -3), (2.5, H + 4.5, -3)], (.8, .8, 1.2, 1.2))
            b.poly([(.5, H, -D), (.5, H, -.6), (2.5, H + 4.5, -3), (2.5, H + 4.5, -D + 2)], .8); b.poly([(L - .5, H, -.6), (L - .5, H, -D), (L - 2.5, H + 4.5, -D + 2), (L - 2.5, H + 4.5, -3)], .9)
            b.poly([(2.5, H + 4.5, -3), (L - 2.5, H + 4.5, -3), (L - 2.5, H + 4.5, -D + 2), (2.5, H + 4.5, -D + 2)])
            for i in range(1, n - 1, 2):
                x = (i + .5) * bw; b.use(trim); b.box(x - .9, H + 1.2, -3, x + .9, H + 3.6, -1.2, 'bd'); b.use(('matte', '#26303a')); b.q(x - .55, H + 1.6, x + .55, H + 3.2, -1.1)
            if L > 30:
                c = L / 2; b.use(mat, .62); b.box(c - 8, 0, 0, c + 8, H + 1, 1.2, 'bd', .8, 1); b.use(trim)
                b.poly([(c - 8.5, H + 1, 2.4), (c + 8.5, H + 1, 2.4), (c, H + 5, 2.4)], 1.05); b.box(c - 8.5, H - 1, 0, c + 8.5, H + 1, 2.6, 'b', .9, 1.05)
                b.use(mat, .6); b.poly([(c - 6, H + 1.5, 2.5), (c + 6, H + 1.5, 2.5), (c, H + 4.2, 2.5)])
                for i in range(3): b.use(('matte', '#1e262e')); b.fill_(c - 4 + i * 4, .3, 2.2, fh - 1.2, 1.3, 2, 'r', 1.4, .5)
                for i in range(6):
                    x = c - 6.5 + i * 2.6; b.use(trim); b.drum(x, 1.8, [(.55, fh), (.45, H - 1)], 6, 0, .85, 1.05)
                    if i < 5:
                        for f in range(1, fl): b.use(('matte', '#2c3a48')); b.q(x + .7, f * fh + fh * .2, x + 1.9, f * fh + fh * .8, 1.3, 1.4, .45)
                b.use(mat, .8); b.box(c - 8, fh - .5, 0, c + 8, fh, 2.6, 'b')
                if r.random() < .7:
                    b.use(mat); b.drum(c, -8, [(5, H), (5, H + 8)], 12); b.use(('paint', '#5a6e66')); b.drum(c, -8, [(5.4, H + 8), (4.8, H + 11), (3, H + 13.5), (.8, H + 14.5), (.6, H + 17), (0, H + 18)], 12, 0, .8, 1.2)
        else:
            for i in range(0, n, 3):
                x0 = i * bw; x1 = min(L, x0 + 3 * bw); c = (x0 + x1) / 2; g = (x1 - x0) * .35
                b.use(mat); b.poly([(x0, H, .15), (x1, H, .15), (c, H + g, .15)], (.95, .95, 1.05))
                b.use(IRON)
                for e, sg in ((x0, -1), (x1, 1)): b.poly([(e, H, .3), (e, H, -D), (c, H + g, -D), (c, H + g, .3)], (.85, .85, 1.2, 1.2), (sg, 1, 0))
                b.use(('matte', '#26303a')); b.ring(c, H + g * .38, .25, 0, g * .22, 10)
    b.flush()


def riverwall(m, x0, x1, z, y0=-4, y1=.8, seed=0):
    """The far embankment: granite courses, a green tide line and a parapet."""
    b = Mason(m, seed)
    with fine(m, 0), m.at(0, 0, z):
        b.use(('stone', '#4a5040')); b.wall(x0, y0, x1, y0 + 1.8, .1, 6, 1, 0, .3, .3)
        b.use(('stone', '#8e887c')); b.wall(x0, y0 + 1.8, x1, y1, .1, 4, 1, .1, .4, .6)
        b.use(('stone', '#b0a898')); b.box(x0, y1, -.6, x1, y1 + .4, .4, 'b', 1.05)
        for x in np.arange(x0, x1, 16):
            b.use(('stone', '#a09888')); b.box(x - .7, y0, 0, x + .7, y1 + 1.2, .6, 'bd', .6, 1.05)
            b.use(('paint', '#1c2420')); b.strut((x, y1 + 1.2, 0), (x, y1 + 5, 0), .25); b.use(('matte', '#f0e4c0')); b.drum(x, 0, [(.3, y1 + 5), (.5, y1 + 5.8), (0, y1 + 6.3)], 5)
    b.flush(sun=None)


def launch_(m, L=26, W_=6.5, c='#ece8de', band='#1c3a6a'):
    """A river cruiser along X."""
    b = Mason(m, 5)
    with fine(m, 0):
        O = [(-L / 2, -W_ / 2), (L * .25, -W_ / 2), (L / 2, 0), (L * .25, W_ / 2), (-L / 2, W_ / 2)]
        for i in range(5):
            (x0, z0), (x1, z1) = O[i], O[(i + 1) % 5]; o = ((x0 + x1) / 2, 0, (z0 + z1) / 2)
            for ya, yb, cc in ((-.5, .5, '#5a2018'), (.5, 1.3, c), (1.3, 1.7, band)):
                b.use(('paint', cc)); b.poly([(x0, ya, z0), (x1, ya, z1), (x1, yb, z1), (x0, yb, z0)], 1, o)
        b.use(('paint', '#8a7a68')); b.poly([(x, 1.7, z) for x, z in O], 1, (0, 1, 0))
        y = 1.7
        for a, e, w in ((-L * .42, L * .25, W_ * .42), (-L * .3, L * .1, W_ * .34)):
            b.use(('paint', c)); b.box(a, y, -w, e, y + .8, w, 'dt')
            b.use(('matte', '#2a3644')); b.box(a + .1, y + .8, -w + .1, e - .1, y + 2, w - .1, 'dt', 1.5, .6)
            b.use(('paint', c))
            for x in np.arange(a, e, 2): b.box(x, y + .8, -w, x + .25, y + 2, w, 'dt')
            b.box(a - .4, y + 2, -w - .3, e + .4, y + 2.3, w + .3, '', 1.05); y += 2.3
        b.use(('paint', band)); b.drum(-L * .15, 0, [(.7, y), (.7, y + 2), (0, y + 2)], 8)
    b.flush(0, None)
