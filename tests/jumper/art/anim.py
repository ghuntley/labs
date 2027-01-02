# Picks the clips Jumper uses from the motion library shared with The Left Hand of Darkness
# (Rocketbox motion capture, Quaternius CC0 and CMU capture, retargeted to the same 26-bone rig).
#   python3 tests/jumper/art/anim.py
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, GAME, load

KEEP = '''walk walkF jog jogF run runF idle idleF idle2 talk sit guard bash lunge hit hit2 knock die getup jump fall land roll dash aim gun
cast castHold raise crouch reach throw stun work heavy float say sayCalm sayAngry saySad sayExcited sayNervous sayProud laugh shrug think
nod deny mourn listen stand look seethe fret seated lounge ponder table tableSay trudge limp toil bench rap clap dance drink write wave
hunker cough sayF sayCalmF seatedF standF cheer push'''.split()

meta, d = load(os.path.join(GAME, '../left-hand-of-darkness/assets/anim.bin'))
nb = len(meta['bones'])
Q = np.frombuffer(d[meta['q'][0]:meta['q'][0] + meta['q'][1] * 2], '<i2').reshape(-1, nb, 4)
H = np.frombuffer(d[meta['h'][0]:meta['h'][0] + meta['h'][1] * 2], '<i2').reshape(-1, 3)
clips, qs, hs, o = {}, [], [], 0
for k in KEEP:
    c = dict(meta['clips'][k]); s, n = c['o'], c['n']
    qs.append(Q[s:s + n]); hs.append(H[s:s + n]); c['o'] = o; o += n; clips[k] = c
pk = Pack()
q = pk.add(np.concatenate(qs)); h = pk.add(np.concatenate(hs))
pk.save(f'{GAME}/assets/anim.bin', {**meta, 'clips': clips, 'q': [q[0], q[1] // 2], 'h': [h[0], h[1] // 2]})
print({k: {a: b for a, b in v.items() if a not in 'on'} for k, v in clips.items()})
