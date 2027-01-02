"""Place the scanned props of scanprops.py inside a build."""
import numpy as np
from kit import *
import scanprops as SP


def simplify(V, N, U, I, tris):
    """Decimate one part, keeping its UVs."""
    me = bpy.data.meshes.new('sp'); me.from_pydata(V.tolist(), [], I.tolist()); me.update()
    lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', U[I.reshape(-1)].reshape(-1).tolist())
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('sp', me); bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(I)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = ev.to_mesh(); m.calc_loop_triangles()
    nl = len(m.loops); co = np.zeros(len(m.vertices) * 3); m.vertices.foreach_get('co', co)
    vi = np.zeros(nl, np.int32); m.loops.foreach_get('vertex_index', vi)
    uv = np.zeros(nl * 2); m.uv_layers[0].data.foreach_get('uv', uv)
    nr = np.zeros(nl * 3); m.corner_normals.foreach_get('vector', nr)
    t = np.zeros(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('loops', t)
    key = np.column_stack([vi, np.round(uv.reshape(-1, 2) * 4096), np.round(nr.reshape(-1, 3) * 20)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    out = (co.reshape(-1, 3)[vi[first]], nr.reshape(-1, 3)[first], uv.reshape(-1, 2)[first], inv.reshape(-1)[t].reshape(-1, 3))
    ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return out


class Props:
    def __init__(self, k, sid, **kw):
        self.k, self.sid = k, sid; self.N, self.L = SP.SETS[sid]; self.lay = SP.layout(sid); self.cache = {}
        self.mat = mxb.mat('sp_' + sid, '#808080', 0.6); self.mat['vcol'] = 1; self.mat['fineuv'] = 1
        for a, v in kw.items(): self.mat[a] = v

    def get(self, name, tris=None):
        src, o = self.L[name]; tris = tris or o.get('tris')
        key = (name, tris)
        if key in self.cache: return self.cache[key]
        parts = [p for p in SP.read(src, o) if (name, p[0]) in self.lay]
        total = sum(len(p[4]) for p in parts); Vs, Ns, Us, Is, n0 = [], [], [], [], 0
        for mi, V, N, U, I in parts:
            if tris and total > tris * 1.1: V, N, U, I = simplify(V, N, U, I, max(60, int(len(I) * tris / total)))
            x, y, px = self.lay[(name, mi)]; e = 1.5 / px
            U = np.clip(U, e, 1 - e)
            # glTF v runs down; the kit's runs up
            u = (x + U[:, 0] * px) / self.N; v = 1 - (y + U[:, 1] * px) / self.N
            Vs.append(V); Ns.append(N); Us.append(np.column_stack([u, v])); Is.append(I + n0); n0 += len(V)
        V = np.concatenate(Vs); r = self.cache[key] = (V, np.concatenate(Ns), np.concatenate(Us), np.concatenate(Is))
        return r

    def size(self, name):
        V = self.get(name)[0]; return tuple(V.max(0) - V.min(0))

    def put(self, name, x=0, y=0, z=0, yaw=0, s=1, pitch=0, roll=0, h=None, ground=True, tone=1.0, tris=None, centre=True):
        """Stand a prop on (x, y, z), centred over it. `h` scales it to that height."""
        V, N, U, I = self.get(name, tris)
        lo, hi = V.min(0), V.max(0)
        if h: s = h / (hi[1] - lo[1])
        off = np.array([(lo[0] + hi[0]) / 2 if centre else 0, lo[1] if ground else 0, (lo[2] + hi[2]) / 2 if centre else 0])
        c = tone if isinstance(tone, tuple) else (tone, tone, tone)
        with self.k.at(x, y, z, yaw, pitch, roll, s):
            self.k.add(self.mat, (V - off).tolist(), I.tolist(), True, [tuple(q) for q in U.tolist()], nrm=N.tolist(), col=[c] * len(V))
        return s
