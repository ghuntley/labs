"""Effects painted into a bake by position: stains, seams, stitching, engraving."""
import numpy as np
from mats import hx, ss, mix, lum, sat, scan, sample
import native as nv


def _v(a): return np.asarray(a, np.float32)


def blob(g, o, d, sel):
    """A soft patch: stain, scorch, rust run, polish. at, rad (number or xyz)."""
    at = _v(d['at']); rad = np.broadcast_to(_v(d.get('rad', .1)), (3,))
    q = np.linalg.norm((g.P - at) / rad, axis=1)
    i = np.nonzero(sel & (q < 1.6))[0]
    if not len(i): return o
    s = g.sub(i); n = s.noise(d.get('f', 3 / float(rad.mean())), 4, d.get('seed', 1))
    w = ss(1., d.get('core', .3), q[i] + n * d.get('rough_', .8)) * d.get('k', 1.)
    if d.get('ring'): w = w * (1 - d['ring'] * ss(.8, .4, q[i] + n * .3))
    _apply(o, i, w, d); return o


def _apply(o, i, w, d):
    if 'c' in d: o['c'][i] = mix(o['c'][i], hx(d['c']) if isinstance(d['c'], str) else _v(d['c']), w)
    if 'mul' in d: o['c'][i] = o['c'][i] * (1 + (np.broadcast_to(_v(d['mul']), (3,)) - 1) * w[:, None])
    if 'r' in d: o['r'][i] = mix(o['r'][i], d['r'], w)
    if 'radd' in d: o['r'][i] = o['r'][i] + d['radd'] * w
    if 'm' in d: o['m'][i] = mix(o['m'][i], d['m'], w)
    if 'sat' in d: o['c'][i] = mix(o['c'][i], sat(o['c'][i], d['sat']), w)


def grad(g, o, d, sel):
    """Fades an effect in along an axis, from a (none) to b (full)."""
    ax = d.get('ax', 1); x = g.P[:, ax]
    n = g.noise(d.get('f', 8.), 4, d.get('seed', 2)) * d.get('rough_', 0.)
    w = ss(d['a'], d['b'], x + n) * d.get('k', 1.) * sel
    i = np.nonzero(w > .003)[0]
    if len(i): _apply(o, i, w[i], d)
    return o


def _seg(P, pts):
    """Distance from each point to a polyline, the parameter along it and the offset vector."""
    pts = _v(pts); best = np.full(len(P), 1e9, np.float32); along = np.zeros(len(P), np.float32); off = np.zeros_like(P); L = 0.
    for a, b in zip(pts[:-1], pts[1:]):
        e = b - a; l = float(np.linalg.norm(e))
        if l < 1e-9: continue
        t = np.clip((P - a) @ e / (l * l), 0, 1); q = P - (a + t[:, None] * e); dd = np.linalg.norm(q, axis=1)
        k = dd < best; best[k] = dd[k]; along[k] = L + t[k] * l; off[k] = q[k]; L += l
    return best, along, off


def _near(g, sel, pts, r):
    pts = _v(pts); lo, hi = pts.min(0) - r, pts.max(0) + r
    return np.nonzero(sel & np.all((g.P > lo) & (g.P < hi), 1))[0]


def groove(g, o, d, sel):
    """A seam, joint or engraved line along a polyline (or several in `lines`)."""
    w = max(d.get('w', .002), g.texel * 1.2)
    for pts in d.get('lines') or [d['pts']]:
        i = _near(g, sel, pts, w * 2)
        if not len(i): continue
        dist, along, off = _seg(g.P[i], pts)
        k = dist < w * 1.5; i, dist, off = i[k], dist[k], off[k]
        if not len(i): continue
        x = np.clip(dist / w, 0, 1.5); prof = ss(1.2, .2, x)
        dirn = off / np.maximum(dist, 1e-7)[:, None]
        slope = np.sin(np.clip(x / 1.5, 0, 1) * np.pi) * d.get('depth', .8)
        o['N'][i] = o['N'][i] - dirn * slope[:, None]; o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
        o['c'][i] *= (1 - d.get('dark', .6) * prof)[:, None]
        if 'c' in d or 'r' in d or 'm' in d: _apply(o, i, prof, d)
    return o


def stitch(g, o, d, sel):
    """A row of stitches."""
    w = max(d.get('w', .0012), g.texel * .9); p = max(d.get('pitch', .006), g.texel * 4)
    col = hx(d.get('c', '#b8a888'))
    for pts in d.get('lines') or [d['pts']]:
        i = _near(g, sel, pts, w * 3)
        if not len(i): continue
        dist, along, off = _seg(g.P[i], pts)
        k = dist < w * 2.5; i, dist, along, off = i[k], dist[k], along[k], off[k]
        if not len(i): continue
        ph = (along / p) % 1; on = ss(0, .15, ph) * ss(.8, .65, ph)
        s = ss(w * 1.3, w * .5, dist) * on
        o['c'][i] *= (1 - .3 * ss(w * 2.5, w, dist))[:, None]
        o['c'][i] = mix(o['c'][i], col, s * d.get('k', .9)); o['r'][i] = mix(o['r'][i], .8, s); o['m'][i] *= 1 - s
        o['N'][i] = o['N'][i] + off / np.maximum(dist, 1e-7)[:, None] * (s * .6)[:, None]; o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
    return o


def dots(g, o, d, sel):
    """Rivets, nail heads, screw heads or holes at given points."""
    r = d.get('r', .004); near = _near(g, sel, d['at'], r * 1.6)
    if not len(near): return o
    Q = g.P[near]
    for p in d['at']:
        p = _v(p); i = near[np.all(np.abs(Q - p) < r * 1.6, 1)]
        if not len(i): continue
        off = g.P[i] - p; off = off - g.G[i] * (off * g.G[i]).sum(1, keepdims=True); dist = np.linalg.norm(off, axis=1) / r
        k = dist < 1.5; i, off, dist = i[k], off[k], dist[k]
        if not len(i): continue
        w = ss(1.05, .9, dist); sg = -1 if d.get('hole') else 1
        o['c'][i] *= (1 - .4 * ss(1.5, 1., dist) * (1 - w))[:, None]
        _apply(o, i, w, {'c': '#050505', 'r': .9, 'm': 0} if d.get('hole') else {**{k: v for k, v in d.items() if k != 'r'}, **({'r': d['rough']} if 'rough' in d else {})})
        o['N'][i] = o['N'][i] + off / r * (sg * .9 * w)[:, None]; o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
    return o


def bands(g, o, d, sel):
    """Stripes, ribs, flutes or turned rings repeating along an axis (or round a centre with `ring`)."""
    i = np.nonzero(sel)[0]
    if 'box' in d:
        b = _v(d['box']); i = i[np.all((g.P[i] > b[:3]) & (g.P[i] < b[3:]), 1)]
    if not len(i): return o
    P = g.P[i]; ax = _v(d.get('ax', [0, 1, 0])); ax = ax / np.linalg.norm(ax)
    if 'ring' in d:
        q = P - _v(d['ring']); q = q - (q @ ax)[:, None] * ax; x = np.linalg.norm(q, axis=1); dirn = q / np.maximum(x, 1e-7)[:, None]
    else: x = P @ ax; dirn = np.broadcast_to(ax, P.shape)
    p = d.get('pitch', .01); ph = (x / p + d.get('ph', 0)) % 1
    if d.get('bump'):
        s = np.cos(ph * 2 * np.pi) * d['bump'] if d.get('shape') != 'v' else np.where(ph < .5, 1, -1) * d['bump']
        o['N'][i] = o['N'][i] + dirn * s[:, None]; o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
    duty = d.get('duty', .5); e = min(.2, g.texel / p)
    w = ss(0, e, ph) * ss(duty + e, duty, ph) * d.get('k', 1.)
    _apply(o, i, w, d); return o


def checker(g, o, d, sel):
    """Knurling or checkering: crossed grooves."""
    i = np.nonzero(sel)[0]
    if 'box' in d:
        b = _v(d['box']); i = i[np.all((g.P[i] > b[:3]) & (g.P[i] < b[3:]), 1)]
    if not len(i): return o
    p = max(d.get('pitch', .003), g.texel * 3); a = _v(d.get('a', [0, .7071, .7071])); b = _v(d.get('b', [0, -.7071, .7071]))
    P = g.P[i]; fa = (P @ a / p) % 1 - .5; fb = (P @ b / p) % 1 - .5; k = d.get('bump', 1.)
    o['N'][i] = o['N'][i] + (a * fa[:, None] + b * fb[:, None]) * k; o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
    e = np.maximum(np.abs(fa), np.abs(fb)) * 2
    o['c'][i] *= (1 - .45 * ss(.6, 1, e))[:, None]; o['r'][i] += .15
    return o


def mottle(g, o, d, sel):
    """Irregular patches of another colour: foxing, fading, damp."""
    i = np.nonzero(sel)[0]
    if not len(i): return o
    s = g.sub(i); n = s.noise(d.get('f', 6.), 5, d.get('seed', 4))
    w = ss(d.get('lo', .05), d.get('hi', .3), n) * d.get('k', .5)
    _apply(o, i, w, d); return o


def wrinkles(g, o, d, sel):
    """Creases in cloth, leather or paper, drawn in the normals."""
    i = np.nonzero(sel)[0]
    if not len(i): return o
    P = g.P[i]; st = _v(d.get('stretch', [1, 1, 1])); f = d.get('f', 12.); e = .15 / f
    Q = P * st
    h = lambda X: nv.fbm(X, f, 3, d.get('seed', 7), True)
    h0 = h(Q); gr = np.stack([(h(Q + np.eye(3, dtype=np.float32)[j] * e) - h0) / e for j in range(3)], 1) * st
    gr -= g.G[i] * (gr * g.G[i]).sum(1, keepdims=True)
    o['N'][i] = o['N'][i] - gr * (d.get('k', .5) * .02 / f * 4); o['N'][i] /= np.linalg.norm(o['N'][i], axis=1, keepdims=True)
    return o


def spines(g, o, d, sel):
    """Gilt bands, labels and lettering on the spines of a shelf of books."""
    b = _v(d['box']); i = np.nonzero(sel & np.all((g.P > b[:3]) & (g.P < b[3:]), 1) & (g.G[:, 2] > .3))[0]
    if not len(i): return o
    pc = g.piece[i]; P = g.P[i]
    # each book's own extent
    u, inv = np.unique(pc, return_inverse=True)
    top = np.zeros(len(u)); np.maximum.at(top, inv, P[:, 1]); x0 = np.full(len(u), 1e9); x1 = -x0; np.minimum.at(x0, inv, P[:, 0]); np.maximum.at(x1, inv, P[:, 0])
    hgt = np.maximum(top[inv] - d['y'], .05); t = (P[:, 1] - d['y']) / hgt; s = (P[:, 0] - x0[inv]) / np.maximum(x1[inv] - x0[inv], 1e-3)
    r = ((u * 2654435761 + d.get('seed', 0) * 40503) % 1000 / 1000.)[inv]; r2 = ((u * 40503 + 17) % 997 / 997.)[inv]
    gold = np.zeros(len(i), np.float32)
    for f in (.08, .12, .3, .55, .86, .9):
        gold = np.maximum(gold, ss(.012, .005, np.abs(t - f)) * (r > .25))
    txt = (np.abs(t - .7) < .07) & (np.abs(s - .5) < .3) & ((np.floor(t * 60) % 2) == 0) & (((np.floor(s * 9) * 7 + np.floor(t * 60) * 3) % 5) > 1)
    lab = ((np.abs(t - .7) < .1) & (r2 > .5)).astype(np.float32)
    o['c'][i] = mix(o['c'][i], np.where((r2 > .75)[:, None], hx('#1c1a18'), hx('#6a1a14')), lab * .85)
    paper = ((np.abs(t - .2) < .06) & (np.abs(s - .5) < .35) & (r < .2)).astype(np.float32)
    o['c'][i] = mix(o['c'][i], hx('#b8ac90'), paper * .9)
    w = np.maximum(gold, txt * .8).astype(np.float32) * (r >= .2)
    o['c'][i] = mix(o['c'][i], hx('#a88848'), w); o['m'][i] = mix(o['m'][i], .9, w); o['r'][i] = mix(o['r'][i], .4, w)
    return o
