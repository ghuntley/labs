# Posed MakeHuman (CC0) figures for the Blender sets.
import os, glob, math, re
import numpy as np
import bpy
from mathutils import Matrix, Vector
import mh

_B = None
def base():
    global _B
    if _B is None:
        b = mh.Base(); names = list(b.rig); W = np.zeros((len(b.v), len(names)), np.float32)
        for k, lst in b.weights.items():
            if lst: a = np.array(lst); W[a[:, 0].astype(int), names.index(k)] = a[:, 1]
        s = W.sum(1, keepdims=True); W[s[:, 0] == 0, names.index('Root')] = 1; W /= W.sum(1, keepdims=True)
        _B = (b, names, W)
    return _B

def norm(v): return v / (np.linalg.norm(v) + 1e-9)
def swing(a, b):
    a, b = norm(np.asarray(a, float)), norm(np.asarray(b, float)); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def rx(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

# Directions in MakeHuman space: x = figure's left, y = up, z = forward.
def pose_dirs(kind, var=0.):
    d = {}
    for s, g in (('l', 1), ('r', -1)):
        d['upperarm_' + s] = (g * .16, -1, .02); d['lowerarm_' + s] = (g * .08, -1, .25); d['hand_' + s] = (g * .02, -1, .25)
        d['thigh_' + s] = (g * .06, -1, 0); d['calf_' + s] = (g * .03, -1, -.04)
    rot = {}
    if kind == 'sit':
        for s, g in (('l', 1), ('r', -1)):
            d['thigh_' + s] = (g * .1, -.08, 1); d['calf_' + s] = (g * .05, -1, .12)
            d['upperarm_' + s] = (g * .22, -1, .15); d['lowerarm_' + s] = (-g * .25, -.25, 1); d['hand_' + s] = (-g * .4, -.3, 1)
        rot['spine_02'] = rx(6); rot['head'] = rx(8)
    elif kind == 'desk':
        d = pose_dirs('sit')[0]
        for s, g in (('l', 1), ('r', -1)): d['upperarm_' + s] = (g * .2, -1, .45); d['lowerarm_' + s] = (-g * .35, .05, 1); d['hand_' + s] = (-g * .3, -.1, 1)
    elif kind == 'clasp':
        for s, g in (('l', 1), ('r', -1)): d['upperarm_' + s] = (g * .2, -1, -.25); d['lowerarm_' + s] = (-g * .8, -.5, -.3); d['hand_' + s] = (-g, -.3, 0)
    elif kind == 'gesture':
        d['upperarm_r'] = (-.35, -1, .35); d['lowerarm_r'] = (-.3, .1, 1); d['hand_r'] = (-.3, .2, 1)
    elif kind == 'raise':
        for s, g in (('l', 1), ('r', -1)): d['upperarm_' + s] = (g * .8, .5, .3); d['lowerarm_' + s] = (g * .5, 1, .3); d['hand_' + s] = (g * .4, 1, .2)
    elif kind == 'walk':
        d['thigh_l'] = (.05, -1, .35); d['calf_l'] = (.03, -1, .05); d['thigh_r'] = (-.05, -1, -.25); d['calf_r'] = (-.03, -1, -.5)
        d['upperarm_l'] = (.15, -1, -.25); d['lowerarm_l'] = (.1, -1, 0); d['upperarm_r'] = (-.15, -1, .25); d['lowerarm_r'] = (-.05, -1, .6)
    elif kind == 'lean':
        rot['spine_02'] = rx(14)
        for s, g in (('l', 1), ('r', -1)): d['upperarm_' + s] = (g * .25, -1, .6); d['lowerarm_' + s] = (-g * .4, -.1, 1)
    if var: rot['head'] = rot.get('head', np.eye(3)) @ ry(var)
    return d, rot

def mhmat(path):
    out = {}
    for l in open(path, errors='ignore'):
        t = l.split()
        if len(t) >= 2 and t[0].endswith('Texture'): out[t[0]] = os.path.join(os.path.dirname(path), t[1])
    return out

def deleted(path):
    txt = open(path, errors='ignore').read()
    if 'delete_verts' not in txt: return set()
    t = txt.split('delete_verts')[1].split(); s = set(); i = 0
    while i < len(t):
        if i + 2 < len(t) and t[i + 1] == '-': s.update(range(int(t[i]), int(t[i + 2]) + 1)); i += 3
        else:
            if t[i].isdigit(): s.add(int(t[i]))
            i += 1
    return s

_M = {}
def material(key, tex, kind, tint=None):
    k = (key, kind, tint)
    if k in _M:
        try: _M[k].name; return _M[k]
        except ReferenceError: pass
    m = bpy.data.materials.new(key); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex['diffuseTexture'], check_existing=True)
    out = t.outputs[0]
    if tint and kind == 'cloth':
        p.inputs['Base Color'].default_value = (*tint, 1); p.inputs['Sheen Weight'].default_value = .1; p.inputs['Roughness'].default_value = .75
        _M[k] = m; return m
    if tint:
        bw = nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(out, bw.inputs[0])
        cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
        e[0].color = (tint[0] * .15, tint[1] * .15, tint[2] * .15, 1); e[1].position = .35 if kind == 'hair' else .6; e[1].color = (*tint, 1)
        nt.links.new(bw.outputs[0], cr.inputs[0]); out = cr.outputs[0]
    nt.links.new(out, p.inputs['Base Color'])
    if kind in ('hair', 'eye'): nt.links.new(t.outputs[1], p.inputs['Alpha'])
    p.inputs['Roughness'].default_value = {'skin': .45, 'hair': .5, 'eye': .1, 'cloth': .8}[kind]
    if kind == 'skin':
        p.inputs['Subsurface Weight'].default_value = .15; p.inputs['Subsurface Scale'].default_value = .01
    if kind == 'hair': p.inputs['Specular IOR Level'].default_value = .25
    if 'normalmapTexture' in tex and os.path.exists(tex['normalmapTexture']):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(tex['normalmapTexture'], check_existing=True); n.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], p.inputs['Normal'])
    _M[k] = m; return m

def mesh(name, V, F, UV, m):
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F)
    if UV is not None:
        uv = me.uv_layers.new(); uv.data.foreach_set('uv', np.asarray(UV, np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def person(loc=(0, 0, 0), rz_=0., pose='stand', sex='male', age='middleage', race='caucasian', build='average', muscle='average',
           hair='short02', hair_col=None, cloth='male_elegantsuit01', cloth_col=None, eye='brown', shape=None, override=None, scale=1., look=0., robe=None, brow='eyebrow001'):
    b, names, W = base()
    spec = {}
    mixw = {'young': {'young': 1}, 'middleage': {'young': .5, 'old': .5}, 'old': {'old': 1}}[age]
    for a, w in mixw.items():
        spec[f'macrodetails/{race}-{sex}-{a}'] = w
        if build != 'average' or muscle != 'average': spec[f'macrodetails/universal-{sex}-{a}-{muscle}muscle-{build}weight'] = w * .8
    spec.update(shape or {})
    v = b.shape(spec)
    J = {n: b.joint(v, b.rig[n]['head']['cube_name']) for n in names}
    def tail(n):
        t = b.rig[n]['tail']; return b.joint(v, t['cube_name']) if 'cube_name' in t else v[t['vertex_indices']].mean(0)
    dirs, rots = pose_dirs(pose, look)
    Rw, Pw = {}, {}
    def solve(n):
        if n in Rw: return
        par = b.rig[n]['parent']
        if not par: Rw[n] = np.eye(3); Pw[n] = J[n].copy(); return
        solve(par)
        Pw[n] = Pw[par] + Rw[par] @ (J[n] - J[par])
        R0 = Rw[par]
        if n in dirs: R0 = swing(R0 @ (tail(n) - J[n]), dirs[n]) @ R0
        if n.startswith('foot') and pose in ('sit', 'desk'): R0 = np.eye(3)
        if n in rots: R0 = R0 @ rots[n]
        Rw[n] = R0
    for n in names: solve(n)
    A = np.stack([Rw[n] for n in names]); S = np.stack([J[n] for n in names]); D = np.stack([Pw[n] for n in names])
    off = D - np.einsum('bij,bj->bi', A, S)
    def skin(P, Wt): return np.einsum('vij,vj->vi', np.einsum('vb,bij->vij', Wt, A), P) + Wt @ off

    ground = J['Root'][1]
    lift = 0.
    if pose in ('sit', 'desk'): lift = (Pw['pelvis'][1] - ground) * .1 - .55  # seat height ~0.47
    def conv(P): return np.stack([P[:, 0], -P[:, 2], P[:, 1] - ground], 1) * .1 - [0, 0, lift]

    parts = []  # (name, V, faces, uvs, mat)
    hide = set()
    def proxy(folder, kind, tint=None, texover=None):
        f = glob.glob(f'{mh.SYS}/{folder}/*.mhclo')[0]; p = mh.read_proxy(f)
        P = skin(mh.fit_proxy(p, v), np.einsum('vk,vkb->vb', p['w'], W[p['refs']]))
        hide.update(deleted(f))
        _, vt, faces, _ = p['obj']
        m = override or material(folder, texover or mhmat(glob.glob(f'{mh.SYS}/{folder}/*.mhmat')[0]), kind, tint)
        parts.append((folder, conv(P), faces, vt, m))
    if cloth: proxy('clothes/' + cloth, 'cloth', cloth_col); proxy('clothes/shoes01', 'cloth', (.05, .04, .04))
    if hair and not override: proxy('hair/' + hair, 'hair', hair_col)
    if not override:
        proxy('eyebrows/' + brow, 'hair', hair_col)
        proxy('eyes/high-poly', 'eye', None, {'diffuseTexture': f'{mh.SYS}/eyes/materials/{eye}_eye.png'})
    body = [f for f in b.faces_of('body') if not all(c[0] in hide for c in f)]
    sm = override or material('skin' + age + race + sex, mhmat(glob.glob(f'{mh.SYS}/skins/{age}_{race}_{sex}/*.mhmat')[0]), 'skin')
    parts.insert(0, ('body', conv(skin(v, W)), body, b.vt, sm))
    T = Matrix.Translation(loc) @ Matrix.Rotation(rz_, 4, 'Z') @ Matrix.Scale(scale, 4)
    objs = []
    for name, V, faces, vt, m in parts:
        used = sorted({c[0] for f in faces for c in f}); ix = {u: i for i, u in enumerate(used)}
        o = mesh(name, V[used], [[ix[c[0]] for c in f] for f in faces], [vt[c[1]] for f in faces for c in f], m)
        o.matrix_world = T; objs.append(o)
    if robe is not None:
        # a long mantle hung from the shoulders
        sh = conv(np.array([Pw['upperarm_l'], Pw['neck_01'], Pw['pelvis']]))
        top, wdt = sh[0, 2] + .06, abs(sh[0, 0]) + .07
        seated = pose in ('sit', 'desk')
        rows = [(wdt * .4, .1, top + .04, .01), (wdt * 1.1, .17, top - .02, .01), (wdt * 1.25, .21, top - .2, 0)]
        rows += [(wdt * 1.1, .2, .62, -.02), (wdt * 1.15, .36, .55, -.2), (wdt * 1.2, .2, .4, -.36), (wdt * 1.3, .2, .05, -.4)] if seated else \
                [(wdt * 1.3, .23, 1.0, 0), (wdt * 1.35, .27, .5, 0), (wdt * 1.55, .33, .02, .02)]
        n = 40; V = []; F = []
        for ri, (w, d, z, yo) in enumerate(rows):
            for k in range(n):
                a = k / n * 2 * math.pi; fold = 1 + .05 * math.sin(a * 9 + ri * .3) * ri / len(rows) * 1.5
                V.append((w * math.cos(a) * fold, yo + .02 + d * math.sin(a) * fold, z))
        for ri in range(len(rows) - 1):
            for k in range(n): F.append((ri * n + k, ri * n + (k + 1) % n, (ri + 1) * n + (k + 1) % n, (ri + 1) * n + k))
        o = mesh('robe', np.array(V), F, None, robe); o.matrix_world = T
        sd = o.modifiers.new('s', 'SUBSURF'); sd.levels = sd.render_levels = 2; objs.append(o)
    return objs

def crowd(n, area, avoid=None, cols=((.2, .2, .25), (.35, .1, .08), (.5, .45, .4), (.1, .12, .2), (.25, .3, .25)), poses=('stand', 'walk', 'clasp', 'gesture'), face=None, z=0., robe=0., seed=1, protos=8):
    """Scatters linked copies of a few prototype figures."""
    import random
    r = random.Random(seed); P = []
    for i in range(protos):
        sex = r.choice(['male', 'male', 'female']); col = cols[i % len(cols)]
        rm = None
        if r.random() < robe:
            rm = bpy.data.materials.new('robe'); rm.use_nodes = True; b = rm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .8; b.inputs['Sheen Weight'].default_value = .1
        objs = person((0, 0, 0), 0, 'clasp' if rm else r.choice(poses), sex, r.choice(['young', 'middleage', 'old']), r.choice(['caucasian', 'african', 'asian']),
                      hair=r.choice(['short01', 'short02', 'short04'] if sex == 'male' else ['bob01', 'ponytail01']), hair_col=r.choice([(.1, .07, .05), (.3, .2, .1), (.6, .6, .6)]),
                      cloth=r.choice(['male_casualsuit01', 'male_casualsuit05', 'male_worksuit01'] if sex == 'male' else ['female_casualsuit01', 'female_elegantsuit01']), cloth_col=col, robe=rm)
        P.append(objs)
        for o in objs: o.hide_render = True
    k = 0
    while k < n:
        x, y = r.uniform(area[0], area[1]), r.uniform(area[2], area[3])
        if avoid and avoid(x, y): continue
        a = r.uniform(0, 6.28) if face is None else math.atan2(face[0] - x, -(face[1] - y)) + r.uniform(-.3, .3)
        T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Scale(r.uniform(.93, 1.07), 4)
        for o in r.choice(P):
            c = o.copy(); c.hide_render = False; c.matrix_world = T; bpy.context.scene.collection.objects.link(c)
        k += 1
