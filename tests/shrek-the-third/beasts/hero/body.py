"""Biped bodies: parametric skeleton and clay mannequin, hands, and garments wrapped around it."""
import math
import numpy as np
from kit import *
from surf import *
from rig import Skel, side_name


class Body:
    """J: joint positions for the centre and left side. Proportions in metres."""

    def __init__(self, height, J):
        self.H = height; sk = self.sk = Skel('biped', height / 1.8)
        for n, p in J.items(): sk.set(n, p)
        self.J = J
        # keep the arm straight along +X
        ua = sk['upperarm_l']
        for n in ('forearm_l', 'hand_l'):
            p = sk[n]; sk.set(n, (p[0], ua[1], ua[2]))
        self.clay = Clay(); self.torso = Clay(self.clay.tags); self.colliders = []

    def __getitem__(self, n): return self.sk[n if n in self.sk.pos else n + '_l']

    # ------------------------------------------------------------ mannequin
    def trunk(self, secs, k=0.05, e=2.0, **kw):
        """secs: (y, rx, rzf, rzb, cz). Split over spine bones for weighting."""
        rows = [(s[0], s[1], s[2], s[3] if len(s) > 3 else s[2], s[4] if len(s) > 4 else 0, 0, s[5] if len(s) > 5 else e) for s in secs]
        self.secs = rows
        for c in (self.clay, self.torso): c.loft(rows, k=k, tag=None)
        # invisible-ish paint volumes are unnecessary: spine weights are assigned by height
        return self

    def blob(self, c, r, bone='chest', k=0.05, rot=None, sym=False, torso=True, e=None):
        for cl in ((self.clay, self.torso) if torso else (self.clay,)): cl.ell(c, r, rot, k=k, sym=sym, tag=None, e=e)
        return self

    def limb(self, a, b, radii, bone, k=0.03, flat=None, up=(0, 1, 0), n=None, bulge=None):
        """Tapered limb on the left side, mirrored. radii: list along a->b, or (r1, r2)."""
        a, b = A(a), A(b); radii = np.atleast_1d(np.asarray(radii, float))
        t = np.linspace(0, 1, len(radii)); P = a + (b - a) * t[:, None]
        if bulge is not None: P = P + np.outer(np.sin(np.pi * t), bulge)
        tag = bone if bone.endswith('_l') or bone in ('neck', 'head') else bone + '_l'
        sym = not (bone in ('neck', 'head'))
        if flat is None: self.clay.tube(P, radii, n=3, k=k, tag=tag, sym=sym)
        else:
            R = frame(b - a, up); L = np.linalg.norm(b - a, axis=1) if P.ndim == 3 else np.linalg.norm(b - a)
            loc = (P - a) @ R; loc[:, 0] /= flat[0]; loc[:, 1] /= flat[1]
            self.clay.tube(loc, radii, n=3, k=k, tag=tag, sym=sym, scale=(flat[0], flat[1], 1), c=a, rot=R)
        self.__dict__.setdefault('limbs', {})[bone] = (a, b, radii)
        return self

    def mesh(self, h=None, tris=9000):
        h = h or self.H / 260
        m = self.clay.mesh(h, tris=tris).largest()
        self.m = m; self.weigh(m); self._bvh = None
        return m

    def spine_w(self, y):
        sk = self.sk; names = ['hips', 'spine', 'chest', 'upperchest', 'neck']
        ys = [sk[n][1] for n in names] + [sk['head'][1]]
        names = names + ['head']
        # influence centres sit midway along each bone
        cs = np.array([ys[0] - 0.02 * self.H] + [(ys[i] + ys[i + 1]) / 2 for i in range(1, 5)] + [ys[5] + 0.03 * self.H])
        W = np.zeros((len(y), 6)); yy = np.clip(y, cs[0], cs[-1]); i = np.clip(np.searchsorted(cs, yy) - 1, 0, 4); f = (yy - cs[i]) / (cs[i + 1] - cs[i]); f = f * f * (3 - 2 * f)
        r = np.arange(len(y)); W[r, i] = 1 - f; W[r, i + 1] = f
        return names, W

    def weigh(self, m, soft=None, it=12):
        sk = self.sk; soft = soft or self.H * 0.018
        names, SW = self.spine_w(m.v[:, 1])
        W = sk.zeros(len(m.v)).astype(float)
        for j, n in enumerate(names): W[:, sk.idx[n]] = SW[:, j]
        # clavicles share the shoulder shelf
        ua = sk['upperarm_l']; cl = sstep(ua[0] * 0.25, ua[0] * 0.95, np.abs(m.v[:, 0])) * sstep(ua[1] - 0.11 * self.H, ua[1] - 0.02 * self.H, m.v[:, 1]) * (1 - sstep(ua[1] + 0.06 * self.H, ua[1] + 0.12 * self.H, m.v[:, 1])) * 0.7
        W *= (1 - cl)[:, None]; W[:, sk.idx['clavicle_l']] += cl * (m.v[:, 0] > 0); W[:, sk.idx['clavicle_r']] += cl * (m.v[:, 0] <= 0)
        if self.clay.tags:
            D = self.clay.tagdist(m.v); dt = self.torso.d(m.v)
            tags = sorted(self.clay.tags, key=self.clay.tags.get)
            allD = np.hstack([dt[:, None], D]); E = np.exp(-(allD - allD.min(1, keepdims=True)) / soft); E /= E.sum(1, keepdims=True)
            W *= E[:, :1]
            for j, n in enumerate(tags):
                b = self.alias.get(n, n) if hasattr(self, 'alias') else n
                W[:, sk.idx[b]] += E[:, j + 1]
        if it: W = m.smoothed(it, 0.5, 0, None, W)
        m.w = (W / W.sum(1, keepdims=True)).astype(np.float32); return m

    @property
    def bvh(self):
        if getattr(self, '_bvh', None) is None: self._bvh = self.m.bvh()
        return self._bvh

    def bind(self, m, it=4):
        return self.sk.transfer(m, self.m, it, self.bvh)

    def wsum(self, m, *prefixes):
        ids = [i for n, i in self.sk.idx.items() if n.startswith(prefixes) and i < m.w.shape[1]]
        return m.w[:, ids].sum(1)

    # ------------------------------------------------------------ measuring
    def ring(self, y, n=32, gap=0.0, clay=None, cx=0.0, cz=None, a0=-np.pi, a1=np.pi, closed=True):
        """Points around the torso at height y (angle 0 = front, + toward left)."""
        clay = clay or self.torso
        cz = self.cz(y) if cz is None else cz
        a = np.linspace(a0, a1, n, endpoint=not closed)
        yy = np.broadcast_to(y, a.shape); c = np.stack([np.full(n, cx), yy, np.broadcast_to(cz, a.shape)], 1)
        d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        t = clay.cast(c, d, self.H, mode=2); t[t < 0] = 0.01
        return c + d * (t + gap)[:, None]

    def cz(self, y):
        r = np.array(self.secs); return np.interp(y, r[:, 0], r[:, 4])

    def front(self, x, y, gap=0.0, clay=None, back=False):
        clay = clay or self.torso; x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); s = -1 if back else 1
        O = np.stack([x.ravel(), y.ravel(), np.full(x.size, s * 2.0)], 1); D = np.tile([0, 0, -s * 1.], (x.size, 1))
        return (clay.hit(O, D, 4) - D * gap).reshape(x.shape + (3,))


# ====================================================================== garments
def ring_fix(G, it=2, closed=True):
    """Smooth a (rows, cols, 3) grid."""
    G = G.copy()
    for _ in range(it):
        L = np.roll(G, 1, 1); R = np.roll(G, -1, 1)
        if not closed: L[:, 0] = G[:, 0]; R[:, -1] = G[:, -1]
        U = np.vstack([G[:1], G[:-1]]); Dn = np.vstack([G[1:], G[-1:]])
        G = G * 0.4 + (L + R + U + Dn) * 0.15
    return G


def shell_from(G, closed=True, thick=0.0, lip=(True, True), flip=False, side=True):
    """Mesh a garment grid. thick>0 rolls the open edges inward."""
    G = np.asarray(G, float); R, C = G.shape[:2]
    m = grid(G, close_u=closed, flip=flip)
    N = m.n[:R * C].reshape(R, C, 3)
    def rim(i, j):
        # rows folding from edge i back toward the inside
        d = norm(G[i] - G[j]); n = N[i]
        return [G[i] + d * thick * 0.5 - n * thick * 0.3, G[i] - n * thick * 0.9 + d * thick * 0.1, G[i] - n * thick - d * thick * 2.5]
    pre = rim(0, 1)[::-1] if lip[0] and thick > 0 else []
    post = rim(R - 1, R - 2) if lip[1] and thick > 0 else []
    if not closed and thick > 0 and side:
        def srim(i, j):
            d = norm(G[:, i] - G[:, j]); n = N[:, i]
            return [G[:, i] + d * thick * 0.5 - n * thick * 0.3, G[:, i] - n * thick - d * thick * 2.0]
        l, r = srim(0, 1), srim(C - 1, C - 2)
        G = np.concatenate([np.stack(l[::-1], 1), G, np.stack(r, 1)], 1)
        padc = lambda q, row: np.concatenate([G[row, :2] + (q[0] - G[row, 2]), q, G[row, -2:] + (q[-1] - G[row, -3])])
        pre = [padc(q, 0) for q in pre]; post = [padc(q, R - 1) for q in post]
    C2 = G.shape[1]
    G2 = np.concatenate([np.array(pre).reshape(-1, C2, 3), G, np.array(post).reshape(-1, C2, 3)])
    o = grid(G2, close_u=closed, flip=flip)
    W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[R // 2], axis=0), axis=1))])
    if C2 != C: W = W - W[2]; se = np.maximum(np.minimum(W, W[-3] - W), 0)
    else: se = np.minimum(W, W[-1] - W) if not closed else np.full(C2, 9.0)
    # edge distance attribute: metres from nearest open end
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    e = np.minimum(L if lip[0] else L + 9, (L[-1] - L) if lip[1] else L + 9)
    e2 = np.concatenate([np.zeros(len(pre)), e, np.zeros(len(post))])
    v01 = np.concatenate([np.zeros(len(pre)), L / max(L[-1], 1e-6), np.ones(len(post))])
    flat = lambda X: np.concatenate([X.ravel(), X[:, 0]]) if closed else X.ravel()
    o.a['edge'] = flat(np.minimum(e2[:, None], se[None])); o.a['hem'] = flat(np.repeat(e2[:, None], C2, 1)); o.a['side'] = flat(np.repeat(se[None], len(e2), 0))
    o.a['along'] = flat(np.repeat(v01[:, None], C2, 1))
    o.a['lining'] = flat(np.repeat(np.concatenate([np.ones(len(pre)), np.zeros(R), np.ones(len(post))])[:, None], C2, 1))
    return o


def drape(body, ys, n=40, gap=0.01, loose=0.0, a0=-np.pi, a1=np.pi, closed=True, clay=None, folds=0, famp=0.0, seed=0, flare=0.0, hang=True, floor=None, shape=None, top_down=True, cz=None, smooth=2, fphase=None):
    """Rows of cloth around the torso from ys[0] (top) down to ys[-1]. With hang=True cloth falls
    straight from the widest point above instead of following hollows. Returns grid (rows, n, 3)."""
    clay = clay or body.torso; ys = np.asarray(ys, float)
    a = np.linspace(a0, a1, n, endpoint=not closed)
    d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    gapf = gap if callable(gap) else (lambda t: gap + 0 * t)
    Rr = np.zeros((len(ys), n)); C = np.zeros((len(ys), 3))
    zc = body.cz(ys) if cz is None else np.broadcast_to(cz, ys.shape)
    zc = ndsmooth(zc, 3)
    for i, y in enumerate(ys):
        c = A(0, y, zc[i]); C[i] = c
        t = clay.cast(np.tile(c, (n, 1)), d, body.H, mode=2); Rr[i] = np.maximum(t, 0.0)
    t01 = np.linspace(0, 1, len(ys))
    raw = Rr.copy()
    if hang:
        for i in range(1, len(ys)):
            Rr[i] = np.maximum(Rr[i], Rr[i - 1] - (ys[i - 1] - ys[i]) * (hang if hang is not True else 0.15) )
    Rr = Rr + np.array([gapf(t) for t in t01])[:, None] + (flare * t01 ** 1.5)[:, None]
    if shape is not None: Rr = shape(Rr, t01, a, raw)
    from scipy.ndimage import gaussian_filter
    if smooth: Rs = gaussian_filter(Rr, (smooth, smooth * 0.7), mode=('nearest', 'wrap' if closed else 'nearest')); Rr = np.maximum(Rs, raw + 0.002) if hang else Rs
    if folds:
        rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 4) if fphase is None else fphase
        f = np.sin(a * folds + ph[0]) * 0.6 + np.sin(a * (folds * 2 + 1) + ph[1]) * 0.3 + np.sin(a * max(1, folds // 2) + ph[2]) * 0.4
        amp = (famp(t01) if callable(famp) else famp * t01 ** 1.2)[:, None]
        Rr = Rr + f[None] * amp
        Rr = np.maximum(Rr, raw + 0.003)
    G = C[:, None] + d[None] * Rr[..., None]
    return G


def ndsmooth(x, s):
    from scipy.ndimage import gaussian_filter1d
    return gaussian_filter1d(np.asarray(x, float), s, mode='nearest') if len(x) > 3 else np.asarray(x, float)


def cloth(G, closed=True, thick=0.006, lip=(False, True), out=True):
    """Garment mesh from a top->bottom grid whose columns run with increasing angle (front=0, toward +x)."""
    # rows go downward, columns go +angle (from +z toward +x): cross(col=+x,row=-y) = -z  => inward, so flip
    return shell_from(G, closed, thick, lip, flip=out)




# ====================================================================== hands
def hand(body, L=0.19, W=0.085, T=0.03, nf=4, flen=1.0, fr=1.0, thumb=1.0, spread=1.0, tris=1800, wrist=None, nails=True, knuckle=1.0, curl=0.0, tip=0.8, square=0.0, h=None, web=1.0):
    """Left hand in T-pose: fingers along +X, palm down, thumb toward +Z. Sets finger joints on the skeleton.
    L wrist->middle fingertip, W palm width, T palm thickness. Returns (mesh with weights, info)."""
    sk = body.sk; w0 = sk['hand_l']; c = Clay(); 
    pl = L * 0.50                      # palm length
    fl = (L - pl) * flen
    k = T * 0.35
    X, Y, Z = np.eye(3)
    o = w0.copy()
    wr = wrist or W * 0.36
    # palm
    c.ell(o + X * pl * 0.52, (pl * 0.56, T * 0.52, W * 0.50), k=k, tag='hand_l', e=2.4 + square)
    c.cone(o - X * pl * 0.25, o + X * pl * 0.3, wr, W * 0.40, k=k * 1.5, tag='hand_l', flat=(1.0, max(0.55, T * 0.62 / (W * 0.40))), up=(0, 1, 0))
    # thenar pad
    c.ell(o + A(pl * 0.32, -T * 0.22, W * 0.26), (pl * 0.30, T * 0.42, W * 0.24), k=k, tag='hand_l')
    c.ell(o + A(pl * 0.40, -T * 0.18, -W * 0.28), (pl * 0.32, T * 0.36, W * 0.18), k=k, tag='hand_l')
    r1 = W / nf * 0.5 * fr * (1.0 if nf == 4 else 0.92)
    lens = {4: [0.94, 1.0, 0.95, 0.78], 3: [0.95, 1.0, 0.86], 2: [1, 0.9]}[nf]
    zs = (0.5 - (np.arange(nf) + 0.5) / nf) * W * 0.98 * (1.0 if nf == 4 else 0.95)
    tips = []; joints = []
    for i in range(nf):
        z = zs[i]; ln = fl * lens[i] * (1.08 if nf == 4 else 1.0)
        base = o + A(pl * (0.93 - 0.10 * abs(zs[i]) / W - (0.04 if i == nf - 1 else 0)), T * 0.02, z * 0.92)
        d = norm(A(1, -curl, z / W * 0.16 * spread))
        rr = r1 * (1.0 if i < nf - 1 or nf < 4 else 0.88) * (1.04 - 0.04 * i)
        j1 = base + d * ln * 0.50; e = base + d * (ln - rr * tip)
        b1, b2 = ('index1', 'index2') if i == 0 else ('fingers1', 'fingers2')
        c.cone(base - d * pl * 0.25, base + d * ln * 0.12, rr * 1.02, rr, k=k * 0.9 * web, tag='hand_l')
        c.cone(base, j1, rr, rr * 0.93, k=rr * 0.25, tag=f'{b1}_l#{i}')
        c.cone(j1, e, rr * 0.93, rr * tip, k=rr * 0.25, tag=f'{b2}_l#{i}')
        if knuckle: c.ball(base + Y * rr * 0.25 - d * rr * 0.2, rr * 0.85 * (0.9 + 0.1 * knuckle), k=rr * 0.6, tag='hand_l')
        tips.append((e, d, rr * tip)); joints.append((base, j1))
    # thumb
    tb = o + A(pl * 0.22, -T * 0.18, W * 0.36); td = norm(A(0.72, -0.22 - curl, 0.66)); tl = L * 0.40 * thumb; tr = r1 * 1.12
    t1 = tb + td * tl * 0.5; td2 = norm(A(0.9, -0.2 - curl, 0.42)); t2 = t1 + td2 * (tl * 0.55 - tr * 0.6)
    c.cone(tb - td * tl * 0.1, t1, tr * 1.35, tr * 1.02, k=k, tag='thumb1_l#t')
    c.cone(t1, t2, tr * 1.0, tr * tip, k=tr * 0.25, tag='thumb2_l#t')
    tips.append((t2, td2, tr * tip))
    # joints on the shared rig
    sk.set('index1_l', joints[0][0]); sk.set('index2_l', joints[0][1])
    sk.set('fingers1_l', np.mean([j[0] for j in joints[1:]], 0)); sk.set('fingers2_l', np.mean([j[1] for j in joints[1:]], 0))
    sk.set('thumb1_l', tb); sk.set('thumb2_l', t1)
    m = c.mesh(h or r1 / 4.5, tris=tris).largest()
    alias = {n: n.split('#')[0] for n in c.tags}
    sk.from_clay(m, c, soft=r1 * 0.45, it=3, alias=alias)
    # forearm share at the wrist
    sk.mixw(m, 'forearm_l', sstep(pl * 0.12, -pl * 0.2, m.v[:, 0] - o[0]) * 0.8)
    info = dict(tips=tips, c=c, r=r1, pl=pl, o=o, W=W, T=T, L=L)
    # nail mask & palm mask for painting
    nl = np.zeros(len(m.v))
    for e, d, rr in tips:
        upv = norm(Y - d * (Y @ d)) if e is not t2 else norm(A(0, 0.8, 0.6) - d * (A(0, 0.8, 0.6) @ d))
        q = m.v - (e + d * rr * 0.1); al = q @ d; rad = q - np.outer(al, d); hgt = rad @ upv; sd = np.linalg.norm(rad - np.outer(hgt, upv), axis=1)
        nl = np.maximum(nl, sstep(rr * 0.75, rr * 0.5, sd) * sstep(rr * 0.3, rr * 0.6, hgt) * sstep(-rr * 1.3, -rr * 0.9, al))
    m.a['nail'] = nl if nails else nl * 0
    m.a['palm'] = sstep(0.1, -0.6, m.n[:, 1])
    m.a['knuck'] = np.exp(-((m.v[:, 0] - (o[0] + pl * 0.93)) / (r1 * 1.2)) ** 2) * sstep(0, 0.7, m.n[:, 1])
    info['grip'] = o + A(pl * 0.72, -T * 0.5 - r1 * 0.9, 0)
    return m, info


def glove_or_skin(col, nail='#e8c0b0', palm=None, blush='#c06050', cls='skin', rough=0.5, nailA=0.7, extra=None):
    def P(t):
        if palm: t.mix(palm, t['palm'] * 0.7)
        t.mix(blush, t['knuck'] * 0.25)
        t.mul(1 + 0.04 * t.noise(60, 2))
        if extra: extra(t)
        n = sstep(0.4, 0.7, t['nail']); t.mix(nail, n * nailA); t.rough = lerp(t.rough, 0.3, n * nailA); t.h = t.h + n * 0.0006
        if cls == 'skin': t.mask = np.clip(t['knuck'], 0, 1) * (1 - n); t.cavity = np.ones(t.n); t.pore = 0.5 * (1 - n)
    return M(cls, col, rough, P)


def limb_grid(clay, pts, n=16, gap=0.01, rmax=0.3, up=(0, 1, 0), rfun=None, smooth=1.5, cap_r=None, hang=0.0):
    """Rings around a path, fitted to clay by casting outward. rfun(t, ang, r)->r adjusts radii."""
    from scipy.ndimage import gaussian_filter
    P = np.asarray(pts, float); T, B, N = frames_along(P, up)
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    d = np.cos(ang)[None, :, None] * B[:, None] + np.sin(ang)[None, :, None] * N[:, None]
    O = np.repeat(P[:, None], n, 1)
    r = clay.cast(O.reshape(-1, 3), d.reshape(-1, 3), rmax, mode=1).reshape(len(P), n) if clay is not None else np.zeros((len(P), n))
    r[r < 0] = rmax if cap_r is None else cap_r
    if cap_r is not None: r = np.minimum(r, cap_r)
    if smooth: r = gaussian_filter(r, (smooth, smooth), mode=('nearest', 'wrap'))
    t = np.linspace(0, 1, len(P))
    r = r + gap
    if rfun is not None: r = rfun(t[:, None], ang[None], r)
    return P[:, None] + d * r[..., None]


def limb_mesh(G, thick=0.006, lip=(False, True)):
    # limb_grid: columns go B->N, rows along T => outward like sweep()
    return shell_from(G, True, thick, lip, flip=False)


def band(path, width, thick, up=(0, 1, 0), closed=True, out=None, seg=None):
    """Flat strap along a path; `out` = outward normals per point (or inferred from centroid)."""
    P = np.asarray(path, float)
    if out is None: c = P.mean(0); out = norm((P - c) * (1 - np.abs(norm(up))))
    w, t = width / 2, thick
    prof = np.array([(w, -t * 0.3), (w, t * 0.6), (w * 0.86, t), (-w * 0.86, t), (-w, t * 0.6), (-w, -t * 0.3)])
    # sweep profile x across (side), y along `up`=outward normal
    m = sweep(P, 1.0, up=out, closed=closed, prof=prof * A(1, 1), cap=(not closed, not closed), capn=1)
    return m


def fitted(body, field, gap=0.01, src=None, smooth=0, thick=0.006, rim=True, relax=3, disp=None, inner=False):
    """Garment cut from the mannequin surface where field(P)>0, pushed out by gap."""
    src = src or body.m
    m = clip(src, field(src.v))
    if not len(m.f): return m
    # relax the cut edge along itself
    if relax:
        for L in loops(m):
            for _ in range(relax):
                p = m.v[L]; m.v[L] = p * 0.5 + (np.roll(p, 1, 0) + np.roll(p, -1, 0)) * 0.25
    g = gap(m.v) if callable(gap) else np.full(len(m.v), gap)
    n0 = m.n.copy(); m.v = m.v + n0 * g[:, None]
    if smooth:
        bw = np.ones(len(m.v)); bw[np.unique(m.boundary())] = 0.3
        m.v = m.smoothed(smooth, 0.5, 0, bw); m.v = push_out(body.clay, m.v, g * 0.7)
    m.normals()
    if disp is not None: m.v = m.v + m.n * disp(m)[:, None]; m.normals()
    m.a['edge'] = edge_dist(m, maxd=0.5)
    if rim and thick > 0: m = add_rim(m, thick, inner)
    return m


def add_rim(m, thick, inner=False, depth=None):
    """Fold open boundaries inward to suggest thickness."""
    if inner: 
        o = solidify(m, thick); o.meta = dict(m.meta); return o
    depth = depth or thick * 3
    V, F, N = [m.v], [m.f], [m.n]; nv = len(m.v); idx = [np.arange(nv)]
    # inward tangent per boundary vertex
    acc = np.zeros_like(m.v); cnt = np.zeros(len(m.v))
    cen = m.centers()
    for k in range(3): np.add.at(acc, m.f[:, k], cen); np.add.at(cnt, m.f[:, k], 1)
    inward = acc / np.maximum(cnt, 1)[:, None] - m.v
    for L in loops(m):
        p, n = m.v[L], m.n[L]; t = inward[L] - n * (inward[L] * n).sum(1, keepdims=True); t = norm(t)
        for _ in range(3): t = norm(t + np.roll(t, 1, 0) + np.roll(t, -1, 0))
        r1 = p - n * thick * 0.5 - t * thick * 0.35; r2 = p - n * thick + t * thick * 0.3; r3 = p - n * thick * 1.1 + t * depth
        k = len(L); i1 = nv + np.arange(k); i2 = i1 + k; i3 = i2 + k; nv += 3 * k
        V += [r1, r2, r3]; N += [norm(n - t), -t * 0.5 - n * 0.5, -n]; idx += [L, L, L]
        for A_, B_ in ((L, i1), (i1, i2), (i2, i3)):
            a2, b2 = np.roll(A_, -1), np.roll(B_, -1)
            # boundary edge L[i]->L[i+1] runs with the face on its left; new faces go on the right
            F += [np.stack([a2, A_, B_], 1), np.stack([a2, B_, b2], 1)]
    o = m.take(np.concatenate(idx), np.vstack(F)); o.v = np.vstack(V); o.n = norm(np.vstack(N))
    o.a['lining'] = np.concatenate([np.zeros(len(m.v)), np.ones(nv - len(m.v))])
    if 'edge' in o.a: o.a['edge'][len(m.v):] = 0
    return o


# ====================================================================== rig finishing
def std_helpers(b, belly=None, amount=1.0):
    """Half-rotation helpers at shoulders, elbows, hips and knees keep volume in extreme poses."""
    sk = b.sk; H = []
    for s in ('_l', '_r'):
        for j, f in (('upperarm', 0.5), ('forearm', 0.5), ('thigh', 0.5), ('shin', 0.5)):
            n = j + s; hn = sk.add('h_' + n, sk.parent[n], sk[n], k='half', src=n, f=f); H.append((n, hn))
    b.helpers = H
    if belly is not None:
        c, r, amt = belly; sk.add('belly', 'spine', c, k='jiggle', s='belly', amt=amt, breath=0.012); b.belly = (A(c), A(r))
    return b


def apply_helpers(b, m):
    """Split blended joint weights onto the helper bones."""
    if m.w is None or m.meta.get('nohelp'): return m
    sk = b.sk; W = sk.fit(m.w).astype(float).copy()
    for n, hn in getattr(b, 'helpers', []):
        i, hi = sk.idx[n], sk.idx[hn]
        # descendants of n count as the child side
        kids = [sk.idx[k] for k in sk.names if k == n or is_desc(sk, k, n)]
        cw = W[:, kids].sum(1); mix = (cw > 0.02) & (cw < 0.98)
        if not mix.any(): continue
        # move equal shares of both sides to the helper, preserving the mean rotation
        take = np.where(mix, np.minimum(cw, 1 - cw) * 0.8, 0)
        par = [k for k in range(W.shape[1]) if k not in kids]
        W[:, kids] *= (1 - take / np.maximum(cw, 1e-6))[:, None]
        W[:, par] *= (1 - take / np.maximum(1 - cw, 1e-6))[:, None]
        W[:, hi] += 2 * take
    if hasattr(b, 'belly'):
        c, r = b.belly; q = (m.v - c) / r; f = np.exp(-(q ** 2).sum(1) * 1.5) * 0.8 * sstep(-0.2, 0.6, q[:, 2] + 0.3)
        arm = W[:, [sk.idx[k] for k in sk.names if k.startswith(('upperarm', 'forearm', 'hand', 'thigh', 'shin', 'h_'))]].sum(1)
        f = f * (1 - np.clip(arm * 2, 0, 1)); W *= (1 - f)[:, None]; W[:, sk.idx['belly']] += f
    m.w = W.astype(np.float32); return m


def is_desc(sk, k, anc):
    p = sk.parent.get(k)
    while p:
        if p == anc: return True
        p = sk.parent.get(p)
    return False


def std_sockets(b, grip, top, mouth, chest_z=None, back_z=None):
    sk = b.sk; g = A(grip); uc = sk['upperchest']; ua = sk['upperarm_l']; hp = sk['hips']
    sk.sock('hand_l', 'hand_l', g); sk.sock('hand_r', 'hand_r', g * A(-1, 1, 1))
    sk.sock('head', 'head', top); sk.sock('mouth', 'head', mouth)
    fz = b.front(0, uc[1])[2] if chest_z is None else chest_z; bz = b.front(0, uc[1], back=True)[2] if back_z is None else back_z
    sk.sock('chest', 'upperchest', (0, uc[1], fz)); sk.sock('back', 'upperchest', (0, uc[1], bz))
    sx = ua[0] * 0.82; t = b.clay.cast([[sx, ua[1] + 1, ua[2]]], [[0, -1, 0]], 2)[0]; sy = ua[1] + 1 - t if t > 0 else ua[1] + 0.08
    sk.sock('shoulder_l', 'upperchest', (sx, sy, ua[2])); sk.sock('shoulder_r', 'upperchest', (-sx, sy, ua[2]))
    r = b.ring(hp[1], 4, a0=np.pi / 2, a1=np.pi / 2 + 0.01, closed=False)[0]; sk.sock('hip', 'hips', r)
    bel = b.front(0, lerp(hp[1], uc[1], 0.4))[2]
    sk.sock('carry', 'upperchest', (0, lerp(hp[1], uc[1], 0.55), max(fz, bel) + 0.12 * b.H / 1.8))


def measure(b, **kw):
    """Body measurements for animators (metres, rest pose)."""
    sk = b.sk; r3 = lambda v: round(float(v), 3)
    hp, ch, ua = sk['hips'], sk['chest'], sk['upperarm_l']
    ys = np.linspace(hp[1] - 0.05 * b.H, ua[1] - 0.08 * b.H, 8); prof = []
    for y in ys:
        R = b.ring(y, 24); prof.append([r3(y), r3(R[:, 0].max()), r3(R[:, 2].max()), r3(R[:, 2].min())])
    L = b.limbs
    d = dict(hipY=r3(hp[1]), shoulder=[r3(x) for x in ua], armLen=r3(sk['hand_l'][0] - ua[0]), legLen=r3(sk['thigh_l'][1] - sk['foot_l'][1]),
             armR=r3(np.mean(L['upperarm'][2])), legR=r3(np.mean(L['thigh'][2])), girth=prof, eyeY=r3(sk['eye_l'][1]))
    # how far the upper arm can drop from T before the hand meets the body
    best = 80
    for ang in range(85, 20, -1):
        a = math.radians(ang); ln = d['armLen'] + 0.03 * b.H; ok = True
        for f in (0.55, 0.8, 1.0):
            p = ua + A(math.cos(a), -math.sin(a), 0) * ln * f
            if b.torso.d(p[None])[0] < d['armR'] * 0.75: ok = False; break
        if ok: best = ang; break
    d['armDown'] = best
    d.update(kw); return d


# ====================================================================== common pieces
def boot(b, top=0.25, toe=0.20, w=0.06, h=0.07, shaft=0.055, cuff=0.0, heel=0.02, point=0.0, gap=0.012, tris=900, sole=0.015, curl=0.0):
    """Left boot/shoe around the foot joints. Returns clay-meshed upper with weights."""
    ft, to, sh = b['foot'], b['toe'], b['shin']; c = Clay(); x = ft[0]
    L = b.limbs['shin']; rr = np.interp(top, [ft[1], sh[1]], [L[2][-1], L[2][0]]) + gap if shaft is None else shaft
    ank = L[2][-1] + gap
    c.ell((x, h * 0.75, ft[2] + toe * 0.42), (w, h * 0.72, toe * 0.62), k=0.02, e=2.3)
    c.ell((x, h * 0.62 + curl, ft[2] + toe * (0.78 + point * 0.3)), (w * (0.92 - point * 0.5), h * 0.55, toe * (0.36 + point * 0.3)), k=0.03)
    c.ell((x, h * 0.8, ft[2] - w * 0.25), (w * 0.85, h * 0.8, w * 0.95), k=0.02)
    if top > ft[1] + 0.02:
        c.cone((x, h, ft[2] - 0.005), (x, top, lerp(ft[2], sh[2], (top - ft[1]) / (sh[1] - ft[1]))), ank, rr, k=0.03)
        if cuff: c.cone((x, top - cuff, lerp(ft[2], sh[2], (top - cuff - ft[1]) / (sh[1] - ft[1]))), (x, top, lerp(ft[2], sh[2], (top - ft[1]) / (sh[1] - ft[1]))), rr * 1.12, rr * 1.3, k=0.006)
        c.plane((x, top + rr * 0.2, 0), (0, 1, 0), k=0.004)
    c.plane((x, 0.0, 0), (0, -1, 0), k=0.004)
    m = c.mesh(max(w / 9, 0.004), tris=tris)
    m.a['sole'] = sstep(sole * 1.6, sole * 0.8, m.v[:, 1])
    tz = sstep(to[2] - 0.05, to[2] + 0.03, m.v[:, 2]) * sstep(h * 1.6, h, m.v[:, 1]); sz = sstep(ft[1] - 0.01, ft[1] + 0.07, m.v[:, 1])
    b.sk.blend(m, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz})
    return m


def skirt_rig(b, G, n=8, segs=3, name='sk', follow=0.75, stiff=1.0, kind='skirt', parent='hips', top=0.0, closed=True, a=None):
    """Chains of helper bones around a skirt grid (rows top->bottom). Returns f(mesh)->mesh assigning weights."""
    sk = b.sk; R, C = G.shape[:2]; cen = G.mean(1)
    ang = np.arctan2(G[R // 2, :, 0] - cen[R // 2, 0], G[R // 2, :, 2] - cen[R // 2, 2])
    r0 = int(top * (R - 1)); rows = np.linspace(r0, R - 1, segs + 1).round().astype(int)
    chains, angs = [], []
    for i in range(n):
        ci = int(round(i * (C if closed else C - 1) / (n if closed else n - 1))) % C
        th = ang[ci]; angs.append(th); pts = G[rows, ci] * 1.0
        pts = cen[rows] + (pts - cen[rows]) * 0.92
        # legs drive nearby panels: front panels follow strongly, back less
        sx = math.sin(th); fw = math.cos(th)
        wl = np.clip(0.5 + sx * 1.2, 0, 1); k = follow * (0.55 + 0.45 * max(fw, 0) + 0.0) if fw > -0.3 else follow * 0.45
        fol = [[nm, round(float(k * w), 3)] for nm, w in (('thigh_l', wl), ('thigh_r', 1 - wl)) if w > 0.05]
        chains.append(sk.chain(f'{name}{i}_', parent, pts, k='spring', s=kind, stiff=stiff, follow=fol, rad=0.03))
    angs = np.array(angs); ys = G[rows][:, :, 1].mean(1)

    def bind(m, base=None):
        P = m.v; th = np.arctan2(P[:, 0] - np.interp(-P[:, 1], -cen[:, 1], cen[:, 0]), P[:, 2] - np.interp(-P[:, 1], -cen[:, 1], cen[:, 2]))
        W = sk.zeros(len(P)).astype(float)
        d = np.abs((th[:, None] - angs[None] + np.pi) % (2 * np.pi) - np.pi); o = np.argsort(d, 1)[:, :2]
        d0, d1 = d[np.arange(len(P)), o[:, 0]], d[np.arange(len(P)), o[:, 1]]; f1 = d0 / np.maximum(d0 + d1, 1e-9)
        # vertical blend: segment centres
        mids = (ys[:-1] + ys[1:]) / 2; knots = np.concatenate([[ys[0]], mids]); 
        t = np.interp(-P[:, 1], -knots, np.arange(len(knots), dtype=float))   # 0 = parent, 1.. = seg centres
        for j in range(len(P)):
            k0 = min(int(t[j]), segs - 1) if segs > 0 else 0; fr = t[j] - k0
            for ci, w in ((o[j, 0], 1 - f1[j]), (o[j, 1], f1[j])):
                for kk, ww in ((k0, 1 - fr), (k0 + 1, fr)):
                    bn = parent if kk == 0 else chains[ci][min(kk, segs) - 1]; W[j, sk.idx[bn]] += w * ww
        m.w = W.astype(np.float32); m.meta['nohelp'] = True; return m
    bind.chains = chains
    return bind


def leg_colliders(b, k=1.0):
    L = b.limbs; return [['thigh_l', 'shin_l', round(float(np.mean(L['thigh'][2])) * k, 3)], ['thigh_r', 'shin_r', round(float(np.mean(L['thigh'][2])) * k, 3)],
                         ['shin_l', 'foot_l', round(float(np.mean(L['shin'][2])) * k, 3)], ['shin_r', 'foot_r', round(float(np.mean(L['shin'][2])) * k, 3)]]


def neck_graft(b, head_clay, origin, k=1.0, top=0.0, inset=0.003, blend=0.03):
    """Add the head's neck volume (below local height `top`) to the mannequin so collars meet it cleanly."""
    for c in (b.clay, b.torso):
        lo, hi = c.lo.copy(), c.hi.copy()
        with c.group('add', k=blend):
            c.ref(head_clay, -inset / k, k=0, c=tuple(origin), scale=k); c.plane((0, origin[1] + top * k, 0), (0, 1, 0), k=0.01)
        c.lo = np.minimum(lo, c.lo); c.hi[1] = max(hi[1], origin[1] + top * k); c.hi[0] = hi[0]; c.lo[0] = lo[0]
    return b


def yoke(b, field, mat, lk, gap=0.0, **kw):
    """Exposed skin of the mannequin where field>0."""
    m = fitted(b, field, gap, thick=0, rim=False, relax=2)
    if len(m.f): m.fill('p1', 0.1); lk.add(m, mat, name='skin')
    return m


# ====================================================================== tailored upper garments
def _f(x):
    return x if callable(x) else (lambda a, *_: np.full(np.shape(a), float(x)))


class Tailor:
    """Samples the torso surface. Coordinates: angle a (0 front, pi/2 left) and height-like v.
    Below the pivot v is plain height; above it rays tilt upward so v continues over the shoulders to the neck."""

    def __init__(self, b, clay=None, cz=None, pivot=None, reach=None):
        self.b = b; self.clay = clay or b.torso; self.cz = cz; ua = b['upperarm']
        self.piv = ua[1] - 0.02 * b.H if pivot is None else pivot
        self.reach = reach or ua[0] * 0.95          # v-length that corresponds to 90 degrees of tilt
        self.zc0 = float(self.axis_z(self.piv))

    def axis_z(self, y):
        y = np.asarray(y, float)
        if self.cz is None: return self.b.cz(y)
        return self.cz(y) if callable(self.cz) else np.full_like(y, self.cz)

    def rays(self, a, v):
        a, v = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float))
        y = np.minimum(v, self.piv); el = np.clip((v - self.piv) / self.reach, 0, 1.5)
        z = np.where(v > self.piv, self.zc0, self.axis_z(y))
        c = np.stack([np.zeros_like(a), y, z], -1)
        d = np.stack([np.sin(a) * np.cos(el), np.sin(el), np.cos(a) * np.cos(el)], -1)
        return c, d

    def radius(self, a, v):
        c, d = self.rays(a, v)
        r = self.clay.cast(c.reshape(-1, 3), d.reshape(-1, 3), self.b.H, mode=2)
        return np.maximum(r, 0.005).reshape(c.shape[:-1]), c, d

    def at(self, a, v, gap=0.0):
        r, c, d = self.radius(a, v); return c + d * (r + gap)[..., None]

    def v_of(self, p):
        """(a, v) of a surface point."""
        p = np.asarray(p, float); q = p - A(0, self.piv, self.zc0)
        if p[1] <= self.piv: return math.atan2(p[0], p[2] - float(self.axis_z(p[1]))), p[1]
        return math.atan2(q[0], q[2]), self.piv + math.atan2(q[1], math.hypot(q[0], q[2])) * self.reach

    def neckline(self, front, side, back, pw=1.0):
        """f(a)->v through three heights measured on the body surface (front, side, back y of the neckline)."""
        def vat(a, y):
            # find v whose surface point has height y
            vs = np.linspace(self.piv - 0.5 * self.b.H * 0.5, self.piv + self.reach * 1.45, 120); P = self.at(np.full(120, a), vs)
            i = np.argmax(P[:, 1] >= y) if (P[:, 1] >= y).any() else 119; return vs[i]
        f, s_, k = vat(0, front), vat(np.pi / 2, side), vat(np.pi, back)
        def fn(a):
            a = np.abs((np.asarray(a) + np.pi) % (2 * np.pi) - np.pi) / (np.pi / 2)
            return np.where(a < 1, lerp(f, s_, np.clip(a, 0, 1) ** pw), lerp(s_, k, sstep(1, 2, a)))
        return fn


def garment(b, bottom, top, n=40, rows=(8, 6, 5), gap=0.012, sleeves=None, armhole=None, opening=None, tailor=None, hang=0.3, smooth=3,
            thick=0.006, shape=None, pits=None, disp=None, relax=8, under=None):
    """Seamless upper garment.
    bottom, top: v or f(angle)->v for hem and neckline (see Tailor; Tailor.neckline builds one from heights).
    sleeves: dict(to, ease, rows, puff, bell, fold, r) or None. armhole: half width in columns, False for none.
    opening: f(t 0..1 hem->neck)->half angle of a front slit. gap, shape: number or f(t, a)."""
    T = tailor or Tailor(b); ua = b['upperarm']; H = b.H
    armR = float(b.limbs['upperarm'][2][0])
    if pits is None:
        vlo = T.v_of(A(ua[0] * 0.8, ua[1] - armR * 1.1, ua[2]))[1]; vhi = T.v_of(A(ua[0] * 0.85, ua[1] + armR * 1.0, ua[2]))[1]
    else: vlo, vhi = pits
    bot, tp = _f(bottom), _f(top); gp = gap if callable(gap) else (lambda t, a: gap + 0 * t + 0 * a)
    closed = opening is None; nb, na, nt = rows; R = nb + na + nt
    hw = armhole or max(2, int(round(n * (0.085 if closed else 0.10))))
    t01 = np.linspace(0, 1, R + 1)
    if closed: Ang = np.repeat(np.linspace(-np.pi, np.pi, n, endpoint=False)[None], R + 1, 0)
    else:
        o = np.array([float(opening(t)) for t in t01]); u = np.linspace(0, 1, n); Ang = o[:, None] + (2 * np.pi - 2 * o[:, None]) * u[None]
    yb, yt = bot(Ang[0]), tp(Ang[R])
    # level rows near the arm holes, blending to follow hem and neck elsewhere
    A_mid = Ang[nb + na // 2]; sidew = sstep(0.55, 0.95, np.abs(np.sin(A_mid)))
    lo_f, hi_f = lerp(yb, yt, nb / R), lerp(yb, yt, (nb + na) / R)
    if armhole is False: sidew = sidew * 0
    ylo = lerp(lo_f, np.clip(vlo, yb + 0.01, None), sidew); yhi = lerp(hi_f, vhi, sidew)
    yhi = np.minimum(yhi, yt - 0.01 * H); ylo = np.minimum(ylo, yhi - 0.03 * H); ylo = np.maximum(ylo, yb) if nb == 0 else np.maximum(ylo, yb + 0.005)
    if nb == 0: ylo = yb
    V = np.zeros((R + 1, n))
    for j in range(R + 1):
        V[j] = lerp(yb, ylo, j / max(nb, 1)) if j < nb else lerp(ylo, yhi, (j - nb) / na) if j <= nb + na else lerp(yhi, yt, (j - nb - na) / nt)
    rad, C, Dd = T.radius(Ang, V); raw = rad.copy()
    if hang:
        for j in range(nb - 1, -1, -1): rad[j] = np.maximum(rad[j], rad[j + 1] - np.maximum(V[j + 1] - V[j], 0) * (1 - hang) * 1.2)
    from scipy.ndimage import gaussian_filter
    if smooth: rad = np.maximum(gaussian_filter(rad, (smooth * 0.4, smooth * 0.5), mode=('nearest', 'wrap' if closed else 'nearest')), raw)
    TT = np.repeat(t01[:, None], n, 1)
    rad = rad + gp(TT, Ang) + (shape(TT, Ang) if shape is not None else 0)
    G = C + Dd * rad[..., None]
    S = Soup()
    I = S.add(G.reshape(-1, 3), part=np.zeros(G[..., 0].size), along=TT.ravel(), ang=Ang.ravel()).reshape(R + 1, n)
    holes = []
    if armhole is not False:
        for s in (1, -1):
            ci = int(np.argmin(np.abs((A_mid - s * np.pi / 2 + np.pi) % (2 * np.pi) - np.pi))); holes.append((s, ci - hw, ci + hw, nb, nb + na))
    inh = lambda i, j: any(i0 <= i < i1 and j0 <= j < j1 for _, i0, i1, j0, j1 in holes)
    for j in range(R):
        for i in range(n if closed else n - 1):
            if inh(i, j): continue
            a_, b_, c_, d_ = I[j, i], I[j, (i + 1) % n], I[j + 1, (i + 1) % n], I[j + 1, i]; S.f += [(a_, b_, c_), (a_, c_, d_)]
    g0 = float(np.mean(gp(np.full(1, 0.7), np.zeros(1))))
    for s, i0, i1, j0, j1 in holes:
        L = [(i, j0) for i in range(i0 + hw, i1)] + [(i1, j) for j in range(j0, j1)] + [(i, j1) for i in range(i1, i0, -1)] + [(i0, j) for j in range(j1, j0, -1)] + [(i, j0) for i in range(i0, i0 + hw)]
        L = np.array([I[j, i % n] for i, j in L])
        if sleeves is not None: _sleeve(b, S, L, s, sleeves, g0)
    m = S.mesh(); used = np.unique(m.f); rm = -np.ones(len(m.v), int); rm[used] = np.arange(len(used)); m = m.take(used, rm[m.f])
    w = np.zeros(len(m.v))
    if armhole is not False:
        for s in (1, -1): w = np.maximum(w, np.exp(-((np.linalg.norm((m.v - ua * A(s, 1, 1)) / (armR * A(1.5, 1.7, 1.7)), axis=1)) ** 2) * 1.5))
    bidx = np.unique(m.boundary())
    if sleeves is None:
        # round off arm holes: smooth boundary loops in place
        for L in loops(m):
            if len(L) == 2 * (2 * hw + na) and abs(m.v[L, 0].mean()) > ua[0] * 0.4:
                for _ in range(6): p = m.v[L]; m.v[L] = p * 0.5 + (np.roll(p, 1, 0) + np.roll(p, -1, 0)) * 0.25
    w[bidx] = 0
    cl = under or (b.clay if sleeves is not None else T.clay)
    for _ in range(relax):
        Q = m.smoothed(2, 0.5, 0, w); act = w > 0.03; Q[act] = push_out(cl, Q[act], g0 * 0.85, 3); m.v = Q
    m.normals()
    if disp is not None: m.v = m.v + m.n * np.asarray(disp(m))[:, None]; m.normals()
    m.a['edge'] = edge_dist(m, maxd=0.6)
    b.bind(m, 3)
    m.meta['G'] = G
    if thick: m2 = add_rim(m, thick); m2.meta = m.meta; m = m2
    return m


def _sleeve2(b, S, L, s, o, g0):
    """Sleeve with a dense, rounded shoulder cap."""
    o = {**dict(to=0.97, ease=0.012, rows=12, puff=0.0, bell=0.0, r=None, fold=0.0, nf=7, drop=0.0), **o}
    X = A(s, 1, 1); ua, ha = b['upperarm'] * X, b['hand'] * X; ax = norm(ha - ua); Ln = np.linalg.norm(ha - ua)
    P0 = S.P(L); k = len(L); c0 = P0.mean(0)
    up = A(0, 1, 0); fw = norm(np.cross(ax, up))
    rel = P0 - c0; th0 = np.unwrap(np.arctan2(rel @ fw, rel @ up))
    dirn = np.sign(th0[-1] - th0[0]) or 1
    th1 = th0[0] + dirn * np.arange(k) * 2 * np.pi / k; th1 = th1 + np.mean(th0 - th1)
    ease = _f(o['ease']); prev = L; end = o['to']; armR = b.limbs['upperarm'][2]
    x0 = ((c0 - ua) @ ax) / Ln
    ncap = 6; capL = min(0.16, (end - x0) * 0.5)
    xs = np.concatenate([x0 + capL * (np.arange(1, ncap + 1) / ncap) ** 1.2, np.linspace(x0 + capL, end, o['rows'] + 1)[1:]])
    rel0 = rel - np.outer(rel @ ax, ax); r_start = np.linalg.norm(rel0, axis=1); off0 = (rel @ ax)
    for x in xs:
        t = np.clip((x - x0) / (end - x0), 0, 1); q = np.clip((x - x0) / capL, 0, 1); bl = sstep(0, 1, q)
        c = ua + ax * Ln * x - up * o['drop'] * t
        th = lerp(th0, th1, bl); d = np.cos(th)[:, None] * up + np.sin(th)[:, None] * fw
        cc = ua + ax * Ln * max(x, 0.08)
        rr = b.clay.cast(np.tile(cc, (k, 1)), d, armR[0] * 2.0, mode=1); rr[rr < 0] = armR[0]
        rr = np.minimum(rr, np.median(rr) * 1.15)
        if o['r'] is not None: rr = np.maximum(rr, _f(o['r'])(np.full(k, t)))
        rad = rr + g0 + ease(np.full(k, t)) + o['bell'] * t ** 2 + o['puff'] * np.sin(np.pi * t)
        if o['fold']: rad = rad + o['fold'] * np.sin(th * o['nf'] + t * 5) * np.sin(np.pi * t) ** 0.5 + o['fold'] * 0.8 * np.sin(t * 28 + np.sin(th * 2) * 1.5) * sstep(0.3, 0.6, t)
        # rounded shoulder: hold the armhole's size a little, then taper onto the arm
        e_ = 1 - (1 - q) ** 2
        cen = lerp(c0 + ax * Ln * (x - x0), c, e_)
        Q = cen + d * lerp(r_start, rad, e_)[:, None] + np.outer(off0 * (1 - e_), ax)
        ids = S.add(Q, part=np.full(k, float(s)), along=np.full(k, t), ang=th)
        S.strip(prev, ids, True, flip=False); prev = ids


def _sleeve(b, S, L, s, o, g0):
    if o.get('fine'): return _sleeve2(b, S, L, s, {k: v for k, v in o.items() if k != 'fine'}, g0)
    o = {**dict(to=0.97, ease=0.012, rows=12, puff=0.0, bell=0.0, r=None, fold=0.0, nf=7, drop=0.0), **o}
    X = A(s, 1, 1); ua, ha = b['upperarm'] * X, b['hand'] * X; ax = norm(ha - ua); Ln = np.linalg.norm(ha - ua)
    P0 = S.P(L); k = len(L)
    c0 = P0.mean(0)
    # angular coordinate of each loop vertex around the arm axis
    up = A(0, 1, 0); fw = norm(np.cross(ax, up)) ; 
    rel = P0 - c0; th0 = np.unwrap(np.arctan2(rel @ fw, rel @ up))
    dirn = np.sign(th0[-1] - th0[0]) or 1
    # even spacing target, preserving phase of the first vertex (bottom)
    th1 = th0[0] + dirn * np.arange(k) * 2 * np.pi / k
    th1 = th1 + np.mean(th0 - th1)
    ease = _f(o['ease']); prev = L; end = o['to']
    armR = b.limbs['upperarm'][2]
    for r_ in range(1, o['rows'] + 1):
        t = r_ / o['rows']
        x = lerp(max(0.0, ((c0 - ua) @ ax) / Ln) + 0.06, end, (r_ / o['rows']))
        c = ua + ax * Ln * x; c = c - up * o['drop'] * t
        bl = sstep(0, 0.35, t * (end) * 2.2)
        th = lerp(th0, th1, bl)
        d = np.cos(th)[:, None] * up + np.sin(th)[:, None] * fw
        rr = b.clay.cast(np.tile(c, (k, 1)), d, armR[0] * 2.0, mode=1); rr[rr < 0] = armR[0]
        rr = np.minimum(rr, np.median(rr) * 1.25)
        if o['r'] is not None: rr = np.maximum(rr, _f(o['r'])(np.full(k, t))) 
        e = g0 + ease(np.full(k, t)) + o['bell'] * t ** 2 + o['puff'] * np.sin(np.pi * min(1, t * 1.0)) 
        rad = rr + e
        if o['fold']: rad = rad + o['fold'] * np.sin(th * o['nf'] + t * 5) * np.sin(np.pi * t) ** 0.5 + o['fold'] * 0.8 * np.sin(t * 28 + np.sin(th * 2) * 1.5) * sstep(0.3, 0.6, t)
        Q = c + d * rad[:, None]
        if r_ <= 3: Q = lerp(P0 + ax * Ln * (x - ((c0 - ua) @ ax) / Ln), Q, sstep(0, 3.5, r_) * 0.7 + 0.3 * r_ / 3.5)
        ids = S.add(Q, part=np.full(k, float(s)), along=np.full(k, t), ang=th)
        S.strip(prev, ids, True, flip=False)
        prev = ids


def neck_yoke(b, ring, ring_n, low, rows=7, tailor=None, ring_w=None, sink=0.0):
    """Skin bridging the open bottom ring of a head (world coords) down over the shoulders to v=`low`.
    Returns a mesh whose first row matches the ring exactly."""
    T = tailor or Tailor(b); ring = np.asarray(ring, float); k = len(ring)
    av = np.array([T.v_of(p) for p in ring]); a, v0 = av[:, 0], av[:, 1]
    lowf = _f(low); v1 = np.minimum(lowf(a), v0 - 0.02)
    G = [ring]
    for i in range(1, rows + 1):
        t = i / rows; v = lerp(v0, v1, t ** 1.3); P = T.at(a, v, -sink * t)
        P0 = T.at(a, v0, 0)
        G.append(P + (ring - P0) * (1 - sstep(0, 0.5, t)))
    G = np.array(G)
    for _ in range(6):
        Gs = ring_fix(G, 1); Gs[1:-1] = push_out(T.clay, Gs[1:-1].reshape(-1, 3), -sink, 2).reshape(Gs[1:-1].shape); G[1:-1] = Gs[1:-1]
    # orientation
    ccw = np.sum((np.roll(a, -1) - a + np.pi) % (2 * np.pi) - np.pi) > 0
    m = grid(G, close_u=True, flip=ccw)
    n = m.n.copy(); R_ = len(G)
    for i in range(min(4, R_)):
        f = 1 - i / 4; n[i * k:(i + 1) * k] = norm(lerp(n[i * k:(i + 1) * k], ring_n, f)); n[R_ * k + i] = n[i * k]
    m.n = n
    b.bind(m, 4)
    if ring_w is not None:
        W = b.sk.fit(m.w).astype(float); RW = b.sk.fit(np.vstack([ring_w, ring_w[:1]]))
        full = np.vstack([np.tile(RW[:k], (len(G), 1)), RW[:1].repeat(len(G), 0)])
        f = np.concatenate([np.repeat(sstep(0.0, 0.6, np.linspace(0, 1, len(G))), k), sstep(0.0, 0.6, np.linspace(0, 1, len(G)))])[:, None]
        m.w = (full * (1 - f) + W * f).astype(np.float32)
    return m


def skirt_blend(b, m, y0, y1, k=0.6):
    """Short hems: hang from the hips, partly following each thigh."""
    sk = b.sk; P = m.v; f = sstep(y0, y1, P[:, 1]) * k; l = sstep(-0.12 * b.H, 0.12 * b.H, P[:, 0])
    W = np.zeros_like(sk.fit(m.w), dtype=float); top = sstep(y0 - 0.02, y0 + 0.06, P[:, 1])[:, None]
    W[:, sk.idx['hips']] = 1 - f; W[:, sk.idx['thigh_l']] = f * l; W[:, sk.idx['thigh_r']] = f * (1 - l)
    m.w = (W * (1 - top) + sk.fit(m.w) * top).astype(np.float32); return m


def neck_skin(b, fp, low, high, nw, rows=10, n=40, tailor=None, top_sink=0.012):
    """Skin covering the trapezius and neck base between v=`low` (under clothes) and v=`high` (tucked into the head).
    Follows the mannequin surface, which should include the grafted neck."""
    T = tailor or Tailor(b); a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    v0, v1 = _f(low)(a), _f(high)(a); G = []
    for t in np.linspace(0, 1, rows):
        G.append(T.at(a, lerp(v0, v1, t), -top_sink * float(sstep(0.7, 1, t)) + 0.002 * (1 - t)))
    m = grid(np.array(G), close_u=True); b.bind(m, 4)
    P = m.v; L = (P - fp.o) / fp.k; tmp = Mesh(P, np.zeros((0, 3))); b.sk.blend(tmp, nw(P, L))
    f = np.concatenate([np.repeat(sstep(0.2, 0.8, np.linspace(0, 1, rows)), n), sstep(0.2, 0.8, np.linspace(0, 1, rows))])[:, None]
    m.w = (b.sk.fit(m.w) * (1 - f) + b.sk.fit(tmp.w) * f).astype(np.float32); m.fill('p1', 0.1)
    return m
