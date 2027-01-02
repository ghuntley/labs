"""Grooms strand cards into hairdos.
A hairdo is a set of flow surfaces (Flow), each a grid whose rows run from root to tip. Over them lie sculpted
clumps: rounded bundles of cards that hug the surface, share one course and one tone, and gather toward their tips.
A painted under-shell fills the gaps and casts the shadow; a few blended wisps soften the outline and the hairline.
Head-local coordinates."""
import math
import numpy as np
from scipy.ndimage import gaussian_filter
from kit import *
import strands as st
import hairdos as hd
from hair import groom_merge
from body import ring_fix


class Flow(hd.Patch):
    """A flow surface that can be sampled past its edges: t > 1 runs on along the last direction, u outside 0..1 sideways."""

    def __init__(self, G, N=None, closed=False, out=(0, -0.02, -0.01), smooth=1.5):
        G = np.array(G, float)
        if N is None:
            N = hd.gnorm(G, closed)
            if ((G - A(out)) * N).sum() < 0: N = -N
        if smooth: N = norm(gaussian_filter(N, (smooth, smooth, 0), mode=('nearest', 'wrap' if closed else 'nearest', 'nearest')))
        super().__init__(G, N, closed)
        self.R, self.C = G.shape[:2]
        self.width = np.linalg.norm(np.diff(np.concatenate([G, G[:, :1]], 1) if closed else G, axis=1), axis=2).sum(1)
        self.length = np.linalg.norm(np.diff(G, axis=0), axis=2).sum(0)
        k = max(1, self.R // 10); j = max(1, self.C // 12)
        two = lambda E: np.stack([E, E])
        self.dt = two((G[-1] - G[-1 - k]) * ((self.R - 1) / k)); self.d0 = two((G[k] - G[0]) * ((self.R - 1) / k))
        self.du0 = np.stack([(G[:, j] - G[:, 0]) * ((self.C - 1) / j)] * 2, 1); self.du1 = np.stack([(G[:, -1] - G[:, -1 - j]) * ((self.C - 1) / j)] * 2, 1)

    @classmethod
    def of(cls, p, **kw): return p if isinstance(p, cls) else cls(p.G, p.N, p.closed, **kw)

    def at(self, u, t, off=0.0):
        u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float))
        P = hd.gsamp(self.G, u, t, self.closed); N = norm(hd.gsamp(self.N, u, t, self.closed))
        hi, lo = np.maximum(t - 1, 0), np.minimum(t, 0)
        if hi.any(): P = P + hd.gsamp(self.dt, u, 0 * u, self.closed) * hi[..., None]
        if lo.any(): P = P + hd.gsamp(self.d0, u, 0 * u, self.closed) * lo[..., None]
        if not self.closed:
            a, b = np.minimum(u, 0), np.maximum(u - 1, 0)
            if a.any(): P = P + hd.gsamp(self.du0, 0 * t, t) * a[..., None]
            if b.any(): P = P + hd.gsamp(self.du1, 0 * t, t) * b[..., None]
        return P + N * np.asarray(off, float)[..., None], N

    def w(self, t): return np.interp(np.clip(t, 0, 1), np.linspace(0, 1, self.R), self.width)
    def L(self, u): return np.interp(np.clip(u, 0, 1), np.linspace(0, 1, self.C), self.length)


class Groom:
    def __init__(self, col, col2=None, root=None, tip=None, seed=1, var=0.05, gloss=0.5, center=(0, -0.02, -0.01), vol=0.45, round_=0.55):
        self.c0 = rgb(col); self.c1 = rgb(col2) if col2 is not None else np.clip(self.c0 * 1.25 + 0.02, 0, 1)
        self.root = rgb(root) if root is not None else self.c0 * 0.72
        self.tip = rgb(tip) if tip is not None else np.clip(lerp(self.c0, self.c1, 0.7) * 1.05, 0, 1)
        self.rng = np.random.default_rng(seed); self.seed = seed; self.var, self.gloss, self.c, self.vol, self.round = var, gloss, A(center), vol, round_
        self.cards, self.soft, self.cores, self.guides = [], [], [], []
        self.fibre = 1.0       # density of the real strands grown over the guides in close-up

    def volume(self, P):
        """Outward direction of the whole mass: round above the ears, cylindrical below."""
        d = np.array(P, float) - self.c; d[..., 1] = np.where(d[..., 1] < 0, d[..., 1] * 0.35, d[..., 1])
        return norm(d)

    def colour(self, P, tt, tone, depth):
        # tone drifts slowly through space so neighbouring cards agree
        k = np.clip(tone + 0.3 * fbm(P.reshape(-1, 3), 14, 2, self.seed).reshape(tt.shape), 0, 1)
        base = lerp(self.c0, self.c1, np.clip(0.2 + 0.6 * k + 0.3 * (depth - 0.5), 0, 1)[..., None])
        col = lerp(self.root, base, sstep(0.0, 0.22, tt)[..., None])
        return np.clip(lerp(col, self.tip, (sstep(0.5, 1.0, tt) * 0.55)[..., None]), 0, 1)

    def tone(self, around=0.5, k=0.24): return float(np.clip(self.rng.normal(around, k), 0.05, 0.95))

    # ---- one card from a grid
    def sheet(self, G, N, tile, tt, tone=0.5, depth=1.0, rank=None, ao=1.0, alpha=1.0, soft=False, rnd=None, vol=None, gloss=1.0):
        r = self.rng; R, C = G.shape[:2]
        f = lambda v: np.broadcast_to(np.asarray(v, float)[:, None] if np.ndim(v) == 1 else np.asarray(v, float), (R, C))
        tt, depth, ao, alpha = f(tt), f(depth), f(ao), f(alpha)
        vol = self.vol if vol is None else vol
        S = norm(lerp(N, self.volume(G), vol)) if vol else norm(N)
        m = st.sheet(G, tile, S, flip=bool(r.random() < 0.5), t=np.linspace(0, 1, R))
        col = self.colour(G, tt, tone, depth)
        o = (0.55 + 0.45 * depth) * (0.78 + 0.22 * sstep(0.0, 0.25, tt)) * ao
        st.tint(m, col.reshape(-1, 3), None, np.clip(o, 0.2, 1).ravel(), r.random() if rnd is None else rnd, alpha.ravel(), self.gloss * gloss * (0.6 + 0.4 * depth.ravel()))
        m.a['duv'][:, 1] = tt.ravel()
        m.fill('lodk', r.random() if rank is None else rank)
        (self.soft if soft else self.cards).append(m); return m

    def card(self, P, N, w, tile='clump', depth=1.0, rank=None, t01=(0.0, 1.0), taper=(0.6, 1.0, 0.75), across=1, cup=0.12, twist=0.0, tone=0.5, soft=False, alpha=1.0, vol=None, fade=0.0, ao=1.0, rnd=None):
        """A free ribbon along P."""
        P = np.asarray(P, float); n = len(P); N = norm(np.broadcast_to(np.asarray(N, float), P.shape))
        s = np.linspace(0, 1, n); T, B, F = frames_along(P, N)
        if twist:
            a = (twist * s)[:, None]; B = norm(B * np.cos(a) + F * np.sin(a)); F = norm(np.cross(T, B))
        W = np.broadcast_to(np.asarray(w, float), (n,)) * np.interp(s, [0, 0.3, 1], taper)
        x = np.linspace(-1, 1, across + 1)[None, :, None]
        G = P[:, None] + B[:, None] * (x * W[:, None, None] * 0.5) - F[:, None] * (cup * W[:, None, None] * x ** 2)
        S = norm(F[:, None] + B[:, None] * x * 0.3)
        al = alpha * (sstep(0.0, fade, s) if fade else np.ones(n))
        return self.sheet(G, S, tile, lerp(t01[0], t01[1], s), tone, depth, rank, ao, al, soft, rnd, vol)

    # ---- clumps over a flow surface
    def clumps(self, p, n=12, per=4, bulge=0.006, lift=0.003, t=(0.0, 1.0), u=(0.0, 1.0), rows=16, over=0.0, rag=0.08, gather=0.6, wave=0.0, wf=1.5,
               swell=0.0, drift=0.3, overlap=1.5, tiles=('dense', 'clump', 'clump2'), t01=(0.0, 1.0), sink=0.004, end_sink=0.0, flick=0.0, loose=0.25, fly=6,
               root=0.12, depth=(0.4, 1.0), rank=0.0, phase=None, layer=0.0, wisp=0.5, tipw=0.8, late=0.5):
        """Lay `n` clumps side by side across patch p, each with `per` cards over a broad base.
        gather pulls cards to the clump's centre toward the tip; wave (in clump widths) and swell (metres) bend whole clumps.
        layer: share of the length over which clumps start late, for layered cuts."""
        F = Flow.of(p); r = self.rng
        span = (u[1] - u[0]) / n; s = np.linspace(0, 1, rows)
        ph0 = r.uniform(0, 6.28) if phase is None else phase
        out = []
        for i in range(n):
            uc = u[0] + (i + 0.5 + r.uniform(-0.2, 0.2)) * span
            a = t[0] + (r.uniform(0, layer) if layer else 0.0) * (t[1] - t[0])
            ext = over / max(float(F.L(uc)), 1e-3)
            b = t[1] + ext * r.uniform(0.3, 1.2) - r.uniform(0, rag) * (t[1] - t[0])
            tt = lerp(a, b, s)
            ph = ph0 + i * 0.6 + r.uniform(-0.9, 0.9); dr = r.uniform(-drift, drift) * span
            env = sstep(0.08, 0.5, tt)
            cen = uc + dr * s ** 1.5 + wave * span * np.sin(tt * wf * 6.28 + ph) * env
            hw = span * 0.5 * overlap * lerp(1.0, 1 - gather * 0.6, sstep(0.35, 1.0, s)) * lerp(0.85, 1.0, sstep(0, 0.15, s))
            hb = bulge * r.uniform(0.7, 1.3) * sstep(0.0, 0.25, s) * (1 - 0.5 * sstep(0.7, 1.0, s))
            base = lift * r.uniform(0.6, 1.4) - (lift + sink) * (1 - sstep(0.0, root if not layer else 0.3, s)) - end_sink * sstep(0.8, 1.0, s)
            base = base + swell * np.sin(tt * wf * 6.28 + ph + 1.3) * env + flick * r.uniform(0.4, 1.3) * s ** 3
            tone = self.tone(); rnd = r.random()
            T01 = lerp(t01[0], t01[1], np.clip(tt, 0, 1))
            order = (i * 0.618034) % 1
            wm = np.maximum(F.w(tt), 0.03)

            def lay(x0, xw, h, across, tile, dp, rk, k0=0, k1=rows, al=1.0, soft=False, tn=tone, tp=tipw, fade=0.0):
                sl = slice(k0, k1); m = k1 - k0; q = np.linspace(0, 1, m)
                x = np.linspace(-1, 1, across + 1)[None]
                X = x0 + x * xw * np.interp(q, [0, 0.25, 1], [0.7 if k0 else 0.9, 1.0, tp])[:, None]
                U = cen[sl, None] + X * hw[sl, None]
                dome = np.sqrt(np.clip(1 - (X / 1.15) ** 2, 0, 1))
                rise = sstep(0, 0.3, q)[:, None] if k0 else np.ones((m, 1))
                H = base[sl, None] + hb[sl, None] * dome + h * rise - (0.004 * (1 - rise) if k0 else 0)
                G, N = F.at(U, tt[sl, None] + 0 * U, H)
                # roundness of the clump in the shading normal
                side = norm(np.gradient(G, axis=1))
                slope = (X / 1.15) * np.clip(hb[sl, None] / np.maximum(hw[sl, None] * wm[sl, None], 1e-3), 0, 1.0) * 1.6
                N2 = norm(N + side * (slope * self.round * 2)[..., None])
                alpha = al * (sstep(0, fade, q) if fade else np.ones(m))
                return self.sheet(G, N2, tile, T01[sl], tn, dp, rk, 0.66 + 0.34 * dome, alpha, soft, (rnd + r.uniform(-0.08, 0.08)) % 1)

            lay(0.0, 1.0, 0.0, 3, tiles[0], depth[0], rank + 0.25 * order)
            for j in range(per):
                f = (j + 0.5) / per; x0 = (f * 2 - 1) * 0.7 + r.uniform(-0.15, 0.15); z = (j * 0.618 + order) % 1
                k0 = int(r.integers(1, max(2, rows // 4))) if r.random() < late else 0
                k1 = rows - int(r.integers(0, max(1, rows // 6)))
                tl = tiles[1 + int(r.integers(len(tiles) - 1))]
                if r.random() < loose: tl = 'loose' if r.random() < 0.6 else 'loose2'
                lay(x0, r.uniform(0.4, 0.6), 0.0008 + 0.0018 * z, 1, tl, lerp(depth[0], depth[1], 0.5 + 0.5 * z),
                    rank + 0.3 + 0.6 * ((order + j / per * 0.37) % 1), k0, k1, tn=self.tone(tone, self.var * 2))
            if r.random() < wisp:
                lay(r.uniform(-0.6, 0.6), 0.45, 0.004, 1, 'loose2' if r.random() < 0.5 else 'wisp', depth[1], 1.0, rows // 3, rows, 0.8, True, fade=0.3)
            P, N = F.at(cen, tt, base + hb); out.append((P, N, hw * wm))
            if depth[1] > 0.8: self.guide(P + N * 0.002, N, hw * wm, hb, T01, tone)
        for i in range(fly):
            u0 = r.uniform(*u); a = r.uniform(t[0] + 0.15, max(t[0] + 0.16, t[1] - 0.35)); b = min(t[1] + 0.05, a + r.uniform(0.3, 0.55)); q = np.linspace(0, 1, 8)
            P, N = F.at(u0 + r.uniform(-0.06, 0.06) * q, lerp(a, b, q), lift + bulge + r.uniform(0.003, 0.010) * np.sin(np.pi * q * 0.85))
            self.card(P, N, r.uniform(0.010, 0.018), 'fly' if i % 2 else 'wisp', 1.0, 1.0, (a, min(b, 1)), cup=0, soft=True, alpha=0.7, fade=0.25)
        return out

    def lock(self, P, N=None, w=0.02, th=0.008, n=6, rows=14, tiles=('clump', 'clump2', 'clump', 'loose'), prof=((0, 0.5), (0.25, 1.0), (0.7, 0.85), (1, 0.3)),
             depth=1.0, t01=(0.1, 1.0), rank=0.2, core=True, tone=None, vol=None, arc=1.0, under=0.3, keep=0.9):
        """A free-standing rounded lock along P: a painted core wrapped in cards. w, th: half width and half thickness."""
        r = self.rng; P = resample(np.asarray(P, float), rows); s = np.linspace(0, 1, rows)
        if N is None: N = self.volume(P)
        elif np.ndim(N) == 2: N = norm(np.stack([np.interp(s, np.linspace(0, 1, len(N)), np.asarray(N)[:, i]) for i in range(3)], 1))
        else: N = np.tile(norm(N), (rows, 1))
        T, B, Nn = frames_along(P, N); k = prof(s) if callable(prof) else pchip(list(prof), s)
        tone = self.tone() if tone is None else tone; rnd = r.random()
        W_, H_ = w * k, th * k
        if core:
            e = max(4, int(rows * keep)); c = sweep(P[:e], np.stack([W_[:e] * 0.82 + 5e-4, H_[:e] * 0.82 + 5e-4], 1), 8, up=Nn[:e], capn=1)
            c.fill('seed', r.random()); c.a['t'] = lerp(t01[0], t01[1] * keep, c.a['t']); c.fill('under', under); self.cores.append(c)
        tt = lerp(t01[0], t01[1], s); ix = np.arange(rows)
        for i in range(n):
            # cards shingle around the upper side of the lock
            a0 = np.pi / 2 + ((i + 0.5) / n * 2 - 1) * np.pi * 0.6 * arc + r.uniform(-0.12, 0.12)
            da = np.pi * 0.6 * arc / n * 1.8
            x = np.linspace(-1, 1, 3)[None]; e = rows - 1 - int(r.integers(0, max(1, rows // 6)))
            idx = np.linspace(0, e, rows); gi = lambda V: np.interp(idx, ix, V); g = lambda V: np.stack([gi(V[:, c]) for c in range(3)], 1)
            Pc, Bc, Nc, Wc, Hc = g(P), norm(g(B)), norm(g(Nn)), gi(W_), gi(H_)
            A_ = a0 + x * da * np.interp(s, [0, 0.3, 1], [0.8, 1, 0.7])[:, None] + r.uniform(-0.3, 0.3) * s[:, None]
            z = (i * 0.618) % 1
            sc = (0.95 + 0.12 * z - 0.4 * (1 - sstep(0, 0.15, s)))[:, None, None]
            ca, sa = np.cos(A_)[..., None], np.sin(A_)[..., None]
            G = Pc[:, None] + Bc[:, None] * ca * (Wc[:, None, None] * sc + 8e-4) + Nc[:, None] * sa * (Hc[:, None, None] * sc + 8e-4)
            S = norm(Bc[:, None] * ca * 0.7 + Nc[:, None] * (sa + 0.3))
            self.sheet(G, S, tiles[i % len(tiles)], gi(tt), self.tone(tone, self.var * 2), depth * (0.7 + 0.3 * max(0, math.sin(a0))),
                       rank + 0.5 * z, 1.0, 1.0, False, (rnd + r.uniform(-0.08, 0.08)) % 1, vol)
        self.guide(P + Nn * H_[:, None], Nn, W_, H_, tt, tone)
        return P

    def guide(self, P, N, hw, hb, tt, tone=0.5, n=14):
        """Record the crest of a clump; the runtime grows real strands around it for close-ups."""
        if not self.fibre: return
        s = np.linspace(0, 1, len(P)); q = np.linspace(0.04, 1, n); gi = lambda V: np.interp(q, s, V)
        g3 = lambda V: np.stack([gi(V[:, i]) for i in range(3)], 1)
        P, N, hw, hb, tt = g3(P), norm(g3(N)), gi(hw), gi(hb), gi(tt)
        for _ in range(2): P[1:-1] = P[1:-1] * 0.5 + (P[:-2] + P[2:]) * 0.25
        col = self.colour(P, tt, tone, np.ones(n))
        self.guides.append((P, norm(lerp(N, self.volume(P), self.vol)), hw, hb, tt, col))

    def guidemesh(self):
        if not self.guides: return None
        ms = []
        for P, N, hw, hb, tt, col in self.guides:
            n = len(P); i = np.arange(n - 2)
            m = Mesh(P, np.stack([i, i + 1, i + 2], 1), N)
            m.a = {'kuv': np.zeros((n, 2)), 'duv': np.stack([np.minimum(hw, 0.5), np.minimum(hb, 0.5)], 1), 'scol': np.c_[col, tt], 'col': col,
                   'ao': np.ones(n), 'p1': np.full(n, self.gloss), 'alpha': np.full(n, min(1, self.fibre / 2))}
            ms.append(m)
        m = merge(ms); m.meta = {'notex': True, 'noocc': True, 'strand': True, 'norebind': True, 'nohelp': True, 'noao': True}
        return m

    def edge(self, p, side=0, n=8, t=(0.0, 0.6), reach=0.012, w=0.012, tiles=('loose', 'loose2', 'wisp'), alpha=0.85, W=None, soft=True, ln=(0.2, 0.4)):
        """Strands that leave the scalp just outside the edge of a patch and run into it, softening the border."""
        F = Flow.of(p); r = self.rng; d = side * 2 - 1
        for i in range(n):
            a = lerp(t[0], t[1], (i + r.random()) / n); b = min(1.0, a + r.uniform(*ln)); q = np.linspace(0, 1, 8); tt = lerp(a, b, q)
            wm = np.maximum(F.w(tt), 0.03)
            u0 = side + d * reach * r.uniform(0.4, 1.2) / wm; u1 = side - d * r.uniform(0.02, 0.08)
            P, N = F.at(lerp(u0, u1, sstep(0, 0.8, q)), tt, 0.001 + 0.005 * q)
            if W is not None:
                D = norm(P - W.S.c); sk = W.S.c + D * (W.skull(D, True) + 0.0012)[:, None]
                P = lerp(sk, P, sstep(0.0, 0.6, q)[:, None])
            self.card(P, N, w * r.uniform(0.7, 1.3), tiles[i % len(tiles)], 0.6, 0.8, (a * 0.5, b), (0.8, 1, 0.7), cup=0, soft=soft, alpha=alpha, fade=0.2)

    def hairline(self, W, n=60, az=(-80, 80), L=0.016, w=0.012, flow=None, alpha=0.6):
        """Fine short hairs rooted just below the hairline, drawn soft over the skin."""
        r = self.rng
        for i in range(n):
            a = lerp(az[0], az[1], (i + r.random()) / n); e = float(W.line(a)) + r.uniform(-2.5, 1.5)
            d0 = hd.sdir(a, e)
            f = flow(a) if flow else (np.sign(a) * 10, 8)
            d1 = hd.sdir(a + f[0] * L / 0.018, e + f[1] * L / 0.018)
            D = hd.arc(d0, d1, n=4); q = np.linspace(0, 1, 4)
            P = W.S.c + D * (W.skull(D, True) + 0.0012 + 0.005 * q ** 1.5)[:, None]
            self.card(P, D, w * r.uniform(0.7, 1.3), 'fuzz', 0.5, 0.5, (0.0, 0.3), (1, 1, 0.8), cup=0, soft=True, alpha=alpha, vol=0.2)

    def plait(self, P, w, up=(0, 0, -1), taper=0.6, tuft=0.15, turns=None, per=3, flat=0.8, loose=0, seg=8, t01=(0.3, 0.9), grow=0.0, shrink=0.0, res=10):
        """Three-strand braid. Each strand is a smooth core wrapped in long cards that follow the weave."""
        r = self.rng; P = np.asarray(P, float); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        turns = turns or max(3, L / (w * 3.0)); n = int(turns * res) + 1
        body = resample(P, 200); Lb = int(200 * (1 - tuft)); Q = resample(body[:Lb], n)
        if np.ndim(up) == 2: up = norm(np.stack([np.interp(np.linspace(0, 1 - tuft, n), np.linspace(0, 1, len(up)), np.asarray(up)[:, i]) for i in range(3)], 1))
        T, B, N = frames_along(Q, up); t = np.linspace(0, 1, n)
        ww = w * lerp(1, taper, t) * (1 - grow * (1 - sstep(0, 0.25, t))) * (1 - shrink * sstep(0.75, 1, t))
        cores = []
        for s in range(3):
            ph = t * turns * 2 * np.pi + s * 2 * np.pi / 3
            C = Q + B * (np.sin(ph) * ww * 0.55)[:, None] + N * (np.sin(2 * ph) * ww * 0.24)[:, None]
            rad = ww * 0.47 * (1 + 0.10 * np.cos(2 * ph))
            m = sweep(C, np.stack([rad * 0.92, rad * 0.92 * flat], 1), seg, up=N, capn=1); m.fill('seed', 0.2 + s * 0.3); m.fill('under', 0.15)
            m.a['t'] = lerp(t01[0], t01[1], m.a['t']); cores.append(m)
            _, b2, n2 = frames_along(C, N)
            step = int(res * 1.5)
            for i0 in range(0, n - 4, step):
                i1 = min(n - 1, i0 + step + max(2, res // 3)); sl = slice(i0, i1 + 1); q = np.linspace(0, 1, i1 - i0 + 1)
                for j in range(per):
                    a = (np.pi / 2 + (j - (per - 1) / 2) * (3.6 / per) if per < 4 else j / per * 2 * np.pi) + r.uniform(-0.2, 0.2)
                    A_ = a + np.linspace(-0.95, 0.95, 3)[None]
                    ca, sa = np.cos(A_)[..., None], np.sin(A_)[..., None]
                    sc = (1.02 - 0.3 * (1 - sstep(0, 0.2, q)) - 0.25 * sstep(0.85, 1, q))[:, None, None] * rad[sl, None, None]
                    G = C[sl, None] + (b2[sl, None] * ca + n2[sl, None] * sa * flat) * sc
                    S = norm(b2[sl, None] * ca + n2[sl, None] * sa)
                    vis = 0.72 + 0.28 * (np.sin(2 * ph[sl]) * 0.5 + 0.5)
                    self.sheet(G, S, 'bound2' if j % 2 else 'bound', lerp(t01[0], t01[1], t[sl]), 0.3 + 0.2 * s, 0.85, 0.1 + 0.6 * ((i0 // step * 0.618 + j * 0.3 + s * 0.17) % 1), vis, vol=0.0)
        for i in range(int(loose)):
            i0 = int(r.integers(0, max(1, n - 12))); i1 = min(n - 1, i0 + 12); q = np.linspace(0, 1, 6); idx = np.linspace(i0, i1, 6).astype(int)
            a = r.uniform(0, np.pi); o = B[idx] * math.cos(a) + N[idx] * math.sin(a)
            self.card(Q[idx] + o * (ww[idx] * (0.8 + 0.35 * np.sin(np.pi * q)))[:, None], o, ww[i0] * 0.6, 'wisp', 1, 1, (0.5, 0.7), cup=0, soft=True, alpha=0.7, vol=0, fade=0.3)
        if tuft > 0:
            E = resample(body[Lb - 8:], 9); q = np.linspace(0, 1, 9)
            c = sweep(E[:7], ww[-1] * (0.55 + 0.25 * np.sin(np.pi * q[:7] * 1.2)) * (1 - 0.7 * q[:7] ** 3), 8, capn=1); c.fill('seed', 0.5); c.fill('under', 0.2); c.fill('t', 0.9); cores.append(c)
            for i in range(14):
                a = i / 14 * 2 * np.pi + r.uniform(-0.2, 0.2); o = B[-1] * math.cos(a) + N[-1] * math.sin(a)
                rr = ww[-1] * (0.45 + 0.45 * np.sin(np.pi * q * 0.75)) * r.uniform(0.8, 1.15)
                self.card(E + o * rr[:, None], np.tile(o, (9, 1)), ww[-1] * 1.1, ('tuft', 'tuft2', 'loose')[i % 3], 0.9, 0.2 + 0.05 * i, (0.8, 1.0), vol=0.0)
        self.cores += cores
        return cores

    # ---- output
    def mesh(self, occluders=(), reach=0.05, occ=0.4):
        """All opaque cards as one mesh, with occlusion from the masses they lie on."""
        m = st.join(self.cards)
        # ranks become the share of triangles kept before each card
        order = np.argsort([c.a['lodk'][0] for c in self.cards], kind='stable'); tri = np.array([len(c.f) for c in self.cards], float)
        q = np.empty(len(tri)); q[order] = (np.cumsum(tri[order]) - tri[order]) / tri.sum()
        m.a['lodk'] = np.repeat(q, [len(c.v) for c in self.cards])
        oc = [Mesh(o.v, o.f, o.n) for o in occluders if o is not None]
        if oc:
            b = merge(oc).bvh(); o = b.ao(m.v + m.n * 0.003, m.n, 16, reach, 0.002)
            m.a['ao'] = np.clip(m.a['ao'] * (1 - occ + occ * o), 0.25, 1)
        return m

    def softmesh(self):
        if not self.soft: return None
        m = st.join(self.soft); m.a.pop('lodk', None); return m

    def core(self, *extra):
        return groom_merge([*extra, *self.cores])


def shell(W, F, depth=0.004, t=(0.0, 1.0), u=(0.0, 1.0), rows=18, cols=24, lip=0.0, sidelip=(0.0, 0.0), t01=(0.0, 1.0), sink=(0.004, 0.0), out=None):
    """Under-shell beneath a flow surface."""
    F = Flow.of(F); uu, tt = np.meshgrid(np.linspace(u[0], u[1], cols, endpoint=not F.closed), np.linspace(t[0], t[1], rows))
    G, _ = F.at(uu, tt, -depth)
    if out is None: i, j = F.R // 2, F.C // 2; out = F.G[i, j] - F.N[i, j] * 0.1
    W.sheet(G, F.closed, sink=sink, clumps=0, amp=0, lip=lip, sidelip=sidelip, t01=t01, out=out)
    return W.shells[-1]


def under_mat(g, k=0.85, **kw):
    c = lambda v: np.clip(v * k, 0, 1)
    kw.setdefault('depth', 0.10); kw.setdefault('v', 0.08)
    return hd.wig_mat(c(lerp(g.c0, g.c1, 0.4)), c(g.c1), root=c(g.root), tip=c(lerp(g.c0, g.tip, 0.5)), **kw)


def _extras(lk, keep, hair):
    ex = lk.__dict__.setdefault('ex', {}); e = ex.setdefault('body:strands', {}); e['keep'] = list(keep); e['noshadow'] = 1
    e['hair'] = dict(hair or {})
    ex.setdefault('body:soft', {})['hair'] = dict(hair or {})


def wear(c, lk, g, core, hang_=None, name='hair', hair=None, keep=(0.45, 0.15), mat=None, occ=0.4):
    """Put a groom and its under-shell on a look. hang_ as in styles.hair_do."""
    from styles import hair_do
    from wardrobe import to_world
    cards = g.mesh([core, c.fp.outer], occ=occ)
    H = hair_do(c, lk, core, None, mat or under_mat(g), None, hang_, name)
    def put(m, grp):
        w = to_world(c.fp, m); w.meta = dict(m.meta)
        if hang_: c.sk.transfer(w, H)
        return lk.add(w, st.mat(), None if hang_ else 'head', group=grp, name=name)
    put(cards, 'body:strands')
    sm = g.softmesh()
    if sm is not None: put(sm, 'body:soft')
    _extras(lk, keep, hair)
    gm = g.guidemesh()
    if gm is not None:
        gm.a['duv'] = gm.a['duv'] * c.fp.k; put(gm, 'body:guides')
        lk.ex['body:guides'] = dict(guides=14, width=round(0.0003 * c.fp.k, 5), hair=dict(hair or {}), keepOrder=1)
    return H


def tail(c, lk, g, path, ties=(), tiemat=None, kind='braid', name='tail', segs=4, mat=None, **kw):
    """A swinging tail of groomed hair along a head-space path."""
    from wardrobe import to_world, dangle, bind_to
    core = g.core(); pts = c.fp.W(resample(np.asarray(path, float), segs + 1))
    m = to_world(c.fp, core); dangle(c, m, pts, 'head', kind, name, **{'col': 1, 'rad': 0.04, **kw}); lk.add(m, mat or under_mat(g, 0.95), name=name)
    for cards, grp in ((g.mesh([core], 0.03, 0.3), 'body:strands'), (g.softmesh(), 'body:soft')):
        if cards is None: continue
        w = to_world(c.fp, cards); w.meta = dict(cards.meta); bind_to(c, w, m); lk.add(w, st.mat(), group=grp, name=name)
    for t in ties: lk.add(bind_to(c, to_world(c.fp, t), m), tiemat, name='tie')
    if 'body:strands' not in lk.__dict__.get('ex', {}): _extras(lk, (0.45, 0.15), None)
    return m


def cuff(path, i, r, L, th=0.004, seg=20):
    """An open band around a tail of hair."""
    P = np.asarray(path, float); d = norm(P[min(i + 2, len(P) - 1)] - P[max(i - 1, 0)])
    prof = [(r - th, -L / 2), (r, -L / 2 + th * 0.5), (r + th * 0.6, -L * 0.3), (r + th * 0.8, 0), (r + th * 0.6, L * 0.3), (r, L / 2 - th * 0.5), (r - th, L / 2), (r - th, -L / 2)]
    return lathe(prof, seg, c=P[i], rot=frame_y(d))


# ---------------------------------------------------------------- courses over a sculpted mass
def on(W, az, h, off=0.0):
    """Point on the sculpted mass. h: height in metres; above the skull centre it is read as an arc over the dome."""
    return W.surf(az, h, off)


def scalp(W, d, off=0.0):
    d = norm(np.asarray(d, float)); return W.S.c + d * (W.skull(d) + off)[..., None]


def parted(W, s, course, n=11, e1=40, rows=30, cols=44, rise=0.012, lift=0.0, groove=0.6, ramp=0.10, tuck=0.0, tuck_w=0.12, lay=2, gap=0.006, relax=2, part=0.0, e0=None, close=0.006, spring=0.0):
    """One side of a parted hairdo. course(f) gives the (az, h[, off]) keys a strand rooted at f along the parting
    (0 front .. 1 back) passes through. The first key is where the strand meets the sculpted mass.
    tuck draws the front edge down into the scalp over the forehead."""
    e0 = float(W.line(0)) if e0 is None else e0; paths = []
    for f in np.linspace(0, 1, n):
        d = hd.parting(s, f, e0, e1, part)
        r0 = scalp(W, d, -0.002)
        keys = [on(W, s * k[0], k[1], k[2] if len(k) > 2 else 0.0) for k in course(f)]
        mid = lerp(r0, keys[0], 0.45) + d * rise * 0.5 + A(0, lift, 0)
        pre = [r0, mid]
        if spring:   # stand up off the parting before bending over
            k1 = norm(keys[0] - W.S.c)
            pre = [r0] + [lerp(lerp(r0, keys[0], q), W.hit(W.S.c, norm(lerp(d, k1, q)), -0.002), spring * w_) for q, w_ in ((0.18, 0.75), (0.5, 1.0))]
        paths.append(np.array([*pre, *keys]))
    G = hd.across([curve(p, rows) for p in paths], cols, rows)
    t = np.linspace(0, 1, rows)[:, None]; u = np.linspace(0, 1, cols)[None]
    if lay:
        L = W.lay(G, lay); G = lerp(G, L, sstep(0.03 if spring else 0.05, 0.12 if spring else 0.2, t)[..., None])
    G = W.embed(G, t, ramp, 0.0, groove * (1 - sstep(0.1, 0.6, u) * 0.8))
    if tuck:
        az_, el_ = hd.sang(G - W.S.c); above = sstep(-18, 2, el_ - W.line(az_))
        G = W.embed(G, u + 0 * t, tuck_w, 0.002, tuck * above * (1 - sstep(0.4, 0.7, t)))
    G[0, :, 0] -= s * 0.004
    if close: G[:, -1, 0] = -s * close; G[:, -2, 0] = s * np.maximum(s * G[:, -2, 0] * 0.7, 0.0)
    G = push_out(W.fp.h.clay, G.reshape(-1, 3), np.where((t + 0 * u).ravel() > 0.25, gap, -0.01), 3).reshape(G.shape)
    return Flow(ring_fix(G, relax, False), None, False, W.S.c + A(0, -0.03, 0))


def bend(W, F, fn, relax=1):
    """Reshape a flow surface: fn(u, t, G)->G."""
    t = np.linspace(0, 1, F.R)[:, None]; u = np.linspace(0, 1, F.C)[None]
    return Flow(ring_fix(fn(u, t, F.G.copy()), relax, F.closed), None, F.closed, W.S.c + A(0, -0.03, 0))


def radial(W, G): return norm((G - W.S.c) * A(1, 0, 1))


def lining(W, F, width=0.25, t=(0.1, 1.0), gap=0.006, rows=20, cols=8, reach=1.0):
    """The underside of a parted hairdo between its front edge and the head, so no hollow shows beside the face."""
    uu, tt = np.meshgrid(np.linspace(0, 1, cols), np.linspace(t[0], t[1], rows))
    E, N = F.at(0 * uu + 0.01, tt, -0.003); I, _ = F.at(0 * uu + width, tt, -0.01)
    O = np.stack([0 * E[..., 0], np.minimum(E[..., 1], 0), np.full(E.shape[:2], W.S.c[2])], -1)
    D = norm(lerp(E, I, 0.5) - O); r = W.fp.h.clay.cast(O.reshape(-1, 3), D.reshape(-1, 3), 0.4, mode=2).reshape(uu.shape)
    r = gaussian_filter(np.where(r < 0, 0.07, r), (2, 0), mode='nearest')
    K = O + D * (r + gap)[..., None]
    k = (uu * reach)[..., None]
    G = lerp(E, K, k) - N * (0.004 * np.sin(np.pi * uu))[..., None]
    G = ring_fix(G, 2, False)
    # faces toward the opening
    out = E[rows // 2, 0] - I[rows // 2, 0]
    return Flow(G, None, False, G[rows // 2, 0] - out)


def fill(g, W, F, width=0.25, t=(0.1, 1.0), n=4, tiles=('dense', 'clump', 'clump2'), t01=(0.1, 1.0), **kw):
    """Line the opening of a parted hairdo with shaded strands."""
    L = lining(W, F, width, t, **kw)
    shell(W, L, 0.003, rows=14, cols=6, t01=t01, sink=(0, 0)); W.shells[-1].fill('under', 0.25)
    g.clumps(L, n, 3, bulge=0.004, lift=0.001, rows=12, depth=(0.3, 0.7), tiles=tiles, fly=0, wisp=0, t01=t01, rag=0.1, overlap=1.8, rank=0.1)
    return L


def backing(W, off=0.006, inset=6, cols=32, rows=8):
    """A cap over the whole scalp beneath the groom, so no gap opens onto skin."""
    az = np.linspace(-180, 180, cols, endpoint=False)[None]; t = np.linspace(0, 1, rows)[:, None]
    D = hd.sdir(az + 0 * t, lerp(W.line(az) + inset, 89, t))
    G = W.S.c + D * (W.skull(D) + off * sstep(0, 0.35, t) - 0.002)[..., None]
    W.sheet(G[::-1], True, sink=(0, 0), clumps=0, amp=0, t01=(0.3, 0.15)); W.shells[-1].fill('under', 0.2)
    return W.shells[-1]


def hug(W, G, u, t, width=0.2, amt=0.5, keep=0.008, t0=0.1):
    """Draw the front edge of a grid in toward the head."""
    O = np.stack([0 * G[..., 0], np.minimum(G[..., 1], 0), np.full(G.shape[:2], W.S.c[2])], -1)
    D = norm(G - O); R = np.linalg.norm(G - O, axis=-1)
    r = W.fp.h.clay.cast(O.reshape(-1, 3), D.reshape(-1, 3), 0.4, mode=2).reshape(R.shape); r = gaussian_filter(np.where(r < 0, 0.07, r), 2, mode='nearest') + keep
    k = amt * (1 - sstep(0, width, u)) * sstep(t0, t0 + 0.2, t)
    return O + D * lerp(R, np.minimum(R, r), k)[..., None]
