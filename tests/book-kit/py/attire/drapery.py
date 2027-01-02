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


def hood(F, gm, ease=0.03, brim=0.04, point=0.05, opening=0.8, mantle=0.0, rows=30, cols=44, seed=0, loose=1.0):
    """Raised hood falling into a short mantle over the shoulders. Rows run from the crown down;
    columns run from the left edge of the face opening round the back to the right edge."""
    s, hs = F.s, F.hs; c, (rx, ry, rf, rb) = head_frame(F); nk = F.nk
    v = np.linspace(0, 1, rows); u = np.linspace(0, 1, cols); U, Vv = np.meshgrid(u, v)
    e = ease * hs
    RX, RY, RF, RB = rx + e, ry + e * 0.7, rf + e * 0.8, rb + e * 1.2
    col = gm.under.sdf(False) if gm.under else torso_dummy(F)
    y_eq = c[1] - 0.01 * hs; y_bot = nk['c'][1] - 0.05 * s - mantle * s
    split = 0.45
    up = np.clip(Vv / split, 0, 1); low = np.clip((Vv - split) / (1 - split), 0, 1)
    th = 0.04 + up * (np.pi / 2 - 0.04)
    # face opening: half angle
    ylow = lerp(y_eq, y_bot, low)
    chin = F.L['menton'][1]
    op = opening * np.sqrt(np.clip((Vv - 0.2) / 0.2, 0, 1)) * ss(nk['c'][1] - 0.04 * s, chin + 0.0, ylow)
    op = np.maximum(op, 0.002)
    A = op + U * (TAU - 2 * op)
    ca, sa = np.cos(A), np.sin(A); fr = np.maximum(ca, 0); bk = np.maximum(-ca, 0)
    RZ = np.where(ca > 0, RF, RB)
    pk = point * hs * np.exp(-((Vv - 0.24) / 0.18) ** 2) * bk ** 2
    x = RX * np.sin(th) * sa; z = RZ * np.sin(th) * ca - pk; y = c[1] + RY * np.cos(th) + pk * 0.25
    z = z + brim * hs * fr ** 1.5 * ss(0.05, split, Vv)
    y = y - brim * 0.35 * hs * fr ** 2 * ss(0.15, split, Vv)
    # below the equator the cloth falls nearly straight, then spreads over the shoulders
    r_eq = np.hypot(x, z)
    rbody = 1 / np.sqrt((sa / (nk['rx'] + 0.05 * s)) ** 2 + (ca / (nk['rz'] + 0.055 * s)) ** 2) + mantle * s
    spread = ss(chin + 0.02, y_bot, ylow)
    r = lerp(r_eq * (1 - 0.10 * np.sin(np.clip(low * 1.4, 0, 1) * np.pi)), rbody, spread)
    zc = lerp(c[2], nk['c'][2], spread)
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6, 2)
    r = r + (0.012 * np.sin(A * 8 + ph[0]) + 0.006 * np.sin(A * 13 + ph[1])) * s * low * loose
    X = np.where(low > 0, r * sa, x); Z = np.where(low > 0, zc + r * ca + brim * hs * fr ** 1.5 * (1 - ss(0, 0.4, low)), c[2] + z)
    Y = np.where(low > 0, ylow - 0.04 * s * fr * low, y)
    P = np.stack([X, Y, Z], -1)
    g = grid(P, False); g = orient(g, c - [0, 0.1, 0])
    g.V = col.push(g.V, 0.015)
    gv = g.va['gv']
    att = 80 * ss(0.7, 0.4, gv) + 15
    g.V = drape(g.V, g.T, col, pin=(gv < 0.25).astype(float), att=att, bend=0.4, stiff=0.2, steps=100, gap=0.015, seed=seed, maxd=0.08, damp=4)
    Q = g.V.reshape(rows, cols, 3); Q = lerp(Q, gsm(Q, 1.5), ss(0.5, 0.8, Vv)[..., None]); g.V = col.push(Q.reshape(-1, 3), 0.008)
    g.meta.update(kind='cloth', grid=(rows, cols, False)); g.va['ang'] = A.ravel()
    k = ss(c[1] - 0.06 * hs, nk['c'][1] - 0.04 * s, g.V[:, 1])[:, None]
    g.W = smooth(onehot('head', len(g.V), F.nb) * (1 - k) + F.weights(g.V, ['torso', 'neck']) * k, g.A, 8)
    return g


def cowl(F, gm, width=0.06, thick=0.03, drop=0.04, n=56, m=14, seed=0, folds=3):
    """Rolled cowl or lowered hood lying round the neck and over the shoulders."""
    s = F.s; nk = F.nk; rng = np.random.default_rng(seed)
    A = np.linspace(0, TAU, n, endpoint=False); B_ = np.linspace(0, TAU, m, endpoint=False)
    AA, BB = np.meshgrid(A, B_)
    fr = np.maximum(np.cos(AA), 0); bk = np.maximum(-np.cos(AA), 0)
    R = (nk['rx'] + 0.035 * s) * (1 + 0.25 * fr) + 0.02 * s * bk
    y = nk['c'][1] + 0.0 * s - drop * s * fr ** 1.5 - 0.0 * s * bk
    w = width * s * (0.8 + 0.5 * bk); t = thick * s * (0.8 + 0.4 * bk)
    ph = rng.uniform(0, 6)
    wob = 1 + 0.18 * np.sin(BB * folds + AA * 2 + ph) + 0.08 * np.sin(AA * 5 + ph)
    rr = R + w * 0.5 * np.cos(BB) * wob
    yy = y + t * np.sin(BB) * wob - w * 0.35 * np.cos(BB)
    P = np.stack([rr * np.sin(AA), yy, nk['c'][2] + rr * np.cos(AA) * 1.05], -1)
    C = np.stack([R * np.sin(AA), y, nk['c'][2] + R * np.cos(AA) * 1.05], -1)
    col = gm.under.sdf(False) if gm.under else torso_dummy(F)
    lift = np.maximum(0.004 - col.d(P), 0).max(0); lift = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(lift, 7, mode='wrap'), 3, mode='wrap')
    P = P + np.array([0, 1.0, 0]) * lift[None, :, None]; C = C + np.array([0, 1.0, 0]) * lift[None, :, None]
    P = np.concatenate([P, P[:1]])
    C = np.concatenate([C, C[:1]])
    g = sheet(P, True, C); g.weld(1e-6)
    g.meta.update(kind='cloth')
    g.W = smooth(F.weights(g.V, ['torso', 'neck']), g.A, 8)
    return g


def rope(P, r=0.006, closed=False, n=8, twist=0.0):
    g = tube(np.asarray(P, float), r, n, closed); g.meta['kind'] = 'cord'; return g


def paint_rope(t, pitch=0.012):
    u, v = t.uv[:, 0], t.uv[:, 1]
    w = 0.5 + 0.5 * np.sin((v + u * 1.0) * TAU / pitch)
    t.h = t.h + w * 0.0015; t.shade = t.shade * (0.65 + 0.4 * w)


def hanging_cord(F, gm, P, r=0.006, slot='trim', anchor='hips', kind='cord', rows=5, **kw):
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
