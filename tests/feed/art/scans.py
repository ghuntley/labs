# Scanned boulders from Poly Haven (CC0), reduced in Blender for instancing.
import os, json, urllib.request, bpy, bmesh
from mathutils import Vector
from kit import M

CACHE = os.environ.get('FEED_SRC', '/tmp/feed/src')
ATLAS = {'moon_rock_01': 'scanA', 'rock_moss_set_01': 'scanB', 'namaqualand_boulder_04': 'scanC'}
_got = {}


def _load(a):
    if a in _got: return _got[a]
    d = f'{CACHE}/mod/{a}'
    if not os.path.exists(f'{d}/{a}.gltf'):
        get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'feed-build/1.0'}), timeout=120).read()
        g = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf']['1k']['gltf']
        for rel, inc in list(g['include'].items()) + [(f'{a}.gltf', g)]:
            p = f'{d}/{rel}'; os.makedirs(os.path.dirname(p), exist_ok=True)
            if not os.path.exists(p): open(p, 'wb').write(get(inc['url']))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{CACHE}/mod/{a}/{a}.gltf')
    obs = [o for o in bpy.data.objects if o not in before]
    _got[a] = sorted([o for o in obs if o.type == 'MESH'], key=lambda o: o.name)
    for o in obs: o.hide_render = True
    return _got[a]


def scan(m, a, k=0, x=0, y=0, z=0, size=3.0, tris=1400, rz=0, s=(1, 1, 1), tint='#ffffff', sink=.12, mat=None, rx=0):
    """Place one scanned boulder whose widest side measures `size` metres."""
    o = _load(a)[k]
    me = o.data.copy(); me.transform(o.matrix_world.to_3x3().to_4x4())
    tmp = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(tmp)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free()
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    if n > tris:
        d = tmp.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new(); bm.from_object(tmp, dg)
    bpy.data.objects.remove(tmp); bpy.data.meshes.remove(me)
    lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)]); hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    c = (lo + hi) / 2; f = size / max(hi.x - lo.x, hi.y - lo.y)
    for v in bm.verts:
        p = (v.co - Vector((c.x, c.y, lo.z))) * f
        v.co = Vector((p.x * s[0], p.y * s[1], p.z * s[2] - (hi.z - lo.z) * f * s[2] * sink))
    with m.at(x, y, z, rz, rx): m.add(bm, mat or M(ATLAS[a], tint), True, sharp=75, keep=True)
