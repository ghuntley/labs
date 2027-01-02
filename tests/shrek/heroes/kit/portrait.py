"""A finished head: sculpted skin, expression shapes, teeth, tongue, eyes, lashes and brows, ready to mount on a body."""
import os, math, pickle, hashlib, numpy as np
from mask import *
from perform import Performer
from complexion import bake_face, SKIN
from cards import card, tile_uv
from figure import merge, occlude, add_ears
from model import Model, GAME


def trumpet(base, d, L, r0, r1, bend=(0, 0, 0), face=(0.4, 0.1, 1), turn=0.3, tri=0.16, flat=0.85, lip=0.16, n=24, flare=1.0):
    """An ogre's ear: a stalk rooted in the skull that opens into a soft three-cornered bell."""
    d, base, bend, face = unit(d), A(base), A(bend), unit(face)
    K = 16; t = np.linspace(0, 1, K)
    C = base - d * L * 0.15 + np.outer(t * L * 1.15, d) + np.outer(t ** 2, bend) + np.outer(sstep(0.45, 1, t) ** 2 * L * turn, face)
    r = r0 * (1 + 1.3 * flare * (1 - sstep(0, 0.4, t)) ** 2) * (1 - 0.12 * np.sin(np.pi * np.clip(t / 0.7, 0, 1))) + (r1 - r0) * sstep(0.5, 1.0, t) ** 1.8
    T, X, Y = frames(C, (0, 1, 0)); th = np.arange(n) / n * TAU
    def ring(c, i, rr, f=1.0):
        lob = 1 + tri * f * sstep(0.55, 1, t[i]) * np.cos(3 * th + 0.5)
        return c + np.outer(np.cos(th) * rr * lob, X[i]) + np.outer(np.sin(th) * rr * lob * flat, Y[i])
    rings = [ring(C[i], i, r[i]) for i in range(K)]; w = r1 * lip; tip = C[-1]
    for q in np.linspace(0.3, 2.8, 5): rings.append(ring(tip + T[-1] * w * math.sin(q), K - 1, r1 - w + w * math.cos(q)))
    n0 = len(rings)
    for j, f in ((14, 0.8), (12, 0.68), (10, 0.58), (8, 0.45), (6, 0.2)): rings.append(ring(C[j], j, max(r[j] * f, r0 * 0.3) if j > 6 else r0 * 0.2, 0.6))
    G = np.array(rings); R_ = len(rings)
    uv = np.stack(np.meshgrid(np.arange(n + 1) / n * TAU * r1 * 0.7, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])), -1)
    G2 = np.concatenate([G, G[:, :1]], 1)
    m = grid(G2, uv=uv); row = np.repeat(np.arange(R_), n + 1)
    if (m.fnormals()[:n * 2] * (m.centers()[:n * 2] - C[0])).sum() < 0: m.flip()
    nn = vnormals(m.v, m.f).reshape(R_, n + 1, 3); s_ = unit(nn[:, 0] + nn[:, -1]); nn[:, 0] = nn[:, -1] = s_; m.a['n'] = nn.reshape(-1, 3)
    m.a['buv'] = m['duv'].copy(); m.a['t'] = np.clip(row / (K - 1), 0, 1); m.a['inner'] = sstep(n0 - 2, n0 + 1, row)
    m.a['ao'] = 1 - 0.7 * sstep(n0 - 1, R_ - 2, row); m.a['sss'] = sstep(0.3, 0.9, m['t']) * 0.9
    m.paint(None, 'skin'); m.meta['ear'] = True
    return m, C[2:]


def strand_mesh(C, N, w, col, col2, rng, I, W, mat='plain'):
    """Tapered two-sided hairs along C[n, k, 3]."""
    n, k, _ = C.shape; T = unit(np.gradient(C, axis=1)); X = unit(np.cross(N, T))
    t = np.linspace(0, 1, k); wd = w * (1 - 0.8 * t)[None, :, None] * rng.uniform(0.7, 1.3, (n, 1, 1))
    V = np.stack([C - X * wd, C + X * wd], 2).reshape(-1, 3)
    b = (np.arange(n)[:, None] * k + np.arange(k - 1)) * 2; b = b.ravel()
    F = np.concatenate([np.stack([b, b + 1, b + 3], 1), np.stack([b, b + 3, b + 2], 1)])
    m = Mesh(V, F)
    fn = m.fnormals(); nn = np.repeat(N.reshape(-1, 3), 2, 0)
    flip = (fn * nn[F[:, 0]]).sum(1) < 0; m.f[flip] = m.f[flip][:, ::-1]
    m.a['n'] = nn
    c = hexc(col) * rng.uniform(0.75, 1.3, (n, 1))
    if col2: c = np.where(rng.random((n, 1)) < 0.3, hexc(col2) * rng.uniform(0.85, 1.1, (n, 1)), c)
    c = (c[:, None] * (0.75 + 0.35 * t)[None, :, None]).reshape(-1, 3)
    m.paint(np.clip(np.repeat(c, 2, 0), 0, 1), mat); m['ao'] = 0.9
    return m, np.repeat(I.reshape(-1, 3), 2, 0), np.repeat(W.reshape(-1, 3), 2, 0)


class Portrait:
    def __init__(self, H, skin, rig=None, eye=None, look=None):
        self.H = H; self.R = Performer(H, **(rig or {})); self.S = over(SKIN, skin)
        self.eye = over(dict(iris='#6a3a1c', size=0.5, pupil=0.36, white='#e4dccf'), eye)
        self.look = look or {}
        self.inner, self.soft, self.hair, self.paints, self.over, self.last, self.extra = [], [], [], [], [], [], []
        self.brow = None; self.ears = None; self.occluders = []; self.meta = {}; self.after = []; self.jiggles = []
        self.crown = H.lm.get('crown', A([0, H.m.v[:, 1].max(), 0]))[1]; self.chin_y = H.chin[1] if H.chin is not None else H.mc[1] - 0.05

    # ------------------------------------------------------------ mouth
    def _jawride(self, m, lower, k=1.0):
        R, J = self.R, self.H.J; U = R.U
        if lower:
            m.k['jawOpen'] = R.swung(m.v, J['open'], k); m.k['gape'] = R.swung(m.v, J['open'] + J['gape'], k) - m.k['jawOpen']
            m.k['jawFwd'] = np.tile([0, 0, 0.18 * U * k], (len(m), 1))
        # teeth give a little with the lips, as in animation, and tuck away when the lips close in
        x = m.v[:, 0] / U; ax = np.clip(np.abs(x), 0, 1.2)
        for s, sg in (('L', 1), ('R', -1)):
            w = np.clip(x * sg, 0, 1.2) ** 1.5; m.k['smile' + s] = np.outer(w, A([sg * 0.14, 0.06, -0.08]) * U)
            m.k['mouth' + s] = np.tile([sg * 0.12 * U, 0, 0], (len(m), 1))
        m.k['stretch'] = np.stack([x * 0.14 * U, 0 * x, -0.06 * U * ax], 1)
        if 'gape' in m.k: m.k['gape'] = m.k['gape'] + np.stack([x * 0.1 * U, 0 * x, 0 * x], 1)
        else: m.k['gape'] = np.stack([x * 0.1 * U, 0 * x, 0 * x], 1)
        for n, a in (('pucker', 1.0), ('funnel', 0.8), ('press', 0.5)):
            m.k[n] = np.stack([-x * 0.25 * U * a, 0 * x, np.full(len(m), -0.15 * U * a)], 1)
        return m

    def teeth(self, n=7, h=None, col='#e8dfc8', gum='#8a4044', drop=0.35, lift=0.1, gap=0.02, jitter=0.03, square=0.6, canine=0.1, lsize=0.85, seed=1,
              span=0.92, wide=1.0, lwide=0.95, back=0.0, lback=None, sizes=None, skip=(), ride=1.0, stain=0.6, curve=0.0):
        H, R, M = self.H, self.R, self.H.M; U = R.U; h = h or U * 0.36; rng = np.random.default_rng(seed)
        lback = h * 0.3 if lback is None else lback
        self.th = h
        for lower in (False, True):
            row = -1 if lower else 1; h0 = h * (lsize if lower else 1); wd = lwide if lower else wide
            ss = np.linspace(0, span, 80); path = H.arch(ss, back=back + (lback if lower else 0)); path[:, 0] *= wd
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); tot = L[-1]
            at = lambda d: np.stack([np.interp(d, L, path[:, i]) for i in range(3)], -1)
            def fr(d):
                t = unit(at(min(d + tot * 0.02, tot)) - at(max(d - tot * 0.02, 0))); return at(d), t, unit(np.cross(t, Y_))
            sz = np.array(list(sizes or ([1.25, 1.0, 1.0] if not lower else [0.85, 0.9, 1.0])) + [1.05] * n)[:n]
            ed = np.concatenate([[0], np.cumsum(sz)]) / sz.sum() * tot
            y0 = M['y'] + (-drop * h if not lower else lift * h)
            for side in (1, -1):
                parts = []
                for i in range(n):
                    if (lower, side, i) in skip: continue
                    d = (ed[i] + ed[i + 1]) / 2; tw = (ed[i + 1] - ed[i]) * (1 - gap)
                    p, t, o = fr(d); j = rng.uniform(-1, 1, 4) * jitter
                    hh = h0 * (1 + j[0]) * (1 - 0.25 * sstep(2, n, i)) * (1 + (canine if i == 2 else 0))
                    dp = tw * (0.6 if i < 3 else 0.95)
                    yc = y0 + curve * h * (i / n) ** 2 * 1.0
                    tip = A([p[0], yc, p[2]]) + o * (j[1] * h * 0.5 - dp * 0.5) + Y_ * row * (j[2] * h * 0.4 - (canine * h * 0.5 if i == 2 else 0))
                    root = tip + Y_ * row * hh * 1.25 - o * hh * 0.1
                    fine = i < 5; seg = 12 if fine else 8
                    ts = np.array([0, 0.3, 0.55, 0.75, 0.88, 0.96, 1.0]) if fine else np.array([0, 0.5, 0.85, 1.0])
                    C = root + (tip - root) * ts[:, None]
                    prof = (0.8 + 0.2 * sstep(0, 0.55, ts)) * np.sqrt(np.clip(1 - (np.maximum(ts - 0.8, 0) / 0.2) ** 2 * 0.55, 0, 1))
                    if i == 2: prof = prof * (1 - (0.2 + canine) * ts ** 3)
                    an = (np.arange(seg) + 0.5) / seg * TAU; sec = np.stack([np.cos(an), np.sin(an)], 1); sec = np.sign(sec) * np.abs(sec) ** square
                    tw_ = rot(0, j[3] * 120, 0); t2, o2 = tw_ @ t, tw_ @ o
                    dprof = prof * (1 - (0.55 if i < 3 else 0.2) * ts ** 1.5)
                    G = C[:, None] + t2 * (sec[None, :, :1] * tw * 0.5 * prof[:, None, None]) + o2 * (sec[None, :, 1:] * dp * 0.5 * dprof[:, None, None])
                    tm = grid(G, close_u=True, cap1=True).outward(C.mean(0)); tm.paint(np.clip(hexc(col) * (1 + j[0] * 0.3), 0, 1), 'teeth')
                    tm.tint(hexc(col) * [0.9, 0.78, 0.58], (1 - sstep(0.25, 0.8, tm['t'])) * stain)
                    tm.tint(hexc(col) * [0.85, 0.88, 0.92], sstep(0.85, 1, tm['t']) * 0.5)
                    tm.a['ao'] = mix(0.5, 1.0, sstep(0.3, 0.85, tm['t'])) * (1 - 0.6 * (i / n) ** 1.4) * (0.85 if lower else 1)
                    parts.append(tm)
                ds = np.linspace(0, tot, 16); F = [fr(d) for d in ds]
                gp = np.array([A([p[0], y0 + row * h0 * 1.08, p[2]]) - o * h0 * 0.3 for p, t, o in F]); gp[0, 0] = 0
                gm = sweep(gp, h0 * 0.32, 8, up=(0, 1, 0), ry=h0 * 0.34, caps=(False, True)).paint(gum, 'mouth'); gm.a['ao'] = 0.5 - 0.25 * gm['t']
                parts.append(gm)
                bk = np.array([A([p[0], y0, p[2]]) - o * h0 * 0.75 for p, t, o in F]); bk[0, 0] = 0
                G = np.stack([bk + [0, row * h0 * 0.2, 0], bk + [0, row * min(h0 * 2.2, M['cav'] * 1.1), 0]])
                bm = grid(G).outward(A([0, y0, path[-1, 2] - U])).paint('#3a1414', 'mouth'); bm['ao'] = 0.3; parts.append(bm)
                mm = join(parts)
                if side < 0: mm = mm.mirror()
                mm.v = H.behind(H.contain(mm.v, M['roll'] * 1.2), M['roll'] * 1.6)
                self.inner.append(self._jawride(mm, lower, ride))
        self.ty = M['y']
        return self

    def tongue(self, col='#9a4a50', w=0.62, sink=0.9, out=1.0):
        H, R, M = self.H, self.R, self.H.M; U, h = R.U, self.th
        z0 = H.arch(0.0)[2] - h * 0.7; L = max(M['depth'], M['arch'][1] * U) * 0.85; W = M['arch'][0] * U * w
        ts = np.linspace(0, 1, 10); an = np.arange(14) / 14 * TAU
        wid = W * np.sqrt(np.clip(1 - (1 - np.minimum(ts / 0.45, 1)) ** 2, 0.02, 1)) * (1 - 0.2 * sstep(0.7, 1, ts)); th = h * 0.5 * (0.4 + 0.6 * sstep(0, 0.4, ts))
        yc = M['y'] - h * sink - h * 0.6 * sstep(0.6, 1, ts) + h * 0.25 * np.sin(ts * math.pi)
        G = np.stack([np.cos(an)[None] * wid[:, None], yc[:, None] + np.sin(an)[None] * th[:, None] - h * 0.12 * np.exp(-(np.cos(an)[None] / 0.25) ** 2) * (np.sin(an)[None] > 0), np.repeat((z0 - ts * L)[:, None], 14, 1)], -1)
        m = grid(G, close_u=True, cap0=True, cap1=True).outward(G.reshape(-1, 3).mean(0)).paint(col, 'mouth')
        t = 1 - m['t']; m.a['ao'] = 0.25 + 0.5 * t; m.tint(hexc(col) * 0.6, (1 - t) * 0.6)
        J = H.J; m.k['jawOpen'] = R.swung(m.v, J['open']); m.k['gape'] = R.swung(m.v, J['open'] + J['gape']) - m.k['jawOpen']
        m.k['tongueUp'] = np.outer(t ** 1.6, [0, h * 1.3, h * 0.2]); m.k['tongueOut'] = np.outer(0.3 + 0.7 * t, [0, h * 0.5, U * 1.1 * out])
        self.inner.append(m); return self

    # ------------------------------------------------------------ eyes
    def margin(self, side, upper, ring=2, n=24, span=(0.04, 0.98)):
        H = self.H; a = H.m.a; ids = H.eyes[side][0][ring]
        sel = ids[(a['eup'][ids] == (1 if upper else -1)) | (a['eup'][ids] == 0)]; sel = sel[np.argsort(a['et'][sel])]
        t = a['et'][sel]; k = np.linspace(*span, n); j = np.clip(np.searchsorted(t, k) - 1, 0, len(t) - 2); f = np.clip((k - t[j]) / (t[j + 1] - t[j]), 0, 1)
        I = np.stack([sel[j], sel[j + 1], sel[j]], 1); W = np.stack([1 - f, f, 0 * f], 1)
        return (H.m.v[I] * W[..., None]).sum(1), k, I, W

    def lashes(self, length=0.5, col='#1a100c', lower=0.0, curl=0.6, flare=0.5, n=46, clumps=11, th=0.035, droop=0.0, seed=2):
        """Individual tapered lashes gathered into clumps."""
        H, R = self.H, self.R; r = H.E['r']; rng = np.random.default_rng(seed)
        for side in (1, -1):
            c, F = H.frame(side); X, Y, Z = F[:, 0], F[:, 1], F[:, 2]
            for upper, ln, cnt in ((True, length, n), (False, lower, n // 2)):
                if ln <= 0: continue
                sg = 1 if upper else -1
                Q, k, I, W = self.margin(side, upper, 2, cnt, (0.08, 0.97) if upper else (0.2, 0.95))
                V, Fc, II, WW = [], [], [], []
                cc = (np.floor(k * clumps) + 0.5) / clumps
                for i in range(cnt):
                    u = k[i]; L = r * ln * (0.35 + 0.65 * sstep(0.0, 0.55, u)) * (1 - 0.45 * sstep(0.85, 1.0, u)) * (1 + flare * (u - 0.5)) * rng.uniform(0.8, 1.15)
                    rad = unit(Q[i] - c); fan = X * ((u - 0.4) * 1.1)
                    d1 = unit(Z * 1.0 + Y * sg * (0.05 - droop) + fan + rad * 0.2); d2 = unit(Z * 0.55 + Y * sg * (0.3 + curl * 1.1 - droop) + fan * 1.4)
                    pull = X * (cc[i] - u) * r * 1.6
                    root = Q[i] - rad * r * 0.03
                    ts = np.array([0, 0.4, 0.75, 1.0])
                    C = np.array([root + (d1 * t * (1 - t * 0.5) + d2 * t * t * 0.5) * L * 1.15 + pull * t ** 1.5 * 0.8 for t in ts])
                    wd = r * th * (1 - ts * 0.85) * (1 if upper else 0.7)
                    b = len(V) * 8
                    V.append(np.concatenate([C - X * wd[:, None], C + X * wd[:, None]]))
                    Fc += [(b + q, b + q + 4, b + q + 5) for q in range(3)] + [(b + q, b + q + 5, b + q + 1) for q in range(3)]
                    II += [I[i]] * 8; WW += [W[i]] * 8
                m = Mesh(np.concatenate(V), np.array(Fc)); nn = unit(Z + Y * 0.6 * sg)
                flip = (m.fnormals() @ nn) < 0; m.f[flip] = m.f[flip][:, ::-1]
                m.a['n'] = np.tile(nn, (len(m), 1)); m.paint(col, 'plain'); m['ao'] = 0.7
                self.hair.append(R.ride(m, np.array(II), np.array(WW)))
        return self

    def lashline(self, length=0.5, col='#1a100c', lower=0.0, curl=0.5, flare=0.5, line=1.0, reps=2, n=40, th=0.02, wing=0.0, seed=2, droop=0.0):
        """Full lashes: a dark line along the margin, a soft fan of fine hairs and a few single ones over it."""
        H, R = self.H, self.R; r = H.E['r']
        for side in (1, -1):
            c, F = H.frame(side); X, Y, Z = F[:, 0], F[:, 1], F[:, 2]
            for upper, ln in ((True, length), (False, lower)):
                if ln <= 0: continue
                sg = 1 if upper else -1; k = 20
                Q, u, I, W = self.margin(side, upper, 2, k, (0.06, 0.99) if upper else (0.25, 0.95))
                rad = unit(Q - c); root = Q - rad * r * 0.02
                L = r * ln * (0.3 + 0.7 * np.sin(np.pi * np.clip(u * 0.75 + 0.05, 0, 1)) ** 0.8) * (1 - flare * 0.5 + flare * u)
                fan = np.outer((u - 0.35) * 1.1, X)
                d1 = unit(Z + Y * sg * (0.05 - droop) + fan + rad * 0.15); d2 = unit(Z * 0.6 + Y * sg * (0.3 + curl * 1.2 - droop) + fan * 1.4)
                G = np.stack([root, root + d1 * L[:, None] * 0.5, root + d1 * L[:, None] * 0.5 + d2 * L[:, None] * 0.6])
                cuts = np.linspace(0, k - 1, reps + 1).round().astype(int)
                for q in range(reps):
                    sl = slice(cuts[q], cuts[q + 1] + 1); g = G[:, sl]; m_ = g.shape[1]
                    uu, vv = np.meshgrid(np.linspace(0, 1, m_), [0.03, 0.5, 1])
                    m = grid(g); m.a['uv1'] = tile_uv('lash', uu, vv).reshape(-1, 2); m.a['n'] = unit(np.tile(rad[sl], (3, 1)) + Y * 0.3 + Z * 0.5)
                    m.paint(col, 'plain'); m.a['ao'] = np.full(len(m), 0.8)
                    self.soft.append(R.ride(m, np.tile(I[sl], (3, 1)), np.tile(W[sl], (3, 1))))
                if line and upper:
                    Q2, u2, I2, W2 = self.margin(side, True, 2, k, (0.03, 1.0))
                    rad2 = unit(Q2 - c); t2 = r * 0.035 * line * (0.3 + 0.9 * np.sin(np.pi * np.clip(u2 * 0.7 + 0.05, 0, 1)))
                    P2 = Q2 - rad2 * r * 0.012
                    if wing:
                        e = unit(P2[-1] - P2[-4] + Y * 0.25)
                        P2 = np.vstack([P2, P2[-1] + e * r * wing * 0.5, P2[-1] + e * r * wing]); t2 = np.append(t2, [t2[-1] * 0.6, t2[-1] * 0.1])
                        I2 = np.vstack([I2, I2[-1:], I2[-1:]]); W2 = np.vstack([W2, W2[-1:], W2[-1:]])
                    m = sweep(P2, t2, 4, caps=False).paint(col, 'plain'); m['ao'] = 0.7
                    self.inner.append(R.ride(m, np.repeat(I2, 4, 0), np.repeat(W2, 4, 0)))
        if n: self.lashes(length * 0.95, col, 0.0, curl, flare, n=n, clumps=max(6, n // 4), th=th, droop=droop, seed=seed)
        return self

    def tearline(self, col='#b08070', car='#a86058'):
        H, R = self.H, self.R; r = H.E['r']
        for side in (1, -1):
            c, F = H.frame(side)
            Q, k, I, W = self.margin(side, False, 1, 16, (0.1, 0.92))
            rad = unit(Q - c); P = c + rad * r * 1.015 + F[:, 1] * r * 0.025
            th = r * 0.022 * np.sin(np.pi * np.linspace(0.05, 0.95, 16))
            m = sweep(P, th, 4, caps=False).paint(col, 'gloss'); m['ao'] = 0.6
            self.inner.append(R.ride(m, np.repeat(I, 4, 0), np.repeat(W, 4, 0)))
            if car:
                az, base, _, _ = H.lid(np.array([0.06]))
                p = (H.sph(az, base, r * 1.0) @ F.T + c)[0]
                b = ball(p, (r * 0.16, r * 0.13, r * 0.12), 8, 6).paint(car, 'mouth'); b['ao'] = 0.6; self.inner.append(b)
        return self

    def eyeballs(self, n=32):
        H, e = self.H, self.eye; c = A(H.E['c']); r = H.E['r']; size = e['size']
        gaze = unit(e.get('gaze', (0.0, 0.0, 1.0))); F = look(gaze)
        ai = math.asin(size)
        angs = np.concatenate([np.linspace(0, ai, 9)[:-1], [ai * 0.98, ai * 1.05], np.linspace(ai * 1.2, math.pi * 0.75, 10)])
        th = np.arange(n) / n * TAU; A_, T_ = np.meshgrid(angs, th, indexing='ij')
        bulge = 1 + 0.04 * np.clip(1 - (A_ / (ai * 1.1)) ** 2, 0, 1)
        L = np.stack([np.sin(A_) * np.cos(T_), np.sin(A_) * np.sin(T_), np.cos(A_)], -1)
        P = c + (L * bulge[..., None] * r) @ F.T
        uv = L[..., :2] / size; uv = np.where((A_ > math.pi / 2)[..., None], unit(np.concatenate([uv, np.zeros_like(uv[..., :1])], -1))[..., :2] * 3, uv)
        m = grid(P, close_u=True, uv=uv).weld(r * 1e-4).outward(c)
        m.a['uv'] = m.a.pop('duv'); m.a.pop('t', None); m.a['n'] = unit(m.v - c)
        rr = np.linalg.norm(m['uv'], axis=1); c1 = hexc(e['iris'])
        col = np.where((rr < 1.02)[:, None], c1, hexc(e['white'])); col = np.where((rr < e['pupil'])[:, None], 0.02, col)
        m.paint(col, 'gloss'); m.bind('eyeL')
        return m.both()

    def eye_meta(self):
        H, E, e = self.H, self.H.E, self.eye
        t = np.linspace(0, 1, 41); az, base, up, lo = H.lid(t)
        # lid lines in the eye's own frame, as seen from the front
        _, F = H.frame(1)
        U3, L3 = H.sph(az, base + up, 1) @ F.T, H.sph(az, base + lo, 1) @ F.T
        d = {k: v for k, v in e.items() if k not in ('gaze',)}
        d.update(v=2, lids=[float(U3[0, 0]), float(U3[-1, 0]), float(U3[:, 1].max()), float(L3[:, 1].min())], tilt=float((U3[-1, 1] - U3[0, 1]) / (U3[-1, 0] - U3[0, 0])))
        return d

    # ------------------------------------------------------------ brows
    def brows(self, pts, w, col='#3a2618', taper=(0.8, 1.0, 0.3), hairs=400, length=2.2, angle=0.5, wild=0.15, body=0.0, tufts=0, tuftw=0.5, rise=0.5, fill=0.6, hw=0.1, seed=0, col2=None, sink=0.4, strands=0, sw=0.07, neat=0.0):
        """pts: (x, y) from the inner to the outer end. w: half height. body: thickness of a raised core."""
        H, R = self.H, self.R; rng = np.random.default_rng(seed)
        C2 = curve(pts, 40); C, N, I, W = H.on(C2[:, 0], C2[:, 1]); t = np.linspace(0, 1, 40)
        T2 = unit(np.gradient(C2, axis=0)); S2 = np.stack([-T2[:, 1], T2[:, 0]], 1)
        wid = lambda u: w * np.interp(u, [0, 0.3, 1], taper)
        def hair(u, off, L=1.0):
            j = min(int(u * 39), 39); p = C2[j] + S2[j] * off * wid(u)
            ang = (mix(1.3, 0.25, sstep(0.0, 0.35, u)) * angle * 2 - off * mix(0.45, 0.25, neat)) + rng.normal(0, wild)
            d = unit(T2[j] * math.cos(ang) + S2[j] * math.sin(ang)); l = w * length * L * rng.uniform(0.7, 1.3) * (0.55 + 0.45 * wid(u) / w)
            bend = -S2[j] * l * 0.15
            return np.array([p - d * l * 0.4 + (d * l + bend * q) * q for q in np.linspace(0, 1, 5)])
        lim = mix(1.1, 0.8, neat)
        hs = np.array([hair(rng.uniform(0, 1 - 0.06 * neat) ** 1.1, np.clip(rng.normal(0, mix(0.5, 0.42, neat)), -lim, lim)) for _ in range(hairs)])
        self.brow = dict(C=C, w=w, taper=taper, hairs=hs, col=col, fill=fill, hw=hw, neat=neat)
        only = ('brow', 'sneer', 'cheek', 'squint', 'wide', 'look', 'blink')
        if body:
            idx = np.arange(0, 40, 3); idx = np.append(idx, 39); ww = wid(t[idx]); th = body * (0.35 + 0.65 * ww / w)
            th = th * np.minimum(1, 0.3 + np.minimum(t[idx], 1 - t[idx]) * 8)
            g = sweep(C[idx] + N[idx] * (th * (1 - 2 * sink))[:, None], ww * 0.95, 8, up=N[idx], ry=th).paint(col, 'hair')
            g.shade(0.85 + 0.3 * (noise(g.v * 900, 2) * 0.5 + 0.5)); g['ao'] = 0.85
            g.a['duv'] = g['duv'] * [1, 0.5] + g['duv'][:, ::-1] * [0.6, 0]
            self.inner.append(R.ride(g, np.vstack([np.repeat(I[idx], 8, 0), I[idx[0]], I[idx[-1]]]), np.vstack([np.repeat(W[idx], 8, 0), W[idx[0]], W[idx[-1]]]), only).both())
        if strands:
            # real hairs standing off the skin
            us = np.sort(rng.uniform(0.02, 0.98, strands)); offs = np.clip(rng.normal(0, 0.5, strands), -1.1, 1.1)
            hs2 = np.array([hair(u, o, 1.1)[[0, 2, 3, 4]] for u, o in zip(us, offs)])
            P, Nn, I2, W2 = H.on(hs2[..., 0].ravel(), hs2[..., 1].ravel()); P, Nn = P.reshape(strands, 4, 3), Nn.reshape(strands, 4, 3)
            lift = (body * (1 - 2 * sink) * 1.5 * (1 - 0.6 * np.abs(offs)) + w * rise)[:, None] * np.array([-0.1, 0.8, 1.0, 0.8]) * rng.uniform(0.6, 1.3, (strands, 1))
            C3 = P + Nn * lift[..., None]
            self.hair.append(R.ride(*strand_mesh(C3, Nn, w * sw, col, col2, rng, I2.reshape(strands, 4, 3), W2.reshape(strands, 4, 3)), only).both())
        if tufts:
            out = []; II, WW = [], []
            hs2 = np.array([hair(u, np.clip(rng.normal(0, 0.55), -1.2, 1.2), 1.15) for u in np.sort(rng.uniform(0.02, 0.98, tufts))])
            P, Nn, I2, W2 = H.on(hs2[..., 0].ravel(), hs2[..., 1].ravel()); P, Nn = P.reshape(tufts, 5, 3), Nn.reshape(tufts, 5, 3)
            lift = (body * (1 - sink) + w * rise) * np.array([0.1, 0.8, 1.0, 0.9, 0.6])
            for i in range(tufts):
                path = P[i] + Nn[i] * (lift * rng.uniform(0.6, 1.2) + 0.0004)[:, None]
                u0 = rng.uniform(0, 0.6); cc = hexc(col) * rng.uniform(0.8, 1.25)
                if col2 and rng.random() < 0.3: cc = hexc(col2) * rng.uniform(0.85, 1.1)
                out.append(card(path, w * tuftw * np.array([0.7, 1, 1, 0.8, 0.5]), Nn[i], 'brow', np.clip(cc, 0, 1), ao=(0.75, 1.0), u=(u0, u0 + 0.4)))
                II.append(np.repeat(I2[i * 5:i * 5 + 5], 2, 0)); WW.append(np.repeat(W2[i * 5:i * 5 + 5], 2, 0))
            self.soft.append(R.ride(join(out), np.vstack(II), np.vstack(WW), only).both())
        return self

    def attach(self, m, only=None, gain=1.0):
        """A part in head space that follows the skin under it."""
        I, W = self.H.nearest(m.v); self.inner.append(self.R.ride(m, I, W, only, gain)); return m

    def add_ears(self, m, C=None, paint=None, inner='#7a5230', warm=(1.1, 0.98, 0.85), dens=0.6, **kw):
        def P(T):
            T.mul(1 + 0.05 * T.noise(60, 3, 2)); T.mul(warm, sstep(0.4, 1, T['t']) * 0.8)
            T.tint(inner, T['inner'] * 0.85); T.ao = T['ao'].copy(); T.sss = np.ones(T.n)
            if paint: paint(T)
        self.extra.append((m, P, dens))
        if C is not None: self.ears = (C, kw)
        return self

    # ------------------------------------------------------------ finishing
    def fields(self):
        H, R, m = self.H, self.R, self.H.m; a = m.a; V = m.v; fs = R.fs
        isE, isM = a['feat'] == 2, a['feat'] == 1
        a['isE'] = isE * 1.0; a['isM'] = isM * 1.0
        # carry feature coordinates a little way out so they interpolate cleanly
        for k, sel, d in (('ek', isE, 2.0), ('lf', isM, 1.6)):
            a[k] = np.where(sel, a[k], d)
        a['lf'] = np.where(isM & (a['mo'] > 0), 1 + a['mo'] * 0.6, a['lf'])
        for k, sel in (('eup', isE), ('et', isE), ('ms', isM), ('mside', isM)):
            a[k] = harmonic(m, sel | (smooth(sel * 1.0, H.adj, 6, 0.8) < 0.01), np.where(sel, a[k], 0.0), H.adj)
        # occlusion among the skin, the eyeballs and whatever sits on the head
        occ = join([Mesh(V, m.f), ball(H.E['c'], H.E['r'], 16).both()] + [Mesh(o.v, o.f) for o in self.occluders])
        N = m.n; sel = np.where(a['bag'] == 0)[0]; ao = np.ones(len(V))
        ao[sel] = 0.6 * mesh_ao(V[sel], N[sel], occ, fs * 0.8, 32) + 0.4 * mesh_ao(V[sel], N[sel], occ, fs * 0.25, 16)
        a['ao0'] = np.clip(smooth(ao, H.adj, 2, 0.5), 0, 1)
        a['cav'] = smooth(np.where(a['onskin'] > 0.5, H.clay.curv(V, N, fs * 0.08), 0.0), H.adj, 2, 0.5)

    def bake(self, base, size=2048, cavity='#6a2a2a'):
        H, R = self.H, self.R
        self.fields(); m = R.mesh()
        ab = H.unwrap(); skin, bag = H.split(m, ab)
        skin.paint(self.S['col'], 'skin')
        Q = skin.v.copy(); Q[:, 0] = np.abs(Q[:, 0])
        skin.a['mask'] = np.clip(fall(Q, R.cheek, R.fs * 0.6) + 0.6 * fall(Q, R.nose, R.fs * 0.35), 0, 1)
        skin.a['sss'] = np.clip(0.6 * fall(Q, R.ala, R.fs * 0.3) + 0.3 * fall(Q, R.ec, R.er * 1.6), 0, 1)
        if 'seam' in skin.a:
            edgec = hexc(self.S.get('edge', self.S['col']))
            def fade(T):
                s = T['seam']; T.tint(edgec, s); T.ao = mix(T.ao, 0.95, s); T.spec = mix(T.spec, 0.75, s); T.rough = mix(T.rough, self.look.get('bodyRough', 0.52), s); T.sss = mix(T.sss, 1.0, s)
            self.last.append(fade)
        self.maps = bake_face(self, skin, base, size, extra=[(e, p, d) for e, p, d in self.extra])
        skin['ao'] = 1.0; skin.a['col'] = skin['col'] * (0.55 + 0.45 * skin['ao0'])[:, None]
        # cavity
        b = bag['bag']; lipc = hexc(self.S['lip']) * [0.6, 0.42, 0.42]
        bag.paint(np.where((b < 1.5)[:, None], lipc, hexc(cavity) * (1 - 0.65 * sstep(2, 5.5, b))[:, None]), 'mouth')
        bag.a['ao'] = mix(0.8, 0.45, sstep(1.5, 5, b)); bag.a.pop('n', None)
        self.skin, self.bag = skin, bag
        return self

    def mount(self, M, at, s, weights=None, ears=True, lods=(0.45, 0.2), hide=None):
        """Put the head on model M with its origin at `at`, scaled by s. weights(world points) -> {bone: w}."""
        H, R = self.H, self.R; at = A(at); W = lambda p: np.asarray(p, float) * s + at
        self.at, self.s = at, s
        skin = self.skin.copy()
        if hide is not None: skin = skin.sub(~hide(skin.centers()))
        parts = [skin, self.bag.copy()] + [p.copy() for p in self.inner]
        for p in parts:
            p.tf(None, at, s); p.bind('head')
            if 'duv' in p.a: p.a['duv'] = p.a['duv'] * s
        if weights: parts[0].bind(weights(parts[0].v))
        flaps = []
        for e, _, _ in self.extra:
            e = e.copy().tf(None, at, s)
            if self.ears and ears and e.meta.get('ear'):
                C, kw = self.ears; flaps.append(add_ears(M, e, W(C), **kw))
            else: parts.append(e.bind('head').both())
        c = W(H.E['c']); r = H.E['r'] * s
        M.bone('jaw', W(R.hinge)); M.bone('eyeL', c); M.bone('eyeR', c * [-1, 1, 1])
        lids = [[*c, r * 1.01], [*(c * [-1, 1, 1]), r * 1.01]]
        face = merge(parts); M.add(face, 'skin', 'face', lods=lods, lids=lids, lock=True)
        if flaps: M.add(merge(flaps), 'skin', 'ears', lods=lods, tag='ears')
        M.add(self.eyeballs().tf(None, at, s), 'eye', 'eyes', lods=(0.5, 0.25))
        if self.hair:
            hm = merge([p.copy().tf(None, at, s).bind('head') for p in self.hair]); M.add(hm, 'skin', 'strands', lods=(), near=True, lids=lids, double=True, noshadow=True, min=3)
        if self.soft:
            sm = merge([p.copy().tf(None, at, s).bind('head') for p in self.soft]); M.add(sm, 'soft', 'soft', lods=(), near=True, lids=lids)
        M.meta['eye'] = self.eye_meta(); M.meta['eyeR'] = r
        M.meta['skin'] = dict(maps=self.maps, **self.look)
        M.meta.setdefault('faceR', (self.crown - self.chin_y) * s * 0.62)
        M.meta.setdefault('faceAt', W([0, (self.crown + self.chin_y) / 2, 0.04]))
        M.meta.update(self.meta)
        return face

    def save(self, path, J, at, s, weights=None, **kw):
        """Write the head on its own, to be grafted onto every costume of the body whose joints are J."""
        M = Model(os.path.basename(path))
        for b in ('hips', 'spine', 'chest', 'chest2', 'neck', 'head'): M.bone(b, J[b])
        for b in ('clav', 'arm'): M.bone(b + 'L', J[b + 'L']); M.bone(b + 'R', J[b + 'R'])
        def known(V):
            w = weights(V); rest = sum((x for b, x in w.items() if b not in M.J), np.zeros(len(V)))
            w = {b: x for b, x in w.items() if b in M.J}; w['chest2'] = w.get('chest2', 0) + rest; return w
        self.mount(M, at, s, known if weights else None, **kw)
        for name, pos, c, r, amt, o in self.jiggles:
            M.jiggle(name, 'head', self.W(pos), **o)
            for p in M.parts:
                if p['name'] == 'face': p['mesh'].blend(name, np.exp(-(((p['mesh'].v - self.W(c)) / (A(r) * s)) ** 2).sum(1)) * amt)
        for p in self.after: p(M, self)
        M.save(path + '.glb'); return M

    def W(self, p): return np.asarray(p, float) * self.s + self.at

    def bust(self, name='t', s=1.0, y=1.6, more=(), cards=(), meta=None):
        M = Model(name); at = A([0, y, 0.1])
        M.bone('hips', (0, y * 0.5, 0)); M.bone('spine', (0, y * 0.6, 0)); M.bone('chest', (0, y * 0.7, 0)); M.bone('chest2', (0, y * 0.8, 0)); M.bone('neck', (0, y - 0.2 * s, 0)); M.bone('head', (0, y - 0.1 * s, 0.02))
        M.meta.update(meta or {})
        self.mount(M, at, s)
        for p in self.after: p(M, self)
        if more: M.add(merge([q.copy().tf(None, at, s).bind('head') for q in more]), 'body', 'body')
        if cards: M.add(merge([q.copy().tf(None, at, s).bind('head') for q in cards]), 'cards', 'cards')
        M.meta.update(bust=1, height=y + 0.15 * s)
        M.save(f'{WORK}/wip/{name}.glb'); return M


# ------------------------------------------------------------------ joining a head to a body
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h)


class Seat:
    """Where a head sits on a body. One shared surface joins the two at the neck: the body's skin is drawn onto it
    and the head's skin runs down over it."""

    def __init__(self, clay, at, s):
        self.clay, self.at, self.s = clay, A(at), s

    def W(self, p): return np.asarray(p, float) * self.s + self.at
    def L(self, p): return (np.asarray(p, float) - self.at) / self.s

    def join(self, torso, k=0.05, fade=(-0.2, -0.12), lo=(-0.3, -0.5, -0.32), hi=(0.3, 0.2, 0.3), cell=0.006, extra=None, blur=0.0, cut=True):
        """torso: a world-space field of the trunk. k: blend radius and fade: heights (head space) over which the trunk
        stops shaping the head. cut=False keeps the whole trunk. extra(G, D) may reshape the junction in head space."""
        from hero import Placed
        lo, hi = A(lo), A(hi); N = np.ceil((hi - lo) / cell).astype(int) + 1
        G = np.stack(np.meshgrid(*[lo[i] + cell * np.arange(N[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
        lim = 0.2
        Dh = self.clay.d(G, lim); Dt = torso.d(self.W(G), lim * self.s) / self.s
        if cut: Dt = Dt + 0.3 * sstep(fade[0], fade[1], G[:, 1])
        D = smin(Dh, Dt, k)
        if extra: D = extra(G, D)
        from scipy import ndimage
        D = np.clip(D, -lim, lim).reshape(N)
        if blur: D = mix(D, ndimage.gaussian_filter(D, blur / cell), sstep(fade[1], fade[0], G[:, 1]).reshape(N))
        self.J = Sculpt(0.4, 0.02); self.J.grid(lo, cell, D)
        self.Jw = Placed(self.J, self.at, self.s); self.fade = fade; self.box = (self.W(lo), self.W(hi))
        return self

    def fit(self, P, y0, y1, reach=0.4, far=0.3, inset=0.0):
        """Draw the body's neck onto the shared surface between world heights y0 and y1."""
        from hero import blend_into, NB, hands_w
        V = P.v[:NB]; w = sstep(y0, y1, V[:, 1]) * sstep(reach, reach * 0.7, np.abs(V[:, 0]))
        w = np.maximum(w, sstep(0.1, 0.5, (P.w('head') + P.w('neck'))[:NB])) * (hands_w(P)[:NB] < 0.1)
        inside = np.minimum(V - self.box[0], self.box[1] - V).min(1); w = w * sstep(0.02 * self.s, 0.08 * self.s, inside)
        w = smooth(w, P.B.adj, 4, 0.5)
        blend_into(P, self.Jw, w, far=far, face=False, stages=((24, 0.5), (12, 0.5), (6, 0.5), (3, 0.5), (1, 0.5)), relax=12)
        return self

    def yoke(self, H, drop=0.05, rows=6, tuck=0.004, lift=0.0015, relax=10, edge=None, spread=0.3):
        """Settle the lower head onto the shared surface and carry its rim on down the trunk by `drop` (head units).
        edge(angle from the front) may give the height at which the skin ends."""
        m = H.m; rim = H.bottom; J = self.J
        base = (m['feat'] == 0) & (m.v[:, 1] < self.fade[1] + 0.02)
        w = base * sstep(self.fade[1] + 0.02, self.fade[0], m.v[:, 1])
        V = m.v.copy(); sel = w > 0
        for _ in range(relax):
            S = smooth(V, H.adj, 2, 0.5, 1 - w); S[sel] = mix(S[sel], J.proj(S[sel], it=6), w[sel][:, None]); V = S
        V[sel] = mix(V[sel], J.proj(V[sel], it=8), np.minimum(1, w[sel] * 2)[:, None])
        R0 = V[rim]; c = R0.mean(0); n = len(rim)
        out = unit((R0 - c) * [1, 0, 1]); ang = np.abs(np.arctan2(out[:, 0], out[:, 2]))
        # the far edge: rays fanning down and out from inside the neck
        yend = (edge(ang) if edge else np.full(n, R0[:, 1].mean() - drop)) * np.ones(n)
        o = np.stack([np.full(n, c[0]), np.full(n, R0[:, 1].mean()), np.full(n, c[2])], 1)
        r0 = np.linalg.norm((R0 - c) * [1, 0, 1], axis=1)
        # walk down the surface, then even the far edge out
        E = R0.copy()
        for _ in range(24):
            nn = J.n(E, 0.008); d = A([0, -1, 0]) + out * spread
            d = unit(d - nn * (d * nn).sum(1, keepdims=True))
            gone = np.linalg.norm(E - R0, axis=1); lim = np.maximum(R0[:, 1] - yend, drop * 0.3)
            E = J.proj(E + d * (np.clip(lim - gone, 0, drop / 8))[:, None], it=6)
            E = 0.6 * E + 0.2 * (np.roll(E, 1, 0) + np.roll(E, -1, 0))
        sm = lambda p, k: [p := 0.5 * p + 0.25 * (np.roll(p, 1, 0) + np.roll(p, -1, 0)) for _ in range(k)][-1]
        E = J.proj(sm(E, 6), it=6)
        rings = [R0]
        for i in range(1, rows + 1):
            t = i / rows; p = mix(R0, E, t)
            rings.append(J.proj(p, it=10) if i < rows else E)
        n0 = len(m); ids = [rim] + [n0 + n * i + np.arange(n) for i in range(rows)]
        F = np.vstack([m.f] + [strip_f(b, a) for a, b in zip(ids[:-1], ids[1:])])
        src = np.concatenate([np.arange(n0)] + [rim] * rows)
        o_ = m.take(src, F); o_.v = np.vstack([V] + rings[1:])
        Q = np.vstack([quads(strip_f(b, a)) for a, b in zip(ids[:-1], ids[1:])])
        adj = (sparse.block_diag([H.adj, sparse.csr_matrix((n * rows, n * rows))]) + quad_adj(len(o_), Q, np.zeros((0, 3), int))).tocsr(); adj.data[:] = 1
        w2 = np.concatenate([w, np.ones(n * rows)]); w2[ids[-1]] = 0; s2 = w2 > 0
        for _ in range(relax * 2):
            S = smooth(o_.v, adj, 2, 0.5, 1 - w2); S[s2] = mix(S[s2], J.proj(S[s2], it=4), np.minimum(1, w2[s2] * 2)[:, None]); o_.v = S
        nn = J.n(o_.v[n0:], 0.006); t = np.repeat(np.arange(1, rows + 1) / rows, n)
        o_.v[n0:] += nn * (lift * sstep(0, 0.3, t) * (1 - sstep(0.5, 0.9, t)) - tuck * sstep(0.7, 1, t))[:, None]
        ab = o_['ab'].copy(); ab[n0:, 1] -= drop * t; o_.a['ab'] = ab
        gn = vnormals(o_.v, o_.f); jn = J.n(o_.v, 0.005); w3 = np.concatenate([w, np.ones(n * rows)])
        o_.a['n'] = unit(mix(o_['n'], unit(mix(jn, gn, 0.15)), np.minimum(1, w3 * 1.5)[:, None]))
        o_.a['onskin'] = o_['onskin'] * (1 - np.minimum(1, w3 * 2))
        o_.a['seam'] = np.concatenate([np.zeros(n0), sstep(0.2, 0.85, t)])
        H.m = o_; H.adj = adj; H.bottom = ids[-1]; H.outer = np.concatenate([H.outer, np.ones(n * rows, bool)]); H.ch.b0 -= drop
        H.__dict__.pop('_skin', None)
        self.rim_y = self.W(R0)[:, 1].mean(); self.low_y = self.W(o_.v[ids[-1]])[:, 1].mean()
        self.axis = self.W(o[0] + [0, 0.05, 0]); self.edge = self.W(o_.v[ids[-1]]); self.cover = self.W(o_.v[ids[max(1, rows - 2)]]); self.shell = Mesh(self.W(o_.v), o_.f[H.outer[o_.f].all(1)])
        return H

    def under(self, V, reach=0.5):
        """How far (metres) body points lie inside the edge of the head's skin; negative outside."""
        d, _ = cKDTree(resample(self.edge, 600, True)).query(V); out = -d
        i = np.where((np.abs(V[:, 0]) < reach) & (V[:, 1] > self.edge[:, 1].min() - 0.03 * self.s))[0]
        if len(i):
            Q = V[i]; n = self.Jw.n(Q, 0.01 * self.s); L = 0.04 * self.s
            t, _, _ = raycast(self.shell, Q - n * L, n)
            # anything well inside the head counts too
            deep = (Q[:, 1] > self.W([0, self.fade[1], 0])[1]) & (self.clay.d(self.L(Q)) < 0.02)
            out[i] = np.where(((t >= 0) & (t < 2 * L)) | deep, d[i], -d[i])
        return out

    def hidden(self, V, reach=0.5):
        return self.under(V, reach) > 0.015 * self.s

    def share(self, V, y0, y1, tilt=0.3):
        h = sstep(y0, y1, V[:, 1] + tilt * np.clip(V[:, 2] - self.at[2], -0.2, 0.3))
        if self.wide: h = h * sstep(self.wide[1], self.wide[0], np.abs(V[:, 0]))
        return h

    wide = None

    def settle(self, P, y0, y1, tilt=0.3, neck=0.5, wide=None, still=None):
        """Give body and head one field of weights across the junction, so clothes and skin move together.
        wide: (x0, x1) over which the head lets go of the shoulders. still: (x0, x1) inside which arms have no say."""
        from mh import NB, BI
        self.wide = wide
        W = P.W; ih, ineck, ic = BI['head'], BI['neck'], BI['chest2']
        old = W[:, ih] + W[:, ineck]; W[:, ih] = 0; W[:, ineck] = 0; W[:, ic] += old
        if still:
            k = sstep(still[1], still[0], np.abs(P.v[:, 0])) * sstep(y0 - 0.5, y0 - 0.3, P.v[:, 1])
            for b in ('armL', 'armR', 'clavL', 'clavR'):
                t = W[:, BI[b]] * k; W[:, BI[b]] -= t; W[:, ic] += t
        h = self.share(P.v, y0, y1, tilt); nk = neck * 4 * h * (1 - h) * 0.5
        W *= (1 - h - nk * (1 - h))[:, None]; W[:, ih] = h; W[:, ineck] = nk * (1 - h)
        tree = cKDTree(P.v[:NB]); self._w = (tree, W[:NB].copy(), (y0, y1, tilt, neck))
        return self.weights

    def weights(self, V):
        from mh import BONES, BI
        tree, W, (y0, y1, tilt, neck) = self._w
        d, i = tree.query(V, k=6); w = 1 / (d + 0.005); w /= w.sum(1, keepdims=True)
        B = (W[i] * w[..., None]).sum(1); B[:, BI['head']] = 0; B[:, BI['neck']] = 0
        s = B.sum(1); B[s < 1e-3, BI['chest2']] = 1; B /= B.sum(1, keepdims=True)
        h = self.share(V, y0, y1, tilt); nk = neck * 2 * h * (1 - h) * (1 - h)
        B *= (1 - h - nk)[:, None]; B[:, BI['head']] = h; B[:, BI['neck']] = nk
        return {b: B[:, j] for j, b in enumerate(BONES) if B[:, j].max() > 1e-3}
