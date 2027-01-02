# Builds assets/anim.bin: locomotion and scuffle clips from the shared 26-bone library
# (games/inception/assets/anim.bin), conversation clips retargeted for games/left-hand-of-darkness,
# and a few more Rocketbox clips sampled by mocap.py.
#   python3 anim.py <cache dir>
import sys, os
import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, load, arr, ROOT

KEEP = ('walk walkF jog jogF run runF sprint idle idleF idle2 idle3 talk work stun sit guard guard2 jab cross hook straight kick kick2 heavy '
        'throw bash shieldBreak hit hit2 knock getup roll dash aim gun crouch reach').split()
TALK = ('say sayCalm sayAngry saySad sayExcited sayNervous sayProud laugh shrug think nod deny mourn listen stand look seethe fret '
        'seated lounge ponder table tableSay trudge toil bench clap write hunker sayF sayCalmF seatedF standF cheer').split()
NEW = {'dance': 'm_dancing_silly', 'phone': 'm_cell_phone_talk_01', 'phoneF': 'f_cell_phone_talk_01', 'table2': 'm_sit_table_idle_neutral_02',
       'tableFret': 'm_sit_table_idle_nervous_01', 'tableThink': 'm_sit_table_gestic_thoughtful', 'tableF': 'f_sit_table_idle_neutral_01',
       'sayAngryF': 'f_gestic_talk_angry_01', 'saySadF': 'f_gestic_talk_sad_01', 'sayExcitedF': 'f_gestic_talk_excited_01', 'sayNervousF': 'f_gestic_talk_nervous_01',
       'laughF': 'f_gestic_laugh_low', 'fretF': 'f_idle_nervous_01', 'loungeF': 'f_sit_chair_idle_relaxed_01', 'trudgeF': 'f_walk_slow_01',
       'present': 'm_gestic_presentation_left_01', 'door': 'm_try_door_inwards', 'read': 'm_documents_check'}

C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
norm = lambda v: v / (np.linalg.norm(v) + 1e-12)
def frame(d, s):
    d = norm(d); s = norm(s - d * (d @ s)); return np.stack([d, s, np.cross(d, s)], 1)
def between(a, b): return Rot.align_vectors([norm(b)], [norm(a)])[0].as_matrix()
def split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T

def tpose(bones, par, J0, R, side):
    """The same limb straightening cast_extract.py applies."""
    BI = {b: i for i, b in enumerate(bones)}; child = {}
    for s in 'LR': child.update({'ua' + s: 'fa' + s, 'fa' + s: 'hand' + s, 'hand' + s: 'fing' + s, 'fing' + s: 'fing2' + s, 'th' + s: 'sh' + s, 'sh' + s: 'ft' + s, 'ft' + s: 'toe' + s})
    T = [np.eye(3)] * len(bones)
    for i, b in enumerate(bones):
        if par[i] >= 0: T[i] = T[par[i]]
        if b in child:
            c = BI[child[b]]; d0, d1 = J0[c] - J0[i], R[c] - R[i]
            if b.startswith(('hand', 'fing')): T[i] = frame(d1, np.array([0, 0, 1.])) @ frame(d0, side[b[-1]]).T
            elif b.startswith('ft'): T[i] = Rot.from_euler('y', np.arctan2(d1[0], d1[2]) - np.arctan2(d0[0], d0[2])).as_matrix()
            else: T[i] = between(d0, d1)
    return np.array(T)

def loop(q, h, k):
    n = len(q) - k; q2, h2 = q[:n].copy(), h[:n].copy()
    for i in range(k):
        w = i / k
        for j in range(q.shape[1]): q2[i, j] = Slerp([0, 1], Rot.from_quat([q[n + i, j], q[i, j]]))(w).as_quat()
        h2[i] = h[n + i] * (1 - w) + h[i] * w
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])

if __name__ == '__main__':
    cache = sys.argv[1]; ref = os.path.join(ROOT, '../../inception/assets')
    A, _ = load(ref + '/anim.bin'); bones, par = A['bones'], A['par']; NB = len(bones)
    Q, H, clips, count = [], [], {}, 0
    def add(name, q, hp, **meta):
        global count
        q = q.copy()
        for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
        clips[name] = {'o': count, 'n': len(q), **meta}; count += len(q); Q.append(q); H.append(hp)
    for path, names in ((ref + '/anim.bin', KEEP), (os.path.join(ROOT, '../../left-hand-of-darkness/assets/anim.bin'), TALK)):
        m, b = load(path)
        oq = arr(b, m['q'], '<i2').reshape(-1, NB, 4) / 32767.; oh = arr(b, m['h'], '<i2').reshape(-1, 3) / 32767. * 4
        for k in names:
            c = dict(m['clips'][k]); o, n = c.pop('o'), c.pop('n'); add(k, oq[o:o + n], oh[o:o + n], **c)
    bind = {}
    for g, who in (('m', 'vale'), ('f', 'ines')):
        R, P = split(np.load(f'{cache}/mocap/bind_{g}.npz')['M'])
        J = np.array(load(f'{ref}/cast/{who}.bin')[0]['J']).reshape(-1, 3)
        bind[g] = (R[:NB], tpose(bones, par, P[:NB], J, {'L': P[NB] - P[NB + 1], 'R': P[NB + 3] - P[NB + 4]}), P[0])
    for name, src in NEW.items():
        z = np.load(f'{cache}/mocap/{src}.npz'); fps = float(z['fps']); Rb, T, p0 = bind[src[0]]
        R, P = split(z['M'].astype(float))
        W = R @ np.einsum('bji->bij', Rb) @ np.einsum('bji->bij', T)
        h = P[:, 0] / p0[1]; meta = {'l': 1}
        if 'walk' in src:
            dist = np.linalg.norm(h[-1, [0, 2]] - h[0, [0, 2]]); t = np.linspace(0, 1, len(h))[:, None]
            h[:, [0, 2]] -= h[0, [0, 2]] + t * (h[-1, [0, 2]] - h[0, [0, 2]]); meta['v'] = round(float(dist / ((len(h) - 1) / fps)), 3)
        else:
            h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
            f = (W[:, 0] @ np.array([0, 0, 1.])).mean(0); yaw = Rot.from_euler('y', -np.arctan2(f[0], f[2])).as_matrix()
            W = yaw @ W; h = h @ yaw.T
        L = W.copy()
        for j in range(1, NB): L[:, j] = np.einsum('fji,fjk->fik', W[:, par[j]], W[:, j])
        q = Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NB, 4)
        if 'walk' not in src:
            m = min(len(q), 70)
            if m < 45: meta['l'] = 0
            else: q, h = loop(q[:m], h[:m], 10)
        add(name, q, h, d=round((len(q) - 1) / fps, 4), **meta); print(name, len(q), h[0].round(2), meta)
    pk = Pack()
    meta = {'bones': bones, 'par': par, 'q': pk.add((np.concatenate(Q) * 32767).round().astype('<i2')), 'h': pk.add((np.concatenate(H) / 4 * 32767).round().astype('<i2')), 'clips': clips}
    print(count, 'frames', pk.save(ROOT + '/anim.bin', meta) // 1024, 'K')
