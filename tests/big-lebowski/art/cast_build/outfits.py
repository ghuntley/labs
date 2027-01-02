"""Higher-level garment recipes shared across the wardrobe."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from pieces import *
import gnm


# ------------------------------------------------------------------ helpers
def zc(F): return F.J['spine'][2]


def frontm(B, F): return B.main & (B.P[:, 2] > zc(F) + 0.02) & (B.C['arm'] < 0.3)
def backm(B, F): return B.main & (B.P[:, 2] < zc(F) - 0.02) & (B.C['arm'] < 0.3)
def torm(B): return B.main & (B.C['arm'] < 0.3)
def armm(B): return B.main & (B.C['arm'] > 0.6)


def paints(*fs):
    fs = [f for f in fs if f]
    def p(B):
        for f in fs: f(B)
    return p


def opening(F, w, top=None, flare=0.0):
    """Field that cuts the front of a garment open, half width w."""
    def f(C):
        ww = w * F.s + flare * F.s * ss(F.y(1.3), F.y(0.9), C['y'])
        return np.where((C['z'] > zc(F)) & (C['arm'] < 0.5), C['ax'] - ww, 1.0)
    return f


def allf(*fs):
    fs = [f for f in fs if f]
    return (lambda C: np.minimum.reduce([f(C) for f in fs])) if fs else None


def ragged(F, amp=0.015, f=25, seed=0):
    return lambda C: (fbm3(np.stack([C['x'], C['y'], C['z']], 1), f, 3, seed) - 0.5) * amp * 2


def holes(F, spots):
    """spots: [(centre, radius)] in reference-body coordinates (x, ref y, z)."""
    def f(C):
        P = np.stack([C['x'], C['y'], C['z']], 1); out = np.ones(len(P))
        n = (fbm3(P, 40, 2, 3) - 0.5) * 0.02
        for c, r in spots:
            cc = np.array([c[0] * F.s, F.y(c[1]), c[2] * F.s]); out = np.minimum(out, np.linalg.norm(P - cc, axis=1) - r * F.s + n)
        return out
    return f


def mhg(F, src, keep=None, tris=4000, ease=0.0, slots=None, edit=None, n=512, **maps):
    """A MakeHuman garment ready to be combined through finish()."""
    def pre(g):
        if callable(slots):
            g.slot = np.asarray(slots(g), int)
            if (g.slot < 0).any(): g = g.sub(g.slot >= 0); g.meta['cut'] = True
            return g
        if slots:
            rk = ranked(g)
            for k, v in slots.items(): g.slot[(rk == k) if k >= 0 else (rk >= -k)] = v
    g = from_mh(F, src, keep=keep, ease=ease, pre=pre)
    if edit: g = edit(g, F) or g
    return with_maps(g.decimate(tris), n, **{'contrast': 0.6, **maps})


def inflate(g, amt, where=None, F=None):
    k = np.ones(len(g.V)) if where is None else where(coords(g, F))
    g.V = g.V + norm(smooth(g.N, g.A, 4)) * (amt * smooth(np.asarray(k, float), g.A, 3))[:, None]
    return g


def cutf(g, F, field):
    g.meta['cut'] = True
    return cut(g, field(coords(g, F)))


def bind(g, src):
    """Copy weights (and cloth binding) from the nearest vertex of src."""
    i = cKDTree(src.V).query(g.V)[1]; g.W = src.W[i]
    for k in ('cu', 'cv', 'cw'):
        if k in src.va: g.va[k] = src.va[k][i]
    return g


def box_on(src, x, y, size, slot=1, dirn=(0, 0, -1.0), r=0.006, sink=0.3, tilt=True):
    """A rounded box sitting on a garment surface."""
    S = surf(src); P, N = on_surface(S, [[x, y]], 0.0, dirn); p, n = P[0], N[0]
    n = norm(np.array([n[0], n[1] * 0.3, n[2]])) if tilt else -np.asarray(dirn, float)
    up = norm(np.array([0, 1, 0.]) - n * n[1]); R = np.stack([np.cross(up, n), up, n], 1)
    return attach(rbox(p + n * size[2] * (0.5 - sink), size, r, 1, R, slot), src)


def ring_box(F, b, th, size, slot=1, dy=0.0, r=0.006, sink=0.2):
    """Box on a belt at angle th."""
    y = b.V[:, 1].mean() + dy; d = np.array([np.sin(th), 0, np.cos(th)])
    S = surf(b); P, N = on_surface(S, np.array([d * 0.3 + [0, y, 0]]), 0.0, -d)
    up = np.array([0, 1, 0.]); R = np.stack([np.cross(up, d), up, d], 1)
    return attach(rbox(P[0] + d * size[2] * (0.5 - sink), size, r, 1, R, slot), b)


def edge_trim(F, g, width=0.03, slot=1, off=0.003, where=None, thick=0.003):
    """A band of contrasting cloth following the boundary of g."""
    be = np.unique(boundary_edges(g.T))
    if where is not None: be = be[where(coords(g, F))[be]]
    if not len(be): return None
    d = cKDTree(g.V[be]).query(g.V)[0]
    t = cut(g, width - d)
    if len(t.T) < 4: return None
    t.V = t.V + t.N * off; t.set(slot); t.meta = {'nohem': True, 'fold': 0.3}
    return hem(t, thick, 0.006) if thick else t


def cuffs(F, g, t, h=0.04, ease=0.016, slot=0, limb='arm'):
    return merge([limb_band(F, s, limb, t, h * F.s, ease, 0.005, 20, slot) for s in 'LR'])


def limb_over(F, g, s, limb, t, h=0.04, ease=0.004, slot=0, thick=0.005):
    """Band hugging a garment's sleeve or leg."""
    a, b, c = [F.J[k + s] for k in (('upperArm', 'foreArm', 'hand') if limb == 'arm' else ('thigh', 'shin', 'foot'))]
    p0, p1, u = (a, b, t) if t < 1 else (b, c, t - 1)
    ax = norm(p1 - p0); cen = lerp(p0, p1, u); C = coords(g, F)
    key = 'ta' if limb == 'arm' else 'tl'
    k = (np.abs(C[key] - t) < 0.08) & (C[limb] > 0.5) & ((g.V[:, 0] > 0) == (s == 'L'))
    if k.sum() < 6: return limb_band(F, s, limb, t, h, 0.015, thick, 20, slot)
    Q = g.V[k] - cen; Q -= np.outer(Q @ ax, ax)
    f1 = norm(np.cross(ax, [0, 0, 1.])); f2 = np.cross(ax, f1)
    qa = np.arctan2(Q @ f2, Q @ f1); qr = np.linalg.norm(Q, axis=1)
    T = np.linspace(-np.pi, np.pi, 20, endpoint=False)
    r = np.array([qr[np.abs((qa - q + np.pi) % (2 * np.pi) - np.pi) < 0.45].max(initial=0) for q in T]); r[r == 0] = r.mean()
    r = ndimage.gaussian_filter1d(r, 1, mode='wrap') + ease
    D = np.cos(T)[:, None] * f1 + np.sin(T)[:, None] * f2
    P = np.array([cen + ax * o + D * (r * m)[:, None] for o, m in ((-h / 2, 0.97), (0, 1.03), (h / 2, 0.97))])
    o = orient(grid(P, True, slot=slot), cen); o = solidify(o, thick)
    return bind(o, g)


# ------------------------------------------------------------------ skirts
def leg_skin(F, g, follow=0.8, top_w=None, split=0.14):
    """Skin a hanging skirt to the thighs."""
    v = g.va['gv']; x, y, z = g.V.T
    lw = follow * ss(0.0, 0.5, v); l = np.clip(0.5 + x / (split * F.s), 0, 1)
    shin = ss(F.J['shinL'][1] + 0.08, F.J['shinL'][1] - 0.15, y) * 0.7
    W = np.zeros((len(x), NBONE))
    for s, k in (('L', l), ('R', 1 - l)):
        W[:, BI['thigh' + s]] = lw * k * (1 - shin); W[:, BI['shin' + s]] = lw * k * shin
    base = top_w if top_w is not None else np.tile(np.eye(NBONE)[BI['hips']], (len(x), 1))
    g.W = W + base * (1 - lw)[:, None]
    for k in ('cu', 'cv', 'cw'): g.va.pop(k, None)
    return g


def hang_skirt(F, top_y, bot, up=None, sim=True, ease=0.015, flare=0.06, rows=None, cols=48, folds=9, famp=0.008, seed=1, follow=0.8, slot=0, **kw):
    """Skirt below `up` (or standalone). Returns (G, cloth or None)."""
    L = top_y - bot
    rows = rows or int(np.clip(L * 24, 8, 20))
    simg = kw.pop('grid', (int(np.clip(L * 10, 5, 8)), 14))
    tp = torso_pts(up, F) if up is not None else None
    sk, cl = skirt(F, top_y + (0.005 if up is not None else 0), bot, ease=ease, flare=flare, rows=rows, cols=cols, folds=folds, famp=famp, seed=seed, join=tp, sim=simg, thick=0, **kw)
    sk.set(slot); sk.meta['nohem'] = False
    W0 = up.W[cKDTree(up.V).query(sk.V)[1]] if up is not None else None
    if sim:
        if W0 is not None: sk.W = W0
        else: sk.W = F.weights(sk.V)
        sk.va['cw'] = ss(0.0, 0.15, sk.va['gv'])
        return sk, cl
    return leg_skin(F, sk, follow, W0), None


def skirted(F, name, parts, sk, cl, paint=None, seed=1, folds=0.8, n=512, thick=0.004, seams='auto', sfolds=0.6, sseams=(-1.6, 1.6, np.pi)):
    """finish() for an upper garment plus a skirt."""
    parts = [p for p in parts if p is not None]; isk = len(parts)
    L = np.ptp(sk.V[:, 1])
    def p(B):
        skirt_paint(B, F, B.pid == isk, L, seed, sfolds, cl is not None and not cl['closed'], sseams)
        if paint: paint(B)
    g, mp = finish(F, name, parts + [sk], p, seed, folds, n, thick, seams)
    return (g, mp, cl) if cl is not None else (g, mp)


def plain_skirt(F, name, top_y=1.04, bot=0.5, sim=True, band_=True, slot=0, **kw):
    seed = kw.get('seed', 1)
    sk, cl = hang_skirt(F, top_y, bot, None, sim, slot=slot, **kw)
    parts = [sk]
    if band_: parts.append(band(F, top_y - 0.01, 0.035 * F.s, kw.get('ease', 0.015) + 0.006, 0.005))
    sk.meta['fold'] = 0.0
    L = np.ptp(sk.V[:, 1])
    g, mp = finish(F, name, parts, lambda B: skirt_paint(B, F, B.main, L, seed, 0.6, False, (-1.6, 1.6, np.pi)), seed, 0.5, 512, 0.004, 'none')
    return (g, mp, cl) if cl is not None else (g, mp)


# ------------------------------------------------------------------ paint
def p_cuffs(F, t=1.8, rib=True):
    def p(B):
        C = B.C; a = armm(B)
        if rib: ribbing(B, a & (C['ta'] > t), C['aa'] * 0.04)
        B.seam(np.where(a, (C['ta'] - t) * 0.27, 1), max(0.0012, B.texel), 0.001, 0.0)
    return p


def p_hem(F, y, h=0.05, rib=True):
    def p(B):
        C = B.C; m = torm(B); yy = F.y(y) + h * F.s
        if rib: ribbing(B, m & (C['y'] < yy), C['th'] * 0.15)
        B.seam(np.where(m, C['y'] - yy, 1), max(0.0012, B.texel), 0.001, 0.0)
    return p


def p_zip(F, y0=0.9, y1=2.0, x0=0.0):
    return lambda B: zipper(B, F, frontm(B, F) & (B.P[:, 1] > F.y(y0)) & (B.P[:, 1] < F.y(y1)), B.P[:, 0] - x0 * F.s, B.P[:, 1])


def p_pockets(F, spots, flap=0.03):
    def p(B):
        m = frontm(B, F)
        for x, y, w, h in spots: pocket(B, x * F.s, F.y(y), w * F.s, h * F.s, m, flap * F.s)
    return p


def p_mask(fn, pid=0):
    """Secondary colour where fn(B) is high."""
    def p(B):
        k = B.pid == pid if pid is not None else np.ones(len(B.P), bool)
        B.mask = np.maximum(B.mask, np.clip(fn(B), 0, 1) * k)
    return p


def p_grime(amt=0.3, seed=0, f=8):
    def p(B):
        n = fbm3(B.P, f, 4, seed + 20); B.shade *= 1 - amt * ss(0.45, 0.7, n)
    return p


def p_pants(F, waist=1.03, cargo=False, crease=False):
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel)
        wy = F.y(waist) - 0.04 * F.s
        B.seam(np.where(B.main, y - wy, 1), w, 0.0012, 0.0)
        fr = B.main & (z > zc(F)) & (y < wy) & (y > F.y(0.86))
        B.seam(np.where(fr, x - 0.03 * F.s + np.maximum(F.y(0.9) - y, 0), 1), w, 0.001, 0.0)
        for sg in (1, -1):
            pocket(B, sg * 0.09 * F.s, F.y(0.9), 0.12 * F.s, 0.12 * F.s, B.main & (z < zc(F) - 0.03))
        lg = B.main & (C['leg'] > 0.5)
        if cargo:
            d = np.maximum(np.abs((C['al'] - 1.5) * 0.08) - 0.07, np.abs((C['tl'] - 0.6) * 0.42) - 0.09)
            B.seam(np.where(lg, d, 1), w, 0.0015, 0.005); B.h += lg * 0.003 * ss(0.003, -0.005, d)
            B.seam(np.where(lg & (d < 0), (C['tl'] - 0.5) * 0.42, 1), w, 0.0015, 0.0)
        if crease: B.h += lg * 0.002 * np.exp(-((np.minimum(np.abs(C['al']), np.pi - np.abs(C['al'])) * 0.07) / 0.006) ** 2)
    return p


def p_stripes(F, period=0.05, duty=0.5, pid=0, vertical=False):
    return p_mask(lambda B: ss(0.1, 0.3, np.sin((B.C['th'] * 0.15 if vertical else B.P[:, 1]) * 2 * np.pi / period) + (duty - 0.5) * 2), pid)


def p_floral(scale=28, seed=0, pid=0, amt=0.0):
    """Small scattered blossoms with a few leaves, on a jittered lattice."""
    def f(B):
        Q = B.P * scale; rng = np.random.default_rng(seed); tab = rng.random((4096, 5))
        out = np.zeros(len(Q)); base = np.floor(Q).astype(int)
        for o in np.ndindex(3, 3, 3):
            c = base + np.array(o) - 1
            h = ((c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791)) & 4095
            t = tab[h]; d = Q - (c + 0.2 + 0.6 * t[:, :3])
            # project onto the plane of the cloth so blossoms stay round
            d = d - B.N * (d * B.N).sum(1, keepdims=True) * 0.8
            a = np.arctan2(d[:, 1], d[:, 0] + d[:, 2]) + t[:, 3] * 6.28; r = np.linalg.norm(d, axis=1)
            rad = (0.26 + 0.14 * t[:, 4] - amt) * (0.72 + 0.28 * np.cos(a * 5))
            out = np.maximum(out, ss(rad + 0.04, rad - 0.04, r) * ss(0.04, 0.09, r) * (t[:, 4] > 0.25))
        return out
    return p_mask(f, pid)


def p_yoke(F, y=1.40):
    return lambda B: B.seam(np.where(torm(B), B.P[:, 1] - F.y(y), 1), max(0.0012, B.texel), 0.0012, 0.006, along=B.P[:, 0])


# ------------------------------------------------------------------ recipes
def basic_top(F, name, hem=0.93, sleeve=1.95, ease=0.012, drape=0.9, loose=0.5, folds=0.7, seed=1, tris=4500, paint=None, extra=(), n=512, thick=0.004, seams='top', **kw):
    g = top(F, hem, sleeve, ease, drape, loose, folds, seed, tris, **kw)
    parts = [g] + [e(g, F) if callable(e) else e for e in extra]
    return finish(F, name, parts, paint, seed, 1.0, n, thick, seams)


def pants(F, name, waist=1.03, length=1.97, ease=0.014, hang=0.9, fall=0.05, loose=0.4, folds=0.7, seed=1, tris=3500, paint=None, extra=(), cargo=False, crease=False, **kw):
    g = legs(F, waist, length, ease, hang, fall, loose, folds, seed, tris, **kw)
    parts = [g] + [e(g, F) if callable(e) else e for e in extra]
    return finish(F, name, parts, paints(p_pants(F, waist, cargo, crease), paint), seed, 1.0, 512, 0.004, 'legs')


def jacket(F, name, hem=0.88, sleeve=1.96, ease=0.02, open_=0.0, v=0.0, vw=None, col=None, lapel=0.0, lapel_len=0.28, peak=0.0, cuff=0.0, waistband=0.0,
           btn=0, seed=1, folds=0.8, tris=5000, paint=None, extra=(), shoulder=0.006, n=512, neck=None, field=None, seams='tailored', trim=0.0, tslot=1, fall=0.12, flare=0.004, zip_=False, loose=0.7):
    """Hip-length jacket or blazer."""
    neck = dict(neck or {'front': 0.005})
    ez = ease_fn(ease, ease * 0.7 + 0.004, extra=lambda C: shoulder * np.exp(-(C['ta'] / 0.3) ** 2) * ss(F.y(1.40), F.y(1.47), C['y']) + flare * ss(1.2, 2.0, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = top(F, hem, sleeve, ez, 1.0, loose, folds * 0.8, seed, tris, field=allf(opening(F, open_) if open_ else None, field), fall=fall, v=v, vw=vw, **neck)
    parts = [g]
    if col is not None: parts.append(collar(F, g, **{'height': 0.035, 'off': ease * 0.5 + 0.01, 'flare': 0.006, **col}))
    if lapel: parts += lapels(F, g, lapel, lapel_len, v, vw, open_, peak)
    if cuff: parts += [limb_over(F, g, s, 'arm', sleeve - 0.04 - cuff * 1.9, cuff * F.s, 0.004, tslot if trim else 0) for s in 'LR']
    if waistband: parts.append(belt(F, hem + waistband / 2, waistband * F.s, 0.006, g, False, tslot if trim else 0))
    if trim: parts.append(edge_trim(F, g, trim * F.s, tslot, where=lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(hem) + 0.03)))
    if btn:
        y_a = (F.nk['c'][1] - v * F.s - 0.05) if v else F.y(1.40)
        parts.append(buttons(g, [((open_ * F.s + 0.02) if open_ else 0.012, y) for y in np.linspace(y_a, F.y(hem) + 0.08, btn)], 0.009 * F.s, 2))
    parts += [e(g, F) if callable(e) else e for e in extra]
    def p(B):
        if zip_: p_zip(F, hem)(B)
        elif not open_: B.seam(np.where(frontm(B, F), B.P[:, 0] - 0.004, 1.0), max(0.0015, B.texel), 0.0016, 0.01, along=B.P[:, 1])
        if paint: paint(B)
    return finish(F, name, parts, p, seed, folds, n, 0.005, seams)


def lapels(F, up, lapel, lapel_len, v, vw=None, open_=0.0, peak=0.0, slot=0):
    s = F.s; S = surf(up); nk = F.nk; ytop = nk['c'][1] - 0.01 * s; ybot = ytop - lapel_len * s
    w0 = (vw * s if vw else nk['rx'] * 0.95); out = []
    for sg in (1, -1):
        def ol(U, V, sg=sg):
            y = lerp(ytop, ybot, V); h = (y - nk['c'][1]) + 0.03 * s
            inner = w0 * np.clip((h + v * s) / max(v * s, 1e-3), 0, 1.2) if v > 0 else 0.004 + 0 * V
            inner = np.maximum(np.maximum(inner, open_ * s), 0.002) + 0.004
            prof = [0.5, 0.62, 0.42, 1.0, 0.72, 0.04] if not peak else [0.5, 0.6, 0.45, 1.05, 0.7, 0.04]
            wid = lapel * s * np.interp(V, [0, 0.14, 0.22, 0.27, 0.6, 1], prof)
            return sg * (inner + U * wid), y + U * (0.012 + peak * 0.03) * ss(0.5, 0.27, V) * ss(0.2, 0.27, V)
        out.append(patch(S, ol, 6, 24, 0.006, 0.005, src=up, slot=slot, lift=lambda U, V: 0.006 * (1 - U) ** 2 * (1 - V * 0.6)))
    return out


def dress(F, name, bot=0.5, waist=1.06, sleeve=0.0, ease=0.008, flare=0.06, sim=True, seed=1, field=None, paint=None, extra=(), n=512, folds=0.5, famp=0.008, nfolds=9, skease=0.012, drape=0.6, **kw):
    sk_kw = {k: kw.pop(k) for k in ('fall', 'follow', 'stiff', 'maxD', 'slit', 'gap', 'gap_top', 'shape', 'hemline', 'pad', 'bridge', 'slide') if k in kw}
    g = top(F, waist, sleeve, ease, drape, 0.4, folds * 0.6, seed, 3500, field=field, **kw)
    level_hem(g, F, waist)
    parts = [g] + [e(g, F) if callable(e) else e for e in extra]
    sk, cl = hang_skirt(F, waist + 0.012, bot, g, sim, skease, flare, folds=nfolds, famp=famp, seed=seed, **sk_kw)
    # a lining across the waist seam
    parts.append(band(F, waist, 0.07 * F.s, ease * 0.6, 0, 32))
    return skirted(F, name, parts, sk, cl, paint, seed, folds, n, 0.004, 'top', folds)


def gi(F, name, hem=0.80, sleeve=1.55, seed=3, belt_=True, ease=0.022, v=0.2):
    """Wrap-front martial arts jacket with contrasting lapel band. slots: 0 cloth, 1 trim, 2 belt."""
    s = F.s
    ez = ease_fn(ease, ease * 1.1, extra=lambda C: 0.03 * ss(0.3, sleeve, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = top(F, hem, sleeve, ez, 1.0, 0.8, 0.8, seed, 5000, fall=0.05, front=0.0, v=v, vw=0.075)
    S = surf(g); nk = F.nk['c'][1]; yb = nk - v * s - 0.02
    parts = [g]
    # crossover band: from each side of the neck across to the opposite hip
    for sg, off in ((1, 0.008), (-1, 0.005)):
        yend = F.y(1.02) if sg > 0 else yb - 0.03
        def ol(U, V, sg=sg, yend=yend):
            y = lerp(nk - 0.01, yend, V); t = (nk - 0.01 - y) / (nk - 0.01 - yb)
            x = sg * 0.075 * s * (1 - t)
            return x + sg * U * 0.045 * s, y
        parts.append(patch(S, ol, 4, 18, off, 0.006, src=g, slot=1))
    parts.append(collar(F, g, 0.03, 0.014, 0.01, 0.0, 0.75, thick=0.007, slot=1, hug=0.5))
    if belt_:
        b = belt(F, 1.04, 0.045 * s, 0.008, g, False, 2); parts.append(b)
        P, _ = on_surface(surf(b), [[0, F.y(1.04)]], 0.01)
        parts.append(attach(ellipsoid(P[0], np.array([0.03, 0.025, 0.018]) * s, 10, 6, slot=2), b))
        for sg in (1, -1):
            t = patch(S, lambda U, V, sg=sg: (sg * (0.01 + 0.07 * V) * s + (U - 0.5) * 0.04 * s, lerp(F.y(1.04), F.y(hem + 0.03), V)), 3, 8, 0.012, 0.005, src=g, slot=2)
            parts.append(t)
    return finish(F, name, parts, None, seed, 1.3, 512, 0.006, 'top')


def apron(F, name, bot=0.5, waist=1.06, bib=True, ease=0.035, seed=2, pocket_=True, sim=True):
    s = F.s; parts = []
    sk, cl = hang_skirt(F, waist, bot, None, sim, ease, 0.03, arc=(-1.15, 1.15), cols=24, grid=(6, 8), famp=0.006, seed=seed, kind='skirt')
    if cl is not None: cl['arc'] = 1; cl['slide'] = 0.0; cl['bridge'] = 1.0; cl['slip'] = 0.0
    b = band(F, waist, 0.03 * s, ease + 0.004, 0.004, 40, 0)
    parts.append(b)
    if bib:
        g = top(F, waist - 0.01, -0.02, ease * 0.8, 1.0, 0.6, 0.2, seed, 1500, field=lambda C: both(C['z'] - zc(F) - 0.02, (0.085 + 0.07 * ss(F.y(1.24), F.y(waist), C['y'])) * s - C['ax'], F.y(1.36) - C['y']))
        parts.insert(0, g)
        for sg in (1, -1):
            c = F.nk['c']
            parts.append(strap(F.mS, [[sg * 0.075 * s, F.y(1.35), 0.15], [sg * 0.075 * s, F.y(1.45), 0.08], [sg * 0.07 * s, c[1] + 0.0, -0.02], [sg * 0.02, c[1] + 0.01, -0.08]], 0.025 * s, ease * 0.8, 0.003, 14, 0, F=F))
    def p(B):
        if pocket_:
            for sg in (1, -1): pocket(B, sg * 0.09 * s, F.y(waist - 0.17), 0.13 * s, 0.14 * s, B.issk)
    return skirted(F, name, parts, sk, cl, p, seed, 0.5, 512, 0.003, 'none', 0.6, ())


def gloves(F, name, length=1.85, fingerless=False, ease=0.003):
    """Gloves from the full-resolution hands."""
    import topo
    bt = topo.body_topo(); V = F.V[bt.vid]; T = bt.wtris(1); W = F.Wh[bt.vid]
    C = F.coords(V, F.W[bt.vid])
    f = np.where(C['arm'] > 0.5, (C['ta'] - length) * 0.27, -1.0)
    if fingerless:
        fing = wsum(F.W[bt.vid], [f'{a}{i}{s}' for a in ('index', 'middle', 'ring', 'pinky', 'thumb') for i in (2, 3) for s in 'LR'])
        f = np.minimum(f, (0.5 - fing) * 0.03)
    uv = np.zeros((len(V), 2)); uv[bt.src] = bt.uv
    g = cut(G(V.copy(), T.copy(), uv[T], 0, W.copy()), f)
    g.V = g.V + g.N * ease
    g = g.decimate(2400)
    return g, None


def over_body(F, pts, off=0.0, dirn=(0, 0, -1.0)):
    return on_surface(F.mS, np.asarray(pts, float), off, dirn)


def disc(p, n, r, h, slot=0, seg=12):
    """Short cylinder standing on a surface."""
    n = norm(n); return tube([p - n * h * 0.3, p + n * h], r, seg, slot=slot)


def jack(p, n, r=0.014, slot=0, islot=1):
    n = norm(n); R = frame(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0])
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False); ring = np.cos(a)[:, None] * R[:, 1] + np.sin(a)[:, None] * R[:, 2]
    prof = [(1.25, -0.2), (1.15, 0.25), (0.95, 0.4), (0.7, 0.4), (0.6, 0.1)]
    P = np.array([p + ring * r * k + n * r * h for k, h in prof])
    g = orient(grid(P, True, slot=slot), p - n * r)
    return g + disc(p, n, r * 0.65, r * 0.15, islot, 10)


# ------------------------------------------------------------------ headwear (template head space)
HC = np.array([0.0, 0.30, 0.028])


def head_r(th, y):
    """Radius of the skull around HC at azimuth th and height y."""
    from groom import dome, to_sph, grid_lookup, C0
    R = dome(); d = np.stack([np.sin(th), 0 * th, np.cos(th)], -1)
    r = np.full(np.shape(th), 0.09)
    for _ in range(8):
        P = np.stack([HC[0] + d[..., 0] * r, y + 0 * th, HC[2] + d[..., 2] * r], -1)
        a, b, rr = to_sph(P); q = C0 + (P - C0) / rr[..., None] * grid_lookup(R, a, b)[..., None]
        r = np.hypot(q[..., 0] - HC[0], q[..., 2] - HC[2])
    return r


def dome_shell(rim, gap=0.008, lift=0.0, rows=12, cols=40, slot=0, square=0.0, flare=0.0, thick=0.004, extra=None, top_=0.407):
    """Cap over the skull. rim(th) -> height of the lower edge."""
    th = np.linspace(0, 2 * np.pi, cols, endpoint=False); v = np.linspace(0, 1, rows)
    T, Vv = np.meshgrid(th, v); y0 = rim(T)
    from groom import dome, to_sph, grid_lookup, from_sph, C0
    R = dome(); r0 = head_r(th, rim(th))
    base = np.stack([HC[0] + np.sin(th) * r0, rim(th), HC[2] + np.cos(th) * r0], 1)
    d0 = norm(base - C0); up = np.array([0, 1, 0.])
    P = np.zeros((rows, cols, 3))
    for i, t in enumerate(v):
        a = t * 0.985
        d = norm(d0 * np.cos(a * np.pi / 2) + up * np.sin(a * np.pi / 2))
        aa, bb, _ = to_sph(C0 + d * 0.1); r = grid_lookup(R, aa, bb) + gap + lift * t + flare * (1 - t) ** 2
        if extra is not None: r = r + extra(th, t)
        q = C0 + d * r[:, None]
        if square:  # flatten toward a cylinder
            cyl = base + norm(base - [HC[0], 0, HC[2]] - [0, 1, 0] * base) * gap; cyl = cyl.copy(); cyl[:, 1] = lerp(base[:, 1], top_ + gap + lift, min(1, t * 1.3))
            k = ss(0.7, 1.0, t); cyl[:, [0, 2]] = lerp(cyl[:, [0, 2]], HC[[0, 2]], k)
            q = lerp(q, cyl, square)
        P[i] = q
    g = orient(grid(P, True, slot=slot), C0)
    # close the crown
    ci = len(g.V); ring = np.arange(cols) + (rows - 1) * cols
    g.V = np.concatenate([g.V, P[-1].mean(0)[None]]); g.va = {k: np.concatenate([a, a[-1:]]) for k, a in g.va.items()}
    cap = np.stack([np.full(cols, ci), ring, np.roll(ring, -1)], 1)
    if fnormals(g.V, cap)[:, 1].mean() < 0: cap = cap[:, ::-1]
    g.T = np.concatenate([g.T, cap]); g.UV = np.concatenate([g.UV, np.zeros((cols, 3, 2)) + g.UV[-1, 0]]); g.slot = np.concatenate([g.slot, np.full(cols, slot)])
    g.rim = P[0]
    o = solidify(g, thick) if thick else g
    o.rim = P[0]
    return o


def brim(rim, width, droop=0.0, slot=0, thick=0.004, arc=None, rows=4):
    """Visor or brim around a rim polyline. width(th) -> metres."""
    d = rim - [HC[0], 0, HC[2]]; d[:, 1] = 0; th = np.arctan2(d[:, 0], d[:, 2]); d = norm(d)
    closed = arc is None
    if not closed:
        k = np.abs(th) < arc; o = np.argsort(th[k]); rim, d, th = rim[k][o], d[k][o], th[k][o]
    w = width(th); P = []
    for t in np.linspace(0, 1, rows):
        P.append(rim + d * (w * t)[:, None] - np.array([0, 1, 0.]) * (droop * t * w / max(w.max(), 1e-3))[:, None])
    g = grid(np.array(P), closed, slot=slot)
    if fnormals(g.V, g.T)[:, 1].mean() < 0: g.flip()
    return solidify(g, thick)


def rimline(front=0.345, side=0.325, back=0.30):
    return lambda th: np.interp(np.abs((th + np.pi) % (2 * np.pi) - np.pi), [0, 1.5, np.pi], [front, side, back])


def head_finish(name, parts, paint=None, n=256):
    """Pack UVs and optionally bake a simple map for headwear."""
    g = merge([p for p in parts if p is not None])
    if np.ptp(g.UV) == 0: g.UV = g.V[g.T][..., [0, 1]]
    pack_uv(g, 0.01)
    if paint is None: return g, None
    src, uv, TT = split_uv(g.T, g.UV); m = UVMap(uv, TT, n)
    P = m.get(g.V, g.T); h, sh, mask = paint(P, g.slot[m.tid])
    H = ndimage.gaussian_filter(m.img(h), 0.7); nrm = height_to_normal(H / (uv_metres(g) / n), 1.0)
    return g, save_map(name, np.concatenate([nrm[..., :2], m.img(sh, 1.0)[..., None]], -1), m.img(mask))


def on_head(pts, off=0.0):
    from hair import scalp
    S = scalp().S; ti, bw, _ = S.closest(np.asarray(pts, float)); n = norm(S.interp(S.N, ti, bw))
    return S.point(ti, bw) + n * off, n


# ------------------------------------------------------------------ layered outfits
def over_skirt(sk, a0, a1, v1, off, slot=1, rows=10, cols=24, v0=0.0, a1b=None, join=None, lift=None):
    """A panel lying `off` outside the closed skirt `sk`, between angles a0..a1 (0 = front) and down to v1.
    It rides on the same cloth, so the layers never cross. a1b: (a0, a1) at the hem. join: upper garment to start from."""
    U, Vv = np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows))
    b0, b1 = a1b or (a0, a1)
    th = lerp(lerp(a0, b0, Vv), lerp(a1, b1, Vv), U); v = lerp(v0, v1, Vv); u = (th / (2 * np.pi)) % 1.0
    P = sk.point(u, v); D = np.stack([np.sin(th), 0 * th, np.cos(th)], -1)
    o = off(th, Vv) if callable(off) else off + 0 * th
    P = P + D * o[..., None]
    if join is not None:
        Q = join; qt = np.arctan2(Q[:, 0], Q[:, 2]); qr = np.hypot(Q[:, 0], Q[:, 2]); i = np.argsort(qt)
        jr = ndimage.gaussian_filter1d(np.interp(th[0], qt[i], qr[i], period=2 * np.pi), 1.0, mode='nearest')
        r = np.hypot(P[..., 0], P[..., 2]); k = ss(0.0, 0.6, Vv)
        r2 = np.where(Vv > 0, np.maximum(lerp(jr[None], r, k), r - 0.012 * (1 - k)), jr[None])
        P[..., 0] = D[..., 0] * r2; P[..., 2] = D[..., 2] * r2
    if lift is not None: P[..., 1] += lift(U, Vv)
    g = orient(grid(P, False, slot=slot), np.stack([0 * P[..., 0].ravel(), P[..., 1].ravel(), 0 * P[..., 0].ravel()], 1))
    g.va['cu'] = u.ravel(); g.va['cv'] = v.ravel(); g.va['cw'] = ss(0.0, 0.15, v.ravel())
    g.W = sk.W[cKDTree(sk.V).query(g.V)[1]]
    g.meta['nohem'] = False; g.meta['fold'] = 0.0
    return g


def level_hem(g, F, y):
    be = np.unique(boundary_edges(g.T)); be = be[(np.abs(g.V[be, 1] - F.y(y)) < 0.03) & (np.abs(g.V[be, 0]) < 0.32 * F.s)]
    g.V[be, 1] = F.y(y); return g
