# Grigori, a giant common octopus. Sculpted mantle and head, eight parametric arms with two rows of
# modelled suckers, an interbrachial web, and a rig driven at run time by js/props/kinds/octopus.js.
from _common import *

NA, NB = 8, 16            # arms, bones per arm
R0, LEN, Y0 = 0.15, 1.72, 0.24   # arm root distance from centre, arm length, arm height in the bind pose
def arm_ang(i): return (i + 0.5) * TAU / NA
def arm_len(i): return LEN * [0.96, 1.06, 1.08, 1.0, 1.0, 1.08, 1.06, 0.96][i]
def arm_r(t): return 0.150 * (1 - t) ** 0.95 * (1 - 0.25 * ss(0.0, 0.3, t)) + 0.007
def arm_dir(i): a = arm_ang(i); return A((math.sin(a), 0, math.cos(a)))

SPINE = A([(0, 0.24, 0.0), (0, 0.50, 0.03), (0, 0.62, -0.17), (0, 0.70, -0.42), (0, 0.70, -0.70)])
EYE = A((0.175, 0.64, 0.08)); EYED = norm((0.78, 0.22, 0.58)); ER = 0.062
EYEM = align(EYE, EYE + EYED)
SIPH = [A((0.10, 0.46, -0.24)), A((0.24, 0.44, -0.17)), A((0.33, 0.44, -0.06))]
MAX = norm((0, 0.30, -1)); RM = align((0, 0, 0), MAX); MC = A((0, 0.70, -0.50))


def body_sdf(P, detail=True):
    Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0])
    # crown: a low dome that runs out into the arm roots
    d = sd_ell(P, (0, 0.27, 0), (0.27, 0.17, 0.27))
    for i in range(NA):
        v = arm_dir(i)
        d = smin(d, sd_cap(P, v * 0.06 + (0, Y0 + 0.08, 0), v * 0.24 + (0, Y0 + 0.01, 0), 0.15, 0.13), 0.08)
        d = smin(d, sd_cap(P, v * 0.24 + (0, Y0 + 0.01, 0), v * 0.36 + (0, Y0, 0), 0.13, 0.09), 0.03)
    # head rising as a cone out of the crown
    d = smin(d, sd_cap(P, (0, 0.33, 0.0), (0, 0.53, 0.03), 0.22, 0.16), 0.10)
    d = smin(d, sd_ell(P, (0, 0.57, 0.02), (0.20, 0.14, 0.17)), 0.08)
    # mantle: an ovoid sac, fullest behind the middle
    d = smin(d, sd_cap(P, (0, 0.57, -0.05), (0, 0.65, -0.30), 0.155, 0.22), 0.12)
    d = smin(d, sd_ell(P, MC, (0.275, 0.25, 0.40), RM), 0.14)
    d = smin(d, sd_ell(P, MC + (0, -0.05, -0.10), (0.26, 0.21, 0.30), RM), 0.10)
    # eye turrets
    d = smin(d, sd_cap(Q, EYE - EYED * 0.13 - (0, 0.09, 0), EYE - EYED * 0.025, 0.12, 0.088), 0.08)
    # brow and cheek folds in the eye's frame
    E = (Q - EYE) @ EYEM[:3, :3]
    d = smin(d, sd_ell(E, (0, 0.045, -0.01), (0.085, 0.038, 0.07)), 0.04)
    d = smin(d, sd_ell(E, (0, -0.048, -0.018), (0.08, 0.032, 0.066)), 0.04)
    # supraocular cirri
    for o, tip, r in (((0.0, 0.065, -0.03), (0.01, 0.135, -0.06), 0.028), ((-0.045, 0.06, -0.04), (-0.06, 0.105, -0.065), 0.02), ((0.04, 0.06, -0.045), (0.05, 0.10, -0.07), 0.018)):
        d = smin(d, sd_cap(E, o, tip, r, 0.008), 0.025)
    # almond socket
    d = smax(d, -sd_ell(E, (0, 0, 0.05), (0.068, 0.033, 0.07)), 0.012)
    # mantle aperture, tucked under the front of the sac
    M = (P - MC) @ RM[:3, :3]
    ap = sd_ell(M, (0, -0.19, -0.27), (0.18, 0.09, 0.02))
    d = smax(d, -ap, 0.025)
    # funnel
    s = sd_chain(P, SIPH, (0.075, 0.055, 0.042), 0.03)
    d = smin(d, s, 0.06)
    ax = norm(SIPH[2] - SIPH[1])
    d = smax(d, -sd_cap(P, SIPH[2] + ax * 0.06, SIPH[1] + ax * 0.03, 0.028, 0.02), 0.01)
    # mouth hollow
    d = smax(d, -sd_sph(P, (0, 0.08, 0), 0.08), 0.05)
    if detail:
        d = d + (fbm(P, 5, 3, 3) - 0.5) * 0.022
        # soft folds where the head meets the crown, and rings around the eyes
        d = d + 0.003 * np.sin(P[:, 1] * 60 + fbm(P, 6, 2, 8) * 14) * ss(0.36, 0.42, P[:, 1]) * ss(0.55, 0.48, P[:, 1])
        er = np.hypot(E[:, 0], E[:, 1] * 1.4)
        d = d + 0.004 * np.sin(er * 160 + fbm(P, 20, 2, 4) * 5) * ss(0.17, 0.09, er) * ss(0.06, 0.08, er)
        # larger papillae on the mantle
        f1, _, cid = cells(P, 22, 7); d = d - 0.012 * ss(0.4, 0.0, f1) * (cid > 0.72) * ss(-0.1, -0.3, P[:, 2]) * ss(0.55, 0.7, P[:, 1])
    return d


def top4(W, n):
    ks = np.array(list(W)); M = np.stack([np.broadcast_to(W[k], (n,)) for k in ks], 1)
    o = np.argsort(-M, 1)[:, :4]; w = np.take_along_axis(M, o, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    J = ks[o]
    if J.shape[1] < 4: J = np.pad(J, ((0, 0), (0, 4 - J.shape[1]))); w = np.pad(w, ((0, 0), (0, 4 - w.shape[1])))
    return J, w

def seg_t(k): return (k / NB) ** 1.05
def arm_w(i, t, B):
    """Two-bone blend for parameter t along arm i. Bone k sits at seg_t(k)."""
    ks = np.array([seg_t(k) for k in range(NB + 1)])
    f = np.interp(t, ks, np.arange(NB + 1)) - 0.5   # centre of influence at mid segment
    f = np.clip(f, 0, NB - 1); k0 = np.minimum(np.floor(f).astype(int), NB - 2); fr = f - k0
    return B[f'a{i}_0'] + k0, fr
def root_w(t): return ss(0.16, 0.02, t)   # share of the body bone near the root


def body_weights(P, B):
    """Weights over the spine, arm roots and siphon."""
    n = len(P); names = ['body', 'head', 'mantle0', 'mantle1', 'mantle2']
    best = np.full(n, 1e9); s = np.zeros(n)
    for k in range(len(SPINE) - 1):
        a, b = SPINE[k], SPINE[k + 1]; ab = b - a; h = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
        dd = np.linalg.norm(P - (a + h[:, None] * ab), axis=1); m = dd < best; best[m] = dd[m]; s[m] = k + h[m]
    W = {}
    for k, nm in enumerate(names): W[B[nm]] = np.clip(1 - np.abs(s - k), 0, 1)
    rad = np.hypot(P[:, 0], P[:, 2]); ang = np.arctan2(P[:, 0], P[:, 2]) % TAU
    f = ang / TAU * NA - 0.5; i0 = np.floor(f).astype(int); fr = ss(0.15, 0.85, f - i0)
    t = (rad - R0) / LEN
    wa = (1 - root_w(t)) * ss(0.52, 0.36, P[:, 1])
    for k in W: W[k] = W[k] * (1 - wa)
    for i in range(NA):
        w = wa * (np.where(i0 % NA == i, 1 - fr, 0) + np.where((i0 + 1) % NA == i, fr, 0))
        j, g = arm_w(i, t, B)
        for k in range(4):
            b = B[f'a{i}_{k}']; W[b] = w * ((j == b) * (1 - g) + (j + 1 == b) * g)
    ds = np.linalg.norm(P - SIPH[2], axis=1); ws = ss(0.17, 0.06, ds)
    for k in W: W[k] = W[k] * (1 - ws)
    W[B['siphon']] = ws
    return top4(W, n)


def section(t, a):
    """Arm cross-section offsets (side, up) for angle a (0 = top). Rounded back, broad flat sole."""
    r = arm_r(t); c, s = np.cos(a), np.sin(a)
    low = np.clip(-c, 0, 1)
    up = np.where(c > 0, c * 0.92, -low ** 0.8 * 0.62)
    side = np.sign(s) * np.abs(s) ** np.where(c > 0, 1.0, 0.75) * (1.0 + 0.10 * low)
    return side * r, up * r


def coarse(nv, nu, sv, su, flip):
    """Index list over a coarser sampling of a grid's vertices."""
    vs = np.unique(np.r_[np.arange(0, nv, sv), nv - 1]); us = np.unique(np.r_[np.arange(0, nu, su), nu - 1])
    idx = (vs[:, None] * nu + us[None]).ravel(); I = idx[grid_idx(len(us), len(vs))]
    return I[:, ::-1] if flip else I


def sucker(n, prof):
    g = lathe(prof, n, angle=85, uvfit=True)
    # polar layout keeps the cup round in the atlas
    rr = np.hypot(g.P[:, 0], g.P[:, 2]); a = np.arctan2(g.P[:, 0], g.P[:, 2]); v = 1 - g.UV[:, 1]
    g.UV = np.c_[np.sin(a) * v, np.cos(a) * v]
    return g


def detail_map(n=512):
    """Tileable fine skin: r,g normal, b chromatophore speckle."""
    y, x = np.mgrid[0:n, 0:n] / n
    def wor(k, seed, warp=0.0):
        R = np.random.default_rng(seed); J = R.random((k, k, 2)) * 0.8 + 0.1; V = R.random((k, k))
        wx = x * k + (tnoise(n, 6, seed, 2) - 0.5) * warp; wy = y * k + (tnoise(n, 6, seed + 5, 2) - 0.5) * warp
        ci, cj = np.floor(wx).astype(int), np.floor(wy).astype(int); f1 = np.full((n, n), 9.0); f2 = f1.copy(); idv = np.zeros((n, n))
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                i, j = ci + a, cj + b; q = J[i % k, j % k]; d = np.hypot(i + q[..., 0] - wx, j + q[..., 1] - wy)
                m = d < f1; f2 = np.where(m, f1, np.minimum(f2, d)); idv = np.where(m, V[i % k, j % k], idv); f1 = np.minimum(f1, d)
        return f1, f2, idv
    f1, f2, _ = wor(9, 1, 0.8); g1, g2, gid = wor(26, 2, 0.5); h1, _, hid = wor(48, 3)
    h = ss(0.0, 0.35, f2 - f1) * 1.0 + ss(0.0, 0.4, g2 - g1) * 0.45 + ss(0.5, 0.0, g1) * (gid > 0.6) * 0.6 + tnoise(n, 16, 4, 3) * 0.4
    h = cv2.GaussianBlur(np.tile(h, (3, 3)).astype(np.float32), (0, 0), 1.2)[n:2 * n, n:2 * n]
    nm = h2n(h, 5.0)
    sp = ss(0.55, 0.15, h1) * (0.4 + 0.6 * hid)
    return np.dstack([nm[..., 0], nm[..., 1], sp]).astype(np.float32)


def make():
    p = Prop('octopus', 2048, cull=False, scale=2.0, ao=0.45, cav=0.05, th=0.25, edges=False, aoc=0.15, aok=0.8, cage=0.03, lods=(0.45, 0.18), tiny=0,
             nq=72, cq=80, eres=512, eq=70, atlases={'e': dict(res=256, stride=1)})
    p.cls('body', kind='skin', mask=1, coat=0.5, coatR=0.15)
    p.cls('eye', atlas='e', shade='eye', coat=1.0, coatR=0.03)
    p.extra_tex['detail'] = (detail_map(), 80)
    p.bone('body', SPINE[0]); p.bone('head', SPINE[1], 'body'); p.bone('mantle0', SPINE[2], 'head'); p.bone('mantle1', SPINE[3], 'mantle0'); p.bone('mantle2', SPINE[4], 'mantle1')
    p.bone('siphon', SIPH[0], 'head')
    for s, nm in ((1, 'L'), (-1, 'R')): p.bone('eye' + nm, EYE * (s, 1, 1), 'head'); p.bone('lid' + nm, EYE * (s, 1, 1), 'head')
    for i in range(NA):
        for k in range(NB): p.bone(f'a{i}_{k}', arm_dir(i) * (R0 + arm_len(i) * seg_t(k)) + (0, Y0, 0), 'root')
    B = p.bidx
    skinm = Surf('custom', f=paint_skin, noedge=True)

    lo, hi = sculpt(body_sdf, (-0.5, 0.05, -1.0), (0.5, 1.05, 0.5), 0.0065, 10000)
    p.add(skinm, lo, skin=body_weights(lo.P, B), hi=hi, X=(0, 0, 0, 0), dens=1.25)

    # eyes and lids
    eyem = Surf('custom', f=paint_eye, noedge=True, cls='eye')
    for s, nm in ((1, 'L'), (-1, 'R')):
        c = EYE * (s, 1, 1); d = EYED * (s, 1, 1); M = align(c, c + d)
        g = sphere(ER, 28, 12, t0=-0.3).xf(Rx(PI / 2))
        L = g.P / ER
        g.UV = L[:, :2] * 0.5 + 0.5
        with p.on('eye' + nm): p.add(eyem, g, M, L=L, keepuv=True, share='eye')
        # upper lid: a shell over the eyeball, rolled back under the brow at rest
        u, v = np.meshgrid(np.linspace(-1.5, 1.5, 13), np.linspace(0.0, 1.9, 8))
        R = ER * 1.12; el = v - 0.75
        P = np.stack([np.sin(u) * np.cos(el) * R, np.sin(el) * R, np.cos(u) * np.cos(el) * R], -1)
        P[..., 1] += 0.012 * (np.abs(u) / 1.5) ** 2 * (1 - v / 1.9)
        lid = outward(grid(P), (0, 0, 0))
        with p.on('lid' + nm): p.add(skinm, lid, M, X=(5, 0, 0, 0), keepuv=True)

    # arms
    NS, NR = 48, 12
    SUCK = {'a': sucker(9, [(0.68, -0.5), (1.0, 0.25), (0.95, 0.48), (0.7, 0.48), (0.3, 0.25), (0.0, 0.12)]),
            'b': sucker(6, [(0.75, -0.4), (1.0, 0.42), (0.6, 0.45), (0.0, 0.18)])}
    for i in range(NA):
        v = arm_dir(i); side = A((v[2], 0, -v[0])); L = arm_len(i)
        ts = np.linspace(0, 1, NS + 1) ** 1.05; a = np.linspace(-PI, PI, NR + 1)   # seam underneath
        TT, AA = np.meshgrid(ts, a, indexing='ij')
        sx, sy = section(TT, AA)
        sx = sx * (1 - ss(0.97, 1.0, TT) * 0.8); sy = sy * (1 - ss(0.97, 1.0, TT) * 0.8)
        C0 = v * (R0 + L * TT)[..., None] + (0, Y0, 0)
        P = C0 + side * sx[..., None] + A((0, 1, 0)) * sy[..., None]
        # uv: width shrinks with the radius but not fully, keeping texels near the tip; the sole gets less
        wdt = 0.3 + 0.7 * (arm_r(TT) / arm_r(0)) ** 0.7
        au = AA / PI; au = np.sign(au) * np.abs(au) ** 0.85
        UV = np.stack([au * wdt * 0.40, TT * L], -1)
        g = grid(P, UV); fl = (g.N.reshape(P.shape)[5, NR // 2] @ (0, 1, 0)) < 0
        if fl: g = g.flip()
        j, fr = arm_w(i, TT.ravel(), B)
        J = np.c_[j, j + 1, np.full(len(j), B['body']), np.zeros(len(j), int)]
        wb = root_w(TT.ravel())
        Wt = np.c_[(1 - fr) * (1 - wb), fr * (1 - wb), wb, np.zeros(len(j))]
        X = np.c_[np.ones(len(j)), TT.ravel(), AA.ravel() / PI, np.full(len(j), i / NA)]
        p.add(skinm, g, skin=(J, Wt), X=X, keepuv=True, dens=1.0, lods=[coarse(NS + 1, NR + 1, 2, 2, fl), coarse(NS + 1, NR + 1, 4, 3, fl)])
        # suckers
        t = 0.10; row = i % 2
        while t < 0.84:
            r = arm_r(t); grow = 0.55 + 0.45 * ss(0.08, 0.25, t); sr = r * 0.40 * grow; sg = 1 if row % 2 else -1
            ang = sg * (PI - 0.72); ox, oy = section(t, ang)
            nrm = norm(side * math.sin(ang) * 0.75 + A((0, -1, 0)))
            c = v * (R0 + L * t) + (0, Y0, 0) + side * ox + (0, oy, 0)
            key = 'a' if t < 0.4 else 'b'; m = SUCK[key]
            M = align(c, c + nrm, v) @ Rx(PI / 2) @ Sc(sr)
            jj, ff = arm_w(i, np.array([t]), B); k = len(m.P); wb = float(root_w(t))
            Jm = np.tile([jj[0], jj[0] + 1, B['body'], 0], (k, 1)); Wm = np.tile([(1 - ff[0]) * (1 - wb), ff[0] * (1 - wb), wb, 0], (k, 1))
            p.add(skinm, m, M, skin=(Jm, Wm), L=m.P, X=(2, t, 0, i / NA), dens=2.2 if key == 'a' else 1.5, keepuv=True, share='s' + key,
                  lods=[m.I if t < 0.5 else None, None])
            t += sr * 1.2 / L; row += 1

    # web between neighbouring arms, sprung from their upper flanks
    for i in range(NA):
        i2 = (i + 1) % NA; v1, v2 = arm_dir(i), arm_dir(i2)
        depth = {7: 0.26, 3: 0.40, 0: 0.33, 6: 0.33}.get(i, 0.40)
        nu, nv = 10, 10; U, Vv = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        bow = np.sin(U * PI)
        reach = depth * (1 - 0.42 * bow ** 0.8)
        t = 0.0 + Vv * reach
        s1, _ = section(t, 1.25); s2, _ = section(t, 1.25)
        # which way each arm's side points toward the other
        sd1 = A((v1[2], 0, -v1[0])); sd2 = A((v2[2], 0, -v2[0]))
        if sd1 @ v2 < 0: sd1 = -sd1
        if sd2 @ v1 < 0: sd2 = -sd2
        r = arm_r(t)
        p1 = v1 * (R0 + arm_len(i) * t)[..., None] + sd1 * (s1 * 0.75)[..., None]
        p2 = v2 * (R0 + arm_len(i2) * t)[..., None] + sd2 * (s2 * 0.75)[..., None]
        P = p1 + (p2 - p1) * U[..., None]
        P[..., 1] = Y0 + r * 0.4 + 0.06 * (1 - Vv) ** 2 - 0.03 * bow * (0.3 + Vv) + 0.006 * np.sin(U * 19 + i) * Vv
        th = (0.03 * (1 - Vv) ** 1.5 + 0.004)
        j1, f1 = arm_w(i, t.ravel(), B); j2, f2 = arm_w(i2, t.ravel(), B); u = ss(0, 1, U.ravel())
        wb = root_w(t.ravel())
        # four influences: fold the body share into the dominant side
        Wd = {}
        for jj, ww in ((j1, (1 - f1) * (1 - u) * (1 - wb)), (j1 + 1, f1 * (1 - u) * (1 - wb)), (j2, (1 - f2) * u * (1 - wb)), (j2 + 1, f2 * u * (1 - wb))):
            for b in np.unique(jj): Wd[int(b)] = Wd.get(int(b), 0) + ww * (jj == b)
        Wd[B['body']] = wb
        sk = top4(Wd, len(u))
        for sg in (1, -1):
            Q = P.copy(); Q[..., 1] += sg * th * (1 - 0.6 * ss(0.9, 1, Vv))
            g = grid(Q, np.stack([(U - 0.5) * 0.5 * (0.3 + Vv), Vv * 0.5], -1)); fl = g.N[:, 1].mean() * sg < 0
            if fl: g = g.flip()
            X = np.c_[np.full(len(u), 4.0), t.ravel(), np.full(len(u), float(sg)), Vv.ravel()]
            p.add(skinm, g, skin=sk, X=X, keepuv=True, dens=0.9 if sg > 0 else 0.5, lods=[coarse(nv + 1, nu + 1, 2, 2, fl), coarse(nv + 1, nu + 1, 3, 3, fl)])

    p.meta.update(arms=dict(n=NA, nb=NB, r0=R0, y0=Y0, len=[round(arm_len(i), 3) for i in range(NA)], t=[round(seg_t(k), 4) for k in range(NB + 1)],
                            r=[round(float(arm_r(seg_t(k))), 4) for k in range(NB + 1)]), eye=r3(EYED, 3))
    return p


def paint_skin(X, o):
    kind = np.round(X.X[:, 0]).astype(int); P = X.P; t = X.X[:, 1]; ang = np.abs(X.X[:, 2])
    arm = kind == 1; web = kind == 4; suck = kind == 2; body = kind == 0; lid = kind == 5
    # dorsal-ness: 1 on the pigmented back, 0 on the pale sole
    dors = ss(-0.75, -0.25, X.N[:, 1]) * 0.6 + 0.4
    dors = np.where(P[:, 1] < 0.2, ss(-0.6, 0.0, X.N[:, 1]), dors)
    dors = np.where(arm, ss(0.72, 0.56, ang), dors)
    dors = np.where(web, (X.X[:, 2] > 0) * 1.0, dors)
    dors = np.where(suck, 0.0, np.where(lid, 1.0, dors)).astype(np.float32)

    w = np.c_[fbm(P, 5, 2, 1), fbm(P, 5, 2, 2), fbm(P, 5, 2, 3)] - 0.5
    Q = P + w * 0.08
    big = fbm(Q, 2.6, 4, 11); mid = fbm(Q, 11, 4, 12); fine = fbm(Q, 60, 3, 13)
    # patch-and-groove skin at two scales
    Q2 = Q + (np.c_[fbm(P, 25, 2, 4), fbm(P, 25, 2, 5), fbm(P, 25, 2, 6)] - 0.5) * 0.02
    f1, f2, cid = cells(Q2, 42, 5); g1, g2, gid = cells(Q2, 110, 6)
    patch = ss(0.0, 0.16, f2 - f1); micro = ss(0.0, 0.25, g2 - g1)
    h1, _, hid = cells(Q, 20, 9); pap = ss(0.32, 0.0, h1) * (hid > 0.55)
    k1, _, kid = cells(Q, 70, 10); pap2 = ss(0.4, 0.0, k1) * (kid > 0.5)

    # resting livery of Octopus vulgaris: tawny ochre over russet, mottled softly
    c_deep, c_rus, c_tawny, c_sand = C('#5a2c1a'), C('#93502c'), C('#b67a44'), C('#cda070')
    m = np.clip(0.52 + (big - 0.5) * 0.7 + (mid - 0.5) * 0.7 + (cid - 0.5) * 0.22 + (gid - 0.5) * 0.08, 0, 1)
    col = mix(mix(c_deep, c_rus, ss(0.1, 0.42, m)), c_tawny, ss(0.42, 0.8, m))
    col = mix(col, c_sand, ss(0.72, 1.0, m) * 0.6)
    # the net of darker grooves between patches, stronger in some regions
    net = 0.5 + 0.5 * ss(0.35, 0.65, fbm(Q, 4, 3, 17))
    col = mix(col * np.float32([0.55, 0.45, 0.42]), col, 1 - (1 - patch) * net)
    col = col * (0.9 + 0.1 * micro)[:, None] * (0.92 + 0.16 * fine)[:, None]
    col = mix(col, col * np.float32([1.25, 1.2, 1.1]), pap * 0.5)
    # darker along the back of each arm and around the eyes
    col = col * (1 - 0.18 * arm * ss(0.3, 0.0, ang))[:, None]
    E = np.c_[np.abs(P[:, 0]), P[:, 1], P[:, 2]] - EYE; er = np.linalg.norm(E, axis=1)
    col = mix(col, c_deep * 1.1, ss(0.16, 0.07, er) * body * 0.55)
    col = mix(col, C('#b8925a'), ss(0.085, 0.06, er) * body * 0.35)
    # white leucophore flecks, paired along the arms
    s1, _, sid = cells(Q, 45, 21); fleck = ss(0.22, 0.08, s1) * (sid > 0.82)
    s2, _, sid2 = cells(Q, 8, 22); spot = ss(0.16, 0.05, s2 + (mid - 0.5) * 0.2) * (sid2 > 0.7)
    ph = (t * 16 + X.X[:, 3] * 3) % 1
    pair = arm * ss(0.16, 0.06, np.hypot((ph - 0.5) * 1.2, (ang - 0.22) * 2.2) + (fine - 0.5) * 0.08)
    white = np.clip(fleck * 0.5 + spot * 0.35 * (~arm) + pair * 0.4, 0, 1)
    col = mix(col, C('#e6d2b4'), white * dors)
    # web margin is paler and thinner
    col = mix(col, C('#c89a80'), web * ss(0.8, 1.0, X.X[:, 3]) * 0.5)

    under = mix(C('#c08a70'), C('#dcb49a'), ss(0.3, 0.7, mid)) * (0.93 + 0.07 * patch)[:, None]
    under = mix(under, C('#b06a50'), (1 - dors) * ss(0.8, 0.6, ang) * arm * 0.5)
    # painted suckers carry on where the modelled ones stop
    sp_ = (np.log(1.02 - np.minimum(t, 1)) * 38) % 1; sx_ = np.where((np.floor(np.log(1.02 - np.minimum(t, 1)) * 38) % 2) > 0, 1, -1)
    dd = np.hypot((sp_ - 0.5) * 1.0, (X.X[:, 2] * sx_ - 0.77) * 4)
    under = mix(under, C('#ecd8c6'), arm * ss(0.4, 0.3, dd) * 0.8)
    col = mix(under, col, dors)
    relief = 0.25 + 0.75 * dors
    h = (patch * 0.0016 + micro * 0.0006 + pap * 0.005 + pap2 * 0.0015 + (mid - 0.5) * 0.002) * relief
    rough = 0.42 + 0.1 * (1 - patch) + (mid - 0.5) * 0.1 - pap * 0.06
    rough = np.where(dors < 0.5, 0.45, rough)
    ao = 0.8 + 0.2 * patch

    if suck.any():
        L = X.L; rr = np.hypot(L[:, 0], L[:, 2]); y = L[:, 1]
        inner = ss(0.86, 0.74, rr) * ss(0.05, 0.15, y)
        a = np.arctan2(L[:, 2], L[:, 0]); ribs = 0.5 + 0.5 * np.sin(a * 28)
        face = mix(C('#ecd8c6'), C('#c99a86'), ss(0.6, 0.25, rr)); face = mix(face, C('#7a4438'), ss(0.28, 0.12, rr))
        face = face * (0.9 + 0.1 * ribs * ss(0.25, 0.4, rr))[:, None]
        outer = mix(C('#b97860'), C('#d8ae96'), ss(-0.3, 0.4, y))
        sc = mix(outer, face, inner)
        col = np.where(suck[:, None], sc, col); h = np.where(suck, ribs * 0.0008 * inner, h); rough = np.where(suck, 0.4, rough)
        ao = np.where(suck, 0.55 + 0.45 * ss(-0.4, 0.3, y), ao)
    col = col * (0.6 + 0.4 * ss(0.05, 0.5, X.ao))[:, None]
    # masks: r = order in which pigment opens, g = thinness, b = dorsal
    chroma = np.clip(0.5 + (fbm(Q, 5, 4, 31) - 0.5) * 1.5 + (cid - 0.5) * 0.35, 0, 1)
    thin = np.where(web, 0.5 + 0.5 * X.X[:, 3], np.where(arm, 0.15 + 0.85 * t, (1 - X.th) * 0.5))
    thin = np.where(suck, 0.5, thin)
    o.set(c=col, r=rough, m=0.0, h=h, e=np.c_[chroma, thin, dors], ao=ao)


def paint_eye(X, o):
    x, y, z = X.L[:, 0], X.L[:, 1], X.L[:, 2]
    r = np.hypot(x, y); a = np.arctan2(y, x)
    fib = fbm(np.c_[np.cos(a) * 5, np.sin(a) * 5, r * 4], 2.5, 4, 3)
    sp = cells(X.L, 14, 4)[2]
    iris = mix(C('#7a5a26'), C('#d6bc78'), ss(0.3, 0.7, fib)) * (0.85 + 0.3 * sp)[:, None]
    iris = mix(iris, C('#5a3a20'), ss(0.55, 0.95, r) * 0.8)
    # dark bar running through the eye, as in life
    bar = ss(0.32, 0.12, np.abs(y)) * 0.45
    iris = iris * (1 - bar)[:, None]
    # horizontal slit pupil with a slight W
    half = 0.17 * ss(0.8, 0.4, np.abs(x)) * (0.8 + 0.4 * np.cos(x * 6))
    pup = ss(0.025, -0.02, np.abs(y - 0.03 * np.cos(x * 7)) - half) * (np.abs(x) < 0.8)
    rim = ss(0.08, 0.0, np.abs(np.abs(y - 0.03 * np.cos(x * 7)) - half)) * (np.abs(x) < 0.75)
    iris = mix(iris, C('#e8d8a0'), rim * 0.5)
    col = mix(iris, C('#030303'), pup)
    o.set(c=col, r=0.25, m=0.3 * (1 - pup), h=fib * 0.0006)
