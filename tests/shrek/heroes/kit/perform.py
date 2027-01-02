"""Expression shapes for a sculpted head (mask.Mask).

Mouth shapes are drawn on the lips themselves, as the outline the opening should take, and carried smoothly into
the surrounding skin. Lids swing over the eyeballs. Names are those heroes/shared/expressions.js mixes."""
import math, numpy as np
from scipy import sparse
from scipy.sparse.linalg import splu
from mask import *


class Carry:
    """Spreads values pinned on some vertices over the rest of the mesh."""
    def __init__(self, M, fixed):
        L = (sparse.diags(np.asarray(M.sum(1)).ravel()) - M).tocsr()
        self.fixed = np.asarray(fixed, bool); self.free = ~self.fixed
        self.lu = splu((L[self.free][:, self.free] + sparse.eye(int(self.free.sum())) * 1e-9).tocsc())
        self.B = L[self.free][:, self.fixed]

    def __call__(self, val):
        val = np.array(val, float); val[self.free] = self.lu.solve(np.asarray(-self.B @ val[self.fixed])).reshape(val[self.free].shape)
        return val


class Performer:
    def __init__(self, H, amp=1.0, gain=None, **o):
        self.H, self.o, self.amp, self.gain = H, o, amp, gain or {}
        m = self.m = H.m; a = self.a = m.a; V = self.V = m.v
        E, M, J = H.E, H.M, H.J
        self.U = U = M['w']; self.ec = A(E['c']); self.er = E['r']; self.mc = H.mc; self.c = H.corner
        self.fs = fs = float(np.linalg.norm((self.ec - self.mc)[1:]) + 0.3 * self.ec[0]) if 'fs' not in o else o['fs']
        self.isM, self.isE = a['feat'] == 1, a['feat'] == 2
        self.bag = a['bag']; self.ms, self.sd = a['ms'], a['mside']; self.am = np.abs(self.ms)
        self.Vm = V.copy(); self.Vm[:, 0] = np.abs(V[:, 0]); self.sx = np.where(V[:, 0] < 0, -1., 1.)
        self.sideL = sstep(-0.3 * U, 0.3 * U, V[:, 0])
        self.lipv = self.isM & (a['mo'] == 0) & (self.bag <= 1)
        self.deep = 1 - sstep(1, 3.5, self.bag)
        self.nolid = np.where(self.isE, sstep(0.9, 1.9, a['ek']), 1.0)
        self.K = {}
        self._jaw()
        self._fields()
        self._make()
        self._lids()
        for k, f in o.get('custom', {}).items(): self.K[k] = f(self)

    def g(self, k, d=1.0): return self.gain.get(k, d) * self.amp

    # ------------------------------------------------------------ jaw
    def _jaw(self):
        H, J, V, a = self.H, self.H.J, self.V, self.a; fs, U = self.fs, self.U
        hinge = self.hinge = A(J['hinge'])
        q = V * [0, 1, 1]; cq = self.c * [0, 1, 1]
        td = unit(hinge - cq); nr = unit(np.cross(X_, td)); nr = nr if nr[1] > 0 else -nr
        h = (q - cq) @ nr; al = (q - cq) @ td; Lc = np.linalg.norm(hinge - cq); self.hgt = h
        band = J['band'] * fs
        up = (~self.isM) & ((h > band * np.clip(0.5 + al / Lc, 0.5, 1.3)) | (al > Lc * 1.05) | self.isE)
        lo = (~self.isM) & (h < -band * J.get('lowband', 0.6)) & (al < Lc * 0.75)
        nf = np.zeros(len(V), bool)
        if J['neck'] is not None:
            nd = (V - A(J['neck'][0])) @ unit(J['neck'][1]); lo &= nd > J['neck_w']; nf = (~self.isM) & (nd < 0)
        nf[H.bottom] = True
        far = up | nf | lo; val = (lo & ~up & ~nf).astype(float)
        self.jfar, self.jval = far, val
        core = self.isM & ((a['mo'] < 0.25) | (self.bag > 0))
        self.jcore = core
        self.jcarry = Carry(H.adj, far | core)
        self.jaw = self.jaw_w(J['corner'], J.get('lens', 2.4))
        a['jaw'] = self.jaw
        self.arm = self.mc[2] - hinge[2]

    def jaw_w(self, corner, lens=2.4, sq=0.8):
        """Share of the jaw's swing. `corner` is how far the corners travel; a higher `lens` squares the opening."""
        prof = np.maximum(1 - self.am ** lens, 0) ** sq
        w = np.where(self.sd < 0, mix(corner, 1.0, prof), np.where(self.sd > 0, mix(corner, 0.0, np.maximum(1 - self.am ** (lens * 0.85), 0) ** min(0.7, sq)), corner))
        w = np.where(self.bag > 0, mix(w, np.where(self.sd != 0, (self.sd < 0) * 1.0, 0.5), sstep(1, 3, self.bag)), w)
        w = np.clip(self.jcarry(np.where(self.jcore, w, self.jval)), 0, 1)
        # the chin and jaw travel as one mass
        firm = np.where(self.jcore | (self.bag > 0), 0, sstep(0.0, -0.5 * self.fs, self.hgt))
        return mix(w, np.maximum(w, sstep(0.15, 0.75, w)), firm * 0.8)

    def swung(self, P, drop, w=1.0):
        """Move points with the jaw so the lower lip falls by `drop`."""
        J = self.H.J; sl = J['slide']
        ang = (1 - sl) * drop / self.arm
        w = np.broadcast_to(np.asarray(w, float), len(P))
        return swing_x(P, self.hinge, ang * w) - P + np.outer(w, [0, -sl * drop, J['fwd'] * drop])

    # ------------------------------------------------------------ fields
    def _fields(self):
        H, V, a, U, fs = self.H, self.V, self.a, self.U, self.fs
        # lower-lip membership, sharp at the lips
        self.low = np.where(self.isM & (self.sd != 0) & (a['mo'] < 0.6), (self.sd < 0) * 1.0, sstep(0.35, 0.65, self.jaw))
        self.low = np.where(self.lipv | (self.bag > 0), self.low, smooth(self.low, H.adj, 3, 0.5))
        # how far a lip-driven motion reaches
        reach = self.o.get('reach', 1.0)
        q = (V - (self.mc + [0, 0, -U * 0.3])) / (A([1.9, 1.25, 1.8]) * U * reach)
        q[:, 1] *= np.where(q[:, 1] > 0, 1.15, 0.9)
        d = np.linalg.norm(q, axis=1)
        far = ((d > 1) & ~self.isM) | self.isE | (self.bag >= 4); far[H.bottom] = True
        self.lfar = far
        self.lcarry = Carry(H.adj, far | self.lipv)
        # harmonic falloff is steep beside the lips; lift the middle of the range so flesh follows
        one = self.lcarry(self.lipv.astype(float)); self.lift = np.where(self.lipv | far, 1.0, np.maximum(one, 1e-3) ** (self.o.get('follow', 0.6) - 1))[:, None]
        self.rel = V - self.mc
        self.ax = self.Vm[:, 0] / U
        self.ay = (V[:, 1] - H.line_y(np.clip(self.ax, 0, 1))) / U
        self.frontm = sstep(self.c[2] - 2.2 * U, self.c[2] - 0.8 * U, V[:, 2])
        self.still = np.ones(len(V))
        # fade everything out toward the open edge of the neck
        e = np.unique(edges_of(self.m.f), axis=0); w = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) + 1e-9
        G = sparse.coo_matrix((w, (e[:, 0], e[:, 1])), (len(V), len(V)))
        self.still = sstep(0, fs * self.o.get('rim', 0.5), dijkstra(G, False, H.bottom, min_only=True))
        self.still = np.where(self.bag > 0, 1.0, self.still)

    def lips(self, fn):
        """fn(s, side, a) -> (n,3) displacement of the lip vertices in mirrored space (x outward). Returns full deltas."""
        D = np.zeros_like(self.V); i = self.lipv
        d = np.array(fn(self.ms[i], self.sd[i], self.am[i]), float) * np.ones((i.sum(), 3))
        d[:, 0] *= np.sign(self.ms[i]); D[i] = d
        return self.lcarry(D) * self.lift

    def lips_raw(self, fn):
        D = np.zeros_like(self.V); i = self.lipv
        D[i] = np.array(fn(self.ms[i], self.sd[i], self.am[i]), float); return self.lcarry(D) * self.lift

    def f(self, c, r, v, mask=1.0):
        """Mirrored push of the skin round c."""
        w = fall(self.Vm, c, r) * mask * self.deep
        D = np.outer(w, v); D[:, 0] *= self.sx; return D

    def add(self, name, D, pair=False, k=1.0):
        D = D * (k * self.still)[:, None]
        if pair:
            for s, w in (('L', self.sideL), ('R', 1 - self.sideL)): self.K[name + s] = self.K.get(name + s, 0) + D * w[:, None]
        else: self.K[name] = self.K.get(name, 0) + D

    def lm(self, k, dflt):
        return self.H.lm[k] if k in self.H.lm else self.H.front(*dflt)

    # ------------------------------------------------------------ shapes
    def _make(self):
        H, V, a, U, fs, er, J, M = self.H, self.V, self.a, self.U, self.fs, self.er, self.H.J, self.H.M
        g, o = self.g, self.o
        cheek = self.cheek = self.lm('cheek', (self.ec[0] + er * 0.3, mix(self.mc[1], 0, 0.45)))
        brow = self.brow = self.lm('brow', (self.ec[0], er * 1.8))
        nose = self.nose = self.lm('tip', (0, self.mc[1] * 0.55))
        ala = self.ala = self.lm('ala', (U * 0.6, self.mc[1] * 0.6))
        chin = self.chin = self.lm('chin', (0, self.mc[1] - U * 1.2))
        Z0 = np.zeros
        lens = lambda a, p=2.0: np.maximum(1 - a ** p, 0)
        flat = lambda a: 1 - sstep(0.6, 1.05, a)
        col = lambda x, y, z: np.stack(np.broadcast_arrays(x, y, z), 1) * U
        up_, lo_ = (lambda s: (s > 0) * 1.0), (lambda s: (s < 0) * 1.0)
        nl = self.nolid * sstep(0.0, 0.35 * fs, self.Vm[:, 0])
        ck_r = fs * o.get('cheek_r', 0.62)

        # jaw
        D = self.swung(V, J['open'], self.jaw)
        D += self.lips(lambda s, sd, a: col(-0.08 * a ** 2, 0.07 * up_(sd) * lens(a), -0.02 * a))
        self.add('jawOpen', D)
        # gape: the extra, squared opening of a roar or shout
        sq = o.get('square', 1.0)
        w2 = self.jaw_w(mix(0.4, 0.5, sq), mix(3, 8.0, sq), mix(0.8, 0.35, sq)); self.jaw2 = w2
        # gape rides on a full jawOpen: together they make the squared opening
        tot = J['open'] + J['gape']
        D = self.swung(V, tot, w2) - self.swung(V, J['open'], self.jaw)
        D += self.lips(lambda s, sd, a: col(0.16 * a ** 2 * g('spread'), (0.16 * up_(sd) - 0.08 * lo_(sd)) * lens(a, 4) * sq, -0.06 * a))
        self.add('gape', D)
        self.add('jawFwd', np.outer(self.jaw, [0, 0, 0.18 * U]))

        # smile and frown: a broad curve growing toward the corner
        k = g('smile')
        D = self.lips(lambda s, sd, a: col(0.22 * a ** 1.2, 0.30 * (a ** 1.5) * (1 - 0.15 * a ** 6) + 0.03 * up_(sd) * lens(a), -0.18 * a ** 1.6))
        D += self.f(cheek, ck_r, A([0.02, 0.06, 0.035]) * fs, nl)
        D += self.f(self.c + [0.45 * U, 0.35 * U, -0.2 * U], A([0.8, 0.8, 1.2]) * U, A([0.06, 0.08, 0.06]) * U)
        self.add('smile', D, True, k)
        D = self.lips(lambda s, sd, a: col(0.05 * a ** 1.5, -0.36 * a ** 1.7 + 0.03 * lens(a), -0.04 * a + 0.05 * lo_(sd) * lens(a)))
        self.add('frown', D, True, g('frown'))
        self.add('cheek', self.f(cheek + [0, 0.08 * fs, 0], ck_r, A([0.01, 0.09, 0.05]) * fs, nl), True, g('cheek'))
        # lips parting
        self.add('upperUp', self.lips(lambda s, sd, a: col(0.03 * a, 0.2 * up_(sd) * flat(a) ** 0.8, 0.04 * up_(sd) * lens(a))), True, g('upperUp'))
        self.add('lowerDown', self.lips(lambda s, sd, a: col(0.03 * a, -0.2 * lo_(sd) * flat(a) ** 0.8, 0.05 * lo_(sd) * lens(a))), False, g('lowerDown'))
        self.add('stretch', self.lips(lambda s, sd, a: col(0.26 * a ** 1.2, -0.05 * a ** 2 + 0.02 * sd * lens(a), -0.16 * a ** 1.5 - 0.03)), False, g('stretch'))
        # rounding
        k = g('pucker')
        D = self.lips(lambda s, sd, a: col(-0.48 * a ** 0.9, -0.01 * sd * lens(a), 0.30 * (0.6 + 0.4 * lens(a)) + 0.1 * a))
        # lips swell as they gather
        lf = np.where(self.isM & (self.bag == 0), np.sin(np.pi * np.clip(a['lf'], 0, 1)) * (a['mo'] == 0), 0)
        D += np.outer(lf * lens(self.am), [0, 0, 0.06 * U])
        self.add('pucker', D, False, k)
        self.add('funnel', self.lips(lambda s, sd, a: col(-0.38 * a ** 0.9, (0.16 * up_(sd) - 0.12 * lo_(sd)) * lens(a, 1.6) ** 0.8, 0.2 * (0.7 + 0.3 * lens(a)) + 0.08 * a)), False, g('funnel'))
        D = self.lips(lambda s, sd, a: col(0.03 * a, -0.03 * sd * lens(a), -0.1 * (0.4 + 0.6 * lens(a))))
        D += np.outer(lf * lens(self.am), [0, 0, -0.06 * U]) + np.outer(lf * self.sd * lens(self.am), [0, -0.05 * U, 0])
        self.add('press', D, False, g('press'))
        self.add('roll', self.lips(lambda s, sd, a: col(0 * a, (0.08 * lo_(sd) + 0.1 * up_(sd)) * lens(a, 3), (-0.22 * lo_(sd) + 0.02 * up_(sd)) * lens(a, 3))), False, g('roll'))
        for s, sg in (('L', 1), ('R', -1)):
            self.add('mouth' + s, self.lips_raw(lambda s_, sd, a: col(sg * 0.3 + 0 * a, 0.03 * s_ * sg, -0.1 * s_ * sg)))
        # chin and cheeks
        D = self.lips(lambda s, sd, a: col(0 * a, 0.1 * lens(a), 0.08 * lo_(sd) * lens(a)))
        D += np.outer(fall(V, chin + [0, 0.2 * U, 0], A([1.1, 1.0, 1.4]) * U) * self.deep, [0, 0.12 * U, 0.03 * U])
        self.add('chinUp', D, False, g('chinUp'))
        pc = mix(cheek, self.c, 0.5) + [0.4 * U, 0, 0]
        w = fall(self.Vm, pc, fs * 0.65) * self.nolid * (self.bag == 0) * ~self.lipv
        self.add('puff', smooth(self.m.n * (w * fs * 0.16)[:, None], H.adj, 3, 0.5))
        # sneer
        D = self.f(ala, A([0.32, 0.36, 0.5]) * fs, A([0.01, 0.08, 0.01]) * fs, self.nolid * (1 - self.jaw))
        D += self.lips(lambda s, sd, a: col(0 * a, 0.12 * up_(sd) * np.exp(-((a - 0.4) / 0.3) ** 2), 0.02 * up_(sd)))
        self.add('sneer', D, True, g('sneer'))

        # brows
        bi = self.lm('brow_in', (brow[0] - er * 1.1, brow[1] - er * 0.2)); bo = self.lm('brow_out', (brow[0] + er * 1.1, brow[1] - er * 0.1))
        axb = bo - bi; Lb = np.linalg.norm(axb); axb /= Lb
        tb = ((self.Vm - bi) @ axb) / Lb; near = bi + np.outer(np.clip(tb, 0, 1) * Lb, axb); q = self.Vm - near
        bh = o.get('brow_r', 1.5) * er; bw = o.get('brow_w', 1.0) * er
        above = sstep(self.ec[1] - er * 0.5, self.ec[1] + er * 0.9, V[:, 1])
        wb = np.exp(-((np.where(q[:, 1] > 0, q[:, 1] / (bh * 1.25), q[:, 1] / (bh * 0.8))) ** 2) - (q[:, 2] / (bh * 1.8)) ** 2 - (np.abs(q @ axb) / bw) ** 2)
        wb = wb * above * self.nolid * (self.bag == 0) * sstep(-0.2 * er, 0.8 * er, self.Vm[:, 0])
        wb = smooth(wb, H.adj, 2, 0.5) * self.nolid
        tc = np.clip(tb, 0, 1); ka = g('brow') * er * o.get('brow_k', 1.0)
        def B(x, y, z):
            D = np.stack(np.broadcast_arrays(x * wb * ka, y * wb * ka, z * wb * ka), 1).copy(); D[:, 0] *= self.sx; return D
        self.add('browUp', B(0.03, 0.62 + 0.14 * np.sin(np.pi * tc), -0.06), True, self.gain.get('browUp', 1))
        self.add('browDown', B(mix(-0.32, -0.12, tc), mix(-0.62, -0.12, tc), 0.14), True, self.gain.get('browDown', 1))
        self.add('browIn', B(mix(-0.16, -0.04, tc), mix(0.7, -0.3, tc), 0.0), True, self.gain.get('browIn', 1))
        self.add('browKnit', B(mix(-0.25, 0, tc), mix(-0.12, 0, tc), mix(0.1, 0, tc)))

    # ------------------------------------------------------------ lids
    def lidmove(self, s, cu=0.0, cl=0.0, tilt=0.0, meet=None, du=0.0, dl=0.0, shift=0.0, arch=0.0):
        """cu, cl: share of the way to the meeting line (negative opens). du, dl: degrees up. tilt > 0 drops the inner upper lid."""
        H, V, a, E = self.H, self.V, self.a, self.H.E
        meet = E['meet'] if meet is None else meet
        c, R = H.frame(s); sel = np.where(self.isE & (a['eside'] == s))[0]
        t, sg, ek = a['et'][sel], a['eup'][sel], a['ek'][sel]
        az, base, up, lo = H.lid(t); mt = lo + (up - lo) * meet; arc = np.sin(np.pi * t)
        rad = math.radians
        u = (mt - up) * cu + rad(du) * arc - rad(1.2) * (cu >= 1) * arc
        l = (mt - lo) * cl + rad(dl) * arc + rad(1.5) * (cl >= 1) * arc
        u = u + (-tilt * (0.5 - t) * 2 * rad(18) - abs(tilt) * rad(4)) * arc ** 0.7
        l = l + rad(arch) * arc * (1 - 0.3 * t)
        de = np.where(sg > 0, u, np.where(sg < 0, l, 0.5 * (rad(du) + rad(dl)) * 0.3))
        w = np.where(ek <= 1, 1 - 0.7 * np.clip(ek, 0, 1) ** 1.3, 0.3 * np.clip(1 - (ek - 1) / 0.8, 0, 1))
        loc = (V[sel] - c) @ R
        # swing in elevation so lids stay on the sphere
        el0 = np.arctan2(loc[:, 1], np.hypot(loc[:, 0], loc[:, 2])); az0 = np.arctan2(loc[:, 0], loc[:, 2]); rr = np.linalg.norm(loc, axis=1)
        new = H.sph(az0 + rad(shift) * w * arc, el0 + de * w, rr)
        D = np.zeros_like(V); D[sel] = (new - loc) @ R.T
        return D

    def _lids(self):
        o, g = self.o, self.g; lt = o.get('lid_tilt', 1.0); wd = o.get('wide', 1.0)
        for s, sf in ((1, 'L'), (-1, 'R')):
            self.K['blink' + sf] = self.lidmove(s, 1.0, 1.0)
            self.K['wide' + sf] = self.lidmove(s, du=14 * wd, dl=-7 * wd)
            self.K['squint' + sf] = self.lidmove(s, 0.22, o.get('squint', 0.6), meet=0.35)
            self.K['browDown' + sf] = self.K['browDown' + sf] + self.lidmove(s, 0.1, 0.08, tilt=lt)
            self.K['browIn' + sf] = self.K['browIn' + sf] + self.lidmove(s, 0.04, 0.0, tilt=-lt)
            self.K['browUp' + sf] = self.K['browUp' + sf] + self.lidmove(s, du=5)
            self.K['cheek' + sf] = self.K['cheek' + sf] + self.lidmove(s, 0.0, 0.3)
        both = lambda **k: self.lidmove(1, **k) + self.lidmove(-1, **k)
        self.K['lookUp'] = both(du=13, dl=6); self.K['lookDown'] = both(du=-17, dl=-7)
        self.K['lookL'] = self.lidmove(1, shift=5, du=1) + self.lidmove(-1, shift=-5, du=1)
        self.K['lookR'] = self.lidmove(1, shift=-5, du=1) + self.lidmove(-1, shift=5, du=1)

    # ------------------------------------------------------------ riding parts
    def ride(self, m, ids, w, only=None, gain=1.0, skip=()):
        for k, D in self.K.items():
            if (only and not k.startswith(tuple(only))) or k.startswith(tuple(skip) or ('\0',)): continue
            d = (D[ids] * w[..., None]).sum(1) * gain
            if np.abs(d).max() > 2e-5: m.k[k] = d
        return m

    def mesh(self):
        m = self.m.copy(); m.k = {k: v.copy() for k, v in self.K.items()}; return m
