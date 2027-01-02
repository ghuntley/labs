"""Poses the hand that holds the pocket watch.
   blender -b --python hand.py [-- preview [only]]
   python3 handtex.py         then paints its skin and packs hand.bin
The hand is the CC0 "Hand - Realistic" of Blender Studio's Human Base Meshes, mirrored into a left hand,
rigged from its face sets and curled round the case. Output is in the watch's frame (see common.py)."""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from common import SRC, WORK, CASE, CROWN, BACK, MID, UNIT, LID_OPEN
from bl import *

# face sets of each digit, root to tip
DIGITS = {'index': (19, 16, 3), 'middle': (18, 15, 4), 'ring': (17, 14, 5), 'little': (13, 12, 11), 'thumb': (23, 22, 21)}
NAILS, PALM = 10, 24
SCALE = 1.36 / UNIT   # a little generous, as in the film

# The pose. curl: bend at each joint toward the palm (degrees); splay: swing toward the thumb side.
POSE = dict(
    at=[-0.004, -0.003],      # where on the hand (metres from the middle knuckle) the watch lies
    turn=-6, tilt=[0, 8],     # degrees about Z, then about X and Y
    sink=.12, plump=.0026,
    index=dict(curl=[10, 34, 26], splay=-21),
    middle=dict(curl=[8, 34, 26], splay=-4),
    ring=dict(curl=[10, 36, 26], splay=14),
    little=dict(curl=[16, 38, 26], splay=27),
    thumb=dict(curl=[14, 16, 12], splay=-12, twist=10),
)
if os.environ.get('POSE'): POSE.update(json.loads(os.environ['POSE']))


def load():
    path = f'{SRC}/hbm/human_base_meshes_bundle.blend'
    with bpy.data.libraries.load(path) as (src, dst): dst.objects = ['Hand  - Realistic']
    ob = link(dst.objects[0]); ob.location = (0, 0, 0)
    me = ob.data
    fs = np.zeros(len(me.polygons), int); me.attributes['.sculpt_face_set'].data.foreach_get('value', fs)
    sets = {}
    for p, k in zip(me.polygons, fs): sets.setdefault(int(k), set()).update(p.vertices)
    # source: fingers -Z, thumb +X, palm +Y  ->  fingers +X, thumb +Y, palm +Z, which mirrors it
    A = np.array([[0, 0, -1], [1, 0, 0], [0, 1, 0.]])
    P = verts(ob) @ A.T
    set_verts(ob, P)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for m in list(ob.modifiers): ob.modifiers.remove(m)
    return ob, P, sets


def joints(P, sets):
    J = {}
    ring = lambda a, b: P[list(sets[a] & sets[b])].mean(0)
    for d, (a, b, c) in DIGITS.items():
        j0, j1, j2 = ring(PALM, a), ring(a, b), ring(b, c)
        tipv = P[list(sets[c])]; ax = unit(j2 - j1); tip = j2 + ax * ((tipv - j2) @ ax).max() * .9
        if d == 'thumb': j0 = j0 + unit(j0 - j1) * .025 + V(0, -.004, -.004)
        else: j0 = j0 + unit(j0 - j1) * .012 + V(0, 0, -.002)
        J[d] = [j0, j1, j2, tip]
    return J


def rig(ob, J):
    arm = bpy.data.armatures.new('rig'); ao = link(bpy.data.objects.new('rig', arm))
    select(ao); bpy.ops.object.mode_set(mode='EDIT')
    root = arm.edit_bones.new('palm'); root.head = (0, 0, 0); root.tail = (.09, 0, 0); root.align_roll(Vector((0, 0, 1)))
    fore = arm.edit_bones.new('fore'); fore.head = (0, 0, 0); fore.tail = (-.07, 0, 0); fore.align_roll(Vector((0, 0, 1)))
    for d, js in J.items():
        par = root
        for i in range(3):
            b = arm.edit_bones.new(f'{d}{i}'); b.head, b.tail = Vector(js[i]), Vector(js[i + 1]); b.parent = par; b.use_connect = i > 0
            b.align_roll(Vector((0, 0, 1)) if d != 'thumb' else Vector((.3, -.7, .65))); par = b
    bpy.ops.object.mode_set(mode='OBJECT')
    select(ao, ob); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for m in ob.modifiers:
        if m.type == 'ARMATURE': m.use_deform_preserve_volume = True
    return ao


def pose(ao):
    for d in DIGITS:
        p = POSE[d]
        for i in range(3):
            pb = ao.pose.bones[f'{d}{i}']; pb.rotation_mode = 'ZXY'
            # +X rotation lifts the tip toward the bone's +Z, the palm side
            pb.rotation_euler = (math.radians(p['curl'][i]), math.radians(p.get('twist', 0)) if i == 0 else 0, math.radians(p['splay']) if i == 0 else 0)
    bpy.context.view_layer.update()


def case_sdf(P):
    """Distance outside the watch case, in watch units."""
    r = np.hypot(P[:, 0], P[:, 1]); z = P[:, 2]
    back = -.40 + (BACK + .40) * (1 - np.clip(r / 1.02, 0, 1) ** 2.2)
    back = np.where(r > 1.02, -.40 + (r - 1.02) * 1.0, back)
    dr = r - CASE; dz = np.maximum(back - z, z - .13)
    return np.where((dr > 0) & (dz > 0), np.hypot(dr, dz), np.maximum(dr, dz))


def neighbours(ob):
    e = np.empty(len(ob.data.edges) * 2, np.int32); ob.data.edges.foreach_get('vertices', e); return e.reshape(-1, 2)


def relax(x, E, n, it=4):
    cnt = np.bincount(E.ravel(), minlength=n)[:, None] + 1e-9
    for _ in range(it):
        s = np.zeros_like(x); np.add.at(s, E[:, 0], x[E[:, 1]]); np.add.at(s, E[:, 1], x[E[:, 0]]); x = .5 * x + .5 * s / cnt
    return x


def proxy():
    """A stand-in for the watch, to shade the hand and to judge the fit."""
    m = Mesh()
    t = np.linspace(0, 1, 10)
    m.lathe([*np.c_[1.02 * t, -.40 + (BACK + .40) * (1 - t ** 2.2)], (CASE, -.25), (CASE, -.1), (1.1, .12), (0, .12)], 64, axis='z')
    with m.at(chain(move(0, 0, MID), rot('z', CROWN - PI / 2))): m.lathe([(.2, 1.1), (.16, 1.5), (.25, 1.55), (.25, 1.7), (0, 1.74)], 24)
    with m.at(chain(rot('z', CROWN), move(-CASE - .015, 0, .07), rot('y', -LID_OPEN), move(CASE + .015, 0, -.07))):
        m.lathe([(0, .35), (1.1, .08), (1.14, .1), *np.c_[1.1 * t, .15 + .26 * (1 - t ** 2.4)][::-1]], 48, axis='z')
    return m.obj('proxy', mats=(material('silver', (.8, .8, .78), 1, .3),))


def main():
    reset()
    ob, P, sets = load()
    J = joints(P, sets)
    lab = np.zeros((len(P), 3))
    for i, d in enumerate(DIGITS):
        for k, s in enumerate(DIGITS[d]):
            for v in sets[s] - sets[PALM]: lab[v, 0] = (i + 1) / 5; lab[v, 1] = (k + 1) / 3
    for v in sets[NAILS]: lab[v, 2] = 1
    for i, d in enumerate(DIGITS):
        for v in sets[DIGITS[d][2]] & sets[NAILS]: lab[v, 0] = (i + 1) / 5; lab[v, 1] = 1
    ob.data.update(); nrm = np.array([v.normal[:] for v in ob.data.vertices])
    set_attr(ob, 'rest', P); set_attr(ob, 'lab', lab); set_attr(ob, 'rn', nrm)
    fat = relax(((lab[:, :1] > 0) & (lab[:, :1] < .9)).astype(float), neighbours(ob), len(P), 2)
    set_verts(ob, P + nrm * fat * POSE['plump'])
    ao = rig(ob, J)
    pose(ao)
    posed = {d: [np.array(ao.pose.bones[f'{d}{i}'].head) for i in range(3)] + [np.array(ao.pose.bones[f'{d}2'].tail)] for d in DIGITS}
    subsurf(ob, 2)
    Q = verts(ob)

    # lay the watch on the hand
    c = J['middle'][0] + V(POSE['at'][0], POSE['at'][1], 0)
    T = chain(rot('z', math.radians(POSE['turn'])), rot('x', math.radians(POSE['tilt'][0])), rot('y', math.radians(POSE['tilt'][1])))[:3, :3]
    W = (Q - c) @ T.T * SCALE
    near = np.hypot(W[:, 0], W[:, 1]) < .9
    shift = np.percentile(W[near, 2], 98) - BACK - POSE['sink']
    W[:, 2] -= shift
    to_w = lambda p: (np.array(p) - c) @ T.T * SCALE - V(0, 0, shift)
    # flesh gives way under the case
    E = neighbours(ob); D = np.zeros_like(W)
    for _ in range(6):
        X = W + D; d = case_sdf(X); r = np.hypot(X[:, 0], X[:, 1]) + 1e-6
        push = np.maximum(.03 - d, 0); side = (X[:, 2] > -.28) & (r > .95)
        step = np.zeros_like(W); step[:, 2] = -push
        step[side] = np.c_[X[side, 0] / r[side] * push[side], X[side, 1] / r[side] * push[side], np.zeros(side.sum())]
        D = relax(D + step, E, len(W), 3) + step * .5
    W = W + D
    set_verts(ob, W)
    for p in ob.data.polygons: p.use_smooth = True
    print('hand bounds', W.min(0).round(2), W.max(0).round(2))
    px = proxy()
    ob.data.materials.clear(); ob.data.materials.append(material('skin', (.6, .4, .3), 0, .5))

    if 'preview' in sys.argv:
        preview(f'{WORK}/hand_prev.png', (.5, .3, 13), (.3, 0, 0), 60, (800, 450), 12)
        if 'only' in sys.argv: return

    N = 1024
    out = {}
    # fit the UVs to the square
    uvl = ob.data.uv_layers[0].data; uv = np.empty(len(uvl) * 2, np.float32); uvl.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    lo, hi = uv.min(0), uv.max(0); uv = (uv - lo) / (hi - lo).max() * .98 + .01; uvl.foreach_set('uv', uv.ravel())
    out['ao'] = bake(ob, 'AO', N, 64, dist=1.6, margin=0)
    px.hide_render = True
    out['ao2'] = bake(ob, 'AO', N, 32, dist=.5, margin=0)[..., 0]
    out['rest'], out['mask'] = bake_vec(ob, attr_socket('rest'), N)
    out['lab'] = bake_vec(ob, attr_socket('lab'), N)[0]; out['rn'] = bake_vec(ob, attr_socket('rn'), N)[0]
    out['pos'] = bake_vec(ob, geo_socket('Position'), N)[0]; out['nrm'] = bake_vec(ob, geo_socket('Normal'), N)[0]
    # thickness: how soon a ray inward leaves the flesh
    e = extract(ob)
    out.update(p=e['p'], n=e['n'], uv=e['uv'], t=e['t'])
    tree = bvh([ob])
    th = np.ones(len(e['p']))
    for i, (p, n) in enumerate(zip(e['p'].tolist(), e['n'].tolist())):
        o = Vector(p) - Vector(n) * .02; h = tree.ray_cast(o, -Vector(n), 2.)[3]; th[i] = (h if h is not None else 2.) / 2
    out['th'] = th
    low = decimate(copy(ob, 'low'), 4000); l = extract(low)
    out.update({'p~': l['p'], 'n~': l['n'], 'uv~': l['uv'], 't~': l['t']})
    out['J'] = np.array([J[d] for d in DIGITS]); out['PJ'] = np.array([[to_w(p) for p in posed[d]] for d in DIGITS])
    out['wrist'] = np.array([to_w((0, 0, 0)), to_w((-.07, 0, 0))])
    np.savez(f'{WORK}/hand.npz', **out)
    print('hand', len(e['t']), 'tris; low', len(l['t']))


main()
