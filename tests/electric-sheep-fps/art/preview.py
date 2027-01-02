# Renders finished models to a contact sheet for review.
# PREVIEW=/tmp/out.png blender -b --python models.py -- sheep horse
import bpy, math, os
import numpy as np
from mathutils import Vector

def preview(models, out, views=((0.8, 0.35, 1.0), (1, 0.1, 0.05)), size=360):
    tiles = []
    for m in models:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        P = m['P'][:, [0, 2, 1]] * np.array([1, -1, 1]); N = m['N'][:, [0, 2, 1]] * np.array([1, -1, 1])
        me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], m['I'].reshape(-1, 3).tolist()); me.update()
        ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[m['C'], np.ones(len(P))].astype(np.float32).ravel())
        ea = me.color_attributes.new('e', 'FLOAT_COLOR', 'POINT'); E = m['E']; ea.data.foreach_set('color', np.c_[np.minimum(E[:, 0] / 10, 1), E[:, 1], E[:, 2], np.ones(len(P))].astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(N.tolist())
        mat = bpy.data.materials.new('x'); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']
        a1 = nt.nodes.new('ShaderNodeVertexColor'); a1.layer_name = 'c'; a2 = nt.nodes.new('ShaderNodeVertexColor'); a2.layer_name = 'e'
        sp = nt.nodes.new('ShaderNodeSeparateColor'); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 4
        L = nt.links.new
        L(a1.outputs[0], b.inputs['Base Color']); L(a1.outputs[0], b.inputs['Emission Color']); L(a2.outputs[0], sp.inputs[0])
        L(sp.outputs[0], mu.inputs[0]); L(mu.outputs[0], b.inputs['Emission Strength']); L(sp.outputs[1], b.inputs['Roughness']); L(sp.outputs[2], b.inputs['Metallic'])
        me.materials.append(mat)
        ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
        lo, hi = P.min(0), P.max(0); c = Vector(((lo + hi) / 2).tolist()); R = float(np.linalg.norm(hi - lo)) / 2
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.data.angle = .3; sun.rotation_euler = (0.8, 0, 0.5); sc.collection.objects.link(sun)
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
        cam.data.type = 'ORTHO'; cam.data.ortho_scale = R * 1.9; cam.data.clip_start = R * .01; cam.data.clip_end = R * 10
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.render.resolution_x = sc.render.resolution_y = size
        sc.view_settings.view_transform = 'Standard'
        for v in views:
            d = Vector((v[0], -v[2], v[1])).normalized(); cam.location = c + d * R * 4
            cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            f = f'/tmp/_pv{len(tiles)}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True)
            im = bpy.data.images.load(f); tiles.append(np.array(im.pixels[:], np.float32).reshape(size, size, 4))
    cols = min(4, len(tiles)); rows = math.ceil(len(tiles) / cols)
    S = np.zeros((rows * size, cols * size, 4), np.float32); S[..., 3] = 1
    for i, t in enumerate(tiles):
        r, c = rows - 1 - i // cols, i % cols; S[r * size:(r + 1) * size, c * size:(c + 1) * size] = t
    im = bpy.data.images.new('o', cols * size, rows * size); im.pixels = S.ravel().tolist(); im.filepath_raw = out; im.file_format = 'PNG'; im.save()
