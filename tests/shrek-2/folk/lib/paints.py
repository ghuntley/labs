"""Paint functions for cloth, leather, metal and trims. Each takes a Texels and edits it in place."""
import numpy as np
from kit import *
from surf import M, Mat


def vary(amt=0.08, scale=6, col2=None, a2=0.4, seed=0):
    def f(t):
        n = fbm(t.P, scale, 3, seed); t.mul(1 + amt * n + amt * 0.5 * fbm(t.P, scale * 6, 2, seed + 1))
        if col2 is not None: t.tone(col2, np.clip(0.5 + 0.8 * fbm(t.P, scale * 0.7, 3, seed + 5), 0, 1) * a2)
        t.rough = t.rough + 0.05 * n
    return f


def grime(y0, y1, col='#4a3a28', amt=0.5, scale=9, seed=3):
    """Dirt rising from y0 (full) to y1 (none)."""
    def f(t):
        n = fbm(t.P, scale, 4, seed); g = sstep(y1, y0, t.y + n * (y1 - y0) * 0.5)
        t.tone(col, g * amt * (0.6 + 0.4 * sstep(-0.3, 0.4, fbm(t.P, scale * 3, 2, seed + 1))))
    return f


def stains(col='#6a5a40', amt=0.35, scale=7, cover=0.3, seed=11, where=None):
    def f(t):
        n = fbm(t.P, scale, 4, seed) + 0.25 * fbm(t.P, scale * 5, 2, seed + 2)
        th = 0.45 - cover; m = sstep(th, th + 0.12, n) * (0.55 + 0.45 * sstep(th + 0.25, th + 0.05, n))
        if where is not None: m = m * where(t)
        t.tone(col, m * amt)
    return f


def edge_wear(col, width=0.02, amt=0.6, key='edge', dark=False):
    def f(t):
        e = t.get(key, 1.0); n = fbm(t.P, 40, 2, 7)
        t.tone(col, sstep(width, 0, e + n * width * 0.6) * amt)
    return f


def trim(col, width=0.03, at=0.0, key='edge', rough=None, metal=0.0, h=0.0015, pattern=None, col2=None, soft=0.002, dm=0):
    """Band along an edge. pattern(u, v)->0..1 mixes col2, with u along the edge in metres and v 0..1 across."""
    def f(t):
        e = t.get(key, 1.0) - at; m = sstep(-soft, soft, e) * sstep(width + soft, width - soft, e) if at > 0 else sstep(width + soft, width - soft, e)
        c = np.tile(rgb(col), (t.n, 1)); hh = np.ones(t.n) * h
        if pattern is not None:
            u = t['u'] if 'u' in t.a else (t.uv[:, 0]); p = np.clip(pattern(u, np.clip(e / width, 0, 1)), 0, 1)
            if col2 is not None: c = lerp(c, rgb(col2), p[:, None])
            hh = h * (0.5 + p)
        t.put(c, m, dm); t.h = t.h + hh * m * sstep(0, 0.004, np.minimum(e + (0.004 if at == 0 else 0), width - e))
        if rough is not None: t.rough = lerp(t.rough, rough, m)
        if metal: t.mask = np.maximum(t.mask, m * metal)
    return f


def folds(amt=0.004, freq=30, d=(0, 1, 0), warp=3.0, seed=0, shade=0.10, where=None, sharp=False):
    """Wrinkle relief in the given direction (crests perpendicular to d)."""
    d = norm(d)
    def f(t):
        ph = (t.P @ d) * freq + warp * fbm(t.P, freq * 0.08, 2, seed)
        s = np.sin(ph); s = (np.abs(s) * 1.6 - 0.9) if sharp else s
        w = np.clip(0.55 + 0.9 * fbm(t.P, freq * 0.12, 2, seed + 4), 0, 1)
        if where is not None: w = w * where(t)
        t.h = t.h + s * w * amt; t.mul(1 + shade * s * w - shade * 0.3 * w)
    return f


def seams(lines, width=0.003, depth=0.0015, dark=0.25, stitch=None):
    """lines: list of f(t)->signed distance in metres to a seam."""
    def f(t):
        for ln in lines:
            d = ln(t); g = np.exp(-(d / width) ** 2); t.h = t.h - g * depth; t.mul(1 - g * dark)
            if stitch is not None:
                u = t.x * 0.7 + t.y + t.z * 0.7; dash = (np.sin(u * 2 * np.pi / 0.012) > 0.1) * np.exp(-((np.abs(d) - width * 3) / (width * 0.6)) ** 2)
                t.mix(stitch, dash * 0.8); t.h = t.h + dash * depth * 0.5
    return f


def plaid(c2, c3=None, size=0.08, amt=0.5, coord=None, dm=0):
    def f(t):
        u, v = coord(t) if coord else (t.u, t.v)
        a = sstep(0.3, 0.26, np.abs((u / size) % 1 - 0.5) ) ; b = sstep(0.3, 0.26, np.abs((v / size) % 1 - 0.5))
        t.put(c2, (a + b) * 0.5 * amt * 1.4, dm)
        if c3 is not None:
            l = (np.abs((u / size + 0.5) % 1 - 0.5) < 0.04) | (np.abs((v / size + 0.5) % 1 - 0.5) < 0.04); t.mix(c3, l * amt)
    return f


def stripes(c2, size=0.05, duty=0.5, axis=0, amt=1.0, coord=None, dm=0):
    def f(t):
        u = coord(t) if coord else t.uv[:, axis]; q = (u / size) % 1; s = 0.06
        t.put(c2, (sstep(0, s, q) * sstep(duty + s, duty, q)) * amt, dm)
    return f


def dots(c2, size=0.05, r=0.18, amt=1.0, coord=None, metal=0.0, h=0.0, dm=0):
    def f(t):
        u, v = coord(t) if coord else (t.u, t.v); j = np.floor(v / size); x = ((u / size + 0.5 * (j % 2)) % 1 - 0.5); y = (v / size) % 1 - 0.5
        m = sstep(r, r * 0.7, np.hypot(x, y)); t.put(c2, m * amt, dm); t.h = t.h + m * h
        if metal: t.mask = np.maximum(t.mask, m * metal)
    return f


def lining(col, amt=1.0, dm=0):
    def f(t): t.put(col, t['lining'] * amt, dm)
    return f


def cyl(t, cx=0.0, cz=0.0, r=0.2):
    """Cylindrical pattern coords around a vertical axis."""
    return np.arctan2(t.x - cx, t.z - cz) * r, t.y


# trim patterns (u metres, v 0..1)
def p_zig(n=0.03): return lambda u, v: sstep(0.16, 0.08, np.abs(v - (0.2 + 0.6 * np.abs((u / n) % 1 * 2 - 1))))
def p_dots(n=0.02): return lambda u, v: sstep(0.32, 0.22, np.hypot(((u / n) % 1 - 0.5), (v - 0.5)))
def p_diamond(n=0.03): return lambda u, v: sstep(0.5, 0.4, np.abs((u / n) % 1 - 0.5) + np.abs(v - 0.5))
def p_lines(): return lambda u, v: ((np.abs(v - 0.15) < 0.07) | (np.abs(v - 0.85) < 0.07)) * 1.0
def p_scroll(n=0.05):
    def f(u, v):
        x = (u / n) % 1; w = 0.5 + 0.28 * np.sin(x * 2 * np.pi)
        a = sstep(0.1, 0.05, np.abs(v - w)); cx = np.where(x < 0.5, 0.25, 0.75); cy = np.where(x < 0.5, 0.42, 0.58)
        r = np.hypot((x - cx) * 1.6, v - cy); return np.maximum(a, sstep(0.07, 0.03, np.abs(r - 0.16)))
    return f
def p_both(*ps): return lambda u, v: np.maximum.reduce([p(u, v) for p in ps])


# ---- ready-made materials
def fabric(col, cls='cloth', rough=None, v=0.07, fold=0.0, ffreq=28, fdir=(0, 1, 0), extra=(), **kw):
    ps = [vary(v, 5, seed=sum(map(ord, col)) % 97 if isinstance(col, str) else 1)]
    if fold: ps.append(folds(fold, ffreq, fdir))
    return M(cls, col, rough, ps + list(extra), **kw)


def leather(col, rough=0.5, wear='#a08060', extra=(), **kw):
    return M('leather', col, rough, [vary(0.12, 9, seed=4), stains('#1e140c', 0.25, 12, 0.3), edge_wear(wear, 0.012, 0.45)] + list(extra), **kw)


def metal(col='#d8a848', rough=0.3, extra=(), **kw):
    def f(t):
        n = fbm(t.P, 30, 3, 2); t.mul(1 + 0.10 * n); t.rough = t.rough + 0.10 * n
        g = sstep(0.1, 0.5, fbm(t.P, 14, 3, 9)); t.tone(rgb(col) * 0.45, g * 0.5); t.rough = t.rough + g * 0.2
    return M('metal', col, rough, [f] + list(extra), **kw)


GOLD = '#e0b04a'; SILVER = '#c8ccd4'; BRASS = '#b08a48'; IRON = '#6a6c70'


class EdgeField:
    """Exact distance to a set of edge polylines, evaluated per texel."""
    def __init__(self, lines, closed=True):
        from scipy.spatial import cKDTree
        pts, us = [], []
        for L in lines:
            L = np.asarray(L, float)
            if closed: L = np.vstack([L, L[:1]])
            d = np.linalg.norm(np.diff(L, axis=0), axis=1).sum()
            if d < 1e-4: continue
            n = max(4, int(d / 0.002)); Q = resample(L, n); pts.append(Q); us.append(np.linspace(0, d, n))
        self.tree = cKDTree(np.vstack(pts)) if pts else None; self.u = np.concatenate(us) if us else None

    def __call__(self, P):
        if self.tree is None: return np.full(len(P), 9.0), np.zeros(len(P))
        return self.tree.query(P, distance_upper_bound=0.5)


def edged(mat, raw, skip=None, pick=None):
    """Material whose 'edge' and 'u' come from the true boundary of mesh `raw`."""
    w = raw.weld(1e-5) if 'uv' in raw.a else raw; lines = []
    for L in loops(w):
        P = w.v[L]
        if len(L) < 6: continue
        if skip is not None and skip(P): continue
        if pick is not None and not pick(P): continue
        lines.append(P)
    F = EdgeField(lines)
    def pre(t):
        d, i = F(t.P)
        if F.tree is not None:
            ok = np.isfinite(d); t.a = dict(t.a); t.a['edge'] = np.where(ok, d, 0.5); t.a['u'] = np.where(ok, F.u[np.minimum(i, len(F.u) - 1)], 0)
    ps = mat.paint if isinstance(mat.paint, (list, tuple)) else ([mat.paint] if mat.paint else [])
    return mat.but(paint=[pre] + list(ps))
