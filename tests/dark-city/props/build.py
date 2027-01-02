"""Builds every prop, bakes ambient occlusion with Blender's ray tracer and packs the result.
blender -b --python build.py -- [names...] [--repack]     names rebuild only those models
Writes games/dark-city/assets/props/*.bin and games/dark-city/js/props/meta.js."""
import os, sys, re, json, math, time, pickle, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '../tools')]
sys.dont_write_bytecode = True
from kit import *
from surfaces import SURF, NAMES, LAYERS
from pack import Pack
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GAME = os.path.normpath(os.path.join(HERE, '../../../games/dark-city'))
SRC = os.environ.get('PROPS_SRC', '/tmp/dcprops')
CACHE = f'{SRC}/built'; os.makedirs(CACHE, exist_ok=True)
vocab = open(f'{GAME}/js/core/vocab.js').read()
SIZES = {k: tuple(map(float, v.split(','))) for k, v in re.findall(r'(\w+): \[([\d., ]+)\]', vocab.split('export const PROPS')[1].split('};')[0])}
HELD = vocab.split('export const HELD')[1].split('`')[1].split()
WALL = {'frame', 'wallMirror', 'clockWall', 'sconce', 'window', 'windowBlinds'}
HANG = {'bulb', 'chandelier', 'ceilingLamp'}

import models  # noqa: registers everything


def hemi(n):
    i = np.arange(n) + .5; r = np.sqrt(i / n) * .97; a = i * 2.399963
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def group(si):
    S = SURF[NAMES[si]]
    if S['group'] == 'g': return {'glass': 'g', 'frost': 'f', 'water': 'w'}[NAMES[si]]
    return S['group']


def bake(bvh, v, n, rays, dist, eps, planes):
    key = np.round(np.c_[v / (dist * .01), n * 3]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    P, N = v[first], n[first]
    up = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0.]], [[1, 0, 0.]])
    T = nrm(np.cross(up, N)); B = np.cross(N, T); Hm = hemi(rays)
    ang = np.random.default_rng(1).random(len(P)) * TAU; ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    T2 = T * ca + B * sa; B2 = B * ca - T * sa
    out = np.ones(len(P)); rc = bvh.ray_cast
    D = Hm[None, :, 0:1] * T2[:, None] + Hm[None, :, 1:2] * B2[:, None] + Hm[None, :, 2:3] * N[:, None]
    O = P + N * eps
    Dl = D.tolist()
    for i, o in enumerate(O.tolist()):
        ov = Vector(o); occ = 0.
        for d in Dl[i]:
            h = rc(ov, d, dist)[3]
            for ax, at, sg in planes:
                dd = d[ax] * sg
                if dd < -1e-3:
                    g = (at - o[ax]) * sg / dd
                    if g < dist and g > -eps * 4 and (h is None or g < h): h = max(g, 0)
            if h is not None: occ += 1 - (h / dist) ** 1.5
        out[i] = 1 - occ / rays
    return out[inv]


def make(name, v, lod):
    e = LIB[name]; base = name.split(':')[-1]
    size = e.get('size') or SIZES.get(base) or (.3, .3, .3)
    m = M(name, v, size, lod); e['fn'](m)
    if e.get('fit'): fit(m, np.array(size), e['fit'], e.get('mount') or ('wall' if name in WALL else 'hang' if name in HANG else 'floor'))
    for p in m.pieces:
        if not name.startswith('h:') and e.get('mount') != 'free': p.v[:, 1] = np.maximum(p.v[:, 1], 0) if p.v[:, 1].min() > -.03 else p.v[:, 1]
    return m


def fit(m, size, how, mount):
    """Stretches a model to its nominal size: how=True scales evenly, 'each' per axis."""
    allv = np.concatenate([p.v for p in m.pieces]); lo, hi = allv.min(0), allv.max(0); k = size / (hi - lo)
    if how == 'soft':  # evenly, then each axis the rest of the way to within tolerance
        u = float(np.exp(np.log(k).mean())); k = k * np.clip(u / k, .95, 1.05)
    elif how != 'each': k = np.full(3, k.min() if how is True else k['xyz'.index(how)])
    c = (lo + hi) / 2; src = np.array([c[0], hi[1] if mount == 'hang' else lo[1], lo[2] if mount == 'wall' else c[2]])
    dst = np.array([0, size[1] if mount == 'hang' else 0, 0])
    f = lambda p: (np.asarray(p, float) - src) * k + dst
    r = lambda p: [round(float(x), 4) for x in f(p)]
    for p in m.pieces: p.v = f(p.v); p.n = nrm(p.n / k)
    for d in m.parts.values():
        d['p'] = r(d['p'])
        if 'move' in d: d['move'] = [round(float(x), 4) for x in np.array(d['move']) * k]
    if 'light' in m.meta: m.meta['light']['pos'] = r(m.meta['light']['pos'])
    m.anchors = {a: r(p) for a, p in m.anchors.items()}


def compile_(name, v, lod):
    e = LIB[name]; m = make(name, v, lod)
    P = [p for p in m.pieces if len(p.t)]
    if not P: raise RuntimeError(f'{name} is empty')
    allv = np.concatenate([p.v for p in P]); lo, hi = allv.min(0), allv.max(0); dim = float(np.linalg.norm(hi - lo))
    if lod < 1:  # drop specks
        keep = [p for p in P if p.fine is not True and (np.linalg.norm(np.ptp(p.v, 0)) > dim * .012 or SURF[NAMES[p.s]]['emit'] or SURF[NAMES[p.s]]['layer'] < 0)]
        P = keep or P
    # occluders: moving parts do not darken what they uncover
    def bvh_for(sel):
        V_, T_, o = [], [], 0
        for p in sel:
            S = SURF[NAMES[p.s]]
            if S['group'] != 'o' or S['emit'] > 2: continue
            V_.append(p.v); T_.append(p.t + o); o += len(p.v)
        return BVHTree.FromPolygons(np.concatenate(V_).tolist(), np.concatenate(T_).tolist(), all_triangles=True) if V_ else None
    kind = e.get('mount') or ('wall' if name in WALL else 'hang' if name in HANG else 'held' if name.startswith('h:') else 'floor')
    planes = {'floor': [(1, 0., 1)], 'wall': [(2, 0., 1)], 'hang': [(1, float(hi[1]), -1)]}.get(kind, [])
    dist = float(np.clip(dim * .3, .03, .7)) * e.get('ao', 1); eps = max(.0004, dim * .0015)
    rays = 20 if lod >= 1 else 12
    static = [p for p in P if not p.part]
    out = {}
    for part in m.parts:
        sel = [p for p in P if p.part == part]
        if not sel: continue
        # a part that swings open is baked on its own, or its inner faces would stay black
        bvh = bvh_for(sel if part and m.parts[part].get('solo') else static + (sel if part else []))
        groups = {}
        for p in sel: groups.setdefault(group(p.s), []).append(p)
        G = {}
        for g, L in groups.items():
            off = np.cumsum([0] + [len(p.v) for p in L])
            cat = lambda k: np.concatenate([getattr(p, k) for p in L])
            vv, nn, uv, c, ed = cat('v'), cat('n'), cat('uv'), cat('c'), cat('e')
            t = np.concatenate([p.t + o for p, o in zip(L, off)])
            si = np.concatenate([np.full(len(p.v), p.s) for p in L]); tint = np.concatenate([np.full(len(p.v), p.tint) for p in L])
            lim = np.concatenate([np.full(len(p.v), p.lim) for p in L])
            # keep tiled coordinates small
            lay = np.array([SURF[NAMES[i]]['layer'] >= 0 for i in range(len(NAMES))])[si]
            uo = np.concatenate([np.tile(np.floor(p.uv.min(0) / max(SURF[NAMES[p.s]]['tile'], .05)) * SURF[NAMES[p.s]]['tile'], (len(p.v), 1)) for p in L])
            uv = np.where(lay[:, None], uv - uo, uv)
            key = np.round(np.c_[vv / (dim * 2e-5), nn * 40, uv * np.where(lay, 2000, 60000)[:, None], c * 255, ed * 500, si, tint, lim * 2000]).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
            order = np.argsort(first); remap = np.empty_like(order); remap[order] = np.arange(len(order)); first = first[order]; t = remap[inv][t]
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            vv, nn, uv, c, ed, si, tint, lim = (a[first] for a in (vv, nn, uv, c, ed, si, tint, lim))
            ao = np.ones(len(vv))
            if bvh is not None and g in 'oc':
                ao = bake(bvh, vv, nn, rays, dist, eps, planes)
                if g == 'c': ao = .5 + .5 * ao
            G[g] = dict(v=vv, n=nn, uv=uv, c=c, e=ed, s=si, tint=tint, lim=lim, ao=ao, t=t)
        out[part] = G
    meta = dict(m.meta); meta['mount'] = kind
    if m.anchors: meta['at'] = m.anchors
    if m.seats: meta['seats'] = m.seats
    for k in ('kind', 'sfx', 'on', 'open', 't', 'contact', 'age'):
        if k in e: meta.setdefault(k, e[k])
    return dict(parts={k: dict(m.parts[k], g=g) for k, g in out.items()}, meta=meta, lo=lo, hi=hi)


def delta(a):
    a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)); return d


def store(pk, key, r):
    lo, hi = r['lo'], r['hi']; sc = np.maximum(hi - lo, 1e-4) / 65535
    parts = []
    for i, (pn, p) in enumerate(r['parts'].items()):
        gs = []
        for g, a in p['g'].items():
            k = f'{key}.{i}{g}'; n = len(a['v'])
            q = np.round((a['v'] - lo) / sc).astype(np.int64)
            pk.add(k + 'p', (delta(q) & 0xffff).T, 'u2')
            pk.add(k + 'n', np.round(a['n'] * 127).T, 'i1')
            lay = np.array([SURF[x]['layer'] >= 0 for x in NAMES])[a['s']]
            us = np.where(lay, 2048., 65535.)[:, None]
            pk.add(k + 'u', (delta(np.round(np.clip(a['uv'] * us, 0, 65535))) & 0xffff).T, 'u2')
            lim = a['lim']; L = np.where(lim >= 0, 128 + np.clip(lim / .03, 0, 1) * 127, np.clip(-lim / .03, 0, 1) * 127)
            pk.add(k + 'c', np.c_[np.round(a['c'] * 255), a['s'] + 128 * a['tint']].T, 'u1')
            pk.add(k + 'a', np.c_[np.round(np.clip(a['ao'], 0, 1) * 255), np.round(L)].T, 'u1')
            if g == 'o' and (a['e'] < FAR).any():
                pk.add(k + 'e', np.round(np.clip(a['e'], -16, 16) * 2000).T, 'i2')
            idx = a['t'].ravel().astype(np.int64); d = np.diff(idx, prepend=0)
            pk.add(k + 'i', d & 0xffff if n < 65536 else idx, 'u2' if n < 65536 else 'u4')
            gs.append(g)
        parts.append({**{k: v for k, v in p.items() if k != 'g'}, 'n': pn, 'g': ''.join(gs)})
    return dict(lo=[round(float(x), 5) for x in lo], sc=[float(f'{x:.6e}') for x in sc], parts=parts, **r['meta'])


def tris(r): return sum(len(a['t']) for p in r['parts'].values() for a in p['g'].values())


def jobs():
    for name, e in LIB.items():
        for v in e['v']: yield name, v


def build_one(name, v):
    hi = compile_(name, v, 1.)
    lo = compile_(name, v, .5) if tris(hi) > 500 else None
    pickle.dump((hi, lo, NAMES), open(f'{CACHE}/{name}.{v}.pkl', 'wb'))
    return hi, lo


def check(name, v, r):
    if name not in SIZES or v not in ('poor', 'plain', 'grand'): return ''
    want = np.array(SIZES[name]); got = r['hi'] - r['lo']; msg = []
    for i, ax in enumerate('whd'):
        tol = max(.1 * want[i], .012)
        if abs(got[i] - want[i]) > tol: msg.append(f'{ax} {got[i]:.3f}/{want[i]}')
    c = (r['hi'] + r['lo']) / 2
    if abs(r['lo'][1]) > .012: msg.append(f'y0 {r["lo"][1]:.3f}')
    if abs(c[0]) > .06 * want[0] + .01: msg.append(f'cx {c[0]:.3f}')
    if r['meta']['mount'] == 'wall':
        if abs(r['lo'][2]) > .012: msg.append(f'z0 {r["lo"][2]:.3f}')
    elif abs(c[2]) > .08 * want[2] + .01: msg.append(f'cz {c[2]:.3f}')
    return ' '.join(msg)


def bundle(name):
    if name.startswith('h:'): return 'held'
    if name.startswith('c:'): return 'clutter'
    return LIB[name].get('pack', 'small')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if args and args[0] == '--work':
        i, n = map(int, args[1:3]); only = set(args[3:])
        for j, (name, v) in enumerate(jobs()):
            if j % n == i and (not only or name in only):
                t0 = time.time()
                try: hi, lo = build_one(name, v)
                except Exception:
                    import traceback; print(f'FAIL {name}.{v}\n{traceback.format_exc()}', flush=True); continue
                print(f'{name}.{v:6s} {tris(hi):6d} {tris(lo) if lo else 0:6d} {time.time() - t0:5.1f}s {check(name, v, hi)}', flush=True)
        return
    repack = '--repack' in args; only = [a for a in args if not a.startswith('--')]
    if not repack:
        import bpy
        n = int(os.environ.get('JOBS', 4))
        ps = [subprocess.Popen([bpy.app.binary_path, '-b', '--python', os.path.abspath(__file__), '--', '--work', str(i), str(n)] + only, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for i in range(n)]
        for p in ps:
            for line in p.stdout:
                if not line.startswith(("Blender", "Read prefs")) and "color_management" not in line and line.strip(): print(line, end='', flush=True)
            p.wait()
    packs = {}; index = {}; total = 0
    for name, v in jobs():
        f = f'{CACHE}/{name}.{v}.pkl'
        if not os.path.exists(f): print('missing', name, v); continue
        hi, lo, *was = pickle.load(open(f, 'rb'))
        if was != [NAMES]: hi, lo = build_one(name, v)  # the surface table has changed since
        b = bundle(name); total += tris(hi)
        for suffix, r in (('', hi), ('_lo', lo or hi)):
            pk = packs.setdefault(b + suffix, Pack(m={}))
            key = str(len(pk.meta['m'])); pk.meta['m'][f'{name}.{v}'] = dict(store(pk, key, r), k=key)
        index.setdefault(name, dict(b=b, v=[]))['v'].append(v)
    os.makedirs(f'{GAME}/assets/props', exist_ok=True)
    for b, pk in packs.items(): pk.save(f'{GAME}/assets/props/{b}.bin')
    cols = ['layer', 'tile', 'rough', 'metal', 'bump', 'depth', 'wear', 'kind', 'vary', 'tone', 'sheen', 'sss', 'imp', 'grime', 'emit', 'glow', 'seams', 'coat', 'clip']
    table = [[round(SURF[n][c], 4) for c in cols] for n in NAMES]
    os.makedirs(f'{GAME}/js/props', exist_ok=True)
    with open(f'{GAME}/js/props/meta.js', 'w') as f:
        f.write('// Written by tests/dark-city/props/build.py.\n')
        f.write(f'export const LAYERS = {len(LAYERS)};\nexport const COLS = {json.dumps(cols)};\nexport const NAMES = {json.dumps(NAMES)};\n')
        f.write('export const SURF = [\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in table) + '];\n')
        avg = json.load(open(f'{HERE}/atlas_avg.json'))
        f.write('export const AVG = ' + json.dumps([[round(c, 4) for c in ATLAS[k]] + avg[k] for k in sorted(ATLAS)], separators=(',', ':')) + ';\n')
        f.write('export const LIB = {\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps([e["b"], *e["v"]])}' for k, e in index.items()) + '};\n')
    miss = [k for k in SIZES if k not in index] + ['h:' + k for k in HELD if 'h:' + k not in index]
    print(f'{len(index)} models, {total} triangles. Missing {len(miss)}: {" ".join(miss)}')


main()
