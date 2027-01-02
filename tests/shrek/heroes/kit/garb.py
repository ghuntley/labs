"""Clothing built over a Body: fitted shells, draped tubes, skirts, belts and trims."""
import math, numpy as np
from sdf import *
from geo import *


def folds(V, axis_o, axis_d, n=9, amp=0.01, seed=0, sharp=1.0, wob=0.6):
    """Fold displacement around an axis: returns per-point radial offset."""
    axis_d = unit(axis_d); F = frame(axis_d, (0, 0, 1) if abs(axis_d[2]) < 0.9 else (0, 1, 0))
    q = (V - A(axis_o)) @ F; th = np.arctan2(q[:, 0], q[:, 2]); y = q[:, 1]
    nz = noise(np.stack([np.cos(th) * 1.5 + seed, y * 3 / max(amp * 30, 0.05) * 0.3, np.sin(th) * 1.5], 1), 2)
    ph = th * n + nz * wob * 3 + seed
    w = np.sin(ph) + 0.35 * np.sin(ph * 2.0 + 1.3 + nz * 2)
    w = np.sign(w) * np.abs(w) ** sharp
    return w * amp * (0.65 + 0.5 * noise(V / (amp * 25 + 1e-6) + seed, 2))


def wrinkles(V, along, freq=30, amp=0.006, seed=0):
    """Compression wrinkles running across the `along` axis."""
    d = unit(along); s = V @ d
    nz = noise(V * freq * 0.12 + seed, 2)
    return amp * np.sin(s * freq * TAU / 6.28 * 3 + nz * 5) * (0.5 + 0.5 * noise(V * freq * 0.2 + seed + 7, 1))


class Garb:
    """Dresses a Body whose base mesh is `skin` (weighted)."""

    def __init__(self, body, skin, res=1.0):
        self.b, self.skin, self.res = body, skin, res; self.k = body.k; self.parts = []
        self.cover = np.zeros(len(skin), bool)
        self.sc = body.sc

    def add(self, m, col=None, mat=None, weigh=True, **kw):
        if m is None or not len(m.f): return m
        if col is not None or mat is not None: m.paint(col, mat, **kw)
        if weigh and not m.w: self.weigh(m)
        self.parts.append(m); return m

    def weigh(self, m, k=6):
        m.w = {}; m.transfer(self.skin, k, what=('w',)); return m

    # ---- region helpers: positive inside
    def X(self, V=None): return np.abs((self.skin.v if V is None else V)[:, 0])

    def region(self, *names, V=None):
        return self.sc.mask(self.skin.v if V is None else V, *names, soft=0.01 * self.k)

    def limb(self, V=None):
        V = self.skin.v if V is None else V
        return self.region('armL', 'armR', V=V)

    # ---- fitted shell cut from the body surface
    def shell(self, field, off=0.012, col='#808080', mat='cloth', th=0.008, lip=0.0, hide=True, disp=None, relax=2, src=None, sub=0):
        """field(V)->signed (>0 keeps). off in metres (already scaled) or fn(V)."""
        base = src or self.skin
        s = field(base.v) if callable(field) else field
        if hide and src is None: self.cover |= s > 0.03 * self.k
        m = clip(base, s)
        if not len(m.f): return m
        if relax: 
            bv = np.zeros(len(m)); bv[np.unique(boundary(m.f))] = 1
            # smooth only along the cut edge
            e = boundary(m.f)
            for _ in range(relax):
                acc = np.zeros_like(m.v); cnt = np.zeros(len(m))
                np.add.at(acc, e[:, 0], m.v[e[:, 1]]); np.add.at(acc, e[:, 1], m.v[e[:, 0]]); np.add.at(cnt, e[:, 0], 1); np.add.at(cnt, e[:, 1], 1)
                i = cnt > 0; m.v[i] = 0.5 * m.v[i] + 0.5 * acc[i] / cnt[i, None]
        n = self.sc.n(m.v, 0.01 * self.k) if src is None else m.n
        d = off(m.v) if callable(off) else np.full(len(m), off)
        if disp is not None: d = d + disp(m.v, n)
        m.v = m.v + n * np.asarray(d)[:, None]
        m.a = {k: v for k, v in m.a.items() if k in ('duv',)}
        m.paint(col, mat)
        m.meta['shell'] = True
        out = hem(m, th, lip) if th else m
        out.meta['open'] = m
        self.parts.append(out); return out

    # ---- radial sampling of the body around a vertical axis
    def radii(self, ys, n=32, zc=0.0, sc=None, a0=0.0, arc=TAU, xc=0.0, far=None):
        sc = sc or self.torso_sc()
        full = arc >= TAU - 1e-6
        th = a0 + (np.arange(n) / n * TAU if full else np.linspace(0, arc, n + 1))
        Y, T = np.meshgrid(ys, th, indexing='ij')
        zc = np.broadcast_to(np.asarray(zc, float), np.shape(ys))[:, None] * np.ones_like(Y)
        D = np.stack([np.sin(T), np.zeros_like(T), np.cos(T)], -1); O = np.stack([np.full_like(T, xc), Y, zc], -1)
        far = far or self.b.h * 0.6
        r = sc.ray(O + D * far, -D, far)
        r = np.where(r < 0, 0, far - r)
        return th, r, O, D

    def torso_sc(self):
        if not hasattr(self, '_t'): self._t = self.b.sculpt(arms=False, legs=True, feet=False, neck=True, extra=self.b.P.get('extra'))
        return self._t

    def drape(self, y0, y1, rows=16, n=40, off=0.015, flare=0.0, hang=True, col='#808080', mat='cloth', fold=0.0, nf=11, seed=0, zc=0.0, a0=0.0, arc=TAU,
              th=0.008, shape=None, sc=None, ease=None, mins=None, top_in=True, weigh=True, hemwave=0.0, power=1.5, sx=1.0):
        """A tube hanging from y0 (top) to y1 (bottom) around the trunk. Cloth falls from the widest point above."""
        full = arc >= TAU - 1e-6
        t = np.linspace(0, 1, rows); ys = y0 + (y1 - y0) * t
        n = max(10, int(n * self.res ** 0.7)); 
        th_, r, O, D = self.radii(ys, n, zc, sc, a0, arc)
        from scipy import ndimage
        r = ndimage.uniform_filter1d(r, 3, axis=1, mode='wrap' if full else 'nearest')
        o = off(t)[:, None] if callable(off) else off
        R = r + o
        if hang is not False and hang is not None:
            slope = 0.0 if hang is True else hang       # how fast cloth may tuck back in per metre of drop
            for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1] - slope * abs(ys[i] - ys[i - 1]))
        fl = flare(t) if callable(flare) else flare * t ** power
        R = R + np.asarray(fl)[:, None]
        if mins is not None: R = np.maximum(R, mins(t)[:, None])
        T = np.broadcast_to(th_, R.shape); TT = np.broadcast_to(t[:, None], R.shape)
        if shape is not None: R = R + shape(T, TT)
        if fold:
            rng = np.random.default_rng(seed); ph = rng.uniform(0, 6, 4)
            w = np.sin(T * nf + ph[0] + 0.8 * np.sin(T * 3 + ph[1]) + TT * 1.5) * 0.7 + 0.3 * np.sin(T * (2 * nf + 1) + ph[2] - TT * 2)
            amp = fold * (0.15 + 0.85 * TT ** 1.2) * (0.7 + 0.3 * np.sin(T * 2 + ph[3]))
            R = R + w * amp
        P = O + D * R[..., None]
        P[..., 0] *= 1 + (sx - 1) * TT
        if hemwave: P[..., 1] += hemwave * np.sin(T * nf + 1) * TT ** 3
        circ = TAU * R.mean()
        uv = np.stack([T / TAU * circ, TT * abs(y1 - y0)], -1)
        m = grid(P[::-1], close_u=full, uv=uv[::-1])       # bottom-up so faces point out
        m.a['t'] = 1 - m.a['t']; m.a['ang'] = T[::-1].ravel()
        m.paint(col, mat)
        if fold: m.a['ao'] = np.clip(1 - 0.35 * np.clip(-(w[::-1].ravel()), 0, 1) * TT[::-1].ravel(), 0, 1)
        if weigh: self.weigh(m)
        self.last = dict(P=P, t=t, th=th_, R=R)
        out = hem(m, th, th * 3) if th else m
        out.meta['open'] = m; out.meta['grid'] = P
        self.parts.append(out); return out

    def sleeve(self, x0, x1, rows=10, n=16, off=0.012, flare=0.0, col='#808080', mat='cloth', fold=0.0, nf=7, th=0.006, limb='arm', seed=0, sc=None, puff=0.0, side=True, drop=0.0, cap=False):
        """Tube along the left arm (x from x0 to x1) or leg (y from x0 down to x1), mirrored."""
        b = self.b; sc = sc or self.sc; n = max(8, int(n * self.res ** 0.7))
        t = np.linspace(0, 1, rows); s = x0 + (x1 - x0) * t
        if limb == 'arm':
            c = b.J['arm']; C = np.stack([s, np.full(rows, c[1]), np.full(rows, c[2])], 1); U, W = A([0, 1, 0]), A([0, 0, 1])
        else:
            hp, kn, an = b.J['thigh'], b.J['shin'], b.J['foot']
            C = np.stack([np.interp(-s, [-hp[1], -kn[1], -an[1]], [hp[0], kn[0], an[0]]), s, np.interp(-s, [-hp[1], -kn[1], -an[1]], [hp[2], kn[2], an[2]])], 1); U, W = A([0, 0, 1]), A([1, 0, 0])
        th_ = np.arange(n) / n * TAU
        D = np.cos(th_)[None, :, None] * U + np.sin(th_)[None, :, None] * W; D = np.broadcast_to(D, (rows, n, 3)); O = np.broadcast_to(C[:, None], D.shape)
        far = (max(b.uar[0], b.delt) if limb == 'arm' else b.thr[0]) * 2.2
        r = sc.ray(O, D, far, 1); r = np.where(r <= 0, far * 0.3, r)
        o = off(t)[:, None] if callable(off) else off
        R = r + o + (flare(t) if callable(flare) else flare * t ** 2)[:, None] + puff * np.sin(np.pi * t)[:, None] ** 0.8
        TT = t[:, None] * np.ones(n)
        if fold:
            R = R + fold * (np.sin(th_[None] * nf + seed + TT * 3) * 0.6 + 0.4 * np.sin(TT * 14 + np.sin(th_[None] * 2 + seed) * 2)) * (0.4 + 0.6 * TT)
        P = O + D * R[..., None]
        if drop: P[..., 1] -= drop * TT ** 2 * (0.5 - 0.5 * np.cos(th_))[None] * 2 if limb == 'arm' else 0
        uv = np.stack([np.broadcast_to(th_, R.shape) * R.mean(), TT * abs(x1 - x0)], -1)
        m = grid(P, close_u=True, uv=uv, cap1=cap)
        # face outward
        fn = m.fnormals(); cc = m.centers(); ax = 0 if limb == 'arm' else 1
        ctr = np.repeat(C.mean(0)[None], len(cc), 0); ctr[:, ax] = cc[:, ax]
        if limb != 'arm': ctr[:, 0] = np.interp(-cc[:, 1], [-hp[1], -kn[1], -an[1]], [hp[0], kn[0], an[0]])
        if (fn * (cc - ctr)).sum() < 0: m.flip()
        m.paint(col, mat)
        S = self.skin; sel = (S.v[:, 0] > 0) & ((self.limb() > 0.5) if limb == 'arm' else (self.region('legL', 'footL') > 0.5))
        src = S.take(np.where(sel)[0], np.zeros((0, 3), int)) if sel.sum() > 10 else S
        m.transfer(src, 6, what=('w',))
        out = hem(m, th, th * 3) if th else m
        out = out.both() if side else out
        self.parts.append(out); return out

    def band(self, y, h, off=0.02, th=0.01, col='#5a3a20', mat='leather', n=40, zc=0.0, sc=None, tilt=0.0, R=None, prof=None):
        """Belt around the trunk."""
        n = max(12, int(n * self.res ** 0.7))
        ys = np.array([y + h / 2, y, y - h / 2])
        th_, r, O, D = self.radii(ys, n, zc, sc)
        rr = (R if R is not None else r.max(0)) + off
        prof = prof or [(0, -0.5), (0.8, -0.5), (1, -0.35), (1, 0.35), (0.8, 0.5), (0, 0.5)]
        P = np.array([np.stack([np.sin(th_) * (rr + a * th), y + c * h - tilt * np.cos(th_), zc + np.cos(th_) * (rr + a * th)], 1) for a, c in prof])
        m = grid(P, close_u=True); m.paint(col, mat); self.weigh(m)
        m.meta['r'] = (th_, rr + th); self.parts.append(m); return m

    def on_trunk(self, y, ang, off=0.0, zc=0.0, sc=None):
        """Point and outward normal on the trunk at height y and angle ang (0 front, +left)."""
        sc = sc or self.torso_sc(); y, ang = np.broadcast_arrays(np.asarray(y, float), np.asarray(ang, float))
        D = np.stack([np.sin(ang), np.zeros_like(ang), np.cos(ang)], -1); O = np.stack([np.zeros_like(y), y, np.full_like(y, zc)], -1)
        far = self.b.h * 0.6; p = sc.hit(O + D * far, -D, far); n = sc.n(p, 0.01 * self.k)
        return p + n * off, n

    def bare(self):
        """The body with hidden faces removed."""
        return self.skin.sub(~self.cover[self.skin.f].all(1))

    def all(self): return join(self.parts)


def skirt_rig(model, m, top, bottom, n=10, segs=3, radius=None, zc=0.0, follow=0.75, stiff=0.12, legR=0.09, prefix='sk', **kw):
    """Rig a skirt mesh on a ring of spring chains."""
    V = m.v; ang = np.arctan2(V[:, 0], V[:, 2] - zc); rad = np.hypot(V[:, 0], V[:, 2] - zc)
    ys = np.linspace(top, bottom, segs + 1); chains, tips = [], []
    az = np.arange(n) / n * TAU
    def r_at(a, y):
        d = np.abs((ang - a + math.pi) % TAU - math.pi); sel = (d < TAU / n) & (np.abs(V[:, 1] - y) < (top - bottom) / segs * 0.6)
        return np.percentile(rad[sel], 60) if sel.sum() > 2 else (radius or 0.2)
    for i, a in enumerate(az):
        pts = [A([math.sin(a) * r_at(a, y), y, zc + math.cos(a) * r_at(a, y)]) for y in ys]
        names = model.chain(f'{prefix}{i}_', 'hips', pts, on=False); chains.append(names); tips.append(pts[-1] - pts[-2])
    model.meta['skirt'] = dict(chains=chains, tips=tips, follow=follow, stiff=stiff, legR=legR, **kw)
    skin_skirt(m, model, top, bottom, zc)
    return chains


def skin_skirt(m, model, top, bottom, zc=0.0, rootw=None):
    sk = model.meta['skirt']; chains = sk['chains']; n, segs = len(chains), len(chains[0])
    V = m.v; ang = np.arctan2(V[:, 0], V[:, 2] - zc) % TAU
    fa = ang / TAU * n; i0 = np.floor(fa).astype(int) % n; wa = fa - np.floor(fa)
    u = np.clip((top - V[:, 1]) / (top - bottom), 0, 1) * segs
    root = 1 - sstep(0.0, 0.7, u)
    W = {'hips': root}
    c = np.clip(u - 0.5, 0, segs - 1); j0 = np.minimum(np.floor(c).astype(int), segs - 1); wj = c - j0
    for i in range(n):
        wi = np.where(i0 == i, 1 - wa, 0) + np.where((i0 + 1) % n == i, wa, 0)
        if not wi.any(): continue
        for j in range(segs):
            w = wi * (np.where(j0 == j, 1 - wj, 0) + np.where(j0 + 1 == j, wj, 0)) * (1 - root)
            if w.any(): W[chains[i][j]] = w
    m.w = W; return m


def leg_skirt(m, body, top, bottom, amt=0.8):
    """Cheap skirt skinning straight to the thighs."""
    V = m.v; t = sstep(top, bottom, V[:, 1]) ** 0.8 * amt
    side = sstep(-body.hw * 1.2, body.hw * 1.2, V[:, 0])
    low = sstep(body.knee + 0.1 * body.k, body.knee - 0.25 * body.k, V[:, 1]) * 0.5
    m.w = {'hips': 1 - t, 'thighL': t * side * (1 - low), 'thighR': t * (1 - side) * (1 - low), 'shinL': t * side * low, 'shinR': t * (1 - side) * low}
    return m


# ------------------------------------------------------------------ trims and higher-level garments
def trim(m, width, col, mat='gold', lift=0.002, where=None):
    """A strip following the open edges of a garment, `width` wide."""
    o = m.meta.get('open', m)
    d = edge_dist(o) if where is None else where(o.v)
    t = clip(o, width - d)
    if not len(t.f): return t
    t.v = t.v + t.n * lift; t.a.pop('n', None); t.meta = {}
    t.paint(col, mat); return t


def recolor(m, field, col, mat=None):
    """Split a garment along field(V)=0 and recolour the positive side with a crisp edge."""
    o = m.meta.get('open', m) if 'open' in m.meta else m
    s = field(o.v); a, b = clip(o, s), clip(o, -s)
    a.paint(col, mat); out = join([a, b]); out.meta = dict(m.meta); return out


def _replace(G, old, new):
    for i, p in enumerate(G.parts):
        if p is old: G.parts[i] = new; return new
    G.parts.append(new); return new


def split_paint(G, m, field, col, mat=None, th=0.0):
    o = m.meta.get('open', m); out = recolor(o, field, col, mat)
    if th: out = hem(out, th, th * 2)
    out.meta['open'] = o
    return _replace(G, m, out)


def arm_x(G, u):
    """x along the arm: 0 shoulder, 1 elbow, 2 wrist."""
    b = G.b; return b.sw + (u * b.ua if u <= 1 else b.ua + (u - 1) * b.fa)


def torso_y(G, u):
    """y on the trunk: 0 hip, 1 shoulder."""
    b = G.b; return b.hip + u * (b.shoulder - b.hip)


def neck_cut(G, r, y=None, v=0.0, z=None, back=0.0):
    """Field positive outside a neckline of radius r; v deepens a V in front."""
    b = G.b; y = b.shoulder if y is None else y; z = b.J['neck'][2] if z is None else z
    def f(V):
        d = np.hypot(V[:, 0], (V[:, 2] - z)) - r
        d = np.maximum(d, (y - 0.02 * G.k - V[:, 1]))
        if v: d = np.minimum(d, np.maximum(np.abs(V[:, 0]) - r * 0.8 * np.clip((V[:, 1] - (y - v)) / v, 0, 2), z - V[:, 2]))
        if back: d = np.minimum(d, np.maximum(np.abs(V[:, 0]) - r * np.clip((V[:, 1] - (y - back)) / back, 0, 2), V[:, 2] - z))
        return d
    return f


def shirt(G, col, mat='cloth', hem_y=None, sleeve=1.9, neck=None, v=0.0, off=0.008, wr=0.004, th=0.006, loose=0.0, **kw):
    b, k = G.b, G.k; hem_y = b.hip - 0.02 * k if hem_y is None else hem_y
    x1 = arm_x(G, sleeve) if sleeve is not None else b.sw * 0.95
    nc = neck if callable(neck) else neck_cut(G, neck or b.neckr * 1.45, v=v)
    f = lambda V: np.minimum.reduce([V[:, 1] - hem_y, x1 - np.abs(V[:, 0]), nc(V)])
    disp = (lambda V, n: wr * k * noise(V / k * 9, 2) + wrinkles(V, (1, 0, 0), 14 / k, wr * k) * sstep(b.sw, b.sw + 0.1 * k, np.abs(V[:, 0])) + loose * k * sstep(b.shoulder, b.hip, V[:, 1])) if wr or loose else None
    return G.shell(f, off=off * k, col=col, mat=mat, th=th * k, lip=0.015 * k, disp=disp, **kw)


def pants(G, col, mat='cloth', top=None, bottom=None, off=0.006, wr=0.004, th=0.0, **kw):
    b, k = G.b, G.k; top = torso_y(G, 0.3) if top is None else top; bottom = b.ankle if bottom is None else bottom
    f = lambda V: np.minimum.reduce([top - V[:, 1], V[:, 1] - bottom, b.sw + 0.05 * k - np.abs(V[:, 0])])
    disp = (lambda V, n: wr * k * noise(V / k * 8 + 3, 2) + wrinkles(V, (0, 1, 0), 12 / k, wr * k * 1.2) * np.exp(-((V[:, 1] - b.knee) / (0.12 * k)) ** 2)) if wr else None
    return G.shell(f, off=off * k, col=col, mat=mat, th=th * k, disp=disp, **kw)


def boots(G, col='#3b2a20', mat='leather', top=None, grow=0.012, cuff=0.0, tris=700, point=0.0, toe=1.0, sole=None):
    b, k = G.b, G.k; an = b.J['foot']; top = b.knee * 0.6 if top is None else top; g = grow * k
    s = Sculpt(b.h, k=0.03 * k); b.foot_shape(s, an, g)
    L, W = b.foot
    if toe != 1: s.ell((an[0], W * 0.3, an[2] + L * 0.6), (W * 0.52 * toe + g, W * 0.3 * toe + g, L * 0.22 * toe + g))
    if point: s.cone((an[0], W * 0.25, an[2] + L * 0.6), (an[0], W * 0.2 + point * 0.3, an[2] + L * 0.75 + point), W * 0.35, W * 0.06)
    kn = b.J['shin']; u = np.clip((top - an[1]) / (kn[1] - an[1]), 0, 1.2); tp = mix(an, kn, u)
    r1 = mix(b.shr[1], b.shr[0], min(u, 1)) + g + b.calf * 0.6 * min(u * 1.5, 1)
    s.cone(an - [0, 0.02 * k, 0], tp, b.shr[1] + g * 1.3, r1, bulge=b.calf * 0.5 * min(1, u * 1.3))
    if cuff: s.cyl(tp - [0, 0.06 * k, 0], tp, r1 + cuff * 0.5 * k, r1 + cuff * k, rnd=0.008 * k, k=0.01 * k)
    s.cut((0, top + (0.0 if cuff else 0.0), 0), (0, 1, 0), k=0.008 * k)
    s.cut((0, 0.0, 0), (0, -1, 0), k=0.008 * k)
    m = s.mesh(0.007 * k * max(1, 0.8 / G.res) if k > 0.3 else b.h / 200, int(tris * G.res)).paint(col, mat)
    if sole: m.tint(sole, sstep(0.022 * k, 0.012 * k, m.v[:, 1]))
    G.weigh(m)
    G.cover |= (G.skin.v[:, 1] < top - 0.03 * k) & (np.abs(G.skin.v[:, 0]) < b.sw + 0.2 * k)
    return G.add(m.both())


def belt(G, y, col='#4b3020', h=0.05, off=0.02, buckle='#c8a040', tilt=0.0, mat='leather', **kw):
    k = G.k; m = G.band(y, h * k, off=off * k, th=0.01 * k, col=col, tilt=tilt * k, mat=mat, **kw)
    if buckle:
        th_, rr = m.meta['r']; z = rr[0] + kw.get('zc', 0.0)
        G.add(rbox((0, y - tilt * k, z + 0.004 * k), (h * 0.6 * k, h * 0.68 * k, 0.008 * k), 0.006 * k, 1), buckle, 'gold' if buckle == '#c8a040' else 'metal')
    return m


def skirt(G, model, top, bottom, col, mat='cloth', flare=0.15, off=0.012, fold=0.015, nf=12, rows=18, n=56, rig=True, hang=True, sim=None, **kw):
    k = G.k; b = G.b
    m = G.drape(top, bottom, rows=max(6, int(rows * G.res ** 0.6)), n=n, off=lambda t: off * k * (0.6 + 0.8 * np.minimum(1, t * 5)), flare=flare * k if np.isscalar(flare) else flare,
                hang=hang, col=col, mat=mat, fold=fold * k, nf=nf, th=0, **kw)
    # a lining so the inside reads when the skirt lifts
    lin = m.cutv(m['t'] > 0.3).flip(); lin.v = lin.v + lin.n * 0.004 * k; lin.shade(0.6); lin.a['ao'] = lin.get('ao', 1.0) * 0.6
    both = join([m, lin]); both.meta = dict(m.meta); _replace(G, m, both); m = both
    if rig and model is not None:
        skirt_rig(model, m, min(top, b.hip + 0.06 * k), bottom, n=12 if G.res > 0.7 else 8, segs=4 if (top - bottom) > 0.6 * k else 3, legR=b.thr[0] * 1.25, r=0.02 * k, **(sim or {}))
        m.meta['rig'] = (min(top, b.hip + 0.06 * k), bottom)
    else: leg_skirt(m, b, min(top, b.hip + 0.05 * k), bottom, 0.85)
    return m


def on_skirt(model, sk, m):
    if 'rig' in sk.meta: skin_skirt(m, model, *sk.meta['rig'])
    else: m.w = {}; m.transfer(sk, 4, what=('w',))
    return m


def cape(G, model, col, mat='cloth', length=1.0, width=0.5, top=None, spread=2.2, rows=16, n=24, fold=0.02, chains=3, inner=None, gap=0.03, flare=0.12):
    """Cape hanging from the shoulders down the back, on spring chains."""
    b, k = G.b, G.k; top = b.shoulder + 0.03 * k if top is None else top
    rows = max(6, int(rows * G.res ** 0.6)); n = max(10, int(n * G.res ** 0.7))
    t = np.linspace(0, 1, rows); u = np.linspace(-1, 1, n)
    ys = top - t * length * k
    arc = spread * (0.75 + 0.25 * t)
    T, U = np.meshgrid(t, u, indexing='ij'); A_ = math.pi + U * (arc[:, None] / 2 + 0.5 * (1 - T) ** 3)
    Y = np.broadcast_to(ys[:, None], T.shape)
    D = np.stack([np.sin(A_), np.zeros_like(A_), np.cos(A_)], -1); O = np.stack([np.zeros_like(A_), Y, np.zeros_like(A_)], -1)
    far = b.h * 0.6; r = G.torso_sc().ray(O + D * far, -D, far); r = np.where(r < 0, 0.05 * k, far - r)
    R = r + gap * k * (0.5 + T)
    for i in range(1, rows): R[i] = np.maximum(R[i], R[i - 1])
    R = R + flare * k * T ** 1.3 + fold * k * np.sin(U * 9 + T * 2) * T
    P = O + D * R[..., None]
    P[..., 0] *= 1 + (width - 0.3) * T
    m = grid(P[::-1], uv=np.stack([U * 0.5 * k, T * length * k], -1)[::-1]); m.a['t'] = 1 - m['t']
    if m.n[:, 2].mean() > 0: m.flip()
    m.paint(col, mat)
    back = m.copy().flip(); back.v = back.v - m.n * 0.004 * k
    if inner: back.paint(inner)
    m = join([m, back])
    # chains
    cols = np.linspace(2, n - 3, chains).round().astype(int); segs = 4
    idx = np.linspace(2, rows - 1, segs + 1).round().astype(int)
    W = {}; cu = u[cols]
    for ci, c in enumerate(cols):
        pts = P[idx, c]; names = model.chain(f'cape{ci}_', 'chest2', pts, stiff=0.06, drag=0.12, grav=1.0, r=0.03 * k, limit=1.4, fall=0.85)
        ang = (np.arctan2(m.v[:, 0], m.v[:, 2]) - math.pi + math.pi) % TAU - math.pi
        cang = (A_[rows // 2, cols] - math.pi)
        wc = np.interp(ang, cang, np.eye(chains)[ci]) if chains > 1 else np.ones(len(m))
        tmp = Mesh(m.v, m.f); s = (top - m.v[:, 1]); acc = top - ys[idx]
        param_w(tmp, names, s, acc, root='chest2')
        for nm, w in tmp.w.items(): W[nm] = W.get(nm, 0) + w * wc
    m.w = W
    model.meta.setdefault('colliders', []).extend([dict(bone='chest', a=[0, b.hip, 0], b=[0, b.shoulder - 0.1 * k, 0], r=max(b.chest[2], b.pelvis[2]) * 1.05),
                                                   dict(bone='thighL', a=b.J['thigh'], b=b.J['shin'], r=b.thr[0]), dict(bone='thighR', a=b.J['thigh'] * [-1, 1, 1], b=b.J['shin'] * [-1, 1, 1], r=b.thr[0])])
    G.parts.append(m); return m


def collar(G, col, mat='cloth', h=0.05, flare=0.03, y=None, off=0.01, arc=TAU, a0=0.0, n=28):
    b, k = G.b, G.k; y = b.neck - 0.01 * k if y is None else y; zc = b.J['neck'][2]
    full = arc >= TAU - 1e-6; th_ = a0 + (np.arange(n) / n * TAU if full else np.linspace(0, arc, n))
    r0 = b.neckr + off * k
    prof = [(r0 + 0.02 * k, -0.02 * k), (r0, 0.0), (r0 + flare * k * 0.4, h * k * 0.5), (r0 + flare * k, h * k)]
    P = np.array([np.stack([np.sin(th_) * r, np.full(n, y + dy), zc + np.cos(th_) * r], 1) for r, dy in prof])
    m = grid(P, close_u=full).paint(col, mat).solid(0.005 * k)
    m.bind({'chest2': 0.6, 'neck': 0.4}); G.parts.append(m); return m


def studs(G, pts, r, col='#c8a040', mat='gold', n=8, flat=0.6, nrm=None):
    out = []
    for i, p in enumerate(np.asarray(pts)):
        R = look(nrm[i]) if nrm is not None else None
        out.append(ball(p, (r, r, r * flat), n, 4, R=R))
    return G.add(join(out), col, mat)


def strap(G, pts, w, col, mat='gold', off=0.01, th=0.003, n=24, sc=None, closed=False, weigh=True, lift=None):
    """A flat band lying on the trunk through (y, ang) points."""
    P = np.asarray(pts, float); Q = spline(P, n=n, closed=closed) if len(P) > 2 else np.linspace(P[0], P[1], n)
    C, N = G.on_trunk(Q[:, 0], Q[:, 1], off, sc=sc)
    if closed: C = np.concatenate([C, C[:1]]); N = np.concatenate([N, N[:1]])
    return band_on(G, C, N, w, col, mat, th, weigh)


def band_on(G, C, N, w, col, mat='gold', th=0.003, weigh=True, add=True):
    C = np.asarray(C, float); N = unit(np.asarray(N, float)); T = unit(np.gradient(C, axis=0)); X = unit(np.cross(N, T))
    w = np.broadcast_to(np.asarray(w, float), len(C))[:, None]
    prof = [(-1, -0.5), (-1, 0.6), (-0.85, 1), (0.85, 1), (1, 0.6), (1, -0.5)]
    Gd = np.stack([C + X * (a * w / 2) + N * b * th for a, b in prof], 1)
    m = grid(Gd)
    if (m.n * np.repeat(N, 6, 0)).sum() < 0: m.flip()
    m.paint(col, mat)
    if G is not None and add: G.add(m, weigh=weigh)
    return m


def edge_trim(G, o, w, col, mat='gold', pick=None, off=0.012, th=0.003, n=120, inset=0.45, smooth_it=20):
    """Bands following the open edges of garment `o` that satisfy pick(points)."""
    from scipy.spatial import cKDTree
    o = o.meta.get('open', o); tr = cKDTree(o.v); out = []; N0 = o.n
    sm = lambda X, it: [X := 0.5 * X + 0.25 * (np.roll(X, 1, 0) + np.roll(X, -1, 0)) for _ in range(it)][-1]
    for L in loops(o.f):
        P = o.v[L]
        if len(L) < 8 or (pick is not None and not pick(P)): continue
        Q = resample(np.concatenate([sm(P, smooth_it), unit(sm(N0[L], smooth_it))], 1), n, True); C, N = Q[:, :3], unit(Q[:, 3:])
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); X = unit(np.cross(N, T))
        sgn = 1 if tr.query(C + X * w)[0].mean() < tr.query(C - X * w)[0].mean() else -1
        C = G.sc.proj(C + X * sgn * w * inset, off, it=10); C = sm(C, 8); N = unit(sm(G.sc.n(C, 0.015 * G.k), 8))
        out.append(band_on(G, np.concatenate([C, C[:1]]), np.concatenate([N, N[:1]]), w, col, mat, th))
    return out


def slot(m, n):
    """Mark a mesh for runtime tinting in slot n (1..7)."""
    if m is not None and len(m.f): m['slot'] = float(n)
    return m


def wear(m, amt=0.15, dirt='#4a3a28', low=0.0, seed=0, k=1.0):
    """Grime and fading: mottling everywhere and dirt rising from the ground to height `low`."""
    if m is None or not len(m.f): return m
    nz = noise(m.v / k * 5 + seed, 3); m.shade(1 + amt * nz)
    if low: m.tint(dirt, np.clip(sstep(low, 0, m.v[:, 1] + nz * low * 0.4) * 0.6, 0, 1))
    return m
