"""Packs a garment's pieces into one atlas, bakes occlusion and painted detail, and writes the part."""
import numpy as np
from scipy import ndimage
from common import *
from rig import *
from raster import bake, raster, occlusion, dense
from cloth import MAT, MATS, gnorm


class Canvas:
    """What a painter sees of one piece. Coordinates: u, v in 0..1; x, y in metres across and down; p, n in the bound pose."""
    def __init__(s, w, h, size):
        s.w, s.h, s.size = w, h, size; s.px = size[0] / w   # metres per texel
        s.shade = np.ones((h, w), np.float32); s.hgt = np.zeros((h, w), np.float32)   # hgt in millimetres
        s.z1 = np.zeros((h, w), np.float32); s.z2 = np.zeros((h, w), np.float32); s.wear = np.zeros((h, w), np.float32)

    # ---- drawing helpers; distances in metres
    def line(s, d, w=.0015):
        """Coverage of a line at signed distance d."""
        aa = max(s.px, 1e-5); return np.clip((w / 2 - np.abs(d)) / aa + .5, 0, 1) * min(1, w / aa * 1.2 + .2)
    def inside(s, d, soft=0.):
        """Coverage where signed distance d < 0."""
        return np.clip(.5 - d / max(s.px * 1.2, soft), 0, 1)
    def seam(s, d, k=1., w=.002, along=None, stitch=.006):
        """A pressed seam: a groove with a little puckering, and topstitching beside it."""
        g = np.exp(-(d / max(w, s.px)) ** 2)
        s.hgt -= 1.2 * k * g; s.shade *= 1 - .35 * k * g
        s.hgt += .5 * k * np.exp(-((np.abs(d) - w * 3) / (w * 3)) ** 2)
        if stitch and along is not None: s.stitch(d - stitch, along, k * .8)
    def stitch(s, d, along, k=1., pitch=.006):
        dash = (np.sin(along / pitch * 6.283) > -.2) if s.px < pitch / 2.5 else .7
        m = s.line(d, .0012) * dash * k; s.shade *= 1 - .22 * m; s.hgt -= .4 * m
    def raise_(s, m, h=1.5, edge=.004, dark=.25):
        """Lift a panel (pocket, flap, placket) whose coverage is m."""
        b = ndimage.gaussian_filter(m.astype(np.float32), max(edge / s.px / 2, .6))
        s.hgt += h * b; s.shade *= 1 - dark * np.clip(b - m, 0, 1) * 2
    def rect(s, x, y, cx, cy, w, h, r=0.):
        qx = np.abs(x - cx) - w / 2 + r; qy = np.abs(y - cy) - h / 2 + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    def noise(s, scale, seed=0, oct=3):
        return fbm3(s.p / scale, seed, oct).astype(np.float32)


def folds(c, along, across, mask=1., amp=1.5, pitch=.05, seed=0, sharp=1.):
    """Soft creases running across `along` (metres): long ridges that wander and die out."""
    n = c.noise(.16, seed, 2); n2 = c.noise(.07, seed + 5, 1)
    ph = along / pitch * 6.283 + n * 1.8 + n2 * .4
    w = np.sin(ph); w = np.where(w > 0, w, -(np.abs(w) ** .6)) * .8 + .25 * np.sin(ph * 2.3 + 1.)
    if sharp != 1: w = np.sign(w) * np.abs(w) ** sharp
    gate = sstep(-.6, .8, c.noise(.11, seed + 9, 2))
    h = w * amp * mask * (.15 + .85 * gate)
    c.hgt += h; c.shade *= 1 + .035 * np.clip(h / max(amp, .1), -1.5, 1.5) * min(1, amp)
    return h


def pack_rects(sizes, S, pad=4):
    """Shelf packing; returns scale and rects."""
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i][1])
    area = sum(w * h for w, h in sizes); k = np.sqrt(S * S * .8 / area)
    for _ in range(60):
        x = y = rowh = 0; out = {}; ok = True
        for i in order:
            w, h = max(4, int(sizes[i][0] * k)), max(4, int(sizes[i][1] * k))
            if w + 2 * pad > S: ok = False; break
            if x + w + 2 * pad > S: x = 0; y += rowh; rowh = 0
            if y + h + 2 * pad > S: ok = False; break
            out[i] = (x + pad, y + pad, w, h); x += w + 2 * pad; rowh = max(rowh, h + 2 * pad)
        if ok: return [out[i] for i in range(len(sizes))]
        k *= .95
    raise RuntimeError('atlas')


def finish(g, S=None, grime=.3, wear=.3, seed=1, occluders=(), ao_reach=.18, debug=False):
    """Bake maps and merge pieces. Returns dict ready for write_part."""
    S = S or g.res; f = g.f; u = f.u
    own = [p for p in g.pieces if p.share is None]
    # small trimmings of one zone and material share a swatch
    sw = {}
    for p in own:
        if p.paint is None and (p.tag in ('stud', 'edge') or max(p.size) < .06 or getattr(p, 'flat', False)):
            key = (int(p.zone[0]), int(p.mat[0]))
            if key in sw: p.share = sw[key]; p.swatch = True
            else: sw[key] = p; p.swatch = True
    own = [p for p in g.pieces if p.share is None]
    sizes = [(.03, .03) if getattr(p, 'swatch', False) else (max(p.size[0] * p.dens, .01), max(p.size[1] * p.dens, .01)) for p in own]
    for p, r in zip(own, pack_rects(sizes, S)): p.rect = r
    A = np.zeros((S, S, 3), np.float32); A[..., 0] = .5
    Hm = np.full((S, S), .5, np.float32); Nm = np.zeros((S, S, 2), np.float32); cov = np.zeros((S, S), bool)

    # occlusion, traced once over the whole garment at reduced density
    occ = [p for p in g.pieces if p.occ]
    def cat(ps):
        o = np.cumsum([0] + [len(p.v) for p in ps]); return np.concatenate([p.v for p in ps]), np.concatenate([p.t + k for p, k in zip(ps, o)])
    OV, OT = cat(occ) if occ else (np.zeros((3, 3)), np.zeros((1, 3), int))
    for v, t in occluders: OT = np.concatenate([OT, t + len(OV)]); OV = np.concatenate([OV, v])

    for p in own:
        x, y, w, h = p.rect
        if getattr(p, 'swatch', False):
            A[y - 4:y + h + 4, x - 4:x + w + 4] = (.5, 0, 0); continue
        c = Canvas(w, h, p.size); keys = list(p.extra)
        att = np.concatenate([p.v, p.n] + [np.asarray(p.extra[k]).reshape(len(p.v), -1) for k in keys], 1)
        o, m = bake(p.uv, p.t, att, w, h)
        c.p, c.n, c.cov = o[..., :3].astype(float), norm(o[..., 3:6]), m
        i = 6
        for k in keys:
            d = np.asarray(p.extra[k]).reshape(len(p.v), -1).shape[1]; setattr(c, k, o[..., i] if d == 1 else o[..., i:i + d]); i += d
        vv, uu = np.mgrid[0:h, 0:w]; c.u = (uu + .5) / w; c.v = (vv + .5) / h; c.x = c.u * p.size[0]; c.y = c.v * p.size[1]
        c.f = f; c.g = g; c.piece = p
        c.X, c.Y, c.Z = c.p[..., 0], c.p[..., 1], c.p[..., 2]
        # occlusion on a coarse grid
        st = max(1, int(round(max(w, h) / 96)))
        q = c.p[::st, ::st]; qn = c.n[::st, ::st]
        ao = occlusion(q.reshape(-1, 3), qn.reshape(-1, 3), OV, OT, cell=.008 * max(u, .8), reach=ao_reach * u, k=48).reshape(q.shape[:2])
        ao = np.clip(resize(ndimage.gaussian_filter(ao, .7), w, h), 0, 1); c.ao = ao
        if p.paint: p.paint(c)
        for fn in g.meta.get('after', []): fn(c)
        mat = MATS[int(p.mat[0])]
        if mat not in ('skin', 'metal', 'glass', 'gloss'):
            mott = c.noise(.08, seed, 3); c.shade *= 1 + .02 * mott
            if grime:
                gm = sstep(.55 * u, .05, c.Y) * sstep(-1, 1.5, c.noise(.06, seed + 3, 3)) * grime
                c.shade *= 1 - .3 * gm
        cav = c.hgt - ndimage.gaussian_filter(c.hgt, max(1.5, .006 / c.px))
        shade = c.shade * (.35 + .65 * ao) * (1 + np.clip(cav * .06, -.25, .12))
        A[y:y + h, x:x + w] = np.stack([np.clip(shade * .5, 0, 1), np.clip(c.z1, 0, 1), np.clip(c.z2, 0, 1)], -1)
        Nm[y:y + h, x:x + w] = bump(ndimage.gaussian_filter(c.hgt, .6), 1.0 / (c.px * 1000) * 1.0)
        A[y:y + h, x:x + w, 0] = np.clip(A[y:y + h, x:x + w, 0] * (1 + .25 * np.clip(c.wear, 0, 1) * (mat in ('wool', 'tweed', 'leather', 'felt', 'denim'))), 0, 1)
        Hm[y:y + h, x:x + w] = np.clip(.5 + ndimage.gaussian_filter(c.hgt, .8) / 8, 0, 1)   # +-4 mm
        for M_ in (A, Nm, Hm):
            M_[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(M_[y:y + h, x:x + w], ((4, 4), (4, 4)) + ((0, 0),) * (M_.ndim - 2), mode='edge')

    # merge
    V, N, UV, M, W, Z, K, T, AO = [], [], [], [], [], [], [], [], []; o = 0
    for p in g.pieces:
        src = p
        while src.share is not None: src = src.share
        x, y, w, h = src.rect
        uv = np.full_like(p.uv, .5) if getattr(src, 'swatch', False) else p.uv
        UV.append(np.stack([(x + uv[:, 0] * w) / S, (y + uv[:, 1] * h) / S], 1))
        V.append(p.v); N.append(p.n); M.append(p.m); W.append(p.W); Z.append(p.zone); K.append(p.mat); T.append(p.t + o); AO.append(p.ao); o += len(p.v)
        if getattr(src, 'swatch', False) and p.occ and len(OV) > 3:
            AO[-1] = p.ao * (.5 + .5 * occlusion(p.v, p.n, OV, OT, cell=.01, reach=.1, k=24))
    out = dict(v=np.concatenate(V), n=np.concatenate(N), uv=np.concatenate(UV), m=np.concatenate(M), W=np.concatenate(W),
               zone=np.concatenate(Z), mat=np.concatenate(K), t=np.concatenate(T), ao=np.concatenate(AO))
    out['A'] = A; out['B'] = np.dstack([Nm * .5 + .5, Hm])
    return out


def write_part(pk, key, d, lod=None):
    """Geometry of one part into a pack."""
    used, t = subset(d['t'])
    v, n, W = d['v'][used], d['n'][used], d['W'][used]
    j, w = top4(W)
    qpos(pk, key + '.p', v); pk.add(key + '.n', np.round(norm(n) * 127).T, 'i1')
    pk.add(key + '.uv', delta(np.round(np.clip(d['uv'][used], 0, 1) * 32000)))
    pk.add(key + '.j', j.T, 'u1'); pk.add(key + '.w', w.T, 'u1'); pk.add(key + '.i', delta(t.ravel()))
    meta = dict(nv=len(used), nt=len(t))
    if 'zone' in d:
        pk.add(key + '.m', delta(np.round(d['m'][used] * 4000)))
        pk.add(key + '.k', np.stack([d['zone'][used], d['mat'][used], np.round(np.clip(d['ao'][used], 0, 1) * 255)], 0), 'u1')
    if 'tan' in d: pk.add(key + '.tan', np.round(norm(d['tan'][used]) * 127).T, 'i1')
    for k, a in d.get('attrs', {}).items(): pk.add(f'{key}.{k}', np.round(np.clip(a[used], 0, 1) * 255), 'u1')
    if lod is not None:
        remap = np.full(len(d['v']), -1); remap[used] = np.arange(len(used)); lt = remap[lod]; assert (lt >= 0).all()
        pk.add(key + '.lo', delta(lt.ravel())); meta['nlo'] = len(lt)
    return meta


def show(d, path, tints=('6a6258', 'b8b0a0', '5a2a24', '2a2420', '3a4a5a', '8a7a50', 'c09070', '404040'), size=512, views=((0, 0), (.6, .1), (1.57, 0), (3.14, 0)), box=None):
    """Textured preview of a baked garment."""
    from raster import sample
    from PIL import Image
    V, T, N = d['v'], d['t'], d['n']
    pal = np.array([hexc(t) for t in tints] + [hexc('777777')] * 16)
    lo, hi = (V.min(0), V.max(0)) if box is None else map(np.array, box)
    c = (lo + hi) / 2; r = (hi - lo).max() * .55; tiles = []
    att = np.concatenate([N, d['uv'], pal[d['zone']], np.tile(pal[6], (len(V), 1)), np.tile(pal[7], (len(V), 1)), d['ao'][:, None]], 1)
    for yaw, pitch in views:
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
        R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
        q = (V - c) @ R.T; a2 = att.copy(); a2[:, :3] = N @ R.T
        P = np.stack([(q[:, 0] / r * .5 + .5) * size, (.5 - q[:, 1] / r * .5) * size, q[:, 2]], 1)
        o, m = raster(P, T, a2, size)
        A = sample(d['A'], o[..., 3:5]); B = sample(d['B'], o[..., 3:5])
        col = mix(mix(o[..., 5:8], o[..., 8:11], A[..., 1:2]), o[..., 11:14], A[..., 2:3]) * A[..., :1] * 2 * o[..., 14:15]
        nn = norm(o[..., :3] + np.dstack([B[..., :2] * 2 - 1, np.zeros(m.shape)]) * .8)
        sh = .3 + .9 * np.maximum(nn @ norm([-.5, .6, .6]), 0)
        img = col * sh[..., None] * 1.3; img[~m] = .15; tiles.append(img)
    Image.fromarray(to8(np.concatenate(tiles, 1))).save(path)


def lowpoly(g, k=.3):
    """A coarser index over the same vertices; small trimmings are dropped."""
    from cloth import gtris
    out = []; o = 0
    for p in g.pieces:
        n = len(p.v); t = p.t; src = p if hasattr(p, 'shape') else p.share
        shape = getattr(src, 'shape', None)
        fn = lambda T: (np.cross(p.v[T[:, 1]] - p.v[T[:, 0]], p.v[T[:, 2]] - p.v[T[:, 0]]) * p.n[T[:, 0]]).sum()
        if p.tag in ('stud', 'edge') or max(p.size) < .04: pass
        elif shape and len(src.v) == n and len(t) == (shape[0] - 1) * (shape[1] - 1) * 2:
            R, C = shape; st = 2 if R >= 5 else 1; sc = 2 if C >= 9 else 1
            ri = np.unique(np.r_[np.arange(0, R, st), R - 1]); ci = np.unique(np.r_[np.arange(0, C, sc), C - 1])
            lt = (ri[:, None] * C + ci[None]).ravel()[gtris(len(ri), len(ci))]
            out.append((lt if fn(lt) * fn(t) >= 0 else lt[:, ::-1]) + o)
        elif len(t) > 80:
            lock = np.zeros(n)
            for l in loops(t): lock[l] = 1
            out.append(decimate(p.v, t, max(20, int(len(t) * k)), lock, border=True) + o)
        else: out.append(t + o)
        o += n
    return np.concatenate(out) if out else None
