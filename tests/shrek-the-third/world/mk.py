"""Modelling kernel for the world kit. Runs inside Blender and builds on bmesh and mathutils.

All coordinates are game coordinates: metres, Y up, front toward +Z.
Primitives stand on their (x, y, z) point unless `c=True` centres them.
"""
import bpy, bmesh, math, random, json, os, re, struct, zlib
from contextlib import contextmanager
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/shrek-the-third'))
OUT = os.environ.get('KIT_OUT', '/tmp/kit')
PI, TAU = math.pi, math.tau
V = Vector

# ------------------------------------------------------------------ materials
def _lib():
    s = open(os.path.join(GAME, 'gfx/baked.js')).read()
    return json.loads(s[s.index('{'):s.index('};') + 1])
LIB = _lib()
# untextured surfaces understood by the kit shader (gfx/materials.js KIT_FLAT)
FLAT = ['matte', 'satin', 'gloss', 'chrome', 'glow', 'flesh', 'gem', 'rubber', 'gilt']
MATS = list(LIB) + FLAT
GRAIN_V = {'timber', 'wood_painted', 'bark', 'bark_birch', 'thatch'}
GRAIN_U = {'planks', 'planks_worn', 'deck', 'wood_fine', 'wood_light', 'parquet'}
ALIAS = {'wood': 'wood_fine', 'stone': 'castle_stone', 'cloth': 'linen', 'paper': 'parchment', 'metal': 'iron', 'paint': 'wood_painted', 'silver': 'steel', 'bronze': 'brass:#a8703a', 'clay': 'matte:#b8603a'}

def hexrgb(h):
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(ch * 2 for ch in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

class Mat:
    __slots__ = ('id', 'idx', 'col', 'amt', 'emit', 'wind', 'flags', 'uvs', 'layer', 'cell', 'key', 'shade')
    def __init__(s, key): s.key = key; s.col = (255, 255, 255); s.amt = 0; s.emit = 0; s.wind = 0; s.flags = 0; s.uvs = 1; s.layer = 'solid'; s.cell = None; s.shade = 1; s.id = key; s.idx = 0

_mats = {}
def mat(spec):
    """'id[:#rrggbb][:flags]'. Flags: t tintable, g glossy, m matte, n no carve, e<k> glow, l<k> night glow,
    w<k> wind, u<k> texture scale, a<k> tint amount, d<k> darken. 'leaf:<cell>:#col' and 'pic:<cell>' use the atlases.
    'clear[:#col]' is see-through glass."""
    if isinstance(spec, Mat): return spec
    if spec in _mats: return _mats[spec]
    src = spec
    head, _, rest = spec.partition(':')
    if head in ALIAS: src = ALIAS[head] + (':' + rest if rest else '')
    parts = src.split(':'); m = Mat(spec); m.id = parts[0]; opts = parts[1:]
    if m.id in ('leaf', 'pic'):
        m.layer = m.id; m.cell = opts[0]; opts = opts[1:]
        if m.id == 'leaf': m.wind = 1
    elif m.id == 'clear': m.layer = 'glass'; m.col = (200, 230, 235); m.amt = 255
    else:
        if m.id not in MATS: raise ValueError('unknown material ' + spec)
        m.idx = MATS.index(m.id)
        if m.id in FLAT: m.amt = 255; m.col = (200, 200, 200)
        if m.id == 'glow': m.emit = 2.5
    for o in opts:
        if not o: continue
        if o[0] == '#': m.col = hexrgb(o); m.amt = 255; continue
        k, v = o[0], o[1:]
        f = float(v) if v else 1.
        if k == 't': m.flags |= 1
        elif k == 'g': m.flags |= 2
        elif k == 'm': m.flags |= 4
        elif k == 'n': m.flags |= 8
        elif k == 'e': m.emit = f
        elif k == 'l': m.emit = f; m.flags |= 16
        elif k == 'f': m.flags |= 32   # foliage: keeps its colour in autumn
        elif k == 'x': m.flags |= 64   # foliage: card dissolves when seen edge-on
        elif k == 'w': m.wind = f
        elif k == 'u': m.uvs = f
        elif k == 'a': m.amt = int(f * 255)
        elif k == 'd': m.shade = f
        else: raise ValueError('bad flag ' + spec)
    _mats[spec] = m
    return m

def mixc(a, b, t):
    A, B = hexrgb(a), hexrgb(b); return '#%02x%02x%02x' % tuple(int(A[i] + (B[i] - A[i]) * t) for i in range(3))

# atlas layouts shared with foliage.py and pictures.py
from cells import LEAF, PIC, LEAF_GRID, PIC_GRID

# ------------------------------------------------------------------ geometry helpers
def lerp(a, b, t): return a + (b - a) * t
def smooth(t): t = max(0., min(1., t)); return t * t * (3 - 2 * t)

def spline(pts, n=12, closed=False):
    """Catmull-Rom through points with n steps in total."""
    P = [V(p) for p in pts]; k = len(P); out = []
    segs = k if closed else k - 1
    for i in range(n + (0 if closed else 1)):
        u = i / n * segs; j = min(int(u), segs - 1); t = u - j
        g = (lambda q: P[q % k]) if closed else (lambda q: P[max(0, min(k - 1, q))])
        a, b, c, d = g(j - 1), g(j), g(j + 1), g(j + 2)
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t))
    return out

def arc(cx, cy, r, a0, a1, n=8):
    return [(cx + math.cos(lerp(a0, a1, i / n)) * r, cy + math.sin(lerp(a0, a1, i / n)) * r) for i in range(n + 1)]

def rrect(w, h, r, n=3, cy=True):
    """Rounded rectangle outline centred on x, standing on y=0 (or centred)."""
    r = min(r, w / 2, h / 2); y0 = -h / 2 if cy else 0; o = []
    for (cx, cyy, a) in ((w / 2 - r, y0 + r, -PI / 2), (w / 2 - r, y0 + h - r, 0), (-w / 2 + r, y0 + h - r, PI / 2), (-w / 2 + r, y0 + r, PI)):
        o += arc(cx, cyy, r, a, a + PI / 2, n)
    return o

def arch(w, h, n=8, point=0.):
    """Doorway outline standing on y=0. point>0 makes a gothic arch."""
    r = w / 2; s = h - r * (1 + point * .6)
    if point <= 0: return [(-r, 0), (r, 0)] + arc(0, s, r, 0, PI, n)
    R = r * (1 + point); off = R - r; top = math.acos(off / R)
    right = [(off * -1 + math.cos(a) * R, s + math.sin(a) * R) for a in [top * i / n for i in range(n + 1)]]
    return [(-r, 0), (r, 0)] + right + [(-x, y) for x, y in reversed(right[:-1])]

def circle(r, n=16, cx=0, cy=0, a0=0): return [(cx + math.cos(a0 + i / n * TAU) * r, cy + math.sin(a0 + i / n * TAU) * r) for i in range(n)]
def star(r, q=.45, n=5, a0=PI / 2): return [(math.cos(a0 + i / (2 * n) * TAU) * (r if i % 2 == 0 else r * q), math.sin(a0 + i / (2 * n) * TAU) * (r if i % 2 == 0 else r * q)) for i in range(2 * n)]
def mirror2(half):
    """Right half outline from bottom to top -> full symmetric outline."""
    return list(half) + [(-x, y) for x, y in reversed(half) if abs(x) > 1e-6]

def area2(p): return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2

def xform(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    S = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'ZXY').to_matrix().to_4x4() @ S

def look(d):
    """Rotation taking +Y onto d."""
    d = V(d).normalized(); return V((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()


class Piece:
    __slots__ = ('v', 'f', 'uv', 'm', 'smooth', 'wear', 'nrm', 'ao', 'wind', 'col', 'part', 'fm', 'two', 'noao', 'crease', 'shadev')
    def __init__(s, v, f, m, uv=None, smooth=True):
        s.v = v; s.f = f; s.m = m; s.uv = uv; s.smooth = smooth; s.wear = None; s.nrm = None; s.ao = None; s.wind = None; s.col = None; s.part = 0; s.fm = None; s.two = False; s.noao = False; s.crease = 50; s.shadev = None


class Model:
    def __init__(s, name, lod=0, seed=None, **meta):
        s.name = name; s.lod = lod; s.meta = meta; s.pieces = []; s.stack = [Matrix.Identity(4)]
        s.r = random.Random(seed if seed is not None else zlib.crc32(name.encode()))
        s.parts = [{'name': 'body', 'pivot': [0, 0, 0]}]; s.part = 0; s.marks = {}; s.m = 'wood'
        s.bev = .012; s.segk = 1. if lod == 0 else .5; s.aoR = None; s.ground = True

    # ---------------- context
    @property
    def hi(s): return s.lod == 0
    def n(s, k, lo=3): return max(lo, int(round(k * s.segk))) if s.lod else k
    def rnd(s, a=0., b=1.): return s.r.uniform(a, b)
    def pick(s, l): return s.r.choice(l)

    @contextmanager
    def at(s, x=0, y=0, z=0, rx=0, ry=0, rz=0, sc=1, M=None):
        T = M if M is not None else xform(x, y, z, rx, ry, rz, sc)
        s.stack.append(s.stack[-1] @ T)
        try: yield s
        finally: s.stack.pop()

    @contextmanager
    def moving(s, name, pivot=(0, 0, 0), **anim):
        """Geometry inside becomes a separate node turning about `pivot`. anim: axis, angle, kind..."""
        p = s.stack[-1] @ V(pivot); old = s.part
        s.parts.append({'name': name, 'pivot': [round(c, 4) for c in p], **anim}); s.part = len(s.parts) - 1
        try: yield s
        finally: s.part = old

    def mark(s, what, x, y, z, **kw):
        p = s.stack[-1] @ V((x, y, z)); s.marks.setdefault(what, []).append({'p': [round(c, 3) for c in p], **kw})

    def world(s, p): return s.stack[-1] @ V(p)

    # ---------------- core add
    def add(s, v, f, m=None, uv=None, smooth=True, T=None, **kw):
        P = Piece(None, f, mat(m or s.m), uv, smooth)
        M = s.stack[-1] if T is None else s.stack[-1] @ T
        P.v = [M @ V(p) for p in v]
        if M.determinant() < 0:
            P.f = [tuple(reversed(q)) for q in f]
            if uv is not None and kw.get('cuv'): P.uv = [list(reversed(q)) for q in uv]
        kw.pop('cuv', None)
        for k, val in kw.items(): setattr(P, k, val)
        if P.nrm is not None:
            N3 = M.to_3x3().inverted_safe().transposed(); P.nrm = [(N3 @ V(n)).normalized() for n in P.nrm]
        P.part = s.part; s.pieces.append(P); return P

    # ---------------- boxes
    def box(s, w, h, d, x=0, y=0, z=0, m=None, b=None, c=False, rx=0, ry=0, rz=0, seg=1, taper=None, grain=None, **kw):
        """Bevelled box standing on y (c=True: centred). taper=(kx,kz) scales the top."""
        mn = min(w, h, d); b = min(s.bev, mn * .25) if b is None else min(b, mn * .45)
        if s.lod or mn < .012: b = 0
        oy = 0 if c else h / 2
        T = xform(x, y, z, rx, ry, rz) @ Matrix.Translation((0, oy, 0))
        hx, hy, hz = w / 2, h / 2, d / 2
        def tp(p):
            if not taper: return p
            t = (p[1] + hy) / h; kx, kz = (taper, taper) if not isinstance(taper, (tuple, list)) else taper
            return (p[0] * lerp(1, kx, t), p[1], p[2] * lerp(1, kz, t))
        mm = mat(m or s.m)
        if b <= 1e-5:
            v = [tp((sx * hx, sy * hy, sz * hz)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
            f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
            return s.add(v, f, mm, uv=s._boxuv(v, f, mm, (w, h, d), grain), T=T, cuv=True, smooth=False, **kw)
        v, f, wear = bevel_box(hx, hy, hz, b, seg)
        v = [tp(p) for p in v]
        return s.add(v, f, mm, uv=s._boxuv(v, f, mm, (w, h, d), grain), T=T, cuv=True, wear=wear, smooth=seg > 1, **kw)

    def _boxuv(s, v, f, mm, size, grain=None):
        long = grain if grain is not None else max(range(3), key=lambda i: size[i])
        if isinstance(long, str): long = 'xyz'.index(long)
        ou, ov = s.r.random() * 3, s.r.random() * 3
        if mm.id in ('books', 'tapestry', 'window', 'wood_carved', 'wood_panel', 'castle_stone', 'brick', 'roof_tile', 'roof_slate', 'shingles', 'stone_rough', 'cobble', 'flagstone'): ou = ov = 0
        out = []
        for q in f:
            a, b, c = V(v[q[0]]), V(v[q[1]]), V(v[q[2]]); n = (b - a).cross(c - a)
            ax = max(range(3), key=lambda i: abs(n[i]))
            if ax == 1: ua, va, su = 0, 2, 1
            elif ax == 0: ua, va, su = 2, 1, -1 if n.x > 0 else 1
            else: ua, va, su = 0, 1, 1 if n.z > 0 else -1
            if (mm.id in GRAIN_V and long == ua) or (mm.id in GRAIN_U and long == va): ua, va, su = va, ua, 1
            k = 1 / mm.uvs
            out.append([(v[i][ua] * su * k + ou, v[i][va] * k + ov) for i in q])
        return out

    def beam(s, a, end, w, d=None, m=None, **kw):
        """Box running from point a to point end."""
        a, end = V(a), V(end); L = (end - a).length; d = d or w
        T = Matrix.Translation(a) @ look(end - a)
        with s.at(M=T): return s.box(w, L, d, m=m, **kw)

    def rod(s, a, b, r, m=None, r2=None, n=8, **kw):
        a, b = V(a), V(b); L = (b - a).length
        with s.at(M=Matrix.Translation(a) @ look(b - a)): return s.cyl(r, L, m=m, r2=r2, n=n, **kw)

    # ---------------- round things
    def lathe(s, prof, x=0, y=0, z=0, m=None, n=16, rx=0, ry=0, rz=0, sc=1, a0=0, a1=TAU, wob=None, mats=None, **kw):
        """Revolve [(r, y), ...] listed bottom to top around Y. wob(angle, y, r)->r. mats: per-band materials."""
        n = s.n(n, 4 if n > 4 else n); mm = mat(m or s.m); keep = kw.pop('keep', False)
        if s.lod and len(prof) > 8 and not keep and not mats: prof = simplify_prof(prof); mats = None
        full = abs(a1 - a0 - TAU) < 1e-4; cols = n + 1
        R = max(p[0] for p in prof) or .1
        # keep texture tiles whole around the circumference
        tile = LIB.get(mm.id, [1])[0] * mm.uvs; circ = TAU * R
        reps = max(1, round(circ / tile)); ku = (reps * tile / circ) if circ > tile * .7 and full else 1
        k = 1 / mm.uvs
        v, uv, L = [], [], 0
        for i, (r, h) in enumerate(prof):
            if i: L += math.hypot(r - prof[i - 1][0], h - prof[i - 1][1])
            for j in range(cols):
                a = a0 + (a1 - a0) * j / n; rr = wob(a, h, r) if wob else r
                v.append((math.sin(a) * rr, h, math.cos(a) * rr))
                u_, v_ = (a - a0) * R * ku * k, L * k
                uv.append((v_, u_) if mm.id in GRAIN_U else (u_, v_))
        f, fm = [], []
        for i in range(len(prof) - 1):
            for j in range(n):
                p = i * cols + j; q = p + cols
                if prof[i][0] < 1e-6 and prof[i + 1][0] < 1e-6: continue
                if prof[i][0] < 1e-6: f.append((p, q + 1, q))
                elif prof[i + 1][0] < 1e-6: f.append((p, p + 1, q))
                else: f.append((p, p + 1, q + 1, q))
                if mats: fm.append(mat(mats[min(i, len(mats) - 1)] or mm))
        if mm.id in GRAIN_U or mm.id in GRAIN_V or mm.id in ('marble', 'marble_check', 'cobble', 'flagstone', 'hay'):
            # flat caps get planar mapping so grain does not radiate
            flat = [abs(prof[i + 1][1] - prof[i][1]) < .25 * abs(prof[i + 1][0] - prof[i][0]) for i in range(len(prof) - 1)]
            if any(flat):
                uv0 = uv
                uv = [[(v[i][0] * k + .37, v[i][2] * k) if flat[min(i // cols for i in q)] else uv0[i] for i in q] for q in f]
                kw['cuv'] = True
        return s.add(v, f, mm, uv=uv, T=xform(x, y, z, rx, ry, rz, sc), fm=fm or None, **kw)

    def cyl(s, r, h, x=0, y=0, z=0, m=None, r2=None, n=14, b=None, c=False, **kw):
        r2 = r if r2 is None else r2; y0 = -h / 2 if c else 0
        b = min(s.bev, r * .2, h * .2) if b is None else b
        if s.lod or r < .02 or n < 8: b = 0
        if b > 0 and r2 > b * 1.5: prof = [(0, y0), (r - b, y0), (r, y0 + b), (r2, y0 + h - b), (r2 - b, y0 + h), (0, y0 + h)]
        else: prof = [(0, y0), (r, y0), (r2, y0 + h)] + ([(0, y0 + h)] if r2 > 0 else [])
        return s.lathe(prof, x, y, z, m, n=n, **kw)

    def cone(s, r, h, x=0, y=0, z=0, m=None, n=12, **kw): return s.lathe([(0, 0), (r, 0), (0, h)], x, y, z, m, n=n, **kw)

    def ball(s, r, x=0, y=0, z=0, m=None, sc=1, n=12, sq=None, **kw):
        """Sphere centred at x,y,z. sq=(sx,sy,sz) squashes."""
        if isinstance(sq, (int, float)): sq = (1, sq, 1)
        rows = max(3, (n if not s.lod else max(4, n // 2)) // 2 + (1 if n < 8 else 0))
        prof = [(math.sin(PI * i / rows) * r if 0 < i < rows else 0, -math.cos(PI * i / rows) * r) for i in range(rows + 1)]
        return s.lathe(prof, x, y, z, m, n=n, sc=sq or sc, crease=180, **kw)

    def ring(s, R, r, x=0, y=0, z=0, m=None, n=16, k=6, a0=0, a1=TAU, **kw):
        """Torus lying flat around Y."""
        k = s.n(k, 3)
        prof = [(R + math.cos(i / k * TAU - PI / 2) * r, math.sin(i / k * TAU - PI / 2) * r) for i in range(k + 1)]
        return s.lathe(prof, x, y, z, m, n=n, a0=a0, a1=a1, crease=180, **kw)

    def tube(s, pts, r, m=None, n=8, res=None, caps=True, closed=False, flat=1., up=None, **kw):
        """Sweep a circle along points. r may be a number, a list per point or fn(t)."""
        P = [V(p) for p in pts]
        if res and len(P) > 2: P = spline(P, s.n(res, 3), closed)
        elif s.lod and len(P) > 8: P = P[::2] + ([P[-1]] if len(P) % 2 == 0 and not closed else [])
        n = s.n(n, 3); N = len(P); mm = mat(m or s.m)
        if callable(r): R = r
        elif isinstance(r, (list, tuple)): R = lambda t: lerp(r[min(int(t * (len(r) - 1)), len(r) - 2)], r[min(int(t * (len(r) - 1)), len(r) - 2) + 1], t * (len(r) - 1) - min(int(t * (len(r) - 1)), len(r) - 2))
        else: R = lambda t: r
        if closed: P = P + [P[0]]; N += 1
        T = []
        for i in range(N):
            a = P[(i - 1) % (N - 1)] if closed else P[max(0, i - 1)]; b = P[(i + 1) % (N - 1)] if closed else P[min(N - 1, i + 1)]
            T.append((b - a).normalized())
        ref = V(up) if up else (V((0, 1, 0)) if abs(T[0].y) < .9 else V((1, 0, 0)))
        nn = T[0].cross(ref).normalized(); v, uv, f = [], [], []; L = 0; k = 1 / mm.uvs; r0 = max(R(0), R(.5), .005)
        for i in range(N):
            if i: L += (P[i] - P[i - 1]).length
            nn = (nn - T[i] * nn.dot(T[i])); nn = nn.normalized() if nn.length > 1e-5 else T[i].orthogonal().normalized()
            bb = T[i].cross(nn); t = i / (N - 1); rr = R(t)
            for j in range(n + 1):
                a = j / n * TAU; o = nn * math.cos(a) * rr + bb * math.sin(a) * rr * flat
                v.append(P[i] + o); u_, v_ = a * r0 * k, L * k
                uv.append((v_, u_) if mm.id in GRAIN_U else (u_, v_))
        c = n + 1
        for i in range(N - 1):
            for j in range(n): p = i * c + j; f.append((p, p + 1, p + c + 1, p + c))
        if caps and not closed:
            for i, sg in ((0, -1), (N - 1, 1)):
                if R(i / (N - 1)) < 1e-4: continue
                ci = len(v); v.append(P[i].copy()); uv.append((0, 0))
                for j in range(n):
                    p = i * c + j; f.append((ci, p + 1, p) if sg < 0 else (ci, p, p + 1))
        return s.add(v, f, mm, uv=uv, crease=kw.pop('crease', 70), **kw)

    # ---------------- extrusions
    def ext(s, outline, d, x=0, y=0, z=0, m=None, b=None, rx=0, ry=0, rz=0, holes=(), seg=1, side=None, sc=1, **kw):
        """Extrude a 2D outline (x right, y up) by d along Z, centred on z."""
        o = [tuple(p[:2]) for p in outline]
        o = [p for i, p in enumerate(o) if math.dist(p, o[i - 1]) > 1e-6]
        if area2(o) < 0: o.reverse()
        hs = []
        for h in holes:
            h = [tuple(p[:2]) for p in h]
            if area2(h) > 0: h.reverse()
            hs.append(h)
        mm = mat(m or s.m)
        b = min(s.bev, d * .3) if b is None else min(b, d * .45)
        if s.lod: b = 0
        bm = bmesh.new(); loops = [o] + hs
        tris = tessellate_polygon([[V((p[0], p[1], 0)) for p in L] for L in loops])
        flat = [p for L in loops for p in L]
        F = [bm.verts.new((p[0], p[1], d / 2)) for p in flat]; B = [bm.verts.new((p[0], p[1], -d / 2)) for p in flat]
        for t in tris:
            a, bb, c = (flat[i] for i in t)
            if (bb[0] - a[0]) * (c[1] - a[1]) - (bb[1] - a[1]) * (c[0] - a[0]) < 0: t = (t[0], t[2], t[1])
            try: bm.faces.new([F[i] for i in t]); bm.faces.new([B[i] for i in reversed(t)])
            except ValueError: pass
        off = 0
        for L in loops:
            k = len(L)
            for i in range(k):
                i0, i1 = off + i, off + (i + 1) % k
                try: fc = bm.faces.new((B[i0], B[i1], F[i1], F[i0])); fc.material_index = 1
                except ValueError: pass
            off += k
        bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
        return s.from_bm(bm, mm, xform(x, y, z, rx, ry, rz, sc), b=b, seg=seg, side=side, **kw)

    def slab(s, outline, h, x=0, y=0, z=0, m=None, **kw):
        """Extrude an outline drawn in plan (x, -z) upward from y."""
        return s.ext(outline, h, x, y + h / 2, z, m, rx=-PI / 2, **kw)

    def from_bm(s, bm, m=None, T=None, b=0, seg=1, side=None, angle=40, **kw):
        mm = mat(m or s.m); bm.normal_update()
        if b > 1e-5:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
            if es:
                for fc in bm.faces: fc.tag = False
                r = bmesh.ops.bevel(bm, geom=es, offset=b, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True, material=-1)
                for fc in r['faces']: fc.tag = True
        bm.verts.index_update(); bm.normal_update()
        v = [tuple(p.co) for p in bm.verts]; f, wear, fm = [], [], []
        sm = mat(side) if side else None
        for t in bm.calc_loop_triangles():
            fc = t[0].face; f.append(tuple(l.vert.index for l in t)); wear.append(1. if fc.tag else 0.)
            if sm: fm.append(sm if fc.material_index == 1 else mm)
        bm.free()
        lo = [min(p[i] for p in v) for i in range(3)]; hi = [max(p[i] for p in v) for i in range(3)]
        uv = s._boxuv(v, f, mm, [hi[i] - lo[i] for i in range(3)], kw.pop('grain', None))
        return s.add(v, f, mm, uv=uv, T=T, cuv=True, wear=wear, fm=fm or None, crease=kw.pop('crease', 40 if seg == 1 else 60), **kw)

    def frame(s, outer, inner, d, x=0, y=0, z=0, m=None, **kw): return s.ext(outer, d, x, y, z, m, holes=[inner], **kw)

    # ---------------- free surfaces
    def grid(s, fn, nu, nv, m=None, uvk=None, wrap=False, **kw):
        """Surface fn(u, v)->(x,y,z) over 0..1. Front face is where u x v points."""
        nu, nv = s.n(nu, 1), s.n(nv, 1); mm = mat(m or s.m)
        v = [V(fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]
        c = nu + 1
        if uvk is None:
            lu = sum((v[(nv // 2) * c + i + 1] - v[(nv // 2) * c + i]).length for i in range(nu)); lv = sum((v[(j + 1) * c + nu // 2] - v[j * c + nu // 2]).length for j in range(nv)); uvk = (lu, lv)
        if mm.layer in ('leaf', 'pic'): uv = [cell_uv(mm, i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        else: uv = [(i / nu * uvk[0] / mm.uvs, j / nv * uvk[1] / mm.uvs) for j in range(nv + 1) for i in range(nu + 1)]
        f = [(j * c + i, j * c + i + 1, (j + 1) * c + i + 1, (j + 1) * c + i) for j in range(nv) for i in range(nu)]
        for key in ('wind', 'ao', 'nrm', 'shadev'):
            if callable(kw.get(key)): g = kw[key]; kw[key] = [g(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        return s.add(v, f, mm, uv=uv, crease=kw.pop('crease', 180), **kw)

    def blob(s, r, x=0, y=0, z=0, m=None, sq=(1, 1, 1), amp=.2, freq=1.5, sub=3, seed=None, floor=None, fn=None, **kw):
        """Noise-displaced icosphere."""
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=max(1, sub - s.lod), radius=1)
        o = V((s.r.random() * 50, s.r.random() * 50, s.r.random() * 50)) if seed is None else V((seed * 7.1, seed * 3.3, seed * 1.7))
        v = []
        for p in bm.verts:
            d = p.co.normalized(); k = 1 + amp * noise.fractal(d * freq + o, 1., 2., 3)
            q = V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * r * k
            if fn: q = V(fn(q, d))
            if floor is not None and q.y < floor: q.y = floor + (q.y - floor) * .1
            v.append(q)
        f = [tuple(p.index for p in fc.verts) for fc in bm.faces]; bm.free()
        mm = mat(m or s.m); k = 1 / mm.uvs
        # triplanar-ish per face projection keeps texel density even
        uv = []
        for t in f:
            n = (v[t[1]] - v[t[0]]).cross(v[t[2]] - v[t[0]]); c = (v[t[0]] + v[t[1]] + v[t[2]]) / 3
            ax = max(range(3), key=lambda i: abs(c[i] / sq[i]))
            a, b = [(2, 1), (0, 2), (0, 1)][ax]
            uv.append([(v[i][a] * k + o.x, v[i][b] * k) for i in t])
        return s.add(v, f, mm, uv=uv, cuv=True, T=Matrix.Translation((x, y, z)), crease=kw.pop('crease', 180), **kw)

    def cushion(s, w, h, d, x=0, y=0, z=0, m=None, puff=.5, n=6, **kw):
        """Soft rounded block (superellipsoid) standing on y."""
        e = lerp(.5, .9, puff) * .6 + .1
        def sp(a, k): c = math.cos(a); return math.copysign(abs(c) ** k, c)
        def sq_(a, k): c = math.sin(a); return math.copysign(abs(c) ** k, c)
        def fn(u, vv):
            th = u * TAU; ph = (vv - .5) * PI
            return (sp(ph, e) * sq_(th, e) * w / 2, sq_(ph, e) * h / 2 + h / 2, sp(ph, e) * sp(th, e) * d / 2)
        with s.at(x, y, z, **{k: kw.pop(k) for k in ('rx', 'ry', 'rz') if k in kw}): return s.grid(fn, n * 3, n + 2, m, **kw)

    def drape(s, w, h, x=0, y=0, z=0, m=None, folds=6, depth=.05, flare=0., wave=0., nu=None, nv=4, **kw):
        """Hanging folded cloth, top edge at y, facing +Z."""
        ph = s.r.random() * 6
        def fn(u, vv):
            t = 1 - vv; X = (u - .5) * w * (1 + flare * t)
            return (X, -t * h + wave * math.sin(u * 9 + ph) * t, math.sin(u * folds * TAU + ph) * depth * (.5 + .5 * t))
        with s.at(x, y, z, ry=kw.pop('ry', 0)): return s.grid(fn, nu or folds * 4, nv, m, two=True, **kw)

    # ---------------- cards
    def card(s, w, h, x=0, y=0, z=0, m='pic:blank', rx=0, ry=0, rz=0, c=True, **kw):
        """Flat picture facing +Z."""
        mm = mat(m); y0 = -h / 2 if c else 0
        v = [(-w / 2, y0, 0), (w / 2, y0, 0), (w / 2, y0 + h, 0), (-w / 2, y0 + h, 0)]
        uv = [cell_uv(mm, 0, 0), cell_uv(mm, 1, 0), cell_uv(mm, 1, 1), cell_uv(mm, 0, 1)] if mm.layer in ('leaf', 'pic') else [(p[0] / mm.uvs, p[1] / mm.uvs) for p in v]
        return s.add(v, [(0, 1, 2, 3)], mm, uv=uv, T=xform(x, y, z, rx, ry, rz), smooth=False, **kw)

    def leafcard(s, p, nrm, size, m, centre=None, spin=None, up=None, ao=0., wind=1., aspect=1., anchor=0., shade=None, dome=0.):
        """Foliage quad at p facing nrm, shaded as if part of a ball around `centre`."""
        p, n = V(p), V(nrm).normalized(); mm = mat(m)
        ref = V(up) if up else (V((0, 1, 0)) if abs(n.y) < .95 else V((1, 0, 0)))
        t = ref.cross(n).normalized(); b = n.cross(t)
        a = s.r.random() * TAU if spin is None else spin
        t, b = t * math.cos(a) + b * math.sin(a), b * math.cos(a) - t * math.sin(a)
        hw, hh = size * .5 * aspect, size * .5; o = p + b * hh * anchor
        v = [o - t * hw - b * hh, o + t * hw - b * hh, o + t * hw + b * hh, o - t * hw + b * hh]
        fl = s.r.random() < .5
        uv = [cell_uv(mm, (1 - u) if fl else u, w) for u, w in ((0, 0), (1, 0), (1, 1), (0, 1))]
        A = [ao] * 4; F = [(0, 1, 2, 3)]
        if dome:  # a raised middle gives the card some body
            v.append(o + n * size * dome); uv.append(cell_uv(mm, .5, .5)); F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]; A = [ao] * 5
        if shade is not None: nr, A = zip(*(shade(q, n) for q in v)); nr, A = list(nr), list(A)
        elif centre is not None: nr = [((q - V(centre)).normalized() * .8 + n * .2 + V((0, .25, 0))).normalized() for q in v]
        else: nr = [(n + V((0, .6, 0))).normalized()] * 4
        wl = [wind * .6, wind * .6, wind, wind] if anchor else [wind] * len(v)
        return s.add(v, F, mm, uv=uv, nrm=nr, ao=A, wind=wl, noao=True)

    def deform(s, fn, start=0):
        for P in s.pieces[start:]: P.v = [V(fn(p)) for p in P.v]

    def since(s): return len(s.pieces)


def cell_uv(mm, u, v):
    tab, (gx, gy) = (LEAF, LEAF_GRID) if mm.layer == 'leaf' else (PIC, PIC_GRID)
    c = tab[mm.cell]; cx, cy, cw, ch = (c + (1, 1))[:4] if isinstance(c, tuple) else (c % gx, c // gx, 1, 1)
    e = .004
    return ((cx + e + u * (cw - 2 * e)) / gx, (cy + e + (1 - v) * (ch - 2 * e)) / gy)


def simplify_prof(p):
    out = [p[0]]
    for i in range(1, len(p) - 1):
        a, b, c = out[-1], p[i], p[i + 1]
        ab = (b[0] - a[0], b[1] - a[1]); bc = (c[0] - b[0], c[1] - b[1])
        la, lb = math.hypot(*ab), math.hypot(*bc)
        if la < 1e-6: continue
        cr = abs(ab[0] * bc[1] - ab[1] * bc[0]) / max(la * lb, 1e-9)
        if cr > .35 or la > .5 * max(q[0] for q in p) + .3: out.append(b)
    out.append(p[-1]); return out


def bevel_box(hx, hy, hz, b, seg=1):
    """Chamfered or rounded box. Returns verts, faces, per-face wear."""
    H = (hx, hy, hz); v, f, w = [], [], []
    idx = {}
    def vert(p):
        key = tuple(round(c, 6) for c in p)
        if key not in idx: idx[key] = len(v); v.append(tuple(p))
        return idx[key]
    def face(pts, wear):
        q = []
        for p in pts:
            i = vert(p)
            if i not in q: q.append(i)
        if len(q) < 3: return
        A, B, C = V(v[q[0]]), V(v[q[1]]), V(v[q[2]])
        if (B - A).cross(C - A).dot(A + B + C) < 0: q.reverse()
        f.append(tuple(q)); w.append(wear)
    I = [h - b for h in H]
    def pt(sg, d):
        """Point on the corner `sg` in direction d (components >= 0)."""
        d = V(d).normalized(); return tuple(sg[k] * (I[k] + d[k] * b) for k in range(3))
    def unit(ax, o=None, t=0.):
        d = [0., 0., 0.]; d[ax] = math.cos(t * PI / 2)
        if o is not None: d[o] = math.sin(t * PI / 2)
        return d
    for ax in range(3):
        ua, va = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            pts = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                sg = [0, 0, 0]; sg[ax] = s; sg[ua] = su; sg[va] = sv; pts.append(pt(sg, unit(ax)))
            face(pts, 0.)
            for o in (ua, va):
                if o < ax: continue
                run = 3 - ax - o
                for so in (-1, 1):
                    for i in range(seg):
                        e = []
                        for t, r in ((i / seg, -1), (i / seg, 1), ((i + 1) / seg, 1), ((i + 1) / seg, -1)):
                            sg = [0, 0, 0]; sg[ax] = s; sg[o] = so; sg[run] = r; e.append(pt(sg, unit(ax, o, t)))
                        face(e, 1.)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                sg = (sx, sy, sz)
                G = lambda i, j: pt(sg, _sph(i / seg, j / seg, (seg - i - j) / seg))
                for i in range(seg):
                    for j in range(seg - i):
                        face([G(i, j), G(i + 1, j), G(i, j + 1)], 1.)
                        if i + j < seg - 1: face([G(i + 1, j), G(i + 1, j + 1), G(i, j + 1)], 1.)
    return v, f, w

def _sph(a, b, c):
    """Barycentric blend of the three axes that matches the edge arcs."""
    return (math.sin(c * PI / 2), math.sin(a * PI / 2), math.sin(b * PI / 2))


# ------------------------------------------------------------------ baking
def _hemi(n=20):
    out = []
    for i in range(n):
        u = (i + .5) / n; a = i * 2.39996; r = math.sqrt(u)
        out.append(V((math.cos(a) * r, math.sin(a) * r, math.sqrt(1 - u))))
    return out
HEMI = _hemi(24)


def bake(M):
    """Turns pieces into indexed vertex streams per part and layer."""
    allv = [p for P in M.pieces for p in P.v]
    lo = V([min(p[i] for p in allv) for i in range(3)]); hi = V([max(p[i] for p in allv) for i in range(3)])
    size = max(hi - lo); R = M.aoR or min(max(size * .35, .05), 4.)
    # occluders
    ov, of = [], []
    for P in M.pieces:
        if P.m.layer != 'solid' or P.noao == 'skip': continue
        o = len(ov); ov += P.v; of += [tuple(i + o for i in q) for q in P.f]
    bvh = BVHTree.FromPolygons(ov, of) if of and M.meta.get('ao', True) else None
    rays = HEMI if not M.lod else HEMI[::2]
    cache = {}
    eps = max(size * 2e-4, 2e-4)
    def occl(p, n):
        key = (round(p.x / (R * .02)), round(p.y / (R * .02)), round(p.z / (R * .02)), round(n.x * 3), round(n.y * 3), round(n.z * 3))
        if key in cache: return cache[key]
        t = n.orthogonal().normalized(); b = n.cross(t); o = p + n * eps * 4; acc = 0.
        for h in rays:
            d = t * h.x + b * h.y + n * h.z
            hit = bvh.ray_cast(o, d, R)
            dist = hit[3] if hit[0] is not None else None
            if M.ground and d.y < -1e-3 and o.y > -1e-3:
                g = -o.y / d.y
                if g < R and (dist is None or g < dist): dist = g; acc += .6 * (1 - dist / R) ** 1.5; continue
            if dist is not None: acc += (1 - dist / R) ** 1.2
        cache[key] = r = min(1., acc / len(rays) * 1.25); return r

    streams = {}
    for P in M.pieces:
        nv = len(P.v); fn, fa = [], []
        for q in P.f:
            a = P.v[q[0]]; n = V((0, 0, 0))
            for i in range(1, len(q) - 1): n += (P.v[q[i]] - a).cross(P.v[q[i + 1]] - a)
            l = n.length; fa.append(l); fn.append(n / l if l > 1e-12 else V((0, 1, 0)))
        cuv = P.uv is not None and len(P.uv) == len(P.f) and len(P.f) and isinstance(P.uv[0], list)
        # weld by position for smoothing
        if P.nrm is None and P.smooth:
            q5 = 1 / max(size * 1e-5, 1e-6); wid = {}; W = []
            for p in P.v:
                k = (round(p.x * q5), round(p.y * q5), round(p.z * q5)); W.append(wid.setdefault(k, len(wid)))
            adj = [[] for _ in wid]
            for fi, q in enumerate(P.f):
                for i in q: adj[W[i]].append(fi)
            cosc = math.cos(math.radians(min(P.crease, 179)))
        for fi, q in enumerate(P.f):
            if fa[fi] < 1e-12: continue
            mm = P.fm[fi] if P.fm else P.m
            S = streams.get((P.part, mm.layer))
            if S is None: S = streams[(P.part, mm.layer)] = {'map': {}, 'v': [], 'i': []}
            wear = P.wear[fi] if P.wear else 0.
            for side in ((1, -1) if P.two and mm.layer == 'solid' else (1,)):
                ids = []
                for ci, i in enumerate(q):
                    p = P.v[i]
                    if P.nrm is not None: n = P.nrm[i]
                    elif not P.smooth: n = fn[fi]
                    else:
                        n = V((0, 0, 0)); f0 = fn[fi]
                        for g in adj[W[i]]:
                            if g == fi or fn[g].dot(f0) > cosc: n += fn[g] * (fa[g] ** .5 if P.wear else fa[g])
                        n = n.normalized() if n.length > 0 else f0
                    if side < 0: n = -n
                    if P.uv is None:
                        an = [abs(c) for c in fn[fi]]; ax = an.index(max(an)); a_, b_ = [(2, 1), (0, 2), (0, 1)][ax]; uv = (p[a_] / mm.uvs, p[b_] / mm.uvs)
                    else: uv = P.uv[fi][ci] if cuv else P.uv[i]
                    if P.ao is not None: ao = P.ao[i]
                    elif bvh and not P.noao and mm.layer == 'solid': ao = occl(p, n)
                    else: ao = 0.
                    if mm.shade != 1: ao = 1 - (1 - ao) * mm.shade
                    wind = P.wind[i] if P.wind is not None else mm.wind
                    col = P.col[i] if P.col is not None else mm.col
                    amt = 255 if P.col is not None else mm.amt
                    key = (round(p.x, 5), round(p.y, 5), round(p.z, 5), round(n.x, 2), round(n.y, 2), round(n.z, 2), round(uv[0], 4), round(uv[1], 4), mm.idx, col, amt, wear, round(wind, 2), mm.emit, mm.flags)
                    vi = S['map'].get(key)
                    if vi is None:
                        vi = S['map'][key] = len(S['v'])
                        S['v'].append((p.x, p.y, p.z, n.x, n.y, n.z, uv[0], uv[1], col[0], col[1], col[2], amt, mm.idx, min(255, mm.emit / 8 * 255), min(255, wind / 2 * 255), mm.flags, wear, ao))
                    ids.append(vi)
                if side < 0: ids.reverse()
                for k in range(1, len(ids) - 1): S['i'] += (ids[0], ids[k], ids[k + 1])
    return streams, lo, hi


def save(M, extra=None):
    streams, lo, hi = bake(M)
    os.makedirs(OUT, exist_ok=True)
    blob = bytearray(); desc = []
    for (part, layer), S in sorted(streams.items()):
        a = np.array(S['v'], np.float32); i = np.array(S['i'], np.uint32)
        piv = np.array(M.parts[part]['pivot'], np.float32); a[:, :3] -= piv
        desc.append({'part': part, 'layer': layer, 'nv': len(a), 'ni': len(i), 'off': len(blob)})
        blob += a.tobytes() + i.tobytes()
    name = M.name + (f'@{M.lod}' if M.lod else '')
    head = {'name': M.name, 'lod': M.lod, 'parts': M.parts, 'marks': M.marks, 'meta': {**M.meta, **(extra or {})}, 'lo': list(lo), 'hi': list(hi), 'streams': desc}
    open(os.path.join(OUT, name + '.bin'), 'wb').write(blob); json.dump(head, open(os.path.join(OUT, name + '.json'), 'w'))
    return sum(d['ni'] for d in desc) // 3


# ------------------------------------------------------------------ registry
REG = {}
def model(name, group='props', variants=None, lod=True, **meta):
    """Registers fn(M, variant). variants: list of names; the first is the default."""
    def deco(fn):
        REG[name] = dict(fn=fn, group=group, variants=variants or [None], lod=lod, meta=meta); return fn
    return deco
