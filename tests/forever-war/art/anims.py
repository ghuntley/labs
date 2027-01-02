# Repacks the motion clips this game uses from the clip library already
# retargeted to the same 26-bone rig for games/inception (Rocketbox mocap,
# Quaternius Universal Animation Library, CMU mocap; see CREDITS.txt).
import os, json, struct, zlib
import numpy as np
from common import Pack, out, GAME
from rig import BONES, PAR

KEEP = ['walk', 'walkF', 'jog', 'jogF', 'run', 'runF', 'sprint', 'idle', 'idleF', 'idle2', 'idle3', 'talk', 'work', 'stun', 'sit',
        'guard', 'guard2', 'jab', 'cross', 'hook', 'kick', 'kick2', 'heavy', 'slash', 'slash2', 'throw', 'bash', 'shield', 'shieldBreak',
        'lungeWind', 'lunge', 'hit', 'hit2', 'knock', 'die', 'getup', 'jump', 'fall', 'land', 'leap', 'roll', 'dash', 'slide',
        'aim', 'aimUp', 'aimDn', 'shoot', 'gun', 'cast', 'castHold', 'raise', 'float', 'crouch', 'reach']

raw = zlib.decompress(open(os.path.join(GAME, '../inception/assets/anim.bin'), 'rb').read())
n = struct.unpack('<I', raw[4:8])[0]
meta = json.loads(raw[8:8 + n]); off = 8 + n
assert meta['bones'] == BONES and meta['par'] == PAR
get = lambda r: np.frombuffer(raw, np.int16, r[1], off + r[0])
Q = get(meta['q']).reshape(-1, len(BONES), 4); H = get(meta['h']).reshape(-1, 3)
qs, hs, clips, o = [], [], {}, 0
for k in KEEP:
    c = dict(meta['clips'][k]); a, m = c['o'], c['n']
    q, h = Q[a:a + m], H[a:a + m]
    if c['l'] and m > 40 and 'v' not in c:  # long idles survive at half rate
        idx = np.unique(np.append(np.arange(0, m, 2), m - 1)); q, h = q[idx], h[idx]
    c['o'], c['n'] = o, len(q); o += len(q); clips[k] = c
    qs.append(q); hs.append(h)
pk = Pack()
q = np.concatenate(qs).astype(np.int32)
q = (np.round(q / 8) * 8).clip(-32767, 32767).astype(np.int16)
pk.save(out('anim.bin'), {'bones': BONES, 'par': PAR, 'clips': clips, 'q': pk.add(q), 'h': pk.add(np.concatenate(hs))})
print(len(clips), 'clips', o, 'frames', os.path.getsize(out('anim.bin')))
