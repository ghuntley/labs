# Retargets Rocketbox motion capture (sampled by mocap.py) onto the shared rig and adds a few
# locomotion and action clips from the library Three Levels Down built (games/inception/assets/anim.bin).
#   python3 tests/left-hand-of-darkness/art/anim.py <cache dir>
import sys, os, zlib, struct, json
import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import BONES, PAR, NB, B, tpose, src_name
from pack import GAME

cache = sys.argv[1]
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])

KEEP = ['walk', 'walkF', 'jog', 'jogF', 'run', 'runF', 'idle', 'idleF', 'idle2', 'talk', 'sit', 'guard', 'guard2', 'slash', 'slash2',
        'bash', 'shield', 'lunge', 'hit', 'hit2', 'knock', 'die', 'getup', 'jump', 'fall', 'land', 'roll', 'dash', 'slide', 'aim', 'shoot', 'gun',
        'cast', 'castHold', 'raise', 'crouch', 'reach', 'throw', 'stun', 'work', 'heavy', 'float']
NEW = {
    'say': 'm_gestic_talk_neutral_01', 'sayCalm': 'm_gestic_talk_relaxed_01', 'sayAngry': 'm_gestic_talk_angry_01', 'saySad': 'm_gestic_talk_sad_01',
    'sayExcited': 'm_gestic_talk_excited_01', 'sayNervous': 'm_gestic_talk_nervous_01', 'sayProud': 'm_gestic_talk_self_assured_01',
    'laugh': 'm_gestic_laugh_low', 'shrug': 'm_gestic_shrug_01', 'think': 'm_gestic_thoughtful_01', 'nod': 'm_gestic_listen_accept_01',
    'deny': 'm_gestic_listen_deny_01', 'mourn': 'm_gestic_listen_sad_01', 'listen': 'm_gestic_listen_neutral_01',
    'stand': 'm_idle_neutral_02', 'look': 'm_idle_look_around_01', 'seethe': 'm_idle_angry_01', 'fret': 'm_idle_nervous_01',
    'seated': 'm_sit_chair_idle_neutral_01', 'lounge': 'm_sit_chair_idle_relaxed_01', 'ponder': 'm_sit_chair_gestic_thoughtful',
    'table': 'm_sit_table_idle_neutral_01', 'tableSay': 'm_sit_table_gestic_shrug_01',
    'trudge': 'm_walk_slow_01', 'limp': 'm_walk_bruised', 'toil': 'm_work_mid', 'bench': 'm_work_table', 'rap': 'm_knock_door',
    'clap': 'm_claphands_01', 'dance': 'm_dancing_neutral', 'drink': 'm_drink_drinking', 'write': 'm_documents_note', 'wave': 'm_wave_01',
    'hunker': 'm_crouch_idle', 'cough': 'm_idle_cough_01', 'sayF': 'f_gestic_talk_neutral_01', 'sayCalmF': 'f_gestic_talk_relaxed_01',
    'seatedF': 'f_sit_chair_idle_neutral_01', 'standF': 'f_idle_neutral_01', 'cheer': 'm_cheer_01', 'push': 'm_trolley_idle',
}

b = zlib.decompress(open(os.path.join(GAME, '../inception/assets/anim.bin'), 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
old = json.loads(b[8:8 + n]); d = b[8 + n:]
OQ = np.frombuffer(d[old['q'][0]:old['q'][0] + old['q'][1] * 2], '<i2').reshape(-1, NB, 4) / 32767.
OH = np.frombuffer(d[old['h'][0]:old['h'][0] + old['h'][1] * 2], '<i2').reshape(-1, 3) / 32767. * 4

Q, H, clips = [], [], {}
count = 0


def add(name, q, hp, **meta):
    global count
    q = q.copy()
    for i in range(1, len(q)):
        flip = (q[i] * q[i - 1]).sum(-1) < 0; q[i][flip] *= -1
    clips[name] = {'o': count, 'n': len(q), **meta}; count += len(q)
    Q.append(q); H.append(hp)


for k in KEEP:
    c = dict(old['clips'][k]); o, m = c.pop('o'), c.pop('n')
    add(k, OQ[o:o + m], OH[o:o + m], **c)


def split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T


extra = ['Bip01 L Finger1', 'Bip01 L Finger4', 'Bip01 L Finger22', 'Bip01 R Finger1', 'Bip01 R Finger4', 'Bip01 R Finger22']
bind = {}
for g in 'mf':
    R, P = split(np.load(f'{cache}/mocap/bind_{g}.npz')['M'])
    names = [src_name(x) for x in BONES] + extra
    T, _ = tpose(P[:NB], lambda s: P[names.index(s)])
    bind[g] = (R[:NB], np.array(T), P[0])


def loop(q, h, k):
    """Fold the tail into the head so the clip repeats cleanly."""
    n = len(q) - k
    q2, h2 = q[:n].copy(), h[:n].copy()
    for i in range(k):
        w = i / k
        for j in range(NB):
            q2[i, j] = Slerp([0, 1], Rot.from_quat([q[n + i, j], q[i, j]]))(w).as_quat()
        h2[i] = h[n + i] * (1 - w) + h[i] * w
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])


for name, src in NEW.items():
    z = np.load(f'{cache}/mocap/{src}.npz'); fps = float(z['fps'])
    Rb, T, p0 = bind[src[0]]
    R, P = split(z['M'].astype(float))
    W = R @ np.einsum('bji->bij', Rb) @ np.einsum('bji->bij', T)  # D @ T^T
    h = P[:, 0] / p0[1]
    meta = {'l': 1}
    if 'walk' in src:
        dist = np.linalg.norm(h[-1, [0, 2]] - h[0, [0, 2]])
        dur = (len(h) - 1) / fps
        t = np.linspace(0, 1, len(h))[:, None]
        h[:, [0, 2]] -= h[0, [0, 2]] + t * (h[-1, [0, 2]] - h[0, [0, 2]])
        meta['v'] = round(float(dist / dur), 3)
    else:
        h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
        # face forward
        f = (W[:, 0] @ np.array([0, 0, 1.])).mean(0)
        yaw = Rot.from_euler('y', -np.arctan2(f[0], f[2])).as_matrix()
        W = yaw @ W; h = h @ yaw.T
    L = W.copy()
    for j in range(1, NB): L[:, j] = np.einsum('fji,fjk->fik', W[:, PAR[j]], W[:, j])
    q = Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NB, 4)
    if 'walk' not in src:
        m = min(len(q), 90)
        if m < 50: meta['l'] = 0
        else: q, h = loop(q[:m], h[:m], 10)
    add(name, q, h, d=round((len(q) - 1) / fps, 4), **meta)
    print(name, len(q), h[0].round(2), meta)

q = (np.concatenate(Q) * 32767).round().astype('<i2'); h = (np.concatenate(H) / 4 * 32767).round().astype('<i2')
meta = {'bones': BONES, 'par': PAR, 'q': [0, q.size], 'h': [q.nbytes, h.size], 'clips': clips}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(f'{GAME}/assets/anim.bin', 'wb').write(zlib.compress(b'LHD1' + struct.pack('<I', len(j)) + j + q.tobytes() + h.tobytes(), 9))
print(count, 'frames', os.path.getsize(f'{GAME}/assets/anim.bin') // 1024, 'K')
