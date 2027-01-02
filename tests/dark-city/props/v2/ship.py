"""Packs baked models for the game.
  py ship.py
Writes games/dark-city/assets/props/b/<name>.bin (full and middle detail with textures), <name>_l.bin (light) and js/props/baked.js."""
import os, sys, io, json, glob, pickle, re, zlib
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE), os.path.join(HERE, '../../tools')]
import native as nv
from pack import Pack
from mats import CLASSES, srgb, lin
from surfaces import LAYERS, NAMES, INDEX

OUT = f'{nv.OUT}/b'; os.makedirs(OUT, exist_ok=True)
CL = list(CLASSES)


def webp(a, q, size=None):
    im = Image.fromarray(np.ascontiguousarray(a))
    if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5); return np.frombuffer(b.getvalue(), np.uint8)


def delta(a): a = a.astype(np.int64); return np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))


def order(L, sel):
    """Triangles of one draw, reordered for the cache, with their own vertices."""
    I = nv.cache(L['I'][sel], len(L['P']))
    _, first = np.unique(I.ravel(), return_index=True); used = I.ravel()[np.sort(first)]
    remap = np.zeros(len(L['P']), np.int64); remap[used] = np.arange(len(used))
    return used, remap[I]


QZ = [4095, 8191, 47]  # ranges of positions, texture coordinates and normals


def put_geo(pk, k, P, N, I, lo, sc, qz=QZ):
    q = np.clip(np.round((P - lo) / sc / 65535 * qz[0]), 0, qz[0]).astype(np.int64)
    pk.add(k + 'p', (delta(q) & 0xffff).T, 'u2')
    pk.add(k + 'n', np.round(N * qz[2]).T, 'i1')
    put_idx(pk, k, I, len(P))


def put_idx(pk, k, I, n):
    idx = I.ravel().astype(np.int64)
    if n < 65536: pk.add(k + 'i', np.diff(idx, prepend=0) & 0xffff, 'u2')
    else: pk.add(k + 'i', idx, 'u4')


def vkey(L): return [r.tobytes() for r in np.ascontiguousarray(np.c_[L['P'], L['UV']], np.float32)]


def store(pk, tag, rec, L, lo, sc, flat=False, keep=True, base=None, maps=None):
    parts = list(rec['parts']); out = []; qz = pk.meta['qz']
    cut = np.array([g['cls'] == 'cut' for g in rec['groups']])
    vg = np.zeros(len(L['P']), np.int32); vg[L['I'].ravel()] = np.repeat(L['grp'], 3)
    for pi, pn in enumerate(parts):
        gs = ''
        for g, want in (('o', False), ('c', True)):
            sel = (L['part'] == pi) & (cut[L['grp']] == want)
            if not sel.any(): continue
            k = f'{tag}{pi}{g}'
            if base is not None:  # the lighter level reuses the vertices of the full one
                M_ = base.get((pi, g))
                if M_ is None: continue
                K = vkey(L); I = nv.cache(L['I'][sel], len(L['P'])); put_idx(pk, k, np.vectorize(lambda i: M_[K[i]])(I), len(M_)); gs += g; continue
            used, I = order(L, sel)
            if maps is not None: K = vkey(L); maps[(pi, g)] = {K[u]: i for i, u in enumerate(used)}
            put_geo(pk, k, L['P'][used], L['N'][used], I, lo, sc, qz)
            pk.add(k + 'u', (delta(np.round(np.clip(L['UV'][used], 0, 1) * qz[1])) & 0xffff).T, 'u2')
            pk.add(k + 's', vg[used], 'u1')
            if flat: pk.add(k + 'c', (np.round(srgb(L['flat'][used]) * 63) * 4).T, 'u1')
            gs += g
        if keep:
            by = {}
            for q in rec['keep']:
                if q['part'] == pi: by.setdefault(q['g'], []).append(q)
            for g, Q in by.items():
                off = np.cumsum([0] + [len(q['P']) for q in Q])
                P = np.concatenate([q['P'] for q in Q]); N = np.concatenate([q['N'] for q in Q]); I = np.concatenate([q['I'] + o for q, o in zip(Q, off)])
                C = np.concatenate([q['c'] for q in Q]); th = np.concatenate([np.full(len(q['P']), q.get('th', 0.)) for q in Q])
                key = np.round(np.c_[P / sc, N * 60, C * 255, th * 1000]).astype(np.int64)
                _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
                k = f'{tag}{pi}{g}'; put_geo(pk, k, P[first], N[first], inv.ravel()[I], lo, sc, qz)
                pk.add(k + 'c', np.round(np.clip(C[first], 0, 1) * 255).T, 'u1')
                if th.any(): pk.add(k + 't', np.clip(np.round(th[first] * 2000), 0, 255), 'u1')
                gs += g
        out.append(gs)
    return out


def slug(key): return re.sub(r'[^A-Za-z0-9_.-]', '_', key.replace('h:', 'h-').replace('c:', 'c-'))


def ship(d):
    rec = pickle.load(open(f'{d}/mesh.pkl', 'rb')); T = np.load(f'{d}/tex.npy')
    key = rec['key']; name = slug(key); res = T.shape[0]; q = rec['opts'].get('q', 0)
    lo, hi = np.asarray(rec['lo'], float), np.asarray(rec['hi'], float); bb = {}
    P0 = rec['lods'][0]['P']
    if (P0.min(0) < lo - 1e-3).any() or (P0.max(0) > hi + 1e-3).any():
        bb = dict(lo2=[round(float(x), 4) for x in lo], hi2=[round(float(x), 4) for x in hi]); lo, hi = np.minimum(lo, P0.min(0)), np.maximum(hi, P0.max(0))
    sc = np.maximum(hi - lo, 1e-4) / 65535
    head = dict(lo=[round(float(x), 5) for x in lo], sc=[float(f'{x:.6e}') for x in sc], **bb,
                parts=[{**p, 'n': n} for n, p in rec['parts'].items()],
                grp=[[CL.index(g['cls']), int(g['tint']), *[round(v, 4) for v in g['mean']]] for g in rec['groups']],
                mpu=round(rec['texel'] * res, 4), **rec['meta'])
    col, nor = T[..., :3], T[..., 4:7]
    rm = np.dstack([T[..., 3], T[..., 7], np.zeros_like(T[..., 3])])
    hascut = any(g['cls'] == 'cut' for g in rec['groups'])
    # full
    pk = Pack(**head, res=res, qz=[4095, min(8191, res * 8 - 1), 47])
    L0, L1, L2 = rec['lods']
    maps = {}; g0 = store(pk, 'a', rec, L0, lo, sc, maps=maps)
    g1 = store(pk, 'b', rec, L1, lo, sc, keep=False, base=maps) if L1 is not L0 and len(L1['I']) < len(L0['I']) * .9 else None
    pk.meta['g'] = [g0] + ([g1] if g1 else [])
    pk.add('tc', webp(col, 70 + q), 'u1'); pk.add('tn', webp(nor, 58 + q, res if q > 7 or res <= 256 else res * 3 // 4), 'u1'); pk.add('tm', webp(rm, 75 if hascut else 60 + q, res if hascut else res // 2), 'u1')
    save(pk, f'{OUT}/{name}.bin')
    # light
    lr = max(64, res // 4)
    pk = Pack(**head, res=lr, qz=[2047, max(1023, lr * 8 - 1), 31])
    pk.meta['g'] = [store(pk, 'a', rec, L2, lo, sc, flat=True)]
    pk.add('tc', webp(col, 66, lr), 'u1'); pk.add('tn', webp(nor, 55, lr), 'u1'); pk.add('tm', webp(rm, 60, lr if hascut else max(32, lr // 2)), 'u1')
    save(pk, f'{OUT}/{name}_l.bin')
    return key, name, res, [len(L['I']) for L in rec['lods']], rec['opts'].get('credit', []), rec['opts'].get('texs', [])


def save(pk, path):
    so = sys.stdout; sys.stdout = io.StringIO()
    try: pk.save(path)
    finally: sys.stdout = so


def main():
    import ship_list
    index = {}; total = 0; rows = []
    live = set(); credit = set(); texs = set()
    for d in sorted(glob.glob(f'{nv.WORK}/out/*')):
        if not os.path.exists(f'{d}/mesh.pkl'): continue
        key = os.path.basename(d).replace('~', ':')
        if key in ship_list.SKIP: continue
        name = slug(key); stamp = f'{d}/shipped.json'
        fresh = os.path.exists(stamp) and os.path.getmtime(stamp) > max(os.path.getmtime(f'{d}/mesh.pkl'), os.path.getmtime(__file__)) and os.path.exists(f'{OUT}/{name}.bin')
        info = json.load(open(stamp)) if fresh else ship(d)
        if not fresh: json.dump(info, open(stamp, 'w'))
        key, name, res, tris, cr, tx = info; credit |= set(cr); texs |= set(tx)
        size = os.path.getsize(f'{OUT}/{name}.bin') + os.path.getsize(f'{OUT}/{name}_l.bin'); total += size; rows.append((size, key, res, tris))
        i, v = key.rsplit('.', 1); index.setdefault(i, {})[v] = name; live |= {f'{name}.bin', f'{name}_l.bin'}
    for f in os.listdir(OUT):
        if f not in live: os.remove(f'{OUT}/{f}')
    for i, m in ship_list.ALIAS.items():
        for v, src in m.items():
            si, sv = src.rsplit('.', 1) if '.' in src else (i, src)
            if sv in index.get(si, {}): index.setdefault(i, {}).setdefault(v, index[si][sv])
    moved = {}
    for i, m in ship_list.MOVED.items():
        for v, (src, ry, t, meta) in m.items():
            si, sv = src.rsplit('.', 1)
            if sv in index.get(si, {}): index.setdefault(i, {})[v] = index[si][sv]; moved[f'{i}.{v}'] = [round(ry, 6), *t, meta]
    for i, vs in ship_list.FIRST.items():
        if i in index: index[i] = {**{v: index[i][v] for v in vs if v in index[i]}, **index[i]}
    table = [[LAYERS.index(l) if l else -1, t, s, sh, sss, coat, em, gl, int(c == 'cut')] for c, (l, t, s, sh, sss, coat, em, gl) in CLASSES.items()]
    with open(f'{nv.GAME}/js/props/baked.js', 'w') as f:
        f.write('// Written by tests/dark-city/props/v2/ship.py.\n')
        f.write('// detail layer, detail tile (m), detail strength, sheen, scattering, coat, emission, switched, cut out\n')
        f.write(f'export const CLASS_NAMES = {json.dumps(CL)};\nexport const CLASSES = {json.dumps(table, separators=(",", ":"))};\n')
        f.write(f'export const MOVED = {json.dumps(moved, separators=(",", ":"))};\n')
        f.write('export const BAKED = {\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(index.items())) + '};\n')
    import credits, sources
    from mats import MASK
    open(f'{nv.OUT}/CREDITS.md', 'w').write(sources.credits() + credits.text(credit, texs | set(MASK.values()), nv.SRC))
    for size, key, res, tris in sorted(rows, reverse=True)[:int(os.environ.get('TOP', 15))]: print(f'{size / 1e3:7.0f}K {key:24s} {res:5d} {tris}')
    print(f'{len(rows)} baked models, {total / 1e6:.2f} MB')


if __name__ == '__main__': main()
