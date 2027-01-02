"""Builds anims.bin from Rocketbox (MIT) and Quaternius UAL 1+2 (CC0) motion and the hand-keyed moves in moves.py.
python build_anims.py SRC_DIR OUT_DIR [only ...]
Clips named m_x and f_x are per sex, plain names serve both, and g_x is the walking form of x."""
import os, sys, re
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3:]
os.environ['TS_SRC'] = SRC
import motion as MO, mocap, moves
from mocap import cap, loop, gait, phased, steady
from rig import TRACKS
from pack import Pack

clips = {}


def use(s):
    MO.SK = MO.Skel(mocap.REF[s][1]); MO.SK.sex = s


def add(name, fn, **meta):
    if ONLY and not any(o in name for o in ONLY): return
    c = fn(); c.meta.update(meta); clips[name] = (c, MO.SK.hip)


LOOPS = {  # name: (source, start, length, fps)
    'idle': ('idle_neutral_01', 0, 8, 10), 'idle2': ('idle_neutral_02', 0, 8, 10), 'nervous': ('idle_nervous_01', 2, 7, 10),
    'talk': ('gestic_talk_neutral_01', 1, 9, 12), 'talk2': ('gestic_talk_neutral_02', 3, 9, 12), 'talkAngry': ('gestic_talk_angry_01', 2, 8, 14),
    'talkSad': ('gestic_talk_sad_01', 2, 8, 10), 'talkNervous': ('gestic_talk_nervous_01', 2, 8, 12), 'listen': ('gestic_listen_neutral_01', 2, 8, 10),
    'sad': ('gestic_listen_sad_01', 2, 8, 10), 'sit': ('sit_chair_idle_neutral_01', 0, 8, 8), 'sitTable': ('sit_table_idle_neutral_01', 0, 8, 8),
    'sitThink': ('sit_table_gestic_thoughtful', 1, 8, 8), 'crouch': ('crouch_idle', 0, 6, 8), 'work': ('work_mid', 0, 6, 12), 'table': ('work_table', 0, 6, 12),
    'angry': ('idle_angry_01', 2, 7, 10), 'think': ('gestic_thoughtful_01', 2, 7, 10), 'look': ('idle_look_around_01', 0, None, 12),
}
OWN = {
    'm': {'proud': ('gestic_talk_self_assured_01', 2, 8, 12), 'dance': ('dancing_cool', 4, 6, 20), 'dance2': ('dancing_aggressive', 8, 6, 20), 'dance4': ('dancing_silly', 3, 6, 20)},
    'f': {'dance': ('dancing_cool', 6, 6, 20), 'dance2': ('dancing_cool', 14, 6, 20), 'dance4': ('dancing_silly', 14, 6, 20), 'cheer': ('cheer_01', 1.5, 4.5, 20), 'laugh': ('gestic_laugh_low', 1, 5, 12)},
}
GAITS = {'walk': 'walk_neutral_01', 'walkFast': 'walk_fast_01', 'walkSlow': 'walk_slow_01', 'run': 'run_neutral', 'jog': 'run_slow_01', 'limp': 'walk_bruised'}
PERSEX = ['swagger', 'g_stagger', 'sprint', 'g_carry', 'drink', 'sitDrink', 'smoke', 'sitSmoke', 'mourn', 'carry', 'hold']

for s in 'mf':
    use(s)
    for n, src in GAITS.items(): add(f'{s}_{n}', lambda: phased(gait(f'{s}_{src}')))
    for n, (src, t0, d, fps) in {**LOOPS, **OWN[s]}.items():
        fn = lambda: loop(f'{s}_{src}', t0, d, fps)
        if n.startswith('dance') or n == 'cheer': fn = (lambda f: lambda: steady(f()))(fn)
        add(f'{s}_{n}', fn, **({'seat': 1} if n.startswith('sit') else {'gaze': .5} if n.startswith(('dance', 'cheer', 'laugh')) else {}))
    for n in PERSEX:
        fn, meta = moves.MOVES[n]; add(f'{s}_{n}', fn, **meta)

use('m')
for n, (fn, meta) in moves.MOVES.items():
    if n not in PERSEX: add(n, fn, **meta)


def ual(name, src, fps=12, t0=0, d=None, **meta): add(name, lambda: loop(src, t0, d, fps), **meta)
ual('push', 'Push_Loop', 15, speed=.6)
ual('drive', 'Driving_Loop', 10, seat=1)
ual('kneel', 'Fixing_Kneeling', 12, 1.3, 2.7, gaze=.5)
ual('sitTalk', 'Sitting_Talking_Loop', 12, seat=1)
ual('arms', 'Idle_FoldArms_Loop', 10)
ual('rail', 'Idle_Rail_Loop', 10)
ual('air', 'Jump_Loop', 12)
ual('jig', 'Dance_Loop', 20)

if not ONLY:
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/trainspotting/js/core/cues.js')).read()
    for k in ('ANIMS', 'ONCE', 'GAITS'):
        for n in re.search(k + r' = L\(`([^`]*)`', src).group(1).split():
            hit = [c for c in (n, 'm_' + n, 'g_' + n, 'm_g_' + n) if c in clips]
            assert hit, f'no clip for {n}'
            c = clips[hit[-1] if k == 'GAITS' else hit[0]][0]
            assert c.loop == (k != 'ONCE'), f'{n}: wrong loop flag'
            if k == 'GAITS': assert c.speed > 0, f'{n}: no speed'

pk = Pack(tracks=TRACKS, clips={})
Q, Rt, off = [], [], 0
for n, (c, hip) in clips.items():
    q, r = c.quats(), c.root / hip
    assert np.isfinite(q).all() and np.abs(r).max() < 4, n
    pk.meta['clips'][n] = dict(s=off, n=len(q), fps=c.fps, loop=bool(c.loop), **({'speed': round(float(c.speed), 3)} if c.speed else {}), **c.meta)
    Q.append((np.round(q * 4095) * 8).astype(np.int16)); Rt.append((np.round(r * 2000) * 4).astype(np.int16)); off += len(q)
    print(f'{n:14s} {len(q):4d} {c.dur:5.2f}s root {r[0].round(2)} {r[-1].round(2)} {c.speed and round(c.speed, 2) or ""}')
pk.add('rot', np.concatenate(Q)); pk.add('root', np.concatenate(Rt))
pk.save(f'{OUT}/anims.bin')
