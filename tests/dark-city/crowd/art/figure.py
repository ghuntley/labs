"""Turns one extracted person into the levels of detail, atlas and motion the crowd draws."""
import re
import numpy as np
from geo import *
from source import *
from bake import *


# ---------------------------------------------------------------- reduced skeleton
class Rig:
    """`keep`: bones carried at runtime. Others follow their nearest kept ancestor, or what `to` says.
    `to` maps a pattern to a kept bone or to {bone: share}."""
    def __init__(self, S, keep, to=None):
        self.keep = list(keep); self.ix = {b: i for i, b in enumerate(self.keep)}; self.n = len(self.keep)
        names, par = S.meta['bones'], S.meta['parent']
        M = np.zeros((S.nb, self.n))
        for i, b in enumerate(names):
            dst = None
            for pat, d in (to or {}).items():
                if re.fullmatch(pat, b): dst = d; break
            if dst is None:
                j = i
                while j >= 0 and names[j] not in self.ix: j = par[j]
                dst = names[j] if j >= 0 else self.keep[0]
            for d, w in ({dst: 1.} if isinstance(dst, str) else dst).items(): M[i, self.ix[d]] += w
        self.M = M / M.sum(1, keepdims=True)
        self.src = [S.B.get(b, -1) for b in self.keep]

    def dense(self, S):
        W = np.zeros((len(S.P), self.n))
        for k in range(4): W += self.M[S.J[:, k]] * S.W[:, k:k + 1]
        return W

    def mats(self, F, base, synth=None):
        """Transforms from the base pose to each frame of F."""
        inv = np.linalg.inv(base); out = np.tile(np.eye(4), (len(F), self.n, 1, 1))
        for i, s in enumerate(self.src):
            if s >= 0: out[:, i] = F[:, s] @ inv[s]
        for b, fn in (synth or {}).items():
            if b in self.ix: out[:, self.ix[b]] = fn(F, inv)
        return out


def top(W, k=4):
    W = np.maximum(W, 0); W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    t = np.argsort(-W, 1)[:, :k]; w = np.take_along_axis(W, t, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); t[q == 0] = 0
    return t, q


def deform(V, N, W, M):
    S = np.einsum('vk,kij->vij', W, M[:, :3])
    return np.einsum('vij,vj->vi', S[:, :, :3], V) + S[:, :, 3], norm(np.einsum('vij,vj->vi', S[:, :, :3], N))


# ---------------------------------------------------------------- what is worth keeping
def visible_set(S, poses, grow=3):
    """Triangles of cloth and head that show in any of the given poses, with a margin."""
    hk = S.vhead[S.T[:, 0]]
    solid_ = np.where((S.kind != HAIR) & ((S.kind == CLOTH) | np.isin(hk, [0, 1, 5])))[0]
    T = S.T[solid_]; vis = np.zeros(len(T), bool)
    for M in poses:
        P, _, _ = S.skin(M); vis |= seen(S, T, P=P)
    w = weld(S.P0); Wt = w[T]; n = len(S.P)
    v = np.zeros(n, bool); v[Wt[vis]] = True
    A = adjacency(Wt, n)
    for _ in range(grow): v = v | ((A @ v.astype(float)) > 0)
    keep = v[Wt].any(1)
    # whole small pieces stay or go together; the head always stays
    lab = components(Wt, n)[Wt[:, 0]]; ar = areas(S.P0, T)
    tot = np.bincount(lab, ar, n); got = np.bincount(lab, ar * vis, n); share = got / np.maximum(tot, 1e-12)
    keep |= (share[lab] > .6) | (S.kind[solid_] == HEAD)
    keep &= (share[lab] > .02) | (S.kind[solid_] == HEAD)
    return solid_[keep]


def group_of(S, W=None):
    """Body region of each source vertex: 0 trunk, 1 head, 2 armL, 3 armR, 4 legL, 5 legR, 6 handL, 7 handR."""
    names = S.meta['bones']; g = np.zeros(S.nb, int)
    for i, b in enumerate(names):
        if b == 'head' or b.startswith(('eye', 'hair')): g[i] = 1
        elif b.startswith(('upperArm', 'foreArm')): g[i] = 2 if b.endswith('L') else 3
        elif b.startswith(('hand', 'thumb', 'index', 'fingers')): g[i] = 6 if b.endswith('L') else 7
        elif b.startswith(('thigh', 'shin', 'foot', 'toe')): g[i] = 4 if b.endswith('L') else 5
    acc = np.zeros((len(S.P), 8))
    for k in range(4): np.add.at(acc, (np.arange(len(S.P)), g[S.J[:, k]]), S.W[:, k])
    return acc


# ---------------------------------------------------------------- one person
class Figure:
    def __init__(self, S, rig, base, poses=(), o=None):
        self.S, self.rig, self.o = S, rig, o or {}
        self.base = base; S.pose(base)
        self.W = rig.dense(S); self.G = group_of(S)
        self.keep = visible_set(S, [base, *poses])
        self.hair = None

    # ---- pieces
    def regions(self):
        S, T = self.S, self.S.T[self.keep]; g = self.G[T].sum(1).argmax(1)
        head = (S.kind[self.keep] == HEAD) | (g == 1)
        hands = (g >= 6) & ~head
        return {'head': self.keep[head], 'body': self.keep[~head & ~hands], 'hands': self.keep[hands]}

    def cut(self, spec):
        """A lighter mesh over the source's own vertices and layout."""
        S = self.S; out = []
        attr = np.concatenate([S.N, self.W[:, :min(self.rig.n, 24)]], 1)
        wts = [.25] * 3 + [.02] * (attr.shape[1] - 3)
        for name, idx in self.regions().items():
            n = spec.get(name, 0)
            if not len(idx) or not n: continue
            T = S.T[idx]
            if name == 'head':
                eye = S.vhead[T[:, 0]] == 1; E = np.array(S.face['eyes'])
                if eye.any():
                    # only the front of each eyeball ever shows
                    c = S.P0[T[eye]].mean(1); ctr = np.where((c[:, 0] > 0)[:, None], E[0], E[1])
                    front = T[eye][norm(c - ctr)[:, 2] > .45]
                    ne = max(16, int(n * .06)); out.append(reduce(S.P, front, ne)); n -= ne
                skin = T[~eye & (S.vkind[T[:, 0]] == HEAD)]; worn = T[S.vkind[T[:, 0]] != HEAD]
                if len(worn):
                    nw = int(n * spec.get('hat', .3)); out.append(reduce(S.P, worn, nw, attr, wts)); n -= nw
                # the face matters more than the back of the skull: swell it while reducing
                fc = S.P[np.unique(skin)][np.argmax(S.P[np.unique(skin)][:, 2])] if not eye.any() else S.P[np.unique(T[eye])].mean(0)
                d = S.P - fc; r = np.linalg.norm(d, axis=1, keepdims=True)
                r = np.maximum(r, 1e-6); out.append(reduce(fc + d / r * (r + .12 * (1 - np.exp(-r / .08))), skin, n, attr, wts))
            elif name == 'hands':
                for side in (6, 7):
                    t = T[self.G[T].sum(1).argmax(1) == side]
                    if len(t): out.append(reduce(S.P, t, n // 2, attr, wts))
            else: out.append(reduce(S.P, T, n, attr, wts))
        return np.concatenate(out)

    def skull(self):
        S = self.S; P = S.P[S.h0:S.r0][S.hk == 0]; top = P[:, 1].max(); Q = P[P[:, 1] > top - .2]
        return np.array([(Q[:, 0].min() + Q[:, 0].max()) / 2, top - .11, (Q[:, 2].min() + Q[:, 2].max()) / 2 - .01])

    def build(self, lods, size, pad=3, ss=2):
        S = self.S; o = self.o
        # geometry first, so that shells get room in the atlas
        plan, extra = [], []
        for L in lods:
            if L['kind'] == 'cut': plan.append(('cut', self.cut(L)))
            elif L['kind'] == 'proxy':
                import proxy
                parts = []
                for m, idx, grp in proxy.build(self, L):
                    e = dict(ext=list(m.ext), w=L.get('tex', .3) * grp.get('tex', 1.), mesh=m, idx=idx, reach=grp.get('reach', .04), grp=grp, strip=True)
                    extra.append(e); parts.append(e)
                plan.append(('shell', parts))
        extra += self.extras()
        used = np.unique(np.concatenate([self.keep]))
        hw, bw_ = o.get('headTex', 3.), o.get('tex', {})

        def weight(t, a):
            k = S.vhead[S.T[t[0], 0]]
            if k in (0, 5): return hw
            if k == 1: return hw * .8
            g = self.G[S.T[t]].sum((0, 1)).argmax()
            pid = S.mats[S.mat[t[0]]][1]['id']
            for pat, w in bw_.items():
                if re.search(pat, pid): return w
            return {1: 1.3, 6: .8, 7: .8}.get(g, 1.)
        W, H = size if isinstance(size, (tuple, list)) else (size, size)
        isl = self.isl = Islands(S, used, weight, extra); self.density = isl.layout(W, H, pad)
        # occlusion of the whole dressed body
        occ_t = S.T[self.keep]; rays = self.rays = Rays(S.P, occ_t)
        v = np.unique(occ_t); vao = np.ones(len(S.P))
        vao[v] = occlusion(rays, S.P[v], S.N[v], 48, o.get('reach', .3), .005, floor=o.get('floor', 0.))
        w = weld(S.P0); A = adjacency(w[occ_t], len(S.P)); acc = np.bincount(w[v], vao[v], len(S.P)); cnt = np.bincount(w[v], None, len(S.P))
        vao = smooth(acc / np.maximum(cnt, 1), A, 2)[w]; self.vao = vao
        k_ao = o.get('ao', .7)

        def ao(sh, ti, b):
            a = np.clip(interp(vao, S.T, ti, b) * 1.15, 0, 1)
            k = k_ao * np.where(S.kind[ti] == HEAD, .5, 1.) * (1 - sh['eye'])
            return np.minimum(sh['ao'], mix(1., a, k))
        self.ao = ao
        maps = self.maps = bake_islands(S, isl, Maps(W, H), ss, ao)
        for e in extra:
            if 'bake' in e: e['bake'](e, maps)
            else: self.bake_shell(e, maps)
        self.cls = self.classes()
        self.lods = []
        for kind, p in plan:
            if kind == 'cut':
                m = Mesh(S.P, p, S.N, uv=isl.uv, W=self.W, cls=self.cls).take(p)
                self.lods.append(Mesh.join([m, *self.extra_meshes(len(self.lods))]))
            elif kind == 'shell': self.lods.append(Mesh.join([e['out'] for e in p]))
            if kind == 'shell' and p and p[0].get('strip'): self.lods[-1].fixed = True
        if 'grade' in o: o['grade'](self, maps)
        maps.finish()
        return self

    def extras(self): return []
    def extra_meshes(self, lod): return []

    def classes(self):
        """Per source vertex: skin, sheen, metal, hair."""
        S = self.S; c = np.zeros((len(S.P), 4))
        sf = S.surf[S.cls]; c[:S.nc, 0] = S.cls == S.meta['mats'].index('skin'); c[:S.nc, 1] = np.minimum(sf[:, 1], 1.5) / 1.5; c[:S.nc, 2] = sf[:, 2]
        h = slice(S.h0, S.r0); c[h, 0] = np.isin(S.hk, [0, 5]); c[S.r0:, 3] = 1
        return c

    def bake_shell(self, e, maps, ss=3):
        S = self.S; m = e['mesh']; (x0, y0), (w, h) = e['at'].astype(int), e['size'].astype(int)
        grp = e.get('grp', {})
        if grp.get('empty'):
            e['out'] = Mesh(m.V, m.T, m.N + [0, 1, 0], uv=np.tile((np.array([x0, y0]) + 1.) / [maps.W, maps.H], (len(m.V), 1)), W=np.tile(np.eye(self.rig.n)[self.rig.ix.get('hips', 0)], (len(m.V), 1)), cls=np.zeros((len(m.V), 4)))
            return
        uv = m['uv'].copy(); tg = tangents(m.V, m.N, uv, m.T)
        tid, bw, _ = raster(uv * [w * ss, h * ss], m.T, w * ss, h * ss, grow=ss)
        cov = tid >= 0; ti, b = tid[cov], bw[cov]
        P = interp(m.V, m.T, ti, b); N = norm(interp(m.N, m.T, ti, b))
        src = grp.get('src', e['idx'])
        tr = Tracer(S, src); near = Near(S.P, S.T[e['idx']])
        t2, b2 = transfer(tr, P, N, e['reach'], near if src is e['idx'] else Near(S.P, S.T[src]), deep=grp.get('deep', 2.2))
        sh = S.shade(t2, b2); sh['ao'] = self.ao(sh, t2, b2); sh['P'] = P
        g = interp(tg, m.T, ti, b); g[:, 3] = np.sign(g[:, 3] + 1e-9)
        # keep the broad form; wild normals only sparkle at this size
        nn = norm(mix(N, sh['n'], .6)); sh['xy'] = unperturb(N, g, nn)
        cf = down(cov.astype(np.float32), ss); ok = cf > 0
        for k, v in sh.items():
            if k not in maps.c: continue
            img = np.zeros((h * ss, w * ss) + v.shape[1:], np.float32); img[cov] = v
            r = down(img, ss) / np.maximum(cf, 1e-6).reshape(cf.shape + (1,) * (v.ndim - 1))
            maps.c[k][y0:y0 + h, x0:x0 + w][ok] = r[ok]
        maps.cov[y0:y0 + h, x0:x0 + w] |= ok
        # skinning and class from the nearest surface
        t3, b3, _ = near.closest(m.V, m.N, pen=.01); t3 = e['idx'][t3]
        Wv = interp(self.W, S.T, t3, b3)
        wd = weld(m.V, 1e-5); A = adjacency(wd[m.T], len(m.V)); acc = np.zeros_like(Wv); cnt = np.bincount(wd, None, len(m.V))[:, None]
        np.add.at(acc, wd, Wv); Wv = smooth(acc / np.maximum(cnt, 1), A, 2)[wd]
        cls = interp(self.classes(), S.T, t3, b3)
        if grp.get('name') == 'head':
            hb = self.rig.ix.get('head')
            if hb is not None: Wv = Wv * 0; Wv[:, hb] = 1
        e['out'] = Mesh(m.V, m.T, m.N, uv=(m['uv'] * [w, h] + [x0, y0]) / [maps.W, maps.H], W=Wv, cls=cls)
