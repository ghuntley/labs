"""Assembles skinned figures from Rocketbox parts, paints costumes in body space
and adds modelled gear. Adapted from tests/howling-dark/art/figure.py.
Roughness is packed in the blue channel; 0 marks emissive texels. Metal parts are given as 2+roughness."""
import glob, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial import cKDTree
from common import *

REG = {'torso': 0, 'arm': 1, 'hand': 2, 'leg': 3, 'foot': 4, 'head': 5}


def region(b):
    n = BONES[b]
    if n[:2] in ('ua', 'fa'): return 1
    if n.startswith(('hand', 'fing')): return 2
    if n[:2] in ('th', 'sh'): return 3
    if n[:2] in ('ft', 'to'): return 4
    if n in ('head', 'jaw'): return 5
    return 0


REGOF = np.array([region(i) for i in range(NB)])


def hexc(h):
    if not isinstance(h, str): return np.array(h, float)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def load_tex(src, part, kind, size):
    fs = sorted(glob.glob(f'{SRC}/rb/{src}/*_{part}_{kind}*.tga'))
    if not fs: return None
    im = Image.open(fs[0]).convert('RGBA').resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


class Src:
    cache = {}

    def __new__(cls, name):
        if name in cls.cache: return cls.cache[name]
        s = super().__new__(cls); cls.cache[name] = s
        d = np.load(f'{SRC}/dump/{name}.npz'); s.name = name
        s.J, _ = rb_joints(d)
        # children's bodies are dressed at adult size and brought back down on export
        s.grow = 1.22 if '_Child_' in name else 1.0
        s.J = {k: v * s.grow for k, v in s.J.items()}
        mp = np.array([rb_map(str(b)) for b in d['bones']])
        W = np.zeros((len(d['V']), NB))
        for k in range(4): np.add.at(W, (np.arange(len(W)), mp[d['WI'][:, k]]), d['WW'][:, k])
        W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)
        s.V, s.N, s.UV, s.W = d['V'] * s.grow, d['N'], d['UV'][:, :2], W
        s.parts = {str(m).split('_', 1)[1].replace('A_', ''): d['T'][d['M'] == i] for i, m in enumerate(d['mats'])}
        return s


class Part:
    def __init__(self, kind, V, N, UV, W, T, tex, nrm, rough=0.75):
        self.kind, self.V, self.N, self.UV, self.W, self.T = kind, V.copy(), N.copy(), UV.copy(), W.copy(), T.copy()
        self.tex, self.nrm = tex, nrm
        self.rough = np.full(tex.shape[:2], rough, np.float32)
        self.V0 = V.copy()
        self._g = None

    @classmethod
    def of(cls, s, kind, size):
        T = s.parts[kind]; u, inv = np.unique(T, return_inverse=True)
        tex = load_tex(s.name, kind, 'color', size)
        nrm = load_tex(s.name, kind, 'normal', size)
        if kind != 'opacity': tex[..., 3] = 1
        nrm = nrm[..., :3].copy() if nrm is not None else np.tile(np.float32([.5, .5, 1]), (size, size, 1))
        return cls(kind, s.V[u], s.N[u], s.UV[u], s.W[u], inv.reshape(-1, 3), tex, nrm, 0.5 if kind == 'head' else 0.8)

    def g(self):
        """Per-texel body position, normal and region."""
        if self._g is not None: return self._g
        S = self.tex.shape[0]
        P = np.zeros((S, S, 3), np.float32); N = np.zeros((S, S, 3), np.float32); R = np.full((S, S), -1, np.int8)
        uv = np.stack([self.UV[:, 0] * S, (1 - self.UV[:, 1]) * S], 1)
        reg = REGOF[self.W.argmax(1)]
        for t in self.T:
            a, b, c = uv[t]
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0)
            x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, S - 1)
            if x1 < x0 or y1 < y0: continue
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9: continue
            ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
            w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
            w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
            w2 = 1 - w0 - w1
            m = (w0 > -0.08) & (w1 > -0.08) & (w2 > -0.08)
            if not m.any(): continue
            w = np.stack([w0[m], w1[m], w2[m]], 1)
            yy, xx = (ys[m]).astype(int), (xs[m]).astype(int)
            P[yy, xx] = w @ self.V0[t]; N[yy, xx] = w @ self.N[t]; R[yy, xx] = reg[t[0]]
        # bleed into gutters
        from scipy.ndimage import distance_transform_edt
        dist, (iy, ix) = distance_transform_edt(R < 0, return_indices=True)
        ok = dist < 12
        P, N, R = P[iy, ix], N[iy, ix], np.where(ok, R[iy, ix], -1)
        self._g = (P, N, R)
        return self._g


def lum(c): return c[..., 0] * .3 + c[..., 1] * .59 + c[..., 2] * .11


def noise(P, f=10, seed=0):
    """Cheap 3D value-ish noise."""
    x, y, z = P[..., 0] * f + seed, P[..., 1] * f + seed * 1.7, P[..., 2] * f - seed
    return (np.sin(x * 1.3 + np.sin(y * 1.7)) * np.sin(y * 1.1 + np.sin(z * 1.9)) + np.sin(z * 2.3 + x * 1.7 + np.sin(y * 2.9)) * .5) / 1.5


FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def text_mask(txt, w=512, h=128, font=FONT):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    lines = txt.split('\n'); size = int(h / len(lines) * 0.9)
    f = ImageFont.truetype(font, size)
    while max(d.textlength(l, font=f) for l in lines) > w * 0.96: size -= 2; f = ImageFont.truetype(font, size)
    for i, l in enumerate(lines):
        d.text((w / 2, h * (i + .5) / len(lines)), l, fill=255, font=f, anchor='mm')
    return np.asarray(im).astype(np.float32) / 255


def decal(mask, P, cx, cy, w, h, back=False):
    u = (P[..., 0] - cx) / w + .5; v = .5 - (P[..., 1] - cy) / h
    if back: u = 1 - u
    H, W = mask.shape
    return cv2.remap(mask, (u * W).astype(np.float32), (v * H).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


# ---------------------------------------------------------------- gear geometry
class Gear:
    """Extra modelled parts. Each gets a swatch in the atlas."""
    def __init__(self):
        self.items = []

    def add(self, V, T, UV, color, bone='head', rough=0.5, tex=None, W=None, N=None, alpha=False):
        V = np.asarray(V, float); T = np.asarray(T, int); UV = np.asarray(UV, float)
        if N is None: N = vnormals(V, T)
        if W is None and bone is None: W = np.zeros((len(V), NB))
        if W is None:
            W = np.zeros((len(V), NB))
            if isinstance(bone, str): W[:, BI[bone]] = 1
            else:
                for b, w in bone.items(): W[:, BI[b]] = w
        self.items.append(dict(V=V, N=N, UV=UV, W=W, T=T, color=hexc(color), rough=rough, tex=tex, alpha=alpha))
        return self.items[-1]


def vnormals(V, T):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return norm(N)


def grid(G, closed=False, flip=False):
    """G[r,c,3] -> V,T,UV"""
    G = np.asarray(G, float)
    if closed: G = np.concatenate([G, G[:, :1]], 1)
    r, c = G.shape[:2]
    i = np.arange(r * c).reshape(r, c)
    a, b, cc, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    T = np.concatenate([np.stack([a, b, cc], 1), np.stack([a, cc, d], 1)])
    if flip: T = T[:, ::-1]
    v, u = np.mgrid[0:r, 0:c]
    return G.reshape(-1, 3), T, np.stack([u.ravel() / (c - 1), v.ravel() / (r - 1)], 1)


def outward(V, T, center):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    mid = V[T].mean(1) - center
    return T[:, ::-1] if (fn * mid).sum() < 0 else T


def tube(path, rad, n=8, flat=1.0, up=(0, 0, 1), cap=True):
    path = np.asarray(path, float); rad = np.broadcast_to(np.asarray(rad, float), (len(path),))
    d = norm(np.gradient(path, axis=0))
    G = []
    for p, t, r in zip(path, d, rad):
        u = np.cross(t, up)
        if np.linalg.norm(u) < 1e-3: u = np.cross(t, (1, 0, 0))
        u = norm(u); v = np.cross(t, u)
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        G.append(p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v * flat) * r)
    G = np.array(G)
    if cap: G = np.concatenate([np.repeat(path[:1, None], n, 1), G, np.repeat(path[-1:, None], n, 1)])
    V, T, UV = grid(G, True)
    # orient outward per face
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    k = cKDTree(path).query(V[T].mean(1))[1]
    if (fn * (V[T].mean(1) - path[k])).sum() < 0: T = T[:, ::-1]
    return V, T, UV


def rbox(c, s, r=0.01, n=3, R=None):
    """Rounded box."""
    s = np.array(s) / 2; r = min(r, s.min() * .99)
    Vs, Ts, Us, Ns = [], [], [], []; o = 0
    for ax in range(3):
        for sg in (1, -1):
            a1, a2 = (ax + 1) % 3, (ax + 2) % 3
            def ticks(h):
                t = np.linspace(0, 1, n + 1); e = (h - r) + r * np.tan(t * np.pi / 4)
                return np.concatenate([-e[::-1], e])
            t1, t2 = np.meshgrid(ticks(s[a1]), ticks(s[a2]))
            G = np.zeros(t1.shape + (3,)); G[..., ax] = sg * s[ax]; G[..., a1] = t1; G[..., a2] = t2
            V, T, UV = grid(G, flip=sg < 0)
            core = np.clip(V, -(s - r), s - r); N = norm(V - core); V = core + N * r
            Vs.append(V); Ns.append(N); Ts.append(T + o); Us.append(UV); o += len(V)
    V, N, T, UV = map(np.concatenate, (Vs, Ns, Ts, Us))
    if R is not None: V = V @ R.T; N = N @ R.T
    return V + c, T, UV, N


def blob(c, s, n=12, m=8):
    th = np.linspace(0.001, np.pi - 0.001, m); ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
    G = np.array([[[np.sin(t) * np.cos(p), np.cos(t), np.sin(t) * np.sin(p)] for p in ph] for t in th]) * s + c
    V, T, UV = grid(G, True)
    return V, outward(V, T, np.array(c)), UV


def strands(col, seed=1, S=128, var=0.5):
    rng = np.random.default_rng(seed)
    x = rng.random(S); x = cv2.GaussianBlur(x[None].astype(np.float32), (0, 0), 1.0)[0]
    x = (x - x.mean()) / (x.std() + 1e-6)
    y = np.linspace(0, 1, S)[:, None]
    t = 1 + var * 0.35 * x[None] + 0.15 * np.sin(y * 9 + x[None])
    return np.clip(hexc(col)[None, None] * t[..., None], 0, 1).astype(np.float32)


def cloth(col, seed=2, S=128, var=0.12):
    rng = np.random.default_rng(seed)
    n = cv2.GaussianBlur(rng.standard_normal((S, S)).astype(np.float32), (0, 0), 6); n /= n.std() + 1e-6
    f = cv2.GaussianBlur(rng.standard_normal((S, S)).astype(np.float32), (0, 0), 1); f /= f.std() + 1e-6
    return np.clip(hexc(col)[None, None] * (1 + var * n + var * .4 * f)[..., None], 0, 1).astype(np.float32)


# ---------------------------------------------------------------- figure
class Fig:
    def __init__(self, body, head=None, size=1024, keep=(), female=False, scale=1.0, facefirst=False):
        self.b = Src(body); self.h = Src(head or body); self.size = size; self.female = female; self.scale = scale
        self.J = dict(self.b.J)
        # facefirst gives the head the larger square of the atlas
        self.facefirst = facefirst; small = size * 3 // 4
        self.body = Part.of(self.b, 'body', small if facefirst else size)
        self.head = Part.of(self.h, 'head', size if facefirst else small)
        self.hair = Part.of(self.h, 'opacity', size // 2) if 'opacity' in self.h.parts else None
        self.extra = [Part.of(self.b, k, size // 2) for k in keep]
        self.gear = Gear()
        self.k = self.J['hips'][1] / 0.895  # body scale relative to the male rig
        self.skin0 = self.skin_tone()
        if head and head != body: self.match_skin()

    # ---- masks
    def skin_tone(self):
        P, N, R = self.head.g(); e = self.J['eyeL']
        m = (np.abs(P[..., 1] - (e[1] - .035 * self.k)) < .012) & (np.abs(np.abs(P[..., 0]) - .04 * self.k) < .012) & (N[..., 2] > .3)
        return np.median(self.head.tex[m][:, :3], 0)

    def skinmask(self, part=None):
        part = part or self.body; P, N, R = part.g(); c = part.tex[..., :3]
        hand = R == 2
        ref = np.median(c[hand], 0) if hand.any() else self.skin0
        ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = ref / (ref.sum() + 1e-3)
        d = np.abs(ch - rc).sum(-1)
        m = (d < 0.09) & (lum(c) > lum(ref) * .45) & (lum(c) < lum(ref) * 1.6)
        return cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)

    def match_skin(self):
        P, N, R = self.body.g(); c = self.body.tex[..., :3]
        ref = np.median(c[R == 2], 0)
        m = self.skinmask()[..., None]
        gain = (self.skin0 * 0.95) / np.maximum(ref, .05)
        self.body.tex[..., :3] = np.clip(c * (1 - m) + c * gain * m, 0, 1)

    def coords(self, part=None):
        """Body-space coordinates in male-rig metres, plus limb parameters."""
        part = part or self.body
        if hasattr(part, 'C'): return part.C
        P, N, R = part.g(); J = self.J; k = self.k
        Q = P.copy(); Q[..., 0] = np.abs(Q[..., 0])
        ua, fa, h = J['uaL'], J['faL'], J['handL']
        def along(a, b):
            d = b - a; L = np.linalg.norm(d); t = ((Q - a) @ d) / L ** 2
            return t, np.linalg.norm(Q - (a + np.clip(t, 0, 1)[..., None] * d), axis=-1)
        t1, d1 = along(ua, fa); t2, d2 = along(fa, h)
        arm = np.where(d1 < d2, np.clip(t1, -0.3, 1) * .5, .5 + np.clip(t2, 0, 1.6) * .5)
        y = P[..., 1] / J['hips'][1] * 0.895
        body = (R == 0) | (R == 5) | (R == 3)
        C = dict(P=P, N=N, R=R, x=P[..., 0] / k, ax=np.abs(P[..., 0]) / k, y=y, z=(P[..., 2] - J['hips'][2]) / k, arm=arm,
                 front=N[..., 2] > 0, torso=body & (y > .93), arms=R == 1, hands=R == 2, legs=body & (y <= .93), feet=R == 4, body=body)
        part.C = C
        return C

    # ---- painting
    def dye(self, mask, col, contrast=1.0, detail=0.02, rough=None, flat=0.0, part=None, keep=0.0):
        """Recolour masked texels, keeping the folds of the original."""
        part = part or self.body; c = part.tex[..., :3]
        m = np.asarray(mask, np.float32)
        if m.dtype == bool or m.max() > 0: pass
        sel = m > .5
        if not sel.any(): return
        L = lum(c); med = np.median(L[sel]) + 1e-3
        if flat > 0:  # suppress prints: use only local high-pass
            bl = cv2.GaussianBlur(L, (0, 0), part.tex.shape[0] / 40)
            rel = L / med; hp = np.clip(L / (bl + 1e-3), .6, 1.5)
            rel = rel * (1 - flat) + hp * flat
        else: rel = L / med
        rel = np.clip(1 + (rel - 1) * contrast, .35, 1.8)
        col = hexc(col) if isinstance(col, str) or np.ndim(col) == 1 else col
        out = col * rel[..., None] + (rel[..., None] - 1) * detail * 3
        out = out * (1 - keep) + c * keep
        mm = cv2.GaussianBlur(m, (0, 0), .8)[..., None]
        part.tex[..., :3] = np.clip(c * (1 - mm) + out * mm, 0, 1)
        if rough is not None: part.rough = np.where(mm[..., 0] > .5, rough, part.rough).astype(np.float32)

    def paint(self, mask, col, part=None, shade=0.5, rough=None):
        part = part or self.body; c = part.tex[..., :3]; m = np.asarray(mask, np.float32)[..., None]
        L = lum(c); bl = cv2.GaussianBlur(L, (0, 0), 8)
        rel = np.clip(1 + (L / (bl + .02) - 1) * shade, .6, 1.4)[..., None]
        col = hexc(col) if isinstance(col, str) else np.asarray(col)
        part.tex[..., :3] = np.clip(c * (1 - m) + col * rel * m, 0, 1)
        if rough is not None: part.rough = np.where(m[..., 0] > .5, rough, part.rough).astype(np.float32)

    def grime(self, amt=0.4, col='#4a3d2c', part=None):
        if part is None:
            import tailor; return tailor.soil(self, amt, col)
        P, N, R = part.g()
        n = noise(P, 9) * .6 + noise(P, 31, 3) * .4
        m = np.clip((n + .1) * 1.5, 0, 1) * amt + ss(.5, 0, P[..., 1]) * amt
        self.paint(np.clip(m, 0, .8), col, part)

    def flatten_normals(self, mask, amt):
        m = np.asarray(mask, np.float32)[..., None] * amt
        self.body.nrm = self.body.nrm * (1 - m) + np.float32([.5, .5, 1]) * m

    def bump(self, h, amt=2.0, part=None):
        part = part or self.body
        h = cv2.GaussianBlur(np.asarray(h, np.float32), (0, 0), 1.2)
        gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)
        if part is self.body:  # no ridges along the seams of the layout
            s = self.seams(); gx = gx * s; gy = gy * s
        n = part.nrm * 2 - 1; n[..., 0] -= gx * amt; n[..., 1] += gy * amt
        part.nrm = norm(n) * .5 + .5

    def seams(self):
        if getattr(self, '_seams', None) is None:
            P = self.body.g()[0]; S = P.shape[0]
            j = np.zeros((S, S), np.float32)
            j[:, 1:] = np.linalg.norm(P[:, 1:] - P[:, :-1], axis=-1); j[1:] = np.maximum(j[1:], np.linalg.norm(P[1:] - P[:-1], axis=-1))
            m = cv2.dilate((j > 12 / S).astype(np.uint8), np.ones((5, 5), np.uint8))
            self._seams = 1 - cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)
        return self._seams

    def suit(self, col, rough=0.7, gloves=None, shoes='#151515', contrast=.8, flat=.7, cover_neck=True):
        """One-piece garment over the whole body."""
        C = self.coords(); sk = self.skinmask()
        cloth_m = (C['torso'] | C['arms'] | C['legs'])
        self.dye(cloth_m, col, contrast, rough=rough, flat=flat)
        if sk[cloth_m].mean() > .02: self.flatten_normals(sk * cloth_m, .8)
        if gloves: self.dye(C['hands'], gloves, .8, rough=.55, flat=.5)
        if shoes: self.dye(C['feet'], shoes, .8, rough=.5, flat=.5)
        if cover_neck: self.collar(col, rough)
        return C

    def collar(self, col, rough=.7, top=None):
        P, N, R = self.head.g(); k = self.k
        top = top if top is not None else self.J['jaw'][1] - .075 * k
        # higher at the back of the neck
        lim = top + np.clip(-(P[..., 2] - self.J['head'][2]), 0, .1) * .6
        m = ((P[..., 1] < lim) | ((R == 0) & (P[..., 1] < lim + .03 * k))) & (R >= 0)
        uvv = np.linspace(1, 0, P.shape[0])[:, None] * np.ones(P.shape[1])
        m &= uvv > .22
        self.dye(m, col, .5, rough=rough, flat=.6, part=self.head)

    def haircol(self, col, amt=1.0, thresh=None, scalp=False):
        P, N, R = self.head.g(); c = self.head.tex[..., :3]; k = self.k
        e = self.J['eyeL']; hz = self.J['head'][2]
        ch = c / (c.sum(-1, keepdims=True) + 1e-3); rc = self.skin0 / self.skin0.sum()
        d = np.abs(ch - rc).sum(-1)
        S = c.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
        zone = (P[..., 1] > e[1] + .045 * k) | ((P[..., 2] < hz + .0) & (P[..., 1] > e[1] - .12 * k)) | ((np.abs(P[..., 0]) > .06 * k) & (P[..., 1] > e[1] + .01) & (P[..., 2] < e[2] - .02))
        zone |= (vv > .62) & (uu > .38) & (P[..., 1] > e[1] - .3)
        notskin = (d > .06) | (lum(c) < lum(self.skin0) * .55) | (lum(c) > lum(self.skin0) * 1.35)
        m = (zone & notskin & (R >= 0)) | ((vv > .66) & (uu > .4) & (R >= 0))
        # some heads carry the upper chest in that corner of the texture
        chest = (P[..., 1] < e[1] - .13 * k) & (P[..., 2] > hz) & (np.abs(P[..., 0]) < .1 * k) & (d < .12) & (lum(c) > lum(self.skin0) * .5)
        m &= ~(cv2.dilate(chest.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0)
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(np.float32)
        if scalp:  # hair too close to skin in colour: go by position and by how grey it is
            Q = (P - (self.J['eyeL'] + self.J['eyeR']) / 2) / k
            sat = (c[..., 0] - c[..., 2]) / (lum(c) + .05); s0 = (self.skin0[0] - self.skin0[2]) / lum(self.skin0)
            grey = ss(s0 * .85, s0 * .6, sat)
            line = .085 - ss(-.025, -.075, Q[..., 2]) * .095 - ss(-.1, -.15, Q[..., 2]) * .09
            geo = ss(line - .01, line + .015, Q[..., 1])
            ear = (np.abs(Q[..., 0]) > .06) & (np.abs(Q[..., 1] + .02) < .035) & (np.abs(Q[..., 2] + .09) < .022)
            m = np.clip(geo * 1.0 + grey * ss(line - .03, line - .005, Q[..., 1]) * ss(-.01, -.03, Q[..., 2]), 0, 1) * ~ear * (vv < .6) * (R >= 0)
            m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), S / 300)
        self.dye(m * amt if amt >= 1 else m, col, .6 if scalp else 1.0, part=self.head, keep=1 - amt, rough=.6, flat=.7 if scalp else 0)
        if self.hair is not None:
            t = self.hair.tex; L = lum(t[..., :3]); med = np.median(L[t[..., 3] > .5]) + 1e-3
            t[..., :3] = np.clip(t[..., :3] * (1 - amt) + hexc(col) * np.clip(L / med, .4, 2)[..., None] * amt, 0, 1)

    def face(self):
        P, N, R = self.head.g(); k = self.k
        S = P.shape[0]; vv = np.mgrid[0:S, 0:S][0] / S
        o = (self.J['eyeL'] + self.J['eyeR']) / 2
        Q = (P - o) / k
        return dict(x=Q[..., 0], ax=np.abs(Q[..., 0]), y=Q[..., 1], z=Q[..., 2], front=(N[..., 2] > .1) & (vv < .75), Q=Q, ok=(vv < .75) & (R >= 0),
                    lip=(self.J['lip'][1] - o[1]) / k, nose=(self.J['nose'][1] - o[1]) / k)

    def mustache(self, col='#15110e', droop=0.0, curl=0.0, thick=.008, width=.03, amt=.92):
        F = self.face(); y0 = F['lip'] + .012
        t = np.clip(F['ax'] / width, 0, 1.5)
        cy = y0 - t * .006 + curl * ss(.6, 1.2, t) * .02
        m = ss(thick, thick * .5, np.abs(F['y'] - cy)) * ss(width * 1.25, width, F['ax'])
        if droop:
            m = np.maximum(m, ss(.006, .003, np.abs(F['ax'] - width * .95 - np.clip(y0 - F['y'], 0, 1) * .08)) * (F['y'] < y0) * ss(y0 - droop, y0 - droop + .02, F['y']))
        m = m * F['front'] * (.75 + .25 * noise(F['Q'], 900))
        self.paint(np.clip(m, 0, 1) * amt, col, self.head, .2)

    def beard(self, col='#15110e', amt=.85, chin=None):
        F = self.face()
        line = F['lip'] + .02 + ss(.02, .07, F['ax']) * .04
        m = ss(line + .014, line - .018, F['y']) * ss(F['lip'] - .075, F['lip'] - .05, F['y']) * ss(-.1, -.075, F['z']) * F['ok']
        if chin: m = m * ss(chin * 1.3, chin * .6, F['ax']) * ss(F['lip'] - .014, F['lip'] - .024, F['y'])
        lips = ss(1.3, .9, np.hypot(F['ax'] / .025, (F['y'] - F['lip'] + .005) / .009))
        import tailor
        st = np.random.default_rng(4).random(m.shape).astype(np.float32); st = cv2.GaussianBlur(st, (0, 0), max(.6, m.shape[0] / 900)); st = (st - st.mean()) / (st.std() + 1e-6)
        m = m * (1 - lips) * np.clip(.7 + .1 * st + .08 * tailor.fbm3(F['Q'], 80, 3), 0, 1)
        self.paint(np.clip(m, 0, 1) * amt, col, self.head, .3)

    def tattoo(self, txt, col='#1c2230', w=.075, h=.022, y=.045):
        F = self.face()
        m = decal(text_mask(txt, 512, int(512 * h / w)), F['Q'], 0, y, w, h) * F['front']
        self.paint(m * .85, col, self.head, .2)

    def label(self, txt, col, cx, cy, w, h, back=True):
        C = self.coords(); Q = np.stack([C['x'], C['y'], C['z']], -1)
        m = decal(text_mask(txt, 512, int(512 * h / w)), Q, cx, cy, w, h, back) * ((C['N'][..., 2] < -.3) if back else (C['N'][..., 2] > .3)) * C['torso']
        self.paint(m, col)

    # ---- shaping
    def inflate(self, amt, where=None, part=None):
        """Push vertices out along welded normals. where(V, reg) -> weight."""
        part = part or self.body
        key = np.round(part.V0 * 2000).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
        Nw = np.zeros((inv.max() + 1, 3)); np.add.at(Nw, inv, part.N); Nw = norm(Nw)[inv]
        reg = REGOF[part.W.argmax(1)]
        w = np.ones(len(reg)) if where is None else where(part.V0, reg)
        part.V = part.V + Nw * (w * amt)[:, None]

    def bulk(self, torso=1.0, belly=0.0, limbs=1.0):
        k = self.k
        for part in [self.body] + self.extra:
            V = part.V; reg = REGOF[part.W.argmax(1)]
            tw = part.W[:, [BI[b] for b in ('hips', 'spine', 'chest', 'upper', 'clavL', 'clavR')]].sum(1)
            s = 1 + (torso - 1) * tw
            V[:, 0] *= s; V[:, 2] = (V[:, 2]) * s
            if belly:
                g = np.exp(-((V[:, 1] / k - 1.08) / .16) ** 2) * ss(-.05, .12, V[:, 2]) * tw
                V[:, 2] += belly * g; V[:, 0] *= 1 + belly * 1.5 * g
        if limbs != 1: self.inflate((limbs - 1) * .06, lambda V, r: ((r == 1) | (r == 3)).astype(float))

    # ---- gear
    def skin_to(self, V, parts=None, n=6):
        parts = parts or [self.body]
        PV = np.concatenate([p.V for p in parts]); PW = np.concatenate([p.W for p in parts])
        d, i = cKDTree(PV).query(V, n); w = 1 / (d + .01); w /= w.sum(1, keepdims=True)
        return (PW[i] * w[..., None]).sum(1)

    def head_ring(self, y, n=24, grow=0.0, a0=-np.pi, a1=np.pi, band=.015):
        """Outline of the head at height y."""
        V = self.head.V; c = np.array([0, y, self.J['head'][2] + .03 * self.k])
        sel = V[np.abs(V[:, 1] - y) < band * self.k]
        ang = np.arctan2(sel[:, 0] - c[0], sel[:, 2] - c[2]); r = np.hypot(sel[:, 0] - c[0], sel[:, 2] - c[2])
        out = []
        for a in np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.28):
            d = np.abs((ang - a + np.pi) % (2 * np.pi) - np.pi)
            rr = r[d < .3].max() if (d < .3).any() else r.mean()
            out.append(rr)
        out = np.array(out); out = (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4 if a1 - a0 > 6.28 else np.convolve(np.pad(out, 1, mode='edge'), [.25, .5, .25], 'valid')
        A = np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.28)
        return np.stack([c[0] + np.sin(A) * (out + grow), np.full(n, y), c[2] + np.cos(A) * (out + grow)], 1)

    def goggles(self, col='#20242c', dy=0.0, h=.045, span=1.5, thick=.018, strap='#111111', rough=.12, slit=None):
        k = self.k; y = self.J['eyeL'][1] + dy
        c = np.array([0, y, self.J['head'][2] + .03 * k])
        V = self.head.V; sel = V[np.abs(V[:, 1] - y) < .03 * k]
        hw = min(np.abs(sel[:, 0]).max(), .082 * k) + .004; fz = sel[:, 2].max() - c[2] + .004; bz = c[2] - sel[:, 2].min() + .004
        fz = min(fz, .125 * k)
        def ell(a, g=0): return np.stack([np.sin(a) * (hw + g), np.full(len(a), y), c[2] + np.cos(a) * (np.where(np.cos(a) > 0, fz, bz) + g)], 1)
        base = ell(np.linspace(-span, span, 24))
        d = norm((base - c) * [1, 0, 1])
        prof = [(-.5, -.006), (-.5, .6), (-.35, .95), (0, 1.05), (.35, .95), (.5, .6), (.5, -.006)]
        taper = 1 - .45 * ss(.6, 1, np.abs(np.linspace(-1, 1, len(base))))
        G = [base + d * (o * thick if o > 0 else o) + [0, 1, 0] * np.array(v * h * taper)[:, None] for v, o in prof]
        V, T, UV = grid(G); T = outward(V, T, c)
        tex = None
        if slit:
            tex = np.tile(hexc(col), (64, 64, 1)).astype(np.float32); tex[28:36, 8:56] = hexc(slit)
        self.gear.add(V, T, UV, col, 'head', rough, tex)
        if strap:
            ring = ell(np.linspace(0, 2 * np.pi, 24, endpoint=False), .002)
            G = [ring + [0, -.012, 0], ring + [0, .012, 0]]
            V, T, UV = grid(G, True); self.gear.add(V, outward(V, T, c), UV, strap, 'head', .6)

    def glasses(self, col='#0c0c0e'):
        k = self.k
        for s in 'LR':
            e = self.J['eye' + s] + [0, 0, .028 * k]
            V, T, UV, N = rbox(e, (.05 * k, .034 * k, .008), .004)
            self.gear.add(V, T, UV, col, 'head', .1, N=N)
            sg = 1 if s == 'L' else -1
            V, T, UV = tube([e + [sg * .025 * k, .008, 0], e + [sg * .045 * k, .01, -.05 * k], e + [sg * .045 * k, .005, -.12 * k]], .003, 4)
            self.gear.add(V, T, UV, col, 'head', .3)
        e = (self.J['eyeL'] + self.J['eyeR']) / 2 + [0, .006, .03 * k]
        V, T, UV = tube([e - [.01, 0, 0], e + [.01, 0, 0]], .003, 4); self.gear.add(V, T, UV, col, 'head', .3)

    def antenna(self):
        k = self.k; b = self.J['head'] + np.array([.07, .06, -.04]) * k
        V, T, UV = blob(b, np.array([.015, .02, .02]), 8, 6); self.gear.add(V, T, UV, '#8a8f96', 'head', .3)
        V, T, UV = tube([b, b + [.01, .08, -.01], b + [.02, .2, -.02]], [.009, .008, .006], 8); self.gear.add(V, T, UV, '#101010', 'head', .5)

    def mane(self, col='#0d0c0c', length=.55, width=.2, n=26, seed=3, part_front=True, thick=.03):
        """Long hair falling from the crown down the back."""
        rng = np.random.default_rng(seed); k = self.k
        top = self.head.V[:, 1].max(); e = self.J['eyeL'][1]
        c = np.array([0, e, self.J['head'][2] + .02])
        tex = strands(col, seed)
        bodyV = self.body.V
        for i in range(n):
            a = np.pi * (.5 + 1.0 * i / (n - 1)) + rng.normal(0, .03)
            d = np.array([np.sin(a), 0, np.cos(a)])
            L = length * rng.uniform(.85, 1.05) * (1 - .3 * max(0, d[2] + .2))
            path = [c + d * .03 + [0, top - e - .02, 0]]
            for yy, rr in ((.06, .075), (.0, .1), (-.08, .11)):
                path.append(c + d * rr * k + [0, yy, 0])
            sh = self.J['uaL'][1]
            side = abs(d[0])
            for t in np.linspace(.1, 1, 6):
                y = e - .08 - t * (L - .08)
                spread = width * (.5 + .4 * min(1, t * 3))
                x = d[0] * max(.1, spread * (1 - .35 * t))
                near = bodyV[(np.abs(bodyV[:, 1] - y) < .04) & (np.abs(bodyV[:, 0] - x) < .05)]
                back = near[:, 2].min() if len(near) else -.12
                z = min(back - .015 - rng.uniform(0, .012), c[2] - .06) if y < sh + .12 else c[2] + min(d[2], -.3) * .12
                z = min(z, path[-1][2] + .01) if t > .3 else z
                path.append(np.array([x + rng.normal(0, .004), y, z]))
            path = np.array(path)
            for _ in range(2): path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
            r = np.linspace(thick, thick * 1.3, len(path)); r[0] *= .5; r[-1] *= .3; r[-2] *= .8
            V, T, UV = tube(path, r, 6, .45, up=(0, 0, 1))
            w = ss(e - .02, sh - .05, V[:, 1])
            W = np.zeros((len(V), NB)); W[:, BI['head']] = 1 - w; W[:, BI['upper']] = w
            self.gear.add(V, T, UV, col, rough=.45, tex=tex, W=W)

    def locks(self, col='#1a181c', length=.3, n=44, seed=4, span=2.0, clear=.0):
        """Shoulder-length hair in overlapping cut-out locks, from the crown down over the nape."""
        rng = np.random.default_rng(seed); k = self.k; S = 256
        # four locks side by side in one texture, roots at the top
        tex = np.zeros((S, S, 4), np.float32); base = hexc(col)
        yy = np.linspace(0, 1, S)[:, None]
        for q in range(4):
            w = S // 4; x = np.linspace(-1, 1, w)[None]
            fine = cv2.GaussianBlur(rng.standard_normal((1, w * 2)).astype(np.float32), (0, 0), .8)[0, :w]
            clump = cv2.GaussianBlur(rng.standard_normal((1, w * 2)).astype(np.float32), (0, 0), 5)[0, w // 2:w // 2 + w]
            fine /= fine.std() + 1e-6; clump /= clump.std() + 1e-6
            end = np.clip(.97 - .3 * np.abs(x) ** 1.5 + .12 * clump[None] + .08 * fine[None], .5, .99)
            edge = .92 - .25 * yy ** 2 + .06 * fine[None]
            a = ((yy < end) & (np.abs(x) < edge)).astype(np.float32)
            sheen = np.exp(-((yy - .3 - .05 * clump[None]) / .12) ** 2)
            t = (1 + .3 * fine[None] + .22 * clump[None]) * (.7 + .7 * sheen) * (1 - .4 * np.abs(x) ** 2) * (1 - .3 * yy)
            tex[:, q * w:(q + 1) * w, :3] = np.clip(base * t[..., None], 0, 1); tex[:, q * w:(q + 1) * w, 3] = a
        V0 = self.head.V; top = V0[:, 1].max(); e = self.J['eyeL'][1]
        c = np.array([0, e + .01 * k, self.J['head'][2] + .005])
        rel = V0 - c; dist = np.linalg.norm(rel, axis=1); dirs = rel / dist[:, None]
        B = self.body.V; sh = self.J['neck'][1]
        def back(x, y):
            s = B[(np.abs(B[:, 1] - y) < .04) & (np.abs(B[:, 0] - x) < .04)]
            return s[:, 2].min() if len(s) else -.1
        for i in range(n):
            layer = i % 3
            u = (i // 3 + rng.uniform(0, 1)) / (n / 3) * 2 - 1
            a = np.pi + u * span
            d = np.array([np.sin(a), 0, np.cos(a)]); side = np.array([np.cos(a), 0, -np.sin(a)])
            grow = (.003 + .005 * layer) * k
            path = []
            for el in np.linspace(1.35, -.15, 6):
                r3 = np.array([d[0] * np.cos(el), np.sin(el), d[2] * np.cos(el)])
                m = dirs @ r3 > .97
                rr = dist[m].max() if m.any() else .1 * k
                path.append(c + r3 * (rr + grow * (1 if el < 1.2 else .3)))
            L = length * k * rng.uniform(.8, 1.1) * (1 - .3 * abs(u) ** 2)
            p0 = path[-1]; zmin = p0[2]; ph = rng.uniform(0, 6)
            for t in np.linspace(.1, 1, 10):
                y = p0[1] - t * L
                x = p0[0] * (1 - .12 * t) + .008 * np.sin(t * 7 + ph) * t
                z = p0[2] + (.03 * (1 - abs(u)) - .07 * abs(u)) * k * min(1, t * 2)
                if y < sh + .08 * k: z = min(z, back(x, y) - .008 - clear - grow * 1.2)
                z = z - .006 * np.sin(t * 6 + ph) * t
                path.append(np.array([x, y, z]))
            path = np.array(path)
            for _ in range(3): path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
            tang = norm(np.gradient(path, axis=0))
            out = norm(np.cross(side, tang))
            if (out * (path - c - [0, -.2, 0])).sum() < 0: out = -out
            ts = np.linspace(0, 1, len(path)); wd = (.024 + .012 * rng.random()) * k * (.45 + .55 * np.minimum(1, ts * 3)) * (1 - .3 * ts ** 2)
            G = np.array([[p - side * w + o * -.008, p + o * .008, p + side * w + o * -.008] for p, w, o in zip(path, wd, out)])
            V, T, UV = grid(G)
            N = norm(np.repeat(out, 3, 0) + np.tile(np.array([-.5, 0, .5]), len(path))[:, None] * side)
            fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
            if (fn * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
            q = rng.integers(4); UV = np.stack([(q + .03 + UV[:, 0] * .94) / 4, UV[:, 1]], 1)
            w = ss(e - .04, sh - .06, V[:, 1]); W = np.zeros((len(V), NB)); W[:, BI['head']] = 1 - w; W[:, BI['upper']] = w
            self.gear.add(V, T, UV, col, rough=.7, tex=tex, W=W, N=N, alpha=True)
            self.gear.add(V - N * .002, T[:, ::-1], UV, col, rough=.7, tex=tex, W=W, N=N, alpha=True)

    def spikes(self, col='#ff7a1a', n=40, L=.16, r=.022, seed=5, afro=False):
        rng = np.random.default_rng(seed); k = self.k
        e = self.J['eyeL'][1]; c = np.array([0, e + .03, self.J['head'][2] + .02])
        tex = strands(col, seed, var=.8)
        for i in range(n):
            t = (i + .5) / n; ph = i * 2.4; yy = 1 - t * 1.15
            rr = np.sqrt(max(0, 1 - yy * yy)); d = np.array([np.cos(ph) * rr, yy, np.sin(ph) * rr])
            if d[2] > .4 and d[1] < .55: continue
            base = c + d * np.array([.075, .1, .095]) * k
            if afro:
                s = L * rng.uniform(.8, 1.2); V, T, UV = blob(base + d * s * .5, np.array([s, s, s]), 8, 6)
            else:
                l = L * rng.uniform(.6, 1.2); V, T, UV = tube([base - d * .02, base + d * l * .5, base + d * l], [r, r * .7, .002], 5)
            self.gear.add(V, T, UV, col, 'head', .6, tex)

    def skirt(self, col, length=.45, flare=.08, split=True, top=None, rough=.6, tex=None, grow=.012, drape=False):
        """Coat tails or kimono skirt hanging from the waist."""
        k = self.k; y0 = top or self.J['hips'][1] + .1 * k
        reg = REGOF[self.body.W.argmax(1)]; V0 = self.body.V[(reg == 0) | (reg == 3)]
        def ext(y):
            sel = V0[np.abs(V0[:, 1] - y) < .035]
            return np.abs(sel[:, 0]).max() + grow, (sel[:, 2].max() - sel[:, 2].min()) / 2 + grow, (sel[:, 2].max() + sel[:, 2].min()) / 2
        rx, rz, cz = ext(y0); hx, hz, _ = ext(self.J['hips'][1] - .05 * k)
        tex = tex if tex is not None else cloth(col, var=.08)
        gap = .05 if split else 0
        G = []; rows, n = 10, 33
        for i in range(rows):
            t = i / (rows - 1); y = y0 - t * length; m = ss(0, .3, t)
            ax = rx + (hx - rx) * m + flare * t ** 1.2; az = rz + (hz - rz) * m + flare * .8 * t ** 1.2
            a = np.linspace(gap * t, 2 * np.pi - gap * t, n)
            fold = 1 + (.025 * np.sin(a * 11) + .015 * np.sin(a * 5 + 1)) * t
            G.append(np.stack([np.sin(a) * ax * fold, np.full(n, y), cz + np.cos(a) * az * fold], 1))
        V, T, UV = grid(np.array(G)); T = outward(V, T, np.array([0, y0 - length / 2, cz]))
        t = np.clip((y0 - V[:, 1]) / length, 0, 1)
        w = ss(.05, .8, t) * (.75 if split else .6)
        left = ss(-.1 * k, .1 * k, V[:, 0]) if not split else np.where(np.arctan2(V[:, 0], V[:, 2] - cz) > 0, 1 - .5 * ss(2.6, 3.14, np.arctan2(V[:, 0], V[:, 2] - cz)), .5 * ss(2.6, 3.14, -np.arctan2(V[:, 0], V[:, 2] - cz)))
        left = np.where((np.abs(V[:, 0]) < 1e-6) & (V[:, 2] > cz), np.tile(np.linspace(1, 0, n), rows), left)
        W = np.zeros((len(V), NB)); W[:, BI['hips']] = 1 - w; W[:, BI['thL']] = w * left; W[:, BI['thR']] = w * (1 - left)
        if drape:  # follows the legs closely, for one who is mostly seen seated
            w = ss(self.J['hips'][1] + .06 * k, self.J['hips'][1] - .14 * k, V[:, 1]); knee = self.J['shL'][1]; b = ss(knee + .08 * k, knee - .08 * k, V[:, 1])
            W[:] = 0; W[:, BI['hips']] = 1 - w
            W[:, BI['thL']] = w * left * (1 - b); W[:, BI['thR']] = w * (1 - left) * (1 - b); W[:, BI['shL']] = w * left * b; W[:, BI['shR']] = w * (1 - left) * b
        N = vnormals(V, T)
        self.gear.add(V, T, UV, col, rough=rough, tex=tex, W=W, N=N)
        self.gear.add(V - N * .004, T[:, ::-1], UV, col, rough=rough, tex=tex * .6, W=W, N=-N)

    def band(self, y, col, h=.06, grow=.006, rough=.5, tex=None):
        """Belt or sash around the torso."""
        reg = REGOF[self.body.W.argmax(1)]; V0 = self.body.V[(reg == 0) | (reg == 3)]
        sel = V0[np.abs(V0[:, 1] - y) < .04]; cz = (sel[:, 2].max() + sel[:, 2].min()) / 2
        rx = np.abs(sel[:, 0]).max() + grow; rz = (sel[:, 2].max() - sel[:, 2].min()) / 2 + grow
        a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
        # follow the real outline
        ang = np.arctan2(sel[:, 0], sel[:, 2] - cz); rr = np.hypot(sel[:, 0], sel[:, 2] - cz)
        out = []
        for q in a:
            d = np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi); out.append(rr[d < .35].max() if (d < .35).any() else rr.mean())
        out = np.array(out); out = (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4 + grow
        G = [np.stack([np.sin(a) * (out + o), np.full(24, y + v * h), cz + np.cos(a) * (out + o)], 1) for v, o in ((-.5, -.02), (-.45, 0), (.45, 0), (.5, -.02))]
        V, T, UV = grid(G, True); T = outward(V, T, np.array([0, y, cz]))
        self.gear.add(V, T, UV, col, rough=rough, tex=tex, W=self.skin_to(V))

    def shell(self, col, y0, y1, grow=.02, rough=.4, tex=None, span=np.pi, rows=9, n=24, keel=0.0):
        """A rigid plate following the outline of the torso between two heights."""
        reg = REGOF[self.body.W.argmax(1)]; V0 = self.body.V[(reg == 0) | (reg == 3)]
        closed = span >= np.pi - 1e-3
        a = np.linspace(-span, span, n, endpoint=not closed)
        G = []
        for y in np.linspace(y1, y0, rows):
            sel = V0[(np.abs(V0[:, 1] - y) < .04) & (np.abs(V0[:, 0]) < .19 * self.k)]
            cz = (sel[:, 2].max() + sel[:, 2].min()) / 2
            ang = np.arctan2(sel[:, 0], sel[:, 2] - cz); rr = np.hypot(sel[:, 0], sel[:, 2] - cz)
            out = np.array([rr[m].max() if (m := np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi) < .3).any() else rr.mean() for q in a])
            out = (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4 if closed else np.convolve(np.pad(out, 1, mode='edge'), [.25, .5, .25], 'valid')
            out = out + grow + keel * np.exp(-(a / .35) ** 2)
            G.append(np.stack([np.sin(a) * out, np.full(n, y), cz + np.cos(a) * out], 1))
        G = np.array(G); G[1:-1, :, [0, 2]] = (G[:-2, :, [0, 2]] + 2 * G[1:-1, :, [0, 2]] + G[2:, :, [0, 2]]) / 4
        c = G.mean((0, 1)); G[0] = c + (G[0] - c) * [0.93, 1, .93]; G[-1] = c + (G[-1] - c) * [.95, 1, .95]
        V, T, UV = grid(G, closed); T = outward(V, T, c)
        W = self.skin_to(V, n=12); W[:, [BI[b] for b in BONES if b[:2] in ('ua', 'fa', 'th')]] = 0
        self.gear.add(V, T, UV, col, rough=rough, tex=tex, W=W / W.sum(1, keepdims=True))

    def guard(self, bone, child, t0, t1, col, grow=.012, rough=.4, tex=None, n=12):
        """A rigid sleeve around part of a limb."""
        a, b = self.J[bone], self.J[child]; d = norm(b - a)
        V0 = self.body.V[self.body.W[:, BI[bone]] > .5]
        path, rad = [], []
        for t in np.linspace(t0, t1, 6):
            c = a + (b - a) * t; q = V0 - c; s = q @ d; near = q[np.abs(s) < .03]
            if len(near) < 4: near = q[np.argsort(np.abs(s))[:12]]
            off = near.mean(0); off -= d * (off @ d)
            r = np.linalg.norm(near - off - (near @ d)[:, None] * d, axis=1)
            path.append(c + off); rad.append(np.percentile(r, 70) + grow)
        rad = np.array(rad); rad[1:-1] = (rad[:-2] + rad[1:-1] * 2 + rad[2:]) / 4
        path = [path[0]] + path + [path[-1]]; rad = np.concatenate([[rad[0] - grow * 1.5], rad, [rad[-1] - grow * 1.5]])
        V, T, UV = tube(path, rad, n, cap=False)
        w = ss(t0, t0 + .25, (V - a) @ d / np.linalg.norm(b - a)) if bone[:2] == 'th' else np.ones(len(V))
        W = np.zeros((len(V), NB)); W[:, BI[bone]] = w; W[:, PAR[BI[bone]]] += 1 - w
        self.gear.add(V, T, UV, col, rough=rough, tex=tex, W=W)

    def neckroll(self, col, r=.03, grow=.01, dy=-.01, tex=None):
        y = self.J['neck'][1] + dy; k = self.k
        cz = self.J['neck'][2]
        a = np.linspace(0, 2 * np.pi, 17)
        path = np.stack([np.sin(a) * (.075 * k + grow), y - .025 * k * np.cos(a) + 0 * a, cz + np.cos(a) * (.075 * k + grow)], 1)
        V, T, UV = tube(path, r, 8, 1.2, up=(0, 1, 0), cap=False)
        self.gear.add(V, T, UV, col, {'upper': .6, 'neck': .4}, .7, tex)

    def box(self, c, s, col, bone='upper', r=.01, rough=.5, R=None, tex=None):
        V, T, UV, N = rbox(np.array(c, float), s, r, 2, R); self.gear.add(V, T, UV, col, bone, rough, tex, N=N)

    def surf(self, x, y, front=True):
        V = self.body.V; sel = V[(np.abs(V[:, 0] - x) < .04) & (np.abs(V[:, 1] - y) < .04)]
        return sel[:, 2].max() if front else sel[:, 2].min()

    def pad(self, bone, t, child, size, col, out=(0, 0, 1), lift=.0, rough=.5):
        """Armour pad on a limb."""
        a, b = self.J[bone], self.J[child]; c = a + (b - a) * t
        reg = self.body.W[:, BI[bone]] > .4; V = self.body.V[reg]
        o = norm(np.array(out, float)); d = norm(b - a); o = norm(o - d * (o @ d))
        near = V[np.linalg.norm(V - c, axis=1) < .12]
        r = ((near - c) @ o).max() if len(near) else .05
        x = np.cross(d, o); R = np.stack([x, d, o], 1)
        Vb, T, UV = blob(np.zeros(3), np.array(size) / 2, 10, 6)
        Vb = Vb @ R.T + c + o * (r - size[2] * .25 + lift)
        self.gear.add(Vb, T, UV, col, bone, rough)

    def sleeves(self, width=.05, col='#111111', tex=None):
        """Wide kimono sleeves hanging from the forearms."""
        tex = tex if tex is not None else cloth(col)
        for s, sg in (('L', 1), ('R', -1)):
            a, b, c = self.J['ua' + s], self.J['fa' + s], self.J['hand' + s]
            G = []
            for t in np.linspace(.35, 1.8, 8):
                p = a + (b - a) * t if t < 1 else b + (c - b) * (t - 1)
                d = norm(b - a if t < 1 else c - b); u = norm(np.cross(d, [0, 0, 1])); v = np.cross(d, u)
                r = .055 + width * .7 * ss(.3, 1.9, t)
                ang = np.linspace(0, 2 * np.pi, 12, endpoint=False)
                G.append(p + (np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v) * r)
            G = np.array(G); V, T, UV = grid(G, True)
            fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
            if (fn * (V[T].mean(1) - b)).sum() < 0: T = T[:, ::-1]
            tt = np.repeat(np.linspace(.35, 1.8, 8), 13); w = ss(.8, 1.2, tt)
            W = np.zeros((len(V), NB)); W[:, BI['ua' + s]] = 1 - w; W[:, BI['fa' + s]] = w
            N = vnormals(V, T)
            self.gear.add(V, T, UV, col, rough=.85, tex=tex, W=W, N=N)
            self.gear.add(V - N * .004, T[:, ::-1], UV, col, rough=.6, tex=tex * .6, W=W, N=-N)

    # ---- export
    def save(self, name, q=80, detail=True):
        S = self.size; AW, AH = S * 2, S
        import skin; skin.finish(self)
        # heavily dressed figures get a further strip of atlas, with room for one garment at double size
        cuts = {id(g['tex']) for g in self.gear.items if g['alpha'] or g.get('big')}
        huge = [g for g in self.gear.items if g.get('huge')]
        more = len(cuts) + (self.hair is not None) + len(self.extra) > 6 or bool(huge)
        if more: AH = S + S // 2
        atlas = np.zeros((AH, AW, 4), np.float32); atlas[..., 3] = 1
        natlas = np.tile(np.float32([.5, .5, .88]), (AH, AW, 1))
        parts = []

        def place(tex, nrm, rough, x, y, w, h):
            t = cv2.resize(tex, (w, h), interpolation=cv2.INTER_AREA) if tex.shape[:2] != (h, w) else tex
            if t.shape[2] == 3: t = np.dstack([t, np.ones((h, w), np.float32)])
            atlas[y:y + h, x:x + w] = t
            n = cv2.resize(nrm, (w, h), interpolation=cv2.INTER_AREA) if nrm is not None else np.tile(np.float32([.5, .5, 1]), (h, w, 1))
            r = cv2.resize(rough, (w, h)) if np.ndim(rough) == 2 else np.full((h, w), rough, np.float32)
            r = np.asarray(r, np.float32)
            # r in 0..1 dielectric, 2..3 metal, 9 emissive
            enc = np.where(r > 8, 0.0, np.where(r >= 2, .1 + np.clip(r - 2, 0, 1) * .1, .25 + np.clip(r, 0, 1) * .75))
            n = n[..., :2] * 2 - 1; n = n * np.minimum(1, .9 / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6)) * .5 + .5
            natlas[y:y + h, x:x + w] = np.dstack([n[..., 0], n[..., 1], enc])

        owners = []; kinds = []

        def emit(V, N, UV, W, T, rect, inset=0, owner=None, kind=None):
            owners.append((owner, V, W))
            kinds.append(skin.per_vertex(self, owner, V, W) if owner is not None else np.tile(np.float32([0, 1 if kind == 'hair' else 0, 0]), (len(V), 1)))
            x, y, w, h = rect
            u = (x + inset + np.clip(UV[:, 0], 0, 1) * (w - 2 * inset)) / AW
            v = (y + inset + (1 - np.clip(UV[:, 1], 0, 1)) * (h - 2 * inset)) / AH
            parts.append((V, N, np.stack([u, v], 1), W, T))

        H = S * 3 // 4; Q = S // 4
        rb, rh = (0, 0, S, S), (S, 0, H, H)
        if self.facefirst: rb, rh = rh, rb
        place(self.body.tex, self.body.nrm, self.body.rough, *rb); emit(self.body.V, self.body.N, self.body.UV, self.body.W, self.body.T, rb, owner=self.body)
        place(self.head.tex, self.head.nrm, self.head.rough, *rh); emit(self.head.V, self.head.N, self.head.UV, self.head.W, self.head.T, rh, owner=self.head)
        slots = [(S + H, i * Q, Q, Q) for i in range(4)] + [(S + i * Q, H, Q, Q) for i in range(3)]
        if self.hair is not None:
            r = slots.pop(0); t = self.hair.tex.copy()
            # bleed colour under transparent texels
            a = t[..., 3] > .3
            if a.any(): t[~a, :3] = t[a][:, :3].mean(0)
            place(t, None, .6, *r); emit(self.hair.V, self.hair.N, self.hair.UV, self.hair.W, self.hair.T, r, owner=self.hair)
        for p in self.extra:
            r = slots.pop(0); place(p.tex, p.nrm, p.rough, *r); emit(p.V, p.N, p.UV, p.W, p.T, r, owner=p)
        # cut-out cards (long hair) take a whole slot each
        cut = {}
        if more:
            x0 = 0
            if huge:
                g = huge[0]; cut[id(g['tex'])] = (0, S, S // 2, S // 2); place(np.asarray(g['tex'], np.float32), g.get('nrm'), g['rough'], 0, S, S // 2, S // 2); x0 = S // 2
            slots += [(x, S + j * Q, Q, Q) for j in range(2) for x in range(x0, AW, Q)]
            for g in huge: g['big'] = True
        for g in self.gear.items:
            if g.get('big') and (id(g['tex']) in cut or len(slots) > 1): g['alpha'] = 'big'
        for g in self.gear.items:
            if not g['alpha']: continue
            if id(g['tex']) not in cut: cut[id(g['tex'])] = slots.pop(0); place(np.asarray(g['tex'], np.float32), g.get('nrm'), g['rough'], *cut[id(g['tex'])])
            uv = g['UV'].copy(); uv[:, 1] = 1 - uv[:, 1]
            emit(g['V'], g['N'], uv, g['W'], g['T'], cut[id(g['tex'])], 2, kind=g.get('kind'))
        # gear swatches: 4x4 per slot
        cells = {}; sub = Q // 4
        for g in self.gear.items:
            if g['alpha']: continue
            key = (tuple(g['color'].round(3)), g['rough'], id(g['tex']) if g['tex'] is not None else 0)
            if key not in cells:
                i = len(cells); sx, sy, _, _ = slots[min(i // 16, len(slots) - 1)]
                r = (sx + (i % 4) * sub, sy + (i // 4 % 4) * sub, sub, sub); cells[key] = r
                t = g['tex'] if g['tex'] is not None else np.tile(g['color'].astype(np.float32), (4, 4, 1))
                place(np.asarray(t, np.float32), None, g['rough'], *r)
            uv = g['UV'].copy(); uv[:, 1] = 1 - uv[:, 1]
            emit(g['V'], g['N'], uv, g['W'], g['T'], cells[key], 2, kind=g.get('kind'))

        o = 0; Vs, Ns, Us, Ws, Ts = [], [], [], [], []
        for V, N, U, W, T in parts: Vs.append(V); Ns.append(N); Us.append(U); Ws.append(W); Ts.append(T + o); o += len(V)
        V, N, U, W, T = map(np.concatenate, (Vs, Ns, Us, Ws, Ts))
        sc = self.scale / self.b.grow
        J = {k: v * sc for k, v in self.J.items()}; V = V * sc
        A = canon(J)
        C = np.zeros((NB, 3))
        for i, b in enumerate(BONES):
            p = PAR[i]; C[i] = J[b] if p < 0 else C[p] + A[p] @ (J[b] - J[BONES[p]])
        J0 = np.array([J[b] for b in BONES])
        idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True)
        V2 = np.zeros_like(V); N2 = np.zeros_like(N)
        for k in range(4):
            R = A[idx[:, k]]
            V2 += w[:, k:k + 1] * (np.einsum('nij,nj->ni', R, V - J0[idx[:, k]]) + C[idx[:, k]])
            N2 += w[:, k:k + 1] * np.einsum('nij,nj->ni', R, N)
        N2 = norm(N2)
        # a vertex without a normal would poison the lighting around it
        bad = np.linalg.norm(N2, axis=1) < .5
        if bad.any():
            fn = vnormals(V2, T); N2[bad] = fn[bad]
            bad = np.linalg.norm(N2, axis=1) < .5; N2[bad] = [0, 1, 0]
        eye = (J['eyeL'] + J['eyeR']) / 2
        if getattr(self, 'stretch', None): V2, C, eye = stretch(V2, C, eye, idx, w, self.stretch)
        if getattr(self, 'grown', None): V2, C, eye = stretch(V2, C, eye, idx, w, self.grown)
        lo, hi = V2.min(0), V2.max(0)
        # reorder by first use and store delta-coded planes
        _, first = np.unique(T.ravel(), return_index=True); order = T.ravel()[np.sort(first)]
        remap = np.zeros(len(V), int); remap[order] = np.arange(len(order)); T = remap[T]
        V2, N2, U, idx, w = V2[order], N2[order], U[order], idx[order], w[order]
        wq = np.round(w * 63).astype(int); wq[:, 0] += 63 - wq.sum(1); idx = np.where(wq > 0, idx, 0)
        pq = np.round((V2 - lo) / (hi - lo) * 4095).astype(int); uq = np.round(U * 4095).astype(int)
        nq = np.round(N2 * 63).astype(int)
        pk = Pack(J=[round(float(x), 4) for x in C.ravel()], lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), f=int(self.female),
                  eye=eye.round(4).tolist(), top=round(float(hi[1]), 3), nv=len(V2), nm=int(detail), **({'ah': AH / S} if more else {}), **({'ff': 1} if self.facefirst else {}))
        dl = lambda a: np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], int))
        pk.meta['p'] = pk.add(dl(np.hstack([pq, uq])).T, 'i2'); pk.meta['n'] = pk.add(dl(nq).T, 'i1')
        pk.meta['j'] = pk.add(idx.T, 'u1'); pk.meta['w'] = pk.add(wq[:, :3].T, 'u1')
        ti = T.ravel(); pk.meta['i'] = pk.add(np.maximum.accumulate(np.concatenate([[0], ti[:-1]])) + 1 - ti, 'u2')
        if hasattr(self, '_masks'):
            skin.pack(pk, np.concatenate(kinds)[order])
            if hasattr(self, 'eye_c'): pk.meta['iris'] = [round(float((rh[0] + self.eye_c[0] * rh[2]) / AW), 5), round(float(self.eye_c[1] * rh[2] / AH), 5), round(self.eye_r * rh[2] / AW, 5), round(self.eye_r * rh[2] / AH, 5)]
        import express
        sh = express.shapes(self, owners)
        if sh is not None: express.pack(pk, sh[order])
        n = pk.save(f'cast/{name}.bin')
        if os.environ.get('AM_MESH_ONLY'): print(f'{name}: {n // 1024}K'); return
        img = Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8), 'RGBA')
        if self.hair is None and not any(g['alpha'] is True for g in self.gear.items): img = img.convert('RGB')
        img.save(f'{OUT}/cast/{name}.webp', quality=q, method=5, exact=True)
        if detail: Image.fromarray((np.clip(natlas, 0, 1) * 255).astype(np.uint8)).resize((AW // 2, AH // 2), Image.BILINEAR).save(f'{OUT}/cast/{name}_n.webp', quality=70, method=4)
        print(f'{name}: {len(V2)} v {len(T)} t {n // 1024}K + {os.path.getsize(f"{OUT}/cast/{name}.webp") // 1024}K')


def stretch(V, C, eye, idx, w, k):
    """Lengthen limbs and slim the trunk in T-pose space, for the Trisolarans."""
    limb, thin, trunk = k.get('limb', 1), k.get('thin', 1), k.get('trunk', 1)
    S = np.ones((NB, 3))
    for i, b in enumerate(BONES):
        if b[:2] in ('ua', 'fa'): S[i] = (limb, thin, thin)
        elif b[:2] in ('th', 'sh'): S[i] = (thin, limb, thin)
        elif b in ('hips', 'spine', 'chest', 'upper'): S[i] = (thin, trunk, thin)
        elif b == 'neck': S[i] = (thin, 1.3, thin)
        elif b.startswith('clav'): S[i] = (thin, 1, thin)
        elif b.startswith(('hand', 'fing')): S[i] = (k.get('hand', 1.25), 1, 1)
        if b == 'neck' and 'neck' in k: S[i] = (thin, k['neck'], thin)
    C2 = C.copy()
    for i, p in enumerate(PAR):
        if p >= 0: C2[i] = C2[p] + (C[i] - C[p]) * S[p]
    lift = np.array([0, C[BI['ftL']][1] - C2[BI['ftL']][1], 0]); C2 += lift
    out = np.zeros_like(V)
    for j in range(4):
        b = idx[:, j]; out += w[:, j:j + 1] * ((V - C[b]) * S[b] + C2[b])
    return out, C2, eye - C[BI['head']] + C2[BI['head']]
