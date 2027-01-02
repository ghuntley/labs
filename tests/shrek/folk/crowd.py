"""Low-poly people for instanced crowds, packed into assets/folk/crowd.glb.
Every body shares one twelve-bone layout and is built three times, once per level of detail.
Tint slots: 1 skin, 2 hair, 3 main cloth, 4 second cloth, 5 accent, 6 trim, 7 linen.
Optional pieces carry an option number in the high bits of the slot byte; folk/crowd.js picks them per figure."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *

BONES = ['hips', 'chest', 'head', 'jaw', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR']
N = '#b4b4b4'; SKIN = '#d8a488'; DARK = '#2a1e18'; BOOT = '#3e2c20'
LOD = 0


def L(a, b, c): return (a, b, c)[LOD]


def loft(rows, n, cap0=True, cap1=True, shape=None, a0=0.0, arc=TAU):
    """rows: (x, y, z, rx, rz) or (x, y, z, rx, rz, front) rings in the XZ plane, bottom to top."""
    R = np.array([tuple(r) + ((0.0,) if len(r) == 5 else ()) for r in rows], float)
    full = arc >= TAU - 1e-6
    th = a0 + (np.arange(n) / n * TAU if full else np.linspace(0, arc, n))
    s, c = np.sin(th)[None], np.cos(th)[None]
    k = np.ones((len(R), n)) if shape is None else shape(th[None], np.linspace(0, 1, len(R))[:, None])
    x = R[:, 0:1] + s * R[:, 3:4] * k
    z = R[:, 2:3] + c * R[:, 4:5] * k + np.maximum(c, 0) ** 2 * R[:, 5:6]
    y = np.broadcast_to(R[:, 1:2], x.shape)
    P = np.stack([x, y, z], -1)
    return grid(P, close_u=full, cap0=cap0 and full, cap1=cap1 and full)


def limb(pts, r, n, caps=(0.6, 0.6), flat=1.0):
    r = np.asarray(r, float)
    return sweep(A(pts), np.stack([r, r * flat], 1), n, up=(0, 0, 1), caps=caps)


def resample_rows(rows, k):
    R = np.array([tuple(r) + ((0.0,) if len(r) == 5 else ()) for r in rows], float)
    if k >= len(R): return spline(R, k) if k > len(R) else R
    t = np.linspace(0, len(R) - 1, k)
    return np.stack([np.interp(t, np.arange(len(R)), R[:, i]) for i in range(R.shape[1])], 1)


class Doll:
    def __init__(self, name, h=1.75, w=1.0, head=1.0, leg=1.0, belly=0.0, fem=False, arm=1.0, skin=SKIN, skinmat='skin'):
        self.name, self.parts, self.opts = name, [], []
        self.opt = 0
        k = self.k = h / 1.75; self.w = w; self.fem = fem; self.belly = belly; self.h = h
        self.skin, self.skinmat, self.sslot = skin, skinmat, 1 if skin == SKIN else 0
        self.u = u = k ** 0.75
        self.hip = 0.93 * k * leg
        self.hr = hr = 0.115 * head * (0.55 + 0.45 * k)
        self.hc = h - hr * 1.12
        self.neck = self.hc - hr * 1.2
        self.sh = self.neck - 0.075 * u
        self.T = self.sh - self.hip
        self.waist = self.hip + self.T * 0.3
        self.sw = (0.165 if fem else 0.195) * u * w ** 0.75
        self.hw = 0.095 * u * w ** 0.6
        self.knee = self.hip * 0.53
        A_ = (self.T * 1.18) * arm; self.alen = A_
        ang = math.radians(14 + 10 * max(0, w - 1) + 20 * belly)
        d = A([math.sin(ang), -math.cos(ang), 0])
        self.S = A([self.sw, self.sh - 0.02 * u, 0]); self.E = self.S + d * A_ * 0.5 + [0, 0, -0.015 * u]; self.W = self.E + d * A_ * 0.46 + [0, 0, 0.03 * u]
        self.ad = d
        self.J = {'hips': (0, self.hip, 0), 'chest': (0, self.waist, 0), 'head': (0, self.neck + hr * 0.15, -hr * 0.1), 'jaw': (0, self.hc - hr * 0.25, hr * 0.1),
                  'armL': self.S, 'foreL': self.E, 'thighL': (self.hw, self.hip, 0), 'shinL': (self.hw, self.knee, 0.01)}
        self.depth = 0.12 * u

    def y(self, f): return self.hip + self.T * f

    def option(self, name):
        if name is None: self.opt = 0; return
        if name not in self.opts: self.opts.append(name)
        self.opt = self.opts.index(name) + 1

    # ---- weights
    def wbody(self, V):
        c = sstep(self.waist - 0.12 * self.T, self.waist + 0.3 * self.T, V[:, 1]); return {'hips': 1 - c, 'chest': c}

    def warm(self, V):
        t = (V - self.E) @ self.ad; f = sstep(-0.05 * self.u, 0.05 * self.u, t)
        s = (V - self.S) @ self.ad; top = sstep(0.03 * self.u, -0.06 * self.u, s) * 0.5
        return {'armL': (1 - f) * (1 - top), 'foreL': f * (1 - top), 'chest': top}

    def wleg(self, V):
        s = sstep(self.knee + 0.06 * self.u, self.knee - 0.06 * self.u, V[:, 1]); top = sstep(self.hip - 0.08 * self.u, self.hip + 0.06 * self.u, V[:, 1]) * 0.6
        return {'thighL': (1 - s) * (1 - top), 'shinL': s * (1 - top), 'hips': top}

    def wskirt(self, V, amt=0.85):
        down = sstep(self.hip + 0.02, self.hip - 0.22 * self.k, V[:, 1]) * amt
        front = sstep(-0.15 * self.u, 0.1 * self.u, V[:, 2])
        down = down * (0.5 + 0.5 * front)
        side = sstep(-0.12 * self.u, 0.12 * self.u, V[:, 0])
        s = sstep(self.knee + 0.08 * self.k, self.knee - 0.12 * self.k, V[:, 1])
        c = sstep(self.waist - 0.1 * self.T, self.waist + 0.3 * self.T, V[:, 1])
        return {'thighL': down * side * (1 - s), 'shinL': down * side * s, 'thighR': down * (1 - side) * (1 - s), 'shinR': down * (1 - side) * s,
                'hips': (1 - down) * (1 - c), 'chest': (1 - down) * c}

    def whead(self, V):
        n = sstep(self.neck - 0.03 * self.u, self.neck + self.hr * 0.5, V[:, 1]); return {'head': n, 'chest': 1 - n}

    def wjaw(self, V):
        r, c = self.hr, self.hc
        j = 0.8 * sstep(c - r * 0.5, c - r * 0.75, V[:, 1]) * sstep(-r * 0.1, r * 0.5, V[:, 2])
        return {'jaw': j, 'head': 1 - j}

    def add(self, m, w, col=N, mat='cloth', slot=0, both=False, ao=None):
        if col is not None: m.paint(col, mat)
        else: m.paint(None, mat)
        m['slot'] = float(slot + 8 * self.opt); m['auto'] = 1.0; m.a.pop('duv', None)
        if ao is not None: m['ao'] = ao
        m.bind(w(m.v) if callable(w) else w)
        self.parts.append(m)
        if both: self.parts.append(m.mirror())
        return m

    def ball(self, c, r, w, col=N, mat='cloth', slot=0, n=None, m=None, R=None, **kw):
        n = n or L(10, 7, 5); return self.add(ball(c, r, n, m or max(3, n * 2 // 3), R), w, col, mat, slot, **kw)

    def dot(self, c, rx, ry, w, col, nrm=(0, 0, 1), slot=0, mat='plain', both=False, tilt=0.0):
        """A small flat feature lying on a surface."""
        n = L(8, 6, 4); t = np.arange(n) / n * TAU
        P = np.concatenate([[[0, 0, min(rx, ry) * 0.25]], np.stack([np.cos(t) * rx, np.sin(t) * ry, 0 * t], 1)])
        f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
        return self.add(Mesh(P, f).tf(look(nrm) @ rot(0, 0, tilt), c), w, col, mat, slot, both)

    # ---- torso
    def profile(self):
        """(f, rx, rz, front) of the trunk."""
        u, w, b = self.u, self.w, self.belly
        if self.fem: P = [(-0.2, 0.06, 0.05, 0), (-0.12, 0.15, 0.1, 0), (0.02, 0.175, 0.115, 0), (0.2, 0.15, 0.1, b * 0.6), (0.36, 0.125, 0.088, b), (0.55, 0.135, 0.095, b * 0.8 + 0.01),
                          (0.7, 0.152, 0.105, b * 0.4 + 0.035), (0.85, 0.158, 0.1, 0.01), (0.98, 0.16, 0.085, 0), (1.06, 0.1, 0.065, 0), (1.1, 0.05, 0.05, 0)]
        else: P = [(-0.2, 0.06, 0.05, 0), (-0.12, 0.14, 0.1, 0), (0.02, 0.165, 0.115, b * 0.3), (0.2, 0.158, 0.112, b), (0.36, 0.155, 0.11, b * 1.1), (0.55, 0.165, 0.115, b * 0.8),
                   (0.72, 0.18, 0.122, b * 0.4 + 0.01), (0.86, 0.188, 0.115, 0.005), (0.98, 0.185, 0.095, 0), (1.06, 0.12, 0.075, 0), (1.1, 0.06, 0.058, 0)]
        return [(f, rx * u * w + b * u * 0.5 * (0 < f < 0.8), rz * u * w ** 0.8, fr * u) for f, rx, rz, fr in P]

    def at(self, f):
        P = np.array(self.profile()); return [np.interp(f, P[:, 0], P[:, i]) for i in (1, 2, 3)]

    def trunk(self, f0=-0.2, f1=1.1, grow=0.0, col=N, mat='cloth', slot=3, rows=None, arc=TAU, a0=0.0, shape=None, caps=True, **kw):
        P = [p for p in self.profile() if f0 - 1e-6 <= p[0] <= f1 + 1e-6]
        if P[0][0] > f0 + 1e-3: P.insert(0, (f0, *self.at(f0)))
        if P[-1][0] < f1 - 1e-3: P.append((f1, *self.at(f1)))
        R = [(0, self.y(f), 0, rx + grow, rz + grow, fr) for f, rx, rz, fr in P]
        if LOD == 2 and len(R) > 5: R = resample_rows(R, max(3, len(R) // 2 + 1))
        elif LOD == 1 and len(R) > 8: R = [R[i] for i in (0, 1, 2, 4, 5, 6, 8, 9, len(R) - 1)] if len(R) == 11 else R
        n = L(12, 10, 6)
        if arc < TAU:   # keep the same facets as the trunk beneath
            st = TAU / n; i0, i1 = round(a0 / st * 2) / 2, round((a0 + arc) / st * 2) / 2; a0, arc = i0 * st, (i1 - i0) * st; n = int(round((i1 - i0) * 2)) + 1
        return self.add(loft(R, n, caps and f0 < 0, caps and f1 > 1, shape, a0, arc), self.wbody, col, mat, slot, **kw)

    def band(self, f, hgt, col, mat='leather', slot=0, grow=0.024, **kw):
        g = grow * self.u; d = hgt * self.u / self.T / 2
        R = [(0, self.y(q), 0, self.at(q)[0] + g * e, self.at(q)[1] + g * e, self.at(q)[2]) for q, e in ((f - d, 0.6), (f, 1.2), (f + d, 0.6))[:3 if LOD == 0 else 3]]
        if LOD: R = [R[0], R[2]]
        return self.add(loft(R, L(12, 10, 6), False, False), self.wbody, col, mat, slot, **kw)

    def belt(self, col='#3a2a20', slot=0, f=0.25):
        self.band(f, 0.05, col, 'leather', slot)
        if LOD == 0:
            rx, rz, fr = self.at(f); self.add(rbox((0, self.y(f), rz + fr + 0.03 * self.u), (0.028 * self.u, 0.026 * self.u, 0.008), 0.004, 1), self.wbody, '#b09048', 'gold')

    # ---- limbs
    def arms(self, col=N, mat='cloth', slot=3, fore=None, fmat=None, fslot=None, hand=None, hmat=None, hslot=None, puff=0.0, flare=0.0, thick=1.0, bare=False):
        u = self.u * self.w ** 0.45 * thick * (0.85 if self.fem else 1); S, E, W, d = self.S, self.E, self.W, self.ad; n = L(8, 6, 4)
        top = S - d * 0.02 * u + [-0.01 * u, 0, 0]
        if LOD == 2 and fore is None:
            self.add(limb([top, E, W], [0.058 * u + puff * 0.5, 0.046 * u, 0.036 * u + flare], n, (0.5, 0.5)), self.warm, col, mat, slot, True)
        else:
            pts = [top, mix(S, E, 0.3), mix(S, E, 0.75), E + d * 0.01] if LOD == 0 else [top, mix(S, E, 0.4), E + d * 0.01]
            rr = [0.056 * u + puff * 0.6, 0.054 * u + puff, 0.047 * u, 0.044 * u] if LOD == 0 else [0.058 * u + puff * 0.6, 0.053 * u + puff, 0.045 * u]
            self.add(limb(pts, rr, n, (0.7, 0.4)), self.warm, col, mat, slot, True)
            pts = [E - d * 0.01, mix(E, W, 0.35), W] if LOD == 0 else [E - d * 0.01, W]
            rr = [0.045 * u, 0.045 * u, 0.034 * u + flare] if LOD == 0 else [0.046 * u, 0.035 * u + flare]
            self.add(limb(pts, rr, n, (0.4, 0.3 if not flare else 0.1)), self.warm, fore or col, fmat or mat, slot if fslot is None else fslot, True)
        hc = hand or self.skin; hm = hmat or self.skinmat; hs = self.sslot if hslot is None else hslot
        F = frame(d, (0, 0, 1))
        self.ball(W + d * 0.065 * u, (0.026 * u, 0.07 * u, 0.045 * u), 'foreL', hc, hm, hs, L(8, 6, 4), L(5, 4, 3), F, both=True)
        if LOD == 0: self.add(limb([W + d * 0.03 * u + [0, 0, 0.03 * u], W + d * 0.08 * u + [-0.01 * u, 0, 0.055 * u]], [0.014 * u, 0.011 * u], 5), 'foreL', hc, hm, hs, True)

    def puffs(self, r, mat):
        r *= self.u * self.w ** 0.5; S, d = self.S, self.ad
        self.add(limb([S + d * 0.0, S + d * 0.05 * self.u, S + d * 0.11 * self.u], [r * 0.7, r * 0.92, r * 0.68], L(8, 6, 4), (0.5, 0.3)), self.warm, '#a0a0a0', mat, 3, True)

    def legs(self, col=N, mat='cloth', slot=4, boot=BOOT, bootm='leather', bslot=0, high=0.6, thick=1.0, thighs=True):
        u = self.u * self.w ** 0.5 * thick; x, H, K = self.hw, self.hip, self.knee; n = L(8, 6, 4); ank = 0.09 * self.k
        if thighs:
            pts = [(x, H + 0.03, 0), (x, mix(H, K, 0.5), 0.01), (x, K - 0.01, 0.012)] if LOD == 0 else [(x, H + 0.03, 0), (x, K - 0.01, 0.012)]
            self.add(limb(pts, [0.088 * u, 0.075 * u, 0.058 * u] if LOD == 0 else [0.088 * u, 0.058 * u], n, (0.4, 0.5)), self.wleg, col, mat, slot, True)
        top = K * high
        if high < 0.95: self.add(limb([(x, K + 0.01, 0.012), (x, top - 0.02, 0.004)], [0.058 * u, 0.05 * u], n, (0.5, False)), self.wleg, col, mat, slot, True)
        pts = [(x, top, 0.004), (x, top * 0.6, 0), (x, ank * 0.6, 0)] if LOD == 0 else [(x, top, 0.004), (x, ank * 0.6, 0)]
        self.add(limb(pts, [0.062 * u, 0.054 * u, 0.046 * u] if LOD == 0 else [0.062 * u, 0.047 * u], n, (0.2 if high < 0.95 else 0.5, False)), self.wleg, boot, bootm, bslot, True)
        fh = 0.05 * max(self.k, 0.7)
        self.ball((x, fh * 0.9, 0.055 * u), (0.052 * u, fh, 0.125 * u), 'shinL', boot, bootm, bslot, L(8, 6, 4), L(5, 4, 3), both=True)

    def skirt(self, col=N, mat='cloth', slot=3, to=0.06, flare=0.32, f0=0.3, grow=0.0, folds=0.05, amt=0.85, arc=TAU, a0=0.0, hem=None, **kw):
        u, w = self.u, self.w; hx, hz, _ = self.at(0.02)
        y0, y1 = self.y(f0), to * self.k; g = grow * u; F = flare * u * w ** 0.5
        def ring(t, e=0.0):
            y = mix(y0, y1, t); b = np.clip((self.hip - y) / max(self.hip - y1, 1e-3), 0, 1)
            f = (y - self.hip) / self.T; bx, bz, bf = self.at(max(f, 0.02))
            X = mix(bx + 0.008 * u, max(F, hx + 0.02), b ** 0.9); Z = mix(bz + 0.008 * u, max(F * 0.92, hz + 0.02), b ** 0.9)
            return (0, y, 0, X + g + e, Z + g + e, bf * (1 - b))
        self.ring = ring
        nr = L(7, 5, 4) if to < 0.4 else L(5, 4, 3)
        ts = np.linspace(1, 0, nr)
        if to < 0.4 and LOD < 2: ts = np.unique(np.round(np.concatenate([ts, [(y0 - self.knee) / (y0 - y1), (y0 - self.hip + 0.1) / (y0 - y1)]]), 3))[::-1]
        n = L(16, 12, 8)
        fold = (lambda th, t: 1 + folds * np.asarray(t) * np.cos(th * (n // 2))) if LOD == 0 and folds else (lambda th, t: np.ones(np.broadcast(th, t).shape))
        self.sk = (ts, n, fold)
        def shell(ts, e=0.0, th=None, full=True):
            th = np.arange(n) / n * TAU if th is None else th
            R = np.array([ring(t, e) for t in ts]); k = fold(th[None], np.asarray(ts)[:, None]); s, c = np.sin(th)[None], np.cos(th)[None]
            return np.stack([s * R[:, 3:4] * k, np.broadcast_to(R[:, 1:2], k.shape), c * R[:, 4:5] * k + np.maximum(c, 0) ** 2 * R[:, 5:6]], -1)
        self.shell = shell
        G = shell(ts)
        if LOD < 2: g0 = G[:1].copy(); g0[..., [0, 2]] *= 0.8; g0[..., 1] += 0.03; G = np.concatenate([g0, G])
        W = lambda V: self.wskirt(V, amt)
        m = self.add(grid(G, close_u=True), W, col, mat, slot, **kw)
        m.a['ao'] = 0.72 + 0.28 * sstep(y1, self.hip, m.v[:, 1])
        if hem and LOD < 2: self.add(grid(shell([1.0, 0.93], 0.006), close_u=True), W, *hem)
        return m

    def panel(self, col, mat='linen', slot=7, t0=0.0, t1=0.8, width=1.3, grow=0.015, amt=0.95):
        """An apron or overskirt over the last skirt."""
        ts, n, _ = self.sk; ts = [t for t in ts if t0 - 1e-6 <= t <= t1 + 1e-6]
        ts = sorted(set([t1, t0, *ts]), reverse=True); st = TAU / n; k = max(1, round(width / 2 / st))
        return self.add(grid(self.shell(ts, grow * self.u, np.arange(-k, k + 1) * st)), lambda V: self.wskirt(V, amt), col, mat, slot)

    # ---- head
    def hpt(self, x, y, z=None, out=0.0):
        """Point on the face in head radii."""
        r = self.hr; sx, sy, sz = self.hshape
        q = max(0.05, 1 - (x / sx) ** 2 - (y / sy) ** 2)
        return A([x * r, self.hc + y * r, (math.sqrt(q) * sz + out) * r + 0.01])

    def head(self, shape=(0.84, 1.1, 0.98), nose=1.0, jaw=1.0, face=True, ears=True):
        r, c = self.hr, self.hc; self.hshape = shape; sx, sy, sz = shape
        self.add(limb([(0, self.sh, -0.005), (0, c - r * 0.4, 0)], [r * 0.46, r * 0.42], L(8, 6, 4), False), self.whead, self.skin, self.skinmat, self.sslot, ao=0.7)
        n, rows = L(12, 10, 6), L(9, 7, 5)
        a = np.linspace(-1.45, 1.45, rows); R = []
        for t in a:
            yy = math.sin(t); rr = math.cos(t)
            jw = 1 + (jaw - 1) * sstep(0.0, -0.7, yy) if yy < 0 else 1
            narrow = 1 - 0.12 * float(sstep(-0.2, -1, yy)) * (1.5 if self.fem else 1)
            R.append((0, c + yy * sy * r, 0.01 + (0.12 * r * float(sstep(0, -1, yy))), sx * r * rr * narrow * jw, sz * r * rr * (1 - 0.05 * max(0, -yy)), 0))
        m = loft(R, n)
        m.paint(self.skin, self.skinmat)
        if face and LOD < 2:
            ch = np.exp(-(((np.abs(m.v[:, 0]) - 0.45 * r) / (0.2 * r)) ** 2 + ((m.v[:, 1] - (c - 0.2 * r)) / (0.18 * r)) ** 2)) * (m.v[:, 2] > 0)
            m.tint(hexc(self.skin) * [1.04, 0.88, 0.86], ch * 0.5)
        self.add(m, self.wjaw, None, self.skinmat, self.sslot)
        if not face: return m
        if LOD < 2:
            self.add(ball(self.hpt(0, -0.12, out=0.02), (0.12 * r * nose, 0.19 * r * nose, 0.15 * r * nose), 6 if LOD == 0 else 4, 4 if LOD == 0 else 3, rot(-15, 0, 0)), 'head', hexc(self.skin) * [1.02, 0.93, 0.9], self.skinmat, self.sslot)
        if ears and LOD == 0: self.ball((sx * r * 0.98, c - 0.05 * r, 0), (0.08 * r, 0.2 * r, 0.13 * r), 'head', self.skin, self.skinmat, self.sslot, 6, 4, both=True)
        self.features()
        return m

    def features(self, ex=0.33, ey=0.08, es=1.0, my=-0.5, brows=True, mw=0.17):
        r = self.hr
        if LOD == 2: return
        p = self.hpt(ex, ey, out=0.0); nrm = unit([ex * 1.1, 0.05, 1])
        if LOD == 0:
            self.dot(p + nrm * 0.01 * r, 0.12 * r * es, 0.07 * r * es, 'head', '#cfc4b8', nrm, both=True)
            self.dot(p + nrm * 0.035 * r, 0.065 * r * es, 0.07 * r * es, 'head', DARK, nrm, both=True)
        else: self.dot(p + nrm * 0.03 * r, 0.08 * r * es, 0.075 * r * es, 'head', '#4a342a', nrm, both=True)
        if brows and LOD == 0: self.dot(self.hpt(ex, ey + 0.2 * es, out=0.03), 0.15 * r, 0.03 * r * (0.8 if self.fem else 1.3), 'head', '#7a7a7a' if self.sslot else '#4a3a30', nrm, 2 if self.sslot else 0, 'plain', True, -5)
        # mouth: the lower edge follows the jaw
        q = self.hpt(0, my, out=0.0); n = L(8, 6, 4); t = np.arange(n) / n * TAU
        P = np.concatenate([[[0, 0, 0.01 * r]], np.stack([np.cos(t) * mw * r, np.sin(t) * 0.03 * r + 0.02 * r * np.abs(np.cos(t)), -0.05 * r * np.abs(np.cos(t))], 1)]) + q + [0, 0, 0.03 * r]
        f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
        j = np.clip(0.5 - (P[:, 1] - q[1]) / (0.05 * r), 0, 1) * (1 - 0.3 * np.abs(P[:, 0]) / (mw * r))
        self.add(Mesh(P, f), {'jaw': j, 'head': 1 - j}, '#6e3a34' if self.fem else '#5e342e', 'plain')

    def cap(self, col=N, mat='hair', slot=2, grow=1.08, front=0.45, back=-0.5, side=0.0, shift=(0, 0, 0), scale=(1, 1, 1), w='head'):
        """A shell over the skull whose lower edge runs from `front` to `back` (in head radii)."""
        r, c = self.hr, self.hc; sx, sy, sz = self.hshape; n, rows = L(12, 10, 6), L(6, 4, 3)
        th = np.arange(n) / n * TAU; t = np.linspace(0, 1, rows)[:, None]
        cz = np.cos(th)[None]; edge = np.where(cz > 0, mix(side, front, np.maximum(cz, 0) ** 1.5), mix(side, back, -cz))
        lo = np.arcsin(np.clip(edge / sy, -0.98, 0.95)); a = lo + (1.5 - lo) * t ** 0.9
        g = grow * (1 + 0.0 * t) - 0.06 * (1 - sstep(0, 0.25, t))
        P = np.stack([np.sin(th) * np.cos(a) * sx * g * scale[0], np.sin(a) * sy * g * scale[1] + 0 * th, cz * np.cos(a) * sz * g * scale[2]], -1) * r + [shift[0] * r, c + shift[1] * r, 0.01 + shift[2] * r]
        m = grid(P, close_u=True, cap1=True)
        return self.add(m, w, col, mat, slot)

    def hair(self, kind='short', col=N, slot=2):
        r, c = self.hr, self.hc; sx, sy, sz = self.hshape
        H = lambda m, w='head': self.add(m, w, col, 'hair', slot)
        if kind == 'bald':
            if LOD < 2: self.cap(col, 'hair', slot, 1.05, -0.2, -0.6, 0.1, scale=(1.02, 0.9, 1.0), shift=(0, -0.15, -0.12))
            return
        self.cap(col, 'hair', slot, 1.1 if kind != 'bob' else 1.13, 0.55 if kind == 'short' else 0.5, -0.55, 0.12 if kind == 'short' else -0.1, shift=(0, 0.04, -0.04))
        if kind == 'bob':
            R = [(0, c - 0.75 * r, -0.12 * r, sx * r * 1.12, sz * r * 1.0), (0, c - 0.3 * r, -0.1 * r, sx * r * 1.2, sz * r * 1.08), (0, c + 0.3 * r, -0.08 * r, sx * r * 1.12, sz * r * 1.05)]
            H(loft(R, L(10, 8, 5), False, False, None, 1.15, TAU - 2.3))
        if kind == 'long':
            R = [(0, self.y(0.55), -0.75 * r - 0.06 * self.u, 0.5 * r, 0.15 * r), (0, self.y(0.8), -0.8 * r - 0.05 * self.u, 0.85 * r, 0.25 * r), (0, c - 0.8 * r, -0.7 * r, 0.8 * r, 0.35 * r), (0, c - 0.1 * r, -0.5 * r, sx * r * 1.05, 0.62 * r), (0, c + 0.4 * r, -0.4 * r, sx * r, 0.62 * r)]
            H(loft(resample_rows(R, L(6, 4, 3)), L(10, 7, 5), True, False), lambda V: {'head': sstep(self.neck - 0.05, c - 0.5 * r, V[:, 1]), 'chest': 1 - sstep(self.neck - 0.05, c - 0.5 * r, V[:, 1])})
        if kind == 'bun': self.ball((0, c + 0.35 * r, -1.05 * r), 0.42 * r, 'head', col, 'hair', slot, L(8, 6, 4))
        if kind == 'braid' and LOD < 2:
            pts = [(0, c - 0.2 * r, -0.95 * r), (0, c - 1.2 * r, -1.0 * r), (0, self.y(0.5), -0.16 * self.u)]
            H(limb(pts, [0.25 * r, 0.22 * r, 0.1 * r], L(6, 4, 4)), lambda V: {'head': sstep(self.neck - 0.1, c - 0.5 * r, V[:, 1]), 'chest': 1 - sstep(self.neck - 0.1, c - 0.5 * r, V[:, 1])})

    def beard(self, ln=0.6, col=N, slot=2, wide=1.0):
        r, c = self.hr, self.hc; sx = self.hshape[0] * wide
        R = [(0, c - (1.15 + ln) * r, 0.78 * r, 0.1 * r * wide, 0.08 * r), (0, c - (1.08 + ln * 0.55) * r, 0.7 * r, sx * 0.55 * r, 0.32 * r), (0, c - 0.95 * r, 0.55 * r, sx * 0.85 * r, 0.5 * r),
             (0, c - 0.7 * r, 0.42 * r, sx * 0.97 * r, 0.6 * r), (0, c - 0.62 * r, 0.3 * r, sx * 0.98 * r, 0.62 * r)]
        m = loft(resample_rows(R, L(5, 4, 3)), L(10, 7, 5), True, False)
        # sideburns climb toward the ears
        up = sstep(c - 1.0 * r, c - 0.62 * r, m.v[:, 1]) * sstep(0.75 * r, 0.2 * r, m.v[:, 2]); m.v[:, 1] += up * 0.5 * r
        self.add(m, lambda V: {'jaw': 0.6 * sstep(c - 0.5 * r, c - 0.9 * r, V[:, 1]), 'head': 1 - 0.6 * sstep(c - 0.5 * r, c - 0.9 * r, V[:, 1])}, col, 'hair', slot)
        if LOD == 0: self.ball(self.hpt(0.14, -0.38, out=0.05), (0.17 * r, 0.055 * r, 0.07 * r), 'head', col, 'hair', slot, 6, 3, rot(0, 20, -15), both=True)

    def tache(self, col=N, slot=2):
        r = self.hr
        if LOD < 2: self.ball(self.hpt(0.13, -0.39, out=0.04), (0.16 * r, 0.05 * r, 0.06 * r), 'head', col, 'hair', slot, 6, 3, rot(0, 20, -12), both=True)

    def hat(self, kind, col=N, slot=5, mat='cloth'):
        r, c = self.hr, self.hc; y = c + r * 0.5; n = L(12, 8, 6); sx, sy, sz = self.hshape
        def T(prof, col=col, mat=mat, slot=slot, tilt=0, at=(0, 0, 0), rows=None):
            P = [(a * r, b * r) for a, b in prof]
            if LOD == 2 and len(P) > 4: P = [P[i] for i in np.unique(np.linspace(0, len(P) - 1, 4).round().astype(int))]
            return self.add(lathe(P, n, sx=0.95, sz=1.08).tf(rot(tilt, 0, 0), (at[0] * r, y + at[1] * r, at[2] * r)), 'head', col, mat, slot)
        if kind == 'straw':
            T([(0.8, -0.15), (2.1, -0.2), (2.1, -0.1), (1.0, 0.12), (0.9, 0.7), (0.5, 0.95), (0, 1.0)], '#b89a5c', 'straw', 0, -6)
        elif kind == 'witch':
            T([(0.8, -0.1), (2.0, -0.12), (2.0, -0.02), (1.0, 0.15), (0.95, 0.3)], col, mat, slot, -8)
            self.add(limb(spline(A([(0, y + 0.1 * r, 0), (0, y + 1.3 * r, -0.25 * r), (0.1 * r, y + 2.3 * r, -0.6 * r), (0.3 * r, y + 2.8 * r, -1.3 * r)]), L(6, 4, 3)), np.linspace(0.98, 0.04, L(6, 4, 3)) * r, n, (False, 0.5)), 'head', col, mat, slot)
            if LOD < 2: T([(1.0, 0.15), (1.0, 0.2), (0.93, 0.5), (0.88, 0.5)], N, 'cloth', 5, -8)
        elif kind == 'cap':
            k = L(7, 5, 3); P = spline(A([(0, y - 0.4 * r, -0.05 * r), (0, y + 0.5 * r, -0.1 * r), (0.1 * r, y + 1.3 * r, -0.4 * r), (0.35 * r, y + 1.7 * r, -1.1 * r)]), k)
            self.add(limb(P, np.interp(np.linspace(0, 1, k), [0, 0.3, 0.7, 1], [1.2, 1.08, 0.5, 0.08]) * r, n, (False, 0.5)), 'head', col, mat, slot)
            if LOD < 2: T([(1.1, -0.5), (1.26, -0.45), (1.26, -0.15), (1.12, -0.1)], hexc(col) * 0.8 if col == N else col, mat, slot)
        elif kind == 'beret':
            self.ball((0.15 * r, y + 0.35 * r, -0.05 * r), (1.35 * r, 0.42 * r, 1.35 * r), 'head', col, 'velvet', slot, n, L(6, 4, 3), rot(-8, 0, -10))
        elif kind == 'chaperon':
            T([(0.95, -0.2), (1.25, -0.1), (1.3, 0.25), (1.05, 0.45), (1.1, 0.8), (0.6, 1.05), (0, 1.0)], col, 'velvet', slot, -5)
            if LOD < 2: self.add(limb([(1.15 * r, y + 0.2 * r, -0.2 * r), (1.25 * r, c - 0.8 * r, -0.3 * r), (1.3 * r, self.y(0.75), -0.4 * r)], [0.25 * r, 0.3 * r, 0.3 * r], 5, flat=0.4), self.whead, col, 'velvet', slot)
        elif kind == 'feather':
            T([(0.95, -0.15), (1.55, -0.05), (1.55, 0.05), (1.02, 0.15), (0.9, 0.85), (0.5, 1.05), (0, 1.05)], col, 'velvet', slot, -8)
            if LOD < 2: self.add(limb(spline(A([(0.9 * r, y + 0.3 * r, 0.2 * r), (1.3 * r, y + 1.3 * r, -0.4 * r), (1.4 * r, y + 1.8 * r, -1.5 * r)]), L(5, 3, 3)), np.interp(np.linspace(0, 1, L(5, 3, 3)), [0, 0.5, 1], [0.08, 0.3, 0.05]) * r, 5, flat=0.4), 'head', '#ece6d8', 'feather')
        elif kind == 'hennin':
            self.cap('#e6dcc8', 'linen', 0, 1.08, 0.6, -0.6, 0.2)
            self.add(limb([(0, y - 0.1 * r, -0.25 * r), (0, y + 2.6 * r, -1.5 * r)], [0.85 * r, 0.06 * r], n, (False, 0.5)), 'head', col, 'velvet', slot)
        elif kind == 'hood':
            self.cap(col, mat, slot, 1.2, 0.7, -0.98, -0.75, shift=(0, 0.02, -0.2))
            self.cowl(col, mat, slot)
        elif kind == 'coif':
            self.cap('#e2dac6', 'linen', 0, 1.13, 0.55, -0.9, -0.55, shift=(0, 0.03, -0.08))
            if LOD < 2: self.ball((0, c + 0.1 * r, -1.0 * r), (0.5 * r, 0.5 * r, 0.4 * r), 'head', '#e2dac6', 'linen', 0, L(8, 6, 4))
        elif kind == 'kettle':
            T([(0.9, -0.2), (1.7, -0.35), (1.7, -0.25), (1.08, 0.05), (1.0, 0.55), (0.6, 0.95), (0, 1.05)], '#8a8c90', 'metal', 0)
        elif kind == 'flowers' and LOD < 2:
            k = L(9, 6, 0)
            for i in range(k):
                a = i / k * TAU; self.ball((math.sin(a) * sx * r * 1.05, y + 0.05 * r - 0.1 * r * math.cos(a), math.cos(a) * sz * r * 1.05), 0.2 * r, 'head', ['#f0e8e0', '#e07a98', '#f0c040', '#c8a0e0'][i % 4], 'plain', 0, 5, 3)
        elif kind == 'circlet' and LOD < 2:
            T([(0.98, 0.0), (1.08, 0.05), (1.04, 0.2), (0.95, 0.22)], '#d0a848', 'gold', 0, -10)
        elif kind == 'felt':
            T([(0.9, -0.15), (1.5, -0.2), (1.5, -0.1), (1.02, 0.1), (0.95, 0.75), (0.6, 1.0), (0, 1.0)], col, mat, slot, -6)

    def cowl(self, col=N, mat='cloth', slot=5, low=0.72):
        u = self.u; rx, rz, fr = self.at(low); sx_, sz_, _ = self.at(0.98)
        R = [(0, self.y(low + 0.06), 0, self.sw + 0.05 * u, rz + 0.045 * u, fr), (0, self.y(0.92), 0, self.sw + 0.05 * u, sz_ + 0.04 * u), (0, self.y(1.05), 0, sx_ + 0.02 * u, sz_ + 0.015 * u), (0, self.neck + 0.2 * self.hr, 0, self.hr * 0.62, self.hr * 0.62)]
        return self.add(loft(resample_rows(R, L(5, 4, 3)), L(12, 10, 6), False, False), lambda V: {'chest': np.ones(len(V))}, col, mat, slot)

    def collar(self, col=N, mat='linen', slot=7):
        if LOD == 2: return
        r = self.hr; rx, rz, _ = self.at(1.04)
        self.add(loft([(0, self.y(1.0), 0, rx * 1.25, rz * 1.3, 0.03 * self.u), (0, self.y(1.07), 0, rx * 1.05, rz * 1.12), (0, self.y(1.12), 0, r * 0.52, r * 0.52)], L(10, 8, 6), False, False), 'chest', col, mat, slot)

    def cape(self, col=N, mat='velvet', slot=5, to=0.35):
        u = self.u; _, rz, _ = self.at(0.8)
        R = [(0, to * self.k, -0.1 * u, 0.36 * u * self.w, 0.22 * u), (0, self.hip, -0.06 * u, 0.3 * u * self.w, rz + 0.1 * u), (0, self.y(0.8), -0.02 * u, self.sw + 0.07 * u, rz + 0.05 * u), (0, self.y(1.06), 0, 0.12 * u, 0.09 * u)]
        m = loft(resample_rows(R, L(6, 4, 3)), L(9, 6, 4), False, False, None, 1.75, TAU - 3.5)
        back = m.copy().flip()
        W = lambda V: {'chest': 0.4 + 0.6 * sstep(self.hip - 0.3, self.waist, V[:, 1]), 'hips': 0.6 - 0.6 * sstep(self.hip - 0.3, self.waist, V[:, 1])}
        self.add(m, W, col, mat, slot); self.add(back, W, hexc(col) * 0.6, mat, slot)

    def done(self):
        m = merge(self.parts)
        if LOD < 2:
            base = [p for p in self.parts if p['slot'][0] < 8]
            occ = merge(base); m2 = m.copy(); m2.a.pop('ao', None)
            occlude([m2], 0.25 * self.u, L(10, 6, 4), 0.8, 0.5, [occ])
            m.a['ao'] = np.minimum(m.get('ao', 1.0), m2['ao'])
        m.a['ao'] = m.get('ao', 1.0) * (0.78 + 0.22 * sstep(0, self.hip, m.v[:, 1]))
        return m

    def rig(self):
        J = {k: A(v) for k, v in self.J.items()}
        for k in list(J):
            if k.endswith('L'): J[k[:-1] + 'R'] = J[k] * [-1, 1, 1]
        rx, rz, fr = self.at(0.4)
        return {'j': [J[b].round(4).tolist() for b in BONES], 'hand': self.W.round(4).tolist(), 'h': self.h, 'hr': self.hr, 'girth': [rx, rz + fr], 'opts': self.opts}


# ------------------------------------------------------------------ bodies
def man(name='man', **kw):
    d = Doll(name, **{'h': 1.76, 'head': 1.12, **kw})
    d.trunk(); d.skirt(to=0.68, flare=0.195, f0=0.3, folds=0.03, amt=0.7); d.arms(); d.legs(); d.head(jaw=1.05, nose=1.1); d.belt()
    o = d.option
    o('hair'); d.hair('short'); o('bob'); d.hair('bob'); o('bald'); d.hair('bald')
    o('beard'); d.beard(0.5); o('tache'); d.tache()
    o('vest'); d.trunk(0.25, 1.0, 0.018 * d.u, N, 'leather', 5, arc=TAU - 0.6, a0=0.3)
    o('cowl'); d.cowl(); o('collar'); d.collar()
    o('hood'); d.hat('hood'); o('straw'); d.hat('straw'); o('felt'); d.hat('felt'); o('beret'); d.hat('beret'); o('chaperon'); d.hat('chaperon'); o('kettle'); d.hat('kettle')
    o('feather'); d.hat('feather'); o('cape'); d.cape()
    o('puff')
    d.puffs(0.075, 'velvet')
    o(None); return d


def woman(name='woman', **kw):
    d = Doll(name, **{'h': 1.66, 'head': 1.1, 'fem': True, **kw})
    d.trunk(-0.05, 1.1); d.skirt(to=0.05, flare=0.29, f0=0.36, hem=(N, 'cloth', 6), amt=0.95); d.arms(flare=0.012); d.legs(N, 'cloth', 4, high=0.4, thighs=False); d.head(shape=(0.82, 1.08, 0.96), nose=0.9)
    o = d.option
    o('long'); d.hair('long'); o('bun'); d.hair('bun'); o('braid'); d.hair('braid'); o('bob'); d.hair('bob')
    o('apron'); d.panel(N, 'linen', 7, 0.0, 0.85, 1.6, 0.012); d.trunk(0.36, 0.78, 0.012, N, 'linen', 7, arc=1.2, a0=-0.6)
    o('bodice'); d.trunk(0.3, 0.8, 0.014, N, 'cloth', 5)
    o('shawl'); d.cowl(N, 'knit', 5, 0.68)
    o('coif'); d.hat('coif'); o('hennin'); d.hat('hennin'); o('flowers'); d.hat('flowers'); o('circlet'); d.hat('circlet')
    o('witch'); d.hat('witch', N, 3); d.cape(N, 'cloth', 3, 0.15)
    o('puff'); d.puffs(0.065, 'silk')
    o('sash'); d.band(0.36, 0.04, N, 'silk', 6)
    o(None); return d


def knight():
    d = Doll('knight', h=1.85, w=1.12, head=1.1); S = '#a4a8ae'; M_ = '#7c8086'
    d.trunk(col=S, mat='metal', slot=0); d.arms(S, 'metal', 0, hand='#6e7076', hmat='metal', hslot=0, thick=1.1)
    d.ball(d.S + [0.01, 0.0, 0], (0.1, 0.085, 0.1), d.warm, S, 'metal', 0, L(8, 6, 4), both=True)
    d.legs(M_, 'mail', 0, S, 'metal', high=1.0, thick=1.1)
    d.skirt(M_, 'mail', 0, to=0.7, flare=0.21, folds=0, amt=0.7)
    r, c = d.hr, d.hc; d.hshape = (0.9, 1.1, 1.0)
    d.add(limb([(0, d.sh, 0), (0, c, 0)], [r * 0.7, r * 0.6], L(8, 6, 4), False), d.whead, M_, 'mail')
    d.add(lathe([(r * 0.85, c - r * 1.05), (r * 1.0, c - r * 0.6), (r * 1.05, c + r * 0.2), (r * 0.95, c + r * 0.8), (r * 0.55, c + r * 1.2), (0, c + r * 1.3)][::1 if LOD < 2 else 1], L(12, 8, 6), sz=1.12), 'head', S, 'metal')
    if LOD < 2: d.add(loft([(0, c + r * 0.05, 0.01, r * 1.07, r * 1.2), (0, c + r * 0.22, 0.01, r * 1.07, r * 1.2)], 6, False, False, None, -1.0, 2.0), 'head', '#141414', 'plain')
    d.belt()
    d.option('tabard'); d.trunk(0.0, 0.92, 0.018, N, 'cloth', 3); d.skirt(N, 'cloth', 3, to=0.55, flare=0.24, grow=0.015, folds=0.02, amt=0.75, hem=(N, 'cloth', 6)); d.band(0.25, 0.05, '#3a2a20', grow=0.035)
    d.option('plume'); d.ball((0, c + r * 1.45, -r * 0.3), (r * 0.22, r * 0.5, r * 1.0), 'head', N, 'feather', 5, L(8, 6, 4))
    d.option('cape'); d.cape(N, 'cloth', 4, 0.3)
    d.option('spear')
    # rides on the chest, upright through the right fist in its guard position
    p = A([-(d.S[0] + 0.25 * d.alen), d.S[1] - 0.5 * d.alen, 0.45 * d.alen])
    d.add(limb([p * [1, 0, 1] + [0, 0.02, 0], p + [0, 1.2, 0]], [0.018, 0.018], L(5, 4, 3), False), 'chest', '#6a4a30', 'wood')
    d.add(limb([p + [0, 1.2, 0], p + [0, 1.5, 0]], [0.04, 0.004], 4, (0.2, 0.2), 0.4), 'chest', S, 'metal')
    d.option(None); return d


def dwarf():
    d = Doll('dwarf', h=1.0, w=1.45, head=1.35, leg=0.68, belly=0.05, arm=1.05)
    d.trunk(); d.skirt(to=0.55, flare=0.3, f0=0.3, folds=0.02, amt=0.7); d.arms(thick=1.15); d.legs(thick=1.2); d.head(shape=(0.95, 1.05, 1.0), nose=1.9, jaw=1.1); d.belt(f=0.2)
    d.hair('short'); d.beard(1.3, wide=1.1)
    d.option('cap'); d.hat('cap'); d.option('vest'); d.trunk(0.22, 1.0, 0.016, N, 'leather', 6, arc=TAU - 0.6, a0=0.3); d.option(None)
    return d


def pig():
    P = '#dca09a'; d = Doll('pig', h=1.0, w=1.6, head=1.6, leg=0.62, belly=0.12, skin=P, arm=1.0)
    d.trunk(col=P, mat='skin', slot=0); d.arms(P, 'skin', 0, hand='#8a5a58', hmat='horn', hslot=0, thick=1.2); d.legs(P, 'skin', 0, '#5a4040', 'horn', high=0.3, thick=1.3)
    r, c = d.hr, d.hc; d.head(shape=(1.0, 0.95, 1.0), face=False, jaw=1.15)
    d.add(sweep(A([(0, c - 0.1 * r, 0.8 * r), (0, c - 0.08 * r, 1.3 * r)]), [0.36 * r, 0.32 * r], L(10, 7, 5), caps=(False, 0.1)), 'head', '#e09090', 'skin')
    for s in (1, -1):
        if LOD < 2:
            d.dot((s * 0.12 * r, c - 0.08 * r, 1.34 * r), 0.06 * r, 0.09 * r, 'head', '#5a3030')
            d.dot(d.hpt(s * 0.42, 0.3, out=0.03), 0.09 * r, 0.11 * r, 'head', DARK, unit([s * 0.5, 0.2, 1]))
        d.add(limb([(s * 0.55 * r, c + 0.65 * r, 0), (s * 0.85 * r, c + 1.2 * r, 0.25 * r)], [0.3 * r, 0.04 * r], L(6, 4, 3), (False, 0.5), 0.5), 'head', P, 'skin')
    d.option('vest'); d.trunk(0.1, 1.0, 0.015, N, 'cloth', 3, arc=TAU - 0.7, a0=0.35)
    d.option('hat'); d.hat('felt', N, 5)
    d.option('cap'); d.ball((0, c + 0.85 * r, 0), (0.6 * r, 0.25 * r, 0.6 * r), 'head', '#e8e8e8', 'cloth', 0, L(8, 6, 4))
    d.option(None); return d


def bear():
    B = '#6e4c32'; d = Doll('bear', h=1.6, w=1.5, head=1.45, leg=0.78, belly=0.1, skin=B, skinmat='fur')
    d.trunk(col=B, mat='fur', slot=0); d.arms(B, 'fur', 0, thick=1.35); d.legs(B, 'fur', 0, B, 'fur', high=0.5, thick=1.4)
    r, c = d.hr, d.hc; d.head(shape=(1.02, 0.98, 1.0), face=False, jaw=1.1)
    d.ball((0, c - 0.25 * r, 0.95 * r), (0.45 * r, 0.36 * r, 0.45 * r), d.wjaw, '#b09070', 'fur')
    d.ball((0, c - 0.1 * r, 1.38 * r), (0.17 * r, 0.12 * r, 0.1 * r), 'head', '#181210', 'gloss', 0, L(6, 5, 4), 3)
    for s in (1, -1):
        d.ball((s * 0.7 * r, c + 0.8 * r, -0.05 * r), (0.3 * r, 0.3 * r, 0.15 * r), 'head', B, 'fur', 0, L(8, 6, 4), L(5, 4, 3))
        if LOD < 2: d.dot(d.hpt(s * 0.4, 0.25, out=0.03), 0.09 * r, 0.1 * r, 'head', '#140e0a', unit([s * 0.5, 0.2, 1]))
    d.option('vest'); d.trunk(0.15, 1.0, 0.02, N, 'cloth', 3, arc=TAU - 0.8, a0=0.4)
    d.option('dress'); d.trunk(0.0, 0.9, 0.02, N, 'cloth', 3); d.skirt(N, 'cloth', 3, to=0.4, flare=0.36, grow=0.025, amt=0.75); d.panel(N, 'linen', 7, 0.0, 0.85, 1.4, amt=0.75)
    d.option(None); return d


BODIES = {'man': man, 'stout': lambda: man('stout', h=1.7, w=1.35, belly=0.09, head=1.18), 'woman': woman, 'knight': knight, 'dwarf': dwarf, 'pig': pig, 'bear': bear}


def build():
    global LOD
    M = Model('crowd'); M.bits = 14
    for b in BONES: M.bone(b, (0, 0, 0), None)
    M.meta['bodies'] = {}
    for name, fn in BODIES.items():
        for LOD in range(3):
            d = fn(); m = d.done()
            if LOD == 0: M.meta['bodies'][name] = d.rig()
            M.add(m, 'body', f'{name}{LOD}', lods=())
    M.meta['classes'] = {'cloth': {'scale': 6}, 'metal': {'rough': 0.4}, 'skin': {'rough': 0.55}}
    M.save(out_file('folk', 'crowd') + '.glb')


if __name__ == '__main__': build()
