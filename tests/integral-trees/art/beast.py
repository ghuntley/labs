"""Rigging and packing for creatures sculpted from distance fields in Blender."""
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

KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, fur=11, marble=12, wing=13, flesh=14, hide=15, chitin=16, memb=17)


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



