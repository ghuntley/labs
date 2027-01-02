"""The motion library: which captured take becomes which clip.

Sources: `m_*` and `f_*` are Microsoft Rocketbox takes, `cNN_NN` are CMU trials.
Clips whose name ends in `_f` are the female take of the same motion.
Options: len (seconds kept), t (start, end in seconds), kind (stand, sit, low, loco, once, air),
live (keep the liveliest stretch), calm (how far the head is drawn back to the front),
move (share of travel kept), damp (share of motion kept), fps, pack.
"""
CLIPS = {}


def add(name, src, **k): CLIPS[name] = dict(src=src, **k)


def pair(name, m, f=None, **k):
    add(name, 'm_' + m, **k); add(name + '_f', 'f_' + (f or m), **k)


T = dict(kind='stand', live=1, len=9, calm=.6)
I = dict(kind='stand', len=10, calm=.5)
O = dict(kind='once', calm=.3)
S = dict(kind='sit', len=9, calm=.5)
L = dict(kind='loco')

# ---- standing
pair('idle', 'idle_neutral_01', **I)
pair('idle2', 'idle_neutral_03', 'idle_neutral_02', **I)
pair('idle3', 'idle_breathe_01', **I)
pair('idle4', 'idle_neutral_06', 'idle_neutral_04', **I)
pair('wait', 'idle_waiting_01', **I)
pair('fret', 'idle_nervous_01', **I)
pair('bristle', 'idle_angry_01', **I)
pair('gaze', 'idle_look_around_01', kind='stand', len=10, calm=0, pack='more')
add('idle5', 'm_idle_neutral_08', **I)
add('loose', 'm_gestic_listen_relaxed_01', **I)
add('weary', 'm_gestic_listen_sad_01', kind='stand', len=8, calm=.3, stoop=10)
add('slump', 'm_gestic_listen_sad_01', kind='stand', len=8, calm=0, stoop=18)
# small business between lines
pair('fid_face', 'idle_touch_face_01', 'idle_touch_hair_01', **O, len=5, pack='more')
pair('fid_head', 'idle_scratch_head_01', **O, len=5, pack='more')
pair('fid_neck', 'idle_roll_head_01', **O, len=5, pack='more')
pair('fid_dust', 'idle_dust_01', **O, len=4, pack='more')

# ---- talking
pair('talk', 'gestic_talk_neutral_01', **T)
pair('talk2', 'gestic_talk_neutral_02', **T)
pair('talk3', 'gestic_talk_neutral_03', **T)
pair('talk_calm', 'gestic_talk_relaxed_01', **T)
pair('talk_calm2', 'gestic_talk_relaxed_02', **T)
pair('talk_cool', 'gestic_talk_cool', **T, damp=.85)
pair('talk_angry', 'gestic_talk_angry_01', **{**T, 'len': 7}, damp=.6)
pair('talk_angry2', 'gestic_talk_angry_02', 'gestic_talk_femalestressed_01', **{**T, 'len': 7}, damp=.7)
pair('talk_sad', 'gestic_talk_sad_01', **{**T, 'calm': .35})
pair('talk_excited', 'gestic_talk_excited_01', **{**T, 'len': 7}, damp=.8)
pair('talk_excited2', 'gestic_talk_excited_02', **{**T, 'len': 7, 'calm': .8}, damp=.7)
pair('talk_nervous', 'gestic_talk_nervous_01', **T)
pair('talk_sure', 'gestic_talk_self_assured_01', 'gestic_talk_self-assured_01', **T, damp=.8)
pair('talk_sure2', 'gestic_talk_self_assured_02', 'gestic_talk_self-assured_02', **T, damp=.8)
pair('present', 'gestic_presentation_right_01', **{**T, 'len': 7})
add('talk4', 'm_gestic_talk_neutral_04', **T, damp=.8)

# ---- listening
pair('listen', 'gestic_listen_neutral_01', **I)
pair('listen2', 'gestic_listen_neutral_02', **I)
pair('listen_calm', 'gestic_listen_relaxed_01', **I)
pair('listen_angry', 'gestic_listen_angry_01', **I)
pair('listen_sad', 'gestic_listen_sad_01', **{**I, 'calm': .3})
pair('listen_nervous', 'gestic_listen_nervous_01', **I)
pair('listen_excited', 'gestic_listen_excited_01', **I)
pair('think', 'gestic_thoughtful_01', **{**I, 'calm': .3})

# ---- gestures
pair('nod', 'gestic_listen_accept_01', **O, len=3.2, live=1)
pair('nod2', 'gestic_listen_accept_03', **O, len=3.2, live=1)
pair('shake', 'gestic_listen_deny_01', **O, len=3.2, live=1)
pair('shake2', 'gestic_listen_deny_03', **O, len=3.2, live=1)
pair('shrug', 'gestic_shrug_01', **O, len=3.5, live=1)
pair('shrug2', 'gestic_shrug_02', **O, len=3.5, live=1)
pair('laugh', 'gestic_laugh_low', **O, len=4, live=1)
pair('laugh2', 'gestic_laugh_loud', **O, len=4, live=1)
pair('wave', 'wave_01', **O, len=3.5, live=1, pack='more')

# ---- seated
pair('sit', 'sit_chair_idle_neutral_01', **S)
pair('sit2', 'sit_chair_idle_relaxed_01', **S)
pair('sit3', 'sit_chair_breathe_01', **S)
pair('sit_nervous', 'sit_chair_idle_nervous_01', 'sit_chair_idle_waiting_02', **{**S, 'calm': .8})
pair('sit_think', 'sit_chair_gestic_thoughtful', **{**S, 'calm': .3})
pair('sit_wait', 'sit_chair_idle_waiting_01', **S)
pair('sit_shrug', 'sit_chair_gestic_shrug_01', kind='sitonce', len=3.5, live=1, calm=.3)
pair('sit_table', 'sit_table_idle_neutral_01', **S)
pair('sit_table2', 'sit_table_idle_relaxed_01', **S)
pair('sit_table3', 'sit_table_gestic_thoughtful', **{**S, 'calm': .3})
pair('sit_gaze', 'sit_chair_idle_look_around', **{**S, 'calm': 0}, pack='more')

# ---- doing
pair('work', 'work_mid', kind='stand', len=7, calm=0)
pair('bench', 'work_table', kind='stand', len=7, calm=0)
pair('crouch', 'crouch_idle', kind='low', len=8, calm=.3)
pair('crouch_talk', 'crouch_gestic', kind='low', len=7, calm=.4, live=1)
pair('cheer', 'cheer_01', kind='stand', len=6, calm=0, live=1, fps=20)
pair('cheer2', 'cheer_03', 'cheer_02', kind='stand', len=6, calm=0, live=1, fps=20)
pair('clap', 'claphands_01', kind='stand', len=5, calm=.3, fps=20)
pair('dance', 'dancing_neutral', kind='stand', len=6, calm=0, fps=20, pack='more')
pair('phone', 'cell_phone_talk_01', kind='stand', len=7, calm=.3, pack='more')
pair('texting', 'cell_phone_textmessage', kind='stand', len=7, calm=0, pack='more')
pair('hold', 'drink_idle', kind='stand', len=7, calm=.4, pack='more')
pair('drink', 'drink_drinking', **O, len=5, live=1, pack='more')
pair('read', 'documents_idle', kind='stand', len=7, calm=0, pack='more')
pair('notes', 'documents_note', kind='stand', len=7, calm=0, pack='more')
add('pickup', 'c26_09', kind='once', calm=0, fps=20, t=(.9, 3.5))
add('inspect', 'c77_08', kind='low', len=2.4, calm=0, t=(1.4, 3.8), pack='more')
add('kneel', 'c23_03', kind='low', len=3, calm=.3, t=(1.5, 4.3))
add('cold', 'c79_68', kind='stand', len=5, calm=0, t=(.8, 6), pack='more')
add('getup', 'c140_08', kind='once', calm=0, fps=20, t=(.6, 5.4), pack='more')
add('lie', 'c140_08', kind='lie', calm=0, t=(0, .6))

# ---- moving
pair('walk', 'walk_neutral_01', **L)
pair('walk2', 'walk_neutral_02', **L)
pair('walk_slow', 'walk_slow_01', **L)
pair('walk_fast', 'walk_fast_01', **L)
pair('walk_cool', 'walk_cool_01', 'walk_self-assured', **L)
pair('walk_stroll', 'walk_stroll_01', **L)
pair('jog', 'run_slow_01', **L)
pair('run', 'run_neutral', **L)
pair('sprint', 'run_fast_01', **L)
add('walk_sad', 'c82_10', **L)
add('sneak', 'c136_09', **L, t=(1, 9))
add('limp', 'm_walk_bruised', **L, pack='more')
add('limp_f', 'f_walk_injured', **L, pack='more')

# Needed only to calibrate the Rocketbox skeleton.
CAL = [f'{s}_{n}' for s in 'mf' for n in ('run_neutral', 'walk_neutral', 'gestic_talk_neutral_01', 'sit_chair_idle_neutral_01')]


def sources(): return sorted({c['src'] for c in CLIPS.values()} | set(CAL))
