"""Surface finish for the weapon atlas: wear, grime, scratches, smudges, grip textures and engraved detail.

Blender bakes occlusion only. Everything else is evaluated here, per texel, in each gun's own
millimetre space (+Z forward, +Y up, +X left), so detail stays crisp and continuous across UV seams.
Feature sizes are chosen to survive the 1024 px atlas phones hold.
"""
import math
import numpy as np

F = np.float32


def lin(h):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], F)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(F)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t): return a + (b - a) * t


def mixc(a, b, t): return a + (b - a) * t[:, None]


# ------------------------------------------------------------ noise
_rng = np.random.default_rng(7)
_T = _rng.random(4096, dtype=F)
_P = _rng.integers(0, 4096, 4096)


def vnoise(p):
    """Value noise in 0..1 at points p (n, 3)."""
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); i = i.astype(np.int64)
    x0, y0, z0 = _P[i[:, 0] & 4095], _P[(i[:, 1] + 911) & 4095], _P[(i[:, 2] + 1777) & 4095]
    x1, y1, z1 = _P[(i[:, 0] + 1) & 4095], _P[(i[:, 1] + 912) & 4095], _P[(i[:, 2] + 1778) & 4095]
    g = lambda x, y, z: _T[(x + y * 3 + z * 7) & 4095]
    fx, fy, fz = f[:, 0], f[:, 1], f[:, 2]
    a = g(x0, y0, z0); a = a + (g(x1, y0, z0) - a) * fx
    b = g(x0, y1, z0); b = b + (g(x1, y1, z0) - b) * fx
    c = g(x0, y0, z1); c = c + (g(x1, y0, z1) - c) * fx
    d = g(x0, y1, z1); d = d + (g(x1, y1, z1) - d) * fx
    a = a + (b - a) * fy; c = c + (d - c) * fy
    return a + (c - a) * fz


def fbm(p, size, oct=3, gain=0.5, seed=0):
    q = p / F(size) + F(seed * 17.31 + 3.7); s = 0; w = 1; tot = 0
    for _ in range(oct):
        s = s + vnoise(q) * w; tot += w; w *= gain; q = q * F(2.03) + F(11.1)
    return s / tot


def stretched(p, size, along, k, oct=2, seed=0):
    """Noise drawn out `k` times along a direction."""
    d = np.array(along, F); d /= np.linalg.norm(d)
    t = p @ d
    return fbm(p - (t * (1 - 1 / k))[:, None] * d, size, oct, seed=seed)


def scratches(p, size, seed=0):
    """Sparse hairline scratches in three directions."""
    out = np.zeros(len(p), F)
    for i, d in enumerate(((0.1, 0.15, 1), (0.2, 0.8, 0.6), (0.3, -0.6, 0.8))):
        n = stretched(p, size, d, 28, 1, seed + i * 5)
        line = ss(0.03, 0.0, np.abs(n - 0.5))
        gate = ss(0.64, 0.72, vnoise(p / F(size * 9) + F(i * 31 + seed)))
        out = np.maximum(out, line * gate)
    return out


# ------------------------------------------------------------ materials
# kind: 'metal' bare or blued metal, 'coat' painted or phosphated metal that chips to bare steel,
# 'poly' plastic and rubber, 'wood', 'cloth'.
# col sRGB, rough, metal, wear 0..1, pattern, worn colour.
def M(kind, col, rough, metal=0.0, wear=0.5, pat='grain', worn=None, grime=1.0):
    return dict(kind=kind, col=lin(col), rough=rough, metal=metal, wear=wear, pat=pat, worn=lin(worn) if worn else None, grime=grime)


STEEL = '#a2a6ab'
MATS = {
    'steel':    M('metal', '#5e6268', 0.42, 1.0, 0.75, 'grain', STEEL),
    'blued':    M('metal', '#4e5460', 0.33, 1.0, 0.9, 'brush', '#aeb2b8'),
    'gunmetal': M('metal', '#80848b', 0.34, 1.0, 0.6, 'brush', '#c4c7cc'),
    'dark':     M('metal', '#46494e', 0.44, 1.0, 0.6, 'grain', '#9a9ea4'),
    'park':     M('coat', '#383b3e', 0.55, 0.0, 0.75, 'grain', '#9a9ea3'),
    'bright':   M('metal', '#b9bdc2', 0.30, 1.0, 0.3, 'brush', '#d0d3d6'),
    'alloy':    M('coat', '#8d9497', 0.52, 0.0, 1.0, 'rust', '#b8bcc0', 1.4),
    'worn':     M('metal', '#7d7973', 0.48, 1.0, 1.0, 'rust', '#b0b2b4', 1.4),
    'polymer':  M('poly', '#323335', 0.55, 0.0, 0.5, 'grain'),
    'grip':     M('poly', '#363638', 0.62, 0.0, 0.5, 'check'),
    'rubber':   M('poly', '#313131', 0.82, 0.0, 0.3, 'grain'),
    'wood':     M('wood', '#6a3a20', 0.42, 0.0, 0.5, 'wood'),
    'brass':    M('metal', '#d2ac5c', 0.30, 1.0, 0.3, 'brush', '#e6c680'),
    'copper':   M('metal', '#d08a60', 0.32, 1.0, 0.3, 'brush', '#e8a888'),
    'red':      M('poly', '#7a2018', 0.5, 0.0, 0.3, 'grain'),
    'olive':    M('coat', '#4d543c', 0.6, 0.0, 1.0, 'grain', '#a0a4a8', 1.3),
    'ceramic':  M('poly', '#a39a88', 0.36, 0.0, 0.3, 'grain', grime=1.3),
    'tape':     M('cloth', '#55524a', 0.85, 0.0, 0.0, 'weave'),
    'cable':    M('poly', '#7a2c20', 0.5, 0.0, 0.3, 'grain'),
    'white':    M('poly', '#d8d8d0', 0.5, 0.0, 0.0, 'flat'),
    'void':     M('poly', '#141414', 0.9, 0.0, 0.0, 'flat', grime=0),
    'glow':     M('poly', '#60c8ff', 0.3, 0.0, 0.0, 'flat'),
}
NAMES = list(MATS)


# ------------------------------------------------------------ engraved detail
def sd_box(u, v, cu, cv, hu, hv, r=0.0):
    r = np.minimum(r, np.minimum(hu, hv))
    a, b = np.abs(u - cu) - (hu - r), np.abs(v - cv) - (hv - r)
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r


def sd_seg(u, v, a, b):
    ax, ay = a; bx, by = b[0] - ax, b[1] - ay
    t = np.clip(((u - ax) * bx + (v - ay) * by) / max(bx * bx + by * by, 1e-9), 0, 1)
    return np.hypot(u - ax - bx * t, v - ay - by * t)


def sd_poly(u, v, pts):
    d = np.full(len(u), 1e9, F); inside = np.zeros(len(u), bool)
    for i in range(len(pts)):
        a, b = pts[i - 1][:2], pts[i][:2]
        d = np.minimum(d, sd_seg(u, v, a, b))
        if a[1] != b[1]:
            inside ^= ((a[1] > v) != (b[1] > v)) & (u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(inside, -d, d)


# Stroke lettering on a 3 x 5 grid: 0 1 2 at the bottom up to c d e at the top.
FONT = {'A': '09ce2 68', 'B': '0ce7 6 8720', 'C': 'ec02', 'D': '0cda420', 'E': 'ec02 67', 'F': 'ec0 67', 'G': 'ec0287', 'H': 'c0 e2 68',
        'I': 'ce d1 02', 'K': 'c0 e62', 'L': 'c02', 'M': '0c7e2', 'N': '0c2e', 'O': '0ce20', 'P': '0ce86', 'R': '0ce86 72', 'S': 'ec6820',
        'T': 'ce d1', 'U': 'c02e', 'V': 'c1e', 'W': 'c072e', 'X': 'c2 e0', 'Y': 'c7e 71', 'Z': 'ce02',
        '0': '0ce20', '1': '9d1', '2': 'ce8602', '3': 'ce20 68', '4': 'c68 e2', '5': 'ec6820', '6': 'ec0286', '7': 'ce1', '8': '0ce20 68', '9': '86ce20', '-': '68', '.': '01'}


class Etch:
    """Detail pressed into the surfaces of one gun. Coordinates are (z, y) seen from the side,
    or (z, x) seen from above after `at(view="top")`. `on` names the tagged parts it applies to."""

    def __init__(self, k=1.0):
        self.items = []; self.k = k; self.view = 'side'; self.tag = None; self.side = 0; self.zones = []

    def at(self, tag=None, side=0, view='side'):
        """Following features apply to parts tagged `tag`, on one side (+1 left, -1 right, 0 both)."""
        self.tag, self.side, self.view = tag, side, view; return self

    def _add(self, kind, sdf, box, depth=1.0, wall=None, **kw):
        if isinstance(kw.get('col'), str): kw['col'] = lin(kw['col'])
        self.items.append(dict(kind=kind, sdf=sdf, box=box, depth=depth * self.k, wall=(wall or 1.3) * self.k, view=self.view, tag=self.tag, side=self.side, **kw))

    def seam(self, pts, w=1.6, d=1.0, closed=False):
        """A narrow groove along a polyline."""
        w *= self.k; P = list(pts) + ([pts[0]] if closed else [])
        def f(u, v):
            r = np.full(len(u), 1e9, F)
            for a, b in zip(P, P[1:]): r = np.minimum(r, sd_seg(u, v, a[:2], b[:2]))
            return r - w / 2
        us, vs = [p[0] for p in P], [p[1] for p in P]
        self._add('cut', f, (min(us) - w, min(vs) - w, max(us) + w, max(vs) + w), d, w * 0.6)

    def slot(self, u0, v0, u1, v1, r=2.0, d=1.2, kind='cut', **kw):
        """Rounded rectangular recess. kind 'hole' goes through to darkness, 'raise' stands proud."""
        cu, cv, hu, hv = (u0 + u1) / 2, (v0 + v1) / 2, abs(u1 - u0) / 2, abs(v1 - v0) / 2
        self._add(kind, lambda u, v: sd_box(u, v, cu, cv, hu, hv, r), (cu - hu, cv - hv, cu + hu, cv + hv), d, **kw)

    def shape(self, pts, d=1.2, kind='cut', **kw):
        us, vs = [p[0] for p in pts], [p[1] for p in pts]
        self._add(kind, lambda u, v: sd_poly(u, v, pts), (min(us), min(vs), max(us), max(vs)), d, **kw)

    def hole(self, u0, v0, r, d=3.0, kind='hole', **kw):
        self._add(kind, lambda u, v: np.hypot(u - u0, v - v0) - r, (u0 - r, v0 - r, u0 + r, v0 + r), d, **kw)

    def screw(self, u0, v0, r=3.0, ang=0.6, hexed=False):
        """A screw head in its counterbore, slotted or with a hex socket."""
        self._add('screw', lambda u, v: np.hypot(u - u0, v - v0) - r, (u0 - r, v0 - r, u0 + r, v0 + r), 0.8, 0.8, c=(u0, v0, r, ang, hexed))

    def serrate(self, u0, n, step, v0, v1, slant=0.0, fill=0.5, d=1.2):
        """A run of parallel grooves."""
        w = step * fill; L = n * step
        def f(u, v):
            t = (v - v0) / (v1 - v0); s = u - u0 - slant * t
            i = np.clip(np.floor(s / step), 0, n - 1)
            return sd_box(s - (i + 0.5) * step, v, 0, (v0 + v1) / 2, w / 2, (v1 - v0) / 2, w * 0.3)
        self._add('cut', f, (u0 + min(0, slant), v0, u0 + L + max(0, slant), v1), d, min(1.3, w / self.k * 0.5))

    def rows(self, u0, v0, nu, nv, du, dv, r, stagger=0.0, kind='hole', d=3.0):
        """A grid of round holes."""
        def f(u, v):
            j = np.clip(np.round((v - v0) / dv), 0, nv - 1) if nv > 1 else np.zeros_like(v)
            o = (j % 2) * stagger
            i = np.clip(np.round((u - u0 - o) / du), 0, nu - 1)
            return np.hypot(u - u0 - o - i * du, v - v0 - j * dv) - r
        self._add(kind, f, (u0 - r, v0 - r, u0 + (nu - 1) * du + stagger + r, v0 + (nv - 1) * dv + r), d)

    def texture(self, pts, pat='check', pitch=4.0):
        """Grip texture inside an outline, framed by a groove."""
        self.shape(pts, 0.5, 'tex', pat=pat, pitch=pitch)

    def stamp(self, u0, v0, text, h=4.0, col=None):
        """Roll-marked lettering centred on v0, reading left to right from whichever side it is on."""
        adv = h * 0.85; L = adv * len(text); flip = self.side > 0 and self.view == 'side'
        segs = []
        for ch in text:
            S_ = []
            for stroke in FONT.get(ch, '').split(' '):
                pts = [(int(c, 16) % 3 * 0.3 * h, (int(c, 16) // 3 - 2) * 0.25 * h) for c in stroke]
                S_ += list(zip(pts, pts[1:]))
            segs.append(S_)
        w = max(h * 0.09, 0.35)
        def f(u, v):
            x = (u0 + L - u) if flip else (u - u0); y = v - v0
            i = np.clip((x / adv).astype(int), 0, len(text) - 1); out = np.full(len(u), 1e9, F)
            for j, S_ in enumerate(segs):
                m = np.nonzero(i == j)[0]
                if not len(m): continue
                xx, yy = x[m] - j * adv - h * 0.12, y[m]
                for a, b in S_: out[m] = np.minimum(out[m], sd_seg(xx, yy, a, b))
            return out - w
        box = (u0, v0 - h / 2, u0 + L, v0 + h / 2)
        if col: self._add('paint', f, box, 0.1, 0.5, col=lin(col))
        else: self._add('stamp', f, box, 0.35, 0.5)

    def dot(self, u0, v0, r, col):
        self.hole(u0, v0, r, 0.3, 'paint', col=lin(col))

    def paint(self, u0, v0, u1, v1, col, r=1.0):
        self.slot(u0, v0, u1, v1, r, 0.1, 'paint', col=lin(col))

    # zones in 3D
    def soot(self, c, r, k=1.0):
        """Carbon fouling around a point."""
        self.zones.append(('soot', np.array(c, F), r, k))

    def rub(self, c, r, k=1.0):
        """Holster and handling wear around a point."""
        self.zones.append(('rub', np.array(c, F), r, k))

    def heat(self, z0, z1, k=1.0):
        """Heat tint building along the barrel."""
        self.zones.append(('heat', z0, z1, k))


def pattern(pat, u, v, pitch):
    """Height 0..1 of a grip texture."""
    if pat == 'check':
        a, b = (u + v) / (pitch * 1.414), (u - v) / (pitch * 1.414)
        a, b = np.abs(a - np.round(a)) * 2, np.abs(b - np.round(b)) * 2
        return np.clip((1 - np.maximum(a, b)) * 1.5, 0, 1)
    if pat == 'ribs':
        a = np.abs(v / pitch - np.round(v / pitch)) * 2; return ss(0.1, 0.6, a)
    raise ValueError(pat)


# ------------------------------------------------------------ rasterising the atlas
def raster(size, uv, attrs):
    """Fill per-texel attributes from triangles. uv (t, 3, 2) in 0..1; attrs {name: (t, 3, c)}.
    Returns {name: (size*size, c)} and the triangle index per texel (-1 where empty)."""
    tid = np.full(size * size, -1, np.int32); bary = np.zeros((size * size, 3), F)
    P = uv.astype(np.float64) * size
    lo = np.floor(P.min(1)).astype(int); hi = np.ceil(P.max(1)).astype(int)
    for t in range(len(P)):
        x0, y0 = max(lo[t, 0], 0), max(lo[t, 1], 0); x1, y1 = min(hi[t, 0], size), min(hi[t, 1], size)
        if x1 <= x0 or y1 <= y0: continue
        (ax, ay), (bx, by), (cx, cy) = P[t]
        det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        w1 = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / det
        w2 = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / det
        w0 = 1 - w1 - w2
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        idx = ((Y[m] - 0.5).astype(int) * size + (X[m] - 0.5).astype(int))
        tid[idx] = t; bary[idx] = np.stack([w0[m], w1[m], w2[m]], 1)
    on = np.nonzero(tid >= 0)[0]; T = tid[on]; B = bary[on]
    out = {k: np.einsum('nk,nkc->nc', B, a[T]).astype(F) for k, a in attrs.items()}
    return on, T, out


def edge_distance(P, part, edges, reach):
    """Distance from each texel to the nearest convex edge of its own part, capped at `reach`.
    edges: {part: (e, 2, 3)}."""
    from mathutils.kdtree import KDTree
    # Each part lives in its own far-off copy of space, so one tree serves them all.
    shift = lambda pid: np.stack([(pid % 64) * 4000.0, (pid // 64) * 4000.0, np.zeros_like(pid, float)], -1)
    pts = []
    for pid, E in edges.items():
        A, B = E[:, 0], E[:, 1]; L = np.linalg.norm(B - A, axis=1); n = np.maximum(1, np.ceil(L / (reach / 10)).astype(int))
        rep = np.repeat(np.arange(len(E)), n + 1); start = np.repeat(np.cumsum(n + 1) - (n + 1), n + 1)
        t = (np.arange(len(rep)) - start) / n[rep]
        pts.append(A[rep] + (B - A)[rep] * t[:, None] + shift(np.array(pid)))
    if not pts: return np.full(len(P), reach, F)
    pts = np.concatenate(pts); tree = KDTree(len(pts))
    for i, p in enumerate(pts.tolist()): tree.insert(p, i)
    tree.balance()
    # texels are queried once per small cell, which is plenty for a noisy wear mask
    q = reach / 12; C = np.floor(P / q).astype(np.int64)
    key = ((part.astype(np.int64) * 4096 + (C[:, 0] + 2048)) * 4096 + (C[:, 1] + 2048)) * 4096 + (C[:, 2] + 2048)
    _, first, inv = np.unique(key, return_index=True, return_inverse=True)
    Q = (P[first] + shift(part[first])).tolist(); find = tree.find
    d = np.fromiter((find(p)[2] for p in Q), F, len(Q))
    return np.minimum(d[inv.ravel()], reach)


# ------------------------------------------------------------ shading
def apply_etch(E, S, P, N, tags, tagid, px):
    """Press a gun's engraved detail into its texels."""
    for it in E.items:
        top = it['view'] == 'top'
        u, v, facing = (P[:, 2], P[:, 0], N[:, 1]) if top else (P[:, 2], P[:, 1], N[:, 0])
        u0, v0, u1, v1 = it['box']; wall = max(it['wall'], px * 1.2); m = wall * 3 + 2
        sel = (u > u0 - m) & (u < u1 + m) & (v > v0 - m) & (v < v1 + m)
        if it['tag'] is not None: sel &= tags == tagid.get(it['tag'], -9)
        side = it['side']
        sel &= (facing > 0.3) if (top and side >= 0) or side > 0 else (facing < -0.3) if side < 0 else (np.abs(facing) > 0.3)
        i = np.nonzero(sel)[0]
        if not len(i): continue
        uu, vv = u[i], v[i]; d = it['sdf'](uu, vv).astype(F); k = it['kind']; dep = it['depth']
        inside = ss(wall * 0.5, -wall * 0.5, d); core = ss(0, -wall * 1.5, d)
        lip = ss(wall * 1.8, wall * 0.3, d) * (1 - inside) * min(1, dep / E.k)
        if k == 'cut':
            S['h'][i] -= dep * inside; S['cav'][i] = np.maximum(S['cav'][i], inside * min(1, 0.35 + dep / E.k * 0.4)); S['lip'][i] = np.maximum(S['lip'][i], lip * 0.5)
        elif k == 'hole':
            S['h'][i] -= dep * inside; S['hole'][i] = np.maximum(S['hole'][i], ss(0, -wall, d)); S['lip'][i] = np.maximum(S['lip'][i], lip * 0.4)
        elif k == 'raise':
            S['h'][i] += dep * inside; S['lip'][i] = np.maximum(S['lip'][i], ss(0.2, -wall, d) * (1 - ss(-wall, -wall * 2.5, d)) * 0.6)
            S['cav'][i] = np.maximum(S['cav'][i], lip * 0.5)
        elif k == 'stamp':
            S['h'][i] -= dep * inside; S['stamp'][i] = np.maximum(S['stamp'][i], inside)
        elif k == 'paint':
            S['paint'][i] = np.maximum(S['paint'][i], inside); S['pcol'][i] = mixc(S['pcol'][i], it['col'], inside)
        elif k == 'fill':
            S['fill'][i] = np.where(inside > 0.5, NAMES.index(it['mat']), S['fill'][i]); S['h'][i] -= dep * inside
            S['cav'][i] = np.maximum(S['cav'][i], inside * (1 - core) * 0.8); S['lip'][i] = np.maximum(S['lip'][i], lip * 0.4)
        elif k == 'tex':
            pt = max(it['pitch'], px * 4.5); hgt = pattern(it['pat'], uu, vv, pt)
            frame = ss(wall * 1.2, 0, np.abs(d))
            body = ss(-wall * 0.5, -wall * 2, d)
            S['h'][i] += (hgt - 1) * pt * 0.28 * body - frame * dep
            S['tex'][i] = np.maximum(S['tex'][i], (1 - hgt) * body); S['cav'][i] = np.maximum(S['cav'][i], frame * 0.6)
        elif k == 'screw':
            cu, cv, r, ang, hexed = it['c']; x, y = uu - cu, vv - cv; rr = np.hypot(x, y)
            ca, sa = math.cos(ang), math.sin(ang); a, b = x * ca + y * sa, -x * sa + y * ca
            ring = ss(max(r * 0.22, px), 0, np.abs(rr - r))
            head = ss(r, r * 0.8, rr)
            if hexed: sock = ss(wall * 0.4, -wall * 0.4, np.maximum(np.abs(a), np.maximum(np.abs(a * 0.5 + b * 0.866), np.abs(a * 0.5 - b * 0.866))) - r * 0.45)
            else: sock = ss(max(r * 0.2, px), max(r * 0.2, px) * 0.4, np.abs(b)) * head
            S['h'][i] += (0.5 * (1 - (rr / r) ** 2).clip(0, 1) * head - ring * 0.8 - sock * 0.8) * E.k
            S['cav'][i] = np.maximum(S['cav'][i], np.maximum(ring, sock) * 0.9); S['lip'][i] = np.maximum(S['lip'][i], head * (1 - sock) * 0.4)


def shade(P, N, mat, ao, edge, S, k, px, seed, wear=1.0):
    """Finish for the texels of one gun. k scales feature size, px is one texel in mm."""
    n = len(P)
    col = np.zeros((n, 3), F); rough = np.zeros(n, F); metal = np.zeros(n, F); h = S['h'].copy(); occ = ao.copy()
    mat = np.where(S['fill'] >= 0, S['fill'], mat)
    g = max(px * 2.5, 1.2 * k)                       # finest grain the atlas holds
    broad = fbm(P, 45 * k, 3, seed=seed)
    mid = fbm(P, 11 * k, 3, seed=seed + 1)
    fine = vnoise(P / F(g) + F(seed))
    smudge = ss(0.45, 0.68, fbm(P, 22 * k, 3, 0.6, seed + 2))
    chipn = fbm(P, 5 * k + g, 3, 0.6, seed + 3)
    scr = scratches(P, max(g * 2.2, 3 * k), seed + 4)
    scuff = ss(0.55, 0.75, stretched(P, 6 * k, (0, 0.1, 1), 8, 2, seed + 5)) * ss(0.4, 0.6, mid)
    cav = np.maximum(S['cav'], ss(0.75, 0.25, ao) * 0.8)
    # wear creeps in from convex edges, further where hands and holsters rub
    reach = (1.1 + 1.8 * S['rub']) * k * (0.4 + mid)
    near = 1 - ss(0, 1, edge / reach)
    patch = ss(0.38, 0.62, fbm(P, 18 * k, 2, seed=seed + 11))
    near = np.maximum(near * ss(0.35, 0.7, ao) * (0.55 + 0.6 * patch), S['lip'] * (0.3 + 1.1 * patch))

    for mi in np.unique(mat):
        m = MATS[NAMES[mi]]; i = np.nonzero(mat == mi)[0]
        p, nn = P[i], N[i]; c = np.repeat(m['col'][None], len(i), 0); r = np.full(len(i), m['rough'], F); mt = np.full(len(i), m['metal'], F)
        B, Md, Fn, Sm, Ch, Sc, Sf, Cv = broad[i], mid[i], fine[i], smudge[i], chipn[i], scr[i], scuff[i], cav[i]
        kind, pat = m['kind'], m['pat']; hh = np.zeros(len(i), F)
        if pat == 'flat':
            col[i], rough[i], metal[i] = c, r, mt; continue
        c *= (0.86 + 0.28 * B)[:, None]
        r += (B - 0.5) * 0.12 + (Md - 0.5) * 0.12 + (Fn - 0.5) * 0.06
        w = m['wear'] * wear
        worn = ss(0.45, 0.65, near[i] * w * 1.05 + (Ch - 0.5) * 0.8 + S['rub'][i] * w * 0.5 * ss(0.5, 0.75, Md * 0.6 + Ch * 0.5)) if w > 0 else np.zeros(len(i), F)

        # planar coordinates on the dominant axis
        ax = np.abs(nn).argmax(1)
        u = np.where(ax == 2, p[:, 0], p[:, 2]); v = np.where(ax == 1, p[:, 0], p[:, 1])

        if kind in ('metal', 'coat'):
            if pat == 'brush':
                br = stretched(p, g * 0.9, (0, 0, 1), 40, 2, seed + 6)
                r += (br - 0.5) * 0.16; c *= (0.92 + 0.16 * br)[:, None]; hh += (br - 0.5) * 0.05 * k
            else:
                hh += (Fn - 0.5) * (0.10 if kind == 'coat' else 0.06) * k; c *= (0.95 + 0.1 * Fn)[:, None]
            r += Sm * (0.14 if kind == 'metal' else 0.06) - Sf * 0.08
            c *= (1 - Sm * 0.08)[:, None]
            if pat == 'rust':
                rs = ss(0.6, 0.74, fbm(p, 12 * k, 4, 0.65, seed + 7) + Cv * 0.1)
                c = mixc(c, lin('#5e3a24') * (0.7 + 0.6 * Fn)[:, None], rs * 0.7); r = mix(r, 0.85, rs); mt = mix(mt, 0.0, rs); hh += rs * (Fn - 0.3) * 0.4 * k
                worn = worn * (1 - rs * 0.6)
            if S['heat'][i].any():
                t = S['heat'][i] * (0.7 + 0.6 * Md)
                tint = mixc(mixc(np.ones((len(i), 3), F), np.array([1.25, 1.0, 0.7], F), ss(0.1, 0.45, t)), np.array([0.8, 0.85, 1.35], F), ss(0.45, 0.9, t))
                c *= tint
            # scratches and scuffs bare the metal underneath
            bare = np.maximum(worn, np.maximum(Sc * 0.3 * w, Sf * 0.12 * w))
            bare = np.maximum(bare, S['stamp'][i] * 0.22)
            c = mixc(c, m['worn'] * (0.8 + 0.25 * Md)[:, None], bare * 0.85)
            r = mix(r, 0.32 + (Ch - 0.5) * 0.12, bare); mt = mix(mt, 1.0, ss(0.2, 0.6, bare) if kind == 'coat' else bare)
            hh -= worn * (0.12 if kind == 'coat' else 0.03) * k + Sc * 0.08 * k
        elif kind == 'poly':
            hh += (Fn - 0.5) * 0.12 * k; c *= (0.94 + 0.12 * Fn)[:, None]
            if pat == 'check':
                pt = max(3.6 * k, px * 4.5); t = pattern('check', u, v, pt)
                hh += (t - 1) * pt * 0.28; S['tex'][i] = np.maximum(S['tex'][i], 1 - t)
            # handling polishes and pales plastic
            pol = np.maximum(worn, S['rub'][i] * 0.6 * Md)
            c = c * (1 + pol * 0.6 + Sc * 0.3 * w + Sf * 0.15)[:, None]
            r = mix(r, m['rough'] * 0.62, pol * 0.8) + Sc * 0.1 - Sm * 0.06
            hh -= Sc * 0.08 * k
        elif kind == 'wood':
            q = p * np.array([1, 0.12, 1], F)
            warp = fbm(q, 14, 3, seed=seed + 8)
            ring = np.sin((p[:, 0] * 0.8 + p[:, 2] * 0.5 + warp * 30) * 0.9) * 0.5 + 0.5
            pore = stretched(p, g, (0, 1, -0.22), 14, 2, seed + 9)
            c = mixc(np.repeat(lin('#3e2012')[None], len(i), 0), lin('#7c4a2a'), np.clip(ring * 0.55 + (pore - 0.5) * 0.9 + (B - 0.5) * 0.5 + 0.15, 0, 1))
            r = r + (pore - 0.5) * 0.15 - worn * 0.12; c = c * (1 + worn * 0.35)[:, None]
            hh += (pore - 0.5) * 0.15 - ring * 0.05
        elif kind == 'cloth':
            pt = max(3 * k, px * 4); t = np.sin(u / pt * 6.283) * np.sin(v / pt * 6.283) * 0.5 + 0.5
            hh += t * 0.4 * k; c *= (0.8 + 0.4 * t)[:, None]
        tx = S['tex'][i]
        c *= (1 - 0.35 * tx)[:, None]; r += tx * 0.12; occ[i] *= 1 - 0.4 * tx
        # grime settles in recesses
        gr = np.clip(Cv * m['grime'] * (0.55 + 0.6 * Md), 0, 1)
        c = mixc(c, c * 0.55 + lin('#2a241c') * 0.5, gr * 0.6); r = mix(r, 0.75, gr * 0.6)
        col[i], rough[i], metal[i] = c, r, mt; h[i] += hh

    so = np.clip(S['soot'] * (0.6 + 0.8 * mid), 0, 1)
    col = mixc(col, lin('#262422'), so * 0.8); rough = mix(rough, 0.8, so * 0.8); metal = mix(metal, 0.0, ss(0.5, 0.9, so))
    pa = S['paint'] * (1 - ss(0.62, 0.75, chipn) * 0.8)
    col = mixc(col, S['pcol'], pa); rough = mix(rough, 0.55, pa); metal = mix(metal, 0.0, ss(0.3, 0.6, pa))
    ho = S['hole']
    col = mixc(col, lin('#101010'), ho); rough = mix(rough, 0.9, ho); metal = mix(metal, 0.0, ss(0.3, 0.6, ho))
    occ = occ * (1 - 0.55 * S['cav']) * (1 - 0.85 * ho)
    # a trace of occlusion in the colour keeps recesses legible under direct light
    col *= (0.82 + 0.18 * occ)[:, None]
    return col, np.clip(rough, 0.08, 1), np.clip(metal, 0, 1), np.clip(occ, 0, 1), h


def blank(n):
    z = lambda: np.zeros(n, F)
    return dict(h=z(), cav=z(), lip=z(), hole=z(), stamp=z(), paint=z(), tex=z(), rub=z(), soot=z(), heat=z(), pcol=np.zeros((n, 3), F), fill=np.full(n, -1, np.int32))


def zones(E, S, P):
    for kind, a, b, k in E.zones:
        if kind == 'heat': S['heat'] = np.maximum(S['heat'], ss(a, b, P[:, 2]) * k)
        else:
            d = np.linalg.norm(P - a, axis=1); S[kind] = np.maximum(S[kind], ss(b, b * 0.25, d) * k)


def normals(size, on, P, N, H, T, dPdu, dPdv, strength=1.0):
    """Tangent-space normals (OpenGL convention) from per-texel height."""
    idx = np.full(size * size, -1, np.int32); idx[on] = np.arange(len(on), dtype=np.int32)
    y, x = on // size, on % size
    acc = []
    for dx, dy in ((1, 0), (0, 1)):
        def nb(s):
            xx, yy = x + dx * s, y + dy * s; ok = (xx >= 0) & (xx < size) & (yy >= 0) & (yy < size)
            j = np.where(ok, idx[np.clip(yy, 0, size - 1) * size + np.clip(xx, 0, size - 1)], -1)
            jj = np.maximum(j, 0); d = P[jj] - P
            step = np.linalg.norm((dPdu if dx else dPdv)[T], axis=1)
            good = (j >= 0) & (np.linalg.norm(d, axis=1) < step * 2.5) & ((N[jj] * N).sum(1) > 0.8)
            return jj, good
        (a, ga), (b, gb) = nb(1), nb(-1)
        me = np.arange(len(on)); a = np.where(ga, a, me); b = np.where(gb, b, me)
        acc.append((P[a] - P[b], H[a] - H[b]))
    (d1, h1), (d2, h2) = acc
    # least-norm surface gradient from the two directional differences
    a11, a12, a22 = (d1 * d1).sum(1), (d1 * d2).sum(1), (d2 * d2).sum(1)
    det = a11 * a22 - a12 * a12; ok = det > 1e-10; det = np.where(ok, det, 1)
    s1 = np.where(ok, (a22 * h1 - a12 * h2) / det, 0); s2 = np.where(ok, (a11 * h2 - a12 * h1) / det, 0)
    grad = d1 * s1[:, None] + d2 * s2[:, None]
    grad -= N * (grad * N).sum(1)[:, None]
    gl = np.linalg.norm(grad, axis=1); grad *= (np.minimum(gl * strength, 1.6) / np.maximum(gl, 1e-9))[:, None]
    n2 = N - grad; n2 /= np.linalg.norm(n2, axis=1)[:, None]
    t = dPdu[T] - N * (dPdu[T] * N).sum(1)[:, None]; t /= np.maximum(np.linalg.norm(t, axis=1), 1e-12)[:, None]
    b = np.cross(N, t); b *= np.where((b * dPdv[T]).sum(1) < 0, -1, 1).astype(F)[:, None]
    return np.stack([(n2 * t).sum(1), (n2 * b).sum(1), (n2 * N).sum(1)], 1)


def dilate(img, mask, n=8, fill=None):
    """Bleed island borders outward so mips and downscaling stay clean."""
    img = img.copy(); mask = mask.copy()
    for _ in range(n):
        acc = np.zeros_like(img); cnt = np.zeros(mask.shape, F)
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            m = np.roll(mask, s, ax); acc += np.roll(img, s, ax) * m[..., None]; cnt += m
        new = ~mask & (cnt > 0); img[new] = acc[new] / cnt[new][:, None]; mask |= new
    if fill is not None: img[~mask] = fill
    return img
