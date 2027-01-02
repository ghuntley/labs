# Tailored garments. Runs inside chars.py and shares its helpers.
# Fitted cloth is cut from the body and creased where cloth creases; trims, seams
# and fastenings are laid onto the garment's own surface so nothing floats.

# Which pattern of seams and embroidery the shader draws: see js/cast.js.
CUT = dict(none=0, coat=1, gown=2, shirt=3, robe=4, legs=5, boot=6, vest=7, skirt=8, braid=9, quilt=10)


class Surf:
    """The outside of a garment, for laying things onto it."""
    def __init__(s, f, m):
        s.f, s.m = f, m.normals(); s.tree = bvh(m); s.kd = cKDTree(m.v)

    def hit(s, o, d, far=2.0):
        r = s.tree.ray_cast(Vector(o), Vector(d), far)
        return (np.array(r[0]), np.array(r[1])) if r[0] is not None else (None, None)

    def at(s, x, y, back=False, lift=0.0):
        sg = -1 if back else 1
        p, n = s.hit((x, y, sg * 1.0), (0, 0, -sg))
        if p is None:
            i = s.kd.query([x, y, sg * 0.15])[1]; p, n = s.m.v[i] * [0, 0, 1] + [x, y, 0], s.m.n[i]
        if n[2] * sg < 0: n = -n
        return p + n * lift * s.f.k, n

    def top(s, x, z, lift=0.0):
        p, n = s.hit((x, 3.0, z), (0, -1, 0))
        if p is None: i = s.kd.query([x, s.f.sh[1] + 0.1, z])[1]; p, n = s.m.v[i], s.m.n[i]
        if n[1] < 0: n = -n
        return p + n * lift * s.f.k, n

    def bind(s, m):
        """Gives a trimming the weights of the cloth under it."""
        d, i = s.kd.query(m.v, 4); w = 1 / (d + 0.005) ** 2; w /= w.sum(1, keepdims=True)
        m.a['w'] = (s.m.a['w'][i] * w[..., None]).sum(1); return m

    def path(s, pts, n=16, back=False, lift=0.002):
        P = spline([[x, y, 0] for x, y in pts], n) if len(pts) > 2 else np.linspace([*pts[0], 0], [*pts[1], 0], n)
        hits = [s.at(x, y, back, lift) for x, y, _ in P]
        Q = np.array([h[0] for h in hits]); N = np.array([h[1] for h in hits])
        for _ in range(3): Q[1:-1, 2] = Q[1:-1, 2] * 0.5 + (Q[:-2, 2] + Q[2:, 2]) * 0.25; N[1:-1] = (N[:-2] + N[1:-1] + N[2:]) / 3
        return Q, norm(N)

    def strip(s, pts, w, th=0.004, n=16, back=False, lift=0.0):
        """A flat band with bevelled edges, moulded to the cloth across its width."""
        k = s.f.k; Q, N = s.path(pts, n, back, 0.0)
        T = norm(np.gradient(Q, axis=0) * [1, 1, 0]); S = np.stack([-T[:, 1], T[:, 0], 0 * T[:, 0]], 1)
        prof = [(-1, -1.5), (-1, 0.6), (-0.75, 1), (0, 1.05), (0.75, 1), (1, 0.6), (1, -1.5)]
        cols = [-1, -0.5, 0, 0.5, 1]
        Z = np.array([[s.at(*(q + sd * c * w * k)[:2], back)[0][2] for c in cols] for q, sd in zip(Q, S)])
        sg = -1 if back else 1
        for _ in range(2): Z[1:-1] = sg * np.maximum(sg * Z[1:-1], sg * (Z[:-2] + Z[2:]) / 2)
        P = np.zeros((n, len(prof), 3))
        for j, (a, b) in enumerate(prof):
            z = np.array([np.interp(a, cols, row) for row in Z])
            P[:, j] = Q + S * a * w * k; P[:, j, 2] = z + sg * (lift + 0.0015 + th * b) * k
        m = grid(P); m.outward(Q.mean(0) - [0, 0, sg])
        return s.bind(m.normals())

    def stud(s, x, y, r=0.007, back=False, lift=0.002):
        p, n = s.at(x, y, back, lift); k = r * s.f.k
        b = lathe([(1.0, -0.3), (1.0, 0.25), (0.8, 0.5), (0.45, 0.45), (0.3, 0.7), (0.01, 0.75)], 10).xf(s=k).xf(look(n), p)
        return s.bind(b)


def band(Q, N, w, th):
    Q, N = np.asarray(Q), np.asarray(N); T = norm(np.gradient(Q, axis=0)); S = norm(np.cross(T, N))
    w = np.broadcast_to(np.asarray(w, float), (len(Q),))[:, None]
    prof = [(-1, -0.6), (-1, 0.5), (-0.8, 1), (0.8, 1), (1, 0.5), (1, -0.6)]
    P = np.stack([Q + S * w * a + N * th * b for a, b in prof], 1)
    m = grid(P); m.outward(Q.mean(0) - N.mean(0) * 0.5)
    return autosmooth(m, 50)


def cut(m, kind):
    m.a['cut'] = np.full(len(m.v), float(CUT[kind])); return m


def creases(s, m, amp=1.0, seed=0, stiff=0.0):
    """Sculpts the folds of worn cloth into a fitted garment: rings at elbows, wrists and
    knees, gathers above the belt and pulls from the armpits."""
    k = s.k; v = m.v / k; x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; sg = np.sign(v[:, 0])
    el, wr, sh = s.el / k, s.wr / k, s.sh / k; wa = s.waist / k; kn = s.knee / k; hip = s.hipy / k; lx = s.J['thighL'][0] / k
    ph = seed * 1.7 + sg * 2.1
    g = lambda d, w: np.exp(-(d / w) ** 2)
    ridge = lambda t: np.sin(t) * 0.6 + 0.4 * np.sin(2 * t + 1.0) - 0.3 * (np.abs(np.sin(t * 0.5)) ** 8)
    # sleeves
    arm = sstep(sh[0] - 0.02, sh[0] + 0.06, x) * (y > wa)
    a = np.arctan2(y - el[1], z - el[2])
    t = x * 150 + 1.6 * np.sin(a * 1.0 + ph) + 0.8 * np.sin(a * 2 + x * 20 + ph)
    f = arm * (ridge(t) * (g(x - el[0], 0.09) * 0.0065 * (0.6 + 0.4 * np.cos(a)) + g(x - (wr[0] - 0.07), 0.06) * 0.004 + g(x - (sh[0] + 0.1), 0.06) * 0.003))
    # torso
    tor = (1 - arm) * sstep(hip - 0.1, hip, y)
    b = np.arctan2(v[:, 0], z)
    t = b * 13 + 1.5 * np.sin(b * 3 + ph) + (y - wa) * 25 * np.sin(b * 2 + seed)
    f = f + tor * ridge(t) * g(y - (wa + 0.06), 0.07) * 0.0055
    # pulls running from the armpit toward the breastbone and down the back
    t = (y * 0.8 - x * 0.9) * 110 + np.sin(y * 30 + ph) * 1.2
    f = f + tor * ridge(t) * g(x - 0.13, 0.06) * g(y - (sh[1] - 0.14), 0.09) * 0.004
    # legs
    leg = sstep(hip, hip - 0.12, y) * (1 - arm)
    c = np.arctan2(x - lx, z)
    t = y * 120 + 1.5 * np.sin(c + ph) + 0.7 * np.sin(c * 2 + y * 15)
    f = f + leg * ridge(t) * (g(y - kn, 0.08) * 0.007 * (0.7 - 0.3 * np.cos(c)) + g(y - (kn - 0.1), 0.05) * 0.004)
    t = (y + (x - lx) * 0.8) * 90 + ph
    f = f + leg * ridge(t) * g(y - (hip - 0.13), 0.08) * 0.005
    f = f * amp * (1 - stiff * 0.5)
    n = vnormals(m.v, m.t)
    m.v = m.v + n * ((f + 0.002 * amp) * k)[:, None]
    m.n = None; m.normals()
    m.a['shade'] = m.a.get('shade', np.ones(len(m.v))) * (1 + np.clip(f / 0.006, -1, 1) * 0.1)
    return m


def fitted(s, field, off, sm, cuts, ratio=0.6, amp=1.0, seed=0, kind='shirt', flare=None):
    m = s.shell(field, off, sm, cuts, ratio=ratio, flare=flare)
    return cut(creases(s, m, amp, seed), kind)


def hang(s, *a, kind='skirt', **kw):
    """Fig.drape with enough columns to carry deep, uneven folds."""
    a = list(a); a[4] = int(a[4] * 1.5); a[5] = int(a[5] * 1.25); a[7] = a[7] * 1.5
    m = s.drape(*a, **kw); m.rc = (a[5], a[4] + (0 if not kw.get('gap') and not kw.get('gap0') else 1)); return cut(m, kind)


def edge_band(s, m, w=0.012, th=0.003, inset=0.0, sides=True, bottom=True):
    """Braid laid along the open edges and hem of a drape, following every fold."""
    R, C = m.rc; P = m.v.reshape(R, C, 3); N = m.n.reshape(R, C, 3); W8 = m.a['w'].reshape(R, C, -1); out = []
    closed = C % 2 == 0 and abs(P[-1, 0, 0]) < 1e-6
    W, I0, th = w * 2 * s.k, inset * s.k, th * s.k

    def lay(P, N, W8, close=False):
        # P[i] runs inward from the edge
        d = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)])
        rows, ws = [], []
        for f, h in ((0, -1.0), (0.0, 0.7), (0.15, 1), (0.5, 1), (0.85, 1), (1, 0.7), (1, -1.0)):
            x = np.minimum(I0 + f * W, d[-1] * 0.98); i = np.clip((d < x).sum(0) - 1, 0, len(P) - 2); j = np.arange(P.shape[1])
            t = ((x - d[i, j]) / np.maximum(d[i + 1, j] - d[i, j], 1e-6))[:, None]
            q = P[i, j] * (1 - t) + P[i + 1, j] * t; n = norm(N[i, j] * (1 - t) + N[i + 1, j] * t)
            rows.append(q + n * (0.0015 + th * h)); ws.append(W8[i, j])
        g = grid(np.array(rows), close); g.a['w'] = np.concatenate(ws)
        c = np.array(rows).mean((0, 1)); nn = N[0].mean(0)
        g.outward(c - nn if not close else c); out.append(g)
    if bottom: lay(P[::-1], N[::-1], W8[::-1], closed)
    if sides and not closed:
        lay(P.transpose(1, 0, 2), N.transpose(1, 0, 2), W8.transpose(1, 0, 2)); lay(P.transpose(1, 0, 2)[::-1], N.transpose(1, 0, 2)[::-1], W8.transpose(1, 0, 2)[::-1])
    return cut(join(out), 'braid')


def stand_collar(s, h, pad, gap, th=0.006, flare=0.006):
    """A collar with thickness, rolled at the top."""
    k = s.k; mask = (gw('neck') + gw('head')) > 0.5
    r0, cz = s.ring(s.necky + 0.02 * k, 64, 0.0, mask=mask)
    closed = gap == 0; ang = np.linspace(gap, 2 * math.pi - gap, 32, endpoint=not closed)
    rad = np.interp(ang, np.linspace(0, 2 * math.pi, 65), np.append(r0, r0[0])) + pad * k
    prof = [(0, 0.024), (0.3, 0.008), (0.6, 0.004 + flare * 0.3), (0.97, 0.004 + flare), (1.02, 0.004 + flare - th * 0.5), (0.97, 0.004 + flare - th), (0.3, 0.0 - th * 0.5)]
    P = []
    for t, e in prof:
        # the front corners of an open collar are cut back
        cutb = 0 if closed else 0.012 * sstep(gap + 0.5, gap, np.minimum(ang, 2 * math.pi - ang)) * t
        y = s.necky - 0.03 * k + (h * t - cutb) * k - 0.022 * k * np.cos(ang)
        P.append(np.stack([np.sin(ang) * (rad + e * k), y, cz + np.cos(ang) * (rad + e * k)], -1))
    P = np.array(P); m = grid(P, close=closed).outward([0, s.necky, cz])
    return neck_w(m), P


def neck_w(m):
    w = np.zeros((len(m.v), NT)); w[:, TI['neck']] = 0.5; w[:, TI['upperChest']] = 0.5; m.a['w'] = w; return m


def collar_trim(s, P, closed, w=0.005):
    c = P[3].mean(0) * [0, 1, 0] + [0, 0, P[3][:, 2].mean()]
    Q = P[3] * 0.75 + P[2] * 0.25; N = norm((Q - c) * [1, 0, 1])
    if closed: Q, N = np.concatenate([Q, Q[:1]]), np.concatenate([N, N[:1]])
    out = [band(Q, N, w * s.k, 0.002 * s.k)]
    if not closed:
        for j, i in ((0, 1), (-1, -2)):
            E = P[1:4, j]; I = norm(P[1:4, i] - E); out.append(band(E + I * w * s.k, norm((E - c) * [1, 0, 1]), w * s.k, 0.002 * s.k))
    return cut(neck_w(join(out)), 'braid')


def sleeve(s, a, b, bone, prof, seg=16, folds=0.0, seed=0, sq=1.0):
    """A turned cuff or loose sleeve around a limb. prof: [(t, extra radius)]."""
    ts = np.array([p[0] for p in prof]); ex = np.array([p[1] for p in prof])
    R = np.array([s.limb_r(bone + 'L', min(max(t, 0.1), 0.9), a, b) for t in ts])
    R = np.convolve(np.pad(R, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid')
    ang = np.linspace(0, 2 * math.pi, seg, endpoint=False); ax = norm(b - a)
    u1 = norm(np.cross(ax, [0, 0, 1.0])); u2 = np.cross(ax, u1)
    P = []
    for i, t in enumerate(ts):
        rr = (R[i] + ex[i] + folds * (i / (len(ts) - 1)) * (np.sin(ang * 5 + seed + t * 3) * 0.7 + 0.3 * np.sin(ang * 8 + seed))) * s.k
        P.append(a + (b - a) * t + (np.cos(ang)[:, None] * u1 * sq + np.sin(ang)[:, None] * u2) * rr[:, None])
    return grid(np.array(P), True).outward((a + b) / 2)


def clothing(s):
    k = s.k; ax = lambda v: np.abs(v[:, 0])
    armw = gw(*side('upperArm', 'foreArm', 'hand')); headw = gw('head')
    neck_cut = ((0, s.necky + 0.035 * k, s.J['neck'][2]), tuple(norm([0, 1, 0.35])))
    wrist = lambda d=0.0: [((sg * (s.wr[0] - d * k), 0, 0), (sg, 0, 0)) for sg in (1, -1)]
    elbow = lambda d=0.0: [((sg * (s.el[0] + d * k), 0, 0), (sg, 0, 0)) for sg in (1, -1)]
    below = lambda y: ((0, y, 0), (0, -1, 0)); above = lambda y: ((0, y, 0), (0, 1, 0))
    upper = lambda lo: (lambda v: (v[:, 1] > lo - 0.06) & (headw < 0.5) & (gw(*side('hand')) < 0.6))
    hips = s.hipy - 0.02 * k; wa, nk = s.waist, s.necky
    X = lambda x, y: (x * k, y)

    s.add('suit', s.shell(lambda v: (headw < 0.5) & (gw(*side('hand')) < 0.5), 0.006, 8, [neck_cut] + wrist(), ratio=0.22), 'under', 'cloth', 0.8)

    # shirts: loose through the body, gathered at the wrist
    loose_ = lambda o, e: (lambda v: o + e * sstep(wa + 0.15 * k, wa, v[:, 1]) + e * 0.8 * sstep(s.sh[0], s.el[0], ax(v)) * sstep(s.wr[0], s.wr[0] - 0.08 * k, ax(v)))
    sh = fitted(s, upper(hips), loose_(0.013, 0.01), 10, [neck_cut, below(hips)] + wrist(0.01), 0.55, 1.2, 1)
    s.add('shirt', sh, 'second', 'cloth'); S = Surf(s, sh)
    s.add('shirt', S.strip([X(0, nk - 0.03 * k), X(0, nk - 0.17 * k)], 0.011, 0.003, 8), 'second', 'cloth', 0.85)
    for i in range(3):
        y = nk - (0.06 + i * 0.035) * k; s.add('shirt', S.strip([X(-0.014, y), X(0.014, y - 0.02 * k)], 0.0025, 0.006, 3), 'leather', 'leather')
    s.add('shirt', cut(both(s, sleeve(s, s.el, s.wr, 'foreArm', [(0.84, 0.012), (0.86, 0.02), (0.97, 0.02), (0.99, 0.012)], 14), 'foreArm'), 'shirt'), 'second', 'cloth', 0.9)
    tu = fitted(s, upper(hips), loose_(0.015, 0.012), 10, [((0, nk + 0.01 * k, s.J['neck'][2]), tuple(norm([0, 1, 0.5]))), below(hips)] + elbow(0.06), 0.55, 1.4, 2)
    s.add('tunic', tu, 'second', 'rough'); S = Surf(s, tu)
    s.add('tunic', S.strip([X(0, nk - 0.07 * k), X(0, nk - 0.16 * k)], 0.012, 0.003, 6), 'second', 'rough', 0.8)
    s.add('tunic', cut(both(s, sleeve(s, s.el, s.wr, 'foreArm', [(0.1, 0.018), (0.12, 0.027), (0.17, 0.03), (0.22, 0.028), (0.23, 0.016)], 14, 0.002), 'foreArm'), 'shirt'), 'second', 'rough', 0.9)
    s.add('tails', hang(s, wa - 0.02, s.hipy - 0.2 * k, 0.12, 0.03, 48, 8, 11, 0.014, seed=1), 'second', 'rough')

    legs = lambda v: (v[:, 1] < wa + 0.06) & (v[:, 1] > s.ankle) & (armw < 0.1)
    s.add('trousers', fitted(s, legs, lambda v: 0.012 + 0.014 * sstep(s.hipy, s.knee, v[:, 1]) * sstep(s.ankle + 0.1, s.knee - 0.12, v[:, 1]), 10,
                             [above(wa), below(s.ankle + 0.08 * k)], 0.7, 1.3, 3, 'legs'), 'under', 'cloth')
    s.add('boots', cut(boots2(s), 'boot'), 'leather', 'leather')
    s.add('belt', belt2(s, wa - 0.01, 0.035), 'leather', 'leather')

    # --- Alethi officer's coat: fitted, high collar, double-breasted, knee-length split skirts
    coat = fitted(s, upper(s.hipy), lambda v: 0.02 + 0.004 * sstep(s.sh[0] - 0.08, s.sh[0], ax(v)) * sstep(s.sh[0] + 0.1, s.sh[0], ax(v)), 14, [neck_cut, below(wa - 0.06 * k)] + wrist(0.0), 0.6, 0.8, 4, 'coat')
    s.add('coat', coat, 'main', 'cloth'); S = Surf(s, coat)
    hem = s.knee - 0.04 * k
    sk = hang(s, wa + 0.01, hem, 0.13, 0.032, 56, 12, 10, 0.016, gap=0.38, gap0=0.02, seed=2, hem=lambda a: 0.05 * np.maximum(np.cos(a), 0) ** 2, kind='coat')
    s.add('coat', sk, 'main', 'cloth')
    s.add('coat', edge_band(s, sk, 0.008, 0.002), 'trim', 'cloth', 0.85)
    s.add('coat', edge_band(s, sk, 0.003, 0.002, inset=0.024), 'trim', 'cloth', 0.75)
    c, P = stand_collar(s, 0.064, 0.012, 0.42); s.add('coat', c, 'main', 'cloth'); s.add('coat', collar_trim(s, P, False), 'trim', 'cloth')
    # the overlapping front, piped along its edge, with two rows of buttons
    top, bot = nk - 0.045 * k, wa + 0.01
    lap = [X(0.03, top), X(0.075, top - 0.07 * k), X(0.07, (top + bot) / 2), X(0.05, bot)]
    s.add('coat', cut(S.strip(lap, 0.006, 0.004, 24), 'braid'), 'trim', 'cloth', 0.85)
    for i in range(6):
        t = i / 5; y = wa + 0.07 * k + t * (top - wa - 0.15 * k); x = (0.03 + 0.012 * t) * k
        for sg in (1, -1): s.add('coat', S.stud(sg * x, y, 0.0075, lift=0.001), 'trim', 'metal')
    # shoulder boards moulded to the shoulder
    xs = np.linspace(s.sh[0] - 0.1 * k, s.sh[0] - 0.005 * k, 8); P = []
    for i, x in enumerate(xs):
        w = (0.016 + 0.01 * i / 7) * k; row = []
        for c, h in ((-1, -0.004), (-1, 0.004), (-0.7, 0.007), (0, 0.008), (0.7, 0.007), (1, 0.004), (1, -0.004)):
            p, _ = S.top(x, s.sh[2] + c * w); row.append(p + [0, h * k, 0])
        P.append(row)
    P = np.array(P); P[1:-1, :, 1] = (P[:-2, :, 1] + 2 * P[1:-1, :, 1] + P[2:, :, 1]) / 4
    s.add('coat', cut(S.bind(grid(P).outward(P[4, 3] - [0, 1, 0]).both()), 'braid'), 'trim', 'cloth', 0.8)
    s.add('coat', S.bind(sphere(0.007 * k, 8, 5, (1, 0.6, 1)).xf(o=P[1, 3]).both()), 'trim', 'metal')
    # turned cuffs with a band of braid and buttons
    s.add('coat', cut(both(s, sleeve(s, s.el, s.wr, 'foreArm', [(0.74, 0.018), (0.75, 0.027), (0.78, 0.028), (0.97, 0.027), (1.0, 0.026), (1.0, 0.016)], 16), 'foreArm'), 'coat'), 'second', 'cloth')
    s.add('coat', cut(both(s, sleeve(s, s.el, s.wr, 'foreArm', [(0.77, 0.027), (0.775, 0.031), (0.82, 0.031), (0.825, 0.027)], 16), 'foreArm'), 'braid'), 'trim', 'cloth')
    # buttons at the back waist
    for sg in (1, -1): s.add('coat', S.stud(sg * 0.05 * k, wa + 0.06 * k, 0.008, back=True), 'trim', 'metal')

    # --- bridgeman vest: thick padded leather, laced and strapped
    vest = s.shell(lambda v: upper(hips)(v) & (armw < 0.5), 0.03, 14, [((0, nk - 0.01, s.J['neck'][2]), tuple(norm([0, 1, 0.6]))), below(s.hipy + 0.02)] +
                   [((sg * (s.sh[0] - 0.02 * k), s.sh[1], 0), (sg, -0.15, 0)) for sg in (1, -1)], ratio=0.5)
    halves = []
    for sg in (1, -1):
        h_ = bisect(vest, [((0, 0, 0), (-sg, 0, 0))])
        h_ = bisect(h_, [((sg * 0.025 * k, wa, 0), (-sg, 0, 0), lambda c: c[2] > 0.02 and c[1] < nk - 0.02)])
        halves.append(h_)
    V0 = join(halves); S = Surf(s, V0)
    s.add('vest', cut(join([solidify(h_, 0.012 * k) for h_ in halves]), 'vest'), 'leather', 'leather')
    for sg in (1, -1):
        s.add('vest', S.strip([X(sg * 0.036, s.hipy + 0.03), X(sg * 0.036, nk - 0.16 * k)], 0.008, 0.005, 12), 'leather', 'leather', 0.7)
        # shoulder padding in three rolls
        for j in (-1, 0, 1):
            xs = np.linspace(s.sh[0] - 0.11 * k, s.sh[0] - 0.035 * k, 6)
            Q = np.array([S.top(sg * x, s.sh[2] + j * 0.035 * k, 0.004)[0] for x in xs])
            for _ in range(2): Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
            s.add('vest', S.bind(tube(Q, np.array([0.6, 1, 1, 1, 1, 0.6]) * 0.019 * k, 8, squash=0.6)), 'leather', 'rough', 1.2)
    for i in range(4):
        y = wa + (0.06 + i * 0.045) * k; z = S.at(0.04 * k, y)[0][2]
        for d in (1, -1): s.add('vest', S.bind(tube([[-0.04 * k, y, z], [0, y - d * 0.02 * k, z + 0.004], [0.04 * k, y - d * 0.04 * k, z]], 0.003 * k, 5)), 'second', 'rough', 0.7)

    # --- havah: high-collared gown, long sleeves, covered safehand, buttoned along the side
    bod = fitted(s, upper(s.hipy), 0.012, 14, [neck_cut, below(wa - 0.05 * k)] + wrist(0.0), 0.6, 0.6, 5, 'gown')
    s.add('gown', bod, 'main', 'brocade'); S = Surf(s, bod)
    g = hang(s, wa + 0.01, 0.03 * k, 0.12, 0.022, 72, 16, 13, 0.03, seed=3, follow=0.75, back=0.05, kind='gown')
    s.add('gown', g, 'main', 'brocade')
    s.add('gown', edge_band(s, g, 0.012, 0.002, inset=0.03), 'second', 'brocade')
    c, P = stand_collar(s, 0.058, 0.009, 0.0, 0.005, 0.004); s.add('gown', c, 'main', 'brocade'); s.add('gown', collar_trim(s, P, True, 0.006), 'trim', 'cloth')
    top = nk - 0.05 * k
    side_ = [X(0.0, top), X(0.06, top - 0.05 * k), X(0.1, top - 0.14 * k), X(0.085, wa + 0.02)]
    s.add('gown', cut(S.strip(side_, 0.008, 0.003, 24), 'braid'), 'trim', 'cloth', 0.75)
    Q, N = S.path(side_, 9, lift=0.004)
    for q, n in list(zip(Q, N))[1:-1]: s.add('gown', S.bind(sphere(0.0055 * k, 8, 5).xf(o=q)), 'trim', 'metal')
    # a fitted waistband
    wb = s.drape(wa + 0.045 * k, wa - 0.015 * k, 0.0, 0.03, 48, 4, 5, 0.0, hem=lambda a: -0.03 * np.maximum(np.cos(a), 0) ** 4); wb.rc = (4, 48)
    s.add('gown', cut(wb, 'gown'), 'second', 'brocade'); s.add('gown', edge_band(s, wb, 0.005, 0.004), 'trim', 'cloth')
    pep = hang(s, wa + 0.0, s.hipy - 0.2 * k, 0.17, 0.04, 56, 8, 11, 0.014, gap=0.75, gap0=0.15, seed=4, hem=lambda a: -0.12 * np.maximum(np.cos(a), 0), kind='gown')
    s.add('gown', pep, 'second', 'brocade')
    s.add('gown', edge_band(s, pep, 0.007, 0.002), 'trim', 'cloth', 0.7)
    # safehand sleeve: long, soft and gathered
    ts = np.linspace(0, 1, 12); ang = np.linspace(0, 2 * math.pi, 20, endpoint=False); a0, a1 = s.wr - [0.06 * k, 0, 0], s.wr + [0.18 * k, -0.02, 0]
    P = []
    for t in ts:
        r = np.interp(t, [0, 0.2, 0.6, 0.85, 1], [0.04, 0.047, 0.056, 0.05, 0.004]) * k * (1 + 0.08 * np.sin(ang * 6 + t * 5) * math.sin(t * 3.1))
        P.append(a0 + (a1 - a0) * t + np.stack([0 * ang, np.cos(ang) * r * 0.8, np.sin(ang) * r], 1))
    safe = grid(np.array(P), True).outward((a0 + a1) / 2); w = np.zeros((len(safe.v), NT)); f = sstep(s.wr[0] - 0.04, s.wr[0] + 0.04, safe.v[:, 0]); w[:, TI['handL']] = f; w[:, TI['foreArmL']] = 1 - f; safe.a['w'] = w
    s.add('gown', cut(safe, 'gown'), 'main', 'brocade')
    cf = sleeve(s, s.el, s.wr, 'foreArm', [(0.86, 0.01), (0.87, 0.02), (0.99, 0.022), (1.0, 0.01)], 16).mirror()
    s.add('gown', cut(s.rigid(cf, 'foreArmR'), 'braid'), 'trim', 'cloth', 0.9)

    # --- robe
    rb = fitted(s, upper(s.hipy), 0.024, 14, [neck_cut, below(wa - 0.06 * k)] + wrist(0.02), 0.55, 1.3, 6, 'robe')
    s.add('robe', rb, 'main', 'rough'); S = Surf(s, rb)
    rs = hang(s, wa + 0.02, 0.08 * k, 0.13, 0.036, 64, 14, 12, 0.03, seed=5, follow=0.75, kind='robe')
    s.add('robe', rs, 'main', 'rough'); s.add('robe', edge_band(s, rs, 0.015, 0.002, inset=0.01), 'second', 'rough')
    sl = sleeve(s, s.el, s.wr, 'foreArm', [(0.0, 0.026), (0.3, 0.034), (0.6, 0.042), (0.9, 0.058), (0.96, 0.06), (0.95, 0.05), (0.7, 0.03)], 20, 0.008, 2)
    sl.a['slot'] = np.repeat([SLOT['main']] * 3 + [SLOT['second']] * 3 + [SLOT['main']], 20).astype(float)
    s.add('robe', cut(both(s, sl, 'foreArm'), 'robe'), 'main', 'rough')
    s.add('robe', sash2(s, 0.045), 'second', 'cloth')
    # crossed wrap over the chest
    s.add('robe', cut(S.strip([X(0.07, nk - 0.06 * k), X(0.02, nk - 0.2 * k), X(-0.07, wa + 0.04)], 0.02, 0.005, 18), 'robe'), 'second', 'rough')
    s.add('robe', cut(S.strip([X(-0.07, nk - 0.06 * k), X(-0.04, nk - 0.13 * k), X(0.0, nk - 0.2 * k)], 0.02, 0.004, 10), 'robe'), 'second', 'rough', 0.9)
    s.add('robe', cowl(s), 'second', 'rough')

    # --- commoner skirt and sash
    cs = hang(s, wa, 0.14 * k, 0.15, 0.03, 64, 12, 12, 0.03, seed=6, follow=0.75)
    s.add('skirt', cs, 'main', 'rough'); s.add('skirt', edge_band(s, cs, 0.018, 0.003, inset=0.03), 'accent', 'rough')
    s.add('sash', sash2(s, 0.04), 'accent', 'cloth')
    z0 = front(s, 0.08 * k, s.hipy, 0.075)[2]
    for j, (dx, L) in enumerate(((0.0, 0.34), (0.05, 0.26))):
        P = np.array([[[x * (1 + 0.5 * t) + 0.01 * math.sin(t * 5 + j), -t * L, 0.012 * math.sin(x * 90 + j) * (0.4 + t)] for x in np.linspace(-0.03, 0.03, 7)] for t in np.linspace(0, 1, 10)]) * k
        tab = grid(P); tab.v += [(0.07 + dx) * k, wa - 0.02, z0 + j * 0.008]; tab.v[:, 2] += (wa - tab.v[:, 1]) * 0.14
        s.add('sash', s.skirt_w(tab.outward([0, s.hipy, -1]), wa, s.knee), 'accent', 'cloth', 1 - 0.1 * j)
    s.add('sash', s.rigid(sphere(0.03 * k, 10, 6, (1.2, 0.9, 0.7)).xf(o=(0.09 * k, wa - 0.005, z0 - 0.005)), 'hips'), 'accent', 'cloth', 0.9)

    # --- cape
    s.add('cape', cut(cape(s), 'skirt'), 'accent', 'cloth')
    for sg in (1, -1): s.add('cape', s.rigid(lathe([(1, 0), (1, 0.3), (0.7, 0.4), (0.6, 0.6), (0.01, 0.7)], 12).xf(s=0.024 * k).xf(look([0, 0.2, 1]), front(s, sg * 0.12 * k, nk - 0.07 * k, 0.035)), 'upperChest'), 'trim', 'metal')
    a, b = front(s, -0.12 * k, nk - 0.07 * k, 0.045), front(s, 0.12 * k, nk - 0.07 * k, 0.045)
    s.add('cape', s.rigid(tube(spline([a, (a + b) / 2 + [0, -0.04 * k, 0.03 * k], b], 10), 0.005 * k, 6), 'upperChest'), 'trim', 'metal')

    br = sleeve(s, s.el, s.wr, 'foreArm', [(0.35, 0.012), (0.37, 0.024), (0.5, 0.022), (0.9, 0.022), (0.94, 0.025), (0.95, 0.014)], 14)
    st = [tag(sleeve(s, s.el, s.wr, 'foreArm', [(t, 0.02), (t + 0.005, 0.028), (t + 0.06, 0.028), (t + 0.065, 0.02)], 14), 'leather', 'leather', 0.6) for t in (0.48, 0.72)]
    s.add('bracers', both(s, join([tag(br, 'leather', 'leather'), *st]), 'foreArm'), 'leather', 'leather')


def cowl(s):
    """A hood thrown back, lying in rolls around the neck."""
    k = s.k; n = 40; ang = np.linspace(0, 2 * math.pi, n, endpoint=False)
    nv = s.v[gw('neck') > 0.5]; cz = (nv[:, 2].max() + nv[:, 2].min()) / 2; nr = np.percentile(np.hypot(nv[:, 0], nv[:, 2] - cz), 80)
    out = []
    for j, (R, y, r) in enumerate(((0.022, -0.02, 0.02), (0.05, -0.045, 0.024))):
        back = (1 - np.cos(ang)) / 2
        rr = nr + (R + 0.03 * back) * k; yy = s.necky + (y - 0.03 * np.cos(ang)) * k + 0.006 * k * np.sin(ang * 5 + j)
        path = np.stack([np.sin(ang) * rr * 1.1, yy, cz + np.cos(ang) * rr], 1); path = np.concatenate([path, path[:1]])
        rad = r * k * (0.6 + 0.9 * np.concatenate([back, back[:1]])) * (1 + 0.06 * np.sin(np.arange(n + 1) * 0.9 + j))
        out.append(tube(path, rad, 10, cap=False, squash=0.65))
    m = join(out); w = np.zeros((len(m.v), NT)); w[:, TI['upperChest']] = 0.8; w[:, TI['neck']] = 0.2; m.a['w'] = w
    return m


def sash2(s, pad):
    """A wound sash, its turns overlapping."""
    k = s.k; n = 40; y = s.waist - 0.005; r, cz = s.ring(y, n, pad); ang = np.linspace(0, 2 * math.pi, n, endpoint=False); P = []; sh = []
    for i, t in enumerate(np.linspace(0, 1, 10)):
        bulge = math.sin(t * math.pi) ** 0.5; turn = np.sin(t * 16 + ang * 2)
        rr = r + (0.012 * bulge + 0.004 * turn * bulge - 0.01 * (1 - bulge)) * k
        P.append(np.stack([np.sin(ang) * rr, y + (0.05 - 0.1 * t) * k + 0.008 * k * np.sin(ang + 1), cz + np.cos(ang) * rr], -1)); sh.append(1 + 0.12 * turn)
    m = grid(np.array(P), True).outward([0, y, cz]); m.a['shade'] = np.concatenate(sh)
    return s.skirt_w(m, s.waist, s.waist - 0.1)


def belt2(s, y, pad, h=0.05):
    k = s.k; n = 40; r, cz = s.ring(y, n, pad); ang = np.linspace(0, 2 * math.pi, n, endpoint=False)
    ring = lambda d, e: np.stack([np.sin(ang) * (r + e * k), np.full(n, y + d * k), cz + np.cos(ang) * (r + e * k)], -1)
    b = tag(autosmooth(grid(np.array([ring(-h / 2, -0.012), ring(-h / 2, 0.006), ring(-h / 2 + 0.005, 0.01), ring(h / 2 - 0.005, 0.01), ring(h / 2, 0.006), ring(h / 2, -0.012)]), True).outward([0, y, cz]), 50), 'leather', 'leather')
    z = cz + r[0] + 0.012 * k; out = [b]
    # an open frame buckle with a tongue
    fr = np.array([[x, yy, 0] for x, yy in ((-1, -0.8), (-0.8, -1), (0.8, -1), (1, -0.8), (1, 0.8), (0.8, 1), (-0.8, 1), (-1, 0.8), (-1, -0.8))]) * [0.026 * k, 0.027 * k, 0] + [0, y, z]
    out.append(tag(tube(fr, 0.0045 * k, 6, cap=False), 'trim', 'metal')); out.append(tag(tube([[-0.025 * k, y, z], [0.025 * k, y, z + 0.004]], 0.003 * k, 5), 'trim', 'metal'))
    for a in (-0.9, 0.9, 2.4, -2.4):
        i = int(a / (2 * math.pi) * n) % n; o = (math.sin(a) * (r[i] + 0.01 * k), y, cz + math.cos(a) * (r[i] + 0.01 * k))
        out.append(tag(box(0.018 * k, h * 1.25 * k, 0.012 * k, 0.003).xf(rotm([0, 1, 0], math.degrees(a)), o), 'leather', 'leather', 0.7))
    # pouch with a flap and stud
    a = 1.25; i = int(a / (2 * math.pi) * n); R = rotm([0, 1, 0], math.degrees(a)); o = np.array([math.sin(a) * (r[i] + 0.03 * k), y - 0.055 * k, cz + math.cos(a) * (r[i] + 0.03 * k)])
    out.append(tag(sphere(1, 12, 8, (0.05 * k, 0.058 * k, 0.026 * k)).xf(R, o), 'leather', 'leather', 0.85))
    out.append(tag(sphere(1, 12, 6, (0.053 * k, 0.035 * k, 0.03 * k)).xf(o=(0, 0.028 * k, 0.004)).xf(R, o), 'leather', 'leather', 1.05))
    out.append(tag(sphere(0.008 * k, 8, 5).xf(o=(0, 0.005 * k, 0.033 * k)).xf(R, o), 'trim', 'metal'))
    return s.rigid(join(out), 'hips')


def boots2(s, bulk=1.0):
    """Boots with a last, a sole and heel, a slouched shaft and straps."""
    k = s.k; a, kn = s.J['footL'], s.J['shinL']
    fv = s.v[(s.v[:, 0] > 0) & (s.v[:, 1] < a[1] + 0.03)]
    z0, z1 = fv[:, 2].min() - 0.012, fv[:, 2].max() + 0.025 * k; cx = fv[:, 0].mean(); hw = np.ptp(fv[:, 0]) / 2 + 0.008
    ts = np.linspace(0, 1, 14); ang = np.linspace(0, 2 * math.pi, 16, endpoint=False); P, Q = [], []
    for t in ts:
        z = z0 + (z1 - z0) * t
        hgt = np.interp(t, [0, 0.08, 0.3, 0.45, 0.7, 0.9, 1], [0.06, 0.1, 0.125, 0.1, 0.068, 0.052, 0.03]) * k * bulk
        wd = hw * np.interp(t, [0, 0.08, 0.35, 0.68, 0.9, 1], [0.45, 0.78, 0.85, 1.08, 0.85, 0.35]) * bulk
        ca, sa = np.cos(ang), np.sin(ang)
        P.append(np.stack([cx + ca * wd, 0.012 * k + (np.maximum(sa, -0.3) + 0.3) / 1.3 * hgt, np.full(16, z)], -1))
        sole = (0.03 if t < 0.3 else 0.016) * k
        Q.append(np.array([[cx - wd * 1.05, 0 if t < 0.3 or t > 0.45 else 0.008 * k, z], [cx + wd * 1.05, 0 if t < 0.3 or t > 0.45 else 0.008 * k, z], [cx + wd * 1.05, sole, z], [cx - wd * 1.05, sole, z]]))
    foot = join([tag(grid(np.array(P), True, True, True).outward(), 'leather', 'leather'), tag(autosmooth(grid(np.array(Q), True, True, True).outward(), 50), 'dark', 'leather', 1.5)])
    top = kn + (a - kn) * 0.16; ts = np.linspace(0, 1, 20); ang = np.linspace(0, 2 * math.pi, 16, endpoint=False); P = []
    end = a + [0, -0.03, 0]; r0 = s.limb_r('shinL', 0.35, kn, a)
    for t in ts:
        r = np.interp(t, [0, 0.2, 0.6, 1], [r0 * 1.0, r0 * 1.02, r0 * 0.8, r0 * 0.76]) * bulk + (0.006 if t < 0.14 else 0)
        sl_ = float(sstep(0.55, 0.85, t)) * float(sstep(1.0, 0.9, t))
        c = top + (end - top) * t; c[0] += (cx - a[0]) * 0.5
        wob = 1 + (0.05 * math.sin(t * 45) + 0.04 * np.sin(ang * 2 + t * 30)) * sl_
        P.append(c + np.stack([np.cos(ang) * r * k * wob, 0.012 * k * np.sin(ang) * (1 - t) ** 4, np.sin(ang) * r * k * 1.05 * wob], 1))
    P = np.array(P); P = np.concatenate([(P[:1] - P[0].mean(0)) * 0.85 + P[0].mean(0), P])
    shaft = tag(grid(P, True).outward((top + end) / 2), 'leather', 'leather')
    sh = np.ones(len(P)); sh[1:4] = 1.15; shaft.a['shade'] = np.repeat(sh, 16)
    parts = [shaft]
    for i in (6, 13):
        c = P[i].mean(0); R = [(P[i] - c) * f + c + [0, d * k, 0] for f, d in ((1.0, 0.012), (1.07, 0.01), (1.07, -0.01), (1.0, -0.012))]
        parts.append(tag(grid(np.array(R), True).outward(c), 'leather', 'leather', 0.65))
        parts.append(tag(box(0.008 * k, 0.028 * k, 0.024 * k, 0.003, P[i][0] + [0.006 * k, 0, 0]), 'trim', 'metal', 0.8))
    m = join([s.rigid(foot, 'footL'), s.rigid(join(parts), 'shinL')])
    r_ = m.mirror(); r_.a['w'][:, [TI['footL'], TI['shinL'], TI['footR'], TI['shinR']]] = r_.a['w'][:, [TI['footR'], TI['shinR'], TI['footL'], TI['shinL']]]
    return join([m, r_])
