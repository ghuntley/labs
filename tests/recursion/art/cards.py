# blender -b --python cards.py -- <cache dir> <out dir>
# Renders heavy CC0 trees and grass to cut-out cards under soft overcast light.
import bpy, sys, os, math, json
from mathutils import Vector
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(OUT, exist_ok=True)
info = {}
for k, views in (('tree', 2), ('tree2', 1), ('fir', 2), ('grass', 1)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{k}/{k}.gltf')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    for m in bpy.data.materials:
        nt = m.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf: continue
        for n in list(nt.nodes):
            if n.type == 'TEX_IMAGE' and '_diff_' in n.image.filepath:
                p = bpy.path.abspath(n.image.filepath).replace('_diff_', '_alpha_')
                if os.path.exists(p):
                    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p); t.image.colorspace_settings.name = 'Non-Color'
                    nt.links.new(t.outputs[0], bsdf.inputs['Alpha'])
    if k == 'fir':
        obs.sort(key=lambda o: -o.dimensions.z)
        for o in obs[2:]: bpy.data.objects.remove(o)
        obs = obs[:2]
    if k == 'grass':
        keep = [o for o in obs if 'tall' in o.name or 'large' in o.name][:4]
        for o in obs:
            if o not in keep: bpy.data.objects.remove(o)
        obs = keep
        for i, o in enumerate(obs): o.location = (i * .18 - .27, (i % 2) * .1, 0)
        bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in obs for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    c = (lo + hi) / 2; size = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) * 1.04
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 3; sc.cycles.transparent_max_bounces = 16
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 512
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5; sun.data.angle = .5
    sun.rotation_euler = (math.radians(40), 0, math.radians(30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size
    for v in range(views):
        a = v * math.pi / 2
        if k == 'fir':
            a = 0
            for i, o in enumerate(obs): o.hide_render = i != v
            o = obs[v]; pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
            lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
            c = (lo + hi) / 2; size = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) * 1.04; cam.data.ortho_scale = size
        cam.location = (c.x + math.sin(a) * size * 2, c.y - math.cos(a) * size * 2, lo.z + size / 2)
        cam.rotation_euler = (math.pi / 2, 0, a)
        sc.render.filepath = f'{OUT}/{k}{v}.png'; bpy.ops.render.render(write_still=True)
        info[f'{k}{v}'] = size
json.dump(info, open(f'{OUT}/cards.json', 'w'))
