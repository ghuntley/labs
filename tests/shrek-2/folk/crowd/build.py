"""Builds the crowd packs in games/shrek-2/assets/folk/crowd/.
  python3 tests/shrek-2/folk/crowd/build.py [pack ...] [--motion] [--extra]
Derives light, textured people from the built folk packs and from extra outfits made by extra.py."""
import os, sys, json, time, subprocess
from multiprocessing import get_context
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
import roster

DEST = os.environ.get('CROWD_OUT', os.path.join(ASSETS, 'crowd'))
MOTION = os.path.join(CW, 'motion')
SET_BASE = dict(man='man', woman='woman', stout='stout', small='small', kid='small', dwarf='dwarf')
BUDGET = dict(body=1400, head=420, wear=240, hands=150, yoke=70)
LOD = (0.42, 0.15)


def role_of(ref):
    pk, pt = ref.split('/')
    if pt in ('hands', 'yoke'): return pt
    return 'head' if PARTS.get(ref, {}).get('eyes') else None


def motion(name):
    meta = json.load(open(os.path.join(MOTION, name + '.json')))
    raw = np.fromfile(os.path.join(MOTION, name + '.bin'), np.int16).reshape(-1, 4 + NB * 4).astype(float)
    return meta, raw


def qmat(q):
    x, y, z, w = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 10, 3, 12, 13, 14, 15, 0, 17, 18, 0, 20, 21, 0, 0, 15, 10, 3]


def fk(meta, fr):
    rest = np.array(meta['rest']).reshape(-1, 3); R = [None] * NB; T = np.zeros((NB, 3))
    for i in range(NB):
        l = qmat(fr[4 + i * 4:8 + i * 4]); p = PARENT[i]
        if p < 0: R[i] = l; T[i] = rest[i] + fr[:3] / 8000
        else: R[i] = R[p] @ l; T[i] = T[p] + R[p] @ (rest[i] - rest[p])
    return R, T


def make_part(job):
    key, ref, mset, role, opt = job
    rig = Rig(SET_BASE[mset])
    if role == 'prop':
        fn, hold = PROPS[ref]; meta, raw = motion(mset); rest = np.array(meta['rest']).reshape(-1, 3)
        k = 1.0 if rig.H > 1.5 else 0.8
        P = fn(k)
        if hold == 'load':
            clip = meta['clips']['idle@load']; R, T = fk(meta, raw[clip['at']])
            mid = (T[BI['prop_l']] + T[BI['prop_r']]) / 2 + A(0, 0.02, 0.06 * k)
            c = BI['upperchest']; at = R[c].T @ (mid - T[c]) + rest[c]
            return key, P.pieces('upperchest', at, 0.7, R[c].T), dict(hold=hold)
        bone = 'prop_l' if hold == 'basket' else 'prop_r'
        if hold in ('pole', 'cane'):
            # long shafts end at the ground
            clip = meta['clips']['idle@' + hold]; R, T = fk(meta, raw[clip['at']]); floor = -(T[BI[bone]][1] - 0.02); low = P.low
            for m, _, _ in P.parts:
                lo = m.v[:, 1].min()
                if lo < -0.5 * k: m.v[:, 1] = np.where(m.v[:, 1] < 0, m.v[:, 1] * floor / low, m.v[:, 1])
        return key, P.pieces(bone, rest[BI[bone]], 0.6), dict(hold=hold)
    S = Source(ref, rig, opt)
    budget = int(opt.get('tris', BUDGET[role]) * opt.get('q', 1.0) * (0.75 if rig.H < 1.5 and role == 'body' else 1))
    info = dict(refs={SLOTS[s - 1]: '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in srgb(c)) for s, c in S.refs().items()})
    if role == 'head':
        ps = head_pieces(S, budget, opt)
        e = S.eyes[0]['c']
        info.update(mouth=[round(float(x), 4) for x in S.mouth], mw=round(S.mw, 4), eye=[round(e[0], 4), round(e[1], 4), round(e[2], 4), round(S.eyes[0]['r'], 4)])
    else:
        o = dict(opt)
        if role == 'yoke': o.update(dens=0.6)
        if role == 'wear': o.setdefault('dens', 1.1); o.setdefault('bands', True); o.setdefault('thin', 0.012); o.setdefault('minA', 0.0015); o.setdefault('reach', 0.3)
        occ = None
        if role == 'wear':
            # the skull hides the inside of hair and hats
            hp = rig.pos['head']; fs = rig.body['faceSize']
            occ = sphere(hp + A(0, fs * 0.33, 0.01), (fs * 0.24, fs * 0.33, fs * 0.3), 12, 8)
        if role == 'yoke' and opt.get('under'):
            U = Source(opt['under'], rig); occ = Mesh(U.m.v, U.m.f, U.m.n); o['reach'] = 0.15; o['vis'] = 0.2
        ps = mitten(S) if role == 'hands' else body_pieces(S, budget, occ, o)
    for p in ps:
        if p.src is not None: p.src.morphs = None; p.src.dense = None; p.src.pack = p.src.pack if isinstance(p.src.pack, str) else p.src.pack.name
        if 'brows' in p.extra and p.extra['brows'] is not None: p.extra['brows'] = p.extra['brows'].m
    return key, ps, info


def fresh():
    import src; src._simp = None


def revive(ps):
    for p in ps:
        if p.src is not None and isinstance(p.src.pack, str): p.src.pack = Pack.get(p.src.pack)
        if isinstance(p.extra.get('brows'), Mesh): p.extra['brows'] = p.extra['brows'].bvh()
    return ps


def top3(W):
    i = np.argsort(-W, 1)[:, :3]; w = np.take_along_axis(W, i, 1)
    w = np.where(w < 0.04, 0, w); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    return i, w


def build(name):
    spec = roster.PACKS[name]; t0 = time.time()
    jobs = {}
    def want(ref, mset, role=None, **opt):
        role = role or role_of(ref) or 'body'
        o = dict(spec.get('opts', {}).get(ref, {})); o.update(opt)
        if spec.get('q'): o['q'] = spec['q']
        if spec.get('dens') and role == 'body': o.setdefault('dens', spec['dens'])
        if spec.get('fdens') and role == 'head': o.setdefault('dens', spec['fdens'])
        key = f'{mset}:{ref}' + (':' + json.dumps(o, sort_keys=True) if o else '')
        jobs[key] = (key, ref, mset, role, o); return key
    looks = []
    for L in spec['looks']:
        ms = L['set']; skin = roster.SKIN.get(SET_BASE[ms])
        out = dict(L); body = L['body']
        out['body'] = [want(body, ms, 'body')]
        if skin and not L.get('bare'):
            out['body'].append(want(skin + '/hands', ms))
            if L.get('yoke', SET_BASE[ms] == 'woman'): out['body'].append(want(skin + '/yoke', ms, under=body))
        fo = dict(face=L['face']) if 'face' in L else {}
        out['heads'] = [want(h, ms, 'head', **fo) for h in L.get('heads', [])]
        out['wear'] = [[want(w, ms, 'wear') for w in (x if isinstance(x, (list, tuple)) else [x])] if x else [] for x in L.get('wear', [None])]
        out['props'] = [want(p, ms, 'prop') if p else None for p in L.get('props', [None])]
        out.pop('face', None); out.pop('bare', None); out.pop('yoke', None)
        looks.append(out)
    ensure({j[1].split('/')[0] for j in jobs.values() if j[3] != 'prop'})
    todo = [j for j in jobs.values() if j[3] != 'prop']
    with get_context('fork').Pool(int(os.environ.get('FOLK_JOBS', 4)), initializer=fresh) as pool: res = pool.map(make_part, todo, chunksize=1)
    res += [make_part(j) for j in jobs.values() if j[3] == 'prop']
    parts = {k: (revive(ps), info) for k, ps, info in res}
    print(f'{name}: {len(parts)} parts derived in {time.time() - t0:.0f}s', flush=True)
    allp = [p for ps, _ in parts.values() for p in ps]
    size = spec.get('size', 2048)
    tpu = layout(allp, size, 4 if size >= 2048 else 3)
    C, M = bake(allp, size, spec.get('ss', 2))
    print(f'  baked {size}px at {tpu:.0f} px/m in {time.time() - t0:.0f}s', flush=True)
    os.makedirs(DEST, exist_ok=True)
    save_img(os.path.join(DEST, name + '_c.webp'), C, spec.get('cq', 82))
    save_img(os.path.join(DEST, name + '_m.webp'), M, 80, size // 2 if size >= 2048 else size)

    # ---- pack geometry
    ids = {k: i for i, k in enumerate(parts)}
    V, N, UV, J, W, SF, SL, IDX = [], [], [], [], [], [], [], []
    nv = ni = 0; table = []
    for k, (ps, info) in parts.items():
        role = jobs[k][3]
        if not ps: table.append(dict(name=jobs[k][1], role=role, v=[nv, 0], lod=[[ni, 0]] * 3, **info)); continue
        kk = Rig(SET_BASE[jobs[k][2]]).k
        if role == 'prop':
            l1 = lower(ps, 0.5, 8); l2 = lower(ps, 0.25, 4, 0.004)
        elif role == 'hands':
            l1 = lower(ps, 0.35, 12, 0, ['Permissive']); l2 = lower(ps, 0.12, 12, 0, ['Permissive'])
        elif role == 'wear':
            l1 = lower(ps, LOD[0], 8, 0.0015 * kk * kk); l2 = lower(ps, LOD[1], 8, 0.006 * kk * kk, ['Permissive'])
            if not any(len(f) for f in l2): l2 = l1
        else:
            l1 = lower(ps, LOD[0], 8, 0.0015 * kk * kk); l2 = lower(ps, LOD[1], 6, 0.012 * kk * kk)
            if not any(len(f) for f in l2): l2 = l1
        # order vertices so that coarse levels use a prefix
        m = merge([p.low for p in ps]); off = np.cumsum([0] + [len(p.low.v) for p in ps])
        L = [m.f, np.vstack([f + o for f, o in zip(l1, off)]), np.vstack([f + o for f, o in zip(l2, off)])]
        rank = np.full(len(m.v), 3)
        for li in (0, 1, 2): rank[L[li].ravel()] = np.minimum(rank[L[li].ravel()], 2 - li)
        order = np.argsort(rank, kind='stable'); order = order[rank[order] < 3]
        inv = np.full(len(m.v), -1); inv[order] = np.arange(len(order))
        m = m.take(order, inv[L[0]]); L = [inv[f] for f in L]
        cnt = [int((rank[order] <= 2 - li).sum()) for li in range(3)]
        j, w = top3(m.w)
        V.append(m.v); N.append(m.n); UV.append(m.a['st']); J.append(j); W.append(w)
        kind = m.a['kind'].copy()
        if role == 'head': kind = np.where((kind == C_SKIN) | (kind == C_EYE), 6, kind)
        SF.append(np.stack([m.a['ao'], m.a['rough'], m.a['metal'], kind], 1)); SL.append(np.hstack([m.a['slots'], (m.a['emit'] > 0.3)[:, None]]))
        ent = dict(name=jobs[k][1], role=role, v=[nv, len(m.v)], vc=cnt, lod=[], **info)
        for f in L: IDX.append(f); ent['lod'].append([ni, f.size]); ni += f.size
        nv += len(m.v); table.append(ent)
    V, N, UV, J, W, SF, SL = map(np.vstack, (V, N, UV, J, W, SF, SL)); IDX = np.concatenate([f.ravel() for f in IDX])
    lo, hi = V.min(0), V.max(0); q = (hi - lo).max() / 16383
    P4 = np.zeros((nv, 4), np.uint16); P4[:, :3] = np.round((V - lo) / q)
    N4 = np.zeros((nv, 4), np.int8); N4[:, :3] = np.round(N * 127)
    U2 = (np.round(np.clip(UV, 0, 1) * 8191) * 8).astype(np.uint16)
    J4 = np.zeros((nv, 4), np.uint8); J4[:, :3] = np.where(W > 0, J, 0); J4[:, 3] = SF[:, 3]
    W4 = np.zeros((nv, 4), np.uint8); W4[:, 0] = np.round(W[:, 0] * 255); W4[:, 1] = np.minimum(np.round(W[:, 1] * 255), 255 - W4[:, 0].astype(int))
    W4[:, 2] = np.round(np.clip(SF[:, 0], 0, 1) * 15) * 17; W4[:, 3] = np.where(SF[:, 2] > 0.4, 0, 64 + np.round(np.clip(SF[:, 1], 0, 1) * 11) * 16)
    S4 = SL.astype(np.uint8)
    d = os.path.join(CW, 'out', name); os.makedirs(d, exist_ok=True)
    blob = bytearray(); arrays = {}
    def put(k, a, t, c, mode=None):
        a = np.ascontiguousarray(a, dtype={'u32': '<u4', 'u16': '<u2', 'u8': 'u1', 'i8': 'i1'}[t])
        while len(blob) % 4: blob.append(0)
        arrays[k] = dict(o=len(blob), n=a.size // c, c=c, t=t, **({'mode': mode} if mode else {})); blob.extend(a.tobytes())
    put('pos', P4, 'u16', 4); put('nrm', N4, 'i8', 4); put('uv', U2, 'u16', 2); put('j', J4, 'u8', 4); put('w', W4, 'u8', 4); put('s', S4, 'u8', 4); put('idx', IDX, 'u16', 1, 'TRIANGLES')
    for L_ in looks:
        L_['body'] = [ids[x] for x in L_['body']]; L_['heads'] = [ids[x] for x in L_['heads']]
        L_['wear'] = [[ids[x] for x in g] for g in L_['wear']]; L_['props'] = [ids[x] if x else -1 for x in L_['props']]
    meta = dict(name=name, q=[*map(float, lo), float(q)], parts=table, looks=looks, sets=sorted({L_['set'] for L_ in looks}))
    open(os.path.join(d, 'data.bin'), 'wb').write(blob); json.dump(dict(meta=meta, arrays=arrays), open(os.path.join(d, 'manifest.json'), 'w'))
    subprocess.check_call(['node', os.path.join(CDIR, 'pack.mjs'), 'mesh', os.path.join(d, 'manifest.json'), os.path.join(DEST, name + '.bin')])
    for L_ in looks[:40]:
        g = L_['body'] + L_['heads'][:1] + L_['wear'][0]
        print('   ', L_['set'], table[L_['body'][0]]['name'], [sum(table[i]['lod'][l][1] for i in g) // 3 for l in range(3)])
    kb = sum(os.path.getsize(os.path.join(DEST, f)) for f in os.listdir(DEST) if f.startswith(name + '.') or f.startswith(name + '_')) // 1024
    print(f'{name}: {kb} KB, {time.time() - t0:.0f}s', flush=True)


def build_motion():
    subprocess.check_call(['node', os.path.join(CDIR, 'motion.mjs'), MOTION])
    os.makedirs(DEST, exist_ok=True)
    used = sorted({L['set'] for s in roster.PACKS.values() for L in s['looks']})
    subprocess.check_call(['node', os.path.join(CDIR, 'pack.mjs'), 'motion', MOTION, os.path.join(DEST, 'motion.bin'), *used])


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--extra' in sys.argv or (not args and '--motion' not in sys.argv and os.path.exists(os.path.join(CDIR, 'extra.py'))):
        subprocess.check_call([sys.executable, os.path.join(CDIR, 'extra.py')], env={**os.environ, 'CAST_OUT': EXTRA, 'CAST_WORK': os.path.join(CW, 'xw')})
        os.execv(sys.executable, [sys.executable, __file__, '--built', *args])
    if '--motion' in sys.argv or not args or not os.path.exists(os.path.join(DEST, 'motion.bin')): build_motion()
    if '--motion' in sys.argv and not args: sys.exit()
    todo = args or list(roster.PACKS)
    # one process per pack: forking workers after threads have started can deadlock
    if len(todo) > 1:
        for n in todo: subprocess.check_call([sys.executable, __file__, n])
    else: build(todo[0])
