# Shardplate, soldiers' steel and the carapace of singers. Runs inside chars.py.
# Every plate is grown over a form fitted to the body, so plates overlap cleanly and nothing pokes through.
import scute
from scute import Form, finish, patch, horn, blade

TAU = 2 * math.pi
G = lambda d, w: np.exp(-(d / w) ** 2)
adiff = lambda a, b=0.0: (a - b + math.pi) % TAU - math.pi


def fin(P, N, name='plate', slot='metal', layer='metal', **kw): return finish(P, N, name, SLOT[slot], LAYER[layer], **kw)
def mk(m, name, slot='metal', layer='metal', shade=None, size=(0.1, 0.1)):
    sh = m.a.get('shade', 1.0) if shade is None else shade
    return scute.mark(m, name, SLOT[slot], LAYER[layer], sh, size, scute._rng.random())
def chit(P, N, **kw): return fin(P, N, 'chitin', 'shell', 'shell', **kw)
def spike(pts, r, **kw): return mk(horn(pts, r, **kw), 'horn', 'shell', 'shell', size=(r * 4, np.linalg.norm(np.diff(np.asarray(pts), axis=0), axis=1).sum()))


def blur(R, it=3, keep=True):
    R0 = R.copy()
    for _ in range(it):
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        if keep: R = np.maximum(R, R0)
    return R


# ------------------------------------------------------------------ forms
def torso_form(s, n=40, m=48):
    """The trunk from the crotch (t=0) to the base of the neck (t=1)."""
    k = s.k; y0, y1 = s.hipy - 0.1 * k, s.necky - 0.01 * k
    ys = np.linspace(y0, y1, n); nv = s.v[(gw('neck') > 0.6)]; ncz = (nv[:, 2].max() + nv[:, 2].min()) / 2
    cz = s.ring(s.J['chest'][1])[1]
    ang = np.linspace(0, TAU, m, endpoint=False); R = []
    arm = gw(*side('upperArm', 'foreArm', 'hand'))
    mask = (arm < 0.15) & (gw('head') < 0.3) & (np.abs(s.v[:, 0]) < s.sh[0] - 0.01 * k)
    for y in ys:
        r, _ = s.ring(y, m, 0, 0.012, cz=cz, mask=mask); R.append(r)
    R = np.array(R)
    # under the arms the trunk narrows; keep the sides from following the deltoid
    lim = s.sh[0] - 0.035 * k
    x = np.abs(np.sin(ang))[None] * R; R = np.where(x > lim, lim / np.maximum(np.abs(np.sin(ang))[None], 1e-3), R)
    nr = np.percentile(np.abs(nv[:, 0]), 90)
    C = np.stack([0 * ys, ys, np.full(n, cz)], 1)
    R = blur(R, 6)
    F = Form(C, R, (0, 0, 1), (1, 0, 0), k); F.y0, F.y1, F.cz = y0, y1, cz
    F.t = lambda y: (y - y0) / (y1 - y0)
    F.neck = (nr, ncz)
    return F


def limb_form(s, bone, a, b, front, out, n=16, m=24, lo=-0.1, hi=1.1):
    """A limb recentred on its own flesh. a = 0 looks along `front`, +pi/2 outward."""
    a, b = np.asarray(a, float), np.asarray(b, float); ax = norm(b - a)
    Fv = norm(np.asarray(front, float) - ax * (ax @ front)); Sv = norm(np.asarray(out, float) - ax * (ax @ out))
    V = s.cloud[s.cmask(gw(bone + 'L') > 0.35)]
    ts = np.linspace(lo, hi, n); C = []; ext = []
    for t in ts:
        c = a + (b - a) * min(max(t, 0.12), 0.9); p = V - c; h = p @ ax
        for w in (0.015, 0.03, 0.06):
            q = p[np.abs(h) < w]
            if len(q) > 20: break
        f, o = q @ Fv, q @ Sv
        f0, f1 = np.percentile(f, [2, 98]); o0, o1 = np.percentile(o, [2, 98])
        C.append(a + (b - a) * t + Fv * (f0 + f1) / 2 + Sv * (o0 + o1) / 2); ext.append(((f1 - f0) / 2, (o1 - o0) / 2))
    C, ext = np.array(C), np.array(ext)
    for _ in range(6):
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4; ext[1:-1] = (ext[:-2] + 2 * ext[1:-1] + ext[2:]) / 4
    ang = np.linspace(0, TAU, m, endpoint=False)
    ca, sa = np.cos(ang)[None], np.sin(ang)[None]
    R = 1 / np.sqrt((ca / ext[:, :1]) ** 2 + (sa / ext[:, 1:]) ** 2)
    F = Form(C, R, Fv, Sv, s.k); F.t = lambda x: (np.asarray(x) - lo) / (hi - lo); F.ax = ax
    return F


def forms(s):
    if hasattr(s, 'forms'): return s.forms
    hp, kn, an = s.J['thighL'], s.J['shinL'], s.J['footL']
    s.forms = dict(torso=torso_form(s),
                   upper=limb_form(s, 'upperArm', s.sh, s.el, (0, 1, 0), (0, 0, 1)),
                   fore=limb_form(s, 'foreArm', s.el, s.wr, (0, 1, 0), (0, 0, 1)),
                   thigh=limb_form(s, 'thigh', hp, kn, (0, 0, 1), (1, 0, 0)),
                   shin=limb_form(s, 'shin', kn, an, (0, 0, 1), (1, 0, 0)))
    return s.forms


def padded(F, pad, shape=None):
    """A copy of a form swollen by `pad` (metres at 1.8 m), optionally reshaped by shape(a, t, r)."""
    t, a = np.meshgrid(np.linspace(0, 1, F.n), np.linspace(0, TAU, F.m, endpoint=False), indexing='ij')
    R = F.R + (pad(a, t) if callable(pad) else pad) * F.k
    if shape: R = shape(a, t, R)
    G_ = Form(F.C, R, F.F, F.S, F.k); G_.__dict__.update({k: v for k, v in F.__dict__.items() if k not in 'CR'}); return G_


# ------------------------------------------------------------------ binding
def pair(s, m, bone):
    if isinstance(bone, str): return both(s, m, bone)
    r = m.mirror(); m.a['w'] = bone('L', m.v); r.a['w'] = bone('R', r.v); return join([m, r])


def mixw(n, **kw):
    w = np.zeros((n, NT))
    for b, x in kw.items(): w[:, TI[b]] = x
    return w


def trunk_w(s, m, stiff=None):
    """Weights of the trunk alone. stiff=(bone, amount) holds a breastplate together."""
    w = s.weights(m.v * [0.8, 1, 0.8], 16)
    keep = np.zeros(NT); keep[[TI[b] for b in ('hips', 'spine', 'chest', 'upperChest')]] = 1
    w = w * keep; bad = w.sum(1) < 1e-4; w[bad, TI['chest']] = 1; w /= w.sum(1, keepdims=True)
    if stiff: w = w * (1 - stiff[1]) + mixw(len(w), **{stiff[0]: stiff[1]})
    m.a['w'] = w; return m


def whole(ms):
    for m in ms:
        if m.a['w'].shape[1] < NW: m.a['w'] = np.pad(m.a['w'], ((0, 0), (0, NW - NT)))
    return join(ms)


def one_w(m, **kw): m.a['w'] = mixw(len(m.v), **kw); return m


def shoulder_w(s, f0=0.4, f1=0.85):
    def f(sd, v):
        q = f0 + (f1 - f0) * sstep(s.sh[0] - 0.06 * s.k, s.sh[0] + 0.1 * s.k, np.abs(v[:, 0]))
        return mixw(len(v), **{'upperArm' + sd: q, 'shoulder' + sd: 1 - q})
    return f


def fixed(bone, f):
    return lambda sd, v: mixw(len(v), **{b + sd: x for b, x in zip(bone, f)})


# ------------------------------------------------------------------ pieces
def lame(F, a0, aw, t0, t1, lift=0.01, rise=0.012, point=0.0, nu=12, nv=5, top=0.0, keel=0.0, bulge=0.0, taper=0.0, name='plate', slot='metal', layer='metal', th=0.007, lip=0.0, edges='b', angle=None, dark=0.6, flare=0.0, skew=0.0, shape=None, us=None, vs=None, closed=False, curve=1.5):
    """One plate on a form, from t0 (tucked under) to t1 (its free edge). point draws the middle of the edge onward."""
    k = F.k
    def A(u, v): return a0 + skew * v + u * aw * (1 - taper * v ** 2)
    if closed and keel == 0 and us is None and shape: us = np.unique(np.round(np.concatenate([np.linspace(-1, 1, nu, endpoint=False), [-0.06, -0.02, 0, 0.02, 0.06]]), 3))
    def T(u, v):
        e = t1 + point * (1 - np.abs(u) ** curve) if not callable(point) else t1 + point(u)
        b = t0 + (top(u) if callable(top) else top * (1 - np.abs(u) ** curve))
        return b + (e - b) * v
    def H(u, v):
        h = lift + rise * v + bulge * np.sin(v * math.pi) + keel * np.maximum(1 - np.abs(u) * 2.2, 0) ** 1.5 + flare * sstep(0.7, 1, v)
        if shape: h = h + shape(u, v)
        return h * k
    if closed: name = {'plate': 'hoop', 'flute': 'hoop2'}.get(name, name)
    if us is None and keel: us = np.unique(np.round(np.concatenate([np.linspace(-1, 1, nu), [-0.12, -0.03, 0, 0.03, 0.12]]), 3))
    P, N, U, V = patch(F, A, T, H, nu, nv, closed, us, vs)
    return fin(P, N, name, slot, layer, th=th * k, closed=closed, lip=lip * k, shade=dark + (1 - dark) * sstep(0, 0.6, V), edges=edges, angle=angle, bevel=0.003 * k)


def scute_(F, a0, aw, t0, t1, lift=0.004, rise=0.018, point=0.1, nu=11, nv=7, ridge=0.01, taper=0.35, skew=0.0, root=0.7, sink=0.008, curve=1.3, th=0.008, ribs=0):
    """A plate of carapace: rooted in the skin, swelling outward to a pointed, overhanging edge."""
    k = F.k
    sg = 1 if t1 > t0 else -1
    def A(u, v): return a0 + skew * v ** 1.5 + u * aw * (root + (1 - root) * np.sin(np.minimum(v * 1.6, 1) * 1.57)) * (1 - taper * v ** 2.5)
    def T(u, v):
        e = point * (1 - np.abs(u) ** curve)
        return t0 + (t1 - t0 + sg * e) * v
    def H(u, v):
        across = np.sqrt(np.maximum(1 - u ** 2, 0))
        h = -sink + (sink + lift + rise * v ** 1.2) * sstep(0, 0.35, v) * (0.25 + 0.75 * across)
        h = h + ridge * np.maximum(1 - np.abs(u) * 3, 0) ** 1.3 * sstep(0.05, 0.7, v)
        if ribs: h = h + 0.004 * np.maximum(np.cos(u * 2 * math.pi), 0) ** 3 * v * (np.abs(u) > 0.2)
        return h * k
    us = np.unique(np.round(np.concatenate([np.linspace(-1, 1, nu), [-0.08, 0, 0.08]]), 3))
    P, N, U, V = patch(F, A, T, H, nu, nv, us=us)
    return chit(P, N, th=th * k, edges='blr', shade=0.55 + 0.5 * sstep(0, 0.7, V), bevel=0.002 * k)


def dome(c, R, size, nu=16, nv=8, a=(-1.6, 1.6), pol=(0.1, 1.7), keel=0.0, point=0.0, h=None, name='plate', slot='metal', layer='metal', th=0.008, lip=0.0, edges='b', angle=None, dark=0.7):
    """Part of an ellipsoid about local +y, centred on local +z."""
    u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv))
    A = (a[0] + a[1]) / 2 + u * (a[1] - a[0]) / 2; Pp = pol[0] + (pol[1] - pol[0] + point * (1 - np.abs(u) ** 1.5)) * v
    D = np.stack([np.sin(A) * np.sin(Pp), np.cos(Pp), np.cos(A) * np.sin(Pp)], -1)
    S = np.asarray(size, float); P = D * S; N = norm(D / S)
    H = keel * np.maximum(1 - np.abs(u) * 3, 0) ** 1.5 * np.ones_like(u)
    if h: H = H + h(u, v)
    P = (P + N * H[..., None]) @ np.asarray(R).T + c; N = N @ np.asarray(R).T
    return fin(P, N, name, slot, layer, th=th, lip=lip, edges=edges, angle=angle, shade=dark + (1 - dark) * sstep(0, 0.5, v))


def frame(y, z):
    """Rotation whose +y is y and whose +z leans toward z."""
    y = norm(y); z = np.asarray(z, float); z = norm(z - y * (z @ y)); return np.stack([np.cross(y, z), y, z], 1)


def gem(c, n, r, long=1.4, up=(0, 1, 0), setting='trim'):
    """A cut stone in a clawed bezel."""
    R = frame(n, up); out = []
    st = lathe([(0.9, -0.2), (1.0, 0.1), (0.72, 0.5), (0.35, 0.68), (0.01, 0.7)], 8).flat()
    st.a['uv'] = np.stack([np.clip(np.hypot(st.v[:, 0], st.v[:, 2]), 0, 1), np.clip(st.v[:, 1], 0, 1)], 1)
    out.append(mk(st.xf(s=(r, r, r * long)).xf(R, c), 'gem', 'glow', 'glow'))
    bz = lathe([(1.5, -0.6), (1.55, 0.0), (1.3, 0.3), (1.08, 0.32), (1.0, 0.0)], 12)
    out.append(mk(autosmooth(bz.xf(s=(r, r, r * long)).xf(R, c), 50), 'trim', setting, 'metal'))
    for i in range(4):
        a = i * TAU / 4 + TAU / 8; d = np.array([math.cos(a), 0, math.sin(a) * long])
        out.append(mk(tube([c + R @ (d * 1.3 * r), c + R @ (d * 1.05 * r + [0, r * 0.45, 0]), c + R @ (d * 0.8 * r + [0, r * 0.55, 0])], [r * 0.2, r * 0.16, r * 0.05], 5), 'trim', setting, 'metal'))
    return join(out)


def rivet(c, n, r, slot='trim'):
    return mk(lathe([(1, -0.3), (0.85, 0.4), (0.01, 0.75)], 6).xf(s=r).xf(look(n), c), 'trim', slot, 'metal')


def cord(F, pts, r, off=0.0, n=16, name='trim', slot='trim', layer='metal', seg=5, taper=True):
    """A raised line running over a form through (a, t) points."""
    q = spline([[a, t, 0] for a, t in pts], n) if len(pts) > 2 else np.linspace([*pts[0], 0], [*pts[1], 0], n)
    N = F.nrm(q[:, 0], q[:, 1]); o = off(np.linspace(0, 1, n)) if callable(off) else off
    P = F.at(q[:, 0], q[:, 1]) + N * (np.asarray(o) * F.k)[..., None] if np.ndim(o) else F.at(q[:, 0], q[:, 1]) + N * o * F.k
    t = np.linspace(0, 1, n); rad = r * F.k * ((0.25 + 0.75 * np.sin(t * math.pi) ** 0.5) if taper else np.ones(n))
    S = norm(np.cross(norm(np.gradient(P, axis=0)), N))
    rows = np.stack([P + S * rad[:, None] * x + N * rad[:, None] * y for x, y in ((-1, -0.5), (-0.6, 0.6), (0, 0.9), (0.6, 0.6), (1, -0.5))], 1)
    g = grid(rows); g.outward(P.mean(0) - N.mean(0))
    return mk(g, name, slot, layer)


def strap(F, pts, w, off=0.01, n=16, slot='leather', layer='leather', name='strap', th=0.005):
    q = spline([[a, t, 0] for a, t in pts], n) if len(pts) > 2 else np.linspace([*pts[0], 0], [*pts[1], 0], n)
    N = F.nrm(q[:, 0], q[:, 1]); P = F.at(q[:, 0], q[:, 1]) + N * off * F.k
    return mk(band(P, N, w * F.k, th * F.k), name, slot, layer, size=(w * 2, 0.4))


def ring_strap(F, t, w, off=0.006, n=20, slot='leather', layer='leather', name='strap', dt=0.03):
    P, N, U, V = patch(F, lambda u, v: u * math.pi, lambda u, v: t - dt + 2 * dt * v, lambda u, v: off * F.k + 0.002 * np.sin(v * math.pi), n, 3, True)
    return fin(P, N, name, slot, layer, th=0.006 * F.k, closed=True, edges='tb')


# ------------------------------------------------------------------ Shardplate
def shard_torso(s):
    F = forms(s)['torso']; k = s.k; fem = s.key == 'f'
    ty = F.t; ch = ty(s.J['upperChest'][1]); wa = ty(s.waist)
    def shape(a, t, R):
        fr = np.maximum(np.cos(a), 0); x = np.abs(adiff(a))
        # a broad, keeled breast and a narrowed waist
        R = R + k * (0.045 * G(t - ch, 0.22) * fr ** 1.2 + (0.012 if not fem else 0.016) * G(x - 0.6, 0.35) * G(t - ch, 0.14))
        R = R + k * 0.012 * G(np.abs(adiff(a, math.pi)) - 0.6, 0.4) * G(t - ch, 0.18)
        R = R - k * 0.006 * G(adiff(a, math.pi), 0.2)
        return blur(R, 3, False)
    return padded(F, lambda a, t: 0.036 + 0.022 * G(t - ch, 0.25) - 0.01 * G(t - wa, 0.15), shape)


def gorget(s, F, rows=3, pad=0.03, name='plate', slot='metal', layer='metal', high=0.05):
    k = s.k; nr, ncz = F.neck; out = []; n = 32; ang = np.linspace(-math.pi, math.pi, n, endpoint=False)
    nv = s.v[(gw('neck') > 0.6)]; nd = np.ptp(nv[:, 2]) / 2
    for i in range(rows):
        f = i / max(rows - 1, 1); P = []
        for v in np.linspace(0, 1, 4):
            g = (i + 1 - v * 1.3) / rows  # 0 at the shoulders, 1 at the jaw
            g = max(g, -0.1); ca, sa = np.cos(ang), np.sin(ang)
            rx = nr + (pad + 0.07 * (1 - g) ** 1.5 + 0.008 * v) * k; rz = nd + (pad + 0.05 * (1 - g) ** 1.5 + 0.008 * v) * k
            y = s.necky + (-0.07 + (0.07 + high) * g) * k - 0.03 * k * np.maximum(ca, 0) ** 2 * (1 - 0.5 * g)
            P.append(np.stack([sa * rx, y, ncz + ca * rz + 0.015 * k * np.maximum(ca, 0) ** 6], -1))
        P = np.array(P); N = norm(np.stack([P[..., 0], np.full(P.shape[:2], 0.04), P[..., 2] - ncz], -1))
        out.append(fin(P, N, name, slot, layer, th=0.007 * k, closed=True, shade=np.linspace(0.6, 1, 4)[:, None]))
    m = join(out); q = sstep(s.necky - 0.04 * k, s.necky + 0.04 * k, m.v[:, 1]) * 0.5
    m.a['w'] = mixw(len(m.v), neck=q, upperChest=1 - q); return m


def pauldron2(s, size=1.0, ornate=True):
    k = s.k * size; c = s.sh + np.array([0.0, 0.0, 0]) * k; out = []
    # In the bind pose the arm points along +x; worn, it hangs down, so the cap crowns the top of the joint.
    R = frame((0.3, 1, 0), (1, -0.3, 0))
    S = np.array([0.115, 0.1, 0.13]) * k
    out.append(dome(c, R, S, 19, 8, (-2.6, 2.6), (0.02, 1.75), keel=0.012 * k, point=0.35, h=lambda u, v: 0.01 * k * sstep(0.6, 1, v), name='ornate' if ornate else 'steel', th=0.01 * k, lip=0.004 * k, angle=50, dark=0.9))
    for i in range(3 if ornate else 2):
        cc = c + np.array([0.05 + 0.04 * i, 0.0, 0]) * k; sc = 0.9 - 0.1 * i
        R2 = frame((-0.2 - 0.1 * i, 1, 0), (1, 0.2 + 0.1 * i, 0))
        out.append(dome(cc, R2, S * [sc, 1.0 - 0.06 * i, sc], 15, 4, (-1.9 + 0.1 * i, 1.9 - 0.1 * i), (0.9, 1.85), keel=0.008 * k, point=0.35, h=lambda u, v: 0.012 * k * v, name='plate' if ornate else 'steel', th=0.008 * k, edges='blr', angle=50, dark=0.5))
    if ornate:
        # a second, smaller plate riding on the cap
        out.append(dome(c + np.array([-0.01, 0.004, 0]) * k, R, S * 1.1, 13, 5, (-1.3, 1.3), (0.1, 1.0), keel=0.01 * k, point=0.4, h=lambda u, v: -0.012 * k * u * u, name='plate', th=0.008 * k, edges='blr', angle=50, dark=0.9))
        d = norm([0, 0.8, 0.6]); out.append(gem(c + R @ (d * S * 1.2), R @ d, 0.011 * k))
    return join(out)


def gauntlet(s, sd):
    """Articulated fingers over a gloved hand."""
    k = s.k; sg = 1 if sd == 'L' else -1; out = []
    hand = gw('hand' + sd) > 0.3
    g = s.shell(lambda v: hand, 0.006, 2, ratio=0.2); out.append(mk(g, 'mail', 'under', 'leather', 1.0))
    wr = s.J['hand' + sd]; idx, fng = s.J['index' + sd], s.J['fingers' + sd]
    hv = s.v[gw('hand' + sd) > 0.5]
    z0, z1 = hv[(np.abs(hv[:, 0]) < abs(fng[0])) & (np.abs(hv[:, 0]) > abs(wr[0]) + 0.06 * k)][:, 2].min(), idx[2] + 0.012 * k
    zc, zw = (z0 + z1) / 2, (z1 - z0) / 2; L = abs(fng[0] - wr[0])
    X = lambda d: wr[0] + sg * d
    # metacarpal lames
    for i in range(3):
        P = []; N = []
        for v in np.linspace(0, 1, 4):
            d = L * (0.05 + 0.3 * i + 0.42 * v); row = []; nr = []
            for u in np.linspace(-1, 1, 9):
                w = zw * (0.75 + 0.3 * min(d / L, 1)) + 0.006 * k; a = u * 1.7
                y = wr[1] + (0.03 - 0.004 * i + 0.006 * v) * k * math.cos(a) + 0.004 * k * max(1 - abs(u) * 3, 0)
                row.append([X(d + 0.008 * k * (1 - abs(u)) * v), y, zc + w * math.sin(a)]); nr.append([0, math.cos(a), math.sin(a)])
            P.append(row); N.append(nr)
        out.append(s.rigid(fin(np.array(P), np.array(N), 'plate', th=0.006 * k, edges='blr', shade=np.linspace(0.6, 1, 4)[:, None]), 'hand' + sd))
    # fingers follow the same curl the builder gave the hand
    for j in range(4):
        f, a1, a2 = ('index', 35, 45) if j == 0 else ('fingers', 45, 55)
        if sd == 'R': a1, a2 = 70, 80
        j1, j2 = s.J[f + sd].copy(), s.J[f + '2' + sd].copy()
        z = idx[2] + (z0 + 0.01 * k - idx[2]) * j / 3; j1[2] = j2[2] = z
        ln = [1.0, 1.08, 1.0, 0.85][j]; tip = j2 + (j2 - j1) * 1.7 * ln
        R1, R2 = rotm([0, 0, 1], -sg * a1), rotm([0, 0, 1], -sg * a2)
        p2 = (j2 - j1) @ R1.T + j1; p3 = ((tip - j2) @ R2.T + j2 - j1) @ R1.T + j1
        up1, up2 = R1 @ [0, 1, 0], R1 @ R2 @ [0, 1, 0]
        segs = [(j1, p2, up1), (p2, (p2 + p3) / 2, up2), ((p2 + p3) / 2, p3, up2)]
        for q, (a, b, up) in enumerate(segs):
            r = (0.0125 - 0.001 * q) * k; ax = norm(b - a); sd_ = np.cross(ax, up); P, N = [], []
            for v, e in ((-0.15, 0.9), (0.3, 1.05), (1.05, 1.0 if q < 2 else 0.6)):
                ang = np.linspace(-2.2, 2.2, 7); D = np.cos(ang)[:, None] * up + np.sin(ang)[:, None] * sd_
                P.append(a + (b - a) * v + D * r * e); N.append(D)
            out.append(s.rigid(fin(np.array(P), np.array(N), 'plain', th=0.004 * k, shade=np.array([[0.6], [1], [1.05]])), 'hand' + sd))
    t1, t2 = s.J['thumb' + sd], s.J['thumb2' + sd]; t3 = t2 + (t2 - t1) * 1.1
    out.append(s.rigid(mk(tube([t1, t2, t3], [0.017 * k, 0.015 * k, 0.009 * k], 7), 'plain'), 'hand' + sd))
    return join(out)


def foot_form(s, bulk=1.0, point=0.0):
    """The last of a shoe from heel (t=0) to toe (t=1); a = 0 is the top."""
    k = s.k; a = s.J['footL']; fv = s.v[(s.v[:, 0] > 0) & (s.v[:, 1] < a[1] + 0.03)]
    z0, z1 = fv[:, 2].min() - 0.012, fv[:, 2].max() + (0.02 + point) * k; cx = fv[:, 0].mean(); hw = np.ptp(fv[:, 0]) / 2 + 0.008
    t = np.linspace(0, 1, 16); ang = np.linspace(0, TAU, 24, endpoint=False)
    hgt = np.interp(t, [0, 0.08, 0.3, 0.45, 0.7, 0.9, 1], [0.06, 0.1, 0.125, 0.105, 0.072, 0.055, 0.03 if not point else 0.012]) * k * bulk
    wd = hw * np.interp(t, [0, 0.08, 0.35, 0.68, 0.9, 1], [0.5, 0.8, 0.88, 1.08, 0.85 if not point else 0.7, 0.4 if not point else 0.08]) * bulk
    C = np.stack([np.full(16, cx), hgt * 0.35, z0 + (z1 - z0) * t], 1)
    ca, sa = np.cos(ang)[None], np.sin(ang)[None]; ry = np.where(ca > 0, hgt[:, None] * 0.65, hgt[:, None] * 0.35)
    R = 1 / ((np.abs(ca) / ry) ** 2.6 + (np.abs(sa) / wd[:, None]) ** 2.6) ** (1 / 2.6)
    F = Form(C, R, (0, 1, 0), (1, 0, 0), k); F.t = lambda x: x; return F


def sole(s, F, name='plain', slot='under', layer='leather'):
    P, N, U, V = patch(F, lambda u, v: u * math.pi, lambda u, v: v, lambda u, v: 0.0, 16, 10, True)
    g = grid(P, True, True, True).outward(); return mk(g, name, slot, layer)


def shardplate(s):
    k = s.k; Fm = forms(s); F = shard_torso(s); ty = F.t; out = []
    A = lambda m: out.append(m)
    ch, uc, wa, nk, hp = s.J['chest'][1], s.J['upperChest'][1], s.waist, s.necky, s.hipy
    keel = lambda u, v: 0.022 * np.maximum(1 - np.abs(u) * 5, 0) ** 1.4 * (0.4 + 0.6 * np.sin(np.minimum(v * 1.2, 1) * 2.2))
    us = np.unique(np.round(np.concatenate([np.linspace(-1, 1, 25), [-0.05, -0.015, 0.015, 0.05]]), 3))
    # breastplate, cut away at the armpits
    dT = lambda d: d * k / (F.y1 - F.y0)
    top = lambda u: -dT(0.15) * sstep(0.5, 1.0, np.abs(u)) - dT(0.03) * G(u, 0.25)
    breast = lame(F, 0, 1.75, ty(nk - 0.06 * k), ty(ch - 0.02 * k), 0.012, 0.012, point=-dT(0.07), top=top, us=us, nv=12, shape=keel, name='ornate', th=0.01, lip=0.004, edges='tb', angle=40, dark=0.9, curve=1.2)
    A(trunk_w(s, breast, ('upperChest', 0.6)))
    back = lame(F, math.pi, 1.6, ty(nk - 0.05 * k), ty(ch - 0.03 * k), 0.008, 0.01, point=-dT(0.04), top=top, nu=19, nv=9, name='plate', th=0.01, lip=0.004, edges='tb', dark=0.9)
    A(trunk_w(s, back, ('upperChest', 0.6)))
    # a plackart rising over the breastplate in a point
    plk = lame(F, 0, 1.5, ty(ch - 0.1 * k), ty(ch + 0.0 * k), 0.03, 0.004, point=dT(0.1), nu=19, nv=6, keel=0.016, taper=0.25, name='plate', th=0.01, lip=0.004, edges='blr', angle=40, dark=0.8, curve=1.0)
    A(trunk_w(s, plk, ('chest', 0.5)))
    # raised chevrons sweeping out from the breastbone
    for i in range(2):
        y = uc + (0.0 - 0.05 * i) * k
        c_ = cord(F, [(0.12, ty(y - 0.06 * k)), (0.5, ty(y - 0.01 * k)), (0.95 - 0.1 * i, ty(y + 0.06 * k - 0.02 * i * k))], 0.005, lambda t: 0.024 - 0.004 * t, 12, 'trim' if i == 0 else 'plain', 'trim' if i == 0 else 'metal')
        A(trunk_w(s, c_.both(), ('upperChest', 0.6)))
    gy = ty(uc + 0.03 * k); gp, gn = F.at(0.0, gy), F.nrm(0.0, gy)
    A(one_w(gem(gp + gn * 0.036 * k, gn, 0.017 * k, 1.5), upperChest=1))
    # abdominal lames, each lapping the one below
    y_a, y_b = ch - 0.04 * k, wa - 0.05 * k; n = 4; st = (y_a - y_b) / n
    for i in range(n):
        y = y_a - i * st
        m = lame(F, 0, math.pi, ty(y + st * 0.5), ty(y - st), 0.0, 0.014, point=lambda u: -dT(0.035) * np.maximum(1 - np.abs(adiff(u * math.pi)) / 1.2, 0) - dT(0.015) * np.maximum(1 - np.abs(adiff(u * math.pi, math.pi)) / 1.0, 0),
                 nu=40, nv=4, closed=True, shape=lambda u, v: 0.014 * np.maximum(1 - np.abs(adiff(u * math.pi)) * 3, 0), name='plate', angle=45, dark=0.5)
        A(trunk_w(s, m))
    # fauld
    for i in range(3):
        y = y_b + 0.01 - i * 0.045 * k
        m = lame(F, 0, math.pi, ty(y + 0.03 * k), ty(y - 0.03 * k), 0.01 + 0.008 * i, 0.014, point=lambda u: -dT(0.03) * np.maximum(1 - np.abs(adiff(u * math.pi)) / 0.8, 0), nu=40, nv=4, closed=True, name='plate', lip=0.003 if i == 2 else 0, dark=0.55)
        A(one_w(m, hips=0.8, spine=0.2))
    A(one_w(gem(F.at(0.0, ty(y_b)) + [0, 0, 0.03 * k], (0, 0, 1), 0.013 * k, 1.0), hips=1))
    A(gorget(s, F, 3, 0.03, high=0.03))

    # tassets hung over each thigh
    T_ = padded(Fm['thigh'], lambda a, t: 0.03 + 0.01 * np.maximum(np.sin(a), 0))
    for i in range(3):
        t0 = -0.02 + 0.11 * i
        m = lame(T_, 0.55, 0.95 - 0.05 * i, T_.t(t0), T_.t(t0 + 0.17), 0.022 + 0.004 * (2 - i), 0.01, point=0.08 if i == 2 else 0.03, nu=13, nv=4, keel=0.012, name='ornate' if i == 2 else 'plate', edges='blr', lip=0.003, angle=45, dark=0.55, taper=0.1)
        A(pair(s, m, 'thigh'))
    m = lame(T_, 2.7, 0.8, T_.t(-0.05), T_.t(0.15), 0.03, 0.016, point=0.06, nu=11, nv=4, edges='blr'); A(pair(s, m, 'thigh'))

    # arms
    A(pair(s, pauldron2(s, 1.18 if s.key == 'm' else 1.08), shoulder_w(s, 0.35, 0.8)))
    U_ = padded(Fm['upper'], 0.024); W_ = padded(Fm['fore'], lambda a, t: 0.022 + 0.016 * G(t - 0.3, 0.25))
    A(pair(s, lame(U_, 0, math.pi, U_.t(0.35), U_.t(0.85), 0.004, 0.008, nu=20, nv=6, closed=True, bulge=0.004, name='plate', flare=0.006), 'upperArm'))
    A(pair(s, lame(U_, 0, math.pi, U_.t(0.8), U_.t(0.95), 0.0, 0.008, nu=20, nv=3, closed=True), 'upperArm'))
    el = Fm['fore'].at(0, 0.1, -Fm['fore'].rad(0, 0.1)[0])
    re = 0.07 * k * (1 if s.key == 'm' else 0.88)
    cop = [dome(el, frame((0.2, -0.1, -1), (0, 1, 0)), (re, re * 1.05, re), 17, 7, (-3.1, 3.1), (0.05, 1.5), keel=0.0, h=lambda u, v: 0.012 * k * (1 - v) ** 3, edges='b', dark=1.0),
           dome(el + [0, 0.01 * k, -0.02 * k], frame((0, 1, -0.5), (0, -0.3, -1)), (re * 0.9, re * 1.1, re * 1.1), 11, 5, (-1.2, 1.2), (0.5, 1.6), keel=0.008 * k, point=0.5, name='ornate', edges='blr', angle=45)]
    A(pair(s, join(cop), fixed(('upperArm', 'foreArm'), (0.4, 0.6))))
    A(pair(s, lame(W_, 0, math.pi, W_.t(0.12), W_.t(0.8), 0.004, 0.004, nu=20, nv=7, closed=True, bulge=0.006, name='flute',
                   shape=lambda u, v: 0.012 * np.maximum(1 - np.abs(adiff(u * math.pi)) * 2.5, 0), angle=45), 'foreArm'))
    A(pair(s, lame(W_, 0, 1.7, W_.t(0.55), W_.t(0.08), 0.012, 0.022, point=-0.12, nu=13, nv=6, keel=0.012, name='ornate', edges='blr', lip=0.003, angle=45), 'foreArm'))
    # flared cuff of the gauntlet
    A(pair(s, lame(W_, 0, math.pi, W_.t(1.04), W_.t(0.74), 0.006, 0.026, nu=24, nv=5, closed=True, point=lambda u: -0.1 * np.maximum(1 - np.abs(adiff(u * math.pi)) / 1.3, 0), name='plate', lip=0.004, dark=0.8), 'foreArm'))
    A(gauntlet(s, 'L')); A(gauntlet(s, 'R'))

    # legs
    A(pair(s, lame(T_, 0.3, 2.3, T_.t(0.2), T_.t(0.86), 0.004, 0.006, point=0.05, nu=19, nv=8, keel=0.014, bulge=0.006, name='flute', edges='blr', angle=45), 'thigh'))
    A(pair(s, lame(T_, 0.3, 2.0, T_.t(0.84), T_.t(0.95), 0.0, 0.01, nu=15, nv=3, edges='blr'), 'thigh'))
    S_ = padded(Fm['shin'], lambda a, t: 0.026 + 0.008 * sstep(0.6, 1, t) + 0.008 * G(t - 0.35, 0.2))
    kn = S_.at(0, S_.t(0.02), -S_.rad(0, S_.t(0.02))[0]); rk = 0.085 * k * (1 if s.key == 'm' else 0.92)
    knee = [dome(kn + [0, 0, 0.01 * k], frame((0, 0.1, 1), (0, -1, 0)), (rk * 0.95, rk * 0.95, rk * 1.1), 17, 7, (-3.1, 3.1), (0.05, 1.45), h=lambda u, v: 0.014 * k * (1 - v) ** 2 + 0.01 * k * G(np.abs(adiff(u * 3.1, 0)) , 0.3) + 0.01 * k * G(np.abs(np.abs(u) - 1), 0.1), dark=1.0, angle=50),
            dome(kn + [0.01 * k, 0, 0], frame((1, 0, 0.3), (0, 0, -1)), (rk * 1.1, rk * 1.15, rk * 1.0), 11, 5, (-1.3, 1.3), (0.6, 1.7), keel=0.01 * k, point=0.5, name='ornate', edges='blr', angle=45)]
    A(pair(s, join(knee), fixed(('thigh', 'shin'), (0.35, 0.65))))
    A(pair(s, lame(S_, 0, math.pi, S_.t(0.1), S_.t(0.95), 0.004, 0.006, nu=28, nv=10, closed=True, flare=0.014, name='flute', angle=45,
                   shape=lambda u, v: 0.016 * np.maximum(1 - np.abs(adiff(u * math.pi)) * 2.5, 0) ** 1.3, point=lambda u: 0.06 * np.maximum(1 - np.abs(adiff(u * math.pi)) / 1.2, 0)), 'shin'))
    A(pair(s, lame(S_, 0, 1.3, S_.t(0.5), S_.t(0.12), 0.014, 0.016, point=-0.1, nu=13, nv=6, keel=0.014, name='ornate', edges='blr', lip=0.003, angle=45), 'shin'))
    # sabatons
    B_ = foot_form(s, 1.25, 0.05); sab = [sole(s, B_)]
    sab.append(lame(B_, 0, 2.0, 0.35, 0.0, 0.004, 0.006, nu=13, nv=5, edges='b'))
    for i in range(5):
        t0 = 0.3 + 0.12 * i
        sab.append(lame(B_, 0, 2.0, t0, t0 + 0.17 if i < 4 else 1.0, 0.012 - 0.001 * i, 0.008, point=0.04 if i < 4 else 0.0, nu=13, nv=3, keel=0.008, edges='b', dark=0.55))
    A(pair(s, join(sab), 'foot'))
    s.add('plate', join(out), 'metal', 'metal')
    s.add('helm', s.rigid(great_helm(s), 'head'), 'metal', 'metal')


def helm_form(s, pad=0.022, keel=0.03):
    """The shell of a close helm: t from the jaw (0) to the crown (1)."""
    k = s.k; c = s.hc; rx, rz = s.hw + pad * k, s.hd + pad * k; top = s.htop + pad * k; bot = s.chin - 0.015 * k
    t = np.linspace(0, 1, 32); ang = np.linspace(0, TAU, 48, endpoint=False); y = bot + (top - bot) * t
    e = (s.eye[1] - bot) / (top - bot)
    # profile: jaw narrows, skull rounds over
    up = np.clip((t - e) / (1 - e), 0, 1); lo = np.clip((e - t) / e, 0, 1)
    w = np.sqrt(np.maximum(1 - up ** 2.0, 0.0004)) * (1 - 0.38 * lo ** 1.4)
    d = np.sqrt(np.maximum(1 - up ** 2.2, 0.0004)) * (1 - 0.15 * lo ** 1.5)
    ca, sa = np.cos(ang)[None], np.sin(ang)[None]
    R = 1 / np.sqrt((ca / (d[:, None] * rz)) ** 2 + (sa / (w[:, None] * rx)) ** 2)
    fr = np.maximum(ca, 0)
    # the face comes to a prow
    R = R * (1 - 0.16 * fr ** 1.2 * (1 - fr ** 6) * (1 - up[:, None])) + keel * k * fr ** 5 * (1 - up[:, None] ** 2) * (0.6 + 0.4 * np.sin(np.minimum(t, 0.7)[:, None] / 0.7 * math.pi))
    C = np.stack([0 * t, y, c[2] + 0.012 * k * lo], 1)
    F = Form(C, R, (0, 0, 1), (1, 0, 0), k); F.e = e; F.t = lambda yy: (yy - bot) / (top - bot); F.H = top - bot
    return F


def great_helm(s):
    k = s.k; F = helm_form(s, 0.014, 0.045); e = F.e; out = []; dT = lambda d: d * k / F.H
    slit = lambda u: dT(0.03) * np.abs(u) ** 1.2  # the eyes rise toward the temples
    # skull
    out.append(lame(F, 0, math.pi, 1.0, e + dT(0.012), 0.0, 0.004, nu=36, nv=11, closed=True, name='plate', dark=1.0, angle=50,
                    point=lambda u: dT(0.03) * np.minimum(np.abs(adiff(u * math.pi)) / 1.3, 1) ** 1.2 - dT(0.01) * (1 - np.minimum(np.abs(adiff(u * math.pi)) / 0.25, 1)) - 0.3 * sstep(1.2, 1.8, np.abs(adiff(u * math.pi)))))
    # brow
    out.append(lame(F, 0, 1.5, e + dT(0.08), e + dT(0.008), 0.002, 0.018, point=lambda u: slit(u) - dT(0.012) * (1 - np.minimum(np.abs(u) / 0.2, 1)), top=lambda u: -dT(0.03) * np.abs(u), nu=21, nv=5, keel=0.008, name='plate', lip=0.003, angle=45, dark=0.8))
    # dark behind the slit, and the light within
    out.append(lame(F, 0, 1.6, e + dT(0.06), e - dT(0.06), -0.012, 0.0, nu=16, nv=3, name='plain', slot='dark', layer='leather', edges='', dark=0.5))
    for sg in (1, -1):
        P, N, U, V = patch(F, lambda u, v: sg * (0.16 + 1.05 * (u + 1) / 2), lambda u, v: e - dT(0.006) + slit((0.16 + 1.05 * (u + 1) / 2) / 1.5) + (0.5 - v) * dT(0.02) * np.sin(np.clip((u + 1) / 2 * 0.9 + 0.08, 0, 1) * math.pi) ** 0.6, lambda u, v: 0.0 * k, 12, 3)
        out.append(fin(P, N, 'visor', 'glow', 'glow', edges=''))
    # face: a keeled visor and cheek guards
    out.append(lame(F, 0, 1.55, e - dT(0.02), 0.0, 0.01, 0.006, top=lambda u: slit(u) + dT(0.004) * (1 - np.minimum(np.abs(u) / 0.2, 1)), point=-dT(0.025), nu=21, nv=9, keel=0.012, bulge=0.006, name='plate', edges='tb', angle=45, dark=1.0, curve=1.2))
    for sg in (1, -1):
        out.append(lame(F, sg * 1.15, 0.6, e - dT(0.03), 0.04, 0.014, 0.012, point=-0.1, nu=11, nv=7, keel=0.01, taper=0.3, skew=-sg * 0.35, top=lambda u: -dT(0.04) * (0.5 - 0.5 * sg * u), name='plate', edges='tblr', lip=0.003, angle=45, dark=0.8))
        p, n = F.at(sg * 1.6, e), F.nrm(sg * 1.6, e)
        out.append(mk(autosmooth(lathe([(1, -0.5), (1, 0.2), (0.8, 0.4), (0.5, 0.4), (0.4, 0.6), (0.01, 0.65)], 12).xf(s=0.02 * k).xf(look(n), p + n * 0.012 * k), 50), 'trim', 'trim'))
        # swept wings at the temples
        b = F.at(sg * 1.45, e + 0.06, 0.01)
        out.append(mk(blade([b, b + np.array([sg * 0.015, 0.02, -0.08]) * k, b + np.array([sg * 0.02, 0.06, -0.16]) * k], 0.024 * k, 0.006 * k, 10, up=(0, 1, 0.3)), 'trim', 'trim'))
        out.append(mk(blade([b - [0, 0.02 * k, 0], b + np.array([sg * 0.02, -0.01, -0.07]) * k, b + np.array([sg * 0.025, 0.01, -0.14]) * k], 0.016 * k, 0.005 * k, 8, up=(0, 1, 0)), 'plain'))
    # lames over the nape
    for i in range(3):
        t0 = e - 0.12 - i * 0.13
        out.append(lame(F, math.pi, 1.75, t0 + 0.1, t0 - 0.1, 0.0 + 0.006 * i, 0.016 + 0.006 * i, point=-0.04, nu=17, nv=4, edges='blr', dark=0.55))
    # crest
    cr = [F.at(0, e + 0.2, 0.0), F.at(0, 0.93, 0.006), F.at(math.pi, 0.95, 0.012), F.at(math.pi, 0.8, 0.02), F.at(math.pi, 0.62, 0.05)]
    out.append(mk(blade(cr, 0.024 * k, 0.008 * k, 16, up=(0, 1, 0), prof=lambda t: np.sin(np.clip(t, 0, 1) * math.pi) ** 0.7 * (0.5 + t)), 'trim', 'trim'))
    return join(out)


# ------------------------------------------------------------------ soldiers
def half_armour(s):
    k = s.k; Fm = forms(s); ch, uc, wa, nk, hp = s.J['chest'][1], s.J['upperChest'][1], s.waist, s.necky, s.hipy
    F0 = Fm['torso']; tc = F0.t(uc)
    F = padded(F0, 0.036, lambda a, t, R: blur(R + k * 0.018 * G(t - tc + 0.1, 0.2) * np.maximum(np.cos(a), 0), 4, False)); ty = F.t; dT = lambda d: d * k / (F.y1 - F.y0)
    out = []; A = out.append
    top = lambda u: -dT(0.13) * sstep(0.45, 1.0, np.abs(u)) - dT(0.035) * G(u, 0.3)
    A(trunk_w(s, lame(F, 0, 1.62, ty(nk - 0.07 * k), ty(wa - 0.01), 0.006, 0.008, point=-dT(0.05), top=top, nu=21, nv=12, keel=0.016, name='steel', edges='tb', lip=0.005, flare=0.01, angle=45, dark=1.0), ('chest', 0.3)))
    A(trunk_w(s, lame(F, math.pi, 1.58, ty(nk - 0.06 * k), ty(wa - 0.01), 0.004, 0.008, top=top, nu=19, nv=10, name='steel', edges='tb', lip=0.005, flare=0.01, dark=1.0), ('chest', 0.3)))
    A(trunk_w(s, lame(F, 0, math.pi, ty(wa + 0.01), ty(wa - 0.06 * k), 0.004, 0.016, nu=36, nv=3, closed=True, name='steel', lip=0.004)))
    for a in (0.5, 0.9, 1.3):
        t = ty(nk - 0.07 * k) + top(np.array(a / 1.62)) - dT(0.025); p, n = F.at(a, t), F.nrm(a, t)
        A(trunk_w(s, rivet(p + n * 0.008 * k, n, 0.006 * k).both(), ('chest', 0.3)))
    # straps over the shoulders and a baldric
    for sg in (1, -1):
        x = sg * (s.sh[0] * 0.55); y = nk - 0.1 * k
        zf = F.at(0.6, ty(y))[2] + 0.01; zb = F.at(math.pi - 0.6, ty(y))[2] - 0.01
        q = s.v[(np.abs(s.v[:, 0] - x) < 0.015) & (np.abs(s.v[:, 2] - s.sh[2]) < 0.03)][:, 1].max()
        zf = F.at(math.asin(min(abs(x) / 0.2, 0.9)), ty(y))[2]; zb = F.at(math.pi - math.asin(min(abs(x) / 0.2, 0.9)), ty(y))[2]
        path = spline([[x, y - 0.04, zf + 0.012], [x, q - 0.02, zf - 0.01 * k], [x, q + 0.03 * k, s.sh[2]], [x, q - 0.02, zb + 0.01 * k], [x, y - 0.04, zb - 0.01]], 12)
        N = norm(path - [x, y - 0.1, s.sh[2]])
        A(one_w(mk(band(path, N, 0.02 * k, 0.006 * k), 'strap', 'leather', 'leather', size=(0.04, 0.3)), upperChest=1))
        A(one_w(mk(box(0.05 * k, 0.035 * k, 0.012 * k, 0.004, path[1] + [0, 0, 0.008 * k]), 'trim', 'trim'), upperChest=1))
    A(trunk_w(s, strap(F, [(-0.75, ty(nk - 0.1 * k)), (-0.3, ty(uc)), (0.3, ty(ch)), (1.2, ty(wa + 0.03))], 0.022, 0.03, 18), ('chest', 0.3)))
    A(trunk_w(s, strap(F, [(math.pi + 0.75, ty(nk - 0.1 * k)), (math.pi, ty(uc - 0.05)), (math.pi - 1.2, ty(wa + 0.03))], 0.022, 0.02, 14), ('chest', 0.3)))
    p, n = F.at(-0.3, ty(uc)), F.nrm(-0.3, ty(uc))
    A(trunk_w(s, mk(autosmooth(lathe([(1, -0.4), (1, 0.2), (0.75, 0.35), (0.6, 0.2), (0.01, 0.4)], 12).xf(s=0.03 * k).xf(look(n), p + n * 0.036 * k), 50), 'trim', 'trim'), ('chest', 0.3)))
    A(pair(s, pauldron2(s, 0.78, False), shoulder_w(s, 0.45, 0.9)))
    # a skirt of studded leather strips in two layers over cloth
    sk = s.drape(wa - 0.03, hp - 0.2 * k, 0.12, 0.04, 40, 6, 10, 0.012, gap=0.12, gap0=0.05, seed=9); sk.a['shade'] = sk.a['shade'] * 0.9
    tag(sk, 'second', 'cloth'); sk.a['cut'] = np.full(len(sk.v), 8.0); A(sk)
    H = padded(F0, 0.05, lambda a, t, R: np.where(t < 0.45, np.maximum.accumulate(np.where(t < 0.45, R, 0)[::-1], 0)[::-1], R))
    strips = []
    for j, (n_, L) in enumerate(((14, 0.2), (14, 0.13))):
        for i in range(n_):
            a = (i + 0.5 * j + 0.5) / n_ * TAU
            if abs(adiff(a)) < 0.2: continue
            strips.append(lame(H, a, math.pi / n_ * 0.85, ty(wa - 0.04), ty(wa - 0.04 - L * k), 0.012 + 0.012 * j, 0.03, point=-dT(0.025), nu=5, nv=5, name='strap', slot='leather', layer='leather', edges='blr', th=0.006, shape=lambda u, v: 0.004 * (1 - u * u)))
            t = ty(wa - 0.04 - (L - 0.03) * k); p, n = H.at(a, t), H.nrm(a, t)
            strips.append(rivet(p + n * (0.012 + 0.012 * j + 0.03) * k, n, 0.007 * k, 'metal'))
    A(s.skirt_w(join(strips), wa, hp - 0.2 * k))
    s.add('cuirass', whole(out), 'metal', 'metal')

    # kettle helm with a comb, a brim and cheek guards
    Hm = helm_form(s, 0.016, 0.0); e = Hm.e; dH = lambda d: d * k / Hm.H; out = []
    out.append(lame(Hm, 0, math.pi, 1.0, e + dH(0.03), 0.0, 0.004, nu=32, nv=10, closed=True, name='steel', dark=1.0, edges=''))
    out.append(lame(Hm, 0, math.pi, e + dH(0.045), e + dH(0.022), 0.004, 0.03, nu=32, nv=3, closed=True, name='steel', lip=0.004, dark=0.8, point=lambda u: -dH(0.02) * np.maximum(-np.cos(u * math.pi), 0)))
    out.append(lame(Hm, 0, math.pi, e + dH(0.07), e + dH(0.045), 0.006, 0.004, nu=32, nv=2, closed=True, name='trim', slot='trim'))
    cr = [Hm.at(0, e + 0.2, 0.0), Hm.at(0, 0.92, 0.008), Hm.at(math.pi, 0.95, 0.012), Hm.at(math.pi, e + 0.2, 0.0)]
    out.append(mk(blade(cr, 0.02 * k, 0.007 * k, 12), 'trim', 'trim'))
    for sg in (1, -1):
        out.append(lame(Hm, sg * 1.5, 0.4, e + dH(0.03), 0.2, -0.012, -0.004, point=-0.1, nu=7, nv=6, taper=0.4, skew=-sg * 0.15, name='steel', edges='blr', dark=0.7))
    for i in range(2):
        out.append(lame(Hm, math.pi, 1.3, e + 0.1 - i * 0.14, e - 0.1 - i * 0.14, 0.0, 0.02 + 0.01 * i, nu=13, nv=3, name='steel', edges='blr'))
    s.add('cap', s.rigid(join(out), 'head'), 'metal', 'metal')


# ------------------------------------------------------------------ carapace
def hide(s):
    """The marbled skin between plates of carapace."""
    k = s.k; headw = gw('head')
    cuts = [((0, s.necky + 0.035 * k, s.J['neck'][2]), tuple(norm([0, 1, 0.35])))] + [((sg * s.wr[0], 0, 0), (sg, 0, 0)) for sg in (1, -1)]
    m = s.shell(lambda v: (headw < 0.5) & (gw(*side('hand')) < 0.5), 0.004, 8, cuts, ratio=0.3)
    return mk(m, 'hide', 'skin', 'skin', 1.0)


def carapace(s):
    k = s.k; Fm = forms(s); F = padded(Fm['torso'], lambda a, t: 0.01 + 0.014 * G(t - 0.7, 0.2)); ty = F.t; dT = lambda d: d * k / (F.y1 - F.y0); out = []; A = out.append
    ch, uc, wa, nk, hp = s.J['chest'][1], s.J['upperChest'][1], s.waist, s.necky, s.hipy
    fem = s.key == 'f'; sc = 0.85 if fem else 1.0
    T = lambda m, st=None: A(trunk_w(s, m, st))
    # collar of small scutes around the neck
    for i in range(8):
        a = (i + 0.5) * TAU / 8
        T(scute_(F, a, 0.5, ty(nk - 0.015 * k), ty(nk - 0.075 * k), 0.01, 0.014, dT(0.025), 7, 4, 0.006, curve=2), ('upperChest', 0.6))
    # breast: two broad shields under a collar plate
    for sg in (1, -1):
        T(scute_(F, sg * 0.62, 0.75, ty(nk - 0.08 * k), ty(uc - 0.08 * k), 0.02, 0.036 * sc, dT(0.05), 13, 8, 0.016, 0.25, -sg * 0.12, 0.75, curve=1.8, ribs=1), ('upperChest', 0.6))
        T(scute_(F, sg * 0.55, 0.55, ty(nk - 0.04 * k), ty(nk - 0.12 * k), 0.026, 0.02, dT(0.03), 9, 5, 0.01, 0.3, sg * 0.1, curve=2), ('upperChest', 0.6))
        T(scute_(F, sg * 0.75, 0.5, ty(uc - 0.08 * k), ty(uc - 0.15 * k), 0.012, 0.02, dT(0.035), 9, 5, 0.008, 0.3, -sg * 0.15, curve=1.8), ('chest', 0.4))
        # ribs sweeping around the flank
        for i in range(3):
            y = uc - (0.1 + 0.06 * i) * k
            T(scute_(F, sg * (1.35 + 0.08 * i), 0.6 - 0.05 * i, ty(y + 0.03 * k), ty(y - 0.035 * k), 0.006, 0.018, dT(0.025), 9, 4, 0.006, 0.3, -sg * 0.25, curve=2))
        # shoulder blades
        T(scute_(F, math.pi - sg * 0.65, 0.62, ty(nk - 0.07 * k), ty(uc - 0.08 * k), 0.012, 0.028, dT(0.06), 11, 7, 0.014, 0.3, -sg * 0.1, ribs=1), ('upperChest', 0.6))
        for i in range(2):
            y = ch + (0.0 - 0.07 * i) * k
            T(scute_(F, math.pi - sg * (0.7 - 0.05 * i), 0.5, ty(y + 0.04 * k), ty(y - 0.03 * k), 0.006, 0.016, dT(0.03), 9, 4, 0.008, 0.3, sg * 0.15, curve=2))
    T(scute_(F, 0, 0.3, ty(nk - 0.07 * k), ty(uc - 0.02 * k), 0.03, 0.026, dT(0.06), 9, 7, 0.014, 0.5, root=0.8), ('upperChest', 0.5))
    # belly: broad nested bands
    n = 4; y0, y1 = ch + 0.03 * k, hp + 0.0 * k; st = (y0 - y1) / n
    for i in range(n):
        y = y0 - i * st
        T(scute_(F, 0, 1.0 - 0.1 * i, ty(y + st * 0.6), ty(y - st * 0.9), 0.008 + 0.003 * (n - i), 0.016, dT(0.03), 13, 5, 0.008, 0.15, root=0.9, curve=1.6))
    # spine
    for i in range(6):
        y = nk - 0.06 * k - i * (nk - hp - 0.08 * k) / 6
        T(scute_(F, math.pi, 0.3, ty(y + 0.03 * k), ty(y - 0.06 * k), 0.016, 0.02, dT(0.03), 7, 4, 0.012, 0.4))
        if i < 4:
            p, nn = F.at(math.pi, ty(y - 0.01)), F.nrm(math.pi, ty(y - 0.01)); L = (0.08 - 0.012 * i) * k
            T(spike([p, p + nn * L * 0.7 + [0, 0.01, 0], p + nn * L * 1.2 + [0, L * 0.5, 0]], 0.022 * k, n=6, seg=6, flat=0.5, up=(0, 1, 0)))
    # hips: layered scales
    H = padded(Fm['torso'], 0.02, lambda a, t, R: np.where(t < 0.45, np.maximum.accumulate(np.where(t < 0.45, R, 0)[::-1], 0)[::-1], R))
    sk = []
    for j, (n_, L) in enumerate(((8, 0.16), (8, 0.1))):
        for i in range(n_):
            a = (i + 0.5 * j) / n_ * TAU
            sk.append(scute_(H, a, math.pi / n_ * 1.2, ty(wa - 0.06 * k + 0.02 * j), ty(wa - 0.06 * k - L * k * 0.75), 0.008 + 0.012 * j, 0.025 - 0.008 * j, dT(0.035), 7, 5, 0.008, 0.3, root=0.85, curve=1.8))
    A(s.skirt_w(join(sk), wa, hp - 0.2 * k, 0.8))
    # a war skirt of rough cloth beneath, front and back
    for a0 in (0, math.pi):
        P, N, U, V = patch(H, lambda u, v: a0 + u * (0.42 + 0.1 * v), lambda u, v: ty(wa - 0.05) - dT(0.42) * v * (1 - 0.15 * np.abs(u)) - dT(0.03) * np.sin(u * 9) * v, lambda u, v: (0.012 + 0.05 * v + 0.012 * np.sin(u * 7 + a0) * v) * k, 13, 10)
        g = grid(P); g.outward([0, hp, F.cz]); g.a['hang'] = np.stack([np.clip(V, 0.02, 1) * 0.5, np.clip(1 - (1 - V) * 2, 0, 1)], -1).reshape(-1, 2)
        g.a['shade'] = (1 + 0.15 * np.sin(U * 7 + a0) * V).ravel(); sh = g.a['shade'].copy(); tag(g, 'under', 'rough'); g.a['shade'] = sh; g.a['cut'] = np.full(len(g.v), 8.0)
        A(s.skirt_w(g, wa, s.knee + 0.1, 0.8))

    # shoulders: three overlapping shields and a spur
    c = s.sh + np.array([0.0, -0.005, 0]) * k; S = np.array([0.115, 0.1, 0.125]) * k * (0.9 if fem else 1)
    sh = []
    for i in range(3):
        cc = c + np.array([-0.02 + 0.055 * i, 0.0, 0]) * k; q = 1.05 - 0.14 * i
        R = frame((0.3 - 0.25 * i, 1, 0), (1, -0.3 + 0.25 * i, 0))
        sh.append(dome(cc, R, S * q, 13, 6, (-2.2 + 0.15 * i, 2.2 - 0.15 * i), (0.1 if i == 0 else 0.8, 1.75), keel=0.012 * k, point=0.45,
                       h=lambda u, v: 0.018 * k * v ** 1.5 * (1 - 0.6 * u * u) - 0.01 * k * (1 - v), name='chitin', slot='shell', layer='shell', th=0.009 * k, edges='blr', dark=0.5))
    b = c + np.array([0.0, 0.07, -0.01]) * k
    sh.append(spike([b, b + np.array([0.0, 0.06, -0.03]) * k, b + np.array([0.03, 0.1, -0.09]) * k], 0.026 * k, n=8, seg=7, flat=0.6))
    sh.append(spike([b + [0.05 * k, -0.01 * k, -0.03 * k], b + np.array([0.07, 0.03, -0.07]) * k, b + np.array([0.1, 0.05, -0.12]) * k], 0.018 * k, n=6, seg=6))
    A(pair(s, join(sh), shoulder_w(s, 0.35, 0.8)))

    U_, W_, T_, S_ = (padded(Fm[n], 0.016) for n in ('upper', 'fore', 'thigh', 'shin'))
    A(pair(s, join([scute_(U_, -0.3, 1.6, U_.t(0.4 + 0.2 * i), U_.t(0.62 + 0.2 * i), 0.006, 0.014, 0.12, 9, 5, 0.008, 0.4) for i in range(2)]), 'upperArm'))
    # forearm guards grow back past the elbow into spurs
    fa = [scute_(W_, -0.4, 2.1, W_.t(0.98), W_.t(0.3), 0.012, 0.03, 0.2, 13, 8, 0.014, 0.3, root=0.8, ribs=1),
          scute_(W_, -0.4, 1.9, W_.t(1.02), W_.t(0.7), 0.014, 0.014, 0.12, 11, 5, 0.008, 0.3, root=0.9),
          scute_(W_, 2.6, 1.2, W_.t(0.95), W_.t(0.45), 0.004, 0.012, 0.1, 7, 5, 0.006, 0.4)]
    p = W_.at(-0.6, W_.t(0.3), 0.02 * k); nn = W_.nrm(-0.6, W_.t(0.3))
    fa.append(spike([p + W_.ax * 0.06 * k, p + nn * 0.03 * k - W_.ax * 0.04 * k, p + nn * 0.05 * k - W_.ax * 0.14 * k], 0.024 * k, n=8, seg=7, up=tuple(nn)))
    for i in range(2):
        q = W_.at(-0.6, W_.t(0.5 + 0.18 * i), 0.02 * k)
        fa.append(spike([q, q + nn * 0.03 * k - W_.ax * 0.02 * k, q + nn * 0.045 * k - W_.ax * 0.07 * k], 0.013 * k, n=5, seg=6, up=tuple(nn)))
    A(pair(s, join(fa), 'foreArm'))
    # thighs
    A(pair(s, join([scute_(T_, 0.5, 1.5, T_.t(0.15 + 0.22 * i), T_.t(0.42 + 0.22 * i), 0.01, 0.022, 0.1, 11, 5, 0.012, 0.3, curve=1.8) for i in range(3)] +
                   [scute_(T_, 2.4, 0.9, T_.t(0.3 + 0.25 * i), T_.t(0.55 + 0.25 * i), 0.006, 0.014, 0.1, 7, 5, 0.008, 0.4) for i in range(2)]), 'thigh'))
    # shins and knees
    sn = [scute_(S_, 0.1, 1.9, S_.t(0.95), S_.t(0.2), 0.012, 0.028, 0.18, 13, 8, 0.016, 0.3, root=0.85, ribs=1),
          scute_(S_, 0.1, 1.8, S_.t(1.0), S_.t(0.65), 0.014, 0.016, 0.12, 11, 5, 0.01, 0.3, root=0.9),
          scute_(S_, math.pi, 1.3, S_.t(0.12), S_.t(0.45), 0.006, 0.018, 0.12, 9, 6, 0.01, 0.4),
          scute_(S_, math.pi, 1.1, S_.t(0.4), S_.t(0.7), 0.006, 0.014, 0.1, 9, 5, 0.008, 0.4)]
    p = S_.at(0.1, S_.t(0.12), 0.02 * k)
    sn.append(spike([p - [0, 0.08 * k, 0.01], p + [0, 0.03 * k, 0.035 * k], p + [0, 0.13 * k, 0.04 * k]], 0.03 * k, n=8, seg=7, flat=0.6, up=(0, 0, 1)))
    q = S_.at(1.4, S_.t(0.35), 0.015 * k)
    sn.append(spike([q, q + np.array([0.04, 0.03, -0.02]) * k, q + np.array([0.06, 0.1, -0.05]) * k], 0.016 * k, n=6, seg=6, up=(1, 0, 0)))
    A(pair(s, join(sn), 'shin'))
    # feet: overlapping scales ending in claws
    B_ = foot_form(s, 1.05); ft = [sole(s, B_, 'hide', 'skin', 'skin')]
    for i in range(4):
        ft.append(scute_(B_, 0, 1.9, 0.25 + 0.17 * i, 0.45 + 0.17 * i, 0.006, 0.012, 0.08, 9, 4, 0.008, 0.3, root=0.9))
    ft.append(scute_(B_, 0, 2.2, 0.3, 0.02, 0.006, 0.01, 0.05, 9, 4, 0.008, 0.3))
    for j in (-1, 0, 1):
        p = B_.at(j * 0.7, 0.9, 0.0)
        ft.append(spike([p - [0, 0, 0.03 * k], p + [j * 0.01, 0.0, 0.03 * k], p * [1, 0.2, 1] + [j * 0.015, 0, 0.07 * k]], 0.018 * k, n=6, seg=6, flat=0.8))
    A(pair(s, join(ft), 'foot'))
    s.add('carapace', whole(out), 'shell', 'shell')


def fused_spines(s):
    """The long, swept growths of the Fused: crowns, mantles of blades and a spined back."""
    k = s.k; F = padded(forms(s)['torso'], 0.02); ty = F.t; out = []; A = out.append
    Hm = helm_form(s, -0.004, 0.0); e = Hm.e
    V = lambda *x: np.array(x) * k
    for sg in (1, -1):
        # a crown sweeping back from the temples
        for i, (a, t, L, r) in enumerate(((1.0, 0.8, 0.26, 0.03), (1.4, 0.72, 0.2, 0.024), (1.8, 0.66, 0.14, 0.02))):
            p = Hm.at(sg * a, t, -0.01)
            d = V(sg * (0.3 + 0.12 * i), 0.6 - 0.15 * i, -0.85)
            A(s.rigid(spike([p, p + d * L * 0.35 + V(sg * 0.03, 0.0, 0.01), p + d * L * 0.75 + V(sg * 0.04, 0.02, 0), p + d * L * 1.1 + V(sg * 0.02, 0.06, -0.02)], r * k, n=14, seg=8, flat=0.55, up=(sg, 0.3, 0), ridges=6), 'head'))
        # a mantle of blades over each shoulder
        c = s.sh * [sg, 1, 1]
        for i, (L, r) in enumerate(((0.26, 0.045), (0.2, 0.038), (0.14, 0.03))):
            p = c + V(sg * (-0.07 + 0.05 * i), 0.07 - 0.005 * i, -0.02 - 0.01 * i)
            d = V(sg * (-0.1 + 0.3 * i), 1.0 - 0.1 * i, -0.6 - 0.1 * i)
            m = spike([p - V(0, 0.03, 0), p + d * L * 0.4 + V(sg * 0.02, 0, 0.02), p + d * L * 0.8, p + d * L * 1.05 + V(-sg * 0.02, 0.03, -0.05)], r * k, n=12, seg=8, flat=0.45, up=(0, 0, 1), ridges=5)
            sd = 'L' if sg > 0 else 'R'; A(one_w(m, **{'shoulder' + sd: 0.75 - 0.15 * i, 'upperArm' + sd: 0.25 + 0.15 * i}))
        # blades fanning from the shoulder blades
        for i in range(2):
            p = F.at(math.pi - sg * (0.5 + 0.25 * i), ty(s.J['upperChest'][1] - 0.05 * i * k), 0.0); L = 0.3 - 0.06 * i
            A(one_w(spike([p, p + V(sg * 0.08, 0.06, -0.12) * L * 3, p + V(sg * (0.16 + 0.04 * i), 0.2 - 0.08 * i, -0.2) * L * 3.2], 0.03 * k, n=10, seg=7, flat=0.45, up=(0, 0, -1)), upperChest=1))
    for i in range(7):
        y = s.necky - 0.04 * k - i * 0.065 * k; p = F.at(math.pi, ty(y), 0.0); L = (0.26 - 0.028 * i)
        A(one_w(spike([p, p + V(0, 0.3, -0.6) * L, p + V(0, 0.75, -0.9) * L], 0.03 * k, n=9, seg=7, flat=0.45, up=(0, 1, 0)), **{('upperChest' if i < 3 else 'chest'): 1}))
    s.add('spines', join(out), 'shell', 'shell')


def train(s):
    """The trailing robes of the Heavenly Ones, in long separate falls."""
    k = s.k; out = []
    F = padded(forms(s)['torso'], 0.055); cz = F.cz
    def fall(a0, aw, L, seed, lift, slot, layer='cloth'):
        r = np.random.default_rng(seed); ph = r.uniform(0, 6, 3)
        u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, 1, 20) ** 1.1)
        y0 = s.waist - 0.03 * k; r0 = F.rad(a0, F.t(y0))[0]
        A = a0 + u * aw * (1 + 0.5 * v) * (1 - 0.5 * sstep(0.75, 1, v)) + 0.08 * np.sin(v * 4 + ph[0]) * v
        wave = np.sin(u * 5 + ph[1] + v * 2) * 0.7 + 0.3 * np.sin(u * 11 + ph[2])
        R = r0 + (lift + 0.05 * np.sqrt(v) + 0.08 * v ** 1.5 + 0.035 * wave * (0.2 + v)) * k
        y = y0 - L * k * v * (1 - 0.12 * np.abs(u) ** 2 * sstep(0.6, 1, v))
        back = 0.35 * k * v ** 2
        P = np.stack([np.sin(A) * R, y, cz + np.cos(A) * R - back], -1)
        g = grid(P).outward([0, y0 - 0.5, cz]); g.a['shade'] = (1 + 0.2 * wave * v).ravel()
        g.a['hang'] = np.stack([np.clip(v, 0.02, 1), np.clip(1 - np.minimum((1 - v) * L, (1 - np.abs(u)) * aw * R) / 0.2, 0, 1)], -1).reshape(-1, 2)
        sh = g.a['shade'].copy(); tag(g, slot, layer); g.a['shade'] = sh; g.a['cut'] = np.full(len(g.v), 4.0)
        out.append(s.skirt_w(g, y0, 0.0, 0.6))
    fall(math.pi, 0.9, 1.3, 1, 0.0, 'accent', 'brocade')
    for sg in (1, -1):
        fall(sg * 2.1, 0.5, 1.25, 2 + sg, 0.012, 'accent', 'brocade'); fall(sg * 1.3, 0.32, 1.1, 5 + sg, 0.02, 'accent'); fall(sg * 0.55, 0.22, 0.75, 8 + sg, 0.025, 'accent')
    fall(math.pi, 0.5, 1.0, 11, 0.03, 'accent')
    w = ring_strap(F, F.t(s.waist - 0.03 * k), 0.03, 0.03, 36, 'accent', 'cloth', 'strap', 0.06)
    out.append(one_w(w, hips=1))
    s.add('train', whole(out), 'accent', 'cloth')


def armour(s):
    half_armour(s); shardplate(s); carapace(s); fused_spines(s); train(s)
    s.add('hide', hide(s), 'skin', 'skin')
