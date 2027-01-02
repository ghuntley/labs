"""Finds the individual stones or bricks of a laid surface so each can be levelled and toned on its own."""
import numpy as np
import cv2
from scipy import ndimage
from .texlib import resize, blur, norm01, sstep, luma, normal_from_height, height_from_normal, fbm

S = 512


def _otsu(v):
    u = (np.clip(v, 0, 1) * 255).astype(np.uint8)
    t, _ = cv2.threshold(u, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return t / 255


def _tiled(a, p):
    return np.pad(a, ((p, p), (p, p)) + (((0, 0),) if a.ndim == 3 else ()), mode='wrap')


def segment(h, n, r=None, ao=None, size=0.08):
    """-> (labels SxS, count, joint mask 0..1 at S) or None when no convincing layout is found.
    size: typical stone size as a share of the tile."""
    hs = resize(h, S)
    k = max(5, int(size * S * 0.6) | 1)
    p = k
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    bh = cv2.morphologyEx(_tiled(hs, p), cv2.MORPH_BLACKHAT, ker)[p:-p, p:-p]
    cues = [norm01(bh, 5, 98)]
    w = [1.0]
    slope = norm01(resize(1 - n[..., 2], S), 20, 98)
    cues.append(slope); w.append(0.5)
    for c, wt in ((r, 0.8), (ao, 0.8)):
        if c is None or c.std() < 0.01:
            continue
        c = resize(c, S)
        c = c - blur(c, size * S)
        corr = np.corrcoef(c[::4, ::4].ravel(), cues[0][::4, ::4].ravel())[0, 1]
        if abs(corr) > 0.3:
            cues.append(norm01(c * np.sign(corr), 10, 95)); w.append(wt * abs(corr) * 1.5)
    j = sum(c * q for c, q in zip(cues, w)) / sum(w)
    j = norm01(blur(j, 1.0), 2, 99)
    t = _otsu(j)
    body = (j < t).astype(np.uint8)
    P = int(size * S * 1.5)
    B = _tiled(body, P)
    B = cv2.morphologyEx(B, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    d = cv2.distanceTransform(B, cv2.DIST_L2, 5)
    # seeds: cores of stones, separated even where joints are faint
    rad = max(3, int(size * S * 0.35) | 1)
    loc = cv2.dilate(d, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rad, rad)))
    seeds = ((d > np.maximum(loc * 0.55, 2.0))).astype(np.uint8)
    cnt, mk = cv2.connectedComponents(seeds)
    area = np.bincount(mk.ravel())
    small = area < max(6, (size * S) ** 2 * 0.01)
    small[0] = False
    mk[small[mk]] = 0
    img = (np.dstack([_tiled(j, P)] * 3) * 255).astype(np.uint8)
    lab = cv2.watershed(img, mk.astype(np.int32))
    lab = np.maximum(lab, 0)
    # watershed lines take a neighbour's label
    for _ in range(2):
        lab = np.where(lab == 0, np.maximum(np.roll(lab, 1, 0), np.roll(lab, 1, 1)), lab)
    # one id for a stone and its wrapped copies: use the seed centroid modulo the tile
    ids = np.unique(mk[mk > 0])
    cen = ndimage.center_of_mass(np.ones_like(mk), mk, ids)
    remap = np.zeros(mk.max() + 1, np.int32)
    table = {}
    for i, (cy, cx) in zip(ids, cen):
        key = (int(round((cy - P) % S / 4)) % (S // 4), int(round((cx - P) % S / 4)) % (S // 4))
        hit = None
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                hit = hit or table.get(((key[0] + dy) % (S // 4), (key[1] + dx) % (S // 4)))
        if hit is None:
            hit = len(set(table.values())) + 1
            table[key] = hit
        remap[i] = hit
    lab = remap[lab][P:-P, P:-P]
    count = int(lab.max())
    if count < 6 or count > 1500:
        return None
    joint = sstep(t * 0.8, t * 1.25, j).astype(np.float32)
    return lab, count, joint


def per_stone(v, lab, count, w=None):
    """Weighted mean of v (SxS or SxSxC) inside each stone, spread back over the image."""
    w = np.ones((S, S), np.float32) if w is None else w
    tot = np.bincount(lab.ravel(), w.ravel(), count + 1) + 1e-6
    f = lambda c: np.bincount(lab.ravel(), (c * w).ravel(), count + 1) / tot
    if v.ndim == 2:
        m = f(v).astype(np.float32)
        return m[lab], m
    m = np.stack([f(v[..., i]) for i in range(v.shape[-1])], -1).astype(np.float32)
    return m[lab], m


def up(a, N):
    return cv2.resize(a, (N, N), interpolation=cv2.INTER_NEAREST)


def level(h, seg, keep=0.25, dome=0.35, grain=0.5, seed=3, inset=0.0, shoulder=0.9):
    """Height in 0..1 with every stone seated alike. Each stone keeps its scanned shape, measured from
    its own face down to its own joints; `keep` is the share of the original unevenness left in."""
    lab, count, joint = seg
    N = h.shape[0]
    x = (h - h.mean()) / (h.std() + 1e-6)
    xs = resize(x, S)
    body = (1 - joint) ** 2 + 1e-3
    gap = joint ** 2 + 1e-3
    face, fm = per_stone(xs, lab, count, body)
    foot, gm = per_stone(xs, lab, count, gap)
    span = np.maximum(fm - gm, np.median(fm[1:] - gm[1:]) * 0.6)
    # rounded profile from the distance to the joint
    P = 64
    core = _tiled((joint < 0.5).astype(np.uint8), P)
    core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    core = cv2.morphologyEx(core, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    edge = _tiled(lab, P)
    core[(edge != np.roll(edge, 1, 0)) | (edge != np.roll(edge, 1, 1))] = 0
    d = (cv2.distanceTransform(core, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - core, cv2.DIST_L2, 5))[P:-P, P:-P]
    dmax = np.array(ndimage.maximum(d, lab, np.arange(count + 1)), np.float32)
    reach = np.maximum(np.minimum(dmax, np.median(dmax[1:]) * 1.2), 2)[lab]
    u = np.clip((d - inset * reach) / (reach * shoulder), 0, 1)
    prof = 1 - (1 - u) ** 2.0
    F, Sp = resize(blur(fm[lab], 2.0), N), resize(blur(span[lab].astype(np.float32), 2.0), N)
    rel = np.clip((x - F) / Sp, -1.1, 0.3) + 1.0          # 1 on the face, 0 in the joint
    rng = np.random.default_rng(seed)
    med = np.median(fm[1:]); sd = max(fm[1:].std(), 1e-3)
    jit = (np.clip((fm - med) / sd, -2, 2) * 0.5 * keep + rng.normal(0, 0.03, count + 1)).astype(np.float32)
    J = resize(blur(jit[lab], 1.0), N)
    prof = resize(blur(prof.astype(np.float32), 1.2), N)
    fine = x - blur(x, N / 128)
    # the scanned shape may carve into the profile but not spill past the outline
    out = np.minimum(rel, prof * 1.3 + 0.15) * (1 - dome) + prof * dome
    out = out + J * np.clip(out, 0, 1) + fine / Sp * grain * dome
    return out.astype(np.float32)


def tone(c, seg, k=0.5, spread=0.0, seed=1, hue=0.0):
    """Pulls outlying stones toward the common colour and, with `spread`, scatters fresh variation."""
    lab, count, joint = seg
    N = c.shape[0]
    cs = resize(c, S)
    body = (1 - joint) ** 2 + 1e-3
    _, m = per_stone(cs, lab, count, body)
    area = np.bincount(lab.ravel(), body.ravel(), count + 1)
    ok = area > np.median(area[1:]) * 0.2
    med = np.median(m[ok], 0)
    lg = np.log(np.maximum(m, 1e-4) / med)
    # compress deviations softly: ordinary variety stays, standouts are reined in
    sd = np.maximum(lg[ok].std(0), 0.03)
    lim = sd * (1.6 - k)
    tgt = lim * np.tanh(lg / lim) * (1 - 0.4 * k)
    if spread or hue:
        # scatter evenly: no cluster of dark or pale stones that would betray the repeat
        ang = np.arange(S) / S * 2 * np.pi
        cy = np.arctan2(np.bincount(lab.ravel(), np.repeat(np.sin(ang), S), count + 1), np.bincount(lab.ravel(), np.repeat(np.cos(ang), S), count + 1))
        cx = np.arctan2(np.bincount(lab.ravel(), np.tile(np.sin(ang), S), count + 1), np.bincount(lab.ravel(), np.tile(np.cos(ang), S), count + 1))
        cen = np.stack([cy, cx], 1) / (2 * np.pi)

        def scatter(sd, s):
            rng = np.random.default_rng(s)
            v = np.clip(rng.normal(0, 1, count + 1), -1.8, 1.8)
            dd = np.abs(cen[:, None] - cen[None]); dd = np.minimum(dd, 1 - dd)
            wgt = np.exp(-(dd ** 2).sum(-1) / (2 * 0.09 ** 2)); np.fill_diagonal(wgt, 0)
            for _ in range(4):
                v = v - 0.8 * (wgt @ v) / (wgt.sum(1) + 1e-6)
            return (v / (v.std() + 1e-6) * sd)[:, None]
    if spread:
        rng = np.random.default_rng(seed)
        tgt = tgt + scatter(spread, seed) + rng.normal(0, spread * 0.2, (count + 1, 3))
    if hue:
        # firing and weathering shift single stones along a warm-cool axis and vary their saturation
        w = scatter(hue, seed + 11); q = scatter(hue * 2.5, seed + 12)
        chroma = np.log(np.maximum(med, 1e-4) / max(float(luma(med)), 1e-4))
        tgt = tgt + w * np.array([0.4, 0.25, -0.8]) + np.clip(q, -0.45, 0.35) * chroma
    g = np.exp(tgt - lg)
    g[~ok] = 1
    G = resize(blur(g[lab].astype(np.float32), 1.0), N)
    w = resize(1 - joint, N)[..., None]
    return c * (1 + (G - 1) * w)


def crisp(h, n, c, ao, size, shoulder=0.12, keep=0.2, seed=3, seg=None, grow=0.0, nick=0.0, out_seg=None):
    """Rebuilds the relief of brickwork whose scanned displacement is soft: the outline of every brick is
    traced at full resolution from colour and occlusion, then given a short rounded shoulder."""
    N = h.shape[0]
    W = min(N, 1024)
    k = size * W
    cs = resize(c, W)
    y = luma(cs)
    ch = (cs.max(-1) - cs.min(-1)) / (cs.max(-1) + 1e-3)
    hs = resize(h, W)
    ref = hs - blur(hs, k)
    cues, w = [], []
    for q, wt in ((y, 1.0), (ch, 1.2), (resize(ao, W) if ao is not None else None, 0.8), (hs, 0.8)):
        if q is None:
            continue
        q = blur(q, W / 700)
        q = q - blur(q, k * 1.5)
        corr = np.corrcoef(q[::4, ::4].ravel(), ref[::4, ::4].ravel())[0, 1]
        if abs(corr) < 0.2:
            continue
        cues.append(norm01(-q * np.sign(corr), 5, 97)); w.append(wt * abs(corr))
    j = norm01(sum(a * b for a, b in zip(cues, w)) / sum(w), 2, 99)
    t = _otsu(j)
    P = int(k)
    core = _tiled((blur(j, W / 450) < t * 1.15).astype(np.uint8), P)
    e = max(3, int(W / 300) | 1)
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (e, e))
    core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, ker)
    core = cv2.morphologyEx(core, cv2.MORPH_OPEN, ker)
    # fill pits inside faces
    inv, cnt = ndimage.label(1 - core)
    area = np.bincount(inv.ravel())
    core[(area[inv] < (k * 0.25) ** 2) & (inv > 0)] = 1
    d = cv2.distanceTransform(core, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - core, cv2.DIST_L2, 5)
    d = blur(d[P:-P, P:-P].astype(np.float32), W / 600)
    if nick:
        # small bites out of the arrises
        b = fbm(W, seed + 5, 24, 3, 0.6)
        d = d - sstep(0.62, 0.8, b) * k * nick
    # the shoulder lies inside the traced outline, so its flanks carry brick and not mortar
    u = np.clip((d + k * (0.005 + grow)) / (k * shoulder), 0, 1)
    prof = (1 - (1 - u) ** 2).astype(np.float32)
    x = (hs - hs.mean()) / (hs.std() + 1e-6)
    fine = x - blur(x, k * 0.15)
    # mortar sits in a shallow concave bed
    bed = np.clip(-d / (k * 0.12), 0, 1)
    out = prof * 0.78 + 0.14 - bed * 0.1 + np.clip(blur(fine, W / 500), -1, 1) * 0.05 * np.maximum(sstep(0.8, 1.0, prof), bed)
    if out_seg is not None:
        seg = blocks(prof > 0.5, size)
        out_seg.append(seg)
    if seg is not None:
        lab, count, joint = seg
        _, fm = per_stone(resize(x, S), lab, count, (1 - joint) ** 2 + 1e-3)
        rng = np.random.default_rng(seed)
        jit = (np.clip((fm - np.median(fm[1:])) / max(fm[1:].std(), 1e-3), -2, 2) * 0.25 * keep + rng.normal(0, 0.02, count + 1)).astype(np.float32)
        out = out + resize(blur(jit[lab], 1.5), W) * prof
    return np.clip(resize(out.astype(np.float32), N), 0, 1)


def _wrap_label(m):
    """Connected components of a mask that wraps around the tile."""
    lab, cnt = ndimage.label(m)
    parent = np.arange(cnt + 1)

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    for a, b in ((lab[0], lab[-1]), (lab[:, 0], lab[:, -1])):
        for i, j in set(zip(a[(a > 0) & (b > 0)].tolist(), b[(a > 0) & (b > 0)].tolist())):
            parent[find(i)] = find(j)
    return np.array([find(i) for i in range(cnt + 1)])[lab]


def dress(h, n, seg, size, r=None, ao=None, shoulder=0.16, keep=0.25, scan=0.5, crown=0.08, seed=3, grow=0.0, out_seg=None, shape=0.0, hull=0.0, c=None):
    """Rebuilds laid stones as solid blocks. Outlines are traced from the slopes of the normal map, which
    are crisper and more even than scanned displacement; each block gets a rounded shoulder of fixed
    width and a nearly flat top that keeps the scan's broad undulation. Fine grain stays in the normal
    map, where it cannot fray the silhouette."""
    N = h.shape[0]
    W = min(N, 1024)
    k = size * W
    z = lambda a: ((a - a.mean()) / (a.std() + 1e-6)).astype(np.float32)
    hp = lambda a, s=0.35: z(a - blur(a, k * s))
    nn = resize(n, W)
    x = hp(height_from_normal(nn))
    cues = [(x, 1.0), (hp(resize(h, W)), 0.4)]
    for q, wt in ((ao, 0.6), (r, 0.4)):
        if q is None or q.std() < 0.01:
            continue
        q = hp(blur(resize(q, W), W / 500))
        corr = np.corrcoef(q[::4, ::4].ravel(), x[::4, ::4].ravel())[0, 1]
        if abs(corr) > 0.3:
            cues.append((q * np.sign(corr), wt * abs(corr) * 1.5))
    s = norm01(sum(np.clip(c, -3, 3) * w for c, w in cues), 2, 98)
    s = blur(s, k * 0.02)
    P = int(k)
    core = _tiled((s > _otsu(s)).astype(np.uint8), P)
    e = max(3, int(k * 0.07) | 1)
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (e, e))
    core = cv2.morphologyEx(core, cv2.MORPH_OPEN, ker)
    core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, ker)
    for v, lim in ((0, 0.35), (1, 0.3)):
        inv, _ = ndimage.label((core == v).astype(np.uint8))
        area = np.bincount(inv.ravel())
        core[(area[inv] < (k * lim) ** 2) & (inv > 0)] = 1 - v
    core = (cv2.GaussianBlur(core.astype(np.float32), (0, 0), k * 0.025) > 0.5).astype(np.uint8)
    if hull:
        d, traced = setts(h, n, size, r, ao, c, hull)
    else:
        d = cv2.distanceTransform(core, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - core, cv2.DIST_L2, 5)
        d = blur(d[P:-P, P:-P].astype(np.float32), W / 500)
        traced = blocks(core[P:-P, P:-P], size) if out_seg is not None else None
    if out_seg is not None:
        out_seg.append(traced)
    sw = k * shoulder
    d = d + k * grow
    u = np.clip((d + sw * 0.2) / sw, 0, 1)
    prof = np.sqrt(1 - (1 - u) ** 2) * 0.5 + (u * u * (3 - 2 * u)) * 0.5
    dome = np.clip(d / (k * 0.4), 0, 1)
    dome = 1 - (1 - dome) ** 2
    # broad undulation inside each top
    wgt = sstep(0.4, 1.0, u).astype(np.float32) + 1e-3
    inner = blur(x * wgt, k * 0.07) / blur(wgt, k * 0.07)
    wide = blur(x * wgt, k * 0.3) / blur(wgt, k * 0.3)
    und = np.clip((inner - wide) * 0.12 * scan, -0.12, 0.08)
    # one offset per connected block, so a wrongly split stone never shows a step
    blk = _wrap_label(d > -sw * 0.2)
    cnt = int(blk.max())
    rng = np.random.default_rng(seed)
    hs = z(resize(h, W))
    tot = np.bincount(blk.ravel(), minlength=cnt + 1) + 1e-6
    fm = np.bincount(blk.ravel(), hs.ravel(), cnt + 1) / tot
    jit = (np.clip(fm, -2, 2) * 0.2 * keep + rng.normal(0, 0.03, cnt + 1)).astype(np.float32)
    J = blur(jit[blk], 1.5)
    bed = np.clip(-d / (k * 0.15), 0, 1)
    out = 0.1 - bed * 0.08 + prof * (0.74 + crown * dome + und * sstep(0.5, 1.0, u) + J)
    if shape:
        # keep part of the scanned form of each stone, measured between its own face and foot
        top = blur(hs * wgt, k * 0.4) / np.maximum(blur(wgt, k * 0.4), 1e-3)
        gw = (1 - sstep(0.0, 0.3, u)).astype(np.float32) + 1e-3
        foot = blur(hs * gw, k * 0.4) / np.maximum(blur(gw, k * 0.4), 1e-3)
        rel = np.clip((blur(hs, W / 500) - foot) / np.maximum(top - foot, 0.5), -0.1, 1.3)
        own = 0.1 + np.minimum(rel, prof * 1.15 + 0.05) * (0.74 + J)
        out = out * (1 - shape) + own * shape
    if hull:
        out = out * (0.98 / max(float(np.percentile(out, 99.5)), 1e-3))
    return np.clip(resize(blur(out.astype(np.float32), W / 900), N), 0, 1)


def bleed(c, h, reach):
    """Carries the colour of each face down over its flanks. Seen from above a flank is a few texels of
    mixed face and joint; seen from the side it is a wall of the stone itself. reach: texels."""
    N = h.shape[0]
    W = min(N, 1024)
    r = reach * W / N
    hs = resize(h, W)
    lo, hi = np.percentile(hs[::4, ::4], [10, 80])
    v = (hs - lo) / max(hi - lo, 1e-3)
    g = normal_from_height(blur(hs, 1.0), r * 2)
    steep = 1 - g[..., 2]
    face = (sstep(0.7, 0.9, v) * (1 - sstep(0.1, 0.3, steep))).astype(np.float32)
    cs = resize(c, W)
    num = blur(cs * face[..., None], r * 0.6); den = blur(face, r * 0.6)[..., None]
    fill = num / np.maximum(den, 1e-4)
    w = (sstep(0.15, 0.5, v) * (1 - face) * sstep(0.02, 0.15, den[..., 0])).astype(np.float32)
    # keep the grain of the original texels, swap only their tone
    base = blur(cs, r * 0.25)
    gain = np.clip(fill / np.maximum(base, 1e-4), 0.5, 2.0)
    G = resize((1 + (gain - 1) * (w * 0.85)[..., None]).astype(np.float32), N)
    return np.clip(c * G, 0, 1)


def joints(c, h, gain):
    """Scales the colour of what lies in the joints: soil between setts is darker than the stone."""
    lo, hi = np.percentile(h[::4, ::4], [10, 80])
    v = (h - lo) / max(hi - lo, 1e-3)
    w = 1 - sstep(0.1, 0.45, v)
    return np.clip(c * (1 + (gain - 1) * w)[..., None], 0, 1)


def blocks(core, size):
    """Segmentation in the form segment() returns, from a traced mask of separate blocks. Every texel
    belongs to its nearest block, so a tone or offset never steps inside one."""
    m = resize(core.astype(np.float32), S) > 0.5
    lab = _wrap_label(m)
    area = np.bincount(lab.ravel())
    keep = np.where(area > (size * S) ** 2 * 0.08)[0]
    keep = keep[keep > 0]
    remap = np.zeros(len(area), np.int32); remap[keep] = np.arange(1, len(keep) + 1)
    lab = remap[lab]
    P = 128
    t = _tiled(lab, P)
    idx = ndimage.distance_transform_edt(t == 0, return_distances=False, return_indices=True)
    full = t[idx[0], idx[1]][P:-P, P:-P]
    return full, len(keep), (1 - blur(m.astype(np.float32), 1.0)).astype(np.float32)


def setts(h, n, size, r=None, ao=None, c=None, hull=0.7, gap=0.025):
    """Outlines of tightly laid setts. Joints are found as thin lines in roughness, occlusion and colour;
    each stone owns one cell between them and is squared off toward its convex hull, as dressed stone is.
    -> (signed distance in texels at W, positive inside; segmentation)"""
    W = min(h.shape[0], 1024)
    k = size * W
    z = lambda a: ((a - a.mean()) / (a.std() + 1e-6)).astype(np.float32)
    P = int(k * 1.5)
    e = max(5, int(k * 0.3) | 1)
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (e, e))
    line = lambda a: norm01(cv2.morphologyEx(_tiled(blur(a.astype(np.float32), W / 700), e), cv2.MORPH_BLACKHAT, ker)[e:-e, e:-e], 30, 98)
    x = height_from_normal(resize(n, W))
    x = z(x - blur(x, k * 0.4))
    j = line(x) * 0.6 + line(z(resize(h, W))) * 0.4
    cues = [(q, 1.0) for q in (r, ao) if q is not None and q.std() > 0.01]
    if c is not None:
        cs = resize(c, W)
        cues += [(luma(cs), 0.6), (cs[..., 1] - (cs[..., 0] + cs[..., 2]) / 2, 0.8)]
    for q, wt in cues:
        q = z(resize(q, W))
        corr = np.corrcoef(blur(q, 3)[::4, ::4].ravel(), x[::4, ::4].ravel())[0, 1]
        if abs(corr) > 0.2:
            j = j + line(q * np.sign(corr)) * wt * min(1.0, abs(corr) * 1.8)
    j = blur(norm01(j, 5, 99), k * 0.012)
    T = _tiled(j, P)
    t = _otsu(j)
    o = max(3, int(k * 0.1) | 1)
    ok = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (o, o))
    body = cv2.morphologyEx((T < t).astype(np.uint8), cv2.MORPH_OPEN, ok)
    d = cv2.distanceTransform(body, cv2.DIST_L2, 5)
    rad = int(k * 0.6) | 1
    loc = cv2.dilate(d, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rad, rad)))
    seeds = (d > np.maximum(loc * 0.65, k * 0.14)).astype(np.uint8)
    cnt, mk = cv2.connectedComponents(seeds)
    area = np.bincount(mk.ravel())
    mk[(area < (k * 0.1) ** 2)[mk]] = 0
    img = (np.dstack([T] * 3) * 255).astype(np.uint8)
    raw = cv2.watershed(img, mk.astype(np.int32))
    lab = np.maximum(raw, 0)
    # a crack across one stone is not a joint: rejoin neighbours whose shared border is faint
    A, B = lab[:, :-2].ravel(), lab[:, 2:].ravel()
    V = cv2.dilate(T, np.ones((5, 5), np.uint8))[:, 1:-1].ravel()
    A2, B2 = lab[:-2].ravel(), lab[2:].ravel()
    V2 = cv2.dilate(T, np.ones((5, 5), np.uint8))[1:-1].ravel()
    A, B, V = np.concatenate([A, A2]), np.concatenate([B, B2]), np.concatenate([V, V2])
    q = (A > 0) & (B > 0) & (A != B)
    A, B, V = np.minimum(A[q], B[q]), np.maximum(A[q], B[q]), V[q]
    key, inv = np.unique(A.astype(np.int64) * 100000 + B, return_inverse=True)
    num = np.bincount(inv); val = np.bincount(inv, V) / num
    size_ = np.bincount(lab.ravel(), minlength=cnt).astype(float)
    med = np.median(size_[size_ > 0]); typ = np.median(val[num > k * 0.3])
    par = np.arange(cnt)
    def root(i):
        while par[i] != i: i = par[i]
        return i
    for i in np.argsort(val):
        if num[i] < k * 0.3: continue
        a, b = root(int(key[i] // 100000)), root(int(key[i] % 100000))
        if a == b: continue
        tot = size_[a] + size_[b]
        small = min(size_[a], size_[b]) < med * 0.6
        if small and tot < med * 1.3 and val[i] < typ * 0.9:
            par[b] = a; size_[a] = tot
    for _ in range(3):
        lab = np.where(lab == 0, np.maximum(np.roll(lab, 1, 0), np.roll(lab, 1, 1)), lab)
    lab = np.array([root(i) for i in range(cnt)])[lab]
    out = np.zeros(T.shape, np.uint8)
    g = max(1, int(round(k * gap)))
    gk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * g + 1, 2 * g + 1))
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        cell = np.pad((lab[sl] == i).astype(np.uint8), 2)
        own = cv2.erode(cell, gk)
        # only clear joint may be taken from the rim of the cell
        rim = cv2.distanceTransform(own, cv2.DIST_L2, 5)
        jj = np.pad(T[sl], 2, constant_values=1)
        m = ((own > 0) & ((jj < t * 1.35) | (rim > k * 0.08))).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, ok)
        cc, nc = ndimage.label(m)
        if nc == 0:
            continue
        m = (cc == 1 + np.argmax(np.bincount(cc.ravel())[1:])).astype(np.uint8)
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        hv = np.zeros_like(m)
        cv2.fillConvexPoly(hv, cv2.convexHull(cs[0]), 1)
        away = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
        f = ((m > 0) | ((hv > 0) & (away < k * 0.15 * hull))).astype(np.uint8) & own
        out[sl] |= f[2:-2, 2:-2]
    core = (cv2.GaussianBlur(out.astype(np.float32), (0, 0), k * 0.035) > 0.5).astype(np.uint8)
    d = cv2.distanceTransform(core, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - core, cv2.DIST_L2, 5)
    d = blur(d[P:-P, P:-P].astype(np.float32), W / 600)
    return d, blocks(core[P:-P, P:-P] > 0, size)
