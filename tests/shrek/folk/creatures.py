"""Fairy-tale creatures: Gingy, Pinocchio, the pigs, the wolf, mice and bears."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *


def icing(s, pts, r, c='#f4f0e8', n=24, wave=0.0, waves=3, mat='gloss', flat=0.7):
    """A piped line over the front of a sculpt through (x, y) points."""
    P = np.asarray(pts, float); Q = spline(P, n=n) if len(P) > 2 else np.linspace(P[0], P[1], n)
    if wave:
        T = unit(np.gradient(Q, axis=0)); N2 = np.stack([-T[:, 1], T[:, 0]], 1)
        Q = Q + N2 * (wave * np.sin(np.linspace(0, waves * TAU, n)))[:, None]
    C = s.front(Q[:, 0], Q[:, 1]); N = s.n(C, r)
    t = np.linspace(0, 1, n); rr = r * (0.55 + 0.45 * np.sin(np.pi * t) ** 0.3)
    return sweep(C + N * r * 0.25, rr, 8, up=N, ry=rr * flat, caps=(0.6, 0.6)).paint(c, mat)


def flat_open(F, amt, lift=0.35):
    """Replace the hinged jaw with a flat opening, for faces painted on a slab."""
    H = F.H; u = F.u; a = np.clip(F.fa, 0, 1)
    prof = np.clip(1 - a ** 2.2, 0, 1) ** 0.7
    d = np.minimum(H.du, H.dl)
    fall = np.where(F.inner, 1.0, 1 - sstep(0.0, u * 1.1, d))
    near = np.where(F.ismouth, prof, np.clip(1 - (np.abs(F.V[:, 0]) / (H.mw * 1.1)) ** 2.2, 0, 1) ** 0.7)
    side = np.where(F.ismouth, F.fu, np.where(H.du < H.dl, 1.0, -1.0))
    w = near * fall * np.where(side > 0, lift, -1.0)
    D = np.outer(w * amt, [0, 1, 0])
    F.K['jawOpen'] = D; F.m.k['jawOpen'] = D
    for k in ('jawFwd',):
        F.K.pop(k, None); F.m.k.pop(k, None)


# ------------------------------------------------------------------ Gingy (authored ten times life size)
GINGER, TOAST = '#b9813f', '#8e5a26'


def bake(m, s):
    N = m.n; edge = sstep(0.85, 0.3, np.abs(N[:, 2]))
    m.paint(GINGER, 'cookie'); m.tint(TOAST, edge * 0.8)
    m.shade(1 + 0.08 * noise(m.v * 6, 3))
    return m


def gingy(look):
    M = Model('gingy_' + look); th = 0.11
    drop = 0.62 if look == 'legless' else 0.0
    B = Body(h=2.4, k=1.0, hip=0.78, knee=0.45, ankle=0.14, shoulder=1.36, neck=1.5, headj=1.58, sw=0.3, hw=0.2, ua=0.26, fa=0.24, hand=1.0, fingers=0,
             pelvis=(0.36, th, th), belly=(0.36, th, th), waist=(0.35, th, th), chest=(0.37, th, th), top=(0.33, th, th), neckr=0.18, neckz=0, sz=0, headz=0,
             delt=0.15, uar=(0.15, 0.15), far=(0.15, 0.15), thr=(0.17, 0.17), shr=(0.17, 0.17), calf=0, trap=0, foot=(0.2, 0.2), stance=0.08,
             J={'toe': (0.28, 0.03, 0.12), 'foot': (0.28, 0.14, 0.0)})
    B.rig(M)
    s = Sculpt(2.4, k=0.1)
    def slab(a, b, r, k=0.1):
        # a flat limb with rounded edges: three stacked rods
        a, b = A(a), A(b); d = unit(b - a); x = unit(np.cross(d, [0, 0, 1]))
        with s.group(k=k):
            for o in (-1, 0, 1): s.cone(a + x * o * (r - th), b + x * o * (r - th), th, th, k=0.02)
    s.use('torso')
    s.box((0, 1.08, 0), (0.39, 0.42, th), th * 0.95)
    s.box((0, 1.5, 0), (0.2, 0.15, th * 0.95), th * 0.9, k=0.1)
    for sg, S in ((1, 'L'), (-1, 'R')):
        X = A([sg, 1, 1])
        s.use('arm' + S)
        slab(B.J['arm'] * X - [sg * 0.08, 0, 0], B.J['hand'] * X + [sg * 0.04, 0, 0], 0.16)
        s.use('leg' + S)
        a, b = B.J['thigh'] * X + [0, 0.05, 0], B.J['foot'] * X + [0, 0.04, 0]
        if look == 'legless':
            with s.group(k=0.08):
                slab(a, b, 0.18)
                with s.group(op='sub', amp=0.03, freq=14): s.box((0, 0.3, 0), (1, 0.42, 1))
        elif look == 'mended' and S == 'R':
            with s.group(k=0.08):
                slab(a, b, 0.18); s.cut((0, 0.66, 0), (0, -1, 0), k=0.01)
        else: slab(a, b, 0.18)
    B.sc = s
    body = bake(s.mesh(0.02, 5000), s); B.weights(body, s, 6)
    parts = [body]

    def deco(m): m.transfer(body, 4, what=('w',)); parts.append(m); return m
    for y in (1.30, 1.08):
        p = s.front(0, y)
        g = rev([(0.0, -0.02), (0.085, -0.01), (0.09, 0.02), (0.07, 0.07), (0.035, 0.1), (0, 0.105)], 16)
        g.tf((90, 0, 0), p).paint('#8a5cc0', 'gloss'); g.shade(1 + 0.15 * noise(g.v * 60, 2)); deco(g)
    deco(icing(s, [(-0.3, 0.88), (0.3, 0.88)], 0.028, wave=0.025, waves=3, n=40))
    for sg in (1, -1):
        x = sg * 0.72; deco(icing(s, [(x, 1.47), (x, 1.25)], 0.026, wave=0.02, waves=1.5, n=16))
    for sg in (1, -1):
        if look == 'legless' or (look == 'mended' and sg < 0): continue
        x = B.J['foot'][0] * sg * 0.97; deco(icing(s, [(x - 0.12, 0.27), (x + 0.12, 0.27)], 0.026, wave=0.02, waves=1.5, n=16))
    if look == 'mended':
        # icing seam on the mended leg and a candy cane for the other
        x = 0.23; deco(icing(s, [(x - 0.15, 0.6), (x + 0.15, 0.66)], 0.04, wave=0.015, waves=2, n=16))
        top, bot = B.J['thigh'] * [-1, 1, 1] - [0.02, 0.08, 0], B.J['foot'] * [-1, 1, 1]
        hook = [bot + [0, -0.02, 0]] + [bot + A([-0.1 + 0.1 * math.cos(t), -0.0 - 0.1 * math.sin(t) * 0.9, 0]) for t in np.linspace(0.3, 3.4, 8)]
        C = resample(np.array([top] + hook), 60)
        cane = sweep(C, 0.055, 12); cane.paint('#f6f2ec', 'gloss')
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
        ph = np.concatenate([(np.repeat(L, 12) * 7 + np.tile(np.arange(12) / 12, 60)), [0, 0]])
        cane.a['col'] = np.where(((ph % 1) < 0.45)[:, None], hexc('#c8202a'), hexc('#f6f2ec'))
        chain_w(cane, ['thighR', 'shinR'], np.array([top, B.J['shin'] * [-1, 1, 1], bot]), root='hips'); parts.append(cane)
        parts.append(ball(top + [0, -0.04, 0], (0.17, 0.08, 0.15), 14).paint('#f4f0e8', 'gloss').bind({'hips': 0.6, 'thighR': 0.4}))

    # head
    hs = Sculpt(1.0, k=0.1)
    hs.cyl((0, 0.02, -th * 1.1), (0, 0.02, th * 1.1), 0.45, rnd=th)
    hs.ell((0, 0.02, 0), (0.42, 0.42, th * 1.45), k=0.1)
    hs.box((0, -0.42, 0), (0.19, 0.12, th * 0.9), th * 0.85, k=0.1)
    er = 0.085; ez = hs.front(0.16, 0.04)[2] - er * 0.7
    E = Eye((0.16, 0.04, ez), er, w=0.95, top=0.62, bot=0.55, lid=0.12, reach=1.6, crease=0.0, almond=0.6, iris=0.3)
    seam = front_seam(hs, 0.16, -0.2, 0.04)
    Mo = Mouth(seam, (0, -0.1, -0.6), lip=(0.045, 0.05), full=(0.035, 0.038), reach3=(0.07, 0.11, 0.08), open=0.3, corner=0.3, inward=(0, 0, -1), up=(0, 1, 0),
               depth=0.1, archl=0.05, cavh=0.06, set=0.03, thick=0.02, taper=3.0)
    lm = dict(brow_in=hs.front(0.08, 0.19), brow_mid=hs.front(0.17, 0.225), brow_out=hs.front(0.26, 0.18), cheek=hs.front(0.24, -0.1), nose=hs.front(0, -0.06), ala=hs.front(0.05, -0.08), chin=hs.front(0, -0.32))
    H = Head(hs, E, Mo, size=0.9, res=0.8, lm=lm, margin=0.12, limit=lambda V: V[:, 2] > 0.03, extra=[hs.front(0, 0.28), hs.front(0, -0.32), hs.front(0.3, 0.0)])
    m = paint_face(H, GINGER, lip='#d8323a', lipw=1.0, blushw=0, linerw=0, socket=0.0, mat='cookie', mouth='#4a1a10', var=0.06)
    N = H.normals(); outer = m['ft'] >= 0
    m.tint(TOAST, sstep(0.85, 0.3, np.abs(N[:, 2])) * 0.8 * outer)
    lipm = (m['feat'] == 2) & (m['ft'] <= 1.0) & (m['ft'] > -0.3)
    m.a['mat'][lipm] = MAT['gloss']; m.a['col'][lipm] = hexc('#d8323a')
    F = Face(H, gain=dict(smile=1.3, frown=1.3, browUp=1.2, browDown=1.1, browIn=1.3, pucker=0.8, cheek=0.5, sneer=0.4)); F.build()
    flat_open(F, 0.13)
    for k in list(F.K):
        if k.startswith(('brow', 'smile', 'frown', 'cheek', 'sneer')): F.K[k][:, 2] *= 0.3; F.m.k[k] = F.K[k]
    brows(F, w=0.042, th=0.03, col='#8cc4ec', mat='gloss', taper=(0.9, 1.0, 0.8), n=10, sink=0.2)
    at = A([0, 1.95, 0])
    add_head(M, F, at, 1.0, neck=(1.56, 1.44), eye=dict(iris='#f4f0e8', iris2='#f4f0e8', ring='#f4f0e8', white='#f4f0e8', pupil=0.0, shade=0.3), n_eye=16)
    occlude(parts, 0.2, 8, strength=0.6)
    M.add(merge(parts), 'body', 'body')
    mouth = F.world(H.seam3[0])
    B.sockets(M, top=(0, 2.4, 0), mouth=mouth)
    M.socket('handL', 'handL', B.J['hand'] + [0.1, 0, 0]); M.socket('handR', 'handR', (B.J['hand'] + [0.1, 0, 0]) * [-1, 1, 1])
    B.measure(M, 0.42, mouth, 0.5, 'short')
    M.meta.update(faceR=0.55, faceAt=at, eyeMax=[0.15, 0.1])
    M.meta['classes'] = {'cookie': {'scale': 1.6, 'bump': 1.2}, 'gloss': {'rough': 0.35, 'sss': 0.5}}
    if drop:
        # stubby hidden legs so the animator keeps him sitting on his stumps
        for S, sg in (('L', 1), ('R', -1)):
            M.J['thigh' + S] = A([0.2 * sg, 0.80, 0]); M.J['shin' + S] = A([0.21 * sg, 0.75, 0.01]); M.J['foot' + S] = A([0.22 * sg, 0.70, 0]); M.J['toe' + S] = A([0.22 * sg, 0.68, 0.05])
        M.J['hips'] = A([0, 0.84, 0])
        M.meta['height'] = 2.4 - drop
    return M.rescale(0.1, (0, -drop * 0.1 - (0.004 if drop else 0), 0))


@builder
def gingy_whole(): return gingy('whole')


@builder
def gingy_legless(): return gingy('legless')


@builder
def gingy_mended(): return gingy('mended')



# ------------------------------------------------------------------ helpers for creatures
def seg(a, b, r0, r1, c, mat, bone, n=12, bulge=0.0, rows=6):
    """A rigid limb segment with rounded ends."""
    a, b = A(a), A(b); t = np.linspace(0, 1, rows); C = a + (b - a) * t[:, None]
    r = (r0 + (r1 - r0) * t) * (1 + bulge * np.sin(np.pi * t))
    return paint(sweep(C, r, n, caps=(0.5, 0.5)), c, mat).bind(bone)


def knob(p, r, c, mat, bone, n=10): return paint(ball(p, r, n), c, mat).bind(bone)


def hoof_hand(B, c, skin, mat='skin'):
    """Cloven trotter in place of a hand."""
    w = B.J['hand']; r = B.far[1]
    parts = [seg(w - [r * 0.8, 0, 0], w + [r * 0.6, 0, 0], r, r * 0.95, skin, mat, 'handL')]
    for sg in (1, -1):
        C = np.array([w + [r * 0.5, 0, sg * r * 0.45], w + [r * 1.4, -r * 0.1, sg * r * 0.5], w + [r * 2.2, -r * 0.25, sg * r * 0.45]])
        parts.append(paint(sweep(C, [r * 0.55, r * 0.5, r * 0.25], 8, up=(0, 1, 0), ry=[r * 0.8, r * 0.7, r * 0.35]), c, 'horn').bind('handL'))
    return join(parts).both()


def trotter(B, c):
    an = B.J['foot']; r = B.shr[1] * 1.1; parts = []
    for sg in (1, -1):
        C = np.array([an + [sg * r * 0.45, r * 0.3, 0], an * [1, 0.5, 1] + [sg * r * 0.5, 0, r * 0.4], A([an[0] + sg * r * 0.5, r * 0.25, an[2] + r * 0.9])])
        parts.append(paint(sweep(C, [r * 0.55, r * 0.58, r * 0.5], 8, caps=(True, 0.2)), c, 'horn'))
    m = join(parts); m.v[:, 1] = np.maximum(m.v[:, 1], 0)
    return m.bind('footL').both()


def tail(f, pts, r0, r1, c, mat='fur', n=10, rows=14, **kw):
    C = resample(spline(A(pts), per=8), rows); t = np.linspace(0, 1, rows)
    r = kw.pop('prof', None); r = r(t) if r else r0 + (r1 - r0) * t
    m = paint(sweep(C, r, n, caps=(0.5, 0.6)), c, mat)
    J = resample(C, 5)
    names = f.M.chain('tail', 'hips', J, stiff=kw.pop('stiff', 0.15), drag=0.15, grav=kw.pop('grav', 0.4), limit=1.0, hit=False)
    chain_w(m, names, J, root='hips'); f.extra.append(m); return m


def tufts(m, count, L, w, c, where=None, seed=0, flow=(0, -1, 0), lift=0.35, mat='fur'):
    """Fur clumps scattered over a mesh."""
    rng = np.random.default_rng(seed); N = m.n
    idx = np.arange(len(m)) if where is None else np.where(where(m.v))[0]
    if not len(idx): return None
    out = []
    for i in rng.choice(idx, min(count, len(idx)), replace=False):
        p, n = m.v[i], N[i]; d = A(flow) - n * (A(flow) @ n); d = unit(d + n * lift + rng.normal(0, 0.15, 3)); l = L * rng.uniform(0.7, 1.3)
        cc = c if c is not None else m['col'][i] * rng.uniform(0.9, 1.08)
        q = lock([p - n * w * 0.3, p + d * l * 0.5 + n * l * 0.08, p + d * l], w, 0.45, n=4, rows=4, col=cc, up=n, mat=mat, taper=(0.8, 1, 0.1))
        out.append(q)
    t = join(out); t.transfer(m, 2, what=('w',)); return t


def snout_seam(s, c, a1, n=9, drop=0.0, rise=0.2, back=0.0, far=0.5):
    """Mouth seam wrapped around a snout centred at c."""
    c = A(c); out = []
    for a in np.linspace(0, a1, n):
        d = unit([math.sin(a), drop + rise * (a / a1) ** 2, math.cos(a)]); o = c + A([0, 0, -back * a])
        out.append(s.hit(o + d * far, -d, far))
    out[0][0] = 0; return out


def lms(s, **kw): return {k: s.proj(A(v), it=12) for k, v in kw.items()}


class Beast(Fig):
    """A creature sculpted in one piece. `shape(s)` sculpts the head in head space; P maps head space to the model."""

    def __init__(self, name, h, shape, at, hs, skin, mat='fur', res=0.7, tris=9000, feet=True, wide=None, **kw):
        self.tight = wide is not None; self.wide = wide
        self.M = Model(name); self.res = res; self.skin = skin; self.tint = False; self.girth = 0.5; self.style = 'm'; self.mat = mat
        self.B = B = Body(h=h, **kw); B.rig(self.M); self.k = B.k
        self.hair, self.extra, self.opts, self.hopts = [], [], {}, {}
        self.hands = None; self.pal = {}; self.show = []; self.kw = {}
        self.at, self.hs = A(at), hs
        s = self.sc = B.sculpt(feet=feet)
        s.use('head')
        with s.at(self.at, s=hs): shape(s)
        B.sc = s
        self.base = s.mesh(h / 150, int(tris * res)); self.base.v[:, 1] = np.maximum(self.base.v[:, 1], 0)

    def P(self, *p): return self.at + A(p[0] if len(p) == 1 else p) * self.hs
    def L(self, V): return (np.asarray(V) - self.at) / self.hs

    def eye(self, c, r, **kw): return Eye(self.P(c), r * self.hs, **kw)

    def mouth(self, seam, hinge, lip, full, reach3, **kw):
        for k in ('under', 'archw', 'archl', 'cavh', 'set', 'thick', 'unit', 'depth'):
            if k in kw: kw[k] *= self.hs
        return Mouth(seam, self.P(hinge), lip=tuple(x * self.hs for x in lip), full=tuple(x * self.hs for x in full), reach3=tuple(x * self.hs for x in reach3), **kw)

    def seam(self, c, a1, n=9, drop=0.0, rise=0.2, back=0.0, far=0.5):
        return snout_seam(self.sc, self.P(c), a1, n, drop, rise, back * self.hs, far * self.hs)

    def build(self, E, Mo, size, lm, coat=None, paintkw=None, teethkw=None, brow=None, browkw=None, lash=0.0, gain=None, lite=False, extra=(), low=-0.2, back=-0.15, **kw):
        hs = self.hs; lm = {k: self.sc.proj(self.P(v), it=12) for k, v in lm.items()}
        kw.setdefault('margin', size * 0.18 * hs)
        bk = dict(browkw or {})
        for k in ('w', 'th'):
            if k in bk: bk[k] *= hs
        tk = dict(teethkw) if teethkw is not None else None
        if tk and 'h' in tk: tk['h'] *= hs
        def pf(H, m):
            if coat is None: return
            base = hexc(self.skin); shade = np.clip((m.a['col'] / base).mean(1, keepdims=True), 0.3, 1.2)
            c = coat(m.v, H.normals(), self.L(m.v)) * shade
            lip = (m['lip'] * (paintkw or {}).get('lipw', 0.5))[:, None]
            c = mix(c, m.a['col'], lip)
            inner = ((m['feat'] == 2) & (m['ft'] < -0.2)) | ((m['feat'] == 1) & (m['ft'] <= 0.01))
            m.a['col'] = np.where(inner[:, None], m.a['col'], c)
        pk = dict(mat=self.mat); pk.update(paintkw or {})
        lim = lambda V: (self.L(V)[:, 1] > low) & (self.L(V)[:, 2] > back)
        self.F = F = make_face(self.sc, E, Mo, size * hs, self.skin, self.res, lite, lm, pk, tk, brow, bk, lash, gain, [self.P(e) for e in extra], pf, base=(self.base.v, self.base.f), limit=lim, **kw)
        F.S = Scalp(self.sc, self.at, size * 0.4 * hs)
        sk = F.H.skin; self.B.weights(sk, self.sc, 5)
        keep = sstep(low - 0.06, low + 0.02, self.L(sk.v)[:, 1])
        if self.tight:
            keep = keep * self.headness(sk.v)
            keep = np.where(sk['feat'] > 0, 1.0, keep)
            F.H.jw = F.H.jw * keep
        keep = keep[:, None]
        for k in F.K: F.K[k] = sk.k[k] = F.K[k] * keep
        o = sk['ft'] >= 0; sk.a['ao'][o] = 0.55 + 0.45 * sk.a['ao'][o]
        self.body = sk; self.G = Garb(self.B, sk, self.res)
        if self.tight:
            G = self.G; shell0 = G.shell; B = self.B
            def shell(field, *a, **kw):
                s_ = field(sk.v) if callable(field) else field
                hd = self.sc.mask(sk.v, 'head', soft=0.01 * self.k)
                lim = np.minimum((0.5 - hd) * 0.1 * self.k, B.neck + 0.03 * self.k - sk.v[:, 1] + np.maximum(0, np.abs(sk.v[:, 0]) - B.sw) * 2)
                return shell0(np.minimum(s_, lim), *a, **kw)
            G.shell = shell
        return F


    def headness(self, V):
        B = self.B; L = self.L(V)
        return sstep(self.wide * 1.35, self.wide, np.abs(L[:, 0])) * (1 - self.sc.mask(V, 'armL', 'armR', soft=0.02 * self.k))

    def done(self, eye=None, rigid=None, faceR=None, faceAt=(0, -0.03, 0.05), top=None, **kw):
        M, B, F, G = self.M, self.B, self.F, self.G
        sk = F.H.skin
        if G.cover.any():
            keep = ~G.cover[sk.f].all(1) | (sk['feat'][sk.f] > 0).any(1); sk.f = sk.f[keep]
        rg = rigid or (lambda V: sstep(-0.16, -0.08, self.L(V)[:, 1]) * (self.headness(V) if self.tight else 1))
        body = split_face(M, F, eye or dict(iris='#5a3a20', iris2='#8a6038', pupil=0.4), rigid=rg, n_eye=16)
        parts = [body] + [m for m in G.parts if m is not None and len(m.f)]
        hands = self.hands if self.hands is not None else B.hand(self.skin, self.mat, self.res).both()
        if hands is not False: parts.append(hands)
        occlude(parts, 0.25 * self.k, 8, strength=0.6, floor=0.4)
        for m in parts:
            if not any(n.startswith('sk') for n in m.w): B.helpers(M, m)
        hp = []
        for h in self.hair: h = h.copy(); h.tf(None, self.at, self.hs); h.bind('head'); hp.append(h)
        M.add(merge(parts + hp + self.extra), 'body', 'body')
        for n in sorted(set(self.opts) | set(self.hopts)):
            v = list(self.opts.get(n, []))
            for h in self.hopts.get(n, []): h = h.copy(); h.tf(None, self.at, self.hs); h.bind('head'); v.append(h)
            if v: M.add(merge(v), 'body', n, tag=n, opt=True)
        if self.opts or self.hopts: M.meta['merge'] = True
        if self.show: M.meta['show'] = self.show
        mouth = F.H.seam3[0]
        B.sockets(M, top=top if top is not None else (0, B.h, self.at[2]), mouth=mouth)
        B.measure(M, kw.get('headR', F.H.size * 0.45), mouth, kw.get('girth', self.girth), kw.get('style', self.style))
        M.meta['faceR'] = faceR or F.H.size * 0.6; M.meta['faceAt'] = self.P(faceAt)
        if 'look' in kw: M.meta['look'] = kw['look']
        M.meta['classes'] = {'skin': {'rough': 0.58, 'bump': 0.15}, **kw.get('classes', {})}
        if self.pal: M.meta['pal'] = {str(a): c for a, c in self.pal.items()}
        return M


def coat_of(c, V, var=0.07, f=8):
    col_ = np.tile(hexc(c), (len(V), 1)) * (1 + var * noise(V * f, 3))[:, None]
    return col_, (lambda cc, w: col_.__iadd__((hexc(cc) - col_) * np.clip(w, 0, 1)[:, None]))


# ------------------------------------------------------------------ Pinocchio
WOOD, WOOD2 = '#c89a62', '#a87a48'


@builder
def pinocchio():
    M = Model('pinocchio')
    B = Body(h=0.95, k=0.5, hip=0.84, knee=0.46, ankle=0.1, shoulder=1.36, neck=1.42, headj=1.5, sw=0.19, hw=0.1, ua=0.3, fa=0.28, hand=1.2, fthick=1.3,
             pelvis=(0.15, 0.11, 0.11), belly=(0.14, 0.11, 0.11), waist=(0.14, 0.11, 0.11), chest=(0.16, 0.12, 0.12), top=(0.16, 0.1, 0.1), neckr=0.045, far=(0.04, 0.035), foot=(0.3, 0.12))
    B.rig(M); J = B.J; parts = []
    SHIRT, BLUE, YEL = '#e6e2d6', '#2e5a8a', '#d8a828'
    # torso: a turned barrel in a painted shirt
    y0, y1 = B.hip, B.shoulder
    tor = rev([(0.0, y0 + 0.03), (0.06, y0 + 0.035), (0.07, y0 + 0.08), (0.072, y1 - 0.1), (0.08, y1 - 0.03), (0.07, y1 + 0.01), (0.03, y1 + 0.025), (0, y1 + 0.028)], 24, 4, sz=0.78).paint(SHIRT, 'wood')
    param_w(tor, ['spine', 'chest', 'chest2'], tor.v[:, 1], np.array([J['spine'][1], J['chest'][1], J['chest2'][1], J['neck'][1]]), root='hips')
    parts.append(tor)
    shorts = rev([(0.0, y0 - 0.05), (0.05, y0 - 0.045), (0.078, y0 - 0.01), (0.078, y0 + 0.05), (0.074, y0 + 0.075), (0, y0 + 0.08)], 24, 3, sz=0.82).paint(BLUE, 'wood').bind('hips')
    parts.append(shorts)
    for i in range(3):
        parts.append(ball((0, y0 + 0.11 + i * 0.05, 0.058), (0.011, 0.011, 0.007), 10).paint(YEL, 'gloss').bind('chest' if i else 'spine'))
    prof = spline(A([(0.06, y0 + 0.035), (0.07, y0 + 0.08), (0.072, y1 - 0.1), (0.08, y1 - 0.03), (0.07, y1 + 0.01), (0.03, y1 + 0.025)]), per=4)
    for sg in (1, -1):
        x = 0.045; C = []
        for r, y in prof:
            if r < x + 0.004 or y < y0 + 0.07: continue
            C.append((sg * x, y, 0.78 * math.sqrt(r * r - x * x)))
        C = np.array(C); C = np.concatenate([C, [(sg * x, y1 + 0.022, 0)], C[::-1] * [1, 1, -1]]); C = resample(C, 24)
        N = unit((C - [0, (y0 + y1) / 2, 0]) * [0.5, 0.6, 1]); st = band_on(None, C + N * 0.002, N, 0.016, '#2a2a34', 'leather', 0.004); st.transfer(tor, 3, what=('w',)); parts.append(st)
    parts.append(seg(J['neck'] - [0, 0.03, 0], J['head'] + [0, 0.05, 0], 0.022, 0.02, WOOD2, 'wood', 'neck'))
    # collar
    parts.append(rev([(0.05, 0.0), (0.03, 0.012), (0.024, 0.02)], 16).move(0, y1 + 0.018, 0).paint(BLUE, 'wood').bind('chest2'))
    # limbs
    L = []
    a, e, h = J['arm'], J['fore'], J['hand']
    L += [knob(a, 0.024, WOOD2, 'wood', 'armL'), seg(a, mix(a, e, 0.4), 0.03, 0.028, SHIRT, 'wood', 'armL'), seg(mix(a, e, 0.3), e, 0.018, 0.016, WOOD, 'wood', 'armL'),
          knob(e, 0.019, WOOD2, 'wood', 'foreL'), seg(e, h, 0.017, 0.015, WOOD, 'wood', 'foreL', bulge=0.1), knob(h, 0.016, WOOD2, 'wood', 'handL')]
    t, kn, an = J['thigh'], J['shin'], J['foot']
    L += [seg(t + [0, 0.01, 0], mix(t, kn, 0.5), 0.038, 0.034, BLUE, 'wood', 'thighL'), seg(mix(t, kn, 0.4), kn, 0.02, 0.018, WOOD, 'wood', 'thighL'),
          knob(kn, 0.021, WOOD2, 'wood', 'shinL'), seg(kn, an, 0.019, 0.016, WOOD, 'wood', 'shinL', bulge=0.12),
          seg(mix(kn, an, 0.7), an, 0.019, 0.019, '#e8e4d8', 'cloth', 'shinL'), knob(an, 0.018, WOOD2, 'wood', 'footL')]
    shoe = Sculpt(0.3, k=0.015); shoe.ell((an[0], 0.03, an[2] + 0.035), (0.034, 0.032, 0.075)); shoe.ell((an[0], 0.035, an[2] + 0.08), (0.038, 0.034, 0.04)); shoe.cut((0, 0, 0), (0, -1, 0), k=0.005)
    L.append(shoe.mesh(0.005, 500).paint('#7a2a1e', 'gloss').bind('footL'))
    parts.append(join(L).both())
    parts.append(B.hand('#ece8de', 'cloth', 0.7, glove=True).both())

    # head
    s = Sculpt(0.3, k=0.03)
    s.ell((0, 0.0, 0), (0.075, 0.1, 0.08), low=0.12, e=2.3, taper=0.12)
    s.ell((0, -0.07, 0.02), (0.055, 0.05, 0.06), k=0.04)
    s.sym(lambda _: s.ell((0.04, -0.035, 0.05), (0.025, 0.022, 0.022), k=0.03))
    er = 0.019; ex = 0.032; ez = s.front(ex, 0.0)[2] - er * 0.75
    E = Eye((ex, 0.0, ez), er, fwd=(0.2, 0, 1), gaze=(0.05, 0, 1), w=1.0, top=0.7, bot=0.6, lid=0.12, reach=1.5, crease=0.2, almond=0.6, iris=0.5)
    seam = front_seam(s, 0.028, -0.072, 0.006)
    Mo = Mouth(seam, (0, -0.04, -0.01), lip=(0.005, 0.006), full=(0.002, 0.002), reach3=(0.012, 0.025, 0.018), open=0.32, under=0.08)
    lm = lms(s, brow_in=(0.014, 0.03, 0.08), brow_mid=(0.034, 0.036, 0.075), brow_out=(0.054, 0.028, 0.06), cheek=(0.045, -0.04, 0.065), nose=(0, -0.03, 0.09), ala=(0.012, -0.035, 0.085), chin=(0, -0.105, 0.07))
    F = make_face(s, E, Mo, 0.24, WOOD, 0.8, lm=lm, paintkw=dict(lip='#8a4a2a', lipw=0.6, blush='#d0705a', blushw=0.5, mat='wood', mouth='#3a1a10', liner='#3a2414', linerw=0.8),
                  teethkw=dict(n=4), brow='#4a2e18', browkw=dict(w=0.004, th=0.002, mat='plain'), extra=[s.front(0, -0.03), s.front(0, -0.11)])
    # the growing nose
    base = s.front(0, -0.028) - [0, 0, 0.01]; Ln = 0.09
    ts = np.array([0, 0.1, 0.3, 0.5, 0.7, 0.9, 0.97, 1.0]); C = base + np.outer(ts * Ln, [0, -0.08, 1])
    nose = sweep(C, 0.011 - 0.004 * ts - 0.004 * (ts > 0.98), 10).paint(WOOD, 'wood')
    F.ride(nose, 0.0); nose.k['nose'] = np.outer((nose['t'] * 0.22), unit([0, -0.08, 1]))
    at, hsc = A([0, 0.815, 0.005]), 1.05
    add_head(M, F, at, hsc, eye=dict(iris='#3a6a9a', iris2='#7aa0c8', pupil=0.45), n_eye=20)
    # carved hair, ears and hat
    S = Scalp(s, (0, 0.0, 0), 0.1)
    hr = cap(S, hairline(0.42, 0.3, -0.1, -0.6), 0.008, '#5a3a1e', 48, 12, ridge=0.003, nr=24, mat='wood')
    ear = ball(s.hit((0.3, -0.01, -0.005), (-1, 0, 0), 0.3), (0.012, 0.022, 0.018), 10).paint(WOOD, 'wood').both()
    ht = join([paint(rev([(0, 0), (0.12, 0.0), (0.125, 0.01), (0.082, 0.012), (0.065, 0.05), (0.03, 0.095), (0, 0.115)], 28), YEL, 'cloth'),
               paint(lathe([(0.078, 0.012), (0.086, 0.014), (0.08, 0.03), (0.072, 0.032)], 28), '#2e5a8a', 'cloth'), feather((0.075, 0.025, 0), (0.3, 1, -0.5), 0.12, '#c03020')]).tf((-8, 0, 0), (0, 0.05, 0), (1, 1, 1.06))
    hp = join([hr, ear, ht]); hp.tf(None, at, hsc); hp.bind('head'); parts.append(hp)
    occlude(parts, 0.1, 8, strength=0.7)
    M.add(merge(parts), 'body', 'body')
    mouth = F.world(F.H.seam3[0]); B.sockets(M, top=(0, 0.95, 0), mouth=mouth); B.measure(M, 0.1, mouth, 0.2, 'short')
    M.meta.update(faceR=0.15, faceAt=at + [0, -0.02, 0.04])
    M.meta['classes'] = {'wood': {'scale': 6, 'rough': 0.5, 'alb': 0.25}}
    return M


# ------------------------------------------------------------------ pigs
PIG = '#d49a86'


def pig_head(s):
    s.ell((0, -0.01, -0.02), (0.11, 0.105, 0.11), k=0.05)
    s.ell((0, -0.075, 0.0), (0.12, 0.085, 0.105), k=0.05)                       # jowls
    s.cone((0, -0.025, 0.05), (0, -0.04, 0.135), 0.065, 0.042, k=0.04)          # snout
    s.ell((0, -0.105, 0.075), (0.062, 0.04, 0.065), k=0.03)                     # chin
    s.sym(lambda _: s.ell((0.048, 0.02, 0.07), (0.03, 0.028, 0.022), k=0.03))


@builder
def pig():
    f = Beast('pig', 0.95, pig_head, (0, 0.79, 0.03), 1.15, PIG, 'skin', hip=0.6, knee=0.33, ankle=0.12, shoulder=1.16, neck=1.26, headj=1.36, sw=0.27, hw=0.16, ua=0.27, fa=0.24, hand=1.2, fingers=0,
              pelvis=(0.27, 0.22, 0.21), belly=(0.32, 0.3, 0.23), waist=(0.31, 0.29, 0.22), chest=(0.28, 0.23, 0.21), top=(0.25, 0.19, 0.19),
              neckr=0.2, neckz=-0.02, necktop=0.0, necktaper=0.9, delt=0.1, uar=(0.09, 0.07), far=(0.07, 0.05), thr=(0.14, 0.09), shr=(0.085, 0.055), calf=0.0, trap=0.0, stance=0.03, blend=2.2, feet=False)
    B, s = f.B, f.sc
    er = 0.02; q = f.P(0.048, 0.02, 0); ez = f.L(s.front(q[0], q[1]))[2] - er * 0.95
    E = f.eye((0.048, 0.02, ez), er, fwd=(0.3, 0, 1), gaze=(0.12, 0, 1), w=0.95, top=0.55, bot=0.42, lid=0.14, reach=1.6, crease=0.5, iris=0.55)
    Mo = f.mouth(f.seam((0, -0.098, 0.07), 1.2, 8, -0.05, 0.25, 0.01), (0, -0.05, -0.02), (0.007, 0.008), (0.003, 0.004), (0.014, 0.03, 0.025), open=0.38, under=0.08, archl=0.06, cavh=0.022)
    def coat(V, N, L):
        c, t = coat_of(PIG, V, 0.04, 12)
        t('#e2ae9c', sstep(0.2, 0.9, N[:, 2]) * sstep(0.14, 0.04, np.abs(V[:, 0])) * sstep(0.62, 0.5, V[:, 1]) * 0.6)
        t('#d08078', np.exp(-(((L * [1, 1, 1] - [0, -0.05, 0.08]) * [0, 1, 1]) ** 2).sum(1) / 0.002) * (np.abs(L[:, 0]) > 0.05) * 0.3)
        return c
    F = f.build(E, Mo, 0.3, dict(brow_in=(0.028, 0.052, 0.09), brow_mid=(0.05, 0.058, 0.085), brow_out=(0.074, 0.048, 0.07), cheek=(0.08, -0.05, 0.07), nose=(0, -0.03, 0.18), ala=(0.045, -0.045, 0.16), chin=(0, -0.13, 0.12)),
                coat, dict(lip='#b87068', lipw=0.5, blushw=0.3), dict(n=4), '#8a5a48', dict(w=0.005, th=0.0025), extra=[(0, -0.03, 0.17), (0, -0.14, 0.1)], low=-0.18)
    n = Sculpt(0.2, k=0.01)
    n.cyl((0, -0.04, 0.12), (0, -0.04, 0.178), 0.04, 0.05, rnd=0.01)
    n.sym(lambda _: n.ell((0.019, -0.04, 0.18), (0.009, 0.014, 0.016), op='sub', k=0.004))
    d = n.mesh(0.003, 900); d.v[:, 1] = -0.04 + (d.v[:, 1] + 0.04) * 0.82; d.paint(PIG, 'skin')
    d.tint('#cc7a72', sstep(0.14, 0.175, d.v[:, 2]))
    Vm = d.v.copy(); Vm[:, 0] = np.abs(Vm[:, 0]); d.tint('#5a2828', sstep(0.016, 0.008, np.linalg.norm((Vm - [0.019, -0.04, 0.17]) * [1.3, 0.9, 0.6], axis=1)))
    d.tf(None, f.at, f.hs); F.follow(d, k=8, rigid=True, only=('sneer', 'upperUp', 'cheek'))
    f.hands = hoof_hand(B, '#5a4038', PIG); f.add(trotter(B, '#5a4038'))
    ear, C = leaf_ear((0.07, 0.05, -0.03), (0.8, 0.6, 0.1), 0.12, 0.045, PIG, '#c88078', face=(0.3, 0.2, 1), cup=0.4, th=0.008, bend=(0.02, -0.03, 0.04),
                      prof=lambda t: (0.6 + 0.6 * np.sin(np.pi * t * 0.9)) * (1 - t ** 2.5) + 0.03)
    ears(f, ear, C, up=(0, 0, 0.3), down=(0.3, 0, -0.6))
    t = np.linspace(0, 1, 30); p0 = A([0, B.hip + 0.03, -B.pelvis[2] + 0.01])
    C = p0 + np.stack([0.02 * np.sin(t * 14) * (t > 0.2), 0.02 * np.cos(t * 14) * (t > 0.2) + 0.02 * t, -0.07 * t], 1)
    f.add(sweep(C, 0.009 - 0.005 * t, 6), PIG, 'skin', 'hips')
    cap_ = lambda m: m.tf((-10, 0, 0), (0, 0.075, -0.02), 0.95)
    with f.opt('straw', True):
        f.hair.append(cap_(join([paint(rev([(0, 0), (0.11, -0.008), (0.114, 0.0), (0.07, 0.012), (0.065, 0.06), (0.04, 0.075), (0, 0.078)], 24), '#d8b860', 'straw'),
                                 paint(lathe([(0.068, 0.012), (0.074, 0.014), (0.072, 0.03), (0.066, 0.032)], 24), '#a83a2a', 'cloth')])))
    with f.opt('sticks'):
        f.hair.append(cap_(join([paint(rev([(0, 0), (0.1, 0.0), (0.1, 0.01), (0.072, 0.015), (0.07, 0.07), (0.05, 0.085), (0, 0.088)], 20), '#e8e0cc', 'cloth'),
                                 paint(lathe([(0.07, 0.015), (0.077, 0.017), (0.076, 0.035), (0.07, 0.037)], 20), '#5a7a3a', 'cloth')])))
    with f.opt('bricks'):
        f.hair.append(cap_(join([paint(rev([(0, 0), (0.075, 0.0), (0.08, 0.03), (0.06, 0.065), (0, 0.078)], 20), '#9a4a32', 'cloth'),
                                 paint(lathe([(0.074, -0.005), (0.084, 0.0), (0.084, 0.02), (0.076, 0.022)], 20), '#6a3424', 'cloth'),
                                 paint(ball((0, 0.01, 0.1), (0.06, 0.008, 0.05), 12, R=(10, 0, 0)), '#6a3424', 'cloth')])))
    return f.done(eye=dict(iris='#4a6a8a', iris2='#8aa8c0', pupil=0.42), girth=0.8, style='short', headR=0.14, faceR=0.19, faceAt=(0, -0.04, 0.06), look=dict(scatter=[1.0, 0.5, 0.45]))



def eye_on(f, x, y, r, sink=0.9, **kw):
    q = f.P(x, y, 0); z = f.L(f.sc.front(q[0], q[1]))[2] - r * sink
    return f.eye((x, y, z), r, **kw)


def nose_tip(f, c, r, colr='#1e1a1a', mat='gloss'):
    d = ball(c, r, 14).paint(colr, mat); d.tf(None, f.at, f.hs)
    return f.F.follow(d, k=8, rigid=True, only=('sneer', 'upperUp'))


def paw(B, c, mat='fur', claw='#2a2420'):
    return B.hand(c, mat, 0.6, claw=claw).both()


ROUND_EAR = lambda t: 0.55 + 0.45 * np.sin(np.pi * np.clip(t * 0.95 + 0.05, 0, 1)) ** 0.5 - 0.5 * t ** 8


# ------------------------------------------------------------------ wolf
WOLF, WOLFP, WOLFD = '#7e746c', '#cfc6b8', '#564c46'


def wolf_head(s):
    s.ell((0, 0.0, -0.03), (0.105, 0.1, 0.11), k=0.05)
    s.sym(lambda _: s.ell((0.075, -0.05, -0.03), (0.065, 0.065, 0.075), k=0.04))
    s.loft([(0, -0.02, 0.0, 0.08, 0.07, 0.09), (0, -0.04, 0.1, 0.058, 0.05, 0.075), (0, -0.05, 0.18, 0.046, 0.04, 0.062), (0, -0.052, 0.225, 0.038, 0.034, 0.05)], front=(0, 1, 0), k=0.04)
    s.sym(lambda _: s.ell((0.048, 0.045, 0.06), (0.035, 0.018, 0.03), k=0.025))
    s.sym(lambda _: s.ell((0.05, 0.012, 0.06), (0.03, 0.028, 0.025), k=0.03))


@builder
def wolf():
    f = Beast('wolf', 1.9, wolf_head, (0, 1.66, 0.05), 1.4, WOLF, 'fur', res=0.75, wide=0.14, k=1.0, hip=0.88, knee=0.48, ankle=0.1, shoulder=1.4, neck=1.47, headj=1.55, sw=0.19, hw=0.1, ua=0.3, fa=0.28,
              hand=1.25, fingers=3, fthick=1.4, pelvis=(0.16, 0.11, 0.11), belly=(0.16, 0.13, 0.1), waist=(0.15, 0.12, 0.1), chest=(0.18, 0.14, 0.12), top=(0.17, 0.1, 0.1),
              neckr=0.09, neckz=0.0, necktop=0.05, delt=0.06, uar=(0.05, 0.04), far=(0.042, 0.032), thr=(0.09, 0.055), shr=(0.052, 0.036), foot=(0.3, 0.12), hunch=0.03, trap=0.05)
    B = f.B
    E = eye_on(f, 0.052, 0.012, 0.024, 0.85, fwd=(0.4, 0, 1), gaze=(0.2, 0, 1), w=1.0, top=0.45, bot=0.36, tilt=0.15, lid=0.14, reach=1.6, crease=0.6, iris=0.58)
    Mo = f.mouth(f.seam((0, -0.082, 0.14), 1.6, 10, -0.02, 0.14, 0.05, 0.4), (0, -0.04, -0.03), (0.008, 0.009), (0.003, 0.003), (0.02, 0.025, 0.03), open=0.4, corner=0.3,
                 inward=(0, 0.05, -1), archw=0.03, archl=0.14, cavh=0.022, set=0.015, thick=0.01, under=0.08, unit=0.05, archp=2.6)
    def coat(V, N, L):
        c, t = coat_of(WOLF, V, 0.1, 9)
        t(WOLFD, sstep(0.2, 0.9, N[:, 1]) * 0.5 + sstep(-0.2, -0.9, N[:, 2]) * 0.4)
        t(WOLFP, sstep(-0.05, -0.075, L[:, 1]) * sstep(0.0, 0.08, L[:, 2]) * sstep(-0.25, -0.15, L[:, 1]) * 0.9)
        t(WOLFP, sstep(0.3, 0.8, N[:, 2]) * sstep(0.1, 0.03, np.abs(V[:, 0])) * sstep(1.3, 1.45, V[:, 1]) * sstep(1.6, 1.52, V[:, 1]) * 0.8)
        return c
    F = f.build(E, Mo, 0.34, dict(brow_in=(0.025, 0.05, 0.09), brow_mid=(0.052, 0.058, 0.085), brow_out=(0.082, 0.045, 0.06), cheek=(0.085, -0.05, 0.05), nose=(0, -0.03, 0.26), ala=(0.035, -0.045, 0.23), chin=(0, -0.11, 0.18)),
                coat, dict(lip='#2a2220', lipw=0.9, blushw=0, linerw=0.8), dict(n=6, canine=1.0, point=0.4, h=0.018, span=0.8), '#3a322e', dict(w=0.007, th=0.004),
                extra=[(0, -0.03, 0.25), (0, -0.12, 0.12), (0, 0.08, 0.05)], low=-0.2, back=-0.05, up=(0, 1, -0.6), front=(0, 0.4, 1))
    nose_tip(f, (0, -0.035, 0.255), (0.032, 0.024, 0.024))
    ear, C = leaf_ear((0.07, 0.06, -0.04), (0.55, 1, 0.0), 0.14, 0.048, WOLF, '#b89a90', face=(0.3, 0, 1), cup=0.5, th=0.01, mat='fur', tip=WOLFD,
                      prof=lambda t: (0.7 + 0.4 * np.sin(np.pi * t)) * (1 - t ** 1.8) + 0.03)
    ears(f, ear, C, up=(0, 0, 0.25), down=(-0.4, 0, -0.9))
    # ruff
    ruff = []
    for i in range(5):
        a = A([0.1, -0.02 - i * 0.02, -0.01 - i * 0.008]); d = unit([1, -0.3 - i * 0.25, -0.5])
        ruff.append(lock([a, a + d * 0.04, a + d * 0.075 + [0, -0.015, 0]], 0.022, 0.5, col=WOLF if i % 2 else WOLFP, up=(0, 0, 1), mat='fur', rows=5))
    f.hair.append(join(ruff).both())
    f.hands = paw(B, WOLF)
    # nightgown and cap
    GOWN = '#dcaeaa'
    f.top = f.shirt(GOWN, 'linen', 1.7, hem_u=0.4, v=0, off=0.014, neck=B.neckr * 1.2, loose=0.02, worn=0.05)
    f.cuff('#f2ece4', 1.6, 1.75, 'lace', off=0.03)
    f.collar('#f2ece4', 'lace', 0.02, 0.04, off=0.02, y=B.neck - 0.05)
    f.skirt(GOWN, 'linen', top_u=0.55, hem_y=0.3, flare=0.12, off=0.03, fold=0.02)
    f.band(f.sk, '#f2ece4', 'lace', 0.05)
    f.buttons('#f2ece4', 0.85, 0.6, 3, 0.012, 0.03, mat='gloss')
    p, _ = f.on(0.93, 0, 0.05)
    f.add(join([ball(p, 0.015, 8)] + [ball(p + [sg * 0.035, 0, 0], (0.035, 0.02, 0.01), 8) for sg in (1, -1)]), '#c85a70', 'silk', 'chest2')
    bon = rev([(0.0, 0.0), (0.1, 0.0), (0.125, 0.04), (0.11, 0.09), (0.05, 0.12), (0, 0.125)], 28).paint('#efe6e0', 'linen')
    th = np.arange(60) / 60 * TAU; r = 0.115 + 0.008 * np.sin(th * 20)
    frill = sweep(np.stack([np.sin(th) * r, 0.005 + 0 * th, np.cos(th) * r], 1), 0.014, 6, closed=True).paint('#f6f0ea', 'lace')
    f.hair.append(join([bon, frill]).tf((-40, 0, 0), (0, 0.06, -0.09), 0.8))
    tail(f, [(0, B.hip, -0.1), (0, B.hip - 0.1, -0.35), (0, B.hip - 0.35, -0.55), (0, B.hip - 0.6, -0.6)], 0.05, 0.02, WOLF, prof=lambda t: 0.03 + 0.05 * np.sin(np.pi * t * 0.95 + 0.1))
    return f.done(eye=dict(iris='#b08a30', iris2='#e0c060', pupil=0.38), girth=0.35, style='m', headR=0.19, faceR=0.28, faceAt=(0, -0.03, 0.08), classes={'fur': {'scale': 6}})


# ------------------------------------------------------------------ mouse (authored ten times life size)
MOUSE = '#e4e0da'


def mouse_head(s):
    s.ell((0, 0.0, -0.03), (0.13, 0.12, 0.14), k=0.06)
    s.cone((0, -0.02, 0.04), (0, -0.06, 0.24), 0.1, 0.035, k=0.05)
    s.ell((0, -0.1, 0.08), (0.07, 0.05, 0.1), k=0.04)
    s.sym(lambda _: s.ell((0.07, -0.06, 0.03), (0.06, 0.06, 0.07), k=0.04))


@builder
def mouse():
    f = Beast('mouse', 1.6, mouse_head, (0, 1.28, 0.06), 1.3, MOUSE, 'fur', res=0.65, wide=0.14, tris=6000, k=1.0, hip=0.55, knee=0.3, ankle=0.08, shoulder=1.0, neck=1.08, headj=1.16, sw=0.17, hw=0.12, ua=0.2, fa=0.18,
              hand=1.3, fingers=3, fthick=1.2, pelvis=(0.22, 0.18, 0.18), belly=(0.24, 0.22, 0.18), waist=(0.22, 0.2, 0.17), chest=(0.18, 0.15, 0.15), top=(0.15, 0.12, 0.12),
              neckr=0.12, neckz=0.02, necktop=0.03, delt=0.06, uar=(0.05, 0.04), far=(0.04, 0.03), thr=(0.11, 0.06), shr=(0.055, 0.035), calf=0, foot=(0.28, 0.1), trap=0.04, blend=1.5, stance=0.03)
    B = f.B
    E = eye_on(f, 0.065, 0.02, 0.03, 0.8, fwd=(0.5, 0, 1), gaze=(0.25, 0, 1), top=0.6, bot=0.5, lid=0.12, reach=1.5, crease=0.3, iris=0.7)
    Mo = f.mouth(f.seam((0, -0.105, 0.13), 1.2, 8, -0.05, 0.2, 0.02, 0.4), (0, -0.06, -0.03), (0.008, 0.009), (0.003, 0.003), (0.016, 0.03, 0.03), open=0.4, under=0.08, archl=0.07, cavh=0.025)
    def coat(V, N, L):
        c, t = coat_of(MOUSE, V, 0.04, 8)
        t('#f2eee8', sstep(0.3, 0.9, N[:, 2]) * sstep(1.1, 0.9, V[:, 1]) * 0.6)
        t('#e0a8a8', sstep(0.12, 0.05, V[:, 1]))
        return c
    F = f.build(E, Mo, 0.4, dict(brow_in=(0.035, 0.065, 0.12), brow_mid=(0.065, 0.072, 0.11), brow_out=(0.1, 0.06, 0.08), cheek=(0.1, -0.06, 0.08), nose=(0, -0.06, 0.28), ala=(0.03, -0.07, 0.25), chin=(0, -0.14, 0.14)),
                coat, dict(lip='#c89090', lipw=0.6, blushw=0.2), dict(n=1, sizes=[1.0], span=0.25, h=0.03, lower=False), '#a8a098', dict(w=0.007, th=0.004), extra=[(0, -0.06, 0.27), (0, -0.15, 0.12)], low=-0.2)
    nose_tip(f, (0, -0.055, 0.275), (0.03, 0.025, 0.025), '#d88088')
    for i in range(3):
        a = A([0.03, -0.07 + i * 0.008 - 0.008, 0.22]); b = a + [0.16, (i - 1) * 0.04, -0.02]
        f.hair.append(sweep(np.array([a, mix(a, b, 0.5) + [0, 0.01, 0], b]), [0.004, 0.003, 0.001], 3).paint('#f8f8f8', 'plain').both())
    # dark glasses
    g = []
    for sg in (1, -1):
        c = A([sg * 0.072, 0.03, 0.16]); R = look((sg * 0.3, 0, 1))
        g.append(ball(c, (0.045, 0.04, 0.01), 14, R=R).paint('#141418', 'gloss'))
        th = np.arange(16) / 16 * TAU; ring = c + np.stack([np.cos(th) * 0.046, np.sin(th) * 0.041, 0 * th], 1) @ R.T
        g.append(sweep(ring, 0.006, 5, closed=True).paint('#2a2a30', 'metal'))
        g.append(sweep(np.array([c + [sg * 0.045, 0.01, -0.015], (sg * 0.135, 0.03, 0.05), (sg * 0.13, 0.03, -0.03)]), 0.005, 4).paint('#2a2a30', 'metal'))
    g.append(sweep(np.array([(-0.03, 0.04, 0.175), (0, 0.05, 0.185), (0.03, 0.04, 0.175)]), 0.006, 4).paint('#2a2a30', 'metal'))
    f.hair.append(join(g))
    ear, C = leaf_ear((0.08, 0.07, -0.06), (0.7, 0.8, -0.1), 0.17, 0.085, MOUSE, '#e0a0a4', face=(0.4, 0, 1), cup=0.25, th=0.012, prof=ROUND_EAR, mat='skin')
    ears(f, ear, C, up=(0, 0, 0.2), down=(-0.3, 0, -0.6))
    f.hands = B.hand('#e0a8a8', 'skin', 0.5).both()
    tail(f, [(0, 0.5, -0.15), (0, 0.3, -0.45), (0.1, 0.08, -0.8), (0.35, 0.05, -1.1)], 0.035, 0.008, '#d8a0a0', 'skin', n=6, rows=16, stiff=0.2, grav=0.1)
    with f.opt('cane', True):
        h = (B.J['hand'] + [0.1, -0.04, 0]) * [-1, 1, 1]
        C = np.array([h - [0, 0, 0.1], h + [0, 0, 0.9]])
        f.add(join([sweep(C, 0.018, 6).paint('#f4f4f0', 'gloss'), sweep(np.array([h + [0, 0, 0.75], h + [0, 0, 0.95]]), 0.02, 6).paint('#c02020', 'gloss')]), bone='handR')
    M = f.done(eye=dict(iris='#2a2020', iris2='#4a3a3a', pupil=0.6), girth=0.6, style='short', headR=0.2, faceR=0.3, faceAt=(0, -0.03, 0.1), classes={'fur': {'scale': 5}})
    return M.rescale(0.1)


# ------------------------------------------------------------------ bears
def bear_head(s):
    s.ell((0, 0.0, -0.03), (0.15, 0.14, 0.14), k=0.06)
    s.sym(lambda _: s.ell((0.08, -0.07, -0.01), (0.08, 0.08, 0.1), k=0.05))
    s.cone((0, -0.04, 0.06), (0, -0.06, 0.19), 0.075, 0.055, k=0.04)
    s.ell((0, -0.125, 0.12), (0.055, 0.035, 0.08), k=0.03)
    s.sym(lambda _: s.ell((0.06, 0.045, 0.09), (0.04, 0.02, 0.03), k=0.03))


def bear(look):
    baby, mama = look == 'baby', look == 'mama'
    fur, pale = {'papa': ('#6e4c30', '#b89268'), 'mama': ('#7c5636', '#c4a074'), 'baby': ('#8e6440', '#d0ae84')}[look]
    hs = 1.4 if not baby else 1.75
    at = (0, 1.68, 0.08) if not baby else (0, 1.62, 0.08)
    f = Beast('bear_' + look, 1.9, bear_head, at, hs, fur, 'fur', res=0.65, wide=0.16, tris=8000, k=1.0, hip=0.7, knee=0.39, ankle=0.1, shoulder=1.3, neck=1.42, headj=1.52, sw=0.3, hw=0.17, ua=0.32, fa=0.3,
              hand=1.7, fingers=3, fthick=1.6, flen=0.8, pelvis=(0.3, 0.24, 0.22), belly=(0.35, 0.32, 0.24), waist=(0.34, 0.3, 0.24), chest=(0.32, 0.25, 0.24), top=(0.27, 0.18, 0.2),
              neckr=0.14 * hs / 1.4, neckz=0.02, necktop=0.05, delt=0.13, uar=(0.12, 0.1), far=(0.1, 0.08), thr=(0.16, 0.12), shr=(0.115, 0.1), calf=0, foot=(0.34, 0.18), trap=0.08, stance=0.03, blend=1.8, hunch=0.03)
    B = f.B
    E = eye_on(f, 0.062, 0.015, 0.022 if not baby else 0.027, 0.85, fwd=(0.3, 0, 1), gaze=(0.12, 0, 1), top=0.55, bot=0.42, lid=0.14, reach=1.6, crease=0.5, iris=0.6)
    Mo = f.mouth(f.seam((0, -0.105, 0.14), 1.4, 9, -0.05, 0.2, 0.03, 0.4), (0, -0.06, -0.03), (0.009, 0.01), (0.003, 0.004), (0.018, 0.03, 0.03), open=0.4, under=0.1, archw=0.04, archl=0.1, cavh=0.028, unit=0.05, inward=(0, 0.05, -1))
    def coat(V, N, L):
        c, t = coat_of(fur, V, 0.1, 7)
        t(pale, sstep(0.1, 0.15, L[:, 2]) * sstep(0.0, -0.03, L[:, 1]) * sstep(-0.2, -0.16, L[:, 1]))
        t(pale, sstep(0.4, 0.95, N[:, 2]) * sstep(0.22, 0.1, np.abs(V[:, 0])) * sstep(1.3, 1.15, V[:, 1]) * sstep(0.6, 0.8, V[:, 1]) * 0.45)
        return c
    F = f.build(E, Mo, 0.4, dict(brow_in=(0.035, 0.055, 0.12), brow_mid=(0.065, 0.062, 0.115), brow_out=(0.095, 0.05, 0.095), cheek=(0.11, -0.06, 0.09), nose=(0, -0.04, 0.25), ala=(0.04, -0.06, 0.22), chin=(0, -0.15, 0.16)),
                coat, dict(lip='#3a2a24', lipw=0.8, blushw=0, linerw=0.8), dict(n=5, canine=0.6, h=0.016), '#3a2818', dict(w=0.008, th=0.005), lash=0.5 if mama else 0,
                extra=[(0, -0.04, 0.24), (0, -0.16, 0.12)], low=-0.2, lite=not baby)
    nose_tip(f, (0, -0.04, 0.24), (0.04, 0.028, 0.026))
    ear, C = leaf_ear((0.1, 0.09, -0.05), (0.6, 0.8, 0), 0.09, 0.05, fur, pale, face=(0.3, 0, 1), cup=0.35, th=0.016, prof=ROUND_EAR, mat='fur')
    ears(f, ear, C, up=(0, 0, 0.2), down=(0, 0, -0.5))
    f.hands = paw(B, fur)
    f.add(ball((0, B.hip + 0.05, -B.pelvis[2] - 0.02), 0.07, 10), fur, 'fur', 'hips')
    if mama:
        f.skirt(fur, 'fur', top_u=0.4, hem_y=0.4, flare=0.04, off=0.0, rig=False, fold=0.0)
        f.G.parts.remove(f.sk)
        f.overskirt('#e8e0cc', width=0.8, length=0.9, off=0.03, bib=True)
        f.belt('#e8e0cc', 0.4, h=0.04, off=0.02, buckle=None, mat='linen')
        f.hair.append(hat('bow', '#c04a5a').tf(None, (0.05, 0.0, 0.0), 1.2))
    elif baby:
        p, _ = f.on(0.95, 0, 0.04)
        f.add(join([ball(p, 0.03, 8)] + [ball(p + [sg * 0.07, 0, -0.01], (0.07, 0.045, 0.025), 10) for sg in (1, -1)]), '#3a6aa8', 'silk', 'chest2')
    else:
        f.vest('#5a6a3a', 'cloth', hem_u=0.2, off=0.025, gap=0.1, v=0.2, th=0.012)
        f.buttons('#c8a040', 0.6, 0.3, 3, 0.015, 0.035, ang=0.42)
    M = f.done(eye=dict(iris='#4a2c18', iris2='#7a5030', pupil=0.45), girth=0.9, style='short' if baby else 'ogre', headR=0.22 * hs / 1.4, faceR=0.32 * hs / 1.4, faceAt=(0, -0.04, 0.08), classes={'fur': {'scale': 5}})
    if baby: M.rescale(0.9 / 1.9)
    elif mama: M.rescale(1.7 / 1.9)
    return M


@builder
def bear_papa(): return bear('papa')


@builder
def bear_mama(): return bear('mama')


@builder
def bear_baby(): return bear('baby')


if __name__ == '__main__':
    main()
