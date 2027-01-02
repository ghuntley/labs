"""Parts of a figure, their atlas, and the packed mesh js/people/model.js reads."""
import numpy as np
from lib import *

# Surface classes understood by js/people/shade.js.
KIND = dict(cloth=0, skin=1, leather=2, metal=3, eye=4, mouth=5, hair=6, satin=7, gloss=8, knit=9, denim=10, glow=11, tooth=12, glass=13, tear=14)
ROUGH = dict(cloth=.82, skin=.52, leather=.45, metal=.3, eye=.08, mouth=.4, hair=.6, satin=.38, gloss=.25, knit=.95, denim=.85, glow=.5, tooth=.3, glass=.08)


class Part:
    def __init__(s, name, v, t, uv=None, W=None, n=None, col=None, kind='cloth', nrm=None, rough=None, px=256, E=None, alpha=False):
        s.name, s.v, s.t = name, np.asarray(v, float), np.asarray(t, np.int64)
        s.uv = np.full((len(s.v), 2), .5) if uv is None else np.asarray(uv, float)
        s.W = W; s.n = seamnorm(s.v, s.t) if n is None else np.asarray(n, float)
        s.col = None if col is None else np.asarray(col, np.float32)
        s.nrm = nrm                      # (h, w, 2) tangent offsets in -1..1
        s.rough = rough                  # (h, w) or None
        s.kind, s.px, s.E, s.alpha = kind, px, E or {}, alpha
        s.tint = 0                       # 1 or 2: dyed at runtime
        s.ao = np.ones(len(s.v)); s.occl = not alpha
        s.flat = None                    # a single colour instead of a texture
        s.aux = np.zeros(len(s.v))       # class-specific: sway for hair, sunburn or bruise weight for skin
        s.aux2 = np.zeros(len(s.v))
        s.vkind = None                   # per-vertex class override
        s.crop = True; s.tag = ''
        s.lod = 1.                       # share of triangles kept at the far level, relative

    def take(s, idx, t):
        for k in ('v', 'uv', 'W', 'n', 'ao', 'aux', 'aux2', 'vkind', 'vtint', 'src', 'lock', 'roots', 'x'):
            a = getattr(s, k, None)
            if a is not None: setattr(s, k, a[idx])
        s.E = {k: e[idx] for k, e in s.E.items()}; s.t = t; return s
    def keep(s, m):
        t = s.t[m]
        for nm in ('farI', 'midI', 'underI'):
            F = getattr(s, nm, None)
            if F is not None:
                u = np.unique(t); ok = np.zeros(len(s.v), bool); ok[u] = True; rank = np.zeros(len(s.v), int); rank[u] = np.arange(len(u))
                setattr(s, nm, rank[F[ok[F].all(1)]])
        if not len(t): s.t = t; return s
        return s.take(*sub(t))
    def reduce(s, target, err=.02, flags=()):
        if len(s.t) <= target * 1.1: return s
        A = [s.n * .5]; w = [.3, .3, .3]
        if s.E:
            for k in list(s.E)[:4]: A.append(s.E[k] * 20); w += [1, 1, 1]
        A = np.concatenate(A, 1); t = simplify(s.v, s.t, target, A, w, getattr(s, 'lock', None), err, flags)
        if len(t) > target * 1.5 and not s.E and getattr(s, 'lock', None) is None:   # dense seams hold the simplifier back
            t = simplify(s.v, s.t, target, np.concatenate([A, s.uv * 2], 1), w + [1, 1], None, max(err, .1), ['Permissive', 'Prune'])
        return s.take(*sub(t))
    def hits(s, n=None):
        h, w = s.col.shape[:2] if n is None else (n, n); return uvhits(s.uv, s.t, w, h)


def solid(name, g, col, W, kind='cloth', rough=None):
    v, t, uv = g; p = Part(name, v, t, uv, W, kind=kind); p.flat = hexc(col); p.rough = rough; return p


def atlas(parts, A, pad=4):
    """Packs every part's texture into one square. Returns colour (A,A,4) and packed normal+roughness (A,A,3)."""
    tiles = []; shared = [p for p in parts if getattr(p, 'share', None) is not None]; parts = [p for p in parts if getattr(p, 'share', None) is None]
    for p in parts:
        if p.col is None:
            p.box = (0, 0, 1, 1); tiles.append([p, 8, 8, None]); continue
        H, W = p.col.shape[:2]; uv = np.clip(p.uv, 0, 1)
        lo, hi = (uv.min(0), uv.max(0)) if p.crop else (np.zeros(2), np.ones(2))
        x0, x1 = int(lo[0] * W), min(W, max(int(np.ceil(hi[0] * W)), int(lo[0] * W) + 2)); y0, y1 = int((1 - hi[1]) * H), min(H, max(int(np.ceil((1 - lo[1]) * H)), int((1 - hi[1]) * H) + 2))
        x0, y0 = min(x0, x1 - 2), min(y0, y1 - 2); p.box = (x0 / W, y0 / H, x1 / W, y1 / H)
        k = p.px / max(x1 - x0, y1 - y0); tiles.append([p, (x1 - x0) * k, (y1 - y0) * k, (x0, y0, x1, y1)])
    order = sorted(range(len(tiles)), key=lambda i: -tiles[i][2])
    def place(f):
        # skyline packing
        sky = np.zeros(A, int); rect = {}
        for i in order:
            p, w, h, c = tiles[i]; g = f if c else 1; w, h = max(4, int(w * g)), max(4, int(h * g)); W2, H2 = w + 2 * pad, h + 2 * pad
            if W2 > A: return None
            best = None
            for x in range(0, A - W2 + 1, 4):
                y = sky[x:x + W2].max()
                if best is None or y < best[1]: best = (x, y)
            x, y = best
            if y + H2 > A: return None
            sky[x:x + W2] = y + H2; rect[i] = (x + pad, y + pad, w, h)
        return rect
    lo, hi = .2, 2.5; rect = place(lo)
    for _ in range(9):
        m = (lo + hi) / 2; r = place(m)
        if r: lo, rect = m, r
        else: hi = m
    C = np.zeros((A, A, 4), np.float32); C[..., :3] = .5; C[..., 3] = 1
    N = np.zeros((A, A, 3), np.float32); N[..., :2] = .5; N[..., 2] = .8
    for i, (p, _, _, c) in enumerate(tiles):
        x, y, w, h = rect[i]; r0 = ROUGH[p.kind]
        if c is None:
            col = np.ones((h, w, 4), np.float32); col[..., :3] = p.flat if p.flat is not None else .5
            nr = np.zeros((h, w, 3), np.float32); nr[..., :2] = .5; nr[..., 2] = p.rough if np.isscalar(p.rough) else r0
            p.auv = np.tile([(x + w / 2) / A, (y + h / 2) / A], (len(p.v), 1))
        else:
            x0, y0, x1, y1 = c; H, W = p.col.shape[:2]
            def cut(a):
                if a.shape[:2] != (H, W): a = resize(a, W, H)
                return resize(a[y0:y1, x0:x1], w, h)
            col = cut(p.col)
            if col.shape[2] == 3: col = np.concatenate([col, np.ones((h, w, 1), np.float32)], 2)
            if not p.alpha: col = col.copy(); col[..., 3] = 1
            nr = np.zeros((h, w, 3), np.float32); nr[..., :2] = .5
            if p.nrm is not None: nr[..., :2] = .5 + .5 * np.clip(cut(p.nrm), -1, 1)
            nr[..., 2] = r0 if p.rough is None else p.rough if np.isscalar(p.rough) else cut(p.rough)
            def place_uv(uv, x0=x0, y0=y0, x1=x1, y1=y1, W=W, H=H, x=x, y=y, w=w, h=h):
                uv = np.clip(uv, 0, 1); u = (uv[:, 0] * W - x0) / (x1 - x0); v = ((1 - uv[:, 1]) * H - y0) / (y1 - y0)
                return np.stack([(x + u * w) / A, (y + v * h) / A], 1)
            p.auv = place_uv(p.uv); p.place_uv = place_uv
        P = ((pad, pad), (pad, pad), (0, 0))
        C[y - pad:y + h + pad, x - pad:x + w + pad] = np.pad(col, P, mode='edge'); N[y - pad:y + h + pad, x - pad:x + w + pad] = np.pad(nr, P, mode='edge')
    for p in shared: p.auv = p.share.place_uv(p.uv)
    return C, N


def occlude(parts, extra=None, dist=.16, rays=24):
    occ = [(p.v, p.t) for p in parts if p.occl and len(p.t)] + (extra or [])
    V, T, o = [], [], 0
    for v, t in occ: V.append(v); T.append(t + o); o += len(v)
    b = BVH(np.concatenate(V), np.concatenate(T))
    for p in parts:
        if p.kind in ('eye', 'glow', 'glass'): continue
        a = b.ao(p.v, p.n, rays, dist, .004 if not p.alpha else .01)
        floor = {'skin': .45, 'hair': .5, 'mouth': .3, 'tooth': .3}.get(p.kind, .3)
        p.ao = p.ao * (floor + (1 - floor) * a)
    return b


def emit(pk, key, parts, shapes=(), lod=.35, lodmin=600, fine=False):
    """Writes parts as one indexed mesh under `key`."""
    parts = [p for p in parts if len(p.t)]
    if not parts: return None
    cat = lambda f: np.concatenate([f(p) for p in parts]); off = np.cumsum([0] + [len(p.v) for p in parts])
    V, N, UV, W = cat(lambda p: p.v), norm(cat(lambda p: p.n)), cat(lambda p: p.auv), cat(lambda p: p.W)
    T = np.concatenate([p.t + o for p, o in zip(parts, off)])
    K = cat(lambda p: (p.vkind if p.vkind is not None else np.full(len(p.v), KIND[p.kind])) + 16 * (p.vtint if getattr(p, 'vtint', None) is not None else p.tint))
    q8 = lambda a, n=63: np.round(np.round(np.clip(a, 0, 1) * n) / n * 255)
    M = np.stack([K, q8(cat(lambda p: p.ao)), q8(cat(lambda p: p.aux), 31), q8(cat(lambda p: p.aux2), 31)], 1)
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    w8 = (np.round(w * 51) * 5).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    # order vertices by first use for tighter deltas
    first = np.unique(T.ravel(), return_index=True); order = first[0][np.argsort(first[1])]
    rank = np.zeros(len(V), int); rank[order] = np.arange(len(order)); T = rank[T]
    V, N, UV, M, idx, w8 = (a[order] for a in (V, N, UV, M, idx, w8))
    if any(getattr(p, 'x', None) is not None for p in parts): pk.pack(key + '.x', q8(cat(lambda p: p.x if getattr(p, 'x', None) is not None else np.zeros((len(p.v), 4))), 63)[order], 'u1', 4)
    lo, hi = V.min(0), V.max(0); sc = np.maximum(hi - lo, 1e-3)
    # about a quarter of a millimetre on a body, finer on a head
    pq = 8191 if sc.max() > .8 else 4095; uq = 4095; nq = 63
    if fine: pq, uq, nq = 8191, 8191, 127
    pk.pack(key + '.p', np.round((V - lo) / sc * pq), 'u2', 3); pk.pack(key + '.n', np.round(N * nq), 'i1', 3)
    pk.pack(key + '.uv', np.round(np.clip(UV, 0, 1) * uq), 'u2', 2); pk.add(key + '.j', idx, 'u1'); pk.pack(key + '.w', w8[:, 1:], 'u1', 3); pk.pack(key + '.m', M, 'u1', 4)
    it = 'u2' if len(V) < 65536 else 'u4'; pk.pack(key + '.i', T, it, 1, 2)
    meta = dict(k=key, n=len(V), lo=r4(lo), sc=[float(x) for x in sc], tris=len(T), q=[pq, uq, nq])
    # far level of detail over the same vertices
    if any(getattr(p, 'midI', None) is not None for p in parts):
        # a middle level for phones and the middle distance, and a far one, both chosen by the builder
        for nm, tag, mk in (('midI', '.d', 'mid'), ('farI', '.l', 'lod')) + ((('underI', '.u', 'under'),) if any(getattr(p, 'underI', None) is not None for p in parts) else ()):
            L = np.concatenate([np.zeros((0, 3), int)] + [rank[getattr(p, nm) + o] for p, o in zip(parts, off) if getattr(p, nm, None) is not None and len(getattr(p, nm))])
            if not len(L): L = np.zeros((1, 3), int)
            pk.pack(key + tag, L, it, 1); meta[mk] = len(L)
    elif lod and len(T) > lodmin:
        L = []
        for p, o in zip(parts, off):
            if p.lod <= 0: continue
            if p.flat is not None and len(p.t) < 400 and np.ptp(p.v, 0).max() < .05 and lod < .3: continue   # specks vanish at a distance
            want = max(16, int(len(p.t) * lod * p.lod))
            t = p.t if p.lod >= 9 else simplify(p.v, p.t, want, p.n * .5, [.2, .2, .2], getattr(p, 'lock', None), .08, ['Prune'] if p.alpha else [])
            if len(t) > want * 1.6 and getattr(p, 'lock', None) is None: t = simplify(p.v, p.t, want, p.n * .5, [.2, .2, .2], None, .2, ['Permissive', 'Prune'])
            L.append(rank[t + o])
        L = np.concatenate(L); pk.pack(key + '.l', L, it, 1); meta['lod'] = len(L)
    # tagged ranges (toggled pieces) are kept as separate meshes by the caller
    sh = [s for s in shapes if any(s in p.E for p in parts)]
    if sh and fine:
        # each shape keeps only the vertices it moves, as runs
        runs, data, rng, cnt = [], [], [], []
        for s_ in sh:
            d = cat(lambda p: p.E.get(s_, np.zeros_like(p.v)))[order]; r = max(np.abs(d).max(), 1e-4)
            d[np.abs(d).max(1) < max(1.2e-4, r * .012)] = 0; q = np.round(d / r * 127).astype(int); on = np.abs(q).max(1) > 0
            e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0])).reshape(-1, 2)
            # bridge short gaps
            if len(e):
                cut = np.flatnonzero(e[1:, 0] - e[:-1, 1] > 6); e = np.c_[e[np.r_[0, cut + 1], 0], e[np.r_[cut, len(e) - 1], 1]]
            prev = 0
            for a, b in e: runs += [a - prev, b - a]; data.append(q[a:b]); prev = b
            rng.append(round(float(r), 5)); cnt.append(len(e))
        pk.add(key + '.sr', np.array(runs), it); pk.pack(key + '.sq', np.concatenate(data), 'i1', 3)
        meta['sh'] = sh; meta['sr'] = rng; meta['sn'] = cnt
    elif sh:
        D = np.stack([cat(lambda p: p.E.get(s, np.zeros_like(p.v)))[order] for s in sh])
        mv = np.where(np.abs(D).max((0, 2)) > 2.5e-4)[0]
        if len(mv):
            D = D[:, mv]; rng = np.maximum(np.abs(D).max((1, 2)), 1e-4)
            pk.add(key + '.si', mv, it, 1); pk.add(key + '.sd', np.round(D / rng[:, None, None] * 127).transpose(0, 2, 1), 'i1')
            meta['sh'] = sh; meta['sr'] = [round(float(x), 5) for x in rng]
    return meta
