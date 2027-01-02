"""Serialises garments, hair and accessories into wear.bin."""
import numpy as np, json, os
from scipy.spatial import cKDTree
from geo import *
import topo, gnm
from rig import *
from garment import G, form, uv_metres, canon_w
from scuff import scuffs

QS = 1 / 6000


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


@njit(cache=True, parallel=True)
def _cover(P, N, V, T, cand, dirs, back, reach):
    n = P.shape[0]; out = np.zeros(n)
    for i in prange(n):
        nx, ny, nz = N[i, 0], N[i, 1], N[i, 2]
        ax, ay, az = 1.0, 0.0, 0.0
        if abs(nx) >= 0.8: ax, ay = 0.0, 1.0
        tx, ty, tz = ny*az-nz*ay, nz*ax-nx*az, nx*ay-ny*ax
        l = (tx*tx+ty*ty+tz*tz)**0.5; tx/=l; ty/=l; tz/=l
        bx, by, bz = ny*tz-nz*ty, nz*tx-nx*tz, nx*ty-ny*tx
        hit = 0.0
        for k in range(dirs.shape[0]):
            u, v, w = dirs[k, 0], dirs[k, 1], dirs[k, 2]
            dx = tx*u+bx*v+nx*w; dy = ty*u+by*v+ny*w; dz = tz*u+bz*v+nz*w
            ox = P[i,0]-nx*back; oy = P[i,1]-ny*back; oz = P[i,2]-nz*back
            for c in range(cand.shape[1]):
                t = cand[i, c]
                if t < 0: break
                a = T[t,0]; b = T[t,1]; cc = T[t,2]
                e1x=V[b,0]-V[a,0]; e1y=V[b,1]-V[a,1]; e1z=V[b,2]-V[a,2]
                e2x=V[cc,0]-V[a,0]; e2y=V[cc,1]-V[a,1]; e2z=V[cc,2]-V[a,2]
                px=dy*e2z-dz*e2y; py=dz*e2x-dx*e2z; pz=dx*e2y-dy*e2x
                det=e1x*px+e1y*py+e1z*pz
                if abs(det)<1e-14: continue
                inv=1.0/det
                sx=ox-V[a,0]; sy=oy-V[a,1]; sz=oz-V[a,2]
                uu=(sx*px+sy*py+sz*pz)*inv
                if uu<0 or uu>1: continue
                qx=sy*e1z-sz*e1y; qy=sz*e1x-sx*e1z; qz=sx*e1y-sy*e1x
                vv=(dx*qx+dy*qy+dz*qz)*inv
                if vv<0 or uu+vv>1: continue
                d=(e2x*qx+e2y*qy+e2z*qz)*inv
                if d>0 and d<reach+back:
                    hit+=1; break
        out[i]=hit/dirs.shape[0]
    return out


def coverage(P, N, V, T, reach=0.09, back=0.015):
    """Share of short rays leaving each point that meet the mesh (V, T)."""
    V = np.asarray(V, float); T = np.asarray(T, np.int64)
    C = V[T].mean(1); rad = min(np.linalg.norm(V[T] - C[:, None], axis=2).max(), 0.06)
    _, cand = cKDTree(C).query(P + N * reach * 0.3, k=min(200, len(T)), distance_upper_bound=reach + rad)
    cand = np.where(cand.reshape(len(P), -1) >= len(T), -1, cand.reshape(len(P), -1)).astype(np.int64)
    dirs = [(0, 0, 1)] + [(np.sin(0.6) * np.cos(a), np.sin(0.6) * np.sin(a), np.cos(0.6)) for a in np.arange(6) * np.pi / 3]
    return _cover(np.asarray(P, float), np.asarray(N, float), V, T, cand, np.array(dirs, float), back, reach)


def hidden_body(F, g, reach=0.09, erode=2, extra=None):
    """Body vertices fully covered by garment g."""
    from scipy.sparse.csgraph import connected_components
    bt = topo.body_topo(); P = F.V[bt.vid]; N = F.N[bt.vid]
    hit = coverage(P, N, g.V, g.T, reach) > 0.6
    if 'src' in g.meta and not g.meta.get('cut'):
        import mh
        from body import corr
        dl = mh.proxy(g.meta['src'])['delete']
        if len(dl):
            m = np.zeros(len(F.b.M.v), bool); m[dl] = True
            hit |= m[corr()['tri'][bt.vid]].all(1)
    Ad = adjacency(bt.wtris(0), bt.nv)
    # close pinholes, then fill patches of skin shut in on every side, as under the arms
    for _ in range(3): hit = hit | (smooth(hit.astype(float), Ad, 1, 1.0) > 0.6)
    bare = ~hit; e = Ad.tocoo(); m = bare[e.row] & bare[e.col]
    nc, lab = connected_components(sparse.coo_matrix((np.ones(m.sum()), (e.row[m], e.col[m])), shape=Ad.shape), directed=False)
    size = np.bincount(lab[bare], minlength=nc)
    size[lab[np.unique(boundary_edges(bt.wtris(0)))]] = len(P)
    hit = hit | (bare & (size[lab] < 0.04 * len(P)))
    if extra is not None: hit &= extra(P)
    h = hit.astype(float)
    for _ in range(erode): h = np.minimum(h, (smooth(h, Ad, 1, 1.0) > 0.999).astype(float))
    return h > 0.5


def to_wrist(F, g, end=1.97):
    """Long sleeves cut from the mannequin stop short of the wrist; draw their forearms down to it."""
    if 'src' in g.meta or g.W is None: return g
    C = F.coords(g.V, canon_w(g.W)); arm = (C['arm'] > 0.5) & (C['ra'] < 0.12 * F.s)
    if arm.sum() < 20: return g
    top = np.percentile(C['ta'][arm], 99.5)
    if not 1.7 < top < end - 0.03: return g
    g = g.copy(); t0 = 1.2
    for s, sg in (('L', 1), ('R', -1)):
        e, w = F.J['foreArm' + s], F.J['hand' + s]; ax = w - e
        m = arm & (g.V[:, 0] * sg > 0) & (C['ta'] > t0)
        t = C['ta'][m]; t2 = t0 + (np.minimum(t, top) - t0) * (end - t0) / (top - t0) + np.maximum(t - top, 0)
        g.V[m] += (t2 - t)[:, None] * ax
        # cuffs follow the twist of the wrist
        k = ss(1.5, 2.0, t2)[:, None] * 0.7; W = g.W[m].astype(float); tw = np.zeros_like(W); tw[:, BI['faTwist2' + s]] = 1
        g.W[m] = (W * (1 - k) + tw * k).astype(g.W.dtype)
    m = arm & (C['ta'] > 1.5)
    g.V[m] = F.S.push_out(g.V[m], 0.006)
    return g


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
        # order vertices by first use so neighbours sit together
        flat = TT.ravel(); _, fi = np.unique(flat, return_index=True); rorder = flat[np.sort(fi)]
        _, fs = np.unique(src[rorder], return_index=True); isf = np.zeros(len(rorder), bool); isf[fs] = True
        order = np.concatenate([rorder[isf], rorder[~isf]]); rm = np.empty(len(src), int); rm[order] = np.arange(len(src))
        src, uv, slot, TT = src[order], uv[order], slot[order], rm[TT]
        vid = src[:isf.sum()]; loc = np.full(len(g.V), -1); loc[vid] = np.arange(len(vid))
        L = [TT]
        for f, mn in zip(lods, min_tris):
            tgt = int(max(mn, len(TT) * f))
            if g.meta.get('nolod') or tgt >= len(TT) * 0.9: L.append(None); continue
            t2 = simplify(g.V[src], TT, tgt, uv, [0.3, 0.3], flags=g.meta.get('lodflags', ['Permissive'] if f < 0.2 else []))
            L.append(t2 if len(t2) else None)
        e = dict(n=len(vid), pos=pk.add(np.round(g.V[vid] / QS), 'i2', 3), dup=pk.add(loc[src[len(vid):]], 'u2', 1),
                 uv=pk.mesh(np.round(np.clip(uv, 0, 1) * 16383) * 4, 'u2', 2), lods=[pk.mesh(t, 'u2', 1, True) if t is not None else 0 for t in L])
        if slot.any(): e['slot'] = pk.add(slot, 'u1', 1)
        return e, vid, loc[src]

    def _skin(self, e, W):
        j, w = top4(W); w = w.astype(int) // 4 * 4; w[:, 0] = 255 - w[:, 1:].sum(1); j = j.copy(); j[w == 0] = 0
        e['j'] = self.pk.mesh(j, 'u1', 4); e['w'] = self.pk.mesh(w, 'u1', 4)

    def wear(self, name, g, F, map=None, hide=None, cloth=None, lods=(0.4, 0.12), **meta):
        pk = self.pk
        assert g.W is not None, name
        if 'ao' not in g.va: g.va['ao'] = vertex_ao(g, F)
        e, vid, _ = self._mesh(g, lods)
        if cloth is not None:
            cw = g.va['cw'][vid]; cu, cv = g.va['cu'][vid], g.va['cv'][vid]
            e['cloth'] = self._cloth(cloth)
            e['cw'] = pk.add(np.round(np.clip(cw, 0, 1) * 255), 'u1'); e['cuv'] = pk.mesh(np.round(np.clip(np.stack([cu, cv], 1), 0, 1) * 4095) * 16, 'u2', 2)
        self._skin(e, g.W[vid])
        e['ao'] = pk.add(np.round(np.clip(g.va['ao'][vid], 0, 1) * 63) * 4, 'u1')
        e['scuff'] = pk.add(pack_scuff(scuffs(g, F)[vid]), 'u1')
        if hide is None: hide = hidden_body(F, g)
        if hide is not False and np.any(hide): e['hide'] = pk.add(np.packbits(hide), 'u1')
        if g.meta.get('cmap'): e['cmap'] = g.meta['cmap']
        e.update(kind='wear', ref=F.name, uvm=round(uv_metres(g), 4), map=map, **meta)
        self._credit(g); pk.meta['items'][name] = e
        print(f'  {name}: {len(g.T)} tris')
        return e

    def _cloth(self, c):
        pk = self.pk; P = c['P'].reshape(-1, 3); R, Cn = c['P'].shape[:2]
        W = c.get('W')
        if W is None: W = np.zeros((len(P), NBONE)); W[:, BI['head']] = 1
        j, w = top4(W.reshape(-1, NBONE))
        o = {k: v for k, v in c.items() if k not in ('P', 'W', 'fit', 'pin', 'free')}
        o.update(rows=R, cols=Cn, P=pk.add(P, 'f4'), j=pk.add(j, 'u1'), w=pk.add(w, 'u1'),
                 free=pk.add(np.round(np.clip(np.broadcast_to(c['free'], (R, Cn)), 0, 1) * 255), 'u1'))
        return o

    def _credit(self, g):
        for c in ([g.meta['credit']] if 'credit' in g.meta else []) + g.meta.get('credits', []): self.credits[c[0]] = c

    def save(self, path='wear.bin'):
        return self.pk.save(path)


def pack_scuff(m):
    """Edge wear in the high four bits, rubbing in the low four."""
    q = np.round(np.clip(m, 0, 1) * 15).astype(int)
    return q[:, 0] * 16 + q[:, 1]


def vertex_ao(g, F, others=None, bare=None):
    """bare(P): mask of body points that cast no occlusion, for cloth drawn in under the hidden skin."""
    N = g.N
    b = F.b; occ_T = F.mT
    if bare is not None: occ_T = occ_T[~bare(F.mV)[occ_T].any(1)]
    V = np.concatenate([g.V, F.mV]); T = np.concatenate([g.T, occ_T + len(g.V)])
    ao = ao_points(g.V, N, V, T, 40, 0.15, 768, 0.004)
    return np.clip(smooth(ao, g.A, 1) * 1.1, 0.15, 1)


def pack_hair(wp, name, hm, cloth=None, credit=None, tiles=None, **meta):
    """hm: finished HairMesh in template head space. Cards are stored as centre lines and expanded at runtime."""
    from hair import TILES
    pk = wp.pk; names = list(TILES); pk.meta['tiles'] = [TILES[t] for t in names]
    HQ = 1 / 20000
    e = dict(kind='hair', space='head', hq=HQ)
    if tiles: e['tiles'] = r4(tiles, 4)
    C = hm.cards
    if C:
        hdr = np.array([[len(c['p']), c['tile'] if tiles else names.index(c['tile']), c['cols'], c['layer'], round(c['rnd'] * 255), round(c['bend'] * 255), round(c['a0'] * 255), round(c['fade'] * 255)] for c in C])
        e['cards'] = pk.mesh(hdr, 'u1', 8)
        P = np.concatenate([c['p'] for c in C]); N = np.concatenate([norm(c['n']) for c in C])
        e['cp'] = pk.add(np.round(P / HQ), 'i2', 3)
        wd = np.concatenate([c['w'] for c in C]); tn = np.concatenate([c['t'] for c in C])
        e['cn'] = pk.mesh(np.stack([np.round(N[:, 0] * 60) + 64, np.round(N[:, 1] * 60) + 64, np.round(N[:, 2] * 60) + 64, np.clip(np.round(wd / 0.0004), 0, 255)], 1), 'u1', 4)
        if tn.any(): e['ct'] = pk.add(np.round(np.clip(tn, 0, 1) * 255), 'u1')
    if hm.shells:
        V, T, UV, tan, N, att = hm.shells
        e['sh'] = dict(pos=pk.add(np.round(V / HQ), 'i2', 3), uv=pk.mesh(np.round(np.clip(UV, 0, 1) * 16383) * 4, 'u2', 2), tri=pk.mesh(T, 'u2', 1, True),
                       tan=pk.mesh(np.concatenate([np.round(norm(tan) * 60) * 2, np.round(norm(N) * 60) * 2, np.zeros((len(V), 2))], 1), 'i1', 8),
                       att=pk.mesh(np.round(np.clip(att, 0, 1) * 255), 'u1', 4))
        if getattr(hm, 'lods', None): e['sh']['lods'] = [pk.mesh(t, 'u2', 1, True) for t in hm.lods]
    if getattr(hm, 'scalp', None) is not None:
        s = np.asarray(hm.scalp); hv = gnm.head().V[topo.head_topo().vid]
        if len(s) < len(hv): s = np.concatenate([s, s[cKDTree(hv[:len(s)]).query(hv[len(s):])[1]]])  # baked before the head gained vertices
        e['scalp'] = pk.add(np.round(np.clip(s, 0, 1) * 15) * 17, 'u1', 1)
    if cloth is not None: e['cloth'] = wp._cloth(cloth)
    if credit: wp.credits[credit[0]] = credit
    e.update(meta); pk.meta['items'][name] = e
    print(f'  hair {name}: {sum((len(c["p"]) - 1) * (c["cols"] - 1) * 2 for c in C) + (len(hm.shells[1]) if hm.shells else 0)} tris')


def pack_rigid(wp, name, g, F=None, map=None, bone='head', **meta):
    """Head-space accessory (hats, earpieces)."""
    pk = wp.pk
    if g.W is None: g.W = np.zeros((len(g.V), NBONE)); g.W[:, BI[bone]] = 1
    if 'ao' not in g.va: g.va['ao'] = np.ones(len(g.V))
    e, vid, _ = wp._mesh(g, (0.5, 0.2), min_tris=(200, 60))
    wp._skin(e, g.W[vid])
    e['ao'] = pk.add(np.round(np.clip(g.va['ao'][vid], 0, 1) * 255), 'u1')
    e['scuff'] = pk.add(pack_scuff(scuffs(g)[vid]), 'u1')
    if g.meta.get('cmap'): e['cmap'] = g.meta['cmap']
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
