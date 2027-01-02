"""Shared strand atlas and card geometry for groomed hair, brows and lashes.
  python3 tests/shrek-the-third/beasts/hero/strands.py      rewrites assets/beasts/strands.webp
strands.webp: R coverage, G tone of each strand, B depth inside the clump (1 on top)."""
import os, sys, math
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

W, H = 2048, 2048
# name: (x, y, w, h) in pixels. Long tiles run from root at the top to tip at the bottom.
# Brow tiles run from the inner end (left) to the tail (right); lash strips hang from the top edge.
TILES = {
    'dense': (0, 0, 256, 1024), 'clump': (256, 0, 256, 1024), 'clump2': (512, 0, 256, 1024), 'wave': (768, 0, 256, 1024),
    'loose': (1024, 0, 128, 1024), 'loose2': (1152, 0, 128, 1024), 'wisp': (1280, 0, 128, 1024), 'fly': (1408, 0, 128, 1024),
    'bound': (1536, 0, 256, 1024), 'bound2': (1792, 0, 256, 1024),
    'tuft': (0, 1024, 256, 512), 'tuft2': (256, 1024, 256, 512), 'curl': (512, 1024, 256, 512), 'fuzz': (768, 1024, 512, 256),
    'short': (768, 1280, 256, 256), 'short2': (1024, 1280, 256, 256),
    'brow_fine': (1280, 1024, 768, 256), 'brow_full': (1280, 1280, 768, 256), 'brow_bushy': (1280, 1536, 768, 256),
    'lash': (0, 1536, 1280, 192), 'lash_short': (0, 1728, 1280, 128), 'lash_low': (0, 1856, 1280, 128),
    'solid': (1280, 1792, 768, 256),
}


def rect(name, pad=4):
    x, y, w, h = TILES[name]
    return ((x + pad) / W, (y + pad) / H, (x + w - pad) / W, (y + h - pad) / H)


def uv(name, a, t):
    x0, y0, x1, y1 = rect(name)
    return np.stack([x0 + (x1 - x0) * np.asarray(a, float), y0 + (y1 - y0) * np.asarray(t, float)], -1)


tone = lambda rng, s=0.22: float(np.clip(rng.normal(0.5, s), 0, 1))


def _bundle(S, rng, w, h, n, groups=6, width=1.5, spread=0.9, gather=0.6, inner=0.6, length=(0.6, 0.98), root=0.05, drift=0.03, wobble=0.006,
            wave=0.0, freq=1.5, taper=0.6, seg=32, point=0.15, alpha=1.0, cross=0.08, even=1.0, feather=0.0):
    """A lock built from sub-clumps. Strands of one sub-clump run together, share a tone and gather to a shared tip,
    so the structure survives at a distance. gather: sub-clumps converge on the centre; inner: strands converge inside each."""
    cx = w / 2; t = np.linspace(0, 1, seg)
    order = rng.permutation(groups)
    edges = np.cumsum(rng.uniform(0.6, 1.4, groups)); edges = np.r_[0, edges / edges[-1]] * 2 - 1
    gw = np.diff(edges) / 2; gc = (edges[:-1] + edges[1:]) / 2
    gl = rng.uniform(length[0] + (length[1] - length[0]) * 0.35, length[1], groups) - point * np.abs(gc)
    gph = rng.uniform(0, 6.28, groups); gt = rng.uniform(-0.22, 0.22, groups); gd = rng.uniform(-1, 1, groups); gr = rng.uniform(0, root, groups)
    half = spread * w / 2
    for layer, g in enumerate(order):
        k = max(2, int(n * gw[g])); base = (layer + 0.5) / groups
        pull = gather * sstep(0.1, 1.0, t)
        cen = gc[g] * (1 - 0.75 * pull) + gd[g] * drift * 2 * t ** 1.5 + drift * np.sin(t * 5 + gph[g]) * t
        if wave: cen = cen + wave * 2 * np.sin(t * 6.28 * freq + gph[g] * 0.08) * sstep(0, 0.35, t)
        wid = gw[g] * (1.25 - inner * sstep(0.15, 1.0, t))
        for i in np.argsort(rng.random(k)):
            o = (i + rng.random()) / k * 2 - 1 if even else float(np.clip(rng.normal(0, 0.5), -1, 1))
            L = min(0.985, gl[g] * rng.uniform(0.86, 1.03) * (1 - 0.10 * abs(o) * inner))
            r0 = gr[g] * 0.5 + rng.uniform(0, root) * 0.6 + feather * abs(gc[g] + o * gw[g]) ** 2
            tt = r0 + (L - r0) * t
            c_ = np.interp(tt, t, cen); w_ = np.interp(tt, t, wid)
            x = c_ + o * w_
            if rng.random() < cross: x = x + rng.normal(0, 0.25) * tt ** 1.5
            x = cx + x * half + wobble * w * np.sin(tt * 6.28 * rng.uniform(0.8, 2.0) + rng.uniform(0, 6.28)) * (0.4 + tt)
            x = np.clip(x, 5, w - 5); y = 5 + tt * (h - 10)
            ww = width * rng.uniform(0.75, 1.25) * (1 - taper * t ** 2)
            a = alpha * rng.uniform(0.85, 1.0) * (0.5 + 0.5 * sstep(0, 0.05, t)) * (1 - 0.5 * sstep(0.88, 1.0, t))
            ridge = 1 - abs(o) ** 1.5
            S.add(np.stack([x, y], 1), ww, a, id=float(np.clip(0.5 + gt[g] + rng.normal(0, 0.12), 0, 1)), depth=float(np.clip(0.15 + 0.45 * base + 0.4 * ridge + rng.normal(0, 0.06), 0, 1)))


def _short(S, rng, w, h, n, width=3.0, spread=0.8, gather=0.3, bend=0.1, length=(0.6, 0.97), taper=0.85, root=0.15, seg=12, alpha=1.0, jit=0.04):
    t = np.linspace(0, 1, seg); cx = w / 2
    for i in rng.permutation(n):
        x0 = (i + rng.uniform(0.1, 0.9)) / n * 2 - 1
        L = rng.uniform(*length); r0 = rng.uniform(0, root); b = bend * rng.uniform(0.5, 1.5) + rng.normal(0, jit)
        x = np.clip(cx + (x0 * spread * (1 - gather * t ** 1.3)) * w / 2 + b * w * t ** 2, 5, w - 5); y = 5 + (r0 + (L - r0) * t) * (h - 10)
        S.add(np.stack([x, y], 1), width * rng.uniform(0.75, 1.2) * (1 - taper * t ** 1.2), alpha * rng.uniform(0.8, 1) * (0.4 + 0.6 * sstep(0, 0.12, t)), id=tone(rng), depth=float(rng.uniform(0.3, 1)))


def _brow(S, rng, w, h, n, width, half, length, messy=0.15, head=0.5, tail=0.25, peak=0.3, clump=0.0):
    """A whole brow. Hairs rise at the head, run along the body and converge on the ridge toward the tail."""
    def env(u): return half * np.interp(u, [0, 0.08, peak, 0.7, 1.0], [head * 0.8, head, 1.0, 0.8, tail])
    cy = h / 2; t = np.linspace(0, 1, 9)
    clumps = rng.uniform(0.05, 0.95, 14)
    for d in np.sort(rng.uniform(0, 1, n)):
        u = rng.uniform(0.02, 0.97)
        if rng.random() > 0.25 + 0.75 * sstep(0.0, 0.2, u): continue
        e = env(u); v = float(np.clip(rng.normal(0, 0.55), -1.25, 1.25))      # -1 top .. 1 bottom
        x, y = 12 + u * (w - 60), cy + v * e
        # direction: upward at the head, along the brow in the body, toward the ridge from either edge
        rise = (1 - sstep(0.02, 0.3, u)) * 0.85
        ang = -rise - 0.15 * (1 - u) - v * 0.40 * sstep(0.1, 0.4, u) + rng.normal(0, messy)
        L = length * rng.uniform(0.65, 1.25) * (0.6 + 0.4 * sstep(0, 0.25, u)) * (1 - 0.3 * sstep(0.8, 1, u))
        bend = 0.35 * (1 - u) + rng.normal(0, messy)
        a_ = ang + bend * t
        step = L / 8
        P = np.stack([x + np.r_[0, np.cumsum(np.cos(a_[:-1]) * step)], y + np.r_[0, np.cumsum(np.sin(a_[:-1]) * step)]], 1)
        if clump:
            c = 12 + clumps[np.argmin(np.abs(clumps - u))] * (w - 60) + L * 0.6
            P[:, 0] += (c - P[-1, 0]) * clump * t ** 2; P[:, 1] += (cy - P[-1, 1]) * clump * 0.5 * t ** 2
        P[:, 0] = np.clip(P[:, 0], 6, w - 6); P[:, 1] = np.clip(P[:, 1], 6, h - 6)
        edge = 1 - 0.5 * sstep(0.8, 1.25, abs(v))
        S.add(P, width * rng.uniform(0.7, 1.25) * (1 - 0.8 * t ** 1.3), edge * rng.uniform(0.75, 1) * (0.5 + 0.5 * sstep(0, 0.2, t)), id=tone(rng), depth=float(d))


def _lash(S, rng, w, h, n, width, gather=0.5, group=5, length=(0.7, 1.0), lean=0.25, alpha=1.0, root=0.0):
    t = np.linspace(0, 1, 10); xs = (np.arange(n) + rng.uniform(0, 1, n)) / n
    ng = max(1, n // group); gc = (np.arange(ng) + rng.uniform(0.2, 0.8, ng)) / ng; gl = rng.uniform(0.8, 1.0, ng)
    for x0 in xs:
        g = min(ng - 1, int(x0 * ng)); L = rng.uniform(*length) * gl[g]
        # lashes fan outward toward the outer corner
        fan = (x0 - 0.3) * lean * h + rng.normal(0, 0.03 * h)
        x = 10 + x0 * (w - 20) + (gc[g] - x0) * (w - 20) * gather * t ** 1.2 + fan * t ** 1.5
        y = 5 + t * L * (h - 12)
        S.add(np.stack([np.clip(x, 6, w - 6), y], 1), width * rng.uniform(0.75, 1.2) * (1 - 0.85 * t ** 1.1), alpha * rng.uniform(0.8, 1.0) * np.ones(10), id=tone(rng, 0.1), depth=1.0)
    if root: S.add(np.array([[10, 6], [w * 0.15, 6], [w * 0.9, 6], [w - 10, 6]]), np.array([0.5, root, root, 0.5]), 1.0, 0.5, 1.0)


def make():
    rng = np.random.default_rng(21); out = np.zeros((H, W, 3)); out[..., 1] = 0.5; out[..., 2] = 0.5
    B = lambda name, *a, **k: (lambda S, w, h: _bundle(S, np.random.default_rng(sum(map(ord, name)) * 7 + len(name)), w, h, *a, **k))
    spec = {
        'dense': B('dense', 560, 7, 1.9, 0.95, 0.25, 0.5, (0.75, 0.98), 0.02, 0.02, point=0.08),
        'clump': B('clump', 340, 5, 1.7, 0.92, 0.6, 0.7, (0.65, 0.98), 0.10, 0.03, feather=0.08),
        'clump2': B('clump2', 280, 4, 1.7, 0.9, 0.75, 0.8, (0.62, 0.98), 0.12, 0.04, feather=0.1),
        'wave': B('wave', 300, 5, 1.7, 0.72, 0.6, 0.7, (0.68, 0.98), 0.10, 0.02, wave=0.05, freq=1.5, seg=48, feather=0.08),
        'loose': B('loose', 80, 3, 1.6, 0.85, 0.6, 0.7, (0.6, 0.98), 0.15, 0.06, 0.012, feather=0.1),
        'loose2': B('loose2', 50, 4, 1.6, 0.85, 0.4, 0.5, (0.55, 0.98), 0.15, 0.08, 0.015, feather=0.1),
        'wisp': B('wisp', 16, 2, 1.5, 0.7, 0.5, 0.6, (0.55, 0.98), 0.15, 0.12, 0.02, cross=0.2),
        'fly': B('fly', 5, 2, 1.4, 0.6, 0.1, 0.2, (0.6, 0.98), 0.2, 0.2, 0.04, cross=0.3),
        'bound': B('bound', 480, 7, 1.9, 0.93, 0.15, 0.35, (0.97, 0.99), 0.02, 0.02, taper=0.1, point=0.0),
        'bound2': B('bound2', 260, 4, 1.8, 0.9, 0.5, 0.55, (0.96, 0.99), 0.12, 0.03, taper=0.2, point=0.0, feather=0.1),
        'tuft': B('tuft', 240, 4, 2.1, 0.92, 0.8, 0.8, (0.7, 0.98), 0.10, 0.03, taper=0.7, seg=16, feather=0.1),
        'tuft2': B('tuft2', 170, 5, 2.1, 0.9, 0.5, 0.7, (0.55, 0.98), 0.12, 0.05, taper=0.7, seg=16, feather=0.1),
        'curl': B('curl', 180, 4, 2.0, 0.6, 0.7, 0.7, (0.65, 0.98), 0.08, 0.02, wave=0.12, freq=2.0, seg=48),
        'fuzz': lambda S, w, h: _short(S, rng, w, h, 160, 1.8, 0.94, 0.0, 0.03, length=(0.3, 0.97), root=0.3),
        'short': lambda S, w, h: _short(S, rng, w, h, 22, 4.0, 0.8, 0.45, 0.08),
        'short2': lambda S, w, h: _short(S, rng, w, h, 12, 4.2, 0.8, 0.25, -0.06, length=(0.5, 0.97)),
        'brow_fine': lambda S, w, h: _brow(S, rng, w, h, 620, 2.6, 62, 62, 0.10, 0.75, 0.3, 0.25),
        'brow_full': lambda S, w, h: _brow(S, rng, w, h, 900, 3.0, 70, 70, 0.14, 0.85, 0.4, 0.3),
        'brow_bushy': lambda S, w, h: _brow(S, rng, w, h, 800, 3.8, 72, 95, 0.24, 0.95, 0.6, 0.35, 0.35),
        'lash': lambda S, w, h: _lash(S, rng, w, h, 150, 3.6, 0.6, 5, (0.72, 1.0), 0.3, root=5),
        'lash_short': lambda S, w, h: _lash(S, rng, w, h, 110, 3.2, 0.4, 4, (0.6, 1.0), 0.2, root=4),
        'lash_low': lambda S, w, h: _lash(S, rng, w, h, 60, 2.6, 0.4, 3, (0.5, 1.0), 0.2, 0.8),
        'solid': B('solid', 1500, 16, 2.6, 1.0, 0.0, 0.1, (0.97, 0.99), 0.0, 0.005, taper=0.0, seg=8, point=0.0, cross=0.0),
    }
    for name, (x, y, w, h) in TILES.items():
        S = Strokes(); spec[name](S, w, h); im = S.draw(w, h)
        yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
        if name == 'solid': im[..., 0] = 1; im[..., 2] = 0.3 + 0.6 * im[..., 2]
        if name in ('dense', 'bound'):
            side = sstep(0.47, 0.38, np.abs(xx - 0.5))
            core = (sstep(0.72, 0.5, yy) if name == 'dense' else sstep(1.0, 0.95, yy)) * side * sstep(0.0, 0.04, yy)
            im[..., 2] = np.where(im[..., 0] < 0.3, 0.1, im[..., 2]); im[..., 0] = np.maximum(im[..., 0], core)
        if name in ('clump', 'clump2', 'wave', 'bound2', 'tuft', 'tuft2', 'curl'):
            # fill pinholes inside the body of the lock
            body = ndimage.gaussian_filter(im[..., 0], (10, 3)); im[..., 0] = np.maximum(im[..., 0], sstep(0.55, 0.8, body) * sstep(0.8, 0.5, yy))
        if name.startswith('brow'):
            # a soft bed of shadow under the hairs
            bed = ndimage.gaussian_filter(im[..., 0], 7); im[..., 0] = np.maximum(im[..., 0] * 0.92, np.clip(bed * 1.0 - 0.2, 0, 0.6))
            im[..., 0] *= sstep(0.0, 0.04, xx) * sstep(1.0, 0.96, xx) * sstep(0.5, 0.42, np.abs(yy - 0.5))
        m = im[..., 0] > 0.08
        if m.any() and not m.all():
            idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
            for k in (1, 2): im[..., k] = im[..., k][tuple(idx)]
        out[y:y + h, x:x + w] = im[..., :3]
    return out


# ---------------------------------------------------------------- card geometry
def sheet(G, tile, N=None, flip=False, t=None, a=None):
    """Card from a (rows, cols, 3) grid whose rows run root to tip. N: shading normals (rows, cols, 3) or (3,)."""
    G = np.asarray(G, float); R, C = G.shape[:2]
    if t is None:
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))]; t = seg / max(seg[-1], 1e-9)
    a = np.linspace(0, 1, C) if a is None else np.asarray(a, float)
    A_, T_ = np.meshgrid(a, t)
    m = grid(G, uv=uv(tile, 1 - A_ if flip else A_, T_))
    m.a = {'kuv': m.a['uv'], 'duv': np.stack([A_.ravel(), T_.ravel()], 1)}
    m.meta = {'notex': True, 'noocc': True, 'strand': True, 'norebind': True, 'nohelp': True}
    if N is not None:
        N = norm(np.broadcast_to(np.asarray(N, float), G.shape)).reshape(-1, 3)
        if (m.fnormals() * N[m.f[:, 0]]).sum() < 0: m.f = m.f[:, ::-1].copy()
        m.n = N.copy()
    return m


def ribbon(P, N, width, tile, flip=False, across=1, cup=0.0, side=None, shade_n=None):
    """A strip along path P (k, 3) facing N. width: scalar or per point."""
    P = np.asarray(P, float); k = len(P); N = norm(np.broadcast_to(np.asarray(N, float), P.shape))
    T = norm(np.gradient(P, axis=0))
    B = norm(np.cross(T, N)) if side is None else norm(np.broadcast_to(np.asarray(side, float), P.shape))
    w = np.broadcast_to(np.asarray(width, float), (k,))
    a = np.linspace(-1, 1, across + 1)
    G = P[:, None] + B[:, None] * (a[None, :, None] * w[:, None, None] * 0.5) - N[:, None] * (cup * w[:, None, None] * a[None, :, None] ** 2)
    S = N if shade_n is None else np.broadcast_to(np.asarray(shade_n, float), P.shape)
    return sheet(G, tile, np.repeat(S[:, None], across + 1, 1), flip)


def tint(m, col, tip=None, ao=1.0, rnd=0.5, alpha=1.0, gloss=0.5):
    """Colour a card. col: root colour or per-vertex colours; tip: colour reached at the tip."""
    n = len(m.v); t = m.a['duv'][:, 1:2]
    c = np.broadcast_to(rgb(col) if isinstance(col, str) or np.ndim(col) == 1 else np.asarray(col, float), (n, 3)).copy()
    if tip is not None: c = c + (rgb(tip) - c) * sstep(0.05, 1.0, t)
    f = lambda v: np.broadcast_to(np.asarray(v, float), (n,)).copy()
    m.a['scol'] = np.c_[c, f(gloss)]; m.a['col'] = c
    m.a['ao'] = f(ao); m.a['p1'] = f(rnd); m.a['alpha'] = f(alpha)
    return m


def join(ms):
    m = merge(ms); m.a.pop('kuv', None); m.a['kuv'] = np.vstack([x.a['kuv'] for x in ms])
    m.meta = {'notex': True, 'noocc': True, 'strand': True, 'norebind': True, 'nohelp': True, 'noao': True}
    return m


def mat():
    from surf import M
    return M('hair', '#808080')


if __name__ == '__main__':
    from surf import save_img
    img = make(); p = save_img(os.path.join(OUT, 'strands.webp'), img, 84)
    print(p, os.path.getsize(p))
    if os.path.isdir('/tmp/s3p'): save_img('/tmp/s3p/strands.jpg', img[..., 0] * (0.5 + 0.5 * img[..., 1]))
