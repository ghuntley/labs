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
