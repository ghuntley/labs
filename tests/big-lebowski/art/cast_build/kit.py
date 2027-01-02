"""Writes kit.bin: shared topology, facial morphs, body shapes and head shapes."""
import sys, json
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, lashes, topo, shape, lids, teeth
from body import body
from rig import *

QS = 1 / 12000  # position quantum (m)


def qpos(pk, a, s=QS): return pk.add(np.round(np.asarray(a) / s), 'i2', 3)


def neck_blend():
    """1 where the head shape rules, 0 at the seam with the body."""
    H = gnm.head(); b = body(); V = H.V
    T = H.T[H.faces(H.g('skin'))]; bl = loops(T)[0]
    d = cKDTree(V[bl]).query(V)[0]
    # keep the jaw fully on the head side
    w = ss(0.0, 0.075, d)
    jaw = ss(0.175, 0.2, V[:, 1]) * ss(0.03, 0.07, V[:, 2])
    w = np.maximum(w * ss(0.13, 0.2, V[:, 1] + 0.0 * V[:, 2]) , 0) 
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


def sparse_morph(pk, D, eps=0.00025):
    idx = np.where(np.linalg.norm(D, axis=1) > eps)[0]
    s = max(np.abs(D).max() / 127, 2e-5)
    return [pk.add(idx, 'u2', 1), pk.add(np.round(D[idx] / s), 'i1', 3), float(s)]


def build(bodies, heads):
    b = body(); H = gnm.head(); B = b.B
    ht, mt, bt = topo.head_topo(), topo.mouth_topo(), topo.body_topo()
    anc, lpos, luv, lT, lkind = lashes.build()
    pk = Pack(bones=BONES, parents=[BI[PARENT[n]] if PARENT[n] else -1 for n in BONES], ncanon=NCANON, qs=QS, ms=1 / 400000,
              helpers=[[BI[h], BI[p], k, BI[d], f] for h, p, k, d, f in HELPERS])

    # ---------------- face vertex space: skin + mouth + lashes
    fv = np.concatenate([ht.vid, mt.vid]); nf = len(fv) + len(anc)
    base = np.concatenate([H.V[fv], lpos])
    rest = np.concatenate([(H.V + teeth.tidy())[fv], lpos])  # head shapes stay relative to the template
    def fdelta(D, shut=0.0):
        return np.concatenate([D[fv], lashes.morph(D, shut)])
    nb = neck_blend()
    blend = np.concatenate([nb[fv], np.ones(len(anc))])
    pk.meta['face'] = dict(n=nf, nskin=ht.nv, nmouth=mt.nv, nlash=len(anc), pos=qpos(pk, rest, 1 / 60000), ps=1 / 60000,
                           blend=pk.add(np.round(blend * 255), 'u1'))
    def part(p, off=0):
        return dict(src=pk.add(p.src + off, 'u2', 1), uv=pk.add(np.round(np.clip(p.uv, 0, 1) * 65535), 'u2', 2),
                    lods=[pk.add(t, 'u2', 1) for t in p.L])
    pk.meta['head'] = part(ht); pk.meta['mouth'] = part(mt, ht.nv)
    pk.meta['lash'] = dict(uv=pk.add(np.round(luv * 65535), 'u2'), tri=pk.add(lT, 'u2'), kind=pk.add(lkind, 'u1'))
    j, w = top4(b.Wh[b.hm[ht.vid]]); pk.meta['head'].update(j=pk.add(j, 'u1'), w=pk.add(w, 'u1'))
    # per-vertex extras for the head: jaw influence is in morphs; store a 'front' mask for fx
    M = faces.morphs()
    pk.meta['morphs'] = {k: sparse_morph(pk, fdelta(D, 1.0 if k == 'blink' else 0.0) * blend[:, None]) for k, D in M.items()}
    # per morph: how far it closes the lids, and how far it moves the top and bottom of the opening (eyeball radii)
    o0 = lids.opening(H.V, H.J[2], 1); pk.meta['lidmove'] = {}
    for k, D in M.items():
        if k in ('blink', 'seal'): continue
        o = lids.opening(H.V + D, H.J[2], 1) - o0
        if faces.closure(k) or np.abs(o[2:]).max() > 0.01: pk.meta['lidmove'][k] = r4([faces.closure(k), o[2], o[3]], 3)
    # normals of the full-resolution head, as a correction to those of the reduced one
    FT = lids.skin_tris(); CT = ht.vid[ht.wtris(0)]
    drawn = np.zeros(ht.nv, bool); drawn[ht.wtris(0).ravel()] = True; drawn &= H.g('skin_exterior')[ht.vid]
    def nfix(V, N):
        corr = (N - vnormals(V, CT))[ht.vid] * (blend[:ht.nv] * drawn)[:, None]
        corr[np.linalg.norm(corr, axis=1) > 0.8] = 0
        return pk.add(np.round(np.clip(corr, -0.8, 0.8) * 150), 'i1', 3)
    pk.meta['head']['nfix'] = nfix(H.V, vnormals(H.V, FT)); pk.meta['nfs'] = 1 / 150

    # ---------------- body
    pk.meta['body'] = part(bt); pk.meta['body']['n'] = bt.nv
    j, w = top4(b.Wh[bt.vid]); pk.meta['body'].update(j=pk.add(j, 'u1'), w=pk.add(w, 'u1'))
    import skin
    pk.meta['body']['ao'] = pk.add(np.round(np.clip(skin.bfields()['ao'][bt.vid], 0, 1) * 255), 'u1')
    # seam: body vertices shared with the head
    hidx = {v: i for i, v in enumerate(b.hm[ht.vid])}
    seam = [(i, hidx[v]) for i, v in enumerate(bt.vid) if v in hidx]
    pk.meta['seam'] = pk.add(np.array(seam), 'u2')
    bverts = np.where(blend < 0.999)[0]
    pk.meta['face']['bverts'] = pk.add(bverts, 'u2', 1)

    # ---------------- bodies
    ref = None; pk.meta['bodies'] = {}
    for name, bd in bodies.items():
        P = bd['V'][bt.vid]
        off, s = head_frame(bd)
        e = dict(h=bd['height'], off=r4(off, 5), s=round(float(s), 5))
        if ref is None: ref = P; e['pos'] = qpos(pk, P)
        else: e['d'] = qpos(pk, P - ref)
        e['neck'] = qpos(pk, bd['V'][b.hm[fv[bverts]]])
        e['jt'] = r4([bd['JT'][n] for n in BONES[:NCANON]], 4)
        e['jb'] = r4([bd['J'][n] for n in BONES[:NCANON]], 4)
        e['qb'] = r4([Rotation.from_matrix(bd['A'][n].T).as_quat() for n in BONES[:NCANON]], 5)
        e['col'] = colliders(bd)
        pk.meta['bodies'][name] = e

    # ---------------- heads
    pk.meta['heads'] = {}
    for name, hd in heads.items():
        V, Jh = hd['V'], hd['J']
        D = np.concatenate([V[fv], lashes.place(V, Jh, hd.get('lash', 1.0))]) - base
        e = dict(d=qpos(pk, D, 1 / 12000), eyes=r4(Jh[2:4], 5), lm=r4(gnm.landmarks(V)[[8, 27, 30, 36, 39, 42, 45, 48, 54, 0, 16]], 4))
        e.update(hd.get('meta', {}))
        if 'N' in hd: e['nfix'] = nfix(V, hd['N'])
        # fit points for glasses and hats
        e['fit'] = fit_points(V)
        if 'blink' in hd:
            full = M['blink'] + hd['blink']; s = hd.get('lash', 1.0)
            lb = lashes.place(V + full, Jh, s, 1.0) - lashes.place(V, Jh, s) - lashes.morph(M['blink'], 1.0)
            e['blink'] = sparse_morph(pk, np.concatenate([hd['blink'][fv], lb]), 0.0003)
        pk.meta['heads'][name] = e
    pk.meta['hs'] = 1 / 12000
    pk.meta['eyes0'] = r4(H.J[2:4], 5)
    return pk


def fit_points(V):
    H = gnm.head(); ext = H.g('skin_exterior'); T0 = H.V
    def at(p):
        i = np.where(ext)[0]; return V[i[np.argmin(np.linalg.norm(T0[i] - p, axis=1))]]
    L = gnm.landmarks(V)
    ear = H.g('ears') & (T0[:, 0] > 0)
    top = V[ext][np.argmax(T0[ext][:, 1])]
    return dict(nasion=r4(L[27]), bridge=r4(L[28]), nose=r4(L[30]), chin=r4(L[8]), mouth=r4((L[62] + L[66]) / 2),
                top=r4(top), back=r4(at([0, 0.30, -0.09])), brow=r4(at([0, 0.345, 0.12])),
                temple=r4(at([0.07, 0.305, 0.07])), side=r4(at([0.078, 0.33, 0.02])),
                earTop=r4(at([0.072, 0.302, 0.022])), ear=r4(V[ear].mean(0)), earIn=r4(at([0.074, 0.272, 0.022])),
                cheek=r4(at([0.045, 0.285, 0.11])), nape=r4(at([0, 0.215, -0.05])), jawc=r4(L[13]))


def colliders(bd):
    """Capsules [bone, ax,ay,az, bx,by,bz, r] in T-pose space for cloth collision."""
    b = body(); J = bd['JT']; V = shape.to_t(bd)
    out = []
    def cap(bone, a, c, bones, k=0.95, t0=0.0, t1=1.0):
        a, c = np.asarray(a, float), np.asarray(c, float)
        sel = (wsum(b.W, bones) > 0.6) & b.skin
        P = V[sel]; ax = c - a; L = np.linalg.norm(ax); ax = ax / L
        t = (P - a) @ ax / L; r = np.linalg.norm(P - a - np.outer(t * L, ax), axis=1)
        rr = np.percentile(r[(t > 0.2) & (t < 0.8)], 60) * k
        out.append([BI[bone]] + r4(a + ax * L * t0, 3) + r4(a + ax * L * t1, 3) + [round(float(rr), 3)])
    for s in 'LR':
        cap('thigh' + s, J['thigh' + s], J['shin' + s], ['thigh' + s], 1.0, 0.1, 1.0)
        cap('shin' + s, J['shin' + s], J['foot' + s], ['shin' + s], 1.0)
        cap('upperArm' + s, J['upperArm' + s], J['foreArm' + s], ['upperArm' + s])
        cap('foreArm' + s, J['foreArm' + s], J['hand' + s], ['foreArm' + s])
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
