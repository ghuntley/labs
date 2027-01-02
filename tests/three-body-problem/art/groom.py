"""Hair, wigs and beards built over the real shape of a head: a close under-layer that hides the scalp,
then overlapping locks of drawn strands, lit as one volume."""
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
from figure import *
import faces


def dim(col, k): return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in np.clip(hexc(col) * k, 0, 1))


def mid(f): return (f.J['eyeL'] + f.J['eyeR']) / 2


def hscale(f):
    """Size of this head against an adult man's."""
    return abs(f.J['eyeL'][0] - f.J['eyeR'][0]) / .064


class Scalp:
    """Distance from the middle of the head to its surface, by bearing and elevation."""
    def __init__(self, f, limit=None):
        self.k = k = hscale(f); o = mid(f)
        self.c = o + np.array([0, .02, -.085]) * k
        h = f.head; T = faces.rb_outer(h.UV, h.T)
        # sample the surface densely
        A, B, C = (h.V[T[:, i]] for i in range(3))
        P = np.concatenate([A] + [A * (1 - u - v) + B * u + C * v for u, v in ((.33, .33), (.6, .2), (.2, .6), (.2, .2), (.5, 0), (0, .5))])
        Q = P - self.c; r = np.linalg.norm(Q, axis=1)
        az = np.arctan2(Q[:, 0], Q[:, 2]); el = np.arcsin(np.clip(Q[:, 1] / r, -1, 1))
        self.na, self.ne = 48, 24
        R = np.zeros((self.ne, self.na))
        ia = ((az + np.pi) / (2 * np.pi) * self.na).astype(int) % self.na; ie = np.clip(((el + np.pi / 2) / np.pi * self.ne).astype(int), 0, self.ne - 1)
        np.maximum.at(R, (ie, ia), r)
        idx = ndimage.distance_transform_edt(R == 0, return_distances=False, return_indices=True); R = R[tuple(idx)]
        if limit: R = np.minimum(R, limit * k)
        self.R = ndimage.gaussian_filter(R, (1, 1.2), mode=('nearest', 'wrap'))

    def dir(self, az, el):
        az, el = np.broadcast_arrays(az, el)
        return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)

    def r(self, az, el):
        az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float))
        x = (az + np.pi) / (2 * np.pi) * self.na - .5; y = (el + np.pi / 2) / np.pi * self.ne - .5
        return ndimage.map_coordinates(self.R, [np.clip(y, 0, self.ne - 1).ravel(), x.ravel() % self.na], order=1, mode='grid-wrap').reshape(az.shape)

    def at(self, az, el, grow=0.):
        return self.c + self.dir(az, el) * (self.r(az, el) + grow)[..., None]


def lock_tex(col, seed=4, S=256, wave=0., var=.12, taper=.5, dense=1., curl=0.):
    """Four locks of individually drawn strands, roots at the top."""
    rng = np.random.default_rng(seed); base = hexc(col); U = 2; N = S * U; w = N // 4
    tex = np.zeros((N, N, 4), np.float32)
    for q in range(4):
        a = np.zeros((N, w), np.float32); c = np.zeros((N, w), np.float32)
        n = int(70 * dense); ph = rng.uniform(0, 6)
        for i in range(n):
            x0 = rng.normal(0, .42); x0 = np.clip(x0, -.95, .95)
            L = np.clip(rng.normal(.88, .1) - .35 * abs(x0) ** 1.5, .4, .99)
            t = np.linspace(0, L, 24)
            x = x0 * (1 - taper * t ** 1.5) + wave * np.sin(t * 16 + ph + x0) * (.3 + t) + rng.normal(0, .03) * t
            pts = np.stack([(x * .46 + .5) * w, t * N], 1).astype(np.int32)
            th = max(1, int(w / 40 * rng.uniform(.8, 1.6)))
            v = float(np.clip(1 + rng.normal(0, var) + .08 * (i / n), .6, 1.4))
            cv2.polylines(a, [pts], False, 1.0, th, cv2.LINE_AA); cv2.polylines(c, [pts], False, v, th, cv2.LINE_AA)
        yy = np.linspace(0, 1, N)[:, None]; xx = np.linspace(-1, 1, w)[None]
        # a solid heart so the lock holds together at a distance
        core = (np.abs(xx - wave * .9 * np.sin(yy * 16 + ph) * (.3 + yy)) < .5 * (1 - taper * yy ** 1.5) * (1 - ss(.3, .65, yy))).astype(np.float32)
        c = np.where(a > .3, c, .8); a = np.maximum(a, core)
        shade = (.8 + .2 * ss(0, .25, yy)) * (1 + .1 * np.exp(-((yy - .35) / .14) ** 2)) * (1 - .22 * np.abs(xx) ** 2)
        if curl: shade = shade * (1 - curl * .22 * ss(.25, .5, yy) * (.5 + .5 * np.sin(yy * 48 + ph + xx * 2.5)))
        tex[:, q * w:(q + 1) * w, :3] = np.clip(base * (c * shade)[..., None], 0, 1); tex[:, q * w:(q + 1) * w, 3] = a
    tex = cv2.resize(tex, (S, S), interpolation=cv2.INTER_AREA)
    tex[..., 3] = np.clip(tex[..., 3] * 1.3, 0, 1)
    return tex


def mass_tex(col, seed=5, S=128, var=.14):
    rng = np.random.default_rng(seed)
    n = cv2.GaussianBlur(rng.standard_normal((S, S)).astype(np.float32), (0, 0), sigmaX=.8, sigmaY=10); n /= n.std()
    m = cv2.GaussianBlur(rng.standard_normal((S, S)).astype(np.float32), (0, 0), sigmaX=4, sigmaY=16); m /= m.std()
    return np.clip(hexc(col) * (1 + var * n + var * .7 * m)[..., None], 0, 1).astype(np.float32)


class Locks:
    """Collects locks into one piece of geometry."""
    def __init__(self): self.V, self.T, self.UV, self.N, self.n = [], [], [], [], 0

    def add(self, path, out, width, q=0, bulge=.25, side=None):
        path = np.asarray(path, float); out = norm(np.asarray(out, float)); m = len(path)
        width = np.broadcast_to(width, (m,))
        tang = norm(np.gradient(path, axis=0))
        sd = norm(np.cross(tang, out)) if side is None else np.broadcast_to(side, path.shape)
        G = np.stack([path - sd * width[:, None] - out * width[:, None] * bulge, path + out * width[:, None] * bulge, path + sd * width[:, None] - out * width[:, None] * bulge], 1)
        V, T, UV = grid(G)
        N = norm(np.stack([out - sd * .45, out, out + sd * .45], 1).reshape(-1, 3))
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if (fn * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
        self.V.append(V); self.T.append(T + self.n); self.N.append(N); self.n += len(V)
        self.UV.append(np.stack([(q % 4 + .04 + UV[:, 0] * .92) / 4, .01 + UV[:, 1] * .98], 1))

    def done(self, f, col, tex, W=None, rough=.62):
        V, T, UV, N = map(np.concatenate, (self.V, self.T, self.UV, self.N))
        W = W(V) if callable(W) else W
        f.gear.add(V, T, UV, col, 'head', rough, tex, W, N, True)['kind'] = 'hair'
        f.gear.add(V - N * .0015, T[:, ::-1], UV, col, 'head', rough, tex, W, N, True)['kind'] = 'hair'


def hang(f, top, bottom, most=.6, bone='upper'):
    def W(V):
        w = ss(top, bottom, V[:, 1]) * most; M = np.zeros((len(V), NB)); M[:, BI['head']] = 1 - w; M[:, BI[bone]] = w; return M
    return W


def smooth_path(p, n=3):
    p = np.array(p, float)
    for _ in range(n): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return p


def crop(f):
    """Press a ponytail or bun flat against the back of the head."""
    import skin
    o = mid(f); k = hscale(f)
    # a tail modelled on its own is cut off
    kinds = skin.pieces(f)
    if f.h.name == 'Male_Adult_09':
        f.head.T = f.head.T[kinds != skin.HAIR]; f._pieces = kinds[kinds != skin.HAIR]
    ys = np.array([-.3, -.16, -.12, -.09, -.06, -.03, 0, .04, .08, .13]); zs = np.array([-.15, -.15, -.155, -.165, -.178, -.188, -.192, -.188, -.172, -.13])
    for part in (f.head, f.hair):
        if part is None: continue
        Q = (part.V - o) / k
        lim = np.interp(Q[:, 1], ys, zs) + (np.abs(Q[:, 0]) / .08) ** 2 * .05
        over = np.maximum(0, lim - Q[:, 2]) * ss(-.3, -.27, Q[:, 1]) * ss(.02, -.02, Q[:, 1])
        Q[:, 2] += over * .93
        part.V = o + Q * k
    if f.hair is not None:
        Q = (f.hair.V0 - o) / k; f.hair.T = f.hair.T[~((Q[f.hair.T][:, :, 2] < -.15) & (Q[f.hair.T][:, :, 1] < -.04)).any(1)]
        if not len(f.hair.T): f.hair = None


def scalp_mask(f):
    """Where hair lies on a head, whatever its colour."""
    if hasattr(f, '_sm'): return f._sm
    P, N, R = f.head.g(); c = f.head.tex[..., :3]; S = c.shape[0]; k = hscale(f)
    Q = (P - mid(f)) / k; vv, uu = np.mgrid[0:S, 0:S] / S
    ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = f.skin0 / f.skin0.sum(); L, L0 = lum(c), lum(f.skin0)
    line = .088 - ss(-.025, -.075, Q[..., 2]) * .09 - ss(-.11, -.15, Q[..., 2]) * .1
    geo = ss(line - .012, line + .012, Q[..., 1])
    odd = np.maximum(ss(.06, .12, np.abs(ch - rc).sum(-1)), ss(L0 * .75, L0 * .55, L))
    near = ss(line - .04, line - .015, Q[..., 1])
    ear = (np.abs(Q[..., 0]) > .068) & (np.abs(Q[..., 1] + .02) < .03) & (np.abs(Q[..., 2] + .09) < .02)
    isl = faces.main_island(f)
    m = np.where(isl, np.maximum(geo, odd * near) * ~ear, 1.) * ~faces.inner(uu, vv) * (R >= 0)
    f._sm = cv2.GaussianBlur(m.astype(np.float32), (0, 0), S / 400)
    return f._sm


def dye_scalp(f, col, amt=1.):
    """Colour whatever hair the head itself wears, light or dark."""
    c = f.head.tex[..., :3]; L = lum(c); m = scalp_mask(f) * amt
    sel = m > .5
    if sel.any():
        med = np.median(L[sel]) + .03; rel = np.clip((L + .03) / med, .6, 1.5) ** .6
        f.head.tex[..., :3] = np.clip(c * (1 - m[..., None]) + hexc(col) * rel[..., None] * m[..., None], 0, 1)
        f.head.rough = np.where(sel, .6, f.head.rough).astype(np.float32)
    if f.hair is not None:
        t = f.hair.tex; Lh = lum(t[..., :3]); med = np.median(Lh[t[..., 3] > .5]) + .03 if (t[..., 3] > .5).any() else .5
        t[..., :3] = np.clip(t[..., :3] * (1 - amt) + hexc(col) * (np.clip((Lh + .03) / med, .6, 1.5) ** .6)[..., None] * amt, 0, 1)


def shell(f, sc, col, thick, low, tex=None, na=40, ne=12):
    """An opaque layer of hair over the scalp. thick(az, el) and low(az) shape it."""
    az = np.linspace(-np.pi, np.pi, na, endpoint=False)
    G = []
    for t in np.linspace(0, 1, ne):
        el = 1.55 + (low(az) - 1.55) * t
        g = thick(az, el) * (1 - ss(.6, 1, t)) - .004 * ss(.85, 1, t)
        G.append(sc.at(az, el, g))
    V, T, UV = grid(np.array(G), True); T = outward(V, T, sc.c)
    it = f.gear.add(V, T, UV, col, 'head', .65, tex if tex is not None else mass_tex(col)); it['big'] = True; it['kind'] = 'hair'


def hairline(az, front=.42, side=-.05, back=-.75):
    a = np.abs(az)
    return front + (side - front) * ss(.5, 1.25, a) + (back - side) * ss(1.7, 2.5, a)


def fringe(L, sc, low, rng, n=40, g=.006, span=1.3, ln=.3, w=.012):
    """Short locks lying over the front hairline, so that it has no hard edge."""
    for i in range(n):
        az = rng.uniform(-span, span); s = np.sign(az) or 1
        e1 = low(az) - rng.uniform(.0, .1); e0 = e1 + ln * rng.uniform(.8, 1.3)
        ts = np.linspace(0, 1, 5)
        path = np.array([sc.at(az + s * .25 * t, e0 + (e1 - e0) * t, .001 + g * np.sin(t * 2.5) * (1 - .5 * t)) for t in ts])
        L.add(path, norm(path - sc.c), w * sc.k, i)


def periwig(f, col='#b0aca4', length=.2, seed=3):
    """An eighteenth-century full-bottomed wig: parted high on the crown, falling in rolls to the shoulders."""
    rng = np.random.default_rng(seed); f.hair = None; crop(f); dye_scalp(f, col)
    sc = Scalp(f, .125); k = sc.k
    low = lambda az: hairline(az, .5, -.35, -.8)
    thick = lambda az, el: (.012 + .022 * ss(.3, 1.0, el) * (.5 + .5 * np.abs(np.sin(az))) + .012 * ss(.8, 1.6, np.abs(az))) * k
    shell(f, sc, col, thick, low)
    tex = lock_tex(col, seed, 256, wave=.3, var=.13, taper=.3, curl=1.)
    L = Locks(); sh = f.J['neck'][1]; n = 0
    for layer in range(3):
        cnt = 24
        for i in range(cnt):
            u = (i + rng.uniform(.2, .8)) / cnt * 2 - 1
            az = np.pi + u * 2.2; a = abs(u)
            d = np.array([np.sin(az), 0, np.cos(az)]); sd = np.array([np.cos(az), 0, -np.sin(az)])
            g = (.004 + .007 * layer) * k
            path = [sc.at(az, e, thick(az, e) + g * min(1, (1.4 - e) * 3 + .2)) for e in np.linspace(1.35 - .1 * layer, -.15, 7)]
            p0 = path[-1]; ph = rng.uniform(0, 6)
            ln = length * k * (1 - .2 * a ** 2) * rng.uniform(.92, 1.05)
            for t in np.linspace(.07, 1, 14):
                roll = .009 * k * np.sin(t * 26 + ph); sway = .006 * k * np.cos(t * 26 + ph)
                out = (.01 + .022 * np.sin(min(1, t * 1.3) * np.pi * .8)) * k * (.5 + a)
                q = p0 + d * (out + roll) + sd * sway + [0, -ln * t, 0]
                if a > .6: q = q + [0, 0, .035 * k * t * (a - .6) / .4]  # the front locks fall before the shoulders
                path.append(q)
            path = smooth_path(path, 1)
            outs = norm((path - sc.c) * [1, .6, 1] + [0, .01, 0])
            ts = np.linspace(0, 1, len(path))
            L.add(path, outs, (.022 + .008 * rng.random()) * k * (.5 + .5 * np.minimum(1, ts * 4)) * (1 - .25 * ts ** 3), n, .4); n += 1
    # the two raised rolls either side of the parting
    for s in (-1, 1):
        for i in range(12):
            az = s * (.15 + i * .1)
            path = [sc.at(az + s * .7 * t, 1.4 - t * (1.4 - low(az + s * .7) + .05), thick(az, 1.4 - t) + (.008 + .014 * np.sin(t * np.pi)) * k) for t in np.linspace(0, 1, 8)]
            path = smooth_path(path, 2); L.add(path, norm(path - sc.c), .022 * k, n, .4); n += 1
    fringe(L, sc, low, rng, 30, .01)
    L.done(f, col, tex, hang(f, sc.c[1] - .08 * k, sh - .08, .5))


def mane(f, col='#b8b6b2', seed=11, vol=.03):
    """An unruly cloud of hair standing out from the sides and back."""
    rng = np.random.default_rng(seed); f.hair = None; dye_scalp(f, col)
    sc = Scalp(f, .125); k = sc.k
    low = lambda az: hairline(az, .68, -.2, -.85)
    thick = lambda az, el: (vol * (.4 + .6 * ss(.5, 1.5, np.abs(az))) * ss(1.7, .9, el) * ss(-.9, -.2, el) + .006) * k
    shell(f, sc, col, lambda az, el: thick(az, el) * .7, lambda az: low(az) + .08)
    tex = lock_tex(col, seed, 256, wave=.25, var=.12, taper=.65, dense=.8)
    L = Locks()
    for i in range(170):
        az = rng.uniform(-np.pi, np.pi); a = abs(az)
        e0 = rng.uniform(low(az) + .25, 1.5)
        sweep = rng.normal(0, .4) + np.sign(az) * .35
        ln = rng.uniform(.35, .7); lift = rng.uniform(.7, 1.5)
        path = []
        for t in np.linspace(0, 1, 7):
            e = max(e0 - ln * t, low(az) - .12); z = az + sweep * t
            g = thick(z, e) * (.3 + lift * np.sin(t * 2.0)) + .003
            path.append(sc.at(z, e, g) + rng.normal(0, .002, 3) * t)
        path = smooth_path(path, 2)
        ts = np.linspace(0, 1, 7)
        L.add(path, norm(path - sc.c), rng.uniform(.012, .02) * k * (.6 + .4 * np.sin(ts * 2.6 + .3)), i, .35)
    fringe(L, sc, low, rng, 30, .008, 1.2, .3, .01)
    L.done(f, col, tex)


def fall(f, col='#c8c4bc', length=.22, seed=4, span=2.0, vol=.012):
    """Long loose hair falling from the sides and back of the head."""
    rng = np.random.default_rng(seed); sc = Scalp(f, .125); k = sc.k
    tex = lock_tex(col, seed, 256, wave=.15, var=.12, taper=.45)
    L = Locks(); B = f.body.V; sh = f.J['neck'][1]
    for i in range(54):
        layer = i % 3; u = (i // 3 + rng.random()) / 18 * 2 - 1; az = np.pi + u * span; a = abs(u)
        d = np.array([np.sin(az), 0, np.cos(az)])
        g = (vol * .5 + .006 * layer) * k
        path = [sc.at(az, e, g * min(1, (1.2 - e) * 3)) for e in np.linspace(1.1, -.2, 6)]
        p0 = path[-1]; ph = rng.uniform(0, 6); ln = length * k * rng.uniform(.85, 1.1) * (1 - .25 * a ** 2)
        for t in np.linspace(.1, 1, 10):
            q = p0 + d * .012 * k * min(1, t * 3) + [.006 * np.sin(t * 8 + ph) * t, -ln * t, -.03 * k * t * a]
            if q[1] < sh + .08:
                s = B[(np.abs(B[:, 1] - q[1]) < .04) & (np.abs(B[:, 0] - q[0]) < .04)]
                if len(s): q[2] = min(q[2], s[:, 2].min() - .01 - g)
            path.append(q)
        path = smooth_path(path, 3); ts = np.linspace(0, 1, len(path))
        L.add(path, norm((path - sc.c) * [1, .5, 1]), (.018 + .008 * rng.random()) * k * (.5 + .5 * np.minimum(1, ts * 4)), i)
    L.done(f, col, tex, hang(f, sc.c[1] - .06, sh - .06, .8))


class Jaw:
    """The surface of the lower face, by bearing around the head's axis and height below the eyes."""
    def __init__(self, f):
        self.o = mid(f); self.k = k = hscale(f); self.ax = .08 * k
        h = f.head; T = faces.rb_outer(h.UV, h.T)
        A, B, C = (h.V[T[:, i]] for i in range(3))
        P = np.concatenate([A] + [A * (1 - u - v) + B * u + C * v for u, v in ((.33, .33), (.6, .2), (.2, .6), (.2, .2), (.5, .5), (.5, 0), (0, .5))]) - self.o
        az = np.arctan2(P[:, 0], P[:, 2] + self.ax); r = np.hypot(P[:, 0], P[:, 2] + self.ax)
        self.na, self.ny = 64, 60
        R = np.zeros((self.ny, self.na))
        ia = np.clip(((az / 1.8) * .5 + .5) * self.na, 0, self.na - 1).astype(int); iy = np.clip(((.02 - P[:, 1] / k) / .2) * self.ny, 0, self.ny - 1).astype(int)
        m = (np.abs(az) < 1.8) & (P[:, 1] < .02 * k) & (P[:, 1] > -.18 * k)
        np.maximum.at(R, (iy[m], ia[m]), r[m])
        idx = ndimage.distance_transform_edt(R == 0, return_distances=False, return_indices=True)
        self.R = ndimage.gaussian_filter(R[tuple(idx)], .8)

    def at(self, az, y, g=0.):
        az, y = np.broadcast_arrays(np.asarray(az, float), np.asarray(y, float))
        x = ((az / 1.8) * .5 + .5) * self.na - .5; v = ((.02 - y) / .2) * self.ny - .5
        r = ndimage.map_coordinates(self.R, [np.clip(v, 0, self.ny - 1).ravel(), np.clip(x, 0, self.na - 1).ravel()], order=1).reshape(az.shape) + g
        return self.o + np.stack([np.sin(az) * r, y * self.k, np.cos(az) * r - self.ax], -1)

    def out(self, az): return np.array([np.sin(az), 0, np.cos(az)])


def stache(f, col='#2a2420', width=.3, thick=.012, droop=.01, full=.005, seed=8, tex=None, n=40, thin=1.):
    """A moustache with body, lying along the upper lip. `width` is in radians around the face."""
    rng = np.random.default_rng(seed); J = Jaw(f); k = J.k
    lip = (f.J['lip'][1] + getattr(f, 'lipdy', 0) - J.o[1]) / k
    f.mustache(dim(col, .75), 0, thick=thick * .6, width=width * .085 * k / f.k, amt=.6)
    tex = lock_tex(col, seed, 256, wave=.05, var=.12, taper=.6) if tex is None else tex
    L = Locks()
    for i in range(n):
        u = rng.uniform(-1, 1); s = 1 if u >= 0 else -1; a = abs(u)
        az0 = u * width * .85; y0 = lip + .006 + thick * (.75 - .35 * a)
        ln = thick * (1.0 - .2 * a) + droop * ss(.6, 1, a) * rng.uniform(.6, 1.1) + rng.uniform(-.002, .003)
        path = []; r0 = 0
        for t in np.linspace(0, 1, 6):
            az = az0 + s * (.05 + .1 * a) * t; y = y0 - ln * t
            p = J.at(az, max(y, lip - .03), .0015 + full * k * np.sin(min(1, t * 1.1) * 2.6) * (1 - .4 * a) + .0012 * (i % 3))
            if y < lip - .03: p = p + [0, (y - lip + .03) * k, .004 * k]
            path.append(p)
        path = smooth_path(path, 2)
        L.add(path, norm(np.tile(J.out(az0) + [0, .4, 0], (6, 1))), (.0045 + .002 * rng.random()) * k * (.8 + thick * 25) * thin, i)
    L.done(f, col, tex, rough=.75)


def whiskers(f, col='#9a968e', length=.16, n=80, seed=6, spread=1.15, chin_only=False, stache_=True, droop=.02, full=.012):
    """A beard grown from the jaw in many fine locks."""
    rng = np.random.default_rng(seed); J = Jaw(f); k = J.k
    lip = (f.J['lip'][1] + getattr(f, 'lipdy', 0) - J.o[1]) / k
    # neither pitch black nor chalk white
    col = '#' + ''.join(f'{int(round(v * 255)):02x}' for v in np.clip(hexc(col) * .85 + .06, 0, 1))
    tex = lock_tex(col, seed, 256, wave=.08, var=.14, taper=.6)
    if stache_: stache(f, col, .32 if not chin_only else .27, .01 if not chin_only else .006, min(droop, .022), .0035 if not chin_only else .002, tex=tex, n=44 if not chin_only else 34, thin=.7 if chin_only else .9)
    if not chin_only: f.beard(dim(col, .85), .6)
    else: f.beard(dim(col, .9), .4, .018)
    if chin_only: spread = .26
    L = Locks()
    for i in range(n):
        u = rng.uniform(-1, 1); a = abs(u); layer = i % 3; az = u * spread
        top = lip - .022 + ss(.25, 1.1, abs(az)) * .045
        bot = lip - .052 + ss(.2, 1.2, abs(az)) * .035
        y0 = top + (bot - top) * rng.uniform(0, .8) if not chin_only else lip - rng.uniform(.024, .04)
        out = J.out(az)
        # down the skin to the jawline, then free
        path = [J.at(az, y0 + (bot - y0) * t, -.001 + full * k * (.3 + .5 * t + .25 * layer) * (t > 0) * (1 - .5 * a)) for t in (0, .5, 1)]
        p0 = path[-1]
        ln = length * k * (1 - .6 * a ** 1.3) * rng.uniform(.82, 1.08)
        ph = rng.uniform(0, 6); rel = p0 - J.o
        for t in np.linspace(.12, 1, 8):
            fw = .5 if chin_only else 1
            q = p0 + out * (.008 * fw * k * min(1, t * 3)) + [-rel[0] * .65 * t ** 1.1 + .003 * np.sin(t * 7 + ph) * t, -ln * t, (.01 + .02 * t) * fw * k * min(1, t * 3) + max(0, -.01 - rel[2]) * .5 * t]
            path.append(q)
        path = smooth_path(path, 2); ts = np.linspace(0, 1, len(path))
        L.add(path, norm(np.tile(out + [0, 0, .5], (len(path), 1))), ((.009 + .006 * rng.random()) if not chin_only else (.0045 + .003 * rng.random())) * k * (.5 + .5 * np.minimum(1, ts * 4)), i)
    y0 = J.o[1] + (lip - .05) * k
    def W(V):
        w = ss(y0 - .03, y0 - .22, V[:, 1]) * .6; M = np.zeros((len(V), NB)); M[:, BI['jaw']] = (1 - w) * .8; M[:, BI['head']] = (1 - w) * .2; M[:, BI['upper']] = w; return M
    L.done(f, col, tex, W, .75)


def any_hair(f):
    """Soft mask of hair of any colour on the head texture, told from the skin by tone and place."""
    import skin
    P, N, R = f.head.g(); c = f.head.tex[..., :3]; S = c.shape[0]; k = hscale(f)
    Q = (P - mid(f)) / k; ax, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]
    cls = skin.raster(f.head, skin.pieces(f))
    ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = f.skin0 / f.skin0.sum(); L, L0 = lum(c), lum(f.skin0)
    odd = np.maximum(ss(.05, .1, np.abs(ch - rc).sum(-1)), ss(.8, .6, L / L0))
    # well inside the scalp everything is hair; well inside the face nothing is
    line = .085 - ss(-.02, -.07, z) * .1 - ss(-.1, -.14, z) * .1
    core = ss(line, line + .02, y)
    feat = ss(.058, .05, ax) * ss(.045, .035, y) * ss(-.06, -.045, z)
    neck = ss(-.1, -.13, y) * ss(-.13, -.1, z) + ss(-.13, -.16, y)
    ear = ss(.064, .07, ax) * ss(.04, .03, np.abs(y + .022)) * ss(.03, .02, np.abs(z + .095))
    m = np.maximum(core, odd * ss(line - .07, line - .035, y)) * (1 - feat) * (1 - np.clip(neck, 0, 1)) * (1 - ear * (1 - ss(.5, .35, L / L0)))
    m = np.where(cls == skin.HAIR, 1., np.where(cls == skin.SKIN, m, 0.)).astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), S / 500)


def tidy(f):
    """Take off what a borrowed head should not keep: jewellery, and loose strands before the ears or over the brow."""
    import skin
    o = mid(f); h = f.head; kinds = skin.pieces(f); lab = skin.islands(h); keep = np.ones(len(h.T), bool)
    for l in np.unique(lab[kinds == skin.HAIR]):
        s = lab == l; c = h.V0[h.T[s]].mean((0, 1)) - o
        if c[1] < -.14 and c[2] > -.1: keep[s] = False
    if not keep.all(): h.T = h.T[keep]; f._pieces = kinds[keep]
    if f.hair is None: return
    lab = skin.islands(f.hair); lash = skin.lashes(f); keep = np.ones(len(f.hair.T), bool)
    for l in np.unique(lab[~lash]):
        s = (lab == l) & ~lash; V = f.hair.V0[np.unique(f.hair.T[s])] - o; c = V.mean(0)
        if f.h.name == 'Female_Adult_09' and c[1] < -.03 and c[2] > -.14: keep[s] = False
        if f.h.name == 'Female_Adult_05' and V[:, 2].max() > .035: keep[s] = False
    f.hair.T = f.hair.T[keep]
