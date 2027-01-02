"""Signed-distance sculpting for organic creatures. Each primitive carries a bone for skinning."""
import numpy as np
from skimage import measure
from geo import norm


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


class Sculpt:
    def __init__(s): s.ops = []

    def _add(s, f, lo, hi, k, bone, sub=False, tag=None):
        s.ops.append(dict(f=f, lo=np.asarray(lo, float), hi=np.asarray(hi, float), k=k, bone=bone, sub=sub, tag=tag)); return s

    def ball(s, c, r, k=0.05, bone=None, rot=None, sub=False, tag=None):
        c = np.asarray(c, float); r = np.broadcast_to(np.asarray(r, float), 3).copy(); R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = (p - c) @ R
            k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
        e = r.max(); return s._add(f, c - e, c + e, k, bone, sub, tag)

    def limb(s, a, b, ra, rb, k=0.05, bone=None, sub=False, tag=None, squash=None):
        a = np.asarray(a, float); b = np.asarray(b, float); ba = b - a; L2 = ba @ ba
        def f(p):
            q = p - a; h = np.clip((q @ ba) / L2, 0, 1); d = q - h[..., None] * ba
            if squash is not None: d = d * np.asarray(squash)
            return np.linalg.norm(d, axis=-1) - (ra + (rb - ra) * h)
        e = max(ra, rb); return s._add(f, np.minimum(a, b) - e, np.maximum(a, b) + e, k, bone, sub, tag)

    def box(s, c, half, rad=0.02, k=0.02, bone=None, rot=None, sub=False, tag=None):
        c = np.asarray(c, float); h = np.asarray(half, float) - rad; R = np.eye(3) if rot is None else np.asarray(rot)
        def f(p):
            q = np.abs((p - c) @ R) - h
            return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - rad
        e = np.linalg.norm(h) + rad; return s._add(f, c - e, c + e, k, bone, sub, tag)

    def chain(s, pts, radii, k=0.03, bones=None, tag=None):
        for i in range(len(pts) - 1):
            s.limb(pts[i], pts[i + 1], radii[i], radii[i + 1], k, bones[min(i, len(bones) - 1)] if isinstance(bones, (list, tuple)) else bones, tag=tag)
        return s

    def mirror(s, fn):
        for sg, sd in ((1, 'L'), (-1, 'R')): fn(sg, sd)
        return s

    def field(s, p):
        d = np.full(p.shape[:-1], 1e3)
        for o in s.ops:
            e = o['f'](p); d = -smin(-d, e, o['k']) if o['sub'] else smin(d, e, o['k'])
        return d

    def mesh(s, cell, disp=None, pad=0.05):
        lo = np.min([o['lo'] for o in s.ops if not o['sub']], 0) - pad; hi = np.max([o['hi'] for o in s.ops if not o['sub']], 0) + pad
        n = np.ceil((hi - lo) / cell).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]
        D = np.full(n, 1e3, np.float32)
        for o in s.ops:
            m = o['k'] * 1.5 + cell * 3 + 0.02
            i0 = np.clip(((o['lo'] - m - lo) / cell).astype(int), 0, n); i1 = np.clip(((o['hi'] + m - lo) / cell).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(a, b) for a, b in zip(i0, i1))
            P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1)
            e = o['f'](P).astype(np.float32)
            D[sl] = -smin(-D[sl], e, o['k']) if o['sub'] else smin(D[sl], e, o['k'])
        if disp is not None:
            near = np.abs(D) < cell * 6
            ii = np.argwhere(near); P = lo + ii * cell; D[near] += disp(P)
        D[0], D[-1], D[:, 0], D[:, -1], D[:, :, 0], D[:, :, -1] = 1, 1, 1, 1, 1, 1
        v, t, _, _ = measure.marching_cubes(D, 0.0, spacing=(cell,) * 3)
        v = v + lo; t = t.astype(np.int64)
        # orient outward
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = v[t].mean(1)
        smp = np.arange(0, len(t), max(1, len(t) // 500))
        if (s.field(c[smp] + norm(fn[smp]) * cell) - s.field(c[smp] - norm(fn[smp]) * cell)).mean() < 0: t = t[:, ::-1]
        return v, t

    def weights(s, v, bones, soft=0.04):
        bi = {b: i for i, b in enumerate(bones)}
        ops = [o for o in s.ops if o['bone'] is not None and not o['sub']]
        D = np.stack([o['f'](v) for o in ops], 1)
        W = np.zeros((len(v), len(bones)))
        E = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        for j, o in enumerate(ops): W[:, bi[o['bone']]] += E[:, j]
        return W / W.sum(1, keepdims=True)

    def tagw(s, v, tag, soft=0.02):
        ops = [o for o in s.ops if not o['sub']]
        D = np.stack([o['f'](v) for o in ops], 1); E = np.exp(-(D - D.min(1, keepdims=True)) / soft)
        m = np.array([o['tag'] == tag for o in ops]); return E[:, m].sum(1) / E.sum(1)
