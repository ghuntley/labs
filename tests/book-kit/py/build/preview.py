"""Built-in preview lighting for build scenes, used when the light module's baker is not at hand.

    python -m build.preview <scene dir> [--quality draft]      # relights a saved scene
    python -m build.preview <scene dir> --view out/            # quick path-traced stills

Writes scene.bin with a directional lightmap, per-vertex light on props and trim, and a reflection probe,
in the `bake` layout the render module reads.
"""
import os, sys, json, math, time, argparse, functools
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
import kitgeo, kitpack
from . import trace, uvmap, surfaces, geo
from .common import load_img, srgb2lin, lin2srgb, save_img, r3, lin, lightc, jclean
from .geo import norm, A

LUMW = np.array([0.2126, 0.7152, 0.0722])
QUALITY = dict(preview=(10, 32, 8), draft=(16, 64, 16), final=(24, 160, 40))
SKIES = {  # zenith, horizon, ground radiance
    'clear': ((0.25, 0.45, 1.0), (0.8, 0.9, 1.1), (0.25, 0.22, 0.18)), 'hazy': ((0.6, 0.7, 0.9), (1.1, 1.1, 1.1), (0.3, 0.28, 0.25)),
    'overcast': ((1.2, 1.25, 1.3), (0.8, 0.82, 0.85), (0.2, 0.2, 0.2)), 'golden': ((0.3, 0.4, 0.7), (1.3, 0.9, 0.6), (0.25, 0.18, 0.12)),
    'dusk': ((0.12, 0.16, 0.35), (0.7, 0.4, 0.3), (0.08, 0.07, 0.07)), 'dawn': ((0.3, 0.4, 0.7), (1.1, 0.8, 0.7), (0.2, 0.17, 0.15)),
    'night': ((0.01, 0.015, 0.03), (0.03, 0.035, 0.05), (0.01, 0.01, 0.01)), 'moonlit': ((0.03, 0.05, 0.1), (0.06, 0.08, 0.12), (0.02, 0.02, 0.03)),
}


def log(*a): print('[preview]', *a, flush=True)
def enc(x): return np.clip(np.log2(1 + np.maximum(x, 0) * 256) / 14, 0, 1)


def sky_image(sky, w=256, h=128):
    if not sky: return None
    if isinstance(sky, str): sky = dict(preset=sky)
    k = sky.get('intensity', 1.0)
    if sky.get('hdri'):
        from . import sources
        f = sky['hdri']; f = sources.ph_hdri(f.split(':', 1)[1]) if f.startswith('polyhaven:') else f
        img = cv2.resize(cv2.imread(f, cv2.IMREAD_UNCHANGED)[..., ::-1], (w, h), interpolation=cv2.INTER_AREA)
        img = np.roll(img, int(sky.get('rotation', 0) / math.tau * w), 1)
        return np.minimum(img, sky.get('clamp', 20)) * k * np.float32(sky.get('tint', (1, 1, 1)))
    z, hz, g = (np.array(sky.get(n, d), np.float32) for n, d in zip(('zenith', 'horizon', 'ground'), SKIES.get(sky.get('preset'), SKIES['clear'])))
    y = np.cos((np.arange(h) + 0.5) / h * math.pi)[:, None]
    up = hz + (z - hz) * np.clip(y, 0, 1) ** 0.5; dn = hz + (g - hz) * np.clip(-y * 6, 0, 1)
    col = np.where(y > 0, up, dn)
    return np.repeat(col[:, None], w, 1).astype(np.float32) * k


def compile_light(L):
    t = L.get('type', 'point'); c = np.array(lightc(L['temp']) if 'temp' in L else L.get('color', (1, 1, 1)), float) * L.get('intensity', 5)
    p = A(L['pos']); d = norm(L['dir']) if 'dir' in L else norm(A(L['target']) - p) if 'target' in L else A((0, -1, 0))
    rad = L.get('radius', 0.05); fl = 0 if L.get('shadow', True) else 1; near = L.get('near', 0.1)
    rng = L.get('range') or 20
    u = v = np.zeros(3); co = ci = soft = 0.0; ty = 0
    if t == 'spot':
        ty = 1; a = L.get('angle', 0.6); co = math.cos(a); ci = math.cos(a * (1 - L.get('penumbra', 0.5)))
    elif t in ('rect', 'area'):
        ty = 2; w, h = L.get('size', (1, 1)); up = A(L.get('up', (0, 1, 0) if abs(d[1]) < 0.9 else (0, 0, -1)))
        r = norm(np.cross(up, d)); up = np.cross(d, r); u, v = r * w / 2, up * h / 2; rad = 0
        if L.get('twoSided'): fl |= 2
    elif t == 'tube':
        ty = 3; b = A(L['to']) if 'to' in L else p + A(L.get('axis', (1, 0, 0))) * L.get('length', 1) / 2
        a = p if 'to' in L else p - (b - p); p = (a + b) / 2; u = (b - a) / 2
        if 'dir' in L: soft = 0.8
    return [ty, *p, *c, rng, *d, rad, *u, co, *v, ci, fl, soft, near, L.get('soft', 0.0 if t in ('rect', 'area') else 0.25)]


@functools.lru_cache(256)
def _small(path, S=128):
    from PIL import Image
    im = Image.open(path); a = load_img(path, 'RGBA', S)
    return np.dstack([srgb2lin(a[..., :3]), a[..., 3]]).astype(np.float32)


class World:
    def __init__(s, folder):
        s.dir = folder; s.P, s.N, s.UV, s.I, s.M = [], [], [], [], []; s.mats, s.texs, s.mk, s.tk = [], [], {}, {}; s.off = 0

    def tex(s, key, make):
        if key not in s.tk: s.tk[key] = len(s.texs); s.texs.append(make())
        return s.tk[key]

    def mat(s, mid, p, base, vis=False, tint=None):
        """-> (index or -1, uv scale)."""
        kind = p.get('kind', 'opaque')
        if mid == 'glass' or kind in ('glass', 'decal', 'unlit', 'backdrop', 'additive') or mid.startswith('glass'): return -1, 1.0
        key = (mid, json.dumps(p, sort_keys=True), base, vis, str(tint))
        if key in s.mk: return s.mk[key]
        tint = np.array(tint or (1, 1, 1), float); flags = 0; op = 1.0; em = np.zeros(3); etex = 0; t = -1; k = 1.0; metal = 0.0
        if mid not in ('prop', 'standard', 'emissive', 'unlit'):
            e = surfaces.info(mid); k = 1 / e['sizeM']
            def mk():
                m = surfaces.maps(mid, 128); return np.dstack([m['albedo'], m.get('alpha', np.ones(m['albedo'].shape[:2]))]).astype(np.float32)
            t = s.tex('s:' + mid, mk); alb = np.array(p.get('tint', (1, 1, 1))) * tint
            if 'recolor' in p: alb = alb * np.array(p['recolor']) / np.maximum(e['avg'], 0.02)
            metal = e['metal']
            if e.get('cut'): op = 0.98; flags |= trace.M_TWO
            if p.get('side') == 'double': flags |= trace.M_TWO
            if p.get('scatter'): op = 1 - 0.4 * min(1, p['scatter'])
            if p.get('sheer'): op = 0.25
        else:
            alb = np.array(p.get('color', (1, 1, 1))) * tint; metal = 0.0 if p.get('custom') else p.get('metalness', 0) * (0.5 if p.get('ormMap') else 1)
            if p.get('map'): t = s.tex(os.path.normpath(os.path.join(base, p['map'])), lambda: _small(os.path.normpath(os.path.join(base, p['map']))))
            if kind in ('cutout', 'foliage') or p.get('alphaTest'): op = 0.98; flags |= trace.M_TWO
            if p.get('doubleSide'): flags |= trace.M_TWO
            if p.get('emissive'):
                em = np.array(p['emissive']) * p.get('emissiveIntensity', 1)
                if kind == 'emissive': alb = np.zeros(3); etex = 1 if t >= 0 else 0
                elif p.get('emissiveMap'):
                    # emission shares the atlas with albedo: approximate with the mean of the emission map
                    em = em * _small(os.path.normpath(os.path.join(base, p['emissiveMap'])))[..., :3].mean((0, 1)) * 4 if p['emissiveMap'] != p.get('map') else em
                    etex = 1 if p['emissiveMap'] == p.get('map') else 0
                if p.get('glaze'): em = em * p['glaze']
                if vis or p.get('emit') is False: flags |= trace.M_VISONLY
            if p.get('cast') is False: flags |= trace.M_NOSHADOW
            if p.get('transmission') and p.get('custom'): op = 1 - 0.6 * min(1, p['transmission'])
            if p.get('sheer'): op = 0.25
        s.mats.append(trace.bmat(np.minimum(alb, 4), t, em, flags, op, 0.5, metal, etex)); s.mk[key] = (len(s.mats) - 1, k)
        return s.mk[key]

    def add(s, m, base, I=None, **k):
        mp = [s.mat(mid, p, base, **k) for mid, p in m.materials]
        idx = np.array([a for a, _ in mp]); sc = np.array([b for _, b in mp])
        tm = m.tri_mat(); uv = (m.uv if m.uv is not None else np.zeros((len(m), 2))).astype(np.float32).copy()
        vs = np.ones(len(m), np.float32); vs[m.idx.ravel()] = np.repeat(sc[tm], 3); uv *= vs[:, None]
        keep = idx[tm] >= 0
        s.P.append(m.pos); s.N.append(m.nrm); s.UV.append(uv); s.I.append(m.idx[keep] + s.off); s.M.append(idx[tm[keep]]); s.off += len(m)

    def raw(s, P, I):
        s.mats.append(trace.bmat((0.2, 0.2, 0.2), flags=trace.M_TWO)); s.P.append(P); s.N.append(np.tile([0, 1, 0.], (len(P), 1))); s.UV.append(np.zeros((len(P), 2)))
        s.I.append(np.asarray(I) + s.off); s.M.append(np.full(len(I), len(s.mats) - 1)); s.off += len(P)

    def done(s):
        s.aP, s.aN, s.aUV, s.aI, s.aM = (np.concatenate(a) for a in (s.P, s.N, s.UV, s.I, s.M)); s.amat = np.array(s.mats, np.float32); return s

    def emitters(s, cell=1.0, maxn=120):
        em = s.amat[:, 4:7]; fl = s.amat[:, 7].astype(int); on = (em.max(1) > 0) & ((fl & trace.M_VISONLY) == 0)
        if not on.any(): return []
        sel = np.nonzero(on[s.aM])[0]; T = s.aI[sel]; a, b, c = (s.aP[T[:, i]].astype(float) for i in range(3))
        cr = np.cross(b - a, c - a); ar = np.linalg.norm(cr, axis=1) / 2; fn = cr / np.maximum(ar * 2, 1e-12)[:, None]; cen = (a + b + c) / 3
        rad = em[s.aM[sel]].astype(float)
        for j in np.unique(s.aM[sel]):
            t = int(s.amat[j, 3])
            if t >= 0 and s.amat[j, 11] > 0: rad[s.aM[sel] == j] *= s.texs[t][..., :3].mean((0, 1))
        ax = np.abs(fn).argmax(1); face = ax * 2 + (fn[np.arange(len(fn)), ax] > 0)
        while True:
            _, inv = np.unique(np.c_[np.floor(cen / cell).astype(int), face], axis=0, return_inverse=True); inv = inv.ravel()
            if not len(inv) or inv.max() < maxn: break
            cell *= 1.5
        out = []
        for g in range(inv.max() + 1 if len(inv) else 0):
            q = inv == g; w = ar[q]; tot = w.sum()
            if tot < 1e-6: continue
            flux = (rad[q] * w[:, None]).sum(0)
            if flux.max() < 0.03: continue
            cc = (cen[q] * w[:, None]).sum(0) / tot; n = norm((fn[q] * w[:, None]).sum(0)); u, v = trace.perp(n)
            pts = np.concatenate([a[q], b[q], c[q]]) - cc; hu, hv = max(np.abs(pts @ u).max(), 0.02), max(np.abs(pts @ v).max(), 0.02)
            k = math.sqrt(min(1, tot / (4 * hu * hv))); hu *= k; hv *= k
            out.append([2, *(cc + n * 0.03), *(flux / (4 * hu * hv)), float(np.clip(math.sqrt(flux.max() / 0.01), 1.5, 30)), *n, 0, *(u * hu), 0, *(v * hv), 0, 0, 0, 0, 0])
        s.amat[on, 7] = fl[on] | trace.M_VISONLY
        return out

    def tracer(s): return trace.Baker(s.aP, s.aN, s.aUV, s.aI, s.aM, s.amat, s.texs)


def _fix(P, N, o, bad):
    if not bad.any() or bad.all(): return o
    good = np.nonzero(~bad)[0]; F = np.c_[P, N * 0.3]; d, j = cKDTree(F[good]).query(F[bad], k=min(4, len(good)))
    j = np.asarray(j).reshape(bad.sum(), -1); d = np.asarray(d).reshape(bad.sum(), -1); w = 1 / (d + 0.02); w /= w.sum(1, keepdims=True)
    o = o.copy(); o[bad] = (o[good[j]] * w[..., None]).sum(1); return o


def _smooth(P, N, V, r, k=8):
    if len(P) < 4: return V
    F = np.c_[P, N * r]; d, j = cKDTree(F).query(F, k=min(k, len(P)), workers=-1)
    w = np.exp(-(d / r) ** 2) * np.clip((N[j] * N[:, None]).sum(2), 0, 1) ** 2 + 1e-6; w /= w.sum(1, keepdims=True)
    return (V[j] * w[..., None]).sum(1)


def _inset(m, d):
    """Vertices pulled a little into their own faces, so that samples at corners are not buried in neighbours."""
    P = np.asarray(m.pos, float); I = np.asarray(m.idx); C = P[I].mean(1); acc = np.zeros_like(P); cnt = np.zeros(len(P))
    for k in range(3): np.add.at(acc, I[:, k], C); np.add.at(cnt, I[:, k], 1)
    v = (acc / np.maximum(cnt, 1)[:, None] - P) * (cnt > 0)[:, None]
    return P + v * np.minimum(0.5, d / np.maximum(np.linalg.norm(v, axis=1), 1e-6))[:, None]


def _grade(E, sat=1.0, wb=None):
    if sat != 1.0: l = (E @ LUMW)[..., None]; E = np.maximum(l + (E - l) * sat, 0)
    return E * wb if wb is not None else E


def _rolloff(E, knee=6.0):
    l = E @ LUMW; over = np.maximum(l - knee, 0)
    return (E * np.where(l > knee, (knee + over / (1 + over / (knee * 2.5))) / np.maximum(l, 1e-6), 1.0)[..., None]).astype(np.float32)


def _rebase(m, prefix):
    """Texture paths were relative to meshes/; the packed scene keeps them relative to its folder."""
    m.materials = [(mid, {k: (os.path.normpath(os.path.join(prefix, v)) if k in ('map', 'normalMap', 'ormMap', 'emissiveMap') and isinstance(v, str) else v) for k, v in p.items()}) for mid, p in m.materials]
    return m


def _through(mid, p): return float(p.get('transmission') or (p.get('scatter', 0) if mid != 'prop' else 0) or 0)


def _unlit(mid, p): return mid in ('prop', 'standard') and p.get('kind') in ('emissive', 'unlit', 'glass', 'backdrop', 'additive')


def _split(m, lit):
    """-> (lightmapped, vertex lit, unlit) submeshes."""
    tm = m.tri_mat(); un = np.array([_unlit(a, p) for a, p in m.materials])[tm]
    if lit == 'lightmap': lm = ~un
    elif lit in ('vertex', 'none'): lm = np.zeros(len(tm), bool)
    else:
        # connected pieces that are broad and simple take lightmaps
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        I = m.idx; n = len(m); _, wid = geo.weld(m.pos, 1e-4); W = wid[I]
        G = coo_matrix((np.ones(len(I) * 2), (np.r_[W[:, 0], W[:, 1]], np.r_[W[:, 1], W[:, 2]])), shape=(n, n)); nc, comp = connected_components(G, directed=False)
        tc = comp[W[:, 0]]; ar = m.areas(); A_ = np.bincount(tc, ar, nc); C_ = np.bincount(tc, minlength=nc)
        tiled = np.array([a != 'prop' or bool(p.get('custom')) for a, p in m.materials])[tm]
        lm = ~un & tiled & (A_[tc] > 1.0) & (C_[tc] / np.maximum(A_[tc], 1e-6) < 150)
    return [m.subset(k) if k.any() else None for k in (lm, ~lm & ~un, un)]


def _tess(m, maxlen):
    out = []
    names = [k for k in m.a if k not in ('pos',)]
    for (mid, p), I in zip(m.materials, m.split()):
        u, inv = np.unique(I, return_inverse=True)
        attrs = [m.a[k][u].astype(np.float64) for k in names]
        P, at, J = uvmap.tessellate_strips(m.pos[u], attrs, inv.reshape(-1, 3), maxlen)
        d = {k: (np.round(v).astype(np.uint8) if m.a[k].dtype == np.uint8 else v) for k, v in zip(names, at)}
        d['nrm'] = norm(d['nrm']); out.append(kitgeo.Mesh(P, J, material=mid, params=p, **d))
    return kitgeo.merge(out)


def _keep_groups(m, keep):
    """The groups of m selected by `keep` (one bool per group), with their LODs."""
    tm = m.tri_mat(); u = np.unique(m.idx[keep[tm]]); out = m.subset(keep[tm])
    if not m.lods: return out
    inv = np.full(len(m), -1, np.int64); inv[u] = np.arange(len(u))
    for l in range(1, len(m.lods) + 1):
        parts = [inv[t] for t, k in zip(m.split(l), keep) if k]
        parts = [t[(t >= 0).all(1)] for t in parts]
        out.lods.append(np.concatenate(parts)); out.lod_counts.append([len(t) for t in parts])
    out.lod_err = list(m.lod_err); return out


def _lods(m, prop):
    """Exactly two reduced levels, so that merged scenery can thin out on slower devices."""
    if not m.lods and len(m.idx) > 200:
        if prop: kitgeo.make_lods(m, ratios=(0.45, 0.18), err=(0.02, 0.06), min_tris=80)
        else: kitgeo.make_lods(m, ratios=(0.5, 0.25), err=(0.012, 0.04), min_tris=200, flags=kitgeo.ABSOLUTE)
    m.lods, m.lod_counts = m.lods[:2], m.lod_counts[:2]
    while len(m.lods) < 2:
        m.lods.append(m.lods[-1] if m.lods else m.idx); m.lod_counts.append(m.lod_counts[-1] if m.lod_counts else list(m.counts))
    m.lod_err = []; return m


def _tex_sizes(folder, mats):
    from PIL import Image
    out = {}
    for _, p in mats:
        for k in ('map', 'normalMap', 'ormMap', 'emissiveMap'):
            f = p.get(k)
            if isinstance(f, str) and f not in out and os.path.exists(os.path.join(folder, f)): out[f] = list(Image.open(os.path.join(folder, f)).size)
    return out


def load(folder):
    meta, _ = kitpack.load(os.path.join(folder, 'scene.bin'))
    src = json.load(open(os.path.join(folder, 'scene.json')))
    return src, meta


def _gather(folder, D):
    W = World(folder); statics = []; insts = []; cache = {}
    for rec in D['meshes']:
        base = os.path.dirname(os.path.join(folder, rec['file'])); m = kitgeo.load(os.path.join(folder, rec['file']))
        if rec.get('matrix'): m = m.transformed(A(rec['matrix']).reshape(4, 4).T)
        W.add(m, base); statics.append((rec, _rebase(m, os.path.dirname(rec['file']))))
    for it in D['instances']:
        f = os.path.join(folder, it['file'])
        if f not in cache: cache[f] = kitgeo.load(f)
        src = cache[f]; M = A(it['matrix']).reshape(4, 4).T; m = src.transformed(M)
        info = src.meta.get('prop', {})
        W.add(m, os.path.dirname(f), vis=bool(info.get('lights')) or it.get('light', 1) == 0, tint=it.get('tint'))
        insts.append((it, _rebase(m, os.path.dirname(it['file'])), info))
    for b in D.get('data', {}).get('occluders', []):
        g = geo.rbox(b[3] - b[0], b[4] - b[1], b[5] - b[2]).move((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); W.raw(g.P, g.I)
    return W.done(), statics, insts


def _light(W, D, lights):
    auto = W.emitters() if D.get('bake', {}).get('emitters', True) else []
    B = W.tracer(); S = D.get('bake', {})
    B.opts(S.get('bounces', 4), S.get('clamp', 40), S.get('bounce', 1.0), S.get('ambient', (0, 0, 0)))
    sky = sky_image(D.get('sky'))
    if sky is not None: B.sky(sky)
    sun = D.get('sun')
    if sun: B.sun(sun['dir'], np.array(sun['color']) * sun['intensity'], sun.get('angularRadius', 0.01))
    L = [compile_light(l) for l in lights if l.get('intensity', 5) > 0 and l.get('mode') != 'dynamic'] + auto
    b = A(D['bounds']); B.lights(L, np.r_[b[:3] - 5, b[3:] + 5], 3.0)
    return B, sky, L


def view(folder, out, w=640, h=360, spp=32, exposure=None):
    D, meta = load(folder); W, _, _ = _gather(folder, D); B, _, _ = _light(W, D, meta['lights'])
    os.makedirs(out, exist_ok=True)
    for n, c in D['cameras'].items():
        img = trace.denoise(B.view(c['pos'], c['target'], c.get('fov', 50), w, h, spp))
        x = exposure or 0.18 / max(np.exp(np.mean(np.log(img @ LUMW + 1e-3))), 1e-4)
        v = img * x; v = v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)
        save_img(lin2srgb(v), f'{out}/{n}.jpg', 90)


def bake(scene, folder, quality='draft', **over):
    if not isinstance(scene, str):
        scene.data['occluders'] = [r3(np.r_[o.bounds()], 3) for o in scene.occ]
        scene.save(folder)
    D, meta = load(folder); S = dict(D.get('bake', {}), **over); D['bake'] = S
    dens, spp, dspp = QUALITY[quality]; dens = S.get('density', dens) * (0.6 if quality == 'preview' and 'density' in S else 1)
    t0 = time.time(); W, statics, insts = _gather(folder, D); B, sky, L = _light(W, D, meta['lights'])
    log(f'{len(W.aI)} tris, {len(L)} lights')
    cell = S.get('cell', 0.25)
    lms, vls, nls = [], [], []
    for rec, m in statics:
        a, b, c = _split(m, rec.get('lit', 'auto'))
        if a is not None: lms.append(a)
        if b is not None: vls.append((_tess(b, cell * 1.5), rec))
        if c is not None: nls.append((c, rec))
    # ---- lightmap
    R = None
    if lms:
        g = kitgeo.merge(lms)
        vm, J, tuv, Wd, Ht = uvmap.unwrap(g.pos, g.nrm, g.idx, density=dens, maxsize=S.get('maxSize', 2048), pad=3)
        g = g.remap(vm, J); g['uv1'] = (tuv / [Wd, Ht]).astype(np.float32)
        rs = uvmap.raster(g.pos, g.nrm, g.idx, tuv, Wd, Ht)
        tx = np.linalg.norm(rs['Tu'], axis=1); P = rs['P'] + rs['fn'] * np.clip(tx * 0.05, 0.003, 0.03)[:, None]
        Jt = np.c_[rs['Tu'] * 0.5, rs['Tv'] * 0.5]; Jt[rs['edge']] *= 0.3
        t = time.time(); o = B.surface(P, rs['N'], Jt, spp=spp, dspp=dspp); log(f'lightmap {Wd}x{Ht}, {len(P)} texels, {time.time() - t:.0f}s')
        R = (g, rs, o)
    # ---- vertex light
    jobs = []
    for m, rec in vls:
        # cloth lets light through, so it is lit on its own
        tr = np.array([(2 if p.get('sheer') else 1 if _through(a, p) else 0) for a, p in m.materials])[m.tri_mat()]
        for k in np.unique(tr): jobs.append((m if (tr == k).all() else m.subset(tr == k), rec, cell, 40000))
    for it, m, info in insts:
        ext = float(max(info.get('size', [1]))); c = float(np.clip(ext / 8, 0.05, 0.35))
        if len(m.idx) < 3000 and ext > 0.5: m = _tess(m, c * 1.5)   # broad flat faces need samples between their corners
        jobs.append((m, it, c, int(np.clip(120 + ext * 220, 120, 800))))
    pts, nrms, spans = [], [], []; n = 0
    for m, rec, c, mx in jobs:
        sp, sn, la, lw = uvmap.light_points(_inset(m, min(0.03, c * 0.4)), m.nrm, c, mx); pts.append(sp + sn * 0.008); nrms.append(sn); spans.append((n, len(sp), la, lw, c)); n += len(sp)
    if n:
        t = time.time(); VP, VN = np.concatenate(pts), np.concatenate(nrms)
        vo = B.surface(VP, VN, spp=max(24, spp // 2), dspp=max(8, dspp // 2)); vo = _fix(VP, VN, vo, vo[:, 11] > 0.4); log(f'{n} vertex samples, {time.time() - t:.0f}s')
        sun_ = D.get('sun')
        for (m, rec, c, mx), (s0, cnt, *_) in zip(jobs, spans):
            k = max(_through(a, p) for a, p in m.materials)
            if k <= 0 or 'prop' in rec: continue
            q, nn = VP[s0:s0 + cnt], VN[s0:s0 + cnt]
            bo = B.surface(q - nn * 0.03, -nn, spp=max(24, spp // 2), dspp=8); E = bo[:, 0:3] + bo[:, 3:6]
            if sun_: E = E + (bo[:, 10] * np.clip(-nn @ A(sun_['dir']), 0, 1) * 0.25)[:, None] * np.array(sun_['color']) * sun_['intensity']
            vo[s0:s0 + cnt, 3:6] += E * 0.4 * k
    # ---- exposure
    b = A(D['bounds']); pr = (D.get('probes') or [dict(pos=[(b[0] + b[3]) / 2, b[1] + min(1.6, (b[4] - b[1]) / 2), (b[2] + b[5]) / 2], box=list(b))])[0]
    X = S.get('exposure', 'auto')
    gx, gy, gz = np.meshgrid(np.linspace(b[0], b[3], 8)[1:-1], b[1] + np.array([0.6, 1.2, 1.8]), np.linspace(b[2], b[5], 8)[1:-1], indexing='ij')
    po = B.probes(np.c_[gx.ravel(), gy.ravel(), gz.ravel()], spp=64, dspp=16); ok = po[:, 25] < 0.2
    if ok.sum() <= 3: ok[:] = True
    # partial chromatic adaptation, as eyes and cameras do indoors
    mean = (po[ok, 0:3] + po[ok, 12:15]).mean(0) + 1e-6; wb = np.clip((mean @ LUMW / mean) ** S.get('whiteBalance', 0.5 if D.get('indoor') else 0.0), 0.7, 1.5)
    sat = S.get('bounceSat', 0.75)
    G = lambda E: _grade(E, sat, wb)
    if X == 'auto':
        E = ((po[:, 0:3] + po[:, 12:15]) @ LUMW)[ok]
        avg = 0.5 * math.exp(np.mean(np.log(np.maximum(E, 1e-4)))) + 0.5 * np.percentile(E, 75)
        X = float(np.clip(S.get('exposureKey', 0.16) / max(avg * 0.25 / math.pi, 1e-5), 0.05, 30))
    X *= 2 ** S.get('exposureBias', 0)
    log(f'gain {X:.2f}')
    pk = kitpack.Pack(**{k: v for k, v in meta.items() if k not in ('meshes', 'instances', 'surfaces')})
    baked = dict(gain=X, exposure=1.0, emitGain=round(float(S.get('emitGain', np.clip(X, 0.5, 8) ** S.get('emitFollow', 0.6))), 3), viewGain=S.get('viewGain', 1.0)); out = []
    knee = S.get('knee', 5.0)
    # coarse irradiance volume for anything moving through the set
    ext = b[3:] - b[:3]; step = max(S.get('volStep', 0.6), float(np.prod(ext) / 1500) ** (1 / 3)); dims = np.maximum(2, np.ceil(ext / step).astype(int))
    st = ext / dims; lo = b[:3] + st / 2
    gz, gy, gx = np.meshgrid(*[lo[i] + np.arange(dims[i]) * st[i] for i in (2, 1, 0)], indexing='ij')
    GP = np.c_[gx.ravel(), gy.ravel(), gz.ravel()]; go = B.probes(GP, spp=96, dspp=16)
    go = _fix(GP, np.zeros_like(GP), go, go[:, 25] > 0.25)
    # Local adaptation, as eyes and interior photographers do: dim corners open up and bright ones hold back,
    # while shading within each region keeps its contrast.
    comp = S.get('compress', 0.35 if D.get('indoor') else 0.0)
    adapt = lambda P: np.ones((len(P), 1), np.float32)
    if comp > 0:
        lvl = ((go[:, 0:3] + go[:, 12:15]) @ LUMW).reshape(dims[2], dims[1], dims[0])
        lvl = np.exp(ndimage.gaussian_filter(np.log(np.maximum(lvl, 1e-5)), 1.0, mode='nearest'))
        ref = float(np.exp(np.mean(np.log(lvl))))
        gainv = np.clip((lvl / ref) ** -comp, 0.6, 2.5)
        def adapt(P):
            c = ((np.asarray(P) - lo) / st)[:, ::-1].T
            return ndimage.map_coordinates(gainv, c, order=1, mode='nearest')[:, None].astype(np.float32)

    seen = []
    def emit(m, rec, lit):
        seen.extend(m.materials)
        r = dict(id=rec.get('id') or rec.get('prop'), lit=lit, geo=kitgeo.encode(pk, m, key=f'm{len(out)}', bits={'bakeLight': 14, 'bakeDir': 8}))
        if rec.get('detail'): r['detail'] = rec['detail']
        if rec.get('cast') is False: r['cast'] = False
        out.append(r)

    if R:
        g, rs, o = R; valid = o[:, 11] < 0.25; ok = valid if valid.any() else np.ones(len(valid), bool)
        mask = rs['img'](ok.astype(np.float32)) > 0
        ad = adapt(rs['P'] + rs['N'] * 0.3)
        Dd, Ii, dv = _grade(o[:, 0:3] * X, 1, wb) * ad, G(o[:, 3:6] * X) * ad, o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6)
        if ok.sum() > 64:
            P, N = rs['P'][ok].astype(np.float32), rs['N'][ok].astype(np.float32); tx = np.maximum(np.linalg.norm(rs['Tu'][ok], axis=1), np.linalg.norm(rs['Tv'][ok], axis=1)).astype(np.float32)
            tx = np.clip(tx, 0.01, 4 * np.median(tx)); Jn = uvmap.neighbours(P, N, tx, 32)
            I2 = uvmap.wfilter(uvmap.despeckle(Ii[ok], Jn, 3.0), P, N, Jn, tx * 3); Ii[ok] = uvmap.wfilter(I2, P, N, Jn, tx * 3); dv[ok] = uvmap.wfilter(dv[ok], P, N, Jn, tx * 2)
        prep = lambda v: uvmap.fill(rs['img'](v), mask)
        Ii = trace.denoise(prep(Ii)); Dd = prep(Dd); Dd = Dd * 0.4 + trace.denoise(Dd) * 0.6; dv = trace.denoise(np.clip(prep(dv), -1, 1), directional=True)
        save_img(enc(_rolloff(np.maximum(Dd + Ii, 0), knee)), f'{folder}/light.webp', lossless=True)
        save_img(np.dstack([dv * 0.5 + 0.5, prep(o[:, 10]) if D.get('sun') else np.ones(dv.shape[:2])]), f'{folder}/lightdir.webp', 90, exact=True)
        baked['lightmap'] = dict(map='light.webp', dir='lightdir.webp', scale=1); emit(g, dict(id='shell'), 'lightmap')
    # merge vertex-lit pieces that share a detail level
    groups = {}
    sun = D.get('sun')
    for (m, rec, c, mx), (s0, cnt, la, lw, _) in zip(jobs, spans):
        o = vo[s0:s0 + cnt]; E = (_grade(o[:, 0:3] * X, 1, wb) + G(o[:, 3:6] * X)) * adapt(VP[s0:s0 + cnt]); dv = o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6)
        if 'prop' in rec and cnt > 8:
            # samples wedged between touching parts read black; lift them toward the prop's own level
            l = E @ LUMW; floor_ = np.percentile(l, 60) * S.get('lift', 0.3); E = E + (np.maximum(floor_ - l, 0) / max(l.mean(), 1e-6))[:, None] * E.mean(0)
        V = _smooth(VP[s0:s0 + cnt], VN[s0:s0 + cnt], np.c_[E, dv, o[:, 10]], c * 1.2)
        V = V[la[:, 0]] * (1 - lw[:, None]) + V[la[:, 1]] * lw[:, None]
        m = m.copy(); m.meta = {}; m.sockets = {}
        m['bakeLight'] = np.c_[_rolloff(V[:, :3], knee), V[:, 6] if sun else np.ones(len(V))].astype(np.float32); m['bakeDir'] = V[:, 3:6].astype(np.float32)
        if rec.get('tint'):
            m.materials = [(a, dict(p, color=r3(np.array(p.get('color', (1, 1, 1))) * rec['tint'], 3))) for a, p in m.materials]
        # unlit parts of props join the glow mesh so that they neither cast shadows nor need light
        ug = np.array([_unlit(a, p) for a, p in m.materials]); un = ug[m.tri_mat()]
        if un.any():
            nls.append((m.subset(un), rec))
            if un.all(): continue
            m = _keep_groups(m, ~ug)
        sheer = all(p.get('sheer') for _, p in m.materials)
        groups.setdefault((rec.get('detail', 0), 'tan' in m.a, sheer), []).append(_lods(m, 'prop' in rec))
    for (lvl, tg, sheer), ms in sorted(groups.items()): emit(kitgeo.merge(ms), dict(id=f'props{lvl}{"t" if tg else ""}{"s" if sheer else ""}', detail=lvl, cast=not sheer), 'vertex')
    if sun: baked['sunVis'] = True
    block = []
    for i, (m, rec) in enumerate(list(nls)):
        gz = np.array([bool(p.get('glaze')) for _, p in m.materials])[m.tri_mat()]
        if gz.any(): block.append(m if gz.all() else m.subset(gz)); nls[i] = (None if gz.all() else m.subset(~gz), rec)
    nls = [x for x in nls if x[0] is not None]
    if nls: emit(kitgeo.merge([m for m, _ in nls]), dict(id='glow', cast=False), 'none')
    if block: emit(kitgeo.merge(block), dict(id='glazing', cast=True), 'none'); out[-1]['blocker'] = True   # stained glass stops the sun
    # ---- probe and sky
    pano = B.pano(pr['pos'], 256, 128, 24 if quality != 'final' else 64)
    pano = G(trace.denoise(np.minimum(pano, 30 / max(X, 0.05))) * X)
    # windows in the probe should reflect about as brightly as they are shown
    pano = _rolloff(pano, S.get('probeKnee', 1.5 if D.get('indoor') else 8.0))
    pk.add('probe', (enc(np.maximum(pano, 0)) * 255 + 0.5).astype(np.uint8))
    baked['probe'] = dict(w=256, h=128, pos=r3(pr['pos']), box=r3(pr.get('box') or b), scale=1)
    if sky is not None:
        sk = sky * X * wb
        if D.get('indoor'): sk = _rolloff(sk, S.get('probeKnee', 1.5))
        pk.add('sky', (enc(sk) * 255 + 0.5).astype(np.uint8)); baked['sky'] = dict(w=sky.shape[1], h=sky.shape[0], scale=1)
    if sun:
        si = sun['intensity'] * X * S.get('sunGain', 1.0)
        baked['sun'] = dict(sun, color=r3(np.array(sun['color']) * wb), intensity=round(float(min(si, S.get('sunMax', 14.0))), 3))
    pk.add('volSH', ((go[:, 0:12] + go[:, 12:24]).reshape(-1, 4, 3) * X * wb * adapt(GP)[:, :, None]).reshape(-1, 12).astype(np.float32)); pk.add('volSun', go[:, 24].astype(np.float32))
    baked['volume'] = dict(min=r3(lo), step=r3(st), dims=[int(v) for v in dims])
    used = {a for a in meta.get('surfaces', {})}
    surf = {i: surfaces.export(i, folder, 1024) for i in sorted(used)}
    pk.meta.update(meshes=out, instances=[], baked=jclean(baked), surfaces=surf)
    for i in used:   # replace the half-size copies written by save()
        f = f'{folder}/surf/{i}_o.webp'
        from PIL import Image
        if Image.open(f).width < 1024: os.remove(f); surfaces.export(i, folder, 1024)
    pk.meta['baked']['textures'] = _tex_sizes(folder, seen + [('', r) for r in surf.values()])
    pk.save(os.path.join(folder, 'scene.bin'), 6)
    log(f'done in {time.time() - t0:.0f}s -> {folder}/scene.bin')
    return os.path.join(folder, 'scene.bin')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('--quality', default='draft'); ap.add_argument('--view')
    a = ap.parse_args()
    view(a.dir, a.view) if a.view else bake(a.dir, a.dir, a.quality)
