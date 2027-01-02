"""Close-up features for hero faces: shaped teeth in scalloped gums, a tongue that articulates,
strand brows and lashes."""
import math
import numpy as np
from kit import *
from surf import M
import strands as st


# ---------------------------------------------------------------- teeth
# width, length, pointedness and depth of each tooth from the midline outward
UPPER = [(1.25, 1.08, 0.0, 0.55), (1.0, 0.95, 0.05, 0.55), (1.05, 1.05, 0.45, 0.7), (0.95, 0.85, 0.2, 0.9), (0.95, 0.8, 0.15, 1.0), (1.2, 0.75, 0.05, 1.1), (1.2, 0.7, 0.0, 1.1)]
LOWER = [(0.85, 0.95, 0.0, 0.55), (0.9, 0.95, 0.0, 0.55), (1.0, 1.02, 0.35, 0.7), (1.0, 0.85, 0.2, 0.9), (1.0, 0.8, 0.15, 1.0), (1.3, 0.75, 0.05, 1.1), (1.3, 0.7, 0.0, 1.1)]


def tooth(wd, ln, dp, point=0.0, square=0.6, seg=10):
    """One crown in local space: x across, y from the biting edge (0) to the root (ln), z outward."""
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    cx, cz = np.cos(a), np.sin(a)
    sx = np.sign(cx) * np.abs(cx) ** square; sz = np.sign(cz) * np.abs(cz) ** 0.8
    rows = []
    for y, wx, wz in ((0.0, 0.80, 0.25), (0.05, 0.93, 0.5), (0.18, 1.0, 0.8), (0.45, 0.98, 1.0), (0.8, 0.86, 0.95), (1.25, 0.7, 0.8)):
        k = point * (1 - sstep(0.0, 0.5, y))
        wx2 = wx * (1 - 0.75 * k); wz2 = lerp(wz, max(wz, 0.7 * wx), np.clip(dp / wd - 0.6, 0, 1) * 1.5 if dp / wd < 1.26 else 1) * (1 - 0.5 * k)
        yy = y * ln - point * 0.12 * ln * (1 - sstep(0, 0.4, y)) + (1 - point) * 0.05 * ln * np.abs(sx) ** 3 * (y < 0.1)
        rows.append(np.stack([sx * wd * wx2, yy * np.ones(seg), sz * dp * wz2 + dp * 0.15 * (1 - y)], 1))
    rows.insert(0, np.stack([sx * wd * 0.3 * (1 - point), np.full(seg, -point * 0.14 * ln + 0.01 * ln), sz * dp * 0.05 + dp * 0.15], 1))
    g = grid(np.array(rows), close_u=True)
    if (g.fnormals() * (g.centers() - A(0, ln * 0.5, 0))).sum() < 0: g.flip()
    g.a['root'] = np.clip(g.v[:, 1] / ln, 0, 1); g.a['side'] = np.clip(np.abs(g.v[:, 0]) / wd, 0, 1.2)
    return g


def teeth(fp, w=None, h=None, n=12, depth=None, gap=0.0, lower=True, upper=True, over=0.30, size=1.0, fangs=0, arch=0.75, y=0.0, gums=True, col=None, buck=0.0,
          skip=(), uneven=0.0, lw=1.0, block=False, lh=1.0, tuck=0.0, strip=False, sweep_=1.35, even=0.0, stain=0.3, seed=3, low_tip=0.22, **_):
    """even 0..1 blends natural proportions toward identical teeth."""
    hd, M_ = fp.h, fp.h.M
    w = w or M_['w'] * 0.78; th = h or M_['w'] * 0.30 * size
    c = hd.mouth_c + hd.mouth_up * y; inw, up = hd.mouth_in, hd.mouth_up; X = A(1, 0, 0)
    rec = depth if depth is not None else M_['roll'] * 1.8 + th * 0.35
    line = hd.mouth_line(np.linspace(0, 1, 12)); rec_c = (line[-1] - line[0]) @ inw
    rng = np.random.default_rng(seed); fp.strip = False
    base = rgb(col or fp.S['teeth'])

    def enamel(t):
        r, s = t['root'], t['side']
        t.mix(base * A(0.93, 0.84, 0.66), sstep(0.35, 1.0, r) * (0.5 + stain))
        t.mix(base * A(0.80, 0.84, 0.90), sstep(0.18, 0.0, r) * 0.5)
        t.mul(1 - 0.28 * sstep(0.6, 1.05, s)); t.mul(1 + t['var'])
        t.rough = 0.22 + 0.15 * r
    tm = M('tooth', base, 0.25, enamel, dens=0.5)
    gc = rgb(fp.S['gum'])
    gm = M('mouth', gc, 0.3, lambda t: (t.mix(gc * A(1.1, 1.25, 1.2), sstep(0.5, 0.0, t['gk']) * 0.6), t.mul(1 - 0.5 * sstep(0.4, 1.0, t['gk']))), dens=0.35)
    half = max(3, n // 2)
    for js in ([1] if upper else []) + ([-1] if lower else []):
        ww = w * (1 if js > 0 else 0.93 * lw); rc = rec + (0 if js > 0 else th * 0.40)
        dep = max(rec_c * arch, ww * 0.6)
        def arc(s):
            ang = np.asarray(s) * sweep_
            return c + np.outer(np.sin(ang) / math.sin(sweep_) * ww, X) + np.outer(rc + (1 - np.cos(ang)) / (1 - math.cos(sweep_)) * dep, inw)
        ss = np.linspace(0, 1, 200); PP = arc(ss); cum = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PP, axis=0), axis=1))]
        tab = np.array((UPPER if js > 0 else LOWER)[:half] + [(1.2, 0.7, 0.0, 1.1)] * max(0, half - 7))
        tab = lerp(tab, A(1.0, 0.95, 0.0, 0.7), even)
        edges = np.r_[0, np.cumsum(tab[:, 0])] / tab[:, 0].sum() * cum[-1]
        at = lambda d: np.interp(d, cum, ss)
        tipoff = -over * th if js > 0 else th * low_tip
        pieces, marks = [], []
        for sgn in (1, -1):
            for i in range(half):
                d0, d1 = edges[i], edges[i + 1]; s = at((d0 + d1) / 2) * sgn
                pitch = d1 - d0; wd = pitch * (0.52 - gap)
                ln = th * tab[i, 1] * (1 + uneven * rng.uniform(-1, 1)) * (1 + buck * (i == 0)) * (lh if js < 0 else 1)
                pt = tab[i, 2]
                if fangs and i == 2: ln *= 1 + fangs; pt = 1.0
                p = arc([s])[0]; tg = norm(arc([s + 0.02])[0] - arc([s - 0.02])[0])
                lift = (th * tab[i, 1] - ln) * 0.6 + (th - th * tab[i, 1]) * 0.5
                marks.append((s, lift, ln, wd))
                k = half + i if sgn > 0 else half - 1 - i
                if (js, k) in skip: continue
                g = tooth(wd, ln, wd * tab[i, 3] * 1.1, pt, 0.45 if block else 0.6, 10 if i < 4 else 8)
                g.fill('var', rng.uniform(-1, 1) * (0.03 + stain * 0.08))
                yv = up * js; zv = np.cross(tg, yv)
                R3 = np.stack([tg, yv, zv], 1)
                if zv @ inw > 0: g.v[:, 2] *= -1; g.flip()
                if uneven: g.xform(rot=rotm(rng.uniform(-1, 1) * uneven * 40, rng.uniform(-1, 1) * uneven * 60, rng.uniform(-1, 1) * uneven * 30))
                g.xform(t=p + yv * (tipoff + lift), rot=R3)
                g.a['ao'] = np.clip(1.0 - 0.55 * abs(s) ** 1.5 - 0.25 * g.a['root'], 0.3, 1) * (0.95 if js > 0 else 0.8)
                pieces.append(g)
        T = merge(pieces)
        back = fp.clearance(T.v, inw, tuck) if tuck else 0.0
        T.v = keep_in(fp, T.v + inw * back, th * 0.15)
        fp.add(T, tm, fp.teeth_mo(T.v, js, th))
        if gums:
            marks.sort(); ms_ = np.array(marks)
            # sample evenly in arc length so each tooth gets the same number of columns
            dd = np.linspace(0, 1, half * 4 + 1) * half; e_ = np.interp(dd, np.arange(half + 1), edges)
            s1 = at(e_); s1 = np.r_[s1, 1.06]; u = np.r_[-s1[::-1], s1[1:]]
            ph = np.r_[(dd[::-1] % 1), (dd % 1)[1:]]; ph = np.r_[0, ph, 0]
            pap = np.abs(ph - 0.5) * 2                      # 1 between teeth
            P_ = arc(u) + inw * back; tg_ = norm(np.gradient(P_, axis=0)); fw_ = norm(np.cross(tg_, up)); fw_ *= np.sign(-(fw_ @ inw))[:, None]
            gl = tipoff + np.interp(u, ms_[:, 0], ms_[:, 1]) + np.interp(u, ms_[:, 0], ms_[:, 2]) * 0.92 - pap ** 2 * th * 0.28
            yv = up * js; G_, GK = [], []
            for hh, ff, gk in ((-0.02, 0.10, 0.0), (0.06, 0.22, 0.1), (0.3, 0.24, 0.4), (0.7, 0.05, 0.8), (1.0, -0.4, 1.0)):
                G_.append(P_ + yv * (gl + hh * th)[:, None] + fw_ * ((ff + 0.05 * pap * (hh < 0.4)) * th)[:, None]); GK.append(np.full(len(u), gk))
            G_.insert(0, P_ + yv * (gl + 0.1 * th)[:, None] - fw_ * 0.5 * th); GK.insert(0, np.full(len(u), 0.6))
            G_ = np.array(G_); G_ = keep_in(fp, G_.reshape(-1, 3), th * 0.3).reshape(G_.shape)
            G = grid(G_); G.a['gk'] = np.array(GK).ravel()
            if (G.n[3 * len(u):4 * len(u)] * fw_).sum() < 0: G.flip()
            G.a['ao'] = np.clip(0.75 - 0.4 * np.abs(np.tile(u, len(G_))) - 0.3 * G.a['gk'], 0.2, 1)
            fp.add(G, gm, fp.teeth_mo(G.v, js, th))
    fp.teeth_at = (c + inw * rec, w, th)


def keep_in(fp, P, gap):
    """Pull points that come near the skin back toward the middle of the mouth."""
    c = fp.h.mouth_c + fp.h.mouth_in * fp.h.M['depth'] * 0.5
    d = fp.h.clay.d(P); bad = d > -gap
    if bad.any():
        v = c - P[bad]; P = P.copy(); P[bad] += norm(v) * np.minimum((d[bad] + gap) * 1.5, np.linalg.norm(v, axis=1))[:, None]
    return P


def tongue(fp, w=None, l=None):
    hd, M_ = fp.h, fp.h.M; c, tw, th = fp.teeth_at
    w = w or tw * 0.66; l = l or M_['depth'] * 0.75; inw, up = hd.mouth_in, hd.mouth_up
    R3 = np.stack([A(1, 0, 0), up, -inw], 1)
    g = sphere((0, 0, 0), 1, 16, 10, rot=(90, 0, 0)); q = g.v.copy()
    # flatter, broader at the back, with a groove down the middle
    g.v = q * A(w, th * 0.5, l * 0.5); g.v[:, 0] *= 1 - 0.25 * np.clip(q[:, 2], 0, 1) ** 2
    g.v[:, 1] -= th * 0.16 * np.exp(-(q[:, 0] / 0.22) ** 2) * (q[:, 1] > 0) * sstep(1.0, 0.5, q[:, 2])
    g.xform(t=c + inw * (l * 0.5 + th * 0.55) - up * th * 0.8, rot=R3); g.normals()
    s = np.clip(1 - ((g.v - c) @ inw - th * 0.55) / l, 0, 1)
    g.a['ao'] = 0.3 + 0.4 * s
    s2 = s ** 1.3
    reach = np.linalg.norm(c - hd.mouth_c) + th * 0.5 + l * 0.75
    out = -np.outer(s2 * reach, inw) + np.outer(s2 * th * 0.5 - s2 ** 3 * th * 0.9, up) - np.outer(g.v[:, 0] * s2 * 0.15, A(1, 0, 0))
    # tip raised behind the upper teeth (L, T, D, N)
    tipw = sstep(0.35, 1.0, s) ** 1.2
    lift = np.outer(tipw * th * 1.5, up) - np.outer(tipw * th * 0.35, inw)
    col = rgb(fp.S['tongue'])
    def paint(t):
        n = fbm(t.P, 900 / fp.k * 0.08 / fp.r.fs, 2, 3); t.mul(0.95 + 0.12 * n); t.rough = 0.32 + 0.1 * n; t.h = n * 0.0002 * fp.r.fs / 0.08
    fp.add(g, M('mouth', col, 0.32, paint, dens=0.35), {'jawOpen': fp.jaw_delta(g.v), 'tongue': out, 'tongueUp': lift})


# ---------------------------------------------------------------- brows
BROW_SHAPES = ('brow', 'sneer', 'cheek', 'squint', 'eyeWide')


def brows(fp, pts, w, th=None, col='#3a2418', taper=(0.7, 1.0, 0.25), style=None, tufts=0, hairlen=1.0, alpha=1.0, tip=None, asym=0.0, seed=1, **_):
    """A brow of individually drawn hairs on a patch that hugs the skin. w: half height of the body."""
    style = style or ('brow_fine' if w < fp.r.fs * 0.042 else 'brow_full')
    n = 16; P2 = curve(pts, n); t = np.linspace(0, 1, n)
    P, N = fp.on(P2[:, 0], P2[:, 1]); fp.browline = curve(P, 40); fp.broww = w
    only = [k for k in fp.names if k.startswith(BROW_SHAPES)]
    lift = fp.r.fs * 0.012
    fill = {'brow_fine': 0.48, 'brow_full': 0.55, 'brow_bushy': 0.56}[style]      # share of the tile the hairs fill
    base_env = {'brow_fine': (0.75, 0.3), 'brow_full': (0.85, 0.4), 'brow_bushy': (0.95, 0.6)}[style]
    for s in (1, -1):
        rng = np.random.default_rng(seed + (s > 0))
        Q2 = P2.copy()
        if s < 0 and asym: Q2[:, 1] += asym * w * (0.4 + 0.6 * np.sin(t * np.pi))
        # extend a little past both ends for the stray hairs
        d0, d1 = norm(Q2[0] - Q2[1]), norm(Q2[-1] - Q2[-2])
        E2 = np.vstack([Q2[0] + d0 * w * 0.5, Q2, Q2[-1] + d1 * w * 0.9]); te = np.r_[-0.04, t, 1.08]
        T2 = norm(np.gradient(E2, axis=0)); U2 = np.stack([-T2[:, 1], T2[:, 0]], 1)
        want = np.interp(te, [0, 0.35, 1], taper); have = np.interp(te, [0, 0.3, 0.7, 1], [base_env[0], 1.0, 0.8, base_env[1]])
        hh = w / fill * np.clip(want / have, 0.6, 1.8)
        v = np.linspace(1, -1, 5)
        XY = E2[None] + U2[None] * (v[:, None, None] * hh[None, :, None])
        G, NN = fp.on(XY[..., 0] * s, XY[..., 1])
        for _i in range(2): NN[1:-1, 1:-1] = norm(NN[1:-1, 1:-1] * 2 + NN[:-2, 1:-1] + NN[2:, 1:-1] + NN[1:-1, :-2] + NN[1:-1, 2:])
        dome = (1 - v[:, None] ** 2) * (th or w * 0.3) * 0.5
        G = G + NN * (lift + dome)[..., None]
        m = st.sheet(G, style, NN, t=np.linspace(0, 1, 5))
        # strands run along the brow
        m.a['duv'] = np.stack([m.a['duv'][:, 1], m.a['duv'][:, 0]], 1)
        cards = [st.tint(m, col, tip, 0.9, 0.5, alpha, 0.3)]
        for i in range(tufts):
            u = rng.uniform(0.05, 0.9); j = int(u * (n - 1)); off = rng.uniform(-0.6, 0.6)
            tg = norm(Q2[min(j + 1, n - 1)] - Q2[max(j - 1, 0)]); sd = A(-tg[1], tg[0])
            ang = 0.7 * (1 - sstep(0.0, 0.35, u)) + 0.15 - off * 0.4 + rng.normal(0, 0.15)
            d = tg * math.cos(ang) + sd * math.sin(ang); L = w * rng.uniform(1.3, 2.0) * hairlen
            r0 = Q2[j] + sd * off * w - d * L * 0.3
            path = np.array([r0 + d * L * f for f in (0, 0.5, 1.0)])
            R, RN = fp.on(path[:, 0] * s, path[:, 1]); R = R + RN * (lift * 1.5 + np.array([0, 0.5, 0.35])[:, None] * (th or w * 0.4))
            cards.append(st.tint(st.ribbon(R, RN, w * 0.9, 'short' if i % 2 else 'short2', flip=bool(i % 3 == 0)), rgb(col) * rng.uniform(0.85, 1.15), tip, 0.95, rng.random(), alpha * 0.8, 0.3))
        C = st.join(cards)
        fp.add(C, st.mat(), follow=1.0, only=only)


# ---------------------------------------------------------------- lashes
def _lid(fp, ids, upper, n, a=0.04, b=0.99, ring=2):
    A_ = fp.m.a; r = ids[ring]; sel = r[(A_['eup'][r] == upper) | (A_['eup'][r] == 0)]; sel = sel[np.argsort(A_['et'][sel])]
    tt = A_['et'][sel]; k = np.linspace(a, b, n)
    j = np.clip(np.searchsorted(tt, k) - 1, 0, len(tt) - 2); f = np.clip((k - tt[j]) / np.maximum(tt[j + 1] - tt[j], 1e-9), 0, 1)[:, None]
    smp = lambda X: X[sel[j]] * (1 - f.reshape((-1,) + (1,) * (X.ndim - 1))) + X[sel[j + 1]] * f.reshape((-1,) + (1,) * (X.ndim - 1))
    return k, smp(fp.m.v), smp(fp.stack)


def lashes(fp, length=0.4, col='#1a100c', n=20, lower=0.0, curl=0.5, flare=0.4, style=None, alpha=1.0, **_):
    h, E = fp.h, fp.h.E; r = E['r']; n = min(n, 20)
    style = style or ('lash' if length > 0.25 else 'lash_short')
    for s, ids in ((1, h.eyeL), (-1, h.eyeR)):
        c, R = h.eye_frame(s)
        for upper, L in ((1, length), (-1, lower)):
            if L <= 0: continue
            k, Q, S = _lid(fp, ids, upper, n)
            out = norm(Q - c); upv = R[:, 1] * upper; fwv = R[:, 2]; side = R[:, 0]
            ln = r * L * 1.25 * (0.35 + 0.65 * sstep(0.0, 0.55, k)) * (1 - 0.45 * sstep(0.85, 1.0, k)) * (1 + flare * (k - 0.5))
            d1 = norm(out * 0.35 + fwv * 1.0 - upv * 0.1); d2 = norm(out * 0.3 + fwv * 0.8 + upv * (0.15 + curl * 0.7) + side * 0.2)
            rows = np.array([Q - out * r * 0.02 - upv * r * 0.01, Q + d1 * ln[:, None] * 0.4, Q + (d1 * 0.4 + d2 * 0.35) * ln[:, None], Q + (d1 * 0.4 + d2 * 0.7) * ln[:, None]])
            m = st.sheet(rows, style if upper > 0 else 'lash_low', norm(fwv + upv * 0.6), t=np.array([0, 0.38, 0.7, 1.0]))
            st.tint(m, col, None, 0.85, 0.5, alpha * (1 if upper > 0 else 0.7), 0.2); m.meta['noao'] = True
            # when the lid closes the lashes swing down with it
            SS = np.tile(S, (4, 1, 1)); mo = {}
            ext = np.repeat([0, 0.4, 0.7, 1.0], n)
            for j, nm in enumerate(fp.names):
                d = SS[:, j]
                if np.abs(d).max() < 1e-6: continue
                if nm.startswith('blink'):
                    root = np.tile(Q, (4, 1)); rel = m.v - root
                    sw = rot_about(rel, np.zeros(3), R[:, 0] * s, 0.7 * ext * (upper > 0)) - rel
                    d = d + sw
                mo[nm] = d
            fp.add(m, st.mat(), mo)
