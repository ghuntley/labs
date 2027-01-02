"""Writes an authored Set as the scene.glb and scene.json that ../pipe/build.py bakes.

The kit lets every object carry its own tint, which would mean hundreds of draw calls. Here the
largest tiling surfaces keep materials of their own, smaller ones are folded into shared swatch
sheets, and unique pictures and scanned props are packed into atlases."""
import os, json, math, hashlib, shutil, subprocess, sys, time
from collections import defaultdict
from common import *
import numpy as np, cv2
from PIL import Image
import geo, kit, surf, tex, sky, baker, glb
from geo import norm
from mesh import Geo2, flatten, concat, clean, skey

LUMW = np.array([0.2126, 0.7152, 0.0722], np.float32)
GLOW = {'emit', 'screen', 'flick', 'pulse', 'back', 'win', 'facade'}
VL_ONLY = {'cut', 'leaf', 'glass', 'decal', 'water', 'mirror'}
def log(*a): print('[kit]', *a, flush=True)


def rs(a, w, h):
    a = np.asarray(a, np.float32)
    if a.shape[1] == w and a.shape[0] == h: return a
    return cv2.resize(a, (int(w), int(h)), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_LINEAR)


_maps = {}
def maps(t):
    if t not in _maps: _maps[t] = surf.maps(t)
    return _maps[t]


def kind_of(d):
    m = d['mode']
    if m in GLOW: return 'glow'
    if m == 'add': return 'add'
    if m in ('glass', 'water', 'decal', 'cloth'): return m
    if m == 'cut': return 'cutout'
    if m == 'leaf': return 'foliage'
    return 'opaque'


def baked(d, w=None, h=None, crop=None):
    """Final maps of one surface with its tint, roughness and metalness applied. c is linear."""
    M = maps(d['t']); i = surf.info(d['t'])
    H, W = M['c'].shape[:2]; w, h = w or W, h or H
    def g(k):
        a = M.get(k)
        if a is None: return None
        if crop: a = a[crop[1]:crop[3], crop[0]:crop[2]]
        return rs(a, w, h)
    c = srgb2lin(g('c')) * np.array(d['c'], np.float32)
    r = g('r'); r = r if d['rk'] else np.clip(r * (d['r'] / max(i['r'], 0.05)), 0.03, 1)
    m = g('m') if d['mm'] or (d['m'] == i['m']) else np.full((h, w), d['m'], np.float32)
    n = g('n'); o = g('o')
    if d['mode'] == 'decal':
        o = (np.ones((h, w), np.float32) if o is None else o) * d['x']
    return dict(c=np.clip(c, 0, 1), r=r, m=m, n=n, o=o, h=g('h'), flat=bool(i.get('flat')) or d['t'] == 'plain')


def nrgb(n):
    z = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)); return np.dstack([n, z]) * 0.5 + 0.5


class Out:
    def __init__(s, d):
        s.d = d; s.w = glb.Writer(); s.w.g['images'] = []; s.w.g['textures'] = []; s.img = {}; s.n = 0
        os.makedirs(f'{d}/tex', exist_ok=True)
    def image(s, a, suffix='c'):
        a = u8(a); key = hashlib.md5(a.tobytes() + str(a.shape).encode()).hexdigest()[:12] + '_' + suffix
        if key not in s.img:
            p = f'{s.d}/tex/{key}.png'
            if not os.path.exists(p): Image.fromarray(a).save(p, compress_level=1)
            s.w.g['images'].append({'uri': p}); s.w.g['textures'].append({'source': len(s.w.g['images']) - 1}); s.img[key] = len(s.img)
        return {'index': s.img[key]}
    def material(s, name, kind='opaque', col=(1, 1, 1), c=None, n=None, orm=None, rough=1.0, metal=1.0, emit=None, **x):
        pbr = {'baseColorFactor': [*map(float, col), 1.0][:4], 'roughnessFactor': float(rough), 'metallicFactor': float(metal if orm is not None or metal != 1.0 or x.pop('m1', 0) else 0.0)}
        m = {'name': name, 'pbrMetallicRoughness': pbr, 'extras': {'kind': kind, **x}}
        if c is not None: pbr['baseColorTexture'] = s.image(c, 'c'); m['extras'].setdefault('size', max(c.shape[:2]))
        if n is not None: m['normalTexture'] = s.image(n, 'n')
        if orm is not None: pbr['metallicRoughnessTexture'] = s.image(orm, 'arm')
        if emit is not None:
            e = np.asarray(emit, float); k = max(float(e.max()), 1e-6)
            m['emissiveFactor'] = (e / k).tolist(); m['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': k}}
            if c is not None: m['emissiveTexture'] = pbr['baseColorTexture']
        return s.w.material(m)
    def attrs(s, P, N, UV, C=None):
        UV = np.c_[UV[:, 0], 1 - UV[:, 1]]
        # snapping away float noise lets the compressor do far better
        P = np.round(np.asarray(P, np.float64) * 1024) / 1024; UV = np.round(UV * 4096) / 4096
        a = {'POSITION': np.asarray(P, np.float32), 'NORMAL': np.asarray(N, np.float32), 'TEXCOORD_0': np.asarray(UV, np.float32)}
        if C is not None: a['COLOR_0'] = (u8(C), True)
        return a
    def mesh(s, mat, P, N, UV, I, C=None, M=None, **x):
        s.n += 1; s.w.mesh(f'm{s.n}', s.attrs(P, N, UV, C), I, mat, x or None, M); return len(s.w.g['meshes']) - 1


def srgba(B):
    c = lin2srgb(B['c']); return np.dstack([c, B['o']]) if B['o'] is not None else c
def orm_of(B, h=None):
    return np.dstack([np.ones_like(B['r']) if h is None else h, B['r'], B['m']])


# ------------------------------------------------------------------ atlas packing
class Atlas:
    def __init__(s, size=2048, pad=6): s.size, s.pad, s.items, s.pages = size, pad, [], []
    def add(s, w, h):
        s.items.append([w, h, None]); return len(s.items) - 1
    def pack(s):
        order = sorted(range(len(s.items)), key=lambda i: -s.items[i][1])
        total = sum((w + 2 * s.pad) * (h + 2 * s.pad) for w, h, _ in s.items)
        size = 256
        while size < s.size and (size * size < total * 1.15 or size < max([max(w, h) + 2 * s.pad for w, h, _ in s.items] or [0])): size *= 2
        s.size = size; pages = []  # each page: list of shelves [y, h, x]
        for i in order:
            w, h = s.items[i][0] + 2 * s.pad, s.items[i][1] + 2 * s.pad; done = False
            for p, sh in enumerate(pages):
                for q in sh:
                    if h <= q[1] and q[2] + w <= size: s.items[i][2] = (p, q[2] + s.pad, q[0] + s.pad); q[2] += w; done = True; break
                if done: break
                y = sh[-1][0] + sh[-1][1]
                if y + h <= size: sh.append([y, h, w]); s.items[i][2] = (p, s.pad, y + s.pad); done = True; break
            if not done: pages.append([[0, h, w]]); s.items[i][2] = (len(pages) - 1, s.pad, s.pad)
        s.heights = [min(size, (sh[-1][0] + sh[-1][1] + 63) // 64 * 64) for sh in pages]
    def rect(s, i):
        """(page, u0, v0, du, dv) with v up."""
        w, h, (p, x, y) = s.items[i]; H = s.heights[p]
        return p, x / s.size, 1 - (y + h) / H, w / s.size, h / H
    def canvas(s, p, ch, fill=0.0): return np.full((s.heights[p], s.size, ch), fill, np.float32)
    def blit(s, C, i, a):
        w, h, (p, x, y) = s.items[i]; k = s.pad
        a = a.reshape(h, w, -1); C[y - k:y + h + k, x - k:x + w + k] = np.pad(a, ((k, k), (k, k), (0, 0)), mode='edge')


def islands(g):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    I = g.I; e = np.concatenate([I[:, :2], I[:, 1:]])
    _, comp = connected_components(coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(g.nv, g.nv)), directed=False)
    return comp


# ------------------------------------------------------------------ gathering
def classify(p, d):
    mode = d['mode']
    if mode in ('hide', 'sky'): return 'hidden'
    if mode in GLOW or mode == 'add': return 'none'
    if mode == 'glass': return 'probe'
    if p.grp: return 'vertex'
    if p.lit == 'lm': return 'lightmap'
    if p.lit == 'far': return 'vertex'
    if p.lit == 'probe': return 'probe'
    if p.lit in ('vl', 'pr'): return 'vertex'
    if p.lit == 'nl': return 'none'
    if p.lod or mode in VL_ONLY: return 'vertex'
    lo, hi = p.mesh.bounds(); ext = np.sort(hi - lo); area = p.mesh.area(); dens = len(p.mesh.I) / max(area, 1e-6)
    if (ext[1] > 0.5 and area > 0.6 and dens < 400) or (ext[2] > 3 and ext[1] > 0.25 and dens < 200): return 'lightmap'
    return 'vertex'


def split_long(m, step, maxn=12):
    """Cut long thin or broad pieces across their longest axis so that vertex light can vary along them."""
    lo, hi = m.bounds(); ext = hi - lo; ax = int(ext.argmax())
    n = int(min(maxn, ext[ax] / step))
    if n < 2: return m
    P, N, UV, I = m.P, m.N, m.UV, m.I
    cuts = lo[ax] + ext[ax] * np.arange(1, n) / n
    Ps, Ns, Us, out = [P], [N], [UV], []
    cnt = len(P); cache = {}
    def mid(a, b, k):
        nonlocal cnt
        key = (min(a, b), max(a, b), k)
        if key not in cache:
            t = (cuts[k] - P[a, ax]) / (P[b, ax] - P[a, ax]); cache[key] = cnt; cnt += 1
            Ps.append((P[a] + (P[b] - P[a]) * t)[None]); Ns.append((N[a] + (N[b] - N[a]) * t)[None]); Us.append((UV[a] + (UV[b] - UV[a]) * t)[None])
        return cache[key]
    c = P[I][:, :, ax]; band = np.searchsorted(cuts, c)
    same = (band == band[:, :1]).all(1); out = [tuple(t) for t in I[same]]
    for t, tri in enumerate(I):
        if same[t]: continue
        b0, b1 = band[t].min(), band[t].max()
        for b in range(b0, b1 + 1):
            poly = []
            for e in range(3):
                i, j = int(tri[e]), int(tri[(e + 1) % 3]); bi, bj = band[t][e], band[t][(e + 1) % 3]
                if bi == b: poly.append(i)
                if bi != bj:
                    ks = [k for k in (b - 1, b) if min(bi, bj) <= k < max(bi, bj)]
                    if bj < bi: ks = ks[::-1]
                    poly += [mid(i, j, k) for k in ks]
            for q in range(1, len(poly) - 1): out.append((poly[0], poly[q], poly[q + 1]))
    return geo.Mesh(np.concatenate(Ps), norm(np.concatenate(Ns)), np.concatenate(Us), np.array(out))


def tinted(d, t):
    if t is None: return d
    return dict(d, c=[round(float(a * b), 4) for a, b in zip(d['c'], t)])


def canon(d):
    """Drop parameters the pipeline ignores, so that equal-looking surfaces merge."""
    k = kind_of(d); o = dict(d)
    if k not in ('decal', 'glass'): o['x'] = 0.0
    elif k == 'decal': o['x'] = round(d['x'] * 5) / 5 or 0.2
    else: o['x'] = 0.1 if d['x'] < 0.2 else 0.3; o['c'] = [0.4, 0.46, 0.5]
    o['y'] = o['z'] = 0.0
    if k == 'glow': o['mode'] = 'emit'; o['e'] = round(d['e'] * 4) / 4 or 0.25; o['r'] = 0.5; o['m'] = 0.0; o['rk'] = True; o['mm'] = False
    if k == 'add': o['e'] = round(d['e'] * 4) / 4 or 0.25
    if k in ('glass', 'water'): o.update(t='plain', tile=0, rk=True, mm=False, m=0.0, r=0.05, e=0.0)
    if d['mode'] in ('floor', 'wet', 'sand', 'mirror', 'caustic', 'grime', 'terrain'): o['mode'] = 'wet' if d['mode'] == 'wet' else 'std'
    o['cast'] = True
    return o


def gather(S):
    """-> chunks [(Geo2, extras, matrix|None, sharekey|None)], emitter geometry."""
    chunks, emit = [], []
    groups = defaultdict(list); hidden = set(S.meta.get('hide', []))
    cache = {}
    for p in S.parts:
        d = cache.get(p.mat.key) or cache.setdefault(p.mat.key, surf.resolve(p.mat))
        mode = classify(p, d); m = p.mesh
        if d['e'] > 0 and d['mode'] in ('emit', 'screen', 'flick', 'pulse') and d.get('z', 0) < 0.5 and p.grp not in hidden: emit.append((m, d))
        if mode == 'vertex' and m.C is None and d['mode'] not in ('water', 'decal') and p.lit != 'far':
            lo, hi = m.bounds(); ext = (hi - lo).max()
            if ext > S.cell * 5 and len(m.I) < 600: m = split_long(m, max(S.cell * 4, 1.0))
        elif mode == 'vertex' and d['mode'] == 'decal':
            lo, hi = m.bounds(); ext = (hi - lo).max()
            if ext > 1.5: m = geo.subdivide(m, max(1.0, ext / 6))
        key = (mode, p.grp or '', int(p.lod), round(float(p.tag or 1), 2) if mode == 'lightmap' else 1.0, bool(d['cast']) or mode == 'hidden' or d['mode'] in VL_ONLY)
        if mode == 'lightmap': chunks.append((clean(flatten([p])), dict(bake='lightmap', **({'density': key[3]} if key[3] != 1 else {}), **({} if key[4] else {'cast': 0})), None, None))
        else: groups[key].append(geo.Part(m, p.mat))
    for (mode, grp, lod, _, cast), ps in groups.items():
        x = dict(bake=mode)
        if grp: x['tag'] = grp
        if lod: x['detail'] = min(4, lod + 1) if lod > 0 else 0
        if not cast: x['cast'] = 0
        if grp in hidden: x['cast'] = 0
        chunks.append((clean(flatten(ps)), x, None, None))
    if S.occ: chunks.append((flatten([geo.Part(geo.join(S.occ), geo.Mat('plain', '#808080'))]), dict(bake='hidden'), None, None))

    # placed pieces
    count = defaultdict(int)
    for it in S.insts: count[it.name] += 1
    merged = defaultdict(list); budget = getattr(S, 'instmin', 14000)
    # keep merged geometry inside a triangle budget by stepping the heaviest pieces down a level
    level = {}; cap = getattr(S, 'trimax', 110000)
    fixed = sum(len(c[0].I) for c in chunks)
    def instanced(name):
        pc = kit.get(name); n = count[name]
        return n >= 5 and len(pc.g.I) * n > budget or (n >= 16 and any(q['mode'] == 'leaf' for q in pc.g.surfs))
    cost = {n: len(kit.get(n).g.I) * count[n] for n in count if not instanced(n)}
    total = fixed + sum(cost.values())
    for n in sorted(cost, key=lambda n: -cost[n]):
        if total <= cap: break
        pc = kit.get(n)
        if len(pc.g.I) < 500 or pc.meta.get('nolod'): continue
        level[n] = 1; total -= cost[n] - len(pc.lods[1]) * count[n]
    for it in S.insts:
        pc = kit.get(it.name); o = it.o; g = pc.g
        lv = o.get('far', level.get(it.name, 0))
        I = pc.lods[min(2, int(lv))]
        t = lin(o['tint']) if o.get('tint') else None
        grp = o.get('grp') or o.get('tag') or ''; lod = int(o.get('lod', 0)); det = min(4, lod + 1) if lod > 0 else 0
        cast = not o.get('nocast') and grp not in hidden
        leafy = any(q['mode'] == 'leaf' for q in g.surfs)
        use = o.get('inst')
        if use is None: use = not grp and instanced(it.name)
        x = {}
        if det: x['detail'] = det
        if not cast: x['cast'] = 0
        if grp: x['tag'] = grp
        if use:
            sk = (it.name, o.get('far', 0), str(o.get('tint')))
            gg = g.take(I); gg.x = {}; gg.surfs = [tinted(q, t) for q in gg.surfs]
            chunks.append((gg, dict(x, inst=1), it.M, sk)); continue
        gg = g.take(I).xf(it.M); ao = gg.x.get('ao'); gg.x = {'ao': ao} if ao is not None else {'ao': np.ones(gg.nv, np.float32)}
        gg.surfs = [tinted(q, t) for q in gg.surfs]
        merged[(grp, det, cast)].append(gg)
    for (grp, det, cast), gs in merged.items():
        x = dict(bake='vertex')
        if grp: x['tag'] = grp
        if det: x['detail'] = det
        if not cast: x['cast'] = 0
        for i in range(0, len(gs), 200): chunks.append((concat(gs[i:i + 200]), x, None, None))
    return [c for c in chunks if len(c[0].I)], emit


# ------------------------------------------------------------------ materials
class Mats:
    def __init__(s, S, out, chunks, nown=26, texmax=1024, budget=14e6):
        s.S, s.out = S, out; s.plan = {}
        area = defaultdict(float); D = {}; ext = defaultdict(float); seen = set(); uvr = {}
        A_ = np.array(S.L['areas'], float); lo2, hi2 = A_[:, :2].min(0), A_[:, 2:].max(0); reach = getattr(S, 'reach', 12.0)
        def weight(P):
            # surfaces far from where the player walks count for little
            q = P[:, [0, 2]]; dd = np.linalg.norm(np.maximum(np.maximum(lo2 - q, q - hi2), 0), axis=1) + np.maximum(np.abs(P[:, 1] - 3) - 12, 0)
            return 1 / (1 + (dd / reach) ** 2)
        for g, x, M, sk in chunks:
            if x.get('bake') == 'hidden': continue
            a = g.areas() * (abs(np.linalg.det(M[:3, :3])) ** (2 / 3) if M is not None else 1)
            a = a * (weight(M[None, :3, 3]) if M is not None else weight(g.P[g.I].mean(1)))
            tot = np.bincount(g.S[g.I[:, 0]], a, len(g.surfs))
            for i, d in enumerate(g.surfs):
                if tot[i] <= 0: continue
                c = canon(d); k = skey(c); D[k] = c; area[k] += tot[i]
                if not c['tile'] and sk not in seen:
                    uv = g.UV[g.S == i]; lo, hi = uvr.get(k, (np.array([9., 9.]), np.array([-9., -9.]))); uvr[k] = (np.minimum(lo, uv.min(0)), np.maximum(hi, uv.max(0)))
            if sk: seen.add(sk)
        s.D, s.area = D, area
        tiles = sorted([k for k in D if D[k]['tile'] and kind_of(D[k]) in ('opaque', 'cloth', 'cutout', 'foliage')], key=lambda k: -area[k])
        # near-identical tints of one layer share a material
        alias = {}; keep = []
        for k in tiles:
            d = D[k]; c = lin2srgb(np.minimum(np.array(d['c']) * surf.info(d['t'])['avg'], 1))
            for k2, c2 in keep:
                e = D[k2]
                if e['t'] == d['t'] and e['mode'] == d['mode'] and abs(e['r'] - d['r']) < 0.12 and abs(e['m'] - d['m']) < 0.3 and e['e'] == d['e'] and np.abs(c - c2).max() < 0.035:
                    alias[k] = k2; area[k2] += area[k]; break
            else: keep.append((k, c))
        tiles = sorted([k for k, _ in keep], key=lambda k: -area[k])
        forced = set(getattr(S, 'keep', ()))
        own = [k for k in tiles if D[k]['t'] in forced or kind_of(D[k]) in ('cutout', 'foliage')]
        own += [k for k in tiles if k not in own and D[k]['t'] != 'plain' and area[k] > getattr(S, 'ownmin', 6.0)][:nown]
        ownset = set(own)
        # texture budget for dedicated layers
        layers = {}
        for k in own: layers[D[k]['t']] = layers.get(D[k]['t'], 0) + area[k]
        rank = sorted(layers, key=lambda t: -layers[t]); hero = getattr(S, 'hero', 5)
        peak = defaultdict(lambda: np.zeros(3))
        for k in own: peak[D[k]['t']] = np.maximum(peak[D[k]['t']], D[k]['c'])
        s.shared = {}
        for k in own:
            d = D[k]; i = surf.info(d['t']); r = rank.index(d['t'])
            size = min(i['res'], getattr(S, 'sizes', {}).get(d['t'], texmax if r < hero else min(texmax, 512)))
            s.plan[k] = ('own', s.dedicated(d, size, layers[d['t']], peak[d['t']]))
        rest = [k for k in tiles if k not in ownset]
        s.swatches(rest)
        for k, k2 in alias.items(): s.plan[k] = s.plan[k2]
        s.pictures([k for k in D if k not in s.plan and D[k]['t'] != 'plain' and kind_of(D[k]) not in ('glass', 'water')], uvr, budget)
        s.flats([k for k in D if k not in s.plan])

    def extra(s, d):
        x = dict(getattr(s.S, 'all', {})); x.update(s.S.opts.get(d['t'], {}))
        if d['mode'] == 'wet': x.setdefault('wet', getattr(s.S, 'wet', 0.5))
        return x

    def dedicated(s, d, size, area, peak=None):
        """One material per tint; tints of a layer share their textures and differ only in the colour factor."""
        i = surf.info(d['t']); kind = kind_of(d); x = s.extra(d)
        peak = np.maximum(np.asarray(d['c'] if peak is None else peak, float), 1e-4)
        depth = x.pop('depth', i.get('d', 0) if area > getattr(s.S, 'pommin', 12) else 0)
        if depth < getattr(s.S, 'mindepth', 0.008) and 'depth' not in s.S.opts.get(d['t'], {}): depth = 0
        key = (d['t'], size, d['r'], d['rk'], d['m'], d['mm'], bool(depth))
        if key not in s.shared:
            B = baked(dict(d, c=list(peak)), size, size)
            full = (depth and B['h'] is not None and kind == 'opaque') or getattr(s.S, 'fulln', False)
            ns = min(size, getattr(s.S, 'nmax', 768)) if full else min(size, 512); hs = min(size, 512) if full else 256
            h = s.out.w.g['images'][s.out.image(rs(B['h'], hs, hs), 'h')['index']]['uri'] if depth and B['h'] is not None and kind == 'opaque' else None
            s.shared[key] = (srgba(B), rs(nrgb(B['n']), ns, ns), rs(orm_of(B), hs, hs), h)
        c, n, orm, h = s.shared[key]
        if h: x['depth'] = depth; x['height'] = h
        if kind == 'opaque': x.setdefault('macro', 0.5)
        if kind == 'foliage': x.setdefault('wind', getattr(s.S, 'wind', 0.4))
        x.setdefault('q', 78); x['tile'] = 1.0
        em = [d['e'] * s.S.emitk] * 3 if d['e'] > 0 else None
        return s.out.material(f"{d['t']}_{len(s.out.w.g['materials'])}", kind, col=np.asarray(d['c']) / peak, c=c, n=n, orm=orm, emit=em, **x)

    def swatches(s, keys):
        """Minor tiling surfaces share sheets of horizontal strips; u runs freely along a strip."""
        W, H, per = 512, 64, 32
        for kind in ('opaque', 'cloth'):
            ks = [k for k in keys if kind_of(s.D[k]) == kind]
            for p0 in range(0, len(ks), per):
                grp = ks[p0:p0 + per]; rows = max(2, len(grp)); rows = (rows + 3) // 4 * 4
                C = np.zeros((rows * H, W, 3), np.float32); N = np.zeros_like(C); O = np.zeros_like(C); N[...] = (0.5, 0.5, 1)
                for j, k in enumerate(grp):
                    d = s.D[k]; src = maps(d['t'])['c'].shape[0]
                    # a strip shows a quarter of the tile's height, repeated four times across
                    B = baked(d, 256, 256, (0, 0, src, src))
                    rep = lambda a: np.tile(a[:H], (1, 2) + (1,) * (a.ndim - 2))
                    C[j * H:(j + 1) * H] = rep(lin2srgb(B['c'])); N[j * H:(j + 1) * H] = rep(nrgb(B['n'])); O[j * H:(j + 1) * H] = rep(orm_of(B))
                mi = s.out.material(f'swatch_{kind}{p0}', kind, c=C, n=N, orm=rs(O, W // 2, rows * H // 2), q=76, **getattr(s.S, 'all', {}))
                for j, k in enumerate(grp): s.plan[k] = ('strip', mi, 1 - (j + 1) * H / (rows * H) + 4 / (rows * H), (H - 8) / (rows * H))

    def pictures(s, keys, uvr, budget):
        by = defaultdict(list)
        for k in keys: by[kind_of(s.D[k])].append(k)
        want = {}
        for k in keys:
            d = s.D[k]; i = surf.info(d['t']); w, h = i.get('w', i['res']), i.get('h', i['res'])
            lo, hi = uvr.get(k, (np.zeros(2), np.ones(2)))
            if hi.max() > 1.02 or lo.min() < -0.02 or d['tile']:
                s.plan[k] = ('own', s.dedicated(d, min(512, max(w, h)), 0) if w == h else s.single(d)); by[kind_of(d)].remove(k); continue
            want[k] = (w, h)
        total = sum(w * h for w, h in want.values()); f = min(1.0, math.sqrt(budget / max(total, 1)))
        for kind, ks in by.items():
            if not ks: continue
            A = Atlas(2048, 6); idx = {}
            for k in ks:
                w, h = want[k]; q = min(f, 1024 / max(w, h)) if s.D[k]['t'] not in getattr(s.S, 'keep', ()) else min(1, 2000 / max(w, h))
                idx[k] = A.add(max(16, int(w * q) // 4 * 4), max(16, int(h * q) // 4 * 4))
            A.pack()
            alpha = kind in ('cutout', 'foliage', 'decal'); lit = kind not in ('glow', 'add')
            for p in range(len(A.heights)):
                mine = [k for k in ks if A.items[idx[k]][2][0] == p]
                C = A.canvas(p, 4 if alpha else 3, 0.0 if not lit else 0.2); N = A.canvas(p, 3); N[...] = (0.5, 0.5, 1); O = A.canvas(p, 3); O[...] = (1, 0.7, 0)
                if alpha: C[..., 3] = 0
                peak = max([s.D[k]['e'] * max(s.D[k]['c']) for k in mine] or [1]) if not lit else 1
                anyn = False
                for k in mine:
                    d = s.D[k]; w, h, _ = A.items[idx[k]]; B = baked(d, w, h)
                    if not lit: B['c'] = B['c'] * (d['e'] * max(d['c']) / peak) / max(max(d['c']), 1e-4)
                    if alpha and B['o'] is None: B['o'] = np.ones((h, w), np.float32)
                    if not alpha: B['o'] = None
                    A.blit(C, idx[k], srgba(B))
                    if lit:
                        if not B['flat']: A.blit(N, idx[k], nrgb(B['n'])); anyn = True
                        A.blit(O, idx[k], orm_of(B))
                name = f'atlas_{kind}{p}'
                if lit:
                    x = dict(getattr(s.S, 'all', {})) if kind == 'opaque' else {}
                    if kind == 'foliage': x['wind'] = getattr(s.S, 'wind', 0.4)
                    x.update(s.S.opts.get(kind, {}))
                    mi = s.out.material(name, kind, c=C, n=rs(N, N.shape[1] // 2, N.shape[0] // 2) if anyn else None, orm=rs(O, O.shape[1] // 2, O.shape[0] // 2), q=76, **x)
                else: mi = s.out.material(name, 'add' if kind == 'add' else 'opaque', c=C, metal=0.0, emit=[peak * s.S.emitk] * 3, unlit=1, q=76, **s.S.opts.get(kind, {}))
                for k in mine:
                    _, u0, v0, du, dv = A.rect(idx[k]); s.plan[k] = ('atlas', mi, u0, v0, du, dv)

    def single(s, d):
        B = baked(d); kind = kind_of(d)
        if kind in ('glow', 'add'): return s.out.material(d['t'], 'add' if kind == 'add' else 'opaque', c=srgba(B), metal=0.0, emit=[d['e'] * s.S.emitk] * 3, unlit=1)
        return s.out.material(d['t'], kind, c=srgba(B), n=None if B['flat'] else nrgb(B['n']), orm=orm_of(B))

    def flats(s, keys):
        glow = [k for k in keys if kind_of(s.D[k]) in ('glow', 'add')]
        for kind in ('glow', 'add'):
            ks = [k for k in glow if kind_of(s.D[k]) == kind]
            if not ks: continue
            E = np.array([np.array(s.D[k]['c']) * s.D[k]['e'] for k in ks]); peak = float(E.max())
            n = int(math.ceil(math.sqrt(len(ks)))); C = np.zeros((n * 8, n * 8, 3), np.float32)
            for j in range(len(ks)): C[(j // n) * 8:(j // n) * 8 + 8, (j % n) * 8:(j % n) * 8 + 8] = lin2srgb(E[j] / peak)
            mi = s.out.material(f'flat_{kind}', 'add' if kind == 'add' else 'opaque', c=C, metal=0.0, emit=[peak * s.S.emitk] * 3, unlit=1, **s.S.opts.get('flat' + kind, {}))
            for j, k in enumerate(ks): s.plan[k] = ('flat', mi, (j % n + 0.5) / n, 1 - (j // n + 0.5) / n)
        for k in keys:
            if k in s.plan: continue
            d = s.D[k]; kind = kind_of(d)
            if kind == 'glass': s.plan[k] = ('own', s.out.material('glass', 'glass', d['c'], rough=0.05, metal=0.0, opacity=max(0.06, d['x']), two=1, **s.S.opts.get('glass', {})))
            elif kind == 'water': s.plan[k] = ('own', s.out.material('water', 'water', d['c'], rough=0.06, metal=0.0, **s.S.opts.get('water', {})))
            else: s.plan[k] = ('own', s.out.material('flat', kind, np.minimum(d['c'], 1), rough=d['r'], metal=d['m'], m1=1))

    def apply(s, g):
        """-> list of (material index, Geo2 with final UVs)."""
        plans = [s.plan.get(skey(canon(d))) for d in g.surfs]
        mid = np.array([p[1] if p else -1 for p in plans]); UV = g.UV.astype(np.float64).copy()
        comp = None
        for i, p in enumerate(plans):
            if not p or p[0] == 'own': continue
            sel = np.nonzero(g.S == i)[0]
            if not len(sel): continue
            uv = UV[sel]
            if p[0] == 'atlas': UV[sel] = np.c_[p[2] + np.clip(uv[:, 0], 0, 1) * p[4], p[3] + np.clip(uv[:, 1], 0, 1) * p[5]]
            elif p[0] == 'flat': UV[sel] = (p[2], p[3])
            else:
                if comp is None: comp = islands(g)
                _, cc = np.unique(comp[sel], return_inverse=True); n = cc.max() + 1
                lo = np.full((n, 2), 1e9); hi = np.full((n, 2), -1e9); np.minimum.at(lo, cc, uv); np.maximum.at(hi, cc, uv)
                ext = hi - lo; sw = ext[:, 1] > ext[:, 0]
                q = uv - lo[cc]; e = np.where(sw[:, None], ext[:, ::-1], ext); q = np.where(sw[cc][:, None], q[:, ::-1], q)
                k = np.minimum(1.0, 0.22 / np.maximum(e[:, 1], 1e-6))[cc]
                off = (lo[:, 0] * 0.37 + lo[:, 1] * 0.61) % 1
                UV[sel] = np.c_[(q[:, 0] * k + off[cc]) * 0.5, p[2] + q[:, 1] * k / 0.22 * p[3]]
        g = Geo2(g.P, g.N, UV, mid[g.S], g.I, [], g.C, **g.x)
        ts = g.S[g.I[:, 0]]
        return [(int(m), g.take(g.I[ts == m])) for m in np.unique(ts) if m >= 0]


# ------------------------------------------------------------------ lights and sky
def light_json(L):
    c = L['c']; c = c if isinstance(c, (int, float)) else r3(lightc(c), 4)
    o = dict(type=L['kind'], color=c, power=round(float(L['i']), 4))
    if L.get('rng'): o['range'] = round(float(L['rng']), 2)
    if L.get('shadow') is not None: o['shadow'] = bool(L['shadow'])
    if L.get('rad'): o['radius'] = round(float(L['rad']), 3)
    k = L['kind']
    if k == 'tube': o.update(a=r3(L['a']), b=r3(L['b']))
    else: o['pos'] = r3(L['p'])
    if k == 'spot':
        o.update(dir=r3(norm(L['d']), 4), cone=L['cone'])
        if L.get('inner'): o['inner'] = L['inner']
    if k == 'rect': o.update(u=r3(L['u'], 4), v=r3(L['v'], 4), dir=r3(norm(L['d']), 4)); o.pop('radius', None)
    if L.get('two'): o['two'] = True
    if L.get('live') or L.get('vol'): o['live'] = True
    if L.get('bake') is False: o['bake'] = False
    for a in ('flicker', 'vol', 'name'):
        if a in L: o[a] = L[a]
    return o


def emitter_lights(emit, k=1.0, cell=1.0, maxn=120):
    """Glowing surfaces become area lights, which bake without noise."""
    if not emit: return []
    cen, fn, ar, rad = [], [], [], []
    for m, d in emit:
        a, b, c = (m.P[m.I[:, j]] for j in range(3)); cr = np.cross(b - a, c - a); A_ = np.linalg.norm(cr, axis=1) / 2
        col = np.array(d['c']) * d['e'] * k * np.array(surf.info(d['t'])['avg'])
        cen.append((a + b + c) / 3); fn.append(cr / np.maximum(A_ * 2, 1e-12)[:, None]); ar.append(A_); rad.append(np.tile(col, (len(A_), 1)))
    cen, fn, ar, rad = map(np.concatenate, (cen, fn, ar, rad))
    ax = np.abs(fn).argmax(1); face = ax * 2 + (fn[np.arange(len(fn)), ax] > 0)
    while True:
        _, inv = np.unique(np.c_[np.floor(cen / cell).astype(int), face], axis=0, return_inverse=True); inv = inv.ravel()
        if inv.max() < maxn: break
        cell *= 1.4
    out = []
    for j in range(inv.max() + 1):
        q = inv == j; w = ar[q]; tot = w.sum()
        if tot < 1e-5: continue
        flux = (rad[q] * w[:, None]).sum(0)
        if flux.max() < 0.05: continue
        c = (cen[q] * w[:, None]).sum(0) / tot; n = norm((fn[q] * w[:, None]).sum(0)); u, v = baker.perp(n)
        h = max(math.sqrt(tot) / 2, 0.03); L = flux / (4 * h * h); pk = float(L.max())
        out.append(dict(type='rect', pos=r3(c + n * 0.05), u=r3(u * h, 4), v=r3(v * h, 4), dir=r3(n, 4), color=r3(L / pk, 4), power=round(pk, 3)))
    return out


def mask_of(g):
    ao = g.x.get('ao'); C = g.C
    if ao is None and C is None: return None
    M = np.tile([0, 0, 0, 1.0], (g.nv, 1))
    if ao is not None: M[:, 3] = 0.35 + 0.65 * np.clip(ao, 0, 1)
    if C is not None:
        if C.shape[1] == 4: M = C
        else: M[:, 1] = np.clip((1 - C.mean(1)) / 0.45, 0, 1)
    return M


def save(S, build=None, own=None, texmax=1024, budget=None):
    """Write the scene. build: 'fast' | 'full' | 'preview' also runs the bake."""
    t0 = time.time(); d = f'{OUTW}/{S.id}'; os.makedirs(d, exist_ok=True)
    chunks, emit = gather(S)
    out = Out(d)
    mats = Mats(S, out, chunks, own or getattr(S, 'own', 24), getattr(S, 'texmax', texmax), budget or getattr(S, 'budget', 4e6))
    shared = {}; hide = None; tris = 0
    for g, x, M, sk in chunks:
        if x.get('bake') == 'hidden':
            if hide is None: hide = out.material('hidden', 'opaque', (0.3, 0.3, 0.3), metal=0.0)
            out.mesh(hide, g.P, g.N, g.UV, g.I, **x); continue
        if sk and sk in shared:
            for mi in shared[sk]: out.w.node('i', mi, x, M)
            continue
        ids = []
        for mi, q in mats.apply(g):
            xx = dict(x); kind = out.w.g['materials'][mi]['extras']
            if kind.get('unlit') and xx.get('bake') == 'vertex': xx['bake'] = 'none'
            if kind['kind'] == 'glass' and xx.get('bake') in ('vertex', 'lightmap'): xx['bake'] = 'probe'
            if kind['kind'] == 'foliage' and xx.get('bake') == 'vertex' and not xx.get('tag'): xx['bake'] = 'probe'
            ids.append(out.mesh(mi, q.P, q.N, q.UV, q.I, None if sk else mask_of(q), M, **xx)); tris += len(q.I)
        if sk: shared[sk] = ids
    if not out.w.g['images']: del out.w.g['images'], out.w.g['textures']
    out.w.save(f'{d}/scene.glb')

    cfg = dict(S.cfg)
    L = [l for l in S.lights if l['i'] > 0]
    # the strongest lamps are offered to the renderer for highlights and volumetrics
    if not any(l.get('live') or l.get('vol') for l in L):
        pw = lambda l: l['i'] * (4 * np.linalg.norm(np.cross(l['u'], l['v'])) if l['kind'] == 'rect' else 1)
        for l in sorted([l for l in L if l.get('key') is not False and l['kind'] in ('point', 'spot')], key=lambda l: -pw(l))[:getattr(S, 'nlive', 12)]: l['live'] = True
    cfg['lights'] = [light_json(l) for l in L] + (emitter_lights(emit, getattr(S, 'autok', 1.0)) if getattr(S, 'autolight', True) else [])
    sun = S.env['sun']; spec = S.env['sky']
    if spec:
        spec = {k: v for k, v in spec.items() if k != 'share'}
        if sun and 'sun' not in spec: spec['sun'] = False if not spec.get('hdri') else True
        K = sky.build(spec)
        if K['sun'] is not None and not sun: sun = dict(d=list(map(float, K['sun'][0])), c=list(map(float, K['sun'][1])), ang=0.012)
        show = spec.get('show', True)
        img = K['show'] if show else K['light']
        if show and K['sun'] is not None:
            # the pipeline lights with the same image it shows, so keep the extracted sun out of it
            img = np.minimum(K['show'], np.percentile(K['light'], 99.9) * 3 * spec.get('showk', 1.0) + 1e-3)
        w = min(img.shape[1], spec.get('w', 2048)); img = rs(img, w, w // 2)
        gain = spec.get('showk', 1.0) if show else 1.0
        np.save(f'{d}/sky.npy', (img / gain).astype(np.float32))
        cfg['sky'] = dict(file=f'{d}/sky.npy', sun=False, show=show, width=w, clamp=spec.get('clamp', 60), **({'showGain': gain} if 'showk' in spec else {}), **spec.get('cfg', {}))
    if sun:
        c = np.array(sun['c']); pk = float(c.max()); cfg['sun'] = dict(dir=r3(sun['d'], 4), color=r3(c / pk, 4), power=round(pk, 4), angle=sun.get('ang', 0.012))
    A = np.array(S.L['areas'], float); lo, hi = A[:, :2].min(0), A[:, 2:].max(0)
    cfg['volume'] = r3(S.vol or (lo[0] - 1, 0, lo[1] - 1, hi[0] + 1, max(S.h, 3.5) if S.h else 6, hi[1] + 1))
    cfg['bake'] = dict(spp=S.spp, density=S.density, maxsize=S.lmmax, bounces=S.env['bounces'], bounce=S.env['bounce'], clamp=S.env['clamp'], ambient=list(S.env['amb']),
                       key=S.xkey, gain=S.xk, cell=S.volcell, vcell=max(0.1, S.cell * 0.7), exposeEmit=False, **({'exposure': S.exposure} if S.exposure else {}), **S.bake)
    if S.meta['probes']: cfg['reflections'] = S.meta['probes']
    if S.over: cfg['layout'] = S.over
    if S.meta.get('hide'): cfg['hide'] = S.meta['hide']
    if S.meta['spots']: cfg['extra']['spots'] = S.meta['spots']
    if getattr(S, 'wrap', 0): cfg['wrap'] = S.wrap
    if not cfg['shots']:
        for n in list(S.G['marks'])[:3]: S.spawnshot(n)
    json.dump(cfg, open(f'{d}/scene.json', 'w'), indent=0, default=lambda o: o.tolist() if hasattr(o, 'tolist') else float(o))
    credits(S, mats, d)
    log(f'{S.id}: {tris} unique tris, {len(out.w.g["materials"])} materials, {len(cfg["lights"])} lights, {time.time() - t0:.0f}s')
    build = build or os.environ.get('GR_BUILD')
    if build:
        subprocess.run([sys.executable, f'{PIPE}/build.py', S.id, *(['--fast'] if build == 'fast' else ['--preview'] if build == 'preview' else [])], check=True)
        if build != 'preview':
            dst = f'{ASSETS}/sets/{S.id}/CREDITS.md'; os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(f'{d}/CREDITS.md', dst)
    return d


def credits(S, mats, d):
    ph, acg = set(), set()
    for q in mats.D.values():
        t = q['t']; src = tex.L[t]['src'] if t in tex.L else surf.info(t).get('src', '')
        if src.startswith('ph:'): ph.add(src[3:])
        elif src.startswith('acg:'): acg.add(src[4:])
    for it in S.insts:
        src = kit.get(it.name).meta.get('src', '')
        if src.startswith('ph:'): ph.add(src[3:])
    if S.env['sky'] and S.env['sky'].get('hdri'): ph.add(S.env['sky']['hdri'])
    txt = f'# {S.id}: sources\n\n' + getattr(S, 'credits', '') + '\n'
    import pics
    if pics.USED: txt += 'Pictures: ' + '; '.join(pics.MAN[n]['src'] for n in sorted(pics.USED)) + '.\n\n'
    if ph: txt += 'CC0 textures, models and skies from Poly Haven (polyhaven.com): ' + ', '.join(sorted(ph)) + '.\n\n'
    if acg: txt += 'CC0 materials from ambientCG (ambientcg.com): ' + ', '.join(sorted(acg)) + '.\n\n'
    txt += 'Lettering set in openly licensed fonts from Google Fonts. Everything else was modelled and drawn for this game.\n'
    open(f'{d}/CREDITS.md', 'w').write(txt)
