"""Baking and export helpers for set authors, on top of tests/shrek/tools/blendkit.py.

    import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'gfx'))
    import bake

    bake.vertex_ao(objs, distance=2.0)                       # occlusion multiplied into COLOR_0 (cheapest)
    bake.ao_map(objs, 'assets/swamp/hut_ao.webp')            # occlusion texture on a second UV set
    bake.lightmap(objs, 'assets/swamp/hut_lm.webp',          # bounce light on a second UV set
                  lamps=[dict(pos=(0, 2, 0), color='#ffb060', intensity=20)], sun=dict(dir=(.4, .8, .3)))
    bake.export('assets/swamp/hut.glb', objs, preset='set')

Positions and directions are game coordinates (Y up). Lamp intensity uses the same units as R.addLight.
The runtime picks the maps up from material extras (`lightmap`, `lightmapIntensity`, `aoMap`, `aoIntensity`).

Self-test:  blender -b --python tests/shrek/gfx/bake.py -- --demo /tmp/bake
"""
import bpy, bmesh, math, os, sys, json, re
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import blendkit as bk

UV2 = 'Lightmap'


def _meshes(objs):
    objs = objs if isinstance(objs, (list, tuple)) else [objs] if objs else list(bpy.context.scene.objects)
    return [o for o in objs if o.type == 'MESH' and not o.name.startswith('col_')]


def _out(path):
    return path if os.path.isabs(path) else bk.asset(path)


def _select(objs):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


# ------------------------------------------------------------------ vertex occlusion
def _hemisphere(n):
    i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.399963
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def vertex_ao(objs=None, distance=2.0, rays=24, strength=1.0, floor=0.25, ground=None, occluders=None):
    """Multiplies ambient occlusion into each mesh's colour attribute. `ground` adds an occluding plane at that height.
    `floor` is the darkest value. Large flat faces need a few subdivisions to hold the gradient."""
    objs = _meshes(objs); dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in _meshes(occluders) if occluders else objs:
        t = bmesh.new(); t.from_object(o, dg); t.transform(o.matrix_world)
        me = bpy.data.meshes.new('tmp'); t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    tree = BVHTree.FromBMesh(bm); bm.free()
    H = _hemisphere(rays)
    for o in objs:
        me = o.data; M = o.matrix_world; N3 = M.to_3x3().inverted_safe().transposed()
        attr = me.color_attributes.active_color or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        cache, vals = {}, np.ones(len(me.loops), np.float32)
        normals = me.corner_normals
        for li, lp in enumerate(me.loops):
            n = (N3 @ normals[li].vector).normalized()
            key = (lp.vertex_index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key not in cache:
                p = M @ me.vertices[lp.vertex_index].co + n * .01
                t = n.orthogonal().normalized(); b = n.cross(t); occ = 0.
                for x, y, z in H:
                    d = t * x + b * y + n * z
                    hit = tree.ray_cast(p, d, distance); dist = hit[3]
                    if ground is not None and d.z < -1e-4:
                        g = (ground - p.z) / d.z
                        if 0 <= g < distance and (dist is None or g < dist): dist = g
                    if dist is not None: occ += 1 - (dist / distance) ** 2
                cache[key] = max(floor, 1 - strength * occ / rays)
            vals[li] = cache[key]
        c = np.empty(len(attr.data) * 4, np.float32); attr.data.foreach_get('color', c); c = c.reshape(-1, 4)
        if attr.domain == 'POINT':
            idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', idx)
            acc = np.zeros(len(me.vertices)); cnt = np.zeros(len(me.vertices)); np.add.at(acc, idx, vals); np.add.at(cnt, idx, 1)
            vals = acc / np.maximum(cnt, 1)
        c[:, :3] *= vals[:, None]; attr.data.foreach_set('color', c.ravel())
        me.color_attributes.active_color = attr
    return objs


# ------------------------------------------------------------------ texture bakes
def unwrap(objs=None, margin=0.006, angle=66):
    """Adds a shared, non-overlapping second UV set across all given meshes."""
    objs = _meshes(objs)
    for o in objs:
        uv = o.data.uv_layers
        if not len(uv): bk.box_uv(o)
        uv.active = uv.get(UV2) or uv.new(name=UV2, do_init=False)
    _select(objs)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs: o.data.uv_layers[0].active_render = True
    return objs


_LIB = None


def _albedo(m):
    global _LIB
    if _LIB is None:
        src = open(os.path.join(bk.ROOT, 'gfx', 'library.js')).read(); _LIB = json.loads(src[src.index('{'):src.rindex('}') + 1])
    if m and m.name.startswith('lib_'):
        e = _LIB.get(re.split(r'__|\.', m.name[4:])[0])
        c = np.array(bk._rgb(e['avg']) if e else [.4, .4, .4])
        t = m.get('tint')
        return tuple(np.minimum(1, c * (np.array(bk._rgb(t)) if isinstance(t, str) else 1)))
    b = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
    return tuple(b.inputs['Base Color'].default_value[:3]) if b else (.5, .5, .5)


def _cycles(samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.render.bake.use_clear = True
    if not sc.world: sc.world = bpy.data.worlds.new('bake')
    if not sc.world.node_tree: sc.world.use_nodes = True
    return sc


def _bake(objs, size, kind, **kw):
    """Bakes with plain diffuse stand-ins so that library materials bounce their real colour."""
    img = bpy.data.images.new('bake', size, size, alpha=True, float_buffer=True); img.generated_color = (0, 0, 0, 0)
    saved, stand = {}, {}
    for o in objs:
        if not o.data.materials: o.data.materials.append(bk.pbr('bake_default'))
        saved[o] = [s.material for s in o.material_slots]
        for s in o.material_slots:
            src = s.material
            if src not in stand:
                m = bpy.data.materials.new('bake_stand')
                if not m.node_tree: m.use_nodes = True
                nt = m.node_tree; nt.nodes.clear()
                d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (*_albedo(src), 1)
                nt.links.new(d.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
                t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t; stand[src] = m
            s.material = stand[src]
    try:
        _select(objs); bpy.ops.object.bake(type=kind, uv_layer=UV2, **kw)
    finally:
        for o, ms in saved.items():
            for s, m in zip(o.material_slots, ms): s.material = m
            o.data.uv_layers.active = o.data.uv_layers[0]
        for m in stand.values(): bpy.data.materials.remove(m)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); bpy.data.images.remove(img)
    return a.reshape(size, size, 4)


def _blur(a, r=1):
    for ax in (0, 1):
        a = sum(np.roll(a, k, ax) for k in range(-r, r + 1)) / (2 * r + 1)
    return a


def _fill(a):
    """Spreads baked texels into the empty gutters so filtering never pulls in black."""
    rgb, w = a[..., :3].copy(), (a[..., 3] > .5).astype(np.float32)
    rgb *= w[..., None]; out, have = rgb.copy(), w.copy()
    for r in (1, 2, 4, 8, 16):
        s, k = _blur(rgb, r), _blur(w, r); m = (have < .5) & (k > 1e-3)
        out[m] = s[m] / k[m, None]; have[m] = 1
    out[have < .5] = rgb.sum((0, 1)) / max(w.sum(), 1)
    return out


def _save(rgb, path, srgb=True, quality=88):
    n = rgb.shape[0]; v = np.clip(rgb, 0, 1)
    if srgb: v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
    img = bpy.data.images.new('out', n, n, alpha=False); img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.dstack([v, np.ones((n, n))]).astype(np.float32).ravel())
    out = _out(path); img.filepath_raw = out; img.file_format = 'WEBP' if out.endswith('.webp') else 'PNG'
    img.save(filepath=out, quality=quality); bpy.data.images.remove(img)
    return out


def _tag(objs, **extras):
    """Gives the baked meshes their own copies of their materials, carrying the extras."""
    own = {}
    for o in objs:
        for s in o.material_slots:
            m = s.material
            if m not in own:
                c = m if '__baked' in m.name or '_baked' in m.name else m.copy()
                if c is not m: c.name = (m.name.split('__')[0] + '__baked') if m.name.startswith('lib_') else m.name + '_baked'
                for k, v in extras.items(): c[k] = v
                own[m] = c
            s.material = own[m]


def ao_map(objs, path, size=1024, distance=2.0, samples=32, strength=1.0):
    """Bakes ambient occlusion to a texture and tags the materials with `aoMap`."""
    objs = unwrap(objs); sc = _cycles(samples); sc.world.light_settings.distance = distance
    a = _fill(_bake(objs, size, 'AO'))
    _save(_blur(a, 1), path, srgb=False); _tag(objs, aoMap=path, aoIntensity=strength)
    return path


def lightmap(objs, path, lamps=(), sun=None, sky=('#8090a8', 0.3), size=1024, samples=96, direct=True, bounces=3):
    """Bakes diffuse light into a lightmap.
    lamps: [{pos, color, intensity, radius}]   sun: {dir (toward the sun), color, intensity}   sky: (colour, strength) or None
    direct=False keeps only bounced light, for when the same lamps also shine at runtime."""
    objs = unwrap(objs); sc = _cycles(samples); sc.cycles.diffuse_bounces = bounces; sc.cycles.max_bounces = bounces + 1
    bg = sc.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = (*bk._rgb(sky[0]), 1) if sky else (0, 0, 0, 1); bg.inputs[1].default_value = sky[1] if sky else 0
    made = []

    def add(kind, color, energy):
        L = bpy.data.lights.new('bake', kind); L.color = bk._rgb(color); L.energy = energy
        o = bpy.data.objects.new('bake', L); sc.collection.objects.link(o); made.append(o); return o
    for l in lamps:
        o = add('POINT', l.get('color', '#ffb060'), l.get('intensity', 12) * 4 * math.pi)   # candela -> watts
        o.location = bk.G(*l['pos']); o.data.shadow_soft_size = l.get('radius', .15)
    if sun:
        o = add('SUN', sun.get('color', '#fff0d8'), sun.get('intensity', 3)); o.data.angle = .05
        o.rotation_euler = bk.G(*sun['dir']).to_track_quat('Z', 'Y').to_euler()
    try:
        a = _fill(_bake(objs, size, 'DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'} if direct else {'INDIRECT'}))
    finally:
        for o in made: bpy.data.objects.remove(o)
    a = _blur(_blur(a, 1), 2)
    peak = max(float(np.percentile(a, 99.5)), 1e-3)
    _save(a / peak, path); _tag(objs, lightmap=path, lightmapIntensity=round(peak, 4))
    return path


# ------------------------------------------------------------------ export
PRESETS = {
    'set': dict(quality=82),                                             # static architecture and dressing
    'prop': dict(quality=85),                                            # movable props
    'hero': dict(quality=92),                                            # close-up pieces
    'far': dict(quality=70),                                             # distant silhouettes
    'animated': dict(quality=85, animations=True, export_apply=False),
    'raw': dict(quality=90, export_meshopt_compression_enable=False),    # uncompressed, for inspection
}


def export(path, objs=None, preset='set', **kw):
    """blendkit.export with presets; keeps vertex colours and the second UV set."""
    args = dict(PRESETS[preset]); args.update(export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True)
    args.update(kw)
    return bk.export(path, list(objs) if objs else None, **args)


def _demo(d):
    os.makedirs(d, exist_ok=True); bk.reset()
    stone, wood = bk.lib('stone_wall'), bk.lib('wood_plank', tint='#c08060')
    objs = [bk.box('floor', (0, -.1, 0), (8, .2, 8), stone), bk.box('wall', (0, 2, -4), (8, 4, .3), stone), bk.box('crate', (1, .6, -2.8), (1.2, 1.2, 1.2), wood, yaw=.4)]
    vertex_ao(objs, rays=12)
    ao_map(objs, f'{d}/ao.webp', size=256, samples=16)
    lightmap(objs, f'{d}/lm.webp', lamps=[dict(pos=(-1, 1.5, -2), intensity=20)], sun=dict(dir=(.5, .8, .4)), size=256, samples=32)
    export(f'{d}/demo.glb', objs)


if __name__ == '__main__' and '--demo' in sys.argv:
    _demo(sys.argv[sys.argv.index('--demo') + 1])
