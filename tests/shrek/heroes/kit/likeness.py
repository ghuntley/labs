"""Clay taken from a shaped MakeHuman head, so sculpted human faces start from real anatomy.

The lids and lips of the source are replaced by a smooth membrane; mask.Mask builds its own in their place.
Head space here has its origin `back` behind the midpoint of the eyes."""
import math, os, hashlib, numpy as np
from scipy import sparse
from scipy.sparse.linalg import splu
from mask import *
import mh
from mh import NB, LM


def fair(V, M, free, w=1.0):
    """Fill the free vertices with a thin plate that continues the curvature around them."""
    L = (sparse.diags(np.asarray(M.sum(1)).ravel()) - M).tocsr(); B = (L @ L + L * 0.02).tocsr()
    f = np.asarray(free, bool); out = V.copy()
    if f.any():
        lu = splu((B[f][:, f] + sparse.eye(int(f.sum())) * 1e-8).tocsc()); out[f] = lu.solve(np.asarray(-B[f][:, ~f] @ V[~f]))
    return mix(V, out, np.broadcast_to(np.asarray(w, float), len(V))[:, None])


def patch_over(m, cut, rings=8, lift=0.0, band=0.012, keep=None):
    """Cut away the faces `cut` selects and close each hole with a smooth membrane continuing the skin round it."""
    from scipy.interpolate import RBFInterpolator
    m = m.sub(~cut); V, F = m.v, m.f
    for l in loops(F):
        R0 = V[l]
        if len(l) < 6 or (keep is not None and not keep(R0.mean(0))): continue
        c = R0.mean(0); d, _ = cKDTree(R0).query(V); near = V[d < band]
        if len(near) > 500: near = near[np.random.default_rng(0).choice(len(near), 500, replace=False)]
        near = np.vstack([R0, near])
        f = RBFInterpolator(near[:, :2], near[:, 2], kernel='thin_plate_spline', smoothing=2e-6)
        S = R0[:, :2].copy()
        for _ in range(6): S = 0.5 * S + 0.25 * (np.roll(S, 1, 0) + np.roll(S, -1, 0))
        err = R0[:, 2] - f(R0[:, :2])
        newV, newF, prev, n0 = [], [], l, len(V)
        for i in range(1, rings):
            t = i / rings; q = mix(mix(R0[:, :2], S, min(1, t * 3)), c[:2], t)
            z = f(q) + err * (1 - t) ** 2 + lift * math.sin(t * math.pi / 2) ** 1.5
            ids = n0 + np.arange(len(l)); n0 += len(l); newV.append(np.column_stack([q, z]))
            newF.append(strip_f(prev, ids)[:, ::-1]); prev = ids
        newV.append(np.array([[c[0], c[1], f(c[None, :2])[0] + lift]])); newF.append(fan_f(prev, n0)[:, ::-1])
        V = np.vstack([V, *newV]); F = np.vstack([F, *newF])
    return Mesh(V, F)


class Likeness:
    def __init__(self, P, s=1.0, back=0.07, below=0.30, reach=0.16):
        """P: a Person. s: world metres per head unit."""
        self.P, self.s = P, s; self.at = P.o - A([0, 0, back]) * s
        self.V = (P.v[:NB] - self.at) / s
        c, r = P.eye(); self.eye, self.er = (c - self.at) / s, r / s
        self.lm = {n: (P.lm(n) - self.at) / s for n in LM}
        self.below, self.reach = below, reach

    def L(self, p): return (np.asarray(p, float) - self.at) / self.s

    def clay(self, eye=(1.7, 1.25), lips=(1.35, 0.016), lipfill=1.0, cell=0.0016, k=0.012, soft=0, keep_nose=True, edit=None, blur=0.0, muzzle=None):
        P, B = self.P, self.P.B; V = self.V.copy(); Q = V.copy(); Q[:, 0] = np.abs(Q[:, 0])
        inner = ~P.outer()
        de = np.linalg.norm((Q - self.eye) / (A([eye[0], eye[1], 3.0]) * self.er), axis=1)
        fe = (de < 1) & (Q[:, 2] > self.eye[2] - self.er)
        mc, mw = self.lm['seam'], self.lm['corner'][0]
        dm = np.hypot(Q[:, 0] / (mw * lips[0]), (Q[:, 1] - mc[1]) / lips[1])
        fm = (dm < 1) & (Q[:, 2] > self.lm['corner'][2] - 0.015)
        if keep_nose: fm &= Q[:, 1] < self.lm['subnasal'][1] - 0.002
        # only the outer skin takes part; the openings are closed with fans
        T = B.T[~(P.region('mouth') | P.region('socket'))]
        used = np.unique(T); rm = -np.ones(NB, int); rm[used] = np.arange(len(used))
        m = Mesh(V[used], rm[T]); adj = m.adj()
        # tie opposite sides of each opening together so the fill spans it
        extra_v, extra_f, nv = [], [], len(m)
        for l in loops(m.f):
            if len(l) < 3: continue
            extra_f.append(np.stack([np.roll(l, -1), l, np.full(len(l), nv)], 1)); extra_v.append(m.v[l].mean(0)); nv += 1
        X = np.vstack([m.v, extra_v]); F = np.vstack([m.f, *extra_f]); A2 = adjacency(len(X), F)
        pad = np.ones(len(extra_v), bool)
        X = fair(X, A2, np.concatenate([fe[used], pad]))
        X = fair(X, A2, np.concatenate([fm[used], pad]), np.concatenate([np.full(len(used), lipfill), np.ones(len(extra_v))]))
        V2 = V.copy(); V2[used] = X[:len(used)]
        if soft:
            w = np.clip(P.w('head')[:NB] * 1.5, 0, 1) * (1 - 0.7 * sstep(0.03, 0.012, np.linalg.norm(Q - self.lm['nose'] + [0, 0.005, 0.01], axis=1)))
            for _ in range(soft): V2 = smooth(smooth(V2, B.adj, 1, 0.5, 1 - w), B.adj, 1, -0.52, 1 - w)
        if edit: V2 = edit(V2)
        keep = (V2[:, 1] > -self.below) & (np.abs(V2[:, 0]) < self.reach)
        nq = len(B.quads); ok = ~(P.region('mouth') | P.region('socket'))[:nq] & keep[B.quads].all(1)
        u, S, Q2 = mh.subdivide(B.quads[ok]); Vs = S @ V2[u]
        self.mesh = Mesh(Vs, mh.qtri(Q2)); self.V2 = V2
        if muzzle:
            # (half width, up, down, lift): replace the mouth with one smooth barrel
            hw, up, dn, lift = muzzle; C = self.mesh.centers(); dy = C[:, 1] - mc[1]
            cut = (np.hypot(C[:, 0] / hw, dy / np.where(dy > 0, up, dn)) < 1) & (C[:, 2] > self.lm['corner'][2] - 0.05)
            self.mesh = patch_over(self.mesh, cut, lift=lift, keep=lambda p: abs(p[1] - mc[1]) < 0.02 and abs(p[0]) < 0.01)
        key = hashlib.md5(np.round(self.mesh.v, 5).tobytes() + repr((cell, blur)).encode()).hexdigest()[:16]; path = f'{WORK}/clay-{key}.npz'
        if os.path.exists(path): z = np.load(path); lo, G = z['lo'], z['G']
        else:
            lo, G = mesh_grid(self.mesh, cell, 0.04)
            if blur:
                from scipy import ndimage
                G = ndimage.gaussian_filter(G, blur / cell)
            np.savez(path, lo=lo, G=G)
        self.field = (lo, cell, G, k)
        c = Clay(k); c.grid(lo, cell, G)
        # the true tip of the nose and the base of the nostrils
        ys = np.linspace(self.lm['seam'][1] + 0.012, -0.01, 60); pr = c.front(np.zeros(60), ys)
        tip = self.lm['tip'] = pr[pr[:, 2].argmax()]
        low = pr[(pr[:, 1] < tip[1])]; self.lm['base'] = low[low[:, 2].argmin()] if len(low) else self.lm['subnasal']
        # nostrils: the deepest recess beside the midline under the tip
        ax = max(self.lm['ala'][0], 0.012)
        gx, gy = np.meshgrid(np.linspace(0.3, 0.6, 8) * ax, np.linspace(tip[1] - 0.004, self.lm['base'][1] + 0.002, 12))
        hit = c.front(gx.ravel(), gy.ravel()); mid = c.front(0 * gx.ravel(), gy.ravel())
        rec = (mid[:, 2] - hit[:, 2]) - 0.6 * gx.ravel()
        self.lm['nos'] = hit[rec.argmax()]
        return c

    def warp(self, W, keep=None):
        """Reshape the body and this likeness with a Warp in head space. keep(V) may limit it."""
        P = self.P; V = self.L(P.v); D = W(V) - V
        if keep is not None: D = D * keep(V)[:, None]
        from hero import body_push
        body_push(P, D[:NB] * self.s)
        self.V = self.L(P.v[:NB]); self.eye = self.L(P.eye()[0])
        self.lm = {n: self.L(P.lm(n)) for n in LM}
        return self


def seat_on(P, clay, at, s, fade=(-0.16, -0.12), k=0.02, cell=0.004, box=0.22, low=-0.4, blur=0.0, torso=None, cut=True):
    """A Seat joining clay to the neck and shoulders of Person P."""
    from portrait import Seat
    from hero import hands_w
    S = Seat(clay, at, s)
    if torso is None:
        L = S.L(P.v[:NB]); keep = (L[:, 1] > low - 0.1) & (np.abs(L[:, 0]) < box + 0.08) & (hands_w(P)[:NB] < 0.3)
        torso = P.field(keep, h=cell * s, pad=0.06 * s)
    return S.join(torso, k=k, fade=fade, lo=(-box, low, -box), hi=(box, 0.2, box), cell=cell, blur=blur, cut=cut)


_grafts = {}
def graft(name, P, S, make, yoke, faceR=None, reach=0.3, module='heroes', **kw):
    """Build and store the head shared by a character's costumes, once per run. make(prep) -> Portrait."""
    if name in _grafts: return dict(_grafts[name])
    from hero import out_path
    F = make(yoke); path = out_path(module, name)
    F.bake(path, int(os.environ.get('FACE_TEX', 2048)))
    if faceR: F.meta['faceR'] = faceR
    F.save(path, P.J, S.at, S.s, S.weights, **kw)
    occ = [Mesh(S.W(F.H.m.v), F.H.m.f)] + [Mesh(S.W(o.v), o.f) for o in F.occluders]
    _grafts[name] = dict(path=path, seat=S, mouth=S.W(F.H.mc), proxy=join(occ), F=F, reach=reach, even=1.0)
    return dict(_grafts[name])


def even_edge(S, col, r=0.08, extra=None):
    """Skin painter that brings the body's colour to the head's at the junction."""
    tree = cKDTree(resample(S.edge, 300, True))
    def paint(T, q, g, L):
        if extra: extra(T, q, g, L)
        T.tint(col, sstep(r * S.s, 0.01 * S.s, tree.query(T.P)[0]))
    return paint
