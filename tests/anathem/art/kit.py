"""Modelling helpers for the Anathem kit. Runs inside Blender.
Geometry is authored Y-up in metres and held in bmesh so Blender can bevel,
subdivide, displace, decimate and ray-cast ambient occlusion."""
import bpy, bmesh, math, json, struct, zlib, os, random
from math import sin, cos, pi, radians, sqrt, atan2
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
import numpy as np

MATS = ['ashlar', 'block', 'flag', 'cobble', 'marble', 'mosaic', 'grass', 'forest', 'dirt', 'sand', 'snow', 'rock', 'basalt', 'rubble',
        'planks', 'wood', 'slate', 'tiles', 'asphalt', 'brick', 'rust', 'concrete', 'plaster', 'bark', 'cloth', 'gravel', 'panel', 'wall',
        'metal', 'brass', 'plain', 'glow', 'glass', 'leaf', 'books', 'decal', 'lit', 'props', 'dark', 'water', 'ice']
FIXED = ('leaf', 'books', 'decal', 'lit', 'props')
SCALE = {'ashlar': 3, 'block': 3, 'flag': 3, 'cobble': 2.5, 'marble': 2, 'mosaic': 2.5, 'rock': 5, 'basalt': 4, 'planks': 2.5, 'wood': 1.5, 'slate': 3, 'tiles': 3,
         'brick': 3, 'rust': 2, 'concrete': 4, 'plaster': 3, 'bark': 1.5, 'cloth': 1, 'panel': 4, 'wall': 3, 'rubble': 3, 'gravel': 2, 'metal': 2, 'brass': 2, 'snow': 4}
MI = {m: i for i, m in enumerate(MATS)}


def M(x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    sc = Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))
    return Matrix.Translation((x, y, z)) @ Euler((radians(rx), radians(ry), radians(rz)), 'ZXY').to_matrix().to_4x4() @ sc


class Piece:
    def __init__(self, name, ao=1.5, ground=True):
        self.name, self.ao, self.ground = name, ao, ground
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('col')
        self.uv = self.bm.loops.layers.uv.new('uv')
        self.fixed = self.bm.faces.layers.int.new('fixed')
        self.stack = [Matrix.Identity(4)]
        self.mat, self.tint = 'ashlar', (1, 1, 1)
        self.marks = {}

    # ---- state
    def use(self, mat, tint=(1, 1, 1)):
        self.mat = mat; self.tint = tint if not isinstance(tint, (int, float)) else (tint, tint, tint); return self

    def at(self, *a, **k):
        piece = self
        class Ctx:
            def __enter__(s): piece.stack.append(piece.stack[-1] @ M(*a, **k)); return piece
            def __exit__(s, *e): piece.stack.pop()
        return Ctx()

    def mark(self, k, x, y, z): self.marks[k] = list(self.stack[-1] @ Vector((x, y, z)))

    # ---- raw
    def add(self, verts, faces, smooth=False, uvs=None, cols=None, xf=None):
        T = self.stack[-1] if xf is None else self.stack[-1] @ xf
        vs = [self.bm.verts.new(T @ Vector(v)) for v in verts]
        mi = MI[self.mat]; out = []
        for fi, f in enumerate(faces):
            try: face = self.bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            face.material_index = mi; face.smooth = smooth
            if uvs is not None: face[self.fixed] = 1
            for li, l in enumerate(face.loops):
                i = f[li]
                c = cols[i] if cols is not None else self.tint
                l[self.col] = (*c, 1)
                if uvs is not None: l[self.uv].uv = uvs[i] if not isinstance(uvs, dict) else uvs[fi][li]
            out.append(face)
        return out

    def addbm(self, bm, smooth=False, xf=None, keepuv=False):
        T = self.stack[-1] if xf is None else self.stack[-1] @ xf
        bm.verts.index_update()
        uvl = bm.loops.layers.uv.active
        verts = [v.co.copy() for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in bm.faces]
        uvs = {i: [tuple(l[uvl].uv) for l in f.loops] for i, f in enumerate(bm.faces)} if keepuv and uvl else None
        r = self.add(verts, faces, smooth, uvs, xf=xf); bm.free(); return r

    # ---- primitives
    def box(self, x, y, z, w, h, d, bev=0, ry=0, rx=0, rz=0, seg=1, taper=1.0):
        """Box centred on x,z with its base at y."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if v.co.y > 0 else 1
            v.co = Vector((v.co.x * w * k, (v.co.y + 0.5) * h, v.co.z * d * k))
        if bev > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, w / 3, h / 3, d / 3), segments=seg, affect='EDGES', profile=0.5)
        return self.addbm(bm, xf=M(x, y, z, ry, rx, rz))

    def lathe(self, prof, x=0, y=0, z=0, n=16, a0=0, a1=360, smooth=True, rx=0, ry=0, rz=0, s=1, cap=False, phase=0):
        """prof: list of (r, y). Hard edges where the profile turns sharply are split by repeating points."""
        full = abs(a1 - a0) >= 360
        cols = n if full else n + 1
        verts, faces = [], []
        for r, h in prof:
            for i in range(cols):
                a = radians(a0 + phase + (a1 - a0) * i / n)
                verts.append((r * sin(a), h, r * cos(a)))
        for j in range(len(prof) - 1):
            if prof[j] == prof[j + 1]: continue
            for i in range(n):
                i2 = (i + 1) % cols
                a, b, c, d = j * cols + i, j * cols + i2, (j + 1) * cols + i2, (j + 1) * cols + i
                if prof[j][0] < 1e-6: faces.append((a, c, d))
                elif prof[j + 1][0] < 1e-6: faces.append((a, b, c))
                else: faces.append((a, b, c, d))
        if cap:
            faces.append(tuple(range(cols))[::-1]); o = (len(prof) - 1) * cols; faces.append(tuple(range(o, o + cols)))
        return self.add(verts, faces, smooth, xf=M(x, y, z, ry, rx, rz, s))

    def cyl(self, x, y, z, r, h, n=12, r2=None, **k):
        r2 = r if r2 is None else r2
        sm = k.pop('smooth', n > 8)
        return self.lathe([(0, 0), (r, 0), (r, 0), (r, 0.0001), (r2, h), (r2, h), (r2, h), (0, h)] if r2 > 0 else [(0, 0), (r, 0), (r, 0), (r, 0.0001), (0, h)], x, y, z, n, smooth=sm, **k)

    def ball(self, x, y, z, r, n=12, s=1, **k):
        m = max(4, n // 2)
        return self.lathe([(r * sin(pi * i / m), -r * cos(pi * i / m)) for i in range(m + 1)], x, y, z, n, s=s, **k)

    def torus(self, x, y, z, R, r, n=24, m=6, **k):
        return self.lathe([(R + r * cos(2 * pi * i / m - pi / 2), r * sin(2 * pi * i / m - pi / 2)) for i in range(m + 1)], x, y, z, n, **k)

    def tube(self, path, rad, n=6, smooth=True, cap=True):
        P = [Vector(p) for p in path]; L = len(P)
        R = rad if isinstance(rad, (list, tuple)) else [rad] * L
        verts, faces = [], []
        t0 = (P[1] - P[0]).normalized()
        nrm = t0.cross(Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))).normalized()
        for i, p in enumerate(P):
            t = (P[min(i + 1, L - 1)] - P[max(i - 1, 0)]).normalized()
            nrm = (nrm - t * nrm.dot(t)).normalized(); b = t.cross(nrm)
            for k in range(n):
                a = 2 * pi * k / n; verts.append(p + (nrm * cos(a) + b * sin(a)) * R[i])
        for i in range(L - 1):
            for k in range(n): faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
        if cap: faces.append(tuple(range(n))[::-1]); faces.append(tuple(range((L - 1) * n, L * n)))
        return self.add(verts, faces, smooth)

    def beam(self, a, b, w, h=None):
        a, b = Vector(a), Vector(b); d = b - a; h = h or w
        q = d.to_track_quat('Y', 'Z').to_matrix().to_4x4()
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector((v.co.x * w, (v.co.y + 0.5) * d.length, v.co.z * h))
        return self.addbm(bm, xf=Matrix.Translation(a) @ q)

    def extrude(self, poly, depth, x=0, y=0, z=0, holes=(), bev=0, **k):
        """Polygon in XY extruded along Z, centred on z."""
        bm = bmesh.new()
        def loop(pts):
            vs = [bm.verts.new((px, py, -depth / 2)) for px, py in pts]
            return [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
        edges = loop(poly)
        for h in holes: edges += loop(h)
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
        for f in bm.faces:
            f.normal_update()
            if f.normal.z > 0: f.normal_flip()
        r = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bev > 0: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=bev, segments=1, affect='EDGES', clamp_overlap=True)
        return self.addbm(bm, xf=M(x, y, z, **k))

    def slab(self, poly, h, x=0, y=0, z=0, **k):
        """Polygon in XZ extruded upward."""
        return self.extrude([(px, -pz) for px, pz in poly], h, x, y + h / 2, z, rx=-90, **k)

    def quad(self, c, w, h, ry=0, rx=0, uv=(0, 0, 1, 1), rz=0, two=False):
        u0, v0, u1, v1 = uv
        vs = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
        return self.add(vs, [(0, 1, 2, 3)], uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], xf=M(*c, ry=ry, rx=rx, rz=rz))

    def grid(self, G, smooth=True, uvs=None, cols=None, flip=False):
        R, C = len(G), len(G[0])
        verts = [p for row in G for p in row]
        faces = [(i * C + j, i * C + j + 1, (i + 1) * C + j + 1, (i + 1) * C + j) for i in range(R - 1) for j in range(C - 1)]
        if flip: faces = [f[::-1] for f in faces]
        return self.add(verts, faces, smooth, [u for r in uvs for u in r] if uvs else None, [c for r in cols for c in r] if cols else None)

    def rock(self, x, y, z, r, s=(1, 1, 1), sub=3, amp=0.3, seed=0, ry=0, flat=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
        for v in bm.verts:
            d = v.co.normalized()
            k = 1 + amp * noise.fractal(d * 1.3 + o, 0.6, 2.1, 4) + amp * 0.4 * (abs(noise.noise(d * 2.5 + o)) - 0.3)
            p = Vector((d.x * s[0], d.y * s[1], d.z * s[2])) * r * k
            if flat is not None and p.y < flat: p.y = flat
            v.co = p
        return self.addbm(bm, smooth=True, xf=M(x, y, z, ry))

    def arch(self, x, y, z, w, h, t, depth, kind='round', top=None, n=10, **k):
        """A wall panel w wide and `top` tall with an arched opening of width w-2t springing at h."""
        r = w / 2 - t
        inner = arch_pts(r, h, kind, n)
        top = top or (max(p[1] for p in inner) + t)
        poly = [(-w / 2, 0)] + [(-r, 0)] + inner + [(r, 0), (w / 2, 0), (w / 2, top), (-w / 2, top)]
        return self.extrude(poly, depth, x, y, z, **k)

    def ring(self, x, y, z, r, h, t, depth, kind='round', n=12, **k):
        """Just the curved moulding of an arch."""
        a = arch_pts(r, h, kind, n); b = arch_pts(r + t, h, kind, n)
        return self.extrude(a + b[::-1], depth, x, y, z, **k)


def arch_pts(r, h, kind='round', n=10):
    if kind == 'round': return [(-r * cos(pi * i / n), h + r * sin(pi * i / n)) for i in range(n + 1)]
    if kind == 'flat': return [(-r, h), (r, h)]
    if kind == 'seg': return [(-r * cos(pi * i / n), h + r * 0.45 * sin(pi * i / n)) for i in range(n + 1)]
    # pointed (equilateral-ish)
    k = 1.6 if kind == 'point' else 1.25
    R = r * k; amax = math.acos((R - r) / R); m = max(2, n // 2)
    L = [(-r + R - R * cos(amax * i / m), h + R * sin(amax * i / m)) for i in range(m + 1)]
    return L + [(-px, py) for px, py in L[-2::-1]]


# ------------------------------------------------------------------ export
_H = None
def hemi(k=14):
    global _H
    if _H is None:
        i = np.arange(k) + 0.5; r = np.sqrt(i / k); a = i * 2.39996
        _H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    return _H


def finish(p, rays=True):
    bm = p.bm
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts], dist=1e-5) if getattr(p, 'weld', False) else None
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
    bm.normal_update()
    # split sharp edges on smooth faces
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > radians(getattr(p, 'sharp', 50))]
    if sharp: bmesh.ops.split_edges(bm, edges=sharp)
    bm.normal_update(); bm.verts.index_update(); bm.verts.ensure_lookup_table()
    V = np.array([v.co[:] for v in bm.verts], np.float64).reshape(-1, 3)
    VN = np.array([v.normal[:] for v in bm.verts], np.float64).reshape(-1, 3)
    F = list(bm.faces)
    tri = np.array([[l.vert.index for l in f.loops] for f in F], np.int64).reshape(-1, 3)
    FN = np.array([f.normal[:] for f in F]).reshape(-1, 3)
    sm = np.array([f.smooth for f in F], bool)
    mat = np.array([f.material_index for f in F])
    fixed = np.array([f[p.fixed] for f in F], bool)
    C = np.array([[l[p.col][:3] for l in f.loops] for f in F]).reshape(-1, 3, 3)
    UV = np.array([[l[p.uv].uv[:] for l in f.loops] for f in F]).reshape(-1, 3, 2)
    P = V[tri]
    N = np.where(sm[:, None, None], VN[tri], FN[:, None, :])
    if hasattr(p, 'nrm'): N = p.nrm(P, N, mat)
    # box projection
    ax = np.abs(FN).argmax(1)
    if getattr(p, 'triplanar', False) or True:
        # rocks and other organic scans are mapped in the shader; keep one projection so vertices weld
        org = np.isin(mat, [MI[m] for m in ('rock', 'basalt', 'rubble', 'gravel', 'ice', 'bark', 'metal', 'brass', 'plain', 'glow', 'glass', 'dark')]) & sm
        ax = np.where(org, 2, ax); FNp = FN.copy(); FNp[org] = (0, 0, 1)
    sc = np.array([SCALE.get(MATS[m], 2.0) for m in range(len(MATS))])[mat][:, None]
    off = getattr(p, 'uvoff', (0, 0))
    u = np.where(ax[:, None] == 0, P[..., 2] * -np.sign(FNp[:, 0:1] + 1e-9), P[..., 0] * np.where(ax[:, None] == 2, np.sign(FNp[:, 2:3] + 1e-9), 1))
    v = np.where(ax[:, None] == 1, -P[..., 2], P[..., 1]) + np.where(org[:, None], P[..., 2] * 0.7, 0)
    box = np.stack([u / sc + off[0], v / sc + off[1]], -1)
    UV = np.where(fixed[:, None, None], UV, box)
    # ambient occlusion
    AO = np.ones(tri.shape)
    if p.ao and rays and len(F):
        skip = np.isin(mat, [MI[m] for m in ('leaf', 'glow', 'glass', 'lit', 'water')])
        occ = tri[~skip]
        if len(occ):
            tree = BVHTree.FromPolygons(V.tolist(), occ.tolist())
            H = hemi(12); cache = {}; R = p.ao; eps = R * 0.01
            cen = P.mean(1)
            for i in np.where(~skip)[0]:
                for j in range(3):
                    q = P[i, j]; n = N[i, j]
                    key = (round(q[0] / eps), round(q[1] / eps), round(q[2] / eps), round(n[0] * 4), round(n[1] * 4), round(n[2] * 4))
                    a = cache.get(key)
                    if a is None:
                        d = cen[i] - q; l = np.linalg.norm(d) + 1e-9
                        o = q + d * min(0.3, eps * 3 / l) + n * eps
                        t = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
                        D = H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * n
                        ov = Vector(o); s = 0.0
                        for dd in D.tolist():
                            h = tree.ray_cast(ov, dd, R)
                            dist = h[3] if h[0] is not None else R
                            if p.ground and dd[1] < -1e-3:
                                g = -o[1] / dd[1]
                                if 0 <= g < dist: dist = g + (R - g) * 0.5
                            if dist < R: s += 1 - (dist / R) ** 1.5
                        a = cache[key] = 1 - s / len(H)
                    AO[i, j] = a
    bm.free()
    return dict(name=p.name, P=P, N=N, UV=UV, C=C, AO=AO, mat=mat, marks=p.marks)


class Kit:
    def __init__(self): self.head = {}; self.blobs = []; self.off = 0; self.total = 0

    def blob(self, a):
        b = np.ascontiguousarray(a).tobytes(); o = self.off
        pad = (-len(b)) % 4; self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad; return o

    def add(self, d):
        P, N, UV, C, AO, mat = d['P'], d['N'], d['UV'], d['C'], d['AO'], d['mat']
        lo = P.reshape(-1, 3).min(0); ext = np.maximum(P.reshape(-1, 3).max(0) - lo, 1e-4)
        # keep uv small: shift each triangle by whole tiles
        tiled = ~np.isin(mat, [MI[m] for m in FIXED])
        UV = UV.copy()
        if tiled.any():
            # one shared shift keeps vertices welded; fall back per triangle for huge pieces
            UV[tiled] -= np.floor(UV[tiled].reshape(-1, 2).mean(0))
            far = tiled & (np.abs(UV).max((1, 2)) > 60)
            UV[far] -= np.floor(UV[far].min(1, keepdims=True) / 8) * 8
        qp = np.round((P - lo) / ext * 65535).astype(np.int32)
        qn = np.round(N / (np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9) * 127).astype(np.int32)
        qu = np.round(np.clip(UV, -60, 60) * 512).astype(np.int32)
        qc = np.round(np.clip(C, 0, 2) * 127).astype(np.int32)
        qa = np.round(np.clip(AO, 0, 1) * 255).astype(np.int32)
        rec = np.concatenate([qp, qn, qu, qc, qa[..., None], np.repeat(mat[:, None, None], 3, 1)], -1).reshape(-1, 13)
        uniq, inv = np.unique(rec, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
        order = np.argsort(mat, kind='stable'); inv = inv[order]; ms = mat[order]
        groups = [[int(m), int((ms < m).sum() * 3), int((ms == m).sum() * 3)] for m in np.unique(ms)]
        big = len(uniq) > 65535
        e = dict(nv=len(uniq), ni=inv.size, big=big, lo=lo.round(4).tolist(), ext=ext.round(4).tolist(), g=groups,
                 p=self.blob(uniq[:, :3].T.astype('<u2')), n=self.blob(uniq[:, 3:6].T.astype('i1')), uv=self.blob(uniq[:, 6:8].T.astype('<i2')),
                 c=self.blob(uniq[:, 8:12].astype('u1')), i=self.blob(inv.astype('<u4' if big else '<u2')))
        if d['marks']: e['m'] = {k: [round(c, 3) for c in v] for k, v in d['marks'].items()}
        self.head[d['name']] = e; self.total += len(ms)
        print(f"  {d['name']:16s} {len(ms):6d} tris {len(uniq):6d} verts")

    def save(self, path):
        h = json.dumps(dict(kind='kit', mats=MATS, pieces=self.head), separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        raw = struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        c = zlib.compressobj(9, zlib.DEFLATED, -15); open(path, 'wb').write(c.compress(raw) + c.flush())
        print(path, self.total, 'tris', f'{len(raw)/1e6:.2f}MB raw {os.path.getsize(path)/1e6:.2f}MB')


import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from atlas import decal as _decal, fol as _fol, prop as _prop


def _dec(self, name, c, w, h, ry=0, rx=0, lit=False, sub=(0, 0, 1, 1), rz=0):
    u0, v0, u1, v1 = _decal(name); keep = self.mat
    self.mat = 'lit' if lit else 'decal'
    r = (u0 + (u1 - u0) * sub[0], v0 + (v1 - v0) * sub[1], u0 + (u1 - u0) * sub[2], v0 + (v1 - v0) * sub[3])
    out = self.quad(c, w, h, ry, rx, r, rz); self.mat = keep; return out


def _disc(self, name, c, r, ry=0, rx=0, lit=False, n=32):
    u0, v0, u1, v1 = _decal(name); keep = self.mat; self.mat = 'lit' if lit else 'decal'
    vs = [(0, 0, 0)] + [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), 0) for i in range(n)]
    uv = [(u0 + (u1 - u0) * (0.5 + x / r / 2), v0 + (v1 - v0) * (0.5 + y / r / 2)) for x, y, _ in vs]
    out = self.add(vs, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], uvs=uv, xf=M(*c, ry=ry, rx=rx)); self.mat = keep; return out


def _shape(self, name, poly, c=(0, 0, 0), ry=0, lit=False, rx=0):
    """A convex polygon in XY mapped onto a decal."""
    u0, v0, u1, v1 = _decal(name); keep = self.mat; self.mat = 'lit' if lit else 'decal'
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    uv = [(u0 + (u1 - u0) * (x - x0) / (x1 - x0), v0 + (v1 - v0) * (y - y0) / (y1 - y0)) for x, y in poly]
    cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    vs = [(cx, cy, 0)] + [(x, y, 0) for x, y in poly]; uv = [(u0 + (u1 - u0) * (cx - x0) / (x1 - x0), v0 + (v1 - v0) * (cy - y0) / (y1 - y0))] + uv
    n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    fs = [(0, 1 + i, 1 + (i + 1) % n) if area > 0 else (0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    out = self.add(vs, fs, uvs=uv, xf=M(*c, ry=ry, rx=rx)); self.mat = keep; return out


def _card(self, name, c, w, h, ry=0, rx=0, rz=0, base=False, tint=None):
    keep, kt = self.mat, self.tint; self.mat = 'leaf'
    if tint: self.tint = tint
    u0, v0, u1, v1 = _fol(name); y0 = 0 if base else -h / 2
    vs = [(-w / 2, y0, 0), (w / 2, y0, 0), (w / 2, y0 + h, 0), (-w / 2, y0 + h, 0)]
    out = self.add(vs, [(0, 1, 2, 3)], uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], xf=M(*c, ry=ry, rx=rx, rz=rz))
    self.mat, self.tint = keep, kt; return out


Piece.dec, Piece.disc, Piece.shape, Piece.card = _dec, _disc, _shape, _card
SRC = os.environ.get('AN_SRC', '/tmp/src')


def load_gltf(name, target=2000, only=None):
    """Imports a Poly Haven scan, decimates it in Blender and returns a Y-up bmesh."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{name}/{name}.gltf')
    new = [o for o in bpy.data.objects if o not in before]
    bm = bmesh.new(); bm.loops.layers.uv.new('uv')
    meshes = [o for o in new if o.type == 'MESH']
    if only is not None: meshes = [meshes[only]]
    for o in meshes:
        me = o.data.copy(); me.transform(o.matrix_world); bm.from_mesh(me); bpy.data.meshes.remove(me)
    for o in new: bpy.data.objects.remove(o)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    n = sum(len(f.verts) - 2 for f in bm.faces)
    if n > target:
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = target / n
        dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        bm = bmesh.new(); bm.from_mesh(me2); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.meshes.remove(me2)
    bmesh.ops.transform(bm, matrix=Matrix.Rotation(-pi / 2, 4, 'X'), verts=bm.verts[:])
    return bm


def place_scan(p, name, size=None, target=2000, textured=True, x=0, y=0, z=0, ry=0, axis=1, sink=0.0, only=None):
    bm = load_gltf(name, target, only)
    co = np.array([v.co[:] for v in bm.verts]); lo, hi = co.min(0), co.max(0)
    k = size / (hi - lo)[axis] if size else 1
    c = Vector(((lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * sink, (lo[2] + hi[2]) / 2))
    for v in bm.verts: v.co = (v.co - c) * k
    if textured:
        u0, v0, u1, v1 = _prop(name); uvl = bm.loops.layers.uv.active
        for f in bm.faces:
            for l in f.loops:
                u, v = l[uvl].uv; l[uvl].uv = (u0 + (u1 - u0) * min(max(u, 0), 1), v0 + (v1 - v0) * min(max(v, 0), 1))
        p.use('props')
    p.addbm(bm, smooth=True, xf=M(x, y, z, ry), keepuv=textured)
    return (hi - lo) * k
