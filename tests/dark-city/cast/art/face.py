"""Faces: shape, skin, eyes and teeth for each person, laid on the shared head."""
import glob, os, re, zlib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from mh import DATA, SYS, target_path, proxy, fit, split
from body import body, NB, macro
from frames import frame
from head import Head, HeadKit, rect, EYE, TEETH, MOUTH, LASH, FACE, NECK, SHAPES, shape_deltas
from raster import bake, sample, occlusion
import donor

_H = None
def kit():
    global _H
    if _H is None: _H = HeadKit(Head())
    return _H


# ------------------------------------------------------------------ shape vocabulary
_T = {}
for d in ('cheek', 'chin', 'ears', 'eyebrows', 'eyes', 'forehead', 'head', 'mouth', 'nose', 'neck', 'asym'):
    for f in os.listdir(f'{DATA}/targets/{d}'):
        if f.endswith('.target.gz'):
            n = f[:-10]
            if n.startswith('r-'): continue
            _T[n[2:] if n.startswith('l-') else n] = f'{d}/' + ('*-' + n[2:] if n.startswith('l-') else n)
PAIRS = [('incr', 'decr'), ('up', 'down'), ('out', 'in'), ('forward', 'backward'), ('convex', 'concave'), ('uncompress', 'compress')]


def targets(spec):
    """'nose-hump=.5 chin-width=-.3 head-oval=.4' -> target weights. A negative value takes the opposite target."""
    out = {}
    for tok in spec.split():
        k, w = tok.split('='); w = float(w)
        if k in _T: out[_T[k]] = w; continue
        for a, b in PAIRS:
            if f'{k}-{a}' in _T and f'{k}-{b}' in _T:
                out[_T[f'{k}-{a if w > 0 else b}']] = abs(w); break
        else: raise KeyError(k)
    return out


def vary(seed, k=.5):
    """A modest random face, so that no two passers-by match."""
    r = np.random.default_rng(seed)
    keys = ['nose-hump', 'nose-scale-horiz', 'nose-scale-vert', 'nose-scale-depth', 'nose-point', 'nose-width1', 'chin-width', 'chin-height', 'chin-prominent',
            'chin-bones', 'cheek-bones', 'cheek-volume', 'mouth-scale-horiz', 'mouth-upperlip-volume', 'mouth-lowerlip-volume', 'eyebrows-trans-forward',
            'eye-bag', 'ear-scale', 'head-fat', 'eye-trans-out', 'forehead-temple']
    out = ' '.join(f'{q}={r.uniform(-1, 1) * k:.2f}' for q in keys)
    out += f' {r.choice(["head-oval", "head-round", "head-square", "head-rectangular", "head-diamond", "head-triangular"])}={r.uniform(.2, .7) * k * 1.5:.2f}'
    out += f' asym-{r.choice(["nose-1", "nose-2", "mouth-1", "jaw-1", "cheek-1", "brown-1", "eye-2"])}-{r.choice(["l", "r"])}={r.uniform(.3, .8):.2f}'
    return out


# ------------------------------------------------------------------ per-frame maps
class Atlas:
    """Measurements of one frame's head in texture space."""
    def __init__(s, fr, S=1024):
        K = s.K = kit(); H = s.H = K.H; F = s.F = frame(fr); s.S = S; s.fr = fr
        s.v = F.f(F.raw); s.P = K.place(s.v); s.eyes = list(K.eyes)
        M = H.maps(S, F); s.M = M
        s.mk = mk = H.measure(F.v, F.eye[1])
        # coordinates in adult-male metres about the eyes, so that painting rules hold for every frame
        s.k = (F.eye[1] - mk['mC'][1]) / .0727
        s.q = (M['p'] - F.eye) / s.k
        s.x, s.y, s.z = s.q[..., 0], s.q[..., 1], s.q[..., 2]; s.ax = np.abs(s.x)
        s.skin = M['cov'] & (M['part'] < 2)
        s.lips = ndimage.gaussian_filter(H.mask('lips', M), 1.2 * S / 1024)
        s.lids = H.mask('eyelids', M); s.ears = ndimage.gaussian_filter(H.mask('ears', M), 2)
        s.face = H.mask('face', M)
        # distance to the lid and lip openings
        def dist(idx):
            pts = F.v[idx]; o = np.argsort(np.arctan2(pts[:, 1] - pts[:, 1].mean(), pts[:, 0] - pts[:, 0].mean())); pts = pts[o]
            d = np.concatenate([mix(pts, np.roll(pts, -1, 0), t) for t in np.linspace(0, 1, 6, endpoint=False)])
            out = np.full((S, S), 1., np.float32); near = s.skin & (np.linalg.norm(M['p'] - pts.mean(0), axis=-1) < .06)
            out[near] = cKDTree(d).query(M['p'][near])[0] / s.k; return out
        s.dlid = np.minimum(dist(H.elid), dist(H.elidR)); s.dlip = dist(H.mlip)
        s.ex = (mk['outL'][0] + mk['inL'][0]) / 2 / s.k; s.ey = ((mk['upL'][1] + mk['dnL'][1]) / 2 - F.eye[1]) / s.k
        s.my = (mk['mC'][1] - F.eye[1]) / s.k; s.mw = mk['mL'][0] / s.k; s.ny = (mk['nose'][1] - F.eye[1]) / s.k
        # angle round the skull
        s.ang = np.arctan2(s.x, s.z + .075)
        # occlusion at quarter size
        q = 4; P = M['p'][::q, ::q]; N = M['n'][::q, ::q]
        ao = occlusion(P.reshape(-1, 3), N.reshape(-1, 3), F.v[:NB], H.B.T, cell=.0025, reach=.05, k=64).reshape(P.shape[:2])
        s.ao = np.clip(resize(ndimage.gaussian_filter(ao, .8), S), 0, 1)
        # where a face may differ from the frame: not at the base of the neck
        rel = (F.v[:NB] - F.eye) / s.k
        s.free = sstep(-.185, -.125, rel[:, 1])
        d0 = cKDTree(F.v[H.base]).query(F.v[:NB])[0] / s.k
        s.free = s.free * sstep(.005, .05, d0)
        s.crown = (rel[:, 1] > .03) | ((rel[:, 2] < -.1) & (rel[:, 1] > -.05))
        s._mh = {}
        s.outer = np.zeros(NB); s.outer[H.src[H.part < 2]] = 1; s.outer[H.src[H.part == 2]] = 0
        s.outer *= sstep(.004, .02, cKDTree(F.v[np.concatenate([H.mlip, H.elid, H.elidR])]).query(F.v[:NB])[0])
        s.sn = norm(smooth(F.n, H.B.adj, 10))

    def mh(s, name):
        if name not in s._mh:
            d = (glob.glob(f'{SYS}/skins/{name}') + glob.glob(f'{SRC}/*/skins/{name}'))[0]
            f = re.search(r'diffuseTexture\s+(.+)', open(glob.glob(d + '/*.mhmat')[0], errors='ignore').read())[1].strip()
            s._mh[name] = sample(load(f'{d}/{f}', 2048), s.M['uv0'])
        return s._mh[name]

    def donor(s, name):
        fr = 'k' if 'Child' in name else 'f' if 'Female' in name else 'm'
        A = atlas(fr)
        return donor.transfer(s.H, donor.Donor(name), A.M, A.F)

    def brows(s, i, lift=0., thick=1.):
        """Coverage of one of the stock eyebrows, carried into the head's layout."""
        key = ('brow', i, lift, thick)
        if key not in s._mh:
            p = proxy(f'eyebrow{i:03d}'); F = s.F; v = F.f(fit(p, F.raw)).copy(); src, uv, t = split(p['T'], p['U'], p['vt'])
            cy = v[:, 1].mean(); v[:, 1] = cy + (v[:, 1] - cy) * thick + lift * s.k
            tex = load(p['tex']['diffuseTexture'], 512, 'RGBA'); r = .08 * s.k
            o, m = donor.front(v[src], t, F.eye, r, 800, uv)
            al = np.where(m, sample(tex, o[..., 3:5])[..., 3], 0).astype(np.float32)
            q = (s.M['p'] - F.eye) / r
            s._mh[key] = sample(al, np.stack([q[..., 0] * .5 + .5, .5 - q[..., 1] * .5], -1)) * ((np.abs(q[..., 0]) < 1) & (np.abs(q[..., 1]) < 1) & (s.z > -.05) & s.skin)
        return s._mh[key]

    def hairline(s, recede=0., low=0., burn=0.):
        """Signed height above the hairline, in metres."""
        a = np.abs(s.ang)
        A = [0, .35, .6, .85, 1.05, 1.2, 1.3, 1.75, 2.2, 3.2]
        Y = np.array([.064, .066, .066, .048, .016, -.008 - burn * .02, .014, .012, -.06, -.105])
        Y = Y + np.array([.6, 1., 1.3, .8, .3, 0, 0, 0, 0, 0]) * recede * .035 - low
        return s.y - np.interp(a, A, Y)


_A = {}
def atlas(fr):
    if fr not in _A: _A[fr] = Atlas(fr)
    return _A[fr]


def g(x, c, w): return np.exp(-((x - c) / w) ** 2)
def blob(A, x, y, rx, ry=None): return np.exp(-(((A.ax - x) / rx) ** 2 + ((A.y - y) / (ry or rx)) ** 2))
def over(c, col, m): return c + (np.asarray(col, np.float32) - c) * np.asarray(m, np.float32)[..., None]
def blur(c, r): return ndimage.gaussian_filter(c, (r, r, 0) if c.ndim == 3 else r)


def nblur(c, m, r):
    """Blur of c over the texels where m holds."""
    w = blur(m.astype(np.float32), r) + 1e-5
    return blur(c * (m[..., None] if c.ndim == 3 else m), r) / (w[..., None] if c.ndim == 3 else w)


def sat(c, k): l = lum(c)[..., None]; return l + (c - l) * k


# ------------------------------------------------------------------ eyes and teeth
def eye_tex(n, iris='#4a3020', white='#b8b0a6', pupil=.42, size=1.1, red=0., seed=0, ring=.5):
    y, x = (np.mgrid[0:n, 0:n] + .5) / n - .5; r = np.hypot(x, y) * 2 * 2.3; th = np.arctan2(y, x)
    rng = np.random.default_rng(seed)
    R = .47 * size; t = r / R
    fib = ndimage.gaussian_filter1d(rng.standard_normal(720), 1.2, mode='wrap'); fib2 = ndimage.gaussian_filter1d(rng.standard_normal(720), 6, mode='wrap')
    i = ((th + np.pi) / (2 * np.pi) * 719).astype(int)
    ic = hexc(iris)
    f = 1 + .3 * fib[i] + .35 * fib2[i]
    # light gathers in the lower half of the iris
    col = ic * (f * (.85 + .5 * sstep(.9, .4, t)) * (1 + .35 * sstep(-.02, .08, y)))[..., None]
    col = col * (1 - ring * sstep(.72, 1., t))[..., None]
    col = over(col, ic * [1.3, 1.1, .8] + .03, g(t, pupil + .15, .1) * .5)
    col = over(col, [.015, .012, .012], sstep(pupil + .05, pupil - .03, t))
    sc = np.ones((n, n, 3)) * hexc(white)
    vn = noise(n, n / 40, seed); vn = np.exp(-(vn / .12) ** 2) * sstep(1.5, 2.6, t) * (.08 + red)
    sc = over(sc, [.6, .2, .18], np.clip(vn, 0, 1) * .6)
    sc = over(sc, [.62, .47, .44], sstep(1.9, 3.2, t) * (.3 + red * .4))
    sc = sc * (1 - .4 * sstep(1.2, 2.8, t))[..., None]
    out = over(sc, col, sstep(1.06, .96, t))
    # shade under the upper lid
    out = out * (1 - .5 * sstep(.0, -.14, y) - .2 * sstep(.08, .22, y))[..., None]
    return out.astype(np.float32)


def teeth_tex(w, h, col='#c8bca6', gum='#6e3634', gap=0.):
    out = np.zeros((h, w, 3), np.float32); hh = h // 2
    y, x = (np.mgrid[0:hh, 0:w] + .5); u = x / w; v = y / hh
    a = (u - .5) * 3.8
    # tooth boundaries along the arch
    e = np.cumsum([0, .2, .17, .17, .16, .16, .22, .22, .22, .3]); aa = np.abs(a)
    i = np.clip(np.searchsorted(e, aa) - 1, 0, len(e) - 2); t = (aa - e[i]) / (e[i + 1] - e[i])
    edge = np.minimum(t, 1 - t)
    # rows: 0..5 -> v; gum to .2, crown .2..0.6, edge .6..0.8
    gl = .24 + .1 * (1 - np.sin(t * np.pi)) ** 2
    crown = sstep(gl - .02, gl + .03, v)
    c = np.ones((hh, w, 3)) * hexc(col)
    c = c * (.74 + .26 * sstep(gap, .3 + gap, edge))[..., None]
    c = over(c, hexc(col) * [.95, .85, .7], sstep(.45, .25, v) * .6)
    c = over(np.ones((hh, w, 3)) * hexc(gum), c, crown)
    c = c * (1 - .8 * sstep(.4, 1.3, aa))[..., None] * (1 - .6 * sstep(.7, 1, v))[..., None] * (.6 + .4 * sstep(0, .4, v))[..., None]
    out[:hh] = c; out[hh:2 * hh] = c * .8
    return out


# ------------------------------------------------------------------ shaping
def shape(A, spec):
    """Body vertices of one face."""
    F, H, B = A.F, A.H, A.H.B
    d = np.zeros_like(A.v)
    t = targets(spec.get('shape', ''))
    if spec.get('vary') is not None: t = {**targets(vary(spec['vary'], spec.get('vk', .5))), **t}
    if t: d += (B.b.shape(t) - B.b.v) * F.k
    mac = spec.get('macro')
    if mac:
        base = dict(sex=1 if A.fr == 'm' else 0 if A.fr == 'f' else .6, race=(.85, .08, .07))
        if A.fr == 'k': base['child'] = 1.
        d += (B.b.shape(macro(**{**base, **mac})) - B.b.shape(macro(**base))) * F.k
        # keep the eyes where the frame has them
        e = np.concatenate([B.b.groups['helper-l-eye'], B.b.groups['helper-r-eye']]); d -= d[e].mean(0)
    for name, w in spec.get('donors', []):
        _, sh = A.donor(name); sh = sh * spec.get('dk', .7) * w
        ds = spec.get('ds', 4 if spec.get('alien') else 6)
        if ds:   # the transfer leaves small lumps
            full = np.zeros_like(A.v); full[H.weld] = sh; full[:NB] = smooth(full[:NB], B.adj, ds); sh = full[H.weld]
        if ('Child' in name) != (A.fr == 'k'): sh = sh * (A.k / atlas('m').k)
        full = np.zeros_like(A.v); full[H.weld] = sh
        # carry helpers (eyes, teeth) along with the nearest skin
        near = cKDTree(F.v[H.weld]).query(F.v[NB:])[1]
        full[NB:] = sh[near] * sstep(.05, .0, cKDTree(F.v[H.weld]).query(F.v[NB:])[0])[:, None]
        for gname in ('helper-l-eye', 'helper-r-eye', 'helper-upper-teeth', 'helper-lower-teeth'):
            i = B.b.groups[gname]; full[i] = full[i].mean(0)
        d += full
    # the skull keeps close to the frame so that hair and hats fit
    lim = spec.get('skull', .35)
    k = np.ones(len(d)); k[:NB] = A.free * np.where(A.crown, lim, 1.)
    k[:NB] = smooth(k[:NB, None], B.adj, 8)[:, 0] * np.minimum(1, A.free * 4)
    d *= k[:, None]
    for fn in spec.get('sculpt', []): d = fn(A, d)
    return A.v + d


def push(c, r, amt, mirror=True):
    """Sculpting brush: moves the skin near c (adult metres from between the eyes) along its normal, or by a vector."""
    def fn(A, d):
        q = (A.v[:NB] - A.F.eye) / A.k; r3 = np.broadcast_to(r, 3); acc = np.zeros((NB, 3))
        for sg in ((1, -1) if mirror and c[0] else (1,)):
            cc = np.array(c) * [sg, 1, 1]; w = np.exp(-(((q - cc) / r3) ** 2).sum(1)) * A.free * A.outer
            mv = A.sn * amt if np.isscalar(amt) else np.array(amt) * [sg, 1, 1]
            acc += mv * w[:, None] * A.k
        d[:NB] += smooth(acc, A.H.B.adj, 6)
        return d
    return fn


# ------------------------------------------------------------------ skin
def skin(A, spec):
    S = A.S; seed = zlib.crc32(spec['id'].encode()) % 1000; rng = np.random.default_rng(seed)
    px = S / 1024
    base = A.mh(spec.get('base', {'m': 'young_caucasian_male', 'f': 'young_caucasian_female', 'k': 'young_caucasian_female'}[A.fr]))
    x, y, z, ax = A.x, A.y, A.z, A.ax
    front = sstep(-.06, -.03, z)
    # where the donor's photograph is trusted
    hl = A.hairline(spec.get('recede', 0), spec.get('low', 0))
    trust = sstep(-.008, -.025, A.hairline(0, .004)) * sstep(-.145, -.12, y) * (1 - A.ears * .8) * sstep(-.07, -.045, z)
    if spec.get('trust'): trust = trust * spec['trust'](A)
    trust = blur(trust.astype(np.float32), 3 * px)
    cheek = (blob(A, .04, -.03, .012) > .5) | (blob(A, 0, .035, .015) > .5)
    cheek &= A.skin
    if spec.get('donors'):
        # colouring is shared among the donors; the finest detail comes from the first alone, so that it stays crisp
        ds = [(A.donor(n)[0], w) for n, w in spec['donors']]; tot = sum(w for _, w in ds)
        col = ds[0][0]
        if len(ds) > 1:
            lows = [blur(d, 3 * px) for d, _ in ds]; avg = sum(l * w for l, (_, w) in zip(lows, ds)) / tot
            col = np.clip(col - lows[0] + avg, 0, 1)
        tone = np.median(col[cheek], 0)
        # the donor's own hair, wherever it strays over brow, temple or neck
        ch = col / (col.sum(-1, keepdims=True) + 1e-3); tc = tone / tone.sum()
        odd = np.maximum(sstep(.72, .55, lum(col) / lum(tone)), sstep(.03, .05, np.abs(ch - tc).sum(-1)))
        if spec.get('hairy', 0) < 0: odd = odd * 0
        core = (sstep(.05, .04, ax) * sstep(.03, .022, y) * sstep(A.my - .03, A.my - .015, y))
        core = np.maximum(core, np.clip(brow_mask(A, {'bw': 2.2, 'bl': 1.2}) * 3, 0, 1))
        if spec.get('bearded'): core = np.maximum(core, sstep(-.03, -.045, y) * sstep(-.07, -.05, z) * sstep(-.14, -.125, y))
        odd = ndimage.maximum_filter(odd * (1 - core), int(13 * px))
        trust = trust * (1 - blur(odd, 6 * px))
    else:
        col = base.copy(); tone = np.median(col[cheek], 0)
    btone = np.median(base[cheek], 0)
    plain = base * (tone / btone)
    # flatten the broad shading of the stock skin outside the face
    low = nblur(plain, A.skin, 30 * px); plain = plain - low * .6 + tone * .6
    # carry the donor's colouring outward so that no seam shows
    ok = (trust > .8) & A.skin
    if ok.any():
        q4 = lambda a: resize(a.astype(np.float32), S // 4)
        wide = resize(nblur(q4(col), q4(ok), 14 * px), S); near = resize(blur(q4(ok), 14 * px), S)
        plain = plain + (wide - tone) * (sstep(.0, .3, near) * .8)[..., None]
    c = mix(plain, col, trust[..., None])
    # calm blotches of middling size, sparing the features
    even = spec.get('even', .55 if A.fr != 'm' else .35)
    if even and not spec.get('alien'):
        feat = np.clip(sstep(.012, .004, A.dlid) + sstep(.01, .003, A.dlip) + brow_mask(A, {'bw': 2., 'bl': 1.15}) * 3 + blob(A, 0, A.ny - .005, .02, .012) * 1.5, 0, 1)
        if spec.get('bearded'): feat = np.maximum(feat, sstep(-.03, -.045, y))
        b1 = blur(c.astype(np.float32), 2.5 * px); b2 = blur(c.astype(np.float32), 16 * px)
        c = c - (b1 - b2) * (even * (1 - blur(feat.astype(np.float32), 4 * px)))[..., None]
    # clean the rim of the lids, where the photograph smears, and lift the shade it baked into the sockets
    rim = sstep(.004, .001, A.dlid)
    below = sstep(A.ey + .002, A.ey - .003, A.y)
    lidz = sstep(.012, .005, A.dlid) * below
    c = mix(c, blur(c.astype(np.float32), 4 * px), lidz[..., None] * .9)
    clear = spec.get('clear', (.6 if A.fr != 'm' else .4) * (1 - .4 * min(spec.get('age', 0), 1))) * (0 if spec.get('alien') else 1)
    if clear:
        sock = sstep(.024, .008, A.dlid) * (1 - np.clip(brow_mask(A, {'bw': 1.3, 'bl': 1.1}) * 2, 0, 1) * (1 - below))
        sock = blur(sock.astype(np.float32), 3 * px)
        Lt = lum(tone)
        # keep the fine grain, draw colour and brightness toward the skin's own
        soft_ = blur(c.astype(np.float32), 5 * px); grain = c / (soft_ + 1e-3)
        want = tone * (.8 + .06 * below)[..., None] * [1.0, .97, .97]
        Ls = lum(soft_)[..., None]
        tgt = mix(soft_, want, (.8 * sstep(1.05, .9, Ls / lum(want)[..., None])))
        tgt = mix(tgt, tone * (lum(tgt) / Lt)[..., None], .6) * np.clip(grain, .8, 1.2)
        c = mix(c, tgt, (sock * clear)[..., None])
    c = over(c, tone * [.66, .58, .56], rim * .45)

    # ---- tone
    if 'tone' in spec:
        want = hexc(spec['tone']); k = spec.get('tk', 1.)
        c = c * mix(np.ones(3), want / tone, k); tone = mix(tone, want, k)
    else:   # rein in the donors' more florid complexions
        ch = (tone.max() - tone.min()) / max(tone.max(), 1e-3); lim = .36 if lum(tone) > .45 else .5
        if ch > lim: k = lim / ch; c = sat(c, k); tone = sat(tone, k)
    if 'sat' in spec: c = sat(c, spec['sat']); tone = sat(tone, spec['sat'])
    if 'flat' in spec:   # even out the donor's colouring
        c = mix(c, tone * (lum(c) / lum(tone))[..., None], spec['flat'])

    n1 = fbm3(A.q * 40, seed, 3); n2 = fbm3(A.q * 160, seed + 1, 2); fine = noise(S, .7 * px + .3, seed)
    rough = np.full((S, S), spec.get('rough', .52), np.float32)
    hgt = np.zeros((S, S), np.float32)
    L = lum(c); detail = L - blur(L, 5 * px)
    hgt += detail * 3 * trust * sstep(.004, .012, A.dlid) * sstep(.002, .008, A.dlip)

    alien = spec.get('alien', 0)
    if alien:
        c, hgt, rough = alien_skin(A, spec, c, tone, hgt, rough, seed); tone = hexc(spec.get('chalk', '#c9c8c0')) * .95

    # ---- complexion
    rud = spec.get('ruddy', 0 if alien else .3)
    if rud:
        m = (blob(A, .042, -.032, .018, .014) + blob(A, 0, A.ny, .014) * .8 + A.ears * .7 + blob(A, 0, -.105, .02, .012) * .4) * np.clip(.8 + .4 * n1, 0, 1.5)
        c = c * mix(np.ones(3), np.array([1.06, .9, .88]), np.clip(m * rud, 0, 1)[..., None])
    c = c * (1 + .008 * n1 + .006 * n2)[..., None]
    if spec.get('freckles'):
        fr = sstep(2.0, 2.6, noise(S, 1.3 * px, seed + 3)) * np.clip(blob(A, .025, -.025, .04, .02) * 1.5, 0, 1) * front
        c = c * mix(np.ones(3), np.array([.8, .68, .6]), (fr * spec['freckles'])[..., None])
    if spec.get('spots'):
        sp = sstep(1.6, 2.4, noise(S, 3 * px, seed + 4)) * np.clip(n1 + .3, 0, 1)
        c = c * mix(np.ones(3), np.array([.82, .74, .66]), (sp * spec['spots'])[..., None])
    bags = spec.get('bags', 0)
    if bags:
        m = blob(A, A.ex, A.ey - .012, .016, .006) * front
        c = c * mix(np.ones(3), np.array([.78, .7, .74]), (m * bags)[..., None])
    if spec.get('pallor'): c = sat(c, 1 - spec['pallor']) * (1 + .1 * spec['pallor']); tone = sat(tone, 1 - spec['pallor']) * (1 + .1 * spec['pallor'])

    # ---- age: creases on the brow, at the eyes and beside the mouth
    age = spec.get('age', 0)
    if age:
        w = np.zeros((S, S), np.float32); wob = n1 * .0015
        for i, yy in enumerate((.03, .039, .048, .056)):
            w += g(y + wob - .004 * (ax / .04) ** 2, yy, .0011) * sstep(.045, .02, ax) * np.clip(.5 + .6 * np.sin(x * 90 + i * 2), 0, 1) * .7
        for sg in (-1, 1): w += g(x + wob, sg * .006, .001) * g(y, .016, .008)
        # crow's feet
        dx, dy = ax - (A.ex + .014), y - A.ey; rr = np.hypot(dx, dy); an = np.arctan2(dy, dx)
        w += (np.sin(an * 16 + n1) > .7) * sstep(.002, .006, rr) * sstep(.022, .01, rr) * (dx > 0) * .8
        w += g(np.hypot((ax - A.ex) / 1.3, y - A.ey + .002), .0125, .001) * (y < A.ey - .004)
        # folds from nose to mouth
        t = np.clip((A.ny - .005 - y) / .045, 0, 1); fx = .017 + .016 * t ** .8
        fold = g(ax + wob, fx, .0016) * sstep(A.ny + .002, A.ny - .008, y) * sstep(A.my - .025, A.my - .008, y)
        w = blur((w + fold * 1.3).astype(np.float32), .8 * px + .3) * front * (1 - A.lips)
        w = w * np.clip(.7 + .5 * n1, .2, 1.2); hgt -= w * 1.3 * age; c = c * (1 - .14 * np.clip(w * age, 0, 1))[..., None]
        hgt += blur(fold.astype(np.float32), 4 * px) * -2 * age

    # ---- brows
    brow = spec.get('brow')
    bm = brow_mask(A, spec)
    if brow is not None:
        # lift the donor's brows out and draw new ones
        zone = blur((brow_mask(A, {'bw': 1.8, 'bl': 1.1}) > .02).astype(np.float32), 3 * px)
        keep = (zone < .05) & A.skin & (A.dlid > .006)
        c = mix(c, nblur(c, keep, 10 * px) * (1 + .02 * n2)[..., None], np.clip(zone * 1.5, 0, 1)[..., None])
        hgt *= 1 - np.clip(zone, 0, 1)
        if brow:
            m = A.brows(spec.get('bi', 9 if A.fr == 'm' else 10), spec.get('by', 0), spec.get('bw', 1.))
            m = np.clip(m * 1.15 + blur(m, 1.5 * px) * .25, 0, 1) * spec.get('bk', .85)
            c = over(c, hexc(brow), m); hgt += m * .5; rough += m * .15
    elif spec.get('browk'):   # deepen the donor's own brows
        zone = np.clip(brow_mask(A, {'bw': 1.8, 'bl': 1.15}) * 2, 0, 1); dark = np.clip((lum(tone) - lum(c)) / (lum(tone) * .4), 0, 1) * zone
        c = c * (1 - dark * spec['browk'])[..., None]
    if brow is None and spec.get('browtint'):
        dark = np.clip((lum(tone) - lum(c)) / (lum(tone) * .5), 0, 1) * np.clip(brow_mask(A, {'bw': 1.8, 'bl': 1.15}) * 2, 0, 1)
        c = over(c, hexc(spec['browtint']), dark * .8)

    # ---- beard
    st_ = spec.get('stubble', 0); beard = spec.get('beard'); tash = spec.get('tash')
    if st_ or beard or tash:
        # from the lip along a low cheek line up to the sideburn, and from the jaw a little way under it
        top = np.interp(ax, [0, .02, .032, .045, .056, .064, .075], [A.ny - .012, A.ny - .015, -.064, -.062, -.05, -.025, -.005])
        jaw = np.interp(z, [-.08, -.06, -.045, -.03, -.01, .02], [-.075, -.095, -.11, -.122, -.132, -.14])
        bm2 = sstep(top + .01, top - .014, y + n1 * .002) * sstep(jaw - .012, jaw + .008, y + n1 * .002) * sstep(-.075, -.058, z) * (1 - np.clip(A.lips * 2.5, 0, 1)) * (1 - A.ears)
        dots = noise(S, .5, seed + 7) * .6
        bc = hexc(spec.get('beardc', spec.get('hairc', '#2a201a')))
        if st_:
            m = bm2 * st_ * (.75 + .25 * n1)
            c = over(c, mix(tone * [.72, .74, .8], bc, .35), np.clip(m * (.6 + .2 * dots), 0, 1)); rough += m * .1; hgt += m * dots * .15
        if beard:
            m = np.clip(blur(bm2, 2 * px) * beard, 0, 1); st = strands(A, seed + 2, 0.)
            c = over(c, bc * (.7 + .6 * st)[..., None], np.clip(m * (.7 + .5 * st), 0, 1)); hgt += m * st * 1.5; rough = mix(rough, .7, m)
        if tash:
            kind, k = tash if isinstance(tash, tuple) else (tash, 1.)
            wd = {'pencil': .024, 'brush': .027, 'walrus': .032, 'thin': .02}[kind]; th = {'pencil': .0022, 'brush': .0055, 'walrus': .009, 'thin': .003}[kind]
            cy = A.my + .0105 + th * .5 - (ax / wd) ** 2 * (.006 if kind != 'walrus' else .014)
            m = sstep(th, th * .5, np.abs(y - cy)) * sstep(wd, wd * .8, ax) * front * (z > 0)
            st = strands(A, seed + 5, 0.)
            m = np.clip(m * (.75 + .5 * st) * k, 0, 1)
            c = over(c, bc * (.75 + .5 * st)[..., None], m); hgt += m * (1 + st) * 1.5; rough = mix(rough, .7, m)

    # ---- make-up
    lip = np.clip(A.lips * 1.3, 0, 1)
    if spec.get('lipstick'):
        lc = hexc(spec['lipstick']); m = np.clip(blur(A.lips, 1.2 * px) * 1.5 - .25, 0, 1) * spec.get('lk', .85)
        c = over(c, lc * np.clip(1. + (lum(c) - lum(c[lip > .5]).mean()) * 2., .6, 1.3)[..., None], m); rough = mix(rough, .42, m)
    else: rough = mix(rough, .46, lip * .8)
    if spec.get('shadow'):
        m = blob(A, A.ex + .002, A.ey + .008, .017, .007) * front
        c = over(c, hexc(spec['shadow']), m * spec.get('sk', .45))
    if spec.get('blush'):
        c = c * mix(np.ones(3), np.array([1.08, .86, .86]), (blob(A, .043, -.03, .016, .012) * spec['blush'])[..., None])
    liner = spec.get('liner', .2)
    upper = sstep(A.ey - .003, A.ey + .002, y)
    ln = sstep(.002 + .0015 * liner, .0006, A.dlid) * (.15 + .85 * upper)
    c = over(c, [.08, .055, .05], np.clip(ln * (.4 + liner), 0, 1))
    # the wet line and the seam of the mouth
    c = c * (1 - .5 * sstep(.002, 0, A.dlip))[..., None]

    # ---- scalp
    hc = spec.get('hairc')
    if hc is not None:
        import coif
        hm = coif.scalp(A, spec)
        m = sstep(-.008, .014, hm + n1 * .0008 + n2 * .0012) * (1 - np.clip(A.ears * 2, 0, 1)) * spec.get('scalp', .9)
        if spec.get('baldtop') and spec.get('style') != 'bald': m = m * sstep(.085, .06, y + n1 * .004 - spec['baldtop'] * .03)
        st = strands(A, seed + 9, .5)
        c = over(c, hexc(hc) * (.8 + .3 * st)[..., None], np.clip(m, 0, 1)); rough = mix(rough, .65, m); hgt += m * st * .6
    for fn in spec.get('paint', []): c, hgt, rough = fn(A, c, hgt, rough)

    # ---- finish
    tz = np.clip(blob(A, 0, .035, .03, .015) + blob(A, 0, -.02, .01, .03) + blob(A, .035, -.02, .012), 0, 1) * front
    rough = rough - .08 * tz * (not alien) + .015 * n2
    pores = noise(S, .8 * px + .2, seed + 11)
    hgt += pores * .07 * (1 - lip) * spec.get('pores', 1.) * sstep(.003, .01, A.dlid)
    ao = A.ao
    c = c * (1 - (1 - ao) * spec.get('aok', .35))[..., None]
    # the foot of the neck settles to one tone, shared with the body
    neckc = np.median(c[A.skin & (y < -.15) & (z > -.06)], 0) if (A.skin & (y < -.15) & (z > -.06)).any() else tone
    neckc = mix(neckc, tone * .95, .6)
    c = mix(c, neckc, sstep(-.15, -.19, y)[..., None])
    c = np.clip(c, 0, 1)
    return c.astype(np.float32), hgt, np.clip(rough, .05, 1), neckc


def strands(A, seed, horiz):
    """Fine streaks in 0..1."""
    S = A.S; px = S / 1024
    n = noise(S, (0.7 * px + .2, 5 * px) if horiz > .7 else (5 * px, .7 * px + .2) if horiz < .3 else (2.5 * px, 1.2 * px), seed)
    return np.clip(.5 + .35 * n, 0, 1)


def brow_mask(A, spec):
    w = spec.get('bw', 1.); L = spec.get('bl', 1.); lift = spec.get('by', 0); arch = spec.get('arch', 1.); tilt = spec.get('tilt', 0)
    x0, x1 = .011, .011 + .045 * L
    t = (A.ax - x0) / (x1 - x0); tc = np.clip(t, 0, 1)
    cy = A.ey + .0155 + lift + arch * .006 * np.sin(np.pi * tc ** 1.3) - .002 * tc + tilt * (tc - .4) * .01
    th = (.0042 * (1 - .65 * tc ** 1.5)) * w
    return (sstep(th, th * .45, np.abs(A.y - cy)) * sstep(-.05, .12, t) * sstep(1.02, .85, t) * (A.z > -.04)).astype(np.float32)


def alien_skin(A, spec, c, tone, hgt, rough, seed):
    """Chalk skin drawn tight over bone: dark sockets, veins at the temples, grey lips."""
    S = A.S; px = S / 1024; k = spec['alien']
    chalk = hexc(spec.get('chalk', '#c9c8c0'))
    L = lum(c); rel = np.clip(L / lum(tone), .3, 1.4)
    # the donor's mottling is calmed away from the features
    feat = np.clip(sstep(.03, .012, A.dlid) + sstep(.02, .006, A.dlip) + blob(A, 0, A.ny, .025, .03) * 1.5, 0, 1)
    feat = blur(feat.astype(np.float32), 5 * px)
    calm = blur(rel.astype(np.float32), 6 * px); calm = 1 + (calm - 1) * .6 + (rel - blur(rel.astype(np.float32), 1.5 * px)) * .7
    rel = mix(calm, rel, feat); hgt = hgt * (.4 + .6 * feat)
    rel = 1 + (rel - 1) * spec.get('keep', .8)
    out = chalk * rel[..., None]
    n1 = fbm3(A.q * 25, seed + 20, 4); n2 = fbm3(A.q * 90, seed + 21, 3)
    out = out * (1 + .015 * n1 + .01 * n2)[..., None]
    out = out * mix(np.ones(3), np.array([.96, .98, 1.03]), np.clip(.5 + n1 * .5, 0, 1)[..., None])
    # veins over the temples and skull
    vq = A.q * [30, 22, 30] + fbm3(A.q * 20, seed, 2)[..., None] * .8
    v = np.exp(-(noise3(vq, seed + 3) / .07) ** 2) * sstep(.0, .8, fbm3(A.q * 12, seed + 4, 2))
    v = v * np.clip(sstep(.0, .04, A.y) + sstep(.045, .065, A.ax), 0, 1) * spec.get('veins', .6)
    v = blur(v.astype(np.float32), .7 * px + .2)
    out = out * mix(np.ones(3), np.array([.72, .78, .9]), (v * .7)[..., None]); hgt = hgt + v * 1.2
    front = sstep(-.06, -.03, A.z)
    # sockets
    sock = np.exp(-(((A.ax - A.ex) / .021) ** 2 + ((A.y - A.ey + .002) / .016) ** 2) ** 1.3) * front
    sock = np.clip(sock * 1.25 * spec.get('sockets', 1.), 0, 1)
    out = out * mix(np.ones(3), np.array([.36, .31, .36]), sock[..., None])
    inner = sstep(.008, .001, A.dlid); out = out * mix(np.ones(3), np.array([.5, .42, .48]), (inner * .8)[..., None])
    # hollows of cheek and temple
    hol = (blob(A, .045, -.058, .014, .02) + blob(A, .062, .012, .012, .02) * .8) * front
    out = out * mix(np.ones(3), np.array([.78, .78, .84]), np.clip(hol * k, 0, 1)[..., None])
    out = out * mix(np.ones(3), np.array([.8, .72, .78]), (A.ears * .6)[..., None])
    lip = np.clip(A.lips * 1.4, 0, 1)
    out = over(out, hexc(spec.get('lipc', '#6e6268')) * np.clip(rel, .6, 1.2)[..., None], lip * .85)
    # creases of great age across the skull
    cr = spec.get('crease', 0)
    if cr:
        w = np.exp(-(noise3(A.q * [14, 60, 14] + n1[..., None] * .3, seed + 8) / .08) ** 2) * sstep(.2, 1.2, n1) * np.clip(sstep(.0, .03, A.y) + sstep(-.1, -.13, A.y), 0, 1)
        w = blur(w.astype(np.float32), .6 * px + .2) * cr
        hgt = hgt - w * 2; out = out * (1 - .25 * w)[..., None]
    rough = rough * 0 + .52 + .04 * n2
    return out.astype(np.float32), hgt, rough


# ------------------------------------------------------------------ output
def compose(A, spec):
    S = A.S; c, hgt, rough, neckc = skin(A, spec)
    seed = zlib.crc32(spec['id'].encode()) % 1000
    c = c.copy(); rough = rough.copy(); hgt = hgt.copy()
    sl = rect(EYE, S); n = sl[0].stop - sl[0].start
    c[sl] = eye_tex(n, seed=seed, **spec.get('eye', {})); rough[sl] = .08; hgt[sl] = 0
    sl = rect(TEETH, S); c[sl] = teeth_tex(sl[1].stop - sl[1].start, sl[0].stop - sl[0].start, **spec.get('teeth', {})); rough[sl] = .3; hgt[sl] = 0
    sl = rect(MOUTH, S); c[sl] = hexc('#3a1514'); rough[sl] = .5; hgt[sl] = 0
    sl = rect(LASH, S); c[sl] = hexc(spec.get('lashc', '#15100e')); rough[sl] = .8; hgt[sl] = 0
    return c, hgt, rough, neckc


def soften(A, P, N, spec):
    """Eases the shading normals about the eyes, so that the sockets do not fall into black under a high lamp."""
    k = spec.get('ease', 0 if spec.get('alien') else (.6 if A.fr != 'm' else .4) * (1 - .4 * min(spec.get('age', 0), 1)))
    if not k: return N
    K, H = A.K, A.H
    w = np.zeros((len(H.weld), 3)); w[H.wi] = P[:H.n]; n = normals(w, H.WT)
    if not hasattr(A, '_adj'):
        A._adj = adjacency(H.WT, len(w)); q = (A.v[H.weld] - A.F.eye) / A.k
        dl = cKDTree(A.v[np.concatenate([H.elid, H.elidR])]).query(A.v[H.weld])[0] / A.k
        dm = cKDTree(A.v[H.mlip]).query(A.v[H.weld])[0] / A.k
        cheek = .35 * sstep(.015, .035, dm) * sstep(.03, .045, np.abs(q[:, 0])) * sstep(-.11, -.08, q[:, 1]) * sstep(.0, -.02, q[:, 1]) * sstep(-.06, -.03, q[:, 2])
        A._soft = np.maximum(cheek, sstep(.03, .01, dl)) * sstep(.001, .005, dl)
    sm = norm(smooth(n, A._adj, 12))
    sm = norm(sm + np.array([0, .1, .5]))
    N = N.copy(); N[:H.n] = norm(mix(n, sm, (A._soft * k)[:, None]))[H.wi]
    return N


def build_face(spec, out=None):
    A = atlas(spec.get('fr', 'm')); K = A.K; H = A.H
    v = shape(A, spec); P = K.place(v); eyes = [e for e, _ in K.eyes]
    if spec.get('lash', 1) != 1: P[K.sl('lash')] = K.lashes(v, K.eyes[0][1] / .0134, .0055 * spec['lash'])
    N = soften(A, P, K.normals(P), spec)
    c, hgt, rough, neckc = compose(A, spec)
    res = spec.get('res', 512); nres = spec.get('nres', 256 if res <= 512 else 512)
    nm = bump(ndimage.gaussian_filter(hgt, .7), 1.6)
    B = np.dstack([nm * .5 + .5, rough])
    fid = spec['id']
    save(resize(c, res), f'f/{fid}.webp', spec.get('q', 80))
    save(resize(B, nres), f'f/{fid}_n.webp', 80)
    # how the skull moved, for fitting hair and hats
    cr = A.crown; a0 = A.v[:NB][cr]; a1 = v[:NB][cr]; ctr = a0.mean(0)
    sc = np.sqrt((((a1 - a1.mean(0)) ** 2).mean(0)) / (((a0 - ctr) ** 2).mean(0)))
    mk = H.measure(v, eyes[0][1])
    r4 = lambda a: [round(float(t), 4) for t in a]
    meta = dict(fr=A.fr, eyes=[r4(e) for e in eyes], skin='%02x%02x%02x' % tuple(to8(neckc)),
                fit=r4(np.concatenate([ctr, a1.mean(0) - ctr, sc])), brow=r4((mk['upL'] + mk['upR']) / 2 + [0, .02 * A.k, .012 * A.k]),
                mouth=r4(mk['mC']), lash=spec.get('lash', 1))
    np.savez(f'{WORK}/face_{fid}.npz', P=P.astype(np.float32), N=N.astype(np.float32), v=v.astype(np.float32))
    import json; json.dump(meta, open(f'{WORK}/face_{fid}.json', 'w'))
    if out: preview_face(A, P, N, c, out)
    return meta


def preview_face(A, P, N, c, out, size=360):
    from raster import look
    K = A.K; e = A.F.eye; k = A.k
    T = K.T[(K.kind[K.T[:, 0]] != 4)]
    look(P, T, N, K.uv, c, out, views=((0, 0), (.6, .05), (1.5, 0)), size=size, box=(e - np.array([.12, .15, .15]) * k, e + np.array([.12, .12, .06]) * k), light=.55)
