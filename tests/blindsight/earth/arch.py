# Set-building toolkit: rooms, walls with openings, trim, doors, windows, lights, signage and dressing.
# Importing this adds the methods to scene.Set.
import math, random, contextlib
import numpy as np
from scene import *
from scene import Set, xlight, Inst
import scene, kit, surf, art, geo
from scene import world

LK = 2.5   # one lamp unit in three.js units: `i=4` lights a small room

def api(f): setattr(Set, f.__name__, f); return f
def lc(c):
    """Colour of a light as an sRGB triple for its glowing surface."""
    if isinstance(c, (int, float)): return tuple(float(v) for v in lin2srgb(kelvin(c)))
    return hexc(c)

# ------------------------------------------------------------------ frames and walls
class Wall:
    """A wall seen from inside: local x runs left to right from -len/2 to len/2, y up, z out of the wall."""
    def __init__(w, s, x, z, ry, length, h=3.0, y=0.0): w.s, w.x, w.z, w.ry, w.len, w.h, w.y = s, x, z, ry, length, h, y; w.used = []; w.M = s.M @ xf(x, y, z, ry)
    def __enter__(w): w._o = w.s.M; w.s.M = w.M; return w
    def __exit__(w, *a): w.s.M = w._o
    @property
    def half(w): return w.len / 2
    def p(w, x=0, y=0, z=0): return tp(w.M, (x, y, z))
    def xz(w, x=0, z=0): q = w.p(x, 0, z); return float(q[0]), float(q[2])
    def local(w, x, z): q = tp(np.linalg.inv(w.M), (x, 0, z)); return float(q[0]), float(q[2])
    def slots(w, step, margin=0.5):
        n = int((w.len - 2 * margin) // step)
        if w.len < 2 * margin: return []
        return [(i - n / 2) * step for i in range(n + 1)]
    def bays(w, width):
        n = max(1, round(w.len / width)); b = w.len / n; return [(-w.half + (i + 0.5) * b, b) for i in range(n)]
    def take(w, x, width): w.used.append((x - width / 2, x + width / 2)); return x
    def free(w, x, width=0.5): return abs(x) + width / 2 <= w.half and all(x + width / 2 < a or x - width / 2 > b for a, b in w.used)
    def spot(w, width, tries=30, margin=0.2):
        """A random free position along the wall, claimed."""
        for _ in range(tries):
            lim = w.half - width / 2 - margin
            if lim < 0: return None
            x = w.s.R.uniform(-lim, lim)
            if w.free(x, width + 0.1): return w.take(x, width)
        return None
    def gaps(w, lo=None, hi=None):
        lo = -w.half if lo is None else lo; hi = w.half if hi is None else hi; out = []; c = lo
        for a, b in sorted(w.used):
            if a > c: out.append((c, min(a, hi)))
            c = max(c, b)
        if c < hi: out.append((c, hi))
        return out
    def faces(w, d): return abs(math.remainder(w.ry - d, TAU)) < 0.1

def _union(areas, pad): return [(a[0] - pad, a[1] - pad, a[2] + pad, a[3] + pad) for a in areas]
def edges(areas, pad=0.3):
    A_ = _union(areas, pad); inn = lambda x, z: any(a[0] < x < a[2] and a[1] < z < a[3] for a in A_)
    xs = sorted({round(v, 4) for a in A_ for v in (a[0], a[2])}); zs = sorted({round(v, 4) for a in A_ for v in (a[1], a[3])}); out = []
    def run(fixed, cuts, horiz, d):
        s0 = None
        for i in range(len(cuts)):
            on = False
            if i < len(cuts) - 1:
                m = (cuts[i] + cuts[i + 1]) / 2; e = 0.01
                on = (inn(m, fixed + d * e) and not inn(m, fixed - d * e)) if horiz else (inn(fixed + d * e, m) and not inn(fixed - d * e, m))
            if on and s0 is None: s0 = cuts[i]
            if not on and s0 is not None:
                mid, L = (s0 + cuts[i]) / 2, cuts[i] - s0
                out.append((mid, fixed, S_ if d > 0 else N_, L) if horiz else (fixed, mid, E_ if d > 0 else W_, L)); s0 = None
    for z in zs: run(z, xs, True, 1); run(z, xs, True, -1)
    for x in xs: run(x, zs, False, 1); run(x, zs, False, -1)
    return out
def tiles(areas, pad=0.3):
    A_ = _union(areas, pad); xs = sorted({round(v, 4) for a in A_ for v in (a[0], a[2])}); zs = sorted({round(v, 4) for a in A_ for v in (a[1], a[3])}); out = []
    for j in range(len(zs) - 1):
        s0 = None; mz = (zs[j] + zs[j + 1]) / 2
        for i in range(len(xs)):
            on = i < len(xs) - 1 and any(a[0] < (xs[i] + xs[i + 1]) / 2 < a[2] and a[1] < mz < a[3] for a in A_)
            if on and s0 is None: s0 = xs[i]
            if not on and s0 is not None:
                prev = next((t for t in out if t[0] == s0 and t[2] == xs[i] and t[3] == zs[j]), None)
                if prev: prev[3] = zs[j + 1]
                else: out.append([s0, zs[j], xs[i], zs[j + 1]])
                s0 = None
    return out

# moulding profiles (out, up)
PROF = {
    'skirt': [(0.02, 0), (0.02, 0.11), (0.012, 0.125), (0.012, 0.14), (0, 0.15)],
    'skirt2': [(0.03, 0), (0.03, 0.16), (0.02, 0.18), (0.022, 0.2), (0.01, 0.22), (0, 0.23)],
    'rail': [(0, -0.04), (0.015, -0.035), (0.03, -0.01), (0.035, 0.01), (0.03, 0.03), (0, 0.035)],
    'crown': [(0, -0.16), (0.02, -0.15), (0.025, -0.12), (0.06, -0.09), (0.1, -0.04), (0.13, -0.03), (0.14, 0)],
    'crown2': [(0, -0.3), (0.03, -0.29), (0.03, -0.25), (0.08, -0.22), (0.12, -0.14), (0.2, -0.08), (0.24, -0.07), (0.25, -0.02), (0.27, 0)],
    'flat': [(0.015, 0), (0.015, 0.1), (0, 0.1)],
    'cove': [(0, -0.12), (0.03, -0.07), (0.07, -0.03), (0.12, 0)],
    'frame': [(0, 0), (0.02, 0.005), (0.035, 0.02), (0.03, 0.04), (0.04, 0.06), (0.02, 0.08), (0, 0.08)],
}

@api
def trim(s, mat, prof, x0, x1, y=0.0, z=0.0, k=1.0):
    """Run a moulding along the current wall."""
    if x1 - x0 < 0.01: return
    P = [(a * k, b * k) for a, b in (PROF[prof] if isinstance(prof, str) else prof)]
    # travelling toward -x puts the profile's outside on +z
    s.add(mat, sweep(P, [(x1, y, z), (x0, y, z)], closed=False, fixed_up=True, caps=False))

@api
def wallface(s, mat, x0, x1, y0, y1, holes=(), depth=0.0, z=0.0, reveal=None, back=False):
    """A wall plane in the current frame with rectangular holes [(cx, y0, w, h)]."""
    mat = M(mat); hs = [(cx - w / 2, a, cx + w / 2, a + h) for cx, a, w, h in holes]
    xs = sorted({x0, x1, *[min(x1, max(x0, v)) for h in hs for v in (h[0], h[2])]}); ys = sorted({y0, y1, *[min(y1, max(y0, v)) for h in hs for v in (h[1], h[3])]})
    o = s.w(0, 0, 0); off = o[0] + o[2]
    ms = []
    for j in range(len(ys) - 1):
        run = None
        for i in range(len(xs)):
            on = False
            if i < len(xs) - 1:
                cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2; on = not any(h[0] < cx < h[2] and h[1] < cy < h[3] for h in hs)
            if on and run is None: run = xs[i]
            if not on and run is not None:
                q = quad((run, ys[j], z), (xs[i] - run, 0, 0), (0, ys[j + 1] - ys[j], 0)); q.UV = np.c_[q.P[:, 0] + off, q.P[:, 1]]; ms.append(q); run = None
    if ms: s.add(mat, join(ms), lit='lm')
    if depth > 0:
        for a, b, c, d in hs:
            r = [quad((a, b, z), (0, 0, -depth), (0, d - b, 0)), quad((c, b, z - depth), (0, 0, depth), (0, d - b, 0)), quad((a, d, z - depth), (c - a, 0, 0), (0, 0, depth))]
            if b > y0 + 1e-3: r.append(quad((a, b, z), (c - a, 0, 0), (0, 0, -depth)))
            s.add(reveal or mat, join(r))
    if back and depth > 0: s.add(mat, join([m.flip().xf(T(0, 0, -depth)) for m in ms]))

@api
def shell(s, floor='cfloor', wall='plaster', ceil='plaster', h=None, pad=0.3, areas=None, join_=(), skip=None, skirt=None, crown=None, wains=None, trimc=None, y=0.0, holes=None, depth=0.25, each=None, reveal=None):
    """Enclose the layout. wains=(mat, height). holes(wall)->[(cx,y0,w,h)]. each(wall)->dict of overrides. Returns the walls."""
    h = h or s.h or 3.0; s.h = h; areas = areas or s.L['areas']; s.pad = pad
    for a in tiles(areas, pad):
        if floor: s.floor(M(floor), *a, y=y)
        if ceil: s.ceil(M(ceil), *a, y=y + h)
    walls = []
    for x, z, ry, L in edges(list(areas) + list(join_), pad):
        if join_ and not any(a[0] - pad - 0.01 < x < a[2] + pad + 0.01 and a[1] - pad - 0.01 < z < a[3] + pad + 0.01 for a in areas): continue
        w = Wall(s, x, z, ry, L, h, y)
        if skip and skip(w): w.skipped = True; walls.append(w); continue
        w.skipped = False; o = dict(wall=wall, skirt=skirt, crown=crown, wains=wains, trimc=trimc, reveal=reveal)
        if each: o.update(each(w) or {})
        hs = list(holes(w) or []) if holes else []
        w.holes = hs
        for cx, a, ww, hh in hs: w.take(cx, ww + 0.2)
        s.dresswall(w, hs=hs, depth=depth, **o); walls.append(w)
    s.walls = walls
    return walls

@api
def dresswall(s, w, wall='plaster', hs=(), depth=0.25, skirt=None, crown=None, wains=None, trimc=None, reveal=None):
    tm = M(trimc) if trimc else wood('#3a2a20')
    with w:
        y0 = 0.0
        if wains:
            wm, y0 = wains[0], wains[1]
            s.wallface(wm, -w.half, w.half, 0, y0, hs, depth, reveal=reveal)
            for a, b in _spans(-w.half, w.half, hs, y0): s.trim(tm, 'rail', a, b, y0)
        if wall: s.wallface(wall, -w.half, w.half, y0, w.h, hs, depth, reveal=reveal)
        if skirt:
            for a, b in _spans(-w.half, w.half, hs, 0.05): s.trim(tm, skirt if isinstance(skirt, (str, list)) else 'skirt', a, b, 0)
        if crown: s.trim(tm if crown is not True or trimc else M(wall), crown if isinstance(crown, (str, list)) else 'crown', -w.half, w.half, w.h)

def _spans(x0, x1, hs, y):
    out = []; c = x0
    for cx, a, w, h in sorted(hs):
        if a <= y <= a + h:
            if cx - w / 2 > c: out.append((c, cx - w / 2))
            c = max(c, cx + w / 2)
    if c < x1: out.append((c, x1))
    return out

@api
def wall(s, x, z, ry, length=4.0, h=None): return Wall(s, x, z, ry, length, h or s.h or 3)
@api
def wallat(s, x, z):
    """The shell wall nearest a point, and the local x there."""
    best = None
    for w in s.walls:
        lx, lz = w.local(x, z); d = abs(lz) + max(0, abs(lx) - w.half) * 2
        if best is None or d < best[0]: best = (d, w, lx)
    return best[1], best[2]
@api
def on(s, x, z, ry=0.0, y=0.0): return s.at(x, y, z, ry)

@api
def rectframe(s, mat, cx, cy, w, h, t=0.05, d=0.04, z=0.0, bev=0.006, bottom=True):
    """Four bars around a rectangle in the current frame (outside the opening)."""
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    s.box(mat, x0 - t, y0 - (t if bottom else 0), z, x0, y1 + t, z + d, bev); s.box(mat, x1, y0 - (t if bottom else 0), z, x1 + t, y1 + t, z + d, bev)
    s.box(mat, x0, y1, z, x1, y1 + t, z + d, bev)
    if bottom: s.box(mat, x0, y0 - t, z, x1, y0, z + d, bev)

@api
def mouldframe(s, mat, cx, cy, w, h, t=0.08, z=0.0, prof='frame'):
    """A profiled picture frame around the rectangle."""
    P = PROF[prof] if isinstance(prof, str) else prof; k = t / max(p[1] for p in P)
    a, b = w / 2 + t, h / 2 + t
    path = [(cx - a, cy - b, 0), (cx + a, cy - b, 0), (cx + a, cy + b, 0), (cx - a, cy + b, 0)]
    # build it lying flat, running inward from the outer edge, then stand it up
    pr = [(q * k, o * k) for o, q in P][::-1]
    flat = [(p[0], 0, -p[1]) for p in path]
    m = sweep(pr, flat, loop=True, fixed_up=True, caps=False)
    s.add(mat, m, T(0, 0, z) @ Rx(PI / 2))

@api
def panels(s, mat, x0, x1, y0, y1, nx=None, ny=1, gap=0.012, d=0.02, z=0.0, bev=0.006, size=1.0, vary=0.0, back=None):
    """A field of separate bevelled panels with seams between them."""
    mat = M(mat); nx = nx or max(1, round((x1 - x0) / size)); ny = ny or max(1, round((y1 - y0) / size))
    if back: s.quad(back, (x0, y0, z + 0.002), (x1 - x0, 0, 0), (0, y1 - y0, 0))
    w, h = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            m = mat.k(1 - vary * s.R.random()) if vary else mat
            s.box(m, x0 + i * w + gap / 2, y0 + j * h + gap / 2, z, x0 + (i + 1) * w - gap / 2, y0 + (j + 1) * h - gap / 2, z + d, bev, skip='z')

@api
def raised(s, mat, x0, x1, y0, y1, n=None, inset=0.1, tmat=None):
    """Classical raised-panel wainscoting."""
    n = n or max(1, round((x1 - x0) / 0.9)); w = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * w + inset, x0 + (i + 1) * w - inset
        if b - a < 0.15: continue
        s.box(mat, a, y0 + inset, 0, b, y1 - inset, 0.025, 0.02, skip='z')
        s.rectframe(tmat or mat, (a + b) / 2, (y0 + y1) / 2, b - a + 0.04, y1 - y0 - 2 * inset + 0.04, 0.025, 0.018)

@api
def pilaster(s, mat, x, h, w=0.3, d=0.1, cap=None):
    s.box(mat, x - w / 2, 0, 0, x + w / 2, h, d, 0.01, skip='z')
    c = cap or mat; s.box(c, x - w / 2 - 0.03, 0, 0, x + w / 2 + 0.03, 0.25, d + 0.03, 0.01, skip='z'); s.box(c, x - w / 2 - 0.04, h - 0.2, 0, x + w / 2 + 0.04, h, d + 0.04, 0.015, skip='z')

@api
def column(s, mat, x, z, r, h, y=0.0, base=None, kind='round', n=24):
    b = base or mat
    if kind == 'square':
        s.cb(mat, x, y, z, r * 2, h, r * 2, 0.02); s.cb(b, x, y, z, r * 2 + 0.1, 0.3, r * 2 + 0.1, 0.015); s.cb(b, x, y + h - 0.2, z, r * 2 + 0.1, 0.2, r * 2 + 0.1, 0.015); return
    if kind == 'classic':
        s.cb(b, x, y, z, r * 2.7, r * 0.5, r * 2.7, 0.01)
        s.lathe(b, x, y + r * 0.5, z, [(r * 1.3, 0), (r * 1.32, r * 0.12), (r * 1.2, r * 0.25), (r * 1.1, r * 0.3), (r * 1.15, r * 0.4), (r, r * 0.55)], n)
        s.lathe(mat, x, y + r * 1.05, z, [(r, 0), (r * 1.02, h * 0.3), (r * 0.86, h - r * 2.2)], n)
        s.lathe(b, x, y + h - r * 1.15, z, [(r * 0.86, 0), (r * 0.95, r * 0.08), (r * 0.88, r * 0.16), (r * 1.0, r * 0.5), (r * 1.3, r * 0.75)], n)
        s.cb(b, x, y + h - r * 0.4, z, r * 2.8, r * 0.4, r * 2.8, 0.01); return
    s.cyl(mat, x, y, z, r, h, n, caps='')
    if base: s.cyl(b, x, y, z, r * 1.12, 0.3, n, bev=0.02); s.cyl(b, x, y + h - 0.2, z, r * 1.12, 0.2, n, bev=0.02)

@api
def beams(s, mat, x0, z0, x1, z1, y, step=2.0, w=0.2, h=0.25, along='x'):
    """Ceiling beams hanging below y."""
    if along == 'x':
        n = max(1, round((z1 - z0) / step))
        for i in range(n): z = z0 + (i + 0.5) * (z1 - z0) / n; s.box(mat, x0, y - h, z - w / 2, x1, y, z + w / 2, 0.012, skip='YxX')
    else:
        n = max(1, round((x1 - x0) / step))
        for i in range(n): x = x0 + (i + 0.5) * (x1 - x0) / n; s.box(mat, x - w / 2, y - h, z0, x + w / 2, y, z1, 0.012, skip='YzZ')

@api
def coffers(s, mat, x0, z0, x1, z1, y, step=2.0, w=0.2, h=0.25):
    s.beams(mat, x0, z0, x1, z1, y, step, w, h, 'x'); s.beams(mat, x0, z0, x1, z1, y, step, w, h * 0.98, 'z')

@api
def stairs(s, mat, x, z, ry, w, n, rise=0.17, run=0.3, y=0.0, solid=True):
    """Steps climbing away from the viewer (toward local -z)."""
    with s.at(x, y, z, ry):
        for i in range(n): s.box(mat, -w / 2, 0 if solid else i * rise, -(i + 1) * run, w / 2, (i + 1) * rise, -i * run, 0.01)

@api
def railing(s, mat, pts, h=1.0, y=0.0, gap=1.5, r=0.025, bars=0, mid=1, glassm=None):
    P = [(p[0], y + h, p[1]) for p in pts]; s.tube(mat, fillet(P, 0.1, 3, False) if len(P) > 2 else P, r, 8)
    for k in range(mid): s.tube(mat, [(p[0], y + h * (k + 1) / (mid + 1), p[1]) for p in pts], r * 0.55, 6)
    for a, b in zip(pts[:-1], pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, round(L / gap))
        for i in range(n + 1):
            t = i / n; x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; s.rod(mat, (x, y, z), (x, y + h, z), r * 0.9, 6, caps=False)
        if bars:
            m = int(L / bars)
            for i in range(1, m): t = i / m; x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; s.rod(mat, (x, y + 0.05, z), (x, y + h, z), r * 0.4, 4, caps=False)
        if glassm: s.add(glassm, quad((a[0], y + 0.08, a[1]), (b[0] - a[0], 0, b[1] - a[1]), (0, h - 0.15, 0)))

@api
def archway(s, mat, cx, w, h, depth=0.4, t=0.3, z=0.0, pointed=False, top=None):
    """A wall section with an arched opening, in the current frame. h is the springing height."""
    r = w / 2
    if pointed: arc_ = [(cx + r * math.cos(a) * 1.0, h + r * 1.3 * math.sin(a) ** 0.8 * (1 - 0.0)) for a in np.linspace(0, PI, 17)]
    else: arc_ = [(cx + r * math.cos(a), h + r * math.sin(a)) for a in np.linspace(0, PI, 17)]
    top = top or max(p[1] for p in arc_) + t
    outline = [(cx - r - t, 0), (cx - r, 0)] + arc_[::-1] + [(cx + r, 0), (cx + r + t, 0), (cx + r + t, top), (cx - r - t, top)]
    s.ext(mat, outline, depth, z=z - depth / 2, bev=0.015)

# ------------------------------------------------------------------ doors and windows
@api
def door(s, x=0.0, w=1.0, h=2.15, mat=None, frame=None, kind='panel', light=None, double=False, handle=None, num=None):
    """A closed door on the current wall."""
    mat = M(mat) if mat else (wood('#6a4a30') if kind == 'panel' else enamel('#6a7078') if kind in ('metal', 'slide') else glass('#8090a0', 0.3))
    frame = M(frame) if frame else (wood('#3a2a1c') if kind == 'panel' else iron('#30343a'))
    hd = handle or (brass() if kind == 'panel' else chrome(r=0.2))
    s.rectframe(frame, x, h / 2, w, h, 0.08, 0.07, bottom=False, bev=0.01)
    s.quad(paint('#0a0a0a', 0.9), (x - w / 2, 0, 0.005), (w, 0, 0), (0, h, 0))
    leaves = [(x - w / 2, x, -1), (x, x + w / 2, 1)] if double else [(x - w / 2, x + w / 2, -1)]
    for a, b, sd in leaves:
        a += 0.004; b -= 0.004; lw = b - a; hx = b - 0.09 if sd < 0 else a + 0.09
        if kind == 'glass':
            for (p, q, r_, t_) in ((a, 0, a + 0.07, h), (b - 0.07, 0, b, h), (a, 0, b, 0.15), (a, h - 0.08, b, h)): s.box(frame, p, q, 0.01, r_, t_, 0.05, 0.005)
            s.quad(mat, (a + 0.07, 0.15, 0.03), (lw - 0.14, 0, 0), (0, h - 0.23, 0)); s.rod(hd, (hx, 0.8, 0.1), (hx, 1.4, 0.1), 0.015); continue
        s.box(mat, a, 0.005, 0.005, b, h - 0.005, 0.045, 0.006, skip='z')
        if kind == 'panel':
            for (p, q) in ((0.2, 0.9), (1.1, h - 0.18)):
                s.box(mat, a + 0.13, p, 0.045, b - 0.13, q, 0.06, 0.015, skip='z'); s.rectframe(mat, (a + b) / 2, (p + q) / 2, lw - 0.22, q - p + 0.04, 0.025, 0.012, 0.045)
        elif kind == 'metal':
            s.box(mat.k(0.85), a + 0.08, 0.05, 0.045, b - 0.08, 0.3, 0.05, 0.003, skip='z')
            if s.R.random() < 0.5: s.panel(art.M('vent', '#808488'), (a + b) / 2, 0.55, 0.048, min(0.5, lw - 0.3), 0.3)
        elif kind == 'slide':
            s.box(mat.k(0.7), a + 0.1, h * 0.55, 0.045, b - 0.1, h * 0.55 + 0.03, 0.05, 0); s.box(mat.k(0.7), a + 0.1, h * 0.25, 0.045, b - 0.1, h * 0.25 + 0.03, 0.05, 0)
            s.box(M('hazard'), a, 0.01, 0.045, b, 0.12, 0.05, 0)
        if kind != 'slide':
            s.cyl(hd, hx, 1.02, 0.045, 0.03, 0.012, 12, axis='z'); s.rod(hd, (hx, 1.02, 0.05), (hx, 1.02, 0.1), 0.01); s.rod(hd, (hx, 1.02, 0.1), (hx + 0.12 * sd, 1.02, 0.1), 0.011)
    if light:
        lx = x + w / 2 + 0.25; s.box(plastic('#1a1a1c'), lx - 0.05, 1.15, 0, lx + 0.05, 1.32, 0.03, 0.005); s.box(glow(light, 3), lx - 0.03, 1.25, 0.03, lx + 0.03, 1.29, 0.034, 0)
    if num: s.sign(str(num), x, h - 0.45, 0.12, z=0.065, fg='#e8d8a0', bg='#1a1a1a', e=0, d=0.005)

@api
def doorat(s, x, z, ry, **k):
    with s.at(x, 0, z, ry): s.door(0, **k)

def winmat(c='#ffd8b0', e=1.5, room=None, on=1.0, seed=None):
    return Mat('plain', c, e=e, mode='win', x=on, y=(art.ROOM[room] if isinstance(room, str) else room or 0) / 255, z=random.random() if seed is None else seed, uv='keep')

@api
def window(s, x, y, w, h, c='#ffd8b0', e=1.5, room=None, on=1.0, frame=None, cols=1, rows=1, cells=1, z=0.0, sill=True, recess=0.0, t=0.06, light=0, curtain=None, blinds=0):
    """A window in the current frame showing an interior. y is the centre. With recess>0 it sits inside an opening."""
    frame = M(frame) if frame else paint('#2a2a2c', 0.5)
    o = s.R.randrange(60); zz = z - recess if recess else z + 0.012
    s.panel(winmat(c, e, room, on, s.R.random()), x, y, zz, w, h, 0, (o, o, o + cells, o + 1))
    if recess: s.rectframe(frame, x, y, w - 2 * t, h - 2 * t, t, 0.06, zz - 0.01)
    else: s.rectframe(frame, x, y, w, h, t, 0.06, z)
    for i in range(1, cols): px = x - w / 2 + w * i / cols; s.box(frame, px - 0.02, y - h / 2, zz, px + 0.02, y + h / 2, zz + 0.04, 0.004, skip='z')
    for j in range(1, rows): py = y - h / 2 + h * j / rows; s.box(frame, x - w / 2, py - 0.02, zz, x + w / 2, py + 0.02, zz + 0.04, 0.004, skip='z')
    if sill: s.box(frame, x - w / 2 - t - 0.04, y - h / 2 - t - 0.04, z, x + w / 2 + t + 0.04, y - h / 2 - t, z + 0.12, 0.008)
    if blinds:
        for j in range(int(h * blinds / 0.05)): s.box(paint('#c8c4b8'), x - w / 2, y + h / 2 - (j + 1) * 0.05, zz + 0.05, x + w / 2, y + h / 2 - (j + 1) * 0.05 + 0.035, zz + 0.06, 0)
    if light: s.alight((x, y, z + 0.15), w, h, (0, 0, 1), c, light * LK / max(w * h, 0.2))

@api
def glazing(s, x, y0, w, h, cols=3, rows=1, frame=None, z=-0.1, t=0.05, pane=None, bar=0.025):
    """Real glazing in an opening of the current wall."""
    frame = M(frame) if frame else iron('#26282c')
    s.rectframe(frame, x, y0 + h / 2, w - 2 * t, h - 2 * t, t, 0.08, z - 0.04)
    for i in range(1, cols): px = x - w / 2 + w * i / cols; s.box(frame, px - bar, y0, z - 0.03, px + bar, y0 + h, z + 0.03, 0.004)
    for j in range(1, rows): py = y0 + h * j / rows; s.box(frame, x - w / 2, py - bar, z - 0.03, x + w / 2, py + bar, z + 0.03, 0.004)
    if pane is not False: s.quad(pane or glass('#a0b4c0', 0.08), (x - w / 2, y0, z), (w, 0, 0), (0, h, 0))

@api
def curtain(s, mat, x, w, h, y=0.0, z=0.12, folds=None, depth=0.05, two=False):
    f = folds or max(3, min(int(w * 7), 24)); m = drape(w, h, f, depth, nx=f * 5, ny=max(2, min(6, int(h * 3))), seed=s.R.randrange(99)); s.add(mat, m, T(x, y, z))
    if two: s.add(mat, m.flip(), T(x, y, z))

@api
def backdrop(s, name, x, y, z, w, ry=0.0, e=1.0, c='#ffffff', curve=0.0, fog=0.0, h=None):
    """A distant painted view. curve bends it around the viewer (radians of arc)."""
    h = h or w / art.aspect(name); mat = art.M(name, c, e=e, mode='back', x=fog)
    if not curve: s.panel(mat, x, y, z, w, h, ry); return
    R_ = w / curve; n = 24; a = np.linspace(-curve / 2, curve / 2, n + 1); u, v = np.meshgrid(np.linspace(0, 1, n + 1), [0, 1])
    P = np.stack([np.broadcast_to(np.sin(a) * R_, u.shape), (v - 0.5) * h, np.broadcast_to(R_ - np.cos(a) * R_, u.shape)], -1)
    s.add(mat, grid(P, np.stack([u, v], -1)), xf(x, y, z, ry))

# ------------------------------------------------------------------ lights
@api
def lamp(s, x, y, z, c=3000, i=4, r=None, rad=0.08, **k):
    """Point light in lamp units."""
    return s.point((x, y, z), c, i * LK, r * 1.6 if r else None, rad, **k)
@api
def key(s, p, t, c=3000, i=6, cone=60, r=None, **k):
    return s.spot_at(p, t, c, i * LK * 1.5, cone, rng=r * 1.6 if r else None, **k)
@api
def fill(s, x, y, z, c=4000, i=1.0, r=8, **k):
    """Soft shadowless fill."""
    return s.point((x, y, z), c, i * LK, r * 1.5, 1.0, shadow=False, key=False, **k)
@api
def wash(s, p, w, h, d, c=5000, i=4, **k):
    """Area light of total strength i."""
    return s.alight(p, w, h, d, c, i * LK / max(w * h, 0.05), **k)

@api
def plight(s, x, y, z, w=1.2, d=0.3, c=5000, i=4, e=4.0, r=None, frame=None, **k):
    """Recessed ceiling panel."""
    f = frame or paint('#b8b8b4', 0.5)
    s.box(f, x - w / 2 - 0.03, y - 0.03, z - d / 2 - 0.03, x + w / 2 + 0.03, y, z + d / 2 + 0.03, 0.006, skip='Y')
    s.ceil(lampglow(lc(c), e) if e else paint('#888888'), x - w / 2, z - d / 2, x + w / 2, z + d / 2, y - 0.033)
    if i: s.alight((x, y - 0.06, z), w, d, (0, -1, 0), c, i * LK / (w * d), rng=r * 1.6 if r else None, **k)
@api
def downlight(s, x, y, z, c=3500, i=4, cone=80, r=0.06, e=8, **k):
    s.cyl(paint('#d0d0d0'), x, y - 0.01, z, r * 1.4, 0.01, 16); s.add(lampglow(lc(c), e), disc(r, 16).flip(), T(x, y - 0.012, z))
    if i: s.spot((x, y - 0.05, z), (0, -1, 0), c, i * LK * 1.5, cone, cone * 0.4, **k)
@api
def fluor(s, x, y, z, L=1.2, c='#e0f0ff', i=4, along='x', e=6, drop=0.0, flick=False, **k):
    """Fluorescent batten."""
    with s.at(x, y - drop, z, 0 if along == 'x' else PI / 2):
        s.box(paint('#c8c8c0', 0.5), -L / 2 - 0.03, -0.05, -0.06, L / 2 + 0.03, 0, 0.06, 0.008)
        g = Mat('plain', lc(c), e=e, mode='flick', x=s.R.random(), z=1.0) if flick else lampglow(lc(c), e)
        for o in (-0.025, 0.025): s.rod(g, (-L / 2, -0.07, o), (L / 2, -0.07, o), 0.014, 6)
        if drop:
            for o in (-L / 3, L / 3): s.rod(iron(), (o, 0, 0), (o, drop, 0), 0.005, 4)
        if i: s.strip((-L / 2, -0.12, 0), (L / 2, -0.12, 0), c, i * LK, d=(0, -1, 0), soft=0.6, **k)
@api
def pendant(s, x, y, z, top=None, c=2800, i=4, r=0.22, shade=None, kind='dome', e=8, cone=110, **k):
    """Hanging lamp with its bulb at y."""
    top = top or s.h or y + 1; sh = M(shade) if shade else enamel('#2c3a34')
    s.rod(rubber(), (x, y + 0.15, z), (x, top, z), 0.006, 4, caps=False); s.cyl(sh if kind != 'paper' else paint('#222222'), x, top - 0.03, z, 0.05, 0.03, 12)
    if kind == 'dome':
        pr = [(r, -0.04), (r * 0.97, 0.0), (r * 0.8, 0.08), (r * 0.5, 0.14), (r * 0.2, 0.17), (r * 0.15, 0.24), (0, 0.24)]
        s.lathe(sh, x, y, z, pr, 24); s.lathe(paint('#e8e0d0', 0.4, e=0.6), x, y, z, pr[:5], 24, inside=True)
        s.ball(lampglow(lc(c), e), x, y + 0.02, z, 0.045, 10)
        if i: s.spot((x, y - 0.08, z), (0, -1, 0), c, i * LK * 1.6, cone, cone * 0.5, rad=0.06, **k)
    elif kind == 'cone':
        pr = [(r, -0.05), (0.03, 0.2), (0.03, 0.25), (0, 0.25)]; s.lathe(sh, x, y, z, pr, 24); s.lathe(paint('#e8e0d0', 0.4, e=0.6), x, y, z, pr[:2], 24, inside=True)
        s.ball(lampglow(lc(c), e), x, y, z, 0.04, 10)
        if i: s.spot((x, y - 0.1, z), (0, -1, 0), c, i * LK * 1.6, cone, cone * 0.5, rad=0.06, **k)
    elif kind == 'globe':
        s.cyl(brass(), x, y + r * 0.7, z, 0.04, 0.08, 12); s.ball(lampglow(lc(c), e * 0.4), x, y, z, r * 0.8, 20)
        if i: s.lamp(x, y, z, c, i, rad=r * 0.6, **k)
    elif kind == 'paper':
        pr = [(r * math.sin(a) + 0.03 + 0.006 * (j % 2), -r * 1.1 * math.cos(a)) for j, a in enumerate(np.linspace(0.25, PI - 0.25, 17))]
        s.lathe(lampglow(lc(c), e * 0.3), x, y, z, pr, 20)
        if i: s.lamp(x, y, z, c, i, rad=r * 0.7, **k)
    elif kind == 'drum':
        s.lathe(Mat('fabric', lc(c), e=e * 0.2, mode='emit', z=1.0), x, y - 0.12, z, [(r, 0), (r, 0.26)], 24); s.lathe(lampglow(lc(c), e * 0.3), x, y - 0.12, z, [(r, 0), (r, 0.26)], 24, inside=True)
        if i: s.lamp(x, y, z, c, i, rad=r * 0.5, **k)
    elif kind == 'bulb':
        s.cyl(brass(), x, y + 0.05, z, 0.018, 0.1, 8); s.ball(lampglow(lc(c), e * 1.5), x, y, z, 0.04, 10, sy=1.25)
        if i: s.lamp(x, y, z, c, i, rad=0.04, **k)
    elif kind == 'cage':
        s.cyl(iron(), x, y + 0.08, z, 0.04, 0.08, 10); s.ball(lampglow(lc(c), e * 1.5), x, y, z, 0.04, 10, sy=1.4)
        for j in range(6): a = j * TAU / 6; s.tube(iron(), [(x + math.cos(a) * q, y + hh, z + math.sin(a) * q) for q, hh in ((0.04, 0.09), (0.07, 0.03), (0.07, -0.05), (0.02, -0.11))], 0.004, 4)
        s.torus(iron(), x, y, z, 0.07, 0.004, 12, 4)
        if i: s.lamp(x, y - 0.15, z, c, i, rad=0.05, **k)
@api
def sconce(s, x, y, c=2800, i=2.5, kind='shade', mat=None, e=4, **k):
    """Wall light on the current wall."""
    m = M(mat) if mat else brass()
    if kind == 'shade':
        s.box(m, x - 0.05, y - 0.12, 0, x + 0.05, y + 0.08, 0.025, 0.008); s.tube(m, spline([(x, y - 0.05, 0.02), (x, y - 0.08, 0.12), (x, y, 0.18)], 4), 0.01)
        s.lathe(lampglow(lc(c), e * 0.6), x, y, 0.18, [(0.11, 0), (0.07, 0.18)], 16); s.lathe(lampglow(lc(c), e), x, y, 0.18, [(0.108, 0), (0.068, 0.18)], 16, inside=True)
        if i: s.lamp(x, y + 0.1, 0.3, c, i, rad=0.08, **k)
    elif kind == 'up':
        s.box(m, x - 0.08, y - 0.15, 0, x + 0.08, y + 0.15, 0.1, 0.01); s.floor(lampglow(lc(c), e * 2), x - 0.06, 0.02, x + 0.06, 0.09, y + 0.152); s.ceil(lampglow(lc(c), e * 2), x - 0.06, 0.02, x + 0.06, 0.09, y - 0.152)
        if i: s.spot((x, y + 0.2, 0.12), (0, 1, 0.15), c, i * LK, 70, **k); s.spot((x, y - 0.2, 0.12), (0, -1, 0.15), c, i * LK, 70, key=False)
    elif kind == 'bar':
        s.box(m, x - 0.04, y - 0.3, 0, x + 0.04, y + 0.3, 0.03, 0.005); s.rod(lampglow(lc(c), e), (x, y - 0.27, 0.06), (x, y + 0.27, 0.06), 0.025, 10)
        if i: s.lamp(x, y, 0.25, c, i, rad=0.1, **k)
    elif kind == 'bulk':
        m = M(mat) if mat else iron('#3a3c40'); s.box(m, x - 0.14, y - 0.09, 0, x + 0.14, y + 0.09, 0.04, 0.01)
        s.ball(lampglow(lc(c), e * 1.5), x, y, 0.04, 0.1, 12, sc=(1.1, 0.65, 0.6))
        for o in (-0.06, 0, 0.06): s.tube(m, [(x + o, y - 0.08, 0.04), (x + o, y - 0.05, 0.1), (x + o, y + 0.05, 0.1), (x + o, y + 0.08, 0.04)], 0.006, 4)
        if i: s.lamp(x, y, 0.3, c, i, rad=0.08, **k)
    elif kind == 'globe':
        s.cyl(m, x, y, 0, 0.06, 0.03, 12, axis='z'); s.rod(m, (x, y, 0.03), (x, y, 0.1), 0.015); s.ball(lampglow(lc(c), e * 0.8), x, y, 0.2, 0.11, 16)
        if i: s.lamp(x, y, 0.35, c, i, rad=0.1, **k)
@api
def led(s, a, b, c='#ffb070', e=5.0, t=0.02, i=0, d=None, **k):
    """A glowing strip from a to b. With i it also lights the room explicitly."""
    a, b = A(a), A(b)
    g = lampglow(lc(c), e) if i else glow(lc(c), e)
    s.beam(g, a, b, t, t, 0)
    if i: s.strip(a + (A(d) * 0.06 if d is not None else 0), b + (A(d) * 0.06 if d is not None else 0), c, i * LK, d=d, **k)
@api
def tablelamp(s, x, y, z, c=2700, i=1.5, base=None, h=0.5, **k):
    b = M(base) if base else ceramic('#c8b8a0')
    s.lathe(b, x, y, z, [(0, 0), (0.07, 0), (0.08, 0.02), (0.1, h * 0.25), (0.07, h * 0.45), (0.02, h * 0.55), (0.015, h * 0.65)], 16)
    s.lathe(lampglow(lc(c), 2.2 if i else 0.01), x, y + h * 0.58, z, [(0.17, 0), (0.12, h * 0.42)], 20); s.lathe(lampglow(lc(c), 4 if i else 0.01), x, y + h * 0.58, z, [(0.168, 0), (0.118, h * 0.42)], 20, inside=True)
    if i: s.lamp(x, y + h * 0.8, z, c, i, rad=0.1, **k)
@api
def candle(s, x, y, z, h=0.12, i=0.3, **k):
    s.cyl(Mat('plain', '#e8dcc0', 0.5, x=0.8), x, y, z, 0.02, h, 8); s.ball(lampglow('#ffa040', 12), x, y + h + 0.02, z, 0.008, 6, sy=2.2)
    if i: s.lamp(x, y + h + 0.08, z, 1900, i, r=3, rad=0.02, key=False, **k)

# ------------------------------------------------------------------ signage and pictures
@api
def neon(s, text, c, x, y, h, z=0.0, f=None, vert=False, e=3.0, i=2.0, border=False, plate=True, maxw=None, c2=None, r=None):
    """Neon sign on the current wall. Returns its width."""
    n, ar = art.neon(text, c, f, vert, border, c2=c2)
    if maxw and h * ar > maxw: h = maxw / ar
    w = h * ar
    if plate:
        s.box(paint('#0c0c10', 0.5, 0.0), x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + 0.03, 0.008, skip='z')
        for sx in (-1, 1):
            for sy in (-1, 1): s.cyl(chrome(), x + sx * (w / 2 - 0.04), y + sy * (h / 2 - 0.04), z + 0.03, 0.012, 0.01, 6, axis='z')
    s.panel(art.M(n, e=e, mode='add', z=1.0), x, y, z + (0.05 if plate else 0.04), w, h)
    if i:
        a, b = ((x, y - h * 0.4, z + 0.25), (x, y + h * 0.4, z + 0.25)) if vert else ((x - w * 0.4, y, z + 0.25), (x + w * 0.4, y, z + 0.25))
        s.strip(a, b, c, i * LK, r * 1.6 if r else None, near=0.5, d=(0, 0, 1), soft=0.75)
    return w
@api
def sign(s, text, x, y, h, z=0.0, fg='#ffffff', bg='#202020', e=1.2, f=None, vert=False, sub=None, d=0.06, maxw=None, i=0, lc_=None, frame=None, border=True, ar=None, wear=0.3):
    """Sign board on the current wall."""
    n, a = art.sign(text, fg, bg, f, vert, sub, border, ar=ar, wear=wear)
    if maxw and h * a > maxw: h = maxw / a
    w = h * a
    if d: s.box(frame or iron('#2a2a2e'), x - w / 2 - 0.02, y - h / 2 - 0.02, z, x + w / 2 + 0.02, y + h / 2 + 0.02, z + d, min(0.01, d / 3), skip='z')
    s.panel(art.lit(n, e, z=1.0 if i or e < 0.5 else 0) if e else art.M(n), x, y, z + d + 0.004, w, h)
    if i: s.alight((x, y, z + d + 0.1), w, h, (0, 0, 1), lc_ or (bg if sum(hexc(bg)) > 0.6 else fg), i * LK / (w * h))
    return w
@api
def blade(s, text, c, x, y, h, kind='neon', bg='#a01818', f=None, e=3.0, i=2.0, out=0.3):
    """Two-sided vertical sign projecting from the current wall."""
    if kind == 'neon': n, ar = art.neon(text, c, f, True, True); m = art.M(n, e=e, mode='emit', z=1.0)
    else: n, ar = art.sign(text, c, bg, f, True); m = art.lit(n, e * 0.4, z=1.0); c = bg
    w = max(h * ar, 0.3)
    if w > 1.0: h *= 1.0 / w; w = 1.0
    zc = out + w / 2; fr = iron('#1c1c20')
    s.box(fr, x - 0.06, y - h / 2 - 0.04, out - 0.04, x + 0.06, y + h / 2 + 0.04, out + w + 0.04, 0.01)
    for o in (-0.35, 0.35): s.box(fr, x - 0.02, y + o * h - 0.02, 0, x + 0.02, y + o * h + 0.02, out, 0)
    s.panel(m, x + 0.064, y, zc, w, h, E_); s.panel(m, x - 0.064, y, zc, w, h, W_)
    if i: s.strip((x, y - h * 0.4, zc), (x, y + h * 0.4, zc), c, i * LK, rad=0.3)
@api
def pic(s, name, x, y, h, z=0.0, w=None, frame='gold', e=0.0, t=None, c='#ffffff', light=0):
    """Framed picture on the current wall."""
    w = w or h * art.aspect(name); t = t or max(0.03, min(0.12, h * 0.08))
    if frame:
        fm = {'gold': gold('#b08a40', 0.35), 'black': paint('#151515', 0.4), 'wood': wood('#5a3a24'), 'white': paint('#e0e0dc', 0.4), 'silver': metal('#c0c0c0', 0.3)}.get(frame, frame) if isinstance(frame, str) else frame
        if frame == 'gold': s.mouldframe(fm, x, y, w, h, t, z)
        else: s.rectframe(fm, x, y, w, h, t * 0.6, 0.035, z)
        s.box(paint('#101010'), x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + 0.012, 0, skip='z')
    s.panel(art.M(name, c, e=e) if e else art.M(name, c), x, y, z + (0.016 if frame else 0.006), w, h)
    if light: s.spot_at((x, y + h / 2 + 0.5, z + 0.8), (x, y, z), 3200, light * LK * 1.5, 70, key=False)
    return w
@api
def poster(s, name, x, y, h, z=0.0, tilt=0.0, e=0.0):
    w = h * art.aspect(name); m = art.M(name, e=e) if e else art.M(name)
    with s.at(x, y, z + 0.006 + s.R.random() * 0.004, rz=tilt): s.panel(m, 0, 0, 0, w, h)
@api
def monitor(s, name, x, y, w, h=None, z=0.0, e=1.6, d=0.05, i=0.6, c=None, bezel=0.03, body=None):
    """Wall-mounted screen."""
    if isinstance(name, tuple): name = name[0]
    h = h or w / 1.5
    s.box(body or plastic('#141416', 0.35), x - w / 2 - bezel, y - h / 2 - bezel, z, x + w / 2 + bezel, y + h / 2 + bezel, z + d, 0.008)
    s.panel(art.scr(name, e, z=1.0, x=s.R.random()), x, y, z + d + 0.003, w, h)
    if i:
        if c is None:
            a = np.array(surf.info(surf.safe(name))['avg']); a = a / max(a.max(), 1e-3); c = tuple(float(v) for v in lin2srgb(0.35 + 0.65 * a))
        s.alight((x, y, z + d + 0.08), w, h, (0, 0, 1), c, i * LK / (w * h))
@api
def decal(s, name, x, y, w, h=None, z=0.0, a=1.0, c='#ffffff', rot=0.0):
    """Decal on the current wall."""
    h = h or w / art.aspect(name)
    with s.at(x, y, z + 0.004, rz=rot): s.panel(art.dec(name, a, c), 0, 0, 0, w, h)
@api
def fdecal(s, name, x, z, w, d=None, y=0.0, ry=0.0, a=1.0, c='#ffffff'):
    """Decal on the floor."""
    d = d or w / art.aspect(name); s.add(art.dec(name, a, c), quad((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), uv=(0, 0, 1, 1)), xf(x, y + 0.006, z, ry))
@api
def stencil(s, text, x, y, h, c='#e0e0d0', f='stencil', a=0.85, z=0.0):
    n, ar = art.stencil(text, c, f); s.panel(art.dec(n, a), x, y, z + 0.005, h * ar, h); return h * ar
@api
def rug(s, name, x, z, w, d, ry=0.0, y=0.0, c='#ffffff'):
    with s.at(x, y, z, ry):
        s.box(cloth('#3a2a24'), -w / 2, 0, -d / 2, w / 2, 0.012, d / 2, 0.004, skip='yY')
        s.floor(art.M(name, c, mode='cloth'), -w / 2, -d / 2, w / 2, d / 2, 0.012, uv=(0, 0, 1, 1))

# ------------------------------------------------------------------ services
@api
def pipes(s, a, b, n=3, r=0.04, mats=None, gap=None, side=None, flanges=2.0):
    """A run of parallel pipes with flanges and brackets."""
    a, b = A(a), A(b); d = b - a; L = np.linalg.norm(d); d = d / L
    sd = A(side) if side is not None else (norm(np.cross(d, (0, 1, 0))) if abs(d[1]) < 0.9 else A((1, 0, 0)))
    mats = mats or [steel('#8a8478'), enamel('#6a2a20'), metal('#b87333', 0.35), enamel('#4a5a50')]
    o = 0.0
    for i in range(n):
        rr = r * s.R.uniform(0.6, 1.3); o += rr; m = mats[i % len(mats)]; p = a + sd * o
        s.rod(m, p, p + d * L, rr, 10, caps=False)
        k = int(L / flanges)
        for j in range(k):
            q = p + d * (L * (j + 0.5 + s.R.uniform(-0.2, 0.2)) / k); s.rod(m, q - d * 0.02, q + d * 0.02, rr * 1.35, 10)
        o += rr + (gap if gap is not None else 0.03)
    return o
@api
def duct(s, a, b, w=0.5, h=0.35, mat=None):
    m = M(mat) if mat else Mat('galv', '#b0b0b0', 0.45); a, b = A(a), A(b); L = np.linalg.norm(b - a)
    with s.at(m=align(a, b)):
        s.box(m, -w / 2, -h / 2, 0, w / 2, h / 2, L, 0.01)
        for j in range(int(L / 1.2) + 1): z = min(L - 0.03, j * 1.2); s.box(m, -w / 2 - 0.02, -h / 2 - 0.02, z, w / 2 + 0.02, h / 2 + 0.02, z + 0.04, 0.005)
@api
def cables(s, a, b, n=4, sag=0.4, r=0.012, spread=0.15, cols=('#151515', '#151515', '#3a1a18', '#1a2438', '#4a4030')):
    for _ in range(n):
        j = lambda: np.array([s.R.uniform(-spread, spread) for _ in range(3)])
        s.cable(rubber(s.R.choice(cols), 0.6), A(a) + j(), A(b) + j(), sag * s.R.uniform(0.7, 1.3), r * s.R.uniform(0.6, 1.5))
@api
def tray(s, a, b, w=0.4):
    """Cable tray."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a)
    with s.at(m=align(a, b)):
        for o in (-w / 2, w / 2): s.box(steel(), o - 0.01, 0, 0, o + 0.01, 0.08, L, 0)
        s.box(M('cablebundle'), -w / 2 + 0.02, 0.01, 0, w / 2 - 0.02, 0.06, L, 0)
@api
def vent(s, x, y, w=0.6, h=0.4, c='#9a9a98'):
    s.rectframe(paint(c, 0.5), x, y, w, h, 0.03, 0.02); s.panel(art.M('vent', c), x, y, 0.008, w, h)
@api
def greebles(s, x0, x1, y0, y1, n=12, mats=None, dmax=0.08, smin=0.05, smax=0.4, z=0.0):
    """Scatter small technical boxes, vents and conduits over a wall region."""
    mats = mats or [enamel('#7a7e80'), enamel('#5a5e62'), steel(), plastic('#2a2a2c')]
    R = s.R
    with s.mode(lod=max(s.lod, 1)):
        for _ in range(n):
            w, h = R.uniform(smin, smax), R.uniform(smin, smax); x, y = R.uniform(x0, max(x0, x1 - w)), R.uniform(y0, max(y0, y1 - h)); d = R.uniform(0.02, dmax); m = R.choice(mats); t = R.random()
            if t < 0.55: s.box(m, x, y, z, x + w, y + h, z + d, 0.006, skip='z')
            elif t < 0.7: s.box(m, x, y, z, x + w, y + h, z + d * 0.5, 0.004, skip='z'); s.panel(art.M('vent', '#888888'), x + w / 2, y + h / 2, z + d * 0.5 + 0.003, w * 0.85, h * 0.85)
            elif t < 0.85: s.cyl(m, x + w / 2, y + h / 2, z, min(w, h) / 2, d, 12, bev=0.005, axis='z', caps='t')
            else: s.rod(m, (x, y, z + 0.02), (min(x1, x + w * 3), y, z + 0.02), 0.012, 6)
            if t < 0.2: s.box(glow(R.choice(['#ff3020', '#30ff60', '#ffb020', '#40a0ff']), 3), x + w * 0.2, y + h * 0.7, z + d, x + w * 0.2 + 0.015, y + h * 0.7 + 0.015, z + d + 0.004, 0)

# ------------------------------------------------------------------ placement helpers
@api
def prop(s, name, x, z, ry=0.0, y=0.0, **k): return s.put(name, x, y, z, ry, **k)
@api
def against(s, name, x, gap=0.02, y=0.0, **k):
    """Stand a piece with its back to the current wall."""
    pc = kit.get(name); sc = k.get('sc', 1)
    if 'fit' in k: sc = k['fit'] / pc.size[1]
    if isinstance(sc, tuple): sc = sc[2]
    return s.put(name, x, y, gap - pc.lo[2] * sc, 0, **k)
@api
def top(s, it):
    """Height of the top of a placed piece."""
    pc = kit.get(it.name); return float(tp(it.M, (0, pc.hi[1], 0))[1])
@api
def surface(s, it, fx=0.0, fz=0.0):
    """World point on the upper surface of a placed piece, found by casting down."""
    pc = kit.get(it.name); c = (pc.lo + pc.hi) / 2; h = (pc.hi - pc.lo) / 2
    lx, lz = c[0] + fx * h[0], c[2] + fz * h[2]
    return tp(it.M, (lx, heightat(pc, lx, lz), lz))
_bcache = {}
def _hits(pc, x, z):
    """Heights and upward facing of every surface under (x, z), top first."""
    k = (pc.name, getattr(pc, 'stamp', ''))
    if k not in _bcache:
        T = pc.g.P[pc.g.I].astype(float); _bcache[k] = T
    T = _bcache[k]; a, b, c = T[:, 0], T[:, 1], T[:, 2]
    d = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2]); ok = np.abs(d) > 1e-12; d = np.where(ok, d, 1)
    u = ((b[:, 2] - c[:, 2]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z - c[:, 2])) / d; v = ((c[:, 2] - a[:, 2]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z - c[:, 2])) / d; w = 1 - u - v
    m = ok & (u >= 0) & (v >= 0) & (w >= 0); y = (u * a[:, 1] + v * b[:, 1] + w * c[:, 1])[m]
    n = norm(np.cross(b[m] - a[m], c[m] - a[m]))[:, 1]; o = np.argsort(-y); return list(zip(y[o], n[o]))
def heightat(pc, x, z, below=None):
    for y, _ in _hits(pc, x + 1e-4, z + 1.3e-4):
        if below is None or y <= below: return float(y)
    return float(pc.lo[1])
def shelves(name):
    """Heights of the upward-facing levels inside a shelving piece."""
    pc = kit.get(name); out = []; c = (pc.lo + pc.hi) / 2
    for y, n in _hits(pc, c[0] + 0.05, c[2] + 1e-3):
        if n > 0.7 and (not out or out[-1] - y > 0.12): out.append(float(y))
    return out[::-1]

@api
def chair(s, x, z, ry, name='chair', seat=True, **k):
    """Place a chair and register the seat."""
    it = s.put(name, x, 0, z, ry, **k)
    if seat:
        pc = kit.get(name); sc = float(np.linalg.norm(it.M[:3, 1])); h = pc.marks.get('seat', [0, None])[1]
        if h is None: h = heightat(pc, 0, pc.size[2] * 0.1, min(pc.hi[1], 0.75 / sc) if pc.size[1] * sc > 0.8 else None)
        s.seat(x, z, round(h * sc - 0.46, 3) if abs(h * sc - 0.46) > 0.03 else 0.0)
    return it
@api
def seatmark(s, mark, name='chair', back=0.05, **k):
    x, z, ry = s.mk(mark); return s.chair(x - math.sin(ry) * back, z - math.cos(ry) * back, ry, name, **k)

@api
def scatter(s, names, x0, z0, x1, z1, n, y=0.0, sc=(0.9, 1.1), gap=0.3, avoid=True, lod=1, **k):
    """Procedural clutter: drop n pieces over a rectangle without overlap."""
    R = s.R; placed = []; out = []
    for _ in range(n * 6):
        if len(out) >= n: break
        x, z = R.uniform(x0, x1), R.uniform(z0, z1); nm = R.choice(names) if isinstance(names, (list, tuple)) else names
        f = R.uniform(*sc) if isinstance(sc, tuple) else sc; pc = kit.get(nm); r = max(pc.size[0], pc.size[2]) * f * 0.5
        if any(math.hypot(x - a, z - b) < r + q + gap * 0.2 for a, b, q in placed): continue
        if avoid and y == 0 and not s.clear_of_marks(x, z, r + 0.5): continue
        placed.append((x, z, r)); out.append(s.put(nm, x, y, z, R.uniform(0, TAU), f, lod=lod, **k))
    return out
@api
def row(s, names, x0, x1, y, z, gap=(0.01, 0.08), jit=0.15, fill=0.9, sc=1.0, maxh=9, lod=1, **k):
    """Line pieces up along local x, as on a shelf."""
    R = s.R; x = x0 + R.uniform(0, gap[1]); out = []
    while True:
        nm = R.choice(names); pc = kit.get(nm); f = sc * R.uniform(0.92, 1.08)
        if pc.size[1] * f > maxh: f = maxh / pc.size[1] * 0.95
        w = pc.size[0] * f
        if x + w > x1: break
        if R.random() < fill: out.append(s.put(nm, x + w / 2, y, z + R.uniform(-0.02, 0.02), R.uniform(-jit, jit), f, lod=lod, **k))
        x += w + R.uniform(*gap)
    return out
@api
def stack(s, names, x, z, n=3, ry=0.0, y=0.0, **k):
    for i in range(n):
        nm = s.R.choice(names) if isinstance(names, (list, tuple)) else names
        s.put(nm, x + s.R.uniform(-0.04, 0.04), y, z + s.R.uniform(-0.04, 0.04), ry + s.R.uniform(-0.15, 0.15), **k); y += kit.get(nm).size[1]
    return y
@api
def stock(s, it, names, **k):
    """Fill the shelves of a placed shelving piece."""
    pc = kit.get(it.name); lv = shelves(it.name)
    with s.at(m=np.linalg.inv(s.M) @ it.M):
        for a, b in zip(lv, lv[1:] + [lv[-1] + 0.5] if lv else []):
            s.row(names, pc.lo[0] + 0.05, pc.hi[0] - 0.05, a, 0, maxh=b - a - 0.05, **k)
@api
def litter(s, x0, z0, x1, z1, n=20, y=0.0, kinds=('paper', 'can', 'butt')):
    """Small debris on the ground."""
    R = s.R
    with s.mode(lod=1):
        for _ in range(n):
            x, z, k = R.uniform(x0, x1), R.uniform(z0, z1), R.choice(kinds)
            if k == 'paper': s.add(art.M('paper', R.choice(['#a09888', '#8a8478', '#989898'])), quad((-0.07, 0, 0.1), (0.14, 0, 0), (0, 0.01, -0.2), uv=(0, 0, 1, 1)), xf(x, y + 0.008 + R.random() * 0.01, z, R.uniform(0, 6)))
            elif k == 'can': s.put('can', x, y + 0.033, z, R.uniform(0, 6), rz=PI / 2, tint=R.choice(['#ff4040', '#4080ff', '#40c060', '#e0e0e0']))
            elif k == 'butt': s.add(paint('#d8c8a0'), rbox(0.008, 0.008, 0.03), xf(x, y + 0.005, z, R.uniform(0, 6)))
            elif k == 'chunk': s.add(M('concrete', '#707070'), rbox(R.uniform(0.05, 0.2), R.uniform(0.03, 0.1), R.uniform(0.05, 0.2)), xf(x, y + 0.02, z, R.uniform(0, 6), R.uniform(-0.3, 0.3)))
            elif k == 'leaf': s.add(art.M('leaf1', R.choice(['#c08040', '#a06030', '#806030']), mode='cut'), quad((-0.05, 0, 0.06), (0.1, 0, 0), (0, 0, -0.12), uv=(0, 0, 1, 1)), xf(x, y + 0.01, z, R.uniform(0, 6)))
@api
def grime(s, n=6, walls=None, kinds=('leak', 'leak2', 'drip', 'stain'), a=0.6, floor=None, fn=8):
    """Weathering decals over the shell walls and floor."""
    R = s.R; walls = [w for w in (walls or getattr(s, 'walls', [])) if not getattr(w, 'skipped', False) and w.len > 1]
    for _ in range(n if walls else 0):
        w = R.choice(walls); k = R.choice(kinds)
        with w:
            if k in ('leak', 'leak2', 'soot'): ww = min(w.len, R.uniform(1.5, 3.5)); hh = ww / art.aspect(k); s.decal(k, R.uniform(-w.half + ww / 2, w.half - ww / 2), w.h - hh / 2, ww, hh, a=a)
            elif k == 'drip': hh = min(w.h, R.uniform(1.2, 2.5)); s.decal(k, R.uniform(-w.half + 0.4, w.half - 0.4), w.h - hh / 2 - R.uniform(0, 0.5), hh * art.aspect(k) * 1.3, hh, a=a)
            else: ww = R.uniform(0.6, 1.6); s.decal(k, R.uniform(-w.half + ww / 2, max(-w.half + ww / 2, w.half - ww / 2)), R.uniform(0.5, max(0.6, w.h - 0.8)), ww, a=a, rot=R.uniform(0, 6))
    if floor:
        for _ in range(fn):
            ar = R.choice(s.L['areas']); k = R.choice(floor); s.fdecal(k, R.uniform(ar[0], ar[2]), R.uniform(ar[1], ar[3]), R.uniform(0.8, 2.5) if not k.startswith('crack') else R.uniform(2, 4), ry=R.uniform(0, 6), a=a)

@api
def cam(s, pos, at): s.meta['cams'].append([list(pos), list(at)])
@api
def group(s, name): return s.mode(grp=name)
@api
def detail(s, lvl=1): return s.mode(lod=lvl)
@api
def hide(s, *names): s.meta.setdefault('hide', []).extend(names)
