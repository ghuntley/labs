"""Render kit geometry in Cycles: previews and baked atlases."""
import os, math
import numpy as np
import bpy
from mathutils import Vector
from kit import TILE

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2'))
GTEX = os.path.join(GAME, 'assets/gfx/tex'); OTEX = os.path.join(GAME, 'assets/arrival/tex')

# family: (texture, roughness, metal)
LOOK = {'wood': ('wood_light', .5, 0), 'darkwood': ('wood_dark', .45, 0), 'planks': ('wood_floor', .6, 0), 'boards': ('wood_worn', .8, 0), 'rough': ('wood_rough', .85, 0),
        'parquet': ('wood_parquet', .4, 0), 'plaster': ('plaster', .9, 0), 'stucco': ('stucco', .9, 0), 'damask': ('wallpaper', .7, 0), 'brocade': ('brocade', .6, 0),
        'cloth': ('velvet', .8, 0), 'fabric': ('linen', .9, 0), 'wool': ('fabric', .9, 0), 'carpet': ('carpet', .95, 0), 'leather': ('leather', .5, 0), 'marble': ('marble', .2, 0),
        'gold': ('metal', .3, 1), 'brass': ('metal', .35, 1), 'silver': ('metal', .2, 1), 'metal': ('metal', .45, .8), 'steel': ('metal', .3, 1), 'copper': ('metal', .35, 1),
        'gloss': (None, .15, 0), 'paint': (None, .5, 0), 'icing': (None, .5, 0), 'leaf': ('foliage', .7, 0), 'rug': ('@rug_c', .95, 0), 'check': ('@check_c', .3, 0),
        'brick': ('brick', .85, 0), 'ashlar': ('stone_castle', .8, 0), 'lime': ('tile_floor', .75, 0), 'roof': ('roof_tile', .7, 0), 'slate': ('roof_slate', .6, 0),
        'masonry': ('@masonry_c', .8, 0), 'setts': ('@setts_c', .7, 0), 'slabs': ('@slabs_c', .6, 0), 'scales': ('@scales_c', .6, 0), 'wicker': ('wicker', .8, 0),
        'bark': ('bark', .9, 0), 'rubble': ('stone_wall', .85, 0), 'cake': ('gingerbread', .8, 0), 'paper': ('parchment', .8, 0), 'art': ('@art_c', .6, 0), 'tile': ('tile_floor', .4, 0),
        'mirror': (None, .05, 1), 'silk': (None, .35, 0), 'thatch': ('thatch', .9, 0), 'cobble': ('cobble', .7, 0), 'flag': ('flagstone', .7, 0), 'rock': ('rock', .9, 0), 'pewter': ('metal', .38, 1), 'iron': ('metal', .6, .7), 'honed': ('marble', .55, 0), 'soot': ('brick', .9, 0), 'earth': ('plaster_rough', .9, 0), 'loam': ('forest_floor', .9, 0), 'weave': ('fabric', .9, 0), 'plush': ('velvet', .9, 0), 'hide': ('leather', .55, 0), 'crust': ('gingerbread', .6, 0), 'glaze': (None, .3, 0), 'food': (None, .4, 0), 'satin': (None, .45, 0), 'fur': ('carpet', .9, 0), 'ash': ('scorched', .9, 0), 'trim': ('plaster', .8, 0), 'daub': ('plaster_rough', .9, 0), 'painted': ('wood_painted', .5, 0)}


def G(p): return Vector((p[0], -p[2], p[1]))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    return sc


def world(c=(0.6, 0.7, 0.9), k=0.6):
    bg = bpy.context.scene.world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (*c, 1); bg.inputs[1].default_value = k


def material(fam, glow=4.0):
    name = 'k_' + fam
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; out = vc.outputs['Color']
    tex, rough, metal = LOOK.get(fam, ('@' + fam + '_c' if os.path.exists(os.path.join(OTEX, fam + '_c.webp')) else None, .7, 0))
    if fam == 'prints': tex = '@prints'
    if fam in ('glow', 'lamp', 'ember'):
        nt.links.new(out, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        return m
    if fam == 'glass':
        b.inputs['Alpha'].default_value = 0.15; b.inputs['Roughness'].default_value = 0.05; return m
    if tex:
        path = os.path.join(OTEX, tex[1:] + '.webp') if tex[0] == '@' else os.path.join(GTEX, tex + '.webp')
        if os.path.exists(path):
            im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(path, check_existing=True)
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0
            if tex[0] == '@': src = im.outputs['Color']
            else:
                bw = nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(im.outputs['Color'], bw.inputs[0])
                px = np.array(im.image.pixels[:]).reshape(-1, 4)[::97, :3]; mean = float((px.mean(1) ** 2.2).mean())
                sc = nt.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY'; sc.inputs[1].default_value = 1 / max(mean, 0.05); nt.links.new(bw.outputs[0], sc.inputs[0]); src = sc.outputs[0]
            nt.links.new(out, mx.inputs[6]); nt.links.new(src, mx.inputs[7]); out = mx.outputs[2]
    nt.links.new(out, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m


def to_scene(k, names=None, glow=4.0):
    objs = []
    for name, o in k.objs.items():
        if names and name not in names: continue
        org = np.array(k.meta[name].get('origin', (0, 0, 0)), np.float32)
        for fam, b in o.items():
            if not b.count or fam in ('pane', 'cards', 'deco'): continue
            p, n, uv, c, i = b.arrays(); p = p + org; i = i.reshape(-1, 3)
            me = bpy.data.meshes.new(name + fam); me.vertices.add(len(p)); me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).ravel())
            me.loops.add(i.size); me.loops.foreach_set('vertex_index', i.ravel().astype(np.int32))
            me.polygons.add(len(i)); me.polygons.foreach_set('loop_start', np.arange(0, i.size, 3, dtype=np.int32)); me.update(calc_edges=True)
            me.polygons.foreach_set('use_smooth', np.ones(len(i), bool))
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1), np.float32)], 1).ravel())
            ul = me.uv_layers.new(name='UV'); ul.data.foreach_set('uv', uv[i.ravel()].ravel())
            me.normals_split_custom_set_from_vertices(np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1).tolist())
            me.materials.append(material(fam, glow))
            ob = bpy.data.objects.new(name + fam, me); bpy.context.scene.collection.objects.link(ob); objs.append(ob)
    return objs


def camera(pos, look, fov=50, ortho=None):
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.scene.collection.objects.link(cam); bpy.context.scene.camera = cam
    cam.location = G(pos); cam.rotation_euler = (G(look) - G(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = math.radians(fov); cam.data.clip_start = 0.02; cam.data.clip_end = 3000
    if ortho: cam.data.type = 'ORTHO'; cam.data.ortho_scale = ortho
    return cam


def light(kind, pos, energy, c=(1, 1, 1), size=0.2, look=None):
    L = bpy.data.lights.new('l', kind); L.energy = energy; L.color = c
    if kind == 'AREA': L.size = size
    elif kind == 'SUN': L.angle = size
    else: L.shadow_soft_size = size
    o = bpy.data.objects.new('l', L); bpy.context.scene.collection.objects.link(o); o.location = G(pos)
    if look is not None: o.rotation_euler = (G(look) - G(pos)).to_track_quat('-Z', 'Y').to_euler()
    return o


def render(path, w=512, h=512, samples=32, alpha=False, exposure=0.0):
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.cycles.samples = samples; sc.render.film_transparent = alpha
    sc.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = exposure
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
