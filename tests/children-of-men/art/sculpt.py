"""Blender: carves the statuary. Figures are posed from the avatar meshes, wrapped in
modelled drapery, fused into one solid and reduced. build_props.py reads the result.
blender -b --python sculpt.py [-- name ...]"""
import bpy, bmesh, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from rig import BONES, TRACKS, PARENT, BI, map_bone, tpose, swing

SRC = os.environ.get('COM_SRC', '/tmp/com/src')
OUT = f'{SRC}/sculpt'; os.makedirs(OUT, exist_ok=True)
PI = math.pi
CHILD = {'upperArm': 'foreArm', 'foreArm': 'hand', 'hand': 'fingers', 'thigh': 'shin', 'shin': 'foot', 'foot': 'toe', 'fingers': 'fingers2'}
_c = {}


def avatar(name):
    if name in _c: return _c[name]
    d = dict(np.load(f'{SRC}/npz/{name}.npz')); bones = [str(b) for b in d['bones']]
    P = {b[6:]: m[:3, 3] for b, m in zip(bones, d['rest'])}
    R, J, T = tpose(P)
    W = np.zeros((len(d['v']), len(BONES)))
    for i, b in enumerate(bones): W[:, BI[map_bone(b)]] += d['w'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    v = np.zeros_like(d['v'])
    for b in TRACKS: v += ((d['v'] - J[b]) @ R[b].T + T[b]) * W[:, BI[b]][:, None]
    keep = [i for i, m in enumerate(d['mats']) if str(m).endswith(('_body', '_head'))]
    _c[name] = (v, d['t'][np.isin(d['m'], keep)], W, T); return _c[name]


class Figure:
    """pose: {bone: rotation matrix in the parent's frame, or a direction to aim the bone in figure space}"""
    def __init__(s, name, pose, at=(0, 0, 0), R=None, sc=1., drop=()):
        v, t, W, T = avatar(name); G, Q = {}, {}
        for b in TRACKS:
            p = PARENT[b]; Rp = G[p] if p else np.eye(3)
            Q[b] = T[b].copy() if p is None else Q[p] + Rp @ (T[b] - T[p])
            k = pose.get(b)
            if k is None: G[b] = Rp
            elif np.ndim(k) == 2: G[b] = Rp @ k
            else:
                c = CHILD[b[:-1]] + b[-1]; G[b] = swing(Rp @ (T[c] - T[b]), k) @ Rp
        out = np.zeros_like(v)
        for b in TRACKS: out += ((v - T[b]) @ G[b].T + Q[b]) * W[:, BI[b]][:, None]
        if drop:
            gone = W[:, [BI[b] for b in drop]].sum(1) > .5; t = t[~gone[t].any(1)]
        R = np.eye(3) if R is None else R; at = V(at)
        s.v = out @ R.T * sc + at; s.t = t; s.J = {b: R @ Q[b] * sc + at for b in TRACKS}; s.G = {b: R @ G[b] for b in TRACKS}; s.sc = sc

    def put(s, m): m.add(s.v, s.t, np.tile([0, 1., 0], (len(s.v), 1)), np.zeros((len(s.v), 2)))


def curl(pose, k=.5):
    for sd, sg in (('L', -1), ('R', 1)): pose.setdefault('fingers' + sd, rotZ(sg * k)); pose.setdefault('fingers2' + sd, rotZ(sg * k))
    return pose


def solid(m, G):
    """A closed tube through rings G[i][j] (last column repeats the first), capped at both ends."""
    G = np.asarray(G, float); c = G[:, :-1].mean(1)
    m.sheet(G, lambda q: q - c[np.argmin(np.linalg.norm(q[:, None] - c[None], axis=2), 1)])
    for i, o in ((0, c[0] - c[1]), (-1, c[-1] - c[-2])):
        ring = G[i, :-1]; n = len(ring); vv = np.vstack([c[i], ring]); tt = np.array([[0, 1 + j, 1 + (j + 1) % n] for j in range(n)])
        m.add(vv, tt, np.tile([0, 1., 0], (n + 1, 1)), np.zeros((n + 1, 2)))


def creases(a, u, folds, ph, lean=0.):
    """Irregular ridges of cloth around a ring: narrow crests, broad hollows."""
    b = a + lean * u + .25 * np.sin(u * 4 + ph[0])
    w = b * folds + 1.6 * np.sin(b * 2 + ph[1]) + .8 * np.sin(b * 3 + ph[2])
    f = (np.abs(np.sin(w * .5)) ** 2) * 1.3 - .55
    g = np.sin(b * (folds // 2 + 1) + ph[3] - u * 2) * .5
    return f * (.6 + .4 * np.sin(b * 3 + ph[0] + u * 3)) + g


def robe(m, rings, folds=11, amp=.05, twist=0., seg=96, sub=5, seed=0, top=.3):
    """Draped mass through (x, y, z, rx, rz) rings from hem to top, with wandering folds."""
    A = spline(rings, sub); a = np.linspace(0, 2 * PI, seg + 1); G = []
    ph = np.random.default_rng(seed).random(4) * 6
    for i, (x, y, z, rx, rz) in enumerate(A):
        u = i / (len(A) - 1); k = amp * (1 + (top - 1) * u) * creases(a, u, folds, ph, twist)
        k = np.minimum(k, min(rx, rz) * .5); k = np.maximum(k, -min(rx, rz) * .4)
        G.append(np.stack([x + (rx + k) * np.cos(a), np.full(seg + 1, y), z + (rz + k) * np.sin(a)], 1))
    solid(m, G)


def limb(m, pts, r0, r1, folds=0, amp=0., seg=16, sub=5, bulge=0., flat=1., twist=4.):
    P = spline(pts, sub); n = len(P); T = nrm(np.gradient(P, axis=0))
    X = nrm(np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < .9 else [1, 0, 0])); a = np.linspace(0, 2 * PI, seg + 1); G = []
    ph = np.random.default_rng(int(abs(P[0]).sum() * 100)).random(4) * 6
    for i in range(n):
        u = i / (n - 1); X = nrm(X - T[i] * (X @ T[i])); Z = np.cross(X, T[i])
        r = r0 + (r1 - r0) * u + bulge * math.sin(PI * u)
        rr = r + (amp * creases(a, u, folds, ph, twist) if folds else 0 * a)
        G.append(P[i] + rr[:, None] * (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Z * flat))
    solid(m, G)


def hair(m, f, r=.098, back=.03, up=.1, sy=1., bun=0):
    up += .025; back -= .02; r *= .97
    G = f.G['head']; h = f.J['head']
    with m.at(*h, R=G, sc=f.sc):
        m.ball(0, up, -back, r, 20, sy=sy, sz=1.08)
        if bun: m.ball(0, up - .04, -back - r, bun, 12)


def fuse(m, name, voxel=.008, target=6000, smooth=2):
    """Melts every piece into one watertight solid."""
    v, _, _, _, t = m.arrays()['matte']
    _, first, inv = np.unique(np.round(v * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    v, t = v[first], inv.ravel()[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t.tolist()); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
    if smooth:
        md = o.modifiers.new('s', 'SMOOTH'); md.factor = .5; md.iterations = smooth; bpy.ops.object.modifier_apply(modifier='s')
    me = o.data; me.calc_loop_triangles(); n0 = len(me.loop_triangles)
    md = o.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, target / n0); bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co)
    nr = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('normal', nr)
    tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tr)
    np.savez(f'{OUT}/{name}.npz', v=co.reshape(-1, 3), n=nr.reshape(-1, 3), t=tr.reshape(-1, 3))
    print('sculpt', name, n0, '->', len(tr) // 3, co.reshape(-1, 3).min(0).round(2), co.reshape(-1, 3).max(0).round(2), flush=True)


S = {}
def piece(f): S[f.__name__] = f; return f


@piece
def kouros():
    """An archaic youth, striding, fists at his sides."""
    m = Mesh()
    f = Figure('Sports_Male_01', curl({'upperArmL': [.14, -1, -.02], 'foreArmL': [.02, -1, .12], 'upperArmR': [-.14, -1, -.02], 'foreArmR': [-.02, -1, .12],
                                       'thighL': [0, -1, .16], 'shinL': [0, -1, .1], 'thighR': [0, -1, -.1], 'shinR': [0, -1, -.12]}, 1.3), at=(0, .06, 0))
    f.put(m); h = f.J['head']
    hair(m, f, .1, .035, .11, .95)
    limb(m, [h + [0, .1, -.09], h + [0, -.05, -.11], h + [0, -.17, -.1]], .1, .09, 12, .012, 32, flat=.5, twist=0)
    hp = f.J['hips']; robe(m, [(0, hp[1] - .15, .015, .185, .14), (0, hp[1] - .02, .015, .18, .135), (0, hp[1] + .08, .015, .155, .115)], 16, .012, .4, 96, 3)
    m.cyl(0, 0, .03, .3, .07, 24)
    fuse(m, 'kouros', .005, 7000, 1)


@piece
def kore():
    """A draped woman gathering her mantle."""
    m = Mesh()
    f = Figure('Female_Adult_02', curl({'upperArmL': [.2, -1, .1], 'foreArmL': [-.7, .3, .65], 'upperArmR': [-.15, -1, .05], 'foreArmR': [-.05, -.85, .5],
                                        'head': rotY(.3) @ rotX(.12), 'hips': rotZ(.05), 'chest': rotZ(-.07), 'thighR': [-.05, -1, .15], 'shinR': [0, -1, -.12]}), at=(0, .06, 0))
    f.put(m); J = f.J; hp, ch, nk = J['hips'], J['chest'], J['neck']
    robe(m, [(0, .06, .02, .27, .23), (0, .4, .02, .22, .18), (0, hp[1] - .1, .01, .2, .15), (0, hp[1] + .12, .0, .15, .12), (0, ch[1] + .06, .015, .16, .135), (0, nk[1] - .1, -.01, .14, .1), (0, nk[1] - .04, -.02, .06, .06)], 17, .025, .5, seed=3)
    # mantle slung from the left hip across the thighs
    robe(m, [(.04, .42, .03, .25, .21), (.02, .7, .03, .235, .19), (.01, hp[1] - .05, .02, .225, .175), (.03, hp[1] + .06, .01, .18, .14)], 9, .03, 2.2, seed=5, top=.5)
    limb(m, [J['upperArmL'], J['upperArmL'] * .5 + J['foreArmL'] * .5, J['foreArmL']], .065, .06, 7, .01, 24)
    limb(m, [J['foreArmL'], J['foreArmL'] + [.04, -.3, -.02], J['foreArmL'] + [.03, -.62, -.03]], .06, .07, 8, .018, 32, flat=.6, twist=1)
    limb(m, [J['upperArmR'], J['upperArmR'] * .4 + J['foreArmR'] * .6], .065, .055, 7, .008, 24)
    hair(m, f, .1, .04, .11, 1, .055)
    m.cyl(0, 0, .02, .32, .07, 24)
    fuse(m, 'kore', .006, 7000, 1)


@piece
def athlete():
    """The Diadoumenos, binding the fillet round his head."""
    m = Mesh()
    f = Figure('Sports_Male_01', curl({'upperArmL': [.95, .3, .25], 'foreArmL': [-.85, .5, -.2], 'upperArmR': [-.95, .3, .25], 'foreArmR': [.85, .5, -.2],
                                       'head': rotY(-.35) @ rotX(.2), 'hips': rotZ(-.08), 'chest': rotZ(.1), 'thighL': [.05, -1, -.05], 'shinL': [.03, -1, -.35], 'footL': [.1, -.8, .6], 'thighR': [.04, -1, .03]}, .8), at=(0, .06, 0))
    f.put(m); hp = f.J['hips']; h = f.J['head']
    hair(m, f, .098, .035, .115, .9)
    robe(m, [(0, hp[1] - .16, .015, .185, .14), (0, hp[1] - .02, .015, .18, .135), (0, hp[1] + .08, .015, .16, .118)], 12, .015, 1.6, 96, 3, 2)
    limb(m, [(-.25, .06, -.06), (-.24, .4, -.05), (-.17, .8, -.03)], .08, .055, 5, .01)  # strut
    m.cyl(0, 0, 0, .32, .07, 24)
    fuse(m, 'athlete', .005, 7000, 1)


def wing(m, root, sx, span=1.3):
    """A swept wing: a solid web under overlapping ranks of feathers."""
    root = V(root); out = nrm([sx * .6, .2, -.78]); up = V(0, 1, 0); side = nrm(np.cross(out, up))
    lead = lambda u: root + out * span * u + up * span * (.5 * math.sin(min(u, 1) * 2.2))
    chord = lambda u: span * (.62 * (1 - u ** 2.2) + .08) * min(1, .5 + u * 3)
    trail = lambda u: nrm(-up * (1 - u * .75) + out * (.2 + u * 1.1))
    G = []
    for u in np.linspace(0, 1, 24):
        a = np.linspace(0, 2 * PI, 17); c = (1 - np.cos(a)) / 2; L = chord(u) * .8
        G.append(lead(u) + c[:, None] * trail(u) * L + (np.sin(a) * (.05 * (1 - u * .7) + .012) * (1 - c * .6))[:, None] * side)
    solid(m, G)
    for layer, (n, L, w, off, st) in enumerate(((16, 1.0, .07, 0, .3), (14, .62, .065, .035, .1), (12, .36, .06, .055, 0))):
        for i in range(n):
            u = .06 + .92 * i / (n - 1); d = trail(u); ln = chord(u) * L * (1 + .08 * math.sin(i * 2.4))
            for sg in ((1, -1) if layer else (1,)):
                q = lead(u) + d * chord(u) * st + side * off * sg * (1 - u * .6); G = []
                across = nrm(np.cross(d, side)); a = np.linspace(0, 2 * PI, 9)
                for k in np.linspace(0, 1, 7):
                    c = q + d * ln * (1 - st / L) * k; ww = w * (.6 + .4 * math.sin(PI * min(1, k * .8 + .2))) * math.sqrt(max(.05, 1 - k ** 5))
                    G.append(c + np.cos(a)[:, None] * across * ww + np.sin(a)[:, None] * side * .02)
                solid(m, G)


@piece
def nike():
    m = Mesh()
    f = Figure('Female_Adult_02', {'hips': rotX(.1), 'chest': rotY(.15) @ rotX(-.12), 'thighR': [-.03, -1, .45], 'shinR': [0, -1, .05], 'thighL': [.05, -1, -.2], 'shinL': [.03, -1, -.4]},
               drop=['head', 'neck'] + [b + s for s in 'LR' for b in ('upperArm', 'foreArm', 'hand', 'thumb', 'fingers', 'fingers2')])
    f.put(m); J = f.J; hp = J['hips']
    robe(m, [(0, 0, -.12, .28, .4), (0, .35, -.04, .23, .32), (0, .65, .06, .21, .26), (0, hp[1], hp[2] + .02, .19, .16), (0, hp[1] + .22, J['chest'][2] + .01, .15, .125), (0, J['upperChest'][1] + .05, J['upperChest'][2] + .02, .165, .135), (0, J['neck'][1] - .06, J['neck'][2], .14, .09), (0, J['neck'][1] + .02, J['neck'][2], .06, .06)], 18, .025, 1.0, seed=8, top=.5)
    robe(m, [(.05, .2, -.22, .28, .4), (.03, .5, -.04, .26, .32), (0, .78, .05, .235, .24), (-.03, .95, hp[2], .19, .155)], 11, .04, -3.0, seed=9, top=.5)
    limb(m, [(.08, .55, -.2), (.14, .4, -.42), (.16, .3, -.6)], .13, .04, 8, .02, 32)
    for sx in (-1, 1): wing(m, J['upperChest'] + [sx * .1, .05, -.08], sx, 1.2)
    fuse(m, 'nike', .01, 10000, 2)


@piece
def pieta():
    m = Mesh()
    # the mother, seated, her head bowed over him
    M = Figure('Female_Adult_02', curl({'thighL': [.4, .0, 1], 'shinL': [.12, -1, .15], 'thighR': [-.4, .0, 1], 'shinR': [-.12, -1, .15],
                                        'spine': rotX(.1), 'chest': rotX(.1) @ rotZ(.08), 'neck': rotX(.15), 'head': rotY(-.4) @ rotX(.3),
                                        'upperArmR': [-.6, -.75, .3], 'foreArmR': [-.15, .2, 1], 'upperArmL': [.5, -.85, .2], 'foreArmL': [.8, -.1, .6]}, .3), at=(0, -.3, -.2), sc=1.1)
    M.put(m); J = M.J; hp = J['hips']; h = J['head']; ch = J['chest']; nk = J['neck']
    robe(m, [(0, 0, .02, .85, .55), (0, .15, .02, .78, .52), (0, .4, .03, .62, .47), (0, hp[1] - .08, .05, .5, .42), (0, hp[1] + .02, 0, .4, .34), (0, hp[1] + .12, hp[2] + .03, .22, .18)], 15, .045, 1.3, 128, 6, 11, .4)
    for sd, sx in (('L', 1), ('R', -1)):  # cloth over each knee, falling to the ground
        k = J['shin' + sd]
        limb(m, [hp + [sx * .1, 0, 0], k + [0, .02, 0], k + [sx * .12, -.3, .1], V(k[0] + sx * .25, .03, k[2] + .15)], .14, .2, 9, .04, 40, twist=1.5)
    robe(m, [(0, hp[1], hp[2], .24, .19), (0, ch[1], ch[2] + .01, .19, .16), (0, nk[1] - .1, nk[2] + .03, .2, .14), (0, nk[1] - .02, nk[2], .08, .08)], 14, .018, .6, 64, 4, 12, .6)
    robe(m, [(0, .2, -.32, .6, .28), (0, hp[1] + .1, hp[2] - .14, .36, .2), (0, nk[1] - .12, nk[2] - .07, .27, .14), (0, nk[1], nk[2] - .05, .1, .09)], 12, .035, .5, 80, 5, 13)
    for sd in 'LR': limb(m, [J['upperArm' + sd], J['foreArm' + sd], J['foreArm' + sd] * .35 + J['hand' + sd] * .65], .09, .075, 8, .015, 32)
    limb(m, [J['foreArmL'], J['foreArmL'] + [.06, -.3, -.06], J['foreArmL'] + [.14, -.62, -.06]], .09, .14, 9, .03, 36, twist=1)
    # veil
    fwd = M.G['head'] @ V(0, 0, 1); upv = M.G['head'] @ V(0, 1, 0); rt = M.G['head'] @ V(1, 0, 0); c = h + upv * .14 - fwd * .04
    m.ball(*c, .125, 20, sy=1.05)
    limb(m, [c - fwd * .05, c - fwd * .1 - V(0, .15, 0), nk + [0, -.14, -.12]], .12, .2, 10, .02, 40)
    for sx in (-1, 1): limb(m, [c + rt * sx * .1 + upv * .04 + fwd * .03, c + rt * sx * .14 - V(0, .16, 0) + fwd * .05, nk + [sx * .18, -.2, .08]], .035, .07, 6, .012, 24, flat=.6)
    # the son, lying across her lap, his head at her right
    R = rotZ(PI / 2 - .32) @ rotY(1.05)
    W = lambda x, y, z: R.T @ V(x, y, z)  # limbs aimed in the world
    C = Figure('Sports_Male_01', curl({'thighL': W(1, .15, .25), 'shinL': W(.35, -1, .2), 'thighR': W(1, .05, .35), 'shinR': W(.3, -1, .25),
                                       'upperArmR': W(.1, -1, .3), 'foreArmR': W(.15, -1, .15), 'upperArmL': W(1, -.2, -.1), 'foreArmL': W(1, -.3, .5),
                                       'neck': rotX(-.3), 'head': rotX(-.3) @ rotY(.3)}, .4), R=R, sc=.95)
    shift = V(.05, hp[1] + .17, .3) - C.J['hips']; C.v = C.v + shift; C.J = {k: q + shift for k, q in C.J.items()}
    C.put(m); K = C.J
    limb(m, [K['spine'] * .4 + K['hips'] * .6, K['hips'], K['hips'] + (K['shinL'] + K['shinR'] - K['thighL'] - K['thighR']) * .14], .14, .165, 12, .015, 48)
    hair(m, C, .098, .04, .11, .95)
    fuse(m, 'pieta', .007, 14000, 2)


@piece
def stele():
    """Relief: a seated mother and a servant holding out a swaddled child."""
    m = Mesh()
    A = Figure('Female_Adult_02', curl({'thighL': [.05, 0, 1], 'shinL': [0, -1, .15], 'thighR': [-.05, 0, 1], 'shinR': [0, -1, -.05], 'upperArmL': [.1, -.9, .4], 'foreArmL': [0, .25, 1],
                                        'upperArmR': [-.1, -.9, .4], 'foreArmR': [0, .3, 1], 'head': rotX(.25)}), at=(-.42, -.42, 0), R=rotY(PI / 2))
    A.put(m); J = A.J
    robe(m, [(-.25, 0, 0, .32, .22), (-.25, .3, 0, .3, .2), (-.3, .55, 0, .3, .2), (J['hips'][0], J['hips'][1] + .1, 0, .15, .16), (J['chest'][0], J['chest'][1], 0, .14, .17), (J['neck'][0], J['neck'][1] - .08, 0, .1, .15)], 14, .025, .8, 64, 3)
    m.box(-.7, .38, -.2, -.3, .44, .2)
    for x in (-.68, -.34): m.box(x, 0, -.2, x + .05, .4, .2)
    m.box(-.72, .4, -.2, -.66, 1.05, .2)
    hair(m, A, .1, .04, .11, 1, .05)
    B = Figure('Female_Adult_08', curl({'upperArmL': [.1, -.9, .45], 'foreArmL': [-.2, .2, 1], 'upperArmR': [-.1, -.9, .45], 'foreArmR': [.2, .2, 1], 'head': rotX(.25)}), at=(.5, 0, 0), R=rotY(-PI / 2), sc=.9)
    B.put(m); K = B.J
    robe(m, [(.5, 0, 0, .2, .25), (.5, .5, 0, .16, .2), (.5, K['hips'][1], 0, .14, .18), (.5, K['chest'][1], 0, .13, .16), (.5, K['neck'][1] - .08, 0, .09, .14)], 14, .022, .6, 64, 3, 4)
    hair(m, B, .1, .04, .11, 1, .05)
    hand = (K['handL'] + K['handR']) / 2; m.ball(hand[0] - .03, hand[1] + .06, 0, .09, 12, sx=1.9); m.ball(hand[0] - .2, hand[1] + .1, 0, .075, 12)
    for k, L in m.g.items(): m.g[k] = [(v * [.62, .62, .22], n, uv, c, t) for v, n, uv, c, t in L]
    m.box(-.5, -.05, -.1, .5, 1.15, 0)
    fuse(m, 'stele', .005, 6000, 1)


if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for k, f in S.items():
        if not only or k in only: f()
