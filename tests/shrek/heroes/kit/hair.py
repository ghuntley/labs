"""Hair, beards, braids and headwear fitted to a head sculpt. Coordinates are in head space."""
import math, numpy as np
from sdf import *
from geo import *


class Scalp:
    """Spherical sampling of a head around centre c. az 0 = front, +left; el 0 = horizon, +up."""

    def __init__(self, sc, c=(0, 0.02, -0.01), R=0.1):
        self.sc, self.c, self.R = sc, A(c), R

    def dir(self, az, el):
        az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float))
        return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)

    def rad(self, D):
        far = self.R * 3
        r = self.sc.ray(self.c + D * far, -D, far)
        return np.where(r < 0, self.R * 0.8, far - r)

    def at(self, az, el, off=0.0):
        D = self.dir(az, el); return self.c + D * (self.rad(D) + off)[..., None]

    def path(self, pts, n=10, off=0.0):
        """Path over the scalp through (az, el[, off]) control points."""
        P = np.array([list(p) + [0.0] * (3 - len(p)) for p in pts], float)
        Q = spline(P, n=n) if len(P) > 2 else np.linspace(P[0], P[1], n)
        o = off(np.linspace(0, 1, n)) if callable(off) else off
        return self.at(Q[:, 0], Q[:, 1], Q[:, 2] + o)


def hairline(front=0.42, temple=0.30, side=0.0, back=-0.75, peak=0.0):
    """Elevation of the hairline as a function of azimuth."""
    xs = [0, 0.25, 0.7, 1.15, 1.45, 1.9, 2.4, math.pi]
    ys = [front - peak, front, temple + 0.08, temple * 0.5, side, side - 0.25, back + 0.1, back]
    return lambda az: np.interp(np.abs((np.asarray(az) + math.pi) % TAU - math.pi), xs, ys)


def hair_col(m, col, var=0.12, seed=0, root=0.6, tip=None, scale=40):
    m.paint(col, 'hair')
    nz = noise(m.v * scale + seed, 2)
    m.shade(1 + var * nz)
    if 't' in m.a:
        m.a['ao'] = root + (1 - root) * sstep(0, 0.5, m['t'])
        if tip is not None: m.tint(tip, sstep(0.3, 1, m['t']) * 0.6)
    return m


def cap(S, line, thick=0.012, col='#5a3a22', n=48, rows=14, flow='down', ridge=0.0, nr=18, seed=0, sink=0.004, mat='hair', a0=-math.pi, arc=TAU, top=1.5, pole=None, edge=0.8):
    """Shell over the scalp from the crown down to the hairline. thick: float or fn(az, t) with t 0 crown .. 1 hairline."""
    full = arc >= TAU - 1e-6
    az = a0 + (np.arange(n) / n * TAU if full else np.linspace(0, arc, n))
    t = np.linspace(0, 1, rows)
    T, AZ = np.meshgrid(t, az, indexing='ij')
    el = top + (line(AZ) - top) * T
    D = S.dir(AZ, el)
    if pole is not None: D = D @ pole.T
    r = S.rad(D)
    th = thick(AZ, T) if callable(thick) else thick * (0.6 + 0.4 * np.sin(np.pi * np.minimum(T * 1.1, 1)))
    th = th * (1 - sstep(edge, 1.0, T)) - sink * sstep(0.9, 1.0, T)
    if ridge: th = th + ridge * np.sin(AZ * nr + seed + 1.5 * np.sin(AZ * 3 + T * 4)) * np.sin(np.pi * T)
    P = S.c + D * (r + th)[..., None]
    uv = np.stack([AZ * S.R, T * S.R * 1.6], -1)
    if flow == 'up': uv[..., 1] *= -1
    m = grid(P, close_u=full, uv=uv, cap0=full)
    m.outward(S.c)
    hair_col(m, col, seed=seed, root=0.8)
    m.paint(mat=mat)
    m.a['ao'] = 1 - 0.35 * sstep(0.75, 1.0, m['t'])
    m.meta['grid'] = P
    return m


def strand(C, w, th, S=None, col='#5a3a22', n=6, taper=(0.5, 1.0, 0.15), up=None, tip=None, var=0.0, rng=None, mat='hair', root=0.65):
    """A flattened lock lying along C with its broad face outward."""
    C = np.asarray(C, float); k = len(C); t = np.linspace(0, 1, k)
    if up is None: up = unit(C - S.c) if S is not None else (0, 0, 1)
    prof = np.interp(t, [0, 0.3, 1], taper) if len(taper) == 3 else np.interp(t, np.linspace(0, 1, len(taper)), taper)
    r = np.maximum(w * prof, w * 0.04)
    m = sweep(C, r, n, up=up, ry=np.maximum(th * (0.4 + 0.6 * prof), th * 0.1), caps=(0.3, 0.3))
    c = hexc(col) * (1 + (rng.uniform(-var, var) if rng is not None and var else 0))
    m.paint(np.clip(c, 0, 1), mat)
    if tip is not None: m.tint(tip, sstep(0.3, 1, m['t']) * 0.7)
    m.a['ao'] = root + (1 - root) * sstep(0, 0.45, m['t'])
    m.a['duv'] = m.a['duv'] + (rng.uniform(0, 1, 2) if rng is not None else 0)
    return m


def locks(S, specs, col, w=0.015, th=0.006, n=10, seed=1, var=0.12, **kw):
    """specs: list of control paths [(az, el, off), ...]."""
    rng = np.random.default_rng(seed)
    return join([strand(S.path(p, n), w * rng.uniform(0.85, 1.15), th, S, col, var=var, rng=rng, **kw) for p in specs])


def fall(S, start, d0, length, n=10, grav=1.0, stiff=0.5, off=0.01, floor=None, avoid=None, curl=0.0, pull=None):
    """Grow a lock from `start` that hugs the head and then hangs."""
    p = A(start); d = unit(d0); step = length / (n - 1); out = [p]
    for i in range(1, n):
        t = i / (n - 1)
        g = A([0, -1, 0]) if pull is None else unit(pull(p, t))
        d = unit(d * stiff + g * grav * (0.3 + t) * 0.5 + (unit(p - S.c) * curl * 0.3))
        q = p + d * step
        o = off(t) if callable(off) else off
        for sc in [S.sc] + ([avoid] if avoid is not None else []):
            dist = sc.d(q[None])[0]
            if dist < o: q = q + sc.n(q[None])[0] * (o - dist)
        d = unit(q - p); p = p + d * step; out.append(p)
    return np.array(out)


def braid(C, r, col, lobes=None, n=8, taper=0.6, tie='#3c6a2c', tuft=0.08, up=(0, 0, -1), seed=0):
    """Three-strand plait along C."""
    C = resample(spline(A(C), per=8), 80); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()
    lobes = lobes or max(4, int(L / (r * 1.5)))
    T, X, Y = frames(C, up)
    rng = np.random.default_rng(seed); parts = []
    def at(s):
        i = np.clip(s, 0, 1) * 79; j = np.minimum(i.astype(int) if np.ndim(i) else int(i), 78); f = np.asarray(i - j)[..., None]
        return [Q[j] * (1 - f) + Q[j + 1] * f for Q in (C, X, Y)]
    body = 1 - tuft / L if tuft else 1
    for i in range(lobes * 2):
        s0 = i / (lobes * 2) * body; sd = 1 if i % 2 else -1
        u = np.linspace(0, 1, 7); s = s0 + u * body / lobes * 1.25
        c, x, y = at(s); rr = r * (1 - (1 - taper) * s)
        off = sd * (0.55 - 0.95 * u) * rr
        P = c + x * off[:, None] + y * (np.sin(np.pi * u) * rr * 0.25)[:, None]
        prof = np.sin(np.pi * (0.08 + 0.84 * u)) ** 0.6
        m = sweep(P, rr * 0.62 * prof + rr * 0.08, n, up=y, ry=rr * 0.5 * prof + rr * 0.08, caps=(0.5, 0.5))
        m.paint(hexc(col) * rng.uniform(0.9, 1.1), 'hair')
        m.a['ao'] = np.concatenate([np.repeat(0.5 + 0.5 * prof, n), [0.5, 0.5]])
        parts.append(m)
    core = sweep(C[::8][:int(10 * body) + 1], np.linspace(r * 0.6, r * 0.6 * taper, len(C[::8][:int(10 * body) + 1])), 6).paint(hexc(col) * 0.6, 'hair')
    parts.append(core)
    if tuft:
        c, x, y = at(np.array([body])); c = c[0]
        d = unit(C[-1] - c); rt = r * taper
        if tie: parts.append(sweep(np.array([c - d * rt * 0.5, c, c + d * rt * 0.5]), [rt * 0.75, rt * 0.9, rt * 0.75], 10).paint(tie, 'cloth'))
        for k in range(7):
            a = k / 7 * TAU; o = (x[0] * math.cos(a) + y[0] * math.sin(a))
            P = np.array([c + o * rt * 0.3, c + d * tuft * 0.4 + o * rt * 0.9, c + d * tuft * rng.uniform(0.8, 1.1) + o * rt * 0.5])
            parts.append(strand(spline(P, n=6), rt * 0.6, rt * 0.4, col=col, up=o, taper=(0.6, 1, 0.05), var=0.1, rng=rng))
    return join(parts)


def bun(c, r, col, axis=(0, 0.5, -1), n=10):
    F = frame(axis); parts = [ball(c, (r, r * 0.8, r), 12, R=F).paint(hexc(col) * 0.8, 'hair')]
    rng = np.random.default_rng(3)
    for i in range(n):
        a = np.linspace(0, 4, 10) + i * TAU / n; h = np.linspace(-0.6, 0.9, 10)
        L = np.stack([np.cos(a) * np.cos(h), np.sin(h) * 0.85, np.sin(a) * np.cos(h)], 1) * r * 1.02
        P = A(c) + L @ F.T
        parts.append(strand(P, r * 0.35, r * 0.15, col=col, up=unit(P - A(c)), var=0.1, rng=rng))
    return join(parts)


def beard(sc, field, thick, col, cell=0.004, tris=2500, amp=0.003, extra=None, mat='hair', seed=0):
    """A beard shell grown from the head sculpt. field(s) carves the region inside the layer block."""
    b = Sculpt(sc.U, k=0.01)
    with b.group(k=0.0):
        with b.group(amp=amp, freq=60, kind=0, stretch=(1.6, 0.5, 1.6)):
            with b.group(grow=thick): b.include(sc)
            if extra: extra(b)
        field(b)
    m = b.mesh(cell, tris)
    hair_col(m, col, 0.15, seed, scale=60); m.paint(mat=mat)
    m.a['ao'] = 0.5 + 0.5 * b.ao(m.v, m.n, 0.03)
    return m


def moustache(sc, pts, w, th, col, **kw):
    """pts: left half (x, y) or (x, y, z) points from the centre outward."""
    P = np.array([sc.front(p[0], p[1]) + [0, 0, (p[2] if len(p) > 2 else th * 0.6)] for p in pts])
    C = spline(P, n=10)
    return strand(C, w, th, col=col, up=unit(sc.n(C)), taper=kw.pop('taper', (0.8, 1.0, 0.1)), **kw).both()


def slerp(a, b, t):
    a, b = unit(a), unit(b); d = np.clip((a * b).sum(-1, keepdims=True), -0.999, 0.999); w = np.arccos(d)
    t = np.asarray(t)[..., None]
    return unit((np.sin((1 - t) * w) * a + np.sin(t * w) * b) / np.sin(w))


def gathered(S, line, to, thick, col, n=56, rows=18, ridge=0.002, nr=22, via=None, seed=0, sink=0.004):
    """Hair combed from the hairline to a gather direction `to`. thick(az, t): t 0 at hairline, 1 at the gather.
    via(az) -> optional waypoint direction. Returns mesh; grid in meta."""
    az = -math.pi + (np.arange(n) + 0.5) / n * TAU
    D0 = S.dir(az, line(az)); D1 = np.broadcast_to(unit(to), D0.shape)
    t = np.linspace(0, 1, rows) ** 1.0 * 0.97
    if via is None: D = slerp(D0[None], D1[None], t[:, None])
    else:
        V = unit(via(az)); a = slerp(D0[None], V[None], np.clip(t / 0.5, 0, 1)[:, None]); b = slerp(V[None], D1[None], np.clip(t / 0.5 - 1, 0, 1)[:, None])
        D = np.where((t < 0.5)[:, None, None], a, b)
        from scipy import ndimage
        D = unit(ndimage.gaussian_filter1d(D, 1.5, axis=0, mode='nearest'))
    T = t[:, None] * np.ones(n); AZ = np.broadcast_to(az, T.shape)
    r = S.rad(D)
    th = thick(AZ, T) if callable(thick) else thick * np.ones_like(T)
    th = th * sstep(0.0, 0.18, T) - sink * (1 - sstep(0, 0.08, T))
    w = np.sin(AZ * nr + seed + 2 * np.sin(AZ * 3 + T * 5)) * 0.7 + 0.3 * np.sin(AZ * nr * 2.3 + 1)
    P = S.c + D * (r + th + ridge * w * sstep(0, 0.2, T))[..., None]
    uv = np.stack([AZ * S.R * 1.2, T * S.R * 2.2], -1)
    m = grid(P, close_u=True, uv=uv, cap1=True).outward(S.c)
    hair_col(m, col, 0.1, seed, root=0.75)
    m.a['ao'] = np.concatenate([(0.72 + 0.28 * sstep(0, 0.3, T) - 0.15 * np.clip(-w, 0, 1)).ravel(), [0.7]])
    m.meta['grid'] = P; m.meta['az'] = az
    return m


def over(G, count, col, w=0.012, th=0.004, seed=0, span=(0.0, 0.9), lift=0.0, c=(0, 0, 0), drift=0.0, **kw):
    """Locks laid over a hair grid G[rows, cols, 3] along its columns."""
    rng = np.random.default_rng(seed); R, Cn = G.shape[:2]; out = []
    for i in range(count):
        j = (i + rng.uniform(0, 1)) / count * Cn; a, b = rng.uniform(span[0], span[0] + 0.1), rng.uniform(span[1] - 0.15, span[1])
        u = np.linspace(a, b, 10) * (R - 1); jj = (j + drift * np.linspace(0, 1, 10) * rng.uniform(-1, 1)) % Cn
        i0 = np.minimum(u.astype(int), R - 2); f = (u - i0)[:, None]; j0 = jj.astype(int) % Cn; g = (jj - np.floor(jj))[:, None]; j1 = (j0 + 1) % Cn
        P = (G[i0, j0] * (1 - g) + G[i0, j1] * g) * (1 - f) + (G[i0 + 1, j0] * (1 - g) + G[i0 + 1, j1] * g) * f
        N = unit(P - A(c)); P = P + N * (lift + th * 0.2)
        out.append(strand(P, w * rng.uniform(0.7, 1.3), th, col=col, up=N, var=0.12, rng=rng, **kw))
    return join(out)


def mass(sc, build, col, cell=0.003, tris=6000, flow=None, c=(0, 0.02, -0.01), amp=0.0, freq=80, stretch=(1, 0.4, 1), mat='hair', var=0.1, k=0.02, seed=0):
    """Sculpted hair volume. build(s) adds primitives. flow(V)->(u, v) strand coordinates in metres."""
    s = Sculpt(sc.U if sc is not None else 0.3, k=k)
    if amp:
        with s.group(amp=amp, freq=freq, stretch=stretch): build(s)
    else: build(s)
    m = s.mesh(cell, tris)
    N = s.n(m.v, cell); m.a['n'] = N
    hair_col(m, col, var, seed, scale=30); m.paint(mat=mat)
    c = A(c); q = m.v - c
    if flow is None: uv = np.stack([np.arctan2(q[:, 0], q[:, 2]) * 0.1, -q[:, 1]], 1)
    else: uv = flow(m.v)
    m.a['duv'] = uv; m.a['auto'] = np.zeros(len(m))
    occ = s.ao(m.v, N, 0.04)
    if sc is not None: occ = occ * (0.55 + 0.45 * sstep(0.0, 0.012, sc.d(m.v)))
    m.a['ao'] = np.clip(0.3 + 0.7 * occ, 0, 1)
    m.meta['sc'] = s
    return m


def flow_to(target, c=(0, 0.02, -0.01), R=0.1):
    """Strand coordinates converging on a gather point."""
    c = A(c); ax = unit(A(target) - c); F = look(ax, (0, 1, 0) if abs(ax[1]) < 0.9 else (0, 0, 1))
    def f(V):
        q = (V - c) @ F; r = np.linalg.norm(q, axis=1)
        return np.stack([np.arctan2(q[:, 0], q[:, 1]) * R, np.arccos(np.clip(q[:, 2] / r, -1, 1)) * R], 1)
    return f


def comb(hs, starts, goal, col, w=0.012, th=0.004, n=12, seed=0, lift=0.0, bend=None, length=None, **kw):
    """Locks combed over a hair sculpt `hs` from start points toward goal (point or fn(p)->dir)."""
    rng = np.random.default_rng(seed); out = []
    P = hs.proj(np.asarray(starts, float), it=12)
    K = len(P); path = [P.copy()]
    dist = np.linalg.norm(P - A(goal), axis=1) * 1.5 if length is None and not callable(goal) else np.full(K, length or 0.2)
    step = (dist / (n - 1))[:, None]; prev = None
    for i in range(1, n):
        d = unit(goal(P)) if callable(goal) else unit(A(goal) - P)
        if bend is not None: d = unit(d + bend(P, i / n))
        N = hs.n(P); d = unit(d - N * (d * N).sum(1, keepdims=True))
        if prev is not None: d = unit(d + prev * 0.8)
        Q = hs.proj(P + d * step, it=6)
        if not callable(goal): Q = np.where((np.linalg.norm(P - A(goal), axis=1) < step[:, 0] * 1.5)[:, None], P + (Q - P) * 0.05, Q)
        P = Q; prev = d; path.append(P.copy())
    path = np.array(path).transpose(1, 0, 2)
    for C in path:
        if np.linalg.norm(C[-1] - C[0]) < w or np.abs(hs.d(C)).max() > 0.01: continue
        N = hs.n(C); out.append(strand(C + N * lift, w * rng.uniform(0.75, 1.25), th, col=col, up=N, var=0.1, rng=rng, **kw))
    return join(out)


def pulled(S, line, to, thick, col, n=64, rows=20, ridge=0.002, nr=24, seed=0, sink=0.004, gather=None, mat='hair', edge=0.82):
    """Hair pulled back to one point: columns run along great circles from the gather direction `to` out to the hairline.
    thick(az, el, t) with t 0 at the gather, 1 at the hairline."""
    ax = unit(to); F = look(ax, (0, 1, 0))
    ph = np.arange(n) / n * TAU + 0.01
    ring = np.stack([np.cos(ph), np.sin(ph), np.zeros(n)], 1) @ F.T
    def D_(w): return np.cos(w)[..., None] * ax + np.sin(w)[..., None] * ring
    def azel(D): return np.arctan2(D[..., 0], D[..., 2]), np.arcsin(np.clip(D[..., 1], -1, 1))
    ws = np.linspace(0.05, 3.1, 120); G = np.array([D_(np.full(n, w)) for w in ws]); az, el = azel(G)
    out = el < line(az); first = np.where(out.any(0), out.argmax(0), 119); wmax = ws[first]
    from scipy import ndimage
    wmax = ndimage.uniform_filter1d(wmax, 5, mode='wrap')
    t = np.linspace(0, 1, rows); W = 0.08 + (wmax[None] - 0.08) * t[:, None]
    D = D_(W); T = t[:, None] * np.ones(n)
    if gather is not None:
        g = unit(gather); sh = (g - ax)[None, None] * ((1 - T) ** 1.5)[..., None]; D = unit(D + sh * 1.0)
    az, el = azel(D)
    r = S.rad(D); r = ndimage.uniform_filter(r, (3, 3), mode=('nearest', 'wrap'))
    th = thick(az, el, T) if callable(thick) else thick * np.ones_like(T)
    th = th * (1 - sstep(edge, 1.0, T)) - sink * sstep(0.93, 1.0, T)
    PH = np.broadcast_to(ph, T.shape)
    w = np.sin(PH * nr + seed + 2 * np.sin(PH * 3 + T * 5)) * 0.7 + 0.3 * np.sin(PH * (nr * 2 + 3) + 1)
    P = S.c + D * (r + th + ridge * w * (1 - sstep(0.8, 1, T)))[..., None]
    uv = np.stack([PH * S.R * 1.3, W * S.R], -1)
    m = grid(P, close_u=True, uv=uv, cap0=True).outward(S.c)
    hair_col(m, col, 0.08, seed); m.paint(mat=mat)
    m.a['ao'] = np.concatenate([(1 - 0.3 * sstep(0.8, 1, T) - 0.3 * (1 - sstep(0, 0.2, T)) - 0.12 * np.clip(-w, 0, 1)).ravel(), [0.7]])
    m.meta['grid'] = P
    return m


def bob(S, length, col, open_=0.75, fringe=0.25, thick=0.015, flare=0.0, curl=0.0, n=64, rows=22, ridge=0.002, nr=28, seed=0, mat='hair', wave=0.0, jag=0.0, soft=0.25, inner=True, back=None, puff=0.0):
    """Hair falling from the crown. length(az)->y of the ends (head space). In front (|az|<open_) it stops at elevation `fringe`.
    flare pushes the ends out; curl tucks them in."""
    az = -math.pi + (np.arange(n) + 0.5) / n * TAU
    a = np.abs(az); fr = 1 - sstep(open_ - soft * 0.5, open_ + soft * 0.5, a)
    rng = np.random.default_rng(seed)
    end = np.array([length(x) if callable(length) else length for x in az]) + jag * rng.uniform(-1, 1, n)
    t = np.linspace(0, 1, rows)
    # equator radius per column
    D0 = S.dir(az, np.full(n, 0.15)); r0 = S.rad(D0)
    from scipy import ndimage
    r0 = ndimage.uniform_filter1d(r0, 5, mode='wrap')
    P = np.zeros((rows, n, 3)); 
    th_ = (lambda T: thick(az[None], T)) if callable(thick) else (lambda T: thick + 0 * T)
    T = t[:, None] * np.ones(n)
    # hanging columns: over the dome then straight down
    ytop = S.c[1] + S.rad(np.array([[0, 1.0, 0]]))[0]
    dome = 0.45
    for i, tt in enumerate(t):
        # dome part
        u = min(tt / dome, 1); el = 1.5 + (0.15 - 1.5) * u
        D = S.dir(az, np.full(n, el)); r = S.rad(D)
        thk = th_(T[i:i + 1])[0]
        if tt <= dome: Q = S.c + D * (r + thk + puff * math.sin(math.pi * u * 0.5))[:, None]
        else:
            v = (tt - dome) / (1 - dome); y0 = S.c[1] + math.sin(0.15) * r0
            rr = r0 * math.cos(0.15) + thk + puff * (1 - v * 0.5) + flare * v ** 1.6 - curl * sstep(0.8, 1, v) ** 2 + wave * np.sin(v * 9 + az * 3)
            y = y0 + (end - y0) * v
            Q = np.stack([S.c[0] + np.sin(az) * rr, y, S.c[2] + np.cos(az) * rr], 1)
            # stay outside the head
            d = S.sc.d(Q); push = d < thk * 0.6
            if push.any(): Q[push] += S.sc.n(Q[push]) * (thk[push] * 0.6 - d[push])[:, None]
        # fringe columns
        el2 = 1.5 + (fringe - 1.5) * tt; D2 = S.dir(az, np.full(n, el2)); Q2 = S.c + D2 * (S.rad(D2) + thk * (1 - 0.5 * sstep(0.8, 1, tt)))[:, None]
        P[i] = mix(Q, Q2, fr[:, None])
    P = ndimage.uniform_filter1d(P, 3, axis=1, mode='wrap'); P = ndimage.uniform_filter1d(P, 3, axis=0, mode='nearest')
    w = np.sin(az * nr + seed + 1.5 * np.sin(az * 3))[None] * np.ones((rows, 1))
    rad = P - S.c; rad[..., 1] *= 0.3; P = P + unit(rad) * (ridge * w * sstep(0, 0.3, T))[..., None]
    L = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)])
    uv = np.stack([np.broadcast_to(az, T.shape) * S.R * 1.2, L], -1)
    m = grid(P, close_u=True, uv=uv, cap0=True).outward(S.c)
    hair_col(m, col, 0.08, seed); m.paint(mat=mat)
    m.a['ao'] = np.concatenate([(1 - 0.15 * np.clip(-w, 0, 1)).ravel(), [1]])
    if inner:
        # rolled edge and an inner wall
        Q = P[rows // 3:].copy(); cen = np.array([S.c[0], 0, S.c[2]])
        dd = (Q - cen) * [1, 0, 1]; Q2 = Q - unit(dd) * 0.012 * (S.R / 0.1)
        Q2[-1, :, 1] += 0.004
        edge = np.concatenate([P[-1:], (P[-1:] + Q2[-1:]) / 2 - [0, 0.004, 0], Q2[::-1]])
        im = grid(edge, close_u=True); im.paint(hexc(col) * 0.6, mat); im.a['ao'] = np.full(len(im), 0.5)
        # match winding with the outer surface
        if (im.fnormals()[n * 4:n * 6] * ((im.centers()[n * 4:n * 6] - cen) * [1, 0, 1])).sum() > 0: im.flip()
        m = join([m, im])
    m.meta['grid'] = P
    return m
