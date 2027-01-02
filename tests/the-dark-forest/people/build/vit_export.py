"""Run inside Blender: blender -b char.blend --python vit_export.py -- out.npz. Dumps the Vitruvian mesh and its UDIM layout."""
import sys, bpy, bmesh, numpy as np
out = sys.argv[sys.argv.index('--') + 1]
m = bpy.data.objects['cm_vitruvian'].data
bm = bmesh.new(); bm.from_mesh(m); bm.verts.index_update()
lay = bm.loops.layers.uv['VitruvianUV.UDIM']
V = np.array([v.co[:] for v in bm.verts], np.float32)
Q = np.array([[v.index for v in f.verts] for f in bm.faces], np.int32)
UV = np.array([[l[lay].uv[:] for l in f.loops] for f in bm.faces], np.float32)
M = np.array([f.material_index for f in bm.faces], np.int32)
np.savez(out, V=V, L=Q, UV=UV, M=M)
