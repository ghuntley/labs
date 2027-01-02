# The one mesh every principal head shares: skin cut off at the neck, eyeballs, teeth and tongue, and lashes.
import functools
import numpy as np
from hk import *
import gnmh as gnm, lids, lashes

CUT = 0.168          # template height at which the neck ends
SKIN, EYE, MOUTH, LASH = 0, 1, 2, 3


def cutline(P):
    """Height above the cut, in template space. The cut dips a little at the front."""
    return P[..., 1] - (CUT - 0.08 * (P[..., 2] - 0.02))


def eyeball(seg=28, rings=12):
    """Front of a unit eyeball with a slight bulge over the cornea."""
    V = [[0, 0, 1.0]]; T = []
    for r in range(1, rings + 1):
        a = (r / rings) ** 1.3 * 1.75
        for s in range(seg):
            t = s / seg * 2 * np.pi; V.append([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)])
    for s in range(seg): T.append([0, 1 + s, 1 + (s + 1) % seg])
    for r in range(rings - 1):
        for s in range(seg):
            a, b = 1 + r * seg + s, 1 + r * seg + (s + 1) % seg
            T += [[a, a + seg, b + seg], [a, b + seg, b]]
    V = np.array(V)
    bulge = 1 + 0.07 * ss(0.5, 0.0, np.hypot(V[:, 0], V[:, 1])) * (V[:, 2] > 0)
    return V * bulge[:, None], np.array(T)


@functools.lru_cache(None)
def topo():
    def make():
        H = gnm.head(); V = H.V; X = gnm.xr()
        S = [X.xr(d) for d in ({'jaw_drop': .6}, {'lip_corner_puller': 1, 'cheek_raiser': .6}, {'lip_pucker': 1}, {'upper_lid_raiser': 1, 'outer_brow_raiser': 1})]
        # ---- skin
        k = H.faces(H.g('skin')); T = H.T[k]; U = gnm.head_uv()
        keep = (cutline(V[T]) > 0).all(1)
        # the sockets deep behind the eyeballs are never seen
        T, U = T[keep], U[keep]
        lab = components(T, len(V)); big = np.bincount(lab[T[:, 0]]).argmax(); keep = lab[T[:, 0]] == big
        T, U = T[keep], U[keep]
        src, uv, TT = split_uv(T, U)
        # keep detail where the face moves and on its outline
        attr = np.concatenate([d[src] for d in S], 1)
        lock = np.zeros(len(src), bool)
        for sg in (1, -1):
            for r in lids.margins(sg): lock |= np.isin(src, r)
        # every level of detail ends on the same ring, where the yoke of each body begins
        edge = loops(T)[0]; lock |= np.isin(src, edge)
        hi = simplify(V[src], TT, 13000, attr, [1.0] * 12, lock)
        lo = simplify(V[src], hi, 4200, attr, [1.0] * 12, lock)
        # ---- mouth
        k1 = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); k2 = H.faces(H.g('tongue'))
        MT = np.concatenate([H.T[k1], H.T[k2]]); MU = np.concatenate([H.TUV[k1] * [1, .75] + [0, .25], H.TUV[k2] * [.5, .25]])
        # back teeth stay hidden
        vis = (V[MT][..., 2] > 0.088).all(1) | np.r_[np.zeros(k1.sum(), bool), np.ones(k2.sum(), bool)]
        msrc, muv, MTT = split_uv(MT[vis], MU[vis])
        mhi = simplify(V[msrc], MTT, 2600); mlo = simplify(V[msrc], mhi, 700)
        # ---- assemble
        parts = []
        def add(src, uv, hi, lo, kind, extra=None):
            u, _ = submesh(np.r_[hi, lo]); rm = -np.ones(len(src), int); rm[u] = np.arange(len(u))
            parts.append(dict(src=src[u], uv=uv[u], hi=rm[hi], lo=rm[lo], kind=np.full(len(u), kind), x=np.zeros((len(u), 3)) if extra is None else extra[u]))
        add(src, uv, hi, lo, SKIN)
        E, ET = eyeball(); E2, ET2 = eyeball(14, 6)
        for sg in (1, -1):
            e = np.r_[E, E2]; add(np.full(len(e), -1 if sg > 0 else -2), np.zeros((len(e), 2)), ET, ET2 + len(E), EYE, e)
        add(msrc, muv, mhi, mlo, MOUTH)
        anc, _, luv, LT, lk = lashes.build()
        add(anc, luv, LT, np.zeros((0, 3), int), LASH, np.c_[np.arange(len(anc)), lk, np.zeros(len(anc))])
        out = {k: np.concatenate([p[k] for p in parts]) for k in ('src', 'uv', 'kind', 'x')}
        off = np.cumsum([0] + [len(p['src']) for p in parts])
        out['hi'] = np.concatenate([p['hi'] + o for p, o in zip(parts, off)]); out['lo'] = np.concatenate([p['lo'] + o for p, o in zip(parts, off)])
        out['nhi'] = sum(len(p['hi']) for p in parts[:-1]); out['nlo'] = len(out['lo'])
        out['edge'] = edge
        return out
    return cached('topo3', make)
