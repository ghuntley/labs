"""Finer forms for hero sets: upholstery, pleated and simulated cloth, moulded shells, mouldings and real fittings."""
from kit2 import *
from scan import prop, prop_size, parts_of
import shape as _shape
import hashlib, pickle

_CC = '/tmp/spaceballs-src/craft'


def cached(key, fn):
    """Memoise an expensive mesh on disk."""
    os.makedirs(_CC, exist_ok=True); p = f'{_CC}/{hashlib.md5(repr(key).encode()).hexdigest()}.pkl'
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    r = fn(); pickle.dump(r, open(p, 'wb')); return r


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def shadeby(g, k, ao=None):
    """Multiply colour by k and occlusion by ao, per vertex."""
    C = np.ones((len(g.P), 4)) if g.C is None else g.C.copy()
    k = np.broadcast_to(np.asarray(k, float), (len(g.P),)) if np.ndim(k) < 2 else k
    C[:, :3] *= k[:, None] if k.ndim == 1 else k
    if ao is not None: C[:, 3] *= ao
    return G(g.P, g.N, g.UV, g.I, g.E, C)


def wobble(P, f=6., seed=0):
    """Cheap smooth 3D noise in about -1..1."""
    P = np.asarray(P, float) * f; s = seed * 1.7
    return (np.sin(P[:, 0] * 1.1 + s + np.sin(P[:, 1] * .9 + s)) * np.sin(P[:, 1] * 1.3 + P[:, 2] * .7 + s * 2) + .6 * np.sin(P[:, 2] * 2.1 + P[:, 0] * 1.7 + s * 3) * np.sin(P[:, 1] * 2.3 + s)) / 1.6


# ------------------------------------------------------------------ upholstery
def _axis(h, r, n, e):
    """Samples along one axis of a rounded box, denser at the rim. Returns positions on the flat core and angles."""
    c = max(h - r, 1e-4)
    a = np.linspace(math.pi / 4, 0, e + 1)[:-1] if e else np.array([])
    mid = np.linspace(-c, c, n + 1)
    pos = np.concatenate([np.full(len(a), -c), mid, np.full(len(a), c)])
    t = np.concatenate([-np.tan(a), np.zeros(len(mid)), np.tan(a[::-1])])
    return pos, t


def pillow(w, h, d, r=.05, puff=.015, res=.06, e=2, f=None, wrinkle=0., seed=0, back=True):
    """A soft rounded solid centred on the origin. f(P, N) may reshape it. Faces are welded so it shades smoothly."""
    H = np.array([w, h, d]) / 2; r = min(r, H.min() * .98)
    cnt = [max(1, min(24, int(round((2 * (H[i] - r)) / res)))) for i in range(3)]
    ax = [_axis(H[i], r, cnt[i], e) for i in range(3)]
    P, I, off = [], [], 0
    for (n, u, v) in mk._FACES:
        if not back and n[2] < 0: continue
        n, u, v = np.array(n), np.array(u), np.array(v); an, au, av = abs(n).argmax(), abs(u).argmax(), abs(v).argmax()
        pu, tu = ax[au]; pv, tv = ax[av]
        U, V = np.meshgrid(pu, pv); TU, TV = np.meshgrid(tu, tv)
        core = np.zeros(U.shape + (3,)); dr = np.zeros_like(core)
        core[..., an] = n[an] * max(H[an] - r, 1e-4); core[..., au] = U; core[..., av] = V
        dr[..., an] = n[an]; dr[..., au] = TU; dr[..., av] = TV
        Q = (core + unit(dr) * r).reshape(-1, 3)
        idx = gridI(len(pu) - 1, len(pv) - 1)
        if np.cross(np.eye(3)[au], np.eye(3)[av])[an] * n[an] < 0: idx = idx[:, ::-1]
        P.append(Q); I.append(idx + off); off += len(Q)
    P = np.concatenate(P); I = np.concatenate(I)
    _, first, inv = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    P = P[first]; I = inv.ravel()[I]
    N = vnormals(P, I)
    if puff:
        q = np.clip(1 - (P / H) ** 2, 0, 1); k = q[:, [1, 0, 0]] * q[:, [2, 2, 1]]
        # the thinnest axis swells most
        P = P + N * puff * k * (H.min() / H)[None] ** .5
    if wrinkle: P = P + N * (wobble(P, 14, seed) * wrinkle)[:, None]
    if f is not None: P = f(P, N)
    N = vnormals(P, I)
    return split_uv(G(P, N, None, I))


def split_uv(g):
    """Box-mapped UVs with vertices split along projection seams."""
    T_ = g.P[g.I]; fn = np.abs(np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0])); a = fn.argmax(1)
    key = g.I * 3 + a[:, None]; u, inv = np.unique(key, return_inverse=True); v, a = u // 3, u % 3
    P = g.P[v]; UV = np.empty((len(v), 2))
    for i, (p, q) in enumerate(((2, 1), (0, 2), (0, 1))):
        s = a == i; UV[s, 0] = P[s, p]; UV[s, 1] = P[s, q]
    return G(P, g.N[v], UV, inv.reshape(-1, 3), None, None if g.C is None else g.C[v])


def cush(m, mt, p, size, r=.05, rot=(0, 0, 0), puff=.012, res=.07, wrinkle=.003, seed=0, f=None, e=2):
    if not m.hi: return m.add(pillow(*size, r, 0, 1., 1, f), mt, X(p, rot))
    return m.add(pillow(*size, r, puff, res, e, f, wrinkle, seed), mt, X(p, rot))


def roll(m, mt, p, size, r=.05, rot=(0, 0, 0), puff=.012, res=.2, seed=0):
    """A cheaper cushion for repeated upholstery."""
    return cush(m, mt, p, size, r, rot, puff, res, .003, seed, None, 1)


def pad(w, h, t, r=.03, crown=.006, e=3, inner=1, f=None):
    """A padded panel in XY, its back on z=0, swelling toward +z. Open at the back."""
    r = min(r, w / 2 * .98, h / 2 * .98)
    def axis(L_):
        c = L_ / 2 - r; a = np.linspace(0, 1, e + 1)[:-1]
        mid = np.linspace(-c, c, inner + 2)
        return np.concatenate([-c - r * (1 - a), mid, c + r * a[::-1]])
    U, V = np.meshgrid(axis(w), axis(h))
    du = np.clip((w / 2 - np.abs(U)) / r, 0, 1); dv = np.clip((h / 2 - np.abs(V)) / r, 0, 1)
    k = np.sqrt(np.clip(1 - (1 - du) ** 2, 0, 1)) * np.sqrt(np.clip(1 - (1 - dv) ** 2, 0, 1))
    cr = (1 - (U / (w / 2)) ** 2) * (1 - (V / (h / 2)) ** 2)
    Z = t * k + crown * cr
    if f is not None: Z = f(U, V, Z)
    P = np.stack([U, V, Z], -1)
    g = g_grid(P, np.stack([U, V], -1))
    return shadeby(g, .86 + .14 * k.ravel())


def pads(m, mt, x0, y0, x1, y1, nx=1, ny=1, t=.02, r=.025, gap=.006, z=0., crown=.005, var=.03):
    """A field of padded panels in local XY."""
    w, h = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            c = (x0 + (i + .5) * w, y0 + (j + .5) * h, z)
            if m.hi: m.add(pad(w - gap, h - gap, t, r, crown, 2, 0 if max(w, h) < .5 else 2), mt.k(1 + m.r.uniform(-var, var)), T(c), uvoff=(0, 0))
            else: m.box(mt, (c[0], c[1], z + t / 2), (w - gap, h - gap, t), skip='-z')


def throw(m, mt, p, s=.4, rot=(0, 0, 0), seed=0):
    """A scatter cushion with pinched corners."""
    def f(P, N):
        q = P[:, :2] / (s / 2); k = np.clip(1 - np.maximum(np.abs(q[:, 0]), np.abs(q[:, 1])) ** 2.5, .08, 1)
        P = P.copy(); P[:, 2] *= k; P[:, :2] *= (1 - .08 * (1 - np.abs(q[:, ::-1])))
        return P
    return cush(m, mt, p, (s, s, s * .38), s * .15, rot, s * .04, s / 8, .006, seed, f)


# ------------------------------------------------------------------ cloth
def pleats(L_, H, folds=8, depth=.05, seed=0, q=1., gather=0., tie=None, flare=.15, hem=.01):
    """Hanging curtain in local XY: x runs 0..L_, y from 0 (hem) to H. Folds vary in width and depth and relax downward.
    tie=(height 0..1, pinch 0..1) draws the cloth toward x=0."""
    r = np.random.default_rng(seed)
    nu = max(4, int(folds * 6 * q)); nv = max(2, int((8 if tie or gather else 4) * q) + 1)
    wid = r.uniform(.7, 1.3, folds); edges = np.concatenate([[0], np.cumsum(wid)]); edges /= edges[-1]
    amp = r.uniform(.7, 1.25, folds); ph = r.uniform(0, 6, 4)
    u = np.linspace(0, 1, nu + 1); v = np.linspace(0, 1, nv + 1)
    # phase along the cloth
    fi = np.clip(np.searchsorted(edges, u, 'right') - 1, 0, folds - 1); fu = (u - edges[fi]) / (edges[fi + 1] - edges[fi])
    A = np.interp(u, (edges[:-1] + edges[1:]) / 2, amp)
    U, V = np.meshgrid(u, v); PH = (fi + fu)[None] * TAU + .5 * np.sin(V * 2.5 + ph[0] + U * 5) * (1 - V)
    wave = np.sin(PH) + .25 * np.sin(2 * PH + ph[1])
    D = depth * A[None] * (.65 + .5 * (1 - V)) * (1 + .15 * np.sin(V * 4 + U * 9 + ph[2]))
    k = np.ones_like(U)
    if tie:
        tv, tp = tie; k = 1 - tp * np.exp(-((V - tv) / .22) ** 2) - tp * .5 * sstep(tv, 0, V) * .6
        D = D * (1 + (1 - k) * .8)
    k = k * (1 - gather * np.sin(V * math.pi) ** 2)
    Xs = U * L_ * k * (1 + flare * .3 * (1 - V)) + .01 * np.sin(V * 3 + ph[3]) * (1 - V)
    Z = wave * D + depth * .3 * np.sin(U * 3 + ph[0]) * (1 - V)
    Y = V * H + hem * (np.sin(PH * .5 + ph[1]) + .5) * (1 - V) ** 6
    P = np.stack([Xs, Y, Z], -1)
    UV = np.stack([U * L_ * 1.8, V * H], -1)
    g = g_grid(P, UV)
    occ = .74 + .26 * np.clip(wave.ravel() * .5 + .5, 0, 1)
    return shadeby(g, occ)


def curtain(m, mt, a, b, y0, y1, folds=None, depth=.05, seed=0, two=True, **k):
    """Pleated curtain from a to b (x, z)."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L_ = float(np.linalg.norm(d))
    folds = folds or max(2, int(L_ / .11))
    g = pleats(L_, y1 - y0, folds, depth, seed, 1. if m.hi else .4, **k)
    yaw = math.degrees(math.atan2(-d[1], d[0]))
    return m.add(g.two() if two else g, mt, X((a[0], y0, a[1]), (0, yaw, 0)))


def _tob(P): P = np.asarray(P, float); return np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
def _tog(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)


def simcloth(P, cols=(), pins=None, frames=50, mass=.3, stiff=5., bend=.5, shrink=0., self_=False, key=None):
    """Let Blender settle a grid P[v][u] as cloth over collider meshes. Returns the settled grid."""
    P = np.asarray(P, float)
    def run():
        sc = bpy.context.scene; nv, nu = P.shape[:2]; made = []
        def ob(V, F):
            me = bpy.data.meshes.new('c'); me.from_pydata(_tob(V).tolist(), [], F); me.update()
            o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); made.append(o); return o
        o = ob(P.reshape(-1, 3), [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)])
        for c in cols:
            co = ob(c.P, c.I.tolist()); co.modifiers.new('c', 'COLLISION'); co.collision.thickness_outer = .01; co.collision.cloth_friction = 10
        md = o.modifiers.new('cl', 'CLOTH'); s = md.settings
        s.quality = 6; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff * 3; s.shear_stiffness = stiff; s.bending_stiffness = bend
        s.shrink_min = shrink; s.air_damping = 2.
        cs = md.collision_settings; cs.distance_min = .008; cs.collision_quality = 3; cs.use_self_collision = self_; cs.self_distance_min = .006
        if pins is not None:
            vg = o.vertex_groups.new(name='pin')
            for i, w in enumerate(np.asarray(pins).ravel()):
                if w > 0: vg.add([i], float(w), 'REPLACE')
            s.vertex_group_mass = 'pin'
        md.point_cache.frame_start = 1; md.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
        for fr in range(1, frames + 1): sc.frame_set(fr)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh()
        R_ = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', R_); e.to_mesh_clear()
        sc.frame_set(1)
        for q in made: me = q.data; bpy.data.objects.remove(q); bpy.data.meshes.remove(me)
        return _tog(R_.reshape(-1, 3).astype(float)).reshape(P.shape)
    return cached(('cloth2', key, P.shape, np.round(P[::4, ::4], 3).tobytes(), frames, shrink, stiff, [np.round(c.P.mean(0), 3).tolist() for c in cols]), run)


def sheet(w, d, n=24, at=(0, 0, 0), yaw=0, crumple=0., seed=0, tilt=0):
    nz_ = max(3, int(round(n * d / w)))
    U, V = np.meshgrid(np.linspace(-w / 2, w / 2, n + 1), np.linspace(-d / 2, d / 2, nz_ + 1))
    P = np.stack([U, np.zeros_like(U), V], -1)
    if crumple: P[..., 1] = wobble(P.reshape(-1, 3), 9, seed).reshape(U.shape) * crumple
    M = X(at, (tilt, yaw, 0)); return P @ M[:3, :3].T + M[:3, 3]


def clothg(P, w, d, q=1, two=True):
    """Mesh a settled grid, thinning it by q."""
    nv, nu = P.shape[:2]; U, V = np.meshgrid(np.linspace(0, w, nu), np.linspace(0, d, nv)); UV = np.stack([U, V], -1)
    if q > 1:
        i = sorted(set(range(0, nv, q)) | {nv - 1}); j = sorted(set(range(0, nu, q)) | {nu - 1}); P = P[i][:, j]; UV = UV[i][:, j]
    g = g_grid(P, UV); return g.two() if two else g


def ground(s=3, y=0): return g_quad((-s, y, s), (s, y, s), (s, y, -s), (-s, y, -s))


def rag(m, mt, p, s=.5, seed=0, yaw=0, under=None):
    """A dropped garment: a crumpled sheet settled on the floor or on `under`."""
    def mk_():
        P = sheet(s * 1.3, s, 16, (0, .16, 0), 0, .08, seed, 15)
        c = P[..., [0, 2]].copy(); P[..., 0] *= .55; P[..., 2] *= .6
        P[..., 1] += .07 * np.sin(c[..., 0] * 22 + seed)
        cols = [ground(1.5)] + ([g_sphere(s * .3, 12, 6, True).xf(X((.03, -.03, 0), s=(1.2, .6, .9))), g_sphere(s * .2, 10, 5, True).xf(X((-s * .25, -.02, s * .1), s=(1, .6, 1)))] if under is None else [under])
        return simcloth(P, cols, frames=30, stiff=4, bend=.3, key=('rag2', s, seed))
    Q = cached(('rag2', s, seed), mk_)
    g = clothg(Q, s, s * .8, 1 if m.hi else 3)
    m.add(g, mt, X(p, (0, yaw, 0))); m.clutter += 1


def hung(m, mt, p, normal, L_=.85, w=.46, seed=0, sleeves=True, collar=True):
    """A coat or shirt on a hook at p: shoulders slope from the hook, the body falls in folds."""
    r = random.Random(seed); ph = r.random() * 6; q = 1 if m.hi else .5
    with onwall(m, p, normal):
        m.rod(CHROME, (0, 0, 0), (0, .02, .07), .008, n=5)
        nv, nu = int(14 * q), int(16 * q)
        rings = []
        for j in range(nv + 1):
            v = j / nv; y = -v * L_
            sh = smooth(v / .18); hw = w / 2 * (.2 + .8 * sh) * (1 + .1 * v)
            hd = .015 + .03 * smooth(v / .3)
            a = np.linspace(0, TAU, nu, endpoint=False)
            fold = (.01 + .025 * v) * (np.sin(np.cos(a) * 7 + ph + v * 1.2) + .5 * np.sin(np.cos(a) * 13 - ph))
            x = np.cos(a) * hw; z = .025 + hd + np.sin(a) * hd + fold * (.4 + .6 * (np.sin(a) > 0))
            yy = y - .04 * np.sin(a * 2 + ph) * v ** 3 - .05 * np.abs(np.cos(a)) * (1 - v) ** 2
            rings.append(np.column_stack([x + .01 * math.sin(v * 4 + ph), yy, np.maximum(z, .008)]))
        g = g_loft(rings, caps=True)
        m.add(shadeby(g, .8 + .2 * np.clip(g.N[:, 2], 0, 1)), mt)
        if sleeves:
            for s in (-1, 1):
                o = r.uniform(-.02, .03)
                pts = [(s * w * .3, -L_ * .17, .06), (s * (w * .44 + o), -L_ * .35, .07), (s * (w * .43 + o), -L_ * .6, .08), (s * (w * .4 + o * 2), -L_ * .8, .08)]
                sl = limb(pts, [.045, .05, .045, .04], m.n(10, 5), 3 if m.hi else 1, .5, (0, 0, 1))
                m.add(shadeby(sl, .8 + .2 * np.clip(sl.N[:, 2], 0, 1)), mt)
        if collar and m.hi:
            m.add(limb([(-.06, -.12, .08), (-.05, -.04, .07), (0, -.01, .05), (.05, -.04, .07), (.06, -.12, .08)], [.015, .022, .022, .022, .015], 6, 2, .5, (0, 0, 1)), mt.k(.85))
    m.clutter += 1


# ------------------------------------------------------------------ hard forms
def rboxg(w, h, d, r=.02, seg=3):
    """A box with truly rounded edges."""
    return g_box(w, h, d, r, seg)


def rb(m, mt, p, size, r=.02, rot=None, seg=2, **k):
    """Rounded box."""
    return m.box(mt, p, size, r, rot, seg=seg, **k)


def moulding(m, mt, path, prof, up=(0, 1, 0), closed=False, caps=True):
    """Sweep a 2D section [(out, up), ...] along a path. `out` points to the left of travel... see g_tube."""
    prof = np.asarray(prof, float)
    if not np.allclose(prof[0], prof[-1]): prof = np.concatenate([prof, prof[:1]])
    path = np.asarray(path, float)
    if closed and not np.allclose(path[0], path[-1]): path = np.concatenate([path, path[:1]])
    return m.add(g_tube(path, 1., prof=prof, up=up, closed=closed, caps=caps and not closed), mt)


def run(m, mt, a, b, prof, out):
    """A straight moulding from a to b. prof: [(distance along `out`, height along side), ...]; side = travel x out."""
    a, b, out = np.asarray(a, float), np.asarray(b, float), unit(out); t = unit(b - a); side = np.cross(t, out)
    pr = np.asarray(prof, float)
    if area2(pr) < 0: pr = pr[::-1]
    R0 = a + pr[:, :1] * out + pr[:, 1:] * side; R1 = R0 + (b - a)
    return m.add(g_loft([R0, R1], sharp=40), mt)


def cove(r, n=5):
    """Quarter-round coving section filling a corner: out along the ceiling, side down the wall."""
    return [(0, 0)] + [(r, 0)] + [(r - r * math.sin(t), r - r * math.cos(t)) for t in np.linspace(0, math.pi / 2, n + 1)[1:-1]] + [(0, r)]


def bezel(m, mt, w, h, t=.03, d=.03, r=.03, z=0., inner=.0, b=.006):
    """Rounded frame around a w x h opening in local XY."""
    n = (1 if r < .012 else 2 if r < .04 else 4) if m.hi else 1
    return m.ring(mt, rrect(w + 2 * t, h + 2 * t, r + t, n), rrect(w - inner, h - inner, r, n), d, (0, 0, z), b=b if m.hi else 0, caps=(False, True))


def reveal(m, mt, outline, d, z=0., shrink=1.):
    """Inward-facing lining of an opening, from z back to z - d."""
    o = np.asarray(outline, float); c = o.mean(0)
    A = np.column_stack([o, np.full(len(o), z)]); B = np.column_stack([c + (o - c) * shrink, np.full(len(o), z - d)])
    return m.add(g_loft([A, B], caps=False, sharp=50).flip(), mt)


def plate_(m, mt, w, h, t=.01, r=.01, z=0., x=0., y=0., b=.003):
    """A rounded plate on local XY."""
    return m.ext(mt, rrect(w, h, r, (2 if r > .015 else 1) if m.hi else 1, x, y), t, (0, 0, z), plane='xy', b=b if m.hi else 0, caps=(False, True))


def screws(m, w, h, z, mt=None, r=.005, inset=.012):
    if not m.hi: return
    g = g_lathe([(r, 0), (r * .8, r * .5), (0, r * .6)], 6)
    for sx in (-1, 1):
        for sy in (-1, 1): m.add(g, mt or CHROME, T(sx * (w / 2 - inset), sy * (h / 2 - inset), z) @ RX(90))


def louvre(m, mt, w, h, n=8, d=.015, frame=None):
    """A framed louvred grille in local XY."""
    m.rect(DARK, (0, 0, .002), w, h)
    bezel(m, frame or mt, w, h, .015, d, .005, b=0)
    if not m.hi: n = max(2, n // 2)
    for i in range(n): m.box(mt, (0, -h / 2 + (i + .5) * h / n, d * .5), (w, h / n * .8, .004), rot=(-40, 0, 0), skip='-z-x+x')


# ------------------------------------------------------------------ fittings
def downlight(m, p, r=.06, c='#ffd8a8', e=3., ch=1, rim=None, halo=.16):
    """A recessed ceiling spot."""
    x, y, z = p
    m.lathe(rim or CHROME, [(r * 1.35, 0), (r * 1.3, .012), (r * 1.05, .014), (r, .004)], 16, p, axis='-y')
    m.cyl(lamp(c, e, ch), (x, y - .006, z), r, .002, 14, axis='-y')
    if halo: m.lamp((x, y - .04, z), c, halo, ch, k=.35, soft=1)


def puck(m, p, normal, r=.07, c='#ffd8a8', e=2.5, ch=1, rim=None, halo=.22):
    """A round wall light."""
    with onwall(m, p, normal):
        m.lathe(rim or CHROME, [(r * 1.3, 0), (r * 1.25, .02), (r * 1.05, .03), (r, .02)], 18, axis='z')
        m.ball(lamp(c, e, ch), (0, 0, .018), r, (1, 1, .25), 14)
        if halo: m.lamp((0, 0, .08), c, halo, ch, k=.3, soft=1)


def led(m, p, c, r=.008, on=True, ch=2, e=2.5, sq=False, blink=False):
    mt = glow(c, e, chan=ch, kind='blink' if blink else 'flat') if on else paint(c, .3, wear=0, grime=0).k(.35)
    if sq: m.box(mt, (p[0], p[1], p[2] + .004), (r * 2, r * 2, .01), skip='-z')
    else: m.add(g_lathe([(r, 0), (r * .8, r * .6), (0, r * .8)], 6), mt, T(p) @ RX(90))


def knob(m, p, r=.015, mt=None, h=.018):
    m.add(g_lathe([(r * 1.15, 0), (r * 1.15, h * .2), (r, h * .25), (r * .92, h), (0, h)], 10), mt or BLACK, T(p) @ RX(90))
    if m.hi: m.box(paint('#e0e0d8', .5, wear=0), (p[0], p[1] + r * .5, p[2] + h), (r * .18, r * .7, .002), skip='-z')


def toggle(m, p, up=1, s=1.):
    x, y, z = p
    m.add(g_lathe([(.009 * s, 0), (.009 * s, .006 * s), (0, .006 * s)], 6), CHROME, T(p) @ RX(90))
    m.add(g_lathe([(.003 * s, 0), (.0045 * s, .026 * s), (0, .03 * s)], 5), CHROME, T(x, y, z + .005 * s) @ RX(90 - 25 * up))


def rocker(m, p, w=.02, h=.035, mt=None, on=False, c=None, ch=2):
    mt = glow(c, 1.8, chan=ch) if (c and on) else (mt or (paint(c, .4, wear=0).k(.5) if c else BLACK))
    m.box(BLACK, (p[0], p[1], p[2] + .003), (w * 1.25, h * 1.15, .006), skip='-z')
    m.box(mt, (p[0], p[1], p[2] + .008), (w, h, .01), rot=(10 if on else -10, 0, 0), skip='-z')


WARMLEDS = ('#ff3a20', '#ffb030', '#ffd060', '#ff7020', '#60e070')


def ledpanel(m, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), seed=0, pal=WARMLEDS, face=None, rim=None, lit=.6, pitch=.035, ch=2, mix=True, sq=False):
    """A framed instrument panel with rows of indicator lamps, toggles and knobs."""
    r = random.Random(seed); face = face or paint('#2a2a2c', .5, wear=.2, grime=.2); rim = rim or paint('#8a8478', .45, wear=.3)
    with onwall(m, p, normal, up):
        m.rect(face, (0, 0, .012), w, h)
        bezel(m, rim, w, h, .018, .025, .008, b=.004)
        iw, ih = w - .03, h - .03
        nx, ny = max(1, int(iw / pitch)), max(1, int(ih / pitch))
        if not m.hi:
            for i in range(max(1, ny // 2)):
                m.rect(glow(r.choice(pal), 1.2, chan=ch), (0, (i - ny / 4 + .5) * pitch * 2, .015), iw * r.uniform(.3, .8), pitch * .3)
            return
        screws(m, w, h, .012)
        for j in range(ny):
            y = ih / 2 - (j + .5) * ih / ny; kind = r.random() if mix else 0; c0 = r.choice(pal)
            if kind < .62:
                for i in range(nx):
                    if r.random() < .12: continue
                    led(m, (-iw / 2 + (i + .5) * iw / nx, y, .012), c0 if r.random() < .6 else r.choice(pal), pitch * .24, r.random() < lit, ch, r.uniform(1.6, 3), sq, r.random() < .12)
            elif kind < .85:
                for i in range(0, nx, 1 if nx < 4 else 2): toggle(m, (-iw / 2 + (i + .5) * iw / nx, y, .012), r.choice((-1, 1)), pitch / .04)
            else:
                for i in range(0, nx, 2): knob(m, (-iw / 2 + (i + .5) * iw / nx, y, .012), pitch * .32)


def crtface(m, w, h, z=0., bulge=.012, key=None, v=0, live=None, n=6):
    """A curved tube face in local XY. Labels stay flat just in front of a dark glass bulge."""
    g = pad(w, h, .004, min(w, h) * .08, bulge, 2 if m.hi else 1, n if m.hi else 1)
    m.add(g, glass('#0b0d0e', .15), T(0, 0, z))
    if live: m.screen(live, (0, 0, z + bulge + .006), w * .94, h * .94)
    elif key: m.label(key, (0, 0, z + bulge + .006), w * .92, h * .92, v=v)


def handle(m, mt, a, b, out=(0, 0, 1), d=.03, r=.007):
    a, b, o = np.asarray(a, float), np.asarray(b, float), np.asarray(out, float) * d
    m.tube(mt, fillet([a, a + o, b + o, b], r * 1.8, 1), r, 5, caps=False)
