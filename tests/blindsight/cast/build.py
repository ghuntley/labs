"""Builds the cast into games/blindsight/assets/people.
  python build.py [kit] [names...]      (no names: everything; CAST_ONLY=model,... limits the costumes)"""
import sys, os, json, functools, glob
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from common import Pack, DEST
from codec import CPack
import gnmh as gnm, lids, faces, topo, lashes, teeth, mh, head, hair
import skinlib as S
from rig import BONES, BI, NBONE, top4, wsum
import garment, wear

QS = 1 / 16000


def save(a, name, q=85, size=None, lossless=False):
    a = np.asarray(a, np.float32)
    if size and a.shape[0] != size: a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)
    return save_img(a, name, q, lossless=lossless)


def lin(c): return [round(float(v), 4) for v in np.asarray(c, float) ** 2.2]


# ------------------------------------------------------------------ shared kit
@functools.lru_cache(None)
def layout():
    t, m = topo.head_topo(), topo.mouth_topo()
    return t, m, np.r_[t.vid, m.vid]


def kit():
    H = gnm.head(); t, m, vid = layout(); M = faces.morphs()
    anc, _, luv, LT, lk = lashes.build()
    pk = CPack(kind='kit', nu=len(vid), ns=len(t.vid), jaw=0.36 * faces.JAW)
    for name, p, o in (('s', t, 0), ('m', m, len(t.vid))):
        pk.index(name + 'l', p.loc + o); pk.q(name + 'uv', p.uv, 1 / 30000)
        pk.index(name + 'i', np.concatenate(p.L)); pk.meta[name] = [len(l) * 3 for l in p.L]
    pk.q('luv', luv, 1 / 30000); pk.index('li', LT)
    pk.meta['morphs'] = pk.morphs('k', {k: v[vid] for k, v in M.items()}, 0.0003)
    pk.save('people/kit.bin')
    # shared head maps: occlusion, scattering, thinness
    n = 1024; F = S.fields(n); C = head.zones(n); P = C['P']; ext = C['ext']
    ao = np.clip(1 - (1 - F['wide']) * 2.0, 0.25, 1) * np.clip(F['ao'], 0, 1) ** 0.7
    # the shade a broad source overhead leaves in sockets, under the nose and jaw
    form = 0.58 + 0.42 * ss(0.05, 0.5, F['top'])
    ao = ao * form * (1 - 0.06 * C['socket'])
    ao = lerp(ao, 0.2, F['sock']); ao = lerp(0.6, ao, ss(0.0, 0.04, F['dneck']))
    sss = np.clip(0.5 * F['ears'] + 0.6 * F['nose'] + 0.5 * C['lips'] + 0.5 * C['cheek'], 0, 1)
    save(np.stack([ao, (0.3 + 0.7 * sss) * ext, S.thin_skin(n)], -1), 'headmap.webp', 92, 512)
    save(np.stack(head.wrinkles(1024), -1), 'wrinkle.webp', 88, 512)
    save(S.pore_tile(512), 'pores.webp', 92)
    save(S.eye_tex(512), 'eye.webp', 90)
    save(S.mouth_tex(512), 'mouth.webp', 88)
    save(lash_tex(), 'lash.webp', 90)
    save(hair.atlas(), 'hair.webp', 85)
    save(fabric(), 'fabric.webp', 90)


def lash_tex():
    W, Hh = 1024, 512; k = 2; img = np.zeros((Hh * k, W * k), np.float32); rng = np.random.default_rng(2)
    def row(y0, y1, n, wmax, alpha, spread):
        for i in range(n):
            if i % 4 == 0: clump = rng.normal(0, spread * 0.6) * k; cx = (i + 2) / n * W * k
            x = (i + rng.random()) / n * W * k; L = (y0 - y1) * rng.uniform(0.55, 1.0)
            lean = clump + (cx - x) * 0.5 + rng.normal(0, spread * k); t = np.linspace(0, 1, 14)
            xs = x + lean * t ** 1.4; ys = y0 - L * t
            for j in range(13):
                cv2.line(img, (int(xs[j]), int(ys[j])), (int(xs[j + 1]), int(ys[j + 1])), float(alpha * (1 - 0.6 * t[j] ** 1.5)), max(1, int(round(wmax * k * (1 - t[j] ** 2 * 0.85)))), cv2.LINE_AA)
    row(Hh * k * 0.5, 4, 170, 3.4, 1.0, 9); row(Hh * k * 0.75, Hh * k * 0.5 + 4, 50, 2.2, 0.5, 16)
    yy = np.arange(Hh * k)[:, None] / (Hh * k); xx = np.arange(W * k)[None] / (W * k)
    img = np.maximum(img, (ss(0.43, 0.5, yy) * (yy < 0.5)) * 0.85) * ss(0.08, 0.25, xx) * ss(0.97, 0.88, xx)
    a = cv2.resize(img, (W, Hh), interpolation=cv2.INTER_AREA); return np.stack([a, a, a], -1)


def fabric(n=256):
    """Tileable weave: rg normal, b mottling."""
    y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
    rng = np.random.default_rng(4)
    tw = np.sin((x + y) * 16) * 0.5 + 0.5
    h = tw * (0.6 + 0.4 * np.sin(x * 32)) + 0.3 * np.sin(y * 32) + ndimage.gaussian_filter(rng.standard_normal((n, n)), 1, mode='wrap') * 0.8
    h += 0.5 * ((np.sin(x * 4) > 0.97) | (np.sin(y * 4) > 0.97))  # ripstop
    nr = height_to_normal(ndimage.gaussian_filter(h, 0.8, mode='wrap'), 1.6, True)
    return np.stack([nr[..., 0], nr[..., 1], fbm2(n, 8, 4, 3)], -1)


# ------------------------------------------------------------------ person
def make_person(name, r):
    F = garment.Form(r['body'], r['height'])
    hd = head.geometry(r)
    H = gnm.head()
    # seat the head where the body's own head was
    el = F.group('helper-l-eye').mean(0); er = F.group('helper-r-eye').mean(0)
    crown = F.V[:mh.NB, 1].max(); mid = (el + er) / 2
    k = r.get('hscale', 1.0) * np.clip((crown - mid[1]) / (hd.V[:, 1].max() - hd.J[2, 1]), 0.9, 1.08) * 0.5 + 0.5 * r.get('hscale', 1.0)
    c0 = (hd.J[2] + hd.J[3]) / 2
    off = mid + np.array(r.get('hoff', (0, 0, 0))) - c0 * k
    hd.k, hd.off = k, off; hd.to = lambda P: P * k + off
    W = hd.to(hd.V)
    # draw the base of the neck in under the collar
    ext = H.g('skin_exterior'); low = ss(0.19, 0.12, H.V[:, 1]) * ext
    axis = np.array([0, 0, hd.to(np.array([0, 0, 0.01]))[2]])
    rad = (W - axis) * [1, 0, 1]; L = np.linalg.norm(rad, axis=1)
    lim = r.get('neckr', 0.062) * F.s
    squeeze = np.where(L > lim, (lim + (L - lim) * 0.25) / np.maximum(L, 1e-6), 1.0)
    W2 = W - rad * ((1 - squeeze) * low)[:, None]
    W2[:, 1] -= 0.03 * low * F.s
    hd.W = W2
    F.J['head'] = hd.to(hd.J[1]) + [0, 0.01, 0]; F.J['eyeL'] = hd.to(hd.J[2]); F.J['eyeR'] = hd.to(hd.J[3])
    F.J['jaw'] = hd.to(np.array([0, 0.265, 0.02]))
    hd.neckP = W2[ext]; F.set_neck(hd.neckP)
    hd.F = F
    return hd


def neck_weights(hd):
    H = gnm.head(); t, m, vid = layout(); V = H.V[vid]
    # head above the jaw, neck below, chest at the very bottom
    front = ss(0.0, 0.08, V[:, 2])
    y0 = lerp(0.25, 0.185, front)
    hw = ss(y0 - 0.05, y0 + 0.005, V[:, 1]); hw[len(t.vid):] = 1
    cw = ss(0.16, 0.10, V[:, 1]) * (1 - hw)
    return np.stack([hw, 1 - hw - cw, cw], 1)


def build_head(name, r, hd):
    H = gnm.head(); t, m, vid = layout()
    col, nm, info = head.skin(hd)
    hero = r.get('tier', 'hero') in ('hero', 'lead')
    save(col, f'{name}_f.webp', 92, None if hero else 768); save(nm, f'{name}_fn.webp', 90, None if hero else 512)
    hd.tone = info['tone']
    L = gnm.landmarks(hd.W)
    op = [lids.opening(hd.V, hd.J[2], 1), lids.opening(hd.V, hd.J[3], -1)]
    iris = hexc(r['iris']) if 'iris' in r else info.get('iris', hexc('#5a4030'))
    pk = CPack(kind='head', k=float(hd.k), eyeR=float(lids.EYE_R * hd.k), lids=r4(op, 3), iris=lin(iris), iris2=lin(hexc(r['iris2']) if 'iris2' in r else iris * [1.15, 0.95, 0.75]),
               tone=lin(info['tone']), lash=lin(hexc(r.get('lashc', '#1c1410'))), shine=r.get('shine', 0), shineC=lin(hexc(r.get('shinec', '#ff3018'))),
               marks=dict(mouth=r4(L[62] * 0.5 + L[66] * 0.5), chin=r4(L[8]), nose=r4(L[30]), crown=r4(hd.W[np.argmax(hd.W[:, 1])]), centre=r4(hd.to(np.array([0, 0.30, 0.02])))))
    if r.get('mark'):  # a chromatophore mark on the left cheekbone
        import civil
        pk.meta['mark'] = civil.mark(hd, r['mark'])
    pk.q('p', hd.W[vid], QS)
    pk.u8('w', neck_weights(hd)[:len(t.vid)])
    bl, br = faces.blink(hd.V, hd.J)
    pk.meta['morphs'] = pk.morphs('o', {'eyeBlinkL': bl[vid] * hd.k, 'eyeBlinkR': br[vid] * hd.k}, 0.0002)
    # lashes ride on the nearest skin vertex
    sc = r.get('lash', 1.1 if r['sex'] == 'f' else 0.85)
    lp = lashes.place(hd.V, hd.J, sc); ls = lashes.place(hd.V + bl + br, hd.J, sc, 1.0)
    anc = lashes.build()[0]; near = cKDTree(H.V[t.vid]).query(H.V[anc])[1]
    pk.q('lp', hd.to(lp), QS); pk.index('la', near); pk.q('lb', (ls - lp) * hd.k, 1 / 100000)
    if r.get('hair'):
        fn, o, hc = r['hair']; c = getattr(hair, fn)(hd.V, **o)
        hc = hexc(hc); hx = r.get('hairx', {})
        meta = dict(kind=c['kind'], col=lin(hc), root=lin(hexc(hx['root']) if 'root' in hx else hc * 0.75), tip=lin(hexc(hx['tip']) if 'tip' in hx else np.minimum(hc * [1.15, 1.12, 1.08], 1)), vary=hx.get('vary', 1.0))
        if 'P' in c:
            meta.update(K=c['P'].shape[1], n=len(c['P']), loose=c['loose'], spread=c['spread'])
            pk.q('hp', hd.to(c['P']).reshape(-1, 3), 1 / 8000); pk.i8('hn', c['N'].reshape(-1, 3))
            pk.u8('hw', c['W'].reshape(-1, 1) / 0.06); pk.u8('hi', c['I'])
        sh = c['shell']; pk.q('cp', hd.to(sh['P']), 1 / 8000); pk.i8('cn', sh['N']); pk.i8('ct', sh['D']); pk.u8('ce', sh['C']); pk.index('ci', sh['T'])
        pk.meta['hair'] = meta
    pk.save(f'people/{name}_head.bin')
    return info


# ------------------------------------------------------------------ costume
def bake(F, pieces, n, extra_occ=None):
    """Pack every piece into one atlas and paint it."""
    allg = []
    for i, pc in enumerate(pieces):
        g = pc.g.copy(); g.slot[:] = i; g.va['src'] = None; del g.va['src']
        g.meta = {}; allg.append(g)
        pc.src = g.UV.copy()
    G_ = garment.merge(allg); src_uv = G_.UV.copy()
    garment.pack_uv(G_, pad=0.004, scale_by_slot={i: pc.density for i, pc in enumerate(pieces)})
    c = wear.Canvas(wear.Piece(G_), F, n)
    flat = src_uv.reshape(-1, 2); c.src_uv = (flat.reshape(-1, 3, 2)[c.m.tid] * c.m.b[..., None]).sum(1)
    C = c.C; kind = np.zeros(len(c.P))
    nxy = np.zeros((len(c.P), 2))
    for i, pc in enumerate(pieces):
        k = np.where(c.slot == i)[0]
        if not len(k): continue
        s = wear.Canvas.__new__(wear.Canvas); s.__dict__.update(c.__dict__)
        for a in ('P', 'N', 'x', 'y', 'z', 'ax', 'ry', 'src_uv', 'slot'): setattr(s, a, getattr(c, a)[k])
        s._C = {a: v[k] for a, v in C.items()}
        s.m = types_sub(c.m, k)
        s.h = np.zeros(len(k)); s.shade = np.ones(len(k)); s.mask = np.zeros(len(k))
        s.col = np.tile(pc.col, (len(k), 1)); s.rough = np.full(len(k), pc.rough); s.metal = np.full(len(k), pc.metal)
        if pc.tex is not None: s.col = sample(pc.tex, s.src_uv)[:, :3].astype(float) * pc.col
        if pc.nrm is not None: nxy[k] = sample(pc.nrm, s.src_uv)[:, :2] * 2 - 1
        if pc.folds: s.folds(pc.folds, pc.seed)
        if pc.paint: pc.paint(s)
        c.col[k], c.rough[k], c.metal[k], c.h[k], c.shade[k] = s.col, s.rough, s.metal, s.h, s.shade
    Hm = ndimage.gaussian_filter(c.img(c.h), 0.6)
    nr = height_to_normal(Hm / c.texel, 1.0)[..., :2] * 2 - 1
    edge = ndimage.gaussian_filter(ndimage.binary_erosion(c.m.cov, iterations=2).astype(float), 1.2)
    cav = Hm - ndimage.gaussian_filter(Hm, n / 100)
    sh = c.img(c.shade, 1.0) * np.clip(1 + cav / 0.004 * 0.18, 0.7, 1.15)
    nr = (nr + c.img(nxy)) * edge[..., None]
    col = np.clip(c.img(c.col) * sh[..., None], 0, 1)
    rough = c.img(np.clip(c.rough, 0.05, 1))
    # vertex data
    V, T = G_.V, G_.T; N = vnormals(V, T)
    OV, OT = V, T
    if extra_occ is not None: OV = np.r_[V, extra_occ[0]]; OT = np.r_[T, extra_occ[1] + len(V)]
    ao = ao_points(V, N, OV, OT, 48, 0.15, 1024, 0.004)
    ao = smooth(ao, adjacency(T, len(V)), 1)
    met = np.zeros(len(V)); cnt = np.zeros(len(V))
    tri = G_.T[c.m.tid]
    for j in range(3): np.add.at(met, tri[:, j], c.metal); np.add.at(cnt, tri[:, j], 1)
    met = met / np.maximum(cnt, 1)
    return G_, col, np.concatenate([nr * 0.5 + 0.5, rough[..., None]], -1), N, ao, met


def types_sub(m, k):
    import types
    s = types.SimpleNamespace(tid=m.tid[k], b=m.b[k], tri=m.tri[k])
    s.get = lambda attr, T=None: garment.UVMap.get(s, attr, T)
    return s


def colliders(F, V):
    out = []
    def cap(b, a, c, r): out.append(dict(bone=b, a=r4(a), b=r4(c), r=round(float(r), 3)))
    J = F.J; s = F.s
    def rad(a, c, d=0.05):
        m = (a + c) / 2; ax = norm(c - a); q = V - m; q = q[np.abs(q @ ax) < 0.03]
        dist = np.linalg.norm(q - np.outer(q @ ax, ax), axis=1); dist = dist[dist < 0.3 * s]
        return np.percentile(dist, 70) if len(dist) > 10 else d
    for b, c in (('ua', 'fa'), ('fa', 'hand'), ('th', 'sh'), ('sh', 'ft')):
        for sd in 'LR':
            a, e = J[b + sd], J[c + sd]; q = V[np.linalg.norm(V - (a + e) / 2, axis=1) < 0.14 * s]
            cap(b + sd, a, e, rad(a, e) if not len(q) else min(rad(a, e), np.percentile(np.linalg.norm(q - (a + e) / 2, axis=1), 60)))
    tor = V[np.abs(V[:, 0]) < J['uaL'][0]]
    for b, y in (('hips', J['hips'][1]), ('spine', J['chest'][1] - 0.05 * s), ('chest2', J['chest2'][1] + 0.03 * s)):
        q = tor[np.abs(tor[:, 1] - y) < 0.03]; zc = (q[:, 2].min() + q[:, 2].max()) / 2; r = np.ptp(q[:, 2]) / 2; w = max(np.abs(q[:, 0]).max() - r, 0.01)
        cap(b, [-w, y, zc], [w, y, zc], r)
    return out


def sockets(F, hd, V):
    J = F.J; s = F.s; o = {}
    def put(n, b, p, **k): o[n] = dict(bone=b, pos=r4(p), **k)
    for sd, g in (('L', 1), ('R', -1)):
        put('hand' + sd, 'hand' + sd, lerp(J['hand' + sd], J['fing' + sd], 0.75) + [0, -0.025 * s, 0])
        put('pinch' + sd, 'hand' + sd, lerp(J['thumbtip' + sd], J['idx2' + sd], 0.5))
        put('shoulder' + sd, 'clav' + sd, J['ua' + sd] + [0, 0.06 * s, 0])
    tor = V[(np.abs(V[:, 0]) < 0.05) & (np.abs(V[:, 1] - (J['chest2'][1] + 0.05)) < 0.04)]
    put('chest', 'chest2', [0, J['chest2'][1] + 0.05 * s, tor[:, 2].max()]); put('back', 'chest2', [0, J['chest2'][1], tor[:, 2].min()])
    put('head', 'head', hd.W[np.argmax(hd.W[:, 1])]); put('face', 'head', (J['eyeL'] + J['eyeR']) / 2)
    L = gnm.landmarks(hd.W); put('mouth', 'head', (L[62] + L[66]) / 2); put('hips', 'hips', J['hips'])
    return o


def build_body(model, name, r, hd, spec):
    F = hd.F; res = spec['make'](F, hd)
    pieces, extra = (res, {}) if isinstance(res, list) else res
    glass = [p for p in pieces if p.kind == 'glass']; solid = [p for p in pieces if p.kind != 'glass']
    tier = r.get('tier', 'hero'); n = spec.get('tex', {'hero': 1536, 'lead': 1280}.get(tier, 768))
    t = topo.head_topo()
    g, col, nrm, N, ao, met = bake(F, solid, n, (hd.W, t.wtris(1)))
    save(col, f'{model}_b.webp', 84); save(nrm, f'{model}_bn.webp', 82)
    kind = np.zeros(len(g.V)); kind[g.T.ravel()] = np.repeat([wear.KIND[p.kind] for p in solid], 1)[g.slot].repeat(3)
    src, uv, T = split_uv(g.T, g.UV)
    # keep kinds apart where pieces touch
    L = [T] + [simplify(g.V[src], T, min(int(len(T) * f), cap), uv, [0.4, 0.4]) for f, cap in ((0.4, 6500), (0.14, 2200))]
    V, Nn, UV, W = g.V[src], N[src], uv, F.twist(g.V, g.W)[src]
    info = np.stack([kind[src] / 255, 0.35 + 0.65 * ao[src], met[src], np.zeros(len(src))], 1)
    groups = [[len(l) * 3 for l in L]]; idx = [np.concatenate(L)]
    if glass:
        gg = garment.merge([p.g for p in glass]); gn = vnormals(gg.V, gg.T)
        idx.append(gg.T + len(V)); groups.append([len(gg.T) * 3])
        V = np.r_[V, gg.V]; Nn = np.r_[Nn, gn]; UV = np.r_[UV, np.zeros((len(gg.V), 2))]; W = np.r_[W, F.twist(gg.V, gg.W)]
        info = np.r_[info, np.tile([8 / 255, 1, 0, 0], (len(gg.V), 1))]
    si, sw = top4(W)
    sock = sockets(F, hd, g.V); sock.update(extra.pop('sockets', {}))
    meta = dict(age=r['age'], minor=r['age'] < 18, sex=r['sex'], eye=r4((F.J['eyeL'] + F.J['eyeR']) / 2), expressiveness=r.get('expr_k', 1.0),
                sockets=sock, colliders=colliders(F, g.V), person=r.get('person', name), **r.get('meta', {}), **extra)
    pk = CPack(kind='body', head=name, height=r['height'], groups=groups, uvm=round(g.meta['uvm'], 3), meta=meta)
    if glass: pk.meta['glass'] = dict(col=lin(glass[0].col), opacity=glass[0].rough)
    pk.add('j', F.joints(), 'f4')
    pk.q('p', V, 1 / 12000); pk.i8('n', Nn); pk.q('uv', UV, 1 / 30000); pk.b('si', si); pk.b('sw', sw); pk.u8('a', info)
    pk.index('i', np.concatenate([i.ravel() for i in idx]))
    pk.save(f'people/{model}.bin')
    print(model, len(V), 'verts', [len(l) for l in L], flush=True)
    return dict(V=V, T=T, uv=UV, tex=col)


def build(name, only=None):
    import roster
    r = roster.CAST[name]; hd = make_person(name, r)
    only = only or os.environ.get('CAST_ONLY', '').split(',')
    build_head(name, r, hd)
    for model, spec in r['wear'].items():
        if only == [''] or model in only: build_body(model, name, r, hd, spec)


def manifest():
    import roster
    have = {}
    for name, r in roster.CAST.items():
        for m in r['wear']:
            if os.path.exists(f'{DEST}/{m}.bin'): have[m] = name
    open(os.path.join(HERE, '../../../games/blindsight/js/gfx/cast/manifest.js'), 'w').write('// Written by tests/blindsight/cast/build.py: body -> person.\nexport const BODIES = ' + json.dumps(have) + ';\n')


if __name__ == '__main__':
    import roster
    a = sys.argv[1:] or ['kit', *roster.CAST]
    if 'kit' in a: kit()
    names = [x for x in a if x != 'kit']
    if len(names) > 1:
        from multiprocessing import Pool
        with Pool(3) as p: p.map(build, names)
    elif names: build(names[0])
    manifest()
