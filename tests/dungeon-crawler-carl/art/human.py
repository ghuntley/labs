"""Human builder on top of MakeHuman (CC0) bodies, skins, clothes and hair.
Produces T-posed, skinned characters packed like the sculpted cast, with one shared atlas each.
Atlas: _a albedo, _n (normal xy, alpha), _m (occlusion, roughness, metal/emission)."""
import glob, gzip, json, math, os, re, copy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
import sculpt as SC
from sculpt import fp, ptr, lib, dilate, vnormals, tangents, hexc, WORK
from mh import DATA, SYS, SRC, read_proxy, fit_proxy
from body import Body, NB, tris, smooth, adjacency
from rig import BONES, PARENT, BI, norm, rot
from mocap import TRACKS

OUT = os.environ.get('ART_OUT', os.path.join(SC.HERE, '../../../games/dungeon-crawler-carl/assets'))
B = Body()
HB = ['root'] + TRACKS + ['jaw', 'gripL', 'gripR']
HI = {b: i for i, b in enumerate(HB)}
HP = {**PARENT, 'hips': 'root', 'root': None, 'jaw': 'head', 'gripL': 'handL', 'gripR': 'handR'}
T0 = tris(B.quads); TUV0 = tris(B.quv)

# helper vertices without weights borrow them from the nearest body vertex
_miss = ~B.has_w
_, _near = cKDTree(B.b.v[:NB]).query(B.b.v[_miss]); B.W[_miss] = B.W[_near]
# collapse finger weights into the hands and add a jaw driven by the mouth-open expression
W0 = np.zeros((len(B.b.v), len(HB)))
for b in BONES:
    t = b if b in HI else 'hand' + b[-1]
    W0[:, HI[t]] += B.W[:, BI[b]]
_i, _d = __import__('mh').target('expression/units/caucasian/mouth-open')
_open = np.zeros(len(B.b.v)); _open[_i] = np.linalg.norm(_d, axis=1)
JAW = np.clip(_open / (np.percentile(_open[_open > 0], 90) * 0.8), 0, 1) * W0[:, HI['head']]
W0[:, HI['head']] -= JAW; W0[:, HI['jaw']] = JAW


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def C(h): return np.array(hexc(h), np.float32)


def macro(sex='male', race=(1, 0, 0), muscle=0.3, weight=0.0, old=0.0, ideal=0.5):
    M = 'macrodetails/'; s = {}
    wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
    a, b = abs(muscle), abs(weight)
    for age, k0 in (('young', 1 - old), ('old', old)):
        if k0 <= 0.01: continue
        for r, w in zip(('caucasian', 'asian', 'african'), race):
            if w > 0: s[f'{M}{r}-{sex}-{age}'] = w * k0
        for (m, w, k) in ((mu, 'averageweight', a * (1 - b)), (mu, wt, a * b), ('averagemuscle', wt, (1 - a) * b)):
            if k * k0 > 0.01: s[f'{M}universal-{sex}-{age}-{m}-{w}'] = k * k0
        if ideal: s[f'{M}proportions/{sex}-{age}-{mu if a > 0.5 else "averagemuscle"}-{wt if b > 0.5 else "averageweight"}-idealproportions'] = ideal * k0
    return s


# ------------------------------------------------------------------ images
_img = {}
def load(p, size=1024, mode='RGBA'):
    k = (p, size, mode)
    if k not in _img:
        im = Image.open(p).convert(mode)
        if im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
        _img[k] = np.asarray(im, np.float32) / 255
    return _img[k].copy()


def resize(a, w, h):
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BILINEAR))
    return np.stack([resize(a[..., i], w, h) for i in range(a.shape[2])], -1)


def raster(pos, nrm, aux, uv, idx, W, H=None):
    H = H or W
    g = np.zeros((H, W, 10), np.float32); m = np.zeros((H, W), np.int32)
    if aux is None: aux = np.zeros((len(pos), 4))
    lib().raster(ptr(fp(pos)), ptr(fp(nrm)), ptr(fp(aux)), ptr(fp(uv)), ptr(np.ascontiguousarray(idx, np.int32)), len(idx), W, H, ptr(g), ptr(m))
    return g, m > 0


def noise3(p, f=10, seed=0, oct=3):
    """Cheap 3D value noise from a lattice."""
    global _lat
    if '_lat' not in globals(): _lat = np.random.default_rng(1).random((64, 64, 64)).astype(np.float32)
    out = 0; amp = 1; tot = 0
    for o in range(oct):
        q = (p * f * 2 ** o + seed * 7.3 + o * 3.1).reshape(-1, 3).T
        out = out + amp * ndimage.map_coordinates(_lat, q, order=1, mode='grid-wrap').reshape(p.shape[:-1]); tot += amp; amp *= 0.5
    return out / tot


def bump_to_n(h, k=2.0):
    """Height -> tangent normal in our convention (y along +v, i.e. down the image)."""
    gy, gx = np.gradient(h)
    n = np.stack([-gx * k, -gy * k, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def gl_n(img):
    n = img[..., :3] * 2 - 1; n[..., 1] *= -1; return n


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def recolor(c, col, mask=None, contrast=1.0):
    """Replace hue, keeping the shading of the original."""
    l = lum(c); m = np.ones_like(l, bool) if mask is None else mask > 0.5
    ref = np.median(l[m]) if m.any() else l.mean()
    out = np.clip(C(col) * ((l / max(ref, 0.02)) ** contrast)[..., None], 0, 1)
    return out if mask is None else c * (1 - mask[..., None]) + out * mask[..., None]


class Tile:
    def __init__(self, alb, nrm=None, rough=0.7, metal=0.0, ao=None, alpha=None, emit=None, weight=1.0):
        self.alb = alb.astype(np.float32); s = alb.shape[:2]
        full = lambda v: np.broadcast_to(np.asarray(v, np.float32), s).copy()
        self.nrm = nrm if nrm is not None else np.broadcast_to(np.float32([0, 0, 1]), s + (3,)).copy()
        self.rough, self.metal, self.ao = full(rough), full(metal), full(1.0 if ao is None else ao)
        self.alpha = full(1.0 if alpha is None else alpha); self.emit = full(0.0 if emit is None else emit)
        self.weight = weight


class Piece:
    """Welded mesh with per-corner UVs."""
    def __init__(self, name, v, f, fuv, w, tile=None, mask=0.0, part='body'):
        self.name, self.v, self.f, self.fuv, self.w, self.tile, self.mask, self.part = name, v, f, fuv, w, tile, mask, part
        self.n = None

    def keep(self, m):
        used, inv = np.unique(self.f[m], return_inverse=True)
        self.v, self.w, self.f, self.fuv = self.v[used], self.w[used], inv.reshape(-1, 3), self.fuv[m]
        if self.n is not None: self.n = self.n[used]
        return self

    def clone(self, m, part):
        q = copy.copy(self); q.part = part; return q.keep(m)

    def split(self):
        key = np.concatenate([self.f.reshape(-1, 1), np.round(self.fuv.reshape(-1, 2) * 65535)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        return self.f.reshape(-1)[first], inv.reshape(-1, 3), self.fuv.reshape(-1, 2)[first]

    def gbuf(self, size=512, aux=None):
        vm, idx, uv = self.split(); n = vnormals(self.v, self.f)
        return raster(self.v[vm], n[vm], None if aux is None else aux[vm], uv, idx, size)

    @property
    def c(self): return self.v[self.f].mean(1)


def simplify(p, target):
    """Reduce a piece in Blender, keeping its UV layout."""
    if len(p.f) <= target: return p
    r = SC.blender('decimate_uv', dict(v=p.v, f=p.f, uv=p.fuv), tris=int(target))
    sv, sf = r['v'].astype(float), r['f'].astype(np.int64)
    d, i = cKDTree(p.v).query(sv, k=3); ww = 1 / (d + 1e-4); ww /= ww.sum(1, keepdims=True)
    return Piece(p.name, sv, sf, r['uv'].astype(float), (p.w[i] * ww[..., None]).sum(1), p.tile, p.mask, p.part)


# ------------------------------------------------------------------ assets
def find(kind, name):
    for pat in (f'{SYS}/{kind}/{name}/*', f'{SRC}/*/{kind}/{name}/*'):
        fs = glob.glob(pat + '.mhclo') + glob.glob(pat + '.proxy') + glob.glob(pat + '.mhmat')
        if fs: return fs[0]
    raise FileNotFoundError(name)


def mhmat(path):
    d = {}; base = os.path.dirname(path)
    for line in open(path, errors='ignore'):
        t = line.split(None, 1)
        if len(t) == 2 and t[0].endswith('Texture'):
            f = os.path.join(base, os.path.basename(t[1].strip()))
            if os.path.exists(f): d[t[0]] = f
    return d


def read_asset(kind, name):
    path = find(kind, name); p = read_proxy(path)
    txt = open(path, errors='ignore').read()
    m = re.search(r'^material\s+(.+)$', txt, re.M)
    mats = glob.glob(os.path.dirname(path) + '/*.mhmat')
    mp = os.path.join(os.path.dirname(path), os.path.basename(m.group(1).strip())) if m else (mats[0] if mats else None)
    if mp and not os.path.exists(mp): mp = mats[0] if mats else None
    p['mat'] = mhmat(mp) if mp else {}
    dele = []
    if 'delete_verts' in txt:
        toks = txt.split('delete_verts')[1].split(); i = 0
        while i < len(toks):
            if i + 2 < len(toks) and toks[i + 1] == '-': dele += range(int(toks[i]), int(toks[i + 2]) + 1); i += 3
            elif toks[i].isdigit(): dele.append(int(toks[i])); i += 1
            else: i += 1
    p['del'] = np.array(dele, int)
    return p


def obj_tris(faces, vt):
    f, u = [], []
    for ff in faces:
        for k in range(1, len(ff) - 1):
            c = (ff[0], ff[k], ff[k + 1]); f.append([a for a, _ in c]); u.append([b for _, b in c])
    fuv = vt[np.array(u)].copy(); fuv[..., 1] = 1 - fuv[..., 1]
    return np.array(f), fuv


# ------------------------------------------------------------------ the person
class Human:
    def __init__(self, name, spec, height=1.78, curl=0.35, size=1024, sex='male'):
        self.name, self.size, self.sex = name, size, sex
        raw = B.b.shape({k: w for k, w in spec.items() if w})
        R, src, dst = B.tpose(raw)
        # bake a curl into the fingers
        for s, sg in (('L', 1), ('R', -1)):
            k = curl[s] if isinstance(curl, dict) else curl
            for f in ('index', 'fingers'):
                a, b = f + s, f + '2' + s
                R[a] = rot((0, 0, 1), -sg * 85 * k) @ R[a]; R[b] = rot((0, 0, 1), -sg * 185 * k) @ R[b]
                dst[b] = dst[a] + R[a] @ (src[b] - src[a])
            a, b = 'thumb' + s, 'thumb2' + s
            Ra = rot((0, 1, 0), sg * 20 * k) @ rot((1, 0, 0), 35 * k); R[a] = Ra @ R[a]; R[b] = rot((0, 1, 0), sg * 50 * k) @ Ra @ R[b]
            dst[b] = dst[a] + R[a] @ (src[b] - src[a])
        self.xf = (R, src, dst); self.raw = raw; self.rtree = cKDTree(raw[:NB])
        p = B.apply(raw, self.xf)
        lo, hi = p[:NB, 1].min(), p[:NB, 1].max(); k = height / (hi - lo); off = np.array([0, lo, dst['hips'][2]])
        self.k = k; self.f = lambda q: (q - off) * k
        self.full = self.f(p); self.V = self.full[:NB].copy()
        self.J = {b: self.f(dst[b]) for b in TRACKS}; self.J['root'] = np.zeros(3)
        g = lambda n: self.f(B.b.joint(raw, 'joint-' + n))
        lips = B.b.groups['helper-upper-teeth']
        tv = self.full[lips]; self.mouth = np.array([0, tv[:, 1].min(), tv[:, 2].max() + 0.008])
        self.J['jaw'] = np.array([0, self.mouth[1] + 0.035, g('head')[2] + 0.01])
        for s, sg in (('L', 1), ('R', -1)): self.J['grip' + s] = self.f(dst['fingers' + s]) + np.array([-0.015 * sg, -0.03, 0.01])
        self.eyeL = self.f(raw[B.b.groups['helper-l-eye']]).mean(0); self.top = g('head-2')
        self.H = height
        # smooth away anatomy that clothing covers
        gq = np.clip(np.exp(-(((self.V - (self.J['hips'] + [0, -0.07, 0.1])) / [0.07, 0.08, 0.09]) ** 2).sum(1)) * 1.8, 0, 1)
        self.V += (smooth(self.V, B.adj, 40, 0.6) - self.V) * gq[:, None]
        self.N = vnormals(self.V, T0)
        self.hidden = np.zeros(NB, bool)
        self.pieces = []; self.extra = {}
        fuv = B.b.vt[TUV0].copy(); fuv[..., 1] = 1 - fuv[..., 1]
        self.fuv = fuv

    def gw(self, *names):
        out = np.zeros(NB)
        for n in names:
            for b in ([n] if n in HI else [n + 'L', n + 'R']): out += W0[:NB, HI[b]]
        return out

    # ---------------- skin
    def skin(self, which, res=1024, brow='eyebrow001', brow_col='#2a1c14', scalp=None, stubble=0.0, nrm=True, paint=None, tint=None):
        path = find('skins', which); d = mhmat(path)
        col = load(d['diffuseTexture'], res)[..., :3]
        mask = lambda n: load(f'{DATA}/textures/mpfb_{n}.jpg', res, 'L')
        crotch = ndimage.gaussian_filter(ndimage.maximum_filter(np.maximum(mask('crotch'), mask('genitals')), res // 80), res / 170)
        avg = col[int(res * .34):int(res * .44), int(res * .3):int(res * .44)].reshape(-1, 3).mean(0)
        col = col * (1 - crotch[..., None]) + avg * crotch[..., None]
        if tint is not None: col = col * np.array(tint, np.float32)
        ak = f'{SRC}/skins02_cc0/skins/mindfront_aksel_skin/Aksel_Skin_'
        npath = d.get('normalmapTexture') or (ak + 'NRM.png' if nrm else None)
        N = gl_n(load(npath, res)) if npath else np.zeros((res, res, 3), np.float32) + [0, 0, 1]
        faceM = ndimage.gaussian_filter(mask('face'), res / 200)[..., None]
        N = N * (1 - crotch[..., None]) + np.float32([0, 0, 1]) * crotch[..., None]
        N = N * (1 - faceM * 0.5) + np.float32([0, 0, 1]) * faceM * 0.5
        spec = load(d.get('specularmapTexture', ak + 'SPEC.png'), res, 'L')
        rough = np.clip(0.62 - (spec - spec.mean()) * 0.5, 0.38, 0.8)
        rough = rough * (1 - mask('lips')) + 0.35 * mask('lips')
        body = Piece('skin', self.V, T0, self.fuv, W0[:NB], mask=1.0)
        G, cov = body.gbuf(res); P = dilate(G[..., :3], cov); NN = dilate(G[..., 3:6], cov)
        self.P, self.NN = P, NN
        if scalp:
            sc = json.load(gzip.open(f'{DATA}/uv_layers/scalp_solid.json.gz'))
            im = Image.new('L', (res, res)); dr = ImageDraw.Draw(im)
            for fi in sc: dr.polygon([(B.b.vt[j][0] * res, (1 - B.b.vt[j][1]) * res) for _, j in B.b.faces[int(fi)]], fill=255)
            sm = ndimage.gaussian_filter(np.asarray(im, np.float32) / 255, res / 300)[..., None] * 0.85
            col = col * (1 - sm) + C(scalp) * sm
        if stubble:
            e, m = self.eyeL, self.mouth
            y = P[..., 1]; z = P[..., 2]; x = np.abs(P[..., 0])
            back = np.clip((m[2] - z - 0.03) / 0.07, 0, 1)
            top = m[1] + 0.016 - np.clip(x - 0.02, 0, 0.02) * 0.8 + back ** 1.5 * 0.05
            jawm = sstep(top + 0.012, top - 0.012, y) * sstep(m[1] - 0.08, m[1] - 0.05, y) * sstep(e[2] - 0.085, e[2] - 0.065, z)
            jawm *= (1 - ndimage.gaussian_filter(mask('lips'), res / 400) * 1.5).clip(0, 1) * (1 - mask('inside-mouth')) * (1 - mask('ears'))
            grain = np.random.default_rng(2).random((res, res)).astype(np.float32)
            grain = ndimage.gaussian_filter(grain, 0.6)
            a = (jawm * stubble * (0.2 + 1.4 * grain * grain * 1.6))[..., None].clip(0, 1)
            col = col * (1 - a) + C('#2a201a') * a
        if brow:
            bm = self.brow_mask(brow, P, NN)[..., None]
            col = col * (1 - bm) + C(brow_col) * bm
        t = Tile(col, N, rough, weight=1.0); t.P, t.NN = P, NN
        if paint: paint(self, t)
        body.tile = t; self.body = body
        return t

    def brow_mask(self, which, P, NN):
        pr = read_asset('eyebrows', which); pv = self.f(fit_proxy(pr, self.raw))
        _, vt, faces, _ = pr['obj']; f, fuv = obj_tris(faces, vt)
        tex = load(pr['mat']['diffuseTexture'], 512)[..., 3]
        x0, x1, y0, y1 = -0.08, 0.08, self.eyeL[1] - 0.02, self.eyeL[1] + 0.06
        G = 512
        flat = pv[f.reshape(-1)]; fuvf = fuv.reshape(-1, 2)
        scr = np.stack([(flat[:, 0] - x0) / (x1 - x0), (flat[:, 1] - y0) / (y1 - y0)], 1)
        aux = np.concatenate([fuvf, np.zeros_like(fuvf)], 1)
        g, cov = raster(flat, flat, aux, scr, np.arange(len(flat)).reshape(-1, 3), G, G // 2)
        acc = ndimage.map_coordinates(tex, [g[..., 7] * 511, g[..., 6] * 511], order=1) * cov
        acc = np.clip(ndimage.gaussian_filter(ndimage.maximum_filter(acc, 3), 1.2) * 1.8, 0, 0.9)
        gx = (P[..., 0] - x0) / (x1 - x0) * G; gy = (P[..., 1] - y0) / (y1 - y0) * G / 2
        front = (P[..., 2] > self.eyeL[2] - 0.005) & (NN[..., 2] > 0.2) & (np.abs(P[..., 0]) < 0.075)
        return ndimage.map_coordinates(acc, [gy, gx], order=1, cval=0) * front

    def eyes(self, col='brown'):
        p = read_asset('eyes', 'low-poly'); v = self.f(fit_proxy(p, self.raw))
        _, vt, faces, _ = p['obj']; f, fuv = obj_tris(faces, vt)
        w = np.zeros((len(v), len(HB))); w[:, HI['head']] = 1
        img = load(f'{SYS}/eyes/materials/{col}_eye.png', 256)
        self.pieces.append(Piece('eyes', v, f, fuv, w, Tile(img[..., :3] * 0.8, rough=0.2, weight=0.6)))

    # ---------------- stock clothing and hair
    def fit(self, kind, name):
        p = read_asset(kind, name)
        # carry the garment through the same skinning as the nearest skin
        rv = fit_proxy(p, self.raw)
        d, i = self.rtree.query(rv, k=6); ww = 1 / (d + 0.05) ** 2; ww /= ww.sum(1, keepdims=True)
        w = (B.W[i] * ww[..., None]).sum(1); w2 = (W0[i] * ww[..., None]).sum(1)
        v = self.f(B.apply(rv, self.xf, w))
        _, vt, faces, _ = p['obj']; f, fuv = obj_tris(faces, vt)
        return p, Piece(name, v, f, fuv, w2)

    def wear(self, name, part='body', keep=None, col=None, rough=0.8, metal=0.0, res=1024, paint=None, hide=True, grow=0.0, weight=1.0, contrast=1.0, target=None, mask=0.0, kind='clothes'):
        p, q = self.fit(kind, name)
        if keep is not None:
            nc, lab = connected_components(adjacency(q.f, len(q.v)), directed=False)
            q.keep(keep(self, q, lab))
        d = p['mat']; img = load(d['diffuseTexture'], res)
        c = img[..., :3]
        G, cov = q.gbuf(res)
        c = dilate(c, cov)
        if col: c = recolor(c, col, None, contrast)
        if 'normalmapTexture' in d: N = gl_n(load(d['normalmapTexture'], res))
        elif 'bumpTexture' in d:
            b = load(d['bumpTexture'], res)
            N = gl_n(b) if abs(b[..., 2].mean() - b[..., 0].mean()) > 0.2 else bump_to_n(b[..., 0], 3)
        else: N = bump_to_n(ndimage.gaussian_filter(lum(c), 1.0), 4)
        ao = dilate(load(d['aomapTexture'], res, 'L'), cov) if 'aomapTexture' in d else None
        t = Tile(c, dilate(N, cov), rough, metal, ao, weight=weight)
        if paint:
            t.P = dilate(G[..., :3], cov); t.NN = dilate(G[..., 3:6], cov); t.cov = cov; paint(self, t)
            t.alb = dilate(t.alb, cov)
        q.tile, q.part, q.mask = t, part, mask
        if grow: q.v = q.v + vnormals(q.v, q.f) * grow
        if hide: self.hide_under(q, p['del'] if keep is None else None)
        if target: q = simplify(q, target)
        self.pieces.append(q); return q

    def hide_under(self, q, dele=None, reach=0.06):
        if dele is not None and len(dele):
            self.hidden[dele[dele < NB]] = True; return
        # sample the garment densely and hide body vertices that sit beneath it
        pts = np.concatenate([q.v, q.c, (q.v[q.f[:, 0]] + q.v[q.f[:, 1]]) / 2, (q.v[q.f[:, 1]] + q.v[q.f[:, 2]]) / 2, (q.v[q.f[:, 2]] + q.v[q.f[:, 0]]) / 2])
        tree = cKDTree(pts); hit = np.zeros(NB, bool)
        for s in (0.0, 0.015, 0.03, 0.045):
            if s > reach: break
            d, _ = tree.query(self.V + self.N * s, distance_upper_bound=0.022); hit |= d < 1
        # erode so hems keep skin behind them
        h = smooth(hit[:, None].astype(float), B.adj, 3, 0.5)[:, 0]
        self.hidden |= h > 0.93

    def hair(self, name, col=None, res=512, weight=0.8, target=None):
        p, q = self.fit('hair', name)
        d = p['mat']; img = load(d['diffuseTexture'], res)
        a = img[..., 3]; c = dilate(img[..., :3], a > 0.3) if (a > 0.3).any() else img[..., :3]
        if col: c = recolor(c, col, a > 0.3, 0.9)
        npath = d.get('normalmapTexture')
        N = gl_n(load(npath, res)) if npath and 'objnorm' not in npath else bump_to_n(lum(c), 3)
        q.tile = Tile(c, N, 0.75, alpha=np.clip(a * 1.3, 0, 1), weight=weight)
        q.w[:, HI['head']] += q.w[:, HI['jaw']]; q.w[:, HI['jaw']] = 0
        # soften normals toward a sphere round the skull
        n = vnormals(q.v, q.f); ctr = self.J['head'] + [0, 0.08, 0.02]
        q.n = norm(n * 0.4 + norm(q.v - ctr) * 0.8)
        if target:
            q2 = simplify(q, target); q2.n = norm(vnormals(q2.v, q2.f) * 0.4 + norm(q2.v - ctr) * 0.8); q = q2
        self.pieces.append(q); return q

    # ---------------- tailored shells over the body
    def shell(self, name, sel, grow=0.01, relax=10, part='body', flare=None, hide=True, edge=None):
        """sel: per-vertex bool over the body. Returns a piece with fresh UVs."""
        fm = sel[T0].all(1)
        f = T0[fm]; used, inv = np.unique(f, return_inverse=True); f = inv.reshape(-1, 3)
        v = self.V[used] + self.N[used] * (grow if np.isscalar(grow) else grow[used, None]); w = W0[used].copy()
        from scipy import sparse
        A = adjacency(f, len(v))
        base = self.V[used]; bn = self.N[used]
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True); be = ue[cnt == 1]
        BA = sparse.coo_matrix((np.ones(len(be) * 2), (np.r_[be[:, 0], be[:, 1]], np.r_[be[:, 1], be[:, 0]])), shape=(len(v), len(v))).tocsr()
        bm = np.zeros(len(v), bool); bm[be.ravel()] = True
        lo = (grow if np.isscalar(grow) else grow[used]) * 0.7
        # relax the ragged boundary along itself, then snap it to a clean hem
        if bm.any():
            v[bm] = smooth(v, BA, 10, 0.5)[bm]
            if edge: v[bm] = edge(v[bm])
        for _ in range(relax):
            s = smooth(v, A, 1, 0.5); v[~bm] = s[~bm]
            d = ((v - base) * bn).sum(1)
            v += bn * (np.maximum(lo - d, 0) * ~bm)[:, None]
        if flare: v = flare(v, bn)
        if hide: self.hidden |= sel & (smooth(sel[:, None].astype(float), B.adj, 3)[:, 0] > 0.95)
        q = Piece(name, v, f, np.zeros((len(f), 3, 2)), w, part=part); q.src = used
        return q

    def tailor(self, q, paint, res=512, weight=0.7, rough=0.8, target=None):
        """Unwrap a shell and paint it procedurally in 3D."""
        import xatlas
        if target and len(q.f) > target:
            import fast_simplification
            sv, sf = fast_simplification.simplify(np.asarray(q.v, np.float32), np.asarray(q.f, np.int32), target_count=target)
            _, i = cKDTree(q.v).query(sv); q.v, q.f, q.w = sv.astype(float), sf.astype(np.int64), q.w[i]
        n = vnormals(q.v, q.f)
        vm, idx, uv = xatlas.parametrize(fp(q.v), np.ascontiguousarray(q.f, np.uint32))
        q.fuv = uv[idx].astype(float)
        G, cov = raster(q.v[vm], n[vm], None, uv, idx, res)
        t = Tile(np.zeros((res, res, 3)), rough=rough, weight=weight); t.P = dilate(G[..., :3], cov); t.NN = norm(dilate(G[..., 3:6], cov)); t.cov = cov
        t.h = np.zeros((res, res), np.float32); t.bump = 2.0
        paint(self, t)
        t.nrm = bump_to_n(t.h, t.bump)
        for k in ('alb', 'nrm', 'rough', 'metal', 'ao', 'alpha', 'emit'): setattr(t, k, dilate(getattr(t, k), cov))
        q.tile = t; self.pieces.append(q); return q

    def sculpt(self, name, g, tris_, h=0.004, bone=None, res=384, part='body', weight=0.5, soft=0.03):
        """Add an SDF-sculpted accessory, baked with the creature kernel."""
        p = SC.Part(name, g, h, tris_, bone=bone, soft=soft, bake=dict(ao=0.06, cav=0.003, search=max(h * 4, 0.012)))
        alb, nor, orm, ext = SC.bake_atlas([p], res)
        r = lambda a: resize(a, res, res)
        t = Tile(r(alb), r(nor), r(orm[..., 1]), r(orm[..., 2]), r(orm[..., 0]), emit=r(ext[..., 0]), weight=weight)
        if bone is None or g.bones is not HB:
            w = self.transfer(p.v) if bone is None else p.w
        else: w = p.w
        q = Piece(name, p.v, p.vm[p.idx], p.uv[p.idx], w, t, part=part); q.n = p.n
        self.pieces.append(q); return q

    def transfer(self, v, k=8):
        d, i = cKDTree(self.V).query(v, k=k); ww = 1 / (d + 0.01); ww /= ww.sum(1, keepdims=True)
        return (W0[:NB][i] * ww[..., None]).sum(1)

    # ---------------- output
    def build(self, body_tris=6000, head_tris=None, ao=True):
        body = self.body
        vis = ~self.hidden[T0].all(1)
        body.keep(vis)
        parts = self.split_head(simplify(body, body_tris + (head_tris or 0)))
        pieces = parts + self.pieces
        self.pack(pieces, ao)

    def split_head(self, body):
        """Give the face its own, denser tile."""
        t = body.tile; fm = body.fuv[..., 0].min(1) > 0.635
        if not fm.any() or fm.all(): return [body]
        body.n = vnormals(body.v, body.f)
        hd, rest = body.clone(fm, body.part), body.clone(~fm, body.part)
        ht = copy.copy(t); ht.weight = t.weight * 5; hd.tile = ht
        return [hd, rest]

    def pack(self, pieces, ao=True):
        S = self.size
        # crop tiles to used UVs
        tiles = []
        for q in pieces:
            if q.tile not in tiles: tiles.append(q.tile)
        for t in tiles:
            uv = np.concatenate([q.fuv.reshape(-1, 2) for q in pieces if q.tile is t])
            t.lo = np.clip(uv.min(0) - 0.004, 0, 1); t.hi = np.clip(uv.max(0) + 0.004, 0, 1)
            area = 0
            for q in pieces:
                if q.tile is t: area += 0.5 * np.linalg.norm(np.cross(q.v[q.f[:, 1]] - q.v[q.f[:, 0]], q.v[q.f[:, 2]] - q.v[q.f[:, 0]]), axis=1).sum()
            ext = t.hi - t.lo; t.ext = ext; t.area = area * t.weight
        # shelf pack with a binary-searched scale
        def attempt(k):
            dims = []
            for t in tiles:
                s = math.sqrt(t.area) * k / math.sqrt(t.ext[0] * t.ext[1])
                w, h = [max(16, int(e * s) // 4 * 4) for e in t.ext]
                if w > S or h > S: return False
                dims.append((h, w, t))
            dims.sort(key=lambda d: -d[0] * 10000 - d[1])
            sky = np.zeros(S // 4, int)  # skyline packer
            for h, w, t in dims:
                cw = w // 4; best = None
                for x in range(0, S // 4 - cw + 1, 2):
                    y = sky[x:x + cw].max()
                    if best is None or y < best[0]: best = (y, x)
                y, x = best
                if y + h > S: return False
                sky[x:x + cw] = y + h; t.rect = (x * 4, int(y), w, h)
            return True
        lo, hi = 10, 20000
        for _ in range(18):
            mid = (lo + hi) / 2
            if attempt(mid): lo = mid
            else: hi = mid
        attempt(lo)
        alb = np.zeros((S, S, 3), np.float32); nr = np.zeros((S, S, 3), np.float32); orm = np.zeros((S, S, 3), np.float32); cov = np.zeros((S, S), bool)
        for t in tiles:
            x, y, w, h = t.rect; th, tw = t.alb.shape[:2]
            x0, y0 = int(t.lo[0] * tw), int(t.lo[1] * th); x1, y1 = max(x0 + 2, int(math.ceil(t.hi[0] * tw))), max(y0 + 2, int(math.ceil(t.hi[1] * th)))
            t.lo = np.array([x0 / tw, y0 / th]); t.ext = np.array([(x1 - x0) / tw, (y1 - y0) / th])
            cr = lambda a: resize(a[y0:y1, x0:x1], w, h)
            b = np.where(t.emit > 0.02, 0.5 - 0.5 * np.clip(t.emit, 0, 1), 0.5 + 0.5 * t.metal)
            alb[y:y + h, x:x + w] = cr(t.alb)
            nr[y:y + h, x:x + w] = np.concatenate([cr(t.nrm)[..., :2] * 0.5 + 0.5, cr(t.alpha)[..., None]], -1)
            orm[y:y + h, x:x + w] = cr(np.stack([t.ao, t.rough, b], -1))
            cov[y:y + h, x:x + w] = True
        # occlusion from Blender, baked into the atlas for the always-visible parts
        out = []
        groups = {}
        for q in pieces: groups.setdefault(q.part, []).append(q)
        allv, allf, o = [], [], 0
        for q in pieces:
            if q.part == 'body': allv.append(q.v); allf.append(q.f + o); o += len(q.v)
        allv, allf = np.concatenate(allv), np.concatenate(allf)
        if ao:
            occ = SC.blender('ao', dict(v=allv, f=allf, n=vnormals(allv, allf)), rays=20, dist=0.12)['ao']
        o = 0
        aomap = np.ones((S // 2, S // 2), np.float32); aocov = np.zeros((S // 2, S // 2), bool)
        for part, qs in groups.items():
            V, N, W, UV, I, M = [], [], [], [], [], []; base = 0
            for q in qs:
                vm, idx, uv = q.split(); t = q.tile; x, y, w, h = t.rect
                uv2 = (np.array([x, y]) + (uv - t.lo) / t.ext * [w, h]) / S
                n = q.n if q.n is not None else vnormals(q.v, q.f)
                V.append(q.v[vm]); N.append(n[vm]); W.append(q.w[vm]); UV.append(uv2); I.append(idx + base); M.append(np.full(len(vm), q.mask)); base += len(vm)
                if ao and part == 'body':
                    a = occ[o:o + len(q.v)]; o += len(q.v)
                    g, c = raster(q.v[vm], n[vm], np.repeat(a[vm, None], 4, 1), uv2, idx, S // 2)
                    aomap[c] = g[..., 6][c]; aocov |= c
            p = SC.Part.__new__(SC.Part)
            p.name = part; p.v = np.concatenate(V); p.n = np.concatenate(N); p.w = np.concatenate(W); p.uv = np.concatenate(UV); p.idx = np.concatenate(I)
            p.vm = np.arange(len(p.v)); p.mask = np.concatenate(M); out.append(p)
        if ao:
            aomap = ndimage.gaussian_filter(dilate(aomap, aocov), 1.0)
            orm[..., 0] *= 0.55 + 0.45 * resize(aomap, S, S)
        alb, nr, orm = (dilate(a, cov) for a in (alb, nr, orm))
        im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
        pre = os.path.join(OUT, self.name)
        im(alb).save(pre + '_a.webp', quality=80, method=5); im(nr).save(pre + '_n.webp', quality=78, method=5)
        im(orm).resize((S // 2, S // 2), Image.LANCZOS).save(pre + '_m.webp', quality=80, method=5)
        skel = [(b, HP[b], tuple(float(c) for c in self.J[b])) for b in HB]
        # grip frame: weapon axis (+Y) runs out of the thumb side, edge (+Z) along the knuckles
        grip = {}
        for s, sg in (('L', 1), ('R', -1)):
            yv, zv = np.array([0, 0, 1.]), np.array([sg, 0, 0.]); xv = np.cross(yv, zv)
            grip[s] = [round(float(c), 5) for c in np.stack([xv, yv, zv], 1).T.flatten()]
        extra = dict(human=1, grip=grip, gear=[k for k in groups if k != 'body'], **self.extra)
        SC.pack(pre + '.bin', out, None, skel, extra)
