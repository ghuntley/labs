# Gathers the motion library: fighting and locomotion clips from Three Levels Down
# (games/inception/assets/anim.bin) and conversational motion capture retargeted for
# The Left Hand of Darkness (games/left-hand-of-darkness/assets/anim.bin).
#   python3 tests/red-rising/art/anim.py
import sys, os, zlib, struct, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import GAME


def read(g):
    b = zlib.decompress(open(os.path.join(GAME, f'../{g}/assets/anim.bin'), 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    m = json.loads(b[8:8 + n]); d = b[8 + n:]
    get = lambda k, w: np.frombuffer(d[m[k][0]:m[k][0] + m[k][1] * 2], '<i2').reshape(-1, w)
    return m, get('q', 26 * 4), get('h', 3)


FIGHT = 'walk walkF jog jogF run runF sprint stand guard guard2 jab cross hook kick kick2 kick3 heavy slash slash2 bash shield lunge hit hit2 knock die getup jump fall land roll dash cast raise float crouch reach stun throw'.split()
TALK = 'say sayCalm sayAngry saySad sayExcited sayNervous sayProud laugh shrug think nod deny mourn listen stand look seethe fret seated lounge table tableSay trudge limp toil bench clap dance drink seatedF standF sayF sayCalmF cheer hunker cough'.split()
Q, H, clips, count = [], [], {}, 0
for g, keep in (('inception', FIGHT), ('left-hand-of-darkness', TALK)):
    m, q, h = read(g)
    for k in keep:
        if k not in m['clips']: continue
        c = dict(m['clips'][k]); o, n = c.pop('o'), c.pop('n')
        clips[k] = {'o': count, 'n': n, **c}; count += n; Q.append(q[o:o + n]); H.append(h[o:o + n])
q, h = np.concatenate(Q), np.concatenate(H)
meta = {'bones': m['bones'], 'par': m['par'], 'q': [0, q.size], 'h': [q.nbytes, h.size], 'clips': clips}
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(f'{GAME}/assets/anim.bin', 'wb').write(zlib.compress(b'RR01' + struct.pack('<I', len(j)) + j + q.tobytes() + h.tobytes(), 9))
print(count, 'frames', os.path.getsize(f'{GAME}/assets/anim.bin') // 1024, 'K')
print({k: (v['d'], v.get('h'), v.get('v'), v.get('l')) for k, v in clips.items() if k in FIGHT})
