"""Hero bodies and faces grown from the anatomical base in mh.py.
A Person is shaped with targets, re-proportioned bone by bone into the shared T-pose, then sculpted further with
space warps. Facial shapes are carried through the same deformations so they keep fitting."""
import math, glob, numpy as np
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy import sparse
from sdf import *
from geo import *
import mh
from mh import NB, LM, BONES, BI, Warp, falloff, subdivide, subdivide_linear, qtri
from model import PARENT, FINGERS
from head import Eye, rotv
from face import PAIRED, SHAPES
from features import eyeball

# Standard shapes as mixes of face units. '%' stands for the side.
UNITS = {
    'blink': {'eyeBlink%': 1.0},
    'wide': {'eyeWide%': 2.2},
    'squint': {'eyeSquint%': 2.2, 'cheekSquint%': 0.3},
    'browUp': {'browOuterUp%': 1.5, 'browInnerUp': 0.9},
    'browDown': {'browDown%': 1.6},
    'browIn': {'browInnerUp': 2.2, 'browOuterUp%': -0.5},
    'cheek': {'cheekSquint%': 1.5},
    'sneer': {'noseSneer%': 2.0},
    'smile': {'mouthSmile%': 1.15, 'cheekSquint%': 0.25},
    'frown': {'mouthFrown%': 1.8},
    'upperUp': {'mouthUpperUp%': 1.6},
    'lookUp': {'eyeLookUp%': 2.5}, 'lookDown': {'eyeLookDown%': 2.2},
    'lookL': {'eyeLookOutLeft': 1.5, 'eyeLookInRight': 1.5}, 'lookR': {'eyeLookOutRight': 1.5, 'eyeLookInLeft': 1.5},
    'jawOpen': {'jawOpen': 0.8}, 'jawFwd': {'jawForward': 1.3},
    'stretch': {'mouthStretch%': 1.6},
    'pucker': {'mouthPucker': 1.7},
    'funnel': {'mouthFunnel': 1.5, 'mouthPucker': 0.3},
    'press': {'mouthPress%': 1.0, 'mouthRollUpper': 0.4, 'mouthRollLower': 0.4},
    'lowerDown': {'mouthLowerDown%': 2.0},
    'roll': {'mouthRollLower': 1.6, 'mouthShrugUpper': 0.5},
    'mouthL': {'mouthLeft': 1.2, 'jawLeft': 0.4}, 'mouthR': {'mouthRight': 1.2, 'jawRight': 0.4},
    'chinUp': {'mouthShrugLower': 1.6, 'mouthShrugUpper': 0.6},
    'puff': {'cheekPuff': 1.3},
    'browKnit': {'browDown%': 0.5, 'browInnerUp': 0.6},
}


def units(rec, side=None):
    out = {}
    for k, w in rec.items():
        if '%' in k:
            for s in ([side] if side else ['Left', 'Right']): out[k.replace('%', s)] = w
        else: out[k] = w
    return out


def rot_between(a, b): return mh.swing(a, b)


class Person:
    def __init__(self, shape, h=1.7, prop=None, eye_y=None, shift=(0, 0, 0), **kw):
        """shape: target weights. h: standing height before re-proportioning (or eye_y: height of the eyes).
        prop: {bone-without-side: (along, across1, across2) | s} scales segments; 'head' scales the skull."""
        B = self.B = mh.base()
        self.raw = B.shape(shape)
        R, src, dst, tips = mh.tpose(self.raw, **kw)
        p = mh.skin(self.raw, R, src, dst)
        lo = p[:NB, 1].min(); hi = p[:NB, 1].max()
        k = self.k = (eye_y / (B.joint(p, 'l-eye')[1] - lo)) if eye_y else h / (hi - lo)
        off = A([0, lo, dst['hips'][2]])
        # per-segment scaling in the T-pose frame
        prop = prop or {}; S = {}
        for b in BONES:
            n = b[:-1] if b[-1] in 'LR' and b not in ('hips',) and b[:-1] in ('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe') or any(b.startswith(f) for f in FINGERS) else b
            key = n
            if any(b.startswith(f) for f in FINGERS): key = n if n in prop else ('fingers' if 'fingers' in prop else 'hand')
            if key == 'toe' and 'toe' not in prop: key = 'foot'
            s = prop.get(key)
            if s is None: continue
            s = np.broadcast_to(A(s), 3).astype(float)
            if n in ('clav', 'arm', 'fore', 'hand') or key == 'fingers' or any(n.startswith(f) for f in FINGERS): s = s[[0, 1, 2]]      # along x, thick y, wide z
            elif n in ('thigh', 'shin'): s = s[[1, 0, 2]]
            elif n in ('foot', 'toe'): s = s[[1, 2, 0]]
            else: s = s[[1, 0, 2]]                                                                                                    # trunk: along y, wide x, deep z
            S[b] = np.diag(s)
        D2 = {}
        for b in BONES:
            par = PARENT[b]
            D2[b] = dst[b].copy() if par is None else D2[par] + S.get(par, np.eye(3)) @ (dst[b] - dst[par])
        p = mh.skin(self.raw, R, src, D2, S=S)
        lo = p[:NB, 1].min(); off = A([0, lo, D2['hips'][2]]); sh = A(shift)
        f = lambda q: (np.asarray(q) - off) * k + sh
        self.v = f(p); self.J = {b: f(q) for b, q in D2.items()}
        self.tips = {b: f(D2[b] + S.get(b, np.eye(3)) @ (t - dst[b])) for b, t in tips.items()}
        self.hk = k * (S['head'][1, 1] if 'head' in S else 1.0)       # scale of head-space deltas
        self.hs3 = (np.diag(S['head']) if 'head' in S else np.ones(3)) * k
        self.v0 = self.v.copy()          # before warping
        self.warps = []
        self.W = B.W.copy()
        self.K = None; self._sc = None
        self.extra_d = np.zeros_like(self.v)

    # ------------------------------------------------------------ queries
    def lm(self, n, side=1):
        i = LM[n]; return self.v[i if side > 0 else self.B.mirror[i]].copy()
    def joint(self, n): return self.B.joint(self.v, n)
    def eye(self, side=1):
        g = self.v[self.B.groups['helper-l-eye' if side > 0 else 'helper-r-eye']]
        c = (g.min(0) + g.max(0)) / 2; r = np.ptp(g, 0)
        return c, (r[0] + r[1]) / 4
    @property
    def o(self):
        """Head origin: between the eyes."""
        return self.eye()[0] * [0, 1, 1]
    def w(self, *n): return self.B.w(*n)
    def mask(self, n): return self.B.mask(n)

    def region(self, name):
        B = self.B
        if not hasattr(B, '_reg'):
            n, lab = connected_components(adjacency(len(B.vt), B.TU), directed=False); fl = lab[B.TU[:, 0]]
            reg = {}
            for l in np.unique(fl):
                s = fl == l; P = B.v[B.T[s]].reshape(-1, 3); c = P.mean(0); cnt = s.sum()
                nm = 'body' if cnt > 7000 else 'head' if cnt > 5000 else 'mouth' if cnt == 796 else 'socket' if cnt == 586 else 'hand' if c[1] > -0.3 else 'foot'
                reg.setdefault(nm, np.zeros(len(B.T), bool)); reg[nm] |= s
            B._reg = reg; B._vreg = {}
            for nm, s in reg.items():
                m = np.zeros(len(B.v), bool); m[np.unique(B.T[s])] = True; B._vreg[nm] = m
        return self.B._reg[name]
    def vregion(self, name): self.region(name); return self.B._vreg[name]

    # ------------------------------------------------------------ sculpting
    def warp(self, fn):
        """Apply a space deformation to everything and remember it for the facial shapes."""
        self.warps.append(fn); self.v = fn(self.v); self._sc = None
        ks = list(self.J); P = fn(np.array([self.J[k] for k in ks])); self.J = dict(zip(ks, P))
        ks = list(self.tips); P = fn(np.array([self.tips[k] for k in ks])); self.tips = dict(zip(ks, P))
        return self

    def head_warp(self):
        """A warp in head coordinates: origin between the eyes, units of a natural-size head."""
        return Warp(self.o, self.hk)

    def through(self, P):
        for f in self.warps: P = f(P)
        return P

    def push(self, D, helpers=True):
        """Add a per-vertex displacement (NB or all). Helpers follow their nearest skin."""
        D = np.asarray(D, float)
        if len(D) == NB or helpers:
            full = np.zeros_like(self.v); full[:NB] = D[:NB]
            if helpers:
                full[NB:] = self.to_helpers(full)
                for g in ('helper-l-eye', 'helper-r-eye'):
                    i = self.B.groups[g]; full[i] = 0 if getattr(self, 'pin_eyes', False) else full[i].mean(0)
            else: full[NB:] = D[NB:] if len(D) > NB else 0
            D = full
        self.v = self.v + D; self.extra_d += D; self._sc = None
        return self

    def to_helpers(self, X):
        if not hasattr(self, '_hn'):
            d, i = cKDTree(self.v0[:NB]).query(self.v0[NB:], k=6); w = 1 / (d + 0.002); self._hn = (i, w / w.sum(1, keepdims=True))
        i, w = self._hn
        return (X[i] * w[..., None]).sum(1) if X.ndim > 1 else (X[i] * w).sum(1)

    def outer(self):
        """Mask of skin vertices on the outside of the body."""
        return ~(self.vregion('mouth') | self.vregion('socket'))[:NB] | self.vregion('head')[:NB]

    def normals(self): return vnormals(self.v[:NB], self.B.T)

    def relax(self, w, it=10, a=0.5, taubin=False):
        """Smooth the skin where w > 0."""
        V = self.v[:NB]; keep = 1 - np.clip(w[:NB], 0, 1)
        for _ in range(it):
            V = smooth(V, self.B.adj, 1, a, keep)
            if taubin: V = smooth(V, self.B.adj, 1, -a * 1.04, keep)
        return self.push(V - self.v[:NB])

    def inflate(self, amt, it=3):
        """Offset the skin along its normals by amt (per vertex)."""
        D = self.normals() * np.asarray(amt)[:NB, None]
        return self.push(smooth(D, self.B.adj, it, 0.5) if it else D)

    def conform(self, sc, w, it=6, soft=12, step=0.5, off=0.0):
        """Draw the skin toward a sculpt's surface with weight w per vertex, keeping features intact."""
        w = np.asarray(w, float)[:NB] * self.outer(); adj = self.B.adj
        V = self.v[:NB].copy()
        for _ in range(it):
            d = sc.d(V) - off; n = sc.n(V, sc.U * 0.01)
            D = -n * (d * w * step)[:, None]
            D = smooth(D, adj, soft, 0.6)
            V = V + D
        return self.push(V - self.v[:NB])

    def symmetrize(self):
        m = self.B.mirror[:NB]; V = self.v[:NB]; avg = (V + V[m] * [-1, 1, 1]) / 2
        self.v[:NB] = avg; return self

    def no_ears(self):
        """Flatten the ears into the skull."""
        e = smooth(self.mask('ears')[:NB], self.B.adj, 6, 0.7); e = np.clip(e * 3, 0, 1)
        V = self.v[:NB]; keep = 1 - e
        for _ in range(150): V = smooth(V, self.B.adj, 1, 0.8, keep)
        return self.push(V - self.v[:NB])

    # ------------------------------------------------------------ meshes
    def weights_of(self, idx, W=None):
        W = self.W[idx] if W is None else W
        return {b: W[:, i].copy() for i, b in enumerate(BONES) if W[:, i].max() > 1e-3}

    def mesh(self, sel=None, sub=0, shapes=False, attrs=()):
        """Skin mesh of the selected triangles (or quads). Carries 'muv' (base UVs) and 'vid'."""
        B = self.B; nq = len(B.quads)
        if sel is None: sel = np.ones(nq, bool)
        elif len(sel) == 2 * nq: sel = sel[:nq] | sel[nq:]
        Q, QU = B.quads[sel], B.quv[sel]
        cols = [self.v[:NB]]; lay = [('v', 3)]
        def addc(n, x):
            x = np.asarray(x, float)[:NB]; x = x[:, None] if x.ndim == 1 else x; cols.append(x); lay.append((n, x.shape[1]))
        addc('W', self.W)
        for n in attrs: addc('a:' + n, self.mask(n) if isinstance(n, str) else n)
        if shapes:
            for n, D in self.K.items(): addc('k:' + n, D)
        X = np.concatenate(cols, 1)
        used, inv = np.unique(Q, return_inverse=True); Ql = inv.reshape(-1, 4); X = X[used]
        uu, uinv = np.unique(QU, return_inverse=True); QUl = uinv.reshape(-1, 4); UV = B.vt[uu]
        for _ in range(sub):
            u2, S, Ql = subdivide(Ql); X = S @ X[u2]
            u3, S3, QUl = subdivide_linear(QUl); UV = S3 @ UV[u3]
        T, TU = qtri(Ql), qtri(QUl)
        N = vnormals(X[:, :3], T)
        key = T.astype(np.int64) * 10 ** 6 + TU; uk, inv = np.unique(key.ravel(), return_inverse=True)
        src = uk // 10 ** 6; X = X[src]
        m = Mesh(X[:, :3].copy(), inv.reshape(-1, 3), muv=UV[uk % 10 ** 6], n=N[src], wid=src.astype(float))
        c = 3
        for n, w in lay[1:]:
            x = X[:, c:c + w]; c += w
            if n == 'W': m.w = self.weights_of(None, x)
            elif n.startswith('k:'):
                if np.abs(x).max() > 1e-6: m.k[n[2:]] = x.copy()
            else: m.a[n[2:]] = x[:, 0].copy()
        m.meta['src'] = used[src] if not sub else None
        return m

    def skin_mesh(self, keep=None):
        m = Mesh(self.v[:NB].copy(), self.B.T)
        return m if keep is None else m.cutv(keep[:NB])

    def field(self, keep=None, h=None, blur=0.0, pad=None, drop_inner=True):
        """Distance field of (part of) the body, usable wherever a Sculpt is."""
        T = self.B.T
        sel = np.ones(len(T), bool)
        if drop_inner: sel &= ~(self.region('mouth') | self.region('socket'))
        if keep is not None: sel &= keep[:NB][T].all(1)
        m = Mesh(self.v[:NB], T).sub(sel)
        ext = np.ptp(m.v, 0).max(); h = h or ext / 160
        s = Sculpt(ext); s.from_mesh(m, h, pad=pad or max(h * 8, ext * 0.06), blur=blur)
        return s

    def skull(self):
        """Field of the head without ears, for fitting hair and hats."""
        if self._sc is None:
            keep = (self.w('head', 'neck') > 0.3)
            m = Mesh(self.v[:NB].copy(), self.B.T)
            e = np.clip(smooth(self.mask('ears')[:NB], self.B.adj, 6, 0.7) * 3, 0, 1)
            m.v = smooth(m.v, self.B.adj, 120, 0.8, 1 - e)
            sel = keep[:NB][self.B.T].all(1) & ~(self.region('mouth') | self.region('socket'))
            m = m.sub(sel); ext = np.ptp(m.v, 0).max()
            self._sc = Sculpt(ext); self._sc.from_mesh(m, ext / 110, pad=ext * 0.15)
        return self._sc

    # ------------------------------------------------------------ expressions
    def unit_delta(self, rec):
        return self.B.delta(rec) * self.hs3

    def carry(self, D):
        """Take a delta authored on the unwarped body through the warps."""
        if getattr(self, 'frames', None) is not None:
            i = np.where(np.abs(D).max(1) > 1e-7)[0]; out = np.zeros_like(D); out[i] = np.einsum('nij,nj->ni', self.frames[i], D[i]); return out
        if not self.warps: return D.copy()
        i = np.where(np.abs(D).max(1) > 1e-7)[0]; out = np.zeros_like(D)
        if len(i):
            if not hasattr(self, '_w0'): self._w0 = self.through(self.v0)
            out[i] = self.through(self.v0[i] + D[i]) - self._w0[i]
        return out

    def express(self, gain=None, over=None, amp=1.0, extra=None, only=None):
        """Build the standard shape set. gain scales shapes; over replaces recipes; extra(name, D, person) may edit deltas."""
        gain = gain or {}; rec = dict(UNITS); rec.update(over or {}); K = {}
        side = sstep(-0.012, 0.012, self.v0[:, 0] / self.hk)
        for n, r in rec.items():
            g = gain.get(n, 1.0) * (1.0 if n in ('blink', 'lookUp', 'lookDown', 'lookL', 'lookR') else amp)
            if n in PAIRED:
                for s, full, w in (('L', 'Left', side), ('R', 'Right', 1 - side)):
                    if only and n + s not in only: continue
                    D = self.unit_delta(units(r, full)) * g
                    if any('%' not in k for k in r): D = D * w[:, None]
                    K[n + s] = D
            else:
                if only and n not in only: continue
                K[n] = self.unit_delta(units(r)) * g
        if np.abs(self.extra_d).max() > 0.004 * self.hk and getattr(self, 'frames', None) is None: self.frames = self.local_frames()
        self.K = {n: self.carry(D) for n, D in K.items()}
        if extra:
            for n in list(self.K): self.K[n] = extra(n, self.K[n], self)
        return self.K

    def follow(self, m, k=4, scale=1.0, only=None, skip=(), src=None, rigid=False):
        """Give a mesh the facial motion (and weights) of the nearest skin."""
        sel = np.where(self.outer() if src is None else src[:NB])[0]
        P = m.v.mean(0)[None] if rigid else m.v
        d, i = cKDTree(self.v[sel]).query(P, k=k); w = 1 / (d + 0.001 * self.hk); w /= w.sum(1, keepdims=True); i = sel[i]
        rep = (lambda x: np.repeat(x, len(m), 0)) if rigid else (lambda x: x)
        for n, D in (self.K or {}).items():
            if (only and not any(n.startswith(o) for o in only)) or any(n.startswith(o) for o in skip): continue
            dd = (D[i] * w[..., None]).sum(1) * scale
            if np.abs(dd).max() > 1e-6: m.k[n] = rep(dd)
        if not m.w: m.w = {b: rep(x) for b, x in self.weights_of(None, (self.W[i] * w[..., None]).sum(1)).items()}
        return m

    def jaw_share(self):
        """How much each vertex travels with the jaw."""
        D = np.linalg.norm(self.unit_delta({'jawOpen': 1}), axis=1); return np.clip(D / D[LM['chin']], 0, 1)

    def ride(self, m, jaw):
        """Rigid part following the jaw by `jaw` (0 upper, 1 lower)."""
        jw = np.broadcast_to(np.asarray(jaw, float), len(m))
        if jw.max() > 0:
            g = self.B.groups['helper-lower-teeth']; P = self.v[g]
            for n in ('jawOpen', 'jawFwd', 'mouthL', 'mouthR'):
                if n not in self.K: continue
                Q = P + self.K[n][g]; R, t = rigid_fit(P, Q)
                m.k[n] = ((m.v @ R.T + t) - m.v) * jw[:, None]
        if not m.w: m.bind('head')
        return m

    def fitted(self, path, shapes=True, only=None, scale=1.0):
        """A fitted part (teeth, tongue, lashes, brows) with its facial motion."""
        p = mh.proxy(path)
        X = mh.fit(p, self.v, self.hk)
        key = p['T'].astype(np.int64) * 10 ** 6 + p['TU']; uk, inv = np.unique(key.ravel(), return_inverse=True); src = uk // 10 ** 6
        m = Mesh(X[src], inv.reshape(-1, 3), muv=p['vt'][uk % 10 ** 6], n=vnormals(X, p['T'])[src])
        if shapes:
            for n, D in self.K.items():
                if only and not any(n.startswith(o) for o in only): continue
                dd = mh.carry(p, D)[src] * scale
                if np.abs(dd).max() > 1e-6: m.k[n] = dd
        m.bind('head'); m.meta['tex'] = p['tex']; m.meta['proxy'] = p; m.meta['src'] = src
        return m

    def eyes(self, size=0.5, n=32, grow=1.04, gaze=(0, 0, 1), **kw):
        out = []
        for s, nm in ((1, 'eyeL'), (-1, 'eyeR')):
            c, r = self.eye(s); self.J[nm] = c; self.eyeR = r * grow
            E = Eye(c, r * grow, gaze=unit(A(gaze) * [s, 1, 1]), iris=size)
            out.append(eyeball(E, n, **kw).bind(nm))
        return join(out)


def rigid_fit(P, Q):
    a, b = P.mean(0), Q.mean(0); U_, _, Vt = np.linalg.svd((P - a).T @ (Q - b))
    d = np.sign(np.linalg.det(Vt.T @ U_.T)); R = Vt.T @ np.diag([1, 1, d]) @ U_.T
    return R, b - R @ a


def sample(img, uv):
    """Bilinear lookup of an image at uv (v down)."""
    from scipy import ndimage
    H, W = img.shape[:2]; y = np.clip(uv[:, 1] * H - 0.5, 0, H - 1); x = np.clip(uv[:, 0] * W - 0.5, 0, W - 1)
    if img.ndim == 2: return ndimage.map_coordinates(img, [y, x], order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(img[..., c], [y, x], order=1, mode='nearest') for c in range(img.shape[2])], 1)


def skin_tex(name, size=2048):
    f = [f for f in glob.glob(f'{mh.SYS}/skins/{name}/*') if f.endswith(('.png', '.jpg'))][0]
    return mh.image(f, 'RGB', size)


def _fit(self, sc, anchors, keep=None, region=None, stages=((40, 0.6), (20, 0.6), (10, 0.6), (5, 0.5), (3, 0.4)), detail=0.0, hold=None, far=None, sym=True, relax=0):
    """Wrap the skin onto a sculpt.
    anchors: [(landmark or point, target point)] that steer the coarse warp.
    keep: per-vertex 0..1 preserving the base's own form (eyes, lips, nostrils).
    region: per-vertex 0..1 limiting what moves."""
    B = self.B; adj = B.adj; V = self.v[:NB]
    reg = np.ones(NB) if region is None else np.asarray(region, float)[:NB]
    idx = np.where(reg > 0)[0]
    src, dst = [], []
    for a, b in anchors:
        p = self.lm(a) if isinstance(a, str) else A(a); q = A(b); src.append(p); dst.append(q)
        if sym and abs(p[0]) > 1e-6: src.append(p * [-1, 1, 1]); dst.append(q * [-1, 1, 1])
    for p in (hold if hold is not None else []): src.append(A(p)); dst.append(A(p))
    f = mh.rbf(np.array(src), np.array(dst))
    X = V.copy(); X[idx] = V[idx] + (f(V[idx]) - V[idx]) * reg[idx, None]
    keep = np.zeros(NB) if keep is None else np.asarray(keep, float)[:NB]
    w = reg * self.outer() * (1 - keep)
    far = far or sc.U * 0.3
    free = (reg > 0).astype(float)
    for soft, step in stages:
        for _ in range(3):
            d = np.clip(sc.d(X[idx]), -far, far); n = sc.n(X[idx], sc.U * 0.01)
            D = np.zeros_like(X); D[idx] = -n * d[:, None]
            # normalised smoothing so preserved areas ride along with their surroundings
            num = smooth(D * w[:, None], adj, soft, 0.7); den = smooth(w, adj, soft, 0.7)
            D = num / np.maximum(den, 0.02)[:, None] * np.minimum(1, den * 8)[:, None]
            X = X + D * step * free[:, None]
    if relax:
        for _ in range(relax):
            Y = smooth(X, adj, 1, 0.5, 1 - w); d = sc.d(Y[idx]); n = sc.n(Y[idx], sc.U * 0.01)
            Y[idx] -= n * (d * w[idx])[:, None]; X = Y
    D = X - V
    if sym:
        m = B.mirror[:NB]; D = (D + D[m] * [-1, 1, 1]) / 2
    self.push(D)
    return self


def _feature_keep(self, eyes=1.0, lips=1.0, nose=0.6, er=1.9):
    c, r = self.eye(); V = self.v[:NB].copy(); V[:, 0] = np.abs(V[:, 0])
    e = sstep(r * er, r * 1.15, np.linalg.norm(V - c, axis=1)) * eyes
    l = np.clip(smooth(self.mask('lips')[:NB], self.B.adj, 4, 0.7) * 1.6, 0, 1) * lips
    n = sstep(0.03 * self.hk, 0.012 * self.hk, np.linalg.norm(V - self.lm('nose') + [0, 0.004 * self.hk, 0.008 * self.hk], axis=1)) * nose
    return np.maximum.reduce([e, l, n])


def _local_frames(self, k=24):
    """Per-vertex affine maps from the unwarped to the final shape, for carrying expressions through a fit."""
    A0, A1 = self.v0[:NB], self.v[:NB]
    act = np.where(self.w('head', 'neck')[:NB] > 0.01)[0]
    tree = cKDTree(A0[act]); _, nb = tree.query(A0[act], k=k); nb = act[nb]
    P0 = A0[nb] - A0[nb].mean(1, keepdims=True); P1 = A1[nb] - A1[nb].mean(1, keepdims=True)
    C = np.einsum('nki,nkj->nij', P1, P0); G = np.einsum('nki,nkj->nij', P0, P0)
    G = G + np.eye(3) * (np.trace(G, axis1=1, axis2=2)[:, None, None] * 0.05 + 1e-12)
    # shrink toward a similarity so flat patches stay well behaved
    M = C @ np.linalg.inv(G)
    s = np.sqrt((P1 ** 2).sum((1, 2)) / np.maximum((P0 ** 2).sum((1, 2)), 1e-12))
    Uu, _, Vt = np.linalg.svd(C); R = Uu @ Vt; Sim = R * s[:, None, None]
    M = 0.5 * M + 0.5 * Sim
    full = np.tile(np.eye(3), (len(self.v), 1, 1)); full[act] = M
    flat = smooth(full[:NB].reshape(NB, 9), self.B.adj, 4, 0.5); full[:NB] = flat.reshape(NB, 3, 3)
    full[NB:] = self.to_helpers(full.reshape(-1, 9)).reshape(-1, 3, 3)
    return full


Person.fit = _fit; Person.feature_keep = _feature_keep; Person.local_frames = _local_frames
