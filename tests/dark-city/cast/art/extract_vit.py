"""Run in Blender: blender -b /tmp/src/vit/char.blend -P extract_vit.py
Writes the mesh of the Vitruvian character (CC0) and its maps as arrays."""
import bpy, os, glob, sys
import numpy as np

D = os.path.dirname(bpy.data.filepath); O = f'{D}/out'; os.makedirs(O, exist_ok=True)
ob = bpy.data.objects['cm_vitruvian']
if ob.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
me = ob.data
nv, nl, npoly = len(me.vertices), len(me.loops), len(me.polygons)
V = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', V)
li = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', li)
ls = np.zeros(npoly, np.int32); me.polygons.foreach_get('loop_start', ls)
lt = np.zeros(npoly, np.int32); me.polygons.foreach_get('loop_total', lt)
mi = np.zeros(npoly, np.int32); me.polygons.foreach_get('material_index', mi)
print('uv layers', [u.name for u in me.uv_layers], [s.material.name if s.material else '' for s in ob.material_slots], [m.type for m in ob.modifiers], ob.matrix_world)
print('attrs', [(a.name, a.domain, a.data_type) for a in me.attributes])
print('groups', len(ob.vertex_groups), [g.name for g in ob.vertex_groups][:400])
uv = np.zeros(nl * 2, np.float32); me.attributes['VitruvianUV.UDIM'].data.foreach_get('vector', uv)
T, TU, TM = [], [], []
for p in range(npoly):
    s = ls[p]
    for k in range(1, lt[p] - 1):
        c = [s, s + k, s + k + 1]; T.append(li[c]); TU.append(c); TM.append(mi[p])
extra = {}
for a in me.color_attributes:
    if a.domain == 'POINT':
        c = np.zeros(nv * 4, np.float32); a.data.foreach_get('color', c); extra['c_' + a.name] = c.reshape(-1, 4)
    elif a.domain == 'CORNER':
        c = np.zeros(nl * 4, np.float32); a.data.foreach_get('color', c); o = np.zeros((nv, 4), np.float32); o[li] = c.reshape(-1, 4); extra['c_' + a.name] = o
G = {}
names = [g.name for g in ob.vertex_groups]
for v in me.vertices:
    for g in v.groups:
        if g.group < len(names): G.setdefault(names[g.group], []).append((v.index, g.weight))
for n, l in G.items():
    if n.startswith('DEF') or n.startswith('mixamorig'): continue
    a = np.zeros(nv, np.float32); l = np.array(l); a[l[:, 0].astype(int)] = l[:, 1]; extra['g_' + n] = a
np.savez(f'{O}/mesh.npz', V=V.reshape(-1, 3), T=np.array(T), UV=uv.reshape(-1, 2)[np.array(TU)], M=np.array(TM), mats=np.array([s.material.name if s.material else '' for s in ob.material_slots]), **extra)
for im in bpy.data.images: print('image', im.name, im.filepath, im.size[:], bool(im.packed_file))
if 'noimg' in sys.argv: sys.exit()
for f in sorted(glob.glob(f'{D}/textures/4K/*.exr')):
    n = os.path.basename(f)[:-4]
    if not n.endswith(('1001', '1005', '1007', '1008')): continue
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'
    w, h = im.size; a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1]
    print(n, w, h, a[..., :3].min(), a[..., :3].max(), a[..., :3].mean((0, 1)), a[..., 3].mean())
    np.save(f'{O}/{n}.npy', (a[..., :3] if 'Color' in n else a[..., 0]).astype(np.float16)); bpy.data.images.remove(im)
