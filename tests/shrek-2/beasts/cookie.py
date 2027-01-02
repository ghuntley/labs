"""Gingerbread people: a soft slab body with piped icing features that carry every expression."""
from beast import *

DOUGH, DARK, LIGHT = '#a8692c', '#6e3c14', '#c48a48'
WHITE, BLUE, RED, PURPLE = '#ece6dc', '#8fb4d8', '#c8202c', '#a878c8'


def icing(col, f=30):
    return M('icing', col, 0.42, [vary(0.03, f), lambda t: setattr(t, 'h', t.h + fbm(t.P, f * 2, 2, 3) * 0.02 / f)])


def gumdrop(col, f=60):
    def fn(t):
        w = worley(t.P, f * 2, 4); t.mul(0.9 + 0.25 * w[:, 2]); t.mix('#e8d0f0', sstep(0.2, 0.05, w[:, 0]) * 0.5); t.h = t.h + (1 - w[:, 0]) * 0.05 / f
    return M('sugar', col, 0.35, [fn])


class Cookie:
    """D: dict of proportions in working units."""

    def __init__(self, **D_):
        self.__dict__.update(D_)
        D_ = self
        hy, sy, T = self.hip, self.sh, self.T
        b = self.b = biped(self.H, hy, sy, self.shx, self.arm, self.neck + (self.hc - self.neck) * 0.3, self.hipx, self.ank, neck=self.neck, toe=T * 0.8, stance=self.stance)
        self.sk = b.sk
        w, nk = self.w, self.nk
        secs = getattr(self, 'secs', None) or [(hy - self.lr * 0.75, w * 0.55, T * 0.8, T * 0.8, 0), (hy - self.lr * 0.3, w * 0.95, T, T, 0), (lerp(hy, sy, 0.3), w, T * 1.05, T, 0),
                (lerp(hy, sy, 0.75), w * 0.98, T * 1.03, T, 0), (sy + self.ar * 0.3, w * 0.9, T * 0.95, T * 0.95, 0), (self.neck, nk, T * 0.85, T * 0.85, 0), (self.hc - self.hr * 0.3, nk * 0.9, T * 0.8, T * 0.8, 0)]
        e = getattr(self, 'e', 3.0)
        b.trunk(secs, k=T * 0.5, e=e)
        b.blob((0, self.hc, 0), (self.hr, self.hr * self.hsq, getattr(self, 'hT', T * 1.08)), k=self.hr * getattr(self, 'blend', 0.22), e=e - 0.2)
        ua, fa, ha = b['upperarm'], b['forearm'], b['hand']
        fl = (1.0, self.flat)
        self.tip = ha + A(self.hand, 0, 0)
        if getattr(self, 'arms', True):
            b.limb(ua - A(self.ar * 0.5, 0, 0), fa, [self.ar, self.ar * 0.98], 'upperarm', k=self.ar * 0.5, flat=fl, up=(0, 0, 1))
            b.limb(fa, ha, [self.ar * 0.98, self.ar * 1.0], 'forearm', k=self.ar * 0.3, flat=fl, up=(0, 0, 1))
            b.limb(ha, self.tip, [self.ar, self.ar * 1.04], 'hand', k=self.ar * 0.3, flat=fl, up=(0, 0, 1))
        else:
            b.limbs = {}; b.limbs['upperarm'] = (ua, fa, np.array([self.ar])); b.clay.ell(ua - A(self.ar * 0.6, 0, 0), (self.ar * 0.7, self.ar, self.ar * self.flat), k=self.ar * 0.4, sym=True)
        th, sh, ft = b['thigh'], b['shin'], b['foot']
        b.limb(th + A(0, self.lr * 0.3, 0), sh, [self.lr, self.lr], 'thigh', k=self.lr * 0.4, flat=fl, up=(0, 0, 1))
        b.limb(sh, A(ft[0], self.lr * 0.75, ft[2]), [self.lr, self.lr * 1.04], 'shin', k=self.lr * 0.3, flat=fl, up=(0, 0, 1))
        b.clay.noise(T * getattr(self, 'lump', 0.03), 6 / self.H * 3, 2, 3)
        b.clay.plane((0, 0, 0), (0, -1, 0), k=self.lr * 0.3)
        self.grip = stub_fingers(b, self.hand * 1.6, self.ar * 1.6, self.ar * 1.2)

    def front(self, x, y, lift=0.0):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        O = np.stack([x.ravel(), y.ravel(), np.full(x.size, 2.0)], 1); t = self.b.clay.cast(O, np.tile([0, 0, -1.], (x.size, 1)), 4)
        P = O - A(0, 0, 1) * t[:, None]; N = self.b.clay.n(P, self.T * 0.05)
        return (P + N * lift).reshape(x.shape + (3,)), N.reshape(x.shape + (3,))

    def mesh(self, tris=7000, res=220):
        b = self.b; m = b.clay.mesh(self.H / res, tris=tris).largest(); b.m = m
        b.weigh(m, soft=self.ar * 0.25, it=10)
        # the head turns as one piece
        self.sk.mixw(m, 'head', sstep(self.neck, self.hc - self.hr * 0.55, m.v[:, 1]) * sstep(self.hr * 1.3, self.hr * 1.0, np.abs(m.v[:, 0])))
        self.sk.mixw(m, 'foot_l', sstep(self.ank * 1.3, self.ank * 0.5, m.v[:, 1]) * (m.v[:, 0] > 0) * 0.8)
        self.sk.mixw(m, 'foot_r', sstep(self.ank * 1.3, self.ank * 0.5, m.v[:, 1]) * (m.v[:, 0] < 0) * 0.8)
        std_helpers(b)
        self.bv = m.bvh(); return m

    def dough(self, extra=(), f=None, amt=1.0):
        f = f or 60 / self.H
        def toast(t):
            e = 1 - np.abs(t.N[:, 2]); t.mix(DARK, sstep(0.15, 0.9, e) * 0.45)
        return M('cookie', DOUGH, 0.8, [toast, crumb(DARK, LIGHT, f, amt, 0.12 / f)] + list(extra))

    # ------------------------------------------------------------ piped decorations
    def pipe(self, pts2, r, n=24, flat=0.6, seg=8):
        P2 = curve(pts2, n) if len(pts2) > 2 else np.linspace(A(pts2[0]), A(pts2[1]), n)
        P, N = self.front(P2[:, 0], P2[:, 1], r * 0.1)
        N = norm(smooth_path(N, 3)); t = np.linspace(0, 1, n)
        rr = r * (0.75 + 0.25 * np.sin(np.pi * t) ** 0.5) * (1 + 0.08 * np.sin(t * 23))
        return sweep(P, rr, seg, up=N, flat=flat, capn=2)

    def squiggle(self, a, b, waves=3, amp=0.01, r=0.01, n=None):
        a, b = A(a), A(b); d = b - a; s = norm(A(-d[1], d[0])); n = n or int(waves * 10)
        t = np.linspace(0, 1, n); P = a + np.outer(t, d) + np.outer(np.sin(t * waves * 2 * np.pi) * amp, s)
        return self.pipe(P, r, n)

    def decorate(self, lk, arms=True, arm_group='body', stitches=True, r=None):
        b = self.b; r = r or self.ar * 0.2; white = icing(WHITE, 40 / self.H)
        ua, ha = b['upperarm'], b['hand']; th, ft = b['thigh'], b['foot']
        body, arm = [], []
        yb = lerp(self.hip, self.sh, 0.22); body.append(self.squiggle((-self.w * 0.86, yb), (self.w * 0.86, yb), 4, r * 1.1, r))
        for s in (1, -1):
            x = ha[0] - self.ar * 0.1; arm.append(self.squiggle((s * x, ua[1] - self.ar * 0.85), (s * x, ua[1] + self.ar * 0.85), 2, r, r))
            y = lerp(ft[1], th[1], 0.36); cx = lerp(ft[0], th[0], 0.36) * s
            body.append(self.squiggle((cx - self.lr * 0.85, y), (cx + self.lr * 0.85, y), 2, r, r))
            if stitches:
                y = lerp(ft[1], th[1], 0.86)
                for i in (-1, 0, 1): body.append(self.pipe([(cx + i * self.lr * 0.55, y - self.lr * 0.28), (cx + i * self.lr * 0.55, y + self.lr * 0.28)], r * 1.1, 6))
        m = merge(body); b.bind(m, 0); lk.add(m, white, name='icing')
        if arms: m = merge(arm); b.bind(m, 0); lk.add(m, white, group=arm_group, name='icing')
        gr = self.gr
        G = []
        for f in (0.48, 0.80):
            p, n = self.front(0.0, lerp(self.hip, self.sh, f)); G.append(dome(p, n, gr, 0.8, 16, 6))
        g = merge(G); b.bind(g, 0); lk.add(g, gumdrop(PURPLE, 6 / gr), name='gumdrops')

    # ------------------------------------------------------------ face
    def face(self, lk, k=1.0):
        """Piped brows, sugar eyes and a loop of red icing. Shapes are computed from 2D layouts."""
        R = self.hr; cy = self.hc; sk = self.sk
        U = lambda x, y: A(x * R, cy + y * R * self.hsq)
        F = getattr(self, 'F', {})
        ex, ey, er = F.get('ex', 0.33), F.get('ey', 0.04), 0.13 * k
        by, my, mw = F.get('by', 0.34), F.get('my', -0.42), F.get('mw', 0.33 * k)
        # ---- mouth: a closed loop. Layout returns (x, y) offsets for parameter s in -1..1 and side (+1 upper, -1 lower).
        n = 40; ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
        s = np.cos(ang); side = np.sign(np.sin(ang)); side[np.abs(np.sin(ang)) < 1e-6] = 0; lens = np.abs(np.sin(ang))
        lr = 0.068 * R * k

        def layout(w=1.0, op=0.0, up=0.0, dn=0.0, smL=0.0, smR=0.0, sh=0.0, rnd=0.0, tilt=0.0):
            prof = lens ** lerp(0.8, 0.55, rnd)
            h = 0.05 + np.where(side > 0, op * 0.35 + up, op * 0.65 + dn)
            sm = np.where(s > 0, smL, smR)
            x = s * mw * w * (1 + 0.0 * rnd) + sh
            y = my + side * h * prof + sm * 0.16 * np.abs(s) ** 1.8 - sm * 0.03 + tilt * s
            return np.stack([x * R, cy + y * R * self.hsq], 1)

        def loop_mesh(L2, lift=1.0):
            P, N = self.front(L2[:, 0], L2[:, 1], lr * 0.35 * lift)
            rr = lr * (0.8 + 0.25 * lens)
            return sweep(P, rr, 8, up=N, closed=True, flat=0.75)

        def inner(L2):
            c = L2.mean(0); rows = []
            for f in (1.0, 0.6, 0.05):
                q = c + (L2 - c) * f; P, _ = self.front(q[:, 0], q[:, 1], lr * (0.12 + 0.1 * (1 - f))); rows.append(P)
            m = grid(np.array(rows), close_u=True)
            return m

        base = layout()
        lip, hole = loop_mesh(base), inner(base)
        flip = hole.n[:, 2].mean() < 0
        if flip: hole.flip()
        hole.a['g2'] = hole.a['g'][:, 1]
        M_ = {'jawOpen': dict(op=0.34, w=0.95, rnd=0.5), 'wide': dict(w=1.25, op=0.02), 'pucker': dict(w=0.45, op=0.03, rnd=1), 'funnel': dict(w=0.62, op=0.10, rnd=1),
              'press': dict(op=-0.04, w=0.95), 'lipDown': dict(dn=0.10), 'bite': dict(dn=-0.03, up=0.05), 'shift': dict(sh=0.12), 'sneer': dict(up=0.06),
              'smileL': dict(smL=1.0), 'smileR': dict(smR=1.0), 'frownL': dict(smL=-0.9), 'frownR': dict(smR=-0.9), 'puff': dict(w=0.7)}
        lm, hm = {}, {}
        for nm, kw in M_.items():
            L2 = layout(**kw); lm[nm] = loop_mesh(L2).v - lip.v; hm[nm] = inner(L2).v - hole.v
        for nm, sg in (('lipUpL', 1), ('lipUpR', -1)):
            L2 = layout(up=0.12); L2 = lerp(base, L2, sstep(-0.3, 0.5, s * sg)[:, None]); lm[nm] = loop_mesh(L2).v - lip.v; hm[nm] = inner(L2).v - hole.v
        for nm in ('smileL', 'smileR'):
            sg = 1 if nm.endswith('L') else -1; L2 = layout(**M_[nm]); L2[:, 0] += sg * 0.05 * R * np.clip(s * sg, 0, 1)
            lm[nm] = loop_mesh(L2).v - lip.v; hm[nm] = inner(L2).v - hole.v
        lip.fill('ao', 1.0); hole.fill('ao', 0.8); lip.meta['noao'] = hole.meta['noao'] = True; hole.meta['noocc'] = True
        lk.add(lip, icing(RED, 20 / R), 'head', 'face', morphs=lm, name='lips')
        lk.add(hole, M('mouth', '#3a0c0c', 0.5, [lambda t: t.mix('#7a1c20', sstep(0.6, 0.0, t['g2']) * 0.6)], dens=0.3), 'head', 'face', morphs=hm, name='mouth')

        # ---- eyes and brows
        for sg, sf in ((1, 'L'), (-1, 'R')):
            c2 = U(sg * ex, ey); p, nn = self.front(c2[0], c2[1]); sk.set('eye_l' if sg > 0 else 'eye_r', p, sym=False)
            e = dome(p, nn, er * R, 0.55, 14, 5); q = e.v - p
            def sc(kx, ky, kz=1.0, dy=0.0): return q * A(kx - 1, ky - 1, kz - 1) + A(0, dy * R, 0)
            em = {'blink' + sf: sc(1.15, 0.12, 0.6, -0.02), 'squint' + sf: sc(1.08, 0.6, 0.9, -0.01), 'eyeWide': sc(1.25, 1.35, 1.2, 0.01), 'cheek' + sf: sc(1.03, 0.85, 1, 0.01), 'browDn' + sf: sc(1.0, 0.85)}
            e.meta['noao'] = True; e.fill('ao', 1.0)
            lk.add(e, icing(WHITE, 20 / R), 'head', 'face', morphs=em, name='eye')

            def brow(di=0.0, dm=0.0, do=0.0, dx=0.0):
                pts = [U(sg * (ex - 0.17 + dx), by + di), U(sg * (ex + dx), by + 0.035 + dm), U(sg * (ex + 0.17 + dx), by - 0.01 + do)]
                return self.pipe(pts, 0.072 * R * k, 12, 0.7)
            bm = brow()
            mo = {'browUp' + sf: brow(0.14, 0.16, 0.12).v - bm.v, 'browDn' + sf: brow(-0.13, -0.07, 0.0, -0.04).v - bm.v, 'browIn' + sf: brow(0.15, 0.05, -0.08, -0.02).v - bm.v,
                  'cheek' + sf: brow(0.02, 0.02, 0.02).v - bm.v, 'squint' + sf: brow(-0.03, -0.03, -0.02).v - bm.v}
            bm.meta['noao'] = True; bm.fill('ao', 1.0)
            lk.add(bm, icing(BLUE, 20 / R), 'head', 'face', morphs=mo, name='brow')
        mc, _ = self.front(0.0, U(0, my)[1]); sk.set('jaw', mc - A(0, 0, self.T)); sk.set('ear_l', (R, cy, 0))
        self.mouth = mc
        std_sockets(self.b, self.grip, (0, cy + R * self.hsq, 0), mc)
