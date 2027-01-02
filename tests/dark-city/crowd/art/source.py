"""A person as the cast builds them: one soup of triangles whose surface is worked out as the cast's shaders do."""
import json, os
import numpy as np
from geo import *

CLOTH, HEAD, HAIR = 0, 1, 2


class Source:
    def __init__(self, path):
        self.meta = m = json.load(open(path + '.json')); blob = open(path + '.bin', 'rb').read()
        self.raw = {k: np.frombuffer(blob, t, n, o) for k, (t, o, n) in m['views'].items()}
        g = self.get
        self.B = {b: i for i, b in enumerate(m['bones'])}; self.nb = len(m['bones'])
        self.clips = {c['name']: c for c in m['clips']}
        self.surf = np.array(m['surf'], float)
        P, N, UV, J, W, T, mat = [], [], [], [], [], [], []
        self.mats = []   # (kind, info)
        o = 0

        def add(k, tris, mid):
            nonlocal o
            p = g(k + '.p', 3).astype(float)
            P.append(p); N.append(norm(g(k + '.n', 3))); UV.append(g(k + '.uv', 2).astype(float)); J.append(g(k + '.j', 4).astype(int)); W.append(g(k + '.w', 4).astype(float))
            T.append(tris + o); mat.append(mid); o += len(p)

        # clothes
        self.c0 = 0; ci = g('c.i', 3).astype(np.int64); part = g('c.part', 1)[:, 0]
        for q in m['parts']:
            self.mats.append((CLOTH, dict(q, A=image(f"g/{q['id']}.webp"), Bm=image(f"g/{q['id']}_n.webp"))))
        add('c', ci, part[ci[:, 0]].astype(int)); self.nc = o
        self.col, self.t1, self.t2 = g('c.col', 3), g('c.t1', 3), g('c.t2', 3)
        ck = g('c.k', 4); self.cls = ck[:, 0].astype(int); self.cao = ck[:, 1] / 255.; self.zone = g('c.zone', 1)[:, 0]; self.part = part
        # head
        F = self.face = m['face']; self.hk = g('h.k', 1)[:, 0].astype(int)
        hi = g('h.i', 3).astype(np.int64); hi = hi[self.hk[hi[:, 0]] != 4]   # lashes are too fine to matter here
        hm = dict(A=lin(image(f"f/{F['id']}.webp")), Bm=image(f"f/{F['id']}_n.webp"))
        if F.get('g'):
            hm['parts'] = image('gparts.webp'); mp = f"{CAST}/f/{F['id']}_m.webp"
            hm['M'] = image(mp) if os.path.exists(mp) else None
            self.hx = g('h.x', 4) / 255.; self.hcr = g('h.cr', 4) / 255.
        self.hmat = len(self.mats); self.mats.append((HEAD, hm)); self.h0 = o
        add('h', hi, np.full(len(hi), self.hmat)); self.nh = o - self.h0
        # hair
        self.r0 = o
        if m.get('hair'):
            R = m['hair']; self.rmat = len(self.mats); self.mats.append((HAIR, dict(R, A=image(R['tex'], 'RGBA'), col=np.array(R['col']))))
            ri = g('r.i', 3).astype(np.int64); add('r', ri, np.full(len(ri), self.rmat))
            self.rao, self.rop = g('r.ao', 1)[:, 0], g('r.op', 1)[:, 0]
        self.P0 = np.concatenate(P); self.N0 = np.concatenate(N); self.UV = np.concatenate(UV); self.J = np.concatenate(J); self.W = np.concatenate(W)
        self.W /= np.maximum(self.W.sum(1, keepdims=True), 1e-9)
        self.T = np.concatenate(T); self.mat = np.concatenate(mat)
        self.kind = np.array([k for k, _ in self.mats])[self.mat]
        self.vkind = np.zeros(o, int); self.vkind[self.h0:self.r0] = HEAD; self.vkind[self.r0:] = HAIR
        self.vhead = np.full(o, -1); self.vhead[self.h0:self.r0] = self.hk
        self.Tg = tangents(self.P0, self.N0, self.UV, self.T[self.kind != HAIR])
        self.pose(None)

    def get(self, k, c): return self.raw[k].reshape(-1, c)

    def frames(self, clip): return self.raw['m.' + clip].reshape(-1, self.nb, 4, 4).transpose(0, 1, 3, 2).astype(float)

    def skin(self, M, P=None, N=None, J=None, W=None):
        P = self.P0 if P is None else P; N = self.N0 if N is None else N; J = self.J if J is None else J; W = self.W if W is None else W
        S = np.einsum('vk,vkij->vij', W, M[J])[:, :3]
        return np.einsum('vij,vj->vi', S[:, :, :3], P) + S[:, :, 3], norm(np.einsum('vij,vj->vi', S[:, :, :3], N)), S[:, :, :3]

    def pose(self, M):
        self.M = np.tile(np.eye(4), (self.nb, 1, 1)) if M is None else M
        self.P, self.N, R = self.skin(self.M)
        self.Tq = np.concatenate([norm(np.einsum('vij,vj->vi', R, self.Tg[:, :3])), self.Tg[:, 3:]], 1)

    # ------------------------------------------------------------ surface
    def alpha(self, ti, bw):
        a = np.ones(len(ti)); s = self.kind[ti] == HAIR
        if s.any():
            H = self.mats[self.rmat][1]; t, b = ti[s], bw[s]
            tx = sample(H['A'], interp(self.UV, self.T, t, b)); op = interp(self.rop, self.T - self.r0, t, b)
            a[s] = tx[:, 3] * (op if H['groom'] else np.clip(op + (tx[:, 2] - .5 + (tx[:, 1] - .5) * .4) * 2.4 * op * (1 - op), 0, 1))
        return a

    def shade(self, ti, bw):
        """col (linear), n, rough, ao, skin, metal, sheen, eye, hair, tint (how far the main cloth's colour rules)."""
        n = len(ti); o = {k: np.zeros(n) for k in ('rough', 'ao', 'skin', 'metal', 'sheen', 'eye', 'hair', 'tint')}
        o['col'] = np.zeros((n, 3)); o['n'] = norm(interp(self.N, self.T, ti, bw)); o['ao'][:] = 1; o['rough'][:] = .7
        uv = interp(self.UV, self.T, ti, bw); mid = self.mat[ti]
        for i, (kind, M) in enumerate(self.mats):
            s = np.where(mid == i)[0]
            if not len(s): continue
            t, b, u, N = ti[s], bw[s], uv[s], o['n'][s]
            tg = interp(self.Tq, self.T, t, b); tg[:, 3] = np.sign(tg[:, 3] + 1e-9)
            v0 = self.T[t, 0]
            if kind == CLOTH:
                A, Bm = sample(M['A'], u), sample(M['Bm'], u)
                base = mix(mix(interp(self.col, self.T, t, b), interp(self.t1, self.T, t, b), A[:, 1:2]), interp(self.t2, self.T, t, b), A[:, 2:3])
                sh = A[:, 0] * 2.; ao = interp(self.cao, self.T, t, b); cl = self.cls[v0]; sf = self.surf[cl]
                skin = (cl == self.meta['mats'].index('skin')).astype(float)
                o['col'][s] = base * (sh ** 1.6)[:, None] * mix(.55, 1, ao)[:, None]
                o['ao'][s] = np.clip(ao * mix(.5, 1, sstep(.3, 1, sh)), 0, 1)
                o['rough'][s] = np.clip(sf[:, 0] + (.5 - Bm[:, 2]) * .15, .05, 1); o['sheen'][s] = sf[:, 1]; o['metal'][s] = sf[:, 2]; o['skin'][s] = skin
                o['n'][s] = perturb(N, tg, (Bm[:, :2] * 2 - 1) * 1.3)
                o['tint'][s] = ((self.zone[v0] == 0) & (skin == 0) & (sf[:, 2] < .5) & (not M.get('skin'))) * (1 - A[:, 1]) * (1 - A[:, 2]) * getattr(self, 'tintable', {}).get(i, 1. if i == 0 else 0.)
            elif kind == HEAD: self._head(o, s, t, b, u, N, tg, M)
            else:
                tx = sample(M['A'], u); ao = interp(self.rao, self.T - self.r0, t, b)
                if M['groom']: c = (tx[:, 0] * 2) ** 1.2 * (.9 + .2 * tx[:, 1]) * mix(.6, 1.1, ao)
                else: c = (tx[:, 0] * 2) ** 1.25 * (.85 + .3 * tx[:, 1]) * mix(.5, 1, ao)
                o['col'][s] = M['col'] * c[:, None]; o['ao'][s] = mix(.3, 1, ao); o['rough'][s] = .6; o['hair'][s] = 1
        return o

    def _head(self, o, s, t, b, u, N, tg, M):
        k = self.vhead[self.T[t, 0]]; sk = (k == 0) | (k == 5); eye = k == 1; mouth = ~(sk | eye)
        col = sample(M['A'], u).astype(float); Bm = sample(M['Bm'], u)
        rough = Bm[:, 2].astype(float); ao = np.ones(len(s)); nn = perturb(N, tg, Bm[:, :2] * 2 - 1)
        if not self.face.get('g'):
            col[k == 2] *= .5; ao[k == 2] = .25; col[k == 3] *= .8; ao[k == 3] = .5; ao[eye] = .85
            rough[eye] = np.minimum(rough[eye], .15)
        else:
            U = {a: np.array(v) for a, v in (self.face.get('skinU') or {}).items()}; TT = self.T - self.h0
            X = interp(self.hx, TT, t, b)
            ao[sk] = np.clip(mix(1, X[sk, 3], 1.2) * mix(.6, 1, X[sk, 0]), .25, 1)
            col[sk] *= mix(1, X[sk, 0], .6)[:, None]
            if M['M'] is not None: col[sk] *= mix(.88, 1, np.clip(sample(M['M'], u[sk])[:, 0] * 2, .4, 1))[:, None]
            if mouth.any():
                cr = interp(self.hcr[::1, :3], TT, t[mouth], b[mouth]) ** 2.2
                c = np.where((k[mouth] == 2)[:, None], [[.05, .014, .012]], cr) * U.get('uIris2', [0, 0, 0, .85])[3]
                col[mouth] = c * (.5 + .5 * X[mouth, 0:1]); ao[mouth] = X[mouth, 3]; rough[mouth] = .4; nn[mouth] = N[mouth]
            if eye.any():
                p = interp(self.P0, self.T, t[eye], b[eye]); E = np.array(self.face['eyes']); r = self.face['r']
                c = np.where((p[:, 0] > 0)[:, None], E[0], E[1]); d = norm(p - c)
                d = np.stack([d[:, 0], d[:, 1] * .9968 + d[:, 2] * .08, -d[:, 1] * .08 + d[:, 2] * .9968], 1)
                th = np.arccos(np.clip(d[:, 2], -1, 1)); q = d[:, :2] / np.maximum(np.linalg.norm(d[:, :2], axis=1, keepdims=True), 1e-5)
                euv = lambda a: np.array([.25, .25]) + np.stack([q[:, 0], -q[:, 1]], 1) * (np.where(a < .5, a, .5 + np.minimum((a - .5) / 1.25, 1) * .5) * .246)[:, None]
                I1 = U.get('uIris', np.array([.1, .06, .03, .36])); I2 = U.get('uIris2', np.array([.15, .1, .05, 1])); Wh = U.get('uWhite', np.array([.45, .4, .36, .1]))
                rr = th / .41; pu = I1[3]; r2 = np.where(rr < pu, rr / pu * .2, .2 + (rr - pu) / (1 - pu) * .8)
                tx = sample(M['parts'], euv(np.minimum(r2, 1.2) * .41))
                ic = mix(I1[:3], I2[:3], tx[:, 1:2]) * tx[:, 0:1] * 2 * (1 - .4 * sstep(.78, 1, rr))[:, None]
                ic = mix(np.full(3, .003), ic, sstep(pu - .05, pu + .05, rr)[:, None])
                wh = mix(Wh[:3], Wh[:3] * [.95, .62, .58], (sstep(.6, 1.2, th) * (.5 + .5 * Wh[3]))[:, None])
                op = U.get('uOpen', np.array([-.8, .9, .3, -.35])); hy = (p - c)[:, 1] / r
                occ = mix(.6, 1, sstep(0, .3, op[2] - hy))
                col[eye] = mix(wh, ic, (1 - sstep(.92, 1.08, rr))[:, None]) * occ[:, None]; ao[eye] = mix(occ, 1, .3); rough[eye] = .1; nn[eye] = N[eye]
        o['col'][s] = col; o['n'][s] = nn; o['rough'][s] = np.clip(rough, .06, 1); o['ao'][s] = ao; o['skin'][s] = sk; o['eye'][s] = eye


class Tracer:
    """Rays against a source, passing through the gaps in hair."""
    def __init__(self, S, keep=None, P=None):
        self.S = S; self.keep = np.arange(len(S.T)) if keep is None else np.asarray(keep)
        self.rays = Rays(S.P if P is None else P, S.T[self.keep]); self.hairy = (S.kind[self.keep] == HAIR).any()

    def hit(self, O, D, cut=.4):
        O = np.array(O, float); D = np.broadcast_to(np.asarray(D, float), O.shape)
        ti, d, bw = self.rays.hit(O, D); ti = np.where(ti >= 0, self.keep[np.maximum(ti, 0)], -1)
        if self.hairy:
            idx = np.arange(len(O))
            for _ in range(12):
                h = np.where(ti[idx] >= 0)[0]; h = idx[h]; h = h[self.S.kind[ti[h]] == HAIR]
                if not len(h): break
                h = h[self.S.alpha(ti[h], bw[h]) < cut]
                if not len(h): break
                step = d[h] + 2e-4; t2, d2, b2 = self.rays.hit(O[h] + D[h] * step[:, None], D[h])
                ti[h] = np.where(t2 >= 0, self.keep[np.maximum(t2, 0)], -1); d[h] = step + d2; bw[h] = b2; idx = h
        return ti, d, bw


def view(yaw, pitch=0.):
    """Rows: right, up, toward the viewer."""
    f = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)])
    r = norm(np.cross([0, 1, 0], f)); return np.stack([r, np.cross(f, r), f])


def light(o, R, L=(-.5, .6, .65), gain=1.):
    n = o['n'] @ R.T; L = norm(L); nl = n @ L
    d = np.maximum(nl, 0)[:, None] * 2.2 + (.35 + .2 * n[:, 1:2]) * o['ao'][:, None]
    H = norm(L + [0, 0, 1]); a = np.maximum(o['rough'], .15) ** 2; nh = np.maximum(n @ H, 0)
    sp = (a ** 2 / (np.pi * (nh ** 2 * (a ** 2 - 1) + 1) ** 2)) * .04 * .25 * np.maximum(nl, 0) * 2.2 * mix(.4, 1, o['ao'])
    return srgb((o['col'] * d + sp[:, None]) * gain)


def shoot(tr, c, half, yaw=0., pitch=0., W=256, H=512, gain=1., bg=.2):
    """Orthographic picture of a source."""
    R = view(yaw, pitch); y, x = np.mgrid[0:H, 0:W]; s = half / (H / 2)
    O = np.asarray(c) + ((x.ravel() + .5 - W / 2) * s)[:, None] * R[0] + ((H / 2 - y.ravel() - .5) * s)[:, None] * R[1] + R[2] * 3
    ti, d, bw = tr.hit(O, -R[2]); img = np.full((H * W, 3), bg); m = ti >= 0
    if m.any(): img[m] = light(tr.S.shade(ti[m], bw[m]), R, gain=gain)
    return img.reshape(H, W, 3)
