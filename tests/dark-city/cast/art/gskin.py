"""Skin of the scanned head: a portrait projected, freed of its light and completed, with relief, roughness and cavity."""
import functools, os, zlib
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from common import *
from mesh import *
import ghead as gnm, gkit, vit

f32 = lambda a: np.asarray(a, np.float32)


def lin(c): c = np.maximum(f32(c), 0); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)
def srgb(c): c = np.clip(f32(c), 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055).astype(np.float32)
def L_(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722


def blur(a, s):
    a = f32(a)
    if s <= 0: return a
    if s > 12:   # wide blurs at a smaller size
        k = int(s // 6); h, w = a.shape[:2]; sm = cv2.resize(a, (w // k, h // k), interpolation=cv2.INTER_AREA)
        return cv2.resize(cv2.GaussianBlur(sm, (0, 0), s / k), (w, h), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(a, (0, 0), s)


def mblur(a, w, s):
    """Blur of a over the texels weighted by w."""
    w = f32(w); W = blur(w, s) + 1e-6
    return blur(a * w[..., None], s) / W[..., None] if a.ndim == 3 else blur(a * w, s) / W


def spread(a, w, s0=4):
    """Fills where w is low from the surroundings, nearest first."""
    out = None; s = a.shape[0] / 4
    while s >= s0:
        W = blur(w, s); v = mblur(a, w, s)
        out = v if out is None else mix(out, v, (np.clip(W * 4, 0, 1)[..., None] if a.ndim == 3 else np.clip(W * 4, 0, 1)))
        s /= 2
    return f32(out)


def over(c, col, m): return c + (f32(col) - c) * f32(m)[..., None]
def g(x, c, w): return np.exp(-((x - c) / w) ** 2)
def sat(c, k): l = L_(c)[..., None]; return np.maximum(l + (c - l) * k, 0)


# ------------------------------------------------------------------ fields in texture space
class Fields:
    def __init__(s, S):
        s.S = S; s.px = S / 1024; H = gnm.head(); m = s.m = gkit.uvmap(S); A = gnm.adj(); V = H.V
        def make():
            G = lambda *n: H.g(*n).astype(float); both = lambda n: G('left_' + n, 'right_' + n); sm = lambda a, i: smooth(a, A, i)
            F = gkit.vfields(); T = gnm.skin_tris(); N = normals(V, T)
            o = dict(P=m.bake(V), N=f32(norm(m.bake(N))), lips=m.bake(sm(G('upper_lip', 'lower_lip'), 1)), inside=m.bake((H.g('skin') & ~H.g('skin_exterior')).astype(float)),
                     sock=m.bake(G('mouth_sock')), ears=m.bake(sm(G('ears'), 2)), face=m.bake(sm(G('hockey_mask'), 10)), nose=m.bake(sm(G('nose_region'), 6)),
                     brow=m.bake(sm(both('brow_region'), 5)), ao=m.bake(F['ao']), wide=m.bake(F['wide']), thin=m.bake(F['thin']))
            P = m.get(V); t = np.linspace(0, 1, 200)
            up = [gnm.curve(V[gnm.margins(q)[0]], t) for q in (1, -1)]; lo = [gnm.curve(V[gnm.margins(q)[1]], t) for q in (1, -1)]
            o['dup'] = m.img(cKDTree(np.concatenate(up)).query(P, workers=4)[0]); o['dlo'] = m.img(cKDTree(np.concatenate(lo)).query(P, workers=4)[0])
            o['dcorner'] = m.img(cKDTree(np.array([up[0][0], up[1][0]])).query(P)[0])
            u, l = gnm.lip_rings(); o['dlip'] = m.img(cKDTree(np.concatenate([gnm.curve(V[u], t), gnm.curve(V[l], t)])).query(P, workers=4)[0])
            # metres per texel
            dx = np.linalg.norm(np.gradient(o['P'], axis=1), axis=-1); dy = np.linalg.norm(np.gradient(o['P'], axis=0), axis=-1)
            o['texel'] = blur(np.clip((dx + dy) / 2, 1e-4 * 1024 / S, 3e-3 * 1024 / S), 3)
            return o
        s.__dict__.update(cached(f'gfields1_{S}', make))
        s.x, s.y, s.z = s.P[..., 0], s.P[..., 1], s.P[..., 2]; s.ax = np.abs(s.x); s.dlid = np.minimum(s.dup, s.dlo)
        s.ext = 1 - s.inside; s.front = f32(sstep(.05, .085, s.z)) * s.ext
        s.cov = m.cov

    def blob(s, c, r): return f32(gkit.blob(s.P, c, r))
    def bake(s, a): return s.m.bake(a)


@functools.lru_cache(None)
def fields(S): return Fields(S)


@functools.lru_cache(None)
def stock(S):
    """The Vitruvian maps in this layout."""
    def make():
        F = fields(S); _, ok = vit.uvmap(S); z = vit.data()
        o = {k: vit.pull(n, S) for k, n in (('col', 'Light_Skin_Color'), ('dark', 'Dark_Skin_Color'), ('h', 'Skin_Height'), ('age', 'Skin_Age_Height'), ('r', 'Skin_Roughness'))}
        o['beard'] = vit.pullv(z['c_BeardShadowMask'][:, 2], S); o['ok'] = ok
        # the stock skin is poor inside the lids and lips; calm it there
        good = f32((ok > .5) * sstep(.002, .006, F.dlid) * sstep(.001, .004, F.dlip) * F.ext)
        for k in ('col', 'dark'): o[k] = mix(spread(o[k], good * (blur(good, 6 * F.px) > .9), 8 * F.px), o[k], blur(good, 3 * F.px)[..., None])
        # the two heads' ears do not meet: keep the grain of the stock skin there and none of its colouring
        ear = f32(sstep(.2, .6, blur(f32(F.blob([.075, .272, .025], [.03, .045, .035])), 4 * F.px)))
        for k in ('col', 'dark'):
            c = o[k]; grain_ = np.clip(c / (blur(c, 6 * F.px) + 1e-4), .8, 1.2)
            around = spread(c, f32((ear < .05) & (F.ext > .5)), 16 * F.px)
            o[k] = mix(c, around * mix(np.ones_like(c), grain_, .5), ear[..., None])
        o['r'] = np.clip(o['r'], .2, .7); o['r'] = mix(np.full_like(o['r'], .45), o['r'], good * (1 - ear))
        o['age'] = (o['age'] - .5) * good * (1 - ear); o['h'] = o['h'] * good + (1 - good) * blur(o['h'], 8)
        o['h'] = mix(o['h'], blur(o['h'], 8) + (o['h'] - blur(o['h'], 3 * F.px)) * .4, ear)
        return {k: f32(v) for k, v in o.items()}
    return cached(f'stock2_{S}', make)


# ------------------------------------------------------------------ projection
def remap(img, x, y, interp=cv2.INTER_CUBIC):
    return cv2.remap(f32(img), f32(x), f32(y), interp, borderMode=cv2.BORDER_REPLICATE)


def project(F, fit, img, seg=None, n=0, warp=1.):
    """Colour and confidence of one view in texture space."""
    H = gnm.head(); C = fit['cam'][n].astype(float); K = fit['K'][n].astype(float); h, w = img.shape[:2]
    T = np.concatenate([gnm.skin_tris(), H.T[H.faces(H.g('eye_exteriors'))]])
    pr = lambda X: X[..., :2] / X[..., 2:] * K[0, 0] + K[:2, 2]
    q = pr(C); ss = 2
    _, _, zb = raster_id(np.c_[q * ss, C[:, 2]], T, w * ss, h * ss)
    N = normals(C, gnm.skin_tris())
    # what the fit left over, carried to every vertex
    ci = fit['ci']; use = H.g('skin_exterior')[ci]; res = (fit['lm'][n] - fit['lmfit'][n]).astype(float); e = np.linalg.norm(res, axis=1)
    scale = np.ptp(fit['lm'][n][use][:, 1]) / 300
    ok = use & (e < 10 * scale) & (fit['sig'][n] < np.median(fit['sig'][n][use]) * 2.5)
    rbf = RBFInterpolator(fit['lmfit'][n][ok], res[ok], kernel='thin_plate_spline', smoothing=30 * scale ** 2)
    idx = np.unique(gnm.skin_tris()); off = np.zeros((len(C), 2)); off[idx] = rbf(q[idx]) * warp
    far = cKDTree(fit['lmfit'][n][ok]).query(q)[0]; off *= sstep(60 * scale, 15 * scale, far)[:, None]
    m = F.m; P = m.get(C).astype(float); n_ = norm(m.get(N)); uv = pr(P); o = m.get(off)
    xi = np.clip((uv[:, 0] * ss).astype(int), 0, w * ss - 1); yi = np.clip((uv[:, 1] * ss).astype(int), 0, h * ss - 1)
    zmin = ndimage.maximum_filter(np.where(np.isfinite(zb), zb, 9), 3)
    vis = (P[:, 2] - zmin[yi, xi]) < .0025
    face = -(n_ * norm(P)).sum(1)
    # keep off the outline, where background bleeds in
    sil = ndimage.distance_transform_edt(np.isfinite(zb)) / ss / scale
    edge = sil[yi, xi]
    conf = sstep(.2, .55, face) * vis * sstep(1.5, 7, edge)
    # the flanks of the nose and the skin about the eyes are trusted at steeper angles
    core = m.get(np.clip(H.G['nose_region'] + sstep(.016, .008, gnm.lid_dist()) + sstep(.012, .006, gnm.lip_dist()), 0, 1) * H.g('skin_exterior'))
    conf = np.maximum(conf, core * sstep(.02, .2, face) * vis)
    uv2 = uv + o - .5
    X, Y = m.img(uv2[:, 0]), m.img(uv2[:, 1])
    col = remap(img, X, Y)
    out = dict(col=np.clip(col, 0, 1), conf=m.img(conf, dilate=False), face=m.img(face), X=X, Y=Y, camN=m.img(n_))
    if seg is not None:
        k = seg.shape[0] / w; out['seg'] = np.dstack([remap(seg[..., i], (X + .5) * k - .5, (Y + .5) * k - .5, cv2.INTER_LINEAR) for i in range(seg.shape[-1])])
    return out


def sh9(n):
    x, y, z = n[..., 0], n[..., 1], n[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(F, col, conf, skin, k=.8):
    """Divides out the broad light of the studio, fitted as soft directional light and occlusion. col is linear."""
    st = max(1, F.S // 256); sl = (slice(None, None, st), slice(None, None, st))
    B = np.concatenate([sh9(F.N), F.ao[..., None] - .8, F.wide[..., None] - .8], -1)
    y = np.log(np.maximum(L_(col[sl]), 1e-3)); A = B[sl]; w = (conf[sl] * skin[sl]).ravel(); A = A.reshape(-1, A.shape[-1]); y = y.ravel()
    w0 = w.copy()
    for _ in range(4):
        sw = np.sqrt(w)[:, None]; R = np.diag([0] + [.02] * 8 + [.05, .05]) * w.sum()
        c = np.linalg.solve((A * sw).T @ (A * sw) + R, (A * sw).T @ (y * sw[:, 0])); r = y - A @ c; s = 1.5 * np.median(np.abs(r[w0 > .3])) + 1e-3
        w = w0 / (1 + (r / s) ** 2)
    sh = B @ c; ref = np.average(sh[sl].ravel(), weights=w0 + 1e-9)
    gain = np.exp(np.clip(ref - sh, -.5, .6) * k)
    return col * f32(gain)[..., None], c


def unshine(F, col, conf, tone, k=.8):
    """Takes the studio's glints off the skin: where it is brighter and greyer than its surroundings."""
    px = F.px; Z = zones(F.S); w = f32(conf * (1 - Z['feat'] * .7))
    base = mblur(col, w, 14 * px); base = mblur(col, w * sstep(1.3, 1.05, L_(col) / (L_(base) + 1e-4)), 14 * px)
    ex = np.maximum(col - base * 1.08, 0); spec_ = ex.min(-1, keepdims=True)   # a glint is white
    return col - spec_ * k * f32(1 - Z['lips'] * .5)[..., None]


def strokes(S, mask, n, length, angle, seed, width=1, curl=0.):
    """Short hairs scattered where mask is high. angle(y, x) gives their direction in radians (0 = down the image)."""
    rng = np.random.default_rng(seed); out = np.zeros((S, S), np.float32)
    ys, xs = np.nonzero(mask[::4, ::4] > .02)
    if not len(ys): return out
    p = mask[ys * 4, xs * 4].astype(float); k = rng.choice(len(ys), n, p=p / p.sum())
    y = ys[k] * 4 + rng.random(n) * 4; x = xs[k] * 4 + rng.random(n) * 4
    a = angle(y.astype(int), x.astype(int)) + rng.normal(0, .25, n); L = length * rng.uniform(.6, 1.3, n); v = rng.uniform(.4, 1, n)
    for i in range(n):
        t = np.linspace(0, 1, 4); aa = a[i] + curl * t
        px = x[i] + np.cumsum(np.sin(aa)) * L[i] / 3; py = y[i] + np.cumsum(np.cos(aa)) * L[i] / 3
        cv2.line(out, (int(x[i] * 8), int(y[i] * 8)), (int(px[-1] * 8), int(py[-1] * 8)), float(v[i]), width, cv2.LINE_AA, 3)
    return out


def n3(F, f, seed, oct=3):
    """3D noise over the head, computed coarsely."""
    k = max(1, F.S // 256); P = F.P[::k, ::k].astype(float) * f
    return cv2.resize(f32(fbm3(P, seed, oct)), (F.S, F.S), interpolation=cv2.INTER_CUBIC)


def grain(S, s, seed): return f32(noise(S, s, seed))


@functools.lru_cache(None)
def zones(S):
    F = fields(S); px = F.px; x, y, z = F.ax, F.y, F.z
    th = np.arctan2(x, z - .02)
    # the vermilion border, drawn along the lips of the template
    u = np.clip(x / .0255, 0, 1); mid = .2312 - .0005 * u
    up = .0088 * (1 - u ** 2.2) ** .9 - .0012 * np.exp(-(x / .0035) ** 2) + .0006 * np.exp(-((x - .007) / .004) ** 2); lo = .0082 * (1 - u ** 2.) ** .75
    d = np.minimum(np.where(y > mid, mid + up - y, y - (mid - lo)), .0258 - x)
    lips = f32(np.maximum(sstep(-.0008, .0012, d) * sstep(.105, .112, z), F.lips * sstep(.128, .122, z) * (x < .024) * (np.abs(y - mid) < .006)))
    clear = (1 - np.clip(blur(F.lips, 3 * px) * 1.8, 0, 1)) * F.ext * (1 - np.clip(F.ears * 2, 0, 1))
    top = np.interp(th, [0, .12, .2, .3, .45, .7, .95, 1.15, 1.28, 1.36], [.2515, .2515, .25, .244, .24, .246, .258, .272, .292, .296])
    bot = np.interp(th, [0, .4, .8, 1.2, 1.4], [.155, .16, .172, .198, .215])
    beard = sstep(-.006, .012, top - y) * sstep(-.012, .014, y - bot) * sstep(1.42, 1.34, th) * clear * (1 - np.clip(F.nose * 1.5, 0, 1) * sstep(.25, .256, y))
    mt = .2515 - .006 * (x / .03) ** 2; mb = .2405 - .010 * (x / .03) ** 2.5
    tash = sstep(-.001, .0025, mt - y) * sstep(-.002, .002, y - mb) * sstep(.033, .027, x) * sstep(.10, .11, z) * clear
    upper = f32(sstep(.001, -.001, F.dup - F.dlo))
    browz = np.maximum(np.clip(F.brow * 2.2, 0, 1), F.blob([.032, .318, .115], [.03, .009, .04]) * 1.6).clip(0, 1) * sstep(.006, .011, F.dlid) * F.front
    tz = np.clip(F.nose + .6 * F.blob([0, .29, .13], [.008, .02, .03]) + .6 * F.blob([0, .345, .11], [.035, .015, .05]) + .4 * F.blob([0, .2, .125], [.015, .012, .03]) + .3 * F.blob([.045, .285, .105], [.015, .01, .04]), 0, 1)
    cheek = ((F.blob([.04, .272, .11], [.012, .01, .05]) > .5) | (F.blob([.02, .338, .12], [.015, .008, .05]) > .5)) & (F.front > .5)
    feat = np.clip(sstep(.014, .006, F.dlid) + sstep(.012, .006, F.dlip) + browz + F.blob([0, .262, .135], [.02, .012, .03]) * 1.5, 0, 1)
    return {k: f32(v) for k, v in dict(lips=lips, beard=beard, tash=tash, upper=upper, browz=browz, tz=tz, cheek=cheek, feat=feat, th=th).items()}


def scalp(F, fr, spec):
    """Metres above the hairline of the hair worn over this head."""
    import coif
    from types import SimpleNamespace
    M = gkit.mount(fr); key = ('scalp', fr)
    if not hasattr(F, '_sc'): F._sc = {}
    A = F._sc.get(fr)
    if A is None:
        k = 4; P = gkit.uvmap(F.S // k).bake(M.refS); A = F._sc[fr] = SimpleNamespace(fr=fr, M={'p': P.astype(float)}, _mh={})
    import groom
    if spec.get('style') in groom.STYLES: return cv2.resize(f32(groom.scalp(fr, spec['style'], A.M['p'])), (F.S, F.S), interpolation=cv2.INTER_LINEAR)
    return cv2.resize(f32(coif.scalp(A, spec)), (F.S, F.S), interpolation=cv2.INTER_LINEAR)


# ------------------------------------------------------------------ gathering the photograph
def gather(F, pid, spec):
    import gnmfit, portraits
    Z = zones(F.S); px = F.px
    fit = dict(np.load(gnmfit.path(pid))); img = load(portraits.path(pid)); seg = np.load(gnmfit.segpath(pid)).astype(np.float32) / 255
    p = project(F, fit, img, seg)
    col = lin(p['col']); sk = np.clip(p['seg'][..., 2] + p['seg'][..., 3], 0, 1)
    core = f32(sstep(.055, .045, F.ax) * sstep(.335, .325, F.y) * sstep(.19, .2, F.y)) * F.front
    conf = p['conf'] * np.maximum(sstep(.3, .8, sk), core) * F.ext
    conf *= 1 - np.clip(F.ears * 1.5, 0, 1) * (1 - spec.get('ears', 0))
    conf *= sstep(.15, .175, F.y)
    cheek = (Z['cheek'] > .5) & (conf > .5)
    tone = np.median(col[cheek], 0)
    # stray hair and anything unlike skin, outside the features
    ch = col / (col.sum(-1, keepdims=True) + 1e-4); tc = tone / tone.sum()
    rel = L_(col) / L_(tone)
    odd = np.maximum(sstep(.55, .35, rel), sstep(.07, .12, np.abs(ch - tc).sum(-1)) * sstep(1.1, .8, rel))
    keep = np.maximum(core, Z['browz'])
    if spec.get('bearded'): keep = np.maximum(keep, np.clip(Z['beard'] * 2, 0, 1))
    odd = cv2.dilate(f32(odd * (1 - keep)), np.ones((int(7 * px) | 1,) * 2))
    conf = conf * (1 - blur(odd, 4 * px))
    plain = (1 - Z['feat']) * (1 - Z['beard'] * (1 if spec.get('bearded') else .5))
    col, _ = delight(F, col, conf, plain, spec.get('delight', .7))
    col = unshine(F, col, conf, tone)
    # the turned views lend the sides of the face, brought to the same colouring
    for n in range(1, len(fit['views'])):
        if not spec.get('sides', 1): break
        q = project(F, fit, load(portraits.path(pid, str(fit['views'][n]))), None, n)
        c2 = lin(q['col']); w2 = q['conf'] * F.ext * (1 - np.clip(F.ears * 1.5, 0, 1)) * sstep(.17, .19, F.y) * (1 - np.clip(F.face * 0 + Z['feat'], 0, 1))
        both = f32((conf > .6) & (w2 > .6))
        if both.sum() < 2000 * px * px: continue
        ratio = np.clip(spread(np.log((blur(col, 6 * px) + .01) / (blur(c2, 6 * px) + .01)), both, 24 * px), -1.5, 1.5)
        c2 = c2 * np.exp(ratio)
        ch2 = c2 / (c2.sum(-1, keepdims=True) + 1e-4)
        bad = np.maximum(sstep(.6, .4, L_(c2) / L_(tone)), sstep(1.5, 2., L_(c2) / L_(tone))); bad = np.maximum(bad, sstep(.05, .09, np.abs(ch2 - tc).sum(-1)))
        if spec.get('bearded'): bad = bad * (1 - Z['beard'])
        w2 = w2 * (1 - blur(cv2.dilate(f32(bad), np.ones((int(9 * px) | 1,) * 2)), 5 * px))
        w2 = blur(f32(w2), 3 * px) * .8 * sstep(.2, .23, F.y) * sstep(.335, .32, F.y)
        add = np.clip(w2 - conf, 0, 1)
        col = mix(col, c2, (add / (conf + add + 1e-4))[..., None] * (conf < .95)[..., None]); conf = np.maximum(conf, w2)
    return f32(col), f32(np.clip(conf, 0, 1)), p


# ------------------------------------------------------------------ drawing on the face from the front
@functools.lru_cache(None)
def frontal(S):
    """For a frontal grid over the face, the texel seen there."""
    F = fields(S); H = gnm.head(); src, uv, T, ST = gkit.full(); n = 1024
    P = np.stack([(H.V[:, 0] / .2 + .5) * n, (.5 - (H.V[:, 1] - .27) / .2) * n, -H.V[:, 2]], 1)
    tid, b, _ = raster_id(P, ST, n, n); m = tid >= 0; o = np.full((n, n, 2), -1, np.float32); o[m] = (uv[T[tid[m]]] * b[m][..., None]).sum(1) * S
    return o


def to_tex(S, pts):
    o = frontal(S); p = np.asarray(pts); i = np.clip(((p[:, 0] / .2 + .5) * 1024).astype(int), 0, 1023); j = np.clip(((.5 - (p[:, 1] - .27) / .2) * 1024).astype(int), 0, 1023)
    return o[j, i]


def bez(p0, p1, p2, n=24):
    t = np.linspace(0, 1, n)[:, None]; p0, p1, p2 = map(np.asarray, (p0, p1, p2)); return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t ** 2 * p2


def line(img, pts, v, w):
    """A stroke through frontal points that fades in and out, with a soft round profile."""
    pts = np.asarray(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    u = np.linspace(0, s[-1], max(8, int(s[-1] / .0003))); q = to_tex(img.shape[0], np.stack([np.interp(u, s, pts[:, i]) for i in range(2)], 1)); q = q[q[:, 0] >= 0]
    if len(q) < 4: return
    q = ndimage.gaussian_filter1d(q, 2, axis=0, mode='nearest'); r = w * img.shape[0] / 1024 * .6
    x0, y0 = np.maximum((q.min(0) - r * 3).astype(int), 0); x1, y1 = np.minimum((q.max(0) + r * 3).astype(int) + 1, img.shape[0])
    yy, xx = np.mgrid[y0:y1, x0:x1]; d, i = cKDTree(q).query(np.c_[xx.ravel() + .5, yy.ravel() + .5])
    t = np.sin(np.pi * (i + .5) / len(q)); val = v * t ** .7 * np.exp(-(d / (r * (.5 + .5 * t))) ** 2)
    sub = img[y0:y1, x0:x1]; np.maximum(sub, val.reshape(sub.shape).astype(np.float32), out=sub)


@functools.lru_cache(8)
def creases(S, seed=5):
    """Lines of the forehead; between the brows and over the nose; at the eye corners and beside the mouth; about the lips. Each 0..1."""
    rng = np.random.default_rng(seed); out = [np.zeros((S, S), np.float32) for _ in range(4)]; px = S / 1024
    c = out[0]
    for i in range(5):
        y0 = .333 + i * .0068 + rng.normal(0, .0008); x = -.046 + rng.uniform(0, .01) + i * .003
        while x < .03:
            L = rng.uniform(.02, .045); xs = np.linspace(x, min(x + L, .048 - i * .004), 30)
            ys = y0 + .0025 * np.exp(-((np.abs(xs) - .028) / .014) ** 2) + .0006 * np.sin(xs * 220 + i * 2)
            line(c, np.stack([xs, ys], 1), rng.uniform(.6, 1.) * (1 - .12 * i), 3); x += L + rng.uniform(-.004, .008)
    for sg in (1, -1):
        M = lambda p: np.asarray(p) * [sg, 1]
        line(out[1], M(bez([.0055, .311], [.0078, .318], [.007, .327])), .9, 3.5)
        line(out[1], M(bez([.004, .303], [.008, .3], [.011, .296])), .5, 3)
        o = np.array([.046, .2995])
        for a in np.radians(np.linspace(-48, 30, 6) + rng.normal(0, 5, 6)):
            d = np.array([np.cos(a), np.sin(a)]); L = rng.uniform(.008, .014)
            line(out[2], M(bez(o + d * .003, o + d * (.003 + L * .5) + [0, .0008], o + d * (.003 + L))), rng.uniform(.5, .9), 2.5)
        for k, dy in enumerate((0., .0035, .007)):
            line(out[2], M(bez([.022, .2935 - dy], [.032, .2895 - dy], [.043, .2935 - dy])), .7 - .2 * k, 2.5)
        line(out[2], M(bez([.0195, .264], [.031, .246], [.0325, .222])), 1., 6)
        line(out[3], M(bez([.0265, .229], [.030, .220], [.029, .210])), .6, 4)
    line(out[1], bez([-.007, .306], [0, .3045], [.007, .306]), .6, 3)
    for x in np.linspace(-.02, .02, 13) + rng.normal(0, .0008, 13):
        line(out[3], bez([x, .2415 - abs(x) * .2], [x * 1.05, .245], [x * 1.1, .249 - abs(x) * .2], 8), rng.uniform(.3, .6), 2)
        line(out[3], bez([x, .2225 + abs(x) * .2], [x * 1.05, .219], [x * 1.1, .216 + abs(x) * .2], 8), rng.uniform(.2, .5), 2)
    return [blur(o, s * px * .5) for o, s in zip(out, (1.3, 1.5, 1.6, 1.2))]


def brow_shape(F, thick=1., arch=1., lift=0., tilt=0., length=1.):
    """Density of a drawn brow."""
    u = (F.ax - .011) / (.046 * length); uc = np.clip(u, 0, 1)
    cy = .3165 + lift + .0045 * arch * np.sin(np.pi * uc ** 1.3) - .003 * uc + tilt * (uc - .4) * .01
    th = .0042 * thick * (1 - .7 * uc ** 1.5)
    return f32(sstep(th * 1.2, th * .4, np.abs(F.y - cy)) * sstep(-.03, .15, u) * sstep(1.03, .85, u) * F.front)


def brow_hairs(F, dens, seed, n=2600, L=1.):
    """Fine hairs growing along a brow whose density is given."""
    S = F.S; px = F.px; rng = np.random.default_rng(seed)
    ys, xs = np.nonzero(dens > .08)
    if not len(ys): return np.zeros((S, S), np.float32)
    p = dens[ys, xs].astype(float) ** 1.5; k = rng.choice(len(ys), n, p=p / p.sum()); y, x = ys[k], xs[k]
    X, Y = F.x[y, x].astype(float), F.y[y, x].astype(float); sg = np.sign(X); u = np.clip((np.abs(X) - .011) / .046, 0, 1)
    # where in the thickness of the brow each root lies
    out = np.zeros((S, S), np.float32); cy = np.zeros(n)
    for s in (1, -1):
        m = sg == s
        if m.sum() < 10: continue
        co = np.polyfit(u[m], Y[m], 2, w=dens[y[m], x[m]]); cy[m] = np.polyval(co, u[m])
    w = np.clip((Y - cy) / .004, -1.3, 1.3)
    a = np.radians(72 - 62 * np.clip(u / .28, 0, 1) ** .8 - 26 * w - 16 * u + rng.normal(0, 8, n))
    ln = .0065 * L * (.75 + .4 * np.sin(np.pi * u) - .25 * u) * rng.uniform(.6, 1.2, n); v = rng.uniform(.35, .9, n)
    t = np.linspace(-.3, .7, 5)
    for i in range(n):
        aa = a[i] - .3 * t; pts = np.stack([X[i] + sg[i] * np.cos(aa) * ln[i] * t, Y[i] + np.sin(aa) * ln[i] * t], 1)
        q = to_tex(S, pts)
        if (q < 0).any() or np.ptp(q, 0).max() > 60 * px: continue
        cv2.polylines(out, [(q * 8).astype(np.int32)], False, float(v[i]), max(1, int(px * .8)), cv2.LINE_AA, 3)
    return out


@functools.lru_cache(None)
def lip_lines(S):
    """Irregular fine creases across the lips."""
    F = fields(S); rng = np.random.default_rng(8); out = np.zeros((S, S), np.float32)
    k = np.where((F.ax < .03) & (np.abs(F.y - .232) < .012) & (F.z > .11)); x, y = F.x[k], F.y[k]; v = np.zeros(len(x))
    for x0 in np.cumsum(rng.uniform(.0009, .0022, 60)) - .03:
        if x0 > .03: break
        for up in (0, 1):
            lean, amp = rng.normal(0, .15), rng.uniform(.3, 1.); cy = .232 + (.004 if up else -.004) + rng.normal(0, .001)
            v -= ((y > .232) == bool(up)) * amp * np.exp(-((x - (x0 + lean * (y - cy))) / .00035) ** 2) * np.exp(-((y - cy) / .0035) ** 2)
    out[k] = v; return out - blur(out, 3 * S / 1024)


# ------------------------------------------------------------------ the whole skin
def hc(h): return lin(hexc(h))


def stock_skin(F, tone, even=.7):
    """The stock skin brought to a tone. Away from the features its broad colouring is evened out."""
    st = stock(F.S); Z = zones(F.S); ck = Z['cheek'] > .5
    a, b = np.median(st['col'][ck], 0), np.median(st['dark'][ck], 0)
    t = float(np.clip((np.log(L_(a)) - np.log(L_(tone))) / (np.log(L_(a)) - np.log(L_(b))), 0, 1))
    c = f32(np.exp(mix(np.log(st['col'] + 1e-4), np.log(st['dark'] + 1e-4), t))); c = c * (tone / np.median(c[ck], 0))
    plain = f32((Z['feat'] < .3) & (F.ext > .5))
    broad = spread(c, plain, 20 * F.px)
    k = np.clip(tone / (broad + 1e-4), .6, 1.8) ** (even * (1 - .6 * np.clip(blur(Z['feat'], 8 * F.px), 0, 1)))[..., None]
    c = c * k
    # blood shows in the ears
    return f32(c * mix(np.ones(3), np.array([1.02, .86, .84]), np.clip(F.ears, 0, 1)[..., None]))


def compose(F, spec, col=None, conf=None):
    """Returns albedo (sRGB), normal xy, roughness, cavity, micro-detail share, and the tone of the neck."""
    S, px = F.S, F.px; Z = zones(S); st = stock(S); seed = zlib.crc32(spec['id'].encode()) % 10000
    ck = Z['cheek'] > .5; lips = Z['lips']; upper = Z['upper']; alien = spec.get('alien', 0)
    n1, n2 = n3(F, 40, seed), n3(F, 150, seed + 1, 2)
    if col is None:
        tone = hc(spec.get('tone', '#c49a84')); c = stock_skin(F, tone); conf = np.zeros((S, S), np.float32)
    else:
        tone = np.median(col[ck & (conf > .5)], 0)
        base = stock_skin(F, tone)
        # carry the photograph's colouring outward over the stock skin
        # shade left on the flanks of the face is lifted before it is carried outward
        plainm = f32((conf > .5) & (Z['feat'] < .3) & (Z['beard'] < .5))
        lowf = L_(mblur(col, plainm, 24 * px)) / L_(tone)
        flank = f32(sstep(.035, .06, F.ax) * (1 - Z['feat']))
        col = col * mix(1, np.clip(lowf, .7, 1.3) ** -.6, flank)[..., None]
        good = f32((conf > .6) & (Z['feat'] < .3) & (F.ears < .2))
        if spec.get('bearded'): good = good * (1 - np.clip(Z['beard'] * 2, 0, 1))
        r = np.log((mblur(col, good, 5 * px) + .01) / (blur(base, 5 * px) + .01))
        far = blur(good, 50 * px)
        r = spread(np.clip(r, -.45, .45), good, 10 * px) * sstep(0, .3, far)[..., None]
        fillc = base * np.exp(r)
        w = blur(f32(conf), 5 * px); w = mix(w * sstep(.1, .9, w), np.minimum(blur(f32(conf), 2 * px), blur(f32(conf), 1 * px) + .2), np.clip(blur(Z['feat'], 4 * px) * 1.5, 0, 1))
        c = mix(fillc, col, w[..., None])
        # lips take their own colour where the photograph could not see
        seen = f32((lips > .6) & (conf > .6) & (F.dlip > .003))
        if seen.sum() > 50:
            lc = spread(col, seen, 4 * px); inner = f32(np.clip(blur(F.lips, 1.5 * px) * 1.5, 0, 1) * sstep(.006, .003, F.dlip))
            c = mix(c, lc, (inner * (1 - w))[..., None])
    c = f32(c)
    # ---- the rims of the lids: the photograph's lashes and eyeball smear here
    rim = f32(sstep(.0045, .0025, F.dlid)) if col is not None else f32(sstep(.003, .0015, F.dlid))
    around = f32((F.dlid > .0045) & (F.dlid < .012))
    lidc = spread(c, around * (1 - Z['browz']), 6 * px)
    c = mix(c, lidc * .92, rim[..., None])
    # lift some of the shade the studio left in the sockets
    clear = spec.get('clear', .7)
    if clear and col is not None:
        sock = blur(f32(sstep(.024, .01, F.dlid) * (1 - .75 * sstep(.008, .014, F.dup) * upper)), 4 * px)
        soft_ = blur(c, 5 * px); want = tone * .8
        k = np.clip(L_(want) / (L_(soft_) + 1e-4), 1, 3.) ** clear
        lifted = c * k[..., None]
        # lifted shade keeps the hue of skin
        lifted = mix(lifted, tone * (L_(lifted) / L_(tone))[..., None], (np.clip(k - 1, 0, 1) * .6)[..., None])
        c = mix(c, lifted, sock[..., None])
    # ---- tone
    if 'tone' in spec and col is not None:
        want = hc(spec['tone']); k = mix(np.ones(3), want / tone, spec.get('tk', 1.)); c = c * k; tone = tone * k
    else:
        # hold exposure near what the renderer expects of skin
        tgt = spec.get('expo', .34 if L_(tone) > .2 else None)
        if tgt: k = (tgt / L_(tone)) ** .7; c = c * k; tone = tone * k
        if col is not None and L_(tone) > .2:
            # studio portraits run cool; lean toward the warmth of the skin the renderer was lit for
            ref = hc('#c09078'); k = (ref / L_(ref)) / (tone / L_(tone)); k = np.clip(k, .8, 1.25) ** spec.get('warm', .6); c = c * k; tone = tone * k
    if 'sat' in spec: c = sat(c, spec['sat']); tone = sat(tone, spec['sat'])
    # lips: the photograph's own, drawn toward a natural colour and given fine creasing
    fem = spec.get('fr') == 'f'; lm_ = f32(lips > .6); deep = float(sstep(.25, .1, L_(tone)))
    mean = np.median(c[lm_ > .5], 0); want = tone * mix(np.array([.88, .62, .64] if fem else [.86, .68, .68]), np.array([.95, .78, .84]), deep)
    want = mix(want, mean * np.clip(L_(want) / L_(mean), .85, 1.2), spec.get('lipk', .6))
    seam = .2322 - .0016 * (F.ax / .025) ** 2; inner = g(F.y, seam, .0025); upl = sstep(seam - .001, seam + .001, F.y)
    lines = lip_lines(S)
    det = .18 * np.tanh((L_(c) / (L_(mblur(c, lm_, 8 * px)) + 1e-4) - 1) / .3)
    lc = want * ((1 + det * .8 + .06 * lines - .18 * inner - .06 * upl) * (1 - .15 * sstep(.014, .026, F.ax)))[..., None]
    soft = np.clip(blur(lips, (1.5 if fem else 2.2) * px) * (.6 + .55 * blur(lips, 6 * px)), 0, 1)
    c = mix(c, lc, (soft * (.85 if fem else .75))[..., None])
    # ---- relief, in millimetres
    L = np.log(L_(c) + .02)
    d1 = L - blur(L, 2.5 * px); d2 = blur(L, 2.5 * px) - blur(L, 9 * px)
    calm = f32(sstep(.004, .01, F.dlid) * sstep(.003, .007, F.dlip)) * (1 - .6 * Z['browz']) * F.ext * (1 - .6 * lips)
    rel = spec.get('relief', 1.)
    # the portrait is softer than the texture: bring its own detail forward
    sharp = spec.get('sharp', .5) * conf * calm
    c = c * np.exp(np.clip(d1, -.2, .2) * sharp)[..., None]
    h = (np.clip(d1, -.2, .2) * .4 + np.clip(d2, -.15, .15) * .7) * calm * rel * (.35 + .65 * conf)
    sh = st['h'] - blur(st['h'], 5 * px); sh = np.tanh(sh / .012) * (.5 + .5 * Z['tz'] + .3 * F.face) * spec.get('pores', 1.) * calm
    h = h + sh * .07 + lines * lips * .12
    # the stock grain shows faintly in the colour too
    c = c * (1 + sh * .035)[..., None]
    rough = .52 + (st['r'] - .42) * .4 - .08 * Z['tz'] + .015 * n2 + spec.get('rough', 0)
    age = spec.get('age', 0)
    if age:
        cr = creases(S, 5 + seed % 3); wob = np.clip(.75 + .5 * n1, .2, 1.3)
        wr = (cr[0] * .8 + cr[1] * .8 + cr[2] + cr[3] * .5) * wob * age * F.ext
        h = h - wr * .9 + st['age'] * 6 * min(age, 1.2) * calm * spec.get('agek', .6)
        c = c * (1 - .22 * np.clip(wr, 0, 1))[..., None]
    # ---- complexion
    rud = spec.get('ruddy', 0)
    if rud:
        m = (F.blob([.042, .27, .1], [.018, .014, .05]) + F.blob([0, .266, .14], [.014, .014, .03]) * .8 + F.ears * .7) * np.clip(.8 + .4 * n1, 0, 1.5)
        c = c * mix(np.ones(3), np.array([1.08, .84, .82]), np.clip(m * rud, 0, 1)[..., None])
    if spec.get('bags'):
        m = F.blob([.031, .289, .11], [.015, .006, .04]) * F.front; c = c * mix(np.ones(3), np.array([.7, .6, .66]), (m * spec['bags'])[..., None])
    if spec.get('spots'):
        sp = sstep(1.7, 2.5, grain(S, 3 * px, seed + 4)) * np.clip(n1 + .3, 0, 1) * F.ext; c = c * mix(np.ones(3), np.array([.72, .6, .5]), (sp * spec['spots'])[..., None])
    if spec.get('freckles'):
        fr_ = sstep(1.9, 2.6, grain(S, 1.2 * px, seed + 3)) * np.clip(F.blob([.02, .278, .12], [.04, .018, .05]) * 1.5, 0, 1); c = c * mix(np.ones(3), np.array([.7, .52, .42]), (fr_ * spec['freckles'])[..., None])
    if spec.get('pallor'): c = sat(c, 1 - spec['pallor']); tone = sat(tone, 1 - spec['pallor'])
    c = c * (1 + .02 * n1 * (1 - conf) + .012 * n2)[..., None]
    hairm = np.zeros((S, S), np.float32)

    # ---- brows
    bz = Z['browz']
    if col is not None:
        ref = spread(c, f32((bz < .05) & (F.dlid > .006) & (F.front > .5) & (F.y > .29)), 10 * px)
        dens = f32(np.clip((1 - L_(c) / (L_(ref) + 1e-4)) * 1.8 - .3, 0, 1) * bz)
        dens = np.maximum(dens, spec.get('browmin', 0) * brow_shape(F, spec.get('bw', 1.)))
    else:
        ref = c.copy(); dens = brow_shape(F, spec.get('bw', 1.), spec.get('arch', 1.), spec.get('by', 0), spec.get('tilt', 0)) * .8
    if alien or spec.get('brow') is False:
        c = mix(c, ref * (1 + .02 * n2)[..., None], np.clip(blur(dens, 3 * px) * 2.5, 0, 1)[..., None]); h = h * (1 - np.clip(bz, 0, 1) * .7); dens = dens * 0
    else:
        sel = dens > .5
        bc = hc(spec['brow']) if spec.get('brow') else (np.median(c[sel], 0) * .75 if sel.sum() > 50 else hc(spec.get('hairc', '#2a201a')))
        if spec.get('brow') and col is not None: c = over(c, bc * 1.3, np.clip(dens * 1.1, 0, 1) * spec.get('browk', .7))
        elif col is None: c = over(c, bc * 1.5, blur(dens, 2 * px) * .55)
        hairs = brow_hairs(F, blur(dens, 1.5 * px), seed, int(1800 * spec.get('bd', 1.)), spec.get('bl', 1.))
        c = over(c, bc, np.clip(hairs * spec.get('bk', .6), 0, 1)); h = h + hairs * .15; hairm = np.maximum(hairm, np.clip(dens + hairs, 0, 1))

    # ---- beard
    bcol = hc(spec.get('beardc', spec.get('hairc', '#2a201a')))
    down = lambda y, x: (F.x[y, x] * 6).astype(float)
    if spec.get('stubble'):
        m = f32(Z['beard'] * spec['stubble'] * np.clip(.8 + .3 * n1, 0, 1.2))
        dots = strokes(S, m, int(90000 * spec['stubble']), 1.6 * px, down, seed + 7)
        c = over(c, mix(tone * [.72, .7, .72], bcol, .2), np.clip(m * .25, 0, 1)); c = over(c, bcol, np.clip(dots * .4, 0, 1))
        h = h + dots * .12; rough = rough + m * .08
    for key, zone in (('beard', Z['beard']), ('tash', Z['tash'])):
        if spec.get(key):
            k = spec[key]; m = f32(np.clip(zone * k, 0, 1))
            hs = strokes(S, m, int((90000 if key == 'beard' else 9000) * min(k, 1.2)), 7 * px, down, seed + 8, max(1, int(px)), .3)
            c = over(c, bcol * .8, np.clip(m * .7, 0, 1)); c = over(c, bcol * 1.25, np.clip(hs * .8, 0, 1)); h = h + hs * .4 + m * .3; hairm = np.maximum(hairm, m)

    # ---- lips and make-up
    if spec.get('lipstick'):
        lm = lips
        if col is not None:   # follow the lips of the photograph
            red = (c[..., 0] - c[..., 1]) / (L_(c) + .02); r0 = np.median(red[ck]); near = blur(f32(F.lips), 4 * px)
            lm = f32(np.clip(mix(lips, sstep(.25, .6, red - r0) * sstep(.05, .3, near), .5), 0, 1)); lm = blur(lm, .8 * px)
        lc = hc(spec['lipstick']); mean = L_(c[lips > .5]).mean()
        c = over(c, lc * np.clip((L_(c) / mean) ** .8, .5, 1.4)[..., None], lm * spec.get('lk', .85)); rough = mix(rough, .36, lm)
    else: rough = mix(rough, .42, lips * .8)
    if spec.get('shadow'):
        m = blur(f32(np.exp(-(F.dup / .011) ** 2) * upper * F.ext * sstep(.012, .022, F.ax)), 3 * px); c = over(c, hc(spec['shadow']), m * spec.get('sk', .4))
    if spec.get('blush'): c = c * mix(np.ones(3), np.array([1.1, .8, .8]), (F.blob([.043, .272, .1], [.016, .012, .05]) * spec['blush'])[..., None])

    if alien: c, h, rough, tone = chalk(F, spec, c, h, rough, tone, seed, n1, n2)

    # ---- lash line, wet rim, caruncle
    liner = spec.get('liner', .25); along = sstep(.002, .009, F.dcorner)
    ln = f32(sstep(.0042 + .002 * liner, .0018, F.dup) * upper * along * F.ext)
    ln2 = f32(g(F.dlo, .0024, .0011) * (1 - upper) * along * F.ext)
    c = over(c, mix(tone * [.3, .23, .22], hc('#1a1210'), min(liner, 1)), np.clip(ln * (.45 + liner) + ln2 * (.12 + .4 * liner), 0, 1))
    wetc = mix(tone, hc('#b36b63') * (.6 + .45 * srgb(tone).mean()), .55) if not alien else tone * .55
    wet = f32(np.exp(-(F.dlo / .0014) ** 2) * (1 - upper)); c = over(c, wetc, wet * .55)
    car = f32(np.exp(-(F.dcorner / .0028) ** 2)); c = over(c, wetc * .9, car * .6)
    rough = mix(rough, .2, np.maximum(wet, car))
    # inside the lips and the nostrils
    inl = f32(sstep(.002, .0003, F.dlip)); c = c * (1 - .35 * inl)[..., None]
    nost = f32(sstep(.9, .6, F.ao) * F.blob([.008, .258, .13], [.008, .008, .012])); c = c * (1 - .6 * np.clip(nost * 1.5, 0, 1))[..., None]

    # ---- scalp
    if spec.get('hairc') is not None:
        hm = scalp(F, spec.get('fr', 'm'), spec)
        m = f32(sstep(-.006, .018, hm + n1 * .0012 + n2 * .0008) * (1 - np.clip(F.ears * 2, 0, 1)) * spec.get('scalp', .92))
        hcol = hc(spec['hairc']); hs = strokes(S, m, 50000, 9 * px, lambda y, x: np.full(len(y), np.pi) + (F.x[y, x] * 10), seed + 9, max(1, int(px)))
        c = over(c, hcol * (.85 + .35 * hs)[..., None], np.clip(m * (.9 + .2 * hs), 0, 1)); h = h + hs * m * .3; hairm = np.maximum(hairm, m)
    for fn in spec.get('paint', []): c, h, rough = fn(F, c, h, rough)
    rough = mix(rough, .7, np.clip(hairm, 0, 1))

    # ---- finish
    c = c * (1 - (1 - F.ao) * spec.get('aok', .4))[..., None]
    neckc = tone * .95
    foot = f32(sstep(.175, .14, F.y)); c = mix(c, neckc, foot[..., None]); h = h * (1 - foot)
    c = over(c, hc('#3a1514'), F.sock); c = over(c, wetc * .7, f32(F.inside) * (1 - F.sock) * .9)
    # fine relief is kept for the face; elsewhere it would cost more than it shows
    keepf = blur(f32(np.clip(F.face * 1.5 + F.front * .5, 0, 1)), 10 * px)
    h = f32(h * F.ext * (.35 + .65 * keepf) * (1 - .8 * np.clip(hairm - (bz > .1), 0, 1)))
    # slope from millimetres of height over metres of skin
    gy, gx = np.gradient(blur(h, .6)); kk = .001 / F.texel * spec.get('nk', 1.)
    nrm = norm(np.dstack([-gx * kk, gy * kk, np.ones_like(h)]))[..., :2]
    cav = np.clip(.5 + (h - blur(h, 3 * px)) * 1.4, 0, 1)
    micro = np.clip((1 - hairm) * (1 - lips * .8) * sstep(.002, .006, F.dlid) * F.ext * (.6 + .4 * Z['tz'] + .3 * F.face), 0, 1)
    return dict(col=srgb(c), nrm=f32(nrm), rough=f32(np.clip(rough, .08, 1)), cav=f32(cav), micro=f32(micro), oil=f32(Z['tz'] * (1 - hairm)), neck=srgb(neckc), h=h)
