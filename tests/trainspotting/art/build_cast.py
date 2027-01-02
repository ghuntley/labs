"""Builds the cast: Rocketbox bodies and heads on the shared skeleton, recoloured and
dressed with modelled garments (coats, cloaks, cassocks, scarves, caps).
python build_cast.py SRC OUT [ids...]"""
import io, os, sys, json, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import BONES, TRACKS, PARENT, BI, map_bone, tpose, norm
from pack import Pack
from cast import CAST, ANIMALS
if os.environ.get('CAST'):
    import importlib.util
    _s = importlib.util.spec_from_file_location('xcast', os.environ['CAST']); _m = importlib.util.module_from_spec(_s); _s.loader.exec_module(_m); CAST, ANIMALS = _m.CAST, {}
import face as faces
import wardrobe, groom, locks, wear, beasts

SRC, OUT = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
MORPHS = ['blink', *faces.MIX, 'lookL', 'lookD']


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.


def img(path, size, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255


def webp(a, q=80, cap=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5, **({'alpha_quality': 60} if a.shape[2] == 4 else {}))
        if not cap or b.tell() <= cap * 1000 or q <= 40: break
        q -= 8
    return np.frombuffer(b.getvalue(), np.uint8)


def tidy(p):
    """Flattens whatever of a texture no triangle uses, which saves bytes."""
    if p.col is None or p.col.shape[0] != p.col.shape[1]: return
    S = p.col.shape[0]; im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    P = np.stack([p.uv[:, 0] * S, (1 - p.uv[:, 1]) * S], 1)
    for tri in p.t: d.polygon([tuple(q) for q in P[tri]], fill=255)
    hit = np.asarray(im) > 0
    if not hit.any(): return
    dist, ix = ndimage.distance_transform_edt(~hit, return_indices=True)
    c = p.col[ix[0], ix[1]]; far = dist > max(4, S // 64)
    c[far] = np.median(p.col[hit], 0); p.col = c
    if p.nor is not None:
        N = p.nor.shape[0]; f2 = up(far.astype(np.float32), N) > .5; p.nor = p.nor.copy(); p.nor[f2] = [.5, .5, .8]


def lum(a): return a[..., :3] @ np.array([.3, .59, .11], np.float32)


def recolor(a, mask, col, contrast=1.0, amt=1.0):
    """Replace hue, keep shading."""
    m = mask[..., None] if mask.ndim == 2 else mask
    w = m[..., 0]
    if w.sum() < 1: return a
    L = lum(a); mean = (L * w).sum() / w.sum()
    sh = np.clip(1 + (L / max(mean, .03) - 1) * contrast, 0.25, 2.2)[..., None]
    c = hexc(col) * sh
    return a * (1 - m * amt) + c * m * amt


def dye(a, mask, col, contrast=1.0, amt=1.0, where=None):
    """Recolours hair, keeping the strands without burning out the lights."""
    w = mask if where is None else mask * where
    if w.sum() < 1: return a
    L = lum(a); mean = max((L * w).sum() / w.sum(), .04)
    r = np.log(np.maximum(L, .02) / mean)
    r = r - .5 * ndimage.gaussian_filter(r, a.shape[0] / 30)  # even out broad patches
    base = hexc(col); base = (lum(base) + (base - lum(base)) * .75) * .82
    pale = float(np.clip((lum(base) - .25) / .3, 0, 1))  # grey lifted from black needs gentler contrast
    base = base * (1 - .14 * pale)
    sh = np.exp(np.clip(r * (.8 - .3 * pale) * contrast, -1.1 + .4 * pale, .7 - .2 * pale))[..., None]
    c = base * sh; c = np.where(c > .7, .7 + .2 * np.tanh((c - .7) / .2), c)
    m = (mask * amt)[..., None]
    return a * (1 - m) + c * m


_cache = {}


def load(name):
    if name in _cache: return _cache[name]
    d = dict(np.load(f'{SRC}/npz/{name}.npz'))
    bones = [str(b) for b in d['bones']]
    P = {b[6:]: m[:3, 3] for b, m in zip(bones, d['rest'])}
    R, J, T = tpose(P)
    W = np.zeros((len(d['v']), len(BONES)), np.float32)
    bw = lambda *ns: sum(d['w'][:, bones.index('Bip01 ' + n)] for n in ns if 'Bip01 ' + n in bones) * np.ones(len(d['v']))
    d['face'] = np.stack([bw('LEye', 'REye'), bw('MUpperLip', 'MBottomLip', 'LMouthBottom', 'RMouthBottom', 'LUpperlip', 'RUpperlip'), bw('MTongue')], 1)
    d['P'] = P; faces.prepare(d, f'{SRC}/npz/keys_{name}.npz')
    for i, b in enumerate(bones): W[:, BI[map_bone(b)]] += d['w'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    v = np.zeros_like(d['v']); n = np.zeros_like(d['v'])
    for b in TRACKS:
        w = W[:, BI[b]][:, None]
        v += ((d['v'] - J[b]) @ R[b].T + T[b]) * w; n += (d['n'] @ R[b].T) * w
    d.update(P=P, T=T, W=W, tv=v, tn=norm(n), mats=[str(m) for m in d['mats']], dir=f'{SRC}/rb/{name}')
    _cache[name] = d
    return d


class Part:
    def __init__(s, v, n, uv, t, W, col=None, nor=None, kind='body', k=None):
        s.v, s.n, s.uv, s.t, s.W, s.col, s.nor, s.kind, s.k = v.copy(), n.copy(), uv.copy(), t.copy(), W.copy(), col, nor, kind, k or {}


def sub(d, pred, size, kind, nsize=None, morph=False):
    ids = [i for i, m in enumerate(d['mats']) if pred(m)]
    if not ids: return None
    i = ids[0]; t = d['t'][d['m'] == i]; t = t[~d['jewel'][t].any(1)]
    u, inv = np.unique(t, return_inverse=True)
    m = d['mats'][i]
    cp = f"{d['dir']}/{m}_color.tga"; npath = f"{d['dir']}/{m}_normal.tga"
    col = img(cp, size, 'RGBA' if kind == 'hair' else 'RGB') if os.path.exists(cp) else np.full((8, 8, 3), .1, np.float32)
    nor = img(npath, nsize or size // 2) if os.path.exists(npath) and kind != 'hair' else None
    k = {mm: d['k_' + mm][u].astype(float) for mm in MORPHS if 'k_' + mm in d} if morph else {}
    p = Part(d['tv'][u], d['tn'][u], d['uv'][u], inv.reshape(-1, 3), d['W'][u], col, nor, kind, k)
    sp = f"{d['dir']}/{m}_specular.tga"
    p.spec = img(sp, nsize or size // 2).mean(-1) * 255 if os.path.exists(sp) and kind != 'hair' else None
    p.face = d['face'][u]; p.src = col; p.mouth = d['mouth'][u]
    return p


def gloss(spec, mask=None):
    """Specular strength from the source, 0..1, judged against the rest of the same map."""
    v = spec[mask] if mask is not None and mask.sum() > 50 else spec[spec > 0]
    if v.size < 50: return np.full_like(spec, .5)
    lo, hi = np.percentile(v, [10, 97]); return np.clip((spec - lo) / max(hi - lo, 6), 0, 1)


def finish(p, rough=None, skin=None):
    """Packs roughness into the blue of the normal map and keeps, per vertex, how much of it is skin."""
    if p.kind == 'hair': return
    N = p.nor.shape[0] if p.nor is not None else 256
    if p.nor is None: p.nor = np.full((N, N, 3), [.5, .5, 1.], np.float32)
    spec = p.spec if p.spec is not None else np.zeros((N, N), np.float32)
    if rough is None:  # kit and helmets: webbing, leather and the odd buckle
        rough = .85 - .5 * np.clip((spec - 10) / 90, 0, 1)
    p.nor = np.dstack([p.nor[..., :2], np.clip(rough, .05, 1)])
    if skin is not None:
        S = skin.shape[0]; p.skin = skin[np.clip(((1 - p.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((p.uv[:, 0] * S).astype(int), 0, S - 1)]


def raster(p, attr, S):
    """Rasterise a per-vertex attribute (N,C) into UV space."""
    C = attr.shape[1]; out = np.zeros((S, S, C), np.float32); hit = np.zeros((S, S), bool)
    uv = np.stack([p.uv[:, 0] * S, (1 - p.uv[:, 1]) * S], 1)
    for a, b, c in p.t:
        A, B, Cc = uv[a], uv[b], uv[c]
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(A, B), Cc)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(A, B), Cc)).astype(int), S - 1)
        if x1 < x0 or y1 < y0: continue
        den = (B[1] - Cc[1]) * (A[0] - Cc[0]) + (Cc[0] - B[0]) * (A[1] - Cc[1])
        if abs(den) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + .5
        w0 = ((B[1] - Cc[1]) * (xs - Cc[0]) + (Cc[0] - B[0]) * (ys - Cc[1])) / den
        w1 = ((Cc[1] - A[1]) * (xs - Cc[0]) + (A[0] - Cc[0]) * (ys - Cc[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if not m.any(): continue
        val = w0[m, None] * attr[a] + w1[m, None] * attr[b] + w2[m, None] * attr[c]
        out[y0:y1 + 1, x0:x1 + 1][m] = val; hit[y0:y1 + 1, x0:x1 + 1][m] = True
    idx = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return out[idx[0], idx[1]], hit


def wsum(p, names): return p.W[:, [BI[n] for n in names]].sum(1)


LEGS = [b + s for s in 'LR' for b in ('thigh', 'shin', 'foot', 'toe')]
ARMS = [b + s for s in 'LR' for b in ('upperArm', 'foreArm', 'hand', 'thumb', 'fingers', 'fingers2')]
HANDS = [b + s for s in 'LR' for b in ('hand', 'thumb', 'fingers', 'fingers2')]
FEET = [b + s for s in 'LR' for b in ('foot', 'toe')]


def up(a, S): return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((S, S), Image.BILINEAR))


def skinlike(a, ref):
    """Distance in chroma from a reference skin colour."""
    s = a.sum(-1, keepdims=True) + 1e-3; c = a / s; r = ref / ref.sum()
    d = np.linalg.norm(c - r, axis=-1)
    return np.clip(1 - (d - .035) / .04, 0, 1) * np.clip((lum(a) - lum(ref) * .45) / .1, 0, 1)


def skin_of(p):
    hand = wsum(p, HANDS) > .9
    uv = p.uv[hand]; S = p.col.shape[0]
    px = p.col[np.clip(((1 - uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((uv[:, 0] * S).astype(int), 0, S - 1), :3]
    return np.median(px, 0)


def face_skin(d):
    """The colour of a head's cheeks."""
    if 'cheek' not in d: d['cheek'] = cheek(d)
    return d['cheek']


def cheek(d):
    h = sub(d, lambda m: m.endswith('_head'), 256, 'head', 64); q = h.v - groom.frame(d)
    s = (np.abs(np.abs(q[:, 0]) - .04) < .015) & (np.abs(q[:, 1] + .035) < .015) & (q[:, 2] > -.01)
    if s.sum() < 3: s = (np.abs(q[:, 0]) < .03) & (np.abs(q[:, 1] - .045) < .012) & (q[:, 2] > 0)
    return np.median(wardrobe.sample(h.col, h.uv[s]), 0)


def jacket(p):
    """Vertices of the largest piece of the body's texture over the torso."""
    lab = faces.islands(p.uv * 8000, p.t, len(p.v)); torso = (wsum(p, ARMS) < .3) & (wsum(p, LEGS) < .3)
    return lab == np.bincount(lab[torso]).argmax()


def rehem(p, K, to, flare=0., top=.9):
    """Takes the hem of a skirt up or lets it down to height `to`, easing it out below the hip."""
    j = K.vreg == wardrobe.RI['low']
    if not j.any(): return
    v = p.v; hem = v[j, 1].min(); s = np.clip((top - v[:, 1]) / (top - hem), 0, 1) * j
    cz = v[j, 2].mean(); v[:, 1] += (to - hem) * s
    k = 1 + flare * s ** 1.2; v[:, 0] *= k; v[:, 2] = cz + (v[:, 2] - cz) * (1 + (k - 1) * 1.2)


def lengthen(p, d, drop=.25, flare=.12):
    """Lets a jacket down into a longer coat, cut from the same cloth."""
    j = jacket(p); v = p.v; hip = d['T']['hips'][1]; hem = v[j, 1].min(); top = hip + .12
    s = np.clip((top - v[:, 1]) / (top - hem), 0, 1) * j
    cz = v[j & (s > .5), 2].mean()
    v[:, 1] -= drop * s
    k = 1 + flare * s ** 1.3
    v[:, 0] *= k; v[:, 2] = cz + (v[:, 2] - cz) * (1 + (k - 1) * 1.3)
    # the tails swing with the legs beneath them
    side = np.clip(.5 + v[:, 0] / .16, 0, 1); f = .75 * s
    W = p.W * (1 - f)[:, None]; W[:, BI['thighL']] += f * side; W[:, BI['thighR']] += f * (1 - side); p.W = W


def dress_body(p, d, o, skin_new=None):
    S = p.col.shape[0]; M = 256
    attr = np.concatenate([p.v, wsum(p, LEGS)[:, None], wsum(p, HANDS)[:, None], wsum(p, FEET)[:, None], wsum(p, ARMS)[:, None]], 1)
    R, hit = raster(p, attr, M)
    R = np.stack([up(R[..., i], S) for i in range(7)], -1)
    x, y, z, leg, hand, foot, arm = [R[..., i] for i in range(7)]
    H = d['T']['hips'][1] / .9
    a = p.col; ref = skin_of(p)
    sk = skinlike(a, ref)
    sk = np.maximum(sk * ((arm > .3) | (leg > .3) | (y > 1.3 * H) | o.get('bare', False)), (hand > .5) * 1.)
    if o.get('noskin'): sk = sk * 0 + (hand > .5)
    if o.get('covered'): sk = sk * (hand > .5)
    if o.get('pieces'):  # each piece of the texture is wholly skin, jacket or what is worn below it
        lab = faces.islands(p.uv * 8000, p.t, len(p.v)); lw = wsum(p, LEGS)
        px = p.col[np.clip(((1 - p.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((p.uv[:, 0] * S).astype(int), 0, S - 1), :3]
        kind = np.zeros((len(lab), 2))
        for c in np.unique(lab):
            s = lab == c; mc = np.median(px[s], 0)
            kind[s] = [mc[0] - mc[2] > .15, lw[s].mean() > .5]
        K, _ = raster(p, kind, M); sk = (up(K[..., 0], S) > .5) * 1.; whole = (up(K[..., 1], S) > .5) * 1.
    sk = ndimage.gaussian_filter(sk.astype(np.float32), 1)
    cloth = 1 - sk
    shoe = np.clip((.13 * H - y) / .03, 0, 1)
    low = np.clip((leg - .35) / .3, 0, 1) * (1 - shoe)
    if o.get('pieces'): low = whole * (1 - shoe)
    if o.get('jacket'):  # the jacket is one piece of the texture, however far down the thigh it reaches
        J, _ = raster(p, jacket(p)[:, None].astype(float), M); low = low * (up(J[..., 0], S) < .5)
    if 'waist' in o: low = np.clip((o['waist'] * H - y) / .02, 0, 1) * (1 - shoe) * (arm < .5)
    top = np.clip(1 - low - shoe, 0, 1)
    con = o.get('contrast', .9)
    if o.get('plain'):  # wipe a printed motif off the cloth
        w_ = (top * cloth).astype(np.float32); q = np.where(w_ > .5, lum(a), np.nan); med = np.nanmedian(q); w2 = w_ * (np.abs(lum(a) - med) < .08)
        flat = (ndimage.gaussian_filter(lum(a) * w2, S / 20) / np.maximum(ndimage.gaussian_filter(w2, S / 20), .02))[..., None] * np.ones(3); det = np.clip(lum(a) - ndimage.gaussian_filter(lum(a), 2), -.02, .02)
        a = np.where((top * cloth)[..., None] > .5, flat + det[..., None], a)
    if 'top' in o:
        tm = top * cloth
        if 'keep' in o:  # keep light shirt / dark details
            L = lum(a); lo, hi = o['keep']; tm = tm * ((L > lo) & (L < hi))
        a = recolor(a, tm, o['top'], con)
    if 'low' in o: a = recolor(a, low * cloth, o['low'], con)
    if 'shorts' in o:  # plain dark shorts in place of the racing kit
        m = ndimage.gaussian_filter(((y > .5 * H) & (y < 1.15 * H) & (arm < .3) & (a[..., 0] - a[..., 2] < .1)).astype(np.float32), 1)
        a = recolor(a, m, o['shorts'], .35); sk = sk * (1 - m); cloth = 1 - sk
    if 'vest' in o:
        gapv = .012 + .05 * np.clip((y / H - 1.3) / .15, 0, 1)
        vm = ((arm < .25) & (y > .97 * H) & (y < 1.5 * H) & (np.abs(x) < d['T']['upperArmL'][0] * .92) & ~((z > 0) & (np.abs(x) < gapv))).astype(np.float32)
        vm = ndimage.gaussian_filter(vm, 1.2)
        a = recolor(a, vm, o['vest'], .12)
        # the jersey showing in the opening of the jerkin, without the source's pale facing
        op = ((arm < .25) & (y > .97 * H) & (z > 0) & (np.abs(x) < gapv + .01)).astype(np.float32)[..., None]
        L = lum(p.src); a = a * (1 - op) + hexc(o['top']) * np.clip(.9 + (L - ndimage.gaussian_filter(L, S / 60)) * 1.2, .75, 1.05)[..., None] * op
        fz = ndimage.gaussian_filter(np.random.default_rng(5).random((S, S)).astype(np.float32), S / 300); fz = (fz - fz.mean()) / fz.std()
        edge = np.clip(1 - np.abs(ndimage.gaussian_filter(vm, S / 150) - .6) * 4, 0, 1)
        a = a * (1 + (fz * .035 - edge * .2)[..., None] * vm[..., None])
    if 'sleeve' in o:  # paint sleeves over bare arms
        m = sk * (arm > .3) * (np.abs(x) < d['T']['handL'][0] - .02)
        a = recolor(a, m, o['sleeve'], .5)
    if 'socks' in o:
        m = ((leg > .5) & (y < o.get('sockh', .5) * H) & (y > o.get('sockb', .07))).astype(np.float32) * np.maximum(sk, o.get('sockall', 0))
        if o.get('pieces'):  # knitted socks drawn up over the whole of the lower leg
            gx = np.mgrid[0:S, 0:S][1] / S; rib = .94 + .06 * np.sin(gx * 6.283 * 160)
            L = lum(p.col); sh = np.clip(.85 + (L - ndimage.gaussian_filter(L, S / 80)) * 1.5, .7, 1.1)
            m = ndimage.gaussian_filter(m, 1)[..., None]; a = a * (1 - m) + hexc(o['socks']) * (rib * sh)[..., None] * m
        else: a = recolor(a, ndimage.gaussian_filter(m, 1), o['socks'], .5)
    if 'shoe' in o: a = recolor(a, np.clip((.15 * H - y) / .02, 0, 1) * (leg > .5), o['shoe'], .4)
    if skin_new is not None:
        g = np.clip(skin_new / np.maximum(ref, .05), .3, 2.5)
        a = a * (1 - sk[..., None]) + a * g * sk[..., None]
    bare = sk.copy()
    if 'sleeve' in o: bare = bare * ~((arm > .3) & (np.abs(x) < d['T']['handL'][0] - .02))
    if 'socks' in o: bare = bare * ~((leg > .5) & (y < o.get('sockh', .5) * H) & (y > .07))
    if o.get('pieces'):  # the body beneath a skirt is never seen
        lab = faces.islands(p.uv * 8000, p.t, len(p.v)); lw = wsum(p, LEGS)
        px = p.src[np.clip(((1 - p.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((p.uv[:, 0] * S).astype(int), 0, S - 1), :3]
        gone = np.zeros(len(lab), bool)
        for c in np.unique(lab):
            s = lab == c
            if lw[s].mean() > .5 and p.v[s, 1].min() > .4: gone[s] = True
        p.t = p.t[~gone[p.t].all(1)]
    mud = np.zeros((S, S), np.float32)
    if o.get('dirt'):
        rng = np.random.default_rng(3); nz = up(ndimage.gaussian_filter(rng.random((128, 128)), 3), S)
        nz = (nz - nz.mean()) / nz.std()
        m = np.clip((.7 * H - y) / .6 + nz * .25, 0, 1) * o['dirt']; mud = m
        a = a * (1 - m[..., None]) + hexc('#4a3a2a') * (.6 + lum(a)[..., None]) * m[..., None]
    if o.get('knit'):  # the ribs of a heavy sweater and the wales of corduroy
        gy, gx = np.mgrid[0:S, 0:S] / S
        rib = np.sin(gx * 6.283 * 110) * .5 + .5; wale = np.sin(gx * 6.283 * 80) * .5 + .5
        fz = ndimage.gaussian_filter(np.random.default_rng(9).random((S, S)).astype(np.float32), 1.2); fz = (fz - fz.mean()) / fz.std()
        red = np.clip((p.src[..., 0] - p.src[..., 1] - .15) * 8, 0, 1)  # the source's red jersey, wherever its edges run
        red = np.maximum(red, (arm > .3) * (np.abs(x) < d['T']['handL'][0] - .005) * (hand < .5))
        L = lum(p.src); sh = np.clip(1 + (L - ndimage.gaussian_filter(L, S / 40)) * 2.5, .7, 1.3)[..., None]
        a = a * (1 - red[..., None]) + hexc(o['top']) * sh * red[..., None]; bare = bare * (1 - red); cloth = np.maximum(cloth, red); top = np.maximum(top, red); low = low * (1 - red)
        # close the zip: a plain knitted front
        front = ((np.abs(x) < .05) & (z > 0) & (top > .5)).astype(np.float32); front = ndimage.gaussian_filter(front, 2)
        sm = ndimage.gaussian_filter(a, (S / 60, S / 60, 0)); a = a * (1 - front[..., None]) + (hexc(o['top']) * .5 + sm * .5) * front[..., None]
        if p.nor is not None:
            fm = up(front, p.nor.shape[0])[..., None]; p.nor = p.nor * (1 - fm) + np.array([.5, .5, 1.]) * fm
        k = (rib - .5) * .07 * top * cloth + (wale - .5) * .1 * low * cloth + fz * .04 * cloth
        a = a * (1 + k[..., None])
    p.col = a
    # roughness: wool and cotton matt, leather shoes and belts glossier, skin in between
    N = p.nor.shape[0] if p.nor is not None else 256
    spec = p.spec if p.spec is not None else np.full((N, N), 10, np.float32)
    b, sh, md = up(bare.astype(np.float32), N), up((shoe * (leg > .3)).astype(np.float32), N), up(mud.astype(np.float32), N)
    g = gloss(spec, (b < .5) & (spec > 0)); hard = np.clip((spec - 30) / 50, 0, 1)
    base = o.get('rough', .82)
    r = base - .14 * g - .3 * hard * (0 if o.get('knit') or o.get('shorts') else 1)
    r = r * (1 - sh) + (.55 - .22 * g) * sh
    r = r * (1 - b) + (.58 - .14 * gloss(spec, b > .5)) * b
    finish(p, r + (.95 - r) * md, b)


def dress_head(p, hair, d, o):
    S = p.col.shape[0]; M = 256
    R, hit = raster(p, p.v, M)
    R = np.stack([up(R[..., i], S) for i in range(3)], -1)
    hitS = up(hit.astype(np.float32), S) > .5
    eye = d['P']['LEye']; nose = d['P']['MNose']
    x, y, z = R[..., 0] - 0, R[..., 1] - eye[1], R[..., 2] - eye[2]
    a = p.col
    face = (np.abs(np.abs(x) - .04) < .012) & (np.abs(y + .035) < .01) & (z > -.01) & hitS
    skin = np.median(a[face], 0) if face.sum() > 10 else np.array([.8, .6, .5])
    # hair: differs from skin, or lies on the scalp
    scalp = np.clip((y - .075) / .02, 0, 1)
    back = np.clip((-z - .11) / .03, 0, 1) * np.clip((y + .13) / .03, 0, 1)
    side = np.clip((np.abs(x) - .075) / .015, 0, 1) * np.clip((y - .03) / .02, 0, 1)
    zone = np.maximum(np.maximum(scalp, back), side)
    zone = np.maximum(zone, (y < -.12) * (z < -.08))
    zone = np.maximum(zone, ((np.abs(x) > .085) & (y < .0)) * 1.)
    nonskin = 1 - skinlike(a, skin)
    near = ((y > .03) | (z < -.07) | (np.abs(x) > .07)).astype(np.float32)
    # hair is darker than skin or off its hue; judge it over a neighbourhood so that highlights count too
    L0 = lum(a); dark = np.clip((lum(skin) * .72 - L0) / (lum(skin) * .25), 0, 1)
    hairy = np.maximum(nonskin, dark).astype(np.float32)
    broad = ndimage.gaussian_filter(hairy, S / 90)
    hm = np.maximum(zone * np.maximum(np.clip((broad - .25) / .3, 0, 1), o.get('hairall', .0)), np.clip((np.maximum(broad, hairy * .8) - .35) / .3, 0, 1) * near)
    hm = ndimage.gaussian_filter(np.maximum(hm, zone * hairy).astype(np.float32), S / 400)
    hm = np.clip((hm - .2) / .5, 0, 1)
    # carry the mask a little way past each island so that no pale rim shows at the seams
    ix = ndimage.distance_transform_edt(~hitS, return_distances=False, return_indices=True)
    hm = np.where(hitS, hm, hm[ix[0], ix[1]])
    inner = (~hitS) & (np.arange(S)[None, :] < S * .4) & (np.arange(S)[:, None] > S * .55)
    inner = inner | ((np.arange(S)[None, :] < S * .36) & (np.arange(S)[:, None] > S * .72))
    hm[inner] = 0
    if 'w' in o:
        # hair only where hair grows. Eyes and the inside of the mouth are small pieces of their own.
        lab = faces.islands(p.uv * 8000, p.t, len(p.v)); cnt = np.bincount(lab)
        small = (cnt[lab] < 400) & (np.abs(p.v[:, 0]) < .06) & (p.v[:, 1] < eye[1] + .03) & (p.v[:, 1] > eye[1] - .12) & (p.v[:, 2] > eye[2] - .08)
        I_, _ = wardrobe.raster_ids(p.uv, p.t, small[p.t[:, 0]].astype(int), S)
        inner = I_ > 0
        hm = groom.hair_mask(a, x, y, z, hitS & ~inner, skin, o) * ~inner
        hm = np.where(hitS, hm, hm[ix[0], ix[1]]) * ~inner
    if o.get('wig') and 'w' in o:
        # under a borrowed head of hair the wearer's own is shaved back, so that no second hairline shows
        keep = groom.scalp_mask(x, y, z, o.get('under', .012)); keep = np.where(hitS, keep, keep[ix[0], ix[1]])
        gone = (hm * (1 - keep) * ~inner)[..., None]
        a = a * (1 - gone) + (skin * np.array([.93, .9, .9])) * gone; hm = hm * keep
    bump = None
    if o.get('cut'):
        a, hm, bump = locks.paint_scalp(a, p.src, hm * ~inner, x, y, z, hitS & ~inner, skin, o['cut'], p, d); p.locks = True
        a = np.where(inner[..., None], p.src, a); hm = hm * ~inner; bump = bump * ~inner
        if p.nor is not None:
            N = p.nor.shape[0]; bn = locks.normal_from(ndimage.gaussian_filter(up(bump, N), .7), .12)[..., :2] - .5
            p.nor = p.nor.copy(); p.nor[..., :2] = np.clip(p.nor[..., :2] + bn, 0, 1)
    elif 'hair' in o and o.get('tone'):
        a = groom.tone(a, hm * ~inner, o['hair'], o.get('root'), o.get('hc', 1.))
        if hair is not None:
            lash = groom.lashes(hair, d)
            L, _ = raster(hair, lash[:, None].astype(float), 128); hs = hair.col.shape[0]
            m = ((hair.col[..., 3] > .2) & (up(L[..., 0], hs) < .5)).astype(np.float32)
            hc = groom.tone(hair.col[..., :3], m, o['hair'], o.get('root'), o.get('hc', 1.))
            hair.col = np.concatenate([hc, hair.col[..., 3:]], -1)
    elif 'hair' in o:
        dm = hm
        if o.get('hairall'):  # let the dye thin out along the hairline
            dm = hm * np.clip(1.15 - (L0 - lum(skin) * .35) / (lum(skin) * .5), .25, 1)
            dm = np.maximum(dm, hm * np.clip((y - .085) / .02, 0, 1)); dm = np.maximum(dm, hm * back * np.clip(1.3 - (L0 - lum(skin) * .3) / (lum(skin) * .45), 0, 1))
            dm = dm * np.clip((y + .16) / .02, 0, 1)
        a = dye(a, dm, o['hair'], o.get('hc', 1.0), o.get('hamt', 1.0), hitS)
        if hair is not None:
            lash = np.zeros(len(hair.v), bool)
            lash = (np.abs(hair.v[:, 1] - eye[1]) < .02) & (hair.v[:, 2] > eye[2] - .005)
            brow = (hair.v[:, 1] - eye[1] > .0) & (hair.v[:, 1] - eye[1] < .04) & (hair.v[:, 2] > eye[2] - .01) & (np.abs(hair.v[:, 0]) < .062) & ~lash
            L, _ = raster(hair, np.stack([lash, brow], 1).astype(float), 128)
            hs = hair.col.shape[0]; lm = up(L[..., 0], hs); bm = up(L[..., 1], hs)
            m = (hair.col[..., 3] > .1) * (1 - lm)
            k = o.get('hamt', 1.0)
            dyed = dye(hair.col[..., :3], (m > .5).astype(np.float32), o['hair'], .8, 1.0)
            mm = (m * k * (1 - .6 * bm))[..., None]
            hair.col = np.concatenate([hair.col[..., :3] * (1 - mm) + dyed * mm, hair.col[..., 3:]], -1)
    if o.get('curls'):  # short tight curls, dusted pale: the source's own strands, silvered where the light catches them
        rng0 = np.random.default_rng(21)
        def curls(a, m, n, w=None):
            def nz(s): g = ndimage.gaussian_filter(rng0.random((n, n)).astype(np.float32), n / s); return (g - g.mean()) / g.std()
            L1 = lum(a); sel = (m > .5) if w is None else w
            mean, sd = L1[sel].mean(), max(L1[sel].std(), .01)
            fine = (L1 - ndimage.gaussian_filter(L1, n / 80)) / sd; broad = (L1 - mean) / sd
            t = np.clip(.5 + .2 * np.clip(fine, -2, 2) + .1 * np.clip(broad, -2, 2) + .06 * nz(420) + .04 * nz(50), 0, 1)[..., None]
            c = hexc(o['curls'][0]) * (1 - t) + hexc(o['curls'][1]) * t
            return a * (1 - m[..., None]) + c * m[..., None]
        red = np.clip((p.col[..., 0] - p.col[..., 2] - .12) / .1, 0, 1) * np.clip((lum(p.col) - .25) / .12, 0, 1)
        cm = np.where((z < -.05) | (y > .06) | (np.abs(x) > .075), 1 - red, 0) * ~inner
        cm = np.maximum(cm, np.clip((.3 - lum(p.col)) / .1, 0, 1) * (y > .035) * (z > -.06) * hitS)
        cm = np.where(hitS, cm, cm[ix[0], ix[1]]); cm = ndimage.gaussian_filter(cm.astype(np.float32), S / 600) * ~inner
        a = curls(a, cm, S, (cm > .5) & hitS); hm = cm
        lab = faces.islands(p.v * 20000, p.t, len(p.v)); hoop = np.zeros(len(lab), bool)  # take off the hoop earrings
        for c in np.unique(lab):
            s = lab == c; q = p.v[s].mean(0)
            if s.sum() < 150 and abs(q[0]) > .05 and q[1] < eye[1] - .04: hoop[s] = True
        p.t = p.t[~hoop[p.t].any(1)]
        if p.nor is not None:
            N = p.nor.shape[0]; nm = up(hm.astype(np.float32), N)[..., None]
            p.nor = p.nor * (1 - nm * .5) + np.array([.5, .5, 1.]) * nm * .5
        if hair is not None:
            lash = (np.abs(hair.v[:, 1] - eye[1] - .01) < .03) & (hair.v[:, 2] > eye[2] - .01) & (np.abs(hair.v[:, 0]) < .058)
            L, _ = raster(hair, lash[:, None].astype(float), 128); hs = hair.col.shape[0]
            hc = hair.col[..., :3]
            m = ((hair.col[..., 3] > .05) & (up(L[..., 0], hs) < .5)).astype(np.float32)
            # only the strands close to the head stay, to soften its outline
            ctr = np.array([0, eye[1] + .02, eye[2] - .08]); dist, _ = cKDTree(p.v).query(hair.v)
            far = (dist > .012) | (np.linalg.norm(hair.v - ctr, axis=1) > .15)
            hair.t = hair.t[~far[hair.t].any(1) | lash[hair.t].all(1)]
            hair.col = np.concatenate([curls(hc, m, hs), hair.col[..., 3:]], -1)
    if 'skin' in o:
        sm = ((1 - hm) * ~inner)[..., None]
        a = a * (1 - sm) + a * np.array(o['skin']) * sm
    rng = np.random.default_rng(7)
    front = np.clip((z + .06) / .03, 0, 1) * hitS
    if o.get('freckles'):
        f = (rng.random((S, S)) > .985).astype(np.float32); f = ndimage.gaussian_filter(f, S / 500)
        zonef = np.exp(-((y + .025) / .03) ** 2) * np.exp(-(x / .06) ** 2) + .5 * np.exp(-((y - .05) / .015) ** 2)
        m = np.clip(f * 6, 0, 1) * np.clip(zonef, 0, 1) * front * (1 - hm) * .45
        a = a * (1 - m[..., None]) + np.array([.55, .33, .2]) * m[..., None]
    if o.get('age'):
        # deepen creases and hollows
        L = lum(a); det = L - ndimage.gaussian_filter(L, S / 60)
        sm = ((1 - hm) * ~inner)[..., None]
        aged = a + np.clip(det, -.08, .08)[..., None] * .9 * o['age']
        aged = aged * .8 + lum(aged)[..., None] * .2
        hollow = np.exp(-((np.abs(x) - .032) / .02) ** 2 - ((y + .018) / .01) ** 2) * front
        aged = aged * (1 - .18 * o['age'] * hollow[..., None])
        a = a * (1 - sm) + aged * sm
    p.hairy = hm[np.clip(((1 - p.uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((p.uv[:, 0] * S).astype(int), 0, S - 1)]
    F, _ = raster(p, p.face, M); F = np.stack([up(F[..., i], S) for i in range(3)], -1)
    eyeball, lips, tongue = F[..., 0] > .5, np.clip(F[..., 1] * 1.5, 0, 1), F[..., 2] > .5
    painted = np.zeros((S, S), np.float32)
    if o.get('paint'):
        # a mask of greasepaint swirls laid on by hand, mirrored about the nose, the eyes ringed in white
        cols = [hexc(c) * .8 + lum(hexc(c)) * .2 for c in o['paint']]
        def nz(s, seed): g = ndimage.gaussian_filter(np.random.default_rng(seed).random((S, S)).astype(np.float32), S / s); return (g - g.mean()) / g.std()
        n1, n2, n3 = nz(30, 1), nz(140, 2), nz(420, 3)
        ax = np.abs(x) + n1 * .0015; yy = y + n2 * .0005
        er = np.hypot((ax - abs(eye[0])) / 1.3, yy * 1.1); ea = np.arctan2(yy, ax - abs(eye[0]))
        # rays sweeping out from each eye and curling down the cheek
        r = np.hypot(ax - .05, (yy + .05) * .9); ang = np.arctan2(yy + .05, ax - .05)
        sw = np.sin(r * 150 - ang + n1 * .35)
        rays = np.sin(ea * 7 + er * 60 + n1 * .4)
        f = np.where(yy > .012, rays, sw)
        edge = lambda v: np.clip(v * 5, 0, 1)[..., None]
        base = cols[0] * np.ones((S, S, 3))
        k1 = edge((f - .35 + n2 * .08) * .7); k2 = edge((-f - .82 + n2 * .06) * .8)
        base = base * (1 - k1) + cols[1] * k1; base = base * (1 - k2) + cols[2] * k2
        dark = np.clip(1 - (er - .03 + n2 * .001) / .006, 0, 1)[..., None]
        base = base * (1 - dark * .85) + np.array([.07, .06, .06]) * dark * .85
        ring = np.clip(1 - np.abs(er - .02 + n2 * .0005) / .0038, 0, 1); ring = np.clip(ring * 2.5, 0, 1)[..., None]
        base = base * (1 - ring) + np.array([.78, .76, .72]) * ring
        base = base * (1 - lips[..., None] * .8) + np.array([.12, .05, .05]) * lips[..., None] * .8
        L = lum(a); sh = np.clip(L / lum(skin), .3, 1.2)[..., None] ** 1.3
        m = np.clip((y + .118 + n1 * .004) / .012, 0, 1) * np.clip((z + .085) / .025, 0, 1) * (1 - hm) * hitS * ~eyeball * ~tongue
        m = m * np.clip(.9 + n1 * .05 + n3 * .04, .65, .97) * (1 - .5 * np.clip((er - .012) / -.004, 0, 1))
        painted = m.astype(np.float32); m = m[..., None]
        a = a * (1 - m) + base * sh * (.95 + .05 * n3[..., None]) * m
    ctx = dict(x=x, y=y, z=z, S=S, hm=hm, hit=hitS, front=front, skin=skin, lips=lips, eyeball=eyeball, inner=inner | tongue, P=d['P'], F=groom.frame(d), painted=painted, mk=groom.marks(p, d))
    a = groom.paint_face(a, ctx, o); painted = ctx['painted']
    if 'w' in o and not o.get('keepneck'):
        nk = (y < -.1) & hitS & ~inner
        if not o.get('longhair'):
            good = nk & (skinlike(p.src, skin) > .6) & (y > -.17)
            ref = np.median(a[good], 0) if good.sum() > 50 else skin * .95
            ch = p.src / (p.src.sum(-1, keepdims=True) + 1e-3); odd = (np.linalg.norm(ch - skin / skin.sum(), axis=-1) > .05) | (lum(p.src) < lum(skin) * .4) | (y < -.185)
            bad = nk & (y < o.get('necky', -.135)) & odd & ~((hm > .5) & (z < -.1) & (y > -.14))
            bad = ndimage.binary_dilation(bad, iterations=max(2, S // 128)) & nk & (y < o.get('necky', -.135) + .005)
            bm = ndimage.gaussian_filter(bad.astype(np.float32), S / 200)[..., None]
            if bad.any():
                ok = (nk & ~bad).astype(np.float32); q4 = 4; sg = S / 4 / 12
                num = np.stack([ndimage.gaussian_filter((a[..., c] * ok)[::q4, ::q4], sg) for c in range(3)], -1); den = ndimage.gaussian_filter(ok[::q4, ::q4], sg)[..., None]
                fillc = (num + ref * .02) / (den + .02); fillc = np.stack([up(fillc[..., c], S) for c in range(3)], -1)
                a = a * (1 - bm) + fillc * bm
            hm = hm * (1 - bm[..., 0])
            if p.nor is not None:
                nm = up(bm[..., 0], p.nor.shape[0])[..., None]; p.nor = p.nor * (1 - nm) + np.array([.5, .5, 1.]) * nm
    if o.get('throat'):  # lift a painted necklace off the throat
        low = ((y < -.13) & hitS).astype(np.float32)
        odd = (np.abs(lum(a) - ndimage.median_filter(lum(a)[::4, ::4], 9).repeat(4, 0).repeat(4, 1)) > .035) | (nonskin > .3)
        odd = ndimage.binary_dilation(odd & (low > 0) & (hm < .5), iterations=max(2, S // 200))
        keep = (low > 0) & ~odd & (hm < .5); sg = S / 60
        fill = np.stack([ndimage.gaussian_filter(a[..., c] * keep, sg) for c in range(3)], -1) / np.maximum(ndimage.gaussian_filter(keep * 1., sg), 1e-3)[..., None]
        m = ndimage.gaussian_filter(odd * 1., S / 400)[..., None] * (ndimage.gaussian_filter(keep * 1., sg) > .05)[..., None]
        a = a * (1 - m) + fill * m
    mouth = np.zeros((S, S), bool)
    if p.mouth.any():
        Q, _ = raster(p, p.mouth[:, None], M); mouth = up(Q[..., 0], S) > .5
        a = np.where(mouth[..., None], a * np.array([.95, .92, .88]), a)
    p.col = a
    N = p.nor.shape[0] if p.nor is not None else 256
    spec = p.spec if p.spec is not None else np.full((N, N), 15, np.float32)
    dn = lambda q: up(np.asarray(q, np.float32), N)
    sk = np.clip((1 - hm) * ~eyeball * ~tongue * ~mouth, 0, 1)
    skn, hmn = dn(sk), dn(hm)
    g = gloss(spec, skn > .5)
    r = .62 - .22 * g                                  # oilier over brow and nose
    r = r - .12 * dn(lips)
    r = r * (1 - hmn) + ((.85 if o.get('curls') else .6) + .1 * (1 - gloss(spec))) * hmn
    other = np.clip(1 - skn - hmn, 0, 1); r = r * (1 - other) + (.8 - .4 * np.clip((spec - 20) / 60, 0, 1)) * other
    r = np.where(dn(mouth) > .5, .6, r); r = np.where(dn(tongue) > .5, .45, r); r = np.where(dn(eyeball) > .4, .08, r)
    pm = dn(painted); r = r * (1 - pm) + (.5 if o.get('paint') else .8) * pm
    if o.get('cut'):  # the shader reads roughness above .9 on such a head as hair
        hk = np.maximum(hmn, pm) * (dn(mouth) < .5); r = np.minimum(r, .8) * (1 - hk) + .97 * hk
    finish(p, r, skn * (1 - pm * .6))
    return skin


# ---------------------------------------------------------------- garments
def grid(G, closed=True):
    """G: (rows, cols, 3) -> verts, tris, uv"""
    r, c, _ = G.shape
    if closed: G = np.concatenate([G, G[:, :1]], 1); c += 1
    v = G.reshape(-1, 3)
    i = np.arange(r * c).reshape(r, c)
    a, b, cc, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    t = np.concatenate([np.stack([a, d, cc], 1), np.stack([a, cc, b], 1)])
    uv = np.stack(np.meshgrid(np.arange(c) / (c - 1), np.arange(r) / (r - 1)), -1).reshape(-1, 2)
    return v, t, uv


def vnorm(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return norm(n)


def outward(v, t, c):
    n = vnorm(v, t); o = v - c; o[:, 1] = 0
    if (n * o).sum() < 0: t = t[:, ::-1]; n = -n
    return t, n


def garment(v, t, uv, W, col, c=(0, 0, 0), tile=(4, 2)):
    t, n = outward(v, t, np.array(c, float))
    p = Part(v, n, uv * tile, t, W / np.maximum(W.sum(1, keepdims=True), 1e-6), None, None, 'cloth')
    p.tint = hexc(col); return p


def profile(body, y, band=.04, mask=None):
    m = np.abs(body.v[:, 1] - y) < band
    m &= wsum(body, ARMS) < .3
    if mask is not None: m &= mask
    q = body.v[m]
    if len(q) < 4: return .15, .11, 0.
    return np.abs(q[:, 0]).max(), (q[:, 2].max() - q[:, 2].min()) / 2, (q[:, 2].max() + q[:, 2].min()) / 2


def skirt_w(v, top, bot, follow=.55):
    W = np.zeros((len(v), len(BONES)), np.float32)
    s = np.clip((top - v[:, 1]) / (top - bot), 0, 1)
    ang = np.arctan2(v[:, 0], v[:, 2])  # 0 front, +left
    f, b = np.maximum(np.cos(ang), 0), np.maximum(-np.cos(ang), 0)
    l, r = np.maximum(np.sin(ang), 0), np.maximum(-np.sin(ang), 0)
    k = np.clip(s * 1.6, 0, 1)
    W[:, BI['hips']] = 1 - k
    legL = np.clip(.5 + v[:, 0] / .25, 0, 1)
    W[:, BI['thighL']] = k * follow * legL; W[:, BI['thighR']] = k * follow * (1 - legL)
    rest = k * (1 - follow); tot = f + b + l + r
    for nm, w in (('skirtF', f), ('skirtB', b), ('skirtL', l), ('skirtR', r)): W[:, BI[nm]] = rest * w / tot
    return W


def girth(body, y, cz, n=48, band=.035):
    """Distance from the body's axis to its surface, all the way round."""
    q = body.v[(np.abs(body.v[:, 1] - y) < band) & (wsum(body, ARMS) < .3)]
    r = np.zeros(n)
    if len(q) < 8: return None
    k = (np.arctan2(q[:, 0], q[:, 2] - cz) / (2 * np.pi) * n).round().astype(int) % n
    np.maximum.at(r, k, np.hypot(q[:, 0], q[:, 2] - cz))
    ok = r > 0
    if ok.sum() < 6: return None
    i = np.arange(n); r = np.interp(i, i[ok], r[ok], period=n)
    return ndimage.gaussian_filter1d(ndimage.maximum_filter1d(r, 5, mode='wrap'), 1.5, mode='wrap')


def skirt(body, d, col, top=1.0, bot=.45, flare=.08, gap=0., folds=9, amp=.012, pad=.015, follow=.55, rows=14, cols=56, seed=1):
    H = d['T']['hips'][1] / .9; top *= H; bot *= H
    rng = np.random.default_rng(seed); ph = rng.random() * 6
    G = np.zeros((rows, cols, 3)); F = np.zeros((rows, cols)); rx0 = rz0 = 0; held = None
    c0 = profile(body, top)[2]
    for i in range(rows):
        s = (i / (rows - 1)) ** 1.25; y = top + (bot - top) * s
        rx, rz, cz = profile(body, max(y, .3 * H))
        rx0 = max(rx0, rx + pad); rz0 = max(rz0, rz + pad)
        rx, rz = rx0 + flare * s ** 1.2, rz0 + flare * .9 * s ** 1.2
        g = gap * (.3 + s)
        a = np.linspace(g, 2 * np.pi - g, cols) if gap else np.linspace(0, 2 * np.pi, cols, endpoint=False)
        w = np.sin(a * folds + ph) * .7 + np.sin(a * round(folds * 2.3) + ph * 2) * .3
        f = 1 + amp * s * 1.5 * w / max(rx, .1); F[i] = w * s
        ex, ez = np.sin(a) * rx * f, np.cos(a) * rz * f
        # fitted to the waist, easing out to the hanging shape below the hip
        gr = girth(body, y, c0) if s < .6 else None
        if gr is not None: held = gr if held is None else np.maximum(held, gr)
        if held is not None:
            n = len(held); fit = np.interp((a / (2 * np.pi) * n) % n, np.arange(n), held, period=n) + (pad * .3 if i == 0 else pad * .8)
            e = np.clip(s / .45, 0, 1); e = e * e * (3 - 2 * e)
            R = np.hypot(ex, ez); R2 = np.maximum(fit + (R - fit) * e, fit if s < .6 else 0)
            ex, ez = np.sin(a) * R2, np.cos(a) * R2
        G[i] = np.stack([ex, np.full(cols, y), c0 * (1 - s) + ez], 1)
    v, t, uv = grid(G, not gap)
    if not gap: F = np.concatenate([F, F[:, :1]], 1)
    return shaded(garment(v, t, uv, skirt_w(v, top, bot, follow), col, tile=(4, 2 * (top - bot) / .5)), F)


def folds(a, u, n=11, seed=0):
    r = np.random.default_rng(seed).random(3) * 6
    w = a * n + 1.3 * np.sin(a * 2 + r[0]) + .7 * np.sin(a * 3 + r[1]) + u * .8 * np.sin(a + r[2])
    return np.sin(w) * .65 + np.sin(w * 2.1 + r[1]) * .25 + np.sin(a * 5 + r[2]) * .3


def hung(body, d, a, s, bot, out, flare, amp, belly=0., pad=.03, k=.28, seed=0, tuck=0.):
    """One ring of cloth hung from the shoulders: round the neck, down the slope of the shoulders, then falling free.
    Returns the points and how deep each lies in a fold."""
    H = d['T']['hips'][1] / .9; sh = d['T']['upperArmL']; nk = d['T']['neck']
    _, rzc, czc = profile(body, sh[1] - .15); rxh, rzh, czh = profile(body, d['T']['hips'][1])
    ca, sa = np.cos(a), np.sin(a); front = np.maximum(ca, 0)
    y0 = nk[1] - .005 - .05 * front ** 2
    ysh = sh[1] - .02 - .05 * np.abs(ca) ** 1.5
    RX, RZ = max(sh[0] + out, rxh + pad), max(rzc, rzh) + pad
    if s <= k:
        e = s / k; w = e ** .8
        y = y0 + (ysh - y0) * e ** 1.7
        rx, rz, cz = .07 + (RX - .07) * w, .068 + (RZ - .068) * w, nk[2] * (1 - w) + czc * w
        f = folds(a, 0, seed=seed) * amp * .15 * e
    else:
        e = (s - k) / (1 - k); y = ysh + (bot - ysh) * e
        rx = RX - tuck * np.sin(min(1, e * 2) * np.pi / 2) + flare * e ** 1.1; rz = RZ + flare * .8 * e ** 1.1
        cz = czc + (czh - czc) * min(1, e * 3)
        f = folds(a, e, seed=seed) * amp * (.15 + .85 * e ** .9)
    bl = belly * np.exp(-((y - 1.05 * H) / .16) ** 2) * front ** 2
    # a squarer section over the shoulders
    sq = lambda c: np.sign(c) * np.abs(c) ** .85
    return np.stack([sq(sa) * (rx + f), y, cz + sq(ca) * (rz + f) + bl], 1), f / max(amp, 1e-6)


def shaded(p, f):
    p.shade = np.clip(1 + .22 * np.minimum(f, .3).ravel(), .7, 1.1); return p


def cloak(body, d, col, bot=.12, flare=.16, gap=.0, belly=0.):
    """A full cloak from the shoulders, clasped at the throat and hanging outside the arms when they are down."""
    rows, cols = 36, 128; G = np.zeros((rows, cols, 3)); F = np.zeros((rows, cols))
    for i in range(rows):
        s = i / (rows - 1); e = np.clip((s - .2) / .8, 0, 1)
        g = gap * np.clip((s - .36) / .64, 0, 1) ** 1.2  # closed over the breast, parting toward the hem
        lap = .06 * (1 - np.clip(g / .08, 0, 1)) if gap else 0
        a = np.linspace(g - lap, 2 * np.pi - g + lap, cols) if gap else np.linspace(0, 2 * np.pi, cols, endpoint=False)
        G[i], F[i] = hung(body, d, a, s, bot, .08, flare, .04, belly, .045, .2, 3, .02)
        # creases drawn in toward the clasp, and a hem that does not hang quite level
        G[i][:, 1] += e ** 3 * (.018 * np.sin(a * 3 + 1) + .01 * F[i])
        gather = np.exp(-((s - .27) / .1) ** 2) * (np.cos(a) * .5 + .5)
        F[i] = F[i] * 1.3 + .45 * np.sin(a * 19 + s * 7) * gather
        if gap:  # the two front edges overlap a little and turn inward
            G[i][:6, 2] += np.linspace(.008, 0, 6); F[i, :2] -= .5; F[i, -2:] -= .5
    F[-2:] -= .5
    v, t, uv = grid(G, not gap)
    if not gap: F = np.concatenate([F, F[:, :1]], 1)
    W = skirt_w(v, d['T']['hips'][1] + .1, bot, .4)
    up_ = np.clip((v[:, 1] - d['T']['hips'][1]) / .35, 0, 1)
    W *= (1 - up_)[:, None]
    W[:, BI['upperChest']] += up_ * .6; W[:, BI['chest']] += up_ * .4
    p = garment(v, t, uv, W, col, tile=(6, 5))
    hem = np.clip((.45 - v[:, 1]) / .35, 0, 1) * .18  # dust at the hem
    p.shade = np.clip(.92 + .3 * F.ravel() - hem, .55, 1.15)
    out = [p]; nk = d['T']['neck']
    # whatever is worn beneath is drawn in under the cloth
    torso = (1 - np.clip(wsum(body, ARMS), 0, 1)) * np.clip((body.v[:, 1] - .9) / .1, 0, 1)
    neckw = np.clip((body.v[:, 1] - (nk[1] - .1)) / .08, 0, 1)
    body.v[:, 0] = body.v[:, 0] * (1 - torso * (.12 + .3 * neckw)); body.v[:, 2] = nk[2] + (body.v[:, 2] - nk[2]) * (1 - torso * (.15 + .3 * neckw))
    body.v[:, 1] -= torso * neckw * .04
    # a short cowl lying round the neck, and the clasp that holds it
    c = nk + [0, -.004, .012]
    T_ = torus(c, .074, .026, 1.1, 1.04, 64, 14, tilt=.025)
    ang = np.arctan2(T_[..., 0] - c[0], T_[..., 2] - c[2]); T_[..., 1] += .007 * np.sin(ang * 4 + 1) - .012 * np.maximum(np.cos(ang), 0) ** 4
    v2, t2, uv2 = grid(T_)
    out.append(shaded(garment(v2, t2, uv2, rigid(v2, 'upperChest', 'neck', .25), col, c, (4, 1)), .6 * np.sin(uv2[:, 1] * 6.283 * 2 + uv2[:, 0] * 30)))
    front = G[int(.2 * (rows - 1)) * 3 // 4, 0]
    out.append(blob(np.array([0, front[1] + .004, front[2] + .012]), (.013, .013, .007), '#6e5c3c', 'upperChest', 12, 8))
    return out


def cape(body, d, col, length=.28, drop=0., layer=0):
    nk = d['T']['neck']; rows, cols = 12, 64; G = np.zeros((rows, cols, 3)); F = np.zeros((rows, cols))
    g = .1; a = np.linspace(g, 2 * np.pi - g, cols)
    for i in range(rows):
        G[i], F[i] = hung(body, d, a, i / (rows - 1), nk[1] - drop - length, .075 + .018 * layer, .035, .014, 0, .03 + .018 * layer, .45, 5 + layer)
        G[i][:, 1] += .012 * layer
    v, t, uv = grid(G, False)
    return shaded(garment(v, t, uv, rigid(v, 'upperChest'), col, tile=(5, 1.5)), F)


def torus(c, R, r, sy=1., sz=1., n=28, m=10, tilt=0.):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); b = np.linspace(0, 2 * np.pi, m + 1)
    G = np.zeros((m + 1, n, 3))
    for i, bb in enumerate(b):
        rr = R + r * np.cos(bb)
        G[i] = np.stack([np.sin(a) * rr, np.full(n, r * sy * np.sin(bb)) - tilt * np.cos(a), np.cos(a) * rr * sz], 1)
    return G + c


def rigid(v, bone, bone2=None, k=0.):
    W = np.zeros((len(v), len(BONES)), np.float32); W[:, BI[bone]] = 1 - k
    if bone2: W[:, BI[bone2]] = k
    return W


def scarf(body, d, col, r=.03):
    """Wool wound twice round the neck, lying in soft uneven turns."""
    nk = d['T']['neck']; c = nk + [0, -.004, .012]; parts = []
    for k, (dy, dr, ph) in enumerate(((-.5, .85, 0.), (.35, .75, 2.))):
        G = torus(c + [0, dy * r, 0], .066 + .008 * (1 - k), r * dr, 1.0, 1.06, 64, 14, tilt=.022)
        ang = np.arctan2(G[..., 0] - c[0], G[..., 2] - c[2]); ring = np.linspace(0, 2 * np.pi, 15)[:, None]
        tw = np.sin(ang * 9 + ring * 2 + ph) * .6 + np.sin(ang * 4 - ring + ph) * .4
        mid = torus(c + [0, dy * r, 0], .066 + .008 * (1 - k), 0, 1.0, 1.06, 64, 14, tilt=.022)
        G = mid + (G - mid) * (1 + .13 * tw)[..., None]
        G[..., 1] += .008 * np.sin(ang * 2 + ph) - .01 * np.maximum(np.cos(ang), 0) ** 6
        v, t, uv = grid(G)
        parts.append(shaded(garment(v, t, uv, rigid(v, 'upperChest', 'neck', .3), col, c, (5, 1)), np.concatenate([tw, tw[:, :1]], 1) * .8 - .2 * (1 - k)))
    return parts


def stole(body, d, col):
    nk = d['T']['neck']; out = []
    for sg in (1, -1):
        rows = 12; G = np.zeros((rows, 3, 3))
        for i in range(rows):
            s = i / (rows - 1); y = nk[1] - .03 - .75 * s
            _, rz, cz = profile(body, y)
            for j in range(3): G[i, j] = [sg * (.06 + .03 * s + (j - 1) * .035), y, cz + rz + .025 - abs(j - 1) * .004]
        v, t, uv = grid(G, False)
        W = np.zeros((len(v), len(BONES)), np.float32)
        k = np.clip((nk[1] - v[:, 1]) / .5, 0, 1)
        W[:, BI['upperChest']] = 1 - k; W[:, BI['spine']] = k * .6; W[:, BI['hips']] = k * .4
        out.append(garment(v, t, uv, W, col, (0, 0, 0), (1, 4)))
    return out


def blob(c, r, col, bone, n=16, m=10, cut=1., W=None):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); G = np.zeros((m, n, 3))
    for i in range(m):
        th = np.pi * cut * i / (m - 1)
        G[i] = np.stack([np.sin(a) * np.sin(th) * r[0], np.full(n, np.cos(th) * r[1]), np.cos(a) * np.sin(th) * r[2]], 1)
    v, t, uv = grid(G + c)
    t, nn = outward(v, t, np.array(c, float))
    nn = norm((v - c) / np.array(r) ** 2)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (fn * nn[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    p = Part(v, nn, uv * (3, 2), t, rigid(v, bone) if W is None else W(v), None, None, 'cloth'); p.tint = hexc(col); return p


def headbox(head, d):
    eye = d['P']['LEye']; q = head.v[(head.v[:, 1] > eye[1] + .02)]
    return q, eye


def cap(head, d, col, kind='flat'):
    q, eye = headbox(head, d); top = q[:, 1].max()
    cx = np.abs(q[:, 0]).max(); z0, z1 = q[:, 2].min(), q[:, 2].max(); cz = (z0 + z1) / 2; rz = (z1 - z0) / 2
    if kind == 'knot':
        # hair dragged back and bound high on the crown, the tail falling behind
        c = np.array([0, top - .012, cz - .045]); path = np.array([[0, 0, 0], [0, .022, -.012], [0, .04, -.03], [0, .042, -.055], [0, .02, -.08], [0, -.02, -.095], [0, -.06, -.1], [0, -.095, -.098]])
        rad = np.array([.03, .02, .024, .026, .024, .02, .014, .003])
        n, m = 24, 16; u = np.linspace(0, len(path) - 1, n); P = np.stack([ndimage.gaussian_filter1d(np.interp(u, np.arange(len(path)), path[:, k]), 1.5, mode='nearest') for k in range(3)], 1) + c
        R = np.interp(u, np.arange(len(path)), rad); tg = norm(np.gradient(P, axis=0)); G = np.zeros((n, m, 3)); F = np.zeros((n, m))
        for i in range(n):
            X = np.array([1., 0, 0]); Y = norm(np.cross(tg[i], X)); th = np.linspace(0, 2 * np.pi, m, endpoint=False)
            w = np.sin(th * 5 + i * .15); rr = R[i] * (1 + .12 * w)
            G[i] = P[i] + (np.cos(th)[:, None] * X + np.sin(th)[:, None] * Y * .85) * rr[:, None]; F[i] = w * .8
        v, t, uv = grid(G); F = np.concatenate([F, F[:, :1]], 1)
        k = garment(v, t, uv, rigid(v, 'head'), col, c + [0, -.02, -.04], (2, 2)); k.shade = np.clip(1 + .5 * F.ravel(), .5, 1.6)
        tie = blob(P[3], (.024, .012, .024), '#5a2a20', 'head', 12, 6)
        return [k, tie]
    if kind == 'bun':
        return [blob(np.array([0, eye[1] + .03, z0 - .02]), (.05, .05, .045), col, 'head')]
    if kind == 'plait':
        return [blob(np.array([0, eye[1] - .06 - i * .035, z0 + .005 - .004 * i]), (.028 - i * .002, .026, .024 - i * .002), col, 'head', 10, 6) for i in range(6)]
    if kind == 'hat':  # wide brimmed
        out = [blob(np.array([0, eye[1] + .06, cz]), (cx + .012, top - eye[1] - .03, rz + .012), col, 'head', cut=.5)]
        out.append(blob(np.array([0, eye[1] + .065, cz]), (cx + .09, .012, rz + .09), col, 'head', 24, 6))
        return out
    if kind == 'hood':
        return [blob(np.array([0, eye[1] - .01, cz - .03]), (cx + .04, top - eye[1] + .05, rz + .03), col, 'head', 20, 12, cut=.62)]
    out = [blob(np.array([0, eye[1] + .065, cz + .005]), (cx + .015, top - eye[1] - .045, rz + .02), col, 'head', cut=.55)]
    out.append(blob(np.array([0, eye[1] + .06, z1 + .02]), (cx * .85, .008, .05), col, 'head', 16, 6))
    return out


def vest(body, d, col, pad=.018, lo=1.0, hi=1.47):
    """Sleeveless jerkin: an offset shell of the torso."""
    H = d['T']['hips'][1] / .9
    m = (wsum(body, ARMS) < .25) & (body.v[:, 1] > lo * H) & (body.v[:, 1] < hi * H) & (np.abs(body.v[:, 0]) < d['T']['upperArmL'][0] * .95)
    keep = m[body.t].all(1); t = body.t[keep]; u, inv = np.unique(t, return_inverse=True)
    v = body.v[u] + body.n[u] * pad
    uv = np.stack([np.arctan2(v[:, 0], v[:, 2]) * 1.5, v[:, 1] * 6], 1)
    p = Part(v, body.n[u], uv, inv.reshape(-1, 3), body.W[u], None, None, 'cloth'); p.tint = hexc(col); return p


def shell(body, d, col, pad=.012, lo=.95, sleeves=True):
    """Offset copy of the upper body: a coat or smock over the original clothes."""
    H = d['T']['hips'][1] / .9
    m = (wsum(body, HANDS) < .2) & (body.v[:, 1] > lo * H)
    if not sleeves: m &= wsum(body, ARMS) < .3
    keep = m[body.t].all(1); t = body.t[keep]; u, inv = np.unique(t, return_inverse=True)
    v = body.v[u] + body.n[u] * pad
    uv = np.stack([v[:, 0] * 5 + v[:, 2] * 3, v[:, 1] * 5 + v[:, 2] * 2], 1)
    p = Part(v, body.n[u], uv, inv.reshape(-1, 3), body.W[u], None, None, 'cloth'); p.tint = hexc(col); return p


def yoke(body, d, col):
    """A high-necked jersey front, closing any gap between head and body."""
    nk = d['T']['neck']; H = d['T']['hips'][1] / .9; rows, cols = 10, 32; G = np.zeros((rows, cols, 3))
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    for i in range(rows):
        s = i / (rows - 1); y = nk[1] + .035 - .3 * H * s
        rx, rz, cz = profile(body, min(y, nk[1] - .08))
        e = np.clip((s - .15) / .4, 0, 1)
        RX = .056 + (min(rx, .13) - .056) * e; RZ = .058 + (rz * (.86 - .25 * max(0, s - .5)) - .058) * e; CZ = nk[2] + .01 + (cz - nk[2] - .01) * e
        G[i] = np.stack([np.sin(a) * RX, np.full(cols, y), CZ + np.cos(a) * RZ], 1)
    v, t, uv = grid(G)
    W = np.zeros((len(v), len(BONES)), np.float32); k = np.clip((v[:, 1] - nk[1] + .04) / .06, 0, 1)
    W[:, BI['neck']] = k * .7; W[:, BI['upperChest']] = 1 - k * .7
    return [garment(v, t, uv, W, col, (0, 0, nk[2]), (3, 2))]


def rim_of(head, d):
    """The open edge at the foot of a head's neck, as points in order round the neck."""
    nk = d['T']['neck']; _, w = np.unique(np.round(head.v * 5000), axis=0, return_inverse=True); w = w.ravel()
    e = np.sort(w[np.concatenate([head.t[:, [0, 1]], head.t[:, [1, 2]], head.t[:, [2, 0]]])], 1); E, cnt = np.unique(e, axis=0, return_counts=True)
    rim = np.zeros(w.max() + 1, bool); rim[E[cnt == 1].ravel()] = True
    q = head.v - nk; r = np.hypot(q[:, 0], q[:, 2])
    return rim[w] & (q[:, 1] < .06) & (r < .14) & (head.mouth < .5)


def tuck(head, d, drop=.035, onto=None):
    """Draws the foot of the neck down inside the collar, so that a head sits on any body without a chink.
    `onto` is the head that came with the body: the foot of this neck is drawn to meet that one's."""
    nk = d['T']['neck']; q = head.v - nk; r = np.hypot(q[:, 0], q[:, 2])
    sel = rim_of(head, d)
    if sel.sum() < 6: return
    dist, _ = cKDTree(head.v[sel]).query(head.v)
    out = np.stack([q[:, 0], np.zeros(len(q)), q[:, 2]], 1) / np.maximum(r, 1e-3)[:, None]
    if onto is not None:
        o = rim_of(onto, d)
        if o.sum() >= 6:
            def round_(P):
                a = np.arctan2(P[:, 0], P[:, 2] - nk[2] - .02); i = np.argsort(a); return a[i], P[i]
            a0, P0 = round_(np.unique(head.v[sel].round(4), axis=0)); a1, P1 = round_(np.unique(onto.v[o].round(4), axis=0))
            a = np.arctan2(q[:, 0], q[:, 2] - .02)
            at = lambda A, P: np.stack([np.interp(a, A, P[:, k], period=2 * np.pi) for k in range(3)], 1)
            mv = at(a1, P1) - at(a0, P0); mv *= np.minimum(1, .04 / np.maximum(np.linalg.norm(mv, axis=1), 1e-6))[:, None]
            k = np.clip(1 - dist / .07, 0, 1) * (head.mouth < .5); k = k * k * (3 - 2 * k)
            head.v = head.v + k[:, None] * mv
            drop = .016
    k = np.clip(1 - dist / .03, 0, 1) * (q[:, 1] < .08)
    head.v = head.v + k[:, None] * (np.array([0, -drop, 0]) + out * .003)


def bag(body, d, col):
    """A soft leather bag slung from the left shoulder, resting against the hip."""
    H = d['T']['hips'][1] / .9; rx, rz, cz = profile(body, .95 * H); sh = d['T']['upperArmL']
    c = np.array([rx + .07, .98 * H, cz - .03]); n, m = 28, 16; G = np.zeros((m, n, 3)); F = np.zeros((m, n))
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); sq = lambda q: np.sign(q) * np.abs(q) ** .35
    for i in range(m):
        u = i / (m - 1); e = np.sin(np.pi * u) ** .18
        w = (.045 - .025 * u) * e; l = (.14 - .02 * u) * e
        G[i] = c + np.stack([sq(np.sin(a)) * w, np.full(n, (u - .5) * .22 - .012 * (np.cos(a) ** 2) * u), sq(np.cos(a)) * l], 1)
        F[i] = (-.9 if .6 < u < .66 else .1 if u > .66 else -.2) + .2 * np.sin(a * 5 + u * 8)
    v, t, uv = grid(G); out = [shaded(garment(v, t, uv, rigid(v, 'hips'), col, c, (2, 2)), np.concatenate([F, F[:, :1]], 1))]
    # the strap, up the front and over the shoulder
    # laid over the surface of the body, sharing its weights
    keep = wsum(body, ARMS) < .5; bv, bw = body.v[keep], body.W[keep]; tree = cKDTree(bv)
    sx = sh[0] * .68; col_ = bv[np.abs(bv[:, 0] - sx) < .03]; top = col_[col_[:, 1].argmax()]
    _, _, czc = profile(body, sh[1] - .15); ctr = np.array([sx, sh[1] - .12, czc])
    path = []
    for th in np.linspace(-1.9, 1.9, 25):
        dirn = np.array([0, np.cos(th), np.sin(th)]); q = col_ - ctr; al = q @ dirn; off = np.linalg.norm(q - al[:, None] * dirn, axis=1)
        ok = (off < .035) & (al > 0); path.append(ctr + dirn * ((al[ok].max() if ok.any() else .1) + .016))
    path = np.array(path); path[:, 0] = sx
    def run(a, b): return np.array([a + (b - a) * u for u in np.linspace(0, 1, 8)[:-1]])
    P = np.concatenate([run(c + [0, .09, -.09], path[0]), path, run(c + [0, .09, .09], path[-1])[::-1]])
    for _ in range(12): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    dist, i = tree.query(P)
    S_ = np.stack([P + [-.01, 0, 0], P + [.01, 0, 0]], 1); v, t, uv = grid(S_, False)
    dist, i = tree.query(v); W = bw[i].copy(); k = np.clip((dist - .015) / .04, 0, 1)[:, None]
    W = W * (1 - k); W[:, BI['hips']] += k[:, 0]
    out.append(garment(v, t, uv, W, col, (0, 0, 0), (.2, 6)))
    return out


def deform(p, d, o):
    H = d['T']['hips'][1] / .9; v = p.v
    torso = 1 - np.clip(wsum(p, ARMS), 0, 1)
    if o.get('belly'):
        k = np.exp(-((v[:, 1] - 1.07 * H) / .13) ** 2) * np.exp(-(v[:, 0] / .15) ** 2) * np.clip((v[:, 2] + .02) / .1, 0, 1) * torso
        v[:, 2] += k * o['belly']; v[:, 0] *= 1 + k * .25
        # below the bump, let cloth hang
    J = build_up(p, d, o['build']) if o.get('build') else dict(d['T'])
    if o.get('girth'):
        g = o['girth']; k = np.exp(-((v[:, 1] - 1.1 * H) / .25) ** 2) * torso
        v[:, 0] *= 1 + g * k; v[:, 2] *= 1 + g * 1.3 * k
        v += p.n * (g * .04) * (1 - torso)[:, None] * (wsum(p, HANDS) < .5)[:, None]
    return J


def build_up(p, d, b):
    """Build of the body and cut of the clothes. chest, waist, hip, arm, leg, flare, baggy, seat in fractions;
    gut and wide (shoulders set further apart) in metres. Returns the joints as moved."""
    T = d['T']; H = T['hips'][1] / .9; v = p.v; x, y, z = v[:, 0].copy(), v[:, 1].copy(), v[:, 2].copy()
    arm = np.clip(wsum(p, ARMS), 0, 1); hand = np.clip(wsum(p, HANDS) * 1.5, 0, 1); leg = np.clip(wsum(p, LEGS), 0, 1); foot = np.clip(wsum(p, FEET) * 1.5, 0, 1)
    ua, ha, nk, th = T['upperArmL'], T['handL'], T['neck'], T['thighL']
    neck = np.clip((y - (nk[1] - .07)) / .07, 0, 1) * np.clip(1 - (np.abs(x) - .07) / .06, 0, 1)
    torso = (1 - arm) * (1 - neck)
    g = lambda c, w: np.exp(-((y - c * H) / w) ** 2)
    al = b.get('all', 0)
    k = (b.get('chest', 0) * g(1.3, .15) + b.get('waist', 0) * g(1.08, .13) + b.get('hip', 0) * g(.92, .11) + al) * torso * (1 - leg * .7)
    cz = .01
    v[:, 0] = x * (1 + k); v[:, 2] = cz + (z - cz) * (1 + k * 1.2)
    if b.get('gut'):
        q = g(1.1, .13) * np.clip((z + .02) / .1, 0, 1) * torso * np.exp(-(x / .17) ** 2); v[:, 2] += q * b['gut']
    if b.get('trap'):  # bulk between neck and shoulder
        q = np.exp(-((np.abs(x) - .12) / .06) ** 2) * np.clip((y - (ua[1] - .04)) / .06, 0, 1) * (1 - arm * .7)
        v[:, 1] += q * b['trap']
    ax = np.abs(x); t = (ax - ua[0]) / (ha[0] - ua[0])
    # muscle sits on the upper arm and the top of the forearm
    mus = .75 + .45 * np.exp(-((t - .25) / .2) ** 2) + .2 * np.exp(-((t - .62) / .12) ** 2)
    ka = ((b.get('arm', 0) * mus + al) + b.get('sleeve', 0) * np.clip(1 - (t - .85) / .15, 0, 1)) * arm * (1 - hand) * np.clip(t * 5 + .3, 0, 1)
    v[:, 1] = ua[1] + (v[:, 1] - ua[1]) * (1 + ka); v[:, 2] = ua[2] + (v[:, 2] - ua[2]) * (1 + ka)
    lx = np.sign(x) * th[0]
    down = np.clip((th[1] - y) / th[1], 0, 1)
    kl = (b.get('leg', 0) * (1.15 - .5 * down) + al) * np.clip(down * 6, 0, 1) + b.get('flare', 0) * np.clip((down - .45) / .5, 0, 1) ** 1.5 + b.get('baggy', 0) * np.sin(np.clip(down, 0, 1) * 3.14) ** .7
    kl = kl * leg * (1 - foot)
    v[:, 0] = lx + (v[:, 0] - lx) * (1 + kl); v[:, 2] = th[2] + (v[:, 2] - th[2]) * (1 + kl)
    J = dict(T)
    if b.get('wide'):
        w = b['wide']; sg = np.sign(x)
        across = np.clip((ax - .04) / (ua[0] - .04), 0, 1)
        upk = np.clip((y - 1.0 * H) / (.3 * H), 0, 1); upk = upk * upk * (3 - 2 * upk)
        s = np.maximum(arm, across * upk * (1 - neck * .8))
        s = np.where(ax > ua[0], np.maximum(s, (y > 1.1 * H) * 1.), s)
        v[:, 0] += sg * w * s
        for n in ARMS: J[n] = T[n] + [np.sign(T[n][0]) * w, 0, 0]
    return J


# ---------------------------------------------------------------- output
def emit(pk, key, p, q=80, lean=False):
    idx = np.argsort(-p.W, 1)[:, :4]; w = np.take_along_axis(p.W, idx, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); idx = np.where(w8 > 0, idx, 0)
    pk.add(key + '.p', np.round(p.v * 8000), 'i2'); pk.add(key + '.n', np.round(norm(p.n) * (63 if lean else 127)) * (2 if lean else 1), 'i1')
    pk.add(key + '.uv', np.round(p.uv * (1000 if p.kind == 'cloth' else 32000)), 'i2')
    pk.add(key + '.j', idx, 'u1'); pk.add(key + '.w', w8, 'u1'); pk.add(key + '.i', p.t, 'u2')
    meta = dict(k=key, kind=p.kind)
    if p.kind == 'cloth': meta['tint'] = [round(float(c), 3) for c in p.tint]
    elif p.kind == 'kit':
        pk.add(key + '.col', np.round(np.clip(p.vc, 0, 1) * 255), 'u1'); pk.add(key + '.s', np.round(np.clip(p.gloss, 0, 1) * 255), 'u1')
    else:
        cap = getattr(p, 'cap', None)
        pk.add(key + '.c', webp(p.col, q, cap))
        if p.nor is not None: pk.add(key + '.m', webp(p.nor, 60 if lean else 70, cap and cap * .4))
        if getattr(p, 'vc', None) is not None: pk.add(key + '.col', np.round(np.clip(p.vc, 0, 1) * 255), 'u1')
        if getattr(p, 'locks', False): meta['locks'] = 1
        if getattr(p, 'soft', False): meta['soft'] = 1
        if getattr(p, 'skin', None) is not None: pk.add(key + '.s', np.round(np.clip(p.skin, 0, 1) * 255), 'u1')
        if getattr(p, 'hollow', None) is not None and p.hollow.any(): pk.add(key + '.o', np.round(p.hollow * 255), 'u1')
    ks = []
    for m, dl in p.k.items():
        sel = np.where(np.abs(dl).max(1) > (.001 if lean else .0005))[0]
        if len(sel) == 0: continue
        pk.add(f'{key}.{m}.i', sel, 'u2'); pk.add(f'{key}.{m}.d', np.round(dl[sel] * 20000), 'i2'); ks.append(m)
    if ks: meta['morphs'] = ks
    return meta


def compact(p):
    """Drops vertices no triangle uses."""
    u, inv = np.unique(p.t, return_inverse=True)
    if len(u) == len(p.v): return p
    for k in ('v', 'n', 'uv', 'W', 'skin', 'hairy', 'face', 'mouth', 'hollow', 'vc', 'gloss'):
        if getattr(p, k, None) is not None: setattr(p, k, getattr(p, k)[u])
    p.k = {m: a[u] for m, a in p.k.items()}; p.t = inv.reshape(-1, 3); return p


def dress_any(p, d, name, o, skin_new):
    if 'w' in o: return wardrobe.dress(sys.modules[__name__], p, d, name, o, skin_new)
    dress_body(p, d, o, skin_new)


def graft(body, K, o, bs, ns, skin_new):
    """Legs and shoes from another body, under this one's top."""
    name, lo = o['legs']; ld = load(name)
    q = sub(ld, lambda m: m.endswith('_body'), bs, 'body', ns)
    L = wardrobe.dress(sys.modules[__name__], q, ld, name, lo, skin_new)
    lower = lambda R, P: np.isin(R.vreg, [wardrobe.RI[k] for k in ('low', 'sock', 'shoe', 'sole')]) | ((R.vreg == wardrobe.RI['skin']) & (P.v[:, 1] < 1.0))
    body.t = body.t[~lower(K, body)[body.t].all(1)]; q.t = q.t[lower(L, q)[q.t].all(1)]
    compact(body); compact(q)
    # both halves share one texture, side by side
    half = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((a.shape[1] // 2, a.shape[0]), Image.LANCZOS), np.float32) / 255
    col = np.concatenate([half(body.col), half(q.col)], 1); nor = np.concatenate([half(body.nor), half(q.nor)], 1)
    uv = np.concatenate([body.uv * [.5, 1], q.uv * [.5, 1] + [.5, 0]])
    m = Part(np.concatenate([body.v, q.v]), np.concatenate([body.n, q.n]), uv, np.concatenate([body.t, q.t + len(body.v)]), np.concatenate([body.W, q.W]), col, nor, 'body')
    m.skin = np.concatenate([body.skin, q.skin]); return m


def make_head(o, hd, hero, hs, bd=None):
    head = sub(hd, lambda m: m.endswith('_head'), hs, 'head', 512 if hero == 1 else 256, morph=True)
    hair = sub(hd, lambda m: m.endswith('_opacity'), 512 if hero == 1 else 256, 'hair', morph=True)
    if not hero: head.k = {k: v for k, v in head.k.items() if k in faces.FEW}
    if hair: hair.k = faces.follow(hair, head, ['blink', 'talk', 'smile', 'sad', 'angry', 'fear', 'brow'] if hero else ['blink'])
    if 'MNose' in hd['P'] and 'LEye' in hd['P']: dress_head(head, hair, hd, o); head.hollow = faces.hollow(head)
    else: finish(head, .85 - .4 * np.clip(((head.spec if head.spec is not None else np.zeros((256, 256))) - 10) / 40, 0, 1))
    if o.get('nohair'): hair = None
    if o.get('press'):  # hair pressed flat to the skull, under a hat
        c = groom.frame(hd) + locks.C0; r = head.v - c; D = norm(r); l = np.linalg.norm(r, axis=1)
        lim = 1 / np.sqrt((D[:, 0] / .08) ** 2 + (D[:, 1] / .112) ** 2 + (D[:, 2] / .106) ** 2)
        k = np.clip((D[:, 1] + .5) / .4, 0, 1) * (head.mouth < .5) * ~((D[:, 2] > .5) & (D[:, 1] < .3))
        head.v = c + D * (l + (np.minimum(l, lim) - l) * k)[:, None]
    if o.get('trim'):  # draw voluminous hair in toward the skull
        c = np.array([0, hd['P']['LEye'][1] + .02, hd['P']['LEye'][2] - .08])
        for q in (head, hair):
            if q is None: continue
            r = q.v - c; l = np.linalg.norm(r, axis=1, keepdims=True)
            k = np.where(l > .1, (.1 + (l - .1) * o['trim']) / np.maximum(l, 1e-6), 1)
            k = np.where(r[:, 2:3] > .05, 1, k)
            q.v = c + r * k
    groom.shape_face([head, hair], hd, o)
    if 'w' in o and not o.get('notuck'): tuck(head, hd, onto=sub(bd, lambda m: m.endswith('_head'), 32, 'head', 32) if bd is not None else None)
    if o.get('swell'):
        F = groom.frame(hd); _, w = np.unique(np.round(head.v * 5000), axis=0, return_inverse=True); w = w.ravel()
        hw = np.bincount(w, head.hairy) / np.bincount(w); head.v = groom.swell(head.v, F, o['swell'], hw[w])
        if hair is not None:
            q = hair.v - F; lash = (np.abs(q[:, 1] - .01) < .035) & (q[:, 2] > -.01) & (np.abs(q[:, 0]) < .065)
            hair.v = groom.swell(hair.v, F, o['swell'], (~lash) * 1.)
    if o.get('wig'):
        hair = groom.wig(head, hd, o['wig'], 512 if hero else 256)
    if o.get('grow'):
        g = dict(o['grow']); g.setdefault('res', 512 if hero else 256)
        if g.get('only') and hair is not None:  # keep only lashes and brows of the source
            F = groom.frame(hd); q = hair.v - F; keep = (np.abs(q[:, 1] - .01) < .035) & (q[:, 2] > -.01) & (np.abs(q[:, 0]) < .065)
            hair.t = hair.t[keep[hair.t].all(1)]; hair = compact(hair) if len(hair.t) else None
        hair = groom.merge_hair(hair, groom.grow(head, hd, g))
    if hair is not None and 'w' in o: groom.soften(hair, head, hd); hair.soft = True
    if o.get('cut') or o.get('tache'):
        if o.get('cut') and hair is not None and o['cut'].get('keep'):
            q = hair.v - groom.frame(hd); lash = (np.abs(q[:, 1] - .01) < .035) & (q[:, 2] > -.012) & (np.abs(q[:, 0]) < .066)
            L, _ = raster(hair, lash[:, None].astype(float), 128); hs = hair.col.shape[0]
            m = ((hair.col[..., 3] > .2) & (up(L[..., 0], hs) < .5)).astype(np.float32)
            r_, c_, _ = locks.colours(o['cut'])
            hair.col = np.concatenate([groom.tone(hair.col[..., :3], m, c_ / .92, r_ / .92, o['cut'].get('k', 1.)), hair.col[..., 3:]], -1)
        if o.get('cut') and hair is not None and not o['cut'].get('keep'):
            keep = groom.lashes(hair, hd)
            hair.t = hair.t[keep[hair.t].all(1)]; hair = compact(hair) if len(hair.t) else None
            if hair is not None: hair = groom.crop_hair(hair)
        res = {1: 512, 2: 384}.get(hero, 256)
        g = locks.spec(o['cut']) if o.get('cut') else {'n': 0}
        if g.get('n', 1):
            g['n'] = int(g.get('n', 1) * {1: 300, 2: 180}.get(hero, 110)) if g.get('n', 1) < 10 else g['n']
            if hero != 1: g['w'] = g.get('w', .03) * (1.2 if hero == 2 else 1.4)
            hair = locks.join(hair, locks.grow(head, hd, g, res))
        if o.get('tache') and hero: hair = locks.join(hair, locks.grow_tache(head, hd, o, 128))
    if o.get('underhat') and hair is not None:  # nothing pokes through a hat
        q = hair.v - groom.frame(hd); gone = q[:, 1] > o['underhat'] + .4 * np.minimum(q[:, 2], 0)
        hair.t = hair.t[~gone[hair.t].any(1)]; hair = compact(hair) if len(hair.t) else None
    return head, hair


def sizes(hero):
    if hero == 1: return 1024, 1024
    if hero == 2: return 768, 768
    if hero == 3: return 512, 512
    return 512, 512


def build(cid, o):
    hero = o.get('hero', False)
    bd = load(o['body']); hd = load(o.get('head', o['body']))
    bs, hs = sizes(hero); ns = 512 if hero in (1, 2) else 256
    if hero == 2 and o.get('same'): ns = 256
    same = o.get('same'); lend = o.get('lend')  # lend: the whole body of another entry, only extras added
    if lend:
        L_ = CAST[lend]; bd = load(L_['body']); o = {**{k: L_[k] for k in ('build', 'tall', 'idle', 'gait', 'stoop') if k in L_}, **o}
    body = sub(bd, lambda m: m.endswith('_body'), 64 if lend else bs, 'body', 64 if lend else ns)
    if same: head, hair = make_head(CAST[same], hd, CAST[same].get('hero', False), 256, load(CAST[same]['body'])) if any(g[0] in groom.ON_HEAD for g in o.get('wear', [])) else (None, None)
    else: head, hair = make_head(o, hd, hero, hs, bd)
    extra = [sub(hd, lambda m, k=k: m.endswith(k), 256, 'extra') for k in o.get('hextra', [])]
    extra += [sub(bd, lambda m, k=k: m.endswith(k), 256, 'extra') for k in o.get('bextra', [])]
    skin_new = None
    pal = (CAST[same] if same else o).get('pallor', 0)
    if (hd is not bd or 'skin' in o or 'legs' in o or pal) and not lend:
        # hands keep the relation to the face that the body's own had
        fs, own = face_skin(hd), face_skin(bd)
        skin_new = skin_of(body) * np.clip(fs / np.maximum(own, .05), .3, 3) * np.array(o.get('skin', [1, 1, 1]))
        if pal: skin_new = skin_new * (1 - pal) + lum(skin_new) * np.array([1.06, 1.0, .9]) * pal
    K = None if lend else dress_any(body, bd, o['body'], o, skin_new)
    if 'legs' in o: body = graft(body, K, o, bs, ns, skin_new)
    for e in extra:
        if e: finish(e)
    J = deform(body, bd, o); bd = {**bd, 'T': J}
    if o.get('tails'): lengthen(body, bd, *o['tails'])
    if o.get('hem') and K is not None: rehem(body, K, *o['hem'])
    G = []; kit = groom.Kit()
    for g in o.get('wear', []):
        kind, col, *rest = g; kw = rest[0] if rest else {}
        if kind == 'skirt': G.append(skirt(body, bd, col, **kw))
        elif kind == 'cloak': G += cloak(body, bd, col, **kw)
        elif kind == 'cape': G.append(cape(body, bd, col, **kw))
        elif kind == 'scarf': G += scarf(body, bd, col, **kw)
        elif kind == 'stole': G += stole(body, bd, col)
        elif kind == 'vest': G.append(vest(body, bd, col, **kw))
        elif kind == 'shell': G.append(shell(body, bd, col, **kw))
        elif kind == 'bag': G += bag(body, bd, col)
        elif kind == 'yoke': G += yoke(body, bd, col)
        elif kind in groom.ON_HEAD: r = groom.ON_HEAD[kind](kit, head, hd, col, **kw); G += r or []
        elif kind in groom.ON_BODY: r = groom.ON_BODY[kind](kit, body, bd, col, **kw); G += r or []
        else: G += cap(head, hd, col, kind)
    T = dict(bd['T']); hp = T['hips']
    T.update(skirtF=hp + [0, 0, .1], skirtB=hp + [0, 0, -.1], skirtL=hp + [.15, 0, 0], skirtR=hp + [-.15, 0, 0])
    pk = Pack(id=cid, sex=o.get('sex', 'f' if 'Female' in o['body'] else 'm'), joints=[[round(float(c), 4) for c in T[b]] for b in BONES],
              eye=[round(float(c), 4) for c in hd['P']['LEye']])
    if o.get('tall'): pk.meta['tall'] = o['tall']
    for k in ('idle', 'gait', 'stoop'):
        if k in o: pk.meta[k] = o[k]
    parts = [('p0', body)]
    if lend: parts = []; pk.meta['body'] = lend
    if same: pk.meta['head'] = same
    else: parts += [('p1', head)] + ([('p2', hair)] if hair else [])
    parts += [(f'p{3 + i}', e) for i, e in enumerate(extra) if e]
    # merge garments into one part with vertex colours
    if G:
        off = 0; V, N, U, Tt, W, Cc = [], [], [], [], [], []
        for g in G:
            V.append(g.v); N.append(g.n); U.append(g.uv); Tt.append(g.t + off); W.append(g.W); Cc.append(np.repeat(g.tint[None], len(g.v), 0) * getattr(g, 'shade', np.ones(len(g.v)))[:, None]); off += len(g.v)
        gm = Part(np.concatenate(V), np.concatenate(N), np.concatenate(U), np.concatenate(Tt), np.concatenate(W), kind='cloth'); gm.tint = np.ones(3)
        pk.add('g.col', np.round(np.clip(np.concatenate(Cc), 0, 1) * 255), 'u1'); parts.append(('g', gm))
    kp = kit.part(); pk.meta.update(getattr(kit, 'meta', {}))
    if kp: parts.append(('k', kp))
    q = {1: 78, 2: 72}.get(hero, 68); budget = {1: 110, 2: 48}.get(hero, 26)
    for k, p in parts:
        compact(p)
        if p.kind in ('body', 'head'): tidy(p); p.cap = budget
        if p.kind == 'hair':
            p.cap = budget * .6; c = p.col.copy(); on = c[..., 3] > .3
            if on.any():
                far = ndimage.distance_transform_edt(~on) > 6; c[far, :3] = np.median(c[on, :3], 0); c[far, 3] = 0; p.col = c
    pk.meta['parts'] = [emit(pk, k, p, q, lean=hero != 1) for k, p in parts]
    pk.meta['fabric'] = o.get('fabric', 'tweed')
    pk.save(f'{OUT}/cast/{cid}.bin')


def animal(aid, name):
    if isinstance(name, dict): return beasts.build(sys.modules[__name__], aid, name)
    d = dict(np.load(f'{SRC}/npz/{name}.npz'))
    bones = [str(b).split(' ', 1)[1] for b in d['bones']]
    W = d['w'] / np.maximum(d['w'].sum(1, keepdims=True), 1e-6)
    col = img(glob.glob(f'{SRC}/rb/{name}/*_color.tga')[0], 512)
    v = d['v'] - [0, d['v'][:, 1].min(), 0]
    J = d['rest'][:, :3, 3] - [0, d['v'][:, 1].min(), 0]
    pk = Pack(id=aid, bones=bones, par=[int(i) for i in d['par']], joints=[[round(float(c), 4) for c in j] for j in J])
    one = lambda k: img(glob.glob(f'{SRC}/rb/{name}/*_{k}.tga')[0], 256)
    p = Part(v, d['n'], d['uv'], d['t'], W, col, one('bump')); p.spec = one('specular').mean(-1) * 255
    finish(p, (.7 if aid in ('duck', 'goose') else .85) - .3 * gloss(p.spec))
    pk.meta['parts'] = [emit(pk, 'p0', p)]
    pk.save(f'{OUT}/cast/{aid}.bin')


groom.B = sys.modules[__name__]


def one(cid):
    try: build(cid, CAST[cid])
    except Exception:
        import traceback; traceback.print_exc(); print('FAILED', cid, flush=True); return 1
    return 0


if __name__ == '__main__':
    todo = [c for c in CAST if not ONLY or c in ONLY]
    if len(todo) > 3:
        import multiprocessing
        with multiprocessing.get_context('fork').Pool(4) as pool: bad = sum(pool.map(one, todo, 1))
    else: bad = sum(map(one, todo))
    for aid, n in ANIMALS.items():
        if not ONLY or aid in ONLY: animal(aid, n)
    if bad: sys.exit(1)
    json.dump(dict(bones=BONES, parent=[BI[PARENT[b]] if PARENT[b] else -1 for b in BONES]), open(f'{OUT}/cast/rig.json', 'w'))
