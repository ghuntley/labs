# blender -b --python impostors.py -- <cache> <work> [asset...]
# Renders scanned CC0 plants to softly lit cut-out cards.
import bpy, sys, os, glob, math, json, random
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
cache, work = args[:2]; only = args[2:]
os.makedirs(work, exist_ok=True)
# asset: [(card, node filter, views, px, cluster)]
JOBS = {
    'island_tree_02': [('treeA', '', 2, 768, 0)],
    'tree_small_02': [('treeB', '', 2, 768, 0)],
    'fir_sapling_medium': [('firA', '_a_', 1, 768, 0), ('firB', '_b_', 1, 768, 0), ('firC', '_c_', 1, 768, 0)],
    'searsia_lucida': [('bushA', '_a_', 1, 512, 0), ('bushB', '_b_', 1, 512, 0)],
    'fern_02': [('fern', '', 1, 512, 5)],
    'grass_medium_01': [('grassA', 'tall', 1, 512, 14), ('grassB', 'large', 1, 512, 12), ('grassC', 'mid', 1, 512, 16)],
}
meta_p = f'{work}/cards.json'
meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}

for asset, jobs in JOBS.items():
    if only and asset not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3; sc.cycles.transparent_max_bounces = 24
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.color_mode = 'RGBA'
    bpy.ops.import_scene.gltf(filepath=glob.glob(f'{cache}/ph/{asset}/*.gltf')[0])
    for m in bpy.data.materials:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b:
            b.inputs['Specular IOR Level'].default_value = 0.2
            for l in list(b.inputs['Metallic'].links): m.node_tree.links.remove(l)
            b.inputs['Metallic'].default_value = 0
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.3
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 1.6; sun.data.angle = 0.5
    sun.rotation_euler = (0.5, 0.2, 0.4); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.clip_end = 500
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for card, flt, views, px, cluster in jobs:
        src = [o for o in meshes if flt in o.name]
        for o in meshes: o.hide_render = True
        shown = []
        rnd = random.Random(card)
        if cluster:
            h = max(o.dimensions.z for o in src)
            for i in range(cluster):
                s = rnd.choice(src); c = s.copy(); sc.collection.objects.link(c); c.hide_render = False
                u = (i / (cluster - 1) - 0.5) * 2
                c.location = (u * h * 0.9 + rnd.uniform(-.1, .1) * h, rnd.uniform(-.3, .3) * h, 0)
                c.rotation_euler = (0, 0, rnd.uniform(0, 6.28)); k = rnd.uniform(0.8, 1.15) * (1 - 0.35 * abs(u)); c.scale = (k, k, k)
                shown.append(c)
        else:
            for o in src: o.hide_render = False; o.location = (0, 0, 0); shown.append(o)
        bpy.context.view_layer.update()
        for v in range(views):
            ang = v * math.pi / 2
            d = Vector((math.sin(ang), -math.cos(ang), 0)); right = Vector((math.cos(ang), math.sin(ang), 0))
            pts = [o.matrix_world @ Vector(c) for o in shown for c in o.bound_box]
            xs = [p.dot(right) for p in pts]; zs = [p.z for p in pts]
            half = max(abs(min(xs)), abs(max(xs))); z0, z1 = max(min(zs), -0.05) if not cluster else 0, max(zs)
            z0 = min(z0, 0) if min(zs) > -0.5 else min(zs)
            W, H = half * 2, z1 - z0
            if W > H: sc.render.resolution_x, sc.render.resolution_y = px, max(64, int(px * H / W))
            else: sc.render.resolution_x, sc.render.resolution_y = max(64, int(px * W / H)), px
            cam.data.ortho_scale = max(W, H)
            cam.location = d * 100 + Vector((0, 0, (z0 + z1) / 2)); cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            name = card + (str(v) if views > 1 else '')
            sc.render.filepath = f'{work}/{name}.png'; bpy.ops.render.render(write_still=True)
            meta[name] = [round(W, 3), round(H, 3)]
            print('##', name, W, H, flush=True)
        if cluster:
            for c in shown: bpy.data.objects.remove(c)
    json.dump(meta, open(meta_p, 'w'))
