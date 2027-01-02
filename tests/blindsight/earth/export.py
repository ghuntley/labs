# Writes an authored, baked set as a bsgeo pack for games/blindsight/js/gfx/earth/.
# Surfaces sharing a texture become one piece; tint, roughness and metalness ride on the vertices.
import os, json, math, glob, hashlib
import numpy as np, cv2
from scipy import ndimage
from common import *
import bsgeo, surf, tex, kit, geo, baker, lmap, sky, scene
from mesh import Geo2, concat
from geo import norm

GENERIC = {'plain', 'paint', 'plastic', 'worn', 'brushed', 'scuffed', 'rubber', 'ceramic', 'enamel', 'paper', 'galv', 'fiberglass'}
UNLIT = {'emit', 'screen', 'flick', 'pulse'}
LUMW = np.array([0.2126, 0.7152, 0.0722], np.float32)
HERO = set()          # tiling layers shipped at 1024
RES = {}              # per-layer override


def rs(a, w, h):
    if a.shape[1] == w and a.shape[0] == h: return a
    return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_LINEAR)


def rel(p): return os.path.relpath(p, ASSETS)


def ship_layer(name):
    """Tiling layer -> material fields. Normal xy and roughness share one image; height rides in a second."""
    i = surf.info(name); base = f'{OUT}/tex/{name}'
    res = RES.get(name, 1024 if name in HERO else min(512, i['res']))
    stamp = f'{WORK}/shipped/{name}'; key = f'{res}:{json.dumps(tex.L.get(name, {}), sort_keys=True)}:2'
    os.makedirs(f'{WORK}/shipped', exist_ok=True)
    e = dict(map=rel(base + '.webp'))
    hasH = bool(i.get('d')) and i['d'] >= 0.012
    if not (os.path.exists(base + '.webp') and os.path.exists(stamp) and open(stamp).read() == key):
        M = surf.maps(name); c = rs(M['c'], res, res)
        if 'o' in M: save_img(np.dstack([c, rs(M['o'], res, res)]), base + '.webp', 78, alpha_quality=80)
        else: save_img(c, base + '.webp', 76)
        n = min(res, 512); save_img(np.dstack([rs(M['n'], n, n) * 0.5 + 0.5, rs(M['r'], n, n)]), base + '_n.webp', 72)
        if hasH: save_img(np.repeat(rs(M['h'], 256, 256)[..., None], 3, 2), base + '_h.webp', 70)
        open(stamp, 'w').write(key)
    e['normalMap'] = rel(base + '_n.webp'); e['rmean'] = i['r']
    if hasH: e['heightMap'] = rel(base + '_h.webp'); e['depth'] = round(i['d'] / i['size'], 5)
    return e


def ship_detail():
    base = f'{OUT}/tex/detail'
    if not os.path.exists(base + '_n.webp'):
        a, b = surf.maps('worn'), surf.maps('scuffed')
        n = rs(a['n'] * 0.6 + b['n'] * 0.5, 256, 256); r = rs((a['r'] - a['r'].mean()) * 1.5 + (b['r'] - b['r'].mean()) + 0.5, 256, 256)
        save_img(np.dstack([n * 0.5 + 0.5, r]), base + '_n.webp', 75)
        # wear and grime noise for every surface
        from gentex import pnoise, blur
        S = 256; g = np.dstack([pnoise(S, 4, 11, 5), pnoise(S, 16, 12, 4), pnoise(S, (32, 4), 13, 3)])
        save_img(g, f'{OUT}/tex/grime.webp', 80)
    return dict(normalMap=rel(base + '_n.webp'), rmean=0.5)


class Atlas:
    """Packs the unique images of one set."""
    def __init__(s, name, names, alpha=False, mx=2048, cap=512):
        s.name, s.alpha, s.rect = name, alpha, {}
        dims = {}
        for n in names:
            i = surf.info(n); w, h = i['w'], i['h']; k = min(1, cap / max(w, h)); dims[n] = (max(32, int(w * k)), max(32, int(h * k)))
        while True:
            area = sum(w * h for w, h in dims.values())
            W = 256
            while W * W < area * 1.15 and W < mx: W *= 2
            W = max(W, max(w for w, h in dims.values()))
            x = y = rowh = 0; s.rect = {}
            for n, (w, h) in sorted(dims.items(), key=lambda q: (-q[1][1], q[0])):
                if x + w > W: x = 0; y += rowh; rowh = 0
                s.rect[n] = (x, y, w, h); x += w; rowh = max(rowh, h)
            H = 1 << max(6, math.ceil(math.log2(max(y + rowh, 1))))
            if H <= mx: break
            dims = {n: (max(32, int(w * 0.8)), max(32, int(h * 0.8))) for n, (w, h) in dims.items()}
        s.W, s.H = W, H
        C = np.full((H, W, 4 if alpha else 3), 0.0 if alpha else 0.5, np.float32); N = np.tile(np.float32([0.5, 0.5, 0.6]), (H // 2, W // 2, 1))
        s.flat = True
        for n, (x, y, w, h) in s.rect.items():
            M = surf.maps(n); i = surf.info(n); p = 2
            def put(D, a, x, y, w, h, p):
                a = rs(a, w - 2 * p, h - 2 * p); pad = ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2); D[y:y + h, x:x + w] = np.pad(a, pad, mode='edge')
            c = M['c']
            if alpha: c = np.dstack([c, M.get('o', np.ones(c.shape[:2], np.float32))])
            put(C, c, x, y, w, h, p)
            if not i.get('flat'): s.flat = False
            put(N, np.dstack([M['n'] * 0.5 + 0.5, M['r']]), x // 2, y // 2, w // 2, h // 2, 1)
        if alpha: C[..., :3] = surf.bleed(C[..., :3], C[..., 3], 0.1)
        s.base = f'{OUT}/tex/{name}'
        save_img(C, s.base + '.webp', 78, **({'alpha_quality': 80} if alpha else {}))
        if not s.flat: save_img(N, s.base + '_n.webp', 70)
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
    if m in ('glass', 'water'): return 'glass'
    if m in ('win', 'facade'): return m
    if m == 'back': return 'back:' + t
    if m in UNLIT or m == 'add':
        k = 'add' if m == 'add' else 'emit'
        return k if t in GENERIC else k + (':atlas' if i.get('atlas') else ':' + t)
    if m == 'decal': return 'decal'
    if m in ('cut', 'leaf'): return ('leaf' if m == 'leaf' else 'cut') + (':atlas' if i.get('atlas') else ':' + t)
    if d['e'] > 0.05: return 'lit' + ('' if t in GENERIC else (':atlas' if i.get('atlas') else ':' + t))
    if t in GENERIC: return 'detail'
    if i.get('atlas'): return 'atlas'
    return {'cloth': 'cloth:', 'wet': 'wet:', 'floor': 'floor:', 'terrain': 'terrain:'}.get(m, 'std:') + t


def enc(E): return u8(enc_hdr(E))


class Out:
    def __init__(s, name, S, G, B):
        s.name, s.S, s.G, s.B = name, S, G, B
        s.sc = bsgeo.Scene(name, indoor=bool(S.h)); s.sc.d['baked'] = {}
        for f in glob.glob(f'{OUT}/{name}.*') + glob.glob(f'{OUT}/tex/{name}_*.webp'): os.remove(f)
        s.used = set()
        # ---- gather every chunk of geometry with a reference to its light
        chunks = []   # (g, kind) ; g.x['li'] light sample index, 'lk' multiplier
        s.nlight = 0; s.spans = []
        if 'lm' in G:
            g, W, H = G['lm']; g = g.remap(np.arange(g.nv), g.I); g.x = dict(lm=g.x['lm'] / [W, H], lod=np.zeros(g.nv, np.uint8), g=np.zeros(g.nv, np.int32))
            chunks.append((g, 'lm'))
        if 'vl' in G:
            g, sp, sn = G['vl']; g = g.remap(np.arange(g.nv), g.I)
            g.x = dict(li=g.x['la'][:, 0].astype(np.int32), lj=g.x['la'][:, 1].astype(np.int32), lw=g.x['lw'], lk=np.ones(g.nv, np.float32), lod=g.x['lod'], g=g.x['g'])
            s.nvl = len(sp); s.nlight = len(sp); chunks.append((g, 'vl'))
        else: s.nvl = 0
        if 'nl' in G:
            g = G['nl']; g = g.remap(np.arange(g.nv), g.I); g.x = dict(lod=g.x['lod'], g=np.zeros(g.nv, np.int32)); chunks.append((g, 'nl'))
        # instances
        count = {}
        for it in S.insts: count[it.name] = count.get(it.name, 0) + 1
        s.inst = {}; s.imap = []
        for k, it in enumerate(S.insts):
            pc = kit.get(it.name); mode = B.inst_mode(it, pc)
            many = it.o.get('inst', count[it.name] >= getattr(S, 'instmin', 12) and not it.o.get('grp'))
            if many:
                s.inst.setdefault((it.name, it.o.get('lod', 0), bool(it.o.get('noshadow'))), []).append(it); s.imap.append(None); continue
            I = pc.lods[min(it.o.get('lodn', 0), len(pc.lods) - 1)]
            g = pc.g.take(I).xf(it.M)
            if it.o.get('tint'):
                t = lin(it.o['tint']); g.C = (g.C if g.C is not None else np.ones((g.nv, 3), np.float32)) * t
            if it.o.get('glow', 1) != 1 or not it.o.get('light', 1):
                f = it.o.get('glow', 1 if it.o.get('light', 1) else 0.04)
                g.surfs = [dict(q, e=q['e'] * f) if q['mode'] in UNLIT else q for q in g.surfs]
            ao = g.x['ao']; base = s.nlight
            if mode == 's':
                n = len(pc.sp); li, lj, lw = g.x['la'][:, 0] + base, g.x['la'][:, 1] + base, g.x['lw']
                lk = np.clip(0.35 + 0.65 * ao / np.maximum(pc.sao[g.x['la'][:, 0]], 0.1), 0.3, 1.25)
            else:
                n = 6; ax = np.abs(g.N).argmax(1); li = base + ax * 2 + (g.N[np.arange(g.nv), ax] > 0); lj = li; lw = np.zeros(g.nv, np.float32)
                lk = 0.3 + 0.7 * ao
            s.imap.append((base, n)); s.nlight += n
            g.x = dict(li=li.astype(np.int32), lj=lj.astype(np.int32), lw=lw.astype(np.float32), lk=lk.astype(np.float32), lod=np.full(g.nv, it.o.get('lod', 0), np.uint8), g=np.full(g.nv, G['gi'].get(it.o.get('grp'), 0), np.int32))
            chunks.append((g, 'vl'))
        # ---- atlases
        allsurf = [q for g, _ in chunks for q in g.surfs] + [q for (n, _, _) in s.inst for q in kit.get(n).g.surfs]
        op, al = set(), set()
        for q in allsurf:
            s.used.add(q['t']); k = klass(q)
            if k == 'atlas' or (k.endswith(':atlas') and k.split(':')[0] in ('emit', 'add', 'lit')): op.add(q['t'])
            elif k == 'decal' or k.endswith(':atlas'): al.add(q['t'])
        cap = getattr(S, 'atlascap', 512)
        s.A = Atlas(f'{name}_a', sorted(op), False, getattr(S, 'atlasmax', 2048), cap) if op else None
        s.D = Atlas(f'{name}_d', sorted(al), True, 2048, getattr(S, 'cutcap', 512)) if al else None
        s.mats = {}
        # ---- split into pieces
        s.pieces = []   # (index, li, lj, lw, lk)
        buckets = {}
        for g, kind in chunks:
            ks = [klass(q) for q in g.surfs]
            g = s.dress(g, ks)
            ts = g.S[g.I[:, 0]]; v0 = g.I[:, 0]
            kid = {k: i for i, k in enumerate(sorted(set(ks)))}; tk = np.array([kid[k] for k in ks])[ts]; inv = {i: k for k, i in kid.items()}
            key = tk * 100000 + g.x['g'][v0] * 10 + np.minimum(g.x['lod'][v0], 2)
            for kk in np.unique(key):
                k = inv[kk // 100000]; grp = (kk % 100000) // 10; lod = kk % 10
                c = g.take(g.I[key == kk]); kd = kind
                if k.split(':')[0] in ('emit', 'add', 'win', 'facade', 'back', 'glass'): kd = 'nl'
                elif k == 'decal': kd = 'vol'
                buckets.setdefault((k, kd, grp, lod), []).append(c)
        s.tris = 0
        for (k, kd, grp, lod), cs in sorted(buckets.items()):
            s.piece(k, kd, cs, G['groups'][grp - 1] if grp else None, lod)
        for (n, lod, nos), its in s.inst.items():
            pc = kit.get(n); ks = [klass(q) for q in pc.g.surfs]; g = s.dress(pc.g, ks)
            g.x = dict(srf=g.x['srf']); g.x['srf'] = g.x['srf'].copy()
            for k in sorted(set(ks)):
                sel = np.array([q == k for q in ks])
                I = g.I[sel[g.S[g.I[:, 0]]]]
                if not len(I): continue
                lods = [L[sel[g.S[L[:, 0]]]] for L in pc.lods[1:]]
                used = np.unique(np.concatenate([I.ravel()] + [L.ravel() for L in lods])); inv = np.full(g.nv, -1); inv[used] = np.arange(len(used))
                c = g.remap(used, inv[I]); m = s.mesh(c, k, 'vol'); m.lods = [(inv[L], np.zeros(len(L), int)) for L in lods if len(L)]
                kw = dict(lit='none' if k.split(':')[0] in ('emit', 'add', 'win', 'facade', 'back', 'glass') else 'volume')
                if lod: kw['detail'] = int(lod) + 1
                if nos: kw['cast'] = False
                s.sc.instance(m, f'i_{n}_{k}_{lod}', [it.M for it in its], **kw); s.tris += len(I) * len(its)
        s.sc.d['data']['props'] = len(S.insts) + getattr(S, 'props', 0)
        s.sc.d['data']['decals'] = sum(1 for p in S.parts if p.mat.mode == 'decal') + getattr(S, 'decals', 0)

    def dress(s, g, ks):
        """Per-vertex colour and surface parameters, UVs moved into the atlas."""
        n = len(g.surfs); C = np.zeros((n, 3), np.float32); P = np.zeros((n, 4), np.float32)
        g = g.remap(np.arange(g.nv), g.I); g.UV = g.UV.copy()
        for i, (q, k) in enumerate(zip(g.surfs, ks)):
            t = q['t']; info = surf.info(t); c = np.array(q['c'], np.float32); kind = k.split(':')[0]
            if t in GENERIC and t != 'plain': c = c * np.array(info['avg'])
            if kind in ('emit', 'add', 'back'): C[i] = c; P[i] = (min(q['e'] / 16, 1), 1 if q['mode'] == 'flick' else 0, 1 if q['mode'] == 'pulse' else 0, q['x'] if kind == 'back' else (0.5 if 0.65 < q['z'] < 0.85 else 1.0 if 0.85 <= q['z'] < 0.95 else 0.0))
            elif kind in ('win', 'facade'): C[i] = c; P[i] = (q['x'], q['y'], q['z'], min(q['e'] / 8, 1))
            elif kind == 'glass': C[i] = c; P[i] = (q['x'] if q['mode'] == 'glass' else 0.8, 0, 0, 1)
            elif kind == 'decal': C[i] = c; P[i] = (q['r'], 0, 0, q['x'])
            else:
                C[i] = c; r = q['r']
                if kind == 'atlas': r = 0.5 if q.get('rk') else min(1, r / max(info['r'], 0.05) / 2)
                ex = min(q['e'] / 4, 1) if kind == 'lit' else (q['z'] if kind == 'leaf' else q['x'])
                P[i] = (r, max(q['m'], 0), ex, 1)
            if k == 'atlas' or k.endswith(':atlas') or k == 'decal':
                A = s.D if (k == 'decal' or kind in ('cut', 'leaf')) else s.A; w = g.S == i; g.UV[w] = A.uv(t, g.UV[w])
            elif kind == 'detail' and q['tile']: g.UV[g.S == i] *= q['tile']
        g.C = C[g.S] * (g.C if g.C is not None else 1); g.x['srf'] = P[g.S]
        if 'lk' in g.x and g.C is not None: pass
        return g

    def material(s, k):
        if k in s.mats: return k
        kind, _, t = k.partition(':')
        d = dict(family='earth', mode=kind, vertexColors=True)
        if kind == 'detail': d.update(ship_detail())
        elif kind == 'atlas': d.update(s.A.fields())
        elif kind == 'decal': d.update(s.D.fields(), kind='decal')
        elif t == 'atlas': d.update((s.D if kind in ('cut', 'leaf') else s.A).fields())
        elif t and kind == 'back':
            f = f'{OUT}/tex/{t}.webp'; save_img(surf.maps(t)['c'], f, 80); d.update(map=rel(f), repeat=False)
        elif t: d.update(ship_layer(t))
        if kind in ('win', 'facade'):
            import art2; d['rooms'] = art2.rooms_atlas()
        if kind in ('emit', 'add', 'win', 'facade', 'back'):
            d.pop('normalMap', None); d.pop('heightMap', None); d.pop('depth', None); d.pop('rmean', None)
            d['kind'] = {'back': 'backdrop', 'win': 'emissive', 'facade': 'emissive'}.get(kind, 'emissive')
            if kind == 'add': d['additive'] = True
        if kind in ('cut', 'leaf'): d['kind'] = 'cutout' if kind == 'cut' else 'foliage'; d.pop('normalMap', None)
        if kind == 'glass': d.update(kind='glass', opacity=0.2)
        if kind in ('decal',): d.pop('normalMap', None)
        if t and t != 'atlas': d['avg'] = surf.info(t)['avg']
        d.update(getattr(s.S, 'matover', {}).get(k, {}))
        s.sc.d['materials'][k] = d; s.mats[k] = d
        return k

    def mesh(s, g, k, kd):
        s.material(k); kind = k.split(':')[0]
        I, order = baker.optimize(g.I, g.nv)
        if kd == 'vol' and len(order) < g.nv: I, order = g.I, np.arange(g.nv)
        C = g.C[order]; a = dict(nrm=g.N[order], uv=g.UV[order])
        a['col'] = np.sqrt(np.clip(C / 2, 0, 1))
        a['mask'] = g.x['srf'][order]
        if kd == 'lm': a['uv1'] = g.x['lm'][order]
        uv = a['uv'].astype(np.float64)
        if kind not in ('atlas', 'decal', 'win', 'facade', 'back') and not k.endswith(':atlas'): uv = uv - np.floor(uv.min(0))
        a['uv'] = uv
        m = bsgeo.Mesh(g.P[order], I, k, **a); m.order = order
        return m

    def piece(s, k, kd, cs, tag, lod):
        keys = {'lm': ['lm', 'srf'], 'vl': ['li', 'lj', 'lw', 'lk', 'srf']}.get(kd, ['srf'])
        off = np.cumsum([0] + [c.nv for c in cs[:-1]])
        g = Geo2(np.concatenate([c.P for c in cs]), np.concatenate([c.N for c in cs]), np.concatenate([c.UV for c in cs]), np.zeros(sum(c.nv for c in cs)),
                 np.concatenate([c.I + o for c, o in zip(cs, off)]), [], np.concatenate([c.C for c in cs]), **{q: np.concatenate([c.x[q] for c in cs]) for q in keys})
        if kd == 'vl': g.C = g.C * np.minimum(g.x['lk'], 1.25)[:, None]
        if tag and tag in getattr(s.S, 'pivots', {}):
            pv = np.array(s.S.pivots[tag], np.float32); g.P = g.P - pv
        m = s.mesh(g, k, kd); s.tris += len(g.I)
        kw = dict(lit={'lm': 'map', 'vl': 'vertex', 'vol': 'volume', 'nl': 'none'}[kd])
        if tag: kw['tag'] = tag
        if lod: kw['detail'] = int(lod) + 1
        if k.split(':')[0] in ('decal', 'glass', 'emit', 'add', 'win', 'facade', 'back'): kw['cast'] = False
        M = geo.T(*s.S.pivots[tag]) if tag and tag in getattr(s.S, 'pivots', {}) else None
        idx = len(s.sc.d['pieces']); s.sc.add(m, M=M, **kw)
        if kd == 'vl':
            o = m.order; s.pieces.append((idx, g.x['li'][o], g.x['lj'][o], g.x['lw'][o]))

    # ------------------------------------------------------------------ lighting
    def variant(s, v, S, R, X):
        B, G = s.B, s.G; base = f'{OUT}/{s.name}.{v}'; knee = getattr(S, 'knee', 5.0); sun = R['sun']
        pk = bsgeo.Pack(kind='earthlit', bind={}, lightmaps=[])
        if 'lm' in G:
            E, dv, sv, near = B.finish_lm(S, G, R, X)
            def flat(a):
                sm = cv2.resize(a, None, fx=0.125, fy=0.125, interpolation=cv2.INTER_AREA); mk = cv2.resize(near.astype(np.float32), (sm.shape[1], sm.shape[0])) > 0.5
                return np.where(near[..., None] if a.ndim == 3 else near, a, lmap.pushpull(sm, mk).repeat(8, 0).repeat(8, 1)[:a.shape[0], :a.shape[1]])
            sc = float(max(1.0, np.percentile(E[near], 99.9) / 12))
            save_img(enc_hdr(flat(E) / sc), base + '_lm.webp', 88); H, W = E.shape[:2]
            d = flat(dv) * 0.5 + 0.5
            if sun: d = np.dstack([d, flat(sv)])
            else: d = cv2.resize(d, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            save_img(d, base + '_ld.webp', 82, **({'alpha_quality': 80} if sun else {}))
            pk.meta['lightmaps'].append(dict(map=rel(base + '_lm.webp'), dir=rel(base + '_ld.webp'), scale=round(sc, 4), sun=bool(sun)))
            for i, p in enumerate(s.sc.d['pieces']):
                if p['lit'] == 'map': pk.meta['bind'][i] = dict(map=0)
        # vertex samples
        V = np.zeros((max(s.nlight, 1), 7), np.float32); V[:, 6] = 1
        if 'vl' in G:
            g, sp, sn = G['vl']; o = B.fix_invalid(sp, sn, R['vl'], R['vl'][:, 11] > 0.3)
            V[:s.nvl] = np.c_[B.rolloff((o[:, 0:3] + B.smooth_pts(sp, sn, o[:, 3:6], S.cell * 1.2)) * X, knee), B.smooth_pts(sp, sn, B.dirvec(o), S.cell), o[:, 10]]
        if len(R['is']):
            P, N = [], []
            for it, (k, a, n) in zip(S.insts, R['spans']):
                if k == 's': pc = kit.get(it.name); P.append(geo.tp(it.M, pc.sp)); N.append(norm(pc.sn @ np.linalg.inv(it.M[:3, :3])))
            P, N = np.concatenate(P), np.concatenate(N); o = B.fix_invalid(P, N, R['is'], R['is'][:, 11] > 0.35)
            for it, (k, a, n), im in zip(S.insts, R['spans'], s.imap):
                if k != 's' or im is None: continue
                pc = kit.get(it.name); sl = slice(a, a + n); q = o[sl]; r = float(max(pc.size)) * float(np.linalg.norm(it.M[:3, 0])) / 5
                W_ = np.c_[q[:, 0:6], B.dirvec(q), q[:, 10]]; W2 = B.smooth_pts(P[sl], N[sl], W_, max(r, 0.08), 6)
                V[im[0]:im[0] + n] = np.c_[B.rolloff(((W_[:, :3] + W2[:, :3]) / 2 + W2[:, 3:6]) * X, knee), W2[:, 6:9], (W_[:, 9] + W2[:, 9]) / 2]
        if len(R['ip']):
            sh = B.sh_of(R['ip'], X)
            for (k, a, n), im in zip(S.insts, R['spans']):
                if k != 'p' or im is None: continue
                h = sh[a]; dom = h[1:] @ LUMW; dom = dom / max(np.linalg.norm(dom), 1e-5) * min(1, np.linalg.norm(dom) / max(h[0] @ LUMW, 1e-5))
                for ax in range(3):
                    for sg in (0, 1): V[im[0] + ax * 2 + sg] = [*B.rolloff(np.maximum(h[0] + h[1 + ax] * (1 if sg else -1), 0), knee), *dom, R['ip'][a, 24]]
        if s.pieces:
            # compact table of the samples in use
            allidx = np.unique(np.concatenate([np.r_[a, b] for _, a, b, _ in s.pieces])); rm = np.zeros(len(V), np.int64); rm[allidx] = np.arange(len(allidx))
            T = V[allidx]; pk.add('le', enc(T[:, :3]).T.copy(), 'u1'); pk.add('ld', np.round(np.clip(T[:, 3:6], -1, 1) * 31).astype(np.int8).T.copy(), 'i1')
            if sun: pk.add('ls', u8(T[:, 6]), 'u1')
            li = np.concatenate([rm[a] for _, a, _, _ in s.pieces]); lj = np.concatenate([rm[b] for _, _, b, _ in s.pieces]); lw = np.concatenate([w for *_, w in s.pieces])
            # the mapping is the same for every look, so it lives in the geometry pack
            if not hasattr(s, 'lmap'):
                s.lmap = (li, lj - li, lw); s.sc.d['data']['vl'] = [[i, len(a)] for i, a, _, _ in s.pieces]
        # volume
        dims, gp, o = R['grid']; o = B.fix_invalid(gp, np.zeros_like(gp), o, o[:, 25] > 0.15)
        sh = B.sh_of(o, X); shp = (dims[2], dims[1], dims[0])
        sh = ndimage.gaussian_filter(sh.reshape(*shp, 12), (0.5, 0.5, 0.5, 0)).reshape(-1, 4, 3)
        c0 = B.rolloff(sh[:, 0], knee); sh = sh * (c0.sum(1) / np.maximum(sh[:, 0].sum(1), 1e-6))[:, None, None]
        step = float(R['step']); pk.meta['volume'] = dict(min=r3(R['vol'][:3] + step / 2), step=round(step, 4), dims=[int(q) for q in dims])
        pk.add('vc', enc(sh[:, 0]).T.copy(), 'u1')
        pk.add('vd', np.round(np.clip(sh[:, 1:] / np.maximum(sh[:, :1], 1e-4) / 2, -1, 1) * 63).astype(np.int8).reshape(-1, 9).T.copy(), 'i1')
        if sun: pk.add('vs', u8(o[:, 24]), 'u1')
        # key lights
        keys, lights = [], []
        for i, l in enumerate(R['lights'][:R['nlights']]):
            l = np.array(l); t = int(l[0]); c = l[4:7] * X; p = l[1:4]; src = S.lights[i]
            area = 4 * np.linalg.norm(np.cross(l[12:15], l[16:19])) if t == 2 else 1; power = c * area; pkc = max(float(power.max()), 1e-6)
            L = dict(type=['point', 'spot', 'area', 'tube'][t], pos=r3(p), color=r3(power / pkc), intensity=round(pkc / area, 3), range=round(float(l[7]), 1), mode='baked', id=f'l{i}')
            if t in (1, 2): L['dir'] = r3(l[8:11])
            if t == 1: L['angle'] = round(math.acos(np.clip(l[15], -1, 1)), 3); L['penumbra'] = 0.5
            if t == 2: L['size'] = r3([2 * np.linalg.norm(l[12:15]), 2 * np.linalg.norm(l[16:19])]); L['up'] = r3(norm(l[16:19]))
            if t == 3: L['pos'] = r3(p - l[12:15]); L['to'] = r3(p + l[12:15])
            if src.get('rad'): L['radius'] = src['rad']
            lights.append(L)
            if src.get('key') is False: continue
            keys.append((float(power @ LUMW) * (8 if src.get('key') else 1), dict(p=r3(p, 2), c=r3(power, 3), r=round(min(float(l[7]), 30), 1))))
        keys.sort(key=lambda q: -q[0]); pk.meta['keys'] = [q for _, q in keys[:getattr(S, 'maxkeys', 8)]]
        var = dict(lights=lights, look=S.meta['look'], data=dict(S.meta['data'], fx=S.meta['fx'], extras=S.meta['extras'], emitK=getattr(S, 'emit_show', 1.0)), fx=S.meta['emit'], sun=None, sky=None)
        if S.meta.get('hide'): var['hide'] = S.meta['hide']
        if sun:
            c = np.array(sun['c']) * X; m = float(c.max()); var['sun'] = dict(dir=r3(sun['d'], 4), color=r3(c / m), intensity=round(m, 3))
        if R['sky'] is not None:
            im = R['sky']['light'] * X; h = im.shape[0]
            var['sky'] = dict(zenith=r3(im[:h // 6].mean((0, 1))), horizon=r3(im[h * 2 // 5:h // 2].mean((0, 1))), ground=r3(im[h * 3 // 4:].mean((0, 1))), intensity=1.0)
        # reflection probe
        pr = S.meta['probes']
        if not pr:
            a = max(S.L['areas'], key=lambda a: (a[2] - a[0]) * (a[3] - a[1])); h = S.h or 12; pd = getattr(S, 'pad', 0)
            pr = [dict(p=[(a[0] + a[2]) / 2, min(1.6, h / 2), (a[1] + a[3]) / 2], box=[a[0] - pd, 0, a[1] - pd, a[2] + pd, h, a[3] + pd] if S.h else None)]
        pano = R['B'].pano(pr[0]['p'], 256, 128, 24) * X
        pano = np.minimum(np.nan_to_num(pano), 24); pano = baker.denoise(pano.astype(np.float32))
        save_img(enc_hdr(np.maximum(pano, 0) / 2), base + '_env.webp', 85)
        pk.meta['probe'] = dict(map=rel(base + '_env.webp'), scale=2, pos=r3(pr[0]['p']), box=r3(pr[0]['box']) if pr[0]['box'] else None)
        if not s.sc.d['probes']: s.sc.probe(r3(pr[0]['p']), r3(pr[0]['box']) if pr[0]['box'] else [])
        pk.save(base + '.lit.bin')
        s.sc.d['variants'][v] = var; s.sc.d['baked'][v] = rel(base + '.lit.bin')
        if 'default' not in s.sc.d['baked']:
            s.sc.d['baked']['default'] = rel(base + '.lit.bin'); s.sc.d['lights'] = lights; s.sc.d['sun'] = var['sun']; s.sc.d['sky'] = var['sky']

    def save(s):
        def extra(pk):
            if hasattr(s, 'lmap'):
                li, lj, lw = s.lmap; big = li.max() > 65535
                pk.add('li', li, 'u4' if big else 'u2'); pk.add('lj', np.clip(lj, -32000, 32000), 'i2'); pk.add('lw', u8(lw * 2), 'u1')
        s.sc.save(f'{OUT}/{s.name}.bin', extra)
        print(f'[build] {s.name}: {len(s.sc.d["pieces"])} pieces, {s.tris} tris', flush=True)
        os.makedirs(f'{WORK}/used', exist_ok=True)
        srcs = set()
        for t in s.used:
            i = surf.info(t); q = i.get('src') or tex.L.get(t, {}).get('src')
            if q and not q.startswith('gen'): srcs.add(q)
        for it in s.S.insts:
            q = kit.get(it.name).meta.get('src')
            if q: srcs.add(q)
        json.dump(sorted(srcs), open(f'{WORK}/used/{s.name}.json', 'w'))


def index():
    have = {}
    for id, (g, vs) in scene.PLACES.items():
        for v in vs:
            for n in (id, f'{id}_{v}'):
                if os.path.exists(f'{OUT}/{n}.bin'):
                    head, _ = bsgeo.load(f'{OUT}/{n}.bin')
                    if v in head.get('baked', {}): have[f'{g}.{v}'] = n
    open(f'{GAME}/js/gfx/earth/built.js', 'w').write('// Generated by tests/blindsight/earth/build.py: the baked sets that exist.\nexport const BUILT = ' + json.dumps(have, indent=1) + ';\n')
