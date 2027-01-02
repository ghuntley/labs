"""The scanned head: GNM topology set on each body frame, with its levels of detail, eyes, mouth and face shapes.
Writes head_g.bin, read by js/cast/kit.js."""
import functools
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from common import *
from mesh import *
from rig import BI, NB_, onehot
import ghead as gnm, gexpr, gteeth

# Layout of the shared texture of eyes, mouth and lashes (v down): x, y, w, h
EYE, UPPER, LOWER, TONGUE, LASH = (0, 0, .5, .5), (.5, 0, .5, .5), (.5, .5, .5, .5), (0, .5, .5, .25), (0, .75, .5, .25)
# kinds of vertex
SKIN, EYEBALL, INNER, TEETH, LASHES, NECK, GUM, TONGUEK = 0, 1, 2, 3, 4, 5, 6, 7


def into(uv, r, pad=.004):
    x, y, w, h = r; return np.stack([x + pad + uv[:, 0] * (w - 2 * pad), y + pad + uv[:, 1] * (h - 2 * pad)], 1)


def _warp(lo, hi, gain, a=0., b=1., soft=.05):
    t = np.linspace(a, b, 2001); d = 1 + (gain - 1) * sstep(lo - soft, lo + soft, t) * (1 - sstep(hi - soft, hi + soft, t))
    c = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2)]); return t, c / c[-1]


# The face takes most of the texels.
WU, WV = _warp(.37, .63, 2.4), _warp(.40, .72, 2.2, .06, 1.)


def warp(uv):
    """Model uv (v up) -> texture uv (v down)."""
    return np.stack([np.interp(uv[..., 0], *WU), 1 - np.interp(uv[..., 1], *WV)], -1)


@functools.lru_cache(None)
def full():
    """The whole skin of the model in texture space."""
    H = gnm.head(); k = H.faces(H.g('skin')); src, uv, T = split_uv(H.T[k], warp(H.TUV[k])); return src, uv, T, H.T[k]


@functools.lru_cache(None)
def uvmap(S):
    src, uv, T, ST = full(); m = UVMap(uv, T, S); m.ST = ST; m.tri = ST[m.tid]; return m


def keep_mask():
    """Skin kept: the shoulders of the model are cut away."""
    H = gnm.head(); V = H.V
    return H.g('skin') & (V[:, 1] > .115 - .25 * np.maximum(V[:, 2], 0)) & (np.abs(V[:, 0]) < .1) | (H.g('skin') & (V[:, 1] > .2))


def magnify(V, imp):
    P = V.copy()
    for c, r, g in imp:
        d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9; P = P + d / L[:, None] * ((g - 1) * r * np.tanh(L / r))[:, None]
    return P


def eye_r(th):
    """Angle from the axis of the eye -> radius in its texture, the iris given half."""
    return np.where(th < .5, th / .5 * .5, .5 + np.minimum((th - .5) / 1.25, 1) * .5)


def eyeball(seg=24):
    """Unit eyeball looking down +Z with the bulge of the cornea; uv is the view from straight ahead."""
    th = np.r_[np.radians([0, 5, 10, 15, 20, 23, 26]), .5, np.radians([34, 42, 52, 66, 82, 100, 120])]; ph = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    T_, P_ = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(T_) * np.cos(P_), np.sin(T_) * np.sin(P_), np.cos(T_)], -1).reshape(-1, 3)
    v = d * (1 + .06 * sstep(.46, 0, T_.ravel()) ** .8)[:, None]
    i, j = np.mgrid[0:len(th) - 1, 0:seg]; a = (i * seg + j).ravel(); b = (i * seg + (j + 1) % seg).ravel()
    T = np.concatenate([np.stack([a, a + seg, b + seg], 1), np.stack([a, b + seg, b], 1)])
    T = T[(T[:, 0] >= seg) | (T[:, 1] >= seg) & (T[:, 2] >= seg)]
    if (np.cross(v[T[100, 1]] - v[T[100, 0]], v[T[100, 2]] - v[T[100, 0]]) @ d[T[100, 0]]) < 0: T = T[:, ::-1]
    r = eye_r(T_.ravel()) * .5
    uv = np.stack([.5 + r * np.cos(P_.ravel()), .5 - r * np.sin(P_.ravel())], 1)
    return v, normals(v, T), uv, T


def _topo():
    H = gnm.head(); V = H.V; src, uv, T, ST = full()
    km = keep_mask(); sel = km[ST].all(1); T, ST = T[sel], ST[sel]
    # one connected piece
    lab = components(ST, len(V)); big = np.bincount(lab[ST[:, 0]]).argmax(); T, ST = T[lab[ST[:, 0]] == big], ST[lab[ST[:, 0]] == big]
    ext = H.g('skin_exterior'); lock = np.zeros(len(V), bool)
    for r in rings(ST): lock[r] = True
    for r in rings(gnm.ext_tris())[1:4]: lock[r] = True
    fine = lock.copy()
    for j in (2, 3): fine |= ext & (np.linalg.norm((V - H.J[j] - [0, .002, 0]) * [.85, 1.1, 1], axis=1) < .022)
    fine |= ext & (np.linalg.norm((V - [0, .232, .128]) * [.8, 1.3, 1], axis=1) < .024)
    M = magnify(V, [([0, .265, .12], .06, 1.8)])[src]
    L = [simplify(M, T, 15000, uv, [.3, .3], fine[src]), simplify(M, T, 7000, uv, [.3, .3], lock[src]), simplify(M, T, 1700, uv, [.2, .2])]
    part = gteeth.part
    parts = [(src, uv, L, None), (*part('upper_teeth_and_gums', .085, (1500, 700)), UPPER), (*part('lower_teeth_and_gums', .085, (1200, 500)), LOWER), (*part('tongue', .075, (500, 200)), TONGUE)]
    S, U, LO = [], [], [[], [], []]; o = 0
    for s, u, l, r in parts:
        used = np.unique(np.concatenate([t.ravel() for t in l])); rm = np.full(len(s), -1); rm[used] = np.arange(len(used)) + o
        S.append(s[used]); U.append(u[used] if r is None else into(u[used], r)); o += len(used)
        for i, t in enumerate(l): LO[i].append(rm[t])
    return np.concatenate(S), np.concatenate(U), [np.concatenate(l) for l in LO]


class Kit:
    """Render vertices: skin and mouth (from the model), then two eyeballs, then lashes."""
    def __init__(s):
        H = s.H = gnm.head(); s.src, uv, L = cached('gtopo2', _topo); n = s.nm = len(s.src)
        ev, en, euv, et = eyeball(); s.ev, s.en = ev, en; ne = s.ne = len(ev)
        luv, lt = gnm.lash_mesh(); s.nl = len(luv); s.n = n + 2 * ne + s.nl
        s.uv = np.concatenate([uv, into(euv, EYE), into(euv, EYE), into(luv, LASH)])
        elo = simplify(ev, et, 80)
        s.L = [np.concatenate([L[0], et + n, et + n + ne, lt + n + 2 * ne]), np.concatenate([L[1], et + n, et + n + ne, lt + n + 2 * ne]),
               np.concatenate([L[2], elo + n, elo + n + ne])]
        k = np.full(s.n, SKIN); g = lambda *a: H.g(*a)[s.src]
        k[:n][g('mouth_sock')] = INNER; k[:n][g('gums')] = GUM; k[:n][g('teeth')] = TEETH; k[:n][g('tongue')] = TONGUEK
        k[n:n + 2 * ne] = EYEBALL; k[n + 2 * ne:] = LASHES; s.kind = k
        # welded vertices, over which shapes are stored
        s.weld, s.wi = np.unique(s.src, return_inverse=True); s.nw = len(s.weld) + s.nl
        s.mw = np.concatenate([s.wi, np.full(2 * ne, -1), len(s.weld) + np.arange(s.nl)])
        s.allT = np.concatenate([gnm.skin_tris(), gteeth.tris()])

    def place(s, V, J, lash=1.):
        """Render positions for a head in model space."""
        return np.concatenate([V[s.src], J[2] + s.ev * gnm.EYE_R, J[3] + s.ev * gnm.EYE_R, gnm.lashes(V, J, lash)])

    def normals(s, V):
        N = normals(V, s.allT); return np.concatenate([N[s.src], s.en, s.en, np.tile(norm([0, .2, 1]), (s.nl, 1))])

    def delta(s, D, shut=0., V=None, J=None):
        H = s.H; V = H.V if V is None else V; J = H.J if J is None else J
        return np.concatenate([D[s.weld], gnm.lashes(V + D, J, 1., shut) - gnm.lashes(V, J, 1.)])


@functools.lru_cache(None)
def kit(): return Kit()


# ------------------------------------------------------------------ setting the head on a frame
def marks(V):
    """The same points head.Head.measure finds."""
    L = gnm.landmarks(V); m = {}
    for nm, sg in (('L', 1), ('R', -1)):
        u, l = gnm.margins(sg); U, D = gnm.curve(V[u], np.linspace(0, 1, 41)), gnm.curve(V[l], np.linspace(0, 1, 41))
        m['in' + nm], m['out' + nm], m['up' + nm], m['dn' + nm] = U[0], U[-1], U[20], D[20]
    m['mL'], m['mR'], m['mC'] = L[54], L[48], (L[62] + L[66]) / 2
    H = gnm.head(); ext = np.where(H.g('skin_exterior') & (np.abs(H.V[:, 0]) < .002))[0]; mid = V[ext]
    ey = (m['upL'][1] + m['dnL'][1]) / 2
    nz = mid[(mid[:, 1] < ey) & (mid[:, 1] > m['mC'][1])]; m['nose'] = nz[nz[:, 2].argmax()]
    ch = mid[(mid[:, 1] < m['mC'][1] - .02) & (mid[:, 1] > m['mC'][1] - .07)]; m['chin'] = ch[(ch[:, 2] - ch[:, 1]).argmax()]
    return m


KEYS = ['inL', 'outL', 'upL', 'dnL', 'inR', 'outR', 'upR', 'dnR', 'mL', 'mR', 'mC', 'nose', 'chin']


@functools.lru_cache(None)
def mean_head(fr):
    c = gnm.mean_identity(1. if fr == 'm' else 0.); c[170:] = 0; return c


def tidy(V):
    """The tongue rests a little lower, behind the lower teeth."""
    H = gnm.head(); t = H.g("tongue"); V = gnm.seal(V) + gteeth.even(); V[t] += [0, -.004, -.003]; return V


class Mount:
    """How model space sits on one body frame."""
    def __init__(s, fr):
        from face import kit as mkit
        from frames import frame
        from body import NB
        H = gnm.head(); MK = mkit(); MH = s.MH = MK.H; F = s.F = frame(fr); s.fr = fr
        c = mean_head(fr); V0 = s.V0 = tidy(H.shape(c)); J0 = s.J0 = H.joints(c)
        mk = s.mk = MH.measure(F.v, F.eye[1]); gm = marks(V0)
        A = np.array([gm[k] for k in KEYS]); B = np.array([mk[k] for k in KEYS])
        # scale from the span of the eyes and the drop to the chin; no tilt
        ca, cb = A.mean(0), B.mean(0); a, b = (A - ca)[:, :2], (B - cb)[:, :2]
        s.k = float((a * b).sum() / (a * a).sum()); s.o = cb - ca * s.k; s.o[0] = 0
        s.u = (F.eye[1] - mk['mC'][1]) / .0727
        P = s.to(V0)
        # the body surface the neck must meet
        BT = MH.B.T[(F.v[MH.B.T][..., 1] > F.J['neck'][1] - .25).all(1) & ~MH.sel['mouth'] & ~MH.sockets]
        s.body = Surface(F.v[:NB], BT)
        ext = H.g('skin_exterior'); skin = H.g('skin')
        # correspondence with the frame's own head
        rbf = RBFInterpolator(A * s.k + s.o, B - (A * s.k + s.o), kernel='thin_plate_spline', smoothing=1e-6)
        rel = (P - F.eye) / s.u
        near = sstep(-.09, -.04, rel[:, 2]) * sstep(-.17, -.12, rel[:, 1]) * sstep(.1, .06, rel[:, 1])
        D = rbf(P) * near[:, None]
        idx = np.where(ext)[0]; pin = np.exp(-(cKDTree(B).query(P + D)[0] / .012) ** 2)
        for it in (20, 10, 5, 3):
            Q = P + D; N = normals(Q, gnm.skin_tris())
            ti, bw, d = s.body.closest(Q[idx], N[idx]); tgt = s.body.point(ti, bw)
            step = np.zeros_like(P); w = np.zeros(len(P)); step[idx] = D[idx] + (tgt - Q[idx]) * (1 - pin[idx, None]); w[idx] = (d < .05)
            D = gnm.diffuse(step, w, 1e-3, it)
        Q = P + D; ti, bw, d = s.body.closest(Q[idx], normals(Q, gnm.skin_tris())[idx])
        s.ref = Q.copy(); s.ref[idx] = mix(s.body.point(ti, bw), Q[idx], pin[idx, None])
        s.refS = P + smooth(s.ref - P, gnm.adj(), 15)   # the same, without the small irregularities
        s.refN = normals(s.ref, gnm.skin_tris())
        # where the head gives way to the body
        K = kit(); used = np.zeros(len(P), bool); used[K.weld] = True
        T = gnm.skin_tris(); T = T[used[T].all(1)]; edge = max(rings(T), key=len)
        de = cKDTree(gnm.curve(np.r_[P[edge], P[edge[:1]]], np.linspace(0, 1, 600))).query(P)[0] / s.u
        s.edge = de
        # height above the jaw line, in model space
        tv = H.V; jaw = np.interp(tv[:, 2], [-.06, -.02, .03, .07, .12], [.215, .205, .2, .185, .185])
        free = sstep(jaw - .045, jaw - .005, tv[:, 1])
        free = np.minimum(free, sstep(.0, .03, de)); free[~skin] = 1
        s.free = smooth(free, gnm.adj(), 6) * np.where(skin, sstep(0, .012, de), 1)
        # the skull leans toward the frame's, on which hair and hats were made
        crown = sstep(.03, .075, rel[:, 1]) ; crown = np.maximum(crown, sstep(-.1, -.14, rel[:, 2]) * sstep(-.1, -.05, rel[:, 1]))
        s.crown = smooth(crown * ext * ~H.g('ears'), gnm.adj(), 10)
        s.crownm = (crown > .5) & ext
        # weights from the body beneath
        ti, bw, _ = s.body.closest(s.ref[idx]); W = np.zeros((len(P), NB_), np.float32); W[idx] = s.body.interp(MH.B.W[:NB], ti, bw)
        W = smooth(W, gnm.adj(), 8); W[~ext] = onehot('head')
        s.W = W / np.maximum(W.sum(1, keepdims=True), 1e-6)
        s.base, s.J = s.shape(V0, J0)

    def to(s, X): return X * s.k + s.o
    def back(s, X): return (X - s.o) / s.k

    def shape(s, V, J, skull=.6, anchor=1.):
        """A head in model space -> frame space, its neck joined to the body."""
        H = gnm.head(); P = s.to(V); Q = s.to(J)
        # keep the eyes near where the frame has them
        sh = (s.to(s.J0[2:]).mean(0) - Q[2:].mean(0)) * anchor * [0, 1, 1]; P = P + sh; Q = Q + sh
        f = s.free[:, None]
        # what sets this head apart is carried down the neck and dies away at its foot; outward it is held, for collars
        de = s.edge / s.u; D = gnm.diffuse(P - s.ref, np.where(s.free > .95, 30., 0.), sstep(.05, 0, de) * 3 + .002, k=4.)
        o = (D * s.refN).sum(1, keepdims=True); lim = .006 * s.u
        D = D - s.refN * np.maximum(o - lim * np.tanh(np.maximum(o, 0) / lim), 0) * (o > 0)
        out = mix(s.ref + D * sstep(0, .06, de)[:, None], P, f)
        out = mix(out, s.ref, (s.crown * skull)[:, None])
        # ease the join
        band = (4 * s.free * (1 - s.free))[:, None]
        out = out + (smooth(out, gnm.adj(), 6) - out) * band * .6
        return out, Q


@functools.lru_cache(None)
def mount(fr): return Mount(fr)


# ------------------------------------------------------------------ per-vertex fields of the template
def blob(P, c, r):
    q = np.array(P, float); q[..., 0] = np.abs(q[..., 0]); return np.exp(-(((q - c) / r) ** 2).sum(-1))


@functools.lru_cache(None)
def vfields():
    def make():
        H = gnm.head(); V = H.V; A = gnm.adj(); T = gnm.skin_tris(); N = normals(V, T); ext = H.g('skin_exterior'); idx = np.where(H.g('skin'))[0]
        occ = np.concatenate([T, H.T[H.faces(H.g('eye_exteriors'))]])
        a = np.ones(len(V)); a[idx] = ao(V[idx], N[idx], V, occ, 96, .04, 768, .001); a = smooth(a, A, 1)
        w = np.ones(len(V)); w[idx] = ao(V[idx], N[idx], V, occ, 96, .2, 512, .0015); w = smooth(w, A, 3)
        # curvature: how fast the normal turns per metre
        E = A.tocoo(); i, j = E.row, E.col; d = V[j] - V[i]; L2 = (d * d).sum(1) + 1e-12
        c = np.bincount(i, ((N[j] - N[i]) * d).sum(1) / L2, len(V)) / np.maximum(np.bincount(i, minlength=len(V)), 1)
        curv = smooth(np.clip(c, -200, 300), A, 4)
        ear = smooth(H.g('ears').astype(float), A, 3); x = np.abs(V[:, 0])
        thin = np.maximum.reduce([ear * (.35 + .65 * sstep(.07, .084, x)), blob(V, [.016, .262, .13], [.008, .008, .012]) * .6, blob(V, [0, .266, .145], [.01, .009, .01]) * .3]) * ext
        # creases: forehead, between the brows, cheeks and eye corners, lips and chin
        front = sstep(.04, .08, V[:, 2]) * ext
        cr = np.stack([blob(V, [.02, .352, .11], [.04, .018, .05]), blob(V, [0, .312, .125], [.014, .02, .03]),
                       np.clip(blob(V, [.05, .298, .1], [.014, .014, .03]) + blob(V, [.03, .285, .115], [.018, .01, .03]) + blob(V, [.026, .245, .12], [.014, .025, .03]), 0, 1),
                       blob(V, [0, .225, .13], [.03, .025, .03])], 1) * front[:, None]
        return {k: np.asarray(v, np.float32) for k, v in dict(ao=a, wide=w, curv=curv, thin=smooth(thin, A, 2), crease=cr).items()}
    return cached('vfields2', make)


# ------------------------------------------------------------------ output
def sparse8(pk, key, d, eps):
    """A sparse displacement in bytes, with its own scale."""
    i = np.where(np.abs(d).max(1) > eps)[0]
    if not len(i): return None
    s = max(np.abs(d[i]).max() / 127, 1e-6); q = np.round(d[i] / s).astype(int)
    pk.add(key + '.i', np.diff(i, prepend=0), 'u2'); pk.add(key + '.d', np.diff(q, axis=0, prepend=0).T, 'i1')
    return float(s)


def shut_of(n): return {'blink': (1, 1), 'blinkL': (1, 0), 'blinkR': (0, 1), 'lookDown': (.3, .3), 'squint': (.2, .2), 'squintL': (.2, 0), 'squintR': (0, .2)}.get(n, 0.)


def write(path=f'{OUT}/head_g.bin'):
    from head import SHAPES, CORRECTIVES
    K = kit(); H = K.H; F = vfields(); Ms = {fr: mount(fr) for fr in 'mf'}
    kind = K.kind.copy(); kind[:K.nm][(K.kind[:K.nm] == SKIN) & (Ms['m'].free[K.src] < .5)] = NECK
    pk = Pack(nv=K.n, nw=K.nw, shapes=list(SHAPES), fix=[[n, c[0], c[1]] for n, c in CORRECTIVES.items()], lash=list(LASH), eye=list(EYE), frames={}, sc={})
    # the middle of each lip's edge, for measuring how far the mouth opens
    pk.meta['lips'] = [int(np.where(K.src == r[len(r) // 2])[0][0]) for r in gnm.lip_rings()]
    pk.add('uv', delta(np.round(K.uv * 32000))); pk.add('k', kind, 'u1'); pk.add('mw', delta((K.mw + 1)[:, None]))
    for n, L in zip(('i', 'mid', 'lo'), K.L): pk.add(n, delta(L.ravel()))
    # per vertex: occlusion, curvature, thinness, and how open to the room
    ex = np.zeros((K.n, 4)); ex[:, 0] = 1; ex[:, 3] = 1
    ex[:K.nm] = np.stack([F['ao'], np.clip(F['curv'] / 160, 0, 1), F['thin'], F['wide']], 1)[K.src]
    inner = np.isin(K.kind[:K.nm], (TEETH, GUM, TONGUEK, INNER)); depth = sstep(.128, .085, H.V[K.src, 2])
    ex[:K.nm][inner] = np.stack([1 - .85 * depth, 0 * depth, 0 * depth, .6 - .5 * depth], 1)[inner]
    pk.add('x', np.round(ex * 255).T, 'u1')
    cr = np.zeros((K.n, 4)); cr[:K.nm] = F['crease'][K.src]
    # inside the mouth the same bytes carry colour
    mc = cached('gteeth2', gteeth.colours)[K.src]; mouth = np.isin(K.kind[:K.nm], (TEETH, GUM, TONGUEK))
    cr[:K.nm][mouth] = np.c_[mc[mouth] ** (1 / 2.2), np.zeros(mouth.sum())]; pk.add('cr', np.round(np.clip(cr, 0, 1) * 255).T, 'u1')
    for fr, M in Ms.items():
        P = M.to(K.place(M.back(M.base), M.back(M.J))); qpos(pk, fr + '.p', P)
        ref = P.copy(); ref[:K.nm] = M.ref[K.src]; qpos(pk, fr + '.ref', ref)
        rn = np.zeros_like(P); rn[:K.nm] = M.refN[K.src]; pk.add(fr + '.rn', np.round(rn * 127).T, 'i1')
        W = np.tile(onehot('head'), (K.n, 1)); W[:K.nm] = M.W[K.src]
        W[K.nm:K.nm + K.ne] = onehot('eyeL'); W[K.nm + K.ne:K.nm + 2 * K.ne] = onehot('eyeR')
        j, w = top4(W); pk.add(fr + '.j', j.T, 'u1'); pk.add(fr + '.w', w.T, 'u1')
        from face import kit as mkit
        MK = mkit(); MK.place(M.F.f(M.F.raw))
        pk.meta['frames'][fr] = dict(k=M.k, r=gnm.EYE_R * M.k, eyes=[[round(float(x), 4) for x in e] for e, _ in MK.eyes])
    # shapes die away where the neck meets the body
    hold = np.minimum(Ms['m'].free, Ms['f'].free)[:, None]
    V0 = tidy(H.V); N0 = normals(V0, K.allT)
    for n, d in gexpr.deltas().items():
        d = d * (hold if n != 'neckTense' else np.maximum(hold, .6))
        s = sparse8(pk, 's.' + n, K.delta(d, shut_of(n)), 1.5e-4)
        dn = (normals(V0 + d, K.allT) - N0)[K.weld]; dn[~H.g('skin')[K.weld]] = 0
        pk.meta['sc'][n] = [s, sparse8(pk, 'sn.' + n, dn, .03)]
    pk.save(path)


if __name__ == '__main__': write()
