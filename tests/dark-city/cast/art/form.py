"""Measurements of a body frame that garments are cut against."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from body import body, NB
from rig import *
from raster import dense, raster
from frames import frame

NA = 96   # samples around the torso


def hull_radius(pts, c, ang):
    """Radius of the convex hull of 2D points about c, along each angle (0 = +y axis of the 2D frame, toward +x)."""
    from scipy.spatial import ConvexHull
    q = pts - c
    try: h = q[ConvexHull(q).vertices]
    except Exception: return np.full(len(ang), np.linalg.norm(q, axis=1).max() if len(q) else .05)
    a, b = h, np.roll(h, -1, 0); e = b - a
    d = np.stack([np.sin(ang), np.cos(ang)], 1)
    den = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]
    den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / den
    u = (a[None, :, 0] * d[:, None, 1] - a[None, :, 1] * d[:, None, 0]) / den
    ok = (u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0)
    return np.where(ok, t, 0).max(1)


class Limb:
    """A straight limb in the bound pose: u runs 0 at the root, 1 at the middle joint, 2 at the end."""
    def __init__(self, a, b, c, pts, out, valid=(.15, 1.95)):
        """Angle 0 faces forward, a quarter turn faces `out`."""
        self.a, self.b, self.c = a, b, c
        self.l1, self.l2 = np.linalg.norm(b - a), np.linalg.norm(c - b); self.L = self.l1 + self.l2
        self.d = norm(c - a); ref = np.array([0, 0, 1.]); self.e1 = norm(ref - self.d * (ref @ self.d)); self.e2 = norm(out - self.d * (out @ self.d))
        self.us = np.linspace(-.3, 2.2, 101); self.ang = np.linspace(0, 2 * np.pi, 32, endpoint=False)
        q = pts - a; s = q @ self.d; x = q @ self.e1; y = q @ self.e2
        self.cen = np.zeros((len(self.us), 2)); self.R = np.zeros((len(self.us), 32))
        last = None
        for i, u in enumerate(self.us):
            m = np.abs(s - self.s(u)) < self.L * .02
            if m.sum() < 8:
                if last is not None: self.cen[i], self.R[i] = last
                continue
            P = np.stack([x[m], y[m]], 1); cen = (P.min(0) + P.max(0)) / 2
            self.cen[i] = cen; self.R[i] = hull_radius(P, cen, self.ang); last = (self.cen[i], self.R[i])
        lo, hi = np.searchsorted(self.us, valid[0]), np.searchsorted(self.us, valid[1])
        for A in (self.cen, self.R): A[:lo] = A[lo]; A[hi:] = A[hi]
        self.cen = ndimage.gaussian_filter1d(self.cen, 4, axis=0, mode='nearest'); self.R = ndimage.gaussian_filter1d(self.R, 1.5, axis=0, mode='nearest')

    def s(self, u):
        u = np.asarray(u, float); return np.where(u < 1, u * self.l1, self.l1 + (u - 1) * self.l2)
    def u(self, s):
        s = np.asarray(s, float); return np.where(s < self.l1, s / self.l1, 1 + (s - self.l1) / self.l2)
    def axis(self, u, follow=1.0):
        u = np.asarray(u, float); c = np.stack([np.interp(u, self.us, self.cen[:, k]) for k in range(2)], -1) * follow
        return self.a + self.s(u)[..., None] * self.d + c[..., :1] * self.e1 + c[..., 1:] * self.e2
    def rad(self, u, ang):
        u, ang = np.broadcast_arrays(u, ang)
        i = (np.asarray(u) - self.us[0]) / (self.us[1] - self.us[0]); j = (np.asarray(ang) % (2 * np.pi)) / (2 * np.pi) * 32
        R = np.concatenate([self.R, self.R[:, :1]], 1)
        return ndimage.map_coordinates(R, [np.clip(np.ravel(i), 0, len(self.us) - 1), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))
    def dirn(self, ang):
        ang = np.asarray(ang)[..., None]; return np.cos(ang) * self.e1 + np.sin(ang) * self.e2
    def at(self, u, ang, r, follow=1.0): return self.axis(u, follow) + self.dirn(ang) * np.asarray(r)[..., None]
    def coords(self, p):
        q = p - self.a; s = q @ self.d; c = self.axis(self.u(s)); q = p - c
        x, y = q @ self.e1, q @ self.e2
        return self.u(s), np.arctan2(y, x), np.hypot(x, y)


class Form:
    def __init__(self, name):
        F = self.F = frame(name); B = self.B = F.B; self.name = name; self.u = u = F.u; J = self.J = F.JB
        idx = B.b.groups['helper-tights']
        q = np.array([[c[0] for c in f] for f in B.b.faces_of('helper-tights')])
        self.tv, self.tq = F.v[idx], q - idx[0]; self.tt = tris(self.tq); self.tW = B.W[idx].astype(float)
        self.tn = normals(self.tv, self.tt)
        arm = wsum(self.tW, ARMS + HANDS); leg = wsum(self.tW, LEGS + FEET)
        self.arm, self.leg = arm, leg
        P, A = dense(self.tv, self.tt, 5, [np.stack([arm, leg], 1)])
        self.P, self.Parm, self.Pleg = P, A[:, 0], A[:, 1]
        self.hip, self.waist, self.chest, self.neck = J['hips'][1], J['spine'][1] + .03 * u, J['upperChest'][1], J['neck'][1]
        self.sh = J['upperArmL']; self.knee = J['shinL'][1]; self.ankle = J['footL'][1]
        self.pit = self.sh[1] - .1 * u      # armpit
        # torso sections
        T = P[A[:, 0] < .35]
        self.cz = float(np.mean([T[(np.abs(T[:, 1] - y) < .02)][:, 2].mean() for y in (self.hip, self.chest)]))
        self.ys = np.linspace(.05 * u, self.neck + .06 * u, 150); self.ang = np.linspace(0, 2 * np.pi, NA, endpoint=False)
        R = np.zeros((len(self.ys), NA)); c = np.array([0, self.cz])
        order = np.argsort(T[:, 1]); T = T[order]
        for i, y in enumerate(self.ys):
            a, b = np.searchsorted(T[:, 1], [y - .012 * u, y + .012 * u]); s = T[a:b][:, [0, 2]]
            if y > self.pit - .08 * u: s = s[np.abs(s[:, 0]) < self.sh[0] * (.80 + .17 * sstep(self.pit, self.sh[1], y))]
            R[i] = hull_radius(s, c, self.ang) if len(s) > 10 else (R[i - 1] if i else .1)
        self.R = ndimage.gaussian_filter(R, (1.0, 1.0), mode=('nearest', 'wrap'))
        # the natural waist: narrowest between hip and ribs
        band = (self.ys > self.hip + .08 * u) & (self.ys < self.pit - .08 * u)
        nat = self.ys[band][np.argmin(self.R[band, NA // 4])]
        self.waist = float(nat if name == 'f' else mix(self.waist, nat, .5))
        # top of the shoulders: height of the surface seen from above
        self.gx = np.linspace(-.3 * u, .3 * u, 121); self.gz = np.linspace(self.cz - .2 * u, self.cz + .2 * u, 81)
        top = (self.tv[self.tt][..., 1].min(1) > self.pit - .1 * u)
        S = np.stack([(self.tv[:, 0] - self.gx[0]) / (self.gx[1] - self.gx[0]) + .5, (self.tv[:, 2] - self.gz[0]) / (self.gz[1] - self.gz[0]) + .5, self.tv[:, 1]], 1)
        o, m = raster(S, self.tt[top], self.tv[:, 1], 121, 81)
        H = np.where(m, o[..., 0], self.pit - .15 * u); self.top = H
        # limbs
        for s, sg in (('L', 1), ('R', -1)):
            side_ = P[:, 0] * sg > 0
            ap = P[side_ & (A[:, 0] > .5)]
            setattr(self, 'arm' + s, Limb(J['upperArm' + s], J['foreArm' + s], J['hand' + s], ap, np.array([sg * .77, .64, 0])))
            lp = P[side_ & (A[:, 1] > .5) & (P[:, 1] > self.ankle)]
            setattr(self, 'leg' + s, Limb(J['thigh' + s], J['shin' + s], J['foot' + s], lp, np.array([sg * 1., 0, 0]), (.3, 1.95)))
        # neck
        # the neck, sliced square to its own lean
        hv, = dense(F.v[:NB], B.T[(F.v[B.T][..., 1].min(1) > self.neck - .12 * u) & (np.abs(F.v[B.T][..., 0]).max(1) < .14 * u)], 3)
        self.hv = hv
        ax = norm([0, 1, .4]); nf = norm(np.cross([1., 0, 0], ax)); c0 = np.array([0, self.neck + .02 * u, J['neck'][2] + .02 * u])
        for _ in range(3):
            q = hv - c0; ring = hv[(np.abs(q @ ax) < .006 * u) & (np.linalg.norm(q, axis=1) < .1 * u)]
            c0 = np.array([0, (ring[:, 1].min() + ring[:, 1].max()) / 2, (ring[:, 2].min() + ring[:, 2].max()) / 2])
        rx = np.abs(ring[:, 0]).max(); rz = np.ptp((ring - c0) @ nf) / 2
        # a collar sits at the root of the neck, well below the jaw
        c0 = c0 - ax * .03 * u
        q = hv - c0; ring = q[(np.abs(q @ ax) < .006 * u) & (np.abs(q[:, 0]) < .012 * u)]
        z = ring @ nf; z = z[np.abs(z) < .12 * u]
        c0 = c0 + nf * (z.min() + z.max()) / 2
        self.nc = c0; self.nax = ax; self.nf = nf
        self.nrx = rx * 1.08; self.nrz = max(rz, np.ptp(z) / 2)
        self._trees = {}
        X = extra_joints(F.J, F.eyeL, F.eyeR, u); F.J.update(X); F.JB.update(X)

    # ---- torso queries
    def rad(self, y, ang, R=None):
        R = self.R if R is None else R
        y, ang = np.broadcast_arrays(y, ang)
        i = np.clip((y - self.ys[0]) / (self.ys[1] - self.ys[0]), 0, len(self.ys) - 1); j = (ang % (2 * np.pi)) / (2 * np.pi) * NA
        return ndimage.map_coordinates(np.concatenate([R, R[:, :1]], 1), [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))

    def at(self, y, ang, r):
        y, ang, r = np.broadcast_arrays(y, ang, r)
        return np.stack([np.sin(ang) * r, y, self.cz + np.cos(ang) * r], -1)

    def coords(self, p):
        x, z = p[..., 0], p[..., 2] - self.cz; return p[..., 1], np.arctan2(x, z), np.hypot(x, z)

    def height(self, x, z):
        x, z = np.broadcast_arrays(x, z)
        return ndimage.map_coordinates(self.top, [(np.ravel(z) - self.gz[0]) / (self.gz[1] - self.gz[0]), (np.ravel(x) - self.gx[0]) / (self.gx[1] - self.gx[0])], order=1, mode='nearest').reshape(x.shape)

    def collar(self, ang, lift=0., out=0.):
        """Points on a ring about the base of the neck."""
        ang, lift, out = np.broadcast_arrays(ang, lift, out)
        return self.nc + np.sin(ang)[..., None] * (self.nrx + out)[..., None] * [1, 0, 0] + np.cos(ang)[..., None] * (self.nrz + out)[..., None] * self.nf + lift[..., None] * self.nax

    def Y(self, y):
        """A height given for a 1.8 m man, carried to the same landmark on this frame."""
        ref = [0, .074, .531, .979, 1.097, 1.356, 1.441, 1.549, 1.8]
        own = [0, self.ankle, self.knee, self.hip, self.waist, self.chest, self.sh[1], self.neck, self.F.h]
        return np.interp(y, ref, own) if np.ndim(y) else float(np.interp(y, ref, own))

    # ---- skinning
    def weights(self, p, allow=None, k=8, src=None):
        key = tuple(allow) if allow else None
        if key not in self._trees:
            m = np.ones(len(self.tv), bool) if not allow else wsum(self.tW, allow) > .5
            W = self.tW[m].copy()
            if allow:
                keep = np.zeros(NB_); keep[[BI[b] for b in allow]] = 1; W *= keep; W /= W.sum(1, keepdims=True)
            self._trees[key] = (cKDTree(self.tv[m]), W)
        tree, W = self._trees[key]; sh = p.shape[:-1]
        d, i = tree.query(p.reshape(-1, 3), k=k); w = 1 / (d + .01) ** 2; w /= w.sum(1, keepdims=True)
        return (W[i] * w[..., None]).sum(1).reshape(sh + (NB_,))


_forms = {}
def form(name):
    if name not in _forms: _forms[name] = Form(name)
    return _forms[name]


def _hull(self):
    """Outer surface of the trunk as meridians: for each angle, a path from the neck over the shoulder and down to the floor.
    Above the chest the path is found by rays fanning up from inside the ribcage."""
    u = self.u; y0 = self.pit - .02 * u; self.y0 = y0
    P = self.P[(self.P[:, 1] > y0 - .05 * u)]
    # keep the cap of the shoulder but not the arm: the armhole slants in toward the armpit
    lim = self.sh[0] * (.80 + .30 * sstep(y0 + .02 * u, self.sh[1] + .02 * u, P[:, 1]))
    P = P[(np.abs(P[:, 0]) < lim)]
    q = P - [0, y0, self.cz]
    ang = np.arctan2(q[:, 0], q[:, 2]) % (2 * np.pi); hr = np.hypot(q[:, 0], q[:, 2]); el = np.arctan2(q[:, 1], hr); rr = np.hypot(hr, q[:, 1])
    els = np.radians(np.linspace(0, 80, 41)); E = np.zeros((len(els), NA))
    ia = np.round(ang / (2 * np.pi) * NA).astype(int) % NA; ie = np.round(el / els[-1] * 40).astype(int)
    ok = (ie >= 0) & (ie <= 40); np.maximum.at(E, (ie[ok], ia[ok]), rr[ok])
    for i in range(len(els)):
        row = E[i]; k = row > 0
        if k.sum() > 3: E[i] = np.interp(np.arange(NA), np.where(k)[0], row[k], period=NA)
        elif i: E[i] = E[i - 1]
    E = ndimage.maximum_filter(E, (3, 5), mode=('nearest', 'wrap')); E = ndimage.gaussian_filter(E, (1.5, 2), mode=('nearest', 'wrap'))
    self.els, self.E = els, E
    return E


def yoke(self, el, ang):
    if not hasattr(self, 'E'): _hull(self)
    el, ang = np.broadcast_arrays(el, ang)
    i = np.clip(el / self.els[-1] * 40, 0, 40); j = (ang % (2 * np.pi)) / (2 * np.pi) * NA
    return ndimage.map_coordinates(np.concatenate([self.E, self.E[:, :1]], 1), [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(i))


Form.yoke = yoke
