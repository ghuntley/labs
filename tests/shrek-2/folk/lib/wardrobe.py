"""Common garments and trimmings built on a Char or Body."""
import math
import numpy as np
from char import *
from paints import *
from parts import *


def B_(c): return c.b if hasattr(c, 'b') else c
def T_(c): return c.T if hasattr(c, 'T') else Tailor(c)


def top(c, bottom, neck, mat=None, sleeves=0.97, ease=0.006, gap=0.008, n=40, rows=None, thick=0.005, hang=0.25, **kw):
    """Upper garment. neck: (front, side, back) heights or f(a)->v. sleeves: length fraction, dict or None."""
    b, T = B_(c), T_(c); k = b.H / 1.8
    tp = T.neckline(*neck) if isinstance(neck, (tuple, list)) else neck
    if sleeves is not None and not isinstance(sleeves, dict): sleeves = dict(to=sleeves, ease=ease * k, rows=max(4, int(12 * sleeves)))
    yb = bottom if np.isscalar(bottom) else float(np.mean(bottom(np.linspace(0, 3, 8))))
    rows = rows or (int(np.clip((b['upperarm'][1] - yb) / (0.045 * k), 3, 14)), 6, 5)
    return garment(b, bottom, tp, n=n, rows=rows, gap=gap * k if np.isscalar(gap) else gap, sleeves=sleeves, tailor=T, hang=hang, thick=thick * k, **kw)


def skirt_grid(c, y0, y1, flare=0.15, n=64, rows=16, gap=0.012, folds=12, famp=0.02, seed=1, bell=1.0, prof=None, back=0.0, a=(-np.pi, np.pi), closed=True, hem=None, shape=None, cz=None, depth=1.0):
    """Grid for a skirt from y0 (waist) to y1 (hem). prof: [(t, extra radius)] overrides flare."""
    b = B_(c); k = b.H / 1.8
    ang = np.linspace(a[0], a[1], n, endpoint=not closed); t = np.linspace(0, 1, rows)
    y0f = y0 if callable(y0) else (lambda a: y0 + 0 * a); y1f = y1 if callable(y1) else (lambda a: y1 + 0 * a)
    Y0, Y1 = y0f(ang), y1f(ang)
    if hem is not None: Y1 = Y1 + hem(ang)
    d = np.stack([np.sin(ang), 0 * ang, np.cos(ang)], 1)
    zc = float(b.cz(np.mean(Y0))) if cz is None else cz
    lo = b.secs[0][0] + 0.03 * k
    R = np.zeros((rows, n)); Ys = np.zeros((rows, n))
    for i, tt in enumerate(t):
        y = lerp(Y0, Y1, tt); Ys[i] = y
        O = np.stack([0 * y, np.maximum(y, lo), np.full(n, zc)], 1)
        r = b.torso.cast(O, d, b.H, mode=2); r = np.maximum(r, 0.02)
        # clear the legs too
        rl = b.clay.cast(O, d, b.H * 0.4, mode=2); r = np.maximum(r, np.where(rl > 0, rl, 0)) if tt > 0.05 else r
        R[i] = r if i == 0 else np.maximum(r, R[i - 1] - 0.002)
    ex = pchip(prof, t) if prof is not None else flare * (t ** (1 / bell) if bell != 1 else t)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 4)
    f = (np.sin(ang * folds + ph[0]) * 0.6 + np.sin(ang * (folds * 2 + 1) + ph[1]) * 0.25 + np.sin(ang * max(1, folds // 2 + 1) + ph[2]) * 0.35) if folds else 0 * ang
    from scipy.ndimage import gaussian_filter
    R = gaussian_filter(R, (1.0, 1.5), mode=('nearest', 'wrap' if closed else 'nearest'))
    bk = back * np.maximum(-np.cos(ang), 0) ** 1.5
    RR = R + gap * k + ex[:, None] + bk[None] * (t ** 1.5)[:, None] + f[None] * (famp * t ** 1.1)[:, None]
    if shape is not None: RR = RR + shape(t[:, None], ang[None])
    G = np.stack([0 * RR, Ys, np.full_like(RR, zc)], -1) + d[None] * RR[..., None] * A(1, 1, 1)
    if depth != 1: G[..., 2] = zc + (G[..., 2] - zc) * lerp(1, depth, t)[:, None]
    return G


def skirt(c, lk, G, mat, thick=0.006, chains=8, segs=3, follow=0.7, stiff=1.0, rig=None, closed=True, name='skirt', inner=0.0, kind='skirt', top_=0.08, group='body'):
    """Mesh, rig and add a skirt. Returns the rig binder for attaching trims."""
    b = B_(c); k = b.H / 1.8
    m = cloth(G, closed, thick * k, (False, True))
    if inner:
        R = len(G); i0 = int(R * (1 - inner)); inn = grid(G[i0:], close_u=closed, flip=False); inn.v = inn.v + inn.n * thick * k
        inn.fill('lining', 1.0); inn.fill('edge', 1.0); inn.fill('hem', 1.0); m = merge([m, inn])
    if rig is None:
        rig = skirt_rig(b, G, n=chains, segs=segs, follow=follow, stiff=stiff, kind=kind, top=top_, closed=closed, name=f'sk{len(b.sk.names)}_')
        lk.meta.setdefault('colliders', leg_colliders(b, 1.05))
    rig(m); m.a['u'] = m.a['uv'][:, 0]
    lk.add(m, mat, name=name, group=group)
    return rig


def on_grid(G, t0, t1, rows=4, off=0.004, closed=True):
    """A band of a skirt grid between t0 and t1, pushed outward."""
    R = len(G); ts = np.linspace(t0, t1, rows) * (R - 1); out = []
    for t in ts:
        i = min(int(t), R - 2); f = t - i; row = lerp(G[i], G[i + 1], f); cen = row.mean(0); d = norm((row - cen) * A(1, 0, 1)); out.append(row + d * off)
    return np.array(out)


def legs(c, mat=None, to=0.95, frm=0.0, gap=0.006, n=16, ease=None, thick=0.0, rows=14, fold=0.0):
    """Trouser leg / stocking / bare leg (left side)."""
    b = B_(c); k = b.H / 1.8; th, sh, ft = b['thigh'], b['shin'], b['foot']
    P = np.array([th + A(0, 0.03 * k, 0), sh, ft + A(0, 0.0, 0)]); Q = resample(P, 100)
    path = Q[np.linspace(frm * 99, to * 99, rows).astype(int)]
    l0 = b.limbs['thigh'][2][0]
    def rf(t, an, r):
        r = r + (ease(t) if ease is not None else 0)
        if fold: r = r + fold * k * np.sin(t * 45 + an * 2) * (np.exp(-((t - 0.5) / 0.1) ** 2) + np.exp(-((t - 0.93) / 0.08) ** 2))
        return r
    G = limb_grid(b.clay, path, n, gap * k, l0 * 2, up=(0, 0, 1), cap_r=l0 * 1.15, rfun=rf)
    m = limb_mesh(G, thick * k); b.bind(m, 2); return m


def pelvis(c, y1, gap=0.006):
    """Seat of trousers, from the crotch up to y1."""
    b = B_(c); k = b.H / 1.8
    return fitted(b, lambda P: np.minimum(y1 - P[:, 1], P[:, 1] - (b['thigh'][1] - 0.16 * k)) - (np.abs(P[:, 0]) > b['upperarm'][0] + 0.1 * k) * 9, gap * k, thick=0, rim=False, smooth=2)


def arm(c, frm=0.0, to=1.0, gap=0.0, n=14, rows=12, ease=None, thick=0.0, lip=(False, True)):
    """Separate sleeve or bare arm (left side)."""
    b = B_(c); k = b.H / 1.8; u, h = b['upperarm'], b['hand']
    path = np.array([lerp(u, h, t) for t in np.linspace(frm, to, rows)]); a0 = b.limbs['upperarm'][2][0]
    G = limb_grid(b.clay, path, n, gap * k, a0 * 2.2, up=(0, 1, 0), cap_r=a0 * 1.3, rfun=(lambda t, an, r: r + ease(t)) if ease is not None else None)
    m = limb_mesh(G, thick * k, lip); b.bind(m, 2); return m


def shoes(c, top_=0.10, w=None, **kw):
    b = B_(c); k = b.H / 1.8; p = getattr(b, 'p', {}); L = p.get('foot', 0.19 * k); l2 = b.limbs['shin'][2][-1]
    o = dict(top=top_, toe=L, w=w or max(l2 * 1.25, L * 0.27), h=L * 0.36, shaft=None, gap=0.012 * k, tris=600, sole=0.014 * k); o.update(kw)
    return boot(b, **o)


def ring_at(c, y, gap=0.015, n=48, tilt=0.0):
    """Points around the waist; y may be f(a)."""
    T = T_(c); a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    yy = y(a) if callable(y) else y - tilt * np.cos(a)
    return T.at(a, yy + 0 * a, gap)


def belt(c, y, w=0.04, gap=0.018, th=0.008, tilt=0.0):
    b = B_(c); k = b.H / 1.8
    m = band(ring_at(c, y, gap * k, 28, tilt), w * k, th * k); b.bind(m, 4); return m


def surf_pt(c, x, y, gap=0.01, back=False):
    return B_(c).front(x, y, gap, back=back)


def on_mesh(src, P, d=(0, 0, -1), gap=0.0):
    """Project points onto a mesh along d. Returns (points, normals)."""
    if not isinstance(src, BVH) and src.meta.get('frontonly') and abs(d[2]) > 0.9:
        # never fall through an opening onto the far side of the garment
        C_ = src.centers(); src = src.sub((C_[:, 2] - src.meta.get('zc', 0.0)) * d[2] < 0)
    bv = src if isinstance(src, BVH) else src.bvh(); P = np.atleast_2d(np.asarray(P, float)); d = norm(d)
    D_ = np.broadcast_to(d, P.shape); O = P - D_ * 1.5 + A(1.3e-4, 0.7e-4, 0) * (abs(d[2]) > 0.9)
    t, i, uv = bv.cast(O, D_, 4); Q = O + D_ * t[:, None]; N = -D_.copy(); ok = i >= 0
    if ok.any(): N[ok] = norm(bv.sample(bv.m.n, i[ok], uv[ok]))
    if (~ok).any():
        j, uv2, _ = bv.closest(P[~ok]); Q[~ok] = bv.sample(bv.m.v, j, uv2); N[~ok] = norm(bv.sample(bv.m.n, j, uv2))
    return Q + N * gap, N


def cord(src, pts, r=0.005, gap=0.004, n=12, d=(0, 0, -1), seg=4, flat=1.0, closed=False):
    """A cord or piping laid over a mesh through control points."""
    P = resample(spline(pts, 8, closed), n) if closed else curve(pts, n)
    Q, N = on_mesh(src, P, d, gap + r * 0.5)
    for _ in range(3):
        Q[1:-1] = Q[1:-1] * 0.5 + (Q[:-2] + Q[2:]) * 0.25; N[1:-1] = norm(N[1:-1] + N[:-2] + N[2:])
    return sweep(Q, r, seg, up=N, flat=flat, capn=1, closed=closed)


def strap(src, pts, w=0.03, th=0.005, gap=0.003, n=12, d=(0, 0, -1)):
    P = curve(pts, n); Q, N = on_mesh(src, P, d, gap)
    for _ in range(3):
        Q[1:-1] = Q[1:-1] * 0.5 + (Q[:-2] + Q[2:]) * 0.25; N[1:-1] = norm(N[1:-1] + N[:-2] + N[2:])
    return band(Q, w, th, out=N, closed=False)


def edge_cord(m, r=0.005, pick=None, seg=4, n=None, gap=0.0):
    """Piping along boundary loops of an unwelded-rim mesh."""
    w = m.weld(1e-5); out = []
    for L in loops(w):
        P = w.v[L]
        if len(L) < 8 or (pick is not None and not pick(P)): continue
        for _ in range(2): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25
        if n: P = resample(np.vstack([P, P[:1]]), n + 1)[:-1]
        out.append(sweep(P, r, seg, closed=True))
    return merge(out)


def bind_to(c, m, src, it=0):
    """Copy weights from another garment."""
    B_(c).sk.transfer(m, src, it)
    if src.meta.get('nohelp'): m.meta['nohelp'] = True
    return m


def button(p, n, r=0.01, h=0.5, seg=6):
    m = lathe([(r, -r * 0.2), (r * 0.85, r * h * 0.8), (0.0005, r * h * 1.1)], seg)
    return m.xform(t=p, rot=frame_y(n))


def buttons(src, pts, r=0.01, d=(0, 0, -1), gap=0.0, **kw):
    Q, N = on_mesh(src, pts, d, gap); return merge([button(q, n, r, **kw) for q, n in zip(Q, N)])


def gem(p, n, r=0.01, s=(1, 0.6, 1.3)):
    m = sphere((0, 0, 0), 1, 6, 3); m.v *= A(s) * r; m.normals(); return m.xform(t=p, rot=frame_y(n))


def buckle(p, n, w=0.05, h=0.04, r=0.005, up=(0, 1, 0)):
    R = frame(n, up); a = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    q = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.4 * w / 2, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.4 * h / 2, 0 * a], 1)
    m = merge([sweep(q, r * 1.2, 4, closed=True, up=(0, 0, 1)), sweep([(-w / 2, 0, 0), (w * 0.1, 0, r)], r * 0.8, 4, cap=(False, False))])
    return m.xform(t=p, rot=R)


def bow(p, n, s=0.05, tails=1.0, up=(0, 1, 0)):
    """Ribbon bow facing n."""
    R = frame(n, up); ms = [sphere((0, 0, 0), (s * 0.22, s * 0.25, s * 0.18), 8, 6)]
    for d in (1, -1):
        P = curve([(0, 0, 0), (d * s * 0.5, s * 0.35, s * 0.05), (d * s, s * 0.1, 0), (d * s * 0.6, -s * 0.25, s * 0.05), (0, 0, 0)], 9)
        t = np.linspace(0, 1, 9); w = s * (0.12 + 0.2 * np.sin(np.pi * t))
        ms.append(sweep(P, np.stack([w, w * 0.25], 1), 4, up=(0, 0, 1), capn=1))
        if tails:
            P = curve([(0, 0, 0), (d * s * 0.25, -s * 0.6 * tails, s * 0.05), (d * s * 0.45, -s * 1.4 * tails, 0)], 5); t = np.linspace(0, 1, 5)
            ms.append(sweep(P, np.stack([s * (0.12 + 0.1 * t), s * 0.03 + 0 * t], 1), 4, up=(0, 0, 1), capn=1))
    return merge(ms).xform(t=p, rot=R)


def collar(c, neck, h=0.05, flare=0.02, gap=0.012, opening=0.0, n=36, rows=4, thick=0.005, fold=0.0, src=None):
    """Standing collar rising from a neckline. fold>0 turns it down outward."""
    b, T = B_(c), T_(c); k = b.H / 1.8
    tp = T.neckline(*neck) if isinstance(neck, (tuple, list)) else neck
    closed = opening <= 0
    a = np.linspace(-np.pi, np.pi, n, endpoint=False) if closed else np.linspace(opening, 2 * np.pi - opening, n)
    P0 = T.at(a, tp(a), gap * k); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    hh = (h(a) if callable(h) else h * k + 0 * a)
    G = []
    for t in np.linspace(0, 1, rows):
        if fold: G.append(P0 + A(0, 1, 0) * (hh * math.sin(t * math.pi * (0.5 + fold)))[:, None] + d * (flare * k * t + 0.004))
        else: G.append(P0 + A(0, 1, 0) * (hh * t)[:, None] + d * flare * k * t)
    G = np.array(G)[::-1]
    m = cloth(G, closed, thick * k, (True, False)); b.bind(m, 4)
    return m


def cape(c, lk, mat, length=1.0, width=1.0, spread=1.9, y0=None, n=28, rows=16, folds=7, famp=0.03, chains=5, segs=4, gap=0.03, kind='cape', stiff=1.0, name='cape', group='body', flare=0.25, lining=True, seed=3):
    """Cape hanging from the shoulders down the back."""
    b, T = B_(c), T_(c); k = b.H / 1.8; ua = b['upperarm']; a0 = b.limbs['upperarm'][2][0]
    y0 = y0 or ua[1] + a0 * 0.9
    u = np.linspace(-1, 1, n); ang = np.pi + u * spread
    t = np.linspace(0, 1, rows); rng = np.random.default_rng(seed); ph = rng.uniform(0, 6, 3)
    G = np.zeros((rows, n, 3)); prev = np.zeros(n)
    d = np.stack([np.sin(ang), 0 * ang, np.cos(ang)], 1)
    for i, tt in enumerate(t):
        y = y0 - length * k * tt ** 1.15
        # shoulders: start narrow at the neck and sweep over the shoulder line
        O = np.tile(A(0, max(y, b['hips'][1]), -0.01), (n, 1)); r = np.maximum(b.torso.cast(O, d, b.H, mode=2), 0.03)
        shw = (ua[0] + a0 * 1.6) * width
        side = np.abs(np.sin(ang)) ** 2
        grow = sstep(0.0, 0.12, tt * length / 1.0)
        r = np.maximum(r, lerp(r, shw, side * grow)) if i else r
        r = np.maximum(r + gap * k, prev); prev = r
        f = (np.sin(u * folds * 3 + ph[0]) * 0.7 + np.sin(u * folds * 5.3 + ph[1]) * 0.3) * famp * k * tt
        G[i] = A(0, y, -0.01) + d * (r + flare * k * tt ** 1.2 + f)[:, None]
    G = ring_fix(G, 2, closed=False)
    m = cloth(G, False, 0.0)
    if lining:
        inn = grid(G, flip=False); inn.v = inn.v + inn.n * 0.004; inn.fill('lining', 1.0); inn.a['edge'] = m.a['edge'].copy(); inn.a['hem'] = m.a['hem'].copy(); inn.a['along'] = m.a['along'].copy(); inn.a['side'] = m.a['side'].copy()
        m = merge([m, inn])
    rig = skirt_rig(b, G, n=chains, segs=segs, follow=0.0, stiff=stiff, kind=kind, parent='upperchest', top=0.12, closed=False, name=f'cp{len(b.sk.names)}_')
    rig(m); m.a['u'] = m.a['uv'][:, 0]
    cols = lk.meta.setdefault('colliders', leg_colliders(b, 1.1))
    hp = b['hips']; rr = float(b.ring(hp[1], 16)[:, 2].min())
    cols += [['hips', 'chest', round(abs(rr) * 0.95, 3)], ['chest', 'neck', round(abs(float(b.front(0, b['chest'][1], back=True)[2])) * 0.95, 3)]]
    lk.add(m, mat, name=name, group=group)
    return G, rig


def dangle(c, m, pts, parent, kind='tassel', prefix=None, root=0.15, **kw):
    """Bind a hanging piece to a fresh spring chain through pts (world)."""
    sk = B_(c).sk if not isinstance(c, Skel) else c
    ch = sk.chain(prefix or f'd{len(sk.names)}_', parent, pts, k='spring', s=kind, **kw)
    from scipy.spatial import cKDTree
    Q = resample(np.asarray(pts, float), 100); _, i = cKDTree(Q).query(m.v); t = i / 99
    n = len(ch); knots = [0] + [(j + 0.5) / n for j in range(n)]
    sk.along(m, [parent] + ch, t, knots); m.meta['nohelp'] = True
    return ch


# ---- head-space helpers: build in head-local coordinates and drop into a look
def to_world(fp, m):
    m = m.copy(); m.a['lp'] = m.v.copy(); m.v = fp.W(m.v)
    if m.n is not None: m.n = m.n @ fp.R.T
    if 'uv' in m.a and not m.meta.get('noocc'): m.a['duv'] = m.a.get('duv', m.a['uv']) * fp.k
    return m


def local_clay(c, grow=0.0, arms=False):
    """The torso expressed in head-local coordinates, for draping hair."""
    cl = Clay(); src = c.b.clay if arms else c.b.torso
    cl.ref(src, grow / c.k, k=0, c=tuple(-c.o / c.k), scale=1 / c.k); return cl


def wear_head(c, lk, m, mat, bone='head', name=None, group='body'):
    return lk.add(to_world(c.fp, m), mat, bone, name=name, group=group)


# ---- crowns and circlets
def circlet(S, el=40, off=0.012, tilt=10, n=48, r=0.004, h=None, arc=None):
    a = np.linspace(-180, 180, n, endpoint=False) if arc is None else np.linspace(-arc, arc, n)
    e = el + tilt * np.cos(np.radians(a))
    P = S.at(a, e, off)
    # keep it round: smooth radius
    d = P - S.c; rr = ndsmooth(np.linalg.norm(d, axis=1), 2); P = S.c + norm(d) * rr[:, None]
    return P


def crown(P, h=0.04, points=6, r=0.004, band_h=0.015, style='points', closed=True, up=(0, 1, 0), flare=0.15, jewel=None):
    """Crown standing on ring P. Returns (metal mesh, list of jewel positions)."""
    P = np.asarray(P, float); cen = P.mean(0); n = len(P)
    out = norm((P - cen) * A(1, 0, 1)); upv = A(up)
    ms = []; J = []
    if band_h > r * 3:
        G = np.array([P + upv * band_h, P + upv * band_h * 0.5 + out * r * 0.5, P])
        ms.append(solidify(cloth(G, closed, 0), r))
    ms.append(sweep(P, r, 5, closed=closed, capn=1)); ms.append(sweep(P + upv * band_h, r, 5, closed=closed, capn=1))
    idx = np.linspace(0, n, points, endpoint=False).astype(int) if closed else np.linspace(2, n - 3, points).astype(int)
    if closed: idx = (idx + n // 2) % n
    span = n / points if closed else (n - 5) / max(points - 1, 1)
    for j, i in enumerate(idx):
        hh = h(j) if callable(h) else h
        base = P[i] + upv * band_h; tip = base + upv * hh + out[i] * hh * flare
        if style == 'points':
            ms.append(sweep([base, lerp(base, tip, 0.5), tip], [hh * 0.28, hh * 0.14, r * 0.6], 6, capn=1, flat=0.5, up=out[i])); ms.append(sphere(tip, r * 1.8, 8, 5))
        elif style == 'arch':
            i0, i1 = int(round(i - span / 2)), int(round(i + span / 2))
            if not closed and (i0 < 0 or i1 >= n): i0, i1 = max(i0, 0), min(i1, n - 1)
            A0, A1 = P[i0 % n] + upv * band_h, P[i1 % n] + upv * band_h
            ms.append(sweep(curve([A0, lerp(A0, tip, 0.55) + upv * hh * 0.1, tip, lerp(A1, tip, 0.55) + upv * hh * 0.1, A1], 11), r * 0.9, 5, capn=1))
            ms.append(sweep([base, tip], [r, r * 0.7], 5, capn=1)); ms.append(sphere(tip, r * 1.7, 6, 4))
        elif style == 'fleur':
            sd = norm(np.cross(upv, out[i]))
            ms.append(sweep([base, lerp(base, tip, 0.6), tip], np.array([[0.1, 0.08], [0.25, 0.1], [0.02, 0.02]]) * hh, 6, up=out[i], capn=1))
            for s in (1, -1): ms.append(sweep(curve([base, base + upv * hh * 0.4 + sd * s * hh * 0.3, base + upv * hh * 0.45 + sd * s * hh * 0.5], 6), [hh * 0.1, hh * 0.14, hh * 0.14, hh * 0.12, hh * 0.08, hh * 0.03], 5, capn=1))
        J.append((P[i] + upv * band_h * 0.5 + out[i] * r, out[i]))
    return merge(ms), J


# ---- extra paints
def panel(col, half, y0=-9, y1=9, front=True, soft=0.004, metal=0.0, rough=None, dm=0):
    """Vertical front panel; half may be f(y)."""
    def f(t):
        hw = half(t.y) if callable(half) else half
        m = sstep(soft, -soft, np.abs(t.x) - hw) * ((t.z > 0) if front else (t.z < 0)) * sstep(y0, y0 + soft, t.y) * sstep(y1, y1 - soft, t.y) * (np.abs(t['part']) < 0.5)
        t.put(col, m, dm)
        if metal: t.mask = np.maximum(t.mask, m * metal)
        if rough is not None: t.rough = lerp(t.rough, rough, m)
    return f


def where(fn, col, amt=1.0, metal=0.0, rough=None, h=0.0, dm=0):
    def f(t):
        m = np.clip(fn(t), 0, 1) * np.ones(t.n); t.put(col, m * amt, dm)
        if metal: t.mask = np.maximum(t.mask, m * metal)
        if rough is not None: t.rough = lerp(t.rough, rough, m)
        if h: t.h = t.h + m * h
    return f


def damask(col, size=0.12, amt=0.5, metal=0.0, h=0.0006, coord=None, dm=3):
    """Woven floral medallions."""
    def f(t):
        u, v = coord(t) if coord else ((t.u, t.v) if 'uv' in t.a else cyl(t, r=0.18))
        j = np.floor(v / size); x = ((u / size + 0.5 * (j % 2)) % 1 - 0.5) * 2; y = ((v / size) % 1 - 0.5) * 2
        ax = np.abs(x); r = np.hypot(ax, y); a = np.arctan2(y, ax)
        pet = sstep(0.05, -0.05, r - (0.42 + 0.16 * np.cos(a * 6))) * sstep(0.1, 0.16, r)
        ring = sstep(0.07, 0.03, np.abs(ax * 1.0 + np.abs(y) * 0.8 - 0.85 + 0.1 * np.sin(a * 4)))
        m = np.maximum(pet * (0.6 + 0.4 * np.cos(a * 12)), ring)
        t.put(col, m * amt, dm); t.h = t.h + m * h
        if metal: t.mask = np.maximum(t.mask, m * metal)
    return f


def vfolds(amt=0.004, freq=40, shade=0.08, seed=0):
    """Long vertical drape folds."""
    return folds(amt, freq, (1, 0.05, 0.6), 2.5, seed, shade)


def gold_trim(width=0.03, at=0.0, key='edge', col=GOLD, col2='#8a5a1a', pat=None):
    return trim(col, width, at, key, rough=0.35, metal=0.8, pattern=pat or p_both(p_scroll(width * 1.6), p_lines()), col2=col2)


def ermine(t):
    u, v = (t.u, t.v) if 'uv' in t.a else cyl(t)
    s = 0.07; j = np.floor(v / s); x = ((u / s + 0.5 * (j % 2)) % 1 - 0.5) * s; y = ((v / s) % 1 - 0.5) * s
    m = sstep(0.002, 0, np.abs(x) - 0.006 * np.clip((0.015 - y) / 0.03, 0, 1)) * (np.abs(y) < 0.015)
    t.mix('#1a1614', m * 0.9)


def fur_trim(col='#e8e4dc', spots=False, **kw):
    return M('fur', col, 0.85, [vary(0.08, 20)] + ([ermine] if spots else []), p1=kw.pop('p1', 0.8), **kw)


def laces(src, y0, y1, w=0.03, n=5, r=0.003, x=0.0, d=(0, 0, -1)):
    ms = []; ys = np.linspace(y0, y1, n + 1)
    for i in range(n):
        for s in (1, -1): ms.append(cord(src, [(x + s * w, ys[i], 0), (x, (ys[i] + ys[i + 1]) / 2, 0), (x - s * w, ys[i + 1], 0)], r, 0.002, 5, d, 4))
    return merge(ms)


def neck_shape(c, front, side, back, wf=0.6, wb=0.6, square=0.0, vfront=0.0, vback=0.0):
    """Neckline from heights. wf/wb: angular half width of the front/back opening. square 0..1 squares it off."""
    T = T_(c)
    vf, vs, vb = [float(T.neckline(y, y, y)(np.array([a]))[0]) for y, a in ((front, 0.0), (side, np.pi / 2), (back, np.pi))]
    def prof(u, w, v):
        x = np.clip(u / w, 0, 1)
        rnd = x ** 2; sq = sstep(0.75, 1.0, x); vv = x
        return lerp(lerp(rnd, sq, square), vv, v)
    def f(a):
        a = np.abs((np.asarray(a, float) + np.pi) % (2 * np.pi) - np.pi)
        return np.where(a < np.pi / 2, lerp(vf, vs, prof(a, wf, vfront)), lerp(vb, vs, prof(np.pi - a, wb, vback)))
    return f


def necklace(c, drop=0.12, w=0.09, r=0.004, y=None, n=24, gap=0.003):
    """Chain around the neck dipping to the chest. Returns (mesh, pendant point, normal)."""
    b = B_(c); y = y or b['neck'][1]
    a = np.linspace(-np.pi, np.pi, n, endpoint=False); zc = float(b.cz(y))
    yy = y + 0.01 * np.maximum(-np.cos(a), 0) - drop * np.maximum(np.cos(a), 0) ** 1.6
    d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); O = np.stack([0 * a, yy, np.full(n, zc)], 1)
    t = b.torso.cast(O, d, 1.0, mode=2); P = O + d * t[:, None]
    for _ in range(5): P = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25; P = b.torso.project(P, gap + r * 0.7, 6, 0.002)
    m = sweep(P, r, 4, closed=True); b.bind(m, 2)
    i = np.argmin(np.abs(a)); return m, P[i], b.torso.n(P[i:i + 1], 0.003)[0]


def cutout(front=None, back=None, wf=0.12, wb=0.10, shape='square', bshape=None, top_=9.0, soft=0.03, zc=0.0):
    """Field >0 outside a neckline opening, for `bodice(cut=...)`. front/back: lowest y of the opening."""
    def one(x, y, y0, w, sh):
        ax = np.abs(x)
        if sh == 'square':
            qx, qy = ax - (w - soft), (y0 + soft) - y
            return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - soft
        if sh == 'v':
            hgt = soft if soft > 0.05 else 0.25; s = w / hgt
            return (ax - (y - y0) * s) / math.hypot(1, s)
        if sh == 'scoop':
            hgt = w * 1.3; q = np.hypot(ax / w, np.minimum(y - (y0 + hgt), 0) / hgt); return (q - 1) * w
        if sh == 'sweet':
            yy = y0 + 0.03 * np.exp(-((ax - w * 0.5) / (w * 0.35)) ** 2) - 0.01 * np.exp(-(ax / (w * 0.15)) ** 2)
            return np.maximum(yy - y, ax - w)
        return y0 - y
    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2] - zc; out = np.full(len(P), 9.0)
        F = one(x, y, front, wf, shape) if front is not None else out
        Bk = one(x, y, back, wb, bshape or shape) if back is not None else out
        return np.where(z > 0, F, Bk)
    return f


def bodice(c, bottom, cut=None, neck=None, sleeves=0.97, ease=0.006, gap=0.008, n=56, thick=0.005, hang=0.3, trim_hem=False, **kw):
    """Fitted upper garment whose neckline is carved by a field, giving clean square, V and scoop shapes."""
    b, T = B_(c), T_(c); k = b.H / 1.8
    ny = b['neck'][1]
    neck = neck or (ny + 0.0, ny + 0.03 * k, ny + 0.04 * k)
    if sleeves is not None and not isinstance(sleeves, dict): sleeves = dict(to=sleeves, ease=ease * k, rows=max(4, int(12 * sleeves)))
    yb = bottom if np.isscalar(bottom) else float(np.mean(bottom(np.linspace(0, 3, 8))))
    rows = kw.pop('rows', (int(np.clip((b['upperarm'][1] - yb) / (0.07 * k), 3, 8)), 4, 4))
    m = garment(b, bottom, T.neckline(*neck) if isinstance(neck, (tuple, list)) else neck, n=n, rows=rows, gap=gap * k if np.isscalar(gap) else gap, sleeves=sleeves, tailor=T, hang=hang, thick=0, **kw)
    G = m.meta['G']
    if cut is not None:
        f = cut(m.v); f = np.where(m.a['part'] != 0, 1.0, f); m = clip(m, f)
    m.a['edge'] = edge_dist(m, maxd=0.6)
    if not trim_hem:
        ybv = bottom(np.arctan2(m.v[:, 0], m.v[:, 2])) if callable(bottom) else bottom
        low = (m.v[:, 1] < ybv + 0.004) & (m.a['part'] == 0)
        seeds = np.unique(m.boundary()); seeds = seeds[~low[seeds]]
        m.a['edge'] = edge_dist(m, seeds, 0.6)
    m.a['u'] = m.v[:, 0] * 0.8 + m.v[:, 2] * 0.8 + m.v[:, 1] * 0.6
    raw = m
    if thick: m = add_rim(m, thick * k)
    m.meta['G'] = G; m.meta['raw'] = raw
    return m


def dress(c, lk, m, mat, name='bodice', hem=False, **kw):
    """Add a garment, giving its trims crisp edges."""
    raw = m.meta.get('raw', m)
    if not hem and 'raw' in m.meta:
        y0 = raw.v[:, 1].min(); G = m.meta.get('G'); yb = G[0][:, 1].max() if G is not None else y0
        mat = edged(mat, raw, skip=lambda P: P[:, 1].max() < yb + 0.01 and np.ptp(P[:, 0]) > 0.1)
    else: mat = edged(mat, raw)
    m.meta.pop('raw', None); m.meta['frontonly'] = True
    return lk.add(m, mat, name=name, **kw)
