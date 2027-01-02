"""Turns a recipe into finished, normalised maps and packed WebP files."""
import json, os
import numpy as np
from . import sources
from .recipes import R, IMPACT
from .texlib import *

VERSION = 3
_load = load


def source_maps(src, n):
    f = sources.fetch(src, '2k' if n > 1024 else '1k')
    from PIL import Image
    w, h = Image.open(f['c']).size
    rx, ry = max(1, round(h / w)), max(1, round(w / h))

    def load(p, n, grey=False):
        # oblong scans are repeated along their short side to fill a square
        if rx == ry == 1:
            return _load(p, n, grey)
        a = _load(p, None, grey)
        a = cv2.resize(a, (n // rx, n // ry), interpolation=cv2.INTER_AREA)
        return np.tile(a, (ry, rx) + ((1,) if a.ndim == 3 else ()))
    M = {'c': load(f['c'], n)}
    M['n'] = unit(load(f['n'], n) * 2 - 1) if 'n' in f else None
    if 'arm' in f:
        a = load(f['arm'], n)
        M['ao'], M['r'], M['m'] = a[..., 0].copy(), a[..., 1].copy(), a[..., 2].copy()
    else:
        for k in ('ao', 'r', 'm'):
            M[k] = load(f[k], n, True) if k in f else None
    for k in ('h', 'o'):
        M[k] = load(f[k], n, True) if k in f else None
    M['e'] = load(f['e'], n) if 'e' in f else None
    return M


def rot90(M, q):
    for k, v in M.items():
        if isinstance(v, np.ndarray):
            M[k] = np.rot90(v, q).copy()
    for _ in range(q % 4):
        n = M['n']
        M['n'] = np.stack([-n[..., 1], n[..., 0], n[..., 2]], -1)
    return M


def grade(c, e, metal):
    """Normalise albedo in linear light: drop broad blotches, set colour, hold it in a plausible range."""
    l = to_lin(c)
    N = l.shape[0]
    if e.get('flat'):
        low = blur(resize(l, 128), 128 / 7)
        low = resize(low, N)
        m = l.mean((0, 1))
        l = l * (m / np.maximum(low, 1e-4)) ** e['flat']
    y = luma(l)[..., None]
    if 'sat' in e:
        l = np.maximum(y + (l - y) * e['sat'], 0)
    if e.get('con', 1) != 1:
        m = np.maximum(l.mean((0, 1)), 1e-4)
        l = m * (l / m) ** e['con']
    if e.get('col'):
        t = to_lin(hexc(e['col']))
        m = np.maximum(l.mean((0, 1)), 1e-4)
        y = luma(l)[..., None]
        keep = e.get('keep', 0.0)
        l = t * (y / max(float(luma(m)), 1e-4)) * (1 - keep) + t * (l / m) * keep
    elif e.get('alb') is not None:
        a = e['alb']
        lo, hi = (a, a) if np.isscalar(a) else a
        ym = max(float(luma(l).mean()), 1e-4)
        l = l * (min(max(ym, lo), hi) / ym)
    if e.get('knee'):
        # pull bright outliers such as fresh mortar down toward the body colour
        y = np.maximum(luma(l), 1e-5)[..., None]
        k = float(np.median(y[::4, ::4])) * e['knee']
        y2 = np.where(y > k, k + (y - k) * 0.35, y)
        l = l * (y2 / y)
    if e.get('even'):
        # tame stray hues, such as one orange brick that would betray the tiling
        y = np.maximum(luma(l), 1e-5)[..., None]
        ch = l / y
        mc = np.median(ch[::4, ::4].reshape(-1, 3), 0)
        d = ch - mc
        mag = np.linalg.norm(d, axis=-1, keepdims=True)
        lim = e['even']
        l = y * (mc + d * np.where(mag > lim, (lim + (mag - lim) * 0.3) / np.maximum(mag, 1e-5), 1.0))
    if e.get('warm'):
        w = e['warm']
        l = l * np.array([1 + w, 1, 1 - w], np.float32)
    # soft limits per texel: nothing real is blacker than soot or whiter than fresh snow
    lo, hi = (0.02, 0.98) if metal else (0.015, 0.9)
    y = np.maximum(luma(l), 1e-5)[..., None]
    k = 0.8 * hi
    over = np.maximum(y - k, 0)
    y2 = np.where(y > k, k + (hi - k) * (1 - np.exp(-over / (hi - k))), y)
    y2 = np.sqrt(y2 * y2 + lo * lo * 0.5)
    l = l * (y2 / y)
    return np.clip(l, 0, 1)


def usable(h):
    return h is not None and float(h[::8, ::8].std()) > 1e-3


def agreement(h, n):
    """Correlation between the slopes of a height field and those of its normal map."""
    s = 256
    g = normal_from_height(blur(resize(h, s), 1.0), 1.0)
    m = resize(n, s)
    a, b = g[..., :2].ravel(), m[..., :2].ravel()
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-9))


def envelope(h, r):
    """Smooth upper envelope of a height field over radius r (share of the tile)."""
    s = resize(h, 256)
    k = max(3, int(r * 256) | 1)
    p = min(k * 2, 255)
    pad = np.pad(s, p, mode='wrap')
    top = cv2.dilate(pad, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    top = cv2.GaussianBlur(top, (0, 0), k * 0.5)[p:-p, p:-p]
    return resize(top, h.shape[0])


def morph(h, r, op):
    """Grey morphology over radius r (share of the tile), wrapping, worked at 512."""
    s = resize(h, 512)
    k = max(3, int(r * 512) | 1)
    p = min(k * 2, 511)
    pad = np.pad(s, p, mode='wrap')
    out = cv2.morphologyEx(pad, op, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    return out[p:-p, p:-p]


def masonry(h, o):
    """Levels laid stone: every face comes near one plane and every joint sinks to a similar depth,
    while each stone keeps its own shape and a share of its original offset."""
    N = h.shape[0]
    r = o['level']
    x = (h - h.mean()) / (h.std() + 1e-6)
    top = morph(x, r, cv2.MORPH_DILATE)
    bot = morph(x, r, cv2.MORPH_ERODE)
    top, bot = blur(top, r * 256), blur(bot, r * 256)
    span = np.maximum(top - bot, 1e-3)
    span = np.maximum(span, np.median(span) * 0.6)
    T, S = resize(top, N), resize(span, N)
    rel = (x - T) / S                       # 0 at the local top, about -1 in the joints
    keep = o.get('keep', 0.25)
    drift = (T - T.mean()) / float(np.median(span))
    return rel + np.clip(drift, -1.5, 1.5) * keep


def limit_slope(h, depth_px, most):
    """Fills in beside cliffs steeper than `most` (rise over run), so parallax never shows a smeared wall."""
    N = h.shape[0]
    s = min(N, 1024)
    z = resize(h, s) * depth_px * s / N
    z0 = z.copy()
    p = 48
    z = np.pad(z, p, mode='wrap')
    for _ in range(40):
        a = np.maximum(np.roll(z, 1, 0), np.roll(z, -1, 0))
        a = np.maximum(a, np.maximum(np.roll(z, 1, 1), np.roll(z, -1, 1))) - most
        b = np.maximum(np.maximum(np.roll(z, (1, 1), (0, 1)), np.roll(z, (1, -1), (0, 1))), np.maximum(np.roll(z, (-1, 1), (0, 1)), np.roll(z, (-1, -1), (0, 1)))) - most * 1.414
        z = np.maximum(z, np.maximum(a, b))
    lift = (z[p:-p, p:-p] - z0) / (depth_px * s / N)
    return np.clip(h + resize(blur(lift, 0.7), N), 0, 1).astype(np.float32)


def shape_height(h, n, o, seg=None):
    N = n.shape[0]
    if o.get('raw'):
        return np.clip(h, 0, 1).astype(np.float32)
    mix = o.get('mix', 0.0)
    if not usable(h) or o.get('fromNormal'):
        h, mix = height_from_normal(n), 0.0
    elif agreement(h, n) < 0.15 and n[..., :2].std() > 0.02:
        mix = max(mix, 0.6)
    hp, keep, level = o.get('hp', 0.1), o.get('keep', 0.4), o.get('level', 0.0)

    def high(x):
        x = (x - x.mean()) / (x.std() + 1e-6)
        if level:
            return masonry(x, o)
        if not hp:
            return x
        low = resize(blur(resize(x, 256), hp * 256), N)
        return x - low * (1 - keep)
    if seg is not None and o.get('seat', True):
        from . import masonry as lay
        o2 = dict(o, keep=0.0)
        src = masonry(h, o2)
        if mix:
            src = src * (1 - mix) + masonry(height_from_normal(n), o2) * mix
        h, mix = lay.level(src, seg, keep, o.get('dome', 0.35), o.get('grain', 0.5), inset=o.get('inset', 0.0), shoulder=o.get('shoulder', 0.9)), 0
    else:
        h = high(h)
    if mix:
        i = high(height_from_normal(n))
        h = (h - h.mean()) / (h.std() + 1e-6) * (1 - mix) + (i - i.mean()) / (i.std() + 1e-6) * mix
    h = blur(h, o.get('soft', 0.8) * N / 1024)
    # soft shoulders instead of clipped plateaus and pits
    p0, p1 = np.percentile(h[::4, ::4], [o.get('lo', 1), o.get('hi', 96)])
    v = (h - p0) / max(p1 - p0, 1e-6)
    v = np.where(v > 0.8, 0.8 + 0.2 * np.tanh((v - 0.8) / 0.2), v)
    v = np.where(v < 0.2, 0.2 - 0.2 * np.tanh((0.2 - v) / 0.2), v)
    out = np.clip(v, 0, 1).astype(np.float32) ** o.get('gamma', 1.0)
    if o.get('top'):
        # move the median face height toward `top`, keeping both ends fixed
        med = float(np.clip(np.median(out[::4, ::4]), 0.05, 0.97))
        # a rational curve through (med, top): unlike a power it leaves the joints near the floor
        g = float(np.clip(med * (1 - o['top']) / (o['top'] * (1 - med)), 0.4, 2.5))
        out = out / (out + g * (1 - out))
    return out.astype(np.float32)


def fit_normal(nrm, h, depth_px, k):
    """Replaces the broad slopes of a normal map with those of the height field parallax marches through,
    keeping the scan's fine grain."""
    N = h.shape[0]
    s = max(1.5, N / 400)
    g = normal_from_height(blur(h, N / 1024), depth_px)
    sl = lambda m: m[..., :2] / np.maximum(m[..., 2:], 0.3)
    a, b = sl(nrm), sl(g)
    la = np.dstack([blur(a[..., 0], s), blur(a[..., 1], s)])
    lb = np.dstack([blur(b[..., 0], s), blur(b[..., 1], s)])
    o = a + (lb - la) * k
    return unit(np.dstack([o, np.ones_like(h)])).astype(np.float32)


def build(id, n=2048):
    """-> maps: c (linear rgb), n (xyz), r, ao, m, h, x (aux), o?, e? (srgb)"""
    e = R[id]
    kind, name = e['src'].split(':', 1)
    if kind == 'gen':
        from . import gen
        M = gen.make(name, n)
    else:
        # faces lifted out of a scan are enlarged when relaid, so harvest them from the full-size scan
        M = source_maps(e['src'], max(n, 2048) if e['h'].get('relay') else n)
    full = lambda v: np.full((n, n), v, np.float32)
    if M.get('n') is None:
        M['n'] = normal_from_height(M['h'], max(e['depth'], 0.005) / e['size'] * n) if M.get('h') is not None else np.dstack([full(0), full(0), full(1)])
    if e.get('rot'):
        rot90(M, e['rot'])
    nrm = scale_normal(M['n'], e['k']) if 'k' in e else M['n']

    m = e.get('m', 0.0)
    m = (M['m'] if M.get('m') is not None else full(0)) if m == 'map' else full(m)
    m = np.clip(m, 0, 1).astype(np.float32)

    c = M['c'] if kind == 'gen' else grade(M['c'], e, m.mean() > 0.5)
    if e.get('crust') and M.get('e') is not None:
        # molten ground: cooled rock between the glowing seams
        hot = sstep(0.15, 0.7, luma(M['e']))[..., None]
        c = c * (1 - hot) + to_lin(M['e']) * 0.25 * hot
    seg = None
    relaid = e['h'].get('relay')
    if relaid:
        from . import relay
        B = relay.relay(M, c, n, e['size'], e['depth'], relaid)
        c, nrm = B['c'], B['n']
        M = dict(r=B['r'], h=B['h'], ao=None)
    elif e['h'].get('stones') and usable(M.get('h')):
        from . import masonry as lay
        seg = lay.segment(M['h'], nrm, M.get('r'), M.get('ao'), e['h']['stones'])

    r = M.get('r')
    r = full(0.7) if r is None else r
    rr = e.get('r')
    if rr is not None:
        if np.isscalar(rr):
            r = full(rr)
        else:
            lo, hi = np.percentile(r[::4, ::4], [2, 98])
            if hi - lo < 0.01:
                r = full((rr[0] + rr[1]) / 2)
            else:
                r = rr[0] + (rr[1] - rr[0]) * np.clip((r - lo) / (hi - lo), 0, 1)

    traced = []
    o = e['h']
    if relaid:
        h = M['h']
    elif o.get('dress') and usable(M.get('h')):
        from . import masonry as lay
        h = lay.dress(M['h'], nrm, seg, o['stones'], M.get('r'), M.get('ao'), o['dress'], o.get('keep', 0.25), o.get('scan', 0.5), o.get('crown', 0.08),
                      grow=o.get('grow', 0.0), hull=o.get('hull', 0.0), c=M['c'], shape=o.get('shape', 0.0), out_seg=traced)
    elif o.get('crisp') and usable(M.get('h')):
        from . import masonry as lay
        h = lay.crisp(masonry(M['h'], dict(o, keep=0.0)), nrm, M['c'], M.get('ao'), o['stones'], o['crisp'], o.get('keep', 0.2), seg=seg,
                      grow=o.get('grow', 0.0), nick=o.get('nick', 0.0), out_seg=traced)
    else:
        h = shape_height(M.get('h'), nrm, o, seg)
    seg = traced[0] if traced else seg
    if seg is not None and e.get('tone'):
        c = np.clip(lay.tone(c, seg, e['tone'], e.get('spread', 0.0), hue=e.get('hue', 0.0)), 0, 1)
    depth_px = max(e['depth'], e['size'] * 0.004) / e['size'] * n
    if kind == 'gen' and e['depth'] >= 0.008:
        h = limit_slope(h, depth_px, e['h'].get('slope', 3.0))   # normals keep the crisp authored edges
    if kind != 'gen' and e['depth'] >= 0.008:
        h = limit_slope(h, depth_px, e['h'].get('slope', 2.2))
        if e['h'].get('crisp') or e['h'].get('dress'):
            from . import masonry as lay
            c = lay.bleed(c, h, depth_px * 1.2)
            if e.get('joint'):
                c = lay.joints(c, h, e['joint'])
        fit = 0 if relaid else e['h'].get('fit', 0.6 if e['h'].get('level') else 0.0)
        if fit:
            nrm = fit_normal(nrm, h, depth_px, fit)
    ao = M.get('ao')
    if kind != 'gen' and e['depth'] >= 0.008:
        # occlusion traced through the same field the parallax uses, so the two agree
        own = ao_from_height(h, depth_px, max(8, min(n / 16, depth_px * 2.5)))
        ao = own if ao is None or ao.std() < 0.01 else np.minimum(own, 0.35 + 0.65 * ao) * 0.5 + own * 0.5
    elif ao is None or ao.std() < 0.01:
        ao = ao_from_height(h, depth_px, n / 40) if e['depth'] > 0 else full(1)
    if kind != 'gen' and e['depth'] < 0.008:
        # a few millimetres of relief hide little of the sky, whatever the scan's occlusion claims
        ao = 1 - np.minimum(1 - ao, 0.6) * 0.45
    ao = np.clip(1 - (1 - ao) * e.get('ao', 1.0), 0, 1)

    out = dict(c=c.astype(np.float32), n=nrm.astype(np.float32), r=np.clip(r, 0.03, 1).astype(np.float32), ao=ao.astype(np.float32), m=m, h=h.astype(np.float32))
    if m.std() > 0.05:
        out['x'], out['aux'] = m, 'metal'
    else:
        out['x'], out['aux'] = cavity(h, n / 256), 'cavity'
    if M.get('o') is not None:
        out['o'] = M['o']
    if M.get('e') is not None:
        out['e'] = M['e']
    if 'strips' in M:
        out['strips'] = M['strips']
    return out


def summary(id, M):
    e = R[id]
    h = M['h'][::4, ::4]
    w = M['o'][..., None] if 'o' in M else 1.0
    avg = (M['c'] * w).sum((0, 1)) / max(float(np.sum(w * np.ones_like(M['r'][..., None]))), 1e-3)
    s = dict(id=id, group=e['group'], kind=e['kind'], sizeM=e['size'], depthM=e['depth'],
             avg=[round(float(v), 4) for v in avg], rough=round(float(M['r'].mean()), 3), metal=round(float(M['m'].mean()), 3),
             tags=e['tags'], impact=IMPACT[e['kind']], tile=e.get('tile', 'none'), aux=M['aux'],
             hq=[round(float(v), 3) for v in np.percentile(h, [10, 35, 65, 95])], hMean=round(float(h.mean()), 3))
    if e.get('coat'):
        s['coat'] = e['coat']
    if e.get('bays'):
        s['bays'] = e['bays']
    if e.get('tile') == 'courses':
        from . import relay
        s['courses'] = relay.layout(e['h']['relay'])
    if e.get('sub'):
        col, sr, sm = e['sub']
        s['sub'] = [round(float(v), 3) for v in to_lin(hexc(col))] + [sr, sm]
    if 'o' in M:
        s['cut'] = True
    if 'e' in M:
        s['emit'] = [round(float(v), 4) for v in to_lin(M['e']).mean((0, 1))]
    if 'strips' in M:
        s['strips'] = M['strips']
    return s


def down(M, n):
    """Smaller copy. Normal variance lost in minification goes into roughness."""
    if M['c'].shape[0] == n:
        return M
    o = {k: (resize(v, n) if isinstance(v, np.ndarray) else v) for k, v in M.items()}
    ln = np.linalg.norm(o['n'], axis=-1)
    var = np.clip((1 - ln) / np.maximum(ln, 0.1), 0, 0.5)
    a2 = o['r'] ** 4 + var * 0.5
    o['r'] = np.clip(a2, 0, 1) ** 0.25
    o['n'] = unit(o['n'])
    return o


def pack(M):
    """-> {'a','n','h','e'} arrays in file encoding."""
    a = to_srgb(M['c'])
    if 'o' in M:
        a = np.dstack([a, M['o']])
    P = {'a': a, 'n': np.dstack([M['n'][..., :2] * 0.5 + 0.5, M['r']]), 'h': np.dstack([M['h'], M['ao'], M['x']])}
    if 'e' in M:
        P['e'] = M['e']
    return P


# bytes allowed per 1024x1024 texels, and starting quality
BUDGET = {'a': (230e3, 86), 'n': (230e3, 88), 'h': (110e3, 86), 'e': (60e3, 85)}


def write(id, M, folder, n, suffix=''):
    e = R[id]
    D = down(M, n)
    P = pack(D)
    total = 0
    for k, a in P.items():
        size = n
        if k == 'h' and e['depth'] < 0.015 and n >= 1024 and not (e['h'].get('crisp') or e['h'].get('dress') or e['h'].get('relay')):
            size = n // 2
        if k == 'e':
            size = min(n, 512)
        if size != n:
            a = resize(a, size)
        b, q = BUDGET[k]
        kw = dict(alpha_quality=90, exact=True) if a.shape[-1] == 4 else {}
        total += save(a, os.path.join(folder, f'{id}_{k}{suffix}.webp'), q, b * (size / 1024) ** 2 * e.get('bits', 1.0), **kw)
    return total
