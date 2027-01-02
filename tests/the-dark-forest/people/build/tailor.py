"""Pattern pieces: necklines, skirts and coat tails, collars, lapels, belts, straps.
Adapted from tests/the-matrix/cast/build/tailor.py."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from garment import *
from rig import *
from geo import norm, frame, align, swing, rot


# ------------------------------------------------------------------ region fields (positive inside)
def neckline(F, C, front=0.02, back=0.0, width=0.0, v=0.0, rise=0.0, vw=None):
    """Field >0 outside the neck opening. front/back: extra drop; width: extra opening; v: V-cut depth; rise: up the neck."""
    P = np.stack([C['x'], C['y'], C['z']], 1); h, th, x, z = F.neck_coords(P); n = F.nk; s = F.s
    fr = ss(-0.03, 0.04, z)
    rx = n['rx'] + 0.012 * s + width * s; rz = n['rz'] + 0.012 * s + width * s
    e = np.sqrt((x / rx) ** 2 + (z / rz) ** 2)
    radial = (e - 1) * rx
    drop = lerp(back, front, fr) * s
    q = np.clip(np.abs(x) / rx, 0, 1)
    c = rise * s - drop * np.sqrt(np.maximum(1 - q ** 2 * 0.9, 0))
    f = np.maximum(c - h, radial)
    if width > 0 or drop.max() > 0.03:
        # wide openings follow the shoulders down
        f = np.maximum(c - h - (width * s) * 0.5, radial)
    if v > 0:
        w = (vw or n['rx'] * 0.95) if vw is None else vw * s
        depth = v * s
        vf = np.abs(x) - w * np.clip((h + depth) / depth, 0, 1.5)
        vf = np.maximum(vf, -(h + depth))
        f = np.minimum(f, np.where(z > 0.0, vf, 1.0))
    return np.where(C['arm'] > 0.5, 1.0, f)


def sleeves(C, t):
    """Keep arm up to t (0 shoulder, 1 elbow, 2 wrist)."""
    return np.where(C['arm'] > 0.3, (t - C['ta']) * 0.28, 1.0)


def sleeveless(F, C, inset=0.0):
    sx = F.J['upperArmL'][0]
    lim = sx - 0.03 * F.s - inset + np.maximum(F.y(1.36) - C['y'], 0) ** 2 * 12
    return np.where(C['arm'] > 0.7, -0.1, lim - C['ax'])


def above(F, C, y): return np.where(C['arm'] > 0.5, 1.0, C['y'] - F.y(y))
def below(F, C, y): return np.where(C['arm'] > 0.5, -1.0, F.y(y) - C['y'])
def both(*f): return np.minimum.reduce(f)


def top_field(F, hem=0.95, sleeve=1.95, **neck):
    return lambda C: both(neckline(F, C, **neck), sleeves(C, sleeve) if sleeve > 0 else sleeveless(F, C, -sleeve), above(F, C, hem))


def legs_field(F, waist=1.02, length=1.95):
    return lambda C: both(below(F, C, waist), np.where(C['leg'] > 0.3, (length - C['tl']) * 0.42, 1.0), 0.3 - C['arm'])


# ------------------------------------------------------------------ skirts
def profile(F, ys, nth=72, zc=0.0, extra=None):
    """Max radius of the body per height and angle (arms excluded)."""
    P = F.mV[(F.C['arm'] < 0.2) & (F.C['ax'] < 0.3 * F.s)]
    if extra is not None: P = np.concatenate([P, extra])
    th = np.arctan2(P[:, 0], P[:, 2] - zc); r = np.hypot(P[:, 0], P[:, 2] - zc)
    out = np.zeros((len(ys), nth)); ang = np.linspace(-np.pi, np.pi, nth, endpoint=False)
    for i, y in enumerate(ys):
        k = np.abs(P[:, 1] - y) < 0.025
        if k.sum() < 8: out[i] = out[i - 1] if i else 0.15; continue
        # convex hull radius per direction
        from scipy.spatial import ConvexHull
        Q = np.stack([P[k, 0], P[k, 2] - zc], 1); hull = Q[ConvexHull(Q).vertices]
        d = np.stack([np.sin(ang), np.cos(ang)], 1)
        a, b = hull, np.roll(hull, -1, 0); e = b - a
        # ray-segment intersection
        den = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]
        t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
        u = (a[None, :, 0] * d[:, None, 1] - a[None, :, 1] * d[:, None, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
        ok = (u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0)
        out[i] = np.where(ok, t, 0).max(1)
    return ang, out


def skirt(F, top, bottom, ease=0.02, flare=0.12, gap=0.0, gap_top=0.0, rows=18, cols=56, folds=9, famp=0.012, seed=0, zc=0.0, fall=0.0,
          extra=None, shape=None, arc=None, thick=0.005, sim=(7, 14), stiff_rows=1, follow=0.5, slit=None, join=None, hemline=None, **clothp):
    """Hanging skirt / coat tail. gap: half-angle (rad) of the front opening at the hem. Returns (G, cloth)."""
    y0, y1 = F.y(top), F.y(bottom)
    v = np.linspace(0, 1, rows); ys = lerp(y0, y1, v ** 1.0)
    ang, R = profile(F, ys, 72, zc, extra)
    R = R + ease
    if join is not None:
        # start exactly on the lower edge of the upper garment
        Q = join[np.abs(join[:, 1] - y0) < 0.03]; qt = np.arctan2(Q[:, 0], Q[:, 2] - zc); qr = np.hypot(Q[:, 0], Q[:, 2] - zc)
        o = np.argsort(qt); jr = np.interp(ang, qt[o], qr[o], period=2 * np.pi)
        jr = ndimage.gaussian_filter1d(jr, 1.0, mode='wrap')
        R[0] = jr - 0.003
        for i in range(1, rows): R[i] = np.maximum(lerp(jr, R[i], ss(0.0, 0.25, v[i])), R[i] - ease * (1 - ss(0, 0.2, v[i])))
    # cloth never tucks back in below the hips
    for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1] - fall * (ys[i - 1] - ys[i]))
    R0 = R[0].copy()
    R = ndimage.gaussian_filter1d(R, 2, axis=1, mode='wrap'); R = ndimage.gaussian_filter1d(R, 1, axis=0, mode='nearest')
    if join is not None: R[0] = R0
    closed = gap <= 0 and gap_top <= 0 and arc is None
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 4)
    def radius(th, vv):
        a = ((th + np.pi) / (2 * np.pi) * 72) % 72; i = vv * (rows - 1)
        return ndimage.map_coordinates(np.concatenate([R, R[:, :1]], 1), [np.broadcast_to(i, np.shape(th)), a], order=1, mode='nearest')
    def theta(u, vv):
        if arc is not None: return lerp(arc[0], arc[1], u)
        if closed: return u * 2 * np.pi
        g = lerp(gap_top, gap, vv ** 0.8); return g + u * (2 * np.pi - 2 * g)
    def point(u, vv, fold=True):
        th = theta(u, vv); r = radius(th, vv) + flare * F.s * vv ** 1.3 * (shape(th, vv) if shape else 1)
        if fold:
            tw = th + 0.25 * np.sin(th * 2 + ph[3])
            r = r + famp * vv ** 1.2 * (np.sin(tw * folds + ph[0] + vv * 1.5) * 0.6 + np.sin(tw * round(folds * 0.6) + ph[1] - vv * 2) * 0.5 + np.sin(th * 3 + ph[2]) * 0.6)
        y = lerp(y0, y1, vv)
        if hemline is not None: y = y + hemline(th) * vv
        return np.stack([r * np.sin(th), y + 0 * th, zc + r * np.cos(th)], -1)
    U, Vv = np.meshgrid(np.linspace(0, 1, cols, endpoint=not closed), v)
    P = point(U, Vv)
    g = grid(P, closed, wrap_u=None); g = orient(g, np.stack([np.zeros(len(g.V)), g.V[:, 1], np.full(len(g.V), zc)], 1))
    g.va['cu'] = g.va['gu'].copy(); g.va['cv'] = g.va['gv'].copy(); g.va['cw'] = np.ones(len(g.V))
    # simulation grid
    sr, sc = sim
    su, sv = np.meshgrid(np.linspace(0, 1, sc, endpoint=not closed), np.linspace(0, 1, sr))
    SP = point(su, sv, False)
    W = np.zeros((sr, sc, NBONE))
    for i in range(sr):
        for j in range(sc):
            x, z = SP[i, j, 0], SP[i, j, 2] - zc; t = sv[i, j]
            lw = follow * ss(0.0, 0.45, t) * (1.0 if z > -0.02 else 0.75)
            side_ = np.clip(0.5 + x / 0.16, 0, 1)
            shin = ss(F.J['shinL'][1] + 0.1, F.J['shinL'][1] - 0.15, SP[i, j, 1]) * 0.6
            for s, k in (('L', side_), ('R', 1 - side_)):
                W[i, j, BI['thigh' + s]] = lw * k * (1 - shin); W[i, j, BI['shin' + s]] = lw * k * shin
            W[i, j, BI['hips']] = 1 - lw
    free = np.clip((np.arange(sr) - stiff_rows + 1) / max(1, (sr - stiff_rows) * 0.6), 0, 1)[:, None] * np.ones((1, sc))
    free[:stiff_rows] = 0
    cloth = dict(P=SP, W=W, free=free, closed=bool(closed), collide=['thigh', 'shin', 'hips'], **clothp)
    if slit is not None and closed: cloth['gaps'] = [int(round(a / (2 * np.pi) * sc)) % sc for a in slit]; cloth['gapFrom'] = 2
    # fallback weights on the render mesh
    g.W = np.zeros((len(g.V), NBONE)); g.W[:, BI['hips']] = 1
    if thick: g = hem(g, thick, 0.02, sel=g.va['gv'] > 0.01)
    g.point = point
    return g, cloth


# ------------------------------------------------------------------ trims
def loop_near(g, p):
    ls = loops(g.T); return min(ls, key=lambda l: np.linalg.norm(g.V[l].mean(0) - p))


def resample(P, n, closed=True):
    Q = np.concatenate([P, P[:1]]) if closed else P
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n, endpoint=not closed)
    return np.stack([np.interp(t, s, Q[:, i]) for i in range(3)], 1)


def band(F, y, h=0.04, ease=0.012, thick=0.005, n=48, slot=0, extra=None, zc=0.0, arc=None, tilt=0.0):
    """Belt around the body at reference height y."""
    yy = F.y(y); ys = np.array([yy + h / 2, yy, yy - h / 2])
    ang, R = profile(F, ys, 72, zc, extra); R = ndimage.gaussian_filter1d(R.max(0), 1.5, mode='wrap')
    closed = arc is None
    T = np.linspace(0, 2 * np.pi, n, endpoint=False) if closed else np.linspace(arc[0], arc[1], n)
    r = np.interp((T + np.pi) % (2 * np.pi) - np.pi, ang, R, period=2 * np.pi) + ease
    P = np.array([np.stack([r * np.sin(T), yy + dy + tilt * np.cos(T) + 0 * T, zc + r * np.cos(T)], 1) for dy in (h / 2, 0, -h / 2)])
    g = orient(grid(P, closed, slot=slot), np.stack([0 * P[..., 0].ravel(), P[..., 1].ravel(), np.full(P.size // 3, zc)], 1))
    g = solidify(g, thick) if thick else g
    g.W = F.weights(g.V); return g


def limb_band(F, s, limb, t, h=0.04, ease=0.01, thick=0.004, n=20, slot=0):
    """Strap around an arm or leg at parameter t."""
    a, b, c = [F.J[k + s] for k in (('upperArm', 'foreArm', 'hand') if limb == 'arm' else ('thigh', 'shin', 'foot'))]
    p0, p1, u = (a, b, t) if t < 1 else (b, c, t - 1)
    ax = norm(p1 - p0); cen = lerp(p0, p1, u)
    key, m = ('ta', F.C['arm']) if limb == 'arm' else ('tl', F.C['leg'])
    k = (np.abs(F.C[key] - t) < 0.06) & (m > 0.5) & ((F.mV[:, 0] > 0) == (s == 'L'))
    Q = F.mV[k] - cen; Q -= np.outer(Q @ ax, ax); 
    f1 = norm(np.cross(ax, [0, 0, 1.])); f2 = np.cross(ax, f1)
    qa = np.arctan2(Q @ f2, Q @ f1); qr = np.linalg.norm(Q, axis=1)
    T = np.linspace(-np.pi, np.pi, n, endpoint=False)
    r = np.array([qr[np.abs((qa - q + np.pi) % (2 * np.pi) - np.pi) < 0.5].max(initial=0.03) for q in T])
    r = ndimage.gaussian_filter1d(r, 1, mode='wrap') + ease
    D = np.cos(T)[:, None] * f1 + np.sin(T)[:, None] * f2
    P = np.array([cen + ax * o + D * r[:, None] for o in (-h / 2, 0, h / 2)])
    g = orient(grid(P, True, slot=slot), cen); g = solidify(g, thick) if thick else g
    g.W = F.weights(g.V); return g


def on_surface(S, pts, off=0.005, dirn=(0, 0, -1.0)):
    """Project points onto a surface along dirn by rasterising a depth map."""
    pts = np.asarray(pts, float); d = norm(np.asarray(dirn, float))
    if pts.shape[1] == 2: pts = np.concatenate([pts, np.zeros((len(pts), 1))], 1)
    key = tuple(np.round(d, 3)); cache = S.__dict__.setdefault('_dm', {})
    if key not in cache:
        Fm = frame(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0]); Q = S.V @ Fm
        lo = Q[:, 1:].min(0) - 0.01; ext = (Q[:, 1:].max(0) - lo).max() + 0.01; R = 512
        tid, bw, zb = raster(np.stack([(Q[:, 1] - lo[0]) / ext * R, (Q[:, 2] - lo[1]) / ext * R, Q[:, 0]], 1), S.T, R, R)
        cov = tid >= 0; _, ind = ndimage.distance_transform_edt(~cov, return_indices=True)
        cache[key] = (Fm, lo, ext, R, tid[ind[0], ind[1]], bw[ind[0], ind[1]], zb[ind[0], ind[1]])
    Fm, lo, ext, R, tid, bw, zb = cache[key]
    Q = pts @ Fm; ij = np.clip(((Q[:, 1:] - lo) / ext * R).astype(int), 0, R - 1)
    t = tid[ij[:, 1], ij[:, 0]]; w = bw[ij[:, 1], ij[:, 0]]
    n = norm(S.interp(S.N, t, w)); n = np.where(((n @ d) > 0)[:, None], -n, n)
    q = np.stack([zb[ij[:, 1], ij[:, 0]], Q[:, 1], Q[:, 2]], 1) @ Fm.T
    return q + n * np.reshape(off, (-1, 1)), n


def patch(S, outline_fn, nu=8, nv=8, off=0.006, thick=0.004, dirn=(0, 0, -1.0), slot=0, F=None, src=None, lift=None):
    """A panel laid over surface S. outline_fn(u,v)->(x,y) in the projection plane."""
    U, V = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    q = np.stack(outline_fn(U, V), -1).reshape(-1, 2)
    d = norm(dirn)
    if abs(d[2]) > 0.5: P3 = np.stack([q[:, 0], q[:, 1], 0 * q[:, 0]], 1)
    else: P3 = np.stack([0 * q[:, 0], q[:, 1], q[:, 0]], 1)
    o = off + (lift(U, V).ravel() if lift else 0 * q[:, 0])
    # only faces turned toward the viewer, so points over an opening do not fall through to the far side
    facing = (S.FN @ d) < -0.1
    Sf = Surface(S.V, S.T[facing]) if facing.sum() > 10 else S
    P, N = on_surface(Sf, P3, 0.0, d)
    dep = (P @ d).reshape(nv, nu)
    med = ndimage.median_filter(dep, 3, mode='nearest')
    dep = np.where(dep > med + 0.02, med, dep)
    dep = ndimage.gaussian_filter(dep, 0.8, mode='nearest').ravel()
    P = (P3 - d * (P3 @ d)[:, None] + d * (dep - o)[:, None]).reshape(nv, nu, 3)
    for _ in range(2): P[1:-1, 1:-1] = (P[1:-1, 1:-1] * 2 + P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) / 6
    g = grid(P, slot=slot)
    if (fnormals(g.V, g.T) @ d).mean() > 0: g.flip()
    if thick: g = solidify(g, thick)
    if src is not None: g.W = src.W[cKDTree(src.V).query(g.V)[1]]
    elif F is not None: g.W = F.weights(g.V)
    return g


def strap(S, pts, width=0.03, off=0.006, thick=0.004, n=24, slot=0, src=None, F=None, closed=False):
    """Ribbon following a 3D path snapped to surface S."""
    P = resample(np.asarray(pts, float), n, closed) if len(pts) > 8 else (spline(pts, n) if not closed else resample(np.asarray(pts, float), n, True))
    for _ in range(4):
        ti, bw, _ = S.closest(P); q = S.point(ti, bw); N = norm(S.interp(S.N, ti, bw)); P = q + N * off
        if closed: P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        else: P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
    t = norm(np.gradient(P, axis=0)); sd = norm(np.cross(t, N))
    rows = np.stack([P - sd * width / 2, P + N * 0.001, P + sd * width / 2], 1)
    if closed: rows = np.concatenate([rows, rows[:1]]); N2 = np.concatenate([N, N[:1]])
    else: N2 = N
    g = grid(rows, slot=slot)
    if (g.N * np.repeat(N2, 3, 0)).sum() < 0: g.flip()
    if thick: g = solidify(g, thick)
    if src is not None: g.W = src.W[cKDTree(src.V).query(g.V)[1]]
    elif F is not None: g.W = F.weights(g.V)
    return g


def attach(g, src=None, F=None, bone=None):
    """Give a small rigid piece uniform weights."""
    if bone is not None: w = np.zeros(NBONE); w[BI[bone]] = 1
    elif src is not None: w = src.W[cKDTree(src.V).query(g.V.mean(0))[1]]
    else: w = F.weights(g.V.mean(0)[None])[0]
    g.W = np.tile(w, (len(g.V), 1)); return g


def surf(g): return Surface(g.V, g.T)


def buttons(src, pts, r=0.008, slot=1, dirn=(0, 0, -1.0), off=0.002):
    S = surf(src); P, N = on_surface(S, np.asarray(pts, float), off, dirn); out = []
    for p, n in zip(P, N):
        R = frame(n, [0, 1, 0])  # x axis along n
        b = ellipsoid(p, np.array([r * 0.35, r, r]), 10, 5, R, slot); out.append(attach(b, src))
    return merge(out)


def neck_base(F, g, n=40, gap=0.0, hmax=0.0):
    """Resampled neckline of garment g by angle around the neck (0 = front)."""
    be = np.unique(boundary_edges(g.T)); P = g.V[be]
    h, th, x, z = F.neck_coords(P)
    k = (np.hypot(x, z) < 0.2 * F.s) & (h > -0.3 * F.s) & (h < 0.2)
    P, h, th = P[k], h[k], th[k]
    # per angular bin keep the highest point (ignores deep V edges and armholes below)
    if len(P) > 8:
        b = ((th + np.pi) / (2 * np.pi) * 36).astype(int) % 36; top = np.full(36, -9.0); np.maximum.at(top, b, h)
        top = ndimage.maximum_filter1d(top, 3, mode='wrap')
        k = (h > top[b] - 0.03 * F.s) & (h > -hmax * F.s if hmax else h > -0.09 * F.s)
        if k.sum() > 6: P, h, th = P[k], h[k], th[k]
    o = np.argsort(th); P, th = P[o], th[o]
    closed = gap <= 0
    T = np.linspace(0, 2 * np.pi, n, endpoint=False) if closed else np.linspace(gap, 2 * np.pi - gap, n)
    Tq = (T + np.pi) % (2 * np.pi) - np.pi
    base = np.stack([np.interp(Tq, th, P[:, i], period=2 * np.pi) for i in range(3)], 1)
    mode = 'wrap' if closed else 'nearest'
    return ndimage.gaussian_filter1d(base, 1.6, axis=0, mode=mode), Tq


def collar(F, g=None, height=0.04, off=0.012, flare=0.008, fold=0.0, gap=0.12, n=40, rise=0.0, thick=0.004, slot=0, taper=0.0, point=0.0, spread=0.45, hug=0.7, lean=0.0, front_drop=0.0):
    """Collar standing on the neckline of g (or on the bare neck). fold>0 turns it down outside."""
    nk = F.nk; up = nk['up']; s = F.s; closed = gap <= 0
    T = np.linspace(0, 2 * np.pi, n, endpoint=False) if closed else np.linspace(gap, 2 * np.pi - gap, n)
    Tq = (T + np.pi) % (2 * np.pi) - np.pi
    f = norm(np.array([0, 0, 1.]) - up * up[2])
    D = np.sin(Tq)[:, None] * np.array([1, 0, 0.]) + np.cos(Tq)[:, None] * f
    mode = 'wrap' if closed else 'nearest'
    r0 = ndimage.gaussian_filter1d(F.neck_radius(0.03 * s, Tq), 2, mode=mode) + off
    r1 = ndimage.gaussian_filter1d(F.neck_radius(0.03 * s + height * 0.6, Tq), 2, mode=mode) + off
    axis = nk['c'] + up * rise
    ring = axis + D * r0[:, None]
    if g is not None:
        base, _ = neck_base(F, g, n, gap)
    else: base = ring - up * 0.01 + D * 0.01
    u = np.linspace(0, 1, n); endk = np.minimum(u, 1 - u)
    hb = (base - axis) @ up
    top_h = np.maximum(hb, -0.01) * 0.5 + height * s
    if not closed: top_h = top_h - taper * height * s * ss(0.3, 0.0, endk)
    top_h = top_h - front_drop * np.maximum(np.cos(Tq), 0)
    rb = np.linalg.norm((base - axis) - np.outer(hb, up), axis=1)
    Db = norm((base - axis) - np.outer(hb, up))
    rt = lerp(rb, r1, hug) + flare
    prof = []
    for t in np.linspace(0, 1, 5):
        hh = lerp(hb - 0.004, top_h, t); rr = lerp(rb, rt, t ** 0.8)
        dd = norm(lerp(Db, D, t))
        prof.append(axis + up * hh[:, None] + dd * rr[:, None] + f * lean * t)
    if fold:
        top = prof[-1]; fl = np.full(n, fold * s)
        if not closed: fl = fl * (1 + point * ss(0.18, 0.0, endk))
        for t in np.linspace(0.0, 1, 7)[1:]:
            out = 0.004 + 0.004 * np.sin(np.pi * min(1, t * 2.5)) + fl * spread * t ** 1.6
            down = fl * t - 0.003 * np.sin(np.pi * min(1, t * 3))
            q = top + D * out[:, None] - up * down[:, None]
            if point and not closed: q = q + f * (0.012 * point * ss(0.15, 0, endk) * t)[:, None]
            prof.append(q)
    P = np.array(prof)
    c = grid(P, closed, slot=slot)
    kk = 4 * (n if closed else n - 1); fc = c.V[c.T[:kk]].mean(1) - axis
    rad = fc - np.outer(fc @ up, up)
    if (fnormals(c.V, c.T[:kk]) * rad).sum() < 0: c.flip()
    if fold:
        S = surf(g) if g is not None else F.mS; m = np.repeat(np.arange(len(prof)) > 5, n)
        c.V[m] = S.push_out(c.V[m], 0.007)
        c.V = smooth(c.V, c.A, 1, 0.4, mask=m.astype(float))
    if thick: c = solidify(c, thick)
    W = (g.W[cKDTree(g.V).query(c.V)[1]] if g is not None else F.weights(c.V, 8)).copy()
    # collars ride mostly on the chest
    nk_w = W[:, BI['neck']] + W[:, BI['head']]; W[:, BI['neck']] = nk_w * 0.35; W[:, BI['head']] = 0; W[:, BI['upperChest']] += nk_w * 0.65
    c.W = smooth(W, c.A, 3); return c
