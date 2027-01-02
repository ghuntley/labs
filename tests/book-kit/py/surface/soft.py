"""Authored surfaces for interiors, textiles and nature. Registered into gen.G on import.

Some start from a generated picture kept in `art.tar` of the shared library. Pictures are made seamless here
and given relief, roughness and grain taken from scans."""
import os, tarfile
import numpy as np, cv2
from . import sources
from .hard import Sheet, Mat, box, circ, split, scan_grain, lin
from .texlib import *
from .gen import gen, DARK, STEEL, GUN, RUBBER

ART = 'art:'


def art(name):
    """A generated source picture (sRGB float)."""
    from . import STORE
    d = os.path.join(sources.SRC, 'art')
    f = os.path.join(d, name + '.jpg')
    if not os.path.exists(f):
        os.makedirs(sources.SRC, exist_ok=True)
        with tarfile.open(os.path.join(STORE, 'art.tar')) as t:
            t.extractall(sources.SRC, filter='data')
    return load(f)


def _cut(err):
    """Least-cost vertical path through err. -> column per row."""
    H, W = err.shape
    acc = err.copy()
    for y in range(1, H):
        p = acc[y - 1]
        acc[y] += np.minimum(p, np.minimum(np.r_[np.inf, p[:-1]], np.r_[p[1:], np.inf]))
    path = np.zeros(H, int); path[-1] = acc[-1].argmin()
    for y in range(H - 1, 0, -1):
        x = path[y]; lo = max(x - 1, 0)
        path[y - 1] = lo + acc[y - 1, lo:x + 2].argmin()
    return path


def _join(a, ov, feather=6):
    """Makes a wrap horizontally by overlapping its ends over ov columns along a least-visible cut."""
    W = a.shape[1] - ov
    L, R = a[:, :ov], a[:, W:]
    err = cv2.GaussianBlur(((L - R) ** 2).sum(-1), (0, 0), 2)
    err[:, :feather] += 10; err[:, -feather:] += 10
    p = _cut(err)
    m = (np.arange(ov)[None, :] < p[:, None]).astype(np.float32)
    m = cv2.GaussianBlur(m, (0, 0), feather / 2)[..., None]
    out = a[:, :W].copy()
    out[:, :ov] = R * m + L * (1 - m)
    return out


def period(a, axis, lo=0.55, hi=0.92):
    """Length along axis at which a picture best repeats."""
    g = cv2.resize(luma(a), (256, 256), interpolation=cv2.INTER_AREA)
    g = g - g.mean()
    if axis == 0:
        g = g.T
    best, bp = -1, int(256 * hi)
    for p in range(int(256 * lo), int(256 * hi)):
        x, y = g[:, :256 - p], g[:, p:]
        c = (x * y).sum() / (np.sqrt((x * x).sum() * (y * y).sum()) + 1e-6)
        if c > best:
            best, bp = c, p
    return int(bp / 256 * a.shape[axis])


def seamless(a, n, patterned=False, ov=0.12):
    o = int(a.shape[1] * ov)
    if patterned:
        px, py = period(a, 1), period(a, 0)
        o = min(o, a.shape[1] - px, a.shape[0] - py)
        a = a[:py + o, :px + o]
    a = _join(a, o)
    a = _join(a.transpose(1, 0, 2).copy(), o).transpose(1, 0, 2)
    return cv2.resize(np.ascontiguousarray(a), (n, n), interpolation=cv2.INTER_CUBIC if n > a.shape[0] else cv2.INTER_AREA).clip(0, 1)


def tone(c, alb=None, sat=1.0, con=1.0, flat=0.5):
    """sRGB picture -> graded linear albedo."""
    from .process import grade
    return grade(c, dict(alb=alb, sat=sat, con=con, flat=flat), False)


def relief(c, n, fine=0.004, broad=0.03):
    """Plausible height from a picture's shading."""
    y = luma(to_srgb(c))
    h = (y - blur(y, n * broad)) + 0.5 * (y - blur(y, n * fine))
    return norm01(blur(h, n / 1500), 1, 99)


def out(c, h, r, depth_px, ao=None, m=None, gn=None, e=None):
    n = h.shape[0]
    nrm = normal_from_height(h.astype(np.float32), depth_px)
    if gn is not None:
        nrm = blend_normals(nrm, gn)
    if ao is None:
        ao = ao_from_height(h, depth_px, n / 40)
    o = dict(c=np.clip(c, 0, 1).astype(np.float32), n=nrm.astype(np.float32), r=np.clip(r * np.ones_like(h), 0.05, 1).astype(np.float32),
             m=(np.zeros_like(h) if m is None else m).astype(np.float32), ao=np.clip(ao, 0, 1).astype(np.float32), h=np.clip(h, 0, 1).astype(np.float32))
    if e is not None:
        o['e'] = e
    return o


def gnorm(g, k):
    return scale_normal(g['n'], k)


# ------------------------------------------------------------------ textiles and paper
@gen('rug', uses=(ART + 'rug', 'acg:Carpet016'))
def rug(n):
    c = tone(seamless(art('rug'), n, True), 0.09, 0.85, 1.0, 0.6)
    g = scan_grain(n, 1.6, 'acg:Carpet016', 0.8)
    wear = fbm(n, 3, 3, 5)
    c = c * (0.8 + 0.4 * g['c'])[..., None]
    c = c + (luma(c)[..., None] * 1.3 - c) * (sstep(0.6, 0.9, wear) * 0.25)[..., None]
    h = norm01(relief(c, n) * 0.5 + g['c'] * 0.5)
    return out(c, h, 0.92 + (g['r'] - 0.5) * 0.1, n / 400, 0.75 + 0.25 * h, gn=gnorm(g, 0.6))


@gen('damask', uses=(ART + 'damask', 'acg:Paper001'))
def damask(n):
    p = seamless(art('damask'), n, True)
    y = luma(p)
    y = (y - blur(y, n / 6)) / (y.std() + 1e-4)
    motif = sstep(0.2, -0.6, blur(y, n / 1200))
    g = scan_grain(n, 1.0, 'acg:Paper001', 0.5)
    c = lin('#b9b3a8') * (1 - 0.32 * motif)[..., None] * (0.95 + 0.1 * g['c'])[..., None]
    h = blur(motif, n / 900) * 0.7 + g['c'] * 0.3
    return out(c, h, 0.85 - 0.3 * motif, n / 1500, np.ones_like(h))


@gen('wallpaper50s', uses=(ART + 'wallpaper50s', 'acg:Paper001'))
def wallpaper50s(n):
    c = tone(seamless(art('wallpaper50s'), n, True), 0.55, 0.8, 1.0, 0.3)
    g = scan_grain(n, 1.0, 'acg:Paper001', 0.5)
    c = c * (0.95 + 0.1 * g['c'])[..., None]
    h = g['c'] * 0.6 + relief(c, n) * 0.4
    return out(c, h, 0.85, n / 2500, np.ones_like(h))


@gen('quilt', uses=(ART + 'quilt', 'ph:rough_linen'))
def quilt(n):
    c = tone(cv2.resize(art('quilt'), (n, n), interpolation=cv2.INTER_CUBIC).clip(0, 1), 0.25, 0.8, 1.0, 0.2)
    g = scan_grain(n, 1.2, 'ph:rough_linen', 0.3)
    u, v = grid(n)
    fu, fv = (u * 6) % 1, (v * 6) % 1
    d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv))
    puff = 1 - np.exp(-d * 9)
    wr = fbm(n, 5, 12, 4)
    # diagonal quilting stitch through each patch
    st = np.minimum(np.abs(fu - fv), np.abs(fu + fv - 1))
    h = np.clip(puff * 0.8 + (wr - 0.5) * 0.3 - 0.12 * np.exp(-(st / 0.02) ** 2) + 0.1, 0, 1)
    c = c * (0.88 + 0.24 * g['c'])[..., None] * (0.8 + 0.2 * puff)[..., None]
    return out(c, h, 0.9, n / 1.2 * 0.012, 0.6 + 0.4 * puff, gn=gnorm(g, 0.5))


@gen('fur', uses=(ART + 'fur',))
def fur(n):
    c = tone(seamless(art('fur'), n, ov=0.2), 0.25, 0.3, 0.7, 0.7)
    h = relief(c, n, 0.003, 0.04)
    return out(c, h, 0.85 + (h - 0.5) * 0.1, n / 600, 0.75 + 0.25 * h)


# ------------------------------------------------------------------ nature
@gen('birch', uses=(ART + 'birch',))
def birch(n):
    c = tone(seamless(art('birch'), n, ov=0.15), 0.42, 0.8, 1.0, 0.6)
    h = relief(c, n, 0.003, 0.03)
    return out(c, h, 0.85 - 0.3 * h, n / 1.2 * 0.006)


@gen('straw', uses=(ART + 'straw',))
def straw(n):
    p = seamless(art('straw'), n, ov=0.15)
    c = tone(p, 0.2, 0.75, 0.8, 0.6)
    h = norm01(blur(luma(p), n / 700), 2, 98)
    return out(c, h, 0.8 + 0.15 * (1 - h), n / 1.5 * 0.02)


@gen('membrane', uses=(ART + 'membrane',))
def membrane(n):
    c = tone(seamless(art('membrane'), n, ov=0.2), 0.2, 0.9, 1.2, 0.6)
    f1, f2, _ = worley(512, 7, 4)
    lobes = resize(norm01(1 - f1), n)
    h = norm01(relief(c, n, 0.006, 0.06) * 0.6 + lobes * 0.4)
    return out(c, h, 0.3 + 0.3 * (1 - h), n / 2.0 * 0.04)


# ------------------------------------------------------------------ hard surfaces
def lamp(S, x, y, r, col, lit, top, bezel):
    S.add(x, y, r * 1.4, r * 1.4, lambda u, v: circ(u, v, r * 1.35), top, r * 0.3, bezel)
    k = lin(col)
    S.add(x, y, r, r, lambda u, v: circ(u, v, r), top + r * 0.4, r * 0.8, Mat(k * (0.8 if lit else 0.25), 0.2, 0, 0), soft=1)
    if lit:
        S.glow(x, y, r, r, lambda u, v: circ(u, v, r * 0.95), hexc(col))


@gen('computer60s')
def computer60s(n):
    """Front of a 1960s mainframe, 1.6 m: lamp matrices, toggles, tape reels and meters."""
    Z, D = 1.6, 0.025
    S = Sheet(n, Z, D, DARK, 21)
    rng = S.rng
    BODY, FACE, BLK, CREAM = Mat('#8d949a', 0.45), Mat('#b9b6aa', 0.5), Mat('#2a2c2e', 0.5, 0, 0.3), Mat('#d8d2c0', 0.5, 0, 0)
    BLUE, RED = Mat('#4a5f78', 0.45), Mat('#9a3a2c', 0.4, 0, 0)
    top = 0.014
    cols = ['#ffb040', '#ff5030', '#ffe8b0', '#60d080']
    for bx in (0.0, 0.8):
        S.plate(bx, 0, bx + 0.8, Z, top, BODY, gap=0.003)
        x0, x1 = bx + 0.05, bx + 0.75
        # lamp matrix
        cx, cy, hw, hh = S.plate(x0, 0.06, x1, 0.56, top + 0.004, BLK, gap=0.002)
        for j in range(8):
            col = cols[(j // 2 + int(bx > 0)) % 4] if j % 4 else cols[0]
            S.text(cx - hw + 0.05, cy - 0.19 + j * 0.054, f'R{j}', 0.016, CREAM)
            for i in range(16):
                lamp(S, cx - hw + 0.11 + i * 0.035, cy - 0.19 + j * 0.054, 0.008, col, rng.random() < 0.45, top + 0.006, GUN)
        if bx == 0:
            # tape transport
            cx, cy, hw, hh = S.plate(x0, 0.6, x1, 1.2, top - 0.004, BLUE, gap=0.002)
            S.inset(cx, cy, hw - 0.03, hh - 0.03, 0.006, 0.004, mat=BLK)
            for s in (-1, 1):
                rx, ry = cx + s * 0.16, cy - 0.06
                S.add(rx, ry, 0.14, 0.14, lambda u, v: circ(u, v, 0.135), top - 0.004, 0.003, STEEL)
                S.add(rx, ry, 0.11, 0.11, lambda u, v: np.maximum(circ(u, v, 0.1 if s < 0 else 0.075), -circ(u, v, 0.05)), top - 0.003, 0.002, Mat('#4a3020', 0.35, 0, 0))
                for k in range(3):
                    a = k * 2.094 + s
                    S.cut(rx + 0.085 * np.cos(a), ry + 0.085 * np.sin(a), 0.03, 0.03, lambda u, v: circ(u, v, 0.028), 0.004, 0.002, DARK)
                S.add(rx, ry, 0.04, 0.04, lambda u, v: circ(u, v, 0.035), top + 0.006, 0.006, RED if s < 0 else BLK)
            for i in range(6):
                S.inset(cx - 0.2 + i * 0.08, cy + 0.17, 0.02, 0.06, 0.005, 0.003, mat=DARK)
        else:
            # meters and toggles
            cx, cy, hw, hh = S.plate(x0, 0.6, x1, 1.2, top + 0.004, FACE, gap=0.002)
            for i in range(3):
                mx, my = cx + (i - 1) * 0.21, cy - 0.17
                S.inset(mx, my, 0.085, 0.065, 0.006, 0.004, mat=BLK)
                S.paint(mx, my, 0.072, 0.052, lambda u, v: box(u, v, 0.072, 0.052, 0.006), CREAM)
                S.glow(mx, my, 0.072, 0.052, lambda u, v: box(u, v, 0.072, 0.052, 0.006), hexc('#40341c'))
                a = rng.uniform(-0.7, 0.7)
                S.paint(mx, my, 0.07, 0.05, lambda u, v, a=a: np.maximum(np.abs((u) * np.cos(a) - (v - 0.05) * np.sin(a)) - 0.0015, np.abs(v) - 0.04), BLK)
                S.paint(mx, my, 0.07, 0.05, lambda u, v: np.maximum(np.abs(np.hypot(u, v - 0.05) - 0.08) - 0.002, v), BLK)
            for j in range(4):
                for i in range(12):
                    tx, ty = cx - 0.275 + i * 0.05, cy - 0.03 + j * 0.075
                    S.paint(tx, ty - 0.026, 0.016, 0.005, lambda u, v: box(u, v, 0.016, 0.005), BLK, 0.7)
                    if j == 3:
                        lamp(S, tx, ty, 0.011, ['#c04030', '#e0e0d0', '#4060a0'][i % 3], False, top + 0.01, BLK)
                    else:
                        S.add(tx, ty, 0.012, 0.012, lambda u, v: circ(u, v, 0.011), top + 0.007, 0.002, STEEL)
                        o = 0.008 if rng.random() < 0.5 else -0.008
                        S.add(tx, ty + o, 0.005, 0.014, lambda u, v: box(u, v, 0.004, 0.013, 0.004), D, 0.003, STEEL)
        cx, cy, hw, hh = S.plate(x0, 1.24, x1, 1.54, top + 0.003, BODY, gap=0.002)
        S.louvres(cx, cy, hw - 0.08, hh - 0.05, 0.022, 0.008, GUN, DARK, ch=0)
        S.bolts(cx, cy, hw, hh, 0.025, 0.006, STEEL, 'slot')
    return S.finish(wear=0.12, grime=0.15, streak=0.0, micro=0.6)


@gen('tech')
def tech(n):
    """Dense machinery wall, 1.6 m: modules, pipes, cable looms and status lights."""
    Z, D = 1.6, 0.05
    S = Sheet(n, Z, D, DARK, 31)
    rng = S.rng
    tones = [Mat('#6f7478', 0.45), Mat('#55595e', 0.5), Mat('#8a8d8c', 0.42), GUN]
    for (x0, y0, x1, y1) in split(rng, 0, 0, Z, Z, 0.2, 0.6, 0.05):
        mat = tones[rng.integers(4)]
        top = rng.uniform(0.015, 0.035)
        cx, cy, hw, hh = S.plate(x0, y0, x1, y1, top, mat, bev=0.006, ch=0.015 if rng.random() < 0.5 else 0)
        S.bolts(cx, cy, hw, hh, 0.02, 0.006, STEEL)
        iw, ih = hw - 0.045, hh - 0.045
        t = rng.random()
        if t < 0.25:
            S.ribs(cx, cy, iw, ih, 0.02, 0.008, GUN, iw > ih)
        elif t < 0.45:
            S.inset(cx, cy, iw, ih, 0.01, 0.005, mat=DARK)
            S.perf(cx, cy, iw, ih, 0.02, 0.006, DARK)
        elif t < 0.7:
            S.inset(cx, cy, iw, ih, 0.006, 0.004, mat=Mat('#232527', 0.5, 0, 0))
            nx, ny = max(2, int(iw * 2 / 0.04)), max(2, int(ih * 2 / 0.04))
            col = ['#ffb040', '#50d0ff', '#70ff90', '#ff5040'][rng.integers(4)]
            for i in range(nx):
                for j in range(ny):
                    lamp(S, cx + (i - (nx - 1) / 2) * 0.04, cy + (j - (ny - 1) / 2) * 0.04, 0.009, col, rng.random() < 0.4, top - 0.004, GUN)
        elif t < 0.85:
            r = min(iw, ih) * 0.9
            S.add(cx, cy, r, r, lambda u, v: circ(u, v, r), top + 0.01, 0.008, STEEL)
            S.cut(cx, cy, r, r, lambda u, v: circ(u, v, r * 0.7), 0.015, 0.006, DARK)
        else:
            S.slots(cx, cy, max(2, int(ih * 2 / 0.03)), 0.03, iw * 0.8, 0.007, 0.01, DARK)
    for x, r, m in ((0.4, 0.025, STEEL), (0.47, 0.016, Mat('#b07a58', 0.35, 1.0)), (1.2, 0.03, tones[0])):
        S.cut(x, 0.8, r * 1.5, 1.0, lambda u, v, r=r: np.abs(u) - r * 1.4, 0, 0.01, DARK, floor=0.006)
        S.pipe(x, -0.1, x, 1.7, r, 0.02, m, GUN, 0.4)
    S.cut(0.8, 0.8, 1.0, 0.06, lambda u, v: np.abs(v) - 0.055, 0, 0.01, DARK, floor=0.008)
    for i, col in enumerate(('#2a2a2a', '#7a3a22', '#3a3d42', '#2a2a2a')):
        S.pipe(-0.1, 0.764 + i * 0.024, 1.7, 0.764 + i * 0.024, 0.011, 0.03, Mat(col, 0.6, 0, 0), GUN, 0.4)
    return S.finish(wear=0.25, grime=0.3, streak=0.1)


@gen('scifi_clean')
def scifi_clean(n):
    """Calm white wall panels, 2.4 m."""
    Z, D = 2.4, 0.015
    S = Sheet(n, Z, D, Mat('#5a5d60', 0.6, 0, 0), 41)
    W, W2, T = Mat('#d2d2cc', 0.35, 0, 0.2), Mat('#c4c6c4', 0.4, 0, 0.2), Mat('#a8acb0', 0.3, 1.0)
    for i in range(2):
        x0 = i * 1.2
        cx, cy, hw, hh = S.plate(x0, 0.0, x0 + 1.2, 0.5, 0.012, W2, gap=0.004, bev=0.006, r=0.02, var=0.01)
        S.slots(cx, cy, 3, 0.03, 0.3, 0.006, 0.006, DARK)
        cx, cy, hw, hh = S.plate(x0, 0.5, x0 + 1.2, 1.9, 0.015, W, gap=0.004, bev=0.008, r=0.03, var=0.01)
        S.groove(cx, cy, hw - 0.08, hh - 0.08, 0.002, 0.002, r=0.06)
        cx, cy, hw, hh = S.plate(x0, 1.9, x0 + 1.2, 2.4, 0.012, W2, gap=0.004, bev=0.006, r=0.02, var=0.01)
        S.inset(cx, cy, hw - 0.1, hh - 0.08, 0.003, 0.01, r=0.04)
    S.add(1.2, 1.9, 1.3, 0.012, lambda u, v: np.abs(v) - 0.01, 0.014, 0.004, T)
    return S.finish(wear=0.0, grime=0.08, streak=0.0, micro=0.4)


@gen('shoji', uses=('acg:Paper001', 'ph:hinoki_planks'))
def shoji(n):
    """Rice-paper screen in a wooden lattice, 1.8 m: two sliding leaves."""
    Z, D = 1.8, 0.02
    from .process import source_maps
    W = source_maps('ph:hinoki_planks', 512)
    g = scan_grain(n, Z, 'acg:Paper001', 0.45)
    u, v = grid(n)
    X, Y = u * Z, v * Z
    lx = X % 0.9
    fib = fbm(n, 7, 40, 5, 0.7, aniso=(1, 2.5))
    paper = 0.5 * g['c'] + 0.5 * fib
    c = lin('#e6dfcf') * (0.93 + 0.14 * paper)[..., None]
    h = 0.002 + paper * 0.0006
    # lattice bars every 0.27 x 0.3 m inside a stile frame
    dx = np.abs(((lx - 0.045) / 0.27 + 0.5) % 1 - 0.5) * 0.27 - 0.006
    dy = np.abs(((Y) / 0.3 + 0.5) % 1 - 0.5) * 0.3 - 0.006
    fr = np.minimum(np.minimum(lx, 0.9 - lx) - 0.04, np.minimum(Y, Z - Y) - 0.04)
    px = Z / n
    bar = np.minimum(dx, dy)
    wood = np.minimum(bar, fr)
    cov = np.clip(0.5 - wood / px, 0, 1)
    prof = lambda d, b: np.clip(-d / b, 0, 1)
    h = np.maximum(h, 0.012 * np.sqrt(prof(bar, 0.004)))
    h = np.maximum(h, D * np.sqrt(prof(fr, 0.006)))
    h = h - 0.01 * np.clip(1 - np.minimum(lx, 0.9 - lx) / 0.003, 0, 1)
    grain = luma(W['c']); grain = (grain - grain.mean()) / grain.std()
    k = n // 2
    gv = np.tile(cv2.resize(grain, (k, k)), (2, 2))
    vert = (dx < dy) | (np.minimum(lx, 0.9 - lx) < 0.04)
    gr = np.where(vert, gv.T, gv)
    wc = lin('#8a6440') * np.clip(1 + gr * 0.12, 0.6, 1.4)[..., None]
    c = c * (1 - cov[..., None]) + wc * cov[..., None]
    r = 0.9 * (1 - cov) + 0.55 * cov
    return out(c, h / D, r, D / px)


@gen('ship_steel', uses=('acg:Metal032', 'ph:blue_metal_plate'))
def ship_steel(n):
    """Welded, painted hull plating, 3 m."""
    Z, D = 3.0, 0.012
    S = Sheet(n, Z, D, Mat('#8a8c8c', 0.5), 51)
    S.h[:] = 0.006
    u, v = grid(n)
    X, Y = u * Z, v * Z
    row = np.floor(Y / 1.5)
    sx = (X + row * 0.75) % 1.5
    sy = Y % 1.5
    d = np.minimum(np.minimum(sx, 1.5 - sx), np.minimum(sy, 1.5 - sy))
    # plates dish slightly between the frames behind them
    dish = np.sin(np.pi * ((X / 0.75) % 1)) * np.sin(np.pi * sy / 1.5)
    rip = fbm(n, 52, 200, 2)
    bead = np.exp(-(d / 0.008) ** 2) * (0.003 + 0.0015 * rip)
    S.h = (0.008 - 0.007 * dish + bead).astype(np.float32)
    idx = (row * 2 + np.floor((X + row * 0.75) / 1.5) % 2).astype(int)
    S.c *= np.array([1.0, 0.95, 1.04, 0.98], np.float32)[idx][..., None]
    S.soil = (np.exp(-(d / 0.03) ** 2) * 0.5).astype(np.float32)
    return S.finish(wear=0.5, grime=0.6, streak=1.0, grain=scan_grain(n, Z, 'ph:blue_metal_plate', 1.5), micro=2.0)


@gen('mirror_floor', uses=())
def mirror_floor(n):
    """Gloss black floor."""
    f = fbm(n, 61, 4, 5)
    c = np.ones((n, n, 3), np.float32) * 0.022
    return out(c, f, 0.05 + 0.02 * f, 0.0, np.ones_like(f))


@gen('car_paint', uses=())
def car_paint(n):
    """Metallic car paint with fine flake, neutral for tinting."""
    rng = np.random.default_rng(71)
    fl = blur(rng.random((n, n)).astype(np.float32), 0.6)
    fl = norm01(fl)
    peel = fbm(n, 72, 24, 3)
    c = np.ones((n, n, 3), np.float32) * (0.5 + 0.06 * (fl - 0.5))[..., None]
    gn = normal_from_height(fl, 0.5)
    return out(c, peel, 0.3 + 0.1 * (fl - 0.5), 0.0, np.ones_like(fl), m=np.full_like(fl, 0.5), gn=scale_normal(gn, 0.15))
