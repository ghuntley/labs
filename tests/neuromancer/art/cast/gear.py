# Accessories, hair and garments fitted to each figure.
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from fig import *

PI = math.pi
def spline(pts, n=12):
    from scipy.interpolate import splprep, splev
    pts = np.asarray(pts, float); tck, _ = splprep(pts.T, s=0, k=min(3, len(pts) - 1)); return np.array(splev(np.linspace(0, 1, n), tck)).T

def hair_w(f, P, k=1.0):
    """Weights for hair hanging from the head: lower lengths swing on the hair bones."""
    P = np.asarray(P); drop = (f.J[B['hair'], 1] - P[..., 1]) / f.k
    a = sstep(0, .14, drop) * k; b = sstep(.14, .34, drop) * k
    W = np.zeros(P.shape[:-1] + (NB,)); W[..., 5] = 1 - a; W[..., B['hair']] = a * (1 - b); W[..., B['hair2']] = a * b
    f.meta['sway'] = 1; return W

# ------------------------------------------------------------------ eyes
def _lens(f, sg, w, h, shape=2.6, tilt=.12, lift=.0, dome=.006, sink=.002, n=14, m=28, cx=0., cy=0., conform=True, z0=None, wrap=0.):
    """A lens over one eye. Returns its grid."""
    k = f.fk; ex, ey, ez = f.eye; c = np.array([sg * (ex + cx * k), ey + cy * k])
    a = np.linspace(0, math.tau, m + 1); ca, sa = np.cos(a), np.sin(a)
    ox = np.sign(ca) * np.abs(ca) ** (2 / shape); oy = np.sign(sa) * np.abs(sa) ** (2 / shape)
    if wrap:   # swept outward toward the temple, like an almond
        o = np.maximum(ox, 0); ox = ox + wrap * o ** 2; oy = oy * (1 - .35 * o ** 2) + .25 * o ** 2
    ox = ox * w * k; oy = oy * h * k * (1 - .18 * np.maximum(-ox / (w * k), 0) * (oy < 0))   # narrower toward the nose
    oy = oy + ox * tilt
    r = np.linspace(0, 1, n)[:, None]
    X = c[0] + sg * ox[None] * r; Y = c[1] + oy[None] * r
    if conform:
        rim = f.face_z(X[-1], Y[-1]); rim = ndimage.uniform_filter1d(rim, 5, mode='wrap')
        # a smooth shell spanning the socket, tucked into the skin at its edge
        u, v = ox[None] * r, oy[None] * r
        A = lambda u, v: np.stack(np.broadcast_arrays(np.ones_like(u), u, v, u * u, v * v, u * v), -1)
        co = np.linalg.lstsq(A(ox[:m], oy[:m]), rim[:m], rcond=None)[0]
        base = A(u, v) @ co
        Z = base + (rim - base[-1])[None] * r ** 4 + dome * k * (1 - r ** 2) ** .7 + lift - sink * r ** 8
        need = np.where(r < .85, f.face_z(X, Y) + .002, -9) - Z
        Z = Z + max(0, need.max()) * (1 - r ** 4)
    else:
        Z = z0 - (X ** 2) * 2.2 + dome * (1 - r ** 2)
    return np.stack([X, Y, Z], -1)

def mirrors(f, col='#d0d4dc', w=.023, h=.0165):
    """Molly's surgically inset lenses."""
    sw = f.swatch(col, 'mirror'); rimc = f.swatch('#5a5c60', 'metal', rough=.35)
    for sg in (1, -1):
        G = _lens(f, sg, w, h, 2.4, .06, 0, .0065, .004, 12, 40, cx=.001, cy=.001, wrap=.3)
        f.grid(G, sw, 'head', closed=True, out=G[0, 0] - (0, 0, .05))
        f.tube(G[-2] + (0, 0, .0003), .0007, rimc, 'head', 5, cap=False)
        # a faint seam where metal meets skin
        d, _ = cKDTree(G[-1][:, :2]).query(np.c_[f.fx.ravel(), f.fy.ravel()], distance_upper_bound=.01)
        seam = np.exp(-(np.minimum(d, .01).reshape(f.fx.shape) / .003) ** 2) * (f.fz > -.06) * ~f.h_inner
        f.himg = f.himg * (1 - seam[..., None] * np.array([.12, .2, .2], np.float32))

def patch(f, sg=1):
    """White surgical tape over one lens."""
    sw = f.swatch('#e8e8e4', 'cloth')
    G = _lens(f, sg, .03, .023, 3.5, -.1, .006, .012, .0, cx=.004, wrap=.3)
    f.grid(G, sw, 'head', closed=True, out=G[0, 0] - (0, 0, .05))

def glasses(f, frame='#c8a050', lens='#e8a0b0', kind='glass', w=.024, h=.018, shape=3.0, wire=.0012, alpha=.4, tilt=.05, fk='metal'):
    k = f.fk; ex, ey, ez = f.eye
    fr = f.swatch(frame, fk); ln = f.swatch(lens, kind)
    z0 = float(f.face_z(np.array([ex, -ex, ex, -ex]), np.array([ey + .015, ey + .015, ey - .012, ey - .012])).max()) + .011 * k + ex ** 2 * 2.2
    f.meta['glass'] = alpha
    inner = []
    for sg in (1, -1):
        G = _lens(f, sg, w, h, shape, tilt, dome=.002, n=6, m=32, cx=.003, conform=False, z0=z0)
        m = f.grid(G, ln, 'head', closed=True, out=G[0, 0] - (0, 0, .05))
        if kind == 'glass': m.glass = True
        rim = G[-1]; f.tube(rim, wire * k, fr, 'head', 6, cap=False, up=(0, 0, 1))
        o = rim[np.argmax(rim[:, 0] * sg)]; i = rim[np.argmin(rim[:, 0] * sg)]; inner.append(i)
        ear = f.ear * (sg, 1, 1); side_x = max(abs(o[0]), abs(ear[0]) - .004)
        f.tube(spline([o, (sg * (side_x + .002), o[1] + .004, o[2] - .02), (sg * side_x, ear[1] + .022 * k, ear[2] + .005), (sg * (side_x - .004), ear[1] + .005, ear[2] - .02)], 10), wire * 1.1 * k, fr, 'head', 5)
    a, b = inner; mid = (a + b) / 2 + (0, .006 * k, .002)
    f.tube(spline([a + (0, .004, 0), mid, b + (0, .004, 0)], 8), wire * k, fr, 'head', 5, cap=False)

# ------------------------------------------------------------------ headwear
def band(f, sw, y=.05, h=.03, off=.006, tilt=.02, puff=.004, hair=True):
    """A band around the head."""
    c, r = f.hc; k = f.fk; ph = np.linspace(-PI, PI, 49)
    rows = np.linspace(0, 1, 6); G = np.zeros((6, 49, 3))
    for i, t in enumerate(rows):
        yy = f.eye[1] + (y + (t - .5) * h) * k - tilt * k * (1 - np.cos(ph)) / 2
        th = np.arccos(np.clip((yy - c[1]) / (r[1] * 1.05), -.99, .99))
        P = f.on_skull(th, ph, off * k + puff * k * math.sin(t * PI))
        P[:, 1] = yy; G[i] = P
    G = ndimage.gaussian_filter1d(G, 1.2, axis=1, mode='wrap')
    return f.grid(G, sw, 'head', closed=True, out=c)

def headband(f, col='#3a4a6a', col2='#b0a070'):
    sw = f.swatch(col, 'silk', big=True, pat='circuit', col2=col2); k = f.fk
    m = band(f, sw, .05, .028, .003, .03, .002)
    back = m.P[np.argmin(m.P[:, 2])]
    f.blob3(back + (0, 0, -.006), (.014, .013, .011), sw)
    for sg in (1, -1):
        pts = spline([back, back + (sg * .02, -.05, -.03), back + (sg * .035, -.12, -.03), back + (sg * .03, -.17, -.04)], 10)
        f.tube(pts, np.linspace(.009, .012, 10), sw, hair_w(f, pts), 6, flat=.25, up=(0, 0, 1))

def cap_shell(f, sw, off=.01, front=1.0, back=1.9, rows=12, cols=40, bulge=None, W='head'):
    """A shell over the scalp from the crown down to `front`/`back` (polar angles)."""
    ph = np.linspace(-PI, PI, cols + 1); end = front + (back - front) * sstep(.6, -.3, np.cos(ph))
    t = np.linspace(0, 1, rows)[:, None]; th = t * end[None]; PH = np.broadcast_to(ph, th.shape)
    o = off * f.fk + (bulge(t, th, PH) if bulge else 0) * f.fk
    G = f.on_skull(th, PH, o); G = ndimage.gaussian_filter(G, (1, 1.5, 0), mode=('nearest', 'wrap', 'nearest'))
    return f.grid(G, sw, W, closed=True, out=f.hc[0])

def strawhat(f):
    sw = f.swatch('#c8a868', 'cloth', big=True, pat='straw'); rib = f.swatch('#1a1a1a', 'silk')
    c, r = f.hc; y = f.eye[1] + .075; ph = np.linspace(0, math.tau, 49)
    prof = [(0, .12), (.05, .118), (.085, .105), (.1, .075), (.105, .02), (.108, 0), (.15, .01), (.2, .018), (.24, .02), (.25, .018)]
    prof = spline(prof, 18)
    G = np.stack([np.stack([np.sin(ph) * rr, y + h + .012 * np.sin(ph * 3) * (rr > .15) * (rr / .3) - .02 * (1 - np.cos(ph)) / 2 * min(1, rr / .1), c[2] + np.cos(ph) * rr * 1.1], -1) for rr, h in prof])
    f.grid(G, sw, 'head', closed=True, out=np.array([0, y - .3, c[2]]))
    G2 = np.stack([np.stack([np.sin(ph) * rr, y + h - .02 * (1 - np.cos(ph)) / 2, c[2] + np.cos(ph) * rr * 1.1], -1) for rr, h in ((.106, .035), (.11, .004))])
    f.grid(G2, rib, 'head', closed=True, out=np.array([0, y, c[2]]))

def netcap(f, col='#6a3a8a'):
    """Maelcum's crocheted cap holding his locks."""
    sw = f.swatch(col, 'knit', big=True, pat='net', col2='#1c1410')
    cap_shell(f, sw, .012, .9, 2.1, 16, 40, bulge=lambda t, th, ph: (.05 * sstep(.3, -1, np.cos(ph)) * np.sin(np.clip(t, 0, 1) * PI) ** .8 + .012 * np.sin(t * PI)) * sstep(1, .85, t))
    band(f, f.swatch(col, 'knit'), .07, .018, .012, .07, .002)

def beanie(f, col='#30343a'):
    cap_shell(f, f.swatch(col, 'knit', pat='knit'), .012, 1.1, 1.95, bulge=lambda t, th, ph: .01 * (1 - t))
    f.drop_hair()

def mask(f, col='#d8d8d4'):
    """A filtration mask over nose and mouth."""
    sw = f.swatch(col, 'cloth', pat='pleat', col2=tuple(hexc(col) * .8)); k = f.fk; ex, ey, ez = f.eye
    u, v = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(0, 1, 13)); au = np.abs(u)
    top = -.016 - .022 * au ** 1.3; bot = -.118 + .03 * au ** 1.5
    X = u * (.066 - .006 * np.abs(v - .5) * 2) * k; Y = ey + (top + (bot - top) * v) * k
    F = f.face_z(X, Y)
    # a smooth tent from the bridge of the nose to the chin and out to the cheeks
    mid = f.face_z(np.zeros(13), Y[:, 10]); mid = np.maximum.accumulate(mid[:5]).tolist() + [0] * 8; mid = np.array(mid)
    pk = mid[4]; mid[5:] = pk - (pk - (f.face_z(np.array([0.]), Y[-1:, 10])[0] + .004)) * np.linspace(0, 1, 9)[1:] ** 1.6
    edge = ndimage.gaussian_filter1d(np.minimum(F[:, 0], F[:, -1]), 2)
    Z = mid[:, None] + (edge[:, None] - mid[:, None]) * au ** 1.5 + .004 * np.sin(v * PI) * (1 - au)
    Z = np.maximum(Z, ndimage.gaussian_filter(F, 1.5) + .003); Z = ndimage.gaussian_filter(Z, 1.0, mode='nearest')
    rim = np.maximum(ss(.75, 1, au), np.maximum(1 - ss(0, .15, v), ss(.85, 1, v))); Z = Z + (F + .002 - Z) * rim * .8
    G = np.stack([X, Y, Z], -1); f.grid(G, sw, 'head', out=np.array([0, ey - .06, ez - .1]))
    # elastic loops painted along the cheeks
    ex_, ey_, ez_ = (f.ear - f.eye) / k
    for (y0, z0), (y1, z1) in (((top[0, 0] - .008, G[2, -1, 2] - ez), (ey_ + .02, ez_ + .01)), ((bot[0, 0] + .008, G[-3, -1, 2] - ez), (ey_ - .03, ez_ + .01))):
        d = np.array([y1 - y0, z1 - z0]); q = np.stack([f.fy / k - y0, f.fz / k - z0], -1); t = np.clip(q @ d / (d @ d), 0, 1)
        dist = np.linalg.norm(q - t[..., None] * d, axis=-1); m = (1 - ss(.0008, .0018, dist)) * .7 * (np.abs(f.fx) > .05 * k) * ~f.h_inner
        f.himg = mix(f.himg, hexc(col) * .85 * np.ones_like(f.himg), m)

def socket(f, n=3):
    """A microsoft socket behind the ear, with slivers plugged in."""
    k = f.fk; e = f.ear; c = np.array([e[0] - .012 * k, e[1] + .005, e[2] - .035 * k])
    f.box(c, (.012, .03 * k, .016 * k), f.swatch('#202226', 'gloss'))
    for i, col in enumerate(['#ff3050', '#30c0ff', '#f0c030', '#40ff90'][:n]):
        f.box(c + (.008, (.01 - i * .009) * k, 0), (.014, .005, .01), f.swatch(col, 'glow' if i == 0 else 'gloss'))

def headphones(f, col='#f07020'):
    pad = f.swatch(col, 'cloth'); dk = f.swatch('#2a2a2c', 'gloss'); e = f.ear; c, r = f.hc
    for sg in (1, -1):
        p = np.array([sg * (e[0] + .018), e[1], e[2]])
        f.blob3(p, (.014, .03, .03), pad); f.blob3(p + (sg * .012, 0, 0), (.01, .024, .024), dk)
    a = np.linspace(-PI / 2, PI / 2, 20); R = e[0] + .03
    f.tube(np.c_[np.sin(a) * R, e[1] + np.cos(a) * (c[1] + r[1] - e[1] + .03), np.full(20, e[2])], .006, dk, 'head', 6, flat=.5, up=(0, 0, 1), cap=False)

def earring(f, col='#d8b060'):
    e = f.ear; a = np.linspace(0, math.tau, 14)
    f.tube(np.c_[np.full(14, e[0] + .004), e[1] - .035 + np.cos(a) * .008, e[2] + .005 + np.sin(a) * .008], .0015, f.swatch(col, 'metal'), 'head', 5, cap=False, up=(1, 0, 0))

# ------------------------------------------------------------------ hair
def _push(f, P, gap=.012):
    """Keep points outside the skull, neck and shoulders."""
    c, r = f.hc; P = np.array(P, float)
    d = P - c; L = np.linalg.norm(d, axis=-1); th = np.arccos(np.clip(d[..., 1] / L, -1, 1)); ph = np.arctan2(d[..., 0], d[..., 2])
    need = f.skull_r(np.minimum(th, 2.2), ph) + gap
    P = np.where(((L < need) & (th < 2.3))[..., None], c + d / L[..., None] * need[..., None], P)
    if not hasattr(f, '_torso'):
        T = f._dense(f.body.take(f.body.F[(ws(f.body.W, TORSO + ('neck',))[f.body.F].mean(1) > .5) & (f.body.P[f.body.F].mean(1)[:, 1] > f.J[2, 1])]), 4)
        f._torso = (cKDTree(T[:, [0, 2]]), T)
    tree, T = f._torso
    flat = P.reshape(-1, 3)
    for i, p in enumerate(flat):
        if p[1] > f.nk + .06: continue
        nb = tree.query_ball_point(p[[0, 2]], .03)
        if nb:
            top = T[nb, 1].max() + gap
            if p[1] < top:
                # slide off the shoulder toward front or back
                cz = f.J[4, 2]; sg = 1 if p[2] > cz + .02 else -1
                col = T[(np.abs(T[:, 0] - p[0]) < .03) & (np.abs(T[:, 1] - p[1]) < .03)]
                if len(col): p[2] = max(p[2], col[:, 2].max() + gap) if sg > 0 else min(p[2], col[:, 2].min() - gap)
                else: p[1] = top
    return P

def _flow(f, t0, p0, p1, t1, lift, n=5):
    """Points running over the scalp from one place to another."""
    u = np.linspace(0, 1, n); e = u * u * (3 - 2 * u)
    return f.on_skull(t0 + (t1 - t0) * u, p0 + (p1 - p0) * e, .002 + lift * np.sin(np.minimum(u * 1.3, 1) * PI / 2))

def _fall(f, start, out, L, n, flare=.03, wob=0., r=None):
    u = np.linspace(0, 1, n + 1)[1:, None]; ph = r.uniform(0, 6) if r is not None else 0
    P = start + out * flare * u ** .6 + np.array([0, -L, 0]) * u
    return P + np.c_[np.sin(u[:, 0] * 5 + ph), 0 * u[:, 0], np.cos(u[:, 0] * 4 + ph)] * wob * u

def _clear_face(f, P, w=.075):
    """Move hanging lengths aside so that they frame the face."""
    k = f.fk; c, _ = f.hc; P = P.copy(); low = sstep(f.eye[1] + .07 * k, f.eye[1] + .02 * k, P[:, 1]) * (P[:, 2] > c[2] - .02)
    need = w * k * low; sg = np.where(P[:, 0] >= 0, 1, -1)
    P[:, 0] = np.where(np.abs(P[:, 0]) < need, sg * need, P[:, 0]); return P

def dreads(f, col='#1e1612', n=70, length=.32, rad=.008, tip=None, spread=1.0, wild=.3, over=.25):
    r = f.rng; k = f.fk; c, R = f.hc
    sw = f.swatch(col, 'hair', big=True, pat='dread')
    if tip:
        g = sw['c'].shape[0]; sw['c'] = mix(sw['c'], sw['c'] / (hexc(col) + 1e-3) * hexc(tip), ss(.5, 1, np.mgrid[0:g, 0:g][0] / g))
    cap_shell(f, sw, .004, 1.0, 2.0, 8, 24)
    f.drop_hair(); f.haircol(col)
    i = np.arange(n * 2) + .5; th = np.arccos(1 - i / (n * 2) * 1.5); ph = (i * 2.39996) % math.tau - PI
    lim = .95 + 1.05 * sstep(.6, -.3, np.cos(ph)); ok = th < lim; th, ph = th[ok][:n], ph[ok][:n]
    for t0, p0 in zip(th, ph):
        L = length * r.uniform(.8, 1.15) * k; rr = rad * r.uniform(.8, 1.25) * k
        sg = 1 if p0 >= 0 else -1; a0 = abs(p0)
        # locks from the front run back over the crown and fall behind the ears
        a1 = 1.75 + (a0 / PI) * 1.35 + r.uniform(-.08, .08) if a0 < 2.2 else a0 + r.uniform(-.1, .1)
        a1 = min(a1, PI - .02) if a0 > .5 or r.random() > over else 1.55 + r.uniform(0, .2)
        layer = (.008 + .022 * (1 - t0 / 2) * spread) * k
        A = _flow(f, t0, p0, sg * a1, max(1.8, t0 + .15), layer, 7)
        out = norm(np.array([A[-1, 0] - c[0], 0, A[-1, 2] - c[2]]))
        used = np.linalg.norm(np.diff(A, axis=0), axis=1).sum()
        Bp = _fall(f, A[-1], out, max(.06, L - used * .4), 6, (.015 + .05 * wild) * spread * k, .02 * wild, r)
        P = _push(f, spline(np.vstack([A, Bp]), 14), rr + .004)
        P = np.vstack([P[:1], ndimage.uniform_filter1d(P, 3, axis=0, mode='nearest')[1:]])
        ph2 = r.uniform(0, 6)
        f.tube(P, rr * (1 + .12 * np.sin(np.arange(14) * 2.1 + ph2)) * np.linspace(1.05, .8, 14), sw, hair_w(f, P), 6, jit=.1)

def cards(f, col, n=160, length=.1, width=.035, lift=.012, col2=None, part=.0, messy=.3, vol=1.0, back=0., flick=.01):
    """Layered hair cards grown from the scalp. `part` shifts the parting sideways; `back` combs it rearward."""
    r = f.rng; k = f.fk; c, R = f.hc; sw = f.strands(col, col2)
    i = np.arange(n * 2) + .5; th = np.arccos(1 - i / (n * 2) * 1.5); ph = (i * 2.39996) % math.tau - PI
    lim = .95 + 1.05 * sstep(.7, -.3, np.cos(ph)); ok = th < lim; th, ph = th[ok], ph[ok]
    for j in np.argsort(-th):   # lower layers first
        t0, p0 = max(.08, th[j] + r.uniform(-.04, .04)), ph[j] + r.uniform(-.05, .05)
        L = length * r.uniform(.7, 1.3) * k; lf = lift * k * vol * (.5 + (1 - t0 / 2)) * r.uniform(.7, 1.3)
        root = f.on_skull(t0, p0); sg = 1 if root[0] > part * k else -1
        a0 = abs(p0); fr = max(0., 1 - a0 / 1.6)
        # where this lock is headed
        tgt = sg * min(PI - .01, max(a0, 0) + (1.25 + back * .8) * fr * (1 if (p0 >= 0) == (sg > 0) else 1.3) + back * .5 * (1 - fr) + r.normal(0, messy * .4))
        if abs(tgt - p0) > PI and a0 > 2: tgt = p0
        arc = L / (R[1] * 1.05); seg = 7
        t1 = t0 + arc * (1 - .45 * fr); run = min(1, max(0, (1.75 - t0) / max(t1 - t0, 1e-3)))
        p1 = p0 + (tgt - p0) * min(1, arc / 1.2)
        if t0 >= 1.75: run = 0
        A = _flow(f, t0, p0, p0 + (p1 - p0) * max(run, .3), t0 + (t1 - t0) * run, lf, 6) if run > 0 else f.on_skull(np.array([t0, t0 + .05]), np.array([p0, p0]), np.array([.002, lf]))
        if run < 1:
            out = norm(np.array([A[-1, 0] - c[0], 0, A[-1, 2] - c[2]]))
            A = np.vstack([A, _fall(f, A[-1], out, L * (1 - run), 5, flick * k * r.uniform(.3, 1.5), .012 * messy, r)])
            A = _clear_face(f, A)
        P = spline(A, seg)
        if P[-1, 1] < f.nk + .08: P = _push(f, P, .01)
        d = norm(np.gradient(P, axis=0)); o = norm(P - c); sd = norm(np.cross(d, o))
        w = width * k * r.uniform(.7, 1.3) * np.array([.6, .9, 1, 1, 1, .9, .7])[:, None]
        G = np.stack([P - sd * w / 2, P + o * .004, P + sd * w / 2], 1)
        cell = r.integers(4); v, u = np.mgrid[0:seg, 0:3]; uv = np.stack([(cell + .04 + u / 2 * .92) / 4, 1 - v / (seg - 1) * .98 - .01], -1)
        N = np.broadcast_to(norm(o + (0, .3, 0))[:, None], G.shape)
        W = hair_w(f, G) if P[-1, 1] < f.J[B['hair'], 1] - .03 else 'head'
        m = f.grid(G, sw, W, uv=uv, N=N, out=c); m.tag = 'cards'
        m.shade = np.repeat(np.linspace(.6, 1, seg), 3)

def crest(f, col='#ff4aa0', h=.09, n=90):
    """A crest of spiked hair."""
    r = f.rng; c, R = f.hc; sw = f.strands(col); f.drop_hair()
    for i in range(n):
        a = r.uniform(-.75, 1.5); x = r.normal(0, .008)
        d = norm(np.array([x * 8, math.cos(a), -math.sin(a)])); th = math.acos(d[1]); ph = math.atan2(d[0], d[2])
        root = f.on_skull(th, ph, -.003); L = h * r.uniform(.6, 1.2) * (1 - .4 * max(0, a - .8))
        tipd = norm(d + (r.normal(0, .25), .5, -.3 + r.normal(0, .2)))
        P = np.array([root + tipd * L * u + (0, 0, -.01 * u * u) for u in np.linspace(0, 1, 5)])
        sd = norm(np.cross(tipd, r.normal(size=3))); w = np.array([.012, .016, .015, .012, .008])[:, None]
        G = np.stack([P - sd * w, P + sd * w], 1); cell = r.integers(4); v, u = np.mgrid[0:5, 0:2]
        f.grid(G, sw, 'head', uv=np.stack([(cell + .05 + u * .9) / 4, .99 - v / 4 * .97], -1), N=norm(G - c), out=c)
    # shave the sides
    k = f.fk; scalp = np.maximum(ss(.055 * k, .075 * k, f.fy), ss(-.07 * k, -.1 * k, f.fz) * ss(-.1, -.06, f.fy)) * ~f.h_inner
    scalp = np.maximum(scalp, f.hairm) * (1 - f.blob(.078, -.012, .012, .03, front=False) * (f.fz > -.11))
    strip_ = (1 - ss(.01, .022, np.abs(f.fx))) * ss(.07, .085, f.fy / k - np.minimum(f.fz / k + .05, 0) * 1.5); l = lum(f.himg0); fine = np.clip((l - blur(l, f.S / 150)) * 2, -.1, .1)
    stub = f.skin * np.array([.8, .8, .84], np.float32) * (1 + fine)[..., None]
    f.himg = mix(f.himg, stub, scalp * (1 - strip_) * .85); f.himg = mix(f.himg, hexc(col) * .45 * (1 + fine * 2)[..., None], scalp * strip_)
    f.hairm = (scalp * strip_).astype(np.float32); f.hskin = np.where(f.h_inner, 0, 1 - f.hairm).astype(np.float32)

def ears(f, col='#ff4aa0'):
    """Tufted, pointed ears."""
    sw = f.swatch(tuple(f.skin * .95), 'skin'); e = f.ear
    for sg in (1, -1):
        b = np.array([sg * e[0], e[1] + .01, e[2] - .005])
        f.tube(spline([b, b + (sg * .012, .03, -.012), b + (sg * .025, .065, -.03)], 6), np.linspace(.016, .002, 6), sw, 'head', 8, flat=.35, up=(1, 0, 0))

# ------------------------------------------------------------------ garments
def grow(f, sw, sel, pad=.015, smooth=10, hide=False, puff=None, reg=1, src=None):
    """Grow a garment from the body surface where sel(P, W) holds."""
    b = src or f.body; tc = b.P[b.F].mean(1); tw = b.W[b.F].mean(1); m = sel(tc, tw)
    if not m.any(): return None
    g = b.take(b.F[m]); idx, inv = weld(g.P, 5000); V, VW = g.P[idx].copy(), g.W[idx]
    F = inv[g.F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    A = adjacency(len(V), F); be = border(F); bnd = np.zeros(len(V), bool); bnd[be.ravel()] = True
    V0 = V.copy(); V = relax(V, A, smooth, .6, bnd)
    be2 = np.concatenate([be, be[:, ::-1]]); Ab = sparse.coo_matrix((np.ones(len(be2)), (be2[:, 0], be2[:, 1])), A.shape).tocsr()
    Vb = relax(V, Ab, 10, .5, ~bnd); V[bnd] = Vb[bnd]
    N = vnormals(V, F); V = V + N * np.maximum(((V0 - V) * N).sum(1), 0)[:, None]
    V = relax(V, A, 3, .4, bnd); N = vnormals(V, F)
    off = np.full(len(V), pad * f.k) + (puff(V) if puff else 0); off = np.where(bnd, off * .7, off)
    V = relax(V + N * off[:, None], A, 2, .3, bnd); N = vnormals(V, F); VW = relax(VW, A, 4, .5)
    lo, hi = V.min(0), V.max(0)
    uv = np.c_[1 - np.abs(np.arctan2(V[:, 0], V[:, 2] - (lo[2] + hi[2]) / 2) / PI), (V[:, 1] - lo[1]) / (np.ptp(V[:, 1]) + 1e-6)]
    uv[:, 0] = np.where(np.abs(V[:, 0]) > f.J[7, 0] + .05, (np.abs(V[:, 0]) * 3) % 1, uv[:, 0])
    # a lip back toward the body closes the edge
    key = set(map(tuple, be.tolist())); E = np.array([q for q in edges(F).tolist() if (min(q), max(q)) in key]).reshape(-1, 2)
    inner = V - N * (off[:, None] + .008); n = len(V)
    a, c = E[:, 0], E[:, 1]
    F2 = np.concatenate([F, np.c_[c, a, a + n], np.c_[c, a + n, c + n]])
    out = f.add(Mesh(np.vstack([V, inner]), np.vstack([N, N]), np.vstack([uv, uv]), np.vstack([VW, VW]), F2, w=np.arange(2 * n)), sw, reg)
    if hide and src is None: f.keep &= ~m
    return out

def skirt(f, sw, top=1.04, bot=.5, flare=.07, pad=.02, gap=0., folds=9, amp=.008, follow=.75, rows=12, cols=56, reg=1, back=0.):
    """Hanging cloth from the waist: coat tails, robes, skirts."""
    k = f.k; hy = f.hy; top *= k; bot *= k; ang = np.linspace(gap, math.tau - gap, cols)
    G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB)); rx = rz = 0; cz = None; ph = f.rng.uniform(0, 6, 3)
    pts = f.pts('hips', 'spine', *LEGS)
    for r in range(rows):
        t = r / (rows - 1); y = top + (bot - top) * t
        c, e = f.section(max(y, .25 * k), pts)
        if cz is None: cz = c[2]
        rx = max(rx, e[0] + pad); rz = max(rz, e[2] + pad)
        if r == 0: rx0, rz0 = rx - pad * .9, rz - pad * .9
        tuck = sstep(0, .2, t); ax, az = rx0 + (rx - rx0) * tuck, rz0 + (rz - rz0) * tuck; fl = flare * t ** 1.1
        q = 1 + amp * 6 * t * (np.sin(ang * folds + ph[0]) * .6 + np.sin(ang * folds * 1.7 + ph[1]) * .3 + np.sin(ang * 3 + ph[2]) * .4)
        sx, sz = np.sin(ang), np.cos(ang); qx = np.sign(sx) * np.abs(sx) ** .85; qz = np.sign(sz) * np.abs(sz) ** .85
        G[r] = np.stack([qx * (ax + fl) * q, np.full(cols, y) - back * t * np.maximum(-sz, 0), cz + qz * (az + fl * .9) * q], 1)
        leg = sstep(0, .45, (hy + .05 - y) / hy) * follow; sd = sstep(-.5, .5, sx); kn = f.J[B['shL'], 1]; shin = sstep(kn + .1, kn - .25, y) * .7
        W[r, :, 0] = 1 - leg
        for s_, w_ in (('L', sd), ('R', 1 - sd)): W[r, :, B['th' + s_]] = leg * w_ * (1 - shin); W[r, :, B['sh' + s_]] = leg * w_ * shin
    return f.grid(G, sw, W, closed=gap == 0, out=np.array([0, (top + bot) / 2, cz]), reg=reg)

def ring(f, y, pad, cols=48, bones=TORSO, a0=0, a1=math.tau):
    pts = f.pts(*bones); ang = np.linspace(a0, a1, cols); q = pts[np.abs(pts[:, 1] - y) < .03]
    if len(q) < 8: q = pts[np.argsort(np.abs(pts[:, 1] - y))[:60]]
    cz = (q[:, 2].min() + q[:, 2].max()) / 2; sa = np.arctan2(q[:, 0], q[:, 2] - cz); sr = np.hypot(q[:, 0], q[:, 2] - cz)
    rad = np.array([sr[np.abs(np.angle(np.exp(1j * (sa - a)))) < .25].max(initial=.05) for a in ang])
    rad = ndimage.uniform_filter1d(rad, 5, mode='wrap') + pad
    return np.stack([np.sin(ang) * rad, np.full(cols, y), cz + np.cos(ang) * rad], 1)

def belt(f, sw, y=1.0, h=.045, pad=.012, buckle=None):
    y *= f.k; G = np.stack([ring(f, y + h / 2, pad - .012), ring(f, y + h / 2, pad), ring(f, y - h / 2, pad), ring(f, y - h / 2, pad - .012)])
    f.grid(G, sw, f.near_w(G, TORSO), closed=True, out=np.array([0, y, G[..., 2].mean()]))
    if buckle: f.box(G[1:3, 0].mean(0) + (0, 0, .004), (.05, h * 1.1, .012), buckle, 'hips')

def collar(f, sw, h=.06, flare=.02, gap=.5, pad=.012):
    """A standing collar."""
    nk = f.J[4]; k = f.k; P = f.skull.P; q = P[np.abs(P[:, 1] - (nk[1] + .03 * k)) < .015]
    q = q[np.abs(q[:, 0]) < .1]
    cz = (q[:, 2].min() + q[:, 2].max()) / 2 if len(q) > 6 else nk[2]; rx = (np.abs(q[:, 0]).max() if len(q) > 6 else .06) + pad; rz = (np.ptp(q[:, 2]) / 2 if len(q) > 6 else .06) + pad
    ang = np.linspace(gap, math.tau - gap, 32); G = []
    for t, e in ((0, .03), (.3, .008), (1, flare), (1, flare - .006), (.2, 0)):
        G.append(np.stack([np.sin(ang) * (rx + e * k), nk[1] - .035 * k + t * h * k * (1 + .3 * -np.cos(ang)) - .02 * k * np.maximum(np.cos(ang), 0), cz + np.cos(ang) * (rz + e * k)], 1))
    G = np.array(G); W = np.zeros(G.shape[:2] + (NB,)); W[..., 3] = .6; W[..., 4] = .4
    return f.grid(G, sw, W, out=np.array([0, nk[1], cz]), reg=1)

def limb(f, sw, a, b, t0, t1, pad=.012, n=16, rows=6, taper=(1, 1), sides='LR', bulge=0.):
    for s_ in sides:
        A, Bp = f.J[B[a + s_]], f.J[B[b + s_]]; bones = (a + s_,) + (('twist' + s_,) if a == 'fa' else ())
        pts = f.pts(*bones, parts=False); d = Bp - A; L = np.linalg.norm(d); d = d / L; cs, rs_ = [], []
        for t in np.linspace(t0, t1, rows):
            p = A + d * L * t; q = pts - p; al = q @ d; sl = q[np.abs(al) < .025]
            if len(sl) < 6: sl = q[np.argsort(np.abs(al))[:30]]
            sl = sl - (sl @ d)[:, None] * d; m = (sl.min(0) + sl.max(0)) / 2
            cs.append(p + m); rs_.append(np.percentile(np.linalg.norm(sl - m, axis=1), 90) + pad)
        rs_ = ndimage.uniform_filter1d(np.array(rs_), 3, mode='nearest') * np.linspace(*taper, rows) * (1 + bulge * np.sin(np.linspace(0, PI, rows)))
        cs = ndimage.uniform_filter1d(np.array(cs), 3, axis=0, mode='nearest')
        f.tube(cs, rs_, sw, f.near_w(cs, bones), n, up=(0, 0, 1), cap=False)

def coat(f, col, kind='cloth', bot=.5, flare=.06, gap=.12, pad=.012, beltc=None, pat='folds', top=1.04):
    """The hanging skirt of a long coat or robe; the upper half is the body's own clothing in the same colour."""
    sw = f.swatch(col, kind, big=True, pat=pat)
    g = skirt(f, sw, top, bot, flare, pad + .01, gap)
    if beltc:
        G = g.P.reshape(12, 56, 3); row = G[1]; cz = row[:, 2].mean(); o = norm((row - (0, row[0, 1], cz)) * (1, 0, 1))
        y = row[0, 1]; B_ = np.stack([row - o * .01 + (0, .03, 0), row + o * .008 + (0, .025, 0), row + o * .01 - (0, .02, 0), row - o * .005 - (0, .025, 0)])
        f.grid(B_, f.swatch(beltc, kind), 'hips', closed=gap == 0, out=np.array([0, y, cz]))
    return sw

def vest(f, col, kind='nylon', pad=.02, pat='quilt'):
    sw = f.swatch(col, kind, big=True, pat=pat)
    grow(f, sw, lambda P, W: (ws(W, TORSO) > .6) & (np.abs(P[:, 0]) < f.J[7, 0] - .01) & (P[:, 1] > f.hy - .02), pad, 14, hide=True, puff=lambda V: .006 * np.abs(np.sin(V[:, 1] * 40)))
    collar(f, sw, .06, .015, .3, .015); return sw

def strap(f, sw, w=.035, flip=1, pad=.012):
    """A strap across the chest from one shoulder to the other hip."""
    sh = f.J[7]; a = np.array([flip * sh[0] * .6, sh[1] + .06, 0]); b = np.array([-flip * .17 * f.k, f.hy + .08, 0])
    pts = f._dense(f.body.take(f.body.F[ws(f.body.W, TORSO)[f.body.F].mean(1) > .5]), 3)
    c, e = f.section(f.J[2, 1]); mid = (a + b) / 2; mid[2] = c[2]; ax = norm(a - b); L = np.linalg.norm(a - b) / 2
    nrm_ = norm(np.cross(ax, (0, 0, 1))); t = np.linspace(0, math.tau, 49)
    tree = cKDTree(pts); P = []
    for u in t:
        d = ax * math.cos(u) * L + np.array([0, 0, 1.]) * math.sin(u) * e[2]
        q = mid + d; _, i = tree.query(mid + d * 1.6); P.append(pts[i])
    P = np.array(P); P = ndimage.uniform_filter1d(P, 5, axis=0, mode='wrap'); P = P + norm(P - mid) * pad; P[-1] = P[0]
    G = np.stack([P - nrm_ * w / 2, P + norm(P - mid) * .004, P + nrm_ * w / 2], 1)
    return f.grid(G, sw, f.near_w(G, TORSO), out=mid)

def sling(f):
    """The deck carried in a sling across Case's back."""
    st = f.swatch('#1c1c1e', 'nylon'); body = f.swatch('#2a2c30', 'matte', pat='panel'); trim = f.swatch('#8a8c90', 'metal')
    strap(f, st); c, e = f.section(f.J[2, 1]); p = np.array([-.03, f.J[2, 1] - .02, c[2] - e[2] - .05]); R = axis_rot([0, 0, 1], .6)
    f.box(p, (.34, .24, .07), body, 'chest', R, .12); f.box(p + (0, 0, -.036), (.26, .03, .01), trim, 'chest', R, .2)
    f.box(p + R @ (.1, .08, -.037), (.02, .01, .008), f.swatch('#40ff90', 'glow'), 'chest', R)

def scarf(f, col='#6a2a2a'):
    sw = f.swatch(col, 'knit', pat='knit'); nk = f.J[4]; a = np.linspace(0, math.tau, 33)
    for i, (dy, r) in enumerate(((-.01, .085), (.025, .075))):
        f.tube(np.c_[np.sin(a) * r * f.k, nk[1] + dy - .02 * np.maximum(np.cos(a), 0), nk[2] + .01 + np.cos(a) * r * f.k], .028, sw, 'chest2', 10, cap=False, jit=.08)

def backpack(f, col='#3a3e44'):
    sw = f.swatch(col, 'nylon', pat='panel'); c, e = f.section(f.J[2, 1])
    f.box((0, f.J[2, 1], c[2] - e[2] - .08), (.28, .38, .15), sw, 'chest', None, .5)

# ------------------------------------------------------------------ Ratz's arm
def prosthesis(f, s_='R'):
    sg = -1 if s_ == 'R' else 1; A, H = f.J[B['fa' + s_]], f.J[B['hand' + s_]]
    pink = f.swatch('#d89a98', 'gloss', rough=.35); dk = f.swatch('#3a3a3e', 'metal', rough=.4); st = f.swatch('#a0a4a8', 'metal')
    bones = ('fa' + s_, 'twist' + s_) + tuple(b for b in HANDS if b.endswith(s_))
    tw = f.body.W[f.body.F].mean(1); tc = f.body.P[f.body.F].mean(1)
    f.keep &= ~((ws(tw, bones) > .5) & (np.abs(tc[:, 0]) > abs(A[0]) + .05))
    d = H - A; L = np.linalg.norm(d); d /= L; at = lambda t: A + d * L * t
    fa, tw_ = 'fa' + s_, 'twist' + s_
    f.blob3(at(.05), (.062, .062, .062), dk, fa)
    f.tube([at(.08), at(.12), at(.3), at(.55), at(.6)], [.05, .064, .066, .056, .048], pink, fa, 16, cap=False)
    f.tube([at(.6), at(.62), at(.66)], [.048, .036, .036], dk, fa, 12, cap=False)
    f.tube([at(.66), at(.7), at(.9), at(.95)], [.036, .05, .044, .036], pink, tw_, 16, cap=False)
    for o in (-1, 1): f.tube([at(.2) + (0, .0, o * .064), at(.9) + (0, 0, o * .046)], .007, st, np.vstack([onehot(fa), onehot(tw_)]), 6)
    f.blob3(at(1.0), (.025, .028, .028), dk, 'hand' + s_)
    # a three-fingered manipulator
    f.box(at(1.0) + d * .05, (.08, .045, .09), pink, 'hand' + s_, None, .3)
    for i, z in enumerate((-.03, 0, .03)):
        b0 = at(1.0) + d * .09 + (0, 0, z); b1 = b0 + d * .045; b2 = b1 + d * .04 + (0, -.01, 0)
        f.blob3(b0, (.014,) * 3, dk, 'hand' + s_, rows=6, cols=8)
        f.tube([b0, b1], .012, st, 'fing' + s_, 6, cap=False); f.blob3(b1, (.013,) * 3, dk, 'fing' + s_, rows=6, cols=8); f.tube([b1, b2], [.012, .008], st, 'fing2' + s_, 6)
    t0 = at(1.0) + d * .04 + (0, -.01, .04); f.tube([t0, t0 + d * .04 + (0, -.02, .02), t0 + d * .07 + (0, -.03, .02)], [.01, .009, .006], st, 'hand' + s_, 6)
    f.J[B['fing' + s_]] = at(1.0) + d * .09; f.J[B['fing2' + s_]] = at(1.0) + d * .135
