"""Turns a Head and its FaceRig into renderable parts: painted skin, teeth, tongue, brows, lashes, ears."""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import *
from surf import *
from head import *


class FaceParts:
    def __init__(self, head, rig, skel, origin, skin, scale=1.0, rot=None):
        """origin: world position of the head's local origin. skin: dict of colours."""
        self.h, self.r, self.sk, self.o, self.k = head, rig, skel, A(origin), scale
        self.R = np.eye(3) if rot is None else np.asarray(rot, float)
        self.S = D(dict(col='#d8a888', lip='#b06a60', blush='#d86a58', blushA=0.35, shadow='#7a5048', cavity='#3a0c0c', gum='#a84848', teeth='#ece4d0', tongue='#b85058',
                        lid='#a87060', lidA=0.3, brow=None, browA=0.5, mottle=0.05, rough=0.5, lipA=0.8, liner=None, linerA=0.0, stubble=None, socketA=0.25), skin)
        self.parts = []   # (mesh in local coords, morphs, bone|'skin')
        self.hero = self.S.get('hero', self.S.get('cls', 'skin') == 'skin')   # close-up skin, teeth and strand features
        self.extra_paint = []
        m = head.m; self.m = m
        self.outer = m.sub((m.a['bag'][m.f] == 0).all(1) & ~((m.a['feat'][m.f] == 2) & (m.a['ek'][m.f] < 0)).any(1))
        names = list(rig.shapes); self.names = names
        oid = self.outer_ids = np.where(np.isin(m.a['vid'], self.outer.a['vid']))[0]
        self.stack = np.stack([rig.shapes[k] for k in names], 1)  # nv, ns, 3
        self.obvh = self.outer.bvh()

    def W(self, p): return (np.asarray(p, float) * self.k) @ self.R.T + self.o
    def L(self, p): return ((np.asarray(p, float) - self.o) @ self.R) / self.k

    def place(self):
        """Put eye, jaw joints on the skeleton."""
        self.sk.set('eye_l', self.W(self.h.eye_frame(1)[0])); self.sk.set('jaw', self.W(self.r.hinge)); return self

    # ---- transfer of shapes to attached geometry
    def follow(self, P, gain=1.0, only=None, rigid=False):
        i, uv, _ = self.obvh.closest(P)
        S = self.obvh.sample(self.stack[self.outer_ids], i, uv) * gain
        if rigid: S[:] = S.mean(0)
        return {k: S[:, j] for j, k in enumerate(self.names) if (only is None or k in only) and np.abs(S[:, j]).max() > 1e-5}

    def add(self, m, mat, morphs=None, bone='head', follow=None, **kw):
        shade(m, mat)
        if follow is not None: morphs = {**(morphs or {}), **self.follow(m.v, follow, **kw)}
        self.parts.append([m, morphs or {}, bone]); return m

    def on(self, x, y, lift=0.0):
        """Points on the fitted face surface seen from the front."""
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        O = np.stack([x.ravel(), y.ravel(), np.full(x.size, 2.0)], 1)
        t, i, uv = self.obvh.cast(O, np.tile([0, 0, -1.], (len(O), 1)), 5)
        P = O + A(0, 0, -1) * t[:, None]
        bad = i < 0
        if bad.any(): P[bad] = self.h.clay.project(np.stack([O[bad, 0], O[bad, 1], np.full(bad.sum(), self.r.mc[2])], 1), it=20)
        N = np.tile(A(0, 0, 1.), (len(O), 1)); N[~bad] = norm(self.obvh.sample(self.outer.n, i[~bad], uv[~bad]))
        return (P + N * lift).reshape(x.shape + (3,)), N.reshape(x.shape + (3,))

    def onto(self, P, lift=0.0):
        i, uv, _ = self.obvh.closest(P); Q = self.obvh.sample(self.outer.v, i, uv); N = norm(self.obvh.sample(self.outer.n, i, uv))
        return Q + N * lift, N

    # ---- skin
    def skin(self, paint=None, dens=1.0):
        h, r, S, m = self.h, self.r, self.S, self.m
        a = m.a; V = m.v; fs, er, U = r.fs, r.er, r.U
        if self.hero: return self.hero_skin(paint, dens)
        ao = m.bvh().ao(V + m.n * 0.0005, m.n, 24, fs * 0.5, fs * 0.004)
        ao = np.where(a['bag'] > 0, np.minimum(ao, 0.5 - 0.1 * a['bag']).clip(0.08), ao)
        fl_ = S.get('aoF', 0.25); m.a['ao'] = np.where(a['bag'] > 0, np.clip(0.25 + 0.75 * ao, 0, 1), np.clip(fl_ + (1 - fl_) * ao, 0, 1)) if 'ao' not in a else a['ao']
        m.a['lp'] = V.copy()
        # smooth lip mask for painting
        m.a['lipm'] = np.clip(m.smoothed(1, 0.5, 0, None, a['lip']), 0, 1)
        m.a['lidm'] = np.where(a['feat'] == 2, 1 - sstep(0.6, 1.6, a['ek']), 0) * 1.0
        m.a['lidu'] = np.where(a['feat'] == 2, (a['eup'] > 0) * 1.0, 0)
        m.a['marg'] = np.where(a['feat'] == 2, 1 - sstep(0.0, 0.3, a['ek']), 0)
        m.a['seam'] = np.where((a['feat'] == 1), sstep(0.93, 1.0, a['mring']), 0)
        if paint: self.extra_paint.insert(0, paint)
        extra = self.extra_paint
        cheek, nose, ec = r.cheek, r.nose, r.ec

        def P(t):
            L = t['lp']; X = np.abs(L[:, 0]); Q = np.stack([X, L[:, 1], L[:, 2]], 1)
            n1 = fbm(L, 3.0 / fs, 3, 1); n2 = fbm(L, 14 / fs, 2, 2)
            t.mul(1 + S['mottle'] * n1 + S['mottle'] * 0.5 * n2)
            if 'col2' in S: t.mix(S['col2'], np.clip(0.5 + n1, 0, 1) * S.get('col2A', 0.3))
            bl = falloff(Q, cheek, fs * S.get('blushR', 0.42)) + falloff(Q, nose, fs * 0.25) * S.get('noseA', 0.8)
            t.mix(S['blush'], bl * S['blushA']); t.mask = np.clip(bl * 1.2, 0, 1) * (S.get('cls', 'skin') == 'skin')
            so = falloff(Q, ec + A(0, er * 0.2, er * 0.5), A(er * 2.0, er * 1.6, er * 2.5))
            t.mix(S['shadow'], so * S['socketA'])
            lo_ = S.get('lidLo', 0.4); t.mix(S['lid'], t['lidm'] * (lo_ + (1 - lo_) * t['lidu']) * S['lidA'])
            if S.get('brow') is not None and hasattr(self, 'browline'):
                d, _ = cKDTree(self.browline).query(Q); t.mix(S['brow'], sstep(self.broww * 1.5, self.broww * 0.3, d) * S['browA'])
            if S.get('stubble') is not None:
                sm = S['stubbleMask'](Q, t) if 'stubbleMask' in S else sstep(r.mc[1] + fs * 0.45, r.mc[1] + fs * 0.1, L[:, 1]) * sstep(-fs * 0.6, fs * 0.2, L[:, 2] - r.hinge[2])
                t.mix(S['stubble'], sm * S.get('stubbleA', 0.3) * (0.75 + 0.5 * fbm(L, 300, 1, 5)))
            lip = sstep(*S.get('lipE', (0.25, 0.7)), t['lipm'])
            for f in extra: f(t, Q, L)
            t.mix(S['lip'], lip * S['lipA'])
            t.rough = t.rough + 0.06 * n2 - 0.08 * falloff(Q, nose, fs * 0.3)
            t.rough = lerp(t.rough, S.get('lipR', 0.36), lip)
            t.h = t.h + lip * 0.00015 * fs / 0.1 * np.sin(L[:, 0] / U * 60)
            if S.get('liner') is not None: t.mix(S['liner'], np.clip(t['marg'] * 1.6, 0, 1) * (S.get('linerLo', 0.35) + (1 - S.get('linerLo', 0.35)) * t['lidu']) * S['linerA'])
            else: t.mix(S['shadow'], t['marg'] * 0.5)
            t.mul(1 - 0.55 * t['seam'] * S.get('seamA', 1.0))
            cav = t['cav']; t.mix(S['gum'], sstep(0.1, 0.4, cav)); t.mix(S['cavity'], sstep(0.45, 0.9, cav)); t.mask = t.mask * (1 - cav)
            t.rough = lerp(t.rough, 0.4, sstep(0.2, 0.5, cav))
        if 'p1' not in a: m.a['p1'] = np.full(len(V), S.get('trans', 0.12))
        self.skinmesh = m
        o, src = head_uv(h, S.get('mag', 2.2), S.get('sigma'))
        o.a['duv'] = o.a['kuv'] * 1.2 * self.k * S.get('dk', 1.0); o.meta['keepuv'] = True
        if 'uvk' in S: o.a['kuv'] = o.a['kuv'] * S['uvk']
        self.add(o, M(S.get('cls', 'skin'), S['col'], S['rough'], P, dens=dens), {k: d[src] for k, d in r.shapes.items()}, bone='skin')
        return m

    def hero_skin(self, paint=None, dens=1.0):
        import skin as sk
        h, r, S, m = self.h, self.r, self.S, self.m; a = m.a; V = m.v
        ao = m.bvh().ao(V + m.n * 0.0005, m.n, 32, r.fs * 0.5, r.fs * 0.004)
        ao = m.smoothed(1, 0.5, 0, None, ao)
        fl_ = S.get('aoF', 0.3)
        if 'ao' not in a: a['ao'] = np.where(a['bag'] > 0, np.clip(0.5 - 0.12 * a['bag'], 0.08, 1), np.clip(fl_ + (1 - fl_) * ao, 0, 1))
        a['lp'] = V.copy()
        a['lipm'] = np.clip(m.smoothed(1, 0.5, 0, None, a['lip']), 0, 1)
        a['lidm'] = np.where(a['feat'] == 2, 1 - sstep(0.6, 1.6, a['ek']), 0) * 1.0
        a['lidu'] = np.where(a['feat'] == 2, (a['eup'] > 0) * 1.0, 0)
        if paint: self.extra_paint.insert(0, paint)
        self.F = sk.prepare(self)
        self.skinmesh = m
        o, src = head_uv(h, S.get('mag', 2.6), S.get('sigma'))
        # the head takes most of its atlas; micro detail keeps an even size in metres
        o.a['duv'] = o.a['kuv'] * 1.2 * self.k * S.get('dk', 1.0); o.meta['keepuv'] = True
        o.a['kuv'] = o.a['kuv'] * S.get('uvk', 1.2 * self.k)
        self.add(o, M('skin', S['col'], S['rough'], sk.painter(self, self.F, self.extra_paint), dens=dens), {k: d[src] for k, d in r.shapes.items()}, bone='skin')
        return m

    # ---- mouth furniture
    def teeth(self, *args, **kw):
        if self.hero and not args:
            import features; return features.teeth(self, **kw)
        return self.teeth1(*args, **kw)

    def teeth1(self, w=None, h=None, n=10, depth=None, gap=0.0, lower=True, upper=True, over=0.30, size=1.0, fangs=0, arch=0.75, y=0.0, gums=True, col=None, buck=0.0, skip=(), uneven=0.0, lw=1.0, block=False, lh=1.0, tuck=0.0, strip=False, sweep_=1.25):
        hd, M_ = self.h, self.h.M; r = self.r
        w = w or M_['w'] * 0.72; th = h or M_['w'] * 0.26 * size
        c = hd.mouth_c + hd.mouth_up * y; inw, up = hd.mouth_in, hd.mouth_up; X = A(1, 0, 0)
        rec = depth if depth is not None else M_['roll'] * 1.8 + th * 0.35
        # follow the recession of the lip line toward the corners
        line = hd.mouth_line(np.linspace(0, 1, 12)); rec_c = (line[-1] - line[0]) @ inw
        rng = np.random.default_rng(3); self.strip = strip
        tm = M('gloss', col or self.S['teeth'], 0.28, lambda t: t.mix('#b8a888', t['root'] * 0.6), dens=0.35)
        gm = M('mouth', self.S['gum'], 0.35, dens=0.25)
        for jawside in ([1] if upper else []) + ([-1] if lower else []):
            ww = w * (1 if jawside > 0 else 0.93 * lw); rc = rec + (0 if jawside > 0 else th * 0.40)
            def arc(s):
                ang = s * sweep_
                return c + np.outer(np.sin(ang) / math.sin(sweep_) * ww, X) + np.outer(rc + (1 - np.cos(ang)) / (1 - math.cos(sweep_)) * max(rec_c * arch, ww * 0.55), inw)
            pieces = []
            if strip:
                # one continuous arch with shallow grooves between teeth
                K_ = n * 4 + 1; ss_ = np.linspace(-1, 1, K_); P_ = arc(ss_); tg_ = norm(np.gradient(P_, axis=0))
                fw_ = norm(np.cross(tg_, up)); fw_ = fw_ * np.sign(-(fw_ @ inw))[:, None]
                ph_ = (np.arange(K_) % 4) / 4; grv = np.array([1.0, 0.15, 0.0, 0.15])[np.arange(K_) % 4]
                fr_ = 1 - np.abs(ss_); ln_ = th * (0.8 + 0.3 * fr_) * (lh if jawside < 0 else 1)
                tip_ = -over * th if jawside > 0 else th * 0.30
                G_, R_ = [], []
                for hh_, dd_, gk in ((0.0, 0.5, 0.0), (0.04, 0.12, 1.0), (0.18, 0.0, 1.0), (0.6, -0.04, 0.8), (1.2, 0.1, 0.3)):
                    G_.append(P_ + up * jawside * (tip_ + hh_ * ln_ + grv * gk * th * (0.08 if hh_ < 0.1 else 0))[:, None] - fw_ * ((dd_ * 0.4 + grv * gk * 0.07) * th)[:, None])
                    R_.append(np.full(K_, hh_) + grv * 0.3)
                g = grid(np.array(G_)); g.a['root'] = np.clip(np.array(R_).ravel(), 0, 1)
                if (g.n[2 * K_:3 * K_] * fw_).sum() < 0: g.flip()
                pieces.append(g); n_ = 0
            else: n_ = n
            ss = (np.arange(n_) + 0.5) / n * 2 - 1
            for k, s in enumerate(ss):
                if (jawside, k) in skip: continue
                p = arc(np.array([s]))[0]; tg = norm(arc(np.array([s + 0.02]))[0] - arc(np.array([s - 0.02]))[0])
                fw = norm(np.cross(tg, up)); 
                if fw @ inw > 0: fw = -fw
                pitch = np.linalg.norm(arc(np.array([s + 1 / n]))[0] - arc(np.array([s - 1 / n]))[0])
                front = 1 - abs(s)
                ln = th * (0.75 + 0.35 * front) * (1 + uneven * rng.uniform(-1, 1)) * (1 + buck * (abs(s) < 0.25))
                if fangs and abs(abs(s) - 0.5) < 1.01 / n: ln *= 1 + fangs
                wd = pitch * (0.5 - gap) * (1.08 if front > 0.6 else 1.0)
                if jawside < 0: ln *= lh
                R3 = np.stack([tg, up * jawside, np.cross(tg, up * jawside)], 1)
                # tooth: rounded slab from tip (y=0) to root
                prof = [(0.05, 0.0), (0.8, 0.06), (1.0, 0.35), (0.8, 1.15)]
                if block: prof = [(0.05, 0.0), (0.7, 0.01), (0.95, 0.08), (1.0, 0.3), (0.9, 1.15)]
                if fangs and ln > th * 1.3: prof = [(0.05, -0.1), (0.5, 0.3), (1.0, 0.8), (0.8, 1.15)]
                g = lathe([(q, z) for q, z in prof], 8 if block else 6)
                if block: g.v[:, [0, 2]] = np.sign(g.v[:, [0, 2]]) * np.abs(g.v[:, [0, 2]]) ** 0.6
                g.v = g.v * A(wd, ln, wd * 0.62); g.a['root'] = np.clip(g.v[:, 1] / ln, 0, 1)
                tipoff = -over * th if jawside > 0 else th * 0.30
                g.xform(t=p + up * jawside * tipoff, rot=R3); g.normals(); pieces.append(g)
            T = merge(pieces)
            if tuck:
                # keep every tooth behind the lips
                back = self.clearance(T.v, inw, tuck)
                if back > 0: T.v = T.v + inw * back; rc_extra = back
                else: rc_extra = 0.0
            else: rc_extra = 0.0
            T.a['ao'] = np.clip(1.0 - 0.5 * np.abs((T.v - c) @ X) / ww - 0.3 * T.a['root'], 0.3, 1) * (0.85 if jawside > 0 else 0.7)
            if strip: T.a['ao'] = np.clip(1.0 - 0.45 * (np.abs((T.v - c) @ X) / ww) ** 2 - 0.2 * T.a['root'], 0.4, 1) * (0.95 if jawside > 0 else 0.8)
            mo = self.teeth_mo(T.v, jawside, th)
            self.add(T, tm, mo)
            if gums:
                pth = arc(np.linspace(-1.05, 1.05, 14)) + up * jawside * th * 0.95 + inw * (th * 0.12 + rc_extra)
                G = sweep(pth, np.stack([np.full(14, th * 0.3), np.full(14, th * 0.42)], 1), 6, up=up)
                G.fill('ao', 0.5); self.add(G, gm, self.teeth_mo(G.v, jawside, th))
        self.teeth_at = (c + inw * rec, w, th)

    def clearance(self, P, inw, gap):
        """How far points must move along `inw` to sit `gap` behind the outer skin."""
        O = P - inw * 0.5; t, i, _ = self.obvh.cast(O, np.tile(inw, (len(P), 1)), 1.0)
        need = np.where((i >= 0) & (t - 0.5 < 0.015 * self.r.fs / 0.08), t - 0.5 + gap, 0.0); return float(min(max(need.max(), 0.0), 0.02 * self.r.fs / 0.08))

    def teeth_mo(self, P, side, th):
        # teeth tuck back when the lips push forward or press, so they never poke through
        inw = self.h.mouth_in; X = A(1, 0, 0); mo = {} if side > 0 else {'jawOpen': self.jaw_delta(P)}
        nar = -np.outer(P[:, 0], X * 0.25)
        if getattr(self, 'strip', False):
            for sf, s in (('L', 1), ('R', -1)): mo['smile' + sf] = np.outer(np.clip(P[:, 0] * s / (th * 2.5), 0, 1) ** 1.5, X * s * th * 0.35 - inw * th * 0.1)
            mo['wide'] = np.outer(P[:, 0], X * 0.1)
        mo['pucker'] = nar + inw * th * 0.8; mo['funnel'] = nar * 0.7 + inw * th * 0.4; mo['press'] = np.tile(inw * th * 0.5, (len(P), 1))
        return mo

    def jaw_delta(self, P, w=1.0):
        return rot_about(P, self.r.hinge, A(1, 0, 0), math.radians(self.h.J.get('open', 16)) * w) - P

    def tongue(self, w=None, l=None):
        if self.hero:
            import features; return features.tongue(self, w, l)
        hd, M_ = self.h, self.h.M; c, tw, th = self.teeth_at
        w = w or tw * 0.62; l = l or M_['depth'] * 0.75; inw, up = hd.mouth_in, hd.mouth_up
        R3 = np.stack([A(1, 0, 0), up, -inw], 1)
        g = sphere((0, 0, 0), 1, 12, 8); g.v = g.v * A(w, th * 0.45, l * 0.5)
        g.v[:, 1] -= th * 0.12 * np.exp(-(g.v[:, 0] / (w * 0.25)) ** 2) * (g.v[:, 1] > 0)
        g.xform(t=c + inw * (l * 0.5 + th * 0.5) - up * th * 0.75, rot=R3); g.normals(); g.fill('ao', 0.55)
        # sticking the tongue out: the tip stretches past the lips and curls down
        back = c + inw * (l + th * 0.5); s = np.clip(1 - ((g.v - c) @ inw - th * 0.5) / l, 0, 1) ** 1.3
        reach = np.linalg.norm(c - hd.mouth_c) + th * 0.5 + l * 0.75
        out = -np.outer(s * reach, inw) + np.outer(s * th * 0.5 - s ** 3 * th * 0.9, up) - np.outer(g.v[:, 0] * s * 0.15, A(1, 0, 0))
        self.add(g, M('mouth', self.S['tongue'], 0.3, dens=0.3), {'jawOpen': self.jaw_delta(g.v), 'tongue': out})

    # ---- brows
    def brows(self, pts, w, th=None, col='#3a2418', n=12, taper=(0.7, 1.0, 0.25), lift=0.0, hairs=0, hairlen=1.0, sink=0.3, rough=0.7, **kw):
        """pts: (x, y) control points on the left brow from inner to outer. w: half height."""
        if self.hero:
            import features; return features.brows(self, pts, w, th, col, taper, hairlen=hairlen, **kw)
        P2 = curve(pts, n); t = np.linspace(0, 1, n)
        wd = w * np.interp(t, [0, 0.35, 1], taper); th = th or w * 0.45
        P, N = self.on(P2[:, 0], P2[:, 1])
        P = P + N * (th * (0.5 - sink) + lift)
        T = norm(np.gradient(P, axis=0))
        g = sweep(P, np.stack([wd, th * (0.4 + 0.6 * wd / wd.max())], 1), 8, up=N, capn=2)
        g.a['duv'] = np.stack([g.a['uv'][:, 0] * 0.5 + g.a['uv'][:, 1] * 0.25, g.a['uv'][:, 1] * 0.6], 1)
        self.browline = curve(P, 40); self.broww = w
        mat = M('brow', col, rough, lambda tx: tx.mul(0.8 + 0.4 * fbm(tx.P * A(1, 0.3, 1), 400, 2)))
        ms = [g]
        rng = np.random.default_rng(1)
        for i in range(hairs):
            u = rng.uniform(0.02, 0.95); j = min(int(u * (n - 1)), n - 2); f = u * (n - 1) - j
            p = lerp(P[j], P[j + 1], f); nn = norm(lerp(N[j], N[j + 1], f)); tg = T[j]; sd = norm(np.cross(nn, tg))
            off = rng.uniform(-0.9, 0.9); p = p + sd * off * wd[j]
            d = norm(tg + sd * (0.9 * (1 - u) - off * 0.5 + rng.uniform(-0.3, 0.3)) + nn * 0.25)
            L = w * rng.uniform(1.0, 1.9) * hairlen
            q = np.array([p - d * L * 0.3, p + d * L * 0.4 + nn * th * 0.5, p + d * L])
            hm = sweep(q, np.array([w * 0.16, w * 0.13, w * 0.02]), 3, cap=(False, False)); hm.a['duv'] = hm.a['uv']; ms.append(hm)
        G = merge(ms)
        for g2 in (G, G.mirrored()): self.add(g2, mat, follow=1.0, only=[k for k in self.names if k.startswith(('brow', 'sneer', 'cheek', 'squint'))])
        return G

    # ---- lashes
    def lashes(self, length=0.4, col='#1a100c', n=30, th=0.06, lower=0.0, curl=0.5, flare=0.4, clump=7, **kw):
        if self.hero:
            import features; return features.lashes(self, length, col, n, lower, curl, flare, **kw)
        h, E = self.h, self.h.E; r = E['r']; a = self.m.a
        for s, ids in ((1, h.eyeL), (-1, h.eyeR)):
            ring = ids[2]; c, R = h.eye_frame(s)
            for upper, L in ((1, length), (-1, lower)):
                if L <= 0: continue
                sel = ring[(a['eup'][ring] == upper)]; sel = sel[np.argsort(a['et'][sel])]
                P = self.m.v[sel]; tt = a['et'][sel]
                k = np.linspace(0.06, 0.99, n); Q = np.stack([np.interp(k, tt, P[:, i]) for i in range(3)], 1)
                out = norm(Q - c); upv = R[:, 1] * upper; fwv = R[:, 2]; side = R[:, 0]
                ln = r * L * (0.25 + 0.75 * sstep(0.0, 0.6, k)) * (1 - 0.5 * sstep(0.85, 1.0, k)) * (1 + flare * (k - 0.5))
                d1 = norm(out * 0.3 + fwv * 1.0 - upv * 0.05 + side * 0.15); d2 = norm(out * 0.25 + fwv * 0.9 + upv * (0.1 + curl * 0.6) + side * 0.35)
                rows = [Q - out * r * 0.03, Q + d1 * ln[:, None] * 0.45, Q + (d1 * 0.45 + d2 * 0.6) * ln[:, None]]
                tipk = np.where(np.arange(n) % 2 == 0, 1.0, 0.75 if clump else 1.0)
                rows[2] = Q + (rows[2] - Q) * tipk[:, None]
                G = np.array(rows)
                src = np.concatenate([np.tile(np.arange(n), 3)] * 2)
                near = sel[np.abs(tt[None] - k[:, None]).argmin(1)][src]
                mo = {nm: self.stack[near, j] for j, nm in enumerate(self.names) if np.abs(self.stack[near, j]).max() > 1e-6}
                mm = merge([grid(G), grid(G, flip=True)])
                mm.n = np.tile(norm(fwv + upv * 0.5), (len(mm.v), 1))
                self.add(mm, M('lash', col, 0.6, dens=0.3), mo)

    def ears(self, m, base, tip, mat, spring='ear', **kw):
        """Attach a left ear mesh (local coords, attr 't' 0 at root .. 1 at tip), mirrored, on sprung helper bones."""
        base, tip = A(base), A(tip); self.sk.set('ear_l', self.W(base))
        for s, sf in ((1, '_l'), (-1, '_r')):
            g = m if s > 0 else m.mirrored(); X = A(s, 1, 1)
            if spring:
                nm = self.sk.add('earx' + sf, 'ear' + sf, self.W(base * X), k='spring', s=spring, ear=s, col=0, tip=[round(float(v), 4) for v in ((tip - base) * X * self.k) @ self.R.T], **kw)
                w = sstep(0.05, 0.45, g.a['t']); self.add(g, mat, bone={'head': 1 - w, nm: w})
            else: self.add(g, mat, bone='ear' + sf)

    # ---- finish: move to world, assign weights
    def neck_ring(self, neck_w=None):
        """World positions, normals and weights of the open bottom ring."""
        ids = self.h.bottom; L = self.h.m.v[ids]; P = self.W(L)
        tmp = Mesh(P, np.zeros((0, 3)))
        if neck_w: self.sk.blend(tmp, neck_w(P, L))
        else: self.sk.rigid(tmp, 'head')
        return P, self.h.m.n[ids] @ self.R.T, tmp.w

    def finish(self, neck_w=None):
        """neck_w(P_world, V_local) -> {bone: w} for the skin; default rigid on head."""
        out = []
        for m, mo, bone in self.parts:
            L = m.v.copy(); m.v = self.W(L); mo = {k: (d * self.k) @ self.R.T for k, d in mo.items()}
            if m.n is not None: m.n = m.n @ self.R.T
            if 'lp' not in m.a: m.a['lp'] = L
            if m.w is None:
                if bone == 'skin' or (callable(bone)):
                    fn = neck_w if bone == 'skin' else bone
                    if fn: self.sk.blend(m, fn(m.v, L))
                    else: self.sk.rigid(m, 'head')
                elif isinstance(bone, dict): self.sk.blend(m, bone)
                else: self.sk.rigid(m, bone)
            for k in list(m.a):
                if k in ('ab', 'vid', 'feat', 'eside', 'et', 'eup', 'ek', 'ew', 'jawc', 'ms', 'mside', 'mring', 'lip', 'bag', 'jaw') : del m.a[k]
                elif k in ('g', 'uv') and not m.meta.get('keep'):
                    if k == 'uv' and m.meta.get('grid') and 'kuv' not in m.a: m.a['kuv'] = m.a['uv'] - m.a['uv'].min(0)
                    del m.a[k]
            out.append((m, mo))
        return out

    def eye_def(self, **kw):
        from scipy.spatial.transform import Rotation
        E = self.h.E; c, R = self.h.eye_frame(1); R = self.R @ R
        q = Rotation.from_matrix(R).as_quat()
        d = dict(r=round(E['r'] * self.k, 5), q=[round(float(x), 5) for x in q], lidTop=round(math.sin(math.radians(E['up'])) + 0.12, 3), lidBot=round(math.sin(math.radians(E['lo'])) + 0.2, 3))
        if self.hero:
            # the opening between the lids, so the eye shader can shade right up to them
            t = np.linspace(0, 1, 9); az, base, up, lo = self.h.lid_angles(t, True)
            r3 = lambda v: [round(float(x), 3) for x in v]
            d['lids'] = dict(az=r3([az[0], az[-1]]), up=r3(base + up), lo=r3(base + lo))
        d.update(kw); return d

    def eye_guard(self):
        return [dict(c=[round(float(x), 5) for x in self.W(self.h.eye_frame(s)[0])], r=self.h.E['r'] * self.k) for s in (1, -1)]
