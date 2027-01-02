"""Lays masonry afresh from the faces of a scan.

Scanned brickwork and paving often has joints far wider than built work, soft displacement and a repeat
small enough to spot. Here every sound face is lifted out of the scan and set again in courses of true
size, with joints of true width. Each block is a solid piece with its own outline, chips, height and
tilt; its colour, grain and roughness are the scanned ones. Joints are filled from a second scan or with
patches quilted from the joints of the same one.

Courses lie on an exact grid, so the runtime can deal them out afresh (`tile='courses'`, see layout()).
"""
import numpy as np
import cv2
from scipy import ndimage
from . import sources
from .texlib import resize, blur, norm01, sstep, luma, fbm, unit, normal_from_height, height_from_normal, to_lin, hexc, load

def _otsu(v):
    u = (np.clip(v, 0, 1) * 255).astype(np.uint8)
    t, _ = cv2.threshold(u, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return t / 255


def _tiled(a, p):
    return np.pad(a, ((p, p), (p, p)) + (((0, 0),) if a.ndim == 3 else ()), mode='wrap')


def _ell(v):
    v = max(3, int(v) | 1)
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (v, v))


def face_score(h, n, c, r, ao, k):
    """0..1 likelihood that a texel is the face of a block. Every map that separates face from joint
    votes, weighted by how cleanly it separates them and how well it agrees with the relief."""
    W = h.shape[0]
    x = height_from_normal(n); x = x - blur(x, k * 0.5)
    hs = h - blur(h, k * 0.5)
    ref = norm01(blur(x, W / 500)) + norm01(blur(hs, W / 500))
    ch = c.max(-1) - c.min(-1)
    cands = [(x, 0.5), (hs, 0.4), (r, 1.0), (ao, 0.8), (luma(c), 0.7), (ch, 0.8), (c[..., 1] - (c[..., 0] + c[..., 2]) / 2, 0.8)]
    acc, tot = np.zeros_like(h), 0.0
    for q, wt in cands:
        if q is None or q.std() < 0.005:
            continue
        q = blur(q.astype(np.float32), W / 800)
        corr = np.corrcoef(q[::4, ::4].ravel(), ref[::4, ::4].ravel())[0, 1]
        if abs(corr) < 0.35:
            continue
        v = norm01(q * np.sign(corr), 2, 98)
        t = _otsu(v)
        a, b = v[v > t], v[v <= t]
        if not 0.45 < len(a) / v.size < 0.95:
            continue
        sep = (a.mean() - b.mean()) / np.sqrt(a.var() + b.var() + 1e-6)
        # centre each vote on its own threshold
        v = np.where(v > t, 0.5 + 0.5 * (v - t) / max(np.median(a) - t, 0.05), 0.5 - 0.5 * (t - v) / max(t - np.median(b), 0.05))
        w = wt * abs(corr) * min(sep, 4.0) ** 2
        acc += np.clip(v, 0, 1) * w; tot += w
    return (acc / max(tot, 1e-6)).astype(np.float32)


def trace(h, n, c, r, ao, size, bias=0.0, long=1.0):
    """Finds every block of a laid surface at its full extent. Works on a wrapped canvas.
    -> dict(score, lab, P, W, k): `lab` labels blocks on the canvas padded by P texels."""
    W = min(h.shape[0], 1024)
    k = size * W
    R_ = lambda a: None if a is None else resize(a, W)
    s = face_score(R_(h), R_(n), R_(c), R_(r), R_(ao), k)
    P = min(W, int(k * (1.2 + long)))
    T = _tiled(s, P)
    body = (cv2.GaussianBlur(T, (0, 0), max(1.0, k * 0.015)) > 0.5 + bias).astype(np.uint8)
    body = cv2.morphologyEx(body, cv2.MORPH_OPEN, _ell(k * 0.06))
    inv, _ = ndimage.label(1 - body)
    area = np.bincount(inv.ravel())
    body[(area[inv] < (k * 0.4) ** 2) & (inv > 0)] = 1
    # Seeds come from a stricter reading of the score, which parts blocks that touch.
    Ts = cv2.GaussianBlur(T, (0, 0), max(1.0, k * 0.03))
    strict = (Ts > 0.5 + bias + 0.22).astype(np.uint8)
    strict = cv2.morphologyEx(strict, cv2.MORPH_OPEN, _ell(k * 0.12))
    d = cv2.distanceTransform(strict, cv2.DIST_L2, 5)
    loc = cv2.dilate(d, _ell(k * 0.8))
    seeds = (d > np.maximum(loc * 0.55, k * 0.1)).astype(np.uint8)
    cnt, mk = cv2.connectedComponents(seeds)
    area = np.bincount(mk.ravel())
    mk[(area < (k * 0.1) ** 2)[mk]] = 0
    # blocks the strict reading lost get a seed of their own
    bl, bn = ndimage.label(body)
    has = np.bincount(bl[mk > 0], minlength=bn + 1)
    ba = np.bincount(bl.ravel(), minlength=bn + 1)
    lost = np.where((has == 0) & (ba > (k * 0.4) ** 2))[0]; lost = lost[lost > 0]
    if len(lost):
        db = cv2.distanceTransform(body, cv2.DIST_L2, 5)
        mx = np.zeros(bn + 1, np.float32); mx[lost] = ndimage.maximum(db, bl, lost)
        add = (mx[bl] > 0) & (db > mx[bl] * 0.6)
        mk[add] = bl[add] + cnt
    cost = norm01(1 - Ts, 1, 99)
    img = (np.dstack([cost] * 3) * 255).astype(np.uint8)
    lab = np.maximum(cv2.watershed(img, mk.astype(np.int32)), 0)
    # rejoin pieces of one block when their shared border runs through face and not along a joint
    cnt = int(lab.max()) + 1
    A = np.concatenate([lab[:, :-2].ravel(), lab[:-2].ravel()]); B = np.concatenate([lab[:, 2:].ravel(), lab[2:].ravel()])
    V = cv2.erode(T, np.ones((5, 5), np.uint8))
    V = np.concatenate([V[:, 1:-1].ravel(), V[1:-1].ravel()])
    q = (A > 0) & (B > 0) & (A != B)
    A, B, V = np.minimum(A[q], B[q]), np.maximum(A[q], B[q]), V[q]
    key, inv = np.unique(A.astype(np.int64) * 100000 + B, return_inverse=True)
    num = np.bincount(inv); val = np.bincount(inv, V) / np.maximum(num, 1)
    size_ = np.bincount(lab[body > 0], minlength=cnt).astype(float)
    med = np.median(size_[size_ > 0])
    par = np.arange(cnt)
    def root(i):
        while par[i] != i: i = par[i]
        return i
    for i in np.argsort(-val):
        if num[i] < k * 0.2 or val[i] < 0.45:
            continue
        a, b = root(int(key[i] // 100000)), root(int(key[i] % 100000))
        if a == b: continue
        tot = size_[a] + size_[b]
        if (tot < med * 1.25 and val[i] > 0.55) or (long > 1 and val[i] > 0.7 and tot < med * 2.5) or min(size_[a], size_[b]) < med * 0.25:
            par[b] = a; size_[a] = tot
    for _ in range(3):
        lab = np.where(lab == 0, np.maximum(np.roll(lab, 1, 0), np.roll(lab, 1, 1)), lab)
    lab = np.array([root(i) for i in range(cnt)], np.int32)[lab]
    return dict(score=T, lab=lab, body=body, P=P, W=W, k=k)


def _each(tr, pad):
    """Yields (slices, cell mask, face mask) once per block, taking the copy whose centre lies in the tile."""
    lab, P, W = tr['lab'], tr['P'], tr['W']
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        yy, xx = np.nonzero((lab[sl] == i) & (tr['body'][sl] > 0))
        if not len(yy):
            continue
        cy, cx = yy.mean() + sl[0].start - P, xx.mean() + sl[1].start - P
        if not (0 <= cy < W and 0 <= cx < W):
            continue
        sl = tuple(slice(max(s.start - pad, 0), min(s.stop + pad, lab.shape[0])) for s in sl)
        cell = (lab[sl] == i).astype(np.uint8)
        m = cell & tr['body'][sl]
        cc, nc = ndimage.label(m)
        if nc == 0:
            continue
        m = (cc == 1 + np.argmax(np.bincount(cc.ravel())[1:])).astype(np.uint8)
        yield sl, cell, m


def _sdf(m):
    return (cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)).astype(np.float32)


def _profile(d, sw, round_):
    """Shoulder of a block: a steep flank that turns over into the face. round_ 0 is a chamfer, 1 a bullnose."""
    u = np.clip(d / sw, 0, 1)
    return (u * (1 - round_) + np.sqrt(1 - (1 - u) ** 2) * round_).astype(np.float32), u


def _slopes(n):
    return (n[..., :2] / np.maximum(n[..., 2:], 0.35)).astype(np.float32)


def _crop(a, y0, x0, hh, ww):
    N = a.shape[0]
    return a[np.ix_(np.arange(y0, y0 + hh) % N, np.arange(x0, x0 + ww) % N)]


def _extend(a, m):
    """Fills outside mask m by mirroring the inside over its border, so grain carries on without smears."""
    _, (iy, ix) = ndimage.distance_transform_edt(m == 0, return_indices=True)
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]
    my = np.clip(2 * iy - yy, 0, m.shape[0] - 1); mx = np.clip(2 * ix - xx, 0, m.shape[1] - 1)
    ok = m[my, mx] > 0
    return a[np.where(ok, my, iy), np.where(ok, mx, ix)]


def _dips(prof, sep, depth):
    """Indices of the minima of a wrapped profile that stand at least `depth` below its median."""
    n = len(prof)
    thr = np.median(prof) - depth
    out = []
    for i in np.argsort(prof):
        if prof[i] > thr:
            break
        if all(min(abs(i - j), n - abs(i - j)) >= sep for j in out):
            out.append(int(i))
    return sorted(out)


def _span(prof, lo, hi):
    """Tightens [lo, hi] to where the profile stays above its midpoint."""
    seg = prof[lo:hi]
    on = np.nonzero(seg > (np.percentile(seg, 10) + np.percentile(seg, 75)) / 2)[0]
    return (lo + on[0], lo + on[-1] + 1) if len(on) > (hi - lo) * 0.4 else (lo, hi)


def trace_courses(h, n, c, r, ao, size, aspect):
    """Finds the blocks of coursed brickwork: bed joints from the profile down the wall, then head joints
    along each course. Stains inside a brick do not run its full height, so they do not part it.
    Same result as trace()."""
    W = min(h.shape[0], 1024)
    k = size * W
    R_ = lambda a: None if a is None else resize(a, W)
    s = face_score(R_(h), R_(n), R_(c), R_(r), R_(ao), k)
    sm = lambda p: ndimage.gaussian_filter1d(p, max(1.0, k * 0.03), mode='wrap')
    beds = _dips(sm(s.mean(1)), k * 0.7, 0.15)
    P = min(W, int(k * (1.5 + aspect)))
    T = _tiled(s, P)
    lab = np.zeros(T.shape, np.int32); body = np.zeros(T.shape, np.uint8)
    s2 = np.tile(s, (2, 2))
    i = 0
    for a, b in zip(beds, beds[1:] + [v + W for v in beds[:1]]):
        m = (b - a) // 5
        # a head joint is low over most of the course's height
        col = sm(np.percentile(s2[a + m:b - m, :W], 70, axis=0))
        heads = _dips(col, k * 0.8, 0.3)
        if len(heads) < 2:
            continue
        col2 = np.tile(col, 2)
        for x0, x1 in zip(heads, heads[1:] + [heads[0] + W]):
            x0, x1 = _span(col2, x0, x1)
            q = (x1 - x0) // 8
            y0, y1 = _span(s2[a:b, x0 + q:x1 - q].mean(1), 0, b - a)
            Y, X = a + y0, x0
            if Y + (y1 - y0) / 2 >= W: Y -= W
            if X + (x1 - x0) / 2 >= W: X -= W
            i += 1
            box = (slice(Y + P, Y + P + y1 - y0), slice(X + P, X + P + x1 - x0))
            lab[box] = i; body[box] = 1
    return dict(score=T, lab=lab, body=body, P=P, W=W, k=k)


def _pieces(tr):
    """Yields (y, x, mask) per block."""
    for sl, cell, m in _each(tr, 2):
        ys, xs = np.nonzero(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        yield sl[0].start + y0, sl[1].start + x0, m[y0:y1, x0:x1]


def _litter(raw, core, K):
    """Mask of what lies on a stone face: leaves, weeds, gum, bright grit. Judged on the ungraded scan."""
    sm = cv2.GaussianBlur(raw.astype(np.float32), (0, 0), max(0.8, K * 0.012))
    y = np.maximum(luma(sm), 0.02)
    ch = sm / y[..., None]
    q = core > 0
    my, mc = np.median(y[q]), np.median(ch[q], 0)
    off = np.linalg.norm(ch - mc, axis=-1)
    lim = max(0.12, np.median(off[q]) * 3.5)
    bad = ((off > lim) | (np.abs(y - my) > max(0.16, np.median(np.abs(y[q] - my)) * 5))).astype(np.uint8)
    bad = cv2.morphologyEx(bad, cv2.MORPH_OPEN, _ell(3))
    return cv2.dilate(bad, _ell(K * 0.07)) & core


def _mend(a, bad, ok):
    """Covers `bad` texels with sound stone from elsewhere on the same face."""
    hh, ww = bad.shape
    out = a.copy(); todo = bad > 0
    for dy, dx in ((0.5, 0.5), (0.5, 0.0), (0.0, 0.5), (0.3, 0.6), (0.6, 0.3)):
        sy, sx = int(hh * dy), int(ww * dx)
        src_ok = np.roll(ok, (sy, sx), (0, 1)) & todo
        out[src_ok] = np.roll(a, (sy, sx), (0, 1))[src_ok]
        todo &= ~src_ok
        if not todo.any():
            break
    return _extend(out, (~todo).astype(np.uint8)) if todo.any() else out


def harvest(M, c, size, long=0.5, inset=0.06, grainW=0.06, aspect=0.0, sweep=False):
    """-> list of faces {c, s (fine slopes), u (undulation), r, d (outline), aspect}, joint samples."""
    N = c.shape[0]
    args = (M['h'], M['n'], M['c'], M.get('r'), M.get('ao'), size)
    tr = trace_courses(*args, aspect) if aspect else trace(*args, 0.0, long)
    W, P, k = tr['W'], tr['P'], tr['k']
    f = N / W
    K = k * f
    sl_ = _slopes(M['n'])
    sig = max(1.5, K * grainW)
    fine = sl_ - np.dstack([blur(sl_[..., 0], sig), blur(sl_[..., 1], sig)])
    r = M['r'] if M.get('r') is not None else np.full((N, N), 0.7, np.float32)
    h = M['h']
    faces = []
    for y0, x0, m in _pieces(tr):
        hh, ww = m.shape
        if m.mean() < 0.72 or min(hh, ww) < k * 0.45:
            continue
        if aspect:
            # leave out faces with a joint or a crack running through them
            prof = tr['score'][y0 + hh // 5:y0 + hh - hh // 5, x0 + ww // 10:x0 + ww - ww // 10]
            prof = ndimage.gaussian_filter1d(np.percentile(prof, 60, axis=0), max(1.0, k * 0.03))
            if prof.min() < np.median(prof) - 0.3:
                continue
        Y, X, HH, WW = [int(round(v * f)) for v in (y0 - P, x0 - P, hh, ww)]
        mm = cv2.resize(m.astype(np.float32), (WW, HH), interpolation=cv2.INTER_LINEAR)
        d = _sdf(np.pad((mm > 0.5).astype(np.uint8), 1))[1:-1, 1:-1]
        core = (d > K * inset).astype(np.uint8)
        if core.mean() < 0.4:
            continue
        z = _crop(h, Y, X, HH, WW)
        cc, ss, rr = _crop(c, Y, X, HH, WW), _crop(fine, Y, X, HH, WW), _crop(r, Y, X, HH, WW)
        litter = 0.0
        if sweep:
            bad = _litter(_crop(M['c'], Y, X, HH, WW), core, K)
            litter = bad.sum() / max(core.sum(), 1)
            if litter > 0.25:
                continue
            if litter > 0:
                ok = (core > 0) & (bad == 0)
                cc, ss, rr, z = [_mend(a, bad, ok) for a in (cc, ss, rr, z)]
        # undulation of the face with its tilt and its falloff at the rim removed
        gy, gx = np.mgrid[0:HH, 0:WW].astype(np.float32)
        q = core[::3, ::3] > 0
        A = np.stack([np.ones(q.sum()), gx[::3, ::3][q] / WW, gy[::3, ::3][q] / HH], 1)
        co = np.linalg.lstsq(A, z[::3, ::3][q], rcond=None)[0]
        z = z - (co[0] + co[1] * gx / WW + co[2] * gy / HH)
        inner = (d > K * inset * 2).astype(np.uint8)
        if inner.mean() < 0.2:
            inner = core
        z = cv2.GaussianBlur(_extend(z, inner).astype(np.float32), (0, 0), max(1.5, K * 0.04))
        cc = _extend(cc, core)
        faces.append(dict(c=cc, s=_extend(ss, inner), r=_extend(rr, core), litter=litter,
                          u=z.astype(np.float32), d=d, aspect=WW / HH, area=HH * WW, mean=cc.reshape(-1, 3).mean(0)))
    if len(faces) < 4:
        raise ValueError('too few faces found to relay')
    sd = np.median([fc['u'].std() for fc in faces]) + 1e-6
    gs = np.median([fc['s'].std() for fc in faces]) + 1e-6
    for fc in faces:
        fc['u'] = np.clip(fc['u'] / sd, -3, 3)
        # how much of the face is foreign matter: leaves, litter, deep stains, holes
        t = fc['c'][::2, ::2].reshape(-1, 3)
        fm = np.median(t, 0); fc['mean'] = fm
        fl = max(float(luma(fm)), 1e-4)
        y = luma(t)
        ch = np.linalg.norm(t / np.maximum(y, 1e-4)[:, None] - fm / fl, axis=1)
        fc['odd'] = float(((np.abs(np.log(np.maximum(y / fl, 1e-3))) > 0.8) | (ch > 0.45)).mean()) + max(fc['s'].std() / gs - 1.6, 0) * 0.2 + fc['litter'] * 0.5
        # hold stray hues and extreme slopes in check
        lim = gs * 3.5
        fc['s'] = (lim * np.tanh(fc['s'] / lim)).astype(np.float32)
    body = tr['body'][P:-P, P:-P]
    far = cv2.distanceTransform(1 - np.pad(body, 32, mode='wrap'), cv2.DIST_L2, 5)[32:-32, 32:-32]
    return faces, dict(far=far, fine=fine, r=r, f=f)


def _deep(J):
    far = J['far']
    return np.nonzero(far >= max(np.percentile(far, 97), 1.5))


def joint_mean(c, J, rng):
    ys, xs = _deep(J)
    return np.mean([_crop(c, int(ys[i] * J['f']), int(xs[i] * J['f']), 3, 3).mean((0, 1)) for i in rng.integers(0, len(ys), 200)], 0)


def quilt(c, J, N, rng):
    """Fills a tile with overlapping patches taken from the deepest parts of the scan's joints."""
    far, f = J['far'], J['f']
    ys, xs = _deep(J)
    rad = min(max(4, int(np.percentile(far[ys, xs], 60) * 1.3 * f)), N // 16)
    src = np.dstack([c, J['fine'], J['r']]).astype(np.float32)
    acc = np.zeros((N, N, 6), np.float32); wsum = np.zeros((N, N, 1), np.float32)
    g = np.linspace(-1, 1, 2 * rad, dtype=np.float32)
    w = ((np.clip(1 - np.hypot(*np.meshgrid(g, g)), 0, 1) ** 1.5) + 1e-4)[..., None]
    n = int(np.ceil(N / max(2, int(rad * 0.8)))); step = N / n
    mean = joint_mean(c, J, rng)
    for j in range(n):
        for i in range(n):
            t = rng.integers(0, len(ys))
            p = np.rot90(_crop(src, int(ys[t] * f) - rad, int(xs[t] * f) - rad, 2 * rad, 2 * rad), rng.integers(0, 4)).copy()
            # hold each patch near the common tone so the quilting does not show as blotches
            p[..., :3] *= (mean / np.maximum(p[..., :3].mean((0, 1)), 1e-4)) ** 0.6
            cy, cx = int(j * step + rng.uniform(-0.2, 0.2) * step), int(i * step + rng.uniform(-0.2, 0.2) * step)
            ix = np.ix_(np.arange(cy, cy + 2 * rad) % N, np.arange(cx, cx + 2 * rad) % N)
            acc[ix] += p * w; wsum[ix] += w
    out = acc / wsum
    # averaging overlapping patches flattens contrast; restore some
    lo = blur(out, rad)
    out = lo + (out - lo) * 1.5
    col = np.clip(out[..., :3], 0, 1)
    z = luma(col); z = (z - z.mean()) / (z.std() + 1e-6)
    return col, out[..., 3:5], np.clip(out[..., 5], 0, 1), z.astype(np.float32)


def borrow(src, N, reps, mean, con=1.0):
    """Joint fill from another scan, repeated `reps` times across the tile and toned to `mean`."""
    f = sources.fetch(src, '1k')
    k = N // reps
    rep = lambda a: np.tile(a, (reps, reps) + ((1,) if a.ndim == 3 else ())).astype(np.float32)
    c = to_lin(load(f['c'], k))
    c = c / np.maximum(blur(c, k / 12), 1e-4) * c.mean((0, 1))
    c = mean * (c / np.maximum(c.mean((0, 1)), 1e-4)) ** con
    r = load(f['r'], k, True) if 'r' in f else load(f['arm'], k)[..., 1] if 'arm' in f else np.full((k, k), 0.9, np.float32)
    n = unit(load(f['n'], k) * 2 - 1)
    z = load(f['h'], k, True) if 'h' in f else luma(c)
    z = z - blur(z, k / 16); z = np.clip(z / (z.std() + 1e-6), -3, 3)
    return rep(np.clip(c, 0, 1)), rep(_slopes(n)), rep(r), rep(z)


def layout(o):
    """What the runtime needs to deal courses afresh: [bands per tile, blocks per band (0 = slide freely),
    stagger of odd bands in blocks, tone variation per block]."""
    band = o.get('band', 1)
    exact = o.get('bond', 'running') == 'running' and band == 1
    return [o['rows'] // band, o['cols'] if exact else 0, 0.5 if exact else 0.0, o.get('deal', 0.1) if exact else 0.0]


def courses(N, o, rng):
    """-> list of (cx, cy, w, h, band) in texels, joints included."""
    rows, band = o['rows'], o.get('band', 1)
    assert rows % band == 0
    assert not (o.get('bond', 'running') == 'running' and rows % 2), 'running bond needs an even number of courses'
    ch = N / rows
    bond = o.get('bond', 'running')
    out = []
    for b in range(rows // band):
        hs = np.clip(rng.normal(1, o.get('rowVary', 0.0), band), 0.8, 1.2) if band > 1 else np.ones(1)
        hs *= ch * band / hs.sum()
        y = b * ch * band
        for i, h in enumerate(hs):
            j = b * band + i
            if bond == 'running':
                n = o['cols']; ws = np.full(n, N / n); x = (j % 2) * N / n / 2
            elif bond == 'flemish':
                n = o['cols']; ws = np.tile([2.0, 1.0], n) * (1 + rng.normal(0, o.get('vary', 0.01), 2 * n))
                ws *= N / ws.sum(); x = (j % 2) * N / n / 2
            else:
                n = max(2, int(round(o['cols'] + rng.normal(0, 0.7))))
                ws = np.clip(rng.normal(1, o.get('vary', 0.15), n), 0.65, 1.5); ws *= N / ws.sum(); x = rng.uniform(0, N)
            for w in ws:
                out.append((x + w / 2, y + h / 2, w, h, b)); x += w
            y += h
    return out


def _outline(u, v, hw, hh, rng, skew, cut, rad):
    """Signed distance (positive inside) of a dressed block: a quad with nudged corners, each corner
    knocked off by its own amount along both sides, and the arrises rounded."""
    q = np.array([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], np.float64)
    if skew:
        q = q + rng.normal(0, skew, (4, 2))
    planes = []
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]
        e = b - a; n = np.array([e[1], -e[0]]) / np.linalg.norm(e)
        planes.append((n, n @ a))
    if cut:
        for i in range(4):
            a = q[i]; e1 = q[i - 1] - a; e2 = q[(i + 1) % 4] - a
            l1, l2 = np.linalg.norm(e1), np.linalg.norm(e2)
            s = cut * rng.uniform(0.2, 1.6)
            p1 = a + e1 / l1 * min(s * rng.uniform(0.5, 1.6), l1 * 0.4)
            p2 = a + e2 / l2 * min(s * rng.uniform(0.5, 1.6), l2 * 0.4)
            e = p2 - p1; n = np.array([e[1], -e[0]]) / np.linalg.norm(e)
            if n @ a < n @ p1:
                n = -n
            planes.append((n, n @ p1))
    # smooth minimum of the half planes rounds every corner
    rad = max(rad, 0.5)
    acc = np.zeros_like(u)
    for n, c0 in planes:
        acc += np.exp(np.clip((u * n[0] + v * n[1] - c0) / rad, -30, 30))
    return (-np.log(np.maximum(acc, 1e-13)) * rad + rad * 0.3).astype(np.float32)


def _tones(means, cells, N, o, rng):
    """Per-block gain: reins in standouts and scatters fresh variation evenly over the tile."""
    k, spread, hue = o.get('tone', 0.0), o.get('spread', 0.0), o.get('hue', 0.0)
    n = len(means)
    if not (k or spread or hue):
        return np.ones((n, 3), np.float32)
    med = np.median(means, 0)
    lg = np.log(np.maximum(means, 1e-4) / med)
    lim = np.maximum(lg.std(0), 0.03) * (1.6 - k)
    tgt = lim * np.tanh(lg / lim) * (1 - 0.4 * k)
    cen = np.array([[c[0], c[1]] for c in cells]) / N
    dd = np.abs(cen[:, None] - cen[None]); dd = np.minimum(dd, 1 - dd)
    wgt = np.exp(-(dd ** 2).sum(-1) / (2 * 0.09 ** 2)); np.fill_diagonal(wgt, 0)

    def scatter(sd):
        v = np.clip(rng.normal(0, 1, n), -1.8, 1.8)
        for _ in range(4):
            v = v - 0.8 * (wgt @ v) / (wgt.sum(1) + 1e-6)
        return (v / (v.std() + 1e-6) * sd)[:, None]
    if spread:
        tgt = tgt + scatter(spread) + rng.normal(0, spread * 0.2, (n, 3))
    if hue:
        # firing and weathering shift single stones along a warm-cool axis and vary their saturation
        chroma = np.log(np.maximum(med, 1e-4) / max(float(luma(med)), 1e-4))
        tgt = tgt + scatter(hue) * np.array([0.4, 0.25, -0.8]) + np.clip(scatter(hue * 2.5), -0.45, 0.35) * chroma
    return np.exp(tgt - lg).astype(np.float32)


def relay(M, c, N, sizeM, depthM, o):
    """-> dict(c (linear), n, r, h). Lengths in `o` are metres."""
    seed = o.get('seed', 7)
    rng = np.random.default_rng(seed)
    px = N / sizeM
    faces, J = harvest(M, c, o['stones'], o.get('long', 0.5), o.get('inset', 0.06), o.get('grainW', 0.06), o.get('aspect', 0.0), o.get('sweep', False))
    mean = to_lin(hexc(o['fill'])) if o.get('fill') else joint_mean(c, J, rng)
    if o.get('fillSrc'):
        jc, js, jr, jz = borrow(o['fillSrc'], N, o.get('fillReps', 2), mean, o.get('fillCon', 1.0))
    else:
        jc, js, jr, jz = quilt(c, J, N, rng)
        jc = jc * (mean / np.maximum(jc.mean((0, 1)), 1e-4))
    jc = jc * o.get('joint', 1.0)
    if 'fillSat' in o:
        y = luma(jc)[..., None]; jc = np.maximum(y + (jc - y) * o['fillSat'], 0)

    gap = o.get('gap', 0.01) * px
    sw = o.get('shoulder', 0.006) * px
    depth_px = depthM * px
    out_k = o.get('out', 0.6)
    C = jc.copy(); Sl = js * o.get('fillGrain', 1.0)
    R = np.full((N, N), o.get('fillRough', float(np.median(jr))), np.float32) + (jr - jr.mean()) * 0.5
    D = np.full((N, N), -1e3, np.float32)
    H = np.zeros((N, N), np.float32)

    # noise scales in metres, so the look does not depend on the tile size
    per = lambda m: max(2, sizeM / m)
    wob = fbm(N, seed + 5, per(0.07), 4, 0.55) - 0.5
    wob2 = fbm(N, seed + 6, per(0.018), 3, 0.6) - 0.5
    bedn = fbm(N, seed + 8, per(0.3), 4, 0.5) - 0.5
    smear = fbm(N, seed + 10, per(0.05), 4, 0.6)
    drift = fbm(N, seed + 12, per(0.12), 2, 0.5) - 0.5
    # neighbours in loose paving lean together: one shared warp slants the joints between them
    lean = o.get('lean', 0.0) * px
    if lean:
        wx = (fbm(N, seed + 14, per(0.25), 2, 0.5) - 0.5) * 2.5 * lean
        wy = (fbm(N, seed + 15, per(0.4), 2, 0.5) - 0.5) * 2.5 * lean
        yb = (np.arange(N, dtype=np.float32) + 0.5) % (N / layout(o)[0])
        wy = wy * sstep(0, N / o['rows'] * 0.6, np.minimum(yb, N / layout(o)[0] - yb))[:, None]

    lum = np.array([luma(f['mean']) for f in faces]); ml = np.median(lum)
    odd = np.array([f['odd'] for f in faces])
    area = np.array([f['area'] for f in faces], float)
    # drop standout faces, foreign matter and fragments
    keep = (np.abs(np.log(lum / ml)) < o.get('cull', 0.6)) & (odd <= max(np.quantile(odd, o.get('clean', 0.8)), 0.004)) & (area > np.median(area) * 0.5)
    asp = np.array([f['aspect'] for f in faces])
    if keep.sum() < 6:
        keep[:] = True
    if o.get('aspect'):
        whole = np.abs(np.log(asp / o['aspect'])) < 0.25
        if (keep & whole).sum() >= 6:
            keep &= whole
        elif whole.sum() >= 6:
            keep = whole
    used = np.zeros(len(faces))

    cells = courses(N, o, rng)
    picks = []
    for cx, cy, w, h, _ in cells:
        want = (w - gap) / (h - gap)
        cost = used * 1.0 + np.abs(np.log(asp / want)) * 4 + rng.random(len(faces)) * 0.8 + (~keep) * 100
        fi = int(np.argmin(cost)); used[fi] += 1; picks.append(fi)
    gains = _tones(np.array([faces[i]['mean'] for i in picks]), cells, N, o, rng)

    turn = o.get('turn', False)
    bands = layout(o)
    bh = N / bands[0]
    exact = bands[1] > 0
    for idx, (cx, cy, w, h, b) in enumerate(cells):
        F = faces[picks[idx]]
        x_mid = cx
        jw = gap * (1 + np.clip(rng.normal(0, o.get('gapVary', 0.1)), -2, 2))
        hw, hh = w / 2 - jw / 2, h / 2 - jw / 2
        shrink = o.get('shrink', 0.0)
        hw -= abs(rng.normal(0, shrink)) * px; hh -= abs(rng.normal(0, shrink)) * px
        cx += rng.normal(0, o.get('shift', 0.0005)) * px; cy += rng.normal(0, o.get('shift', 0.0005)) * px
        ang = rng.normal(0, o.get('rot', 0.004))
        want = hw / hh
        pad = int(gap + sw * 2 + 4 + o.get('skew', 0.0) * px * 3 + lean * 1.5)
        ex, ey = int(hw + pad), int(hh + pad)
        X0, Y0 = int(round(cx)) - ex, int(round(cy)) - ey
        ix = np.ix_(np.arange(Y0, Y0 + 2 * ey) % N, np.arange(X0, X0 + 2 * ex) % N)
        yy, xx = np.mgrid[0:2 * ey, 0:2 * ex].astype(np.float32)
        gx, gy = xx + X0 + 0.5, yy + Y0 + 0.5
        xx, yy = gx - cx, gy - cy
        if lean:
            xx, yy = xx + wx[ix], yy + wy[ix]
        ca, sa = np.cos(ang), np.sin(ang)
        u, v = xx * ca + yy * sa, -xx * sa + yy * ca
        tu, tv = np.clip(u / hw, -1.5, 1.5), np.clip(v / hh, -1.5, 1.5)

        d = _outline(u, v, hw, hh, rng, o.get('skew', 0.0) * px, o.get('cut', 0.0) * px, o.get('corner', 0.003) * px * rng.uniform(0.6, 1.5))
        wb = o.get('wobble', 0.001) * px
        d = d + (wob[ix] * 2.2 + wob2[ix] * 1.0) * wb

        # map the face onto the block
        fh, fw = F['d'].shape
        flip, flipv = rng.random() < 0.5, turn and rng.random() < 0.5
        mu = (-u if flip else u) / hw; mv = (-v if flipv else v) / hh
        # crop rather than stretch when aspects differ
        fa = fw / fh
        cu = min(1.0, (want / fa) ** 0.7) if want < fa else 1.0
        cv_ = min(1.0, (fa / want) ** 0.7) if want > fa else 1.0
        ou = rng.uniform(-1, 1) * (1 - cu); ov = rng.uniform(-1, 1) * (1 - cv_)
        trim = o.get('trim', 0.97)
        mx = (((mu * cu * trim + ou) * 0.5 + 0.5) * (fw - 1)).astype(np.float32)
        my = (((mv * cv_ * trim + ov) * 0.5 + 0.5) * (fh - 1)).astype(np.float32)
        smp = lambda a: cv2.remap(a, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        fc, fs, fr, fu = smp(F['c']) * gains[idx], smp(F['s']), smp(F['r']), smp(F['u'])
        fs = fs * np.array([-1 if flip else 1, -1 if flipv else 1], np.float32)
        if o.get('own') and not o.get('aspect') and cu > 0.97 and cv_ > 0.97:
            # borrow the wear of the scanned outline
            fd = smp(F['d']) * (2 * hh / fh)
            d = d - np.clip(o['own'] * px - fd, 0, o['own'] * px) * 0.8

        # no block may cross the seams along which the runtime cuts
        room = np.minimum(gy - b * bh, (b + 1) * bh - gy)
        if exact:
            room = np.minimum(room, w / 2 - np.abs(gx - x_mid))
        d = np.minimum(d, room - sw * out_k * 0.8 - 0.5)

        # chips knocked out of arrises and corners
        chip = np.zeros_like(d)
        cs = o.get('chipSize', 0.012) * px
        for _ in range(rng.poisson(o.get('chips', 1.0))):
            cr = cs * rng.uniform(0.5, 1.4)
            t = rng.random()
            if t < 0.5:
                px_, py_ = rng.choice([-1, 1]) * hw, rng.choice([-1, 1]) * hh
            elif t < 0.85:
                px_, py_ = rng.uniform(-hw, hw), rng.choice([-1, 1]) * hh
            else:
                px_, py_ = rng.choice([-1, 1]) * hw, rng.uniform(-hh, hh)
            e = np.hypot((u - px_) / (cr * rng.uniform(1.0, 2.2)), (v - py_) / cr) + wob2[ix] * 0.8
            chip = np.maximum(chip, sstep(0.0, 0.5, np.clip(1 - e, 0, 1)) * rng.uniform(0.5, 1.0))
        d = d - chip * cs * 0.35

        prof, _ = _profile(d + sw * out_k, sw * rng.uniform(0.8, 1.25), o.get('round', 0.5))
        tilt = o.get('tilt', 0.001) / depthM
        tx, ty = np.clip(rng.normal(0, tilt, 2), -2 * tilt, 2 * tilt)
        jit = o.get('jit', 0.001) / depthM
        off = np.clip(rng.normal(0, jit), -2 * jit, 2 * jit)
        dome = np.clip(d / (min(hw, hh) * 0.9), 0, 1); dome = 1 - (1 - dome) ** 2
        top = (o.get('top', 0.82) + off + tx * tu + ty * tv + o.get('crown', 0.0) / depthM * dome
               + fu * o.get('scan', 0.0006) / depthM - chip * o.get('chipDepth', 0.25))
        hgt = prof * top

        a = (sstep(-sw * 0.75 - 0.7, -sw * 0.45 + 0.7, d) * (d > D[ix] - 1))[..., None]
        if o.get('chipTone'):
            fc = fc * (1 + (o['chipTone'] - 1) * chip[..., None])
        if o.get('drift'):
            # uneven firing or weathering across one face
            fc = fc * (1 + drift[ix][..., None] * o['drift'] * rng.uniform(0.3, 1.5))
        if o.get('edge'):
            # grime or mortar clinging near the arris, in patches
            ew = o.get('edgeW', 0.008) * px
            eg = (1 - sstep(0, ew, d + wob[ix] * ew * 1.5)) * sstep(0.35, 0.65, smear[ix]) * o['edge'] * rng.uniform(0.4, 1.4)
            eg = np.clip(eg, 0, 1)[..., None]
            fc = fc * (1 - eg) + jc[ix] * eg
        if o.get('polish'):
            # trodden crowns wear smoother than the rims
            fr = fr - o['polish'] * dome * rng.uniform(0.5, 1.2)
        C[ix] = C[ix] * (1 - a) + fc * a
        Sl[ix] = Sl[ix] * (1 - a) + fs * a * o.get('grain', 1.0)
        R[ix] = R[ix] * (1 - a[..., 0]) + fr * a[..., 0]
        H[ix] = np.maximum(H[ix], hgt)
        D[ix] = np.maximum(D[ix], d)

    bed = o.get('bed', 0.1) + bedn * o.get('bedVary', 0.1) + jz * o.get('bedGrain', 0.02)
    # fill banks up a little against the blocks
    bed = bed + (1 - sstep(0, gap * 0.8, -D - sw * 0.5)) * o.get('bank', 0.05)
    bed = np.clip(bed, 0, 0.8)
    H = bed + H * (1 - bed)
    H = np.where(H > 0.96, 0.96 + 0.04 * np.tanh((H - 0.96) / 0.04), H)
    H = np.clip(blur(H.astype(np.float32), N / 2000), 0, 1).astype(np.float32)
    g = _slopes(normal_from_height(H, depth_px))
    nrm = unit(np.dstack([g + np.clip(Sl, -1, 1), np.ones_like(H)])).astype(np.float32)

    return dict(c=np.clip(C, 0, 1).astype(np.float32), n=nrm, r=np.clip(R, 0, 1).astype(np.float32), h=H)
