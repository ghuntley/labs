"""Builds every weapon model into games/the-matrix/assets/combat/weapons.glb.

    npm i --prefix /tmp/gt gltfpack
    blender -b --python tests/the-matrix/combat/build_weapons.py -- [--size 2048] [--preview /tmp/w] [--only pistol]

All weapons share one PBR atlas (base colour, occlusion/roughness/metal, normal), so each moving
part is a single draw call. gunsurf.py paints its wear, grime and engraved detail. Each weapon is a root node named after its id with children `body`,
optional `slide`, `mag`, `pump`, `spin`, `glow`, a simplified `lod`, and marker empties `muzzle`, `eject`, `gripL`.
"""
import bpy, bmesh, sys, os, math, argparse, shutil, subprocess, tempfile
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../tools'))
sys.dont_write_bytecode = True
import mxb
from mathutils.bvhtree import BVHTree
from gunkit import G, S, weighted_normals
import guns_def, gunsurf

ap = argparse.ArgumentParser()
ap.add_argument('--size', type=int, default=2048)
ap.add_argument('--samples', type=int, default=32)
ap.add_argument('--preview')
ap.add_argument('--only')
ap.add_argument('--draft', action='store_true', help='preview untextured shapes only')
ap.add_argument('--out', default='assets/combat/weapons.glb')
ap.add_argument('--quality', type=int, default=86)
ap.add_argument('--orm', type=int, default=2048, help='size of the occlusion/roughness/metal map')
ap.add_argument('--normal', type=int, default=2048, help='size of the normal map')
ap.add_argument('--color', type=int, default=2048, help='size of the colour map')
ap.add_argument('--cache', help='directory that keeps the baked atlas between runs')
ap.add_argument('--views', default='rl')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

class NB:
    def __init__(self, m):
        m.use_nodes = True; self.t = m.node_tree; self.t.nodes.clear()
    def n(self, kind, **kw):
        n = self.t.nodes.new(kind)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, sock)
        else: sock.default_value = v


# Every part of every gun: (gun index, material index, tag, round).
PARTS = []


def to_objects(g, gi, mats, offset):
    groups = {}
    for p in g.parts: groups.setdefault(p.group, []).append(p)
    objs = {}
    for name, parts in groups.items():
        bm = bmesh.new(); slots = []
        lay = bm.faces.layers.int.new('pid'); tl = bm.faces.layers.float.new('tex')
        for p in parts:
            if p.mat not in slots: slots.append(p.mat)
            pid = len(PARTS); PARTS.append((gi, gunsurf.NAMES.index(p.mat), p.tag, p.round))
            me = bpy.data.meshes.new('tmp'); p.bm.to_mesh(me); p.bm.free()
            for f in me.polygons: f.material_index = slots.index(p.mat)
            a = me.attributes.new('pid', 'INT', 'FACE'); a.data.foreach_set('value', [pid] * len(me.polygons))
            a = me.attributes.new('tex', 'FLOAT', 'FACE'); a.data.foreach_set('value', [p.tex] * len(me.polygons))
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-7)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='BEAUTY')
        for f in bm.faces: f.smooth = True
        for e in bm.edges:
            e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(3.2) < math.radians(50)
        me = bpy.data.meshes.new(f'{g.name}_{name}'); bm.to_mesh(me); bm.free()
        weighted_normals(me)
        for s in slots: me.materials.append(mats[s])
        o = bpy.data.objects.new(f'{g.name}_{name}', me); bpy.context.scene.collection.objects.link(o)
        o.location = offset; objs[name] = o
    return objs


# Handguns are seen closest and most often, so they get more texels per metre.
DENSITY = {'pistol': 2.4, 'deagle': 2.1, 'smg': 1.6, 'rifle': 1.15, 'shotgun': 1.15, 'minigun': 0.6, 'lightning_rifle': 0.75}


def hidden(ob):
    """Per object, the share of each face's surroundings that is open to view."""
    bm = bmesh.new()
    for k, o in ob.items():
        if k != 'glow': bm.from_mesh(o.data)
    tree = BVHTree.FromBMesh(bm); bm.free()
    dirs = [Vector((math.cos(i * 2.4) * math.sqrt(1 - (1 - (i + .5) / 12) ** 2), math.sin(i * 2.4) * math.sqrt(1 - (1 - (i + .5) / 12) ** 2), 1 - (i + .5) / 12)) for i in range(24)]
    out = {}
    for k, o in ob.items():
        if k == 'glow': continue
        vis = []
        for f in o.data.polygons:
            n = f.normal; q = n.to_track_quat('Z', 'Y'); c = f.center + n * 0.0004; free = tot = 0
            for d in dirs[::2]:
                w = q @ d; tot += 1
                if tree.ray_cast(c, w, 0.25)[0] is None: free += 1
            vis.append(free / tot)
        out[k] = vis
    return out


def unwrap(built):
    objs = [o for _, ob in built for k, o in ob.items() if k != 'glow']
    for o in objs: o.data.uv_layers.new(name='UVMap')
    mxb.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for g, ob in built:
        vis = hidden(ob)
        for k, o in ob.items():
            if k == 'glow': continue
            bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
            uv = bm.loops.layers.uv.active; tl = bm.faces.layers.float['tex']
            seen = set()
            for f0 in bm.faces:
                if f0.index in seen: continue
                isl, stack = [], [f0]; seen.add(f0.index)
                while stack:
                    f = stack.pop(); isl.append(f)
                    for l in f.loops:
                        r = l.link_loop_radial_next
                        if r.face.index in seen or r.face is f: continue
                        if (r[uv].uv - l.link_loop_next[uv].uv).length < 1e-6 and (r.link_loop_next[uv].uv - l[uv].uv).length < 1e-6:
                            seen.add(r.face.index); stack.append(r.face)
                area = sum(f.calc_area() for f in isl) or 1e-12
                v = max(vis[k][f.index] for f in isl) if len(isl) < 4 else sum(vis[k][f.index] * f.calc_area() for f in isl) / area
                # buried faces give their texels to the ones on show; moving parts keep more
                s = DENSITY.get(g.name, 1.0) * f0[tl] * (1.0 if v > 0.3 else (0.6 if k != 'body' else 0.3) if v < 0.08 else 0.7)
                for f in isl:
                    for l in f.loops: l[uv].uv *= s
            bm.to_mesh(o.data); bm.free()
    mxb.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.0022, margin_method='FRACTION', rotate=True, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    return objs


def proxy(objs):
    """One joined copy to bake, because Cycles bakes objects one at a time."""
    copies = []
    for o in objs:
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); copies.append(c)
    return mxb.join(copies, 'bake_proxy')


def bake_ao(obj, size, samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 0.035
    m = bpy.data.materials.new('bake'); b = NB(m); out = b.n('ShaderNodeOutputMaterial'); d = b.n('ShaderNodeBsdfDiffuse'); b.set(out.inputs[0], d.outputs[0])
    im = bpy.data.images.new('ao', size, size, alpha=False, float_buffer=True, is_data=True)
    t = b.n('ShaderNodeTexImage'); t.image = im; b.t.nodes.active = t
    obj.data.materials.clear(); obj.data.materials.append(m)
    mxb.select([obj]); bpy.ops.object.bake(type='AO', margin=4, use_clear=True)
    a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(-1, 4)[:, 0].copy()


def gather(objs):
    """Triangles in gun space (mm) and the convex edges wear starts from."""
    UV, P, N, PID, E = [], [], [], [], {}
    to_g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    for o in objs:
        me = o.data; me.calc_loop_triangles(); nt, nl, nv = len(me.loop_triangles), len(me.loops), len(me.vertices)
        co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = to_g(co.reshape(-1, 3)) * 1000
        cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = to_g(cn.reshape(-1, 3))
        uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
        tp = np.empty(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', tp)
        pid = np.empty(len(me.polygons), np.int32); me.attributes['pid'].data.foreach_get('value', pid)
        UV.append(uv[tl]); P.append(co[tv]); N.append(cn[tl]); PID.append(pid[tp])
        bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int['pid']
        for e in bm.edges:
            if len(e.link_faces) != 2: continue
            a = e.calc_face_angle_signed(0)
            # facets of a turned part are not edges
            if a < math.radians(65 if PARTS[e.link_faces[0][lay]][3] else 24): continue
            # skip slivers left by triangulation
            if min(f.calc_area() for f in e.link_faces) < 2e-8: continue
            E.setdefault(e.link_faces[0][lay], []).append((e.verts[0].co[:], e.verts[1].co[:]))
        bm.free()
    E = {k: to_g(np.array(v, np.float32)) * 1000 for k, v in E.items()}
    return np.concatenate(UV), np.concatenate(P), np.concatenate(N), np.concatenate(PID), E


def image(name, arr, data):
    size = arr.shape[0]
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False, is_data=data)
    if data: im.colorspace_settings.name = 'Non-Color'
    px = np.ones((size, size, 4), np.float32); px[..., :3] = arr
    im.pixels.foreach_set(px.ravel())
    return im


def bake(built, objs, size, samples):
    import time; t0 = time.time()
    log = lambda s: print(f'[{time.time() - t0:5.1f}s] {s}', flush=True)
    uv, P3, N3, pid, E = gather(objs)
    px_ = proxy(objs)
    for o in objs: o.hide_render = True
    ao = bake_ao(px_, size, samples); log('occlusion')
    bpy.data.objects.remove(px_)
    for o in objs: o.hide_render = False
    on, T, A_ = gunsurf.raster(size, uv, {'p': P3, 'n': N3})
    P, N = A_['p'], A_['n']; N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    log(f'raster, {len(on) / size / size:.0%} of the atlas used')
    # position change per texel along u and v
    e1, e2 = (P3[:, 1] - P3[:, 0]).astype(np.float64), (P3[:, 2] - P3[:, 0]).astype(np.float64)
    t1, t2 = ((uv[:, 1] - uv[:, 0]) * size).astype(np.float64), ((uv[:, 2] - uv[:, 0]) * size).astype(np.float64)
    det = t1[:, 0] * t2[:, 1] - t2[:, 0] * t1[:, 1]; det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
    du = ((e1 * t2[:, 1:] - e2 * t1[:, 1:]) / det).astype(np.float32); dv = ((e2 * t1[:, :1] - e1 * t2[:, :1]) / det).astype(np.float32)
    # soften sampling noise in the occlusion
    a2 = ao.reshape(size, size); ao = (a2 * 2 + np.roll(a2, 1, 0) + np.roll(a2, -1, 0) + np.roll(a2, 1, 1) + np.roll(a2, -1, 1))[on // size, on % size] / 6
    info = np.array([(p[0], p[1]) for p in PARTS], np.int32)
    tagid = {t: i for i, t in enumerate(sorted({p[2] for p in PARTS if p[2]}))}
    tags = np.array([tagid.get(p[2], -1) for p in PARTS], np.int32)
    part = pid[T]; gun, mat, tag = info[part, 0], info[part, 1], tags[part]
    col = np.zeros((len(on), 3), np.float32); orm = np.zeros((len(on), 3), np.float32); H = np.zeros(len(on), np.float32)
    for gi, (g, _) in enumerate(built):
        i = np.nonzero(gun == gi)[0]
        if not len(i): continue
        px = float(np.median(np.linalg.norm(du[T[i]], axis=1)))
        edge = gunsurf.edge_distance(P[i], part[i], {k: v for k, v in E.items() if PARTS[k][0] == gi}, 8 * g.k)
        S_ = gunsurf.blank(len(i))
        if g.etch:
            gunsurf.apply_etch(g.etch, S_, P[i], N[i], tag[i], tagid, px); gunsurf.zones(g.etch, S_, P[i])
        c, r, m, o, h = gunsurf.shade(P[i], N[i], mat[i], ao[i], edge, S_, g.k, px, gi * 13 + 1, g.wear)
        col[i] = c; orm[i] = np.stack([o, r, m], 1); H[i] = h
        log(f'{g.name}: {px:.2f} mm per texel')
    nrm = gunsurf.normals(size, on, P, N, H, T, du, dv)
    mask = np.zeros(size * size, bool); mask[on] = True; mask = mask.reshape(size, size)
    def full(a, fill):
        img = np.zeros((size * size, 3), np.float32); img[on] = a
        return gunsurf.dilate(img.reshape(size, size, 3), mask, 8, fill)
    res = {'color': image('wpn_color', full(gunsurf.srgb(col), (0.2, 0.2, 0.2)), False),
           'orm': image('wpn_orm', full(orm, (1, 0.5, 0)), True),
           'normal': image('wpn_normal', full(nrm * 0.5 + 0.5, (0.5, 0.5, 1)), True)}
    log('atlas')
    d = A.cache or tempfile.mkdtemp(); os.makedirs(d, exist_ok=True)
    for k, im in res.items():
        im.filepath_raw = os.path.join(d, k + '.png'); im.file_format = 'PNG'; im.save()
    return load_cache(d)


def load_cache(d):
    res = {}
    for k in ('color', 'orm', 'normal'):
        f = os.path.join(d, k + '.png')
        if not os.path.exists(f): return None
        im = bpy.data.images.load(f); im.name = 'wpn_' + k
        if k != 'color': im.colorspace_settings.name = 'Non-Color'
        res[k] = im
    return res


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
    mats = {k: mxb.mat(k, tuple(float(c) for c in m['col']), m['rough'], m['metal']) for k, m in gunsurf.MATS.items()}
    built = []
    for i, fn in enumerate(guns_def.ALL):
        if A.only and fn.__name__ not in A.only.split(','): continue
        g = fn(); built.append((g, to_objects(g, len(built), mats, (i * 3.0, i * 3.0, 0))))
        print(g.name, mxb.tris(list(built[-1][1].values())), 'tris', flush=True)
    if A.draft:
        bpy.context.view_layer.update(); preview(built, A.preview or '/tmp/w'); return
    objs = unwrap(built)
    tex = load_cache(A.cache) if A.cache else None
    if not tex: tex = bake(built, objs, A.size, A.samples)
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
        for k in ('pid', 'tex'): o.data.attributes.remove(o.data.attributes[k])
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
