"""Build textures and meshes for every person in roster.py.

  python3 people.py [id ...]

Writes assets/crowd/p/<id>.webp, <id>_n.webp and $WORK/<id>.{bin,json} for pack.mjs.

<id>.webp (W = 8 units, tile H = 5 units):
  rows 0..H        colour. body 5x5 | head 3x3 over hair 3x2 (R shade, G coverage, B warmth)
  rows H..1.5H     left half: roughness.  right half: masks for top, legs, accent (hair on the head)
<id>_n.webp (W x H/2): normal x on the left, normal y on the right, as grey so that lossy coding keeps them clean.
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import *
from body import Body, tex
from texmap import raster, dilate, to_lin, to_srgb, lum
from segment import segment, head_masks
from roster import ROSTER

U = 128                      # pixels per layout unit
NGAIN = 2.0                  # normals are stored amplified; crowd/library.js undoes it
TW, TH = 8 * U, 5 * U
RECT = {0: (0, 0, 5, 5), 1: (5, 0, 3, 3), 2: (5, 3, 3, 2)}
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


def build(entry):
    pid, src, tags, o = entry
    rig = Rig('f' if 'Female' in src else 'm')
    B = Body(src, rig)
    B.curl()

    # ---- drop what is never seen: the inside of the mouth, glasses
    keep = B.part < 3
    hisl = B.islands(B.part == 1)
    eye = np.zeros(len(B.tri), bool)
    eyew = B.src_weight('LEye', 'REye')
    for i in range(hisl.max() + 1):
        m = hisl == i; uv = B.uv[m].reshape(-1, 2)
        if eyew[B.tri[m]].mean() > 0.5: eye |= m; continue
        if uv[:, 0].max() < 0.2 and uv[:, 1].max() < 0.38 and (uv.max(0) - uv.min(0)).max() < 0.2:
            c = B.pos[B.tri[m]].reshape(-1, 3).mean(0)
            if abs(c[0]) < 0.04 and c[2] > rig.J[5][2] + 0.04: keep &= ~m

    # ---- maps in texture space
    S = 256
    grp = np.stack([B.W[:, g].sum(1) for g in GROUPS], 1)
    maps = {}
    for p in (0, 1):
        sel = (B.part == p) & keep
        isl = B.islands(sel)
        A = np.concatenate([B.pos[B.tri[sel]], B.nrm[sel], grp[B.tri[sel]], np.repeat(isl[sel][:, None, None], 3, 1)], 2).astype('f4')
        maps[p] = raster(B.uv[sel], A, S)

    bc_im, hc_im = tex(src, 'body', 'color'), tex(src, 'head', 'color')
    ref, hskin, hhair = head_masks(arr(hc_im, S), *maps[1], o)
    M = segment(arr(bc_im, S), *maps[0], ref, o)
    if o.get('accshirt'): M['acc'] = M['acc'] * 0
    bcov, hcov = maps[0][1], maps[1][1]

    # ---- colour
    bw, hw = 5 * U, 3 * U
    bc, hc = arr(bc_im, bw), arr(hc_im, hw)
    bc = retouch(bc, {k: dilate(v, bcov) for k, v in M.items()}, ndimage.binary_dilation(bcov, iterations=3), o)
    col = np.zeros((TH, TW, 3), np.float32)
    col[:, :bw] = bc; col[:hw, bw:] = hc

    bl, hl = to_lin(arr(img8(bc), S)), to_lin(arr(hc_im, S))
    def mean(img, m, dflt=(0.1, 0.1, 0.1)):
        w = (m > 0.5)
        return img[w].mean(0) if w.sum() > 30 else np.array(dflt)
    means = {k: mean(bl, M[k] * bcov) for k in ('top', 'legs', 'acc')}
    has = {k: bool((M[k] * bcov > 0.5).sum() > 150) for k in ('top', 'legs', 'acc')}
    skin_c = mean(hl, hskin * hcov)
    hair_c = mean(hl, hhair * hcov, (0.03, 0.02, 0.015))

    # ---- hair cards
    cw, ch = 3 * U, 2 * U
    card_c = hair_c
    hsel = (B.part == 2) & keep
    huv = B.uv.copy()
    if hsel.any():
        im = tex(src, 'opacity', 'color').convert('RGBA')
        full = np.asarray(im, np.float32) / 255
        # crop to the used region
        uv = B.uv[hsel].reshape(-1, 2); lo = np.maximum(uv.min(0) - 0.01, 0); hi = np.minimum(uv.max(0) + 0.01, 1)
        H0, W0 = full.shape[:2]
        full = full[int((1 - hi[1]) * H0):int(np.ceil((1 - lo[1]) * H0)), int(lo[0] * W0):int(np.ceil(hi[0] * W0))]
        huv[hsel] = (B.uv[hsel] - lo) / (hi - lo)
        a = full[..., 3]; l = to_lin(full[..., :3])
        solid = a > 0.5
        card_c = l[solid].mean(0) if solid.sum() > 50 else hair_c
        L = lum(l); Lm = max(float(lum(card_c)), 1e-3)
        warm = (l[..., 0] - l[..., 2]) / np.maximum(L, 1e-3) - (card_c[0] - card_c[2]) / Lm
        shade = np.clip(L / Lm, 0, 4) / 4
        shade = dilate(shade, a > 0.25); warm = dilate(np.clip(warm * 0.5 + 0.5, 0, 1), a > 0.25)
        card = np.stack([np.sqrt(shade), a, warm], -1)
        card = np.stack([np.asarray(Image.fromarray(card[..., i].astype(np.float32)).resize((cw, ch), Image.BOX)) for i in range(3)], -1)
        col[hw:, bw:] = card
        if (hhair * hcov > 0.5).sum() < 200: hair_c = card_c

    # ---- surface
    D = U // 2
    dat = np.zeros((5 * D, 8 * D, 3), np.float32); dat[...] = (0, 0, 0.7)
    def nmap(part, w, soft, k):
        a = np.asarray(tex(src, part, 'normal').convert('RGB').resize((w, w), Image.BOX), np.float32)[..., :2] / 255 - 0.5
        return np.stack([ndimage.gaussian_filter(a[..., i], soft) for i in range(2)], -1) * k
    msk = np.zeros((5 * D, 8 * D, 3), np.float32)
    bn, bs = nmap('body', 5 * D, 0.6, 1.0), arr(tex(src, 'body', 'specular'), 5 * D)[..., 0]
    hn, hs = nmap('head', 3 * D, 0.8, 0.6), arr(tex(src, 'head', 'specular'), 3 * D)[..., 0]
    rt, rl = o.get('rough', (0.82, 0.85))
    Mb = {k: dilate(v, bcov) for k, v in M.items()}
    r = np.full((S, S), 0.75, np.float32)
    r = r * (1 - Mb['top']) + rt * Mb['top']; r = r * (1 - Mb['legs']) + rl * Mb['legs']
    r = r * (1 - Mb['acc']) + 0.6 * Mb['acc']; r = r * (1 - Mb['shoe']) + 0.42 * Mb['shoe']; r = r * (1 - Mb['skin']) + 0.55 * Mb['skin']
    r = up(r, 5 * D) - np.clip(bs * 0.8, 0, 0.12)
    dat[:, :5 * D] = np.dstack([bn, np.clip(r, 0.3, 1)])
    msk[:, :5 * D] = up(np.dstack([Mb['top'], Mb['legs'], Mb['acc']]), 5 * D)
    hsk, hhr = dilate(hskin, hcov), dilate(hhair, hcov)
    hr = 0.72 * (1 - hsk) + 0.58 * hsk
    v, u = np.mgrid[0:S, 0:S] / S
    hr = np.where((u > 0.2) & (u < 0.33) & (v > 0.86), 0.25, hr)
    hr = up(hr, 3 * D) - np.clip(hs * 0.6, 0, 0.1)
    dat[:3 * D, 5 * D:] = np.dstack([hn, np.clip(hr, 0.2, 1)])
    msk[:3 * D, 5 * D:, 2] = up(hhr, 3 * D)

    sheet = np.zeros((TH + TH // 2, TW, 3), np.float32)
    sheet[:TH] = col; sheet[TH:, :TW // 2] = ndimage.gaussian_filter(dat[..., 2], 0.8)[..., None]; sheet[TH:, TW // 2:] = msk
    os.makedirs(os.path.join(OUT, 'p'), exist_ok=True)
    img8(sheet).save(os.path.join(OUT, 'p', pid + '.webp'), quality=o.get('q', 80), method=6)
    nrm2 = np.concatenate([dat[..., 0], dat[..., 1]], 1) * NGAIN + 128 / 255
    img8(nrm2).convert('L').save(os.path.join(OUT, 'p', pid + '_n.webp'), quality=o.get('nq', 72), method=6)

    # ---- mesh
    T_ = np.nonzero(keep)[0]
    tri, part = B.tri[T_], B.part[T_]
    # per-corner skin weight and colour for the far mesh
    cuv = B.uv[T_]
    cskin = np.where(part[:, None] == 0, sample(Mb['skin'], cuv), np.where(part[:, None] == 1, sample(hsk, cuv), 0))
    cskin[eye[T_]] = 0
    ccol = np.where((part == 0)[:, None, None], sample(bl, cuv), sample(hl, cuv))
    cmask = np.where((part == 0)[:, None, None], sample(np.dstack([Mb['top'], Mb['legs'], Mb['acc']]), cuv), sample(np.dstack([hhr * 0, hhr * 0, hhr]), cuv))

    # atlas uv, v down (row 0 first)
    auv = np.zeros_like(cuv)
    for p, (x, y, w, h) in RECT.items():
        m = part == p
        auv[m, :, 0] = (x + huv[T_][m][..., 0] * w) / 8
        auv[m, :, 1] = (y + (1 - huv[T_][m][..., 1]) * h) / 5

    # vertex normals and occlusion in a standing pose
    nv = len(B.pos)
    vn = np.zeros((nv, 3)); np.add.at(vn, tri.ravel(), B.nrm[T_].reshape(-1, 3)); vn = norm(vn)
    W, P = stand_pose(rig)
    sp, sn = skin_pts(rig, W, P, B.pos, vn, B.W)
    solid = tri[part < 2]
    ao = occlusion(sp, sn, solid)
    e = np.concatenate([solid[:, [0, 1]], solid[:, [1, 2]], solid[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=nv)
    for _ in range(4):
        ao = np.where(deg > 0, 0.5 * ao + 0.5 * np.bincount(e[:, 0], ao[e[:, 1]], nv) / np.maximum(deg, 1), ao)
    # soften: the textures already carry some shading
    ao = np.clip(0.35 + 0.75 * ao, 0, 1)
    # hair cards take the shading of the head beneath and face outward
    hv = np.unique(tri[part == 2])
    if len(hv):
        ov = np.unique(solid); kd = cKDTree(B.pos[ov])
        _, j = kd.query(B.pos[hv], k=6)
        ao[hv] = np.maximum(ao[ov[j]].mean(1), 0.6)
        centre = rig.J[5] + [0, 0.1, 0.0]
        out = norm(B.pos[hv] - centre)
        blend = norm(vn[ov[j]].mean(1) * 0.6 + out * 0.4)
        vn2 = vn.copy(); vn2[hv] = blend
        hm = part == 2
        cn = B.nrm[T_].copy()
        cn[hm] = norm(vn2[tri[hm]] * 0.8 + cn[hm] * np.sign((cn[hm] * vn2[tri[hm]]).sum(-1, keepdims=True) + 1e-6) * 0.2)
    else:
        cn = B.nrm[T_]

    # weld corners
    key = np.concatenate([tri.reshape(-1, 1), np.round(auv.reshape(-1, 2) * 8192), np.round(cn.reshape(-1, 3) * 40), np.repeat(part, 3)[:, None]], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    vi = tri.ravel()[first]
    pos, nrm, uv = B.pos[vi], cn.reshape(-1, 3)[first], auv.reshape(-1, 2)[first]
    vpart = np.repeat(part, 3)[first]
    vskin = cskin.ravel()[first]
    vcol, vmask = ccol.reshape(-1, 3)[first], cmask.reshape(-1, 3)[first]
    order = np.argsort(-B.W[vi], 1)[:, :4]
    w4 = np.take_along_axis(B.W[vi], order, 1); w4 /= w4.sum(1, keepdims=True)
    idx = inv.reshape(-1, 3)

    # measurements for fitting props
    body_v = np.unique(tri[part == 0]); head_v = np.unique(tri[part == 1])
    hp = B.pos[head_v]; eyec = (rig.p('LEye') + rig.p('REye')) / 2
    skull = hp[(hp[:, 1] > eyec[1] + 0.02) & (np.abs(hp[:, 0]) < 0.13) & (hp[:, 2] > eyec[2] - 0.25)]
    bp = B.pos[body_v]
    torso = bp[(grp[body_v][:, :2].sum(1) > 0.7)]
    hips = bp[(grp[body_v][:, [0, 1, 6]].sum(1) > 0.7)]
    def ext(y0, y1, src=None):
        src = torso if src is None else src
        s = src[(src[:, 1] > y0) & (src[:, 1] < y1)]
        return [float(np.percentile(np.abs(s[:, 0]), 97)), float(np.percentile(s[:, 2], 3)), float(np.percentile(s[:, 2], 97))]
    allp = B.pos[np.unique(tri)]
    r3 = lambda a: [round(float(x), 4) for x in a]
    meta = dict(id=pid, src=src, sex=rig.sex, tags=tags.split(), h=round(float(allp[:, 1].max()), 3),
                top=r3(means['top']), legs=r3(means['legs']), acc=r3(means['acc']), skin=r3(skin_c), hair=r3(hair_c), card=r3(card_c),
                has=''.join(k[0] for k in ('top', 'legs', 'acc') if has[k]) + ('h' if (hhair * hcov > 0.5).sum() > 400 else ''),
                one=1 if o.get('one') else 0,
                skull=r3([np.percentile(np.abs(skull[:, 0]), 98), skull[:, 1].max(), np.percentile(skull[:, 2], 2), np.percentile(skull[:, 2], 98)]),
                chest=r3(ext(1.2, 1.35)), waist=r3(ext(1.0, 1.1)), hip=r3(ext(0.85, 0.98, hips)),
                nv=len(pos), nt=len(idx), cards=int((part == 2).sum()))
    # sort triangles: opaque first, cards last
    tpart = part
    o_ = np.argsort(tpart == 2, kind='stable'); idx = idx[o_]; tpart = tpart[o_]
    with open(os.path.join(WORK, pid + '.bin'), 'wb') as f:
        for a in (pos, nrm, uv, w4, vcol, vmask, np.stack([ao[vi], vskin], 1)):
            f.write(np.asarray(a, '<f4').tobytes())
        f.write(order.astype('u1').tobytes()); f.write(vpart.astype('u1').tobytes())
        f.write(b'\0' * ((-f.tell()) % 4))
        f.write(idx.astype('<u4').tobytes())
    json.dump(meta, open(os.path.join(WORK, pid + '.json'), 'w'))
    return f"{pid:9s} {src:20s} v={len(pos)} t={len(idx)} cards={meta['cards']} has={meta['has']} ao={ao.mean():.2f} {os.path.getsize(os.path.join(OUT, 'p', pid + '.webp')) // 1024}K+{os.path.getsize(os.path.join(OUT, 'p', pid + '_n.webp')) // 1024}K"


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    todo = [e for e in ROSTER if len(sys.argv) < 2 or e[0] in sys.argv[1:]]
    with Pool(os.cpu_count()) as p:
        for line in p.imap(build, todo): print(line, flush=True)
    json.dump([e[0] for e in ROSTER], open(os.path.join(WORK, 'roster.json'), 'w'))
