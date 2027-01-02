"""Writes baked garments as one attire asset."""
import os
import numpy as np, cv2
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .field import sample_surface
from .pack import Writer, clean
from .recipe import color, FABRICS
from .motion import colliders
from . import block as bk


def finish_piece(g, src):
    m = src.meta; th = m.get('thick', 0)
    if m.get('walls'): return skirt_down(g, m['walls'])
    if th and m.get('solid'): return solidify(g, th, m.get('lining'), bevel=m.get('bevel', 0))
    if th: return hem(g, th, m.get('lip', 0.015), m['hem_sel'](g) if m.get('hem_sel') else None, m.get('lining'))
    return g


def hard_normals(g, angle=50):
    """Split normals at sharp edges. Returns per-corner normals."""
    fn = fnormals(g.V, g.T); ar = tri_area(g.V[g.T])[:, None]
    # group corners per vertex
    out = np.zeros(g.T.shape + (3,)); cosl = np.cos(np.radians(angle))
    flat = g.T.ravel(); o = np.argsort(flat, kind='stable'); sv = flat[o]
    st = np.r_[0, np.flatnonzero(np.diff(sv)) + 1, len(sv)]
    res = out.reshape(-1, 3); fw = fn * ar
    for a, b in zip(st[:-1], st[1:]):
        c = o[a:b]; f = c // 3; n = fn[f]
        res[c] = ((n @ n.T) > cosl).astype(float) @ fw[f]
    return norm(out)


def coverage(F, garments):
    """Body vertices hidden under the garments."""
    from .field import Rays
    P, N = F.V, F.N; hit = np.zeros(len(P), bool)
    head = (F.part['head'] > 0.5)
    for gm in garments:
        # collision shells survive trimming, so coverage is judged on them
        for g in list(gm.collide) + [p for p in gm.pieces if not any(p is c for c in gm.collide) and not p.meta.get('trimmed')]:
            if g.meta.get('nohide') or 'sim' in g.va: continue
            if g.meta['pkind'] in ('trim', 'collar', 'patch', 'ribbon', 'hard', 'cord') and not g.meta.get('hide'): continue
            lo, hi = g.V.min(0) - 0.05, g.V.max(0) + 0.05
            idx = np.where(((P > lo) & (P < hi)).all(1) & (~head | bool(g.meta.get('hide'))))[0]
            if not len(idx): continue
            R = Rays(g.V, g.T); reach = g.meta.get('reach', 0.07)
            d, t, q = R.hit(P[idx] - N[idx] * 0.015, N[idx])
            ok = d < reach + 0.015
            ok[ok] = (R.FN[t[ok]] * N[idx[ok]]).sum(1) > 0.2
            be = boundary_edges(g.T)
            if len(be) and not g.meta.get('solid') and ok.any():
                a, b = g.V[be[:, 0]], g.V[be[:, 1]]
                E = cKDTree(np.concatenate([a + (b - a) * u for u in (0, 0.5, 1)]))
                ok[ok] = E.query(q[ok])[0] > g.meta.get('margin', 0.035)
            hit[idx[ok]] = True
            if g.meta.get('fork') is not None:
                # inner thighs and the fork lie inside the legs whatever the rays find
                C = F.memo('coords', lambda: bk.coords(F, F.V))
                hit |= (F.armw < 0.5) & (P[:, 1] < F.y(g.meta['waist']) - 0.06 * F.s) & (C['tl'] < g.meta['length'] - 0.15)
        for f in gm.hide: hit |= f(P) if callable(f) else f
    return hit


def regions(F):
    """Approximate cast region per body vertex."""
    if getattr(F, 'region', None) is not None: return F.region
    C = bk.coords(F, F.V); part = np.array(PARTS)[F.PW.argmax(1)]; out = np.empty(len(F.V), object)
    front = F.V[:, 2] > F.zc; yr = C['yr']
    tor = np.where(yr > 1.2, np.where(front, 'chest', 'upperBack'), np.where(yr > 1.02, np.where(front, 'belly', 'lowerBack'), np.where(front, 'pelvis', 'glutes')))
    out[:] = tor
    out[part == 'neck'] = 'neck'
    hd = part == 'head'; out[hd] = np.where((F.V[hd, 1] > F.L['hairline'][1] - 0.01) | (F.V[hd, 2] < F.L['headCenter'][2] - 0.02), 'scalp', 'face')
    for s in 'LR':
        m = part == 'arm' + s; t = C['ta'][m]
        out[m] = np.where(t < 0.2, 'shoulder', np.where(t < 0.85, 'upperArm', np.where(t < 1.15, 'elbow', np.where(t < 1.85, 'forearm', 'wrist'))))
        out[m] = [o + s for o in out[m]]
        m = part == 'hand' + s; out[m] = np.where(wsum(F.Wc[m], ['hand' + s]) > 0.5, 'hand' + s, 'fingers' + s)
        m = part == 'leg' + s; t = C['tl'][m]
        r = np.where(t < 0.85, 'thigh', np.where(t < 1.15, 'knee', np.where(t < 1.85, 'shin', 'ankle')))
        r = np.where((t < 0.25) & (yr[m] > 0.86), np.where(front[m], 'pelvis', 'glutes'), r)
        out[m] = [o if o in ('pelvis', 'glutes') else o + s for o in r]
        m = part == 'foot' + s; out[m] = np.where(F.Wc[m, B['toe' + s]] > 0.5, 'toes' + s, 'foot' + s)
    F.region = out.astype(str); return F.region


def fit_profile(F):
    """The body this asset was cut for. The cage beside it drives refitting."""
    return dict(body=F.id, height=round(F.h, 3), sex=F.sex, age=F.age, minor=F.minor or None, topo=F.topo)


def build_mesh(F, B, garments, lods=(0.4, 0.15)):
    """Final render mesh in bind space."""
    nb = F.nb; sims = []; base = {}
    nxt = nb; at = {}
    for gm in garments:
        for i, s in enumerate(gm.sims):
            at[id(s)] = nxt
            base[(id(gm), i)] = nxt; s = dict(s); s['base'] = nxt; s['item'] = gm.id; nxt += len(s['P']); sims.append(s)
            r = s.pop('_ride', None)
            if r is not None:
                if id(r) in at: s['ride'] = at[id(r)]
                else: s['rides'] = True
    assert nxt <= 255, f'{nxt} bones'
    V, N, UV, J, W, AUX, T, ITEM = [], [], [], [], [], [], [], []; o = 0
    for gm, low, high, off, src in B.pieces:
        g = finish_piece(low, src)
        n0 = len(low.V)
        if src.meta.get('hard'):
            cn = hard_normals(g, src.meta.get('angle', 50))
        else:
            vn = g.va['nrm'] if 'nrm' in g.va and len(g.V) == n0 else None
            if vn is None:
                vn = vnormals(g.V, g.T)
                if 'nrm' in g.va: vn[:n0] = g.va['nrm'][:n0]
            cn = vn[g.T]
        key = np.concatenate([g.T.reshape(-1, 1), np.round(g.UV.reshape(-1, 2) * 65535), np.round(cn.reshape(-1, 3) * 60), np.repeat(g.slot, 3)[:, None]], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        vi = g.T.ravel()[first]; TT = inv.reshape(-1, 3)
        # order by first use
        _, fu = np.unique(TT.ravel(), return_index=True); order = TT.ravel()[np.sort(fu)]; rm = np.empty(len(vi), int); rm[order] = np.arange(len(vi))
        first, vi, TT = first[order], vi[order], rm[TT]
        Wd = g.W[vi]; pos = g.V[vi]; nr = cn.reshape(-1, 3)[first]
        Wf = np.zeros((len(vi), max(nxt, nb))); Wf[:, :Wd.shape[1]] = Wd
        pb = F.to_bind(pos, Wd); nbind = F.n_to_bind(nr, Wd)
        if 'sim' in g.va and (g.va['sim'] >= 0).any():
            sid = g.va['sim'][vi].astype(int); k = g.va['simw'][vi]
            for s_ in np.unique(sid[sid >= 0]):
                m = np.where(sid == s_)[0]; b0 = base[(id(gm), s_)]
                Wf[m] *= (1 - k[m])[:, None]
                for c in range(4): np.add.at(Wf, (m, b0 + g.va['simi'][vi[m], c].astype(int)), g.va['simk'][vi[m], c] * k[m])
        j, w = top4(Wf)
        inner = g.va['inner'][vi] if 'inner' in g.va else np.zeros(len(vi))
        slot = np.repeat(g.slot, 3)[first] + off
        flag = np.full(len(vi), src.meta.get('flag', 0))
        V.append(pb); N.append(nbind); UV.append(g.UV.reshape(-1, 2)[first]); J.append(j); W.append(w)
        AUX.append(np.stack([slot, np.round(inner * 255), flag, np.zeros(len(vi))], 1).astype(np.uint8))
        T.append(TT + o); ITEM.append(np.full(len(TT), garments.index(gm))); o += len(vi)
    V, N, UV, J, W, AUX, T, ITEM = map(np.concatenate, (V, N, UV, J, W, AUX, T, ITEM))
    # LODs per item
    levels = [[T[ITEM == i] for i in range(len(garments))]]
    for li, f in enumerate(lods):
        lv = []
        for i in range(len(garments)):
            t = levels[0][i]
            if len(t) < 200: lv.append(t if li == 0 else t); continue
            u, inv = submesh(t)
            attr = np.concatenate([UV[u], AUX[u, :1] / 8.0], 1)
            s = simplify(V[u], inv, max(60, int(len(t) * f)), attr, [0.4, 0.4, 2.0], flags=['Permissive', 'Prune'] if li else ['Prune'], err=0.05 if li == 0 else 0.2)
            lv.append(u[s] if len(s) else t)
        levels.append(lv)
    return dict(V=V, N=N, UV=UV, J=J, W=W, AUX=AUX, levels=levels, sims=sims, nb=nb)


def oct_enc(n):
    n = np.nan_to_num(np.asarray(n, float)); n[np.abs(n).sum(1) < 1e-9] = (0, 1, 0)
    n = n / np.abs(n).sum(1, keepdims=True); x, y, z = n.T
    sx, sy = np.where(x >= 0, 1, -1), np.where(y >= 0, 1, -1)
    ox = np.where(z < 0, (1 - np.abs(y)) * sx, x); oy = np.where(z < 0, (1 - np.abs(x)) * sy, y)
    return np.round((np.stack([ox, oy], 1) * 0.5 + 0.5) * 4095).astype(int)


def write_skin(w, J, W, prefix=''):
    W = W.astype(int); W = W // 3 * 3; W[:, 0] += 255 - W.sum(1); J = np.where(W == 0, 0, J)
    w.raw(prefix + 'j', J, 'u1'); w.raw(prefix + 'w', W, 'u1')


def write(F, B, garments, id, out=None, layers=None, q=86, mask_res=None, extra=None, log=print, sub='items'):
    out = out or OUT; d = f'{out}/{sub}' if sub else out; os.makedirs(d, exist_ok=True)
    M = build_mesh(F, B, garments)
    w = Writer(type='wear', id=id, nv=len(M['V']), nb=M['nb'], uvm=round(B.uvm, 4))
    w.quant('pos', M['V'], 16); w.ints('nrm', oct_enc(M['N']), 16)
    uv = np.stack([M['UV'][:, 0], 1 - M['UV'][:, 1]], 1); w.quant('uv', uv, 16, 0.0, 1.0)
    write_skin(w, M['J'], M['W']); w.raw('aux', M['AUX'], 'u1')
    idx, lods, o = [], [], 0
    for lv in M['levels']:
        rr = []
        for t in lv: idx.append(t.ravel()); rr.append([o, t.size]); o += t.size
        lods.append(rr)
    idx = np.concatenate(idx); w.ints('idx', idx, 16 if len(M['V']) < 65536 else 32)
    w.meta['lods'] = lods
    if F.nb > NB: w.meta['extra'] = [[F.bones[i], int(F.owner[i])] for i in range(NB, F.nb)]
    w.meta['palette'] = [clean({**{k: v for k, v in s.items() if k not in ('color', 'color2')}, 'color': color(s.get('color')) or color(FABRICS[s['fabric']]['hex']), 'color2': color(s.get('color2'))}) for s in B.palette]
    w.meta['items'] = [clean(dict(id=gm.id, **{k: v for k, v in gm.meta.items() if not k.startswith('_')})) for gm in garments]
    # maps
    maps = {}
    size = 0
    for k, img in B.maps.items():
        r = mask_res or (B.res if k != 'm' else B.res // 2)
        fn = f'{id}_{k}.webp'; size += save_img(img, f'{d}/{fn}', q if k == 'n' else q - 6, None if r == B.res else r); maps[k] = fn
    w.meta['maps'] = maps; w.meta['rel'] = True; w.meta['res'] = B.res
    # sims
    ss_ = []
    for i, s in enumerate(M['sims']):
        P = F.to_bind(s['P'], s['W']); j, ww = top4(s['W'])
        e = {k: v for k, v in s.items() if k not in ('P', 'W', 'free')}
        e['P'] = r4(P.ravel(), 4); e['j'] = j.ravel().tolist(); e['w'] = ww.ravel().tolist(); e['free'] = r4(s['free'], 2)
        ss_.append(clean(e))
    if ss_: w.meta['sims'] = ss_
    w.meta['colliders'] = colliders(F, layers)
    each = [coverage(F, [gm]) for gm in garments]
    hide = np.any(each, 0) if each else np.zeros(len(F.V), bool); reg = regions(F)
    w.meta['hide'] = sorted(r for r in np.unique(reg) if hide[reg == r].mean() > 0.97)
    from . import fit
    fit.attach(F, w); w.raw('cover', fit.cover(F, each), 'u1')
    w.meta['fit'] = clean(fit_profile(F))
    w.meta['tris'] = [int(sum(c for _, c in lv) // 3) for lv in lods]
    if extra: w.meta.update(clean(extra))
    size_b = w.save(f'{d}/{id}.bin')
    log(f'  {id}: {w.meta["tris"]} tris, {len(M["V"])} verts, mesh {size_b/1e3:.0f} kB, maps {size/1e3:.0f} kB')
    return dict(hide=hide, mesh=M, meta=w.meta, bytes=size + size_b, files=[f'{id}.bin', *maps.values()])
