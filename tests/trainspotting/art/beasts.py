"""Animals sculpted from blended solids, skinned to a simple skeleton and painted in three dimensions.
Bone names follow what Animal in js/cast/actor.js drives. Faces +Z, left is +X."""
import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial.transform import Rotation
from rig import norm
from pack import Pack
from paintkit import C, ss, normal_from


def mix(a, b, t): t = np.asarray(t)[..., None]; return a * (1 - t) + b * t


def A(*v): return np.array(v, float)


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k): return -smin(-a, -b, k)


def rotm(rx=0., ry=0., rz=0.): return Rotation.from_euler('YXZ', [ry, rx, rz]).as_matrix()


# ------------------------------------------------------------------ solids
def ball(c, r, rot=None):
    c = np.asarray(c, float); r = np.broadcast_to(np.asarray(r, float), 3).copy()
    R = rotm(*rot) if rot is not None and np.ndim(rot) == 1 else rot
    def f(P):
        q = P - c
        if R is not None: q = q @ R
        k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    f.box = (c - r.max(), c + r.max()); return f


def limb(a, b, r0, r1=None, flat=None):
    """A tapered capsule. flat=(axis, k) squashes it along an axis."""
    a, b = np.asarray(a, float), np.asarray(b, float); r1 = r0 if r1 is None else r1; ab = b - a; L2 = ab @ ab
    ax = norm(flat[0]) if flat else None
    def f(P):
        q = P - a
        if flat: q = q + (q @ ax)[..., None] * ax * (1 / flat[1] - 1)
        t = np.clip((q @ ab) / L2, 0, 1)
        d = np.linalg.norm(q - t[..., None] * ab, axis=-1) - (r0 + (r1 - r0) * t)
        return d * (flat[1] if flat else 1)
    m = max(r0, r1); f.box = (np.minimum(a, b) - m, np.maximum(a, b) + m); return f


def tri(a, b, c, r):
    """A rounded triangle, for ears."""
    a, b, c = [np.asarray(v, float) for v in (a, b, c)]
    ba, cb, ac = b - a, c - b, a - c; n = np.cross(ba, ac)
    def seg(p, e): t = np.clip((p @ e) / (e @ e), 0, 1); q = p - t[..., None] * e; return (q * q).sum(-1)
    def f(P):
        pa, pb, pc = P - a, P - b, P - c
        s = np.sign(pa @ np.cross(ba, n)) + np.sign(pb @ np.cross(cb, n)) + np.sign(pc @ np.cross(ac, n))
        d2 = np.minimum(np.minimum(seg(pa, ba), seg(pb, cb)), seg(pc, ac))
        d2 = np.where(s < 2, d2, (pa @ n) ** 2 / (n @ n))
        return np.sqrt(d2) - r
    V = np.stack([a, b, c]); f.box = (V.min(0) - r, V.max(0) + r); return f


class Sculpt:
    def __init__(s): s.ops = []; s.bones = []; s.par = []; s.J = []; s.seg = []

    def bone(s, name, parent, at, to=None):
        s.bones.append(name); s.par.append(s.bones.index(parent) if parent else -1); s.J.append(np.asarray(at, float))
        s.seg.append(np.asarray(to if to is not None else at, float)); return name

    def add(s, f, bone, k=.02, tag='body'): s.ops.append((f, s.bones.index(bone), k, tag, 1)); return s
    def cut(s, f, k=.01, tag='cut'): s.ops.append((f, -1, k, tag, -1)); return s

    def both(s, make, bone, k=.02, tag='body', cut=False):
        """make(sign) -> solid, for each side. bone may hold {} for L and R."""
        for sg, sd in ((1, 'L'), (-1, 'R')):
            if cut: s.cut(make(sg), k, tag)
            else: s.add(make(sg), bone.format(sd), k, tag)
        return s

    def __call__(s, P):
        d = np.full(P.shape[:-1], 1.)
        for f, _, k, _, sg in s.ops:
            e = f(P); d = smin(d, e, k) if sg > 0 else smax(d, -e, k)
        return d

    def grid(s, lo, hi, h):
        n = np.ceil((hi - lo) / h).astype(int) + 1; G = np.full(n, 1., np.float32)
        for f, _, k, _, sg in s.ops:
            m = k + 3 * h; i0 = np.maximum(((f.box[0] - m - lo) / h).astype(int), 0); i1 = np.minimum(((f.box[1] + m - lo) / h).astype(int) + 2, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(a, b) for a, b in zip(i0, i1))
            P = np.stack(np.meshgrid(*[lo[i] + h * np.arange(i0[i], i1[i]) for i in range(3)], indexing='ij'), -1)
            e = f(P); G[sl] = smin(G[sl], e, k) if sg > 0 else smax(G[sl], -e, k)
        return G

    def grad(s, P, e):
        return norm(np.stack([s(P + o) - s(P - o) for o in np.eye(3) * e], -1))

    def owner(s, P):
        """Distance from each point to every solid added."""
        add = [o for o in s.ops if o[4] > 0]
        return np.stack([o[0](P) for o in add], 1), add


# ------------------------------------------------------------------ surface nets
def mesh(S, h, tris=None, focus=None):
    lo = np.min([o[0].box[0] for o in S.ops if o[4] > 0], 0) - 4 * h; hi = np.max([o[0].box[1] for o in S.ops if o[4] > 0], 0) + 4 * h
    G = S.grid(lo, hi, h); ins = G < 0
    nx, ny, nz = G.shape
    cnt = np.zeros((nx - 1, ny - 1, nz - 1), np.int8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): cnt += ins[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k]
    cells = np.argwhere((cnt > 0) & (cnt < 8)); idx = -np.ones(cnt.shape, int); idx[tuple(cells.T)] = np.arange(len(cells))
    acc = np.zeros((len(cells), 3)); num = np.zeros(len(cells))
    corners = [np.array([i, j, k]) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    val = [G[tuple((cells + c).T)].astype(float) for c in corners]
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(corners[a] - corners[b]).sum() != 1: continue
            m = (val[a] < 0) != (val[b] < 0); t = val[a][m] / (val[a][m] - val[b][m])
            acc[m] += corners[a] + (corners[b] - corners[a]) * t[:, None]; num[m] += 1
    V = lo + (cells + acc / num[:, None]) * h
    Q = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        a = [slice(None)] * 3; b = [slice(None)] * 3; a[ax] = slice(0, -1); b[ax] = slice(1, None)
        E = np.argwhere(ins[tuple(a)] != ins[tuple(b)])
        E = E[(E[:, u] > 0) & (E[:, w] > 0) & (E[:, u] < G.shape[u] - 1) & (E[:, w] < G.shape[w] - 1)]
        def at(du, dw):
            e = E.copy(); e[:, u] -= du; e[:, w] -= dw; return idx[tuple(e.T)]
        q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
        flip = ~ins[tuple(E.T)]; q[flip] = q[flip][:, ::-1]; Q.append(q)
    Q = np.concatenate(Q)
    # relax, then settle back onto the surface
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]])
    M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V), len(V))).tocsr()
    M.data[:] = 1; deg = np.asarray(M.sum(1))
    for _ in range(3):
        V = V * .5 + (M @ V) / deg * .5
        V = V - S.grad(V, h * .3) * S(V)[:, None]
    N = S.grad(V, h * .4)
    d1 = np.linalg.norm(V[Q[:, 0]] - V[Q[:, 2]], axis=1) < np.linalg.norm(V[Q[:, 1]] - V[Q[:, 3]], axis=1)
    T = np.concatenate([np.where(d1[:, None], Q[:, [0, 1, 2]], Q[:, [0, 1, 3]]), np.where(d1[:, None], Q[:, [0, 2, 3]], Q[:, [1, 2, 3]])])
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    # drop crumbs
    _, lab = connected_components(M, directed=False); keep = lab == np.bincount(lab).argmax()
    T = T[keep[T[:, 0]]]; u, inv = np.unique(T, return_inverse=True); V, T = V[u], inv.reshape(-1, 3)
    if tris and len(T) > tris:
        try: import fast_simplification
        except ImportError: return mesh(S, h * np.sqrt(len(T) / tris))
        # the head is swollen before thinning, so that it keeps more of its triangles
        c, r, k = focus if focus else (np.zeros(3), 1., 0.)
        def swell(P):
            q = P - c; d = np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; return c + q / d * (d + k * r * np.tanh(d / r))
        def shrink(P):
            q = P - c; d = np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; x = d.copy()
            for _ in range(30): x = x - (x + k * r * np.tanh(x / r) - d) / (1 + k * (1 - np.tanh(x / r) ** 2))
            return c + q / d * x
        V, T = fast_simplification.simplify(swell(V).astype(np.float32), T.astype(np.int32), target_count=tris)
        V = shrink(V.astype(float)); T = T.astype(int)
        V = V - S.grad(V, h * .3) * np.clip(S(V), -h, h)[:, None]
    return V, S.grad(V, h * .8), T


# ------------------------------------------------------------------ unwrapping
def unwrap(V, N, T, group, S=1024, reserve=.0, boost=None):
    """Lays the surface out flat in charts, each facing one way. Returns per-corner vertices, their source and uv."""
    sn = norm(N[T].mean(1))
    ax = np.abs(sn).argmax(1); face = ax * 2 + (sn[np.arange(len(T)), ax] < 0)
    lab = group * 6 + face
    # neighbours across edges
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); tid = np.tile(np.arange(len(T)), 3)
    key = E[:, 0] * len(V) + E[:, 1]; o = np.argsort(key, kind='stable'); key, tid = key[o], tid[o]
    same = key[1:] == key[:-1]; pa, pb = tid[:-1][same], tid[1:][same]
    nt = len(T)
    # tidy speckle: a triangle unlike all its neighbours joins them
    nb = [[] for _ in range(nt)]
    for a, b in zip(pa, pb): nb[a].append(b); nb[b].append(a)
    for _ in range(6):
        new = lab.copy()
        for i, l in enumerate(nb):
            if len(l) < 2: continue
            ls = [lab[j] for j in l]
            if lab[i] in ls: continue
            best = max(set(ls), key=ls.count)
            if best // 6 == lab[i] // 6: new[i] = best
        lab = new
    def comps():
        m = lab[pa] == lab[pb]
        return connected_components(coo_matrix((np.ones(m.sum()), (pa[m], pb[m])), shape=(nt, nt)), directed=False)[1]
    for lim in (6, 16):
        c = comps(); size = np.bincount(c)
        for i in range(nt):
            if size[c[i]] < lim:
                for j in nb[i]:
                    if size[c[j]] >= lim and (np.abs(sn[i])[lab[j] % 6 // 2] > .35): lab[i] = lab[j]; break
    c = comps()
    charts = []
    for k in range(c.max() + 1):
        sel = np.where(c == k)[0]; a = lab[sel[0]] % 6 // 2; uvax = [(2, 1), (0, 2), (0, 1)][a]
        u, inv = np.unique(T[sel], return_inverse=True); P = V[u][:, uvax]
        sc = boost(group[sel[0]]) if boost else 1.
        charts.append([u, inv.reshape(-1, 3), (P - P.min(0)) * sc])
    # shelf packing, scaled to fill
    pad = 5 / S; area = sum(np.prod(ch[2].max(0) + 1e-4) for ch in charts)
    order = sorted(range(len(charts)), key=lambda i: -charts[i][2][:, 1].max())
    scale = np.sqrt(.7 / area)
    while True:
        x = y = row = 0.; place = {}; ok = True
        for i in order:
            w, h = charts[i][2].max(0) * scale + 2 * pad
            if x + w > 1: x = 0; y += row; row = 0
            if y + h > 1 - reserve or w > 1: ok = False; break
            place[i] = (x + pad, y + pad); x += w; row = max(row, h)
        if ok: break
        scale *= .95
    src, uv, tri_, off = [], [], [], 0
    for i, (u, t, P) in enumerate(charts):
        src.append(u); uv.append(P * scale + place[i]); tri_.append(t + off); off += len(u)
    return np.concatenate(src), np.concatenate(uv), np.concatenate(tri_)


# ------------------------------------------------------------------ noise in space
_vol = {}
def n3(P, f, seed=0, stretch=(1, 1, 1)):
    """Smooth value noise, about -1..1, with f cells to the metre."""
    if seed not in _vol: _vol[seed] = np.random.default_rng(seed).random((48, 48, 48)).astype(np.float32) * 2 - 1
    q = (P * np.asarray(stretch) * f).reshape(-1, 3).T + seed * 7.3
    return ndimage.map_coordinates(_vol[seed], q, order=1, mode='grid-wrap').reshape(P.shape[:-1]) * 1.6


def fbm(P, f, seed=0, o=3, stretch=(1, 1, 1)):
    return sum(n3(P, f * 2 ** i, seed + i, stretch) * .5 ** i for i in range(o)) / (1.4 if o > 1 else 1)


# ------------------------------------------------------------------ assembly
class Extra:
    """Small pieces with a texture strip of their own: eyes, nose, whiskers, collar."""
    def __init__(s, S, strip): s.S = S; s.y0 = 1 - strip; s.h = strip; s.items = []; s.x = 0; s.tiles = []

    def tile(s, img, rough=.5):
        H = int(s.h * s.S); W = img.shape[1]; x0 = s.x; s.x += W + 4; assert s.x <= s.S + 4
        s.tiles.append((x0, img, rough)); return lambda u, v: np.stack([(x0 + 1.5 + u * (W - 3)) / s.S, s.y0 + (1.5 + v * (H - 3)) / s.S], -1)


def facing(d, roll=0.):
    """A frame whose z runs along d."""
    z = norm(d); x = norm(np.cross([0, 1., 0], z)); y = np.cross(z, x); c, s = np.cos(roll), np.sin(roll)
    return np.stack([x * c + y * s, y * c - x * s, z], 1)


def eyeball(c, r, look, n=16, m=10):
    """A dome facing `look`, uv laid flat across it."""
    look = norm(look); X = norm(np.cross([0, 1., 0], look)); Y = np.cross(look, X)
    V, N, U, T = [], [], [], []
    for i in range(m + 1):
        th = (i / m) * 1.75
        for j in range(n):
            a = j / n * 2 * np.pi; d = look * np.cos(th) + (X * np.cos(a) + Y * np.sin(a)) * np.sin(th)
            V.append(c + d * r); N.append(d); rr = th / 1.75 * .5; U.append((.5 + rr * np.cos(a), .5 + rr * np.sin(a)))
    for i in range(m):
        for j in range(n):
            a, b, cc, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
            T += [(a, d, cc), (a, cc, b)]
    V, N, T = np.array(V), np.array(N), np.array(T)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * N[T[:, 1]]).sum() < 0: T = T[:, ::-1]
    return V, N, np.array(U), T


def eye_tex(H, iris, iris2, pupil=(.3, .3), rim='#1a120c', white=None, k=1.):
    y, x = ((np.mgrid[0:H, 0:H] + .5) / H * 2 - 1) / k; y = -y; r = np.hypot(x, y); a = np.arctan2(y, x)
    fib = .5 + .5 * np.sin(a * 40 + 3 * np.sin(a * 7)) * np.sin(a * 23 + 1)
    col = mix(C(iris), C(iris2), ss(.2, .7, r)) * (.85 + .25 * fib)[..., None]
    col = mix(col, C(rim), ss(.62, .78, r))
    if white: col = mix(col, C(white), ss(.8, .9, r))
    p = np.hypot(x / pupil[0], y / pupil[1]); col = mix(col, C('#070606'), 1 - ss(.9, 1.05, p))
    col = col * (.55 + .45 * ss(.7, -.1, y))[..., None]  # shade of the upper lid
    col = mix(col, np.ones(3) * .95, 1 - ss(.07, .11, np.hypot(x + .25, y - .28)))
    return col.astype(np.float32)


def flat_tex(H, col, w=16, var=0.):
    r = np.random.default_rng(3); return np.clip(C(col) * (1 + var * r.normal(size=(H, w, 1))), 0, 1).astype(np.float32)


def tube(P, r, m=8, flat=1., up=(0, 1, 0), closed=False):
    P = np.asarray(P, float)
    if closed: P = np.concatenate([P, P[:1]])
    n = len(P); T = norm(np.gradient(P, axis=0)); r = np.broadcast_to(np.asarray(r, float), (n,))
    th = np.linspace(0, 2 * np.pi, m + 1); G = np.zeros((n, m + 1, 3)); N = np.zeros_like(G); U = np.zeros((n, m + 1, 2))
    X = norm(np.cross(T[0], up))
    for i in range(n):
        X = norm(X - T[i] * (X @ T[i])); Y = np.cross(T[i], X)
        d = np.cos(th)[:, None] * X + np.sin(th)[:, None] * Y
        G[i] = P[i] + (np.cos(th)[:, None] * X + np.sin(th)[:, None] * Y * flat) * r[i]; N[i] = d; U[i] = np.stack([np.full(m + 1, i / (n - 1)), th / 6.2832], 1)
    i = np.arange(n * (m + 1)).reshape(n, m + 1); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    t = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); v = G.reshape(-1, 3); nn = N.reshape(-1, 3)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (fn * nn[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return v, nn, U.reshape(-1, 2), t


def weights(S, V, soft):
    """Each point follows the bones of the solids nearest it."""
    D, add = S.owner(V); nb = len(S.bones); W = np.zeros((len(V), nb))
    d0 = D.min(1, keepdims=True)
    for j, o in enumerate(add): W[:, o[1]] = np.maximum(W[:, o[1]], np.exp(-(D[:, j] - d0[:, 0]) / soft))
    return W / W.sum(1, keepdims=True)


def blur_w(W, T, n=4):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(W), len(W))).tocsr(); M.data[:] = 1
    deg = np.asarray(M.sum(1))
    for _ in range(n): W = .5 * W + .5 * (M @ W) / deg
    return W


def occlusion(S, V, N, r):
    ao = np.zeros(len(V))
    for i, k in enumerate((.25, .5, 1., 2.)):
        d = r * k; ao += np.clip(S(V + N * d) / d, 0, 1) * (1.2 - .2 * i)
    return ao / 3.6


def assemble(B, aid, S, h, paint, extras, soft, groups, size=1024, strip=.125, bump=1., meta=None, tris=7000, focus=None, poses=None):
    V, N, T = mesh(S, h, tris, focus)
    W = blur_w(weights(S, V, soft), T, 5)
    D, add = S.owner(V); own = D.argmin(1); tags = sorted({o[3] for o in add})
    tag = np.array([tags.index(add[i][3]) for i in own])
    grp = np.array([groups.get(tags[t], 0) for t in tag])
    g = grp[T[:, 0]]
    src, uv, tri_ = unwrap(V, N, T, g, size, strip, lambda g: 1.7 if g == 1 else 1.)
    ao = occlusion(S, V, N, soft * 1.2)
    # how much of each tag lies at each point
    TM = np.zeros((len(V), len(tags))); d0 = D.min(1, keepdims=True)
    for j, o in enumerate(add):
        k = tags.index(o[3]); TM[:, k] = np.maximum(TM[:, k], np.exp(-(D[:, j] - d0[:, 0]) / (soft * .5)))
    TM /= TM.sum(1, keepdims=True)
    p = B.Part(V[src], N[src], uv, tri_, W[src], None, None, 'body')
    attr = np.concatenate([V, N, ao[:, None], TM], 1)[src]
    R, hit = B.raster(p, attr, size)
    # only paint where there is surface, and a margin round it
    near = ndimage.binary_dilation(hit, iterations=4)
    Q = R[near]; P, Nn, AO = Q[:, :3], norm(Q[:, 3:6]), Q[:, 6]
    tg = {t: Q[:, 7 + i] for i, t in enumerate(tags)}
    col, hgt, rough = paint(P, Nn, tg)
    col = col * (.45 + .55 * AO)[:, None]
    img = np.zeros((size, size, 3), np.float32); img[near] = col
    H = np.zeros((size, size), np.float32); H[near] = hgt; Ro = np.full((size, size), .85, np.float32); Ro[near] = rough
    ix = ndimage.distance_transform_edt(~near, return_distances=False, return_indices=True)
    img = img[ix[0], ix[1]]; H = H[ix[0], ix[1]]; Ro = Ro[ix[0], ix[1]]
    far = ndimage.distance_transform_edt(~near) > 10; img[far] = np.median(col, 0); H[far] = 0
    ex = Extra(size, strip); extras(ex, S, V, N, W)
    vs, ns, us, ts, ws = [p.v], [p.n], [p.uv], [p.t], [p.W]; off = len(p.v)
    for x0, im, rg in ex.tiles:
        hh, ww = im.shape[:2]; img[:hh, x0:x0 + ww] = im; Ro[:hh, x0:x0 + ww] = rg; H[:hh, x0:x0 + ww] = 0
    for v, n, u, t, w in ex.items:
        if isinstance(w, str): ww_ = np.zeros((len(v), len(S.bones))); ww_[:, S.bones.index(w)] = 1; w = ww_
        vs.append(v); ns.append(n); us.append(u); ts.append(t + off); ws.append(w); off += len(v)
    nm = normal_from(ndimage.gaussian_filter(H, .6), bump)
    half = size // 2
    dn = lambda a: B.up(a, half)
    nor = np.dstack([dn(nm[..., 0]), dn(nm[..., 1]), dn(Ro)])
    q = B.Part(np.concatenate(vs), np.concatenate(ns), np.concatenate(us), np.concatenate(ts), np.concatenate(ws), img, nor, 'body')
    q.spec = None; B.finish(q, nor[..., 2].copy()); q.cap = 120
    parts = [B.emit(pk := Pack(id=aid, bones=S.bones, par=S.par, joints=[[round(float(c), 4) for c in j] for j in S.J], beast=1, **(meta or {})), 'p0', q, 82)]
    parts[0]['fur'] = 1
    pk.meta['parts'] = parts
    if poses: pk.meta['poses'] = {k: f(Poser(S)).done() for k, f in poses.items()}
    print(aid, len(q.v), 'verts', len(q.t), 'tris')
    pk.save(f'{B.OUT}/cast/{aid}.bin')


def put(ex, geo, uvf, w):
    v, n, u, t = geo; ex.items.append((v, n, uvf(u[:, 0], u[:, 1]), t, w))


def onsurf(S, c, d, far=.2):
    """Where a ray from outside toward c first meets the surface."""
    d = norm(d); c = np.asarray(c, float); ts = np.linspace(far, 0, 400); P = c + ts[:, None] * d; v = S(P)
    i = np.argmax(v < 0); return P[i]


class Poser:
    """Works out a held pose bone by bone, in the frame of the world."""
    def __init__(s, S):
        s.S = S; n = len(S.bones); s.L = [np.eye(3) for _ in range(n)]; s.off = np.zeros(3); s.I = {b: i for i, b in enumerate(S.bones)}
    def fk(s):
        n = len(s.L); s.R = [None] * n; s.P = [None] * n
        for i in range(n):
            p = s.S.par[i]
            if p < 0: s.R[i] = s.L[i]; s.P[i] = s.S.J[i] + s.off
            else: s.R[i] = s.R[p] @ s.L[i]; s.P[i] = s.P[p] + s.R[p] @ (s.S.J[i] - s.S.J[p])
        return s
    def at(s, b): return s.fk().P[s.I[b]]
    def turn(s, b, rx=0., ry=0., rz=0.): s.L[s.I[b]] = Rotation.from_euler('XYZ', [rx, ry, rz]).as_matrix(); return s
    def world(s, b, R):
        s.fk(); i = s.I[b]; p = s.S.par[i]; s.L[i] = R if p < 0 else s.R[p].T @ R; return s
    def pitch(s, b, a): return s.world(b, Rotation.from_euler('X', a).as_matrix())
    def aim(s, b, child, d):
        """Points the bone from its joint toward `child` along world direction d."""
        s.fk(); i = s.I[b]; p = s.S.par[i]; rest = norm(s.S.J[s.I[child]] - s.S.J[i]) if isinstance(child, str) else norm(child)
        cur = s.R[p] @ rest; r, _ = Rotation.align_vectors([norm(d)], [cur])
        return s.world(b, r.as_matrix() @ s.R[p])
    def reach(s, b, mid, end, target, pole):
        s.fk(); i, j, k = s.I[b], s.I[mid], s.I[end]; a = np.linalg.norm(s.S.J[j] - s.S.J[i]); c = np.linalg.norm(s.S.J[k] - s.S.J[j])
        d = np.asarray(target) - s.P[i]; L = min(np.linalg.norm(d), (a + c) * .995); d = norm(d)
        al = (a * a - c * c + L * L) / (2 * L); h = np.sqrt(max(a * a - al * al, 0)); pole = np.asarray(pole, float); pn = norm(pole - d * (pole @ d))
        e = d * al + pn * h; s.aim(b, mid, e); return s.aim(mid, end, d * L - e)
    def done(s):
        return dict(off=[round(float(c), 4) for c in s.off], r={b: [round(float(c), 3) for c in Rotation.from_matrix(s.L[i]).as_euler('XYZ')] for i, b in enumerate(s.S.bones) if not np.allclose(s.L[i], np.eye(3))})


def floor():
    f = lambda P: P[..., 1] + 0.
    f.box = (A(-1, -1, -1), A(1, .02, 1)); return f


def collar_tex(H):
    W = 256; y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    col = C('#5a1c18') * np.ones((H, W, 3)) * (.92 + .08 * np.sin(x * 300 + y * 20))[..., None]
    cx = ((x * 20) % 1 - .5); cy = (1 - y - .5) * 3
    return mix(col, C('#a8a8a0'), ss(.24, .16, np.hypot(cx * 1.5, cy * 1.6))).astype(np.float32)


def ring_on(B, S, c, ax, w, th, n=36, far=.2):
    ax = norm(ax); X = A(1, 0, 0); Y = np.cross(ax, X); ring = []
    for a in np.linspace(0, 2 * np.pi, n, endpoint=False):
        d = X * np.cos(a) + Y * np.sin(a); ring.append(onsurf(S, c, d, far))
    ring = ndimage.uniform_filter1d(np.array(ring), 3, axis=0, mode='wrap'); out = norm(ring - c)
    G = np.array([ring + ax * dz * w + out * dr * th for dz, dr in ((-1, -.5), (-.9, 1), (.9, 1), (1, -.5))])
    G = np.concatenate([G, G[:, :1]], 1); v, t, u = B.grid(G, False); nn = B.vnorm(v, t)
    if (nn * (v - c)).sum() < 0: t = t[:, ::-1]; nn = -nn
    return v, nn, u, t


def blob(c, r, look, n=12, m=6):
    v, nn, u, t = eyeball(np.zeros(3), 1., look, n, m); return c + v * r, norm(nn / r), u, t


GROUPS = {'head': 1, 'muzzle': 1, 'jaw': 1, 'ear': 1, 'legL': 2, 'legR': 3, 'hindL': 4, 'hindR': 5, 'tail': 6}
tn = lambda i: 'Tail' + (str(i) if i else '')


def skeleton(S, spine, head, legs, tail, ear):
    """spine: pelvis, spine, spine1, spine2, neck, neck1, head. legs: six joints of the left side."""
    names = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Neck1', 'Head']
    for i, (n, p) in enumerate(zip(names, spine)): S.bone(n, names[i - 1] if i else None, A(0, *p))
    for sg, s in ((1, 'L'), (-1, 'R')):
        S.bone('Ear' + s, 'Head', head + A(*ear) * [sg, 1, 1])
        L = ['UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot']; par = ['Spine2', f'{s} UpperArm', f'{s} Forearm', 'Pelvis', f'{s} Thigh', f'{s} Calf']
        for n, p, j in zip(L, par, legs): S.bone(f'{s} {n}', p, A(*j) * [sg, 1, 1])
    for i in range(len(tail) - 1): S.bone(tn(i), 'Pelvis' if i == 0 else tn(i - 1), tail[i])
    return dict(zip(S.bones, S.J))


# ------------------------------------------------------------------ the dog
def dog(B, aid, o):
    """A Staffordshire bull terrier: deep chest, thick neck, broad skull and short muzzle."""
    S = Sculpt(); hc = A(0, .49, .335)
    tail = [A(0, .36, -.265), A(0, .345, -.33), A(0, .315, -.395), A(0, .285, -.455), A(0, .265, -.51)]
    J = skeleton(S, [(.33, -.17), (.335, -.08), (.335, .02), (.335, .12), (.36, .19), (.415, .245), (.465, .295)], hc,
                 [(.085, .30, .17), (.092, .195, .14), (.092, .065, .155), (.07, .31, -.19), (.085, .2, -.135), (.08, .105, -.235)], tail, (.058, .05, -.02))
    S.add(ball(A(0, .31, .115), (.115, .128, .15)), 'Spine2', .04)
    S.add(ball(A(0, .325, .0), (.1, .105, .14)), 'Spine1', .05)
    S.add(ball(A(0, .342, -.09), (.084, .08, .1)), 'Spine', .05)
    S.add(ball(A(0, .335, -.18), (.095, .088, .105)), 'Pelvis', .04)
    S.add(ball(A(0, .305, .215), (.088, .09, .07)), 'Spine2', .04)  # breast
    S.add(limb(A(0, .35, .15), A(0, .41, .235), .102, .09), 'Neck', .04)
    S.add(limb(A(0, .41, .235), A(0, .46, .295), .09, .076), 'Neck1', .03)
    # head
    S.add(ball(hc + A(0, .004, -.005), (.084, .066, .088)), 'Head', .03, 'head')
    S.both(lambda s: ball(hc + A(s * .05, -.03, -.005), (.05, .05, .06)), 'Head', .035, 'head')
    S.add(ball(hc + A(0, -.028, .095), (.046, .04, .062)), 'Head', .025, 'muzzle')
    S.both(lambda s: ball(hc + A(s * .02, -.05, .1), (.026, .026, .048)), 'Head', .018, 'muzzle')
    S.both(lambda s: ball(hc + A(s * .032, .028, .052), (.028, .02, .026)), 'Head', .025, 'head')
    S.add(limb(hc + A(0, -.062, .03), hc + A(0, -.068, .105), .03, .02), 'Head', .012, 'jaw')
    S.cut(limb(hc + A(0, .085, -.01), hc + A(0, .05, .09), .01), .02)
    eye = []
    for s in (1, -1):
        d = norm(A(s * .5, .12, .86)); e = onsurf(S, hc, d); R = facing(d, s * .15); eye.append((e - d * .0105, d, R))
        S.cut(ball(e + d * .002, (.016, .0105, .013), R), .006)
    for s, sd in ((1, 'L'), (-1, 'R')):  # rose ears, folded over and back
        b0 = hc + A(s * .055, .042, -.025)
        S.add(tri(b0 + A(-s * .015, .012, .01), b0 + A(s * .02, -.015, -.03), b0 + A(s * .04, .018, -.012), .009), 'Ear' + sd, .014, 'ear')
        S.add(tri(b0 + A(s * .0, .02, .012), b0 + A(s * .04, .018, -.012), b0 + A(s * .05, -.018, .018), .007), 'Ear' + sd, .01, 'ear')
    for s, sd in ((1, 'L'), (-1, 'R')):
        u, f, hnd = J[f'{sd} UpperArm'], J[f'{sd} Forearm'], J[f'{sd} Hand']
        S.add(limb(u + A(-s * .012, .05, -.02), f, .058, .04), f'{sd} UpperArm', .035, 'leg' + sd)
        S.add(limb(f, hnd, .038, .026), f'{sd} Forearm', .015, 'leg' + sd)
        S.add(limb(hnd, hnd + A(0, -.04, .012), .026, .027), f'{sd} Hand', .01, 'leg' + sd)
        S.add(ball(A(hnd[0], .022, hnd[2] + .028), (.033, .024, .042)), f'{sd} Hand', .012, 'leg' + sd)
        t, c, ft = J[f'{sd} Thigh'], J[f'{sd} Calf'], J[f'{sd} Foot']
        S.add(limb(t + A(0, .02, -.01), c, .07, .042), f'{sd} Thigh', .035, 'hind' + sd)
        S.add(limb(c, ft, .04, .023), f'{sd} Calf', .015, 'hind' + sd)
        S.add(limb(ft, A(ft[0], .03, ft[2] + .01), .023, .023), f'{sd} Foot', .01, 'hind' + sd)
        S.add(ball(A(ft[0], .021, ft[2] + .03), (.03, .023, .04)), f'{sd} Foot', .012, 'hind' + sd)
    rr = [.03, .022, .017, .013, .009]
    for i in range(4): S.add(limb(tail[i], tail[i + 1], rr[i], rr[i + 1]), tn(i), .02 if i == 0 else .005, 'tail')
    S.cut(floor(), .004)
    nose = onsurf(S, hc + A(0, -.022, .06), A(0, .18, 1), .3)

    white, patch, dark = C('#d6d1c6'), C(o.get('patch', '#8a5a38')), C('#4a3022')
    def paint(P, N, tg):
        x, y, z = P.T; q = P - hc
        n = fbm(P, 9, 1); fine = n3(P, 300, 5, (1, 1, .3)); fine2 = n3(P, 90, 6, (1, 1, .4))
        e1 = np.linalg.norm((q - A(.075, .03, -.01)) / A(.07, .09, .11), axis=1)
        e2 = np.linalg.norm((P - A(-.02, .42, -.13)) / A(.17, .13, .15), axis=1)
        m = ss(1.06, .94, np.minimum(e1, e2) + n * .35 + fine2 * .06)
        br = ss(-.3, .7, n3(P + n[..., None] * .02, 70, 9, (.3, .25, 1.6)))
        col = mix(white * np.ones_like(P), mix(patch, dark, br * .55), m)
        col = col * (1 + .025 * fine + .02 * fine2 + .03 * n)[:, None]
        col = mix(col, C('#c9a59a'), ss(-.3, -.8, N[:, 1]) * tg['body'] * .3)
        col = mix(col, C('#b98a80'), tg['ear'] * ss(0, .6, N[:, 2]) * .45)
        # the line of the lips
        ly = -.07 + .016 * ss(.12, .05, q[:, 2])
        lip = ss(.007, .002, np.abs(q[:, 1] - ly)) * ss(.05, .08, q[:, 2])
        col = mix(col, C('#2e2422'), lip * .8)
        col = mix(col, C('#8a7c78'), ss(.02, .0, np.abs(q[:, 1] - ly)) * ss(.05, .1, q[:, 2]) * .25)
        for e, d, R in eye:
            l = (P - e) @ R; r = np.hypot(l[:, 0] / 1.25, l[:, 1] / .85) + np.maximum(np.abs(l[:, 2]) - .015, 0)
            col = mix(col, C('#2a201c'), ss(.017, .012, r) * .85)
        col = mix(col, C('#3a2e2c'), ss(.026, .018, np.linalg.norm(P - nose, axis=1)) * .6)
        col = mix(col, C('#8a7a68'), ss(.05, .0, y) * .3)
        return col, fine * .3, np.full(len(P), .8)

    def extras(ex, S, V, N, W):
        H = int(ex.h * ex.S)
        et = ex.tile(eye_tex(H, '#5a3820', '#2e1c10', (.34, .34), k=1.2), .08)
        for e, d, R in eye: put(ex, eyeball(e, .0135, d, 12, 7), et, 'Head')
        nt = ex.tile(flat_tex(H, '#1e1a1a', 16, .05), .35)
        put(ex, blob(nose - A(0, .004, .011), A(.023, .016, .017), A(0, .2, 1)), nt, 'Head')
        ct = ex.tile(collar_tex(H), .45)
        put(ex, ring_on(B, S, J['Neck1'] + A(0, .005, .005), J['Head'] - J['Neck'], .016, .007), ct, 'Neck1')

    assemble(B, aid, S, .008, paint, extras, .018, GROUPS, 1024, .125, .25, dict(kind='dog'), tris=7000, focus=(hc, .1, 1.5))


# ------------------------------------------------------------------ the kitten
def kitten(B, aid, o):
    """A brown tabby kitten, big in the head and short in the leg."""
    S = Sculpt(); hc = A(0, .2, .108)
    tail = [A(0, .135, -.12), A(0, .145, -.16), A(0, .17, -.195), A(0, .205, -.215), A(0, .24, -.22), A(0, .268, -.212)]
    J = skeleton(S, [(.125, -.07), (.128, -.035), (.128, 0), (.13, .035), (.142, .062), (.16, .08), (.178, .092)], hc,
                 [(.027, .115, .048), (.028, .07, .04), (.027, .022, .048), (.029, .115, -.08), (.035, .072, -.058), (.031, .04, -.102)], tail, (.028, .03, -.008))
    S.add(ball(A(0, .125, .038), (.045, .05, .052)), 'Spine2', .02)
    S.add(ball(A(0, .122, -.005), (.046, .05, .055)), 'Spine1', .02)
    S.add(ball(A(0, .124, -.042), (.045, .048, .05)), 'Spine', .02)
    S.add(ball(A(0, .127, -.08), (.046, .048, .05)), 'Pelvis', .02)
    S.add(limb(A(0, .135, .058), A(0, .16, .08), .039, .036), 'Neck', .02)
    S.add(limb(A(0, .16, .08), A(0, .18, .095), .036, .035), 'Neck1', .015)
    S.add(ball(hc, (.056, .048, .049)), 'Head', .015, 'head')
    S.both(lambda s: ball(hc + A(s * .03, -.017, .012), (.032, .026, .03)), 'Head', .015, 'head')
    S.both(lambda s: ball(hc + A(s * .0115, -.019, .044), (.0145, .0115, .012)), 'Head', .008, 'muzzle')
    S.add(ball(hc + A(0, -.007, .043), (.011, .015, .014)), 'Head', .01, 'muzzle')
    S.add(ball(hc + A(0, -.032, .035), (.012, .008, .012)), 'Head', .008, 'muzzle')
    eye = []
    for s in (1, -1):
        d = norm(A(s * .44, .07, .9)); e = onsurf(S, hc + A(0, -.002, 0), d, .1); R = facing(d, s * .2)
        eye.append((e - d * .0095, norm(d + A(-s * .18, 0, .2)), R))
        S.cut(ball(e + d * .002, (.0135, .0105, .011), R), .004)
    for s, sd in ((1, 'L'), (-1, 'R')):
        a, b, c = hc + A(s * .012, .038, -.002), hc + A(s * .05, .01, -.014), hc + A(s * .046, .064, -.012)
        S.add(tri(a, b, c, .0045), 'Ear' + sd, .008, 'ear')
        m = (a + b + c) / 3; nrm = norm(np.cross(b - a, c - a)); nrm = nrm if nrm[2] > 0 else -nrm
        S.cut(tri(m + (a - m) * .6 + nrm * .006, m + (b - m) * .6 + nrm * .006, m + (c - m) * .7 + nrm * .006, .003), .003)
    for s, sd in ((1, 'L'), (-1, 'R')):
        u, f, hnd = J[f'{sd} UpperArm'], J[f'{sd} Forearm'], J[f'{sd} Hand']
        S.add(limb(u, f, .022, .0165), f'{sd} UpperArm', .015, 'leg' + sd)
        S.add(limb(f, hnd, .016, .014), f'{sd} Forearm', .008, 'leg' + sd)
        S.add(ball(A(hnd[0], .012, hnd[2] + .008), (.0175, .013, .02)), f'{sd} Hand', .006, 'leg' + sd)
        t, c, ft = J[f'{sd} Thigh'], J[f'{sd} Calf'], J[f'{sd} Foot']
        S.add(limb(t, c, .032, .021), f'{sd} Thigh', .015, 'hind' + sd)
        S.add(limb(c, ft, .019, .0135), f'{sd} Calf', .008, 'hind' + sd)
        S.add(limb(ft, A(ft[0], .015, ft[2] + .006), .0135, .0135), f'{sd} Foot', .006, 'hind' + sd)
        S.add(ball(A(ft[0], .012, ft[2] + .016), (.017, .013, .021)), f'{sd} Foot', .006, 'hind' + sd)
    for i in range(5): S.add(limb(tail[i], tail[i + 1], .015 - i * .001, .014 - i * .0012), tn(i), .01 if i == 0 else .003, 'tail')
    S.cut(floor(), .002)
    nose = onsurf(S, hc + A(0, -.009, .02), A(0, .05, 1), .1)
    TP = np.array(tail); TL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(TP, axis=0), axis=1))]
    dense = np.concatenate([TP[i] + (TP[i + 1] - TP[i]) * np.linspace(0, 1, 20)[:, None] for i in range(5)])
    dl = np.concatenate([TL[i] + (TL[i + 1] - TL[i]) * np.linspace(0, 1, 20) for i in range(5)])

    base, dark, pale, warm = C('#7e6c58'), C('#352b23'), C('#c4b8a4'), C('#957858')
    def paint(P, N, tg):
        from scipy.spatial import cKDTree
        x, y, z = P.T; q = P - hc; ax = np.abs(x); qa = np.abs(q[:, 0])
        n = fbm(P, 25, 11); n2 = fbm(P, 60, 21)
        fine = n3(P, 1400, 12, (1, 1, .2)); fine2 = n3(P, 600, 13, (1, .7, .25)); fine3 = n3(P, 500, 15, (.6, 1, .3))
        warp = n * .009 + n2 * .003 + fine2 * .0015
        legs = tg['legL'] + tg['legR'] + tg['hindL'] + tg['hindR']
        brk = ss(-.6, .3, fbm(P, 35, 31))
        s_body = ss(.0, .9, np.sin((z + warp + (y - .13) * .4 + ax * .2) * 190 + np.sign(x) * .8)) * (.45 + .55 * brk)
        s_body = np.maximum(s_body, ss(.013, .005, ax + warp * .5) * ss(.14, .16, y))
        s_leg = ss(.1, .9, np.sin((y + warp * .5) * 250)) * ss(.025, .045, y) * .8
        tl = dl[cKDTree(dense).query(P)[1]]
        s_tail = np.maximum(ss(-.1, .8, np.sin(tl * 190 + warp * 100)), ss(TL[-1] - .03, TL[-1] - .015, tl))
        # the tabby's M over the eyes, running back over the crown
        brow = ss(.1, .9, np.cos(qa * 420 + warp * 150 + q[:, 1] * 30)) * ss(.016, .03, q[:, 1] + warp) * ss(.04, .026, qa)
        cheek = ss(.2, 1., np.cos((q[:, 1] + .008 + (q[:, 2] - .02) * .35 + warp * .5) * 380)) * ss(.034, .046, qa) * ss(-.034, -.022, q[:, 1]) * ss(.006, -.004, q[:, 1]) * ss(-.04, -.01, q[:, 2])
        st = s_body * tg['body'] + s_leg * legs + s_tail * tg['tail'] + np.maximum(brow * .8, cheek * .7) * tg['head']
        under = np.clip(ss(-.1, -.8, N[:, 1]) * tg['body'] + ss(.05, .085, z) * ss(.04, .012, ax + warp) * ss(.165, .13, y) * tg['body'] + tg['muzzle'] * 1.2, 0, 1)
        under = np.maximum(under, ss(-.02, -.038, q[:, 1]) * ss(-.01, .02, q[:, 2]) * tg['head'])
        st = st * (1 - under * .85)
        col = mix(mix(base * np.ones_like(P), warm, ss(-.4, .6, n) * .6), dark, np.clip(st, 0, 1) * .8)
        col = mix(col, pale, under * .8)
        col = mix(col, pale * .9, ss(.028, .012, y + warp) * .6)
        for e, d, R in eye:
            l = (P - e) @ R; r = np.hypot(l[:, 0] / 1.2, l[:, 1] / .95) + np.maximum(np.abs(l[:, 2]) - .012, 0)
            col = mix(col, pale, ss(.02, .013, r) * .55); col = mix(col, C('#1e1814'), ss(.0125, .0105, r) * .8)
        col = mix(col, C('#a08078'), ss(.5, .8, tg['ear']) * ss(.3, .7, N[:, 2]) * .8)
        col = mix(col, dark, ss(.4, .7, tg['ear']) * ss(.05, .066, q[:, 1]) * .5)
        mouth = ss(.0018, .0006, np.abs(q[:, 1] + .0285 - qa * .25)) * ss(.013, .008, qa) * (q[:, 2] > .03) + ss(.0013, .0005, qa) * (q[:, 1] < -.012) * (q[:, 1] > -.029) * (q[:, 2] > .035)
        col = mix(col, C('#3a2a26'), np.clip(mouth, 0, 1) * .55)
        col = col * (1 + .07 * fine + .05 * fine2 + .04 * fine3)[:, None]
        return col, fine * .5 + fine2 * .3, np.full(len(P), .88)

    def extras(ex, S, V, N, W):
        H = int(ex.h * ex.S)
        et = ex.tile(eye_tex(H, '#a8a058', '#66703e', (.3, .4), '#2a2018', k=1.3), .08)
        for e, d, R in eye: put(ex, eyeball(e, .012, d, 14, 8), et, 'Head')
        nt = ex.tile(flat_tex(H, '#94625a'), .4)
        put(ex, blob(nose - A(0, .001, .0035), A(.0065, .0045, .005), A(0, .3, 1), 10, 5), nt, 'Head')
        wt = ex.tile(flat_tex(H, '#cfc8bc'), .5)
        for s in (1, -1):
            for i in range(5):
                r0 = hc + A(s * .017, -.018 - i * .002, .049 - i * .001)
                d = norm(A(s, .25 - i * .17, .15 - i * .08)); L = .05 + .008 * (i % 3)
                P = np.array([r0 + d * L * k + A(0, -.012 * k * k, 0) for k in np.linspace(0, 1, 6)])
                put(ex, tube(P, np.linspace(.0004, .00015, 6), 3), wt, 'Head')

    def sit(p):
        """Sitting up: haunches down, forelegs straight, tail curled round the feet."""
        p.off = A(0, .05 - .125, .04)
        p.pitch('Pelvis', -.9).pitch('Spine', -.9).pitch('Spine1', -.85).pitch('Spine2', -.7).pitch('Neck', -.35).pitch('Neck1', -.15).pitch('Head', .05)
        for s, sg in (('L', 1), ('R', -1)):
            sh = p.at(f'{s} UpperArm'); p.reach(f'{s} UpperArm', f'{s} Forearm', f'{s} Hand', A(sg * .022, .022, sh[2] + .02), (0, 0, -1)); p.pitch(f'{s} Hand', 0)
            hp = p.at(f'{s} Thigh'); p.reach(f'{s} Thigh', f'{s} Calf', f'{s} Foot', A(sg * .042, .016, hp[2] - .01), (sg * .3, .3, 1))
            p.aim(f'{s} Foot', A(0, -.025, .006), (0, -.05, 1))
        for i, d in enumerate([(.3, -.5, -1), (1, -.1, -.3), (.8, 0, .7), (.2, 0, 1), (-.6, 0, 1)]):
            p.aim(tn(i), tail[i + 1] - tail[i], d)
        return p
    assemble(B, aid, S, .004, paint, extras, .009, GROUPS, 1024, .125, .4, dict(kind='kitten', rest='sit'), tris=8000, focus=(hc, .06, 1.5), poses={'sit': sit})


def build(B, aid, o):
    {'dog': dog, 'kitten': kitten}[o['kind']](B, aid, o)
