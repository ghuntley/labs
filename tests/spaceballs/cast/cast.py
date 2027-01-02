# Builds the cast: Rocketbox avatars refitted to the shared rig, recoloured and dressed, and creatures sculpted
# outright. Garments are grown from the body or draped around it; faces carry visemes and expressions mixed
# from the avatars' own shape keys. garb.py adds the wardrobe of this film; leads.py, folk.py and beasts.py dress the cast.
import sys, os, math, contextlib
import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from rig import *
from pack import Pack, GAME
import geo

# Atlas: head top left, body top right, hair and garments below.
AW, AH = 2048, 1536
HS, BS = 1024, 1024
REG0 = {'head': (0, 0, HS, HS), 'body': (1024, 0, BS, BS), 'hair': (0, 1024, 512, 512), 'g0': (512, 1024, 512, 512), 'g1': (1024, 1024, 512, 512)}
for i in range(16): REG0[f's{i}'] = (1536 + (i % 4) * 128, 1024 + (i // 4) * 128, 128, 128)
REG0['extra'] = (0, 1024, 512, 512)  # only for figures without hair
REG = dict(REG0)

# Surface classes understood by js/cast/body.js: id, roughness, gloss.
# 'dyed' and 'collar' are skin at the neck that cloth may cover: the gloss channel holds how much, and roughness holds the skin's gloss.
MAT = {'plain': (0, .6, .4), 'cloth': (1, .88, .3), 'leather': (2, .5, .5), 'fur': (3, .95, .3), 'metal': (4, .34, .5),
       'silk': (5, .55, .45), 'skin': (6, .52, .5), 'hair': (7, .7, .3), 'eye': (8, .12, 1), 'cord': (9, .85, .3), 'glass': (10, .1, 1), 'dyed': (11, .88, .3), 'collar': (12, .88, .3),
       'lacquer': (13, .16, .8),   # polished shells: helmets and armour
       'vinyl': (14, .3, .7),      # shiny plastic tunics
       'lamp': (15, .3, .5),       # light driven by the first lamp channel
       'lamp2': (16, .3, .5),      # light driven by the second
       'velvet': (17, .8, .3),
       'sparkle': (18, .4, .6),    # sequins and lame
       'wet': (19, .22, .8),       # cheese, slime, tongues
       'glow': (20, .4, .5),       # steady light in its own colour
       'screen': (21, .2, .5),     # a display drawn in the shader
       'flesh': (22, .45, .5),     # thick translucent skin
       'rubber': (23, .55, .4),
       'mouth': (24, .4, .5),      # glows with speech
       'gold': (25, .24, .6),      # polished metal
       'lame': (26, .45, .6)}      # crinkled metallic cloth full of glitter
TORSO = ('hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR')
ARMS = ('uaL', 'faL', 'uaR', 'faR')
LEGS = ('thL', 'shL', 'thR', 'shR')
FEET = ('ftL', 'toeL', 'ftR', 'toeR')
HANDS = ('handL', 'fingL', 'fing2L', 'handR', 'fingR', 'fing2R')

PAIRS = {'BrowDown': (1, 2), 'BrowOuterUp': (4, 5), 'CheekSquint': (7, 8), 'EyeBlink': (9, 10), 'EyeWide': (21, 22), 'EyeSquint': (19, 20),
         'MouthFrown': (30, 31), 'MouthPress': (36, 37), 'MouthSmile': (44, 45), 'MouthUpperUp': (48, 49), 'NoseSneer': (50, 51),
         'MouthStretch': (46, 47), 'MouthLowerDown': (34, 35), 'MouthDimple': (28, 29), 'EyeLookIn': (13, 14)}


def both(k, w):
    a, b = PAIRS[k]; return [(f'AK_{a:02}_{k}Left', w), (f'AK_{b:02}_{k}Right', w)]


# The shapes each face ships with. The authored expressions are slight, so they are pushed for comedy.
SHAPES = {
    'aa': [('AA_VI_10_aa', 1.1)],
    'oo': [('AA_VI_13_O', 1.1), ('AK_32_MouthFunnel', .6)],
    'ee': [('AA_VI_11_E', 1.5), ('HB_07_MouthSmile', .6)],
    'ff': [('AA_VI_02_FF', 1.1)],
    'mm': [('AA_VI_01_PP', 1.3), ('AK_40_MouthRollLower', .3)],
    'ch': [('AA_VI_06_CH', .8), ('AA_VI_07_SS', .8), ('AK_32_MouthFunnel', .3)],
    'blink': both('EyeBlink', 1),
    'smile': both('MouthSmile', 2.2) + [('HB_07_MouthSmile', 1.2)] + both('CheekSquint', 1.0) + both('EyeSquint', 1.2),
    'smirk': [('AK_44_MouthSmileLeft', 3.0), ('AK_45_MouthSmileRight', .3), ('AK_28_MouthDimpleLeft', 1.2), ('AK_07_CheekSquintLeft', .9), ('AK_04_BrowOuterUpLeft', 2.0), ('AK_02_BrowDownRight', 1.4)],
    'frown': both('BrowDown', 2.2) + [('AU_04_BrowLowerer', .35)] + both('NoseSneer', .7) + both('EyeSquint', 1.) + [('AU_15_LipCornerDepressor', 1.5)] + both('MouthPress', .4),
    'sad': [('AK_03_BrowInnerUp', 1.1), ('AU_15_LipCornerDepressor', 1.8), ('AU_41_LidDroop', .8), ('AK_42_MouthShrugLower', .3)],
    'wide': both('EyeWide', 2.2) + [('AU_05_UpperLidRaiser', 1.6), ('AU_02_OuterBrowRaiser', 1.2), ('AK_03_BrowInnerUp', .6)],
    'sneer': both('NoseSneer', 1.6) + both('MouthUpperUp', 1.3) + both('BrowDown', 1.2) + both('EyeSquint', 1.) + [('AU_09_NoseWrinkler', .8)],
    'gaze': [('AU_61_EyesTurnLeft', .6)],
    'look': [('AU_63_EyesUp', 1.6)],
    'brow': [('AU_02_OuterBrowRaiser', 1.4), ('AU_01_InnerBrowRaiser', .7)],
    'squint': both('EyeSquint', 2.) + both('CheekSquint', .8) + both('EyeBlink', .35),
    'grin': [('HB_07_MouthSmile', 1.3), ('AU_25_LipsPart', 1.2), ('AU_16_LowerLipDepressor', .25)] + both('MouthUpperUp', 1.1) + both('MouthStretch', 1.4),
    'pout': [('AU_18_LipPuckerer', 1.0), ('AK_38_MouthPucker', 1.5), ('AK_32_MouthFunnel', .5)],
    'jaw': [('AU_27_MouthStretch', 1.4)],
    'puff': [('AK_06_CheekPuff', 2.2), ('HB_06_MouthInflated', .6)],
}
# Hand-made pushes on top, in millimetres at landmarks: (landmark, radius, dx outward, dy, dz). 'L' prefix = left side only.
PUSH = {
    'smile': [('corner', .022, 3, 5, -2), ('cheek', .025, 1, 3, 1.5)],
    'smirk': [('Lcorner', .022, 3, 6, -2), ('Louter', .025, 0, 4, 0)],
    'frown': [('inner', .018, -2.5, -4, 1.5), ('corner', .02, 0, -3, 0)],
    'sad': [('inner', .018, -1, 4, 0), ('outer', .02, 0, -2.5, 0), ('corner', .02, 0, -4, 0)],
    'wide': [('inner', .02, 0, 3, 0), ('outer', .022, 0, 4, 0)],
    'brow': [('inner', .02, 0, 2, 0), ('outer', .022, 0, 3, 0)],
    'sneer': [('wing', .014, 1, 3, 0), ('upper', .014, 0, 2.5, 0)],
    'grin': [('corner', .022, 5, 3, -3)],
    'ee': [('corner', .02, 3, 1, -1.5)],
    'oo': [('corner', .02, -5, 0, 3)],
    'pout': [('corner', .022, -7, 0, 5), ('lips', .02, 0, 0, 4)],
    'puff': [('jowl', .03, 7, 0, 5)],
}
CROSS = [('AK_13_EyeLookInLeft', 1.6), ('AK_14_EyeLookInRight', 1.6)]
SYM = ('smile', 'frown', 'sad', 'wide', 'sneer', 'brow', 'squint', 'grin', 'pout', 'jaw', 'puff', 'aa', 'oo', 'ee', 'ff', 'mm', 'ch')


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def arr(im): return np.asarray(im, np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wsum(W, bones): return sum(W[..., B[b]] for b in bones)
def chroma(q): return q / (q.sum(-1, keepdims=True) + 1e-3)


def noise(n, scale, seed=0, m=None):
    r = np.random.default_rng(seed).standard_normal((n, m or n))
    r = ndimage.gaussian_filter(r, scale, mode='wrap'); return (r / (r.std() + 1e-9)).astype(np.float32)


def up(a, n):
    if a.shape[0] == n: return a
    if a.ndim == 3: return np.stack([up(a[..., i], n) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((n, n), Image.BILINEAR))


def fill(a, m):
    ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return a[ind[0], ind[1]]


def remap(uv, reg, pad=0.0):
    x, y, w, h = REG[reg]
    u = pad + np.clip(uv[:, 0], 0, 1) * (1 - 2 * pad); v = pad + np.clip(uv[:, 1], 0, 1) * (1 - 2 * pad)
    return np.stack([(x + u * w) / AW, 1 - (y + (1 - v) * h) / AH], 1)


def weld(P):
    _, idx, inv = np.unique(np.round(P * 2000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return idx, inv.ravel()


def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return norm(N)


def adjacency(n, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]) if F.shape[1] == 3 else F
    e = np.concatenate([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    A.data[:] = 1
    return A


def relax(V, A, it=5, k=.5, fixed=None):
    deg = np.asarray(A.sum(1)).ravel() + 1e-9
    for _ in range(it):
        step = ((A @ V) / deg[:, None] - V) * k
        if fixed is not None: step[fixed] = 0
        V = V + step
    return V


def islands(UV):
    """Label of the UV island each triangle belongs to; 0 is the largest."""
    _, inv = np.unique(np.round(UV * 4000).astype(int), axis=0, return_inverse=True); F = inv.reshape(-1, 3)
    _, lab = connected_components(adjacency(F.max() + 1, F), directed=False); L = lab[F[:, 0]]
    rank = np.empty(L.max() + 1, int); rank[np.argsort(-np.bincount(L))] = np.arange(L.max() + 1)
    return rank[L]


# Bones beyond the shared 26, for the figure being built.
XB = {}
def nbones(): return NB + len(XB)
def bidx(b): return B[b] if b in B else XB[b]


def onehot(b):
    w = np.zeros(NB if b in B else nbones()); w[bidx(b)] = 1; return w


def mixw(**k):
    w = np.zeros(NB if all(b in B for b in k) else nbones())
    for b, v in k.items(): w[bidx(b)] = v
    return w


def widen(W, n):
    W = np.asarray(W, float)
    return W if W.shape[-1] >= n else np.concatenate([W, np.zeros(W.shape[:-1] + (n - W.shape[-1],))], -1)


def spline(pts, n):
    """Catmull-Rom through control points."""
    p = np.asarray(pts, float); p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    out = []
    for t in np.linspace(0, len(p) - 3, n):
        i = min(int(t), len(p) - 4); u = t - i; a, b, c, d = p[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def grid_normals(G, closed):
    du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0)
    if closed:
        du = np.roll(G, -1, 1) - np.roll(G, 1, 1); du[:, 0] = du[:, -1] = G[:, 1] - G[:, -2]
    N = np.cross(du, dv)
    bad = np.linalg.norm(N, axis=-1) < 1e-12
    # collapsed rows at the poles look along the mean of their neighbours
    if bad[0].all(): N[0] = norm(N[1]).mean(0)
    if bad[-1].all(): N[-1] = norm(N[-2]).mean(0)
    return norm(N)


def neck_seam(P, UV, W, body, cz):
    """The loop where a head meets its body, ordered by angle around the neck."""
    c = np.repeat(islands(UV) == 0, 3)
    idx, inv = weld(P[c]); V, VW = P[c][idx], W[c][idx]; F = inv.reshape(-1, 3)
    E, n = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True)
    b = np.unique(E[n == 1]); b = b[cKDTree(body).query(V[b])[0] < .004]
    a = np.arctan2(V[b, 0], V[b, 2] - cz); o = np.argsort(a)
    return a[o], V[b][o], VW[b][o]


def around(a, A, X):
    """Interpolate rows of X over the loop of angles A."""
    return np.stack([np.interp(a, A, x, period=2 * math.pi) for x in X.T], 1)


def occlusion(P, N, cell=.025):
    """Cheap ambient occlusion per point from a blurred occupancy grid of the whole figure."""
    lo = P.min(0) - .3; dim = np.ceil((P.max(0) + .3 - lo) / cell).astype(int)
    T = P.reshape(-1, 3, 3)
    S = np.concatenate([T.mean(1), P] + [T[:, i] * .6 + T[:, (i + 1) % 3] * .2 + T[:, (i + 2) % 3] * .2 for i in range(3)])
    g = np.zeros(dim, np.float32); q = ((S - lo) / cell).astype(int); g[q[:, 0], q[:, 1], q[:, 2]] = 1
    near, far = ndimage.gaussian_filter(g, 1.5), ndimage.gaussian_filter(g, 4)
    at = lambda f, d: ndimage.map_coordinates(f, ((P + N * d - lo) / cell).T, order=1)
    return np.clip(1.08 - at(near, .06) * 1.5 - at(far, .14) * 2.0, .4, 1)


def _damask(x, y, n2, n3, sd):
    u, v = (x * 8) % 1 - .5, (y * 6 + (np.floor(x * 8) % 2) * .5) % 1 - .5
    r = np.hypot(u, v * .8); a = np.arctan2(v, u)
    q = sstep(.02, -.02, r - (.28 + .08 * np.cos(a * 6))) - sstep(.02, -.02, r - .14) * .8
    q = np.maximum(q, sstep(.03, .01, np.abs(np.abs(u) + np.abs(v) - .5)) * .7)
    return np.clip(q + sstep(.06, .04, r), 0, 1)


def _filigree(x, y, n2, n3, sd):
    u, v = x * 10, y * 8
    q = np.sin(u * 3 + 2 * np.sin(v * 2.3)) * np.sin(v * 3 + 2 * np.sin(u * 2.1))
    return sstep(.55, .7, q) + sstep(.08, .03, np.abs(q + .2)) * .6


def _ermine(x, y, n2, n3, sd):
    u, v = (x * 9 + (np.floor(y * 6) % 2) * .5) % 1 - .5, (y * 6) % 1 - .5
    return sstep(.02, -.02, np.maximum(np.abs(u) - (.02 + .1 * sstep(-.25, .25, v)), np.abs(v) - .25))


def _check(x, y, n2, n3, sd): return ((np.floor(x * 16) + np.floor(y * 16)) % 2).astype(float)
def _stripes(x, y, n2, n3, sd): return sstep(.3, .25, np.abs((x * 12) % 1 - .5))
def _hoops(x, y, n2, n3, sd): return sstep(.3, .25, np.abs((y * 10) % 1 - .5))
def _dots(x, y, n2, n3, sd): return sstep(.25, .2, np.hypot((x * 14 + (np.floor(y * 14) % 2) * .5) % 1 - .5, (y * 14) % 1 - .5))
def _plaid(x, y, n2, n3, sd): return np.clip(sstep(.2, .18, np.abs((x * 8) % 1 - .5)) * .5 + sstep(.2, .18, np.abs((y * 8) % 1 - .5)) * .5, 0, 1)
def _floral(x, y, n2, n3, sd):
    u, v = (x * 7 + (np.floor(y * 7) % 2) * .5) % 1 - .5, (y * 7) % 1 - .5
    return sstep(.02, -.02, np.hypot(u, v) - (.2 + .1 * np.cos(np.arctan2(v, u) * 5)))
def _mottle(x, y, n2, n3, sd): return sstep(-.3, .8, n2 + n3 * .5)
def _fade(x, y, n2, n3, sd): return sstep(.2, .9, y + n2 * .08)
PAT2 = dict(damask=_damask, filigree=_filigree, ermine=_ermine, check=_check, stripes=_stripes, hoops=_hoops, dots=_dots, plaid=_plaid, floral=_floral, mottle=_mottle, fade=_fade)


class Fig:
    keep_hair = False
    def __init__(self, cache, body, head=None):
        self.raw = r = raw(cache, body)
        self.hraw = h = raw(cache, head) if head and head != body else r
        self.J = r.J.copy()
        self.hy, self.nk = self.J[0, 1], self.J[4, 1]
        self._blank()
        self.female = r.female
        self.bP, self.bN, self.bUV, self.bW = r.part('body')
        self.bI = r.index_fingers()
        self.bimg = arr(r.image('body', size=BS)).copy()
        self.bn = self._img(r, 'body', 'normal', BS, .5)
        self.bspec = lum(self._img(r, 'body', 'specular', BS, .1))
        self.dye = np.zeros((BS, BS), np.float32)
        self.bmat, self.lmat, self.fmat, self.glove = 'cloth', 'cloth', 'leather', None
        self.boot_h = 0; self.nohead = False; self.hooded = False; self.layers = []
        self.keep = np.ones(len(self.bP) // 3, bool)
        off = r.J[5] - h.J[5]
        self.hP, self.hN, self.hUV, self.hW = h.part('head'); self.hP = self.hP + off
        self.hkeep = np.ones(len(self.hP) // 3, bool)
        if h is not r: self.fit_neck(off)
        self.eye = h.eye + off
        self.lip = h.sj('MUpperLip') + off
        self.lm = {k: h.sj(k) + off for k in ('MJaw', 'MBottomLip', 'MTongue', 'LMouthCorner', 'RMouthCorner', 'LCheek', 'LInnerEyebrow', 'MMiddleEyebrow', 'LOuterEyebrow', 'MNose', 'MUpperLip', 'LMasseter', 'LEye')}
        self.lm['mouth'] = (self.lm['LMouthCorner'] + self.lm['RMouthCorner']) / 2 * [0, 1, 0] + [0, 0, self.lm['MBottomLip'][2]]
        self.lm['mouth'][1] = (self.lip[1] + self.lm['MBottomLip'][1]) / 2 - .002
        self.himg = arr(h.image('head', size=HS)).copy()
        self.hn = self._img(h, 'head', 'normal', HS, .5)
        self.hspec = lum(self._img(h, 'head', 'specular', HS, .1))
        self.hair = list(h.part('hair')); self.hair[0] = self.hair[0] + off
        hi = h.image('hair', size=512)
        self.hairimg = arr(hi).copy() if hi is not None and len(self.hair[0]) else None
        if self.hairimg is None: self.hair = None
        self.hS = self._shapes(h, 'head')
        self.hairS = self._shapes(h, 'hair') if self.hair else None
        self.seed = sum(map(ord, body + (head or '')))
        self.regions(); self.face_maps()
        # leave borrowed necklaces behind
        if h.name == 'Female_Adult_02': self.hkeep &= ~((self.hisle == 3) & (self.hP.reshape(-1, 3, 3)[..., 2].mean(1) > self.eye[2] - .1))
        if r.name == 'Female_Adult_09':
            isl = islands(self.bUV); uv = self.bUV.reshape(-1, 3, 2).mean(1)
            L = self.orig[np.clip(((1 - uv[:, 1]) * BS).astype(int), 0, BS - 1), np.clip((uv[:, 0] * BS).astype(int), 0, BS - 1)]
            for i in np.unique(isl):
                m = isl == i; q = self.tP[m]
                if q[:, 1].min() > self.nk - .05 and np.abs(q[:, 0]).max() < .08 and L[m].mean() < .25: self.keep &= ~m

    def fit_neck(self, off):
        """Draw the base of a borrowed head out to where the body's own head met it, so no gap opens at the throat."""
        cz = self.J[4, 2] + .015
        P, _, UV, W = self.raw.part('head'); A, S, SW = neck_seam(P, UV, W, self.bP, cz)
        Q, _, _, QW = self.hraw.part('head'); a, T, _ = neck_seam(Q + off, self.hUV, QW, self.hraw.part('body')[0] + off, cz)
        if len(A) < 8 or len(a) < 8: return
        to = around(a, A, S); D = to - T
        if np.abs(D).max() < .002: return
        # a hair past the seam, tucked under the body, closes the slivers between unlike loops
        out = norm((to - [0, 0, cz]) * [1, 0, 1]); D = D + out * .003 - [0, .004, 0]
        ang = np.arctan2(self.hP[:, 0], self.hP[:, 2] - cz)
        base = around(ang, a, T); d = around(ang, a, D)
        reach = np.maximum(.07, np.linalg.norm(d, axis=1) * 1.8)
        up_ = self.hP[:, 1] - base[:, 1]
        k = sstep(1, 0, up_ / reach) * np.maximum(sstep(.9, .4, self.hW[:, 5]), sstep(.03, 0, up_)) * np.repeat(islands(self.hUV) == 0, 3)
        on = cKDTree(T).query(self.hP)[0] < .001; k[on] = 1
        self.hP = self.hP + d * k[:, None]
        self.hW = (self.hW * (1 - k[:, None]) + around(ang, A, SW) * k[:, None]).astype(self.hW.dtype)

    def _img(self, r, kind, what, n, d):
        im = r.image(kind, what, n)
        return arr(im).copy() if im is not None else np.full((n, n, 3), d, np.float32)

    def _blank(self):
        REG.clear(); REG.update(REG0); XB.clear()
        self.parts = []
        self.col = np.zeros((AH, AW, 4), np.float32); self.col[..., 3] = 1
        self.nrm = np.zeros((AH, AW, 2), np.float32) + .5
        self.gloss = np.full((AH, AW), .4, np.float32); self.dyeA = np.zeros((AH, AW), np.float32)
        self.sw = self.gsw = 0; self.kind = {}; self.swcache = {}
        self.bigs = ['g0', 'g1']; self.smalls = [f's{i}' for i in range(16)]
        self.xb = []; self.meta = {}; self.sock = {}; self.shapes = list(SHAPES); self.bindto = None; self.tag = {}
        self.prop = None; self.furcoat = None; self.quads = []

    def _shapes(self, h, kind, extra=None):
        S = h.shapes(kind)
        mix = lambda m: sum(S[:, h.keys.index(k)] * w for k, w in m)
        out = np.stack([mix(m) for m in SHAPES.values()], 1)
        if kind == 'head':  # the authored left and right halves differ; even them out
            P = h.part('head')[0]
            idx, inv = weld(P); V = P[idx]
            d, j = cKDTree(V).query(V * [-1, 1, 1])
            ok = d < .004
            U = out[idx]
            M = U[j] * [-1, 1, 1]
            for i, n in enumerate(SHAPES):
                if n in SYM: U[ok, i] = (U[ok, i] + M[ok, i]) / 2
            names = list(SHAPES); e = h.eye
            L = {'corner': h.sj('LMouthCorner'), 'cheek': h.sj('LCheek'), 'inner': h.sj('LInnerEyebrow') + [-.006, .004, 0], 'outer': h.sj('LOuterEyebrow') + [0, .006, 0],
                 'wing': h.sj('MNose') + [.016, -.008, -.012], 'upper': h.sj('LUpperlip'), 'lips': (h.sj('MUpperLip') + h.sj('MBottomLip')) / 2, 'jowl': h.sj('LCaninus') + [.014, -.012, -.012]}
            for n, pushes in PUSH.items():
                for lm, r, dx, dy, dz in pushes:
                    one = lm[0] == 'L'; c = L[lm[1:] if one else lm]
                    for sg in ((1,) if one or lm == 'lips' else (1, -1)):
                        q = c * [sg, 1, 1]; w = np.exp(-((V - q) ** 2).sum(1) / (r * r))
                        U[:, names.index(n)] += w[:, None] * np.array([dx * sg, dy, dz]) / 1000
            out = U[inv].astype(np.float32)
        return out

    # ------------------------------------------------------------ texture regions
    def regions(self):
        self.tP = self.bP.reshape(-1, 3, 3).mean(1); self.tW = self.bW.reshape(-1, 3, NB).mean(1)
        c, cW = self.bP, self.bW
        legs = wsum(cW, LEGS); low = (c[:, 1] < .16 * self.hy / .9) * legs
        val = np.stack([legs - low, wsum(cW, FEET) + low, wsum(cW, HANDS), wsum(cW, ARMS), c[:, 0], c[:, 1], c[:, 2]], 1)
        a, m = raster_smooth(self.bUV, val, 512); a = up(fill(a, m), BS)
        self.legs, self.feet, self.hands, self.arms = [np.clip(a[..., i], 0, 1) for i in range(4)]
        self.x, self.y, self.z = [a[..., i] for i in range(4, 7)]
        # skin weights blend over the hips; clothes part along a line
        seam = sstep(self.hy + .07, self.hy + .06, self.y).astype(np.float32)
        self.legs = np.where(self.feet > .5, self.legs, seam * (1 - self.hands) * (1 - self.arms) * (1 - self.feet)).astype(np.float32)
        self.orig = lum(self.bimg).copy()
        self.ax = np.abs(self.x)
        self.torso = np.clip(1 - self.legs - self.feet - self.hands - self.arms, 0, 1)
        self.cz = np.median(self.bP[wsum(self.bW, TORSO) > .8][:, 2])
        self.skin = np.median(self.himg[330:400, 400:624].reshape(-1, 3), 0)
        mil = self.raw.name.startswith('Military')
        hm = self.hands > .8
        ref = np.median(self.bimg[hm], 0) if hm.any() and not mil else self.skin
        dist = np.linalg.norm(chroma(self.bimg) - chroma(ref), axis=-1)
        ratio = lum(self.bimg) / (lum(ref) + 1e-3)
        warm = self.bimg[..., 0] > self.bimg[..., 2] * 1.08
        zone = (self.arms > .3) | ((self.y > self.J[3, 1] - .05) & (self.ax < .13)) | ((self.legs > .5) & self.raw.female)
        sk = (dist < .04) & (ratio > .6) & (ratio < 1.45) & zone & warm
        self.under = np.zeros((BS, BS), bool)
        if self.raw.name in ('Female_Adult_07', 'Business_Female_04'):   # a pale top in the opening of a dark coat
            im = self.bimg; mid = (self.z > self.cz) & (self.ax < .09) & (self.y > self.J[3, 1] - .12) & (self.torso > .5)
            if self.raw.name == 'Female_Adult_07':
                top = mid & (im[..., 2] > im[..., 1] * 1.02) & (im[..., 0] > .3)
                self.under = ndimage.binary_dilation(ndimage.binary_fill_holes(ndimage.binary_closing(top | (sk & mid), iterations=8)), iterations=3) & mid
                sk = sk & ~(top & (self.y < self.nk - .13))
            else:
                lab, _ = ndimage.label(mid & (lum(im) > .3)); ids = np.unique(lab[mid & (self.ax < .01) & (lab > 0)])
                grown = ndimage.binary_propagation(np.isin(lab, ids), mask=mid & ((lum(im) > .3) | ((im[..., 0] > im[..., 2] * 1.25) & (lum(im) > .15))))
                self.under = ndimage.binary_dilation(ndimage.binary_fill_holes(ndimage.binary_closing(grown, iterations=4)), iterations=4)
        if self.raw.name in ('Male_Adult_07', 'Male_Adult_05', 'Male_Adult_03'): sk &= False   # brown and red shirts under jackets
        sk = ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_opening(sk, iterations=3), iterations=4)) & zone
        self.skinm = np.zeros((BS, BS), np.float32) if mil else np.maximum(ndimage.gaussian_filter(sk.astype(np.float32), 2), sstep(.4, .7, self.hands)).astype(np.float32)
        self.bgloss = np.clip(self.bspec / (np.percentile(self.bspec, 97) + .02), 0, 1) * .8

    def face_maps(self):
        """Where each texel of the head lies on the face, and which texels are hair."""
        e = self.eye * [0, 1, 1]
        # the eyes and the inside of the mouth sit in their own corner of the texture; other islands are hair
        isl = islands(self.hUV); T = self.hUV.reshape(-1, 3, 2)
        hi = np.zeros((isl.max() + 1, 2)); np.maximum.at(hi, isl, T.max(1))
        inner = (isl > 0) & (hi[isl, 0] < .34) & (hi[isl, 1] < .4)
        low = np.full(len(hi), 9.); np.minimum.at(low, isl, self.hP.reshape(-1, 3, 3)[..., 1].min(1) - e[1])
        inner &= low[isl] > -.15   # jewellery and hair share that corner
        eyeball = inner & (T.mean(1)[:, 0] > .205) & (T.mean(1)[:, 1] < .14)
        self.hisle = np.where(eyeball, 2, np.where(inner, 1, np.where(isl > 0, 3, 0)))
        a, m = raster_smooth(self.hUV, np.concatenate([self.hP - e, np.repeat(self.hisle, 3)[:, None]], 1), 512)
        a = up(fill(a, m), HS)
        self.fx, self.fy, self.fz = a[..., 0], a[..., 1], a[..., 2]
        self.inner = (a[..., 3] > .5) & (a[..., 3] < 2.5); self.eyeball = (a[..., 3] > 1.5) & (a[..., 3] < 2.5)
        loose = a[..., 3] > 2.5
        s = self.fscale = (self.eye[1] - self.lip[1]) / .067
        L = lum(self.himg); fl = lum(self.skin)
        d = np.linalg.norm(chroma(self.himg) - chroma(self.skin), axis=-1)
        sp = ndimage.gaussian_filter(self.hspec, 3); fs = np.median(sp[330:400, 400:624]) + 1e-3
        self.hgloss = np.clip(sp / (fs * 2.2), 0, 1)
        ax, fy, fz = np.abs(self.fx) / s, self.fy / s, self.fz / s
        # the face proper, the ears and the throat are never scalp hair
        front = sstep(-.075, -.045, fz) * sstep(.085, .06, ax) * sstep(.075, .05, fy)
        ears = sstep(.062, .075, ax) * sstep(.03, .01, fy) * sstep(-.07, -.05, fy) * sstep(-.14, -.12, fz) * sstep(-.05, -.07, fz)
        dark = sstep(.75, .5, L / fl); odd = sstep(.04, .09, d)
        unlike = np.maximum(dark, odd)
        dull = sstep(.75, .4, sp / fs)
        like = np.maximum(unlike, dull * .8)
        # above the hairline, which runs from the brow over the ears down to the nape
        line = np.interp(fz, [-.2, -.13, -.1, -.06, -.02, .03], [-.13, -.1, -.03, .0, .045, .065])
        scalp = sstep(-.01, .02, fy - line)
        hm = np.maximum(unlike * (1 - front) * sstep(-.06, -.01, fy - line), scalp * sstep(.25, .6, like + .3 * sstep(.01, .04, fy - line)))
        hm = np.maximum(hm, dark * front * sstep(.03, .045, fy))   # a fringe over the brow
        hm *= 1 - ears * (1 - sstep(.06, .12, d))
        # hair falling beside the face and down the back
        if self.hraw.female: hm = np.maximum(hm, np.maximum(sstep(.6, .4, L / fl), odd * dull) * np.maximum(sstep(.055, .07, ax), sstep(-.07, -.1, fz)))
        hm = np.maximum(hm, sstep(.55, .4, L / fl) * sstep(-.06, -.08, fz) * sstep(-.12, -.08, fy))
        hm = np.where(loose, 1, hm)
        hm = np.where(self.inner, 0, hm)
        self.hairm = ndimage.gaussian_filter(hm.astype(np.float32), 3)
        if self.hraw.name == 'Female_Adult_09': self.bare_neck()
        self.neckm = np.zeros((HS, HS), np.float32); self.neckdye = np.zeros((HS, HS), np.float32)
        self.eyes = np.exp(-(((ax - self.eye[0] / s) / .02) ** 2 + (fy / .011) ** 2)) * (fz > -.03)
        self.brows = np.exp(-(((ax - .033) / .024) ** 4 + ((fy - .02) / .008) ** 2)) * (fz > -.04)

    def bare_neck(self):
        """Wipe a necklace painted on the throat."""
        s = self.fscale; low = (self.fy / s < -.15) & ~self.inner & (np.abs(self.fx) < .1) & (self.fz / s > -.12)
        med = np.stack([ndimage.median_filter(self.himg[::4, ::4, i], 15) for i in range(3)], -1); med = up(med, HS)
        m = low & (np.abs(self.himg - med).max(-1) > .06)
        m = ndimage.gaussian_filter(ndimage.binary_dilation(m, iterations=5).astype(np.float32), 2)[..., None] * low[..., None]
        self.himg = (self.himg * (1 - m) + med * m).astype(np.float32); self.hairm = self.hairm * (1 - m[..., 0])
        self.hn[..., :2] = self.hn[..., :2] * (1 - m) + .5 * m

    @property
    def top(self): return np.clip(self.torso + self.arms, 0, 1)
    @property
    def all(self): return np.clip(self.top + self.legs, 0, 1)

    # ------------------------------------------------------------ painting
    def paint(self, mask, color, k=1.0, contrast=.8, flat=0.0, dye=0.0, keep_skin=True, gloss=None):
        m = (np.clip(mask, 0, 1) * ((1 - self.skinm) if keep_skin else 1)).astype(np.float32)
        L = lum(self.bimg); sel = m > .5
        if not sel.any(): return
        mean = np.median(L[sel]) + 1e-3
        if flat:  # suppress printed patterns and keep the broad shading
            Lb = ndimage.gaussian_filter(L, 8); fine = L - ndimage.gaussian_filter(L, 2)
            L = L * (1 - flat) + (Lb * .6 + mean * .4 + fine * .5) * flat
            f = (m * flat * .6)[..., None]; self.bn[..., :2] = self.bn[..., :2] * (1 - f) + .5 * f
        rel = 1 + (np.clip((np.maximum(L, 0) / mean) ** contrast, .3, 2.0) - 1) * .85
        new = hexc(color) * rel[..., None] + (rel[..., None] - 1) * .03   # very dark cloth keeps some structure
        w = (m * k)[..., None]
        self.bimg = self.bimg * (1 - w) + new * w
        self.dye = self.dye * (1 - m * k) + dye * m * k
        if gloss is not None: self.bgloss = self.bgloss * (1 - m * k) + gloss * (.6 + .8 * self.bgloss) * m * k
        if not keep_skin: self.skinm = self.skinm * (1 - m * k)

    def dress(self, top, legs, boots='#2a221c', gloves=None, dye=0, flat=.5, contrast=.7, cuff=None, boot_h=.2, kind='cloth', lkind='cloth', ldye=0):
        self.paint(self.top, top, contrast=contrast, flat=flat, dye=dye)
        self.paint(self.legs, legs, contrast=contrast, flat=flat, dye=ldye, keep_skin=False)
        self.bmat, self.lmat = kind, lkind
        if boots: self.boots(boots, boot_h)
        if cuff: self.paint(self.arms * sstep(self.J[B['handL'], 0] - .1, self.J[B['handL'], 0] - .09, self.ax), cuff, keep_skin=False)
        if gloves: self.paint(sstep(.3, .6, self.hands), gloves, contrast=.5, flat=.6, keep_skin=False); self.glove = 'leather'

    def boots(self, color='#2a221c', h=.14):
        self.paint(np.clip(self.feet + sstep(h + .01, h - .01, self.y) * self.legs, 0, 1), color, contrast=.6, flat=.5, keep_skin=False, gloss=.6)
        self.boot_h = h

    def cover(self, color, where=1, neck=True, **k):
        """Clothe bare skin on the body, such as forearms or a neckline, and on the chest below the neck."""
        m = ((self.skinm > .2) & (self.hands < .4)) * where
        m = ndimage.gaussian_filter(ndimage.binary_dilation(m > .5, iterations=4).astype(np.float32), 2) * (self.hands < .5)
        self.paint(m, color, contrast=.4, flat=.7, keep_skin=False, **k)
        if neck: self.neckline(color, dye=k.get('dye', 0))

    def neckline(self, color, y=0.0, drop=.025, dye=0, kind='cloth', fill=0.0):
        """Paint cloth over whatever of the head mesh lies below a neckline; `fill` carries it down over the chest."""
        edge = lambda yy, fr: sstep(.004, -.004, yy - (self.nk + y - drop * fr))
        self.layer(lambda x, yy, z, fr: edge(yy, fr), color, dye=dye, kind=kind, head_only=True)
        if fill: self.layer(lambda x, yy, z, fr: edge(yy, fr) * sstep(.09, .08, np.abs(x)) * (yy > self.nk - fill) * fr, color, dye=dye, kind=kind, shade=.3)

    def undershirt(self, color, y=-.02, drop=.03, kind='cloth'):
        """A top filling the opening of a coat, from a neckline down."""
        self.neckline(color, y, drop, kind=kind)
        m = ndimage.gaussian_filter(self.under.astype(np.float32), 1.5)
        self.layer(lambda x, yy, z, fr: m * sstep(.004, -.004, yy - (self.nk + y - drop)), color, kind=kind, shade=.2, whole=True, head=False)
        self.smooth_relief(m)

    def piece(self, where):
        """Texels of the separate pieces of the body mesh whose triangles all satisfy where(centres)."""
        isl = islands(self.bUV); ok = np.ones(isl.max() + 1, bool); np.logical_and.at(ok, isl, where(self.tP))
        a, m = raster_smooth(self.bUV, np.repeat(ok[isl], 3)[:, None].astype(np.float32), 512)
        return (up(fill(a[..., 0], m), BS) > .5).astype(np.float32)

    def smooth_relief(self, m, k=.85):
        """Cloth spans the hollows of the skin beneath it."""
        w = (ndimage.gaussian_filter(m.astype(np.float32), 4) * k)[..., None]; self.bn[..., :2] = self.bn[..., :2] * (1 - w) + .5 * w

    def layer(self, f, color, dye=0, kind=None, k=1.0, relief=0.0, shade=.5, gloss=None, head_only=False, arms=False, skin=True, whole=False, head=True):
        """Paint a shape given in body space, f(x, y, z, front) -> 0..1, across the body and the base of the neck.
        The folds of the cloth underneath show through; `relief` raises its edge."""
        c = hexc(color)
        if not head_only:
            m = np.clip(f(self.x, self.y, self.z, sstep(-.03, .03, self.z - self.cz)), 0, 1).astype(np.float32) * k
            m = m * (1 - sstep(.3, .6, self.hands)) * (1 if arms else 1 - sstep(.3, .6, self.arms)) * (1 if skin else 1 - self.skinm)
            m = m * sstep(self.hy - .12, self.hy - .08, self.y) * (1 - self.feet)
            if (m > .5).any():
                L = self.orig; rel = np.clip(L / (ndimage.gaussian_filter(L, 30) + .02), .6, 1.4)
                rel = 1 + (rel - 1) * shade
                self.bimg = self.bimg * (1 - m[..., None]) + (c * rel[..., None] + (rel[..., None] - 1) * .03) * m[..., None]
                self.dye = self.dye * (1 - m) + dye * m; self.skinm = self.skinm * (1 - m)
                if gloss is None and kind: gloss = MAT[kind][2]
                if gloss is not None: self.bgloss = self.bgloss * (1 - m) + gloss * m
                if kind and whole: self.layers.append((m > .5, kind))   # thin shapes keep the class beneath them
                if relief: self._raise(self.bn, m, relief)
        if not head: return
        e = self.eye
        x, y, z = self.fx, self.fy + e[1], self.fz + e[2]
        m = np.clip(f(x, y, z, sstep(-.05, .09, z - self.J[4, 2])), 0, 1).astype(np.float32) * k
        m = m * (1 - self.hairm) * ~self.inner * sstep(-.1, -.12, self.fy / self.fscale)
        if (m > .5).any():
            L = lum(self.himg); rel = 1 + (np.clip(L / (ndimage.gaussian_filter(L, 30) + .02), .7, 1.3) - 1) * .4
            self.himg = (self.himg * (1 - m[..., None]) + c * rel[..., None] * m[..., None]).astype(np.float32)
            self.neckm = np.maximum(self.neckm, m); self.neckdye = self.neckdye * (1 - m) + dye * m
            self.hn[..., :2] = self.hn[..., :2] * (1 - m[..., None] * .8) + .5 * m[..., None] * .8
            if relief: self._raise(self.hn, m, relief)

    def _raise(self, n, m, k):
        gy, gx = np.gradient(ndimage.gaussian_filter(m, 3))
        n[..., 0] -= gx * k * 1.5; n[..., 1] += gy * k * 1.5

    # shapes for layer()
    def band(self, y, h, color, **k):
        y = y * self.hy / .9
        self.layer(lambda x, yy, z, fr: sstep(h / 2 + .003, h / 2 - .003, np.abs(yy - y)), color, **{'relief': 1, **k})

    def stripe(self, w, color, y0=0, y1=9, x0=0, **k):
        self.layer(lambda x, yy, z, fr: sstep(w + .003, w - .003, np.abs(x - x0)) * fr * (yy > y0) * (yy < y1), color, **{'relief': .6, **k})

    def vee(self, depth, color, spread=.45, **k):
        """The shirt showing in the opening of a coat."""
        self.layer(lambda x, yy, z, fr: sstep(.004, -.004, np.abs(x) - (yy - (self.nk - depth)) * spread) * fr * sstep(.004, -.004, yy - (self.nk - .025 * fr)), color, **{'relief': -.8, **k})

    def strap(self, w, color, sg=1, **k):
        sh = self.J[B['uaL']]; a = np.array([sg * sh[0] * .65, sh[1] + .05]); b = np.array([-sg * .17, self.hy + .1])
        d = (b - a) / np.linalg.norm(b - a)
        self.layer(lambda x, yy, z, fr: sstep(w / 2 + .003, w / 2 - .003, np.abs((x - a[0]) * d[1] - (yy - a[1]) * d[0])), color, **{'relief': 1, **k})

    def buttons(self, color, y0, y1, n=6, x0=0, r=.008, **k):
        ys = np.linspace(y0, y1, n)
        self.layer(lambda x, yy, z, fr: sstep(r + .002, r - .002, np.min([np.hypot(x - x0, yy - y) for y in ys], 0)) * fr, color, **{'relief': 1.5, 'gloss': .8, **k})

    def vest(self, color, depth=.22, gap=.03, **k):
        sh = self.J[B['uaL'], 0]
        def f(x, y, z, fr):
            ax = np.abs(x); op = np.maximum(gap, (y - (self.nk - depth)) * .45)
            return sstep(op - .004, op + .004, ax) * fr + (1 - fr) * 1. - sstep(sh - .06, sh - .05, ax) * sstep(self.nk - .25, self.nk - .2, y) * 2 - (y < self.hy - .02)
        self.layer(f, color, **{'relief': 1, 'whole': True, **k})

    def face(self, skin=None, k=1.0, hair=None, grey=0.0, sat=1.0, ruddy=0.0, age=0.0, tired=0.0, pale=0.0, brows=None, eyes=None, throat=None):
        a = self.himg.copy(); s = self.fscale
        L = lum(a)[..., None]; fl = lum(self.skin)
        ax, fy, fz = np.abs(self.fx) / s, self.fy / s, self.fz / s
        front = sstep(-.06, -.03, fz)
        blob = lambda x, y, rx, ry: np.exp(-(((ax - x) / rx) ** 2 + ((fy - y) / ry) ** 2)) * front
        hm = self.hairm
        sk = ((1 - hm) * ~self.inner * (1 - np.clip(self.eyes, 0, 1) * .9))[..., None]
        if skin is not None or sat != 1:
            mul = 1 + ((hexc(skin) / (self.skin + 1e-3) if skin is not None else np.ones(3)) - 1) * k
            a2 = a * mul; l2 = lum(a2)[..., None]; a2 = l2 + (a2 - l2) * sat
            a = a * (1 - sk) + a2 * sk
            ref = np.median(self.bimg[self.hands > .8], 0) if (self.hands > .8).any() else self.skin
            bm = 1 + ((hexc(skin) / (ref + 1e-3) if skin is not None else np.ones(3)) - 1) * k
            b2 = self.bimg * bm; lb = lum(b2)[..., None]; b2 = lb + (b2 - lb) * sat
            self.bimg = self.bimg * (1 - self.skinm[..., None]) + b2 * self.skinm[..., None]
            self.skin = self.skin * mul
        if ruddy:
            c = blob(.045, -.035, .025, .022) + blob(0, -.035, .014, .016) * .8 + sstep(.07, .085, ax) * (np.abs(fy + .02) < .04) * .6
            a = a * (1 - ruddy * .3 * np.clip(c, 0, 1)[..., None] * np.array([0, .75, .8]) * sk)
        if tired: a = a * (1 - tired * .35 * blob(.032, -.02, .02, .01)[..., None] * np.array([.8, 1, .7]) * sk)
        if pale:
            l2 = lum(a)[..., None]; a = a + (l2 * 1.12 - a) * pale * blob(.032, -.022, .024, .012)[..., None] * sk
        if age:  # deepen the creases already in the skin, the folds beside the mouth and the hollows of the cheeks
            l2 = lum(a); det = np.clip(l2 - ndimage.gaussian_filter(l2, 8), -.08, .08)
            wob = noise(HS, 40, self.seed)
            lines = sstep(.8, 1, np.sin(fy * 520 + wob * 2.5) * .5 + .5) * blob(0, .048, .035, .014) * sstep(-.5, 1, noise(HS, 25, self.seed + 1))
            fold = np.exp(-((ax - (.02 + (-.035 - fy) * .4)) / .006) ** 2) * sstep(-.03, -.05, fy) * sstep(-.1, -.075, fy) * front
            hollow = blob(.05, -.06, .015, .02)
            a = a * (1 + (det * 1.8 - lines * .04 - fold * .1 - hollow * .08)[..., None] * age * sk)
            gy, gx = np.gradient(ndimage.gaussian_filter(lines * .5 + fold, 2.5) * age)
            self.hn[..., 0] -= gx * 4; self.hn[..., 1] += gy * 4
        if throat:
            c = (sstep(-.12, -.15, fy) * sstep(.6, 1.8, noise(HS, 30, 5)))[..., None] * sk * .3
            a = a * (1 - c) + hexc(throat) * (lum(a)[..., None] / fl) * c
        if brows:
            d = sstep(.85, .6, L[..., 0] / fl) * self.brows
            d = (np.maximum(d, ndimage.grey_dilation(d, size=(9, 5)) * .8 * self.brows) * .85)[..., None]
            a = a * (1 - d) + hexc(brows) * d
        if hair or grey:
            g = np.array([.5, .49, .48], np.float32); sel = hm > .6
            mean = np.median(L[..., 0][sel]) if sel.any() else .2
            c = hexc(hair) if hair else (np.median(a[sel], 0) if sel.any() else g)
            c = c * (1 - grey) + g * grey
            kk = 1 if hair else min(1, grey * 1.3)
            w = hm[..., None] * kk
            a = a * (1 - w) + c * np.clip((L / (mean + .01)) ** .7, .45, 1.7) * w
            if self.hairimg is not None:
                h = self.hairimg; hl = lum(h)[..., None]; op = h[..., 3] > .3
                hmean = np.median(hl[..., 0][op]) if op.any() else .2
                h[..., :3] = h[..., :3] * (1 - kk) + c * np.clip((hl / (hmean + .01)) ** .7, .45, 1.7) * kk
        if eyes:
            e = self.eyeball[..., None].astype(np.float32)
            a = a * (1 - e) + hexc(eyes) * np.clip(L * 1.6, .2, 1.3) * e
        self.himg = np.clip(a, 0, 1).astype(np.float32)

    def skull(self):
        s = self.fscale
        return np.array([0, self.eye[1] + .02 * s, self.eye[2] - .075 * s]), np.array([.076, .098, .1]) * s

    # ------------------------------------------------------------ body shape
    def warp(self, f):
        self.bP = f(self.bP, self.bW); self.tP = self.bP.reshape(-1, 3, 3).mean(1)
        self.hP = f(self.hP, self.hW)   # the base of the neck stays joined to the body
        for p in self.parts: p['P'] = f(p['P'], p['W'])

    def build(self, chest=1.0, waist=1.0, hips=1.0, depth=1.0, belly=0.0, limbs=1.0):
        J = self.J; hy, nk, cz = self.hy, self.nk, self.cz
        def f(P, W):
            w = np.clip(wsum(W, TORSO) + .5 * wsum(W, ('thL', 'thR')) * sstep(hy - .25, hy - .05, P[:, 1]), 0, 1)
            wy = (P[:, 1] - hy) / (nk - hy)
            kx = np.interp(wy, [-.2, 0, .3, .65, 1], [hips, hips, waist, chest, 1])
            kz = np.interp(wy, [-.2, .1, .35, .7, 1], [1, depth, depth, depth, 1])
            Q = P.copy(); Q[:, 0] = P[:, 0] * (1 + (kx - 1) * w)
            dz = P[:, 2] - cz; Q[:, 2] = cz + dz * (1 + (kz - 1) * w)
            if belly: Q[:, 2] += belly * w * np.exp(-((wy - .3) / .22) ** 2) * sstep(-.02, .1, dz) * np.exp(-(P[:, 0] / .17) ** 2)
            if limbs != 1:
                for a, b in (('uaL', 'faL'), ('faL', 'handL'), ('uaR', 'faR'), ('faR', 'handR'), ('thL', 'shL'), ('shL', 'ftL'), ('thR', 'shR'), ('shR', 'ftR')):
                    A, d = J[B[a]], J[B[b]] - J[B[a]]
                    t = np.clip((P - A) @ d / (d @ d), 0, 1); c = A + t[:, None] * d
                    Q += (P - c) * (limbs - 1) * W[:, B[a]][:, None]
            return Q
        self.warp(f)

    def head_warp(self, f):
        """f(points relative to the midpoint between the eyes) -> moved points."""
        e = self.eye * [0, 1, 1]
        w = np.clip(self.hW[:, 5] + self.hW[:, 4] * .3, 0, 1)[:, None]
        self.hP = self.hP + (f(self.hP - e) + e - self.hP) * w
        if self.hair: self.hair[0] = f(self.hair[0] - e) + e

    def point_ears(self, k=1.0):
        s = self.fscale
        def f(Q):
            ax, y, z = np.abs(Q[:, 0]) / s, Q[:, 1] / s, Q[:, 2] / s
            m = sstep(.07, .085, ax) * np.exp(-((z + .1) / .03) ** 2) * sstep(-.03, .01, y) * sstep(.05, .02, y) * k
            Q = Q.copy(); Q[:, 1] += m * .035; Q[:, 0] += np.sign(Q[:, 0]) * m * .012; Q[:, 2] -= m * .015
            return Q
        self.head_warp(f)

    # ------------------------------------------------------------ swatches
    def put(self, reg, col, nrm=None, dye=0, gloss=.4):
        x, y, w, h = REG[reg]
        if col.shape[2] == 3: col = np.concatenate([col, np.ones(col.shape[:2] + (1,), np.float32)], 2)
        self.col[y:y + h, x:x + w] = col
        if nrm is not None: self.nrm[y:y + h, x:x + w] = nrm[..., :2]
        self.dyeA[y:y + h, x:x + w] = dye; self.gloss[y:y + h, x:x + w] = gloss

    def region(self, big=False):
        """Claim a free patch of the atlas."""
        if big:
            if self.bigs: return self.bigs.pop(0)
            if getattr(self, 'hair', None) is None and 'extra' in REG and 'extra' not in self.kind and not self.keep_hair: return 'extra'
            if self.quads: return self.quads.pop(0)
            # four small patches in a square
            for q in self.smalls:
                x, y, w, h = REG[q]; want = {(x, y), (x + w, y), (x, y + w), (x + w, y + w)}
                got = [k for k in self.smalls if REG[k][:2] in want]
                if len(got) == 4:
                    for k in got: self.smalls.remove(k)
                    n = f'q{len(REG)}'; REG[n] = (x, y, w * 2, w * 2); return n
        if self.smalls: return self.smalls.pop()
        if self.quads or self.bigs:
            x, y, w, h = REG[(self.quads or self.bigs).pop()]; k = 128 if w >= 256 else w // 2; m = w // k
            for i in range(m * m):
                n = f't{len(REG)}'; REG[n] = (x + i % m * k, y + i // m * k, k, k); self.smalls.append(n)
            return self.smalls.pop()
        raise RuntimeError('atlas full')

    def swatch(self, color, kind='cloth', dye=0.0, trim=None, trimw=.035, big=False, pattern=None, edge=None, wear=0.0, rough=None, buttons=None, c2=None, fn=None, reg=None, amt=1.0):
        """A patch of material. Big patches suit whole garments: across runs around the body, down runs to the hem.
        fn(xx, yy, col, hgt, gl) may repaint it and return (col, hgt, gl)."""
        key = (color, kind, dye, trim, trimw, big, pattern, edge, wear, rough, buttons, c2, amt)
        if fn is None and reg is None and key in self.swcache: return self.swcache[key]
        reg = reg or self.region(big)
        if fn is None: self.swcache[key] = reg
        self.sw += 1
        _, _, w, h = REG[reg]; c = hexc(color); sd = self.sw + self.gsw * 17 + self.seed + len(self.kind) * 31
        yy, xx = np.mgrid[0:h, 0:w] + .5; yy = yy / h; xx = xx / w; sc = w / 128
        n1 = noise(h, .8 * sc ** .5, sd, w); n2 = noise(h, 10 * sc, sd + 9, w); n3 = noise(h, 3 * sc, sd + 4, w)
        gl = np.full((h, w), MAT[kind][2], np.float32)
        if kind == 'fur':
            hgt = noise(h, (5, .8), sd, w) + .6 * noise(h, (2.5, .6), sd + 1, w) + .3 * n3; v = 1 + hgt * .12; bump = .8
        elif kind == 'hair':
            hgt = noise(h, (14 * sc, .7), sd, w) + .7 * noise(h, (20 * sc, 3 * sc), sd + 1, w); v = 1 + hgt * .16; bump = .7
        elif kind == 'metal':
            hgt = noise(h, (1, 10), sd, w) * .3 + n2 * .5 + n3 * .3; v = 1 + hgt * .07; bump = .25; gl = gl + n2 * .15
        elif kind == 'gold':
            hgt = n2 * .4 + n3 * .1; v = 1 + hgt * .05; bump = .12; gl = gl + n2 * .12
        elif kind in ('lacquer', 'vinyl', 'wet', 'rubber'):
            hgt = n2 * .3; v = 1 + hgt * .03; bump = .08; gl = gl + n2 * .08
        elif kind in ('lamp', 'lamp2', 'glow', 'screen', 'mouth'):
            hgt = n2 * 0; v = 1 + hgt; bump = 0
        elif kind in ('sparkle', 'lame'):
            hgt = n1 + n3 * .5; v = 1 + hgt * .15; bump = 1.; gl = gl + n1 * .2
        elif kind == 'velvet':
            hgt = n2 * .8 + n3 * .4; v = 1 + hgt * .08; bump = .3
        elif kind == 'leather':
            hgt = n1 * .3 + n3 * .5 + n2 * .6; v = 1 + hgt * .08; bump = .5; gl = gl + n2 * .12
        elif kind == 'silk':
            hgt = n2 * .8 + np.sin(xx * 30 + n2 * 2) * .4; v = 1 + hgt * .06; bump = .5
        elif kind in ('plain', 'skin', 'glass', 'eye', 'flesh'):
            hgt = n2 * .3; v = 1 + hgt * .03; bump = .1
        else:
            hgt = n1 * .25 + n2 * .7 + n3 * .3; v = 1 + hgt * .06; bump = .4
        amp = 1.4 * sc * .6 + .6
        if pattern == 'quilt':
            q = np.abs(np.sin(xx * math.pi * 22)); hgt = hgt + q * amp * 1.5; v = v * (.8 + .22 * q ** .5)
        elif pattern == 'folds':
            q = (np.sin(xx * math.pi * 2 * 11 + n2 * 1.5) * .7 + np.sin(xx * math.pi * 2 * 23 + n3) * .3) * sstep(0, .7, yy)
            hgt = hgt + q * amp * 1.2; v = v * (1 + .07 * q)
        elif pattern == 'brocade':
            q = sstep(.3, .7, np.abs(np.sin(xx * 60) * np.sin(yy * 60)) * (.5 + .5 * np.sin((xx + yy) * 25)))
            hgt = hgt + q; v = v * (.9 + .25 * q); gl = gl + q * .3
        elif pattern == 'plates':
            q = sstep(0, .08, .5 - np.abs(((yy * 6) % 1) - .5)) * sstep(0, .03, .5 - np.abs(((xx * 8) % 1) - .5))
            hgt = hgt + q * amp * 2; v = v * (.6 + .4 * q)
        elif pattern == 'mail':
            q = np.sin(xx * w * 1.6) * np.sin(yy * h * 1.6); hgt = hgt + q; v = v * (.9 + .15 * q)
        elif pattern == 'ribs':
            q = np.abs(np.sin(yy * math.pi * 10)); hgt = hgt + q * amp * 2; v = v * (.7 + .3 * q ** .5)
        elif pattern == 'knit':
            q = np.abs(np.sin(xx * math.pi * 24 + np.sin(yy * 80) * .5)); hgt = hgt + q * amp * 1.5; v = v * (.85 + .15 * q)
        elif pattern == 'lace':
            q = sstep(.2, .6, np.abs(np.sin(xx * 50 + np.sin(yy * 30) * 2) * np.sin(yy * 50 + np.sin(xx * 30) * 2)) + .3 * n3)
            hgt = hgt + q * 1.5; v = v * (.86 + .14 * q)
        elif pattern == 'pleats':
            q = (xx * 24) % 1; hgt = hgt + q * amp * 2; v = v * (.82 + .2 * q)
        elif pattern == 'straw':
            q = np.sin(xx * 160) * np.sin(yy * 160); hgt = hgt + q + n1 * .5; v = v * (.85 + .2 * q)
        v = 1 + (v - 1) * amt; hgt = hgt * amt
        hgt = np.array(hgt, np.float32); gl = np.array(gl, np.float32)
        col = (c * v[..., None] + (v[..., None] - 1) * .04).astype(np.float32); d = np.full((h, w), dye, np.float32)
        if c2 is not None and pattern in PAT2:
            q = PAT2[pattern](xx, yy, n2, n3, sd).astype(np.float32)
            col = col * (1 - q[..., None]) + hexc(c2) * v[..., None] * q[..., None]; d = d * (1 - q)
            if pattern in ('damask', 'filigree', 'dots'): hgt = hgt + q * 1.2; gl = gl + q * .25
        if fn is not None:
            col, hgt, gl = fn(xx, yy, col, hgt, gl); col = np.asarray(col, np.float32); hgt = np.asarray(hgt, np.float32); gl = np.asarray(gl, np.float32)
        def band(t, cc, emb=True, g=.5):
            t = np.broadcast_to(t, (h, w)).astype(np.float32)
            e = (.85 + .15 * (np.sin(xx * w * .7) * np.sin(yy * h * .7))) if emb else 1.
            new = hexc(cc) * (v * e * np.ones((h, w)))[..., None]
            col[:] = col * (1 - t[..., None]) + new * t[..., None]; d[:] = d * (1 - t); gl[:] = gl * (1 - t) + g * t
            hgt[:] = hgt + t * 1.5
        pad = .04 if w > 128 else .06
        if trim:
            y0 = 1 - pad - trimw
            band(sstep(y0 - .004, y0 + .004, yy), trim); band(((yy > y0 - .03) & (yy < y0 - .02)).astype(float), trim, False)
        e = np.minimum(xx, 1 - xx)
        if edge: band(sstep(pad + edge[1] + .004, pad + edge[1] - .004, e), edge[0])
        if buttons:
            fy = ((yy * buttons[1]) % 1 - .5) / buttons[1]
            band(sstep(.014, .01, np.hypot((e - pad - .03) * 1.6, fy)) * (xx > .5), buttons[0], False, .8)
        if wear:  # dust toward the hem
            m = (sstep(.55, 1, yy + n2 * .08) * wear * (.6 + .4 * sstep(-1, 1, n3)) * .5)[..., None]
            col = col * (1 - m) + np.array([.42, .36, .28]) * m * (.5 + lum(c))
        gy, gx = np.gradient(ndimage.gaussian_filter(hgt, .7))
        if fn is not None and bump < .3: bump = .4
        self.put(reg, col, np.stack([.5 - gx * bump * .3, .5 + gy * bump * .3], -1), d, np.clip(gl, 0, 1))
        self.kind[reg] = (kind, rough)
        return reg

    # ------------------------------------------------------------ geometry
    def add(self, P, N, UV, W, kind='cloth', alpha=False, S=None, rough=None, sway=0., ao=1., C=None, fur=0., **k):
        if isinstance(kind, tuple): kind, r2 = kind; rough = rough or r2
        n = len(P)
        if not n: return None
        full = lambda v: np.broadcast_to(np.asarray(v, float), (n,)).copy()
        W = np.asarray(W, float)
        if self.bindto is not None: W = self.bindto(np.asarray(P, float), W)
        p = dict(P=np.asarray(P, float), N=norm(np.asarray(N, float)), UV=np.asarray(UV, float), W=W,
                 rough=full(rough or MAT[kind][1]), mat=np.full(n, MAT[kind][0]), alpha=alpha, S=S, sway=full(sway), ao=full(ao),
                 C=None if C is None else np.broadcast_to(np.asarray(C, float), (n, 3)).copy(), fur=full(fur), **self.tag)
        p.update(k)
        self.parts.append(p); return p

    # ------------------------------------------------------------ extra bones
    def bone(self, name, parent, at):
        if name not in XB:
            XB[name] = NB + len(self.xb); self.xb.append([name, bidx(parent), *map(float, at)])
        return name

    def at(self, b): return self.J[B[b]].copy() if b in B else np.array(self.xb[XB[b] - NB][2:])

    @contextlib.contextmanager
    def on(self, b, **tag):
        """Everything added inside rides on bone b (or on the weights b(P, W) returns)."""
        old, ot = self.bindto, self.tag
        if b is not None: self.bindto = b if callable(b) else (lambda P, W, w=onehot(b): np.broadcast_to(w, (len(P), len(w))).copy())
        self.tag = {**ot, **tag}
        try: yield self
        finally: self.bindto, self.tag = old, ot

    def grid(self, G, reg, W, closed=False, two=True, flip=False, sway=0., thick=.004, out=None, inner=.7, uvr=None):
        """G: rows x cols x 3. W: rows x cols x NB, one weight vector or a bone name. `out` is a point the normals face away from."""
        G = np.asarray(G, float); R, C, _ = G.shape; kind = self.kind[reg]
        if isinstance(W, str): W = onehot(W)
        if callable(W): W = W(G.reshape(-1, 3)).reshape(R, C, -1)
        W = np.broadcast_to(W, (R, C, W.shape[-1])); sw = np.broadcast_to(np.asarray(sway, float), (R, C))
        N = grid_normals(G, closed) * (-1 if flip else 1)
        if out is not None and ((G - np.asarray(out)) * N).sum() < 0: N = -N; flip = not flip
        v, u = np.mgrid[0:R, 0:C]
        uv = np.stack([u / (C - 1), 1 - v / (R - 1)], -1).reshape(-1, 2)
        if uvr is not None: uv = np.asarray(uvr[:2]) + uv * (np.asarray(uvr[2:]) - uvr[:2])
        UV = remap(uv, reg, .04 if REG[reg][2] > 128 else .06).reshape(R, C, 2)
        i, j = np.mgrid[0:R - 1, 0:C - 1]; i, j = i.ravel(), j.ravel()
        tri = np.stack([np.stack([i, j], 1), np.stack([i, j + 1], 1), np.stack([i + 1, j + 1], 1),
                        np.stack([i, j], 1), np.stack([i + 1, j + 1], 1), np.stack([i + 1, j], 1)], 1).reshape(-1, 2)
        rev = tri.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2)
        if flip: tri, rev = rev, tri
        f = lambda A: A[tri[:, 0], tri[:, 1]]
        self.add(f(G), f(N), f(UV), f(W), kind, sway=f(sw))
        if not two: return G
        g = lambda A: A[rev[:, 0], rev[:, 1]]
        self.add(g(G) - g(N) * thick, -g(N), g(UV), g(W), kind, sway=g(sw), ao=inner)
        if thick > .005:  # close the open edges so the cloth has body
            edges = [((R - 1, slice(None)), (R - 2, slice(None)))]
            if np.ptp(G[0], axis=0).max() > .01: edges.append(((0, slice(None)), (1, slice(None))))
            if not closed: edges += [((slice(None), 0), (slice(None), 1)), ((slice(None), C - 1), (slice(None), C - 2))]
            for a, b in edges:
                p, n, t, w, s = G[a], N[a], UV[a], W[a], sw[a]
                side = norm(p - G[b]); q = p - n * thick; k = np.arange(len(p) - 1)
                A = np.stack([p[k], p[k + 1], q[k + 1], p[k], q[k + 1], q[k]], 1)
                I = np.stack([k, k + 1, k + 1, k, k + 1, k], 1)
                fn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); back = (fn * side[k]).sum(1) < 0
                A[back] = A[back][:, ::-1]; I[back] = I[back][:, ::-1]; I = I.ravel()
                self.add(A.reshape(-1, 3), side[I], t[I], w[I], kind, sway=s[I])
        return G

    def body_pts(self, *bones, thr=.5):
        return self.bP[wsum(self.bW, bones) > thr]

    def outer_pts(self, *bones, thr=.5):
        """The body and everything worn over it."""
        return np.concatenate([self.body_pts(*bones, thr=thr)] + [p['P'][wsum(p['W'], bones) > thr] for p in self.parts if not p['alpha']])

    def section(self, y, pts=None, band=.04):
        pts = self.body_pts('hips', 'spine', 'chest', 'chest2', *LEGS) if pts is None else pts
        s = pts[np.abs(pts[:, 1] - y) < band]
        if len(s) < 4: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:40]]
        lo, hi = s.min(0), s.max(0)
        return (lo + hi) / 2, (hi - lo) / 2

    def nearest_w(self, G, bones=None, k=8):
        G = np.asarray(G)
        m = np.ones(len(self.bP), bool) if bones is None else wsum(self.bW, bones) > .5
        _, i = cKDTree(self.bP[m]).query(G.reshape(-1, 3), k=k)
        return self.bW[m][i].mean(1).reshape(G.shape[:-1] + (NB,))

    def grow(self, reg, sel, pad=.015, smooth=12, hide=True, puff=None):
        """Grow a garment from the body triangles where sel(P, W) holds."""
        m = sel(self.tP, self.tW); c = np.repeat(m, 3)
        P, W = self.bP[c], self.bW[c]
        idx, inv = weld(P); V, VW = P[idx].copy(), W[idx]
        F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        A = adjacency(len(V), F)
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        ue, inv_e, cnt = np.unique(np.sort(E, 1), axis=0, return_inverse=True, return_counts=True)
        be = ue[cnt == 1]; bnd = np.zeros(len(V), bool); bnd[be.ravel()] = True
        V0 = V.copy(); V = relax(V, A, smooth, .6, bnd)
        if len(be):
            Vb = relax(V, adjacency(len(V), be), 10, .5, ~bnd); V[bnd] = Vb[bnd]
        N = vnormals(V, F)
        V = V + N * np.maximum(((V0 - V) * N).sum(1), 0)[:, None]
        V = relax(V, A, 3, .4, bnd); N = vnormals(V, F)
        off = np.full(len(V), pad) if puff is None else pad + puff(V)
        off = np.where(bnd, off * .7, off)
        V = relax(V + N * off[:, None], A, 2, .3, bnd); N = vnormals(V, F)
        VW = relax(VW, A, 4, .5)
        lo, hi = V.min(0), V.max(0)
        u = np.abs(np.arctan2(V[:, 0], V[:, 2] - self.cz)) / math.pi
        uv = remap(np.stack([u * .5 + .02 + np.clip(np.abs(V[:, 0]) - .2, 0, 1) * .8, (V[:, 1] - lo[1]) / (hi[1] - lo[1] + 1e-6)], 1), reg, .05)
        T = F.ravel(); kind = self.kind[reg]
        self.add(V[T], N[T], uv[T], VW[T], kind)
        if len(be):  # a lip back to the body closes the edge
            Eb = E[cnt[inv_e.ravel()] == 1]; a, b = Eb[:, 0], Eb[:, 1]
            inn = V - N * (off[:, None] + .012)
            LP = np.stack([V[b], V[a], inn[a], V[b], inn[a], inn[b]], 1).reshape(-1, 3)
            LI = np.stack([b, a, a, b, a, b], 1).ravel()
            self.add(LP, N[LI], uv[LI], VW[LI], kind, ao=.8)
        if hide: self.keep &= ~m
        return V

    def profile(self, y, ang, pts, cz, band=.03, win=.22):
        """Outermost radius of a cloud of points around a vertical axis."""
        s = pts[np.abs(pts[:, 1] - y) < band]
        if len(s) < 8: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:60]]
        sa = np.arctan2(s[:, 0], s[:, 2] - cz); sr = np.hypot(s[:, 0], s[:, 2] - cz)
        d = np.abs(np.angle(np.exp(1j * (sa[None] - np.asarray(ang)[:, None]))))
        return np.where(d < win, sr[None], 0).max(1)

    def skirt(self, reg, top=1.06, bot=.5, flare=.07, pad=.015, gap=0.0, folds=9, amp=.012, follow=.7, rows=14, cols=64, back=0.0, sway=.6, open_=0.0):
        """Cloth hanging from the waist. top and bot are heights for a 0.9 m hip. open_ widens the front gap toward the hem."""
        hy = self.hy; s = hy / .9; top *= s; bot = bot * s if bot > .2 else bot
        closed = gap == 0 and open_ == 0
        pts = self.outer_pts('hips', 'spine', 'chest', *LEGS); pts = pts[np.abs(pts[:, 0]) < .34]
        cz = self.section(top)[0][2]
        ph = np.random.default_rng(folds + self.seed).uniform(0, 6, 3)
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB)); SW = np.zeros((rows, cols))
        base = np.linspace(0, 2 * math.pi, 48, endpoint=False)
        kn = self.J[B['shL'], 1]
        ts = np.linspace(0, 1, rows) ** 1.2
        prof = np.array([np.maximum(self.profile(max(top + (bot - top) * t, .25 * s), base, pts, cz, .035, .2), .06) for t in ts])
        prof = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(prof, 5, axis=1, mode='wrap'), 2, axis=1, mode='wrap')
        # below the hips cloth bridges the gap between the legs
        wide = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(prof, 11, axis=1, mode='wrap'), 3, axis=1, mode='wrap')
        prof = prof + (wide - prof) * sstep(0, .3, ts)[:, None]
        env = ndimage.gaussian_filter1d(np.maximum.accumulate(prof, 0), 1, axis=0, mode='nearest')
        for r, t in enumerate(ts):
            y = top + (bot - top) * t
            o = gap + open_ * t ** 1.2
            ang = np.linspace(o, 2 * math.pi - o, cols)
            rad = np.interp(ang % (2 * math.pi), base, env[r], period=2 * math.pi) + pad * sstep(0, .25, t) - .004 * (1 - sstep(0, .1, t)) + flare * t ** 1.15
            f = amp * t * (np.sin(ang * folds + ph[0]) * .6 + np.sin(ang * round(folds * 1.6) + ph[1] + t) * .35 + np.sin(ang * 3 + ph[2]) * .4)
            rad = rad + f + amp * .6 * t
            sx, sz = np.sin(ang), np.cos(ang)
            G[r] = np.stack([sx * rad, y - back * t * np.maximum(-sz, 0) + f * .3, cz + sz * rad], 1)
            leg = sstep(.0, .5, (hy + .05 - y) / hy) * follow
            side = sstep(-1, 1, sx) if closed else sstep(-.75, .75, sx); shin = sstep(kn + .1, kn - .25, y) * .55
            W[r, :, 0] = 1 - leg
            W[r, :, B['thL']] = leg * side * (1 - shin); W[r, :, B['thR']] = leg * (1 - side) * (1 - shin)
            W[r, :, B['shL']] = leg * side * shin; W[r, :, B['shR']] = leg * (1 - side) * shin
            SW[r] = sway * t ** 1.5
        return self.grid(G, reg, W, closed=closed, flip=True, sway=SW, thick=.006)

    def hide_legs(self, above=.2, below=None):
        leg = wsum(self.tW, LEGS + ('hips',)) > .5
        self.keep &= ~(leg & (self.tP[:, 1] > above) & (self.tP[:, 1] < (below or self.hy)))

    def belt(self, reg, y=1.03, h=.05, pad=.012, sag=.0, buckle=None):
        y = y * self.hy / .9; cz = self.section(y)[0][2]
        ang = np.linspace(0, 2 * math.pi, 49)
        # sample the surface densely so each edge of the belt lies on it
        T = np.concatenate([self.bP[np.repeat(self.keep & (wsum(self.tW, TORSO + LEGS) > .5), 3)]] + [p['P'] for p in self.parts if not p['alpha']]).reshape(-1, 3, 3)
        T = T[(np.abs(T[..., 1].mean(1) - y) < .12) & (np.abs(T[..., 0].mean(1)) < .36)]
        pts = np.concatenate([T[:, 0] * i / 5 + T[:, 1] * j / 5 + T[:, 2] * (5 - i - j) / 5 for i in range(6) for j in range(6 - i)])
        def fit(yy):
            rr = self.profile(yy, ang[:-1], pts, cz, .012, .1)
            rr = np.where(rr == 0, np.median(rr[rr > 0]) if (rr > 0).any() else .15, rr)
            rr = np.maximum(rr, ndimage.gaussian_filter1d(rr, 1.2, mode='wrap'))
            rr = ndimage.gaussian_filter1d(rr, .8, mode='wrap') + pad * .7
            return np.append(rr, rr[0])
        at = lambda yy, rr, o: np.stack([np.sin(ang) * (rr + o), np.full(49, yy), cz + np.cos(ang) * (rr + o)], 1)
        r0, r1, r2 = fit(y + h / 2), fit(y), fit(y - h / 2)
        G = np.stack([at(y + h / 2, r0, -.03), at(y + h / 2, r0, 0), at(y, np.maximum(r1, (r0 + r2) / 2), .002), at(y - h / 2, r2, 0), at(y - h / 2, r2, -.03)])
        G[..., 1] -= sag * np.clip((G[..., 2] - cz) / .12, 0, 1)
        self.grid(G, reg, self.nearest_w(G, TORSO), closed=True, flip=True, two=False)
        if buckle: self.box(buckle, G[2, 0] + [0, 0, .004], (.06, h * 1.25, .014), 'hips')
        return G

    def box(self, reg, c, size, bone='chest2', rot=None, r=.3):
        """A rounded block."""
        hx, hy, hz = np.asarray(size) / 2
        th = np.linspace(0, math.pi, 7)[:, None]; ph = np.linspace(0, 2 * math.pi, 17)[None, :]
        sq = lambda v: np.sign(v) * np.abs(v) ** r
        G = np.stack(np.broadcast_arrays(sq(np.sin(th)) * sq(np.sin(ph)) * hx, sq(np.cos(th)) * hy, sq(np.sin(th)) * sq(np.cos(ph)) * hz), -1)
        if rot is not None: G = G @ np.asarray(rot).T
        self.grid(G + np.asarray(c, float), reg, bone, closed=True, two=False, flip=True)

    def ball(self, reg, c, rad, bone='head', n=10):
        self.dome(reg, np.asarray(c, float), rad, 0, math.pi, bone=bone, rows=max(5, n // 2 + 1), cols=n + 1, two=False)

    def tube(self, reg, pts, rad, bone='head', n=10, flat=1.0, up=(0, 1, 0), jit=0.0, cap=False, sway=0.):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),)).copy()
        if cap: rad[0] = rad[-1] = .001
        d = norm(np.gradient(pts, axis=0)); G = np.zeros((len(pts), n + 1, 3))
        a = np.linspace(0, 2 * math.pi, n + 1); rng = np.random.default_rng(len(pts))
        u = np.cross(d[0], up)
        if np.linalg.norm(u) < .1: u = np.cross(d[0], (1, 0, 0))
        for i, p in enumerate(pts):
            u = norm(u - d[i] * (u @ d[i])); v = np.cross(d[i], u)   # carried along so the tube never twists
            j = 1 + jit * rng.uniform(-1, 1, n + 1); j[-1] = j[0]
            G[i] = p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v * flat) * (rad[i] * j)[:, None]
        W = onehot(bone) if isinstance(bone, str) else bone if callable(bone) else np.asarray(bone)
        if not callable(W) and W.ndim == 2: W = W[:, None, :]
        sw = np.asarray(sway, float)
        self.grid(G, reg, W, closed=True, two=False, sway=sw[:, None] if sw.ndim == 1 else sw)

    def limb(self, reg, a, b, t0, t1, pad=.015, n=16, rows=7, taper=(1, 1), both=True, jit=0.):
        for s in ('LR' if both else a[-1]):
            A_, B_ = (a[:-1] + s, b[:-1] + s) if both else (a, b)
            A, Bp = self.J[B[A_]], self.J[B[B_]]
            pts = self.body_pts(A_)
            d = Bp - A; L = np.linalg.norm(d); d = d / L
            cs, rs = [], []
            for t in np.linspace(t0, t1, rows):
                p = A + d * L * t; q = pts - p; al = q @ d; sl = q[np.abs(al) < .03]
                if len(sl) < 6: sl = q[np.argsort(np.abs(al))[:30]]
                sl = sl - (sl @ d)[:, None] * d; m = (sl.min(0) + sl.max(0)) / 2
                cs.append(p + m); rs.append(np.percentile(np.linalg.norm(sl - m, axis=1), 92) + pad)
            rs = ndimage.uniform_filter1d(np.array(rs), 3, mode='nearest') * np.linspace(*taper, rows)
            cs = ndimage.uniform_filter1d(np.array(cs), 3, axis=0, mode='nearest')
            cs = np.concatenate([cs[:1], cs, cs[-1:]]); rs = np.concatenate([[rs[0] * .6], rs, [rs[-1] * .6]])
            self.tube(reg, cs, rs, self.nearest_w(cs, (A_,)), n, up=(0, 0, 1), jit=jit)

    def dome(self, reg, c, rad, t0=0, t1=math.pi / 2, a0=0, a1=2 * math.pi, bone='head', rows=10, cols=28, shape=None, two=True, rot=None):
        th, ph = np.broadcast_arrays(np.linspace(t0, t1, rows)[:, None], np.linspace(a0, a1, cols)[None, :])
        k = shape(th, ph) if shape else 1
        G = np.stack([np.sin(th) * np.sin(ph) * rad[0] * k, np.cos(th) * rad[1] * k + 0 * ph, np.sin(th) * np.cos(ph) * rad[2] * k], -1)
        if rot is not None: G = G @ np.asarray(rot).T
        return self.grid(G + c, reg, bone, closed=a1 - a0 > 6, two=two, flip=True)

    # ------------------------------------------------------------ outfits

    def coat(self, skirt, bot=.5, flare=.06, gap=.12, open_=.25, tails=0.0, follow=.65, top=1.0, pad=.012):
        """The skirts of a coat whose body is the avatar's own."""
        return self.skirt(skirt, top, bot, flare, pad, gap=gap, open_=open_, back=tails, follow=follow, amp=.008)

    def robe(self, skirt, bot=.07, flare=.12, follow=.7, sleeves=None, top=1.04):
        self.skirt(skirt, top, bot, flare, .012, follow=follow, amp=.016, folds=11, sway=.5, cols=80)
        self.hide_legs(.3 if bot < .2 else bot + .15)
        if sleeves: self.limb(sleeves, 'faL', 'handL', .15, .92, .004, taper=(1, 1.4))

    def front_z(self, x, y, r=.035, pts=None):
        pts = self.outer_pts('spine', 'chest', 'chest2', 'clavL', 'clavR', 'neck', thr=.3) if pts is None else pts
        pts = pts[pts[:, 2] > self.cz]
        tree = cKDTree(pts[:, :2]); q = np.stack(np.broadcast_arrays(x, y), -1).reshape(-1, 2)
        z = np.array([pts[i or [tree.query(p)[1]], 2].max() for p, i in zip(q, tree.query_ball_point(q, r))])
        return z.reshape(np.shape(x))

    def neck_fit(self, y):
        P = np.concatenate([self.hP, self.body_pts('neck', 'chest2', thr=.3)])
        s = P[(np.abs(P[:, 1] - y) < .015) & (np.abs(P[:, 0]) < .085) & (P[:, 2] < self.J[4, 2] + .11)]
        if len(s) < 8: return np.array([0, y, self.J[4, 2] + .01]), .06, .06
        lo, hi = np.percentile(s, 2, 0), np.percentile(s, 98, 0)
        return np.array([0, y, (lo[2] + hi[2]) / 2]), min(max(-lo[0], hi[0]), .075), min((hi[2] - lo[2]) / 2, .075)

    def collar(self, reg, h=.035, pad=.006, open_=0.0, flare=.004, drop=.02, lift=0.0):
        """A band fitted around the base of the neck."""
        y0 = self.nk - .005 + lift
        c, rx, rz = self.neck_fit(y0 + .03)
        ang = np.linspace(open_, 2 * math.pi - open_, 33)
        prof = [(-.035, .025), (0, .006), (h * .6, .0), (h, flare)]
        fr = np.maximum(np.cos(ang), 0)
        G = np.array([np.stack([np.sin(ang) * (rx + pad + o), y0 + dy - drop * fr ** 2, c[2] + np.cos(ang) * (rz + pad + o) + dy * .15], 1) for dy, o in prof])[::-1]
        W = np.array([mixw(neck=k, chest2=1 - k) for k in (np.clip(dy / .06, 0, 1) * .6 for dy, _ in prof)])[::-1]
        self.grid(G, reg, W[:, None, :], closed=open_ == 0, flip=True, thick=.006)
        return c, rx, rz

    def tab(self, reg, band):
        """A clerical collar."""
        c, rx, rz = self.collar(band, .022, .004, drop=.012, flare=.002)
        self.box(reg, (0, self.nk - .008, c[2] + rz + .009), (.026, .016, .006), mixw(neck=.1, chest2=.9))

    def clasp(self, reg):
        """A jewel at the throat."""
        y = self.nk - .03; z = self.front_z(np.zeros(1), np.array([y]), .02)[0]
        self.ball(reg, (0, y, z + .006), (.011, .013, .007), 'chest2')

    def pendant(self, reg, drop=.16, cross=False, chain=None, size=.018):
        t = np.linspace(-1, 1, 25)
        c, rx, rz = self.neck_fit(self.nk + .02)
        x = np.sin(t * 1.5708) * (rx + .01); y = self.nk - .01 - drop * np.maximum(np.cos(t * 1.5708), 0) ** 1.5
        z = ndimage.gaussian_filter1d(np.maximum(self.front_z(x, y), c[2]), 1.5, mode='nearest') + .008
        P = np.stack([x, y, z], 1)
        self.tube(chain or reg, P, .0025, self.nearest_w(P, ('chest', 'chest2')), 5, up=(0, 0, 1))
        o = P[12] + [0, -size, .006]
        if cross:
            self.box(reg, o + [0, -size * .5, 0], (size * .45, size * 2.6, .007)); self.box(reg, o, (size * 1.7, size * .45, .008))
        else: self.ball(reg, o, (size * .8, size, size * .35), 'chest2')

    def epaulettes(self, color, fringe=None):
        sh = self.J[B['uaL']]
        f = lambda x, y, z, fr: sstep(.03, .025, np.abs(z - sh[2])) * sstep(sh[0] - .13, sh[0] - .125, np.abs(x)) * sstep(sh[0] + .07, sh[0] + .065, np.abs(x)) * (y > sh[1])
        self.layer(f, color, relief=1.5, arms=True, kind='silk', shade=.3)
        if fringe: self.layer(lambda x, y, z, fr: sstep(sh[0] + .06, sh[0] + .065, np.abs(x)) * sstep(sh[0] + .1, sh[0] + .095, np.abs(x)) * sstep(.04, .035, np.abs(z - sh[2])) * (y > sh[1] - .01), fringe, relief=1.5, arms=True, kind='metal')

    def pads(self, reg, size=.1, lift=.02, flat=.7, layers=1):
        for s, sg in (('L', 1), ('R', -1)):
            for i in range(layers):
                c = self.J[B['ua' + s]] + [sg * (.01 + i * .04), lift - i * .01, 0]; k = size * (1 - i * .12)
                self.dome(reg, c, (k * 1.05, k * flat, k), 0, 1.75, bone=mixw(**{'ua' + s: .8, 'clav' + s: .2}), rows=7, cols=20, rot=axis_rot([0, 0, 1], sg * .5))

    def hanging(self):
        """Points of the upper arms as they hang at the sides."""
        sh = self.J[B['uaL']]; arm = self.outer_pts('uaL', 'uaR', thr=.4).copy()
        for sg in (1, -1):
            m = arm[:, 0] * sg > 0; o = sh * [sg, 1, 1]
            arm[m] = (arm[m] - o) @ axis_rot([0, 0, 1], -sg * 1.45).T + o
        return arm

    def drape(self, ang, y0, y1, rows, pad, flare, pts, cz, start):
        """Radii of cloth falling from the shoulders, for each row and angle."""
        ts = np.linspace(0, 1, rows) ** 1.3; ys = y0 + (y1 - y0) * ts
        R = np.array([self.profile(y, ang, pts, cz, .025, .2) for y in ys])
        R = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(R, 5, axis=1, mode='nearest'), 2, axis=1, mode='nearest')
        R = np.maximum.accumulate(np.maximum(R + pad, start), 0) + flare * ts[:, None] ** 1.2
        return ys, ndimage.gaussian_filter(R, (1.2, 1.5), mode='nearest'), ts[:, None]

    def cape(self, reg, bot=.25, width=.12, spread=1.75, folds=8, clasp=None):
        rows, cols = 20, 44
        c, rx, rz = self.neck_fit(self.nk + .02)
        t = np.linspace(0, 1, rows)[:, None]; u = np.linspace(-1, 1, cols)[None]
        ang = math.pi + u * (spread + .5 * (1 - sstep(0, .25, t)) - .25 * t)
        pts = np.concatenate([self.outer_pts(*TORSO, *LEGS, thr=.4), self.hanging()])
        ys, R, t = self.drape(ang[rows // 2], self.nk, bot, rows, .025, width, pts, c[2], rx + .01)
        ang = math.pi + u * (spread + .5 * (1 - sstep(0, .2, t)) - .25 * t)
        f = .022 * t * (np.sin(u * folds * math.pi + .5) * .7 + np.sin(u * folds * 5.3 + 1) * .3)
        R = R + f + .012 * t
        G = np.stack([np.sin(ang) * R, ys[:, None] + f * .4, c[2] + np.cos(ang) * R - .04 * t], -1)
        low = sstep(.25, .9, t) * .75 + 0 * u
        W = np.zeros((rows, cols, NB)); W[..., 3] = 1 - low; W[..., 0] = low * .6; W[..., 1] = low * .4
        self.grid(G, reg, W, flip=True, sway=t ** 1.3, thick=.008)
        if clasp:
            for e in (G[3, 1], G[3, -2]): self.ball(clasp, e + [0, 0, .008], (.016, .016, .008), 'chest2')

    # ------------------------------------------------------------ headwear
    def head_fit(self, y):
        """Centre and radii of the skull in a horizontal slice."""
        P = self.hP; s = P[(np.abs(P[:, 1] - y) < .015) & (np.abs(P[:, 0]) < .13)]
        lo, hi = np.percentile(s, 1, 0), np.percentile(s, 99, 0)
        return np.array([0, y, (lo[2] + hi[2]) / 2]), max(-lo[0], hi[0]), (hi[2] - lo[2]) / 2

    def crown_top(self): return np.percentile(self.hP[:, 1], 99.8)

    def tuck_hair(self, y):
        if self.hair:
            k = np.repeat(self.hair[0].reshape(-1, 3, 3)[..., 1].max(1) < y + .01, 3)
            self.hair = [a[k] for a in self.hair] if k.any() else None; self.hairS = self.hairS[k]

    def hat(self, kind, reg, reg2=None, tilt=0.0):
        s = self.fscale; e = self.eye; top = self.crown_top()
        y = e[1] + .05 * s
        c, rx, rz = self.head_fit(y); rx += .008; rz += .01; H = top - y
        n0 = len(self.parts); self.tuck_hair(y)
        ang = np.linspace(0, 2 * math.pi, 73); sn, cs = np.sin(ang), np.cos(ang)
        ring = lambda a, b, h: np.stack(np.broadcast_arrays(sn * a, h, c[2] + cs * b), 1)
        if kind == 'tricorne':
            self.dome(reg, c, (rx, H + .012, rz), 0, 1.62, rows=10, cols=36)
            # three flaps cocked up against the crown, meeting in points: one in front, two behind
            k = np.abs(((ang / (2 * math.pi / 3)) % 1) * 2 - 1)   # 1 at the points, 0 mid-flap
            corner = k ** 1.8
            base = 1 / np.sqrt((sn / rx) ** 2 + (cs / rz) ** 2)
            tri = np.maximum(base + .018 + .06 * corner, (rx + rz) / 2 * .62 / np.cos((1 - k) * math.pi / 3 * .96))
            tall = H + .012
            G = []
            for t in np.linspace(0, 1, 11):
                # out along the brim, then up the flap
                o = base + (tri - base) * ((1 - (1 - t) ** 2.5) - .25 * (1 - corner) * sstep(.5, 1, t))
                hh = (tall * (1 - corner) + .03 * corner) * sstep(.1, 1, t)
                G.append(ring(o, o, y + .004 + hh))
            G = np.array(G)
            self.grid(G, reg, 'head', closed=True, out=c + [0, .3, 0], thick=.007)
            if reg2:
                self.tube(reg2, G[-1], .004, 'head', 6)
                p = G[7, 60]; o = norm((p - c) * [1, 0, 1])
                self.tube(reg2, [p - o * .004, p + o * .006, p + o * .011], [.015, .015, .006], 'head', 12)
        elif kind == 'beret':
            # a soft, wide cap slouching toward the right shoulder
            right = np.maximum(-sn, 0) ** 1.5; G = []
            for t in np.linspace(0, 1, 16):
                th = t * 2.3; prof = math.sin(th) * 1.3; hh = (math.cos(th) - math.cos(2.3)) / (1 - math.cos(2.3))
                over = max(prof - .9, 0) * sstep(.2, .6, t)
                rr = prof * (1 + (.1 + .7 * right) * over) * (1 + .04 * np.sin(ang * 5 + 1) * over * 2)
                G.append(ring(rx * rr, rz * rr, y + hh * (H + .02) - right * .25 * over) - [.025 * hh, 0, 0])
            G = np.array(G); self.grid(G, reg, 'head', closed=True, flip=True, two=False)
            if reg2: self.tube(reg2, G[-1] + [0, .006, 0], .008, 'head', 6)
        elif kind == 'stetson':
            wide, tall = .1, .075
            G = []
            for t in np.linspace(0, 1, 12):
                rad = np.interp(t, [0, .25, .4, 1], [0, .7, .86, 1.0]); hh = np.interp(t, [0, .25, .4, 1], [.86, 1, .93, 0])
                pinch = 1 - .18 * np.exp(-((np.abs(np.angle(np.exp(1j * ang))) - .7) / .35) ** 2) * (1 - t)
                dent = .02 * np.exp(-(sn * rad / .35) ** 2) * (t < .4)
                G.append(ring(rx * rad * pinch, rz * rad * pinch, y + hh * (H + tall) - dent))
            G = np.array(G); self.grid(G, reg, 'head', closed=True, flip=True, two=False)
            Bm = np.array([ring(rx + wide * t, rz + wide * t, y + .05 * t ** 2 * sn ** 2 - .012 * t * np.maximum(cs, 0)) for t in np.linspace(0, 1, 6)])
            self.grid(Bm, reg, 'head', closed=True, out=c - [0, 1, 0], thick=.006)
            if reg2: self.grid(np.stack([G[9], G[11]]) + (np.stack([G[9], G[11]]) - c) * [.03, 0, .03], reg2, 'head', closed=True, flip=True, two=False)
        elif kind == 'circlet':
            pts = .028 * np.maximum(np.cos(ang * 8), 0) ** 3
            G = np.stack([ring(rx + .004, rz + .002, y + .022 + pts), ring(rx + .004, rz + .002, y + .022), ring(rx + .002, rz, y)])
            self.grid(G, reg, 'head', closed=True, flip=True, thick=.006)
            if reg2:
                for i in range(0, 72, 9): self.ball(reg2, G[1, i] + (G[1, i] - c) * [.05, 0, .05] - [0, .011, 0], (.008, .01, .008), n=8)
        if tilt:
            R = axis_rot([1, 0, 0], tilt)
            for p in self.parts[n0:]: p['P'] = (p['P'] - c) @ R.T + c; p['N'] = p['N'] @ R.T

    def helmet(self, kind, reg, dark=None, trim=None):
        e = self.eye; top = self.crown_top()
        c, rx, rz = self.head_fit(e[1] + .03)
        self.hair = None
        if kind == 'kettle':
            cc = np.array([0, e[1] + .035, c[2]])
            self.dome(reg, cc, (rx + .02, top - cc[1] + .035, rz + .02), 0, 1.6, rows=10, cols=32, shape=lambda th, ph: 1 + .06 * np.exp(-(np.sin(ph) / .15) ** 2))
            ang = np.linspace(0, 2 * math.pi, 41)
            G = np.array([np.stack([np.sin(ang) * (rx + .02 + .06 * t), cc[1] - .03 * t + 0 * ang, cc[2] + np.cos(ang) * (rz + .02 + .06 * t)], 1) for t in (0, .5, 1)])
            self.grid(G, reg, 'head', closed=True, out=cc - [0, 1, 0], thick=.006); return
        c = np.array([0, e[1] - .01, c[2] + .005]); R = np.array([max(rx, .08) + .022, top - c[1] + .03, rz + .035])
        self.nohead = True
        if kind == 'knight':
            def shp(th, ph):
                keel = .22 * np.maximum(np.cos(ph), 0) ** 6 * sstep(1.2, 1.9, th)
                crest = .07 * np.exp(-(np.sin(ph) / .12) ** 2) * (th < 1.4)
                return 1 + keel + crest + .35 * np.maximum(th - 2.0, 0) ** 1.5
            self.dome(reg, c, R, 0, 2.55, shape=shp, rows=20, cols=40)
            for a0, a1 in ((.12, 1.05), (-1.05, -.12)): self.dome(dark, c, R * 1.012, 1.5, 1.6, a0, a1, rows=2, cols=12, shape=shp, two=False)
            self.dome(trim or reg, c, R * 1.02, 1.4, 1.47, -1.3, 1.3, rows=2, cols=20, shape=shp, two=False)
            for i in range(4):
                for sg in (1, -1):
                    a, b = 1.95 + (i % 2) * .12, sg * (.35 + i * .13)
                    self.dome(dark, c, R * 1.012, a, a + .05, b - .03, b + .03, rows=2, cols=3, shape=shp, two=False)
        else:  # a sealed, swept-back combat helmet
            def shp(th, ph):
                fr = np.maximum(np.cos(ph), 0)
                jaw = .5 * np.maximum(th - 1.8, 0) ** 1.2 * (.6 + .6 * fr)
                return 1 + .12 * np.maximum(-np.cos(ph), 0) * np.exp(-((th - 1.2) / .5) ** 2) + .08 * fr ** 3 * sstep(1.7, 2.1, th) + jaw + .04 * np.exp(-((th - 1.25) / .06) ** 2) * fr
            R = R * [1.06, .95, 1.0]
            self.dome(reg, c, R, 0, 2.5, shape=shp, rows=22, cols=36)
            self.dome(dark, c, R * 1.015, 1.32, 1.72, -1.2, 1.2, rows=6, cols=20, shape=shp, two=False)
            if trim: self.dome(trim, c, R * 1.022, 1.5, 1.55, -.8, .8, rows=2, cols=16, shape=shp, two=False)
            for sg in (1, -1): self.ball(reg, c + [sg * R[0], -.02, -.01], (.02, .04, .04))
        nc = self.neck_fit(self.nk + .02)[0]
        self.tube(reg, [c + [0, -.06, -.01], [0, self.nk + .02, nc[2]], [0, self.nk - .05, nc[2]]], [.06, .058, .09], np.array([onehot('head'), mixw(neck=.6, chest2=.4), onehot('chest2')]), 16, up=(0, 0, 1))

    def hood(self, reg, open_=.8, deep=.03, snug=False, peak=.03):
        e = self.eye; top = self.crown_top()
        c, rx, rz = self.head_fit(e[1] + .03)
        c = np.array([0, e[1] - .005, c[2] - .005])
        g = .012 if snug else .03
        if snug: deep = peak = 0
        rad = np.array([max(rx, .078) + g, top - c[1] + g, rz + g + .005])
        nc = self.neck_fit(self.nk + .02)[0]
        rows, cols = 28, 48; G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        edge = np.exp(-(np.minimum(np.arange(cols), cols - 1 - np.arange(cols)) / 6) ** 2)
        # the surface of the shoulders, seen from a point inside the chest
        T = self.bP.reshape(-1, 3, 3)[(wsum(self.tW, ('chest', 'chest2', 'clavL', 'clavR', 'uaL', 'uaR', 'neck')) > .5) & (np.abs(self.tP[:, 0]) < .3)]
        S = np.concatenate([T[:, 0] * i / 4 + T[:, 1] * j / 4 + T[:, 2] * (4 - i - j) / 4 for i in range(5) for j in range(5 - i)])
        o = np.array([0, self.nk - .16, nc[2] + .01])
        D = S - o; dist = np.linalg.norm(D, axis=1); tree = cKDTree(D / dist[:, None])
        def shell(d):
            _, i = tree.query(d, k=12); return dist[i].max(1)
        y1 = c[1] + math.cos(1.75) * rad[1]
        for r in range(rows):
            t = r / (rows - 1)
            if t < .5:   # over the skull
                th = t / .5 * 1.75; op = open_ * sstep(.45, 1.15, th)
                ang = np.linspace(op, 2 * math.pi - op, cols)
                sr = math.sin(min(th, 1.57)) ** .85; bk = np.maximum(-np.cos(ang), 0)
                G[r] = np.stack([np.sin(ang) * rad[0] * sr, c[1] + math.cos(th) * rad[1] + peak * bk * math.sin(th * 1.5) * .5,
                                 c[2] + np.cos(ang) * rad[2] * sr - peak * bk * math.sin(th) + deep * edge * (op / open_)], 1)
                W[r, :, 5] = 1
            else:        # down over the neck and out across the shoulders
                u = (t - .5) / .5; op = open_ * (1 - (sstep(.05, .6, u) if snug else sstep(.15, .72, u)))
                ang = np.linspace(op, 2 * math.pi - op, cols)
                sx, sz = np.sin(ang), np.cos(ang); bk = np.maximum(-sz, 0)
                k = np.interp(u, [0, .4, 1], [1, .8 if snug else .9, .9 if snug else 1.05])
                yy = y1 + (self.nk - .03 - y1) * min(u / .6, 1)
                cz = c[2] + (nc[2] - c[2]) * min(u / .6, 1)
                neck = np.stack([sx * rad[0] * k, np.full(cols, yy), cz + sz * rad[2] * k + (deep * edge - peak * bk) * (1 - sstep(0, .5, u))], 1)
                el = 1.25 - u * ((.5 if snug else .6) + (.2 if snug else .5) * np.abs(sz) ** 2)
                d = np.stack([sx * np.cos(el), np.sin(el), sz * np.cos(el)], 1)
                pad = .008 if snug else .01 + .005 * u * (1 + np.sin(ang * 10)) * np.abs(sz)
                lie = o + d * (shell(d) + pad)[:, None]
                lay = sstep(.3, .75, u)
                G[r] = neck + (lie - neck) * lay
                w = sstep(0, .6, u); W[r, :, 5] = 1 - w; W[r, :, 4] = w * (1 - u); W[r, :, 3] = w * u
                if lay > 0: W[r] = W[r] * (1 - lay) + self.nearest_w(G[r], ('chest', 'chest2', 'clavL', 'clavR', 'neck', 'uaL', 'uaR'), 16) * lay
        for _ in range(3):
            G[15:-1] = (G[15:-1] * 2 + G[14:-2] + G[16:]) / 4
            G[16:, 1:-1] = (G[16:, 1:-1] * 2 + G[16:, :-2] + G[16:, 2:]) / 4
        G[1:-1] = (G[1:-1] * 2 + G[:-2] + G[2:]) / 4
        self.grid(G, reg, W, flip=True, thick=.008, inner=.45)
        if not snug:  # a rolled hem around the face
            rr = [r for r in range(rows) if .17 < r / (rows - 1) < .86]
            self.tube(reg, np.concatenate([G[rr[::-1], 0], G[rr, -1]]), .011, np.concatenate([W[rr[::-1], 0], W[rr, -1]]), 8, up=(0, 0, 1), cap=True)
        self.hair = None; self.hooded = not snug

    def cowl(self, reg):
        """A hood thrown back, bunched behind the neck."""
        c, rx, rz = self.neck_fit(self.nk + .02)
        ang = np.linspace(.5, 2 * math.pi - .5, 33); bk = np.maximum(-np.cos(ang), 0)
        pts = np.stack([np.sin(ang) * (rx + .04), self.nk - .01 + .03 * bk - .03 * np.maximum(np.cos(ang), 0), c[2] + np.cos(ang) * (rz + .04)], 1)
        self.tube(reg, pts, .02 + .035 * bk, 'chest2', 12, cap=True, flat=.8)
        self.ball(reg, (0, self.nk - .08, c[2] - rz - .07), (.11, .13, .05), 'chest2', 16)

    def glasses(self, reg, w=.024, h=.018, r=.0022, square=.6):
        e = self.eye; P = self.hP
        near = P[(np.abs(P[:, 0]) < .012) & (np.abs(P[:, 1] - e[1]) < .012)]
        zf = max((near[:, 2].max() if len(near) else e[2] + .03) + .002, e[2] + .026)
        rx = self.head_fit(e[1] + .03)[1]
        a = np.linspace(0, 2 * math.pi, 29); sq = lambda v: np.sign(v) * np.abs(v) ** square
        for sg in (1, -1):
            cx = sg * (e[0] + .002)
            self.tube(reg, np.stack([cx + sq(np.cos(a)) * w, e[1] - .002 + sq(np.sin(a)) * h, zf - .006 * (sg * sq(np.cos(a)) * .5 + .5)], 1), r, 'head', 6, up=(0, 0, 1))
            o = [cx + sg * w, e[1] + .006, zf - .006]
            self.tube(reg, spline([o, [sg * (rx + .006), e[1] + .008, e[2] - .03], [sg * (rx + .004), e[1] + .004, e[2] - .1], [sg * (rx - .004), e[1] - .02, e[2] - .125]], 10), r * .9, 'head', 5)
        self.tube(reg, spline([[-(e[0] - w + .002), e[1] + .004, zf], [0, e[1] + .009, zf + .004], [e[0] - w + .002, e[1] + .004, zf]], 6), r * .9, 'head', 5)

    def queue(self, reg, tie, L=.3):
        c, rx, rz = self.head_fit(self.eye[1] + .02)
        b = np.array([0, self.eye[1] + .04, c[2] - rz + .01]); t = np.linspace(0, 1, 16)
        P = spline([b, b + [0, .01, -.05], b + [0, -.08, -.08], b + [0, -L * .7, -.07], b + [0, -L, -.09]], 16)
        W = np.array([mixw(head=1 - k, chest2=k) for k in sstep(.3, 1, t)])
        self.tube(reg, P, np.interp(t, [0, .1, .4, 1], [.018, .02, .017, .004]) * (1 + .12 * np.sin(t * 60)), W, 10, up=(1, 0, 0), sway=t * .5)
        self.tube(tie, P[1:3], .023, 'head', 10, up=(1, 0, 0))

    def gear(self, which, color=None, kind='metal', rough=None):
        P, N, UV, W = self.raw.extra(which)
        if not len(P): return
        im = arr(self.raw.image('extra', size=512, which=which))
        if color:
            L = lum(im); im = hexc(color) * np.clip(L / (np.median(L) + 1e-3), .4, 1.8)[..., None]
        self.hair = None; self.kind['extra'] = (kind, rough)
        self.put('extra', im, gloss=MAT[kind][2]); self.add(P, N, remap(UV, 'extra', .01), W, kind, rough=rough)

    # ------------------------------------------------------------ output
    def pre_save(self): pass
    def post_save(self): pass

    def save(self, name, scale=1.0, res=1.0, legs=1.0, q=82, lod=.3):
        self.pre_save()
        texel = lambda UV, n: (lambda t: (np.clip(((1 - t[:, 1]) * n).astype(int), 0, n - 1), np.clip((t[:, 0] * n).astype(int), 0, n - 1)))(UV.reshape(-1, 3, 2).mean(1))
        cls = np.full(len(self.tP), self.bmat, object)
        cls[(self.tP[:, 1] < self.hy + .065) & (wsum(self.tW, HANDS + ARMS) < .5)] = self.lmat
        cls[(wsum(self.tW, FEET) > .5) | (self.tP[:, 1] < self.boot_h)] = self.fmat
        cls[self.skinm[texel(self.bUV, BS)] > .5] = 'skin'
        cls[wsum(self.tW, HANDS) > .5] = self.glove or ('leather' if self.raw.name.startswith('Military') else 'skin')
        for m, k in self.layers: cls[m[texel(self.bUV, BS)]] = k
        if self.keep.any(): self.put('body', self.bimg, self.bn, self.dye, self.bgloss)
        else: self.dye[:] = 0
        dyed = bool(self.dye.max() > 0 or self.dyeA.max() > 0)
        bW = self.body_weights()
        for k in sorted(set(cls[self.keep])):
            c = np.repeat(self.keep & (cls == k), 3)
            self.add(self.bP[c], self.bN[c], remap(self.bUV[c], 'body'), bW[c], k, rough=self.brough.get(k), fur=self.bfur[c] if self.bfur is not None else 0.)
        zone = None
        if not self.nohead:
            self.put('head', self.himg, self.hn, 0, np.where(self.inner, .6, self.hgloss * (1 - self.hairm * .7)))
            tx = texel(self.hUV, HS)
            hc = np.where(self.hisle == 2, 'eye', np.where(self.hisle == 1, 'plain', np.where(self.hairm[tx] > .6, 'hair', self.hskin))).astype(object)
            rough = None
            if self.neckm.max() > .5:   # the edge of the cloth is drawn per texel, so every triangle it touches carries the mask
                dyed_neck = self.neckdye.max() > .5
                cover = np.clip(self.neckdye if dyed_neck else self.neckm, 0, 1).astype(np.float32)
                ids, seen = raster_smooth(self.hUV, np.repeat(np.arange(len(hc), dtype=np.float32)[:, None], 3, 0), HS)
                hit = np.unique(np.round(ids[..., 0][seen & (ndimage.maximum_filter(cover, 9) > .02)]).astype(int))
                hit = hit[(hc[hit] == 'skin') & self.hkeep[hit] & (self.hisle[hit] == 0)]
                if len(hit):
                    hc[hit] = 'dyed' if dyed_neck else 'collar'
                    zone = ndimage.binary_dilation(seen & np.isin(np.round(ids[..., 0]).astype(int), hit), iterations=6)
                    at = (np.clip(((1 - self.hUV[:, 1]) * HS).astype(int), 0, HS - 1), np.clip((self.hUV[:, 0] * HS).astype(int), 0, HS - 1))
                    rough = ndimage.gaussian_filter(self.gloss[:HS, :HS], 6)[at]
            for m, k in self.hlayers: hc[m[tx] & (self.hisle == 0)] = k
            ao = np.ones(len(self.hP))
            if self.hooded: ao = .6 + .4 * sstep(-.08, .03, self.hP[:, 2] - self.eye[2]) * sstep(.08, .0, self.hP[:, 1] - self.eye[1])
            if self.hao is not None: ao = ao * self.hao
            hW = self.head_weights()
            for k in sorted(set(hc)):
                c = np.repeat((hc == k) & self.hkeep, 3)
                if not c.any(): continue
                self.add(self.hP[c], self.hN[c], remap(self.hUV[c], 'head'), hW[c], k, S=self.hS[c], ao=ao[c] * (.6 if k == 'plain' else 1),
                         fur=self.hfur[c] if self.hfur is not None else 0., rough=self.hrough.get(k))
                if k in ('dyed', 'collar'): self.parts[-1]['rough'] = rough[c]
            if self.hair is not None:
                h = self.hairimg.copy(); m = h[..., 3] > .3
                if m.any(): h[..., :3] = fill(h[..., :3], m)
                self.put('hair', h)
                P, N, UV, W = self.hair
                # cards are lit as one mass, with normals pointing out from the skull
                c, R = self.skull(); o = norm((P - c) / R)
                N2 = norm(o * .8 + N * np.sign((N * o).sum(1, keepdims=True) + 1e-6) * .2)
                if self.hairbone: W = np.broadcast_to(onehot(self.hairbone), (len(P), nbones())).copy()
                self.add(P, N2, remap(UV, 'hair', .01), W, 'hair', True, S=self.hairS)
        self.post_save()
        J, eye = self.J.copy(), self.eye.copy()
        if legs != 1: self.prop = {**(self.prop or {}), 'legs': legs}
        if self.prop: J, eye = self.reproportion(J, eye, **self.prop)
        self.finish(name, J, eye, scale, res, dyed, zone, cover if zone is not None else None, q, lod)

    brough = {}; hrough = {}; bfur = None; hfur = None; hskin = 'skin'; hlayers = (); hao = None; hairbone = None; fingers = True; headfix = None

    def body_weights(self):
        """Index fingers get bones of their own, so that a hand can point."""
        if not self.fingers or not self.keep.any() or self.bI.max() < .3: return self.bW
        for s in 'LR':
            self.bone('idx' + s, 'hand' + s, self.J[B['fing' + s]]); self.bone('idx2' + s, 'idx' + s, self.J[B['fing2' + s]])
        W = widen(self.bW, nbones()).copy()
        for i, (s, a, b) in enumerate((('L', 'fing', 'idx'), ('L', 'fing2', 'idx2'), ('R', 'fing', 'idx'), ('R', 'fing2', 'idx2'))):
            t = np.minimum(W[:, B[a + s]], self.bI[:, i]); W[:, B[a + s]] -= t; W[:, XB[b + s]] += t
        return W

    def head_weights(self): return self.hW if self.headfix is None else self.headfix(self.hP, self.hW)

    def reproportion(self, J, eye, head=1.0, legs=1.0, arms=1.0, torso=1.0, neck=1.0, width=1.0, hands=1.0, feet=1.0, depth=None, thick=1.0):
        """Rescale the skeleton and carry the skin along: a bigger head, shorter legs and so on."""
        depth = width if depth is None else depth
        S = np.ones((NB, 3)); S[:4] = [width, torso, depth]
        S[4] = [1 + (head - 1) * .4, neck, 1 + (head - 1) * .4]; S[5] = head
        for s in 'LR':
            S[B['clav' + s]] = [width, torso, depth]
            S[B['ua' + s]] = S[B['fa' + s]] = [arms, thick, thick]
            for k in ('hand', 'fing', 'fing2'): S[B[k + s]] = hands
            S[B['th' + s]] = S[B['sh' + s]] = [thick, legs, thick]
            S[B['ft' + s]] = S[B['toe' + s]] = feet
        N = J.copy(); N[0, 1] = J[B['ftL'], 1] * feet + (J[0, 1] - J[B['ftL'], 1]) * legs
        for i in range(1, NB): N[i] = N[PAR[i]] + (J[i] - J[PAR[i]]) * S[PAR[i]]
        root = list(range(NB)) + [0] * len(self.xb)
        for i, x in enumerate(self.xb): root[NB + i] = root[x[1]]
        def move(P, W):
            out = np.zeros_like(P); tot = np.zeros(len(P))
            for i in range(W.shape[1]):
                w = W[:, i]
                if not w.any(): continue
                r = root[i]; out += w[:, None] * ((P - J[r]) * S[r] + N[r]); tot += w
            return out / np.maximum(tot, 1e-9)[:, None]
        for p in self.parts:
            p['P'] = move(p['P'], p['W'])
            if p['S'] is not None: p['S'] = p['S'] * (1 + (head - 1) * np.clip(p['W'][:, 5], 0, 1))[:, None, None]
        for i, x in enumerate(self.xb):
            r = root[NB + i]; x[2:] = list((np.array(x[2:]) - J[r]) * S[r] + N[r])
        for k, (b, *v) in self.sock.items():
            r = root[bidx(b)]; self.sock[k] = [b, *((np.array(v) - J[r]) * S[r] + N[r])]
        self.meta['hs'] = head
        return N, (eye - J[5]) * head + N[5]

    def finish(self, name, J, eye, scale, res, dyed, zone=None, cover=None, q=82, lod=.3):
        solid = [p for p in self.parts if not p['alpha'] and not p.get('ghost')]
        occ = occlusion(np.concatenate([p['P'] for p in solid]), np.concatenate([p['N'] for p in solid]), self.aocell); i = 0
        for p in solid:
            o = occ[i:i + len(p['P'])]; i += len(p['P'])
            if p.get('noocc'): continue
            p['ao'] = p['ao'] * np.where(np.isin(p['mat'], [6, 7, 8, 11, 12]), .5 + .5 * o, o)
        out = os.environ.get('CAST_OUT', f'{GAME}/assets/cast'); os.makedirs(out, exist_ok=True)
        meta = dict(self.meta)
        if self.xb: meta['extra'] = [[x[0], x[1]] + [round(float(v), 4) for v in x[2:]] for x in self.xb]
        if self.sock: meta['sock'] = {k: [bidx(v[0])] + [round(float(c), 4) for c in v[1:]] for k, v in self.sock.items()}
        if self.furcoat: meta['coat'] = self.furcoat
        if 'h' not in meta: meta['h'] = round(float(eye[1] + .12 * meta.get('hs', 1) + meta.pop('hover', 0)), 3)
        write_fig(f'{out}/{name}.bin', self.parts, J, eye, self.female, scale, dyed, self.shapes, meta, lod)
        # the third channel of the normal map: gloss on the head; elsewhere the dye mask, or gloss when nothing is dyed
        aux = np.where(dyed, self.dyeA, self.gloss)
        if not meta.get('dyeAll'): aux[:HS, :HS] = self.gloss[:HS, :HS]
        if zone is not None: aux[:HS, :HS] = np.where(zone, cover, aux[:HS, :HS])
        has_a = any(p['alpha'] for p in self.parts)
        size = lambda k: (int(AW * k) // 4 * 4, int(AH * k) // 4 * 4)
        im = img(self.col if has_a else self.col[..., :3])
        if res != 1: im = im.resize(size(res), Image.LANCZOS)
        im.save(f'{out}/{name}.webp', quality=q, method=5, exact=True)
        img(np.concatenate([self.nrm, aux[..., None]], -1)).resize(size(res * .625), Image.LANCZOS).save(f'{out}/{name}_n.webp', quality=78, method=5)
    aocell = .025


def delta(a):
    """Channel-major differences, zigzag coded with low bytes ahead of high bytes."""
    d = np.diff(np.asarray(a).astype(np.int64).T, axis=1, prepend=0).ravel()
    d = ((d + 32768) % 65536) - 32768
    z = ((d << 1) ^ (d >> 63)).astype(np.uint16)
    return np.concatenate([(z & 255).astype(np.uint8), (z >> 8).astype(np.uint8)])


def simplify_index(P, UV, I, share):
    """A coarser index over the same vertices, for crowds and distance."""
    import fast_simplification
    F = np.asarray(I).reshape(-1, 3)
    used = np.unique(F)
    # weld only the solid surface
    _, first, inv0 = np.unique(np.round(P[used] * 2000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = np.full(len(P), -1); inv[used] = inv0.ravel(); V = P[used[first]].astype(np.float32); W = inv[F]
    ok = (W[:, 0] != W[:, 1]) & (W[:, 1] != W[:, 2]) & (W[:, 0] != W[:, 2])
    F, W = F[ok], W[ok].astype(np.int32)
    _, _, col = fast_simplification.simplify(V, W, target_reduction=1 - share, return_collapses=True)
    Q, _, mp = fast_simplification.replay_simplification(V, W, col)
    G = mp[W]
    keep = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])
    F, G = F[keep], G[keep]
    # islands of the texture: vertices joined through shared texture coordinates
    _, uvi = np.unique(np.column_stack([inv[used], np.round(UV[used] * 4000)]).astype(np.int64), axis=0, return_inverse=True)
    uvi = uvi.ravel(); key = np.full(len(P), -1); key[used] = uvi
    A = key[np.asarray(I).reshape(-1, 3)]
    e = np.concatenate([A[:, :2], A[:, 1:]])
    nk = uvi.max() + 1
    _, comp = connected_components(sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (nk, nk)), directed=False)
    isl = np.full(len(P), -1); isl[used] = comp[uvi]
    # one point stands for each cluster, so that no cracks open; prefer points that sit on several islands
    pairs = np.unique(np.column_stack([inv[used], isl[used]]), axis=0)
    cover = np.bincount(pairs[:, 0], minlength=len(V))
    cost = np.linalg.norm(V - Q[mp], axis=1) - .004 * np.minimum(cover, 3)
    rep = np.full(len(Q), -1)
    o = np.argsort(-cost); rep[mp[o]] = o
    at = {}
    for v in used[rep[mp[inv[used]]] == inv[used]]: at.setdefault(inv[v], []).append(v)
    at = {k: np.array(v) for k, v in at.items()}
    out = F.copy()
    for t in range(len(F)):
        for k in range(3):
            v = F[t, k]; cand = at[rep[G[t, k]]]
            if len(cand) == 1: out[t, k] = cand[0]; continue
            d = ((UV[cand] - UV[v]) ** 2).sum(1) + (isl[cand] != isl[v])
            out[t, k] = cand[np.argmin(d)]
    return out.ravel()


def write_fig(path, parts, J, eye, female, scale, dyed, shapes, extra, lod=.3):
    parts = sorted(parts, key=lambda p: p['alpha'])
    cat = lambda k: np.concatenate([p[k] for p in parts])
    nb = max(p['W'].shape[1] for p in parts)
    P, N, UV = cat('P'), cat('N'), cat('UV'); W = np.concatenate([widen(p['W'], nb) for p in parts])
    K = len(shapes)
    S = np.concatenate([p['S'] if p['S'] is not None else np.zeros((len(p['P']), K, 3), np.float32) for p in parts])
    n_op = sum(len(p['P']) for p in parts if not p['alpha'])
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = (np.round(w * 51) * 5).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    q8 = lambda v, n=255: np.round(np.clip(v, 0, 1) * n) * (255 // n)
    rec = np.zeros(len(P), [('p', '<i2', 3), ('n', 'i1', 3), ('m', 'u1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4), ('c', 'u1', 4)])
    sc = max(2.5, float(np.ceil(np.abs(P).max() * 2 + .1) / 2))
    rec['p'] = np.round(P / sc * 8191); rec['n'] = np.round(N * 63) * 2
    rec['m'] = np.stack([q8(cat('rough')), cat('mat'), q8(cat('sway'), 51), q8(cat('ao'), 51)], 1)
    rec['uv'] = np.round(np.clip(UV, 0, 1) * 8191); rec['j'] = idx; rec['w'] = w8
    hasc = any(p.get('C') is not None or p['fur'].any() for p in parts)
    if hasc:
        C = np.concatenate([p['C'] if p.get('C') is not None else np.ones((len(p['P']), 3)) for p in parts])
        rec['c'] = np.concatenate([np.round(np.clip(C, 0, 1) * 255), q8(cat('fur'), 51)[:, None]], 1)
    _, first, inv = np.unique(rec.view(f'V{rec.dtype.itemsize}'), return_index=True, return_inverse=True)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    src = first[order]; v = rec[src]; I = rank[inv.ravel()]
    assert len(v) < 65536, len(v)
    pk = Pack()
    meta = {'J': np.round(J, 4).ravel().tolist(), 'eye': np.round(eye, 3).tolist(), 'f': int(female), 'sc': sc, 's': scale, 'n': len(v), 'dyed': int(dyed),
            'z': 1, 'p': pk.add(delta(v['p'])), 'nr': pk.add(v['n'].T), 'mt': pk.add(v['m'].T), 'uv': pk.add(delta(v['uv'])),
            'j': pk.add(v['j'].T), 'w': pk.add(v['w'].T), 'i': pk.add(delta(I[:, None].astype('<i4'))), 'op': n_op, **extra}
    if hasc: meta['c'] = pk.add(v['c'].T)
    if lod and n_op > 3000:
        L = simplify_index(P[src], UV[src], I[:n_op], lod)
        meta['lod'] = pk.add(delta(L[:, None].astype('<i4'))); meta['lop'] = len(L)
    Ss = S[src]
    rng = np.maximum(np.abs(Ss).max((0, 2)), .004) * 1.01 if K else np.zeros(0)
    q = np.clip(np.round(Ss / rng[None, :, None] * 127), -127, 127).astype('i1') if K else np.zeros((len(src), 0, 3), 'i1')
    moving = np.nonzero((np.abs(Ss) > .0005).any((1, 2)) & (np.abs(q).max((1, 2)) > 1))[0] if K else []
    if len(moving):
        q[np.abs(Ss) < .0004] = 0
        meta['shapes'] = list(shapes); meta['sr'] = [round(float(r), 5) for r in rng]
        meta['si'] = pk.add(delta(moving[:, None])); meta['sd'] = pk.add(q[moving].transpose(1, 2, 0))
    pk.save(path, meta)
    print(os.path.basename(path), len(v), 'verts', len(I) // 3, 'tris', 'lod', meta.get('lop', 0) // 3, len(moving), 'moving', os.path.getsize(path) // 1024, 'K', flush=True)
