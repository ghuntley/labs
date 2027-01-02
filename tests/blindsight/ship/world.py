"""Turns an authored set into a bsgeo.Scene for the light baker (tests/blindsight/light) and games/blindsight/js/gfx/ship."""
import math, time, os, contextlib, subprocess, sys, glob
import numpy as np
from common import *
import model as kit, tools, bsgeo
from model import G, EMIT, ATLAS, STD, OPAQUE, DECAL, GLASS, CUT, HIDE, CH
from shape3 import norm, A

def log(*a): print('[ship]', *a, flush=True)

# Materials as the baker and the loader see them. The runtime draws the first three with one shader.
MATERIALS = {
    'surf': dict(family='ship', vertexColors=True, roughness=0.5, metalness=0.0, avg=[0.95, 0.95, 0.95]),
    'metal': dict(family='ship', vertexColors=True, roughness=0.35, metalness=1.0, avg=[0.9, 0.9, 0.9]),
    'emit': dict(family='ship', kind='emissive', vertexColors=True, emissive=[1, 1, 1], emissiveIntensity=3.0, bake=0),
    'two': dict(family='ship', vertexColors=True, roughness=0.8, metalness=0.0, doubleSide=True),
    'decal': dict(family='ship', kind='decal', vertexColors=True, map='ship/atlas.webp'),
    'glass': dict(family='ship', kind='glass', vertexColors=True),
    'hide': dict(kind='occluder', avg=[0.2, 0.2, 0.2]),
}
def lc(c): return np.asarray(lightc(c), float)


class Set(G):
    def __init__(s, id, layout, bounds):
        super().__init__(7); s.id = id; s.L = bsgeo.layout(layout); s.box6 = list(bounds)
        s.chan = {}; s.looks = {}; s.look = {}; s.data = {}; s.fx = []; s.extras = []; s.probes = []; s.bake = {}
        s.zparts = {}; s.props = 0; s.decals = 0; s.zones = []; s.sky = None
    def channel(s, name, c, k=1.0, **anim): s.chan[name] = dict(c=lc(c), k=k, anim=anim)
    def region(s, name, z0, z1, sees=None): s.zones.append(dict(name=name, z0=z0, z1=z1, **({'sees': sees} if sees else {})))
    @contextlib.contextmanager
    def inz(s, name, ch=None):
        n0 = len(s.parts); old = s.zone, s.ch; s.zone, s.ch = name, ch
        try: yield s
        finally:
            s.zone, s.ch = old; s.zparts.setdefault(name, []).extend(s.parts[n0:]); del s.parts[n0:]
    def variant(s, name, mix=None, **k):
        """mix: {channel: gain | (colour, gain) | dict(c=, k=, pulse=, flicker=)}"""
        s.looks[name] = dict(mix=mix or {}, **k)
    def probe(s, pos, box): s.probes.append((r3(pos), r3(box)))
    def items(s, m): return [i for i in s.L['items'] if i.get('m') == m and not i.get('prim') and not i.get('q')]
    def item(s, m, i=0): return s.items(m)[i]
    def on(s, it, dy=0.0, **k): return s.at(it['x'], it['y'] + dy, it['z'], it.get('ry', 0), **k)


def resolve(S, mix):
    out = {}
    for n, d in S.chan.items():
        c, k, anim = d['c'], d['k'], dict(d['anim']); v = mix.get(n, mix.get('*'))
        if isinstance(v, (int, float)): k *= v
        elif isinstance(v, tuple): c, k = lc(v[0]), v[1]
        elif isinstance(v, dict):
            if 'c' in v: c = lc(v['c'])
            k = v.get('k', k); anim.update({a: v[a] for a in ('pulse', 'flicker', 'live', 'group') if a in v})
        out[n] = (c, k, anim)
    return out


def describe(L, i, chans):
    c, k, anim = chans.get(L['g'], (np.ones(3), 1.0, {}))
    if L.get('c') is not None: c = lc(L['c'])
    inten = L['i'] * k
    if inten <= 1e-4: return None
    t = L['kind']; d = dict(type=t, pos=r3(L['p']), color=r3(c, 4), intensity=round(float(inten), 3), id=f'l{i}', group=anim.get('group', L['g']))
    for a in ('pulse', 'flicker', 'live'):
        if anim.get(a): d[a] = anim[a]
    if L.get('rng'): d['range'] = L['rng']
    if L.get('d') is not None: d['dir'] = r3(L['d'])
    if t == 'spot': d['angle'] = round(min(1.55, math.radians(L['cone'] / 2)), 3); d['penumbra'] = round(1 - L.get('inner', 0.5), 2)
    if t == 'tube':
        d['to'] = r3(L['to'])
        if L.get('d') is not None: d['focus'] = L.get('soft', 0.7)
    if t == 'area':
        u, v = A(L['u']), A(L['v']); d['size'] = r3([np.linalg.norm(u) * 2, np.linalg.norm(v) * 2]); d['up'] = r3(norm(v)); d.setdefault('dir', r3(norm(np.cross(u, v))))
        if L.get('two'): d['twoSided'] = True
    if 'rad' in L and t != 'area': d['radius'] = L['rad']
    if L.get('shadow') is False: d['shadow'] = False
    for a in ('clear', 'near', 'key', 'visible', 'volumetric', 'mode'):
        if a in L: d[a] = L[a]
    return d


# ------------------------------------------------------------------ meshes
def slot(m):
    if m.cls == OPAQUE:
        if m.mode == EMIT: return 'emit'
        if m.mode == STD and m.m >= 0.5: return 'metal'
        return 'surf'
    return {DECAL: 'decal', GLASS: 'glass', CUT: 'two', HIDE: 'hide'}[m.cls]


def build_mesh(parts, meta, ao=True, ground=True, remap=None):
    """Parts -> bsgeo.Mesh with colour and occlusion in `col` and surface parameters in `mask`."""
    parts = [p for p in parts if len(p.mesh.I)]
    if not parts: return None
    names, P, N, UV, C, K, I, T, F = [], [], [], [], [], [], [], [], []; o = 0
    for p in parts:
        m, mat = p.mesh, p.mat; n = len(m.P)
        if remap and mat.g == 'key': mat = mat.but(g=remap)
        sl = slot(mat)
        if sl not in names: names.append(sl)
        c, k = mat.bytes(); ext = np.sort(np.ptp(m.P, 0))
        fine = 2 if p.fine else 1 if (ext[1] < 0.03 and mat.mode != EMIT and mat.cls == OPAQUE) else 0
        cc = np.tile([*c, 255.0], (n, 1))
        if m.C is not None: cc[:, :3] *= m.C[:, :3]
        uv = m.UV if mat.rect is not None else m.UV - np.floor(m.UV.min(0))   # a small range keeps 16 bits precise
        P.append(m.P); N.append(m.N); UV.append(uv); C.append(cc); K.append(np.tile(k, (n, 1)))
        I.append(m.I + o); T.append(np.full(len(m.I), names.index(sl))); F.append(np.full(len(m.I), fine)); o += n
    P, N, UV, C, K, I, T, F = map(np.concatenate, (P, N, UV, C, K, I, T, F)); N = norm(N)
    ok = np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1) > 1e-10
    I, T, F = I[ok], T[ok], F[ok]
    C = C / 255.0
    solid = np.array([n in ('surf', 'metal', 'two', 'hide') for n in names])[T]
    if ao and solid.any():
        lo_, hi = P.min(0), P.max(0); ext = float((hi - lo_).max()); Q, J = P, I[solid]
        if ground and meta.get('ground', True) and abs(lo_[1]) < 0.06:
            e = ext * 2; Q = np.vstack([P, [[-e, -0.003, -e], [-e, -0.003, e], [e, -0.003, e], [e, -0.003, -e]]]); J = np.vstack([J, np.array([[0, 1, 2], [0, 2, 3]]) + len(P)])
        B = tools.Baker(Q, np.zeros_like(Q), np.zeros((len(Q), 2)), J, np.zeros(len(J)), [tools.bmat(flags=tools.M_TWO)])
        cen = P[I].mean(1); acc = np.zeros_like(P); cnt = np.zeros(len(P))
        for k in range(3): np.add.at(acc, I[:, k], cen); np.add.at(cnt, I[:, k], 1)
        to = acc / np.maximum(cnt, 1)[:, None] - P; l = np.linalg.norm(to, axis=1, keepdims=True)
        S_ = P + to / np.maximum(l, 1e-9) * np.minimum(l * 0.5, 0.025) + N * 0.003
        a = B.ao(S_, N, 32, meta.get('aor') or float(np.clip(ext * 0.25, 0.1, 0.5)))[:, 0]
        C[:, 3] = np.round(np.clip(a, 0, 1) * 31) / 31
    order = np.argsort(T, kind='stable'); I, T, F = I[order], T[order], F[order]
    used, inv = np.unique(I, return_inverse=True); I = inv.reshape(-1, 3)
    P, N, UV, C, K = P[used], N[used], UV[used], C[used], K[used] / 255.0
    mesh = bsgeo.Mesh(P, I, mat=T, materials=names, nrm=N, uv=UV, col=C, mask=K)
    if len(I) > 400 and not meta.get('nolod'):
        ext = max(float(np.ptp(P, 0).max()), 0.3); attr = np.c_[N, C[:, :3]].astype(np.float32)
        for lim, frac, err in ((2, 0.6, 0.006), (1, 0.35, 0.015)):
            li, lt = [], []
            for t in range(len(names)):
                sel = T == t; J = I[sel & (F < lim)]
                if not len(J): J = I[sel]
                tgt = int(sel.sum() * frac)
                if len(J) > max(tgt, 100) and names[t] in ('surf', 'metal', 'two'):
                    R = tools.simplify(P, J, tgt, attr, [0.5, 0.5, 0.5, 1, 1, 1], err / ext, 8)
                    if len(R) > 4: J = R
                li.append(J); lt.append(np.full(len(J), t))
            mesh.lods.append((np.concatenate(li), np.concatenate(lt)))
    return mesh


def export(S, name=None):
    t0 = time.time(); name = name or S.id
    sc = bsgeo.Scene(S.id, indoor=True, bounds=S.box6); sc.d['materials'] = dict(MATERIALS); sc.d['sky'] = S.sky
    tris = [0]
    def add(mesh, key, **kw):
        if mesh is None: return
        tris[0] += mesh.tris; sc.add(mesh, key, **kw)
    for z, parts in S.zparts.items():
        groups = {}
        for p in parts:
            sl = slot(p.mat)
            g = (sl, 0) if sl in ('decal', 'glass', 'hide') else ('map', p.lm) if p.lm and sl != 'emit' else ('vtx', 0)
            groups.setdefault(g, []).append(p)
        for (g, d), ps in groups.items():
            kw = dict(zone=z)
            if g == 'map': kw.update(lit='map', density=d); m = build_mesh(ps, {'nolod': True}, ao=False)
            elif g == 'hide': kw.update(lit='occluder'); m = build_mesh(ps, {'nolod': True}, ao=False)
            elif g == 'vtx': kw.update(lit='vertex'); m = build_mesh(ps, {'aor': 0.4}, ground=False)
            else: kw.update(lit='volume'); m = build_mesh(ps, {'nolod': True}, ao=False)
            add(m, f'{z}.{g}{d or ""}', **kw)
    cache, many = {}, {}
    for I in S.insts:
        n = I['name']; g = kit.module(n); lg = I.get('lg')
        if lg and not any(p.mat.g == 'key' for p in g.parts): lg = None
        key = n + (f'~{lg}' if lg else '')
        if key not in cache: cache[key] = build_mesh([p for p in g.parts if p.mat.cls != HIDE], g.meta, remap=lg)
        m = cache[key]
        if m is None: continue
        kw = dict(zone=I['zone'])
        for a in ('tag', 'only', 'moves'):
            if a in I: kw[a] = I[a]
        if 'min' in I: kw['detail'] = I['min']
        if 'tint' in I: kw['tint'] = r3(lin(I['tint']))
        if I.get('many') or g.meta.get('many'):
            many.setdefault((key, I['zone'], kw.get('detail', 0), I.get('tint')), []).append(I['M']); tris[0] += m.tris; continue
        add(m, key, M=I['M'], lit=I.get('lit') or g.meta.get('lit') or 'vertex', **kw)
    for (key, z, det, tint), Ms in many.items():
        kw = dict(zone=z)
        if det: kw['detail'] = det
        if tint: kw['tint'] = r3(lin(tint))
        sc.instance(cache[key], key, Ms, **kw)

    base = resolve(S, {})
    def lights(ch): return [d for d in (describe(L, i, ch) for i, L in enumerate(S.lights)) if d]
    def table(ch):
        t = [[1, 1, 1, -1]]
        for n in CH[1:]:
            if n not in ch: t.append([1, 1, 1, -1]); continue
            c, k, anim = ch[n]; ref = S.chan[n]['k']
            e = 0 if k <= 0 else min(1.4, math.sqrt(k / ref)) if ref > 0 else min(1.2, 0.6 + 0.4 * k)
            t.append(r3(c / max(c.max(), 1e-6) * e, 3) + [anim.get('group', n) if (anim.get('pulse') or anim.get('flicker') or anim.get('live')) else -1])
        return t
    def shafts(ls):
        """Haze under the lamps marked volumetric, so that each look keeps its own beams."""
        out = []
        for l in ls:
            if not l.get('volumetric') or l['type'] != 'spot': continue
            p, d = A(l['pos']), A(l['dir']); t = min(6.0, p[1] / max(-d[1], 0.3)); e = p + d * t; c = lin2srgb(np.array(l['color']) / max(l['color']))
            out.append(dict(k='shaft', x=l['pos'][0], y=l['pos'][1], z=l['pos'][2], tx=round(float(e[0]), 2), ty=round(float(e[1]), 2), tz=round(float(e[2]), 2),
                            r=round(float(min(1.6, t * math.tan(l['angle']) * 0.5)), 2), color=int(c[0] * 255) << 16 | int(c[1] * 255) << 8 | int(c[2] * 255), a=round(0.012 * l['volumetric'] * min(1.5, l['intensity'] / 30), 4)))
        return out
    sc.d['lights'] = lights(base)
    for p, b in S.probes: sc.probe(p, b)
    sc.d['look'] = S.look; sc.d['fx'] = S.fx; sc.d['bake'] = S.bake
    props = S.props + sum(1 for I in S.insts if kit.module(I['name']).meta.get('prop', True))
    decals = S.decals + sum(1 for ps in S.zparts.values() for p in ps if p.mat.cls == DECAL) + sum(1 for I in S.insts for p in kit.module(I['name']).parts if p.mat.cls == DECAL)
    sc.d['data'] = dict(S.data, zones=S.zones, extras=S.extras + shafts(sc.d['lights']), dressed=dict(props=props, decals=decals), chan=table(base))
    for n, v in S.looks.items():
        v = dict(v); ch = resolve(S, v.pop('mix')); d = dict(chan=table(ch), **v.pop('data', {}))
        e = dict(look=v.pop('look', {}), data=d, **v)
        if 'share' not in e: e['lights'] = lights(ch); d['extras'] = S.extras + shafts(e['lights'])
        else: d.pop('chan')
        sc.variant(n, **e)
    for f in glob.glob(f'{OUT}/{name}.*lit.bin') + glob.glob(f'{OUT}/{name}*_l*.webp'): os.remove(f)
    path = sc.save(f'ship/{name}.bin')
    log(f'{name}: {len(sc.meshes)} meshes, {len(sc.d["pieces"])} pieces, {sum(m.tris for m in sc.meshes.values())} unique / {tris[0]} placed tris, '
        f'{sum(len(m.pos) for m in sc.meshes.values())} verts, {len(sc.d["lights"])} lights ({time.time() - t0:.0f}s)')
    return path


def bake(path, q='draft', *args):
    subprocess.run([sys.executable, os.path.join(HERE, '../light/bake.py'), path, '-q', q, *args], check=True)


def clusters(P, N, cell):
    ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
    _, inv = np.unique(np.c_[np.floor(P / cell + 0.5).astype(np.int64), face], axis=0, return_inverse=True)
    return inv.ravel()


def compact(path):
    """Vertex light varies slowly over a mesh, so keep one sample per small cluster of vertices."""
    sys.path.insert(0, os.path.join(HERE, '../light'))
    import bake as BK
    from pack import Pack
    S, extra = BK.load_set(path); modes = S.d['lit']['modes']
    maps = {}
    for i, p in enumerate(S.d['pieces']):
        if modes[i] != 'v' or p['mesh'] in maps: continue
        m = S.meshes[p['mesh']]; ext = float(np.ptp(m.pos, 0).max())
        c = clusters(m.pos, m.a['nrm'], float(np.clip(ext / 10, 0.08, 0.3)))
        if c.max() > 65000: c = clusters(m.pos, m.a['nrm'], 0.6)
        maps[p['mesh']] = c; m.a['bsv'] = c.astype(np.uint16)[:, None]
    root = os.path.dirname(os.path.dirname(path))
    for f in sorted(set(S.d['baked'].values())):
        fp = os.path.join(root, f); head, v = bsgeo.load(fp)
        if 'vertex' not in head: continue
        n, w = head['vertex']['n'], head['vertex']['w']
        vl = (np.cumsum(v['vl'].reshape(w, n).astype(np.int64), axis=1) & 255).T.astype(float)
        rows, at = [], 0
        for i, b in head['bind'].items():
            if 'v' not in b: continue
            a, k = b['v']; c = maps[S.d['pieces'][int(i)]['mesh']]; m = c.max() + 1
            acc = np.zeros((m, w)); np.add.at(acc, c, vl[a:a + k]); acc /= np.maximum(np.bincount(c, minlength=m), 1)[:, None]
            rows.append(np.round(acc)); b['v'] = [at, int(m)]; at += int(m)
        pk = Pack(**{k: x for k, x in head.items() if k not in ('views', 'scale')}); pk.meta['vertex']['n'] = at
        for k, x in v.items(): pk.add(k, BK.delta8(np.concatenate(rows)) if k == 'vl' else x)
        before = os.path.getsize(fp); pk.save(fp); log(f'{f}: {before // 1000} -> {os.path.getsize(fp) // 1000} kB')
    BK.save_set(S, path, extra)
