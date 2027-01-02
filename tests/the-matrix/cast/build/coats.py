"""Assembling, baking and exporting garments; long coats and jackets with simulated skirts."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from garment import *
from tailor import *
from rig import *


def coords(g, F): return F.coords(g.V, canon_w(g.W))


def torso_pts(g, F):
    C = coords(g, F); return g.V[(C['arm'] < 0.3)]


# ------------------------------------------------------------------ generic assembly
def finish(F, name, pieces, paint=None, seed=1, folds=1.0, n=512, thick=0.004, seams='auto', keep_uv=False, base_maps=None, strength=1.0, fscale=1.2, cavity=0.5):
    """pieces: list of G (first is the main shell). Bakes one atlas and returns (G, map path).
    A piece with meta['nohem'] gets no hem; meta['fold'] scales its folds."""
    pieces = [p.copy() for p in pieces if p is not None]
    credits = []; srcs = {}
    for i, p in enumerate(pieces):
        if 'maps' in p.meta: srcs[i] = p.meta.pop('maps')
        p.va['pid'] = np.full(len(p.V), float(i))
        p.va['fk'] = np.full(len(p.V), p.meta.get('fold', 1.0 if i == 0 else 0.0))
        p.va['nh'] = np.full(len(p.V), 1.0 if (p.meta.get('nohem', i > 0)) else 0.0)
        if 'credit' in p.meta: credits.append(p.meta['credit'])
        credits += p.meta.get('credits', [])
        if np.ptp(p.UV) == 0: p.UV = p.V[p.T][..., [0, 1]] + p.V[p.T][..., [2, 2]] * 0.3
    g = merge(pieces); g.meta['credits'] = credits
    UV0 = g.UV.copy()
    if not keep_uv: pack_uv(g, 0.01)
    B = Bake(g, F, n)
    B.pid = np.round(B.get(g.va['pid'])).astype(int); B.main = B.pid == 0
    B.own = ~np.isin(B.pid, list(srcs))
    if srcs:
        uv0 = (UV0[B.m.tid] * B.m.b[..., None]).sum(1)
        bn = np.tile([0.5, 0.5, 1.0], (len(B.P), 1)); bm = np.zeros(len(B.P))
        for i, (sn, sm) in srcs.items():
            k = B.pid == i; bn[k] = sample(sn, uv0[k]); bm[k] = sample(sm, uv0[k])
        base_maps = (B.img(bn), B.img(bm))
    B.gu = B.get(g.va['gu']) if 'gu' in g.va else np.zeros(len(B.P)); B.gv = B.get(g.va['gv']) if 'gv' in g.va else np.zeros(len(B.P))
    fk = B.get(g.va['fk'])
    if folds and fk.max() > 0:
        B.h += fold_field(B.P, B.C, F, folds, seed + 3, fscale) * fk
    B.h += (fbm3(B.P, 40, 2, seed) - 0.5) * 0.0008
    if seams and seams != 'none':
        auto_seams(B, F, seams)
        if thick and 0 not in srcs:
            ed = edge_distance(B, pieces[0])
            B.seam(np.where(B.main, ed - 0.012, 1.0), 0.0012, 0.0007, 0.0)
            B.h += B.main * 0.0012 * ss(0.02, 0.012, ed)
    if paint: paint(B)
    nsh, mask = B.maps(strength, cavity)
    if base_maps is not None:
        bn, bm = base_maps
        nsh = np.concatenate([np.clip(0.5 + (nsh[..., :2] - 0.5) + (bn[..., :2] - 0.5), 0, 1), (nsh[..., 2] * bn[..., 2])[..., None]], -1)
        mask = np.maximum(mask, bm)
    mp = save_map(name, nsh, mask)
    if thick: g = hem(g, thick, 0.012, sel=g.va['nh'] < 0.5)
    for k in ('pid', 'fk', 'nh', 'gu', 'gv', 'ease'): g.va.pop(k, None)
    return g, mp


def edge_distance(B, g):
    be = boundary_edges(g.T)
    if not len(be): return np.ones(len(B.P))
    a, b = g.V[be[:, 0]], g.V[be[:, 1]]
    pts = np.concatenate([a + (b - a) * t for t in np.linspace(0, 1, 5)])
    return cKDTree(pts).query(B.P)[0]


def auto_seams(B, F, kind):
    C = B.C; x, y, z = B.P.T; m = B.main & B.own; s = F.s
    tor = m & (C['arm'] < 0.4) & (y > F.y(0.85)); arm = m & (C['arm'] > 0.6); leg = m & (C['leg'] > 0.5) & (C['tl'] > 0.15)
    zc = F.J['spine'][2]
    w = max(0.0012, B.texel * 0.8)
    if kind in ('auto', 'top', 'suit', 'tailored'):
        B.seam(np.where(tor, (np.abs(C['th']) - 1.62) * 0.15, 1.0), w, 0.001, 0.0)                     # side seams
        B.seam(np.where(m, (C['arm'] - 0.5) * 0.12, 1.0), w, 0.0012, 0.006 if kind != 'auto' else 0, along=y + z)  # armhole
        B.seam(np.where(arm, (np.abs(C['aa']) - 2.3) * 0.05, 1.0), w, 0.001, 0.0)
    if kind in ('tailored', 'suit'):
        B.seam(np.where(tor & (z < zc), x, 1.0), w, 0.0012, 0.0)
        B.seam(np.where(tor, C['ax'] - (0.095 + (y - F.y(1.15)) * 0.10) * s, 1.0), w, 0.001, 0.006, along=y)
    if kind in ('auto', 'legs', 'suit'):
        B.seam(np.where(leg, (np.abs(C['al']) - 1.57) * 0.07, 1.0), w, 0.001, 0.006 if kind == 'legs' else 0, along=y)
        B.seam(np.where(m & (y < F.y(1.05)) & (C['tl'] < 0.3) & (C['arm'] < 0.3), x, 1.0), w, 0.0012, 0.0)


# ------------------------------------------------------------------ MakeHuman garments
def ranked(g):
    """Component rank per triangle, 0 = largest."""
    c = g.comps(); u, cnt = np.unique(c, return_counts=True); o = u[np.argsort(-cnt, kind='stable')]
    rk = np.full(c.max() + 1, -1); rk[o] = np.arange(len(o)); return rk[c]


def pick(*ids): return lambda g: np.isin(ranked(g), ids)
def drop(*ids): return lambda g: ~np.isin(ranked(g), ids)


def with_maps(g, n=1024, **kw):
    """Attach a MakeHuman garment's own maps so finish() can resample them into a shared atlas."""
    g.UV = np.clip(g.UV, 0, 1); g.meta['maps'] = mh_maps(g, n, **kw); g.meta['fold'] = 0.0; g.meta['nohem'] = True
    return g


def mh_item(F, name, src, keep=None, slots=None, tris=6000, n=512, contrast=0.8, nstrength=1.0, mask_fn=None, gap=0.006, ease=0.0, edit=None, paint=None, folds=0.0, seed=0, sub=None, shade=True, flat=0.0):
    """slots: {component rank: slot} or fn(g)->per-tri slots."""
    def pre(g):
        if slots is None: return
        if callable(slots):
            g.slot = np.asarray(slots(g), int)
            if (g.slot < 0).any(): g = g.sub(g.slot >= 0); g.meta['cut'] = True
            return g
        rk = ranked(g)
        for k, v in slots.items(): g.slot[(rk == k) if k >= 0 else (rk >= -k)] = v
    g = from_mh(F, src, gap=gap, keep=keep, ease=ease, sub=sub, pre=pre)
    if edit: g = edit(g, F) or g
    g.UV = np.clip(g.UV, 0, 1)
    g = g.decimate(tris)
    nsh, mask = mh_maps(g, n, mask_fn, contrast if shade else 0.0, nstrength)
    if flat: nsh[..., 2] = lerp(nsh[..., 2], 1.0, flat)
    if paint or folds:
        return finish(F, name, [g], paint, seed, folds, n, 0, 'none', True, (nsh, mask))
    return g, save_map(name, nsh, mask)


# ------------------------------------------------------------------ coats
def coat(F, name, hem_y=0.14, waist=1.06, ease=0.02, sleeve=1.97, flare=0.14, gap=0.10, gap_top=0.01, open_front=0.0, v=0.0, vw=None,
         neck=None, col=None, lapel=0.0, lapel_len=0.30, peak=0.0, shoulder=0.008, seed=1, folds=1.0, famp=0.014, nfolds=9,
         cuff=0.0, slit=None, sim=(8, 16), rows=20, cols=64, btn=0, n=512, paint=None, chest_ease=0.0, fall=0.12, upper=None,
         trims=(), tris=6000, sleeve_flare=0.006, shape=None, hemline=None, seams='tailored', front_seam=True, **clothp):
    """Long coat as one garment with a simulated skirt. Returns (G, map, cloth)."""
    s = F.s; neck = dict(neck or {})
    def ow(y): return open_front * s * (0.7 + 0.3 * ss(F.y(1.45), F.y(waist), y))
    def field(C):
        f = top_field(F, hem=waist, sleeve=sleeve, v=v, vw=vw, **neck)(C)
        if open_front > 0: f = np.minimum(f, np.where((C['z'] > F.J['spine'][2]) & (C['arm'] < 0.5), C['ax'] - ow(C['y']), 1.0))
        return f
    def ez(C):
        arm = ss(0.3, 0.7, C['arm'])
        e = ease * (1 - arm) + (ease * 0.7 + 0.005) * arm
        e = e + shoulder * np.exp(-((C['ta'] - 0.0) / 0.3) ** 2) * ss(F.y(1.40), F.y(1.47), C['y'])
        e = e + chest_ease * (1 - arm) * ss(F.y(1.1), F.y(1.3), C['y'])
        return e + sleeve_flare * ss(1.2, 2.0, C['ta']) * arm
    if upper is None:
        up = shell(F, field, ez, relax=18, drape=1.0, loose=0.7, fall=fall)
        up.W = smooth(up.W, up.A, 6)
        add_folds(up, F, 0.7 * folds, seed, 0.5)
        # keep the hem level
        be = np.unique(boundary_edges(up.T)); be = be[(np.abs(up.V[be, 1] - F.y(waist)) < 0.03) & (np.abs(up.V[be, 0]) < 0.3 * s)]
        up.V[be, 1] = F.y(waist)
        up = up.decimate(tris)
    else: up = upper
    S_up = surf(up)
    parts = [up]
    if col is not None:
        parts.append(collar(F, up, **{'off': ease * 0.5 + 0.008, **col}))
    if lapel > 0:
        nk = F.nk; ytop = nk['c'][1] - 0.01 * s; ybot = ytop - lapel_len * s
        w0 = (vw * s if vw else nk['rx'] * 0.95)
        for sg in (1, -1):
            def ol(U, V, sg=sg):
                y = lerp(ytop, ybot, V)
                h = (y - nk['c'][1]) + 0.03 * s
                inner = w0 * np.clip((h + v * s) / max(v * s, 1e-3), 0, 1.2) if v > 0 else 0.004 + 0 * V
                if open_front: inner = np.maximum(inner, ow(y))
                inner = np.maximum(inner, 0.002) + 0.002
                prof = [0.5, 0.62, 0.42, 1.0, 0.72, 0.04] if not peak else [0.5, 0.6, 0.45, 1.05, 0.7, 0.04]
                wid = lapel * s * np.interp(V, [0, 0.14, 0.22, 0.27, 0.6, 1], prof)
                return sg * (inner + U * wid), y + U * (0.012 + peak * 0.03) * ss(0.5, 0.27, V) * ss(0.2, 0.27, V)
            parts.append(patch(S_up, ol, 6, 18, 0.005, 0.005, src=up, lift=lambda U, V: 0.007 * (1 - U) ** 2 * (1 - V * 0.6)))
    if cuff:
        for sd in 'LR': parts.append(limb_band(F, sd, 'arm', sleeve - 0.1, cuff, ease * 0.7 + 0.012 + sleeve_flare, 0.004))
    if btn:
        y_a = (F.nk['c'][1] - v * s - 0.06) if v else F.y(1.40)
        ys = np.linspace(y_a, F.y(waist) + 0.03, btn)
        parts.append(buttons(up, [(0.015 + (float(ow(y)) + 0.01 if open_front else 0), y) for y in ys], 0.009, 1))
    for t in trims: parts.append(t(up, F) if callable(t) else t)

    tp = torso_pts(up, F)
    gt = gap_top if not open_front else max(gap_top, float(np.arcsin(min(0.9, ow(F.y(waist)) / 0.14))))
    sk, cloth = skirt(F, waist + 0.004, hem_y, ease=ease, flare=flare, gap=max(gap, gt), gap_top=gt, rows=rows, cols=cols, folds=nfolds,
                      famp=famp, seed=seed, join=tp, sim=sim, slit=slit, thick=0, shape=shape, hemline=hemline, **{'opens': 1, **clothp})
    # blend the top rows into the upper's weights
    Wtop = up.W[cKDTree(up.V).query(sk.V)[1]]
    sk.W = Wtop; sk.va['cw'] = ss(0.0, 0.12, sk.va['gv'])
    isk = len(parts)
    def pnt(B):
        issk = B.pid == isk; x, y, z = B.P.T; th = np.arctan2(x, z)
        wr = fbm3(B.P * [1, 0.2, 1], 12, 3, seed) - 0.5
        L = F.y(waist) - F.y(hem_y)
        B.h += issk * (wr * 0.018 + 0.003 * np.sin(th * 23 + wr * 8)) * (0.3 + B.gv) * folds
        B.h += issk * (fbm3(B.P * [1, 0.5, 1], 30, 2, seed + 4) - 0.5) * 0.003 * folds
        w = max(0.0015, B.texel * 0.8)
        for k in (-2.3, -1.6, -0.9, 0.9, 1.6, 2.3, np.pi):
            B.seam(np.where(issk, ((th - k + np.pi) % (2 * np.pi) - np.pi) * 0.25, 1.0), w, 0.0012, 0.007, along=y)
        B.seam(np.where(issk, (1 - B.gv) * L - 0.03, 1.0), w, 0.0008, 0.0)
        if gap > 0: B.seam(np.where(issk, np.minimum(B.gu, 1 - B.gu) * 1.6 - 0.015, 1.0), w, 0.0008, 0.0)
        if front_seam and not open_front:
            B.seam(np.where(B.main & (z > 0.03) & (B.C['arm'] < 0.3), x - 0.004, 1.0), w, 0.0018, 0.01, along=y)
        B.issk = issk
        if paint: paint(B)
    sk.meta['nohem'] = False
    g, mp = finish(F, name, parts + [sk], pnt, seed, folds, n, 0.005, seams)
    return g, mp, cloth


def inv_y(F, y):
    r = np.linspace(0, 2.2, 500); return float(np.interp(y, F.y(r), r))


def open_jacket(g, F, amt, pivot=1.3):
    """Swing the front panels of a jacket apart."""
    C = coords(g, F); zc = F.J['spine'][2]
    x, y, z = g.V.T
    th = np.arctan2(x, z - zc); r = np.hypot(x, z - zc)
    w = ss(pivot, 0.0, np.abs(th)) * (1 - ss(0.2, 0.6, C['arm'])) * ss(F.nk['c'][1] + 0.02, F.nk['c'][1] - 0.25, y)
    sg = np.sign(x + 1e-6)
    # panels that cross the midline belong to their own side: decide by connectivity-smoothed side
    side_ = np.sign(smooth(x, g.A, 10) + 1e-9)
    t2 = th + side_ * amt * w
    g.V = np.stack([r * np.sin(t2), y, zc + r * np.cos(t2)], 1)
    return g


def tailored(F, name, src='mindfront_m_suit_01', keep=(0,), waist=1.08, hem_y=0.14, ease=0.008, flare=0.14, gap=0.2, gap_top=0.02, opening=0.0,
             seed=1, folds=1.0, famp=0.014, nfolds=9, sim=(8, 16), rows=20, cols=64, n=1024, paint=None, trims=(), tris=7000, shape=None, hemline=None,
             slots=None, maps=None, **clothp):
    """Long coat whose body comes from a tailored jacket and whose skirt is simulated."""
    def pre(g):
        rk = ranked(g)
        for k, v in (slots or {}).items(): g.slot[(rk == k) if k >= 0 else (rk >= -k)] = v
    up = from_mh(F, src, keep=pick(*keep), ease=ease, pre=pre)
    if opening: up = open_jacket(up, F, opening)
    C = coords(up, F)
    up = cut(up, np.where(C['arm'] > 0.5, 1.0, up.V[:, 1] - F.y(waist)))
    up = with_maps(up.decimate(tris), **(maps or {'contrast': 0.6}))
    parts = [up] + [t(up, F) if callable(t) else t for t in trims]
    tp = torso_pts(up, F)
    gt = max(gap_top, opening * 0.9)
    sk, cloth = skirt(F, waist + 0.006, hem_y, ease=0.02 + ease, flare=flare, gap=max(gap, gt), gap_top=gt, rows=rows, cols=cols, folds=nfolds,
                      famp=famp, seed=seed, join=tp, sim=sim, thick=0, shape=shape, hemline=hemline, **{'opens': 1, **clothp})
    sk.W = up.W[cKDTree(up.V).query(sk.V)[1]]; sk.va['cw'] = ss(0.0, 0.12, sk.va['gv'])
    sk.meta['nohem'] = False
    isk = len(parts)
    def pnt(B):
        skirt_paint(B, F, B.pid == isk, F.y(waist) - F.y(hem_y), seed, folds, gap > 0)
        if paint: paint(B)
    g, mp = finish(F, name, parts + [sk], pnt, seed, 0.0, n, 0.005, 'none')
    return g, mp, cloth


def skirt_paint(B, F, issk, L, seed=1, folds=1.0, opened=True, seams=(-2.3, -1.6, -0.9, 0.9, 1.6, 2.3, np.pi)):
    x, y, z = B.P.T; th = np.arctan2(x, z)
    wr = fbm3(B.P * [1, 0.2, 1], 12, 3, seed) - 0.5
    B.h += issk * (wr * 0.018 + 0.003 * np.sin(th * 23 + wr * 8)) * (0.3 + B.gv) * folds
    B.h += issk * (fbm3(B.P * [1, 0.5, 1], 30, 2, seed + 4) - 0.5) * 0.003 * folds
    # drag folds fanning from the hips
    B.h += issk * 0.004 * np.sin(th * 14 + B.gv * 9 + wr * 6) * np.exp(-((B.gv - 0.2) / 0.15) ** 2) * folds
    w = max(0.0015, B.texel * 0.8)
    for k in seams:
        B.seam(np.where(issk, ((th - k + np.pi) % (2 * np.pi) - np.pi) * 0.25, 1.0), w, 0.0012, 0.007, along=y)
    B.seam(np.where(issk, (1 - B.gv) * L - 0.03, 1.0), w, 0.0008, 0.0)
    if opened: B.seam(np.where(issk, np.minimum(B.gu, 1 - B.gu) * 1.6 - 0.015, 1.0), w, 0.0008, 0.0)
    B.issk = issk
