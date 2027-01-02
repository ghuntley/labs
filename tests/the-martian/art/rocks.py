"""blender -b --python rocks.py -- <cache> <work.npz>
Measures scanned boulders (Poly Haven, CC0) as a distance from their centre in every direction, on an
octahedral map with +Y in the middle. rockpack.py turns the samples into textures and hull meshes."""
import bpy, sys, os, glob, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import PROPS

cache, out = sys.argv[sys.argv.index('--') + 1:]
N, PAD = 256, 4


def oct_dir(u, v):
    """Inverse octahedral mapping; coordinates outside -1..1 fold back across the edges."""
    for _ in range(2):
        if abs(u) > 1: u = math.copysign(2, u) - u; v = -v
        if abs(v) > 1: v = math.copysign(2, v) - v; u = -u
    x, z, y = u, v, 1 - abs(u) - abs(v)
    if y < 0: x, z = (1 - abs(v)) * (1 if u >= 0 else -1), (1 - abs(u)) * (1 if v >= 0 else -1)
    l = math.sqrt(x * x + y * y + z * z); return np.array([x / l, y / l, z / l])


M = N + 2 * PAD
dirs = np.array([[oct_dir((i - PAD + .5) / N * 2 - 1, (j - PAD + .5) / N * 2 - 1) for i in range(M)] for j in range(M)])
res = {'dirs': dirs.astype(np.float32)}
for si, name in enumerate(PROPS):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{cache}/ph/{name}/{name}.gltf')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data; me.calc_loop_triangles()
    co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    nt = len(me.loop_triangles)
    tv = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
    tl = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    cn = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3); cn = np.stack([cn[:, 0], cn[:, 2], -cn[:, 1]], 1)
    lo, hi = co.min(0), co.max(0); s = 1 / max(hi[0] - lo[0], hi[2] - lo[2]); H = (hi[1] - lo[1]) * s
    co = (co - [(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * .18, (lo[2] + hi[2]) / 2]) * s
    tree = BVHTree.FromPolygons(co.tolist(), tv.tolist())
    c = np.array([0, H * .22, 0]); e = np.array([np.ptp(co[:, 0]) / 2, H * .6, np.ptp(co[:, 2]) / 2])
    R = np.full((M, M), np.nan, np.float32); UV = np.zeros((M, M, 2), np.float32); NR = np.zeros((M, M, 3), np.float32)
    for j in range(M):
        for i in range(M):
            w = dirs[j, i] * e; L = np.linalg.norm(w); d = w / L
            hit, _, f, _ = tree.ray_cast(Vector(c + d * 3), Vector(-d), 3)
            if hit is None: continue
            p = np.array(hit); R[j, i] = np.linalg.norm((p - c) / e)
            a, b, cc = co[tv[f]]; v0, v1, v2 = b - a, cc - a, p - a
            d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; den = d00 * d11 - d01 * d01 or 1e-12
            y = (d11 * d20 - d01 * d21) / den; z = (d00 * d21 - d01 * d20) / den; bc = np.array([1 - y - z, y, z])
            UV[j, i] = bc @ uv[tl[f]]; NR[j, i] = bc @ cn[tl[f]]
    print(name, 'missing', np.isnan(R).mean(), 'max', np.nanmax(R), flush=True)
    res.update({f'R{si}': R, f'UV{si}': UV, f'N{si}': NR, f'c{si}': c, f'e{si}': e})
np.savez(out, **res)
