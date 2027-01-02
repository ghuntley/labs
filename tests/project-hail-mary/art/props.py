"""Packs scanned CC0 props from Poly Haven into props.bin and one texture atlas.
  blender -b --python props.py      (decimate, dump to WORK)
  python3 props.py                  (assemble atlas and pack)"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from pack import Pack, SRC, OUT, WORK

# name: (source, tris, atlas px, only-node substring)
PROPS = {
    'boulder': ('boulder_01', 900, 256), 'boulder2': ('namaqualand_boulder_02', 900, 256), 'boulder3': ('namaqualand_boulder_03', 900, 256),
    'pebble': ('moon_rock_01', 400, 128), 'pebble2': ('moon_rock_03', 400, 128),
    'schair': ('SchoolChair_01', 900, 128), 'sdesk': ('SchoolDesk_01', 900, 256), 'chalk': ('standing_chalkboard_01', 500, 256), 'wclock': ('wall_clock', 500, 128),
    'scope': ('industrial_microscope', 1800, 256), 'chem': ('chemistry_set', 3000, 256), 'burner': ('bunsen_burner', 500, 128),
    'laptop': ('classic_laptop', 1200, 256), 'tape': ('measuring_tape_01', 400, 128), 'instr': ('vintage_spacecraft_instrument', 1200, 256),
    'board': ('circuit_board', 800, 128), 'meter': ('retro_multimeter', 800, 128),
    'odesk': ('metal_office_desk', 1400, 256), 'stool': ('metal_stool_01', 800, 128), 'stool2': ('metal_stool_02', 700, 128),
    'rack': ('steel_frame_shelves_01', 1400, 256), 'drawers': ('drawer_cabinet', 1600, 256), 'cart': ('tool_cart', 1800, 256),
    'chest': ('metal_tool_chest', 1000, 128), 'toolbox': ('metal_toolbox', 700, 128), 'exting': ('korean_fire_extinguisher_01', 700, 128),
    'medkit': ('medical_box', 500, 128), 'clip': ('clipboard', 300, 128), 'pads': ('office_notepads', 400, 128),
    'sofa': ('sofa_02', 1400, 256), 'armchair': ('modern_arm_chair_01', 1400, 256), 'mtable': ('modern_coffee_table_01', 700, 128),
    'plant': ('potted_plant_04', 1200, 128), 'barstool': ('bar_chair_round_01', 900, 128), 'darts': ('dartboard', 500, 128),
    'chair': ('dining_chair_02', 900, 128), 'seccam': ('security_camera_01', 600, 128), 'box': ('cardboard_box_01', 400, 128),
    'pcrate': ('plastic_crate_01', 900, 128), 'gen': ('portable_generator', 1600, 256), 'pbox': ('power_box_01', 900, 128),
    'ubox': ('utility_box_01', 700, 128), 'tank': ('propane_tank', 600, 128), 'drum': ('Barrel_01', 500, 128),
    'wrench': ('adjustable_wrench', 400, 64), 'hammer': ('cross_pein_hammer', 300, 64), 'drill': ('Drill_01', 500, 128), 'buoy': ('lifebuoy', 700, 128),
    'barrier': ('concrete_road_barrier', 500, 128), 'lamp': ('hanging_industrial_lamp', 700, 128), 'shelf': ('wooden_bookshelf_worn', 1000, 256),
}
D = f'{WORK}/props'; os.makedirs(D, exist_ok=True)


def extract():
    import bpy
    for name, (src, tris, px, *only) in PROPS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=f'{SRC}/ph/m/{src}/{src}.gltf')
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and (not only or only[0] in o.name)]
        total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
        V, N, UV, MI, mats = [], [], [], [], []
        import bmesh
        for o in objs:
            if total > tris:
                o.data = o.data.copy(); bm = bmesh.new(); bm.from_mesh(o.data)
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 2e-4); bm.to_mesh(o.data); bm.free()
                md = o.modifiers.new('d', 'DECIMATE'); md.ratio = max(0.01, tris / total)
            dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles()
            W = np.array(o.matrix_world); nv = len(me.vertices)
            co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]
            nt = len(me.loop_triangles)
            if not nt: continue
            li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
            vi = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
            mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
            nl = len(me.loops); uv = np.zeros(nl * 2)
            if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
            cn = np.empty(nl * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ W[:3, :3].T
            remap = []
            for s in o.material_slots:
                mn = s.material.name if s.material else ''
                if mn not in mats: mats.append(mn)
                remap.append(mats.index(mn))
            V.append(co[vi]); N.append(cn[li]); UV.append(uv.reshape(-1, 2)[li]); MI.append(np.repeat(np.array(remap or [0])[mi], 3))
        V, N = np.concatenate(V), np.concatenate(N)
        g = lambda a: np.column_stack([a[:, 0], a[:, 2], -a[:, 1]])
        np.savez(f'{D}/{name}.npz', V=g(V), N=g(N), UV=np.concatenate(UV), MI=np.concatenate(MI), mats=np.array(mats))
        print(name, len(V) // 3, flush=True)


def assemble():
    from PIL import Image
    A = 2048
    alb = Image.new('RGB', (A, A), (90, 90, 90)); nor = Image.new('RGB', (A, A), (128, 128, 200))
    # shelf packing, largest first; one shared tile per (source, material)
    tiles, order = {}, []
    data = {n: np.load(f'{D}/{n}.npz') for n in PROPS}
    for n, (src, tris, px, *_) in PROPS.items():
        d = data[n]; used = sorted(set(d['MI'].tolist()))
        for mi in used:
            key = (src, str(d['mats'][mi]) if len(d['mats']) else '')
            if key not in tiles: tiles[key] = None; order.append((px if len(used) == 1 else max(64, px // 2 if len(used) > 2 else px), key))
    order.sort(key=lambda t: -t[0])
    def layout(scale):
        x = y = rowh = 0; out = {}
        for px, key in order:
            s = int(px * scale)
            if x + s > A: x = 0; y += rowh; rowh = 0
            if y + s > A: return None
            out[key] = (x, y, s); x += s; rowh = max(rowh, s)
        return out
    for sc in (1.5, 1.25, 1, 0.75, 0.5):
        tiles = layout(sc)
        if tiles: break
    print('atlas scale', sc, len(tiles))
    PAD = 4; met = Image.new('RGB', (A, A), (0, 200, 0))
    from fetch import relief_from_normals
    from scipy import ndimage
    # how deep the relief of each prop runs, as a share of the deepest
    DEEP = {'boulder_01': 1, 'namaqualand_boulder_02': 1, 'namaqualand_boulder_03': 1, 'moon_rock_01': 1, 'moon_rock_03': 1, 'concrete_road_barrier': 0.7, 'wooden_bookshelf_worn': 0.4, 'sofa_02': 0.35}
    for (src, mn), (x, y, s) in tiles.items():
        j = json.load(open(f'{SRC}/ph/m/{src}/{src}.gltf'))
        mat = next((m for m in j['materials'] if m.get('name') == mn), j['materials'][0])
        def img(ref):
            if not ref: return None
            uri = j['images'][j['textures'][ref['index']]['source']]['uri']
            return Image.open(f'{SRC}/ph/m/{src}/{uri}').convert('RGB').resize((s - 2 * PAD, s - 2 * PAD), Image.LANCZOS)
        pbr = mat.get('pbrMetallicRoughness', {})
        a = img(pbr.get('baseColorTexture')); n = img(mat.get('normalTexture')); r = img(pbr.get('metallicRoughnessTexture'))
        k = s - 2 * PAD
        a = np.asarray(a, float) if a else np.ones((k, k, 3)) * np.array(pbr.get('baseColorFactor', [0.6] * 4)[:3]) * 255
        r = np.asarray(r, float) if r else np.ones((k, k, 3)) * [255, pbr.get('roughnessFactor', 0.7) * 255, 0]
        n = np.asarray(n, float) if n else np.ones((k, k, 3)) * [128, 128, 255]
        a = a * (0.6 + 0.4 * r[..., :1] / 255)
        nn = np.dstack([n[..., 0], n[..., 1], r[..., 1]])
        m = r[..., 2] * pbr.get('metallicFactor', 1.0)
        hgt = relief_from_normals(n); hgt = hgt - ndimage.gaussian_filter(hgt, k / 12)
        lo_, hi_ = np.percentile(hgt, [2, 98]); hgt = np.clip((hgt - lo_) / max(hi_ - lo_, 1e-6), 0, 1) ** 0.8
        mm = np.dstack([m, hgt * 255, np.full_like(hgt, DEEP.get(src, 0.2) * 255)])
        met.paste(Image.fromarray(np.pad(mm.clip(0, 255).astype(np.uint8), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')), (x, y))
        for im, arr in ((alb, a), (nor, nn)):
            im.paste(Image.fromarray(np.pad(arr.clip(0, 255).astype(np.uint8), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')), (x, y))
    alb.save(f'{OUT}/props_a.webp', quality=80); nor.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/props_n.webp', quality=80)
    met.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/props_m.webp', quality=80)
    pk = Pack(models={})
    for n, (src, *_) in PROPS.items():
        d = data[n]; V, N, UV, MI = d['V'] * {'rack': 0.1, 'laptop': 0.6}.get(n, 1), d['N'], d['UV'].copy(), d['MI']
        lo, hi = V.min(0), V.max(0); V = V - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; lo, hi = V.min(0), V.max(0)
        c = (lo + hi) / 2; e = float((hi - lo).max() / 2)
        out = np.zeros_like(UV)
        for mi in set(MI.tolist()):
            x, y, s = tiles[(src, str(d['mats'][mi]) if len(d['mats']) else '')]; sel = MI == mi; k = s - 2 * PAD
            u = np.clip(UV[sel], 0, 1)
            out[sel, 0] = (x + PAD + u[:, 0] * k) / A; out[sel, 1] = (y + PAD + (1 - u[:, 1]) * k) / A
        N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        qp = (np.round((V - c) / e * 4095) * 8).astype(np.int16); qn = (np.round(N * 40) * 3).astype(np.int8); qu = np.round(out * 65535).astype(np.uint16)
        rec = np.concatenate([qp.view(np.uint8).reshape(-1, 6), qn.view(np.uint8), qu.view(np.uint8).reshape(-1, 4)], 1)
        _, first, inv = np.unique(rec, axis=0, return_index=True, return_inverse=True)
        pk.add(n + '.p', qp[first]); pk.add(n + '.n', qn[first]); pk.add(n + '.uv', qu[first]); pk.add(n + '.i', inv.reshape(-1), np.uint16)
        pk.meta['models'][n] = dict(c=[round(float(v), 4) for v in c], e=round(e, 5), lo=[round(float(v), 3) for v in lo], hi=[round(float(v), 3) for v in hi])
        print(n, (hi - lo).round(2))
    pk.save('props.bin')


if __name__ == '__main__':
    try:
        import bpy; extract()
    except ImportError:
        assemble()
