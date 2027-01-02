"""Builds the hero props in Blender and renders previews.
  blender -b --python tests/recursion/v2/hero/make.py -- <outdir> [memchair darkchair pod bigbend] [--fast] [--norender]
Writes <name>.blend and <name>.glb (modifiers applied, sockets as empties named socket_*) and preview images.
Each material keeps its plain values in the custom property `pbr`: r g b roughness metal emission."""
import bpy, sys, os, math, importlib
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import V, B, clear

args = sys.argv[sys.argv.index('--') + 1:]
out = os.path.abspath(args[0])
fast, norender = '--fast' in args, '--norender' in args
names = [a for a in args[1:] if not a.startswith('--')] or ['memchair', 'darkchair', 'pod', 'bigbend']
os.makedirs(out, exist_ok=True)

# target, distance, views (azimuth, elevation)
VIEWS = {
    'memchair': ((0, 0.72, 0.05), 3.6, [(35, 14), (100, 8), (215, 20), (20, 10, (0, 1.2, -0.5), 1.3)]),
    'darkchair': ((0, 0.72, 0.05), 3.6, [(35, 14), (215, 20)]),
    'pod': ((0, 1.35, -0.2), 7.0, [(30, 10), (200, 15)]),
    'bigbend': ((0, 170, 0), 620, [(20, 5), (60, -12)]),
}


def light(kind, loc, target, energy, size=2, color=(1, 1, 1)):
    l = bpy.data.lights.new(kind, kind)
    l.energy, l.color = energy, color
    if kind == 'AREA':
        l.size = size
    o = bpy.data.objects.new(kind, l)
    bpy.context.scene.collection.objects.link(o)
    o.location = B(loc)
    o.rotation_euler = (V(B(target)) - V(B(loc))).to_track_quat('-Z', 'Y').to_euler()
    return o


def studio(name, target, dist):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    if name == 'bigbend':
        bg.inputs[0].default_value = (0.35, 0.45, 0.65, 1)
        bg.inputs[1].default_value = 0.8
        light('SUN', (300, 200, 200), (0, 0, 0), 3.5, color=(1, 0.9, 0.8))
        return
    bg.inputs[0].default_value = (0.5, 0.55, 0.62, 1)
    bg.inputs[1].default_value = 0.35
    k = dist / 3.6
    t = V(target)
    light('AREA', t + V((2.5, 2.5, 2.0)) * k, t, 350 * k * k, 2.5 * k, (1, 0.95, 0.9))
    light('AREA', t + V((-3, 1.2, 1.0)) * k, t, 120 * k * k, 3 * k, (0.85, 0.9, 1))
    light('AREA', t + V((-1, 2.5, -3)) * k, t, 300 * k * k, 2 * k)
    f = lib.Part('floor').use(lib.mat('floor', '#55585c', 0.45))
    f.box((0, -0.05, 0), (60, 0.1, 60))
    f.build()


def render(name):
    target, dist, views = VIEWS[name]
    sc = bpy.context.scene
    studio(name, target, dist)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 16 if fast else 64
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = (640, 480) if fast else (1200, 900)
    if name == 'bigbend':
        sc.render.resolution_x, sc.render.resolution_y = sc.render.resolution_y * 3 // 4, sc.render.resolution_x
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens, cam.data.clip_end, cam.data.clip_start = 50, 5000, 0.05
    sc.collection.objects.link(cam)
    sc.camera = cam
    for i, v in enumerate(views):
        az, el = math.radians(v[0]), math.radians(v[1])
        t, d = (V(v[2]), v[3]) if len(v) > 2 else (V(target), dist)
        p = t + V((math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el))) * d
        cam.location = B(p)
        cam.rotation_euler = (V(B(t)) - V(B(p))).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{out}/{name}-{i}.png'
        bpy.ops.render.render(write_still=True)


for name in names:
    clear()
    lib.MATS.clear()
    if name in ('memchair', 'darkchair'):
        importlib.import_module('chair').build(name == 'darkchair')
    else:
        importlib.import_module(name).build()
    dg = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            me = o.evaluated_get(dg).to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            o.evaluated_get(dg).to_mesh_clear()
    print(f'HERO {name}: {tris} triangles')
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/{name}.blend', compress=True)
    # glTF cannot carry the procedural nodes
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF')
        for s in ('Roughness', 'Normal'):
            for l in list(b.inputs[s].links):
                m.node_tree.links.remove(l)
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb', export_apply=True, export_extras=True, export_yup=True)
    if not norender:
        bpy.ops.wm.open_mainfile(filepath=f'{out}/{name}.blend')
        lib.MATS.clear()
        render(name)
