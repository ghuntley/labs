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

KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, fur=11, marble=12, wing=13, flesh=14)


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
    def __init__(s, name): s.name = name; s.bones = []; s.par = []; s.J = []; s.parts = []; s.marks = {}; s.coat = None
    def bone(s, n, p, at): s.bones.append(n); s.par.append(s.bones.index(p) if p else -1); s.J.append(np.asarray(at, float)); return n
    def at(s, n): return s.J[s.bones.index(n)]
    def rigid(s, n, b): W = np.zeros((n, len(s.bones))); W[:, s.bones.index(b)] = 1; return W
    def add(s, v, t, W, col, kind='skin', uv=None, n=None, occl=True):
        if isinstance(W, str): W = s.rigid(len(v), W)
        if isinstance(col, str): col = hexc(col)
        col = np.broadcast_to(np.asarray(col, float), (len(v), 3)).copy()
        s.parts.append(dict(v=np.asarray(v, float), t=np.asarray(t), W=W, col=col, kind=KIND[kind], uv=np.full((len(v), 2), 0.02) if uv is None else uv,
                            n=geo.seam_normals(v, t) if n is None else n, occl=occl))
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
        ao[K == KIND['glow']] = 1
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
        if tw.shape[1] < 4:
            pad = 4 - tw.shape[1]; top = np.pad(top, ((0, 0), (0, pad))); tw = np.pad(tw, ((0, 0), (0, pad)))
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        if tex is None: tex = np.ones((8, 8, 4))
        save_img(tex, f'cast/{s.name}.webp', q=82)
        pk = Pack(kind='char', bones=s.bones, parents=s.par, height=float(V[:, 1].max()), eye=[float(x) for x in s.marks.get('eye', V.mean(0))],
                  marks={k: [round(float(x), 4) for x in v] for k, v in s.marks.items()}, expr=[], **({'coat': s.coat} if s.coat else {}))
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


# ------------------------------------------------------------------ Fortinbras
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
    r.body(sc, 0.008, 5000, lambda v, n: mixc('#26232a', '#3a3436', np.clip(geo.noise3(v * 8, 1) + 0.3, 0, 1)), 'fur', 0.025)
    # setter feathering on chest, belly, legs and tail
    def feather(P, N):
        tail = sstep(-0.36, -0.45, P[:, 2]); belly = sstep(-0.2, -0.7, N[:, 1]) * (P[:, 1] > 0.35); leg = ((P[:, 1] < 0.45) & (P[:, 1] > 0.15)) * sstep(0, -0.6, N[:, 2])
        return 0.25 * (P[:, 2] < 0.55) + np.maximum.reduce([tail, belly, leg * 0.8, sstep(0.2, 0.3, P[:, 2]) * (P[:, 1] < 0.7) * 0.8]) * (P[:, 2] < 0.45)
    coat(r, 0.05, 420, 0.8, feather)
    for sg in (1, -1):
        v, t, _ = geo.ellipsoid((0.042 * sg, 0.835, 0.515), 0.011, 8, 6); r.add(v, t, 'head', '#1a0e08', 'eye', occl=False)
    r.marks['eye'] = (0, 0.83, 0.5)
    return r, dict(aod=0.15)


def cat():
    r = Rig('cat'); sc = Sculpt()
    r.bone('hips', None, (0, 0.13, -0.07)); r.bone('chest', 'hips', (0, 0.135, 0.05)); r.bone('neck', 'chest', (0, 0.15, 0.09)); r.bone('head', 'neck', (0, 0.18, 0.11))
    sc.ball((0, 0.13, 0.04), (0.05, 0.055, 0.07), 0.03, 'chest'); sc.ball((0, 0.13, -0.06), (0.052, 0.056, 0.07), 0.03, 'hips')
    sc.limb((0, 0.14, 0.07), (0, 0.18, 0.11), 0.04, 0.038, 0.02, 'neck')
    sc.ball((0, 0.195, 0.125), (0.052, 0.046, 0.048), 0.02, 'head'); sc.ball((0, 0.18, 0.168), (0.022, 0.017, 0.018), 0.012, 'head', tag='muz')
    legs = {}
    for sg, sd in ((1, 'L'), (-1, 'R')):
        x = 0.03 * sg
        legs['F' + sd] = ([(x, 0.12, 0.06), (x, 0.07, 0.06), (x, 0.03, 0.065), (x, 0.012, 0.075)], [0.022, 0.017, 0.015, 0.016])
        legs['B' + sd] = ([(x, 0.12, -0.07), (x, 0.075, -0.04), (x, 0.035, -0.08), (x, 0.012, -0.07)], [0.03, 0.02, 0.015, 0.016])
        sc.limb((0.03 * sg, 0.225, 0.12), (0.04 * sg, 0.265, 0.118), 0.02, 0.004, 0.008, 'head', squash=(1, 1, 1.6))
    quad(r, sc, None, None, legs, 0.015)
    tp = [(0, 0.14, -0.12), (0, 0.17, -0.18), (0, 0.23, -0.21), (0, 0.29, -0.2)]
    tb = [r.bone(f'tail{i}', 'hips' if i == 0 else f'tail{i-1}', tp[i]) for i in range(3)]
    sc.chain(tp, [0.016, 0.015, 0.014, 0.011], 0.01, tb)
    r.body(sc, 0.004, 2600, lambda v, n: mixc('#8a8a8e', '#c8c8c8', np.clip(sc.tagw(v, 'muz') + sstep(0.04, 0.0, v[:, 1]) * 0.6 + sstep(0, -0.8, n[:, 1]) * 0.5, 0, 1)), 'fur', 0.012)
    coat(r, 0.016, 900, 0.4, lambda P, N: 1 - 0.7 * sstep(0.14, 0.17, P[:, 2]))
    for sg in (1, -1):
        v, t, _ = geo.ellipsoid((0.021 * sg, 0.2, 0.163), 0.0075, 8, 6); r.add(v, t, 'head', '#4a5a30', 'eye', occl=False)
    v, t, _ = geo.ellipsoid((0, 0.186, 0.186), 0.005, 6, 4); r.add(v, t, 'head', '#d08088', 'skin', occl=False)
    r.marks['eye'] = (0, 0.2, 0.16)
    return r, dict(aod=0.05)


# ------------------------------------------------------------------ Aunt Beast
def beast():
    r = Rig('beast'); sc = Sculpt()
    r.bone('hips', None, (0, 1.15, -0.05)); r.bone('spine', 'hips', (0, 1.45, 0)); r.bone('chest', 'spine', (0, 1.85, 0.08)); r.bone('neck', 'chest', (0, 2.3, 0.18)); r.bone('head', 'neck', (0, 2.45, 0.25))
    sc.ball((0, 1.15, -0.05), (0.4, 0.34, 0.34), 0.18, 'hips'); sc.ball((0, 1.5, 0.05), (0.46, 0.45, 0.4), 0.18, 'spine')
    sc.ball((0, 1.98, 0.06), (0.48, 0.42, 0.37), 0.18, 'chest'); sc.ball((0, 2.22, -0.04), (0.4, 0.26, 0.32), 0.15, 'chest')
    sc.limb((0, 2.2, 0.1), (0, 2.45, 0.25), 0.25, 0.2, 0.12, 'neck')
    hc = np.array([0, 2.64, 0.3])
    sc.ball(hc, (0.24, 0.3, 0.27), 0.12, 'head'); sc.ball(hc + [0, -0.12, 0.13], (0.17, 0.18, 0.17), 0.1, 'head')
    sc.ball(hc + [0, 0.1, 0.12], (0.2, 0.16, 0.17), 0.1, 'head')
    for sg in (1, -1):  # soft indentations where eyes would be
        sc.ball(hc + [0.105 * sg, 0.03, 0.285], (0.06, 0.045, 0.05), 0.06, sub=True)
        sc.ball(hc + [0.13 * sg, -0.12, 0.24], (0.03, 0.05, 0.04), 0.05, sub=True)
    sc.ball(hc + [0, -0.19, 0.31], (0.055, 0.02, 0.05), 0.04, sub=True)
    rng = np.random.default_rng(4); extra = []; hands = []
    for sg, sd in ((1, 'L'), (-1, 'R')):
        for j, (y, z, x0) in enumerate(((2.15, 0.0, 0.46), (1.72, 0.2, 0.4))):
            a = np.array([x0 * sg, y, z]); b = a + (np.array([0.36 * sg, -0.42, 0.0]) if j == 0 else np.array([0.22 * sg, -0.3, 0.3])); c = b + (np.array([0.05 * sg, -0.3, 0.42]) if j == 0 else np.array([-0.12 * sg, -0.05, 0.4]))
            u = r.bone(f'arm{j}{sd}', 'chest' if j == 0 else 'spine', a); f = r.bone(f'fore{j}{sd}', u, b); h = r.bone(f'hand{j}{sd}', f, c)
            sc.chain([a, b, c], [0.15 - 0.03 * j, 0.115 - 0.02 * j, 0.08], 0.07, [u, f]); sc.ball(c, 0.09, 0.05, h); hands.append(c)
            d = norm(c - b); tb = r.bone(f'fing{j}{sd}', h, c + d * 0.15)
            for i in range(9):
                ang = i / 9 * 6.283 + rng.normal() * 0.2; side = norm(np.cross(d, [0, 1, 0])); up = np.cross(d, side); o = side * math.cos(ang) + up * math.sin(ang)
                ln = 0.3 + rng.random() * 0.2; curl = rng.normal(0, 0.05, 3)
                extra.append(([c + o * 0.04, c + d * 0.12 + o * 0.09, c + d * ln * 0.65 + o * 0.12 + curl + [0, -0.05, 0], c + d * ln + o * 0.08 - curl + [0, -0.16, 0]], 0.026, 0.006, [h, tb]))
        a = np.array([0.25 * sg, 1.1, -0.05]); b = np.array([0.34 * sg, 0.62, 0.15]); c = np.array([0.32 * sg, 0.15, -0.05])
        t_, s_, f_ = r.bone('thigh' + sd, 'hips', a), r.bone('shin' + sd, 'thigh' + sd, b), r.bone('foot' + sd, 'shin' + sd, c)
        sc.chain([a, b, c], [0.25, 0.17, 0.13], 0.1, [t_, s_]); sc.ball(c + [0, -0.06, 0.12], (0.16, 0.1, 0.25), 0.06, f_)
    for g in range(4): r.bone(f'crown{g}', 'head', hc + [0.15 * math.cos(g * 1.57), 0.18, 0.15 * math.sin(g * 1.57) - 0.05])
    for i in range(40):
        az = 0.95 + (i / 39) * (2 * math.pi - 1.9) + rng.normal() * 0.08; el = -0.25 + ((i * 0.618) % 1) * 1.6
        d = np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)])
        p0 = hc + d * np.array([0.2, 0.25, 0.22]); ln = 0.55 + rng.random() * 0.45
        out = norm(d * [1, 0.2, 1] + [0, 0, -0.45]); w = rng.normal(0, 0.05, 3)
        extra.append(([p0, p0 + d * 0.09 + out * 0.06, p0 + d * 0.16 + out * ln * 0.35 + w - [0, ln * 0.3, 0], p0 + d * 0.16 + out * ln * 0.45 - w - [0, ln * 0.9, 0]], 0.03, 0.007, ['head', f'crown{i % 4}']))
    face = lambda v: sstep(0.26, 0.16, np.linalg.norm((v - (hc + [0, -0.06, 0.24])) * [1.1, 0.9, 1], axis=1))
    hands = np.array(hands); hand = lambda v: sstep(0.2, 0.08, cKDTree(hands).query(v)[0])
    def col(v, n=None):
        c = mixc('#8f8a84', '#b5aea4', np.clip(geo.noise3(v * 2.5, 2) * 0.5 + 0.5 + sstep(0.15, 0.45, v[:, 2]) * 0.35, 0, 1))
        return c
    def skin(v, n):
        c = col(v); f = np.maximum(face(v), hand(v))[:, None]
        dim = sum(np.exp(-(np.linalg.norm(v - (hc + [0.105 * sg, 0.03, 0.25]), axis=1) / 0.05) ** 2) for sg in (1, -1))
        return (c * (1 - f) + hexc('#a89a94') * f) * (1 - 0.2 * np.clip(dim, 0, 1))[:, None]
    r.body(sc, 0.022, 6000, skin, 'fur', 0.08, disp=lambda p: geo.noise3(p * [9, 4, 9], 5) * 0.006 * (1 - face(p)))
    def grow(P, N):
        L = 0.75 + 0.25 * sstep(1.7, 2.2, P[:, 1]) - 0.3 * sstep(0.6, 0.2, P[:, 1]) - 0.3 * sstep(2.4, 2.6, P[:, 1])
        return L * (1 - sstep(0.15, 0.7, face(P))) * (1 - sstep(0.0, 0.6, hand(P))) * sstep(0.04, 0.2, P[:, 1])
    coat(r, 0.11, 150, 0.7, grow)
    for pts, a, b, bs in extra:
        p0 = np.asarray(pts[0]); L = np.linalg.norm(np.asarray(pts[-1]) - p0)
        tendril(r, pts, a, b, bs, lambda v: mixc('#8a807a', '#c4b4ae', np.clip(np.linalg.norm(v - p0, axis=1) / L, 0, 1)), 'skin', seg=5, n=9)
    r.marks['eye'] = tuple(hc + [0, 0, 0.25]); r.marks['hold'] = (0, 1.7, 0.75)
    return r, dict(aod=0.4)


# ------------------------------------------------------------------ IT
def brain():
    r = Rig('brain'); r.bone('root', None, (0, 0, 0)); r.bone('core', 'root', (0, 0.6, 0))
    rng = np.random.default_rng(11)
    # gyri: a few warped sine fields, ridged
    dirs = norm(rng.normal(size=(10, 3)))
    def gyri(p):
        q = p * 8.5; w = np.stack([np.sin(q[:, 1] * 1.3 + 1) + np.sin(q[:, 2] * 1.7), np.sin(q[:, 2] * 1.1 + 2) + np.sin(q[:, 0] * 1.9), np.sin(q[:, 0] * 1.5) + np.sin(q[:, 1] * 2.1)], 1)
        q = q + w * 0.9; f = sum(np.sin(q @ d * 2.2 + i) for i, d in enumerate(dirs[:6])) / 2.4
        return np.abs(f)
    sc = Sculpt()
    for sg in (1, -1):
        sc.ball((0.36 * sg, 0.72, 0.0), (0.42, 0.55, 0.95), 0.1, 'core')
        sc.ball((0.5 * sg, 0.45, 0.1), (0.26, 0.26, 0.5), 0.12, 'core', rot=rx(-12))
        sc.ball((0.3 * sg, 0.3, -0.62), (0.3, 0.2, 0.26), 0.05, 'core', tag='cb')
    sc.limb((0, 0.5, -0.25), (0, -0.1, -0.4), 0.16, 0.1, 0.08, 'root', tag='stem')
    sc.ball((0, 1.25, 0), (0.035, 0.5, 1.3), 0.06, sub=True)
    def disp(p):
        g = gyri(p); cb = sc.tagw(p, 'cb', 0.03); st = sc.tagw(p, 'stem', 0.03)
        return (0.04 * sstep(0.4, 0.0, g)) * (1 - cb - st).clip(0, 1) + 0.012 * np.sin(p[:, 1] * 110) * cb
    v, t = sc.mesh(0.009, disp, pad=0.08)
    g = gyri(v); cb = sc.tagw(v, 'cb', 0.03); st = sc.tagw(v, 'stem', 0.03)
    sul = sstep(0.45, 0.05, g) * (1 - cb - st).clip(0, 1)
    col = mixc('#c98f8c', '#5a1a24', sul)
    vein = sstep(0.06, 0.0, np.abs(geo.noise3(v * 4, 9))) * 0.6
    col = col * (1 - vein[:, None]) + hexc('#7a1020') * vein[:, None]
    col = col * (1 - cb[:, None] * 0.4) + hexc('#a86a70') * cb[:, None] * 0.4
    v2, t2 = dec(v, t, 20000, 1)
    _, i = cKDTree(v).query(v2)
    W = sc.weights(v2, r.bones, 0.15)
    r.add(v2, t2, W, col[i], 'flesh', n=bl.vnormals(v2, t2))
    r.marks['eye'] = (0, 0.7, 0.9)
    return r, dict(aod=0.25)


# ------------------------------------------------------------------ the winged being of Uriel
def feather_tex():
    S = 1024; y, x = np.mgrid[0:S, 0:S] / S
    img = np.ones((S, S, 4)); rng = np.random.default_rng(3)
    # right half: one feather, shaft along v
    u = (x - 0.75) / 0.22
    w = np.where(y < 0.06, 0.05, np.clip(np.sin(np.clip((y - 0.04) / 0.96, 0, 1) * np.pi * 0.9 + 0.12) ** 0.6, 0, 1))
    w = w * np.where(u > 0, 1.0, 0.8)
    ph = y * 260 - np.abs(u) * 60
    gap = ndimage.gaussian_filter1d(rng.random(4000), 3); gap = (gap - gap.mean()) / gap.std()
    g = gap[(ph + 200).astype(int) + (u > 0) * 1000]
    inside = (np.abs(u) < w) & ~((g > 2.0) & (np.abs(u) > w * 0.45))
    barb = 0.9 + 0.06 * np.sin(ph * 2.2) + 0.04 * g
    shaft = np.exp(-(u / (0.035 * (1.1 - y))) ** 2)
    c = (barb * (0.8 + 0.2 * (1 - np.abs(u).clip(0, 1))) * (0.75 + 0.25 * sstep(0, 0.4, y)) + shaft * 0.2).clip(0, 1)
    m = x > 0.5
    img[m, :3] = c[m, None]; img[m, 3] = inside[m]
    s = ndimage.gaussian_filter(rng.random((S, S)), (40, 1.4), mode='wrap'); s = (s - s.mean()) / s.std()
    m2 = (x < 0.5) & (y > 0.5); img[m2, :3] = (0.82 + 0.12 * s[m2, None]).clip(0, 1)
    return img


def centaur():
    import cast, colorsys
    from cast import B, BT, NB, macro, gw, HANDS, ARMS, TORSO
    from rig import BI, PARENT, BONES
    r = Rig('centaur'); sc = Sculpt()
    r.bone('hips', None, (0, 1.45, -0.55)); r.bone('chest', 'hips', (0, 1.5, 0.35))
    sc.ball((0, 1.46, -0.64), (0.34, 0.35, 0.44), 0.2, 'hips')
    sc.ball((0, 1.36, -0.1), (0.36, 0.36, 0.62), 0.2, 'hips')
    sc.ball((0, 1.38, 0.4), (0.32, 0.41, 0.42), 0.2, 'chest')
    sc.ball((0, 1.64, 0.56), (0.27, 0.32, 0.25), 0.2, 'chest')
    sc.ball((0, 1.88, 0.62), (0.24, 0.24, 0.18), 0.18, 'chest')
    legs = {}
    for sg, sd in ((1, 'L'), (-1, 'R')):
        x = 0.19 * sg
        legs['F' + sd] = ([(x, 1.3, 0.5), (x, 0.98, 0.5), (x, 0.55, 0.52), (x, 0.14, 0.52)], [0.15, 0.11, 0.066, 0.052])
        legs['B' + sd] = ([(x, 1.4, -0.68), (x * 1.1, 1.0, -0.52), (x, 0.6, -0.82), (x, 0.14, -0.76)], [0.21, 0.15, 0.072, 0.052])
        sc.ball((x * 0.9, 1.25, -0.66), (0.18, 0.32, 0.3), 0.14, f'B{sd}0'); sc.ball((x * 0.85, 1.3, 0.48), (0.15, 0.27, 0.2), 0.14, f'F{sd}0')
        sc.ball((x * 0.6, 1.38, 0.7), (0.13, 0.2, 0.14), 0.12, 'chest')
        sc.ball((x, 0.55, 0.53), 0.074, 0.04, f'F{sd}2'); sc.ball((x, 0.6, -0.84), 0.078, 0.04, f'B{sd}2')
        sc.ball((x, 0.17, 0.52), 0.062, 0.03, f'F{sd}2'); sc.ball((x, 0.17, -0.76), 0.062, 0.03, f'B{sd}2')
        sc.limb((x, 0.14, 0.53), (x, 0.04, 0.58), 0.056, 0.082, 0.03, f'F{sd}2', tag='hoof'); sc.limb((x, 0.14, -0.75), (x, 0.04, -0.7), 0.056, 0.082, 0.03, f'B{sd}2', tag='hoof')
    quad(r, sc, None, None, legs, 0.1)
    tp = [(0, 1.6, -1.0), (0, 1.52, -1.28), (0, 1.15, -1.46), (0, 0.6, -1.55)]
    tb = [r.bone(f'tail{i}', 'hips' if i == 0 else f'tail{i-1}', tp[i]) for i in range(3)]
    sc.chain(tp, [0.07, 0.12, 0.13, 0.03], 0.06, tb, tag='tail')
    marble = lambda v, n: mixc('#e4e0da', '#cfcac6', np.clip(geo.noise3(v * 2, 3) * 0.5 + 0.5, 0, 1))
    r.body(sc, 0.02, 7000, lambda v, n: marble(v, n) * (1 - 0.35 * sc.tagw(v, 'hoof'))[:, None] * (1 - 0.12 * sc.tagw(v, 'tail'))[:, None], 'marble', 0.07, sm=6, disp=lambda p: 0.012 * np.sin(np.arctan2(p[:, 0], p[:, 2] + 1.35) * 14 + p[:, 1] * 3) * (p[:, 2] < -1.1))
    # human torso from MakeHuman
    sh = {**macro('male', {'young': 1.0}, muscle=0.8, weight=0.0), 'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 1.0,
          'torso/torso-vshape-incr': 0.6, 'chin/chin-prominent-incr': 0.3, 'cheek/*-cheek-bones-incr': 0.4, 'nose/nose-greek-incr': 0.6}
    P = B.posed(sh, 2.55); J = P['J']
    off = np.array([0, 1.74, 0.62]) - J['hips'] * [0, 1, 1]
    mp = {'spine': 'tspine', 'chest': 'tchest', 'upperChest': 'tupper', 'neck': 'neck', 'head': 'head'}
    for sd in 'LR':
        for b in ('shoulder', 'upperArm', 'foreArm', 'hand'): mp[b + sd] = b + sd
    for b, nb in mp.items(): r.bone(nb, mp.get(PARENT[b], 'chest'), J[b] + off)
    keepw = gw(*mp.keys(), *HANDS)[:NB]
    V = P['v'] + off
    def skinw(used):
        W = np.zeros((len(used), len(r.bones)))
        for b in BONES:
            tgt = mp.get(b) or ('hand' + b[-1] if b in HANDS else 'tspine')
            W[:, r.bones.index(tgt)] += B.W[used, BI[b]]
        low = sstep(2.1, 1.88, V[used][:, 1]); W = W * (1 - low[:, None]); W[:, r.bones.index('chest')] += low
        return W
    def relax(v, W):
        for sd, sg in (('L', 1), ('R', -1)):
            piv = J['upperArm' + sd] + off; R = rz(-62 * sg) @ ry(-10 * sg)
            ids = [r.bones.index(b + sd) for b in ('upperArm', 'foreArm', 'hand')]
            w = W[:, ids].sum(1)[:, None]; v = v * (1 - w) + ((v - piv) @ R.T + piv) * w
        return v
    T = BT[(keepw[BT] > 0.5).all(1) & (V[BT][:, :, 1].mean(1) > 1.86)]
    used, inv = np.unique(T, return_inverse=True); t = inv.reshape(-1, 3); W = skinw(used); v = relax(V[used], W)
    v2, t2 = dec(v, t, 6000)
    d, i = cKDTree(v).query(v2, k=3); ww = 1 / (d + 1e-4); ww /= ww.sum(1, keepdims=True)
    n2 = bl.vnormals(v2, t2); r.add(v2, t2, (W[i] * ww[..., None]).sum(1), marble(v2, n2), 'marble', n=n2)
    # a draped mantle over the chest, gathered at the waist
    TT = tris(np.array([[c[0] for c in f] for f in B.b.faces_of('helper-tights')]))
    neck = J['neck'][1] + off[1]; cen = V[TT].mean(1)
    sel = (gw(*TORSO)[TT].mean(1) > 0.6) & (cen[:, 1] > 1.8) & (cen[:, 1] < neck - 0.1 + 0.12 * np.clip(np.abs(cen[:, 0]) / 0.25, 0, 1))
    used, inv = np.unique(TT[sel], return_inverse=True); t = inv.reshape(-1, 3); W = skinw(used); A = adjacency(t, len(used))
    n0 = bl.vnormals(V[used], t); mv = smooth(V[used] + n0 * 0.035, A, 12, 0.5)
    dd = ((mv - V[used]) * n0).sum(1); mv += n0 * np.maximum(0.022 - dd, 0)[:, None]
    fold = np.sin((mv[:, 0] * 0.8 + mv[:, 1] * 0.6) * 38 + geo.noise3(mv * 4, 2) * 2)
    mv = relax(mv + n0 * (0.012 * (fold + 1))[:, None], W)
    r.add(mv, t, W, mixc('#c9c6cc', '#ece8e4', fold * 0.5 + 0.5), 'satin', n=bl.vnormals(mv, t))
    # girdle where mantle meets flank
    band = mv[np.abs(mv[:, 1] - 1.95) < 0.05]; cz = (band[:, 2].min() + band[:, 2].max()) / 2; ang = np.arctan2(band[:, 0], band[:, 2] - cz); rad = np.hypot(band[:, 0], band[:, 2] - cz)
    a_ = np.linspace(-np.pi, np.pi, 40, endpoint=False)
    rr = np.array([rad[np.abs(np.angle(np.exp(1j * (ang - q)))) < 0.25].max() for q in a_]); rr = ndimage.uniform_filter1d(rr, 5, mode='wrap')
    g = geo.tube(np.stack([np.sin(a_) * rr, np.full(40, 1.95), cz + np.cos(a_) * rr], 1), 0.03, 8, closed=True); r.add(g[0], g[1], 'chest', '#d8c090', 'metal')
    # relax the arm joints
    for sd, sg in (('L', 1), ('R', -1)):
        piv = J['upperArm' + sd] + off; R = rz(-62 * sg) @ ry(-10 * sg)
        for b in ('upperArm', 'foreArm', 'hand'): i = r.bones.index(b + sd); r.J[i] = (r.J[i] - piv) @ R.T + piv
    for e in ('helper-l-eye', 'helper-r-eye'):
        ev = P['v'][B.b.groups[e]] + off; g = geo.ellipsoid(ev.mean(0), np.ptp(ev[:, 1]) / 2, 10, 6); r.add(g[0], g[1], 'head', '#b8b0a8', 'gloss', occl=False)
    eye = P['v'][B.b.groups['helper-l-eye']].mean(0) + off; r.marks['eye'] = (0, eye[1], eye[2])
    # flowing hair swept back from the brow
    hp = cast.proxy('long01'); hv = P['f'](cast.fit_proxy(hp, P['raw'])) + off
    hc = np.array([0, eye[1], eye[2] - 0.11]); rel = hv - hc
    lowh = np.minimum(rel[:, 1], 0); rel[:, 1] -= lowh * 0.5
    ang = np.arctan2(rel[:, 0], rel[:, 2]); rad = np.hypot(rel[:, 0], rel[:, 2])
    w = sstep(0.1, -0.02, rel[:, 1]); lim = 1.3
    a2 = np.sign(ang + 1e-6) * (lim + (np.pi - lim) * np.abs(ang) / np.pi); a3 = ang + (a2 - ang) * w
    hv = hc + np.stack([np.sin(a3) * rad, rel[:, 1], np.cos(a3) * rad], 1)
    cap = cast.proxy('short02'); cv = P['f'](cast.fit_proxy(cap, P['raw'])) + off; cv = hc + (cv - hc) * 1.05
    for vv, tt, k in ((hv, hp['T'], 1500), (cv, cap['T'], 800)):
        hv2, ht2 = dec(vv, tt, k)
        huv = np.stack([0.05 + 0.4 * (np.arctan2(hv2[:, 0], hv2[:, 2] - hc[2]) / 6.3 + 0.5), 0.55 + 0.4 * (hv2[:, 1] - hv2[:, 1].min()) / np.ptp(hv2[:, 1])], 1)
        r.add(hv2, ht2, 'head', '#dcd2c0', 'hair', uv=huv, occl=False)
    # wings: spread sideways in the bind pose, feathers trailing back
    rng = np.random.default_rng(5)
    for sd, sg in (('L', 1), ('R', -1)):
        root = J['upperChest'] + off + [0.14 * sg, 0.1, -0.16]
        pts = [root, root + [0.8 * sg, 0.4, -0.05], root + [1.85 * sg, 0.62, 0.08], root + [2.9 * sg, 0.55, -0.15]]
        wb = [r.bone(f'wing{i}{sd}', 'tupper' if i == 0 else f'wing{i-1}{sd}', pts[i]) for i in range(3)]
        arm = geo.spline(pts, 32)
        def wts(f, n):
            W = np.zeros((n, len(r.bones))); x = np.clip(f * 3 - 0.5, 0, 2); i = min(int(x), 1); a = x - i
            W[:, r.bones.index(wb[i])] = 1 - a; W[:, r.bones.index(wb[i + 1])] = a; return W
        av, at, _ = geo.tube(arm, np.linspace(0.09, 0.02, 32), 8, caps=True)
        AW = np.concatenate([wts(min(i // 9, 31) / 31, 1) for i in range(32 * 9)] + [wts(0, 9), wts(1, 9)])
        r.add(av, at, AW, '#e8e4de', 'marble')
        fv, ft, fu, fc, fw = [], [], [], [], []; o = 0
        for layer, (count, L, wid, lift) in enumerate(((26, 1.0, 0.28, 0.0), (22, 0.64, 0.27, 0.035), (18, 0.38, 0.25, 0.065), (14, 0.2, 0.24, 0.09))):
            for i in range(count):
                f = 0.03 + 0.97 * i / (count - 1); p0 = arm[int(f * 31)] + [0, lift, 0.03 * (layer > 0)]
                ln = (0.95 + 0.75 * math.sin(min(f, 0.95) * 2.1) ** 1.5 + (0.3 if f > 0.7 else 0)) * L * (0.95 + 0.1 * rng.random())
                sweep = 0.05 + 1.3 * f ** 2.2
                d = norm([math.sin(sweep) * sg, -0.1, -math.cos(sweep)]); s_ = norm(np.cross(d, [0, 1, 0]))
                nrm_ = np.cross(s_, d) * (1 if np.cross(s_, d)[1] > 0 else -1)
                rows = 4; G = np.zeros((rows, 3, 3)); U = np.zeros((rows, 3, 2))
                for a in range(rows):
                    q = a / (rows - 1)
                    for b in range(3):
                        G[a, b] = p0 + d * ln * q + s_ * (b - 1) * wid * 0.6 * (0.8 + 0.4 * L) + nrm_ * (0.025 * (1 - abs(b - 1)) - 0.1 * ln * q * q + 0.006 * (i % 3) + (b - 1) * 0.012)
                        U[a, b] = (0.75 + (b - 1) * 0.23, 0.02 + 0.96 * q)
                gv, gt, _ = geo.grid(G)
                if np.cross(gv[gt[0, 1]] - gv[gt[0, 0]], gv[gt[0, 2]] - gv[gt[0, 0]])[1] < 0: gt = gt[:, ::-1]
                hue = (f * 0.85 + layer * 0.07) % 1; q = np.repeat(np.linspace(0, 1, rows), 3)
                rc = np.array(colorsys.hsv_to_rgb(hue, 0.5, 1.0)); k = (q[:, None] * (0.85 if layer < 2 else 0.5))
                colr = np.array([1, 1, 1.0]) * (1 - k) + rc * k
                fv.append(gv); ft.append(gt + o); fu.append(U.reshape(-1, 2)); fc.append(colr); fw.append(wts(f, len(gv))); o += len(gv)
        r.add(np.concatenate(fv), np.concatenate(ft), np.concatenate(fw), np.concatenate(fc), 'wing', uv=np.concatenate(fu), occl=False)
    r.marks['seat'] = (0, 1.76, -0.2)
    return r, dict(tex=feather_tex(), aod=0.4, cam=[1, 0.5, 0.9], zoom=1.1)


ALL = dict(dog=dog, cat=cat, beast=beast, brain=brain, centaur=centaur)
if __name__ == '__main__':
    a = args(); pv = 'preview' in a
    for n in [x for x in a if x != 'preview'] or list(ALL):
        bl.reset(); r, kw = ALL[n](); r.build(preview=pv, **kw)
