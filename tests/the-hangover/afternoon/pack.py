"""Blender side of the authored assets: reduce CC0 scans and bake unique textures for modelled props,
then pack everything one set needs into a single glb read by Kit.pack() in js/story/afternoon/view/kit.js.

    import pack
    pack.start()
    pack.scan('sofa', 'sofa_03', tris=4000, tex=512)
    o = m.build()                       # a model.Model using pack.mat(...) materials
    pack.bake([o, ...], 'casino', 1024) # one shared atlas: colour, normal, occlusion/roughness/metal
    pack.export('homecoming/casino.glb')

Game space is Y up with +Z front; Blender is Z up with -Y front.
"""
import bpy, bmesh, json, math, os, sys, time, urllib.request
import numpy as np
from mathutils import Vector, Matrix

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'tools')]
import hgb  # noqa: E402

SRC = os.environ.get('HG_SRC', '/tmp/src')
TMP = os.path.join(SRC, 'bake')
OUT = []


def start():
    hgb.clear(); OUT.clear(); os.makedirs(TMP, exist_ok=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16
    sc.render.bake.margin = 6; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w


# ------------------------------------------------------------------ fetching (no scipy inside Blender)
def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'the-hangover-asset-build/1.0'}), timeout=180).read(); break
        except Exception:
            if i == 3: raise
            time.sleep(2 * (i + 1))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(d)
    return d


def fetch(a, res='1k'):
    d = f'{SRC}/model/{a}'
    if not os.path.exists(d + '/ok'):
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf'][res]['gltf']
        get(f['url'], f'{d}/{a}.gltf')
        for k, v in f['include'].items(): get(v['url'], f'{d}/{k}')
        open(d + '/ok', 'w').close()
    return f'{d}/{a}.gltf'


def texfile(a, kind='diff'):
    """A map of a Poly Haven texture scan."""
    p = f'{SRC}/tex/{a}/{kind}.jpg'
    if a[0].isupper() and not os.path.exists(p):
        import io, zipfile
        names = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough', 'Displacement': 'disp', 'AmbientOcclusion': 'ao', 'Metalness': 'metal', 'Opacity': 'alpha'}
        if not os.path.exists(f'{SRC}/tex/{a}/ok'):
            zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip'))); os.makedirs(f'{SRC}/tex/{a}', exist_ok=True)
            for n in zf.namelist():
                k = n.rsplit('_', 1)[-1].split('.')[0]
                if k in names and n.endswith('.jpg'): open(f'{SRC}/tex/{a}/{names[k]}.jpg', 'wb').write(zf.read(n))
            open(f'{SRC}/tex/{a}/ok', 'w').close()
        if kind == 'arm':
            d = f'{SRC}/tex/{a}'; g = lambda k, v: _load(f'{d}/{k}.jpg', 512, True)[..., 0] if os.path.exists(f'{d}/{k}.jpg') else np.full((512, 512), v, np.float32)
            im = image(a + '_arm', np.dstack([g('ao', 1), g('rough', .6), g('metal', 0)]), True); return im.filepath_raw
    if not os.path.exists(p):
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        key = {'diff': 'Diffuse', 'nor': 'nor_gl', 'arm': 'arm', 'disp': 'Displacement', 'rough': 'Rough'}[kind]
        if key not in f: key = next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
        fm = f[key]['1k']; get(fm['jpg' if 'jpg' in fm else 'png']['url'], p)
    return p


# ------------------------------------------------------------------ object helpers
def select(objs, active=None):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def bounds(o):
    co = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    return Vector(co.min(0)), Vector(co.max(0))


def apply(o):
    if not o.modifiers: return o
    select([o])
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def reduce(o, target, planar=False):
    n = tris(o)
    if n <= target: return o
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = target / n; m.use_collapse_triangulate = True
    return apply(o)


def join(objs, name):
    for o in objs:
        if o.data.users > 1: o.data = o.data.copy()
    select(objs)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o


def place(o, turn=0, size=None, height=None, width=None, scale=1.0, anchor='base', move=(0, 0, 0)):
    """Bake a transform into the mesh. turn in degrees about up; sizes in metres; anchor base|top|centre|keep."""
    me = o.data
    if turn: me.transform(Matrix.Rotation(math.radians(turn), 4, 'Z'))
    lo, hi = bounds(o); ext = hi - lo
    k = scale
    if size: k = size / max(ext)
    if height: k = height / ext.z
    if width: k = width / ext.x
    c = (lo + hi) / 2
    off = {'base': Vector((-c.x, -c.y, -lo.z)), 'top': Vector((-c.x, -c.y, -hi.z)), 'centre': Vector(-c), 'keep': Vector()}[anchor]
    S = Matrix.Diagonal((*k, 1)) if isinstance(k, (tuple, list)) else Matrix.Scale(k, 4)
    me.transform(Matrix.Translation(hgb.g2b(*move)) @ S @ Matrix.Translation(off)); me.update()
    return o


def copy(o, name):
    c = o.copy(); c.data = o.data.copy(); c.name = name; c.data.name = name
    bpy.context.scene.collection.objects.link(c); return c


def keep(o, **extra):
    for k, v in extra.items(): o[k] = v
    if o not in OUT: OUT.append(o)
    return o


def drop(o):
    if o in OUT: OUT.remove(o)
    bpy.data.objects.remove(o)


# ------------------------------------------------------------------ images
def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)


def image(name, a, data=False, alpha=False):
    """A Blender image from an (h, w, c) array with row 0 at the bottom."""
    if a.ndim == 2: a = np.dstack([a, a, a])
    if a.shape[2] == 3: a = np.dstack([a, np.ones(a.shape[:2], np.float32)])
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=bool(alpha))
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    p = f'{TMP}/{name}.png'; im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    return im


def shrink(im, px):
    w, h = im.size
    if max(w, h) > px:
        k = px / max(w, h); im.scale(max(4, int(w * k)), max(4, int(h * k)))
    return im


def regrade(im, name, sat=1.0, gain=1.0, to=None, contrast=1.0, mixk=1.0):
    a = pixels(im); c = a[..., :3]
    L = (c @ np.array([.3, .59, .11], np.float32))[..., None]; g = L + (c - L) * sat
    m = g.reshape(-1, 3).mean(0); g = m + (g - m) * contrast
    if to: t = np.array([int(to[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32); g = g * (t / np.maximum(m, .02))
    g = c + (g * gain - c) * mixk
    return image(name, np.dstack([g, a[..., 3]]), alpha=im.channels == 4 and a[..., 3].min() < .99)


def textured(name, col=None, nor=None, orm=None, emit=None, emit_k=1.0, rough=.6, metal=0.0, alpha=False, double=False, **extra):
    """A glTF-ready material. orm: occlusion, roughness, metal."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    def node(im):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    if col:
        n = node(col); nt.links.new(n.outputs['Color'], b.inputs['Base Color'])
        if alpha: nt.links.new(n.outputs['Alpha'], b.inputs['Alpha'])
    if nor:
        n = node(nor); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if orm:
        n = node(orm); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(n.outputs['Color'], s.inputs['Color'])
        nt.links.new(s.outputs['Green'], b.inputs['Roughness']); nt.links.new(s.outputs['Blue'], b.inputs['Metallic'])
        g = bpy.data.node_groups.get('glTF Material Output')
        if not g:
            g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g; nt.links.new(s.outputs['Red'], gn.inputs['Occlusion'])
    if emit:
        n = node(emit); nt.links.new(n.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit_k
    m.use_backface_culling = not double
    for k, v in extra.items(): m[k] = v
    return m


# ------------------------------------------------------------------ scans
def scan(name, src, tris=None, tex=512, only=None, skip=None, grade=None, kind=None, nor=True, orm=True, add=True, extra=None, **where):
    """Import a Poly Haven model, reduce it and shrink its maps. `only`/`skip` filter source object names."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=fetch(src))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        if o.data.users > 1: o.data = o.data.copy()
        w = o.matrix_world.copy(); o.parent = None; o.data.transform(w); o.matrix_world = Matrix.Identity(4)
    chosen = [o for o in meshes if (not only or any(s in o.name for s in ([only] if isinstance(only, str) else only))) and not (skip and any(s in o.name for s in ([skip] if isinstance(skip, str) else skip)))]
    if not chosen: raise RuntimeError(f'{src}: nothing matches {only}; have {[o.name for o in meshes]}')
    for o in new:
        if o not in chosen: bpy.data.objects.remove(o)
    for o in chosen:
        for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[1])
        if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'
    o = join(chosen, name)
    # weld so that reduction keeps the surface closed
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    n0 = globals()['tris'](o)
    if tris: reduce(o, tris)
    place(o, **where)
    for i, slot in enumerate(o.material_slots):
        m = slot.material
        if not m: continue
        key = f'{src}_{m.name.split(".")[0]}_{tex}_{json.dumps(grade) if grade else ""}'
        done = bpy.data.materials.get('S_' + key)
        if not done:
            done = m.copy(); done.name = 'S_' + key; nt = done.node_tree
            b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            for n in list(nt.nodes):
                if n.type != 'TEX_IMAGE' or not n.image: continue
                fn = (n.image.filepath or n.image.name).lower()
                isn = 'nor' in fn; isr = any(s in fn for s in ('arm', 'rough', 'metal', '_ao', 'spec'))
                if (isn and not nor) or (isr and not orm):
                    if isr and b: b.inputs['Roughness'].default_value = .7; b.inputs['Metallic'].default_value = 0
                    nt.nodes.remove(n); continue
                im = n.image.copy(); im.name = f'{name}_{i}_{os.path.basename(fn)[:24]}'
                shrink(im, tex if not (isn or isr) else max(128, tex // 2 if tex > 256 else tex))
                if grade and not (isn or isr) and 'alpha' not in fn and 'opacity' not in fn: im = regrade(im, im.name + 'g', **grade)
                n.image = im
            if b:
                for s in ('Transmission Weight', 'Coat Weight', 'Sheen Weight', 'Specular IOR Level'):
                    if s in b.inputs:
                        for l in list(b.inputs[s].links): nt.links.remove(l)
                if 'Transmission Weight' in b.inputs and b.inputs['Transmission Weight'].default_value > 0:
                    b.inputs['Transmission Weight'].default_value = 0; b.inputs['Alpha'].default_value = .35
                if 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = 0
                if 'Sheen Weight' in b.inputs: b.inputs['Sheen Weight'].default_value = 0
            done['wear'] = 0; done['dirt'] = .15; done['imperfections'] = .3
            if kind: done['kind'] = kind
            for k, v in (extra or {}).items(): done[k] = v
        slot.material = done
    lo, hi = bounds(o)
    print(f'scan {name} <- {src}: {n0} -> {globals()["tris"](o)} tris, {hi.x - lo.x:.2f} x {hi.z - lo.z:.2f} x {hi.y - lo.y:.2f} m, {len(o.material_slots)} mats', flush=True)
    return keep(o) if add else o


def parts(src):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=fetch(src))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == 'MESH': print('PART', src, o.name, tris(o), [round(v, 2) for v in o.dimensions], [s.material.name for s in o.material_slots if s.material])
        bpy.data.objects.remove(o)


# ------------------------------------------------------------------ materials to bake
def mat(name, color='#808080', rough=.5, metal=0.0, tex=None, tile=1.0, var=.12, bump=.3, grain=None, wear=0.0, wear_col='#b0a898', emit=None, keep_col=False, rot=0):
    """A procedural or scan-based material that bake() flattens into the atlas.
    tex: Poly Haven texture id, box-projected every `tile` metres and recoloured to `color` unless keep_col.
    grain: 'wood' | 'weave' | 'brush' | 'speck' procedural detail. wear: lighter, rougher edges."""
    full = 'B_' + name
    if full in bpy.data.materials: return bpy.data.materials[full]
    m = bpy.data.materials.new(full); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links.new
    b = N['Principled BSDF']; base = (*hgb.srgb(color), 1)
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); L(tc.outputs['Object'], mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (1 / tile,) * 3; mp.inputs['Rotation'].default_value = (0, 0, math.radians(rot))

    def mixc(a, c, fac, mode='MIX'):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode
        for s, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], c)):
            if isinstance(v, bpy.types.NodeSocket): L(v, s)
            else: s.default_value = v
        return n.outputs[2]

    def math_(op, a, c=0.0):
        n = N.new('ShaderNodeMath'); n.operation = op
        for s, v in ((n.inputs[0], a), (n.inputs[1], c)):
            if isinstance(v, bpy.types.NodeSocket): L(v, s)
            else: s.default_value = v
        return n.outputs[0]

    def nz(scale, detail=4, stretch=(1, 1, 1)):
        v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; L(tc.outputs['Object'], v.inputs[0]); v.inputs[1].default_value = stretch
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; L(v.outputs[0], n.inputs['Vector'])
        return n.outputs[0]

    height = None
    if tex:
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(texfile(tex), check_existing=True); t.projection = 'BOX'; t.projection_blend = .2
        L(mp.outputs[0], t.inputs['Vector'])
        bw = N.new('ShaderNodeRGBToBW'); L(t.outputs['Color'], bw.inputs[0]); height = bw.outputs[0]
        if keep_col: col = mixc(t.outputs['Color'], base, 1.0, 'MULTIPLY')
        else:
            px = pixels(t.image)[::16, ::16, :3]; mean = float(((px ** 2.2) @ np.array([.2126, .7152, .0722])).mean())
            k = math_('DIVIDE', bw.outputs[0], max(mean, .01)); k = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', k, 1.0), 1 + var * 3 if var != .12 else 1.0), 1.0)
            col = mixc(base, k, 1.0, 'MULTIPLY')
    else:
        col = base
        if grain == 'wood':
            w = N.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 9; w.inputs['Distortion'].default_value = 7; w.inputs['Detail'].default_value = 3
            v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; L(tc.outputs['Object'], v.inputs[0]); v.inputs[1].default_value = (.25, 3, 3); L(v.outputs[0], w.inputs['Vector'])
            height = math_('ADD', math_('MULTIPLY', w.outputs[1], .5), math_('MULTIPLY', nz(30, 3, (.1, 2, 2)), .5))
        elif grain == 'weave': height = nz(260, 2)
        elif grain == 'brush': height = nz(60, 2, (.05, 8, 8))
        elif grain == 'speck': height = nz(90, 5)
        if height is not None: col = mixc(col, math_('ADD', math_('MULTIPLY', math_('SUBTRACT', height, .5), .9), 1.0), 1.0, 'MULTIPLY')
    if var:
        col = mixc(col, math_('ADD', math_('MULTIPLY', math_('SUBTRACT', nz(4, 4), .5), var * 3), 1.0), 1.0, 'MULTIPLY')
    r = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', nz(7, 3), .5), .25), rough)
    if wear:
        g = N.new('ShaderNodeNewGeometry'); e = N.new('ShaderNodeMapRange'); e.inputs[1].default_value = .52; e.inputs[2].default_value = .62; L(g.outputs['Pointiness'], e.inputs[0])
        e2 = math_('MULTIPLY', math_('MULTIPLY', e.outputs[0], nz(25, 4)), wear * 1.6)
        col = mixc(col, (*hgb.srgb(wear_col), 1), e2); r = math_('ADD', r, math_('MULTIPLY', e2, .2))
    if isinstance(col, bpy.types.NodeSocket): L(col, b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = col
    L(r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = metal
    if height is not None and bump:
        bn = N.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = min(1, bump * 1.5); bn.inputs['Distance'].default_value = .02; L(height, bn.inputs['Height']); L(bn.outputs['Normal'], b.inputs['Normal'])
    if emit: m['emit'] = emit
    return m


def _spread(objs):
    """Lay objects side by side so they don't occlude each other while baking."""
    x = 0
    for o in objs:
        lo, hi = bounds(o); o.location = (x - lo.x, 0, 0); x += hi.x - lo.x + 1.5


def bake(objs, name, px=1024, ao=.6, reach=.5, samples=24, floor=True, normal=True, density=None, add=True, **extra):
    """Unwrap `objs` into one atlas and bake their B_ materials to it. Other materials are left alone."""
    t0 = time.time(); sc = bpy.context.scene
    for o in objs:
        apply(o)
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    mats = []
    for o in objs:
        for s in o.material_slots:
            if s.material and s.material.name.startswith('B_') and s.material not in mats: mats.append(s.material)
    _spread(objs)
    # unwrap only the faces that will be baked
    select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT')
    for o in objs:
        bm = bmesh.from_edit_mesh(o.data)
        for f in bm.faces:
            mm = o.material_slots[f.material_index].material if o.material_slots else None
            f.select_set(bool(mm and mm.name.startswith('B_')))
        bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    if density:
        for o in objs:
            k = density.get(o.name)
            if not k: continue
            bm = bmesh.from_edit_mesh(o.data); uv = bm.loops.layers.uv.active
            for f in bm.faces:
                if f.select:
                    for l in f.loops: l[uv].uv *= k
            bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=max(.002, 4 / px), shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')

    def target(tag, data):
        im = bpy.data.images.new(f'{name}_{tag}', px, px, alpha=False, float_buffer=False)
        if data: im.colorspace_settings.name = 'Non-Color'
        return im

    def run(kind, im, n=1, **kw):
        for m in mats:
            nt = m.node_tree; t = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = im; nt.nodes.active = t
        # faces of other materials need a sink too
        for o in objs:
            for s in o.material_slots:
                mm = s.material
                if mm and mm not in mats:
                    mm.use_nodes = True; nt = mm.node_tree; t = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'
                    t.image = bpy.data.images.get('sink') or bpy.data.images.new('sink', 8, 8); nt.nodes.active = t
        sc.cycles.samples = n; select(objs); bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **kw)
        return pixels(im)[..., :3].copy()

    def emit_pass(im, what):
        saved = []
        for m in mats:
            nt = m.node_tree; b = nt.nodes['Principled BSDF']; out = nt.nodes['Material Output']; e = nt.nodes.new('ShaderNodeEmission')
            if what == 'col':
                s = b.inputs['Base Color']
                if s.links: nt.links.new(s.links[0].from_socket, e.inputs['Color'])
                else: e.inputs['Color'].default_value = s.default_value
            elif what == 'emit':
                e.inputs['Color'].default_value = (*hgb.srgb(m['emit']), 1) if 'emit' in m else (0, 0, 0, 1)
            else:
                c = nt.nodes.new('ShaderNodeCombineColor'); c.inputs[0].default_value = 1
                s = b.inputs['Roughness']
                if s.links: nt.links.new(s.links[0].from_socket, c.inputs[1])
                else: c.inputs[1].default_value = s.default_value
                c.inputs[2].default_value = b.inputs['Metallic'].default_value; nt.links.new(c.outputs[0], e.inputs['Color'])
            nt.links.new(e.outputs[0], out.inputs['Surface']); saved.append((nt, b, out, e))
        r = run('EMIT', im, 4)
        for nt, b, out, e in saved: nt.links.new(b.outputs[0], out.inputs['Surface']); nt.nodes.remove(e)
        return r

    col = emit_pass(target('c0', False), 'col')
    orm = emit_pass(target('m0', True), 'orm')
    em = emit_pass(target('e0', False), 'emit') if any('emit' in m for m in mats) else None
    nor = run('NORMAL', target('n0', True), 4) if normal else None
    ground = None
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=400, location=(100, 0, -0.002)); ground = bpy.context.object
    sc.world.light_settings.distance = reach
    occ = run('AO', target('a0', True), samples)[..., 0]
    if ground: bpy.data.objects.remove(ground)
    col = col * (1 - ao * .6 * (1 - occ[..., None]))
    orm[..., 0] = 1 - ao * (1 - occ)
    M = textured(name, image(name + '_c', col), image(name + '_n', nor, True) if nor is not None else None, image(name + '_m', orm[::2, ::2] if px > 1024 else orm, True),
                 image(name + '_e', em) if em is not None else None, **{'wear': 0, 'dirt': .15, 'imperfections': .4, **extra})
    for o in objs:
        o.location = (0, 0, 0); me = o.data
        old = [s.material for s in o.material_slots]; new = [M] + [m for m in old if m not in mats]
        idx = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', idx)
        remap = np.array([0 if m in mats else new.index(m) for m in old], np.int32)
        me.materials.clear()
        for m in new: me.materials.append(m)
        me.polygons.foreach_set('material_index', remap[idx]); me.update()
        if add: keep(o)
    print(f'baked {name} {px}px for {len(objs)} objects in {time.time() - t0:.0f}s', flush=True)
    return M


def lod(o, target, suffix='_lo'):
    """A cheaper copy sharing the same textures."""
    c = copy(o, o.name + suffix); reduce(c, target); return keep(c)


def export(path, quality=80):
    _finish()
    for o in bpy.data.objects:
        if o in OUT: o.location = (0, 0, 0)
    for m in bpy.data.materials:
        if m.node_tree and 'BAKE' in m.node_tree.nodes: m.node_tree.nodes.remove(m.node_tree.nodes['BAKE'])
    total = sum(tris(o) for o in OUT)
    print(f'{path}: {len(OUT)} models, {total} tris')
    vc = {'export_vertex_color': 'ACTIVE'} if any(o.get('vc') for o in OUT) else {}
    for m in bpy.data.materials:
        if 'tile' in m: del m['tile']
    for o in OUT:
        for k in ('_tiled', 'vc'):
            if k in o: del o[k]
    return hgb.export(path, OUT, quality=quality, export_texcoords=True, export_normals=True, export_tangents=False, **vc)


# ------------------------------------------------------------------ tiled scans with per-vertex occlusion
def _load(path, px, data=False):
    im = bpy.data.images.load(path, check_existing=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    shrink(im, px); a = pixels(im)[..., :3].copy(); bpy.data.images.remove(im); return a


def _hex(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def tiled(name, src, tile=1.0, to=None, px=512, rough=None, metal=0.0, sat=1.0, gain=1.0, contrast=1.0, bump=1.0, kind=None, double=False, **extra):
    """A repeating scanned material. Model UVs are in metres and are rescaled to `tile` on export."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    c = _load(texfile(src), px)
    L = (c @ np.array([.3, .59, .11], np.float32))[..., None]
    if to:  # recolour, keeping a set amount of the scan's variation
        d = (L - L.mean()) / max(float(L.std()), 1e-3); c = _hex(to) * np.clip(1 + d * .16 * contrast, .3, 2.2)
    else:
        c = L + (c - L) * sat; m = c.reshape(-1, 3).mean(0); c = m + (c - m) * contrast
    c = c * gain
    q = px if px <= 512 else px // 2
    n = _load(texfile(src, 'nor'), q); xy = n[..., :2] - .5
    s = float(xy.std()); xy = xy * min(6, max(.5, .07 / max(s, 1e-3))) * bump
    n = np.dstack([.5 + np.clip(xy, -.45, .45), n[..., 2]])
    try: arm = _load(texfile(src, 'arm'), q)
    except Exception: arm = np.dstack([np.ones((q, q)), np.full((q, q), .6), np.zeros((q, q))]).astype(np.float32)
    if rough is not None: arm[..., 1] = np.clip(arm[..., 1] - arm[..., 1].mean() + rough, .04, 1)
    arm[..., 2] = metal
    m = textured(name, image(name + '_c', c), image(name + '_n', n, True), image(name + '_m', arm, True), double=double, **{'wear': 0, 'dirt': .2, 'imperfections': .5, **({'kind': kind} if kind else {}), **extra})
    m['tile'] = tile
    return m


def plain(name, color, rough=.5, metal=0.0, glow=None, glow_k=1.0, **extra):
    """A flat material that still takes the renderer's imperfections."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    extra.pop('kind', None)
    m = hgb.pbr(name, color, rough, metal, glow, glow_k, **{'wear': 0, 'dirt': .15, 'imperfections': .6, **extra})
    m.use_backface_culling = True
    if not glow and not extra: m['fold'] = json.dumps([color, rough, metal])
    return m


def _fold():
    """Merge plain materials into a few shared ones, carrying their colour per vertex."""
    shared = {}
    def bucket(r, mt):
        key = ('metal', .22 if r < .3 else .4, 1.0) if mt > .5 else ('matte', .3 if r < .42 else .55 if r < .7 else .85, 0.0)
        if key not in shared:
            shared[key] = hgb.pbr(f'fold_{key[0]}{int(key[1] * 100)}', '#ffffff', key[1], key[2], wear=0, dirt=.15, imperfections=.6, kind='metal' if mt > .5 else 'plain'); shared[key]['vc'] = 1; shared[key].use_backface_culling = True
        return shared[key]
    for o in OUT:
        me = o.data; mats = [s.material for s in o.material_slots]
        if not any(m and 'fold' in m for m in mats): continue
        n = len(me.vertices); col = np.ones((n, 4), np.float32)
        if me.color_attributes: me.color_attributes[0].data.foreach_get('color', col.ravel())
        col = col[:, :3].copy(); new = []; remap = []
        for m in mats:
            t = bucket(*json.loads(m['fold'])[1:]) if m and 'fold' in m else m
            if t not in new: new.append(t)
            remap.append(new.index(t))
        base = [np.array(hgb.srgb(json.loads(m['fold'])[0]), np.float32) if m and 'fold' in m else None for m in mats]
        tint = np.ones((n, 3), np.float32); idx = []
        for p in me.polygons:
            b = base[p.material_index]
            if b is not None: tint[list(p.vertices)] = b
            idx.append(remap[p.material_index])
        me.materials.clear()
        for m in new: me.materials.append(m)
        me.polygons.foreach_set('material_index', idx); me.update()
        paint(o, col * tint)


def picture(name, path, px=1024, alpha=False, rough=.7, emit=0.0, **extra):
    """A material showing one prepared image (an absolute path or one under assets/)."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    if not os.path.isabs(path): path = os.path.join(hgb.ASSETS, path)
    im = bpy.data.images.load(path, check_existing=True); shrink(im, px)
    if alpha: im.alpha_mode = 'CHANNEL_PACKED'
    return textured(name, im, emit=im if emit else None, emit_k=emit or 1, rough=rough, alpha=alpha, double=alpha, **{'wear': 0, 'dirt': .1, **({'cut': .45} if alpha else {}), **extra})


def occlude(objs, reach=.3, rays=16, floor=0.0, k=.8, tint=None):
    """Bake ambient occlusion into vertex colours. tint(co) may return extra (n, 3) multipliers in game space."""
    import random
    from mathutils.bvhtree import BVHTree
    dirs = [(math.sqrt((i + .5) / rays) * math.cos(i * 2.4), math.sqrt((i + .5) / rays) * math.sin(i * 2.4), math.sqrt(1 - (i + .5) / rays)) for i in range(rays)]
    for o in objs:
        me = o.data; n = len(me.vertices)
        co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        no = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
        tree = BVHTree.FromPolygons([tuple(v) for v in co], [tuple(p.vertices) for p in me.polygons])
        ao = np.ones(n, np.float32); rnd = random.Random(3); eps = reach * .01
        for i in range(n):
            N = Vector(no[i]); 
            if N.length < .5: continue
            N.normalize(); T = N.orthogonal().normalized(); B = N.cross(T); a = rnd.random() * 6.28; T, B = T * math.cos(a) + B * math.sin(a), B * math.cos(a) - T * math.sin(a)
            q = Vector(co[i]) + N * eps; hit = 0.0
            for x, y, z in dirs:
                d = T * x + B * y + N * z; h = tree.ray_cast(q, d, reach); dist = h[3] if h[0] is not None else reach
                if floor is not None and d.z < -1e-3: dist = min(dist, max(0, (q.z - floor) / -d.z))
                hit += 1 - dist / reach
            ao[i] = 1 - k * hit / rays
        col = np.repeat(ao[:, None], 3, 1)
        if tint: col = col * tint(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1))
        paint(o, col)
    return objs


def paint(o, col):
    me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.hstack([np.clip(col, 0, 1), np.ones((len(col), 1))]).astype(np.float32).ravel())
    me.color_attributes.active_color = at; me.color_attributes.render_color_index = 0
    o['vc'] = 1
    return o


def normals(o, fn):
    """Replace shading normals. fn(co, no) in game space returns new normals."""
    me = o.data; n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    no = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
    g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    r = fn(g(co), g(no)); r = r / np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6)
    b = np.stack([r[:, 0], -r[:, 2], r[:, 1]], 1)
    for p in me.polygons: p.use_smooth = True
    me.normals_split_custom_set_from_vertices([tuple(v) for v in b])
    return o


def done(o, **kw):
    """Occlude and keep a model built from tiled and plain materials."""
    if kw is not None: occlude([o], **kw)
    return keep(o)


def _finish():
    _fold()
    for o in OUT:
        me = o.data; mats = [s.material for s in o.material_slots]
        if any(m and 'tile' in m for m in mats) and me.uv_layers and not o.get('_tiled'):
            uv = me.uv_layers[0].data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); a = a.reshape(-1, 2)
            for p in me.polygons:
                m = mats[p.material_index]
                if m and 'tile' in m: a[p.loop_start:p.loop_start + p.loop_total] /= m['tile']
            uv.foreach_set('uv', a.ravel()); o['_tiled'] = 1
        if o.get('vc'):
            for m in mats:
                if m and not m.name.startswith('srf_'): m['vc'] = 1


# ------------------------------------------------------------------ plants from cut-out cards
def cell(i, cols, rows, e=.004):
    """UV rectangle (v up) of cell i, counted from the top left."""
    c, r = i % cols, i // cols
    return (c / cols + e, 1 - (r + 1) / rows + e, (c + 1) / cols - e, 1 - r / rows - e)


def card(m, mat, uv, base, up, side, w, h, bend=0.0, n=1, anchor=.5, flip=False):
    """A card rising from `base` along `up`, `w` wide along `side`. anchor .5 centres it on base."""
    base, up, side = Vector(base), Vector(up).normalized(), Vector(side).normalized(); nrm = side.cross(up).normalized()
    u0, v0, u1, v1 = uv
    if flip: u0, u1 = u1, u0
    def f(u, v): return base + side * ((u - anchor) * w) + up * (v * h) + nrm * (bend * h * (v * v) + abs(u - .5) * bend * w * -.3)
    m.sheet(mat, 2 if bend else 1, n, f, (u0, v0, u1, v1), smooth=True)


def crown(o, centre, radii=(1, 1, 1), k=.85, lift=.25, dark=.55, only=None):
    """Shade foliage cards as one soft mass: normals point out of an ellipsoid and the inside is darker."""
    c = np.array(centre, np.float32); R = np.array(radii, np.float32)
    me = o.data; n = len(me.vertices); mask = np.ones(n, bool)
    if only is not None:
        mask[:] = False; ids = [i for i, s in enumerate(o.material_slots) if s.material in only]
        for p in me.polygons:
            if p.material_index in ids: mask[list(p.vertices)] = True
    def nf(co, no):
        d = (co - c) / R; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-4); d[:, 1] += lift
        r = no * (1 - k) + d * k; return np.where(mask[:, None], r, no)
    normals(o, nf)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); g = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    d = (g - c) / R; t = np.clip(np.linalg.norm(d, axis=1) * .8 + d[:, 1] * .3, 0, 1.2) / 1.2
    v = dark + (1 - dark) * t
    col = np.ones((n, 3), np.float32)
    if me.color_attributes:
        a = np.empty(n * 4, np.float32); me.color_attributes[0].data.foreach_get('color', a); col = a.reshape(-1, 4)[:, :3].copy()
    col[mask] = v[mask, None]
    return paint(o, col)


def foliage(name, path, px=1024, sway=.6, **extra):
    return picture(name, path, px, alpha=True, rough=.8, **{'leaf': sway or 1, 'kind': 'foliage', **extra})


def colours(o):
    me = o.data; n = len(me.vertices)
    if not me.color_attributes: return np.ones((n, 3), np.float32)
    a = np.empty(n * 4, np.float32); me.color_attributes[0].data.foreach_get('color', a); return a.reshape(-1, 4)[:, :3].copy()


def shaded(o, **kw):
    """Like done(), keeping the shading painted by Model.skin()."""
    c = colours(o); occlude([o], **kw); paint(o, colours(o) * c); return keep(o)


def leafcard(m, mat, uv, c, nrm, w, h=None, spin=0.0, shade=1.0, cup=0.0, flip=False, n=1):
    """A card centred on c facing nrm, with its own shade. cup bends its edges back."""
    h = h or w; c = Vector(c); nrm = Vector(nrm).normalized()
    up = Vector((0, 1, 0)) - nrm * nrm.y
    if up.length < .1: up = nrm.orthogonal()
    up.normalize(); side = up.cross(nrm)
    cs, sn = math.cos(spin), math.sin(spin); side, up = side * cs + up * sn, up * cs - side * sn
    u0, v0, u1, v1 = uv
    if flip: u0, u1 = u1, u0
    f = lambda u, v: c + side * ((u - .5) * w) + up * ((v - .5) * h) - nrm * (cup * w * ((u - .5) ** 2 + (v - .5) ** 2) * 2)
    m.skin(mat, n, n, f, shade if callable(shade) else (lambda u, v: shade), (u0, v0, u1, v1))


def mass(o, blobs, k=.85, lift=.2, only=None):
    """Point foliage normals out of the nearest of several ellipsoids [(centre, radii)]."""
    me = o.data; n = len(me.vertices); mask = np.ones(n, bool)
    if only is not None:
        mask[:] = False; ids = [i for i, s in enumerate(o.material_slots) if s.material in only]
        for p in me.polygons:
            if p.material_index in ids: mask[list(p.vertices)] = True
    C = np.array([b[0] for b in blobs], np.float32); R = np.array([b[1] if hasattr(b[1], '__len__') else (b[1],) * 3 for b in blobs], np.float32)
    def nf(co, no):
        d = (co[:, None] - C[None]) / R[None]; L = np.linalg.norm(d, axis=2); i = L.argmin(1)
        v = d[np.arange(n), i]; v /= np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-4)
        g = (co - C.mean(0)) / (R.max(0) + (C.max(0) - C.min(0)) * .5); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-4)
        v = v * .6 + g * .6; v[:, 1] += lift
        return np.where(mask[:, None], no * (1 - k) + v * k, no)
    return normals(o, nf)


def outside(tag, **extra):
    """A stand-in for a material the view supplies at runtime (Kit.model swap by tag)."""
    return hgb.surface('skin', tag, **extra)
