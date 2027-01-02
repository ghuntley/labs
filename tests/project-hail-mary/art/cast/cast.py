# Blender: import Rocketbox avatars and clips, reduce the rig, curl fingers,
# keep a curated set of FACS shapes and write compact runtime files.
# Adapted from tests/electric-sheep/art/cast.py, with heads moved onto other bodies for flight suits.
# blender -b --python cast.py -- <rocketbox root> <out dir> <work dir> [ids...]
import bpy, sys, os, glob, json, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack
from roster import CAST, CLIPS, SHAPES, RELAX

args = sys.argv[sys.argv.index('--') + 1:]
ROOT, OUT, WORK = args[:3]; ONLY = args[3:]
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
for s in 'LR': BONES += [f'{s} Clavicle', f'{s} UpperArm', f'{s} Forearm', f'{s} Hand']
for s in 'LR': BONES += [f'{s} Thigh', f'{s} Calf', f'{s} Foot', f'{s} Toe0']
PARENT = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for s in 'LR':
    PARENT.update({f'{s} Clavicle': 'Spine2', f'{s} UpperArm': f'{s} Clavicle', f'{s} Forearm': f'{s} UpperArm', f'{s} Hand': f'{s} Forearm',
                   f'{s} Thigh': 'Pelvis', f'{s} Calf': f'{s} Thigh', f'{s} Foot': f'{s} Calf', f'{s} Toe0': f'{s} Foot'})
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # blender -> three
def cv(p): return np.asarray(p) @ C.T
def quat(m):  # rotation matrix in blender space -> three quaternion xyzw
    r = np.array(m.to_3x3().normalized()) if hasattr(m, 'to_3x3') else m
    q = Matrix((C @ r @ C.T).tolist()).to_quaternion()
    return [q.x, q.y, q.z, q.w]

def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def clipfile(n): return glob.glob(f'{ROOT}/Assets/Animations/*/{n}.max.fbx')[0]

def fingers(arm):
    """Finger rotations relative to the hand, from the current frame."""
    W = arm.matrix_world; out = {}
    for pb in arm.pose.bones:
        if 'Finger' in pb.name:
            h = arm.pose.bones[f'Bip01 {pb.name[6]} Hand']
            out[pb.name] = ((W @ h.matrix).to_3x3().normalized().inverted() @ (W @ pb.matrix).to_3x3().normalized())
    return out

def export_clips():
    pk = Pack(bones=BONES, clips={}); allq = []; allp = []; off = 0; fing = {}
    for sex in 'fm':
        for name, (src, start, length, fps, loop) in CLIPS.items():
            arm = load(clipfile(f'{sex}_{src[sex] if isinstance(src, dict) else src}'))
            act = arm.animation_data.action; f0, f1 = [int(x) for x in act.frame_range]
            a = f0 + start; b = min(f1, a + length) if length else f1
            n = max(2, round((b - a) / 30 * fps))
            frames = [a + (b - a) * i / n for i in range(n + 1)]
            Q = np.zeros((n + 1, len(BONES), 4)); P = np.zeros((n + 1, 3))
            for i, fr in enumerate(frames):
                bpy.context.scene.frame_set(int(fr), subframe=fr - int(fr))
                W = arm.matrix_world
                if i == 0 and name == 'idle': fing[sex] = {k: [list(r) for r in v] for k, v in fingers(arm).items()}
                for j, bn in enumerate(BONES):
                    Q[i, j] = quat(W @ arm.pose.bones['Bip01 ' + bn].matrix)
                    if i and np.dot(Q[i, j], Q[i - 1, j]) < 0: Q[i, j] *= -1
                P[i] = cv(np.array(W @ arm.pose.bones['Bip01 Pelvis'].head))
            speed = 0
            if name.startswith('walk'):
                d = P[-1] - P[0]; speed = float(np.hypot(d[0], d[2]) / ((b - a) / 30))
                t = np.linspace(0, 1, n + 1)[:, None]; P = P - t * d * [1, 0, 1]
                P[:, [0, 2]] -= P[:, [0, 2]].mean(0)
            if loop:  # spread the seam error over the clip
                for j in range(len(BONES)):
                    q0 = Quaternion((Q[0, j, 3], *Q[0, j, :3])); q1 = Quaternion((Q[-1, j, 3], *Q[-1, j, :3]))
                    err = q0 @ q1.inverted()
                    for i in range(n + 1):
                        e = Quaternion().slerp(err, i / n) @ Quaternion((Q[i, j, 3], *Q[i, j, :3]))
                        Q[i, j] = [e.x, e.y, e.z, e.w]
                P -= np.linspace(0, 1, n + 1)[:, None] * (P[-1] - P[0])
            keep = n if loop else n + 1
            pk.meta['clips'][f'{sex}_{name}'] = dict(off=off, n=keep, dur=(b - a) / 30, speed=speed, once=0 if loop else 1)
            allq.append(Q[:keep]); allp.append(P[:keep]); off += keep
            print('clip', sex, name, n, speed, P[0])
    pk.add('q', np.round(np.concatenate(allq) * 32767), '<i2')
    pk.add('p', np.concatenate(allp), '<f4')
    pk.save(f'{OUT}/clips.bin')
    json.dump(fing, open(f'{WORK}/fingers.json', 'w'))

def vnormals(P, T):
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)

def export_char(cid, spec, fing):
    d = glob.glob(f'{ROOT}/Assets/Avatars/*/{spec["src"]}')[0]
    arm = load(glob.glob(f'{d}/Export/*_facial.fbx')[0])
    o = next(o for o in bpy.data.objects if o.type == 'MESH')
    me = o.data; n = len(me.vertices); M = np.array(o.matrix_world); W = arm.matrix_world
    def co(k):
        a = np.empty(n * 3, np.float32); k.data.foreach_get('co', a); return a.reshape(-1, 3).astype(float) @ M[:3, :3].T + M[:3, 3]
    kb = me.shape_keys.key_blocks; base = co(kb[0])
    # relax the rest face: lips together, lids a touch lower
    relax = sum(w * (co(kb[s]) - base) for s, w in RELAX.items())
    sex = 'f' if 'Female' in spec['src'] else 'm'
    gname = {g.index: g.name for g in o.vertex_groups}
    bones = arm.data.bones
    def bpos(nm): return np.array(W @ bones['Bip01 ' + nm].head_local)
    def brot(nm): return np.array((W @ bones[nm].matrix_local).to_3x3().normalized())

    # curl fingers into the bind pose
    fm = {}
    for s in 'LR':
        H = f'Bip01 {s} Hand'; Rh = brot(H); ph = bpos(f'{s} Hand'); fm[H] = (np.eye(3), ph, ph)
        for b in bones[H].children_recursive:
            if b.name not in fing[sex]: continue
            Rp, p0, p1 = fm[b.parent.name]
            r0 = np.array(W @ b.head_local); r1 = p1 + Rp @ (r0 - p0)
            D = (Rh @ np.array(fing[sex][b.name])) @ brot(b.name).T
            fm[b.name] = (D, r0, r1)
    def owner(nm):
        b = bones.get(nm)
        while b is not None:
            k = b.name[6:]
            if k in PARENT: return BONES.index(k)
            b = b.parent
        return 0
    own = {i: owner(nm) for i, nm in gname.items()}
    Wt = np.zeros((n, len(BONES))); eye = np.zeros(n); P = base.copy()
    for v in me.vertices:
        acc = np.zeros(3); tot = 0
        for g in v.groups:
            nm = gname[g.group]; w = g.weight
            if w <= 0: continue
            Wt[v.index, own[g.group]] += w; tot += w
            if nm in ('Bip01 LEye', 'Bip01 REye') and w > 0.9: eye[v.index] = 1 if nm[6] == 'L' else -1
            if nm in fm: D, r0, r1 = fm[nm]; acc += w * (D @ (base[v.index] - r0) + r1)
            else: acc += w * base[v.index]
        if tot > 0: P[v.index] = acc / tot; Wt[v.index] /= tot
        else: Wt[v.index, 0] = 1

    relax[eye != 0] = 0; P = P + relax
    me.calc_loop_triangles()
    mats = [m.name for m in me.materials]; prefix = mats[0].split('_')[0]
    kind = []
    for m in mats:
        k = m.split('_', 1)[1]
        kind.append({'body': 'body', 'head': 'head', 'opacity': 'hair', 'glasses': 'glass'}.get(k, 'extra' if k.startswith('equ') else 'drop'))
    uv = me.uv_layers[0].data
    groups = {'body': [], 'head': [], 'hair': [], 'extra': []}
    allT = []
    for t in me.loop_triangles:
        k = kind[t.material_index]
        if k in ('drop', 'glass'): continue
        if all(eye[v] != 0 for v in t.vertices):
            continue
        groups[k].append((tuple(t.vertices), tuple(uv[l].uv[:] for l in t.loops)))
        if k != 'hair': allT.append(tuple(t.vertices))
    if spec.get('clear') and groups['hair']:
        # drop whole hair cards that hang across the eyes
        par = {}
        def f(v):
            while par.setdefault(v, v) != v: par[v] = par[par[v]]; v = par[v]
            return v
        for t, _ in groups['hair']: par[f(t[0])] = f(t[1]); par[f(t[1])] = f(t[2])
        e = bpos('LEye'); bad = set()
        for v in list(par):
            c = base[v]
            if abs(c[0]) < e[0] + 0.015 and e[2] - 0.03 < c[2] < e[2] + 0.012 and c[1] < e[1] - 0.024: bad.add(f(v))
        groups['hair'] = [g for g in groups['hair'] if f(g[0][0]) not in bad]
    allT = np.array(allT); hairT = np.array([t for t, _ in groups['hair']] or np.zeros((0, 3), int))
    def normals(X):
        N = vnormals(X, allT)
        if len(hairT):
            H = vnormals(X, hairT); z = np.linalg.norm(N, axis=1) < 0.5; N[z] = H[z]
        return N
    N0 = normals(P)

    # split vertices on uv seams
    key = {}; src = []; uvs = []; idx = []; parts = []
    for k, tris in groups.items():
        if not tris: continue
        st = len(idx)
        for vs, us in tris:
            for v, u in zip(vs, us):
                kk = (k, v, round(u[0], 5), round(u[1], 5))
                if kk not in key: key[kk] = len(src); src.append(v); uvs.append(u)
                idx.append(key[kk])
        parts.append([k, st, len(idx) - st])
    src = np.array(src); uvs = np.array(uvs)
    back = {}
    for i, v in enumerate(src): back.setdefault(v, []).append(i)

    # eyes
    eyes = []
    for sgn, nm in ((1, 'LEye'), (-1, 'REye')):
        c = bpos(nm); e = base[eye == sgn]
        r = float(np.linalg.norm(e - c, axis=1).mean())
        eyes.append([*cv(c).round(5).tolist(), round(r, 5)])

    # per-vertex masks: blush, skin-ish ao placeholder, mouth interior
    def blob(nm, rad, off=(0, 0, 0)):
        c = bpos(nm) + off; return np.exp(-((np.linalg.norm(base - c, axis=1) / rad) ** 2))
    blush = np.maximum.reduce([blob('LCheek', 0.03, (0, -0.005, -0.004)), blob('RCheek', 0.03, (0, -0.005, -0.004)),
                               0.6 * blob('MNose', 0.025), 0.35 * blob('MMiddleEyebrow', 0.04, (0, 0, 0.02))])
    blush *= (base[:, 1] < bpos('Head')[1] - 0.02)
    # ambient occlusion by ray casting against the mesh
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([Vector(p) for p in P], allT.tolist())
    rng = np.random.default_rng(1); dirs = rng.normal(size=(48, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    ao = np.ones(n)
    for v in np.unique(allT):
        nn = N0[v]; o_ = Vector(P[v] + nn * 0.002); occ = 0; tot = 0
        for dd in dirs[:24]:
            c = dd @ nn
            if c < 0: dd = -dd; c = -c
            hit = bvh.ray_cast(o_, Vector(dd), 0.12)
            tot += c
            if hit[0] is not None: occ += c * (1 - hit[3] / 0.12)
        ao[v] = 1 - occ / max(tot, 1e-6)

    # shapes
    mi, md, mn, shapes = [], [], [], []
    for name, mix in SHAPES.items():
        D = np.zeros_like(base)
        for s, w in mix.items():
            if s in kb: D += w * (co(kb[s]) - base)
        D[eye != 0] = 0
        if name == 'blink': D -= sum(w * (co(kb[s]) - base) for s, w in RELAX.items() if 'Lid' in s) * (eye == 0)[:, None]
        if name in ('aa', 'oh', 'ee', 'jaw', 'ff', 'oo', 'ss', 'ch', 'dd'): D -= sum(w * (co(kb[s]) - base) for s, w in RELAX.items() if 'Lid' not in s)
        mag = np.linalg.norm(D, axis=1); D[mag > 0.04] = 0
        moved = np.where(np.linalg.norm(D, axis=1) > 0.00025)[0]
        N1 = normals(P + D) - N0; st = len(mi)
        for v in moved:
            for i in back.get(v, []): mi.append(i); md.append(cv(D[v])); mn.append(cv(N1[v]))
        shapes.append([name, st, len(mi) - st])

    X = cv(P[src]); lo, hi = X.min(0), X.max(0)
    order = np.argsort(-Wt[src], axis=1)[:, :4]; w4 = np.take_along_axis(Wt[src], order, 1); w4 /= w4.sum(1, keepdims=True)
    rest = [[*cv(bpos(b)).round(5).tolist(), *[round(x, 5) for x in quat(brot('Bip01 ' + b))]] for b in BONES]
    lm = {k: cv(bpos(b)).round(4).tolist() for k, b in dict(cheekL='LCheek', cheekR='RCheek', nose='MNose', mouth='MBottomLip', brow='MMiddleEyebrow', chin='LMasseter').items()}
    pk = Pack(sex=sex, lo=lo.tolist(), hi=hi.tolist(), parts=parts, shapes=shapes, rest=rest, eyes=eyes, lm=lm,
              parent=[BONES.index(PARENT[b]) if PARENT[b] else -1 for b in BONES], bones=BONES)
    pk.add('idx', idx, '<u2')
    pk.add('pos', np.round((X - lo) / (hi - lo) * 65535), '<u2')
    pk.add('nrm', np.round(cv(N0[src]) * 127), 'i1')
    pk.add('uv', np.round(np.clip(uvs, 0, 1) * 65535), '<u2')
    pk.add('bi', order, 'u1'); pk.add('bw', np.round(w4 * 255), 'u1')
    pk.add('mask', np.round(np.stack([blush[src], ao[src]], 1) * 255), 'u1')
    pk.add('mi', mi, '<u2'); pk.add('md', np.round(np.array(md) * 400000), '<i2')  # 2.5 micron units
    pk.add('mn', np.round(np.clip(np.array(mn), -1, 1) * 127), 'i1')
    rec = dict(meta={k: v for k, v in pk.meta.items() if k != 'bufs'}, X=X, N=cv(N0[src]), uv=uvs, bi=order, bw=w4, mask=np.stack([blush[src], ao[src]], 1),
               idx=np.array(idx), mi=np.array(mi), md=np.array(md), mn=np.array(mn))
    import pickle; pickle.dump(rec, open(f'{WORK}/{cid}.pkl', 'wb'))
    size = len(src)
    # data for the texture pass
    np.savez(f'{WORK}/{cid}.npz', P=P, T=allT, head=np.array([t for t, _ in groups['head']]), headuv=np.array([u for _, u in groups['head']]),
             body=np.array([t for t, _ in groups['body']]), bodyuv=np.array([u for _, u in groups['body']]),
             hair=hairT, hairuv=np.array([u for _, u in groups['hair']]), W=Wt, eyeL=bpos('LEye'), nose=bpos('MNose'), mouth=bpos('MBottomLip'),
             brow=bpos('MMiddleEyebrow'), jaw=bpos('MJaw'), corner=bpos('LMouthCorner'), headp=bpos('Head'))
    json.dump(dict(dir=f'{d}/Textures', prefix=prefix, parts=[p[0] for p in parts]), open(f'{WORK}/{cid}.json', 'w'))
    print('char', cid, len(src), len(idx) // 3, len(mi), size)

if not ONLY or 'clips' in ONLY or not os.path.exists(f'{WORK}/fingers.json'): export_clips()
fing = json.load(open(f'{WORK}/fingers.json'))
todo = []
for cid in ONLY or CAST:
    if cid == 'clips': continue
    spec = CAST.get(cid) or dict(src=cid)
    if 'body' in spec:
        for s_ in (spec['src'], spec['body']):
            if s_ not in todo and not os.path.exists(f'{WORK}/{s_}.pkl'): todo.append(s_)
    else: todo.append(cid)
for cid in todo: export_char(cid, CAST.get(cid) or dict(src=cid), fing)
