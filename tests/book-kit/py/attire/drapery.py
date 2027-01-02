"""Hanging and draped pieces: skirts sewn to bodices, capes, hoods, cowls, cords."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .block import *
from .tailor import skirt, neck_frame, neck_seam, gores
from .form import TAU, wrap
from .trim import sheet, gsm, gnorm, neck_ring, cord, torus, place
from .garment import surf, Surf
from .sim import drape
from .field import SDF


def hem_ring(F, g, inset=0.004, lift=0.01):
    """start(ang) for a skirt sewn inside the lower edge of shell g."""
    l = loop_near(g, np.array([0, g.V[:, 1].min(), F.zc])); P = g.V[l]
    a = F.theta(P); o = np.argsort(a); a, P = a[o], P[o]
    r = np.hypot(P[:, 0], P[:, 2] - F.zc)
    def start(A):
        rr = np.interp(A, a, r, period=TAU) - inset; y = np.interp(A, a, P[:, 1], period=TAU) + lift
        return np.stack([rr * np.sin(A), y, F.zc + rr * np.cos(A)], 1)
    return start


def hang(F, gm, g=None, top=1.08, bottom=0.3, kind='skirt', rows=7, cols=14, **kw):
    """Draped skirt below bodice g (or on its own). Returns the grid; call gm.sim on it after adding."""
    sim = {k: kw.pop(k) for k in ('stiff_', 'slack', 'drag', 'gaps', 'gapFrom', 'pin', 'blend') if k in kw}
    if 'stiff_' in sim: sim['stiff'] = sim.pop('stiff_')
    under = gm.under.tube if gm.under else None
    sdf = gm.under.sdf(False) if gm.under else torso_dummy(F)
    if g is not None:
        kw.setdefault('start', hem_ring(F, g)); top = float(F.yref(g.V[:, 1].min())) + 0.01
        under = g.meta['tube'] if under is None else under
    sk = skirt(F, top=top, bottom=bottom, under=under, sdf=sdf, **kw)
    if g is not None:
        W0 = surf(g).weights(sk.V); k = ss(0.0, 0.2, sk.va['gv'])[:, None]
        sk.W = W0 * (1 - k) + sk.W * k
    sk.meta['simargs'] = dict(kind=kind, rows=rows, cols=cols, **sim)
    if g is not None: sk.meta['simargs']['anchor'] = lambda Q: surf(sk).weights(Q)
    return sk


def add_hang(gm, sk, slot='main', thick=0.005, **kw):
    kw.setdefault('lip', 0.04)
    gm.add(sk, slot, thick=thick, **kw)
    return gm.sim(sk, **sk.meta['simargs'])


def cape(F, gm, bottom=0.25, spread=1.9, flare=0.25, ease=0.02, folds=9, famp=0.02, seed=0, front=0.0, edge=0.018, bend=0.3, stiff=0.08, over=None):
    """Cloak hanging from the shoulders behind the arms. spread: half angle covered at the hem."""
    s = F.s; nk = F.nk; sh = F.J['uaL']
    y0 = nk['c'][1] - 0.01 * s; y1 = float(F.y(bottom)); L = y0 - y1
    rows = max(10, int(L / edge)); cols = max(12, int(2 * spread * 0.3 * s / edge))
    v = np.linspace(0, 1, rows); u = np.linspace(-1, 1, cols); U, Vv = np.meshgrid(u, v)
    # narrower at the neck, opening over the shoulders
    half = lerp(2.3 + front, spread, ss(0.0, 0.3, Vv))
    A = np.pi + U * half
    rn = 1 / np.sqrt((np.sin(A) / (nk['rx'] + 0.03 * s)) ** 2 + (np.cos(A) / (nk['rz'] + 0.03 * s)) ** 2)
    tb = gm.under.tube if gm.under else F.torso
    yb = sh[1] - 0.16 * s
    rb = tb.r(np.full(A.shape, yb), A) + ease * s
    rb = np.maximum(rb, (sh[0] * 0.9) * np.abs(np.sin(A)) ** 2)
    d = Vv * L
    t1 = ss(0, y0 - yb, d)
    r = lerp(rn, rb, np.sqrt(t1)) + flare * s * np.clip((d - (y0 - yb)) / (yb - y1), 0, 1)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 3)
    wav = np.sin(A * folds + ph[0]) * 0.6 + np.sin(A * round(folds * 1.6) + ph[1]) * 0.4
    r = r + famp * s * wav * Vv ** 0.7
    zc = lerp(nk['c'][2], F.zc, t1)
    y = y0 - d + 0.0 * A - 0.03 * s * np.maximum(np.cos(A), 0) * (1 - t1)
    P = np.stack([r * np.sin(A), y, zc + r * np.cos(A)], -1)
    du = np.concatenate([np.zeros((rows, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    g = grid(P, False, uv=np.stack([du - du[:, -1:] / 2, -d], -1)); gores(g, 2)
    g = orient(g, np.stack([0 * g.V[:, 0], g.V[:, 1], 0 * g.V[:, 0] + F.zc], 1))
    col = gm.under.sdf(True) if gm.under else soft_dummy(F, True)
    if over is not None: col = col.like(np.minimum(col.G, over))
    # keep the cloak behind the arms
    pin = (Vv.ravel() == 0).astype(float)
    g.V = col.push(g.V, 0.012)
    g.V = drape(g.V, g.T, col, pin=pin, bend=bend, stiff=stiff, steps=160, gap=0.012, damp=2.5, seed=seed)
    g.va['ang'] = A.ravel().copy(); g.meta.update(kind='cape', grid=(rows, cols, False))
    W0 = F.weights(g.V, ['torso', 'neck']); k = ss(0.0, 0.15, g.va['gv'])[:, None]
    g.W = W0 * (1 - k) + mixw({'chest2': 1.0}, len(g.V), F.nb) * k
    g.meta['simargs'] = dict(kind='cape', rows=8, cols=9, anchor=lambda Q: surf(g).weights(Q))
    return g


def head_frame(F):
    """Centre and radii of the skull."""
    def make():
        V = F.V[(F.part['head'] > 0.5)]
        if 'ears' in F.masks: V = F.V[(F.part['head'] > 0.5) & (F.masks['ears'] < 0.3)]
        c = F.L['headCenter'].copy(); c[0] = 0
        up = V[V[:, 1] > c[1] - 0.01]
        return c, np.array([np.percentile(np.abs(up[:, 0]), 99), F.L['crown'][1] - c[1], F.L['forehead'][2] - c[2], c[2] - F.L['occiput'][2]])
    return F.memo('headframe', make)


def hood(F, gm, ease=0.035, brim=0.05, point=0.05, opening=0.85, rows=36, cols=56, seed=0, loose=1.0, over=None, **_):
    """Raised hood. Rows run from the crown down into the neckline; columns run from the left edge of the
    face opening round the back to the right edge. over: the cape whose neckline it is sewn to."""
    s, hs = F.s, F.hs; c, (rx, ry, rf, rb) = head_frame(F); nk = F.nk
    v = np.linspace(0, 1, rows); u = np.linspace(0, 1, cols); U, Vv = np.meshgrid(u, v)
    e = ease * hs
    RX, RY, RF, RB = rx + e, ry + e * 0.7, rf + e * 0.8, rb + e * 1.3
    col = drape_env(F, gm, False)
    chin = F.L['menton'][1]
    split = 0.45
    up = np.clip(Vv / split, 0, 1); low = np.clip((Vv - split) / (1 - split), 0, 1)
    th = 0.03 + up * (np.pi / 2 - 0.03)
    # where the hood ends
    if over is not None:
        R_, C_, _c = over.meta['grid']; ring = over.V[:C_]; ra = over.va['ang'][:C_] % TAU; o = np.argsort(ra); ring, ra = ring[o], ra[o]
        end = lambda a: np.stack([np.interp(a % TAU, ra, ring[:, i], period=TAU) for i in range(3)], -1)
    else:
        end = lambda a: np.stack([(nk['rx'] + 0.03 * s) * np.sin(a), nk['c'][1] - 0.03 * s * np.maximum(np.cos(a), 0) + 0 * a, nk['c'][2] + (nk['rz'] + 0.03 * s) * np.cos(a)], -1)
    y_end0 = end(np.array([np.pi]))[0, 1]
    Y0 = np.where(Vv <= split, c[1] + RY * np.cos(th), lerp(c[1], y_end0, low))
    # face opening from the brow down to the throat
    yb0 = c[1] + RY * 0.7
    t = np.clip((yb0 - Y0) / (yb0 - (chin - 0.02 * s)), 0, 1.3)
    op = opening * np.sqrt(np.clip(1 - (1 - np.minimum(t / 0.45, 1)) ** 2, 0, 1)) * (1 - 0.75 * ss(0.7, 1.25, t))
    A = op + U * (TAU - 2 * op)
    ca, sa = np.cos(A), np.sin(A); fr = np.maximum(ca, 0); bk = np.maximum(-ca, 0)
    RZ = lerp(RB, RF, ss(-0.5, 0.5, ca))
    pw = 2.4   # a hood is cut from flat panels, so its section is squarer than the skull
    r_eq = (np.abs(sa / RX) ** pw + np.abs(ca / RZ) ** pw) ** (-1 / pw)
    dome = np.sin(th) ** 0.8
    r = r_eq * dome
    pk = point * hs * np.exp(-((Vv - 0.25) / 0.17) ** 2) * bk ** 4
    X = r * sa; Z = c[2] + r * ca - pk; Y = c[1] + RY * np.cos(th) ** 1.1 + pk * 0.35
    # lower part: fall from the equator and gather into the neckline
    E = end(A)
    k = ss(0.25, 1.0, low)
    Xl = lerp(r_eq * sa, E[..., 0], k); Zl = lerp(c[2] + r_eq * ca, E[..., 2], k); Yl = lerp(c[1], E[..., 1] - 0.012 * s, low)
    wav = fold_wave(A, 8, seed, 0.3) * 0.012 * s * loose * np.sin(np.pi * low) ** 1.2
    Xl = Xl + wav * sa; Zl = Zl + wav * ca
    isl = Vv > split
    X, Y, Z = np.where(isl, Xl, X), np.where(isl, Yl, Y), np.where(isl, Zl, Z)
    # the brim stands forward of the face
    edge = ss(0.3, 0.0, np.minimum(U, 1 - U))
    fw = brim * hs * edge * ss(0.05, 0.4, Vv) * (1 - ss(0.5, 0.95, Vv))
    Z = Z + fw; X = X * (1 - 0.08 * edge * ss(0.2, 0.5, Vv))
    P = np.stack([X, Y, Z], -1)
    P = gsm(P, 1.0)
    P[:-3] = col.push(P[:-3], 0.012 * s)
    P = gsm(P, 0.7)
    du = np.concatenate([np.zeros((rows, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, cols)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    g = grid(P, False, uv=np.stack([du - du[:, -1:] / 2, -dv], -1)); g = orient(g, c - [0, 0.1, 0])
    g.meta.update(kind='cloth', grid=(rows, cols, False)); g.va['ang'] = A.ravel(); g.va['open'] = (op * (Vv < 0.97)).ravel()
    kk = ss(c[1] - 0.07 * hs, nk['c'][1], g.V[:, 1])[:, None]
    W0 = surf(over).weights(g.V) if over is not None else F.weights(g.V, ['torso', 'neck'])
    g.W = smooth(onehot('head', len(g.V), F.nb) * (1 - kk) + W0 * kk, g.A, 10)
    return g


def cowl(F, gm, over=None, width=0.06, thick=0.024, dip=0.03, tail=0.17, n=72, m=18, seed=0, folds=2.5):
    """A lowered hood: soft rolls of cloth round the neck that run out into a flat bag down the back."""
    s = F.s; nk = F.nk; rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 3)
    A = np.linspace(0, TAU, n, endpoint=False) + np.pi
    ca, sa = np.cos(A), np.sin(A); fr, bk = np.maximum(ca, 0), np.maximum(-ca, 0)
    E, _ = shoulder_env(F, gm, A, 0.6, 64, 0.02)
    t = np.linspace(0, 1, m)
    start = (0.012 + dip * fr ** 1.5) * s
    L = (width * (1 + 0.3 * fr) + tail * ss(0.2, 1.0, bk) ** 1.5) * s
    P = along(E, start[:, None] + L[:, None] * t[None]).transpose(1, 0, 2)
    P = gsm(P, 1.0, True)
    N = gnorm(P, True); C = np.array([0, nk['c'][1] - 0.4 * s, F.zc])
    if (N * (P - C)).sum() < 0: N = -N
    T_, AA = np.meshgrid(t, A, indexing='ij'); dist = T_ * L[None]
    q = dist / (width * s)
    roll = np.sin(np.pi * np.clip(q / 1.15, 0, 1)) ** 0.6
    rip = 0.8 + 0.2 * np.sin(q * folds * np.pi + 1.2 * np.sin(AA * 2 + ph[0]))
    bag = 0.45 * np.sin(np.pi * T_) ** 0.8 * bk[None] ** 2 * (1 + 0.4 * np.sin(AA * 9 + ph[1]))
    h = thick * s * np.maximum(roll * rip * (0.8 + 0.6 * bk[None]), bag) * ss(1.0, 0.8, T_) * ss(0.0, 0.15, T_) - 0.004 * ss(0.9, 1.0, T_)
    P = P + N * h[..., None]
    du = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    g = grid(P, True, uv=np.stack([du, -dist], -1)); gores(g, 2)
    g = orient(g, C)
    g.meta.update(kind='cloth', grid=(m, n, True)); g.va['ang'] = AA.ravel().copy()
    g.W = smooth(surf(over).weights(g.V) if over is not None else F.weights(g.V, ['torso', 'neck']), g.A, 8)
    return g


def rope(P, r=0.006, closed=False, n=8, twist=0.0):
    g = tube(np.asarray(P, float), r, n, closed); g.meta['kind'] = 'cord'; return g


def paint_rope(t, pitch=0.012):
    u, v = t.uv[:, 0], t.uv[:, 1]
    w = 0.5 + 0.5 * np.sin((v + u * 1.0) * TAU / pitch)
    t.h = t.h + w * 0.0015; t.shade = t.shade * (0.65 + 0.4 * w)


def hanging_cord(F, gm, P, r=0.006, slot='trim', anchor='hips', kind='cord', rows=6, **kw):
    """A free-hanging cord along path P (top first), simulated as a chain."""
    P = np.asarray(P, float); g = rope(P, r)
    gm.add(g, slot, bone=anchor, paint=paint_rope, stitch=False, **kw)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    from .motion import make_sim, bind
    nodes = resample(P, rows, False)[:, None]
    g.meta['grid'] = (rows, 1, False); g.va['gu'] = np.zeros(len(g.V)); g.va['gv'] = L[cKDTree(P).query(g.V)[1]] / L[-1]
    gm.sim(g, kind=kind, P=nodes, anchor=anchor, blend=0.1)
    return g


def mantle(F, gm, length=1.30, ease=0.02, front=0.03, back=0.05, seed=0, folds=1.0, neck=None, open_front=None):
    """Short shoulder cape (mozzetta, cowl) lying over the shoulders and upper arms."""
    from .tailor import top
    from .folds import FoldSet, rumple
    s = F.s
    g = top(F, hem=length, sleeve=0.5, ease=ease, body_ease=ease * 0.8, fit=0.0, fall=0.1, sleeve_fit=0.0, sleeve_ease=ease * 1.2, flare=0.03,
            neck=neck or dict(width=0.02, front=0.02), under=gm.under, panels='tee', blend=0.07, open_front=open_front,
            hem_curve=lambda a: -front * np.maximum(np.cos(a), 0) ** 2 - back * np.maximum(-np.cos(a), 0) ** 2)
    fs = FoldSet(F, 'top', seed, 'heavy', folds, hem=length, sleeve=0.42, drag=0.4, stack=0.3, hang=1.6)
    rumple(F, g, fs, sdf=gm.under.sdf(True) if gm.under else None, seed=seed, edge_keep=0.8)
    return g


def fold_wave(A, n, seed=0, sharp=0.5):
    """Irregular ring of about n folds over angle A, roughly -1..1: rounded crests between narrower valleys."""
    rng = np.random.default_rng(seed); A = np.asarray(A, float)
    gaps = rng.uniform(0.55, 1.6, n); c = (np.cumsum(gaps) / gaps.sum()) * TAU + rng.uniform(0, TAU)
    w = np.zeros(A.shape)
    for ci, gp in zip(c, gaps / gaps.sum() * TAU):
        d = wrap(A - ci) / (gp * rng.uniform(0.28, 0.42))
        w = w + rng.uniform(0.45, 1.2) * np.exp(-np.abs(d) ** lerp(2.0, 2.8, sharp))
    return w * 1.8 - 0.8


def drape_env(F, gm, arms=True):
    return gm.under.sdf(arms) if gm.under else soft_dummy(F, arms)


def shoulder_env(F, gm, A, reach=0.6, n=48, ease=0.012, arms=True):
    """Meridian profiles of cloth falling from the neck over the dressed body, one per angle in A.
    Returns (arc length [m], points [len(A), m, 3])."""
    s = F.s; nk = F.nk; col = drape_env(F, gm, False)
    A = np.asarray(A, float); ca, sa = np.cos(A), np.sin(A)
    D = np.stack([sa, 0 * sa, ca], 1)
    y_top = nk['c'][1] + 0.03 * s
    ys = np.linspace(y_top, y_top - reach * s, n)
    zc = lerp(nk['c'][2], F.zc, ss(y_top, y_top - 0.2 * s, ys))
    C = np.stack([0 * ys, ys, zc], 1)
    # outermost radius at each height, found by marching inward from outside
    O = C[None] + D[:, None] * 0.7 * s
    t = col.cast(O, np.broadcast_to(-D[:, None], O.shape), 0.0, 0.7 * s)
    R = np.where(np.isfinite(t) & (t < 0.7 * s), 0.7 * s - t, 0.0)
    rn = 1 / np.sqrt((sa / (nk['rx'] + 0.02 * s)) ** 2 + (ca / (nk['rz'] + 0.022 * s)) ** 2)
    if arms:
        # over the upper arm only; beyond that the cape falls as it would with the arms lowered
        full = drape_env(F, gm, True); lim = (F.J['uaL'][0] + 0.11 * s)
        O2 = C[None] + D[:, None] * lim
        t2 = full.cast(O2, np.broadcast_to(-D[:, None], O2.shape), 0.0, lim)
        R2 = np.where(np.isfinite(t2), lim - t2, 0.0)
        R2 = np.where(ys[None] > F.J['uaL'][1] - 0.16 * s, R2, 0)
        R = np.maximum(R, R2)
    R = np.maximum(R, rn[:, None]) + ease * s
    # cloth never tucks back in
    R = np.maximum.accumulate(R, axis=1) + np.linspace(0, 0.02 * s, n)[None]
    R = ndimage.gaussian_filter(R, (1.5, 1.0), mode=('wrap', 'nearest'))
    P = C[None] + D[:, None] * R[..., None]
    return P, R


def along(P, L):
    """Points at arc lengths L [k, m] along profiles P [k, n, 3]."""
    seg = np.linalg.norm(np.diff(P, axis=1), axis=2); acc = np.concatenate([np.zeros((len(P), 1)), np.cumsum(seg, 1)], 1)
    return np.stack([np.stack([np.interp(L[i], acc[i], P[i, :, c]) for c in range(3)], 1) for i in range(len(P))])


def capelet(F, gm, length=0.30, ease=0.014, front=0.03, back=0.04, seed=0, folds=9, famp=0.012, rows=22, cols=120, gap=0.0, side=0.0, dip=0.03):
    """A circular shoulder cape draped from the neck over the shoulders and upper arms.
    length: cloth length from the neckline in reference metres. gap: half angle left open at the front."""
    s = F.s; nk = F.nk; col = drape_env(F, gm, True)
    closed = gap <= 0
    u = np.linspace(0, 1, cols, endpoint=not closed); v = np.linspace(0, 1, rows); U, Vv = np.meshgrid(u, v)
    A1 = (u * TAU + np.pi) if closed else gap + u * (TAU - 2 * gap)
    A = np.broadcast_to(A1, U.shape)
    ca, sa = np.cos(A1), np.sin(A1); fr, bk = np.maximum(ca, 0), np.maximum(-ca, 0)
    E, _ = shoulder_env(F, gm, A1, 0.7, 64, ease)
    # start where the profile leaves the neck
    start = (0.025 + dip * fr ** 1.5) * s
    L = (length + front * fr ** 2 + back * bk ** 2 + side * sa ** 2) * s
    P = along(E, start[:, None] + L[:, None] * v[None]).transpose(1, 0, 2)
    P = gsm(P, 1.0, closed)
    N = gnorm(P, closed); C = np.array([0, nk['c'][1] - 0.4 * s, F.zc])
    if (N * (P - C)).sum() < 0: N = -N
    wav = fold_wave(A, folds, seed)
    P = P + N * (famp * s * (wav + 0.5) * Vv ** 1.3)[..., None]
    du = np.concatenate([np.zeros((rows, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    g = grid(P, closed, uv=np.stack([du - du[:, -1:] / 2, -Vv * L[None]], -1)); gores(g, 3)
    g = orient(g, C)
    g.meta.update(kind='cloth', grid=(rows, cols, closed)); g.va['ang'] = A.ravel().copy()
    gv = g.va['gv']
    # the cape follows the trunk mostly, the arms a little
    W = F.weights(g.V, k=12, sigma=0.03); Wt = F.weights(g.V, ['torso', 'neck'], k=12, sigma=0.03)
    k = (0.5 * ss(0.2, 0.9, gv))[:, None]
    g.W = smooth(Wt * (1 - k) + W * k, g.A, 20)
    return g
