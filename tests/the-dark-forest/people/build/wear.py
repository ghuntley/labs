"""Builds garments, accessories and hair and writes each to its own file under cast/w/ and cast/h/.
   python wear.py [name ...]   rebuilds the named items; others come from the cache."""
import sys, os, pickle, json, inspect, traceback, time, shutil, glob
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import topo, model, kit, hair
from rig import *
from geo import norm
from garment import G, form, uv_metres
from scuff import scuffs

QS = 1 / 8000
HQ = 1 / 20000
u8 = kit.u8


def hidden_body(F, g, reach=0.06, erode=2, extra=None):
    """Body vertices fully covered by garment g."""
    bt = topo.body_topo(); P = F.V[bt.vid]; N = F.N[bt.vid]
    A, B, C = (g.V[g.T[:, i]] for i in range(3))
    area = 0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=1)
    cnt = np.maximum(1, np.ceil(area / 0.00004).astype(int)); rng = np.random.default_rng(0)
    ti = np.repeat(np.arange(len(A)), cnt); r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s = np.sqrt(r1)
    S = A[ti] * (1 - s)[:, None] + B[ti] * (s * (1 - r2))[:, None] + C[ti] * (s * r2)[:, None]
    tree = cKDTree(S); hit = np.zeros(len(P), bool)
    for t in np.linspace(-0.01, reach, 10):
        d, _ = tree.query(P + N * t, distance_upper_bound=0.012); hit |= d < 1
    if 'src' in g.meta and not g.meta.get('cut'):
        import mh
        dl = mh.proxy(g.meta['src'])['delete']
        if len(dl): m = np.zeros(F.b.n, bool); m[dl] = True; hit |= m[bt.vid]
    if extra is not None: hit &= extra(P)
    Ad = adjacency(bt.wtris(0), bt.nv); h = hit.astype(float)
    for _ in range(erode): h = np.minimum(h, (smooth(h, Ad, 1, 1.0) > 0.999).astype(float))
    return h > 0.5


def hidden_neck(F, g, reach=0.04):
    """Which vertices of the head's neck lie under garment g."""
    import body
    ht = topo.head_topo(); zone = kit.neck_zone()
    HV = body.placed_head(F.name)[ht.vid]; T = ht.wtris(0); N = vnormals(HV, T)
    P, N = HV[zone], N[zone]
    near = (np.linalg.norm(g.V[g.T].mean(1) - F.nk['c'], axis=1) < 0.3 * F.s)
    if near.sum() < 10: return None
    A, B, C = (g.V[g.T[near][:, i]] for i in range(3))
    area = 0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=1)
    cnt = np.maximum(1, np.ceil(area / 0.000016).astype(int)); rng = np.random.default_rng(0)
    ti = np.repeat(np.arange(len(A)), cnt); r1, r2 = rng.random(len(ti)), rng.random(len(ti)); s = np.sqrt(r1)
    tree = cKDTree(A[ti] * (1 - s)[:, None] + B[ti] * (s * (1 - r2))[:, None] + C[ti] * (s * r2)[:, None])
    hit = np.zeros(len(P), bool)
    for t in np.linspace(-0.006, reach, 12): hit |= tree.query(P + N * t, distance_upper_bound=0.004)[0] < 1
    # keep a margin inside every opening
    full = np.zeros(ht.nv); full[zone] = hit; inz = np.zeros(ht.nv, bool); inz[zone] = True
    full[~inz] = 0; Ad = adjacency(T, ht.nv)
    for _ in range(2): full = np.minimum(full, (smooth(full, Ad, 1, 1.0) > 0.999).astype(float))
    hit = full[zone] > 0.5
    return hit if hit.any() else None


def hidden_feet(F, g):
    P = F.V[topo.body_topo().vid]; top = g.V[:, 1].max()
    be = np.unique(boundary_edges(g.T)); ys = g.V[be, 1] if len(be) else np.array([top])
    ys = ys[ys > top * 0.5]; lim = (np.percentile(ys, 10) if len(ys) else top) - 0.02
    return ((P[:, 1] < max(lim, 0.07 * F.s)) & (np.abs(P[:, 0]) < 0.3 * F.s)) | hidden_body(F, g, erode=1)


def vertex_ao(g, F):
    V = np.concatenate([g.V, F.mV]); T = np.concatenate([g.T, F.mT + len(g.V)])
    ao = ao_points(g.V, g.N, V, T, 40, 0.15, 768, 0.004)
    return np.clip(smooth(ao, g.A, 1) * 1.1, 0.15, 1)


def drape(g, F, cloth, follow=0.85):
    """Hanging cloth follows the legs, and remembers how freely it may swing."""
    if cloth is None or 'cw' not in g.va: return
    cw = g.va['cw']; k = cw > 0
    g.va['sway'] = cw * g.va['cv']
    if cloth['P'].shape[1] < 4: g.va['sway'] *= 0.3; return
    x, y, z = g.V[k].T; v = g.va['cv'][k]
    lw = follow * ss(0.0, 0.45, v)
    l = np.clip(0.5 + x / (0.16 * F.s), 0, 1)
    shin = ss(F.J['shinL'][1] + 0.08, F.J['shinL'][1] - 0.15, y) * 0.7
    W = np.zeros((len(x), NBONE))
    for s, a in (('L', l), ('R', 1 - l)): W[:, BI['thigh' + s]] = lw * a * (1 - shin); W[:, BI['shin' + s]] = lw * a * shin
    base = np.zeros((len(x), NBONE)); base[:, BI['hips']] = 1
    base = lerp(g.W[k], base, ss(0, 0.3, v)[:, None])
    g.W[k] = W + base * (1 - lw)[:, None]


def build_item(name):
    import wardrobe
    kind, bod, fn, opt = wardrobe.ITEMS[name]
    if kind == 'wear':
        F = form(bod); r = fn(F, name)
        g, mp = r[0], r[1]; cloth = r[2] if len(r) > 2 else None
        g.va['ao'] = vertex_ao(g, F)
        g.va['scuff'] = scuffs(g, F)
        drape(g, F, cloth, opt.get('follow', 0.85))
        hide = opt.get('hide', True)
        if hide == 'feet': hide = hidden_feet(F, g)
        elif hide is True: hide = hidden_body(F, g, **opt.get('hideopt', {}))
        elif callable(hide): hide = hidden_body(F, g, extra=lambda P: hide(F, P), **opt.get('hideopt', {}))
    else:
        g, mp = fn(name); hide = False
        if g.W is None: g.W = np.zeros((len(g.V), NBONE)); g.W[:, BI['head']] = 1
        g.va.setdefault('ao', np.ones(len(g.V))); g.va['scuff'] = scuffs(g)
    g.va = {k: v for k, v in g.va.items() if k in ('ao', 'scuff', 'sway')}
    g.W = np.asarray(g.W, np.float32)
    g.meta = {k: v for k, v in g.meta.items() if k in ('credit', 'credits', 'src')}
    return dict(kind=kind, body=bod, g=g, map=mp, hide=hide)


def build_hair(name):
    import styles
    styles.CUR = name
    hm, extra = styles.STYLES[name]()
    return dict(kind='hair', hm=hm.done(), extra=extra)


def job(a):
    kind, name = a; t = time.time(); p = f'{CACHE}/{kind}_{name}.pkl'
    try:
        r = build_item(name) if kind == 'i' else build_hair(name)
        open(p, 'wb').write(pickle.dumps(r))
        return f'{name} {time.time() - t:.1f}s'
    except Exception:
        if os.path.exists(p): os.remove(p)
        return f'FAILED {name}\n' + traceback.format_exc()


def load(kind, name): return pickle.load(open(f'{CACHE}/{kind}_{name}.pkl', 'rb'))


def pack_item(name, r, opt):
    g = r['g']; pk = Pack(qs=QS, **{k: v for k, v in opt.items() if k not in ('hide', 'hideopt', 'follow', 'neck')})
    key = np.concatenate([g.T.reshape(-1, 1), np.round(g.UV.reshape(-1, 2) * 8192), np.repeat(g.slot, 3)[:, None]], 1).astype(np.int64)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    TT = inv.reshape(-1, 3); src = u[:, 0]; uv = g.UV.reshape(-1, 2)[first]; slot = u[:, 3]
    flat = TT.ravel(); _, fi = np.unique(flat, return_index=True); rorder = flat[np.sort(fi)]
    _, fs = np.unique(src[rorder], return_index=True); isf = np.zeros(len(rorder), bool); isf[fs] = True
    order = np.concatenate([rorder[isf], rorder[~isf]]); rm = np.empty(len(src), int); rm[order] = np.arange(len(src))
    src, uv, slot, TT = src[order], uv[order], slot[order], rm[TT]
    vid = src[:isf.sum()]; loc = np.full(len(g.V), -1); loc[vid] = np.arange(len(vid))
    pk.meta.update(n=len(vid), slots=int(slot.max()) + 1, uvm=round(uv_metres(g), 3), tris=len(TT))
    if r['kind'] == 'wear': pk.meta['ref'] = r['body']
    else: pk.meta['head'] = 1
    pk.add('pos', np.round(g.V[vid] / QS), 'i2', 3); pk.add('dup', loc[src[len(vid):]], 'u2', 1)
    pk.add('uv', np.round(np.clip(uv, 0, 1) * 16383) * 4, 'u2', 2); pk.add('t0', TT, 'u2', 1)
    prev = TT
    for i, (f, mn) in enumerate(((0.4, 300), (0.13, 80)), 1):
        tgt = int(max(mn, len(TT) * f))
        if tgt < len(prev) * 0.9:
            t2 = simplify(g.V[src], prev, tgt, uv, [0.3, 0.3], flags=['Permissive'] if f < 0.2 else [])
            if len(t2): prev = t2; pk.add(f't{i}', t2, 'u2', 1)
    if slot.any(): pk.add('slot', slot, 'u1', 1)
    j, w = top4(g.W[vid]); w = w.astype(int) // 4 * 4; w[:, 0] = 255 - w[:, 1:].sum(1); j = j.copy(); j[w == 0] = 0
    pk.add('j', j, 'u1', 4); pk.add('w', w, 'u1', 4)
    att = np.stack([g.va['ao'][vid], g.va['scuff'][vid, 0], g.va['scuff'][vid, 1], g.va.get('sway', np.zeros(len(g.V)))[vid]], 1)
    pk.add('att', np.round(np.clip(att, 0, 1) * 63) * 4, 'u1')
    if r['hide'] is not False and np.any(r['hide']): pk.add('hide', np.packbits(r['hide']), 'u1')
    if r['kind'] == 'wear' and opt.get('neck', opt.get('hide', True) is not False):
        hn = hidden_neck(form(r['body']), g)
        if hn is not None: pk.add('nhide', np.packbits(hn), 'u1')
    if r['map']:
        from PIL import Image
        im = Image.open(f'{WORK}/wear/{name}.webp'); os.makedirs(f'{OUT}/w', exist_ok=True)
        shutil.copy(f'{WORK}/wear/{name}.webp', f'{OUT}/w/{name}.webp')
        pk.meta['map'] = 2 if im.size[1] > im.size[0] else 1
    elif os.path.exists(f'{OUT}/w/{name}.webp'): os.remove(f'{OUT}/w/{name}.webp')
    pk.save(f'w/{name}.bin')


def pack_hair(name, r):
    hm = r['hm']; meta = dict(r['extra']); pk = Pack(hq=HQ, **meta)
    C = hm.cards
    if C:
        hdr = np.array([[len(c['p']), c['tile'], c['cols'], c['layer'], round(c['rnd'] * 255), round(c['bend'] * 255), round(c['a0'] * 255), round(c['fade'] * 255)] for c in C])
        pk.add('cards', hdr, 'u1')
        P = np.concatenate([c['p'] for c in C]); N = np.concatenate([norm(c['n']) for c in C]); wd = np.concatenate([c['w'] for c in C])
        pk.add('cp', np.round(P / HQ), 'i2', 3)
        pk.add('cn', np.stack([np.round(N[:, 0] * 60) + 64, np.round(N[:, 1] * 60) + 64, np.round(N[:, 2] * 60) + 64, np.clip(np.round(wd / 0.0004), 0, 255)], 1), 'u1', 4)
    if hm.shells:
        V, T, UV, tan, N, att = hm.shells
        pk.add('sp', np.round(V / HQ), 'i2', 3); pk.add('suv', np.round(np.clip(UV, 0, 1) * 16383) * 4, 'u2', 2); pk.add('st0', T, 'u2', 1)
        pk.add('stn', np.concatenate([np.round(norm(tan) * 120), np.round(norm(N) * 120)], 1), 'i1', 6)
        pk.add('sa', u8(att[:, [0, 3]]), 'u1')
        for i, t in enumerate(hm.lods or [], 1): pk.add(f'st{i}', t, 'u2', 1)
    os.makedirs(f'{OUT}/h', exist_ok=True)
    if meta.get('tex'): shutil.copy(f'{WORK}/hair/{name}.webp', f'{OUT}/h/{name}.webp')
    pk.save(f'h/{name}.bin')


def jobs():
    import wardrobe, styles
    return [('i', n) for n in wardrobe.ITEMS] + [('h', n) for n in styles.STYLES]


def build(only=()):
    import wardrobe
    todo = [j for j in jobs() if not os.path.exists(f'{CACHE}/{j[0]}_{j[1]}.pkl') or 'all' in only or j[1] in only or any(o.endswith('*') and j[1].startswith(o[:-1]) for o in only)]
    for b in sorted({wardrobe.ITEMS[n][1] for k, n in todo if k == 'i' and wardrobe.ITEMS[n][1]}): form(b)
    kit.cage(); kit.head_cage()
    nj = int(os.environ.get('JOBS', 3))
    if len(todo) > 3 and nj > 1:
        import subprocess
        env = {**os.environ, 'NUMBA_NUM_THREADS': '1', 'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}
        ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), '--jobs'] + [f'{k}:{n}' for k, n in todo[i::nj]], env=env) for i in range(nj)]
        for p in ps: p.wait()
    else:
        for j in todo: print(job(j), flush=True)
    return todo


def pack(used=None, only=None):
    import wardrobe
    credits = {}; live = set()
    for k, n in jobs():
        if used is not None and n not in used: continue
        if not os.path.exists(f'{CACHE}/{k}_{n}.pkl'): print('missing', n); continue
        d = 'w' if k == 'i' else 'h'; live.add(f'{d}/{n}')
        r = load(k, n)
        if k == 'i':
            m = r['g'].meta
            for c in ([m['credit']] if 'credit' in m else []) + m.get('credits', []): credits[c[0]] = c
        if only is not None and (k, n) not in only and os.path.exists(f'{OUT}/{d}/{n}.bin'): continue
        if k == 'i': pack_item(n, r, wardrobe.ITEMS[n][3])
        else: pack_hair(n, r)
    for f in glob.glob(f'{OUT}/w/*') + glob.glob(f'{OUT}/h/*'):
        if os.path.splitext(os.path.relpath(f, OUT))[0] not in live: os.remove(f)
    shutil.copy(f'{WORK}/hair/cards.webp', f'{OUT}/kit/cards.webp')
    json.dump(sorted(credits.values()), open(os.path.join(HERE, 'credits.json'), 'w'), indent=0)


if __name__ == '__main__':
    if sys.argv[1:2] == ['--jobs']:
        for a in sys.argv[2:]: print(job(a.split(':')), flush=True)
    else:
        build(sys.argv[1:])
