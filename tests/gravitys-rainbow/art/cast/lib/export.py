"""Writes base.bin (shared topology, facial shapes, skeletons, hands) and one file per head."""
import functools, zlib, os
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, lashes, topo, shape, lids, teeth, people, hands
from body import body
from rig import *

QS = 1 / 12000
HS = 1 / 16000


def qpos(pk, a, s=QS): return pk.add(np.round(np.asarray(a) / s), 'i2', 3)
def quv(pk, uv):
    uv = np.clip(np.asarray(uv), 0, 1).copy(); uv[:, 1] = 1 - uv[:, 1]   # textures load top row first
    return pk.add(np.round(uv * 65535), 'u2', 2)
def qidx(pk, t): return pk.mesh(np.asarray(t), 'u2', 1, True)


@functools.lru_cache(None)
def neck_blend():
    """1 where the head shape rules, 0 at the seam with the body."""
    H = gnm.head(); V = H.V
    T = H.T[H.faces(H.g('skin'))]; bl = loops(T)[0]
    d = cKDTree(V[bl]).query(V)[0]
    jaw = ss(0.175, 0.2, V[:, 1]) * ss(0.03, 0.07, V[:, 2])
    w = np.maximum(ss(0.0, 0.06, d) * ss(0.12, 0.21, V[:, 1]), jaw * ss(0.0, 0.04, d))
    w[~H.g('skin')] = 1
    return smooth(w, faces.head_adj(), 5) * (d > 1e-6)


def head_frame(bd):
    """Offset and scale taking template head space into this body's bind space."""
    b = body(); H = gnm.head()
    k = np.where(H.g('hockey_mask'))[0][::5]
    A, B = H.V[k], bd['V'][b.hm[k]]
    ca, cb = A.mean(0), B.mean(0)
    s = np.sqrt(((B - cb) ** 2).sum() / ((A - ca) ** 2).sum())
    return cb - ca * s, s


def sparse_morph(pk, D, eps=0.0003):
    idx = np.where(np.linalg.norm(D, axis=1) > eps)[0]
    if not len(idx): return None
    s = max(np.abs(D).max() / 127, 2e-5)
    return [pk.add(idx, 'u2', 1), pk.add(np.round(D[idx] / s), 'i1', 3), float(s)]


@functools.lru_cache(None)
def space():
    H = gnm.head(); ht, mt = topo.head_topo(), topo.mouth_topo()
    anc, lpos, luv, lT, lkind = lashes.build()
    fv = np.concatenate([ht.vid, mt.vid])
    blend = np.concatenate([neck_blend()[fv], np.ones(len(anc))])
    return dict(ht=ht, mt=mt, fv=fv, anc=anc, lpos=lpos, luv=luv, lT=lT, lkind=lkind, blend=blend, base=np.concatenate([H.V[fv], lpos]))


def fdelta(D): return np.concatenate([D[space()['fv']], lashes.morph(D)])


def nfix(pk, V, N):
    """Normals of the full-resolution head, as a correction to those of the reduced one."""
    S = space(); ht = S['ht']; H = gnm.head(); CT = ht.vid[ht.wtris(0)]
    drawn = np.zeros(ht.nv, bool); drawn[ht.wtris(0).ravel()] = True; drawn &= H.g('skin_exterior')[ht.vid]
    corr = (N - vnormals(V, CT))[ht.vid] * (S['blend'][:ht.nv] * drawn)[:, None]
    corr[np.linalg.norm(corr, axis=1) > 0.8] = 0
    return pk.add(np.round(np.clip(corr, -0.8, 0.8) * 150), 'i1', 3)


def part(pk, p, off=0):
    return dict(src=pk.add(p.src + off, 'u2', 1), uv=quv(pk, p.uv), lods=[qidx(pk, t) for t in p.L], n=p.nv)


def skin(pk, e, W):
    j, w = skin4(W); e['j'] = pk.mesh(j, 'u1', 4); e['w'] = pk.mesh(w, 'u1', 4)


def base(extra=None):
    b = body(); H = gnm.head(); S = space(); ht, mt, fv, blend = S['ht'], S['mt'], S['fv'], S['blend']
    hd = hands.hand_topo()
    pk = Pack(bones=BONES, parents=[BI[PARENT[n]] if PARENT[n] else -1 for n in BONES], ncanon=NCANON, kit=KITMAP, qs=QS, hs=HS, nfs=1 / 150, eyeR=lids.EYE_R,
              helpers=[[BI[h], BI[p], k, BI[d], f] for h, p, k, d, f in HELPERS])
    rest = np.concatenate([(H.V + teeth.tidy())[fv], S['lpos']])
    bverts = np.where(blend < 0.999)[0]
    pk.meta['face'] = dict(n=len(rest), nskin=ht.nv, nmouth=mt.nv, nlash=len(S['anc']), pos=qpos(pk, rest, 1 / 60000), ps=1 / 60000,
                           blend=pk.add(np.round(blend[bverts] * 255), 'u1'), bverts=pk.add(bverts, 'u2', 1))
    pk.meta['head'] = part(pk, ht); pk.meta['mouth'] = part(pk, mt, ht.nv)
    pk.meta['lash'] = dict(uv=quv(pk, S['luv']), tri=pk.add(S['lT'], 'u2'), kind=pk.add(S['lkind'], 'u1'))
    skin(pk, pk.meta['head'], b.Wh[b.hm[ht.vid]])
    # steel teeth for one officer: alternate teeth on one side
    steel = np.zeros(len(H.V))
    for i, (ids, o, *_r) in enumerate(sorted(teeth.each_tooth(), key=lambda t: (t[4], t[1][0]))):
        if (o[0] > 0.0) != (i % 5 == 0) and o[2] > 0.095: steel[ids] = 1
    pk.meta['mouth']['steel'] = pk.add(np.round(steel[mt.vid] * 255), 'u1')

    M = faces.morphs()
    pk.meta['morphs'] = {}
    for k, D in M.items():
        if k.startswith('eyeBlink'): continue   # each head carries its own
        m = sparse_morph(pk, fdelta(D) * blend[:, None])
        if m: pk.meta['morphs'][k] = m
    pk.meta['jaw'] = faces.jaw_share(); pk.meta['correctives'] = {k: v[0] for k, v in faces.CORRECTIVES.items()}
    o0 = lids.opening(H.V, H.J[2], 1); pk.meta['lidmove'] = {}
    for k, D in M.items():
        if k.startswith('eyeBlink') or k.startswith('c_'): continue
        o = lids.opening(H.V + D, H.J[2], 1) - o0
        if np.abs(o[2:]).max() > 0.01: pk.meta['lidmove'][k] = r4([o[2], o[3]], 3)
    pk.meta['eyes0'] = r4(H.J[2:4], 5)

    # hands
    pk.meta['hands'] = part(pk, hd); skin(pk, pk.meta['hands'], b.Wh[hd.vid])
    thin = np.zeros(NBONE)
    for s in 'LR':
        thin[BI['hand' + s]] = 0.12
        for f in FINGERS:
            for i, v in ((1, 0.5), (2, 0.8), (3, 0.8)): thin[BI[f'{f}{i}{s}']] = v
    pk.meta['hands']['thin'] = pk.add(np.round(np.clip(b.W[hd.vid] @ thin, 0, 1) * 255), 'u1')

    import wearpack
    bt = topo.body_topo(); cg = wearpack.cage()
    pk.meta['bodies'] = {}
    for name in people.BODIES:
        bd = people.get_body(name); off, s = head_frame(bd)
        pk.meta['bodies'][name] = dict(h=bd['height'], off=r4(off, 5), s=round(float(s), 5), hands=qpos(pk, bd['V'][hd.vid]), cage=qpos(pk, bd['V'][bt.vid[cg]]),
            neck=qpos(pk, bd['V'][b.hm[fv[bverts]]]), jt=r4([bd['JT'][n] for n in BONES[:NCANON]], 4), jb=r4([bd['J'][n] for n in BONES[:NCANON]], 4),
            qb=r4([Rotation.from_matrix(bd['A'][n].T).as_quat() for n in BONES[:NCANON]], 5), col=colliders(bd))
    if extra: pk.meta.update(extra)
    return pk.save('base.bin')


def colliders(bd):
    """Capsules [bone, ax,ay,az, bx,by,bz, r] in T-pose space for cloth collision."""
    b = body(); J = bd['JT']; V = shape.to_t(bd)
    out = []
    def cap(bone, a, c, bones, k=1.0, t0=0.0, t1=1.0):
        a, c = np.asarray(a, float), np.asarray(c, float)
        sel = (wsum(b.W, bones) > 0.6) & b.skin
        P = V[sel]; ax = c - a; L = np.linalg.norm(ax); ax = ax / L
        t = (P - a) @ ax / L; r = np.linalg.norm(P - a - np.outer(t * L, ax), axis=1)
        rr = np.percentile(r[(t > 0.2) & (t < 0.8)], 60) * k
        out.append([BI[bone]] + r4(a + ax * L * t0, 3) + r4(a + ax * L * t1, 3) + [round(float(rr), 3)])
    for s in 'LR':
        cap('thigh' + s, J['thigh' + s], J['shin' + s], ['thigh' + s], 1.0, 0.1, 1.0)
        cap('shin' + s, J['shin' + s], J['foot' + s], ['shin' + s], 1.0)
        cap('upperArm' + s, J['upperArm' + s], J['foreArm' + s], ['upperArm' + s], 0.95)
        cap('foreArm' + s, J['foreArm' + s], J['hand' + s], ['foreArm' + s], 0.95)
    h = bd['height'] / 1.8
    def slab(bone, y, bones):
        sel = (wsum(b.W, bones) > 0.5) & b.skin & (np.abs(V[:, 1] - y) < 0.02)
        P = V[sel]; wx = np.percentile(np.abs(P[:, 0]), 98); z0, z1 = np.percentile(P[:, 2], [2, 98])
        r = (z1 - z0) / 2; zc = (z0 + z1) / 2; e = max(wx - r, 0.01)
        out.append([BI[bone]] + r4([-e, y, zc, e, y, zc], 3) + [round(float(r), 3)])
    slab('hips', J['hips'][1] - 0.04 * h, ['hips', 'thighL', 'thighR', 'spine'])
    slab('spine', J['spine'][1] + 0.05 * h, ['spine', 'chest', 'hips'])
    slab('upperChest', J['upperChest'][1] + 0.03 * h, ['upperChest', 'chest'])
    c = J['head'] + np.array([0, 0.09, 0.02]) * h
    out.append([BI['head']] + r4(c, 3) + r4(c + [0, 0.02, 0], 3) + [round(0.095 * h, 3)])
    return out


def fit_points(V):
    H = gnm.head(); ext = np.where(H.g('skin_exterior'))[0]; T0 = H.V
    def at(p): return V[ext[np.argmin(np.linalg.norm(T0[ext] - p, axis=1))]]
    L = gnm.landmarks(V)
    return dict(nasion=r4(L[27]), bridge=r4(L[28]), nose=r4(L[30]), chin=r4(L[8]), mouth=r4((L[62] + L[66]) / 2), corner=r4(L[54]),
                top=r4(V[ext[np.argmax(T0[ext][:, 1])]]), back=r4(at([0, 0.30, -0.09])), brow=r4(at([0, 0.345, 0.12])),
                temple=r4(at([0.07, 0.305, 0.07])), side=r4(at([0.078, 0.33, 0.02])), earTop=r4(at([0.072, 0.302, 0.022])),
                ear=r4(V[H.g('ears') & (T0[:, 0] > 0)].mean(0)), earIn=r4(at([0.074, 0.272, 0.022])),
                cheek=r4(at([0.045, 0.285, 0.11])), nape=r4(at([0, 0.215, -0.05])), jawc=r4(L[13]))


def make_head(name):
    import portrait
    o = portrait.CAST[name]
    def make():
        V, J = portrait.head_shape(name)
        return dict(V=V, J=J, N=people.shading_normals(V, o.get('even', 0.3)), lash=o.get('lash', 1.15 if o['fem'] else 0.9),
                    lids=[lids.opening(V, J[2], 1), lids.opening(V, J[3], -1)], blink=faces.blink(V, J))
    key = zlib.crc32((repr(sorted((k, v) for k, v in o.items() if k in ('adj', 'gain', 'tuck', 'wide', 'socket', 'rest', 'eyes', 'lidrest', 'mouthrest', 'post', 'lash', 'even', 'fem'))) ).encode() + open(f'{portrait.PORTRAITS}/{name}.npz', 'rb').read())
    return cached(f'head_{name}_{key}', make)


def head(name):
    import portrait
    S = space(); hd = make_head(name); V, J, ls = hd['V'], hd['J'], hd['lash']; o = portrait.CAST[name]
    L0 = lashes.place(V, J, ls)
    D = np.concatenate([V[S['fv']], L0]) - S['base']
    pk = Pack(eyes=r4(J[2:4], 5), lids=r4(hd['lids'], 3), tone=r4(hexc(o['tone']), 3), fit=fit_points(V), age=o['age'])
    pk.meta['d'] = qpos(pk, D, HS)
    pk.meta['nfix'] = nfix(pk, V, hd['N'])
    full = hd['blink']['eyeBlinkL'] + hd['blink']['eyeBlinkR']
    lb = lashes.place(V + full, J, ls, 1.0) - L0
    left = (L0[:, 0] > 0)[:, None]
    pk.meta['blink'] = {'eyeBlinkL': sparse_morph(pk, np.concatenate([hd['blink']['eyeBlinkL'][S['fv']], lb * left])),
                        'eyeBlinkR': sparse_morph(pk, np.concatenate([hd['blink']['eyeBlinkR'][S['fv']], lb * ~left]))}
    return pk.save(f'face/{name}.bin')


def shared_maps(n=1024):
    """Masks every face shares. head0: scattering (0 inside, 0.4..0.6 spread, 0.6..1 thin flesh), lips, lids.
    head1: baked soft keys from the left, the right and above, over 0..2.4."""
    import skin as sk, cv2
    F = sk.fields(n); C = sk.common(n); P = F['P'].astype(float)
    ext = 1 - F['inside'].astype(float); lips_ = C['lips']; x, y = np.abs(P[..., 0]), P[..., 1]
    sss = np.clip(0.5 * F['ears'] + 0.6 * F['nose'] + 0.5 * lips_ + 0.4 * C['z_cheek'], 0, 1)
    thin = sk.thin_skin(n)
    sss = np.where(thin > 0.02, 0.6 + 0.4 * thin, 0.4 + 0.2 * sss) * ext
    lid = np.clip(np.exp(-(F['dup'] / 0.010) ** 2) * (F['dup'] < F['dlo'] + 0.003) + 0.25 * np.exp(-(F['dlo'] / 0.005) ** 2), 0, 1) * ext * ss(0.014, 0.024, x)
    save_img(np.stack([sss, lips_, sk.blur(lid, 3)], -1), 'skin/head0.webp', 92, 512)
    neck = ss(0.0, 0.04, F['dneck'])
    ks = [np.clip(lerp(1.0, k, ss(0.15, 0.2, y) * neck) * ext + (1 - ext) * 0.5, 0, 2.4) / 2.4 for k in sk.key_light(n)]
    save_img(np.stack(ks, -1), 'skin/head1.webp', 95, 512)
