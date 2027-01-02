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

KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, fur=11, marble=12, wing=13, flesh=14, chitin=15, plate=16)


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



def part(r, g, bone, col, kind='gloss', occl=True): r.add(g[0], g[1], bone, col, kind, occl=occl)


def rbox(c, h, e=0.35, nu=16, nv=10, R=None):
    v, t, uv = geo.ellipsoid((0, 0, 0), (1, 1, 1), nu, nv)
    v = np.sign(v) * np.abs(v) ** e * np.asarray(h)
    if R is not None: v = v @ R.T
    return v + np.asarray(c), t, uv


def zlathe(prof, c=(0, 0, 0), seg=20, sx=1, sy=1):
    """Lathe about the Z axis; profile (r, z)."""
    v, t, uv = geo.lathe(prof, seg)
    v = np.stack([v[:, 0] * sx, -v[:, 2] * sy, v[:, 1]], 1)
    return v + np.asarray(c), t, uv


# ------------------------------------------------------------------ scrambler
def scrambler():
    """Nine arms like spinal columns around a swollen core. Built facing +Z."""
    r = Rig('scrambler'); sc = Sculpt(); N, J, L = 9, 6, 1.05
    r.bone('core', None, (0, 0, 0)); r.marks['eye'] = (0, 0, 0.15)
    sc.ball((0, 0, 0), (0.24, 0.24, 0.17), 0.05, 'core')
    sc.ball((0, 0, 0.1), (0.13, 0.13, 0.1), 0.06, 'core'); sc.ball((0, 0, -0.1), (0.13, 0.13, 0.1), 0.06, 'core')
    dirs = [np.array([math.cos(2 * math.pi * i / N), math.sin(2 * math.pi * i / N), 0]) for i in range(N)]
    for i, d in enumerate(dirs):
        sc.limb(d * 0.15, d * 0.3, 0.075, 0.05, 0.06, 'core')
        e = np.array([math.cos(2 * math.pi * (i + .5) / N), math.sin(2 * math.pi * (i + .5) / N), 0])
        sc.ball(e * 0.2 + [0, 0, 0.07], 0.045, 0.03, 'core')
        sc.ball(e * 0.215 + [0, 0, 0.1], 0.022, 0.015, None, sub=True)
    sc.ball((0, 0, 0.2), 0.04, 0.02, None, sub=True); sc.ball((0, 0, -0.2), 0.04, 0.02, None, sub=True)
    def disp(p):
        a = np.arctan2(p[:, 1], p[:, 0]); return 0.006 * np.sin(a * 27) + 0.008 * geo.noise3(p * 14, 3)
    r.body(sc, 0.008, 3200, lambda v, n: mixc('#6e665e', '#a39a8c', np.clip(0.5 + geo.noise3(v * 9, 1), 0, 1)), 'chitin', disp=disp)
    rng = np.random.default_rng(4)
    for i, d in enumerate(dirs):
        side = np.array([-d[1], d[0], 0]); up = np.array([0, 0, 1.0])
        js = [d * (0.26 + L * (1 - (1 - k / J) ** 1.15)) for k in range(J + 1)]
        bs = [r.bone(f's{i}_{k}', 'core' if k == 0 else f's{i}_{k-1}', js[k]) for k in range(J)]
        rad = lambda f: 0.062 * (1 - f) ** 0.8 + 0.01
        # the cord inside
        tendril(r, [js[0] - d * 0.05] + js[1:], 0.03, 0.006, bs, '#3a3034', 'chitin', 6, 14)
        for k in range(J):
            a, b = js[k], js[k + 1]; seg = np.linalg.norm(b - a); nv = 3 if k < 4 else 2
            for q in range(nv):
                f = (k + (q + 0.5) / nv) / J; c = a + (b - a) * (q + 0.5) / nv; rr = rad(f); h = seg / nv * 0.42
                prof = [(rr * 0.5, -h), (rr * 1.0, -h * 0.8), (rr * 0.78, 0), (rr * 1.0, h * 0.8), (rr * 0.5, h)]
                v, t, uv = geo.lathe(prof, 8)
                M = np.stack([side, d, np.cross(side, d)], 1)
                col = hexc('#b8ad9c') * (0.8 + 0.25 * rng.random()) * (1 - 0.25 * f)
                r.add(v @ M.T + c, t, bs[k], col, 'chitin')
                for sg in (-1, 1):  # lateral spines
                    tip = c + side * sg * rr * 2.1 - d * rr * 0.9
                    part(r, geo.tube([c + side * sg * rr * 0.6, tip], [rr * 0.35, rr * 0.04], 5), bs[k], col * 0.85, 'chitin', False)
                part(r, geo.tube([c + up * rr * 0.6, c + up * rr * 1.8 - d * rr * 0.8], [rr * 0.3, rr * 0.04], 5), bs[k], col * 0.8, 'chitin', False)
        tip = js[J]
        for sg in (-1, 0, 1):
            part(r, geo.tube([tip - d * 0.02, tip + d * 0.05 + side * sg * 0.015, tip + d * 0.09 + side * sg * 0.03 - up * 0.01], [0.007, 0.005, 0.001], 5), bs[-1], '#cfc6b6', 'chitin', False)
    return r, dict(aod=0.15, cam=[0.5, 0.4, 1.2], zoom=1.5)


# ------------------------------------------------------------------ grunt
def grunt():
    """An armoured, flattened egg bristling with tools. Faces +Z."""
    r = Rig('grunt'); r.bone('hull', None, (0, 0, 0)); r.marks['eye'] = (0, 0, 0.5)
    prof = [(0, -0.62), (0.18, -0.58), (0.32, -0.42), (0.4, -0.15), (0.4, 0.1), (0.33, 0.35), (0.2, 0.5), (0, 0.55)]
    part(r, zlathe(prof, seg=28, sx=1.15, sy=0.62), 'hull', '#3b3f44', 'plate')
    for i, z in enumerate((-0.4, -0.22, -0.04, 0.14, 0.3)):  # overlapping carapace plates
        rr = np.interp(z, [p[1] for p in prof], [p[0] for p in prof])
        a = np.linspace(-1.25, 1.25, 15); zs = np.linspace(z - 0.1, z + 0.1, 4)
        A, Z = np.meshgrid(a, zs, indexing='ij'); R = np.interp(Z, [p[1] for p in prof], [p[0] for p in prof]) * (1.04 + 0.05 * (Z - z + 0.1) / 0.2)
        P = np.stack([np.sin(A) * R * 1.15, np.cos(A) * R * 0.62, Z], -1)
        v, t, uv = geo.grid(P); t = geo.outward(v, t, (0, 0, 0))
        r.add(v, t, 'hull', '#565b60' if i % 2 else '#4a4e53', 'plate'); r.add(v * [0.99, 0.97, 1], t[:, ::-1], 'hull', '#222428', 'plate')
    part(r, rbox((0, 0.25, -0.1), (0.06, 0.03, 0.3)), 'hull', '#2a2d31', 'metal')
    part(r, rbox((0, 0.282, 0.05), (0.015, 0.006, 0.12)), 'hull', '#ff7a30', 'glow')
    for sg in (-1, 1):
        part(r, zlathe([(0, -0.2), (0.08, -0.18), (0.1, 0), (0.09, 0.2), (0.05, 0.26), (0, 0.27)], (sg * 0.47, -0.02, -0.05), 14), 'hull', '#44484d', 'plate')
        part(r, geo.tube([(sg * 0.47, -0.02, 0.2), (sg * 0.47, -0.02, 0.55)], [0.03, 0.022], 10, caps=True), 'hull', '#1e2023', 'metal')
        part(r, geo.ellipsoid((sg * 0.47, -0.02, -0.26), (0.06, 0.06, 0.02), 12, 6), 'hull', '#60b0ff', 'glow')
        part(r, geo.tube([(sg * 0.2, 0.18, -0.3), (sg * 0.3, 0.4, -0.6), (sg * 0.34, 0.5, -0.85)], [0.012, 0.007, 0.003], 5), 'hull', '#222222', 'metal', False)
        # sensor eyes
        part(r, geo.ellipsoid((sg * 0.13, 0.04, 0.47), (0.06, 0.06, 0.05), 14, 8), 'hull', '#15171a', 'metal')
        part(r, geo.ellipsoid((sg * 0.135, 0.04, 0.515), (0.032, 0.032, 0.015), 12, 6), 'hull', '#ff3020', 'glow')
        part(r, geo.ellipsoid((sg * 0.25, -0.03, 0.38), (0.025, 0.025, 0.02), 8, 6), 'hull', '#ffd0a0', 'glow')
        # manipulators
        for j, z in enumerate((0.25, -0.2)):
            p0 = np.array([sg * 0.25, -0.15, z]); p1 = p0 + [sg * 0.25, -0.12, 0.12]; p2 = p1 + [sg * 0.02, -0.2, 0.25]
            b0 = r.bone(f'm{j}{"L" if sg > 0 else "R"}0', 'hull', p0); b1 = r.bone(f'm{j}{"L" if sg > 0 else "R"}1', b0, p1)
            part(r, geo.ellipsoid(p0, 0.05, 10, 6), b0, '#1e2023', 'metal'); part(r, geo.tube([p0, p1], [0.035, 0.028], 8, caps=True), b0, '#4a4e53', 'plate')
            part(r, geo.ellipsoid(p1, 0.04, 10, 6), b1, '#1e2023', 'metal'); part(r, geo.tube([p1, p2], [0.028, 0.018], 8, caps=True), b1, '#4a4e53', 'plate')
            dd = norm(p2 - p1)
            for c in (-1, 1): part(r, geo.tube([p2, p2 + dd * 0.06 + [c * 0.03, 0, 0], p2 + dd * 0.12], [0.012, 0.009, 0.002], 5), b1, '#b0b4b8', 'metal', False)
    part(r, geo.tube([(0, -0.08, 0.45), (0, -0.1, 0.75)], [0.03, 0.008], 8, caps=True), 'hull', '#8a8e92', 'metal')
    return r, dict(aod=0.2, cam=[1, 0.6, 1.1], zoom=1.6)


ALL = dict(scrambler=scrambler, grunt=grunt)
if __name__ == '__main__':
    a = args(); pv = 'preview' in a
    for n in [x for x in a if x != 'preview'] or list(ALL):
        bl.reset(); r, kw = ALL[n](); r.build(preview=pv, **kw)
