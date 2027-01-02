"""Scanned surfaces and models for the act 3 builders, and notes the builders leave for the view.

    wall = surf('ashlar', '#8a847c')          # a tinted skin; every tint of one surface shares a draw call
    model('kite_shield', x, y, z, yaw, h=1)   # a scanned model standing on y=0
    put('clutter/barrel', x, y, z, yaw, s)    # an instance of a shared kit piece, placed by the view
    note('fires', [x, y, z, w, h])            # anything else the view reads from S.x
"""
import bpy, bmesh, os, json, math
import numpy as np
import kit as K
from scanlist import SURF, ATLASES, subcells

SRC = os.environ.get('S2_SRC', '/tmp/src')
META = json.load(open(os.path.join(K.HERE, 'scanmeta.json')))
WHERE = {s: a for a, E in ATLASES.items() for s in E}
GAIN = 2.0  # material colour; vertex colours hold half the wanted ratio
_mem = {}


def _mat(name, tag=None, **hints):
    key = 'scan:' + name + (tag or '')
    if key not in K.S['mats']:
        K.S['mats'][key] = K.X.pbr('scan_' + name + ('__' + tag if tag else ''), '#ffffff', 0.8, noshade=True, vertexColors=True, scan=name, **({'hints': hints} if hints else {}))
    return K.S['mats'][key]


def surf(name, tint=None, scale=1.0, tag=None, **hints):
    """`tint` is the wanted average colour. `tag` with hints makes a separate material."""
    o = SURF[name]; mean = np.array(META[name])
    col = np.clip(np.array(K.lin(tint or o['mean'])) / mean / GAIN, 0, 1)
    return K.Skin(_mat(name, tag, **hints), col, 1 / (o['tile'] * scale), o.get('grain', 0))


def _load(src, tris=None):
    o = ATLASES[WHERE[src]][src]; tris = tris or o['tris']
    key = f"{src}_{tris}_{'_'.join(map(str, o['cell']))}_{o.get('join', 0)}"
    if key in _mem: return _mem[key]
    path = f'{SRC}/balcache/{key}.npz'
    if os.path.exists(path):
        _mem[key] = np.load(path, allow_pickle=True)['d'].item(); return _mem[key]
    g = json.load(open(f'{SRC}/phm/{src}/{src}.gltf'))
    names = [m.get('name', '') for m in g.get('materials', []) if not o.get('mats') or m.get('name') in o['mats']]
    cells = dict(zip(names, subcells(o['cell'], len(names))))
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/phm/{src}/{src}.gltf')
    objs = [ob for ob in bpy.data.objects if ob not in before]
    meshes = [ob for ob in objs if ob.type == 'MESH']
    out = {}
    for gname, obs in ({'all': meshes} if o.get('join') else {ob.name: [ob] for ob in meshes}).items():
        Ps, Ns, Us = [], [], []
        total = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in obs)
        for ob in obs:
            me = ob.data.copy(); me.transform(ob.matrix_world)
            if total > tris:
                tmp = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(tmp)
                bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
                md = tmp.modifiers.new('d', 'DECIMATE'); md.ratio = max(.002, tris / total); md.use_collapse_triangulate = True
                ev = tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())
                me = bpy.data.meshes.new_from_object(ev); bpy.data.objects.remove(tmp)
                for p in me.polygons: p.use_smooth = True
                try: me.set_sharp_from_angle(angle=math.radians(o.get('sharp', 60)))
                except Exception: pass
            me.calc_loop_triangles(); nt = len(me.loop_triangles)
            if not nt: continue
            co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            vi = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
            li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
            mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
            nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
            uv = np.zeros(len(me.loops) * 2, np.float32)
            if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
            uv = uv.reshape(-1, 2)[li].reshape(-1, 3, 2).astype(np.float64)
            P = co[vi].reshape(-1, 3, 3).astype(np.float64); N = nr[li].reshape(-1, 3, 3).astype(np.float64)
            keep = np.zeros(nt, bool)
            for i, mat in enumerate(me.materials):
                mn = mat.name if mat else ''
                if mn not in cells: mn = next((n for n in names if mn.startswith(n)), None)
                if mn is None: continue
                sel = mi == i; keep |= sel; x, y, w, h = cells[mn]; e = .004
                q = np.clip(uv[sel], 0, 1) * (1 - 2 * e) + e
                uv[sel] = np.stack([(x + q[..., 0] * w) / 8, 1 - (y + (1 - q[..., 1]) * h) / 8], -1)
            sw = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
            Ps.append(sw(P[keep])); Ns.append(sw(N[keep])); Us.append(uv[keep])
        if not Ps: continue
        P, N, U = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Us)
        if not len(P): continue
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        out[gname] = dict(P=P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]), N=N, UV=U, dim=hi - lo)
    for ob in objs: bpy.data.objects.remove(ob)
    os.makedirs(os.path.dirname(path), exist_ok=True); np.savez(path, d=np.array(out, dtype=object))
    _mem[key] = out; return out


def pieces(src): return sorted(_load(src))


def _get(src, piece=0, tris=None):
    d = _load(src, tris); ks = sorted(d)
    return d[next(k for k in ks if piece in k)] if isinstance(piece, str) else d[ks[piece % len(ks)]]


def dims(src, piece=0): return tuple(float(v) for v in _get(src, piece)['dim'])


def model(src, x=0, y=0, z=0, yaw=0, s=1.0, h=None, w=None, fit=None, piece=0, col=None, rx=0, rz=0, tris=None, sink=0.0, foot=0.0):
    """Place a scanned model. h or w scales it to that height or width; fit=(w,h,d) stretches it. foot darkens its base."""
    g = _get(src, piece, tris); w0, h0, d0 = g['dim']
    if fit: s = (fit[0] / w0, fit[1] / h0, fit[2] / d0)
    elif h: s = h / h0
    elif w: s = w / max(w0, d0)
    sy = s[1] if isinstance(s, tuple) else s
    P = g['P'].reshape(-1, 3); C = None
    if foot:
        t = np.clip(P[:, 1] / max(h0, 1e-4) / .5, 0, 1); C = np.repeat((foot + (1 - foot) * t)[:, None], 3, 1)
    with K.at(x, y - sink * h0 * sy, z, yaw, s, rx, rz):
        K.emit(_mat(WHERE[src]), P, np.arange(len(P)).reshape(-1, 3).tolist(), g['N'].reshape(-1, 3), g['UV'].reshape(-1, 2).tolist(), col, C)


def note(kind, v):
    r = lambda a: [r(b) for b in a] if isinstance(a, (list, tuple)) else round(a, 2) if isinstance(a, float) else a
    K.S['extra'].setdefault(kind, []).append(r(v))


def put(name, x, y, z, yaw=0.0, s=1.0, *more):
    """Instance of a shared kit piece ('clutter/barrel', 'nature/rock0', 'kingdom/lib_far0'), in the current frame."""
    m = K.S['stack'][-1]; p = K.W((x, y, z)); k = m.to_scale()[0]
    note('inst', [name, float(p[0]), float(p[1]), float(p[2]), float(yaw + math.atan2(m[0][2], m[2][2])), float(s * k), *more])


# ------------------------------------------------------------------ borrowed from act 1
def lent(fam):
    key = 'lent:' + fam
    if key not in K.S['mats']: K.S['mats'][key] = K.X.pbr('lent_' + fam, '#ffffff', 0.8, noshade=True, vertexColors=True, lent=fam, double=fam == 'deco')
    return K.S['mats'][key]


HOMES, ROYAL, ARMOURY = (10, 11, 12, 13), (14, 15), 9


def pane(outline, z=0.0, room=None, lit=True):
    """Glass filling an outline in the local XY plane, with a furnished room seen through it."""
    room = K.R.choice(HOMES) if room is None else room
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]; x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    asp = min(1, max(0, (math.log2((x1 - x0) / (y1 - y0)) + 2) / 4))
    K.prism(lent('pane'), outline, z, z, ((room + 0.5) / 16, asp, (0.5 if lit else 0) + 0.03 + K.R.random() * 0.44), uvfit=(x0, y0, x1, y1))


BANNERS = {'royal': 0, 'gold': 1, 'chevron': 2, 'diamond': 3, 'green': 4, 'purple': 5, 'white': 6, 'star': 7}


def banner(x, y, z, w, h, kind='royal', yaw=0, wave=None, rod=True, col=1.0):
    """A heraldic banner hanging from (x, y, z) in soft folds."""
    i = BANNERS[kind]; tall = h / w > 2.8; wave = w * 0.04 if wave is None else wave
    rows, cols = (8 if tall else 5), 6; ph = K.R.random() * 6; v0, vh = (0.5, 0.5) if tall else (0.25, 0.25)
    V, N, U, C, F = [], [], [], [], []
    for a in range(rows + 1):
        v = a / rows
        for b in range(cols + 1):
            u = b / cols; p2 = u * 11 + ph + v * 1.5; amp = wave * (1.2 - v); f = math.sin(p2)
            V.append(((u - 0.5) * w, -h * (1 - v), wave + amp * f + wave * 1.5 * math.sin(v * 4 + ph) * (1 - v)))
            N.append((-math.cos(p2) * amp * 11 / w, 0, 1)); U.append(((i + 0.01 + u * 0.98) / 8, v0 + 0.002 + v * (vh - 0.004))); C.append((0.8 + 0.2 * f,) * 3)
            if a and b: q = a * (cols + 1) + b; F.append((q - cols - 2, q - cols - 1, q, q - 1))
    with K.at(x, y, z, yaw):
        K.emit(lent('deco'), V, F, N, U, col, C)
        if rod:
            g = K.M('gold'); t = max(0.04, w * 0.025)
            K.rod(g, (-w / 2 - t * 3, 0, wave), (w / 2 + t * 3, 0, wave), t, 6)
            for s in (-1, 1):
                K.bulb(g, s * (w / 2 + t * 4), 0, wave, t * 2.4); K.rod(g, (s * w * 0.4, 0, wave), (s * w * 0.4, 0, -0.6), t * 0.7, 4, cap=False)
