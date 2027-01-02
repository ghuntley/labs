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
from .trim import sheet, gsm, gnorm, neck_ring, cord, torus, place, ring_pts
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
    sim = {k: kw.pop(k) for k in ('stiff_', 'slack', 'drag', 'gaps', 'gapFrom', 'pin', 'blend', 'pad', 'spread', 'wind') if k in kw}
    if 'stiff_' in sim: sim['stiff'] = sim.pop('stiff_')
    under = gm.under.tube if gm.under else None
    sdf = gm.under.sdf(False) if gm.under else torso_dummy(F)
    if g is not None:
        kw.setdefault('start', hem_ring(F, g)); top = float(F.yref(g.V[:, 1].min())) + 0.01
        if under is None:
            under = g.meta['tube']
            if kw.get('taut'):
                # below the bodice only the body counts
                k_ = ss(g.V[:, 1].min() - 0.02, g.V[:, 1].min() - 0.12 * F.s, under.t)[:, None]
                under = under.copy(lerp(under.R, F.torso.R + 0.004, k_))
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


def _neckline(F, over, ease=0.025, dip=0.03):
    """f(angle) -> points of the neckline a hood is sewn to, in the fitting pose."""
    s = F.s; nk = F.nk
    if over is not None:
        R_, C_, _c = over.meta['grid']; ring = over.V[:C_]; ra = over.va['ang'][:C_] % TAU; o = np.argsort(ra); ring, ra = ring[o], ra[o]
        return lambda a: np.stack([np.interp(np.asarray(a) % TAU, ra, ring[:, i], period=TAU) for i in range(3)], -1)
    def f(a):
        a = np.asarray(a, float); ca, sa = np.cos(a), np.sin(a)
        return np.stack([(nk['rx'] + ease * s) * sa, nk['c'][1] - 0.02 * s - dip * s * np.maximum(ca, 0) ** 1.5, nk['c'][2] + (nk['rz'] + ease * s) * ca], -1)
    return f


def hood(F, gm, ease=0.036, brim=0.03, point=0.05, opening=1.0, rows=40, cols=64, seed=0, loose=1.0, over=None, **_):
    """Raised hood. Rows run from the crown down to the neckline; columns run from one edge of the face
    opening round the back to the other. over: the cape whose neckline it is sewn to."""
    s, hs = F.s, F.hs; c, (rx, ry, rf, rb) = head_frame(F); nk = F.nk
    end = _neckline(F, over); col = drape_env(F, gm, False)
    e = ease * hs; chin = F.L['menton'][1]
    nose = F.L.get('noseTip', c + [0, -0.03 * hs, rf + 0.03 * hs])
    RX, RY, RB = rx + e, ry + e * 0.75, rb + e * 1.3
    RF = (nose[2] - c[2]) + brim * hs - 0.01 * hs
    v = np.linspace(0, 1, rows); u = np.linspace(0, 1, cols); U, Vv = np.meshgrid(u, v)
    Ef, Eb = end(np.array([0.0, np.pi]))
    ytop = c[1] + RY; ybot = (Ef[1] + Eb[1]) / 2
    # height of each row: a dome over the crown, then straight down
    split = 0.4
    th = np.clip(Vv / split, 0, 1) * np.pi / 2
    low = np.clip((Vv - split) / (1 - split), 0, 1)
    Y = np.where(Vv < split, c[1] + RY * np.cos(th), lerp(c[1], ybot, low))
    # half width of the face opening by height
    y_open = c[1] + RY * 0.68; y_close = Ef[1] + 0.045 * s
    q = np.clip((y_open - Y) / (y_open - y_close), 0, 1)
    hw = (rx * 0.95 + e * 0.45) * opening
    w = hw * np.sqrt(np.clip(1 - (1 - np.minimum(q / 0.35, 1)) ** 2, 0, 1)) * (1 - ss(0.6, 1.0, q))
    # section half width and depths at this height
    dome = np.where(Vv < split, np.sin(th) ** 0.85, 1.0)
    dome = np.maximum(dome, 0.02)
    k = ss(0.3, 1.0, low)                       # gathering into the neckline
    op = np.arcsin(np.clip(w / np.maximum(RX * dome, 1e-4), 0, 0.97)) * (q > 0) * (q < 1)
    op = ndimage.gaussian_filter1d(op[:, 0], 0.8)[:, None] * np.ones_like(U) * (w > 0)
    A = op + U * (TAU - 2 * op)
    ca, sa = np.cos(A), np.sin(A); fr, bk = np.maximum(ca, 0), np.maximum(-ca, 0)
    pw = 2.15
    sq = lambda x: np.sign(x) * np.abs(x) ** (2 / pw)
    X = RX * dome * sq(sa) * (1 + 0.06 * np.sin(np.pi * low))
    Z = c[2] + np.where(ca > 0, RF, RB) * dome * sq(ca)
    pk = point * hs * np.exp(-((Vv - 0.3) / 0.14) ** 2) * bk ** 6
    Z = Z - pk; Y = Y + pk * 0.4
    # below the jaw the front edge sweeps back to the throat
    Z = Z - (RF - (Ef[2] - c[2]) - 0.025 * s) * fr ** 2 * ss(0.5, 1.0, q)
    E = end(A)
    X = lerp(X, E[..., 0] * 0.95, k); Z = lerp(Z, nk['c'][2] + (E[..., 2] - nk['c'][2]) * 0.95, k)
    Y = lerp(Y, E[..., 1] - 0.02 * s, low ** 1.5)
    P = np.stack([X, Y, Z], -1)
    keep = (ss(0.0, 0.1, Vv) * ss(1.0, 0.85, Vv))[..., None]
    for _ in range(3):
        P = lerp(P, col.push(P, 0.012 * s), keep); P = lerp(P, gsm(P, 1.0), keep)
    C = np.stack([0 * Y, P[..., 1] - 0.05, 0 * Y + c[2]], -1); N = _out(P, False, C)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 3)
    wav = fold_wave(A, 9, seed, 0.3)
    gath = np.sin(low * 16 + 1.5 * np.sin(A * 2 + ph[0])) * ss(0.4, 0.7, low) * ss(1.0, 0.85, low) * bk ** 2
    d = (0.011 * s * wav * ss(0.1, 0.6, low) * ss(1.0, 0.8, low) + 0.003 * s * gath) * loose
    P = P + N * d[..., None]
    P = lerp(P, col.push(P, 0.008 * s), keep)
    # relax the cloth round the throat, where the opening closes
    thr = (ss(0.7, 0.95, q) * fr ** 2)[..., None]
    P = lerp(P, gsm(P, 2.0), thr)
    # close the seam above and below the opening
    shut = op[:, 0] <= 1e-4
    m = (P[shut, 0] + P[shut, -1]) / 2; m[:, 0] = 0; P[shut, 0] = m; P[shut, -1] = m
    g = grid(P, False, uv=_grid_uv(P, False))
    g = orient(g, C.reshape(-1, 3))
    g.va['ang'] = A.ravel(); g.va['open'] = op.ravel(); g.va['mid'] = (P[..., 0] * 1.0).ravel()
    g.weld(1e-6)
    g.meta.update(kind='cloth')
    kk = ss(c[1] - 0.06 * hs, ybot + 0.01, g.V[:, 1])[:, None]
    W0 = surf(over).weights(g.V) if over is not None else F.weights(g.V, ['torso', 'neck'])
    g.W = smooth(onehot('head', len(g.V), F.nb) * (1 - kk) + W0 * kk, g.A, 12)
    return g


def cowl(F, gm, over=None, width=0.06, thick=0.022, dip=0.03, tail=0.22, n=96, m=26, seed=0, folds=1.5):
    """A lowered hood: a soft roll of cloth round the neck that runs out into a flat bag down the back."""
    s = F.s; nk = F.nk; rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 3)
    X = relaxed(F, gm)
    A = np.linspace(0, TAU, n, endpoint=False) + np.pi
    ca, sa = np.cos(A), np.sin(A); fr, bk = np.maximum(ca, 0), np.maximum(-ca, 0)
    env = shoulder_env(F, gm, ease=0.010); E = env(A)
    t = np.linspace(0, 1, m)
    start = env.neck(A, 0.0, dip)
    bagk = np.clip(1 - np.abs(wrap(A - np.pi)) / 0.75, 0, 1)
    bagk = bagk * bagk * (3 - 2 * bagk)
    w = width * (0.75 + 0.5 * bk) * s
    L = w + tail * bagk * s
    st = np.maximum(start - 0.015 * s, 0); L = L + (start - st)
    P = along(E, st[:, None] + L[:, None] * t[None]).transpose(1, 0, 2)
    P = gsm(P, 1.5, True)
    C = np.array([0, nk['c'][1] - 0.4 * s, F.zc]); N = _out(P, True, C)
    T_, AA = np.meshgrid(t, A, indexing='ij'); dist = T_ * L[None]
    q = np.clip(dist / w[None], 0, 1)
    roll = np.sin(np.pi * q) ** 0.7
    rip = 0.85 + 0.15 * np.sin(q * folds * TAU + 1.2 * np.sin(AA * 2 + ph[0]))
    across = wrap(AA - np.pi) / 0.75
    bag = 0.7 * np.sin(np.pi * np.clip(T_, 0, 1)) ** 0.8 * bagk[None] ** 0.7 * (1 + 0.35 * np.cos(across * 9 + ph[1]))
    h = thick * s * np.maximum(roll * rip * (0.7 + 0.6 * bk[None]), bag) + 0.003 * s
    h = h * ss(1.0, 0.9, T_) - 0.008 * s * ss(0.12, 0.0, T_)
    P = P + N * h[..., None] + np.array([0, 1.0, 0]) * (np.maximum(h, 0) * 0.35 * (1 - q))[..., None]
    P = gsm(P, 0.8, True)
    g = grid(P, True, uv=_grid_uv(P, True)); gores(g, 2)
    g = orient(g, C)
    g.meta.update(kind='cloth', grid=(m, n, True)); g.va['ang'] = AA.ravel().copy()
    if over is not None:
        R_ = G(over.meta['_relaxed'], over.T, W=over.W); g.W = smooth(Surf(R_).weights(g.V), g.A, 8)
    else: g.W = smooth(F.weights(g.V, ['torso', 'neck']), g.A, 8)
    g.meta['_relaxed'] = g.V.copy(); g.V = X.to_fit(g.V, g.W)
    return g


def rope(P, r=0.006, closed=False, n=8, twist=0.0):
    g = tube(np.asarray(P, float), r, n, closed); g.meta['kind'] = 'cord'; return g


def paint_rope(t, pitch=0.012):
    u, v = t.uv[:, 0], t.uv[:, 1]
    w = 0.5 + 0.5 * np.sin((v + u * 1.0) * TAU / pitch)
    t.h = t.h + w * 0.0015; t.shade = t.shade * (0.65 + 0.4 * w)


def hanging_cord(F, gm, P, r=0.006, slot='trim', anchor='hips', kind='cord', rows=6, ride=None, **kw):
    """A free-hanging cord along path P (top first), simulated as a chain. ride: the sim of the skirt it lies on."""
    P = np.asarray(P, float); g = rope(P, r)
    gm.add(g, slot, bone=anchor, paint=paint_rope, stitch=False, **kw)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    from .motion import make_sim, bind
    nodes = resample(P, rows, False)[:, None]
    g.meta['grid'] = (rows, 1, False); g.va['gu'] = np.zeros(len(g.V)); g.va['gv'] = L[cKDTree(P).query(g.V)[1]] / L[-1]
    gm.sim(g, kind=kind, P=nodes, anchor=anchor, blend=0.1, **(dict(ride=ride, stiff=0.08, slack=0.12) if ride is not None else {}))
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


class Relaxed:
    """The dressed body with its arms lowered toward a standing pose. Loose cloth over the shoulders is
    shaped here and carried back to the fitting pose through its skin weights."""
    def __init__(self, F, under, down=0.42):
        self.F = F; M = np.tile(np.eye(4)[:3], (F.nb, 1, 1))
        for sd, g in (('L', 1), ('R', -1)):
            j = F.J['ua' + sd]
            for i in range(F.nb):
                if F.owner[i] not in ix(ARM[sd] + HAND[sd]): continue
                k = 0.5 if F.bones[i].startswith('half') else 1.0
                R = rot([0, 0, 1], -g * down * k); M[i, :, :3] = R; M[i, :, 3] = j - R @ j
        self.M = M
        from .field import sample_surface
        s = F.s; y0 = F.J['uaL'][1] - 0.75 * s
        keep = (F.V[:, 1] > y0) & ((F.part['handL'] + F.part['handR'] + F.part['head']) < 0.5)
        gs = [G(skin(F.V, M, F.W), F.tris(keep), W=F.W)]
        for g in (under.shells if under else []):
            if g.meta.get('pkind') == 'shoe': continue
            gs.append(G(skin(g.V, M, g.W), g.T, W=g.W))
        self.g = merge(gs); self.S = Surf(self.g)
        P, _, _ = sample_surface(self.g.V, self.g.T, spacing=0.005 * s)
        self.P = P[P[:, 1] > y0]
        self._tree = cKDTree(self.g.V[np.unique(self.g.T)]); self._idx = np.unique(self.g.T)

    def weights(self, P, k=16, sigma=0.03):
        d, i = self._tree.query(np.reshape(P, (-1, 3)), k=k)
        w = np.exp(-((d - d[:, :1]) / sigma) ** 2) + 1e-6; w /= w.sum(1, keepdims=True)
        return (self.g.W[self._idx[i]] * w[..., None]).sum(1)

    def to_fit(self, V, W): return unskin(V, self.M, W)
    def from_fit(self, V, W): return skin(V, self.M, W)


def relaxed(F, gm):
    key = ('relaxed', len(gm.under.items))
    c = gm.under._c.get(key)
    if c is None: c = gm.under._c[key] = Relaxed(F, gm.under)
    return c


def shoulder_env(F, gm, reach=0.6, ease=0.012, nth=96):
    """Envelope of cloth falling from the neck over the shoulders of the relaxed body.
    Returns f(A) -> profile points [len(A), n, 3] in the relaxed pose."""
    key = ('env', reach, ease, nth, len(gm.under.items))
    if key in gm.under._c: return gm.under._c[key]
    from .form import hull_radius
    s = F.s; nk = F.nk; X = relaxed(F, gm)
    ang = np.arange(nth) / nth * TAU; sa, ca = np.sin(ang), np.cos(ang)
    # upper part: rays fanning out from inside the chest, so flat shoulders are sampled evenly
    O = np.array([0, F.J['uaL'][1] - 0.12 * s, lerp(nk['c'][2], F.zc, 0.5)])
    el = np.radians(np.linspace(78, 0, 40))
    EL, AA = np.meshgrid(el, ang, indexing='ij')
    D = np.stack([np.cos(EL) * np.sin(AA), np.sin(EL), np.cos(EL) * np.cos(AA)], -1)
    R = ring_pts(X.S, np.broadcast_to(O, D.shape).copy(), D, 0.5 * s)
    for i in range(len(el)):
        bad = ~np.isfinite(R[i])
        if bad.all(): R[i] = R[i - 1] if i else 0.2 * s
        elif bad.any(): R[i][bad] = np.interp(ang[bad], ang[~bad], R[i][~bad], period=TAU)
    R = ndimage.maximum_filter(R, (3, 5), mode=('nearest', 'wrap'))
    R = np.maximum(ndimage.gaussian_filter(R, (1.5, 3.0), mode=('nearest', 'wrap')), R - 0.003) + ease * s
    R = R + 0.008 * s * np.abs(sa)[None] ** 2 * ss(1.0, 0.3, EL)
    U = O + D * R[..., None]
    # lower part: horizontal slices, never tucking back in
    n = 40; ys = np.linspace(O[1], O[1] - reach * s, n + 1)[1:]; dy = O[1] - ys[0]
    P = X.P[np.argsort(X.P[:, 1])]
    H = np.zeros((n, nth)); prev = R[-1]
    for i, y in enumerate(ys):
        a, b = np.searchsorted(P[:, 1], [y - dy, y + dy]); q = P[a:b]; q = q[np.abs(q[:, 0]) < 0.45 * s]
        r = hull_radius(np.stack([q[:, 0], q[:, 2] - O[2]], 1), ang) + ease * s if len(q) > 20 else prev
        prev = H[i] = np.maximum(r, prev + 0.04 * dy)
    H = ndimage.gaussian_filter(H, (1.5, 3.0), mode=('nearest', 'wrap')) + 0.008 * s * np.abs(sa)[None] ** 2
    Lw = np.stack([H * sa, np.broadcast_to(ys[:, None], H.shape), O[2] + H * ca], -1)
    G_ = np.concatenate([U, Lw]).transpose(1, 0, 2)
    G_ = ndimage.gaussian_filter(G_, (1.5, 2.0, 0), mode=('wrap', 'nearest', 'nearest'))
    # resample evenly by arc length
    seg = np.linalg.norm(np.diff(G_, axis=1), axis=2); acc = np.concatenate([np.zeros((nth, 1)), np.cumsum(seg, 1)], 1)
    L = np.broadcast_to(np.linspace(0, acc[:, -1].min(), 120), (nth, 120))
    G_ = along(G_, L)
    def env(A):
        A = np.asarray(A, float) % TAU; f = A / TAU * nth; i0 = np.floor(f).astype(int) % nth; t = (f - np.floor(f))[:, None, None]
        return G_[i0] * (1 - t) + G_[(i0 + 1) % nth] * t
    def neck(A, extra=0.0, dip=0.0):
        """Arc length at which each profile leaves the neck."""
        A = np.asarray(A, float); E = env(A)
        rn = 1 / np.sqrt((np.sin(A) / (nk['rx'] + (0.018 + extra) * s)) ** 2 + (np.cos(A) / (nk['rz'] + (0.018 + extra) * s)) ** 2)
        r = np.hypot(E[..., 0], E[..., 2] - nk['c'][2])
        i = (r > rn[:, None]).argmax(1)
        st = ndimage.gaussian_filter1d(L[0][i], 2, mode='wrap') if len(A) > 8 else L[0][i]
        return st + dip * s * np.maximum(np.cos(A), 0) ** 1.5
    env.neck = neck
    gm.under._c[key] = env
    return env


def along(P, L):
    """Points at arc lengths L [k, m] along profiles P [k, n, 3]."""
    seg = np.linalg.norm(np.diff(P, axis=1), axis=2); acc = np.concatenate([np.zeros((len(P), 1)), np.cumsum(seg, 1)], 1)
    return np.stack([np.stack([np.interp(L[i], acc[i], P[i, :, c]) for c in range(3)], 1) for i in range(len(P))])


def _grid_uv(P, closed):
    du = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    dv = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    return np.stack([du - du[:, -1:] / 2, -dv], -1)


def _out(P, closed, C):
    N = gnorm(P, closed)
    return -N if (N * (P - C)).sum() < 0 else N


def capelet(F, gm, length=0.32, ease=0.010, front=0.0, back=0.02, seed=0, folds=8, famp=0.014, rows=26, cols=128, gap=0.0, side=0.06, dip=0.03, follow=0.8):
    """A circular shoulder cape draped from the neck over the shoulders and upper arms.
    length: cloth length from the neckline in reference metres. gap: half angle left open at the front."""
    s = F.s; nk = F.nk; X = relaxed(F, gm)
    closed = gap <= 0
    u = np.linspace(0, 1, cols, endpoint=not closed); v = np.linspace(0, 1, rows); U, Vv = np.meshgrid(u, v)
    A1 = (u * TAU + np.pi) if closed else gap + u * (TAU - 2 * gap)
    A = np.broadcast_to(A1, U.shape)
    ca, sa = np.cos(A1), np.sin(A1); fr, bk = np.maximum(ca, 0), np.maximum(-ca, 0)
    env = shoulder_env(F, gm, ease=ease); E = env(A1)
    start = env.neck(A1, 0.0, dip)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, TAU, 2)
    L = (length + front * fr ** 2 + back * bk ** 2 + side * sa ** 2 + 0.006 * np.sin(A1 * 3 + ph[0])) * s
    P = along(E, start[:, None] + L[:, None] * v[None]).transpose(1, 0, 2)
    P = gsm(P, 1.2, closed)
    C = np.array([0, nk['c'][1] - 0.4 * s, F.zc]); N = _out(P, closed, C)
    wav = fold_wave(A + 0.08 * Vv * np.sin(A * 2 + ph[1]), folds, seed, 0.0)
    P = P + N * (famp * s * (wav + 0.8) * ss(0.15, 1.0, Vv))[..., None]
    g = grid(P, closed, uv=_grid_uv(P, closed)); gores(g, 3)
    g = orient(g, C)
    g.meta.update(kind='cloth', grid=(rows, cols, closed)); g.va['ang'] = A.ravel().copy()
    gv = g.va['gv']
    # the cape follows the trunk mostly and the arms in part
    W = F.canon(X.weights(g.V)); W = np.pad(W, ((0, 0), (0, F.nb - NB)))
    Wt = np.pad(F.canon(F.weights(g.V, ['torso', 'neck'], k=12, sigma=0.03)), ((0, 0), (0, F.nb - NB)))
    own = np.array(F.owner); arms = np.isin(own, ix(ARM['L'] + ARM['R'] + HAND['L'] + HAND['R']))
    k = (follow * ss(0.2, 0.7, gv))[:, None]
    Wa = W * arms * k
    g.W = smooth(Wt * (1 - Wa.sum(1, keepdims=True)) + Wa, g.A, 40)
    g.meta['_relaxed'] = g.V.copy()
    g.V = X.to_fit(g.V, g.W)
    return g
