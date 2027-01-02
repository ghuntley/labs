# Adds conversational motion capture from the Rocketbox library to the shared clip library
# (games/inception/assets/anim.bin), so that speakers gesture with the feeling of each line.
#   python3 tests/spaceballs/anim/anim.py list                                   clips to fetch
#   blender -b --python tests/spaceballs/anim/mocap.py -- <cache dir>
#   python3 tests/spaceballs/anim/anim.py <cache dir>
import sys, os, zlib, struct, json

NEW = {
    'say': 'm_gestic_talk_neutral_01', 'say2': 'm_gestic_talk_neutral_02', 'sayCalm': 'm_gestic_talk_relaxed_01', 'sayAngry': 'm_gestic_talk_angry_01',
    'saySad': 'm_gestic_talk_sad_01', 'sayExcited': 'm_gestic_talk_excited_01', 'sayNervous': 'm_gestic_talk_nervous_01', 'sayProud': 'm_gestic_talk_self_assured_01',
    'sayF': 'f_gestic_talk_neutral_01', 'say2F': 'f_gestic_talk_neutral_02', 'sayCalmF': 'f_gestic_talk_relaxed_01', 'sayAngryF': 'f_gestic_talk_angry_01',
    'saySadF': 'f_gestic_talk_sad_01', 'sayExcitedF': 'f_gestic_talk_excited_01', 'sayNervousF': 'f_gestic_talk_nervous_01', 'sayProudF': 'f_gestic_talk_self-assured_01',
    'listen': 'm_gestic_listen_neutral_01', 'listenF': 'f_gestic_listen_neutral_01',
    'mourn': 'm_gestic_listen_neutral_01', 'mournF': 'f_gestic_listen_neutral_01', 'fret': 'm_gestic_listen_nervous_01', 'fretF': 'f_gestic_listen_nervous_01',
    'seethe': 'm_gestic_listen_angry_01', 'seetheF': 'f_gestic_listen_angry_01', 'think': 'm_gestic_thoughtful_01', 'thinkF': 'f_gestic_thoughtful_01',
    'stand': 'm_idle_neutral_02', 'standF': 'f_idle_neutral_01', 'look': 'm_idle_look_around_01', 'lookF': 'f_idle_look_around_01',
}
# The library's sad listening repeats its neutral listening, so grief is a bowed version of it: radians forward per bone.
BOW = {'mourn': {'spine': .06, 'chest': .08, 'chest2': .08, 'neck': .1, 'head': .12}}
if sys.argv[1:] == ['list']: print('\n'.join(dict.fromkeys(NEW.values()))); sys.exit()

import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), d) for d in ('../cast', '../art')]
from rig import BONES, PAR, NB, B, tpose, src_name
from pack import GAME

cache = sys.argv[1]
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
b = zlib.decompress(open(os.path.join(GAME, '../inception/assets/anim.bin'), 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
old = json.loads(b[8:8 + n]); d = b[8 + n:]
Q = [np.frombuffer(d[old['q'][0]:old['q'][0] + old['q'][1] * 2], '<i2').reshape(-1, NB, 4) / 32767.]
H = [np.frombuffer(d[old['h'][0]:old['h'][0] + old['h'][1] * 2], '<i2').reshape(-1, 3) / 32767. * 4]
clips = dict(old['clips']); count = len(Q[0])


def split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T


extra = ['Bip01 L Finger1', 'Bip01 L Finger4', 'Bip01 L Finger22', 'Bip01 R Finger1', 'Bip01 R Finger4', 'Bip01 R Finger22']
names = [src_name(x) for x in BONES] + extra
bind = {}
for g in 'mf':
    R, P = split(np.load(f'{cache}/mocap/bind_{g}.npz')['M'])
    T, _ = tpose(P[:NB], lambda s: P[names.index(s)])
    bind[g] = (R[:NB], np.array(T), P[0])


def loop(q, h, k=12):
    """Fold the tail into the head so the clip repeats cleanly."""
    k = min(k, len(q) // 4)
    n = len(q) - k; q2, h2 = q[:n].copy(), h[:n].copy()
    for i in range(k):
        w = i / k
        for j in range(NB): q2[i, j] = Slerp([0, 1], Rot.from_quat([q[n + i, j], q[i, j]]))(w).as_quat()
        h2[i] = h[n + i] * (1 - w) + h[i] * w
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])


def attend(W, h, most=.35):
    """Keep a speaker's attention on the listener and their feet near their mark."""
    h = h.copy(); h[:, [0, 2]] *= .4
    f = W[:, B['head']] @ np.array([0, 0, 1.]); y = np.arctan2(f[:, 0], f[:, 2])
    fix = most * np.tanh((y - np.median(y)) / most) - y
    W = W.copy()
    W[:, B['neck']] = Rot.from_euler('y', fix[:, None] * .5).as_matrix() @ W[:, B['neck']]
    W[:, B['head']] = Rot.from_euler('y', fix[:, None]).as_matrix() @ W[:, B['head']]
    f = W[:, B['head']] @ np.array([0, 0, 1.]); p = np.arcsin(np.clip(f[:, 1], -1, 1))
    side = np.stack([f[:, 2], 0 * p, -f[:, 0]], 1); side /= np.linalg.norm(side, axis=1, keepdims=True)
    lift = (p - .2 * np.tanh((p - np.median(p) * .5) / .2))[:, None] * side   # turning about `side` lowers the face
    W[:, B['neck']] = Rot.from_rotvec(lift * .5).as_matrix() @ W[:, B['neck']]
    W[:, B['head']] = Rot.from_rotvec(lift).as_matrix() @ W[:, B['head']]
    return W, h


for name, src in NEW.items():
    z = np.load(f'{cache}/mocap/{src}.npz'); fps = float(z['fps'])
    Rb, T, p0 = bind[src[0]]
    R, P = split(z['M'].astype(float))
    W = R @ np.einsum('bji->bij', Rb) @ np.einsum('bji->bij', T)
    h = P[:, 0] / p0[1]
    W, h = W[:100], h[:100].copy()
    h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
    f = (W[:, 0] @ np.array([0, 0, 1.])).mean(0)   # face forward
    yaw = Rot.from_euler('y', -np.arctan2(f[0], f[2])).as_matrix()
    W = yaw @ W; h = h @ yaw.T
    if not name.startswith('look'): W, h = attend(W, h)
    L = W.copy()
    for j in range(1, NB): L[:, j] = np.einsum('fji,fjk->fik', W[:, PAR[j]], W[:, j])
    for b, a in BOW.get(name.rstrip('F'), {}).items(): L[:, B[b]] = L[:, B[b]] @ Rot.from_euler('x', a).as_matrix()
    q, h = loop(Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NB, 4), h)
    for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
    clips[name] = {'o': count, 'n': len(q), 'd': round((len(q) - 1) / fps, 4), 'l': 1}; count += len(q)
    Q.append(np.round(q * 2048) / 2048); H.append(h)
    print(name, len(q), h[0].round(2))

q = (np.concatenate(Q) * 32767).round().astype('<i2'); h = (np.concatenate(H) / 4 * 32767).round().astype('<i2')
meta = {'bones': BONES, 'par': PAR, 'q': [0, q.size], 'h': [q.nbytes, h.size], 'clips': clips}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(f'{GAME}/assets/anim/anim.bin', 'wb').write(zlib.compress(b'SBX1' + struct.pack('<I', len(j)) + j + q.tobytes() + h.tobytes(), 9))
print(count, 'frames', os.path.getsize(f'{GAME}/assets/anim/anim.bin') // 1024, 'K')
