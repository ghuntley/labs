"""Scanned and hand-modelled props from Poly Haven (CC0), simplified and packed into shared atlases so that
every scanned prop on a stage draws in one call.

  python3 scans.py [atlas...]                          packs the textures and writes scans.json
  blender -b --python scans.py -- [name...]            simplifies the meshes into the cache (done on demand)
In a stage:  import scans; scans.put(k, 'barrel', x, y, z, yaw, h=1.0)
"""
import os, sys, json, math, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import fetch

OUT = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2/assets/arrival/tex'))
INDEX = os.path.join(HERE, 'scans.json')
SIZE = 2048; UNIT = 128

# name: (source, triangles, atlas cells across, options)
#   only: keep nodes whose name contains this.  skip: drop nodes or materials containing any of these.
#   glow: materials containing this become emissive.  grade: (saturation, gain) or tint.
SETS = {
    'atlas': {
        'console': ('ClassicConsole_01', 3200, 3, {}),
        'nightstand': ('ClassicNightstand_01', 1400, 2, {}),
        'cabinet': ('GothicCabinet_01', 5000, 4, {}),
        'commode': ('GothicCommode_01', 2400, 3, {}),
        'gchair': ('WoodenChair_01', 2600, 3, {}),
        'armchair': ('GreenChair_01', 2400, 3, {}),
        'painting': ('fancy_picture_frame_01', 900, 4, {}),
        'painting2': ('fancy_picture_frame_02', 2400, 4, {}),
        'china': ('antique_ceramic_vase_01', 900, 2, {}),
        'bust': ('marble_bust_01', 2600, 2, {}),
        'horse': ('horse_statue_01', 2200, 2, {}),
        'lion': ('lion_head', 3000, 3, {}),
        'bull': ('bull_head', 2200, 2, {}),
        'chandelier': ('Chandelier_03', 6000, 3, {'skip': ['glass']}),
        'candelabra': ('brass_candleholders', 2600, 2, {'only': '_03', 'glow': 'flame'}),
        'candlestick': ('brass_candleholders', 700, 1, {'only': '_01', 'glow': 'flame'}),
        'goblet': ('brass_goblets', 600, 1, {'only': '_01'}),
        'croissant': ('croissant', 500, 1, {}),
        'apple': ('food_apple_01', 260, 1, {}),
        'pomegranate': ('food_pomegranate_01', 260, 1, {}),
        'lemon': ('lemon', 200, 1, {}),
        'jug': ('jug_01', 800, 2, {}),
        'pot': ('brass_pot_01', 900, 2, {}),
        'pan': ('brass_pan_01', 600, 1, {}),
        'crock': ('ceramic_pot', 900, 2, {}),
        'barrel': ('wine_barrel_01', 1800, 3, {'skip': ['bung']}),
        'bucket': ('wooden_bucket_01', 1100, 2, {}),
        'tub': ('wooden_bucket_02', 1400, 2, {}),
        'crate': ('wooden_crate_01', 1000, 2, {}),
        'holder': ('wooden_candlestick', 400, 1, {}),
        'wbowl': ('wooden_bowl_02', 500, 1, {}),
        'wplate': ('carved_wooden_plate', 400, 1, {}),
        'basket': ('wicker_basket_02', 1800, 2, {'skip': ['lid']}),
        'onion': ('yellow_onion', 300, 1, {}),
        'stool': ('wooden_stool_01', 1200, 2, {}),
        'shield': ('kite_shield', 900, 2, {'skip': ['clamps']}),
        'chest': ('treasure_chest', 3000, 3, {}),
        'lantern': ('wooden_lantern_01', 1400, 2, {'glow': 'glass'}),
        'wchair': ('painted_wooden_chair_01', 724, 2, {}),
    },
}


def spec(name):
    for fam, S in SETS.items():
        if name in S: return fam, S[name]
    raise KeyError(name)


def gltf(src):
    path = fetch.model(src); return path, json.load(open(path))


def materials(src, o):
    """-> {material name: dict(c, r, n, metal, rough) or 'glow' or None}"""
    path, g = gltf(src); d = os.path.dirname(path); out = {}
    def im(t): return os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri']) if t else None
    for m in g['materials']:
        n, p = m['name'], m.get('pbrMetallicRoughness', {})
        if o.get('glow') and o['glow'] in n: out[n] = 'glow'; continue
        if any(s in n for s in o.get('skip', [])) or 'baseColorTexture' not in p: out[n] = None; continue
        out[n] = dict(c=im(p['baseColorTexture']), r=im(p.get('metallicRoughnessTexture')), n=im(m.get('normalTexture')), metal=p.get('metallicFactor', 1.0), rough=p.get('roughnessFactor', 1.0))
    return out


# ------------------------------------------------------------------ meshes (inside Blender)
def cache(name): return f'{fetch.CACHE}/mesh/{name}.npz'


def simplify(name):
    import bpy, bmesh
    fam, (src, tris, _, o) = spec(name); path, g = gltf(src); M = materials(src, o)
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path)
    keep = []
    for ob in list(bpy.context.scene.objects):
        if ob.type != 'MESH': continue
        if (o.get('only') and o['only'] not in ob.name) or any(s in ob.name for s in o.get('skip', [])): bpy.data.objects.remove(ob); continue
        keep.append(ob)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in keep:
        ob.select_set(True); mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
        if ob.data.users > 1: ob.data = ob.data.copy()
        if ob.data.shape_keys: ob.shape_key_clear()
    bpy.context.view_layer.objects.active = keep[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(keep) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; me = ob.data
    names = [m.name.split('.')[0] if m.name not in M else m.name for m in me.materials]
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if M.get(names[f.material_index]) is None], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    n0 = len(me.polygons)
    if n0 > tris * 1.1:
        mod = ob.modifiers.new('d', 'DECIMATE'); mod.ratio = tris / n0; mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
        me = ob.data
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(o.get('angle', 55))); me.update()
    me.calc_loop_triangles()
    nt = len(me.loop_triangles); L = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', L)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    P, N, U = co[vi[L]], nr[L], uv[L]
    U3 = U.reshape(-1, 3, 2); U3 -= np.floor(U3.mean(1, keepdims=True)); U = np.clip(U3, 0, 1).reshape(-1, 2)
    P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    lo, hi = P.min(0), P.max(0); P = P - ((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)
    os.makedirs(os.path.dirname(cache(name)), exist_ok=True)
    np.savez(cache(name), P=P, N=N, U=U, mi=mi, names=np.array(names))
    print(f'SCAN {name} {n0} -> {nt} size {np.round(hi - lo, 2)} uv {U.min(0).round(2)} {U.max(0).round(2)}')


def ensure(names):
    need = [n for n in names if not os.path.exists(cache(n))]
    if not need: return
    try: import bpy; [simplify(n) for n in need]
    except ImportError: subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', os.path.abspath(__file__), '--', *need], check=True, stdout=subprocess.DEVNULL)


# ------------------------------------------------------------------ atlas packing
def pack(fam):
    from PIL import Image, ImageFilter
    S = SETS[fam]; ensure(list(S)); index = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    tiles = []  # (cells, name, key, mat, crop)
    for name, (src, tris, cells, o) in S.items():
        M = materials(src, o); z = np.load(cache(name)); names = list(z['names']); seen = {}
        for i, n in enumerate(names):
            m = M.get(n)
            if not isinstance(m, dict) or not (z['mi'] == i).any(): continue
            U = z['U'].reshape(-1, 3, 2)[z['mi'] == i].reshape(-1, 2); U = np.stack([U[:, 0], 1 - U[:, 1]], 1)
            lo, hi = np.clip(U.min(0), 0, 1), np.clip(U.max(0), 0, 1)
            if m['c'] in seen: t = seen[m['c']]; t[4] = (np.minimum(t[4][0], lo), np.maximum(t[4][1], hi))
            else: seen[m['c']] = [cells, name, m['c'], m, (lo, hi), o]; tiles.append(seen[m['c']])
        if len(seen) > 1:  # extra materials of one model take smaller cells unless they are the subject
            for t in seen.values():
                if 'canvas' not in t[2] and any('canvas' in q for q in seen): t[0] = max(2, cells - 1)
                elif 'candle' in os.path.basename(t[2]) and 'candles' in t[2]: t[0] = 1
    G = SIZE // UNIT; used = np.zeros((G, G), bool)
    C = Image.new('RGB', (SIZE, SIZE), (128, 128, 128)); Nm = Image.new('RGB', (SIZE, SIZE), (128, 128, 255)); R = Image.new('RGB', (SIZE, SIZE), (255, 180, 0))
    for cells, name, key, m, (lo, hi), o in sorted(tiles, key=lambda t: -t[0]):
        spot = next(((x, y) for y in range(G - cells + 1) for x in range(G - cells + 1) if not used[y:y + cells, x:x + cells].any()), None)
        if spot is None: raise SystemExit(f'{fam} atlas is full at {name}')
        x, y = spot; used[y:y + cells, x:x + cells] = True; px = cells * UNIT; pad = 4
        def cut(path, mode='RGB'):
            im = Image.open(path).convert(mode); w, h = im.size
            return im.crop((int(lo[0] * w), int(lo[1] * h), max(int(lo[0] * w) + 1, int(math.ceil(hi[0] * w))), max(int(lo[1] * h) + 1, int(math.ceil(hi[1] * h))))).resize((px - 2 * pad, px - 2 * pad), Image.LANCZOS)
        def put(dst, a):
            a = np.pad(np.asarray(a), ((pad, pad), (pad, pad), (0, 0)), mode='edge'); dst.paste(Image.fromarray(a), (x * UNIT, y * UNIT))
        c = np.asarray(cut(m['c'])).astype(np.float32) / 255
        sat, gain = o.get('grade', (1, 1))
        if (sat, gain) != (1, 1): l = c.mean(2, keepdims=True); c = np.clip((l + (c - l) * sat) * gain, 0, 1)
        put(C, (c * 255).astype(np.uint8))
        if m['n']: put(Nm, cut(m['n']))
        if m['r']:
            r = np.asarray(cut(m['r'])).astype(np.float32) / 255
            if 'arm' not in os.path.basename(m['r']) and 'metal' not in os.path.basename(m['r']): r = np.dstack([np.ones(r.shape[:2]), r[..., 1], np.full(r.shape[:2], m['metal'])])
            else: r = r * (1, m['rough'], m['metal'])
            put(R, (np.clip(r, 0, 1) * 255).astype(np.uint8))
        index.setdefault(name, {})[os.path.basename(key)] = [float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1]), (x * UNIT + pad) / SIZE, (y * UNIT + pad) / SIZE, (px - 2 * pad) / SIZE]
    C.save(f'{OUT}/{fam}_c.webp', 'WEBP', quality=84, method=6); Nm.save(f'{OUT}/{fam}_n.webp', 'WEBP', quality=80, method=6)
    R.resize((SIZE // 2, SIZE // 2), Image.LANCZOS).save(f'{OUT}/{fam}_r.webp', 'WEBP', quality=80, method=6)
    json.dump(index, open(INDEX, 'w'), indent=0); print(fam, f'{used.mean():.0%} full')


# ------------------------------------------------------------------ use in kits
_mesh = {}


def load(name):
    if name in _mesh: return _mesh[name]
    ensure([name]); fam, (src, _, _, o) = spec(name); M = materials(src, o); idx = json.load(open(INDEX))[name]
    z = np.load(cache(name)); P, N, U, mi = z['P'], z['N'], z['U'].copy(), z['mi']
    glow = np.zeros(len(mi), bool); U3 = U.reshape(-1, 3, 2)
    for i, n in enumerate(z['names']):
        m = M.get(str(n)); sel = mi == i
        if m == 'glow': glow |= sel; continue
        if not isinstance(m, dict) or not sel.any(): continue
        x0, y0, x1, y1, ax, ay, s = idx[os.path.basename(m['c'])]
        u = np.clip((U3[sel][..., 0] - x0) / max(x1 - x0, 1e-6), 0, 1); v = np.clip(((1 - U3[sel][..., 1]) - y0) / max(y1 - y0, 1e-6), 0, 1)
        U3[sel] = np.stack([ax + u * s, 1 - (ay + v * s)], -1)
    def weld(sel):
        T = np.repeat(sel, 3)
        if not T.any(): return None
        A = np.concatenate([P[T], N[T], U[T]], 1); key = np.round(A * (20000, 20000, 20000, 200, 200, 200, 60000, 60000)).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); A = A[first]
        return A[:, :3].astype(float), A[:, 3:6].astype(float), A[:, 6:].astype(float), inv.reshape(-1, 3)
    _mesh[name] = (fam, weld(~glow), weld(glow), P.max(0) - P.min(0)); return _mesh[name]


def size(name): return load(name)[3]


def put(k, name, x=0, y=0, z=0, yaw=0, s=1.0, h=None, w=None, d=None, c=(1, 1, 1), rx=0, rz=0, glow='#ffb050', hang=False, wall=False, fine=False):
    """Place a scanned prop standing on (x, y, z), facing +Z. Give `h`, `w` or `d` to fit that size in metres.
    hang: (x, y, z) is the top.  wall: the back rests on z and y is the centre.  Returns the placed size."""
    from kit import col
    fam, body, lit, dim = load(name)
    if h: s = h / dim[1]
    elif w: s = w / dim[0]
    elif d: s = d / dim[2]
    sc = np.array(s if isinstance(s, (tuple, list)) else (s, s, s), float)
    off = np.zeros(3)
    if hang: off[1] = -dim[1]
    if wall: off[1] = -dim[1] / 2; off[2] = dim[2] / 2
    cc = col(c) if isinstance(c, str) else np.array(c, np.float32)
    with k.fine(fine), k.at(x, y, z, yaw, rx, rz, tuple(sc)):
        P, N, U, I = body
        with k.use(fam, cc): k.emit(P + off, N, I, U)
        if lit:
            with k.use('glow', glow): k.emit(lit[0] + off, lit[1], lit[3])
    return dim * sc


if __name__ == '__main__':
    if '--' in sys.argv:
        for n in sys.argv[sys.argv.index('--') + 1:]: simplify(n)
    else:
        for f in sys.argv[1:] or SETS: pack(f)
