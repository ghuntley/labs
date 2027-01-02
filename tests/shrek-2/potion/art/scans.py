"""Brings scanned props (scanlist.py) into the modelling kit. Runs inside Blender.

  pieces('rock_moss_set_01')            -> list of piece names
  scan(m, 'tree_stump_01', x, y, z, size=1.5, ry=30)
  dims('tree_stump_01')                 -> (w, h, d) of the source in metres
Pieces stand on y=0 centred on x,z, in game coordinates.
"""
import bpy, bmesh, os, json, math, glob
import numpy as np
from mathutils import Matrix, Vector
from scanlist import ATLASES

SRC = os.environ.get('POT_SRC', '/tmp/src')
CACHE = f'{SRC}/scancache'
WHERE = {s: a for a, E in ATLASES.items() for s in E}
_mem = {}


def subcells(cell, n):
    x, y, s = cell
    if n == 1: return [(x, y, s, s)]
    k = 2 if n <= 4 else 3 if n <= 9 else 4
    return [(x + (i % k) * s / k, y + (i // k) * s / k, s / k, s / k) for i in range(n)]


def _load(src, tris=None):
    o = ATLASES[WHERE[src]][src]; tris = tris or o.get('tris', 1500)
    key = f'{src}_{tris}'
    if key in _mem: return _mem[key]
    path = f'{CACHE}/{key}.npz'
    if os.path.exists(path):
        z = np.load(path, allow_pickle=True); _mem[key] = z['d'].item(); return _mem[key]
    g = json.load(open(f'{SRC}/phm/{src}/{src}.gltf'))
    names = [m.get('name', '') for m in g.get('materials', [])]
    if o.get('mats'): names = [n for n in names if n in o['mats']]
    cells = dict(zip(names, subcells(o['cell'], len(names))))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/phm/{src}/{src}.gltf')
    objs = [ob for ob in bpy.data.objects if ob not in before]
    out = {}
    meshes = [ob for ob in objs if ob.type == 'MESH']
    if o.get('join'):
        groups = {'all': meshes}
    else:
        groups = {ob.name: [ob] for ob in meshes}
    for gname, obs in groups.items():
        Ps, Ns, Us = [], [], []
        total = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in obs)
        for ob in obs:
            me = ob.data.copy(); me.transform(ob.matrix_world)
            if total > tris:
                tmp = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(tmp)
                bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
                md = tmp.modifiers.new('d', 'DECIMATE'); md.ratio = max(.002, tris / total); md.use_collapse_triangulate = True
                dg = bpy.context.evaluated_depsgraph_get(); ev = tmp.evaluated_get(dg)
                me2 = bpy.data.meshes.new_from_object(ev); bpy.data.objects.remove(tmp); me = me2
                for p in me.polygons: p.use_smooth = True
                try: me.set_sharp_from_angle(angle=math.radians(o.get('sharp', 60)))
                except Exception: pass
            me.calc_loop_triangles()
            nt = len(me.loop_triangles)
            if not nt: continue
            co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            vi = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
            li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
            mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
            nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
            uv = np.zeros(len(me.loops) * 2, np.float32)
            if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
            uv = uv.reshape(-1, 2)[li].reshape(-1, 3, 2).astype(np.float64)
            P = co[vi].reshape(-1, 3, 3).astype(np.float64); N = nr[li].reshape(-1, 3, 3).astype(np.float64)
            keep = np.zeros(nt, bool)
            for i, mat in enumerate(me.materials):
                mn = mat.name if mat else ''
                if mn not in cells: mn = next((n for n in names if mn.startswith(n)), None)
                if mn is None: continue
                sel = mi == i; keep |= sel
                x, y, w, h = cells[mn]; e = .004
                q = np.clip(uv[sel], 0, 1) * (1 - 2 * e) + e
                uv[sel] = np.stack([(x + q[..., 0] * w) / 8, 1 - (y + (1 - q[..., 1]) * h) / 8], -1)
            # Blender Z up -> game Y up
            sw = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
            Ps.append(sw(P[keep])); Ns.append(sw(N[keep])); Us.append(uv[keep])
        if not Ps: continue
        P, N, U = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Us)
        if not len(P): continue
        if o.get('turn'):
            a = math.radians(o['turn']); c, s = math.cos(a), math.sin(a); Rm = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
            P = P @ Rm.T; N = N @ Rm.T
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        P = P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
        out[gname] = dict(P=P, N=N, UV=U, dim=hi - lo)
    for ob in objs: bpy.data.objects.remove(ob)
    os.makedirs(CACHE, exist_ok=True); np.savez(path, d=np.array(out, dtype=object))
    _mem[key] = out; return out


def pieces(src): return sorted(_load(src))


def _get(src, piece=0, tris=None):
    d = _load(src, tris); ks = sorted(d)
    if isinstance(piece, str): return d[next(k for k in ks if piece in k)]
    return d[ks[piece % len(ks)]]


def dims(src, piece=0): return tuple(_get(src, piece)['dim'])


def scan(m, src, x=0, y=0, z=0, ry=0, size=None, h=None, sc=1.0, piece=0, tint=None, rx=0, rz=0, sink=0.0, tris=None, fit=None, xf=None, shade=None, mat=None, warp=None):
    """size: longest horizontal side. h: height. fit: (w, h, d) box. sc: plain scale. sink: fraction of height buried."""
    from kit import M
    g = _get(src, piece, tris); w0, h0, d0 = g['dim']
    if fit: s = (fit[0] / w0, fit[1] / h0, fit[2] / d0); sy = s[1]
    else:
        k = size / max(w0, d0) if size else h / h0 if h else sc
        s = k; sy = k[1] if isinstance(k, (tuple, list)) else k
    m.use(mat or ATLASES[WHERE[src]][src].get('mat') or WHERE[src], tint)
    C = None
    if shade:  # darken toward the ground
        t = np.clip(g['P'][..., 1] / max(h0, 1e-4) / .5, 0, 1); C = np.repeat((shade + (1 - shade) * t)[..., None], 3, -1)
    T = xf if xf is not None else M(x, y - sink * h0 * sy, z, ry, rx, rz, s)
    if warp: return m.emit(warp((g['P'] @ np.array(T)[:3, :3].T) + np.array(T)[:3, 3]), g['N'] @ np.linalg.inv(np.array(T)[:3, :3]), g['UV'], C)
    return m.emit(g['P'], g['N'], g['UV'], C, T)
