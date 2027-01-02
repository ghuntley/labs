"""Hair and beards: guide strands grown over any head, turned into layered cards that share one strand atlas.
   python -m attire.build crop long_wavy"""
import os, functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from .rig import *
from .mesh import G, cut, largest, remesh, resample, grid, tube
from .field import SDF, Rays, sample_surface, occlusion
from .pack import Writer, clean
from .export import oct_enc, write_skin
from . import strands as ST
from . import motion

TAU = 2 * np.pi
DOWN = np.array([0, -1.0, 0])


class Head:
    """A head measured for grooming. Local coordinates q are in reference metres about the skull centre."""
    def __init__(self, F):
        self.F = F; L = F.L
        eye = (L['eyeL'] + L['eyeR']) / 2
        self.k = (L['crown'][1] - eye[1]) / 0.115
        k = self.k
        self.c = np.array([0, eye[1] + 0.008 * k, (L['forehead'][2] + L['occiput'][2]) / 2 - 0.004 * k])
        self.rx = (abs(L['earL'][0]) + abs(L['earR'][0])) / 2
        self.rz = (L['forehead'][2] - L['occiput'][2]) / 2
        V = F.V
        near = (V[:, 1] > L['menton'][1] - 0.10 * k) & (np.abs(V[:, 0]) < 0.16 * k)
        self.ears = F.masks.get('ears', np.zeros(len(V)))
        inner = F.masks.get('mouthin', np.zeros(len(V)))
        keep = near & (inner < 0.5)
        self.T = F.tris(keep)
        # skin without ears, for growing over
        A = adjacency(F.T, len(V)); self.A = A
        em = np.clip(smooth((self.ears > 0.3).astype(float), A, 4) * 2.5, 0, 1)
        Vs = V.copy()
        idx = np.where(em > 0)[0]
        if len(idx):
            sub = np.unique(np.concatenate([idx, A[idx].indices]))
            for _ in range(3): sub = np.unique(np.concatenate([sub, A[sub].indices]))
            Vs[sub] = smooth(V[sub], A[sub][:, sub], 200, 0.8, em[sub])
        self.Vs = Vs; self.N = vnormals(Vs, F.T)
        self.S = Surface(Vs, self.T)
        self.P, self.ti, self.bw = sample_surface(Vs, self.T, n=60000, seed=3)
        self.PN = norm(self.S.interp(self.N, self.ti, self.bw))
        self.q = {n: self.loc(v) for n, v in L.items()}

    def loc(self, P): return (np.asarray(P) - self.c) / self.k
    def wld(self, q): return self.c + np.asarray(q) * self.k

    def sample(self, attr): return self.S.interp(attr, self.ti, self.bw)

    @property
    def sdf(self):
        def make():
            F = self.F; k = self.k
            keep = (F.V[:, 1] > self.c[1] - 0.75) & (np.abs(F.V[:, 0]) < 0.4)
            T = F.tris(keep); lo = self.c + [-0.32, -0.75, -0.32]; hi = self.c + [0.32, 0.25, 0.32]
            V = self.Vs.copy(); extra, caps = [], []
            for l in loops(T):
                if len(l) < 3: continue
                ci = len(V) + len(extra); extra.append(V[l].mean(0)); caps.append(np.stack([np.roll(l, -1), l, np.full(len(l), ci)], 1))
            if extra: V = np.concatenate([V, extra]); T = np.concatenate([T] + caps)
            return SDF.from_mesh(V, T, 0.005, bounds=(lo, hi))
        return self.F.memo('headsdf', lambda: cached(f'headsdf1_{self.F.key}', make))

    def az(self, q): return np.arctan2(q[..., 0], q[..., 2])

    # ---- regions, as signed distance in reference metres (> 0 inside)
    def hairline(self, q, recede=0.0, low=0.0, burn=0.0, nape=0.0, peak=0.0):
        """Analytic hairline fitted to this head's landmarks."""
        Q = self.q; a = np.abs(self.az(q))
        hl = Q['hairline'][1]; et = Q['earTopL'][1]; el = Q['earLobeL'][1]
        ea = abs(float(self.az(Q['earL'])))
        ny = np.clip(Q['nape'][1], -0.125, -0.095) - nape
        A = [0, 0.25, 0.55, 0.8, 1.0, ea - 0.42, ea - 0.30, ea - 0.22, ea - 0.12, ea + 0.1, ea + 0.3, ea + 0.5, 2.5, np.pi]
        Y = [hl - peak, hl - 0.002 + recede * 0.3, hl - 0.012 + recede, hl - 0.03 + recede * 0.6, et + 0.022, et + 0.012, el + 0.022 - burn, el + 0.02 - burn,
             et + 0.004, et + 0.002, et - 0.03, ny + 0.035, ny + 0.008, ny]
        o = np.argsort(A); A, Y = np.array(A)[o], np.array(Y)[o]
        return q[..., 1] - (np.interp(a, A, Y) - low)

    def scalp_field(self, P, **kw):
        """Signed distance inside the scalp at world points."""
        f = self.hairline(self.loc(P), **kw)
        return f

    def mask_field(self, name):
        """Signed distance (reference metres) over body vertices from a soft mask."""
        def make():
            m = self.F.masks[name] > 0.5; V = self.F.V; idx = np.unique(self.T); out = np.full(len(V), -0.2)
            i, o = idx[m[idx]], idx[~m[idx]]
            out[i] = cKDTree(V[o]).query(V[i])[0] / self.k; out[o] = -cKDTree(V[i]).query(V[o])[0] / self.k
            return smooth(out, self.A, 3)
        return self.F.memo('mf' + name, make)

    def beard_field(self, q, cheek=0.0, neck=0.0):
        """Full beard region."""
        Q = self.q; x, y, z = np.abs(q[..., 0]), q[..., 1], q[..., 2]
        mo, sn, ch, mc = Q['mouth'], Q['subnasale'], Q['chin'], Q['mouthCornerL']
        ear = Q['earL']; mw = abs(mc[0])
        a = np.abs(self.az(q)); ea = abs(float(self.az(ear)))
        # upper edge: under the nose, across the cheek, up to the sideburn
        top = np.interp(a, [0, 0.22, 0.4, 0.7, 1.0, ea - 0.36, ea - 0.3, ea - 0.2], [sn[1] - 0.002, sn[1] - 0.004, mo[1] + 0.006, mo[1] + 0.012 + cheek, mo[1] + 0.03 + cheek, ear[1] + 0.0, ear[1] + 0.02, ear[1] + 0.02])
        back = (ea - 0.2 - a) * 0.08
        # lower edge under the jaw
        men = Q['menton'][1]
        bot = np.interp(a, [0, 0.6, 1.2], [men - 0.035 - neck, men - 0.02 - neck, men + 0.01 - neck])
        f = np.minimum(np.minimum(top - y, back), y - bot)
        # keep the lips clear
        lip = (np.hypot(x / (mw + 0.002), (y - mo[1]) / 0.0095) - 1) * 0.012
        return np.minimum(f, np.where(z > 0.05, lip, 1))


def head_of(F): return F.memo('head', lambda: Head(F))


# ------------------------------------------------------------------ growing
def grow(H, P, N, flow, length, K=10, rng=None, lift=0.3, vol=0.01, grav=0.0, stiff=0.5, jitter=0.1, gap=0.002, hug=0.0, wave=0.0, wfreq=3.0, phase=None,
         floor=None, push=None, grav_from=0.0, sub=2):
    """Trace guide strands. flow(q, N, s) -> direction. vol: number or f(s, q) -> clearance from the skin in reference metres.
    Returns [n,K,3] world points."""
    rng = rng or np.random.default_rng(0); n = len(P); k = H.k
    L = np.broadcast_to(np.asarray(length, float), (n,)) * k
    M = (K - 1) * sub + 1; step = L / (M - 1)
    out = np.zeros((n, M, 3)); p = P + N * 0.0005; out[:, 0] = p
    jit = rng.normal(0, jitter, (n, 3)); ph = rng.uniform(0, TAU, n) if phase is None else phase
    S = H.sdf; volf = vol if callable(vol) else (lambda s, q: vol)
    d = norm(flow(H.loc(p), N, 0.0) + jit); d = norm(d - N * (d * N).sum(1, keepdims=True) * 0.8 + N * lift)
    for i in range(1, M):
        s = i / (M - 1); q = H.loc(p)
        nn = S.n(p); dist = S.d(p)
        want = norm(flow(q, nn, s) + jit)
        g = grav(q, s) if callable(grav) else grav * ss(grav_from, grav_from + 0.4, s)
        want = want + DOWN * np.asarray(g)[..., None] if np.ndim(g) else want + DOWN * g
        if wave:
            side = norm(np.cross(nn, d)); a = ph + s * L / k * wfreq * TAU * 3
            want = want + (side * np.sin(a)[:, None] + nn * np.cos(a)[:, None] * 0.5) * wave * min(1, s * 3)
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step[:, None]
        cl = (gap + np.broadcast_to(volf(s, H.loc(p)), (n,))) * k
        p = S.push(p, cl, 2)
        if hug:
            dd = S.d(p); hg = hug(q, s) if callable(hug) else hug
            p = p - S.n(p) * (np.maximum(dd - cl, 0) * hg)[:, None]
        if push is not None: p = push(p, s)
        p = out[:, i - 1] + norm(p - out[:, i - 1]) * step[:, None]
        d = norm(p - out[:, i - 1]); out[:, i] = p
    if floor is not None:
        fy = H.wld([0, floor, 0])[1] if np.isscalar(floor) else floor
        for j in range(n):
            b = np.where(out[j, :, 1] < (fy if np.isscalar(fy) else fy[j]))[0]
            if len(b) and b[0] > 1: out[j] = resample(out[j, :b[0] + 1], M, False)
    out = out[:, ::sub]
    out[:, 1:-1] = (out[:, :-2] + 2 * out[:, 1:-1] + out[:, 2:]) / 4
    return out


def clump(paths, n, amt, rng, power=1.5):
    """Pull strands toward the nearest of n leaders."""
    if amt <= 0 or len(paths) < 4: return paths
    lead = rng.choice(len(paths), min(n, len(paths)), replace=False)
    _, j = cKDTree(paths[lead, 0]).query(paths[:, 0])
    t = np.linspace(0, 1, paths.shape[1])[None, :, None] ** power * amt
    return lerp(paths, paths[lead[j]], t)


def outward(H, paths):
    """Shading normals for a hair mass: away from the skull, horizontal below it."""
    r = paths - H.c; r = r.copy(); r[..., 1] = np.where(r[..., 1] < 0, r[..., 1] * 0.15, r[..., 1])
    rad = norm(r)
    nn = H.sdf.n(paths); d = H.sdf.d(paths)
    w = ss(0.01, 0.05, d)[..., None]
    return norm(lerp(nn, rad, 0.5 + 0.5 * w))


# ------------------------------------------------------------------ assembly
class Groom:
    def __init__(self, F, id, kind='hair', seed=1):
        self.F, self.H, self.id, self.kind = F, head_of(F), id, kind
        self.rng = np.random.default_rng(seed); self.cards = []; self.caps = []; self.sims = []; self.meta = {}
        self.field = None; self.scalp = None

    def roots(self, n, field, lo=0.0, hi=9.0, where=None, even=True):
        """n root points where field(P) is within [lo, hi]. Returns P, N, f."""
        H = self.H; f = field(H.P); ok = (f > lo) & (f < hi)
        w = np.ones(len(f)) if where is None else np.clip(where(H.loc(H.P), f), 0, None) * np.ones(len(f))
        idx = np.where(ok & (w > 1e-3))[0]
        if not len(idx): return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0)
        pr = w[idx] / w[idx].sum()
        if even and len(idx) > n * 2:
            # thin a larger draw so roots spread evenly
            cand = self.rng.choice(idx, min(len(idx), n * 4), replace=False, p=pr)
            C = H.P[cand]; pick = [0]; d = np.linalg.norm(C - C[0], axis=1)
            for _ in range(min(n, len(cand)) - 1):
                j = int(np.argmax(d)); pick.append(j); d = np.minimum(d, np.linalg.norm(C - C[j], axis=1))
            sel = cand[pick]
        else: sel = self.rng.choice(idx, min(n, len(idx)), replace=False, p=pr)
        return H.P[sel], H.PN[sel], f[sel]

    def add(self, paths, width, tiles, taper=0.4, layer=0.5, twist=0.1, shade=1.0, nrm=None, root=0.7, alpha=1.0, keep=0.5, tint=0.0, sim=None, fade=0.0):
        """Add cards along paths [n,K,3]. width in reference metres. layer 0 inner .. 1 outer. keep: priority in lower LODs."""
        if not len(paths): return
        H, rng = self.H, self.rng; n, K, _ = paths.shape; t = np.linspace(0, 1, K)
        N = outward(H, paths) if nrm is None else nrm
        T = norm(np.gradient(paths, axis=1))
        tiles = [tiles] if isinstance(tiles, str) else list(tiles)
        W = np.broadcast_to(np.asarray(width, float), (n,)) if np.ndim(width) < 2 else width
        for i in range(n):
            w = (W[i] if W.ndim == 2 else W[i] * rng.uniform(0.8, 1.2) * lerp(root, 1, ss(0, 0.25, t)) * (1 - taper * t ** 1.6)) * H.k
            tw = rng.normal(0, twist); side = norm(np.cross(T[i], N[i]))
            cn = norm(N[i] + side * tw)
            self.cards.append(dict(p=paths[i], n=cn, sn=N[i], w=w, tile=ST.TILE_IDS.index(tiles[rng.integers(len(tiles))]), rnd=rng.random(),
                                   shade=np.broadcast_to(np.asarray(shade, float) if np.ndim(shade) < 2 else shade[i], (K,)) * (0.55 + 0.45 * layer),
                                   alpha=alpha, keep=keep + rng.random() * 0.3, tint=tint, sim=sim, fade=fade, layer=layer))

    def cap(self, field, thick=0.002, flow=None, soft=0.012, edge=0.008, shade=0.6, alpha=1.0, inset=0.0):
        """Underlayer on the skin with a soft edge."""
        H, F = self.H, self.F
        f = field(H.Vs) - inset
        f = np.where(self.H.ears > 0.5, -0.05, f)
        g = G(H.Vs, H.T, W=F.W); g.va['f'] = f
        g = largest(cut(g, f + soft * 0.3), 1, 20)
        V, T = remesh(g.V, g.T, edge * H.k)
        ti, bw, _ = H.S.closest(V); V = H.S.point(ti, bw); N = norm(H.S.interp(H.N, ti, bw))
        f = field(V) - inset
        th = (thick(H.loc(V), f) if callable(thick) else thick) * H.k * ss(-soft * 0.3, soft, f)
        c = G(V + N * (th + 0.0008 * np.ones(len(V)))[:, None] if np.ndim(th) else V + N * (th + 0.0008), T)
        c.W = H.S.interp(F.W, ti, bw)
        D = norm(flow(H.loc(V), N, 0.0)) if flow else np.tile(DOWN, (len(V), 1))
        D = norm(D - N * (D * N).sum(1, keepdims=True) + 1e-6)
        c.va.update(n=N, t=D, a=ss(-soft * 0.3, soft, f) * alpha, s=np.full(len(V), shade))
        self.caps.append(c); self.field = field
        return c

    def chains(self, kind='hair', cols=10, rows=5, y0=None, closed=False, arc=None, **kw):
        """Secondary motion: a curtain of chains fitted through the hanging cards."""
        H = self.H; y0 = H.c[1] - 0.02 * H.k if y0 is None else y0
        pts = np.concatenate([c['p'] for c in self.cards if c['sim'] is None or c['sim'] == 'auto'])
        pts = pts[pts[:, 1] < y0 + 0.01]
        if len(pts) < 50: return None
        zc = H.c[2] - 0.01
        a = np.arctan2(pts[:, 0], pts[:, 2] - zc) % TAU
        a0, a1 = arc or (np.percentile(a, 2), np.percentile(a, 98))
        A = np.linspace(a0, a1, cols)
        y1 = np.percentile(pts[:, 1], 3)
        P = np.zeros((rows, cols, 3))
        for j, aj in enumerate(A):
            m = np.abs((a - aj + np.pi) % TAU - np.pi) < (a1 - a0) / cols
            q = pts[m] if m.sum() > 10 else pts
            yb = max(np.percentile(q[:, 1], 5), y1 - 0.05); yb = min(yb, y0 - 0.05)
            for r in range(rows):
                y = lerp(y0, yb, r / (rows - 1)); mm = np.abs(q[:, 1] - y) < 0.03
                rr = np.hypot(q[mm, 0], q[mm, 2] - zc).mean() if mm.sum() > 3 else (np.hypot(P[r - 1, j, 0], P[r - 1, j, 2] - zc) if r else 0.09)
                P[r, j] = [rr * np.sin(aj), y, zc + rr * np.cos(aj)]
        P = ndimage.gaussian_filter(P, (0.6, 0.8, 0), mode='nearest')
        free = np.repeat(np.clip(np.arange(rows) / (rows - 1) * 1.3, 0, 1)[:, None], cols, 1)
        s = dict(kind=kind, rows=rows, cols=cols, closed=closed, P=P.reshape(-1, 3), W=onehot('head', rows * cols, self.F.nb), free=free.ravel(), **{**motion.KINDS[kind], **kw})
        s['_map'] = (A, P, zc); self.sims.append(s)
        return len(self.sims) - 1

    def chain(self, path, kind='tail', rows=5, **kw):
        P = resample(np.asarray(path, float), rows, False)
        free = np.clip(np.arange(rows) / (rows - 1) * 1.3, 0, 1)
        self.sims.append(dict(kind=kind, rows=rows, cols=1, closed=False, P=P, W=onehot('head', rows, self.F.nb), free=free, **{**motion.KINDS[kind], **kw}))
        return len(self.sims) - 1

    def occlude(self):
        """Depth-based occlusion of every card point from the density of hair outside it."""
        if not self.cards: return
        H = self.H; pts = np.concatenate([c['p'] for c in self.cards]); nrm = np.concatenate([c['sn'] for c in self.cards])
        tree = cKDTree(pts); occ = np.zeros(len(pts))
        for d, w in ((0.008, 0.5), (0.018, 0.3), (0.035, 0.2)):
            occ += w * np.array([len(x) for x in tree.query_ball_point(pts + nrm * d * H.k, d * 0.8 * H.k)])
        ref = np.percentile(occ, 90) + 1e-6
        ao = 1 - 0.55 * np.clip(occ / ref, 0, 1)
        o = 0
        for c in self.cards:
            K = len(c['p']); a = ndimage.uniform_filter1d(ao[o:o + K], 3, mode='nearest'); o += K
            c['shade'] = c['shade'] * a


def _skin(gr, P, sim):
    """Weights for card points: head, blended into sim nodes."""
    F = gr.F; nb = NB; n = len(P); tot = nb + sum(len(s['P']) for s in gr.sims)
    W = np.zeros((n, tot))
    if gr.kind == 'beard':
        Wc = F.canon(F.weights(P, ['head', 'neck']))
        jw = Wc[:, B['jaw']]; W[:, B['jaw']] = jw; W[:, B['head']] = 1 - jw
        return W
    W[:, B['head']] = 1
    base = nb
    for si, s in enumerate(gr.sims):
        if '_map' in s and (sim is None or sim == 'auto'):
            A, G_, zc = s['_map']; a = np.arctan2(P[:, 0], P[:, 2] - zc) % TAU
            u = np.clip((a - A[0]) / (A[-1] - A[0]), 0, 1)
            y0 = G_[0, :, 1].mean(); yb = np.interp(u, np.linspace(0, 1, len(A)), G_[-1, :, 1])
            v = np.clip((y0 - P[:, 1]) / (y0 - yb), 0, 1)
            i, w = motion.grid_weights(u, v, s['rows'], s['cols'], False); k = ss(0.0, 0.25, v)
        elif sim == si and '_map' not in s:
            Q = s['P']; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
            dense = resample(Q, 60, False); v = cKDTree(dense).query(P)[1] / 59
            i, w = motion.grid_weights(np.zeros(n), v, s['rows'], 1, False); k = ss(0.0, 0.2, v)
        else:
            base += len(s['P']); continue
        W[:, :nb] *= (1 - k)[:, None]
        for c in range(4): np.add.at(W, (np.arange(n), base + i[:, c]), w[:, c] * k)
        base += len(s['P'])
    return W


def write(gr, out=None, name=None, sub='items'):
    out = out or OUT; name = name or gr.id; os.makedirs(f'{out}/{sub}', exist_ok=True)
    F, H = gr.F, gr.H
    gr.occlude()
    # most important cards first, so lower tiers take a prefix
    cards = sorted(gr.cards, key=lambda c: -c['keep'])
    w = Writer(type=gr.kind, id=gr.id, nb=NB, tiles=[ST.tile_rect(t) for t in ST.TILE_IDS])
    u8 = lambda a: np.clip(np.round(np.asarray(a) * 255), 0, 255).astype(np.uint8)
    if cards:
        P = np.concatenate([c['p'] for c in cards]); N = np.concatenate([c['n'] for c in cards])
        W = np.concatenate([_skin(gr, c['p'], c['sim']) for c in cards])
        w.quant('cpos', P, 16); w.ints('cnrm', oct_enc(N), 16)
        w.quant('cw', np.concatenate([c['w'] for c in cards])[:, None], 8, 0.0, 0.12)
        w.raw('csh', u8(np.concatenate([c['shade'] for c in cards])), 'u1')
        w.raw('card', np.array([[len(c['p']), c['tile'], int(c['rnd'] * 255), int(c['alpha'] * 255)] for c in cards]), 'u1')
        w.raw('card2', np.array([[int(c['tint'] * 255), int(c['fade'] * 255), int(c['layer'] * 255), 0] for c in cards]), 'u1')
        j, ww = top4(W); write_skin(w, j, ww, 'c')
        w.meta['cards'] = len(cards)
    if gr.caps:
        from .mesh import merge
        c = merge(gr.caps) if len(gr.caps) > 1 else gr.caps[0]
        # cap UVs: cylindrical about the head, inside the cap tile
        q = H.loc(c.V); r = ST.tile_rect('cap')
        a = np.arctan2(q[:, 0], -q[:, 2]) / TAU + 0.5 if gr.kind == 'beard' else np.arctan2(q[:, 0], q[:, 2]) / TAU + 0.5
        if gr.kind == 'beard': a = np.arctan2(q[:, 0], q[:, 2]) / np.pi + 0.5
        v = np.clip((0.13 - q[:, 1]) / 0.3, 0, 1) if gr.kind == 'hair' else np.clip((-q[:, 1]) / 0.2, 0, 1)
        # seam-free: mirror the mapping
        u = np.abs(a - 0.5) * 2
        uv = np.stack([lerp(r[0], r[2], u), lerp(r[1], r[3], v)], 1)
        Wc = F.canon(c.W)
        if gr.kind == 'beard':
            Wc2 = np.zeros_like(Wc); Wc2[:, B['jaw']] = Wc[:, B['jaw']]; Wc2[:, B['head']] = 1 - Wc[:, B['jaw']]; Wc = Wc2
        else: Wc = onehot('head', len(c.V))
        w.quant('pos', c.V, 16); w.ints('nrm', oct_enc(c.va['n']), 16); w.ints('tan', oct_enc(c.va['t']), 16); w.quant('uv', uv, 16, 0.0, 1.0)
        w.raw('caux', u8(np.stack([c.va['s'], c.va['a']], 1)), 'u1')
        j, ww = top4(Wc); write_skin(w, j, ww)
        w.ints('idx', c.T.ravel(), 16)
    base = NB; sims = []
    for s in gr.sims:
        e = {k: v for k, v in s.items() if k not in ('P', 'W', 'free') and not k.startswith('_')}
        j, ww = top4(s['W'][:, :NB]); e.update(base=base, P=r4(s['P'].ravel(), 4), j=j.ravel().tolist(), w=ww.ravel().tolist(), free=r4(s['free'], 2)); base += len(s['P']); sims.append(e)
    if sims: w.meta['sims'] = clean(sims); w.meta['colliders'] = [c for c in motion.colliders(F) if c[0][:2] in ('he', 'ne', 'ch', 'ua', 'sp')]
    from .export import fit_profile
    fp = fit_profile(F); w.meta['fit'] = clean({k: fp[k] for k in ('joints', 'height', 'sex', 'head', 'marks')})
    w.meta['fit']['skull'] = r4([*H.c, H.rx, H.k * 0.115, H.rz], 4)
    w.meta['tris'] = int(sum((len(c['p']) - 1) * 2 for c in cards) + sum(len(c.T) for c in gr.caps))
    w.meta.update(clean(gr.meta))
    size = w.save(f'{out}/{sub}/{name}.bin')
    print(f'  {name}: {len(cards)} cards, {w.meta["tris"]} tris, {size/1e3:.0f} kB')
    return dict(bytes=size, meta=w.meta, scalp=None if gr.field is None else ss(-0.004, 0.01, gr.field(F.V)) * (H.ears < 0.5) * (F.V[:, 1] > F.L['menton'][1] - 0.08))


def build(id, F=None, out=None):
    from . import form, styles
    from .build import manifest_update
    fn, body = styles.STYLES[id]
    F = F or form.dev(body)
    if not os.path.exists(f'{out or OUT}/shared/hair.webp'): ST.build(out)
    gr = fn(F); r = write(gr, out)
    manifest_update(out or OUT, {id: {'file': f'items/{id}.bin', 'tris': [r['meta']['tris']], 'bytes': r['bytes']}})
    return r
