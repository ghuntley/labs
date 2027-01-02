# Strand hair for the leads. Locks are grown over each head's own hair, following a flow
# chosen for that person, and stored as centre lines that js/gfx/cast/hair.js turns into ribbons.
# Also paints the shared atlas of strands.
#   python3 tests/cryptonomicon/art/cast_hair.py [names]
import os, sys, zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from pack import Pack, load
GAME = os.path.join(HERE, '../../../games/cryptonomicon')
OUT = f'{GAME}/assets/ext/cast'

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)

# atlas: eight columns of strands running top (root) to bottom (tip)
TILES = ['dense', 'mid', 'clump', 'wispy', 'short', 'wave', 'beard', 'fine']

def atlas(n=1536):
    rng = np.random.default_rng(5); S = 2; W = n * S // 8; H = n * S
    I = Image.new('L', (n * S, H), 128); A = Image.new('L', (n * S, H), 0); D = Image.new('L', (n * S, H), 128)
    di, da, dd = ImageDraw.Draw(I), ImageDraw.Draw(A), ImageDraw.Draw(D)
    spec = {'dense': (260, 2, .35, 6, .3, .01, 2), 'mid': (150, 2, .5, 5, .4, .015, 2), 'clump': (150, 2, .8, 3, .35, .02, 2), 'wispy': (40, 2, .3, 3, .5, .03, 2),
            'short': (110, 3, .5, 6, .5, .02, 1.5), 'wave': (140, 2, .6, 4, .35, .06, 2), 'beard': (60, 4, .4, 5, .6, .05, 2), 'fine': (12, 2, .1, 2, .4, .05, 1.5)}
    for k, t in enumerate(TILES):
        count, wd, clump, nc, lv, wave, fr = spec[t]; cen = rng.uniform(.2, .8, nc)
        for i in range(count):
            u = np.clip(rng.normal(.5, .2), .06, .94); c = cen[np.abs(cen - u).argmin()]
            L = 1 - lv * rng.random() ** 1.3; s0 = rng.random() ** 1.5 * .25; s = np.linspace(s0, L, 48)
            ph = c * 30 + rng.normal(0, .4)
            x = u + (c - u) * clump * s ** 1.3 + wave * np.sin(s * fr * 6.28 + ph) * (.3 + s) + rng.normal(0, .006)
            px = k * W + 10 + np.clip(x, 0, 1) * (W - 20); py = 8 + s * (H - 16)
            val = int(255 * np.clip(rng.normal(.5, .17), .1, .95)); dep = int(255 * (.2 + .8 * i / count)); w0 = wd * rng.uniform(.7, 1.3)
            for j in range(47):
                q = (s[j] - s0) / (L - s0); w = max(1, int(round(w0 * (1 - .7 * ss(.5, 1, q)))))
                a = int(255 * (1 - .9 * ss(.6, 1, q)) * ss(0, .3, q))
                seg = [(px[j], py[j]), (px[j + 1], py[j + 1])]
                da.line(seg, fill=a, width=w); di.line(seg, fill=val, width=w + 1); dd.line(seg, fill=dep, width=w + 1)
    f = lambda im: np.asarray(im.resize((n, n), Image.BOX)).astype(np.float32) / 255
    a = f(A); i = f(I); d = f(D)
    return Image.fromarray((np.dstack([i, d, np.clip(a * 1.25, 0, 1)]) * 255).astype(np.uint8))

# style: flow, length on top and at the sides (m), lift (m), locks, width (m), mess, beard length
STYLES = {
  'lawrence': dict(flow='part', top=.07, side=.035, lift=.0036, n=1350, w=.0083, mess=.15, part=.03),
  'randy':    dict(flow='none', beard=.0132),
  'avi':      dict(flow='back', top=.05, side=.02, lift=.0036, n=1350, w=.0075, mess=.07, beard=.0072),
  'root':     dict(flow='back', top=.08, side=.05, lift=.0036, n=1350, w=.0090, mess=.15, beard=.0096),
  'oldroot':  dict(flow='back', top=.08, side=.05, lift=.0036, n=1200, w=.0090, mess=.17, beard=.0120),
  'amy':      dict(flow='tie', top=.12, side=.1, lift=.0018, n=1200, w=.0090, mess=.04, tie=(0, .09, -.19)),
  'doug':     dict(flow='back', top=.06, side=.035, lift=.0036, n=1350, w=.0083, mess=.15, beard=.0072),
  'glory':    dict(flow='long', top=.2, side=.2, lift=.0036, n=1050, w=.0120, mess=.07, part=.025),
  'alan':     dict(flow='part', top=.08, side=.045, lift=.0048, n=1350, w=.0090, mess=.25, part=.03),
  'rudy':     dict(flow='part', top=.07, side=.03, lift=.0030, n=1350, w=.0083, mess=.04, part=.03),
  'mary':     dict(flow='tie', top=.12, side=.1, lift=.0018, n=1200, w=.0090, mess=.06, tie=(0, .0, -.19)),
  'cantrell': dict(flow='back', top=.07, side=.04, lift=.0042, n=1350, w=.0090, mess=.17, beard=.0096),
  'comstock': dict(flow='part', top=.05, side=.03, lift=.0024, n=900, w=.0075, mess=.07, part=.03),
  'julieta':  dict(flow='long', top=.14, side=.12, lift=.0036, n=1050, w=.0105, mess=.07, part=.025),
}

def read(name):
    m, d = load(f'{GAME}/assets/cast/h_{name}.bin')
    g = lambda k, t, w: np.frombuffer(d[m[k][0]:m[k][0] + m[k][1] * np.dtype(t).itemsize], t).reshape(-1, w)
    col = np.asarray(Image.open(f'{GAME}/assets/cast/h_{name}.webp').convert('RGBA')).astype(np.float32) / 255
    msk = np.asarray(Image.open(f'{GAME}/assets/cast/h_{name}_m.webp').convert('RGB')).astype(np.float32) / 255
    return m, g('p', '<i2', 3) / 32767 * 2, g('nr', 'i1', 3) / 127., g('uv', '<u2', 2) / 65535., g('i', '<u2', 3).astype(int), g('c', 'u1', 1)[:, 0], col, msk

def sample(P, N, UV, T, n, rng):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) + 1e-12
    i = rng.choice(len(T), n, p=ar / ar.sum()); r1, r2 = np.sqrt(rng.random(n)), rng.random(n)
    w = np.c_[1 - r1, r1 * (1 - r2), r1 * r2][..., None]; t = T[i]
    f = lambda A: (A[t] * w).sum(1)
    return f(P), norm(f(N)), f(UV), t[:, 0]

def look(im, uv):
    h, w = im.shape[:2]; return im[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]

class Shell:
    """Outer surface of the hair as a radius over directions from the middle of the skull."""
    def __init__(self, P, c):
        self.c = c; self.na, self.nb = 96, 48
        a, b, r = self.sph(P); G = np.zeros((self.nb, self.na))
        np.maximum.at(G, (np.clip((b * self.nb).astype(int), 0, self.nb - 1), (a * self.na).astype(int) % self.na), r)
        idx = ndimage.distance_transform_edt(G == 0, return_distances=False, return_indices=True); G = G[idx[0], idx[1]]
        self.G = ndimage.gaussian_filter(G, 1.2, mode=('nearest', 'wrap'))
    def sph(self, P):
        d = P - self.c; r = np.linalg.norm(d, axis=-1) + 1e-9
        return (np.arctan2(d[..., 0], d[..., 2]) / (2 * np.pi)) % 1, np.arccos(np.clip(d[..., 1] / r, -1, 1)) / np.pi, r
    def at(self, P):
        a, b, r = self.sph(P)
        return ndimage.map_coordinates(self.G, [b * self.nb - .5, a * self.na - .5], order=1, mode='grid-wrap'), r

def flow(st, Q, N, s):
    x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]; f = st['flow']; down = np.array([0, -1., 0])
    top = ss(.02, .07, y)[:, None]
    if f == 'back':
        d = np.c_[x * 3, np.full_like(x, .1), -np.ones_like(x)]; d = d * top + (down + np.array([0, 0, -.6])) * (1 - top)
    elif f == 'part':
        sd = np.sign(x - st['part'] + 1e-6); d = np.c_[sd, np.full_like(x, -.1), np.full_like(x, .35)]
        d = d * top + (down + np.array([0, 0, -.3])) * (1 - top)
    elif f == 'tie':
        d = norm(np.array(st['tie']) - Q) + np.array([0, .25, 0]) * (1 - s)
    else:  # long
        sd = np.sign(x - st['part'] + 1e-6); d = np.c_[sd * .8, -np.ones_like(x) * .6, np.full_like(x, -.35)]
        d = d * top + (down + np.array([0, 0, -.1])) * (1 - top)
    return norm(d)

def groom(name):
    st = STYLES[name]; rng = np.random.default_rng(zlib.crc32(name.encode()))
    m, P, N, UV, T, C, col, msk = read(name)
    eye = np.array(m['eye']); o = np.array([0, eye[1], eye[2]]); Q = P - o; ly = m['lip'][1] - eye[1]
    c = np.array([0, .01, -.085])
    cls = C[T[:, 0]]
    solid = T[(cls == 0) | (cls == 5)]
    S, SN, SUV, si = sample(Q, N, UV, solid, 120000, rng)
    hm = look(msk, SUV)[:, 0]; hm = np.where(C[si] == 5, 1, hm)
    cards = T[cls == 3]
    if len(cards):
        K, _, KUV, _ = sample(Q, N, UV, cards, 40000, rng); K = K[look(col, KUV)[:, 3] > .5]
    else: K = np.zeros((0, 3))
    isb = (S[:, 1] < -.005) & (S[:, 2] > -.1) & (np.abs(S[:, 0]) < .08)
    if st['flow'] in ('long', 'tie'): isb[:] = False
    scalp = (hm > .85) & ~isb & (C[si] == 0)
    beard = (hm > .8) & isb & (S[:, 1] < ly + .04) & (S[:, 1] > ly - .06) if st.get('beard') else np.zeros(len(S), bool)
    skin_tree = cKDTree(S)
    head = Shell(S[(C[si] == 0) & (S[:, 1] > -.14)], c)

    paths, nrms, meta = [], [], []
    def emit(pts, nr, w, tile, layer, kind):
        paths.append(pts); nrms.append(nr); meta.append(np.c_[w, np.full(len(w), tile), layer, rng.random(len(w)), np.full(len(w), kind)])

    def grow():
        outer = Shell(np.r_[S[(hm > .5) & ~isb], K[K[:, 1] > -.3]] if st['flow'] == 'long' else S[scalp], c)
        hair_tree = cKDTree(np.r_[S[scalp | (C[si] == 5)], K] if st['flow'] in ('long', 'tie') else S[scalp])
        # ---- scalp
        idx = np.nonzero(scalp)[0]; n = st['n']; long_ = st['flow'] == 'long'
        pick = rng.choice(idx, n); R0 = S[pick]; N0 = SN[pick]
        layer = np.sort(rng.random(n))
        topk = ss(.02, .07, R0[:, 1]); L = (st['side'] + (st['top'] - st['side']) * topk) * rng.uniform(.7, 1.2, n)
        K_ = 10 if long_ or st['flow'] == 'tie' else 6
        step = L / (K_ - 1)
        # neighbouring locks wander together
        from cast_skin import n3
        jit = np.stack([n3(R0, 25, i, 2) for i in range(3)], 1) * st['mess'] * 2 + rng.normal(0, st['mess'] * .4, (n, 3))
        lift = st['lift'] * (.3 + .7 * layer) * (.4 + .6 * topk) + .001
        pts = np.zeros((n, K_, 3)); p = R0 - N0 * .001; pts[:, 0] = p
        d = norm(flow(st, p, N0, 0) + jit + N0 * .1)
        alive = np.ones(n, bool)
        for k in range(1, K_):
            s = k / (K_ - 1)
            _, j = skin_tree.query(p); nn = SN[j]
            want = norm(flow(st, p, nn, s) + jit * .6)
            d = norm(d * .45 + want * .55); q = p + d * step[:, None]
            g = lift * np.sin(min(1, s * 1.6) * 1.57) * (1 - .5 * ss(.6, 1, s))
            R, r = head.at(q); rad = norm(q - c)
            if long_:
                Ro, _ = outer.at(q); tgt = np.maximum(R + .004, Ro - .006 * (1 - layer) + .002)
                low = q[:, 1] < -.06
                q2 = c + rad * np.where(low, np.maximum(r, R + .01), tgt)[:, None]
                # below the ears hair hangs; keep it off the neck and out of the face
                _, j2 = skin_tree.query(q2); sd = ((q2 - S[j2]) * SN[j2]).sum(1); q2 += SN[j2] * np.maximum(.006 - sd, 0)[:, None]
                face = (q2[:, 2] > -.04) & (q2[:, 1] < .03) & (np.abs(q2[:, 0]) < .062)
                q2[:, 0] = np.where(face, np.sign(q2[:, 0] - st['part'] + 1e-6) * .064, q2[:, 0])
                dist, _ = hair_tree.query(q2); alive &= dist < .03
            else:
                tgt = R + g
                q2 = c + rad * np.where(q[:, 1] > -.1, np.maximum(tgt, R + .001), r)[:, None]
                dist, _ = hair_tree.query(q2); alive &= dist < .006 + g
                if st['flow'] == 'tie': alive &= np.linalg.norm(q2 - st['tie'], axis=1) > .015
            q2 = np.where(alive[:, None], q2, p + d * .0005)
            d = norm(q2 - p); p = q2; pts[:, k] = p
        ln = np.linalg.norm(np.diff(pts, axis=1), axis=-1).sum(1); ok = ln > .008
        pts, layer, L, topk = pts[ok], layer[ok], L[ok], topk[ok]; n = len(pts)
        nr = norm(pts - c + [0, .02, 0])
        if long_: nr = norm(np.where((pts[..., 1] < -.05)[..., None], (pts - c) * [1, .1, 1], nr))
        tile = np.where(layer < .35, 0, np.where(layer < .7, 1, np.where(layer < .88, 2, 3)))
        emit(pts, nr, st['w'] * rng.uniform(.8, 1.3, n) * np.where(tile == 3, .8, 1), tile, layer, 0)
        # a few flyaways break the outline
        nf = 40 if not long_ else 50; fi = rng.choice(n, nf); fp = pts[fi] + nr[fi] * np.linspace(0, 1, K_)[None, :, None] ** 1.5 * rng.uniform(.002, .007, (nf, 1, 1))
        emit(fp, nr[fi], np.full(nf, .006), 7, np.ones(nf), 0)

        # ---- tied hair: locks running down the tail or around the bun
        ex = S[C[si] == 5]
        if st['flow'] == 'tie' and len(ex) > 100:
            en = SN[C[si] == 5]; tree = cKDTree(ex); nt = 160; j = rng.choice(len(ex), nt); p = ex[j].copy(); tp = np.zeros((nt, K_, 3)); tp[:, 0] = p
            tall = np.ptp(ex[:, 1]) > .12; ctr = ex.mean(0)
            for k in range(1, K_):
                _, jj = tree.query(p); nn = en[jj]
                dd = np.tile([0, -1., 0], (nt, 1)) if tall else norm(np.cross(nn, norm(np.array([0, .6, -.8]))))
                q = p + dd * (.012 if tall else .006); _, jj = tree.query(q); q = ex[jj] + en[jj] * .003; tp[:, k] = q; p = q
            _, jj = tree.query(tp.reshape(-1, 3)); emit(tp, en[jj].reshape(tp.shape), np.full(nt, .01), 1, rng.uniform(.5, 1, nt), 0)

    if st['flow'] != 'none': grow()

    # ---- beard
    if beard.sum() > 200:
        bi = np.nonzero(beard)[0]; nb = 1100; j = rng.choice(bi, nb); p = S[j].copy(); n0 = SN[j]; lay = np.sort(rng.random(nb))
        Kb = 4; Lb = st['beard'] * rng.uniform(.6, 1.3, nb) * np.where(p[:, 1] > ly + .004, .7, 1) * np.where(np.abs(p[:, 0]) > .045, .8, 1.1)
        bp = np.zeros((nb, Kb, 3)); bp[:, 0] = p - n0 * .0005
        dd = norm(np.c_[p[:, 0] * 12, -np.ones(nb), np.full(nb, .1)] + rng.normal(0, .18, (nb, 3)))
        for k in range(1, Kb):
            s = k / (Kb - 1); q = p + dd * (Lb / (Kb - 1))[:, None]; _, jj = skin_tree.query(q); nn = SN[jj]
            sd = ((q - S[jj]) * nn).sum(1); g = (.0005 + .0025 * lay) * s + .0004
            q = q + nn * (g - sd)[:, None]; bp[:, k] = q; p = q
        _, jj = skin_tree.query(bp.reshape(-1, 3))
        emit(bp, SN[jj].reshape(bp.shape), np.full(nb, .0045) * rng.uniform(.8, 1.2, nb), 6, lay, 1)
    return o, paths, nrms, meta, S, col, SUV, scalp, beard

def save(name):
    o, paths, nrms, meta, S, col, SUV, scalp, beard = groom(name)
    hc = np.percentile(look(col, SUV[scalp if STYLES[name]['flow'] != 'none' else beard])[:, :3], 45, axis=0)
    bc = np.percentile(look(col, SUV[beard])[:, :3], 35, axis=0) if beard.sum() > 200 else hc
    pk = Pack(groups=[], col=[round(float(v), 3) for v in hc], beard=[round(float(v), 3) for v in bc])
    allp, alln, allm = [], [], []
    for p, n, mt in zip(paths, nrms, meta):
        pk.meta['groups'].append([len(p), p.shape[1]])
        allp.append((p + o).reshape(-1, 3)); alln.append(n.reshape(-1, 3)); allm.append(mt)
    p = np.concatenate(allp); n = np.concatenate(alln); mt = np.concatenate(allm)
    pk.add('p', np.round(p / 2 * 32767).astype('<i2')); pk.add('n', np.round(norm(n) * 127).astype('i1'))
    pk.add('m', np.c_[np.round(mt[:, 0] * 10000), mt[:, 1], np.round(mt[:, 2] * 255), np.round(mt[:, 3] * 255), mt[:, 4]].astype(np.uint8))
    pk.save(f'{OUT}/hair_{name}.bin'); print(name, len(mt), os.path.getsize(f'{OUT}/hair_{name}.bin') // 1024, 'K', hc.round(2), flush=True)

if __name__ == '__main__':
    from multiprocessing import Pool
    if len(sys.argv) < 2: atlas().save(f'{OUT}/strands.webp', quality=88, method=6)
    with Pool(4) as pool: pool.map(save, sys.argv[1:] or list(STYLES))
