# Four-legged animals on one shared rig, driven procedurally by js/gfx/beasts.js.
#   blender -b --python tests/red-rising/art/beasts.py -- <cache dir>
#   python3 tests/red-rising/art/beasts.py <cache dir>      (textures)
import sys, os, glob, json, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, GAME

# name: (source, scale, coat)
BEASTS = {
    'horse': ('Horse_Brown_Saddle_01', 1.0, None),
    'horse2': ('Horse_LightBrown_Saddle_01', 1.0, None),
    'quietus': ('Horse_Brown_Saddle_01', 1.05, 'pale'),
    'wolf': ('Dog_GermanShepard_01', 1.25, 'grey'),
    'bear': (None, 1.0, None),
    'goat': ('Goat_White_01', 1.0, None),
    'sheep': ('Sheep_White_01', 1.0, None),
}
BONES = ['body', 'chest', 'neck', 'head', 'tail', 'tail2'] + [f'{l}{k}' for l in ('fl', 'fr', 'bl', 'br') for k in range(3)]
PAR = [-1, 0, 1, 2, 0, 4, 1, 6, 7, 1, 9, 10, 0, 12, 13, 0, 15, 16]
SRC = {'body': 'Pelvis', 'chest': 'Spine2', 'neck': 'Neck1', 'head': 'Head', 'tail': 'Tail', 'tail2': 'Tail2'}
for l, s in (('fl', 'L'), ('fr', 'R')): SRC.update({l + '0': f'{s} UpperArm', l + '1': f'{s} Forearm', l + '2': f'{s} Hand'})
for l, s in (('bl', 'L'), ('br', 'R')): SRC.update({l + '0': f'{s} Thigh', l + '1': f'{s} Calf', l + '2': f'{s} Foot'})


def target(n):
    n = n.split(' ', 1)[1] if ' ' in n else n
    m = re.match(r'([LR]) (.*)', n)
    if m:
        s = 'l' if m[1] == 'L' else 'r'; k = m[2]
        if k.startswith('Clavicle'): return 'chest'
        if k.startswith('UpperArm'): return f'f{s}0'
        if k.startswith('Forearm'): return f'f{s}1'
        if k.startswith(('Hand', 'Finger')): return f'f{s}2'
        if k.startswith('Thigh'): return f'b{s}0'
        if k.startswith('Calf'): return f'b{s}1'
        if k.startswith(('Foot', 'Toe')): return f'b{s}2'
        return None
    if n in ('Pelvis', 'Spine', 'Spine1'): return 'body'
    if n in ('Spine2', 'Spine3', 'Neck'): return 'chest'
    if n.startswith('Neck'): return 'neck'
    if n in ('Tail', 'Tail1'): return 'tail'
    if n.startswith('Tail'): return 'tail2'
    if n == 'Head' or n.startswith(('Ear', 'Xtra', 'Jaw', 'Ponytail')): return 'head'
    return None


def conv(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def rotx(a):
    c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def export(cache, name):
    import bpy
    src, scale, _ = BEASTS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{cache}/rb/{src}/{src}.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = {b.name.split(' ', 1)[-1]: b for b in arm.data.bones}
    def tgt(b):
        while b is not None:
            t = target(b.name)
            if t: return BONES.index(t)
            b = b.parent
        return 0
    find = lambda n: next(bones[k] for k in (SRC[n], SRC[n].rstrip('12'), SRC[n].rstrip('0123456789') + '1', SRC[n].rstrip('0123456789'), 'Spine1', 'Spine') if k in bones)
    J = np.array([conv(np.array(arm.matrix_world @ find(n).head_local)) for n in BONES])
    P, N, UV, W, M = [], [], [], [], []
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world); nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        gi = [tgt(arm.data.bones.get(g.name)) for g in o.vertex_groups]
        w = np.zeros((nv, len(BONES)))
        for v in me.vertices:
            for g in v.groups: w[v.index, gi[g.group]] += g.weight
        w /= w.sum(1, keepdims=True) + 1e-9
        nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ mw[:3, :3].T
        reins = np.array(['reins' in (m.name if m else '') for m in me.materials])[tm]
        P.append(conv(co[tv])); N.append(conv(cn[tl])); UV.append(uv[tl]); W.append(w[tv]); M.append(np.repeat(reins, 3))
    P, N, UV, W, M = map(np.concatenate, (P, N, UV, W, M))
    B = {b: i for i, b in enumerate(BONES)}
    if 'Horse' in src:
        # the bind pose holds the tail straight out; let it hang
        for b, a in (('tail', -1.0), ('tail2', -.35)):
            i = B[b]; kids = [k for k in range(len(BONES)) if k == i or PAR[k] == i]
            R = rotx(a); w = W[:, kids].sum(1, keepdims=True); c = J[i].copy()
            P = P * (1 - w) + ((P - c) @ R.T + c) * w; N = N * (1 - w) + (N @ R.T) * w
            for k in kids[1:]: J[k] = (J[k] - c) @ R.T + c
        UV = np.where(M[:, None], np.stack([UV[:, 0] * .5, (1 - UV[:, 1]) * .1 + .9], 1), np.stack([UV[:, 0], (1 - UV[:, 1]) * .9], 1))
        UV = np.stack([UV[:, 0], 1 - UV[:, 1]], 1)
    P = P * scale; J = J * scale
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    mid = J[0, 2] + (J[1, 2] - J[0, 2]) * .75
    back = P[(np.abs(P[:, 2] - mid) < .1 * scale) & (np.abs(P[:, 0]) < .1 * scale)][:, 1].max()
    save(name, P, N, UV, W, J, [0, float(back), float(mid)])


def save(name, P, N, UV, W, J, seat):
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = (w * 255).round().astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    sc = float(np.abs(P).max()) + .01
    rec = np.zeros(len(P), [('p', '<i2', 3), ('n', 'i1', 3), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])
    rec['p'] = (P / sc * 32767).round(); rec['n'] = (N * 127).round(); rec['uv'] = (np.clip(UV, 0, 1) * 65535).round(); rec['j'] = idx; rec['w'] = w8
    _, first, inv = np.unique(rec.view(f'V{rec.itemsize}'), return_index=True, return_inverse=True)
    v = rec[first]; pk = Pack()
    meta = {'bones': BONES, 'par': PAR, 'J': J.round(4).ravel().tolist(), 'sc': sc, 'seat': [round(c, 3) for c in seat], 'h': round(float(P[:, 1].max()), 3),
            'p': pk.add(v['p']), 'n': pk.add(v['n']), 'uv': pk.add(v['uv']), 'j': pk.add(v['j']), 'w': pk.add(v['w']), 'i': pk.add(inv.ravel(), '<u2')}
    pk.save(f'{GAME}/assets/beast/{name}.bin', meta)
    print('BEAST', name, len(v), meta['seat'], meta['h'], flush=True)




def bear():
    """The bloodback, sculpted from metaballs in Blender and skinned by distance to each bone."""
    import bpy
    from mathutils import Vector, noise
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # model space here: y up, z forward
    J = {'body': (0, 1.35, -.8), 'chest': (0, 1.45, .5), 'neck': (0, 1.45, 1.0), 'head': (0, 1.4, 1.35), 'tail': (0, 1.4, -1.35), 'tail2': (0, 1.3, -1.5)}
    for l, s in (('l', 1), ('r', -1)):
        J.update({f'f{l}0': (s * .45, 1.3, .7), f'f{l}1': (s * .5, .75, .6), f'f{l}2': (s * .5, .3, .7), f'b{l}0': (s * .45, 1.25, -.85), f'b{l}1': (s * .5, .75, -.6), f'b{l}2': (s * .5, .3, -.9)})
    mb = bpy.data.metaballs.new('bear'); mb.resolution = .06; mb.threshold = .6
    ob = bpy.data.objects.new('bear', mb); bpy.context.collection.objects.link(ob)
    def ball(p, r, s=(1, 1, 1)):
        e = mb.elements.new(); e.type = 'ELLIPSOID'; e.co = (p[0], -p[2], p[1]); e.radius = r * 1.7; e.size_x, e.size_y, e.size_z = s[0], s[2], s[1]
    def limb(a, b, r0, r1, n=5):
        for i in range(n): t = i / (n - 1); ball([a[k] + (b[k] - a[k]) * t for k in range(3)], r0 + (r1 - r0) * t)
    ball((0, 1.35, -.8), .55, (1, 1, 1.1)); ball((0, 1.3, -.1), .55, (1, .95, 1.3)); ball((0, 1.45, .6), .62, (1.05, 1.05, 1)); ball((0, 1.85, .55), .35)
    limb((0, 1.5, .9), (0, 1.42, 1.35), .42, .34, 3); ball((0, 1.42, 1.5), .34, (1.1, .95, 1)); limb((0, 1.33, 1.7), (0, 1.28, 2.05), .2, .13, 3)
    ball((0, 1.4, -1.4), .1)
    for l, s in (('l', 1), ('r', -1)):
        ball((s * .25, 1.72, 1.4), .1)
        for f in 'fb':
            a, b, c = (J[f'{f}{l}{k}'] for k in range(3))
            limb(a, b, .3, .22, 4); limb(b, c, .21, .18, 4); ball((c[0], .14, c[2] + .1), .2, (1, .6, 1.3))
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    o2 = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o2)
    d = o2.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 4000 / max(1, len(me.polygons)))
    me = o2.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    V = conv(np.array([v.co[:] for v in me.vertices])); VN = conv(np.array([v.normal[:] for v in me.vertices]))
    V = V + VN * np.array([noise.noise(Vector(p * 3)) * .04 for p in V])[:, None]
    V[:, 1] = np.maximum(V[:, 1], 0)
    T = np.array([t.vertices[:] for t in me.loop_triangles])
    Jm = np.array([J[b] for b in BONES], float)
    end = {'body': 'chest', 'chest': 'neck', 'neck': 'head', 'tail': 'tail2'}
    D = []
    for i, b in enumerate(BONES):
        a = Jm[i]
        if b in end: e = Jm[BONES.index(end[b])]
        elif b == 'head': e = a + [0, -.1, .6]
        elif b == 'tail2': e = a + [0, -.05, -.05]
        elif b[2] == '2': e = a + [0, -.2, .15]
        else: e = Jm[i + 1]
        if b == 'body': a = a + [0, 0, -.4]
        ab = e - a; t = np.clip((V - a) @ ab / (ab @ ab), 0, 1)
        D.append(np.linalg.norm(V - a - t[:, None] * ab, axis=1) * (.6 if i < 4 else 1.3 if i < 6 else 1))
    D = np.array(D).T; W = np.exp(-((D - D.min(1, keepdims=True)) / .07)); W /= W.sum(1, keepdims=True)
    # coat: u runs tail to nose, v from the spine down to the belly
    uv = np.stack([(V[:, 2] + 1.7) / 4, 1 - np.clip((2.2 - V[:, 1]) / 2.2 * .8 + np.abs(V[:, 0]) * .25, 0, 1)], 1)
    t = T.ravel(); save('bear', V[t], VN[t], uv[t], W[t], Jm, [0, 2.0, 0])


def texture(cache, name):
    from PIL import Image
    src, _, coat = BEASTS[name]
    out = f'{GAME}/assets/beast/{name}.webp'
    save_img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out, quality=80)
    if name == 'bear':
        from scipy import ndimage
        r = np.random.default_rng(3); S = 512
        f = ndimage.gaussian_filter(r.standard_normal((S, S)), (5, 1.2), mode='wrap'); f /= f.std()
        g = ndimage.gaussian_filter(r.standard_normal((S, S)), 20, mode='wrap'); g /= g.std()
        v, u = np.mgrid[0:S, 0:S] / S
        a = np.ones((S, S, 3)) * [.82, .8, .76] * (1 + f[..., None] * .08 + g[..., None] * .06)
        stripe = np.clip(1 - (v - .14 + g * .02 + f * .01) / .06, 0, 1)[..., None] * (u < .75)[..., None]
        a = a * (1 - stripe) + np.array([.5, .06, .05]) * (1 + f[..., None] * .15) * stripe
        return save_img(a * np.where(u > .94, .2, 1)[..., None])
    files = sorted(glob.glob(f'{cache}/rb/{src}/*color*'))
    load = lambda f, size: np.asarray(Image.open(f).convert('RGB').resize(size, Image.LANCZOS)) / 255
    a = load([f for f in files if 'reins' not in f][0], (1024, 922) if 'Horse' in src else (512, 512))
    L = a @ [.3, .59, .11]; L = L[..., None]
    if coat == 'pale': a = np.clip(L * 1.6 + .3, 0, 1) * np.array([1, .97, .93])
    if coat == 'grey': a = np.clip(L * 1.1 + .12, 0, 1) * np.array([.95, .97, 1.02])
    if 'Horse' in src: a = np.concatenate([a, load([f for f in files if 'reins' in f][0], (1024, 102))])
    save_img(a)


if __name__ == '__main__':
    if '--' in sys.argv:
        for n in BEASTS: bear() if n == 'bear' else export(sys.argv[sys.argv.index('--') + 1], n)
    else:
        for n in BEASTS: texture(sys.argv[1], n)
