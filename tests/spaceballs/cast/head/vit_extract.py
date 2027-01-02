# blender -b <cache>/vit/char.blend --python vit_extract.py -- <cache>/vit
# Pulls the Vitruvian (CC0) mesh, its UVs and its head textures out for the head builder.
import bpy, sys, os, glob
import numpy as np
d = sys.argv[sys.argv.index('--') + 1]
o = bpy.data.objects['cm_vitruvian']
if o.mode != 'OBJECT':
    with bpy.context.temp_override(active_object=o, object=o, selected_objects=[o], selected_editable_objects=[o]): bpy.ops.object.mode_set(mode='OBJECT')
me = o.data
uv = np.zeros(len(me.loops) * 2, np.float32); me.attributes['VitruvianUV.UDIM'].data.foreach_get('vector', uv)
me.calc_loop_triangles()
n = len(me.loop_triangles)
T = np.zeros(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', T)
L = np.zeros(n * 3, np.int32); me.loop_triangles.foreach_get('loops', L)
M = np.zeros(n, np.int32); me.loop_triangles.foreach_get('material_index', M)
np.savez(f'{d}/mesh.npz', T=T.reshape(-1, 3), UV=uv.reshape(-1, 2)[L].reshape(-1, 3, 2), M=M, )
os.makedirs(f'{d}/npy', exist_ok=True)
for f in sorted(glob.glob(f'{d}/textures/4K/*.exr')):
    b = os.path.basename(f)[:-4]
    if not any(t in b for t in ('1001', '1005', '1007', '1008')): continue
    out = f'{d}/npy/{b}.npy'
    if os.path.exists(out): continue
    im = bpy.data.images.load(f); w, h = im.size; c = im.channels
    px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1, :, :3]
    k = max(1, w // 2048)
    px = px.reshape(h // k, k, w // k, k, 3).mean((1, 3))
    if 'Color' not in b: px = px[..., :1]
    print(b, w, h, c, px.min(), px.mean(), px.max())
    np.save(out, px.astype(np.float16)); bpy.data.images.remove(im)
