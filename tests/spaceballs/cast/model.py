# Modelling on top of cast.Fig: free meshes, sculpted clay with baked paint, shaped faces, wigs and beards,
# and figures built without an avatar at all.
import os, re, glob, math, json
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import cast, geo
from cast import *
from geo import V, rx, ry, rz, mixc, n3, hexc

CACHE = os.environ.get('CAST_CACHE', '/tmp/c')


def wfun(f):
    """Weights from f(P) -> {bone: array}."""
    def w(P):
        d = f(P); W = np.zeros((len(P), nbones()))
        for b, v in d.items(): W[:, bidx(b)] += np.broadcast_to(v, (len(P),))
        return W / (W.sum(1, keepdims=True) + 1e-9)
    return w


class Kit:
    """Mixed into every figure."""

    # ------------------------------------------------------------ free meshes
    def weights(self, P, W):
        if isinstance(W, str): W = onehot(W)
        elif callable(W): W = W(P)
        W = np.asarray(W, float)
        return np.broadcast_to(W, (len(P), W.shape[-1])).copy()

    def white(self, kind='plain', rough=None):
        """A neutral patch for meshes coloured per vertex."""
        return self.swatch('#ffffff', kind, rough=rough, amt=.6 if kind not in ('lacquer', 'gold', 'glow', 'lamp', 'lamp2', 'eye', 'glass') else 0)

    def mesh(self, m, mat, W='head', col=None, sharp=None, N=None, S=None, sway=0., ao=1., fur=0., two=False, rough=None, uv=None, alpha=False, **k):
        """Add a (V, F, UV) mesh. mat: a swatch region, or (colour, kind) for per-vertex colour.
        col, S, sway, ao, fur: per vertex or f(P)."""
        P, F, UV = m; P = np.asarray(P, float); F = np.asarray(F)
        if not len(F): return None
        ev = lambda v: v(P) if callable(v) else v
        if isinstance(mat, tuple):
            c, kind = mat[0], mat[1]; rough = rough or (mat[2] if len(mat) > 2 else None)
            reg = self.white(kind, rough); C = ev(col) if col is not None else hexc(c)
        else:
            reg = mat; kind, r2 = self.kind[reg]; rough = rough or r2; C = ev(col)
        if uv is not None: UV = uv
        pad = .04 if REG[reg][2] > 128 else .06
        if isinstance(mat, tuple): pad = .3
        T = F.ravel()
        if N is None: Nc = geo.sharp_normals(P, F, sharp) if sharp else geo.smooth_normals(P, F)[T]
        else: Nc = N[T]
        per = lambda v: (lambda a: a[T] if np.ndim(a) and len(a) == len(P) else a)(np.asarray(ev(v), float))
        Wt = self.weights(P, W)[T]; U = remap(UV, reg, pad)[T]
        Cc = None if C is None else np.broadcast_to(np.asarray(C, float), (len(P), 3))[T]
        Sc = ev(S); Sc = None if Sc is None else np.asarray(Sc, np.float32)[T]
        sw, a, fu = per(sway), per(ao), per(fur)
        p = self.add(P[T], Nc, U, Wt, kind, alpha, S=Sc, rough=rough, sway=sw, ao=a, C=Cc, fur=fu, **k)
        if two:
            R = F[:, ::-1].ravel(); o = np.arange(len(T)).reshape(-1, 3)[:, ::-1].ravel()
            g = lambda v: v[o] if np.ndim(v) else v
            self.add(P[R], -Nc[o], U[o], Wt[o], kind, alpha, S=None if Sc is None else Sc[o], rough=rough, sway=g(sw), ao=g(a) * .8 if np.ndim(a) else a * .8,
                     C=None if Cc is None else Cc[o], fur=g(fu), **k)
        return p

    def pair(self, m, mat, W='head', **k):
        """A mesh and its mirror image. W may contain '*' for the side."""
        for sg, s in ((1, 'L'), (-1, 'R')):
            mm = m if sg > 0 else geo.mirror(m)
            w = W.replace('*', s) if isinstance(W, str) else W(s, sg) if getattr(W, 'sided', False) else W
            self.mesh(mm, mat, w, **k)

    def clay(self, sc, cell, tris, paint, kind='skin', W=None, soft=.03, reg=None, S=None, disp=None, amp=0., fur=0., kinds=None, ao=1., res=None, smooth=2, rough=None, sway=0., keep=None, extra=None, **k):
        """Mesh a Sculpt, unwrap it and bake paint(p, n) -> {col, h, gloss} into the atlas.
        kinds(p) -> class name per triangle centre. Returns (V, F, W)."""
        P, F = sc.mesh(cell, tris, disp, amp, smooth)
        if keep is not None:
            F = F[keep(P[F].mean(1))]; u, inv = np.unique(F, return_inverse=True); P, F = P[u], inv.reshape(-1, 3)
        N = geo.vnormals(P, F)
        if W is None:
            idx = {**B, **XB}; Wt = sc.weights(P, idx, nbones(), soft); Wt = geo.relax(Wt, geo.adjacency(len(P), F), 3)
        else: Wt = self.weights(P, W)
        occ = sc.ao(P, N, cell * 14)
        reg = reg or self.region(True); size = REG[reg][2]
        vm, F2, uv = geo.unwrap(P, F, size)
        ex = occ[:, None] if extra is None else np.concatenate([occ[:, None], extra(P)], 1)
        def pt(p, n, e):
            o = paint(p, n, e[:, 1:]) if extra is not None else paint(p, n)
            if not isinstance(o, dict): o = {'col': o}
            o = dict(o); o['col'] = np.asarray(o['col']) * (1 - (1 - e[:, :1]) * .55 * ao)
            o.setdefault('gloss', MAT[kind][2]); return o
        r = res or size
        col, nrm, gl = geo.bake(P[vm], F2, uv, N[vm], r, pt, ex[vm])
        if r != size: col, nrm, gl = geo.resize(col, size), geo.resize(nrm, size), geo.resize(gl, size)
        self.put(reg, col, nrm, 0, gl); self.kind[reg] = (kind, rough)
        T = F2.ravel(); src = vm[T]
        ev = lambda v: np.asarray(v(P) if callable(v) else v)
        Sc = None if S is None else ev(S).astype(np.float32)
        full = lambda v: np.broadcast_to(ev(v).astype(float), (len(P),))
        sw, fu = full(sway), full(fur)
        cls = np.array(kinds(P[vm[F2]].mean(1)), object) if kinds else np.full(len(F2), kind, object)
        U = remap(uv, reg, 0)[T]
        for c in sorted(set(cls)):
            s = np.repeat(cls == c, 3); q = src[s]
            self.add(P[q], N[q], U[s], Wt[q], c, S=None if Sc is None else Sc[q], rough=rough if c == kind else None, sway=sw[q], fur=fu[q], ao=.6 + .4 * occ[q], **k)
        return P, F, Wt

    def blob(self, sc, cell, tris, col, kind='skin', W=None, soft=.03, **k):
        """Sculpted clay coloured per vertex: col is a colour or f(P, N)."""
        disp, amp = k.pop('disp', None), k.pop('amp', 0.)
        if W is None and not any(o['bone'] for o in sc.ops): W = 'head'
        P, F = sc.mesh(cell, tris, disp, amp, k.pop('smooth', 2)); N = geo.vnormals(P, F)
        Wt = geo.relax(sc.weights(P, {**B, **XB}, nbones(), soft), geo.adjacency(len(P), F), 3) if W is None else W
        C = col(P, N) if callable(col) else hexc(col)
        occ = sc.ao(P, N, cell * 12)
        uv = np.stack([np.arctan2(N[:, 0], N[:, 2]) / 6.3 + .5, N[:, 1] * .5 + .5], 1)
        self.mesh((P, F, uv), ('#ffffff', kind), Wt, col=C, N=N, ao=.55 + .45 * occ, **k)
        return P, F, Wt

    def shape(self, **d):
        """Stack named displacements into a shape array."""
        n = len(next(iter(d.values()))); S = np.zeros((n, len(self.shapes), 3), np.float32)
        for k, v in d.items(): S[:, self.shapes.index(k)] = v
        return S

    def chain(self, prefix, parent, pts):
        """A run of extra bones through pts[:-1]. Returns their names and a weight function along the run."""
        pts = np.asarray(pts, float); names = []
        for i in range(len(pts) - 1): names.append(self.bone(f'{prefix}{i}', parent if i == 0 else names[-1], pts[i]))
        return names, along(names, pts, parent)


def along(names, pts, parent=None, lead=.5):
    """Weights blending along a chain of bones."""
    pts = np.asarray(pts, float); D = pts[1:] - pts[:-1]; L = np.linalg.norm(D, axis=1); U = D / L[:, None]; acc = np.concatenate([[0], np.cumsum(L)])
    mid = (acc[:-1] + acc[1:]) / 2
    def w(P):
        q = P[:, None] - pts[None, :-1]; t = np.clip((q * U).sum(-1), 0, L)
        d = np.linalg.norm(q - U * t[..., None], axis=-1); i = d.argmin(1); x = acc[i] + t[np.arange(len(P)), i]
        W = np.zeros((len(P), nbones()))
        ks = list(mid); bs = list(names)
        if parent: ks = [-L[0] * lead] + ks; bs = [parent] + bs
        for j, b in enumerate(bs):
            e = np.zeros(len(ks)); e[j] = 1; W[:, bidx(b)] += np.interp(x, ks, e)
        return W
    return w


def sided(f): f.sided = True; return f


# ------------------------------------------------------------------ MakeHuman wigs (CC0)
_MH = {}
def _obj(path):
    v, vt, F, T = [], [], [], []
    for line in open(path, encoding='utf8', errors='ignore'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('f '):
            c = [t.split('/') for t in line.split()[1:]]
            for i in range(1, len(c) - 1):
                tri = (c[0], c[i], c[i + 1]); F.append([int(t[0]) - 1 for t in tri]); T.append([int(t[1]) - 1 if len(t) > 1 and t[1] else 0 for t in tri])
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), np.array(F), np.array(T)


def mh_base():
    if 'base' not in _MH:
        v = _obj(f'{CACHE}/mh/base.obj')[0]
        g = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in json.load(open(f'{CACHE}/mh/groups.json')).items()}
        _MH['base'] = (v, g)
    return _MH['base']


def mh_proxy(name):
    if name in _MH: return _MH[name]
    path = glob.glob(f'{CACHE}/mh/**/{name}.mhclo', recursive=True)[0]; d = os.path.dirname(path)
    refs, ws, offs, scale, obj, mat, mode = [], [], [], {}, None, None, None
    for line in open(path, encoding='utf8', errors='ignore'):
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(t[0][0])] = (int(t[1]), int(t[2]), float(t[3])); continue
        if t[0] == 'obj_file': obj = t[1]; continue
        if t[0] == 'material': mat = t[1]; continue
        if t[0] == 'verts': mode = 'v'; continue
        if t[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v' and re.match(r'^-?[\d.]', t[0]):
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); offs.append([0, 0, 0])
            elif len(t) >= 9: refs.append([int(x) for x in t[:3]]); ws.append([float(x) for x in t[3:6]]); offs.append([float(x) for x in t[6:9]])
    base, _ = mh_base(); s = np.ones(3)
    for ax, (a, b, k) in scale.items(): s[ax] = abs(base[a, ax] - base[b, ax]) / k
    v = (base[np.array(refs)] * np.array(ws)[:, :, None]).sum(1) + np.array(offs) * s
    _, vt, F, T = _obj(f'{d}/{obj}')
    tex = None
    for line in open(f'{d}/{mat}', errors='ignore'):
        if line.startswith('diffuseTexture'): tex = line.split(None, 1)[1].strip()
    im = Image.open(f'{d}/{os.path.basename(tex)}').convert('RGBA')
    _MH[name] = (v * .1, vt, F, T, im); return _MH[name]


def radial(P, c, n=24, m=16):
    """Outermost radius of points around c over a grid of directions."""
    D = P - c; r = np.linalg.norm(D, axis=1); a = np.arctan2(D[:, 0], D[:, 2]); e = np.arcsin(np.clip(D[:, 1] / (r + 1e-9), -1, 1))
    i = ((a + math.pi) / (2 * math.pi) * n).astype(int) % n; j = np.clip(((e + math.pi / 2) / math.pi * m).astype(int), 0, m - 1)
    G = np.zeros((m, n)); np.maximum.at(G, (j, i), r)
    G = fill(G, G > 0); G = ndimage.gaussian_filter(G, 1, mode=('nearest', 'wrap')); G[-1] = G[-1].mean(); G[0] = G[0].mean()
    def at(Q):
        D = Q - c; r = np.linalg.norm(D, axis=1) + 1e-9; a = np.arctan2(D[:, 0], D[:, 2]); e = np.arcsin(np.clip(D[:, 1] / r, -1, 1))
        return ndimage.map_coordinates(G, [(e + math.pi / 2) / math.pi * m - .5, (a + math.pi) / (2 * math.pi) * n - .5], order=1, mode='grid-wrap')
    return at


def dense(P, k=3):
    """Extra points over a triangle soup."""
    T = P.reshape(-1, 3, 3)
    return np.concatenate([T[:, 0] * i / k + T[:, 1] * j / k + T[:, 2] * (k - i - j) / k for i in range(k + 1) for j in range(k + 1 - i)])
