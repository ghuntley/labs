"""Position-based cloth solver used to drape garments and raise folds."""
import numpy as np
from numba import njit
from .geo import *
from .field import _tri, _grad


def edge_table(T):
    """Unique edges and, for interior edges, the two opposite vertices."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); o = np.concatenate([T[:, 2], T[:, 0], T[:, 1]])
    s = np.sort(e, 1); key = s[:, 0].astype(np.int64) * 100_000_000 + s[:, 1]
    order = np.argsort(key, kind='stable'); k = key[order]
    first = np.r_[True, k[1:] != k[:-1]]
    E = s[order[first]]
    pair = np.where(~first)[0]
    B = np.stack([o[order[pair - 1]], o[order[pair]]], 1); BE = s[order[pair]]
    return E, B, BE


def far_pairs(T, n, V, reach=3, per=4, seed=0):
    """Vertex pairs about `reach` edges apart, for long-range bending stiffness."""
    A = adjacency(T, n); R = A
    for _ in range(reach - 1): R = ((R @ A) > 0).astype(np.float32)
    near = A
    for _ in range(reach - 2): near = ((near @ A) > 0).astype(np.float32)
    R = (R - R.multiply(near)).tocoo()
    k = R.row < R.col; i, j = R.row[k], R.col[k]
    rng = np.random.default_rng(seed); o = rng.permutation(len(i)); i, j = i[o], j[o]
    o = np.argsort(i, kind='stable'); i, j = i[o], j[o]
    start = np.r_[0, np.flatnonzero(np.diff(i)) + 1]; rank = np.arange(len(i)) - np.repeat(start, np.diff(np.r_[start, len(i)]))
    k = rank < per
    return np.stack([i[k], j[k]], 1)


@njit(cache=True, fastmath=True)
def _solve(X, V, inv, E, L, K, C, pin, tgt, att, maxd, G, o, ginv, gap, fric, steps, sub, dt, grav, damp, ramp, L0, press, N0, wind, floor):
    n = X.shape[0]; h = dt / sub; P = X.copy()
    for st in range(steps):
        u = min(1.0, (st + 1) / max(ramp, 1.0))
        dm = damp if st < steps * 0.8 else damp * 4
        for _ in range(sub):
            for i in range(n):
                P[i, 0] = X[i, 0]; P[i, 1] = X[i, 1]; P[i, 2] = X[i, 2]
                if inv[i] == 0: continue
                f = max(0.0, 1 - dm * h)
                V[i, 0] = (V[i, 0] + (grav[0] + wind[0] + N0[i, 0] * press[i]) * h) * f
                V[i, 1] = (V[i, 1] + (grav[1] + wind[1] + N0[i, 1] * press[i]) * h) * f
                V[i, 2] = (V[i, 2] + (grav[2] + wind[2] + N0[i, 2] * press[i]) * h) * f
                X[i, 0] += V[i, 0] * h; X[i, 1] += V[i, 1] * h; X[i, 2] += V[i, 2] * h
                a = att[i]
                if a > 0:
                    a = min(1.0, a * h)
                    for c in range(3): X[i, c] += (tgt[i, c] - X[i, c]) * a
            for e in range(E.shape[0]):
                i = E[e, 0]; j = E[e, 1]; w = inv[i] + inv[j]
                if w == 0: continue
                dx = X[j, 0] - X[i, 0]; dy = X[j, 1] - X[i, 1]; dz = X[j, 2] - X[i, 2]
                l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
                rest = L0[e] + (L[e] - L0[e]) * u
                d = l - rest
                k = K[e] if d > 0 else K[e] * C[e]
                s = d / l * k / w
                X[i, 0] += dx * s * inv[i]; X[i, 1] += dy * s * inv[i]; X[i, 2] += dz * s * inv[i]
                X[j, 0] -= dx * s * inv[j]; X[j, 1] -= dy * s * inv[j]; X[j, 2] -= dz * s * inv[j]
            for i in range(n):
                if inv[i] == 0: continue
                if maxd[i] < 10:
                    dx = X[i, 0] - tgt[i, 0]; dy = X[i, 1] - tgt[i, 1]; dz = X[i, 2] - tgt[i, 2]
                    l = np.sqrt(dx * dx + dy * dy + dz * dz)
                    if l > maxd[i]:
                        s = maxd[i] / l; X[i, 0] = tgt[i, 0] + dx * s; X[i, 1] = tgt[i, 1] + dy * s; X[i, 2] = tgt[i, 2] + dz * s
                d = _tri(G, o, ginv, X[i, 0], X[i, 1], X[i, 2]) - gap[i]
                if d < 0:
                    nx, ny, nz = _grad(G, o, ginv, X[i, 0], X[i, 1], X[i, 2])
                    X[i, 0] -= nx * d; X[i, 1] -= ny * d; X[i, 2] -= nz * d
                    mx = X[i, 0] - P[i, 0]; my = X[i, 1] - P[i, 1]; mz = X[i, 2] - P[i, 2]
                    mn = mx * nx + my * ny + mz * nz
                    X[i, 0] -= (mx - nx * mn) * fric; X[i, 1] -= (my - ny * mn) * fric; X[i, 2] -= (mz - nz * mn) * fric
                if X[i, 1] < floor: X[i, 1] = floor
                for c in range(3): V[i, c] = (X[i, c] - P[i, c]) / h


def drape(V, T, sdf, pin=None, att=0.0, maxd=99.0, gap=0.006, grow=1.0, grow_dir=None, grow_along=None, rest=None,
          stretch=1.0, comp=1.0, bend=0.05, steps=120, sub=8, dt=1 / 60, gravity=9.81, damp=3.0, fric=0.3, ramp=40,
          press=0.0, wind=(0, 0, 0), jitter=0.0005, seed=0, floor=-10.0, bend_k=None, extra=None, stiff=0.0, reach=3, init=None):
    """Settle cloth. grow: per-vertex rest length scale (>1 adds slack that buckles into folds).
    grow_dir [n,3] with grow_along [n]: extra scale only along that direction.
    rest: alternative rest positions. pin: bool or 0..1 (>=1 fixed). att: pull toward the start, 1/s.
    extra: list of (i, j, rest, k) constraints."""
    V = np.asarray(V, float); n = len(V); T = np.asarray(T, np.int64)
    f = lambda v: np.broadcast_to(np.asarray(v, float), (n,)).copy()
    E, Bp, BE = edge_table(T)
    R = V if rest is None else np.asarray(rest, float)
    g = f(grow)
    def scale(Ed):
        d = R[Ed[:, 1]] - R[Ed[:, 0]]; l = np.linalg.norm(d, axis=1); s = (g[Ed[:, 0]] + g[Ed[:, 1]]) / 2
        if grow_dir is not None:
            gd = norm(grow_dir[Ed[:, 0]] + grow_dir[Ed[:, 1]]); ga = f(grow_along)
            c = np.abs((norm(d) * gd).sum(1)) ** 2
            s = s * (1 + ((ga[Ed[:, 0]] + ga[Ed[:, 1]]) / 2 - 1) * c)
        return l, l * s
    l0, l1 = scale(E); b0, b1 = scale(Bp)
    bk = f(bend if bend_k is None else bend_k)
    EE = [E, Bp]; LL = [l1, b1]; L0 = [l0, b0]
    KK = [np.full(len(E), stretch), (bk[Bp[:, 0]] + bk[Bp[:, 1]]) / 2]; CC = [np.full(len(E), comp), np.ones(len(Bp))]
    if np.any(np.asarray(stiff) > 0):
        Fp = far_pairs(T, n, V, reach, 4, seed); f0, f1 = scale(Fp); sk = f(stiff)
        EE.append(Fp); LL.append(f1); L0.append(f0); KK.append((sk[Fp[:, 0]] + sk[Fp[:, 1]]) / 2); CC.append(np.ones(len(Fp)))
    if extra is not None and len(extra):
        x = np.asarray(extra, float); EE.append(x[:, :2].astype(np.int64)); LL.append(x[:, 2])
        L0.append(np.linalg.norm(V[x[:, 0].astype(int)] - V[x[:, 1].astype(int)], axis=1)); KK.append(x[:, 3]); CC.append(np.ones(len(x)))
    EE, LL, L0, KK, CC = map(np.concatenate, (EE, LL, L0, KK, CC))
    # shuffle stretch edges to avoid directional bias, keep them after nothing in particular
    rng = np.random.default_rng(seed); o = rng.permutation(len(EE))
    inv = np.ones(n)
    if pin is not None: inv[f(pin) >= 1] = 0
    N0 = vnormals(V, T)
    X = (V if init is None else np.asarray(init, float)) + N0 * rng.normal(0, jitter, (n, 1)) * inv[:, None]
    grav = np.array([0, -gravity, 0.]) if np.isscalar(gravity) else np.asarray(gravity, float)
    _solve(X, np.zeros_like(X), inv, np.ascontiguousarray(EE[o]), LL[o], KK[o], CC[o], inv, V.copy(), f(att), f(maxd),
           sdf.G, sdf.o, sdf.inv, f(gap), fric, steps, sub, dt, grav, damp, float(ramp), L0[o], f(press), N0, np.asarray(wind, float), float(floor))
    return X
