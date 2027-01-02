"""Storybook modelling kit for the Shrek sets. Runs inside Blender.

    import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'swamp'))
    from kit import *

Everything is authored in GAME coordinates: metres, Y up, +Z forward, yaw in radians turning +Z toward +X.
A Scene holds named parts. The default part 'static' is merged per material. Other parts become separate
glTF nodes (prop_<id>, spin_<id>, only_<variant>, ...) with their origin at `pivot`.

Materials: M('wood_plank', tint='#c8a080', **extras) -> glTF material lib_wood_plank[__tag].
UVs are in metres. Per-piece variation and baked ambient occlusion go into vertex colours.
"""
import bpy, bmesh, math, random, os, sys, json, zlib
from mathutils import Vector as V, Matrix, Euler, noise, Quaternion
from mathutils.bvhtree import BVHTree
from contextlib import contextmanager

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'games', 'shrek'))
TAU = math.tau
PI = math.pi
R = random.Random(7)


def seed(s):
    R.seed(s)
    return R


def rnd(a=0.0, b=1.0): return R.uniform(a, b)
def pick(l): return R.choice(l)
def jit(a): return R.uniform(-a, a)
def lerp(a, b, t): return a + (b - a) * t
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)


def rgb(c):
    if c is None: return (1.0, 1.0, 1.0)
    if isinstance(c, (int, float)): return (c, c, c)
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c[:3])


def lin(c): return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb(c))
def hexc(c): return '#' + ''.join(f'{int(clamp(v) * 255 + .5):02x}' for v in rgb(c))


def nz(x, y, z=0.0, f=1.0): return noise.noise(V((x * f, y * f, z * f)))
def fbm(x, y, z=0.0, f=1.0, o=4): return noise.fractal(V((x * f + 3.1, y * f + 1.7, z * f + 5.3)), 1.0, 2.0, o)


# ------------------------------------------------------------------ materials
PREVIEW = {'wood': '#8a6440', 'bark': '#5e4a38', 'stone': '#8d877c', 'plaster': '#d8ccb0', 'roof_tile': '#9a4a32', 'roof_slate': '#4a5260',
           'thatch': '#b89a58', 'grass': '#5d8a32', 'moss': '#56702a', 'foliage': '#4f7d2c', 'iron': '#55585c', 'gold': '#d4a640', 'brass': '#c09a48',
           'rock': '#7d776e', 'cliff': '#7d776e', 'basalt': '#2e2a28', 'cloth': '#b0a898', 'velvet': '#8a2030', 'brick': '#9a5a42', 'mud': '#5a4030', 'dirt': '#6b4f35'}


class M:
    """Material. lib id or custom kind ('paint', 'glow', 'gloss', 'glass', 'tex:<name>').
    tint multiplies through vertex colours, so many tints share one draw call."""
    __slots__ = ('id', 'tint', 'ex', 'key', 'var', 'uvs', 'swap')

    def __init__(self, id, tint=None, var=None, uv=1.0, swap=False, **ex):
        if tint is None: tint = {'cloth': '#b8a888', 'linen': '#d8ccb0', 'velvet': '#7a1424', 'silk': '#c8a050'}.get(id)
        self.id = id; self.tint = lin(tint); self.ex = ex; self.uvs = uv; self.swap = swap
        self.var = (0.0 if id in ('glow', 'glass') or id.startswith('tex:') else 0.08) if var is None else var
        self.key = id + ('|' + json.dumps(ex, sort_keys=True) if ex else '')

    def t(self, tint=None, **k):
        m = M(self.id, None, k.pop('var', self.var), k.pop('uv', self.uvs), k.pop('swap', self.swap), **{**self.ex, **k})
        m.tint = lin(tint) if tint is not None else self.tint
        return m

    def k(self, f):
        """Darken or lighten."""
        m = self.t(); m.tint = tuple(min(1.0, c * f) for c in self.tint); return m


def mat(m): return m if isinstance(m, M) else M(m)
def paint(c, **k): return M('paint', c, **k)
def glow(c, s=3.0): return M('glow', c, glow=s)
def gloss(c, **k): return M('gloss', c, **k)
def metal(c, **k): return M('metal', c, **k)
def glass(c='#a8c8d8', **k): return M('glass', c, **k)
def tex(name, c=None, **k): return M('tex:' + name, c, **k)


CUSTOM = {'paint': (0.75, 0.0), 'gloss': (0.3, 0.0), 'metal': (0.35, 1.0), 'glow': (0.6, 0.0), 'glass': (0.08, 0.0), 'leaf': (0.7, 0.0), 'flora': (0.8, 0.0)}


# ------------------------------------------------------------------ geometry accumulation
class Part:
    def __init__(self, name, pivot=(0, 0, 0), extras=None, parent=None):
        self.name, self.pivot, self.extras, self.parent = name, V(pivot), dict(extras or {}), parent
        self.v = []; self.f = []; self.fm = []; self.fs = []; self.uv = []; self.col = []; self.nrm = {}; self.wind = {}
        self.mats = []; self.mi = {}

    def slot(self, m):
        i = self.mi.get(m.key)
        if i is None: i = self.mi[m.key] = len(self.mats); self.mats.append(m)
        return i


def T(x=0, y=0, z=0, yaw=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*(s if hasattr(s, '__len__') else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((rx, yaw, rz), 'ZXY').to_matrix().to_4x4() @ sc


class Scene:
    def __init__(self, name, ao=1.0, reach=None, ground=0.0, bevel=0.02):
        self.name, self.ao, self.reach, self.ground, self.bev = name, ao, reach, ground, bevel
        self.parts = {'static': Part('static')}; self.p = self.parts['static']
        self.stack = [Matrix.Identity(4)]; self.empties = []; self.warp = None; self.shade = None
        self.meta = {'colliders': [], 'lights': [], 'fx': [], 'marks': {}, 'props': {}, 'signs': []}
        self.tag = {}

    # ---- frames
    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, rx=0, rz=0, s=1, m=None):
        self.stack.append(self.stack[-1] @ (m if m is not None else T(x, y, z, yaw, rx, rz, s)))
        try: yield self
        finally: self.stack.pop()

    def w(self, p): return self.stack[-1] @ V(p)

    @contextmanager
    def part(self, name, pivot=(0, 0, 0), **extras):
        prev = self.p
        if name not in self.parts: self.parts[name] = Part(name, self.w(pivot), extras)
        else: self.parts[name].extras.update(extras)
        self.p = self.parts[name]
        try: yield self.p
        finally: self.p = prev

    @contextmanager
    def bend(self, fn):
        """Deform everything added inside: fn(world Vector) -> Vector."""
        prev = self.warp
        self.warp = (lambda p: prev(fn(p))) if prev else fn
        try: yield self
        finally: self.warp = prev

    def crooked(self, amt=0.08, f=0.35, lean=(0, 0), y0=0.0, s=0):
        """Storybook wobble: gentle noise plus a lean growing with height."""
        o = V((s * 3.7, s * 1.3, s * 2.9))
        def fn(p):
            h = max(0.0, p.y - y0)
            n = noise.noise_vector(p * f + o) * amt
            return V((p.x + n.x + lean[0] * h, p.y + n.y * 0.6, p.z + n.z + lean[1] * h))
        return self.bend(fn)

    # ---- metadata exported beside the model
    def solid(self, x, y, z, sx, sy, sz, yaw=0, surface='wood', **k):
        """Box collider, base centre at x,y,z in the current frame."""
        k = {**self._only(), **k}
        c = self.w((x, y + sy / 2, z)); d = self.stack[-1].to_3x3() @ V((math.sin(yaw), 0, math.cos(yaw)))
        sc = self.stack[-1].to_scale()
        self.meta['colliders'].append({'box': [round(v, 3) for v in (c.x, c.y, c.z, sx * sc.x, sy * sc.y, sz * sc.z)], 'yaw': round(math.atan2(d.x, d.z), 4), 'surface': surface, **k})

    def post(self, x, y, z, r, h, surface='wood', **k):
        k = {**self._only(), **k}
        c = self.w((x, y, z)); sc = self.stack[-1].to_scale()
        self.meta['colliders'].append({'cyl': [round(v, 3) for v in (c.x, c.y, c.z, r * sc.x, h * sc.y)], 'surface': surface, **k})

    @contextmanager
    def prop(self, id, x=0, y=0, z=0, yaw=0, size=(1, 1, 1), pivot=None, hinge=0, **k):
        """A movable piece. Contents are authored in a frame at x,y,z facing yaw; pivot is in that frame."""
        c = self.w((x, y, z)); d = self.stack[-1].to_3x3() @ V((math.sin(yaw), 0, math.cos(yaw)))
        data = dict(k.pop('data', {}))
        if pivot: data['pivot'] = list(pivot)
        if hinge: data['hinge'] = hinge
        for key in ('lift', 'tilt', 'roll', 'slide'):
            if key in k: data[key] = k.pop(key)
        self.meta['props'][id] = {'pos': [round(v, 3) for v in c], 'yaw': round(math.atan2(d.x, d.z), 4), 'size': list(size), **({'data': data} if data else {}), **self._only(), **k}
        with self.at(x, y, z, yaw):
            with self.part('prop_' + id, (0, 0, 0)) as p: yield p

    def sign(self, text, x, y, z, w=1.2, h=0.6, yaw=0, style='wood', **k):
        c = self.w((x, y, z)); d = self.stack[-1].to_3x3() @ V((math.sin(yaw), 0, math.cos(yaw)))
        self.meta['signs'].append({'text': text, 'pos': [round(v, 3) for v in c], 'yaw': round(math.atan2(d.x, d.z), 4), 'w': w, 'h': h, 'style': style, **self._only(), **k})

    def ramp(self, x0, y0, z0, x1, y1, z1, w=3, surface='stone', **k):
        a, b = self.w((x0, y0, z0)), self.w((x1, y1, z1))
        if b.y < a.y: a, b = b, a
        L = math.hypot(b.x - a.x, b.z - a.z)
        self.meta['colliders'].append({'ramp': [round(v, 3) for v in ((a.x + b.x) / 2, a.y, (a.z + b.z) / 2, w, b.y - a.y, L)], 'yaw': round(math.atan2(b.x - a.x, b.z - a.z), 4), 'surface': surface, **self._only(), **k})

    @contextmanager
    def only(self, *v, no=False):
        prev = self.tag; self.tag = {'not' if no else 'only': list(v)}
        try: yield self
        finally: self.tag = prev

    def _only(self):
        n = self.p.name
        if self.tag: return dict(self.tag)
        if n.startswith('only_'): return {'only': n[5:].split('__')[0].split('-')}
        if n.startswith('not_'): return {'not': n[4:].split('__')[0].split('-')}
        return {}

    def light(self, x, y, z, color='#ffb060', i=12, r=12, flicker=0, **k):
        k = {**self._only(), **k}
        c = self.w((x, y, z)); self.meta['lights'].append({'pos': [round(v, 2) for v in c], 'color': color, 'intensity': i, 'range': r, **({'flicker': flicker} if flicker else {}), **k})

    def fx(self, name, x, y, z, scale=1, **k):
        k = {**self._only(), **k}
        c = self.w((x, y, z)); self.meta['fx'].append({'fx': name, 'pos': [round(v, 2) for v in c], 'scale': scale, **k})

    def mark(self, name, x, y, z, yaw=0):
        c = self.w((x, y, z)); d = self.stack[-1].to_3x3() @ V((math.sin(yaw), 0, math.cos(yaw)))
        self.meta['marks'][name] = [round(c.x, 3), round(c.y, 3), round(c.z, 3), round(math.atan2(d.x, d.z), 4)]

    # ---- core
    def mesh(self, m, verts, faces, uvs=None, sm=False, cols=None, nrms=None, grain=None):
        """Add raw geometry. uvs: per face list of (u,v) or None for box projection in local space.
        cols: per vertex multiplier. grain: local axis index the texture V follows."""
        m = mat(m); P = self.p; base = len(P.v); X = self.stack[-1]; slot = P.slot(m)
        flip = X.determinant() < 0
        L = [V(v) for v in verts]
        W = [X @ v for v in L]
        if self.warp: W = [V(self.warp(v)) for v in W]
        P.v.extend(W)
        k = 1 + jit(m.var) if m.var else 1.0
        warm = jit(m.var * 0.4) if m.var else 0
        tint = (min(1, m.tint[0] * k * (1 + warm)), min(1, m.tint[1] * k), min(1, m.tint[2] * k * (1 - warm)))
        ou, ov = (R.random() * 7, R.random() * 7) if not m.id.startswith('tex:') else (0, 0)
        if nrms is not None:
            N3 = X.to_3x3().inverted_safe().transposed()
            for i, n in enumerate(nrms): P.nrm[base + i] = (N3 @ V(n)).normalized()
        sc = X.to_scale(); us = m.uvs
        for fi, f in enumerate(faces):
            if uvs is not None: fuv = uvs[fi]
            else:
                a, b, c = L[f[0]], L[f[1]], L[f[2]]
                n = (b - a).cross(c - a)
                if n.length_squared < 1e-14 and len(f) > 3: n = (c - a).cross(L[f[3]] - a)
                ax = max(range(3), key=lambda i: abs(n[i]))
                ua, va = ((2, 1), (0, 2), (0, 1))[ax]
                if grain is not None and grain != ax and grain == ua: ua, va = va, ua
                sg = -1 if (ax == 0 and n.x > 0) or (ax == 2 and n.z < 0) else 1
                fuv = [(L[i][ua] * sc[ua] * sg * us + ou, L[i][va] * sc[va] * us + ov) for i in f]
            if m.swap: fuv = [(q[1], q[0]) for q in fuv]
            fc = []
            for i in f:
                c = tint
                if cols is not None:
                    q = cols[i]; c = (c[0] * q, c[1] * q, c[2] * q) if isinstance(q, (int, float)) else (c[0] * q[0], c[1] * q[1], c[2] * q[2])
                fc.append(c)
            idx = [base + i for i in f]
            if flip: idx.reverse(); fuv = list(reversed(fuv)); fc.reverse()
            P.f.append(idx); P.fm.append(slot); P.fs.append(sm); P.uv.append(fuv); P.col.append(fc)
        return self

    def bm(self, m, bm, sm=False, bevel=0, seg=1, sharp=50, grain=None, uvfn=None):
        if bevel > 0 and not getattr(self, 'flat', False):
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6]
            if es: bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update(); bm.normal_update()
        verts = [v.co.copy() for v in bm.verts]
        if sm:
            # split along sharp edges
            out, faces, table = [], [], {}
            lim = math.cos(math.radians(sharp))
            for f in bm.faces:
                idx = []
                for l in f.loops:
                    key = None
                    for (kk, n) in table.get(l.vert.index, []):
                        if n.dot(f.normal) > lim: key = kk; break
                    if key is None:
                        key = len(out); out.append(l.vert.co.copy()); table.setdefault(l.vert.index, []).append((key, f.normal.copy()))
                    idx.append(key)
                faces.append(idx)
            verts = out
        else: faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        uvs = [[uvfn(verts[i]) for i in f] for f in faces] if uvfn else None
        return self.mesh(m, verts, faces, uvs, sm, grain=grain)

    # ---- primitives
    def box(self, m, x, y, z, w, h, d, b=None, yaw=0, rx=0, rz=0, top=1.0, seg=1, taper=None, skew=(0, 0), sub=0):
        """Box standing on (x,y,z). b = bevel (default from scene)."""
        tx, tz = taper if taper else ((top, top) if not hasattr(top, '__len__') else top)
        if b is None: b = self.bev if min(w, h, d) > 0.06 else 0
        if getattr(self, 'flat', False): b = 0
        b = min(b, min(w, h, d) * 0.3)
        dims = (w, h, d); grain = max(range(3), key=lambda i: dims[i])
        c = []
        for sy in (0, 1):
            for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                c.append((sx * w / 2 * (tx if sy else 1) + (skew[0] if sy else 0), sy * h, sz * d / 2 * (tz if sy else 1) + (skew[1] if sy else 0)))
        F = [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (2, 1, 5, 6), (1, 0, 4, 5), (0, 3, 7, 4)]
        with self.at(x, y, z, yaw, rx, rz):
            if b <= 0.0005 and not sub: return self.mesh(m, c, F, grain=grain)
            bm = bmesh.new(); vs = [bm.verts.new(p) for p in c]
            for f in F: bm.faces.new([vs[i] for i in f])
            if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True)
            return self.bm(m, bm, bevel=b, seg=seg, grain=grain)

    def cbox(self, m, x, y, z, w, h, d, yaw=0, rx=0, rz=0, **k):
        """Box centred on (x,y,z)."""
        with self.at(x, y, z, yaw, rx, rz): return self.box(m, 0, -h / 2, 0, w, h, d, **k)

    def beam(self, m, a, b, w, d=None, bev=None, up=None, **k):
        """Squared timber from a to b."""
        a, b = V(a), V(b); dv = b - a
        with self.at(m=self._along(a, dv, up)): return self.box(m, 0, 0, 0, w, dv.length, d or w, b=bev, **k)

    def _along(self, a, dv, up=None):
        y = dv.normalized(); ref = V(up) if up else (V((0, 1, 0)) if abs(y.y) < 0.95 else V((0, 0, 1)))
        x = y.cross(ref).normalized(); z = x.cross(y)
        Mx = Matrix((x, y, z)).transposed().to_4x4(); Mx.translation = a; return Mx

    def lathe(self, m, prof, x=0, y=0, z=0, n=16, yaw=0, rx=0, rz=0, s=1, sm=True, arc=TAU, a0=0.0, wob=0, sharp=50, cols=None, rfn=None, cap=False):
        """Revolve [(r, y), ...] bottom to top around Y."""
        m = mat(m); full = arc >= TAU - 1e-6; cnt = n if full else n + 1
        if cap:
            prof = list(prof)
            if prof[0][0] > 1e-5: prof.insert(0, (0, prof[0][1]))
            if prof[-1][0] > 1e-5: prof.append((0, prof[-1][1]))
        rmax = max(p[0] for p in prof) or 1
        circ = TAU * rmax * m.uvs
        dist = [0.0]
        for i in range(1, len(prof)): dist.append(dist[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
        # split profile at sharp corners
        cuts = [0]
        lim = math.radians(sharp)
        for i in range(1, len(prof) - 1):
            a = V((prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); b = V((prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]))
            if a.length > 1e-6 and b.length > 1e-6 and a.angle(b) > lim: cuts.append(i)
        cuts.append(len(prof) - 1)
        verts, faces, uvs, cl = [], [], [], []
        so = R.random() * 50
        for c0, c1 in zip(cuts, cuts[1:]):
            base = len(verts)
            for i in range(c0, c1 + 1):
                r, h = prof[i]
                for k in range(cnt):
                    a = a0 + arc * k / n; rr = r
                    if wob and r > 0: rr = r * (1 + wob * nz(math.cos(a) * 1.5 + so, h * 1.2, math.sin(a) * 1.5))
                    if rfn: rr = rfn(a, h, rr)
                    verts.append((rr * math.sin(a), h, rr * math.cos(a)))
                    if cols: cl.append(cols[min(i, len(cols) - 1)])
            for j in range(c1 - c0):
                i = c0 + j
                for k in range(n):
                    k2 = (k + 1) % cnt
                    q = (base + j * cnt + k, base + j * cnt + k2, base + (j + 1) * cnt + k2, base + (j + 1) * cnt + k)
                    u0, u1 = k / n * circ * arc / TAU, (k + 1) / n * circ * arc / TAU
                    v0, v1 = dist[i] * m.uvs, dist[i + 1] * m.uvs
                    t = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                    if prof[i][0] < 1e-6: faces.append((q[0], q[2], q[3])); uvs.append([t[0], t[2], t[3]])
                    elif prof[i + 1][0] < 1e-6: faces.append((q[0], q[1], q[2])); uvs.append(t[:3])
                    else: faces.append(q); uvs.append(t)
        with self.at(x, y, z, yaw, rx, rz, s): return self.mesh(m, verts, faces, uvs, sm, cl or None)

    def cyl(self, m, x, y, z, r, h, r2=None, n=14, b=None, **k):
        r2 = r if r2 is None else r2
        if b is None: b = min(self.bev, r * 0.2, h * 0.2) if r > 0.04 else 0
        if r2 < 1e-4: prof = [(0, 0), (r, 0), (0, h)]
        elif b > 0: prof = [(0, 0), (r - b, 0), (r, b), (r2, h - b), (max(0, r2 - b), h), (0, h)]
        else: prof = [(0, 0), (r, 0), (r2, h), (0, h)]
        return self.lathe(m, prof, x, y, z, n, **k)

    def ball(self, m, x, y, z, r, s=(1, 1, 1), n=12, rings=None, yaw=0, rx=0, rz=0, wob=0, half=False, **k):
        rings = rings or max(4, n // 2)
        i0 = rings // 2 if half else 0
        prof = [(max(0, math.sin(PI * i / rings)) * r if i not in (0, rings) else 0, -math.cos(PI * i / rings) * r) for i in range(i0, rings + 1)]
        if half: prof.insert(0, (0, 0))
        if isinstance(s, (int, float)): s = (s, s, s)
        return self.lathe(m, prof, x, y, z, n, yaw, rx, rz, s, wob=wob, sharp=180, **k)

    def torus(self, m, x, y, z, r, t, n=20, k=6, **kw):
        prof = [(r + t * math.cos(-PI / 2 + TAU * i / k), t * math.sin(-PI / 2 + TAU * i / k)) for i in range(k + 1)]
        return self.lathe(m, prof, x, y, z, n, sharp=180, **kw)

    def blob(self, m, x, y, z, r, s=(1, 1, 1), sub=2, rough=0.2, f=1.4, sd=None, flat=None, yaw=0, rx=0, rz=0, cuts=0, cols=None, sm=True):
        """Lumpy organic mass or chiselled rock."""
        sd = R.random() * 100 if sd is None else sd
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = V((sd * 1.31, sd * 0.77, sd * 2.11)); rr = random.Random(sd)
        planes = [(V((rr.uniform(-1, 1), rr.uniform(-0.3, 1), rr.uniform(-1, 1))).normalized(), rr.uniform(0.62, 0.9)) for _ in range(cuts)]
        verts, cl = [], []
        for v in bm.verts:
            p = v.co * (1 + rough * noise.fractal(v.co * f + o, 0.9, 2.0, 3))
            for n, d in planes:
                e = p.dot(n) - d
                if e > 0: p = p - n * e * 0.92
            q = V((p.x * s[0] * r, p.y * s[1] * r, p.z * s[2] * r))
            if flat is not None and q.y < flat: q.y = flat
            verts.append(q)
            if cols: cl.append(cols(v.co))
        faces = [[v.index for v in fc.verts] for fc in bm.faces]; bm.free()
        us = mat(m).uvs; circ = TAU * r * (s[0] + s[2]) / 2 * us; hgt = PI * r * s[1] * us
        sph = [(math.atan2(q.x, q.z) / TAU, math.atan2(q.y / s[1], math.hypot(q.x / s[0], q.z / s[2])) / PI) for q in verts]
        uvs = []
        for fc in faces:
            u0 = sph[fc[0]][0]; t = []
            for i in fc:
                u, v = sph[i]; u = u0 + ((u - u0 + .5) % 1 - .5); t.append((u * circ + sd, v * hgt))
            uvs.append(t)
        with self.at(x, y, z, yaw, rx, rz): return self.mesh(m, verts, faces, uvs, sm, cl or None)

    def rock(self, m, x, y, z, r, s=(1, 0.8, 1), sd=None, sub=2, **k):
        return self.blob(m, x, y, z, r, s, sub=sub, rough=k.pop('rough', 0.28), cuts=k.pop('cuts', 7), flat=-0.3 * r * s[1], sd=sd, yaw=k.pop('yaw', R.random() * TAU), **k)

    def tube(self, m, pts, r, n=8, cap=True, flat=1.0, up=None, wob=0, twist=0, cols=None, sm=True, rfn=None):
        m = mat(m); P = [V(p) for p in pts]
        Rr = list(r) if hasattr(r, '__len__') else [r] * len(P)
        t0 = (P[1] - P[0]).normalized()
        ref = V(up) if up else (V((0, 1, 0)) if abs(t0.y) < 0.9 else V((1, 0, 0)))
        u = t0.cross(ref).normalized()
        circ = max(TAU * max(Rr), 0.05) * m.uvs
        verts, faces, uvs, cl, dist = [], [], [], [], 0.0
        D = []
        so = R.random() * 40
        for i, c in enumerate(P):
            if i: dist += (c - P[i - 1]).length
            D.append(dist * m.uvs)
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            u = u - t * u.dot(t); u = u.normalized() if u.length > 1e-4 else t.orthogonal().normalized()
            w = t.cross(u)
            for k in range(n):
                a = TAU * k / n + twist * i; rr = Rr[i]
                if wob: rr *= 1 + wob * nz(math.cos(a) * 1.3 + so, math.sin(a) * 1.3, dist * 0.8)
                if rfn: rr = rfn(a, i / (len(P) - 1), rr)
                verts.append(c + u * (math.cos(a) * rr) + w * (math.sin(a) * rr * flat))
                if cols: cl.append(cols[i])
        for i in range(len(P) - 1):
            for k in range(n):
                k2 = (k + 1) % n
                faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
                u0, u1 = k / n * circ, (k + 1) / n * circ
                uvs.append([(u0, D[i]), (u1, D[i]), (u1, D[i + 1]), (u0, D[i + 1])])
        if cap:
            for i, rev in ((0, True), (len(P) - 1, False)):
                if Rr[i] < 1e-3: continue
                b = len(verts); ring = [verts[i * n + k] for k in range(n)]
                verts.extend(ring)
                if cols: cl.extend([cols[i]] * n)
                idx = list(range(b, b + n)); cu = [(math.cos(TAU * k / n) * Rr[i], math.sin(TAU * k / n) * Rr[i]) for k in range(n)]
                if rev: idx.reverse(); cu.reverse()
                faces.append(idx); uvs.append(cu)
        return self.mesh(m, verts, faces, uvs, sm, cl or None)

    def rod(self, m, a, b, r, r2=None, n=8, **k): return self.tube(m, [a, b], [r, r if r2 is None else r2], n, **k)

    def limb(self, m, pts, r0, r1, n=8, k=4, pw=1.0, **kw):
        """Smooth tapering branch through control points."""
        c = curve(pts, k); return self.tube(m, c, [lerp(r0, r1, (i / (len(c) - 1)) ** pw) for i in range(len(c))], n, **kw)

    def rope(self, m, a, b, sag=0.3, r=0.02, n=5, k=10):
        return self.tube(m, sagline(a, b, sag, k), r, n, cap=False)

    def extrude(self, m, pts, depth, x=0, y=0, z=0, yaw=0, rx=0, rz=0, b=None, holes=None, seg=1):
        """Extrude an outline in the XY plane, centred on z."""
        if b is None: b = min(self.bev, depth * 0.25)
        bm = bmesh.new()
        def ring(P, zz): return [bm.verts.new((p[0], p[1], zz)) for p in P]
        A, B = ring(pts, -depth / 2), ring(pts, depth / 2)
        n = len(pts)
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        if holes:
            ea = [bm.edges.get((A[i], A[(i + 1) % n])) for i in range(n)]; eb = [bm.edges.get((B[i], B[(i + 1) % n])) for i in range(n)]
            for h in holes:
                C, D = ring(h, -depth / 2), ring(h, depth / 2); q = len(h)
                for i in range(q):
                    bm.faces.new((C[i], C[(i + 1) % q], D[(i + 1) % q], D[i]))
                ea += [bm.edges.get((C[i], C[(i + 1) % q])) for i in range(q)]; eb += [bm.edges.get((D[i], D[(i + 1) % q])) for i in range(q)]
            bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=ea)
            bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=eb)
        else:
            bm.faces.new(A[::-1]); bm.faces.new(B)
        with self.at(x, y, z, yaw, rx, rz): return self.bm(m, bm, bevel=b, seg=seg)

    def slab(self, m, pts, h, x=0, y=0, z=0, yaw=0, b=None, **k):
        """Extrude an outline in the XZ plane upward from y."""
        return self.extrude(m, [(p[0], -p[1]) for p in pts], h, x, y + h / 2, z, yaw=yaw, rx=-PI / 2, b=b, **k)

    def grid(self, m, f, nu, nv, two=False, uv=None, cols=None, sm=True, flip=False, nrm=None):
        """Parametric sheet f(u,v)->point. Front face is on the side of du x dv."""
        m = mat(m)
        verts = [V(f(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]
        if uv is None:
            lu = sum((verts[i + 1] - verts[i]).length for i in range(nu)); lv = sum((verts[(j + 1) * (nu + 1)] - verts[j * (nu + 1)]).length for j in range(nv))
            uv = (0, 0, lu * m.uvs, lv * m.uvs)
        U = lambda i, j: (lerp(uv[0], uv[2], i / nu), lerp(uv[1], uv[3], j / nv))
        faces, uvs = [], []
        for j in range(nv):
            for i in range(nu):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip: q.reverse()
                faces.append([b * (nu + 1) + a for a, b in q]); uvs.append([U(a, b) for a, b in q])
        cl = [cols(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)] if cols else None
        nr = [nrm(i / nu, j / nv, verts[j * (nu + 1) + i]) for j in range(nv + 1) for i in range(nu + 1)] if nrm else None
        self.mesh(m, verts, faces, uvs, sm, cl, nr)
        if two: self.mesh(m, verts, [f[::-1] for f in faces], [u[::-1] for u in uvs], sm, cl, nr)
        return self

    def loft(self, m, rings, cap=True, sm=True, closed=True, cols=None):
        m = mat(m); n = len(rings[0]); verts = [V(p) for r in rings for p in r]
        faces, uvs = [], []
        per = [0.0]
        for k in range(n): per.append(per[-1] + (V(rings[0][k]) - V(rings[0][(k + 1) % n])).length)
        d = [0.0]
        for i in range(1, len(rings)): d.append(d[-1] + (V(rings[i][0]) - V(rings[i - 1][0])).length)
        for i in range(len(rings) - 1):
            for k in range(n if closed else n - 1):
                k2 = (k + 1) % n
                faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
                uvs.append([(per[k], d[i]), (per[k + 1], d[i]), (per[k + 1], d[i + 1]), (per[k], d[i + 1])])
        # orient outward
        c = sum((V(p) for p in rings[0]), V()) / n
        a, b, e = verts[faces[0][0]], verts[faces[0][1]], verts[faces[0][2]]
        if closed and (b - a).cross(e - a).dot(a - c) < 0:
            faces = [f[::-1] for f in faces]; uvs = [u[::-1] for u in uvs]
        if cap and closed:
            ax = (V(rings[-1][0]) - V(rings[0][0]))
            for i, sg in ((0, -1), (len(rings) - 1, 1)):
                base = len(verts); ring = [V(p) for p in rings[i]]; verts += ring
                idx = list(range(base, base + n)); nn = (ring[1] - ring[0]).cross(ring[n // 2] - ring[0])
                if nn.dot(ax) * sg < 0: idx.reverse()
                faces.append(idx); uvs.append([(p.x + p.z * 0.7, p.y + p.z * 0.7) for p in (verts[j] for j in idx)])
        cl = None
        if cols: cl = [cols[min(i // n, len(cols) - 1)] for i in range(len(verts))]
        return self.mesh(m, verts, faces, uvs, sm, cl)

    def card(self, m, c, right, up, uvr=(0, 0, 1, 1), centre=None, lo=0.6, hi=1.0, bend=0.0):
        """Alpha card with normals bent away from a canopy centre."""
        c, right, up = V(c), V(right), V(up); nn = right.cross(up).normalized()
        rows = 2 if bend else 1; verts, nr, cl = [], [], []
        for j in range(rows + 1):
            for i in range(2):
                a, b = i * 2 - 1, j / rows * 2 - 1
                p = c + right * a + up * b + nn * (bend * (1 - abs(b)))
                verts.append(p); cl.append(lerp(lo, hi, j / rows))
                nr.append(((p - V(centre)).normalized() + V((0, 0.4, 0))).normalized() if centre is not None else V((0, 1, 0)))
        faces, uvs = [], []
        for j in range(rows):
            faces.append((j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2))
            v0, v1 = lerp(uvr[1], uvr[3], j / rows), lerp(uvr[1], uvr[3], (j + 1) / rows)
            uvs.append([(uvr[0], v0), (uvr[2], v0), (uvr[2], v1), (uvr[0], v1)])
        return self.mesh(m, verts, faces, uvs, True, cl, nr)

    def quad(self, m, x, y, z, w, h, yaw=0, rx=0, uvr=(0, 0, 1, 1), two=False):
        """Textured rectangle centred at x,y,z facing +Z."""
        with self.at(x, y, z, yaw, rx):
            return self.grid(m, lambda u, v: ((u - .5) * w, (v - .5) * h, 0), 1, 1, two=two, uv=uvr, sm=False)

    # ---- export
    def tris(self): return sum(len(f) - 2 for p in self.parts.values() for f in p.f)

    def _occlude(self):
        allv, allf = [], []
        for p in self.parts.values():
            if p.extras.get('noao') or p.name.startswith('only_'): continue
            b = len(allv); allv.extend(p.v)
            for f, mi in zip(p.f, p.fm):
                mid = p.mats[mi].id
                if mid in ('glow', 'glass', 'leaf', 'flora') or p.mats[mi].ex.get('alpha'): continue
                allf.append([b + i for i in f])
        if not allv: return None
        return BVHTree.FromPolygons(allv, allf, epsilon=0.0)

    def export(self, path, meta=True, rays=12):
        out = path if os.path.isabs(path) else os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        tree = self._occlude() if self.ao else None
        pts = [v for p in self.parts.values() for v in p.v[::7]] or [V()]
        lo = V([min(p[i] for p in pts) for i in range(3)]); hi = V([max(p[i] for p in pts) for i in range(3)])
        reach = self.reach or clamp((hi - lo).length * 0.08, 0.15, 4.0)
        dirs = []
        for i in range(rays):
            u = (i + .5) / rays; r_ = math.sqrt(u); a = i * 2.39996; dirs.append((r_ * math.cos(a), r_ * math.sin(a), math.sqrt(1 - u)))
        mats = {}
        objs = []
        for p in self.parts.values():
            if not p.f: continue
            if getattr(self, 'per_part', False):
                tree = BVHTree.FromPolygons(p.v, p.f, epsilon=0.0)
                ext = max(max(v[i] for v in p.v) - min(v[i] for v in p.v) for i in range(3)); reach = clamp(ext * .25, .03, 2)
            me = bpy.data.meshes.new(p.name)
            # game -> blender
            co = []
            for v in p.v: q = v - p.pivot; co.extend((q.x, -q.z, q.y))
            me.vertices.add(len(p.v)); me.vertices.foreach_set('co', co)
            nl = [len(f) for f in p.f]; tot = sum(nl)
            me.loops.add(tot); me.polygons.add(len(p.f))
            me.loops.foreach_set('vertex_index', [i for f in p.f for i in f])
            st, acc = [], 0
            for n in nl: st.append(acc); acc += n
            me.polygons.foreach_set('loop_start', st)
            me.polygons.foreach_set('material_index', p.fm)
            me.polygons.foreach_set('use_smooth', [bool(s) for s in p.fs])
            me.update(calc_edges=True)
            uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in p.uv for q in f for c in q])
            if p.wind:
                # sway and openness of foliage ride in the second UV set (v flipped back by the exporter)
                wl = me.uv_layers.new(name='Wind'); wl.data.foreach_set('uv', [c for f in p.f for i in f for c in (p.wind.get(i, (0, 1))[0], 1 - p.wind.get(i, (0, 1))[1])])
                me.uv_layers.active_index = 0
            # colours with occlusion
            cache = {}; col = []
            fn = [None] * len(p.f)
            pn = [0.0] * (len(p.f) * 3); me.polygons.foreach_get('normal', pn)
            for fi, f in enumerate(p.f):
                mid = p.mats[p.fm[fi]]
                n = V((pn[fi * 3], pn[fi * 3 + 2], -pn[fi * 3 + 1]))
                skip = tree is None or mid.id in ('glow', 'glass', 'flora') or p.extras.get('noao') or mid.ex.get('lamp')
                if not skip:
                    c = V()
                    for i in f: c += p.v[i]
                    c /= len(f)
                    t = n.orthogonal().normalized(); bt = n.cross(t)
                    wd = [t * a + bt * b + n * d for a, b, d in dirs]
                for li, i in enumerate(f):
                    cc = p.col[fi][li]; k = 1.0
                    if not skip:
                        key = (i, int(n.x * 3), int(n.y * 3), int(n.z * 3)) if p.fs[fi] is False else i
                        k = cache.get(key)
                        if k is None:
                            v = p.v[i]; dv = c - v; L = dv.length
                            o = v + dv * (min(0.3, 0.25 * reach / L) if L > 1e-6 else 0) + n * (0.004 + reach * 0.01)
                            occ = 0.0
                            for d in wd:
                                h = tree.ray_cast(o, d, reach); dist = h[3]
                                if self.ground is not None and d.y < -1e-3 and o.y > self.ground - 0.05:
                                    g = max(0.0, o.y - self.ground) / -d.y
                                    if g < reach and (dist is None or g < dist): dist = g
                                if dist is not None: occ += 1 - (dist / reach) ** 1.5
                            k = cache[key] = 1 - min(1.0, occ / rays * 1.6) * 0.72 * min(1.3, self.ao)
                            k = max(0.12, k)
                    if self.shade and mid.id != 'glow':
                        s = self.shade(p.v[i], n, mid.id)
                        if isinstance(s, (int, float)): k *= s
                        else: cc = (cc[0] * s[0], cc[1] * s[1], cc[2] * s[2])
                    col.extend((min(1, cc[0] * k), min(1, cc[1] * k), min(1, cc[2] * k), 1.0))
            ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); ca.data.foreach_set('color', col)
            me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
            if p.nrm:
                cn = [0.0] * (tot * 3); me.corner_normals.foreach_get('vector', cn)
                li = 0
                for f in p.f:
                    for i in f:
                        q = p.nrm.get(i)
                        if q is not None: cn[li * 3:li * 3 + 3] = (q.x, -q.z, q.y)
                        li += 1
                me.normals_split_custom_set([cn[i:i + 3] for i in range(0, len(cn), 3)])
            for m in p.mats: me.materials.append(mats.get(m.key) or mats.setdefault(m.key, make_material(m)))
            o = bpy.data.objects.new(p.name, me); bpy.context.scene.collection.objects.link(o)
            o.location = (p.pivot.x, -p.pivot.z, p.pivot.y)
            for k, v in p.extras.items():
                if k != 'noao': o[k] = v
            objs.append(o)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True, export_extras=True,
                                  export_image_format='NONE', export_meshopt_compression_enable=True, export_animations=False,
                                  export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                                  export_materials='EXPORT', export_texcoords=True, export_normals=True)
        repack(out)
        if meta and any(self.meta.values()) and not os.path.isabs(path):
            realm, fn = path.split('/')[1], os.path.splitext(os.path.basename(path))[0]
            d = os.path.join(ROOT, 'realms', realm, 'gen'); os.makedirs(d, exist_ok=True)
            body = json.dumps({k: v for k, v in self.meta.items() if v}, separators=(',', ':'))
            with open(os.path.join(d, fn + '.js'), 'w') as fh: fh.write('// Generated by the Blender build of ' + path + '\nexport default ' + body + ';\n')
        calls = sum(len(p.mats) for p in self.parts.values())
        print(f'BUILT {path}: {self.tris()} tris, {calls} draws, {os.path.getsize(out) // 1024} KiB', flush=True)
        return out


def repack(path):
    """Tighter meshopt packing when gltfpack is installed (npm i --prefix /tmp/gt gltfpack)."""
    import shutil, subprocess
    exe = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/gt/node_modules/.bin/gltfpack'
    if not os.path.exists(exe): return
    tmp = path + '.tmp.glb'
    if subprocess.run([exe, '-i', path, '-o', tmp, '-cc', '-kv', '-vp', '16', '-kn', '-km', '-ke', '-vpf', '-vtf'], capture_output=True).returncode == 0: os.replace(tmp, path)


def make_material(m):
    tag = ('__%06x' % (zlib.crc32(m.key.encode()) & 0xffffff)) if m.ex else ''
    custom = m.id in CUSTOM or m.id.startswith('tex:')
    name = ('kit_' + m.id.replace('tex:', 'tex-') if custom else 'lib_' + m.id) + tag
    bm_ = bpy.data.materials.new(name); bm_.use_nodes = True; bm_.use_backface_culling = not (m.ex.get('two') or m.ex.get('alpha') or m.id == 'flora')
    b = bm_.node_tree.nodes.get('Principled BSDF')
    if custom:
        r, mt = CUSTOM.get(m.id, (0.7, 0.0))
        b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Roughness'].default_value = m.ex.get('rough', r); b.inputs['Metallic'].default_value = m.ex.get('metal', mt)
    else:
        c = next((v for k, v in PREVIEW.items() if k in m.id), '#999088'); b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = 0.8
    for k, v in m.ex.items(): bm_[k] = v
    bm_['vc'] = 1
    return bm_


# ------------------------------------------------------------------ curves and outlines
def curve(pts, n=6):
    P = [V(p) for p in pts]
    if len(P) == 2: return [P[0].lerp(P[1], i / n) for i in range(n + 1)]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n; out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-2].copy()); return out


def sagline(a, b, sag, k=10):
    a, b = V(a), V(b); return [a.lerp(b, i / k) - V((0, sag * 4 * (i / k) * (1 - i / k), 0)) for i in range(k + 1)]


def ngon(r, n=8, rot=0.0, sy=1.0): return [(r * math.cos(rot + TAU * i / n), r * sy * math.sin(rot + TAU * i / n)) for i in range(n)]


def arch_pts(w, h, n=10, pointed=0.0, y0=0.0):
    """Outline of an arched opening, w wide, springing at h. pointed 0 round .. 1 gothic."""
    r = w / 2; pts = [(-r, y0), (r, y0)]
    for i in range(n + 1):
        pts.append(arch_at(r, h, i / n, pointed))
    return pts


def arch_at(r, h, t, pointed=0.0):
    """t 0..1 from the right springer over the top to the left."""
    a = PI * t; x, y = math.cos(a) * r, math.sin(a) * r
    if pointed:
        # two-centred gothic arch blended with the round one
        s = 1 if t <= 0.5 else -1; u = t * 2 if t <= 0.5 else (1 - t) * 2
        c = r * 0.8; R2 = r + c; amax = math.acos(c / R2); g = u * amax
        gx, gy = s * (-c + R2 * math.cos(g)), R2 * math.sin(g)
        x, y = lerp(x, gx, pointed), lerp(y, gy, pointed)
    return (x, h + y)


def run(table):
    """blender -b --python file.py -- [names]"""
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    import traceback
    for k, fn in table.items():
        if not args or k in args:
            seed(zlib.crc32(k.encode()))
            try: fn()
            except Exception:
                traceback.print_exc(); sys.stdout.flush(); os._exit(1)


class Ground:
    """Terrain heights of a set, sampled through node (tests/shrek/swamp/heights.mjs)."""
    def __init__(self, id, *box):
        import subprocess, glob, re
        here = os.path.dirname(os.path.abspath(__file__))
        for f in glob.glob(os.path.join(ROOT, 'realms', '*', '**', '*.js'), recursive=True):
            for g in re.findall(r"from '(\.{1,2}/[^']*gen/[^']+)'", open(f).read()):
                p = os.path.normpath(os.path.join(os.path.dirname(f), g))
                if not os.path.exists(p): os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w').write('export default {};\n')
        subprocess.run(['node', os.path.join(here, 'heights.mjs'), id, *map(str, box)], check=True)
        self.d = json.load(open(f'/tmp/heights/{id}.json')); self.L = self.d['layout']; self.marks = self.d['marks']

    def on(self, x, z, dy=0.0): return (x, self(x, z) + dy, z)

    def __call__(self, x, z):
        d = self.d; fx = clamp((x - d['x0']) / d['st'], 0, d['nx'] - 1.001); fz = clamp((z - d['z0']) / d['st'], 0, d['nz'] - 1.001)
        i, j = int(fx), int(fz); u, v = fx - i, fz - j; h = d['h']; k = j * d['nx'] + i; n = d['nx']
        return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + n], h[k + n + 1], u), v)


class Pack(Scene):
    """A library of separate models in one file. Each `with P.model('name'):` builds one at the origin."""
    def __init__(self, realm, ao=.7, reach=.4):
        super().__init__('props', ao=ao, reach=reach, ground=None, bevel=.012); self.realm = realm; self.names = []

    @contextmanager
    def model(self, name, **extras):
        seed(zlib.crc32(name.encode())); self.names.append(name)
        with self.part(name, (0, 0, 0), **extras) as p: yield p

    def _occlude(self): return None

    def save(self):
        # occlude each model on its own
        self.per_part = True
        self.export(f'assets/{self.realm}/props.glb', meta=False, rays=8)
        d = os.path.join(ROOT, 'realms', self.realm, 'gen'); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'props.js'), 'w').write('// Generated by the Blender build of assets/%s/props.glb\nexport default %s;\n' % (self.realm, json.dumps({'names': self.names})))
