"""Cloth folds: art-directed fold strokes laid out in anatomical coordinates, then relaxed by the solver
so that they settle like fabric. The same stroke lists feed fine wrinkles in the baked normals."""
import numpy as np
from numba import njit, prange
from .geo import *
from .block import coords, dummy, leg_dummy, torso_dummy, soft_dummy
from .sim import drape
from .mesh import G


@njit(cache=True, parallel=True, fastmath=True)
def _strokes(U, V, circ, S, out):
    # S rows: u, v, angle, half length, half width, amplitude, bend, asym
    for i in prange(len(U)):
        acc = 0.0
        for k in range(S.shape[0]):
            hl = S[k, 3]; hw = S[k, 4]
            dv = V[i] - S[k, 1]
            if abs(dv) > hl + hw * 4: continue
            du = U[i] - S[k, 0]
            if circ > 0: du = (du + circ * 0.5) % circ - circ * 0.5
            if abs(du) > hl + hw * 4: continue
            c = np.cos(S[k, 2]); s = np.sin(S[k, 2])
            t = (du * c + dv * s) / hl
            if abs(t) >= 1: continue
            q = (-du * s + dv * c - S[k, 6] * (t * t - 0.3) * hl) / hw
            env = (1 - t * t) ** 1.2
            w = hw * (0.55 + 0.45 * env); q = q * hw / w
            a = S[k, 7]
            # rounded ridge with a tighter valley on one side
            ridge = np.exp(-abs(q) ** 1.6 * (1.0 if q < 0 else 1.0 + a))
            valley = np.exp(-((q - 1.15) / 0.55) ** 2) * 0.6 + np.exp(-((q + 1.6) / 0.9) ** 2) * 0.3
            acc += S[k, 5] * env * (ridge - valley)
        out[i] = acc


def strokes(U, V, circ, S):
    out = np.zeros(len(U))
    if len(S) and len(U): _strokes(np.asarray(U, float), np.asarray(V, float), float(circ), np.asarray(S, float).reshape(-1, 8), out)
    return out


class Strokes:
    def __init__(self, seed=0, scale=1.0, amp=1.0):
        self.r = np.random.default_rng(seed); self.S = []; self.k = scale; self.a = amp

    def u(self, a, b): return self.r.uniform(a, b)

    def add(self, u, v, ang, hl, hw, amp, bend=0.0, asym=1.0):
        self.S.append((u, v, ang, hl * 1.25 * (0.6 + 0.4 * self.k), hw * 1.15 * self.k, amp * 1.5 * self.a * (0.7 + 0.3 * self.k), bend, asym)); return self

    def many(self, n, u, v, ang, hl, hw, amp, bend=0.2, flip=True):
        R = lambda x: self.u(*x) if isinstance(x, (tuple, list)) else x
        for _ in range(n):
            a = R(ang) + (np.pi if flip and self.r.random() < 0.5 else 0)
            self.add(R(u), R(v), a, R(hl), R(hw), R(amp) * self.u(0.6, 1.25), self.u(-bend, bend), self.u(0.3, 1.8))
        return self

    def zigzag(self, n, u, v0, v1, span, hw, amp, tilt=0.35):
        """Stacked compression folds that alternate in slope, as behind a knee or above a cuff."""
        vs = np.linspace(v0, v1, n) + self.r.normal(0, (v1 - v0) / n * 0.25, n) if n > 1 else [v0]
        sg = 1
        for v in vs:
            sg = -sg if self.r.random() < 0.8 else sg
            self.add(u + self.u(-0.3, 0.3) * span, v, sg * tilt * self.u(0.4, 1.3) + (np.pi if self.r.random() < 0.3 else 0),
                     span * self.u(0.6, 1.1), hw * self.u(0.8, 1.25), amp * self.u(0.6, 1.3), self.u(-0.25, 0.25), self.u(0.5, 2.0))
        return self


# Fabric behaviour: fold scale, amplitude, solver stiffness
CLOTH = {
    'light': dict(scale=0.75, amp=0.8, stiff=0.05, bend=0.2),
    'medium': dict(scale=1.0, amp=1.0, stiff=0.12, bend=0.35),
    'heavy': dict(scale=1.35, amp=1.15, stiff=0.25, bend=0.5),
    'stiff': dict(scale=1.5, amp=0.8, stiff=0.4, bend=0.7),
    'soft': dict(scale=0.9, amp=1.1, stiff=0.04, bend=0.15),
}


class FoldSet:
    """Folds for one garment, evaluable at any points (vertices or texels)."""
    def __init__(self, F, kind='top', seed=0, cloth='medium', amt=1.0, hem=None, sleeve=1.95, length=1.97, belt=None, stack=1.0, drag=1.0, hang=1.0, fine=False):
        self.F, self.kind = F, kind; c = CLOTH[cloth]; self.c = c
        self.args = dict(cloth=cloth, amt=amt, hem=hem, sleeve=sleeve, length=length, belt=belt, stack=stack, drag=drag, hang=hang)
        k, a = c['scale'] * (0.45 if fine else 1.0), c['amp'] * amt * (0.35 if fine else 1.0)
        m = 2 if fine else 1
        self.parts = {}
        s = F.s
        if kind == 'top':
            la = np.linalg.norm(F.J['faL'] - F.J['uaL']); self.la = la; self.ra = 0.055 * s; ca = 2 * np.pi * self.ra
            for sd in (1, -1):
                S = Strokes(seed * 7 + sd + 11, k, a)
                # elbow: inside of the arm (front, u=0) and wrapping round
                if sleeve > 1.1:
                    S.zigzag(5 * m, 0.0, 0.82 * la, 1.2 * la, 0.075 * s, 0.011 * s, 0.007 * s * stack, 0.45)
                    S.many(3 * m, (0, ca), (0.85 * la, 1.25 * la), (-0.6, 0.6), (0.04, 0.08), (0.010, 0.016), 0.004 * stack)
                if sleeve > 1.5:
                    e = sleeve * la
                    S.zigzag(4 * m, ca * 0.1, e - 0.13 * s, e - 0.025 * s, 0.08 * s, 0.011 * s, 0.0065 * s * stack, 0.4)
                    S.many(3 * m, (0, ca), (1.25 * la, e - 0.1), (0.6, 1.3), (0.05, 0.09), (0.012, 0.018), 0.0035)
                # drag from the underarm (u = -ca/4 is the underside)
                S.many(4 * m, (-ca * 0.25 - 0.06, -ca * 0.25 + 0.06), (0.15 * la, 0.6 * la), (0.7, 1.3), (0.06, 0.11), (0.012, 0.02), 0.0045 * drag)
                S.many(2 * m, (0, ca), (0.3 * la, 0.8 * la), (1.0, 1.6), (0.06, 0.1), (0.015, 0.022), 0.003 * hang)
                self.parts['arm%+d' % sd] = (S.S, ca)
            self.rt = 0.16 * s; ct = 2 * np.pi * self.rt
            S = Strokes(seed * 7 + 5, k, a)
            wy, cy, py = F.y_waist, F.y_chest, F.J['uaL'][1] - 0.12 * s
            hy = F.y(hem if hem is not None else 0.9)
            for sg in (1, -1):
                for fb, d in ((0.0, sg), (np.pi * self.rt, -sg)):
                    # pulls from each armpit toward the waist, front and back
                    for i in range(3 * m):
                        u0 = fb + d * S.u(0.13, 0.21) * s
                        S.add(u0, py - S.u(0.0, 0.16) * s, d * S.u(0.55, 1.05), S.u(0.07, 0.13) * s, S.u(0.013, 0.022) * s, 0.005 * s * drag * S.u(0.6, 1.2), S.u(-0.15, 0.15), S.u(0.5, 1.5))
            if belt is not None:
                by = F.y(belt)
                n = int(26 * m / k)
                for i in range(n):   # gathers above and below a belt
                    u0 = (i + S.u(-0.4, 0.4)) / n * ct
                    S.add(u0, by + S.u(0.04, 0.09) * s, np.pi / 2 + S.u(-0.3, 0.3), S.u(0.05, 0.11) * s, S.u(0.012, 0.02) * s, 0.007 * s * S.u(0.5, 1.3), S.u(-0.1, 0.1))
                    if by - hy > 0.06: S.add(u0 + 0.01, by - S.u(0.05, 0.12) * s, np.pi / 2 + S.u(-0.2, 0.2), S.u(0.06, 0.14) * s, S.u(0.014, 0.022) * s, 0.007 * s * S.u(0.5, 1.3), S.u(-0.1, 0.1))
                S.many(8 * m, (0, ct), (by + 0.02, by + 0.07), (-0.3, 0.3), (0.04, 0.08), (0.01, 0.015), 0.004 * stack)
            else:
                S.many(7 * m, (0, ct), (wy - 0.08 * s, wy + 0.06 * s), (-0.45, 0.45), (0.06, 0.12), (0.012, 0.02), 0.004 * stack)
            n = int(12 * m / k)
            for i in range(n):   # hanging folds toward the hem
                u0 = (i + S.u(-0.4, 0.4)) / n * ct; L = S.u(0.08, 0.2) * s
                S.add(u0, hy + L * 0.6, np.pi / 2 + S.u(-0.2, 0.2), L, S.u(0.02, 0.035) * s, 0.006 * s * hang * S.u(0.4, 1.3), S.u(-0.08, 0.08), 0.3)
            S.many(5 * m, (0, ct), (wy, cy + 0.05), (-1.2, 1.2), (0.06, 0.12), (0.015, 0.025), 0.0025)
            self.parts['torso'] = (S.S, ct)
        elif kind == 'legs':
            ll = np.linalg.norm(F.J['shL'] - F.J['thL']); self.ll = ll; self.rl = 0.075 * s; cl = 2 * np.pi * self.rl
            for sd in (1, -1):
                S = Strokes(seed * 7 + sd + 21, k, a)
                if length > 1.1:
                    S.zigzag(5 * m, cl / 2, 0.88 * ll, 1.14 * ll, 0.09 * s, 0.012 * s, 0.0075 * s * stack, 0.4)   # behind the knee
                    S.many(3 * m, (-0.08, 0.08), (0.85 * ll, 1.2 * ll), (-0.5, 0.5), (0.05, 0.09), (0.014, 0.02), 0.0035 * stack)
                if length > 1.6:
                    e = length * ll
                    S.zigzag(5 * m, 0.02, e - 0.16 * s, e - 0.03 * s, 0.10 * s, 0.012 * s, 0.008 * s * stack, 0.35)
                    S.zigzag(3 * m, cl / 2, e - 0.14 * s, e - 0.03 * s, 0.09 * s, 0.012 * s, 0.006 * s * stack, 0.35)
                # whiskers fanning from the crotch (inside is u = -cl/4) across the front
                for i in range(4 * m):
                    S.add(-cl * 0.25 + S.u(0.04, 0.12) * s, S.u(0.28, 0.55) * ll, S.u(0.25, 0.6), S.u(0.06, 0.11) * s, S.u(0.011, 0.018) * s, 0.005 * s * drag * S.u(0.6, 1.2), S.u(-0.15, 0.15), 1.2)
                S.many(4 * m, (cl / 2 - 0.08, cl / 2 + 0.06), (0.36 * ll, 0.55 * ll), (-0.35, 0.25), (0.06, 0.1), (0.012, 0.018), 0.005 * drag)  # under the seat
                S.many(5 * m, (0, cl), (0.6 * ll, 1.7 * ll), (1.25, 1.9), (0.1, 0.2), (0.02, 0.03), 0.004 * hang, 0.1)
                S.many(3 * m, (0, cl), (1.2 * ll, 1.6 * ll), (0.5, 1.1), (0.06, 0.1), (0.014, 0.02), 0.0035)
                self.parts['leg%+d' % sd] = (S.S, cl)

    def __call__(self, P, C=None):
        F = self.F; C = C or coords(F, P); d = np.zeros(len(P))
        if self.kind == 'top':
            arm = C['arm']
            for sd in (1, -1):
                k = np.where((P[:, 0] * sd > 0) & (arm > 0.01))[0]; S, c = self.parts['arm%+d' % sd]
                d[k] += arm[k] * strokes(C['aa'][k] * self.ra, C['ta'][k] * self.la, c, S)
            k = np.where(arm < 0.99)[0]; S, c = self.parts['torso']
            d[k] += (1 - arm[k]) * strokes(C['th'][k] * self.rt, P[k, 1], c, S)
        else:
            w = ss(0.15, 0.4, C['tl'])
            for sd in (1, -1):
                k = np.where((P[:, 0] * sd > 0) & (w > 0.01))[0]; S, c = self.parts['leg%+d' % sd]
                d[k] += w[k] * strokes(C['al'][k] * self.rl, C['tl'][k] * self.ll, c, S)
        return d


def edge_distance(g):
    from scipy.spatial import cKDTree
    be = boundary_edges(g.T)
    if not len(be): return np.full(len(g.V), 1.0)
    a, b = g.V[be[:, 0]], g.V[be[:, 1]]
    return cKDTree(np.concatenate([a + (b - a) * t for t in np.linspace(0, 1, 5)])).query(g.V)[0]


def rumple(F, g, fs, sdf=None, hold=None, slack=0.03, steps=50, gap=0.006, gravity=3.0, sag=1.0, seed=0, edge_keep=0.5, mask=None):
    """Apply a FoldSet to a shell and let the solver settle it. hold: per-vertex 0..1 pinning."""
    C = coords(F, g.V); d = fs(g.V, C)
    ed = edge_distance(g)
    w = lerp(edge_keep, 1.0, ss(0.0, 0.04, ed))
    if mask is not None: w = w * mask
    if hold is not None: w = w * (1 - hold)
    N = norm(smooth(g.N, g.A, 3))
    d = d * w + (fbm3(g.V, 5, 2, seed) - 0.5) * 0.008 * w * fs.c['amp']
    init = g.V + N * d[:, None]
    if sdf is None: sdf = leg_dummy(F) if fs.kind == 'legs' else soft_dummy(F)
    # where the garment is supported
    if hold is None:
        if fs.kind == 'legs': hold = ss(F.y(g.meta.get('waist', 1.04)) - 0.06, F.y(g.meta.get('waist', 1.04)) - 0.01, g.V[:, 1])
        else: hold = ss(0.3, 0.8, N[:, 1]) * ss(F.y(1.36), F.y(1.42), g.V[:, 1]) * (1 - ss(0.3, 0.8, C['ta']) * C['arm'])
    grow = 1 + slack * np.clip(np.abs(smooth(d, g.A, 4)) / 0.004, 0, 1.5)
    att = 14 + 200 * hold
    g.meta['base'] = g.V.copy()
    X = drape(init, g.T, sdf, rest=g.V, grow=grow, att=att, pin=(hold > 0.98).astype(float), maxd=0.04, gap=gap, bend=fs.c['bend'], stiff=fs.c['stiff'],
              steps=steps, gravity=gravity * sag, seed=seed, ramp=10, damp=6)
    g.V = X
    g.va['fold'] = d
    g.meta['folds'] = fs; g.meta['foldargs'] = fs.args; g.meta['seed'] = seed
    return g
