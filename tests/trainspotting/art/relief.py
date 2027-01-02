"""Finds the exposed convex edges of every flat face, and the curvature of round ones.
The renderer uses them to clip parallax relief at silhouettes, to round arrises and to wear edges.

Per vertex: distances in metres to the convex edges lying toward -u, +u, -v and +v.
A side with no such edge is pushed FAR away. Round surfaces store (-radius, 0, 0, 0)."""
import math
import numpy as np

FAR = 1000.
NONE = (FAR, FAR, FAR, FAR)
SKIP = {'leaf', 'clear', 'glow', 'lamp', 'pane', 'glass', 'window', 'headlamp', 'paintings', 'posters', 'labels', 'lit', 'beacon', 'decal', 'decal2', 'scan', 'rug'}


def _probe(rc, Vec, p, o, n, reach):
    """What lies beyond the edge point p, going outward along o. Returns the thickness of the solid
    behind a convex edge, or 0 where the surface runs on, turns inward or simply ends."""
    e = .012
    # runs on in the same plane
    h = rc(Vec(p + o * e + n * e), Vec(-n), 2 * e)
    if h[0] is not None and h[1].dot(Vec(n)) > .9: return 0.
    # turns up toward the viewer
    h = rc(Vec(p - o * e + n * e), Vec(o), 3 * e)
    if h[0] is not None: return 0.
    h = rc(Vec(p + o * .03 - n * .002), Vec(n), .05)
    if h[0] is not None: return 0.
    # falls away: look back under the face for the side of the solid
    for d in (.006, .025, .05):
        h = rc(Vec(p + o * .04 - n * d), Vec(-o), .04 + .06)
        if h[0] is not None:
            if h[1].dot(Vec(o)) < .3: return 0.
            # how deep the solid goes just inside the edge
            q = p - o * min(.03, reach * .5) - n * .001
            b = rc(Vec(q), Vec(-n), .5)
            return b[3] if b[0] is not None else .5
    return 0.


def _rect(v, n, uv, t):
    """Frame of a flat rectangular piece: origin, unit axes along u and v, normal, extents."""
    P = v[t]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ar = np.linalg.norm(fn, axis=1)
    tot = ar.sum()
    if tot < 1e-7: return None
    N = fn.sum(0); ln = np.linalg.norm(N)
    if ln < tot * .995: return 'round'
    N /= ln
    i = int(ar.argmax()); a, b, c = P[i]; ua, ub, uc = uv[t[i]]
    E = np.stack([b - a, c - a]); D = np.stack([ub - ua, uc - ua])
    if abs(np.linalg.det(D)) < 1e-12: return None
    TB = np.linalg.solve(D, E)
    T = TB[0] - N * (TB[0] @ N); B = TB[1] - N * (TB[1] @ N)
    lt, lb = np.linalg.norm(T), np.linalg.norm(B)
    if lt < 1e-9 or lb < 1e-9: return None
    T /= lt; B /= lb
    if abs(T @ B) > .05: return None
    used = np.unique(t); Q = v[used] - a
    s, r = Q @ T, Q @ B
    s0, s1, r0, r1 = s.min(), s.max(), r.min(), r.max()
    if (s1 - s0) * (r1 - r0) > tot * .5 * 1.03: return None
    # the mapping must be the same across the piece
    pred = (np.stack([s, r], 1) / [lt, lb]) + ua
    if np.abs(pred - uv[used]).max() > .02 * max(1, np.abs(pred - ua).max()): return None
    return a, T, B, N, s0, s1, r0, r1


def _radius(v, n, t):
    """Mean radius of curvature of a round piece, positive when convex."""
    i, j = t[:, 0], t[:, 1]; k = t[:, 2]
    i, j = np.concatenate([i, j]), np.concatenate([j, k])
    dp = v[j] - v[i]; dn = n[j] - n[i]; L2 = (dp * dp).sum(1)
    ok = L2 > 1e-10
    if not ok.any(): return 0.
    c = (dp[ok] * dn[ok]).sum(1) / L2[ok]
    c = c[np.abs(c) > .05]
    if len(c) < 4: return 0.
    m = np.median(c)
    return 1 / m if m > .05 else 0.


def analyse(groups, bvh, Vec, soft=None, limit=.12, bounds=None):
    """groups: {mat: [(v, n, uv, c, t), ...]}. Returns {mat: (edge[N,4], depth[N])} aligned with the concatenated pieces.
    depth is how far relief may be carved; negative where the edges are chamfered and must not be clipped."""
    out = {}; rc = bvh.ray_cast if bvh else None; soft = soft or {}
    for mat, L in groups.items():
        E, Dp = [], []
        for pi, (v, n, uv, c, t) in enumerate(L):
            e = np.tile(np.array(NONE), (len(v), 1)); dp = np.full(len(v), limit)
            E.append(e); Dp.append(dp)
            if mat in SKIP or rc is None or not len(t): continue
            if bounds is not None and not (bounds[0] - 15 < v[0, 0] < bounds[2] + 15 and bounds[1] - 15 < v[0, 2] < bounds[3] + 15): continue
            sf = soft.get((mat, pi), 0)
            if sf == 2: e[:] = (.005, .3, .3, .3); dp[:] = -.001; continue
            R = _rect(v, n, uv, t)
            if isinstance(R, str):
                rad = _radius(v, n, t)
                if rad > 0: e[:] = (-rad, 0, 0, 0); dp[:] = min(limit, rad * .2)
                continue
            if R is None: continue
            a, T, B, N, s0, s1, r0, r1 = R
            w, h = s1 - s0, r1 - r0
            if min(w, h) < (.008 if bounds is None else .04): dp[:] = .002; continue
            at = lambda s, r: a + T * s + B * r
            sides = ((lambda f: at(s0, r0 + h * f), -T, h, w), (lambda f: at(s1, r0 + h * f), T, h, w),
                     (lambda f: at(s0 + w * f, r0), -B, w, h), (lambda f: at(s0 + w * f, r1), B, w, h))
            Q = v - a; s, r = Q @ T, Q @ B
            dist = (s - s0, s1 - s, r - r0, r1 - r)
            deep = min(limit, .3 * min(w, h))
            for k, (f, o, ln, reach) in enumerate(sides):
                th = _probe(rc, Vec, f(.5), o, N, reach)
                if not th: continue
                if ln > .3:
                    for q in (.08, .92) if ln < 6 else (.03, .3, .7, .97):
                        t2 = _probe(rc, Vec, f(q), o, N, reach)
                        if not t2: th = 0; break
                        th = min(th, t2)
                if not th: continue
                e[:, k] = dist[k]; deep = min(deep, .4 * th)
            dp[:] = -max(deep, .001) if sf else deep
        out[mat] = (np.concatenate(E), np.concatenate(Dp))
    return out
