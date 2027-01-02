"""Everyday clothes of early-nineties Los Angeles: tees, bowling shirts, hoodies, vests, shorts, robes and sandals."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree, ConvexHull
from outfits import *


def halfw(F, y=1.1):
    """Half width of this body's torso at reference height y."""
    return float(np.abs(F.ring(F.y(y))[2][:, 0]).max())


def front_z(F, y=1.2): return float(F.ring(F.y(y))[2][:, 2].max())
def back_z(F, y=1.2): return float(F.ring(F.y(y))[2][:, 2].min())


def gapf(F, w0, w1=None, y0=1.45, y1=0.9):
    """Field opening the front of a garment: half width w0 at y0 widening to w1 at y1 (metres on this body)."""
    w1 = w0 if w1 is None else w1
    return lambda C: np.where((C['z'] > zc(F)) & (C['arm'] < 0.5), C['ax'] - lerp(w0, w1, ss(F.y(y0), F.y(y1), C['y'])), 1.0)


def edge_of(F, g, sg, ys):
    """x of the front opening of g on side sg at each height."""
    be = np.unique(boundary_edges(g.T)); P = g.V[be]; C = coords(g, F)
    k = (P[:, 2] > zc(F)) & (P[:, 0] * sg > 0) & (C['arm'][be] < 0.4); P = P[k]
    out = []
    for y in ys:
        q = P[np.abs(P[:, 1] - y) < 0.03]
        out.append(np.abs(q[:, 0]).min() if len(q) else np.nan)
    out = np.array(out); ok = ~np.isnan(out)
    if not ok.any(): return np.full(len(ys), 0.05)
    return ndimage.gaussian_filter1d(np.interp(np.arange(len(ys)), np.where(ok)[0], out[ok]), 1.0, mode='nearest')


def front_band(F, g, width, slot=1, off=0.004, thick=0.004, y0=None, y1=None, lift=0.0, n=18):
    """A strip running down each edge of an open front. width may be fn(v)."""
    S = surf(g); out = []
    y0 = F.nk['c'][1] - 0.03 * F.s if y0 is None else y0
    y1 = g.V[np.abs(g.V[:, 0]) < 0.25][:, 1].min() + 0.004 if y1 is None else y1
    ys = np.linspace(y0, y1, n)
    for sg in (1, -1):
        ex = edge_of(F, g, sg, ys)
        def ol(U, V, sg=sg, ex=ex):
            w = width(V) if callable(width) else width
            return sg * (np.interp(V, np.linspace(0, 1, n), ex) + 0.002 + U * w), lerp(y0, y1, V)
        out.append(patch(S, ol, 4, n, off, thick, src=g, slot=slot, lift=(lambda U, V: lift * np.sin(np.pi * U)) if lift else None))
    return out


def pouch(F, g, x, y, w, h, depth=0.015, slot=0, flap=0.35, fslot=None, dirn=(0, 0, -1.0), S=None):
    """A bellows pocket with a flap, standing off garment g. x, y in body metres."""
    S = S or surf(g)
    ol = lambda U, V: (x + (U - 0.5) * w, y + (0.5 - V) * h)
    bul = lambda U, V: depth * (np.sin(np.pi * np.clip(U, 0, 1)) ** 0.5) * (np.sin(np.pi * np.clip(V * 0.8 + 0.2, 0, 1)) ** 0.5)
    parts = [patch(S, ol, 6, 6, 0.003, 0.004, dirn, slot, src=g, lift=bul)]
    if flap:
        ol2 = lambda U, V: (x + (U - 0.5) * w * 1.06, y + h / 2 + 0.004 - V * h * flap * (1 - 0.15 * np.abs(2 * U - 1) ** 4))
        parts.append(patch(S, ol2, 6, 3, 0.008, 0.004, dirn, slot if fslot is None else fslot, src=g, lift=lambda U, V: depth * 0.9 * np.sin(np.pi * np.clip(U, 0, 1)) ** 0.5 * (0.4 + 0.6 * V)))
    return merge(parts)


# ------------------------------------------------------------------ tops
def tee(F, n, hem=0.90, sleeve=0.62, ease=0.012, v=0.0, seed=1, tris=3000, paint=None, n_=512, tucked=False, trim=0, folds=0.8, loose=0.6, front=0.02, extra=(), **kw):
    ez = ease_fn(ease, ease + 0.006, extra=lambda C: 0.008 * ss(0.2, sleeve, C['ta']) * ss(0.3, 0.7, C['arm']) if sleeve > 0.2 else 0)
    g = top(F, 0.97 if tucked else hem, sleeve, ez, 1.0, loose, folds, seed, tris, fall=0.12, front=front, v=v, vw=0.07 if v else None, **kw)
    if tucked: tuck(g, F, 1.02, 0.006)
    parts = [g]
    if trim: parts.append(edge_trim(F, g, 0.018 * F.s, trim, 0.002, lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(1.25)), 0.002))
    parts += [e(g, F) for e in extra]
    def p(B):
        C = B.C; w = max(0.0012, B.texel)
        B.seam(np.where(armm(B), (C['ta'] - (sleeve - 0.07)) * 0.28, 1), w, 0.0008, 0.0)
        if not tucked: B.seam(np.where(torm(B), C['y'] - F.y(hem) - 0.02, 1), w, 0.0008, 0.0)
        if paint: paint(B)
    return finish(F, n, parts, p, seed, 1.0, n_, 0.004, 'top')


def p_raglan(F, slot_mask=True):
    """Contrasting raglan sleeves in the second colour."""
    def p(B):
        C = B.C; x, y, z = B.P.T
        # line from the neck to the armpit
        y0, y1 = F.nk['c'][1], F.y(1.33); x0, x1 = 0.06 * F.s, F.J['upperArmL'][0] - 0.01
        d = (C['ax'] - lerp(x0, x1, np.clip((y0 - y) / (y0 - y1), 0, 1)))
        d = np.where(C['arm'] > 0.6, 1.0, np.where(y < y1, -1.0, d))
        B.mask = np.maximum(B.mask, ss(-0.002, 0.002, d) * B.main)
        B.seam(np.where(B.main & (np.abs(d) < 0.5), d, 1), max(0.0012, B.texel), 0.001, 0.0)
    return p


def camp_collar(F, g, slot=0, size=1.0, gap=0.55):
    return collar(F, g, 0.022, 0.010, 0.006, 0.055 * size, gap, point=0.5, spread=0.85, slot=slot, taper=0.5, hug=0.6)


def shirt(F, n, hem=0.90, sleeve=0.65, ease=0.014, seed=2, tucked=False, v=0.09, camp=True, pockets=2, flap=0.03, paint=None, cslot=0, tris=3500, n_=512,
          folds=0.8, loose=0.6, extra=(), western=False, btn=True, field=None, **kw):
    """Button shirt. slots: 0 cloth, 1 buttons, 2 collar (when cslot=2)."""
    s = F.s
    ez = ease_fn(ease, ease + 0.004, extra=(lambda C: 0.012 * ss(0.2, sleeve, C['ta']) * ss(0.3, 0.7, C['arm'])) if sleeve < 1.2 else None)
    g = top(F, 0.97 if tucked else hem, sleeve, ez, 1.0, loose, folds, seed, tris, fall=0.1, front=0.005, v=v, vw=0.075 if v else None, field=field, **kw)
    if tucked: tuck(g, F, 1.03, 0.006)
    parts = [g, camp_collar(F, g, cslot) if camp else collar(F, g, 0.03, 0.010, 0.004, 0.045, 0.12 if not v else 0.5, point=0.6, spread=0.55, slot=cslot)]
    ytop = F.nk['c'][1] - 0.05 - v * s; ybot = F.y(1.07) if tucked else F.y(hem) + 0.06
    if btn: parts.append(buttons(g, [(0, y) for y in np.arange(ytop, ybot, -0.095 * s)], 0.0055 * s, 1))
    parts += [e(g, F) for e in extra]
    hw = halfw(F, 1.3)
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel); fr = frontm(B, F)
        placket(B, F, 0.014, y < ytop + 0.03)
        for sg in ((1, -1) if pockets == 2 else (1,) if pockets else ()):
            pocket(B, sg * hw * 0.52, F.y(1.29), 0.11 * s, 0.12 * s, fr, flap * s)
        B.seam(np.where(backm(B, F), y - F.y(1.40), 1), w, 0.0012, 0.006, along=x)
        if western:
            yk = F.y(1.37) - 0.04 * s * np.exp(-((C['ax'] - hw * 0.5) / 0.03) ** 2) - np.where(fr, 0, 0.05 * s * np.exp(-(x / 0.06) ** 2))
            B.seam(np.where(torm(B), y - yk, 1), w, 0.0015, 0.006, along=x)
        if sleeve > 1.2:
            a = armm(B); B.seam(np.where(a, (C['ta'] - (sleeve - 0.2)) * 0.28, 1), w, 0.0012, 0.006)
        if paint: paint(B)
    return finish(F, n, parts, p, seed, 1.0, n_, 0.004, 'top')


def p_bowl(F, x0=0.07, x1=0.13, yoke=1.39, sleeves=False, back=True):
    """Bowling-shirt colour blocking in the second colour: vertical panels and a back yoke."""
    def p(B):
        C = B.C; x, y, z = B.P.T; s = F.s; fr = frontm(B, F)
        w = max(0.0012, B.texel); e1 = B.texel
        k = fr * ss(-e1, e1, C['ax'] - x0 * s) * ss(-e1, e1, x1 * s - C['ax'])
        # the yoke ends cleanly at the shoulder seam and the armholes
        sh = F.J['upperArmL']; bk = B.main & (z < sh[2] + 0.03 * s) & (C['ta'] < 0.3)
        yd = y - (F.y(yoke) - 0.05 * s * np.exp(-(x / 0.08) ** 2)); xd = sh[0] - 0.005 - C['ax']
        if back: k = np.maximum(k, bk * ss(-e1, e1, np.minimum(yd, xd)))
        if sleeves: k = np.maximum(k, (B.main & (C['arm'] > 0.5)) * 1.0)
        B.mask = np.maximum(B.mask, k)
        for e in (x0, x1): B.seam(np.where(fr, C['ax'] - e * s, 1), w, 0.001, 0.0)
        if back: B.seam(np.where(bk & (xd > 0), yd, 1), w, 0.001, 0.0)
    return p


def polo(F, n, hem=0.92, ease=0.012, seed=3, tucked=False, tris=3000, paint=None, cslot=0, **kw):
    s = F.s; v = 0.08
    g = top(F, 0.97 if tucked else hem, 0.62, ease_fn(ease, ease + 0.004), 1.0, 0.6, 0.7, seed, tris, fall=0.12, front=0.005, v=v, vw=0.05, **kw)
    if tucked: tuck(g, F, 1.03, 0.006)
    parts = [g, collar(F, g, 0.028, 0.010, 0.004, 0.045, 0.45, point=0.5, spread=0.6, slot=cslot)]
    y0 = F.nk['c'][1] - v * s - 0.03
    parts.append(buttons(g, [(0, y0 - 0.01), (0, y0 - 0.06)], 0.005, 1))
    def p(B):
        placket(B, F, 0.015, B.P[:, 1] > y0 - 0.09)
        B.seam(np.where(frontm(B, F) & (B.C['ax'] < 0.015), B.P[:, 1] - (y0 - 0.09), 1), 0.0015, 0.001, 0.0)
        ribbing(B, armm(B) & (B.C['ta'] > 0.55), B.C['aa'] * 0.05)
        if paint: paint(B)
    return finish(F, n, parts, p, seed, 1.0, 512, 0.004, 'top')


def tank(F, n, hem=0.92, ease=0.008, seed=4, tris=3000, front=0.09, inset=0.03, paint=None):
    return basic_top(F, n, hem, -inset, ease, 0.9, 0.5, 0.6, seed, tris, paint, front=front, width=0.01, back=0.04)


# ------------------------------------------------------------------ layers
def hood(F, g, slot=0, size=1.0, gap=0.7, puff=1.0):
    """A hood lying down on the shoulders and upper back."""
    s = F.s * size; nk = F.nk['c']; S = surf(g)
    base, T = neck_base(F, g, 36, gap)
    bk = np.clip(-np.cos(T), 0, 1)  # 1 at the back
    D = base - nk; D[:, 1] = 0; D = norm(D)
    rows = []
    for t in np.linspace(0, 1, 12):
        L = (0.03 + 0.17 * bk ** 0.8) * s
        out = (0.02 + 0.05 * bk) * s * puff * np.sin(np.pi * min(t * 1.1, 1)) + 0.012 * s
        up = 0.035 * s * puff * np.sin(np.pi * min(t * 2.2, 1)) * (0.5 + 0.5 * bk)
        q = base + D * (out + L * 0.35 * t * (0.5 + 0.5 * puff))[:, None]
        q[:, 1] += up - L * ss(0.25, 1.0, t) * (0.4 + 0.6 * bk)
        q[:, 0] *= 1 - 0.35 * bk * t
        rows.append(q)
    P = np.array(rows)
    flat = P.reshape(-1, 3); flat = S.push_out(flat, 0.012); flat = F.mS.push_out(flat, 0.03 * (0.5 + 0.5 * puff))
    P = ndimage.gaussian_filter(flat.reshape(P.shape), (0.8, 1.0, 0), mode='nearest')
    h = grid(P, slot=slot); h = orient(h, np.array([0, nk[1] - 0.1, nk[2]]))
    h = solidify(h, 0.006)
    h.W = g.W[cKDTree(g.V).query(h.V)[1]]
    nw = h.W[:, BI['neck']] + h.W[:, BI['head']]; h.W[:, BI['neck']] = 0; h.W[:, BI['head']] = 0; h.W[:, BI['upperChest']] += nw
    h.meta['fold'] = 0.8
    return h


def shoulder_fit(F, k=0.5):
    """Less ease over the shoulders, where cloth rests on the body."""
    return lambda C: -k * ss(F.y(1.30), F.y(1.46), C['y'])


def hoodie(F, n, hem=0.86, ease=0.022, w0=0.05, w1=0.08, seed=5, tris=4000, n_=512, puff=1.0):
    """Open zip hoodie. slots: 0 fleece, 1 ribbing, 2 zip and cords."""
    s = F.s; fit = shoulder_fit(F, ease * 0.45)
    ez = ease_fn(ease, ease * 0.6, extra=lambda C: fit(C) + 0.006 * ss(0.8, 1.7, C['ta']) * ss(0.3, 0.7, C['arm']) - 0.008 * ss(1.72, 1.85, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = top(F, hem, 1.95, ez, 1.0, 0.8, 0.9, seed, tris, field=gapf(F, w0 * s, w1 * s, 1.45, hem), fall=0.08, front=0.0)
    parts = [g, hood(F, g, puff=puff)] + front_band(F, g, 0.008, 2, 0.003, 0.003)
    S = surf(g)
    for sg in (1, -1):
        ys = np.linspace(F.nk['c'][1] - 0.06, F.nk['c'][1] - 0.24 * s, 8); ex = edge_of(F, g, sg, ys) + 0.025
        P, _ = on_surface(S, np.stack([sg * ex, ys], 1), 0.012)
        parts.append(bind(tube(P, 0.003, 5, slot=2), g))
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel); fr = frontm(B, F)
        e = lerp(w0, w1, ss(F.y(1.45), F.y(hem), y)) * s
        v = (y - F.y(hem + 0.06)) / (0.17 * s)
        d = np.maximum(C['ax'] - e - (0.13 - 0.06 * np.clip(v, 0, 1)) * s, np.abs(v - 0.5) * 0.17 * s - 0.085 * s)
        B.seam(np.where(fr, d, 1), w, 0.0015, 0.006); B.h += fr * 0.002 * ss(0.003, -0.005, d)
        p_hem(F, hem, 0.05)(B)
        cuff = armm(B) & (C['ta'] > 1.75)
        ribbing(B, cuff, C['aa'] * 0.04, 0.05); B.seam(np.where(armm(B), (C['ta'] - 1.75) * 0.27, 1), w, 0.0015, 0.006)
    return finish(F, n, parts, p, seed, 1.1, n_, 0.006, 'top')


def vest(F, n, hem=0.90, ease=0.028, w0=0.06, w1=0.09, seed=6, many=True, tris=3000, n_=512, col=False, paint=None, fringe=False):
    """Open utility vest with bellows pockets. slots: 0 canvas, 1 flaps, 2 snaps."""
    s = F.s
    g = top(F, hem, -0.005, ease, 1.0, 0.8, 0.5, seed, tris, field=gapf(F, w0 * s, w1 * s, 1.45, hem), fall=0.08, front=0.0, width=0.005)
    S = surf(g); parts = [g]; hw = halfw(F, 1.15)
    if col: parts.append(collar(F, g, 0.03, 0.02, 0.01, 0.0, 0.8, thick=0.006, hug=0.4, taper=0.6))
    parts += front_band(F, g, 0.025 * s, 0, 0.003, 0.004)
    snaps = []
    if many:
        for sg in (1, -1):
            for fx, y, w, h, d in ((0.62, 1.02, 0.13, 0.15, 0.022), (0.60, 1.30, 0.10, 0.10, 0.014), (0.66, 1.17, 0.11, 0.08, 0.012)):
                x = sg * max(hw * fx, w1 * s + w * s * 0.5 + 0.03)
                x = sg * min(abs(x), hw - w * s * 0.35)
                parts.append(pouch(F, g, x, F.y(y), w * s, h * s, d, 0, 0.35, 1, S=S))
                snaps.append((x, F.y(y) + h * s * 0.25))
        parts.append(pouch(F, g, 0, F.y(1.05), 0.26 * s, 0.16 * s, 0.015, 0, 0.3, 1, (0, 0, 1.0), S))
        parts.append(buttons(merge(parts[3 + (1 if col else 0):]), snaps, 0.006, 2))
    if fringe: parts += fringe_row(F, g, 1.33, 0.07, 1)
    def p(B):
        p_yoke(F, 1.40)(B)
        if paint: paint(B)
    return finish(F, n, parts, p, seed, 0.8, n_, 0.007, 'top')


def fringe_row(F, g, y, L=0.07, slot=0, back=True, step=0.012):
    """Leather fringe hanging from a yoke line across chest and back."""
    S = surf(g); out = []; rng = np.random.default_rng(3); hw = halfw(F, y)
    for d in ((0, 0, -1.0), (0, 0, 1.0)) if back else ((0, 0, -1.0),):
        xs = np.arange(-hw * 0.85, hw * 0.85, step)
        ys = F.y(y) - 0.04 * np.exp(-((np.abs(xs) - hw * 0.5) / 0.05) ** 2)
        P, N = on_surface(S, np.stack([xs, ys], 1), 0.006, d)
        ok = (P[:, 2] - zc(F)) * d[2] < -0.03
        for p, nn in zip(P[ok], N[ok]):
            l = L * rng.uniform(0.85, 1.1); t = np.linspace(0, 1, 4)[:, None]
            c = p + t * [rng.normal(0, 0.004), -l, 0] + nn * 0.012 * t
            q = np.stack([c - [0.004, 0, 0], c + [0.004, 0, 0]], 1)
            f = grid(q, slot=slot)
            if (fnormals(f.V, f.T) @ np.array(d)).mean() > 0: f.flip()
            out.append(f)
    return [bind(merge(out), g)] if out else []


def sleeve_fringe(F, g, L=0.08, slot=0):
    out = []; rng = np.random.default_rng(4); S = surf(g)
    for sd, sg in (('L', 1), ('R', -1)):
        a, b, c = F.J['upperArm' + sd], F.J['foreArm' + sd], F.J['hand' + sd]
        for t in np.linspace(0.25, 1.8, 30):
            p = lerp(a, b, t) if t < 1 else lerp(b, c, t - 1); ax = norm(b - a if t < 1 else c - b)
            dn = norm(np.array([-sg, -1, -0.3]) - ax * (np.array([-sg, -1, -0.3]) @ ax))
            C = p + dn * 0.06
            ti, bw, _ = S.closest(C[None]); q = S.point(ti, bw)[0]
            u = np.linspace(0, 1, 4)[:, None]; l = L * rng.uniform(0.8, 1.1)
            cc = q + dn * l * u + ax * 0.02 * u
            out.append(grid(np.stack([cc - ax * 0.004, cc + ax * 0.004], 1), slot=slot))
    return bind(merge(out), g)


def shawl_collar(F, g, w=0.07, length=0.4, slot=1, thick=0.012, y1=None, open_=True):
    """A rolled shawl collar running from the back of the neck down both fronts."""
    s = F.s; nk = F.nk['c'][1]
    y1 = nk - length * s if y1 is None else y1
    wid = lambda V: w * s * np.interp(V, [0, 0.2, 0.6, 1.0], [0.8, 1.0, 0.7, 0.35])
    parts = front_band(F, g, wid, slot, thick * 0.8, thick * 0.8, nk - 0.02, y1, lift=thick * 0.8, n=20)
    parts.append(collar(F, g, 0.03, 0.02, 0.012, 0.05, 0.75, thick=thick * 0.7, slot=slot, hug=0.4, spread=0.8))
    return parts


def robe(F, n, bot=0.42, ease=0.03, w0=0.05, w1=0.07, seed=7, sleeve=1.7, n_=512, tris=4500, closed=False, paint=None, sash=True, flare=0.05, v=0.2):
    """Bathrobe or dressing gown with a shawl collar. slots: 0 cloth, 1 collar and sash."""
    s = F.s; waist = 1.04
    ez = ease_fn(ease, ease * 0.8, extra=lambda C: 0.02 * ss(0.6, sleeve, C['ta']) * ss(0.3, 0.7, C['arm']))
    if closed:
        up = top(F, waist, sleeve, ez, 1.0, 0.8, 0.7, seed, tris, fall=0.08, front=0.0, v=v, vw=0.075)
    else:
        up = top(F, waist, sleeve, ez, 1.0, 0.8, 0.7, seed, tris, field=gapf(F, w0 * s, w1 * s, 1.45, waist), fall=0.08, front=0.0)
    level_hem(up, F, waist)
    parts = [up]
    if closed:
        S = surf(up); nk = F.nk['c'][1]; yb = nk - v * s - 0.03 * s
        for sg, off in ((1, 0.012), (-1, 0.009)):
            yend = F.y(waist + 0.01) if sg > 0 else yb - 0.02
            def ol(U, V, sg=sg, yend=yend):
                y = lerp(nk - 0.015, yend, V); t = (nk - 0.015 - y) / (nk - 0.015 - yb)
                return sg * 0.075 * s * (1 - t) + sg * U * 0.06 * s * (1 - 0.5 * V), y
            parts.append(patch(S, ol, 5, 20, off, 0.008, src=up, slot=1, lift=lambda U, V: 0.008 * np.sin(np.pi * U)))
        parts.append(collar(F, up, 0.03, 0.015, 0.01, 0.05, 0.8, thick=0.008, slot=1, hug=0.5, spread=0.8))
        sk, cl = hang_skirt(F, waist, bot, up, True, ease, flare, folds=9, famp=0.012, seed=seed)
        parts.append(band(F, waist, 0.08 * s, ease * 0.6, 0, 32))
        if sash:
            parts.append(over_skirt(sk, -np.pi, np.pi, 0.07, 0.01, 1, 4, 48))
            P, _ = on_surface(surf(sk), [[0.03, F.y(waist) - 0.03]], 0.02)
            parts.append(attach(ellipsoid(P[0], np.array([0.03, 0.028, 0.018]), 10, 6, slot=1), sk))
            for a, ln in ((0.08, 0.5), (0.24, 0.4)):
                parts.append(over_skirt(sk, a, a + 0.2, ln, lambda th, vv: 0.02 + 0.006 * vv, 1, 10, 4, v0=0.04, a1b=(a + 0.05, a + 0.25)))
    else:
        parts += shawl_collar(F, up, 0.065, 0, 1, 0.012, F.y(waist) + 0.005)
        tp = torso_pts(up, F); tp = tp[np.abs(tp[:, 1] - F.y(waist)) < 0.03]
        gt = float(np.abs(np.arctan2(tp[:, 0], tp[:, 2])).min())
        sk, cl = hang_skirt(F, waist, bot, up, True, ease, flare, gap=gt + 0.2, gap_top=gt, folds=9, famp=0.012, seed=seed, opens=1)
        if sash:
            for sg in (1, -1):
                a = sg * 1.2; P, N = on_surface(surf(sk), [[0, F.y(waist) - 0.04, 0.03]], 0.01, (-sg, 0, 0.0))
                t = np.linspace(0, 1, 10)[:, None]
                c = P[0] + t * [sg * 0.03, -0.4 * s, 0.04]
                q = grid(np.stack([c - [0, 0, 0.022], c + [0, 0, 0.022]], 1), slot=1)
                parts.append(bind(solidify(q, 0.005), sk))
    parts += [limb_over(F, up, sd, 'arm', sleeve - 0.2, 0.05 * s, 0.004, 1) for sd in 'LR']
    def p(B):
        x, y, z = B.P.T
        for sg in (1, -1): pocket(B, sg * 0.14 * s, F.y(waist - 0.2), 0.14 * s, 0.16 * s, B.issk & (z > 0.02))
        if paint: paint(B)
    return skirted(F, n, parts, sk, cl, p, seed, 1.0, n_, 0.008, 'top', 1.0, ())


def onesie(F, n, sleeve=1.95, length=1.92, ease=0.012, seed=8, tris=7000, paint=None, col=True, v=0.0, belt_=True, n_=512, loose=0.4, extra=(), baggy=0.0, **neck):
    """Jumpsuit or coverall. slots: 0 cloth, 1 belt, 2 buckle."""
    def f(C): return both(neckline(F, C, **{'front': 0.005, 'v': v, 'vw': 0.07 if v else None, **neck}), sleeves(C, sleeve) if sleeve > 0 else sleeveless(F, C, -sleeve), np.where(C['leg'] > 0.3, (length - C['tl']) * 0.42, 1.0))
    g = shell(F, f, ease_fn(ease, ease * 0.8 + baggy * 0.5, ease + baggy), relax=12, drape=min(1.0, loose * 1.5), loose=loose, fall=0.3, legs=loose * 1.5, leg_fall=0.08)
    g.W = smooth(g.W, g.A, 4); add_folds(g, F, 0.6, seed, 0.5); g = g.decimate(tris)
    parts = [g]
    if col: parts.append(collar(F, g, 0.03, 0.012, 0.006, 0.045, 0.5 if v else 0.15, point=0.5, spread=0.6))
    if belt_: parts.append(belt(F, 1.05, 0.045 * F.s, 0.008, g, True, 1, 2))
    parts += [e(g, F) for e in extra]
    return finish(F, n, parts, paints(p_zip(F, 0.95), paint), seed, 0.9, n_, 0.004, 'auto')


# ------------------------------------------------------------------ legs
def shorts(F, n, length=0.85, waist=1.0, ease=0.016, seed=9, cargo=False, tris=3000, paint=None, belt_=False, n_=512, flare=0.012):
    """Loose shorts. slots: 0 cloth, 1 belt, 2 buckle."""
    ez = lambda C: ease * (0.5 + 0.5 * ss(F.y(waist), F.y(waist) - 0.1, C['y'])) + flare * ss(0.3, length, C['tl'])
    g = legs(F, waist, length, ez, 1.0, 0.03, 0.6, 0.8, seed, tris)
    parts = [g]
    if cargo:
        for sd, sg in (('L', 1), ('R', -1)):
            c = lerp(F.J['thigh' + sd], F.J['shin' + sd], 0.6)
            parts.append(pouch(F, g, c[2] + 0.01, c[1], 0.15 * F.s, 0.17 * F.s, 0.018, 0, 0.3, 0, (-sg, 0, 0.0)))
    if belt_: parts.append(belt(F, waist - 0.02, 0.038 * F.s, 0.006, g, True, 1, 2))
    return finish(F, n, parts, paints(p_pants(F, waist), paint), seed, 1.0, n_, 0.005, 'legs')


def slacks(F, n, waist=1.03, length=1.97, ease=0.014, seed=10, belt_=True, crease=True, cargo=False, tris=3500, paint=None, flare=0.0, hang_=0.9):
    """Trousers with a belt. slots: 0 cloth, 1 belt, 2 buckle."""
    ex = [lambda g, F: belt(F, waist - 0.02, 0.036 * F.s, 0.006, g, True, 1, 2)] if belt_ else []
    return pants(F, n, waist, length, ease, hang_, 0.05, 0.4, 0.7, seed, tris, paint, ex, cargo, crease, flare=flare)


# ------------------------------------------------------------------ feet
def foot_pts(F, sg):
    import topo
    bt = topo.body_topo(); P = F.V[bt.vid]
    return P[(P[:, 0] * sg > 0) & (P[:, 1] < 0.16 * F.s)]


def sandals(F, n, kind='jelly'):
    """Strappy sandals. slots: 0 straps, 1 sole."""
    import topo
    bt = topo.body_topo(); V = F.V[bt.vid]; T = bt.wtris(0)
    S = Surface(V, T[(V[T][:, :, 1] < 0.25).all(1)])
    out = []
    for sd, sg in (('L', 1), ('R', -1)):
        P = foot_pts(F, sg); lo = P[P[:, 1] < 0.04]
        Q = lo[:, [0, 2]]; h = Q[ConvexHull(Q).vertices]; c = h.mean(0)
        h = resample(np.c_[h, 0 * h[:, 0]], 28)[:, :2]
        h = ndimage.gaussian_filter1d(h, 1.5, axis=0, mode='wrap'); h = c + (h - c) * 1.0 + norm(h - c) * 0.008
        ring = lambda y, k=0.0: np.stack([h[:, 0] + (h[:, 0] - c[0]) * k, np.full(len(h), y), h[:, 1] + (h[:, 1] - c[1]) * k], 1)
        th = 0.016 if kind == 'jelly' else 0.012
        sole = orient(grid(np.array([ring(-0.004), ring(th * 0.5, 0.02), ring(th)]), True, slot=1), np.array([c[0], 0.005, c[1]]))
        for y, sgn in ((-0.004, -1), (th, 1)):
            cap = orient(grid(np.array([ring(y), ring(y, -0.5), ring(y, -0.98)]), True, slot=1), np.array([c[0], y - sgn, c[1]]))
            sole = sole + cap
        z0, z1 = h[:, 1].min(), h[:, 1].max(); L = z1 - z0
        def across(fz, w, skew=0.0):
            z = z0 + fz * L; q = h[np.abs(h[:, 1] - z) < 0.02]
            xa, xb = q[:, 0].min(), q[:, 0].max(); u = np.linspace(0, 1, 12)
            pts = np.stack([lerp(xa + 0.004, xb - 0.004, u), th + np.sin(np.pi * u) * 0.08, z + skew * (u - 0.5) * sg + 0 * u], 1)
            return strap(S, pts, w, 0.006, 0.004, 10, 0)
        st = []
        if kind == 'jelly':
            for fz in (0.52, 0.62, 0.72, 0.82): st.append(across(fz, 0.016))
            mid = [[c[0], 0.12, z0 + f * L] for f in (0.45, 0.6, 0.75, 0.9)]
            st.append(strap(S, mid, 0.016, 0.009, 0.004, 12, 0))
            a = F.J['foot' + sd]
            ang = np.linspace(1.3, 2 * np.pi - 1.3, 14)
            st.append(strap(S, np.stack([a[0] + np.sin(ang) * 0.05, 0.06 + 0 * ang, a[2] + 0.01 + np.cos(ang) * 0.07], 1), 0.018, 0.006, 0.004, 16, 0))
        else:
            st += [across(0.70, 0.03, 0.05), across(0.70, 0.03, -0.05)]
        g = merge([sole] + st)
        d, i = cKDTree(V).query(g.V, k=6); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True)
        g.W = (F.Wh[bt.vid[i]] * w[..., None]).sum(1)
        out.append(g)
    return merge(out), None


def bowl_shoes(F, n, src='shoes01'):
    """Two-tone bowling shoes: the saddle takes the second colour."""
    def p(B):
        x, y, z = B.P.T; t = F.J['toeL'][2]
        k = (B.slot == 0) & (z > t - 0.11 + (y - 0.03) * 0.6) & (z < t - 0.02 + (y - 0.03) * 0.3) & (y > 0.022)
        B.mask = np.maximum(B.mask, k * 1.0)
    return mh_item(F, n, src, tris=1800, n=256, slots={2: 1, 3: 1}, contrast=0.5, edit=ground, sub=False, gap=0.004, paint=p)
