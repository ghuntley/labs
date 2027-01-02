"""Load one dumped avatar into the reduced rig."""
import glob, os
import numpy as np
from PIL import Image
from rig import *


def find_dir(name):
    return glob.glob(os.path.join(SRC, 'Assets/Avatars/*', name))[0]


def tex(name, part, kind):
    d = os.path.join(find_dir(name), 'Textures')
    for pat in (f'*_{part}_{kind}.tga', f'*_{part}_{kind}_a.tga'):
        f = glob.glob(os.path.join(d, pat))
        if f: return Image.open(f[0])
    return None


def bone_map(b):
    if b in SRCN[:22]: return SRCN.index(b)
    if 'Finger' in b:
        s = b[0]
        return BI[('hand' if 'Finger0' in b else 'fingers') + s]
    return BI['head']


class Body:
    def __init__(self, name, rig=None):
        d = load(name)
        self.name = name
        self.sex = 'f' if 'Female' in name else 'm'
        self.rig = rig or Rig(self.sex)
        self.bones = [str(b) for b in d['bones']]
        self.pos = d['pos'].astype(float)
        self.tri = d['tri'].astype(int)
        self.uv = np.clip(d['uv'].astype(float), 0.002, 0.998)
        self.nrm = d['nrm'].astype(float)
        mats = [str(m) for m in d['mats']]
        kind = [0 if m.endswith('body') else 1 if m.endswith('head') else 2 if m.endswith('opacity') else 3 for m in mats]
        self.part = np.array(kind)[d['mat']]
        self.wi, self.ww = d['wi'], d['ww'].astype(float)
        self.ww /= np.maximum(self.ww.sum(1, keepdims=True), 1e-9)
        mp = np.array([bone_map(b) for b in self.bones])
        self.W = np.zeros((len(self.pos), NB))
        for k in range(self.wi.shape[1]):
            np.add.at(self.W, (np.arange(len(self.pos)), mp[self.wi[:, k]]), self.ww[:, k])
        self.src_dom = self.wi[np.arange(len(self.pos)), self.ww.argmax(1)]

    def src_weight(self, *keys):
        m = np.array([any(k in b for k in keys) for b in self.bones])
        return (self.ww * m[self.wi]).sum(1)

    def islands(self, sel):
        """Connected components of the selected triangles in UV space."""
        idx = np.nonzero(sel)[0]
        key = {}
        parent = list(range(len(idx)))
        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]; i = parent[i]
            return i
        q = np.round(self.uv[idx] * 4096).astype(int)
        for i, t in enumerate(idx):
            for c in range(3):
                k = (self.tri[t, c], q[i, c, 0], q[i, c, 1])
                j = key.setdefault(k, i)
                if j != i:
                    a, b = find(i), find(j)
                    if a != b: parent[a] = b
        roots = {}
        out = -np.ones(len(self.tri), int)
        for i, t in enumerate(idx):
            out[t] = roots.setdefault(find(i), len(roots))
        return out

    def curl(self, deg=(14, 18, 12)):
        """Relax the fingers of the rest mesh."""
        rig = self.rig
        X = {}
        for s in 'LR':
            f, a, n = rig.hand_frame(s)
            ax = norm(np.cross(f, n))
            for fi in range(1, 5):
                M = np.eye(4)
                extra = 1 + 0.12 * (fi - 1)
                for j, suf in enumerate(('', '1', '2')):
                    b = f'{s} Finger{fi}{suf}'
                    p = rig.p(b)
                    R = axis_angle(ax, np.radians(deg[j] * extra))
                    L = np.eye(4); L[:3, :3] = R; L[:3, 3] = p - R @ p
                    M = M @ L
                    X[self.bones.index(b)] = M
        mats = np.tile(np.eye(4), (len(self.bones), 1, 1))
        for i, M in X.items(): mats[i] = M
        V = np.einsum('vk,vkij->vij', self.ww, mats[self.wi])
        self.pos = np.einsum('vij,vj->vi', V[:, :3, :3], self.pos) + V[:, :3, 3]
        self.nrm = norm(np.einsum('tcij,tcj->tci', V[self.tri][:, :, :3, :3], self.nrm))


FACE = [('LEyeBlinkTop', 'REyeBlinkTop'), ('LEyeBlinkBottom', 'REyeBlinkBottom'), ('LMouthCorner', 'RMouthCorner'),
        ('LInnerEyebrow', 'RInnerEyebrow', 'MMiddleEyebrow'), ('LOuterEyebrow', 'ROuterEyebrow'),
        ('MJaw', 'MBottomLip', 'LMouthBottom', 'RMouthBottom', 'MTongue'), ('LCheek', 'RCheek', 'LCaninus', 'RCaninus'),
        ('MUpperLip', 'LUpperlip', 'RUpperlip')]


def face_weights(B):
    """Per-vertex weights of the facial controls, each scaled so that its strongest vertex is 1."""
    F = np.zeros((len(B.pos), 8))
    for c, names in enumerate(FACE):
        m = np.array([b in names for b in B.bones])
        w = (B.ww * m[B.wi]).sum(1)
        top = w.max()
        F[:, c] = np.clip(w / max(top, 0.3), 0, 1) if c != 5 else np.clip(w, 0, 1)
    return F
