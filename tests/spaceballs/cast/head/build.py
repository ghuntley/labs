# Builds the principal heads: assets/cast/heads/.
#   python build.py [kit] [name ...]        (no names: the shared kit and every head)
#   python build.py hair name ...           only the hair of heads built before
import sys, os, json, hashlib
import numpy as np, cv2
from hk import *
import gnmh as gnm, lids, lashes, teeth, expr, fields, topo, graft, solve, skin, sculpt, vit, strands
from figio import Fig, delta, planar, Pack
from photo import lin, enc

HD = os.path.join(OUT, 'heads')
UNIT = 1 / 16000      # metres per step of stored positions


def q16(a): return np.round(np.asarray(a) / UNIT).astype(np.int64)
def i8(a): return np.round(np.clip(a, -1, 1) * 127).astype(np.int8)
def u8(a): return np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)


def full_normals(V):
    H = gnm.head(); k = ~H.g('eyes')
    return vnormals(V, H.T[k[H.T].all(1)])


def to_topo(D, V=None, J=None, shut=0.0, lash=1.0):
    """A per-GNM-vertex delta laid out on the shared mesh."""
    H = gnm.head(); t = topo.topo(); out = np.zeros((len(t['src']), 3))
    m = (t['kind'] == topo.SKIN) | (t['kind'] == topo.MOUTH); out[m] = D[t['src'][m]]
    V = H.V if V is None else V; J = H.J if J is None else J
    L = t['kind'] == topo.LASH
    if np.abs(D[t['src'][L]]).max() > 1e-5 or shut:
        out[L] = (lashes.place(V + D, J, lash, shut) - lashes.place(V, J, lash))[t['x'][L, 0].astype(int)]
    return out


def pack_shapes(pk, shapes, V, N0):
    """Sparse deltas: per shape the moving vertices, their offsets and the change in their normals."""
    t = topo.topo(); m = (t['kind'] == topo.SKIN) | (t['kind'] == topo.MOUTH)
    meta, I, P, Nn = [], [], [], []
    for name, (D, TD) in shapes.items():
        dN = np.zeros_like(TD)
        if np.abs(D).max() > 0: dN[m] = (full_normals(V + D) - N0)[t['src'][m]]
        mag = np.linalg.norm(TD, axis=1); idx = np.where(mag > 1.2e-4)[0]
        rng = max(np.abs(TD[idx]).max() if len(idx) else 0, 1e-4)
        nrng = max(np.abs(dN[idx]).max() if len(idx) else 0, 1e-3)
        I.append(np.diff(idx, prepend=0)); P.append(np.round(TD[idx] / rng * 127)); Nn.append(np.round(dN[idx] / nrng * 31))
        meta.append([name, len(idx), round(float(rng), 6), round(float(nrng), 4)])
    cat = lambda L, w: np.concatenate(L) if L else np.zeros((0, w))
    return dict(sh=meta, si=pk.add(delta(np.concatenate(I) if I else np.zeros(0))), sp=pk.add(planar(cat(P, 3), 'i1')), sn=pk.add(planar(cat(Nn, 3), 'i1')))


def damp_neck():
    H = gnm.head(); return lerp(np.ones(len(H.V)), ss(.0, .03, topo.cutline(H.V)), H.g('skin').astype(float))[:, None]


# ------------------------------------------------------------------ shared kit
def build_kit():
    H = gnm.head(); t = topo.topo(); pk = Pack(); n = len(t['src'])
    src = np.maximum(t['src'], 0); sk = t['kind'] == topo.SKIN
    F = fields.fields(1024); uv = t['uv']
    smp = lambda a: np.where(sk, sample(a, uv), 0)
    thin = smp(fields.thin_skin(1024))
    inside = np.where(sk, (H.g('skin') & ~H.g('skin_exterior'))[src], 0).astype(float)
    inside = np.where(sk & H.g('mouth_sock')[src], 1.0, inside * .8)
    # how strongly pores show
    P = H.V[src]; d = np.minimum(lids.edge_dist(1), lids.edge_dist(-1))[src]
    pore = (.55 + .45 * np.maximum(sculpt.gauss([0, .275, .135], [.02, .025, .04]), sculpt.gauss([.04, .272, .11], [.025, .02, .05]))[src]) * ss(.004, .015, d) * (1 - H.g('upper_lip', 'lower_lip')[src]) * sk * (1 - inside)
    lip = smp(F['lipm'])
    aux = np.c_[thin, inside, pore, lip]
    # eyes: direction; lashes: which lid
    x = t['x'].copy(); x[t['kind'] == topo.LASH] = np.c_[t['x'][t['kind'] == topo.LASH][:, 1:], np.zeros((t['kind'] == topo.LASH).sum())]
    kind = t['kind'] + (t['src'] == -2) * 8
    meta = dict(n=n, uv=pk.add(delta(np.round(uv * 32767))), kind=pk.add(kind, 'u1'), aux=pk.add(planar(u8(aux), 'u1')),
                ex=pk.add(np.round(x[t['kind'] == topo.EYE] * 20000), '<i2'),
                hi=pk.add(delta(t['hi'].ravel())), lo=pk.add(delta(t['lo'].ravel())), nhi=t['nhi'] * 3, wr={k: v for k, v in expr.WRINKLE.items()}, tiles=[r4(strands.rect(t), 5) for t in strands.NAMES])
    S = expr.shapes(); N0 = full_normals(H.V); dn = damp_neck()
    shapes = {}
    for k, D in S.items():
        D = D.astype(float) * dn; shapes[k] = (D, to_topo(D))
    meta.update(pack_shapes(pk, shapes, H.V, N0))
    pk.save(f'{HD}/kit.bin', meta)
    # shared maps
    fields.pore_tile(); fields.eye_tex(); fields.mouth_tex(); lashes.texture()
    strands.atlas()
    wr = fields.wrinkle_canvas()
    save_img(np.stack(wr, -1), 'heads/wrinkle.webp', 85, size=512)
    print('kit', n, 'verts', os.path.getsize(f'{HD}/kit.bin') // 1024, 'KB')


# ------------------------------------------------------------------ one face
def key(*a): return hashlib.md5(json.dumps(a, sort_keys=True, default=str).encode()).hexdigest()[:10]


def fit(c):
    views = c['views']; D = [solve.load(v) for v in views]
    prior = gnm.mean_identity(c['male'], c.get('eth'))
    def make():
        side = c.get('side', .3)
        i, _ = solve.solve(D, prior, c.get('reg', 1.0), weights=[1] + [side] * (len(D) - 1))
        if c.get('char', 1) != 1: i = prior + (i - prior) * c['char']; i[170:] = 0
        return solve.solve(D, fixed=i, iters=6)
    return cached('fit2_' + key(views, c['male'], c.get('eth'), c.get('side'), c.get('reg'), c.get('char')), make)


def face(c):
    """Shape and raw colour of a face by either route."""
    H = gnm.head(); n = c.get('res', 2048); o = c['look']
    if 'vit' in c:
        V, J, i = vit.fit(vit.shape(**c['vit']), male=c['male'], detail=c.get('detail', 1.0))
        A, ref = skin.compose(skin.vit_base(n, o.get('tone', 0)), np.ones((n, n)), n, {**o, 'noears': 0, 'even': 0})
        return V, J, A, ref, np.zeros((n, n))
    i, O = fit(c)
    print('  fit error px', [round(float(v['err']), 2) for v in O])
    C, W = cached('gath_' + key(c['views'], i[:20].round(4).tolist(), n), lambda: [a.astype(np.float32) for a in skin.gather(c['views'], i, O, n)])
    A, ref = skin.compose(C.astype(float), W.astype(float), n, o)
    return H.shape(i), H.joints(i), A, ref, W.astype(float)


def shape_face(V, J, c):
    H = gnm.head()
    if c.get('push'): V = sculpt.push(V, c['push'])
    V = sculpt.calm(V, c.get('calm', .4)); V = sculpt.tuck(V, c.get('tuck', .3))
    V = lids.socket(V, J, c.get('socket', .6))
    if c.get('rest'): V = V + gnm.xr().xr(c['rest'])
    if c.get('asym', .6): V = sculpt.asym(V, c.get('asym', .6), c.get('seed', 1))
    V = V + teeth.tidy()
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    top, bot = lerp(own[2:], np.array(c.get('eyes', (.27, -.37))), c.get('eyefit', .8))
    return lids.fit_opening(V, J, top, bot)


def jewel(V, kind='drop'):
    """Earrings hanging from the lobes, in GNM space: positions, normals, triangles, colour."""
    H = gnm.head(); out = []
    for sg in (1, -1):
        e = np.where(H.g('ears') & (H.V[:, 0] * sg > 0))[0]; lobe = V[e[np.argmin(V[e, 1])]]
        def ball(c, r, col, seg=10, rings=7):
            th, ph = np.meshgrid(np.linspace(0, 2 * np.pi, seg, endpoint=False), np.linspace(.01, np.pi - .01, rings))
            d = np.stack([np.sin(ph) * np.cos(th), np.cos(ph), np.sin(ph) * np.sin(th)], -1).reshape(-1, 3)
            T = []
            for i in range(rings - 1):
                for j in range(seg):
                    a, b = i * seg + j, i * seg + (j + 1) % seg; T += [[a, b, a + seg], [b, b + seg, a + seg]]
            out.append((c + d * r, norm(d / r), np.array(T), np.tile(col, (len(d), 1))))
        p = lobe + [sg * .002, .004, .002]
        ball(p, np.array([.0028, .0028, .0028]), [.9, .7, .35])
        ball(p - [0, .006, 0], np.array([.0008, .004, .0008]), [.9, .7, .35], 6, 4)
        ball(p - [0, .013, 0], np.array([.0042, .0055, .0042]), [.95, .93, .88])
    off = np.cumsum([0] + [len(o[0]) for o in out])
    return np.concatenate([o[0] for o in out]), np.concatenate([o[1] for o in out]), np.concatenate([o[2] + k for o, k in zip(out, off)]), np.concatenate([o[3] for o in out])


def top4(W):
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return j, q


def build(name, c, out=None):
    out = out or name; print(name)
    H = gnm.head(); t = topo.topo(); n = c.get('res', 2048); o = c['look']; seed = c.get('seed', 1)
    V, J, A, ref, W = face(c)
    V = shape_face(V, J, c)
    bodies = [Fig(b) for b in c['bodies']]; f0 = bodies[0]; g = c['graft']
    G = graft.graft(V, J, bodies, g); s = G['s']

    # ---- skin maps
    B = f0.P - G['E']
    # the scenes are exposed for the tone of the old faces
    fc = (f0.mt[:, 1] == 6) & f0.onhead() & (B[:, 1] > -.06) & (B[:, 1] < .05) & (B[:, 2] > -.03) & (np.abs(B[:, 0]) < .06)
    o = dict(o)
    if fc.sum() > 10: o.setdefault('skin', '#' + ''.join(f'{int(v * 255):02x}' for v in np.median(f0.color(np.where(fc)[0]), 0)))
    A, ref = skin.grade(A, ref, o)
    if W.max() > 0: A = skin.sharpen(A, n, o.get('sharp', .3))
    A, M = skin.paint(A, ref, n, o, seed)
    nr, rough, cav = skin.relief(A, W, n, o, M, seed)
    # one tone for the neck, which the body's skin shares
    F = skin.F(n); neckz = (topo.cutline(F['P']) > .0) & (topo.cutline(F['P']) < .03) & (F['P'][..., 2] > .03)
    neck = lerp(np.median(A[neckz], 0), ref * g.get('neckk', .95), .6)
    jb = ss(g.get('fade', .05), .004, G['h']) * H.g('skin')
    m_ = fields.hmap(1024); JB = np.clip(skin.rs(m_.bake(jb, m_.ST), n), 0, 1)
    det = np.clip(A / np.maximum(fields.mblur(A, np.ones((n, n)), 12 * n / 1024), 1e-3), .85, 1.15)
    A = lerp(A, neck * lerp(det, 1, JB[..., None] * .8), JB[..., None])
    save_img(enc(A), f'{HD}/{out}.webp', c.get('q', 86))
    mr = c.get('mres', 1024)
    save_img(np.dstack([skin.rs(nr[..., :2], mr), skin.rs(rough, mr)]), f'{HD}/{out}_n.webp', 82)

    # ---- geometry
    src = np.maximum(t['src'], 0); kind = t['kind']; nv = len(src)
    N = full_normals(G['W']); N[H.g('skin')] = sculpt.shading_normals(G['W'], c.get('even', .5))[H.g('skin')]
    jn = ss(.03, .003, G['h']) * H.g('skin')
    N = norm(lerp(N, vnormals(G['W'], lids.skin_tris()), jn[:, None]))
    P = G['W'][src].copy(); NN = N[src].copy()
    R = lids.EYE_R * s
    for sg, j in ((-1, 2), (-2, 3)):
        m = t['src'] == sg; P[m] = G['J'][j] + t['x'][m] * R; NN[m] = norm(t['x'][m])
    lash = c.get('lash', 1.0); L = kind == topo.LASH
    P[L] = G['place'](lashes.place(V, J, lash))[t['x'][L, 0].astype(int)] + G['E']; NN[L] = [0, .3, 1]; NN[L] = norm(NN[L])
    Wt = G['Wt'][src].copy(); Wt[kind != topo.SKIN] = 0; Wt[kind != topo.SKIN, 5] = 1

    # ---- hair
    hair = None
    if c.get('hair'):
        import groom
        hair = groom.make(c['hair'], V, J, G, bodies, c)

    # ---- occlusion
    T = lids.skin_tris(); idx = np.unique(src[kind == topo.SKIN])
    T = T[(topo.cutline(H.V[T]) > 0).all(1)]
    def occluders(f):
        Y = G['yokes'][f.name]; cut = graft.hide(f, g, G)
        BT = f.T[(cut[f.T] < .01).all(1) & (f.P[f.T][..., 1] > G['E'][1] - .6).all(1) & (np.abs(f.P[f.T][..., 0]) < .35).all(1)]
        parts = [(G['W'], T), (Y['P'] + G['E'], Y['I']), (f.P, BT)]
        if hair is not None and 'occ' in hair: parts.append(hair['occ'])
        off = np.cumsum([0] + [len(p[0]) for p in parts])
        return np.concatenate([p[0] for p in parts]), np.concatenate([p[1] + o for p, o in zip(parts, off)])
    tone = lambda a: lerp(c.get('ao0', .35), 1.0, a ** 1.2)
    ao = np.ones(len(V)); ao[idx] = tone(ao_points(G['W'][idx], N[idx], *occluders(f0), 64, .06, 768, .0015))
    ao = smooth(ao, lids.adj(), 2)
    for f in bodies:
        Y = G['yokes'][f.name]
        ya = tone(ao_points(Y['P'] + G['E'], Y['N'], *occluders(f), 48, .08, 512, .002)).reshape(Y['rows'] + 1, Y['n'])
        ya = ndimage.gaussian_filter(ya, (1.2, 2.), mode=('nearest', 'wrap'))
        _, k = cKDTree(G['W'][t['edge']]).query(Y['P'][:Y['n']] + G['E'])
        ya = lerp(ao[t['edge'][k]][None], ya, ss(0, .03, Y['along'].reshape(ya.shape)))
        Y['ao'] = np.clip(ya.ravel() + np.minimum(Y['relief'], 0) * .12, 0, 1)
    vao = np.where(kind == topo.SKIN, ao[src], 1.0)
    vj = np.where(kind == topo.SKIN, jn[src], 0.0)

    # ---- blink fitted to this face
    D = lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0})); D[H.g('eyes')] = 0
    pk = Pack(); origin = np.round(G['E'], 3)
    jj, ww = top4(Wt)
    op = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    meta = dict(o=r4(origin, 3), s=s, p=pk.add(delta(q16(P - origin))), nr=pk.add(planar(i8(NN), 'i1')), j=pk.add(planar(jj, 'u1')), w=pk.add(planar(ww, 'u1')),
                a=pk.add(planar(u8(np.c_[vao, vj]), 'u1')), eyes=r4(G['J'][2:4], 5), er=round(R, 5), lids=r4(op, 3),
                iris=r4(lin(hexc(c.get('iris', '#5a6a78'))), 4), skin=r4(ref, 4), neck=r4(neck, 4), lashc=r4(lin(hexc(c.get('lashc', '#1a120e'))), 4),
                look={k: v for k, v in c.get('mat', {}).items()})
    meta.update(pack_shapes(pk, {'blink': (D, to_topo(D, V, J, 1.0, lash))}, V, full_normals(V)))
    if c.get('jewel'):
        jp, jn_, jt, jc = jewel(V, c['jewel'])
        meta['jewel'] = dict(p=pk.add(delta(q16(G['place'](jp) + G['E'] - origin))), nr=pk.add(planar(i8(jn_), 'i1')), c=pk.add(planar(u8(jc), 'u1')), i=pk.add(delta(jt.ravel())))
    # ---- what each body gives up
    meta['fit'] = {}
    for f in bodies:
        cut = graft.hide(f, g, G)
        q = np.clip(np.round(cut / graft.CUT_RANGE * 127), -127, 126); q[cut >= 1] = 127
        q[(cut > 0) & (q == 0)] = 1
        mi, mn, mao, md = graft.mend(f, g, G, cut)
        Y = G['yokes'][f.name]; yj, yw = top4(Y['W'] + 1e-9)
        sk = np.where((f.mt[:, 1] == 6) & (cut < 0))[0]
        body = lin(np.median(f.color(sk), 0)) if len(sk) > 20 else neck
        meta['fit'][f.name] = dict(n=len(f.P), cut=pk.add(q.astype('i1')), tint=r4(np.clip(neck / np.maximum(body, .01), .5, 2.), 3), even=g.get('even', .7),
                                   mi=pk.add(delta(mi)), mn=pk.add(planar(i8(mn), 'i1')), ma=pk.add(u8(mao), 'u1'), md=pk.add(planar(i8(md / .01), 'i1')),
                                   yoke=dict(p=pk.add(delta(q16(Y['P'] + G['E'] - origin))), nr=pk.add(planar(i8(Y['N']), 'i1')), j=pk.add(planar(yj, 'u1')), w=pk.add(planar(yw, 'u1')),
                                             a=pk.add(planar(u8(np.c_[Y['ao'], Y['along'] / .2]), 'u1')), i=pk.add(delta(Y['I'].ravel()))))
    if hair is not None: meta['hair'] = 1; save_hair(out, hair, origin)
    import pickle; pickle.dump(dict(V=V, J=J), open(f'{CACHE}/face_{out}.pkl', 'wb'))
    pk.save(f'{HD}/{out}.bin', meta)
    print(' ', out, {e: os.path.getsize(f'{HD}/{out}{e}') // 1024 for e in ('.bin', '.webp', '_n.webp')}, 'skin', enc(ref).round(2))
    return dict(V=V, J=J, G=G, A=A)


def save_hair(out, hair, origin):
    import groom
    pk = Pack(); pk.save(f'{HD}/{out}_hair.bin', dict(o=r4(origin, 3), hair=groom.pack(pk, hair, origin, q16, i8, u8)))


def regrow(name, c):
    """Only the hair of a head already built."""
    import groom, pickle
    d = pickle.load(open(f'{CACHE}/face_{name}.pkl', 'rb')); bodies = [Fig(b) for b in c['bodies']]
    G = graft.graft(d['V'], d['J'], bodies, c['graft'])
    save_hair(name, groom.make(c['hair'], d['V'], d['J'], G, bodies, c), np.round(G['E'], 3))


if __name__ == '__main__':
    import people
    args = sys.argv[1:]
    if args[:1] == ['hair']:
        for k in args[1:]: regrow(k, people.HEADS[k])
        sys.exit()
    if not args or 'kit' in args: build_kit()
    for k in (args or list(people.HEADS)):
        if k == 'kit': continue
        build(k, {**people.HEADS, **getattr(people, 'TRIALS', {})}[k])
