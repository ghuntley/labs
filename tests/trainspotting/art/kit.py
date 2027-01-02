"""Geometry kit used inside Blender to model props and sets.
Coordinates are game space: Y up, metres. Faces wind counter-clockwise seen from outside."""
import math, random, json, os, gzip, struct, contextlib
import numpy as np

# metres per texture tile; 0 means explicit UVs
TILE = dict(grass=3, meadow=6, leaves=2.5, forest=3, mud=3, soil=3, path=2.5, gravel=2, road=5, asphalt=4, cobble=2.2, paving=3,
            ashlar=3, rubble=2.6, oldstone=2.6, drystone=2, mossstone=2.4, brick=2.2, flag=3, slab=3, checker=2.4, marble=2, parquet=2.4,
            boards=2.4, panel=2.2, wood=1.5, oak=1.5, planks=2, blackwood=2, siding=2, plaster=3, decay=3, slate=3, tiles=3, thatch=3,
            bark=1.6, bark2=1.4, birch=1.5, shingle=2, sand=3, leather=.8, velvet=.6, tweed=.5, linen=.6, carpet=1.5, rust=1.5, iron=2,
            knit=.4, fleece=.4, books=1.4, morris=1.1, chintz=.9, quilt=1.2, stone=1.5, cloth=.5)
# period surfaces
TILE.update(
    sandstone=3.2, sootstone=3.2, tenement=3, stockbrick=2, breezeblock=1.8, harling=1.6, render=2.5, concrete=3, concretefloor=3,
    peeling=2.4, wallpaper=1.06, wallpaper2=1.06, wallpaper3=1.06, wallpaper4=1.06, trainpaper=1.4, flock=0.9, woodchip=0.8,
    redcarpet=2, pubcarpet=1.8, lino=1.8, lino2=2, walltile=1.5, formica=0.6, ceilingtile=1.2, astroturf=2, heather=4, wettarmac=4,
    setts=2, baize=0.8, vinyl=0.5, moquette=0.5, shutter=2, plywood=2.4, goods=1.6, videos=1.1)


def col(c):
    if c is None: return np.ones(3)
    if isinstance(c, str):
        c = c.lstrip('#'); return (np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) / 255.) ** 2.2
    if isinstance(c, (int, float)): return np.full(3, float(c))
    return np.array(c, float)


_meta = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/trainspotting/js/gfx/meta.js')
AVG = {k: np.array(v) for k, v in json.loads(open(_meta).read().split('=', 1)[1].strip().rstrip(';'))['tex'].items()} if os.path.exists(_meta) else {}
# surfaces each owner added with more.py
MORE = {}
for _o in ('north', 'south', 'lead'):
    _p = os.path.join(os.path.dirname(_meta), 'more', _o + '.js')
    if os.path.exists(_p): MORE.update(json.loads(open(_p).read().split('export default', 1)[1].strip().rstrip(';')))
for _k, _v in MORE.items():
    TILE[_k] = _v.get('tile', 1)
    if 'avg' in _v: AVG[_k] = np.array(_v['avg'])
AVG['stone'] = AVG.get('plaster'); AVG['cloth'] = AVG.get('linen')  # dressed stone keeps the tone of plaster
# Worked materials take a small chamfer on every arris. Rough masonry stays square and gets its relief in the shader.
CHAMFER = {'wood', 'oak', 'panel', 'boards', 'planks', 'blackwood', 'paint', 'gloss', 'metal', 'gold', 'chrome', 'marble', 'stone', 'leather', 'matte', 'carpaint', 'rubber', 'slab', 'formica', 'vinyl', 'plywood', 'plastic', 'ceramic'}


def tintfor(mat, c):
    """A hex tint on a photographed surface names the colour it should average to."""
    t = col(c)
    if isinstance(c, str) and AVG.get(mat) is not None:
        k = .75 if mat in ('wood', 'planks', 'bark', 'bark2', 'leather', 'panel', 'boards', 'thatch') else .9
        return np.minimum(t * k / np.maximum(AVG[mat], .004), 12)
    return t


def V(*a): return np.array(a if len(a) == 3 else a[0], float)


def nrm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def rotY(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rotX(a):
    c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rotZ(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def basis(d, up=(0, 1, 0)):
    """Rotation taking +Y onto d."""
    y = nrm(d); r = np.array([1., 0, 0]) if abs(y[0]) < .9 else np.array([0, 0, 1.])
    x = nrm(r - y * (r @ y)); z = np.cross(x, y); return np.stack([x, y, z], 1)


class Mesh:
    def __init__(s, seed=1):
        s.g = {}; s.R = np.eye(3); s.T = np.zeros(3); s.stack = []; s.rng = random.Random(seed)
        s.mat, s.tint = 'matte', np.ones(3); s.sub = 0  # max edge for subdivision (baking)
        s.tag = 0; s.chamfer = .006; s.least = (.012, .05, .12); s.soft = {}  # soft: pieces whose edges are already rounded

    # ---- state
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, R=None):
        oR, oT = s.R, s.T
        L = rotY(ry) @ rotX(rx) @ rotZ(rz) if R is None else R
        L = L @ np.diag(np.broadcast_to(np.asarray(sc, float), 3))
        s.T = oT + oR @ V(x, y, z); s.R = oR @ L
        try: yield s
        finally: s.R, s.T = oR, oT

    @contextlib.contextmanager
    def use(s, mat, tint=None):
        o = s.mat, s.tint; s.mat, s.tint = mat, tintfor(mat, tint)
        try: yield s
        finally: s.mat, s.tint = o

    def m(s, mat, tint=None): s.mat, s.tint = mat, tintfor(mat, tint); return s

    def w(s, p): return np.asarray(p, float) @ s.R.T + s.T

    def yaw(s): f = s.R @ V(0, 0, 1); return math.atan2(f[0], f[2])

    # ---- raw
    def add(s, v, t, n=None, uv=None, c=None, mat=None, world=False):
        v = np.asarray(v, float).reshape(-1, 3); t = np.asarray(t, int).reshape(-1, 3)
        if not len(t): return
        mat = mat or s.mat
        if n is None: n = vnormals(v, t)
        n = np.asarray(n, float)
        if uv is None: uv = boxuv(v, n, TILE.get(mat, 1) or 1)
        if not world:
            v = v @ s.R.T + s.T; n = nrm(n @ np.linalg.inv(s.R))
            if np.linalg.det(s.R) < 0: t = t[:, ::-1]
        c = np.broadcast_to(s.tint if c is None else np.asarray(c, float), v.shape)
        s.g.setdefault(mat, []).append((v, n, np.asarray(uv, float), c, t))
        if s._soft: s.soft[(mat, len(s.g[mat]) - 1)] = s._soft

    _soft = 0

    def merge(s, o):
        for mat, L in o.g.items():
            for v, n, uv, c, t in L: s.add(v, t, n, uv, c, mat)

    def arrays(s):
        out = {}
        for mat, L in s.g.items():
            off = 0; T = []
            for v, n, uv, c, t in L: T.append(t + off); off += len(v)
            out[mat] = [np.concatenate([e[i] for e in L]) for i in range(4)] + [np.concatenate(T)]
        return out

    # ---- primitives
    def quad(s, a, b, c, d, uv=None, sub=None, flip=False):
        """a b c d counter-clockwise: a=bottom-left, b=bottom-right, c=top-right, d=top-left."""
        a, b, c, d = map(V, (a, b, c, d))
        n = nrm(np.cross(b - a, d - a)) if np.linalg.norm(np.cross(b - a, d - a)) > 1e-9 else nrm(np.cross(c - b, a - b))
        lu, lv = np.linalg.norm(b - a), np.linalg.norm(d - a)
        e = s.sub if sub is None else sub
        nu = max(1, math.ceil(lu / e - 1e-6)) if e else 1; nv = max(1, math.ceil(lv / e - 1e-6)) if e else 1
        if uv is None:
            k = TILE.get(s.mat, 1) or 1
            # continuous world-ish mapping
            wa, eu, ev = s.w(a), nrm(s.R @ (b - a)), nrm(s.R @ (d - a))
            u0, v0 = wa @ eu / k, wa @ ev / k
            uv = [(u0, v0), (u0 + lu / k, v0), (u0 + lu / k, v0 + lv / k), (u0, v0 + lv / k)]
        uv = np.asarray(uv, float)
        U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); U = U[..., None]; W = W[..., None]
        bl = lambda p, q, r, t: (p * (1 - U) + q * U) * (1 - W) + (t * (1 - U) + r * U) * W
        v = bl(a, b, c, d).reshape(-1, 3); uvs = bl(*uv).reshape(-1, 2)
        t = gridtri(nv + 1, nu + 1)
        if flip: t = t[:, ::-1]; n = -n
        s.add(v, t, np.broadcast_to(n, v.shape), uvs)

    def tri(s, a, b, c, uv=None):
        v = np.array([a, b, c], float); n = nrm(np.cross(v[1] - v[0], v[2] - v[0]))
        s.add(v, [[0, 1, 2]], np.broadcast_to(n, v.shape), uv)

    def poly(s, pts, uv=None):
        """Convex or simple planar polygon."""
        p = np.asarray(pts, float); n = nrm(np.cross(p[1] - p[0], p[2] - p[0]))
        if len(p) > 3:
            nn = sum(np.cross(p[i], p[(i + 1) % len(p)]) for i in range(len(p))); n = nrm(nn)
        t = triangulate(p, n)
        s.add(p, t, np.broadcast_to(n, p.shape), uv)

    def box(s, x0, y0, z0, x1, y1, z1, skip='', bev=0, sub=None):
        if x0 > x1: x0, x1 = x1, x0
        if y0 > y1: y0, y1 = y1, y0
        if z0 > z1: z0, z1 = z1, z0
        if bev > 0: return s.rbox(x0, y0, z0, x1, y1, z1, bev)
        if s.chamfer and s.mat in CHAMFER and bev == 0:
            d = sorted((x1 - x0, y1 - y0, z1 - z0))
            if d[0] >= s.least[0] and d[1] >= s.least[1] and d[2] >= s.least[2] and d[2] < 30 and s.near(): return s.ebox(x0, y0, z0, x1, y1, z1, min(s.chamfer * (2 if d[0] > .3 else 1), d[0] * .2), skip, sub)
        F = {'f': ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), 'b': ((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)),
             'r': ((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)), 'l': ((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)),
             't': ((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)), 'd': ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1))}
        for k, q in F.items():
            if k not in skip: s.quad(*q, sub=sub)

    def near(s, pad=12):
        """Whether the current frame lies close enough to where people walk to repay fine detail."""
        b = getattr(s, 'meta', {}).get('bounds')
        return getattr(s, 'indoor', True) or not b or (b[0] - pad < s.T[0] < b[2] + pad and b[1] - pad < s.T[2] < b[3] + pad)

    def ebox(s, x0, y0, z0, x1, y1, z1, r, skip='', sub=None):
        """Box with chamfered arrises. Edges against a skipped face stay square."""
        lo, hi = V(x0, y0, z0), V(x1, y1, z1)
        names = {(0, -1): 'l', (0, 1): 'r', (1, -1): 'd', (1, 1): 't', (2, -1): 'b', (2, 1): 'f'}
        has = {k: c not in skip for k, c in names.items()}
        ext = lambda i, g: hi[i] if g > 0 else lo[i]
        ins = lambda i, g: ext(i, g) - g * (r if has[(i, g)] else 0)
        k = TILE.get(s.mat, 1) or 1
        V_, N_, U_, T_ = [], [], [], []
        def put(P, Ns, ax):
            P = np.array(P); Ns = np.array(Ns, float); o = len(V_)
            f = np.cross(P[1] - P[0], P[2] - P[0]); idx = list(range(len(P)))
            if f @ Ns.sum(0) < 0: idx = idx[::-1]
            for q in range(1, len(P) - 1): T_.append((o + idx[0], o + idx[q], o + idx[q + 1]))
            V_.extend(P); N_.extend(Ns); U_.extend(P[:, ax] / k)
        def unit(i, g): e = np.zeros(3); e[i] = g; return e
        s._soft = 1
        for (i, g), on in has.items():
            if not on: continue
            a, b = (2, 0, 0)[i], (1, 2, 1)[i]  # laid out as on a plain box
            ga, gb = ((-1, 1), (-1, 1)) if np.cross(unit(a, 1), unit(b, 1))[i] * g > 0 else ((1, -1), (-1, 1)) if i != 1 else ((-1, 1), (1, -1))
            C = []
            for sa, sb in ((ga[0], gb[0]), (ga[1], gb[0]), (ga[1], gb[1]), (ga[0], gb[1])):
                p = np.zeros(3); p[i] = ext(i, g); p[a] = ins(a, sa); p[b] = ins(b, sb); C.append(p)
            s.quad(*C, sub=sub)
        s._soft = 2
        for i in range(3):
            for j in range(i + 1, 3):
                l = 3 - i - j
                for gi in (-1, 1):
                    for gj in (-1, 1):
                        if not (has[(i, gi)] and has[(j, gj)]): continue
                        P, Ns = [], []
                        for gl, side in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
                            p = np.zeros(3); p[l] = ins(l, gl)
                            if side == 0: p[i] = ext(i, gi); p[j] = ins(j, gj); Ns.append(unit(i, gi))
                            else: p[i] = ins(i, gi); p[j] = ext(j, gj); Ns.append(unit(j, gj))
                            P.append(p)
                        put(P, Ns, [l, j])
        for gx in (-1, 1):
            for gy in (-1, 1):
                for gz in (-1, 1):
                    G = (gx, gy, gz)
                    if not all(has[(i, G[i])] for i in range(3)): continue
                    P = []
                    for i in range(3):
                        p = np.array([ins(j, G[j]) for j in range(3)]); p[i] = ext(i, G[i]); P.append(p)
                    put(P, [unit(i, G[i]) for i in range(3)], [0, 1])
        if T_: s.add(V_, T_, N_, U_)
        s._soft = 0

    def cbox(s, x, y, z, w, h, d, **k):
        """Box centred in x,z standing on y."""
        s.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, **k)

    def rbox(s, x0, y0, z0, x1, y1, z1, r, seg=1):
        """Bevelled box with smooth normals on the bevel."""
        lo, hi = V(x0, y0, z0), V(x1, y1, z1); r = min(r, *((hi - lo) / 2 - 1e-4))
        if r <= 1e-4: return s.box(x0, y0, z0, x1, y1, z1)
        ilo, ihi = lo + r, hi - r
        # sample positions per axis
        def ax(i):
            a = [ilo[i] - r * math.tan(math.pi / 4 * (1 - j / seg)) for j in range(seg + 1)]
            b = [ihi[i] + r * math.tan(math.pi / 4 * (j / seg)) for j in range(seg + 1)]
            return np.array(a + b)
        A = [ax(i) for i in range(3)]
        vs, ns, ts, uvs = [], [], [], []; off = 0; k = TILE.get(s.mat, 1) or 1
        for f in range(3):
            for sg in (-1, 1):
                i, j = [(2, 1), (0, 2), (0, 1)][f]
                I, J = np.meshgrid(A[i], A[j]); P = np.zeros(I.shape + (3,))
                P[..., i] = I; P[..., j] = J; P[..., f] = hi[f] if sg > 0 else lo[f]
                P = P.reshape(-1, 3); C = np.clip(P, ilo, ihi); N = nrm(P - C); Q = C + N * r
                t = gridtri(len(A[j]), len(A[i]))
                fn = np.cross(Q[t[len(t) // 2, 1]] - Q[t[len(t) // 2, 0]], Q[t[len(t) // 2, 2]] - Q[t[len(t) // 2, 0]])
                e = np.zeros(3); e[f] = sg
                g0 = np.cross(P[t[0, 1]] - P[t[0, 0]], P[t[0, 2]] - P[t[0, 0]])
                if g0 @ e < 0: t = t[:, ::-1]
                vs.append(Q); ns.append(N); ts.append(t + off); uvs.append(np.stack([Q[:, i], Q[:, j]], 1) / k); off += len(Q)
        s.add(np.concatenate(vs), np.concatenate(ts), np.concatenate(ns), np.concatenate(uvs))

    def lathe(s, prof, seg=16, x=0, y=0, z=0, a0=0, a1=2 * math.pi, smooth=True, sz=1.0, cap=False):
        """prof: [(r, y), ...] bottom to top."""
        prof = np.asarray(prof, float); n = len(prof)
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        ang = np.linspace(a0, a1, seg + 1)
        k = TILE.get(s.mat, 1) or 1
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
        rmax = prof[:, 0].max()
        # per-segment normals, split at sharp corners
        d = np.diff(prof, axis=0); sn = nrm(np.stack([d[:, 1], -d[:, 0]], 1))
        rows = []  # (r,y,nr,ny,l)
        strips = [[]]
        for i in range(n - 1):
            n0 = sn[i]; n1 = sn[i]
            if smooth and i > 0 and sn[i] @ sn[i - 1] > .6: n0 = nrm(sn[i] + sn[i - 1])
            if smooth and i < n - 2 and sn[i] @ sn[i + 1] > .6: n1 = nrm(sn[i] + sn[i + 1])
            if strips[-1] and not (smooth and i > 0 and sn[i] @ sn[i - 1] > .6): strips.append([])
            if not strips[-1]: strips[-1].append((*prof[i], *n0, L[i]))
            strips[-1].append((*prof[i + 1], *n1, L[i + 1]))
        ca, sa = np.cos(ang), np.sin(ang)
        for st in strips:
            st = np.array(st); r = st[:, 0:1]
            v = np.stack([x + r * ca, np.broadcast_to(y + st[:, 1:2], (len(st), seg + 1)), z + r * sa * sz], -1).reshape(-1, 3)
            nn = np.stack([st[:, 2:3] * ca, np.broadcast_to(st[:, 3:4], (len(st), seg + 1)), st[:, 2:3] * sa], -1).reshape(-1, 3)
            uv = np.stack([np.broadcast_to(ang * rmax / k, (len(st), seg + 1)), np.broadcast_to(st[:, 4:5] / k, (len(st), seg + 1))], -1).reshape(-1, 2)
            t = gridtri(len(st), seg + 1)[:, ::-1]
            s.add(v, t, nn, uv)

    def cyl(s, x, y, z, r, h, seg=12, r2=None, caps=True):
        r2 = r if r2 is None else r2
        p = ([(0, 0)] if caps else []) + [(r, 0), (r2, h)] + ([(0, h)] if caps and r2 > 0 else [])
        s.lathe(p, seg, x, y, z, smooth=False)

    def rod(s, a, b, r, seg=8, r2=None, caps=True):
        a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d)
        if L < 1e-6: return
        with s.at(*a, R=basis(d)): s.cyl(0, 0, 0, r, L, seg, r2, caps)

    def beam(s, a, b, w, h=None, up=(0, 1, 0)):
        """Rectangular member from a to b."""
        a, b = V(a), V(b); h = h or w; d = b - a; L = np.linalg.norm(d); z = d / L
        up = V(up) if abs(z @ V(up)) < .99 else V(1, 0, 0)
        x = nrm(np.cross(up, z)); y = np.cross(z, x)
        with s.at(*a, R=np.stack([x, y, z], 1)): s.box(-w / 2, -h / 2, 0, w / 2, h / 2, L)

    def ball(s, x, y, z, r, seg=12, sy=1, sz=1, sx=1):
        m = max(4, seg // 2); prof = [(r * math.sin(math.pi * i / m), -r * sy * math.cos(math.pi * i / m)) for i in range(m + 1)]
        with s.at(x, y, z, sc=(sx, 1, sz)): s.lathe(prof, seg)

    def tube(s, path, r, seg=8, caps=False, closed=False):
        P = np.asarray(path, float); n = len(P); R = np.broadcast_to(np.asarray(r, float), (n,))
        T = nrm(np.gradient(P, axis=0))
        ref = V(0, 1, 0) if abs(T[0, 1]) < .9 else V(1, 0, 0)
        X = nrm(np.cross(T[0], ref)); ang = np.linspace(0, 2 * math.pi, seg + 1)
        vs, ns, uvs = [], [], []; L = 0; k = TILE.get(s.mat, 1) or 1
        for i in range(n):
            X = nrm(X - T[i] * (X @ T[i])); Z = np.cross(X, T[i])
            if i: L += np.linalg.norm(P[i] - P[i - 1])
            N = np.cos(ang)[:, None] * X + np.sin(ang)[:, None] * Z
            vs.append(P[i] + N * R[i]); ns.append(N); uvs.append(np.stack([ang * R.max() / k, np.full(seg + 1, L / k)], 1))
        v = np.concatenate(vs); nn = np.concatenate(ns); t = gridtri(n, seg + 1)
        f = np.cross(v[t[0, 1]] - v[t[0, 0]], v[t[0, 2]] - v[t[0, 0]])
        if f @ nn[t[0, 0]] < 0: t = t[:, ::-1]
        s.add(v, t, nn, np.concatenate(uvs))
        if caps:
            for i, sg in ((0, -1), (n - 1, 1)):
                ring = vs[i][:-1]; c = P[i]; vv = np.vstack([c, ring]); tt = np.array([[0, 1 + j, 1 + (j + 1) % seg] for j in range(seg)])
                f = np.cross(vv[1] - c, vv[2] - c)
                if f @ (T[i] * sg) < 0: tt = tt[:, ::-1]
                s.add(vv, tt, np.broadcast_to(T[i] * sg, vv.shape))

    def extrude(s, pts, z0, z1, caps=True, smooth=False):
        """Extrude a 2D outline in XY along Z."""
        p = np.asarray(pts, float)
        if area(p) < 0: p = p[::-1]
        n = len(p); k = TILE.get(s.mat, 1) or 1
        if smooth:
            q = np.vstack([p, p[:1]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
            v = np.vstack([np.c_[q, np.full(n + 1, z1)], np.c_[q, np.full(n + 1, z0)]])
            uv = np.vstack([np.c_[L / k, np.full(n + 1, z1 / k)], np.c_[L / k, np.full(n + 1, z0 / k)]])
            s.add(v, gridtri(2, n + 1)[:, ::-1], None, uv)
        else:
            for i in range(n):
                a, b = p[i], p[(i + 1) % n]
                s.quad((a[0], a[1], z1), (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1))
        if caps:
            t = triangulate2(p)
            s.add(np.c_[p, np.full(n, z1)], t, np.tile([0, 0, 1.], (n, 1)), p / k)
            s.add(np.c_[p, np.full(n, z0)], t[:, ::-1], np.tile([0, 0, -1.], (n, 1)), p / k)

    def extrude_x(s, pts, x0, x1):
        """Extrude a 2D outline in (z, y) along X."""
        with s.at(R=np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]])): s.extrude(pts, -x1, -x0)

    def prism(s, pts, y0, y1, caps=True, smooth=False):
        """Extrude a 2D outline in (x, z) along Y."""
        p = np.asarray(pts, float)
        R = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])  # local x->x, y->-z, z->y
        with s.at(R=R): s.extrude(np.c_[p[:, 0], -p[:, 1]], y0, y1, caps, smooth)

    def grid(s, G, uv=None, c=None, flip=False):
        G = np.asarray(G, float); r, cc, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, cc)
        if flip: t = t[:, ::-1]
        if uv is None:
            k = TILE.get(s.mat, 1) or 1
            du = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
            dv = np.concatenate([np.zeros((1, cc)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
            uv = np.stack([du, dv], -1) / k
        s.add(v, t, None, np.asarray(uv).reshape(-1, 2), None if c is None else np.asarray(c).reshape(-1, 3))

    def sheet(s, G, out, uv=None, c=None, both=False):
        """Grid whose front faces the direction `out` (a vector, or a callable from centroid)."""
        G = np.asarray(G, float); r, cc, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, cc)
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        o = out(v[t].mean(1)) if callable(out) else np.asarray(out, float)
        flip = (f * o).sum() < 0
        s.grid(G, uv, c, flip)
        if both: s.grid(G, uv, c, not flip)

    def face(s, pts, out, uv=None):
        """Planar polygon facing `out`."""
        p = np.asarray(pts, float); nn = sum(np.cross(p[i] - p[0], p[(i + 1) % len(p)] - p[0]) for i in range(1, len(p) - 1))
        if nn @ np.asarray(out, float) < 0:
            p = p[::-1]; uv = None if uv is None else uv[::-1]
        if len(p) == 4: s.quad(*p, uv=uv)
        else: s.poly(p, uv)

    def card(s, x, y, z, w, h, rect=(0, 0, 1, 1)):
        """Upright quad facing +Z centred at x, standing on y, with an atlas rect (u0,v0,u1,v1)."""
        u0, v0, u1, v1 = rect
        s.quad((x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y + h, z), (x - w / 2, y + h, z), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def gridtri(r, c):
    i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
    return np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, d], 1)])


def vnormals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], f)
    return nrm(n)


def boxuv(v, n, k):
    a = np.abs(n).argmax(1); uv = np.empty((len(v), 2))
    for i, (p, q) in enumerate(((2, 1), (0, 2), (0, 1))):
        m = a == i; uv[m] = v[m][:, [p, q]] / k
    return uv


def area(p): return .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])


def triangulate(p, n):
    ax = np.abs(n).argmax(); i, j = [(1, 2), (2, 0), (0, 1)][ax]
    q = p[:, [i, j]]; sg = 1 if n[ax] > 0 else -1
    return triangulate2(q * [1, sg])


def triangulate2(p):
    """Ear clipping."""
    p = np.asarray(p, float); idx = list(range(len(p)))
    if area(p) < 0: idx.reverse()
    out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1; done = False
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = p[i0], p[i1], p[i2]
            if cr(a, b, c) <= 1e-10: continue
            if any(cr(a, b, p[j]) > 0 and cr(b, c, p[j]) > 0 and cr(c, a, p[j]) > 0 for j in idx if j not in (i0, i1, i2)): continue
            out.append((i0, i1, i2)); idx.pop(k); done = True; break
        if not done: break
    if len(idx) >= 3: out += [(idx[0], idx[k], idx[k + 1]) for k in range(1, len(idx) - 1)]
    return np.array(out, int).reshape(-1, 3)


def arc(cx, cy, r, a0, a1, n=8): return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def gothic(w, h, n=6, k=1.0):
    """Outline of a pointed opening, base centred at origin. k=1 equilateral."""
    R = w * k; rise = math.sqrt(max(R * R - (R - w / 2) ** 2, 0)); sp = max(h - rise, 0)
    a = math.acos((R - w / 2) / R)
    right = [(w / 2 - R + R * math.cos(a * i / n), sp + R * math.sin(a * i / n)) for i in range(n + 1)]
    left = [(-x, y) for x, y in right[-2::-1]]
    return [(-w / 2, 0), (w / 2, 0)] + right + left


def roundarch(w, h, n=10):
    sp = h - w / 2; return [(-w / 2, 0), (w / 2, 0)] + arc(0, sp, w / 2, 0, math.pi, n)


def spline(pts, n=8):
    P = np.asarray(pts, float); P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        for j in range(n):
            t = j / n; a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
            out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-2]); return np.array(out)
