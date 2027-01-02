# Simplifies scanned props (and props baked by land_bake.py) and packs them with one atlas
# in the props.bin format. Unlike props.py it keeps every material of a model, each in its
# own cell, and can split a set of scans into separate props.
#   blender -b --python land_props.py -- <work dir> <pack name>     (simplify)
#   python land_props.py <work dir> <pack name> <assets/ext/land>   (pack)
import sys, os, json, math

# pack: { name: (source, triangles, cell in 128px units, options) }
# options: pick = index of one object in a set, h = height to scale to, s = scale, ry = turn in degrees
PACKS = {
    'street': {
        'basket2': ('basket2', 500, 2, {}), 'bucket': ('bucket', 400, 1, {}), 'tallcrate': ('tallcrate', 500, 2, {}),
        'stool': ('stool', 400, 1, {}), 'pot': ('pot', 400, 1, {}), 'claypot': ('claypot', 300, 1, {}), 'ladder': ('ladder', 500, 1, {}),
        'broom': ('broom', 300, 1, {}), 'handcart': ('handcart', 700, 2, {}), 'bin': ('bin', 600, 2, {'pick': 0}), 'trashbag': ('trashbag', 300, 1, {}),
        'aircon': ('aircon', 500, 2, {'pick': 0}), 'utility': ('utility', 400, 2, {}), 'pcrate': ('pcrate', 500, 1, {}), 'carton': ('carton', 200, 1, {}),
        'hydrant': ('hydrant', 600, 1, {'pick': 0}), 'planter': ('planter', 500, 2, {}), 'chalkboard': ('chalkboard', 300, 1, {}),
    },
}

def simplify(work, pack):
    import bpy, bmesh, numpy as np
    out = f'{work}/props_{pack}'; os.makedirs(out, exist_ok=True); meta = {}
    for name, (src, budget, cell, o) in PACKS[pack].items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=f'{work}/models/{src}/{src}.gltf')
        objs = sorted([q for q in bpy.context.scene.objects if q.type == 'MESH'], key=lambda q: q.name)
        if 'pick' in o: objs = [objs[min(o['pick'], len(objs) - 1)]]
        for q in objs:
            q.data = q.data.copy(); mw = q.matrix_world.copy(); q.parent = None; q.data.transform(mw); q.matrix_world.identity()
        bpy.ops.object.select_all(action='DESELECT')
        for q in objs: q.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        def image(mat):
            if not mat or not mat.node_tree: return None
            for n in mat.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    st = [l.from_node for l in n.inputs['Base Color'].links]
                    while st:
                        k = st.pop()
                        if k.type == 'TEX_IMAGE' and k.image: return bpy.path.abspath(k.image.filepath)
                        st += [l.from_node for i in k.inputs for l in i.links]
            return None
        imgs = [image(m) for m in ob.data.materials]
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not imgs or not imgs[f.material_index]], context='FACES')
        bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(ob.data); bm.free()
        n = len(ob.data.polygons)
        if n > budget:
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = budget / n; md.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='d')
        me = ob.data; me.calc_loop_triangles()
        try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception: pass
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(o.get('sharp', 55)))
        uvl = me.uv_layers.active.data; cn = me.corner_normals
        used = sorted({imgs[t.material_index] for t in me.loop_triangles})
        key = {}; P, N, UV, I, T = [], [], [], [], []
        for t in me.loop_triangles:
            ti = used.index(imgs[t.material_index])
            for li in t.loops:
                vi = me.loops[li].vertex_index; uv = uvl[li].uv; nn = cn[li].vector
                k = (vi, ti, round(uv.x, 3), round(uv.y, 3), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
                if k not in key:
                    key[k] = len(P); c = me.vertices[vi].co
                    P.append((c.x, c.z, -c.y)); N.append((nn.x, nn.z, -nn.y)); UV.append((uv.x, uv.y)); T.append(ti)
                I.append(key[k])
        P = np.array(P, np.float32); N = np.array(N, np.float32)
        if o.get('ry'):
            a = math.radians(o['ry']); R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]], np.float32); P = P @ R.T; N = N @ R.T
        lo, hi = P.min(0), P.max(0); P -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
        P *= (o['h'] / (hi[1] - lo[1])) if 'h' in o else o.get('s', 1)
        np.savez(f'{out}/{name}.npz', p=P, n=N, uv=np.array(UV, np.float32), i=np.array(I, np.uint32), t=np.array(T, np.int32))
        meta[name] = dict(imgs=used, cell=cell, src=src, gltf=f'{work}/models/{src}/{src}.gltf')
        print('PROP', name, len(I) // 3, [round(float(v), 2) for v in P.max(0) - P.min(0)], len(used), flush=True)
    json.dump(meta, open(f'{out}/meta.json', 'w'))

def pack(work, pack, dst):
    import numpy as np
    from PIL import Image
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from pack import Pack
    src = f'{work}/props_{pack}'; meta = json.load(open(f'{src}/meta.json'))
    def maps(m, img):
        if 'maps' in m: return [Image.open(p) for p in m['maps']]
        root = os.path.dirname(m['gltf']); g = json.load(open(m['gltf']))
        f = lambda t: os.path.join(root, g['images'][g['textures'][t['index']]['source']]['uri'])
        c = Image.open(img).convert('RGBA')
        for mt in g['materials']:
            p = mt.get('pbrMetallicRoughness', {})
            if 'baseColorTexture' not in p or os.path.basename(f(p['baseColorTexture'])) != os.path.basename(img): continue
            n = Image.open(f(mt['normalTexture'])).convert('RGB') if 'normalTexture' in mt else Image.new('RGB', (8, 8), (128, 128, 255))
            if 'metallicRoughnessTexture' in p:
                a = np.asarray(Image.open(f(p['metallicRoughnessTexture'])).convert('RGB')).astype(np.float32)
                a[..., 0] = np.asarray(Image.open(f(mt['occlusionTexture'])).convert('RGB').resize(a.shape[1::-1]))[..., 0] if 'occlusionTexture' in mt else 255
                a[..., 1] *= p.get('roughnessFactor', 1); a[..., 2] *= p.get('metallicFactor', 1)
                return [c, n, Image.fromarray(a.astype(np.uint8))]
            return [c, n, Image.new('RGB', (8, 8), (255, int(255 * p.get('roughnessFactor', 1)), int(255 * p.get('metallicFactor', 1))))]
        raise SystemExit(f'no material for {img}')
    cells = {}
    for name, m in meta.items():
        k = len(m['imgs']); c = m['cell'] if k == 1 else max(1, m['cell'] - (1 if k > 2 else 0))
        for img in m['imgs']:
            if img not in cells or cells[img][0] < c: cells[img] = (c, m)
    U = 128; area = sum(c * c for c, _ in cells.values()); G = 8
    while G * G < area: G *= 2
    while True:
        occ = np.zeros((G, G), bool); at = {}
        for img in sorted(cells, key=lambda i: -cells[i][0]):
            c = cells[img][0]; pos = next(((x, y) for y in range(G - c + 1) for x in range(G - c + 1) if not occ[y:y + c, x:x + c].any()), None)
            if pos is None: break
            occ[pos[1]:pos[1] + c, pos[0]:pos[0] + c] = True; at[img] = pos
        if len(at) == len(cells): break
        G *= 2
    S = U * G; pad = 4
    sheets = [Image.new('RGBA', (S, S), (90, 90, 90, 255)), Image.new('RGB', (S, S), (128, 128, 255)), Image.new('RGB', (S, S), (255, 180, 0))]
    for img, (x, y) in at.items():
        c, m = cells[img]; s = c * U
        for i, (sh, im) in enumerate(zip(sheets, maps(m, img))):
            im = im.convert(sh.mode)
            if i == 0 and m.get('gain'): a = np.asarray(im).astype(np.float32); a[..., :3] *= m['gain']; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
            sh.paste(im.resize((s, s), Image.BILINEAR), (x * U, y * U)); sh.paste(im.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (x * U + pad, y * U + pad))
    pk = Pack(models={}); P, N, UV, I = [], [], [], []; vo = io = 0
    for name, m in meta.items():
        d = np.load(f'{src}/{name}.npz'); uv = np.clip(d['uv'], 0, 1); t = d['t'] if 't' in d else np.zeros(len(uv), int); out = np.zeros_like(uv)
        for j, img in enumerate(m['imgs']):
            (x, y), s = at[img], cells[img][0] * U; k = t == j
            out[k, 0] = (x * U + pad + uv[k, 0] * (s - 2 * pad)) / S; out[k, 1] = (y * U + pad + (1 - uv[k, 1]) * (s - 2 * pad)) / S
        p = d['p']; lo, hi = p.min(0), p.max(0); ext = np.maximum(hi - lo, 1e-4)
        assert len(p) < 65536, name
        P.append(np.round((p - lo) / ext * 65535).astype(np.uint16)); N.append(np.round(d['n'] * 127).astype(np.int8)); UV.append(np.round(out * 65535).astype(np.uint16)); I.append(d['i'].astype(np.uint16))
        pk.meta['models'][name] = dict(v=[vo, len(p)], i=[io, len(d['i'])], lo=[round(float(v), 4) for v in lo], ext=[round(float(v), 4) for v in ext], marks=m.get('marks', {}))
        vo += len(p); io += len(d['i'])
    for k, a in (('p', P), ('n', N), ('uv', UV), ('i', I)): pk.add(k, np.concatenate(a))
    os.makedirs(dst, exist_ok=True); pk.save(f'{dst}/{pack}.bin')
    opaque = np.asarray(sheets[0])[..., 3].min() > 250
    (sheets[0].convert('RGB') if opaque else sheets[0]).save(f'{dst}/{pack}.webp', quality=80, method=6)
    half = (max(512, S // 2),) * 2 if S > 2048 else (S, S)
    sheets[1].resize(half, Image.LANCZOS).save(f'{dst}/{pack}_n.webp', quality=75, method=6); sheets[2].resize((S // 2, S // 2), Image.LANCZOS).save(f'{dst}/{pack}_r.webp', quality=80, method=6)
    print(pack, S, vo, 'verts', io // 3, 'tris', sum(os.path.getsize(f'{dst}/{pack}{e}') for e in ('.bin', '.webp', '_n.webp', '_r.webp')) // 1024, 'KB')

if __name__ == '__main__':
    if '--' in sys.argv: simplify(*sys.argv[sys.argv.index('--') + 1:][:2])
    else: pack(*sys.argv[1:4])
