"""Per-vertex ambient occlusion and soft bounce, then hand-off to Blender for export.
RGB of COLOR_0 holds the surface tint. Alpha holds the baked light, which the runtime folds in
at a strength that suits the renderer (see acts/betrayal/view/core.js)."""
import os, sys, json
import numpy as np
import bpy, subprocess, tempfile, shutil
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools'))
import mxb, mats

SKIP = ('glass', 'glassd', 'water', 'puddle', 'void', 'mirror', 'marks')
def lit(k): return k not in SKIP and not (k in mats.T and mats.T[k]['k'] == 'e') and not mats.SURF.get(k, {}).get('blend') and not mats.SURF.get(k, {}).get('unlit')


def flatten(G):
    out = {}
    for g, ms in G.groups.items():
        out[g] = {k: dict(v=np.concatenate(b.v), n=np.concatenate(b.n), uv=np.concatenate(b.uv), c=np.concatenate(b.c), f=np.concatenate(b.f)) for k, b in ms.items() if b.k}
    return out


def hemi(n):
    i = np.arange(n) + 0.5; r = np.sqrt(i / n); a = i * 2.39996
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def bake(G, S, lights=(), dist=1.6, rays=14, floor=0.35, amb=1.0, gain=0.0, grime=0.0, groups=('static',), occl=None, tint=(1, 1, 1), lmax=1.0):
    """Multiply occlusion (and optionally shadowed light falloff) into vertex colours."""
    V, F, k = [], [], 0
    for g in (occl or groups):
        for m, b in S.get(g, {}).items():
            if not lit(m) or m.startswith('d_'): continue
            V.append(b['v']); F.append(b['f'] + k); k += len(b['v'])
    if not V: return
    V = np.concatenate(V); F = np.concatenate(F)
    tree = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
    H = hemi(rays); cache = {}
    L = [(Vector(l['pos']), np.array(mxb._hex(l['color'])), l['intensity'], l['range'] * 1.3) for l in lights]
    amb = np.array(amb if isinstance(amb, (tuple, list)) else (amb,) * 3, float) * np.array(tint)
    if gain:
        # The renderer lights these sets live; the bake only deepens corners and shapes pools of light.
        amb = 0.62 + 0.3 * amb / max(amb.max(), 1e-3) * min(1, amb.max() / 0.6 + 0.3); gain *= 0.6
    rc = tree.ray_cast
    for g in groups:
        for m, b in S.get(g, {}).items():
            if not lit(m) and m != 'marks' and not mats.SURF.get(m, {}).get('blend'): continue
            v, n = b['v'], b['n']; res = np.ones((len(v), 3))
            q = np.round(np.concatenate([v * 25, n * 3], 1)).astype(np.int64)
            for i in range(len(v)):
                key = q[i].tobytes(); r = cache.get(key)
                if r is None:
                    nn = n[i]; t = np.cross(nn, (0, 1, 0) if abs(nn[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; bt = np.cross(nn, t)
                    o = Vector(v[i] + nn * 0.02); occ = 0.0
                    for d in (H[:, :1] * t + H[:, 1:2] * bt + H[:, 2:] * nn).tolist():
                        h = rc(o, d, dist)
                        if h[0] is not None: occ += 1 - h[3] / dist
                    ao = floor + (1 - floor) * max(0.0, 1 - occ / rays * 1.5)
                    r = amb * ao
                    if gain:
                        acc = np.zeros(3); nv = Vector(nn)
                        for p, c, I, R in L:
                            d = p - o; l = d.length
                            if l > R or l < 1e-3: continue
                            d /= l; nd = nv.dot(d)
                            if nd <= -0.2: continue
                            w = (max(nd, 0) * 0.8 + 0.2) * (1 - (l / R) ** 2) ** 2 / (1 + l * l * 0.25)
                            if w * I < 0.05: continue
                            if rc(o, d, l - 0.15)[0] is not None: w *= 0.25
                            acc += c * I * w
                        r = r + acc * gain * (0.5 + 0.5 * ao)
                        r = np.minimum(r, lmax)
                    cache[key] = r
                res[i] = r
            if grime and m != 'marks' and not mats.SURF.get(m, {}).get('blend'):
                # low-frequency mottling to break up tiling
                p = v * 0.7; nz = np.sin(p[:, 0] * 1.3 + np.sin(p[:, 2] * 0.9)) * np.sin(p[:, 1] * 1.7 + p[:, 2] * 1.1) + 0.5 * np.sin(p[:, 0] * 3.1 + p[:, 1] * 2.3 + p[:, 2] * 2.9)
                b['c'] = b['c'] * (1 - grime * (0.5 + 0.33 * nz))[:, None]
            b['a'] = res @ np.array([0.2126, 0.7152, 0.0722])


def material(k):
    m = bpy.data.materials.get(k)
    if m: return m
    m = bpy.data.materials.new(k); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    # A placeholder image keeps UVs alive through the packer; the runtime binds the real textures.
    im = bpy.data.images.get('uvkeep') or bpy.data.images.new('uvkeep', 4, 4)
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; nt.links.new(tx.outputs[0], b.inputs['Base Color'])
    if k in mats.T:
        t = mats.T[k]; m['kind'] = t['k']
        if t['k'] == 'e':
            c = mxb._hex(t['tint']); b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = t['emit']; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
            m['col'] = t['tint']; m['k'] = t['emit']
    else:
        p = k.split('.'); ro, me = mats.CLASS[p[1]]
        m['kind'] = 'std'; m['tex'] = '' if p[0] == 'none' else p[0]; m['rough'] = ro; m['metal'] = me
        if len(p) > 2: m['double'] = 1
        if k in mats.SURF: m['surf'] = json.dumps(mats.SURF[k], sort_keys=True)
        b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = me
    return m


def export(G, S, path, extra=None):
    mxb.reset(); total = 0; calls = 0; objs = {}; count = {'hi': 0, 'lo': 0}
    for g, ms in S.items():
        if not ms: continue
        base, _, tier = g.partition('@')
        meta = dict(G.meta.get(base, {})); piv = np.array(meta.pop('pivot', (0, 0, 0)), float)
        if tier:
            # Detail kept for one class of device hangs under the node it belongs to.
            meta = {**{a: v for a, v in meta.items() if a in ('fine', 'noshadow', 'nogi', 'norefl')}, 'tier': tier}
            if base not in objs:
                o = bpy.data.objects.new(base, None); bpy.context.scene.collection.objects.link(o); o.location = mxb.G(*piv); objs[base] = o
                for a, v in G.meta.get(base, {}).items():
                    if a != 'pivot': o[a] = v
            g = f'{base}__{tier}'
        V, N, UV, C, F, MI = [], [], [], [], [], []; k = 0; names = list(ms)
        if any('a' in b for b in ms.values()): meta['btrbake'] = 1
        for i, m in enumerate(names):
            b = ms[m]; V.append(b['v'] - piv); N.append(b['n']); UV.append(b['uv']); C.append(np.concatenate([b['c'], b.get('a', np.ones(len(b['c'])))[:, None]], 1)); F.append(b['f'] + k); MI.append(np.full(len(b['f']), i)); k += len(b['v'])
        V, N, UV, C, F, MI = map(np.concatenate, (V, N, UV, C, F, MI))
        # drop degenerate triangles
        e = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ok = np.linalg.norm(e, axis=1) > 1e-10; F, MI = F[ok], MI[ok]
        _, first = np.unique(np.sort(F, 1), axis=0, return_index=True)
        if len(first) < len(F): first.sort(); F, MI = F[first], MI[first]
        if tier: count[tier] += len(F)
        else: total += len(F)
        calls += len(names)
        me = bpy.data.meshes.new(g)
        me.vertices.add(len(V)); me.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).astype(np.float32).ravel())
        me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.polygons.foreach_set('material_index', MI.astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.update(calc_edges=True)
        for m in names: me.materials.append(material(m))
        li = F.ravel()
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[li].astype(np.float32).ravel())
        ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT'); ca.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel())
        me.color_attributes.active_color = ca
        me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist())
        o = bpy.data.objects.new(g, me); bpy.context.scene.collection.objects.link(o)
        if tier: o.parent = objs[base]
        else: o.location = mxb.G(*piv); objs[g] = o
        for a, v in meta.items(): o[a] = v
    A = [b['a'] for ms in S.values() for b in ms.values() if 'a' in b]
    for a, v in (extra or {}).items(): bpy.context.scene[a] = v
    print(f'BUILD {os.path.basename(path)}: {total} tris' + (f' (+{count["hi"]} hi, +{count["lo"]} lo)' if count['hi'] or count['lo'] else '') + f', {calls} calls' + (f', mean bake {np.concatenate(A).mean():.2f}' if A else ''))
    out = os.path.join(mxb.GAME, path); os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = os.path.join(tempfile.mkdtemp(), 'raw.glb')
    mxb.export(tmp, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True, export_meshopt_compression_enable=False, export_image_format='AUTO')
    pack = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or '/tmp/pw/node_modules/.bin/gltfpack'
    subprocess.run([pack, '-i', tmp, '-o', out, '-cc', '-km', '-kn', '-ke', '-vtf', '-vp', '16', '-vn', '8'], check=True, stdout=subprocess.DEVNULL)
    shutil.rmtree(os.path.dirname(tmp))
    print(f'packed {path} {os.path.getsize(out) // 1024} KiB')
