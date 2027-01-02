"""Creatures sculpted from distance fields, finished and rigged in Blender.
blender -b --python creatures.py -- [names] [preview]"""
import os, sys, math, json, gzip
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy, bmesh
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot
import geo
from geo import norm, hexc
from sdf import Sculpt
from body import adjacency, smooth, tris
from pack import Pack, OUT, WORK, save_img, args

KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, fur=11, marble=12, wing=13, flesh=14, hide=15, chrome=16, lamp=17)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def dec(v, t, target, smooth_it=0):
    ob = bl.mesh_obj('tmp', v, t)
    if smooth_it:
        m = ob.modifiers.new('s', 'SMOOTH'); m.iterations = smooth_it; m.factor = 0.5
    if len(t) > target:
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(t); m.use_collapse_triangulate = True
    bl.apply_mods(ob); v2, t2 = bl.verts(ob, False), bl.tris(ob)
    me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return v2, t2.astype(np.int64)


class Rig:
    def __init__(s, name): s.name = name; s.bones = []; s.par = []; s.J = []; s.parts = []; s.marks = {}; s.coat = None; s.meta = {}
    def bone(s, n, p, at): s.bones.append(n); s.par.append(s.bones.index(p) if p else -1); s.J.append(np.asarray(at, float)); return n
    def at(s, n): return s.J[s.bones.index(n)]
    def rigid(s, n, b): W = np.zeros((n, len(s.bones))); W[:, s.bones.index(b)] = 1; return W
    def add(s, v, t, W, col, kind='skin', uv=None, n=None, occl=True):
        if isinstance(W, str): W = s.rigid(len(v), W)
        if isinstance(col, str): col = hexc(col)
        col = np.broadcast_to(np.asarray(col, float), (len(v), 3)).copy()
        s.parts.append(dict(v=np.asarray(v, float), t=np.asarray(t), W=W, col=col, kind=KIND[kind], uv=np.full((len(v), 2), 0.02) if uv is None else uv,
                            n=geo.seam_normals(v, t) if n is None else n, occl=occl))
    def put(s, g, W, col, kind='skin', occl=True): s.add(g[0], g[1], W, col, kind, occl=occl)
    def body(s, sc, cell, target, col, kind, soft=0.04, disp=None, sm=2):
        v, t = sc.mesh(cell, disp); v, t = dec(v, t, target, sm)
        W = sc.weights(v, s.bones, soft); A = adjacency(t, len(v)); W = smooth(W, A, 4)
        n = bl.vnormals(v, t); c = col(v, n) if callable(col) else col
        s.add(v, t, W, c, kind, n=n); return v, t, W

    def build(s, tex=None, preview=False, aod=0.3, cam=None, zoom=1.9):
        P = s.parts
        for p in P: p['W'] = np.pad(p['W'], ((0, 0), (0, len(s.bones) - p['W'].shape[1])))
        off = np.cumsum([0] + [len(p['v']) for p in P])
        cat = lambda k: np.concatenate([p[k] for p in P])
        V, N, UV, W, C = cat('v'), cat('n'), cat('uv'), cat('W'), cat('col')
        T = np.concatenate([p['t'] + o for p, o in zip(P, off)]); K = np.concatenate([np.full(len(p['v']), p['kind']) for p in P])
        occ = np.concatenate([p['t'] + o for p, o in zip(P, off) if p['occl']])
        ao = 0.3 + 0.7 * bl.ao_rays(V, N, T, rays=20, dist=aod, occluders=(V, occ), bias=aod * 0.015)
        ao[(K == KIND['glow']) | (K == KIND['lamp'])] = 1
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
        if tw.shape[1] < 4:
            pad = 4 - tw.shape[1]; top = np.pad(top, ((0, 0), (0, pad))); tw = np.pad(tw, ((0, 0), (0, pad)))
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        if tex is None: tex = np.ones((8, 8, 4))
        save_img(tex, f'cast/{s.name}.webp', q=82)
        pk = Pack(kind='char', bones=s.bones, parents=s.par, height=float(V[:, 1].max()), eye=[float(x) for x in s.marks.get('eye', V.mean(0))],
                  marks={k: [round(float(x), 4) for x in v] for k, v in s.marks.items()}, expr=[], **({'coat': s.coat} if s.coat else {}), **s.meta)
        pk.add('joints', np.array(s.J), 'f4'); pk.quant('pos', V); pk.nrm('nrm', N); pk.add('uv', np.round(np.clip(UV, 0, 1) * 65535), 'u2')
        pk.add('si', top, 'u1'); pk.add('sw', wq, 'u1')
        pk.add('col', np.concatenate([np.round(np.clip(C, 0, 1) * 255), np.round(ao * 255)[:, None]], 1), 'u1'); pk.add('kind', K, 'u1'); pk.idx('tri', T)
        pk.save(f'cast/{s.name}.bin'); print(s.name, len(V), 'verts', len(T), 'tris', flush=True)
        # rig in Blender
        ob = bl.mesh_obj(s.name, V, T, uv=np.stack([UV[:, 0], 1 - UV[:, 1]], 1), nrm=N)
        arm = bpy.data.armatures.new(s.name); ao_ob = bpy.data.objects.new(s.name + '_rig', arm); bpy.context.scene.collection.objects.link(ao_ob)
        bl.select(ao_ob); bpy.ops.object.mode_set(mode='EDIT')
        for i, b in enumerate(s.bones):
            eb = arm.edit_bones.new(b); eb.head = bl.B(*s.J[i]); eb.tail = eb.head + bl.Vector((0, 0, 0.05))
            if s.par[i] >= 0: eb.parent = arm.edit_bones[s.bones[s.par[i]]]
        bpy.ops.object.mode_set(mode='OBJECT')
        for b in s.bones: ob.vertex_groups.new(name=b)
        ob.parent = ao_ob; ob.modifiers.new('rig', 'ARMATURE').object = ao_ob
        if preview:
            png = f'{WORK}/{s.name}.png'; save_img(tex, png)
            if 'upperArmL' in s.bones:  # drop the arms
                V2 = V.copy()
                for sd, sg in (('L', 1), ('R', -1)):
                    ids = [s.bones.index(b + sd) for b in ('upperArm', 'foreArm', 'hand', 'fingers', 'index', 'thumb')]
                    piv = s.at('upperArm' + sd); w = W[:, ids].sum(1)[:, None]
                    V2 = V2 * (1 - w) + ((V2 - piv) @ rz(-65 * sg).T + piv) * w
                ob.data.vertices.foreach_set('co', bl.to_b(V2).astype(np.float32).ravel()); ob.data.update(); V = V2
            ca = ob.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
            ca.data.foreach_set('color', np.concatenate([(C ** 2.2) * ao[:, None], np.ones((len(V), 1))], 1).astype(np.float32).ravel())
            m = bl.material('m', tex=png, alpha=True); nt = m.node_tree
            tx = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'c'
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            nt.links.new(tx.outputs[0], mx.inputs[6]); nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
            ob.data.materials.append(m)
            c = (V.min(0) + V.max(0)) / 2; r = np.ptp(V, 0).max()
            d = norm(cam or [1, 0.35, 1.1])
            bl.preview(f'{WORK}/pc_{s.name}.png', c + d * r * zoom, c, 50, (700, 600), 16)


def mixc(a, b, m): return hexc(a) * (1 - m[..., None]) + hexc(b) * m[..., None]
def rx(d): return Rot.from_euler('x', d, degrees=True).as_matrix()
def ry(d): return Rot.from_euler('y', d, degrees=True).as_matrix()
def rz(d): return Rot.from_euler('z', d, degrees=True).as_matrix()


def tendril(r, pts, r0, r1, bones, col, kind='skin', seg=6, n=10):
    """A tapering tube skinned along a chain of bones."""
    path = geo.spline(pts, n); v, t, uv = geo.tube(path, np.linspace(r0, r1, n), seg, caps=True)
    f = np.array(np.repeat(np.linspace(0, 1, n), seg + 1).tolist() + [0] * (seg + 1) + [1] * (seg + 1))
    W = np.zeros((len(v), len(r.bones))); m = len(bones); x = np.clip(f * (m - 1) if m > 1 else f * 0, 0, m - 1)
    i = np.minimum(x.astype(int), max(m - 2, 0)); a = x - i
    for j, b in enumerate(bones):
        W[:, r.bones.index(b)] += np.where(i == j, 1 - a, 0) + (np.where(i + 1 == j, a, 0) if m > 1 else 0)
    r.add(v, t, W, col(v) if callable(col) else col, kind, occl=False)


def coat(r, length, density, droop=0.5, grow=None):
    """Fur grown in the shader over the last body part. `grow(v, n)` scales its length per vertex."""
    p = r.parts[-1]; g = np.ones(len(p['v'])) if grow is None else np.clip(grow(p['v'], p['n']), 0, 1)
    p['uv'] = np.stack([g, g * 0], 1); r.coat = [length, density, droop]


def quad(r, sc, hip, chest, legs, k=0.04):
    """legs: dict name -> (points, radii)."""
    for name, (pts, rad) in legs.items():
        parent = 'chest' if name[0] == 'F' else 'hips'
        bs = [r.bone(f'{name}{i}', parent if i == 0 else f'{name}{i-1}', pts[i]) for i in range(3)]
        sc.chain(pts, rad, k, bs)

def dog():
    r = Rig('dog'); sc = Sculpt()
    r.bone('hips', None, (0, 0.56, -0.25)); r.bone('chest', 'hips', (0, 0.58, 0.15)); r.bone('neck', 'chest', (0, 0.64, 0.3)); r.bone('head', 'neck', (0, 0.8, 0.42))
    r.bone('jaw', 'head', (0, 0.78, 0.47))
    sc.ball((0, 0.55, 0.17), (0.115, 0.155, 0.21), 0.06, 'chest')
    sc.limb((0, 0.57, 0.1), (0, 0.59, -0.2), 0.11, 0.085, 0.06, 'hips')
    sc.ball((0, 0.58, -0.26), (0.1, 0.11, 0.14), 0.06, 'hips')
    sc.limb((0, 0.6, 0.27), (0, 0.78, 0.41), 0.085, 0.055, 0.05, 'neck')
    sc.ball((0, 0.82, 0.45), (0.062, 0.062, 0.085), 0.03, 'head')
    sc.limb((0, 0.815, 0.5), (0, 0.79, 0.66), 0.042, 0.024, 0.03, 'head')
    sc.limb((0, 0.775, 0.5), (0, 0.765, 0.63), 0.028, 0.016, 0.015, 'jaw')
    sc.ball((0, 0.795, 0.675), 0.022, 0.01, 'head', tag='nose')
    legs = {}
    for sg, sd in ((1, 'L'), (-1, 'R')):
        x = 0.07 * sg
        legs['F' + sd] = ([(x, 0.52, 0.22), (x, 0.32, 0.2), (x, 0.1, 0.22), (x, 0.03, 0.25)], [0.05, 0.032, 0.022, 0.024])
        legs['B' + sd] = ([(x, 0.55, -0.27), (x * 1.1, 0.36, -0.18), (x, 0.17, -0.33), (x, 0.03, -0.3)], [0.07, 0.042, 0.024, 0.022])
        sc.ball((x, 0.025, 0.27), (0.03, 0.025, 0.045), 0.02, f'F{sd}2'); sc.ball((x, 0.025, -0.28), (0.03, 0.025, 0.045), 0.02, f'B{sd}2')
        r.bone('ear' + sd, 'head', (0.055 * sg, 0.86, 0.43))
        sc.ball((0.068 * sg, 0.8, 0.44), (0.014, 0.07, 0.04), 0.015, 'ear' + sd)
        sc.ball((x, 0.47, -0.24), (0.05, 0.1, 0.08), 0.04, f'B{sd}0')
    quad(r, sc, None, None, legs, 0.035)
    tp = [(0, 0.62, -0.36), (0, 0.56, -0.5), (0, 0.46, -0.62), (0, 0.4, -0.76)]
    tb = [r.bone(f'tail{i}', 'hips' if i == 0 else f'tail{i-1}', tp[i]) for i in range(3)]
    sc.chain(tp, [0.03, 0.03, 0.026, 0.012], 0.02, tb)
    r.body(sc, 0.008, 5000, lambda v, n: mixc('#8a5a30', '#e0d0b0', np.clip(sstep(0.0, -0.7, n[:, 1]) + sstep(0.12, 0.05, v[:, 1]) + sstep(0.58, 0.64, v[:, 2]) + geo.noise3(v * 8, 1) * 0.3, 0, 1)), 'fur', 0.025)
    # setter feathering on chest, belly, legs and tail
    def feather(P, N):
        tail = sstep(-0.36, -0.45, P[:, 2]); belly = sstep(-0.2, -0.7, N[:, 1]) * (P[:, 1] > 0.35); leg = ((P[:, 1] < 0.45) & (P[:, 1] > 0.15)) * sstep(0, -0.6, N[:, 2])
        return 0.25 * (P[:, 2] < 0.55) + np.maximum.reduce([tail, belly, leg * 0.8, sstep(0.2, 0.3, P[:, 2]) * (P[:, 1] < 0.7) * 0.8]) * (P[:, 2] < 0.45)
    coat(r, 0.05, 420, 0.8, feather)
    for sg in (1, -1):
        v, t, _ = geo.ellipsoid((0.042 * sg, 0.835, 0.515), 0.011, 8, 6); r.add(v, t, 'head', '#1a0e08', 'eye', occl=False)
    r.marks['eye'] = (0, 0.83, 0.5)
    return r, dict(aod=0.15)




# ------------------------------------------------------------------ bipeds on the shared human skeleton
def biped(name, hip=0.95, torso=0.55, neck=0.08, sh=0.22, arm=(0.28, 0.26), leg=0.11, shy=0.0, shz=0.0, hz=0.0):
    from rig import BONES, PARENT
    r = Rig(name); top = hip + torso; J = {}
    J['hips'] = (0, hip, 0); J['spine'] = (0, hip + torso * 0.16, 0); J['chest'] = (0, hip + torso * 0.42, 0); J['upperChest'] = (0, hip + torso * 0.68, 0)
    J['neck'] = (0, top, hz * 0.5); J['head'] = (0, top + neck, hz)
    for sd, g in (('L', 1), ('R', -1)):
        y = top - 0.06 * torso / 0.55 + shy; a = sh; b = a + arm[0]; c = b + arm[1]; u = arm[0] / 0.28
        J['shoulder' + sd] = (g * 0.03 * u, y + 0.02, shz); J['upperArm' + sd] = (g * a, y, shz); J['foreArm' + sd] = (g * b, y, shz); J['hand' + sd] = (g * c, y, shz)
        for n, (dx, dy, dz) in {'thumb': (0.03, -0.01, 0.03), 'thumb2': (0.06, -0.02, 0.055), 'index': (0.09, 0, 0.025), 'index2': (0.13, 0, 0.025), 'fingers': (0.09, 0, -0.01), 'fingers2': (0.13, 0, -0.01)}.items():
            J[n + sd] = (g * (c + dx * u), y + dy * u, shz + dz * u)
        ank = 0.08 * hip / 0.95
        J['thigh' + sd] = (g * leg, hip, 0); J['shin' + sd] = (g * leg, ank + (hip - ank) * 0.5, 0); J['foot' + sd] = (g * leg, ank, 0); J['toe' + sd] = (g * leg, ank * 0.35, 0.13 * hip / 0.95)
    for b in BONES: r.bone(b, PARENT[b], J[b])
    return r


def prism(pts, depth, at=(0, 0, 0)):
    """A flat polygon in xy, extruded along z."""
    p = np.asarray(pts, float); n = len(p); c = p.mean(0)
    d1, d2 = p[1] - p[0], p[2] - p[0]
    if d1[0] * d2[1] - d1[1] * d2[0] < 0: p = p[::-1]
    f = np.concatenate([[c], p]); vs = []; ts = []
    F = np.c_[f, np.full(n + 1, depth / 2)]; Bk = np.c_[f, np.full(n + 1, -depth / 2)]
    k = np.arange(n); tri = np.stack([k * 0, 1 + k, 1 + (k + 1) % n], 1)
    vs += [F, Bk]; ts += [tri, tri[:, ::-1] + n + 1]; o = 2 * (n + 1)
    for i in range(n):
        a, b = p[i], p[(i + 1) % n]
        vs.append(np.array([[*a, depth / 2], [*a, -depth / 2], [*b, -depth / 2], [*b, depth / 2]])); ts.append(np.array([[0, 1, 2], [0, 2, 3]]) + o); o += 4
    v = np.concatenate(vs) + at
    return v, np.concatenate(ts), np.zeros((len(v), 2))


def marvin():
    r = biped('marvin', hip=0.86, torso=0.52, neck=0.07, sh=0.25, arm=(0.27, 0.27), leg=0.12)
    A = r.at; steel, dark, joint = '#c4c8cc', '#5a5e66', '#2a2c30'
    put = lambda g, b, c=steel, k='chrome': r.put(g, b, c, k)
    # pelvis and ribbed waist
    put(geo.rbox(A('hips') + [0, 0.0, 0], [0.17, 0.08, 0.11], 0.05), 'hips')
    put(geo.rbox(A('hips') + [0, 0.0, 0.1], [0.07, 0.06, 0.03], 0.02, 2), 'hips', dark, 'metal')
    for i in range(5):
        y = A('spine')[1] + 0.01 + i * 0.04
        put(geo.torus((0, y, 0), 0.1, 0.022, 20, 6, 1.15, 0.85), 'spine' if i < 3 else 'chest', joint, 'gloss')
    put(geo.tube([(0, 0.9, 0), (0, 1.15, 0)], 0.09, 12), 'chest', joint, 'gloss')
    # chest
    c = A('upperChest') + [0, 0.04, 0.01]
    put(geo.rbox(c, [0.21, 0.15, 0.14], 0.07, 4), 'upperChest')
    put(geo.rbox(c + [0, -0.01, 0.135], [0.11, 0.08, 0.015], 0.012, 2), 'upperChest', dark, 'metal')
    for i, col in enumerate(('#ff4030', '#ffb030', '#40ff80')):
        put(geo.ellipsoid(c + [-0.05 + i * 0.05, 0.02, 0.15], [0.016, 0.016, 0.01], 10, 6), 'upperChest', col, 'glow')
    for i in range(3): put(geo.rbox(c + [0, -0.025 - i * 0.02, 0.15], [0.07, 0.005, 0.005], 0.003, 1), 'upperChest', joint, 'gloss')
    put(geo.rbox(c + [0, 0.0, -0.15], [0.13, 0.11, 0.05], 0.03, 2), 'upperChest', dark, 'metal')
    put(geo.torus(c + [0, 0.15, -0.01], 0.08, 0.025, 20, 6), 'upperChest', dark, 'metal')
    # neck
    for i in range(3): put(geo.torus(A('neck') + [0, 0.02 + i * 0.03, 0], 0.045, 0.016, 14, 6), 'neck', joint, 'gloss')
    # oversized head for a brain the size of a planet
    h = A('head') + [0, 0.17, 0.02]
    v, t, uv = geo.rbox((0, 0, 0), [0.2, 0.17, 0.18], 0.1, 5)
    v[:, 0] *= 1 - 0.18 * sstep(0.0, -0.17, v[:, 1])  # taper toward the chin
    put((v + h, t, uv), 'head')
    put(geo.rbox(h + [0, 0.01, 0.165], [0.15, 0.085, 0.025], 0.02, 2), 'head', '#15171a', 'gloss')
    for sg in (1, -1):
        # drooping triangular eyes
        e = [(sg * 0.03, 0.065), (sg * 0.125, -0.03), (sg * 0.035, -0.02)]
        put(prism(e, 0.012, h + [0, 0.0, 0.192]), 'head', '#50ff90', 'lamp')
        put(geo.tube([h + [sg * 0.19, 0, 0], h + [sg * 0.225, 0, 0]], 0.06, 16, caps=True), 'head', dark, 'metal')
        put(geo.ellipsoid(h + [sg * 0.228, 0, 0], [0.012, 0.03, 0.03], 10, 6), 'head', steel)
    put(geo.rbox(h + [0, -0.115, 0.172], [0.07, 0.012, 0.012], 0.006, 1), 'head', '#50ff90', 'lamp')
    put(geo.rbox(h + [0, 0.172, -0.02], [0.02, 0.012, 0.1], 0.008, 1), 'head', dark, 'metal')
    put(geo.tube([h + [0.1, 0.15, -0.06], h + [0.12, 0.3, -0.08]], 0.006, 6), 'head', dark, 'metal')
    put(geo.ellipsoid(h + [0.12, 0.3, -0.08], 0.016, 8, 6), 'head', '#ff4030', 'glow')
    for sd, g in (('L', 1), ('R', -1)):
        a, b, w = A('upperArm' + sd), A('foreArm' + sd), A('hand' + sd); X = np.array([g, 0, 0.])
        put(geo.ellipsoid(a, 0.085, 16, 10), 'upperArm' + sd)
        put(geo.capsule(a + X * 0.08, b - X * 0.06, 0.05, 0.045), 'upperArm' + sd)
        put(geo.ellipsoid(b, 0.05, 12, 8), 'foreArm' + sd, joint, 'gloss')
        put(geo.capsule(b + X * 0.06, w - X * 0.06, 0.058, 0.05), 'foreArm' + sd)
        put(geo.ellipsoid(w, 0.035, 10, 6), 'hand' + sd, joint, 'gloss')
        put(geo.rbox(w + X * 0.055, [0.045, 0.022, 0.048], 0.015, 2), 'hand' + sd, dark, 'metal')
        for i, z in enumerate((0.03, 0.0, -0.03)):
            put(geo.capsule(w + X * 0.1 + [0, 0, z], w + X * 0.16 + [0, -0.005, z], 0.013, 0.011, 8, 2), ('index' if i == 0 else 'fingers') + sd, dark, 'metal')
        put(geo.capsule(A('thumb' + sd), A('thumb2' + sd) + [g * 0.02, -0.005, 0.02], 0.014, 0.012, 8, 2), 'thumb' + sd, dark, 'metal')
        a, b, w = A('thigh' + sd), A('shin' + sd), A('foot' + sd); D = np.array([0, -1, 0.])
        put(geo.ellipsoid(a, 0.075, 12, 8), 'thigh' + sd, joint, 'gloss')
        put(geo.capsule(a + D * 0.1, b - D * 0.09, 0.075, 0.06), 'thigh' + sd)
        put(geo.ellipsoid(b, 0.06, 12, 8), 'shin' + sd, joint, 'gloss')
        put(geo.rbox(b + [0, 0, 0.055], [0.045, 0.05, 0.02], 0.015, 2), 'shin' + sd, dark, 'metal')
        put(geo.capsule(b + D * 0.09, w - D * 0.08, 0.065, 0.07), 'shin' + sd)
        put(geo.rbox([w[0], 0.05, 0.05], [0.075, 0.05, 0.14], 0.04, 3), 'foot' + sd)
    r.marks['eye'] = tuple(h + [0, 0.02, 0.19])
    return r, dict(aod=0.15, cam=[0.5, 0.2, 1.2], zoom=1.6)


def vogon(name='vogon', boss=False):
    k = 1.12 if boss else 1.0
    r = biped(name, hip=0.78 * k, torso=0.78 * k, neck=0.06, sh=0.36 * k, arm=(0.32 * k, 0.3 * k), leg=0.2 * k, shy=-0.04, hz=0.08)
    A = r.at; sc = Sculpt()
    hip = A('hips')[1]; top = A('neck')[1]
    sc.ball((0, hip + 0.02, 0), (0.32 * k, 0.22 * k, 0.27 * k), 0.12, 'hips', tag='cloth')
    sc.ball((0, hip + 0.28 * k, 0.1 * k), (0.42 * k, 0.36 * k, (0.42 if boss else 0.36) * k), 0.14, 'spine', tag='cloth')
    sc.ball((0, hip + 0.55 * k, 0.0), (0.4 * k, 0.28 * k, 0.3 * k), 0.14, 'upperChest', tag='cloth')
    sc.ball((0, top - 0.02, -0.04), (0.3 * k, 0.16, 0.24), 0.12, 'neck')
    h = A('head') + [0, 0.14, 0.06]
    r.bone('jaw', 'head', h + [0, -0.06, 0.0])
    sc.ball(h + [0, 0.06, -0.02], (0.17, 0.2, 0.18), 0.08, 'head')
    sc.ball(h + [0, -0.02, 0.06], (0.19, 0.12, 0.16), 0.08, 'head')
    sc.ball(h + [0, -0.13, 0.1], (0.2, 0.09, 0.16), 0.05, 'jaw')
    sc.ball(h + [0, -0.2, 0.08], (0.17, 0.08, 0.14), 0.06, 'jaw')  # jowls
    sc.ball(h + [0, 0.12, 0.17], (0.085, 0.085, 0.1), 0.05, 'head', tag='nose')  # domed nose above the forehead
    sc.ball(h + [0, 0.07, 0.26], (0.07, 0.055, 0.06), 0.03, 'head', tag='nose')
    for sg in (1, -1):
        sc.ball(h + [0.1 * sg, 0.03, 0.17], (0.06, 0.03, 0.05), 0.03, 'head')  # brow
        sc.ball(h + [0.1 * sg, -0.005, 0.2], 0.035, 0.02, sub=True)
        sc.ball(h + [0.032 * sg, 0.05, 0.315], 0.018, 0.01, sub=True)
        sc.ball(h + [0.17 * sg, -0.08, 0.08], (0.07, 0.09, 0.09), 0.05, 'jaw')
    sc.ball(h + [0, -0.085, 0.24], (0.13, 0.014, 0.08), 0.015, sub=True)
    for sd, g in (('L', 1), ('R', -1)):
        a, b, w = A('upperArm' + sd), A('foreArm' + sd), A('hand' + sd); X = np.array([g, 0, 0.])
        sc.limb(a, b, 0.13 * k, 0.1 * k, 0.08, 'upperArm' + sd, tag='cloth'); sc.limb(b, w, 0.1 * k, 0.08, 0.05, 'foreArm' + sd)
        sc.ball(w + X * 0.07, (0.09, 0.05, 0.08), 0.04, 'hand' + sd)
        for i, z in enumerate((0.045, 0.0, -0.045)):
            sc.limb(w + X * 0.12 + [0, 0, z], w + X * 0.21 + [0, -0.01, z * 1.3], 0.026, 0.022, 0.02, ('index' if i == 0 else 'fingers') + sd)
        sc.limb(w + X * 0.05 + [0, -0.01, 0.06], w + X * 0.11 + [0, -0.03, 0.12], 0.028, 0.022, 0.02, 'thumb' + sd)
        a, b, w = A('thigh' + sd), A('shin' + sd), A('foot' + sd)
        sc.limb(a, b, 0.17 * k, 0.13, 0.08, 'thigh' + sd, tag='cloth'); sc.limb(b, w, 0.13, 0.11, 0.05, 'shin' + sd, tag='boot')
        sc.ball((w[0], 0.07, 0.08), (0.13, 0.08, 0.2), 0.05, 'foot' + sd, tag='boot')
    uni = ('#3a3a2a', '#4a4630') if boss else ('#2a2624', '#3a3430')
    def col(v, n):
        skin = mixc('#5c7a3a', '#7c8c48', np.clip(geo.noise3(v * 7, 3) * 0.7 + 0.5, 0, 1))
        skin = skin * (1 - 0.25 * sstep(0.5, 0.8, geo.noise3(v * 22, 8)))[:, None]
        skin = skin * (1 - 0.3 * sc.tagw(v, 'nose'))[:, None] + hexc('#8a7a50') * 0.3 * sc.tagw(v, 'nose')[:, None]
        cl = sstep(0.4, 0.6, sc.tagw(v, 'cloth'))[:, None]; bt = sstep(0.4, 0.6, sc.tagw(v, 'boot'))[:, None]
        c = skin * (1 - cl) + mixc(*uni, np.clip(geo.noise3(v * 5, 1) + 0.5, 0, 1)) * cl
        return c * (1 - bt) + hexc('#1a1816') * bt
    wr = lambda p: 0.006 * np.sin(p[:, 1] * 70 + geo.noise3(p * 6, 2) * 4) * sstep(top - 0.1, top + 0.05, p[:, 1]) + 0.006 * geo.noise3(p * 14, 4)
    v, t, W = r.body(sc, 0.014, 9000 if boss else 6000, col, 'hide', 0.06, disp=wr)
    for sg in (1, -1):
        r.put(geo.ellipsoid(h + [0.1 * sg, -0.005, 0.185], 0.026, 12, 8), 'head', '#d8c040', 'eye', False)
        r.put(geo.ellipsoid(h + [0.1 * sg, -0.005, 0.208], [0.008, 0.016, 0.006], 8, 6), 'head', '#100808', 'eye', False)
        r.put(geo.capsule(h + [0.09 * sg, -0.1, 0.235], h + [0.1 * sg, -0.05, 0.25], 0.014, 0.004, 8, 2), 'jaw', '#d8d0b0', 'gloss', False)
    # belt, slung low
    by = hip + 0.1 * k
    ring = v[np.abs(v[:, 1] - by) < 0.03]; ring = ring[np.abs(ring[:, 0]) < 0.6 * k]
    cz = (ring[:, 2].min() + ring[:, 2].max()) / 2; rx_, rz_ = np.abs(ring[:, 0]).max(), np.ptp(ring[:, 2]) / 2
    a_ = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    r.put(geo.tube(np.stack([np.sin(a_) * rx_, by - 0.04 * np.cos(a_), cz + np.cos(a_) * rz_], 1), 0.03, 8, closed=True, flat=1.6), 'hips', '#15120f', 'gloss')
    r.put(geo.rbox((0, by - 0.04, cz + rz_ + 0.03), [0.06, 0.05, 0.015], 0.01, 1), 'hips', '#b89a40', 'metal')
    def front(x, y):
        m = v[(np.abs(v[:, 0] - x) < 0.04) & (np.abs(v[:, 1] - y) < 0.04)]; return np.array([x, y, m[:, 2].max()])
    if boss:
        for i in range(4):
            for sg in (1, -1):
                y = hip + (0.25 + i * 0.11) * k; r.put(geo.ellipsoid(front(sg * 0.12, y), [0.022, 0.022, 0.012], 8, 6), 'spine' if i < 2 else 'upperChest', '#c8a848', 'metal')
        for i, c in enumerate(('#c03030', '#e0c040', '#3060c0')): r.put(geo.rbox(front(0.2 + i * 0.04, hip + 0.6 * k) + [0, 0, 0.01], [0.016, 0.025, 0.01], 0.005, 1), 'upperChest', c, 'satin')
        for sd, g in (('L', 1), ('R', -1)): r.put(geo.ellipsoid(A('upperArm' + sd) + [0, 0.13 * k, 0], [0.12, 0.03, 0.1], 12, 6), 'upperArm' + sd, '#c8a848', 'metal')
        r.put(geo.lathe([(0.15, 0), (0.16, 0.05), (0.22, 0.12), (0.21, 0.14), (0, 0.15)], 24, h + [0, 0.2, -0.04]), 'head', '#2e2e22', 'cloth')
        r.put(geo.ellipsoid(h + [0, 0.21, 0.12], [0.13, 0.012, 0.09], 14, 4), 'head', '#111111', 'gloss')
        r.put(geo.ellipsoid(h + [0, 0.28, 0.15], [0.03, 0.03, 0.01], 8, 6), 'head', '#c8a848', 'metal')
    else:
        r.put(geo.rbox((-(rx_ + 0.04), by - 0.12, cz + 0.05), [0.04, 0.12, 0.07], 0.02, 2), 'hips', '#3a2618', 'gloss')
        r.put(geo.lathe([(0.19, 0), (0.19, 0.06), (0.15, 0.15), (0.08, 0.2), (0, 0.21)], 20, h + [0, 0.15, -0.07]), 'head', '#3a3c38', 'metal')
        for sd in 'LR': r.put(geo.ellipsoid(A('upperArm' + sd) + [0, 0.08, 0], [0.15, 0.08, 0.15], 12, 6), 'upperArm' + sd, '#3a3c38', 'metal')
    r.marks['eye'] = tuple(h + [0, 0, 0.2])
    return r, dict(aod=0.25, cam=[0.5, 0.2, 1.2], zoom=1.6)


def dentrassi():
    r = biped('dentrassi', hip=0.9, torso=0.7, neck=0.08, sh=0.32, arm=(0.36, 0.34), leg=0.17, hz=0.1)
    A = r.at; sc = Sculpt(); top = A('neck')[1]
    sc.ball((0, 0.92, 0), (0.26, 0.2, 0.22), 0.1, 'hips'); sc.ball((0, 1.15, 0.05), (0.3, 0.28, 0.27), 0.12, 'spine')
    sc.ball((0, 1.42, 0.0), (0.36, 0.26, 0.27), 0.12, 'upperChest')
    h = A('head') + [0, 0.13, 0.05]; r.bone('jaw', 'head', h + [0, -0.05, 0.02])
    sc.limb((0, top - 0.05, 0.02), h, 0.16, 0.14, 0.08, 'neck')
    sc.ball(h, (0.17, 0.18, 0.17), 0.06, 'head'); sc.ball(h + [0, -0.03, 0.12], (0.13, 0.08, 0.1), 0.05, 'head', tag='face')
    sc.ball(h + [0, -0.11, 0.11], (0.12, 0.05, 0.1), 0.03, 'jaw', tag='face')
    sc.ball(h + [0, -0.075, 0.22], (0.1, 0.02, 0.06), 0.015, sub=True)
    sc.ball(h + [0, 0.02, 0.22], (0.04, 0.03, 0.03), 0.02, 'head', tag='nose')
    for sd, g in (('L', 1), ('R', -1)):
        sc.ball(h + [0.17 * g, 0.08, -0.02], (0.03, 0.08, 0.06), 0.03, 'head')
        a, b, w = A('upperArm' + sd), A('foreArm' + sd), A('hand' + sd); X = np.array([g, 0, 0.])
        sc.limb(a, b, 0.11, 0.09, 0.07, 'upperArm' + sd); sc.limb(b, w, 0.09, 0.08, 0.05, 'foreArm' + sd)
        sc.ball(w + X * 0.08, (0.1, 0.06, 0.09), 0.04, 'hand' + sd, tag='face')
        a, b, w = A('thigh' + sd), A('shin' + sd), A('foot' + sd)
        sc.limb(a, b, 0.14, 0.11, 0.07, 'thigh' + sd); sc.limb(b, w, 0.11, 0.09, 0.05, 'shin' + sd)
        sc.ball((w[0], 0.07, 0.08), (0.11, 0.07, 0.18), 0.05, 'foot' + sd, tag='face')
    def col(v, n):
        f = sc.tagw(v, 'face')[:, None]; c = mixc('#6a4a2e', '#8a6a44', np.clip(geo.noise3(v * 6, 2) + 0.5, 0, 1))
        return c * (1 - f) + hexc('#a08068') * f
    v, t, _ = r.body(sc, 0.016, 5000, col, 'fur', 0.06)
    coat(r, 0.07, 160, 0.7, lambda P, N: (1 - sstep(0.2, 0.6, sc.tagw(P, 'face'))) * (1 - 0.8 * ((np.abs(P[:, 0]) < 0.24) & (P[:, 2] > 0.1) & (P[:, 1] > 0.65) & (P[:, 1] < 1.45))))
    gr = [(x, h[1] - 0.075 + 2.5 * x * x, h[2] + 0.205 - 4 * x * x) for x in np.linspace(-0.08, 0.08, 9)]
    r.put(geo.tube(gr, 0.016, 8, caps=True, up=(0, 0, 1), flat=0.5), 'head', '#f0ead8', 'gloss', False)
    for sg in (1, -1):
        r.put(geo.ellipsoid(h + [0.065 * sg, 0.07, 0.15], 0.03, 12, 8), 'head', '#f0f0e0', 'eye', False)
        r.put(geo.ellipsoid(h + [0.068 * sg, 0.07, 0.177], 0.014, 8, 6), 'head', '#101010', 'eye', False)
    # cook's hat, apron and lunch tray
    r.put(geo.lathe([(0.15, 0), (0.15, 0.12), (0.21, 0.2), (0.2, 0.28), (0.1, 0.33), (0, 0.33)], 20, h + [0, 0.12, -0.02], mod=lambda A_, R, Y: (R * (1 + 0.06 * np.sin(A_ * 8)), Y)), 'head', '#e8e4dc', 'cloth')
    G = np.zeros((12, 14, 3)); F = v[(v[:, 2] > 0) & (np.abs(v[:, 0]) < 0.4)]
    for i in range(12):
        zmax = 0
        for j in range(14):
            x = (i / 11 - 0.5) * (0.3 + 0.22 * sstep(0.2, 0.5, j / 13)); y = 1.45 - j / 13 * 0.8
            d = np.hypot(F[:, 0] - x, F[:, 1] - y); z = F[np.argsort(d)[:6], 2].max() + 0.05
            zmax = max(zmax * 0.995, z); G[i, j] = (x, y, zmax)
    G[..., 2] = ndimage.gaussian_filter(G[..., 2], 1, mode='nearest')
    gv, gt, _ = geo.grid(G); gt = geo.outward(gv, gt, (0, 1, 0))
    W = np.zeros((len(gv), len(r.bones))); lo = sstep(1.3, 0.95, gv[:, 1]); W[:, r.bones.index('hips')] = lo; W[:, r.bones.index('upperChest')] = 1 - lo
    r.add(gv, gt, W, mixc('#e0dcd0', '#a08860', sstep(0.3, 0.7, geo.noise3(gv * 8, 5))), 'cloth')
    r.marks['eye'] = tuple(h + [0, 0.07, 0.17])
    return r, dict(aod=0.25, cam=[0.5, 0.2, 1.2], zoom=1.6)


def penguin():
    r = biped('penguin', hip=0.3, torso=0.75, neck=0.08, sh=0.27, arm=(0.25, 0.25), leg=0.12)
    A = r.at; sc = Sculpt()
    sc.ball((0, 0.4, 0), (0.3, 0.37, 0.28), 0.1, 'hips'); sc.ball((0, 0.75, 0), (0.28, 0.34, 0.26), 0.12, 'chest')
    sc.ball((0, 1.0, 0), (0.2, 0.2, 0.19), 0.1, 'upperChest'); sc.limb((0, 1.0, 0), (0, 1.2, 0.02), 0.17, 0.15, 0.06, 'neck')
    h = A('head') + [0, 0.12, 0.02]; sc.ball(h, (0.16, 0.16, 0.17), 0.06, 'head')
    sc.limb((0, 0.25, -0.2), (0, 0.08, -0.4), 0.1, 0.03, 0.06, 'hips')
    for sd, g in (('L', 1), ('R', -1)):
        a, b, w = A('upperArm' + sd), A('foreArm' + sd), A('hand' + sd)
        sc.limb(a, b, 0.1, 0.08, 0.05, 'upperArm' + sd, squash=(1, 3, 1), tag='fl'); sc.limb(b, w + [g * 0.08, 0, 0], 0.08, 0.03, 0.03, 'foreArm' + sd, squash=(1, 3, 1), tag='fl')
    def col(v, n):
        belly = sstep(0.02, 0.12, v[:, 2] - np.abs(v[:, 0]) * 0.5) * sstep(1.2, 1.1, v[:, 1]) * (1 - sc.tagw(v, 'fl'))
        patch = sum(np.exp(-(np.linalg.norm(v - (h + [0.13 * s, -0.06, -0.02]), axis=1) / 0.07) ** 2) for s in (1, -1))
        c = mixc('#1c1e24', '#f0eee8', belly); return c * (1 - patch[:, None]) + hexc('#f0a020') * patch[:, None]
    r.body(sc, 0.012, 4000, col, 'satin', 0.08)
    r.bone('jaw', 'head', h + [0, -0.03, 0.12])
    r.put(geo.capsule(h + [0, -0.01, 0.14], h + [0, -0.03, 0.3], 0.035, 0.008, 10), 'head', '#e08a20', 'gloss')
    r.put(geo.capsule(h + [0, -0.045, 0.14], h + [0, -0.05, 0.27], 0.025, 0.006, 10), 'jaw', '#c07018', 'gloss')
    for sd, g in (('L', 1), ('R', -1)):
        r.put(geo.ellipsoid(h + [0.09 * g, 0.04, 0.125], 0.028, 10, 8), 'head', '#ffffff', 'eye', False)
        r.put(geo.ellipsoid(h + [0.1 * g, 0.04, 0.148], 0.014, 8, 6), 'head', '#080808', 'eye', False)
        r.put(geo.ellipsoid((0.12 * g, 0.04, 0.14), (0.09, 0.04, 0.15), 12, 6), 'foot' + sd, '#e08a20', 'gloss')
    # a tuft of Ford's ginger hair
    for i in range(7):
        a = i * 0.9; p0 = h + [0.04 * math.sin(a), 0.14, 0.04 * math.cos(a)]
        r.put(geo.capsule(p0, p0 + [0.05 * math.sin(a), 0.08, -0.06], 0.025, 0.005, 6, 2), 'head', '#c0602a', 'cloth')
    r.marks['eye'] = tuple(h + [0, 0.04, 0.14])
    return r, dict(aod=0.15, cam=[0.5, 0.2, 1.2], zoom=1.6)


def mouse():
    # built ten times life size and scaled down in the game
    r = biped('mouse', hip=0.32, torso=0.4, neck=0.05, sh=0.15, arm=(0.13, 0.12), leg=0.1)
    A = r.at; sc = Sculpt()
    sc.ball((0, 0.33, -0.02), (0.2, 0.2, 0.19), 0.08, 'hips'); sc.ball((0, 0.5, 0), (0.17, 0.18, 0.16), 0.08, 'chest'); sc.ball((0, 0.64, 0.01), (0.14, 0.12, 0.13), 0.06, 'upperChest')
    h = A('head') + [0, 0.12, 0.03]; r.bone('jaw', 'head', h + [0, -0.06, 0.05])
    sc.ball(h, (0.15, 0.14, 0.15), 0.06, 'head'); sc.limb(h + [0, -0.01, 0.08], h + [0, -0.04, 0.26], 0.1, 0.035, 0.05, 'head')
    sc.limb(h + [0, -0.08, 0.08], h + [0, -0.085, 0.2], 0.05, 0.02, 0.02, 'jaw')
    for sd, g in (('L', 1), ('R', -1)):
        a, b, w = A('upperArm' + sd), A('foreArm' + sd), A('hand' + sd)
        sc.limb(a, b, 0.05, 0.04, 0.04, 'upperArm' + sd); sc.limb(b, w, 0.04, 0.03, 0.02, 'foreArm' + sd)
        sc.ball(w + [g * 0.03, 0, 0], 0.035, 0.02, 'hand' + sd, tag='pink')
        a, b, w = A('thigh' + sd), A('shin' + sd), A('foot' + sd)
        sc.limb(a, b, 0.09, 0.06, 0.05, 'thigh' + sd); sc.limb(b, w + [0, 0.02, 0], 0.055, 0.035, 0.03, 'shin' + sd)
        sc.ball((w[0], 0.025, 0.06), (0.045, 0.025, 0.09), 0.02, 'foot' + sd, tag='pink')
    r.body(sc, 0.008, 4000, lambda v, n: mixc('#ece8e4', '#e0a0a0', sc.tagw(v, 'pink', 0.01)), 'fur', 0.03)
    coat(r, 0.018, 500, 0.3, lambda P, N: (1 - sc.tagw(P, 'pink', 0.01)) * sstep(0.3, 0.2, P[:, 2]))
    r.put(geo.ellipsoid(h + [0, -0.035, 0.292], 0.02, 10, 8), 'head', '#e08090', 'gloss', False)
    for sg in (1, -1):
        r.put(geo.ellipsoid(h + [0.085 * sg, 0.03, 0.12], 0.024, 12, 8), 'head', '#500810', 'eye', False)
        e = h + [0.13 * sg, 0.13, -0.04]; R = ry(25 * sg) @ rz(-25 * sg)
        r.put(geo.xf(geo.ellipsoid((0, 0, 0), (0.09, 0.1, 0.015), 16, 8), R, e), 'head', '#e8d8d4', 'skin')
        r.put(geo.xf(geo.ellipsoid((0, 0, 0.008), (0.07, 0.08, 0.012), 14, 6), R, e), 'head', '#e8a0a8', 'skin')
        for i in range(3): r.put(geo.tube([h + [0.03 * sg, -0.04, 0.24], h + [0.17 * sg, -0.07 + i * 0.035, 0.25 - i * 0.02]], 0.0015, 4), 'head', '#c8c8c8', 'cloth', False)
    tp = [(0, 0.22, -0.18), (0, 0.1, -0.4), (0.05, 0.03, -0.65), (0.15, 0.03, -0.9)]
    tb = [r.bone(f'tail{i}', 'hips' if i == 0 else f'tail{i-1}', tp[i]) for i in range(3)]
    tendril(r, tp, 0.025, 0.008, tb, '#e0a0a0', 'skin', 6, 14)
    r.marks['eye'] = tuple(h + [0, 0.03, 0.14])
    return r, dict(aod=0.1, cam=[0.7, 0.3, 1.2], zoom=1.6)


# ------------------------------------------------------------------ swimmers, centred on the origin and facing +z
def swimmer(name, L):
    r = Rig(name); r.meta['rig'] = 'swim'
    r.bone('body', None, (0, 0, 0)); r.bone('head', 'body', (0, 0, L * 0.12))
    prev = 'body'
    for i in range(4): prev = r.bone(f'tail{i}', prev, (0, 0, -L * (0.05 + i * 0.11)))
    return r


def loft(prof, n=40, seg=28):
    """prof: [(z, half width, half height, y centre, squareness)] tail to nose."""
    P = np.array(prof, float); zs = np.linspace(P[0, 0], P[-1, 0], n)
    cols = [ndimage.gaussian_filter1d(np.interp(zs, P[:, 0], P[:, i]), 1.2, mode='nearest') for i in range(1, 6)]
    cols[0][0] = cols[1][0] = cols[0][-1] = cols[1][-1] = 0.001
    a = np.linspace(0, 2 * np.pi, seg + 1); G = np.zeros((seg + 1, n, 3))
    for j in range(n):
        w, h, y, sq, _ = [c[j] for c in cols]; e = 1 / sq
        sx, sy = np.sin(a), np.cos(a)
        G[:, j] = np.stack([w * np.sign(sx) * np.abs(sx) ** e, y + h * np.sign(sy) * np.abs(sy) ** e, np.full_like(a, zs[j])], 1)
    v, t, uv = geo.grid(G); return v, geo.outward(v, t, (0, 0, 0)), uv


def swim_w(r, v, L):
    zs = [L * 0.12, 0] + [-L * (0.05 + i * 0.11) for i in range(4)]; names = ['head', 'body'] + [f'tail{i}' for i in range(4)]
    W = np.zeros((len(v), len(r.bones))); x = np.interp(-v[:, 2], [-z for z in zs], np.arange(6))
    i = np.minimum(x.astype(int), 4); f = x - i
    for k in range(6):
        W[:, r.bones.index(names[k])] = np.where(i == k, 1 - f, 0) + np.where(i + 1 == k, f, 0)
    return W


def fin(root, tip, chord, thick, sweep=0.3, up=(0, 1, 0)):
    root, tip = np.asarray(root, float), np.asarray(tip, float); n = 8
    f = np.linspace(0, 1, n)[:, None]; path = root + (tip - root) * f + np.array([0, 0, -sweep]) * f ** 2 * np.linalg.norm(tip - root)
    rad = chord * (1 - f[:, 0] ** 1.8 * 0.9)
    return geo.tube(path, rad, 10, caps=True, up=up, flat=thick)


def whale():
    L = 16.0; r = swimmer('whale', L)
    prof = [(-7.5, 0.05, 0.1, 0.1, 1, 0), (-6.5, 0.3, 0.5, 0.1, 1, 0), (-4.5, 0.7, 1.0, 0.05, 1, 0), (-2, 1.25, 1.5, 0, 1, 0), (0.5, 1.5, 1.7, 0, 1.1, 0),
            (2.5, 1.4, 1.75, 0.15, 1.4, 0), (5, 1.1, 1.6, 0.4, 1.8, 0), (7, 0.95, 1.45, 0.5, 2, 0), (7.8, 0.7, 1.2, 0.55, 1.8, 0), (8.1, 0.2, 0.5, 0.6, 1.2, 0)]
    v, t, _ = loft(prof, 70, 40)
    wr = geo.noise3(v * [1.2, 2.5, 0.8], 3) * 0.06 * sstep(3, 0, v[:, 2])
    hump = 0.35 * np.exp(-((v[:, 2] + 3) / 0.7) ** 2) * sstep(0.5, 1.2, v[:, 1]) * np.exp(-(v[:, 0] / 0.4) ** 2)
    n = geo.seam_normals(v, t); v = v + n * wr[:, None]; v[:, 1] += hump
    scar = sstep(0.55, 0.8, geo.noise3(v * [2, 3, 0.7], 9)) * sstep(4, 7, v[:, 2])
    col = mixc('#4a4c52', '#6a6a6e', np.clip(geo.noise3(v * 0.8, 1) * 0.6 + 0.5 + sstep(-0.5, -1.5, v[:, 1]) * 0.5, 0, 1))
    col = col + scar[:, None] * 0.15
    r.add(v, t, swim_w(r, v, L), col, 'hide')
    r.bone('jaw', 'head', (0, -1.1, 2.2))
    r.put(geo.capsule((0, -1.25, 2.4), (0, -1.05, 7.0), 0.4, 0.16, 12, 3, 0.7), 'jaw', '#8a8888', 'hide')
    for i in range(10):
        z = 3.6 + i * 0.34; y = -1.0 + (z - 2.4) * 0.03 - (z - 2.4) * 0.03
        for sg in (1, -1): r.put(geo.capsule((sg * 0.15, y - 0.05, z), (sg * 0.15, y + 0.12, z), 0.04, 0.01, 6, 1), 'jaw', '#f0ead8', 'gloss', False)
    for sd, sg in (('L', 1), ('R', -1)):
        r.put(geo.ellipsoid((sg * 1.36, -0.5, 2.6), 0.13, 12, 8), 'head', '#101010', 'eye', False)
        r.bone('fin' + sd, 'body', (sg * 1.3, -0.8, 1.4))
        r.put(fin((sg * 1.2, -0.8, 1.4), (sg * 2.6, -1.5, 0.6), 0.5, 0.25), 'fin' + sd, '#4a4c52', 'hide')
        r.put(fin((0, 0.1, -7.2), (sg * 2.4, 0.1, -8.2), 0.9, 0.15, 0.2), 'tail3', '#4a4c52', 'hide')
    r.marks['eye'] = (0, 0, 6)
    return r, dict(aod=1.5, cam=[1, 0.5, 0.8], zoom=1.3)


def dolphin():
    L = 2.6; r = swimmer('dolphin', L)
    prof = [(-1.2, 0.02, 0.03, 0, 1, 0), (-1.0, 0.04, 0.08, 0, 1, 0), (-0.6, 0.12, 0.17, 0, 1, 0), (-0.1, 0.22, 0.26, 0, 1, 0), (0.4, 0.22, 0.25, 0.01, 1, 0),
            (0.75, 0.17, 0.2, 0.02, 1, 0), (0.95, 0.1, 0.11, -0.02, 1, 0), (1.02, 0.06, 0.055, -0.06, 1, 0), (1.25, 0.04, 0.035, -0.07, 1, 0), (1.3, 0.01, 0.01, -0.07, 1, 0)]
    v, t, _ = loft(prof, 50, 28)
    n = geo.seam_normals(v, t)
    col = mixc('#5a6878', '#d8dce0', sstep(-0.1, -0.6, n[:, 1] + 0.15 * np.sin(v[:, 2] * 4)))
    r.add(v, t, swim_w(r, v, L), col, 'gloss')
    r.put(fin((0, 0.2, 0.0), (0, 0.5, -0.15), 0.18, 0.15, 0.5, up=(1, 0, 0)), 'body', '#5a6878', 'gloss')
    for sd, sg in (('L', 1), ('R', -1)):
        r.put(geo.ellipsoid((sg * 0.165, 0.0, 0.75), 0.022, 10, 6), 'head', '#0a0a0a', 'eye', False)
        r.bone('fin' + sd, 'body', (sg * 0.17, -0.13, 0.45))
        r.put(fin((sg * 0.15, -0.12, 0.45), (sg * 0.42, -0.3, 0.25), 0.1, 0.2), 'fin' + sd, '#5a6878', 'gloss')
        r.put(fin((0, 0, -1.15), (sg * 0.32, 0, -1.3), 0.12, 0.15, 0.2), 'tail3', '#5a6878', 'gloss')
    r.marks['eye'] = (0, 0, 0.8)
    return r, dict(aod=0.3, cam=[1, 0.5, 0.8], zoom=1.3)


ALL = dict(marvin=marvin, jeltz=lambda: vogon('jeltz', True), vogon=vogon, dentrassi=dentrassi, penguin=penguin, mouse=mouse, whale=whale, dolphin=dolphin, dog=dog)
if __name__ == '__main__':
    os.makedirs(f'{OUT}/cast', exist_ok=True)
    a = args(); pv = 'preview' in a
    for n in [x for x in a if x != 'preview'] or list(ALL):
        bl.reset(); r, kw = ALL[n](); r.build(preview=pv, **kw)
