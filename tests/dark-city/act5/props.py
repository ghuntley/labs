"""Scanned and modelled props from Poly Haven (CC0), lightened and gathered into shared atlases.
   blender -b --python props.py      # meshes -> assets/act5/props.bin
   python3 props.py                  # atlases -> assets/act5/tex/<atlas>*.webp
Each prop stands on y = 0, centred, facing +Z."""
import json, math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from src import *

# atlas: [(prop, source, texture set, keep(node), triangles, options)]
ATLAS = {
    'yard': [
        ('can', 'metal_trash_can', 'metal_trash_can', lambda n: 'rust' not in n and 'lid' not in n, 2600, {}),
        ('can2', 'metal_trash_can', 'metal_trash_can_rust', lambda n: 'rust' in n and 'lid' not in n, 2600, {}),
        ('crate', 'wooden_crate_01', 'wooden_crate_01', None, 1800, {}),
        ('crate2', 'wooden_crate_02', 'wooden_crate_02', None, 1800, {'turn': 90}),
    ],
    'yard2': [
        ('barrel', 'wine_barrel_01', 'wine_barrel_01', None, 2400, {}),
        ('drum', 'barrel_03', 'barrel_03', None, 1500, {'sat': .25}),
        ('bucket', 'wooden_bucket_01', 'wooden_bucket_01', None, 1600, {}),
        ('spade', 'rusted_spade_01', 'rusted_spade_01', None, 1200, {}),
    ],
    'chair': [('chair', 'BarberShopChair_01', 'BarberShopChair_01', None, 4300, {'chair': True})],
}
PAD = 6


def cells(name):
    L = ATLAS[name]; n = int(math.ceil(math.sqrt(len(L)))); S = 1024; c = S // n
    return S, c, [((i % n) * c, (i // n) * c) for i in range(len(L))]


def meshes():
    sys.path.append(os.path.join(HERE, '../act6'))
    import bpy, bl
    from mathutils import Matrix
    M = Meshes(); size = {}
    for atlas, L in ATLAS.items():
        S, c, at = cells(atlas)
        for (prop, a, _, keep, target, o), (cx, cy) in zip(L, at):
            bl.reset(); bpy.ops.import_scene.gltf(filepath=model_dir(a))
            obs = [ob for ob in bpy.data.objects if ob.type == 'MESH']
            for ob in obs:
                if keep and not keep(ob.name): bpy.data.objects.remove(ob)
            obs = [ob for ob in bpy.data.objects if ob.type == 'MESH']
            for ob in obs:
                w = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = w
            bpy.context.view_layer.update(); bl.select(obs[0], *obs[1:])
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            if len(obs) > 1: bpy.ops.object.join()
            ob = bpy.context.view_layer.objects.active
            me = ob.data
            # Blender (x, y, z) -> game (x, z, -y)
            me.transform(Matrix.Rotation(math.radians(o.get('turn', 0)), 4, 'Y') @ Matrix.Rotation(-math.pi / 2, 4, 'X'))
            v = bl.verts(ob)
            if o.get('chair'):
                # shorten the pedestal so that the seat comes down to where the sleeper sits
                y = v[:, 1]; lo, hi, k = .1, .5, .45
                v[:, 1] = np.where(y < lo, y, np.where(y < hi, lo + (y - lo) * k, y - (hi - lo) * (1 - k)))
                v[:, 2] -= .05
                bl.set_verts(ob, v)
            else:
                mid = (v.min(0) + v.max(0)) / 2; v -= [mid[0], v[:, 1].min(), mid[2]]; bl.set_verts(ob, v)
            # weld so that decimation keeps the shell closed
            import bmesh
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
            size[prop] = [round(float(q), 3) for q in (v.max(0) - v.min(0))]
            for suffix, tgt in (('', target), ('~', max(300, target // 3))):
                q = bl.copy(ob); bl.decimate(q, tgt)
                if tgt < sum(len(p.vertices) - 2 for p in me.polygons): bl.smooth(q, 55)
                e = bl.extract(q)
                uv = e['uv'] - np.floor(e['uv'][e['t']].mean(1).mean(0))
                uv = np.clip(uv, 0, 1)
                inner = c - 2 * PAD
                U = (cx + PAD + uv[:, 0] * inner) / S; W = 1 - (cy + PAD + (1 - uv[:, 1]) * inner) / S
                M.add(f'{prop}/{atlas}{suffix}', e['p'], e['n'], e['t'], np.c_[U, W])
                print(prop + suffix, len(e['t']), size[prop], flush=True)
    M.pk.meta['size'] = size
    M.save('props')


def atlases():
    from common import img, rs, lum, save, mix, ss, blur, C, span, z
    meta = {}
    for atlas, L in ATLAS.items():
        S, c, at = cells(atlas); A = np.zeros((S, S, 3), np.float32); N = A.copy(); Hh = A.copy()
        for (prop, a, t, _, _, o), (cx, cy) in zip(L, at):
            d = os.path.dirname(model_dir(a)) + f'/textures/{t}_'; n = c - 2 * PAD
            col, nor, arm = img(d + 'diff_1k.jpg', n), img(d + 'nor_gl_1k.jpg', n), img(d + 'arm_1k.jpg', n)
            ao, rough, metal = arm[..., 0], arm[..., 1], arm[..., 2]
            if o.get('chair'):  # oxblood leather, as in the film
                leather = ss(.25, .1, col.max(-1) - col.min(-1)) * ss(.4, .2, metal) * ss(.45, .25, lum(col))
                col = mix(col, C('#7a1c16') * np.clip(.5 + lum(col) * 5, .3, 1.6)[..., None], leather * .9)
            if 'sat' in o: l = lum(col)[..., None]; col = l + (col - l) * o['sat']
            col = col * (.75 + .25 * ao[..., None])
            pad = lambda x: np.pad(x, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
            A[cy:cy + c, cx:cx + c] = pad(col)
            N[cy:cy + c, cx:cx + c] = pad(np.dstack([nor[..., :2], np.clip(rough, .08, 1)]))
            Hh[cy:cy + c, cx:cx + c] = pad(np.dstack([np.full_like(ao, .5), np.clip(ao, .3, 1), metal]))
        kb = save(A, f'tex/{atlas}', 82) + save(N, f'tex/{atlas}_n', 82) + save(Hh, f'tex/{atlas}_h', 78)
        meta[atlas] = [round(float(q), 4) for q in (A.reshape(-1, 3) ** 2.2).mean(0)] + [round(float(N[..., 2].mean()), 2)]
        print(atlas, meta[atlas], kb // 1024, 'kB')
    from common import put_meta
    put_meta(meta)


if __name__ == '__main__':
    try: import bpy; meshes()
    except ImportError as e:
        if 'bpy' not in str(e): raise
        atlases()
