"""blender -b --python bake.py -- <module> <work> [names...] [--preview]
Builds kit models in Blender, unwraps them and bakes geometry buffers for paint.py."""
import sys, os, math, json, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
preview = '--preview' in args
args = [a for a in args if a != '--preview']
mod = importlib.import_module(args[0]); work = args[1]
os.makedirs(work, exist_ok=True)
G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 4))
    return sc


def assemble(model):
    mats = sorted({c[1] for c in model.chunks}); parts = [p for p in model.parts if any(c[2] == p for c in model.chunks)]
    big = bmesh.new()
    lp = big.faces.layers.int.new('part'); lc = big.faces.layers.int.new('chunk')
    uvs = []
    for ci, (bm, mat, part, uv, smooth) in enumerate(model.chunks):
        uvs.append(uv)
        bmesh.ops.transform(bm, matrix=G2B, verts=bm.verts)
        lim = math.radians(smooth)
        for f in bm.faces: f.smooth = True; f.material_index = mats.index(mat)
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < lim
        a = bm.faces.layers.int.get('part') or bm.faces.layers.int.new('part')
        b = bm.faces.layers.int.get('chunk') or bm.faces.layers.int.new('chunk')
        for f in bm.faces: f[a] = parts.index(part); f[b] = ci
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); big.from_mesh(me); bpy.data.meshes.remove(me); bm.free()
    bmesh.ops.triangulate(big, faces=big.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
    me = bpy.data.meshes.new(model.name); big.to_mesh(me); big.free()
    ob = bpy.data.objects.new(model.name, me); bpy.context.scene.collection.objects.link(ob)
    return ob, mats, parts, np.array(uvs)


def arrays(me):
    nf = len(me.polygons)
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    tv = np.zeros(nf * 3, np.int32); me.polygons.foreach_get('vertices', tv)
    cn = np.zeros(nf * 9, np.float32); me.corner_normals.foreach_get('vector', cn)
    out = {'co': co.reshape(-1, 3), 'tv': tv.reshape(-1, 3), 'cn': cn.reshape(-1, 3, 3)}
    for k, src in (('mi', me.polygons), ('part', me.attributes['part'].data), ('chunk', me.attributes['chunk'].data)):
        a = np.zeros(nf, np.int32); src.foreach_get('material_index' if k == 'mi' else 'value', a); out[k] = a
    return out


def cull(ob, A, ground, loose=False):
    """Drop faces nobody can see, so they cost no texels."""
    V = A['co'][A['tv']]
    tree = BVHTree.FromPolygons(A['co'].tolist(), A['tv'].tolist())
    trees = {}
    if loose:  # optional parts never hide the body, and are only hidden by themselves and the body
        for k in np.unique(A['part']): trees[k] = BVHTree.FromPolygons(A['co'].tolist(), A['tv'][(A['part'] == k) | (A['part'] == 0)].tolist())
    ext = float(np.ptp(A['co'], 0).max()); eps = ext * 3e-4
    rng = np.random.default_rng(1); D = rng.normal(size=(64, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    fn = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); ln = np.linalg.norm(fn, axis=1)
    fn = fn / np.maximum(ln, 1e-12)[:, None]
    cen = V.mean(1); dead = []
    for i in range(len(V)):
        if ln[i] < 1e-10: dead.append(i); continue
        if loose: tree = trees[A['part'][i]]
        n = fn[i]; ds = D[D @ n > 0.2][:12]
        if ground is not None: ds = ds[ds[:, 2] > -0.3]
        ds = [Vector(n)] + [Vector(d) for d in ds]
        seen = False
        for j, p in enumerate((cen[i], cen[i] * .3 + V[i, 0] * .7, cen[i] * .3 + V[i, 1] * .7, cen[i] * .3 + V[i, 2] * .7)):
            o = Vector(p + n * eps)
            for d in (ds if j == 0 else ds[:6]):
                if tree.ray_cast(o, d, ext * 2)[0] is None: seen = True; break
            if seen: break
        if not seen: dead.append(i)
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES'); bm.to_mesh(ob.data); bm.free()


def render_preview(sc, ob, mats, name):
    from palette import PAL
    for mt in mats:
        m = bpy.data.materials.new(mt); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        c, r, me_ = PAL[mt][:3]
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me_
        ob.data.materials.append(m)
    sc.cycles.samples = 12; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.45, 0.42, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (0.8, 0.1, 0.6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_end = 1e5
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    bb = [Vector(c) for c in ob.bound_box]; c = sum(bb, Vector()) / 8; ext = max((v - c).length for v in bb)
    for i, d in enumerate(((1, -1.2, 0.5), (-1, 1.1, 0.4))):
        d = Vector(d).normalized(); cam.location = c + d * ext * 2.9; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{work}/{name}_{i}.png'; bpy.ops.render.render(write_still=True)


def run(name):
    t0 = time.time(); sc = setup()
    model = getattr(mod, name)(); cfg = model.cfg
    ob, mats, parts, uvs = assemble(model)
    print(name, 'tris', len(ob.data.polygons), flush=True)
    if preview: return render_preview(sc, ob, mats, name)
    size = cfg.get('size', 1024)
    A = arrays(ob.data)
    ext = float(np.ptp(A['co'], 0).max())
    ground = cfg.get('ground', 0.0)
    if cfg.get('cull', True): cull(ob, A, ground, cfg.get('loose', False))
    me = ob.data; A = arrays(me); nf = len(me.polygons)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.zeros(nf * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
    k = uvs[A['chunk']]
    for ci in np.unique(A['chunk'][k != 1]):
        s = A['chunk'] == ci; c = uv[s].reshape(-1, 2).mean(0); uv[s] = c + (uv[s] - c) * uvs[ci]
    me.uv_layers[0].data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=2.5 / size, shape_method='AABB' if nf > 20000 else 'CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers[0].data.foreach_get('uv', uv.ravel())
    print(name, 'kept', nf, 'unwrapped', round(time.time() - t0), flush=True)

    V = A['co'][A['tv']]
    back = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    def attr(nm, d):
        a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER'); c = np.ones((nf * 3, 4), np.float32); c[:, :3] = d.reshape(-1, 3); a.data.foreach_set('color', c.ravel())
    attr('gp', back(V) + 1000); attr('gn', back(A['cn']) + 2)
    attr('id', np.repeat(np.column_stack([A['mi'] + 1, A['part'], A['chunk'] % 4096]), 3, 0))

    mat = bpy.data.materials.new('bake'); mat.use_nodes = True; me.materials.append(mat)
    me.polygons.foreach_set('material_index', np.zeros(nf, np.int32))
    nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0])
    img = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; nt.nodes.active = tex
    sc.render.bake.margin = 0; sc.render.bake.use_clear = True
    sc.world = bpy.data.worlds.new('w')

    def grab(sock, samples=1):
        nt.links.new(sock, em.inputs[0]); sc.cycles.samples = samples
        bpy.ops.object.bake(type='EMIT')
        a = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)[..., :3].copy()

    res = {}
    for nm in ('id', 'gp', 'gn'):
        a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = nm; res[nm] = grab(a.outputs['Vector'])
    if ground is not None:
        gm = bpy.data.meshes.new('g'); e = ext * 4
        gm.from_pydata([(-e, -e, ground), (e, -e, ground), (e, e, ground), (-e, e, ground)], [], [(0, 1, 2, 3)])
        sc.collection.objects.link(bpy.data.objects.new('g', gm))
    ghost = [parts.index(g) for g in cfg.get('ghost', []) if g in parts]
    if ghost:  # alternate parts bake their occlusion off to one side
        co = A['co'].copy(); gv = np.unique(A['tv'][np.isin(A['part'], ghost)]); co[gv, 0] += ext * 1.5
        me.vertices.foreach_set('co', co.ravel()); me.update()
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 12
    dist = cfg.get('ao', ext * 0.12)
    ao.inputs['Distance'].default_value = dist; res['ao'] = grab(ao.outputs['AO'], 4)[..., 0]
    ao.inputs['Distance'].default_value = dist * 0.15; res['ao2'] = grab(ao.outputs['AO'], 3)[..., 0]
    if cfg.get('edge', True):
        geo = nt.nodes.new('ShaderNodeNewGeometry'); bv = nt.nodes.new('ShaderNodeBevel'); bv.samples = 6
        bv.inputs['Radius'].default_value = cfg.get('bevel', ext * 0.006)
        dp = nt.nodes.new('ShaderNodeVectorMath'); dp.operation = 'DOT_PRODUCT'
        nt.links.new(bv.outputs[0], dp.inputs[0]); nt.links.new(geo.outputs['True Normal'], dp.inputs[1])
        res['edge'] = grab(dp.outputs['Value'], 2)[..., 0]
    else: res['edge'] = np.ones((size, size), np.float32)
    np.savez(f'{work}/{name}.npz', V=back(V), N=back(A['cn']), UV=uv, part=A['part'], **res)
    json.dump({'mats': mats, 'parts': {p: model.parts[p] for p in parts}, 'marks': model.marks, 'cfg': cfg}, open(f'{work}/{name}.json', 'w'))
    print(name, 'baked', round(time.time() - t0), flush=True)


for n in args[2:] or mod.ALL: run(n)
