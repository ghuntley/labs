# The Blender side of model.py. Runs inside `blender -b`.
import sys, os, struct, pickle, math, traceback
import bpy, bmesh
import numpy as np

def reset():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
    for c in list(bpy.data.curves): bpy.data.curves.remove(c)
    for t in list(bpy.data.textures): bpy.data.textures.remove(t)

def tob(P): P = np.asarray(P, np.float32); return np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)   # game (y up) -> blender (z up)
def tog(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)

def obj(mesh, name='o', dissolve=True):
    V, F = mesh; me = bpy.data.meshes.new(name); me.from_pydata(tob(V).tolist(), [], np.asarray(F).tolist()); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if dissolve: bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def out(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
    V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V)
    F = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F)
    M = np.array(o.matrix_world, np.float32); V = V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    e.to_mesh_clear(); return tog(V), F.reshape(-1, 3)

def mods(mesh, mods, dissolve=True):
    reset(); o = obj(mesh, dissolve=dissolve)
    for i, md in enumerate(mods):
        k = md[0]
        if k == 'bevel':
            m = o.modifiers.new('m', 'BEVEL'); m.width = md[1]; m.segments = md[2] if len(md) > 2 else 2; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(md[3] if len(md) > 3 else 35); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC'
        elif k == 'subsurf': m = o.modifiers.new('m', 'SUBSURF'); m.levels = m.render_levels = md[1]
        elif k == 'solidify': m = o.modifiers.new('m', 'SOLIDIFY'); m.thickness = md[1]; m.offset = md[2] if len(md) > 2 else -1
        elif k == 'remesh': m = o.modifiers.new('m', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = md[1]
        elif k == 'decimate': m = o.modifiers.new('m', 'DECIMATE'); m.ratio = md[1]
        elif k == 'smooth': m = o.modifiers.new('m', 'SMOOTH'); m.iterations = md[1]; m.factor = 0.5
        elif k == 'wire': m = o.modifiers.new('m', 'WIREFRAME'); m.thickness = md[1]
        elif k == 'displace':
            t = bpy.data.textures.new('t', 'CLOUDS'); t.noise_scale = md[2]; t.noise_depth = 3
            m = o.modifiers.new('m', 'DISPLACE'); m.texture = t; m.strength = md[1]; m.texture_coords = 'GLOBAL'
        elif k == 'bool':
            c = obj(md[2], f'c{i}'); c.hide_render = True
            m = o.modifiers.new('m', 'BOOLEAN'); m.operation = md[1]; m.object = c; m.solver = 'EXACT'
        elif k == 'array':
            m = o.modifiers.new('m', 'ARRAY'); m.count = md[1]; m.use_relative_offset = False; m.use_constant_offset = True; x, y, z = md[2]; m.constant_offset_displace = (x, -z, y)
        elif k == 'cast': m = o.modifiers.new('m', 'CAST'); m.factor = md[1]
        elif k == 'screw': m = o.modifiers.new('m', 'SIMPLE_DEFORM'); m.deform_method = 'TWIST'; m.angle = md[1]; m.deform_axis = 'Z'
        elif k == 'bend': m = o.modifiers.new('m', 'SIMPLE_DEFORM'); m.deform_method = 'BEND'; m.angle = md[1]; m.deform_axis = md[2] if len(md) > 2 else 'Z'
        elif k == 'tris': m = o.modifiers.new('m', 'TRIANGULATE')
        else: raise ValueError(k)
    r = out(o); reset(); return r

def cloth(P, cols, frames=60, mass=0.3, stiff=5.0, shrink=0.0, pins=None, bend=0.5, wind=None, quality=6, selfcol=False, gap=0.008, pressure=0.0, closed=None):
    reset(); sc = bpy.context.scene; nv, nu = P.shape[:2]
    V = tob(P.reshape(-1, 3)); F = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    me = bpy.data.meshes.new('cloth'); me.from_pydata(V.tolist(), [], F); me.update()
    o = bpy.data.objects.new('cloth', me); sc.collection.objects.link(o)
    for c in cols:
        co = obj(c, 'col'); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = gap; co.collision.cloth_friction = 10
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings
    s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff * 3; s.shear_stiffness = stiff; s.bending_stiffness = bend * stiff / 5
    s.shrink_min = shrink; s.air_damping = 1.5
    m.collision_settings.distance_min = gap; m.collision_settings.use_self_collision = selfcol; m.collision_settings.collision_quality = 3
    if selfcol: m.collision_settings.self_distance_min = gap
    if pins is not None:
        g = o.vertex_groups.new(name='pin')
        for i, w in enumerate(pins):
            if w > 0: g.add([i], float(w), 'REPLACE')
        s.vertex_group_mass = 'pin'
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me2 = e.to_mesh()
    R = np.zeros(len(me2.vertices) * 3, np.float32); me2.vertices.foreach_get('co', R); e.to_mesh_clear()
    sc.frame_set(1); reset(); return tog(R.reshape(-1, 3))

def text(s, font, size=1.0, depth=0.1, bev=0.01):
    reset(); cu = bpy.data.curves.new('t', 'FONT'); cu.body = s
    if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
    cu.size = size; cu.extrude = depth / 2; cu.bevel_depth = bev; cu.bevel_resolution = 1; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 4
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
    V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); F = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F)
    e.to_mesh_clear(); reset(); return V.reshape(-1, 3), F.reshape(-1, 3)   # text lies in xy facing +z already

def inflate(V, F, pressure=5.0, frames=30, shrink=0.0, stiff=15.0, cols=(), gravity=1.0):
    """Closed mesh blown up with cloth pressure: cushions, sacks, padded panels."""
    reset(); sc = bpy.context.scene
    me = bpy.data.meshes.new('c'); me.from_pydata(tob(V).tolist(), [], np.asarray(F).tolist()); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('c', me); sc.collection.objects.link(o)
    for c in cols:
        co = obj(c, 'col'); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = 0.005
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings
    s.quality = 8; s.mass = 0.3; s.tension_stiffness = s.compression_stiffness = stiff; s.use_pressure = True; s.uniform_pressure_force = pressure
    s.shrink_min = shrink; s.effector_weights.gravity = gravity; s.air_damping = 2
    m.collision_settings.distance_min = 0.005
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me2 = e.to_mesh()
    R = np.zeros(len(me2.vertices) * 3, np.float32); me2.vertices.foreach_get('co', R); e.to_mesh_clear()
    sc.frame_set(1); reset(); return tog(R.reshape(-1, 3))

OPS = dict(mods=mods, cloth=cloth, text=text, inflate=inflate)

if __name__ == '__main__':
    a, b = sys.argv[sys.argv.index('--') + 1:][:2]; fi = open(a, 'rb'); fo = open(b, 'wb')
    while True:
        h = fi.read(8)
        if len(h) < 8: break
        op, k = pickle.loads(fi.read(struct.unpack('<Q', h)[0]))
        try: r = (True, OPS[op](**k))
        except Exception: r = (False, traceback.format_exc())
        d = pickle.dumps(r); fo.write(struct.pack('<Q', len(d)) + d); fo.flush()
