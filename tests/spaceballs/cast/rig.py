# Fits Rocketbox avatars onto the shared 26-bone T-pose rig used by assets/anim/anim.bin.
# Model space: +y up, facing +z, left side +x.
import json, re, glob, os
import numpy as np
from PIL import Image

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L',
         'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
B = {b: i for i, b in enumerate(BONES)}
NB = len(BONES)


def src_name(b):
    core = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
    if b in core: return 'Bip01 ' + core[b]
    limb = {'clav': 'Clavicle', 'ua': 'UpperArm', 'fa': 'Forearm', 'hand': 'Hand', 'fing': 'Finger2', 'fing2': 'Finger21',
            'th': 'Thigh', 'sh': 'Calf', 'ft': 'Foot', 'toe': 'Toe0'}
    return f'Bip01 {b[-1]} {limb[b[:-1]]}'


def target(name):
    n = name.replace('Bip01 ', '')
    core = {'Pelvis': 'hips', 'Spine': 'spine', 'Spine1': 'chest', 'Spine2': 'chest2', 'Neck': 'neck', 'Head': 'head'}
    if n in core: return B[core[n]]
    m = re.match(r'([LR]) (.*)', n)
    if m:
        s, k = m.groups()
        limb = {'Clavicle': 'clav', 'UpperArm': 'ua', 'Forearm': 'fa', 'Hand': 'hand', 'Thigh': 'th', 'Calf': 'sh', 'Foot': 'ft', 'Toe0': 'toe'}
        if k in limb: return B[limb[k] + s]
        f = re.match(r'Finger(\d)(\d?)', k)
        if f:
            if f[1] == '0': return B['hand' + s]
            return B[('fing2' if f[2] else 'fing') + s]
        return None
    return B['head']


def conv(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
def norm(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def rot_between(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def axis_rot(ax, ang):
    ax = norm(np.asarray(ax, float)); c, s = np.cos(ang), np.sin(ang)
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) * c + s * K + (1 - c) * np.outer(ax, ax)


def frame(d, side):
    x = norm(d); z = norm(side - x * (side @ x)); y = np.cross(z, x)
    return np.stack([x, y, z], 1)


def tpose(S, sj):
    R = [np.eye(3)] * NB; T = S.copy()

    def chain(a, b, rot):
        R[a] = rot; T[b] = T[a] + rot @ (S[b] - S[a])
    for s, sg in (('L', 1), ('R', -1)):
        ua, fa, ha, f1, f2 = [B[k + s] for k in ('ua', 'fa', 'hand', 'fing', 'fing2')]
        out = np.array([sg, 0, 0.])
        side = sj(f'Bip01 {s} Finger1') - sj(f'Bip01 {s} Finger4')
        fwd = np.array([0, 0, 1.])
        hd = S[f1] - S[ha]
        Rh = frame(out, fwd) @ frame(hd, side).T
        # share the twist along the forearm
        Ru = rot_between(S[fa] - S[ua], out)
        Rf0 = rot_between(S[ha] - S[fa], out)
        tw = Rh @ Rf0.T
        ang = np.arctan2(tw[2, 1], tw[1, 1])
        Rf = axis_rot([1, 0, 0], ang * 0.6) @ Rf0
        chain(ua, fa, Ru); chain(fa, ha, Rf); chain(ha, f1, Rh)
        chain(f1, f2, frame(out, fwd) @ frame(S[f2] - S[f1], side).T)
        R[f2] = frame(out, fwd) @ frame(sj(f'Bip01 {s} Finger22') - S[f2], side).T
        th, sh, ft, toe = [B[k + s] for k in ('th', 'sh', 'ft', 'toe')]
        for a, b in ((th, sh), (sh, ft)):
            v = S[b] - S[a]; chain(a, b, rot_between(v, np.array([0, v[1], v[2]])))
        v = S[toe] - S[ft]; chain(ft, toe, rot_between(v, np.array([0, v[1], v[2]])))
    return R, T


_RAW = {}
def raw(cache, name):
    if name not in _RAW:
        if len(_RAW) > 6: _RAW.clear()
        _RAW[name] = Raw(cache, name)
    return _RAW[name]


class Raw:
    def __init__(self, cache, name):
        d = np.load(f'{cache}/face/{name}.npz'); meta = json.loads(str(d['meta']))
        self.name, self.dir = name, f'{cache}/rb/{name}'
        self.female = 'Female' in name
        bones, par = meta['bones'], meta['par']
        self.mats = meta['mats']
        SJ = conv(d['J']); idx = {b: i for i, b in enumerate(bones)}
        sj = lambda n: SJ[idx[n]]
        W0 = d['W'].astype(np.float32)
        M = np.zeros((len(bones), NB), np.float32)
        for i, b in enumerate(bones):
            t, k = target(b), i
            while t is None:
                k = par[k]; t = target(bones[k]) if k >= 0 else 0
            M[i, t] = 1
        W = W0 @ M; W /= W.sum(1, keepdims=True) + 1e-9
        S = np.array([sj(src_name(b)) for b in BONES])
        R, T = tpose(S, sj)
        P = conv(d['P'].astype(float)); N = conv(d['N'].astype(float))
        P2 = np.zeros_like(P); N2 = np.zeros_like(N)
        for i in range(NB):
            w = W[:, i:i + 1]
            if w.max() == 0: continue
            P2 += w * ((P - S[i]) @ R[i].T + T[i]); N2 += w * (N @ R[i].T)
        self.P, self.N, self.W, self.J = P2, norm(N2), W, T
        self.UV = d['UV'].astype(float); self.M = d['M']
        self.S = d['S']; self.SI = d['SI']; self.keys = meta['keys']
        # index fingers, kept apart so that hands can point
        self.IDX = np.zeros((len(W0), 4), np.float32)
        for i, b in enumerate(bones):
            m = re.match(r'Bip01 ([LR]) Finger1(\d?)', b)
            if m: self.IDX[:, (0 if m[1] == 'L' else 2) + (1 if m[2] else 0)] += W0[:, i]
        self.sj = lambda n: SJ[idx['Bip01 ' + n]].copy()
        self.eye = sj('Bip01 LEye') if 'Bip01 LEye' in idx else T[5] + [0.03, 0.1, 0.09]
        self.kinds = []
        for m in self.mats:
            n = m['name'].lower()
            self.kinds.append('body' if 'body' in n else 'head' if 'head' in n else 'hair' if 'opacity' in n else 'extra')

    def part(self, kind):
        sel = np.isin(self.M, [i for i, k in enumerate(self.kinds) if k == kind])
        c = np.repeat(sel, 3)
        return self.P[c].copy(), self.N[c].copy(), self.UV[c].copy(), self.W[c].copy()

    def shapes(self, kind):
        sel = np.isin(self.M, [i for i, k in enumerate(self.kinds) if k == kind])
        si = self.SI[np.repeat(sel, 3)]
        out = np.zeros((len(si),) + self.S.shape[1:], np.float32); out[si >= 0] = self.S[si[si >= 0]]
        return conv(out)

    def index_fingers(self, kind='body'):
        sel = np.isin(self.M, [i for i, k in enumerate(self.kinds) if k == kind])
        return self.IDX[np.repeat(sel, 3)].copy()

    def image(self, kind, what='color', size=1024, which=None):
        key = (kind, what, size, which); c = self.__dict__.setdefault('_im', {})
        if key not in c: c[key] = self._image(kind, what, size, which)
        return c[key]

    def _image(self, kind, what='color', size=1024, which=None):
        for i, (m, k) in enumerate(zip(self.mats, self.kinds)):
            if k != kind or (which and which not in m['name']): continue
            stem = m['name']
            cands = sorted(glob.glob(f'{self.dir}/{stem}*_{what}*.tga'), key=len) or sorted(glob.glob(f'{self.dir}/*{stem.split("_", 1)[1]}*{what}*.tga'), key=len)
            if not cands: return None
            small = f'{cands[0][:-4]}_{size}.png'
            if os.path.exists(small): return Image.open(small).copy()
            im = Image.open(cands[0])
            im = im.convert('RGBA' if kind == 'hair' else 'RGB')
            im = im.resize((size, size), Image.LANCZOS)
            tmp = f'{small}.{os.getpid()}.png'; im.save(tmp, compress_level=1); os.replace(tmp, small)
            return im
        return None

    def extra(self, which):
        sel = np.isin(self.M, [i for i, m in enumerate(self.mats) if which in m['name']])
        c = np.repeat(sel, 3)
        return self.P[c].copy(), self.N[c].copy(), self.UV[c].copy(), self.W[c].copy()


def raster_smooth(UV, val, size=256):
    """Rasterise per-corner values (n*3 x c) into UV space with interpolation. Returns (image, mask)."""
    from geo import raster
    return raster(UV, val, size)
