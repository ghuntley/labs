"""Hard-surface modelling helpers for Blender. Authored in game space: +Y up, +Z forward, +X left.
Run through models.py under `blender -b`."""
import bpy, bmesh, math, json, struct, zlib, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

# material: (colour, roughness, metalness, emission, paintable)
MAT = {
    'paint': ('#ffffff', .28, .35, 0, 1), 'paint2': ('#b0b0b0', .3, .3, 0, 1),
    'black': ('#121316', .35, .3, 0, 0), 'gloss': ('#0b0c0e', .15, .5, 0, 0), 'trim': ('#1a1b1d', .6, 0, 0, 0), 'rubber': ('#141414', .85, 0, 0, 0),
    'chrome': ('#d8dade', .12, 1, 0, 0), 'steel': ('#8c9096', .35, 1, 0, 0), 'dark': ('#3a3d42', .45, .8, 0, 0), 'gun': ('#2a2c30', .4, .9, 0, 0),
    'glass': ('#0a0e14', .05, .9, 0, 0), 'white': ('#e6e6e2', .4, 0, 0, 0), 'grey': ('#6c7076', .5, .2, 0, 0), 'navy': ('#5d656e', .6, .3, 0, 0),
    'red': ('#a01818', .4, .1, 0, 0), 'orange': ('#e86a10', .5, 0, 0, 0), 'yellow': ('#e0b020', .45, .1, 0, 0), 'blue': ('#1f4fa8', .45, .1, 0, 0),
    'green': ('#2c5a34', .5, .1, 0, 0), 'olive': ('#3c4430', .6, .2, 0, 0), 'wood': ('#6a4a2e', .7, 0, 0, 0), 'wood2': ('#8a6a48', .7, 0, 0, 0),
    'rust': ('#6a3a24', .8, .3, 0, 0), 'canvas': ('#b8a888', .9, 0, 0, 0), 'tarp': ('#2a5a9a', .6, 0, 0, 0), 'card': ('#c8a878', .9, 0, 0, 0),
    'clay': ('#a8845c', .9, 0, 0, 0), 'leather': ('#2a1c14', .55, 0, 0, 0), 'gold': ('#c8a040', .3, 1, 0, 0), 'brass': ('#b08a40', .35, 1, 0, 0),
    'blade': ('#e8ecf0', .15, 1, 0, 0), 'bamboo': ('#a8a060', .5, 0, 0, 0), 'crystal': ('#a8d8f0', .05, .6, .15, 0), 'concrete': ('#8a8884', .9, 0, 0, 0),
    'lamp': ('#fff2dc', .2, 0, 1, 0), 'tail': ('#ff1a10', .2, 0, .8, 0), 'amber': ('#ff7a10', .2, 0, 1, 0), 'lblue': ('#2060ff', .2, 0, 1, 0),
    'lred': ('#ff2010', .2, 0, 1, 0), 'lgreen': ('#30ff60', .2, 0, 1, 0), 'cyan': ('#30d0ff', .2, 0, 1, 0), 'screen': ('#60a0ff', .2, 0, .5, 0),
    'hot': ('#ff5010', .4, 0, 1, 0), 'neon': ('#ffffff', .3, 0, 1, 1), 'fish': ('#e88060', .4, 0, 0, 0), 'skin': ('#a0a8b0', .3, .5, 0, 0),
}


def rgb(h):
    h = h.lstrip('#'); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def M(loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    sc = Matrix.Diagonal((*(s if hasattr(s, '__len__') else (s, s, s)), 1))
    return Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot], 'YXZ').to_matrix().to_4x4() @ sc


class Model:
    def __init__(self, name, ao=1.0):
        self.name = name; self.parts = {}; self.piv = {}; self.cur = 'body'; self.ao = ao; self.marks = {}
        self.part('body')

    def part(self, n, piv=(0, 0, 0)):
        self.cur = n; self.parts.setdefault(n, []); self.piv.setdefault(n, tuple(piv)); return self

    def add(self, bm, mat, mx=None, bevel=0, seg=2, smooth=40, mirror=False, sub=0, angle=30):
        """Finish a bmesh through Blender modifiers and store it."""
        if mx is not None: bmesh.ops.transform(bm, matrix=mx, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = smooth > 0
        ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob)
        if smooth > 0: me.set_sharp_from_angle(angle=math.radians(smooth))
        if bevel:
            b = ob.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.harden_normals = True; b.miter_outer = 'MITER_ARC'
        if sub:
            s = ob.modifiers.new('s', 'SUBSURF'); s.levels = sub; s.render_levels = sub
        if mirror:
            m = ob.modifiers.new('m', 'MIRROR'); m.use_axis[0] = True; m.use_clip = False
        self.parts[self.cur].append((ob, mat))
        return ob

    # ---- primitives
    def box(self, mat, c, s, bevel=.02, rot=(0, 0, 0), seg=2, taper=None, **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
            if taper and v.co.y > 0: v.co.x *= taper[0]; v.co.z = v.co.z * taper[1] + (taper[2] if len(taper) > 2 else 0)
        return self.add(bm, mat, M(c, rot), min(bevel, min(s) * .45), seg, **k)

    def cyl(self, mat, a, b, r, r2=None, n=16, bevel=0, cap=True, **k):
        a, b = Vector(a), Vector(b); d = b - a
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        return self.add(bm, mat, Matrix.Translation((a + b) / 2) @ q, bevel, **k)

    def ball(self, mat, c, r, n=16, rot=(0, 0, 0), **k):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n // 2), radius=1)
        s = r if hasattr(r, '__len__') else (r, r, r)
        return self.add(bm, mat, M(c, rot, s), smooth=80, **k)

    def lathe(self, mat, prof, c=(0, 0, 0), axis='y', n=24, rot=None, **k):
        """prof: [(radius, along)] revolved about an axis."""
        bm = bmesh.new(); vs = [bm.verts.new((max(r, 0), h, 0)) for r, h in prof]
        es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
        bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), angle=math.tau, steps=n, use_merge=True)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        rot = rot or {'y': (0, 0, 0), 'x': (0, 0, -90), 'z': (90, 0, 0), '-x': (0, 0, 90)}[axis]
        return self.add(bm, mat, M(c, rot), **k)

    def loft(self, mat, rings, cap=True, closed=True, c=(0, 0, 0), rot=(0, 0, 0), **k):
        """rings: list of equal-length point lists."""
        bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
        for i in range(len(R) - 1):
            for j in range(n if closed else n - 1):
                a, b, cc, d = R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]
                try: bm.faces.new((a, b, cc, d))
                except ValueError: pass
        if cap and closed:
            for r in (R[0], R[-1]):
                try: bm.faces.new(r)
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        k.setdefault('smooth', 60)
        return self.add(bm, mat, M(c, rot), **k)

    def tube(self, mat, path, r, n=8, **k):
        P = [Vector(p) for p in path]; rings = []; up = Vector((0, 1, 0))
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            u = t.cross(up)
            if u.length < .1: u = t.cross(Vector((1, 0, 0)))
            u.normalize(); v = t.cross(u); rr = r[i] if hasattr(r, '__len__') else r
            rings.append([p + (u * math.cos(a) + v * math.sin(a)) * rr for a in np.linspace(0, math.tau, n, endpoint=False)])
        return self.loft(mat, rings, **k)

    def extrude(self, mat, pts, depth, c=(0, 0, 0), plane='zy', bevel=.01, rot=(0, 0, 0), **k):
        """Extrude a 2D outline. plane 'zy' (side profile, extruded along x), 'xy' (along z), 'xz' (along y)."""
        bm = bmesh.new()
        def P(a, b, d): return {'zy': (d, b, a), 'xy': (a, b, d), 'xz': (a, d, b)}[plane]
        f = [bm.verts.new(P(a, b, -depth / 2)) for a, b in pts]; g = [bm.verts.new(P(a, b, depth / 2)) for a, b in pts]
        bm.faces.new(f); bm.faces.new(g)
        for i in range(len(pts)): bm.faces.new((f[i], f[(i + 1) % len(pts)], g[(i + 1) % len(pts)], g[i]))
        return self.add(bm, mat, M(c, rot), bevel, **k)

    def hull(self, mat, secs, n=20, p=3.0, **k):
        """Superellipse sections along z: (z, half width, y bottom, y top[, squareness])."""
        rings = []
        for s in secs:
            z, w, y0, y1 = s[:4]; e = 2 / (s[4] if len(s) > 4 else p); xo = s[5] if len(s) > 5 else 0
            yc, hh = (y0 + y1) / 2, (y1 - y0) / 2; ring = []
            for a in np.linspace(0, math.tau, n, endpoint=False):
                ca, sa = math.cos(a), math.sin(a)
                ring.append((xo + w * math.copysign(abs(ca) ** e, ca), yc + hh * math.copysign(abs(sa) ** e, sa), z))
            rings.append(ring)
        return self.loft(mat, rings, **k)

    def cut(self, ob, cutter):
        """Boolean difference; the cutter object is consumed."""
        lst = self.parts[self.cur]; lst[:] = [x for x in lst if x[0] is not cutter]
        b = ob.modifiers.new('cut', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = cutter; b.solver = 'EXACT'
        cutter.hide_render = True; cutter.hide_viewport = True
        self.trash = getattr(self, 'trash', []) + [cutter]
        return ob

    def bevel(self, ob, w=.015, seg=2):
        b = ob.modifiers.new('b2', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); b.harden_normals = True
        return ob

    # ---- export
    def gather(self):
        dg = bpy.context.evaluated_depsgraph_get(); out = {}
        for pn, lst in self.parts.items():
            V, N, A, T = [], [], [], []; o = 0
            for ob, mat in lst:
                ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
                nt = len(me.loop_triangles)
                if not nt: ev.to_mesh_clear(); continue
                co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
                cn = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
                tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl)
                tv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
                key = np.hstack([tv[:, None], np.round(cn[tl] * 60)]).astype('i4')
                _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
                V.append(co[tv[idx]]); N.append(cn[tl[idx]]); T.append(inv.reshape(-1, 3) + o); o += len(idx)
                A += [mat] * len(idx)
                ev.to_mesh_clear()
            if V: out[pn] = (np.concatenate(V).astype(float), np.concatenate(N).astype(float), A, np.concatenate(T))
        return out

    def clear(self):
        for lst in self.parts.values():
            for ob, _ in lst: bpy.data.objects.remove(ob)
        for ob in getattr(self, 'trash', []): bpy.data.objects.remove(ob)
        for me in list(bpy.data.meshes):
            if me.users == 0: bpy.data.meshes.remove(me)


def occlusion(G, dist, ground=True, rays=20):
    allV, allT, o = [], [], 0
    for V, N, A, T in G.values(): allV.append(V); allT.append(T + o); o += len(V)
    allV = np.concatenate(allV); allT = np.concatenate(allT)
    bvh = BVHTree.FromPolygons(allV.tolist(), allT.tolist())
    i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays * .95); th = i * 2.39996
    D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    res = {}
    for pn, (V, N, A, T) in G.items():
        ao = np.ones(len(V)); cache = {}
        for k in range(len(V)):
            key = (round(V[k, 0], 2), round(V[k, 1], 2), round(V[k, 2], 2), round(N[k, 0], 1), round(N[k, 1], 1), round(N[k, 2], 1))
            if key in cache: ao[k] = cache[key]; continue
            n = N[k]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
            W = D[:, :1] * t + D[:, 1:2] * b + D[:, 2:] * n
            org = Vector(V[k] + n * dist * .01); occ = 0.
            for d in W:
                h = bvh.ray_cast(org, Vector(d), dist)
                if h[0] is not None: occ += 1 - h[3] / dist * .7
                elif ground and d[1] < -.05 and V[k, 1] / -d[1] < dist * 1.5: occ += .6
            ao[k] = cache[key] = 1 - occ / rays
        res[pn] = ao
    return res


class Pack:
    def __init__(self, **meta): self.meta = meta; self.blobs = []; self.off = 0
    def add(self, a, dt):
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<')); b = a.tobytes(); r = [self.off, a.size]
        pad = (-len(b)) % 4; self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad; return r
    def save(self, path):
        h = json.dumps(self.meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        z = zlib.compress(b'SNC1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs), 9); open(path, 'wb').write(z); return len(z)


def export(models, path):
    pk = Pack(models={}); names = list(MAT); pk.meta['mats'] = [[*rgb(MAT[n][0]), *MAT[n][1:]] for n in names]
    for m in models:
        G = m.gather()
        allV = np.concatenate([g[0] for g in G.values()]); lo, hi = allV.min(0), allV.max(0)
        size = float(np.linalg.norm(hi - lo))
        ao = occlusion(G, size * .18 * m.ao, ground=lo[1] > -.05 * size and m.ao > 0) if m.ao > 0 else {k: np.ones(len(g[0])) for k, g in G.items()}
        rec = {'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist(), 'parts': {}, 'marks': m.marks}; tris = 0
        for pn, (V, N, A, T) in G.items():
            q = np.round((V - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(int)
            rec['parts'][pn] = {'piv': [round(x, 4) for x in m.piv[pn]], 'nv': len(V),
                                'p': pk.add(np.diff(q, axis=0, prepend=np.zeros((1, 3), int)).T.astype(np.uint16), 'u2'),
                                'n': pk.add(np.round(N * 127), 'i1'), 'm': pk.add([names.index(a) for a in A], 'u1'),
                                'o': pk.add(np.round(np.clip(ao[pn], 0, 1) * 255), 'u1'),
                                'i': pk.add(T, 'u2' if len(V) < 65536 else 'u4')}
            tris += len(T)
        pk.meta['models'][m.name] = rec; m.clear()
        print(f'{m.name}: {tris} tris', flush=True)
    print(path, pk.save(path) // 1024, 'KB')
