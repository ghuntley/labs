"""A garment is a set of pieces with named material slots, plus the layers already worn beneath it."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import *
from .field import SDF, Rays, sample_surface
from .form import Tube, TAU, hull_radius
from . import block as bk


class Surf:
    """Query helper over one or more shells."""
    def __init__(self, *gs):
        gs = [g for g in gs if g is not None]
        self.g = merge([G(g.V, g.T, W=g.W) for g in gs]) if len(gs) > 1 else gs[0]
        self.V, self.T = self.g.V, self.g.T
        self.N = vnormals(self.V, self.T); self._r = self._s = None

    @property
    def rays(self):
        if self._r is None: self._r = Rays(self.V, self.T)
        return self._r

    @property
    def S(self):
        if self._s is None: self._s = Surface(self.V, self.T)
        return self._s

    def near(self, P):
        """Closest points and normals."""
        sh = np.shape(P); Q = np.reshape(P, (-1, 3)); ti, bw, d = self.S.closest(Q)
        return self.S.point(ti, bw).reshape(sh), norm(self.S.interp(self.N, ti, bw)).reshape(sh)

    def weights(self, P):
        Q = np.reshape(P, (-1, 3)); ti, bw, _ = self.S.closest(Q); return self.S.interp(self.g.W, ti, bw)

    def cast(self, O, D, far=False, reach=0.6):
        """Hit points and normals along rays; misses fall back to the nearest point."""
        O = np.asarray(O, float); sh = O.shape; O = O.reshape(-1, 3); D = np.broadcast_to(D, sh).reshape(-1, 3)
        d, t, p = self.rays.far(O, D, reach) if far else self.rays.hit(O, D)
        n = np.zeros_like(p); ok = t >= 0
        if ok.any():
            tri = self.T[t[ok]]; a, b, c = self.V[tri[:, 0]], self.V[tri[:, 1]], self.V[tri[:, 2]]
            w = 1 / (np.stack([np.linalg.norm(p[ok] - q, axis=1) for q in (a, b, c)], 1) + 1e-5); w /= w.sum(1, keepdims=True)
            n[ok] = norm((self.N[tri] * w[..., None]).sum(1))
        if (~ok).any():
            q = O[~ok] + D[~ok] * (0.0 if far else 0.5 * reach)
            p[~ok], n[~ok] = self.near(q)
        return p.reshape(sh), n.reshape(sh), ok.reshape(sh[:-1])


def surf(g):
    if isinstance(g, Surf): return g
    c = g.meta.get('_surf')
    if c is None or c.V is not g.V or len(c.T) != len(g.T): c = g.meta['_surf'] = Surf(g)
    return c


class Layers:
    """What is already on the body. Outer garments are cut around it."""
    def __init__(self, F):
        self.F = F; self.items = []; self._c = {}; self.covers = []

    def add(self, gm):
        self.items.append(gm); self._c = {}

    @property
    def shells(self): return [p for gm in self.items for p in gm.collide]

    def __bool__(self): return bool(self.shells)

    def _pts(self):
        """Samples of worn shells with the share of each belonging to an arm, from their skin weights."""
        if 'pts' not in self._c:
            P, A = [], []
            for g in self.shells:
                p, ti, bw = sample_surface(g.V, g.T, spacing=0.008)
                aw = part_weights(self.F.canon(g.W))[:, 3:7].sum(1)
                P.append(p); A.append((aw[g.T[ti]] * bw).sum(1))
            self._c['pts'] = (np.concatenate(P), np.concatenate(A)) if P else (np.zeros((0, 3)), np.zeros(0))
        return self._c['pts']

    @property
    def tube(self):
        """Torso profile including worn layers."""
        if 'tube' not in self._c:
            F = self.F; tb = F.torso.copy(); P, A = self._pts(); P = P[(A < 0.3) & (np.abs(P[:, 0]) < 0.35 * F.s)]
            if len(P):
                P = P[np.argsort(P[:, 1])]; add = np.zeros_like(tb.R)
                for i, y in enumerate(tb.t):
                    a, b = np.searchsorted(P[:, 1], [y - 0.012, y + 0.012])
                    if b - a > 20:
                        q = P[a:b]; k = np.abs(q[:, 0]) < (F.J['uaL'][0] + 0.01 if y > F.J['uaL'][1] - 0.12 * F.s else 1)
                        q = q[k]
                        if len(q) > 20: add[i] = np.maximum(hull_radius(np.stack([q[:, 0], q[:, 2] - F.zc], 1), tb.ang) - tb.R[i], 0)
                add = ndimage.gaussian_filter(ndimage.maximum_filter(add, (3, 3), mode=('nearest', 'wrap')), (1.2, 1.2), mode=('nearest', 'wrap'))
                tb.R = tb.R + add
            self._c['tube'] = tb
        return self._c['tube']

    def limb_r(self, name, outer=False):
        """Outer radius of worn layers around a limb, as f(t)."""
        F = self.F; P, A = self._pts(); g = 1 if name[-1] == 'L' else -1
        arm = name.startswith('arm')
        P = P[(P[:, 0] * g > 0) & ((A > 0.6) if arm else (A < 0.3))]
        base = bk.limb_outer(F, name) if outer else bk.limb_radius(F, name)
        if not arm: P = P[P[:, 1] > F.J['ftL'][1] + 0.035 * F.s]
        if len(P) < 50: return base
        off = bk.limb_offset(F, name)
        t, _ = F.limb_t(name, P); r = np.linalg.norm(P - F.limb(name).centre(t) - off(t), axis=1)
        ts = np.linspace(0, 2.2, 45); R = np.zeros(len(ts))
        for i, u in enumerate(ts):
            if u < (0.2 if arm else 0.3) or u > (2.05 if arm else 1.92): continue
            k = (np.abs(t - u) < 0.04) & (r < base(u) + 0.07 * F.s)
            if k.sum() > 10: R[i] = np.percentile(r[k], 85 if outer else 60)
        R = ndimage.maximum_filter1d(R, 3)
        return lambda u: np.maximum(np.interp(u, ts, R), base(u))

    def sdf(self, arms=True):
        """Collision field of body plus worn layers."""
        k = 'sdf%d' % arms
        if k not in self._c:
            F = self.F; base = bk.soft_dummy(F, True) if arms else bk.leg_dummy(F)
            G_ = base.G.copy()
            for gm in self.items:
                for b in gm.volumes: G_ = np.minimum(G_, b)
            if not arms and self.items:
                # drop sleeves of worn layers
                X, Y, Z = base.grid(); sh = F.J['uaL']
                c, n = bk.armhole_plane(F)
                side = (np.abs(X) - c[0]) * n[0] + (Y - c[1]) * n[1]
                G_ = np.where((side > 0.0) & (Y > sh[1] - 0.6) & (np.abs(X) > 0.2 * F.s), np.maximum(G_, base.G), G_)
            self._c[k] = base.like(G_)
        return self._c[k]


def volume_of(F, g, depth=0.03):
    """Approximate solid under an open shell, for collision."""
    ref = F.sdf; lo, hi = ref.o, ref.o + (np.array(ref.G.shape) - 1.5) * ref.h
    P, ti, bw = sample_surface(g.V, g.T, spacing=ref.h * 0.5)
    N = vnormals(g.V, g.T); PN = norm((N[g.T[ti]] * bw[..., None]).sum(1))
    n = np.array(ref.G.shape); occ = np.zeros(n, bool); live = np.ones(len(P), bool)
    for d in np.arange(0, depth, ref.h * 0.7):
        Q = P - PN * (d + ref.h * 0.5)
        if d > 0.015: live &= ref.d(Q) > -0.01   # stop inside the body
        ijk = np.round((Q[live] - lo) / ref.h).astype(int); ok = ((ijk >= 0) & (ijk < n)).all(1); ijk = ijk[ok]
        occ[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
    idx = np.argwhere(occ)
    out = np.full(n, 1.0, np.float32)
    if not len(idx): return out
    a = np.maximum(idx.min(0) - 12, 0); b = np.minimum(idx.max(0) + 13, n); sl = tuple(slice(i, j) for i, j in zip(a, b))
    o = occ[sl]; d = (ndimage.distance_transform_edt(~o) - ndimage.distance_transform_edt(o)) * ref.h
    out[sl] = ndimage.gaussian_filter(d.astype(np.float32), 0.8)
    return out


class Garment:
    def __init__(self, F, id, under=None, **slots):
        self.F, self.id = F, id; self.under = under if under is not None else Layers(F)
        self.slots = []; self.slot_ix = {}
        self.pieces = []; self.collide = []; self.volumes = []; self.sims = []
        self.hide = []; self.meta = {}; self.paints = []
        for k, v in slots.items(): self.slot(k, *v) if isinstance(v, (tuple, list)) else self.slot(k, **v) if isinstance(v, dict) else self.slot(k, v)

    def slot(self, name, fabric='cotton', color=None, color2=None, **kw):
        """Declare a material slot. color2 is what the baked secondary mask blends toward (thread, trim)."""
        if name in self.slot_ix: return self.slot_ix[name]
        self.slot_ix[name] = len(self.slots); self.slots.append(dict(name=name, fabric=fabric, color=color, color2=color2, **kw))
        return self.slot_ix[name]

    def add(self, g, slot='main', thick=0.0, lip=0.015, solid=False, lining=None, collide=False, tris=None, paint=None, kind=None, density=1.0,
            bone=None, follow=None, rigid=False, stitch=None, hem_w=None, bevel=0.0, walls=0.0, name='', hard=False, wear=1.0, lod=True, ao=True, **kw):
        """Add a piece. thick: turned hem (or full slab with solid=True). walls: drop walls to the surface below.
        bone: rigid to one bone. follow: take weights from another piece. rigid: one weight set for the whole piece."""
        if g is None: return None
        si = self.slot_ix[slot] if isinstance(slot, str) else slot
        if not g.meta.get('keep_slots'): g.slot[:] = si
        if bone is not None: g.W = onehot(bone, len(g.V), self.F.nb)
        elif follow is not None:
            S = surf(follow)
            g.W = S.weights(g.V)
        elif g.W is None: g.W = self.F.weights(g.V)
        if rigid: g.W = np.tile(g.W.mean(0), (len(g.V), 1))
        if np.ptp(g.UV) == 0: auto_uv(g); g.UV = g.UV * np.sqrt(max(area(g), 1e-6) / 0.6)
        if lip == 0.015 and (kind or g.meta.get('kind', 'trim')) not in ('top', 'legs', 'skirt', 'cape', 'cloth'): lip = 0.0
        g.meta.update(thick=thick, lip=lip, solid=solid, lining=self.slot_ix[lining] if isinstance(lining, str) else lining, tris=tris, paint=paint,
                      pkind=kind or g.meta.get('kind', 'trim'), density=density, stitch=stitch, hem_w=hem_w, bevel=bevel, walls=walls, name=name, hard=hard, wear=wear, lod=lod, **kw)
        self.pieces.append(g)
        if collide:
            self.collide.append(g)
            vol = volume_of(self.F, g, 0.05)
            if g.meta['pkind'] == 'shoe':   # only the shaft matters to what is worn over it
                vol = np.maximum(vol, (self.F.J['ftL'][1] + 0.02 * self.F.s - self.F.sdf.grid()[1]).astype(np.float32))
            self.volumes.append(vol)
        return g

    def sim(self, g, **kw):
        """Mark a grid piece for secondary motion."""
        from .motion import make_sim
        s = make_sim(self, g, **kw); self.sims.append(s); return s
