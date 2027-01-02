"""Parametric biped bodies in T-pose on the shared rig, with skin weights and hands."""
import math, numpy as np
from sdf import *
from geo import *
from model import Model, FINGERS, PARENT

# Proportions of a 1.8 m adult. Lengths in metres at that height; scaled by h.
BASE = dict(h=1.8, hip=0.93, knee=0.50, ankle=0.085, shoulder=1.44, neck=1.50, headj=1.60,
            sw=0.185, hw=0.095, ua=0.28, fa=0.25, hand=1.0,
            # torso half width, front depth, back depth at pelvis, belly, waist, chest, shoulders
            pelvis=(0.165, 0.10, 0.115), belly=(0.15, 0.105, 0.10), waist=(0.14, 0.10, 0.095), chest=(0.165, 0.12, 0.11), top=(0.17, 0.085, 0.09),
            neckr=0.055, neckz=-0.015, delt=0.058, uar=(0.05, 0.04), far=(0.042, 0.03), thr=(0.088, 0.058), shr=(0.056, 0.036), calf=0.012,
            foot=(0.25, 0.095), bust=0.0, gut=0.0, seat=0.0, pec=0.0, trap=0.03, fingers=4, hunch=0.0, sz=-0.01, blend=1.0, stance=0.0)


class Body:
    def __init__(self, **kw):
        P = dict(BASE); P.update(kw); self.P = P
        k = self.k = kw.get('k', P['h'] / 1.8) if 'abs' not in kw else 1.0
        g = lambda n: P[n] * k if np.isscalar(P[n]) else tuple(x * k for x in P[n])
        self.g = g
        for n in ('hip', 'knee', 'ankle', 'shoulder', 'neck', 'headj', 'sw', 'hw', 'ua', 'fa', 'neckr', 'neckz', 'delt', 'uar', 'far', 'thr', 'shr', 'calf', 'foot', 'bust', 'gut', 'seat', 'pec', 'trap', 'hunch', 'sz',
                  'pelvis', 'belly', 'waist', 'chest', 'top'):
            setattr(self, n, g(n))
        self.h = P['h']; self.hs = P['hand'] * k
        self.bz = P.get('bz', 0.0) * k       # forward shift of the belly
        self._joints()

    def _joints(self):
        hipY, sh, nk = self.hip, self.shoulder, self.neck
        sp = nk - hipY; z = self.sz; hu = self.hunch
        J = {'hips': (0, hipY + 0.04 * sp / 0.58, 0), 'spine': (0, hipY + sp * 0.26, 0), 'chest': (0, hipY + sp * 0.52, hu * 0.3), 'chest2': (0, hipY + sp * 0.76, hu * 0.7 + z * 0.5),
             'neck': (0, nk, self.neckz + hu), 'head': (0, self.headj, self.neckz + hu + self.P.get('headz', 0.01) * self.k)}
        J['clav'] = (min(0.03 * self.k, self.sw * 0.25) + self.P.get('clavx', 0) * self.k, sh, z + hu * 0.8)
        J['arm'] = (self.sw, sh, z + hu * 0.8); J['fore'] = (self.sw + self.ua, sh, z + hu * 0.8 - 0.004 * self.k); J['hand'] = (self.sw + self.ua + self.fa, sh, z + hu * 0.8)
        st = self.P['stance'] * self.k
        J['thigh'] = (self.hw, hipY, 0); J['shin'] = (self.hw + st * 0.5, self.knee, 0.012 * self.k); J['foot'] = (self.hw + st, self.ankle, -0.015 * self.k)
        J['toe'] = (self.hw + st, 0.022 * self.k + self.ankle * 0.0, self.foot[0] * 0.45)
        J.update({n: v for n, v in self.P.get('J', {}).items()})
        self.J = {n: A(v) for n, v in J.items()}
        self._hand_joints()

    # ------------------------------------------------------------ hand layout (left hand, palm down, fingers +X, thumb +Z)
    def _hand_joints(self):
        s = self.hs; w = self.J['hand']; P = self.P
        nf = P['fingers']; thick = P.get('fthick', 1.0); flen = P.get('flen', 1.0); pw = P.get('palm', 1.0)
        self.fing = {}
        names = {4: ['index', 'middle', 'ring', 'pinky'], 3: ['index', 'middle', 'ring'], 2: ['index', 'middle'], 1: ['middle'], 0: []}[nf]
        spread = 0.021 * s * thick ** 0.8 * (1.0 if nf == 4 else 1.25)
        lens = {'index': 0.92, 'middle': 1.0, 'ring': 0.95, 'pinky': 0.78}
        self.palm_len = 0.092 * s; self.palm_w = max(spread * nf * 0.5 + 0.004 * s, 0.03 * s) * pw
        for i, n in enumerate(names):
            z = ((nf - 1) / 2 - i) * spread
            L = 0.088 * s * lens[n] * flen * (1 if nf > 1 else 1)
            x0 = self.palm_len * (1 - 0.06 * abs(i - (nf - 1) / 2 + 0.3))
            base = w + A([x0, 0, z + 0.0]); d = unit([1, 0, z / s * 1.2 * P.get('splay', 1.0)])
            seg = np.array([0.45, 0.31, 0.24]) * L; pts = [base]
            for q in seg: pts.append(pts[-1] + d * q)
            self.fing[n] = (np.array(pts), 0.0098 * s * thick * (0.88 if n == 'pinky' else 1) * (1.5 if nf == 1 else 1))
            for j in range(3): self.J[f'{n}{j + 1}'] = pts[j]
        if nf:
            b = w + A([0.022 * s, -0.012 * s, self.palm_w * 0.55]); d = unit([0.72, -0.22, 0.66])
            L = 0.085 * s * P.get('tlen', 1.0); pts = [b]
            for q, dd in zip((0.42, 0.32, 0.26), (d, unit([0.85, -0.15, 0.5]), unit([0.9, -0.1, 0.42]))): pts.append(pts[-1] + dd * q * L)
            self.fing['thumb'] = (np.array(pts), 0.0118 * s * thick)
            for j in range(3): self.J[f'thumb{j + 1}'] = pts[j]

    def hand(self, col, mat='skin', res=1.0, nails=None, glove=False, claw=None):
        """Left hand mesh with finger weights."""
        s = self.hs; w = self.J['hand']; n = 8 if res >= 0.8 else 6 if res >= 0.5 else 4
        parts = []; th = 0.016 * s * self.P.get('fthick', 1.0) ** 0.7
        wr = self.far[1]
        # palm
        xs = np.array([-0.25, 0.0, 0.3, 0.65, 0.95, 1.08]) * self.palm_len
        C = w + np.stack([xs, np.array([0, 0, -0.1, -0.1, 0, 0]) * th, np.zeros(6)], 1)
        rw = np.array([min(wr, self.palm_w) * 0.95, max(wr * 1.05, self.palm_w * 0.72), self.palm_w * 0.95, self.palm_w * 1.02, self.palm_w, self.palm_w * 0.8])
        rt = np.array([wr * 0.85, max(wr * 0.8, th * 1.1), th * 1.15, th * 1.0, th * 0.85, th * 0.5])
        if res < 0.5: C, rw, rt = C[1::2], rw[1::2], rt[1::2]
        sec = np.array([(math.cos(a), math.sin(a)) for a in np.arange(12 if res > 0.6 else 8) / (12 if res > 0.6 else 8) * TAU]); sec = np.sign(sec) * np.abs(sec) ** 0.75
        palm = sweep(C, rw, up=(0, 1, 0), prof=sec, ry=rt, caps=(False, 0.5))
        palm.bind('handL'); fw = sstep(w[0] + 0.01 * s, w[0] - 0.03 * s, palm.v[:, 0]) * 0.6; palm.blend('foreL', fw)
        parts.append(palm.paint(col, mat))
        for nme, (pts, r) in self.fing.items():
            sub = 3 if res >= 0.8 else 2 if res >= 0.5 else 1
            path = [pts[0] - (pts[1] - pts[0]) * (0.5 if nme != 'thumb' else 0.1)]
            for j in range(3):
                for q in range(sub): path.append(mix(pts[j], pts[j + 1], q / sub))
            tipd = unit(pts[3] - pts[2]); path += [pts[3] - tipd * r * 0.5, pts[3] - tipd * r * 0.1]
            path = np.array(path); K = len(path); t = np.linspace(0, 1, K)
            rr = r * (1.08 - 0.25 * t) * (1 + 0.06 * np.cos(t * 3 * TAU)); rr[-1] *= 0.72
            if nme == 'thumb': rr[:2] *= [1.5, 1.35]
            f = sweep(path, rr, n, up=(0, 1, 0), ry=rr * 0.88, caps=(False, 0.7))
            names = [f'{nme}{j}L' for j in (1, 2, 3)]
            chain_w(f, names, pts, root='handL', soft=0.6)
            f.paint(col, mat)
            if nails and not glove:
                tipm = sstep(0.72, 0.8, f['t']) * sstep(0.3, 0.7, f.n[:, 1]); f.tint(nails, tipm * 0.8)
            parts.append(f)
            if claw:
                c = sweep(np.array([pts[3] - tipd * r, pts[3] + tipd * r * 1.2, pts[3] + tipd * r * 2.4 - A([0, r, 0])]), [r * 0.7, r * 0.45, r * 0.05], 5).paint(claw, 'horn').bind(names[2]); parts.append(c)
        return join(parts)

    # ------------------------------------------------------------ sculpt
    def torso_secs(self, grow=0.0):
        J = self.J; y0, y1 = self.hip, self.shoulder; L = y1 - y0; hu = self.hunch
        def sec(y, p, z=0.0, e=2.3): return (0, y, z, p[0] + grow, p[1] + grow, p[2] + grow, e)
        return [sec(y0 - 0.10 * L / 0.5 * 0.9, (self.pelvis[0] * 0.72, self.pelvis[1] * 0.7, self.pelvis[2] * 0.75)),
                sec(y0 + 0.02 * L, self.pelvis), sec(y0 + 0.25 * L, self.belly, self.bz), sec(y0 + 0.45 * L, self.waist, self.bz * 0.6 + hu * 0.2),
                sec(y0 + 0.72 * L, self.chest, hu * 0.6), sec(y1 - 0.01 * L, self.top, hu * 0.8 + self.sz),
                sec(y1 + (self.neck - y1) * 0.75 + 0.01 * self.k, (self.neckr * 1.5, self.neckr * 1.2, self.neckr * 1.3), hu + self.neckz)]

    def sculpt(self, torso=True, arms=True, legs=True, feet=True, neck=True, grow=0.0, extra=None):
        k = self.k; b = self.P['blend'] * k; s = Sculpt(self.h, k=0.05 * b); J = self.J; G = grow
        y0, y1 = self.hip, self.shoulder; L = y1 - y0
        if torso:
            s.use('torso')
            s.loft(self.torso_secs(G), per=5, cap=(0.5, 0.6))
            if self.gut: s.ell((0, y0 + 0.3 * L, self.belly[1] * 0.45 + self.bz), (self.belly[0] * 0.92 + G, L * 0.36 + G, self.belly[1] * 0.6 + self.gut + G), k=0.08 * b)
            for sg in (1, -1):
                if self.bust:
                    bs = (self.chest[0] / 0.14) ** 0.8; s.ell((sg * self.chest[0] * 0.42, y0 + 0.67 * L, self.chest[1] * 0.62 + self.hunch * 0.5), A([0.066, 0.062, 0.05]) * bs + [0, 0, self.bust * 0.6] + G, k=0.05 * b)
                if self.pec: s.ell((sg * self.chest[0] * 0.45, y0 + 0.74 * L, self.chest[1] * 0.6), (self.chest[0] * 0.5 + G, L * 0.16 + G, self.chest[1] * 0.4 + self.pec + G), k=0.05 * b)
                if self.seat: s.ell((sg * self.pelvis[0] * 0.45, y0 - 0.01 * L, -self.pelvis[2] * 0.55), (self.pelvis[0] * 0.55 + G, L * 0.2 + G, self.pelvis[2] * 0.5 + self.seat + G), k=0.06 * b)
        if neck:
            s.use('neck'); nt = self.P.get('necktop', 0.03) * k
            s.cone(J['neck'] - [0, 0.06 * k, 0], J['head'] + [0, nt, 0], self.neckr * 1.08 + G, self.neckr * self.P.get('necktaper', 1.0) + G, k=0.04 * b)
        for sg, S in ((1, 'L'), (-1, 'R')):
            X = A([sg, 1, 1]); a, f, h = J['arm'] * X, J['fore'] * X, J['hand'] * X
            if arms:
                s.use('torso')
                if self.trap: s.cone(J['neck'] * [0, 1, 1] + [sg * self.neckr * 0.5, -0.01 * k, -0.01 * k], a + [-sg * 0.02 * k, self.delt * 0.3, 0], self.trap * 1.3 + G, self.trap + G, k=0.05 * b)
                s.use('arm' + S)
                s.ell(a + [sg * self.ua * 0.12, 0.004 * k, 0], (self.ua * 0.36 + G, self.delt + G, self.delt * 1.02 + G), k=0.04 * b)
                s.cone(a, f, self.uar[0] + G, self.uar[1] + G, bulge=self.uar[0] * 0.08, pos=0.8, k=0.03 * b)
                s.cone(f, h, self.far[0] + G, self.far[1] + G, bulge=self.far[0] * 0.14, pos=0.6, k=0.025 * b)
            if legs:
                t, kn, an = J['thigh'] * X, J['shin'] * X, J['foot'] * X
                s.use('leg' + S)
                s.cone(t + [0, 0.02 * k, 0], kn, self.thr[0] + G, self.thr[1] + G, k=0.05 * b)
                s.cone(kn, an + [0, 0.02 * k, 0], self.shr[0] + G, self.shr[1] + G, k=0.03 * b)
                if self.calf: s.ell(mix(kn, an, 0.3) + [0, 0, -self.shr[0] * 0.35], (self.shr[0] * 0.9 + G, (self.knee - self.ankle) * 0.26 + G, self.shr[0] * 0.8 + self.calf + G), k=0.04 * b)
                if feet:
                    s.use('foot' + S); self.foot_shape(s, an, G)
        if extra: extra(s)
        return s

    def foot_shape(self, s, an, G=0.0, k=None):
        L, W = self.foot; k = k or 0.03 * self.k
        x = an[0]
        s.ell((x, self.ankle * 0.55, an[2] - L * 0.08), (W * 0.42 + G, self.ankle * 0.55 + G, L * 0.2 + G), k=k)
        s.cone((x, self.ankle * 0.6, an[2]), (x, W * 0.3, an[2] + L * 0.55), W * 0.42 + G, W * 0.36 + G, sq=(1.25, 0.8), hint=(0, 1, 0), k=k)
        s.ell((x, W * 0.24, an[2] + L * 0.62), (W * 0.52 + G, W * 0.25 + G, L * 0.2 + G), k=k)

    # ------------------------------------------------------------ weights
    def weights(self, m, s=None, smooth_it=4, rigid=None):
        """Skin a mesh lying on or near the body."""
        s = s or self.sc; V = m.v; J = self.J; k = self.k
        tags = s.tags; R = s.weights(V, 0.025 * k * self.P.get('wsoft', 1.0))
        reg = lambda *n: sum((R[:, tags.index(t)] for t in n if t in tags), np.zeros(len(V)))
        W = {}
        def add(n, w): W[n] = W.get(n, 0) + w
        # trunk
        trunk = reg('torso', 'neck', 'head') + sum((R[:, i] for i, t in enumerate(tags) if not t.startswith(('arm', 'leg', 'foot', 'torso', 'neck', 'head'))), np.zeros(len(V)))
        names = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head']
        ys = np.array([J[n][1] for n in names]); cen = np.concatenate([[ys[0] - 0.02 * k], (ys[1:-2] + ys[2:-1]) / 2, [ys[4] + (ys[5] - ys[4]) * 0.45, ys[5] + 0.03 * k]])
        cen[0] = ys[0] + (ys[1] - ys[0]) * 0.3
        eye = np.eye(6)
        for i, n in enumerate(names): add(n, trunk * np.interp(V[:, 1], cen, eye[i]))
        for sg, S in ((1, 'L'), (-1, 'R')):
            x = V[:, 0] * sg
            # clavicle share near the shoulder
            cw = sstep(self.sw * 0.35, self.sw * 1.05, x) * sstep(self.shoulder - 0.22 * k * self.h / 1.8 / k, self.shoulder - 0.06 * k, V[:, 1]) * 0.75
            for n in ('chest2', 'chest'):
                mv = W[n] * cw; W[n] = W[n] - mv; add('clav' + S, mv)
            # arm
            aw = reg('arm' + S); a, f, h = J['arm'][0], J['fore'][0], J['hand'][0]
            e = 0.22 * self.ua
            t1 = sstep(f - e, f + e, x); t2 = sstep(h - 0.03 * k, h + 0.015 * k, x); t0 = sstep(a - self.delt * 1.2, a + self.delt * 0.9, x)
            add('clav' + S, aw * (1 - t0) * 0.6); add('chest2', aw * (1 - t0) * 0.4)
            add('arm' + S, aw * t0 * (1 - t1)); add('fore' + S, aw * t1 * (1 - t2)); add('hand' + S, aw * t2)
            # leg
            lw = reg('leg' + S); fw = reg('foot' + S)
            kn, an, hp = J['shin'][1], J['foot'][1], J['thigh'][1]; e = 0.16 * (hp - kn)
            t1 = sstep(kn + e, kn - e, V[:, 1]); t2 = sstep(an + 0.07 * k, an - 0.01 * k, V[:, 1]); t0 = sstep(hp + 0.06 * k, hp - 0.10 * k, V[:, 1])
            add('hips', lw * (1 - t0)); add('thigh' + S, lw * t0 * (1 - t1)); add('shin' + S, lw * t1 * (1 - t2)); add('foot' + S, lw * t2)
            tz = sstep(J['toe'][2] - 0.04 * k, J['toe'][2] + 0.03 * k, V[:, 2])
            up = sstep(an + 0.02 * k, an + 0.10 * k, V[:, 1])
            add('shin' + S, fw * up); add('foot' + S, fw * (1 - up) * (1 - tz)); add('toe' + S, fw * (1 - up) * tz)
        keys = [n for n in W if np.max(W[n]) > 1e-4]
        M = np.stack([W[n] for n in keys], 1); M /= np.maximum(M.sum(1, keepdims=True), 1e-9)
        if smooth_it: M = smooth(M, m.adj(), smooth_it, 0.5)
        m.w = {n: M[:, i] for i, n in enumerate(keys)}
        return m

    def mesh(self, tris=8000, cell=None, **kw):
        self.sc = self.sculpt(**kw)
        m = self.sc.mesh(cell or self.h / 160, tris)
        m.v[:, 1] = np.maximum(m.v[:, 1], 0.0)
        return self.weights(m, self.sc)

    def helpers(self, model, m, share=0.5):
        """Half-rotation helper bones at shoulders, elbows, hips and knees keep volume when bending."""
        for S in 'LR':
            for name, par, a, b in (('dSh', 'clav', 'clav', 'arm'), ('dEl', 'arm', 'arm', 'fore'), ('dHip', 'hips', 'hips', 'thigh'), ('dKn', 'thigh', 'thigh', 'shin')):
                A_, B_ = (a if a == 'hips' else a + S), b + S; P_ = par if par == 'hips' else par + S
                if A_ not in m.w or B_ not in m.w: continue
                hn = name + S
                if hn not in model.J: model.helper(hn, P_, B_, share)
                wa, wb = m.w[A_], m.w[B_]
                if name == 'dSh' and 'chest2' in m.w:
                    tot = wa + m.w['chest2']; both = np.minimum(tot, wb) * 2
                    take = np.minimum(both, 1) * 0.8
                    fr = np.where(tot > 1e-6, wa / np.maximum(tot, 1e-6), 0)
                    ta = np.minimum(tot, take * 0.5); tb = np.minimum(wb, take * 0.5)
                    m.w[A_] = wa - ta * fr; m.w['chest2'] = m.w['chest2'] - ta * (1 - fr); m.w[B_] = wb - tb; m.w[hn] = ta + tb
                else:
                    both = np.minimum(wa, wb); m.w[A_] = wa - both * 0.8; m.w[B_] = wb - both * 0.8; m.w[hn] = both * 1.6
        return m

    def rig(self, model, fingers=True):
        J = {n: v for n, v in self.J.items() if fingers or not any(n.startswith(f) for f in FINGERS)}
        model.biped(J); return model

    def sockets(self, model, top=None, mouth=None):
        J = self.J; s = self.hs; k = self.k
        g = J['hand'] + A([self.palm_len * 0.82, -0.03 * s * self.P.get('fthick', 1) ** 0.6, 0])
        model.socket('handL', 'handL', g); model.socket('handR', 'handR', g * [-1, 1, 1])
        hd = J['head']; c2 = J['chest2']
        model.socket('head', 'head', top if top is not None else (0, self.h, hd[2]))
        if mouth is not None: model.socket('mouth', 'head', mouth)
        model.socket('back', 'chest2', (0, c2[1], c2[2] - self.chest[2] - 0.03 * k)); model.socket('chest', 'chest2', (0, c2[1] - 0.05 * k, c2[2] + self.chest[1] + 0.02 * k))
        model.socket('shoulder', 'chest2', (-self.sw * 0.8, self.shoulder + self.delt + 0.03 * k, c2[2]))
        model.socket('seat', 'hips', (0, self.hip, -self.pelvis[2])); model.socket('hip', 'hips', (-self.pelvis[0] - 0.02 * k, self.hip + 0.04 * k, 0))

    def measure(self, model, headR, mouth, girth, style=None):
        model.meta.update(height=self.h, girth=girth, body=dict(belly=[max(self.belly[0], self.waist[0]), self.belly[1] + self.gut + self.bz], head=headR, mouth=A(mouth) - self.J['head']))
        if style: model.meta['style'] = style
