"""Run inside Blender on the Vitruvian char.blend: dumps its head and eye mesh and converts its maps to arrays."""
import sys, os, glob, bpy, numpy as np
D = sys.argv[sys.argv.index('--') + 1]
import bmesh
m = bpy.data.objects['cm_vitruvian'].data
bm = bmesh.new(); bm.from_mesh(m); bm.verts.index_update(); bmesh.ops.triangulate(bm, faces=bm.faces)
lay = bm.loops.layers.uv['VitruvianUV.UDIM']
V = np.array([v.co[:] for v in bm.verts], np.float32)
T = np.array([[v.index for v in f.verts] for f in bm.faces], np.int32)
U = np.array([[l[lay].uv[:] for l in f.loops] for f in bm.faces], np.float32)
tile = np.floor(U.mean(1)[:, 0]).astype(np.int32); U = U.copy(); U[..., 0] -= tile[:, None]
keep = np.isin(tile, [0, 4, 6, 7])
np.savez(f'{D}/mesh.npz', V=V[:, [0, 2, 1]] * [1, 1, -1], T=T[keep], UV=U[keep], tile=tile[keep])
for f in sorted(glob.glob(f'{D}/*.exr')):
    out = f[:-4] + '.npy'
    if os.path.exists(out): continue
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'
    w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px)
    a = px.reshape(h, w, 4)[::-1, :, :3]
    name = os.path.basename(f)
    if 'Height' in name or 'Roughness' in name: a = a[..., 0]
    if 'Skin_Height' in name: np.save(f[:-4] + '_4k.npy', a.astype(np.float32))
    k = 4 if ('Roughness' in name or 'Sclera' in name) else 2
    a = a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean((1, 3))
    np.save(out, a.astype(np.float32 if a.ndim == 2 else np.float16)); bpy.data.images.remove(im)
    print(name, w, float(a.min()), float(a.max()), float(a.mean()))
