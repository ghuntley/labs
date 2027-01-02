"""The shared head: one topology and one texture layout for every face, with the face given most of the texels."""
import numpy as np
from scipy.spatial import cKDTree
from common import *
from mh import DATA, SYS, split, proxy, fit, carry, target
from body import body, NB, Frame
from rig import BI, NB_, wsum, onehot
from raster import bake, raster, sample, dense, occlusion
from frames import frame

# Layout of the head texture, in 0..1 with v down: (x, y, w, h)
FACE = (0.0, 0.0, 1.0, 0.80)
NECK = (0.0, 0.80, 0.56, 0.20)
EYE = (0.56, 0.80, 0.20, 0.20)
TEETH = (0.76, 0.80, 0.24, 0.12)
MOUTH = (0.76, 0.92, 0.12, 0.08)
LASH = (0.88, 0.92, 0.12, 0.08)


def into(uv, r, pad=0.006):
    x, y, w, h = r; return np.stack([x + pad + uv[:, 0] * (w - 2 * pad), y + pad + uv[:, 1] * (h - 2 * pad)], 1)


def rect(r, S):
    x, y, w, h = r; return slice(int(round(y * S)), int(round((y + h) * S))), slice(int(round(x * S)), int(round((x + w) * S)))


class Head:
    def __init__(self):
        B = self.B = body(); F = self.F = frame('m'); v = F.v
        lab = components(B.TU, len(B.b.vt)); tl = lab[B.TU[:, 0]]; cen = v[B.T].mean(1)
        cnt = np.bincount(tl)
        def find(pred):
            return [l for l in range(len(cnt)) if cnt[l] and pred(cen[tl == l].mean(0), cnt[l])]
        face = max(find(lambda c, n: c[1] > 1.6 and abs(c[0]) < .01), key=lambda l: cnt[l])
        mouth = [l for l in find(lambda c, n: c[1] > 1.55 and abs(c[0]) < .01) if l != face][0]
        torso = max(range(len(cnt)), key=lambda l: cnt[l])
        self.torso = torso; self.tl = tl
        L = sorted(loops(B.T[tl == face]), key=lambda l: -len(l))
        self.rim = L[0]; self.mlip = L[1]; eyes = sorted(L[2:], key=lambda l: -v[l, 0].mean()); self.elid, self.elidR = eyes
        # the neck, down to where a collar hides it
        nk = F.J['neck']
        cut = nk[1] - .06 - .3 * np.maximum(cen[:, 2] - nk[2], 0)
        neck = (tl == torso) & (cen[:, 1] > cut) & (np.abs(cen[:, 0]) < .085) & (cen[:, 2] > nk[2] - .13)
        # keep only the piece joined to the head
        nt = B.T[neck]; cl = components(nt, NB); keep = cl[nt[:, 0]] == cl[self.rim[0]]
        idx = np.where(neck)[0][keep]; neck = np.zeros(len(tl), bool); neck[idx] = True
        # tidy the ragged edge: drop triangles hanging by one side, fill single notches
        for _ in range(3):
            e, cnt = edges(B.T[neck]); open_ = set(map(tuple, e[cnt == 1]))
            cand = np.where((tl == torso) & (cen[:, 1] > nk[1] - .15) & (np.abs(cen[:, 0]) < .15))[0]
            for i in cand:
                a, b, c = B.T[i]; k = sum(((min(p, q), max(p, q)) in open_) for p, q in ((a, b), (b, c), (c, a)))
                if neck[i] and k >= 2: neck[i] = False
                elif not neck[i] and k >= 2: neck[i] = True
        self.sel = {'face': tl == face, 'mouth': tl == mouth, 'neck': neck}
        self.sockets = (tl != face) & (tl != mouth) & (tl != torso) & (cen[:, 1] > 1.6)
        self.covered = self.sel['face'] | self.sel['mouth'] | neck | self.sockets

        src, uv0, T, part = [], [], [], []; off = 0
        # face: stand the stock island upright and magnify its middle
        s, u, t = split(B.T[self.sel['face']], B.TU[self.sel['face']], B.b.vt)
        q = np.stack([.5 - u[:, 1], u[:, 0]], 1)   # stock +u runs down the face
        self.uv0 = u
        c = q[np.argmin(np.linalg.norm(v[s] - (F.eye + [0, -.03, .03]), axis=1))]
        d = q - c; r = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        R0 = .10; g = 2.2
        r2 = np.where(r < R0, r * g, R0 * g + (r - R0) * .75)
        # soften the knee
        k = np.linspace(0, 1, 2000); dens = .75 + (g - .75) * sstep(R0 * 1.5, R0 * .7, k); cum = np.concatenate([[0], np.cumsum(dens[1:] * (k[1] - k[0]))])
        q2 = d / r * np.interp(r, k, cum)
        lo, hi = q2.min(0), q2.max(0); q2 = (q2 - lo) / (hi - lo)
        self.aspect = (hi - lo)[0] / (hi - lo)[1]
        src.append(s); uv0.append(u); T.append(t); self.fuv = into(q2, FACE); part.append(np.zeros(len(s), int)); off += len(s)
        uvs = [self.fuv]
        # neck: unrolled about its axis, seam at the back
        nt = B.T[neck]; cz = nk[2] + .02
        ang = np.arctan2(v[:NB, 0], v[:NB, 2] - cz)
        s, u, t = split(nt, B.TU[neck], B.b.vt)
        a = ang[s].copy(); ta = a[t]; wrap = np.ptp(ta, axis=1) > np.pi
        extra = {}
        s2, u2, a2 = list(s), list(u), list(a)
        for ti in np.where(wrap)[0]:
            for j in range(3):
                i = t[ti, j]
                if a[i] < 0:
                    if i not in extra: extra[i] = len(s2); s2.append(s[i]); u2.append(u[i]); a2.append(a[i] + 2 * np.pi)
                    t[ti, j] = extra[i]
        s, u, a = np.array(s2), np.array(u2), np.array(a2)
        yy = v[s, 1]; nuv = np.stack([(a - a.min()) / np.ptp(a), 1 - (yy - yy.min()) / np.ptp(yy)], 1)
        src.append(s); uv0.append(u); T.append(t + off); uvs.append(into(nuv, NECK)); part.append(np.ones(len(s), int)); off += len(s)
        s, u, t = split(B.T[self.sel['mouth']], B.TU[self.sel['mouth']], B.b.vt)
        src.append(s); uv0.append(u); T.append(t + off); uvs.append(into((u - u.min(0)) / np.ptp(u, 0), MOUTH)); part.append(np.full(len(s), 2)); off += len(s)
        self.src, self.uv0, self.T, self.uv, self.part = np.concatenate(src), np.concatenate(uv0), np.concatenate(T), np.concatenate(uvs), np.concatenate(part)
        self.n = len(self.src)
        self.W = B.W[self.src].copy()
        # welded topology for smoothing
        self.weld, wi = np.unique(self.src, return_inverse=True); self.wi = wi; self.WT = wi[self.T]
        self.A = adjacency(self.WT, len(self.weld))
        self.base = max(loops(self.WT), key=len); self.base = self.weld[self.base]
        self.marks(F)
        # which side of the mouth each vertex is on, and how near the seam
        i, d = target('jawOpen'); j = np.zeros(len(B.b.v)); j[i] = -d[:, 1]; self.lower = np.clip(j / j[self.mlip].max(), 0, 1)
        dist = cKDTree(v[self.mlip]).query(v[:NB])[0]
        self.seam = sstep(.008, .001, dist) * sstep(.026, .018, np.abs(v[:NB, 0]))

    def seal(self, v):
        """Brings the lips together where the stock mesh leaves them parted."""
        v = v.copy(); k = np.ptp(v[self.mlip, 0]) / .05
        v[:NB, 1] += np.where(self.lower[:NB] > .5, 1, -1) * self.seam * .0011 * k
        return v

    def marks(self, F):
        self.M = self.measure(F.v, F.eye[1]); return self.M

    def measure(self, v, ey):
        m = {}
        for nm, l, sg in (('L', self.elid, 1), ('R', self.elidR, -1)):
            q = v[l]; m['in' + nm] = q[np.argmin(q[:, 0] * sg)]; m['out' + nm] = q[np.argmax(q[:, 0] * sg)]
            mid = q[np.abs(q[:, 0] - q[:, 0].mean()) < .004]; m['up' + nm] = mid[mid[:, 1].argmax()]; m['dn' + nm] = mid[mid[:, 1].argmin()]
        q = v[self.mlip]; m['mL'] = q[q[:, 0].argmax()]; m['mR'] = q[q[:, 0].argmin()]; m['mC'] = q[np.abs(q[:, 0]) < .003].mean(0)
        fv = v[np.unique(self.src[self.part == 0])]; mid = fv[np.abs(fv[:, 0]) < .002]
        nz = mid[(mid[:, 1] < ey) & (mid[:, 1] > m['mC'][1])]; m['nose'] = nz[nz[:, 2].argmax()]
        ch = mid[(mid[:, 1] < m['mC'][1] - .02)]; m['chin'] = ch[(ch[:, 2] - ch[:, 1]).argmax()]
        return m

    def maps(self, S, F=None):
        """Per-texel position, normal, stock uv and part."""
        F = F or self.F
        A = np.concatenate([F.v[self.src], F.n[self.src], self.uv0, self.part[:, None]], 1)
        o, m = bake(self.uv, self.T, A, S)
        return dict(p=o[..., :3], n=norm(o[..., 3:6]), uv0=o[..., 6:8], part=np.round(o[..., 8]).astype(int), cov=m)

    def mask(self, name, maps, S=2048):
        return sample(load(f'{DATA}/textures/mpfb_{name}.jpg', S, 'L'), maps['uv0']) * (maps['part'] == 0)


def lr(k, w=1., side='LR'):
    return {k + ('Left' if s == 'L' else 'Right'): w for s in side}


U = 'expression/units/caucasian/'


def mu(k, w=1., side='LR'):
    """Stock units; their 'left' is the viewer's left."""
    return {U + k.replace('%', 'right' if s == 'L' else 'left'): w for s in side}


def one(k, w=1.): return {U + k: w}


# Shapes every face carries. Moods and speech are mixed from these at runtime (js/perform/).
SHAPES = {
    'blink': lr('eyeBlink'),
    'aa': {'viseme_aa': 1.0, 'jawOpen': .1},
    'oh': {**one('mouth-open', .35), **one('mouth-protusion', .5), 'mouthFunnel': .5, **one('mouth-pursing', .3)},
    'oo': {**one('mouth-pursing', .8), **one('mouth-protusion', .6), 'mouthPucker': .4},
    'ee': {'viseme_E': 1.2, **one('mouth-retraction', .5), **one('mouth-parling', .4)},
    'ff': {'viseme_FF': 1.2},
    'jaw': {'jawOpen': .6},
    'smileL': {**lr('mouthSmile', .9, 'L'), **lr('cheekSquint', .7, 'L')},
    'smileR': {**lr('mouthSmile', .9, 'R'), **lr('cheekSquint', .7, 'R')},
    'frown': {**lr('mouthFrown', 1.0), **one('mouth-depression', .8)},
    'press': {**one('mouth-compression', .8), **lr('mouthPress', .6)},
    'stretch': {**one('mouth-depression-retraction', .8), **lr('mouthLowerDown', .5)},
    'sneer': {**mu('nose-%-elevation', .8), **lr('mouthUpperUp', .6), **lr('noseSneer', .5)},
    'sneerL': {**mu('nose-%-elevation', .7, 'L'), **lr('mouthUpperUp', 1.0, 'L')},
    'browDown': {**mu('eyebrows-%-down', 1.0), **lr('browDown', .5)},
    'browIn': {**mu('eyebrows-%-inner-up', 1.0), 'browInnerUp': .4},
    'browUpL': {**mu('eyebrows-%-up', .9, 'L'), **lr('browOuterUp', .4, 'L')},
    'browUpR': {**mu('eyebrows-%-up', .9, 'R'), **lr('browOuterUp', .4, 'R')},
    'wide': {**mu('eye-%-opened-up', .8), **lr('eyeWide', .4)},
    'squint': {**mu('eye-%-slit', .6), **lr('eyeSquint', .6)},
    'lookDown': lr('eyeLookDown', 1.0),
    'lookUp': lr('eyeLookUp', 1.0),
}


# The full viseme set. 'aa' is shared with the older shapes. Each carries its own opening of the jaw.
VISEMES = {
    'PP': {'viseme_PP': .6, **one('mouth-compression', .5), 'mouthRollLower': .2, 'mouthRollUpper': .1},
    'FF': {'viseme_FF': 1.1, 'mouthRollLower': .3, **lr('mouthUpperUp', .2), 'jawOpen': .03},
    'TH': {'viseme_TH': 1.3, 'jawOpen': .14, **lr('mouthLowerDown', .2), **lr('mouthUpperUp', .15)},
    'DD': {'viseme_DD': 1.2, 'jawOpen': .13, **lr('mouthStretch', .15), **lr('mouthUpperUp', .15)},
    'kk': {'viseme_kk': 1.0, 'jawOpen': .2, **lr('mouthStretch', .15)},
    'CH': {'viseme_CH': .8, 'mouthFunnel': .35, 'jawOpen': .1, **lr('mouthUpperUp', .25), **lr('mouthLowerDown', .25)},
    'SS': {'viseme_SS': 1.0, 'jawOpen': .05, **lr('mouthStretch', .2), **lr('mouthUpperUp', .2), **lr('mouthLowerDown', .25)},
    'nn': {'viseme_nn': 1.1, 'jawOpen': .15, **lr('mouthLowerDown', .15)},
    'RR': {'viseme_RR': .8, 'mouthFunnel': .3, 'mouthPucker': .2, 'jawOpen': .12},
    'E': {'viseme_E': 1.1, 'jawOpen': .2, **lr('mouthStretch', .25), **lr('mouthLowerDown', .2)},
    'I': {'viseme_I': .9, 'jawOpen': .12, **lr('mouthStretch', .35), **lr('mouthSmile', .12), **lr('mouthLowerDown', .3), **lr('mouthUpperUp', .2)},
    'O': {'viseme_O': .9, 'jawOpen': .28, 'mouthFunnel': .45, **one('mouth-open', .15)},
    'U': {'viseme_U': 1.0, 'jawOpen': .12, 'mouthPucker': .6, 'mouthFunnel': .35, **one('mouth-protusion', .25)},
}
SHAPES.update(VISEMES)
# How the tongue moves in each: lift of the tip, reach forward, lift of the back (metres on an adult).
TONGUE = {'TH': (.006, .014, 0), 'DD': (.011, .004, 0), 'nn': (.012, .004, 0), 'kk': (-.002, -.004, .01), 'CH': (.007, .002, .003), 'SS': (.006, .003, 0),
          'RR': (.008, -.006, .004), 'I': (.002, .002, .006), 'E': (0, 0, .003), 'aa': (-.004, -.002, 0), 'O': (-.003, -.004, .004), 'U': (0, -.006, .007),
          'tongueUp': (.014, .003, 0), 'tongueOut': (.004, .045, 0)}
# Shapes cut in two down the middle of the face.
HALVES = {}
for _n in ('blink', 'frown', 'press', 'stretch', 'sneer', 'browDown', 'browIn', 'wide', 'squint'):
    for _s in 'LR':
        if _n + _s not in SHAPES: SHAPES[_n + _s] = SHAPES[_n]; HALVES[_n + _s] = _s
for _s in 'LR':
    SHAPES['browOuter' + _s] = {**mu('eyebrows-%-extern-up', .9, _s), **lr('browOuterUp', .6, _s)}
    SHAPES['cheek' + _s] = {**lr('cheekSquint', 1.0, _s), **lr('eyeSquint', .3, _s)}
    SHAPES['puff' + _s] = {'cheekPuff': .8}; HALVES['puff' + _s] = _s
    SHAPES['lipUp' + _s] = lr('mouthUpperUp', 1.1, _s)
    SHAPES['lipDown' + _s] = lr('mouthLowerDown', 1.3, _s)
    SHAPES['dimple' + _s] = lr('mouthDimple', 1.0, _s)
SHAPES.update({
    'flare': mu('nose-%-dilatation', 1.2),
    'pucker': {'mouthPucker': 1.0, **one('mouth-pursing', .5)},
    'funnel': {'mouthFunnel': 1.0},
    'rollUp': {'mouthRollUpper': .8},
    'rollLow': {'mouthRollLower': 1.0},
    'chin': {'mouthShrugLower': 1.0, 'mouthShrugUpper': .4},
    'mouthL': {'mouthLeft': .6}, 'mouthR': {'mouthRight': .6},
    'mouthClose': {'mouthClose': .6},   # seals the lips over `jaw` at 1
    'jawL': {'jawLeft': .8}, 'jawR': {'jawRight': .8}, 'jawFwd': {'jawForward': .7},
    'tongueUp': {}, 'tongueOut': {},
    'neckTense': {**one('neck-platysma', 1.0), **lr('mouthStretch', .3)},
})
# Correctives, applied by the runtime when both of a pair are on: name -> (a, b, mix added).
CORRECTIVES = {
    'c_jawSmileL': ('jaw', 'smileL', {**lr('mouthUpperUp', .3, 'L'), **lr('mouthLowerDown', .4, 'L'), **lr('cheekSquint', .2, 'L')}),
    'c_jawSmileR': ('jaw', 'smileR', {**lr('mouthUpperUp', .3, 'R'), **lr('mouthLowerDown', .4, 'R'), **lr('cheekSquint', .2, 'R')}),
    'c_jawFrown': ('jaw', 'frown', {**lr('mouthStretch', .4), **lr('mouthLowerDown', .3)}),
    'c_browWorry': ('browDown', 'browIn', {**mu('eyebrows-%-inner-up', .3), **lr('browDown', .3)}),
    'c_jawStretch': ('jaw', 'stretch', {**lr('mouthStretch', .3), **lr('mouthUpperUp', .15)}),
}


def shape_deltas(F):
    B = F.B; x = F.v[:, 0] / F.u
    out = {}
    for k, s in list(SHAPES.items()) + [(k, c[2]) for k, c in CORRECTIVES.items()]:
        d = (B.b.shape(s) - B.b.v) * F.k
        if k in HALVES:
            e = .02 if k.startswith(('stretch', 'press', 'frown')) else .012
            d = d * (sstep(-e, e, x) if HALVES[k] == 'L' else sstep(e, -e, x))[:, None]
        out[k] = d
    return out


# ------------------------------------------------------------------ eyes, teeth, lashes
def eyeball(n=16, m=9):
    """Unit eyeball looking down +Z, mapped straight on from the front."""
    th = np.concatenate([[0], np.radians([8, 16, 24, 30, 38, 50, 68, 95, 130])])[:m + 1] if m == 9 else np.linspace(0, 2.2, m + 1)
    ph = np.linspace(0, TAU_, n + 1)
    T_, P_ = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(T_) * np.cos(P_), np.sin(T_) * np.sin(P_), np.cos(T_)], -1).reshape(-1, 3)
    r = (T_ / 2.3).ravel() * .5
    uv = np.stack([.5 + r * np.cos(P_.ravel()), .5 - r * np.sin(P_.ravel())], 1)
    bulge = 1 + .06 * sstep(.55, 0, T_.ravel())
    return d * bulge[:, None], d, uv, _gt(len(th), n + 1)


TAU_ = 2 * np.pi


def _gt(R, C):
    i, j = np.mgrid[0:R - 1, 0:C - 1]; a = (i * C + j).ravel()
    return np.concatenate([np.stack([a, a + C, a + 1], 1), np.stack([a + 1, a + C, a + C + 1], 1)])


def arch(width, depth, n=14):
    """A dental arch seen from the front: rows from gum to biting edge. Local frame, origin at the front of the bite."""
    a = np.linspace(-1.9, 1.9, n + 1)
    x = np.sin(a) * width; z = (np.cos(a) - 1) * depth * .62 - np.maximum(np.abs(a) - 1.2, 0) * depth * .5
    prof = [(-.004, .016), (0, .011), (.0008, .005), (0, 0), (-.004, .0005), (-.006, .012)]
    out = norm(np.stack([np.sin(a) / width, 0 * a, np.cos(a) / depth], 1))
    G = np.stack([np.stack([x, np.full_like(x, h), z], 1) + out * o for o, h in prof])
    uv = np.stack(np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, len(prof))), -1)
    return G.reshape(-1, 3), uv.reshape(-1, 2), _gt(len(prof), n + 1)


class HeadKit:
    """Everything in the head mesh, in one fixed order: skin, eyes, teeth, tongue. Lashes ride separately."""
    def __init__(self, H):
        self.H = H; B = H.B; F = H.F
        ev, en, euv, et = eyeball()
        if (np.cross(ev[et[20, 1]] - ev[et[20, 0]], ev[et[20, 2]] - ev[et[20, 0]]) @ en[et[20, 0]]) < 0: et = et[:, ::-1]
        self.ev, self.en, self.euv, self.et = ev, en, euv, et
        av, auv, at = arch(.026, .04)
        self.av, self.auv, self.at = av, auv, at
        tp = proxy('tongue01'); self.tongue = tp
        tt = decimate(F.f(fit(tp, F.raw)), tp['T'], 120); self.tused, self.tt = subset(tt)
        # layout
        # lashes: a strip standing off each upper lid
        self.lids = []
        for l, sg in ((H.elid, 1), (H.elidR, -1)):
            q = F.v[l]; a, b = q[np.argmin(q[:, 0] * sg)], q[np.argmax(q[:, 0] * sg)]
            t = (q[:, 0] - a[0]) / (b[0] - a[0]); mid = a[1] + (b[1] - a[1]) * t
            up = np.where((q[:, 1] > mid) & (t > .08) & (t < .97))[0]; up = up[np.argsort(t[up])]
            self.lids.append((l[up], t[up]))
        nl = sum(len(i) * 3 for i, _ in self.lids)
        self.parts = [('skin', H.n), ('eyeL', len(ev)), ('eyeR', len(ev)), ('upper', len(av)), ('lower', len(av)), ('tongue', len(self.tused)), ('lash', nl)]
        luv, lt, o = [], [], 0
        for i, t in self.lids:
            luv.append(np.stack([np.tile(t, 3), np.repeat([0, .5, 1.], len(t))], 1)); lt.append(_gt(3, len(t)) + o); o += len(t) * 3
        luv, lt = np.concatenate(luv), np.concatenate(lt); lt = np.concatenate([lt, lt[:, ::-1]])   # seen from either side
        o = 0; self.off = {}
        for k, n in self.parts: self.off[k] = o; o += n
        self.n = o
        tuv_u = into(np.stack([auv[:, 0], auv[:, 1] * .5], 1), TEETH); tuv_l = into(np.stack([auv[:, 0], .5 + auv[:, 1] * .5], 1), TEETH)
        self.uv = np.concatenate([H.uv, into(euv, EYE), into(euv, EYE), tuv_u, tuv_l, np.tile(into(np.array([[.5, .5]]), MOUTH), (len(self.tused), 1)), into(luv, LASH, .004)])
        up_t = at if self._facing(av, at) else at[:, ::-1]
        lo_t = up_t[:, ::-1]
        self.T = np.concatenate([H.T, et + self.off['eyeL'], et + self.off['eyeR'], up_t + self.off['upper'], lo_t + self.off['lower'], self.tt + self.off['tongue'], lt + self.off['lash']])
        W = np.zeros((o, NB_), np.float32); W[:H.n] = H.W; W[H.n:, BI['head']] = 1
        for s in 'LR': W[self.sl('eye' + s)] = onehot('eye' + s)
        self.W = W
        self.kind = np.zeros(o, int); self.kind[:H.n][H.part == 2] = 2; self.kind[:H.n][H.part == 1] = 5
        self.kind[self.off['eyeL']:self.off['upper']] = 1; self.kind[self.off['upper']:self.off['tongue']] = 3; self.kind[self.off['tongue']:] = 2; self.kind[self.off['lash']:] = 4
        # which helper vertices each arch follows
        self.up_i, self.lo_i = B.b.groups['helper-upper-teeth'], B.b.groups['helper-lower-teeth']

    def _facing(self, v, t):
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = v[t].mean(1) - [0, .008, -.03]
        return (fn * c).sum() > 0

    def sl(self, k): return slice(self.off[k], self.off[k] + dict(self.parts)[k])

    def place(self, v, k=1.):
        """Positions of the whole kit for body vertices v (all of them, in metres)."""
        H = self.H; B = H.B; v = H.seal(v); out = np.zeros((self.n, 3)); out[:H.n] = v[H.src]
        eyes = []
        for s, g, lid in (('L', 'helper-l-eye', H.elid), ('R', 'helper-r-eye', H.elidR)):
            e = v[B.b.groups[g]]; c = (e.min(0) + e.max(0)) / 2; r = np.ptp(e[:, 1]) / 2
            r = r * .93; c = c + [0, 0, (e[:, 2].max() - c[2]) - r - .0018 * k]
            # sit the iris in the middle of the opening
            q = v[lid]; mid = (q.min(0) + q.max(0)) / 2
            c = c + [(mid[0] - c[0]) * .6, (mid[1] - c[1]) * .7 + .0006 * k, 0]
            out[self.sl('eye' + s)] = c + self.ev * r; eyes.append((c, r))
        up, lo = v[self.up_i], v[self.lo_i]
        M = H.measure(v, eyes[0][0][1]); sc = np.ptp(up[:, 0]) / .0703
        bite = M['mC'][1] - .002 * sc; zf = M['mC'][2] - .0125 * sc
        out[self.sl('upper')] = self.av * sc * [.95, .85, 1] + [0, bite - .0025 * sc, zf]
        out[self.sl('lower')] = self.av * sc * [.9, -.75, .95] + [0, bite + .0005 * sc, zf - .003 * sc]
        out[self.sl('tongue')] = carry(self.tongue, v)[self.tused] + fit_off(self.tongue, v, H.F.k)[self.tused] - [0, .004 * sc, .004 * sc]
        out[self.sl('lash')] = self.lashes(v, eyes[0][1] / .0134)
        self.eyes = eyes
        return out

    def delta(self, d):
        """Carry a body-space delta onto the kit."""
        H = self.H; out = np.zeros((self.n, 3)); out[:H.n] = d[H.src]
        out[self.sl('upper')] = d[self.up_i].mean(0); out[self.sl('lower')] = d[self.lo_i].mean(0)
        out[self.sl('tongue')] = carry(self.tongue, d)[self.tused]
        out[self.sl('lash')] = np.concatenate([np.tile(d[i], (3, 1)) for i, _ in self.lids])
        return out

    def normals(self, P):
        H = self.H; n = np.zeros_like(P)
        w = np.zeros((len(H.weld), 3)); w[H.wi] = P[:H.n]; n[:H.n] = normals(w, H.WT)[H.wi]
        n[self.sl('eyeL')] = n[self.sl('eyeR')] = self.en
        rest = normals(P, self.T[len(H.T):]); n[self.off['upper']:] = rest[self.off['upper']:]
        n[self.sl('lash')] = norm([0, .3, 1])
        return n

    def lashes(self, v, k, L=.0055):
        out = []
        for (i, t), sg in zip(self.lids, (1, -1)):
            # the loop lies at the back of the lid's margin; lashes grow from its front edge
            bow = np.sin(np.pi * np.clip(t * .9 + .05, 0, 1)) ** .7
            q = v[i] + np.stack([0 * t, .0005 * k + 0 * t, (.002 + .0022 * bow) * k], 1); ln = (L * k * (.35 + .65 * bow))[:, None]
            d = norm(np.stack([sg * (t - .4) * .9, np.full_like(t, -.05), np.ones_like(t)], 1))
            out.append(np.concatenate([q, q + d * ln * .55, q + d * ln + [0, 1, 0] * ln * .4]))
        return np.concatenate(out)


def fit_off(p, v, k):
    s = np.ones(3)
    for ax, (a, b, d) in p['scale'].items(): s[ax] = abs(v[a, ax] - v[b, ax]) / d
    return p['off'] * s


def sparse(pk, key, d, eps=2e-4, s=1 / 40000):
    """A sparse displacement: gaps between moved vertices, then the moves."""
    i = np.where(np.abs(d).max(1) > eps)[0]
    pk.add(key + '.i', np.diff(i, prepend=0), 'u2'); pk.add(key + '.d', delta(np.round(d[i] / s)))
    return len(i)


def write_head(K, F, path):
    H = K.H; v = F.f(F.raw); P = K.place(v); N = K.normals(P); eyes = list(K.eyes); k = eyes[0][1] / .0134
    pk = Pack(frame=F.name, nv=K.n, shapes=list(SHAPES), lash=list(LASH), eyes=[e.round(4).tolist() for e, _ in eyes])
    j, w = top4(K.W)
    qpos(pk, 'p', P); pk.add('n', np.round(N * 127).T, 'i1'); pk.add('uv', delta(np.round(K.uv * 32000)))
    pk.add('j', j.T, 'u1'); pk.add('w', w.T, 'u1'); pk.add('i', delta(K.T.ravel())); pk.add('k', K.kind, 'u1')
    # how far each vertex is from the neck's foot, for blending
    lo = []
    for part, n in ((0, 1500), (1, 120), (2, 40)):
        T = H.T[H.part[H.T[:, 0]] == part]; lock = np.zeros(H.n)
        for l in loops(T): lock[l] = 1
        lo.append(decimate(P, T, n, lock))
    for s_ in 'LR':
        o = K.off['eye' + s_]; lo.append(decimate(P, K.et + o, 60))
    lo = np.concatenate(lo); pk.add('lo', delta(lo.ravel()))
    D = shape_deltas(F)
    # expressions die away at the rim, where bare skin of the body may meet the head
    hold = sstep(.0, .022 * k, cKDTree(v[H.rim]).query(v[:NB])[0])[:, None]
    pk.meta['fix'] = [[n, c[0], c[1]] for n, c in CORRECTIVES.items()]
    for name, d in D.items(): d[:NB] *= hold if name != 'neckTense' else sstep(.0, .03 * k, cKDTree(v[H.base]).query(v[:NB])[0])[:, None]
    # lashes swing down as the lids close
    L0 = P[K.sl('lash')]
    Tg = P[K.sl('tongue')]; tz = (Tg[:, 2] - Tg[:, 2].min()) / np.ptp(Tg[:, 2])
    for name, d in D.items():
        dd = K.delta(d)
        if name in TONGUE:
            tip, fwd, back = np.array(TONGUE[name]) * k
            t = sstep(.3, 1., tz); b = sstep(.8, .2, tz)
            dd[K.sl('tongue')] += np.stack([0 * t, tip * t ** 1.5 + back * b, fwd * (.3 + .7 * t)], 1)
        base = name[:-1] if name in HALVES else name
        if base in ('blink', 'lookDown', 'squint'):
            amt = {'blink': 1., 'lookDown': .5, 'squint': .3}[base]; o = K.off['lash']
            for li, (i, _) in enumerate(K.lids):
                if name in HALVES and HALVES[name] != 'LR'[li]: o += 3 * len(i); continue
                n = len(i); root = L0[o - K.off['lash']:o - K.off['lash'] + n]
                for r in (1, 2):
                    sl = slice(o + r * n, o + 2 * n + (r - 1) * n); rel = P[sl] - root
                    dd[sl] += np.stack([0 * rel[:, 0], -rel[:, 2] * .8 * amt, -rel[:, 2] * .3 * amt], 1)
                o += 3 * n
        sparse(pk, 's.' + name, dd)
        if name in ('blink', 'aa', 'jaw', 'smileL', 'smileR', 'browDown', 'browIn', 'oh', 'sneer', 'frown', 'browUpL', 'browUpR', 'stretch'):
            dn = K.normals(P + dd) - N; dn[H.n:] = 0
            sparse(pk, 'sn.' + name, dn, .04, 1 / 500)
        elif not name.startswith('tongue'):
            dn = K.normals(P + dd) - N; dn[H.n:] = 0
            sparse(pk, 'sn.' + name, dn, .08, 1 / 250)
    pk.save(path)
