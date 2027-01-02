"""Fast mesh accumulator for the act 3 set builder. All coordinates are game space (Y up, metres)."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats

TAU = math.tau


def hexc(c):
    if c is None: return (1.0, 1.0, 1.0)
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    if isinstance(c, (int, float)): return (c, c, c)
    return tuple(c)


def rotm(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z


FACES = {'w': (0, 0), 'e': (0, 1), 'b': (1, 0), 't': (1, 1), 'n': (2, 0), 's': (2, 1)}


class Buf:
    def __init__(s): s.v, s.n, s.uv, s.c, s.f, s.k = [], [], [], [], [], 0


class Geo:
    def __init__(s, seed=1):
        s.groups = {}; s.group = 'static'; s.M = np.eye(3); s.T = np.zeros(3); s.rng = random.Random(seed)
        s.meta = {}; s.detail = 1.0
        s.micro = 0.0; s.near = None   # automatic chamfer width, and an optional test of where it applies
        s.tier_ = ''; s.tint_ = None; s.done = []; s.lodk = {}   # device class being built for; callbacks run before export

    # ------------------------------------------------------------ frames
    @contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1):
        M0, T0 = s.M, s.T
        s.T = T0 + M0 @ np.array([x, y, z], float)
        S = np.diag(sc) if isinstance(sc, (tuple, list)) else np.eye(3) * sc
        s.M = M0 @ rotm(rx, ry, rz) @ S
        try: yield
        finally: s.M, s.T = M0, T0

    @contextmanager
    def node(s, name, **meta):
        g0, M0, T0 = s.group, s.M, s.T
        s.group = name; s.M = np.eye(3); s.T = np.zeros(3); s.meta[name] = meta
        try: yield
        finally: s.group, s.M, s.T = g0, M0, T0

    @contextmanager
    def tier(s, t):
        """Geometry built inside is drawn only on desktop high and ultra ('hi') or only elsewhere ('lo').
        It stays part of the current node. Build the costly version under 'hi' and a cheap stand-in under 'lo'."""
        o = s.tier_; s.tier_ = t or ''
        try: yield
        finally: s.tier_ = o

    @contextmanager
    def into(s, name, **meta):
        """Draw into another group without disturbing the current frame."""
        g0 = s.group; s.group = name
        if meta or name not in s.meta: s.meta[name] = {**s.meta.get(name, {}), **meta}
        try: yield
        finally: s.group = g0

    @contextmanager
    def tint(s, col):
        """Multiply the colour of everything built inside."""
        o = s.tint_; c = np.array(hexc(col)); s.tint_ = c if o is None else o * c
        try: yield
        finally: s.tint_ = o

    @contextmanager
    def frame(s, M, T=(0, 0, 0)):
        """Arbitrary transform inside the current frame."""
        M0, T0 = s.M, s.T; s.T = T0 + M0 @ np.array(T, float); s.M = M0 @ np.asarray(M, float)
        try: yield
        finally: s.M, s.T = M0, T0

    def r(s, a=0.0, b=1.0): return s.rng.uniform(a, b)
    def pick(s, l): return s.rng.choice(l)

    def buf(s, m):
        return s.groups.setdefault(s.group + '@' + s.tier_ if s.tier_ else s.group, {}).setdefault(m, Buf())

    def world(s, p): return s.T + s.M @ np.array(p, float)

    # ------------------------------------------------------------ raw
    def add(s, m, V, N, UV, F, col=None):
        t = mats.T[m]; b = s.buf(mats.key(m)); V = np.asarray(V, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3)
        W = V @ s.M.T + s.T
        Nw = N @ s.M.T; l = np.linalg.norm(Nw, axis=1, keepdims=True); Nw = Nw / np.maximum(l, 1e-9)
        UV = np.asarray(UV, float).reshape(-1, 2)
        if t['size']: UV = UV / t['size']
        F = np.asarray(F, int).reshape(-1, 3)
        if np.linalg.det(s.M) < 0: F = F[:, ::-1]
        c = np.asarray(col if isinstance(col, np.ndarray) else hexc(col), float)
        if t['k'] != 'e':
            c = c * np.array(hexc(t['tint']))
            if s.tint_ is not None: c = c * s.tint_
        if c.ndim == 1: c = np.tile(c, (len(V), 1))
        b.v.append(W); b.n.append(Nw); b.uv.append(UV); b.c.append(c); b.f.append(F + b.k); b.k += len(V)

    def quad(s, m, a, b, c, d, col=None, uv=None, sub=0):
        """Quad a-b-c-d counter-clockwise seen from the front; a=bottom-left, b=bottom-right."""
        a, b, c, d = (np.array(p, float) for p in (a, b, c, d))
        n = np.cross(b - a, d - a); l = np.linalg.norm(n)
        if l < 1e-10: n = np.cross(c - b, d - b); l = np.linalg.norm(n)
        if l < 1e-10: return
        n /= l
        w, h = np.linalg.norm(b - a), np.linalg.norm(d - a)
        if uv is None:
            # world-anchored planar mapping so neighbouring faces line up
            nw = s.M @ n; ax = int(np.argmax(np.abs(nw)))
            W = np.array([s.world(p) for p in (a, b, c, d)])
            if ax == 1: U = W[:, [0, 2]] * [1, -1]
            elif ax == 0: U = np.stack([-W[:, 2] * np.sign(nw[0]), W[:, 1]], 1)
            else: U = np.stack([W[:, 0] * np.sign(nw[2]), W[:, 1]], 1)
        else: U = np.array(uv, float)
        if sub and (w > sub * 1.3 or h > sub * 1.3):
            nx, ny = max(1, round(w / sub)), max(1, round(h / sub))
            i, j = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1)); i = i.reshape(-1, 1); j = j.reshape(-1, 1)
            bl = lambda A, B, C, D: (A * (1 - i) + B * i) * (1 - j) + (D * (1 - i) + C * i) * j
            V = bl(a, b, c, d); UV = bl(*U)
            idx = np.arange((nx + 1) * (ny + 1)).reshape(ny + 1, nx + 1)
            q0, q1, q2, q3 = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
            s.add(m, V, np.tile(n, (len(V), 1)), UV, np.concatenate([np.stack([q0, q1, q2], 1), np.stack([q0, q2, q3], 1)]), col)
        else:
            s.add(m, [a, b, c, d], [n] * 4, U, [[0, 1, 2], [0, 2, 3]], col)

    def panel(s, m, x, y, z, w, h, col=None, uv=(0, 0, 1, 1)):
        """Upright quad facing +Z centred at x,y."""
        u0, v0, u1, v1 = uv
        s.quad(m, (x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), col, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def flat(s, m, x0, z0, x1, z1, y, col=None, sub=0, down=False, uv=None):
        if down: s.quad(m, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), col, uv, sub)
        else: s.quad(m, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), col, uv, sub)

    # ------------------------------------------------------------ boxes
    def box(s, m, x, y, z, w, h, d, col=None, bev=0.0, skip='', sub=0):
        """Box standing on y (base centre). skip: letters of faces to omit (t b n s e w)."""
        x0, x1, y0, y1, z0, z1 = x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2
        s.ext(m, x0, y0, z0, x1, y1, z1, col, bev, skip, sub)

    def cbox(s, m, x, y, z, w, h, d, col=None, bev=0.0, skip=''):
        s.box(m, x, y - h / 2, z, w, h, d, col, bev, skip)

    def ext(s, m, x0, y0, z0, x1, y1, z1, col=None, bev=0.0, skip='', sub=0):
        if x1 < x0: x0, x1 = x1, x0
        if y1 < y0: y0, y1 = y1, y0
        if z1 < z0: z0, z1 = z1, z0
        if min(x1 - x0, y1 - y0, z1 - z0) <= 1e-6: return
        if bev > 0 and s.detail > 0.3:
            return s._bev(m, x0, y0, z0, x1, y1, z1, min(bev, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2), col)
        if s.micro and bev == 0 and not sub and s._micro(m, np.array([x0, y0, z0], float), np.array([x1, y1, z1], float), col, skip): return
        q = lambda *p: s.quad(m, *p, col=col, sub=sub)
        if 's' not in skip: q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))
        if 'n' not in skip: q((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
        if 'e' not in skip: q((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1))
        if 'w' not in skip: q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0))
        if 't' not in skip: q((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0))
        if 'b' not in skip: q((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1))

    # ------------------------------------------------------------ micro-bevels
    @contextmanager
    def sharp(s, on=True):
        """Leave boxes built inside this block with hard edges (distant or hidden geometry)."""
        o = s.micro; s.micro = 0 if on else o
        try: yield
        finally: s.micro = o

    def _micro(s, m, lo, hi, col, skip):
        """Small chamfer on the exposed edges of an ordinary box. Returns False when the box is left hard."""
        t = mats.T[m]
        if t['k'] not in mats.CLASS or t.get('nobevel') or t['tex'] in ('fabric', 'carpet', 'carpet2', 'brocade') or (t['tex'] or '').startswith('fac'): return False
        sc = float(np.linalg.norm(s.M[:, 0])); d = (hi - lo) * sc; a, b, c = sorted(d)
        if a < 0.012 or b < 0.035 or c > 30: return False
        if s.near is not None and not s.near(s.T + s.M @ ((lo + hi) / 2), c): return False
        w = min(s.micro, a * 0.22, max(0.004, b * 0.12)) / sc
        has = [[True, True] for _ in range(3)]
        for ch, (ax, sd) in FACES.items():
            if ch in skip: has[ax][sd] = False
        # Long members are chamfered along their length only.
        along = int(np.argmax(d)) if c > 6 * b and c > 0.8 else -1
        cut = lambda i, j: has[i[0]][i[1]] and has[j[0]][j[1]] and (along < 0 or along not in (i[0], j[0]))
        V, N, UV, F = [], [], [], []
        ctr = (lo + hi) / 2; P = (lo, hi)
        def vid(corner, ax):
            p = np.array([P[corner[i]][i] for i in range(3)], float); n = np.zeros(3); n[ax] = corner[ax] * 2 - 1
            for o in range(3):
                if o != ax and cut((ax, corner[ax]), (o, corner[o])): p[o] -= (corner[o] * 2 - 1) * w
            return p, n
        def face(pts, ax, sg):
            ns = np.array([n for _, n in pts]); pts = np.array([p for p, _ in pts]); k = len(V)
            W = pts @ s.M.T + s.T; nw = s.M @ (np.eye(3)[ax] * sg); wa = int(np.argmax(np.abs(nw)))
            if wa == 1: U = W[:, [0, 2]] * [1, -1]
            elif wa == 0: U = np.stack([-W[:, 2] * np.sign(nw[0]), W[:, 1]], 1)
            else: U = np.stack([W[:, 0] * np.sign(nw[2]), W[:, 1]], 1)
            V.extend(pts); N.extend(ns); UV.extend(U)
            for i in range(1, len(pts) - 1):
                nn = np.cross(pts[i] - pts[0], pts[i + 1] - pts[0])
                if nn @ nn < 1e-16: continue
                F.append((k, k + i, k + i + 1) if nn @ (pts[0] - ctr) > 0 else (k, k + i + 1, k + i))
        ring = ((0, 0), (1, 0), (1, 1), (0, 1))
        def K(ax, t, o, u, v): k = [0, 0, 0]; k[ax] = t; k[o[0]] = u; k[o[1]] = v; return k
        any_cut = False
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for sd in (0, 1):
                if not has[ax][sd]: continue
                if ax == along:   # end cap following the chamfered outline
                    n = np.zeros(3); n[ax] = sd * 2 - 1; pts = []
                    for i, (u, v) in enumerate(ring):
                        k = K(ax, sd, o, u, v); first = o[1] if ring[i - 1][0] != u else o[0]
                        pts += [((vid(k, j)[0]), n) for j in (first, o[0] if first == o[1] else o[1])]
                    face([q for i, q in enumerate(pts) if np.abs(q[0] - pts[i - 1][0]).sum() > 1e-9], ax, sd * 2 - 1)
                else: face([vid(K(ax, sd, o, u, v), ax) for u, v in ring], ax, sd * 2 - 1)
            for u, v in ring:
                if cut((o[0], u), (o[1], v)):
                    any_cut = True; c0, c1 = K(ax, 0, o, u, v), K(ax, 1, o, u, v)
                    face([vid(c0, o[0]), vid(c1, o[0]), vid(c1, o[1]), vid(c0, o[1])], o[0], u * 2 - 1)
        if not any_cut: return False
        if along < 0:
            for cx in (0, 1):
                for cy in (0, 1):
                    for cz in (0, 1):
                        k = (cx, cy, cz)
                        if all(has[i][k[i]] for i in range(3)): face([vid(k, i) for i in range(3)], 1, cy * 2 - 1)
        s.add(m, V, N, UV, F, col)
        return True

    def _bev(s, m, x0, y0, z0, x1, y1, z1, b, col):
        """Chamfered box with smoothed chamfer normals."""
        lo, hi = np.array([x0, y0, z0]), np.array([x1, y1, z1])
        V, N, F, UV = [], [], [], []
        # 3 vertices per corner, one per axis face
        idx = {}
        for cx in (0, 1):
            for cy in (0, 1):
                for cz in (0, 1):
                    sg = np.array([cx, cy, cz]) * 2 - 1; corner = np.where(sg > 0, hi, lo)
                    for ax in range(3):
                        p = corner - sg * b; p[ax] = corner[ax]; n = np.zeros(3); n[ax] = sg[ax]
                        idx[(cx, cy, cz, ax)] = len(V); V.append(p); N.append(n)
                        o = [i for i in range(3) if i != ax]; UV.append((p[o[0]], p[o[1]]))
        V = np.array(V); ctr = (lo + hi) / 2
        def poly(ids):
            for i in range(1, len(ids) - 1):
                a, bb, c = ids[0], ids[i], ids[i + 1]
                n = np.cross(V[bb] - V[a], V[c] - V[a])
                F.append((a, bb, c) if n @ (V[a] - ctr) > 0 else (a, c, bb))
        ring = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for sd in (0, 1):
                ids = []
                for u, v in ring:
                    k = [0, 0, 0]; k[ax] = sd; k[o[0]] = u; k[o[1]] = v; ids.append(idx[(*k, ax)])
                poly(ids)
            for u, v in ring:  # edge along ax
                def K(t, a2):
                    k = [0, 0, 0]; k[ax] = t; k[o[0]] = u; k[o[1]] = v; return idx[(*k, a2)]
                poly([K(0, o[0]), K(1, o[0]), K(1, o[1]), K(0, o[1])])
        for cx in (0, 1):
            for cy in (0, 1):
                for cz in (0, 1): poly([idx[(cx, cy, cz, a)] for a in range(3)])
        s.add(m, V, N, UV, F, col)

    def soft(s, m, x, y, z, w, h, d, col=None, r=0.05, n=2, puff=0.0):
        """Rounded box (cushions, upholstery) standing on y."""
        r = min(r, w / 2, h / 2, d / 2); half = np.array([w, h, d]) / 2; inner = half - r; c = np.array([x, y + h / 2, z])
        steps = [-1 + i / n for i in range(n)] + [0] + [i / n for i in range(1, n + 1)]
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for sd in (-1, 1):
                V, N, UV = [], [], []
                for a in steps:
                    for bb in steps:
                        p = np.zeros(3); p[ax] = sd
                        def coord(t, k):
                            # map steps to inner span plus rounded margin
                            if abs(t) < 1e-9: return 0.0, 0.0
                            return math.copysign(inner[k], t), math.copysign(math.tan((abs(t)) * math.pi / 4), t)
                        (ia, ta), (ib, tb) = coord(a, o[0]), coord(bb, o[1])
                        dirv = p.copy(); dirv[o[0]] = ta; dirv[o[1]] = tb; dirv /= np.linalg.norm(dirv)
                        base = np.zeros(3); base[ax] = sd * inner[ax]; base[o[0]] = ia; base[o[1]] = ib
                        P = base + dirv * r
                        if puff: P[ax] += sd * puff * (1 - abs(a)) * (1 - abs(bb))
                        V.append(P + c); N.append(dirv); UV.append((P[o[0]], P[o[1]]))
                k = len(steps); F = []
                V = np.array(V)
                for i in range(k - 1):
                    for j in range(k - 1):
                        q = i * k + j; t1 = (q, q + 1, q + k + 1); t2 = (q, q + k + 1, q + k)
                        for t in (t1, t2):
                            nn = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
                            if np.linalg.norm(nn) < 1e-12: continue
                            F.append(t if nn @ (V[t[0]] - c) > 0 else t[::-1])
                s.add(m, V, N, UV, F, col)

    # ------------------------------------------------------------ round things
    def lathe(s, m, x, y, z, prof, col=None, n=16, cap=True, a0=0.0, a1=TAU, sharp=50):
        """Revolve [(r, h), ...] bottom to top around the Y axis."""
        n = max(5, int(n * (0.6 + 0.4 * s.detail) * (s.lodk.get(s.tier_, 1.0))))
        P = np.array(prof, float); ang = np.linspace(a0, a1, n + 1); ca, sa = np.cos(ang), np.sin(ang)
        seg = np.diff(P, axis=0); L = np.linalg.norm(seg, axis=1); sn = np.stack([seg[:, 1], -seg[:, 0]], 1) / np.maximum(L, 1e-9)[:, None]
        vacc = np.concatenate([[0], np.cumsum(L)]); circ = max(P[:, 0].max(), 0.01) * (a1 - a0)
        V, N, UV, F = [], [], [], []; k = 0; cs = math.cos(math.radians(sharp))
        for i in range(len(seg)):
            if L[i] < 1e-7: continue
            for e in (0, 1):
                nn = sn[i].copy(); j = i - 1 if e == 0 else i + 1
                if 0 <= j < len(seg) and L[j] > 1e-7 and sn[i] @ sn[j] > cs: nn = nn + sn[j]; nn /= np.linalg.norm(nn)
                r, h = P[i + e]
                V.append(np.stack([x + ca * r, np.full(n + 1, y + h), z + sa * r], 1))
                N.append(np.stack([ca * nn[0], np.full(n + 1, nn[1]), sa * nn[0]], 1))
                UV.append(np.stack([np.linspace(0, circ, n + 1), np.full(n + 1, vacc[i + e])], 1))
            a = np.arange(n) + k; F.append(np.stack([a, a + n + 1, a + n + 2], 1)); F.append(np.stack([a, a + n + 2, a + 1], 1)); k += 2 * (n + 1)
        if cap and a1 - a0 > 6.2:
            for (r, h), sg in ((P[0], -1), (P[-1], 1)):
                if r < 1e-5: continue
                V.append(np.concatenate([[[x, y + h, z]], np.stack([x + ca * r, np.full(n + 1, y + h), z + sa * r], 1)]))
                N.append(np.tile([0, sg, 0], (n + 2, 1))); UV.append(np.concatenate([[[0, 0]], np.stack([ca * r, sa * r], 1)]))
                a = np.arange(n) + k + 1; c0 = np.full(n, k)
                F.append(np.stack([c0, a, a + 1], 1) if sg < 0 else np.stack([c0, a + 1, a], 1)); k += n + 2
        if V: s.add(m, np.concatenate(V), np.concatenate(N), np.concatenate(UV), np.concatenate(F), col)

    def cyl(s, m, x, y, z, r, h, col=None, n=14, r2=None, cap=True):
        s.lathe(m, x, y, z, [(r, 0), (r if r2 is None else r2, h)], col, n, cap)

    def ball(s, m, x, y, z, r, col=None, n=12, sy=1.0, sx=1.0, sz=1.0):
        k = max(4, n // 2); prof = [(math.sin(math.pi * i / k) * r, -math.cos(math.pi * i / k) * r) for i in range(k + 1)]
        with s.at(x, y, z, sc=(sx, sy, sz)): s.lathe(m, 0, 0, 0, prof, col, n, cap=False, sharp=80)

    def tube(s, m, pts, r, col=None, n=8, cap=True, closed=False):
        """Sweep a circle along a polyline. r may be a list."""
        if s.tier_ in s.lodk: n = max(3, round(n * s.lodk[s.tier_]))
        P = np.array(pts, float)
        if closed: P = np.concatenate([P, P[:1]])
        keep = [0] + [i for i in range(1, len(P)) if np.linalg.norm(P[i] - P[i - 1]) > 1e-6]; P = P[keep]
        if len(P) < 2: return
        R = np.array(r, float)[keep] if isinstance(r, (list, tuple, np.ndarray)) else np.full(len(P), r)
        T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        up = np.array([0, 1, 0.0]) if abs(T[0][1]) < 0.9 else np.array([1, 0, 0.0])
        A = np.cross(T[0], up); A /= np.linalg.norm(A)
        ang = np.linspace(0, TAU, n + 1); ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
        V, N, UV = [], [], []; acc = 0
        for i in range(len(P)):
            A = A - T[i] * (A @ T[i]); l = np.linalg.norm(A)
            A = A / l if l > 1e-6 else np.cross(T[i], [0.3, 0.5, 0.8])
            B = np.cross(T[i], A); d = ca * A + sa * B
            if i: acc += np.linalg.norm(P[i] - P[i - 1])
            V.append(P[i] + d * R[i]); N.append(d); UV.append(np.stack([ang * R[i], np.full(n + 1, acc)], 1))
        F = []
        for i in range(len(P) - 1):
            a = np.arange(n) + i * (n + 1); F += [np.stack([a, a + 1, a + n + 2], 1), np.stack([a, a + n + 2, a + n + 1], 1)]
        V = np.concatenate(V); N = np.concatenate(N); UV = np.concatenate(UV); F = np.concatenate(F)
        if cap and not closed:
            for i, sg in ((0, -1), (len(P) - 1, 1)):
                k = len(V); ring = V[i * (n + 1):(i + 1) * (n + 1)]
                V = np.concatenate([V, P[i:i + 1], ring]); N = np.concatenate([N, np.tile(T[i] * sg, (n + 2, 1))]); UV = np.concatenate([UV, np.zeros((n + 2, 2))])
                a = np.arange(n) + k + 1; c0 = np.full(n, k)
                F = np.concatenate([F, np.stack([c0, a, a + 1], 1) if sg > 0 else np.stack([c0, a + 1, a], 1)])
        s.add(m, V, N, UV, F, col)

    def rod(s, m, a, b, r, col=None, n=8, cap=True): s.tube(m, [a, b], r, col, n, cap)

    def torus(s, m, x, y, z, R, r, col=None, n=20, k=6, a0=0, a1=TAU):
        pts = [(x + math.cos(a) * R, y, z + math.sin(a) * R) for a in np.linspace(a0, a1, n + 1)]
        s.tube(m, pts, r, col, k, cap=a1 - a0 < 6.2)

    # ------------------------------------------------------------ extrusions and sheets
    def prism(s, m, poly, y0, y1, col=None, caps=True, smooth=False):
        """Extrude a polygon [(x,z)...] vertically."""
        P = np.array(poly, float)
        area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        if area > 0: P = P[::-1]
        n = len(P); acc = 0
        for i in range(n):
            a, b = P[i], P[(i + 1) % n]; l = np.linalg.norm(b - a)
            s.quad(m, (a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), col, [(acc, y0), (acc + l, y0), (acc + l, y1), (acc, y1)]); acc += l
        if caps:
            tri = earclip(P)
            for yy, sg in ((y1, 1), (y0, -1)):
                V = np.stack([P[:, 0], np.full(n, yy), P[:, 1]], 1); F = []
                for t in tri:
                    nn = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]]); F.append(t if nn[1] * sg > 0 else t[::-1])
                s.add(m, V, np.tile([0, sg, 0], (n, 1)), P, F, col)

    def slab2d(s, m, poly, z0, z1, col=None, caps=True):
        """Extrude a polygon [(x,y)...] along Z."""
        with s.at(rx=math.pi / 2):  # local y -> z, local z -> -y
            s.prism(m, [(px, -py) for px, py in poly], z0, z1, col, caps)

    def side2d(s, m, poly, x0, x1, col=None, caps=True):
        """Extrude a side profile [(z,y)...] along X."""
        M0 = s.M
        # local (x,y,z) -> (z_world=x? ) build mapping: local x->world z, local y->world x, local z->world y
        s.M = M0 @ np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0.0]])
        try: s.prism(m, poly, x0, x1, col, caps)
        finally: s.M = M0

    def mould(s, m, prof, a, b, col=None):
        """Sweep a profile [(out, up)...] along the horizontal line a->b; `out` points to the right of travel."""
        a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d)
        if L < 1e-5: return
        d /= L; nrm = np.array([-d[2], 0, d[0]])
        acc = 0
        for (o0, u0), (o1, u1) in zip(prof, prof[1:]):
            l = math.hypot(o1 - o0, u1 - u0)
            p = lambda e, o, u: e + nrm * o + np.array([0, u, 0])
            s.quad(m, p(a, o0, u0), p(b, o0, u0), p(b, o1, u1), p(a, o1, u1), col, [(0, acc), (L, acc), (L, acc + l), (0, acc + l)]); acc += l

    def sheet(s, m, f, nu, nv, col=None, uv=(1, 1), double=False):
        """Parametric surface f(u,v)->(x,y,z) with u,v in 0..1."""
        V = np.array([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], float)
        du = np.gradient(V, axis=1); dv = np.gradient(V, axis=0); N = np.cross(du, dv); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
        UV = np.array([[(i / nu * uv[0], j / nv * uv[1]) for i in range(nu + 1)] for j in range(nv + 1)])
        idx = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
        q0, q1, q2, q3 = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
        F = np.concatenate([np.stack([q0, q1, q2], 1), np.stack([q0, q2, q3], 1)])
        s.add(m, V, N, UV, F, col)
        if double: s.add(m, V, -N, UV, F[:, ::-1], col)

    def rock(s, m, x, y, z, r, col=None, sy=0.7, jit=0.3):
        """Low-poly irregular chunk."""
        pts = []
        for i in range(7):
            a = i / 7 * TAU; rr = r * s.r(1 - jit, 1 + jit); pts.append((math.cos(a) * rr, s.r(0, 0.3) * r, math.sin(a) * rr))
        top = [(p[0] * 0.6 + s.r(-.1, .1) * r, r * sy * s.r(1.0, 1.6), p[2] * 0.6) for p in pts]
        V, N, F = [], [], []
        c = np.array([0, r * 0.5, 0])
        def tri(a, b, d):
            a, b, d = map(np.array, (a, b, d)); n = np.cross(b - a, d - a)
            if n @ (a - c) < 0: b, d, n = d, b, -n
            k = len(V); V.extend([a, b, d]); N.extend([n] * 3); F.append((k, k + 1, k + 2))
        apex = (0, r * sy * 1.7, 0)
        for i in range(7):
            j = (i + 1) % 7; tri(pts[i], pts[j], top[j]); tri(pts[i], top[j], top[i]); tri(top[i], top[j], apex)
        V = np.array(V) + [x, y, z]; s.add(m, V, N, V[:, [0, 2]] + V[:, [1, 1]], F, col)


def earclip(P):
    n = len(P); idx = list(range(n)); out = []
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); sg = 1 if area > 0 else -1
    cr = lambda a, b, c: ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1; done = False
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cr(P[a], P[b], P[c]) <= 1e-12: continue
            if any(cr(P[a], P[b], P[k]) > 0 and cr(P[b], P[c], P[k]) > 0 and cr(P[c], P[a], P[k]) > 0 for k in idx if k not in (a, b, c)): continue
            out.append((a, b, c)); idx.pop(i); done = True; break
        if not done: break
    for i in range(1, len(idx) - 1): out.append((idx[0], idx[i], idx[i + 1]))
    return out
