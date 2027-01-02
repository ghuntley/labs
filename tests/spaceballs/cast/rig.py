# Fits Rocketbox avatars onto the shared 26-bone T-pose rig used by assets/anim.bin (reused from games/inception/assets).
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
        self.S = d['S']; self.keys = meta['keys']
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
        return conv(self.S[np.repeat(sel, 3)].astype(np.float32))

    def image(self, kind, what='color', size=1024, which=None):
        for i, (m, k) in enumerate(zip(self.mats, self.kinds)):
            if k != kind or (which and which not in m['name']): continue
            stem = m['name']
            cands = sorted(glob.glob(f'{self.dir}/{stem}*_{what}*.tga'), key=len) or sorted(glob.glob(f'{self.dir}/*{stem.split("_", 1)[1]}*{what}*.tga'), key=len)
            if not cands: return None
            im = Image.open(cands[0])
            im = im.convert('RGBA' if kind == 'hair' else 'RGB')
            return im.resize((size, size), Image.LANCZOS)
        return None

    def extra(self, which):
        sel = np.isin(self.M, [i for i, m in enumerate(self.mats) if which in m['name']])
        c = np.repeat(sel, 3)
        return self.P[c].copy(), self.N[c].copy(), self.UV[c].copy(), self.W[c].copy()


def raster_smooth(UV, val, size=256):
    """Rasterise per-corner values (n*3 x c) into UV space with interpolation. Returns (image, mask)."""
    c = val.shape[1]
    out = np.zeros((size, size, c), np.float32); mask = np.zeros((size, size), bool)
    T = (np.stack([UV[:, 0], 1 - UV[:, 1]], 1) * size - .5).reshape(-1, 3, 2); V = val.reshape(-1, 3, c)
    for t, v in zip(T, V):
        x0, y0 = np.maximum(np.floor(t.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int), size - 1)
        if x1 < x0 or y1 < y0: continue
        (ax, ay), (bx, by), (cx, cy) = t
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9: continue
        yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / det
        w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / det
        w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if not m.any(): continue
        out[yy[m], xx[m]] = w0[m, None] * v[0] + w1[m, None] * v[1] + w2[m, None] * v[2]
        mask[yy[m], xx[m]] = True
    return out, mask
