# Retargets Rocketbox motion capture (sampled by mocap.py) onto the shared rig and adds a few
# locomotion and action clips from the library Three Levels Down built (games/inception/assets/anim.bin).
#   python3 tests/feed/art/anim.py <cache dir>
import sys, os, zlib, struct, json
import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import BONES, PAR, NB, B, tpose, src_name
from pack import GAME

C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])

KEEP = ['walk', 'walkF', 'jog', 'jogF', 'run', 'runF', 'idle', 'idleF', 'idle2', 'sit', 'guard', 'guard2', 'slash', 'slash2',
        'bash', 'hit', 'hit2', 'knock', 'die', 'getup', 'jump', 'fall', 'land', 'roll', 'dash', 'cast', 'castHold', 'raise', 'crouch',
        'reach', 'throw', 'stun', 'work', 'float']
NEW = {
    'say': 'm_gestic_talk_neutral_03', 'sayCalm': 'm_gestic_talk_relaxed_01', 'sayAngry': 'm_gestic_talk_angry_01', 'saySad': 'm_gestic_talk_sad_01',
    'sayExcited': 'm_gestic_talk_excited_01', 'sayNervous': 'm_gestic_talk_nervous_01', 'sayProud': 'm_gestic_talk_cool',
    'laugh': 'm_gestic_laugh_low', 'shrug': 'm_gestic_shrug_01', 'think': 'm_gestic_thoughtful_01', 'nod': 'm_gestic_listen_accept_01',
    'deny': 'm_gestic_listen_deny_01', 'mourn': 'm_gestic_listen_sad_01', 'listen': 'm_gestic_listen_neutral_01',
    'stand': 'm_idle_neutral_02', 'stand2': 'm_idle_neutral_05', 'look': 'm_idle_look_around_01', 'seethe': 'm_idle_angry_01', 'fret': 'm_idle_nervous_01',
    'seated': 'm_sit_chair_idle_neutral_01', 'lounge': 'm_sit_chair_idle_relaxed_01', 'ponder': 'm_sit_chair_gestic_thoughtful',
    'seatSay': 'm_sit_chair_gestic_shrug_01', 'seatFret': 'm_sit_chair_idle_nervous_01',
    'table': 'm_sit_table_idle_neutral_01', 'tableSay': 'm_sit_table_gestic_shrug_01',
    'trudge': 'm_walk_slow_01', 'limp': 'm_walk_bruised', 'stagger': 'm_walk_drunk', 'sway': 'm_idle_drunk_01', 'sayDaze': 'm_drunk_gestic_01',
    'toil': 'm_work_mid', 'rap': 'm_knock_door', 'clap': 'm_claphands_01', 'dance': 'm_dancing_neutral', 'dance2': 'm_dancing_cool',
    'dance3': 'm_dancing_silly', 'dance4': 'm_dancing_aggressive', 'wave': 'm_wave_01', 'hunker': 'm_crouch_idle', 'cheer': 'm_cheer_01',
    'present': 'm_gestic_presentation_left_01', 'groove': 'm_headphones_idle', 'wait': 'm_idle_waiting_01',
    'sayF': 'f_gestic_talk_neutral_03', 'sayCalmF': 'f_gestic_talk_relaxed_01', 'sayAngryF': 'f_gestic_talk_angry_02', 'saySadF': 'f_gestic_talk_sad_01',
    'sayExcitedF': 'f_gestic_talk_excited_01', 'sayNervousF': 'f_gestic_talk_nervous_01', 'sayProudF': 'f_gestic_talk_cool',
    'seatedF': 'f_sit_chair_idle_neutral_01', 'loungeF': 'f_sit_chair_idle_relaxed_01', 'seatSayF': 'f_sit_chair_gestic_thoughtful',
    'tableF': 'f_sit_table_idle_neutral_01', 'tableSayF': 'f_sit_table_gestic_thoughtful', 'standF': 'f_idle_neutral_01', 'stand2F': 'f_idle_neutral_04',
    'fretF': 'f_idle_nervous_01', 'danceF': 'f_dancing_neutral', 'dance2F': 'f_dancing_cool', 'dance3F': 'f_dancing_silly', 'cheerF': 'f_cheer_01',
    'clapF': 'f_claphands_01', 'waveF': 'f_wave_01', 'swayF': 'f_idle_drunk_01', 'hunkerF': 'f_crouch_idle',
}

# Talks that open with a long pause or build slowly.
LIVELY = {'say', 'sayF', 'sayAngryF'}

cache = sys.argv[1]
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
    if name in LIVELY and len(P) > 90:
        # keep the stretch where the hands say the most and the speaker stays on their mark
        hands = (P[:, [9, 15]] - P[:, [5]]) / p0[1]
        sp = np.r_[0, np.linalg.norm(np.diff(hands, axis=0), axis=2).sum(1)]
        face = W[:, 5] @ np.array([0, 0, 1.])
        def score(i):
            w = slice(i, i + 90)
            bowed = np.maximum(0, -face[w, 1] - 0.25).mean()
            return sp[w].mean() - 0.08 * np.ptp(P[w, 0][:, [0, 2]], axis=0).max() / p0[1] - 0.1 * (1 - np.linalg.norm(face[w].mean(0))) - 0.5 * bowed
        i = max(range(0, len(P) - 89, 2), key=score)
        W, P = W[i:i + 90], P[i:i + 90]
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
        if m < 50 and name in ('shrug', 'nod', 'deny', 'wave', 'waveF'): meta['l'] = 0
        elif m < 50: q, h = np.concatenate([q, q[-2::-1]]), np.concatenate([h, h[-2::-1]])  # there and back
        else: q, h = loop(q[:m], h[:m], 10)
    add(name, q, h, d=round((len(q) - 1) / fps, 4), **meta)
    print(name, len(q), h[0].round(2), meta)

q = (np.concatenate(Q) * 32767).round().astype('<i2'); h = (np.concatenate(H) / 4 * 32767).round().astype('<i2')
meta = {'bones': BONES, 'par': PAR, 'q': [0, q.size], 'h': [q.nbytes, h.size], 'clips': clips}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(f'{GAME}/assets/anim.bin', 'wb').write(zlib.compress(b'FED1' + struct.pack('<I', len(j)) + j + q.tobytes() + h.tobytes(), 9))
print(count, 'frames', os.path.getsize(f'{GAME}/assets/anim.bin') // 1024, 'K')
