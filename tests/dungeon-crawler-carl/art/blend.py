# Persistent Blender worker for the asset pipeline.
#   blender -b --factory-startup --python blend.py
# Reads one JSON job per line on stdin and answers with "@@" lines.
#   decimate: collapse-decimate a dense sculpt into a game mesh
#   decimate_uv: the same, carrying per-corner UVs
#   ao:       ray-cast ambient occlusion per vertex
import sys, json, math
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def reset():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)


def make(name, v, f):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', np.asarray(f, np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def arrays(me):
    me.calc_loop_triangles()
    v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v)
    t = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def select(obs):
    for o in bpy.context.scene.objects: o.select_set(o in obs)
    bpy.context.view_layer.objects.active = obs[0]


def decimate(job, z):
    v, f = z['v'], z['f']
    ob = make('m', v, f); select([ob])
    if job.get('smooth'):
        m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = job['smooth']
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, job['tris'] / len(f)); m.use_collapse_triangulate = True
    if job.get('sym'): m.use_symmetry = True; m.symmetry_axis = 'X'
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg); me = ev.to_mesh()
    v2, f2 = arrays(me); ev.to_mesh_clear()
    return dict(v=v2, f=f2)


def decimate_uv(job, z):
    v, f, uv = z['v'], z['f'], z['uv']
    ob = make('m', v, f); select([ob]); me = ob.data
    lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, job['tris'] / len(f)); m.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh()
    v2, f2 = arrays(me)
    loops = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', loops)
    u = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u)
    ev.to_mesh_clear()
    return dict(v=v2, f=f2, uv=u.reshape(-1, 2)[loops].reshape(-1, 3, 2))


def ao(job, z):
    v, f, n = z['v'], z['f'], z['n']
    tree = BVHTree.FromPolygons(v.tolist(), f.tolist())
    rng = np.random.default_rng(1); K = job.get('rays', 24); dist = job.get('dist', 0.2)
    D = rng.normal(size=(K * 2, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    res = np.ones(len(v), np.float32)
    eps = dist * 0.01
    for i in range(len(v)):
        nn = n[i]; o = Vector(v[i] + nn * eps); occ = tot = 0.0
        for d in D:
            c = d @ nn
            if c <= 0.05: continue
            tot += c
            hit = tree.ray_cast(o, Vector(d), dist)
            if hit[0] is not None: occ += c * (1 - hit[3] / dist)
        res[i] = 1 - occ / max(tot, 1e-6)
    return dict(ao=res)


for line in sys.stdin:
    line = line.strip()
    if not line: continue
    try:
        job = json.loads(line); reset()
        z = np.load(job['inp'])
        out = {'decimate': decimate, 'decimate_uv': decimate_uv, 'ao': ao}[job['op']](job, z)
        np.savez(job['out'], **out)
        print('@@ok', flush=True)
    except Exception as e:
        import traceback; traceback.print_exc()
        print('@@err ' + repr(e), flush=True)
