# Grigori, a giant common octopus. Sculpted mantle and head, eight parametric arms with two rows of
# modelled suckers, an interbrachial web, and a rig driven at run time by js/props/kinds/octopus.js.
from _common import *

NA, NB = 8, 14            # arms, bones per arm
R0, LEN, Y0 = 0.16, 1.75, 0.26   # arm root distance from centre, arm length, arm height in the bind pose
def arm_ang(i): return (i + 0.5) * TAU / NA
def arm_len(i): return LEN * [1.0, 1.08, 1.04, 0.95, 0.95, 1.04, 1.08, 1.0][i]
def arm_r(t): return 0.118 * (1 - t) ** 1.05 + 0.006
def arm_dir(i): a = arm_ang(i); return A((math.sin(a), 0, math.cos(a)))

SPINE = A([(0, 0.24, 0.0), (0, 0.50, 0.02), (0, 0.70, -0.16), (0, 0.86, -0.42), (0, 0.93, -0.70)])
EYE = A((0.205, 0.60, 0.07)); EYED = norm((0.86, 0.22, 0.46))
SIPH = [A((0.10, 0.50, -0.16)), A((0.25, 0.45, -0.08)), A((0.33, 0.43, 0.06))]

def body_sdf(P, detail=True):
    Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0])
    # crown
    d = sd_ell(P, (0, 0.27, 0), (0.30, 0.17, 0.30))
    for i in range(NA):
        v = arm_dir(i); d = smin(d, sd_cap(P, v * 0.1 + (0, Y0 + 0.02, 0), v * 0.36 + (0, Y0, 0), 0.13, 0.098), 0.07)
    # head
    d = smin(d, sd_ell(P, (0, 0.50, 0.02), (0.20, 0.19, 0.20)), 0.10)
    # mantle: a heavy bag leaning back
    ax = norm(SPINE[4] - SPINE[2]); Rm = align((0, 0, 0), ax)
    d = smin(d, sd_cap(P, (0, 0.56, -0.06), (0, 0.74, -0.26), 0.16, 0.25), 0.10)
    d = smin(d, sd_ell(P, (0, 0.86, -0.46), (0.31, 0.29, 0.40), Rm), 0.12)
    d = smin(d, sd_ell(P, (0, 0.80, -0.50), (0.27, 0.24, 0.33), Rm), 0.10)
    # eye turrets and brow
    d = smin(d, sd_ell(Q, EYE - EYED * 0.03, (0.105, 0.10, 0.11)), 0.07)
    d = smin(d, sd_ell(Q, EYE + (0.0, 0.075, 0.0) - EYED * 0.02, (0.09, 0.045, 0.10)), 0.04)
    # supraocular papillae
    for o, h in (((0.0, 0.10, 0.0), 0.07), ((-0.03, 0.09, -0.06), 0.05)):
        b = EYE + o; d = smin(d, sd_cap(Q, b, b + (0.02, h, -0.02), 0.028, 0.006), 0.02)
    # eye socket
    d = smax(d, -sd_ell(Q, EYE + EYED * 0.075, (0.075, 0.05, 0.075)), 0.015)
    # mantle aperture
    ap = np.maximum(sd_ell(P, (0, 0.585, -0.24), (0.30, 0.016, 0.16), Rm), P[:, 2] + 0.10)
    d = smax(d, -ap, 0.02)
    # siphon
    s = sd_chain(P, SIPH, (0.075, 0.06, 0.045), 0.03)
    d = smin(d, s, 0.05)
    d = smax(d, -sd_cap(P, SIPH[2] + (SIPH[2] - SIPH[1]) * 0.3, SIPH[1] + (SIPH[2] - SIPH[1]) * 0.2, 0.03, 0.02), 0.01)
    # mouth hollow
    d = smax(d, -sd_sph(P, (0, 0.10, 0), 0.07), 0.04)
    if detail:
        d = d + (fbm(P, 7, 3, 3) - 0.5) * 0.022
        # skin folds around the neck
        d = d + 0.006 * np.sin(P[:, 1] * 70 + fbm(P, 5, 2, 8) * 12) * ss(0.3, 0.45, P[:, 1]) * ss(0.7, 0.55, P[:, 1])
    return d


def body_weights(P, B):
    """Weights over the spine, arm roots and siphon."""
    n = len(P); names = ['body', 'head', 'mantle0', 'mantle1', 'mantle2']
    # parameter along the spine
    best = np.full(n, 1e9); s = np.zeros(n)
    for k in range(len(SPINE) - 1):
        a, b = SPINE[k], SPINE[k + 1]; ab = b - a; h = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
        dd = np.linalg.norm(P - (a + h[:, None] * ab), axis=1); m = dd < best; best[m] = dd[m]; s[m] = k + h[m]
    W = {}
    for k, nm in enumerate(names): W[B[nm]] = np.clip(1 - np.abs(s - k), 0, 1)
    rad = np.hypot(P[:, 0], P[:, 2]); ang = np.arctan2(P[:, 0], P[:, 2]) % TAU
    wa = ss(0.2, 0.42, rad) * ss(0.48, 0.36, P[:, 1])
    f = ang / TAU * NA - 0.5; i0 = np.floor(f).astype(int); fr = f - i0
    for k in W: W[k] = W[k] * (1 - wa)
    for i in range(NA):
        W[B[f'a{i}_1']] = wa * (np.where(i0 % NA == i, 1 - fr, 0) + np.where((i0 + 1) % NA == i, fr, 0))
    ds = np.linalg.norm(P - SIPH[2], axis=1); ws = ss(0.16, 0.06, ds)
    for k in W: W[k] = W[k] * (1 - ws)
    W[B['siphon']] = ws
    return top4(W, n)

def top4(W, n):
    ks = np.array(list(W)); M = np.stack([np.broadcast_to(W[k], (n,)) for k in ks], 1)
    o = np.argsort(-M, 1)[:, :4]; w = np.take_along_axis(M, o, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    J = ks[o]
    if J.shape[1] < 4: J = np.pad(J, ((0, 0), (0, 4 - J.shape[1]))); w = np.pad(w, ((0, 0), (0, 4 - w.shape[1])))
    return J, w

def seg_t(k): return (k / NB) ** 1.1
def arm_w(i, t, B):
    """Two-bone blend for parameter t along arm i. Bone k sits at seg_t(k)."""
    ks = np.array([seg_t(k) for k in range(NB + 1)])
    f = np.interp(t, ks, np.arange(NB + 1)) - 0.5   # centre of influence at mid segment
    f = np.clip(f, 0, NB - 1); k0 = np.minimum(np.floor(f).astype(int), NB - 2); fr = f - k0
    return B[f'a{i}_0'] + k0, fr


def section(t, a):
    """Arm cross-section offsets (side, up) for angle a (0 = top)."""
    r = arm_r(t); c, s = np.cos(a), np.sin(a)
    up = np.where(c > 0, c * 0.95, c * 0.62); side = s * (1.0 + 0.12 * (c < 0) * (-c))
    return side * r, up * r


def make():
    p = Prop('octopus', 2048, cull=False, scale=2.0, ao=0.5, cav=0.05, th=0.25, edges=False, aoc=0.2, aok=0.85, cage=0.03, lods=(0.45, 0.15), tiny=0)
    p.cls('body', kind='skin', mask=1)
    p.bone('body', SPINE[0]); p.bone('head', SPINE[1], 'body'); p.bone('mantle0', SPINE[2], 'head'); p.bone('mantle1', SPINE[3], 'mantle0'); p.bone('mantle2', SPINE[4], 'mantle1')
    p.bone('siphon', SIPH[0], 'head')
    for s, nm in ((1, 'eyeL'), (-1, 'eyeR')): p.bone(nm, EYE * (s, 1, 1), 'head')
    for i in range(NA):
        for k in range(NB): p.bone(f'a{i}_{k}', arm_dir(i) * (R0 + arm_len(i) * seg_t(k)) + (0, Y0, 0), 'root')
    B = p.bidx
    skinm = Surf('custom', f=paint_skin, noedge=True)

    lo, hi = sculpt(body_sdf, (-0.5, 0.05, -0.95), (0.5, 1.3, 0.5), 0.008, 9000)
    p.add(skinm, lo, skin=body_weights(lo.P, B), hi=hi, X=(0, 0, 0, 0))

    # eyes
    for s, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        c = EYE * (s, 1, 1); d = EYED * (s, 1, 1); M = align(c + d * 0.012, c + d)
        g = sphere(0.066, 24, 16).xf(Rx(PI / 2)).xf(Sc(1.15, 0.85, 1.0))
        L = g.P / 0.066
        with p.on(nm): p.add(Surf('custom', f=paint_eye, noedge=True, dens=3), g, M, L=L, X=(3, 0, 0, 0))
        # lids: fleshy rims hugging the eyeball
        for sg in (1, -1):
            t = np.linspace(-1.25, 1.25, 14); ring = np.c_[np.sin(t) * 0.082, sg * np.cos(t) * 0.040, 0.035 + np.cos(t) * 0.022]
            with p.on('head'): p.add(skinm, limb(ring, 0.012 + 0.012 * np.cos(t), 8), M, X=(0, 0, 0, 0))

    # arms
    NS, NR = 44, 12
    for i in range(NA):
        v = arm_dir(i); side = A((v[2], 0, -v[0])); L = arm_len(i)
        ts = np.linspace(0, 1, NS + 1) ** 1.1; a = np.linspace(-PI, PI, NR + 1)   # seam underneath
        TT, AA = np.meshgrid(ts, a, indexing='ij')
        sx, sy = section(TT, AA)
        C0 = v * (R0 + L * TT)[..., None] + (0, Y0, 0)
        P = C0 + side * sx[..., None] + A((0, 1, 0)) * sy[..., None]
        # uv: width shrinks with the radius but not fully, keeping texels near the tip
        wdt = 0.35 + 0.65 * (arm_r(TT) / arm_r(0)) ** 0.6
        UV = np.stack([AA / PI * wdt * 0.36, TT * L], -1)
        g = grid(P, UV)
        if ((g.N.reshape(P.shape)[5, NR // 2]) @ (0, 1, 0)) < 0: g = g.flip()
        j, fr = arm_w(i, TT.ravel(), B)
        J = np.c_[j, j + 1, np.full(len(j), B['body']), np.zeros(len(j), int)]
        wb = ss(0.12, 0.0, TT.ravel()) * 0.6
        Wt = np.c_[(1 - fr) * (1 - wb), fr * (1 - wb), wb, np.zeros(len(j))]
        X = np.c_[np.ones(len(j)), TT.ravel(), AA.ravel() / PI, np.full(len(j), i / NA)]
        p.add(skinm, g, skin=(J, Wt), X=X, keepuv=True, dens=0.9)
        # suckers
        t = 0.07; row = 0
        while t < 0.86:
            r = arm_r(t); sr = r * 0.36; sg = 1 if row % 2 else -1
            ang = sg * (PI - 0.62); ox, oy = section(t, ang)
            nrm = norm(side * math.sin(ang) * 0.55 + A((0, -1, 0)))
            c = v * (R0 + L * t) + (0, Y0, 0) + side * ox + (0, oy, 0)
            n = 8 if t < 0.5 else 6
            prof = [(sr * 0.8, -sr * 0.5), (sr * 1.0, sr * 0.25), (sr * 0.92, sr * 0.5), (sr * 0.62, sr * 0.45), (sr * 0.3, sr * 0.1), (0, 0.0)] if t < 0.5 else [(sr * 0.85, -sr * 0.4), (sr, sr * 0.4), (sr * 0.6, sr * 0.42), (0, 0.05 * sr)]
            m = lathe(prof, n, angle=80)
            M = align(c, c + nrm, v) @ Rx(PI / 2)
            Lc = m.P / sr
            jj, ff = arm_w(i, np.array([t]), B); k = len(m.P)
            Jm = np.tile([jj[0], jj[0] + 1, 0, 0], (k, 1)); Wm = np.tile([1 - ff[0], ff[0], 0, 0], (k, 1))
            with p.mode(lodk=0 if t < 0.45 else 2 if t < 0.7 else 1):
                p.add(skinm, m, M, skin=(Jm, Wm), L=Lc, X=(2, t, 0, i / NA), dens=0.8)
            t += sr * 1.25 / L; row += 1

    # web between neighbouring arms
    for i in range(NA):
        i2 = (i + 1) % NA; v1, v2 = arm_dir(i), arm_dir(i2)
        depth = 0.30 if i in (3,) else 0.24 if i == 7 else 0.34
        nu, nv = 8, 8; U, Vv = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        reach = depth * (1 - 0.45 * np.sin(U * PI) ** 1.5)
        t = 0.02 + Vv * reach
        p1 = v1 * (R0 + arm_len(i) * t)[..., None]; p2 = v2 * (R0 + arm_len(i2) * t)[..., None]
        P = p1 + (p2 - p1) * U[..., None]
        P[..., 1] = Y0 + 0.03 - 0.05 * np.sin(U * PI) * Vv
        for sg in (1, -1):
            Q = P.copy(); Q[..., 1] += sg * 0.006 * (1 - Vv * 0.7)
            g = grid(Q, np.stack([U * 0.4 * (0.4 + Vv), Vv * 0.5], -1))
            if g.N[:, 1].mean() * sg < 0: g = g.flip()
            j1, f1 = arm_w(i, t.ravel(), B); j2, f2 = arm_w(i2, t.ravel(), B); u = ss(0, 1, U.ravel())
            J = np.c_[j1, j1 + 1, j2, j2 + 1]; Wt = np.c_[(1 - f1) * (1 - u), f1 * (1 - u), (1 - f2) * u, f2 * u]
            X = np.c_[np.full(len(u), 4.0), t.ravel(), np.full(len(u), float(sg)), U.ravel()]
            p.add(skinm, g, skin=(J, Wt), X=X, keepuv=True, dens=0.7)

    p.meta.update(arms=dict(n=NA, nb=NB, r0=R0, y0=Y0, len=[round(arm_len(i), 3) for i in range(NA)], t=[round(seg_t(k), 4) for k in range(NB + 1)],
                            r=[round(float(arm_r(seg_t(k))), 4) for k in range(NB + 1)]), eye=r3(EYED, 3))
    return p


def paint_skin(X, o):
    kind = np.round(X.X[:, 0]).astype(int); P = X.P; t = X.X[:, 1]
    # dorsal-ness: 1 on top, 0 underneath
    dors = ss(-0.5, 0.3, X.N[:, 1])
    arm = kind == 1; web = kind == 4; suck = kind == 2
    dors = np.where(arm, ss(0.75, 0.45, np.abs(X.X[:, 2])), dors)
    dors = np.where(web, (X.X[:, 2] > 0) * 0.85, dors)
    dors = np.where(suck, 0.0, dors)
    # warp
    w = np.c_[fbm(P, 4, 2, 1), fbm(P, 4, 2, 2), fbm(P, 4, 2, 3)] - 0.5
    Q = P + w * 0.12
    big = fbm(Q, 3.5, 5, 11); mid = fbm(Q, 14, 4, 12)
    f1, f2, cid = cells(Q, 38, 5); g1, g2, gid = cells(Q, 110, 6)
    retic = ss(0.0, 0.18, f2 - f1)            # reticulated grooves between skin patches
    pap = ss(0.55, 0.1, g1) * (gid > 0.45)    # papillae
    h1, h2, hid = cells(Q, 16, 9); wart = ss(0.35, 0.05, h1) * (hid > 0.6)
    # base palette of Octopus vulgaris: ochre, rust, umber, cream
    c_dark, c_mid, c_light, c_pale = C('#4a2216'), C('#8e4a2c'), C('#b98a5c'), C('#d9c2a4')
    m = np.clip(big * 1.3 - 0.15 + (mid - 0.5) * 0.6 + (cid - 0.5) * 0.25, 0, 1)
    col = mix(mix(c_dark, c_mid, ss(0.2, 0.5, m)), c_light, ss(0.5, 0.85, m))
    col = col * (0.72 + 0.28 * retic)[:, None]
    # pale spots in pairs along the arms and scattered on the mantle
    s1, _, sid = cells(Q, 9, 21); spot = ss(0.22, 0.12, s1) * (sid > 0.55)
    band = arm * ss(0.6, 0.9, np.sin(t * 70 + mid * 3) * 0.5 + 0.5) * ss(0.5, 0.2, np.abs(np.abs(X.X[:, 2]) - 0.3))
    col = mix(col, c_pale, np.clip(spot * 0.7 + band * 0.35, 0, 1) * dors)
    col = mix(col, c_light * 1.1, wart * 0.4)
    under = mix(C('#c9a48c'), C('#e2cbb4'), mid) * (0.85 + 0.15 * retic)[:, None]
    col = mix(under, col, dors)
    h = (retic * 0.004 + pap * 0.004 + wart * 0.012 + (mid - 0.5) * 0.006) * (0.35 + 0.65 * dors)
    rough = 0.32 + 0.2 * (1 - retic) + (mid - 0.5) * 0.15
    # suckers
    if suck.any():
        L = X.L; rr = np.hypot(L[:, 0], L[:, 2]); inner = ss(0.75, 0.6, rr) * (L[:, 1] > -0.1)
        ang = np.arctan2(L[:, 2], L[:, 0]); ribs = 0.5 + 0.5 * np.sin(ang * 18)
        sc = mix(C('#c89a84'), mix(C('#ecd9c6'), C('#a8705e'), ss(0.45, 0.1, rr)), inner)
        sc = sc * (0.9 + 0.1 * ribs)[:, None]
        col = np.where(suck[:, None], sc, col); h = np.where(suck, ribs * 0.0015 * inner, h); rough = np.where(suck, 0.38, rough)
    # darker inside the mouth and siphon
    col = col * (0.55 + 0.45 * ss(0.1, 0.6, X.ao))[:, None]
    # masks: r = chromatophore drive, g = thinness, b = dorsal
    chroma = np.clip(0.5 + (fbm(Q, 6, 4, 31) - 0.5) * 1.6 + (cid - 0.5) * 0.5, 0, 1)
    thin = np.where(web, 1.0, np.where(arm, 0.25 + 0.75 * t, (1 - X.th) * 0.6))
    o.set(c=col, r=rough, m=0.0, h=h, e=np.c_[chroma, thin, dors], ao=0.7 + 0.3 * retic)


def paint_eye(X, o):
    L = X.L; x, y, z = L[:, 0] / 1.15, L[:, 1] / 0.85, L[:, 2]
    r = np.hypot(x, y); front = ss(0.2, 0.5, z)
    fib = fbm(np.c_[np.arctan2(y, x) * 6, r * 3, z * 0], 2, 4, 3)
    iris = mix(C('#8a6a2a'), C('#d8c080'), fib) * (1 - 0.6 * ss(0.6, 0.95, r))[:, None]
    # horizontal slit pupil with a slight W
    slit = np.abs(y - 0.05 * np.cos(x * 7)) - (0.13 * ss(0.75, 0.3, np.abs(x)))
    pup = ss(0.03, -0.02, slit) * (np.abs(x) < 0.75)
    col = mix(C('#6a3a28'), mix(iris, C('#050404'), pup), front)
    o.set(c=col, r=0.06, m=0.25 * front * (1 - pup), e=np.c_[np.zeros(X.n), np.zeros(X.n), np.zeros(X.n)])
