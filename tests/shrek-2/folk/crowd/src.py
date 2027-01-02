"""Reads built folk parts and maps them onto the crowd skeleton."""
import os, sys, json, math, subprocess, tempfile, re
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

CDIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(CDIR, '..', 'lib'))
from kit import *  # noqa
from surf import CLS, dilate, save_img

CW = os.path.join(WORK, 'crowd'); SRC = os.path.join(CW, 'src'); EXTRA = os.path.join(CW, 'extra')
os.makedirs(SRC, exist_ok=True); os.makedirs(EXTRA, exist_ok=True)
ASSETS = os.path.join(GAME, 'assets/folk')

# The crowd skeleton. Order matters: parents first. Mirrored in games/shrek-2/folk/crowd/rig.js.
BONES = ['hips', 'spine', 'chest', 'upperchest', 'neck', 'head', 'jaw',
         'clavicle_l', 'upperarm_l', 'forearm_l', 'hand_l', 'grip_l',
         'clavicle_r', 'upperarm_r', 'forearm_r', 'hand_r', 'grip_r',
         'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r',
         'skirt_l', 'skirt_r', 'prop_r', 'prop_l', 'sway']
BI = {n: i for i, n in enumerate(BONES)}
NB = len(BONES)
SLOTS = ['skin', 'hair', 'a', 'b', 'c']
SI = {n: i + 1 for i, n in enumerate(SLOTS)}


def read_manifest(path):
    out = {'BASES': {}, 'PARTS': {}}; cur = None
    if os.path.exists(path):
        for ln in open(path):
            ln = ln.strip()
            if ln.startswith('export const '): cur = ln.split()[2]; continue
            if cur and ln.startswith('"'):
                k, v = ln.rstrip(',').split('":', 1); out[cur][k[1:]] = json.loads(v)
    return out


MAN = read_manifest(os.path.join(GAME, 'folk/looks.js'))
for f in os.listdir(EXTRA):
    if f.endswith('.json'):
        d = json.load(open(os.path.join(EXTRA, f)))
        if f.startswith('base.'): MAN['BASES'][f[5:-5]] = d
        else: MAN['PARTS'].update(d)
BASES, PARTS = MAN['BASES'], MAN['PARTS']


def src_dir(pack): return EXTRA if os.path.exists(os.path.join(EXTRA, pack + '.glb')) else ASSETS


def ensure(packs):
    need = []
    for p in sorted(set(packs)):
        d = src_dir(p); j = os.path.join(SRC, p + '.json')
        if not os.path.exists(j) or os.path.getmtime(j) < os.path.getmtime(os.path.join(d, p + '.glb')): need.append(f'{d}:{p}')
    if need: subprocess.check_call(['node', os.path.join(CDIR, 'dump.mjs'), SRC, *need])


class Pack:
    cache = {}

    @classmethod
    def get(cls, name):
        if name not in cls.cache: cls.cache[name] = Pack(name)
        return cls.cache[name]

    def __init__(self, name):
        ensure([name])
        self.name = name; self.M = json.load(open(os.path.join(SRC, name + '.json'))); self.B = open(os.path.join(SRC, name + '.bin'), 'rb').read()
        d = self.M['dir']; img = lambda s: np.asarray(Image.open(os.path.join(d, f'{name}_{s}.webp')).convert('RGB'), np.float32) / 255
        self.C = img('c'); self.S = img('s')
        self.K = img('m') if self.M.get('mask') else np.zeros((4, 4, 3), np.float32)
        self.dyes = [None] + [(SI.get(s, 0), lin(ref), mode) for s, ref, mode in self.M.get('dyes', [])]

    def arr(self, r, c=1):
        a = np.frombuffer(self.B, r['t'], r['n'], r['o'])
        return a.reshape(-1, c) if c > 1 else a


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip(uv[:, 0] * w - 0.5, 0, w - 1); y = np.clip(uv[:, 1] * h - 0.5, 0, h - 1)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); x1 = np.minimum(x0 + 1, w - 1); y1 = np.minimum(y0 + 1, h - 1)
    fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return (img[y0, x0] * (1 - fx) + img[y0, x1] * fx) * (1 - fy) + (img[y1, x0] * (1 - fx) + img[y1, x1] * fx) * fy


class Rig:
    def __init__(self, base):
        B = BASES[base]; self.base = base; self.H = B['height']; self.body = B['body']
        self.pos = {b[0]: np.array(b[2:], float) for b in B['bones']}; self.parent = {b[0]: b[1] for b in B['bones']}
        self.helpers = dict(B['helpers']); self.sockets = B['sockets']
        self.k = self.H / 1.78


def rot_axis(ax, a):
    ax = norm(np.asarray(ax, float)); x, y, z = ax; c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def components(v, f, tol=2e-4):
    """Labels of connected pieces per face, welding split vertices."""
    _, inv = np.unique(np.round(v / tol).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    F = inv[f]; n = inv.max() + 1
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]])
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    _, fl = np.unique(lab[F[:, 0]], return_inverse=True)
    return fl.ravel(), inv


# ------------------------------------------------------------------ simplifier
_simp = None


def simplify(jobs):
    """jobs: list of dict(v, f, target, err, flags, attr, w, lock, sloppy, fallback). Returns index arrays."""
    global _simp
    if not jobs: return []
    if _simp is None: _simp = subprocess.Popen(['node', os.path.join(CDIR, 'simp.mjs')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    fi, fo = os.path.join(CW, f's{os.getpid()}.in'), os.path.join(CW, f's{os.getpid()}.out')
    meta = []
    with open(fi, 'wb') as fh:
        for j in jobs:
            v = f32(j['v']); f = np.ascontiguousarray(j['f'], np.uint32).ravel()
            m = dict(nv=len(v), ni=len(f), target=int(j['target']), err=j.get('err', 1.0), flags=j.get('flags', []))
            fh.write(v.tobytes()); fh.write(f.tobytes())
            if j.get('attr') is not None:
                a = f32(j['attr']).reshape(len(v), -1); m['na'] = a.shape[1]; m['w'] = list(j['w']); fh.write(a.tobytes())
            if j.get('lock') is not None:
                l = np.asarray(j['lock'], np.uint8).tobytes(); fh.write(l + b'\0' * ((4 - len(l) % 4) % 4)); m['lock'] = 1
            if j.get('sloppy'): m['sloppy'] = 1
            if j.get('fallback'): m['fallback'] = j['fallback']
            meta.append(m)
    _simp.stdin.write(json.dumps(dict(file=fi, out=fo, jobs=meta)) + '\n'); _simp.stdin.flush()
    counts = json.loads(_simp.stdout.readline())
    data = np.fromfile(fo, np.uint32).astype(np.int64); out = []; o = 0
    for c in counts: out.append(data[o:o + c].reshape(-1, 3)); o += c
    return out
