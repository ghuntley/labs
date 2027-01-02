"""Procedural costumes over the MakeHuman tights helper. Topology is fixed on
the reference frame; positions are refitted to every frame."""
import numpy as np
from scipy import sparse, ndimage
from scipy.spatial import cKDTree
from PIL import Image
from body import tris, normals, smooth, adjacency, NB
from rig import norm

PRI, SEC, TRIM, LEATHER, METAL, BROCADE, LINING = range(7)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


CUR = [None]


class G:
    """Accumulates pieces of one costume."""
    def __init__(s, K): s.K = K; s.pieces = []; s.outer = {}; CUR[0] = s
    def add(s, pos, tri, W, zone, uv, ao=None):
        n = len(next(iter(pos.values())))
        z = np.full(n, zone) if np.isscalar(zone) else np.asarray(zone)
        s.pieces.append(dict(pos=pos, tri=np.asarray(tri), W=W, zone=z, uv=uv, ao=np.ones(n) if ao is None else ao))
    def done(s):
        fr = list(s.pieces[0]['pos']); off = 0; T = []
        for p in s.pieces: T.append(p['tri'] + off); off += len(p['W'])
        cat = lambda k: np.concatenate([p[k] for p in s.pieces])
        return dict(kind='cloth', uv=cat('uv'), tri=np.concatenate(T), W=cat('W'), ao=cat('ao'), zone=cat('zone'),
                    pos={f: np.concatenate([p['pos'][f] for p in s.pieces]) for f in fr})


class Kit:
    def __init__(s, C):
        s.C = C; B = C.B; s.B = B; s.KI = C.KI
        idx = B.b.groups['helper-tights']; s.idx = idx
        s.q = np.array([[c[0] - idx[0] for c in f] for f in B.b.faces_of('helper-tights')])
        s.t = tris(s.q); s.A = adjacency(s.q, len(idx)); s.W = C.WC[idx]
        s.V = {n: F['v'][idx] for n, F in C.frames.items()}
        s.N = {n: normals(v, s.t) for n, v in s.V.items()}
        s.ref = s.V['man']; s.J = C.frames['man']['J']
        w = lambda *b: sum(s.W[:, s.KI[x]] for x in b)
        s.arm = w('upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR')
        s.leg = w('thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR')
        s.foot = w('footL', 'footR', 'toeL', 'toeR')
        # smoothed, slightly inflated base per frame
        s.S = {}
        for n, v in s.V.items():
            sm = smooth(v, s.A, 6, 0.5)
            s.S[n] = sm

    def w(s, *b): return sum(s.W[:, s.KI[x]] for x in b)

    # ---------------------------------------------------------- shell
    def shell(s, g, fr, sel, off=0.012, zone=PRI, loose=0.0, flare=0.0, folds=0.0, hem=True, baggy=0.0, sm=4, drape=0.0):
        """sel(v) -> bool per reference vertex. off may be a function of reference coords."""
        m = sel(s.ref)
        q = s.q[m[s.q].all(1)]
        used, inv = np.unique(q, return_inverse=True); q = inv.reshape(-1, 4); t = tris(q)
        A = adjacency(q, len(used))
        R = s.ref[used]
        o = off(R) if callable(off) else np.full(len(used), off)
        o = smooth(o[:, None], A, 2)[:, 0]
        arm = s.arm[used]; leg = s.leg[used]
        # boundary
        E = np.concatenate([q[:, [i, (i + 1) % 4]] for i in range(4)])
        key = np.sort(E, 1); _, ix, cnt = np.unique(key, axis=0, return_index=True, return_counts=True)
        bnd = E[ix[cnt == 1]]
        isb = np.zeros(len(used), bool); isb[bnd.ravel()] = True
        pos = {}; inner = {}
        for f in fr:
            J = s.C.frames[f]['J']; v = s.V[f][used]; n = s.N[f][used]
            base = v * 0.4 + s.S[f][used] * 0.6
            p = base + n * o[:, None]
            if sm: p = smooth(p, A, sm, 0.5)
            if drape:
                # cloth hangs from the chest instead of following the waist
                tor = (arm < 0.3) & (leg < 0.5)
                cy = J['upperChest'][1]
                cz = J['chest'][2] + 0.03
                ang = np.arctan2(p[:, 0], p[:, 2] - cz); rad = np.hypot(p[:, 0], p[:, 2] - cz)
                bins = ((ang + np.pi) / (2 * np.pi) * 24).astype(int) % 24
                for b in range(24):
                    ii = np.where(tor & (bins == b) & (p[:, 1] < cy + 0.05))[0]
                    ii = ii[np.argsort(-p[ii, 1])]; mx = 0
                    for i in ii:
                        mx = max(mx * 0.995, rad[i]); r2 = rad[i] + (mx - rad[i]) * drape
                        p[i, 0] = np.sin(ang[i]) * r2; p[i, 2] = cz + np.cos(ang[i]) * r2
                p = smooth(p, A, 2, 0.5)
            if flare or loose:
                sh, hd = J['upperArmL'], J['handL']
                u = np.clip((np.abs(p[:, 0]) - sh[0]) / (hd[0] - sh[0]), 0, 1.1)
                c = np.stack([p[:, 0], np.full(len(p), sh[1]), np.full(len(p), sh[2])], 1)
                d = p - c; k = (loose + flare * sstep(0.3, 1.0, u)) * sstep(0.3, 0.8, arm)
                r = np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
                p = p + d / r * k[:, None]
            if baggy:
                th = J['thighL']; sx = np.sign(p[:, 0]) * th[0]
                c = np.stack([sx, p[:, 1], np.full(len(p), th[2])], 1); d = p - c
                r = np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
                k = baggy * sstep(0.4, 0.9, leg) * sstep(J['footL'][1] + 0.02, J['shinL'][1], p[:, 1]) * (1 - sstep(th[1] - 0.15, th[1], p[:, 1]))
                p = p + d / r * k[:, None]
            if folds:
                nn = normals(p, t)
                wob = np.sin(R[:, 1] * 70 + np.sin(R[:, 0] * 23) * 2) * 0.5 + np.sin(np.abs(R[:, 0]) * 90 + R[:, 2] * 30) * 0.5
                amp = folds * (0.4 + 0.6 * np.maximum(arm, leg)) * (~isb)
                p = p + nn * (wob * amp)[:, None]
            # never inside the body
            d = ((p - v) * n).sum(1); p = p + n * np.maximum(0, 0.004 - d)[:, None]
            pos[f] = p; inner[f] = p - normals(p, t) * 0.012
        uv = np.stack([R[:, 0] + R[:, 2] * 0.7, R[:, 1]], 1)
        z = zone(R) if callable(zone) else zone
        W = s.W[used]
        ao = 0.75 + 0.25 * sstep(0.0, 0.5, R[:, 1]) - 0.25 * ((np.abs(R[:, 0]) < 0.08) & (R[:, 1] < 0.9) & (R[:, 1] > 0.5))
        ao = ao - 0.2 * ((arm > 0.2) & (arm < 0.8))
        if hem and len(bnd):
            bv, binv = np.unique(bnd, return_inverse=True); binv = binv.reshape(-1, 2)
            a, b = bnd[:, 0], bnd[:, 1]; a2, b2 = binv[:, 0] + len(used), binv[:, 1] + len(used)
            t = np.concatenate([t, np.stack([b, a, a2], 1), np.stack([b, a2, b2], 1)])
            pos = {f: np.concatenate([pos[f], inner[f][bv]]) for f in fr}
            W = np.concatenate([W, W[bv]]); uv = np.concatenate([uv, uv[bv]]); ao = np.concatenate([ao, ao[bv] * 0.6])
            if not np.isscalar(z): z = np.concatenate([z, z[bv]])
        g.add(pos, t, W, z, uv, ao)
        for f in fr: g.outer.setdefault(f, []).append((pos[f][:len(used)], used))
        return used

    # ---------------------------------------------------------- profile of the torso
    def profile(s, f, ys, nseg=32, legs=True):
        """Radius of the body around the vertical axis for each height and angle."""
        v = s.V[f]; m = s.arm < 0.3
        if not legs: m &= s.leg < 0.6
        v = v[m]; J = s.C.frames[f]['J']; cz = J['hips'][2] + 0.01
        ang = np.arctan2(v[:, 0], v[:, 2] - cz); rad = np.hypot(v[:, 0], v[:, 2] - cz)
        b = ((ang + np.pi) / (2 * np.pi) * nseg).astype(int) % nseg
        out = np.zeros((len(ys), nseg))
        for i, y in enumerate(ys):
            k = np.abs(v[:, 1] - y) < 0.035
            np.maximum.at(out[i], b[k], rad[k])
            row = out[i]
            if (row > 0).sum() > 3:
                ii = np.arange(nseg); ok = row > 0
                out[i] = np.interp(ii, ii[ok], row[ok], period=nseg)
            elif i: out[i] = out[i - 1]
        out = ndimage.maximum_filter(out, (1, 5), mode='wrap')
        return ndimage.uniform_filter1d(out, 5, axis=1, mode='wrap'), cz

    def torso_w(s, f, p):
        v = s.V[f]; m = np.where((s.arm < 0.2) & (s.leg < 0.3))[0]
        d, i = cKDTree(v[m]).query(p, k=6); w = 1 / (d + 0.01)
        return (s.W[m[i]] * w[..., None]).sum(1) / w.sum(1, keepdims=True)

    def tube(s, g, fr, y0, y1, rows=12, seg=40, off=0.02, flare=0.1, bell=0.0, pleats=10, pamp=0.012, zone=PRI, arc=None, hang=True,
             follow=0.6, bands=(), shape=None, lift=0.0, clear=0.0):
        """A skirt, coat tail, sash or mantle. y0/y1 are functions of joints (top, bottom)."""
        full = arc is None
        cols = seg + 1
        th = np.linspace(-np.pi, np.pi, cols) if full else np.linspace(arc[0], arc[1], cols)
        tt = np.linspace(0, 1, rows + 1)
        # insert band edges
        edges = sorted(set([round(x, 4) for x in tt] + [round(e, 4) for b in bands for e in b[:2]]))
        tt = np.array(edges); rows = len(tt) - 1
        pos = {}; W = None
        for f in fr:
            J = s.C.frames[f]['J']; top, bot = y0(J), y1(J)
            ys = top + (bot - top) * tt
            prof, cz = s.profile(f, np.clip(ys, 0.05, J['neck'][1]))
            bins = ((th + np.pi) / (2 * np.pi) * 32 - 0.5) % 32
            i0 = np.floor(bins).astype(int) % 32; fr_ = bins - np.floor(bins)
            r = prof[:, i0] * (1 - fr_) + prof[:, (i0 + 1) % 32] * fr_
            if hang: r = np.maximum.accumulate(r, axis=0)
            r = ndimage.uniform_filter1d(r, 3, axis=0, mode='nearest')
            T_ = tt[:, None]; A_ = th[None, :]
            sc = s.C.frames[f]['h'] / 1.8
            ext = flare * sc * T_ ** 1.2 + bell * sc * np.sqrt(np.clip(T_ * 1.15, 0, 1)) * (0.4 + 0.6 * T_)
            if shape is not None: ext = ext + shape(T_, A_) * sc
            pl = pamp * sc * (np.sin(A_ * pleats) * 0.7 + np.sin(A_ * pleats * 2.3 + 1) * 0.3) * sstep(0, 0.6, T_)
            rr = r + off + ext + pl + clear * sc * sstep(0.1, 0.5, T_) * (0.6 + 0.4 * np.abs(np.cos(A_)))
            p = np.stack([np.sin(A_) * rr, np.broadcast_to(ys[:, None], rr.shape) + lift * T_, cz + np.cos(A_) * rr], -1).reshape(-1, 3)
            pos[f] = p
            if W is None:
                W0 = s.torso_w(f, p[:cols])
                W = np.zeros((len(p), len(s.KI)))
                TT = np.repeat(tt, cols); X = p[:, 0]; Y = p[:, 1]
                k = sstep(0.0, 0.5, TT) * follow
                l = sstep(-0.07, 0.07, X)
                kn = sstep(J['shinL'][1] + 0.1, J['shinL'][1] - 0.2, Y) * 0.5
                W += np.tile(W0, (rows + 1, 1)) * (1 - sstep(0, 0.25, TT))[:, None]
                rest = sstep(0, 0.25, TT)
                W[:, s.KI['hips']] += rest * (1 - k)
                for sd, m in (('L', l), ('R', 1 - l)):
                    W[:, s.KI['thigh' + sd]] += rest * k * m * (1 - kn); W[:, s.KI['shin' + sd]] += rest * k * m * kn
        # faces, split per band so zones stay crisp
        def zof(t):
            for a, b, z in bands:
                if a - 1e-4 <= t <= b + 1e-4: return z
            return zone
        groups = {}
        for i in range(rows): groups.setdefault(zof((tt[i] + tt[i + 1]) / 2), []).append(i)
        uv = np.stack([np.tile(th, rows + 1) * 0.25, np.repeat(tt, cols)], 1)
        ao = np.repeat(0.8 + 0.2 * sstep(0, 0.3, tt), cols) * (0.88 + 0.12 * np.tile(np.sin(th * pleats), rows + 1) * (pamp > 0) + 0.12 * (pamp == 0))
        for z, rr_ in groups.items():
            T = []
            for i in rr_:
                for j in range(seg):
                    a = i * cols + j; b = a + 1; c = a + cols; d = c + 1
                    T += [[a, c, b], [b, c, d]]
            T = np.array(T); used, inv = np.unique(T, return_inverse=True)
            g.add({f: pos[f][used] for f in fr}, inv.reshape(-1, 3), W[used], z, uv[used], ao[used])
        return pos

    def ring(s, g, fr, bone, t0, t1, r0, r1, zone, seg=16, rows=3, axis='arm', bulge=0.0, both=True, drop=0.0):
        """A cuff, bracer, boot top or sleeve along a limb. t in [0,1] from shoulder/hip to wrist/ankle."""
        for sd, sg in ((('L', 1), ('R', -1)) if both else (('L', 1),)):
            th = np.linspace(0, 2 * np.pi, seg + 1); tt = np.linspace(0, 1, rows + 1); cols = seg + 1
            pos = {}; W = None
            for f in fr:
                J = s.C.frames[f]['J']
                a, m, b = (J['upperArm' + sd], J['foreArm' + sd], J['hand' + sd]) if axis == 'arm' else (J['thigh' + sd], J['shin' + sd], J['foot' + sd])
                u = t0 + (t1 - t0) * tt
                c = np.where((u < 0.5)[:, None], a + (m - a) * (u * 2)[:, None], m + (b - m) * (u * 2 - 1)[:, None])
                sc = s.C.frames[f]['h'] / 1.8
                # measure limb radius
                v = s.V[f]; ax = 0 if axis == 'arm' else 1
                ov = np.concatenate([v] + [p for p, u in g.outer.get(f, [])])
                rad = []
                for ci in c:
                    k = (np.abs(ov[:, ax] - ci[ax]) < 0.025) & (np.sign(ov[:, 0]) == sg)
                    d = ov[k] - ci; d[:, ax] = 0; dl = np.linalg.norm(d, axis=1); dl = dl[dl < 0.2]
                    rad.append(np.percentile(dl, 90) if len(dl) > 3 else 0.05)
                rad = ndimage.uniform_filter1d(np.array(rad), 3, mode='nearest') + (r0 + (r1 - r0) * tt + bulge * np.sin(tt * np.pi)) * sc
                if axis == 'arm': e1, e2 = np.array([0, 1., 0]), np.array([0, 0, 1.])
                else: e1, e2 = np.array([1., 0, 0]), np.array([0, 0, 1.])
                d = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
                p = c[:, None, :] + d[None] * rad[:, None, None]
                if drop: p[..., 1] -= (drop * sc * tt ** 2)[:, None] * (0.5 - 0.5 * np.cos(th))[None]
                pos[f] = p.reshape(-1, 3)
                if W is None:
                    _, i = cKDTree(v).query(np.repeat(c, cols, 0) + np.tile(d, (rows + 1, 1)) * 0.04, k=4)
                    W = s.W[i].mean(1)
            T = []
            flip = (axis == 'arm') == (sg > 0)
            for i in range(rows):
                for j in range(seg):
                    a = i * cols + j; b = a + 1; c = a + cols; d = c + 1
                    T += [[a, b, c], [b, d, c]] if flip else [[a, c, b], [b, c, d]]
            uv = np.stack([np.tile(th, rows + 1) * 0.06, np.repeat(tt, cols) * abs(t1 - t0)], 1)
            g.add(pos, T, W, zone, uv)

    def blob(s, g, fr, at, rad, zone, bone, seg=12, rings=8, both=False, cut=None):
        """Ellipsoid accessory (pauldron, bun, button, pack). at(J, sg) -> centre."""
        for sd, sg in ((('L', 1), ('R', -1)) if both else (('', 1),)):
            u = np.linspace(0, 2 * np.pi, seg + 1); v = np.linspace(0, np.pi if cut is None else cut, rings + 1)
            U, Vv = np.meshgrid(u, v)
            d = np.stack([np.sin(Vv) * np.sin(U), np.cos(Vv), np.sin(Vv) * np.cos(U)], -1).reshape(-1, 3)
            pos = {f: at(s.C.frames[f]['J'], sg, f) + d * np.array(rad) * (s.C.frames[f]['h'] / 1.8) for f in fr}
            cols = seg + 1; T = []
            for i in range(rings):
                for j in range(seg):
                    a = i * cols + j; b = a + 1; c = a + cols; e = c + 1; T += [[a, c, b], [b, c, e]]
            W = np.zeros((len(d), len(s.KI))); W[:, s.KI[bone + sd if bone + sd in s.KI else bone]] = 1
            g.add(pos, T, W, zone, np.stack([U.ravel() * 0.1, Vv.ravel() * 0.1], 1))

    def strip(s, g, fr, pts, width, zone, off=0.03, n=10, bone=None):
        """A ribbon laid over the torso front/back. pts(J) -> list of (x, y, side) where side=+1 front, -1 back."""
        pos = {}; W = None
        for f in fr:
            J = s.C.frames[f]['J']; P = np.array(pts(J), float)
            seg = np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1); L = np.concatenate([[0], np.cumsum(seg)])
            q = np.linspace(0, L[-1], n + 1); C = np.stack([np.interp(q, L, P[:, k]) for k in range(3)], 1)
            v = np.concatenate([s.V[f][s.arm < 0.3]] + [p[s.arm[u] < 0.3] for p, u in g.outer.get(f, [])])
            out = []
            for i, c in enumerate(C):
                dvec = C[min(i + 1, n), :2] - C[max(i - 1, 0), :2]; dvec /= np.linalg.norm(dvec) + 1e-9; nr = np.array([-dvec[1], dvec[0]])
                for k in (-1, 0, 1):
                    xy = c[:2] + nr * width * 0.5 * k
                    dd = np.linalg.norm(v[:, :2] - xy, axis=1); near = v[dd < 0.035]
                    if len(near) == 0: near = v[np.argsort(dd)[:6]]
                    o2 = 0.008 if f in g.outer else off
                    z = near[:, 2].max() + o2 if c[2] > 0 else near[:, 2].min() - o2
                    out.append([xy[0], xy[1], z])
            out = np.array(out).reshape(n + 1, 3, 3)
            out[..., 2] = ndimage.uniform_filter1d(ndimage.maximum_filter1d(out[..., 2] * np.sign(P[0, 2]), 3, axis=0), 3, axis=0, mode='nearest') * np.sign(P[0, 2])
            pos[f] = out.reshape(-1, 3)
            if W is None:
                W = s.torso_w(f, pos[f])
                if bone: W = np.zeros_like(W); W[:, s.KI[bone]] = 1
                front = P[0, 2] > 0
        T = []
        for i in range(n):
            for j in range(2):
                a = i * 3 + j; b = a + 1; c = a + 3; d = c + 1; T += [[a, c, b], [b, c, d]]
        T = np.array(T)
        p0 = pos[fr[0]]; fn = np.cross(p0[T[:, 1]] - p0[T[:, 0]], p0[T[:, 2]] - p0[T[:, 0]])[:, 2].mean()
        if (fn > 0) != front: T = T[:, ::-1]
        g.add(pos, T, W, zone, np.stack([np.tile([0, 0.5, 1], n + 1) * width, np.repeat(np.linspace(0, 1, n + 1), 3)], 1))


def build(C):
    K = Kit(C); J = K.J
    ALL = list(C.frames)
    MASC = ['man', 'man2', 'apex', 'elder', 'stout', 'guard']
    FEM = ['woman', 'woman2', 'girl', 'lady']
    AZ = ['apex', 'elder', 'stout', 'guard', 'lady']
    sh, el, wr = J['upperArmL'][0], J['foreArmL'][0], J['handL'][0]
    hip, knee, ank, neck, waist, chest = J['thighL'][1], J['shinL'][1], J['footL'][1], J['neck'][1], J['spine'][1] + 0.02, J['upperChest'][1]
    ax = lambda v: np.abs(v[:, 0])
    isarm = K.arm > 0.5
    top = lambda lo, sleeve: (lambda v: ((v[:, 1] > lo) | isarm) & (ax(v) < sleeve) & (v[:, 1] < neck + 0.04))
    legs = lambda lo, hi: (lambda v: (v[:, 1] > lo) & (v[:, 1] < hi) & ~isarm)
    Y = lambda j, d=0: (lambda J: J[j][1] + d)

    def boots(g, fr, h=0.25, zone=LEATHER):
        K.shell(g, fr, legs(-1, h), off=0.012, zone=zone, sm=8)
        K.shell(g, fr, legs(-1, 0.035), off=0.016, zone=LEATHER, sm=3, hem=False)

    def trousers(g, fr, zone=SEC, baggy=0.012, lo=0.12):
        K.shell(g, fr, legs(lo, waist), off=0.008, zone=zone, baggy=baggy, folds=0.004, sm=6)

    def collar(g, fr, h=0.05, zone=TRIM, off=0.012, open_=0.0):
        neckring(K, g, fr, h * 0.8, zone, off * 0.6, open_)

    def belt(g, fr, zone=LEATHER, off=0.03, h=0.05, y=0.03):
        K.tube(g, fr, Y('spine', y + h / 2), Y('spine', y - h / 2), rows=1, seg=32, off=off * 0.75, flare=0, pamp=0, zone=zone, follow=0)
        K.blob(g, fr, lambda J, s, f: np.array([0, J['spine'][1] + y, front(f, J['spine'][1] + y) + 0.022]), (0.03, 0.028, 0.012), METAL, 'spine', 8, 4)

    def front(f, y, x=0.0):
        v = np.concatenate([K.V[f]] + [p for p, u in CUR[0].outer.get(f, [])]); k = (np.abs(v[:, 1] - y) < 0.04) & (np.abs(v[:, 0] - x) < 0.04); return v[k, 2].max()

    def cuffs(g, fr, zone=TRIM, r=0.02):
        K.ring(g, fr, 'arm', 0.84, 0.95, 0.004, 0.006, zone, rows=1)

    def save(name, g): C.parts[name] = g.done(); print(name, len(C.parts[name]['tri']), flush=True)

    # --- loose wide-sleeved jacket over trousers (Gurgeh, Culture folk)
    fr = ['man', 'man2', 'woman']; g = G(K)
    trousers(g, fr, SEC, 0.02)
    boots(g, fr, 0.14)
    K.shell(g, fr, top(waist - 0.04, wr - 0.03), off=0.016, zone=PRI, loose=0.008, flare=0.025, folds=0.004, drape=0.8)
    K.tube(g, fr, Y('spine', 0.06), Y('thighL', -0.2), rows=5, off=0.026, flare=0.03, pamp=0.008, zone=PRI, arc=(0.12, 2 * np.pi - 0.12), bands=[(0.9, 1, TRIM)], follow=0.7, clear=0.03)
    K.strip(g, fr, lambda J: [(0, J['neck'][1] - 0.04, 1), (0, J['spine'][1] + 0.05, 1)], 0.07, SEC, off=0.03)
    for sx in (-1, 1): K.strip(g, fr, lambda J, sx=sx: [(sx * 0.06, J['neck'][1] - 0.03, 1), (sx * 0.045, J['spine'][1] + 0.05, 1)], 0.025, TRIM, off=0.036)
    K.ring(g, fr, 'arm', 0.88, 0.95, 0.004, 0.006, TRIM, rows=1)
    collar(g, fr, 0.03, PRI, 0.015, 0.5)
    save('jacket', g)

    # --- waistcoat, shirt and trousers (Yay)
    fr = ['woman', 'woman2', 'man']; g = G(K)
    trousers(g, fr, SEC, 0.008)
    boots(g, fr, 0.36)
    K.shell(g, fr, top(waist - 0.05, wr - 0.04), off=0.008, zone=LINING, loose=0.006, flare=0.01, folds=0.005)
    K.shell(g, fr, lambda v: (v[:, 1] > waist - 0.08) & (ax(v) < sh - 0.02) & (v[:, 1] < neck - 0.03), off=0.02, zone=PRI, drape=0.6)
    K.strip(g, fr, lambda J: [(0, J['neck'][1] - 0.03, 1), (0, J['upperChest'][1] - 0.08, 1)], 0.07, LINING)
    belt(g, fr, LEATHER, 0.03, 0.04, -0.06)
    cuffs(g, fr, LINING, 0.022)
    save('vest', g)

    # --- tailored suit (Boruelal, officials)
    fr = ['man', 'man2', 'woman2', 'apex']; g = G(K)
    trousers(g, fr, PRI, 0.01, 0.1)
    boots(g, fr, 0.12)
    K.shell(g, fr, top(waist - 0.06, wr - 0.03), off=0.014, zone=PRI, folds=0.002, drape=0.7)
    K.tube(g, fr, Y('spine', 0.04), Y('thighL', -0.14), rows=4, off=0.022, flare=0.015, pamp=0.003, zone=PRI, follow=0.75, clear=0.02)
    collar(g, fr, 0.045, SEC, 0.01)
    K.ring(g, fr, 'leg', 0.5, 0.515, 0.004, 0.004, METAL, axis='leg', rows=1)
    cuffs(g, fr, TRIM, 0.012)
    save('suit', g)

    # --- plain long dress / shift
    fr = ['woman', 'lady']; g = G(K)
    K.shell(g, fr, top(waist - 0.05, wr - 0.05), off=0.012, zone=PRI, loose=0.01, flare=0.02, folds=0.004, drape=0.5)
    K.tube(g, fr, Y('spine', 0.08), Y('footL', 0.06), rows=10, off=0.022, flare=0.12, pamp=0.016, pleats=11, zone=PRI, bands=[(0.95, 1, SEC)], follow=0.8, clear=0.05)
    K.tube(g, fr, Y('spine', 0.1), Y('spine', 0.05), rows=1, seg=32, off=0.03, flare=0, pamp=0, zone=SEC, follow=0)
    boots(g, fr, 0.12)
    save('dress', g)

    # --- bell gown
    fr = ['lady']; g = G(K)
    K.shell(g, fr, top(waist - 0.04, el + 0.05), off=0.01, zone=BROCADE, drape=0.3)
    K.ring(g, fr, 'arm', 0.02, 0.3, 0.02, 0.02, SEC, rows=4, bulge=0.05)
    K.tube(g, fr, Y('spine', 0.08), lambda J: 0.01, rows=12, seg=56, off=0.02, flare=0.12, bell=0.42, pamp=0.03, pleats=14, zone=BROCADE,
           bands=[(0.58, 0.62, TRIM), (0.93, 1, TRIM)], follow=0.08)
    K.tube(g, fr, Y('spine', 0.12), Y('spine', 0.05), rows=1, seg=32, off=0.025, flare=0, pamp=0, zone=METAL, follow=0)
    neckring(K, g, fr, 0.02, METAL, 0.01, 0)
    save('gown', g)

    # --- heavy ceremonial robe
    def robe(name, fr, grand=False, slim=False):
        g = G(K)
        K.shell(g, fr, top(waist - 0.05, wr - 0.04), off=0.018, zone=PRI, loose=0.012, flare=0.025 if slim else 0.05, folds=0.004, drape=0.9)
        K.tube(g, fr, Y('spine', 0.08), lambda J: 0.04, rows=12, seg=48, off=0.03, flare=0.08 if slim else 0.13, pamp=0.018, pleats=12, zone=PRI,
               bands=[(0.94, 1, TRIM)], follow=0.85, clear=0.035)
        K.ring(g, fr, 'arm', 0.86, 0.94, 0.004, 0.006, TRIM, rows=1)
        # stole down the front
        for sx in ((-1, 1) if not slim else (1,)):
            K.strip(g, fr, lambda J, sx=sx: [(sx * 0.07, J['neck'][1] - 0.03, 1), (sx * 0.06 if not slim else -0.08, J['spine'][1] + 0.06, 1)], 0.05, BROCADE, off=0.04)
        if not slim:
            K.tube(g, fr, Y('spine', 0.06), lambda J: 0.14, rows=10, seg=4, off=0.062, flare=0.13, pamp=0, zone=BROCADE, arc=(-0.2, 0.2), follow=0.85, clear=0.035)
        K.tube(g, fr, Y('spine', 0.11), Y('spine', 0.04), rows=2, seg=32, off=0.04, flare=0.005, pamp=0, zone=SEC if slim else TRIM, follow=0)
        if grand:
            K.shell(g, fr, lambda v: (v[:, 1] > chest + 0.02 - 0.0 * v[:, 0]) & (ax(v) < sh + 0.1) & (v[:, 1] < neck + 0.02), off=lambda v: 0.045 + 0 * v[:, 0], zone=BROCADE, sm=10, loose=0.02)
            K.shell(g, fr, lambda v: (v[:, 1] > chest - 0.01) & (v[:, 1] < chest + 0.05) & (ax(v) < sh - 0.02), off=0.05, zone=METAL, sm=6)
            collar(g, fr, 0.07, METAL, 0.015, 0.6)
        else: collar(g, fr, 0.04, SEC if slim else TRIM, 0.015)
        save(name, g)
    robe('robe', ['apex', 'elder', 'stout', 'man', 'woman2'])
    robe('grand', ['apex', 'elder', 'stout'])
    robe('flow', ['man', 'man2', 'girl'], slim=True)

    # --- uniform
    def uniform(name, fr, fancy):
        g = G(K)
        trousers(g, fr, SEC, 0.012, 0.3)
        boots(g, fr, 0.46)
        K.ring(g, fr, 'leg', 0.6, 0.65, 0.008, 0.004, LEATHER, axis='leg', rows=1)
        K.shell(g, fr, top(waist - 0.06, wr - 0.03), off=0.016, zone=PRI, folds=0.002, drape=0.8)
        K.tube(g, fr, Y('spine', 0.04), Y('thighL', -0.22 if fancy else -0.12), rows=4, off=0.024, flare=0.02, pamp=0.004, zone=PRI, bands=[(0.9, 1, TRIM)], follow=0.8, clear=0.03)
        belt(g, fr, LEATHER, 0.04)
        collar(g, fr, 0.05, TRIM, 0.012)
        cuffs(g, fr, TRIM, 0.016)
        K.strip(g, fr, lambda J: [(0, J['neck'][1] - 0.04, 1), (0, J['spine'][1] + 0.06, 1)], 0.03, TRIM, off=0.034)
        if fancy:
            K.strip(g, fr, lambda J: [(0.13, J['neck'][1] - 0.08, 1), (-0.13, J['spine'][1] + 0.07, 1)], 0.06, BROCADE, off=0.042)
            for i in range(4):
                for sx in (-1, 1):
                    K.blob(g, fr, lambda J, s, f, i=i, sx=sx: (lambda y: np.array([sx * 0.06, y, front(f, y, sx * 0.06) + 0.004]))(J['upperChest'][1] + 0.06 - i * 0.07), (0.011, 0.011, 0.008), METAL, 'chest', 6, 4)
        K.blob(g, fr, lambda J, s, f: J['upperArmL'] * [s, 1, 1] + [s * -0.01, 0.06, 0], (0.075, 0.025, 0.07), METAL if fancy else SEC, 'upperArm', 12, 5, both=True, cut=1.9)
        save(name, g)
    uniform('uniform', ['apex', 'elder', 'guard'], False)
    uniform('dress_uniform', ['apex', 'stout', 'guard'], True)

    # --- game clothes: hose, bulky jacket, gathered sleeves
    fr = ['apex', 'stout', 'man']; g = G(K)
    trousers(g, fr, LINING, 0.0, 0.1)
    boots(g, fr, 0.1)
    K.ring(g, fr, 'leg', 0.08, 0.4, 0.0, 0.004, SEC, axis='leg', rows=5, bulge=0.025)
    K.shell(g, fr, top(waist - 0.06, wr - 0.03), off=lambda v: 0.03 - 0.015 * (ax(v) > sh), zone=PRI, drape=1.0, sm=8)
    K.ring(g, fr, 'arm', 0.08, 0.5, 0.004, 0.006, SEC, rows=5, bulge=0.025)
    K.ring(g, fr, 'arm', 0.5, 0.55, 0.01, 0.01, TRIM, rows=1)
    K.tube(g, fr, Y('spine', 0.06), Y('thighL', -0.06), rows=3, off=0.04, flare=0.03, pamp=0.01, pleats=16, zone=PRI, bands=[(0.7, 1, TRIM)], follow=0.4)
    collar(g, fr, 0.03, LINING, 0.02)
    K.strip(g, fr, lambda J: [(0, J['neck'][1] - 0.04, 1), (0, J['spine'][1] + 0.06, 1)], 0.05, TRIM, off=0.05)
    save('player', g)

    # --- flight / combat suit
    fr = ['man', 'man2', 'woman']; g = G(K)
    K.shell(g, fr, lambda v: (ax(v) < wr - 0.02) & (v[:, 1] < neck + 0.03), off=0.014, zone=lambda v: np.where((v[:, 1] < 0.3) | ((ax(v) > 0.1) & (ax(v) < 0.16) & (v[:, 1] < hip)), SEC, PRI), folds=0.002, sm=6)
    K.shell(g, fr, lambda v: (v[:, 1] > chest - 0.12) & (v[:, 1] < neck - 0.03) & (ax(v) < sh - 0.02), off=0.035, zone=SEC, drape=1, sm=8)
    belt(g, fr, LEATHER, 0.03)
    collar(g, fr, 0.04, METAL, 0.02)
    K.ring(g, fr, 'arm', 0.6, 0.95, 0.008, 0.006, SEC, rows=2)
    K.ring(g, fr, 'leg', 0.45, 0.58, 0.012, 0.012, SEC, axis='leg', rows=2)
    K.blob(g, fr, lambda J, s, f: J['upperArmL'] * [s, 1, 1] + [s * 0.02, 0.04, 0], (0.08, 0.06, 0.08), SEC, 'upperArm', 12, 5, both=True, cut=1.8)
    save('armour', g)

    # --- servant's tunic and rags
    fr = ['man', 'man2', 'guard', 'apex']; g = G(K)
    trousers(g, fr, SEC, 0.015)
    boots(g, fr, 0.16)
    K.shell(g, fr, top(waist - 0.05, wr - 0.12), off=0.014, zone=PRI, loose=0.01, folds=0.006, drape=0.8)
    K.tube(g, fr, Y('spine', 0.06), Y('shinL', 0.12), rows=6, off=0.026, flare=0.06, pamp=0.014, zone=PRI, follow=0.8, clear=0.03)
    K.tube(g, fr, Y('spine', 0.07), Y('spine', 0.03), rows=1, seg=32, off=0.034, flare=0, pamp=0, zone=LEATHER, follow=0)
    save('tunic', g)

    # --- accessories
    fr = ['apex', 'man']; g = G(K)   # hood
    hood(K, g, fr); save('hood', g)
    fr = ['apex', 'guard', 'stout']; g = G(K)   # cape
    K.tube(g, fr, Y('neck', -0.02), Y('shinL', -0.25), rows=12, seg=28, off=0.05, flare=0.12, pamp=0.03, pleats=9, zone=SEC, arc=(1.75, 2 * np.pi - 1.75), follow=0.15,
           shape=lambda t, a: 0.05 * sstep(0, 0.3, t), bands=[(0.94, 1, TRIM)])
    save('cape', g)
    fr = ['apex']; g = G(K)    # tall priest's mitre
    hat(K, g, fr, 'mitre'); save('mitre', g)
    fr = ['apex', 'guard']; g = G(K); hat(K, g, fr, 'cap'); save('cap', g)
    fr = ['apex', 'elder', 'lady']; g = G(K); hat(K, g, fr, 'circlet'); save('circlet', g)
    fr = ['man', 'man2', 'woman']; g = G(K); hat(K, g, fr, 'helmet'); save('helmet', g)
    fr = ['man2', 'lady']; g = G(K); hat(K, g, fr, 'bun'); save('bun', g)
    fr = ['elder']; g = G(K); exo(K, g, fr); save('exo', g)


def neckring(K, g, fr, h, zone, off, open_):
    seg = 24; th = np.linspace(open_, 2 * np.pi - open_, seg + 1); cols = seg + 1
    C = K.C; m = (C.gw('neck')[:NB] > 0.5)
    pos = {}
    for f in fr:
        F = C.frames[f]; J = F['J']; v = F['v'][:NB][m]; sc = F['h'] / 1.8
        y0 = J['neck'][1] - 0.035 * sc
        sl = v[np.abs(v[:, 1] - (J['neck'][1] + 0.03 * sc)) < 0.03]
        if len(sl) < 5: sl = v
        cz = (sl[:, 2].min() + sl[:, 2].max()) / 2; rx = np.abs(sl[:, 0]).max(); rz = (sl[:, 2].max() - sl[:, 2].min()) / 2
        rows = [(rx + off, rz + off, y0 + 0.04 * sc + h * sc), (rx + off + 0.004, rz + off + 0.004, y0 + 0.03 * sc), (rx + off + 0.03, rz + off + 0.025, y0 - 0.005)]
        pos[f] = np.concatenate([np.stack([np.sin(th) * a, np.full(cols, y) - 0.012 * np.cos(th) * sc, cz + np.cos(th) * b], 1) for a, b, y in rows])
    T = []
    for i in range(2):
        for j in range(seg):
            a = i * cols + j; b = a + 1; c = a + cols; d = c + 1; T += [[a, c, b], [b, c, d]]
    W = np.zeros((cols * 3, len(K.KI))); k = np.repeat([0.5, 0.3, 0.0], cols)
    W[:, K.KI['neck']] = k; W[:, K.KI['upperChest']] = 1 - k
    g.add(pos, T, W, zone, np.zeros((cols * 3, 2)))


def head_box(K, f):
    C = K.C; v = C.frames[f]['v'][:NB][C.gw('head')[:NB] > 0.8]
    return v.min(0), v.max(0), v


def lathe(K, g, fr, prof, zone, seg=24, bone='head', arc=None, squash=(1, 1), centre=None, zone_rows=None):
    """prof(f, lo, hi) -> list of (radius, y)."""
    th = np.linspace(0, 2 * np.pi, seg + 1) if arc is None else np.linspace(arc[0], arc[1], seg + 1)
    pos = {}
    for f in fr:
        lo, hi, _ = head_box(K, f); c = (lo + hi) / 2 if centre is None else centre(lo, hi)
        P = np.array(prof(f, lo, hi)); hw = (hi - lo) / 2
        x = np.sin(th)[None] * P[:, :1] * hw[0] * squash[0]; z = np.cos(th)[None] * P[:, :1] * hw[2] * squash[1]
        pos[f] = np.stack([c[0] + x, np.broadcast_to(P[:, 1:], x.shape), c[2] + z], -1).reshape(-1, 3)
    rows = len(P) - 1; cols = seg + 1
    groups = {}
    for i in range(rows): groups.setdefault(zone_rows[i] if zone_rows else zone, []).append(i)
    for z, rr in groups.items():
        T = []
        for i in rr:
            for j in range(seg):
                a = i * cols + j; b = a + 1; c = a + cols; d = c + 1; T += [[a, c, b], [b, c, d]]
        T = np.array(T); used, inv = np.unique(T, return_inverse=True)
        W = np.zeros((len(used), len(K.KI))); W[:, K.KI[bone]] = 1
        uv = np.stack([(used % cols) / seg, (used // cols) / rows], 1)
        g.add({f: pos[f][used] for f in fr}, inv.reshape(-1, 3), W, z, uv)


def hat(K, g, fr, kind):
    back = lambda lo, hi: (lo + hi) / 2 - [0, 0, 0.015]
    if kind == 'mitre':
        lathe(K, g, fr, lambda f, lo, hi: [(0.0, hi[1] + 0.26), (0.5, hi[1] + 0.2), (0.85, hi[1] + 0.1), (1.0, hi[1] - 0.02), (1.02, hi[1] - 0.05), (1.0, hi[1] - 0.08)],
              PRI, squash=(1.0, 1.0), centre=back, zone_rows=[BROCADE, BROCADE, BROCADE, METAL, METAL])
    elif kind == 'cap':
        lathe(K, g, fr, lambda f, lo, hi: [(0.0, hi[1] + 0.05), (1.15, hi[1] + 0.05), (1.2, hi[1] + 0.03), (1.05, hi[1] - 0.03), (1.06, hi[1] - 0.065)],
              PRI, squash=(1.08, 1.0), centre=back, zone_rows=[PRI, PRI, PRI, TRIM])
        lathe(K, g, fr, lambda f, lo, hi: [(1.0, hi[1] - 0.06), (1.45, hi[1] - 0.085)], LEATHER, seg=12, arc=(-1.1, 1.1), centre=back)
    elif kind == 'circlet':
        lathe(K, g, fr, lambda f, lo, hi: [(1.0, hi[1] - 0.035), (1.1, hi[1] - 0.05), (1.1, hi[1] - 0.075)], METAL, squash=(1.05, 1.0), centre=back)
    elif kind == 'helmet':
        lathe(K, g, fr, lambda f, lo, hi: [(0.0, hi[1] + 0.05), (0.8, hi[1] + 0.03), (1.3, hi[1] - 0.03), (1.5, hi[1] - 0.08), (1.55, hi[1] - 0.16), (1.4, hi[1] - 0.23), (1.0, lo[1] - 0.06)],
              PRI, squash=(1.05, 0.92), centre=back, zone_rows=[PRI, PRI, PRI, 7, 7, SEC])
    elif kind == 'bun':
        K.blob(g, fr, lambda J, s, f: (lambda b: np.array([0, b[1][1] - 0.05, b[0][2] - 0.01]))(head_box(K, f)), (0.055, 0.05, 0.05), 8, 'head', 12, 8)


def hood(K, g, fr):
    seg, rows = 20, 10
    th = np.linspace(0.75, 2 * np.pi - 0.75, seg + 1); tt = np.linspace(0, 1, rows + 1); cols = seg + 1
    pos = {}
    for f in fr:
        lo, hi, _ = head_box(K, f); c = (lo + hi) / 2; hw = (hi - lo) / 2; J = K.C.frames[f]['J']
        P = []
        for t in tt:
            a = t * 2.6
            r = np.sin(min(a, 1.7)) * 1.35 + 0.02
            y = c[1] + np.cos(a) * hw[1] * 1.3 if a < 1.7 else c[1] + np.cos(1.7) * hw[1] * 1.3 - (a - 1.7) * 0.22
            if a > 1.7: r = r + (a - 1.7) * 1.3
            op = 0.0 if t < 0.25 else 1
            ang = th if op else np.linspace(0, 2 * np.pi, cols)
            if 0.25 <= t < 0.4: ang = np.linspace(0.5, 2 * np.pi - 0.5, cols)
            P.append(np.stack([np.sin(ang) * r * hw[0] * 1.15, np.full(cols, y), c[2] + np.cos(ang) * r * hw[2] * 1.05 + 0.01], 1))
        pos[f] = np.concatenate(P)
    T = []
    for i in range(rows):
        for j in range(seg):
            a = i * cols + j; b = a + 1; c = a + cols; d = c + 1; T += [[a, c, b], [b, c, d]]
    W = np.zeros((cols * (rows + 1), len(K.KI))); k = np.repeat(sstep(0.6, 1.0, tt), cols)
    W[:, K.KI['head']] = 1 - k; W[:, K.KI['upperChest']] = k
    g.add(pos, T, W, PRI, np.stack([np.tile(th, rows + 1) * 0.1, np.repeat(tt, cols) * 0.4], 1))


def exo(K, g, fr):
    """Yomonul's walking prison: struts along the limbs and a cage round the head."""
    def strut(b0, b1, off, r=0.014, bone=None, t0=0.0, t1=1.0):
        for sd, sg in (('L', 1), ('R', -1)):
            n0 = b0 + sd if b0 + sd in K.KI else b0; n1 = b1 + sd if b1 + sd in K.KI else b1
            th = np.linspace(0, 2 * np.pi, 7); pos = {}
            for f in fr:
                J = K.C.frames[f]['J']; o = np.array(off) * [sg, 1, 1]
                a = J[n0] + (J[n1] - J[n0]) * t0 + o; b = J[n0] + (J[n1] - J[n0]) * t1 + o
                d = norm(b - a); e1 = norm(np.cross(d, [0.3, 0.2, 1])); e2 = np.cross(d, e1)
                ring = (np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2) * r
                pos[f] = np.concatenate([a + ring, b + ring])
            T = []
            for j in range(6): T += [[j, j + 1, j + 7], [j + 1, j + 8, j + 7]]
            W = np.zeros((14, len(K.KI))); W[:, K.KI[(bone or b0) + sd if (bone or b0) + sd in K.KI else (bone or b0)]] = 1
            g.add(pos, T, W, 9, np.zeros((14, 2)))
    strut('upperArm', 'foreArm', (0, 0.085, 0)); strut('foreArm', 'hand', (0, 0.07, 0))
    strut('thigh', 'shin', (0.12, 0, 0)); strut('shin', 'foot', (0.09, 0, 0))
    strut('upperArm', 'upperChest', (0, 0.08, -0.02), bone='upperChest')
    for b, t, ax_, r in (('arm', 0.3, 'arm', 0.03), ('arm', 0.75, 'arm', 0.03), ('leg', 0.25, 'leg', 0.035), ('leg', 0.75, 'leg', 0.035)):
        K.ring(g, fr, b, t, t + 0.05, r, r, 9, seg=12, rows=1, axis=ax_)
    K.tube(g, fr, lambda J: J['upperChest'][1] + 0.05, lambda J: J['upperChest'][1] + 0.0, rows=1, seg=24, off=0.05, flare=0, pamp=0, zone=9, follow=0)
    K.tube(g, fr, lambda J: J['spine'][1] + 0.02, lambda J: J['spine'][1] - 0.03, rows=1, seg=24, off=0.06, flare=0, pamp=0, zone=9, follow=0)
    for sx in (-0.09, 0.09):
        K.strip(g, fr, lambda J, sx=sx: [(sx, J['upperChest'][1] + 0.08, 1), (sx, J['spine'][1], 1)], 0.03, 9, off=0.055, n=5)
        K.strip(g, fr, lambda J, sx=sx: [(sx, J['upperChest'][1] + 0.1, -1), (sx, J['spine'][1], -1)], 0.03, 9, off=0.055, n=5)
    K.blob(g, fr, lambda J, s, f: J['upperChest'] + [0, -0.05, -0.2], (0.12, 0.16, 0.07), 9, 'upperChest', 10, 6)
    back = lambda lo, hi: (lo + hi) / 2
    lathe(K, g, fr, lambda f, lo, hi: [(1.12, hi[1] - 0.04), (1.2, hi[1] - 0.07)], 9, centre=back)
    lathe(K, g, fr, lambda f, lo, hi: [(1.05, lo[1] + 0.03), (0.95, lo[1] + 0.0)], 9, centre=back)
    for a in (1.3, 2.2, 3.14, -2.2, -1.3):
        lathe(K, g, fr, lambda f, lo, hi: [(0.05, hi[1] + 0.03), (0.8, hi[1] + 0.0), (1.2, hi[1] - 0.06), (1.25, (hi[1] + lo[1]) / 2), (1.02, lo[1] + 0.02)], 9, seg=1, arc=(a - 0.09, a + 0.09), centre=back)


def fabric(OUT):
    """Tileable cloth detail: R weave height, G broad wrinkles, B brocade pattern."""
    N = 512; rng = np.random.default_rng(5)
    y, x = np.mgrid[0:N, 0:N] / N
    def fbm(base, oct=4):
        out = np.zeros((N, N)); amp = 1
        for o in range(oct):
            f = base * 2 ** o; gr = rng.random((f, f)); c = np.arange(N) * f / N
            out += ndimage.map_coordinates(gr, np.meshgrid(c, c, indexing='ij'), order=3, mode='grid-wrap') * amp; amp *= 0.5
        return (out - out.min()) / (out.max() - out.min())
    weave = 0.5 + 0.25 * np.sin(x * 2 * np.pi * 96) * np.sign(np.sin(y * 2 * np.pi * 48)) + 0.25 * np.sin(y * 2 * np.pi * 96) * 0.5
    weave = np.clip(0.5 + (weave - 0.5) * 0.3 + (fbm(32, 3) - 0.5) * 0.5, 0, 1)
    wr = fbm(4, 5); wr = 1 - np.abs(wr - 0.5) * 2
    # damask-like brocade
    u = (x * 4) % 1 - 0.5; v = (y * 4 + (np.floor(x * 4) % 2) * 0.5) % 1 - 0.5
    r = np.hypot(u, v); a = np.arctan2(v, u)
    pet = (r < 0.28 + 0.1 * np.cos(a * 6)) & (r > 0.1)
    ringm = np.abs(r - 0.44) < 0.025
    dia = np.abs(np.abs(u) + np.abs(v) - 0.62) < 0.03
    br = ndimage.gaussian_filter((pet | ringm | dia | (r < 0.05)).astype(float), 1.2, mode='wrap')
    img = np.stack([weave, wr, br], -1)
    Image.fromarray((img * 255).astype(np.uint8)).save(f'{OUT}/fabric.webp', quality=88)
