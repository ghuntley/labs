"""Contact sheet of baked models, rendered with Cycles."""
import math, bpy
import numpy as np
from mathutils import Vector


def sheet(models, path, cols=6, tint=(0.1, 0.6, 0.8), res=300):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.52, 0.56, 1)
    mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; p = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; b = nt.nodes.new('ShaderNodeVertexColor'); b.layer_name = 'x'
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(b.outputs[0], sp.inputs[0])
    nt.links.new(a.outputs[0], p.inputs['Base Color']); nt.links.new(sp.outputs[0], p.inputs['Roughness']); nt.links.new(sp.outputs[1], p.inputs['Metallic'])
    nt.links.new(a.outputs[0], p.inputs['Emission Color']); nt.links.new(sp.outputs[2], p.inputs['Emission Strength'])
    size = max(max(np.ptp(m['pos'], 0).max() for m in models), 0.1)
    rows = math.ceil(len(models) / cols); cell = size * 1.05
    for i, m in enumerate(models):
        me = bpy.data.meshes.new(m['name']); v = m['pos']; v = np.column_stack([v[:, 0], -v[:, 2], v[:, 1]])
        me.from_pydata(v.tolist(), [], m['tri'].tolist()); me.update()
        col = np.array([m['surfs'][k].c for k in m['mat']]) ** 2.2; t = np.array([m['surfs'][k].tint for k in m['mat']])[:, None]
        col = col * (1 - t) + col * np.array(tint) * t; col *= (0.4 + 0.6 * m['occ'])[:, None]
        ext = np.array([(m['surfs'][k].r, m['surfs'][k].m, m['surfs'][k].glow) for k in m['mat']])
        for nm, d in (('c', col), ('x', ext)):
            at = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.column_stack([d, np.ones(len(d))]).astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        n = m['nrm']; me.normals_split_custom_set_from_vertices(np.column_stack([n[:, 0], -n[:, 2], n[:, 1]]).tolist())
        me.materials.append(mat)
        ob = bpy.data.objects.new(m['name'], me); sc.collection.objects.link(ob)
        ob.location = ((i % cols) * cell, 0, -(i // cols) * cell * 1.1); ob.rotation_euler = (0, 0, math.radians(-35))
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.5)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; W, H = cols * cell, rows * cell * 1.1; cam.data.ortho_scale = max(W, H)
    ctr = Vector(((cols - 1) * cell / 2, 0, -(rows - 1) * cell * 1.1 / 2 + size * 0.4))
    d = Vector((0, -1, 0.35)).normalized(); cam.location = ctr + d * size * 20; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = size * 100
    sc.render.resolution_x = cols * res; sc.render.resolution_y = int(cols * res * H / W); sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
