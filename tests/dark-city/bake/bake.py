"""Traces the light of one captured state and stores the raw result.

  bake.py <capture dir> [--fast] [--plan plan.json]
Writes <capture dir>/raw.pkl.
"""
import argparse, json, math, os, pickle, sys, time
import numpy as np
from scipy import ndimage, sparse
from scipy.sparse import csgraph
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import Scene, geom
from tracer import LUM, L_POS, L_COL, L_RANGE, L_DIR, L_RAD, L_NEAR, L_GROUP, L_LEAK, L_BOUNCE, denoise

CFG = dict(
    probes=9000, cell_min=0.28, spp=384,
    texels=110000, texel_min=0.06, R=8, sspp=96, vspp=16,
    channels=8, ao=1.2, far=5.0,
    wide=2.2,           # unshadowed point lamps are treated as broader sources when their shadows are measured
    min_vis=0.12,       # a lamp this hidden was placed to shine through walls
    soft_vis=0.45,      # below this share of its light arriving, let some through
)


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


# ------------------------------------------------------------------ where light is needed
def region(S, plan):
    b = S.bounds.astype(float).copy()
    if plan.get('bounds'): return np.array(plan['bounds'], float)
    pts = np.array(plan.get('where') or S.m['marks'] or [S.m['probe']], float).reshape(-1, 3)
    if S.inside:
        ext = b[3:] - b[:3]
        if ext.prod() > 6000 and len(pts) > 3:  # vast halls: keep to the part that is played in and looked at
            cams = np.array(plan.get('cams') or [], float).reshape(-1, 3)
            allp = np.concatenate([pts, cams]) if len(cams) else pts
            lo, hi = np.percentile(allp, 2, 0), np.percentile(allp, 98, 0)
            m = np.array([14, 3, 14.]); up = np.array([14, 22, 14.])
            b = np.r_[np.maximum(b[:3], lo - m), np.minimum(b[3:], hi + up)]
        return b
    lo, hi = np.percentile(pts, 3, 0), np.percentile(pts, 97, 0)
    c = (lo + hi) / 2; half = np.clip((hi - lo) / 2 + [10, 0, 10], 10, 32)
    return np.array([c[0] - half[0], lo[1] - 1.0, c[2] - half[2], c[0] + half[0], min(hi[1], lo[1] + 20) + 8, c[2] + half[2]])


def grid_for(b, budget, cmin):
    ext = b[3:] - b[:3]
    cell = max(cmin, (ext.prod() / budget) ** (1 / 3))
    while (ext / cell).max() > 90: cell *= 1.1
    n = np.maximum(3, np.ceil(ext / cell)).astype(int)
    return cell, n


def centres(lo, cell, n):
    ax = [lo[i] + (np.arange(n[i]) + 0.5) * cell for i in range(3)]
    Z, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij')
    return np.c_[X.ravel(), Y.ravel(), Z.ravel()].astype(np.float32)


# ------------------------------------------------------------------ probes
def openness(S, P, k=32):
    """Share of directions from each point in which nothing stands."""
    z = 1 - 2 * (np.arange(k) + 0.5) / k; r = np.sqrt(1 - z * z); a = np.arange(k) * 2.39996
    D = np.c_[r * np.cos(a), z, r * np.sin(a)]
    h = S.tr.cast(np.repeat(P, k, 0), np.tile(D, (len(P), 1)), 200, solid=True)
    return (h[:, 1] < 0).reshape(len(P), k).mean(1)


def place_probes(S, G, cell, n, seeds):
    """Moves probes out of walls and finds those in the space people use."""
    P = G.copy(); reach = cell * 0.3
    for _ in range(3):
        f = S.tr.fit(P, 48, reach)
        push = f[:, 3:6].copy(); esc = f[:, 6] > 0
        step = np.where(esc[:, None], push, push * 1.0)
        Q = P + step; off = Q - G; l = np.linalg.norm(off, axis=1, keepdims=True)
        lim = cell * 0.6
        Q = G + off * np.minimum(1, lim / np.maximum(l, 1e-6))
        P = Q.astype(np.float32)
    f = S.tr.fit(P, 64, reach)
    ok = (f[:, 0] < 0.25) & (f[:, 1] > cell * 0.5)
    if S.inside and len(seeds) and ok.any():
        # space outside the shell of a room sees mostly void
        void = openness(S, P)
        sv = openness(S, seeds.astype(np.float32))
        lim = max(0.45, float(np.percentile(sv, 90)) + 0.2)
        keep = ok & (void < lim)
        if keep.sum() > 16: ok = keep
    # connectivity between neighbours
    nx, ny, nz = n; idx = np.arange(len(G)).reshape(nz, ny, nx)
    E = []
    for ax in range(3):
        a = [slice(None)] * 3; c = [slice(None)] * 3; a[ax] = slice(0, -1); c[ax] = slice(1, None)
        E.append(np.c_[idx[tuple(a)].ravel(), idx[tuple(c)].ravel()])
    E = np.concatenate(E); E = E[ok[E[:, 0]] & ok[E[:, 1]]]
    E = E[S.tr.link(P[E[:, 0]], P[E[:, 1]]) > 0.3]
    reach_ok = ok.copy()
    if S.inside and len(seeds) and ok.any():
        g = sparse.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(G), len(G)))
        _, lab = csgraph.connected_components(g, directed=False)
        good = np.nonzero(ok)[0]; tree = cKDTree(P[good])
        k = min(8, len(good)); d, j = tree.query(seeds, k=k); j = j.reshape(len(seeds), k)
        seen = S.tr.link(np.repeat(seeds, k, 0), P[good[j.ravel()]]).reshape(len(seeds), k) > 0.3
        votes = np.zeros(lab.max() + 1)
        for row, sn in zip(j, seen):
            if sn.any(): votes[lab[good[row[np.argmax(sn)]]]] += 1
            else: votes[lab[good[row[0]]]] += 0.3
        main = votes >= max(1, votes.max() * 0.03)
        reach_ok = ok & main[lab]
        if reach_ok.sum() < 8: reach_ok = ok
    return P, ok, reach_ok, E


def smooth_graph(V, E, n, it=2, k=0.5):
    """Averages each probe with the neighbours it can see."""
    if not len(E): return V
    A = sparse.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    deg = np.asarray(A.sum(1)).ravel()
    V = V.reshape(n, -1).copy()
    for _ in range(it):
        avg = (A @ V) / np.maximum(deg, 1)[:, None]
        w = np.where(deg > 0, k, 0)[:, None]; V = V * (1 - w) + avg * w
    return V


def fill_invalid(V, ok, P):
    """Gives every unused probe the value of the nearest used ones."""
    V = V.reshape(len(ok), -1).copy()
    if ok.all() or not ok.any(): return V
    good = np.nonzero(ok)[0]; d, j = cKDTree(P[good]).query(P[~ok], k=min(4, len(good)))
    d, j = d.reshape((~ok).sum(), -1), j.reshape((~ok).sum(), -1)
    w = 1 / (d + 0.05) ** 2; w /= w.sum(1, keepdims=True)
    V[~ok] = (V[good[j]] * w[..., None]).sum(1)
    return V


# ------------------------------------------------------------------ lamps
def clear_lamps(S):
    """Lamps hung inside their own fittings must not be shut in by them."""
    for i, l in enumerate(S.lamps):
        if l.get('through') or l.get('near') is not None: continue
        p = S.L[i, L_POS]
        k = 48; z = 1 - 2 * (np.arange(k) + 0.5) / k; r = np.sqrt(1 - z * z); a = np.arange(k) * 2.39996
        D = np.c_[r * np.cos(a), z, r * np.sin(a)]
        if l['spot']:
            d = S.L[i, L_DIR]; D = D * 0.5 + d * 1.2; D /= np.linalg.norm(D, axis=1, keepdims=True)
        lim = 0.7 * S.scale
        h = S.tr.cast(np.repeat(p[None], k, 0), D, lim, solid=True)
        hit = h[:, 1] >= 0
        if hit.mean() > 0.3:
            # step past the fitting: find where rays come out the other side
            far = np.percentile(h[hit, 0], 80)
            back = S.tr.cast(p + D * lim, -D, lim, solid=True)
            out = lim - back[back[:, 1] >= 0, 0]
            need = max(far, np.percentile(out, 60) if len(out) else 0) + 0.05
            S.L[i, L_NEAR] = max(S.L[i, L_NEAR], min(need, lim))


def judge_lamps(S, P, cfg, weight=None):
    """How much each lamp matters and how much of it geometry hides."""
    if not len(S.L): return None, None
    pick = np.random.default_rng(1).choice(len(P), min(len(P), 2500), replace=False); sub = P[pick]
    M = S.tr.matrix(sub, spp=6)[:, :len(S.L)]
    if weight is not None: M = M * weight[pick][:, None, None]
    un, sh = M[..., 0].sum(0), M[..., 1].sum(0)
    ratio = sh / np.maximum(un, 1e-9)
    for i, l in enumerate(S.lamps):
        r = ratio[i]; leak = l.get('leak')
        if leak is None:
            if l['shadow'] or l.get('through'): leak = 0.0 if r > 0.03 or l['shadow'] else 1.0
            elif r < cfg['min_vis']: leak = 1.0
            elif r < cfg['soft_vis']: leak = (cfg['soft_vis'] - r) / (1 - r) * 0.8
            else: leak = 0.0
        l['leak'] = float(leak); l['ratio'] = float(r); l['power'] = float(un[i] / len(sub))
        S.L[i, L_LEAK] = leak
    S.configure()
    return M, sub


def assign_channels(S, M, K, prior=None):
    """Gives the lamps whose shadows matter a channel; lamps that never meet may share one."""
    if not len(S.L): return
    un, sh = M[..., 0], M[..., 1]
    score = []
    for i, l in enumerate(S.lamps):
        l['ch'] = -1
        hidden = (un[:, i] * (1 - sh[:, i] / np.maximum(un[:, i], 1e-9)) * (1 - l['leak'])).sum()
        if l['leak'] >= 0.99 or un[:, i].sum() <= 0 or hidden < un[:, i].sum() * 0.01 or l.get('noshadow'): continue
        score.append((hidden * (0.35 if l['shadow'] else 1.0) * (1 + 0.3 * max(0, l.get('priority', 0))) * l.get('weight', 1), i))
    score.sort(reverse=True)
    used = [np.zeros(len(M)) for _ in range(K)]
    if prior:  # a second state keeps the channels of lamps both states share
        rest = []
        for s, i in score:
            c = next((q['ch'] for q in prior if q['spot'] == S.lamps[i]['spot'] and np.linalg.norm(np.subtract(q['p'], S.lamps[i]['p'])) < 0.3), -1)
            if c >= 0 and not (np.minimum(used[c], un[:, i]).sum() > 0.1 * un[:, i].sum()): S.lamps[i]['ch'] = c; used[c] = used[c] + un[:, i]
            else: rest.append((s, i))
        score = rest
    for s, i in score:
        foot = un[:, i]; tot = foot.sum()
        best, bo = -1, 1e9
        for c in range(K):
            ov = np.minimum(used[c], foot).sum() / tot + (used[c] * (foot > 0)).sum() / max(used[c].sum(), 1e-9) * 0.5
            if ov < 0.02: best = c; break
            if ov < bo: best, bo = c, ov
        else:
            if bo > 0.15: continue
        S.lamps[i]['ch'] = best; used[best] = used[best] + foot


def which(S, P, K):
    """For each point, the lamp owning each channel there."""
    W = np.full((len(P), K), -1, np.int32); best = np.zeros((len(P), K), np.float32)
    for i, l in enumerate(S.lamps):
        c = l.get('ch', -1)
        if c < 0: continue
        d = np.linalg.norm(P - S.L[i, L_POS], axis=1); r = S.L[i, L_RANGE]
        w = np.where(d < r, float(S.L[i, L_COL] @ LUM) / (d * d + 0.16) * np.clip(1 - (d / r) ** 4, 0, 1) ** 2 + 1e-9, 0)
        t = w > best[:, c]; W[t, c] = i; best[t, c] = w[t]
    return W


# ------------------------------------------------------------------ surfaces
def neighbours(P, N, r, k=24):
    F = np.c_[P, N * r * 2]; k = min(k, len(P))
    d, j = cKDTree(F).query(F, k=k, workers=-1)
    return j.reshape(len(P), k)


def wfilter(V, P, N, J, r):
    out = np.empty_like(V)
    for s in range(0, len(P), 20000):
        j = J[s:s + 20000]; p = P[s:s + 20000, None]; n = N[s:s + 20000, None]
        d = P[j] - p; off = np.abs((d * n).sum(2)); c = (N[j] * n).sum(2)
        w = np.exp(-(d * d).sum(2) / (r * r)) * (c > 0.7) * np.exp(-(off / (r * 0.4)) ** 2) + 1e-8
        w /= w.sum(1, keepdims=True)
        out[s:s + 20000] = np.einsum('nk,nkc->nc', w, V[j])
    return out


def despeckle(V, J, k=3.0):
    l = V @ LUM; med = np.median(l[J[:, :12]], 1); lim = med * k + 1e-3
    return V * np.minimum(1, lim / np.maximum(l, 1e-9))[:, None]


def build_patches(S, b, cfg, seeds):
    R = cfg['R']
    inb = S.recv & ((S.ctr > b[:3] - 0.3) & (S.ctr < b[3:] + 0.3)).all(1)
    area = S.area[inb].sum()
    if area < 1: return None
    # about half the area is hidden or faces away
    tx = max(cfg['texel_min'], math.sqrt(area * 0.55 / cfg['texels']))
    for _ in range(4):
        cell = tx * R
        lo = b[:3] - cell * 0.37  # keep floors and walls off cell borders
        dims = np.ceil((b[3:] + 0.1 - lo) / cell).astype(int)
        while dims.prod() > 60000: cell *= 1.15; tx = cell / R; dims = np.ceil((b[3:] + 0.1 - lo) / cell).astype(int)
        info, P, N, ok = S.tr.patches(inb, lo, cell, dims, R, 0.55, max(0.2, cell * 0.3), 0.04)
        if len(info) * R * R <= cfg['texels'] * 1.5 or len(info) == 0: break
        tx *= math.sqrt(len(info) * R * R / (cfg['texels'] * 1.3))
    if not len(info): return None
    return dict(lo=lo, cell=cell, dims=dims, R=R, info=info, P=P, N=N, ok=ok)


# ------------------------------------------------------------------ main
def run(d, plan, fast=False):
    cfg = {**CFG, **plan.get('cfg', {})}
    if fast: cfg.update(spp=128, sspp=32, vspp=8, probes=cfg['probes'] // 2, texels=cfg['texels'] // 2)
    t0 = time.time()
    groups = plan.get('groups', 1)
    S = Scene(d, {**plan.get('scene', {})}, plan.get('lamps'), groups)
    log(os.path.basename(d), f'{len(S.P)} tris, {len(S.L)} lamps, {len(S.emitters)} emitters, albedo {S.mean_albedo:.3f}')
    b = region(S, plan)
    if plan.get('grid'): cell, n, lo = plan['grid']['cell'], np.array(plan['grid']['n']), np.array(plan['grid']['lo'])
    else:
        cell, n = grid_for(b, cfg['probes'], cfg['cell_min']); lo = (b[:3] + b[3:]) / 2 - n * cell / 2
    G = centres(lo, cell, n)
    seeds = np.array(plan.get('where') or S.m['marks'] or [S.m['probe']], float).reshape(-1, 3) + [0, 1.2, 0]
    seeds = np.concatenate([seeds, np.array(plan.get('cams') or [], float).reshape(-1, 3), np.array([S.m['probe']], float)])
    seeds = seeds[((seeds > lo) & (seeds < lo + n * cell)).all(1)]
    P, ok, live, E = place_probes(S, G, cell, n, seeds)
    log(f'grid {n.tolist()} cell {cell:.2f}, {live.mean():.0%} in use')
    if live.sum() < 8: raise RuntimeError('no open space found')
    clear_lamps(S); S.configure()
    # what lies near the places people use matters more
    focus = np.array(plan.get('where') or S.m['marks'] or [S.m['probe']], float).reshape(-1, 3) + [0, 1.2, 0]
    ftree = cKDTree(focus)
    def near_w(X): return (0.15 + np.exp(-(ftree.query(X)[0] / (6 * S.scale)) ** 2)).astype(np.float32)
    if len(S.L):
        M, _ = judge_lamps(S, P[live], cfg, near_w(P[live]))
        assign_channels(S, M, cfg['channels'], plan.get('channels'))
        for l in S.lamps:
            log(f"  lamp {np.round(l['p'], 1).tolist()} {'spot' if l['spot'] else 'point'}{'*' if l['shadow'] else ''} i={l['i']:.1f} power={l['power']:.3f} vis={l['ratio']:.2f} leak={l['leak']:.2f} ch={l['ch']} g={l.get('group', 0)}")
    K = cfg['channels']

    # probes
    t = time.time()
    aoR = cfg['ao'] * 1.5 * max(1, S.scale * 0.8)
    o = np.zeros((len(G), 16 + 12 * groups), np.float32); o[live] = S.tr.probes(P[live], cfg['spp'], aoR)
    bad = live & (o[:, 0] > 0.3); live2 = live & ~bad
    if live2.sum() < 8: live2 = live
    E2 = E[live2[E[:, 0]] & live2[E[:, 1]]]
    sh = o[:, 16:].copy()
    sh = smooth_graph(sh, E2, len(G), 2, 0.5)
    aux = smooth_graph(o[:, :16], E2, len(G), 1, 0.4)
    keepL = S.L.copy()
    for i, l in enumerate(S.lamps):
        if not l['spot'] and not l['shadow']: S.L[i, L_RAD] *= cfg['wide']
    S.configure()
    W = which(S, P, K); vis = np.ones((len(G), K), np.float32)
    if (W >= 0).any():
        v = S.tr.vis(P[live2], W[live2], J=np.full(3, cell * 0.4), spp=cfg['vspp'] * 2)
        vis[live2] = np.where(v < 0, 1, v)
        vis = smooth_graph(vis, E2, len(G), 1, 0.3)
    # direct light arriving, for shaping
    direct = np.zeros((len(G), 4), np.float32)
    direct[live2] = S.tr.direct(P[live2], len(S.L), spp=4)
    direct = smooth_graph(direct, E2, len(G), 2, 0.5)
    S.L[:] = keepL; S.configure()
    out = dict(lo=lo, cell=cell, n=n, P=P, live=live2, sh=fill_invalid(sh, live2, G).reshape(len(G), groups, 4, 3),
               aux=fill_invalid(aux, live2, G), vis=fill_invalid(vis, live2, G), direct=fill_invalid(direct, live2, G), focus=near_w(G))
    log(f'probes traced in {time.time() - t:.1f}s')

    # surfaces
    surf = None
    if cfg['texels'] > 0:
        t = time.time()
        pt = build_patches(S, b, cfg, seeds)
        if pt is not None:
            R = pt['R']; tx = pt['cell'] / R
            # keep only patches that open onto used space
            tree = cKDTree(P[live2])
            cen = (pt['P'] * pt['ok'][..., None]).sum(1) / pt['ok'].sum(1, keepdims=True)
            nrm = (pt['N'] * pt['ok'][..., None]).sum(1); nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)
            dist, j = tree.query(cen + nrm * cell * 0.7, k=4)
            near = P[live2][j]
            link = S.tr.link(np.repeat(cen + nrm * 0.02, 4, 0), near.reshape(-1, 3)).reshape(-1, 4)
            keep = ((link > 0.3) & (dist < max(cell * 4, 1.5))).any(1) | (dist[:, 0] < cell * 0.8)
            for k in ('info', 'P', 'N', 'ok'): pt[k] = pt[k][keep]
            log(f'{keep.sum()} of {len(keep)} patches, texel {tx:.3f}')
            if keep.sum():
                okm = pt['ok']; sp = pt['P'][okm]; sn = pt['N'][okm]; q = sp + sn * max(0.006, tx * 0.08)
                ax = pt['info'][:, 3].astype(int) // 2
                J = np.zeros((len(ax), R * R, 6), np.float32)
                for a in range(3):
                    J[ax == a, :, (a + 1) % 3] = tx * 0.5; J[ax == a, :, 3 + (a + 2) % 3] = tx * 0.5
                J = J[okm]
                so = S.tr.surface(q, sn, J, cfg['sspp'], cfg['ao'] * max(1, S.scale * 0.6), cfg['far'] * S.scale)
                good = so[:, 3] < 0.35
                if good.sum() < 16: good[:] = True
                Nb = neighbours(sp, sn, tx * 2, 32)
                V = so.copy()
                for g in range(groups): V[:, 16 + g * 3:19 + g * 3] = despeckle(V[:, 16 + g * 3:19 + g * 3], Nb)
                V[~good] = 0
                # invalid samples take their neighbours' values
                if (~good).any():
                    gi = np.nonzero(good)[0]; F = np.c_[sp, sn * tx * 3]
                    _, jj = cKDTree(F[gi]).query(F[~good], k=4, workers=-1); V[~good] = V[gi[jj]].mean(1)
                irr = wfilter(np.c_[V[:, 16:], V[:, 0:3], V[:, 8:11]], sp, sn, Nb, tx * 2.2)
                irr = wfilter(irr, sp, sn, Nb, tx * 1.6)
                occ = wfilter(np.c_[V[:, 4:8], V[:, 11:14]], sp, sn, Nb, tx * 0.9)
                for i, l in enumerate(S.lamps):
                    if not l['spot'] and not l['shadow']: S.L[i, L_RAD] *= cfg['wide']
                S.configure()
                sd = S.tr.direct(q + sn * tx * 0.5, len(S.L), N=sn, spp=4)
                sd = wfilter(sd, sp, sn, Nb, tx * 2.0)
                Ws = which(S, q, K); sv = np.full((len(q), K), -1, np.float32)
                if (Ws >= 0).any():
                    Js = (J[:, :3] + J[:, 3:]) * 0.9
                    sv = S.tr.vis(q, Ws, N=sn, J=Js, spp=cfg['vspp'])
                    known = (sv >= 0).astype(np.float32)
                    f = wfilter(np.c_[np.maximum(sv, 0) * known, known], sp, sn, Nb[:, :12], tx * 0.7)
                    sv = np.where(f[:, K:] > 0.05, f[:, :K] / np.maximum(f[:, K:], 1e-6), -1)
                    # where unknown, borrow from the probes
                    _, jj = cKDTree(G).query(sp + sn * cell * 0.6, workers=-1)
                    sv = np.where(sv < 0, out['vis'][jj], sv)
                else: sv[:] = 1
                surf = dict(pt, irr=irr[:, :groups * 3].reshape(-1, groups, 3), dir=irr[:, groups * 3:groups * 3 + 3], sky=irr[:, -3:], occ=occ, vis=sv, direct=sd)
                surf = finish_atlas(surf, groups)
        log(f'surfaces traced in {time.time() - t:.1f}s')
    raw = dict(vol=out, surf=surf, lamps=S.lamps, L=keepL, fixed=fixed_share(S, P[live2]), meta={k: v for k, v in S.m.items() if k not in ('meshes', 'sky', 'city')}, groups=groups, region=b, scale=S.scale, albedo=S.mean_albedo)
    with open(os.path.join(d, 'raw.pkl'), 'wb') as f: pickle.dump(raw, f, protocol=4)
    log(f'done in {time.time() - t0:.1f}s')
    return raw


def fixed_share(S, P):
    """Share of the light in group 0 that comes from glowing surfaces and the sun."""
    if not len(S.L): return 1.0
    sub = P[::max(1, len(P) // 600)]
    M = S.tr.matrix(sub, spp=2)[..., 1]
    nl = len(S.L); g0 = S.L[:, L_GROUP] == 0
    lamp = float((M[:, :nl][:, g0] * S.L[g0, L_BOUNCE]).sum()); other = float(M[:, nl:].sum())
    if S.m.get('sun'): other += float(np.array(S.m['sun']['c']) @ LUM) * len(sub) * (0.05 if S.inside else 0.5)
    return float(np.clip(other / max(lamp + other, 1e-9), 0, 1))


def finish_atlas(s, groups):
    """Lays patches out in an atlas, fills gaps, adds aprons from neighbouring patches and denoises."""
    R, info, okm = s['R'], s['info'], s['ok']; n = len(info); T = R + 2
    per = int(math.ceil(math.sqrt(n))); per = max(per, 8)
    rows = int(math.ceil(n / per))
    chans = np.c_[s['irr'].reshape(len(okm.nonzero()[0]), -1), s['dir'], s['sky'], s['occ'], s['direct'], s['vis']].astype(np.float32)
    C = chans.shape[1]
    full = np.zeros((n, R * R, C), np.float32); full[okm] = chans
    full = full.reshape(n, R, R, C); m = okm.reshape(n, R, R)
    # fill holes inside each patch
    for _ in range(R):
        if m.all(): break
        acc = np.zeros_like(full); w = np.zeros(m.shape, np.float32); mf = m.astype(np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            ys, yd = (slice(dy, None), slice(None, R - dy)) if dy >= 0 else (slice(None, dy), slice(-dy, None))
            xs, xd = (slice(dx, None), slice(None, R - dx)) if dx >= 0 else (slice(None, dx), slice(-dx, None))
            acc[:, yd, xd] += full[:, ys, xs] * mf[:, ys, xs, None]; w[:, yd, xd] += mf[:, ys, xs]
        new = (~m) & (w > 0); full[new] = acc[new] / w[new][:, None]; m = m | new
    # aprons
    key = {(int(a), int(b), int(c), int(k)): i for i, (a, b, c, k, _, _) in enumerate(info)}
    big = np.pad(full, ((0, 0), (1, 1), (1, 1), (0, 0)), mode='edge')
    tol = max(0.12, s['cell'] * 0.2)
    for i, (x, y, z, k, d0, d1) in enumerate(info):
        k = int(k); a = k // 2; u = (a + 1) % 3; v = (a + 2) % 3; c = [int(x), int(y), int(z)]
        for du, dv in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            j = None
            for da in (0, 1, -1):
                q = c.copy(); q[u] += du; q[v] += dv; q[a] += da
                jj = key.get((*q, k))
                if jj is None: continue
                e0, e1 = info[jj, 4] + da * s['cell'], info[jj, 5] + da * s['cell']
                if e0 <= d1 + tol and e1 >= d0 - tol: j = jj; break
            if j is None: continue
            ty = slice(1, R + 1) if dv == 0 else (slice(R + 1, T) if dv > 0 else slice(0, 1)); sy = slice(None) if dv == 0 else (slice(0, 1) if dv > 0 else slice(R - 1, R))
            tx_ = slice(1, R + 1) if du == 0 else (slice(R + 1, T) if du > 0 else slice(0, 1)); sx = slice(None) if du == 0 else (slice(0, 1) if du > 0 else slice(R - 1, R))
            big[i, ty, tx_] = full[j, sy, sx]

    def atlas(a):
        img = np.zeros((rows * T, per * T, a.shape[-1]), np.float32)
        for i in range(n): img[(i // per) * T:(i // per + 1) * T, (i % per) * T:(i % per + 1) * T] = a[i]
        return img

    def unatlas(img):
        return img.reshape(rows, T, per, T, -1).transpose(0, 2, 1, 3, 4).reshape(-1, T, T, img.shape[-1])[:n]
    for g in range(groups):
        sl = slice(g * 3, g * 3 + 3)
        if big[..., sl].max() > 1e-4: big[..., sl] = np.maximum(unatlas(denoise(atlas(big[..., sl]))), 0)
    o = groups * 3
    big[..., o:o + 3] = unatlas(denoise(atlas(np.clip(big[..., o:o + 3], -1, 1)), directional=True))
    return dict(lo=s['lo'], cell=s['cell'], dims=s['dims'], R=R, info=info, irr=big[..., :o].reshape(n, T, T, groups, 3), dir=big[..., o:o + 3],
                sky=big[..., o + 3:o + 6], occ=big[..., o + 6:o + 13], direct=big[..., o + 13:o + 17], vis=big[..., o + 17:])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--fast', action='store_true'); ap.add_argument('--plan')
    a = ap.parse_args()
    pf = a.plan or os.path.join(a.dir, 'plan.json')
    run(a.dir, json.load(open(pf)) if os.path.exists(pf) else {}, a.fast)
