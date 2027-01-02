"""Shared vocabulary for wardrobe definitions."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from ..geo import *
from ..rig import *
from ..mesh import *
from ..form import TAU, wrap, Tube
from ..block import *
from ..tailor import *
from ..folds import FoldSet, rumple, strokes, Strokes, edge_distance
from ..garment import Garment, Layers, Surf, surf
from ..trim import *
from ..feet import shoe, laces
from ..sim import drape
from .. import wrinkle

ITEMS, OUTFITS = {}, {}


def item(name=None, **kw):
    """Registers a garment. solo: also ships on its own, cut over the garments in `over` with `solo_opts`.
    layer: overrides the layering order. body: reference body. q: budget override."""
    def deco(f):
        ITEMS[name or f.__name__] = f
        for k, v in kw.items(): setattr(f, k, v)
        return f
    return deco


def outfit(id, items, body='m', **kw): OUTFITS[id] = dict(items=items, body=body, **kw)


def drape_top(F, gm, g, cloth='medium', amt=1.0, seed=1, **kw):
    rk = {k: kw.pop(k) for k in ('hold', 'slack', 'mask', 'gap', 'sag', 'edge_keep', 'steps') if k in kw}
    fs = FoldSet(F, 'top', seed, cloth, amt, hem=g.meta['hem'], sleeve=g.meta['sleeve'] or 0, **kw)
    sdf = gm.under.sdf(g.meta['sleeve'] is not None) if gm.under else None
    return rumple(F, g, fs, sdf=sdf, seed=seed, **rk)


def drape_legs(F, gm, g, cloth='medium', amt=1.0, seed=1, **kw):
    rk = {k: kw.pop(k) for k in ('hold', 'slack', 'mask', 'gap', 'sag', 'edge_keep', 'steps') if k in kw}
    fs = FoldSet(F, 'legs', seed, cloth, amt, length=g.meta['length'], **kw)
    return rumple(F, g, fs, sdf=gm.under.sdf(False) if gm.under else None, seed=seed, **rk)


def trim_hidden(gm, outer, keep=0.05, where=None, reach=0.07):
    """Remove faces of garments in `gm.under` hidden beneath shell `outer`, and remember what was covered."""
    from ..field import sample_surface, Rays
    R = Rays(outer.V, outer.T)
    be = boundary_edges(outer.T)
    E = cKDTree(np.concatenate([outer.V[be[:, 0]] * (1 - t) + outer.V[be[:, 1]] * t for t in (0, 0.33, 0.66)])) if len(be) else None
    gm.under.covers.append((outer, keep))
    for inner in gm.under.items:
        for i, p in enumerate(inner.pieces):
            if p.meta.get('notrim') or 'sim' in p.va: continue
            c = p.V[p.T].mean(1); n = fnormals(p.V, p.T)
            d, _, q = R.hit(c - n * 0.012, n)
            cov = d < reach + 0.012
            if E is not None and cov.any(): cov[cov] = E.query(q[cov])[0] > keep
            if where is not None: cov &= where(c)
            if cov.all(): inner.pieces[i] = None
            elif cov.any():
                q = p.sub(~cov); q.meta = dict(p.meta); q.meta['trimmed'] = p.meta.get('trimmed') or p; q.meta['thick'] = 0.0; inner.pieces[i] = q
        inner.pieces = [p for p in inner.pieces if p is not None]


# ---- painters
def stitches(rows=1, at=0.005, thread=0.6, gap=0.006):
    def f(t):
        d, a = t.edge
        for i in range(rows): t.stitch(d, a, at + i * gap, thread=thread)
    return f


def chain(*fs):
    def f(t):
        for q in fs:
            if q: q(t)
    return f


def pocket(gm, M, follow, x, y, w, h, flap=0.0, puff=0.006, slot='main', btn='metal', point=0.0, r=0.012, pleat=False, off=0.004, bellows=0.008, thread=0.6):
    """Patch pocket with optional flap and button."""
    def pp(t):
        d, a = t.edge; t.stitch(d, a, 0.004, thread=thread); t.stitch(d, a, 0.010, thread=thread)
        if pleat:
            u = t.attr('pu'); t.groove(np.abs(u) - w * 0.12, 0.0015, 0.0015, 0.3); t.h = t.h + 0.001 * (np.abs(u) < w * 0.12)
    body = patch(M, x, y, w, h, off, puff, r=0.002, rb=r, point=point * 0.5)
    gm.add(body, slot, walls=bellows + off, follow=follow, paint=pp, stitch=False)
    if flap:
        fl = patch(M, x, y + 0.012, w + 0.008, flap, off + puff + 0.004, 0.002, r=0.002, rb=r, point=point, lift=lambda U, V: 0.004 * V - (puff + 0.002) * ss(0.25, 0, V))
        gm.add(fl, slot, thick=0.003, follow=follow, paint=stitches(1, 0.005, thread), stitch=False)
        if btn: gm.add(buttons(M, [(x, y + 0.012 - flap * 0.72 - point * 0.3)], 0.0075, 'dome', off + puff + 0.010), btn, follow=follow, rigid=True)
    return body


def edge_strip(g, sel, width=0.03, off=0.003, n=60, rows=4):
    """Facing along the part of the open boundary selected by sel(P)."""
    best = None
    for l in loops(g.T):
        k = sel(g.V[l])
        if k.sum() > 3 and (best is None or k.sum() > best[1].sum()): best = (l, k)
    l, k = best
    # longest run
    if not k.all():
        st = np.argmin(k); l = np.roll(l, -st); k = np.roll(k, -st); l = l[k]
    inw = inward(g); S = surf(g)
    P = resample(g.V[l], n, False); I = inw[l][cKDTree(g.V[l]).query(P)[1]]
    P = ndimage.gaussian_filter1d(P, 1.5, axis=0, mode='nearest'); I = norm(ndimage.gaussian_filter1d(I, 4, axis=0, mode='nearest'))
    Q = []
    for t in np.linspace(0, 1, rows):
        q, N = S.near(P + I * width * t); Q.append(q + N * off)
    Q = gsm(np.array(Q), 0.8, False, 1); _, N = S.near(Q)
    o = sheet(Q, False, ('n', N)); o.meta.update(kind='band'); o.va['pv'] = o.va['gv'] * width
    return o




def soft_pocket(gm, M, follow, x, y, w, h, flap=0.05, depth=0.004, point=0.018, slot='main', btn=None, thread=0.35, seed=0, rot=0.0, skew=0.0, body=True, pleat=0.0):
    """Sewn-on pocket of light cloth: a nearly flat bag that sags a little, under a pointed flap."""
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 3)
    def sag(U, V):
        e = np.sqrt(ss(0, 0.35, 1 - np.abs(U)) * ss(1.0, 0.8, V))
        under_flap = ss(flap * 0.3, flap + point + 0.02, V * h) if flap else 1.0
        return e * under_flap * (depth * (0.35 + 0.65 * V) + 0.0015 * np.sin(U * 4 + ph[0] + V * 2) * V)
    def pp(t):
        d, a = t.edge; u, v = t.attr('pu'), t.attr('pv')
        t.stitch(d, a, 0.003, thread=thread); t.stitch(d, a, 0.008, thread=thread)
        t.pucker(d - 0.01, a, 0.0004, 0.01, seed=seed)
        t.shade = t.shade * (1 - 0.3 * ss(flap + 0.025, flap, v))   # shade under the flap
        if pleat:   # inverted pleats at the sides of a bellows pocket
            q = np.abs(u) - w * 0.5 + pleat; k = ss(h, h - 0.03, v)
            t.groove(q, 0.0012, 0.0015, 0.35, k); t.ridge(q + 0.005, 0.005, 0.001, k)
    out = None
    if body:
        out = patch(M, x, y, w, h, 0.0012, 0.0, r=0.0, rb=0.004, lift=sag, edge=0.012, rot=rot, smooth=2.0)
        gm.add(out, slot, walls=0.005, follow=follow, paint=pp, stitch=False, seed=seed, crumple=1.0)
    if flap:
        def shape(U, V):
            # straight sides, then two edges meeting in a low point
            xx = U * (w + 0.006) / 2; yy = V * (flap + point * (1 - np.minimum(np.abs(U - skew), 1)))
            return xx, yy
        def lift(U, V): return 0.0012 + (depth * 0.6 + 0.0022) * ss(0.0, 0.6, V) + 0.0025 * V ** 2 * (0.5 + 0.5 * np.sin(U * 2.5 + ph[1])) + 0.0015 * np.abs(U) ** 3 * V
        fl = patch(M, x, y + 0.008, w + 0.006, flap, 0.0012, 0.0, shape=shape, lift=lift, nu=13, nv=6, rot=rot, smooth=2.0)
        gm.add(fl, slot, thick=0.002, follow=follow, hem_sel=lambda q: q.va['gv'] > 0.1, paint=chain(stitches(2, 0.0035, thread, 0.005), lambda t: t.groove(t.attr('pv') - 0.012, 0.0012, 0.0006, 0.2)), stitch=False, seed=seed + 1, crumple=0.5)
        if btn: gm.add(buttons(M, [(x, y + 0.006 - (flap + point) * 0.8)], 0.0055, 'snap', depth + 0.007), btn, follow=follow, rigid=True)
    return out
