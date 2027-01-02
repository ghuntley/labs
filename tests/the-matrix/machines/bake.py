"""Bakes a Kit into game assets: packs UV charts, projects each part's sculpt onto its game mesh,
measures occlusion and curvature, paints the surfaces and writes a GLB with its maps.

Needs a C compiler for baker.c, numpy, Pillow and meshoptimizer (npm i --prefix /tmp/gt meshoptimizer).
"""
import ctypes, os, sys, json, struct, subprocess, time, math, tempfile, hashlib
import numpy as np
from kit import Mesh, merge, norm, clean, vnormals

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-matrix'))
OUT = os.path.join(GAME, 'assets/machines')
WORK = os.environ.get('MX_WORK', '/tmp/machines')
F = np.float32
_lib = None
T0 = time.time()


def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def lib():
    global _lib
    if _lib: return _lib
    src = os.path.join(HERE, 'baker.c'); h = hashlib.md5(open(src, 'rb').read()).hexdigest()[:10]
    os.makedirs(WORK, exist_ok=True); so = os.path.join(WORK, f'baker-{h}.so')
    if not os.path.exists(so):
        cc = os.environ.get('CC', 'gcc')
        if subprocess.call([cc, '-O3', '-shared', '-fPIC', '-fopenmp', '-o', so, src, '-lm']):
            subprocess.check_call([cc, '-O3', '-shared', '-fPIC', '-o', so, src, '-lm'])
    _lib = ctypes.CDLL(so); _lib.scene_new.restype = ctypes.c_void_p
    for f in ('scene_free', 'project', 'cast', 'occlude', 'curvature', 'visible'): getattr(_lib, f).argtypes = None
    return _lib


def _c(a):
    if a is None: return None
    if isinstance(a, np.ndarray): return a.ctypes.data_as(ctypes.c_void_p)
    if isinstance(a, ctypes.c_void_p): return a
    if isinstance(a, float): return ctypes.c_float(a)
    return ctypes.c_int(a)


def call(fn, *args):
    keep = list(args); getattr(lib(), fn)(*[_c(a) for a in keep])


def f32(a): return np.ascontiguousarray(a, F)
def i32(a): return np.ascontiguousarray(a, np.int32)


class Scene:
    def __init__(self, v, f, grp=None):
        self.v, self.f = f32(v), i32(f); self.g = i32(grp) if grp is not None else None
        self.h = ctypes.c_void_p(lib().scene_new(len(self.v), _c(self.v), len(self.f), _c(self.f), _c(self.g)))

    def __del__(self):
        try: lib().scene_free(self.h)
        except Exception: pass

    def project(self, P, N, grp, reach):
        n = len(P); t = np.zeros(n, np.int32); b = np.zeros((n, 3), F); h = np.zeros(n, F)
        reach = np.broadcast_to(f32(reach), (n, 2))
        call('project', self.h, n, f32(P), f32(N), None if grp is None else i32(grp), f32(reach), t, b, h); return t, b, h

    def cast(self, O, D, tmax=1e9):
        n = len(O); t = np.zeros(n, np.int32); b = np.zeros((n, 3), F); d = np.zeros(n, F)
        call('cast', self.h, n, f32(O), f32(D), float(tmax), t, b, d); return t, b, d

    def occlude(self, P, N, radii, rays=32, bias=0.002, falloff=True, seed=1):
        out = np.zeros((len(P), len(radii)), F)
        call('occlude', self.h, len(P), f32(P), f32(N), rays, len(radii), f32(radii), float(bias), int(falloff), seed, out); return out

    def curvature(self, P, N, grp, radius, rays=12, seed=1):
        out = np.zeros(len(P), F); call('curvature', self.h, len(P), f32(P), f32(N), None if grp is None else i32(grp), rays, float(radius), seed, out); return out

    def visible(self, P, N, dist, rays=16, bias=0.002):
        out = np.zeros(len(P), F); call('visible', self.h, len(P), f32(P), f32(N), rays, float(dist), float(bias), out); return out


def fbm(P, size, oct=3, gain=0.5, seed=0, mode=0):
    s = (size,) * 3 if np.ndim(size) == 0 else size
    out = np.zeros(len(P), F); call('fbm', len(P), f32(P), float(s[0]), float(s[1]), float(s[2]), oct, float(gain), int(seed), mode, out); return out


def cells(P, size, seed=0):
    a, b, c = (np.zeros(len(P), F) for _ in range(3)); call('cells', len(P), f32(P), float(size), int(seed), a, b, c); return a, b, c


def raster(W, H, uv):
    t = np.zeros(W * H, np.int32); b = np.zeros((W * H, 3), F); call('raster', W, H, len(uv), f32(uv * [W, H]), t, b); return t, b


def dilate(img, mask, n=8):
    img = f32(img).copy(); m = np.ascontiguousarray(mask, np.uint8).copy(); H, W = m.shape
    call('dilate', W, H, img.shape[2] if img.ndim == 3 else 1, img, m, n); return img, m


def denoise(img, P, N, mask, R=3, tol=0.05):
    img = f32(img); out = np.zeros_like(img); H, W = mask.shape
    call('denoise', W, H, img.shape[2] if img.ndim == 3 else 1, img, f32(P), f32(N), np.ascontiguousarray(mask, np.uint8), R, float(tol), out); return out


def gather(attr, f, t, b):
    """Interpolate a per-vertex attribute at hits."""
    a = attr[f[t]]
    return np.einsum('nk,nkc->nc', b, a) if a.ndim == 3 else (a * b).sum(1)


# ------------------------------------------------------------------ packing
def pack(sizes, pad):
    """Skyline packer. sizes (n, 2) in final units. Returns positions, rotation flags and the side used."""
    n = len(sizes); S = np.asarray(sizes, float) + pad
    rot = S[:, 1] > S[:, 0]; S = np.where(rot[:, None], S[:, ::-1], S)
    order = np.argsort(-S[:, 1] * 1000 - S[:, 0] * 1e-3, kind='stable')
    total = (S[:, 0] * S[:, 1]).sum()

    def attempt(W):
        # skyline as list of [x, y, w]
        sky = [[0.0, 0.0, W]]; pos = np.zeros((n, 2)); top = 0
        for i in order:
            w, h = S[i]; best = None
            for j in range(len(sky)):
                x = sky[j][0]
                if x + w > W + 1e-9: break
                y = 0; k = j; rem = w
                while rem > 1e-9 and k < len(sky): y = max(y, sky[k][1]); rem -= sky[k][2]; k += 1
                if best is None or y + h < best[0] - 1e-9: best = (y + h, x, y, j)
            _, x, y, j = best; pos[i] = (x, y); top = max(top, y + h)
            new = [[x, y + h, w]]; end = x + w; k = j
            while k < len(sky) and sky[k][0] + sky[k][2] <= end + 1e-9: k += 1
            if k < len(sky): sky[k] = [end, sky[k][1], sky[k][0] + sky[k][2] - end]
            sky[j:k] = new
            # merge equal neighbours
            for q in (j, j - 1):
                if 0 <= q < len(sky) - 1 and abs(sky[q][1] - sky[q + 1][1]) < 1e-9: sky[q][2] += sky[q + 1][2]; del sky[q + 1]
        return pos, top
    W = max(math.sqrt(total) * 1.05, S[:, 0].max())
    for _ in range(12):
        pos, top = attempt(W)
        if top <= W: break
        W *= max(1.01, math.sqrt(top / W))
    return pos + pad / 2, rot, max(W, top)


# ------------------------------------------------------------------ assembly
class Soup:
    """Concatenated meshes with per-triangle attributes."""

    def __init__(self): self.v, self.n, self.uv, self.f, self.attr = [], [], [], [], {}; self.nv = 0

    def add(self, m, **attr):
        self.v.append(m.v); self.n.append(m.n); self.uv.append(m.uv); self.f.append(m.f + self.nv); self.nv += len(m.v)
        for k, a in attr.items(): self.attr.setdefault(k, []).append(np.full(len(m.f), a) if np.ndim(a) == 0 else np.asarray(a))

    def done(self):
        if not self.v: self.v = np.zeros((0, 3)); self.n = self.v; self.uv = np.zeros((0, 2)); self.f = np.zeros((0, 3), np.int64); return self
        self.v, self.n, self.uv, self.f = np.vstack(self.v), np.vstack(self.n), np.vstack(self.uv), np.vstack(self.f)
        self.attr = {k: np.concatenate(a) for k, a in self.attr.items()}; return self


def split_long(m, aspect=6.0):
    """Cut very long charts (cables, rims) into pieces that pack well."""
    if not len(m.f): return m
    uv, ch, f, v, n = m.uv.copy(), m.ch.copy(), m.f.copy(), m.v, m.n; nch = m.nch
    extra_v, extra_n, extra_uv, extra_ch = [v], [n], [uv], [ch]; nv = len(v)
    fch = ch[f[:, 0]]
    for c in np.unique(fch):
        sel = ch == c; lo, hi = uv[sel].min(0), uv[sel].max(0); ext = hi - lo; ax = int(ext[1] > ext[0]); L, Wd = ext[ax], max(ext[1 - ax], 1e-6)
        if L / Wd <= aspect: continue
        k = int(min(16, math.ceil(L / (Wd * aspect * 0.7))))
        fi = np.nonzero(fch == c)[0]; cen = uv[f[fi]][:, :, ax].mean(1); piece = np.clip(((cen - lo[ax]) / L * k).astype(int), 0, k - 1)
        for p in range(1, k):
            ff = fi[piece == p]
            if not len(ff): continue
            used, inv = np.unique(f[ff], return_inverse=True)
            extra_v.append(v[used]); extra_n.append(n[used]); extra_uv.append(uv[used]); extra_ch.append(np.full(len(used), nch))
            f[ff] = inv.reshape(-1, 3) + nv; nv += len(used); nch += 1
    if nch == m.nch: return m
    return clean(Mesh(np.vstack(extra_v), np.vstack(extra_n), np.vstack(extra_uv), f, np.concatenate(extra_ch), nch))


class Baked:
    pass


def layout(k, size, cull=True, vis_dist=None, min_px=3.0, pad=6):
    """Assign every surface chart a place in the atlas. Mutates part UVs to 0..1."""
    parts = [p for p in k.parts if p.kind == 'surf' and p.lo is not None]
    for p in parts: p.lo = split_long(p.lo)
    # isolation cells: prototypes and separately baked groups sit far apart
    cells_ = {}
    allv = np.vstack([p.lo.v for p in parts]); span = float(np.ptp(allv, 0).max()) * 3 + 10
    def cell(p):
        key = p.iso or k.groups.get(p.group, {}).get('iso')
        if key is None: return np.zeros(3)
        if key not in cells_: cells_[key] = np.array([span * (len(cells_) + 1), 0, 0])
        return cells_[key]
    k.cell = cell
    occ = occluders(k, 'lo')
    sc = Scene(occ.v, occ.f); dist = vis_dist or span
    charts = []  # (part, chart, lo, ext, weight)
    dropped = 0
    for p in parts:
        m = p.lo; t = m.v[m.f]; cen = t.mean(1) + cell(p); fn = norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
        vis = sc.visible(cen, fn, dist, 12, k.unit * 0.15)
        fch = m.ch[m.f[:, 0]]
        keep = np.ones(len(m.f), bool)
        for c in np.unique(fch):
            s = fch == c; a = area[s].sum() + 1e-12; v = (vis[s] * area[s]).sum() / a; vmax = vis[s].max()
            if cull and vmax == 0 and not p.iso and not k.groups.get(p.group, {}).get('nocull'):
                keep[s] = False; dropped += s.sum(); continue
            w = p.dens * (1.0 if v > 0.25 else 0.75 if v > 0.08 else 0.45)
            u = m.uv[m.ch == c]; charts.append((p, c, u.min(0), np.maximum(np.ptp(u, 0), 1e-5), w))
        if not keep.all(): p.lo = clean(Mesh(m.v, m.n, m.uv, m.f[keep], m.ch, m.nch))
    log(f'{len(charts)} charts, {dropped} buried triangles dropped')
    ext = np.array([c[3] * c[4] for c in charts])
    # solve for texels per metre
    scale = math.sqrt(size * size * 0.8 / (ext[:, 0] * ext[:, 1]).sum())
    for _ in range(4):
        px = np.maximum(ext * scale, min_px); pos, rot, side = pack(px, pad)
        if abs(side - size) / size < 0.01: break
        scale *= size / side
    fit = size / side
    for (p, c, lo, e, w), q, r, s in zip(charts, pos, rot, px):
        sel = p.lo.ch == c; u = (p.lo.uv[sel] - lo) / e
        if r: u = u[:, ::-1]
        p.lo.uv[sel] = (q + u * s) * fit / size
    log(f'atlas {size}px, {1000 / (scale * fit):.1f} mm per texel')
    return scale * fit


def occluders(k, which='lo', extra=()):
    """Everything that blocks light, in bake space."""
    s = Soup(); protos = {}
    for p in k.parts:
        m = getattr(p, which) or p.lo
        if m is None: continue
        if p.group.startswith('@'): protos.setdefault(p.group[1:], []).append(m)
        s.add(Mesh(m.v + k.cell(p), m.n, m.uv, m.f))
    for i in k.insts:
        if i.get('noocc'): continue
        key = k.groups.get(i['group'], {}).get('iso'); off = k.cell(type('P', (), {'iso': key, 'group': i['group']}))
        for m in protos.get(i['proto'], []): g = m.xf(i['m']); s.add(Mesh(g.v + off, g.n, g.uv, g.f))
    for m in extra: s.add(m)
    return s.done()


def tangent_frames(v, n, uv, f):
    """Per-triangle dP/du and dP/dv."""
    t = v[f]; q = uv[f]; e1, e2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; t1, t2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    det = t1[:, 0] * t2[:, 1] - t2[:, 0] * t1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    return (e1 * t2[:, 1:] - e2 * t1[:, 1:]) / det, (e2 * t1[:, :1] - e1 * t2[:, :1]) / det


def to_tangent(n2, N, du, dv):
    """Object-space normals into the tangent frame three.js derives for unflipped (glTF) UVs with
    normalScale (1, -1): +x along u, +y against v."""
    t = norm(du - N * (du * N).sum(1)[:, None]); b = np.cross(N, t)
    b *= np.where((b * dv).sum(1) < 0, -1.0, 1.0)[:, None]
    return np.stack([(n2 * t).sum(1), -(n2 * b).sum(1), (n2 * N).sum(1)], 1)


def bake(k, mats, size=2048, ao=(0.5, 0.08), curv=None, rays=32, shade=None, **kw):
    """Lay out and bake the kit. mats: name -> material dict (see surf.py). Returns a Baked."""
    import surf
    B = Baked(); B.size = size; B.k = k
    B.texel = 1 / layout(k, size, **kw)
    names = list(mats); mid = {n: i for i, n in enumerate(names)}
    lo, hi = Soup(), Soup(); parts = []
    for p in k.parts:
        if p.kind != 'surf': continue
        off = k.cell(p); pi = len(parts); parts.append(p)
        if p.lo is not None and len(p.lo.f): lo.add(Mesh(p.lo.v + off, p.lo.n, p.lo.uv, p.lo.f), part=pi)
        if p.hi is not None: hi.add(Mesh(p.hi.v + off, p.hi.n, p.hi.uv, p.hi.f), part=pi)
    lo.done(); hi.done()
    log(f'game mesh {len(lo.f)} tris, sculpt {len(hi.f)} tris')
    tid, bary = raster(size, size, lo.uv[lo.f])
    on = np.nonzero(tid >= 0)[0]; t = tid[on]; b = bary[on]
    P = gather(lo.v, lo.f, t, b); N = norm(gather(lo.n, lo.f, t, b)); part = lo.attr['part'][t]
    grp = np.array([p.bake for p in parts]); reach = np.array([p.reach or (k.unit * 2.5, k.unit * 2.5) for p in parts])
    hs = Scene(hi.v, hi.f, grp[hi.attr['part']])
    ht, hb, hgt = hs.project(P, N, grp[part], reach[part])
    ok = ht >= 0; log(f'projected {ok.mean():.1%} of {len(on)} texels')
    HN = N.copy(); HP = P.copy(); hpart = part.copy()
    HN[ok] = norm(gather(hi.n, hi.f, ht[ok], hb[ok])); HP[ok] = gather(hi.v, hi.f, ht[ok], hb[ok]); hpart[ok] = hi.attr['part'][ht[ok]]
    # reject wild projections
    bad = (HN * N).sum(1) < 0.15; HN[bad] = N[bad]; HP[bad] = P[bad]; hgt[bad] = 0
    cr = curv or k.unit * 2.5
    C = hs.curvature(HP, HN, grp[part], cr, 12)
    C2 = hs.curvature(HP, HN, grp[part], cr * 3.5, 8, 7)
    log('curvature')
    occ = occluders(k, 'hi'); os_ = Scene(occ.v, occ.f)
    # occlusion at half rate on a subset, then filled and filtered
    sub = np.arange(len(on))
    if size >= 2048: sub = np.nonzero(((on % size) + (on // size)) % 2 == 0)[0]
    O = os_.occlude(HP[sub] + N[sub] * B.texel * 0.5, norm(HN[sub] + N[sub] * 0.5), ao, rays, B.texel * 1.5)
    log('occlusion')
    def img(a, idx=on):
        a = np.asarray(a, F); a = a[:, None] if a.ndim == 1 else a
        o = np.zeros((size * size, a.shape[1]), F); o[idx] = a; return o.reshape(size, size, -1)
    mask = np.zeros(size * size, bool); mask[on] = True; mask = mask.reshape(size, size)
    m2 = np.zeros(size * size, bool); m2[on[sub]] = True
    Pi, Ni = img(P), img(N)
    Oi, _ = dilate(img(O, on[sub]), m2.reshape(size, size), 2)
    Oi = denoise(Oi, Pi, Ni, mask, 3, B.texel * 6)
    Ci = denoise(img(np.c_[C, C2]), Pi, Ni, mask, 1, B.texel * 3)
    O = Oi.reshape(-1, len(ao))[on]; C = Ci.reshape(-1, 2)[on]
    du, dv = tangent_frames(lo.v, lo.n, lo.uv, lo.f)
    offs = np.array([k.cell(p) for p in parts])
    G = dict(P=f32(HP - offs[part]), N=f32(HN), LN=f32(N), mat=np.array([mid[p.mat] for p in parts])[hpart], seed=f32([p.seed for p in parts])[hpart],
             ao=O[:, 0], cav=O[:, 1], curv=C[:, 0], curv2=C[:, 1], h=f32(hgt), texel=B.texel, unit=k.unit, names=names, mats=mats,
             tag=np.array([p.tag for p in parts], object)[hpart], group=np.array([p.group for p in parts], object)[hpart])
    R = (shade or surf.shade)(G); log('shaded')
    # micro relief on top of the sculpted normal
    n2 = HN.copy()
    if R.get('bump') is not None: n2 = perturb(size, on, P, N, HN, R['bump'], B.texel)
    tn = to_tangent(n2, N, du[t], dv[t])
    B.G, B.R, B.on, B.mask, B.lo, B.parts, B.tn, B.HN = G, R, on, mask, lo, parts, tn, n2
    def full(a, fill):
        im, m = dilate(img(a), mask, 12); im[m == 0] = fill; return im
    B.col = full(surf.srgb(R['col']), (0.2, 0.2, 0.2))
    B.orm = full(np.c_[R['ao'], R['rough'], R['metal']], (1, 0.5, 0.5))
    cv = np.clip(0.5 + R.get('curv', C[:, 0]) * 0.5, 0, 1)
    B.nrm = full(np.c_[tn[:, 0] * 0.5 + 0.5, tn[:, 1] * 0.5 + 0.5, cv], (0.5, 0.5, 0.5))
    B.aux = {kk: full(v, 0) for kk, v in R.get('extra', {}).items()}
    return B


def perturb(size, on, P, N, HN, H, texel):
    idx = np.full(size * size, -1, np.int64); idx[on] = np.arange(len(on)); y, x = on // size, on % size; acc = []
    me = np.arange(len(on))
    for dx, dy in ((1, 0), (0, 1)):
        nb = []
        for s in (1, -1):
            xx, yy = np.clip(x + dx * s, 0, size - 1), np.clip(y + dy * s, 0, size - 1); j = idx[yy * size + xx]; jj = np.maximum(j, 0)
            good = (j >= 0) & (np.linalg.norm(P[jj] - P, axis=1) < texel * 4) & ((N[jj] * N).sum(1) > 0.9); nb.append(np.where(good, jj, me))
        acc.append((P[nb[0]] - P[nb[1]], H[nb[0]] - H[nb[1]]))
    (d1, h1), (d2, h2) = acc
    a11, a12, a22 = (d1 * d1).sum(1), (d1 * d2).sum(1), (d2 * d2).sum(1); det = a11 * a22 - a12 * a12; ok = det > 1e-16; det = np.where(ok, det, 1)
    s1 = np.where(ok, (a22 * h1 - a12 * h2) / det, 0); s2 = np.where(ok, (a11 * h2 - a12 * h1) / det, 0)
    g = d1 * s1[:, None] + d2 * s2[:, None]; g -= HN * (g * HN).sum(1)[:, None]
    gl = np.linalg.norm(g, axis=1); g *= (np.minimum(gl, 1.2) / np.maximum(gl, 1e-9))[:, None]
    return norm(HN - g)


# ------------------------------------------------------------------ output
def save(path, a, q=88, size=None, lossless=False):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    try: import PIL  # noqa
    except ImportError:
        # Blender's Python has no Pillow; hand the pixels to one that does.
        os.makedirs(WORK, exist_ok=True); tmp = os.path.join(WORK, 'save.npy'); np.save(tmp, a)
        subprocess.check_call([os.environ.get('PYTHON', 'python3'), '-c', f'import sys; sys.path.insert(0, {HERE!r}); import numpy, bake; bake.save({path!r}, numpy.load({tmp!r}) / 255, {q}, {size}, {lossless})'])
        return
    from PIL import Image
    if a.ndim == 3 and a.shape[2] == 1: a = a[..., 0]
    im = Image.fromarray(a)
    if size and size != im.width: im = im.resize((size, size * im.height // im.width), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.png'): im.save(path)
    elif lossless: im.save(path, lossless=True, quality=100, method=4)
    else: im.save(path, quality=q, method=6)
    log(f'wrote {os.path.relpath(path, GAME) if path.startswith(GAME) else path} {os.path.getsize(path) // 1024} KiB')


def save_maps(B, name, col=None, orm=None, nrm=None, q=(86, 84, 90)):
    save(f'{OUT}/{name}_c.webp', B.col, q[0], col); save(f'{OUT}/{name}_o.webp', B.orm, q[1], orm); save(f'{OUT}/{name}_n.webp', B.nrm, q[2], nrm)


KIND = {'surf': 0, 'lens': 1, 'glow': 2, 'glowmap': 3}


class Out:
    """Collects meshes for one GLB."""

    def __init__(self, meta=None): self.meshes = []; self.meta = meta or {}

    def add(self, name, v, n, uv, f, aux=None, **extras):
        v, n, uv, f = f32(v), f32(n), f32(uv), np.asarray(f, np.uint32).reshape(-1, 3)
        aux = np.zeros((len(v), 4), np.uint8) if aux is None else np.asarray(aux, np.uint8)
        # weld
        key = np.c_[np.round(v * 20000), np.round(n * 120), np.round(uv * 30000), aux].astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        f = inv.ravel()[f].astype(np.uint32); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        self.meshes.append(dict(name=name, v=v[first], n=n[first], uv=uv[first], aux=aux[first], f=f, extras=extras))
        return self.meshes[-1]

    def write(self, path, **opts):
        d = tempfile.mkdtemp(dir=WORK if os.path.isdir(WORK) else None); man = dict(meta=self.meta, meshes=[], opts=opts)
        for i, m in enumerate(self.meshes):
            e = dict(name=m['name'], nv=len(m['v']), ni=m['f'].size, extras=m['extras'])
            for kk in ('v', 'n', 'uv', 'aux', 'f'): m[kk].tofile(f'{d}/{i}.{kk}')
            man['meshes'].append(e)
        json.dump(man, open(f'{d}/man.json', 'w'))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        subprocess.check_call(['node', os.path.join(HERE, 'pack.mjs'), d, path])


def aux_of(p, n):
    if p.kind == 'surf': return np.zeros((n, 4), np.uint8) if p.aux is None else np.tile(np.array(p.aux, np.uint8), (n, 1))
    ch, seed, gain = p.aux
    return np.tile(np.array([KIND[p.kind] * 16 + ch, int(seed * 255), int(np.clip(gain, 0, 2) * 127), 0], np.uint8), (n, 1))


def uv_of(p, m):
    if p.kind == 'lens': return m.uv * 0.5 + 0.5
    if p.kind == 'glow':
        lo = m.uv.min(0); return (m.uv - lo) / np.maximum(np.ptp(m.uv, 0), 1e-6)
    return m.uv


def group_mesh(k, group, keep=None, expand=True):
    """All parts and placed prototypes of a group as arrays. keep(part, mesh) filters."""
    V, N, U, X, Fc = [], [], [], [], []; nv = 0
    def put(p, m):
        nonlocal nv
        if keep and not keep(p, m): return
        V.append(m.v); N.append(m.n); U.append(uv_of(p, m)); X.append(aux_of(p, len(m.v))); Fc.append(m.f + nv); nv += len(m.v)
    protos = {}
    for p in k.parts:
        if p.lo is None or not len(p.lo.f): continue
        if p.group == group: put(p, p.lo)
        elif p.group.startswith('@'): protos.setdefault(p.group[1:], []).append(p)
    if expand:
        for i in k.insts:
            if i['group'] != group: continue
            for p in protos.get(i['proto'], []):
                old = p.lod, p.aux; p.lod = max(p.lod, i['lod'])
                if p.aux and p.kind != 'surf' and 'seed' in i: p.aux = (i.get('ch', p.aux[0]), i['seed'], i.get('gain', p.aux[2]))
                put(p, p.lo.xf(i['m'])); p.lod, p.aux = old
    if not V: return None
    return np.vstack(V), np.vstack(N), np.vstack(U), np.vstack(Fc), np.vstack(X)


def psize(m): return float(np.linalg.norm(np.ptp(m.v, 0)))
