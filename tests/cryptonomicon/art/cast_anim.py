# Conversational motion capture for the cast, retargeted from the Microsoft Rocketbox library
# onto the shared 26-bone rig. Writes assets/ext/cast/act.bin, read by js/gfx/cast/acting.js.
#   python3 tests/cryptonomicon/art/cast_anim.py <work dir of cast_fetch.py>
import os, sys, json, subprocess, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from pack import Pack, load
from cast_fetch import REV, get

ASSETS = os.path.join(HERE, '../../../games/cryptonomicon/assets')
old, _ = load(f'{ASSETS}/anim.bin'); BONES, PAR = old['bones'], old['par']; NB = len(BONES); B = {b: i for i, b in enumerate(BONES)}

# clip: (source without the m_/f_ prefix, longest seconds kept)
BOTH = {
  'say': ('gestic_talk_neutral_01', 10), 'say2': ('gestic_talk_neutral_02', 10), 'say3': ('gestic_talk_neutral_03', 10), 'say4': ('gestic_talk_neutral_04', 10),
  'sayCalm': ('gestic_talk_relaxed_01', 10), 'sayCalm2': ('gestic_talk_relaxed_02', 10),
  'sayAngry': ('gestic_talk_angry_01', 10), 'sayAngry2': ('gestic_talk_angry_02', 10),
  'sayExcited': ('gestic_talk_excited_01', 10), 'sayExcited2': ('gestic_talk_excited_02', 10),
  'sayNervous': ('gestic_talk_nervous_01', 10), 'saySad': ('gestic_talk_sad_01', 10), 'sayCool': ('gestic_talk_cool', 10),
  'show': ('gestic_presentation_left_01', 8), 'show2': ('gestic_presentation_right_01', 8),
  'laugh': ('gestic_laugh_low', 5), 'laugh2': ('gestic_laugh_loud', 5), 'shrug': ('gestic_shrug_01', 5), 'think': ('gestic_thoughtful_01', 8),
  'hear': ('gestic_listen_neutral_01', 8), 'hear2': ('gestic_listen_neutral_02', 8), 'hear3': ('gestic_listen_neutral_03', 8),
  'hearCalm': ('gestic_listen_relaxed_01', 8), 'hearAngry': ('gestic_listen_angry_01', 8), 'hearExcited': ('gestic_listen_excited_01', 8),
  'hearNervous': ('gestic_listen_nervous_01', 8), 'hearSad': ('gestic_listen_sad_01', 8),
  'nod': ('gestic_listen_accept_01', 5), 'nod2': ('gestic_listen_accept_03', 5), 'deny': ('gestic_listen_deny_01', 5), 'deny2': ('gestic_listen_deny_03', 5),
  'stand': ('idle_neutral_01', 8), 'stand2': ('idle_neutral_03', 8), 'stand3': ('idle_neutral_05', 8), 'stand4': ('idle_neutral_07', 8),
  'wait': ('idle_waiting_01', 8), 'look': ('idle_look_around_01', 8), 'look2': ('idle_look_around_02', 8),
  'seethe': ('idle_angry_01', 8), 'fret': ('idle_nervous_01', 8), 'scratch': ('idle_scratch_head_01', 5), 'chin': ('idle_touch_face_01', 5),
  'seat': ('sit_chair_idle_neutral_01', 8), 'seat2': ('sit_chair_idle_neutral_02', 8), 'lounge': ('sit_chair_idle_relaxed_01', 8),
  'seatWait': ('sit_chair_idle_waiting_01', 8), 'seatSay': ('sit_chair_gestic_shrug_01', 6), 'seatSay2': ('sit_chair_gestic_shrug_02', 6), 'seatThink': ('sit_chair_gestic_thoughtful', 6),
  'table': ('sit_table_idle_neutral_01', 8), 'table2': ('sit_table_idle_neutral_02', 8), 'tableCalm': ('sit_table_idle_relaxed_01', 8),
  'tableSay': ('sit_table_gestic_shrug_01', 6), 'tableSay2': ('sit_table_gestic_shrug_02', 6), 'tableThink': ('sit_table_gestic_thoughtful', 6),
  'squat': ('crouch_idle', 6), 'squatSay': ('crouch_gestic', 6),
  'toil': ('work_mid', 6), 'bench': ('work_table', 6), 'check': ('documents_check', 6), 'note': ('documents_note', 6),
  'drink': ('drink_drinking', 6), 'glass': ('drink_idle', 6), 'dance': ('dancing_neutral', 6), 'clap': ('claphands_01', 4),
  'stroll': ('walk_stroll_01', 4), 'amble': ('walk_slow_01', 4), 'stride': ('walk_neutral_01', 4), 'brisk': ('walk_fast_01', 4),
}
ONLY = {
  'sayProud': 'm_gestic_talk_self_assured_01', 'sayProud2': 'm_gestic_talk_self_assured_02',
  'sayProudF': 'f_gestic_talk_self-assured_01', 'sayProud2F': 'f_gestic_talk_self-assured_02',
  'seatFret': 'm_sit_chair_idle_nervous_01', 'tableFret': 'm_sit_table_idle_nervous_01',
  'weary': 'm_walk_bruised',
}
CLIPS = {}
for k, (s, n) in BOTH.items(): CLIPS[k] = ('m_' + s, n); CLIPS[k + 'F'] = ('f_' + s, n)
for k, s in ONLY.items(): CLIPS[k] = (s, 10 if k.startswith('say') else 6)

ONCE = ('laugh', 'shrug', 'nod', 'deny', 'look', 'scratch', 'chin', 'seatSay', 'tableSay', 'drink', 'clap')

def fetch(work):
    os.makedirs(f'{work}/anim', exist_ok=True)
    paths = {p.split('/')[-1].split('.')[0]: p for p in (e['path'] for e in json.load(open(f'{work}/rb.json'))['tree']) if p.startswith('Assets/Animations/') and p.endswith('.fbx')}
    def one(s):
        out = f'{work}/anim/{s}.fbx'
        if not os.path.exists(out): open(out, 'wb').write(get(f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/' + urllib.parse.quote(paths[s])))
    with ThreadPoolExecutor(12) as ex: list(ex.map(one, [s for s, _ in CLIPS.values()]))
    n = 4
    ps = [subprocess.Popen(['blender', '-b', '--python', f'{HERE}/cast_mocap.py', '--', work, str(i), str(n)], stdout=subprocess.DEVNULL) for i in range(n)]
    for p in ps: p.wait()

C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
def split(M):
    M = M.astype(float); R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T

def nlerp(a, b, w):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); q = a + (b - a) * w
    return q / np.linalg.norm(q, axis=-1, keepdims=True)

def loop(q, h, k):
    """Fold the tail into the head so the clip repeats cleanly."""
    n = len(q) - k; q2, h2 = q[:n].copy(), h[:n].copy()
    w = np.linspace(0, 1, k, endpoint=False); w = w * w * (3 - 2 * w)
    q2[:k] = nlerp(q[n:], q[:k], w[:, None, None]); h2[:k] = h[n:] * (1 - w[:, None]) + h[:k] * w[:, None]
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])

def best_span(q, n, k, e=None):
    """The stretch of n frames whose ends match best, favouring lively ones when e is given."""
    if len(q) <= n: return 0
    best, at = 1e9, 0
    for i in range(0, len(q) - n + 1, 3):
        d = (1 - np.abs((q[i] * q[i + n - k]).sum(-1))).sum() + i * 0.0005
        if e is not None: d -= e[i:i + n].mean() * 4
        if d < best: best, at = d, i
    return at

def main(work):
    fetch(work)
    bind = {g: split(np.load(f'{work}/mocap/bind_{g}.npz')['M']) for g in 'mf'}
    Q, H, clips, count = [], [], {}, 0
    for name, (src, most) in CLIPS.items():
        z = np.load(f'{work}/mocap/{src}.npz'); fps = float(z['fps'])
        Rb, Pb = bind[src[0]]
        R, P = split(z['M'])
        W = R @ np.einsum('bji->bij', Rb)
        h = P[:, 0] / Pb[0, 1]
        meta = {'l': 1}
        walk = '_walk_' in src
        if walk:
            d = h[-1, [0, 2]] - h[0, [0, 2]]; dur = (len(h) - 1) / fps
            t = np.linspace(0, 1, len(h))[:, None]
            h[:, [0, 2]] -= h[0, [0, 2]] + t * d
            yaw = Rot.from_euler('y', -np.arctan2(d[0], d[1])).as_matrix()
            meta['v'] = round(float(np.linalg.norm(d) / dur), 3)
        else:
            h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
            # face forward, judged from the chest so a turned pelvis keeps its character
            f = (W[:, B['chest2']] @ np.array([0, 0, 1.])).mean(0) + (W[:, 0] @ np.array([0, 0, 1.])).mean(0)
            yaw = Rot.from_euler('y', -np.arctan2(f[0], f[2])).as_matrix()
        W = yaw @ W; h = h @ yaw.T
        L = W.copy()
        for j in range(1, NB): L[:, j] = np.einsum('fji,fjk->fik', W[:, PAR[j]], W[:, j])
        q = Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NB, 4)
        # where the hands are, relative to the hips
        hands = (P[:, [B['handL'], B['handR']]] - P[:, :1]) @ yaw.T
        sp = np.linalg.norm(np.diff(hands, axis=0, append=hands[-1:]), axis=-1).sum(-1) * fps
        # hands at chest height read best; only heated lines want them above the shoulders
        hy = hands[..., 1].max(-1); hot = name.startswith(('sayAngry', 'sayExcited'))
        energy = np.minimum(sp, 2) * .5 + np.maximum(np.minimum(hy, .6 if hot else .3) + hands[..., 2].max(-1) * .7, -.2) * 2.5 - (0 if hot else np.maximum(hy - .4, 0) * 5)
        if walk:
            # start each stride with the left foot furthest forward, so gaits blend in step
            fz = ((P[:, B['ftL']] - P[:, 0]) @ yaw.T)[:-1, 2]; i = int(np.argmax(fz))
            q = np.concatenate([q[i:-1], q[:i + 1]]); h = np.concatenate([h[i:-1], h[:i + 1]])
        else:
            k = int(fps * 0.8); n = min(len(q), int(most * fps) + k)
            if len(q) < fps * 6.5 and name.startswith(ONCE): meta['l'] = 0
            elif name.startswith(ONCE):
                # the liveliest stretch of a long take, played once
                n = min(len(q), int(most * fps)); e = uniform_filter1d(hands[..., 1].max(-1) + np.linalg.norm(np.diff(hands, axis=0, append=hands[-1:]), axis=-1).sum(-1) * fps, n)
                i = int(np.clip(np.argmax(e) - n // 2, 0, len(q) - n)); q, h, hands = q[i:i + n], h[i:i + n], hands[i:i + n]; meta['l'] = 0
            else:
                i = best_span(q, n, k, energy if name.startswith(('say', 'show')) else None); q, h, hands, energy = q[i:i + n], h[i:i + n], hands[i:i + n], energy[i:i + n]
                q, h = loop(q, h, k); hands = hands[:len(q)]; energy = energy[:len(q)]
                h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
        if name.startswith(('say', 'show', 'squatSay')):
            # moments a line can start from: just before the hands get going
            e = np.roll(uniform_filter1d(energy, int(fps * 1.6), mode='wrap'), -int(fps * 1.3)); at = []
            for i in np.argsort(-e):
                if all(min(abs(i - j), len(q) - abs(i - j)) > fps * 2.2 for j in at): at.append(int(i))
                if len(at) == 3: break
            meta['at'] = [round(i / fps, 2) for i in at]
        if src[2:].startswith(('sit', 'crouch')): meta['seat'] = round(float(h[:, 1].mean()), 3)
        for i in range(1, len(q)):
            flip = (q[i] * q[i - 1]).sum(-1) < 0; q[i][flip] *= -1
        clips[name] = {'o': count, 'n': len(q), 'd': round((len(q) - 1) / fps, 4), **meta}; count += len(q)
        Q.append(q); H.append(h)
        print(f'{name:14} {src:34} {float(z["full"]):5.1f}s hip={h[0].round(2)} hand={hands.mean(0).round(2).tolist()} {meta}')
    pk = Pack(bones=BONES, par=PAR, clips=clips)
    # 12 bits are plenty for acting and pack far smaller
    pk.add('q', ((np.concatenate(Q) * 2047).round() * 16).astype('<i2')); pk.add('h', (np.concatenate(H) / 4 * 32767).round().astype('<i2'))
    os.makedirs(f'{ASSETS}/ext/cast', exist_ok=True); out = f'{ASSETS}/ext/cast/act.bin'; pk.save(out)
    print(count, 'frames', os.path.getsize(out) // 1024, 'K')

if __name__ == '__main__': main(sys.argv[1])
