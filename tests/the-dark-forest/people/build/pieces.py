"""Reusable garment recipes.
Adapted from tests/the-matrix/cast/build/pieces.py."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from garment import *
from tailor import *
from coats import *
from rig import *
from geo import norm, frame, align, swing, rot


def ease_fn(torso, arm=None, leg=None, extra=None):
    arm = torso * 0.8 if arm is None else arm; leg = torso if leg is None else leg
    def f(C):
        a = ss(0.3, 0.7, C['arm']); l = ss(0.3, 0.7, C['leg']) * ss(0.0, 0.3, C['tl'])
        e = torso * (1 - a - l).clip(0, 1) + arm * a + leg * l
        return e + (extra(C) if extra else 0)
    return f


def top(F, hem=0.95, sleeve=1.95, ease=0.01, drape=0.8, loose=0.3, folds=0.6, seed=0, tris=5000, field=None, fall=0.2, flare=0.0, **neck):
    base = top_field(F, hem, sleeve, **neck)
    f = (lambda C: np.minimum(base(C), field(C))) if field else base
    e = ease if callable(ease) else ease_fn(ease, extra=(lambda C: flare * ss(1.0, 2.0, C['ta']) * ss(0.3, 0.7, C['arm'])) if flare else None)
    g = shell(F, f, e, relax=12, drape=drape, loose=loose, fall=fall)
    g.W = smooth(g.W, g.A, 4)
    if folds: add_folds(g, F, folds, seed, 0.5)
    return g.decimate(tris)


def legs(F, waist=1.02, length=1.97, ease=0.012, hang=0.8, fall=0.06, loose=0.3, folds=0.6, seed=0, tris=4000, field=None, flare=0.0):
    base = legs_field(F, waist, length)
    f = (lambda C: np.minimum(base(C), field(C))) if field else base
    e = ease if callable(ease) else (lambda C: ease * (0.5 + 0.5 * ss(F.y(waist), F.y(waist) - 0.1, C['y'])) + flare * ss(1.0, 2.0, C['tl']))
    g = shell(F, f, e, relax=12, loose=loose, legs=hang, leg_fall=fall)
    g.W = smooth(g.W, g.A, 4)
    if folds: add_folds(g, F, folds, seed, 0.5)
    return g.decimate(tris)


def suit_shell(F, sleeve=1.95, length=1.9, ease=0.005, folds=0.3, seed=0, tris=8000, field=None, **neck):
    """One-piece bodysuit."""
    def f(C):
        r = both(neckline(F, C, **neck), sleeves(C, sleeve) if sleeve > 0 else sleeveless(F, C, -sleeve), np.where(C['leg'] > 0.3, (length - C['tl']) * 0.42, 1.0))
        return np.minimum(r, field(C)) if field else r
    g = shell(F, f, ease, relax=8)
    g.W = smooth(g.W, g.A, 2)
    if folds: add_folds(g, F, folds, seed, 0.6)
    return g.decimate(tris)


def ground(g, F):
    """Keep soles on the floor."""
    lo = g.V[:, 1].min()
    if lo < 0: g.V[:, 1] = np.where(g.V[:, 1] < 0.06, (g.V[:, 1] - lo) / (0.06 - lo) * 0.06, g.V[:, 1])
    return g


def shoe(F, name, src, tris=3000, **kw):
    return mh_item(F, name, src, tris=tris, edit=ground, sub=kw.pop('sub', False), gap=kw.pop('gap', 0.004), **kw)


def belt(F, y=1.02, h=0.04, ease=0.02, over=None, buckle=True, slot=0, bslot=1, tilt=0.0):
    ex = torso_pts(over, F) if over is not None else None
    b = band(F, y, h, ease, 0.006, 48, slot, ex, tilt=tilt)
    if not buckle: return b
    P, N = on_surface(surf(b), [[0, F.y(y) + tilt]], 0.003)
    bk = attach(rbox(P[0], [0.05 * F.s, h * 1.15, 0.01], 0.003, 1, slot=bslot), b)
    return b + bk


def tuck(g, F, below_y, amt=0.006, span=0.06):
    """Pull a garment in toward the body below a height so it fits under another."""
    ti, bw, d = F.mS.closest(g.V); q = F.mS.point(ti, bw); n = norm(F.mS.interp(F.mS.N, ti, bw))
    k = ss(F.y(below_y) + span, F.y(below_y), g.V[:, 1]) * (coords(g, F)['arm'] < 0.5)
    tgt = q + n * np.minimum(d, amt)[:, None]
    g.V = lerp(g.V, tgt, k[:, None]); return g


def slim(g, F, k=0.5, keep=0.006, where=None):
    """Reduce a garment's looseness."""
    ti, bw, d = F.mS.closest(g.V); q = F.mS.point(ti, bw)
    D = (q - g.V) * (np.maximum(d - keep, 0) / np.maximum(d, 1e-6) * k)[:, None]
    if where is not None: D *= where(coords(g, F))[:, None]
    g.V = g.V + smooth(D, g.A, 4); return g


def shorten(g, F, length=None, sleeve=None, hem=None):
    C = coords(g, F); f = np.ones(len(g.V))
    if length is not None: f = np.minimum(f, np.where(C['leg'] > 0.3, (length - C['tl']) * 0.42, 1))
    if sleeve is not None: f = np.minimum(f, sleeves(C, sleeve))
    if hem is not None: f = np.minimum(f, above(F, C, hem))
    g.meta['cut'] = True
    return cut(g, f)


def placket(B, F, width=0.015, where=None, x0=0.0):
    x, y, z = B.P.T; m = B.main & (z > F.J['spine'][2] + 0.03) & (B.C['arm'] < 0.3)
    if where is not None: m = m & where
    w = max(0.0012, B.texel * 0.8)
    for o in (-width, width): B.seam(np.where(m, x - x0 - o, 1.0), w, 0.001, 0.0)
    B.h += m * 0.001 * (np.abs(x - x0) < width)


def zipper(B, F, where, dist, along):
    w = max(0.0015, B.texel)
    z = (np.abs(dist) < 0.004) & where
    teeth = (np.sin(along * 2 * np.pi / max(0.005, B.texel * 3)) > 0)
    B.h += z * (0.0015 + 0.001 * teeth); B.shade *= np.where(z, 0.6 + 0.6 * teeth, 1.0)
    B.seam(np.where(where, np.abs(dist) - 0.012, 1.0), w, 0.0008, 0.0)


def pocket(B, cx, cy, w, h, where, flap=0.0, depth=0.0015):
    x, y, z = B.P.T; dx, dy = np.abs(x - cx) - w / 2, np.abs(y - cy) - h / 2
    d = np.maximum(dx, dy); wd = max(0.0012, B.texel * 0.8)
    B.seam(np.where(where, d, 1.0), wd, 0.0012, 0.005)
    B.h += where * depth * ss(0.002, -0.004, d)
    if flap: B.seam(np.where(where & (dx < 0), y - (cy + h / 2 - flap), 1.0), wd, 0.0015, 0.0)


def ribbing(B, where, along, period=0.008):
    r = np.sin(along * 2 * np.pi / max(period, B.texel * 4))
    B.h += where * r * 0.0008; B.shade *= 1 - where * 0.08 * (r * 0.5 + 0.5)


def tie(F, over, length=0.42, width=0.042, slot=0, sim=True):
    """Necktie lying on `over`, with a one-column cloth chain."""
    s = F.s; S = surf(over)
    y0 = F.nk['c'][1] - 0.035 * s; n = 16
    v = np.linspace(0, 1, n); ys = y0 - v * length * s
    P, N = on_surface(S, np.stack([np.zeros(n), ys], 1), 0.0)
    z = ndimage.maximum_filter1d(P[:, 2], 5); z = ndimage.gaussian_filter1d(z, 1.2, mode='nearest')
    for i in range(1, n): z[i] = max(z[i], z[i - 1] - 0.012)
    z = z + 0.008
    wid = np.interp(v, [0, 0.08, 0.9, 1.0], [0.3, 0.38, 1.0, 0.05]) * width * s
    u = np.linspace(-1, 1, 5)
    G3 = np.stack([u[None] * wid[:, None], np.repeat(ys[:, None], 5, 1), z[:, None] + 0.003 * (1 - u[None] ** 2)], -1)
    g = grid(G3, slot=slot)
    if fnormals(g.V, g.T)[:, 2].mean() < 0: g.flip()
    g.va['cu'] = np.zeros(len(g.V)); g.va['cv'] = g.va['gv'].copy(); g.va['cw'] = ss(0.1, 0.4, g.va['gv'])
    g = solidify(g, 0.004)
    knot = ellipsoid([0, y0 + 0.004, z[0] + 0.002], np.array([0.017, 0.02, 0.011]) * s, 10, 6, slot=slot)
    knot.V[:, 0] *= 1 + (knot.V[:, 1] - y0) * 12
    out = g + knot
    out.W = over.W[cKDTree(over.V).query(out.V)[1]]
    k = np.linspace(0, n - 1, 6).astype(int)
    CP = np.stack([np.zeros(6), ys[k], z[k]], 1)[:, None]
    cloth = dict(P=CP, W=over.W[cKDTree(over.V).query(CP[:, 0])[1]][:, None], free=np.array([0, 0.3, 0.6, 0.8, 1, 1.0])[:, None], closed=False,
                 collide=['upperChest', 'spine', 'hips'], stiff=0.06, maxD=0.25, drag=3.0, pad=0.03)
    return out, cloth


def chain(P, W, **kw):
    """One-column cloth chain through points P."""
    P = np.asarray(P, float); n = len(P)
    free = np.clip(np.arange(n) / max(1, n * 0.5), 0, 1)
    return dict(P=P[:, None], W=np.asarray(W)[:, None], free=free[:, None], closed=False, **{'stiff': 0.05, 'maxD': 0.3, 'drag': 3.0, **kw})


def comp_info(g):
    """Per-component stats: list of dict(rank, mask, lo, hi, c, ext, lum, col, n)."""
    rk = ranked(g); tex = g.meta.get('tex', {}).get('diffuse')
    im = load_img(tex, 'RGB', 256) if tex else np.full((4, 4, 3), 0.5)
    out = []
    for i in range(rk.max() + 1):
        k = rk == i; P = g.V[g.T[k]].reshape(-1, 3); col = sample(im, g.UV[k].mean(1)).mean(0)
        out.append(dict(rank=i, mask=k, lo=P.min(0), hi=P.max(0), c=P.mean(0), ext=np.ptp(P, 0), col=col, lum=float(lum(col)), n=int(k.sum())))
    return out


def classify(fn):
    """slots fn from a per-component classifier fn(info)->slot (or -1 to drop)."""
    def f(g):
        sl = np.zeros(len(g.T), int)
        for c in comp_info(g): sl[c['mask']] = fn(c)
        return sl
    return f


def keep_if(fn): return lambda g: classify(fn)(g) >= 0


def under(inner, outer, gap=0.006, reach=0.05):
    """Push inner garment vertices beneath an outer garment wherever the outer covers them."""
    S = surf(outer); ti, bw, d = S.closest(inner.V)
    q = S.point(ti, bw); n = norm(S.interp(S.N, ti, bw))
    sd = ((inner.V - q) * n).sum(1); lat = np.linalg.norm((inner.V - q) - n * sd[:, None], axis=1)
    be = np.unique(boundary_edges(outer.T))
    edge = cKDTree(outer.V[be]).query(q)[0] if len(be) else np.ones(len(q))
    k = (d < reach) & (lat < 0.01) & (sd > -gap)
    D = -n * (np.maximum(sd + gap, 0) * k * ss(0.0, 0.02, edge))[:, None]
    Ds = smooth(D, inner.A, 3)
    inner.V = inner.V + np.where((np.linalg.norm(D, axis=1) > np.linalg.norm(Ds, axis=1))[:, None], D, Ds)
    return inner


def layer_fix(g, inner_slot, outer_slot, gap=0.006):
    """Within one multi-slot garment, keep inner_slot beneath outer_slot."""
    vi = np.unique(g.T[g.slot == inner_slot]); vo = g.T[g.slot == outer_slot]
    if not len(vi) or not len(vo): return g
    o = G(g.V, vo); i = g.sub(g.slot == inner_slot); i = under(i, o, gap); g.V[vi] = i.V
    return g


def cull_under(inner, outer, margin=0.03, reach=0.08):
    """Remove triangles of inner that outer fully covers."""
    S = surf(outer); ti, bw, d = S.closest(inner.V)
    q = S.point(ti, bw); n = norm(S.interp(S.N, ti, bw)); sd = ((inner.V - q) * n).sum(1)
    lat = np.linalg.norm((inner.V - q) - n * sd[:, None], axis=1)
    be = np.unique(boundary_edges(outer.T)); edge = cKDTree(outer.V[be]).query(q)[0] if len(be) else np.ones(len(q))
    cov = (d < reach) & (lat < 0.01) & (edge > margin)
    inner.meta['cut'] = True
    return inner.sub(~cov[inner.T].all(1))
