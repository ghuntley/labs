"""Hard-surface modelling kit for props. Game space: Y up, front faces +Z, origin at the base centre.
Vertex channel w = (wear, 0, 0, occlusion)."""
import math, random, contextlib
import numpy as np
from kit import V, UP, nz, perp, rot, hexc, spline, noise3, Part, Model, save

GRAIN_U = {'wood_plank'}
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)


def euler(rx=0, ry=0, rz=0):
    """Rotation matrix, applied X then Y then Z."""
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def align(d):
    """Rotation taking +Y onto d."""
    d = nz(d); c = d[1]
    if c > .99999: return np.eye(3)
    if c < -.99999: return np.diag([1, -1, -1.])
    a = nz(np.cross(Y, d)); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + K * math.sqrt(1 - c * c) + K @ K * (1 - c)


class Prop:
    def __init__(s, name, seed=1):
        s.m = Model(name); s.r = random.Random(seed); s.T = [(np.eye(3), V(0, 0, 0))]; s.grp = ''; s.jit = .08; s.detail = True

    @property
    def meta(s): return s.m.meta

    @contextlib.contextmanager
    def at(s, pos=(0, 0, 0), rx=0, ry=0, rz=0, R=None, k=1.):
        R0, t0 = s.T[-1]; R1 = (euler(rx, ry, rz) if R is None else R) * (np.asarray(k) if not np.isscalar(k) else k)
        s.T.append((R0 @ R1, R0 @ V(pos) + t0))
        try: yield s
        finally: s.T.pop()

    @contextlib.contextmanager
    def group(s, name, pivot=(0, 0, 0)):
        """A separately movable part."""
        old = s.grp; s.grp = name + ':'; s.meta.setdefault('pivots', {})[name] = [round(float(v), 4) for v in pivot]
        try: yield s
        finally: s.grp = old

    def part(s, m): return s.m.part(s.grp + m)

    def col(s, c, j=None):
        j = s.jit if j is None else j
        return np.minimum(1, hexc(c) * (1 - s.r.uniform(0, j) * 1.5 if j else 1))

    def emit(s, m, P, N, UV, I, c=(1, 1, 1), wear=0.):
        """Appends a mesh given in the current frame."""
        R, t = s.T[-1]; P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3)
        W = P @ R.T + t
        Nm = np.linalg.inv(R).T if abs(np.linalg.det(R) - 1) > 1e-6 else R
        N = N @ Nm.T; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        I = np.asarray(I, int).reshape(-1, 3)
        if np.linalg.det(R) < 0: I = I[:, ::-1]
        part = s.part(m); b = len(part.p)
        C = np.broadcast_to(hexc(c), (len(P), 3)) if not (isinstance(c, np.ndarray) and c.ndim == 2) else c
        Wr = np.broadcast_to(np.asarray(wear, float), (len(P),))
        part.p += [tuple(v) for v in W]; part.n += [tuple(v) for v in N]; part.uv += [tuple(v) for v in np.asarray(UV, float).reshape(-1, 2)]
        part.c += [tuple(v) for v in C]; part.w += [(float(w), 0, 0, 1) for w in Wr]; part.i += (I + b).ravel().tolist()

    def grid(s, m, G, c=(1, 1, 1), uv=None, wrap=False, flip=False, wear=0., N=None, uvs=1.):
        """Surface through a (rows, cols, 3) grid. Front faces cross(col dir, row dir)."""
        G = np.asarray(G, float); R_, C_ = G.shape[:2]
        if N is None:
            dc = np.gradient(G, axis=1); dr = np.gradient(G, axis=0)
            if wrap: dc[:, 0] = dc[:, -1] = (G[:, 1] - G[:, -2]) * .5
            N = np.cross(dc, dr); l = np.linalg.norm(N, axis=2, keepdims=True)
            bad = l[..., 0] < 1e-12
            if bad.any():
                for i in range(R_):
                    if bad[i].all():
                        j = i + 1 if i + 1 < R_ and not bad[i + 1].all() else i - 1
                        N[i] = N[j].mean(0)
            N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12)
            if flip: N = -N
        if uv is None:
            u = np.concatenate([np.zeros((R_, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
            v = np.concatenate([np.zeros((1, C_)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
            uv = np.stack([u.mean(0, keepdims=True).repeat(R_, 0), -v.mean(1, keepdims=True).repeat(C_, 1)], 2) * uvs
        a = (np.arange(R_ - 1)[:, None] * C_ + np.arange(C_ - 1)[None]).ravel()
        I = np.concatenate([np.stack([a, a + 1, a + C_ + 1], 1), np.stack([a, a + C_ + 1, a + C_], 1)])
        if flip: I = I[:, ::-1]
        s.emit(m, G, N, uv, I, c.reshape(-1, 3) if isinstance(c, np.ndarray) and c.ndim == 3 else c, np.asarray(wear).ravel() if np.ndim(wear) else wear)

    # ------------------------------------------------------------ boxes
    def box(s, m, c, size, col=(1, 1, 1), bev=.012, grain=None, seg=1, taper=None, warp=0., cuts=None, j=None):
        """Bevelled box centred at c. taper=(kx, kz) scales the top. Grain runs along the longest side."""
        h = V(size) / 2; b = min(bev, h.min() * .45) * (1 if s.detail else 0); col = s.col(col, j)
        g = int(np.argmax(h)) if grain is None else grain
        off = np.array([s.r.uniform(0, 3), s.r.uniform(0, 3)]); seed = s.r.uniform(0, 50)
        P, N, UV, I, W = [], [], [], [], []
        if b > 0 and seg == 1 and not warp and not cuts:
            return s._chamfer(m, V(c), h, b, col, g, off, taper)
        def axis(k):
            n = cuts[k] if cuts else (max(1, min(6, int(h[k] * 2 / .35))) if warp else 1)
            inner = np.linspace(-h[k] + b, h[k] - b, n + 1)
            if b <= 0: return inner
            e = [b * (1 - math.tan(math.pi / 4 * (1 - (i + 1) / seg))) for i in range(seg)]
            return np.concatenate([[-h[k] + b - x for x in e[::-1]], inner, [h[k] - b + x for x in e]])
        for f in range(3):
            u, v = (f + 1) % 3, (f + 2) % 3
            for sg in (1, -1):
                A, B = axis(u), axis(v); base = len(P)
                for bb in B:
                    for aa in A:
                        p = np.zeros(3); p[f] = sg * h[f]; p[u] = aa; p[v] = bb
                        q = np.clip(p, -h + b, h - b); d = p - q; l = np.linalg.norm(d)
                        n = d / l if l > 1e-9 else np.eye(3)[f] * sg
                        w = 1 - abs(n[f]); P.append(q + n * b); N.append(n); W.append(min(1, w * 3.5))
                        al, ac = (u, v) if u == g else (v, u) if v == g else (u, v)
                        t = (p[al], p[ac]) if m in GRAIN_U else (p[ac], -p[al])
                        UV.append((t[0] + off[0], t[1] + off[1]))
                na = len(A)
                for i in range(len(B) - 1):
                    for k in range(na - 1):
                        a0 = base + i * na + k; q4 = [(a0, a0 + 1, a0 + na + 1), (a0, a0 + na + 1, a0 + na)]
                        I += q4 if sg > 0 else [t_[::-1] for t_ in q4]
        P = np.array(P); N = np.array(N)
        if taper is not None:
            t = (P[:, 1] / h[1] + 1) / 2; P[:, 0] *= 1 + (taper[0] - 1) * t; P[:, 2] *= 1 + (taper[1] - 1) * t
        if warp: P = P + warp * np.stack([noise3(P * 3 + o, seed) for o in (0, 7, 13)], 1)
        s.emit(m, P + V(c), N, UV, I, col, W)

    def _chamfer(s, m, c, h, b, col, g, off, taper):
        """44-triangle bevelled box; chamfer normals lean outward so edges catch light."""
        P, N, UV, I, W = [], [], [], [], []; idx = {}
        E = np.eye(3)
        for f in range(3):
            u, v = (f + 1) % 3, (f + 2) % 3
            al, ac = (u, v) if u == g else (v, u) if v == g else (u, v)
            for sg in (1, -1):
                q = []
                for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    sg3 = np.zeros(3); sg3[f] = sg; sg3[u] = su; sg3[v] = sv
                    p = sg3 * (h - b); p[f] = sg * h[f]
                    n = E[f] * sg
                    idx[(f, *sg3.astype(int))] = len(P); q.append(len(P)); P.append(p); N.append(n); W.append(.0)
                    t = (p[al], p[ac]) if m in GRAIN_U else (p[ac], -p[al]); UV.append((t[0] + off[0], t[1] + off[1]))
                I += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if sg > 0 else [(q[0], q[2], q[1]), (q[0], q[3], q[2])]
        P = np.array(P); N = np.array(N)
        # chamfer strips get their own vertices, shaded round
        CP, CN, CU = [], [], []
        def cv(i, toward):
            CP.append(P[i]); CN.append(nz(N[i] * .75 + toward * .45)); CU.append(UV[i]); return len(P) + len(CP) - 1
        def face(ids):
            pts = np.array([P[i] for i in ids]); ctr = pts.mean(0); out = nz(ctr / h)
            vs = [cv(i, out) for i in ids]
            if np.dot(np.cross(pts[1] - pts[0], pts[2] - pts[0]), out) < 0: vs = vs[::-1]
            I.append((vs[0], vs[1], vs[2]))
            if len(vs) == 4: I.append((vs[0], vs[2], vs[3]))
        def key(f, d): return idx[(f, d[0], d[1], d[2])]
        for f in range(3):
            u, v = (f + 1) % 3, (f + 2) % 3
            for a in (1, -1):
                for bb in (1, -1):
                    d0 = [0, 0, 0]; d0[u] = a; d0[v] = bb; d1 = list(d0); d0[f] = -1; d1[f] = 1
                    face([key(u, d0), key(v, d0), key(v, d1), key(u, d1)])
        for a in (1, -1):
            for bb in (1, -1):
                for cc in (1, -1): face([key(f, (a, bb, cc)) for f in range(3)])
        P = np.vstack([P, CP]); N = np.vstack([N, CN]); W = W + [1.] * len(CP)
        if taper is not None:
            t = (P[:, 1] / h[1] + 1) / 2; P[:, 0] *= 1 + (taper[0] - 1) * t; P[:, 2] *= 1 + (taper[1] - 1) * t
        s.emit(m, P + c, N, UV + CU, I, col, W)

    def beam(s, m, a, b, w, d=None, col=(1, 1, 1), bev=.01, **kw):
        a, b = V(a), V(b); L = np.linalg.norm(b - a)
        with s.at((a + b) / 2, R=align(b - a)): s.box(m, (0, 0, 0), (w, L, d or w), col, bev, grain=1, **kw)

    def planks(s, m, c, size, n, along=0, across=2, gap=.008, col=(1, 1, 1), bev=.008, rough=.01, **kw):
        """A slab split into n boards."""
        c, size = V(c), V(size); w = size[across] / n
        for i in range(n):
            p = c.copy(); sz = size.copy(); p[across] += (i - (n - 1) / 2) * w; sz[across] = w - gap
            sz[along] -= s.r.uniform(0, rough * 2); p[along] += s.r.uniform(-rough, rough) * .5
            th = 3 - along - across; p[th] += s.r.uniform(-rough, rough) * .2
            s.box(m, p, sz, col, bev, grain=along, **kw)

    # ------------------------------------------------------------ turned and swept
    def lathe(s, m, prof, c=(0, 0, 0), col=(1, 1, 1), n=16, sharp=40, a0=0., a1=2 * math.pi, wear=0., mod=None, colf=None, j=None, uvs=1., swap=False):
        """prof [(r, y)] running up the outside. Corners sharper than `sharp` degrees stay crisp. mod(a, y, r)->r."""
        col = s.col(col, j); prof = [tuple(p) for p in prof]
        # split into smooth runs
        runs, cur = [], [prof[0]]
        for i in range(1, len(prof)):
            cur.append(prof[i])
            if i < len(prof) - 1:
                d0 = np.subtract(prof[i], prof[i - 1]); d1 = np.subtract(prof[i + 1], prof[i])
                l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1)
                if l0 < 1e-9 or l1 < 1e-9: continue
                if np.dot(d0, d1) / (l0 * l1) < math.cos(math.radians(sharp)): runs.append(cur); cur = [prof[i]]
        runs.append(cur)
        A = np.linspace(a0, a1, n + 1); L = 0; R0 = max(p[0] for p in prof); off = s.r.uniform(0, 2)
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        for run in runs:
            if len(run) < 2: continue
            G = np.zeros((len(run), n + 1, 3)); UV = np.zeros((len(run), n + 1, 2)); C = np.zeros((len(run), n + 1, 3)); Nm = np.zeros_like(G)
            for i, (r, y) in enumerate(run):
                if i: L += math.hypot(r - run[i - 1][0], y - run[i - 1][1])
                p0, p1 = run[max(i - 1, 0)], run[min(i + 1, len(run) - 1)]; dr, dy = p1[0] - p0[0], p1[1] - p0[1]; l = math.hypot(dr, dy) or 1
                rr = np.array([mod(a, y, r) for a in A]) if mod else np.full(n + 1, r)
                # angle runs clockwise seen from above so faces point outward
                ca, sa = np.cos(A), -np.sin(A)
                G[i] = np.stack([ca * rr, np.full(n + 1, y), sa * rr], 1) + V(c)
                Nm[i] = np.stack([ca * dy / l, np.full(n + 1, -dr / l), sa * dy / l], 1)
                uu, vv = A * max(R0, .02) * uvs + off, -L * uvs
                UV[i] = np.stack([vv + 0 * uu, uu], 1) if swap else np.stack([uu, vv + 0 * uu], 1)
                C[i] = [colf(a, y, r) for a in A] if colf else col
            s.grid(m, G, C, UV, wrap=full, wear=wear, N=None if mod else Nm)

    def cyl(s, m, a, b, r0, r1=None, col=(1, 1, 1), n=10, bev=0., caps=True, **kw):
        a, b = V(a), V(b); L = np.linalg.norm(b - a); r1 = r0 if r1 is None else r1
        if bev: prof = [(0, 0), (r0 - bev, 0), (r0, bev), (r1, L - bev), (r1 - bev, L), (0, L)]
        else: prof = ([(0, 0)] if caps else []) + [(r0, 0), (r1, L)] + ([(0, L)] if caps and r1 > 0 else [])
        with s.at(a, R=align(b - a)): s.lathe(m, prof, col=col, n=n, **kw)

    def ball(s, m, c, r, col=(1, 1, 1), n=12, k=(1, 1, 1), t0=0., t1=1., **kw):
        nv = max(4, n // 2 + 1)
        prof = [(r * math.sin(math.pi * t), -r * math.cos(math.pi * t)) for t in np.linspace(t0, t1, nv + 1)]
        with s.at(c, k=k): s.lathe(m, prof, col=col, n=n, sharp=80, **kw)

    def ring(s, m, c, R, r, col=(1, 1, 1), n=16, k=6, a0=0, a1=2 * math.pi, **kw):
        """Torus around Y."""
        prof = [(R + r * math.cos(t), r * math.sin(t)) for t in np.linspace(-math.pi, math.pi, k + 1)]
        s.lathe(m, prof, c, col, n, sharp=100, a0=a0, a1=a1, **kw)

    def tube(s, m, pts, r, col=(1, 1, 1), n=8, caps=True, flat=1., side=None, colf=None, j=None, wear=0., sq=False):
        pts = np.asarray(pts, float); K = len(pts); col = s.col(col, j)
        rad = np.broadcast_to(np.asarray(r, float), (K,))
        T = np.gradient(pts, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        Nn = perp(T[0]) if side is None else nz(V(side) - T[0] * np.dot(V(side), T[0]))
        A = np.linspace(0, 2 * math.pi, n + 1) + (math.pi / 4 if sq else 0)
        G = np.zeros((K, n + 1, 3)); C = np.zeros_like(G)
        for i in range(K):
            Nn = nz(Nn - T[i] * np.dot(Nn, T[i])); B = np.cross(T[i], Nn)
            G[i] = pts[i] + (np.cos(A)[:, None] * Nn + np.sin(A)[:, None] * B * flat) * rad[i]
            C[i] = colf(i / (K - 1)) if colf else col
        s.grid(m, G, C, wrap=True, wear=wear)
        if caps:
            for i, sg in ((0, -1), (K - 1, 1)):
                if rad[i] < 1e-5: continue
                P = np.vstack([pts[i], G[i, :-1]]); I = [(0, 1 + q, 1 + (q + 1) % n) for q in range(n)]
                if sg < 0: I = [t[::-1] for t in I]
                s.emit(m, P, np.tile(T[i] * sg, (n + 1, 1)), np.vstack([[0, 0], np.stack([np.cos(A[:-1]), np.sin(A[:-1])], 1) * rad[i]]), I, C[i, 0])

    def curve(s, m, pts, r, col=(1, 1, 1), seg=10, **kw):
        P = spline(pts, seg)
        if not np.isscalar(r): r = np.interp(np.linspace(0, 1, seg + 1), np.linspace(0, 1, len(r)), r)
        s.tube(m, P, r, col, **kw)

    # ------------------------------------------------------------ prisms and sheets
    def prism(s, m, outline, depth, c=(0, 0, 0), col=(1, 1, 1), bev=.008, j=None, grain=1):
        """Extrudes a 2D outline (x, y) along Z, centred on c."""
        import bmesh
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        O = np.asarray(outline, float)
        area = .5 * np.sum(O[:, 0] * np.roll(O[:, 1], -1) - np.roll(O[:, 0], -1) * O[:, 1])
        if area < 0: O = O[::-1]
        col = s.col(col, j); off = np.array([s.r.uniform(0, 3), s.r.uniform(0, 3)]); c = V(c); hd = depth / 2; b = min(bev, hd * .8)
        e = np.roll(O, -1, 0) - O; en = np.stack([e[:, 1], -e[:, 0]], 1); en /= np.maximum(np.linalg.norm(en, axis=1, keepdims=True), 1e-9)
        vn = en + np.roll(en, 1, 0); vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
        In = O - vn * b
        tris = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in In]]))
        uvf = lambda p: ((p[:, 1], p[:, 0]) if (m in GRAIN_U) == (grain == 1) else (p[:, 0], -p[:, 1]))
        K = len(O)
        for sg in (1, -1):
            P = np.c_[In, np.full(K, sg * hd)]
            I = tris if sg > 0 else tris[:, ::-1]
            # tessellate_polygon keeps winding of the input in most cases; enforce it
            if len(I):
                a_, b_, c_ = P[I[0]]; 
                if np.cross(b_ - a_, c_ - a_)[2] * sg < 0: I = I[:, ::-1]
            u, v = uvf(In); s.emit(m, P + c, np.tile([0, 0, sg], (K, 1)), np.c_[u, v] + off, I, col)
        L = 0
        for i in range(K):
            q = (i + 1) % K; l = np.linalg.norm(e[i]); n2 = en[i]
            def strip(A0, z0, A1, z1, nz_, w):
                P = np.array([[*A0[i], z0], [*A0[q], z0], [*A1[q], z1], [*A1[i], z1]])
                N = np.tile(nz(V(n2[0], n2[1], nz_)), (4, 1))
                s.emit(m, P + c, N, np.array([[z0, -L], [z0, -L - l], [z1, -L - l], [z1, -L]]) + off, [(0, 1, 2), (0, 2, 3)], col, w)
            strip(O, -hd + b, O, hd - b, 0, 0)
            if b > 0: strip(O, hd - b, In, hd, 1, 1); strip(In, -hd, O, -hd + b, -1, 1)
            L += l

    def sheet(s, m, f, nu, nv, col=(1, 1, 1), colf=None, both=False, uv=None, uvs=1.):
        """f(u, v)->point over 0..1."""
        G = np.array([[f(i / nu, k / nv) for i in range(nu + 1)] for k in range(nv + 1)], float)
        C = np.array([[colf(i / nu, k / nv) for i in range(nu + 1)] for k in range(nv + 1)], float) if colf else hexc(col)
        UV = np.array([[uv(i / nu, k / nv) for i in range(nu + 1)] for k in range(nv + 1)], float) if uv else None
        s.grid(m, G, C, UV, uvs=uvs)
        if both: s.grid(m, G, C, UV, flip=True, uvs=uvs)

    def cushion(s, m, c, size, col=(1, 1, 1), n=10, puff=.5, warp=0., j=None, colf=None):
        """Rounded soft box."""
        h = V(size) / 2; col = s.col(col, j); seed = s.r.uniform(0, 40)
        nv = max(4, n // 2 + 2); G = np.zeros((nv + 1, n + 1, 3)); C = np.zeros_like(G)
        sp = lambda x: np.sign(x) * abs(x) ** puff
        for i in range(nv + 1):
            t = -math.pi / 2 + math.pi * i / nv
            for k in range(n + 1):
                a = -2 * math.pi * k / n
                d = V(sp(math.cos(t)) * sp(math.cos(a)), sp(math.sin(t)), sp(math.cos(t)) * sp(math.sin(a)))
                p = d * h
                if warp: p = p + d * warp * float(noise3(p * 6, seed))
                G[i, k] = p + V(c); C[i, k] = colf(d) if colf else col
        s.grid(m, G, C, wrap=True)

    def rock(s, m, c, r, col=(1, 1, 1), n=8, rough=.25, k=(1, 1, 1)):
        seed = s.r.uniform(0, 60); nv = max(4, n * 2 // 3); G = np.zeros((nv + 1, n + 1, 3))
        for i in range(nv + 1):
            t = math.pi * i / nv
            for q in range(n + 1):
                a = -2 * math.pi * (q % n) / n; d = V(math.sin(t) * math.cos(a), -math.cos(t), math.sin(t) * math.sin(a))
                G[i, q] = V(c) + d * r * (1 + rough * float(noise3(d * 1.6, seed)) + rough * .4 * float(noise3(d * 3.7, seed))) * V(k)
        s.grid(m, G, s.col(col, .15), wrap=True)

    def link(s, m, c, R_, L, W, r, col=(1, 1, 1), n=8, k=4):
        """One chain link lying along local Y in frame R_."""
        pts = []
        for i in range(n + 1):
            a = 2 * math.pi * i / n; y = math.sin(a); x = math.cos(a)
            pts.append(V(x * W, y * W + (L if y > 0 else -L), 0))
        with s.at(c, R=R_): s.tube(m, pts, r, col, n=k, caps=False, side=Z)

    def chain(s, m, pts, size=.06, col=(1, 1, 1)):
        pts = np.asarray(pts, float); seg = np.linalg.norm(np.diff(pts, axis=0), axis=1); acc = np.r_[0, np.cumsum(seg)]
        step = size * 1.25; N = max(1, int(acc[-1] / step)); col = hexc(col)
        for i in range(N):
            d = (i + .5) * acc[-1] / N; q = min(len(seg) - 1, np.searchsorted(acc, d) - 1); q = max(q, 0)
            p = pts[q] + (pts[q + 1] - pts[q]) * (d - acc[q]) / seg[q]
            s.link(m, p, align(pts[q + 1] - pts[q]) @ euler(ry=(i % 2) * math.pi / 2), size * .4, size * .32, size * .13, col)


def bake_ao(models, reach=None, rays=20, ground=True, strength=.85):
    """Per-vertex ambient occlusion into w[3], shared across the given models (parts of one prop)."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    verts, tris = [], []
    for M in models:
        for k, P in M.parts.items():
            if not P.i or k.split(':')[-1] in ('glow', 'glass', 'flame'): continue
            b = len(verts); verts += [Vector(p) for p in P.p]; I = P.i; tris += [(I[i] + b, I[i + 1] + b, I[i + 2] + b) for i in range(0, len(I), 3)]
    if not tris: return
    A = np.array([tuple(v) for v in verts]); ext = (A.max(0) - A.min(0)).max(); reach = reach or min(1.2, max(.08, ext * .35))
    if ground:
        b = len(verts); e = ext * 3; verts += [Vector(p) for p in ((-e, -.002, -e), (e, -.002, -e), (e, -.002, e), (-e, -.002, e))]; tris += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    bvh = BVHTree.FromPolygons(verts, tris)
    dirs = []
    for i in range(rays):
        u = (i + .5) / rays; a = i * 2.39996; r = math.sqrt(u); dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    cache = {}
    for M in models:
        for k, P in M.parts.items():
            if k.split(':')[-1] in ('glow', 'glass', 'flame'): continue
            for i, (p, n) in enumerate(zip(P.p, P.n)):
                key = (round(p[0], 3), round(p[1], 3), round(p[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1))
                o = cache.get(key)
                if o is None:
                    N = Vector(n).normalized(); T = N.orthogonal().normalized(); B = N.cross(T); o0 = Vector(p) + N * (reach * .01 + 1e-4); hit = 0.
                    for x, y, z in dirs:
                        h = bvh.ray_cast(o0, T * x + B * y + N * z, reach)
                        if h[0] is not None: hit += 1 - h[3] / reach * .7
                    o = cache[key] = 1 - strength * hit / rays
                w = P.w[i]; P.w[i] = (w[0], w[1], w[2], max(0, o) * w[3])
