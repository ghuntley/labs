"""Modelling kit for the rescue sets. Runs inside Blender:

    blender -b --python tests/the-matrix/rescue/art/<set>.py

Geometry is authored in game space (Y up, metres) and accumulated per (part, material).
`finish()` turns it into Blender meshes, bakes ambient occlusion into vertex colours with
ray casts against a BVH, and exports a meshopt GLB.

Materials:
  T(name, tile, color)      textured surface from assets/rescue/tex/<name>_*.webp, tinted by vertex colour
  L(id, color, ...)         shared library material lib_<id>
  P(color, kind)            flat palette colour; kinds matte satin gloss metal chrome glow glass

`B(name, micro=...)` rounds off the hard edges of every box and cylinder that has no bevel of its own.
`with b.fine():` sends extra detail to a companion part that lower quality tiers leave out; `with b.hero():` to one
only desktop tiers draw. `b.tiers(name, fn)` builds a coarse `name` and a full `<name>_hi` that replaces it on desktop.
`since`/`warp`/`tint` bend and recolour what was just built.
"""
import bpy, bmesh, math, os, sys, json, random, subprocess, struct
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../tools'))
import mxb

OUT = os.path.join(mxb.GAME, 'assets/rescue')
TMP = '/tmp/art'
os.makedirs(TMP, exist_ok=True)
PI = math.pi


def layout():
    p = os.path.join(TMP, 'layout.json')
    subprocess.run(['node', os.path.join(HERE, 'layout.mjs'), p], check=True)
    return json.load(open(p))


def lin(c):
    if isinstance(c, str):
        c = c.lstrip('#'); c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c[:3])


class Mat:
    def __init__(s, key, color='#ffffff', tile=1.0, extras=None, ao=True):
        s.key, s.color, s.tile, s.extras, s.ao = key, lin(color), tile, extras or {}, ao

    def c(s, color):
        m = Mat(s.key, color, s.tile, s.extras, s.ao); return m

    def k(s, f):
        m = Mat(s.key, '#ffffff', s.tile, s.extras, s.ao); m.color = tuple(min(1, v * f) for v in s.color); return m


def T(name, tile=1.0, color='#ffffff', tag=None, ao=True, **ex):
    return Mat('tx_' + name + ('__' + tag if tag else ''), color, tile, ex, ao)


def L(mid, color='#ffffff', tag=None, tile=1.0, **ex):
    return Mat('lib_' + mid + ('__' + tag if tag else ''), color, tile, ex)


KINDS = {'matte': (0.85, 0), 'satin': (0.5, 0), 'gloss': (0.22, 0), 'metal': (0.38, 1), 'chrome': (0.12, 1), 'rough': (0.6, 0.8), 'glow': (1, 0), 'glow2': (1, 0), 'glass': (0.05, 0), 'cloth': (1, 0)}


def P(color, kind='satin'):
    return Mat('pal_' + kind, color, 1.0, {}, not kind.startswith('glow') and kind != 'glass')


# Cells of the marks atlas; keep in step with MARK in acts/rescue/surfaces.js.
MARKS = 'rust leak drain hatch vent scuff hazard warning moss tar grit crack skid paper damp stencil'.split()
MARK = T('marks', 1, ao=False, noocc=1)


def rng(seed=1):
    return random.Random(seed)


class Geo:
    """Triangle soup with per-corner normals, uvs and colours."""
    def __init__(s):
        s.v, s.n, s.uv, s.c = [], [], [], []

    def tri(s, a, b, c, na, nb, nc, ua, ub, uc, col):
        s.v += (a, b, c); s.n += (na, nb, nc); s.uv += (ua, ub, uc); s.c += (col, col, col)


class B:
    """Builder. All primitives go to the current part through the current transform."""
    def __init__(s, name, micro=0.0, least=0.012, most=30.0):
        """micro: largest automatic bevel in metres. Boxes thinner than `least` or longer than `most` stay sharp."""
        s.micro, s.least, s.most = micro, least, most
        s.name = name; s.parts = {}; s.order = []; s.stack = [Matrix.Identity(4)]; s.meta = {}
        s.part('static'); s.m = P('#808080'); s.r = random.Random(7); s.uvoff = (0, 0); s.ao_on = True; s.lo = False

    # ---- structure
    def part(s, name, origin=(0, 0, 0), **meta):
        if name not in s.parts:
            s.parts[name] = {}; s.order.append(name); s.meta[name] = dict(origin=tuple(origin), **meta)
        s.cur = name; return s

    def fine(s, level=2, shadow=False):
        """Detail for medium and up, in a part beside the current one. Level 0 keeps it in the part itself."""
        b = s
        class C:
            def __enter__(c):
                c.was = b.cur
                if not level: return b
                meta = {k: v for k, v in b.meta[c.was].items() if k != 'origin'}
                meta['detail'] = level
                if not shadow: meta['noshadow'] = 1
                b.part(c.was + '_fine', b.meta[c.was]['origin'], **meta); return b
            def __exit__(c, *e): b.cur = c.was
        return C()

    def hero(s, shadow=False):
        """Close-up detail for the desktop tiers only, in a `<part>_hero` part."""
        b = s
        class C:
            def __enter__(c):
                c.was = b.cur
                host = c.was[:-5] if c.was.endswith('_fine') else c.was
                meta = {k: v for k, v in b.meta[host].items() if k != 'origin'}
                meta['detail'] = 3
                if not shadow: meta['noshadow'] = 1
                b.part(host + '_hero', b.meta[host]['origin'], **meta); return b
            def __exit__(c, *e): b.cur = c.was
        return C()

    def tiers(s, name, fn, level=3, **meta):
        """Build a part twice: coarse as `name` for phones and low tiers, full as `<name>_hi` for desktop."""
        s.part(name, **meta); was = s.micro; s.lo = True; s.micro = 0.0
        fn(True); s.lo = False; s.micro = was
        s.part(name + '_hi', hi=level, **meta); fn(False)

    def _n(s, n, least=4):
        return max(min(n, least), round(n * 0.55)) if s.lo else n

    def sharp(s):
        """No automatic bevels inside."""
        b = s
        class C:
            def __enter__(c): c.was = b.micro; b.micro = 0.0; return b
            def __exit__(c, *e): b.micro = c.was
        return C()

    def _auto(s, m, *dims):
        m = m or s.m
        if not s.micro or any(k in m.key for k in ('glow', 'glass', 'screens', 'signs', 'decals', 'marks', 'louvre')): return 0.0
        lo, hi = min(dims), max(dims)
        if lo < s.least or hi > s.most: return 0.0
        return min(s.micro, lo * 0.18)

    def use(s, m):
        s.m = m; return s

    def _g(s, m):
        d = s.parts[s.cur]
        if m.key not in d: d[m.key] = (m, Geo())
        return d[m.key][1]

    def push(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1):
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
        if sc != 1:
            sc = sc if isinstance(sc, (tuple, list)) else (sc, sc, sc)
            M = M @ Matrix.Diagonal((*sc, 1))
        s.stack.append(s.stack[-1] @ M); return s

    def pop(s):
        s.stack.pop()

    def at(s, *a, **k):
        b = s
        class C:
            def __enter__(c): b.push(*a, **k); return b
            def __exit__(c, *e): b.pop()
        return C()

    def jit(s):
        s.uvoff = (s.r.random() * 7, s.r.random() * 7)

    # ---- raw emission
    def emit(s, verts, faces, m=None, smooth=0.0, uvs=None, normals=None, cols=None):
        """verts: list of xyz; faces: index tuples (ccw outward). smooth: crease angle in degrees (0 flat)."""
        m = m or s.m; g = s._g(m); M = s.stack[-1]; N3 = M.to_3x3().inverted_safe().transposed()
        V = [Vector(v) for v in verts]
        W = [M @ v for v in V]
        fn = []
        for f in faces:
            n = Vector((0, 0, 0))
            for i in range(len(f)):
                a, b = V[f[i]], V[f[(i + 1) % len(f)]]
                n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y)
            fn.append(n)
        if smooth and normals is None:
            adj = {}
            for fi, f in enumerate(faces):
                for i in f: adj.setdefault(i, []).append(fi)
            un = [n.normalized() for n in fn]; cosl = math.cos(math.radians(smooth))
        flip = M.to_3x3().determinant() < 0
        t = 1 / m.tile; ou, ov = s.uvoff
        for fi, f in enumerate(faces):
            n = fn[fi].normalized()
            if n.length_squared == 0: continue
            ax = max(range(3), key=lambda i: abs(n[i]))
            cn, cu = [], []
            for k, i in enumerate(f):
                if normals is not None: nn = Vector(normals[i])
                elif smooth:
                    nn = Vector((0, 0, 0))
                    for o in adj[i]:
                        if un[o].dot(n) >= cosl: nn += fn[o]
                    nn.normalize()
                else: nn = n
                cn.append(tuple((N3 @ nn).normalized()))
                if uvs is not None:
                    u = uvs[fi][k] if isinstance(uvs, dict) or (uvs and isinstance(uvs[0][0], (tuple, list))) else uvs[i]
                    cu.append(u)
                else:
                    p = V[i]
                    if ax == 0: u = ((-p.z if n.x > 0 else p.z), p.y)
                    elif ax == 1: u = (p.x, -p.z if n.y > 0 else p.z)
                    else: u = ((p.x if n.z > 0 else -p.x), p.y)
                    cu.append((u[0] * t + ou, u[1] * t + ov))
            for k in range(1, len(f) - 1):
                a, b, c = 0, k, k + 1
                if flip: b, c = c, b
                g.tri(tuple(W[f[a]]), tuple(W[f[b]]), tuple(W[f[c]]), cn[a], cn[b], cn[c], cu[a], cu[b], cu[c], m.color)
                if cols is not None:
                    for q, i in ((-3, a), (-2, b), (-1, c)):
                        cc = cols[f[i]]; cc = cc if isinstance(cc, (tuple, list)) else (cc, cc, cc)
                        g.c[q] = (m.color[0] * cc[0], m.color[1] * cc[1], m.color[2] * cc[2])

    def bm(s, bm, m=None, smooth=0.0):
        bm.verts.index_update()
        s.emit([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], m, smooth)
        bm.free()

    # ---- primitives
    def cbox(s, x, y, z, sx, sy, sz, bev, m=None, skip=''):
        """Chamfered box whose chamfers blend the normals of the faces they join, so one segment reads as a round."""
        h = (sx / 2, sy / 2, sz / 2); c = (x, y, z); bev = min(bev, min(h) * 0.9)
        gone = {( 'xyz'.index(ch.lower()), 1 if ch.isupper() else -1) for ch in skip}
        cut = lambda a, g: 0.0 if (a, g) in gone else bev
        V, N, F = [], [], []
        def vert(a, sg):
            # corner of the face on axis a in octant sg
            p = [c[k] + sg[k] * (h[k] if k == a else h[k] - cut(k, sg[k])) for k in range(3)]
            n = [0.0, 0.0, 0.0]; n[a] = float(sg[a]); V.append(tuple(p)); N.append(tuple(n)); return len(V) - 1
        idx = {}
        for a in range(3):
            for i in (-1, 1):
                for j in (-1, 1):
                    for k in (-1, 1): idx[(a, (i, j, k))] = vert(a, (i, j, k))
        def face(f):
            P_ = [Vector(V[i]) for i in f]; n = (P_[1] - P_[0]).cross(P_[2] - P_[0])
            if n.length < 1e-12: n = (P_[2] - P_[0]).cross(P_[-1] - P_[0])
            if n.length < 1e-12: return
            mid = sum(P_, Vector()) / len(P_) - Vector(c)
            F.append(tuple(f) if n.dot(mid) > 0 else tuple(reversed(f)))
        def sg3(a, ga, u, gu, w, gw):
            r = [0, 0, 0]; r[a] = ga; r[u] = gu; r[w] = gw; return tuple(r)
        for a in range(3):
            u, w = (a + 1) % 3, (a + 2) % 3
            for ga in (-1, 1):
                if (a, ga) in gone: continue
                face([idx[(a, sg3(a, ga, u, i, w, j))] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                for gu in (-1, 1):
                    if (u, gu) in gone: continue
                    p, q = sg3(a, ga, u, gu, w, -1), sg3(a, ga, u, gu, w, 1)
                    face([idx[(a, p)], idx[(a, q)], idx[(u, q)], idx[(u, p)]])
        for i in (-1, 1):
            for j in (-1, 1):
                for k in (-1, 1):
                    g = (i, j, k)
                    if any((a, g[a]) in gone for a in range(3)): continue
                    face([idx[(a, g)] for a in range(3)])
        s.emit(V, F, m, normals=N)

    def box(s, x, y, z, sx, sy, sz, m=None, bev=0.0, seg=1, skip=''):
        """Box centred at x,y,z. skip: faces to omit ('x','X','y','Y','z','Z' for -/+)."""
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        if s.micro and seg == 1 and len(skip) < 3:
            r = bev if bev > 0 else s._auto(m, sx, sy, sz)
            if r > 0: return s.cbox(x, y, z, sx, sy, sz, r, m, skip)
        if bev > 0 and not s.lo:
            bev = min(bev, min(sx, sy, sz) * 0.45)
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts: v.co = Vector((v.co.x * sx + x, v.co.y * sy + y, v.co.z * sz + z))
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, affect='EDGES', profile=0.5)
            if skip:
                kill = [f for f in bm.faces if _skip(f.normal, skip)]
                bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
            if seg > 1:
                # weighted-ish: keep big faces flat by emitting with limited smoothing
                s.bm(bm, m, 50 if seg > 1 else 0)
            else: s.bm(bm, m, 0)
            return
        V = [(x - hx, y - hy, z - hz), (x + hx, y - hy, z - hz), (x + hx, y + hy, z - hz), (x - hx, y + hy, z - hz),
             (x - hx, y - hy, z + hz), (x + hx, y - hy, z + hz), (x + hx, y + hy, z + hz), (x - hx, y + hy, z + hz)]
        F = {'Z': (4, 5, 6, 7), 'z': (1, 0, 3, 2), 'X': (5, 1, 2, 6), 'x': (0, 4, 7, 3), 'Y': (7, 6, 2, 3), 'y': (0, 1, 5, 4)}
        s.emit(V, [f for k, f in F.items() if k not in skip], m)

    def mm(s, x0, y0, z0, x1, y1, z1, m=None, **k):
        s.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), m, **k)

    def blk(s, x, y, z, sx, sy, sz, m=None, **k):
        """Box standing on y."""
        k.setdefault('skip', 'y'); s.box(x, y + sy / 2, z, sx, sy, sz, m, **k)

    def rbox(s, x, y, z, sx, sy, sz, r, m=None, n=3, bulge=0.0):
        """Rounded box with smooth normals (cushions, housings)."""
        if s.lo: n = 1
        h = (sx / 2, sy / 2, sz / 2); r = min(r, min(h) * 0.98)
        def axis(hh):
            inner = hh - r; a = [-(inner + r * math.tan(PI / 4 * (1 - i / n))) for i in range(n + 1)]
            mid = [0.0] if bulge and inner > 0.01 else []
            b = [-v for v in reversed(a)]
            return a + mid + (b if inner > 1e-5 else b[1:])
        A = [axis(v) for v in h]; V, N, F = [], [], []
        for ax in range(3):
            u, w = (ax + 1) % 3, (ax + 2) % 3
            for sg in (1, -1):
                base = len(V)
                for i, pu in enumerate(A[u]):
                    for j, pw in enumerate(A[w]):
                        p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = pu; p[w] = pw
                        q = [max(-(h[k] - r), min(h[k] - r, p[k])) for k in range(3)]
                        d = Vector([p[k] - q[k] for k in range(3)]).normalized()
                        o = Vector(q) + d * r
                        if bulge:
                            fu = 1 - (pu / h[u]) ** 2; fw = 1 - (pw / h[w]) ** 2
                            o[ax] += sg * bulge * fu * fw
                        V.append((o.x + x, o.y + y, o.z + z)); N.append(tuple(d))
                nw = len(A[w])
                for i in range(len(A[u]) - 1):
                    for j in range(nw - 1):
                        a = base + i * nw + j; f = (a, a + nw, a + nw + 1, a + 1)
                        F.append(f if sg > 0 else f[::-1])
        s.emit(V, F, m, normals=N)

    def quad(s, a, b, c, d, m=None, uv=None, grid=None):
        """Quad a-b-c-d counter-clockwise seen from the front. grid=(nu,nv) subdivides for AO."""
        if uv is not None:
            u0, v0, u1, v1 = uv; s.emit([a, b, c, d], [(0, 1, 2, 3)], m, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]); return
        if grid:
            nu, nv = grid; A, Bv, C, D = map(Vector, (a, b, c, d)); V = []; F = []
            for j in range(nv + 1):
                l, r = A.lerp(D, j / nv), Bv.lerp(C, j / nv)
                for i in range(nu + 1): V.append(l.lerp(r, i / nu))
            for j in range(nv):
                for i in range(nu):
                    k = j * (nu + 1) + i; F.append((k, k + 1, k + nu + 2, k + nu + 1))
            s.emit(V, F, m); return
        s.emit([a, b, c, d], [(0, 1, 2, 3)], m)

    def floor(s, x0, z0, x1, z1, y, m=None, cell=None, down=False):
        g = (max(1, round((x1 - x0) / cell)), max(1, round((z1 - z0) / cell))) if cell else None
        if down: s.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), m, grid=g)
        else: s.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), m, grid=g)

    def wall(s, a, b, y0, y1, m=None, cell=None, uv=None):
        """Vertical quad from (x,z) a to b. a=(0,0) -> b=(1,0) faces +Z."""
        g = (max(1, round(math.dist(a, b) / cell)), max(1, round((y1 - y0) / cell))) if cell else None
        s.quad((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), m, uv=uv, grid=g)

    def lathe(s, prof, m=None, n=16, x=0, y=0, z=0, smooth=50, a0=0, a1=2 * PI, caps=False):
        """Revolve [(r, y), ...] about Y. Profile runs bottom to top on the outside."""
        if s.lo:
            n = s._n(n, 6)
            if len(prof) > 5:
                span = max(max(p[0] for p in prof), max(p[1] for p in prof) - min(p[1] for p in prof)) * 0.04
                out = [prof[0]]
                for i in range(1, len(prof) - 1):
                    (ax, ay), (px, py), (cx, cy) = out[-1], prof[i], prof[i + 1]
                    l = math.hypot(cx - ax, cy - ay) or 1e-9
                    if abs((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / l > span or i % 3 == 0: out.append(prof[i])
                prof = out + [prof[-1]]
        full = abs(a1 - a0 - 2 * PI) < 1e-6; cols = n if full else n + 1
        V, F = [], []
        for r, h in prof:
            for i in range(cols):
                a = a0 + (a1 - a0) * i / n; V.append((x + r * math.cos(a), y + h, z - r * math.sin(a)))
        for j in range(len(prof) - 1):
            for i in range(n):
                i2 = (i + 1) % cols; a, b, c, d = j * cols + i, j * cols + i2, (j + 1) * cols + i2, (j + 1) * cols + i
                if prof[j][0] < 1e-6: F.append((a, c, d))
                elif prof[j + 1][0] < 1e-6: F.append((a, b, c))
                else: F.append((a, b, c, d))
        if caps and full:
            if prof[0][0] > 1e-6: F.append(tuple(reversed(range(cols))))
            if prof[-1][0] > 1e-6: F.append(tuple(range((len(prof) - 1) * cols, len(prof) * cols)))
        s.emit(V, F, m, smooth)

    def cyl(s, x, y, z, r, h, m=None, n=16, r2=None, bev=0.0, caps=True):
        r2 = r if r2 is None else r2
        if not bev and caps and s.micro and n >= 8 and min(r, r2) >= 0.015: bev = min(s._auto(m, r * 2, h, r * 2), min(r, r2) * 0.3)
        if bev and not s.lo: s.lathe([(r - bev, 0), (r, bev), (r2, h - bev), (r2 - bev, h)], m, n, x, y, z, caps=caps)
        else: s.lathe([(r, 0), (r2, h)], m, n, x, y, z, caps=caps)

    def ball(s, x, y, z, r, m=None, n=12, sy=1.0):
        k = max(4, n // 2)
        s.lathe([(r * math.sin(PI * i / k), -r * sy * math.cos(PI * i / k)) for i in range(k + 1)], m, n, x, y, z, smooth=80)

    def rod(s, a, b, r, m=None, n=8, caps=True, r2=None):
        s.tube([a, b], r, m, n, caps, r2)

    def tube(s, pts, r, m=None, n=8, caps=False, r2=None, closed=False):
        if s.lo:
            n = s._n(n)
            if len(pts) > 8: pts = list(pts[:-1:2]) + ([] if closed else [pts[-1]])
        P_ = [Vector(p) for p in pts]
        if closed: P_.append(P_[0])
        k = len(P_); T_ = []
        for i in range(k):
            if closed and (i == 0 or i == k - 1): t = P_[1] - P_[-2]
            else: t = P_[min(k - 1, i + 1)] - P_[max(0, i - 1)]
            T_.append(t.normalized())
        up = Vector((0, 1, 0)) if abs(T_[0].y) < 0.9 else Vector((1, 0, 0))
        u = T_[0].cross(up).normalized(); V, N, F = [], [], []
        for i in range(k):
            t = T_[i]; u = (u - t * u.dot(t)).normalized(); w = t.cross(u)
            rr = r if r2 is None else r + (r2 - r) * i / (k - 1)
            sc = 1.0
            if 0 < i < k - 1:
                d = (P_[i] - P_[i - 1]).normalized(); sc = min(1.6, 1 / max(0.5, d.dot(t)))
            for j in range(n):
                a = 2 * PI * j / n; d = u * math.cos(a) + w * math.sin(a)
                V.append(P_[i] + d * rr * sc); N.append(tuple(d))
        for i in range(k - 1):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
        s.emit(V, F, m, normals=N)
        if caps and not closed:
            s.emit(V[:n], [tuple(reversed(range(n)))], m); s.emit(V[-n:], [tuple(range(n))], m)

    def prism(s, poly, y0, y1, m=None, bev=0.0, smooth=0.0, top=True, bot=False):
        """Extrude polygon [(x,z),...] vertically."""
        poly = list(poly)
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        if area > 0: poly.reverse()   # want clockwise in (x,z) so that sides face out
        bm = bmesh.new()
        lo = [bm.verts.new((p[0], y0, p[1])) for p in poly]; hi = [bm.verts.new((p[0], y1, p[1])) for p in poly]
        n = len(poly)
        for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        ft = bm.faces.new(hi); fb = bm.faces.new(lo[::-1])
        bm.normal_update()
        if not bev and s.micro and not smooth and len(poly) <= 12:
            xs, zs = [p[0] for p in poly], [p[1] for p in poly]
            bev = s._auto(m, max(xs) - min(xs), y1 - y0, max(zs) - min(zs))
        if bev:
            es = [e for e in bm.edges if not (not bot and all(abs(v.co.y - y0) < 1e-6 for v in e.verts))]
            bmesh.ops.bevel(bm, geom=es, offset=bev, segments=1, affect='EDGES', profile=0.5)
            bm.normal_update()
        kill = [f for f in bm.faces if (not bot and f.normal.y < -0.99 and f.calc_center_median().y < y0 + 1e-4) or (not top and f.normal.y > 0.99 and f.calc_center_median().y > y1 - 1e-4)]
        if kill: bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
        ng = [f for f in bm.faces if len(f.verts) > 4]
        if ng: bmesh.ops.triangulate(bm, faces=ng)
        s.bm(bm, m, smooth)

    def slab(s, poly, d, m=None, bev=0.0, smooth=0.0, z=0.0, holes=None):
        """Extrude a 2D outline [(x,y),...] along Z, centred on z."""
        with s.at(0, 0, z, rx=PI / 2):
            # local (x, y, z) after rx=90: local y -> +z, local z -> -y
            if holes:
                s._holed([(p[0], -p[1]) for p in poly], [[(p[0], -p[1]) for p in h] for h in holes], -d / 2, d / 2, m, smooth)
            else: s.prism([(p[0], -p[1]) for p in poly], -d / 2, d / 2, m, bev, smooth, True, True)

    def _holed(s, outer, holes, y0, y1, m, smooth):
        from mathutils.geometry import tessellate_polygon
        loops = [outer] + holes
        tris = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in l] for l in loops])
        flat = [p for l in loops for p in l]; n = len(flat)
        V = [(p[0], y0, p[1]) for p in flat] + [(p[0], y1, p[1]) for p in flat]; F = []
        for a, b, c in tris:
            A, Bv, C = flat[a], flat[b], flat[c]
            cr = (Bv[0] - A[0]) * (C[1] - A[1]) - (Bv[1] - A[1]) * (C[0] - A[0])
            up = (a, c, b) if cr > 0 else (a, b, c)
            F.append(tuple(i + n for i in up)); F.append(up[::-1])
        o = 0
        for li, l in enumerate(loops):
            k = len(l); area = sum(l[i][0] * l[(i + 1) % k][1] - l[(i + 1) % k][0] * l[i][1] for i in range(k))
            rev = (area > 0) != (li > 0)
            for i in range(k):
                a, b = o + i, o + (i + 1) % k
                if rev: a, b = b, a
                F.append((a, b, b + n, a + n))
            o += k
        s.emit(V, F, m, smooth)

    def sweep(s, prof, path, m=None, closed=False, smooth=0.0, caps=True):
        """Sweep a 2D profile [(out, up),...] along a horizontal path [(x,y,z),...]. `out` is to the right of travel."""
        P_ = [Vector(p) for p in path]; k = len(P_); V, F = [], []; np_ = len(prof)
        for i in range(k):
            a = P_[(i - 1) % k] if closed or i > 0 else P_[i]; b = P_[(i + 1) % k] if closed or i < k - 1 else P_[i]
            d0 = (P_[i] - a); d1 = (b - P_[i]); d0.y = d1.y = 0
            d0 = d0.normalized() if d0.length > 1e-9 else d1.normalized(); d1 = d1.normalized() if d1.length > 1e-9 else d0
            t = (d0 + d1).normalized(); r = Vector((-t.z, 0, t.x)); sc = 1 / max(0.4, t.dot(d0))
            for o, h in prof: V.append(P_[i] + r * o * sc + Vector((0, h, 0)))
        area = sum(prof[i][0] * prof[(i + 1) % np_][1] - prof[(i + 1) % np_][0] * prof[i][1] for i in range(np_))
        for i in range(k if closed else k - 1):
            i2 = (i + 1) % k
            for j in range(np_ if caps else np_ - 1):
                j2 = (j + 1) % np_; f = (i * np_ + j, i * np_ + j2, i2 * np_ + j2, i2 * np_ + j)
                F.append(f[::-1] if area > 0 else f)
        if caps and not closed:
            e0 = tuple(range(np_)); e1 = tuple(range((k - 1) * np_, k * np_))
            F.append(e0 if area > 0 else e0[::-1]); F.append(e1[::-1] if area > 0 else e1)
        s.emit(V, F, m, smooth)

    def loft(s, rings, m=None, closed=True, smooth=60, cap0=False, cap1=False, uv=False, flip=False):
        """Skin a list of equal-length rings of points."""
        n = len(rings[0]); V = [Vector(p) for r in rings for p in r]; F = []; U = {}
        acc = [0.0]
        for i in range(1, len(rings)): acc.append(acc[-1] + (V[i * n] - V[(i - 1) * n]).length)
        per = [0.0]
        for j in range(1, n + 1): per.append(per[-1] + (V[j % n] - V[j - 1]).length)
        t = 1 / (m or s.m).tile
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                j2 = (j + 1) % n; f = (i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j)
                q = [(per[j] * t, acc[i] * t), (per[j + 1] * t, acc[i] * t), (per[j + 1] * t, acc[i + 1] * t), (per[j] * t, acc[i + 1] * t)]
                if flip: f = f[::-1]; q = q[::-1]
                U[len(F)] = q; F.append(f)
        if uv: s.emit(V, F, m, smooth, uvs=[U[i] for i in range(len(F))])
        else: s.emit(V, F, m, smooth)
        for on, i, rev in ((cap0, 0, True), (cap1, len(rings) - 1, False)):
            if on:
                ring = V[i * n:(i + 1) * n]; c = sum(ring, Vector()) / n
                fs = [(n, j, (j + 1) % n) for j in range(n)]
                if rev != flip: fs = [f[::-1] for f in fs]
                s.emit(list(ring) + [c], fs, m)

    def grid(s, nu, nv, fn, m=None, smooth=80, uv=None, cols=None, keep=None):
        """Parametric surface fn(u,v)->(x,y,z). cols(u,v) tints vertices; keep(u,v) drops cells."""
        if s.lo: nu, nv = max(1, nu // 2), max(1, nv // 2)
        V = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        F = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu) if keep is None or keep((i + 0.5) / nu, (j + 0.5) / nv)]
        U = None
        if uv: U = [(uv[0] + (uv[2] - uv[0]) * i / nu, uv[1] + (uv[3] - uv[1]) * j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        C = [cols(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)] if cols else None
        s.emit(V, F, m, smooth, uvs=U, cols=C)

    def since(s):
        """A bookmark for warp()."""
        return (s.cur, {k: len(g.v) for k, (m, g) in s.parts[s.cur].items()})

    def warp(s, mark, fn):
        """Bend everything emitted since `mark`: fn(Vector) -> Vector in the current frame."""
        cur, at = mark; M = s.stack[-1]; I = M.inverted()
        for k, (m, g) in s.parts[cur].items():
            memo = {}
            for i in range(at.get(k, 0), len(g.v)):
                key = (g.v[i], g.n[i]); r = memo.get(key)
                if r is None:
                    p = I @ Vector(g.v[i]); n = (I.to_3x3() @ Vector(g.n[i])).normalized()
                    q = Vector(fn(p.copy())); e = 0.002
                    t = n.orthogonal().normalized(); bt = n.cross(t)
                    n2 = (Vector(fn(p + t * e)) - q).cross(Vector(fn(p + bt * e)) - q)
                    n2 = n2.normalized() if n2.length > 1e-12 else n
                    r = memo[key] = (tuple(M @ q), tuple((M.to_3x3() @ n2).normalized()))
                g.v[i], g.n[i] = r

    def tint(s, mark, fn):
        """Multiply the colours of everything emitted since `mark` by fn(Vector) in the current frame."""
        cur, at = mark; I = s.stack[-1].inverted(); memo = {}
        for k, (m, g) in s.parts[cur].items():
            for i in range(at.get(k, 0), len(g.v)):
                t = memo.get(g.v[i])
                if t is None:
                    t = fn(I @ Vector(g.v[i])); t = memo[g.v[i]] = t if isinstance(t, tuple) else (t, t, t)
                c = g.c[i]; g.c[i] = (c[0] * t[0], c[1] * t[1], c[2] * t[2])

    def extrude(s, poly, d, m=None, bev=0.004, z=0.0, holes=(), seg=2, res=4):
        """A solid outline with rounded edges and any number of holes, facing +Z and centred on z."""
        if s.lo:
            thin = lambda l: list(l[::2]) if len(l) > 16 else list(l)
            return s.slab(thin(poly), d, m, 0, 0, z, [thin(h) for h in holes] or None)
        cu = bpy.data.curves.new('x', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
        cu.extrude = max(0.0, d / 2 - bev); cu.bevel_depth = bev; cu.bevel_resolution = max(0, seg - 1); cu.offset = -bev if bev else 0
        for li, loop in enumerate([poly, *holes]):
            loop = list(loop); k = len(loop)
            area = sum(loop[i][0] * loop[(i + 1) % k][1] - loop[(i + 1) % k][0] * loop[i][1] for i in range(k))
            if (area < 0) != (li > 0): loop.reverse()
            sp = cu.splines.new('POLY'); sp.points.add(k - 1)
            for i, p in enumerate(loop): sp.points[i].co = (p[0], p[1], 0, 1)
            sp.use_cyclic_u = True
        o = bpy.data.objects.new('x', cu); bpy.context.scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, z))
        bm.verts.index_update(); bm.normal_update()
        V, N, F = [], [], []
        for f in bm.faces:
            flat = abs(f.normal.z) > 0.999; idx = []
            for v in f.verts:
                idx.append(len(V)); V.append(tuple(v.co)); N.append((0, 0, 1 if f.normal.z > 0 else -1) if flat else tuple(v.normal))
            F.append(tuple(idx))
        s.emit(V, F, m, normals=N)
        bm.free(); bpy.data.objects.remove(o); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)

    def ring(s, x, y, z, r, t, m=None, n=20, k=6, a0=0, a1=2 * PI):
        """Torus in the XY plane."""
        full = abs(a1 - a0 - 2 * PI) < 1e-6
        pts = arc((x, y, z), r, a0, a1, n)
        s.tube(pts[:-1] if full else pts, t, m, k, caps=not full, closed=full)

    def shell(s, nu, nv, fn, t, m=None, smooth=80, cols=None):
        """A parametric surface with thickness `t` behind it, closed around its rim."""
        if s.lo: nu, nv = max(2, nu // 2), max(2, nv // 2)
        P_ = [[Vector(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
        N_ = []
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                a = P_[j][min(nu, i + 1)] - P_[j][max(0, i - 1)]; b = P_[min(nv, j + 1)][i] - P_[max(0, j - 1)][i]
                row.append(a.cross(b).normalized())
            N_.append(row)
        w = nu + 1; V = [p for r in P_ for p in r] + [P_[j][i] - N_[j][i] * t for j in range(nv + 1) for i in range(nu + 1)]
        o = len(V) // 2; F = []
        for j in range(nv):
            for i in range(nu):
                a = j * w + i; f = (a, a + 1, a + w + 1, a + w); F.append(f); F.append(tuple(q + o for q in f[::-1]))
        rim = [i for i in range(nu)] + [j * w + nu for j in range(nv)] + [nv * w + i for i in range(nu, 0, -1)] + [j * w for j in range(nv, 0, -1)]
        for q, a in enumerate(rim):
            b = rim[(q + 1) % len(rim)]; F.append((b, a, a + o, b + o))
        C = None
        if cols: C = [cols(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]; C = C + C
        s.emit(V, F, m, smooth, cols=C)

    def rock(s, x, y, z, r, m=None, flat=0.6, n=1):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
        sx, sz = s.r.uniform(0.7, 1.3), s.r.uniform(0.7, 1.3); R = Euler((s.r.random(), s.r.random() * 6, s.r.random())).to_matrix()
        for v in bm.verts:
            c = R @ (v.co * s.r.uniform(0.7, 1.15)); v.co = Vector((x + c.x * r * sx, y + c.y * r * flat, z + c.z * r * sz))
        s.bm(bm, m)

    def text(s, txt, x, y, z, size, m=None, depth=0.01, align='CENTER', font=None, spacing=1.0):
        """Extruded text in the XY plane facing +Z."""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size; cu.extrude = depth / 2; cu.align_x = align; cu.align_y = 'CENTER'
        cu.resolution_u = 3; cu.space_character = spacing
        if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
        o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
        s.bm(bm, m); bpy.data.objects.remove(o); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)

    def shade(s, name, fn):
        """Multiply vertex colours of a part by fn(pos, normal) after the AO bake."""
        s.shades = getattr(s, 'shades', []) + [(name, fn)]

    def decal(s, cell, x, y, z, w, h=None, m=None):
        """Quad in the local XY plane facing +Z showing a cell of the 4x4 decal atlas."""
        h = h or w; u, v = (cell % 4) / 4, 1 - (cell // 4 + 1) / 4; e = 0.004
        s.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), m or T('decals', 1, ao=False, noocc=1), uv=(u + e, v + e, u + 0.25 - e, v + 0.25 - e))

    def mark(s, name, x, y, z, w, h=None, m=None):
        """A fitting or stain from the marks atlas, facing +Z."""
        s.decal(MARKS.index(name), x, y, z, w, h, m or MARK)

    def fmark(s, name, x, y, z, w, h=None, ry=0, m=None):
        with s.at(x, y, z, ry=ry, rx=-PI / 2): s.mark(name, 0, 0, 0, w, h, m)

    def wmark(s, name, x, y, z, ry, w, h=None, m=None):
        """On a wall at (x,y,z), facing the direction ry turns +Z to."""
        with s.at(x, y, z, ry=ry): s.mark(name, 0, 0, 0.004, w, h, m)

    def bolt(s, x, y, z, r=0.008, m=None, axis='+z'):
        """Hex bolt head standing out along `axis`."""
        if s.lo: return
        rot = {'+y': {}, '-y': dict(rx=PI), '+z': dict(rx=PI / 2), '-z': dict(rx=-PI / 2), '+x': dict(rz=-PI / 2), '-x': dict(rz=PI / 2)}[axis]
        with s.at(x, y, z, **rot): s.lathe([(r, 0), (r * 0.8, r * 0.7), (0, r * 0.7)], m, 6, smooth=0)

    def plate(s, x, y, z, w, h, m=None, t=0.006, gap=None, bolts=None):
        """Access panel on a wall in the local XY plane: a raised plate over a dark seam."""
        if gap is not None: s.quad((x - w / 2 - 0.006, y - h / 2 - 0.006, z + 0.001), (x + w / 2 + 0.006, y - h / 2 - 0.006, z + 0.001), (x + w / 2 + 0.006, y + h / 2 + 0.006, z + 0.001), (x - w / 2 - 0.006, y + h / 2 + 0.006, z + 0.001), gap)
        s.cbox(x, y, z + t / 2, w, h, t, min(0.004, t * 0.45), m, 'z')
        if bolts is not None:
            for i in (-1, 1):
                for j in (-1, 1): s.bolt(x + i * (w / 2 - 0.02), y + j * (h / 2 - 0.02), z + t, 0.007, bolts)

    def fdecal(s, cell, x, y, z, w, h=None, ry=0, m=None):
        with s.at(x, y, z, ry=ry, rx=-PI / 2): s.decal(cell, 0, 0, 0, w, h, m)

    def ibeam(s, a, c, w, h, m=None, t=None):
        """Horizontal I-section between two points at equal height."""
        t = t or h * 0.12; f = w * 0.08
        prof = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h / 2 + t), (f, -h / 2 + t), (f, h / 2 - t), (w / 2, h / 2 - t), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (-f, h / 2 - t), (-f, -h / 2 + t), (-w / 2, -h / 2 + t)]
        s.sweep(prof, [a, c], m)

    def beam(s, a, c, w, h, m=None):
        """Rectangular strut between any two points."""
        A, C = Vector(a), Vector(c); d = C - A; L = d.length
        q = Vector((0, 1, 0)).rotation_difference(d.normalized())
        s.stack.append(s.stack[-1] @ Matrix.Translation((A + C) / 2) @ q.to_matrix().to_4x4())
        s.box(0, 0, 0, w, L, h, m); s.stack.pop()

    # ---- output
    def finish(s, ao=None, occluders=(), out=None, bits=16):
        """ao: dict(dist=1.5, rays=24, k=0.8, floor=None)."""
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        if ao and ao.get('groups'): ao = dict(ao, groups=[g + [n + x for n in g for x in ('_fine', '_hero') if n + x in s.parts] for g in ao['groups']])
        if ao: s._bake(ao, occluders)
        for a2 in (ao or {}).get('also', []): s._bake(dict(ao, **a2), occluders)
        for name, fn in getattr(s, 'shades', []):
            for m, g in [*s.parts.get(name, {}).values(), *s.parts.get(name + '_fine', {}).values(), *s.parts.get(name + '_hero', {}).values()]:
                if not m.ao: continue
                memo = {}
                for i in range(len(g.v)):
                    v, n = g.v[i], g.n[i]; key = (round(v[0], 3), round(v[1], 3), round(v[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1))
                    k = memo.get(key)
                    if k is None:
                        k = fn(v, n)
                        if not isinstance(k, tuple): k = (k, k, k)
                        memo[key] = k
                    c = g.c[i]; g.c[i] = (c[0] * k[0], c[1] * k[1], c[2] * k[2])
        mats = {}; total = 0; objs = []
        for name in s.order:
            d = s.parts[name]
            if not d: continue
            meta = dict(s.meta[name]); org = np.array(meta.pop('origin'), dtype=np.float64); meta.pop('aod', None)
            Vs, Ns, Us, Cs, Mi = [], [], [], [], []
            keys = list(d.keys())
            for mi, key in enumerate(keys):
                m, g = d[key]
                if not g.v: continue
                v = np.array(g.v, dtype=np.float64) - org
                Vs.append(v); Ns.append(np.array(g.n)); Us.append(np.array(g.uv)); Cs.append(np.array(g.c)); Mi.append(np.full(len(v) // 3, mi))
                if key not in mats: mats[key] = _bmat(m)
            v = np.concatenate(Vs); n = np.concatenate(Ns); uv = np.concatenate(Us); c = np.concatenate(Cs); mi = np.concatenate(Mi)
            # drop degenerate
            t3 = v.reshape(-1, 3, 3); ar = np.linalg.norm(np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0]), axis=1)
            keep = ar > 1e-10; kk = np.repeat(keep, 3); v, n, uv, c, mi = v[kk], n[kk], uv[kk], c[kk], mi[keep]
            q = np.round(v * 20000).astype(np.int64); _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
            inv = inv.reshape(-1, 3); ok = (inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])
            kk = np.repeat(ok, 3); inv, n, uv, c, mi = inv[ok], n[kk], uv[kk], c[kk], mi[ok]
            vv = v[idx]; total += len(inv)
            me = bpy.data.meshes.new(name)
            me.vertices.add(len(vv)); me.vertices.foreach_set('co', np.stack([vv[:, 0], -vv[:, 2], vv[:, 1]], 1).ravel())
            me.loops.add(inv.size); me.loops.foreach_set('vertex_index', inv.ravel())
            me.polygons.add(len(inv)); me.polygons.foreach_set('loop_start', np.arange(len(inv)) * 3)
            me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', np.ones(len(inv), bool))
            for key in keys: me.materials.append(mats.get(key) or _bmat(d[key][0]))
            me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
            ca.data.foreach_set('color', np.concatenate([np.clip(c, 0, 1), np.ones((len(c), 1))], 1).ravel())
            me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
            me.update(calc_edges=True)
            me.normals_split_custom_set(np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1).tolist())
            o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = mxb.G(*org)
            for k, val in meta.items(): o[k] = val
            objs.append(o)
        raw = os.path.join(TMP, s.name + '.raw.glb')
        mxb.export(raw, export_meshopt_compression_enable=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
        dst = out or os.path.join(OUT, s.name + '.glb')
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, dst, str(bits)], check=True)
        print(f'== {s.name}: {total} tris, {len(objs)} parts, {len(mats)} materials, {os.path.getsize(dst) // 1024} KiB')

    def _bake(s, ao, occluders):
        dist0, rays, K = ao.get('dist', 1.5), ao.get('rays', 20), ao.get('k', 0.75)
        groups = ao.get('groups')  # list of part-name lists that occlude each other
        kid = lambda n: n.endswith('_hero') or (n.endswith('_fine') and ao.get('join'))
        if groups is None: groups = [[n for n in s.order if not s.meta[n].get('solo')]] + [[n] + [n + x for x in ('_fine', '_hero') if n + x in s.parts and kid(n + x)] for n in s.order if s.meta[n].get('solo') and not kid(n)]
        # cosine-weighted hemisphere
        r = random.Random(3); dirs = []
        for i in range(rays):
            u = (i + 0.5) / rays; a = i * 2.39996; rr = math.sqrt(u); dirs.append((rr * math.cos(a), rr * math.sin(a), math.sqrt(1 - u)))
        for grp in groups:
            geos = [(m, g) for n in grp for m, g in s.parts.get(n, {}).values() if g.v]
            if not geos: continue
            # Small props bake at their own scale.
            dist = s.meta.get(grp[0], {}).get('aod', dist0); q = 2 if dist > 0.3 else 3; lift = min(0.004, dist * 0.01); pull = min(0.02, dist * 0.05)
            allv = [v for m, g in geos if 'glass' not in m.key and not m.extras.get('noocc') for v in g.v]
            for (a, b, c, d) in occluders: allv += [a, b, c, a, c, d]
            if ao.get('floor') is not None and not (len(grp) == 1 and s.meta[grp[0]].get('solo')) or ao.get('solofloor'):
                f = ao['floor']; e = 500; allv += [(-e, f, -e), (e, f, -e), (e, f, e), (-e, f, -e), (e, f, e), (-e, f, e)]
            tree = BVHTree.FromPolygons(allv, [(i, i + 1, i + 2) for i in range(0, len(allv), 3)])
            cache = {}
            only = ao.get('only')
            if only is not None: geos = [(m, g) for n in grp if n in only or n.rsplit('_', 1)[0] in only and n.endswith(('_fine', '_hero')) for m, g in s.parts.get(n, {}).values() if g.v]
            for m, g in geos:
                if not m.ao or s.meta[grp[0]].get('noao'): continue
                out = []
                for i in range(len(g.v)):
                    v, n = g.v[i], g.n[i]
                    key = (round(v[0], q), round(v[1], q), round(v[2], q), round(n[0], 1), round(n[1], 1), round(n[2], 1))
                    o = cache.get(key)
                    if o is None:
                        N = Vector(n); t = N.orthogonal().normalized(); bt = N.cross(t)
                        # pull the origin slightly toward the face centre to escape creases
                        b0 = i - i % 3; cen = (Vector(g.v[b0]) + Vector(g.v[b0 + 1]) + Vector(g.v[b0 + 2])) / 3
                        P0 = Vector(v); toC = cen - P0; l = toC.length
                        P0 = P0 + (toC * (min(pull, l * 0.3) / l) if l > 1e-6 else toC) + N * lift
                        occ = 0.0
                        for dx, dy, dz in dirs:
                            h = tree.ray_cast(P0, t * dx + bt * dy + N * dz, dist)
                            if h[0] is not None: occ += 1 - (h[3] / dist) ** 1.5
                        o = cache[key] = 1 - K * occ / rays
                    c = g.c[i]; g.c[i] = (c[0] * o, c[1] * o, c[2] * o)


def _skip(n, skip):
    for ch, (ax, sg) in {'x': (0, -1), 'X': (0, 1), 'y': (1, -1), 'Y': (1, 1), 'z': (2, -1), 'Z': (2, 1)}.items():
        if ch in skip and n[ax] * sg > 0.99: return True
    return False


def _bmat(m):
    if m.key.startswith('pal_'):
        r, mt = KINDS[m.key[4:]]; b = mxb.mat(m.key, (1, 1, 1), r, mt)
    elif m.key.startswith('lib_'):
        b = mxb.mat(m.key, (1, 1, 1), m.extras.get('rough', 0.6), m.extras.get('metal', 0))
    else: b = mxb.mat(m.key, (1, 1, 1), 0.6, 0)
    for k, v in m.extras.items():
        if k != 'noocc': b[k] = v
    b['vc'] = 1
    return b


# ---- shape helpers
def rrect(w, h, r, n=4, cx=0, cy=0):
    r = min(r, w / 2, h / 2); pts = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n); pts.append((cx + sx * (w / 2 - r) + r * math.cos(t), cy + sy * (h / 2 - r) + r * math.sin(t)))
    return pts


def circle(r, n=12, cx=0, cy=0):
    return [(cx + r * math.cos(2 * PI * i / n), cy + r * math.sin(2 * PI * i / n)) for i in range(n)]


def arc(c, r, a0, a1, n=8, plane='xy'):
    out = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; u, v = r * math.cos(a), r * math.sin(a)
        out.append((c[0] + u, c[1] + v, c[2]) if plane == 'xy' else (c[0] + u, c[1], c[2] + v) if plane == 'xz' else (c[0], c[1] + u, c[2] + v))
    return out


def bend(pts, r=0.05, n=4):
    """Round the corners of a polyline."""
    P_ = [Vector(p) for p in pts]; out = [tuple(P_[0])]
    for i in range(1, len(P_) - 1):
        a, b, c = P_[i - 1], P_[i], P_[i + 1]; d0, d1 = (a - b), (c - b)
        k = min(r, d0.length / 2, d1.length / 2); p0 = b + d0.normalized() * k; p1 = b + d1.normalized() * k
        for j in range(n + 1):
            t = j / n; out.append(tuple(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t))
    out.append(tuple(P_[-1])); return out


def spline(pts, n=6):
    P_ = [Vector(p) for p in pts]; out = []
    for i in range(len(P_) - 1):
        a, b, c, d = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
        for j in range(n):
            t = j / n; out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(P_[-1])); return out


def smooth2(pts, n=6, closed=True):
    """Catmull-Rom through 2D points."""
    P_ = [Vector((p[0], p[1])) for p in pts]; k = len(P_); out = []
    g = (lambda i: P_[i % k]) if closed else (lambda i: P_[max(0, min(k - 1, i))])
    for i in range(k if closed else k - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(n):
            t = j / n; out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    if not closed: out.append(tuple(P_[-1]))
    return out


def ellipse(rx, ry, n=16, cx=0, cy=0):
    return [(cx + rx * math.cos(2 * PI * i / n), cy + ry * math.sin(2 * PI * i / n)) for i in range(n)]


def fbm3(x, y, z, oct=3):
    """Signed fractal noise, roughly -1..1."""
    from mathutils import noise
    return noise.fractal(Vector((x, y, z)), 1.0, 2.0, oct)
