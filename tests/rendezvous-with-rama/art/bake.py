# blender -b --python bake.py -- <workdir> [samples] [room...]
# Unwraps each interior and bakes its diffuse lighting with Cycles.
# lightmap.py then denoises and encodes the result, and hdri.py the panorama taken in each room.
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
import kit, rooms

args = sys.argv[sys.argv.index('--') + 1:]
work = args[0]; samples = int(args[1]) if len(args) > 1 else 128; only = args[2:]
os.makedirs(work, exist_ok=True)
SIZE = {'bridge': 1024, 'cabin': 1024, 'cabin2': 1024, 'lab': 1024, 'council': 2048, 'lock': 1024, 'scope': 1024}

EYE = {'bridge': (0, 2.2, .5), 'cabin': (0, 1.6, 0), 'cabin2': (0, 1.6, .5), 'lab': (0, 1.7, 1.2), 'council': (0, 4.5, 6), 'lock': (0, 0, -5), 'scope': (0, 1.8, .5)}

for fn in rooms.ALL:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = fn()
    if only and m.name not in only: continue
    t0 = time.time(); size = SIZE[m.name]
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3
    sc.cycles.sample_clamp_indirect = 4
    P = m.parts['body']; bm = P['bm']
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(m.name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(m.name, me); sc.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=4.0 / size)
    bpy.ops.object.mode_set(mode='OBJECT')

    img = bpy.data.images.new('lm', size, size, alpha=True, float_buffer=True)
    for nm in P['mats']:
        c, r, mt, e, sf = kit.MATS[nm]; c = [v ** 2.2 for v in kit.rgb(c)]
        mat = bpy.data.materials.new(nm); nt = mat.node_tree; b = nt.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Metallic'].default_value = 0
        b.inputs['Specular IOR Level'].default_value = 0
        if e: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e * .5
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; nt.nodes.active = tx
        me.materials.append(mat)
    w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    for i, L in enumerate(m.lights):
        ld = bpy.data.lights.new(f'l{i}', 'POINT'); ld.energy = L['power']; ld.color = L['col']; ld.shadow_soft_size = L['size']
        lo = bpy.data.objects.new(f'l{i}', ld); lo.location = L['p']; sc.collection.objects.link(lo)
    sc.render.bake.margin = 6; sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False
    img.generated_color = (0, 0, 0, 0)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
    px = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(px)
    np.save(os.path.join(work, m.name + '.npy'), px.reshape(size, size, 4))

    nv, nl, nt_ = len(me.vertices), len(me.loops), len(me.polygons)
    co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co)
    cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn)
    uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv)
    vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
    mi = np.empty(nt_, np.int32); me.polygons.foreach_get('material_index', mi)
    part = dict(name='body', pivot=np.zeros(3, np.float32), parent=None, V=co.reshape(-1, 3)[vi].reshape(-1, 3, 3), N=cn.reshape(-1, 3, 3),
                UV=uv.reshape(-1, 3, 2), mat=[P['mats'][i] for i in mi])
    marks = dict(m.marks); marks['lights'] = [[round(v, 2) for v in L['p']] + [L['power']] + list(L['col']) for L in m.lights]
    kit.pack([(m.name, [part], marks)], os.path.join(work, m.name + '.bin'))
    print('baked', m.name, nt_, 'tris', round(time.time() - t0), 's', flush=True)

    # An HDR panorama from the middle of the room, for reflections and for lighting whoever stands in it.
    for nm, mat in zip(P['mats'], me.materials):
        c, r, mt, e, sf = kit.MATS[nm]; b = mat.node_tree.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value = max(r, .3); b.inputs['Metallic'].default_value = mt * .5; b.inputs['Specular IOR Level'].default_value = .5
    cd = bpy.data.cameras.new('pano'); cd.type = 'PANO'
    try: cd.panorama_type = 'EQUIRECTANGULAR'
    except AttributeError: cd.cycles.panorama_type = 'EQUIRECTANGULAR'
    cam = bpy.data.objects.new('pano', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = EYE.get(m.name, (0, 1.6, 0))
    # an unrotated camera looks along -z with +y overhead, as in the game
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 512, 256, 100
    sc.cycles.samples = 96; sc.cycles.use_denoising = True
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    sc.render.filepath = os.path.join(work, m.name + '.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); px = np.zeros(512 * 256 * 4, np.float32); im.pixels.foreach_get(px)
    np.save(open(os.path.join(work, m.name + '.pano'), 'wb'), px.reshape(256, 512, 4)[::-1, :, :3])
    print('panorama', m.name, round(time.time() - t0), 's', flush=True)
