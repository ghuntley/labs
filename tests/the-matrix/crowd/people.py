"""Build textures and meshes for every person in roster.py. Bodies and heads are built apart, so
that any head can be worn on any body of the same sex (see neck.py).

  python3 people.py [id ...]

Writes assets/crowd/p/<id>.* (bodies), assets/crowd/h/<id>.* (heads) and $WORK/{p,h}_<id>.{bin,json} for pack.mjs.

<id>.webp (S x 1.5S):
  rows 0..S        colour
  rows S..1.5S     left half: roughness.  right half: masks.
                   body masks: top, legs, accent.  head masks: skin, thin skin (ears, nose), hair.
<id>_n.webp (S x S/2): normal x on the left, normal y on the right, as grey so that lossy coding keeps them clean.
h/<id>_c.webp: hair cards in grey, shade on the left and coverage on the right.

A head's square holds the source texture, stretched to give the face more texels, above a strip
that unwraps the neck below the cut. The body's share of the neck is drawn from the wearer's strip.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import *
from body import Body, tex, face_weights
from texmap import raster, dilate, to_lin, to_srgb, lum
from segment import segment, head_masks
from roster import ROSTER, HEADS
import neck

BS = 768                     # body texture size
HS = 1024                    # head texture size
CS = 512                     # hair card texture size
NGAIN = 2.0                  # normals are stored amplified; crowd/library.js undoes it
STRIP = 1 / 16               # share of a head's square kept for the neck strip
GROUPS = [[0], [1, 2, 3], [4, 5], [6, 7, 10, 11], [8, 12], [9, 13, 22, 23], [14, 18], [15, 19], [16, 17, 20, 21]]


def arr(im, w, h=None, mode='RGB'):
    return np.asarray(im.convert(mode).resize((w, h or w), Image.LANCZOS), np.float32) / 255


def img8(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def up(a, w, h=None):
    h = h or w
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BILINEAR))
    return np.stack([up(a[..., i], w, h) for i in range(a.shape[2])], -1)


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip((uv[..., 0] * w).astype(int), 0, w - 1); y = np.clip(((1 - uv[..., 1]) * h).astype(int), 0, h - 1)
    return img[y, x]


def stand_pose(rig):
    """World transforms of a relaxed standing pose, for baking occlusion."""
    d = load(f'{rig.sex}_idle_neutral_01')
    b = [str(x) for x in d['bones']]; ix = [b.index(s) for s in SRCN]
    W = d['R'][0, ix].astype(float) @ T(rig.R0); P = d['P'][0, ix].astype(float)
    W[22], W[23] = W[9], W[13]
    P[22] = P[9] + W[9] @ (rig.J[22] - rig.J[9]); P[23] = P[13] + W[13] @ (rig.J[23] - rig.J[13])
    return W, P


def skin_pts(rig, W, P, pos, nrm, Wt):
    t = P - np.einsum('bij,bj->bi', W, rig.J)
    M = np.einsum('vb,bij->vij', Wt, W)
    return np.einsum('vij,vj->vi', M, pos) + Wt @ t, norm(np.einsum('vij,vj->vi', M, nrm))


def occlusion(pos, nrm, tri):
    """Ambient visibility per vertex from a voxelised copy of the surface."""
    vs = 0.02
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    rng = np.random.default_rng(1)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    k = np.maximum(1, np.ceil(area / (vs * vs) * 3)).astype(int)
    ti = np.repeat(np.arange(len(tri)), k)
    r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s = np.sqrt(r1)
    pts = a[ti] * (1 - s)[:, None] + b[ti] * (s * (1 - r2))[:, None] + c[ti] * (s * r2)[:, None]
    lo = pos.min(0) - 0.4; dims = np.ceil((pos.max(0) + 0.4 - lo) / vs).astype(int) + 1
    grid = np.zeros(dims, np.float32)
    q = ((pts - lo) / vs).astype(int); grid[q[:, 0], q[:, 1], q[:, 2]] = 1
    grid = ndimage.gaussian_filter(grid, 0.7)
    # fixed hemisphere directions
    n = 24; i = np.arange(n) + 0.5
    ph = np.arccos(1 - i / n); th = np.pi * (1 + 5 ** 0.5) * i
    D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    t1 = norm(np.cross(nrm, np.where(np.abs(nrm[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]]))); t2 = np.cross(nrm, t1)
    vis = np.zeros(len(pos))
    steps = np.array([0.05, 0.08, 0.12, 0.17, 0.23, 0.3])
    for d in D:
        ray = t1 * d[0] + t2 * d[1] + nrm * d[2]
        tr = np.ones(len(pos))
        for st in steps:
            p = ((pos + nrm * 0.025 + ray * st - lo) / vs).astype(int)
            p = np.clip(p, 0, dims - 1)
            tr *= 1 - np.clip(grid[p[:, 0], p[:, 1], p[:, 2]] * 1.6, 0, 0.8)
        vis += tr * d[2]
    vis /= D[:, 2].sum()
    return vis


def mblur(a, m, s):
    """Blur `a` using only texels where m > 0."""
    return ndimage.gaussian_filter(a * m, s) / np.maximum(ndimage.gaussian_filter(m, s), 1e-3)


def retouch(bc, M, cov, o):
    """Tidy garments so that they take dye well and read at a distance."""
    S = bc.shape[0]
    l = to_lin(bc); L = lum(l)
    mk = {k: up(M[k], S) for k in M}
    cv = up(cov.astype(np.float32), S)
    for k in ('top', 'legs'):
        m = mk[k]; w = (m > 0.5).astype(np.float32)
        if w.sum() < 500: continue
        mean = float(L[w > 0].mean())
        # very dark cloth carries mostly noise; calm it before anyone dyes it lighter
        calm = o.get('calm', float(np.clip(1 - mean / 0.03, 0, 0.6)))
        if calm > 0.02:
            base = mblur(L, w, S / 90)
            L2 = base + (L - base) * (1 - calm)
            l = l * (1 + ((L2 + 1e-4) / (L + 1e-4) - 1) * m)[..., None]; L = lum(l)
    if o.get('whites'):
        # the shirt under a suit: pale, neutral and a little brighter than photographed
        rest = np.clip(1 - mk['top'] - mk['legs'] - mk['acc'] - mk['skin'] - mk['shoe'], 0, 1) * cv
        rest = ndimage.maximum_filter(rest, 7) * (1 - mk['acc']) * np.clip((L - o.get('whites0', 0.06)) / 0.06, 0, 1)
        if (rest > 0.5).sum() > 100:
            mean = float(L[rest > 0.5].mean()); g = float(np.clip(0.62 / mean, 1, 6))
            pale = np.clip(L * g, 0, 0.9)[..., None] * np.array([0.97, 0.99, 1.0], np.float32)
            l = l * (1 - rest[..., None]) + pale * rest[..., None]
    return to_srgb(l)


def mean(img, m, dflt=(0.1, 0.1, 0.1)):
    w = (m > 0.5)
    return img[w].mean(0) if w.sum() > 30 else np.array(dflt)


r3 = lambda a: [round(float(x), 4) for x in a]


def warp1(lo, hi, gain, soft=0.08, n=2048):
    """A monotone map on 0..1 that spends `gain` times the texels between lo and hi."""
    x = np.linspace(0, 1, n + 1)
    d = 1 + (gain - 1) * neck.smooth((x - lo + soft) / soft) * neck.smooth((hi + soft - x) / soft)
    c = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2)]); c /= c[-1]
    return (lambda v: np.interp(v, x, c)), (lambda v: np.interp(v, c, x))


# source uv (v down) -> head square
WU, IU = warp1(0.36, 0.64, 1.7, 0.1)
WV, IV = warp1(0.16, 0.52, 1.35, 0.1)
TOP = 1 - STRIP


def head_uv(uv):
    """source uv (v up) -> square uv (v down)"""
    return np.stack([WU(uv[..., 0]), WV(1 - uv[..., 1]) * TOP], -1)


def resample(img, w, h):
    """Warp a source head image into w x h."""
    H0, W0 = img.shape[:2]
    # prefilter to about twice the target so that minified areas do not alias
    k = max(1, W0 // (w * 2))
    if k > 1: img = img[:H0 // k * k, :W0 // k * k].reshape(H0 // k, k, W0 // k, k, -1).mean((1, 3)) if img.ndim == 3 else img[:H0 // k * k, :W0 // k * k].reshape(H0 // k, k, W0 // k, k).mean((1, 3))
    H0, W0 = img.shape[:2]
    xs = IU((np.arange(w) + 0.5) / w) * W0 - 0.5; ys = IV((np.arange(h) + 0.5) / h) * H0 - 0.5
    # supersample 2x2
    out = 0
    for ox in (-0.25, 0.25):
        for oy in (-0.25, 0.25):
            xs = IU((np.arange(w) + 0.5 + ox) / w) * W0 - 0.5; ys = IV((np.arange(h) + 0.5 + oy) / h) * H0 - 0.5
            Y, X = np.meshgrid(ys, xs, indexing='ij')
            if img.ndim == 2: out = out + ndimage.map_coordinates(img, [Y, X], order=1, mode='nearest')
            else: out = out + np.stack([ndimage.map_coordinates(img[..., i], [Y, X], order=1, mode='nearest') for i in range(img.shape[2])], -1)
    return out / 4


def strip_uv(cut, P):
    """Cylindrical coordinates (0..1, 0..1 down) of points on the neck below the cut. The join is at the back."""
    a = cut.ang(P)
    u = a / (2 * np.pi) + 0.5
    v = np.clip(-cut.f(P) / cut.depth, 0, 1)
    return np.stack([u, v], -1)


def unwrap(t):
    """Keep each triangle's strip coordinates on one side of the join."""
    u = t[..., 0]; span = u.max(1) - u.min(1)
    m = span > 0.5
    t = t.copy(); t[m, :, 0] = np.where(t[m, :, 0] < 0.5, t[m, :, 0] + 1, t[m, :, 0])
    return t


# the strip repeats a little of itself at each end so that triangles across the join stay inside
PAD = 0.06
def strip_sq(t):
    return np.stack([PAD + t[..., 0] * (1 - 2 * PAD), TOP + (0.12 + 0.8 * t[..., 1]) * STRIP], -1)


def save_set(d, pid, col, rough, mask, nrm, q, nq):
    S = col.shape[0]; D = S // 2
    sheet = np.zeros((S + D, S, 3), np.float32)
    sheet[:S] = col; sheet[S:, :D] = rough[..., None]; sheet[S:, D:] = mask
    os.makedirs(os.path.join(OUT, d), exist_ok=True)
    f = os.path.join(OUT, d, pid)
    img8(sheet).save(f + '.webp', quality=q, method=6)
    img8(np.concatenate([nrm[..., 0], nrm[..., 1]], 1) * NGAIN + 128 / 255).convert('L').save(f + '_n.webp', quality=nq, method=6)
    return os.path.getsize(f + '.webp') + os.path.getsize(f + '_n.webp')


def nmap(im, w, soft, k):
    a = np.asarray(im.convert('RGB').resize((w, w), Image.BOX), np.float32)[..., :2] / 255 - 0.5
    return np.stack([ndimage.gaussian_filter(a[..., i], soft) for i in range(2)], -1) * k if soft else a * k


def write_mesh(name, meta, A, T_, auv, cskin, cn, ao, lock, face=None):
    """Weld the corners of triangles T_ and write them for pack.mjs."""
    tri, part = A['tri'][T_], A['part'][T_]
    key = np.concatenate([tri.reshape(-1, 1), np.round(auv.reshape(-1, 2) * 16384), np.round(cn.reshape(-1, 3) * 40), np.repeat(part, 3)[:, None]], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    vi = tri.ravel()[first]
    pos, nrm, uv = A['pos'][vi], cn.reshape(-1, 3)[first], auv.reshape(-1, 2)[first]
    vpart = np.repeat(part, 3)[first]
    order = np.argsort(-A['W'][vi], 1, kind='stable')[:, :4]
    w4 = np.take_along_axis(A['W'][vi], order, 1); w4 /= w4.sum(1, keepdims=True)
    idx = inv.reshape(-1, 3)
    o_ = np.argsort(part == 2, kind='stable'); idx = idx[o_]
    meta = dict(meta, nv=len(pos), nt=len(idx), cards=int((part == 2).sum()), face=1 if face is not None else 0)
    with open(os.path.join(WORK, name + '.bin'), 'wb') as f:
        for a in (pos, nrm, uv, w4, np.stack([ao[vi], cskin.ravel()[first]], 1)):
            f.write(np.asarray(a, '<f4').tobytes())
        f.write(order.astype('u1').tobytes()); f.write(vpart.astype('u1').tobytes()); f.write(lock[vi].astype('u1').tobytes())
        if face is not None: f.write((np.clip(face[vi], 0, 1) * 255 + 0.5).astype('u1').tobytes())
        f.write(b'\0' * ((-f.tell()) % 4))
        f.write(idx.astype('<u4').tobytes())
    json.dump(meta, open(os.path.join(WORK, name + '.json'), 'w'))
    return len(pos), len(idx)


def classify(B, o):
    """Which triangles to keep, which are eyes and which lie inside the mouth."""
    rig = B.rig
    keep = B.part < 3
    hisl = B.islands(B.part == 1)
    eye = np.zeros(len(B.tri), bool); mouth = np.zeros(len(B.tri), bool)
    eyew = B.src_weight('LEye', 'REye')
    for i in range(hisl.max() + 1):
        m = hisl == i; uv = B.uv[m].reshape(-1, 2)
        if eyew[B.tri[m]].mean() > 0.5: eye |= m; continue
        if uv[:, 0].max() < 0.2 and uv[:, 1].max() < 0.38 and (uv.max(0) - uv.min(0)).max() < 0.2:
            c = B.pos[B.tri[m]].reshape(-1, 3).mean(0)
            if abs(c[0]) < 0.04 and c[2] > rig.J[5][2] + 0.04:
                keep &= ~m
                if c[1] > rig.J[5][1] - 0.03: mouth |= m
    if o.get('nohat'):
        h = np.nonzero(B.part == 1)[0]; lab = neck.comps(B.tri[h], len(B.pos)); tl = lab[B.tri[h, 0]]
        main = np.bincount(tl).argmax(); keep[h[(tl != main) & ~eye[h]]] = False
    return keep, eye, mouth


def grow(A, pos, W, tri, uv, nrm, part):
    n0 = len(A['pos'])
    A['pos'] = np.concatenate([A['pos'], pos]); A['W'] = np.concatenate([A['W'], W])
    A['fit'] = np.concatenate([A['fit'], np.ones(len(pos))])
    A['tri'] = np.concatenate([A['tri'], tri + n0]); A['uv'] = np.concatenate([A['uv'], uv]); A['nrm'] = np.concatenate([A['nrm'], nrm])
    A['part'] = np.concatenate([A['part'], np.full(len(tri), part)]); A['src'] = np.concatenate([A['src'], -np.ones(len(tri), int)])
    A['keep'] = np.concatenate([A['keep'], np.ones(len(tri), bool)])


def collar(A, cut, part, dy, inset, n=24):
    """A band tucked inside the join, so that no gap shows through at any level of detail."""
    a = np.arange(n + 1) / n * 2 * np.pi - np.pi
    r = cut.look('r', a)
    top, bot = cut.at(a, r - inset * 0.4, -dy * 0.15), cut.at(a, r - inset, dy)
    pos = np.concatenate([top, bot]); W = np.tile(cut.look('W', a), (2, 1))
    i = np.arange(n); m = n + 1
    tri = np.concatenate([np.stack([i, i + m, i + 1], 1), np.stack([i + 1, i + m, i + m + 1], 1)])
    out = np.stack([np.sin(a), a * 0, np.cos(a)], 1); N = np.concatenate([out, out])
    P = pos[tri]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    flip = (fn * N[tri[:, 0]]).sum(1) < 0; tri[flip] = tri[flip][:, ::-1]
    su = np.stack([np.tile(np.arange(n + 1) / n, 2), np.zeros(2 * m)], 1)
    grow(A, pos, W, tri, su[tri], N[tri], part)


def build(entry):
    pid, src, tags, o, whole = entry
    rig = Rig('f' if 'Female' in src else 'm')
    B = Body(src, rig)
    B.curl()
    keep, eye, mouth = classify(B, o)
    S = 256
    grp = np.stack([B.W[:, g].sum(1) for g in GROUPS], 1)
    maps = {}
    for p in ((0, 1) if whole else (1,)):
        sel = (B.part == p) & keep
        isl = B.islands(sel)
        M_ = np.concatenate([B.pos[B.tri[sel]], B.nrm[sel], grp[B.tri[sel]], np.repeat(isl[sel][:, None, None], 3, 1)], 2).astype('f4')
        maps[p] = raster(B.uv[sel], M_, S)
    hc_im = tex(src, 'head', 'color').convert('RGB')
    ref, hskin, hhair = head_masks(arr(hc_im, S), *maps[1], o)
    hcov = maps[1][1]
    hl = to_lin(arr(hc_im, S))
    skin_c = mean(hl, hskin * hcov)
    hair_c = mean(hl, hhair * hcov, (0.03, 0.02, 0.015))
    hsk, hhr = dilate(hskin, hcov), dilate(hhair, hcov)
    grey = lambda c: lum(c)[..., None] * np.array([1.04, 1.0, 0.95], np.float32) if o.get('grey') else c
    hair_c = grey(hair_c)

    # ---- split at the neck
    cut = neck.Cut(rig.sex, neck.load_table()[rig.sex])
    A = None if o.get('fixed') else neck.split(B, cut, keep | mouth)
    fixed = A is None
    if fixed:
        if not whole: raise RuntimeError(f'{pid}: {src} cannot be split at the neck')
        A = dict(pos=B.pos, W=B.W, tri=B.tri, uv=B.uv, nrm=B.nrm, part=B.part.copy(), src=np.arange(len(B.tri)), fit=np.zeros(len(B.pos)), ring=np.zeros(0, int), keep=keep | mouth)
    iseye = np.where(A['src'] >= 0, eye[np.maximum(A['src'], 0)], False)
    inmouth = mouth[A['src']] & (A['part'] == 1)

    # ---- occlusion in a standing pose, over the whole figure
    nv = len(A['pos']); K_ = A['keep']
    vn = np.zeros((nv, 3)); np.add.at(vn, A['tri'][K_].ravel(), A['nrm'][K_].reshape(-1, 3)); vn = norm(vn)
    Wp, Pp = stand_pose(rig)
    sp, sn = skin_pts(rig, Wp, Pp, A['pos'], vn, A['W'])
    solid = A['tri'][K_ & (A['part'] != 2) & ~inmouth]
    ao = occlusion(sp, sn, solid)
    e = np.concatenate([solid[:, [0, 1]], solid[:, [1, 2]], solid[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=nv)
    for _ in range(4):
        ao = np.where(deg > 0, 0.5 * ao + 0.5 * np.bincount(e[:, 0], ao[e[:, 1]], nv) / np.maximum(deg, 1), ao)
    ao = np.clip(0.35 + 0.75 * ao, 0, 1)
    if not fixed:
        # one shared occlusion around the join
        ang = cut.ang(A['pos']); shared = 0.78 + 0.1 * (0.5 - 0.5 * np.cos(ang))
        ao = ao * (1 - A['fit']) + shared * A['fit']
    # little light reaches inside the mouth, less the deeper it goes
    mv = np.setdiff1d(A['tri'][inmouth], solid)
    if len(mv):
        zf = A['pos'][mv, 2].max()
        ao[mv] = 0.55 - 0.4 * np.clip((zf - A['pos'][mv, 2]) / 0.035, 0, 1)

    # hair cards take the shading of the head beneath and face outward
    cn_all = A['nrm'].copy()
    hm = (A['part'] == 2) & K_
    hv = np.unique(A['tri'][hm])
    if len(hv):
        ov = np.unique(solid); kd = cKDTree(A['pos'][ov])
        _, j = kd.query(A['pos'][hv], k=6)
        ao[hv] = np.maximum(ao[ov[j]].mean(1), 0.6)
        centre = rig.J[5] + [0, 0.1, 0.0]
        vn2 = vn.copy(); vn2[hv] = norm(vn[ov[j]].mean(1) * 0.6 + norm(A['pos'][hv] - centre) * 0.4)
        c = vn2[A['tri'][hm]]
        cn_all[hm] = norm(c * 0.8 + cn_all[hm] * np.sign((cn_all[hm] * c).sum(-1, keepdims=True) + 1e-6) * 0.2)

    lock = np.zeros(nv, bool); lock[A['ring']] = True
    report = []

    # ================================================================ head
    hfull = np.asarray(hc_im, np.float32) / 255
    # blank what no triangle uses
    used = ndimage.binary_dilation(hcov, iterations=6)
    if o.get('grey'):
        g_ = up(hhr.astype(np.float32), hfull.shape[1], hfull.shape[0])[..., None]
        l_ = to_lin(hfull); hfull = to_srgb(l_ * (1 - g_) + grey(l_) * g_)
    if mouth.any():
        _, mcov = raster(B.uv[mouth], np.ones((int(mouth.sum()), 3, 1), 'f4'), S)
        used |= ndimage.binary_dilation(mcov, iterations=3)
    hfull = np.where(up(used.astype(np.float32), hfull.shape[1], hfull.shape[0])[..., None] > 0.5, hfull, to_srgb(skin_c) * 0.5)
    TH = int(HS * TOP); SH = HS - TH
    col = np.zeros((HS, HS, 3), np.float32)
    col[:TH] = resample(hfull, HS, TH)
    if mouth.any():
        # the cavity is in shadow
        mk_ = resample(ndimage.gaussian_filter(ndimage.binary_dilation(mcov, iterations=2).astype(np.float32), 1), HS, TH)[..., None]
        col[:TH] = to_srgb(to_lin(col[:TH]) * (1 - 0.45 * mk_))
    D = HS // 2; TD = D // 16 * 15
    # thin skin that light passes through: ears and the wings of the nose
    HA = maps[1][0]
    eyec = (rig.p('LEye') + rig.p('REye')) / 2
    nose = rig.p('MNose')
    x, y, z = np.abs(HA[..., 0]), HA[..., 1], HA[..., 2]
    thin = (neck.smooth((x - 0.066) / 0.012) * (np.abs(y - eyec[1] + 0.02) < 0.045) * (z < eyec[2] - 0.04)) + neck.smooth(1 - np.linalg.norm(HA[..., :3] - nose, axis=-1) / 0.03) * 0.8
    thin = ndimage.gaussian_filter(np.clip(thin, 0, 1).astype(np.float32) * hcov, 1.5) * hskin
    hmask = np.dstack([hsk, dilate(thin, hcov), hhr]).astype(np.float32)
    if mouth.any(): hmask[ndimage.binary_dilation(mcov, iterations=2)] = 0
    mask = np.zeros((D, D, 3), np.float32); mask[:TD] = resample(hmask, D, TD)
    hn = nmap(tex(src, 'head', 'normal'), 1024, 0, 1.0)
    nrm = np.zeros((D, D, 2), np.float32); nrm[:TD] = resample(hn, D, TD) * o.get('hgain', 1.0)
    hs = np.asarray(tex(src, 'head', 'specular').convert('L'), np.float32) / 255
    hs = resample(hs, D, TD)
    sk, hr_ = mask[:TD, :, 0], mask[:TD, :, 2]
    rough = np.full((D, D), 0.55, np.float32)
    # skin: oilier where the source is glossier; hair and the rest rougher
    rough[:TD] = np.clip((0.66 - 0.08 * sk) * (1 - hr_) + 0.6 * hr_ - np.clip(hs * 0.9, 0, 0.13) * sk, 0.3, 1)

    # neck strip
    neck_c = skin_c
    yoke = np.nonzero(A['part'] == 3)[0]
    if len(yoke):
        SW, SHh = 256, 32
        su = unwrap(strip_uv(cut, A['pos'][A['tri'][yoke]]))
        tuv = np.concatenate([su, su - [1, 0], su + [1, 0]])
        att = np.tile(A['uv'][yoke], (3, 1, 1)).astype('f4')
        tuv = np.stack([tuv[..., 0], 1 - tuv[..., 1]], -1)
        im, cv = raster(tuv, att, SW, SHh)
        small = np.asarray(hc_im.resize((512, 512), Image.BOX), np.float32) / 255
        c = to_lin(sample(small, im)); s_ = sample(hsk, im) * cv
        good = (s_ > 0.5)
        if good.sum() > 20: neck_c = np.median(c[good], 0)
        # fill what this head lacks from the nearest skin, easing to its mean further down
        wgt = good.astype(np.float32)
        fill = np.stack([mblur(np.tile(c[..., i], 3), np.tile(wgt, 3), 3)[:, SW:2 * SW] for i in range(3)], -1)
        cover = ndimage.gaussian_filter(np.tile(wgt, 3), 3)[:, SW:2 * SW]
        # carry each column's colour downward
        colm = (c * wgt[..., None]).sum(0) / np.maximum(wgt.sum(0), 1)[:, None]
        has = (wgt.sum(0) > 0).astype(np.float32)
        colm = np.stack([ndimage.gaussian_filter1d(colm[:, i] * has, 12, mode='wrap') / np.maximum(ndimage.gaussian_filter1d(has, 12, mode='wrap'), 1e-3) for i in range(3)], -1)
        hw_ = np.clip(ndimage.gaussian_filter1d(has, 12, mode='wrap') * 2, 0, 1)[:, None]
        colm = colm * hw_ + neck_c * (1 - hw_)
        k = np.clip(cover * 1.5, 0, 1)[..., None] * (1 - neck.smooth(np.linspace(0, 1, SHh) / 0.8))[:, None, None]
        st = fill * k + colm[None] * (1 - k)
        # exact colour along the join itself
        st[0] = np.where(good[0][:, None], c[0] * 0.5 + st[0] * 0.5, st[0])
    else:
        st = np.tile(neck_c, (32, 256, 1)).astype(np.float32)
    # lay the strip out with its padding
    xs = ((np.arange(HS) + 0.5) / HS - PAD) / (1 - 2 * PAD) % 1
    ys = np.clip(((np.arange(SH) + 0.5) / SH - 0.12) / 0.8, 0, 1)
    Y, X = np.meshgrid(ys * 32 - 0.5, xs * 256 - 0.5, indexing='ij')
    col[TH:] = to_srgb(np.stack([ndimage.map_coordinates(np.tile(st[..., i], 3), [Y, X + 256], order=1, mode='nearest') for i in range(3)], -1))
    mask[TD:] = (1, 0, 0); rough[TD:] = 0.56
    size = save_set('h', pid, col, ndimage.gaussian_filter(rough, 0.7), mask, nrm, o.get('hq', 78), 62)

    # hair cards
    card_c = hair_c
    cuv = A['uv'].copy()
    cfile = os.path.join(OUT, 'h', pid + '_c.webp')
    if hm.any():
        full = np.asarray(tex(src, 'opacity', 'color').convert('RGBA'), np.float32) / 255
        uv = A['uv'][hm].reshape(-1, 2); lo = np.maximum(uv.min(0) - 0.01, 0); hi = np.minimum(uv.max(0) + 0.01, 1)
        H0, W0 = full.shape[:2]
        full = full[int((1 - hi[1]) * H0):int(np.ceil((1 - lo[1]) * H0)), int(lo[0] * W0):int(np.ceil(hi[0] * W0))]
        cuv[hm] = (A['uv'][hm] - lo) / (hi - lo)
        a = full[..., 3]; l = to_lin(full[..., :3])
        sol = a > 0.5
        card_c = grey(l[sol].mean(0)) if sol.sum() > 50 else hair_c
        L = lum(l); Lm = max(float(lum(card_c)), 1e-3)
        # shade is averaged over covered texels only, and kept at half size
        box = lambda ch, n: np.asarray(Image.fromarray(ch.astype(np.float32)).resize((n, n), Image.BOX))
        rel = np.clip(L / Lm, 0, 4)
        w_ = box(a, CS // 2); shade = box(rel * a, CS // 2) / np.maximum(w_, 0.02)
        shade = np.sqrt(np.clip(shade, 0, 4) / 4)
        shade = np.where(w_ > 0.15, shade, 0.5 + (ndimage.gaussian_filter(dilate(shade, w_ > 0.15), 3) - 0.5) * 0.5)
        img8(np.concatenate([up(shade, CS), box(a, CS)], 1)).convert('L').save(cfile, quality=70, method=6); size += os.path.getsize(cfile)
        if (hhair * hcov > 0.5).sum() < 200: hair_c = card_c
    elif os.path.exists(cfile): os.remove(cfile)

    head_v = np.unique(A['tri'][(A['part'] == 1) & K_])
    hp = A['pos'][head_v]
    skull = hp[(hp[:, 1] > eyec[1] + 0.02) & (np.abs(hp[:, 0]) < 0.13) & (hp[:, 2] > eyec[2] - 0.25)]
    allh = A['pos'][np.unique(A['tri'][np.isin(A['part'], (1, 2)) & K_])]
    htags = [t for t in tags.split() if t in ('m', 'f', 'bald', 'older', 'blonde', 'beard', 'long', 'heavy', 'hat', 'chef')]
    if o.get('hat') and 'hat' not in htags: htags.append('hat')
    if allh[:, 1].min() < rig.J[4][1] - 0.06 and 'long' not in htags: htags.append('long')
    hmeta = dict(id=pid, src=src, sex=rig.sex, tags=htags, h=round(float(allh[:, 1].max()), 3), skin=r3(skin_c), neck=r3(neck_c), hair=r3(hair_c), card=r3(card_c),
                 has=('h' if (hhair * hcov > 0.5).sum() > 400 else '') + ('c' if hm.any() else ''), fixed=1 if fixed else 0,
                 eye=r3(load(src)['P'][B.bones.index('LEye')]),
                 skull=r3([np.percentile(np.abs(skull[:, 0]), 98), skull[:, 1].max(), np.percentile(skull[:, 2], 2), np.percentile(skull[:, 2], 98)]))

    # ================================================================ body textures
    if whole:
        bc_im = tex(src, 'body', 'color')
        M = segment(arr(bc_im, S), *maps[0], ref, o)
        if o.get('accshirt'): M['acc'] = M['acc'] * 0
        bcov = maps[0][1]
        Mb = {k: dilate(v, bcov) for k, v in M.items()}
        bc = retouch(arr(bc_im, BS), Mb, ndimage.binary_dilation(bcov, iterations=3), o)
        bl = to_lin(arr(img8(bc), S))
        means = {k: mean(bl, M[k] * bcov) for k in ('top', 'legs', 'acc')}
        has = ''.join(k[0] for k in ('top', 'legs', 'acc') if (M[k] * bcov > 0.5).sum() > 150)
        bskin = mean(bl, M['skin'] * bcov, skin_c)
        bare = float((M['skin'] * bcov > 0.5).sum() / max(bcov.sum(), 1))
        BD = BS // 2
        bn, bs = nmap(tex(src, 'body', 'normal'), BD, 0.6, 1.0), arr(tex(src, 'body', 'specular'), BD)[..., 0]
        rt, rl = o.get('rough', (0.82, 0.85))
        r = np.full((S, S), 0.75, np.float32)
        r = r * (1 - Mb['top']) + rt * Mb['top']; r = r * (1 - Mb['legs']) + rl * Mb['legs']
        r = r * (1 - Mb['acc']) + 0.6 * Mb['acc']; r = r * (1 - Mb['shoe']) + 0.42 * Mb['shoe']; r = r * (1 - Mb['skin']) + 0.55 * Mb['skin']
        r = np.clip(up(r, BD) - np.clip(bs * 0.8, 0, 0.12), 0.3, 1)
        bsize = save_set('p', pid, bc, ndimage.gaussian_filter(r, 0.8), up(np.dstack([Mb['top'], Mb['legs'], Mb['acc']]), BD), bn, o.get('q', 80), o.get('nq', 72))
        body_v = np.unique(A['tri'][A['part'] == 0]); body_v = body_v[body_v < len(grp)]
        bp = A['pos'][body_v]
        torso = bp[(grp[body_v][:, :2].sum(1) > 0.7)]; hips = bp[(grp[body_v][:, [0, 1, 6]].sum(1) > 0.7)]
        def ext(y0, y1, s_=None):
            s_ = torso if s_ is None else s_
            s_ = s_[(s_[:, 1] > y0) & (s_[:, 1] < y1)]
            return [float(np.percentile(np.abs(s_[:, 0]), 97)), float(np.percentile(s_[:, 2], 3)), float(np.percentile(s_[:, 2], 97))]
        bmeta = dict(id=pid, src=src, sex=rig.sex, tags=tags.split(), h=hmeta['h'], top=r3(means['top']), legs=r3(means['legs']), acc=r3(means['acc']),
                     skin=r3(skin_c), bskin=r3(bskin), bare=round(bare, 3), hair=r3(hair_c), card=r3(card_c), has=has + ('h' if 'h' in hmeta['has'] else ''),
                     one=1 if o.get('one') else 0, fixed=1 if fixed else 0, skull=hmeta['skull'],
                     chest=r3(ext(1.2, 1.35)), waist=r3(ext(1.0, 1.1)), hip=r3(ext(0.85, 0.98, hips)))

    # ================================================================ meshes
    n0 = len(A['tri']); nv0 = len(A['pos'])
    face = np.zeros((nv0, 8)); face[:len(B.pos)] = face_weights(B)
    face[np.unique(A['tri'][iseye | (A['part'] != 1)])] = 0
    # teeth and tongue only follow the jaw
    face[mv, :5] = 0; face[mv, 6:] = 0
    A['part'] = np.where(iseye, 4, np.where(inmouth, 7, A['part']))
    if not fixed:
        collar(A, cut, 5, -0.016, 0.004)   # hangs from the head
        collar(A, cut, 6, 0.014, 0.004)    # rises from the body
        add = len(A['pos']) - nv0
        ao = np.concatenate([ao, 0.78 + 0.1 * (0.5 - 0.5 * np.cos(cut.ang(A['pos'][nv0:])))])
        lock = np.concatenate([lock, np.zeros(add, bool)]); face = np.concatenate([face, np.zeros((add, 8))])
        cn_all = np.concatenate([cn_all, A['nrm'][n0:]]); cuv = np.concatenate([cuv, A['uv'][n0:]])

    def emit(name, meta, parts):
        T_ = np.nonzero(A['keep'] & np.isin(A['part'], parts))[0]
        part, uv = A['part'][T_], cuv[T_]
        auv = np.zeros_like(uv); cs = np.zeros(uv.shape[:2])
        for p in parts:
            m = part == p
            if not m.any(): continue
            if p == 0: auv[m] = np.stack([uv[m][..., 0], 1 - uv[m][..., 1]], -1); cs[m] = sample(Mb['skin'], uv[m])
            elif p in (1, 4): auv[m] = head_uv(uv[m]); cs[m] = sample(hsk, uv[m]) if p == 1 else 0
            elif p == 7: auv[m] = head_uv(uv[m])
            elif p == 2: auv[m] = np.stack([uv[m][..., 0], 1 - uv[m][..., 1]], -1)
            elif p == 3: auv[m] = strip_sq(unwrap(strip_uv(cut, A['pos'][A['tri'][T_][m]]))); cs[m] = 1
            else: auv[m] = strip_sq(uv[m]); cs[m] = 1
        saved = A['part']; A['part'] = np.where(saved == 7, 5, np.where(saved >= 5, 3, saved))
        res = write_mesh(name, meta, A, T_, auv, cs, cn_all[T_], ao, lock, face if name[0] == 'h' else None); A['part'] = saved
        return res
    v, t = emit('h_' + pid, hmeta, (1, 2, 4, 5, 7))
    report.append(f"{pid:9s} {src:22s} head v={v} t={t} {size // 1024}K {' '.join(htags)}{' FIXED' if fixed else ''}")
    if whole:
        v, t = emit('p_' + pid, bmeta, (0, 3, 6))
        report.append(f"body v={v} t={t} {bsize // 1024}K has={has} bare={bare:.2f}")
    return ' | '.join(report)


def entries():
    return [(p, s, t, o, True) for p, s, t, o in ROSTER] + [(p, s, t, o, False) for p, s, t, o in HEADS]


def prof(src):
    B = Body(src); return B.sex, neck.profile(B, neck.Cut(B.sex))


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    E = entries()
    with Pool(int(os.environ.get('JOBS', os.cpu_count()))) as p:
        if not os.path.exists(neck.TABLE) or 'table' in sys.argv:
            L = {'m': [], 'f': []}
            for sex, r in p.map(prof, [e[1] for e in E if not e[3].get('fixed')]):
                if r is not None: L[sex].append(r)
            neck.make_table(L)
        todo = [e for e in E if len(sys.argv) < 2 or e[0] in sys.argv[1:] or 'table' in sys.argv]
        for line in p.imap(build, todo): print(line, flush=True)
    json.dump(dict(p=[e[0] for e in ROSTER], h=[e[0] for e in E]), open(os.path.join(WORK, 'roster.json'), 'w'))
