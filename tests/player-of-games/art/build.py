"""Builds the authored models inside Blender and packs them.
  blender -b --python build.py -- [pieces|world|ships] [--only name,name] [--blend out.blend]

Each model is assembled from the helpers in kit.py, passed through Blender
(metaball sculpts, subdivision, decimation), given per-vertex ambient occlusion
with Blender's BVH, and written to games/player-of-games/assets/<pack>.bin."""
import sys, os, math, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import kit
from kit import Model, Part, norm, apply, V
from pack import Pack

# ------------------------------------------------------------------ materials
DETAIL = {'none': 0, 'stone': 1, 'wood': 2, 'metal': 3, 'bark': 4, 'leaf': 5, 'cloth': 6, 'skin': 7, 'panel': 8, 'rock': 9, 'brick': 10, 'stripe': 11}


class Mat:
    def __init__(s, col, rough=0.6, metal=0.0, emit=0.0, tint=0.0, d='none', var=0.0, grad=None):
        s.col = np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)])
        s.rough, s.metal, s.emit, s.tint, s.d, s.var, s.grad = rough, metal, emit, tint, DETAIL[d], var, grad

    def __call__(s, **k):
        m = Mat.__new__(Mat); m.__dict__.update(s.__dict__)
        if 'col' in k: c = k.pop('col'); m.col = np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])
        if 'd' in k: m.d = DETAIL[k.pop('d')]
        m.__dict__.update(k); return m


# ------------------------------------------------------------------ Blender operations
def to_bl(a): return np.column_stack([a[:, 0], -a[:, 2], a[:, 1]])
def from_bl(a): return np.column_stack([a[:, 0], a[:, 2], -a[:, 1]])


def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.metaballs, bpy.data.materials):
        for o in list(coll): coll.remove(o)


def evaluated(obj):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v)
    f = [tuple(p.vertices) for p in me.polygons]
    bpy.data.meshes.remove(me)
    return from_bl(v.reshape(-1, 3)), f


def mesh_obj(v, f, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata(to_bl(np.asarray(v)).tolist(), [], [list(x) for x in f]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def drop(o):
    d = o.data; bpy.data.objects.remove(o)
    if isinstance(d, bpy.types.Mesh): bpy.data.meshes.remove(d)
    elif isinstance(d, bpy.types.MetaBall): bpy.data.metaballs.remove(d)


def decimate(v, f, tris):
    n = sum(len(x) - 2 for x in f)
    if n <= tris: return v, f
    o = mesh_obj(v, f); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = tris / n
    r = evaluated(o); drop(o); return r


def subsurf(p, levels=1):
    """Catmull-Clark smoothing of a part through Blender."""
    o = mesh_obj(p.v, p.f)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(o.data); bm.free()
    md = o.modifiers.new('s', 'SUBSURF'); md.levels = levels
    p.v, f = evaluated(o); drop(o)
    p.f = f; p.mat = [p.mat[0]] * len(f); p.smooth = 85
    return p


class Sculpt:
    """Organic form from blended metaballs, meshed and decimated by Blender."""
    def __init__(s, res=0.05):
        s.mb = bpy.data.metaballs.new('sculpt'); s.mb.resolution = res; s.mb.render_resolution = res; s.mb.threshold = 0.6

    def _el(s, kind, c, r, stiff=2.0, neg=False):
        e = s.mb.elements.new(type=kind); e.co = to_bl(np.array([c], float))[0]; e.radius = r * 1.75; e.stiffness = stiff; e.use_negative = neg
        return e

    def ball(s, c, r, **k): s._el('BALL', c, r, **k); return s

    def ell(s, c, r, **k):
        m = max(r); e = s._el('ELLIPSOID', c, m, **k); e.size_x, e.size_y, e.size_z = r[0] / m, r[2] / m, r[1] / m; return s

    def cap(s, a, b, r, r1=None, **k):
        a, b = V(a), V(b); r1 = r if r1 is None else r1
        L = np.linalg.norm(b - a); n = max(2, int(L / (min(r, r1) * 0.8)) + 1)
        for i in range(n):
            t = i / (n - 1); s._el('BALL', a + (b - a) * t, (r + (r1 - r) * t) * 0.9, **k)
        return s

    def mesh(s, model, mat, tris=3000, paint=None):
        o = bpy.data.objects.new('sculpt', s.mb); bpy.context.scene.collection.objects.link(o)
        v, f = evaluated(o); drop(o)
        v, f = decimate(v, f, tris)
        mats = [paint(v[list(q)].mean(0)) or mat for q in f] if paint else mat
        p = Part(v, f, mats, 85)
        if kit.volume(p) < 0: p.f = [q[::-1] for q in p.f]
        return model.add(p)


# ------------------------------------------------------------------ export
def occlusion(Vt, Nt, radius, ground=None, rays=20):
    O = Vt.reshape(-1, 3)
    pts = O.tolist(); polys = np.arange(len(O)).reshape(-1, 3).tolist()
    if ground is not None:
        e = radius * 20; b = len(pts)
        pts += [[-e, ground, -e], [-e, ground, e], [e, ground, e], [e, ground, -e]]; polys.append([b, b + 1, b + 2, b + 3])
    tree = BVHTree.FromPolygons(pts, polys)
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays); a = k * 2.39996
    H = np.column_stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)])
    eps = radius * 0.012; cache = {}

    def sample(p, n):
        key = (round(p[0] / eps), round(p[1] / eps), round(p[2] / eps), round(n[0] * 4), round(n[1] * 4), round(n[2] * 4))
        if key in cache: return cache[key]
        t = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-12; b = np.cross(n, t)
        D = (H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * n).tolist()
        o = Vector(p + n * eps); oc = 0.0; back = 0
        for dd in D:
            h = tree.ray_cast(o, dd, radius)
            if h[0] is not None:
                oc += 1 - (h[3] / radius) ** 2
                if h[1].dot(dd) > 0: back += 1
        res = cache[key] = -1.0 if back > rays * 0.4 else 1 - oc / rays
        return res
    P = Vt.reshape(-1, 3); N = Nt.reshape(-1, 3); C = np.repeat(Vt.mean(1), 3, 0)
    key = np.column_stack([np.round(P / (eps * 0.2)), np.round(N * 8)]).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); n = inv.max() + 1
    cnt = np.bincount(inv, minlength=n)[:, None]
    avg = lambda A: np.stack([np.bincount(inv, A[:, k], n) for k in range(3)], 1) / cnt
    W = avg(C - P); Pn = avg(P); Nn = norm(avg(N))
    L = np.linalg.norm(W, axis=1, keepdims=True)
    S = Pn + W * np.minimum(0.5, eps * 6 / np.maximum(L, 1e-9))
    a = np.array([sample(S[i], Nn[i]) for i in range(n)])
    out = a[inv].reshape(-1, 3)
    bad = out < 0
    if bad.any():
        good = np.where(bad, -1, out).max(1, keepdims=True); good = np.where(good < 0, 0.6, good)
        out = np.where(bad, good, out)
    return out


def vnoise(p, f=3.0):
    q = p * f
    return (np.sin(q[:, 0] * 1.7 + np.sin(q[:, 1] * 2.3)) * np.sin(q[:, 1] * 1.9 + q[:, 2] * 1.3) + np.sin(q[:, 2] * 4.1 + q[:, 0] * 3.3 + q[:, 1] * 2.9) * 0.5) / 1.5


def export(pk, name, m, ao=None, ground=0.0, scale=1.0):
    groups = sorted(set(p.group for p in m.parts))
    allV, allN, allM, allG = [], [], [], []
    for p in m.parts:
        t, N, fid = kit.triangulate(p)
        if not len(t): continue
        allV.append(p.v[t] * scale); allN.append(N); allM += [p.mat[i] for i in fid]; allG += [p.group] * len(t)
    meta = {'g': []}
    cards = getattr(m, 'cards', [])
    if allV:
        Vt, Nt = np.concatenate(allV), np.concatenate(allN); G = np.array(allG)
        lo, hi = Vt.reshape(-1, 3).min(0), Vt.reshape(-1, 3).max(0)
    else:
        C = np.concatenate([c[0] for c in cards]) * scale; lo, hi = C.min(0), C.max(0)
    if cards:
        C = np.concatenate([c[0] for c in cards]) * scale; lo, hi = np.minimum(lo, C.min(0)), np.maximum(hi, C.max(0))
    ctr = (lo + hi) / 2; ext = float(max((hi - lo).max() / 2, 1e-3))
    q = lambda P: np.round((P - ctr) / ext * 32767).astype(np.int16)
    meta.update(c=[round(float(x), 4) for x in ctr], e=round(ext, 5), lo=[round(float(x), 3) for x in lo], hi=[round(float(x), 3) for x in hi])
    if allV:
        A = occlusion(Vt, Nt, (ao or 0.35 * ext / scale) * scale, None if ground is None else ground * scale - 1e-3) if ao != 0 else np.ones(Vt.shape[:2])
        P, N, C, Mt, I = [], [], [], [], []
        base = 0
        for g in groups:
            sel = np.where(G == g)[0]
            pv = np.array(m.marks.get(g, (0, 0, 0))) * scale
            tv, tn, ta = Vt[sel].reshape(-1, 3), Nt[sel].reshape(-1, 3), A[sel].reshape(-1)
            mats = [allM[i] for i in sel]
            col = np.repeat(np.array([mm.col for mm in mats]), 3, 0)
            var = np.repeat([mm.var for mm in mats], 3)
            if var.any(): col = col * (1 + var * vnoise(tv, 4 / ext))[:, None]
            for i, mm in enumerate(mats):
                if mm.grad is not None:
                    for j in range(3): col[i * 3 + j] = mm.grad(tv[i * 3 + j] / scale, col[i * 3 + j])
            tint = np.repeat([mm.tint for mm in mats], 3)
            cc = np.column_stack([np.clip(col, 0, 1) * 255, tint * 255]).round().astype(np.uint8)
            mt = np.repeat(np.array([[mm.rough * 255, mm.metal * 255, min(1, mm.emit / 8) * 255, mm.d] for mm in mats]), 3, 0).round().astype(np.uint8)
            qp = q(tv); qn = np.round(tn * 127).astype(np.int8); qa = (np.round(ta * 63) * 4 + 3).astype(np.uint8)
            rec = np.concatenate([qp.view(np.uint8).reshape(-1, 6), qn.view(np.uint8), qa[:, None], cc, mt], 1)
            _, first, inv = np.unique(rec, axis=0, return_index=True, return_inverse=True)
            P.append(qp[first]); N.append(np.column_stack([qn[first].view(np.uint8), qa[first]])); C.append(cc[first]); Mt.append(mt[first])
            idx = inv.reshape(-1) + base
            meta['g'].append({'id': g, 'p': [round(float(x), 4) for x in pv], 's': sum(len(x) for x in I), 'n': len(idx)})
            I.append(idx); base += len(first)
        pk.add(name + '.p', np.concatenate(P)); pk.add(name + '.n', np.concatenate(N), np.uint8)
        pk.add(name + '.c', np.concatenate(C)); pk.add(name + '.m', np.concatenate(Mt))
        pk.add(name + '.i', np.concatenate(I), np.uint16 if base < 65536 else np.uint32)
        print(f'  {name}: {len(Vt)} tris, {base} verts', flush=True)
    if cards:
        pk.add(name + '.fp', q(np.concatenate([c[0] for c in cards]) * scale))
        pk.add(name + '.fn', np.repeat(np.round(np.array([c[1] for c in cards]) * 127), 4, 0).astype(np.int8))
        pk.add(name + '.fc', np.array([[c[2], *(np.clip(c[3], 0, 2) * 127)] for c in cards]).round().astype(np.uint8))
        if any(len(c) > 4 for c in cards): pk.add(name + '.fv', np.array([[round(v * 255) for v in (c[4] if len(c) > 4 else (0, 1))] for c in cards], np.uint8))
    if hasattr(m, 'extra'): meta.update(m.extra)
    pk.meta['models'][name] = meta


REG = {}
def model(pack, **k):
    def deco(fn): REG.setdefault(pack, []).append((fn.__name__, fn, k)); return fn
    return deco


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = None
    if '--only' in args: i = args.index('--only'); only = set(args[i + 1].split(',')); del args[i:i + 2]
    sys.modules['build'] = sys.modules[__name__]
    for pack in args or ['pieces', 'world', 'craft']:
        clear(); importlib.import_module('m_' + pack)
        pk = Pack(models={})
        for name, fn, k in REG[pack]:
            if only and name not in only: continue
            m = Model(); r = fn(m); m = r or m
            export(pk, name, m, **k)
        pk.save(pack + '.bin')


if __name__ == '__main__':
    main()
