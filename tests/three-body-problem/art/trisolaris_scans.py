"""Scanned boulders from Poly Haven (CC0), reduced for the wastes of Three Body.
  blender -b --factory-startup --python tests/three-body-problem/art/trisolaris_scans.py
Writes assets/trisolaris/boulders.bin: each rock at two levels of detail, one unit in radius, standing on y = 0,
with texture coordinates into the 4 x 2 atlas that trisolaris_tex.py `boulders` makes."""
import json, os, struct, sys, zlib
from urllib import request
import numpy as np

SRC = os.path.join(os.environ.get('AM_PH', '/tmp/am/ph'), 'models')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets/trisolaris')
# name: (poly haven id, triangles near, triangles far)
ROCKS = {
    'crag': ('boulder_01', 2400, 500), 'split': ('namaqualand_boulder_02', 2400, 500), 'block': ('namaqualand_boulder_03', 1600, 360),
    'round': ('namaqualand_boulder_04', 1400, 320), 'pale': ('namaqualand_boulder_05', 1400, 320), 'long': ('namaqualand_boulder_06', 1400, 320),
    'chip': ('rock_07', 700, 160), 'shard': ('rock_09', 700, 160),
}


def get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=120).read()
        open(path, 'wb').write(b)
    return path


def fetch(pid):
    d = f'{SRC}/{pid}'
    g = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{d}/files.json')))['gltf']['1k']['gltf']
    for k, v in g['include'].items(): get(v['url'], f'{d}/{k}')
    return get(g['url'], f'{d}/{pid}.gltf')


def maps(pid):
    t = os.path.dirname(fetch(pid)) + '/textures'
    f = lambda key: next(f'{t}/{n}' for n in sorted(os.listdir(t)) if key in n)
    return f('_diff'), f('_nor_gl'), f('_arm')


def main():
    import bpy, bmesh
    blobs, meta, off = [], {}, [0]
    def add(a, dt):
        a = np.ascontiguousarray(a, dtype=np.dtype(dt).newbyteorder('<')); b = a.tobytes(); r = [off[0], a.size]
        pad = (-len(b)) % 4; blobs.append(b + b'\0' * pad); off[0] += len(b) + pad; return r
    for slot, (name, (pid, *lods)) in enumerate(ROCKS.items()):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=fetch(pid))
        ob = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
        ob.data.transform(ob.matrix_world); ob.parent = None; ob.matrix_world.identity()
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ob.data); bm.free()
        n0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        co = np.array([v.co[:] for v in ob.data.vertices]); lo, hi = co.min(0), co.max(0)
        c = (lo + hi) / 2; c[2] = lo[2]; k = 2 / max(hi[0] - lo[0], hi[1] - lo[1])
        entry = meta[name] = {'h': round(float((hi[2] - lo[2]) * k), 3), 'lod': []}
        for tris in lods:
            mod = ob.modifiers.new('d', 'DECIMATE'); mod.ratio = min(1, tris / n0); mod.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
            for p in me.polygons: p.use_smooth = True
            uv = me.uv_layers.active.data; key, P, N, T, I = {}, [], [], [], []
            for t in me.loop_triangles:
                for li in t.loops:
                    vi = me.loops[li].vertex_index; u, v = uv[li].uv; kk = (vi, round(u, 4), round(v, 4))
                    if kk not in key:
                        key[kk] = len(P); vt = me.vertices[vi]; p = (np.array(vt.co[:]) - c) * k; n = vt.normal
                        P.append((p[0], p[2], -p[1])); N.append((n.x, n.z, -n.y))
                        T.append(((slot % 4 + .004 + min(max(u, 0), 1) * .992) / 4, (slot // 4 + .004 + (1 - min(max(v, 0), 1)) * .992) / 2))
                    I.append(key[kk])
            ev.to_mesh_clear(); ob.modifiers.remove(mod)
            entry['lod'].append({'p': add(np.round(np.array(P) * 8000), 'i2'), 'n': add(np.round(np.array(N) * 127), 'i1'), 't': add(np.round(np.array(T) * 65535), 'u2'), 'i': add(I, 'u2')})
            print(name, len(I) // 3, flush=True)
    h = json.dumps({'rocks': meta}, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    z = zlib.compress(b'SNC1' + struct.pack('<I', len(h)) + h + b''.join(blobs), 9); open(f'{OUT}/boulders.bin', 'wb').write(z); print(len(z) // 1024, 'KB')


if __name__ == '__main__': main()
