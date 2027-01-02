"""Builds the new heads.
    python build.py rig          the topology, movements and maps every head shares
    python build.py renton ...   one person's head, and the bodies that wear it
"""
import sys, os, pickle, json, functools
import numpy as np, cv2
from scipy.spatial import cKDTree
from geo import *
import headmodel as gnm, lids, lashes, facerig, topo, teeth, measures, portrait, strands, neck, old, store, headmaps, cuts, groom
from portrait import lin, srgb
from people import PEOPLE
from pack import Pack
from old import BONES, BI

O = np.array([0, 0.25, 0.03])  # origin of positions in the model's own space


@functools.lru_cache(None)
def all_tris():
    H = gnm.head(); return H.T[~H.faces(H.g('eyes'))]


def normals(V): return vnormals(V, all_tris())


def regions():
    """Per vertex of the model: thinness, inside the mouth, on a lid, how tightly curved."""
    H = gnm.head(); V = H.V; A = lids.adj(); uv = headmaps.vuv()
    thin = sample(headmaps.thin_skin(1024), uv) * H.g('skin_exterior')
    inside = smooth(H.g('mouth_sock').astype(float), A, 1)
    inside = np.maximum(inside, H.g('mouth_sock'))
    d = np.minimum(lids.edge_dist(1), lids.edge_dist(-1))
    lid = ss(0.012, 0.004, d) * H.g('skin')
    N = normals(V); S = smooth(V, A, 10)
    curv = np.clip(((V - S) * N).sum(1) * 600 + 0.3, 0, 1)
    curv = smooth(curv, A, 3)
    return np.c_[thin, inside, lid, curv]


def build_rig():
    H = gnm.head(); skin, mouth = topo.parts(); order, idx = topo.points()
    pk = Pack(n=len(order), o=r4(O), q=store.Q, eyeR=lids.EYE_R, head=BI['head'])
    store.pos(pk, 'tmpl', H.V[order], O)
    pk.add('reg', np.round(regions()[order] * 255), 'u1')
    for name, p in (('skin', skin), ('mouth', mouth)):
        pk.add(name + '.src', idx[p.vid], 'u2'); pk.add(name + '.uv', np.round(p.uv * 65535), 'u2')
        for i, t in enumerate(p.L): pk.add(f'{name}.i{i}', t, 'u2')
        pk.meta[name] = p.count
    N0 = normals(H.V)
    S = dict(facerig.shared()); C = facerig.combos()
    for k, (a, b, d) in C.items(): S[k] = d
    pk.meta['combos'] = [[k, a, b] for k, (a, b, d) in C.items()]
    pk.meta['give'] = facerig.GIVE
    pk.meta['shapes'] = store.shapes(pk, 's', {k: (d[order], (normals(H.V + d) - N0)[order]) for k, d in S.items()})
    anc, _, uv, T, kind = lashes.build()
    uv2 = np.zeros_like(uv)
    for k, (t, v0, v1) in enumerate((('lash', 0.5, 1.0), ('lash2', 0.25, 0.5))):
        u0, r0, u1, r1 = strands.tile_uv(t); s = kind == k
        uv2[s, 0] = lerp(u0, u1, uv[s, 0]); uv2[s, 1] = lerp(r0, r1, (uv[s, 1] - v0) / (v1 - v0))
    pk.add('lash.src', idx[anc], 'u2'); pk.add('lash.uv', np.round(uv2 * 65535), 'u2'); pk.add('lash.i', T, 'u2')
    pk.add('lash.k', kind * 2 + (H.V[anc, 0] < 0), 'u1')
    pk.meta['tiles'] = [r4(strands.tile_uv(t)) for t in strands.TILE_IDS]
    # shared maps
    wr = np.stack(cached('wr2', lambda: headmaps.wrinkle_canvas(n=512)), -1)
    pk.add('t.wr', store.webp(wr, 85))
    pk.add('t.pore', store.webp(headmaps.pore_tile(512), 88))
    pk.add('t.eye', store.webp(cached('eye1', lambda: headmaps.eye_tex(512)), 90))
    mc, mt = cached('mouth6', lambda: headmaps.mouth_tex(512))
    pk.add('t.mouth', store.webp(srgb(mc), 88))
    pk.add('t.strands', store.webp(cached('strands3', strands.atlas), 88))
    pk.save(f'{OUT}/look/rig.bin')


# ------------------------------------------------------------------ one person
def kept(cid, name, deps, key, make):
    """A result kept on disk until its sources or options change."""
    p = f'{WORK}/{cid}/{name}.pkl'; key = json.dumps(key, sort_keys=True, default=str)
    stamp = max(os.path.getmtime(d if os.path.isabs(d) else f'{HERE}/{d}') for d in deps)
    if os.path.exists(p) and os.path.getmtime(p) > stamp:
        k, R = pickle.load(open(p, 'rb'))
        if k == key: return R
    R = make(); os.makedirs(os.path.dirname(p), exist_ok=True); pickle.dump((key, R), open(p, 'wb')); return R


def maps_of(cid, o, under=None, tag=''):
    def make():
        R = portrait.compose(portrait.load(cid), o, under=under)
        return {k: (v.astype(np.float32) if isinstance(v, np.ndarray) else v) for k, v in R.items()}
    return dict(kept(cid, 'maps', ['portrait.py', portrait.fit_path(o.get('face', cid))], [o, tag], make))


def groom_of(cid, o):
    h = o.get('hair')
    if not h: return None
    def make():
        tex, G, under = cuts.grow(h, o.get('maps', {}).get('seed', 1), portrait.seen_hairline(portrait.load(o.get('face', cid))))
        return tex.astype(np.float32), {**G.shells[0], 'guides': G.guides}, G.cards, under
    return kept(cid, 'groom', ['groom.py', 'cuts.py', 'portrait.py', portrait.fit_path(o.get('face', cid))], {k: v for k, v in h.items() if k not in cuts.LOOKS}, make)


def face_of(cid, o):
    """The resting head of a person in the model's space."""
    H = gnm.head(); f = portrait.load(o.get('face', cid))
    c = measures.nudge(f['identity'], **o.get('shape', {}))
    V = H.shape(c); J = H.joints(c)
    if o.get('socket'): V = lids.socket(V, J, o['socket'])
    if o.get('lids'): V = lids.fit_opening(V, J, *o['lids'])
    V = V + facerig.seal_lips(V)
    V = V + teeth.tidy(o.get('tidy', 0.3)) + teeth.uneven(o.get('uneven', 1.0), o.get('maps', {}).get('seed', 1))
    V = V + teeth.seat(V, o.get('show', 0.002))
    return V, J


def collar(cid):
    """The opening of a body's neck and the weights round it."""
    m, P = old.read(cid)
    if 'body' in m: m2, P = old.read(m['body'])
    b = next(p for p in P if p['kind'] == 'body')
    c = np.array([0, 0, m['J']['neck'][2] + 0.02])
    r = neck.opening(b, c, m['J']['head'][1])
    if r is None: return c, None
    return c, (*r, neck.clearance(b, c, r[0][:, 1].min()))


def seated(W0, c, col, o):
    if not col: return W0
    return neck.fit(W0, c, col[0], girth=o.get('girth', 1.0), clear=col[2])[0]


def cards_out(pk, key, C, o, anchors=None):
    """Cards grouped by their number of points."""
    groups = {}
    for i, c in enumerate(C.L): groups.setdefault(len(c['p']), []).append(i)
    tab = []
    for K, ids in groups.items():
        L = [C.L[i] for i in ids]; k = f'{key}{K}'
        P = np.stack([c['p'] for c in L]); N = np.stack([c['n'] for c in L])
        store.pos(pk, k + '.p', P.reshape(-1, 3), o)
        store.nrm(pk, k + '.n', N[:, [0, -1]].reshape(-1, 3))
        A = np.array([[c['w'] / 0.05, c['depth'], c['taper'], c['twist'] / 3 + 0.5, c['alpha'], c['r'], c['tint']] for c in L])
        pk.add(k + '.a', np.c_[np.round(np.clip(A, 0, 1) * 255), [c['tile'] for c in L], [c['kind'] for c in L]], 'u1')
        if anchors is not None: pk.add(k + '.s', anchors[ids], 'u2')
        tab.append([K, len(L)])
    pk.meta[key] = tab


def build(cid):
    o = PEOPLE[cid]; H = gnm.head(); order, idx = topo.points(); skin, mouth = topo.parts()
    G = groom_of(cid, o)
    R = maps_of(o.get('face', cid), o.get('maps', {}), G[3] if G else None, json.dumps(o.get('hair'), sort_keys=True))
    V, J = face_of(cid, o)
    meta, parts = old.read(cid)
    oh = next(p for p in parts if p['kind'] == 'head')
    k = o.get('scale', 1.0)
    mid = (J[2] + J[3]) / 2 * [0, 1, 1]
    eye = np.array(meta['eye']) * [0, 1, 1] + o.get('move', [0, 0, 0])
    to = lambda X: (X - mid) * k + eye

    c, col = collar(cid)
    W0 = to(V)
    W = seated(W0, c, col, o)
    Wt = neck.weights(W, c, oh, *(col[:2] if col else (None, None)))
    N = normals(W)
    org = np.round(eye, 3)
    pk = Pack(id=cid, o=r4(org, 3), k=k, lead=o.get('lead', 0))
    store.pos(pk, 'p', W[order], org); store.nrm(pk, 'n', N[order]); store.weights(pk, 'b', Wt[order])

    B = facerig.blinks(V, J)
    pk.meta['shapes'] = store.shapes(pk, 's', {n: (d[order] * k, (normals(V + d) - normals(V))[order]) for n, d in B.items()})

    # eyes
    op = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    base = R['base'].astype(float)
    pk.meta['eyes'] = dict(at=r4(to(J[2:4]), 5), r=round(lids.EYE_R * k, 5), open=r4(op, 3), iris=r4(lin(hexc(o.get('iris', '#4a3020')))), red=o.get('red', 0.3))
    pk.meta['tone'] = r4(base); pk.meta['teeth'] = r4(lin(hexc(o.get('teeth', '#ffffff')))); pk.meta['age'] = o.get('age', 0.2)
    pk.meta['eye'] = r4(to(J[2]))

    # lashes
    ls = o.get('lash', 0.85)
    L0 = lashes.place(V, J, ls); L1 = lashes.place(V + B['eyeBlinkL'] + B['eyeBlinkR'], J, ls, 1.0)
    store.pos(pk, 'lash.p', to(L0), org); pk.add('lash.d', np.round((L1 - L0) * k * 40000), 'i2')

    # hair of the face
    alb = R['alb'].astype(float); hairm = R['hair'].astype(float); rough = R['rough'].astype(float); nrm = R['nrm'].astype(float)
    hairc = R['hairc'].astype(float); browc = R['browc'].astype(float)
    if 'browc' in o: browc = lin(hexc(o['browc']))
    tachec = np.median(alb[R['tache'] > 0.7], 0) if (R['tache'] > 0.7).sum() > 50 else hairc
    if 'tachec' in o: tachec = lin(hexc(o['tachec']))
    F = strands.Face(V, {n: R[n] for n in ('brow', 'tache', 'beard')}, seed=o.get('maps', {}).get('seed', 1))
    C = strands.Cards(); relief = np.zeros(hairm.shape)
    for kind, opt, c_ in (('beard', 'stubble', hairc), ('brow', 'brows', browc * 0.7), ('tache', 'tache', tachec)):
        if o.get(opt) is None: continue
        if kind == 'tache':  # a light shadow under the growth, so that the strands carry it and skin shows at its edges
            tm = R['tache'].astype(float); core = ss(0.3, 1.0, headmaps.blur(tm, 6)); wide = np.clip(headmaps.blur(tm, 3) * 1.3, 0, 1)
            under_ = lin(lerp(srgb(base * 0.8), srgb(c_ * 1.3), (0.2 + 0.5 * core)[..., None]))
            alb = lerp(alb, under_, (wide * 0.9 * (1 - R['lips']))[..., None])
            hairm = hairm * (1 - wide * (1 - core * 0.6))
        cov, val = strands.grow(F, C, kind, o[opt])
        ink = np.clip(cov * o[opt].get('k', 0.8), 0, 1)[..., None]
        alb = lerp(alb, c_ * ((0.3 + 1.6 * val) if kind == 'tache' else (0.5 + val))[..., None], ink)
        hairm = np.maximum(hairm, cov); rough = lerp(rough, 0.7, cov * 0.7); relief += cov * (0.5 + val)
    rn = height_to_normal(relief, 0.5) - 0.5
    nrm = np.clip(nrm + rn * [1, 1, 0], 0, 1)
    if len(C):
        ext = np.where(H.g('skin_exterior')[order])[0]; tree = cKDTree(V[order[ext]])
        jaw = facerig.shared()['jawOpen'][order][:, 1]
        P = np.stack([cd['p'] for cd in C.L]); K = P.shape[1]
        anc = ext[tree.query(P.reshape(-1, 3))[1]].reshape(len(P), K)
        # every point of a card stays with the lip its root grows from
        anc = np.where(np.abs(jaw[anc] - jaw[anc[:, :1]]) < 0.004, anc, anc[:, :1])
        for cd in C.L: cd['p'] = to(cd['p'])
        cards_out(pk, 'fuzz', C, org, anc)
    pk.meta['fuzzc'] = [r4(browc * 0.15), r4(browc * 0.6), r4(tachec * 1.3)]

    # hair of the head
    hd = o.get('hd', 1024)
    if G:
        hc = o['hair']; tex, sh, cl, _ = G; move = groom.fit_to(V)
        gc = lin(hexc(hc['c'])) if 'c' in hc else hairc * hc.get('gain', 1.0)
        store.pos(pk, 'shell.p', to(move(sh['V'])), org); store.nrm(pk, 'shell.n', sh['N']); store.nrm(pk, 'shell.f', sh['F'])
        pk.add('shell.uv', np.round(sh['uv'] * 65535), 'u2'); pk.add('shell.a', np.round(sh['along'] * 255), 'u1'); pk.add('shell.i', sh['T'], 'u2')
        pk.add('shell.i1', simplify(sh['V'], sh['T'], len(sh['T']) // 3, sh['uv'], [0.5, 0.5]), 'u2')
        HC = strands.Cards()
        for cd in cl:
            w = cd['w']; n_ = len(w)
            if n_ > 7: continue
            HC.L.append(dict(p=to(move(cd['p'])), n=cd['n'], w=w.max(), tile=cd['tile'], r=cd['r'], depth=0.75 + 0.2 * cd['r'], taper=float(np.clip(1 - w[-1] / w.max(), 0, 1)),
                             twist=0.0, alpha=1.0, tint=cd['a0'], kind=0))
        if len(HC): cards_out(pk, 'hair', HC, org)
        pk.meta['groom'] = dict(c=r4(gc), rough=hc.get('rough', 0.45), shine=hc.get('shine', 1.0), sway=hc.get('sway', 0.0))
        I, A = tex[..., 0].astype(float), tex[..., 1].astype(float)
        ht = np.dstack([I, I, I, A])  # coverage rides in alpha, where the motion pass looks for it
        pk.add('t.hair', store.webp(ht, 80, 384)); store.save(ht, f'{cid}_h.webp', 84)
        if o.get('lead'):  # guides for hair drawn strand by strand, fetched on desktop tiers only
            gp, gn, gd = sh['guides']; n_, K, _ = gp.shape
            fb = dict(per=10, spread=0.006, clump=0.6, width=0.00035, frizz=0.0008); fb.update(hc.get('fibres', {}))
            fp = Pack(o=r4(org, 3), n=n_, K=K, **fb)
            q = np.round((to(move(gp.reshape(-1, 3))).reshape(n_, K, 3) - org) * store.Q).astype(np.int64)
            fp.add('root', np.diff(q[:, 0], axis=0, prepend=0).T, 'i2')
            sc = max(2, int(np.ceil(np.abs(np.diff(q, axis=1)).max() / 127)))
            fp.meta['step'] = sc; fp.add('d', np.round(np.diff(q, axis=1) / sc).transpose(2, 1, 0), 'i1')
            store.nrm(fp, 'nrm', gn[:, [0, -1]].reshape(-1, 3)); fp.add('dens', np.round(np.clip(gd, 0, 1) * 255), 'u1')
            fp.save(f'{OUT}/look/{cid}_s.bin'); pk.meta['groom']['fibres'] = 1
        # for the copies seen from afar
        pk.add('t.hairfar', store.webp(np.dstack([srgb(gc * (0.35 + 1.3 * I)[..., None]), A]), 75, 128))

    # maps
    alb = srgb(np.clip(alb, 0, 1))
    nrm = np.dstack([nrm[..., 0], nrm[..., 1], rough])
    aux = np.dstack([R['ao'], R['cav'], np.clip(hairm, 0, 1)])
    # one sheet holds both sets of data side by side, to spare a sampler
    data = np.concatenate([nrm, aux], 1)
    pk.add('t.alb', store.webp(alb, 82, 512)); pk.add('t.nrm', store.webp(data, 80, 512))
    store.save(alb, f'{cid}_c.webp', 92, hd); store.save(data, f'{cid}_n.webp', 80, hd * 2)
    pk.save(f'{OUT}/look/{cid}.bin')
    pickle.dump(dict(W=W, W0=W0, Wt=Wt, c=c, eye=pk.meta['eye'], base=base), open(f'{WORK}/{cid}/head.pkl', 'wb'))

    for b in old.everyone():
        m, _ = old.raw(b)
        if b == cid or m.get('head') == cid:
            if b not in PEOPLE or b == cid: body(b, cid)


def body(b, cid):
    """An earlier body, made ready for the new head."""
    order, idx = topo.points(); h = pickle.load(open(f'{WORK}/{cid}/head.pkl', 'rb')); o = PEOPLE[cid]
    meta, v = old.raw(b); v = dict(v)
    gone = [p['k'] + '.' for p in meta['parts'] if p['kind'] in ('head', 'hair')]
    v = {k: a for k, a in v.items() if not any(k.startswith(g) for g in gone)}
    meta = dict(meta); meta['parts'] = [p for p in meta['parts'] if p['kind'] not in ('head', 'hair')]
    meta.pop('head', None); meta['face'] = cid; meta['eye'] = h['eye']
    _, parts = old.read(b)
    _, op = old.read(cid); oh = next(p for p in op if p['kind'] == 'head')
    for p in parts:
        if p['kind'] == 'body' and 'skin' in p: v[p['k'] + '.c'] = match_skin(p, h['base'])
    pk = old.rewrite(b, meta, v)
    if b != cid:
        c, col = collar(b)
        if col:
            W = seated(h['W0'], c, col, o)
            Wt = neck.weights(W, c, oh, *col[:2])
            D = (W - h['W'])[order]; dN = (normals(W) - normals(h['W']))[order]
            sel = np.where((np.abs(D).max(1) > 0.0002) | (np.abs(Wt[order] - h['Wt'][order]).max(1) > 0.02))[0]
            if len(sel):
                pk.add('neck.i', sel, 'u2'); pk.add('neck.d', np.round(D[sel] * 20000), 'i2'); pk.add('neck.n', np.round(np.clip(dN[sel], -1, 1) * 127), 'i1')
                store.weights(pk, 'neck', Wt[order][sel])
    pk.save(f'{OUT}/{b}.bin')


def match_skin(p, base):
    """The body's texture with its bare skin brought to the complexion of the new face."""
    m = UVMap(p['uv'], p['T'], p['col'].shape[1], p['col'].shape[0])
    s = m.img(m.get(p['skin']))
    col = lin(p['col']); sel = (s > 0.9) & m.cov
    if sel.sum() < 100: return store.webp(p['col'], 80)
    own = np.median(col[sel], 0)
    g = np.clip(base / np.maximum(own, 1e-3), 0.5, 2.0)
    return store.webp(srgb(col * lerp(np.ones(3), g, s[..., None])), 80)


if __name__ == '__main__':
    for a in sys.argv[1:]:
        if a == 'rig': build_rig()
        else: build(a)
