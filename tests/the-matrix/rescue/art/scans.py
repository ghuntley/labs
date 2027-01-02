"""CC0 scanned and modelled props from Poly Haven (https://polyhaven.com), fetched to /tmp/art/dl/models
and brought into the modelling kit. Runs inside Blender.

    S = scan('rock_09', tris=200)          # decimated shape, centred, standing on y=0
    place(b, S, mat)                       # emit it through the builder's current transform

Shapes reused under one of our own surfaces need no textures. `atlas()` packs the colour, normal and
surface maps of several scans into one sheet so that a set draws them all with a single material.
"""
import bpy, bmesh, os, json, math, subprocess, urllib.request
import numpy as np
from mathutils import Vector, Matrix

DL = '/tmp/art/dl/models'


def _get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 texture-build'})
        data = urllib.request.urlopen(req, timeout=180).read()
        open(path, 'wb').write(data)
    return path


def fetch(aid, res='1k'):
    d = f'{DL}/{aid}'
    j = json.load(open(_get(f'https://api.polyhaven.com/files/{aid}', f'{d}/files.json')))
    g = j['gltf'][res]['gltf']
    for rel, f in g['include'].items(): _get(f['url'], f'{d}/{rel}')
    return _get(g['url'], f'{d}/{aid}.gltf')


class Scan:
    def __init__(s, aid): s.aid = aid; s.parts = []   # [(material name, V, N, UV, F)]


_cache = {}


def scan(aid, tris=2000, only=None, centre=True, size=None, res='1k', flat=False):
    """Load a model in game space. `only` keeps objects whose name contains one of the given strings.
    `size` scales the longest side to that many metres."""
    key = (aid, tris, only, centre, size)
    if key in _cache: return _cache[key]
    path = fetch(aid, res)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH' and (only is None or any(k in o.name for k in ([only] if isinstance(only, str) else only)))]
    total = sum(len(o.data.polygons) for o in meshes) or 1
    S = Scan(aid); S.names = [o.name for o in new if o.type == 'MESH']
    allv = []
    for o in meshes:
        me = o.data.copy(); me.transform(o.matrix_world)
        ob = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(ob)
        if tris and total > tris:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
            m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = max(0.002, tris / total); m.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); out = bpy.data.meshes.new_from_object(ev)
        out.calc_loop_triangles()
        nv = len(out.vertices); co = np.empty(nv * 3); out.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nl = len(out.loops); li = np.empty(nl, np.int32); out.loops.foreach_get('vertex_index', li)
        nr = np.empty(nl * 3); out.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        uv = np.zeros((nl, 2))
        if out.uv_layers: u = np.empty(nl * 2); out.uv_layers[0].data.foreach_get('uv', u); uv = u.reshape(-1, 2)
        nt = len(out.loop_triangles); tl = np.empty(nt * 3, np.int32); out.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
        mi = np.empty(nt, np.int32); out.loop_triangles.foreach_get('material_index', mi)
        G = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        P, N = G(co[li]), G(nr)
        for k in np.unique(mi):
            mat = out.materials[k] if k < len(out.materials) else None
            t = tl[mi == k].ravel()
            S.parts.append([mat.name if mat else '', P[t].copy(), N[t].copy(), uv[t].copy(), _maps(mat)])
            allv.append(P[t])
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(out)
    for o in new: bpy.data.objects.remove(o)
    A = np.concatenate(allv); lo, hi = A.min(0), A.max(0)
    off = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) if centre else np.zeros(3)
    k = size / (hi - lo).max() if size else 1.0
    for p in S.parts: p[1] = (p[1] - off) * k
    S.size = tuple((hi - lo) * k)
    _cache[key] = S
    return S


def _maps(mat):
    out = {}
    if not mat or not mat.node_tree: return out
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            f = bpy.path.abspath(n.image.filepath); b = os.path.basename(f).lower()
            if 'diff' in b or 'col' in b: out['c'] = f
            elif 'nor' in b: out['n'] = f
            elif 'arm' in b or 'rough' in b: out['o'] = f
    return out


def place(b, S, m, cell=None, smooth=True, drop=None, cols=None):
    """Emit a scan. With `cell` ({material or '*': (u0, v0, u1, v1)}) its own UVs are kept, mapped into that
    rectangle of an atlas; otherwise the builder projects UVs. drop(centre, normal) discards triangles."""
    for name, P, N, UV, _ in S.parts:
        c = None
        if cell: c = cell.get(name) or cell.get(S.aid) or cell.get('*')
        T = P.reshape(-1, 3, 3)
        keep = np.ones(len(T), bool)
        if drop is not None:
            cen = T.mean(1); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
            keep = ~drop(cen, fn)
        idx = np.repeat(keep, 3)
        V, NN, U = P[idx], N[idx], UV[idx]
        if not len(V): continue
        F = [(i, i + 1, i + 2) for i in range(0, len(V), 3)]
        uvs = None
        if c: uvs = list(zip((c[0] + np.clip(U[:, 0], 0, 1) * (c[2] - c[0])).tolist(), (c[1] + np.clip(U[:, 1], 0, 1) * (c[3] - c[1])).tolist()))
        b.emit(V.tolist(), F, m, normals=NN.tolist() if smooth else None, uvs=uvs, cols=cols(V) if cols else None)


def atlas(name, scans, grid=4, px=2048, out=None, tint=None):
    """Pack the maps of `scans` into assets/rescue/tex/<name>_{c,n,o}.webp. Returns {key: rect} per scan."""
    from kit import OUT
    cells, jobs, rects = {}, [], {}
    for S in scans:
        r = rects.setdefault(S.aid, {})
        for mname, _, _, _, maps in S.parts:
            if 'c' not in maps: continue
            k = maps['c']
            if k not in cells:
                i = len(cells); assert i < grid * grid, 'atlas full'
                x, y = i % grid, i // grid
                cells[k] = (x / grid, 1 - (y + 1) / grid, (x + 1) / grid, 1 - y / grid)
                jobs.append(dict(x=x, y=y, tint=(tint or {}).get(S.aid), **maps))
            r[mname] = cells[k]; r.setdefault('*', cells[k])
    spec = f'/tmp/art/{name}.json'
    json.dump(dict(jobs=jobs, grid=grid, px=px, out=os.path.join(out or OUT, 'tex', name)), open(spec, 'w'))
    subprocess.run(['python3', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scanpack.py'), spec], check=True)
    return rects
