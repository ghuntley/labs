"""Cloth settling for throws, runners and tablecloths laid over furniture.

The sheet is first laid loosely over the furniture's height field, with some slack gathered in, then
settled by a small position-based solver against a distance field of the same furniture. The result
keeps the placement that was asked for and gains real folds. No Blender needed.
"""
import os, hashlib, math
import numpy as np, numba as nb
from scipy import ndimage
from . import geo, trace
from .geo import A, xf, tp
from .common import WORK


@nb.njit(cache=True, fastmath=True)
def _sdf(F, o, h, x, y, z):
    fx = min(max((x - o[0]) / h, 0.0), F.shape[0] - 1.001); fy = min(max((y - o[1]) / h, 0.0), F.shape[1] - 1.001); fz = min(max((z - o[2]) / h, 0.0), F.shape[2] - 1.001)
    i, j, k = int(fx), int(fy), int(fz); a, b, c = fx - i, fy - j, fz - k
    c00 = F[i, j, k] * (1 - a) + F[i + 1, j, k] * a; c10 = F[i, j + 1, k] * (1 - a) + F[i + 1, j + 1, k] * a
    c01 = F[i, j, k + 1] * (1 - a) + F[i + 1, j, k + 1] * a; c11 = F[i, j + 1, k + 1] * (1 - a) + F[i + 1, j + 1, k + 1] * a
    return (c00 * (1 - b) + c10 * b) * (1 - c) + (c01 * (1 - b) + c11 * b) * c


@nb.njit(cache=True, fastmath=True)
def _link(P, W, a, b, rest, k, only_stretch):
    dx = P[b, 0] - P[a, 0]; dy = P[b, 1] - P[a, 1]; dz = P[b, 2] - P[a, 2]
    L = math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
    if only_stretch and L < rest: return
    ws = W[a] + W[b]
    if ws <= 0: return
    s = (L - rest) / L * k / ws
    P[a, 0] += dx * s * W[a]; P[a, 1] += dy * s * W[a]; P[a, 2] += dz * s * W[a]
    P[b, 0] -= dx * s * W[b]; P[b, 1] -= dy * s * W[b]; P[b, 2] -= dz * s * W[b]


@nb.njit(cache=True, fastmath=True)
def _settle(P, W, nv, nu, du, dv, F, o, h, gap, steps, bend, friction, tether, hold):
    n = nv * nu; Q = P.copy(); V = np.zeros_like(P); dt = 1.0 / 240; e = h
    dg = math.sqrt(du * du + dv * dv)
    for st in range(steps):
        for i in range(n):
            if W[i] <= 0: continue
            V[i, 1] -= 9.8 * dt
            for c in range(3):
                V[i, c] *= 0.985; Q[i, c] = P[i, c]; P[i, c] += V[i, c] * dt
        for it in range(4):
            rev = (st + it) % 2 == 1
            for jj in range(nv):
                j = nv - 1 - jj if rev else jj
                for ii in range(nu):
                    i = nu - 1 - ii if rev else ii
                    a = j * nu + i
                    if i + 1 < nu: _link(P, W, a, a + 1, du, 1.0, False)
                    if j + 1 < nv: _link(P, W, a, a + nu, dv, 1.0, False)
                    if i + 1 < nu and j + 1 < nv:
                        _link(P, W, a, a + nu + 1, dg, 0.3, False); _link(P, W, a + 1, a + nu, dg, 0.3, False)
                    if it % 2 == 0:
                        if i + 2 < nu: _link(P, W, a, a + 2, 2 * du, bend, False)
                        if j + 2 < nv: _link(P, W, a, a + 2 * nu, 2 * dv, bend, False)
        for i in range(n):
            if W[i] <= 0: continue
            if tether[i] >= 0:   # long-range attachment to the held row keeps hanging cloth from stretching
                _link(P, W, tether[i], i, hold[i], 1.0, True)
            x, y, z = P[i, 0], P[i, 1], P[i, 2]
            d = _sdf(F, o, h, x, y, z)
            if d < gap:
                gx = _sdf(F, o, h, x + e, y, z) - _sdf(F, o, h, x - e, y, z)
                gy = _sdf(F, o, h, x, y + e, z) - _sdf(F, o, h, x, y - e, z)
                gz = _sdf(F, o, h, x, y, z + e) - _sdf(F, o, h, x, y, z - e)
                gl = math.sqrt(gx * gx + gy * gy + gz * gz)
                if gl < 1e-9: gx, gy, gz, gl = 0.0, 1.0, 0.0, 1.0
                gx /= gl; gy /= gl; gz /= gl; push = min(gap - d, 0.02)
                P[i, 0] += gx * push; P[i, 1] += gy * push; P[i, 2] += gz * push
                mx, my, mz = P[i, 0] - Q[i, 0], P[i, 1] - Q[i, 1], P[i, 2] - Q[i, 2]
                mn = mx * gx + my * gy + mz * gz
                P[i, 0] -= (mx - mn * gx) * friction; P[i, 1] -= (my - mn * gy) * friction; P[i, 2] -= (mz - mn * gz) * friction
                for c in range(3): V[i, c] = (P[i, c] - Q[i, c]) / dt * 0.5
            else:
                for c in range(3): V[i, c] = (P[i, c] - Q[i, c]) / dt
    return P


@nb.njit(cache=True, fastmath=True)
def _relax(P, nv, nu, F, o, h, gap, rounds, k):
    """Iron out kinks left by the solver while keeping the sheet clear of the collider."""
    Q = P.copy(); e = h
    for r in range(rounds):
        for j in range(nv):
            for i in range(nu):
                for c in range(3):
                    s = 0.0; n = 0.0
                    if i > 0: s += P[j, i - 1, c]; n += 1
                    if i < nu - 1: s += P[j, i + 1, c]; n += 1
                    if j > 0: s += P[j - 1, i, c]; n += 1
                    if j < nv - 1: s += P[j + 1, i, c]; n += 1
                    Q[j, i, c] = P[j, i, c] + (s / n - P[j, i, c]) * k
        for j in range(nv):
            for i in range(nu):
                x, y, z = Q[j, i, 0], Q[j, i, 1], Q[j, i, 2]
                for _ in range(3):
                    d = _sdf(F, o, h, x, y, z)
                    if d >= gap: break
                    gx = _sdf(F, o, h, x + e, y, z) - _sdf(F, o, h, x - e, y, z)
                    gy = _sdf(F, o, h, x, y + e, z) - _sdf(F, o, h, x, y - e, z)
                    gz = _sdf(F, o, h, x, y, z + e) - _sdf(F, o, h, x, y, z - e)
                    gl = math.sqrt(gx * gx + gy * gy + gz * gz)
                    if gl < 1e-9: gx, gy, gz, gl = 0.0, 1.0, 0.0, 1.0
                    push = min(gap - d, 0.03) / gl
                    x += gx * push; y += gy * push; z += gz * push
                P[j, i, 0] = x; P[j, i, 1] = y; P[j, i, 2] = z
    return P


def _field(B, lo, hi, h, top):
    xs = np.arange(lo[0], hi[0] + h, h); zs = np.arange(lo[2], hi[2] + h, h); ys = np.arange(lo[1], hi[1] + h, h)
    X, Z = np.meshgrid(xs, zs, indexing='ij')
    O = np.c_[X.ravel(), np.full(X.size, top), Z.ravel()]
    r = B.cast(O, np.tile([0, -1.0, 0], (len(O), 1)), 50)
    Y = np.where(r[:, 1] >= 0, top - r[:, 0], lo[1]).reshape(X.shape)
    Y = ndimage.grey_closing(Y, size=3)
    inside = ys[None, :, None] <= Y[:, None, :]
    inside[:, 0, :] = True
    F = (ndimage.distance_transform_edt(~inside) - ndimage.distance_transform_edt(inside)) * h
    F = ndimage.gaussian_filter(F.astype(np.float32), 0.8)
    return F.astype(np.float64), Y, A([xs[0], ys[0], zs[0]])


def lay(col, at, w=0.7, d=1.4, yaw=0.0, slack=0.12, gather=0.15, seed=1, cell=0.02, bend=0.12, steps=360, gap=0.012, hold=0.5, smooth=0.6, pitch=0.13):
    """Settle a w x d sheet over collider mesh `col`. `at` is where the point `hold` (0..1 along d) rests.
    slack gathers extra length along d, gather extra width across. -> (P[v][u], UV[v][u] in metres)."""
    key = hashlib.md5(np.round(col.P, 3).tobytes() + repr((np.round(at, 3).tolist(), w, d, round(yaw, 4), slack, gather, seed, cell, bend, steps, gap, hold, smooth, pitch, 8)).encode()).hexdigest()[:16]
    f = f'{WORK}/cloth/{key}.npz'
    if os.path.exists(f): z = np.load(f); return z['P'], z['UV']
    R = np.random.default_rng(seed)
    Fm = xf(at[0], 0, at[2], yaw); inv = np.linalg.inv(Fm)
    L = tp(inv, col.P); B = trace.plain(L, col.I)
    y0 = float(L[:, 1].min()); top = float(L[:, 1].max()) + 0.3
    h = 0.012; ext = max(w, d) * 0.75 + 0.1
    F, Y, o = _field(B, A([-min(ext, w * 0.6 + 0.25), y0 - 0.05, -d - 0.1]), A([min(ext, w * 0.6 + 0.25), top, d + 0.1]), h, top)
    nu, nv = max(8, int(round(w / cell))) + 1, max(8, int(round(d / cell))) + 1
    du, dv = w / (nu - 1), d / (nv - 1)
    us = np.linspace(-w / 2, w / 2, nu); ts = np.linspace(0, d, nv) - hold * d
    # loose initial layout over a smoothed, tented copy of the height field
    Ys = ndimage.gaussian_filter(ndimage.maximum_filter(Y, 5), 2.0) + 0.04
    for j in range(1, Ys.shape[1]): Ys[:, j] = np.maximum(Ys[:, j], Ys[:, j - 1] - h * 3)
    for j in range(Ys.shape[1] - 2, -1, -1): Ys[:, j] = np.maximum(Ys[:, j], Ys[:, j + 1] - h * 3)
    span = o[2] + np.arange(Ys.shape[1]) * h
    # gathered width: folds of uneven spacing
    k = max(3, int(w / pitch)); knots = np.r_[0, np.cumsum(R.uniform(0.6, 1.5, k))]; knots /= knots[-1]
    ph = np.interp(np.linspace(0, 1, nu), knots, np.arange(k + 1)) * math.tau
    amp = R.uniform(0.5, 1.4, k + 1); amp = np.interp(np.linspace(0, 1, nu), knots, amp)
    X = us * (1 - gather)
    P = np.zeros((nv, nu, 3))
    # one shared path along d, taken from the highest profile under the sheet, so that rows stay together
    ix = np.clip(np.round((X - o[0]) / h).astype(int), 0, Ys.shape[0] - 1)
    prof = np.percentile(Ys[ix], 60, axis=0)
    S = np.r_[0, np.cumsum(np.hypot(np.diff(prof), h))]; S -= np.interp(0, span, S)
    # slack is spent in a few bunches
    bunch = np.zeros(nv)
    for _ in range(3):
        c = R.uniform(ts[0], ts[-1]); bunch += np.exp(-((ts - c) / R.uniform(0.06, 0.14)) ** 2)
    spend = 1 - slack * (0.4 + 1.6 * np.clip(bunch, 0, 1)); spend = np.clip(spend, 0.5, 1)
    cum = np.r_[0, np.cumsum(spend[1:] * dv)]; j0 = int(np.argmin(np.abs(ts))); cum -= cum[j0]
    Z = np.interp(cum, S, span)
    iz = np.clip(np.round((Z - o[2]) / h).astype(int), 0, Ys.shape[1] - 1)
    H = ndimage.gaussian_filter(Ys[ix[None, :], iz[:, None]], (1.0, 2.0), mode='nearest')
    P[..., 0] = X[None]; P[..., 1] = H; P[..., 2] = Z[:, None]
    N = geo.grid(P, flip=True).N.reshape(P.shape)
    drift = (geo.fbm(np.stack([np.broadcast_to(us, (nv, nu)) * 2, np.broadcast_to(ts[:, None], (nv, nu)) * 1.5, np.full((nv, nu), seed * 0.37)], -1), 2, seed) - 0.5) * 5
    wave = (0.5 + 0.5 * np.sin(ph[None] + drift)) * amp[None] * (gather * 0.3)
    wave += np.clip(bunch, 0, 1)[:, None] * (0.5 + 0.5 * np.sin(ts[:, None] * 30 + drift)) * slack * 0.4
    wave *= np.clip(np.abs(ts - ts[j0]) / 0.15, 0.15, 1)[:, None]
    P = P + N * wave[..., None]
    # keep the held row pinned while settling
    Wt = np.ones((nv, nu)); Wt[j0] = 0
    teth = np.broadcast_to(j0 * nu + np.arange(nu), (nv, nu)).copy(); teth[j0] = -1
    dist = np.broadcast_to(np.abs(ts - ts[j0])[:, None] * 1.03, (nv, nu)).copy()
    out = _settle(P.reshape(-1, 3).copy(), Wt.ravel(), nv, nu, du, dv, F, o, h, gap, steps, bend, 0.8, teth.ravel().astype(np.int64), dist.ravel())
    out = out.reshape(nv, nu, 3)
    out = _relax(np.ascontiguousarray(out), nv, nu, F, o, h, gap, int(4 + smooth * 16), 0.5)
    out = ndimage.gaussian_filter(out, (0.5, 0.5, 0), mode='nearest')
    out = _relax(out, nv, nu, F, o, h, gap, 2, 0.0)
    Pw = tp(Fm, out.reshape(-1, 3)).reshape(out.shape)
    UV = np.stack(np.meshgrid(us + w / 2, ts - ts[0]), -1)
    os.makedirs(os.path.dirname(f), exist_ok=True); np.savez(f, P=Pw, UV=UV)
    return Pw, UV


def shell(P, UV, t=0.008, fit=False):
    """Give a settled sheet thickness with a rounded hem."""
    from . import model
    if fit: UV = UV / UV.reshape(-1, 2).max(0)
    g = geo.grid(P, UV, flip=True)
    g.P = g.P + g.N * t * 0.5
    return model._thick(g, t)


def fringe(P, length=0.06, n=None):
    """Tasselled strips hanging from both short ends of a sheet, for a cut-out fringe texture."""
    out = []
    for j, j2 in ((0, 2), (-1, -3)):
        e = P[j]; t = geo.norm(e - P[j2]); t = geo.norm(t + A([0, -1.2, 0]))
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))]
        segs = max(1, round(L[-1] / 0.5)); cuts = np.searchsorted(L, np.linspace(0, L[-1], segs + 1)); cuts[-1] = len(L) - 1
        for a, b in zip(cuts[:-1], cuts[1:]):
            u = (L[a:b + 1] - L[a]) / max(L[b] - L[a], 1e-6)
            Q = np.stack([e[a:b + 1], e[a:b + 1] + t[a:b + 1] * length]); UV = np.stack([np.c_[u, np.ones(len(u))], np.c_[u, np.zeros(len(u))]])
            out.append(geo.grid(Q, UV))
    return geo.join(out)
