"""Quick studio previews of built parts, for checking hero props.

    blender -b --python preview.py -- /tmp/art/office.raw.glb /tmp/prev chair tray:0.6,1.2,0.6 [cuff:...]

Each argument is part[:dx,dy,dz], the viewing direction in game space. Writes <out>_<part>.png.
"""
import bpy, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, out, *want = args
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
for m in bpy.data.materials:
    nt = m.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf: continue
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    if 'glow' in m.name or 'screens' in m.name:
        nt.links.new(vc.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 2
    if 'glass' in m.name: bsdf.inputs['Alpha'].default_value = 0.2
    if m.name.startswith('tx_'):
        bsdf.inputs['Roughness'].default_value = 0.6
        if any(k in m.name for k in ('brushed', 'tread', 'rope')): bsdf.inputs['Metallic'].default_value = 1; bsdf.inputs['Roughness'].default_value = 0.35
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
nt = w.node_tree; bg = nt.nodes['Background']
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
ramp.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1); ramp.color_ramp.elements[1].position = 0.6; ramp.color_ramp.elements[1].color = (0.9, 0.95, 1, 1)
e = ramp.color_ramp.elements.new(0.25); e.color = (0.15, 0.16, 0.17, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = int(os.environ.get('RES', 512))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 4; bg.inputs[1].default_value = 2.0; sun.rotation_euler = (0.7, 0.2, 0.6)
for spec in want:
    name, _, d = spec.partition(':'); d = [float(v) for v in (d or '0.8,0.5,1').split(',')]
    D = Vector((d[0], -d[2], d[1])).normalized()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in sc.objects:
        if o.type != 'MESH': continue
        on = any(o.name == n or o.name.startswith(n + '_fine') or o.name.startswith(n + '_hero') for n in name.split('+'))
        o.hide_render = not on
        if on:
            for c in o.bound_box:
                p = o.matrix_world @ Vector(c); lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
    c = (lo + hi) / 2; r = (hi - lo).length / 2
    cam.location = c + D * r * 3.3; cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_start = r * 0.05; cam.data.clip_end = r * 20
    sc.render.filepath = f'{out}_{want.index(spec)}_{name}.png'; bpy.ops.render.render(write_still=True)
