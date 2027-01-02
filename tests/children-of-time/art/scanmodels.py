# blender -b --python scanmodels.py
# Decimates CC0 Poly Haven scans in Blender and packs them for the game.
import sys, os, glob, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

# game name: (asset, node filter or None, target tris per piece, max pieces)
MODELS = {
    'fern': ('fern_02', None, 1600, 2), 'rocks': ('rock_moss_set_01', None, 900, 3), 'stump': ('tree_stump_01', None, 2500, 1),
    'log': ('dead_tree_trunk', None, 2500, 1), 'twigs': ('dry_branches_medium_01', None, 700, 2), 'plant': ('anthurium_botany_01', None, 1200, 2),
    'broadleaf': ('calathea_orbifolia_01', None, 1800, 1), 'crate': ('old_military_crate', '_a', 1200, 1), 'drum': ('barrel_03', None, 500, 1),
    'cabinet': ('utility_box_01', None, 800, 1),
}
for name, (a, flt, target, mx) in MODELS.items():
    reset()
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/ph/{a}/{a}.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if flt: obs = [o for o in obs if o.name.endswith(flt)]
    obs.sort(key=lambda o: -len(o.data.polygons))
    groups = [obs] if flt else [[o] for o in obs[:mx]]
    for gi, grp in enumerate(groups):
        tot = sum(len(o.data.polygons) for o in grp)
        m = Mesh()
        for o in grp:
            if tot > target:
                # weld seams first so the collapse keeps the surface closed
                bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
                md = o.modifiers.new('d', 'DECIMATE'); md.ratio = max(0.01, target/tot)
            from_blender(o, m, {s.material.name: 's_'+name for s in o.material_slots if s.material})
        P = np.vstack(m.p); lo, hi = P.min(0), P.max(0); c = (lo+hi)/2; c[1] = lo[1]
        m.p = [p-c for p in m.p]
        P, UV, C, B, F, Mi = m.arrays()
        write_pack(os.path.join(OUT, f'{name}{gi}.bin'), m, normals(P, F))
    g = json.load(open(f'{SRC}/ph/{a}/{a}.gltf'))
    mat = g['materials'][0]
    img = lambda t: f"{SRC}/ph/{a}/" + g['images'][g['textures'][t['index']]['source']]['uri']
    json.dump({'d': img(mat['pbrMetallicRoughness']['baseColorTexture']), 'n': img(mat['normalTexture']) if 'normalTexture' in mat else None,
               'r': img(mat['pbrMetallicRoughness']['metallicRoughnessTexture']) if 'metallicRoughnessTexture' in mat['pbrMetallicRoughness'] else None,
               'a': (glob.glob(f'{SRC}/ph/{a}/alpha.*') or [None])[0]}, open(f'{WORK}/s_{name}.json', 'w'))
