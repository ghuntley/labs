"""Brings geometry made in Blender into the kit.

Inside a set or prop script (which runs in Blender):
    import bridge
    bridge.add(m, obj, 'wood', '#7a5a44')      # any bpy object, modifiers applied, Blender Z-up -> game Y-up
    bridge.add(m, obj, {'Body': ('carpaint', '#6a7a50'), 'Trim': ('chrome', None)})   # per material slot
    bridge.scan(m, 'early_lamp')               # a model imported with extkit.models()

Blender's -Y (front view) becomes the game's +Z, so model things facing the front view.
`blender -b --python bridge.py -- DIR` is the importer extkit.models() runs."""
import os, sys, json, glob
import numpy as np

SRC = os.environ.get('BL_SRC', '/tmp/bl/src')
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])


def extract(obj):
    """[(material index, v, n, uv, t)] of an evaluated object in game space."""
    import bpy
    dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh()
    me.calc_loop_triangles(); nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    if not nt: ev.to_mesh_clear(); return []
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    M = np.array(obj.matrix_world); co = (co @ M[:3, :3].T + M[:3, 3]) @ C.T
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    uv = np.zeros(nl * 2)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    nr = np.empty(nl * 3); me.corner_normals.foreach_get('vector', nr)
    nr = nr.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]) @ C.T; nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    flip = np.linalg.det(M[:3, :3]) < 0; out = []
    tl, tv = tl.reshape(-1, 3), tv.reshape(-1, 3)
    for k in np.unique(mi):
        a, b = tl[mi == k].ravel(), tv[mi == k].ravel()
        key = np.c_[b, np.round(uv[a] * 4096), np.round(nr[a] * 16)]
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        t = inv.reshape(-1, 3)
        out.append((int(k), co[b[first]], nr[a[first]], uv[a[first]], t[:, ::-1] if flip else t))
    ev.to_mesh_clear(); return out


def add(m, obj, mat=None, tint=None, uv=False):
    """Adds a bpy object (or a list) to kit mesh `m`. mat: a surface name, or {slot name: (surface, tint)}.
    uv=True keeps the object's own UVs (for tile=0 surfaces); otherwise they are box-mapped."""
    for o in (obj if isinstance(obj, (list, tuple)) else [obj]):
        for k, v, n, u, t in extract(o):
            s, c = mat or m.mat, tint
            if isinstance(mat, dict):
                slot = o.material_slots[k].material.name if k < len(o.material_slots) and o.material_slots[k].material else ''
                s = mat.get(slot, mat.get('*', 'matte')); s, c = (s, None) if isinstance(s, str) else s
            with m.use(s, c): m.add(v, t, n, u if uv else None)
    return m


def clear():
    """Empties the Blender scene between models."""
    import bpy
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
        for d in list(coll):
            if not d.users: coll.remove(d)


def scan(m, name, tint=None):
    """Adds a Poly Haven model prepared by extkit.models(). It stands on the origin."""
    for f in glob.glob(f'{SRC}/models/*/atlas.json'):
        A = json.load(open(f))
        if f'{name}.0' not in A: continue
        d = np.load(os.path.join(os.path.dirname(f), name + '.npz')); owner = os.path.basename(os.path.dirname(f))
        for i in range(int(d['count'])):
            x, y, s = A[f'{name}.{i}']
            with m.use(f'{owner}_scan', tint): m.add(d[f'v{i}'], d[f't{i}'], d[f'n{i}'], np.clip(d[f'uv{i}'], 0, 1) * s + [x, y])
        return m
    raise KeyError(f'{name}: run extkit.models() first')


def _import(out):
    import bpy, bmesh
    for name, (a, target, *pick) in json.load(open(f'{out}/table.json')).items():
        dst = f'{out}/{name}.npz'; sig = f'{a}:{target}:{pick}'
        if os.path.exists(dst) and str(np.load(dst)['sig']) == sig: continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        path = f'{SRC}/phm/{a}/{a}.gltf'; J = json.load(open(path)); bpy.ops.import_scene.gltf(filepath=path)
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and (not pick or pick[0] in o.name)]
        for o in bpy.context.scene.objects: o.select_set(o in objs)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; me = o.data
        bm = bmesh.new(); bm.from_mesh(me)
        drop = [i for i, mt in enumerate(me.materials) if mt and ('glass' in mt.name.lower() or 'bulb' in mt.name.lower())]
        if len(drop) < len(me.materials): bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in drop], context='FACES')
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
        me.calc_loop_triangles(); n0 = len(me.loop_triangles)
        if n0 > target:
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = target / n0; bpy.ops.object.modifier_apply(modifier='d')
        parts = extract(o); allv = np.concatenate([p[1] for p in parts]); lo, hi = allv.min(0), allv.max(0)
        off = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
        def img(ref): return f"{SRC}/phm/{a}/" + J['images'][J['textures'][ref['index']]['source']]['uri'] if ref else ''
        R = dict(count=len(parts), sig=sig)
        for i, (k, v, n, u, t) in enumerate(parts):
            mn = o.data.materials[k].name if k < len(o.data.materials) and o.data.materials[k] else ''
            mt = next((q for q in J['materials'] if q.get('name') == mn), J['materials'][0]); p = mt.get('pbrMetallicRoughness', {})
            base = p.get('baseColorFactor', [1, 1, 1, 1])[:3] + [p.get('roughnessFactor', 1.), p.get('metallicFactor', 1.)]
            R.update({f'v{i}': v - off, f'n{i}': n, f'uv{i}': u, f't{i}': t, f'diff{i}': img(p.get('baseColorTexture')), f'nor{i}': img(mt.get('normalTexture')),
                      f'arm{i}': img(p.get('metallicRoughnessTexture')), f'base{i}': np.array(base)})
        np.savez(dst, **R); print('model', name, n0, '->', sum(len(p[4]) for p in parts), flush=True)


if __name__ == '__main__' and '--' in sys.argv: _import(sys.argv[sys.argv.index('--') + 1])
