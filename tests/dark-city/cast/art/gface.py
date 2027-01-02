"""Faces on the scanned head: shape from a fitted portrait or from the model's own controls, skin from gskin.py."""
import functools, json, os, zlib
import numpy as np, cv2
from scipy.spatial import cKDTree
from common import *
from mesh import *
import ghead as gnm, gkit, gexpr, gskin, gteeth

def face_measures():
    H = gnm.head(); V = H.V; n = len(V)
    a = np.loadtxt(f'{SRC}/gnm/gnm/shape/data/landmarks/head_sparse_68.txt')
    li, lw = a[:, 0::2].astype(int), a[:, 1::2]
    M = {}
    ext = H.g('skin_exterior')

    def lm(w, ids, vec):
        ids = np.atleast_1d(ids)
        for i in ids:
            for j, c in zip(li[i], lw[i]): w[j] += np.asarray(vec) * c / len(ids)

    def grp(w, mask, vec):
        k = np.where(mask)[0]; w[k] += np.asarray(vec) / len(k)

    def new(name): M[name] = np.zeros((n, 3)); return M[name]
    X, Y, Z = np.eye(3)
    eyes = [36, 39, 42, 45]
    w = new('width'); lm(w, [16, 15], X); lm(w, [0, 1], -X)
    w = new('jaw'); lm(w, [12, 13], X); lm(w, [4, 3], -X)
    w = new('chinw'); lm(w, [10], X); lm(w, [6], -X)
    w = new('length'); lm(w, eyes, Y); lm(w, [8], -Y)
    w = new('chin'); lm(w, [57], Y); lm(w, [8], -Y)
    w = new('chinout'); lm(w, [8], Z); lm(w, [33], -Z)
    w = new('nosel'); lm(w, [27], Y); lm(w, [33], -Y)
    w = new('nosew'); lm(w, [35], X); lm(w, [31], -X)
    w = new('noseout'); lm(w, [30], Z); lm(w, [31, 35], -Z)
    w = new('bridge'); lm(w, [28], Z); lm(w, [39, 42], -Z)
    w = new('hump'); lm(w, [28], Z); lm(w, [27], -Z * 0.5); lm(w, [30], -Z * 0.5)
    w = new('tipup'); lm(w, [30], Y); lm(w, [33], -Y)
    w = new('mouthw'); lm(w, [54], X); lm(w, [48], -X)
    w = new('lips'); lm(w, [51], Y); lm(w, [62], -Y); lm(w, [66], Y); lm(w, [57], -Y)
    w = new('lipout'); lm(w, [51, 57], Z); lm(w, [8], -Z * 0.5); lm(w, [33], -Z * 0.5)
    w = new('philtrum'); lm(w, [33], Y); lm(w, [51], -Y)
    w = new('eyew'); lm(w, [45], X); lm(w, [42], -X); lm(w, [39], X); lm(w, [36], -X)
    w = new('eyeh'); lm(w, [37, 38, 43, 44], Y); lm(w, [40, 41, 46, 47], -Y)
    w = new('eyegap'); lm(w, [42], X); lm(w, [39], -X)
    w = new('tilt'); lm(w, [36, 45], Y); lm(w, [39, 42], -Y)
    w = new('browh'); lm(w, [18, 19, 20, 23, 24, 25], Y); lm(w, eyes, -Y)
    w = new('browout'); lm(w, [19, 20, 23, 24], Z); lm(w, [39, 42], -Z)
    w = new('depth'); lm(w, [30], Z); lm(w, [0, 16], -Z)
    w = new('corner'); lm(w, [48, 54], Y); lm(w, [62, 66], -Y)
    for name, g, vec in [('cheekb', 'zygomatic_region', (0.7, 0.2, 0.7)), ('cheek', 'cheek_region', (0.8, 0, 0.6)), ('jowl', 'parotid_region', (1, -0.3, 0.2))]:
        w = new(name); grp(w, H.g('left_' + g), vec); grp(w, H.g('right_' + g), np.array(vec) * [-1, 1, 1])
        lm(w, [0, 16, 27], (0, -2 * vec[1], -2 * vec[2]))
    w = new('skullw'); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] > 0.06), X); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] < -0.06), -X)
    w = new('skullh'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, eyes, -Y)
    w = new('forehead'); grp(w, ext & (np.abs(V[:, 0]) < 0.02) & (np.abs(V[:, 1] - 0.36) < 0.01) & (V[:, 2] > 0.08), Z); lm(w, [27], -Z)
    w = new('ears'); grp(w, H.g('ears') & (V[:, 0] > 0.085), X); grp(w, H.g('ears') & (V[:, 0] < -0.085), -X)
    w = new('neckw'); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] > 0.045), X); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] < -0.045), -X)
    w = new('dblchin'); grp(w, ext & (np.abs(V[:, 0]) < 0.015) & (np.abs(V[:, 2] - 0.085) < 0.01) & (V[:, 1] < 0.2), (0, -0.7, 0.7)); lm(w, [8], (0, 0.7, -0.7))
    w = new('size'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, [8], -Y); lm(w, [16], X); lm(w, [0], -X)
    return M


NF = 120


@functools.lru_cache(None)
def face_jac():
    H = gnm.head(); M = face_measures(); names = list(M)
    F = np.stack([M[k].ravel() for k in names], 1).astype(np.float32)
    Jm = (H._IBf[:NF] @ F).T.astype(float)
    return names, Jm, np.linalg.norm(Jm, axis=1)




def adjust(c, adj, reg=.15):
    """Moves identity coefficients by named measures, in standard deviations: 'jaw=1 nosel=-.5'."""
    if isinstance(adj, str): adj = {k: float(v) for k, v in (t.split('=') for t in adj.split())}
    c = np.array(c, float)
    if adj:
        names, Jm, sd = face_jac(); rows = [names.index(k) for k in adj]; A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float)
        c[:NF] += np.linalg.solve(A.T @ A + reg * np.eye(NF), A.T @ y)
    return c


def push(c, r, amt, mirror=True):
    """Sculpting brush in template space: moves skin near c along its normal, or by a vector."""
    def fn(V):
        H = gnm.head(); T = H.V; N = norm(smooth(normals(V, gnm.skin_tris()), gnm.adj(), 8)); acc = np.zeros_like(V)
        free = H.g('skin_exterior') * sstep(.004, .014, np.minimum(gnm.lid_dist(), gnm.lip_dist()))
        for sg in ((1, -1) if mirror and c[0] else (1,)):
            w = np.exp(-(((T - np.array(c) * [sg, 1, 1]) / np.broadcast_to(r, 3)) ** 2).sum(1)) * free
            acc += (N * amt if np.isscalar(amt) else np.array(amt) * [sg, 1, 1]) * w[:, None]
        return V + smooth(acc, gnm.adj(), 6)
    return fn


def from_surface(X, c0, reg=.02):
    """Identity coefficients nearest the points X (one per GNM vertex), and what is left over."""
    H = gnm.head(); idx = np.where(H.g('skin_exterior') & (H.V[:, 1] > .17) & ~H.g('ears'))[0][::2]
    B = H.IB[:170][:, idx].reshape(170, -1).astype(float); y = (X[idx] - H.V[idx]).ravel()
    A = B @ B.T; lam = reg * np.trace(A) / 170
    c = np.zeros(len(H.inames)); c[:170] = np.linalg.solve(A + lam * np.eye(170), B @ y + lam * np.asarray(c0)[:170])
    return c


def lids(V, J, up=0., down=0.):
    """Raises the upper lids and lowers the lower ones by so many metres, sliding over the eyeball."""
    H = gnm.head(); skin = H.g('skin'); D = np.zeros_like(V); t = np.linspace(0, 1, 100)
    for sg in (1, -1):
        c = J[gnm.eye_of(sg)]; u, l = gnm.margins(sg); U, L = gnm.curve(V[u], t), gnm.curve(V[l], t)
        du = cKDTree(U).query(V)[0]; dl = cKDTree(L).query(V)[0]; near = skin & (np.minimum(du, dl) < .02)
        f = np.clip((V[:, 0] - U[0, 0]) / (U[-1, 0] - U[0, 0]), 0, 1); prof = np.sin(np.pi * f) ** 1.1
        mid = (gnm.height_at(U)(V[:, 0]) + gnm.height_at(L)(V[:, 0])) / 2
        upper = smooth(np.where(np.minimum(du, dl) < .004, du < dl, V[:, 1] > mid).astype(float), gnm.adj(), 2)
        dy = (upper * np.exp(-(du / .009) ** 2) * up - (1 - upper) * np.exp(-(dl / .008) ** 2) * down) * prof * near
        rel = V - c; ang = dy / np.maximum(np.hypot(rel[:, 1], rel[:, 2]), .006); cs, sn = np.cos(ang), np.sin(ang)
        Q = rel.copy(); Q[:, 1] = rel[:, 1] * cs + rel[:, 2] * sn; Q[:, 2] = -rel[:, 1] * sn + rel[:, 2] * cs; D += Q - rel
    return V + D


def ease_lids(V, J, k=1.):
    """Thins the roll of the lower lids and fills the hollow beneath them, which the model draws heavy."""
    H = gnm.head(); ext = H.g('skin_exterior'); t = np.linspace(0, 1, 100); D = np.zeros_like(V)
    for sg in (1, -1):
        c = J[gnm.eye_of(sg)]; u, l = gnm.margins(sg)
        du = cKDTree(gnm.curve(H.V[u], t)).query(H.V)[0]; dl, il = cKDTree(gnm.curve(H.V[l], t)).query(H.V)
        low = smooth((dl < du).astype(float), gnm.adj(), 3); along = np.maximum(np.sin(np.pi * il / 99), 0) ** .7
        amt = (-.0012 * np.exp(-((dl - .0035) / .003) ** 2) * sstep(0, .0015, dl) + .0012 * np.exp(-((dl - .0115) / .005) ** 2)) * along * low * ext * k
        D += norm(mix(norm(V - c), np.array([0, 0, 1.]), .5)) * amt[:, None]
    return V + smooth(D, gnm.adj(), 3)


def shape(spec):
    """(V, J) of one face in model space."""
    H = gnm.head(); fr = spec.get('fr', 'm'); mean = gkit.mean_head(fr); extra = 0
    if spec.get('photo'):
        import gnmfit
        fit = dict(np.load(gnmfit.path(spec['photo']))); c = fit['identity'].astype(float)
        c = mean + (c - mean) * spec.get('gain', 1.1)
        # part of what the fitter called expression belongs to the resting face: the set of the lids
        e = fit['expression'][0].astype(float); eye = np.array(['eye' in n for n in H.enames])
        extra = H.delta(e * eye) * spec.get('lidk', .8) + H.delta(e * ~eye) * spec.get('restk', .3)
    elif spec.get('vit'):
        import vit
        X = vit.on_gnm(vit.shape(spec['vit'])); X0 = vit.on_gnm(vit.data()['V'])
        # the morphs' change, laid on the mean head, with some of the Vitruvian's own cast
        tgt = H.shape(mean) + (X - X0) + (X0 - H.V) * spec.get('vitk', .5)
        c = from_surface(tgt, mean)
        res = (tgt - H.shape(c)) * (H.g('skin_exterior') * sstep(.006, .02, np.minimum(gnm.lid_dist(), gnm.lip_dist())) * ~H.g('ears'))[:, None]
        extra = smooth(np.clip(res, -.006, .006), gnm.adj(), 8) * spec.get('resk', .6)
    else:
        c = mean * spec.get('sexk', 1.2) + (gnm.identity(1. if fr == 'm' else 0., spec.get('eth'), spec.get('seed', 0)) - mean) * spec.get('var', 1.)
    c = adjust(c, spec.get('adj', '')); c[170:] = 0
    V = H.shape(c) + extra; J = H.joints(c)
    for fn in spec.get('sculpt', []): V = fn(V)
    if spec.get('xr'): d = gnm.xr().xr(spec['xr']); d[H.g('eyes')] = 0; V = V + d
    V = gteeth.seat(gkit.tidy(V))
    V = ease_lids(V, J, max(spec.get('lidsoft', 1.1 - .6 * min(spec.get('age', 0), 1) - .5 * min(spec.get('bags', 0), 1)), 0))
    up, dn = spec.get('lids', (0, 0)); up += .0016; dn += .0003   # the lids rest a little lowered in the game
    if up or dn: V = lids(V, J, up, dn)
    return V, J


def iris_of(spec):
    """Colour of the iris in the portrait."""
    import gnmfit, portraits
    fit = dict(np.load(gnmfit.path(spec['photo']))); img = load(portraits.path(spec['photo'])); H = gnm.head()
    C = fit['cam'][0]; K = fit['K'][0]; out = []
    for s in ('left_eye', 'right_eye'):
        P = C[H.g(s) & H.g('irises')]; q = P[:, :2] / P[:, 2:] * K[0, 0] + K[:2, 2]; c = q.mean(0); r = np.ptp(q[:, 0]) / 2
        yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]]; d = np.hypot(xx - c[0], yy - c[1]) / r
        out.append(img[(d > .45) & (d < .85) & (np.abs(yy - c[1]) < r * .5)])
    return np.median(np.concatenate(out), 0)


def hex8(c): return '%02x%02x%02x' % tuple(to8(c))


def soften(V, N, k):
    """Eases the shading normals about the eyes, so that the sockets do not fall into black under a high lamp."""
    if not k: return N
    H = gnm.head(); d = gnm.lid_dist(); A = gnm.adj()
    w = sstep(.03, .01, d) * sstep(.001, .005, d) * H.g('skin_exterior')
    sm = norm(norm(smooth(N, A, 14)) + [0, .1, .5])
    return norm(mix(N, sm, (w * k)[:, None]))


def seated(fid):
    """(V, J) of a built face in model space, as it sits on its frame."""
    p = f'{WORK}/gface_{fid}.npz'
    if os.path.exists(p): z = np.load(p); return z['V'].astype(float), z['J'].astype(float)
    import people
    spec = dict(people.G[fid], id=fid); M = gkit.mount(spec['fr']); P, Q = M.shape(*shape(spec), spec.get('skull', .6))
    return M.back(P), M.back(Q)


def build(spec, out=None):
    K = gkit.kit(); H = K.H; fr = spec.get('fr', 'm'); M = gkit.mount(fr); fid = spec['id']
    V, J = shape(spec); P, Q = M.shape(V, J, spec.get('skull', .6))
    Vm, Jm = M.back(P), M.back(Q); lash = spec.get('lash', .8 if fr == 'm' else 1.1)
    R = M.to(K.place(Vm, Jm, lash)); N = K.normals(Vm)
    ease = spec.get('ease', .3 if spec.get('alien') else (.7 if fr == 'f' else .6) * (1 - .3 * min(spec.get('age', 0), 1)))
    N[:K.nm] = soften(Vm, normals(Vm, K.allT), ease)[K.src]
    # normals settle to the body's at the foot of the neck
    f = M.free[K.src][:, None]; N[:K.nm] = norm(mix(M.refN[K.src], N[:K.nm], np.where(H.g('skin_exterior')[K.src][:, None], f, 1)))
    base = M.to(K.place(M.back(M.base), M.back(M.J)))
    pk = Pack(); pk.add('d', delta(np.round((R - base) * 20000))); pk.add('n', np.round(N * 127).T, 'i1')
    # this face's own closure of the lids
    d0 = gexpr.deltas()['blink']; d1 = gexpr.blink(Vm, Jm)
    fixd = np.concatenate([(d1 - d0)[K.weld], (gnm.lashes(Vm + d1, Jm, lash, 1.) - gnm.lashes(Vm, Jm, lash)) - K.delta(d0, (1, 1))[len(K.weld):]])
    pk.meta['blink'] = gkit.sparse8(pk, 'b', fixd, 2e-4); pk.save(f'{OUT}/f/{fid}.bin')

    res = spec.get('res', 1024); S = max(1024, res); F = gskin.fields(S)
    col = conf = None
    if spec.get('photo'):
        key = zlib.crc32(repr([spec['photo'], S, [(k, spec.get(k)) for k in ('ears', 'bearded', 'delight', 'sides', 'bald')]]).encode())
        col, conf = cached(f'gather2_{key:08x}', lambda: gskin.gather(F, spec['photo'], spec)[:2])
    o = gskin.compose(F, spec, col, conf)
    rs = lambda a, n: a if n == S else cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)
    q = spec.get('q', 86)
    save(rs(o['col'], res), f'f/{fid}.webp', q)
    save(rs(np.dstack([o['nrm'] * .5 + .5, o['rough']]), spec.get('nres', res)), f'f/{fid}_n.webp', spec.get('nq', q))
    save(rs(np.dstack([o['cav'], o['micro'], o['oil']]), spec.get('mres', res // 2)), f'f/{fid}_m.webp', 70)

    iris = spec.get('iris')
    iris = hexc(iris) if iris else (np.clip(iris_of(spec), 0, 1) if spec.get('photo') else hexc('#4a3020'))
    if 'iris' not in spec: l = iris.mean(); iris = np.clip((l + (iris - l) * .6) * (.27 / max(l, .05)) ** .7, 0, 1)   # portraits exaggerate eyes
    cm = M.crownm; a0, a1 = M.ref[cm], P[cm]; ctr = a0.mean(0)
    sc = np.sqrt(((a1 - a1.mean(0)) ** 2).mean(0) / ((a0 - ctr) ** 2).mean(0))
    mk = gkit.marks(P); r4 = lambda a: [round(float(t), 4) for t in a]
    op = (gnm.opening(Vm, Jm[2], 1) + gnm.opening(Vm, Jm[3], -1)) / 2
    meta = dict(fr=fr, g=1, eyes=[r4(e) for e in Q[2:]], skin=hex8(o['neck']), fit=r4(np.concatenate([ctr, a1.mean(0) - ctr, sc])),
                brow=r4((mk['upL'] + mk['upR']) / 2 + [0, .02 * M.u, .012 * M.u]), mouth=r4(mk['mC']), lash=lash, iris=hex8(iris), open=r4(op),
                crease=spec.get('crease', round(.5 + min(spec.get('age', 0), 1) * .6, 2)))
    # where things worn on the face go: they were made about the frame's own eyes
    from face import kit as mkit
    MK = mkit(); MK.place(M.F.f(M.F.raw)); e0, r0 = MK.eyes[0]
    mid = lambda m: (m['upL'] + m['dnL'] + m['upR'] + m['dnR']) / 2
    sh = mid(mk) - mid(M.mk); sh[0] = 0; sh[1] -= .002 * M.u; sh[2] = (Q[2, 2] + gnm.EYE_R * M.k) - (e0[2] + r0) + .002 * M.u
    meta['wear'] = r4(sh)
    for k in ('pupil', 'red', 'white'):
        if k in spec: meta[k] = spec[k]
    np.savez(f'{WORK}/gface_{fid}.npz', V=Vm.astype(np.float32), J=Jm.astype(np.float32))
    if out: preview(Vm, Jm, o['col'], out)
    return meta


def preview(V, J, col, out, size=420):
    from raster import look
    src, uv, T, ST = gkit.full(); e = J[2:].mean(0)
    look(V[src], T, normals(V, ST)[src], uv, col, out, views=((0, 0), (.6, .05), (1.5, 0)), size=size, box=(e - [.11, .14, .1], e + [.11, .1, .05]), light=.45)
