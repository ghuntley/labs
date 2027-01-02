"""Construction details laid onto garment shells: collars, plackets, pockets, cuffs, belts, straps, buttons, buckles."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .garment import Surf, surf
from .form import TAU, wrap
from .block import curve, coords, armness
from .tailor import neck_frame, neckline


def gsm(P, s=1.0, closed=False, axis=None):
    """Gaussian smoothing of a grid [r,c,3]."""
    mode = ('nearest', 'wrap' if closed else 'nearest', 'nearest')
    sig = (s, s, 0) if axis is None else ((s, 0, 0) if axis == 0 else (0, s, 0))
    return ndimage.gaussian_filter(P, sig, mode=mode)


def gnorm(P, closed=False):
    du = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) if closed else np.gradient(P, axis=1)
    dv = np.gradient(P, axis=0)
    return norm(np.cross(du, dv))


def sheet(P, closed=False, out=None, uv=None):
    """Grid mesh facing away from `out` (a point, per-point centres, or a direction field via ('n', N))."""
    g = grid(P, closed, uv=uv)
    if isinstance(out, tuple) and out[0] == 'n':
        if (g.N * out[1].reshape(-1, 3)).sum() < 0: g.flip()
    elif out is not None: orient(g, np.reshape(out, (-1, 3)) if np.size(out) > 3 else np.asarray(out, float))
    return g


def tag(g, **m): g.meta.update(m); return g


# ------------------------------------------------------------------ mapping 2D layouts onto a shell
class Mount:
    """Maps planar layout coordinates (metres) to points on a shell."""
    def __init__(self, S, fn): self.S = surf(S); self.fn = fn

    def __call__(self, u, v, off=0.0, smooth=0.0):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        O, D, far = self.fn(u, v)
        P, N, ok = self.S.cast(O, D, far, 0.5)
        if (~ok).any() and ok.any() and P.ndim == 3:
            # fill misses from neighbours along the ray
            dep = ((P - O) * D).sum(-1); idx = ndimage.distance_transform_edt(~ok, return_indices=True)[1]
            dep = dep[tuple(idx)]; N = N[tuple(idx)]; P = O + D * dep[..., None]
        if smooth and P.ndim == 3:
            dep = ((P - O) * D).sum(-1); d2 = ndimage.gaussian_filter(dep, smooth, mode='nearest')
            P = O + D * d2[..., None]; N = gsm(N, smooth)
        facing = (N * D).sum(-1, keepdims=True) * (1 if far else -1)
        N = norm(np.where(facing < 0, -N, N))
        return P + N * np.asarray(off, float)[..., None], N


def front(S, F=None, back=False, x0=0.0):
    """Layout (x, y) projected from the front or back. For the back, +u runs toward the viewer's right."""
    sg = -1.0 if back else 1.0
    def fn(u, v):
        O = np.stack([u * sg + x0, v, np.full(u.shape, 0.6 * sg)], -1); return O, np.broadcast_to([0, 0, -sg], O.shape).copy(), False
    return Mount(S, fn)


def around(S, F, y0=0.0, r=0.16):
    """Layout wrapped round the torso: u arc length from centre front toward the left, v height."""
    def fn(u, v):
        a = u / (r * F.s); D = np.stack([np.sin(a), 0 * a, np.cos(a)], -1)
        O = np.stack([0 * a, v + y0, 0 * a + F.zc], -1); return O, D, True
    m = Mount(S, fn); m.r = r * F.s; return m


def on_limb(S, F, name, r=None):
    """Layout wrapped round a limb: u arc length (0 front, + outward), v metres down the limb from its root."""
    tb = F.limb(name); L = np.linalg.norm(tb.centre(1.0) - tb.centre(0.0)); r = r or float(tb.R.mean())
    def fn(u, v):
        t = v / L; return tb.centre(t), tb.dir(t, u / r), True
    m = Mount(S, fn); m.r = r; m.L = L; return m


def torso_only(F, g):
    """The part of a shell that is not sleeve, for clean projections."""
    if g.W is not None:
        aw = part_weights(F.canon(g.W))[:, 3:7].sum(1); return Surf(g.sub(aw[g.T].mean(1) < 0.5))
    c = g.V[g.T].mean(1); return Surf(g.sub(armness(F, c) < 0.5))


def worn(F, under, extra=()):
    """Surface of everything worn on the trunk, or the bare body."""
    gs = [torso_only(F, g).g for g in (under.shells if under else []) if g.meta.get('pkind') != 'shoe'] + list(extra)
    return Surf(*gs) if gs else Surf(G(F.V, F.T, W=F.W))


# ------------------------------------------------------------------ panels
def rrect(w, h, r=0.01, n=4, rb=None):
    """Rounded rectangle outline centred on x, hanging down from y=0. Returns [k,2]."""
    rb = r if rb is None else rb; pts = []
    for cx, cy, a0, rr in ((w / 2 - r, -r, 0, r), (-w / 2 + r, -r, 90, r), (-w / 2 + rb, -h + rb, 180, rb), (w / 2 - rb, -h + rb, 270, rb)):
        for a in np.linspace(a0, a0 + 90, n): pts.append((cx + rr * np.cos(np.radians(a)), cy + rr * np.sin(np.radians(a))))
    return np.array(pts)


def patch(M, cx, cy, w, h, off=0.004, puff=0.0, r=0.0, rb=None, taper=0.0, point=0.0, nu=None, nv=None, lift=None, rot=0.0, smooth=1.0, shape=None, edge=0.012):
    """A panel of cloth lying on a shell. (cx, cy) is the middle of its top edge. Returns an open grid with metric UVs."""
    nu = nu or max(3, int(w / edge) + 1); nv = nv or max(3, int(h / edge) + 1)
    U, V = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv))
    rb = r if rb is None else rb
    half = w / 2 * (1 - taper * V)
    y = V * h
    # rounded corners by pulling the outline in
    def inset(d, rr): return np.where(d < rr, rr - np.sqrt(np.maximum(rr ** 2 - (rr - d) ** 2, 0)), 0) if rr > 0 else 0
    half = half - inset(y, r) - inset(h - y, rb)
    x = U * half; y = y + point * (1 - np.abs(U)) * V ** 3
    if shape is not None: x, y = shape(U, V)
    c, s = np.cos(rot), np.sin(rot)
    X = cx + x * c - (-y) * s; Y = cy + x * s + (-y) * c
    o = off + puff * np.sqrt(np.clip(np.minimum((1 - np.abs(U)) * w / 2, np.minimum(V, 1 - V) * h) / (min(w, h) * 0.35), 0, 1))
    if lift is not None: o = o + lift(U, V)
    P, N = M(X, Y, 0.0, smooth)
    P = P + N * np.broadcast_to(o, U.shape)[..., None]
    g = sheet(P, False, ('n', N), np.stack([x, -y], -1))
    g.meta.update(kind='patch', size=(w, h)); g.va['pu'] = x.ravel(); g.va['pv'] = y.ravel()
    return g


def ribbon(P, N, width, off=0.003, closed=False, across=3, crown=0.0, prof=None):
    """Strip of given width following a path on a surface."""
    P = np.asarray(P, float); N = norm(N)
    t = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else norm(np.gradient(P, axis=0))
    sd = norm(np.cross(N, t)); w = np.broadcast_to(np.asarray(width, float), (len(P),))
    k = np.linspace(-1, 1, across) if prof is None else np.asarray(prof)[:, 0]
    hgt = (crown * (1 - k ** 2)) if prof is None else np.asarray(prof)[:, 1]
    Q = P[:, None] + sd[:, None] * (k[None, :, None] * w[:, None, None] / 2) + N[:, None] * (off + hgt)[None, :, None]
    NN = np.repeat(N[:, None], len(k), 1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    if closed:
        Q = np.concatenate([Q, Q[:1]]); NN = np.concatenate([NN, NN[:1]]); s = np.r_[s, s[-1] + np.linalg.norm(P[0] - P[-1])]
    uv = np.stack([np.broadcast_to(k[None] * w.mean() / 2, Q.shape[:2]), -np.broadcast_to(s[:, None], Q.shape[:2])], -1)
    g = sheet(Q, False, ('n', NN), uv); g.meta.update(kind='ribbon', width=float(w.mean()), length=float(s[-1]))
    g.va['pu'] = uv[..., 0].ravel(); g.va['pv'] = -uv[..., 1].ravel()
    return g


def path_on(S, pts, n=40, closed=False, it=6, off=0.0):
    """Smooth path through 3D points, snapped to a surface."""
    S = surf(S); pts = np.asarray(pts, float)
    if closed:
        from scipy.interpolate import splprep, splev
        q = np.concatenate([pts, pts[:1]]); tck, _ = splprep(q.T, s=0, per=1); P = np.array(splev(np.linspace(0, 1, n, endpoint=False), tck)).T
    else: P = spline(pts, n) if len(pts) > 2 else np.linspace(pts[0], pts[1], n)
    for _ in range(it):
        P, N = S.near(P)
        if closed: P = ndimage.gaussian_filter1d(P, 1.0, axis=0, mode='wrap')
        else: P[1:-1] = ndimage.gaussian_filter1d(P, 1.0, axis=0, mode='nearest')[1:-1]
    P, N = S.near(P)
    N = norm(ndimage.gaussian_filter1d(N, 2, axis=0, mode='wrap' if closed else 'nearest'))
    return P + N * off, N


def strap(S, pts, width=0.03, off=0.004, n=48, closed=False, crown=0.001, **kw):
    P, N = path_on(S, pts, n, closed); return ribbon(P, N, width, off, closed, 3, crown, **kw)


# ------------------------------------------------------------------ bands around the body and limbs
def ring_pts(S, C, D, reach=0.4, fallback=0.1):
    """Outermost surface points seen from centres C along D."""
    d, t, p = surf(S).rays.far(C.reshape(-1, 3), D.reshape(-1, 3), reach)
    return d.reshape(C.shape[:-1])


def belt(S, F, y, h=0.04, off=0.004, n=72, rows=4, arc=None, tilt=0.0, smooth=2.0, stiff=True, crown=0.0):
    """Band around the torso at reference height y, or at absolute height (y,) in metres."""
    y0 = float(F.y(y)) if not isinstance(y, tuple) else y[0]
    closed = arc is None
    A = np.linspace(0, TAU, n, endpoint=False) if closed else np.linspace(arc[0], arc[1], n)
    vs = np.linspace(-0.5, 0.5, rows)
    AA, VV = np.meshgrid(A, vs)
    Y = y0 - VV * h - tilt * np.cos(AA)
    D = np.stack([np.sin(AA), 0 * AA, np.cos(AA)], -1); C = np.stack([0 * AA, Y, 0 * AA + F.zc], -1)
    R = ring_pts(S, C, D, 0.45)
    bad = ~np.isfinite(R)
    if bad.any(): R[bad] = F.torso.r(Y[bad], AA[bad]) + 0.01
    mode = 'wrap' if closed else 'nearest'
    if stiff: R = np.maximum(ndimage.gaussian_filter1d(ndimage.maximum_filter1d(R, 5, axis=1, mode=mode), smooth, axis=1, mode=mode), R - 0.002); R = np.maximum(R, R.max(0) - 0.006)
    else: R = ndimage.gaussian_filter1d(R, smooth, axis=1, mode=mode)
    R = R + off + crown * (1 - (VV * 2) ** 2)
    P = C + D * R[..., None]
    g = sheet(P, closed, C); g.meta.update(kind='band', ring=(A, R.mean(0), Y.mean(0)))
    g.va['pv'] = (VV.ravel() + 0.5) * h; g.va['pu'] = AA.ravel() * R.mean()
    g.at = lambda a, o=0.0, dv=0.0: (np.array([0, np.interp(a % TAU if closed else a, A, Y.mean(0), period=TAU if closed else None) + dv, F.zc]) + np.array([np.sin(a), 0, np.cos(a)]) * (np.interp(a % TAU if closed else a, A, R.mean(0), period=TAU if closed else None) + o), np.array([np.sin(a), 0, np.cos(a)]))
    return g


def limb_ring(S, F, name, t0, t1, off=0.004, n=32, rows=4, arc=None, smooth=1.5, stiff=False, prof=None, rmax=0.2):
    """Band around a limb between t0 and t1. prof(v)->extra radius."""
    tb = F.limb(name); closed = arc is None
    A = np.linspace(0, TAU, n, endpoint=False) if closed else np.linspace(arc[0], arc[1], n)
    vs = np.linspace(0, 1, rows); AA, VV = np.meshgrid(A, vs); T_ = lerp(t0, t1, VV)
    C = tb.centre(T_); D = tb.dir(T_, AA)
    R = ring_pts(S, C, D, rmax * F.s); bad = ~np.isfinite(R)
    if bad.any(): R[bad] = tb.r(T_[bad], AA[bad]) + 0.008
    mode = 'wrap' if closed else 'nearest'
    if stiff: R = np.broadcast_to(R.max(0), R.shape).copy() if stiff is True else np.maximum(R, ndimage.maximum_filter1d(R, 3, axis=0))
    R = ndimage.gaussian_filter(R, (0.7, smooth), mode=('nearest', mode)) + off
    if prof is not None: R = R + prof(VV)
    P = C + D * R[..., None]
    g = sheet(P, closed, C); g.meta.update(kind='band')
    L = abs(t1 - t0) * np.linalg.norm(tb.centre(1.0) - tb.centre(0.0))
    g.va['pv'] = VV.ravel() * L; g.va['pu'] = AA.ravel() * R.mean()
    return g


def edge_loop(g, near):
    l = loop_near(g, np.asarray(near, float)); return g.V[l]


def binding(g, near, width=0.02, off=0.003, n=64, rows=4):
    """Facing strip that follows an open edge of a shell inward (neckbands, hems, plackets on curved edges)."""
    l = loop_near(g, np.asarray(near, float)); S = surf(g)
    P = resample(g.V[l], n, True); P = ndimage.gaussian_filter1d(P, 1.2, axis=0, mode='wrap')
    inw = inward(g)[l]; tree = cKDTree(g.V[l]); I = inw[tree.query(P)[1]]
    I = norm(ndimage.gaussian_filter1d(I, 3, axis=0, mode='wrap'))
    rowsP = []
    for k in np.linspace(0, 1, rows):
        Q, N = S.near(P + I * width * k); rowsP.append(Q + N * off)
    Q = gsm(np.array(rowsP), 0.8, True, 1)
    _, N = S.near(Q)
    o = sheet(Q, True, ('n', N)); o.meta.update(kind='band'); o.va['pv'] = o.va['gv'] * width
    return o


# ------------------------------------------------------------------ collars
def neck_ring(F, g, n=64, gap=0.0):
    """Points of the neckline of shell g ordered by angle from centre front."""
    l = loop_near(g, F.nk['c']); P = g.V[l]
    h, x, z = neck_frame(F, P); a = np.arctan2(x, z)
    k = h > -0.2 * F.s
    if g.meta.get('open') is not None:
        # the collar runs between the tops of the two front edges
        ends = np.array([front_edge(F, g, sg, 8)[0][0] for sg in (1, -1)])
        eh, ex, ez = neck_frame(F, ends); ea = np.abs(np.arctan2(ex, ez)).max()
        k &= (np.abs(a) > ea + 0.03) & (np.hypot(x, z) < 0.14 * F.s)
        P = np.concatenate([P[k], ends]); h, x, z = neck_frame(F, P); a = np.arctan2(x, z); k = np.ones(len(P), bool)
        gap = max(gap, ea)
    P, a, h = P[k], a[k], h[k]
    o = np.argsort(a); P, a = P[o], a[o]
    A = np.linspace(gap, TAU - gap, n) if gap > 0 else np.linspace(0, TAU, n, endpoint=False)
    Aq = wrap(A)
    R = np.stack([np.interp(Aq, a, P[:, i], period=TAU) for i in range(3)], 1)
    if gap > 0:
        # fit a smooth curve so that the ends do not kink
        h, x, z = neck_frame(F, R); r = np.hypot(x, z); A2 = np.unwrap(Aq)
        M = np.stack([np.ones_like(A2), np.cos(A2), np.cos(2 * A2), np.sin(A2)], 1)
        fit = lambda y: M @ np.linalg.lstsq(M, y, rcond=None)[0]
        h2, r2 = fit(h), np.maximum(fit(r), r - 0.004)
        h2 = lerp(h2, h, 0.25); r2 = lerp(r2, r, 0.25)
        R = F.nk['c'] + F.nk['up'] * h2[:, None] + np.outer(r2 * np.sin(A2), [1, 0, 0]) + F.nk['f'] * (r2 * np.cos(A2))[:, None]
        return R, Aq
    return ndimage.gaussian_filter1d(R, 1.5, axis=0, mode='wrap'), Aq


def collar(F, g, stand=0.03, fall=0.045, gap=0.10, spread=0.5, point=0.0, n=64, lean=0.15, off=0.006, tip=0.0, roll=0.004, shape=None, lift=0.0, back=1.0, S=None, soft=0.0):
    """Shirt or jacket collar. stand: height of the band. fall: length of the turned-down leaf (0 = stand collar).
    point: extra leaf length at the front ends. spread: how far the leaf stands off."""
    s = F.s; nk = F.nk; up, f = nk['up'], nk['f']; closed = gap <= 0
    S = surf(S or g)
    B0, A = neck_ring(F, g, n, gap)
    h0, x0, z0 = neck_frame(F, B0)
    rad = np.stack([x0, z0], 1); r0 = np.linalg.norm(rad, axis=1); d2 = rad / r0[:, None]
    D = d2[:, :1] * np.array([1, 0, 0.]) + d2[:, 1:] * f
    u = np.linspace(0, 1, n); end = np.minimum(u, 1 - u) if not closed else np.ones(n)
    fr = np.maximum(np.cos(A), 0)
    # top of the stand follows a smoothed, levelled copy of the neckline, closer to the neck
    rn = 1 / np.sqrt((d2[:, 0] / (nk['rx'] + off + 0.006 * s)) ** 2 + (d2[:, 1] / (nk['rz'] + off + 0.008 * s)) ** 2)
    hs = stand * s * (1 - 0.25 * fr * (0 if closed else 1)) * np.ones(n)
    if fall == 0 and not closed: hs = hs * (1 - tip * ss(0.12, 0.0, end))
    htop = ndimage.gaussian_filter1d(h0, 6, mode='wrap' if closed else 'nearest')
    htop = np.maximum(htop, h0 - 0.01) + hs + lift * s
    rtop = np.minimum(r0, np.maximum(rn, r0 - lean * hs * 2 - 0.01)) if lean >= 0 else r0 - lean * hs * 3 * (1 - 0.5 * fr)
    # an open collar falls away from the throat at its ends
    if not closed and gap > 0.3: rtop = rtop + 0.010 * s * ss(0.3, 0.0, end)
    rtop = np.maximum(rtop, rn * 0.98)
    axisP = lambda hh, rr: nk['c'] + up * hh[:, None] + D * rr[:, None]
    if soft and not closed:
        # unfastened, the ends of a tall collar roll outward and down
        k = ss(0.28, 0.0, end) * soft
        rtop = rtop + 0.03 * s * k ** 1.5; htop = htop - 0.012 * s * k
    rows = []
    for t in np.linspace(0, 1, 8 if soft else 5):
        base = lerp(B0 - up * 0.004, axisP(htop, rtop), t ** (1.4 if soft else 0.9))
        rows.append(base + D * (np.sin(t * np.pi) * (0.002 + 0.003 * soft)))
    nstand = len(rows)
    if fall > 0:
        top = rows[-1]
        L = fall * s * (back + (1 - back) * fr) * np.ones(n)
        if not closed: L = L * (1 + point * ss(0.22, 0.0, end) ** 1.5)
        if shape is not None: L = L * shape(A, end)
        for t in np.linspace(0, 1, 9)[1:]:
            o = roll * np.sin(min(t * 3, 1) * np.pi / 2) + roll * 0.5
            out = o + L * spread * t ** 1.3 * (0.6 + 0.6 * fr)
            dn = L * t * (1 - 0.35 * spread) - roll * np.sin(min(t * 3, 1) * np.pi) 
            q = top + D * out[:, None] - up * dn[:, None]
            if not closed and point: q = q + f * (0.02 * s * point * ss(0.15, 0, end) * t)[:, None]
            rows.append(q)
    P = np.array(rows)
    if fall > 0:
        # keep the leaf off the shoulders
        for _ in range(3):
            Q, N = S.near(P[nstand + 1:]); d = ((P[nstand + 1:] - Q) * N).sum(-1)
            need = np.maximum(0.006 + 0.004 * np.linspace(0, 1, len(Q))[:, None] - d, 0)
            P[nstand + 1:] += gsm(N * need[..., None], 1.0, closed)
        P[nstand:] = gsm(P[nstand:], 0.7, closed)
    # keep clear of the neck and jaw, pushing radially so nothing folds over
    D3 = np.repeat(D[None], nstand, 0)
    for _ in range(4):
        need = np.maximum(0.006 * s + 0.003 - F.sdf.d(P[1:nstand]), 0)
        need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 3, mode=('nearest', 'wrap' if closed else 'nearest')), 1.0, mode=('nearest', 'wrap' if closed else 'nearest'))
        P[1:nstand] += D3[1:] * need[..., None]
    c = sheet(P, closed, nk['c'] + up * ((P - nk['c']) @ up)[..., None])
    # orientation check on the stand only
    k = c.V[c.T].mean(1); fn = fnormals(c.V, c.T); rr = k - nk['c']; rr -= np.outer(rr @ up, up)
    first = (c.va['gv'][c.T[:, 0]] < 3 / len(P))
    if ((fn[first] * rr[first]).sum() < 0) != (fall > 0): c.flip()
    c.meta.update(kind='collar')
    W = surf(g).weights(c.V); 
    for b in ('neck', 'head'):
        W[:, B['chest2']] += W[:, B[b]] * 0.7; W[:, B[b]] *= 0.3
    c.W = smooth(W, c.A, 4)
    return c


def neckline_path(F, g, n=72, gap=0.0):
    """The neckline of shell g as a smooth path lying on its edge, from the left front round the back.
    Returns points and their angles in the neck frame."""
    l = loop_near(g, F.nk['c']); P = g.V[l]
    h, x, z = neck_frame(F, P); a = np.arctan2(x, z) % TAU
    k = (h > -0.2 * F.s) & (np.hypot(x, z) < 0.16 * F.s)
    if g.meta.get('open') is not None:
        ends = np.array([front_edge(F, g, sg, 8)[0][0] for sg in (1, -1)])
        _, ex, ez = neck_frame(F, ends); ea = np.arctan2(ex, ez) % TAU
        k &= (a > ea[0] + 0.04) & (a < ea[1] - 0.04) & ~on_front_edge(F, g, P)
        P, a = np.concatenate([P[k], ends]), np.concatenate([a[k], ea]); a0, a1 = ea
    else:
        P, a = P[k], a[k]; a0, a1 = gap, TAU - gap
    o = np.argsort(a); P, a = P[o], a[o]
    A = np.linspace(a0, a1, n)
    per = None if g.meta.get('open') is not None else TAU
    R = np.stack([np.interp(A, a, P[:, i], period=per) for i in range(3)], 1)
    Q = ndimage.gaussian_filter1d(R, 3, axis=0, mode='nearest')
    u = np.linspace(0, 1, n); keep = ss(0.12, 0.0, np.minimum(u, 1 - u))[:, None]   # the ends stay on the front edges
    return lerp(Q, R, keep), A


def soft_collar(F, g, stand=0.03, fall=0.06, point=0.5, roll=0.006, spread=0.0, n=72, gap=0.05, lean=0.2, open_=0.0, seed=0, wave=1.0, reach=0.0, S=None):
    """A turned collar that lies on the shoulders like cloth. stand: rise before the fold. fall: length of the leaf.
    point: extra leaf at the front ends. open_: 0..1 lets the ends fall open and outward. reach: how far the
    points swing forward over the chest. fall=0 gives a stand collar."""
    s = F.s; nk = F.nk; up, f = nk['up'], nk['f']
    S = surf(S or g)
    B0, A = neckline_path(F, g, n, gap)
    h0, x0, z0 = neck_frame(F, B0); r0 = np.hypot(x0, z0)
    D = (x0 / r0)[:, None] * np.array([1, 0, 0.]) + (z0 / r0)[:, None] * f
    u = np.linspace(0, 1, n); end = np.minimum(u, 1 - u)
    fr = np.maximum(np.cos(A), 0); tipk = ss(0.3, 0.0, end)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 4)
    wob = (np.sin(A * 3 + ph[0]) * 0.6 + np.sin(A * 7 + ph[1]) * 0.4) * wave
    # the fold line is a fair curve above the neckline
    hs = stand * s * (1 - 0.45 * tipk * (0.5 + open_)) * (1 + 0.06 * wob)
    hsm = ndimage.gaussian_filter1d(h0, 5, mode='nearest')
    htop = np.maximum(hsm, h0 - 0.006) + hs
    rn = 1 / np.sqrt(((x0 / r0) / (nk['rx'] + 0.012 * s)) ** 2 + ((z0 / r0) / (nk['rz'] + 0.014 * s)) ** 2)
    rtop = np.maximum(r0 - lean * hs, np.minimum(rn, r0)) + 0.012 * s * open_ * tipk
    at = lambda hh, rr: nk['c'] + up * hh[:, None] + D * rr[:, None]
    T0 = at(htop, rtop)
    rows = []
    ns = 5
    for t in np.linspace(0, 1, ns):
        rows.append(lerp(B0 - up * 0.006 * s, T0, t) - D * (np.sin(t * np.pi) * 0.002 * s))
    if fall > 0:
        L = fall * s * (1 + point * tipk ** 1.6) * (1 + 0.05 * wob)
        rr = roll * s
        # direction the leaf travels: outward and down, swinging forward at the points
        out = norm(D + f * (reach * tipk)[:, None] * 0.8 - np.array([0, 1.0, 0]) * (reach * tipk * 0.3)[:, None])
        for a_ in np.linspace(0, 1, 4)[1:]:
            th = a_ * np.pi * 0.75
            rows.append(T0 + out * (rr * (1 - np.cos(th))) + up * (rr * np.sin(th)))
        start = rows[-1]; n0 = len(rows)
        nl = 8
        # walk the leaf down over the shoulders, keeping its length
        lift = 0.006 * s + 0.002 * s * (0.5 + 0.5 * wob) + 0.005 * s * tipk * open_
        cur = start.copy(); dirn = norm(out * (0.8 + spread) - up * 0.6)
        leaf = []
        for i in range(nl):
            t = (i + 1) / nl; step = (L / nl)[:, None]
            nxt = cur + dirn * step
            q, N = S.near(nxt)
            # drawn toward the body more as it goes
            tgt = q + N * (lift * (1 + 1.5 * (1 - t) ** 2))[:, None]
            nxt = lerp(nxt, tgt, min(1.0, 0.35 + t))
            nxt = ndimage.gaussian_filter1d(nxt, 1.0, axis=0, mode='nearest')
            dirn = norm(nxt - cur); cur = cur + dirn * step
            dirn = norm(dirn * 0.5 + norm(out * 0.6 - up) * 0.5)
            leaf.append(cur)
        P = np.array(rows + leaf)
        for _ in range(4):
            Q, N = S.near(P[n0:]); d = ((P[n0:] - Q) * N).sum(-1)
            need = np.maximum(0.0055 * s - d, 0)
            P[n0:] += gsm(N * need[..., None], 1.0)
        P[ns:] = gsm(P[ns:], 0.7)
    else:
        P = np.array(rows)
    # clear the neck
    for _ in range(3):
        need = np.maximum(0.008 * s - F.sdf.d(P[1:ns]), 0)
        need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 3, mode='nearest'), 1.0, mode='nearest')
        P[1:ns] += D[None] * need[..., None]
    # metric UVs
    du = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    c = grid(P, False, uv=np.stack([du - du[:, -1:] / 2, -dv], -1))
    k = c.V[c.T].mean(1); fn = fnormals(c.V, c.T); rad = k - nk['c']; rad -= np.outer(rad @ up, up)
    first = c.T.max(1) < ns * n
    if ((fn[first] * rad[first]).sum() < 0) != (fall > 0): c.flip()   # the visible face of a turned leaf is the inside of the stand
    c.meta.update(kind='collar'); c.va['pu'] = du.ravel(); c.va['pv'] = (dv[-1] - dv).ravel()   # pv: distance from the free edge
    W = surf(g).weights(c.V)
    for b in ('neck', 'head'):
        W[:, B['chest2']] += W[:, B[b]] * 0.7; W[:, B[b]] *= 0.3
    c.W = smooth(W, c.A, 4)
    return c


# ------------------------------------------------------------------ hardware
def place(g, p, n, up=(0, 1, 0), spin=0.0):
    """Move a part modelled in local space (z out of the surface, y up) onto point p with normal n."""
    z = norm(n); up = np.asarray(up, float)
    if abs(z @ norm(up)) > 0.98: up = np.array([1.0, 0, 0]) if abs(z[0]) < 0.9 else np.array([0, 0, 1.0])
    x = norm(np.cross(up, z)); y = np.cross(z, x)
    if spin: x, y = x * np.cos(spin) + y * np.sin(spin), y * np.cos(spin) - x * np.sin(spin)
    return g.moved(p, np.stack([x, y, z], 1))


def lathe(prof, n=16):
    """Revolve [(r, z), ...] about local z."""
    prof = np.asarray(prof, float); a = np.linspace(0, TAU, n, endpoint=False)
    P = np.stack([prof[:, :1] * np.cos(a), prof[:, :1] * np.sin(a), np.repeat(prof[:, 1:], n, 1)], -1)
    g = grid(P, True)
    c = g.V[g.T].mean(1); fn = fnormals(g.V, g.T)
    score = (fn * norm(c - [0, 0, prof[:, 1].min() - 1e-3])).sum()
    if score < 0: g.flip()
    return g


def button(r=0.008, kind='flat', n=12):
    if kind == 'flat': prof = [(r, -0.001), (r, r * 0.22), (r * 0.85, r * 0.3), (r * 0.7, r * 0.2), (r * 0.05, r * 0.2)]
    elif kind == 'dome': prof = [(r, -0.001), (r, r * 0.15)] + [(r * np.cos(a), r * 0.15 + r * 0.6 * np.sin(a)) for a in np.linspace(0.4, 1.5, 4)]
    elif kind == 'snap': prof = [(r, -0.001), (r, r * 0.2), (r * 0.8, r * 0.35), (r * 0.05, r * 0.4)]
    elif kind == 'rivet': prof = [(r, -0.0005)] + [(r * np.cos(a), r * 0.55 * np.sin(a)) for a in np.linspace(0.5, 1.5, 3)]
    elif kind == 'stud': prof = [(r, -0.001), (r, r * 0.2), (r * 0.1, r * 0.9)]
    g = lathe(prof, n); g.UV = g.V[g.T][..., :2].copy(); g.meta['kind'] = 'hard'; return g


def buttons(M, pts, r=0.008, kind='flat', off=0.0, n=12):
    pts = np.asarray(pts, float); P, N = M(pts[:, 0], pts[:, 1], off)
    b = button(r, kind, n); out = [place(b, p, q) for p, q in zip(P, N)]
    for i, o in enumerate(out): o.UV = o.UV + [i * 0.05, 0]
    g = merge(out); g.meta['kind'] = 'hard'; return g


def studs(P, N, r=0.004, kind='rivet', n=8):
    b = button(r, kind, n); out = []
    for i, (p, q) in enumerate(zip(P, N)):
        o = place(b, p, q); o.UV = o.UV + [(i % 16) * r * 3, (i // 16) * r * 3]; out.append(o)
    g = merge(out); g.meta['kind'] = 'hard'; return g


def box(w, h, d, r=0.003, n=2):
    """Rounded box in local space sitting on z=0."""
    g = rbox(np.array([0, 0, d / 2]), (w, h, d), r, n); g.meta['kind'] = 'hard'; return g


def frame_ring(w, h, t=0.004, d=0.004, r=0.006, n=5, bar=False):
    """Buckle frame in local space."""
    o = rrect(w, h, r, n) + [0, h / 2]
    path = np.c_[o, np.full(len(o), d / 2)]
    g = tube(resample(path, 40, True), t / 2 * 1.2, 6, closed=True, up=(0, 0, 1))
    if bar: g = g + tube(np.array([[0, -h / 2, d / 2], [0, h / 2, d / 2]]), t / 2, 6)
    g.meta['kind'] = 'hard'; return g


def buckle(w=0.05, h=0.045, t=0.005):
    g = frame_ring(w, h, t, t, 0.008)
    prong = tube(np.array([[-w / 2, 0, t * 0.6], [0, 0, t * 1.1], [w / 2 + 0.002, 0, t * 0.7]]), t * 0.4, 6)
    o = merge([g, prong]); o.meta['kind'] = 'hard'; return o


def torus(R, r, n=20, m=8, arc=TAU):
    a = np.linspace(0, arc, n, endpoint=arc < TAU)
    return tube(np.stack([R * np.cos(a), R * np.sin(a), 0 * a], 1), r, m, closed=arc >= TAU, up=(0, 0, 1))


def cord(P, r=0.004, n=8, closed=False, twist=0.0):
    g = tube(np.asarray(P, float), r, n, closed)
    g.meta['kind'] = 'cord'; return g


def zipper(P, N, width=0.008, off=0.002):
    """Zip tape; teeth are painted."""
    g = ribbon(P, N, width, off, False, 3, 0.001); g.meta['zip'] = True; return g


def paint_zip(t):
    u, v = t.attr('pu'), t.attr('pv'); w = t.g.meta['width']
    teeth = (np.abs(u) < w * 0.32) * (0.5 + 0.5 * np.sin(v * TAU / 0.004 + np.sign(u) * 1.5))
    t.h = t.h + teeth * 0.0012; t.mix = np.clip(teeth * 1.5, 0, 1) * (np.abs(u) < w * 0.32); t.shade = t.shade * (0.7 + 0.3 * (np.abs(u) > w * 0.32))


def on_front_edge(F, g, P):
    w = curve(g.meta.get('open') or 0.0, F.yref(P[:, 1])) * F.s
    e = np.abs(P[:, 0]) - w
    return (P[:, 2] > F.zc - 0.05) & (e < 0.02 * F.s) & (neckline(F, P, **g.meta.get('neck', {})) > e - 0.002) & (P[:, 1] > F.y(g.meta.get('hem', 0.9)) + 0.004)


def front_edge(F, g, sg, n=60, top=0.0, bottom=0.0):
    """Path down one front edge of an open top, ordered top to bottom. Returns (P, N, inward)."""
    best = None
    for l in loops(g.T):
        P = g.V[l]; k = (P[:, 0] * sg > 0) & on_front_edge(F, g, P)
        if k.sum() > 3 and (best is None or k.sum() > best[1].sum()): best = (l, k)
    l, k = best; st = np.argmin(k); l, k = np.roll(l, -st), np.roll(k, -st)
    # longest contiguous run
    k = ndimage.binary_closing(np.r_[k, [False] * 6], np.ones(5))[:len(k)] | k
    b = np.flatnonzero(np.diff(np.r_[0, k.astype(int), 0])); runs = b.reshape(-1, 2); i0, i1 = runs[np.argmax(runs[:, 1] - runs[:, 0])]
    l = l[i0:i1]
    if g.V[l[0], 1] < g.V[l[-1], 1]: l = l[::-1]
    P = resample(g.V[l], max(n, 80), False); ends = P[[0, -1]].copy()
    P = ndimage.gaussian_filter1d(P, 2.5, axis=0, mode='nearest')
    u = np.linspace(0, 1, len(P)); P = P + (ends[0] - P[0]) * ss(0.1, 0, u)[:, None] + (ends[1] - P[-1]) * ss(0.9, 1, u)[:, None]
    P = resample(P, n, False)
    S = surf(g); P, N = S.near(P); N = norm(ndimage.gaussian_filter1d(N, max(n / 14, 0.5), axis=0, mode='nearest'))
    if top or bottom:
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(top, L[-1] - bottom, n)
        P = np.stack([np.interp(t, L, P[:, i]) for i in range(3)], 1); N = norm(np.stack([np.interp(t, L, N[:, i]) for i in range(3)], 1))
    T = norm(np.gradient(P, axis=0)); I = norm(np.cross(N, T))
    if (I[:, 0] * sg).mean() < 0: I = -I
    return P, N, I


def facing(g, P, N, I, width=0.035, off=0.003, start=0.0, rows=4):
    """Strip lying on shell g beside path P, running inward along I."""
    S = surf(g); width = np.broadcast_to(np.asarray(width, float), (len(P),))
    Q = []
    for t in np.linspace(0, 1, rows):
        q, n = S.near(P + I * (start + width * t)[:, None]); Q.append(q + N * off)
    Q = gsm(np.array(Q), 0.8, False, 1)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    uv = np.stack([np.broadcast_to(L, Q.shape[:2]), -np.linspace(0, 1, rows)[:, None] * width[None]], -1)
    o = sheet(Q, False, ('n', np.repeat(N[None], rows, 0)), uv); o.meta.update(kind='band')
    o.va['pu'] = uv[..., 0].ravel(); o.va['pv'] = -uv[..., 1].ravel()
    return o
