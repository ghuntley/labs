# A figure under construction: a Rocketbox body and head on the shared rig, with painted
# textures, fitted accessories and facial shapes.
import os, sys, glob, math, functools, contextlib
import numpy as np, cv2
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import baker, lmap

# Surface classes understood by js/gfx/cast/shade.js, with their usual roughness.
CLS = {'cloth': 0, 'leather': 1, 'nylon': 2, 'denim': 3, 'knit': 4, 'silk': 5, 'hair': 6, 'eye': 7, 'mouth': 8, 'metal': 9, 'gloss': 10, 'glow': 11, 'glass': 12, 'skin': 13, 'matte': 14, 'mirror': 15, 'lash': 16, 'velvet': 17, 'canvas': 18, 'rubber': 19}
ROUGH = {'cloth': .82, 'leather': .5, 'nylon': .62, 'denim': .85, 'knit': .92, 'silk': .45, 'hair': .45, 'eye': .08, 'mouth': .3, 'metal': .3, 'gloss': .25, 'glow': .5, 'glass': .1, 'skin': .5, 'matte': .7, 'mirror': .06, 'lash': .6, 'velvet': .9, 'canvas': .88, 'rubber': .55}
# dye regions: 0 none, 1 top, 2 legs, 3 shoes, 4 hands
side = lambda *n: tuple(x + s for x in n for s in 'LR')
TORSO = ('hips', 'spine', 'chest', 'chest2') + side('clav')
ARMS = side('ua', 'fa', 'twist')
HANDS = side('hand', 'fing', 'fing2', 'thumb', 'thumb2', 'idx', 'idx2')
LEGS = side('th', 'sh'); FEET = side('ft', 'toe')
def ws(W, bones): return W[..., [B[b] for b in bones]].sum(-1)
NS = len(SHAPE_NAMES)

def hexc(h):
    if not isinstance(h, str): return np.asarray(h, np.float32)
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def rs(a, w, h=None):
    h = h or w; a = np.asarray(a, np.float32)
    return a if a.shape[:2] == (h, w) else cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_LINEAR)
def blur(a, s): return cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), max(s, .1)) if s > 0 else a
def noise(h, w, s, seed=0):
    r = np.random.default_rng(seed).standard_normal((h, w)).astype(np.float32)
    r = ndimage.gaussian_filter(r, s, mode='wrap'); return r / (r.std() + 1e-9)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return (t * t * (3 - 2 * t)).astype(np.float32)
def mix(a, b, m):
    m = np.asarray(m, np.float32)
    if np.ndim(a) == 3 and m.ndim == 2: m = m[..., None]
    return a * (1 - m) + b * m
def h2n(h, k=1.0):
    """Height to GL tangent-space xy."""
    gy, gx = np.gradient(h.astype(np.float32)); n = np.dstack([-gx * k, gy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n[..., :2]
def fillout(a, mask):
    if mask.all() or not mask.any(): return a
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); return a[i[0], i[1]]

# ------------------------------------------------------------------ mesh helpers
def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return norm(N)
def edges(F): return np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
def adjacency(n, F):
    e = edges(F); e = np.concatenate([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A.data[:] = 1; return A
def relax(V, A, it=5, k=.5, fixed=None):
    deg = np.asarray(A.sum(1)).ravel()[:, None] + 1e-9
    for _ in range(it):
        st = (A @ V) / deg - V
        if fixed is not None: st[fixed] = 0
        V = V + st * k
    return V
def border(F):
    e = edges(F); u, c = np.unique(np.sort(e, 1), axis=0, return_counts=True); return u[c == 1]
def weld(P, q=2000):
    _, idx, inv = np.unique(np.round(P * q).astype(np.int64), axis=0, return_index=True, return_inverse=True); return idx, inv.ravel()
def onehot(b, n=1):
    W = np.zeros((n, NB)); W[:, B[b]] = 1; return W

class Mesh:
    """Indexed mesh. `w` is the welded id of each vertex, so that seams stay closed."""
    def __init__(s, P, N, UV, W, F, S=None, w=None, cls='cloth', reg=0, cut=False, grp='', tag=''):
        s.P, s.N, s.UV, s.W, s.F = (np.asarray(a, float) for a in (P, N, UV, W, F)); s.F = s.F.astype(np.int64)
        n = len(s.P); s.S = S; s.w = weld(s.P, 20000)[1] if w is None else np.asarray(w)
        s.cls = np.broadcast_to(np.asarray(CLS[cls] if isinstance(cls, str) else cls), (n,)).copy()
        s.reg = np.broadcast_to(np.asarray(reg), (n,)).copy()
        s.cut, s.grp, s.tag = cut, grp, tag; s.ao = np.ones(n)
    def take(s, F):
        u, inv = np.unique(F, return_inverse=True)
        m = Mesh(s.P[u], s.N[u], s.UV[u], s.W[u], inv.reshape(-1, 3), None if s.S is None else s.S[u], s.w[u], s.cls[u], s.reg[u], s.cut, s.grp, s.tag)
        m.ao = s.ao[u]; return m
    def renorm(s):
        _, inv = np.unique(s.w, return_inverse=True); V = np.zeros((inv.max() + 1, 3)); V[inv] = s.P
        s.N = vnormals(V, inv[s.F])[inv]; return s

# ------------------------------------------------------------------ sources
class Raw:
    def __init__(s, name):
        d = np.load(f'{WORK}/raw/{name}.npz'); meta = json.loads(str(d['meta']))
        s.name = name; s.dir = f'{SRC}/rb/{name}'; s.female = 'Female' in name
        bones, par = meta['bones'], meta['par']; s.idx = {b: i for i, b in enumerate(bones)}
        s.BJ = conv(d['M'][:, :3, 3]); s.mats = meta['mats']
        W0 = d['W'].astype(float); s.W0 = W0
        M = np.zeros((len(bones), NB))
        for i, b in enumerate(bones):
            t, k = target(b), i
            while t is None: k = par[k]; t = target(bones[k]) if k >= 0 else 0
            M[i, t] = 1
        W = W0 @ M; W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)
        S0, R, T = tpose(s.sj)
        P0, N0 = conv(d['P']), norm(conv(d['N']))
        # each extra bone follows the tracked bone it hangs from
        root = []
        for i in range(NB):
            j = i
            while j >= NT: j = PAR[j]
            root.append(j)
        P = np.zeros_like(P0); N = np.zeros_like(N0)
        for i in range(NT):
            w = W[:, [j for j in range(NB) if root[j] == i]].sum(1)[:, None]
            if w.max() == 0: continue
            P += w * ((P0 - S0[i]) @ R[i].T + T[i]); N += w * (N0 @ R[i].T)
        J = np.zeros((NB, 3)); J[:NT] = T
        for i in range(NT, NB):
            b = BONES[i]; r = root[i]
            if b[:-1] in LIMB: J[i] = R[r] @ (s.sj(src_name(b)) - S0[r]) + T[r]
        for sd in 'LR':
            fa, ha, tw = B['fa' + sd], B['hand' + sd], B['twist' + sd]
            ax = J[ha] - J[fa]; J[tw] = J[fa] + ax * 0.6
            t = sstep(0.25, 0.95, (P - J[fa]) @ ax / (ax @ ax)) * 0.85
            W[:, tw] = W[:, fa] * t; W[:, fa] *= 1 - t
            J[B['eye' + sd]] = s.sj(sd + 'Eye')
        J[B['hair']] = J[5] + (0, 0.08, -0.09); J[B['hair2']] = J[5] + (0, -0.12, -0.1)
        s.P, s.N, s.W, s.J = P, norm(N), W, J
        s.S = conv(d['S']) * np.array([GAIN[n] for n in SHAPE_NAMES])[None, :, None]; s.F = d['I'].astype(np.int64); s.UV = d['UV'].astype(float); s.TM = d['TM']
        s.kinds = ['body' if 'body' in m else 'head' if 'head' in m else 'hair' if 'opacity' in m else 'extra' for m in s.mats]
    def sj(s, n): return s.BJ[s.idx[n]]
    def bw(s, *names): return sum(s.W0[:, s.idx[n]] for n in names if n in s.idx)
    def mesh(s, kind, **k):
        sel = np.isin(s.TM, [i for i, q in enumerate(s.kinds) if q == kind])
        if not sel.any(): return None
        F, UV = s.F[sel], s.UV[sel]
        key = np.c_[F.ravel(), np.round(UV.reshape(-1, 2) * 8192)].astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        v = F.ravel()[first]
        m = Mesh(s.P[v], s.N[v], UV.reshape(-1, 2)[first], s.W[v], inv.reshape(-1, 3), s.S[v] if kind != 'body' else None, v, **k)
        return m
    def image(s, kind, what='color', size=1024):
        stem = next((m for m, q in zip(s.mats, s.kinds) if q == kind), None)
        if stem is None: return None
        c = sorted(glob.glob(f'{s.dir}/{stem}_{what}*.tga')) or sorted(glob.glob(f'{s.dir}/*{stem.split("_", 1)[1]}*{what}*.tga'))
        if not c: return None
        im = Image.open(c[0]).convert('RGBA' if kind == 'hair' else 'RGB')
        return rs(np.asarray(im, np.float32) / 255, size)

def raster(m, S, *chans):
    """Per-texel interpolation of vertex channels over a mesh's UVs, padded outward. Returns (maps, coverage)."""
    tid = np.full((S, S), -1, np.int32); bary = np.zeros((S, S, 3), np.float32); dist = np.full((S, S), 1e9, np.float32)
    lmap._raster(np.c_[m.UV[:, 0] * S, (1 - m.UV[:, 1]) * S].astype(np.float64), m.F.astype(np.int64), S, S, tid, bary, dist)
    cov = tid >= 0; tri = m.F[tid[cov]]; w = bary[cov][:, :, None]
    ind = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    out = []
    for c in chans:
        c = np.asarray(c, np.float32); c2 = c.reshape(len(c), -1)
        a = np.zeros((S, S, c2.shape[1]), np.float32); a[cov] = (c2[tri] * w).sum(1); a = a[ind[0], ind[1]]
        out.append(a[..., 0] if c.ndim == 1 else a)
    return out, cov

def chroma(a): return a / (a.sum(-1, keepdims=True) + 1e-3)
def skinlike(a, ref, tol=1.0):
    c = chroma(a); r = ref / ref.sum()
    d = np.sqrt(((c[..., :2] - r[:2]) ** 2).sum(-1)); l = lum(a) / max(lum(ref), .02)
    return (1 - ss(.022 * tol, .05 * tol, d)) * ss(.4, .6, l) * (1 - ss(1.35, 1.7, l))

def dye(a, mask, col, k=1.0, flat=0.0, S=None):
    """Recolour the masked texels, keeping their shading."""
    sel = mask > .5
    if sel.sum() < 20: return a
    S = S or a.shape[0]; l = lum(a); mean = max(float(np.median(l[sel])), .03)
    if flat:
        # drop printed patterns: keep broad shading and a little fine grain
        broad = blur(l * mask, S / 40) / (blur(mask, S / 40) + 1e-3); fine = l - blur(l, S / 300)
        sp = .5 * (1 - flat) + .08
        l = mix(l, np.clip(broad, mean * (1 - sp), mean * (1 + sp)) + np.clip(fine, -.03, .03) * (1 - flat * .5), min(1, flat * 1.15))
    rel = np.clip(1 + (np.clip(l / mean, .15, 3) - 1) * k, .2, 2.0)
    c = hexc(col); out = c * rel[..., None] + np.clip(rel - 1, 0, 1)[..., None] * .035
    return mix(a, np.clip(out, 0, 1), mask)

def rehair(a, mask, col, k=1.0):
    """Recolour hair. Dark hair lifted to a light colour keeps its strands without blowing out."""
    sel = mask > .5
    if sel.sum() < 20: return a
    l = lum(a); lo, mid, hi = np.percentile(l[sel], [5, 50, 97]); c = hexc(col)
    t = np.clip((l - mid) / (hi - lo + .02), -1, 1.2)
    up = lum(c) > mid * 1.3
    gain = np.exp(t * (.55 if up else 1.1) * k)
    return mix(a, np.clip(c * gain[..., None] * (.8 if up else .92), 0, 1), mask)


BALD = {'Business_Male_04', 'Business_Male_07', 'Construction_Male_02'}

class Fig:
    def __init__(s, body, head=None, size=1024, sub=True, seed=1):
        s.S = S = size; s.sub = sub; s.rng = np.random.default_rng(seed); s.seed = seed
        r = s.raw = Raw(body); h = s.hraw = Raw(head) if head and head != body else r
        s.J = r.J.copy(); s.female = r.female; s.parts = []; s.grp = ''; s.meta = {}
        s.hy, s.nk = s.J[0, 1], s.J[4, 1]; s.k = s.hy / .9
        s.body = s.body0 = r.mesh('body', cls='cloth', reg=1, tag='body')
        s.head = h.mesh('head', cls='hair', tag='head'); s.hair = h.mesh('hair', cls='hair', cut=True, tag='hair')
        s.off = r.J[5] - h.J[5]
        if h is not r: s._graft()
        s.eye = h.sj('LEye') + s.off; s.lip = h.sj('MUpperLip') + s.off; s.nose = h.sj('MNose') + s.off
        s.J[B['eyeL']] = s.eye; s.J[B['eyeR']] = h.sj('REye') + s.off
        s.J[B['hair']] = s.J[5] + np.array((0, .06, -.1)) * s.k; s.J[B['hair2']] = s.J[5] + np.array((0, -.14, -.12)) * s.k
        s.bimg = r.image('body', size=S); s.bn = s._nrm(r, 'body'); s.bspec = s._spec(r, 'body')
        s.himg = h.image('head', size=S); s.hn = s._nrm(h, 'head'); s.hspec = s._spec(h, 'head')
        s.himg0 = s.himg.copy(); s.bimg0 = s.bimg.copy()
        s.hairimg = h.image('hair', size=S // 2) if s.hair is not None else None
        if s.hairimg is None: s.hair = None
        s.keep = np.ones(len(s.body.F), bool)
        s.swatches = []; s.strand = None; s.matched = False; s.shapes = list(SHAPE_NAMES); s.hires = 0; s.wrinkle = None; s.photo = None
        s._head_regions(); s._body_regions()

    def match(s):
        """Give a borrowed head hands of its own colour."""
        if s.hraw is s.raw or s.matched: return s
        s.matched = True; g = (s.skin ** 2.2) / (s.bskinref ** 2.2 + 1e-4)
        s.bimg = mix(s.bimg, np.clip((s.bimg ** 2.2) * g, 0, 1) ** (1 / 2.2), s.bskin); s.bskinref = s.skin.copy(); return s

    def _nrm(s, r, k):
        n = r.image(k, 'normal', s.S); return np.zeros((s.S, s.S, 2), np.float32) if n is None else n[..., :2] * 2 - 1
    def _spec(s, r, k):
        n = r.image(k, 'specular', s.S); return np.zeros((s.S, s.S), np.float32) if n is None else lum(n)
    def lm(s, n): return s.hraw.sj(n) + s.off

    def _graft(s):
        """Seat another avatar's head on this body, closing the seam at the neck."""
        old = s.raw.mesh('head'); new = s.head
        def seam(m, body):
            bv = np.unique(body.P.round(4), axis=0); idx, inv = weld(m.P, 5000); V = m.P[idx]; b = np.unique(border(inv[m.F]))
            d, _ = cKDTree(bv).query(V[b]); return V[b][d < .004]
        ob = seam(old, s.body); nb = seam(new, s.hraw.mesh('body')) + s.off
        new.P = new.P + s.off
        if s.hair is not None: s.hair.P = s.hair.P + s.off
        if len(ob) > 4 and len(nb) > 4:
            # match the two seams by angle around the neck
            cz = (ob[:, 2].min() + ob[:, 2].max()) / 2; ang = lambda P: np.arctan2(P[:, 0], P[:, 2] - cz)
            o = np.argsort(ang(ob)); A = ang(ob)[o]; O = ob[o]
            A = np.r_[A - math.tau, A, A + math.tau]; O = np.vstack([O, O, O])
            dst = np.stack([np.interp(ang(nb), A, O[:, i]) for i in range(3)], 1)
            d2, j = cKDTree(nb).query(new.P, k=4); w = 1 / (d2 + .002); w /= w.sum(1, keepdims=True)
            mv = ((dst - nb)[j] * w[..., None]).sum(1)
            fall = 1 - sstep(0, .08, d2[:, 0])
            new.P = new.P + mv * fall[:, None]
            # weights at the seam come from the body
            _, bi = cKDTree(s.body.P).query(new.P); new.W = mix(new.W, s.body.W[bi], fall[:, None])

    # ------------------------------------------------------------ head regions
    def _head_regions(s):
        m, S, h = s.head, s.S, s.hraw
        eyew = ws(m.W, ('eyeL', 'eyeR'))
        c = m.UV[m.F].mean(1); pc = m.P[m.F].mean(1)
        iseye = eyew[m.F].mean(1) > .5
        # the mouth interior is the UV island in the lower left corner
        G = sparse.coo_matrix((np.ones(m.F.size), (m.F.ravel(), np.roll(m.F, 1, 1).ravel())), shape=(len(m.P),) * 2)
        _, comp = connected_components(G, directed=False); tc = comp[m.F[:, 0]]
        mouth = np.zeros(len(m.F), bool); extra = np.zeros(len(m.F), bool)
        main = tc[np.argmin(np.linalg.norm(pc - (s.eye * (0, 1, 1) + (0, -.03, .02)), axis=1))]
        for q in np.unique(tc):
            if q == main: continue
            sel = tc == q
            if iseye[sel].mean() > .5: continue
            p = pc[sel].mean(0) - s.lip
            if abs(p[0]) < .03 and abs(p[1]) < .04 and -.1 < p[2] < .01: mouth |= sel
            else: extra |= sel
        s.t_eye, s.t_mouth, s.t_extra, s.t_comp = iseye, mouth, extra, tc
        cls = np.full(len(m.P), CLS['hair']); cls[m.F[mouth]] = CLS['mouth']; cls[m.F[iseye]] = CLS['eye']; m.cls = cls
        # eyes pivot about their own centres
        for sd in 'LR':
            v = m.W[:, B['eye' + sd]] > .5
            if v.any():
                P = m.P[v]; A = np.c_[2 * P, np.ones(len(P))]; sol = np.linalg.lstsq(A, (P ** 2).sum(1), rcond=None)[0]
                ctr = sol[:3] if np.linalg.norm(sol[:3] - s.J[B['eye' + sd]]) < .01 else s.J[B['eye' + sd]]
                s.J[B['eye' + sd]] = ctr; m.W[v] = onehot('eye' + sd); m.S[v] = 0
        tv = lambda t: np.isin(np.arange(len(m.P)), m.F[t]).astype(np.float32)
        jaw = h.bw('MJaw', 'MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom')[m.w]
        lips = h.bw('MUpperLip', 'MBottomLip', 'LUpperlip', 'RUpperlip', 'LMouthBottom', 'RMouthBottom', 'LMouthCorner', 'RMouthCorner')[m.w]
        brow = h.bw('LInnerEyebrow', 'RInnerEyebrow', 'LOuterEyebrow', 'ROuterEyebrow', 'MMiddleEyebrow')[m.w]
        (s.hP, s.hN, s.h_eye, s.h_mouth, s.h_extra, s.h_lips, s.h_brow), s.hcov = raster(m, S, m.P - s.lm('Head'), m.N, tv(iseye), tv(mouth), tv(extra), lips, brow)
        s.hp = s.hP + s.lm('Head')   # texel positions in model space
        ex, ey, ez = s.eye; X, Y, Z = s.hp[..., 0], s.hp[..., 1] - ey, s.hp[..., 2] - ez
        s.fx, s.fy, s.fz = X, Y, Z
        inner = (s.h_eye > .5) | (s.h_mouth > .5); s.h_inner = inner
        k = s.k if s.k < .9 else 1.0; s.fk = k
        cheek = (np.abs(np.abs(X) - .04 * k) < .012) & (np.abs(Y + .035 * k) < .01) & (Z > -.03) & s.hcov & ~inner
        fore = (np.abs(X) < .02) & (np.abs(Y - .045 * k) < .008) & (Z > -.02) & s.hcov
        s.skin = np.median(s.himg[cheek], 0) if cheek.sum() > 10 else np.median(s.himg[fore], 0)
        # face oval: surely skin
        oval = (X / (.062 * k)) ** 2 + ((Y + .02 * k) / (.075 * k)) ** 2
        front = ss(-.06 * k, -.03 * k, Z)
        crown = np.clip(ss(.085 * k, .1 * k, Y) + ss(-.13 * k, -.15 * k, Z) * ss(-.06, -.02, Y), 0, 1)
        s.crown = crown; s.oval = oval
        # classify texels between the colours of the cheeks and of the crown
        sm = blur(s.himg, S / 400); c3 = chroma(sm); l0 = lum(s.himg); tex_ = blur(np.abs(l0 - blur(l0, S / 200)), S / 100) / (blur(l0, S / 100) + .05)
        feat = np.dstack([c3[..., 0] * 6, c3[..., 1] * 6, np.log(lum(sm) + .03) * .8, blur(s.hspec, S / 300) * 2, tex_ * 4]).astype(np.float32)
        valid = s.hcov & ~inner & (s.h_extra < .5)
        skin_s = valid & (((oval < .6) & (front > .9) & (np.abs(Y) > .012) & (s.h_lips < .1)) | ((Y < -.17 * k) & (Z > -.1)))
        hair_s = s.hcov & ~inner & (crown > .9)
        if hair_s.sum() < 30: hair_s = s.hcov & (s.h_extra > .5)
        if hair_s.sum() < 30: hair_s = skin_s
        def model(m):
            q = feat[m][::max(1, m.sum() // 3000)]; mu = np.median(q, 0); sd = np.maximum(np.percentile(np.abs(q - mu), 75, 0) * 1.6, [.1, .08, .2, .1, .15]); return mu, sd
        (ms, sds), (mh, sdh) = model(skin_s), model(hair_s)
        ds = (((feat - ms) / sds) ** 2).sum(-1); dh = (((feat - mh) / sdh) ** 2).sum(-1)
        s.sep = float(np.sqrt((((ms - mh) / sds) ** 2).sum())); s.bald = s.sep < 1.2 or h.name in BALD
        # where hair usually grows
        prior = ss(.05 * k, .09 * k, Y) * 2 + ss(-.09 * k, -.14 * k, Z) * ss(-.13 * k, -.08 * k, Y) * 2 - (1 - ss(.7, 1.5, oval)) * front * 8 - ss(-.1 * k, -.15 * k, Y) * 8 - ss(-.1 * k, -.04 * k, Z) * ss(-.03, -.06, Y) * 5
        earm = np.exp(-(((np.abs(X) - .078 * k) / .012) ** 2 + ((Y + .012 * k) / .03) ** 2 + ((Z + .085 * k) / .02) ** 2))
        conf = min(1, s.sep / 3.5)
        logit = np.clip((ds - dh) * .6, -6, 6) * conf + prior * (2 - conf) - 1.5 - earm * 6
        hairm = np.zeros_like(X) if s.bald else 1 / (1 + np.exp(-logit))
        hairm = hairm * (1 - ss(.15, .5, s.h_lips))
        hairm = np.maximum(hairm, (s.h_extra > .5) * 1.0)
        s.hairm = np.where(inner, 0, blur(hairm.astype(np.float32), S / 400)).astype(np.float32)
        s.hskin = np.where(inner, 0, 1 - s.hairm).astype(np.float32)
        s.hrough = np.full((S, S), .5, np.float32)
        # ears, for fitting things
        ear = (np.abs(X) > .068 * k) & (np.abs(Y + .01) < .03) & (Z < -.05 * k) & (Z > -.12 * k) & s.hcov & ~inner & (s.h_extra < .5)
        s.ear = s.hp[ear & (X > 0)].mean(0) if (ear & (X > 0)).sum() > 5 else np.array([.075 * k, ey - .01, ez - .085 * k])

    # ------------------------------------------------------------ body regions
    def _body_regions(s):
        m, S, J = s.body, s.S, s.J; W = m.W
        ch = np.c_[ws(W, LEGS), ws(W, FEET), ws(W, HANDS), ws(W, ARMS), ws(W, side('fa', 'twist')), ws(W, ('neck', 'head'))]
        (s.bp, s.bnrm, c), s.bcov = raster(m, S, m.P, m.N, ch)
        s.x, s.y, s.z = s.bp[..., 0], s.bp[..., 1], s.bp[..., 2]; s.ax = np.abs(s.x)
        s.r_legs, s.r_feet, s.r_hand, s.r_arm, s.r_fore, s.r_neck = [c[..., i] for i in range(6)]
        s.r_torso = np.clip(1 - s.r_legs - s.r_feet - s.r_hand - s.r_arm, 0, 1)
        s.along = (s.ax - J[7, 0]) / (J[9, 0] - J[7, 0])   # 0 at the shoulder, 1 at the wrist
        hand = (s.r_hand > .8) & s.bcov
        s.bskinref = np.median(s.bimg[hand], 0) if hand.sum() > 20 else s.skin
        s.raw_skin = blur(skinlike(s.bimg, s.bskinref, 1.1), S / 500)
        s.bskin = ss(.4, .6, s.r_hand) * (s.along > .97)
        s.bskin = np.maximum(s.bskin, ss(.5, .7, s.r_hand)).astype(np.float32)
        # split top from legs along the garment's own edge
        low = (s.r_legs + s.r_feet > .5) | ((s.y < s.hy + .02) & (s.r_torso > .5))
        s.r_low = low.astype(np.float32)
        s.r_shoe = ((s.r_feet > .5) | ((s.y < .11 * s.k) & low)).astype(np.float32)
        s.brough = np.full((S, S), ROUGH['cloth'], np.float32)
        s.cls_top, s.cls_legs, s.cls_shoe = 'cloth', 'cloth', 'leather'
        s.dyeable = np.ones((S, S), np.float32)
        s.hem(); s.boots()

    def _like(s, f, m, n=4):
        q = f[m][::max(1, m.sum() // 1500)].astype(np.float32)
        _, _, c = cv2.kmeans(q, min(n, len(q)), None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, .01), 2, cv2.KMEANS_PP_CENTERS)
        return np.min([np.sqrt(((f - q_) ** 2).sum(-1)) for q_ in c], 0)
    def _feat(s):
        f = blur(s.bimg0, s.S / 400); return np.dstack([f, (f[..., 0] - f[..., 2]) * 3, (f[..., 1] - f[..., 2]) * 3])
    def boots(s, top=None):
        """Find where boots end and trousers begin."""
        k = s.k; leg = (s.r_legs + s.r_feet) > .5
        if top is not None: s.r_shoe = (leg & (s.y < top * k)).astype(np.float32); return s
        f = s._feat(); lo = leg & (s.y < .07 * k) & (s.y > .03) & s.bcov; hi = leg & (s.y > .5 * k) & (s.y < .65 * k) & s.bcov
        if lo.sum() < 30 or hi.sum() < 30: return s
        dl, dh = s._like(f, lo, 3), s._like(f, hi, 3)
        if np.median(dh[lo]) < .12: return s
        d = blur(dh - dl, s.S / 300) - (s.y - .15 * k) * .5
        m = leg & (s.y < .5 * k) & (d > 0)
        # keep only what connects down to the foot, row by row of height
        prof = [m[leg & (np.abs(s.y - y) < .01) & s.bcov].mean() if (leg & (np.abs(s.y - y) < .01) & s.bcov).any() else 0 for y in np.arange(.1, .5, .02) * k]
        cut = .1
        for y, p in zip(np.arange(.1, .5, .02), prof):
            if p < .6: break
            cut = y
        if cut > .16: s.r_shoe = np.maximum(s.r_shoe, (leg & (s.y < (cut + .01) * k)).astype(np.float32))
        return s

    def suit(s, col, shirt=None, tie=None, kind='cloth', k=1.0, legs=None, shoes='#151515'):
        """Recolour a suit and leave the shirt and tie their own colours."""
        f = s._feat(); top = (s.top > .5) & s.bcov
        outer = top & ((s.r_arm > .5) | (s.z < 0)) & (s.y > s.hy)
        d = blur(s._like(f, outer, 4), s.S / 400)
        chest = top & (s.ax < .11 * s.k) & (s.z > -.02) & (s.y > s.hy + .1)
        inner = blur((chest & (d > .16)).astype(np.float32), s.S / 500)
        l = lum(s.bimg0); sat_ = s.bimg0.max(-1) - s.bimg0.min(-1)
        sh = inner * ss(.45, .6, l) * (1 - ss(.12, .2, sat_)); ti = np.clip(inner - sh, 0, 1) * (s.ax < .07)
        s.cls_top = s.cls_legs = kind
        s.paint(s.top * (1 - inner), col, kind, k); s.paint(s.legs, legs or col, kind, k); s.paint(s.shoes, shoes, 'leather', k)
        if shirt: s.paint(sh, shirt, 'cloth', .6)
        if tie: s.paint(ti, tie, 'silk', .8)
        s.dyeable *= 1 - inner; return s

    def hem(s, band=.2):
        """Near the waist, give each texel to whichever garment it resembles."""
        S = s.S; f = blur(s.bimg0, S / 400); f = np.dstack([f, (f[..., 0] - f[..., 2]) * 3, (f[..., 1] - f[..., 2]) * 3])
        y, hip = s.y, s.hy; trunk = (s.ax < s.J[7, 0] + .06) & (s.r_arm < .3); k = s.k
        up = trunk & (y > hip + .2 * k) & (y < hip + .4 * k) & s.bcov; lo = (s.r_legs > .5) & (y < hip - .22 * k) & (y > hip - .45 * k) & s.bcov
        if up.sum() < 50 or lo.sum() < 50: return
        mid = trunk & (y > hip - band * k) & (y < hip + band * k)
        du, dl = s._like(f, up), s._like(f, lo)
        prior = (hip + .06 * k - y) * 1.2
        d = blur(du - dl, S / 300) + prior
        s.r_low = np.where(mid, (d > 0).astype(np.float32), s.r_low)

    # ------------------------------------------------------------ dressing the body texture
    @property
    def top(s): return blur((1 - s.r_low) * (1 - s.bskin), s.S / 700)
    @property
    def legs(s): return blur(s.r_low * (1 - s.r_shoe) * (1 - s.bskin), s.S / 700)
    @property
    def shoes(s): return blur(s.r_shoe * (1 - s.bskin), s.S / 700)
    @property
    def all(s): return blur((1 - s.r_shoe) * (1 - s.bskin), s.S / 700)

    def bare(s, arms=True, legs=False, torso=False, neck=True, tol=1.1, frm=None):
        """Let skin show through where the source texture has it. frm: force bare arms from this point along the arm."""
        like = blur(skinlike(s.bimg0, s.bskinref, tol), s.S / 400)
        allow = np.zeros_like(like)
        if arms: allow = np.maximum(allow, (s.r_arm + s.r_hand > .4) * 1.)
        if legs: allow = np.maximum(allow, (s.r_legs > .4) * (s.y < s.hy - .15 * s.k) * 1.)
        if torso: allow = np.maximum(allow, (s.r_torso > .4) * 1.)
        if neck: allow = np.maximum(allow, ((s.y > s.nk - .2 * s.k) & (s.ax < .16) & (s.z > 0)) * 1. + (s.r_neck > .2))
        m = ss(.35, .6, like) * np.clip(allow, 0, 1)
        m = ndimage.binary_opening(m > .5, iterations=max(1, s.S // 400)).astype(np.float32)
        m = ndimage.binary_closing(m > .5, iterations=max(1, s.S // 200)).astype(np.float32)
        if frm is not None: m = np.maximum(m, ss(frm, frm + .02, s.along) * (s.r_arm + s.r_hand > .5))
        s.bskin = np.maximum(s.bskin, blur(m, s.S / 600)).astype(np.float32); return s

    def paint(s, mask, col, kind=None, k=1.0, flat=0.0, rough=None, amt=1.0, pat=None, wear=0.0):
        mask = np.clip(mask, 0, 1).astype(np.float32) * amt
        if col is not None: s.bimg = dye(s.bimg, mask, col, k, flat)
        if flat: s.bn = s.bn * (1 - mask[..., None] * flat * .5)
        if pat: s.pattern(mask, pat)
        if kind:
            s.brough = mix(s.brough, ROUGH[kind] if rough is None else rough, mask)
            if kind in ('leather', 'nylon', 'silk', 'gloss') and not pat: s.pattern(mask, kind, .5)
        elif rough is not None: s.brough = mix(s.brough, rough, mask)
        if wear: s.wear(mask, wear)
        return s

    def dress(s, top=None, legs=None, shoes=None, tk='cloth', lk='cloth', sk='leather', k=1.0, flat=0.0, wear=0.0, lk_=None, lflat=None):
        s.cls_top, s.cls_legs, s.cls_shoe = tk, lk, sk
        s.paint(s.top, top, tk, k, flat, wear=wear)
        s.paint(s.legs, legs, lk, k if lk_ is None else lk_, flat if lflat is None else lflat, wear=wear)
        s.paint(s.shoes, shoes, sk, k, flat * .5)
        return s

    def pattern(s, mask, pat, amt=1.0):
        S = s.S; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S; q = S / 1024
        if pat == 'tweed':
            n = noise(S, S, .8 * q + .3, 5); hb = np.sin((xx * 900 + np.abs((xx * 60) % 2 - 1) * 14 + yy * 500))
            h = n * .5 + hb * .5; v = 1 + h * .05 * amt; s.bn += h2n(h, .25 * amt) * mask[..., None]
        elif pat == 'leather':
            n = noise(S, S, 1.0 * q + .3, 6); c = noise(S, S, (3 * q + 1, 9 * q + 2), 7); h = n * .25 + c * .6
            v = 1 + c * .05 * amt; s.bn += h2n(h, .6 * amt) * mask[..., None]; s.brough = s.brough + c * .05 * amt * mask
        elif pat in ('nylon', 'silk', 'gloss'):
            c = noise(S, S, (6 * q + 1, 10 * q + 2), 8); v = 1 + c * .03 * amt; s.bn += h2n(c, 1.2 * amt) * mask[..., None]
        elif pat == 'knit':
            h = np.sin(xx * 1400) * .6 + np.sin(yy * 1100 + np.sin(xx * 1400)) * .4; v = 1 + h * .07 * amt; s.bn += h2n(h, .5 * amt) * mask[..., None]
        elif pat == 'stripe':
            h = ss(.3, .6, np.sin(s.x * 700 + s.z * 300)); v = 1 - h * .18 * amt
        elif pat == 'quilt':
            h = np.abs(np.sin(s.y * 45)) ** .5; v = .82 + .2 * h; s.bn += h2n(blur(h, 2), 3) * mask[..., None]
        elif pat == 'camo':
            n = noise(S, S, 14 * q, 9) + noise(S, S, 5 * q, 10) * .4; v = np.where(n > .5, 1.25, np.where(n < -.5, .7, 1.0)).astype(np.float32)
        elif pat == 'seams':
            h = np.exp(-((np.abs(s.x) - .0) / .003) ** 2) * (s.z > 0); v = 1 - .5 * h
        else: raise KeyError(pat)
        s.bimg = mix(s.bimg, np.clip(s.bimg * np.asarray(v, np.float32)[..., None], 0, 1), mask)

    def wear(s, mask, amt=.5):
        """Fading, grime toward the hems and scuffs at knees and elbows."""
        S = s.S; q = S / 1024; n = noise(S, S, 18 * q, s.seed + 20); f = noise(S, S, 3 * q + .5, s.seed + 21)
        grime = ss(.5 * s.k, .1, s.y) * .6 + ss(.3, 1.5, n) * .5
        knee = np.exp(-((s.y - s.J[19, 1]) / .07) ** 2) * (s.bnrm[..., 2] > .2); elbow = np.exp(-((s.ax - s.J[8, 0]) / .06) ** 2) * (s.r_arm > .5)
        fade = np.clip((knee + elbow) * (.6 + .4 * f), 0, 1)
        a = s.bimg; l = lum(a)[..., None]
        out = a * (1 - .3 * amt * np.clip(grime, 0, 1))[..., None] * np.array([1, .98, .95], np.float32)
        out = out + (fade * amt)[..., None] * (.06 + (l - a) * .5)
        s.bimg = mix(a, np.clip(out, 0, 1), mask)

    def band(s, y0, y1, col, kind=None, where=None, **k):
        """A horizontal band of colour on the trunk (heights for a 0.9 m hip)."""
        m = ss(y0 * s.k - .004, y0 * s.k, s.y) * (1 - ss(y1 * s.k, y1 * s.k + .004, s.y)) * (s.r_arm + s.r_hand < .5)
        return s.paint(m * (1 - s.bskin) if where is None else m * where, col, kind, **k)

    def cover(s, mask, col, kind='cloth', folds=1.0):
        """Turn bare skin into cloth."""
        S = s.S; q = S / 1024; mask = np.clip(mask, 0, 1).astype(np.float32)
        l = lum(s.bimg0); sel = mask > .5
        if sel.sum() < 20: return s
        mean = np.median(l[sel]); rel = np.clip(blur(l, 3 * q + 1) / mean, .7, 1.25)
        f = noise(S, S, (5 * q + 1, 16 * q + 2), s.seed + 30) * folds + noise(S, S, 1, 31) * .15
        out = hexc(col) * ((1 + (rel - 1) * .8) * (1 + f * .06))[..., None]
        s.bimg = mix(s.bimg, np.clip(out, 0, 1), mask); s.bn = mix(s.bn, s.bn * .4 + h2n(f, 2.0), mask)
        s.bskin = s.bskin * (1 - mask); s.brough = mix(s.brough, ROUGH[kind], mask); return s

    def neckline(s, col, y=-.165, depth=.03):
        """Carry the garment up over the chest that belongs to the head's mesh."""
        k = s.fk; edge = (y - depth * np.exp(-(s.fx / (.05 * k)) ** 2) * ss(-.1 * k, -.03 * k, s.fz)) * k
        m = (1 - ss(edge - .003, edge + .003, s.fy)) * ~s.h_inner * (s.fz > -.16 * k)
        l = lum(s.himg0); sel = m > .5
        if sel.sum() < 20: return s
        rel = np.clip(blur(l, s.S / 100) / np.median(l[sel]), .75, 1.15)
        s.himg = mix(s.himg, hexc(col) * rel[..., None], m); s.hn = s.hn * (1 - m[..., None] * .7)
        s.hskin = (s.hskin * (1 - m)).astype(np.float32); s.hrough = mix(s.hrough, .8, m); s.hairm = s.hairm * (1 - m)
        c = s.head.P[s.head.F].mean(1) - s.eye; s.head.cls[s.head.F[(c[:, 1] < (y - .01) * k) & (c[:, 2] > -.16 * k)]] = CLS['cloth']; return s

    def expose(s, mask):
        """Turn cloth into bare skin (sleeves torn off)."""
        s.match(); S = s.S; q = S / 1024; mask = np.clip(mask, 0, 1).astype(np.float32)
        l = lum(s.bimg0); sel = mask > .5
        if sel.sum() < 20: return s
        mask = mask * (1 - s.bskin)
        rel = np.clip(blur(l, 14 * q + 2) / max(np.median(l[sel]), .03), .9, 1.08)
        n = noise(S, S, 8 * q + 1, 40); n2 = noise(S, S, 2 * q + .5, 41)
        under = np.clip(-s.bnrm[..., 1], 0, 1)[..., None]
        out = s.bskinref * (rel * (1 + n * .025 + n2 * .01))[..., None] * (1 + under * np.array([.04, .06, .06], np.float32))
        s.bimg = mix(s.bimg, out, mask); s.bn = mix(s.bn, blur(s.bn, 6 * q + 1) * .3, mask); s.bskin = np.maximum(s.bskin, mask); return s

    def gloves(s, col='#1a1a1a', kind='leather'):
        m = ss(.3, .6, s.r_hand); s.bimg = dye(s.bimg, m, col, .7); s.bskin = s.bskin * (1 - m); s.brough = mix(s.brough, ROUGH[kind], m); s.dyeable *= 1 - m; return s

    def nails(s, col='#6a0c20'):
        m = s.body; r = s.raw; far = np.zeros(len(m.P)); up = np.zeros(len(m.P))
        for sd in 'LR':
            for i in range(5):
                w2 = r.bw(f'{sd} Finger{i}2')[m.w]; w1 = r.bw(f'{sd} Finger{i}1')[m.w]
                v = w2 > .5; u = (w1 > .5)
                if v.sum() < 3 or u.sum() < 3: continue
                o = m.P[u].mean(0); d = norm(m.P[v].mean(0) - o); t = (m.P - o) @ d; tmax = t[v].max()
                back = np.array([0, 1., 0]) if i else norm([0, .6, .8])
                sel = (w1 + w2) > .5
                far[sel] = np.maximum(far[sel], sstep(tmax - .017, tmax - .012, t[sel]) * (1 - sstep(tmax - .001, tmax + .002, t[sel])))
                up[sel] = np.maximum(up[sel], sstep(.45, .8, m.N[sel] @ back))
        (nm,), _ = raster(m, s.S, far * up)
        nm = ss(.45, .7, nm); s.bimg = mix(s.bimg, hexc(col) * np.ones_like(s.bimg), nm); s.brough = mix(s.brough, .2, nm); s.bskin = s.bskin * (1 - nm); s.dyeable *= 1 - nm
        return s

    # ------------------------------------------------------------ the face
    def blob(s, x, y, rx, ry, both=True, front=True):
        """Soft ellipse on the face, in metres from between the eyes."""
        k = s.fk; X = np.abs(s.fx) if both else s.fx
        d = ((X - x * k) / (rx * k)) ** 2 + ((s.fy - y * k) / (ry * k)) ** 2
        m = np.exp(-d * 1.5).astype(np.float32) * ~s.h_inner
        return m * ss(-.07 * k, -.04 * k, s.fz) if front else m

    def tone(s, col, k=1.0, sat=1.0):
        """Shift the skin toward another tone."""
        if getattr(s, 'photographed', False): return s
        s.match(); c = hexc(col); tgt = s.skin * (1 - k) + c * k
        def f(a, ref):
            # scale in a roughly linear space so that shadows keep their depth
            g = (tgt ** 2.2) / (ref ** 2.2 + 1e-4); o = np.clip((a ** 2.2) * g, 0, 1) ** (1 / 2.2)
            l = lum(o)[..., None]; return np.clip(l + (o - l) * sat, 0, 1)
        keep = np.maximum(s.h_inner * 1., ss(.5, 1, s.h_lips) * .4).astype(np.float32)
        s.himg = mix(s.himg, f(s.himg, s.skin), (1 - s.hairm * .8) * (1 - keep))
        s.bimg = mix(s.bimg, f(s.bimg, s.bskinref), s.bskin)
        s.skin = s.bskinref = tgt.astype(np.float32); return s

    def haircol(s, col, k=1.0, crown=True, amt=1.0):
        # carry the colour a little past the hairline so that no fringe of the old colour is left
        q = s.S / 1024; wide = blur(ndimage.grey_dilation(s.hairm, size=int(7 * q) | 1), 2 * q + .5)
        wide = np.where(s.h_inner, 0, wide) * (1 - ss(.15, .5, s.h_lips))
        m = np.maximum(blur(s.hairm, s.S / 600), wide * .7) * amt
        s.himg = rehair(s.himg, m, col, k)
        if s.hairimg is not None:
            a = s.hairimg; lash = s._lashmask()
            a[..., :3] = rehair(a[..., :3], ((a[..., 3] > .05) * (1 - lash) * amt).astype(np.float32), col, k)
        return s

    def _lashmask(s):
        n = s.S // 2; m = s.hair
        if m is None: return np.zeros((n, n), np.float32)
        near = (np.linalg.norm(np.c_[np.abs(m.P[:, 0]), m.P[:, 1:]] - s.eye, axis=1) < .03 * s.fk).astype(np.float32)
        (a,), _ = raster(m, n, near); return a

    def strip(s, below=-.1):
        """Remove jewellery modelled with the head, and the chain painted on the neck."""
        m = s.head; c = m.P[m.F].mean(1) - s.eye; drop = np.zeros(len(m.F), bool)
        for q in np.unique(s.t_comp[s.t_extra]):
            sel = s.t_comp == q; p = c[sel].mean(0); ext = np.ptp(c[sel], 0).max()
            if (p[1] < below * s.fk and p[2] > -.12) or (ext < .02 and p[1] < -.02): drop |= sel
        s.clean_neck()
        keep = ~drop; s.head = m.take(m.F[keep]); s.t_eye, s.t_mouth, s.t_extra = s.t_eye[keep], s.t_mouth[keep], s.t_extra[keep]; s.t_comp = s.t_comp[keep]
        s.__dict__.pop('skull', None); return s

    def clean_neck(s):
        """Paint out chains and other marks on the neck."""
        q = s.S / 1024; zone = (s.fy < -.12 * s.fk) & (s.fz > -.09 * s.fk) & (np.abs(s.fx) < .07 * s.fk) & s.hcov & ~s.h_inner & (s.h_extra < .5) & (s.hairm < .3)
        l = lum(s.himg); k = int(15 * q) | 1; med = cv2.medianBlur((l * 255).astype(np.uint8), min(k, 31) if k <= 31 else 31).astype(np.float32) / 255
        c3 = chroma(s.himg); ref = chroma(s.skin)
        mark = zone & ((l < med - .04) | (np.abs(c3[..., :2] - ref[:2]).sum(-1) > .06))
        mark = ndimage.binary_dilation(mark, iterations=max(2, int(5 * q))) & zone
        if not mark.any(): return s
        w = (zone & ~mark).astype(np.float32); sig = 12 * q + 2
        fill = blur(s.himg * w[..., None], sig) / (blur(w, sig)[..., None] + 1e-4)
        fill = np.where((blur(w, sig) < .05)[..., None], s.skin, fill)
        mm = blur(mark.astype(np.float32), 2 * q + .5)
        s.himg = mix(s.himg, fill, mm); s.hn = s.hn * (1 - mm[..., None]); s.hairm = s.hairm * (1 - mm); s.hskin = np.where(s.h_inner, 0, 1 - s.hairm).astype(np.float32)
        return s

    def drop_hair(s, lashes=True):
        if s.hair is None: return s
        if not lashes: s.hair = None; return s
        c = s.hair.P[s.hair.F].mean(1); near = np.linalg.norm(np.c_[np.abs(c[:, 0]), c[:, 1:]] - s.eye, axis=1) < .03 * s.fk
        s.hair = s.hair.take(s.hair.F[near]) if near.any() else None; return s

    def drop_lashes(s):
        if s.hair is None: return s
        c = s.hair.P[s.hair.F].mean(1); near = np.linalg.norm(np.c_[np.abs(c[:, 0]), c[:, 1:]] - s.eye, axis=1) < .03 * s.fk
        s.hair = s.hair.take(s.hair.F[~near]) if (~near).any() else None; return s

    def iris(s, col, k=1.0, slit=False):
        s.iris_col = hexc(col)
        e = s.h_eye > .5
        if not e.any(): return s
        ys, xs = np.nonzero(e); cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2; R = (ys.max() - ys.min()) / 2
        yy, xx = np.mgrid[0:s.S, 0:s.S]; d = np.hypot(yy - cy, xx - cx) / R
        l = lum(s.himg); ir = (1 - ss(.36, .46, d)) * ss(.1, .16, d) * e
        mean = max(np.median(l[ir > .5]), .05) if (ir > .5).any() else .3
        out = hexc(col) * np.clip(l / mean, .4, 1.8)[..., None]
        s.himg = mix(s.himg, np.clip(out, 0, 1), ir * k)
        if slit:
            sl = (1 - ss(.8, 1.1, ((xx - cx) / (R * .07)) ** 2 + ((yy - cy) / (R * .36)) ** 2)) * e
            s.himg = mix(s.himg, np.clip(hexc(col) * 1.2 * np.ones_like(s.himg), 0, 1), (1 - ss(.14, .2, d)) * e); s.himg = mix(s.himg, np.zeros_like(s.himg) + .02, sl)
        return s

    def makeup(s, liner=0.0, shadow=None, lips=None, blush=0.0, tired=0.0, stubble=0.0, age=0.0, grime=0.0, freckles=0.0, flush=0.0):
        a = s.himg; ex = s.eye[0] / s.fk; S = s.S; q = S / 1024; sk = s.hskin
        if getattr(s, 'photographed', False):   # the photograph carries its own
            liner, tired, stubble, age, grime, freckles, flush, blush = (v * .3 for v in (liner, tired, stubble, age, grime, freckles, flush, blush))
            shadow = shadow and (shadow[0], shadow[1] * .3); lips = lips and (lips[0], lips[1] * .3)
        dark = lambda m, c=(.25, .22, .22): a * (1 - m[..., None]) + a * np.array(c, np.float32) * m[..., None]
        if liner: a = dark(np.clip(s.blob(ex + .002, .002, .02, .0075) * 1.4, 0, 1) * liner * .6 * sk, (.3, .24, .28))
        if shadow: c, kk = shadow; a = mix(a, a * hexc(c) * 1.3, s.blob(ex + .002, .008, .022, .012) * kk * sk)
        if tired: a = dark(s.blob(ex, -.016, .017, .008) * tired * sk, (.62, .52, .6))
        if blush: a = dark(s.blob(.042, -.035, .02, .015) * blush * sk, (1.05, .78, .8))
        if flush: a = dark((s.blob(0, -.035, .014, .02, False) + s.blob(.045, -.03, .022, .02)) .clip(0, 1) * flush * sk, (1.04, .86, .84))
        if lips:
            c, kk = lips; ly = (s.lip[1] - s.eye[1]) / s.fk - .006
            red = ss(.02, .08, (s.himg0[..., 0] - s.himg0[..., 1]) - (s.skin[0] - s.skin[1]) * .8)
            m = np.clip(s.blob(0, ly, .026, .012, False) * 1.8, 0, 1) * np.maximum(red, ss(.6, 1.2, s.h_lips) * .6)
            m = blur(m, q + .5); l = lum(a); mean = np.median(l[m > .4]) if (m > .4).any() else .4
            a = mix(a, np.clip(hexc(c) * np.clip(l / mean, .5, 1.5)[..., None], 0, 1), m * kk); s.hrough = mix(s.hrough, .3, m * kk)
        if stubble:
            ly = (s.lip[1] - s.eye[1]) / s.fk
            m = ss(ly + .035, ly + .01, s.fy / s.fk) * ss(ly - .09, ly - .05, s.fy / s.fk) * ss(-.09, -.06, s.fz / s.fk) * (1 - np.clip(s.blob(0, ly - .006, .024, .01, False) * 2, 0, 1))
            n = noise(S, S, .5 * q + .2, 50); a = dark(m * stubble * sk * np.clip(.7 + n * .15, 0, 1), (.62, .62, .66))
        if age:
            l = lum(a); hp = l - blur(l, 4 * q + 1); a = np.clip(a + (hp * 1.0 * age)[..., None] * sk[..., None], 0, 1)
            sp = ss(1.6, 2.4, noise(S, S, 3 * q + .5, 51)) * age * sk; a = dark(sp * .5, (.8, .7, .62)); s.hn = s.hn * (1 + age * .6)
        if freckles:
            sp = ss(1.7, 2.5, noise(S, S, .9 * q + .4, 52)) * .7 * np.clip(s.blob(0, -.025, .06, .025, False) * 1.5, 0, 1) * freckles * sk; a = dark(sp, (.7, .55, .45))
        if grime:
            n = ss(.2, 1.8, noise(S, S, 10 * q + 1, s.seed + 53)) * grime * sk; a = dark(n, (.6, .55, .5))
        s.himg = np.clip(a, 0, 1).astype(np.float32); return s

    def teeth(s, col='#b8bcc0', k=.8, rot=.4):
        m = (s.h_mouth > .5); a = s.himg; l = lum(a); sat = a.max(-1) - a.min(-1)
        t = (m & (l > .35) & (sat < .3)).astype(np.float32); t = blur(t, .7)
        n = ss(0, .5, noise(s.S, s.S, s.S / 150, 60))
        out = mix(hexc(col) * np.clip(l / .6, .4, 1.3)[..., None], np.array([.35, .25, .15], np.float32) * l[..., None] * 1.5, n * rot)
        s.himg = mix(a, out, t * k); return s

    def smooth_face(s, k=.6):
        """Airbrush: the uncanny evenness of surgery."""
        if getattr(s, 'photographed', False): k *= .3
        b = cv2.bilateralFilter(s.himg.astype(np.float32), 0, .12, s.S / 120)
        s.himg = mix(s.himg, b, s.hskin * k * (1 - s.blob(s.eye[0] / s.fk, .012, .025, .02))); s.hn = s.hn * (1 - .6 * k); return s

    def sculpt(s, jaw=0., chin=0., nose=0., cheek=0., brow=0., gaunt=0., full=0., width=0., hook=0.):
        """Reshape the face. Amounts are roughly in centimetres."""
        ex, ey, ez = s.eye; k = s.fk; ly = s.lip[1]
        def f(P):
            X, Y, Z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(X); sg = np.sign(X); Q = P.copy()
            g = lambda x, y, z, r: np.exp(-(((ax - x * k) ** 2 + (Y - y) ** 2 + (Z - z) ** 2) / (r * k) ** 2))
            fr = sstep(ez - .12 * k, ez - .06 * k, Z)
            Q[:, 0] += sg * jaw * .01 * g(.055, ly - .03 * k, ez - .06 * k, .035)
            Q[:, 1] -= chin * .01 * g(0, ly - .05 * k, ez, .03); Q[:, 2] += chin * .004 * g(0, ly - .05 * k, ez, .03)
            n = g(0, s.nose[1], s.nose[2] + .01, .022); Q[:, 2] += nose * .01 * n; Q[:, 1] -= nose * .003 * n
            Q[:, 2] += hook * .01 * g(0, ey - .015 * k, ez + .02, .015)
            c = g(.05, ey - .025 * k, ez - .015, .022); Q[:, 0] += sg * cheek * .01 * c; Q[:, 2] += cheek * .005 * c
            Q[:, 2] += brow * .01 * g(.03, ey + .02 * k, ez + .015, .02)
            u = g(.045, ly + .005, ez - .03, .025); Q[:, 0] -= sg * (gaunt - full) * .01 * u; Q[:, 2] -= (gaunt - full) * .004 * u
            Q[:, 0] += sg * full * .008 * g(.04, ly - .05 * k, ez - .05, .04)
            if width: Q[:, 0] *= 1 + width * .1 * sstep(ly - .12 * k, ly - .04 * k, Y)
            return Q
        ev = ws(s.head.W, ('eyeL', 'eyeR')) > .5
        P2 = f(s.head.P); P2[ev] = s.head.P[ev]; s.head.P = P2
        return s

    def expr(s, **w):
        """Bake a resting expression into the face."""
        for n, v in w.items(): s.head.P = s.head.P + s.head.S[:, s.shapes.index(n)] * v
        return s

    # ------------------------------------------------------------ body shape
    def warp(s, f):
        for m in [s.body] + [p for p in s.parts if p.tag == 'worn']: m.P = f(m.P, m.W)
        return s

    def build(s, chest=1., waist=1., hips=1., depth=1., belly=0., arms=1., legs=1., shoulders=0.):
        J = s.J; hy, nk = s.hy, s.nk; k = s.k
        cz = np.median(s.body.P[ws(s.body.W, TORSO) > .8][:, 2])
        def f(P, W):
            w = np.clip(ws(W, TORSO) + .6 * ws(W, side('th')) * sstep(hy - .3 * k, hy - .05, P[:, 1]), 0, 1)
            wy = (P[:, 1] - hy) / (nk - hy)
            kx = np.interp(wy, [-.2, 0, .3, .65, 1.05], [hips, hips, waist, chest, 1]); kz = np.interp(wy, [-.2, .1, .35, .7, 1.05], [1 + (hips - 1) * .5, 1 + (depth - 1) * .6, depth, depth, 1])
            Q = P.copy(); Q[:, 0] = P[:, 0] * (1 + (kx - 1) * w); dz = P[:, 2] - cz; Q[:, 2] = cz + dz * (1 + (kz - 1) * w)
            if belly: Q[:, 2] += belly * w * np.exp(-((wy - .25) / .22) ** 2) * sstep(-.02, .1, dz) * np.exp(-(P[:, 0] / (.2 * k)) ** 2)
            for amt, chain in ((arms, (('ua', 'fa'), ('fa', 'hand'))), (legs, (('th', 'sh'), ('sh', 'ft')))):
                if amt == 1: continue
                for sd in 'LR':
                    for a, b in chain:
                        A, d = J[B[a + sd]], J[B[b + sd]] - J[B[a + sd]]; t = np.clip((P - A) @ d / (d @ d), 0, 1); c = A + t[:, None] * d
                        ww = W[:, B[a + sd]] + (W[:, B['twist' + sd]] if a == 'fa' else 0)
                        Q += (P - c) * (amt - 1) * (ww * (1 - sstep(.7, 1, t) * (b in ('hand', 'ft'))))[:, None]
            if shoulders: Q[:, 0] += np.sign(P[:, 0]) * shoulders * np.clip(ws(W, ARMS + HANDS), 0, 1)
            return Q
        s.warp(f)
        if shoulders:
            for i, b in enumerate(BONES):
                if b[:-1] in ('ua', 'fa', 'hand', 'fing', 'fing2', 'thumb', 'thumb2', 'idx', 'idx2', 'twist'): J[i, 0] += shoulders * (1 if b[-1] == 'L' else -1)
        return s

    # ------------------------------------------------------------ added geometry
    @contextlib.contextmanager
    def group(s, name):
        """Pieces added inside are optional; the game shows them when a look asks for them."""
        old, s.grp = s.grp, name
        try: yield
        finally: s.grp = old

    def swatch(s, col, kind='cloth', big=False, pat=None, rough=None, amt=1.0, col2=None):
        n = (s.S // 2 if big else s.S // 8); sd = len(s.swatches) * 7 + s.seed
        yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n; q = n / 128
        f1 = noise(n, n, max(.6, q * .8), sd); f2 = noise(n, n, 8 * q, sd + 1)
        c = hexc(col); bump = .5
        if kind == 'hair': h = noise(n, n, (10 * q, .7 * q + .3), sd) ; v = 1 + h * .25; bump = 1.2
        elif kind in ('metal', 'mirror'): h = noise(n, n, (.6, 12 * q), sd) * .3 + f2 * .3; v = 1 + h * .04; bump = .1
        elif kind == 'leather': h = f1 * .3 + f2 * .7; v = 1 + h * .07; bump = .6
        elif kind in ('gloss', 'glass', 'glow', 'eye'): h = f2 * .2; v = 1 + h * .02; bump = .1
        elif kind in ('silk', 'nylon'): h = noise(n, n, (14 * q, 5 * q), sd); v = 1 + h * .06; bump = 1.5
        else: h = f1 * .4 + f2 * .6 + np.sin(xx * n * 1.7) * np.sin(yy * n * 1.7) * .3; v = 1 + h * .06
        v = 1 + (v - 1) * amt
        img_ = c * v[..., None]
        c2 = hexc(col2) if col2 else c * .6
        if pat == 'folds': g = np.sin(xx * math.tau * 9 + f2 * 1.5) * (.4 + .6 * yy); h = h + g * 2; img_ = img_ * (1 + g * .08)[..., None]; bump = 1.5
        elif pat == 'quilt': g = np.abs(np.sin(yy * math.pi * 8)) ** .5; h = h + g * 3; img_ = img_ * (.8 + .22 * g)[..., None]; bump = 1.5
        elif pat == 'knit': g = np.sin(xx * math.tau * 40) ; h = h + g; img_ = img_ * (1 + g * .1)[..., None]
        elif pat == 'straw': g = np.sin(yy * math.tau * 30) * .6 + np.sin(xx * math.tau * 60 + yy * 90) * .4; h = h + g; img_ = img_ * (1 + g * .15)[..., None]
        elif pat == 'net': g = np.maximum(ss(.7, .9, np.sin((xx + yy) * math.tau * 14)), ss(.7, .9, np.sin((xx - yy) * math.tau * 14))); img_ = mix(c2 * v[..., None], img_, g); h = h + g * 2
        elif pat == 'circuit':
            r = np.random.default_rng(sd); t = np.zeros((n, n), np.uint8); st = max(4, n // 16)
            for _ in range(60):
                x, y = r.integers(0, 16, 2) * st; pts = [(x, y)]
                for _ in range(3):
                    d = r.integers(1, 5) * st * r.choice([-1, 1]); 
                    if r.random() < .5: x += d
                    else: y += d
                    pts.append((x, y))
                cv2.polylines(t, [np.array(pts, np.int32)], False, 255, max(1, n // 128)); cv2.circle(t, (int(x), int(y)), max(2, n // 64), 255, -1)
            img_ = mix(img_, c2 * v[..., None], t / 255.)
        elif pat == 'stripe': img_ = mix(img_, c2 * v[..., None], ss(.4, .6, np.sin(yy * math.tau * 6)))
        elif pat == 'trim': img_ = mix(img_, c2 * v[..., None], ss(.86, .88, yy))
        elif pat == 'edge': img_ = mix(img_, c2 * v[..., None], np.maximum(1 - ss(.1, .12, xx), ss(.88, .9, xx)))
        elif pat == 'panel':
            g = np.minimum(np.abs((xx * 4) % 1 - .5), np.abs((yy * 3) % 1 - .5)); sm = ss(.46, .49, g); h = h - sm * 3; img_ = img_ * (1 - .5 * sm)[..., None]; bump = 1
        elif pat == 'grad': img_ = mix(img_, c2 * v[..., None], yy)
        elif pat == 'pleat': g = np.sin(yy * math.tau * 4); h = h * .5 + g * 2; img_ = img_ * (.9 + .1 * g)[..., None]; e = np.maximum(np.maximum(ss(.9, .94, yy), 1 - ss(.06, .1, yy)), np.maximum(ss(.93, .96, xx), 1 - ss(.04, .07, xx))); img_ = mix(img_, c2 * v[..., None], e); bump = 1.5
        elif pat == 'dread': g = noise(n, n, (3 * q, 1.5 * q), sd + 3) + np.sin((xx * 3 + yy * 12) * math.tau) * .5; h = g; img_ = c * (1 + g * .22)[..., None]; bump = 2
        sw = dict(c=np.clip(img_, 0, 1).astype(np.float32), n=h2n(h, bump * amt), r=ROUGH[kind] if rough is None else rough, kind=kind, big=big, i=len(s.swatches))
        s.swatches.append(sw); return sw

    def strands(s, col, col2=None):
        """A sheet of hair cards: four clumps side by side, roots at the top."""
        n = s.S // 2; r = np.random.default_rng(s.seed); K = 2; N = n * K
        a = np.zeros((N, N), np.float32); v = np.zeros((N, N), np.float32)
        for c in range(4):
            x0 = c * N / 4; w = N / 4
            for i in range(170):
                u = r.normal(.5, .2); u = np.clip(u, .08, .92); L = r.uniform(.6, .98) * (1 - abs(u - .5) * .8)
                t = np.linspace(0, 1, 12); pinch = (0.5 - u) * t ** 1.5 * (.7 if c % 2 else .3)
                xs = x0 + (u + pinch + np.sin(t * 5 + i) * .01) * w; ys = t * L * N
                sh = r.uniform(.55, 1.3); pts = np.c_[xs, ys].astype(np.int32)
                cv2.polylines(a, [pts], False, 1.0, max(1, N // 400), cv2.LINE_AA); cv2.polylines(v, [pts], False, float(sh), max(1, N // 400))
        a = rs(a, n); v = rs(v, n); v = v / np.maximum(a, .05)
        yy = np.mgrid[0:n, 0:n][0] / n
        base = hexc(col) * np.ones((n, n, 3), np.float32)
        if col2: base = mix(base, hexc(col2) * np.ones_like(base), ss(.3, 1, yy))
        c = base * (np.clip(v, .4, 1.5) * (.6 + .5 * yy))[..., None]
        s.strand = dict(c=np.clip(c, 0, 1).astype(np.float32), a=np.clip(a * 1.6, 0, 1).astype(np.float32), kind='hair', strand=True)
        return s.strand

    def add(s, m, sw, reg=0, tag='worn'):
        m.sw = sw; m.cls[:] = CLS[sw['kind']]; m.reg[:] = reg; m.grp = s.grp; m.tag = tag; m.cut = bool(sw.get('strand')) or m.cut
        s.parts.append(m); return m

    def grid(s, G, sw, W='head', closed=False, flip=False, uv=None, N=None, reg=0, out=None):
        """G[row][col] -> surface. `out`: a point the normals should face away from."""
        G = np.asarray(G, float); R, C, _ = G.shape
        if isinstance(W, str): W = np.broadcast_to(onehot(W), (R, C, NB))
        elif W.ndim == 2: W = np.broadcast_to(W[:, None], (R, C, NB))
        v, u = np.mgrid[0:R, 0:C]
        UV = np.stack([u / (C - 1), 1 - v / (R - 1)], -1) if uv is None else uv
        i = (v[:-1, :-1] * C + u[:-1, :-1]).ravel()
        F = np.concatenate([np.c_[i, i + 1, i + C + 1], np.c_[i, i + C + 1, i + C]])
        P = G.reshape(-1, 3); wid = np.arange(R * C).reshape(R, C)
        if closed: wid[:, -1] = wid[:, 0]
        wid = wid.ravel()
        if flip: F = F[:, ::-1]
        def vn(F):
            A = np.zeros_like(P); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            for j in range(3): np.add.at(A, wid[F[:, j]], n)
            return norm(A[wid])
        NN = vn(F)
        if out is not None and ((P - np.asarray(out)) * NN).sum() < 0: F = F[:, ::-1]; NN = -NN
        if N is not None: NN = norm(np.asarray(N).reshape(-1, 3))
        return s.add(Mesh(P, NN, np.asarray(UV, float).reshape(-1, 2), np.array(W).reshape(-1, NB), F, w=wid), sw, reg)

    def tube(s, pts, rad, sw, W='head', n=10, flat=1.0, up=(0, 1, 0), cap=True, jit=0., uvk=1.0, twist=0.):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),)).copy()
        if cap: rad[0] = min(rad[0], rad[0] * .3 + 1e-4) if cap == 'both' else rad[0]; rad[-1] = rad[-1] * .15
        d = norm(np.gradient(pts, axis=0)); G = np.zeros((len(pts), n + 1, 3)); a = np.linspace(0, math.tau, n + 1)
        u = np.cross(d[0], up)
        if np.linalg.norm(u) < .1: u = np.cross(d[0], (1, 0, 0))
        u = norm(u)
        for i, p in enumerate(pts):
            u = norm(u - d[i] * (u @ d[i])); v = np.cross(d[i], u)
            j = 1 + jit * s.rng.uniform(-1, 1, n + 1); j[-1] = j[0]
            aa = a + twist * i
            G[i] = p + (np.cos(aa)[:, None] * u + np.sin(aa)[:, None] * v * flat) * (rad[i] * j)[:, None]
        R = len(pts); vv, uu = np.mgrid[0:R, 0:n + 1]; uv = np.stack([uu / n, 1 - vv / (R - 1) * uvk], -1)
        m = s.grid(G, sw, W, closed=True, uv=uv)
        cen = np.repeat(pts, n + 1, 0)
        if ((m.P - cen) * m.N).sum() < 0: m.F = m.F[:, ::-1]; m.N = -m.N
        return m

    def blob3(s, c, rad, sw, W='head', t0=0, t1=math.pi, a0=0, a1=math.tau, rows=10, cols=20, shape=None, R=None):
        th, ph = np.meshgrid(np.linspace(t0, t1, rows), np.linspace(a0, a1, cols), indexing='ij')
        k = shape(th, ph) if shape else 1
        G = np.stack([np.sin(th) * np.sin(ph) * rad[0] * k, np.cos(th) * rad[1] * k, np.sin(th) * np.cos(ph) * rad[2] * k], -1)
        if R is not None: G = G @ np.asarray(R).T
        return s.grid(G + c, sw, W, closed=a1 - a0 > 6.2, out=np.asarray(c, float))

    def box(s, c, size, sw, W='head', R=None, bev=.25):
        """A rounded box."""
        size = np.asarray(size, float) / 2
        m = s.blob3(np.zeros(3), (1, 1, 1), sw, W, rows=9, cols=17)
        P = m.P; e = 2 / max(bev, .05) * .5 + 2
        P = P / (np.abs(P) ** e).sum(1, keepdims=True) ** (1 / e) * size
        if R is not None: P = P @ np.asarray(R).T
        m.P = P + c; return m.renorm()

    def near_w(s, P, bones=None, k=8, src=None):
        m = src or s.body; sel = np.ones(len(m.P), bool) if bones is None else ws(m.W, bones) > .5
        P = np.asarray(P, float); d, i = cKDTree(m.P[sel]).query(P.reshape(-1, 3), k=k); w = 1 / (d + .01); w /= w.sum(1, keepdims=True)
        return (m.W[sel][i] * w[..., None]).sum(1).reshape(P.shape[:-1] + (NB,))

    def pts(s, *bones, thr=.5, parts=True):
        out = [s.body.P[ws(s.body.W, bones) > thr]]
        if parts: out += [p.P[ws(p.W, bones) > thr] for p in s.parts if p.tag == 'worn' and not p.grp]
        return np.concatenate(out)

    def section(s, y, pts=None, band=.04):
        pts = s.pts('hips', 'spine', 'chest', 'chest2', *LEGS) if pts is None else pts
        q = pts[np.abs(pts[:, 1] - y) < band]
        if len(q) < 6: q = pts[np.argsort(np.abs(pts[:, 1] - y))[:40]]
        lo, hi = q.min(0), q.max(0); return (lo + hi) / 2, (hi - lo) / 2

    # ------------------------------------------------------------ the head's surface, for fitting
    @functools.cached_property
    def skull(s):
        m = s.head; keep = ~(s.t_eye | s.t_mouth | s.t_extra)
        return m.take(m.F[keep])

    @functools.cached_property
    def hc(s):
        """Centre and radii of the cranium."""
        P = s.skull.P; k = s.fk; up = P[P[:, 1] > s.eye[1] + .03 * k]
        lo, hi = np.percentile(up, 1, 0), np.percentile(up, 99.5, 0)
        c = np.array([0, s.eye[1] + .015 * k, (lo[2] + hi[2]) / 2])
        return c, np.array([min(hi[0], .085 * k), hi[1] - c[1], (hi[2] - lo[2]) / 2])

    def _dense(s, m, n=6):
        """Points scattered over a mesh."""
        A, B_, C = m.P[m.F[:, 0]], m.P[m.F[:, 1]], m.P[m.F[:, 2]]
        r = np.random.default_rng(0).random((n, len(A), 2)); r = np.where(r.sum(-1, keepdims=True) > 1, 1 - r, r)
        return np.concatenate([m.P[np.unique(m.F)]] + [A + (B_ - A) * r[i, :, :1] + (C - A) * r[i, :, 1:] for i in range(n)])

    @functools.cached_property
    def _front(s):
        P = s._dense(s.skull, 8); P = P[P[:, 2] > s.eye[2] - .1 * s.fk]; return P, cKDTree(P[:, :2])
    def face_z(s, x, y, r=.004):
        """Depth of the face at (x, y)."""
        P, t = s._front; x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); q = np.c_[x.ravel(), y.ravel()]
        d, i = t.query(q, k=24); z = np.where(d < max(r, .006), P[i, 2], -9).max(1); z = np.where(z < -8, P[i[:, 0], 2], z)
        return z.reshape(x.shape)

    @functools.cached_property
    def _radial(s):
        """Radius of the skull over direction from its centre."""
        c, _ = s.hc; P = s._dense(s.skull, 6) - c; r = np.linalg.norm(P, axis=1)
        th = np.arccos(np.clip(P[:, 1] / r, -1, 1)); ph = np.arctan2(P[:, 0], P[:, 2])
        nt, npp = 40, 64; G = np.zeros((nt, npp))
        np.maximum.at(G, (np.minimum((th / math.pi * nt).astype(int), nt - 1), ((ph / math.tau + .5) * npp).astype(int) % npp), r)
        G = fillout(G, G > 0); return ndimage.gaussian_filter(G, 1.0, mode=('nearest', 'wrap'))
    def skull_r(s, th, ph):
        G = s._radial; nt, npp = G.shape; th, ph = np.broadcast_arrays(th, ph)
        a = np.clip(th / math.pi * nt - .5, 0, nt - 1); b = ((ph / math.tau + .5) % 1) * npp - .5 + npp
        return ndimage.map_coordinates(np.concatenate([G, G, G], 1), [np.atleast_1d(a).ravel(), np.atleast_1d(b).ravel()], order=1, mode='nearest').reshape(th.shape)
    def on_skull(s, th, ph, off=0.):
        th, ph = np.broadcast_arrays(th, ph); r = s.skull_r(th, ph) + off
        return s.hc[0] + np.stack([np.sin(th) * np.sin(ph) * r, np.cos(th) * r, np.sin(th) * np.cos(ph) * r], -1)

    def follow(s, m, k=1.0, n=4):
        """Let an added piece move with the face beneath it."""
        d, i = cKDTree(s.skull.P).query(m.P, k=n); w = 1 / (d + .003); w /= w.sum(1, keepdims=True)
        m.S = (s.skull.S[i] * w[..., None, None]).sum(1) * k; return m

    # ------------------------------------------------------------ output
    def _layout(s):
        S = s.S; h = S // 2; e = S // 8
        big = [w for w in s.swatches if w['big']]; small = [w for w in s.swatches if not w['big']]
        slots = (['hair'] if s.hair is not None else []) + (['strand'] if s.strand else []) + big
        nsmall = (len(small) + 15) // 16; total = len(slots) + nsmall
        if s.hires:
            # a head twice the size on top; body and swatches share the rows beneath
            cells = [(S + (i % 2) * h, 2 * S + (i // 2) * h) for i in range(4)]
            rows = (max(0, total - 4) + 3) // 4
            cells += [((i % 4) * h, 3 * S + (i // 4) * h) for i in range(rows * 4)]
            s.AW, s.AH = 2 * S, 3 * S + rows * h
            at = lambda i: (*cells[i], h, h)
            s.R = {'body': (0, 2 * S, S, S), 'head': (0, 0, 2 * S, 2 * S)}
        else:
            rows = (total + 3) // 4
            s.AW, s.AH = 2 * S, S + rows * h
            at = lambda i: ((i % 4) * h, S + (i // 4) * h, h, h)
            s.R = {'body': (0, 0, S, S), 'head': (S, 0, S, S)}
        for i, w in enumerate(slots):
            if isinstance(w, str): s.R[w] = at(i)
            else: w['at'] = at(i)
        for j, w in enumerate(small):
            x, y, _, _ = at(len(slots) + j // 16); w['at'] = (x + (j % 4) * e, y + (j % 16 // 4) * e, e, e)

    def _uv(s, UV, r, pad=0.):
        x, y, w, h = r; u = pad + np.clip(UV[:, 0], 0, 1) * (1 - 2 * pad); v = pad + np.clip(UV[:, 1], 0, 1) * (1 - 2 * pad)
        return np.c_[(x + u * w) / s.AW, (y + (1 - v) * h) / s.AH]

    def _posed(s, P, W):
        """Arms lowered, for baking occlusion."""
        out = P.copy()
        for sd, sg in (('L', 1), ('R', -1)):
            w = np.clip(ws(W, [b for b in ARMS + HANDS if b.endswith(sd)]), 0, 1)[:, None]; o = s.J[B['ua' + sd]]
            out += w * (((P - o) @ axis_rot([0, 0, 1], -sg * 1.15).T + o) - P)
        return out

    def _occlude(s, meshes):
        solid = [m for m in meshes if not m.cut and not m.grp and not getattr(m, 'glass', False)]
        P, F, o = [], [], 0
        for m in solid: P.append(s._posed(m.P, m.W)); F.append(m.F + o); o += len(m.P)
        P, F = np.concatenate(P), np.concatenate(F)
        bk = baker.Baker(P, np.zeros_like(P), np.zeros((len(P), 2)), F, np.zeros(len(F)), [baker.bmat(flags=baker.M_TWO)])
        for m in meshes:
            if getattr(m, 'glass', False): continue
            Q = s._posed(m.P, m.W); N = norm(s._posed(m.P + m.N * .01, m.W) - Q)
            a = bk.ao(Q + N * .003, N, 64, .25 * s.k)[:, 0]; b = bk.ao(Q + N * .002, N, 32, .05 * s.k)[:, 0]
            m.ao = np.clip(a * .6 + b * .4, 0, 1)
            if m.cut: m.ao = .5 + .5 * m.ao
            if hasattr(m, 'shade'): m.ao = m.ao * m.shade

    def finish(s):
        """Assemble the final meshes and atlas."""
        S = s.S; s.match(); s._layout()
        b = s.body.take(s.body.F[s.keep]) if not s.keep.all() else s.body
        # per-vertex class and dye region from the painted maps
        px = np.clip((b.UV[:, 0] * S).astype(int), 0, S - 1); py = np.clip(((1 - b.UV[:, 1]) * S).astype(int), 0, S - 1)
        low, shoe, hand = s.r_low[py, px] > .5, s.r_shoe[py, px] > .5, s.r_hand[py, px] > .5
        b.cls = np.where(shoe, CLS[s.cls_shoe], np.where(low, CLS[s.cls_legs], CLS[s.cls_top])); b.cls[hand] = CLS['leather']
        b.reg = np.where(hand | (s.dyeable[py, px] < .5), 0, np.where(shoe, 3, np.where(low, 2, 1)))
        meshes = [b, s.head] + ([s.hair] if s.hair is not None else []) + s.parts
        # long hair sways on its own bones
        for m in meshes:
            if m.tag == 'hair' or (m.tag == 'head'):
                drop = s.J[5, 1] + .02 * s.k - m.P[:, 1]
                hw = (m.cls == CLS['hair']) * (ws(m.W, ('head',)) if m.tag == 'head' else 1)
                if m.tag == 'head': hw = hw * np.isin(np.arange(len(m.P)), m.F[s.t_extra])
                t = sstep(0, .16 * s.k, drop) * hw * .8
                if t.max() > .05: m.W = m.W * (1 - t[:, None]); m.W[:, B['hair']] += t; s.meta['sway'] = 1
        if s.AH > s.AW: s.meta['tall'] = round(s.AH / s.AW, 3)
        if s.sub: s.meta['sub'] = 1   # the game rounds these off when it loads them
        s._occlude(meshes)
        AW, AH = s.AW, s.AH
        C = np.zeros((AH, AW, 4), np.float32); C[..., 3] = 1; D = np.zeros((AH, AW, 3), np.float32); D[..., 2] = .7; Mk = np.zeros((AH, AW, 3), np.float32); Mk[..., 1] = 1
        def put(r, c, n=None, rough=.7, skin=0., ao=1., x=0., a=None):
            x0, y0, w, h = r; sl = (slice(y0, y0 + h), slice(x0, x0 + w))
            C[sl][..., :3] = rs(c, w, h)
            if a is not None: C[sl][..., 3] = rs(a, w, h)
            if n is not None: D[sl][..., :2] = rs(n, w, h)
            for arr_, ch, v in ((D, 2, rough), (Mk, 0, skin), (Mk, 1, ao), (Mk, 2, x)): arr_[sl][..., ch] = v if np.isscalar(v) else rs(np.asarray(v, np.float32), w, h)
        A = S // 2
        def aomap(m): (a,), _ = raster(m, A, m.ao); return blur(a, 1.2)
        # body
        lin_ = lum(s.bimg ** 2.2); s.dl = [float(np.median(lin_[m])) if m.sum() > 50 else .2 for m in ((s.top > .5) & s.bcov, (s.legs > .5) & s.bcov)]
        spec = s.bspec - blur(s.bspec, S / 30)
        rough = np.clip(s.brough - spec * .6 - np.clip(s.bspec - .15, -.1, .3) * .2, .12, 1)
        rough = mix(rough, np.clip(.52 - s.bspec * .5, .35, .65), s.bskin)
        put(s.R['body'], fillout(s.bimg, ndimage.binary_dilation(s.bcov, iterations=6)), s.bn, rough, s.bskin, aomap(meshes[0]), blur(s.r_low, 1))
        # head: oilier on the T-zone and lips
        tz = np.clip(s.blob(0, .045, .03, .015, False) + s.blob(0, -.02, .012, .03, False), 0, 1)
        hr = np.clip(s.hrough + .04 - tz * .08 - (s.hspec - .08) * .6, .3, .8)
        if s.meta.get('lead'): hr = np.clip(s.hrough + .06 - tz * .07 - np.clip(s.hspec - .08, -.1, .15) * .4, .36, .8)
        hr = np.where(s.hairm > .5, .5, hr); hr = np.where(s.h_mouth > .5, .3, hr); hr = np.where(s.h_eye > .5, .06, hr)
        hao = aomap(meshes[1])
        hc_ = fillout(s.himg, ndimage.binary_dilation(s.hcov, iterations=6)); hn_ = s.hn
        if s.hires: hc_, hn_ = s._enlarge(hc_, hn_)
        put(s.R['head'], hc_, hn_, hr, s.hskin, hao, 0. if s.wrinkle is None else s.wrinkle)
        cut = False
        if s.hair is not None:
            a = s.hairimg; put(s.R['hair'], fillout(a[..., :3], a[..., 3] > .3), None, .45, 0, 1, 0, a[..., 3]); cut = True
        if s.strand: put(s.R['strand'], fillout(s.strand['c'], s.strand['a'] > .3), None, .45, 0, 1, 0, s.strand['a']); cut = True
        for w in s.swatches:
            put(w['at'], w['c'], w['n'], w['r'], w.get('skin', 0.), w.get('ao', 1.), w.get('x', 0.), w.get('a'))
            if w.get('a') is not None: cut = True
        for m in meshes:
            if m.tag == 'body': m.UV = s._uv(m.UV, s.R['body'])
            elif m.tag == 'head': m.UV = s._uv(m.UV, s.R['head'])
            elif m.tag == 'hair': m.UV = s._uv(m.UV, s.R['hair'])
            else:
                w = m.sw; m.UV = s._uv(m.UV, s.R['strand'] if w.get('strand') else w['at'], 0 if w.get('strand') else w.get('pad', .06))
        D[..., :2] = D[..., :2] * .5 + .5
        s.meshes, s.C, s.D, s.Mk, s.cut = meshes, C, D, Mk, cut
        return s

    def _enlarge(s, c, n):
        """The head at twice the working size, with the fine detail of the source maps and the photograph put back."""
        import photo
        H = s.S * 2; up = lambda a: cv2.resize(np.asarray(a, np.float32), (H, H), interpolation=cv2.INTER_CUBIC)
        band = lambda a: a - up(rs(a, s.S))
        src = s.hraw.image('head', size=H); sn = s.hraw.image('head', 'normal', H)
        C = up(c); N = up(n); det = band(src)
        if sn is not None: N = N + band(sn[..., :2] * 2 - 1) * .8
        if s.photo:
            m = s.head; P0 = s.hraw.P[m.w] + s.off
            (hp, hN), _ = raster(m, H, P0, m.N)
            pc = photo.sample(s.photo['ph']['g'], photo.proj(s, hp)); w = np.clip(up(s.photo['w']), 0, 1)
            # only where later painting left the photograph alone
            keep = up(1 - ss(.05, .2, np.abs(s.himg - s.photo['ref']).max(-1)))
            w = (w * keep)[..., None]; pd = band(pc)
            det = det * (1 - w) + pd * w
            L = lum(pc); N = N + h2n(.1 * np.tanh((L - blur(L, 3)) / (s.photo['mean'] + .1) / .1), 3 * s.photo['bump']) * w
        return np.clip(C + det, 0, 1).astype(np.float32), N.astype(np.float32)

    def save(s, name, out=None, tex=True, geo=True, q=80):
        out = out or f'{ASSETS}/cast'; os.makedirs(out, exist_ok=True)
        if not hasattr(s, 'meshes'): s.finish()
        if tex:
            lead = s.meta.get('lead'); cap = (560 if s.hires else 300) * 1024 if lead else 0
            def enc(im, path, q, cap, **kw):
                while True:
                    im.save(path, quality=q, method=4, **kw)
                    if not cap or os.path.getsize(path) <= cap or q <= 60: break
                    q -= 6
            enc(img(s.C if s.cut else s.C[..., :3]), f'{out}/{name}.webp', q, cap, alpha_quality=80)
            k = .75 if s.S >= 768 else .5
            if s.hires: k = .625
            dw, dh = int(s.AW * k), int(s.AH * k)
            enc(img(rs(s.D, dw, dh)), f'{out}/{name}_n.webp', 78, cap * .4)
            img(rs(s.Mk, s.AW // 2, s.AH // 2)).save(f'{out}/{name}_m.webp', quality=80, method=4)
        if geo: write(s, f'{out}/{name}.bin')
        sz = sum(os.path.getsize(f) for f in glob.glob(f'{out}/{name}[._]*') if os.path.basename(f).split('.')[0] in (name, name + '_n', name + '_m'))
        print(f'{name}: {sum(len(m.P) for m in s.meshes)} verts {sum(len(m.F) for m in s.meshes)} tris {sz // 1024}K', flush=True)


def write(s, path):
    kind = lambda m: 2 if getattr(m, 'glass', False) else int(m.cut)
    ms = sorted(s.meshes, key=lambda m: (m.grp, kind(m)))
    cat = lambda f: np.concatenate([f(m) for m in ms])
    P, N, UV, W = cat(lambda m: m.P), cat(lambda m: m.N), cat(lambda m: m.UV), cat(lambda m: m.W)
    names = getattr(s, 'shapes', SHAPE_NAMES)
    S = cat(lambda m: m.S if m.S is not None else np.zeros((len(m.P), len(names), 3)))
    info = cat(lambda m: np.c_[m.cls, m.reg, np.where((m.tag in ('body', 'head')) | bool(getattr(m, 'sw', {}).get('mapped')), 255, np.clip(m.ao, 0, 1) * 255), np.full(len(m.P), 255 if m.tag in ('body', 'head') else 200 if getattr(m, 'sw', {}).get('mapped') else 0)])
    n = len(P); assert n < 65536, n
    # index lists per (group, cut) for each level of detail
    groups, I, off, vo = [], [], 0, 0
    for m in ms:
        F1 = m.F
        attr = np.c_[m.N, m.UV * 4].astype(np.float32)
        def red(F, k, err):
            t = max(8, int(len(F) * k)); return baker.simplify(m.P, F, t, attr, [.3, .3, .3, 1, 1], err, 0) if len(F) > 200 else F
        F2 = red(F1, .45 if m.tag != 'head' else .6, .02); F3 = red(F1, .16 if m.tag != 'head' else .2, .08)
        if m.tag == 'lash': F2 = F3 = F1[:0]
        key = (m.grp, kind(m))
        if not groups or groups[-1]['k'] != key: groups.append({'k': key, 'l': [[], [], []]})
        for l, F in enumerate((F1, F2, F3)): groups[-1]['l'][l].append(F + vo)
        vo += len(m.P)
    G = []
    for g in groups:
        rec = {'g': g['k'][0], 'c': g['k'][1], 'l': []}
        prev = None
        for l in g['l']:
            F = np.concatenate(l).ravel()
            if prev is not None and len(F) == len(prev[0]) and (F == prev[0]).all(): rec['l'].append(prev[1]); continue
            rec['l'].append([off, len(F)]); prev = (F, rec['l'][-1]); I.append(F); off += len(F)
        G.append(rec)
    I = np.concatenate(I)
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    pk = Pack()
    hv = s.skull.P; band = hv[np.abs(hv[:, 1] - s.eye[1]) < .02]
    r4 = lambda a: [round(float(x), 4) for x in np.ravel(a)]
    meta = dict(v=2, J=r4(s.J), n=n, f=int(s.female), eye=r4(s.eye), hd=r4((np.abs(band[:, 0]).max(), band[:, 2].max(), band[:, 2].min(), hv[:, 1].max())),
                p=pk.add(delta(np.round(P / 2.5 * 32767))), nr=pk.add(np.round(N * 127).T, 'i1'), t=pk.add(delta(np.round(UV * 65535))),
                j=pk.add(idx.T, 'u1'), w=pk.add(w8.T, 'u1'), a=pk.add(np.round(info).T, 'u1'), i=pk.add(delta(I[:, None])), G=G, **s.meta)
    # mean brightness of each dyeable region, so that runtime dyes land on the colour asked for
    meta['dl'] = r4(getattr(s, 'dl', (.2, .2)))
    sc = .04; q = np.clip(np.round(S / sc * 127), -127, 127).astype('i1')
    on = np.nonzero(np.abs(q).max((1, 2)) > 0)[0]
    if len(on) and not getattr(s, 'noshapes', False):
        meta.update(sh=names, sc=sc, si=pk.add(delta(on[:, None])), sd=pk.add(q[on].transpose(1, 2, 0)))
    pk.save(path, meta)
