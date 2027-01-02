"""Cloth folds: art-directed fold strokes laid out in anatomical coordinates, then relaxed by the solver
so that they settle like fabric. The same stroke lists feed crisp creases in the baked normals."""
import numpy as np
from numba import njit, prange
from .geo import *
from .block import coords, dummy, leg_dummy, torso_dummy, soft_dummy
from .sim import drape
from .mesh import G
from . import wrinkle

# stroke row: u, v, angle, half length, half width, amplitude, bend, asym, kind
# kind 0: compression fold (rounded swell with a sharp crease on the +q side)
# kind 1: tension fold (long ridge, symmetric, tapering)
# kind 2: pipe fold (broad hanging tube, fades in from -t to +t)
NS = 9


@njit(cache=True, parallel=True, fastmath=True)
def _strokes(U, V, circ, S, out):
    for i in prange(len(U)):
        pos = 0.0; neg = 0.0
        for k in range(S.shape[0]):
            hl = S[k, 3]; hw = S[k, 4]
            dv = V[i] - S[k, 1]
            if abs(dv) > hl + hw * 4 + abs(S[k, 6]) * hl: continue
            du = U[i] - S[k, 0]
            if circ > 0: du = (du + circ * 0.5) % circ - circ * 0.5
            if abs(du) > hl + hw * 4 + abs(S[k, 6]) * hl: continue
            c = np.cos(S[k, 2]); s = np.sin(S[k, 2])
            t = (du * c + dv * s) / hl
            if abs(t) >= 1: continue
            kind = S[k, 8]; a = S[k, 7]
            if kind > 1.5:
                e = (t + 1) * 0.5; env = e * e * (3 - 2 * e); env = min(1.0, env * 1.3)
            elif kind > 0.5:
                env = (1 - t * t) ** 1.5
            else:
                env = (1 - abs(t) ** 2.4) ** 1.3
            w = hw * (0.45 + 0.55 * env)
            q = (-du * s + dv * c - S[k, 6] * (t * t - 0.3) * hl) / w
            if abs(q) > 5: continue
            if kind < 0.5:
                # long gentle rise, steep fall into a pinched crease
                if q < 0: r = np.exp(-(q / (1.0 + 0.5 * a)) ** 2)
                else: r = np.exp(-(q / 0.62) ** 2)
                vly = np.exp(-abs(q - 0.95) / 0.42) * 0.75
            elif kind < 1.5:
                r = np.exp(-abs(q) ** 1.5)
                vly = (np.exp(-((q - 1.7) / 0.8) ** 2) + np.exp(-((q + 1.7) / 0.8) ** 2)) * 0.3
            else:
                r = np.exp(-(q / 1.1) ** 2)
                vly = (np.exp(-abs(q - 1.6) / 0.5) + np.exp(-abs(q + 1.6) / 0.5)) * 0.45
            amp = S[k, 5] * env
            # soft union keeps crossings from piling into lumps
            p = amp * r; n = amp * vly
            pos = max(pos, p) + 0.25 * min(pos, p)
            neg = max(neg, n) + 0.25 * min(neg, n)
        out[i] = pos - neg


def strokes(U, V, circ, S):
    out = np.zeros(len(U))
    if len(S) and len(U):
        S = np.asarray(S, float)
        if S.shape[1] == 8: S = np.c_[S, np.zeros(len(S))]
        _strokes(np.ascontiguousarray(U, float), np.ascontiguousarray(V, float), float(circ), np.ascontiguousarray(S), out)
    return out


class Strokes:
    def __init__(self, seed=0, scale=1.0, amp=1.0):
        self.r = np.random.default_rng(seed); self.S = []; self.k = scale; self.a = amp

    def u(self, a, b): return self.r.uniform(a, b)

    def add(self, u, v, ang, hl, hw, amp, bend=0.0, asym=1.0, kind=0):
        self.S.append((u, v, ang, hl * 1.2 * (0.65 + 0.35 * self.k), hw * 1.1 * self.k, amp * 1.5 * self.a * (0.75 + 0.25 * self.k), bend, asym, kind)); return self

    def many(self, n, u, v, ang, hl, hw, amp, bend=0.2, flip=True, kind=0):
        R = lambda x: self.u(*x) if isinstance(x, (tuple, list)) else x
        for _ in range(n):
            a = R(ang) + (np.pi if flip and self.r.random() < 0.5 else 0)
            self.add(R(u), R(v), a, R(hl), R(hw), R(amp) * self.u(0.6, 1.25), self.u(-bend, bend), self.u(0.3, 1.8), kind)
        return self

    def zigzag(self, n, u, v0, v1, span, hw, amp, tilt=0.35, wander=0.35):
        """Stacked compression folds that alternate in slope, as behind a knee or above a cuff."""
        # uneven spacing: folds bunch where the cloth is pushed together
        gaps = self.r.uniform(0.6, 1.5, n); vs = v0 + (np.cumsum(gaps) - gaps / 2) / gaps.sum() * (v1 - v0)
        sg = 1 if self.r.random() < 0.5 else -1; off = self.u(-0.3, 0.3) * span
        for i, v in enumerate(vs):
            sg = -sg if self.r.random() < 0.75 else sg
            off = np.clip(off + self.u(-wander, wander) * span, -span, span)
            mid = 0.7 + 0.5 * np.sin(np.pi * (i + 0.5) / n)
            a = sg * tilt * self.u(0.4, 1.4); L = span * self.u(0.6, 1.2); A = amp * self.u(0.55, 1.3) * mid
            self.add(u + off + sg * 0.15 * span, v, a, L, hw * self.u(0.8, 1.35), A, self.u(-0.16, 0.16), self.u(0.5, 2.0))
            if self.r.random() < 0.35:   # a branch splitting off one end
                e = self.r.choice([-1, 1]); bu = u + off + e * np.cos(a) * L * 0.8; bv = v + e * np.sin(a) * L * 0.8
                self.add(bu, bv, a + self.u(0.3, 0.6) * self.r.choice([-1, 1]), L * 0.45, hw * 0.7, A * 0.5, 0.0, 1.0)
        return self

    def fan(self, n, u, v, ang, spread, length, hw, amp, jitter=0.01):
        """Tension folds radiating from a point."""
        for i in range(n):
            a = ang + (i / max(n - 1, 1) - 0.5) * spread + self.u(-0.08, 0.08); L = length * self.u(0.7, 1.2)
            d = L * self.u(0.8, 1.1)
            self.add(u + np.cos(a) * d + self.u(-jitter, jitter), v + np.sin(a) * d + self.u(-jitter, jitter), a, L, hw * self.u(0.8, 1.2), amp * self.u(0.6, 1.2), self.u(-0.08, 0.08), 1, 1)
        return self


# Fabric behaviour: fold scale, amplitude, solver stiffness
CLOTH = {
    'light': dict(scale=0.75, amp=0.8, stiff=0.05, bend=0.2),
    'medium': dict(scale=1.0, amp=1.0, stiff=0.12, bend=0.35),
    'heavy': dict(scale=1.3, amp=1.1, stiff=0.25, bend=0.5),
    'stiff': dict(scale=1.5, amp=0.8, stiff=0.4, bend=0.7),
    'soft': dict(scale=0.9, amp=1.1, stiff=0.04, bend=0.15),
}


class FoldSet:
    """Folds for one garment, evaluable at any points (vertices or texels)."""
    def __init__(self, F, kind='top', seed=0, cloth='medium', amt=1.0, hem=None, sleeve=1.95, length=1.97, belt=None, stack=1.0, drag=1.0, hang=1.0, fine=False, open=0.0, relief=1.0):
        self.F, self.kind = F, kind; c = CLOTH[cloth]; self.c = c
        self.args = dict(cloth=cloth, amt=amt, hem=hem, sleeve=sleeve, length=length, belt=belt, stack=stack, drag=drag, hang=hang, open=open, relief=relief)
        self.seed = seed
        k, a = c['scale'] * (0.5 if fine else 1.0), c['amp'] * amt * (0.4 if fine else 1.0) * (1 - 0.2 * min(relief, 1))
        m = 2 if fine else 1
        cnt = lambda n: max(1, int(round(n * m / (1.0 if fine else k ** 0.7))))
        self.parts = {}
        s = F.s
        if kind == 'top':
            la = np.linalg.norm(F.J['faL'] - F.J['uaL']); self.la = la; self.ra = 0.055 * s; ca = 2 * np.pi * self.ra
            for sd in (1, -1):
                S = Strokes(seed * 7 + sd + 11, k, a)
                # u = 0 front (inside of the elbow), -ca/4 underside, +ca/4 top
                if sleeve > 1.1:
                    S.zigzag(cnt(5), 0.0, 0.74 * la, 1.26 * la, 0.08 * s, 0.013 * s, 0.0075 * s * stack, 0.5, 0.6)
                    S.many(2 * m, (ca * 0.3, ca * 0.7), (0.9 * la, 1.3 * la), (0.5, 1.0), (0.05, 0.08), (0.010, 0.014), 0.004 * stack)
                if sleeve > 1.5:
                    e = sleeve * la
                    S.zigzag(cnt(4), ca * 0.05, e - 0.18 * s, e - 0.03 * s, 0.09 * s, 0.013 * s, 0.007 * s * stack, 0.4, 0.9)
                    S.many(2 * m, (0, ca), (1.3 * la, e - 0.15), (0.7, 1.2), (0.06, 0.1), (0.011, 0.016), 0.0035, kind=1)
                # drag from the underarm
                S.fan(3 * m, -ca * 0.25, 0.12 * la, np.pi / 2, 1.3, 0.08 * s, 0.013 * s, 0.005 * s * drag)
                S.many(2 * m, (0, ca), (0.35 * la, 0.75 * la), (0.9, 1.5), (0.06, 0.1), (0.014, 0.02), 0.003 * hang, kind=1)
                self.parts['arm%+d' % sd] = (S.S, ca)
            self.rt = 0.16 * s; ct = 2 * np.pi * self.rt
            S = Strokes(seed * 7 + 5, k, a)
            wy, cy, py = F.y_waist, F.y_chest, F.J['uaL'][1] - 0.13 * s
            hy = F.y(hem if hem is not None else 0.9)
            for sg in (1, -1):
                pit = sg * ct / 4
                # pulls from each armpit down toward the waist, front and back
                S.fan(3 * m, pit - sg * 0.03, py, -np.pi / 2 - sg * 0.75, 0.7, 0.10 * s, 0.015 * s, 0.0055 * s * drag)
                S.fan(3 * m, pit + sg * 0.03, py, -np.pi / 2 + sg * 0.8, 0.7, 0.11 * s, 0.015 * s, 0.0055 * s * drag)
                # compression at the side of the waist
                S.zigzag(cnt(3), pit, wy - 0.06 * s, wy + 0.08 * s, 0.07 * s, 0.012 * s, 0.005 * s * stack, 0.35)
            if belt is not None:
                by = F.y(belt); n = cnt(22)
                for i in range(n):   # gathers above and below a belt
                    u0 = (i + S.u(-0.4, 0.4)) / n * ct
                    L = S.u(0.05, 0.12) * s
                    S.add(u0, by + 0.01 + L, -np.pi / 2 + S.u(-0.25, 0.25), L, S.u(0.012, 0.02) * s, 0.007 * s * S.u(0.5, 1.3), S.u(-0.1, 0.1), 1, 2)
                    if by - hy > 0.06:
                        L = min(S.u(0.06, 0.16) * s, (by - hy) * 0.6)
                        S.add(u0 + 0.01, by - 0.01 - L, np.pi / 2 + S.u(-0.2, 0.2), L, S.u(0.014, 0.022) * s, 0.007 * s * S.u(0.5, 1.3), S.u(-0.1, 0.1), 1, 2)
                S.many(8 * m, (0, ct), (by + 0.03, by + 0.08), (-0.3, 0.3), (0.04, 0.08), (0.01, 0.015), 0.004 * stack)
            else:
                # across the small of the back
                S.zigzag(cnt(3), ct / 2, wy - 0.05 * s, wy + 0.07 * s, 0.11 * s, 0.014 * s, 0.0045 * s * stack, 0.18)
                if not open: S.zigzag(cnt(3), 0.0, wy - 0.08 * s, wy + 0.05 * s, 0.10 * s, 0.014 * s, 0.004 * s * stack, 0.25)
            n = cnt(11)
            for i in range(n):   # hanging folds toward the hem
                u0 = (i + S.u(-0.35, 0.35)) / n * ct; L = S.u(0.10, 0.2) * s
                S.add(u0, hy + L * 0.55, -np.pi / 2 + S.u(-0.12, 0.12), L, S.u(0.02, 0.032) * s, 0.007 * s * hang * S.u(0.5, 1.3), S.u(-0.06, 0.06), 1, 2)
            S.many(4 * m, (0, ct), (wy, cy + 0.05), (-1.0, 1.0), (0.07, 0.13), (0.015, 0.022), 0.0025, kind=1)
            self.parts['torso'] = (S.S, ct)
        elif kind == 'legs':
            ll = np.linalg.norm(F.J['shL'] - F.J['thL']); self.ll = ll; self.rl = 0.075 * s; cl = 2 * np.pi * self.rl
            for sd in (1, -1):
                S = Strokes(seed * 7 + sd + 21, k, a)
                if length > 1.1:
                    S.zigzag(cnt(5), cl / 2, 0.86 * ll, 1.16 * ll, 0.09 * s, 0.013 * s, 0.008 * s * stack, 0.4, 0.5)   # behind the knee
                    S.many(3 * m, (-0.08, 0.08), (0.82 * ll, 1.2 * ll), (-0.6, 0.6), (0.06, 0.1), (0.013, 0.018), 0.004 * stack, kind=1)
                if length > 1.6:
                    e = length * ll
                    S.zigzag(cnt(5), 0.02, e - 0.2 * s, e - 0.03 * s, 0.11 * s, 0.014 * s, 0.0085 * s * stack, 0.38, 0.8)
                    S.zigzag(cnt(3), cl / 2, e - 0.16 * s, e - 0.03 * s, 0.1 * s, 0.014 * s, 0.0065 * s * stack, 0.35, 0.6)
                # whiskers fanning from the crotch (inside is u = -cl/4) across the front
                for i in range(cnt(4)):
                    v0 = (0.30 + i * 0.08 / m + S.u(-0.02, 0.02)) * ll; L = S.u(0.05, 0.10) * s; ang = 0.6 - i * 0.12 / m + S.u(-0.12, 0.12)
                    S.add(-cl * 0.25 + S.u(0.03, 0.06) + L * 0.9, v0 + L * np.sin(ang), ang, L, S.u(0.011, 0.016) * s, 0.0042 * s * drag * S.u(0.5, 1.2), S.u(-0.15, 0.15), 1.2, 0)
                S.zigzag(cnt(4), cl / 2 - 0.02, 0.36 * ll, 0.58 * ll, 0.09 * s, 0.013 * s, 0.005 * s * drag, 0.25)  # under the seat
                S.many(4 * m, (0, cl), (0.7 * ll, 1.6 * ll), (1.3, 1.85), (0.12, 0.2), (0.02, 0.028), 0.004 * hang, 0.1, kind=1)
                S.many(3 * m, (0, cl), (1.2 * ll, 1.6 * ll), (0.5, 1.1), (0.07, 0.11), (0.013, 0.018), 0.004)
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

    def relief(self, P, C=None, blur=1.0):
        """Measured wrinkle relief (hanging, stacked, fine) in metres."""
        k = self.args['relief']
        if not k: z = np.zeros(len(P)); return z, z, z
        return tuple(r * k for r in wrinkle.garment(self.F, self, P, C or coords(self.F, P), self.seed, blur))


def edge_distance(g):
    from scipy.spatial import cKDTree
    be = boundary_edges(g.T)
    if not len(be): return np.full(len(g.V), 1.0)
    a, b = g.V[be[:, 0]], g.V[be[:, 1]]
    return cKDTree(np.concatenate([a + (b - a) * t for t in np.linspace(0, 1, 5)])).query(g.V)[0]


def rumple(F, g, fs, sdf=None, hold=None, slack=0.03, steps=40, gap=0.006, gravity=3.0, sag=1.0, seed=0, edge_keep=0.5, mask=None):
    """Apply a FoldSet to a shell and let the solver settle it. hold: per-vertex 0..1 pinning."""
    C = coords(F, g.V); d = smooth(fs(g.V, C), g.A, 1, 0.5) * 1.15
    rh, rs, _ = fs.relief(g.V, C, 8.0); d = d + rh * 1.3 + rs * 1.0
    ed = edge_distance(g)
    w = lerp(edge_keep, 1.0, ss(0.0, 0.04, ed))
    if mask is not None: w = w * mask
    fk = g.meta.get('fork')
    if fk is not None:
        # inseams stay calm and on their own side
        inner = ss(0.07 * F.s, 0.015 * F.s, np.abs(g.V[:, 0])) * ss(fk[0] + 0.04 * F.s, fk[0] - 0.02 * F.s, g.V[:, 1])
        w = w * (1 - 0.8 * inner)
    if hold is not None: w = w * (1 - hold)
    N = norm(smooth(g.N, g.A, 3))
    d = d * w + (fbm3(g.V, 4, 2, seed) - 0.5) * 0.006 * w * fs.c['amp']
    init = g.V + N * d[:, None]
    if sdf is None: sdf = leg_dummy(F) if fs.kind == 'legs' else soft_dummy(F)
    if fk is not None:
        X_, Y_, Z_ = sdf.grid(); sdf = sdf.like(np.maximum(sdf.G, -fk[1](X_, Y_, Z_, 0.012 * F.s)).astype(np.float32))
    # where the garment is supported
    if hold is None:
        if fs.kind == 'legs': hold = ss(F.y(g.meta.get('waist', 1.04)) - 0.06, F.y(g.meta.get('waist', 1.04)) - 0.01, g.V[:, 1])
        else: hold = ss(0.3, 0.8, N[:, 1]) * ss(F.y(1.36), F.y(1.42), g.V[:, 1]) * (1 - ss(0.3, 0.8, C['ta']) * C['arm'])
    grow = 1 + slack * 0.5 * np.clip(np.abs(smooth(d, g.A, 4)) / 0.004, 0, 1.5)
    att = 30 + 200 * hold
    g.meta['base'] = g.V.copy(); g.va['rest'] = g.V.copy()
    X = drape(init, g.T, sdf, rest=lerp(init, g.V, 0.25), grow=grow, att=att, pin=(hold > 0.98).astype(float), maxd=0.04, gap=gap, bend=fs.c['bend'] * 0.6, stiff=fs.c['stiff'] * 0.5,
              steps=steps, gravity=gravity * sag, seed=seed, ramp=10, damp=6)
    if fk is not None:
        low = g.V[:, 1] < fk[0] - 0.01 * F.s; sg = np.sign(g.V[:, 0])
        X[low, 0] = sg[low] * np.maximum(X[low, 0] * sg[low], 0.002 * F.s)
    g.V = X
    g.va['fold'] = d; g.va['foldw'] = w * (1 - hold)
    g.meta['folds'] = fs; g.meta['foldargs'] = fs.args; g.meta['seed'] = seed
    return g
