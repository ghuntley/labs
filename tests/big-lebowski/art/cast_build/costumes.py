"""Signature garments, hats and accessories of the cast."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from casual import *


def tri_wave(t): return np.abs((t % 1.0) - 0.5) * 2


def inb(t, a, b, s=0.002): return ss(a - s, a + s, t) * ss(b + s, b - s, t)


# ------------------------------------------------------------------ knitwear
def p_cowichan(F, hem=0.84):
    """Bands of bold geometric knitting on a cream ground: zigzags, a broad band of diamonds and stepped hooks."""
    dark, mid, light, cream = '#3a2a22', '#6e5440', '#9a8064', '#cdbfa4'
    def p(B):
        C = B.C; x, y, z = B.P.T
        arm = C['arm'] > 0.5
        # around the body and around each sleeve, in metres; v runs up the body and down the arm
        u = np.where(arm, C['aa'] * 0.4 / (2 * np.pi), C['th'] * 1.2 / (2 * np.pi))
        v = np.where(arm, 0.60 - C['ta'] * 0.28, y - F.y(hem))
        st = 0.006; u = (np.floor(u / st) + 0.5) * st; v = (np.floor(v / st) + 0.5) * st
        k = B.slot == 0
        B.paint(cream, k * 1.0)
        def lay(c, m): B.paint(c, (m & k) * 1.0)
        def rule(v0, h, c): lay(c, (v > v0) & (v < v0 + h))
        def zig(v0, h, per, c, th=0.4):
            t = (v - v0) / h; zz = tri_wave(u / per)
            lay(c, (t > 0) & (t < 1) & (np.abs(t - (0.2 + 0.6 * zz)) < th / 2))
        def diamonds(v0, h, per, c, c2):
            t = (v - v0) / h - 0.5; q = (u / per) % 1 - 0.5; d = np.abs(t) + np.abs(q)
            lay(c, d < 0.5); lay(cream, d < 0.36); lay(c2, d < 0.24); lay(cream, d < 0.09)
            # small teeth in the gaps
            g = (0.5 - np.abs(q)) + (0.5 - np.abs(t))
            lay(mid, (g < 0.28) & (np.abs(t) < 0.5))
        def hooks(v0, h, per, c):
            # a stepped meander
            t = np.floor((v - v0) / h * 6); q = np.floor(((u / per) % 1) * 12)
            pat = np.array([[int(ch) for ch in r] for r in ('111111000111', '100001000100', '101101110101', '101000010001', '101111111101', '100000000001')][::-1])
            ok = (t >= 0) & (t < 6)
            lay(c, ok & (pat[np.clip(t, 0, 5).astype(int), np.clip(q, 0, 11).astype(int)] > 0))
        def checks(v0, h, c):
            t = (v - v0) / h; lay(c, (t > 0) & (t < 1) & (((np.floor(u / h) + np.floor(t * 2)) % 2) == 0))
        rule(-0.05, 0.10, mid)
        checks(0.062, 0.018, dark); rule(0.092, 0.012, light)
        zig(0.115, 0.05, 0.1, dark, 0.42)
        rule(0.178, 0.012, mid)
        diamonds(0.20, 0.15, 0.15, dark, mid)
        rule(0.36, 0.012, mid)
        hooks(0.385, 0.06, 0.12, dark)
        rule(0.458, 0.012, light)
        zig(0.48, 0.045, 0.1, mid, 0.45)
        checks(0.54, 0.018, dark)
        diamonds(0.575, 0.1, 0.1, mid, dark)
        # the grain of heavy hand knitting
        B.h += k * 0.0012 * np.sin((x + z) * 2 * np.pi / 0.014) * np.sin(y * 2 * np.pi / 0.012)
        B.shade *= 1 - 0.10 * k * fbm3(B.P, 60, 2, 5)
    return p


def cardigan(F, n, hem=0.84, ease=0.028, w0=0.05, w1=0.08, seed=20, paint=None, n_=1024, tris=4000, shawl=0.07):
    """Heavy open cardigan with a shawl collar. slots: 0 knit, 1 collar and ribbing."""
    s = F.s; fit = shoulder_fit(F, ease * 0.4)
    ez = ease_fn(ease, ease * 0.75, extra=lambda C: fit(C) + 0.008 * ss(0.6, 1.6, C['ta']) * ss(0.3, 0.7, C['arm']) - 0.012 * ss(1.7, 1.85, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = top(F, hem, 1.93, ez, 1.0, 0.9, 0.8, seed, tris, field=gapf(F, w0 * s, w1 * s, 1.45, hem), fall=0.06, front=0.0)
    nk = F.nk['c'][1]
    wid = lambda V: shawl * s * np.interp(V, [0, 0.15, 0.4, 0.6, 1.0], [0.8, 1.0, 0.8, 0.45, 0.45])
    parts = [g] + front_band(F, g, wid, 1, 0.012, 0.012, nk - 0.02, None, lift=0.012, n=22)
    parts.append(collar(F, g, 0.035, 0.022, 0.014, 0.06, 0.75, thick=0.01, slot=1, hug=0.4, spread=0.8))
    hw = halfw(F, 1.0)
    def p(B):
        if paint: paint(B)
        for sg in (1, -1): pocket(B, sg * hw * 0.72, F.y(hem + 0.13), 0.12 * s, 0.13 * s, frontm(B, F), 0, 0.003)
        p_hem(F, hem, 0.04)(B); p_cuffs(F, 1.75)(B)
        ribbing(B, B.slot == 1, B.P[:, 1] + B.P[:, 0] * 0.3, 0.012)
    return finish(F, n, parts, p, seed, 1.0, n_, 0.01, 'top')


# ------------------------------------------------------------------ jackets
def field_jacket(F, n, hem=0.82, ease=0.028, open_=0.06, seed=21, tris=3800, paint=None, pockets=True):
    """Open utility jacket with four pockets. slots: 0 cloth, 1 buttons."""
    s = F.s; hw = halfw(F, 1.2)
    def pk(g, F):
        S = surf(g); out = []
        for sg in (1, -1):
            for fx, y, w, h in ((0.68, hem + 0.14, 0.14, 0.16), (0.62, 1.30, 0.11, 0.12)):
                x = sg * min(max(hw * fx, open_ * s + w * s / 2 + 0.03), hw - w * s * 0.3)
                out.append(pouch(F, g, x, F.y(y), w * s, h * s, 0.01, 0, 0.3, 0, S=S))
        return merge(out)
    ex = [pk] if pockets else []
    if open_: ex.append(lambda g, F: merge(front_band(F, g, 0.03 * s, 0, 0.003, 0.004)))
    return jacket(F, n, hem, 1.95, ease, open_=open_, col=dict(height=0.035, flare=0.012, gap=0.6 if open_ else 0.15, fold=0.045, spread=0.7), seed=seed, folds=1.0, seams='top',
                  zip_=not open_, tris=tris, shoulder=0.0, fall=0.08, loose=0.8, extra=ex, paint=paints(p_cuffs(F, 1.8, False), p_yoke(F, 1.41), paint))


def blouson(F, n, hem=0.95, ease=0.028, open_=0.05, seed=22, tris=3500, paint=None, col=None):
    """Waist-length zip jacket with ribbed hem and cuffs. slots: 0 shell, 1 ribbing."""
    s = F.s; fit = shoulder_fit(F, ease * 0.35)
    ez = ease_fn(ease, ease * 0.7, extra=lambda C: fit(C) - ease * 0.4 * ss(F.y(hem + 0.1), F.y(hem), C['y']) * (C['arm'] < 0.5) + 0.006 * ss(0.8, 1.6, C['ta']) * ss(0.3, 0.7, C['arm']) - 0.012 * ss(1.72, 1.85, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = top(F, hem, 1.95, ez, 1.0, 0.8, 1.0, seed, tris, field=gapf(F, open_ * s, open_ * 1.2 * s, 1.45, hem) if open_ else None, fall=0.08, front=0.005)
    parts = [g, collar(F, g, **{'height': 0.035, 'off': ease * 0.5 + 0.01, 'flare': 0.01, 'fold': 0.04, 'gap': 0.6 if open_ else 0.15, 'spread': 0.7, **(col or {})})]
    if open_: parts += front_band(F, g, 0.008, 1, 0.003, 0.003)
    def p(B):
        C = B.C
        k = (torm(B) & (C['y'] < F.y(hem) + 0.05 * s)) | (armm(B) & (C['ta'] > 1.78))
        if not open_: p_zip(F, hem)(B)
        if paint: paint(B)
        B.mask = np.maximum(B.mask, k * 1.0)
        p_hem(F, hem, 0.05)(B); p_cuffs(F, 1.78)(B)
        hw = halfw(F, 1.1)
        for sg in (1, -1): pocket(B, sg * hw * 0.7, F.y(hem + 0.15), 0.025, 0.13, frontm(B, F))
    return finish(F, n, parts, p, seed, 1.1, 512, 0.005, 'top')


def blazer(F, n, hem=0.84, ease=0.024, open_=0.05, seed=23, tris=3800, v=0.16, lapel=0.075, paint=None, peak=0.0):
    """Suit jacket. slots: 0 cloth, 1 trim, 2 buttons."""
    hw = halfw(F, 1.0) / F.s
    return jacket(F, n, hem, 1.95, ease, open_=open_, v=v, vw=0.08, lapel=lapel, lapel_len=0.3, peak=peak, col=dict(height=0.035, flare=0.01, gap=0.7, fold=0.035), seed=seed, tris=tris, btn=2,
                  shoulder=0.004, paint=paints(p_pockets(F, [(hw * 0.65, hem + 0.16, 0.13, 0.04), (-hw * 0.65, hem + 0.16, 0.13, 0.04), (hw * 0.6, 1.33, 0.09, 0.015)], 0), paint))


def smoking(F, n, hem=0.80, ease=0.026, seed=24):
    """Smoking jacket with a satin shawl collar and a cord belt. slots: 0 velvet, 1 satin."""
    s = F.s; v = 0.2
    g = top(F, hem, 1.95, ease_fn(ease, ease * 0.7), 1.0, 0.7, 0.6, seed, 3800, fall=0.1, front=0.0, v=v, vw=0.08)
    S = surf(g); nk = F.nk['c'][1]; yb = nk - v * s - 0.04 * s; parts = [g]
    for sg in (1, -1):
        def ol(U, V, sg=sg):
            y = lerp(nk - 0.01, yb, V); inner = 0.08 * s * np.clip((y - (nk - v * s - 0.03 * s)) / (v * s), 0, 1.2) + 0.003
            return sg * (inner + U * 0.07 * s * np.interp(V, [0, 0.3, 0.7, 1], [0.6, 1, 0.7, 0.05])), y
        parts.append(patch(S, ol, 5, 18, 0.007, 0.006, src=g, slot=1, lift=lambda U, V: 0.005 * np.sin(np.pi * U)))
    parts.append(collar(F, g, 0.03, 0.02, 0.01, 0.04, 0.75, thick=0.006, slot=1, spread=0.7))
    parts.append(belt(F, 1.04, 0.03 * s, 0.008, g, False, 1))
    parts += [limb_over(F, g, sd, 'arm', 1.75, 0.06 * s, 0.004, 1) for sd in 'LR']
    hw = halfw(F, 1.0) / s
    return finish(F, n, parts, p_pockets(F, [(hw * 0.6, hem + 0.12, 0.14, 0.15), (-hw * 0.6, hem + 0.12, 0.14, 0.15)], 0), seed, 0.8, 512, 0.006, 'top')


def waistcoat(F, n, hem=0.93, ease=0.022, seed=25, fringe=False, open_=0.0, paint=None):
    """Waistcoat. slots: 0 cloth, 1 buttons or fringe."""
    s = F.s
    g = top(F, hem, -0.01, ease, 1.0, 0.7, 0.4, seed, 2500, field=opening(F, open_, flare=0.03) if open_ else None, fall=0.1, front=0.0, v=0.18, vw=0.085)
    parts = [g]
    if fringe: parts += fringe_row(F, g, 1.30, 0.07, 1, step=0.011)
    elif not open_: parts.append(buttons(g, [(0, y) for y in np.linspace(F.nk['c'][1] - 0.24 * s, F.y(hem) + 0.05, 5)], 0.007, 1))
    hw = halfw(F, 1.05) / s
    return finish(F, n, parts, paints(p_pockets(F, [(hw * 0.6, hem + 0.1, 0.1, 0.02), (-hw * 0.6, hem + 0.1, 0.1, 0.02)], 0), paint), seed, 0.6, 512, 0.006, 'top')


def garland(F, ease=0.03, seed=5):
    """A wreath of leaves worn across one shoulder and round the waist. slots: 0 and 1 leaves."""
    rng = np.random.default_rng(seed); out = []; Y = F.y
    def leaf(p, n):
        d = rng.normal(size=3); d = norm(d - n * (d @ n) + n * 0.35); w = norm(np.cross(d, n)); L = rng.uniform(0.05, 0.08)
        t = np.linspace(0, 1, 4)[:, None]; hw = np.sin(np.pi * t) * L * 0.28 + 0.001
        c = p + d * L * t + n * 0.01 * np.sin(np.pi * t)
        out.append(grid(np.stack([c - w * hw, c + n * 0.004, c + w * hw], 1), slot=int(rng.integers(2))))
    path = spline([[0.14, Y(1.0), 0.14], [0.02, Y(1.2), 0.18], [-0.11, Y(1.42), 0.12], [-0.12, Y(1.49), -0.02], [-0.08, Y(1.36), -0.13], [0.04, Y(1.18), -0.13], [0.14, Y(1.0), -0.12]], 70)
    ti, bw, _ = F.mS.closest(path); P = F.mS.point(ti, bw); N = norm(F.mS.interp(F.mS.N, ti, bw))
    for p, n in zip(P, N): leaf(p + n * ease, n)
    ang, R = profile(F, np.array([Y(1.0)]))
    for a in np.linspace(-np.pi, np.pi, 60, endpoint=False):
        r = np.interp(a, ang, R[0], period=2 * np.pi) + ease; n = np.array([np.sin(a), 0, np.cos(a)])
        leaf(n * r + [0, Y(1.0) + rng.normal(0, 0.01), 0], n)
    g = merge(out); g.W = F.weights(g.V); return g


def p_blocks(F, x=0.07):
    """Broad pale panels either side of a dark centre, in the second colour."""
    return p_mask(lambda B: (frontm(B, F) & (B.C['ax'] > x * F.s) & (B.P[:, 1] < F.y(1.40)) & (B.P[:, 1] > F.y(1.0))) * 1.0)


# ------------------------------------------------------------------ one-piece
def bodysuit(F, n, sleeve=1.95, length=1.95, seed=30, paint=None, tris=5000, **neck):
    g = suit_shell(F, sleeve, length, 0.005, 0.25, seed, tris, **{'front': 0.0, **neck})
    return finish(F, n, [g], paint, seed, 0.4, 512, 0.003, 'auto')


def swimsuit(F, n, seed=31):
    """A modest one-piece swimsuit."""
    def f(C):
        leg = 0.12 + 0.0 * C['tl']
        cutl = np.where(C['leg'] > 0.3, (leg - 0.1 * ss(0.08, 0.16, C['ax'])) - C['tl'], 1.0) * 0.42
        return both(neckline(F, C, front=0.07, back=0.08, width=0.01), sleeveless(F, C, 0.02), cutl)
    g = shell(F, f, 0.005, relax=10, drape=0.4); g.W = smooth(g.W, g.A, 3); g = g.decimate(3000)
    return finish(F, n, [g], None, seed, 0.2, 256, 0.003, 'none')


def sarong(F, n, seed=32):
    """A wrap knotted at one hip."""
    sk, cl = hang_skirt(F, 1.0, 0.55, None, True, 0.016, 0.05, folds=8, famp=0.01, seed=seed, hemline=lambda th: -0.08 * np.cos(th - 2.2), stiff=0.1, maxD=0.15)
    P, _ = on_surface(surf(sk), [[0.12, F.y(0.99)]], 0.015)
    knot = attach(ellipsoid(P[0], np.array([0.03, 0.028, 0.022]), 10, 6), sk)
    tails = [over_skirt(sk, a, a + 0.3, ln, lambda th, vv: 0.015 + 0.01 * vv, 0, 8, 4, v0=0.03, a1b=(a - 0.1, a + 0.4)) for a, ln in ((0.55, 0.6), (0.8, 0.45))]
    def p(B):
        th = np.arctan2(B.P[:, 0], B.P[:, 2]); d = (th - 0.7 - B.gv * 1.2) * 0.2
        B.seam(np.where(B.issk, d, 1), 0.002, 0.002, 0.0)
    return skirted(F, n, [knot] + tails, sk, cl, p, seed, 0.6, 256, 0.004, 'none', 0.8, ())


def p_spatter(seed=3, cols=('#c8202a', '#2050c0', '#e0b020', '#20a070', '#e06a20', '#1c1c24')):
    """Flicks, drops and runs of paint."""
    def p(B):
        rng = np.random.default_rng(seed); tree = cKDTree(B.P)
        for i in range(420):
            c = cols[i % len(cols)]; o = B.P[rng.integers(len(B.P))]
            big = rng.random() < 0.12; r = rng.uniform(0.02, 0.045) if big else rng.uniform(0.004, 0.014)
            d = norm(rng.normal(size=3) * [1, 1.5, 1]); L = r * rng.uniform(1, 4)
            for t in np.linspace(0, 1, 5 if L > r * 1.5 else 1):
                q = o + d * L * t; rr = r * (1 - 0.6 * t)
                idx = np.array(tree.query_ball_point(q, rr * 1.2), int)
                if not len(idx): continue
                k = np.zeros(len(B.P)); k[idx] = ss(rr * 1.2, rr * 0.8, np.linalg.norm(B.P[idx] - q, axis=1)) * B.main[idx]
                B.paint(c, k); B.h += k * 0.0003
    return p


def p_side_stripe(F, w=0.012):
    def f(B):
        C = B.C
        return np.where(C['arm'] > 0.5, np.abs(np.abs(C['aa']) - 1.57) * 0.05 < w, (C['leg'] > 0.5) & (np.abs(np.abs(C['al']) - 1.57) * 0.07 < w)) * 1.0
    return p_mask(f)


def p_bands(F, ys, h=0.03):
    """Horizontal bands in the second colour at reference heights."""
    return p_mask(lambda B: sum(inb(B.P[:, 1], F.y(y), F.y(y) + h) for y in ys) * torm(B))


def p_badge(F, x=0.09, y=1.33, r=0.03):
    return p_mask(lambda B: (np.hypot(B.P[:, 0] - x * F.s, B.P[:, 1] - F.y(y)) < r) * frontm(B, F) * 1.0)


def p_shoulders(F, y=1.38):
    return p_mask(lambda B: ((B.P[:, 1] > F.y(y)) | (B.C['arm'] > 0.5)) * 1.0)


# ------------------------------------------------------------------ accessories
def one_glove(F, n, side='R'):
    g, _ = gloves(F, n, 1.9, False, 0.003)
    sg = -1 if side == 'R' else 1
    return g.sub(g.V[g.T][:, :, 0].mean(1) * sg > 0), None


def wristband(F, side='R', t=1.85, h=0.05):
    return limb_band(F, side, 'arm', t, h, 0.008, 0.006, 16)


def necklace(F, drop=0.12, r=0.003, off=0.012, beads=0):
    c = F.nk['c']; s = F.s; a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    P = np.stack([np.sin(a) * 0.075 * s, c[1] - 0.01 - drop * s * np.maximum(np.cos(a), 0) ** 1.5, c[2] + np.cos(a) * 0.08 * s + 0.06 * s * np.maximum(np.cos(a), 0)], 1)
    for _ in range(4):
        ti, bw, _ = F.mS.closest(P); P = F.mS.point(ti, bw) + norm(F.mS.interp(F.mS.N, ti, bw)) * off
        P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
    P = F.mS.push_out(P, off)
    g = tube(P, r, 5, closed=True)
    if beads: g = merge([g] + [ellipsoid(p, np.full(3, r * 2.2), 6, 4, slot=1) for p in P[::beads]])
    g.W = F.weights(g.V); return g


def bolo(F):
    c = F.nk['c']; P, _ = over_body(F, [[0, c[1] - 0.07]], 0.02)
    out = [necklace(F, 0.06, 0.0025, 0.016), attach(ellipsoid(P[0], np.array([0.016, 0.02, 0.006]), 10, 6, slot=1), F=F)]
    for sg in (1, -1):
        Q, _ = over_body(F, [[sg * 0.012, c[1] - 0.08 - i * 0.03] for i in range(6)], 0.018)
        t = tube(Q, 0.0025, 4); t.W = F.weights(t.V); out.append(t)
        out.append(attach(tube([Q[-1], Q[-1] - [0, 0.025, 0]], [0.004, 0.002], 6, slot=1), F=F))
    return merge(out)


def scarf(F, ease=0.03):
    """A loose scarf round the neck with one end hanging."""
    c = F.nk['c']; s = F.s
    ring = collar(F, None, 0.05, ease, 0.012, 0.0, 0.0, n=32, rise=-0.01, thick=0.012, hug=0.5)
    ys = np.linspace(c[1] - 0.03, c[1] - 0.4 * s, 12)
    P, _ = over_body(F, np.stack([0.06 + 0.02 * np.linspace(0, 1, 12), ys], 1), ease + 0.02)
    P[:, 2] = ndimage.gaussian_filter1d(P[:, 2], 1.5, mode='nearest')
    q = grid(np.stack([P - [0.04, 0, 0], P + [0, 0, 0.008], P + [0.04, 0, 0]], 1))
    if fnormals(q.V, q.T)[:, 2].mean() < 0: q.flip()
    q = solidify(q, 0.008); q.W = F.weights(q.V)
    return merge([ring, q])


def harness(F, ease=0.02):
    """Flying harness: straps over the shoulders and round the waist and thighs, with a ring at the back."""
    s = F.s; out = []; Y = F.y
    for sg in (1, -1):
        x = sg * 0.09 * s
        out.append(strap(F.mS, [[x, Y(1.05), 0.16], [x, Y(1.3), 0.16], [x, Y(1.46), 0.08], [x, Y(1.48), -0.04], [sg * 0.03, Y(1.34), -0.14], [x, Y(1.08), -0.12]], 0.035, ease, 0.005, 28, 0, F=F))
        out.append(limb_band(F, 'L' if sg > 0 else 'R', 'leg', 0.45, 0.035, ease * 0.6, 0.005, 20))
    out.append(belt(F, 1.06, 0.05, ease + 0.002, None, True, 0, 1))
    P, _ = over_body(F, [[0, Y(1.34)]], ease + 0.01, (0, 0, 1.0))
    a = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    out.append(attach(tube(P[0] + np.stack([np.cos(a) * 0.025, np.sin(a) * 0.025, -0.01 + 0 * a], 1), 0.006, 6, closed=True, slot=1), bone='upperChest'))
    return merge(out)


def valkyrie(F, n, seed=40):
    """Gold breastplate, shoulder guards and a skirt of strips. slots: 0 gold, 1 leather, 2 cloth."""
    s = F.s; waist = 1.07
    g = top(F, waist, -0.01, 0.016, 1.0, 0.8, 0.0, seed, 3000, front=0.07, back=0.04, width=0.01, fall=0.1)
    level_hem(g, F, waist)
    parts = [g, belt(F, waist + 0.01, 0.06, 0.012, g, True, 1, 0)]
    for sd, sg in (('L', 1), ('R', -1)):
        a = F.J['upperArm' + sd]
        for i in range(2):
            e = ellipsoid(a + [sg * (0.0 + 0.04 * i), 0.03 - 0.03 * i, 0], np.array([0.075, 0.05, 0.08]) * (1 - 0.15 * i), 14, 8)
            e = e.sub(e.V[e.T][:, :, 1].mean(1) > a[1] + 0.01 - 0.03 * i)
            parts.append(attach(solidify(e, 0.005), bone='upperArm' + sd))
        parts.append(limb_band(F, sd, 'arm', 1.6, 0.1, 0.008, 0.005, 16))
    P, N = on_surface(surf(g), [[0, F.y(1.36)]], 0.0)
    parts.append(attach(disc(P[0], N[0], 0.028, 0.008, 1, 14), g))
    sk, cl = hang_skirt(F, waist, 0.58, g, False, 0.02, 0.08, folds=12, famp=0.01, seed=seed, slot=2, follow=0.8)
    for i in range(14):
        a = i / 14 * 2 * np.pi
        parts.append(over_skirt(sk, a, a + 0.3, 0.62, lambda th, vv: 0.008 + 0.006 * vv, 1 if i % 2 else 0, 6, 3, v0=0.02))
    def p(B):
        th = np.arctan2(B.P[:, 0], B.P[:, 2])
        B.seam(np.where(B.issk, (((th * 16 / np.pi) % 1) - 0.5) * 0.04, 1), 0.003, 0.003, 0.0)
        B.mask = np.maximum(B.mask, (B.issk & (B.gv > 0.85)) * 1.0)
        x, y, z = B.P.T
        B.seam(np.where(B.main, x, 1), 0.003, 0.003, 0.0)
        B.seam(np.where(B.main, y - F.y(1.2) - np.abs(x) * 0.4, 1), 0.003, 0.003, 0.0)
    return skirted(F, n, parts, sk, cl, p, seed, 0.0, 512, 0.006, 'none', 0.5, ())


def cape(F, n, bot=0.35, seed=41):
    """A cape hanging from the shoulders."""
    sk, cl = hang_skirt(F, 1.45, bot, None, True, 0.05, 0.14, arc=(1.5, 2 * np.pi - 1.5), cols=32, rows=18, folds=7, famp=0.02, seed=seed, grid=(7, 10), follow=0.0)
    def W_(P):
        W = np.zeros((len(P), NBONE)); k = ss(F.y(1.35), F.y(1.0), P[:, 1])
        W[:, BI['upperChest']] = 1 - k; W[:, BI['hips']] = k * 0.6; W[:, BI['spine']] = k * 0.4
        return W
    sk.W = W_(sk.V); cl['W'] = W_(cl['P'].reshape(-1, 3)).reshape(cl['W'].shape)
    cl.update(kind='cape', collide=['upperChest', 'spine', 'hips', 'thigh', 'shin'], arc=1, stiff=0.05, maxD=0.3, drag=2.5, pad=0.04)
    return finish(F, n, [sk], None, seed, 0.5, 256, 0.005, 'none') + (cl,)


def tutu(F, n, seed=42):
    """Short flared chorus skirt."""
    return plain_skirt(F, n, 1.04, 0.78, False, ease=0.016, flare=0.13, folds=14, famp=0.014, seed=seed, follow=0.6)


# ------------------------------------------------------------------ headwear
def _ring(th, r, y): return np.stack([np.sin(th) * r, y + 0 * th, HC[2] + np.cos(th) * r], 1)


def _close(g, P, cols, slot=0):
    ci = len(g.V); ring = np.arange(cols) + len(g.V) - cols
    g.V = np.concatenate([g.V, P[-1].mean(0)[None]]); g.va = {k: np.concatenate([a, a[-1:]]) for k, a in g.va.items()}
    cap = np.stack([np.full(cols, ci), ring, np.roll(ring, -1)], 1)
    if fnormals(g.V, cap)[:, 1].mean() < 0: cap = cap[:, ::-1]
    g.T = np.concatenate([g.T, cap]); g.UV = np.concatenate([g.UV, np.zeros((cols, 3, 2)) + g.UV[-1, 0]]); g.slot = np.concatenate([g.slot, np.full(cols, slot)])
    return g


def brimmed(n, H=0.12, W=0.09, curl=0.05, droop=0.015, crease=0.03, pinch=0.25, taper=0.85, gap=0.014, rim=(0.350, 0.335, 0.322), bandh=0.018, cols=48):
    """A brimmed hat. slots: 0 felt, 1 band."""
    rl = rimline(*rim); th = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    y0 = rl(th); r0 = ndimage.gaussian_filter1d(head_r(th, y0), 2, mode='wrap') + gap
    r0 = np.maximum(r0, head_r(th, y0) + gap * 0.7)
    top_y = 0.407 + (H - 0.07)
    P = []
    for t in np.linspace(0, 1, 12):
        k = lerp(1.0, taper, ss(0, 0.8, t)) * (1 - ss(0.72, 1.0, t) * 0.97)
        fr = np.exp(-((np.abs((th + np.pi) % (2 * np.pi) - np.pi) - 0.75) / 0.35) ** 2)
        r = r0 * k * (1 - pinch * fr * ss(0.2, 0.8, t))
        y = lerp(y0, top_y, np.minimum(1, t / 0.8) ** 0.9) + 0.01 * ss(0.75, 1, t)
        q = _ring(th, r, y)
        q[:, 1] -= crease * np.exp(-(q[:, 0] / 0.03) ** 2) * ss(0.55, 1.0, t)
        P.append(q)
    P = np.array(P)
    crown = _close(orient(grid(P, True), HC), P, cols)
    crown = solidify(crown, 0.004)
    side = np.abs(np.sin(th)) ** 2; fb = np.cos(th) ** 2
    B = []
    for t in np.linspace(0, 1, 7):
        B.append(_ring(th, r0 + W * t * (1 - 0.15 * side * (curl > 0.02)), y0 + 0.004 + curl * side * t ** 2.2 - droop * fb * t ** 1.5))
    b = grid(np.array(B), True)
    if fnormals(b.V, b.T)[:, 1].mean() < 0: b.flip()
    b = solidify(b, 0.005)
    bd = solidify(orient(grid(np.array([_ring(th, r0 + 0.003, y0 + 0.004), _ring(th, r0 * lerp(1, taper, 0.15) + 0.003, y0 + 0.004 + bandh)]), True, slot=1), HC), 0.003)
    return head_finish(n, [crown, b, bd])


def cowboy(n): return brimmed(n, 0.125, 0.105, 0.035, 0.02, 0.025, 0.18, 0.86, rim=(0.352, 0.338, 0.325))
def fedora(n): return brimmed(n, 0.115, 0.055, 0.012, 0.012, 0.02, 0.2, 0.85, bandh=0.028, cols=40)
def sunhat(n): return brimmed(n, 0.115, 0.13, 0.0, 0.035, 0.0, 0.0, 0.85, 0.022, bandh=0.025)


def beret(n):
    rim = rimline(0.352, 0.335, 0.318)
    g = dome_shell(rim, 0.012, 0.004, 14, 40, thick=0.005, extra=lambda th, t: 0.035 * np.sin(np.pi * min(1, t * 1.4)) ** 1.5 * (0.6 + 0.6 * np.sin(th)))
    g.V[:, 1] -= 0.02 * ss(0.0, 0.12, g.V[:, 0]) * ss(0.36, 0.42, g.V[:, 1])
    return head_finish(n, [g, tube(g.rim, 0.006, 5, closed=True, slot=1)])


def ballcap(n):
    rim = rimline(0.350, 0.328, 0.308)
    g = dome_shell(rim, 0.012, 0.008, 10, 36, thick=0.004)
    v = brim(g.rim + [0, 0.004, 0], lambda t: 0.07 * np.cos(np.clip(t / 1.25, -1, 1) * 1.57) ** 0.5 + 0.002, 0.012, 1, 0.005, 1.25)
    return head_finish(n, [g, v])


def peaked_cap(n):
    """Chauffeur's or officer's cap. slots: 0 crown, 1 band, 2 peak, 3 badge."""
    rim = rimline(0.345, 0.328, 0.315)
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); r0 = head_r(th, rim(th)) + 0.012; fr = np.cos(th)
    ring = lambda k, dy, tilt=0.0: _ring(th, r0 * k, rim(th) + dy + tilt * fr)
    bandg = orient(grid(np.array([ring(1.0, 0), ring(1.0, 0.018), ring(1.01, 0.036)]), True, slot=1), HC)
    crown = orient(grid(np.array([ring(1.01, 0.036), ring(1.08, 0.048, 0.006), ring(1.2, 0.062, 0.014), ring(1.18, 0.069, 0.016), ring(0.85, 0.075, 0.013), ring(0.4, 0.079, 0.006), ring(0.02, 0.08)]), True), HC)
    visor = brim(ring(1.0, 0.004), lambda t: 0.055 * np.cos(np.clip(t / 1.2, -1, 1) * 1.57) ** 0.6 + 0.002, 0.025, 2, 0.004, 1.2)
    badge = ellipsoid(ring(1.12, 0.052, 0.008)[0] + [0, 0.002, 0.006], np.array([0.012, 0.014, 0.005]), 10, 6, slot=3)
    return head_finish(n, [crown, bandg, visor, badge])


def headband(n):
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); y = rimline(0.352, 0.335, 0.315)(th); r = head_r(th, y) + 0.016
    return head_finish(n, [tube(_ring(th, r, y), 0.016, 6, closed=True, flat=0.3, up=[0, 1, 0.])])


def hairnet(n):
    """A fine net over the hair, with a thin band across the forehead."""
    rim = rimline(0.358, 0.322, 0.262)
    g = dome_shell(rim, 0.012, 0.004, 22, 60, thick=0)
    P = g.V[:-1].reshape(-1, 60, 3)
    out = [tube(g.rim, 0.0022, 4, closed=True, slot=1)]
    R, Cn = P.shape[:2]
    for sgn in (1, -1):
        for j in range(0, Cn, 3):
            path = np.array([P[i, (j + sgn * i) % Cn] for i in range(0, R - 3, 2)])
            out.append(tube(path, 0.0006, 3, cap=False))
    return head_finish(n, out)


def cowl(n):
    """A close hood framing the face."""
    from hair import scalp
    S = scalp().S; V = S.V; T = S.T
    x, y, z = V.T
    face = (np.sqrt((x / 0.062) ** 2 + ((y - 0.262) / 0.085) ** 2) - 1) * 0.06
    f = np.minimum(np.where(z > 0.03, face, 1.0), y - 0.15)
    g = cut(G(V.copy(), T), f)
    g = g.decimate(1600)
    # bridge over the ears
    g.V = smooth(g.V, g.A, 12, 0.5)
    g.V = g.V + g.N * 0.012
    g.V = S.push_out(g.V, 0.008)
    low = ss(0.22, 0.15, g.V[:, 1]); g.V[:, [0, 2]] *= (1 + 0.25 * low)[:, None]
    g = hem(g, 0.004, 0.01)
    g.W = np.zeros((len(g.V), NBONE)); k = ss(0.21, 0.15, g.V[:, 1]) * 0.8
    g.W[:, BI['head']] = 1 - k; g.W[:, BI['neck']] = k
    return head_finish(n, [g])


def horned(n):
    """Valkyrie helmet. slots: 0 metal, 1 trim, 2 horns."""
    rim = rimline(0.345, 0.322, 0.30)
    g = dome_shell(rim, 0.022, 0.012, 12, 40, thick=0.006)
    parts = [g, tube(g.rim, 0.008, 6, closed=True, slot=1)]
    a = np.linspace(-1.3, 1.3, 16)
    P, _ = on_head(np.stack([0 * a, 0.30 + np.cos(a) * 0.15, 0.02 + np.sin(a) * 0.15], 1), 0.034)
    parts.append(tube(P[2:-2], 0.007, 5, slot=1))
    for sg in (1, -1):
        t = np.linspace(0, 1, 12)
        path = spline([[sg * 0.09, 0.375, 0.02], [sg * 0.15, 0.385, 0.02], [sg * 0.19, 0.43, 0.03], [sg * 0.185, 0.50, 0.05], [sg * 0.16, 0.55, 0.06]], 12)
        parts.append(tube(path, 0.026 * (1 - t) ** 0.8 + 0.002, 10, slot=2))
        parts.append(tube(path[:2], 0.03, 10, slot=1))
    return head_finish(n, parts)


def pin_crown(n):
    """A headdress of bowling pins fanned over a circlet. slots: 0 circlet, 1 pins, 2 stripes."""
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); y = rimline(0.355, 0.335, 0.315)(th); r = head_r(th, y) + 0.02
    parts = [tube(_ring(th, r, y), 0.016, 6, closed=True, flat=0.35, up=[0, 1, 0.])]
    prof = np.array([(0.03, 0), (0.06, .11), (0.05, .18), (0.024, .26), (0.032, .33), (0.02, .375), (0.002, .381)]) * 0.5
    for i, a in enumerate(np.linspace(-1.25, 1.25, 7)):
        d = norm([np.sin(a), np.cos(a), -0.05]); base = np.array([np.sin(a) * 0.085, 0.31 + np.cos(a) * 0.105, 0.03])
        k = 1.0 - 0.08 * abs(i - 3)
        parts.append(tube(base + d * prof[:, 1:] * k, prof[:, 0] * k, 8, slot=1))
        parts.append(tube(base + d * np.array([[0.245], [0.27]]) * 0.5 * k, 0.027 * 0.5 * k, 8, slot=2, cap=False))
    return head_finish(n, parts)


def earrings(n):
    return head_finish(n, [ellipsoid([sg * 0.076, 0.240, 0.018], np.array([0.005, 0.007, 0.005]), 8, 6) for sg in (1, -1)])
