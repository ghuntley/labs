# Writes an authored set as a bsgeo.Scene for the light baker (tests/blindsight/light) and games/blindsight/js/gfx/earth/.
# Surfaces sharing a texture become one piece; tint, roughness and metalness ride on the vertices.
import os, sys, json, math, glob
import numpy as np, cv2
from common import *
import bsgeo, surf, tex, kit, geo, baker, scene
from mesh import Geo2, flatten, clean
from geo import norm, subdivide
sys.path.append(os.path.join(HERE, '..', 'light'))

GENERIC = {'plain', 'paint', 'plastic', 'worn', 'brushed', 'scuffed', 'rubber', 'ceramic', 'enamel', 'paper', 'galv', 'fiberglass'}
UNLIT = {'emit', 'screen', 'flick', 'pulse'}
NOLIGHT = ('emit', 'add', 'win', 'facade', 'back', 'glass')
HERO = set()          # tiling layers shipped at 1024
RES = {}              # per-layer override
ORGANIC = {'plaster', 'plaster2', 'stucco', 'concrete', 'concrete2', 'cfloor', 'cfloor2', 'polish', 'grass', 'grass2', 'soil', 'asphalt', 'asphalt2', 'sand', 'gravel', 'rock', 'oldplaster', 'grime', 'carpet', 'dirt', 'mulch'}
RELIEF = {'brick', 'brick2', 'pbrick', 'boardform', 'cblock', 'cpanels', 'precast', 'ribbed', 'slats', 'fluted', 'paving', 'pavement', 'pavers', 'cobble', 'gravel', 'mulch', 'chips', 'tufted', 'wainscot', 'cladding', 'seams', 'clean'}


def rs(a, w, h):
    if a.shape[1] == w and a.shape[0] == h: return a
    return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_LINEAR)
def rel(p): return os.path.relpath(p, ASSETS)


def ship_layer(name):
    """Tiling layer. Normal xy and roughness share one image; the pbr family also reads a small roughness image."""
    i = surf.info(name); base = f'{OUT}/tex/{name}'
    res = RES.get(name, 1024 if name in HERO else min(512, i['res']))
    stamp = f'{WORK}/shipped/{name}.json'; key = f'{res}:{json.dumps(tex.L.get(name, {}), sort_keys=True)}:3'
    os.makedirs(f'{WORK}/shipped', exist_ok=True)
    if os.path.exists(base + '.webp') and os.path.exists(stamp):
        e = json.load(open(stamp))
        if e.pop('_') == key: return e
    M = surf.maps(name); c = rs(M['c'], res, res)
    if 'o' in M: save_img(np.dstack([c, rs(M['o'], res, res)]), base + '.webp', 78, alpha_quality=80)
    else: save_img(c, base + '.webp', 78)
    n = min(res, 512); save_img(np.dstack([rs(M['n'], n, n) * 0.5 + 0.5, rs(M['r'], n, n)]), base + '_n.webp', 74)
    o = 256; save_img(np.dstack([np.ones((o, o), np.float32), rs(M['r'], o, o), rs(M['m'], o, o)]), base + '_o.webp', 70)
    e = dict(map=rel(base + '.webp'), normalMap=rel(base + '_n.webp'), ormMap=rel(base + '_o.webp'), rmean=i['r'])
    if name in RELIEF and i.get('d') and 'h' in M:
        import relief
        f = relief.pack(M['h'], rel(base + '_h.webp'), round(max(i['d'] / i['size'], 0.008), 4), 256); f.pop('family'); e.update(f)
    json.dump(dict(e, _=key), open(stamp, 'w'))
    return e


def ship_detail():
    base = f'{OUT}/tex/detail_n.webp'
    if not os.path.exists(base):
        a, b = surf.maps('worn'), surf.maps('scuffed')
        n = rs(a['n'] * 0.6 + b['n'] * 0.5, 256, 256); r = rs((a['r'] - a['r'].mean()) * 1.5 + (b['r'] - b['r'].mean()) + 0.5, 256, 256)
        save_img(np.dstack([n * 0.5 + 0.5, r]), base, 75)
    return rel(base)


class Atlas:
    """Packs the unique images of one set."""
    def __init__(s, name, names, alpha=False, mx=2048, cap=512):
        dims = {}
        for n in names:
            i = surf.info(n); w, h = i['w'], i['h']; k = min(1, cap / max(w, h)); dims[n] = (max(32, int(w * k) // 4 * 4), max(32, int(h * k) // 4 * 4))
        while True:
            area = sum(w * h for w, h in dims.values()); W = 256
            while W * W < area * 1.15 and W < mx: W *= 2
            W = max(W, max(w for w, h in dims.values()))
            x = y = rowh = 0; s.rect = {}
            for n, (w, h) in sorted(dims.items(), key=lambda q: (-q[1][1], q[0])):
                if x + w > W: x = 0; y += rowh; rowh = 0
                s.rect[n] = (x, y, w, h); x += w; rowh = max(rowh, h)
            H = 1 << max(6, math.ceil(math.log2(max(y + rowh, 1))))
            if H <= mx: break
            dims = {n: (max(32, int(w * 0.8) // 4 * 4), max(32, int(h * 0.8) // 4 * 4)) for n, (w, h) in dims.items()}
        s.W, s.H = W, H
        C = np.full((H, W, 4 if alpha else 3), 0.0 if alpha else 0.5, np.float32); N = np.tile(np.float32([0.5, 0.5, 0.6]), (H // 2, W // 2, 1))
        s.flat = True
        def put(D, a, x, y, w, h, p):
            a = rs(a, w - 2 * p, h - 2 * p); D[y:y + h, x:x + w] = np.pad(a, ((p, p), (p, p), (0, 0)), mode='edge')
        for n, (x, y, w, h) in s.rect.items():
            M = surf.maps(n); i = surf.info(n); c = M['c']
            if alpha: c = np.dstack([c, M.get('o', np.ones(c.shape[:2], np.float32))])
            put(C, c, x, y, w, h, 2)
            if not i.get('flat'): s.flat = False
            put(N, np.dstack([M['n'] * 0.5 + 0.5, M['r']]), x // 2, y // 2, w // 2, h // 2, 1)
        if alpha: C[..., :3] = surf.bleed(C[..., :3], C[..., 3], 0.1)
        s.base = f'{OUT}/tex/{name}'
        save_img(C, s.base + '.webp', 78, **({'alpha_quality': 80} if alpha else {}))
        if not s.flat and not alpha: save_img(N, s.base + '_n.webp', 70)
        else: s.flat = True
    def uv(s, n, uv):
        x, y, w, h = s.rect[n]; p = 2.5; uv = np.clip(uv, 0, 1)
        return np.c_[(x + p + uv[:, 0] * (w - 2 * p)) / s.W, 1 - (y + p + (1 - uv[:, 1]) * (h - 2 * p)) / s.H]
    def fields(s):
        e = dict(map=rel(s.base + '.webp'), repeat=False, atlas=1)
        if not s.flat: e['normalMap'] = rel(s.base + '_n.webp')
        return e


def klass(d):
    """Which shipped material a surface belongs to."""
    m, t = d['mode'], d['t']; i = surf.info(t)
    if m == 'hide': return 'hide'
    if m in ('glass', 'water'): return 'glass'
    if m in ('win', 'facade'): return m
    if m == 'back': return 'back:' + t if t != 'plain' else 'back'
    at = ':atlas' if i.get('atlas') else ':' + t
    if m in UNLIT or m == 'add':
        k = 'add' if m == 'add' else 'emit'
        return k if t in GENERIC else k + at
    if m == 'decal': return 'decal'
    if m in ('cut', 'leaf'): return m + at
    if d['e'] > 0.05: return 'lit' + ('' if t in GENERIC else at)
    if t in GENERIC: return 'metal' if d['m'] > 0.5 else 'detail'
    if i.get('atlas'): return 'atlas'
    return {'cloth': 'cloth:', 'wet': 'wet:', 'floor': 'floor:', 'terrain': 'terrain:'}.get(m, 'std:') + t


def classify(p, d):
    mode = d['mode']
    if mode == 'hide': return 'hide'
    if mode in surf.UNLIT or mode == 'glass': return 'nl'
    if mode == 'decal': return 'vol'
    if p.lit == 'vol': return 'vol'
    if p.grp or p.lod: return 'vl'
    if p.lit in ('lm', 'vl'): return p.lit
    if mode in ('cut', 'leaf', 'water', 'mirror'): return 'vl'
    lo, hi = p.mesh.bounds(); ext = np.sort(hi - lo); area = p.mesh.area(); dens = len(p.mesh.I) / max(area, 1e-6)
    if ext[1] > 0.5 and area > 0.6 and dens < 400: return 'lm'
    if ext[2] > 3 and ext[1] > 0.25 and dens < 200: return 'lm'
    return 'vl'


def light(L, i):
    c = np.asarray(lightc(L['c']), float); m = max(c.max(), 1e-6); k = L['kind']
    o = dict(id=L.get('id') or f'l{i}', color=r3(c / m), intensity=round(float(L['i'] * m), 3))
    if k == 'point': o.update(type='point', pos=r3(L['p']), radius=round(L['rad'], 3))
    elif k == 'spot':
        inner = L.get('inner') if L.get('inner') is not None else L['cone'] * 0.5
        o.update(type='spot', pos=r3(L['p']), dir=r3(norm(L['d'])), angle=round(min(1.55, math.radians(L['cone'] / 2)), 3), penumbra=round(1 - inner / L['cone'], 2), radius=round(L['rad'], 3))
    elif k == 'rect':
        u, v = np.array(L['u']), np.array(L['v'])
        o.update(type='area', pos=r3(L['p']), dir=r3(norm(L['d'])), size=r3([2 * np.linalg.norm(u), 2 * np.linalg.norm(v)]), up=r3(norm(v)))
        if L.get('two'): o['twoSided'] = True
    else:
        o.update(type='tube', pos=r3(L['a']), to=r3(L['b']), radius=round(L['rad'], 3))
        if L.get('d') is not None: o.update(dir=r3(norm(L['d'])), focus=L.get('soft', 0.7))
    o['near'] = L.get('near', 0.3 if k == 'tube' else 0.25)
    if L.get('rng'): o['range'] = round(L['rng'], 1)
    if L.get('shadow') is False: o['shadow'] = False
    for a in ('key', 'clear', 'visible', 'volumetric', 'group', 'flicker', 'pulse', 'live', 'mode', 'tag'):
        if a in L: o[a] = L[a]
    return o


class Out:
    def __init__(s, name, S):
        s.name, s.S = name, S; gid, vs = scene.PLACES[S.id]
        s.sc = sc = bsgeo.Scene(gid, indoor=S.indoor)
        for f in glob.glob(f'{OUT}/{name}.*') + glob.glob(f'{OUT}/{name}_l*.webp') + glob.glob(f'{OUT}/tex/{name}_*.webp'): os.remove(f)
        s.used = set(); s.mats = {}; s.tris = 0
        groups = sorted({p.grp for p in S.parts if p.grp} | {i.o['grp'] for i in S.insts if i.o.get('grp')}); gi = {n: i + 1 for i, n in enumerate(groups)}
        buckets = {}
        for p in S.parts:
            d = surf.resolve(p.mat); kd = classify(p, d); m = p.mesh
            if kd == 'vl':
                lo, hi = m.bounds(); ext = (hi - lo).max()
                if ext > S.cell * 3 and len(m.I) < 4000 and m.C is None and d['mode'] not in ('cut', 'leaf'): m = subdivide(m, max(S.cell * 2.5, ext / 30))
            lmk = round(float(p.tag or 1.0), 2) if kd == 'lm' else 1.0
            buckets.setdefault((klass(d), kd, gi.get(p.grp, 0), min(p.lod, 2), lmk), []).append(geo.Part(m, p.mat))
        chunks = {k: [clean(flatten(v))] for k, v in buckets.items()}
        count = {}
        for it in S.insts: count[it.name] = count.get(it.name, 0) + 1
        inst = {}
        for it in S.insts:
            pc = kit.get(it.name)
            if it.o.get('inst', count[it.name] >= getattr(S, 'instmin', 10) and not it.o.get('grp')):
                inst.setdefault((it.name, it.o.get('lod', 0), bool(it.o.get('noshadow') or it.o.get('nocast')), it.o.get('tint')), []).append(it); continue
            I = pc.lods[min(it.o.get('lodn', 0), len(pc.lods) - 1)]; g = pc.g.take(I).xf(it.M)
            if it.o.get('tint'): g.C = (g.C if g.C is not None else np.ones((g.nv, 3), np.float32)) * lin(it.o['tint'])
            ks = [klass(q) for q in g.surfs]; ts = g.tri_s()
            for k in sorted(set(ks)):
                sel = np.array([q == k for q in ks])[ts]
                if not sel.any(): continue
                kd = 'nl' if k.split(':')[0] in NOLIGHT else 'vol' if k == 'decal' or it.o.get('lit') == 'vol' else 'vl'
                chunks.setdefault((k, kd, gi.get(it.o.get('grp'), 0), min(it.o.get('lod', 0), 2), 1.0), []).append(g.take(g.I[sel]))
        allsurf = [q for cs in chunks.values() for c in cs for q in c.surfs] + [q for (n, *_) in inst for q in kit.get(n).g.surfs]
        op, al = set(), set()
        for q in allsurf:
            s.used.add(q['t']); k = klass(q)
            if k == 'atlas' or (k.endswith(':atlas') and k.split(':')[0] in ('emit', 'add', 'lit')): op.add(q['t'])
            elif k == 'decal' or k.endswith(':atlas'): al.add(q['t'])
        s.A = Atlas(f'{name}_a', sorted(op), False, getattr(S, 'atlasmax', 2048), getattr(S, 'atlascap', 512)) if op else None
        s.D = Atlas(f'{name}_d', sorted(al), True, 2048, getattr(S, 'cutcap', 512)) if al else None
        for (k, kd, grp, lod, lmk), cs in sorted(chunks.items()):
            tag = groups[grp - 1] if grp else None
            cs = [s.dress(c, k) for c in cs if len(c.I)]
            if not cs: continue
            off = np.cumsum([0] + [c.nv for c in cs[:-1]])
            g = Geo2(np.concatenate([c.P for c in cs]), np.concatenate([c.N for c in cs]), np.concatenate([c.UV for c in cs]), np.zeros(sum(c.nv for c in cs)),
                     np.concatenate([c.I + o for c, o in zip(cs, off)]), [], np.concatenate([c.C for c in cs]), srf=np.concatenate([c.x['srf'] for c in cs]))
            M = None
            if tag in S.pivots: g.P = g.P - np.float32(S.pivots[tag]); M = geo.T(*S.pivots[tag])
            lit = {'lm': 'map', 'vl': 'vertex', 'vol': 'volume', 'nl': 'none', 'hide': 'occluder'}[kd]
            if tag and tag.startswith('sway') and lit == 'vertex': lit = 'volume'
            kw = dict(lit=lit)
            if kd == 'nl' and k.split(':')[0] == 'emit': kw['cast'] = True
            if tag: kw['tag'] = tag
            if lod: kw['detail'] = int(lod) + 1
            if lmk != 1: kw['density'] = lmk
            m = s.mesh(g, k, lit); s.tris += m.tris; sc.add(m, M=M, **kw)
        for (n, lod, nos, tint), its in inst.items():
            pc = kit.get(n); ks = [klass(q) for q in pc.g.surfs]
            for k in sorted(set(ks)):
                sel = np.array([q == k for q in ks]); I = pc.g.I[sel[pc.g.tri_s()]]
                if not len(I): continue
                lods = [L[sel[pc.g.S[L[:, 0]]]] for L in pc.lods[1:]]
                used = np.unique(np.concatenate([I.ravel()] + [L.ravel() for L in lods])); inv = np.full(pc.g.nv, -1); inv[used] = np.arange(len(used))
                c = s.dress(pc.g.remap(used, inv[I]), k)
                if tint: c.C = c.C * lin(tint)
                lit = 'none' if k.split(':')[0] in NOLIGHT else 'volume'
                m = s.mesh(c, k, lit, keep=True); m.lods = [(inv[L], np.zeros(len(L), int)) for L in lods if len(L)]
                kw = dict(lit=lit)
                if lod: kw['detail'] = int(lod) + 1
                if nos: kw['cast'] = False
                sc.instance(m, f'i_{n}_{k}_{lod}_{tint}', [it.M for it in its], **kw); s.tris += len(I) * len(its)
        if S.occ:
            o = geo.join(S.occ); sc.d['materials']['hide'] = dict(kind='occluder', avg=[0.3, 0.3, 0.3]); sc.add(bsgeo.Mesh(o.P, o.I, 'hide', nrm=o.N), lit='occluder')
        for pr in S.meta['probes']: sc.probe(r3(pr['p']), r3(pr['box']) if pr['box'] else [])
        if S.vol: sc.d['bounds'] = r3(S.vol)
        sc.d['bake'] = dict(layout=f'{gid}.{vs[0]}', autoLight=False, exposure='auto', target=0.5, exposureRange=[0.05, 20], knee=5.0, bounce=1.15,
                            maxSize=1024, maxPoints=14000, maxProbes=3500, webp=86, cams=S.meta['cams'])
        sc.d['data'] = dict(dressed=dict(props=len(S.insts) + S.props, decals=sum(1 for p in S.parts if p.mat.mode == 'decal') + S.decals))
        s.first = True

    def dress(s, g, k):
        """Per-vertex colour and surface parameters, UVs moved into the atlas."""
        n = len(g.surfs); C = np.ones((n, 3), np.float32); P = np.tile(np.float32([0.5, 0, 0, 1]), (n, 1))
        g = g.remap(np.arange(g.nv), g.I); g.UV = g.UV.copy(); kind = k.split(':')[0]
        for i in np.unique(g.S):
            q = g.surfs[i]; t = q['t']; info = surf.info(t); c = np.array(q['c'], np.float32)
            if t in GENERIC and t != 'plain': c = c * np.array(info['avg'])
            if kind in ('emit', 'add', 'back'):
                ch = 0.5 if 0.65 < q['z'] < 0.85 else 1.0 if 0.85 <= q['z'] < 0.95 else 0.0
                P[i] = (min(q['e'] / 16, 1), 1 if q['mode'] == 'flick' else 0, 1 if q['mode'] == 'pulse' else 0, ch)
            elif kind in ('win', 'facade'): P[i] = (q['x'], q['y'], q['z'], min(q['e'] / 8, 1))
            elif kind == 'glass': P[i] = (q['x'] if q['mode'] == 'glass' else 0.8, 0, 0, 1)
            elif kind == 'decal': P[i] = (q['r'], 0, 0, q['x'])
            else:
                r = q['r']
                if kind == 'atlas': r = 0.5 if q.get('rk') else min(1, r / max(info['r'], 0.05) / 2)
                ex = min(q['e'] / 4, 1) if kind == 'lit' else (q['z'] if kind == 'leaf' else q['x'])
                P[i] = (r, max(q['m'], 0), ex, 1)
            C[i] = c; w = g.S == i
            if k == 'atlas' or k.endswith(':atlas') or k == 'decal': g.UV[w] = (s.D if kind in ('cut', 'leaf', 'decal') else s.A).uv(t, g.UV[w])
            elif kind in ('detail', 'metal') and q['tile']: g.UV[w] *= q['tile']
        g.C = C[g.S] * (g.C if g.C is not None else 1); g.x = dict(srf=P[g.S])
        return g

    def material(s, k, pbr=False, rough=None):
        key = k + (f'|pbr{rough}' if pbr else '')
        if key in s.mats: return key
        kind, _, t = k.partition(':'); S = s.S
        if kind == 'hide': d = dict(kind='occluder', avg=[0.3, 0.3, 0.3])
        elif pbr:
            L = dict(ship_layer(t)); rm = L.pop('rmean'); info = surf.info(t)
            d = dict(family='pbr', vertexColors=True, color=[2, 2, 2], roughness=round(min(3, rough / max(rm, 0.05)), 2), metalness=1.0 if info['m'] > 0 else 0.0,
                     macro=0.35, dirt=0.25, wear=0.3, age=0.3, imperfection=0.5, **L)
            if t in ORGANIC and 'heightMap' not in L: d['antiTile'] = 1
            if kind == 'cloth': d.update(sheen=0.5, wear=0)
            if kind == 'wet': d.update(wet=1, mask=True)
            d.update(getattr(S, 'pbr', {})); d.update(S.matover.get(t, {}))
        else:
            d = dict(family='earth', mode=kind, vertexColors=True, color=[2, 2, 2], roughness=0.6, metalness=1.0 if kind == 'metal' else 0.0)
            if kind in ('detail', 'metal'): d['normalMap'] = ship_detail()
            elif kind == 'atlas': d.update(s.A.fields())
            elif kind == 'decal': d.update(s.D.fields(), kind='decal')
            elif t == 'atlas': d.update((s.D if kind in ('cut', 'leaf') else s.A).fields())
            elif t and kind == 'back':
                f = f'{OUT}/tex/{t}.webp'; save_img(surf.maps(t)['c'], f, 80); d.update(map=rel(f), repeat=False)
            elif t:
                L = ship_layer(t); d.update(map=L['map'], normalMap=L['normalMap'], rmean=L['rmean'])
                if t in ORGANIC: d['antiTile'] = 1
            if kind in ('emit', 'add', 'win', 'facade', 'back'):
                for a in ('normalMap', 'rmean', 'roughness', 'metalness', 'antiTile'): d.pop(a, None)
                d.update(kind='backdrop' if kind in ('back', 'facade', 'win') else 'emissive', emissive=[2, 2, 2], emissiveIntensity=1.5, bake=0)
                if kind == 'add': d['additive'] = True
                if kind in ('win', 'facade'):
                    import art2; d['rooms'] = art2.rooms_atlas()
            if kind in ('cut', 'leaf'): d['kind'] = 'cutout' if kind == 'cut' else 'foliage'; d.pop('normalMap', None); d['doubleSide'] = True
            if kind == 'glass': d.update(kind='glass', opacity=0.2)
            if kind == 'terrain': d['map2'] = ship_layer(S.terrain2)['map']; d['normal2'] = ship_layer(S.terrain2)['normalMap']
            d.update(S.matover.get(k, {}))
        s.sc.d['materials'][key] = d; s.mats[key] = d
        return key

    def mesh(s, g, k, lit, keep=False):
        kind, _, t = k.partition(':')
        pbr = lit == 'map' and kind in ('std', 'floor', 'wet', 'cloth') and getattr(s.S, 'usepbr', True)
        if pbr: name = s.material(k, True, round(float(np.median(g.x['srf'][:, 0])), 1) or 0.1)
        else: name = s.material(k)
        if keep: I, o = g.I, np.arange(g.nv)
        else: I, o = baker.optimize(g.I, g.nv)
        uv = g.UV[o].astype(np.float64)
        if kind not in ('atlas', 'decal', 'win', 'facade', 'back') and not k.endswith(':atlas'): uv = uv - np.floor(uv.min(0))
        a = dict(nrm=g.N[o], uv=uv, col=np.clip(g.C[o] / 2, 0, 1))
        if kind == 'hide': return bsgeo.Mesh(g.P[o], I, name, nrm=g.N[o])
        if pbr:
            if kind == 'wet':
                w = g.x['srf'][o, 2]; a['mask'] = np.c_[w * 0, w * 0, w, w * 0 + 1]
        else: a['srf'] = u8(g.x['srf'][o])
        return bsgeo.Mesh(g.P[o], I, name, **a)

    def variant(s, v, S):
        L = [light(l, i) for i, l in enumerate(S.lights) if l['i'] > 0]
        data = dict(S.meta['data'], fx=S.meta['fx'], extras=S.meta['extras'])
        if s.first:
            s.sc.d.update(lights=L, sun=S.env['sun'], sky=S.env['sky'], look=S.meta['look'], fx=S.meta['emit']); s.sc.d['data'].update(data); s.sc.d['bake'].update(S.bake)
            s.sc.d['data']['first'] = v; s.first = False
        else:
            e = dict(lights=L, sun=S.env['sun'], sky=S.env['sky'], look=S.meta['look'], data=dict(dict(vistas=[], talk={}), **data), fx=S.meta['emit'], bake=S.bake)
            if S.meta.get('hide'): e['hide'] = S.meta['hide']
            s.sc.variant(v, **e)

    def save(s):
        path = s.sc.save(f'{OUT}/{s.name}.bin')
        print(f'[build] {s.name}: {len(s.sc.d["pieces"])} pieces, {s.tris} tris', flush=True)
        os.makedirs(f'{WORK}/used', exist_ok=True); srcs = set()
        for t in s.used:
            q = surf.info(t).get('src') or tex.L.get(t, {}).get('src')
            if q and not q.startswith('gen'): srcs.add(q)
        for it in s.S.insts:
            q = kit.get(it.name).meta.get('src')
            if q: srcs.add(q)
        json.dump(sorted(srcs), open(f'{WORK}/used/{s.name}.json', 'w'))
        return path


def index():
    have = {}
    for id, (g, vs) in scene.PLACES.items():
        for v in vs:
            for n in (id, f'{id}_{v}'):
                if os.path.exists(f'{OUT}/{n}.bin'):
                    head, _ = bsgeo.load(f'{OUT}/{n}.bin'); b = head.get('baked') or {}
                    key = 'default' if head['data'].get('first') == v else v
                    if key in b: have[f'{g}.{v}'] = [n, key]
    open(f'{GAME}/js/gfx/earth/built.js', 'w').write('// Generated by tests/blindsight/earth/build.py: the baked sets that exist.\nexport const BUILT = ' + json.dumps(have, indent=1) + ';\n')
    credits()


def credits():
    """Lists every CC0 source behind the shipped sets and drops textures nothing uses."""
    db = os.path.join(HERE, 'sources.json'); have = json.load(open(db)) if os.path.exists(db) else {}
    for f in glob.glob(f'{WORK}/used/*.json'): have[os.path.basename(f)[:-5]] = json.load(open(f))
    have = {k: v for k, v in sorted(have.items()) if os.path.exists(f'{OUT}/{k}.bin')}
    json.dump(have, open(db, 'w'), indent=0)
    import re
    ref = set()
    for f in glob.glob(f'{OUT}/*.bin'):
        if not f.endswith('.lit.bin'): ref |= set(re.findall(r'earth/tex/([\w.]+)', json.dumps(bsgeo.load(f)[0])))
    for f in glob.glob(f'{OUT}/tex/*'):
        if os.path.basename(f) not in ref: os.remove(f)
    allsrc = sorted({s for v in have.values() for s in v})
    L = ['Blindsight: places on Earth', '', 'Built by tests/blindsight/earth/. Geometry, procedural textures, screens and decals are original work made for this game.',
         'Backdrops, paintings, rugs and window interiors were made with an image generation tool for this game.', '']
    for pre, title in (('ph:', 'Poly Haven (https://polyhaven.com), CC0 1.0:'), ('acg:', 'ambientCG (https://ambientcg.com), CC0 1.0:')):
        L += [title] + ['  ' + s[len(pre):] for s in allsrc if s.startswith(pre)] + ['']
    open(f'{OUT}/CREDITS.txt', 'w').write('\n'.join(L))
