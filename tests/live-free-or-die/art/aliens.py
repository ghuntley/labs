# blender -b --python aliens.py -- <workdir> <outdir> [names...]
import bpy, bmesh, sys, os, json, math, glob
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl import *


def mesh(name, v, t, m, c=None):
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t.tolist()); me.update()
    if c is not None:
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.column_stack([c, np.ones(len(c))]).astype(np.float32).ravel())
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(name, me)); me.materials.append(m)
    md = o.modifiers.new('s', 'SMOOTH'); md.iterations = 3; md.factor = 0.5
    return o


def material(name, d):
    m = mat(name, d.get('col'), d.get('rough', .5), d.get('metal', 0), d.get('emit'), d.get('k', 1), d.get('sss', 0), d.get('coat', 0), bump=d.get('bump', 0), scale=d.get('scale', 20), var=d.get('var', 0))
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    if d.get('painted'):
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'tint'; nt.links.new(at.outputs[0], b.inputs['Base Color'])
    if d.get('hide'):
        # pores, creases and a sheen that varies over the face
        tc = nt.nodes.new('ShaderNodeTexCoord'); vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 420
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60; nz.inputs['Detail'].default_value = 10; nz.inputs['Roughness'].default_value = 0.65
        for n in (vo, nz): nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.35
        nt.links.new(vo.outputs[0], mx.inputs[0]); nt.links.new(nz.outputs[0], mx.inputs[2])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.45; bp.inputs['Distance'].default_value = 0.004
        nt.links.new(mx.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
        r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.35; r.inputs[2].default_value = 0.65; r.inputs[3].default_value = 0.3; r.inputs[4].default_value = 0.6
        nt.links.new(nz.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Roughness'])
        b.inputs['Subsurface Radius'].default_value = (0.8, 0.4, 0.6); b.inputs['Subsurface Scale'].default_value = 0.012
        b.inputs['Coat Weight'].default_value = 0.15; b.inputs['Coat Roughness'].default_value = 0.3
    if d.get('weave'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); w = nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 160; w.inputs['Distortion'].default_value = 2; w.wave_profile = 'TRI'
        nt.links.new(tc.outputs['Object'], w.inputs['Vector']); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.3; bp.inputs['Distance'].default_value = 0.002
        nt.links.new(w.outputs[1], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = 0.6
    if d.get('scales'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 90; vo.feature = 'DISTANCE_TO_EDGE'
        nt.links.new(tc.outputs['Object'], vo.inputs['Vector']); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.004
        r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[2].default_value = 0.15; nt.links.new(vo.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    if d.get('rainbow'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); w = nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 1.6; w.inputs['Distortion'].default_value = 5
        nt.links.new(tc.outputs['Object'], w.inputs['Vector']); cr = nt.nodes.new('ShaderNodeValToRGB'); E = cr.color_ramp.elements
        E[0].color = (0.16, 0.02, 0.2, 1); E[1].color = (0.02, 0.2, 0.3, 1); e = E.new(0.3); e.color = (0.5, 0.2, 0.03, 1); e = E.new(0.5); e.color = (0.03, 0.02, 0.05, 1); e = E.new(0.7); e.color = (0.1, 0.3, 0.1, 1); w.inputs['Scale'].default_value = 3
        nt.links.new(w.outputs[1], cr.inputs[0]); nt.links.new(cr.outputs[0], b.inputs['Base Color'])
    return m


def hair(P, col):
    n, k, _ = P.shape; cv = bpy.data.hair_curves.new('hair'); cv.add_curves([k] * n)
    cv.position_data.foreach_set('vector', P.ravel())
    r = cv.attributes.get('radius') or cv.attributes.new('radius', 'FLOAT', 'POINT')
    r.data.foreach_set('value', np.tile(np.linspace(0.0011, 0.0002, k), n).astype(np.float32))
    m = bpy.data.materials.new('hair'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    h = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'COLOR'; h.inputs['Color'].default_value = (*col, 1); h.inputs['Roughness'].default_value = 0.35
    o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(h.outputs[0], o.inputs[0]); cv.materials.append(m)
    link(bpy.data.objects.new('hair', cv))


def eye(e):
    c, r, L = Vector(e['c']), e['r'], Vector(e['look'])
    q = L.to_track_quat('Z', 'Y').to_euler(); R = [math.degrees(a) for a in q]
    # one wet ball whose iris and pupil are painted by angle from the line of sight
    m = mat('eye', (0.02, 0.01, 0.01), 0.08, coat=1); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sp.inputs[0])
    cr = nt.nodes.new('ShaderNodeValToRGB'); E = cr.color_ramp.elements; col = e['col']
    E[0].position = 0.78; E[0].color = (0.05, 0.025, 0.025, 1); E[1].position = 0.84; E[1].color = (*[c_ * 0.25 for c_ in col], 1)
    E.new(0.90).color = (*col, 1); E.new(0.955).color = (*[c_ * 0.6 for c_ in col], 1); E.new(0.965).color = (0, 0, 0, 1)
    nt.links.new(sp.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], b.inputs['Base Color']); nt.links.new(cr.outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = e['glow']
    o = ball(c, 1, m, (r, r, r), R); o.scale = (r, r, r)
    if e['slit']: ball(c + L * r * 0.9, r * 0.36, mat('pupil', (0, 0, 0), 0.05, coat=1), (0.3, 1.3, 0.4), R)


def one(src, dst):
    d = np.load(src); meta = json.loads(str(d['meta']))
    reset(384, 384, 48, True, int(os.environ.get('THREADS', 3))); world((0.3, 0.33, 0.4), 0.3)
    for k, m in meta['parts'].items(): mesh(k, d[k + '_v'], d[k + '_t'], material(k, m), d[k + '_c'] if k + '_c' in d else None)
    if 'hair' in d: hair(d['hair'], meta['hair'])
    for e in meta['eyes']: eye(e)
    t = Vector(meta['target']); a = math.radians(meta['yaw']); D = meta['dist']
    off = Vector((-math.sin(a), -math.cos(a), 0.08)) * D
    camera(t + off, t, 105)
    # lights follow the camera
    from mathutils import Matrix
    Rz = Matrix.Rotation(-a, 3, 'Z'); k = D / 1.6
    for p, w, c, s in (((-0.9, -1.1, 0.6), 55, (1, .86, .72), .9), ((1.1, -0.9, 0), 10, (.7, .8, 1), 1.2), ((0.8, 0.7, 0.5), 60, (.45, .65, 1), .5), ((-0.8, 0.8, 0.3), 25, (1, .86, .72), .5)):
        light('AREA', t + Rz @ Vector(p) * k, t, w * k * k * meta.get('gain', 1), c, s * k)
    render(dst)


a = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(a[1], exist_ok=True)
for f in sorted(glob.glob(a[0] + '/*.npz')):
    n = os.path.basename(f)[:-4]
    if a[2:] and n.rsplit('_', 1)[0] not in a[2:]: continue
    one(f, f'{a[1]}/{n}.png'); print('ALIEN', n, flush=True)
