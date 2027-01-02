"""Lays finishes, wear and dirt over a baked G-buffer."""
import os, sys, functools, pickle, zlib, math
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import native as nv
from mats import MATS, MASK, CLASSES, scan, sample, bilinear, hx, lin, srgb, lum, ss, mix, sat

ART = f'{nv.WORK}/art'; os.makedirs(ART, exist_ok=True)


# ------------------------------------------------------------------ pictures
@functools.lru_cache(maxsize=64)
def picture(name, k=2):
    """A painted tile as a stack: rgb linear, nx, ny, rough, metal, height, alpha."""
    if name.startswith('/') or name.endswith(('.png', '.jpg', '.webp')):
        im = Image.open(name).convert('RGBA'); a = np.asarray(im, np.float32) / 255
        d = dict(c=a[..., :3], a=a[..., 3], r=np.full(a.shape[:2], .6, np.float32), m=np.zeros(a.shape[:2], np.float32), h=np.full(a.shape[:2], .5, np.float32))
    else:
        import pics
        d = pics.render(name, k)
    h = d['h'].astype(np.float32); S = max(h.shape)
    dx = ndimage.sobel(h, 1, mode='nearest') / 8 * S / 160; dy = ndimage.sobel(h, 0, mode='nearest') / 8 * S / 160
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    A = np.dstack([lin(d['c']), n[..., :2], d['r'], d['m'], h, d['a']]).astype(np.float32)
    mips = [A]
    while min(mips[-1].shape[:2]) > 16:
        a = mips[-1]; H, W = a.shape[0] // 2, a.shape[1] // 2; mips.append(a[:H * 2, :W * 2].reshape(H, 2, W, 2, -1).mean((1, 3)))
    return dict(mips=mips)


def pic_at(T, uv, lod=0, wrap=False):
    A = T['mips'][min(lod, len(T['mips']) - 1)]; H, W = A.shape[:2]
    return bilinear(A, uv[:, 0] * W - .5, (1 - uv[:, 1]) * H - .5, wrap)


@functools.lru_cache(maxsize=24)
def image(path, srgb_=False, S=2048):
    im = Image.open(path)
    if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGBA' if 'A' in im.mode or 'transparency' in im.info else 'RGB')
    if max(im.size) > S: im.thumbnail((S, S), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    if a.shape[2] == 3: a = np.dstack([a, np.ones(a.shape[:2], np.float32)])
    if srgb_: a = np.dstack([lin(a[..., :3]), a[..., 3]])
    mips = [a]
    while min(mips[-1].shape[:2]) > 16:
        a = mips[-1]; H, W = a.shape[0] // 2, a.shape[1] // 2; mips.append(a[:H * 2, :W * 2].reshape(H, 2, W, 2, -1).mean((1, 3)))
    return dict(mips=mips)


def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class G:
    """The samples of one material, with everything known about them."""
    def __init__(s, **k): s.__dict__.update(k)
    def sub(s, i):
        return G(**{k: (v[i] if isinstance(v, np.ndarray) and len(v) == s.n else v) for k, v in s.__dict__.items()} | dict(n=int(np.count_nonzero(i)) if i.dtype == bool else len(i)))
    def noise(s, f, o=4, seed=0, ridge=False, P=None):
        return nv.fbm(s.P if P is None else P, f, o, s.seed * 131 + seed, ridge)
    def mask(s, name, size, off=0., ch=6):
        T = scan(MASK.get(name, name)); a = sample(T, s.W + off, size, s.texel)[:, ch]
        return a
    def zmask(s, name, size, off=0., ch=6):
        T = scan(MASK.get(name, name)); a = sample(T, s.W + off, size, s.texel)[:, ch]
        return (a - T['mean'][ch]) / T['std'][ch]


def perturb(N, T, B, nx, ny):
    nz = np.sqrt(np.maximum(1 - nx * nx - ny * ny, .05))
    return nrm(T * nx[:, None] + B * ny[:, None] + N * nz[:, None])


# ------------------------------------------------------------------ base finishes
def finish(g, M):
    kind = M['kind']
    if kind == 'scan': return scanned(g, M)
    if kind == 'pic': return painted(g, M)
    R = dict(MATS[kind]); R.update({k: v for k, v in M.items() if k not in ('kind', 'c')})
    if kind in ('rust', 'brick') and M.get('c') in ('#8a7060', '#c8b8b0'): M = {k: v for k, v in M.items() if k != 'c'}
    col = hx(M['c']) if M.get('c') is not None and isinstance(M['c'], str) else (lin(M['c']) if M.get('c') is not None else (hx(R['c']) if R['c'] else None))
    n = g.n; size = R['size'] * M.get('scale', 1.)
    # small things get a finer grain so that it still reads
    if 'scale' not in M and R['cls'] in ('wood', 'polish', 'raw', 'leather', 'metal', 'iron', 'paint', 'gloss'): size *= float(np.clip(g.dim / 1.2, .35, 1.))
    if R['src']:
        T = scan(R['src'], R['rot'])
        uv = g.UV if not M.get('rot') else g.UV[:, ::-1]
        a = sample(T, uv, size, g.texel)
        c, nx, ny, r, h = a[:, :3], a[:, 3] * R['bump'], a[:, 4] * R['bump'], a[:, 5], a[:, 7]
        if M.get('rot'): nx, ny = ny, nx
        mu = T['mean']
        if col is not None:
            rel = np.clip(c / np.maximum(mu[:3], 1e-4), .02, 8)
            L = lum(c) / max(float(lum(mu[:3])), 1e-4)
            rel = L[:, None] + (rel - L[:, None]) * R['chroma']
            rel = np.clip(rel, .05, 6) ** R['con']
            if R['cls'] in ('gloss', 'glaze', 'paint'): rel = 1 + (rel - 1) * .6
            c = col * rel
        rough = R['rough'] + np.clip((r - mu[5]) / T['std'][5], -2.5, 2.5) * R['rv'] * .6
        hz = np.clip((h - mu[7]) / T['std'][7], -3, 3)
    else:
        c = np.tile(col, (n, 1)); nx = np.zeros(n, np.float32); ny = nx.copy(); rough = np.full(n, R['rough'], np.float32); hz = nx.copy()
    metal = np.full(n, R['metal'], np.float32)
    if g.C is not None: c = c * g.C
    if R['cls'] in ('wood', 'polish', 'raw'): c = sat(c, .9) * .88  # old finishes darken
    c = c * M.get('gain', 1.)
    # board to board variation
    if R['cls'] in ('wood', 'polish', 'raw'):
        j = ((g.piece * 2654435761) % 1000 / 1000.).astype(np.float32) - .5
        c = c * (1 + j[:, None] * np.array([.22, .2, .18], np.float32) * M.get('jit', 1.))
    u, v = g.UV[:, 0], g.UV[:, 1]
    extra = np.zeros(n, np.float32)
    if R.get('pages'):
        q = (g.P @ np.array(M.get('axis', [0, 1, 0]), np.float32)) if M.get('axis') else v
        s_ = nv.fbm(np.c_[q * 900, q * 0, q * 0 + g.piece], 1., 2, 5)
        c = c * (1 + .25 * s_[:, None]); hz = s_ * 2
    if R.get('pearl'):
        w = g.noise(60, 4, 3); c = c * (1 + .5 * w[:, None]) + np.c_[w * .05, w * .02, -w * .04]
    if R.get('tuft'):
        p = M.get('pitch', .15); a_, b_ = (u + v) / p, (u - v) / p
        fa, fb = a_ - np.round(a_), b_ - np.round(b_)
        puff = (np.sin(np.pi * (a_ % 1)) * np.sin(np.pi * (b_ % 1))) ** .6
        e = .004
        def H(a_, b_):
            fa, fb = a_ - np.round(a_), b_ - np.round(b_)
            return (np.abs(np.sin(np.pi * a_) * np.sin(np.pi * b_))) ** .5 - .5 * np.exp(-(fa ** 2 + fb ** 2) / .01)
        h0 = H(a_, b_); du = (H(a_ + e, b_ + e) - h0) / e; dv = (H(a_ + e, b_ - e) - h0) / e
        nx = nx * .5 - du * .12; ny = ny * .5 - dv * .12
        btn = ss(.09, .06, np.hypot(fa, fb)); c = c * (.55 + .5 * np.clip(h0, 0, 1))[:, None] * (1 - .5 * btn)[:, None]; extra = 1 - np.clip(h0, 0, 1)
    if R.get('quilt'):
        p = M.get('pitch', .12)
        def H(u, v): return np.abs(np.sin(np.pi * (u + v) / p) * np.sin(np.pi * (u - v) / p)) ** .5
        h0 = H(u, v); e = .002
        nx = nx * .6 - (H(u + e, v) - h0) / e * .006; ny = ny * .6 - (H(u, v + e) - h0) / e * .006
        c = c * (.8 + .22 * h0)[:, None]
    if R.get('carve') or R.get('alien'):
        L = legacy('ornament' if R.get('carve') else 'alien')
        a = sample(L, g.UV, .3 if R.get('carve') else .8, g.texel)
        nx, ny = a[:, 3] * 1.2, a[:, 4] * 1.2; hh = a[:, 7]
        c = c * (.45 + .9 * hh)[:, None]; hz = (hh - .5) * 4; extra = 1 - hh
        rough = rough + (.5 - hh) * .2
    if R['cls'] == 'ember': c = c * ss(.5, -1., hz)[:, None]
    N = perturb(g.N, g.T, g.B, np.clip(nx, -.9, .9), np.clip(ny, -.9, .9))
    return dict(c=c.astype(np.float32), r=rough.astype(np.float32), m=metal, N=N, h=hz.astype(np.float32), x=extra, a=np.ones(n, np.float32)), R


@functools.lru_cache(maxsize=4)
def legacy(name):
    from surfaces import LAYERS
    i = LAYERS.index(name); S = 512; x, y = i % 6 * S, i // 6 * S
    n = np.asarray(Image.open(f'{nv.OUT}/layers_n.webp').convert('RGB'), np.float32)[y:y + S, x:x + S] / 255
    A = np.zeros((S, S, 9), np.float32); A[..., 3:5] = n[..., :2] * 2 - 1; A[..., 7] = n[..., 2]
    mips = [A]
    while mips[-1].shape[0] > 16:
        a = mips[-1]; k = a.shape[0] // 2; mips.append(a.reshape(k, 2, k, 2, -1).mean((1, 3)))
    return dict(mips=mips)


def lod_for(T, g):
    """Mip for a picture given how many of its texels fall in one of ours."""
    return int(np.clip(np.floor(np.log2(max(g.uvk * T['mips'][0].shape[1], 1e-6)) + .3), 0, 8)) if g.uvk else 0


def painted(g, M):
    T = picture(M['img'], M.get('k', 2))
    a = pic_at(T, g.UV, lod_for(T, g), M.get('wrap', False))
    c = a[:, :3]
    if M.get('c') is not None: c = c * (hx(M['c']) if isinstance(M['c'], str) else lin(M['c']))
    if g.C is not None: c = c * g.C
    b = M.get('bump', 1.)
    r = a[:, 5] if 'rough' not in M else a[:, 5] * 0 + M['rough']
    m = a[:, 6] if 'metal' not in M else a[:, 6] * 0 + M['metal']
    cls = M.get('cls', 'plain')
    nx, ny = a[:, 3] * b, a[:, 4] * b
    if M.get('under'):  # the stuff it is printed on shows through
        U = MATS[M['under']]; S = scan(U['src'], U['rot']); q = sample(S, g.W, U['size'] * M.get('scale', 1.), g.texel)
        L = lum(q[:, :3]) / max(float(lum(S['mean'][:3])), 1e-4)
        c = c * np.clip(1 + (L - 1) * M.get('show', .6), .5, 1.6)[:, None]
        nx = nx + q[:, 3] * U['bump'] * .7; ny = ny + q[:, 4] * U['bump'] * .7
    R = dict(cls=cls, wear=M.get('wear', 'none'), wk=M.get('wk', .6), grime=M.get('grime', .5), dust=M.get('dust', .6), scr=M.get('scr', 0.), rough=float(r.mean()) if len(r) else .5)
    return dict(c=c, r=r, m=m, N=perturb(g.N, g.T, g.B, np.clip(nx, -.9, .9), np.clip(ny, -.9, .9)), h=(a[:, 7] - .5) * 4, x=np.zeros(g.n, np.float32), a=a[:, 8]), R


def scanned(g, M):
    mp = M['maps']; n = g.n
    base = np.array(M.get('base', [1, 1, 1, 1]), np.float32)
    if mp.get('c'):
        T = image(mp['c'], True); a = pic_at(T, g.UV, lod_for(T, g), True); c = a[:, :3] * base[:3]; al = a[:, 3] * base[3]
    else: c = np.tile(base[:3], (n, 1)); al = np.full(n, base[3], np.float32)
    r = np.full(n, M.get('rough', 1.), np.float32); m = np.full(n, M.get('metal', 0.), np.float32); ao = np.ones(n, np.float32)
    if mp.get('orm'):
        T = image(mp['orm']); a = pic_at(T, g.UV, lod_for(T, g), True); r = r * a[:, 1]; m = m * a[:, 2]
        if M.get('orm_ao'): ao = a[:, 0]
    if mp.get('ao'): T = image(mp['ao']); ao = pic_at(T, g.UV, lod_for(T, g), True)[:, 0]
    if mp.get('o'): T = image(mp['o']); al = pic_at(T, g.UV, lod_for(T, g), True)[:, 0]
    nx = ny = np.zeros(n, np.float32)
    if mp.get('n'):
        T = image(mp['n']); a = pic_at(T, g.UV, lod_for(T, g), True); k = M.get('bump', 1.); nx, ny = (a[:, 0] * 2 - 1) * k, (a[:, 1] * 2 - 1) * k
    if M.get('c') is not None and n:
        col = hx(M['c']) if isinstance(M['c'], str) else lin(M['c'])
        ref = np.array(M['ref'], np.float32) if M.get('ref') else c.mean(0)
        L = lum(c) / max(float(lum(ref)), 1e-4); rel = c / np.maximum(ref, 1e-4)
        rel = L[:, None] + (rel - L[:, None]) * M.get('chroma', .3)
        c = mix(c, col * np.clip(rel, .05, 6) ** M.get('con', 1.), np.full(n, M.get('ck', 1.), np.float32))
    if 'sat' in M: c = sat(c, M['sat'])
    if 'gain' in M: c = c * M['gain']
    if 'rk' in M: r = r * M['rk']
    if 'radd' in M: r = r + M['radd']
    if 'mk' in M: m = m * M['mk']
    if g.C is not None: c = c * g.C
    c = c * (.6 + .4 * ao)[:, None]
    R = dict(cls=M.get('cls', 'plain'), wear=M.get('wear', 'none'), wk=M.get('wk', .5), grime=M.get('grime', .4), dust=M.get('dust', .5), scr=M.get('scr', 0.), rough=.5)
    return dict(c=c.astype(np.float32), r=r, m=m, N=perturb(g.N, g.T, g.B, np.clip(nx, -.95, .95), np.clip(ny, -.95, .95)), h=np.zeros(n, np.float32), x=np.zeros(n, np.float32), a=al, ao=ao), R


# ------------------------------------------------------------------ ageing
def age(g, o, R, M):
    A = g.age * M.get('age', 1.)
    if A <= 0 or g.n == 0: return o
    c, r, m, N = o['c'].copy(), o['r'].copy(), o['m'].copy(), o['N']
    n = g.n; D = float(np.clip(g.dim, .15, 3.)); f = 1 / D
    up = ss(.5, .95, g.G[:, 1])
    big = g.noise(2.5 * f, 4, 1); mid = g.noise(9 * f, 4, 2); fine = g.noise(40 * f, 3, 3)
    ms = float(np.clip(D * .5, .12, 1.2))  # metres per repeat of the masks
    wear = R['wear']; wk = R['wk'] * A
    cav = np.clip((1 - g.cav) * 1.5 + (1 - g.ao) * .35 + o['x'] * .6, 0, 1)
    edge = np.clip(g.edge * 2.4, 0, 1.2) * ss(.4, .8, g.ao)
    cls = R['cls']

    # broad unevenness of tone
    if cls not in ('glow', 'lume', 'fluid', 'lit', 'litsoft', 'ember'):
        k = {'glaze': .02, 'gloss': .03, 'paper': .05, 'plain': .02, 'paint': .05}.get(cls, .07)
        c *= (1 + big * k * 2 * min(A, 1.5))[:, None]

    # handling: places rubbed by hands and bodies
    rub = g.rub if g.rub is not None else np.zeros(n, np.float32)

    if wear != 'none' and wk > 0:
        chip = g.zmask('chips', ms * .8, .37)
        fl = g.mask('flake', ms * 1.1, .11)
        brk = mid * 1.2 + fine * .8
        soft = np.clip(edge * (.6 + brk * 1.2) * wk + rub * (.35 + brk * .8) * wk, 0, 1)
        hard = ss(.42, .5, edge * wk * (.75 + brk * 1.3) + chip * .08 * wk + (fl - .5) * .35 * wk * ss(.05, .4, edge + rub) + rub * .5 * wk - .1)
        if wear in ('wood', 'polish', 'raw', 'paintwood'):
            bare = np.array([.30, .17, .08], np.float32) * (1 + .25 * np.clip(o['h'], -2, 2))[:, None]
            if wear == 'paintwood':
                w = ss(.35, .45, edge * wk * (.8 + brk * 1.4) + (fl - .5) * .5 * wk * ss(0, .3, edge + rub + .1 * A) + rub * .5 - .12)
                c = mix(c, bare * .9, w); r = mix(r, .75, w)
            else:
                w = np.clip(soft, 0, 1) * .7
                tgt = mix(c * 1.6 + .01, bare, np.full(n, .3 if wear != 'raw' else .2, np.float32))
                c = mix(c, tgt, w); r = mix(r, np.maximum(r, .58), w * .6)
        elif wear in ('leather', 'card'):
            w = np.clip(soft * 1.2, 0, 1)
            tgt = c * 1.9 + np.array([.05, .03, .015], np.float32) if wear == 'leather' else c * 1.3 + .04
            c = mix(c, tgt, w * .75); r = mix(r, r + (.12 if wear == 'leather' else 0), w)
            r = r - rub * .12 * (wear == 'leather')
        elif wear in ('cloth', 'velvet', 'wool', 'fur', 'satin'):
            w = np.clip(soft, 0, 1)
            c = mix(c, sat(c, .6) * 1.35 + .015, w * .6); r = mix(r, r - .1, w * rub)
        elif wear == 'chip':
            w = hard
            halo = ss(.3, .45, edge * wk * (.75 + brk * 1.3) - .1) * (1 - w)
            c = c * (1 - .25 * halo)[:, None]
            rust = ss(.2, .6, mid + .3 * (A - .8)) * R.get('rust', .5)
            under = mix(np.tile(np.array([.42, .41, .40], np.float32), (n, 1)), np.array([.12, .05, .02], np.float32), rust)
            c = mix(c, under, w); m = mix(m, 1 - rust, w); r = mix(r, .38 + .45 * rust, w)
        elif wear == 'enamel':
            w = ss(.5, .56, edge * wk * (.7 + brk * 1.5) + chip * .1 * wk - .15)
            ring = ss(.42, .5, edge * wk * (.7 + brk * 1.5) + chip * .1 * wk - .15) * (1 - w)
            c = mix(c, np.array([.2, .09, .04], np.float32), ring * .5); c = mix(c, np.array([.03, .03, .035], np.float32), w); r = mix(r, .6, w)
        elif wear in ('bakelite', 'glaze', 'stone', 'matte', 'plain'):
            w = np.clip(soft, 0, 1)
            c = mix(c, c * 1.5 + .02, w * .6); r = mix(r, np.minimum(r + .2, .9), w * .7)
        elif wear in ('metal', 'chrome', 'blued', 'iron', 'alien'):
            w = np.clip(soft * 1.3, 0, 1)
            tgt = {'blued': np.array([.55, .55, .56]), 'iron': np.array([.4, .39, .38]), 'alien': np.array([.5, .55, .56])}.get(wear)
            tgt = np.minimum(c * 1.35 + .05, 1) if tgt is None else np.tile(tgt.astype(np.float32), (n, 1))
            c = mix(c, tgt, w * (.4 if wear == 'chrome' else .9)); r = mix(r, .22 if wear != 'chrome' else .2, w * .8); m = mix(m, 1., w)
        elif wear in ('brass', 'gilt'):
            # tarnish everywhere but where hands and knocks keep it bright
            tarn = np.clip((.35 + big * 1.2 + mid * .6 + cav * .8) * A * R.get('tarnish', 1.), 0, 1)
            w = np.clip(soft * 1.5 + rub, 0, 1)
            tarn = tarn * (1 - w)
            dark = c * np.array([.32, .27, .2], np.float32)
            c = mix(c, dark, tarn * .85); r = mix(r, .55, tarn * .8); m = mix(m, .8, tarn)
            if wear == 'gilt':
                b = ss(.55, .65, edge * wk * (.8 + brk) + .1)
                c = mix(c, np.array([.25, .08, .04], np.float32), b * .8); m = mix(m, 0., b * .8); r = mix(r, .7, b)
            else:
                ver = ss(.55, .9, cav + mid * .5) * min(1, A * .6) * R.get('verdigris', .6)
                c = mix(c, np.array([.08, .16, .12], np.float32), ver * .7); m = mix(m, 0., ver); r = mix(r, .8, ver)
            r = mix(r, .2, w * .7)

    # rust creeping out of hollows
    if R.get('rust'):
        q = g.mask('flake', ms, .71)
        w = ss(.55, .8, q * .6 + cav * .6 + mid * .5 + (R['rust'] * A - .4)) * min(1, R['rust'] * 2 * A)
        rc = sample(scan(MASK['rust']), g.W, ms, g.texel)[:, :3] * .6
        c = mix(c, rc, w); m = mix(m, .1, w); r = mix(r, .85, w)

    # scratches and scuffs
    if R.get('scr', 0) > 0:
        s1 = g.mask('scr', ms * .7, .21); s2 = g.mask('scr2', ms * .45, .63)
        gate = ss(-.1, .3, mid + .1)
        w = np.clip((s1 * 1.6 + s2 * 3) * gate * R['scr'] * A, 0, 1)
        if cls in ('metal', 'iron'): c = mix(c, np.minimum(c * 1.3 + .04, 1), w * .6); r = r + w * .15
        elif cls in ('wood', 'polish', 'raw', 'leather'): c = mix(c, c * 1.5 + .015, w * .5); r = r + w * .12
        elif wear == 'chip': c = mix(c, np.array([.3, .3, .3], np.float32), w * .5); m = mix(m, .8, w * .5)
        else: c = c + w[:, None] * .02; r = r + w * .25

    # smudges on anything glossy
    gl = 1 - ss(.25, .6, r)
    if gl.max() > .05:
        sm = g.zmask('smudge', ms * .9, .5); fp = g.mask('prints', ms * .5, .8)
        r = r + gl * (np.clip(sm, -1.5, 2.5) * .035 + fp * .12) * min(A, 1.3)

    # grime in hollows and about the feet
    gk = R['grime'] * A * (.6 if cls in ('glaze', 'gloss') else 1.)
    if gk > 0:
        gm = np.clip(g.zmask('grime', ms * 1.3, .9), -1.5, 3)
        foot = (1 - ss(0, .1 * D + .03 + mid * .08, g.P[:, 1] - g.floor)) * (1 - up) if g.floor is not None else 0
        w = np.clip((cav * 1.1 - .15 + gm * .06 + mid * .25) * gk + foot * .3 * gk * (.6 + mid), 0, 1)
        if cls in ('cloth', 'velvet', 'wool', 'fur', 'satin', 'paper'):
            c = mix(c, c * np.array([.55, .5, .42], np.float32), w * .7)
        else:
            dirt = np.array([.035, .028, .02], np.float32)
            c = mix(c, mix(c * .5, np.broadcast_to(dirt, c.shape), np.full(n, .5, np.float32)), w * .75)
            r = mix(r, .8, w * .5); m = m * (1 - w * .6)
        # streaks down upright faces of neglected things
        if A > 1.1 and cls not in ('cloth', 'velvet', 'wool', 'fur', 'paper'):
            st = np.clip(g.mask('drip', ms * 1.5, .3) * 3, 0, 1) * (1 - up) * (A - 1) * gk
            c = c * (1 - .3 * np.clip(st, 0, 1))[:, None]

    # dust settling on top
    dk = R['dust'] * A * g.dust
    if dk > 0:
        dm = np.clip(g.zmask('dust', ms, .4), -2, 3)
        w = np.clip(up * (.08 + big * .6 + dm * .08 + cav * .7 - rub) * dk, 0, 1) * .5
        c = mix(c, np.array([.2, .18, .15], np.float32), w * .5); r = mix(r, .9, w * .8); m = m * (1 - w * .7)
    o.update(c=c, r=r, m=m, N=N)
    return o


# ------------------------------------------------------------------ decals
def decal(g, o, d, sel):
    """Projects a picture or an effect onto the samples it covers."""
    if 'fn' in d:
        import fx
        return getattr(fx, d['fn'])(g, o, d, sel)
    O, U, V = (np.asarray(d[k], np.float32) for k in ('o', 'u', 'v'))
    Nn = nrm(np.cross(U, V)); q = g.P - O
    s = q @ U / (U @ U); t = q @ V / (V @ V); z = q @ Nn
    dep = d.get('depth', .02)
    hit = sel & (s >= 0) & (s <= 1) & (t >= 0) & (t <= 1) & (np.abs(z) <= dep) & ((g.G @ Nn) > d.get('facing', .3))
    if not hit.any(): return o
    T = picture(d['img'], d.get('k', 2))
    lod = int(np.clip(np.floor(np.log2(max(g.texel / np.linalg.norm(U) * T['mips'][0].shape[1], 1e-6)) + .3), 0, 8))
    a = pic_at(T, np.c_[s[hit], t[hit]], lod)
    w = a[:, 8] * d.get('k_', d.get('alpha', 1.))
    if d.get('worn'):
        sub = g.sub(hit); w = w * ss(-.5, .2, sub.noise(30 / max(g.dim, .2), 4, 9) + .6 - d['worn'] - sub.edge * 2)
    mode = d.get('mode', 'over'); c = a[:, :3]
    if d.get('c') is not None: c = c * 0 + hx(d['c'])
    if mode == 'mul': c = o['c'][hit] * c
    elif mode == 'stain': c = o['c'][hit] * (1 - w[:, None] * (1 - c)); w = np.ones_like(w)
    o['c'][hit] = mix(o['c'][hit], c, w)
    if mode == 'over':
        o['r'][hit] = mix(o['r'][hit], a[:, 5] if 'rough' not in d else d['rough'], w)
        o['m'][hit] = mix(o['m'][hit], a[:, 6] if 'metal' not in d else d['metal'], w)
    if d.get('bump', 0):
        Tn, Bn = nrm(U), nrm(V)
        o['N'][hit] = nrm(o['N'][hit] + (Tn * a[:, 3:4] + Bn * a[:, 4:5]) * d['bump'] * w[:, None])
    return o
