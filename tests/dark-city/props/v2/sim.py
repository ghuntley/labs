"""Cloth simulated in Blender. Results are cached by their inputs.
  out = simulate([dict(P=..., Q=..., pin=...)], colliders=[(P, I)], frames=60)"""
import os, sys, pickle, hashlib, subprocess, tempfile, shutil
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(os.environ.get('PROPS_SRC', '/tmp/dcprops'), 'v2', 'sim'); os.makedirs(CACHE, exist_ok=True)

FABRIC = dict(cotton=dict(mass=.15, tension=15, bend=.5), linen=dict(mass=.2, tension=15, bend=1.), wool=dict(mass=.4, tension=20, bend=5.),
              towel=dict(mass=.4, tension=15, bend=3.), velvet=dict(mass=.5, tension=20, bend=4.), silk=dict(mass=.1, tension=5, bend=.05),
              leather=dict(mass=.4, tension=60, bend=40.), canvas=dict(mass=.3, tension=40, bend=10.))


def grid(w, d, step=.02, at=(0, 0, 0), R=None, fn=None, mask=None):
    """A flat sheet in XZ. Returns a cloth dict with P, Q (quads), UV and (u, v) in 0..1."""
    nx, nz = max(2, int(round(w / step))), max(2, int(round(d / step)))
    u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, nz + 1))
    P = np.c_[(u.ravel() - .5) * w, np.zeros(u.size), (v.ravel() - .5) * d]
    i = np.arange(u.size).reshape(u.shape)
    Q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    UV = np.c_[u.ravel() * w, v.ravel() * d]; st = np.c_[u.ravel(), v.ravel()]
    if mask is not None:
        c = P[Q].mean(1); Q = Q[mask(c[:, 0], c[:, 2])]
        used, inv = np.unique(Q, return_inverse=True); P, UV, st, Q = P[used], UV[used], st[used], inv.reshape(-1, 4)
    if fn is not None: P = fn(P.copy(), st)
    if R is not None: P = P @ np.asarray(R, float).T
    return dict(P=P + np.asarray(at, float), Q=Q, UV=UV, st=st, shape=u.shape)


def tris(Q):
    Q = np.asarray(Q)
    return Q if Q.shape[1] == 3 else np.vstack([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])


def simulate(cloths, colliders=(), frames=60, floor=True, quality=6, self_=True, thick=.006, gravity=1., sub=0, **kw):
    """Each cloth: P, Q, and optionally pin (weights), fabric, pressure, shrink, goal (target positions for pinned vertices),
    goal_frames. Returns a list of (P, T, UV)."""
    job = dict(cloths=[{k: (np.asarray(v) if isinstance(v, (list, np.ndarray)) else v) for k, v in c.items() if k not in ('st', 'shape')} for c in cloths],
               colliders=[(np.asarray(P, np.float32), np.asarray(I, np.int32)) for P, I in colliders], frames=frames, floor=floor, quality=quality, self=self_, thick=thick, gravity=gravity, sub=sub, **kw)
    for c in job['cloths']: c['set'] = {**FABRIC[c.pop('fabric', 'cotton')], **c.get('set', {})}
    h = hashlib.sha1(pickle.dumps(job) + open(__file__, 'rb').read().split(b'# ---- inside Blender')[1]).hexdigest()[:16]
    f = f'{CACHE}/{h}.pkl'
    if not os.path.exists(f):
        tmp = tempfile.mkdtemp(dir=CACHE); pickle.dump(job, open(f'{tmp}/in.pkl', 'wb'))
        r = subprocess.run(['blender', '-b', '--factory-startup', '--python', os.path.abspath(__file__), '--', tmp], capture_output=True, text=True)
        if not os.path.exists(f'{tmp}/out.pkl'): raise RuntimeError(r.stdout[-3000:] + r.stderr[-3000:])
        os.replace(f'{tmp}/out.pkl', f); shutil.rmtree(tmp)
    return pickle.load(open(f, 'rb'))


def box(lo, hi):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    P = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
    I = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    return P, I


def ball(c, r, n=16):
    r = np.broadcast_to(np.asarray(r, float), (3,)); a, b = np.meshgrid(np.linspace(0, np.pi * 2, n, endpoint=False), np.linspace(-np.pi / 2, np.pi / 2, n // 2 + 1))
    P = np.stack([np.cos(b) * np.cos(a), np.sin(b), np.cos(b) * np.sin(a)], -1).reshape(-1, 3) * r + c
    I = [[j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n] for j in range(n // 2) for i in range(n)] + [[j * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n] for j in range(n // 2) for i in range(n)]
    return P, np.array(I)


def pillow(w, d, step=.015, pressure=15., at=(0, 0, 0), R=None, fabric='cotton', **kw):
    """Two panels sewn round the edge, to be inflated."""
    g = grid(w, d, step); P, Q, UV = g['P'], g['Q'], g['UV']; r, c = g['shape']
    edge = np.zeros(g['shape'], bool); edge[0] = edge[-1] = edge[:, 0] = edge[:, -1] = True; edge = edge.ravel()
    idx = np.arange(len(P)); idx2 = idx.copy(); idx2[~edge] = len(P) + np.arange((~edge).sum())
    P1 = P.copy(); P1[~edge, 1] = .004; P2 = P[~edge].copy(); P2[:, 1] = -.004
    A = np.vstack([P1, P2]); F = np.vstack([Q, idx2[Q][:, ::-1]]); U = np.vstack([UV, UV[~edge]])
    if R is not None: A = A @ np.asarray(R, float).T
    kw.setdefault('set', dict(tension=8, bend=.2))
    return dict(P=A + np.asarray(at, float), Q=F, UV=U, pressure=pressure, fabric=fabric, **kw)


def stuffed(w, d, h, seed=0, fabric='cotton', dent=0.):
    """A pillow inflated in Blender, centred on the origin, `h` thick."""
    r = np.random.default_rng(seed); c = pillow(w, d, max(w, d) / 36, 12., fabric=fabric)
    c['P'] = c['P'] + r.normal(0, .0015, c['P'].shape) * [1, 1, 1]
    c['P'][:, 0] += .01 * w * np.sin(c['P'][:, 2] * 9 + seed)
    (P, T, U), = simulate([c], frames=40, gravity=0., floor=False, self_=False)
    P = P - (P.min(0) + P.max(0)) / 2; e = np.ptp(P, 0); P = P * [w / e[0], h / e[1], d / e[2]]
    if dent:
        k = np.exp(-((P[:, 0] / (w * .25)) ** 2 + (P[:, 2] / (d * .3)) ** 2)); P[:, 1] -= dent * h * k * (P[:, 1] > 0)
    return P, T, U


def boxed(w, h, d, seed=0, pressure=6., shrink=-.04, fabric='cotton', sag=0.):
    """A box cushion: a sewn cover filled until it swells and puckers at the seams. Centred on the origin."""
    r = np.random.default_rng(seed); step = max(w, d) / 30
    n = [max(3, int(round(v / step))) for v in (w, h, d)]
    ax = [np.linspace(-v / 2, v / 2, k + 1) for v, k in zip((w, h, d), n)]
    Ps, Qs, o = [], [], 0
    for f in range(3):
        i, j = (f + 1) % 3, (f + 2) % 3
        for sg in (-1, 1):
            A, B = np.meshgrid(ax[i], ax[j]); P = np.zeros(A.shape + (3,)); P[..., i] = A; P[..., j] = B; P[..., f] = sg * ax[f][-1]
            idx = np.arange(A.size).reshape(A.shape) + o; Q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
            Ps.append(P.reshape(-1, 3)); Qs.append(Q if sg > 0 else Q[:, ::-1]); o += A.size
    P = np.vstack(Ps); Q = np.vstack(Qs)
    _, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True); P = P[first]; Q = inv.ravel()[Q]
    P = P + r.normal(0, step * .08, P.shape)
    (P, T, _), = simulate([dict(P=P, Q=Q, pressure=pressure, shrink=shrink, fabric=fabric, set=dict(tension=10, bend=.5))], frames=30, gravity=0., floor=False, self_=False)
    P = P - (P.min(0) + P.max(0)) / 2; e = np.ptp(P, 0); P = P * [w / e[0], h / e[1], d / e[2]]
    if sag:
        k = np.exp(-((P[:, 0] / (w * .3)) ** 2 + (P[:, 2] / (d * .3)) ** 2)); P[:, 1] -= sag * k * np.clip(P[:, 1] / (h / 2), 0, 1)
    return P, T


# ---- inside Blender
def _run(tmp):
    import bpy, bmesh
    job = pickle.load(open(f'{tmp}/in.pkl', 'rb'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = job['frames']; sc.gravity = (0, 0, -9.81 * job['gravity'])
    toB = lambda P: np.c_[P[:, 0], -P[:, 2], P[:, 1]]; toG = lambda P: np.c_[P[:, 0], P[:, 2], -P[:, 1]]

    def obj(name, P, F, uv=None):
        me = bpy.data.meshes.new(name); me.from_pydata(toB(np.asarray(P, float)).tolist(), [], np.asarray(F).tolist()); me.update()
        if uv is not None:
            L = me.uv_layers.new(name='uv'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
            L.data.foreach_set('uv', np.asarray(uv, np.float32)[li].ravel())
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o

    cols = list(job['colliders'])
    if job['floor']: cols.append(box((-5, -1, -5), (5, job.get('floor_y', 0.), 5)))
    for i, (P, I) in enumerate(cols):
        o = obj(f'c{i}', P, I); o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = job['thick']; o.collision.cloth_friction = job.get('friction', 10.)
    objs = []
    for i, c in enumerate(job['cloths']):
        o = obj(f'k{i}', c['P'], c['Q'], c.get('UV')); S = c['set']
        if c.get('goal') is not None:
            o.shape_key_add(name='a'); k = o.shape_key_add(name='b'); k.data.foreach_set('co', toB(np.asarray(c['goal'], float)).astype(np.float32).ravel())
            f0, f1 = c.get('goal_frames', (1, job['frames'] * .6)); k.value = 0; k.keyframe_insert('value', frame=f0); k.value = 1; k.keyframe_insert('value', frame=f1)
        md = o.modifiers.new('cloth', 'CLOTH'); s = md.settings; cs = md.collision_settings
        s.quality = job['quality']; s.mass = S['mass']; s.tension_stiffness = s.compression_stiffness = S['tension']; s.shear_stiffness = S['tension']; s.bending_stiffness = S['bend']
        s.air_damping = c.get('air', 1.)
        if c.get('pressure'): s.use_pressure = True; s.uniform_pressure_force = c['pressure']
        if c.get('shrink'): s.shrink_min = c['shrink']
        if c.get('pin') is not None:
            g = o.vertex_groups.new(name='pin')
            for j, w in enumerate(np.asarray(c['pin'], float)):
                if w > 0: g.add([j], float(w), 'REPLACE')
            s.vertex_group_mass = 'pin'
        cs.use_self_collision = c.get('self', job['self']); cs.distance_min = job['thick']; cs.self_distance_min = job['thick'] * .7; cs.collision_quality = 3
        md.point_cache.frame_start = 1; md.point_cache.frame_end = job['frames']
        if job['sub']: sm = o.modifiers.new('sub', 'SUBSURF'); sm.levels = job['sub']
        objs.append(o)
    for f in range(1, job['frames'] + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
        P = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P)
        T = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T)
        UV = np.zeros((len(me.vertices), 2), np.float32)
        if me.uv_layers:
            li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); UV[li] = uv.reshape(-1, 2)
        out.append((toG(P.reshape(-1, 3)).astype(float), T.reshape(-1, 3).astype(np.int64), UV.astype(float)))
    pickle.dump(out, open(f'{tmp}/out.pkl', 'wb'))


if __name__ == '__main__' and '--' in sys.argv: _run(sys.argv[sys.argv.index('--') + 1])
