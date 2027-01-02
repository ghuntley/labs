"""Per-vertex weathering masks for architecture: r edge wear, g cavity and grime, b wetness or moss, a occlusion."""
import numpy as np
import kitgeo
from . import trace, uvmap, geo
from .geo import norm


def _path_dist(P, paths):
    """0..1 closeness to walked routes."""
    out = np.zeros(len(P))
    for w in paths:
        pts = np.asarray(w['path'], float); r = w.get('width', 1.0) * 0.6
        near = np.abs(P[:, 1] - w.get('y', 0)) < 0.3
        for a, b in zip(pts[:-1], pts[1:]):
            d = b - a; t = np.clip(((P[:, [0, 2]] - a) @ d) / max(d @ d, 1e-9), 0, 1)
            dist = np.linalg.norm(P[:, [0, 2]] - (a + t[:, None] * d), axis=1)
            out = np.maximum(out, np.where(near, np.clip(1 - dist / r, 0, 1) ** 0.7, 0))
    return out


def _split(m, maxlen):
    names = [k for k in m.a if k != 'pos']; out = []
    for (mid, p), I in zip(m.materials, m.split()):
        if not len(I): continue
        u, inv = np.unique(I, return_inverse=True)
        P, at, J = uvmap.tessellate_strips(m.pos[u], [m.a[k][u] for k in names], inv.reshape(-1, 3), maxlen)
        d = {k: (np.round(v).astype(np.uint8) if m.a[k].dtype == np.uint8 else v) for k, v in zip(names, at)}; d['nrm'] = norm(d['nrm'])
        out.append(kitgeo.Mesh(P, J, material=mid, params=p, **d))
    return kitgeo.merge(out)


def apply(meshes, paths=(), ground=0.0, cell=0.5, wet=0.0, occluders=(), fine=()):
    """meshes: list of kitgeo.Mesh. Returns new meshes carrying `mask`."""
    if not meshes: return meshes
    area = sum(float(m.areas().sum()) for m in meshes)
    cell = max(cell, (area / 5000) ** 0.5)
    out = [_split(m, cell * (2.5 if i in fine else 1.0)) for i, m in enumerate(meshes)]
    Ps, Is, off = [], [], 0
    for m in list(out) + list(occluders):
        Ps.append(np.asarray(m.pos, float)); Is.append(np.asarray(m.idx) + off); off += len(m)
    B = trace.plain(np.concatenate(Ps), np.concatenate(Is))
    for m in out:
        P, N = np.asarray(m.pos, float), norm(m.nrm)
        # sample a little way into each vertex's own faces so that corners stay valid
        I = np.asarray(m.idx); C = P[I].mean(1); acc = np.zeros_like(P); cnt = np.zeros(len(P))
        for k in range(3): np.add.at(acc, I[:, k], C); np.add.at(cnt, I[:, k], 1)
        inward = acc / np.maximum(cnt, 1)[:, None] - P; inward *= np.minimum(1, 0.05 / np.maximum(np.linalg.norm(inward, axis=1), 1e-6))[:, None]
        sp, sn, la, lw = uvmap.light_points(P + inward, N, cell * 0.5, 30000)
        o = B.probe(sp, sn, spp=24, ao=1.2, cav=0.35, edge=0.06, bevel=0.0, eps=0.01)
        ao = o[:, 0][la[:, 0]] * (1 - lw) + o[:, 0][la[:, 1]] * lw; cav = o[:, 1][la[:, 0]] * (1 - lw) + o[:, 1][la[:, 1]] * lw
        seg, st, cvx = uvmap.creases(P, m.idx, 30)
        edge = uvmap.edge_field(P, seg[cvx], st[cvx], 0.05) if cvx.any() else np.zeros(len(P))
        h = P[:, 1] - ground; up = np.clip(N[:, 1], 0, 1)
        reach = np.clip(1.3 - np.abs(h - 1.0), 0, 1)          # hands and feet reach this band
        wear = np.clip(edge * (0.3 + 0.6 * reach) * ao + _path_dist(P, paths) * up * 0.7, 0, 1)
        n = geo.fbm(P * 0.8, 3, 5)
        dirt = np.clip((1 - cav) * 0.7 + (1 - ao - 0.15) * 0.5 + np.clip(1 - h / 0.5, 0, 1) * 0.3 * (1 - up), 0, 1) * (0.4 + n)
        w = np.clip(wet * (0.4 + up * 0.6 + (1 - cav) * 0.5) * (n * 1.6), 0, 1)
        K = np.c_[wear, np.clip(dirt, 0, 1), w, 0.7 + 0.3 * ao]
        if 'mask' in m.a:
            old = m.a['mask'].astype(float) / (255 if m.a['mask'].dtype == np.uint8 else 1); K[:, :3] = np.maximum(K[:, :3], old[:, :3]); K[:, 3] *= old[:, 3]
        m['mask'] = (np.clip(K, 0, 1) * 255 + 0.5).astype(np.uint8)
    return out
