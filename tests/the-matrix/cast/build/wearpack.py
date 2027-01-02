"""Serialises garments, hair and accessories into wear.bin."""
import numpy as np, json, os
from scipy.spatial import cKDTree
from geo import *
import topo, gnm
from rig import *
from garment import G, form, uv_metres, canon_w

QS = 1 / 12000


def cage():
    """Coarse set of body vertices used to refit garments at runtime."""
    def make():
        bt = topo.body_topo(); b = topo.body()
        V = b.B.V[bt.vid]
        # farthest point sampling
        rng = np.random.default_rng(0); n = 700; pick = [0]; d = np.linalg.norm(V - V[0], axis=1)
        hand = wsum(b.W[bt.vid], HAND['L'] + HAND['R'])
        for _ in range(n - 1):
            i = int(np.argmax(d * (1 - 0.6 * hand))); pick.append(i); d = np.minimum(d, np.linalg.norm(V - V[i], axis=1))
        return np.array(sorted(pick))
    return cached('cage1', make)


def head_cage():
    def make():
        ht = topo.head_topo(); H = gnm.head(); V = H.V[ht.vid]
        ok = np.where(H.g('skin_exterior')[ht.vid] & ~H.g('ears')[ht.vid])[0]
        n = 300; pick = [ok[0]]; d = np.linalg.norm(V - V[ok[0]], axis=1); d[~np.isin(np.arange(len(V)), ok)] = -1
        for _ in range(n - 1):
            i = int(np.argmax(d)); pick.append(i); d = np.minimum(d, np.linalg.norm(V - V[i], axis=1)); d[d < 0] = -1
        return np.array(sorted(pick))
    return cached('hcage1', make)


def bind(P, C, k=4, soft=0.01, spread=None):
    """Weights of the k nearest cage points."""
    d, i = cKDTree(C).query(P, k=k)
    s = soft if spread is None else soft + spread[:, None]
    w = 1 / (d + s) ** 2; w /= w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return i, q


def hidden_body(F, g, reach=0.06, erode=2, extra=None):
    """Body vertices fully covered by garment g."""
    bt = topo.body_topo(); P = F.V[bt.vid]; N = F.N[bt.vid]
    # sample the garment densely
    A, B, C = (g.V[g.T[:, i]] for i in range(3))
    area = 0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=1)
    cnt = np.maximum(1, np.ceil(area / 0.00004).astype(int)); rng = np.random.default_rng(0)
    ti = np.repeat(np.arange(len(A)), cnt); r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s = np.sqrt(r1)
    S = A[ti] * (1 - s)[:, None] + B[ti] * (s * (1 - r2))[:, None] + C[ti] * (s * r2)[:, None]
    tree = cKDTree(S); hit = np.zeros(len(P), bool)
    for t in np.linspace(-0.01, reach, 10):
        d, _ = tree.query(P + N * t, distance_upper_bound=0.012); hit |= d < 1
    if 'src' in g.meta and not g.meta.get('cut'):
        import mh
        from body import corr
        dl = mh.proxy(g.meta['src'])['delete']
        if len(dl):
            m = np.zeros(len(F.b.M.v), bool); m[dl] = True
            hit |= m[corr()['tri'][bt.vid]].all(1)
    if extra is not None: hit &= extra(P)
    Ad = adjacency(bt.wtris(0), bt.nv)
    h = hit.astype(float)
    for _ in range(erode): h = np.minimum(h, (smooth(h, Ad, 1, 1.0) > 0.999).astype(float))
    return h > 0.5


class WearPack:
    def __init__(self):
        self.pk = Pack(items={}, qs=QS); self.credits = {}
        self.pk.meta['cage'] = self.pk.add(cage(), 'u2'); self.pk.meta['hcage'] = self.pk.add(head_cage(), 'u2')

    def _mesh(self, g, lods=(0.4, 0.12), extra=None, min_tris=(300, 80)):
        pk = self.pk
        # render vertices: split on uv and slot
        key = np.concatenate([g.T.reshape(-1, 1), np.round(g.UV.reshape(-1, 2) * 8192), np.repeat(g.slot, 3)[:, None]], 1).astype(np.int64)
        u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        TT = inv.reshape(-1, 3); src = u[:, 0]; uv = g.UV.reshape(-1, 2)[first]; slot = u[:, 3]
        # order so each source vertex appears first once
        order = np.lexsort((np.arange(len(src)), src)); _, fi = np.unique(src[order], return_index=True)
        isf = np.zeros(len(src), bool); isf[order[fi]] = True
        order = np.concatenate([np.where(isf)[0], np.where(~isf)[0]]); rm = np.empty(len(src), int); rm[order] = np.arange(len(src))
        src, uv, slot, TT = src[order], uv[order], slot[order], rm[TT]
        vid = src[:isf.sum()]; loc = np.full(len(g.V), -1); loc[vid] = np.arange(len(vid))
        L = [TT]
        for f, mn in zip(lods, min_tris):
            tgt = int(max(mn, len(TT) * f))
            if g.meta.get('nolod') or tgt >= len(TT) * 0.9: L.append(TT); continue
            t2 = simplify(g.V[src], TT, tgt, uv, [0.3, 0.3], flags=g.meta.get('lodflags', ['Permissive'] if f < 0.2 else []))
            L.append(t2 if len(t2) else TT)
        e = dict(n=len(vid), pos=pk.add(np.round(g.V[vid] / QS), 'i2', 3), dup=pk.add(loc[src[len(vid):]], 'u2', 1),
                 uv=pk.add(np.round(np.clip(uv, 0, 1) * 65535), 'u2', 2), lods=[pk.add(t, 'u2', 1) for t in L])
        if slot.any(): e['slot'] = pk.add(slot, 'u1', 1)
        return e, vid, loc[src]

    def wear(self, name, g, F, map=None, hide=None, cloth=None, lods=(0.4, 0.12), fit=None, **meta):
        pk = self.pk
        assert g.W is not None, name
        if 'ao' not in g.va: g.va['ao'] = vertex_ao(g, F)
        e, vid, _ = self._mesh(g, lods)
        W = g.W[vid].copy()
        if cloth is not None:
            cw = g.va['cw'][vid]; cu, cv = g.va['cu'][vid], g.va['cv'][vid]
            e['cloth'] = self._cloth(cloth, F)
            e['cw'] = pk.add(np.round(np.clip(cw, 0, 1) * 255), 'u1'); e['cuv'] = pk.add(np.round(np.clip(np.stack([cu, cv], 1), 0, 1) * 65535), 'u2', 2)
        j, w = top4(W); e['j'] = pk.add(j, 'u1'); e['w'] = pk.add(w, 'u1')
        e['ao'] = pk.add(np.round(np.clip(g.va['ao'][vid], 0, 1) * 255), 'u1')
        bt = topo.body_topo(); C = F.V[bt.vid[cage()]]
        P = g.V[vid]
        if fit is not None: P = fit(P)
        d0 = cKDTree(C).query(P)[0]
        bi, bw = bind(P, C, 4, 0.01, d0 * 0.5)
        e['bi'] = pk.add(bi, 'u2', 4); e['bw'] = pk.add(bw, 'u1')
        # nearest body vertex per garment vertex, for culling layers hidden beneath outer garments
        e['bv'] = pk.add(cKDTree(F.V[bt.vid]).query(g.V[vid])[1], 'u2', 1)
        if hide is None: hide = hidden_body(F, g)
        if hide is not False and np.any(hide): e['hide'] = pk.add(np.packbits(hide), 'u1')
        e.update(kind='wear', ref=F.name, uvm=round(uv_metres(g), 4), map=map, **meta)
        self._credit(g); pk.meta['items'][name] = e
        print(f'  {name}: {len(g.T)} tris')
        return e

    def _cloth(self, c, F):
        pk = self.pk; P = c['P'].reshape(-1, 3); R, Cn = c['P'].shape[:2]
        j, w = top4(c['W'].reshape(-1, c['W'].shape[-1]))
        bt = topo.body_topo(); C = F.V[bt.vid[cage()]]
        Q = c['fit'](P) if 'fit' in c else P
        bi, bw = bind(Q, C, 4, 0.02, cKDTree(C).query(Q)[0] * 0.5)
        o = {k: v for k, v in c.items() if k not in ('P', 'W', 'fit', 'pin', 'free')}
        o.update(rows=R, cols=Cn, P=pk.add(P, 'f4'), j=pk.add(j, 'u1'), w=pk.add(w, 'u1'), bi=pk.add(bi, 'u2'), bw=pk.add(bw, 'u1'),
                 free=pk.add(np.round(np.clip(np.broadcast_to(c['free'], (R, Cn)), 0, 1) * 255), 'u1'))
        return o

    def _credit(self, g):
        for c in ([g.meta['credit']] if 'credit' in g.meta else []) + g.meta.get('credits', []): self.credits[c[0]] = c

    def save(self, path='wear.bin'):
        return self.pk.save(path)


def vertex_ao(g, F, others=None):
    N = g.N
    b = F.b; occ_T = F.mT
    V = np.concatenate([g.V, F.mV]); T = np.concatenate([g.T, occ_T + len(g.V)])
    ao = ao_points(g.V, N, V, T, 40, 0.15, 768, 0.004)
    return np.clip(smooth(ao, g.A, 1) * 1.1, 0.15, 1)


def head_bind(P):
    ht = topo.head_topo(); C = gnm.head().V[ht.vid[head_cage()]]
    d0 = cKDTree(C).query(P)[0]
    return bind(P, C, 4, 0.015, d0 * 0.7)


def pack_hair(wp, name, hm, cloth=None, cuv=None, cw=None, W=None, **meta):
    """hm: finished HairMesh in template head space."""
    pk = wp.pk; n = len(hm.V)
    # LODs: drop a share of the cards, keeping the underlayer and inner layers longest
    rng = np.random.default_rng(1); nc = hm.card.max() + 1
    lay = np.zeros(max(nc, 1)); 
    if nc: lay[hm.card[hm.card >= 0]] = hm.layer[hm.card >= 0]
    score = rng.random(max(nc, 1)) + lay * 0.15
    rank = np.argsort(np.argsort(score)) / max(nc, 1)
    tc = hm.card[hm.T[:, 0]]
    L = [hm.T]
    for keep in (0.5, 0.22):
        m = (tc < 0) | (rank[np.maximum(tc, 0)] < keep); L.append(hm.T[m])
    e = dict(kind='hair', space='head', n=n, pos=pk.add(np.round(hm.V / QS), 'i2', 3), dup=pk.add(np.zeros(0), 'u2', 1),
             uv=pk.add(np.round(np.clip(hm.UV, 0, 1) * 65535), 'u2', 2), lods=[pk.add(t, 'u2', 1) for t in L])
    e['tan'] = pk.add(np.round(np.concatenate([norm(hm.tan), norm(hm.nrm)], 1) * 127), 'i1')
    e['hair'] = pk.add(np.round(np.clip(hm.att, 0, 1) * 255), 'u1')
    bi, bw = head_bind(hm.V); e['bi'] = pk.add(bi, 'u2', 4); e['bw'] = pk.add(bw, 'u1')
    if W is not None:
        j, w = top4(W); e['j'] = pk.add(j, 'u1'); e['w'] = pk.add(w, 'u1')
    if cloth is not None:
        P = cloth['P'].reshape(-1, 3); R, C = cloth['P'].shape[:2]
        Wc = cloth.get('W'); 
        if Wc is None: Wc = np.zeros((len(P), NBONE)); Wc[:, BI['head']] = 1
        j, w = top4(Wc.reshape(-1, NBONE)); ci, cwt = head_bind(P)
        o = {k: v for k, v in cloth.items() if k not in ('P', 'W', 'free')}
        o.update(rows=R, cols=C, P=pk.add(P, 'f4'), j=pk.add(j, 'u1'), w=pk.add(w, 'u1'), bi=pk.add(ci, 'u2'), bw=pk.add(cwt, 'u1'),
                 free=pk.add(np.round(np.clip(np.broadcast_to(cloth['free'], (R, C)), 0, 1) * 255), 'u1'))
        e['cloth'] = o; e['cw'] = pk.add(np.round(np.clip(cw, 0, 1) * 255), 'u1'); e['cuv'] = pk.add(np.round(np.clip(cuv, 0, 1) * 65535), 'u2', 2)
    e.update(meta); pk.meta['items'][name] = e
    print(f'  hair {name}: {len(hm.T)} tris')


def pack_rigid(wp, name, g, F=None, map=None, bone='head', **meta):
    """Head-space accessory (hats, earpieces)."""
    pk = wp.pk
    if g.W is None: g.W = np.zeros((len(g.V), NBONE)); g.W[:, BI[bone]] = 1
    if 'ao' not in g.va: g.va['ao'] = np.ones(len(g.V))
    e, vid, _ = wp._mesh(g, (0.5, 0.2), min_tris=(200, 60))
    j, w = top4(g.W[vid]); e['j'] = pk.add(j, 'u1'); e['w'] = pk.add(w, 'u1')
    e['ao'] = pk.add(np.round(np.clip(g.va['ao'][vid], 0, 1) * 255), 'u1')
    bi, bw = head_bind(g.V[vid]); e['bi'] = pk.add(bi, 'u2', 4); e['bw'] = pk.add(bw, 'u1')
    e.update(kind='wear', space='head', uvm=round(uv_metres(g), 4), map=map, **meta)
    wp._credit(g); pk.meta['items'][name] = e
    print(f'  {name}: {len(g.T)} tris')


def hidden_feet(F, g):
    """Everything inside a pair of shoes."""
    bt = topo.body_topo(); P = F.V[bt.vid]
    top = g.V[:, 1].max()
    # lowest point of the shoe opening
    be = np.unique(boundary_edges(g.T)); ys = g.V[be, 1] if len(be) else np.array([top])
    ys = ys[ys > top * 0.5]; lim = (np.percentile(ys, 10) if len(ys) else top) - 0.02
    return ((P[:, 1] < max(lim, 0.07)) & (np.abs(P[:, 0]) < 0.3 * F.s)) | hidden_body(F, g, erode=1)
