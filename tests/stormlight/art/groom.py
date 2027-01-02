"""Locks of hair laid densely over a fitted style, following its own flow."""
import numpy as np
from scipy.spatial import cKDTree
from kit import norm, sstep, join


def clothe(sc, m, n=260, length=0.2, width=0.02, seed=1, lift=0.006, wave=0.004, tail=3, segs=9):
    """Covers a style with layers of locks. The style beneath is darkened so gaps read as depth."""
    import hair
    C = hair.Cards(sc, seed); r = C.r; u = sc.u
    ok = m.cover[m.t].min(1) > 0.5; t = m.t[ok]
    solid = np.where(m.cover > 0.4)[0]; V, N, T = m.v[solid], m.n[solid], m.a['tan'][solid]; tree = cKDTree(V)
    steps = 16
    for L, (cnt, lf, w, kinds, ao) in enumerate(((n // 2, 0.4, 1.3, ('sheet', 'lock', 'dense'), 0.75), (n, 0.8, 1.0, ('wave', 'lock', 'mid', 'mid2'), 0.95), (n // 3, 1.2, 0.75, ('thin', 'mid2', 'wave'), 1.05), (n // 10, 1.6, 0.7, ('wisp', 'fly'), 1.05))):
        k, b = hair.sample(t, m.v, cnt, r); p = hair.at(m.v, t, k, b); d = norm(hair.at(m.a['tan'], t, k, b))
        d = np.where(d[:, 1:2] > 0.3, -d, d)
        # near the brow, comb away from the middle of the face
        Q0 = sc.rel(p); fr = (Q0[:, 2] > 0.03) & (np.abs(d[:, 0]) > 0.2); d[fr, 0] = np.abs(d[fr, 0]) * np.sign(Q0[fr, 0] + 1e-6)
        ln = (length * u * r.uniform(0.6, 1.3, cnt) / steps)[:, None]; off = (lift * lf * u * r.uniform(0.6, 1.4, cnt))[:, None]
        P = np.zeros((cnt, steps + 1, 3)); P[:, 0] = p; left = np.full(cnt, tail + r.integers(0, 3, cnt)); end = np.full(cnt, steps); gone = np.zeros(cnt, bool)
        for s in range(1, steps + 1):
            _, i = tree.query(p, 4); g = T[i]; g = (g * np.where((g * d[:, None]).sum(2) < 0, -1, 1)[..., None]).mean(1)
            low = sstep(sc.h.eye[1], sc.h.chin, p[:, 1])[:, None]
            d = norm(d + norm(g) * 0.6 * ~gone[:, None] + np.array([0, -1.0, 0]) * (0.1 + 0.5 * low + gone[:, None]))
            q = p + d * ln
            dist, i = tree.query(q); o = N[i]
            gone |= dist > 0.018 * u
            hgt = ((q - V[i]) * o).sum(1, keepdims=True)
            q = np.where(gone[:, None], q, q + o * (off * sstep(0, 0.3, s / steps) - hgt) * 0.6)
            q = sc.push(q, 0.004)
            left[gone] -= 1; Q = sc.rel(q); face = (np.abs(Q[:, 0]) < 0.06) & (Q[:, 2] > 0.04) & (Q[:, 1] < 0.075)
            end[(end == steps) & ((left <= 0) | face)] = np.maximum(s - 1, 1)
            d = norm(q - p); p = q; P[:, s] = p
        P = hair.smooth_path(P, 3)
        for j in range(cnt):
            if end[j] < 5: continue
            g = P[j, :end[j] + 1]; tt = np.linspace(0, 1, len(g))[:, None]; o = sc.outward(g); S = norm(np.cross(norm(np.gradient(g, axis=0)), o))
            ph = g[0, 0] * 60 + g[0, 2] * 40 + r.normal(0, 0.6)
            g = g + S * np.sin(g[:, 1:2] * 70 + ph) * wave * u * sstep(sc.h.eye[1], sc.h.chin, g[:, 1:2]) * sstep(0, 0.3, tt)
            C.add(g, width * w * u * r.uniform(0.8, 1.25), kinds, ao * r.uniform(0.9, 1.05), segs, 0.55, 0.7, 0.2)
    c = C.mesh(); c.a['cover'] = np.ones(len(c.v)); o = 0
    for v in C.parts['v']:
        c.a['ao'][o:o + len(v)] *= np.repeat(np.linspace(0.8, 1.05, len(v) // 2), 2); o += len(v)
    base = m.copy(); base.a['ao'] = base.a['ao'] * 0.85
    out = join([base, c]); out.coarse = getattr(m, 'coarse', None); return out
