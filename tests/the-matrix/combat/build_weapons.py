"""Builds every weapon model into games/the-matrix/assets/combat/weapons.glb.

    npm i --prefix /tmp/gt gltfpack
    blender -b --python tests/the-matrix/combat/build_weapons.py -- [--size 2048] [--preview /tmp/w] [--only pistol]

All weapons share one baked PBR atlas (base colour, occlusion/roughness/metal, normal), so each moving
part is a single draw call. Each weapon is a root node named after its id with children `body`,
optional `slide`, `mag`, `pump`, `spin`, `glow`, a simplified `lod`, and marker empties `muzzle`, `eject`, `gripL`.
"""
import bpy, bmesh, sys, os, math, argparse, shutil, subprocess, tempfile
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../tools'))
sys.dont_write_bytecode = True
import mxb
from gunkit import G, S
import guns_def

ap = argparse.ArgumentParser()
ap.add_argument('--size', type=int, default=2048)
ap.add_argument('--samples', type=int, default=16)
ap.add_argument('--preview')
ap.add_argument('--only')
ap.add_argument('--draft', action='store_true', help='preview unbaked shapes only')
ap.add_argument('--out', default='assets/combat/weapons.glb')
ap.add_argument('--quality', type=int, default=80)
ap.add_argument('--orm', type=int, default=1536, help='size of the occlusion/roughness/metal map')
ap.add_argument('--normal', type=int, default=2048, help='size of the normal map')
ap.add_argument('--color', type=int, default=2048, help='size of the colour map')
ap.add_argument('--cache', help='directory that keeps the baked atlas between runs')
ap.add_argument('--views', default='rl')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

# name: (srgb colour, roughness, metalness, wear, pattern)
MATS = {
    'steel':    ('#3a3d42', 0.42, 0.85, 0.8, 'grain'),
    'blued':    ('#2c3038', 0.32, 0.9, 1.0, 'grain'),
    'gunmetal': ('#5a5e64', 0.36, 0.9, 0.8, 'brush'),
    'dark':     ('#1e2023', 0.45, 0.7, 0.5, 'grain'),
    'park':     ('#34373a', 0.55, 0.6, 0.7, 'grain'),
    'bright':   ('#9a9ea4', 0.28, 1.0, 0.3, 'brush'),
    'alloy':    ('#7a8286', 0.5, 0.6, 1.0, 'rust'),
    'worn':     ('#55524e', 0.5, 0.8, 1.0, 'rust'),
    'polymer':  ('#17181a', 0.62, 0.0, 0.15, 'grain'),
    'grip':     ('#1a1a1c', 0.6, 0.0, 0.2, 'check'),
    'rubber':   ('#141414', 0.8, 0.0, 0.1, 'grain'),
    'wood':     ('#5a2e18', 0.4, 0.0, 0.3, 'wood'),
    'brass':    ('#c8a04a', 0.3, 1.0, 0.3, 'brush'),
    'copper':   ('#c0703c', 0.32, 1.0, 0.3, 'brush'),
    'red':      ('#521410', 0.55, 0.0, 0.2, 'grain'),
    'olive':    ('#3a3f2e', 0.6, 0.2, 0.9, 'grain'),
    'ceramic':  ('#8a8272', 0.35, 0.0, 0.1, 'grain'),
    'tape':     ('#3c3a34', 0.85, 0.0, 0.0, 'check'),
    'cable':    ('#5a1e16', 0.55, 0.0, 0.1, 'grain'),
    'white':    ('#e8e8e0', 0.5, 0.0, 0.0, 'grain'),
    'void':     ('#050505', 0.9, 0.0, 0.0, 'grain'),
    'glow':     ('#60c8ff', 0.3, 0.0, 0.0, 'grain'),
}


def lin(h): return (*mxb._hex(h), 1)


class NB:
    def __init__(self, m):
        m.use_nodes = True; self.t = m.node_tree; self.t.nodes.clear()
    def n(self, kind, **kw):
        n = self.t.nodes.new(kind)
        for k, v in kw.items():
            if k in n.inputs and not hasattr(n, k): self.set(n.inputs[k], v)
            else: setattr(n, k, v)
        return n
    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, sock)
        else: sock.default_value = v
    def math(self, op, a, b=0.0, clamp=False):
        n = self.n('ShaderNodeMath', operation=op, use_clamp=clamp); self.set(n.inputs[0], a); self.set(n.inputs[1], b); return n.outputs[0]
    def mix(self, f, a, b):
        n = self.n('ShaderNodeMix', data_type='RGBA'); self.set(n.inputs[0], f); self.set(n.inputs[6], a); self.set(n.inputs[7], b); return n.outputs[2]
    def mixf(self, f, a, b):
        n = self.n('ShaderNodeMix', data_type='FLOAT'); self.set(n.inputs[0], f); self.set(n.inputs[2], a); self.set(n.inputs[3], b); return n.outputs[0]
    def ramp(self, v, a, b):
        n = self.n('ShaderNodeMapRange', clamp=True); self.set(n.inputs[0], v); n.inputs[1].default_value = a; n.inputs[2].default_value = b; return n.outputs[0]
    def noise(self, vec, scale, detail=4, rough=0.55):
        n = self.n('ShaderNodeTexNoise'); self.set(n.inputs['Vector'], vec); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; return n.outputs[0]
    def scale(self, vec, s):
        n = self.n('ShaderNodeVectorMath', operation='MULTIPLY'); self.set(n.inputs[0], vec); n.inputs[1].default_value = s; return n.outputs[0]


def make_mat(name):
    col, rough, metal, wear, pat = MATS[name]
    m = bpy.data.materials.new(name); b = NB(m)
    out = b.n('ShaderNodeOutputMaterial')
    tc = b.n('ShaderNodeTexCoord').outputs['Object']
    geo = b.n('ShaderNodeNewGeometry')
    base = lin(col)
    fine = b.noise(tc, 900, 3)
    broad = b.noise(tc, 60, 4)
    height = fine; strength = 0.12
    tint = b.mix(b.ramp(broad, 0.35, 0.65), tuple(c * 0.88 for c in base[:3]) + (1,), tuple(min(1, c * 1.14) for c in base[:3]) + (1,))
    r = b.math('ADD', rough, b.math('MULTIPLY', b.math('SUBTRACT', broad, 0.5), 0.25))
    if pat == 'brush':
        br = b.noise(b.scale(tc, (1, 0.03, 1)), 1500, 2)
        height = br; strength = 0.15
        r = b.math('ADD', r, b.math('MULTIPLY', b.math('SUBTRACT', br, 0.5), 0.3))
    elif pat == 'check':
        acc = None
        for ang in (0.785, -0.785):
            mp = b.n('ShaderNodeMapping'); b.set(mp.inputs[0], tc); mp.inputs['Rotation'].default_value = (ang, 0, 0)
            w = b.n('ShaderNodeTexWave', wave_profile='TRI'); b.set(w.inputs['Vector'], mp.outputs[0]); w.bands_direction = 'Y'; w.inputs['Scale'].default_value = 110
            acc = w.outputs['Fac'] if acc is None else b.math('MINIMUM', acc, w.outputs['Fac'])
        height = acc; strength = 0.8
        tint = b.mix(acc, tuple(c * 0.5 for c in base[:3]) + (1,), tuple(c * 1.6 for c in base[:3]) + (1,))
    elif pat == 'wood':
        w = b.n('ShaderNodeTexWave', wave_type='RINGS'); b.set(w.inputs['Vector'], b.scale(tc, (1, 1, 0.15)))
        w.inputs['Scale'].default_value = 90; w.inputs['Distortion'].default_value = 12; w.inputs['Detail'].default_value = 4
        tint = b.mix(w.outputs['Fac'], lin('#24120a'), lin('#4a2a18')); height = w.outputs['Fac']; strength = 0.15
    elif pat == 'rust':
        rs = b.ramp(b.noise(tc, 45, 6, 0.7), 0.62 if name == 'alloy' else 0.58, 0.72)
        tint = b.mix(rs, tint, lin('#5a2c14')); r = b.mixf(rs, r, 0.85)
    # edge wear from the difference between bevelled and true normals
    bev = b.n('ShaderNodeBevel', samples=8); bev.inputs['Radius'].default_value = 0.0016
    dot = b.n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); b.set(dot.inputs[0], bev.outputs[0]); b.set(dot.inputs[1], geo.outputs['Normal'])
    edge = b.ramp(dot.outputs['Value'], 0.995, 0.93)
    edge = b.math('MULTIPLY', edge, b.ramp(b.noise(tc, 220, 4, 0.7), 0.38, 0.6))
    edge = b.math('MULTIPLY', edge, wear, clamp=True)
    worn = lin('#a8acb0') if metal > 0.15 else tuple(min(1, c * 2.2 + 0.02) for c in base[:3]) + (1,)
    color = b.mix(edge, tint, worn)
    r = b.mixf(edge, r, 0.3 if metal > 0.15 else rough)
    met = b.mixf(edge, metal, 1.0 if metal > 0.15 else 0.0)
    bump = b.n('ShaderNodeBump'); bump.inputs['Strength'].default_value = strength; bump.inputs['Distance'].default_value = 0.0006
    b.set(bump.inputs['Height'], height); b.set(bump.inputs['Normal'], bev.outputs[0])
    comb = b.n('ShaderNodeCombineColor'); comb.inputs[0].default_value = 1; b.set(comb.inputs[1], b.math('ADD', r, 0, clamp=True)); b.set(comb.inputs[2], met)
    em = b.n('ShaderNodeEmission'); bsdf = b.n('ShaderNodeBsdfPrincipled')
    b.set(bsdf.inputs['Base Color'], color); b.set(bsdf.inputs['Roughness'], r); b.set(bsdf.inputs['Metallic'], met); b.set(bsdf.inputs['Normal'], bump.outputs[0])
    img = b.n('ShaderNodeTexImage'); b.t.nodes.active = img
    b.t.links.new(bsdf.outputs[0], out.inputs[0])
    return dict(m=m, t=b.t, out=out, em=em, bsdf=bsdf, color=color, orm=comb.outputs[0], img=img)


def to_objects(g, mats, offset):
    groups = {}
    for p in g.parts: groups.setdefault(p.group, []).append(p)
    objs = {}
    for name, parts in groups.items():
        bm = bmesh.new(); slots = []
        for p in parts:
            if p.mat not in slots: slots.append(p.mat)
            me = bpy.data.meshes.new('tmp'); p.bm.to_mesh(me); p.bm.free()
            for f in me.polygons: f.material_index = slots.index(p.mat)
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-7)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='BEAUTY')
        for f in bm.faces: f.smooth = True
        for e in bm.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(3.2) < math.radians(38)
        me = bpy.data.meshes.new(f'{g.name}_{name}'); bm.to_mesh(me); bm.free()
        for s in slots: me.materials.append(mats[s]['m'])
        o = bpy.data.objects.new(f'{g.name}_{name}', me); bpy.context.scene.collection.objects.link(o)
        o.location = offset; objs[name] = o
    return objs


def bake(objs, mats, size, samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.bake.margin = 6; sc.render.bake.use_clear = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 0.04
    mxb.select(objs)
    def target(nm, data):
        im = bpy.data.images.new(nm, size, size, alpha=False, float_buffer=False, is_data=data)
        if data: im.colorspace_settings.name = 'Non-Color'
        for M in mats.values(): M['img'].image = im; M['t'].nodes.active = M['img']
        return im
    def route(key):
        for M in mats.values():
            L = M['t'].links
            if key: L.new(M[key], M['em'].inputs[0]); L.new(M['em'].outputs[0], M['out'].inputs[0])
            else: L.new(M['bsdf'].outputs[0], M['out'].inputs[0])
    res = {}
    sc.cycles.samples = samples
    for key, nm, data in (('color', 'wpn_color', False), ('orm', 'wpn_orm', True)):
        res[key] = target(nm, data); route(key); bpy.ops.object.bake(type='EMIT'); print('baked', key, flush=True)
    route(None)
    sc.cycles.samples = max(8, samples // 2)
    res['normal'] = target('wpn_normal', True); bpy.ops.object.bake(type='NORMAL'); print('baked normal', flush=True)
    sc.cycles.samples = samples * 2
    ao = target('ao', True); bpy.ops.object.bake(type='AO'); print('baked ao', flush=True)
    def px(im):
        a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(-1, 4)
    o, a = px(res['orm']), px(ao)
    o[:, 0] = a[:, 0]
    # metalness is capped so guns stay readable in scenes with weak reflections
    o[:, 2] *= 0.85
    res['orm'].pixels.foreach_set(o.ravel())
    c = px(res['color']); c[:, :3] *= (0.55 + 0.45 * a[:, :1]); res['color'].pixels.foreach_set(c.ravel())
    for k, im in res.items():
        im.pack()
        if A.cache:
            os.makedirs(A.cache, exist_ok=True); im.filepath_raw = os.path.join(A.cache, k + '.png'); im.file_format = 'PNG'; im.save()
    return res


def load_cache():
    res = {}
    for k in ('color', 'orm', 'normal'):
        f = os.path.join(A.cache, k + '.png')
        if not os.path.exists(f): return None
        im = bpy.data.images.load(f); im.name = 'wpn_' + k
        if k != 'color': im.colorspace_settings.name = 'Non-Color'
        res[k] = im
    return res


# Handguns are seen closest and most often, so they get more texels per metre.
DENSITY = {'pistol': 2.2, 'deagle': 2.0, 'smg': 1.6, 'rifle': 1.1, 'shotgun': 1.1, 'minigun': 0.7, 'lightning_rifle': 0.85}


def unwrap(built):
    objs = [o for _, ob in built for k, o in ob.items() if k != 'glow']
    for o in objs: o.data.uv_layers.new(name='UVMap')
    mxb.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for g, ob in built:
        for k, o in ob.items():
            if k == 'glow': continue
            uv = o.data.uv_layers[0].data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a)
            uv.foreach_set('uv', a * DENSITY.get(g.name, 1.0))
    mxb.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.0025, rotate=True, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    return objs


def proxy(objs):
    """One joined copy to bake, because Cycles bakes objects one at a time."""
    copies = []
    for o in objs:
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); copies.append(c)
    return mxb.join(copies, 'bake_proxy')


def low_lod(g, ob, ratio=0.3):
    """A single merged, simplified mesh for distant fighters and low tiers."""
    copies = []
    for k, o in ob.items():
        if k == 'glow': continue
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); copies.append(c)
    o = mxb.join(copies, f'{g.name}_lod')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    mxb.apply_all(o); o.data.validate()
    return o


def final_mat(tex):
    m = bpy.data.materials.new('weapons'); b = NB(m)
    out = b.n('ShaderNodeOutputMaterial'); p = b.n('ShaderNodeBsdfPrincipled'); b.t.links.new(p.outputs[0], out.inputs[0])
    def T(k): n = b.n('ShaderNodeTexImage'); n.image = tex[k]; return n.outputs[0]
    b.set(p.inputs['Base Color'], T('color'))
    sep = b.n('ShaderNodeSeparateColor'); b.set(sep.inputs[0], T('orm'))
    b.set(p.inputs['Roughness'], sep.outputs[1]); b.set(p.inputs['Metallic'], sep.outputs[2])
    nm = b.n('ShaderNodeNormalMap'); b.set(nm.inputs['Color'], T('normal')); b.set(p.inputs['Normal'], nm.outputs[0])
    grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gn = b.n('ShaderNodeGroup'); gn.node_tree = grp; b.set(gn.inputs[0], sep.outputs[0])
    m.use_backface_culling = True
    return m


def preview(built, path):
    os.makedirs(path, exist_ok=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 900, 560
    w = bpy.data.worlds.new('pw'); sc.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    cr.color_ramp.elements[0].color = (0.08, 0.09, 0.09, 1); cr.color_ramp.elements[1].position = 0.7; cr.color_ramp.elements[1].color = (1.3, 1.4, 1.4, 1)
    ld = bpy.data.lights.new('k', 'AREA'); ld.energy = 60; ld.size = 1.0
    lo = bpy.data.objects.new('k', ld); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 70; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    for g, objs in built:
        for g2, o2 in built:
            for o in o2.values(): o.hide_render = g2 is not g
        pts = [o.matrix_world @ Vector(c) for o in objs.values() for c in o.bound_box]
        lo_, hi_ = Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])
        c = (lo_ + hi_) / 2; L = max((hi_ - lo_).length, 0.1)
        for tag, d in (('r', Vector((-1, -0.45, 0.3))), ('l', Vector((1, 0.25, 0.15)))):
            if tag not in A.views: continue
            cam.location = c + d.normalized() * L * (1.9 if L < 0.6 else 2.15)
            cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
            lo.location = c + Vector((d.x * 0.6, 0.3, 1.0)); lo.rotation_euler = (c - lo.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(path, f'{g.name}_{tag}.png'); bpy.ops.render.render(write_still=True)
    for o in (lo, cam): bpy.data.objects.remove(o)
    for _, o2 in built:
        for o in o2.values(): o.hide_render = False


def main():
    mxb.reset()
    mats = {k: make_mat(k) for k in MATS}
    built = []
    for i, fn in enumerate(guns_def.ALL):
        if A.only and fn.__name__ not in A.only.split(','): continue
        g = fn(); built.append((g, to_objects(g, mats, (i * 3.0, i * 3.0, 0))))
        print(g.name, mxb.tris(list(built[-1][1].values())), 'tris', flush=True)
    if A.draft:
        bpy.context.view_layer.update(); preview(built, A.preview or '/tmp/w'); return
    objs = unwrap(built)
    tex = load_cache() if A.cache else None
    if not tex:
        px_ = proxy(objs)
        for o in objs: o.hide_render = True
        tex = bake([px_], mats, A.size, A.samples)
        bpy.data.objects.remove(px_)
        for o in objs: o.hide_render = False
    for k, n in (('color', A.color), ('orm', A.orm), ('normal', A.normal)):
        if n < tex[k].size[0]:
            tex[k].scale(n, n)
            f = os.path.join(tempfile.mkdtemp(), f'wpn_{k}.png'); tex[k].filepath_raw = f; tex[k].file_format = 'PNG'; tex[k].save()
            im = bpy.data.images.load(f); im.name = 'wpn_' + k
            if k != 'color': im.colorspace_settings.name = 'Non-Color'
            tex[k] = im
    fm = final_mat(tex)
    glow = mxb.mat('weapons_glow', '#60c8ff', 0.3, 0, emit='#50c0ff', emit_k=4.0)
    for o in objs:
        o.data.materials.clear(); o.data.materials.append(fm)
        for f in o.data.polygons: f.material_index = 0
    for g, ob in built:
        if 'glow' in ob: ob['glow'].data.materials.clear(); ob['glow'].data.materials.append(glow)
    if A.preview:
        bpy.context.view_layer.update(); preview(built, A.preview)
    # assemble hierarchy at the origin
    for g, ob in built:
        ob['lod'] = low_lod(g, ob)
        print(g.name, 'lod', mxb.tris([ob['lod']]), 'tris', flush=True)
        root = bpy.data.objects.new(g.name, None); bpy.context.scene.collection.objects.link(root)
        for k, v in g.extras.items(): root[k] = v
        for k, o in ob.items():
            piv = G(*g.pivots.get(k, (0, 0, 0)))
            for v in o.data.vertices: v.co -= piv
            o.parent = root; o.location = piv; o['part'] = k
        for k, p in g.marks.items():
            e = bpy.data.objects.new(f'{g.name}_{k}', None); bpy.context.scene.collection.objects.link(e)
            e.parent = root; e.location = G(*p); e['mark'] = k
            root[k] = [round(c * S, 4) for c in p]
    out = A.out if os.path.isabs(A.out) else os.path.join(mxb.GAME, A.out)
    pack = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/gt/node_modules/.bin/gltfpack'
    if not os.path.exists(pack):
        print('gltfpack not found; exporting without quantization'); mxb.export(out, None, export_image_quality=A.quality); return
    raw = os.path.join(tempfile.mkdtemp(), 'raw.glb'); mxb.export(raw, None, export_image_quality=A.quality)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.run([pack, '-i', raw, '-o', out, '-kn', '-km', '-ke', '-cc', '-vp', '12', '-vt', '12', '-vn', '8'], check=True)
    print(f'packed {out} {os.path.getsize(out) / 1024:.0f} KiB')


main()
