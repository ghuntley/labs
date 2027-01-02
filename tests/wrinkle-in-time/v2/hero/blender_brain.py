"""Turns the sculpt from brain.py into a Blender source, a baked game mesh and preview renders.

    blender -b -P tests/wrinkle-in-time/v2/hero/blender_brain.py -- /tmp/hero/it [--preview-only] [--tris 40000] [--tex 2048]

Writes it.blend, it.glb (game mesh with baked maps), it_a.png, it_n.png, it_m.png (occlusion, roughness, glow mask)
and preview.jpg.
"""
import bpy, sys, os, math, argparse
import numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--preview-only', action='store_true')
ap.add_argument('--tris', type=int, default=40000); ap.add_argument('--tex', type=int, default=2048)
o = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
P = lambda f: os.path.join(o.dir, f)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'
to_b = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)

D = np.load(P('it.npz')); v, t = to_b(D['pos']), D['tri']
me = bpy.data.meshes.new('it_high')
me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel())
me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.ravel())
me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(len(t), dtype=np.int32) * 3)
me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[D['col'], np.ones(len(v))].astype(np.float32).ravel())
# r occlusion, g roughness (wetter in the folds), b where the inner glow shows
mask = np.c_[D['ao'], 0.22 + 0.25 * D['fold'], np.clip(1 - D['fold'] * 1.6, 0, 1) ** 2, np.ones(len(v))]
ma = me.color_attributes.new('mask', 'FLOAT_COLOR', 'POINT'); ma.data.foreach_set('color', mask.astype(np.float32).ravel())
me.uv_layers.new(name='uv').data.foreach_set('uv', D['uv'].ravel())
high = bpy.data.objects.new('it_high', me); sc.collection.objects.link(high)


def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; return m, nt, nt.nodes['Principled BSDF']


def flesh(b):
    b.inputs['Subsurface Weight'].default_value = 1.0
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.25)
    b.inputs['Subsurface Scale'].default_value = 0.06
    b.inputs['Coat Weight'].default_value = 0.5; b.inputs['Coat Roughness'].default_value = 0.18
    b.inputs['Roughness'].default_value = 0.38


m, nt, b = nodes('flesh_high'); flesh(b)
attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'col'; nt.links.new(attr.outputs[0], b.inputs['Base Color'])
mk = nt.nodes.new('ShaderNodeVertexColor'); mk.layer_name = 'mask'
me.materials.append(m)


def select(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def image(name, data=False):
    im = bpy.data.images.new(name, o.tex, o.tex, alpha=False, float_buffer=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    return im


target = high
if not o.preview_only:
    low = high.copy(); low.data = me.copy(); low.name = low.data.name = 'it'; sc.collection.objects.link(low)
    low.data.materials.clear()
    for a in ('col', 'mask'): low.data.color_attributes.remove(low.data.color_attributes[a])
    mod = low.modifiers.new('d', 'DECIMATE'); mod.ratio = o.tris / len(t)
    select(low); bpy.ops.object.modifier_apply(modifier='d')
    lm, lnt, lb = nodes('it_flesh'); flesh(lb); low.data.materials.append(lm)
    tn = lnt.nodes.new('ShaderNodeTexImage'); lnt.nodes.active = tn
    bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.04; bk.max_ray_distance = 0.12; bk.margin = 8
    select(high, low)
    out = nt.nodes['Material Output']; em = nt.nodes.new('ShaderNodeEmission')

    def bake(name, kind, data=False, samples=4, emit=None):
        im = image(name, data); tn.image = im; sc.cycles.samples = samples
        if emit is not None: nt.links.new(emit, em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
        bpy.ops.object.bake(type=kind)
        nt.links.new(b.outputs[0], out.inputs[0])
        return im

    A = bake('it_a', 'EMIT', emit=attr.outputs[0])
    N = bake('it_n', 'NORMAL', True)
    M = bake('it_m', 'EMIT', True, emit=mk.outputs[0])
    for im in (A, N, M):
        im.filepath_raw = P(im.name + '.png'); im.file_format = 'PNG'; im.save()
    tn.image = A; lnt.links.new(tn.outputs[0], lb.inputs['Base Color'])
    nn = lnt.nodes.new('ShaderNodeTexImage'); nn.image = N; nm = lnt.nodes.new('ShaderNodeNormalMap')
    lnt.links.new(nn.outputs[0], nm.inputs['Color']); lnt.links.new(nm.outputs[0], lb.inputs['Normal'])
    mm = lnt.nodes.new('ShaderNodeTexImage'); mm.image = M; sep = lnt.nodes.new('ShaderNodeSeparateColor')
    lnt.links.new(mm.outputs[0], sep.inputs[0]); lnt.links.new(sep.outputs[1], lb.inputs['Roughness'])
    lb.inputs['Emission Color'].default_value = (1.0, 0.12, 0.2, 1); lb.inputs['Emission Strength'].default_value = 0
    select(low); bpy.ops.export_scene.gltf(filepath=P('it.glb'), use_selection=True, export_format='GLB')
    mul = lnt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 0.8; mul.label = 'pulse'
    lnt.links.new(sep.outputs[2], mul.inputs[0]); lnt.links.new(mul.outputs[0], lb.inputs['Emission Strength'])
    high.hide_render = True; high.hide_set(True); target = low
    sc.cycles.samples = 48

# Studio for previews.
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.03, 0.04, 1)
c = Vector((0, 0, 0.68))


def light(loc, e, col, size=2):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = col; l.size = size
    ob = bpy.data.objects.new('l', l); sc.collection.objects.link(ob); ob.location = loc
    ob.rotation_euler = (c - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


light((3, -3, 4), 380, (1, 0.97, 0.95)); light((-4, 1, 2), 250, (0.7, 0.6, 1.0)); light((0, 4, 3), 300, (0.9, 0.9, 1))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70
sc.render.resolution_x = sc.render.resolution_y = 640; sc.render.image_settings.file_format = 'PNG'
shots = []
for i, (az, el) in enumerate([(35, 15), (90, 5), (150, 20), (0, 70)]):
    a, e = math.radians(az), math.radians(el)
    cam.location = c + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * 4.6
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = P(f'p{i}.png'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(P(f'p{i}.png')); shots.append(np.array(im.pixels[:], np.float32).reshape(640, 640, 4)); bpy.data.images.remove(im); os.remove(P(f'p{i}.png'))
sheet = np.concatenate([np.concatenate(shots[2:], 1), np.concatenate(shots[:2], 1)], 0)
im = bpy.data.images.new('sheet', 1280, 1280); im.pixels.foreach_set(sheet.ravel())
im.filepath_raw = P('preview.jpg'); im.file_format = 'JPEG'; im.save()
if not o.preview_only:
    bpy.data.images.remove(im)
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=P('it.blend'), compress=True)
