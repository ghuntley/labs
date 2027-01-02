"""The body other tools dress. Independent of the generator: `load(path)` reads a `.body.bin`.

    from cast import body
    b = body.load('/tmp/kit/lib/cast/bodies/base_m.body.bin')
    b.V, b.N, b.T, b.W, b.J, b.landmarks, b.measures
"""
import copy, functools, os, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kitpack
from .geo import Surface, vnormals, norm, adjacency, r4
from . import skel

CENTRE = ['scalp', 'face', 'ears', 'neck', 'chest', 'upperBack', 'belly', 'lowerBack', 'pelvis', 'glutes']
SIDED = ['shoulder', 'upperArm', 'elbow', 'forearm', 'wrist', 'hand', 'fingers', 'thigh', 'knee', 'shin', 'ankle', 'foot', 'toes']


def expand(names, regions):
    both = lambda *r: [x + s for x in r for s in 'LR']
    G = {'head': ['scalp', 'face', 'ears'], 'torso': ['chest', 'upperBack', 'belly', 'lowerBack', 'pelvis', 'glutes'],
         'arms': both('shoulder', 'upperArm', 'elbow', 'forearm', 'wrist'), 'hands': both('hand', 'fingers'),
         'legs': both('thigh', 'knee', 'shin', 'ankle'), 'feet': both('foot', 'toes'), 'all': list(regions)}
    G['upper'] = ['chest', 'upperBack', 'belly', 'lowerBack'] + G['arms']
    G['lower'] = ['pelvis', 'glutes'] + G['legs']
    if isinstance(names, str): names = [names]
    out = []
    for n in names:
        if n in G: out += G[n]
        elif n in SIDED: out += both(n)
        elif n in regions: out.append(n)
        else: raise KeyError(f'unknown region {n}')
    return out


class Part:
    """A mesh worn on the body, in the body's fitting pose."""
    def __init__(self, name, V, T, uv=None, N=None, W=None, material=None, attrs=None, lods='auto', morphs=None,
                 bone=None, slot='', hide=None, shadow=True, data=None):
        self.name, self.V, self.T = name, np.asarray(V, float), np.asarray(T, np.int64)
        self.uv = np.zeros((len(self.V), 2)) if uv is None else np.asarray(uv, float)
        self.N = vnormals(self.V, self.T) if N is None else np.asarray(N, float)
        self.W, self.bone = W, bone
        self.material = material or {'family': 'cloth', 'params': {}}
        self.attrs, self.lods, self.morphs = dict(attrs or {}), lods, morphs
        self.slot, self.hide, self.shadow, self.data = slot, hide, shadow, dict(data or {})


class Body:
    def __init__(self, **kw):
        self.parts, self.paints, self.extra = [], [], []
        self.fit = 'A'; self.recipe = {}; self.morphs = {}; self.Q = None; self.uv = None
        self.__dict__.update(kw)
        self.hidden = np.zeros(len(self.V), bool)
        self.offset = np.zeros(len(self.V))
        self.bi = {b: i for i, b in enumerate(self.bones)}

    # ------------------------------------------------------------ queries
    def mask(self, name):
        """Soft mask, or 0/1 for a region or group."""
        if isinstance(name, str) and name in self.masks: return self.masks[name]
        return np.isin(self.region, [self.regions.index(r) for r in expand(name, self.regions)]).astype(float)

    @functools.cached_property
    def surface(self): return Surface(self.V, self.T)

    @functools.cached_property
    def adj(self): return adjacency(self.T, len(self.V))

    def weights(self, *bones): return self.W[:, [self.bi[b] for b in bones]].sum(1)

    def transfer(self, P, smooth=0.0, k=32):
        """Skin weights at points P. With smooth > 0 (metres) weights blend over that radius, for loose cloth."""
        P = np.asarray(P, float); smooth_k = smooth
        if smooth_k <= 0:
            ti, bw, _ = self.surface.closest(P)
            W = self.surface.interp(self.W, ti, bw)
        else:
            d, i = cKDTree(self.V).query(P, k=k)
            w = np.exp(-((d - d[:, :1]) / smooth_k) ** 2); w /= w.sum(1, keepdims=True)
            W = np.einsum('nk,nkb->nb', w, self.W[i])
        return W / np.maximum(W.sum(1, keepdims=True), 1e-9)

    def bind(self, P):
        """Attach points to the surface. `other.follow(binding)` places them on another body of the same topology."""
        P = np.asarray(P, float); ti, bw, _ = self.surface.closest(P)
        o, F = self._frames(ti, bw)
        return dict(topo=self.topo, tri=ti, bary=bw, off=np.einsum('nji,nj->ni', F, P - o))

    def follow(self, bd):
        assert bd['topo'] == self.topo, 'binding was made on another topology'
        o, F = self._frames(bd['tri'], bd['bary'])
        return o + np.einsum('nij,nj->ni', F, bd['off'])

    def _frames(self, ti, bw):
        S = self.surface; o = S.point(ti, bw); n = norm(S.interp(self.N, ti, bw))
        t = self.T[ti]; e = self.V[t[:, 1]] - self.V[t[:, 0]]
        e = norm(e - n * (e * n).sum(1, keepdims=True))
        return o, np.stack([e, np.cross(n, e), n], 2)

    def section(self, origin, normal, region=None):
        """(ordered points, girth) where a plane cuts the body."""
        from scipy.spatial import ConvexHull
        T = self.T if region is None else self.T[(self.mask(region) > 0.5)[self.T].all(1)]
        o, n = np.asarray(origin, float), norm(normal); d = (self.V - o) @ n; s = d[T]
        t = T[(s.min(1) < 0) & (s.max(1) > 0)]; pts = []
        for i in range(3):
            a, c = t[:, i], t[:, (i + 1) % 3]; m = (d[a] < 0) != (d[c] < 0); a, c = a[m], c[m]
            pts.append(self.V[a] + (self.V[c] - self.V[a]) * (d[a] / (d[a] - d[c]))[:, None])
        P = np.concatenate(pts)
        if len(P) < 3: return P, 0.0
        e1 = norm(np.cross(n, [1, 0, 0.] if abs(n[0]) < 0.9 else [0, 1, 0.])); e2 = np.cross(n, e1)
        q = np.stack([(P - P.mean(0)) @ e1, (P - P.mean(0)) @ e2], 1)
        h = q[ConvexHull(q).vertices]
        return P[np.argsort(np.arctan2(q[:, 1], q[:, 0]))], float(np.linalg.norm(h - np.roll(h, 1, 0), axis=1).sum())

    def transfer_morphs(self, P, falloff=0.03):
        """Face shapes carried to nearby points, fading out `falloff` metres from the skin."""
        ti, bw, d = self.surface.closest(np.asarray(P, float))
        f = np.clip(1 - d / falloff, 0, 1)[:, None] if falloff else 1.0
        out = {}
        for k, D in self.morphs.items():
            m = self.surface.interp(D, ti, bw) * f
            if np.abs(m).max() > 2e-4: out[k] = m
        return out

    # ------------------------------------------------------------ editing
    def add_bone(self, name, parent, pos, data=None):
        """Appends a bone at `pos` in the fitting pose. Returns its column in W."""
        if name in self.bi: return self.bi[name]
        p = self.bi[parent]; i = len(self.bones)
        self.bones = self.bones + [name]; self.parents = list(self.parents) + [p]; self.bi[name] = i
        pos = np.asarray(pos, float)
        self.J[name] = pos; self.fitR = np.concatenate([self.fitR, self.fitR[p:p + 1]])
        self.JT[name] = self.JT[parent] + self.fitR[p].T @ (pos - self.J[parent])
        self.extra.append(dict(name=name, parent=parent, pos=r4(self.JT[name], 5), data=data or {}))
        self.W = np.concatenate([self.W, np.zeros((len(self.V), 1))], 1)
        return i

    def pad(self, W):
        W = np.asarray(W, float)
        return W if W.shape[1] == len(self.bones) else np.concatenate([W, np.zeros((len(W), len(self.bones) - W.shape[1]))], 1)

    def add_part(self, part=None, **kw):
        p = part or Part(**kw)
        if p.bone is not None:
            p.W = np.zeros((len(p.V), len(self.bones))); p.W[:, self.bi[p.bone]] = 1
        elif p.W is None: p.W = self.transfer(p.V)
        if isinstance(p.morphs, str) and p.morphs == 'auto': p.morphs = self.transfer_morphs(p.V)
        if p.hide is not None: self.hide(p.hide)
        self.parts.append(p); return p

    def hide(self, what, margin=0.01):
        """Remove covered skin. `margin` keeps that much skin inside the covered edge."""
        m = np.asarray(what, bool) if isinstance(what, np.ndarray) else self.mask(what) > 0.5
        if margin > 0 and m.any() and not m.all():
            m = m & (cKDTree(self.V[~m]).query(self.V)[0] > margin)
        self.hidden |= m

    def inset(self, w, depth=0.005):
        w = self.mask(w) if not isinstance(w, np.ndarray) else np.asarray(w, float)
        self.offset = np.maximum(self.offset, w * depth)

    def paint(self, layer, mask, color=None, **kw):
        """layer: scalp stubble tattoo dirt ao tint. mask: (n,) array or a mask/region name."""
        m = self.mask(mask) if not isinstance(mask, np.ndarray) else np.asarray(mask, float)
        self.paints.append(dict(layer=layer, mask=m, color=color, **kw))

    def set_cover(self, top=None, bottom=None, fabric=None):
        """Colours and fabric for the fixed cover under a minor's outer garments. It cannot be removed."""
        self.cover = {k: v for k, v in dict(top=top, bottom=bottom, fabric=fabric).items() if v is not None}

    # ------------------------------------------------------------ posing
    def _mats(self):
        M = np.zeros((len(self.bones), 3, 4))
        for i, b in enumerate(self.bones):
            R = self.fitR[i].T; M[i, :, :3] = R; M[i, :, 3] = self.JT[b] - R @ self.J[b]
        return M

    def to_bind(self, P, W): return skel.lbs(np.asarray(P, float), self.pad(W), self._mats())
    def dir_to_bind(self, N, W): return skel.lbs_dir(np.asarray(N, float), self.pad(W), self._mats())

    def from_bind(self, P, W):
        M = np.zeros((len(self.bones), 3, 4))
        for i, b in enumerate(self.bones):
            R = self.fitR[i]; M[i, :, :3] = R; M[i, :, 3] = self.J[b] - R @ self.JT[b]
        return skel.lbs(np.asarray(P, float), self.pad(W), M)

    def pose(self, P, W, local):
        """Preview points under local T-pose rotations {bone: 3x3}."""
        W = self.pad(W); M, _ = skel.pose_mats(self.JT, local, self.bones, self.parents)
        return skel.lbs(self.to_bind(P, W), W, M)

    def in_pose(self, which='T'):
        """A copy of this body in the T-pose ('T') or under a dict of local rotations."""
        local = {} if which == 'T' else skel.apose() if which == 'A' else which
        R, P = skel.fk(self.JT, local, self.bones, self.parents)
        M = skel.mats(self.JT, R, P, self.bones)
        o = copy.copy(self); o.__dict__.pop('surface', None)
        o.V = skel.lbs(self.VT, self.W, M); o.N = vnormals(o.V, self.T); o.J = P
        o.fitR = np.stack([R[b] for b in self.bones]); o.fit = which if isinstance(which, str) else 'custom'
        mv = lambda p, b: M[self.bi[b], :, :3] @ p + M[self.bi[b], :, 3]
        o.landmarks = {k: mv(v, self.lmbone.get(k, 'head')) for k, v in self.landmarksT.items()}
        if self.curvesT:
            S = Surface(self.VT, self.T); C = np.concatenate(list(self.curvesT.values())); ti, bw, _ = S.closest(C)
            allc = skel.lbs(C, S.interp(self.W, ti, bw), M)
            o.curves = dict(zip(self.curvesT, np.split(allc, np.cumsum([len(c) for c in self.curvesT.values()])[:-1])))
        o.parts = []
        return o

    # ------------------------------------------------------------ files
    @property
    def minor(self): return bool(self.meta.get('minor')) or self.meta.get('age', 99) < 18

    def save(self, path, morphs=None):
        if self.minor:
            assert 'covered' in self.masks and self.masks['covered'].mean() > 0.2, 'a minor body must carry its clothing'
            self.meta['minor'] = True
        pk = kitpack.Pack(kind='body', v=1, topo=self.topo, fit=self.fit, bones=self.bones, parents=list(map(int, self.parents)),
                          J={k: r4(v, 5) for k, v in self.J.items()}, JT={k: r4(v, 5) for k, v in self.JT.items()},
                          fitRot=r4(Rotation.from_matrix(self.fitR).as_quat(), 6), regions=self.regions, masks=list(self.masks),
                          measures=self.measures, landmarks={k: r4(v) for k, v in self.landmarks.items()},
                          landmarksT={k: r4(v) for k, v in self.landmarksT.items()}, lmbone=self.lmbone,
                          curves={k: r4(v) for k, v in self.curves.items()}, curvesT={k: r4(v) for k, v in self.curvesT.items()},
                          face68=r4(self.face68), sockets=self.sockets, colliders=self.colliders, info=self.meta, recipe=self.recipe,
                          drives={k: list(v) for k, v in skel.DRIVES.items()})
        pk.add('V', self.V, 'f4'); pk.add('N', self.N, 'f4'); pk.add('VT', self.VT, 'f4'); pk.add('T', self.T, 'i4')
        i, w = skel.top4(self.W); pk.add('W_i', i); pk.add('W_w', w); pk.add('region', self.region, 'u1')
        pk.add('masks', np.round(np.stack(list(self.masks.values()), 1) * 255), 'u1')
        if self.uv is not None: pk.add('uv', self.uv, 'f4')
        ms = {}
        for k, D in self.morphs.items():
            if morphs is not None and k not in morphs: continue
            idx = np.where(np.abs(D).max(1) > 1e-4)[0]
            if not len(idx): continue
            s = float(np.abs(D).max() / 32000); ms[k] = s
            pk.add(f'morph.{k}.i', idx, 'u2' if len(self.V) < 65536 else 'u4'); pk.add(f'morph.{k}.d', np.round(D[idx] / s), 'i2')
        pk.meta['morphs'] = ms
        return pk.save(path)


def load(path):
    m, a = kitpack.load(path)
    assert m.get('kind') == 'body', path
    arr = lambda d: {k: np.array(v, float) for k, v in d.items()}
    V = a['V'].astype(float); morphs = {}
    for k, s in m['morphs'].items():
        D = np.zeros_like(V); D[a[f'morph.{k}.i']] = a[f'morph.{k}.d'] * s; morphs[k] = D
    return Body(V=V, N=a['N'].astype(float), VT=a['VT'].astype(float), T=a['T'].astype(np.int64),
                W=skel.dense(a['W_i'], a['W_w'], len(m['bones'])), bones=list(m['bones']), parents=list(m['parents']),
                J=arr(m['J']), JT=arr(m['JT']), fitR=Rotation.from_quat(np.array(m['fitRot'])).as_matrix(), fit=m['fit'],
                region=a['region'].astype(int), regions=m['regions'], masks={k: a['masks'][:, i] / 255.0 for i, k in enumerate(m['masks'])},
                measures=m['measures'], landmarks=arr(m['landmarks']), landmarksT=arr(m['landmarksT']), lmbone=m['lmbone'],
                curves=arr(m['curves']), curvesT=arr(m['curvesT']), face68=np.array(m['face68']), sockets=m['sockets'],
                colliders=m['colliders'], meta=m['info'], recipe=m['recipe'], topo=m['topo'], morphs=morphs,
                uv=a['uv'].astype(float) if 'uv' in a else None)
