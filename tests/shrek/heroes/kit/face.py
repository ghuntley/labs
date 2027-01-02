"""The shared expression library. Each shape is built from the head's feature coordinates and landmarks,
so the same names mean the same thing on every face. heroes/shared/face.js mixes them into FACES and VISEMES."""
import math, numpy as np
from sdf import *
from geo import *
from head import Head, Eye, Mouth, rotv

PAIRED = ['blink', 'wide', 'squint', 'browUp', 'browDown', 'browIn', 'cheek', 'sneer', 'smile', 'frown', 'upperUp']
SINGLE = ['lookUp', 'lookDown', 'lookL', 'lookR', 'jawOpen', 'jawFwd', 'stretch', 'pucker', 'funnel', 'press', 'lowerDown',
          'roll', 'mouthL', 'mouthR', 'chinUp', 'puff', 'tongueUp', 'tongueOut', 'browKnit']
SHAPES = [p + s for p in PAIRED for s in 'LR'] + SINGLE
# Reduced set for background characters; the runtime folds missing shapes onto these.
LITE = ['blinkL', 'blinkR', 'wideL', 'wideR', 'browUpL', 'browUpR', 'browDownL', 'browDownR', 'browInL', 'browInR',
        'smileL', 'smileR', 'frownL', 'frownR', 'jawOpen', 'stretch', 'pucker', 'funnel', 'press', 'lookUp', 'lookDown']


def gauss(V, c, r):
    d = (V - A(c)) / np.asarray(r, float)
    return np.exp(-(d * d).sum(1))


class Face:
    """Builds shapes on a Head and collects the parts that ride on it (teeth, tongue, lashes, brows)."""

    def __init__(self, H, gain=None, amp=1.0, lite=False):
        self.H = H; m = H.skin; self.m = m
        self.gain = gain or {}; self.amp = amp; self.lite = lite
        self.parts = []          # (mesh, kind)
        self.custom = {}
        V = m.v; self.V = V
        self.feat, self.ft, self.fa, self.fu, self.lr = (m[k] for k in ('feat', 'ft', 'fa', 'fu', 'lr'))
        self.N = H.normals()
        # mirrored coordinates: everything computed on the left
        self.Vm = V * [1, 1, 1]; self.Vm[:, 0] = np.abs(V[:, 0])
        self.Nm = self.N.copy(); self.Nm[V[:, 0] < 0, 0] *= -1
        E, M = H.eye, H.mouth
        self.u = M.kw.get('unit', H.mw)     # mouth unit: half width (or a set amplitude for long snouts)
        self.long = 'unit' in M.kw
        self.e = E.r                        # eye unit
        self.inner = (self.feat == 2) & (self.ft < 0)
        self.outer = self.ft >= 0
        self.iseye = self.feat == 1; self.ismouth = self.feat == 2
        # how strongly a vertex belongs to the lips
        self.lipness = np.where(self.ismouth, np.where(self.ft >= 0, 1 - sstep(0.8, 2.0, self.ft), 1 - sstep(0.35, 0.75, -self.ft)), 0)
        self.uplip = np.clip(self.fu, 0, 1) * self.ismouth; self.lolip = np.clip(-self.fu, 0, 1) * self.ismouth
        # local frame along the seam
        ai = np.clip((self.fa * H.nm).round().astype(int), 0, H.nm)
        sn = H.sc.n(H.seam3, H.size * 0.02); sn[0, 0] = 0; sn = unit(sn)
        self.sn = sn
        self.out = sn[ai]                                   # outward from the lips
        tg = unit(np.gradient(H.seam3, axis=0)); self.tg = tg[ai]
        self.upv = H.mup
        # upper/lower membership for the whole face
        self.lower = sstep(-0.15 * self.u, 0.15 * self.u, H.du - H.dl)
        self.lower = np.where(self.ismouth & (self.ft < 1.2), 0.5 - 0.5 * self.fu, self.lower)
        self.dm = np.where(self.inner, 0, np.minimum(H.du, H.dl))
        self.keep = H.rimfade * np.where(self.iseye, sstep(0.3, 1.0, self.ft), 1.0)
        self.keep = np.where(self.inner, 1 - sstep(0.4, 0.9, -self.ft), self.keep)
        # eye angles
        self.yaw, self.pitch = E.angles(self.Vm)

    def g(self, name): return self.gain.get(name, 1.0) * self.amp

    # ------------------------------------------------------------ helpers
    def sided(self, D, side):
        """D computed in mirrored space -> delta for one side (1 left, -1 right, 0 both)."""
        D = D.copy()
        if side == 0:
            D[self.V[:, 0] < 0, 0] *= -1; D[self.lr == 0, 0] = 0; return D
        w = sstep(-0.25 * self.u, 0.25 * self.u, self.V[:, 0] * side)
        D *= w[:, None]
        if side < 0: D[:, 0] *= -1
        return D

    def strict(self, D, side):
        D = D.copy(); D[self.lr != side] = 0
        if side < 0: D[:, 0] *= -1
        return D

    def soft(self, D, it=3):
        pin = (self.ismouth & (self.ft < 0.7)) | (self.iseye & (self.ft < 0.3))
        return smooth(D, self.H.adj, it, 0.5, pin * 0.8)

    def field(self, c, r, vec, mask=None):
        w = gauss(self.Vm, c, r) * self.keep
        if mask is not None: w = w * mask
        return w[:, None] * A(vec)

    def lids(self, dtop, dbot, spread=1.0, push=0.0):
        """Move lid edges by pitch offsets (functions of u or scalars); returns mirrored-space delta."""
        E = self.H.eye; idx = np.where(self.iseye)[0]
        u = self.fa[idx]; up = self.fu[idx] > 0; t = self.ft[idx]
        f = lambda d: d(u) if callable(d) else d * np.sin(np.pi * (u + 1) / 2) ** 0.7
        dp = np.where(up, f(dtop), f(dbot))
        fall = np.where(t <= 0, 1.0, (1 - sstep(0.0, spread, t)) ** 1.3)
        q = self.Vm[idx] - E.c; r = np.linalg.norm(q, axis=1)
        yaw, pitch = self.yaw[idx], self.pitch[idx]
        r2 = r + np.where(up, push, 0) * E.r * fall
        nq = E.dir(yaw, pitch + dp * fall) * r2[:, None]
        D = np.zeros_like(self.V); D[idx] = nq - q
        return D

    def lid_to(self, target):
        E = self.H.eye
        ov = lambda u: 0.05 * np.sin(np.pi * (u + 1) / 2) ** 0.5
        return self.lids(lambda u: target(u) - ov(u) - E.lidline(u, True), lambda u: target(u) + ov(u) * 0.5 - E.lidline(u, False), push=0.03)

    def jaw(self, ang, shift=(0, 0, 0)):
        M = self.H.mouth; q = self.V - M.hinge
        ax = A([1, 0, 0])
        # positive angle opens: rotate the forward axis downward
        sgn = 1 if np.cross(ax, self.H.jax)[1] < 0 else -1
        nq = rotv(q, ax, sgn * ang * self.H.jw)
        return nq - q + self.H.jw[:, None] * A(shift)

    def corner(self, vec, r=1.0, along=0.0):
        """Pull the mouth corner, carrying the lips and nearby cheek."""
        c = self.H.lm['corner']; u = self.u
        w = gauss(self.Vm, c, np.array([0.7, 0.62, 0.9]) * u * r)
        if self.long: along = 0.45 + along * 0.5
        wl = sstep(along, 1.0, np.clip(self.fa, 0, 1)) ** 1.2
        w = np.where(self.ismouth, mix(w, wl, self.lipness), w)
        w = w * self.keep
        return w[:, None] * A(vec)

    def lipmove(self, upper, lower, prof=None):
        """Per-lip displacement in the lip frame: (along, up, out) scaled by profile over `along`."""
        a = np.clip(self.fa, 0, 1); prof = (1 - a ** 2) if prof is None else prof(a)
        D = np.zeros_like(self.V)
        for w, (x, y, z) in ((self.uplip, upper), (self.lolip, lower)):
            d = self.tg * x + self.upv * y + self.out * z
            D += d * (w * prof * self.lipness)[:, None]
        return D

    # ------------------------------------------------------------ the library
    def build(self, only=None):
        H, E, M, lm = self.H, self.H.eye, self.H.mouth, self.H.lm
        u, e = self.u, self.e; up = self.upv; X = A([1, 0, 0])
        fwd = -H.inward; fwd = unit(fwd * [0, 0.5, 1]) if abs(fwd[2]) > 0.3 else A([0, 0, 1])
        EX, EY, EZ = E.F[:, 0], E.F[:, 1], E.F[:, 2]
        K = {}
        want = set(only or (LITE if self.lite else SHAPES))
        def put(name, D, sm=3):
            if name in want: K[name] = self.soft(D, sm) if sm else D
        def pair(name, fn, sm=3, strict=False):
            if name + 'L' not in want: return
            D = fn(self.g(name))
            for s, sd in (('L', 1), ('R', -1)):
                put(name + s, self.strict(D, sd) if strict else self.sided(D, sd), sm)

        # ---- lids
        pair('blink', lambda g: self.lid_to(lambda u: E.mid(u) + E.close * E.bot / 0.42 * np.sin(np.pi * (u + 1) / 2)), 0, True)
        pair('wide', lambda g: self.lids(0.28 * g * E.kw.get('wide', 1), -0.10 * g), 0, True)
        pair('squint', lambda g: self.lids(-0.10 * g, 0.26 * g * E.bot / 0.42), 0, True)
        put('lookUp', self.sided(self.lids(0.22, 0.10), 0), 0)
        put('lookDown', self.sided(self.lids(-0.36 * max(E.top, 0.4) / 0.55, -0.12), 0), 0)
        def lookside(s):
            idx = np.where(self.iseye)[0]; D = np.zeros_like(self.V)
            ax = np.where(self.lr[idx, None] > 0, EY, EY * [-1, 1, 1]); c = np.where(self.lr[idx, None] > 0, E.c, E.c * [-1, 1, 1])
            q = self.V[idx] - c; fall = np.where(self.ft[idx] <= 0, 1, 1 - sstep(0, 0.8, self.ft[idx]))
            for sd in (1, -1):
                k = self.lr[idx] == sd
                D[idx[k]] = rotv(q[k], ax[k][0], 0.10 * s * fall[k]) - q[k]
            return D
        if 'lookL' in want: put('lookL', lookside(1), 0); put('lookR', lookside(-1), 0)

        # ---- brows
        bi, bm, bo = lm['brow_in'], lm['brow_mid'], lm['brow_out']
        br = lm.get('brow_r', 1.0) * e
        bmask = np.where(self.iseye, sstep(0.1, 0.9, self.ft), 1.0) * (self.Vm[:, 1] > E.c[1] - e * 1.5)
        def bfield(c, r, v): return (gauss(self.Vm, c, np.asarray(r) * br) * bmask * H.rimfade)[:, None] * A(v)
        R3 = (1.5, 1.3, 1.8)
        pair('browUp', lambda g: (bfield(bm, (2.0, 1.5, 2.0), EY * 0.75 * e) + bfield(bo, R3, EY * 0.35 * e) + bfield(bi, R3, EY * 0.2 * e)) * g + self.lids(0.06 * g, 0), 2)
        pair('browDown', lambda g: (bfield(bi, (1.5, 1.3, 1.8), (-EY * 0.7 - EX * 0.35 + EZ * 0.15) * e) + bfield(bm, R3, (-EY * 0.5 + EZ * 0.12 - EX * 0.1) * e) + bfield(bo, R3, -EY * 0.15 * e)) * g + self.lids(lambda q: -0.16 * g * np.sin(np.pi * (q + 1) / 2) * (1.2 - 0.6 * (q + 1) / 2), 0.05 * g), 2)
        pair('browIn', lambda g: (bfield(bi, (1.4, 1.4, 1.8), (EY * 0.85 - EX * 0.15) * e) + bfield(bm, R3, EY * 0.3 * e) + bfield(bo, R3, -EY * 0.2 * e)) * g + self.lids(lambda q: 0.12 * g * np.sin(np.pi * (q + 1) / 2) * (0.6 - 1.4 * q) , 0), 2)
        if 'browKnit' in want: put('browKnit', self.sided(bfield(bi, R3, (-EX * 0.4 - EY * 0.15) * e) * self.g('browKnit'), 0))

        # ---- cheeks and nose
        ck = lm['cheek']; cr = lm.get('cheek_r', 1.0) * max(e * 1.8, u * 0.6)
        notlip = 1 - 0.8 * self.lipness
        pair('cheek', lambda g: self.field(ck, (cr, cr * 0.9, cr * 1.3), (up * 0.22 + fwd * 0.10 + X * 0.05) * cr * g, notlip) + self.lids(0, 0.16 * g * E.bot / 0.42), 2)
        ala, nose = lm['ala'], lm['nose']; nr = lm.get('nose_r', 1.0) * max(e * 1.3, u * 0.4)
        pair('sneer', lambda g: (self.field(ala, (nr, nr * 1.2, nr * 1.4), (up * 0.28 + X * 0.08 - fwd * 0.03) * nr, notlip) + self.field(mix(ala, bi, 0.5), nr, up * 0.12 * nr)
                                 + self.lipmove((0, 0.10 * u, 0.02 * u), (0, 0, 0), lambda a: np.exp(-((a - 0.4) / 0.3) ** 2))) * g, 2)

        # ---- mouth corners
        cs = self.sn[-1]; ct = unit(H.seam3[-1] - H.seam3[-3])
        out_c = unit(ct * 0.7 + X * 0.5) if not self.long else unit(ct * 0.5 + X * 0.8)
        pair('smile', lambda g: (self.corner((up * 0.27 + out_c * 0.17 - cs * 0.10) * u, 1.15, 0.2)
                                 + self.field(ck, cr * 1.1, (up * 0.16 + fwd * 0.08 + X * 0.04) * cr, notlip)
                                 + self.lipmove((0, 0.025 * u, -0.02 * u), (0, 0.0, -0.02 * u))) * g)
        pair('frown', lambda g: (self.corner((-up * 0.30 + out_c * 0.04) * u, 0.85, 0.25)) * g)
        pair('upperUp', lambda g: (self.lipmove((0.02 * u, 0.20 * u, 0.05 * u), (0, 0, 0), lambda a: (1 - a ** 3) * (0.6 + 0.4 * np.sin(np.pi * np.minimum(a * 1.3, 1))))
                                   + self.field(ala - up * nr * 0.5, nr, up * 0.12 * nr, notlip)) * g, 2)

        # ---- jaw and whole mouth
        if 'jawOpen' in want:
            D = self.jaw(M.open * self.g('jawOpen'))
            D += self.sided(self.corner(-out_c * 0.14 * u - up * 0.03 * u, 0.8, 0.3) + self.lipmove((0, 0.06 * u, 0), (0, -0.04 * u, -0.02 * u)), 0)
            put('jawOpen', D, 2)
        if 'jawFwd' in want: put('jawFwd', self.jaw(0.02, fwd * 0.12 * u), 0)
        B = lambda D: self.sided(D, 0)
        if 'stretch' in want:
            g = self.g('stretch')
            put('stretch', B(self.corner((out_c * 0.30 - up * 0.08 - cs * 0.08) * u, 0.9, 0.15) + self.lipmove((0.05 * u, 0.07 * u, -0.04 * u), (0.05 * u, -0.09 * u, -0.04 * u), lambda a: 1 - a ** 4)) * g)
        def narrow(k, push, openu=0.0, openl=0.0):
            # gather the lips toward the centre line and push them forward
            c0 = lm['mouth']; rel = self.Vm - c0
            w = np.maximum(self.lipness, gauss(self.Vm, c0 + X * u * 0.4, np.array([1.5, 0.9, 1.3]) * u) * 0.9) * self.keep
            w = np.where(self.inner, self.lipness, w)
            across = np.outer(rel @ X, X) * k
            back = (rel - np.outer(rel @ up, up) - np.outer(rel @ X, X))
            if self.long:
                w = w * (1 - sstep(0.2, 0.7, np.clip(self.fa, 0, 1))) * sstep(u * 2.5, u * 0.5, np.linalg.norm(rel, axis=1))
                back = back * 0.3
            D = (-across - back * k * 0.6 + fwd * push * u * (1 - 0.3 * np.clip(rel @ X / u, 0, 1))[:, None]) * w[:, None]
            return D + self.lipmove((0, openu * u, 0.02 * u), (0, -openl * u, 0.02 * u), lambda a: np.clip(1 - a ** 1.6, 0, 1))
        if 'pucker' in want: g = self.g('pucker'); put('pucker', B(narrow(0.42 * g, 0.26 * g, 0.02, 0.02)))
        if 'funnel' in want: g = self.g('funnel'); put('funnel', B(narrow(0.36 * g, 0.18 * g, 0.13 * g, 0.13 * g)))
        if 'press' in want:
            g = self.g('press')
            put('press', B(self.lipmove((0, -0.035 * u, -0.07 * u), (0, 0.04 * u, -0.07 * u), lambda a: 1 - a ** 4) + self.corner(out_c * 0.05 * u, 0.6, 0.5)) * g, 1)
        if 'lowerDown' in want: put('lowerDown', B(self.lipmove((0, 0, 0), (0, -0.17 * u, 0.05 * u), lambda a: 1 - a ** 3)) * self.g('lowerDown'), 2)
        if 'roll' in want: put('roll', B(self.lipmove((0, 0.06 * u, 0.02 * u), (0, 0.07 * u, -0.16 * u), lambda a: 1 - a ** 3)) * self.g('roll'), 1)
        if 'mouthL' in want:
            w = np.maximum(self.lipness, gauss(self.Vm, lm['mouth'], np.array([1.8, 1.0, 1.4]) * u)) * self.keep
            w = np.where(self.inner, self.lipness, w) + H.jw * 0.25 * (~self.inner)
            D = np.clip(w, 0, 1)[:, None] * X * 0.28 * u * self.g('mouthL'); put('mouthL', D); put('mouthR', -D)
        if 'chinUp' in want:
            g = self.g('chinUp')
            put('chinUp', B(self.field(lm['chin'], np.array([0.9, 0.6, 1.0]) * u, up * 0.10 * u) + self.lipmove((0, 0.06 * u, 0.02 * u), (0, 0.10 * u, 0.10 * u), lambda a: 1 - a ** 2)) * g)
        if 'puff' in want:
            c = mix(ck, lm['corner'], 0.5)
            w = gauss(self.Vm, c + X * 0.2 * u - fwd * 0.2 * u, cr * 1.3) * self.keep * (1 - self.lipness)
            put('puff', B(self.Nm * (w * 0.35 * cr * self.g('puff'))[:, None]), 4)

        for k, fn in self.custom.items():
            K[k] = fn(self, K)
        self.K = K
        for k, D in K.items(): self.m.k[k] = D
        return K

    # ------------------------------------------------------------ attachments
    def follow(self, part, k=4, rigid=False, scale=1.0, only=None, src=None):
        """Give a part the skin's motion at its nearest skin vertices."""
        m = self.m; sel = np.where(self.outer if src is None else src)[0]
        tree = cKDTree(m.v[sel])
        P = part.v if not rigid else part.v.mean(0)[None]
        d, i = tree.query(P, k=k); w = 1 / (d + self.H.size * 0.004); w /= w.sum(1, keepdims=True); i = sel[i]
        for name, D in self.K.items():
            if only and not any(name.startswith(o) for o in only): continue
            dd = (D[i] * w[..., None]).sum(1) * scale
            if rigid: dd = np.repeat(dd, len(part.v), 0)
            if np.abs(dd).max() > 1e-6: part.k[name] = part.k.get(name, 0) + dd
        for b, x in m.w.items():
            ww = (x[i] * w).sum(1); part.w[b] = np.repeat(ww, len(part.v)) if rigid else ww
        self.parts.append(part); return part

    def ride(self, part, jaw=0.0, bone='head'):
        """Rigid part that follows the jaw by a fixed share."""
        M = self.H.mouth; ax = A([1, 0, 0]); sgn = 1 if np.cross(ax, self.H.jax)[1] < 0 else -1
        jw = np.broadcast_to(np.asarray(jaw, float), len(part.v))
        if jw.max() > 0:
            if 'jawOpen' in self.K:
                q = part.v - M.hinge; part.k['jawOpen'] = rotv(q, ax, sgn * M.open * self.g('jawOpen') * jw) - q
            if 'jawFwd' in self.K:
                fwd = unit(-self.H.inward * [0, 0.5, 1]); part.k['jawFwd'] = jw[:, None] * fwd * 0.12 * self.u
            if 'mouthL' in self.K:
                part.k['mouthL'] = jw[:, None] * A([1, 0, 0]) * 0.07 * self.u; part.k['mouthR'] = -part.k['mouthL']
        part.bind(bone); self.parts.append(part); return part

    def mesh(self):
        self.m.a['n'] = self.H.normals()
        return join([self.m] + self.parts)
