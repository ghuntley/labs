"""Renders volumetric cumulus clouds in Blender into a 2x2 sheet of sprites.
Red holds the light from above, green the light from the right, blue the ambient light, alpha the density.
  blender -b --python clouds.py"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage
from pack import WORK, save_img


def cloud(seed):
    sc = bl.reset(); sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.cycles.volume_bounces = 4; sc.cycles.max_bounces = 6; sc.cycles.volume_step_rate = 2
    sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 768, 512; sc.view_settings.view_transform = 'Standard'
    bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0, 0, 1, 1); bg.inputs[1].default_value = 1.0
    r = np.random.default_rng(seed)
    # a heap of metaballs, flat underneath
    mb = bpy.data.metaballs.new('m'); mb.resolution = 0.12; ob = bpy.data.objects.new('m', mb); sc.collection.objects.link(ob)
    peak = r.uniform(-1, 1); tall = [1.5, 2.3, 1.1, 1.9][seed % 4]
    for i in range(60):
        x = r.uniform(-2.7, 2.7); env = max(0, 1 - ((x - peak * 0.6) / 3.0) ** 2); hmax = tall * env ** 0.8
        e = mb.elements.new(); z = r.uniform(0, 1) ** 1.3 * hmax
        e.co = (x, r.uniform(-0.7, 0.7) * env, z); e.radius = r.uniform(0.8, 1.5) * (0.55 + 0.6 * env) * (1 - 0.3 * z / 2.5)
    bpy.context.view_layer.update(); bl.select(ob); bpy.ops.object.convert(target='MESH'); ob = bpy.context.object
    for v in ob.data.vertices: v.co.z = max(v.co.z, -0.3 + (v.co.z + 0.3) * 0.15)
    vol = bpy.data.objects.new('v', bpy.data.volumes.new('v')); sc.collection.objects.link(vol)
    md = vol.modifiers.new('m', 'MESH_TO_VOLUME'); md.object = ob; md.resolution_mode = 'VOXEL_SIZE'; md.voxel_size = 0.05; md.interior_band_width = 0.5; md.density = 1
    tx = bpy.data.textures.new('t', 'CLOUDS'); tx.noise_scale = 0.9; tx.noise_depth = 6; tx.noise_basis = 'BLENDER_ORIGINAL'
    dp = vol.modifiers.new('d', 'VOLUME_DISPLACE'); dp.texture = tx; dp.strength = 0.9
    ob.hide_render = True
    m = bpy.data.materials.new('c'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); pv = nt.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = 14
    nt.links.new(pv.outputs[0], out.inputs['Volume']); vol.data.materials.append(m)
    for col, d in (((1, 0, 0), (0.2, -0.3, 1)), ((0, 1, 0), (1, -0.3, 0.2))):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = 5; l.color = col; l.angle = 0.2
        o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.rotation_euler = bl.Vector(d).to_track_quat('Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 8.4
    co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; co.location = (0, -20, 1.1); co.rotation_euler = (math.radians(90), 0, 0)
    sc.render.filepath = f'{WORK}/cloud{seed}.png'; bpy.ops.render.render(write_still=True)
    return np.asarray(Image.open(sc.render.filepath).convert('RGBA'), np.float32) / 255


sheet = np.zeros((1024, 1536, 4), np.float32)
for i in range(4):
    a = cloud(i + 3); al = a[..., 3]; m = al > 0.3
    rgb = ndimage.gaussian_filter(a[..., :3], (1, 1, 0)) / np.maximum(np.percentile(a[..., :3][m], 98, axis=0), 1e-3)
    _, (iy, ix) = ndimage.distance_transform_edt(~(al > 0.1), return_indices=True); rgb = rgb[iy, ix]
    y, x = np.mgrid[0:512, 0:768]; edge = np.minimum.reduce([x, 767 - x, y, 511 - y]) / 30
    sheet[(i // 2) * 512:(i // 2 + 1) * 512, (i % 2) * 768:(i % 2 + 1) * 768] = np.dstack([np.clip(rgb, 0, 1), al * np.clip(edge, 0, 1)])
save_img(sheet, 'tex/puffs.webp', 80)
