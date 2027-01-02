"""Creatures sculpted from distance fields, finished and rigged in Blender.
blender -b --python creatures.py -- [names]"""
import os, sys, math, colorsys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy, bmesh
import numpy as np
from scipy.spatial.transform import Rotation as Rot
import geo
from geo import norm, hexc
from sdf import Sculpt
from body import adjacency, smooth
from pack import Pack, OUT, WORK, save_img, args

KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, fur=11, stone=12, wing=13, flesh=14, scale=15, hide=16, mail=17, bone=18, two=19)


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
    def __init__(s, name, rig='quad'): s.name = name; s.rig = rig; s.bones = []; s.par = []; s.J = []; s.parts = []; s.marks = {}; s.coat = None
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

    def build(s, aod=0.3):
        P = s.parts
        for p in P: p['W'] = np.pad(p['W'], ((0, 0), (0, len(s.bones) - p['W'].shape[1])))
        off = np.cumsum([0] + [len(p['v']) for p in P])
        cat = lambda k: np.concatenate([p[k] for p in P])
        V, N, UV, W, C = cat('v'), cat('n'), cat('uv'), cat('W'), cat('col')
        T = np.concatenate([p['t'] + o for p, o in zip(P, off)]); K = np.concatenate([np.full(len(p['v']), p['kind']) for p in P])
        occ = [p['t'] + o for p, o in zip(P, off) if p['occl']]; occ = np.concatenate(occ) if occ else T
        ao = 0.3 + 0.7 * bl.ao_rays(V, N, T, rays=12, dist=aod, occluders=(V, occ), bias=aod * 0.015)
        ao[K == KIND['glow']] = 1
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
        if tw.shape[1] < 4:
            pad = 4 - tw.shape[1]; top = np.pad(top, ((0, 0), (0, pad))); tw = np.pad(tw, ((0, 0), (0, pad)))
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        ext = float(np.ptp(V, 0).max())
        pk = Pack(kind='char', rig=s.rig, grain=round(float(np.clip(4.0 / ext, 0.6, 8)), 1), bones=s.bones, parents=s.par, height=float(V[:, 1].max()), eye=[float(x) for x in s.marks.get('eye', V.mean(0))],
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


A = lambda *p: np.array(p, float)
SIDES = ((1, 'L'), (-1, 'R'))


def put(r, g, bone, col, kind='gloss', occl=False): r.add(g[0], g[1], bone, col, kind, occl=occl)
def spike(r, a, b, rad, bone, col='#e0d6bc', kind='bone', bend=(0, 0, 0), seg=6):
    a, b = np.asarray(a, float), np.asarray(b, float); m = (a + b) / 2 + np.asarray(bend, float)
    put(r, geo.tube(geo.spline([a, m, b], 5), np.linspace(rad, rad * 0.05, 5), seg, caps=True), bone, col, kind)


def eye(r, p, rad, bone='head', col='#e8b020', kind='gloss', both=True):
    for sg in ((1, -1) if both else (1,)):
        c = np.array([p[0] * sg, p[1], p[2]]); put(r, geo.ellipsoid(c, rad, 10, 6), bone, col, kind)
        if kind != 'glow': put(r, geo.ellipsoid(c + norm([sg * 0.8, 0, 0.6]) * rad * 0.72, rad * 0.5, 8, 4), bone, '#0a0806', 'gloss')
    r.marks.setdefault('eye', (0, p[1], p[2]))


def hide(top, belly, mark=None, pat=None, f=3.0, k=0.25):
    """Countershaded skin with mottling and an optional pattern."""
    def col(v, n):
        nz = geo.noise3(v * f, 1); c = mixc(top, belly, sstep(0.1, -0.6, n[:, 1] + nz * 0.3))
        if mark:
            if pat == 'stripe': m = sstep(0.3, 0.7, np.sin(v[:, 2] * f * 3 + nz * 2.5)) * sstep(-0.5, 0.1, n[:, 1])
            elif pat == 'spot': m = sstep(0.25, 0.4, geo.noise3(v * f * 3, 7)) * sstep(-0.6, 0, n[:, 1])
            else: m = sstep(-0.2, 0.6, geo.noise3(v * f * 1.7, 5))
            c = c * (1 - m[:, None] * 0.8) + hexc(mark) * m[:, None] * 0.8
        return c * (1 - k / 2 + k * np.clip(geo.noise3(v * f * 4, 3) + 0.5, 0, 1))[:, None]
    return col


class Beast:
    """Parametric four- or two-legged body. spine runs from tail tip to snout as (y, z, r)."""
    def __init__(s, name, spine, hip, chest, neck, head, k=0.1, wide=1.0):
        s.r = Rig(name, 'quad'); s.sc = Sculpt(); s.k = k; s.sp = [A(0, y, z) for y, z, _ in spine]; s.rad = [q[2] for q in spine]
        s.idx = (hip, chest, neck, head); r, P = s.r, s.sp
        r.bone('hips', None, P[hip]); r.bone('chest', 'hips', P[chest]); r.bone('neck', 'chest', P[neck]); r.bone('head', 'neck', P[head])
        tails = list(range(hip - 1, 0, -1)) if hip > 1 else ([0] if hip == 1 else [])
        tails = tails[:5]; tb = {}
        prev = 'hips'
        for i, j in enumerate(tails):
            at = P[j + 1] * 0.5 + P[j] * 0.5 if i == 0 else P[j + 1]
            prev = r.bone(f'tail{i}', prev, at); tb[j] = prev
        sq = (1 / wide, 1, 1) if wide != 1 else None
        for i in range(len(P) - 1):
            if i < hip: b = tb.get(i, prev)
            elif i < chest: b = 'hips'
            elif i < neck: b = 'chest'
            elif i < head: b = 'neck'
            else: b = 'head'
            sc_k = k if b != 'head' else k * 0.5
            s.sc.limb(P[i], P[i + 1], s.rad[i], s.rad[i + 1], sc_k, b, squash=sq)
        s.H = P[head]; s.tip = P[-1]; s.hr = s.rad[head]

    def jaw(s, drop=1.0, length=0.9, thick=0.55, teeth=0):
        a = s.H + A(0, -s.hr * 0.55 * drop, s.hr * 0.2); b = a + (s.tip - s.H) * length + A(0, -s.hr * 0.1, 0)
        s.r.bone('jaw', 'head', a); s.sc.limb(a, b, s.hr * thick, max(s.rad[-1] * 0.8, s.hr * 0.2), s.k * 0.25, 'jaw', tag='jaw')
        s.sc.ball((a + b) / 2 + A(0, s.hr * thick * 0.95, (b - a)[2] * 0.12), (s.hr * 0.9, s.hr * 0.07, np.linalg.norm(b - a) * 0.5), s.k * 0.1, sub=True)
        for i in range(teeth):
            f = 0.3 + 0.65 * i / max(teeth - 1, 1); p = a + (b - a) * f; w = (s.hr * thick * (1 - f) + s.rad[-1] * f) * 0.95
            for sg in (1, -1):
                q = p + A(sg * w, s.hr * thick * 0.8, 0); spike(s.r, q + A(0, s.hr * 0.12, 0), q - A(0, s.hr * 0.12, 0), s.hr * 0.07, 'head', seg=4)
        return s

    def legs(s, which, x, pts, rad, foot=None, toes=0, claw=None):
        """pts: [(dy, dz)] offsets from the hip or chest joint for the four joints; y absolute."""
        base = s.sp[s.idx[1] if which == 'F' else s.idx[0]]; par = 'chest' if which == 'F' else 'hips'
        for sg, sd in SIDES:
            P = [A(sg * x * (p[2] if len(p) > 2 else 1), p[0], base[2] + p[1]) for p in pts]; n = which + sd
            bs = [s.r.bone(f'{n}{i}', par if i == 0 else f'{n}{i-1}', P[i]) for i in range(3)]
            s.sc.chain(P, rad, s.k * 0.8, bs)
            s.sc.limb(P[0] * [0.5, 1, 1] + A(0, rad[0] * 0.3, 0), P[0], rad[0], rad[0], s.k, par)
            fr = foot or rad[-1] * 1.3
            s.sc.ball(P[3] + A(0, -P[3][1] * 0.4, fr * 0.4), (fr, max(P[3][1], fr * 0.5), fr * 1.4), s.k * 0.4, bs[2])
            for t in range(toes):
                a = (t - (toes - 1) / 2) * 0.5; d = A(math.sin(a), 0, math.cos(a)); e = P[3] * [1, 0.5, 1] + d * fr * 2.6
                s.sc.limb(P[3], e, fr * 0.55, fr * 0.35, s.k * 0.2, bs[2])
                if claw: spike(s.r, e, e + d * fr * 0.9 - A(0, e[1] * 0.8, 0), fr * 0.35, bs[2], claw, seg=4)
        return s

    def arms(s, x, pts, rad, claw='#d8d0b8'):
        base = s.sp[s.idx[1]]
        for sg, sd in SIDES:
            P = [A(sg * x * (1 + i * 0.1), base[1] + p[0], base[2] + p[1]) for i, p in enumerate(pts)]
            b = s.r.bone('arm' + sd, 'chest', P[0]); s.sc.chain(P, rad, s.k * 0.5, b)
            for t in (-1, 1): spike(s.r, P[-1] + A(t * rad[-1] * 0.6, 0, 0), P[-1] + A(t * rad[-1], -rad[-1] * 3, rad[-1] * 2), rad[-1] * 0.5, b, claw, seg=4)
        return s

    def spines(s, n, h, col='#d8ccb0', i0=1, i1=None, kind='bone'):
        i1 = i1 or s.idx[3]; path = geo.spline(s.sp[i0:i1 + 1], n); rr = np.interp(np.linspace(i0, i1, n), range(len(s.sp)), s.rad)
        for i, (p, q) in enumerate(zip(path, rr)):
            j = i0 + (i1 - i0) * i / (n - 1); hip, chest, neck, head = s.idx
            b = 'neck' if j >= neck else 'chest' if j >= chest else 'hips' if j >= hip else f'tail{min(int(hip - j), sum(t.startswith("tail") for t in s.r.bones) - 1)}'
            if b not in s.r.bones: b = 'hips'
            L = h * (0.4 + 0.6 * q / max(s.rad)); a = p + A(0, q * 0.85, 0); spike(s.r, a, a + A(0, L, -L * 0.5), L * 0.3, b, col, kind, seg=5)
        return s

    def horns(s, off, d, rad, col='#d8ccb0', bend=(0, 0, 0)):
        for sg in (1, -1):
            m = A(sg, 1, 1); a = s.H + np.asarray(off) * m; spike(s.r, a, a + np.asarray(d) * m, rad, 'head', col, bend=np.asarray(bend) * m)
        return s

    def wings(s, span, col, bone_col, feather=False, at=(0.3, 0.3, 0)):
        c = s.sp[s.idx[1]]
        for sg, sd in SIDES: wing(s.r, 'chest', c + A(sg * at[0], at[1], at[2]), sg, sd, span, col, bone_col, feather)
        return s

    def done(s, col, kind='scale', tris=5000, eyes=None, ecol='#e8b020', ekind='gloss', bump=0.0, res=110):
        lo = np.min([o['lo'] for o in s.sc.ops], 0); hi = np.max([o['hi'] for o in s.sc.ops], 0); ext = (hi - lo).max()
        disp = (lambda p: geo.noise3(p / ext * 14, 4) * bump * ext) if bump else None
        s.r.body(s.sc, ext / res, tris, col, kind, ext * 0.025, disp)
        e = eyes if eyes is not None else (s.hr * 0.72, s.hr * 0.3, s.hr * 0.55, s.hr * 0.17)
        eye(s.r, s.H + A(*e[:3]), e[3], 'head', ecol, ekind)
        return s.r, dict(aod=ext * 0.12)


def wing(r, parent, root, sg, sd, span, col, bcol, feather=False, two=True):
    m = A(sg, 1, 1) * span; el = root + A(0.35, 0.22, 0.02) * m; wr = root + A(0.62, 0.25, 0.1) * m
    w0 = r.bone('wing0' + sd, parent, root); w1 = r.bone('wing1' + sd, w0, el) if two else w0
    def W(v):
        f = sstep(0.25, 0.45, np.abs(v[:, 0] - root[0]) / span); w = np.zeros((len(v), len(r.bones))); w[:, r.bones.index(w0)] += 1 - f; w[:, r.bones.index(w1)] += f; return w
    def add(g, c, kind): r.add(g[0], g[1], W(np.asarray(g[0])), c, kind, occl=False)
    add(geo.tube([root, el, wr], np.array([0.045, 0.035, 0.025]) * span, 6, caps=True), bcol, 'hide')
    if feather:
        arm = geo.spline([root, el, wr, wr + A(0.2, 0, -0.05) * m], 16)
        for layer, (L, dy) in enumerate(((1.0, 0), (0.55, 0.02))):
            for i in range(16):
                f = i / 15; p = arm[i] + A(0, dy * span + (i % 2) * 0.004 * span, 0); a = 0.1 + 1.2 * f ** 2
                d = norm([math.sin(a) * sg, -0.05, -math.cos(a)]); ln = span * (0.42 + 0.2 * f) * L; sd_ = norm(np.cross(d, [0, 1, 0])) * span * 0.06
                G = np.array([[p - sd_ * 0.5, p + d * ln * 0.5 - sd_, p + d * ln], [p + sd_ * 0.5, p + d * ln * 0.5 + sd_, p + d * ln + sd_ * 0.05]])
                c = (hexc(col) if isinstance(col, str) else col(f)) * (0.85 + 0.15 * (i % 2)) * (1.1 if layer else 0.95)
                add(geo.grid(G), np.clip(c, 0, 1), 'two')
        return
    tips = [wr + A(*t) * m for t in ((0.45, -0.05, -0.25), (0.3, -0.12, -0.6), (0.0, -0.15, -0.75), (-0.3, -0.2, -0.7))] + [root + A(0, -0.1, -0.55) * m]
    for t in tips[:4]: add(geo.tube([wr, (wr + t) / 2 + A(0, 0.03 * span, 0), t], np.array([0.02, 0.014, 0.004]) * span, 5), bcol, 'hide')
    G = []
    for i in range(len(tips) - 1):
        for f in (0, 0.5):
            e = tips[i] * (1 - f) + tips[i + 1] * f; o = wr if i < 3 else wr * (1 - f) + el * f
            if i == 3: o = wr * (1 - f) + (el + root) / 2 * f
            e = o + (e - o) * (0.86 if f else 1)
            G.append([o + (e - o) * q + A(0, -0.04 * span * math.sin(q * 3.14), 0) for q in (0, 0.5, 1)])
    G.append([root, (root + tips[-1]) / 2, tips[-1]])
    g = geo.grid(np.array(G)); add(g, col, 'two')


# ------------------------------------------------------------------ dinosaurs
def theropod(name, S=1.0, bulk=1.0, headk=1.0, col=None, feathers=None, arm=1.0, tris=5000, kind='scale', beak=False, neck=1.0, crest=None):
    b, h = bulk, headk
    sp = [(1.0, -2.3, 0.02), (1.05, -1.6, 0.09 * b), (1.1, -0.9, 0.18 * b), (1.12, -0.25, 0.3 * b), (1.08, 0.3, 0.32 * b), (1.15, 0.7, 0.24 * b),
          (1.15 + 0.3 * neck, 0.95, 0.16 * b), (1.2 + 0.42 * neck, 1.15, 0.19 * h), (1.17 + 0.42 * neck, 1.15 + 0.35 * h, 0.15 * h), (1.12 + 0.42 * neck, 1.15 + 0.62 * h, 0.09 * h)]
    B = Beast(name, [(y * S, z * S, r * S) for y, z, r in sp], 3, 4, 5, 7, 0.12 * S, 0.85)
    B.sc.ball(B.sp[4] + A(0, -0.08, 0.1) * S, A(0.27, 0.34, 0.45) * S * b, 0.15 * S, 'chest')
    B.sc.ball(B.sp[3] + A(0, 0.02, 0) , A(0.26, 0.3, 0.4) * S * b, 0.15 * S, 'hips')
    B.sc.ball(B.H + A(0, 0.03, 0.12 * h) * S, A(0.17, 0.17, 0.24) * S * h, 0.06 * S, 'head')
    if not beak:
        for sg in (1, -1): B.sc.ball(B.H + A(sg * 0.11, 0.13, 0.2) * S * h, A(0.06, 0.04, 0.1) * S * h, 0.04 * S, 'head')
        B.jaw(1.0, 0.92, 0.6, 7)
    else:
        put(B.r, geo.tube([B.sp[8], B.tip + A(0, -0.05, 0.1) * S, B.tip + A(0, -0.3, 0.12) * S], A(0.16, 0.1, 0.01) * S * h, 8, caps=True, flat=1.8, up=(0, 1, 0)), 'head', '#d8a040')
    L = lambda pts: [(y * S, z * S, *q) for y, z, *q in pts]
    B.legs('B', 0.26 * S * b, L([(1.08, 0.0), (0.68, 0.28), (0.3, -0.12), (0.07, 0.02)]), [q * S * b for q in (0.24, 0.14, 0.08, 0.07)], 0.08 * S * b, 3, '#2a2420')
    for sg, sd in SIDES: B.sc.ball(A(sg * 0.24 * b, 0.95, -0.15) * S, A(0.17, 0.3, 0.24) * S * b, 0.1 * S, f'B{sd}0', rot=rx(-30))
    if arm: B.arms(0.2 * S * b, [(-0.1 * S, 0.25 * S), (-0.1 * S - 0.25 * S * arm, 0.3 * S), (-0.1 * S - 0.3 * S * arm, 0.3 * S + 0.25 * S * arm)], [q * S * max(arm, 0.7) for q in (0.07, 0.05, 0.04)])
    if crest: B.horns(A(0.08, 0.15, 0.25) * S * h, A(0.04, 0.12, -0.05) * S, 0.04 * S, crest)
    if feathers:
        rng = np.random.default_rng(3); path = geo.spline(B.sp[1:8], 40); rr = np.interp(np.linspace(1, 7, 40), range(len(B.sp)), B.rad)
        hip, chest, nk, hd = B.idx
        for i in range(40):
            j = 1 + 6 * i / 39; bn = 'head' if j > 6.8 else 'neck' if j >= nk else 'chest' if j >= chest else 'hips' if j >= hip else ('tail0' if j > 2 else 'tail1')
            for q in range(3):
                a = (q - 1) * 0.9 + rng.normal(0, 0.2); o = A(math.sin(a), math.cos(a), 0); p = path[i] + o * rr[i] * 0.9
                ln = S * (0.25 + 0.25 * rng.random()) * (1.6 if j > 6.5 else 1); d = norm(o * 0.6 + A(0, 0.1, -1)); sd_ = norm(np.cross(d, o)) * ln * 0.22
                c = hexc(feathers[(i // 3 + q) % len(feathers)]) * rng.uniform(0.8, 1.1)
                put(B.r, geo.grid(np.array([[p - sd_ * .4, p + d * ln * .5 - sd_, p + d * ln], [p + sd_ * .4, p + d * ln * .5 + sd_, p + d * ln + sd_ * .05]])), bn, np.clip(c, 0, 1), 'two')
        if arm:
            for sg, sd in SIDES:
                a0 = B.r.at('arm' + sd)
                for i in range(6):
                    p = a0 + A(sg * 0.03, -0.25, 0.05 + i * 0.04) * S * [1, arm, arm]; d = norm([sg * 0.2, -0.5, -1]); ln = S * 0.4; sd_ = A(0, 0.02, 0.05) * S
                    put(B.r, geo.grid(np.array([[p - sd_ * .4, p + d * ln * .5 - sd_, p + d * ln], [p + sd_ * .4, p + d * ln * .5 + sd_, p + d * ln + sd_ * .05]])), 'arm' + sd, feathers[i % len(feathers)], 'two')
    return B.done(col, kind, tris, bump=0.004)


def raptor(): return theropod('raptor', 0.75, 0.8, 0.9, hide('#6a7a3a', '#c8b88a', '#3a3020', 'stripe', 4), feathers=['#a04a20', '#c8782a', '#5a3a20'], arm=1.3, tris=3500)
def rex(): return theropod('rex', 2.6, 1.25, 1.5, hide('#5e5a40', '#a89a78', '#3a3428', 'stripe', 1.0), arm=0.6, tris=7000, neck=0.7)
def kingfeathers(): return theropod('kingfeathers', 2.8, 1.25, 1.5, hide('#3a5a50', '#b0a080', '#20302c', 'stripe', 1.0), feathers=['#1f8a7a', '#d8a020', '#b03a20', '#2a5aa0'], arm=0.7, tris=7000, neck=0.7)
def hadro(): return theropod('hadro', 1.7, 1.3, 1.0, hide('#c8a040', '#e8dcb0', '#6a4a20', 'spot', 1.5), arm=1.6, tris=4000, neck=1.3, crest='#a04020')
def axebeak(): return theropod('axebeak', 1.0, 1.0, 0.9, hide('#7a5a6a', '#c8b0a0', '#4a3040', None, 4), feathers=['#6a4a6a', '#8a6a7a', '#c8a0a0'], arm=0, tris=3000, kind='fur', beak=True, neck=1.6)


def strider():
    S = 1.3
    sp = [(1.3, -0.7, 0.1), (1.35, -0.4, 0.28), (1.35, 0.0, 0.38), (1.4, 0.35, 0.3), (1.6, 0.55, 0.14), (2.1, 0.6, 0.1), (2.5, 0.7, 0.1), (2.65, 0.85, 0.15), (2.6, 1.2, 0.07)]
    B = Beast('strider', [(y * S, z * S, r * S) for y, z, r in sp], 2, 3, 4, 7, 0.1 * S)
    B.sc.ball(A(0, 1.35, 0) * S, A(0.4, 0.42, 0.6) * S, 0.15 * S, 'hips')
    B.legs('B', 0.25 * S, [(1.3 * S, 0), (0.85 * S, 0.3 * S), (0.4 * S, -0.15 * S), (0.07 * S, 0)], [q * S for q in (0.16, 0.09, 0.06, 0.06)], 0.07 * S, 3, '#302020')
    B.jaw(1.0, 0.9, 0.5, 0)
    for i in range(8):
        a = i * 0.8; p = A(math.cos(a) * 0.36, 1.4 + math.sin(a) * 0.3, -0.1 + (i % 3) * 0.15) * S; put(B.r, geo.ellipsoid(p, 0.07 * S, 8, 6), 'hips', '#ff7020', 'glow')
    return B.done(hide('#7a3a2a', '#c08050', '#3a1a14', 'spot', 2.5), 'hide', 3000)


def eblis():
    sp = [(1.2, -0.5, 0.05), (1.25, -0.2, 0.22), (1.3, 0.1, 0.24), (1.4, 0.3, 0.12), (1.7, 0.35, 0.06), (1.95, 0.3, 0.055), (2.1, 0.42, 0.09), (2.08, 0.55, 0.06)]
    B = Beast('eblis', sp, 1, 2, 3, 6, 0.08)
    B.sc.ball(A(0, 1.28, -0.05), A(0.24, 0.26, 0.42), 0.1, 'hips')
    B.legs('B', 0.12, [(1.2, 0), (0.85, 0.12), (0.55, -0.08), (0.04, 0.0)], [0.09, 0.04, 0.03, 0.03], 0.04, 3, '#202020')
    spike(B.r, B.tip - A(0, 0, 0.05), B.tip + A(0, -0.12, 0.5), 0.045, 'head', '#3a3028', 'gloss')
    for sg in (1, -1):
        for i in range(6):
            p = A(sg * 0.22, 1.35 - i * 0.02, 0.15 - i * 0.08); d = norm([sg * 0.1, -0.3, -1]); w = A(0, 0.07, 0)
            put(B.r, geo.grid(np.array([[p - w * .5, p + d * .3 - w, p + d * .6], [p + w * .5, p + d * .3 + w, p + d * .6 + w * .05]])), 'hips', '#2a2a30' if i % 2 else '#4a4048', 'two')
    return B.done(hide('#8a8478', '#c8c0b0', '#5a5048', None, 5), 'fur', 2500)


def quadbody(name, S, L, H, R, neck, head, leg, col, kind='hide', tail=(1.0, 0.3, 0.1), sprawl=0.0, wide=1.0, extra=None, tris=4000, teeth=0, toes=0, ecol='#e8b020', ekind='gloss', bump=0.003, eyes=None, coatk=None, belly=1.0):
    """neck: [(dy, dz, r)], head: [(dy, dz, r)] relative to the shoulders."""
    tl, tr, tdrop = tail
    sp = [((H - tdrop * (1 - i / 3) ** 1.2) * S, (-L / 2 - tl * (1 - i / 3)) * S, max(tr * (i / 3) ** 0.8, 0.02) * S) for i in range(3)]
    sp += [(H * S, -L / 2 * S, R * 0.9 * S), ((H - 0.03 * R) * S, 0, R * S), (H * S, L / 2 * S, R * S)]
    sp += [((H + dy) * S, (L / 2 + dz) * S, r * S) for dy, dz, r in neck]; hi = len(sp)
    sp += [((H + dy) * S, (L / 2 + dz) * S, r * S) for dy, dz, r in head]
    B = Beast(name, sp, 3, 5, 6, hi, R * 0.4 * S, wide)
    B.sc.ball(A(0, H - R * 0.15 * belly, 0) * S, A(R * wide * 0.95, R * belly, L * 0.62) * S, R * 0.4 * S, 'hips')
    B.sc.ball(A(0, H - R * 0.1, L * 0.35) * S, A(R * wide, R * 1.08, L * 0.35) * S, R * 0.4 * S, 'chest')
    x = R * wide * 0.7 * S; o = 1 + sprawl
    B.legs('F', x, [(H * 0.9 * S, 0), (H * (0.55 + sprawl * 0.3) * S, -0.05 * H * S, o), (H * 0.2 * S, 0.02 * H * S, o * 1.05), (leg * 0.6 * S, 0.06 * H * S, o * 1.05)], [leg * q * S for q in (1.5, 1.05, 0.8, 0.8)], leg * 1.1 * S, toes, '#2a2420' if toes else None)
    B.legs('B', x, [(H * 0.95 * S, 0), (H * (0.6 + sprawl * 0.3) * S, 0.22 * H * S, o), (H * 0.28 * S, -0.15 * H * S, o * 1.05), (leg * 0.6 * S, -0.08 * H * S, o * 1.05)], [leg * q * S for q in (1.8, 1.15, 0.8, 0.8)], leg * 1.1 * S, toes, '#2a2420' if toes else None)
    if teeth >= 0: B.jaw(1.0, 0.9, 0.55, teeth)
    if extra: extra(B, S)
    r, kw = B.done(col, kind, tris, eyes=None if eyes is None else tuple(e * S for e in eyes), ecol=ecol, ekind=ekind, bump=bump)
    if coatk: coat(r, coatk * S, 300 / S, 0.5, lambda P, N: sstep(0.05 * S, 0.3 * S, P[:, 1]))
    return r, kw


def ears(B, S, h=0.12, w=0.05):
    for sg in (1, -1): B.sc.limb(B.H + A(sg * B.hr * 0.6, B.hr * 0.6, 0), B.H + A(sg * B.hr * 0.9, B.hr * 0.6 + h * S, -0.03 * S), w * S, 0.01 * S, 0.02 * S, 'head')


def wolf():
    def ex(B, S): ears(B, S, 0.14); B.sc.ball(B.sp[6] + A(0, 0.05, 0.05), A(0.2, 0.22, 0.2), 0.08, 'neck')
    return quadbody('wolf', 1.3, 0.8, 0.72, 0.2, [(0.08, 0.15, 0.16)], [(0.22, 0.32, 0.13), (0.18, 0.48, 0.08), (0.16, 0.62, 0.05)], 0.06, hide('#c8d0d8', '#eef0f2', '#8a98a8', None, 4), 'fur', (0.6, 0.09, 0.4), extra=ex, teeth=3, ecol='#60c0ff', ekind='glow', coatk=0.04)


def boar():
    def ex(B, S): ears(B, S, 0.1); B.horns(A(0.07, -0.12, 0.3) * S, A(0.06, 0.14, 0.08) * S, 0.025 * S, bend=(0.02 * S, -0.03 * S, 0.05 * S)); B.sc.ball(B.sp[5] + A(0, 0.12, 0) * S, A(0.22, 0.25, 0.3) * S, 0.1, 'chest')
    return quadbody('boar', 1.4, 0.8, 0.55, 0.3, [(0.0, 0.2, 0.26)], [(-0.02, 0.35, 0.2), (-0.1, 0.55, 0.13), (-0.14, 0.72, 0.08)], 0.07, hide('#4a3a30', '#6a5a4a', '#2a201a', None, 4), 'fur', (0.3, 0.03, 0.2), extra=ex, belly=1.0)


def kamadan():
    def ex(B, S):
        ears(B, S, 0.07, 0.04)
        for i in range(6):
            sg = 1 if i % 2 else -1; a = B.sp[5] + A(sg * 0.12, 0.15, -0.1 + (i // 2) * 0.12) * S
            pts = [a, a + A(sg * 0.2, 0.25, 0) * S, a + A(sg * (0.3 + 0.05 * i), 0.45 - 0.05 * i, 0.2) * S, a + A(sg * (0.3 + 0.05 * i), 0.5 - 0.06 * i, 0.42) * S]
            prev = 'chest'
            for j in range(3): prev = B.r.bone(f'n{i}_{j}', prev, pts[j])
            tendril(B.r, pts, 0.04 * S, 0.025 * S, [f'n{i}_{j}' for j in range(3)], '#5a7a3a', 'scale', 6, 10)
            put(B.r, geo.ellipsoid(pts[-1], A(0.04, 0.03, 0.07) * S, 8, 6), f'n{i}_2', '#6a8a40', 'scale')
    return quadbody('kamadan', 1.5, 0.9, 0.62, 0.22, [(0.05, 0.15, 0.17)], [(0.12, 0.3, 0.16), (0.08, 0.45, 0.11), (0.05, 0.55, 0.08)], 0.075, hide('#c89a50', '#e8dcc0', '#3a2a18', 'spot', 3), 'fur', (0.9, 0.06, 0.3), extra=ex, teeth=3)


def zorbo():
    def ex(B, S):
        for sg in (1, -1): B.sc.ball(B.H + A(sg * 0.13, 0.12, 0) * S, A(0.07, 0.07, 0.03) * S, 0.02, 'head')
        B.sc.ball(B.tip, 0.04 * S, 0.01, 'head')
    return quadbody('zorbo', 1.6, 0.3, 0.25, 0.17, [(0.05, 0.08, 0.14)], [(0.1, 0.16, 0.15), (0.07, 0.3, 0.07)], 0.05, hide('#7a6a60', '#b0a090', '#5a4a40', None, 6), 'fur', (0.05, 0.05, 0), extra=ex, teeth=2, toes=3, tris=2500, ecol='#ff4020', ekind='glow')


def croc():
    def ex(B, S):
        B.spines(14, 0.08 * S, '#4a4a30', 1, 7, 'hide')
        for sg in (1, -1): B.sc.ball(B.H + A(sg * 0.1, 0.14, 0.05) * S, 0.06 * S, 0.03, 'head')
    return quadbody('croc', 1.6, 1.1, 0.32, 0.26, [(0, 0.25, 0.22)], [(0.02, 0.45, 0.19), (0, 0.8, 0.12), (-0.02, 1.3, 0.07)], 0.08, hide('#4a5230', '#b0a880', '#2a2e1c', 'stripe', 3), 'scale', (1.6, 0.22, 0.2), sprawl=0.9, wide=1.3, extra=ex, teeth=8, toes=3, belly=0.8, eyes=(0.12, 0.17, 0.08, 0.035))


def ankylo():
    def ex(B, S):
        B.sc.ball(A(0, 1.15, 0) * S, A(0.95, 0.6, 1.5) * S, 0.3 * S, 'hips', tag='shell')
        B.sc.ball(B.sp[0], A(0.35, 0.2, 0.3) * S, 0.1 * S, 'tail1', tag='shell')
        for i in range(7):
            z = (-1.2 + i * 0.4) * S; w = 0.95 * math.sqrt(max(0.1, 1 - ((-1.2 + i * 0.4) / 1.6) ** 2)) * S
            for sg in (1, -1): spike(B.r, A(sg * w * 0.9, 1.1 * S, z), A(sg * (w + 0.4 * S), 1.15 * S, z - 0.1 * S), 0.12 * S, 'hips' if z < 0.3 else 'chest', '#c8b890')
            for q in (-0.5, 0, 0.5): put(B.r, geo.ellipsoid(A(q * w, (1.15 + 0.58 * math.sqrt(1 - q * q) * math.sqrt(max(0.2, 1 - (z / S / 1.6) ** 2))) * S, z), A(0.13, 0.08, 0.13) * S, 8, 4), 'hips' if z < 0.3 else 'chest', '#8a7050', 'bone')
        B.horns(A(0.2, 0.1, -0.05) * S, A(0.2, 0.1, -0.2) * S, 0.08 * S)
    base = hide('#7a6448', '#b0a080', '#4a3a28', 'spot', 1.5)
    return quadbody('ankylo', 1.2, 2.0, 1.0, 0.6, [(-0.05, 0.5, 0.4)], [(-0.1, 0.9, 0.32), (-0.2, 1.3, 0.22)], 0.22, base, 'scale', (2.0, 0.4, 0.3), wide=1.3, extra=ex, tris=5000)


def turtle():
    def ex(B, S):
        B.sc.ball(A(0, 1.0, 0) * S, A(1.3, 0.85, 1.6) * S, 0.15 * S, 'hips', tag='shell'); B.sc.ball(A(0, 0.75, 0) * S, A(1.45, 0.2, 1.75) * S, 0.1 * S, 'hips', tag='shell')
        rng = np.random.default_rng(2)
        for i in range(16):
            a = rng.uniform(0, 6.28); e = rng.uniform(0.3, 1.4); d = A(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); p = (A(0, 1.0, 0) + d * A(1.25, 0.82, 1.55)) * S
            spike(B.r, p, p + d * rng.uniform(0.3, 0.7) * S, 0.13 * S, 'hips', ['#60d0e0', '#a080ff', '#80e0a0'][i % 3], 'glow' if i % 3 == 0 else 'gloss', seg=5)
    base = hide('#5a6a58', '#a0a080', '#3a4030', None, 1.5)
    col = lambda v, n: np.where(((np.linalg.norm((v / (2.0 * A(1.3, 0.85, 1.6)) - A(0, 1 / 0.85, 0)), axis=1) < 1.12) & (v[:, 1] > 1.3))[:, None], hide('#5a4a38', '#7a6a50', '#3a3024', 'spot', 1.2)(v, n), base(v, n))
    return quadbody('turtle', 2.0, 1.8, 0.8, 0.6, [(0.1, 0.9, 0.35)], [(0.3, 1.4, 0.4), (0.25, 1.8, 0.3), (0.15, 2.05, 0.15)], 0.3, col, 'scale', (1.2, 0.3, 0.4), sprawl=0.6, wide=1.3, extra=ex, tris=5000, teeth=4)


def dragonturtle():
    """Aremag: a craggy shell missing one plate, a horned head held high and one milky eye."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(11)
    C0, RAD = A(0, 1.0, 0), A(2.1, 1.6, 2.5); WD = A(1.45, 1.95, -0.6)
    seeds = norm(rng.normal(size=(400, 3))); seeds = seeds[seeds[:, 1] > -0.1][:70]; tree = cKDTree(seeds * RAD)
    def plates(p, S):
        q = (p / S - C0); d, i = tree.query(norm(q / RAD) * RAD, 2); return d[:, 1] - d[:, 0], i
    def ex(B, S):
        sc = B.sc
        sc.ball(C0 * S, RAD * S, 0.12 * S, 'hips', tag='shell'); sc.ball(A(0, 0.8, 0) * S, A(2.3, 0.24, 2.7) * S, 0.1 * S, 'hips', tag='shell')
        sc.ball(WD * S, A(0.4, 0.3, 0.5) * S, 0.06 * S, sub=True)  # the missing piece
        for i in range(9):  # keeled ridge
            z = -2.1 + i * 0.52; y = 1.0 + RAD[1] * math.sqrt(max(0.05, 1 - (z / RAD[2]) ** 2)); h = 0.3 + 0.4 * math.sin((i + 0.5) / 9 * math.pi)
            spike(B.r, A(0, y - 0.1, z) * S, A(0, y + h, z - h * 0.6) * S, 0.17 * S, 'hips', '#6a6450', 'bone', (0, 0.1 * S, 0))
            for sg in (1, -1):
                if 1 <= i <= 7 and not (sg > 0 and 2 <= i <= 3):
                    x = sg * 1.15; yy = 1.0 + RAD[1] * math.sqrt(max(0.05, 1 - (z / RAD[2]) ** 2 - (x / RAD[0]) ** 2))
                    spike(B.r, A(x, yy - 0.1, z) * S, A(x * 1.25, yy + h * 0.6, z - h * 0.4) * S, 0.12 * S, 'hips', '#5e5a48', 'bone')
        for i in range(22):
            a = i / 22 * 6.283
            if abs(math.cos(a)) > 0.93: continue
            d = A(math.sin(a), 0, math.cos(a)); p = A(0, 0.82, 0) + d * A(2.2, 0, 2.6)
            spike(B.r, p * S, (p + d * 0.4 + A(0, 0.08, -0.15)) * S, 0.13 * S, 'hips', '#6a6450', 'bone')
        for i in range(26):  # barnacles
            d = norm(rng.normal(size=3)); d[1] = abs(d[1]) * 0.6 + 0.05; d = norm(d); p = C0 + d * RAD
            if np.linalg.norm(p - WD) < 0.7: continue
            k = rng.uniform(0.04, 0.1); put(B.r, geo.tube([p * S, (p + d * k * 1.4) * S], [k * S, k * 0.5 * S], 6, caps=True), 'hips', '#8a8674', 'stone')
        B.horns(A(0.28, 0.3, -0.05) * S, A(0.45, 0.5, -0.9) * S, 0.14 * S, '#8a8068', bend=(0.1 * S, 0.15 * S, 0))
        B.horns(A(0.42, -0.05, 0.0) * S, A(0.45, -0.1, -0.6) * S, 0.09 * S, '#8a8068')
        B.horns(A(0.32, -0.3, 0.1) * S, A(0.3, -0.35, -0.4) * S, 0.07 * S, '#8a8068')
        spike(B.r, B.sp[-1] + A(0, 0.16, -0.15) * S, B.sp[-1] + A(0, 0.5, -0.3) * S, 0.09 * S, 'head', '#8a8068')
        B.spines(4, 0.3 * S, '#6a6450', 6, 8); B.spines(6, 0.4 * S, '#6a6450', 1, 3)
        for sg in (1, -1):
            sc.ball(B.H + A(sg * 0.3, 0.27, 0.32) * S, A(0.14, 0.1, 0.28) * S, 0.06 * S, 'head'); sc.ball(B.H + A(sg * 0.32, -0.1, 0.05) * S, A(0.18, 0.26, 0.32) * S, 0.08 * S, 'head')
    S = 2.0
    base = hide('#3a5448', '#9a9070', '#263a34', None, 1.2); shell = hide('#4e4a38', '#6a6450', '#3a4a2a', None, 0.9, 0.4)
    def col(v, n):
        q = (v / S - C0) / RAD; on = (np.linalg.norm(q * [1, 0.9, 1], axis=1) < 1.2) & (v[:, 1] > 0.62 * S) & (np.abs(v[:, 2]) < 2.75 * S)
        g, i = plates(v, S); tone = (np.sin(i[:, 0] * 12.9) * 0.5 + 0.5)[:, None]
        sh = shell(v, n) * (0.8 + 0.4 * tone) * (0.45 + 0.55 * sstep(0.02, 0.2, g))[:, None]
        wound = sstep(0.6, 0.4, np.linalg.norm(v / S - WD, axis=1))[:, None]; sh = sh * (1 - wound) + hexc('#7a6a58') * wound
        return np.where(on[:, None], sh, base(v, n))
    r, kw = quadbody('dragonturtle', S, 2.2, 0.9, 0.75, [(0.1, 1.4, 0.6), (0.55, 2.1, 0.5), (1.05, 2.45, 0.45)], [(1.45, 2.85, 0.5), (1.36, 3.6, 0.37), (1.2, 4.25, 0.23)], 0.36, col, 'scale', (3.0, 0.5, 0.5), sprawl=0.7, wide=1.4, extra=ex, tris=9000, teeth=8, toes=3, ecol='#f0b020', eyes=(0.4, 0.13, 0.38, 0.1))
    # the left eye is blind and clouded
    r.parts[-4]['col'][:] = hexc('#d8dcd8'); r.parts[-3]['col'][:] = hexc('#b8c0c4')
    return r, kw


def dragon():
    def ex(B, S):
        B.wings(3.6 * S, '#8a2a1a', '#6a1a12', at=(0.35 * S, 0.4 * S, 0.1 * S))
        B.horns(A(0.15, 0.15, 0) * S, A(0.25, 0.3, -0.7) * S, 0.08 * S, '#3a3028', bend=(0.05 * S, 0.1 * S, 0))
        B.horns(A(0.2, -0.05, 0) * S, A(0.3, -0.05, -0.4) * S, 0.05 * S, '#3a3028')
        B.spines(18, 0.25 * S, '#3a3028', 1, 8)
        for sg in (1, -1): B.sc.ball(B.H + A(sg * 0.16, 0.16, 0.2) * S, A(0.08, 0.06, 0.16) * S, 0.05, 'head')
    return quadbody('dragon', 1.6, 1.8, 1.3, 0.55, [(0.25, 0.5, 0.36), (0.7, 0.95, 0.27), (1.15, 1.2, 0.22)], [(1.4, 1.45, 0.27), (1.35, 1.9, 0.2), (1.28, 2.35, 0.13)], 0.2, hide('#8a2418', '#d8a050', '#4a100c', None, 1.5), 'scale', (3.2, 0.42, 1.1), extra=ex, tris=7000, teeth=7, toes=3, ecol='#ffb020', ekind='glow')


def hydra():
    def ex(B, S):
        for i in range(5):
            a = (i - 2) * 0.45; base = B.sp[5] + A(math.sin(a) * 0.4, 0.2, 0.3) * S; d = A(math.sin(a), 0, math.cos(a))
            pts = [base, base + (d * 0.6 + A(0, 0.6, 0)) * S, base + (d * 0.9 + A(0, 1.5 - abs(i - 2) * 0.15, 0)) * S, base + (d * 1.4 + A(0, 1.9 - abs(i - 2) * 0.2, 0)) * S]
            prev = 'chest'; bs = []
            for j in range(3): prev = B.r.bone(f'n{i}_{j}', prev, pts[j]); bs.append(prev)
            B.sc.chain(pts, [q * S for q in (0.28, 0.2, 0.16, 0.15)], 0.1 * S, bs)
            tip = pts[3] + (d * 0.6 - A(0, 0.15, 0)) * S
            B.sc.ball(pts[3] + d * 0.1 * S, A(0.2, 0.17, 0.25) * S, 0.06 * S, bs[2]); B.sc.limb(pts[3], tip, 0.16 * S, 0.08 * S, 0.05 * S, bs[2])
            B.sc.limb(pts[3] - A(0, 0.12, 0) * S, tip - A(0, 0.2, 0) * S, 0.1 * S, 0.05 * S, 0.03 * S, bs[2])
            side = A(d[2], 0, -d[0])
            for sg in (1, -1): put(B.r, geo.ellipsoid(pts[3] + (d * 0.25 + side * sg * 0.15 + A(0, 0.07, 0)) * S, 0.04 * S, 8, 4), bs[2], '#f0d020', 'glow')
            spike(B.r, pts[3] + A(0, 0.12, 0) * S, pts[3] + (A(0, 0.35, 0) - d * 0.3) * S, 0.06 * S, bs[2], '#c8c0a0')
    return quadbody('hydra', 1.5, 1.8, 1.1, 0.7, [(0.1, 0.4, 0.5)], [(0.1, 0.6, 0.3), (0.1, 0.7, 0.2)], 0.25, hide('#3a5a50', '#a0a888', '#20302c', 'spot', 1.5), 'scale', (2.6, 0.5, 0.8), extra=ex, tris=7000, teeth=-1, toes=3, eyes=(0, 0, 0, 0.01))


def froghemoth():
    def ex(B, S):
        B.sc.ball(A(0, 1.5, 0.3) * S, A(1.3, 1.1, 1.5) * S, 0.3 * S, 'chest')
        B.sc.ball(A(0, 1.25, 1.75) * S, A(1.0, 0.12, 0.6) * S, 0.05, sub=True)
        for i in range(3):
            a = A((i - 1) * 0.4, 2.4, 0.9) * S; b = a + A((i - 1) * 0.3, 0.8, 0.2) * S
            bn = B.r.bone(f'n{i}_0', 'chest', a); tendril(B.r, [a, (a + b) / 2, b], 0.1 * S, 0.07 * S, [bn], '#5a6a30', 'hide'); put(B.r, geo.ellipsoid(b, 0.16 * S, 10, 6), bn, '#f0c020', 'glow')
        for i, sg in enumerate((1, -1, 1, -1)):
            a = A(sg * 1.0, 1.6 - (i // 2) * 0.6, 0.8) * S; pts = [a, a + A(sg * 0.9, 0.5, 0.6) * S, a + A(sg * 1.2, 0.6 - i * 0.2, 1.6) * S, a + A(sg * 0.8, 0.2, 2.4) * S]
            prev = 'chest'; bs = []
            for j in range(3): prev = B.r.bone(f'n{i+3}_{j}', prev, pts[j]); bs.append(prev)
            tendril(B.r, pts, 0.22 * S, 0.04 * S, bs, '#6a7a38', 'hide', 8, 14)
        for i in range(12):
            a = (i / 11 - 0.5) * 2.2; p = A(math.sin(a) * 1.0, 1.38, 1.2 + math.cos(a) * 0.75) * S; spike(B.r, p, p - A(0, 0.25, 0) * S, 0.06 * S, 'chest', seg=4)
    return quadbody('froghemoth', 1.4, 1.6, 1.2, 0.9, [(0.2, 0.5, 0.8)], [(0.2, 0.8, 0.7), (0.1, 1.0, 0.5)], 0.3, hide('#5a6a30', '#c0b070', '#3a4020', 'spot', 1.2), 'hide', (0.3, 0.4, 0.2), sprawl=0.5, wide=1.2, extra=ex, tris=5000, teeth=-1, toes=3, eyes=(0, 0, 0, 0.01), bump=0.01)


# ------------------------------------------------------------------ serpents and swimmers
def serpent(name, S=1.0, R=0.12, L=3.0, rise=0.9, col=None, kind='scale', head='snake', extra=None, tris=3000, ecol='#e8d020', ekind='gloss', coil=1.0):
    r = Rig(name, 'serpent'); sc = Sculpt()
    base = A(0, R, 0) * S; r.bone('root', None, base)
    # body trails behind in an S
    n = 7; pts = [base + A(math.sin(i * 1.1) * 0.35 * coil * min(1, i / 2), -R * 0.5 * i / n, -L * i / n) * S for i in range(n + 1)]
    rad = [R * S * (1 - 0.9 * (i / n) ** 1.5) for i in range(n + 1)]
    prev = 'root'; bs = []
    for i in range(n): prev = r.bone(f's{i}', prev, pts[i]); bs.append(prev)
    sc.chain(pts, rad, R * 0.5 * S, bs)
    nk = [base, base + A(0, rise * 0.35, 0.25) * S, base + A(0, rise * 0.75, 0.15) * S, base + A(0, rise, 0.3) * S]
    r.bone('neck', 'root', base); H = nk[-1]; r.bone('head', 'neck', H)
    sc.chain(nk, [R * S, R * S, R * 0.9 * S, R * 0.8 * S], R * 0.5 * S, ['neck', 'neck', 'neck'])
    h = R * 1.25 * S
    if head == 'snake':
        sc.ball(H + A(0, 0.1, 0.6) * h, A(1.1, 0.75, 1.5) * h, h * 0.4, 'head'); sc.limb(H + A(0, 0, 1) * h, H + A(0, -0.1, 2.6) * h, h * 0.8, h * 0.45, h * 0.4, 'head')
        r.bone('jaw', 'head', H + A(0, -0.4, 0.5) * h); sc.limb(H + A(0, -0.5, 0.6) * h, H + A(0, -0.6, 2.3) * h, h * 0.6, h * 0.35, h * 0.15, 'jaw')
        for sg in (1, -1): spike(r, H + A(sg * 0.35, -0.3, 2.1) * h, H + A(sg * 0.35, -1.1, 2.1) * h, h * 0.1, 'head', seg=4)
        eye(r, H + A(0.85, 0.35, 1.2) * h, h * 0.25, 'head', ecol, ekind)
    if extra: extra(r, sc, H, h, pts, S)
    ext = L * S
    r.body(sc, ext / 160, tris, col, kind, ext * 0.02)
    return r, dict(aod=ext * 0.1)


def snake(): return serpent('snake', 1.0, 0.11, 3.2, 0.8, hide('#4a6a2a', '#c8c090', '#2a3018', 'spot', 4))
def jaculi(): return serpent('jaculi', 0.8, 0.08, 2.6, 0.9, hide('#6a8a3a', '#d0d0a0', '#a04a20', 'stripe', 5), tris=2000)


def bonenaga():
    def ex(r, sc, H, h, pts, S):
        for i in range(len(pts) - 1):
            for f in (0.25, 0.75):
                p = pts[i] * (1 - f) + pts[i + 1] * f; w = 0.2 * S * (1 - i / 8)
                for sg in (1, -1): put(r, geo.tube([p + A(0, w * 0.4, 0), p + A(sg * w, w * 0.2, 0), p + A(sg * w * 1.1, -w * 0.4, -0.03)], w * 0.12, 5), f's{i}', '#d8ccb0', 'bone')
    return serpent('bonenaga', 1.3, 0.08, 3.0, 1.1, hide('#d8ccb0', '#b8ac90', '#8a8068', None, 5), 'bone', extra=ex, ecol='#60ff80', ekind='glow')


def naga():
    """Saja N'baza: a guardian serpent with a serene, humanlike face."""
    def ex(r, sc, H, h, pts, S):
        c = H + A(0, 0.6, 0.5) * h
        sc.ball(c, A(1.0, 1.25, 1.1) * h, h * 0.5, 'head', tag='face'); sc.ball(c + A(0, -0.7, 0.35) * h, A(0.65, 0.6, 0.7) * h, h * 0.4, 'head', tag='face')
        sc.limb(c + A(0, 0.1, 1.0) * h, c + A(0, -0.3, 1.25) * h, h * 0.12, h * 0.16, h * 0.15, 'head', tag='face')
        for sg in (1, -1): sc.ball(c + A(sg * 0.4, 0.1, 1.05) * h, A(0.22, 0.12, 0.15) * h, h * 0.1, sub=True)
        eye(r, c + A(0.4, 0.1, 0.95) * h, h * 0.13, 'head', '#80e0ff', 'glow')
        for i in range(9):  # a mane of golden fronds
            a = (i / 8 - 0.5) * 3.4; d = norm([math.sin(a), math.cos(a) * 0.8 + 0.2, -0.8]); p = c + d * h * 0.8; w = norm(np.cross(d, [0, 0, 1])) * h * 0.35
            put(r, geo.grid(np.array([[p - w * .5, p + d * h * 1.2 - w, p + d * h * 2.4 - A(0, h, 0)], [p + w * .5, p + d * h * 1.2 + w, p + d * h * 2.4 - A(0, h, 0) + w * .05]])), 'head', '#d8b050' if i % 2 else '#e8d080', 'two')
        ex.sc = sc
    base = hide('#2a7a8a', '#d8c890', '#3a4aa0', 'spot', 2.5)
    return serpent('naga', 1.8, 0.16, 3.2, 0.9, lambda v, n: base(v, n) * (1 - ex.sc.tagw(v, 'face', 0.03)[:, None]) + hexc('#c8a878') * ex.sc.tagw(v, 'face', 0.03)[:, None], 'scale', None, ex, 4500)


def couatl():
    def ex(r, sc, H, h, pts, S):
        for sg, sd in SIDES: wing(r, 'neck', A(sg * 0.1, 0.6, 0.15) * S, sg, sd, 1.6 * S, lambda f: np.array(colorsys.hsv_to_rgb(f * 0.8, 0.7, 0.95)), '#2a8a6a', True, False)
    return serpent('couatl', 1.2, 0.13, 3.0, 1.0, hide('#2a8a6a', '#e8d070', '#2a5aa0', 'stripe', 3), 'scale', extra=ex)


def fish(name, S, col, kind='hide', fat=1.0, extra=None, tris=2500, y=1.0):
    r = Rig(name, 'serpent'); sc = Sculpt(); c = A(0, y, 0)
    r.bone('root', None, c); r.bone('neck', 'root', c + A(0, 0, 0.2) * S); r.bone('head', 'neck', c + A(0, 0, 0.5) * S)
    zs = [0.9, 0.5, 0.0, -0.5, -0.9, -1.3]; rs = [0.12, 0.3, 0.34, 0.24, 0.12, 0.05]; P = [c + A(0, 0, z) * S for z in zs]
    r.bone('s0', 'root', P[2]); r.bone('s1', 's0', P[3]); r.bone('s2', 's1', P[4])
    sc.chain(P, [q * S * fat for q in rs], 0.15 * S, ['head', 'neck', 's0', 's1', 's2'])
    r.bone('jaw', 'head', P[1] - A(0, 0.15, 0) * S); sc.limb(P[1] - A(0, 0.2, 0) * S * fat, P[0] + A(0, -0.15, -0.1) * S, 0.14 * S * fat, 0.06 * S, 0.04 * S, 'jaw')
    def fin(a, b, d, bn):
        g = geo.grid(np.array([[a, d], [b, d + (b - a) * 0.1]])); put(r, g, bn, '#707880', 'two')
    fin(P[2] + A(0, 0.28, 0.2) * S * [1, fat, 1], P[3] + A(0, 0.2, 0.1) * S, P[3] + A(0, 0.75, -0.1) * S, 's0')
    fin(P[4], P[5], P[5] + A(0, 0.6, -0.4) * S, 's2'); fin(P[4], P[5], P[5] + A(0, -0.35, -0.3) * S, 's2')
    for sg in (1, -1): fin(P[2] + A(sg * 0.25, -0.15, 0.2) * S, P[2] + A(sg * 0.25, -0.15, -0.15) * S, P[2] + A(sg * 0.8, -0.4, -0.4) * S, 'root')
    eye(r, P[1] + A(0.24 * fat, 0.08, 0.15) * S, 0.04 * S, 'head', '#101010')
    if extra: extra(r, sc, P, S)
    r.body(sc, 2.4 * S / 110, tris, col, kind, 0.1 * S)
    return r, dict(aod=0.3 * S)


def shark(): return fish('shark', 1.4, hide('#5a6670', '#d8d8d0', None, None, 2))


def aboleth():
    def ex(r, sc, P, S):
        for i in range(3): put(r, geo.ellipsoid(P[1] + A(0, 0.36 - i * 0.02, 0.05 + i * 0.14) * S + A(0, -i * 0.07, 0) * S, 0.06 * S, 8, 6), 'head', '#ff3040', 'glow')
        for i, (x, y) in enumerate(((1, 0.1), (-1, 0.1), (1, -0.2), (-1, -0.2))):
            a = P[2] + A(x * 0.3, y, 0.2) * S; pts = [a, a + A(x * 0.6, 0.1, 0.3) * S, a + A(x * 0.9, -0.1 * i, 0.9) * S, a + A(x * 0.7, -0.3, 1.5) * S]
            b0 = r.bone(f's{10+i}', 'root', a); b1 = r.bone(f's{20+i}', b0, pts[2]); tendril(r, pts, 0.09 * S, 0.02 * S, [b0, b1], '#4a6a6a', 'flesh', 6, 12)
    return fish('aboleth', 2.6, hide('#3a5a5a', '#8a8a90', '#5a3a6a', 'spot', 1.2), 'flesh', 1.2, ex, 4000, 1.6)


# ------------------------------------------------------------------ crawlers
def crawler(name, S, col, kind='gloss', n=4, crab=False, tris=3000):
    r = Rig(name, 'crawler'); sc = Sculpt(); c = A(0, 0.45, 0) * S; r.bone('hips', None, c); r.bone('body', 'hips', c - A(0, 0, 0.2) * S)
    if crab:
        sc.ball(c, A(0.55, 0.25, 0.45) * S, 0.1 * S, 'hips'); sc.ball(c - A(0, -0.05, 0.4) * S, A(0.3, 0.2, 0.4) * S, 0.1 * S, 'body')
        for sg, sd in SIDES:
            a = c + A(sg * 0.4, 0, 0.3) * S; b = a + A(sg * 0.3, 0.1, 0.4) * S; e = b + A(-sg * 0.1, 0.05, 0.35) * S
            bn = r.bone('claw' + sd, 'hips', a); sc.chain([a, b, e], [q * S for q in (0.1, 0.12, 0.16)], 0.05 * S, bn)
            sc.ball(e, A(0.18, 0.14, 0.28) * S, 0.05 * S, bn); sc.limb(e + A(sg * 0.08, 0, 0.2) * S, e + A(0, 0, 0.6) * S, 0.09 * S, 0.02 * S, 0.03, bn); sc.limb(e + A(-sg * 0.1, 0, 0.15) * S, e + A(-sg * 0.12, 0, 0.5) * S, 0.07 * S, 0.02 * S, 0.03, bn)
            put(r, geo.ellipsoid(c + A(sg * 0.15, 0.25, 0.4) * S, 0.05 * S, 8, 6), 'hips', '#101010')
            spike(r, c + A(sg * 0.1, 0.1, 0.4) * S, c + A(sg * 0.6, 0.6, 1.4) * S, 0.02 * S, 'hips', '#a03a20', 'gloss', bend=(0, 0.2 * S, 0))
    else:
        sc.ball(c + A(0, 0, 0.1) * S, A(0.25, 0.18, 0.3) * S, 0.08 * S, 'hips'); sc.ball(c + A(0, 0.15, -0.55) * S, A(0.42, 0.38, 0.52) * S, 0.08 * S, 'body', tag='ab')
        for i in range(6):
            sg = 1 if i % 2 else -1; put(r, geo.ellipsoid(c + A(sg * (0.06 + 0.05 * (i // 2)), 0.08 + 0.03 * (i // 2 % 2), 0.38 - 0.03 * (i // 2)) * S, (0.04 - 0.008 * (i // 2)) * S, 8, 4), 'hips', '#ff3020', 'glow')
        for sg in (1, -1): spike(r, c + A(sg * 0.08, -0.05, 0.35) * S, c + A(sg * 0.05, -0.3, 0.42) * S, 0.04 * S, 'hips', '#201810', 'gloss')
    r.marks['eye'] = tuple(c + A(0, 0.1, 0.4) * S)
    r.body(sc, 0.015 * S, tris, col, kind, 0.05 * S)
    lc = col(np.array([c]), np.array([[0, 1., 0]]))[0] * 0.8
    for i in range(n * 2):
        sg = 1 if i % 2 == 0 else -1; k = i // 2; a = 0.9 - k * 1.8 / (n - 1); d = A(sg * math.cos(a), 0, math.sin(a))
        p0 = c + d * 0.2 * S; reach = (0.8 if crab else 1.15) * S
        p1 = c + d * reach * 0.55 + A(0, (0.1 if crab else 0.4) * S, 0); p2 = (c + d * reach) * [1, 0, 1]
        bn = r.bone(f'leg{i}', 'hips', p0); put(r, geo.tube([p0, p1, (p1 + p2) / 2 + d * 0.08 * S, p2], np.array([0.05, 0.05, 0.035, 0.01]) * S, 6, caps=True), bn, lc, kind)
    return r, dict(aod=0.3 * S)


def spider(): return crawler('spider', 1.3, hide('#2e2622', '#4a3a30', '#a03a20', 'spot', 5), 'fur')
def crab(): return crawler('crab', 1.4, hide('#a8402a', '#d8a080', '#6a2018', 'spot', 4), 'gloss', 3, True)


# ------------------------------------------------------------------ things that hover
def floater(name, y=1.4):
    r = Rig(name, 'hover'); c = A(0, y, 0); r.bone('core', None, c); r.marks['eye'] = tuple(c); return r, Sculpt(), c


def stalks(r, c, n, R, L, col, tip='#f0f0e0', kind='flesh', up=0.6, rad=0.05, seed=1, glow=False):
    rng = np.random.default_rng(seed)
    for i in range(n):
        a = i / n * 6.283 + rng.uniform(-.2, .2); d = norm([math.cos(a), up + rng.uniform(-.2, .4), math.sin(a) * 0.8 - 0.2])
        p0 = c + d * R * 0.8; w = rng.normal(0, 0.15, 3) * L
        pts = [p0, p0 + d * L * 0.4 + w, p0 + d * L * 0.8 - w * 0.5, p0 + d * L + A(0, 0, 0.2 * L)]
        b0 = r.bone(f't{i}a', 'core', p0); b1 = r.bone(f't{i}b', b0, pts[2]); tendril(r, pts, rad, rad * 0.6, [b0, b1], col, kind, 6, 10)
        if tip: put(r, geo.ellipsoid(pts[-1], rad * 1.8, 8, 6), b1, tip, 'glow' if glow else 'gloss'); put(r, geo.ellipsoid(pts[-1] + A(0, 0, rad * 1.3), rad, 6, 4), b1, '#100808')


def beholder():
    r, sc, c = floater('beholder', 2.0); R = 0.9
    sc.ball(c, R, 0.1, 'core'); sc.ball(c + A(0, 0.45, 0.6), A(0.6, 0.2, 0.35), 0.15, 'core')
    sc.ball(c + A(0, 0.12, 0.85), 0.36, 0.05, sub=True); sc.ball(c + A(0, -0.42, 0.7), A(0.6, 0.16, 0.4), 0.05, sub=True)
    r.bone('jaw', 'core', c + A(0, -0.4, 0.2)); sc.ball(c + A(0, -0.68, 0.45), A(0.55, 0.16, 0.4), 0.08, 'jaw')
    r.body(sc, 0.025, 4000, hide('#6a5a70', '#8a7068', '#3a3048', 'spot', 2), 'hide', 0.1, lambda p: geo.noise3(p * 5, 2) * 0.03)
    put(r, geo.ellipsoid(c + A(0, 0.12, 0.62), 0.33, 16, 10), 'core', '#e8e0c0'); put(r, geo.ellipsoid(c + A(0, 0.12, 0.86), A(0.17, 0.17, 0.1), 12, 8), 'core', '#60e080', 'glow'); put(r, geo.ellipsoid(c + A(0, 0.12, 0.95), A(0.04, 0.13, 0.03), 8, 6), 'core', '#000000')
    for i in range(11):
        a = (i / 10 - 0.5) * 1.5; p = c + A(math.sin(a) * 0.62, -0.3, math.cos(a) * 0.82); spike(r, p, p - A(0, 0.16, -0.02), 0.04, 'core', seg=4)
        q = c + A(math.sin(a) * 0.5, -0.58, 0.45 + math.cos(a) * 0.36); spike(r, q, q + A(0, 0.14, 0.03), 0.035, 'jaw', seg=4)
    stalks(r, c, 10, R, 1.0, '#6a5a70', rad=0.06, kind='hide', up=0.9)
    return r, dict(aod=0.4)


def skullmesh(sc, c, k, bone='core', jaw='jaw'):
    f = lambda *p: c + A(*p) * k
    sc.ball(f(0, 0.02, -0.005), A(0.072, 0.075, 0.09) * k, 0.02 * k, bone); sc.ball(f(0, -0.04, 0.05), A(0.05, 0.04, 0.045) * k, 0.03 * k, bone)
    for g in (1, -1): sc.ball(f(g * 0.05, -0.025, 0.05), 0.018 * k, 0.02 * k, bone)
    sc.chain([f(-0.05, -0.04, 0.0), f(-0.04, -0.095, 0.03), f(0, -0.105, 0.075), f(0.04, -0.095, 0.03), f(0.05, -0.04, 0.0)], [0.012 * k] * 5, 0.01 * k, jaw)
    for g in (1, -1): sc.ball(f(g * 0.03, -0.005, 0.085), 0.022 * k, 0.008 * k, sub=True)
    sc.ball(f(0, -0.04, 0.095), A(0.01, 0.016, 0.02) * k, 0.005 * k, sub=True); sc.ball(f(0, -0.083, 0.07), A(0.035, 0.008, 0.04) * k, 0.005 * k, sub=True)


def flameskull():
    r, sc, c = floater('flameskull', 1.5); k = 3.2; r.bone('jaw', 'core', c + A(0, -0.04, 0) * k); skullmesh(sc, c, k)
    r.body(sc, 0.012, 2500, hide('#c8c0a0', '#8a8070', '#5a6a50', None, 8), 'bone', 0.03)
    eye(r, c + A(0.03, -0.005, 0.07) * k, 0.03, 'core', '#60ff60', 'glow')
    return r, dict(aod=0.15)


def goldskull():
    r, sc, c = floater('goldskull', 1.5); k = 3.0; r.bone('jaw', 'core', c + A(0, -0.04, 0) * k); skullmesh(sc, c, k)
    r.body(sc, 0.012, 2000, '#e0b040', 'metal', 0.03); eye(r, c + A(0.03, -0.005, 0.07) * k, 0.025, 'core', '#ff4040', 'glow')
    return r, dict(aod=0.15)


def swarm(name, n, make, R=0.7, y=1.1):
    r, sc, c = floater(name, y); rng = np.random.default_rng(4)
    for i in range(6): r.bone(f'o{i}', 'core', c)
    for i in range(n):
        p = c + norm(rng.normal(size=3)) * R * rng.uniform(0.3, 1.0) * [1, 0.7, 1]; d = norm(np.cross(p - c, [0, 1, 0]) + rng.normal(0, 0.1, 3))
        make(r, p, d, f'o{i % 6}', rng)
    return r, dict(aod=0.1)


def quippers():
    def mk(r, p, d, b, rng):
        put(r, geo.tube([p - d * 0.14, p, p + d * 0.1, p + d * 0.14], [0.01, 0.06, 0.045, 0.01], 6, caps=True, flat=1.5), b, '#8a9aa0' if rng.random() < .6 else '#b05a40', 'metal')
        w = A(0, 0.07, 0); put(r, (np.array([p - d * 0.12, p - d * 0.22 + w, p - d * 0.22 - w]), np.array([[0, 1, 2]]), None), b, '#a04a30', 'two')
    return swarm('quippers', 22, mk, 0.7, 0.7)


def swarm_():
    def mk(r, p, d, b, rng):
        s = norm(np.cross(d, [0, 1, 0])); pts = [p + d * (0.3 - i * 0.12) + s * math.sin(i * 1.5) * 0.05 for i in range(6)]
        put(r, geo.tube(pts, [0.03, 0.03, 0.03, 0.025, 0.02, 0.005], 5, caps=True), b, ['#5a7a2a', '#7a5a2a', '#3a4a2a'][rng.integers(3)], 'scale')
    r, kw = swarm('swarm', 16, mk, 0.7, 0.3)
    for p in r.parts: p['v'][:, 1] = np.abs(p['v'][:, 1] - 0.3) * 0.5 + 0.05
    return r, kw


def flysword():
    r, sc, c = floater('flysword', 1.3)
    d = norm([0, 0.5, 1]); s = A(1, 0, 0); u = np.cross(d, s)
    G = np.array([[c + d * t + o for o in (-s * w, u * 0.012, s * w, -u * 0.012, -s * w)] for t, w in ((0, 0.04), (0.7, 0.03), (0.85, 0.001))])
    put(r, geo.grid(G), 'core', '#c0c4c8', 'two'); put(r, geo.tube([c - s * 0.13, c + s * 0.13], 0.018, 6, caps=True), 'core', '#a08040', 'metal')
    put(r, geo.tube([c, c - d * 0.2], 0.02, 6, caps=True), 'core', '#4a2a1a', 'hide'); put(r, geo.ellipsoid(c - d * 0.22, 0.03, 8, 6), 'core', '#a08040', 'metal')
    return r, dict(aod=0.1)


def claw():
    r, sc, c = floater('claw', 0.5); k = 4
    sc.ball(c, A(0.045, 0.018, 0.05) * k, 0.02, 'core'); sc.limb(c - A(0, 0, 0.15), c - A(0, -0.03, 0.35), 0.1, 0.09, 0.05, 'core')
    for i in range(5):
        a = (i - 2) * 0.35 if i < 4 else 1.3; d = A(math.sin(a), 0, math.cos(a)); p0 = c + d * 0.15; pts = [p0, p0 + d * 0.2 + A(0, 0.1, 0), p0 + d * 0.38 - A(0, 0.15, 0)]
        b = r.bone(f't{i}', 'core', p0); sc.chain(pts, [0.045, 0.04, 0.03], 0.02, b)
    r.body(sc, 0.012, 1500, hide('#8a8a78', '#6a6a5a', '#5a5048', None, 8), 'hide', 0.03)
    return r, dict(aod=0.1)


def wisp(name, col, core, y=1.3, S=1.0):
    """A hooded wraith trailing tatters."""
    r, sc, c = floater(name, y)
    sc.ball(c + A(0, 0.45, 0) * S, A(0.17, 0.2, 0.19) * S, 0.08 * S, 'core'); sc.ball(c + A(0, 0.1, -0.02) * S, A(0.3, 0.3, 0.2) * S, 0.12 * S, 'core')
    sc.limb(c, c - A(0, 0.8, 0.15) * S, 0.25 * S, 0.05 * S, 0.1 * S, 'core'); sc.ball(c + A(0, 0.43, 0.17) * S, A(0.11, 0.14, 0.12) * S, 0.03, sub=True)
    for sg, sd in SIDES:
        a = c + A(sg * 0.28, 0.2, 0) * S; b = a + A(sg * 0.2, -0.25, 0.2) * S; e = b + A(0, -0.05, 0.35) * S
        bn = r.bone('arm' + sd, 'core', a); sc.chain([a, b, e], [q * S for q in (0.09, 0.07, 0.04)], 0.05 * S, bn)
        for i in range(3): spike(r, e, e + A((i - 1) * 0.06, -0.1, 0.18) * S, 0.015 * S, bn, '#c8c8c0', seg=4)
    r.body(sc, 0.02 * S, 2500, hide(col, col, '#000000', None, 4), 'cloth', 0.06 * S, lambda p: geo.noise3(p * [8, 2, 8] / S, 1) * 0.02 * S)
    eye(r, c + A(0.045, 0.45, 0.08) * S, 0.022 * S, 'core', core, 'glow')
    rng = np.random.default_rng(1)
    for i in range(9):
        a = i / 9 * 6.283; p = c + A(math.cos(a) * 0.22, -0.1, math.sin(a) * 0.16) * S; b = r.bone(f't{i}', 'core', p)
        tendril(r, [p, p + A(math.cos(a) * 0.1, -0.4, -0.1) * S, p + A(math.cos(a) * 0.15, -0.8 - rng.random() * 0.3, -0.3) * S], 0.08 * S, 0.005, [b], col, 'cloth', 5, 8)
    return r, dict(aod=0.3)


def wraith(): return wisp('wraith', '#1c1c24', '#80c0ff')


def weird():
    r, sc, c = floater('weird', 0.9)
    pts = [A(0, 0.05, -0.3), A(0.1, 0.4, -0.1), c, c + A(-0.1, 0.5, 0.1), c + A(0, 0.8, 0.4)]
    sc.chain(pts, [0.45, 0.25, 0.22, 0.2, 0.2], 0.15, 'core'); sc.ball(pts[-1] + A(0, 0, 0.15), A(0.22, 0.18, 0.32), 0.1, 'core')
    r.bone('jaw', 'core', pts[-1]); sc.limb(pts[-1] - A(0, 0.15, 0), pts[-1] + A(0, -0.25, 0.4), 0.12, 0.07, 0.05, 'jaw')
    r.body(sc, 0.025, 2500, hide('#6a1028', '#a02a40', '#3a0818', None, 3), 'gloss', 0.1, lambda p: geo.noise3(p * 4, 1) * 0.04)
    eye(r, pts[-1] + A(0.15, 0.08, 0.3), 0.04, 'core', '#ffd0d0', 'glow')
    stalks(r, c, 5, 0.2, 0.8, '#7a1830', None, 'gloss', 0.0, 0.07)
    return r, dict(aod=0.3)


def imp(name, col, glow, S=1.0, kind='hide'):
    r, sc, c = floater(name, 1.1)
    f = lambda x, y, z: c + A(x, y, z) * S
    sc.ball(f(0, 0, 0), A(0.16, 0.22, 0.13) * S, 0.06 * S, 'core'); sc.ball(f(0, 0.32, 0.03), A(0.15, 0.15, 0.15) * S, 0.05 * S, 'core')
    sc.limb(f(0, 0.3, 0.15), f(0, 0.26, 0.28), 0.04 * S, 0.015 * S, 0.02, 'core'); sc.limb(f(0, -0.15, 0), f(0, -0.6, -0.15), 0.12 * S, 0.02 * S, 0.08, 'core')
    for sg, sd in SIDES:
        sc.limb(f(sg * 0.12, 0.36, 0), f(sg * 0.3, 0.48, -0.05), 0.05 * S, 0.01, 0.02, 'core')
        b = r.bone('arm' + sd, 'core', f(sg * 0.16, 0.1, 0)); sc.chain([f(sg * 0.16, 0.1, 0), f(sg * 0.3, -0.05, 0.08), f(sg * 0.3, -0.12, 0.28)], [0.05 * S, 0.04 * S, 0.035 * S], 0.03, b)
        wing(r, 'core', f(sg * 0.08, 0.12, -0.1), sg, sd, 0.6 * S, col, col, False, False)
    r.body(sc, 0.012 * S, 2200, hide(col, col, '#201818', None, 6), kind, 0.03)
    eye(r, f(0.06, 0.35, 0.15), 0.03 * S, 'core', glow, 'glow')
    return r, dict(aod=0.2)


def mephit(): return imp('mephit', '#4a4440', '#ff7020', 1.3, 'stone')


def atropal():
    """A vast, unfinished god: an oversized skull-like head over a withered, shrouded body."""
    r, sc, c = floater('atropal', 4.0); S = 3.0; f = lambda x, y, z: c + A(x, y, z) * S
    sc.ball(f(0, 0.55, 0), A(0.62, 0.6, 0.62) * S, 0.2, 'core'); sc.ball(f(0, 0.2, 0.25), A(0.36, 0.32, 0.36) * S, 0.3, 'core')
    for sg in (1, -1): sc.ball(f(sg * 0.2, 0.35, 0.55), A(0.13, 0.12, 0.12) * S, 0.1, sub=True); sc.ball(f(sg * 0.27, 0.15, 0.4), 0.1 * S, 0.15, 'core')
    sc.ball(f(0, 0.05, 0.6), A(0.1, 0.07, 0.1) * S, 0.05, sub=True); sc.ball(f(0, 0.2, 0.62), A(0.03, 0.05, 0.05) * S, 0.04, sub=True)
    sc.limb(f(0, 0.0, 0), f(0, -0.5, -0.05), 0.16 * S, 0.24 * S, 0.3, 'core'); sc.ball(f(0, -0.6, 0), A(0.26, 0.3, 0.22) * S, 0.3, 'core')
    for i in range(4): sc.ball(f(0, -0.25 - i * 0.08, 0.02), A(0.27 - i * 0.01, 0.025, 0.22) * S, 0.06, 'core')
    for sg, sd in SIDES:
        b = r.bone('arm' + sd, 'core', f(sg * 0.25, -0.2, 0)); sc.chain([f(sg * 0.25, -0.2, 0), f(sg * 0.6, -0.45, 0.15), f(sg * 0.7, -0.4, 0.6)], [0.07 * S, 0.05 * S, 0.04 * S], 0.1, b)
        for i in range(4): spike(r, f(sg * 0.7, -0.4, 0.6), f(sg * (0.62 + i * 0.06), -0.5, 0.85), 0.05, b, '#b8b0a8', 'hide', seg=4)
        sc.chain([f(sg * 0.15, -0.8, 0), f(sg * 0.3, -1.0, 0.25), f(sg * 0.25, -1.3, 0.1)], [0.09 * S, 0.06 * S, 0.04 * S], 0.1, 'core')
    r.body(sc, 0.07, 6000, hide('#8a8490', '#6a6070', '#4a3a58', None, 0.8), 'flesh', 0.2, lambda p: geo.noise3(p * 1.5, 3) * 0.04)
    eye(r, f(0.2, 0.35, 0.47), 0.05 * S, 'core', '#a0ff80', 'glow')
    b = r.bone('t0', 'core', f(0, -0.6, -0.2)); b1 = r.bone('t1', b, f(0, -0.3, -1.0))
    tendril(r, [f(0, -0.6, -0.15), f(0.2, -0.6, -0.6), f(0, -0.3, -1.0), f(0, 0.3, -1.6)], 0.25, 0.2, [b, b1], '#5a4a60', 'flesh', 8, 14)
    return r, dict(aod=1.0)


# ------------------------------------------------------------------ rooted things
def vine():
    r = Rig('vine', 'rooted'); sc = Sculpt(); r.bone('root', None, (0, 0, 0)); rng = np.random.default_rng(6)
    sc.ball((0, 0.2, 0), (0.5, 0.35, 0.5), 0.1, 'root')
    r.bone('v0', 'root', (0, 0.3, 0)); r.bone('head', 'v0', (0, 1.3, 0.1)); r.bone('jaw', 'head', (0, 1.35, 0.2))
    sc.chain([(0, 0.3, 0), (0.1, 0.8, -0.1), (0, 1.3, 0.1)], [0.16, 0.12, 0.1], 0.08, 'v0')
    sc.ball((0, 1.5, 0.35), (0.3, 0.16, 0.38), 0.06, 'head', tag='fl'); sc.ball((0, 1.25, 0.38), (0.27, 0.12, 0.34), 0.04, 'jaw', tag='fl')
    base = hide('#3a5a20', '#5a6a30', '#2a3a18', None, 4)
    r.body(sc, 0.025, 2500, lambda v, n: base(v, n) * (1 - sc.tagw(v, 'fl')[:, None]) + hide('#d8a020', '#a03a20', '#e8d040', 'spot', 6)(v, n) * sc.tagw(v, 'fl')[:, None], 'hide', 0.08)
    for i in range(10):
        a = (i / 9 - 0.5) * 3; p = A(math.sin(a) * 0.26, 1.42, 0.38 + math.cos(a) * 0.32); spike(r, p, p - A(0, 0.12, 0), 0.025, 'head', seg=4)
    for i in range(7):
        a = i / 7 * 6.283; d = A(math.cos(a), 0, math.sin(a)); p = d * 0.3 + A(0, 0.2, 0); b = r.bone(f'v{i+1}', 'root', p); b2 = r.bone(f'w{i+1}', b, p + d * 0.5 + A(0, 0.6, 0))
        tendril(r, [p, p + d * 0.4 + A(0, 0.3, 0), p + d * 0.6 + A(0, 0.8, 0), p + d * (0.9 + rng.random() * 0.3) + A(0, 0.9 + rng.random() * 0.5, 0)], 0.07, 0.01, [b, b2], '#4a6a28', 'hide', 6, 10)
    r.marks['eye'] = (0, 1.4, 0.5)
    return r, dict(aod=0.3)


def soulmonger():
    r = Rig('soulmonger', 'rooted'); r.bone('root', None, (0, 0, 0)); r.bone('head', 'root', (0, 3, 0))
    prof = [(0, 0.6), (1.2, 1.4), (1.5, 2.2), (1.5, 6.5), (1.2, 7.3), (0, 8.2)]
    v, t, _ = geo.lathe(prof, 8); v = v[t].reshape(-1, 3); t = np.arange(len(v)).reshape(-1, 3)
    r.add(v, t, 'root', '#1a2030', 'gloss', n=bl.vnormals(v, t))
    for y in (1.4, 2.2, 4.3, 6.5, 7.3):
        R = 1.56 if 2 < y < 7 else 1.26; a = np.linspace(0, 6.283, 9)[:-1]
        put(r, geo.tube(np.stack([np.sin(a) * R, np.full(8, y), np.cos(a) * R], 1), 0.09, 6, closed=True), 'root', '#8a7040', 'metal')
    rng = np.random.default_rng(2)
    for i in range(8):
        a = (i + 0.5) / 8 * 6.283; d = A(math.sin(a), 0, math.cos(a))
        for j in range(6):
            p = d * 1.4 + A(0, 2.5 + j * 0.7 + rng.uniform(-.2, .2), 0) + A(d[2], 0, -d[0]) * rng.uniform(-.35, .35)
            put(r, geo.ellipsoid(p, A(0.1, 0.16, 0.1) * rng.uniform(0.7, 1.5), 6, 4), 'root', '#70e0ff' if rng.random() < .7 else '#c0a0ff', 'glow')
        if i % 2 == 0: put(r, geo.tube([d * 1.3 + A(0, 6.8, 0), d * 5 + A(0, 9, 0)], 0.18, 6, caps=True), 'root', '#4a4a50', 'metal')
    r.marks['eye'] = (0, 4, 1.5)
    return r, dict(aod=0.5)


def juggernaut():
    r = Rig('juggernaut', 'rooted'); sc = Sculpt(); r.bone('root', None, (0, 0, 0)); r.bone('head', 'root', (0, 2.2, 0.3))
    sc.ball((0, 1.5, 0), (1.3, 1.0, 1.5), 0.2, 'root'); sc.ball((0, 2.6, 0.4), (0.9, 0.8, 0.8), 0.2, 'head'); sc.ball((0, 3.4, 0.2), (0.5, 0.5, 0.5), 0.15, 'head')
    sc.ball((0, 2.3, 1.2), (0.5, 0.2, 0.3), 0.08, sub=True)
    for sg in (1, -1): sc.ball((sg * 0.38, 2.85, 1.1), 0.18, 0.06, sub=True); sc.limb((sg * 1.1, 1.8, 0.6), (sg * 1.3, 1.0, 1.5), 0.4, 0.35, 0.15, 'root')
    r.body(sc, 0.05, 4000, hide('#7a7060', '#5a5048', '#4a5a38', None, 1.2), 'stone', 0.15, lambda p: geo.noise3(p * 2, 1) * 0.05)
    eye(r, (0.38, 2.85, 1.0), 0.13, 'head', '#ff3020', 'glow'); put(r, geo.ellipsoid((0, 3.4, 0.68), 0.16, 8, 6), 'head', '#ff2040', 'glow')
    for z in (-0.9, 0, 0.9): put(r, geo.tube([(-1.3, 0.45, z), (1.3, 0.45, z)], 0.45, 12, caps=True), 'root', '#5a544c', 'stone', True)
    for i in range(6): spike(r, A(-0.4 + i * 0.16, 2.48, 1.15), A(-0.4 + i * 0.16, 2.2, 1.18), 0.06, 'head')
    return r, dict(aod=0.6)


def chwinga():
    r = Rig('chwinga', 'rooted'); sc = Sculpt(); r.bone('root', None, (0, 0, 0)); r.bone('head', 'root', (0, 0.4, 0))
    sc.limb((0, 0.05, 0), (0, 0.35, 0), 0.06, 0.09, 0.04, 'root'); sc.ball((0, 0.5, 0), (0.13, 0.14, 0.12), 0.03, 'head')
    for sg in (1, -1): sc.limb((sg * 0.08, 0.32, 0), (sg * 0.2, 0.25, 0.1), 0.025, 0.02, 0.02, 'root')
    r.body(sc, 0.01, 800, '#5a4030', 'hide', 0.03)
    put(r, geo.ellipsoid((0, 0.5, 0.1), (0.12, 0.15, 0.05), 12, 8), 'head', '#e8dcc0', 'bone'); eye(r, (0.045, 0.53, 0.145), 0.022, 'head', '#201810')
    for i in range(7):
        a = (i - 3) * 0.4; d = norm([math.sin(a), 1, -0.3]); p = A(0, 0.6, 0) + d * 0.05; w = A(math.cos(a), -math.sin(a) * 0.5, 0) * 0.05
        put(r, geo.grid(np.array([[p, p + d * 0.15 - w, p + d * 0.3], [p + w * .05, p + d * 0.15 + w, p + d * 0.3 + w * .05]])), 'head', '#4a8a30' if i % 2 else '#e07a20', 'two')
    return r, dict(aod=0.1)


ALL = {f.__name__.rstrip('_'): f for f in (raptor, rex, kingfeathers, hadro, axebeak, strider, eblis, wolf, boar, kamadan, zorbo, croc, ankylo, turtle, dragonturtle, dragon, hydra, froghemoth,
                                          snake, jaculi, bonenaga, naga, couatl, shark, aboleth, spider, crab, beholder, flameskull, goldskull, quippers, swarm_, flysword, claw, wraith, weird, mephit, atropal, vine, soulmonger, juggernaut, chwinga)}
if __name__ == '__main__':
    import traceback
    for n in args() or list(ALL):
        bl.reset()
        try: r, kw = ALL[n](); r.build(**kw)
        except Exception: print('FAILED', n); traceback.print_exc()
