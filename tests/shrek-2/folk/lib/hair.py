"""Groomed hair: scalp caps, swept locks, braids, buns and curls. Works in head-local coordinates."""
import math
import numpy as np
from kit import *
from surf import *
from head import falloff


def hair_mat(col, col2=None, root=None, tip=None, rough=0.5, v=0.16, cls='hair', **kw):
    c0 = rgb(col); c2 = rgb(col2) if col2 is not None else np.clip(c0 * 1.3 + 0.03, 0, 1)
    cr = rgb(root) if root is not None else c0 * 0.6; ct = rgb(tip) if tip is not None else np.clip(c0 * 1.12, 0, 1)
    def f(t):
        u, w = t.u, t.v; s = t['seed']
        q = np.stack([u * 500 + s * 37, w * 18, s * 11 + 0 * u], 1)
        n1 = fbm(q, 1.0, 2, 1); n2 = fbm(q * A(0.2, 0.5, 1), 1.0, 2, 4)
        t.mix(c2, np.clip(0.3 + n2 * 0.8 + ((s * 7.3) % 1) * 0.25 - 0.1, 0, 1) * 0.8)
        t.mul(1 + v * n1 * 1.5)
        tt = t['t']; t.mix(cr, sstep(0.3, 0.0, tt) * 0.5); t.mix(ct, sstep(0.5, 1.0, tt) * 0.5)
        t.h = t.h + n1 * 0.0004 + n2 * 0.0008
        t.rough = t.rough + n1 * 0.08
    kw.setdefault('keepdye', True)
    return M(cls, col, rough, f, **kw)


def card_mat(col, col2=None, **kw):
    kw.setdefault('dens', 0.25); return hair_mat(col, col2, cls='card', **kw)


def card(P, w, up=None, center=None, seed=0.0, taper=(0.7, 1.0, 0.6), nrm=None, cols=3, bend=0.25):
    """Alpha-cut ribbon of strands along P. Goes in group 'body:cards'."""
    P = np.asarray(P, float); n = len(P); t = np.linspace(0, 1, n)
    if up is None: up = norm(P - A(center if center is not None else (0, 0, 0)))
    up = np.broadcast_to(np.asarray(up, float), P.shape)
    T, B, N = frames_along(P, up)
    W = np.broadcast_to(w, (n,)) * np.interp(t, [0, 0.35, 1], taper)
    x = np.linspace(-1, 1, cols)
    G = P[:, None] + B[:, None] * (W[:, None] * x[None])[..., None] - N[:, None] * (W[:, None] * bend * x[None] ** 2)[..., None]
    m = grid(G)
    m.a['duv'] = m.a['g'].copy(); m.a['t'] = m.a['g'][:, 1].copy()
    m.n = np.repeat(N if nrm is None else nrm, cols, 0) if nrm is None or np.ndim(nrm) == 2 else np.tile(nrm, (len(m.v), 1))
    m.fill('seed', seed); m.fill('p1', (int(seed * 9973) % 250 + 1) / 255)
    m.meta['noocc'] = True; m.meta['noao'] = True
    return m


def cards_merge(ms):
    m = merge(ms); m.meta.update(noocc=True, noao=True, norebind=True); return m


def soften(m, center, k=0.6, squash=(1, 1, 1)):
    """Blend lock normals toward a smooth volume so clumps shade as one mass."""
    d = norm((m.v - A(center)) / A(squash)); m.n = norm(lerp(m.n, d, k)); return m


class Scalp:
    """Spherical sampling of a head surface. az 0 = front, +90 = left; el 90 = top."""

    def __init__(self, clay, c=(0, 0.01, -0.01), R=0.1):
        self.clay, self.c, self.R = clay, A(c), R

    def dir(self, az, el):
        az, el = np.radians(az), np.radians(el); az, el = np.broadcast_arrays(az, el)
        return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)

    def at(self, az, el, off=0.0):
        d = self.dir(az, el); sh = d.shape; d2 = d.reshape(-1, 3)
        t = self.clay.cast(np.tile(self.c, (len(d2), 1)), d2, self.R * 4, mode=2); t[t < 0] = self.R
        return (self.c + d2 * (t + np.broadcast_to(off, sh[:-1]).ravel())[:, None]).reshape(sh)

    def ang(self, P):
        d = norm(np.asarray(P) - self.c); return np.degrees(np.arctan2(d[..., 0], d[..., 2])), np.degrees(np.arcsin(np.clip(d[..., 1], -1, 1)))


def hairline(front=38, temple=30, side=5, back=-45, burn=0.0, peak=0.0):
    """f(az)->el of the hairline."""
    ks = [(0, front - peak), (12, front), (40, temple), (62, lerp(temple, side, 0.6)), (75, side - burn), (95, side + 4), (120, lerp(side, back, 0.6)), (180, back)]
    return lambda az: pchip(ks, np.abs((np.asarray(az, float) + 180) % 360 - 180))


def cap(S, line, thick=0.01, n=40, rows=12, vol=None, tuck=0.004, flow=None, az=(-180, 180)):
    """Shell of hair over the scalp. vol(az, el, t)->extra thickness. t=0 at the hairline, 1 at the crown."""
    closed = az == (-180, 180)
    a = np.linspace(az[0], az[1], n, endpoint=not closed); e0 = line(a)
    G = []
    ts = np.linspace(0, 1, rows) ** 1.3
    for t in ts:
        el = lerp(e0, 88, t ** 0.9)
        th = thick * sstep(0, 0.3, t) - tuck * (1 - sstep(0, 0.12, t))
        if vol is not None: th = th + vol(a, el, np.full(n, t)) * sstep(0, 0.3, t)
        G.append(S.at(a, el, th + 0 * a))
    G = np.array(G)
    m = grid(G, close_u=closed)
    orient_out(m, S.c)
    m.a['t'] = 0.25 + 0 * m.v[:, 0] + 0.2
    m.fill('seed', 0.3)
    # strands run from crown outward by default
    az_, el_ = S.ang(m.v); m.a['uv'] = np.stack([np.radians(az_) * S.R, np.radians(90 - el_) * S.R], 1) if flow is None else flow(m.v)
    m.a['duv'] = m.a['uv'].copy()
    return m


def lock(P, w, th=None, up=None, seg=6, taper=(0.6, 1.0, 0.08), seed=0.0, twist=0.0, prof=None, center=None, tipw=None):
    """A flattened clump of hair along path P. w: half width. up: outward normal(s)."""
    P = np.asarray(P, float); n = len(P); t = np.linspace(0, 1, n)
    th = th if th is not None else (np.asarray(w) * 0.4)
    k = pchip([(0, taper[0]), (0.3, taper[1]), (0.7, lerp(taper[1], taper[2], 0.35)), (1, taper[2])], t) if prof is None else prof(t)
    W = np.broadcast_to(w, (n,)) * k; T = np.broadcast_to(th, (n,)) * np.maximum(k, 0.15)
    if up is None: up = norm(P - A(center if center is not None else (0, 0, 0)))
    # lens profile, flatter underneath
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); pr = np.stack([np.cos(a), np.where(np.sin(a) > 0, np.sin(a), np.sin(a) * 0.5)], 1)
    m = sweep(P, np.stack([np.maximum(W, 1e-4), np.maximum(T, 1e-4)], 1), up=up, prof=pr, cap=(False, False), twist=twist)
    m.fill('seed', seed); m.a['uv'] = m.a['uv'] + A(seed * 0.37, 0)
    return m


def over(S, keys, n=12, off=0.01):
    """Path over the scalp through (az, el[, off]) keys."""
    K = np.array([(k[0], k[1], k[2] if len(k) > 2 else off) for k in keys], float)
    Q = spline(K, 8); Q = resample(Q, n)
    return S.at(Q[:, 0], Q[:, 1], Q[:, 2])


def hang(P0, d0, L, n=12, grav=1.0, stiff=0.5, avoid=(), gap=0.01, wave=0.0, wf=2.0, ph=0.0, pull=None, side=None):
    """Grow a strand from P0 along d0, bending under gravity and sliding over `avoid` clays."""
    P = [A(P0)]; d = norm(d0); st = L / (n - 1)
    for i in range(1, n):
        g = A(0, -1, 0) if pull is None else norm(A(0, -1, 0) * grav + pull(P[-1]))
        d = norm(d * (1 + stiff * 3) + g * grav * (0.4 + i / n))
        q = P[-1] + d * st
        for c in avoid: q = push_out(c, q[None], gap, 4)[0]
        q = P[-1] + norm(q - P[-1]) * st
        d = norm(q - P[-1]); P.append(q)
    P = np.array(P)
    if wave:
        T, B, N = frames_along(P, side if side is not None else (0, 0, 1)); t = np.linspace(0, 1, n)
        P = P + B * (np.sin(t * wf * 2 * np.pi + ph) * wave * sstep(0, 0.3, t))[:, None]
        for c in avoid: P = push_out(c, P, gap * 0.7, 3)
    return P


def smooth_path(P, it=3):
    P = np.array(P, float)
    for _ in range(it): P[1:-1] = P[1:-1] * 0.5 + (P[:-2] + P[2:]) * 0.25
    return P


def clear(P, clays, gap=0.01, it=4):
    P = np.array(P, float)
    for _ in range(it):
        for c in clays: P = push_out(c, P, gap, 3)
        P = smooth_path(P, 1)
    for c in clays: P = push_out(c, P, gap, 3)
    return P


BRAID_SEG = 4


def braid(P, w, n=None, turns=None, seg=6, up=(0, 0, -1), taper=0.6, tuft=0.15):
    """Three-strand plait along path P."""
    P = np.asarray(P, float); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    turns = turns or max(3, L / (w * 3.2)); n = n or int(turns * 6); seg = min(seg, BRAID_SEG)
    body = resample(P, 200); Lb = int(200 * (1 - tuft)); Q = resample(body[:Lb], n)
    T, B, N = frames_along(Q, up); t = np.linspace(0, 1, n); ww = w * lerp(1, taper, t)
    out = []
    for s in range(3):
        ph = t * turns * 2 * np.pi + s * 2 * np.pi / 3
        C = Q + B * (np.sin(ph) * ww * 0.55)[:, None] + N * (np.sin(2 * ph) * ww * 0.22)[:, None]
        r = ww * 0.48 * (1 + 0.12 * np.cos(2 * ph))
        m = sweep(C, np.stack([r, r * 0.8], 1), seg, up=N, cap=(True, True), capn=1); m.fill('seed', s * 0.31); m.a['t'] = m.a['t'] * (1 - tuft); out.append(m)
    if tuft > 0:
        E = resample(body[Lb - 4:], 8); rng = np.random.default_rng(2)
        for i in range(4):
            a = i / 4 * 2 * np.pi; o = (B[-1] * math.cos(a) + N[-1] * math.sin(a)) * ww[-1] * 0.5
            tt = np.linspace(0, 1, 8)[:, None]
            out.append(lock(E + o * (0.4 + tt * 1.2) + rng.normal(0, ww[-1] * 0.1, 3), ww[-1] * 0.5, ww[-1] * 0.3, up=norm(o), taper=(0.8, 1.0, 0.05), seed=i * 0.13, seg=4))
            out[-1].a['t'] = (1 - tuft) + out[-1].a['t'] * tuft
    return merge(out)


def path_t(P, path):
    """Parameter 0..1 of the nearest point on a path."""
    from scipy.spatial import cKDTree
    Q = resample(path, 200); _, i = cKDTree(Q).query(P); return i / 199


def curl(c, axis, r, L, turns=3, w=0.006, n=None, seed=0.0, d0=None):
    """Helical ringlet hanging from c along axis."""
    axis = norm(axis); R = frame(axis); n = n or int(turns * 10); t = np.linspace(0, 1, n)
    a = t * turns * 2 * np.pi; rr = r * sstep(0, 0.15, t) * (1 - 0.3 * t)
    P = A(c) + np.outer(t * L, axis) + (np.outer(np.cos(a) * rr, R[:, 0]) + np.outer(np.sin(a) * rr, R[:, 1]))
    return lock(P, w, w * 0.6, up=norm(P - (A(c) + np.outer(t * L, axis)) + 1e-6), taper=(0.7, 1, 0.2), seed=seed)


def groom_merge(ms):
    m = merge(ms); m.a['duv'] = m.a['uv'].copy(); return m


def scalp_paint(S, line, col, amt=0.85, soft=6):
    """Tint the scalp under the hair so gaps never show bare skin."""
    def f(t, Q, L):
        az, el = S.ang(L); e = line(az); t.dye2(col, sstep(e - soft, e + soft * 0.5, el) * amt)
    return f


class Groom:
    """Collects locks and cards over a scalp with a smooth volume envelope vol(az, el)->thickness."""

    def __init__(self, S, line, vol, seed=1, base=0.006):
        self.S, self.line, self.vol, self.base = S, line, vol, base
        self.rng = np.random.default_rng(seed); self.locks = []; self.cards = []

    def V(self, az, el):
        az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float))
        e0 = self.line(az); return self.base + self.vol(az, el) * sstep(-4, 22, el - e0)

    def shell(self, n=40, rows=11, k=0.85, flow=None):
        S = self.S; a = np.linspace(-180, 180, n, endpoint=False); e0 = self.line(a); G = []
        for t in np.linspace(0, 1, rows) ** 1.25:
            el = lerp(e0 - 2, 89, t); G.append(S.at(a, el, self.V(a, el) * k * sstep(0, 0.2, t) - 0.003 * (1 - sstep(0, 0.1, t))))
        m = orient_out(grid(np.array(G), close_u=True), S.c); m.fill('t', 0.12); m.fill('seed', 0.5)
        az_, el_ = S.ang(m.v); m.a['uv'] = flow(m.v) if flow else np.stack([np.radians(az_) * S.R, np.radians(90 - el_) * S.R], 1)
        m.a['kuv'] = grid(np.array(G), close_u=True).a['uv']
        self.locks.append(m); return m

    def path(self, keys, n=12, lift=1.0, add=0.0, sink=(0.0, 0.6)):
        """keys: (az, el). Follows the envelope, rising out of the scalp at the root."""
        K = np.array([k[:2] for k in keys], float); Q = resample(spline(K, 8), n) if len(K) > 2 else np.linspace(K[0], K[1], n)
        t = np.linspace(0, 1, n); v = self.V(Q[:, 0], Q[:, 1])
        o = v * lift * lerp(sink[0], 1, sstep(0, 0.25, t)) * lerp(1, sink[1], sstep(0.75, 1, t)) + add * sstep(0, 0.3, t)
        return self.S.at(Q[:, 0], Q[:, 1], o)

    def lock(self, P, w, th=None, taper=(0.4, 1.0, 0.3), seg=6, up=None, **kw):
        m = lock(P, w, th if th is not None else w * 0.3, up=up, center=self.S.c, taper=taper, seed=self.rng.random(), seg=seg, **kw); self.locks.append(m); return m

    def card(self, P, w, up=None, **kw):
        m = card(P, w, up=up, center=self.S.c, seed=self.rng.random(), **kw); self.cards.append(m); return m

    def mesh(self, soft=0.55):
        m = groom_merge(self.locks)
        return soften(m, self.S.c - A(0, 0.02, 0), soft) if soft else m

    def cardmesh(self): return cards_merge(self.cards) if self.cards else None

    def jit(self, a=1.0): return self.rng.uniform(-a, a)


def slerp_keys(a0, e0, a1, e1, via=None, n=4):
    """Great-circle-ish keys between two scalp points."""
    def d(a, e): a, e = math.radians(a), math.radians(e); return A(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))
    pts = [d(a0, e0)] + ([d(*v) for v in via] if via else []) + [d(a1, e1)]
    Q = norm(curve(np.array(pts), n + 2)) if len(pts) > 2 else norm(np.linspace(pts[0], pts[1], n + 2))
    az = np.degrees(np.unwrap(np.arctan2(Q[:, 0], Q[:, 2]))); el = np.degrees(np.arcsin(Q[:, 1]))
    return list(zip(az, el))


def part_pt(s, f, e_front=40, e_back=60, off=0.0):
    """Point along a parting line from the front hairline (f=0) over the top to the back (f=1). off shifts it sideways (deg)."""
    # travel in a plane: angle along the arc
    arc = lerp(e_front, 180 - e_back, f); a = math.radians(arc); o = math.radians(off) + s * 0.03
    d = norm(A(math.sin(o), math.sin(a) * math.cos(o), math.cos(a) * math.cos(o)))
    return math.degrees(math.atan2(d[0], d[2])), math.degrees(math.asin(d[1]))
