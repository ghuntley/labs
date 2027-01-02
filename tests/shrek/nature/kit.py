"""Mesh building kit for vegetation and props, run inside Blender.
Coordinates are game space: Y up, metres. Each model holds parts keyed by material."""
import math, json, zlib, struct, os, random
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/shrek'))
_src = open(os.path.join(GAME, 'nature/atlas.js')).read()
CELLS = json.loads(_src[_src.index('['):_src.rindex(']') + 1])


def V(*a): return np.array(a[0] if len(a) == 1 else a, float)
UP = V(0, 1, 0)


def nz(v):
    v = np.asarray(v, float); l = np.linalg.norm(v); return v / l if l > 1e-9 else V(0, 1, 0)


def perp(d):
    a = V(1, 0, 0) if abs(d[0]) < .9 else V(0, 0, 1)
    return nz(np.cross(d, a))


def rot(v, axis, ang):
    axis = nz(axis); c, s = math.cos(ang), math.sin(ang)
    return v * c + np.cross(axis, v) * s + axis * np.dot(axis, v) * (1 - c)


def hexc(h, k=1.):
    if not isinstance(h, str): return np.asarray(h, float) * k
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) * k


def cell(name, sub=None):
    """UV rect (u0, v0, u1, v1) with v down; sub = (x0, y0, x1, y1) inside the cell."""
    i = CELLS.index(name); x, y = i % 8, i // 8
    a, b, c, d = sub or (0, 0, 1, 1); e = .004
    a, b, c, d = max(a, e), max(b, e), min(c, 1 - e), min(d, 1 - e)
    R = (len(CELLS) + 7) // 8
    return ((x + a) / 8, (y + b) / R, (x + c) / 8, (y + d) / R)


SOLID = cell('solid', (.1, .1, .4, .9))
GRAD = cell('solid', (.6, .02, .9, .98))


def spline(pts, n):
    P = [np.asarray(p, float) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(n + 1):
        x = i / n * (len(P) - 3); k = min(int(x), len(P) - 4); t = x - k
        a, b, c, d = P[k:k + 4]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def noise3(p, s=0.):
    x, y, z = p[..., 0] + s, p[..., 1] + s * 1.7, p[..., 2] - s
    return (np.sin(x * 1.7 + np.sin(z * 1.3)) * np.sin(y * 1.9 + np.sin(x * 1.1)) + np.sin(z * 2.3 + np.sin(y * 1.7 + x))) * .5


class Part:
    def __init__(s): s.p, s.n, s.uv, s.c, s.w, s.i = [], [], [], [], [], []

    def v(s, p, n, uv, c=(1, 1, 1), w=(0, 0, 0, 0)):
        s.p.append(tuple(p)); s.n.append(tuple(n)); s.uv.append(tuple(uv)); s.c.append(tuple(c)); s.w.append(tuple(w)); return len(s.p) - 1

    def quad(s, a, b, c, d): s.i += [a, b, c, a, c, d]


class Model:
    """w = (sway 0..1 along the plant, flutter 0..1, phase 0..1, occlusion 0..1 where 1 is open)."""
    def __init__(s, name): s.name, s.parts, s.meta = name, {}, {}

    def part(s, m): return s.parts.setdefault(m, Part())

    def tris(s): return sum(len(p.i) // 3 for p in s.parts.values())

    # ------------------------------------------------------------ tubes
    def tube(s, m, pts, radii, sides=8, col=(1, 1, 1), sway=None, flute=0., nflute=5, twist=0., rough=0., seed=0., cap=False, occ=None, flat=1., uvs=1., rect=None, phase=0., flutter=0.):
        P = s.part(m); pts = [np.asarray(p, float) for p in pts]; n = len(pts)
        T = [nz(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]) for i in range(n)]
        N = perp(T[0]); L = 0.; base = len(P.p)
        circ = 2 * math.pi * max(radii[0], .05)
        for i in range(n):
            if i: L += np.linalg.norm(pts[i] - pts[i - 1]); N = nz(N - T[i] * np.dot(N, T[i]))
            B = np.cross(T[i], N); u = i / (n - 1)
            sw = sway(pts[i], u) if callable(sway) else (sway[i] if sway is not None else 0)
            oc = occ(pts[i], u) if callable(occ) else (occ if occ is not None else 1)
            cc = col(u) if callable(col) else col
            for j in range(sides + 1):
                a = j / sides * 2 * math.pi; d = N * math.cos(a) + B * math.sin(a) * flat
                r = radii[i]
                if flute: r *= 1 + (flute(u) if callable(flute) else flute) * math.sin(a * nflute + twist * L + seed)
                q = pts[i] + d * r
                if rough: q = q + d * r * rough * float(noise3(q * 1.3 / max(radii[0], .2), seed))
                uv = (j / sides * circ * uvs, -L * uvs) if rect is None else (rect[0] + (rect[2] - rect[0]) * j / sides, rect[3] + (rect[1] - rect[3]) * u)
                P.v(q, nz(d), uv, cc, (sw, flutter, phase, oc))
        for i in range(n - 1):
            for j in range(sides):
                a = base + i * (sides + 1) + j; b = a + sides + 1
                P.i += [a, a + 1, b + 1, a, b + 1, b]
        if cap:
            c0 = P.v(pts[-1], T[-1], (0, 0) if rect is None else ((rect[0] + rect[2]) / 2, rect[1]), cc, (sw, flutter, phase, oc))
            ring = [P.v(P.p[base + (n - 1) * (sides + 1) + j], T[-1], (math.cos(j / sides * 6.283) * radii[-1], math.sin(j / sides * 6.283) * radii[-1]) if rect is None else (rect[0], rect[1]), cc, (sw, flutter, phase, oc)) for j in range(sides)]
            for j in range(sides): P.i += [c0, ring[j], ring[(j + 1) % sides]]
        return P

    # ------------------------------------------------------------ cards
    def card(s, c, right, up, rect, col=(1, 1, 1), centre=None, soft=.8, sway=0., flutter=1., phase=0., occ=1., nrm=None, m='leaf', bend=0., seg=1, sway0=None, occ0=None):
        """Quad centred at c spanning ±right, ±up. bend curls it along its normal."""
        P = s.part(m); c, right, up = V(c), V(right), V(up); fn = nz(np.cross(right, up)); base = len(P.p)
        u0, v0, u1, v1 = rect
        for i in range(seg + 1):
            t = i / seg
            for j in (0, 1):
                q = c + right * (j * 2 - 1) + up * (t * 2 - 1) + fn * bend * math.sin(t * math.pi) * np.linalg.norm(up)
                if nrm is not None: n = nz(nrm)
                elif centre is not None:
                    o = nz(q - V(centre)); f2 = fn if np.dot(fn, o) > 0 else -fn; n = nz(o * soft + f2 * (1 - soft))
                else: n = fn
                sw = sway if sway0 is None else sway0 + (sway - sway0) * t
                oc = occ if occ0 is None else occ0 + (occ - occ0) * t
                fl = flutter * (t if sway0 is not None else 1)
                P.v(q, n, (u0 if j == 0 else u1, v1 + (v0 - v1) * t), col, (sw, fl, phase, oc))
        for i in range(seg):
            a = base + i * 2; P.quad(a, a + 1, a + 3, a + 2)

    def strip(s, pts, widths, side, rect, col=(1, 1, 1), sway=(0, 1), occ=(.5, 1), flutter=.5, phase=0., fold=0., nrm=None, m='leaf', up_bias=.5):
        """Ribbon along pts; the texture runs bottom (first point) to top."""
        P = s.part(m); pts = [V(p) for p in pts]; n = len(pts); base = len(P.p); u0, v0, u1, v1 = rect
        cols = (-1, 0, 1) if fold else (-1, 1)
        for i in range(n):
            t = i / (n - 1); T = nz(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
            sd = side(t) if callable(side) else V(side); sd = nz(sd - T * np.dot(sd, T)); fn = nz(np.cross(sd, T))
            if fn[1] < 0 and nrm is None: fn = -fn
            w = widths[i] if hasattr(widths, '__len__') else widths
            cc = col(t) if callable(col) else col
            for k in cols:
                q = pts[i] + sd * w * k + (fn * abs(k) * w * fold if fold else 0)
                nn = nz(nrm) if nrm is not None else nz(fn * (1 - up_bias) + UP * up_bias + sd * k * fold)
                P.v(q, nn, (u0 + (u1 - u0) * (k + 1) / 2, v1 + (v0 - v1) * t), cc, (sway[0] + (sway[1] - sway[0]) * t, flutter * t, phase, occ[0] + (occ[1] - occ[0]) * t))
        K = len(cols)
        for i in range(n - 1):
            for k in range(K - 1):
                a = base + i * K + k; P.quad(a, a + 1, a + K + 1, a + K)

    def blob(s, m, c, r, col=(1, 1, 1), nu=8, nv=6, rect=SOLID, w=(0, 0, 0, 1), deform=None, v0=0., v1=1., colf=None):
        """Ellipsoid, optionally deformed by f(dir)->scale."""
        P = s.part(m); c = V(c); r = V(r, r, r) if np.isscalar(r) else V(r); base = len(P.p)
        for i in range(nv + 1):
            t = v0 + (v1 - v0) * i / nv; th = t * math.pi
            for j in range(nu + 1):
                a = j / nu * 2 * math.pi; d = V(math.sin(th) * math.cos(a), math.cos(th), math.sin(th) * math.sin(a))
                k = deform(d) if deform else 1
                q = c + d * r * k
                uv = (rect[0] + (rect[2] - rect[0]) * j / nu, rect[1] + (rect[3] - rect[1]) * t) if rect else (a * r[0], th * r[1])
                P.v(q, nz(d / r), uv, colf(d, t) if colf else col, w(q) if callable(w) else w)
        for i in range(nv):
            for j in range(nu):
                a = base + i * (nu + 1) + j; b = a + nu + 1; P.i += [a, a + 1, b + 1, a, b + 1, b]

    def lathe(s, m, prof, c=(0, 0, 0), sides=12, col=(1, 1, 1), rect=None, w=(0, 0, 0, 1), colf=None):
        """prof: [(r, y), ...] bottom to top."""
        P = s.part(m); c = V(c); base = len(P.p); n = len(prof); L = 0
        for i, (r, y) in enumerate(prof):
            a0, a1 = prof[max(i - 1, 0)], prof[min(i + 1, n - 1)]
            dr, dy = a1[0] - a0[0], a1[1] - a0[1]
            if i: L += math.hypot(r - prof[i - 1][0], y - prof[i - 1][1])
            for j in range(sides + 1):
                a = j / sides * 2 * math.pi; ca, sa = math.cos(a), math.sin(a)
                uv = (rect[0] + (rect[2] - rect[0]) * j / sides, rect[3] + (rect[1] - rect[3]) * i / (n - 1)) if rect else (a * max(p[0] for p in prof), -L)
                P.v(c + V(ca * r, y, sa * r), nz(V(ca * dy, -dr, sa * dy)), uv, colf(i / (n - 1), a) if colf else col, w)
        for i in range(n - 1):
            for j in range(sides):
                a = base + i * (sides + 1) + j; b = a + sides + 1; P.i += [a, b, b + 1, a, b + 1, a + 1]


def save(models, path):
    """Quantised pack: 'NAT1' + u32 header length + json + zlib body."""
    body = bytearray(); meta = {}

    def put(a):
        while len(body) % 4: body.append(0)
        o = len(body); b = np.ascontiguousarray(a).tobytes(); body.extend(b); return o
    for m in models:
        parts = []
        for k, P in m.parts.items():
            if not P.i: continue
            p = np.array(P.p, np.float32); lo, hi = p.min(0), p.max(0); ext = np.maximum(hi - lo, 1e-4)
            uv = np.array(P.uv, np.float32); ulo, uhi = uv.min(0), uv.max(0); uext = np.maximum(uhi - ulo, 1e-4)
            n = np.array(P.n, np.float32); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            idx = np.array(P.i, np.uint32); big = len(p) > 65535
            parts.append(dict(m=k, nv=len(p), ni=len(idx), lo=lo.round(4).tolist(), ext=ext.round(4).tolist(), ulo=ulo.round(4).tolist(), uext=uext.round(4).tolist(),
                              p=put(np.round((p - lo) / ext * 65535).astype('<u2')), n=put(np.round(n * 127).astype('i1')),
                              uv=put(np.round((uv - ulo) / uext * 65535).astype('<u2')), c=put(np.round(np.clip(np.array(P.c), 0, 1) * 255).astype('u1')),
                              w=put(np.round(np.clip(np.array(P.w), 0, 1) * 255).astype('u1')), i=put(idx.astype('<u4' if big else '<u2'))))
        allp = np.concatenate([np.array(P.p) for P in m.parts.values() if P.p])
        meta[m.name] = dict(parts=parts, lo=allp.min(0).round(3).tolist(), hi=allp.max(0).round(3).tolist(), **m.meta)
    h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    full = os.path.join(GAME, path); os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'wb').write(b'NAT1' + struct.pack('<I', len(h)) + h + zlib.compress(bytes(body), 9))
    print(f'{path}: {len(models)} models, {sum(m.tris() for m in models)} tris, {os.path.getsize(full) // 1024} KiB')


# ------------------------------------------------------------ Blender bridge
def to_blender(m):
    """Creates a real Blender object per part (Z up), carrying colours and wind weights."""
    import bpy
    objs = []
    for k, P in m.parts.items():
        if not P.i: continue
        me = bpy.data.meshes.new(f'{m.name}.{k}')
        me.from_pydata([(x, -z, y) for x, y, z in P.p], [], [P.i[i:i + 3] for i in range(0, len(P.i), 3)])
        uvl = me.uv_layers.new(name='UVMap')
        li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
        uv = np.array(P.uv, np.float32)[li]; uv[:, 1] = 1 - uv[:, 1]; uvl.data.foreach_set('uv', uv.ravel())
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.hstack([np.array(P.c, np.float32), np.ones((len(P.p), 1), np.float32)]).ravel())
        wa = me.attributes.new('wind', 'FLOAT_COLOR', 'POINT'); wa.data.foreach_set('color', np.array(P.w, np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in P.n])
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); objs.append(o)
    return objs


def from_blender(o, m, mat, col=(1, 1, 1), occ=None, uvscale=1.):
    """Appends an evaluated Blender mesh to model m with box-projected metre UVs."""
    import bpy, bmesh
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = ev.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.transform(o.matrix_world); bm.normal_update()
    P = m.part(mat); cache = {}
    g = lambda v: (v.x, v.z, -v.y)
    for f in bm.faces:
        fn = np.abs(g(f.normal)); ax = int(fn.argmax())
        for v in f.verts:
            key = (v.index, ax, f.smooth or f.index)
            if key not in cache:
                p = g(v.co); n = g(v.normal if f.smooth else f.normal)
                uv = [(p[2], -p[1]), (p[0], p[2]), (p[0], -p[1])][ax]
                c = col(p, n) if callable(col) else col
                cache[key] = P.v(p, n, (uv[0] * uvscale, uv[1] * uvscale), c, (0, 0, 0, occ(p, n) if occ else 1))
            P.i.append(cache[key])
    bm.free(); ev.to_mesh_clear()
