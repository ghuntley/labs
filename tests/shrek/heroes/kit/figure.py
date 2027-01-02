"""Assembly of finished characters: heads on bodies, ears, hair helpers, occlusion, export."""
import math, numpy as np
from sdf import *
from geo import *
from model import Model, GAME
from head import Head, Eye, Mouth, rotv
from face import Face, SHAPES, LITE
from features import *
from body import Body
from garb import *

KEEP = ('col', 'ao', 'mat', 'duv', 'auto', 'sss', 'mask', 'blush', 'slot', 'n', 'uv1', 'baked')


def strip(m, keep=KEEP):
    if 'uv' in m.a and 'duv' not in m.a: m.a['duv'] = m.a['uv']; m.a.setdefault('auto', np.zeros(len(m)))
    m.a = {k: v for k, v in m.a.items() if k in keep}; m.meta = {}
    return m


def merge(ms):
    ms = [strip(m.copy()) for m in ms if m is not None and len(m.f)]
    for m in ms:
        if 'mask' not in m.a and 'blush' in m.a: m.a['mask'] = m.a['blush']
        m.a.pop('blush', None)
        if 'duv' not in m.a: m.a['auto'] = np.ones(len(m))
    return join(ms)


# ------------------------------------------------------------------ occlusion between parts
def occlude(meshes, dist, rays=20, strength=1.0, floor=0.25, occluders=None):
    """Bake ambient occlusion into vertex 'ao' using Blender's ray tracer."""
    try:
        from mathutils.bvhtree import BVHTree
    except ImportError:
        return
    occ = occluders or meshes
    allm = join([Mesh(m.v, m.f) for m in occ])
    bvh = BVHTree.FromPolygons(allm.v.tolist(), allm.f.tolist(), epsilon=0.0)
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays) * 0.95; a = k * 2.39996
    Hs = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    cast = bvh.ray_cast; bias = dist * 0.02
    for m in meshes:
        N = m.n; ref = np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
        T = unit(np.cross(N, ref)); B = np.cross(N, T)
        rot_ = (np.arange(len(m)) * 0.618) % 1 * TAU; c, s = np.cos(rot_)[:, None], np.sin(rot_)[:, None]
        T2 = T * c + B * s; B2 = B * c - T * s
        out = np.ones(len(m)); step = 4000
        for i0 in range(0, len(m), step):
            sl = slice(i0, i0 + step)
            D = (Hs[None, :, :1] * T2[sl, None] + Hs[None, :, 1:2] * B2[sl, None] + Hs[None, :, 2:] * N[sl, None]).tolist()
            O = (m.v[sl] + N[sl] * bias).tolist()
            for i, (o, ds) in enumerate(zip(O, D)):
                acc = 0.0
                for d in ds:
                    h = cast(o, d, dist)
                    if h[0] is not None: acc += 1 - h[3] / dist
                out[i0 + i] = 1 - acc / rays
        out = smooth(out, m.adj(), 1, 0.5)
        val = np.clip(1 - (1 - out) * strength, floor, 1)
        m.a['ao'] = np.minimum(m.get('ao', 1.0), val) if 'ao' in m.a else val


# ------------------------------------------------------------------ head on body
def mount_head(face, at, s=1.0, R=None, neck=None, eye_kw=None, n_eye=24):
    """Move a built face into model space. neck: (y_head, y_neck) heights over which skin passes from head to neck/chest.
    Returns (face mesh, eye mesh, transform fn)."""
    H = face.H; R = np.eye(3) if R is None else R; at = A(at)
    tf = lambda p: (np.asarray(p, float) * s) @ R.T + at
    m = face.mesh()
    ey = eyes(H, n_eye, **{k: v for k, v in (eye_kw or {}).items() if k in ('iris', 'iris2', 'pupil', 'white', 'ring', 'slit', 'size')})
    skin_n = len(H.skin)
    m.tf(R, at, s); ey.tf(R, at, s)
    w = np.ones(len(m))
    if neck is not None:
        w = neck(m.v) if callable(neck) else sstep(neck[1], neck[0], m.v[:, 1])
        # the jaw and everything inside the mouth stay with the head
        jw = np.zeros(len(m)); jw[:skin_n] = np.maximum(H.jw, ((H.skin['feat'] > 0) & (H.skin['ft'] < 1.0)).astype(float))
        jw[skin_n:] = 1
        w = np.maximum(w, np.clip(jw * 1.5, 0, 1))
        w[:skin_n] = smooth(w[:skin_n], H.adj, 4, 0.5)
    m.w = {'head': w, 'neck': (1 - w) * 0.6, 'chest2': (1 - w) * 0.4}
    face.world = tf; face.wscale = s; face.R = R
    face.lids = [[*tf(H.eye.c * [k, 1, 1]), H.eye.r * s * 1.03] for k in (1, -1)]
    return m, ey, tf


def add_head(model, face, at, s=1.0, R=None, neck=None, eye=None, n_eye=24, extra=(), lods=(0.45, 0.18)):
    eye = eye or {}
    m, ey, tf = mount_head(face, at, s, R, neck, eye, n_eye)
    H = face.H
    c = tf(H.eye.c)
    if 'jaw' not in model.J: model.bone('jaw', tf(H.mouth.hinge))
    model.bone('eyeL', c); model.bone('eyeR', c * [-1, 1, 1])
    full = merge([m, *extra])
    model.add(full, 'face', 'face', lods=lods, lids=face.lids)
    model.add(ey, 'eye', 'eyes', lods=(0.5, 0.25))
    model.meta['eye'] = {k: v for k, v in eye.items() if k in ('iris', 'iris2', 'pupil', 'white', 'ring', 'slit', 'glow', 'shade')}
    model.meta['eyeR'] = H.eye.r * s
    return full


# ------------------------------------------------------------------ ears and appendages
def trumpet_ear(base, d, L, r0, r1, col, inner='#8a4a30', n=14, flat=0.8, up=(0, 0, 1), bend=(0, 0, 0)):
    d = unit(d); base = A(base); bend = A(bend)
    t = np.linspace(0, 1, 9)
    C = base - d * L * 0.15 + np.outer(t * L * 1.15, d) + np.outer(t ** 2, bend)
    r = r0 + (r1 - r0) * sstep(0.35, 1.0, t) ** 1.5
    r = r * (1 + 0.5 * (1 - sstep(0, 0.25, t)))
    T, X, Y = frames(C, up)
    # outer wall, rim, inner wall back down
    th = np.arange(n) / n * TAU
    def ring(c, i, rr): return c + np.outer(np.cos(th) * rr, X[i]) + np.outer(np.sin(th) * rr * flat, Y[i])
    rings = [ring(C[i], i, r[i]) for i in range(9)]
    tipc = C[-1]; w = r1 * 0.16
    rings += [ring(tipc + T[-1] * w * 0.8, 8, r1 - w * 0.3), ring(tipc + T[-1] * w * 0.6, 8, r1 - w * 1.1)]
    for j, f in ((7, 0.72), (6, 0.62), (5, 0.5), (4, 0.2)): rings.append(ring(C[j], j, max(r[j] * f, r0 * 0.3) if j > 4 else r0 * 0.25))
    m = grid(np.array(rings), close_u=True, cap1=True)
    fn = m.fnormals()[:n * 2]; cc = m.centers()[:n * 2]
    if (fn * (cc - C[0])).sum() < 0: m.flip()
    m.paint(col, 'skin'); row = np.repeat(np.arange(len(rings)), n); row = np.concatenate([row, [len(rings) - 1]])
    ins = sstep(9.5, 11, row); m.tint(inner, ins * 0.85)
    m.a['ao'] = 1 - 0.6 * sstep(10, 14, row); m.a['sss'] = sstep(3, 8, row) * 0.9; m.a['t'] = np.clip(row / 8, 0, 1)
    return m, C


def leaf_ear(base, d, L, W, col, inner, n=10, rows=10, face=(0, 0, 1), cup=0.5, th=None, point=0.7, bend=(0, 0, 0), mat='skin', prof=None, tip=None):
    """A cupped, pointed or rounded ear (donkey, wolf, elf, human-ish)."""
    d = unit(d); base = A(base); f = unit(A(face) - d * (A(face) @ d)); x = np.cross(d, f); th = th or W * 0.18; bend = A(bend)
    t = np.linspace(0, 1, rows)
    C = base + np.outer(t * L, d) + np.outer(t ** 2, bend)
    wd = W * (prof(t) if prof else (np.sin(np.pi * np.clip(t * 0.92 + 0.08, 0, 1) ** point) ** 0.8 * (0.55 + 0.45 * sstep(0, 0.3, t)) + 0.02))
    wd = np.maximum(wd, W * 0.03)
    a = np.linspace(0, TAU, n, endpoint=False)
    # section: a crescent
    cx, cy = np.cos(a), np.sin(a)
    G = np.zeros((rows, n, 3))
    for i in range(rows):
        sx = cx * wd[i]; sy = cy * th * (1 - 0.6 * t[i]) + cup * wd[i] * (cx ** 2) - cup * wd[i] * 0.4
        G[i] = C[i] + np.outer(sx, x) + np.outer(sy, f)
    m = grid(G, close_u=True, cap1=True)
    # orientation check on the back side
    k = np.argmin(cy); vi = (rows // 2) * n + k
    if m.n[vi] @ f > 0: m.flip()
    m.paint(col, mat)
    front = np.tile(sstep(0.0, 0.6, cy) * (1 - sstep(0.6, 0.95, np.abs(cx))), rows); front = np.concatenate([front, [0]])
    m.tint(inner, front * 0.9 * sstep(0.05, 0.3, m['t']))
    if tip: m.tint(tip, sstep(0.7, 1.0, m['t']))
    m.a['ao'] = 1 - 0.4 * front * (1 - m['t'] * 0.6); m.a['sss'] = np.full(len(m), 0.8) * (0.4 + 0.6 * m['t'])
    return m, C


def human_ear(c, h, col, out=(1, 0, 0.25), n=12):
    """Cupped human ear on the left side, attached at c."""
    o = unit(out); up = unit(A([0, 1, -0.15]) - o * (o @ A([0, 1, -0.15]))); bk = np.cross(up, o)
    if bk[2] > 0: bk = -bk
    a = np.linspace(-0.25 * math.pi, 1.15 * math.pi, n)
    def arc(ry, rz, lift, sh=0.0):
        # helix outline: broad at top, narrow lobe below
        y = np.cos(a) * ry; z = np.sin(a) * rz * (0.75 + 0.25 * np.cos(a)) + sh
        return c + np.outer(y * h, up) + np.outer(z * h, bk) + np.outer((lift + 0.18 * np.sin(a).clip(0)) * h * np.ones(n), o)
    rings = [arc(0.36, 0.16, -0.12), arc(0.47, 0.30, 0.06, 0.06), arc(0.52, 0.34, 0.14, 0.08), arc(0.47, 0.30, 0.19, 0.08), arc(0.36, 0.2, 0.13, 0.07), arc(0.2, 0.1, 0.05, 0.04)]
    G = np.array(rings); m = grid(G)
    ctr = G[-1].mean(0) - o * h * 0.03; k = len(m)
    m = Mesh(np.concatenate([m.v, [ctr]]), np.concatenate([m.f, [[5 * n + i, 5 * n + i + 1, k] for i in range(n - 1)]]))
    probe = 3 * n + n // 2
    fi = np.where((m.f == probe).any(1))[0]
    if (m.fnormals()[fi] @ o).mean() < 0: m.flip()
    m.paint(col, 'skin'); m.a['sss'] = np.full(len(m), 0.7)
    row = np.concatenate([np.repeat(np.arange(6), n), [6]])
    m.tint(hexc(col) * [0.85, 0.62, 0.58], sstep(3.5, 6, row) * 0.7); m.a['ao'] = 1 - 0.4 * sstep(4, 6, row)
    return m


def add_ears(model, ear, C, parent='head', bones=2, up=(0, 0, 0.25), down=(0, -0.3, -0.6), stiff=0.25, name='ear', spring=True, **kw):
    """Rig a left ear mesh on a short chain and mirror it. up/down: euler (x, y, z) for the left ear."""
    idx = np.linspace(0, len(C) - 1, bones + 1).round().astype(int); pts = C[idx]
    out = []; model.meta.setdefault('ears', [])
    for S, k in (('L', 1), ('R', -1)):
        P = pts * [k, 1, 1]
        names = model.chain(name, parent, P, side=S, on=spring, stiff=stiff, drag=0.2, grav=kw.get('grav', 0.1), limit=0.6, hit=False)
        e = ear.copy() if k > 0 else ear.mirror()
        chain_w(e, names, P, root=parent, soft=0.5)
        model.meta['ears'].append(dict(bone=names[0], side=k, up=list(up), down=list(down)))
        out.append(e)
    return join(out)


def lock(path, w, th=None, n=6, up=(0, 0, 1), col='#553322', mat='hair', taper=(0.7, 1.0, 0.05), rows=8, tipcol=None, twist=0.0):
    """A clump of hair along a path."""
    C = resample(spline(A(path), per=6), rows) if len(path) > 2 else np.linspace(A(path[0]), A(path[1]), rows)
    t = np.linspace(0, 1, rows); r = w * np.interp(t, [0, 0.25, 1], taper); r = np.maximum(r, w * 0.03)
    m = sweep(C, r, n, up=up, ry=r * (th if th is not None else 0.5), caps=(True, 0.5), twist=twist)
    m.paint(col, mat)
    if tipcol: m.tint(tipcol, m['t'])
    m.a['ao'] = 0.55 + 0.45 * sstep(0, 0.5, m['t'])
    return m



# ------------------------------------------------------------------ driver
def posed(model, rots=None, drop=0.0):
    """Linear-blend skin the model's parts with {bone: (rx, ry, rz) degrees} for previews."""
    rots = rots or {}
    W = {}
    for b in model.bones:
        p = model.par[b]; Rl = rot(*rots[b]) if b in rots else np.eye(3)
        if p is None: W[b] = (Rl, model.J[b] + [0, drop, 0])
        else:
            Rp, tp = W[p]; W[b] = (Rp @ Rl, tp + Rp @ (model.J[b] - model.J[p]))
    out = []
    for part in model.parts:
        m = part['mesh']; q = Mesh(m.v.copy(), m.f); q.a = {k: v for k, v in m.a.items() if k in ('col', 'ao')}
        if rots and m.w:
            acc = np.zeros_like(m.v); tot = np.zeros(len(m))
            for b, w in m.w.items():
                if b not in W or not np.any(w): continue
                Rb, tb = W[b]; acc += ((m.v - model.J[b]) @ Rb.T + tb) * w[:, None]; tot += w
            q.v = np.where(tot[:, None] > 1e-6, acc / np.maximum(tot, 1e-6)[:, None], m.v)
        out.append(q)
    return out


RELAX = {'armL': (0, 0, -68), 'armR': (0, 0, 68), 'foreL': (0, -15, 0), 'foreR': (0, 15, 0)}


def preview(model, path, size=480, pose=RELAX, views=((0, 5), (35, 8), (90, 5), (180, 8))):
    ms = posed(model, pose if 'armL' in model.J else None)
    V = np.concatenate([m.v for m in ms]); lo, hi = V.min(0), V.max(0); c = (lo + hi) / 2
    ext = max(hi[1] - lo[1], (hi[0] - lo[0]) * 0.9, (hi[2] - lo[2]) * 0.9)
    sheet(path, ms, c, ext * 2.3, views=views, size=size)


def out_file(module, name):
    """Where a model is written; CAST_WIP=1 keeps it in the scratch folder for look development."""
    import os
    return f'{WORK}/wip/{name}' if os.environ.get('CAST_WIP') else f'assets/{module}/{name}'


def run(build, module, name, looks, out=None):
    import sys, time
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    todo = [a for a in args if not a.startswith('-')] or looks
    for lk in todo:
        t = time.time(); M = build(lk)
        fn = f'{name}_{lk}' if name else lk
        if '-p' in args: preview(M, f'/tmp/cast/out/{fn}.png'); print(fn, sum(len(p['mesh'].f) for p in M.parts), 'tris', f'{time.time() - t:.1f}s')
        if '-p' not in args or '-s' in args: M.save(out_file(module, fn) + '.glb')


TESTS = {'neutral': {}, 'open': {'jawOpen': 1}, 'blink': {'blink': 1}, 'smile': {'smile': 1, 'cheek': 1}, 'grin': {'smile': 1, 'cheek': .8, 'jawOpen': .25, 'upperUp': .6, 'lowerDown': .5, 'stretch': .25},
         'sad': {'frown': .8, 'browIn': 1, 'chinUp': .5}, 'angry': {'browDown': 1, 'sneer': .6, 'frown': .6, 'squint': .4, 'upperUp': .35}, 'surprise': {'browUp': 1, 'wide': .8, 'jawOpen': .45, 'funnel': .45},
         'O': {'jawOpen': .5, 'funnel': .85}, 'U': {'jawOpen': .15, 'pucker': .9}, 'E': {'jawOpen': .3, 'stretch': .6, 'smile': .25}, 'roar': {'jawOpen': 1.1, 'upperUp': 1, 'lowerDown': .9, 'stretch': .5, 'sneer': 1, 'browDown': 1}}


def expr(d):
    o = {}
    for k, v in d.items():
        if k + 'L' in SHAPES: o[k + 'L'] = o[k + 'R'] = v
        else: o[k] = v
    return o


def face_sheet(F, path, at, dist, yaw=20, pitch=5, extra=(), names=None, size=320, eye=None):
    m = F.mesh(); ey = eyes(F.H, 20, **(eye or {})); n0 = vnormals(m.v, m.f); ims = []
    y, p = math.radians(yaw), math.radians(pitch); cam = A(at) + dist * A([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
    for k in names or TESTS:
        q = Mesh(m.posed(**expr(TESTS[k])), m.f, col=m['col'], ao=m.get('ao', 1.0)); q.a['n'] = unit(m['n'] + vnormals(q.v, m.f) - n0)
        ims.append(view([q, ey, *extra], cam, at, 30, (size, size)))
    contact(path, ims, 4 if len(ims) <= 12 else 6)


def split_face(M, F, eye, rigid=None, n_eye=24, lods=(0.45, 0.18), extra=()):
    """For creatures skinned in one piece: export the moving face region as its own part and return the rest."""
    H = F.H; skin = H.skin
    hw = np.clip(np.maximum(H.jw * 2, (skin['feat'] > 0).astype(float)), 0, 1)
    if rigid is not None: hw = np.maximum(hw, rigid(skin.v))
    skin.blend('head', smooth(hw, H.adj, 5, 0.5))
    for p in F.parts:
        if not p.w or set(p.w) == {'head'}: p.bind('head')
    fm = merge([F.mesh(), *extra])
    moving = np.zeros(len(fm), bool)
    for d in fm.k.values(): moving |= np.linalg.norm(d, axis=1) > H.size * 2e-4
    moving[len(skin):] = True      # teeth and other attachments always travel with the face
    isf = moving[fm.f].any(1)
    head, body = fm.sub(isf), fm.sub(~isf); body.k = {}
    c = H.eye.c
    if 'jaw' not in M.J: M.bone('jaw', H.mouth.hinge, 'head')
    M.bone('eyeL', c, 'head'); M.bone('eyeR', c * [-1, 1, 1], 'head')
    body.meta['lock'] = True
    M.add(head, 'face', 'face', lods=lods, lock=True, lids=[[*(c * [k, 1, 1]), H.eye.r * 1.03] for k in (1, -1)])
    M.add(eyes(H, n_eye, **{k: v for k, v in eye.items() if k not in ('glow', 'shade')}), 'eye', 'eyes', lods=(0.5, 0.25))
    M.meta['eye'] = eye; M.meta['eyeR'] = H.eye.r
    return body


# ------------------------------------------------------------------ one-call assembly of a dressed biped
def finish(M, B, G, F, at, hs, skin, eye=None, girth=0.2, style=None, headR=None, top=None, hair=(), hands=None, extra=(), neck=None, ao=True, helpers=True, res=1.0, look=None, classes=None, faceR=None, R=None, opts=None, hopts=None, slot=0):
    """Mount face F at `at` (head origin in model space) scaled by hs, and pack body, clothes and head-space `hair`."""
    at = A(at); k = B.k
    body = G.bare() if G is not None else None
    parts = ([body] if body is not None and len(body.f) else []) + [m for m in (G.parts if G is not None else []) if m is not None and len(m.f)]
    if hands is None: hands = B.hand(skin, 'skin', res).both()
    if hands is not False and len(hands.f): parts.append(hands)
    hp = []
    for h in hair:
        if h is None or not len(h.f): continue
        h = h.copy(); h.tf(R, at, hs)
        if not h.w: h.bind('head')
        hp.append(h)
    hj = B.J['head'][1]
    P = getattr(F, 'P', None); seamw = None
    if P is not None and R is None and neck is None and G is not None:
        # flare the head's neck onto the body's surface so the join disappears
        sk = F.H.skin; sc = G.torso_sc(); V = sk.v * hs + at
        y1 = min(hj - 0.01 * k, at[1] + F.sc.L['chin'] * hs - 0.005 * k); y0 = y1 - 0.06 * k
        w = sstep(y1, y0, V[:, 1]) * (1 - np.clip(F.H.jw * 3, 0, 1))
        w = smooth(w, F.H.adj, 3, 0.5); i = w > 0.001
        if i.any():
            c = np.stack([np.zeros(i.sum()), V[i, 1], np.full(i.sum(), B.J['neck'][2])], 1)
            d = unit((V[i] - c) * [1, 0, 1]); r = np.linalg.norm((V[i] - c) * [1, 0, 1], axis=1)
            rb = sc.ray(c, d, 0.3 * k, 1); rb = np.where(rb <= 0, r, rb)
            tgt = np.clip(rb + 0.0015 * k, r * 0.8, r + 0.05 * k) - 0.012 * k * sstep(y0, y0 - 0.02 * k, V[i, 1])
            V[i] = c + d * mix(r, tgt, w[i])[:, None]
            sk.v = (V - at) / hs
            seamw = (w, sc.n(V, 0.01 * k))
            sk.a['ao'] = mix(sk.get('ao', 1.0), 1.0, w)
    opts = {n: [x for x in (v if isinstance(v, (list, tuple)) else [v]) if x is not None and len(x.f)] for n, v in (opts or {}).items()}
    for n, v in (hopts or {}).items():
        for h in (v if isinstance(v, (list, tuple)) else [v]):
            if h is None or not len(h.f): continue
            h = h.copy(); h.tf(R, at, hs)
            if not h.w: h.bind('head')
            opts.setdefault(n, []).append(h)
    if ao and parts:
        occlude(parts, 0.25 * k, 12 if res > 0.7 else 8, strength=0.85, floor=0.35)
        for v in opts.values():
            if v: occlude(v, 0.25 * k, 6, strength=0.85, floor=0.35, occluders=parts + v)
    if helpers:
        for m in parts + [x for v in opts.values() for x in v]:
            if not any(n.startswith('sk') for n in m.w): B.helpers(M, m)
    fm = add_head(M, F, at, hs, R, neck=neck if neck is not None else (hj + 0.01 * k, B.J['neck'][1] - 0.03 * k), eye=eye or {}, n_eye=24 if res > 0.7 else 16)
    if seamw is not None:
        w, nb = seamw; n = len(w); fm.a['n'][:n] = unit(mix(fm.a['n'][:n], nb, w[:, None]))
        if body is not None and len(body.f):
            near = sstep(y0 - 0.04 * k, y0, body.v[:, 1]) * (np.hypot(body.v[:, 0], body.v[:, 2] - B.J['neck'][2]) < 0.14 * k)
            body.a['ao'] = mix(body.get('ao', 1.0), 1.0, near)
    if G is not None and neck is None:
        # below the jaw the neck follows the body's own weights
        tmp = Mesh(fm.v, fm.f); tmp.transfer(G.skin, 6, what=('w',))
        keep = sstep(B.J['neck'][1], hj + 0.01 * k, fm.v[:, 1]); keep = np.maximum(keep, sstep(0.9, 1.0, fm.w['head']))
        W = {n: x * (1 - keep) for n, x in tmp.w.items()}
        for n, x in fm.w.items(): W[n] = W.get(n, 0) + x * keep
        fm.w = W
    if slot:
        fm.a['slot'] = np.where((fm['mat'] == MAT['skin']) & (np.arange(len(fm)) < len(F.H.skin)), slot, fm.get('slot', 0.0))
        for m in ([body] if body is not None else []) + ([hands] if hands is not False and hands is not None else []):
            if len(m.f) and 'slot' not in m.a: m.a['slot'] = np.where(m.get('mat', -1.0) == MAT['skin'], slot, 0.0)
    M.add(merge(parts + hp + list(extra)), 'body', 'body')
    for n, v in opts.items():
        if v: M.add(merge(v), 'body', n, tag=n, opt=True)
    if opts: M.meta['merge'] = True
    mouth = F.world(F.H.seam3[0])
    B.sockets(M, top=top if top is not None else (0, B.h, at[2]), mouth=mouth)
    B.measure(M, headR or 0.11 * hs, mouth, girth, style)
    M.meta['faceR'] = faceR or 0.15 * hs; M.meta['faceAt'] = F.world(A([0, -0.02, 0.04]))
    if look: M.meta['look'] = look
    if classes: M.meta['classes'] = classes
    return M


def body_for(B, skin, tris=7000, res=1.0, mat='skin', **kw):
    B.P.setdefault('necktop', -0.03); B.P.setdefault('necktaper', 0.85)
    m = B.mesh(int(tris * res), cell=B.h / (170 if res > 0.7 else 120), **kw).paint(skin, mat)
    return m, Garb(B, m, res)


def ears_for(F, skin, size=0.06, y=-0.015, z=-0.012, out=(1, 0, 0.35)):
    p = F.H.sc.hit((0.3, y, z), (-1, 0, 0), 0.3)
    return human_ear(p - [0.004, 0, 0], size, skin, out).both()
