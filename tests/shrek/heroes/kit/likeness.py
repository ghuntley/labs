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


class Likeness:
    def __init__(self, P, s=1.0, back=0.07, below=0.30, reach=0.16):
        """P: a Person. s: world metres per head unit."""
        self.P, self.s = P, s; self.at = P.o - A([0, 0, back]) * s
        self.V = (P.v[:NB] - self.at) / s
        c, r = P.eye(); self.eye, self.er = (c - self.at) / s, r / s
        self.lm = {n: (P.lm(n) - self.at) / s for n in LM}
        self.below, self.reach = below, reach

    def L(self, p): return (np.asarray(p, float) - self.at) / self.s

    def clay(self, eye=(1.7, 1.25), lips=(1.35, 0.016), lipfill=1.0, cell=0.0016, k=0.012, soft=0, keep_nose=True, edit=None, blur=0.0):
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
        key = hashlib.md5(np.round(Vs, 5).tobytes() + repr((cell, blur)).encode()).hexdigest()[:16]; path = f'{WORK}/clay-{key}.npz'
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

    def relief(self, edits, box=((-0.09, -0.14), (0.09, 0.06)), step=0.001, depth=0.05):
        """Rework the front of the face as a height field. edits: functions (X, Y, Z) -> new Z. Returns fresh clay."""
        from scipy import ndimage
        lo, cell, G, k = self.field
        c = Clay(k); c.grid(lo, cell, G)
        (x0, y0), (x1, y1) = box
        xs, ys = np.arange(x0, x1 + step / 2, step), np.arange(y0, y1 + step / 2, step)
        X, Y = np.meshgrid(xs, ys, indexing='ij'); Z0 = c.front(X.ravel(), Y.ravel())[:, 2].reshape(X.shape)
        Z = Z0.copy()
        for f in edits: Z = f(X, Y, Z)
        # where the surface moved, the field follows the new height field itself
        on = ndimage.gaussian_filter(ndimage.maximum_filter((np.abs(Z - Z0) > 2e-5).astype(float), 5), 2.0)
        Z = mix(Z0, ndimage.gaussian_filter(Z, 1.0), on)
        sx, sy = np.gradient(Z, step); nrm = 1 / np.sqrt(1 + sx ** 2 + sy ** 2)
        gx, gy, gz = [lo[i] + cell * np.arange(G.shape[i]) for i in range(3)]
        q = np.stack(np.meshgrid((gx - x0) / step, (gy - y0) / step, indexing='ij'), 0)
        at = lambda F, mode='nearest': ndimage.map_coordinates(F, q, order=1, mode=mode)[..., None]
        z, w, k_ = at(Z), at(on, 'constant'), at(nrm)
        dz = gz[None, None, :] - z
        w = w * sstep(-depth, -depth * 0.5, dz)
        G2 = mix(G, np.clip(dz * k_, -0.04, 0.04), w).astype(np.float32)
        self.field = (lo, cell, G2, k)
        c = Clay(k); c.grid(lo, cell, G2); return c

    def warp(self, W, keep=None):
        """Reshape the body and this likeness with a Warp in head space. keep(V) may limit it."""
        P = self.P; V = self.L(P.v); D = W(V) - V
        if keep is not None: D = D * keep(V)[:, None]
        from hero import body_push
        body_push(P, D[:NB] * self.s)
        self.V = self.L(P.v[:NB]); self.eye = self.L(P.eye()[0])
        self.lm = {n: self.L(P.lm(n)) for n in LM}
        return self


def barrel(y, w, up=0.012, down=0.018, bulge=0.002, wide=1.4):
    """Edit for relief(): a smooth muzzle under the lips, spanning the skin above and below the mouth."""
    from scipy import ndimage
    def f(X, Y, Z):
        xs, ys = X[:, 0], Y[0]; st = xs[1] - xs[0]
        row = lambda yy: ndimage.gaussian_filter1d(Z[:, np.abs(ys - yy).argmin()], 0.004 / st, mode='nearest')
        a, b = row(y + up), row(y - down)
        t = np.clip((Y - (y - down)) / (up + down), 0, 1)
        u = np.abs(X) / (w * wide)
        span = mix(b[:, None], a[:, None], t) + bulge * np.sin(np.pi * t) ** 1.2 * np.clip(1 - u ** 2, 0, 1)
        return mix(Z, span, sstep(1.3, 0.9, u) * sstep(0, 0.15, t) * sstep(1, 0.85, t))
    return f


def orbit(c, r, out=0.75, spread=(1.7, 1.35), tilt=0.25, amt=1.0):
    """Edit for relief(): bring the flesh round each eye forward to meet a larger eyeball."""
    c = A(c)
    def f(X, Y, Z):
        dx, dy = (np.abs(X) - c[0]) / r, (Y - c[1]) / r
        d = np.hypot(dx / spread[0], dy / spread[1])
        want = c[2] + r * (out - 0.35 * d ** 2) - tilt * np.maximum(dx, 0) * r
        return Z + np.maximum(want - Z, 0) * sstep(1.5, 0.7, d) * amt
    return f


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
