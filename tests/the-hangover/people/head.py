"""Heads: Rocketbox heads (MIT) reshaped into original faces, recoloured, weathered, given hair and beards,
and grafted onto a MakeHuman body. Each carries the facial shapes js/people/face.js mixes expressions from."""
import glob, os, re
import numpy as np
from lib import *
from human import *
from mesh import *
import hair as groomer

lr = lambda n, w: {n + 'Left': w, n + 'Right': w}
# The movements every face carries. The source shapes are slight, so most are pushed.
SHAPES = {
    'open': {'aa': .6, 'JawOpen': .1, **lr('MouthUpperUp', 1.1)},
    'oo': {'O': 1.1, 'MouthFunnel': .3},
    'ee': {'E': 1.3, **lr('MouthStretch', .6), **lr('MouthUpperUp', 1.)},
    'mm': {'PP': 1.3, **lr('MouthPress', .5)},
    'blink': lr('EyeBlink', 1.05),
    'squint': {**lr('EyeSquint', 1.6), **lr('CheekSquint', .7)},
    'wide': lr('EyeWide', 1.5),
    'browUp': {**lr('BrowOuterUp', 1.5), 'BrowInnerUp': .6},
    'browUpL': {'BrowOuterUpLeft': 2.2},
    'browIn': {'BrowInnerUp': 1.2, **lr('BrowDown', .5)},
    'browDown': {**lr('BrowDown', 1.6), 'AU_04_BrowLowerer': .35},
    'smileL': {'MouthSmileLeft': 2.4, 'AU_12_L_LipCornerPuller': .6, 'CheekSquintLeft': .6, 'MouthUpperUpLeft': .5},
    'smileR': {'MouthSmileRight': 2.4, 'AU_12_R_LipCornerPuller': .6, 'CheekSquintRight': .6, 'MouthUpperUpRight': .5},
    'frown': {**lr('MouthFrown', 1.8), 'AU_15_LipCornerDepressor': .8, 'MouthShrugLower': .3},
    'sneer': {**lr('NoseSneer', 1.5), **lr('MouthUpperUp', 1.1)},
    'stretch': {**lr('MouthStretch', 1.8), 'AU_20_LipStretcher': .6, **lr('MouthLowerDown', .8)},
    'press': {**lr('MouthPress', 1.5), 'MouthShrugUpper': .5},
    'pucker': {'MouthPucker': 2., 'U': .6},
    'lookUp': lr('EyeLookUp', 1.3), 'lookDown': lr('EyeLookDown', 1.3),
}
FEW = ['open', 'oo', 'ee', 'blink', 'squint', 'wide', 'browUp', 'browIn', 'browDown', 'smileL', 'smileR', 'frown', 'sneer']


class Source:
    def __init__(s, name):
        d = s.dir = f'{SRC}/rb/{name}'; z = np.load(f'{d}/face.npz'); s.name = name
        s.J = {str(b): j.astype(float) for b, j in zip(z['bones'], z['J'])}
        s.v, s.t, s.uv, s.n, s.kind = z['v'].astype(float), z['t'].astype(np.int64), z['uv'].astype(float), z['n'].astype(float), z['kind']
        s.W = np.zeros((len(s.v), NB), np.float32)
        for i, n in enumerate(z['wn']): s.W[:, BI[str(n)]] = z['W'][:, i]
        s.W /= np.maximum(s.W.sum(1, keepdims=True), 1e-6); s.jaw = z['jaw'].astype(float)
        s.S = z['S'].astype(np.float32); s.keys = {}
        for i, k in enumerate(z['keys']):
            k = str(k); s.keys[k] = i; s.keys[re.sub(r'^(AK_\d\d_|AA_VI_\d\d_)', '', k)] = i
        s.female = 'Female' in name; s.child = 'Child' in name
        s.eye = (s.J['LEye'] + s.J['REye']) / 2 * [0, 1, 1]
        s.lip = (s.J['MUpperLip'] + s.J['MBottomLip']) / 2
        s.k = (s.eye[1] - s.lip[1]) / .072
        s.classify()

    def key(s, mixd):
        out = np.zeros_like(s.v)
        for k, w in mixd.items():
            if k in s.keys: out += s.S[s.keys[k]] * w
        return out

    def classify(s):
        """0 skin, 1 inside the mouth, 2 eyeball, 3 loose hair or jewellery, 4 hair cards."""
        n = len(s.t); cls = np.full(n, 4); H = np.where(s.kind == 1)[0]
        key = np.concatenate([s.t[H].reshape(-1, 1), np.round(s.uv[H].reshape(-1, 2) * 4096)], 1)
        _, inv = np.unique(key, axis=0, return_inverse=True); U = inv.reshape(-1, 3)
        lab = islands(U.max() + 1, U)[U[:, 0]]; main = np.bincount(lab).argmax()
        geo = islands(len(s.v), s.t[H])[s.t[H][:, 0]]; gmain = np.bincount(geo).argmax()
        c = np.zeros(len(H), int)
        for l in np.unique(lab):
            if l == main: continue
            m = lab == l; uv = s.uv[H[m]].reshape(-1, 2); P = s.v[s.t[H[m]]].reshape(-1, 3) - s.eye
            ew = wsum(s.W[s.t[H[m]][:, 0]], ['eyeL', 'eyeR']).mean()
            if ew > .5: c[m] = 2
            elif uv[:, 0].max() < .36 and uv[:, 1].max() < .42 and P[:, 1].min() > -.16 * s.k and np.abs(P[:, 0]).max() < .06 * s.k: c[m] = 1
            elif (geo[m] == gmain).mean() > .5: c[m] = 0
            else: c[m] = 3
        cls[H] = c; s.cls = cls; s.isle = np.full(n, -1); s.isle[H] = lab
        # the open loop at the base of the neck
        T = s.t[cls == 0]; be = border(T); b = np.unique(be)
        bl = connected_components(adjacency(len(s.v), be), directed=False)[1][b]
        loops = [b[bl == l] for l in np.unique(bl)]; loops = [l for l in loops if len(l) >= 8] or [b]
        s.loop = min(loops, key=lambda l: s.v[l, 1].mean())
        s.A = adjacency(len(s.v), s.t[cls < 2])

    def img(s, what, n, mode='RGB'):
        pat = '*opacity_color*.tga' if what == 'hair' else f'*head*_{what}.tga'
        f = sorted(glob.glob(f'{s.dir}/{pat}'), key=len)
        return load(f[0], n, mode) if f else None


_src = {}
def source(name):
    if name not in _src:
        if len(_src) > 3: _src.pop(next(iter(_src)))
        _src[name] = Source(name)
    return _src[name]


# ------------------------------------------------------------------ reshaping
_ref = {}
def reference(sex):
    if sex not in _ref:
        b = Body(macro(sex, 32), 1.8 if sex == 'male' else 1.68); T = b.B.T[layout()['face']]; i, w = scatter(b.v, T, 30000, 3)
        _ref[sex] = (b, T, i, w, interp(b.v, T, i, w))
    return _ref[sex]


def sculpt(src, spec):
    """Displacement per source vertex for a set of MakeHuman sliders."""
    if not spec: return np.zeros_like(src.v)
    b, T, i, w, P = reference('female' if src.female else 'male'); B = b.B
    D = B.delta(spec) * b.k; D = D - D[B.groups['joint-l-eye']].mean(0) * [0, 1, 1]
    d = interp(D, T, i, w)
    sx = b.J['eyeL'][0] / src.J['LEye'][0]; sy = (b.eye[1] - b.mouth[1]) / (src.eye[1] - src.lip[1])
    sc = np.array([sx, sy, (sx + sy) / 2]); Q = (src.v - src.eye) * sc + b.eye * [0, 1, 1] + [0, 0, -.012]
    dist, j = cKDTree(P).query(Q, k=12); wt = 1 / (dist + .004) ** 2
    out = (d[j] * wt[..., None]).sum(1) / wt.sum(1)[:, None] / sc
    return relax(out * ss(.06, .02, dist[:, 0])[:, None], src.A, 3, .5)


def form(P, k, jaw=0., chin=0., chinw=0., cheek=0., full=0., nose=0., nosew=0., noseb=0., brow=0., width=0., length=0., lips=0., jowl=0., asym=0., neck=0., skull=0.):
    """Broad reshaping. Each slider runs about -1..1; positive enlarges."""
    q = P / k; x, y, z = q[:, 0], q[:, 1], q[:, 2]; ax = np.abs(x); sg = np.sign(x); o = np.zeros_like(q)
    g = lambda cx, cy, cz, rx, ry, rz: np.exp(-(((ax - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2))
    fr = ss(-.12, -.06, z); low = ss(-.01, -.07, y) * ss(-.17, -.12, y)
    o[:, 0] += x * jaw * .12 * low * fr + x * width * .06
    c = g(0, -.115, .03, .03, .025, .04); o[:, 2] += chin * .006 * c; o[:, 1] -= chin * .004 * c; o[:, 0] += x * chinw * .25 * c
    ck = g(.05, -.025, .0, .02, .018, .03); o[:, 0] += sg * cheek * .004 * ck; o[:, 2] += cheek * .003 * ck
    fl = g(.045, -.06, -.01, .035, .035, .05); o[:, 0] += sg * full * .008 * fl; o[:, 2] += full * .005 * fl
    under = g(0, -.135, -.01, .04, .025, .04); jw = g(.045, -.095, -.02, .03, .03, .05) + under
    o[:, 0] += sg * jowl * .008 * jw; o[:, 1] -= jowl * .006 * jw; o[:, 2] += jowl * .006 * under
    ns = g(0, -.035, .05, .014, .02, .025); o[:, 2] += nose * .006 * ns; o[:, 1] -= nose * .003 * ns
    o[:, 0] += x * nosew * .3 * g(0, -.04, .04, .022, .012, .02)
    o[:, 2] += noseb * .004 * g(0, -.015, .04, .01, .012, .02) + brow * .004 * g(.03, .02, .03, .03, .012, .03)
    o[:, 1] -= length * .008 * ss(-.02, -.11, y) * ss(-.2, -.13, y) * fr
    o[:, 2] += lips * .003 * g(0, -.072, .04, .025, .012, .02)
    o[:, 0] += asym * .002 * g(0, -.06, .04, .04, .06, .04); o[:, 1] += asym * .0015 * sg * g(.03, -.07, .03, .02, .02, .03)
    nk = ss(-.11, -.15, y); o[:, 0] += x * neck * .15 * nk; o[:, 2] += (z + .09) * neck * .12 * nk
    o[:, 1] += skull * .006 * ss(.03, .1, y)
    return o * k


def chroma(c): return c / (c.sum(-1, keepdims=True) + 1e-3)
def skin_file(name):
    f = find(name, 'mhmat'); return material(f).get('diffuse') or glob.glob(os.path.dirname(f) + '/*.png')[0]
def around(a, A, X): return np.stack([np.interp(a, A, x, period=2 * np.pi) for x in X.T], 1)
def swap(k): return (k.replace('Left', 'Right') if 'Left' in k else k.replace('Right', 'Left')).replace('_L_', '_#').replace('_R_', '_L_').replace('_#_', '_R_')


class Head:
    def __init__(s, b, name, src, hero=True, sex='male', seed=0, face=None, form_=None, scale=1., lift=0., fwd=0., mirror=False, res=None, drop=None, tier=0, **fm):
        s.b, s.name, s.hero, s.sex, s.seed, s.tier = b, name, hero, sex, seed, tier; s.B = b.B
        S = s.S = source(src); s.used = [f'rb:{src}']; s.meta = {}; s.parts, s.cards = [], []
        s.shapes = list(SHAPES) if hero else FEW + ['mm', 'browUpL', 'stretch', 'press'] if tier else FEW
        s.N = res or (1024 if hero else 512)
        v = S.v - S.eye; fm = {**(form_ or {}), **fm}
        D = sculpt(S, face) + (form(v, S.k, **fm) if fm else 0)
        sv = np.unique(S.t[S.cls == 0]); tree = cKDTree(v[sv])
        ev = np.unique(S.t[S.cls == 2])
        for side in (1, -1):   # eyes travel whole
            e = ev[v[ev, 0] * side > 0]
            if len(e): D[e] = D[sv[tree.query(v[e].mean(0), k=16)[1]]].mean(0)
        rest = np.setdiff1d(np.arange(len(v)), np.concatenate([sv, ev]))
        if len(rest): D[rest] = D[sv[tree.query(v[rest], k=8)[1]]].mean(1)
        s.D = D
        k = (b.hs * .068 / .072) / S.k
        s.sc = (k if S.child else 1 + (np.clip(k, .8, 1.25) - 1) * .6) * scale; s.k = S.k * s.sc
        s.mirror = mirror; s.M = np.array([-1., 1, 1]) if mirror else np.ones(3)
        s.cls = S.cls.copy()
        if drop is not None:
            for l in np.unique(S.isle[S.cls == 3]):
                m = S.isle == l; P = (S.v[S.t[m]].reshape(-1, 3) - S.eye) / S.k
                if drop(P.mean(0), P.min(0), P.max(0)): s.cls[m] = 9
        s.place(v + D, lift, fwd); s.graft(); s.maps()

    # ------------------------------------------------------------ fitting to the body
    def tf(s, p): return (np.asarray(p) - s.S.eye) * s.M * s.sc + s.o
    def place(s, v, lift, fwd):
        b, S = s.b, s.S; L = layout()
        rim = s.rim = b.v[L['rim']]; s.rc = np.array([0, rim[:, 1].mean(), (rim[:, 2].min() + rim[:, 2].max()) / 2])
        # every head of a kind shares one rig, so seat them all by the base of the neck
        nk = (S.J['Neck'] - S.eye) * s.sc; zc = nk[2]; bz = b.J['neck'][2] - .004 * b.u
        s.o = np.array([0, b.eye[1] + lift, bz - zc + fwd]); s.v = v * s.M * s.sc + s.o
        J = {n: s.tf(j) for n, j in S.J.items()}
        if s.mirror: J = {(('R' if n[0] == 'L' else 'L') + n[1:] if n[0] in 'LR' and ('R' if n[0] == 'L' else 'L') + n[1:] in S.J else n): j for n, j in J.items()}
        s.J = J; s.eye = s.o.copy()

    def graft(s):
        b, S, B = s.b, s.S, s.B; W = S.W.copy()
        if s.mirror:
            for a, c in (('eyeL', 'eyeR'), ('shoulderL', 'shoulderR'), ('upperArmL', 'upperArmR')): W[:, [BI[a], BI[c]]] = W[:, [BI[c], BI[a]]]
        fl = (lambda a: a[:, ::-1].copy()) if s.mirror else (lambda a: a)
        s.t, s.cuv, s.cn = fl(S.t), fl(S.uv), fl(S.n) * s.M
        C = b.v[B.T].mean(1); NT_ = B.T[(C[:, 1] > s.rc[1] - .1) & (C[:, 1] < s.rc[1] + .1) & (np.abs(C[:, 0]) < .16)]
        i, w = scatter(b.v, NT_, 40000, 5); SP = s.SP = interp(b.v, NT_, i, w); SN = s.SN = norm(interp(b.n, NT_, i, w)); SW = interp(b.W, NT_, i, w)
        tree = s.ntree = cKDTree(SP)
        ang = lambda p: np.arctan2(p[..., 0], p[..., 2] - s.rc[2])
        ra = ang(s.rim); o = np.argsort(ra); ra, R = ra[o], s.rim[o]
        rimh = lambda P: P[:, 1] - around(ang(P), ra, R[:, 1:2])[:, 0]
        # trim what reaches far below the rim (open necklines)
        hv = rimh(s.v); far = (s.cls == 0) & (hv[s.t] < -.03).all(1) & (wsum(W, ['head'])[s.t] < .5).all(1)
        loop = S.loop
        if far.any():
            s.cls[far] = 9; be = border(s.t[s.cls == 0]); bb = np.unique(be); loop = bb[hv[bb] < .02]
        skin = np.unique(s.t[s.cls == 0])
        la = ang(s.v[loop]); o = np.argsort(la); la, LP = la[o], s.v[loop][o]
        # the base of the neck goes a little below the rim, tucked under the body's skin
        T = around(la, ra, R); _, j = tree.query(T - [0, .025, 0]); Dl = SP[j] - SN[j] * .006 - LP
        Dl = ndimage.uniform_filter1d(Dl, 3, axis=0, mode='wrap')
        P = s.v[skin]; a = ang(P); base_ = around(a, la, LP); d = around(a, la, Dl)
        up = P[:, 1] - base_[:, 1]; reach = np.maximum(.06 * s.k, np.linalg.norm(d, axis=1) * 1.8); hw = wsum(W[skin], ['head'])
        on = np.isin(skin, loop); kk = ss(1, 0, up / reach) * np.maximum(ss(.8, .3, hw), ss(.03, 0, up)); kk[on] = 1
        P = P + d * kk[:, None]
        h = rimh(P)
        _, j = tree.query(P); conf = ss(.06 * s.k, .0, h) * ss(.95, .5, hw); conf[on] = 1
        tgt = SP[j] + SN[j] * mix(.0015, -.006, ss(.006, -.012, h))[:, None]
        mv = np.zeros_like(s.v); mv[skin] = (tgt - P) * conf[:, None]
        mv = relax(mv, S.A, 4, .5, fixed=np.isin(np.arange(len(s.v)), loop))
        s.v[skin] = P + mv[skin]
        s.neckh = np.full(len(s.v), 1.); s.neckh[skin] = h
        _, j = tree.query(s.v[skin], k=6); f = (ss(.08 * s.k, .0, h) * ss(1, .6, hw))[:, None]
        W[skin] = W[skin] * (1 - f) + SW[j].mean(1) * f; s.W = W
        s.pivot = s.J['Head'] * [0, 1, 1]
        fade = np.ones(len(s.v)); fade[skin] = ss(.0, .04, h); ev = np.unique(s.t[s.cls == 2]); s.E = {}
        for n in s.shapes:
            mx = {swap(k): w for k, w in SHAPES[n].items()} if s.mirror else SHAPES[n]
            e = S.key(mx) * s.M * s.sc * fade[:, None]; e[ev] = 0; s.E[n] = e
        s.measure()

    def fzs(s, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); t, h, _ = s.bvh.cast(np.stack([x.ravel(), y.ravel(), np.ones(x.size)], 1), np.array([0, 0, -1.]))
        return np.where(h >= 0, 1 - t, s.eye[2] - .1).reshape(x.shape)
    def fz(s, x, y): return float(s.fzs([x], [y])[0])
    def measure(s):
        v, k = s.v, s.k; s.skinT = s.t[s.cls == 0]; P = v[np.unique(s.skinT)]; s.bvh = BVH(v, s.skinT)
        ev = np.unique(s.t[s.cls == 2]); el = v[ev][v[ev, 0] > 0]; s.eyeL = s.J['LEye'].copy()
        if len(el):
            s.eyeL[:2] = (el[:, :2].min(0) + el[:, :2].max(0)) / 2; s.eyeRad = np.ptp(el[:, 0]) / 2; s.eyeFront = el[:, 2].max()
        else: s.eyeRad = .016 * k; s.eyeFront = s.eyeL[2] + .015
        s.eye = np.array([0, s.eyeL[1], s.eyeL[2]])
        lip = (s.J['MUpperLip'] + s.J['MBottomLip']) / 2
        s.mouth = np.array([0, lip[1], max(s.fz(0, lip[1] + .007 * k), s.fz(0, lip[1] - .007 * k))]); s.mouthW = abs(s.J['LMouthCorner'][0])
        ys = np.linspace(s.eye[1] - .01 * k, lip[1] + .015 * k, 40); zs = s.fzs(0 * ys, ys); s.nose = np.array([0, ys[zs.argmax()], zs.max()])
        ys = np.linspace(lip[1] - .02 * k, lip[1] - .08 * k, 60); zs = s.fzs(0 * ys, ys); cz = zs[10]
        below = np.where(zs < cz - .02 * k)[0]; ci = below[0] if len(below) else 30; s.chin = np.array([0, ys[ci], cz - .012 * k])
        band = P[np.abs(P[:, 1] - (s.eye[1] + .045 * k)) < .012 * k]; s.top = P[:, 1].max()
        s.skull = np.array([0, s.eye[1] + .02 * k, (band[:, 2].min() + band[:, 2].max()) / 2])
        s.skullR = np.array([np.percentile(np.abs(band[:, 0]), 98), s.top - s.skull[1], np.ptp(band[:, 2]) / 2])

    # ------------------------------------------------------------ texture space
    def corners(s, sel):
        T = s.t[sel]; UV = s.cuv[sel]; key = np.concatenate([T.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 8192)], 1)
        _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        return T.ravel()[f], UV.reshape(-1, 2)[f], inv.reshape(-1, 3), s.cn[sel].reshape(-1, 3)[f]
    def raster(s, sel, G=512):
        T = s.t[sel]; return uvhits(s.cuv[sel].reshape(-1, 2), np.arange(T.size).reshape(-1, 3), G, G, 1.), T.ravel()

    def maps(s):
        S, N = s.S, s.N
        s.col = S.img('color', N); nm = S.img('normal', N); sp = S.img('specular', N // 2, 'L')
        s.nrm = nm[..., :2] * 2 - 1 if nm is not None else np.zeros((N, N, 2), np.float32)
        s.spec = resize(sp, N) if sp is not None else np.full((N, N), .3, np.float32)
        sel = s.cls < 4; h, I = s.raster(sel); vn = vnorm(s.v, s.t[sel])
        A = h.get(np.concatenate([s.v[I], vn[I], np.repeat(s.cls[sel], 3)[:, None], s.neckh[I][:, None]], 1))
        near = lambda a: np.asarray(Image.fromarray(a.astype(np.uint8)).resize((N, N), Image.NEAREST))
        s.pos = resize(A[..., :3], N); s.n3 = norm(resize(A[..., 3:6], N)); cl = near(np.round(A[..., 6])); s.nh = resize(A[..., 7], N)
        s.inner, s.ball, s.loose = cl == 1, cl == 2, cl == 3; s.cov = near(h.cov) > 0
        q = (s.pos - s.eye) / s.k; s.x, s.y, s.z = q[..., 0], q[..., 1], q[..., 2]; s.ax = np.abs(s.x)
        s.my = (s.mouth[1] - s.eye[1]) / s.k; s.front = ss(-.07, -.035, s.z); s.ex = s.eyeL[0] / s.k
        s.cheekm = (s.spot(.04, -.03, .012, .01) > .5) & s.cov & (cl == 0)
        s.ref = np.median(s.col[s.cheekm], 0); s.tone = s.ref.copy()
        s.ears = ss(.062, .075, s.ax) * ss(.03, .01, s.y) * ss(-.07, -.05, s.y) * ss(-.14, -.12, s.z) * ss(-.05, -.07, s.z)
        s.outer = (~s.inner & ~s.ball).astype(np.float32); s.hairmask()
        hm = (s.hairm > .7) & s.cov; s.haircol = np.median(s.col[hm], 0) if hm.sum() > 50 else hexc('#3a2a20')
        s.lips = np.exp(-((s.ax / (s.mouthW / s.k * 1.05)) ** 4 + ((s.y - s.my) / .009) ** 2)) * (s.z > 0)
        s.h = np.zeros((N, N), np.float32); s.matte = np.zeros((N, N), np.float32)

    def spot(s, x, y, rx, ry): return np.exp(-(((s.ax - x) / rx) ** 2 + ((s.y - y) / ry) ** 2)) * s.front
    def nz(s, f, seed=0): return noise(s.N, s.N / f, s.seed + seed)

    def hairmask(s):
        c = s.col; L = lum(c); fl = lum(s.ref); d = np.linalg.norm(chroma(c) - chroma(s.ref), axis=-1)
        sp = blur(s.spec, s.N / 300); fs = np.median(sp[s.cheekm]) + 1e-3; s.gloss = np.clip(sp / (fs * 2.2), 0, 1)
        ax, y, z = s.ax, s.y, s.z
        front = ss(-.075, -.045, z) * ss(.085, .06, ax) * ss(.075, .05, y)
        dark = ss(.75, .5, L / fl); odd = ss(.04, .09, d); unlike = np.maximum(dark, odd); dull = ss(.75, .4, sp / fs)
        line = np.interp(z, [-.2, -.13, -.1, -.06, -.02, .03], [-.13, -.1, -.03, .0, .045, .065])
        hm = np.maximum(unlike * (1 - front) * ss(-.06, -.01, y - line), ss(-.01, .02, y - line) * ss(.25, .6, np.maximum(unlike, dull * .8) + .3 * ss(.01, .04, y - line)))
        hm = np.maximum(hm, dark * front * ss(.03, .045, y)) * (1 - s.ears * (1 - ss(.06, .12, d)))
        if s.S.female: hm = np.maximum(hm, np.maximum(ss(.6, .4, L / fl), odd * dull) * np.maximum(ss(.055, .07, ax), ss(-.07, -.1, z)))
        hm = np.maximum(hm, ss(.55, .4, L / fl) * ss(-.06, -.08, z) * ss(-.12, -.08, y))
        s.sethair(blur(np.where(s.loose, 1, hm * s.outer), s.N / 400))
    def sethair(s, m): s.hairm = np.asarray(m, np.float32); s.skinm = s.outer * (1 - s.hairm); return s
    def bald(s): return s.sethair(s.hairm * s.loose)

    # ------------------------------------------------------------ colour
    def skin(s, tone=None, amt=1., sat=1., gain=1., body=None):
        g = (1 + ((hexc(tone) / s.ref if tone is not None else np.ones(3)) - 1) * amt) * gain
        def grade(a): a = a * g; l = lum(a)[..., None]; return np.clip(l + (a - l) * sat, 0, 1).astype(np.float32)
        s.col = over(s.col, grade(s.col), s.skinm); s.tone = grade(s.ref); s._body = body; return s
    @property
    def full(s):
        """Skin for the body, matched to the face."""
        if not hasattr(s, '_full'):
            name = getattr(s, '_body', None) or f"young_{'african' if lum(s.tone) < .4 else 'caucasian'}_{s.sex}"
            im = load(skin_file(name), 1024, 'RGB'); B = s.B; L = layout()
            near = L['body'] & np.isin(B.T, L['rim']).any(1); ref = np.median(sample(im, B.vt[B.U[near]].mean(1)), 0)
            out = np.clip(im * (s.necktone / ref), 0, 1).astype(np.float32)
            # meet the head's skin smoothly at the join
            T = B.T[L['body']]; d = np.minimum(cKDTree(B.v[L['rim']]).query(B.v[:NBODY])[0], 9.)
            T2 = np.where((d[T] < .8).any(1))[0]; h = uvhits(B.vt, B.U[L['body']][T2], 1024, 1024, 2.)
            dd = np.full(len(B.v), 9.); dd[:NBODY] = d
            s._full = over(out, s.necktone, h.get(ss(.7, .1, dd), False) * .9).astype(np.float32)
        return s._full
    @property
    def necktone(s):
        if not hasattr(s, '_nt'):
            m = s.cov & (s.skinm > .8) & (s.nh > .01) & (s.nh < .06)
            t = np.median(s.col[m], 0) if m.sum() > 50 else s.tone
            s._nt = np.clip(mix(t, s.tone * .95, .5), s.tone * .75, s.tone * 1.1)
        return s._nt
    def mul(s, m, c): s.col = (s.col * (1 + (np.asarray(c, np.float32) - 1) * (np.clip(m, 0, 1) * s.skinm)[..., None])).astype(np.float32); return s

    def hair(s, col=None, grey=0., amt=1., contrast=.7, gain=1.):
        """Recolours the head's own hair."""
        sel = (s.hairm > .6) & s.cov; L = lum(s.col); mean = np.median(L[sel]) if sel.sum() > 20 else .2
        c = mix((hexc(col) if col is not None else s.haircol) * gain, np.array([.55, .54, .52]), grey)
        s.col = over(s.col, np.clip(c * np.clip((L / (mean + .01)) ** contrast, .4, 1.8)[..., None], 0, 1), s.hairm * amt)
        s.haircol = mix(s.haircol, c, amt).astype(np.float32); return s

    def eyes(s, col, amt=.8):
        ys, xs = np.where(s.ball & s.cov)
        if not len(ys): return s
        L = lum(s.col); yy, xx = np.mgrid[0:s.N, 0:s.N]
        # the pupil is the darkest spot of the patch
        dark = blur(np.where(s.ball & s.cov, L, 1), s.N / 300); cy, cx = np.unravel_index(dark.argmin(), L.shape); R = max(np.ptp(ys), np.ptp(xs)) / 2
        r = np.hypot(yy - cy, xx - cx) / R; w = blur((s.ball & (r < .3) & (r > .1)) * 1., 1) * amt
        s.col = over(s.col, hexc(col) * np.clip(L / max(np.median(L[w > .5]) if (w > .5).any() else .25, .05), .3, 1.8)[..., None], w); return s

    def brows(s, col=None, amt=.6, thick=0.):
        L = lum(s.col); zone = np.exp(-(((s.ax - .033) / .026) ** 4 + ((s.y - .02) / .009) ** 2)) * (s.z > -.04)
        d = ss(.88, .62, L / lum(s.tone)) * zone
        if thick: d = np.maximum(d, ndimage.grey_dilation(d, size=(int(s.N / 150 * thick) + 1, 3)) * .8 * zone)
        s.col = over(s.col, hexc(col) if col is not None else s.haircol * .8, np.clip(d, 0, 1) * amt); return s

    def weather(s, ruddy=0., tired=0., age=0., freckles=0., burn=0., pale=0., grime=0., blotch=0., gaunt=0.):
        my = s.my
        if blotch: s.mul(np.clip(s.nz(40, 1) * .5 + .3, 0, 1) * blotch, [1.02, .95, .94])
        if ruddy: s.mul((s.spot(.045, -.035, .024, .02) + s.spot(0, -.035, .014, .016) * .8 + s.ears * .6) * ruddy, [1.03, .8, .78])
        if tired: s.mul(s.spot(.032, -.019, .019, .009) * tired, [.74, .68, .74])
        if pale: l = lum(s.col)[..., None]; s.col = over(s.col, l * [1.04, 1.03, 1.0], pale * .4 * s.skinm)
        if gaunt: s.mul(s.spot(.05, -.06, .015, .02) * gaunt, [.85, .82, .82])
        if age:
            wob = s.nz(25, 2)
            lines = ss(.8, 1, np.sin(s.y * 520 + wob * 2.5) * .5 + .5) * s.spot(0, .048, .035, .014) * ss(-.5, 1, s.nz(40, 3))
            fold = np.exp(-((s.ax - (.021 + (-.036 - s.y) * .38)) / .005) ** 2) * ss(-.03, -.05, s.y) * ss(my - .025, my, s.y) * s.front
            crow = ss(.7, 1, np.sin(np.arctan2(s.y, s.ax - .047) * 22) * .5 + .5) * s.spot(.058, -.002, .008, .012)
            s.h -= (lines * .8 + fold * 2.5 + crow * .8) * age; s.mul((lines * .5 + fold + crow * .5) * age, [.86, .82, .8])
            L = lum(s.col); s.col = np.clip(s.col + (np.clip(L - blur(L, s.N / 128), -.08, .08) * age * 1.5 * s.skinm)[..., None], 0, 1)
        if freckles:
            r = np.random.default_rng(s.seed); d = blur((r.random((s.N, s.N)) > .997) * 1., s.N / 700) * 14
            s.mul(np.clip(d, 0, 1) * (s.spot(0, -.025, .06, .025) + .2) * freckles, [.8, .68, .6])
        if burn: s.mul(np.clip(.6 + .5 * s.spot(0, -.02, .06, .05) + .4 * s.spot(0, .045, .05, .02) + s.ears, 0, 1) * burn * (1 - .55 * s.spot(.032, 0, .02, .012)), [1.1, .62, .56])
        if grime: s.mul(np.clip(s.nz(20, 5) * .6 + s.nz(160, 6) * .3 - .2, 0, 1) * grime, [.72, .66, .6])
        return s

    def zone(s, P, **k): return groomer.beardline(s, P, **k) / s.k
    def stubble(s, col=None, amt=.5, **k):
        col = hexc(col) if col is not None else s.haircol * .7
        m = ss(-.008, .014, s.zone(s.pos, **k) + s.nz(60, 7) * .002) * (1 - s.lips) * s.skinm
        r = np.random.default_rng(s.seed + 9); dots = blur(r.random((s.N, s.N)), max(.5, s.N / 1600)); dots = (dots - dots.mean()) / dots.std()
        m = blur(m, s.N / 200)
        s.mul(m * amt, [.8, .8, .84])
        s.col = over(s.col, col, np.clip(m * amt * (.42 + .12 * dots), 0, 1)); s.matte = np.maximum(s.matte, m * amt); return s

    def makeup(s, lip=None, amt=.6, liner=0., shadow=None, blush=0.):
        if lip:
            L = lum(s.col); red = ss(.0, .05, (s.col[..., 0] - s.col[..., 1]) / (L + .05) - (s.tone[0] - s.tone[1]) / lum(s.tone))
            m = blur(np.clip(s.lips * 1.6, 0, 1) * (.4 + .6 * red), 1.5)
            s.col = over(s.col, hexc(lip) * np.clip(L / max(lum(s.tone) * .8, .05), .6, 1.3)[..., None], m * amt)
        if liner: s.mul(s.spot(s.ex, .005, .017, .004) * liner, [.5, .45, .45])
        if shadow: s.col = over(s.col, hexc(shadow), s.spot(s.ex, .01, .018, .006) * .35 * s.skinm)
        if blush: s.mul(s.spot(.045, -.032, .02, .015) * blush, [1.03, .88, .9])
        return s

    def blend(s, other, amt=.4):
        """Lays some of another head's complexion over this one, for a face that is neither."""
        O = source(other); s.used.append(f'rb:{other}')
        img = O.img('color', 1024); m = O.cls == 0; UV = O.uv[m].reshape(-1, 2); V = (O.v[O.t[m].ravel()] - O.eye) / O.k
        V[:, 0] *= s.ex / (O.J['LEye'][0] / O.k)
        bvh = BVH(V, np.arange(len(V)).reshape(-1, 3)); G = 256; q = resize((s.pos - s.eye) / s.k, G).reshape(-1, 3).astype(float)
        c = np.array([0, -.03, -.08]); d = norm(q - c); t, h, w = bvh.cast(c + d * .3, -d, .3)
        col = resize(sample(img, bvh.at(UV, h, w)).reshape(G, G, 3), s.N); ok = resize((h >= 0).reshape(G, G) * 1., s.N)
        col = col * (s.tone / np.maximum(np.median(col[s.cheekm], 0), .05))
        keep = np.maximum(s.spot(s.ex, 0, .02, .012), s.lips)
        w = amt * ok * s.skinm * s.front * (1 - np.clip(keep * 1.5, 0, 1)) * ss(.6, .85, lum(col) / lum(s.tone))
        s.col = over(s.col, np.clip(col, 0, 1), w); return s

    # ------------------------------------------------------------ added hair
    def surface(s):
        if not hasattr(s, '_surf'):
            i, t = sub(s.skinT); s._surf = (i, s.v[i], t, vnorm(s.v, s.skinT)[i]); s._tree = cKDTree(s.v[i])
        return s._surf
    def follow(s, P, k=4):
        """Weights and shapes for points near the skin."""
        i = s.surface()[0]; d, j = s._tree.query(P, k=k); w = 1 / (d + .003); w /= w.sum(1, keepdims=True); src = i[j]
        f = lambda a: (a[src] * w[..., None]).sum(1)
        return f(s.W), {n: f(e) for n, e in s.E.items()}
    def vert(s, img):
        i = s.surface()[0]; out = np.zeros(len(s.v)); cnt = np.zeros(len(s.v)); sel = s.cls == 0; I = s.t[sel].ravel()
        np.add.at(out, I, sample(img, s.cuv[sel].reshape(-1, 2))); np.add.at(cnt, I, 1); return (out / np.maximum(cnt, 1))[i]

    def groom(s, style, col=None, n=None, **o):
        """Grows extra hair over the scalp."""
        n = n or (700 if s.hero else 260)
        if col is not None: s.hair(col)
        if not s.hero: o.setdefault('width', groomer.STYLES[style].get('width', .022) * 1.5); o.setdefault('seg', max(4, groomer.STYLES[style].get('seg', 6) - 2))
        cards = groomer.groom(s, style, s.seed + 1, n, **o); s.cards.append(cards); return cards

    def beard(s, col=None, n=None, paint=.9, **o):
        n = n or (800 if s.hero else 280); col = hexc(col) if col is not None else s.haircol
        if not s.hero: o['width'] = o.get('width', .014) * 1.6
        zone = {k: o[k] for k in ('cheek', 'neck', 'stache') if k in o}
        p = groomer.beard(s, s.seed + 2, n, **o); s.beardcol = col; s.cards.append(p)
        m = ss(-.006, .012, s.zone(s.pos, **zone)) * (1 - s.lips * .9) * s.outer * groomer.only(o.get('only'), (s.pos - s.mouth) / s.k)
        st = noise(s.N, (s.N / 150, 1), s.seed + 4)
        s.col = over(s.col, col * (.75 + .15 * st[..., None]), np.clip(blur(m, 2) * paint, 0, 1)); s.matte = np.maximum(s.matte, m)
        return p

    def wig(s, name, col=None, warp=None, budget=None, contrast=1., alpha=1.3, size=1., off=(0, 0, 0)):
        """A ready-made hairstyle from the MakeHuman packs, refitted to this skull."""
        p = proxy(name); b = s.b; v = b.f(fit(p, b.raw)); r = s.skullR / b.skullR
        v = s.skull + (v - b.skull) * mix(np.full(3, r.mean()), r, .5) * size + off
        if warp: v = warp(v, s)
        i, uv, t = split(p['T'], p['U'], p['vt']); img = load(p['tex']['diffuse'], 1024 if s.hero or s.tier else 512)
        a = np.clip(img[..., 3] * alpha, 0, 1); L = lum(img); m = a > .4; mean = np.median(L[m]) if m.any() else .5
        g = fill(np.clip(.58 * (L / max(mean, .03)) ** (.8 * contrast), .15, 1), a > .2)
        n = vnorm(v, p['T'])[i]; o = norm(v[i] - s.skull); n = norm(o * .75 + n * np.sign((n * o).sum(1, keepdims=True) + 1e-6) * .25)
        part = Part('wig', v[i], t, uv, s.hang(v[i]), n, np.stack([g, g, g, a], -1), 'hair', alpha=True); part.aux = s.sway(v[i]); part.crop = False
        part.ao = .75 + .25 * ss(-.25, .05, v[i, 1] - s.eye[1])
        part.reduce(budget or (7000 if s.hero else 3600 if s.tier else 2200), .05, ['Permissive'])
        if col is not None: s.hair(col)
        s.cards.append(part); s.used.append(name); s.nohair = True
        return part
    def sway(s, v): return ss(s.eye[1], s.eye[1] - .2, v[:, 1]) * .6
    def hang(s, v, sw=None):
        low = ss(s.chin[1] + .02, s.rc[1] - .1, v[:, 1]) * .85; sw = (s.sway(v) if sw is None else sw) * .6 * (1 - low)
        W = rigid(len(v), 'head') * (1 - low - sw)[:, None]; W[:, BI['upperChest']] += low; W[:, BI['hair']] += sw; return W
    def add(s, part): s.parts.append(part); return part

    def tousle(s, amt=1., puff=0.):
        """Roughs up the head's own hair."""
        i, V, t, n = s.surface(); hm = s.vert(s.hairm) * ss(-.03, .04, (V[:, 1] - s.eye[1]) / s.k)
        d = n * ((puff * .008 + noise3(V * 40, s.seed) * .006 * amt) * hm * s.k)[:, None]
        hv = np.setdiff1d(np.unique(s.t[(s.cls == 4) | (s.cls == 3)]), i)
        if len(hv):
            _, j = s._tree.query(s.v[hv]); s.v[hv] += d[j] * 1.5 + noise3(s.v[hv] * 60, s.seed + 1)[:, None] * .004 * amt * hm[j][:, None]
        s.v[i] += d; del s._surf; return s

    def gap(s): s.tooth = True; return s
    def nocards(s): s.nohair = True; return s

    # ------------------------------------------------------------ build
    def build(s):
        b, k, N = s.b, s.k, s.N
        join = ss(.07, .0, s.nh) * (s.skinm if s.S.female else s.outer)   # meet the body's skin at the join
        s.col = over(s.col, s.necktone, join * .9)
        rough = mix(mix(mix(.58 - .16 * s.gloss - .08 * s.lips, .55, join), .62, s.hairm), .8, s.matte); rough = np.where(s.inner, .35, np.where(s.ball, .08, rough))
        nrm = s.nrm * (1 - join)[..., None] + bump(blur(s.h, 1.5 * N / 1024), 2.5 * N / 1024)
        cov = ndimage.binary_dilation(s.cov, iterations=2)
        col, nrm, rough = fill(np.clip(s.col, 0, 1), cov), fill(nrm, cov), fill(rough, cov)
        parts = []
        i, uv, t, cn = s.corners(s.cls == 0)
        n3 = norm(norm(cn) * .4 + vnorm(s.v, s.skinT)[i] * .6)
        _, j = s.ntree.query(s.v[i]); f = ss(.06, 0, s.neckh[i])[:, None]; n3 = norm(n3 * (1 - f) + s.SN[j] * f)
        sk = Part('skin', s.v[i], t, uv, s.W[i], n3, col, 'skin', nrm, rough, px=N, E={n: e[i] for n, e in s.E.items()}); sk.crop = False
        q = (sk.v - s.eye) / k; ax = np.abs(q[:, 0]); fr = ss(-.08, -.03, q[:, 2])
        g = lambda x, y, rx, ry: np.exp(-(((ax - x) / rx) ** 2 + ((q[:, 1] - y) / ry) ** 2)) * fr
        hm = sample(s.hairm, uv); sk.vkind = np.where(hm > .6, KIND['hair'], KIND['skin'])
        sk.aux = np.clip(.5 + .6 * g(0, -.025, .06, .045) + .4 * g(0, .045, .05, .02) + .4 * (ax > .07), 0, 1) * (1 - hm) * (1 - .5 * g(.032, 0, .02, .012))
        sk.aux2 = np.exp(-(((q[:, 0] - .036) / .022) ** 2 + ((q[:, 1] + .012) / .018) ** 2)) * fr
        sk.lock = s.neckh[i] < 0
        if not s.hero and not s.tier: sk.reduce(1400, .02)
        parts.append(sk)

        def piece(c, name, kind):
            m = s.cls == c
            if not m.any(): return None
            i, uv, t, cn = s.corners(m); p = Part(name, s.v[i], t, uv, s.W[i], norm(cn), kind=kind, E={n: e[i] for n, e in s.E.items() if np.abs(e[i]).max() > 3e-4})
            p.share = sk; p.src = i; return p
        mo = piece(1, 'mouth', 'mouth')
        if mo is not None:
            mo.occl = False; mo.lod = 0; mo.ao = np.clip(1.15 - (s.mouth[2] - mo.v[:, 2]) / k * 16, .3, 1.)
            if 'open' in mo.E: mo.aux = (np.linalg.norm(mo.E['open'], axis=1) < .004 * k) * 1.
            if getattr(s, 'tooth', False): parts += s.missing(mo, sk)
            parts.append(mo)
        ey = piece(2, 'eyes', 'eye')
        if ey is not None: ey.occl = False; ey.lod = .5; ey.E = {}; ey.W = np.where(ey.v[:, :1] > 0, rigid(1, 'eyeL'), rigid(1, 'eyeR')); parts.append(ey)
        lo = piece(3, 'loose', 'hair')
        if lo is not None: lo.aux = s.sway(lo.v) * .5; parts.append(lo)
        parts += s.parts

        cards = []
        if (s.cls == 4).any() and not getattr(s, 'nohair', False):
            img = s.S.img('hair', 1024 if s.hero else 512, 'RGBA')
            if img is not None:
                i, uv, t, cn = s.corners(s.cls == 4); L = lum(img); a = img[..., 3]; m = a > .3; mean = np.median(L[m]) if m.any() else .3
                g_ = fill(np.clip(.58 * (L / max(mean, .03)) ** .7, .25, 1), a > .15)
                n = norm(norm(s.v[i] - s.skull) * .7 + norm(cn) * .3)
                hc = Part('cards', s.v[i], t, uv, s.W[i], n, np.stack([g_, g_, g_, a], -1), 'hair', alpha=True, E={n_: e[i] for n_, e in s.E.items() if np.abs(e[i]).max() > 5e-4})
                hc.aux = s.sway(hc.v) * .5; hc.tint = 1
                q = (hc.v - s.eye) / k; lash = (np.abs(q[:, 1] - .005) < .025) & (q[:, 2] > -.015) & (np.abs(q[:, 0]) < .058)
                hc.vtint = np.where(lash, 0, 1); cards.append(hc)   # lashes stay dark
        for c in s.cards: c.tint = 2 if c.name == 'beard' else 1; cards.append(c)
        s.cards = cards
        occlude([p for p in parts if p.occl], [(b.v, s.B.T[layout()['body']])], .06 * k, 16)
        sk.ao = .5 + .5 * sk.ao
        return parts

    def missing(s, mo, sk):
        """Finds the upper front tooth that can go missing."""
        k = s.k; up = np.linalg.norm(mo.E['open'], axis=1) < .004 * k if 'open' in mo.E else s.S.jaw[mo.src] < .3
        isup = up[mo.t].all(1)
        if not isup.any(): return []
        c = mo.v[mo.t].mean(1); front = c[isup][:, 2].max(); tx = .005 * k; N = s.N
        h = uvhits(mo.uv, mo.t[isup], N, N, 1.5); P = h.get(mo.v, False); L = lum(sk.col)
        fr = h.cov & (P[..., 2] > front - .014 * k); near = fr & (L > .3) & (np.abs(P[..., 0] - tx) < .006 * k)
        if near.sum() < 4: print('no tooth found on', s.name); return []
        y0, y1 = np.percentile(P[near][:, 1], [3, 97])
        # the runtime darkens this box of the teeth when the tooth is gone
        s.meta['gap'] = r4([tx, (y0 + y1) / 2 - .001, front - .016 * k, .0042 * k, (y1 - y0) / 2 + .004]); return []

    def fit(s):
        """Measurements the runtime fits glasses, hoods and hats to."""
        k, e = s.k, s.eyeL; v = s.v[np.unique(s.skinT)]; q = (v - s.eye) / k
        bridge = s.fz(0, e[1] + .004 * k)
        front = max(s.fz(e[0] + dx * k, e[1] + dy * k) for dx in (-.012, 0, .012, .02) for dy in (-.018, -.01, .01, .016))
        ear = v[(q[:, 0] > .06) & (q[:, 1] > -.05) & (q[:, 1] < .02) & (q[:, 2] < -.06) & (q[:, 2] > -.14)]
        earp = np.array([np.percentile(ear[:, 0], 40), s.eye[1] + .004 * k, ear[ear[:, 0].argmax(), 2] + .005]) if len(ear) > 5 else s.eye + np.array([.075, 0, -.1]) * k
        tm = v[(np.abs(q[:, 1] - .012) < .012) & (q[:, 2] > -.06) & (q[:, 2] < -.02)]
        temple = np.abs(tm[:, 0]).max() if len(tm) else .072 * k
        extra = [c for c in s.cards if c.name in ('hair', 'wig')] + [c for c in s.parts if c.name == 'mane']
        vol = max([0.] + [float(np.percentile(c.v[:, 1], 97) - s.top) for c in extra])
        nk = v[np.abs(v[:, 1] - (s.chin[1] - .03 * k)) < .012]
        neck = [np.abs(nk[:, 0]).max(), (nk[:, 2].min() + nk[:, 2].max()) / 2, np.ptp(nk[:, 2]) / 2] if len(nk) > 5 else [.06, s.rc[2], .06]
        # rings around the skull where a hat sits
        hy = s.eye[1] + .05 * k; a = np.linspace(0, 2 * np.pi, 16, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); c = np.array([0, hy, s.skull[2]])
        V, T, _ = merge([(s.v, s.t[(s.cls == 0) | (s.cls == 3)], np.zeros((len(s.v), 2)))] + [(x.v, x.t, x.uv) for x in extra])
        ring = lambda bv: (lambda r: np.where(r[1] >= 0, .3 - r[0], .09))(bv.cast(c + d * .3, -d, .3))
        bare = ring(s.bvh); full = np.minimum(ring(BVH(V, T)), bare + .03)
        return dict(eye=r4(e), eyeR=round(float(s.eyeRad), 4), bridge=round(bridge, 4), front=round(float(max(front, s.eyeFront + .008)), 4), ear=r4(earp), temple=round(float(temple), 4),
                    mouth=r4(s.mouth), nose=r4(s.nose), chin=r4(s.chin), skull=r4(s.skull), skullR=r4(s.skullR), top=round(float(s.top), 4), vol=round(vol, 4), k=round(float(k), 3),
                    neck=r4(neck), joint=r4(s.pivot), hat=dict(y=round(float(hy), 4), r=r4(full), b=r4(bare)))

    def mane(h, col, thick, strands=300, **o):
        """A sculpted mass of hair with loose strands over it."""
        so = {k[2:]: o.pop(k) for k in list(o) if k.startswith('s_')}
        h.hair(col); h.nohair = True; o.setdefault('seed', h.seed)
        p = h.add(groomer.mane(h, col, thick, **o))
        if strands: h.cards.append(groomer.fringe(h, p, strands, seed=h.seed, **so))
        return p
    def fleece(h, col, thick=.012, strands=300, cheek=0., neck=0., stache=1., only=None, **o):
        so = {k[2:]: o.pop(k) for k in list(o) if k.startswith('s_')}; zone = dict(cheek=cheek, neck=neck, stache=stache)
        h.beardcol = hexc(col); p = h.add(groomer.fleece(h, col, thick, zone, only, h.seed, **o))
        m = ss(-.008, .006, h.zone(h.pos, **zone)) * (1 - h.lips * .9) * h.outer * groomer.only(only, (h.pos - h.mouth) / h.k)
        h.col = over(h.col, hexc(col) * .8, blur(m, 2) * .9); h.matte = np.maximum(h.matte, m)
        so.setdefault('length', .022); so.setdefault('width', .013); so.setdefault('cells', (5, 6, 1))
        if strands: h.cards.append(groomer.fringe(h, p, strands, seed=h.seed + 3, name='beard', **so))
        return p


# ------------------------------------------------------------------ borrowed hair and beards
_don = {}
def donor(name, res=1024):
    """Another head, prepared only to lend its hair or beard."""
    key = (name, res)
    if key not in _don:
        S = source(name); sex = 'female' if S.female else 'male'
        b = reference(sex)[0]
        _don[key] = Head(b, 'donor', name, False, sex, 0, res=res)
    return _don[key]


def project(h, D, imgs, G=384, centre=(0, -.03, -.08), warp=None):
    """Samples images of donor D at each texel of head h by casting rays through both heads."""
    O = D.S; m = O.cls == 0; UV = O.uv[m].reshape(-1, 2); V = (O.v[O.t[m].ravel()] - O.eye) / O.k
    bvh = BVH(V, np.arange(len(V)).reshape(-1, 3))
    q = resize((h.pos - h.eye) / h.k, G).reshape(-1, 3).astype(float)
    if warp: q = warp(q)
    c = np.array(centre); d = norm(q - c); t, hit, w = bvh.cast(c + d * .3, -d, .3)
    uv = bvh.at(UV, hit, w).reshape(G, G, 2); ok = (hit >= 0).reshape(G, G)
    uv = resize(fill(uv, ok), h.N)
    return [sample(i, uv) for i in imgs], resize(ok * 1., h.N)


def _transplant(h, name, col=None, warp=None, puff=0., size=1., off=(0, 0, 0), contrast=.8, cards=True, shell=True, keep=None, gap=.004, mirror=False, gain=1., lump=0., cut=.5):
    """Wears another head's hair: its sculpted mass and its loose cards, refitted to this skull."""
    D = donor(name, 1024 if h.hero else 512); h.used.append(f'rb:{name}')
    col = hexc(col) if col is not None else D.haircol
    M = np.array([-1., 1, 1]) if mirror else np.ones(3)
    sc = h.k / D.k * size
    def move(P):
        q = (P - D.eye) / D.k * M
        if warp: q = warp(q.copy())
        P = h.eye + (q * size + np.asarray(off)) * h.k
        if lump: P = P + norm(P - (h.skull)) * (fbm3(q * 28, h.seed + 3, 2) * lump * h.k)[:, None]
        return P
    # keep the borrowed mass outside this skull
    sc_ = groomer.Scalp(h)
    def clear(P, g):
        o, d = sc_.out(P); return P + o * np.maximum(g * h.k - d, 0)[:, None]
    i, V, T, N = D.surface(); hm = D.vert(D.hairm)
    q = (V - D.eye) / D.k
    if keep: hm = hm * keep(q)
    full = np.zeros(len(D.v)); full[i] = hm
    h.hair(col); h.nohair = True
    # paint under it
    (dm,), ok = project(h, D, [D.hairm])
    h.col = over(h.col, col * .8, dm * ok * h.outer * .9); h.sethair(np.maximum(h.hairm, dm * ok * h.outer))
    if shell:
        sel = (full[D.t[D.cls == 0]] > cut).sum(1) >= 2
        idx = np.where(D.cls == 0)[0][sel]; m = np.zeros(len(D.t), bool); m[idx] = True
        vi, uv, t, cn = D.corners(m)
        if mirror: t = t[:, ::-1]
        P = move(D.v[vi]); o = norm(P - sc_.c)
        P = clear(P + o * puff * h.k, gap)
        # tuck the rim into the scalp
        _, inv = weld(P); be = border(inv[t]); rim = np.zeros(inv.max() + 1); rim[be.ravel()] = 1
        A = adjacency(len(rim), inv[t]); e = relax(rim, A, 2, .5)[inv]
        o, d = sc_.out(P); P = P - o * (np.clip(e * 2, 0, 1) * np.minimum(d + .004 * h.k, .012 * h.k))[:, None]
        L = lum(D.col); mean = np.median(L[(D.hairm > .6) & D.cov])
        img = np.clip(col * gain * np.clip((L / (mean + .01)) ** contrast, .4, 1.9)[..., None], 0, 1)
        img = fill(img, (D.hairm > .5) & D.cov)
        n = norm(norm(cn * M) * .5 + norm(P - sc_.c) * .5)
        p = Part('mane', P, t, uv, None, n, img, 'hair', D.nrm, .62, px=768 if h.hero else 384)
        p.aux = h.sway(P) * .4; p.W = h.hang(P, p.aux); p.edge = 1 - np.clip(e * 2, 0, 1)
        h.add(p); h.mass = p
    if cards and (D.cls == 4).any():
        img = D.S.img('hair', 1024 if h.hero else 512, 'RGBA')
        vi, uv, t, cn = D.corners(D.cls == 4)
        q = (D.v[vi] - D.eye) / D.k
        lab = islands(len(vi), t); bad = np.zeros(len(vi), bool)
        for l in np.unique(lab):
            k = lab == l; c = q[k].mean(0)
            if abs(c[1]) < .025 and c[2] > -.005 and abs(c[0]) < .06 and np.ptp(q[k][:, 1]) < .03: bad[k] = True
            if keep and keep(c[None])[0] < .5: bad[k] = True
        t = t[~bad[t[:, 0]]]
        if mirror: t = t[:, ::-1]
        P = move(D.v[vi]); P = clear(P + norm(P - sc_.c) * puff * h.k, gap + .003)
        L = lum(img); a = img[..., 3]; mean = np.median(L[a > .3])
        g = fill(np.clip(.58 * gain * (L / max(mean, .03)) ** .7, .25, 1), a > .15)
        c = Part('wig', P, t, uv, None, norm(norm(P - sc_.c) * .7 + norm(cn * M) * .3), np.stack([g, g, g, a], -1), 'hair', alpha=True)
        c.take(*sub(t)); c.aux = h.sway(c.v) * .5; c.W = h.hang(c.v, c.aux); c.crop = False; c.lodkeep = True
        h.cards.append(c)
    return h


def _hat(h, name='fedora01', col=None, band=None, size=1., lift=0., tilt=0., fwd=0., contrast=.8, kind='cloth', budget=None):
    """A hat from the packs, seated on this skull; hair beneath it is pressed flat."""
    p = proxy(name); b = h.b; v = b.f(fit(p, b.raw)); h.used.append(name)
    sc = groomer.Scalp(h); k = h.k
    # measure the hat's opening against the skull
    r = h.skullR / b.skullR; c0 = b.skull
    v = h.skull + (v - c0) * mix(np.full(3, r.mean()), r, .6) * size + np.array([0, lift, fwd]) * k
    if tilt: v = (v - h.skull) @ rot([1, 0, 0], tilt).T + h.skull
    # grow it until the skull fits inside
    for _ in range(6):
        o, d = sc.out(v); up = (v[:, 1] > h.eye[1] + .05 * k)
        need = np.percentile(d[up], 8) if up.any() else 0
        if need > .002 * k: break
        v = h.skull + (v - h.skull) * 1.03
    i, uv, t = split(p['T'], p['U'], p['vt']); R = 512 if h.hero else 256
    img = load(p['tex']['diffuse'], R, 'RGB') if 'diffuse' in p['tex'] else np.full((R, R, 3), .5, np.float32)
    L = lum(img); hits = uvhits(uv, t, R, R, 1.5); mean = np.median(L[hits.cov])
    if col is not None: img = np.clip(hexc(col) * np.clip((L / max(mean, .05)) ** contrast, .5, 1.5)[..., None], 0, 1)
    if band is not None:
        lab = islands(len(v), p['T'])[p['T'][:, 0]]; m = np.zeros(len(i))
        for l in np.unique(lab):
            sel = p['T'][lab == l]; q = v[sel].reshape(-1, 3)
            if np.ptp(q[:, 1]) < .045 * k and np.ptp(q[:, 0]) < .24 * k and q[:, 1].mean() < v[:, 1].mean(): m[np.isin(i, sel)] = 1
        bm = hits.get(m); img = over(img, hexc(band), bm)
    nrm = load(p['tex']['normalmap'], R, 'RGB')[..., :2] * 2 - 1 if 'normalmap' in p['tex'] else None
    part = Part('hat', v[i], t, uv, rigid(len(i), 'head'), vnorm(v, p['T'])[i], img.astype(np.float32), kind, nrm, px=R)
    part.reduce(budget or (2500 if h.hero else 900), .03); h.add(part)
    # the line the hat sits on
    a = np.arctan2(v[:, 0], v[:, 2] - h.skull[2]); rr = np.hypot(v[:, 0], v[:, 2] - h.skull[2]); inner = rr < np.percentile(rr, 60)
    bins = np.linspace(-np.pi, np.pi, 17); low = np.array([v[inner & (a >= bins[j]) & (a <= bins[j + 1]), 1].min(initial=9) for j in range(16)]); low[low > 8] = low[low < 8].max()
    mid = (bins[:-1] + bins[1:]) / 2
    def press(P, keep=.0):
        y0 = np.interp(np.arctan2(P[:, 0], P[:, 2] - h.skull[2]), mid, low, period=2 * np.pi) + .005
        o, d = sc.out(P); f = ss(y0 - .01, y0 + .015, P[:, 1]); return P - o * (np.maximum(d - .001, 0) * f)[:, None], P[:, 1] - y0
    for q in h.parts:
        if q.name == 'mane': q.v, _ = press(q.v)
    for c in h.cards:
        if c.name in ('wig', 'hair'):
            c.v, up = press(c.v); c.keep((up[c.t] < .02).any(1))
    hv = np.unique(h.t[h.cls == 4])
    if len(hv):
        P, up = press(h.v[hv]); h.v[hv] = P; U = np.zeros(len(h.v)); U[hv] = up; h.cls[(h.cls == 4) & (U[h.t] > .02).all(1)] = 9
    h.hat = part
    return part


def _unpin(h):
    """Flattens a tied-back tail of hair against the skull."""
    k = h.k; c = h.eye + np.array([0, .01, -.085]) * k; rad = np.array([.082, .12, .105]) * k
    q = (h.v - c) / rad; r = np.linalg.norm(q, axis=1); back = ss(-.2, -.5, q[:, 2]) * ss(-1.3, -1., q[:, 1])
    h.cls[(h.cls == 4) & (r[h.t].mean(1) > 1.05) & (q[h.t].mean(1)[:, 2] < -.3)] = 9
    f = mix(1., np.minimum(1, 1 / np.maximum(r, 1e-6)), back)
    h.v = c + (h.v - c) * f[:, None]
    h.bvh = BVH(h.v, h.skinT); h.skull = c + [0, .01 * k, 0]; h.skullR = rad * [.95, .85, .95]
    if hasattr(h, '_surf'): del h._surf
    return h


def _bun(h, el=-.1, r=.04):
    sc = groomer.Scalp(h); k = h.k; d = sc.dir(np.array(3.14), np.array(el)); c = sc.c + d * (float(sc.rad(np.array(3.14), np.array(el))) + r * .5 * k)
    g, hh = groomer.locks(256, h.seed, 1.2)
    v, t, uv = blob(c, (r * 1.15 * k, r * k, r * .85 * k), 16, 10)
    v = v + norm(v - c) * (noise3(v * 60, h.seed) * .004 * k)[:, None]
    h.add(Part('bun', v, t, uv, rigid(len(v), 'head'), None, np.clip(h.haircol * (.5 + 1. * g)[..., None], 0, 1), 'hair', bump(hh, 2.), .6, px=128)); return h


def _rollers(h, col='#f08ab0', r=.019):
    """Hair wound on rollers in rows over the crown."""
    sc = groomer.Scalp(h); k = h.k; G, H = [], []
    spots = [(0, t) for t in (-.8, -.35, .1, .55, 1.0, 1.45, 1.9)] + [(sx * .8, t) for t in (-.4, .1, .6, 1.1, 1.6) for sx in (1, -1)]
    for x, t in spots:
        d = norm(np.array([x, np.cos(t), -np.sin(t)])); az, el = np.arctan2(d[0], d[2]), np.arcsin(d[1])
        c = sc.c + d * (float(sc.rad(az, el)) + r * .7 * k)
        ax = np.array([1., 0, 0]); ax = norm(ax - d * (ax @ d)); L = (.03 if x == 0 else .022) * k
        G.append(tube([c - ax * L * 1.4, c + ax * L * 1.4], r * .92 * k, 8)); H.append(tube([c - ax * L * .6, c - ax * L * .4, c + ax * L * .4, c + ax * L * .6], np.array([.98, 1.08, 1.08, .98]) * r * k, 10))
    for g, cc, kd in ((merge(G), col, 'gloss'), (merge(H), h.haircol, 'hair')): h.add(solid('roller', g, cc, rigid(len(g[0]), 'head'), kd, .6))
    return h


def _bloom(h, col='#f6f2ea', az=1.9, el=.15, r=.035, out=.02):
    """A flower pinned in the hair."""
    sc = groomer.Scalp(h); k = h.k; d = sc.dir(np.array(az), np.array(el))
    dist = float(sc.rad(np.array(az), np.array(el)))
    # sit on the outside of whatever hair is there
    V = np.concatenate([h.v[np.unique(h.t[h.cls < 5])]] + [c.v for c in h.cards]); q = V - sc.c; along = q @ d
    near = np.linalg.norm(q - along[:, None] * d, axis=1) < r * k
    if near.any(): dist = max(dist, np.percentile(along[near], 90))
    c = sc.c + d * (dist + out * .3 * k)
    u = norm(np.cross(d, [0, 1, 0])); w = np.cross(d, u); R = np.stack([u, w, d], 1); G = []
    for ring, (n, dd, sz) in enumerate(((8, .6, .45), (6, .34, .38), (1, 0, .3))):
        for i in range(n):
            a = i / n * 2 * np.pi + ring; o = (u * np.cos(a) + w * np.sin(a)) * dd * r * k
            G.append(blob(c + o + d * ring * .008 * k, (sz * r * k, sz * r * k, .3 * r * k), 8, 5, 1, R))
    g = merge(G); p = h.add(solid('bloom', g, col, rigid(len(g[0]), 'head'), 'cloth')); p.occl = False; p.ao = p.ao * .95; return h


def _earrings(h, col='#d8b050', drop=.012, r=.005):
    k = h.k; i, V, T, N = h.surface(); q = (V - h.eye) / k; G = []
    for sg in (1, -1):
        m = (q[:, 0] * sg > .055) & (q[:, 1] > -.07) & (q[:, 1] < 0) & (q[:, 2] < -.06) & (q[:, 2] > -.14)
        if m.sum() < 5: continue
        E = V[m]; out = E[np.abs(E[:, 0]) > np.percentile(np.abs(E[:, 0]), 60)]; c = out[out[:, 1].argmin()]
        G.append(blob(c + [sg * .002, -drop * k, 0], (r * k, r * 1.3 * k, r * k), 8, 6))
    if G: g = merge(G); h.add(solid('earrings', g, col, rigid(len(g[0]), 'head'), 'metal'))
    return h


def _hardhat(h, col='#e8b820'):
    sc = groomer.Scalp(h); k = h.k; c = sc.c + [0, .012 * k, .0]
    rx, rz, ry = h.skullR[0] + .022 * k, h.skullR[2] + .025 * k, h.skullR[1] + .03 * k
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False); fr = np.maximum(np.cos(a), 0) ** 2
    rows = [(1.08 + .3 * fr, -.004), (1.0, 0.)] + [(np.cos(t) * np.ones(28), np.sin(t)) for t in np.linspace(.15, np.pi / 2, 8)]
    G = np.array([np.stack([np.sin(a) * rx * s, c[1] + ry * y - .012 * k * np.maximum(-np.cos(a), 0) * (1 - max(y, 0)), c[2] + np.cos(a) * rz * s], 1) for s, y in rows])
    v, t, uv = grid(G, True); t = outward(v, t, c - [0, .05, 0])
    g = (v, np.concatenate([t, t[:, ::-1]]), uv); p = h.add(solid('hat', g, col, rigid(len(v), 'head'), 'gloss', .35)); p.n = vnorm(v, t)
    h.nocards(); return h


def _pad(h, col='#f1efe8'):
    """A gauze pad taped to the side of the neck."""
    k = h.k; i, V, T, N = h.surface()
    c = h.chin + np.array([.055, -.03, -.05]) * k; j = cKDTree(V).query(c)[1]; c, n = V[j], N[j]
    up = norm(np.array([0, 1., 0]) - n * n[1]); sd = np.cross(up, n); R = np.stack([sd, up, n], 1)
    g = blob(c + n * .004, (.026 * k, .02 * k, .005 * k), 12, 6, .35, R); W, _ = h.follow(g[0]); h.add(solid('gauze', g, col, W, 'cloth'))
    for dy in (-.012, .012):
        g = blob(c + n * .008 + up * dy * k, (.034 * k, .005 * k, .002 * k), 8, 4, .3, R); W, _ = h.follow(g[0]); h.add(solid('tape', g, '#e6dccb', W, 'cloth'))
    return h


Head.wearhat = _hat; Head.rollers = _rollers; Head.pad = _pad; Head.bloom = _bloom; Head.unpin = _unpin; Head.bun = _bun; Head.earrings = _earrings; Head.hardhat = _hardhat


def _whiskers(h, col=None, src='Delivery_Male_01', amt=1., bulk=0., drop=0., grow=0., contrast=.8, strands=0, fill_=0., cheek=0., only=None, **so):
    """A beard borrowed from a bearded head, painted on and, with bulk, pushed out from the jaw."""
    D = donor(src, 1024 if h.hero else 512); h.used.append(f'rb:{src}')
    L = lum(D.col); zone = ss(-.03, -.005, D.zone(D.pos, cheek=.02, neck=.02))
    mask = blur(ss(.8, .5, L / lum(D.ref)) * zone * D.outer, D.N / 400)
    mask = np.clip(blur(ndimage.grey_closing(mask, size=int(D.N / 100)), D.N / 300) * 1.2, 0, 1) * zone
    warp = None
    if grow:   # reach higher up the cheeks
        my = h.my
        def warp(q):
            q = q.copy(); up = ss(my - .01, my + .05, q[:, 1]) * ss(.02, .04, np.abs(q[:, 0])); q[:, 1] -= grow * up; return q
    (bm, bl, bn), ok = project(h, D, [mask, L, D.nrm], warp=warp)
    mean = np.median(L[mask > .7]); col = hexc(col) if col is not None else np.median(D.col[mask > .7], 0)
    bm = bm * ok
    if fill_:   # a fuller beard than the donor's
        z = h.zone(h.pos, cheek=cheek) + h.nz(50, 21) * .003 + h.nz(250, 22) * .0015
        qm = (h.pos - h.mouth) / h.k; az = np.abs(np.arctan2(qm[..., 0], qm[..., 2] + .13))
        burn_ = ss(.1, .05, np.abs(az - 1.08)) * ss(.1, .08, qm[..., 1]) * ss(-.03, 0, qm[..., 1])   # sideburns join the hair
        fz = np.maximum(ss(-.004, .012, z), blur(burn_, h.N / 300)) * fill_
        # borrow strand detail from lower down where the donor is bare
        (bl2,), _ = project(h, D, [L], warp=lambda q: q + np.array([0, -.025, 0]) * ss(h.my - .02, h.my + .03, q[:, 1])[:, None])
        st = noise(h.N, (h.N / 120, h.N / 700), h.seed + 23)
        bl = mix(np.clip(bl2, mean * .7, mean * 1.3) * (1 + .15 * st), np.minimum(bl, mean * 1.5), ss(.5, .95, bm)); bm = np.maximum(bm, fz)
        lipm = np.exp(-((h.ax / (h.mouthW / h.k * .95)) ** 4 + ((h.y - h.my) / .0055) ** 2)) * (h.z > 0)
    else: lipm = h.lips
    bm = bm * h.outer * amt * groomer.only(only, (h.pos - h.mouth) / h.k) * (1 - .85 * lipm)
    h.beardcol = col
    h.col = over(h.col, np.clip(col * np.clip((bl / (mean + .01)) ** contrast, .4, 2.)[..., None], 0, 1), bm)
    h.nrm = h.nrm * (1 - bm[..., None]) + bn * bm[..., None]; h.matte = np.maximum(h.matte, bm)
    h.beardm = bm
    if bulk or drop:
        i, V, T, N = h.surface(); A = adjacency(len(V), T); w = relax(h.vert(blur(bm, h.N / 60)), A, 3, .5)
        q = (V - h.mouth) / h.k
        low = ss(.0, -.05, q[:, 1]); chin = ss(.07, .01, np.abs(q[:, 0])); side = ss(-.13, -.06, q[:, 2])
        lump = 1 + .35 * noise3(V * 45, h.seed + 5)
        d = N * (bulk * w * (.4 + .6 * low) * side * lump)[:, None] * h.k + np.array([0, -1, .3]) * (drop * w * low * (.3 + .7 * chin) * lump)[:, None] * h.k
        h.v[i] += relax(d, A, 2, .5); del h._surf
        h.bvh = BVH(h.v, h.skinT)
    if strands: h.cards.append(groomer.fuzz(h, strands, **so))
    return h


Head.transplant = _transplant
Head.whiskers = _whiskers
