# python3 figures.py <assets dir>
# The people of the close sets (js/gfx/figures.js), from CC0 MakeHuman bodies, clothes and hair.
# Writes figures.bin (each figure in a few poses that share their vertices) and one atlas for all of them:
#   figures_c.webp  base colour, alpha for hair
#   figures_n.webp  R, G tangent normal; B occlusion
# Geometry is reduced and its occlusion baked in Blender, which this script calls on itself.
import sys, os, math, glob, json, struct, zlib, subprocess, pickle, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import mh

try:
    import bpy
    from mathutils import Vector, kdtree
    from mathutils.bvhtree import BVHTree
except ImportError:
    bpy = None

SKIN, CLOTH, HAIR, EYE, SHOE, MARKED = range(6)
pi = math.pi


def norm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)
def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def rot(axis, ang):
    x, y, z = norm(axis); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
def rx(d): return rot((1, 0, 0), math.radians(d))
def ry(d): return rot((0, 1, 0), math.radians(d))
def rz(d): return rot((0, 0, 1), math.radians(d))
def basis(a, b):
    a = norm(a); b = norm(b - a * (a @ b)); return np.stack([a, b, np.cross(a, b)], 1)


def normals(V, T):
    N = np.zeros_like(V); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], f)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


def deleted(path):
    txt = open(path, errors='ignore').read()
    if 'delete_verts' not in txt: return set()
    t = txt.split('delete_verts')[1].split(); s = set(); i = 0
    while i < len(t):
        if i + 2 < len(t) and t[i + 1] == '-': s.update(int(x) for x in range(int(t[i]), int(t[i + 2]) + 1)); i += 3
        else:
            if t[i].isdigit(): s.add(int(t[i]))
            i += 1
    return s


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


def reduce(V, F, UV, ratio, keep=None):
    """Triangulate and thin a mesh, keeping its texture seams. Returns V, T (vertex ids), TU (uv per corner)."""
    used = sorted({i for f in F for i in f}); ix = {u: i for i, u in enumerate(used)}
    me = bpy.data.meshes.new('p'); me.from_pydata(V[used].tolist(), [], [[ix[i] for i in f] for f in F])
    me.uv_layers.new().data.foreach_set('uv', np.asarray([uv for f in UV for uv in f], np.float32).ravel())
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o)
    if ratio < 1:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
        if keep is not None:
            g = o.vertex_groups.new(name='k')
            for j, u in enumerate(used): g.add([j], float(1 - keep[u]), 'REPLACE')
            d.vertex_group = 'k'; d.vertex_group_factor = 4
    else: o.modifiers.new('t', 'TRIANGULATE')
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = ev.to_mesh()
    V2 = np.zeros(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', V2)
    T = np.zeros(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', T)
    TU = np.zeros(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', TU)
    ev.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return V2.reshape(-1, 3).astype(float), T.reshape(-1, 3), TU.reshape(-1, 3, 2).astype(float)


def carry(src, dst, *arrays):
    """Carry per-vertex values from one mesh onto a thinned copy of it."""
    kd = kdtree.KDTree(len(src))
    for i, v in enumerate(src): kd.insert(v, i)
    kd.balance()
    I = np.zeros((len(dst), 4), int); K = np.zeros((len(dst), 4))
    for i, v in enumerate(dst):
        for j, (_, k, d) in enumerate(kd.find_n(v, 4)): I[i, j] = k; K[i, j] = 1 / (d + .01) ** 2
    K /= K.sum(1, keepdims=True)
    return [np.einsum('vk,vk...->v...', K, a[I]) for a in arrays]


FINGERS = ('index', 'middle', 'ring', 'pinky', 'thumb')
def arm(s, upper=False): return ([f'upperarm_{s}'] if upper else []) + [f'lowerarm_{s}', f'hand_{s}'] + [f'{f}_0{i}_{s}' for f in FINGERS for i in (1, 2, 3)]
def hand(s): return arm(s)[1:]


class Figure:
    def __init__(s, name, age='middleage', race='caucasian', build='average', muscle='average', shape=None, face=None):
        s.name, s.race = name, race
        s.b, s.names, s.W = base()
        spec = {}
        for a, w in {'young': {'young': 1}, 'middleage': {'young': .5, 'old': .5}, 'old': {'old': 1}}[age].items():
            spec[f'macrodetails/{race}-male-{a}'] = w
            if build != 'average' or muscle != 'average': spec[f'macrodetails/universal-male-{a}-{muscle}muscle-{build}weight'] = w * .8
        spec.update(shape or {})
        s.v = s.b.shape(spec)
        s.J = {n: s.b.joint(s.v, s.b.rig[n]['head']['cube_name']) for n in s.names}
        s.parts = []; s.hide = set(); s.face = face or {}
        s.skin = glob.glob(f'{mh.SYS}/skins/{age}_{race}_male/*.png')[0]

    def ix(s, n): return s.names.index(n)
    def weight(s, bones): return s.W[:, [s.ix(n) for n in bones]].sum(1)
    def tail(s, n):
        t = s.b.rig[n]['tail']; return s.b.joint(s.v, t['cube_name']) if 'cube_name' in t else s.v[t['vertex_indices']].mean(0)
    def shaped(s, face):
        """The body wearing an expression."""
        v = s.v.copy()
        for k, w in face.items():
            for n in ([k.replace('*', 'left'), k.replace('*', 'right')] if '*' in k else [k]):
                i, d = mh.target(f'expression/units/{s.race}/{n}'); v[i] += d * w
        return v
    def proxy(s, folder):
        f = glob.glob(f'{mh.SYS}/{folder}/*.mhclo')[0]; p = mh.read_proxy(f); p['file'] = f; p['dir'] = os.path.dirname(f); return p

    def part(s, kind, tile, V, F, vt, W, ratio=1., keep=None, morph=None, **kw):
        UV = [[vt[c[1]] for c in f] for f in F]; Fi = [[c[0] for c in f] for f in F]
        V2, T, TU = reduce(V, Fi, UV, ratio, keep)
        used = np.array(sorted({i for f in Fi for i in f}))
        src = [W[used]] + ([morph[used]] if morph is not None else [])
        got = carry(V[used], V2, *src)
        p = dict(kind=kind, tile=tile, V=V2, T=T, TU=TU, W=got[0], D=got[1] if morph is not None else None, **kw)
        s.parts.append(p); return p

    def wear(s, folder, kind, tile, ratio=1., faces=None, **kw):
        p = s.proxy(folder); P = mh.fit_proxy(p, s.v); W = np.einsum('vk,vkb->vb', p['w'], s.W[p['refs']])
        D = mh.fit_proxy(p, s.shaped(s.face)) - P if s.face else None
        s.hide.update(deleted(p['file']))
        _, vt, F, _ = p['obj']
        if faces: F = [f for f in F if faces(f, vt)]
        return s.part(kind, tile, P, F, vt, W, ratio, morph=D, **kw)

    def body(s, ratio=1., keep=None, drop=(), spare=None):
        F = [f for f in s.b.faces_of('body') if not all(c[0] in s.hide for c in f)]
        if drop:
            d = s.weight(drop); F = [f for f in F if max(d[c[0]] for c in f) < .5]
        if keep:
            k = s.weight(keep); F = [f for f in F if max(k[c[0]] for c in f) > .3]
        D = s.shaped(s.face) - s.v if s.face else None
        return s.part(SKIN, s.name, s.v, F, s.b.vt, s.W, ratio, keep=spare, morph=D)

    def head(s, hair, tile, eyes=False, teeth=False, ratio=1.):
        # the outer shell of the finer eye is clear cornea
        s.wear('eyes/high-poly' if eyes else 'eyes/low-poly', EYE, 'eye', faces=(lambda f, vt: not (vt[f[0][1]][0] > .86 and vt[f[0][1]][1] < .14)) if eyes else None)
        if teeth: s.wear('teeth/teeth_base', EYE, 'teeth', .5)
        if hair:
            p = s.wear('hair/' + hair, HAIR, tile, ratio)
            p['centre'] = s.J['head'] + [0, .5, .3]
            # thin out toward the hairline
            E = np.sort(np.concatenate([p['T'][:, [0, 1]], p['T'][:, [1, 2]], p['T'][:, [2, 0]]]), 1)
            E, cnt = np.unique(E, axis=0, return_counts=True)
            edge = np.zeros(len(p['V'])); edge[E[cnt == 1].ravel()] = 1
            d = np.where(edge > 0, 0., 9.)
            for i in range(4):
                np.minimum.at(d, E[:, 0], d[E[:, 1]] + 1); np.minimum.at(d, E[:, 1], d[E[:, 0]] + 1)
            p['fade'] = np.clip(.25 + d / 3, 0, 1)

    # ---- posing
    def palm(s, side):
        """Rest frame of a hand: along the fingers, and out of the back of the hand."""
        J = s.J; a = norm(J['middle_01_' + side] - J['hand_' + side]); c = J['index_01_' + side] - J['pinky_01_' + side]
        back = norm(np.cross(c, a) if side == 'l' else np.cross(a, c))
        return a, back

    def solve(s, pose):
        d = {}
        for sd, g in (('l', 1), ('r', -1)):
            d.update({'upperarm_' + sd: (g * .16, -1, .02), 'lowerarm_' + sd: (g * .08, -1, .25), 'hand_' + sd: (g * .02, -1, .25), 'thigh_' + sd: (g * .06, -1, 0), 'calf_' + sd: (g * .03, -1, -.04)})
        d.update(pose.get('d', {})); R = dict(pose.get('r', {})); back = pose.get('back', {})
        curl = {'l': 22, 'r': 22, **pose.get('curl', {})}
        Rw, Pw = {}, {}
        def go(n):
            if n in Rw: return
            par = s.b.rig[n]['parent']
            if not par: Rw[n] = np.eye(3); Pw[n] = s.J[n].copy(); return
            go(par); Pw[n] = Pw[par] + Rw[par] @ (s.J[n] - s.J[par]); R0 = Rw[par]
            bone = s.tail(n) - s.J[n]
            if n in d: R0 = swing(R0 @ bone, d[n]) @ R0
            sd = n[-1]
            if n.startswith(('lowerarm_', 'hand_')) and sd in back:
                a, b = s.palm(sd); ax = norm(d[n])
                want = basis(ax, np.asarray(back[sd], float)) @ basis(a, b).T
                if n.startswith('hand_'): R0 = want
                else:
                    # share the twist along the forearm
                    u, w = R0 @ b, want @ b; u = norm(u - ax * (u @ ax)); w = norm(w - ax * (w @ ax))
                    R0 = rot(ax, .6 * math.atan2(np.cross(u, w) @ ax, u @ w)) @ R0
            f = n.split('_')[0]
            if f in FINGERS:
                a, b = s.palm(sd); k = curl[sd] * (.35 if f == 'thumb' else 1) * (1 + .12 * FINGERS.index(f) if f != 'thumb' else 1)
                R0 = R0 @ rot(np.cross(b, bone), math.radians(k))
            if n in R: R0 = R0 @ R[n]
            Rw[n] = R0
        for n in s.names: go(n)
        return Rw, Pw

    def conv(s, P): return np.stack([P[..., 0], P[..., 1] - s.J['Root'][1], P[..., 2]], -1) * .1

    def posed(s, pose):
        Rw, Pw = s.solve(pose)
        A = np.stack([Rw[n] for n in s.names]); S = np.stack([s.J[n] for n in s.names]); D = np.stack([Pw[n] for n in s.names])
        off = D - np.einsum('bij,bj->bi', A, S)
        J = {n: s.conv(Pw[n]) for n in s.names}; J['R'] = Rw
        out = []
        for p in s.parts:
            if 'make' in p: out.append(p['make'](J, pose)); continue
            V = p['V'] if p['D'] is None else p['V'] + p['D'] * pose.get('face', 1.)
            out.append(s.conv(np.einsum('vij,vj->vi', np.einsum('vb,bij->vij', p['W'], A), V) + p['W'] @ off))
        return out, J


# ------------------------------------------------------------------ robes
def sheet(nr, nc, flip=False):
    """A tube of quads with a seam column, so that its texture runs once around."""
    T, TU = [], []
    for i in range(nr - 1):
        for j in range(nc):
            a, b, c, d = i * nc + j, i * nc + (j + 1) % nc, (i + 1) * nc + (j + 1) % nc, (i + 1) * nc + j
            u0, u1, v0, v1 = j / nc, (j + 1) / nc, 1 - i / (nr - 1), 1 - (i + 1) / (nr - 1)
            T += [(a, b, c), (a, c, d)]; TU += [((u0, v0), (u1, v0), (u1, v1)), ((u0, v0), (u1, v1), (u0, v1))]
    T, TU = np.array(T), np.array(TU)
    return (T[:, ::-1], TU[:, ::-1]) if flip else (T, TU)


def robe(fig, tile, wide=1., fine=1.):
    """A gown measured over the body and hung from the shoulders, with loose sleeves."""
    nr, nc = int(34 * fine), int(72 * fine); T, TU = sheet(nr, nc, True)
    rest = fig.conv(fig.v); Jr = {n: fig.conv(fig.J[n]) for n in fig.names}
    body = np.array(sorted({c[0] for f in fig.b.faces_of('body') for c in f}))
    core = body[fig.weight(arm('l', True) + arm('r', True))[body] < .25]
    P = rest[core]
    top = Jr['neck_01'][1] + .01; hem = .035
    ang = np.arange(nc) / nc * 2 * pi + pi  # the seam runs down the back
    dirs = np.stack([np.sin(ang), np.cos(ang)], 1)
    ys = top + (hem - top) * (np.arange(nr) / (nr - 1)) ** 1.25
    cz = np.zeros(nr); rad = np.zeros((nr, nc))
    for i, y in enumerate(ys):
        q = P[np.abs(P[:, 1] - y) < .03]
        if len(q) < 8: q = P[np.argsort(np.abs(P[:, 1] - y))[:40]]
        cz[i] = (q[:, 2].min() + q[:, 2].max()) / 2
    k = np.ones(5) / 5; cz = np.convolve(np.pad(cz, 2, mode='edge'), k, 'valid')
    for i, y in enumerate(ys):
        q = P[np.abs(P[:, 1] - y) < .03]
        rel = np.stack([q[:, 0], q[:, 2] - cz[i]], 1)
        # the reach of the cross-section in each direction
        L = np.linalg.norm(rel, axis=1) + 1e-6; cosang = (rel / L[:, None]) @ dirs.T
        rad[i] = np.where(cosang > .93, L[:, None], 0).max(0) if len(q) else .2
        hull = (rel @ dirs.T).max(0) if len(q) else np.full(nc, .2)
        rad[i] = np.maximum(rad[i], hull * .93)
    sh = Jr['upperarm_l'][1]
    for i, y in enumerate(ys):
        t = (top - y) / (top - hem)
        ease = .008 + .03 * min(1, max(0, (sh - y) / .5))
        flare = max(0, (Jr['pelvis'][1] - y) / Jr['pelvis'][1])
        rad[i] = rad[i] * wide + ease
        if i and y < sh - .05: rad[i] = np.maximum(rad[i], rad[i - 1] * (.995 if y > Jr['pelvis'][1] else 1.0) + .006 * flare)
        if flare > 0: rad[i] = np.maximum(rad[i], (1 / np.sqrt((dirs[:, 0] / (.2 + .13 * flare)) ** 2 + (dirs[:, 1] / (.16 + .12 * flare)) ** 2)) * wide)
    rad[0] *= .97
    for _ in range(6):
        rad = (np.roll(rad, 1, 1) + 2 * rad + np.roll(rad, -1, 1)) / 4
        rad[1:-1] = (rad[:-2] + 2 * rad[1:-1] + rad[2:]) / 4
    # the neckline dips at the throat
    dip = .025 * np.clip(dirs[:, 1], 0, 1) ** 2
    rng = np.random.default_rng(len(fig.name))
    ph = rng.uniform(0, 6, 4)
    fold = np.zeros((nr, nc))
    for i, y in enumerate(ys):
        t = np.clip((sh - .1 - y) / (sh - .1), 0, 1)
        f = np.sin(ang * 9 + ph[0] + t * 1.5) * .55 + np.sin(ang * 14 + ph[1] - t * 2) * .3 + np.sin(ang * 5 + ph[2]) * .4
        fold[i] = f * (.004 + .03 * t ** 1.2)
    # bind the gown to the spine; below the hips it hangs free
    chain = ['neck_01', 'spine_03', 'spine_02', 'spine_01', 'pelvis']
    cy = np.array([Jr[n][1] for n in chain])
    Wb = np.zeros((nr, len(fig.names)), np.float32)
    for i, y in enumerate(ys):
        if y >= cy[0]: Wb[i, fig.ix(chain[0])] = 1
        elif y <= cy[-1]: Wb[i, fig.ix(chain[-1])] = 1
        else:
            j = np.searchsorted(-cy, -y); w = (cy[j - 1] - y) / (cy[j - 1] - cy[j]); Wb[i, fig.ix(chain[j - 1])] = 1 - w; Wb[i, fig.ix(chain[j])] = w
    R0 = rad + fold
    Y = ys[:, None] - dip[None, :] * np.clip(1 - (top - ys[:, None]) / .12, 0, 1)
    V = np.stack([dirs[None, :, 0] * R0, Y, cz[:, None] + dirs[None, :, 1] * R0], -1).reshape(-1, 3)
    # shoulders lift a little with the arms
    Wv = np.repeat(Wb, nc, 0)
    for sd, g in (('l', 1), ('r', -1)):
        near = np.clip(1 - np.linalg.norm(V - Jr['upperarm_' + sd], axis=1) / .2, 0, 1) ** 1.5 * .4
        Wv *= (1 - near)[:, None]; Wv[:, fig.ix('upperarm_' + sd)] = near
    g = fig.J['Root'][1]
    fig.parts.append(dict(kind=CLOTH, tile=tile, V=V * 10 + [0, g, 0], T=T, TU=TU, W=Wv, D=None, shade=(1 + fold / .03 * .25).clip(.6, 1).ravel()))

    for sd in 'lr':
        sr, sc = int(18 * fine), int(28 * fine); S, SU = sheet(sr, sc)
        def sleeve(J, pose, sd=sd, sr=sr, sc=sc):
            a, b, c = J['upperarm_' + sd], J['lowerarm_' + sd], J['hand_' + sd]
            slip = pose.get('slip', 0.) * (1 if sd == 'l' else .6)
            end = 2.12 - .85 * slip
            d1, d2 = norm(b - a), norm(c - b)
            start = a + (J['spine_03'] + [0, .12, 0] - a) * .45
            out = []; e1 = None
            for i in range(sr):
                t = i / (sr - 1); u = end * t
                if u < 1: p = start + (b - start) * u
                else: p = b + (c - b) * (u - 1)
                w = np.clip((u - .75) / .5, 0, 1); d = norm(d1 * (1 - w) + d2 * w)
                # round off the elbow
                if abs(u - 1) < .25:
                    m0, m1 = start + (b - start) * .75, b + (c - b) * .25; q = (u - .75) / .5
                    p = (1 - q) ** 2 * m0 + 2 * q * (1 - q) * b + q * q * m1
                ref = np.array([0, 0, 1.]) if e1 is None else e1
                e1 = norm(np.cross(d, ref)) if e1 is None else norm(ref - d * (ref @ d)); e2 = np.cross(d, e1)
                r = (.05 + .02 * min(1, t * 5) + .045 * t ** 1.6) * wide * (1 + .12 * slip * t)
                r *= 1 + .05 * slip * math.sin(t * 18)
                hang = np.array([0, -1., 0]) - d * -d[1]
                for j in range(sc):
                    q = j / sc * 2 * pi; o = e1 * math.cos(q) + e2 * math.sin(q)
                    rr = r * (1 + (.05 + .08 * t) * math.sin(q * 6 + u * 2.5) + .04 * math.sin(q * 3 + 1))
                    out.append(p + o * rr + hang * .06 * t * t * (.5 + .5 * max(0, -o[1])))
            return np.array(out)
        fig.parts.append(dict(kind=CLOTH, tile=tile + '_s', T=S, TU=SU, make=sleeve))


# ------------------------------------------------------------------ poses
def both(up, low, hnd=None):
    return {**one('l', up, low, hnd), **one('r', up, low, hnd)}
def one(s, up, low, hnd=None):
    g = 1 if s == 'l' else -1; hnd = hnd or low
    return {'upperarm_' + s: (g * up[0], up[1], up[2]), 'lowerarm_' + s: (g * low[0], low[1], low[2]), 'hand_' + s: (g * hnd[0], hnd[1], hnd[2])}
def backs(v): return {'l': v, 'r': (-v[0], v[1], v[2])}
def walk(k=1.): return {'thigh_l': (.05, -1, .35 * k), 'calf_l': (.03, -1, 0), 'thigh_r': (-.05, -1, -.3 * k), 'calf_r': (-.03, -1, -.5 * k)}
HEAD = lambda J: J['head'] + J['R']['head'] @ np.array([0, .05, .07])
HAND = lambda s: (lambda J: J['hand_' + s] * .4 + J['middle_01_' + s] * .6)


def occlusion(V, T, N, reach=.25, rays=24):
    bvh = BVHTree.FromPolygons(V.tolist(), T.tolist())
    i = np.arange(rays) + .5; r = np.sqrt(i / rays); a = i * 2.39996
    H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    out = np.ones(len(V))
    for k in range(len(V)):
        n = N[k]; t = norm(np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0])); b = np.cross(n, t)
        o = Vector(V[k] + n * .002); hit = 0.
        for d in H @ np.stack([t, b, n]):
            h = bvh.ray_cast(o, Vector(d), reach)
            if h[0] is not None: hit += 1 - (h[3] / reach) ** 2
        out[k] = 1 - hit / rays
    return out


def export(store, fig, poses, marks, key=0, mark=None):
    """mark: (side, half width, half height) of a sign on the back of one hand."""
    posed = [fig.posed(p) for p in poses]
    # weld-aware split at texture seams
    src, uv, kind, tris, extra = [], [], [], [], []
    off = 0; offs = []
    allT = []
    for p in fig.parts:
        n = len(posed[0][0][len(offs)]); offs.append(off); allT.append(p['T'] + off); off += n
    Vall = [np.concatenate(o) for o, _ in posed]
    Nall = [np.concatenate([normals(V, p['T']) for V, p in zip(o, fig.parts)]) for o, _ in posed]
    solid = np.concatenate([t for t, p in zip(allT, fig.parts) if p['kind'] != HAIR])
    ao = occlusion(Vall[key], solid, Nall[key])
    ao = .25 + .75 * ao
    fade = np.ones(off)
    for p, o in zip(fig.parts, offs):
        n = len(posed[0][0][offs.index(o)])
        if 'shade' in p: ao[o:o + n] *= p['shade']
        if p['kind'] == HAIR:
            ao[o:o + n] = .85; fade[o:o + n] = p['fade']
            # hair shades as one soft mass
            for (out, J), N in zip(posed, Nall):
                c = J['head'] + J['R']['head'] @ ((p['centre'] - fig.J['head']) * .1)
                r = out[offs.index(o)] - c; r /= np.linalg.norm(r, axis=1, keepdims=True)
                m = N[o:o + n]; m = np.where((m * r).sum(1, keepdims=True) < 0, -m, m)
                m = m * .3 + r * .7; N[o:o + n] = m / np.linalg.norm(m, axis=1, keepdims=True)
    ao *= .7 + .3 * np.clip(Vall[key][:, 1] / .6, 0, 1)
    tat = np.full((off, 2), -9.)
    if mark:
        sd, hw, hh = mark; a, b = fig.palm(sd); p = next(q for q in fig.parts if q['kind'] == SKIN); o = offs[fig.parts.index(p)]
        c = fig.J['hand_' + sd] * .42 + fig.J['middle_01_' + sd] * .58
        up = norm(a - b * (a @ b)); right = np.cross(up, b)
        q = p['V'] - c; on = (p['W'][:, fig.ix('hand_' + sd)] > .5) & (normals(p['V'], p['T']) @ b > .2)
        tat[o:o + len(q)][on] = np.stack([q @ right * .1 / hw, q @ up * .1 / hh], 1)[on]
    tiles = []
    for p, o in zip(fig.parts, offs):
        seen = {}
        for t, tu in zip(p['T'], p['TU']):
            tri = []
            marked = all(tat[o + i, 0] > -9 for i in t)
            for i, (u, v) in zip(t, tu):
                k = (int(i), round(u, 5), round(v, 5), marked)
                if k not in seen:
                    seen[k] = len(src); src.append(o + int(i)); uv.append((u, v)); kind.append(MARKED if marked else p['kind']); tiles.append(p['tile'])
                    extra.append(tat[o + i] if marked else ((fade[o + i] * 8 - 4, 0) if p['kind'] == HAIR else (0, 0)))
                tri.append(seen[k])
            tris.append(tri)
    src = np.array(src)
    meta = []
    for out, J in posed:
        m = {k: [round(float(x), 4) for x in f(J)] for k, f in marks.items()}
        if mark:
            sd = mark[0]; a, b = fig.palm(sd); R = J['R']['hand_' + sd]
            c = J['hand_' + sd] * .42 + J['middle_01_' + sd] * .58 + R @ b * .02
            m['hand'] = [round(float(x), 4) for x in c]; m['out'] = [round(float(x), 4) for x in R @ b]
        meta.append(m)
    store[fig.name] = dict(P=np.array([V[src] for V in Vall], np.float32), N=np.array([N[src] for N in Nall], np.float32), uv=np.array(uv, np.float32),
                           kind=np.array(kind, np.uint8), ao=ao[src].astype(np.float32), tat=np.array(extra, np.float32), T=np.array(tris, np.int32), tiles=tiles, marks=meta, skin=fig.skin,
                           brow=getattr(fig, 'brow', None))
    print('FIGURE', fig.name, len(src), 'verts', len(tris), 'tris', flush=True)


def brows(fig, name='eyebrow009'):
    """Where the brows fall on the skin's texture, to be painted into it."""
    p = fig.proxy('eyebrows/' + name); P = mh.fit_proxy(p, fig.v); _, vt, F, _ = p['obj']
    skin = {}
    for f in fig.b.faces_of('body'):
        for i, t in f:
            if fig.b.vt[t][0] > .64: skin[i] = fig.b.vt[t]
    ids = np.array(list(skin)); S = np.array([skin[i] for i in ids]); Q = fig.v[ids]
    at = []
    for q in P:
        d = np.linalg.norm(Q - q, axis=1); k = np.argsort(d)[:4]; w = 1 / (d[k] + .005) ** 2; at.append((S[k] * w[:, None]).sum(0) / w.sum())
    at = np.array(at); tri = []
    for f in F:
        for i in range(1, len(f) - 1):
            c = [f[0], f[i], f[i + 1]]; tri.append([(at[a], vt[b]) for a, b in c])
    fig.brow = (glob.glob(p['dir'] + '/*.png')[0], np.array(tri))


def regions(fig, part):
    """Triangles of a garment with the part of the body each covers, for recolouring."""
    legs = part['W'][:, [fig.ix(n) for n in fig.names if n.startswith(('thigh', 'calf', 'foot'))]].sum(1)
    arms = part['W'][:, [fig.ix(n) for n in arm('l', True) + arm('r', True)]].sum(1)
    return dict(uv=part['TU'], pos=fig.conv(part['V'][part['T']]), legs=legs[part['T']], arms=arms[part['T']])


SHRIEK = {'mouth-open': .55, 'mouth-retraction': .35, 'eyebrows-*-inner-up': .8, 'eye-*-opened-up': .4}
STERN = {'eyebrows-*-down': .8, 'mouth-compression': .5, 'eye-*-slit': .3}
ALARM = {'eyebrows-*-up': .8, 'eye-*-opened-up': .6, 'mouth-open': .3, 'mouth-retraction': .3}


def build():
    store, cloth = {}, {}
    # Jord Parma: pleading, arms flung up with the sleeves fallen back, then dragged off
    f = Figure('parma', build='min', shape={'head/head-scale-vert-decr': .4, 'cheek/*-cheek-volume-decr': .4}, face=SHRIEK)
    f.body(1., keep=['head', 'neck_01'] + arm('l', True) + arm('r'))
    f.head('short02', 'hair_a', eyes=True, teeth=True); brows(f, 'eyebrow001'); robe(f, 'robe')
    export(store, f, [
        dict(d=both((.3, -.8, .6), (-.5, .3, 1)), r={'spine_02': rx(12), 'head': rx(8)}, face=.6, curl={'l': 35, 'r': 35}),
        dict(d=both((.45, -.6, .7), (.1, .5, 1)), r={'spine_02': rx(4)}, slip=.2, face=.8),
        dict(d={**one('l', (1, .55, .25), (.6, 1, .15), (.55, 1, .05)), **one('r', (.9, .3, .4), (.5, .8, .5))}, back={'l': (.1, .1, 1), 'r': (-.6, .2, .8)},
             r={'spine_02': rx(-8), 'head': rx(-12)}, slip=1., curl={'l': 14, 'r': 30}),
        dict(d=both((.7, -.5, .5), (.5, -.2, 1)), r={'spine_02': rx(16), 'head': rx(14)}, slip=.15, face=.7),
    ], {'face': HEAD}, key=2, mark=('l', .034, .017))

    def spare(f, k=.6): return np.clip(f.weight(['head']) * k, 0, 1)
    # Mallow, drawing and levelling his blaster
    f = Figure('mallow', build='max', muscle='max', shape={'head/head-square': .6}, face=STERN)
    c = f.wear('clothes/male_casualsuit05', CLOTH, 'coat', .7); cloth['coat'] = regions(f, c)
    f.wear('clothes/shoes01', SHOE, 'shoe', .2); f.body(.35, spare=spare(f)); f.head('short02', 'hair_c', ratio=.7); brows(f, 'eyebrow001')
    aim = one('r', (.05, -.05, 1), (-.05, .05, 1)); grip = {'r': 70}
    export(store, f, [
        dict(d=one('r', (.25, -1, -.1), (.1, -1, .3)), curl=grip),
        dict(d=one('r', (.2, -.8, .5), (0, .1, 1)), curl=grip, back={'r': (-1, .2, 0)}),
        dict(d={**aim, **one('l', (.3, -1, .1), (.1, -.8, .6))}, r={'spine_02': ry(-8)}, curl=grip, back={'r': (-1, .2, 0)}),
        dict(d=one('r', (.15, -.6, .8), (0, -.3, 1)), curl=grip, back={'r': (-1, .2, 0)}),
    ], {'gun': lambda J: HAND('r')(J) - J['R']['hand_r'] @ f.palm('r')[1] * .03 + [0, -.01, 0], 'aim': lambda J: HAND('r')(J) - J['R']['hand_r'] @ f.palm('r')[1] * .03 + [0, -.01, 0] + norm(J['hand_r'] - J['lowerarm_r']), 'face': HEAD}, key=2)

    # officers closing in
    f = Figure('officer', race='african', age='young', muscle='max', face=STERN)
    c = f.wear('clothes/male_casualsuit05', CLOTH, 'navy', .55); cloth['navy'] = regions(f, c)
    f.wear('clothes/shoes01', SHOE, 'shoe', .15); f.body(.28, spare=spare(f)); f.head('short02', 'hair_c', ratio=.6); brows(f, 'eyebrow001')
    reach = both((.25, -.4, 1), (-.1, .1, 1))
    chest = c['V'][(np.abs(c['V'][:, 0] - 1.) < .3) & (np.abs(c['V'][:, 1] - (f.J['spine_03'][1] + 1.2)) < .3)][:, 2].max()
    spot = (np.array([1., f.J['spine_03'][1] + 1.2, chest + .08]) - f.J['spine_03']) * .1
    export(store, f, [dict(), dict(d={**one('l', (.3, -.8, .5), (0, 0, 1)), **walk(.7)}), dict(d={**reach, **walk()}, r={'spine_02': rx(10)}, back=backs((.8, .6, 0))),
                      dict(d=both((.3, -.6, .8), (-.2, -.2, 1)), r={'spine_02': rx(6)}, curl={'l': 45, 'r': 45})],
           {'badge': lambda J: J['spine_03'] + J['R']['spine_03'] @ spot}, key=2)

    # Twer, protesting
    f = Figure('twer', race='asian', age='young', face=ALARM)
    c = f.wear('clothes/male_casualsuit03', CLOTH, 'grey', .7); cloth['grey'] = regions(f, c)
    f.wear('clothes/shoes01', SHOE, 'shoe', .15); f.body(.28, spare=spare(f)); f.head('short04', 'hair_b'); brows(f, 'eyebrow001')
    export(store, f, [dict(face=.3), dict(d=one('r', (.35, -1, .35), (.3, .1, 1)), face=.6), dict(d=both((.5, -.5, .8), (.2, .6, 1)), r={'spine_02': rx(-6)}, back=backs((.3, 0, -1)), curl={'l': 8, 'r': 8}),
                      dict(d=both((.2, -1, 0), (-.6, .1, 1)))], {}, key=2)

    # Askonian councillors, seen from across the hall
    f = Figure('elder', age='old', build='max')
    f.body(.3, keep=['head', 'neck_01'] + arm('l') + arm('r'), spare=spare(f, .7)); f.head('short02', 'hair_d', ratio=.5); brows(f); robe(f, 'gown', 1.1, .6)
    export(store, f, [dict(d=both((.25, -1, .2), (-.7, -.1, .7)))], {})
    return store, cloth


# ------------------------------------------------------------------ the atlas
A = 2048
# tile: x, y, w, h in pixels from the top left
TILES = {'parma': (0, 0, 1024, 1024), 'mallow': (1024, 0, 512, 512), 'officer': (1536, 0, 512, 512), 'twer': (1024, 512, 512, 512), 'elder': (1536, 512, 512, 512),
         'coat': (0, 1024, 512, 512), 'navy': (512, 1024, 512, 512), 'grey': (1024, 1024, 512, 512), 'robe': (1536, 1024, 512, 512),
         'gown': (0, 1536, 256, 256), 'robe_s': (256, 1536, 256, 256), 'gown_s': (0, 1792, 256, 256), 'shoe': (256, 1792, 256, 256),
         'hair_a': (512, 1536, 512, 512), 'hair_b': (1024, 1536, 256, 256), 'hair_c': (1280, 1536, 256, 256), 'hair_d': (1024, 1792, 256, 256), 'eye': (1280, 1792, 256, 256), 'teeth': (1536, 1536, 256, 256)}
PAD = 6


def paint(store, cloth, out):
    from PIL import Image, ImageDraw
    from scipy import ndimage
    from noise import spectral, to8, normal_map, ss
    C = np.zeros((A, A, 4), np.float32); C[..., 3] = 1; N = np.zeros((A, A, 3), np.float32); N[...] = (.5, .5, 1)

    def load(path, n, mode='RGB'):
        return np.asarray(Image.open(path).convert(mode).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    def lum(c): return c[..., :3] @ np.array([.3, .59, .11], np.float32)
    def put(tile, c, n=None, ao=None, alpha=None):
        x, y, w, h = TILES[tile]; s = w - 2 * PAD
        def fit(a):
            a = np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((s, s), Image.BILINEAR)) for i in range(a.shape[2])], -1)
            return np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
        k = c.shape[0]
        C[y:y + h, x:x + w] = fit(np.concatenate([c[..., :3], (np.ones((k, k)) if alpha is None else alpha)[..., None]], -1))
        n = np.full((k, k, 2), .5) if n is None else n[..., :2]
        N[y:y + h, x:x + w] = fit(np.concatenate([n, (np.ones((k, k)) if ao is None else ao)[..., None]], -1))
    def bump(l, s, r=3): return normal_map(l - ndimage.gaussian_filter(l, r), s)
    def bleed(c, a):
        """Carry colour out under clear texels, so that edges do not darken."""
        m = (a > .5).astype(np.float32); o = c.copy(); done = m.copy()
        for r in (2, 6, 18, 60):
            w = ndimage.gaussian_filter(m, r); f = np.stack([ndimage.gaussian_filter(c[..., i] * m, r) for i in range(3)], -1) / np.maximum(w, 1e-4)[..., None]
            k = (done < .5) & (w > .02); o[k] = f[k]; done[k] = 1
        o[done < .5] = (c * m[..., None]).sum((0, 1)) / max(m.sum(), 1); return o

    for name, F in store.items():
        n = TILES[name][2]; c = load(F['skin'], n)
        if F['brow']:
            path, tri = F['brow']; src = load(path, 512, 'RGBA')[..., 3]; m = np.zeros((n, n), np.float32)
            for t in tri:
                d = t[:, 0] * [n, -n] + [0, n]; s = t[:, 1] * [512, -512] + [0, 512]
                x0, y0 = np.floor(d.min(0)).astype(int); x1, y1 = np.ceil(d.max(0)).astype(int) + 1
                if x1 - x0 > n / 8 or y1 - y0 > n / 8: continue
                yy, xx = np.mgrid[y0:y1, x0:x1] + .5
                M = np.array([d[1] - d[0], d[2] - d[0]]).T
                if abs(np.linalg.det(M)) < 1e-6: continue
                w = np.einsum('ij,hwj->hwi', np.linalg.inv(M), np.stack([xx - d[0, 0], yy - d[0, 1]], -1))
                ins = (w[..., 0] >= -.02) & (w[..., 1] >= -.02) & (w.sum(-1) <= 1.02)
                q = s[0] + w[..., :1] * (s[1] - s[0]) + w[..., 1:] * (s[2] - s[0])
                v = ndimage.map_coordinates(src, [q[..., 1], q[..., 0]], order=1) * ins
                m[y0:y1, x0:x1] = np.maximum(m[y0:y1, x0:x1], v)
            m = np.clip(ndimage.gaussian_filter(m, n / 1024) * 1.6, 0, .9)[..., None]
            c = c * (1 - m) + np.array([.55, .53, .5] if name == 'elder' else [.13, .09, .07]) * m
        put(name, c, bump(lum(c), 6 if n > 512 else 4, n / 256))

    def dye(tile, folder, top, low, bands=()):
        n = 512; d = f'{mh.SYS}/clothes/{folder}/{folder}_'
        c, nm, ao = load(d + 'diffuse.png', n), load(d + 'normal.png', n), load(d + 'ao.png', n, 'L')
        R = cloth[tile]; l = lum(c)
        # rasterise where each texel lies on the body
        pos = np.zeros((n, n, 3), np.float32); reg = np.zeros((n, n, 2), np.float32); hit = np.zeros((n, n), bool)
        for tu, tp, tl, ta in zip(R['uv'], R['pos'], R['legs'], R['arms']):
            q = tu * [n, -n] + [0, n]; x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, n)
            M = np.array([q[1] - q[0], q[2] - q[0]]).T
            if abs(np.linalg.det(M)) < 1e-6: continue
            yy, xx = np.mgrid[y0:y1, x0:x1] + .5
            w = np.einsum('ij,hwj->hwi', np.linalg.inv(M), np.stack([xx - q[0, 0], yy - q[0, 1]], -1)); w = np.concatenate([1 - w.sum(-1, keepdims=True), w], -1)
            ins = (w > -.15).all(-1)
            val = w @ np.concatenate([tp, tl[:, None], ta[:, None]], 1)
            pos[y0:y1, x0:x1][ins] = val[ins][:, :3]; reg[y0:y1, x0:x1][ins] = val[ins][:, 3:]; hit[y0:y1, x0:x1] |= ins
        idx = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
        pos, reg = pos[tuple(idx)], reg[tuple(idx)]
        denim = ss(.02, .08, c[..., 2] - c[..., 0])
        # keep the folds and lose the print
        m = (hit & (l > .03)).astype(np.float32)
        def blur(v, r, w): return ndimage.gaussian_filter(v * w, r) / np.maximum(ndimage.gaussian_filter(w, r), 1e-3)
        detail = np.ones_like(l)
        for w in (m * (denim > .5), m * (denim <= .5)):
            soft, broad = blur(l, 6, w), blur(l, 40, w)
            detail = np.where(w > 0, np.clip(1 + (soft - broad) * 1.2, .8, 1.2), detail)
        detail = detail[tuple(idx)]
        detail = detail * (1 + spectral(n, 1.5, len(tile), lo=20) * .04)
        col = np.array(top) * (1 - denim[..., None]) + np.array(low) * denim[..., None]
        col = col * detail[..., None]
        for fn, tc in bands:
            k = fn(pos, reg, denim)[..., None]; col = col * (1 - k) + np.array(tc) * detail[..., None] * k
        put(tile, np.clip(col, 0, 1), nm, .35 + .65 * ao)

    band = lambda v, a, b, e=.004: ss(a - e, a + e, v) * (1 - ss(b - e, b + e, v))
    belt = lambda p, r, d: band(p[..., 1], 1.0, 1.06) * (1 - ss(.2, .4, r[..., 1]))
    dye('coat', 'male_casualsuit05', (.36, .27, .19), (.2, .18, .17), bands=[(belt, (.1, .07, .05))])
    dye('navy', 'male_casualsuit05', (.16, .2, .3), (.12, .14, .2), bands=[(belt, (.06, .06, .07)),
        (lambda p, r, d: band(np.abs(p[..., 0]), .25, .27) * ss(.8, .95, r[..., 1]), (.7, .56, .3))])
    dye('grey', 'male_casualsuit03', (.52, .5, .45), (.3, .29, .27), bands=[(belt, (.25, .18, .12))])

    def woven(tile, col, trim, n, hem=.06, front=True, seed=3):
        y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
        folds = spectral(n, 3., seed, lo=3, hi=40, aniso=(1, 5)); fine = spectral(n, 1., seed + 1, lo=60)
        weave = np.sin(x * n * 1.6) * np.sin(y * n * 1.6)
        h = folds * .5 + fine * .04 + weave * .02
        c = np.array(col) * (1 + folds[..., None] * .08 + fine[..., None] * .03)
        k = band(y, 1 - hem - .03, .975, .003)
        k = np.maximum(k, band(y, 1 - hem - .06, 1 - hem - .05, .003))
        if front:
            k = np.maximum(k, band(y, 0, .02, .003))
            k = np.maximum(k, band(np.abs(x - .5), .012, .02, .003) * (y < 1 - hem - .06))
            k = np.maximum(k, band(y, .40, .425, .003))
        pat = .85 + .15 * np.sin((x + y) * n * .8)
        c = c * (1 - k[..., None]) + np.array(trim) * pat[..., None] * k[..., None]
        put(tile, np.clip(c, 0, 1), normal_map(h + k * .6, 5), np.clip(.85 + folds * .1, .6, 1))
    woven('robe', (.5, .06, .06), (.62, .45, .2), 512, .035)
    woven('robe_s', (.5, .06, .06), (.62, .45, .2), 256, .07, False, 5)
    woven('gown', (.42, .36, .3), (.25, .12, .1), 256, .05, True, 7)
    woven('gown_s', (.42, .36, .3), (.25, .12, .1), 256, .1, False, 9)

    d = f'{mh.SYS}/clothes/shoes01/shoes01_'; put('shoe', load(d + 'diffuse.png', 256) * .8, load(d + 'normal.png', 256))
    for tile, h, col in (('hair_a', 'short02', (.2, .14, .1)), ('hair_b', 'short04', (.12, .1, .09)), ('hair_c', 'short02', (.08, .07, .07)), ('hair_d', 'short02', (.7, .68, .65))):
        n = TILES[tile][2]; t = load(f'{mh.SYS}/hair/{h}/{h}_diffuse.png', n, 'RGBA'); a = t[..., 3]
        c = bleed(t[..., :3], a); l = lum(c); l = l / max(l[a > .5].mean(), .02)
        put(tile, np.clip(np.array(col) * np.clip(l, .3, 2.2)[..., None], 0, 1), bump(l * .2, 5, 2), None, a)
    put('eye', load(f'{mh.SYS}/eyes/materials/brown_eye.png', 256) * .9)
    put('teeth', load(f'{mh.SYS}/teeth/teeth_base/teeth.png', 256) * .6, ao=np.full((256, 256), .4))
    Image.fromarray(to8(C), 'RGBA').save(os.path.join(out, 'figures_c.webp'), quality=86, method=6, exact=True)
    Image.fromarray(to8(N), 'RGB').save(os.path.join(out, 'figures_n.webp'), quality=85, method=6)


def save(store, path):
    head, blobs = {}, []; o = 0
    def add(a):
        nonlocal o
        b = np.ascontiguousarray(a).tobytes(); at = o; b += b'\0' * (-len(b) % 4); blobs.append(b); o += len(b); return at
    for name, F in store.items():
        P = F['P']; lo = P.min((0, 1)); ext = np.maximum(P.max((0, 1)) - lo, 1e-6)
        q = np.round((P - lo) / ext * 16383).astype(np.int32)
        dq = np.diff(q, axis=0, prepend=np.zeros_like(q[:1])).astype(np.int16)
        uv = F['uv'].copy()
        for t in set(F['tiles']):
            m = np.array([x == t for x in F['tiles']]); x, y, w, h = TILES[t]
            uv[m, 0] = (x + PAD + np.clip(uv[m, 0], 0, 1) * (w - 2 * PAD)) / A; uv[m, 1] = 1 - (y + PAD + (1 - np.clip(uv[m, 1], 0, 1)) * (h - 2 * PAD)) / A
        tat = np.clip(np.round((F['tat'] / 4 * .5 + .5) * 255), 0, 255)
        attr = np.stack([F['kind'], np.round(F['ao'] * 255), tat[:, 0], tat[:, 1]], 1).astype(np.uint8)
        assert len(uv) < 65536
        head[name] = dict(nv=len(uv), ni=F['T'].size, poses=len(P), q=[float(v) for v in lo] + [float(v) for v in ext], marks=F['marks'],
                          pos=add(dq.transpose(0, 2, 1)), nrm=add(np.round(F['N'] * 127).astype(np.int8).transpose(0, 2, 1)),
                          uv=add(np.round(uv * 65535).astype(np.uint16)), attr=add(attr), idx=add(F['T'].astype(np.uint16)))
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15); data = c.compress(struct.pack('<I', len(h)) + h + b''.join(blobs)) + c.flush()
    open(path, 'wb').write(data); print('EXPORT', path, len(data) // 1024, 'KB')


if __name__ == '__main__':
    if bpy:
        pickle.dump(build(), open(sys.argv[sys.argv.index('--') + 1], 'wb'))
    else:
        out = sys.argv[1]; tmp = os.environ.get('FIG_CACHE') or os.path.join(tempfile.mkdtemp(), 'fig.pkl')
        if not os.path.exists(tmp) or not os.environ.get('FIG_KEEP'):
            subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', os.path.abspath(__file__), '--', tmp], check=True)
        store, cloth = pickle.load(open(tmp, 'rb'))
        paint(store, cloth, out); save(store, os.path.join(out, 'figures.bin'))
