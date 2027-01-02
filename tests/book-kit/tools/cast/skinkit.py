"""Regenerates the prepared skin and eye maps from CharMorph Vitruvian (CC0).

    python tools/cast/skinkit.py [--out DIR]
Game workers do not need this: the builder fetches the finished maps from the library.
Needs git with LFS and Blender.
"""
import argparse, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../../py'))
from cast.geo import SRC

REV = 'c252d1fc7f00ba59d87b66b3d32fa3471fc6ee44'
MAPS = ['Light_Skin_Color.1001', 'Dark_Skin_Color.1001', 'Skin_Height.1001', 'Skin_Age_Height.1001', 'Skin_Roughness.1001', 'Iris_Color.1007', 'Sclera_Color.1005',
        'Light_Skin_Color.1003', 'Skin_Height.1003', 'Light_Skin_Color.1004', 'Skin_Height.1004']
BLENDER = r'''
import bpy, os, sys, numpy as np
src, out, *maps = sys.argv[sys.argv.index('--') + 1:]
if not os.path.exists(f'{out}/mesh.npz'):
    bpy.ops.wm.open_mainfile(filepath=f'{src}/char.blend')
    me = bpy.data.objects['cm_vitruvian'].data; me.calc_loop_triangles(); nt = len(me.loop_triangles)
    tv, tl, tm = np.empty(nt * 3, np.int32), np.empty(nt * 3, np.int32), np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('vertices', tv); me.loop_triangles.foreach_get('loops', tl); me.loop_triangles.foreach_get('material_index', tm)
    uv = np.empty(len(me.loops) * 2); me.attributes['VitruvianUV.UDIM'].data.foreach_get('vector', uv)
    np.savez(f'{out}/mesh.npz', T=tv.reshape(-1, 3), UV=uv.reshape(-1, 2)[tl].reshape(-1, 3, 2), M=tm)
for n in maps:
    if os.path.exists(f'{out}/{n}.npy'): continue
    im = bpy.data.images.load(f'{src}/textures/4K/{n}.exr'); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    np.save(f'{out}/{n}.npy', a.reshape(h, w, 4)[::-1, :, :3].astype(np.float16)); bpy.data.images.remove(im)
'''

ap = argparse.ArgumentParser(description=__doc__); ap.add_argument('--out'); a = ap.parse_args()
D, X = f'{SRC}/vitruvian', f'{SRC}/vit'
if not os.path.isdir(D):
    subprocess.run(['git', 'clone', '-q', '--filter=blob:none', '--no-checkout', 'https://github.com/Upliner/CharMorph-Vitruvian', D], check=True)
    subprocess.run(['git', '-C', D, 'sparse-checkout', 'set', '--no-cone', 'char.blend', 'config.yaml', 'morphs/L1/Default.npy', 'joints/Mixamo.npz', 'weights/mixamo.npz', *[f'textures/4K/{m}.exr' for m in MAPS]], check=True)
    subprocess.run(['git', '-C', D, 'checkout', '-q', REV], check=True)
    subprocess.run(['git', '-C', D, 'lfs', 'pull', '--include=char.blend'], check=True)
os.makedirs(X, exist_ok=True)
if not all(os.path.exists(f'{X}/{m}') for m in ['mesh.npz'] + [m + '.npy' for m in MAPS]):
    subprocess.run([os.environ.get('BLENDER', 'blender'), '-b', '--python-expr', BLENDER, '--', D, X, *MAPS], check=True)
from cast import skinkit
skinkit.build(a.out or skinkit.DIR)
print('skinkit written to', a.out or skinkit.DIR)
