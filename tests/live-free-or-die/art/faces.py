# blender -b --python faces.py -- <outdir> [names...]
# Renders a head-and-shoulders portrait of each cast member, mouth closed and mouth open.
import bpy, sys, os, math, glob
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl import *
from roster import FACES

EXPR = {
    'calm': {},
    'smile': {'AK_44_MouthSmileLeft': .55, 'AK_45_MouthSmileRight': .55, 'AK_07_CheekSquintLeft': .3, 'AK_08_CheekSquintRight': .3},
    'smirk': {'AK_44_MouthSmileLeft': .7, 'AK_45_MouthSmileRight': .15, 'AK_04_BrowOuterUpLeft': .5, 'AK_02_BrowDownRight': .3},
    'frown': {'AK_01_BrowDownLeft': .6, 'AK_02_BrowDownRight': .6, 'AK_30_MouthFrownLeft': .4, 'AK_31_MouthFrownRight': .4, 'AK_19_EyeSquintLeft': .3, 'AK_20_EyeSquintRight': .3},
}


def material(m, d, grey=0):
    part = m.name.split('_', 1)[1].split('.')[0]
    f = lambda k: (sorted(glob.glob(f'{d}/*_{part}_{k}*.tga')) or [None])[0]
    nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], out.inputs[0])
    def img(k, data=False):
        p = f(k)
        if not p: return None
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p)
        if data: t.image.colorspace_settings.name = 'Non-Color'
        return t
    if 'glass' in part: part = part.replace('_opacity', '') + '_opacity'
    c = img('color')
    if not c: return
    col = c.outputs[0]
    if grey and part == 'head':
        # desaturate and lift the darker, hair-like texels
        bw = nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(col, bw.inputs[0])
        r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.16 if part == 'head' else 2; r.inputs[2].default_value = 0.05 if part == 'head' else 1; r.inputs[4].default_value = grey
        nt.links.new(bw.outputs[0], r.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[7].default_value = (0.42, 0.41, 0.40, 1)
        nt.links.new(r.outputs[0], mx.inputs[0]); nt.links.new(col, mx.inputs[6]); col = mx.outputs[2]
    nt.links.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55 if part == 'head' else 0.7
    b.inputs['Specular IOR Level'].default_value = 0.35
    if 'opacity' in part: nt.links.new(c.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = 0.45
    if part == 'head': b.inputs['Subsurface Weight'].default_value = 0.12; b.inputs['Subsurface Scale'].default_value = 0.01
    n = img('normal', True)
    if n:
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])


def turn(arm, bone, axis, deg):
    """Rotate a pose bone about a world axis through its head."""
    pb = arm.pose.bones.get(bone)
    if not pb: return
    bpy.context.view_layer.update()
    W = arm.matrix_world @ pb.matrix; h = W.translation.copy()
    R = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h)
    pb.matrix = arm.matrix_world.inverted() @ (R @ W); bpy.context.view_layer.update()


def face(name, out):
    av, ex, o = FACES[name]; d = f'{CACHE}/rb/{av}'
    s = reset(320, 320, 24, True); world((0.3, 0.33, 0.4), 0.25)
    bpy.ops.import_scene.fbx(filepath=f'{d}/{av}_facial.fbx')
    arm = next(x for x in bpy.data.objects if x.type == 'ARMATURE'); arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    meshes = [x for x in bpy.data.objects if x.type == 'MESH']
    for me in meshes:
        for m in me.data.materials: material(m, d, o.get('grey', 0))
    bpy.context.view_layer.update()
    J = lambda b: arm.matrix_world @ arm.pose.bones[b].head
    for side in 'LR':
        sx = 1 if J(f'Bip01 {side} UpperArm').x > 0 else -1
        turn(arm, f'Bip01 {side} UpperArm', 'Y', sx * 38)
    if o.get('wide'):
        pb = arm.pose.bones['Bip01 Spine2']
        for me in meshes:
            # broaden the shoulders below the neck
            z0 = J('Bip01 Neck').z; inv = me.matrix_world.inverted()
            keys = me.data.shape_keys.key_blocks if me.data.shape_keys else []
            for kb in keys:
                co = np.empty(len(kb.data) * 3); kb.data.foreach_get('co', co); co = co.reshape(-1, 3)
                M = np.array(me.matrix_world); w = co @ M[:3, :3].T + M[:3, 3]
                k = np.clip((z0 + 0.02 - w[:, 2]) / 0.12, 0, 1) * (o['wide'] - 1) + 1
                w[:, 0] *= k; w[:, 1] *= 1 + (k - 1) * 0.8
                I = np.array(inv); kb.data.foreach_set('co', (w @ I[:3, :3].T + I[:3, 3]).ravel())
    turn(arm, 'Bip01 Spine1', 'Z', -22); turn(arm, 'Bip01 Neck', 'Z', 8); turn(arm, 'Bip01 Head', 'Z', 8)
    eye = (J('Bip01 LEye') + J('Bip01 REye')) / 2
    t = eye + Vector((0, 0, -0.07))
    camera(t + Vector((0, -1.6, 0.03)), t, 125); studio(t, 1.0)
    def pose(extra):
        for me in meshes:
            if not me.data.shape_keys: continue
            for kb in me.data.shape_keys.key_blocks[1:]: kb.value = {**EXPR[ex], **extra}.get(kb.name, 0)
    pose({}); render(f'{out}/{name}_0.png')
    pose({'AA_VI_10_aa': 0.6}); render(f'{out}/{name}_1.png')


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(a[0], exist_ok=True)
    for n in a[1:] or FACES:
        if len(a) == 1 and os.path.exists(f'{a[0]}/{n}_1.png'): continue
        face(n, a[0]); print('FACE', n, flush=True)
