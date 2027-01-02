"""Writes kit/kit.bin: skeleton, shared topology of head and body, facial actions and the reference builds."""
import functools
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.spatial import cKDTree
from geo import *
import model, faces, lashes, topo, lids, teeth, body, skin, mh
from rig import *
from geo import norm

QS = 1 / 12000   # position quantum (m)
HS = 1 / 16000   # head shape quantum
PS = 1 / 60000


def q(pk, name, a, s=QS): return pk.add(name, np.round(np.asarray(a) / s), 'i2', 3)
def u8(a): return np.round(np.clip(a, 0, 1) * 255)


def sparse(pk, name, D, eps=0.0003):
    idx = np.where(np.linalg.norm(D, axis=1) > eps)[0]
    s = max(np.abs(D).max() / 127, 2e-5)
    pk.add(name + '.i', idx, 'u2', 1); pk.add(name + '.d', np.round(D[idx] / s), 'i1', 3)
    return float(s)


def fps(V, n, ok=None, weight=None):
    """Farthest point sampling."""
    ok = np.arange(len(V)) if ok is None else np.where(ok)[0]
    P = V[ok]; w = 1 if weight is None else weight[ok]
    pick = [0]; d = np.linalg.norm(P - P[0], axis=1)
    for _ in range(n - 1):
        i = int(np.argmax(d * w)); pick.append(i); d = np.minimum(d, np.linalg.norm(P - P[i], axis=1))
    return np.sort(ok[pick])


@functools.lru_cache(None)
def cage():
    bt = topo.body_topo(); b = body.body(); V = body.form('m')['V'][bt.vid]
    return cached('cage1', lambda: fps(V, 600, weight=1 - 0.6 * wsum(b.W[bt.vid], HAND['L'] + HAND['R'])))


@functools.lru_cache(None)
def head_cage():
    ht = topo.head_topo(); H = model.head()
    return cached('hcage1', lambda: fps(H.V[ht.vid], 300, H.g('skin_exterior')[ht.vid] & ~H.g('ears')[ht.vid]))


@functools.lru_cache(None)
def face_space():
    """Face vertices: skin, then mouth, then lashes."""
    H = model.head(); ht, mt = topo.head_topo(), topo.mouth_topo()
    anc, lpos, *_ = lashes.build(); fv = np.concatenate([ht.vid, mt.vid])
    blend = np.concatenate([body.neck_blend()[fv], np.ones(len(anc))])
    return fv, np.concatenate([H.V[fv], lpos]), blend


def face_delta(D, shut=0.0):
    fv, _, blend = face_space()
    return np.concatenate([D[fv], lashes.morph(D, shut)]) * blend[:, None]


def head_weights():
    H = model.head(); b = body.body()
    W = body.on_body(b.W)
    own = np.zeros_like(W); own[:, BI['head']] = 1
    w = np.maximum(body.neck_blend(), ss(0.17, 0.2, H.V[:, 1]))[:, None]
    W = lerp(W, own, w)
    # the base of the neck stays with the chest, so that turning the head does not drag it through a collar
    x, y, z = H.V.T
    hold = ss(0.10, 0.185, y + 0.25 * np.maximum(z - 0.05, 0)) * H.g('skin') + ~H.g('skin')
    moved = W[:, BI['head']] * (1 - hold) * 0.8
    W[:, BI['head']] -= moved; W[:, BI['neck']] += moved * 0.6; W[:, BI['upperChest']] += moved * 0.4
    return smooth(W, lids.adj(), 6)


@functools.lru_cache(None)
def neck_zone():
    """Face vertices of the neck and shoulders that clothes may cover."""
    H = model.head(); ht = topo.head_topo(); V = H.V[ht.vid]
    jaw = ss(0.165, 0.185, V[:, 1]) * ss(0.04, 0.07, V[:, 2])
    return np.where((V[:, 1] < 0.215) & (jaw < 0.5) & H.g('skin_exterior')[ht.vid])[0]


def curvature():
    """How sharply the skin bends, 0 flat .. 1 tight, for pre-integrated scattering."""
    H = model.head(); V = H.V; A = lids.adj(); N = vnormals(V, lids.skin_tris())
    M = smoother(A); dv = M @ V - V; dn = M @ N - N
    e = np.sqrt(np.maximum((M @ (V ** 2).sum(1)) - 2 * ((M @ V) * V).sum(1) + (V ** 2).sum(1), 1e-10))
    k = np.linalg.norm(dn, axis=1) / e
    return np.clip(smooth(k, A, 6) / 60, 0, 1)


def body_shade():
    def make():
        b = body.body(); F = body.form('m'); V = F['V']; N = vnormals(V, b.T)
        ao = np.ones(b.n); ao[:body.NB] = ao_points(V[:body.NB], N[:body.NB], V, b.T, 40, 0.12, 768, 0.003)
        ao = smooth(ao, b.A, 1)
        uv = np.zeros((b.n, 2)); uv[b.T.ravel()] = b.TUV.reshape(-1, 2)
        nail = sample(load_img(f'{mh.DATA}/textures/mpfb_fingernails.jpg', 'L'), uv)
        thin = wsum(b.W, side('index2', 'fingers2', 'thumb2')) * 0.8 + wsum(b.W, side('index', 'fingers')) * 0.6 + wsum(b.W, side('thumb')) * 0.25 + wsum(b.W, side('hand')) * 0.12
        red = np.zeros(b.n)
        for s in 'LR':
            for j in ('index', 'fingers', 'index2', 'fingers2', 'foreArm'):
                red = np.maximum(red, np.exp(-((np.linalg.norm(V - F['J'][j + s], axis=1)) / (0.05 if j == 'foreArm' else 0.025)) ** 2))
        return np.stack([np.clip(ao * 1.1, 0.3, 1), thin, red, nail], 1)
    return cached('bodyshade1', make)


def build(extra=None):
    b = body.body(); H = model.head()
    ht, mt, bt = topo.head_topo(), topo.mouth_topo(), topo.body_topo()
    anc, lpos, luv, lT, lkind = lashes.build()
    fv, base, blend = face_space()
    pk = Pack(bones=BONES, parents=[BI[PARENT[n]] if PARENT[n] else -1 for n in BONES], ncanon=NCANON, qs=QS, hs=HS, ps=PS,
              helpers=[[BI[h], BI[p], k, BI[d], f] for h, p, k, d, f in HELPERS],
              face=dict(n=len(base), nskin=ht.nv, nmouth=mt.nv, nlash=len(anc)), eyes0=r4(H.J[2:4], 5), **(extra or {}))
    q(pk, 'fpos', np.concatenate([(H.V + teeth.tidy())[fv], lpos]), PS)
    pk.add('blend', u8(blend), 'u1')
    bverts = np.where(blend < 0.999)[0]; pk.add('bverts', bverts, 'u2', 1)
    for nm, p, off in (('h', ht, 0), ('m', mt, ht.nv), ('b', bt, 0)):
        pk.add(nm + 'src', p.src + off, 'u2', 1); pk.add(nm + 'uv', np.round(np.clip(p.uv, 0, 1) * 65535), 'u2', 2)
        for i, t in enumerate(p.L): pk.add(f'{nm}t{i}', t, 'u2', 1)
    pk.add('luv', np.round(luv * 65535), 'u2'); pk.add('lt', lT, 'u2'); pk.add('lkind', lkind, 'u1')
    j, w = top4(head_weights()[ht.vid]); pk.add('hj', j, 'u1'); pk.add('hw', w, 'u1')
    # per head vertex: curvature, lips, upper lid, inside the mouth
    A = lids.adj()
    up = np.minimum(*[cKDTree(H.V[lids.margins(s)[0]]).query(H.V)[0] for s in (1, -1)])
    lo = np.minimum(*[cKDTree(H.V[lids.margins(s)[1]]).query(H.V)[0] for s in (1, -1)])
    lid = np.exp(-(up / 0.009) ** 2) * (up < lo + 0.002) * H.g('skin_exterior')
    att = np.stack([curvature(), smooth(H.g('upper_lip', 'lower_lip').astype(float), A, 1), lid, H.g('mouth_sock').astype(float)], 1)
    pk.add('hatt', u8(att[ht.vid]), 'u1')
    # normals of the full head, as a correction to those of the reduced one
    CT = ht.vid[ht.wtris(0)]
    corr = (vnormals(H.V, lids.skin_tris()) - vnormals(H.V, CT))[ht.vid] * blend[:ht.nv, None]
    corr[np.linalg.norm(corr, axis=1) > 0.8] = 0
    pk.add('nfix', np.round(corr * 150), 'i1', 3)

    M = faces.morphs(); pk.meta['morphs'] = {}
    o0 = lids.opening(H.V, H.J[2], 1)
    for k, D in M.items():
        o = np.zeros(4) if k == 'blink' else lids.opening(H.V + D, H.J[2], 1) - o0
        pk.meta['morphs'][k] = [sparse(pk, 'x.' + k, face_delta(D, 1.0 if k == 'blink' else 0.0))] + r4([o[2], o[3], faces.jaw_of(k)], 3)

    # body
    pk.meta['nbody'] = bt.nv
    j, w = top4(b.Wh[bt.vid]); pk.add('bj', j, 'u1'); pk.add('bw', w, 'u1')
    pk.add('batt', u8(body_shade()[bt.vid]), 'u1')
    pk.add('nzone', neck_zone(), 'u2', 1); pk.add('cage', cage(), 'u2'); pk.add('hcage', head_cage(), 'u2')
    ref = None; pk.meta['forms'] = {}
    for name in body.FORMS:
        bd = body.form(name); P = bd['V'][bt.vid]; off, s = body.head_frame(name)
        if ref is None: ref = P; q(pk, 'f.' + name, P)
        else: q(pk, 'f.' + name, P - ref)
        q(pk, 'n.' + name, body.on_body(bd['V'])[fv[bverts]])
        qb = [Rotation.from_matrix(bd['toT'][i][:, :3].T).as_quat() for i in range(NCANON)]
        pk.meta['forms'][name] = dict(h=bd['height'], off=r4(off, 5), s=round(s, 5), jt=r4(np.ravel([bd['JT'][n] for n in BONES[:NCANON]]), 4),
                                      jb=r4(np.ravel([bd['J'][n] for n in BONES[:NCANON]]), 4), qb=r4(np.ravel(qb), 5))
    return pk


def add_head(pk, hd):
    """One person's head into their own pack."""
    H = model.head(); fv, base, blend = face_space(); V, J, s = hd['V'], hd['J'], hd['lash']
    D = np.concatenate([V[fv], lashes.place(V, J, s)]) - base
    q(pk, 'hd', D, HS)
    B = faces.morphs()['blink']
    lb = lashes.place(V + B + hd['blink'], J, s, 1.0) - lashes.place(V, J, s) - lashes.morph(B, 1.0)
    bs = sparse(pk, 'blink', np.concatenate([hd['blink'][fv], lb]), 0.0003)
    L = model.landmarks(V)
    pk.meta['head'] = dict(eyes=r4(J[2:4], 5), lids=r4(hd['lids'], 3), blink=bs, mouth=r4((L[62] + L[66]) / 2), chin=r4(L[8]), top=round(float(V[:, 1].max()), 4))
