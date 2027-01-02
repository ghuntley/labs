"""Finds the individual stones or bricks of a laid surface so each can be levelled and toned on its own."""
import numpy as np
import cv2
from scipy import ndimage
from .texlib import resize, blur, norm01, sstep, luma, normal_from_height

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


def tone(c, seg, k=0.5, spread=0.0, seed=1):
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
    if spread:
        rng = np.random.default_rng(seed)
        tgt = tgt + rng.normal(0, spread, (count + 1, 1)) + rng.normal(0, spread * 0.3, (count + 1, 3))
    g = np.exp(tgt - lg)
    g[~ok] = 1
    G = resize(blur(g[lab].astype(np.float32), 1.0), N)
    w = resize(1 - joint, N)[..., None]
    return c * (1 + (G - 1) * w)


def crisp(h, n, c, ao, size, shoulder=0.12, keep=0.2, seed=3, seg=None):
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
    u = np.clip((d + k * 0.03) / (k * shoulder), 0, 1)
    prof = (1 - (1 - u) ** 2).astype(np.float32)
    x = (hs - hs.mean()) / (hs.std() + 1e-6)
    fine = x - blur(x, k * 0.15)
    # mortar sits in a shallow concave bed
    bed = np.clip(-d / (k * 0.12), 0, 1)
    out = prof * 0.78 + 0.14 - bed * 0.1 + np.clip(fine, -1, 1) * 0.06 * (0.3 + 0.7 * np.maximum(prof, bed))
    if seg is not None:
        lab, count, joint = seg
        _, fm = per_stone(resize(x, S), lab, count, (1 - joint) ** 2 + 1e-3)
        rng = np.random.default_rng(seed)
        jit = (np.clip((fm - np.median(fm[1:])) / max(fm[1:].std(), 1e-3), -2, 2) * 0.25 * keep + rng.normal(0, 0.02, count + 1)).astype(np.float32)
        out = out + resize(blur(jit[lab], 1.5), W) * prof
    return np.clip(resize(out.astype(np.float32), N), 0, 1)
