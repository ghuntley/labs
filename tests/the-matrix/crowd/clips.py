"""Which captured clips the crowd uses. Each entry: group, male source, female source, options.

Options: len (seconds kept), at (start second, or 'auto'), fps, pick ('busy' | 'calm' | 'groove' | 'high' | 'down'),
mod (a derived variation), tame (share of arm swing taken out), sip (shorten a long drink),
mirror (sexes whose take is mirrored), hold (arms posed as in HOLDS).
"""

GAITS = [
    # group, male, female
    ('walk', 'walk_neutral', 'walk_neutral'),
    ('walk', 'walk_neutral_02', 'walk_neutral_02'),
    ('walk', 'walk_cool_02', 'walk_neutral_01'),
    ('walk', 'walk_fast_01', 'walk_fast_01'),
    ('walk', 'walk_neutral_01', 'walk_self-assured'),
    ('hurry', 'walk_fast_02', 'walk_fast_02'),
    ('hurry', 'walk_fast_01', 'walk_fast_03'),
    ('stroll', 'walk_slow_01', 'walk_slow_01'),
    ('stroll', 'walk_slow_02', 'walk_stroll_01'),
    ('stroll', 'walk_stroll_01', 'walk_neutral_03'),
    ('run', 'run_neutral', 'run_neutral'),
    ('run', 'run_neutral_01', 'run_neutral_02'),
    ('run', 'run_slow_01', 'run_slow_01'),
    ('flee', 'run_fast_01', 'run_fast_01'),
    ('flee', 'run_fast_02', 'run_neutral_01'),
    ('stroll', 'walk_cool_01', 'walk_cool_01'),
    ('stroll', 'walk_stroll_02', 'walk_slow_02'),
    ('run', 'run_slow_02', 'run_slow_02'),
]

# Gaits between two captured ones, some turned into flight. (group, male pair, female pair, share of the second, mod)
_M, _F = ('run_neutral', 'run_fast_01'), ('run_neutral', 'run_fast_01')
_M2, _F2 = ('run_neutral_01', 'run_fast_02'), ('run_neutral_02', 'run_fast_01')
MIXED = [
    ('run', _M, _F, 0.4, None),
    ('flee', _M, _F, 0.35, 'glance'),
    ('flee', _M2, _F2, 0.4, 'duck'),
    ('flee', _M, _F2, 0.3, 'shield'),
    ('flee', _M2, _F, 0.45, 'flail'),
    ('flee', _M2, _F2, 0.5, None),
    ('flee', _M, _F, 0.3, 'hunch'),
    ('flee', _M2, _F, 0.4, 'guard'),
    ('flee', ('run_neutral', 'run_neutral_01'), ('run_neutral', 'run_neutral_02'), 0.5, 'glance'),
    ('hurry', ('walk_fast_01', 'walk_fast_02'), ('walk_fast_01', 'walk_fast_02'), 0.5, None),
]

# Ways of holding the arms while walking, laid over a gait at run time.
HOLDS = ['clutch', 'strap', 'straps', 'behind', 'crook', 'cradle']

TURNS = [('turn_l', 'turn_left_90'), ('turn_r', 'turn_right_90'), ('turn_l180', 'turn_left_180'), ('turn_r180', 'turn_right_180')]

IDLES = [
    ('idle', 'idle_neutral_01', 'idle_neutral_01', dict(len=6)),
    ('idle', 'idle_neutral_03', 'idle_neutral_03', dict(len=6)),
    ('idle', 'idle_neutral_07', 'idle_neutral_06', dict(len=6, pick='busy')),
    ('idle', 'idle_neutral_06', 'idle_neutral_08', dict(len=6, pick='busy')),
    ('idle', 'idle_waiting_01', 'idle_neutral_09', dict(len=6, pick='busy')),
    ('idle', 'idle_breathe_01', 'idle_waiting_01', dict(len=6, pick='busy')),
    ('idle', 'idle_touch_face_02', 'idle_touch_hair_01', dict(len=6, pick='busy')),
    ('idle', 'idle_scratch_head_01', 'idle_neutral_07', dict(len=6, pick='busy')),
    ('idle', 'idle_neutral_05', 'idle_neutral_05', dict(len=6, hold='behind')),
    ('idle', 'idle_neutral_04', 'idle_neutral_04', dict(len=6, hold='front')),
    ('look', 'idle_look_around_01', 'idle_look_around_01', {}),
    ('look', 'idle_look_around_02', 'idle_look_around_03', {}),
    ('think', 'gestic_thoughtful_01', 'gestic_thoughtful_01', dict(len=6)),
    ('nervous', 'idle_nervous_01', 'idle_nervous_01', dict(len=5, pick='busy')),
    ('nervous', 'gestic_talk_nervous_01', 'gestic_talk_nervous_01', dict(len=5, pick='busy')),
    ('nervous', 'idle_nervous_02', 'idle_nervous_02', dict(len=5, pick='busy')),
    ('nervous', 'idle_nervous_03', 'idle_nervous_03', dict(len=5, pick='busy')),

    ('talk', 'gestic_talk_neutral_01', 'gestic_talk_neutral_01', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_neutral_02', 'gestic_talk_neutral_02', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_relaxed_01', 'gestic_talk_relaxed_01', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_relaxed_02', 'gestic_talk_relaxed_02', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_neutral_03', 'gestic_talk_neutral_03', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_cool', 'gestic_talk_cool', dict(len=6, pick='busy')),
    ('talk', 'gestic_talk_excited_01', 'gestic_talk_excited_01', dict(len=6, pick='busy')),
    ('listen', 'gestic_listen_neutral_01', 'gestic_listen_neutral_01', dict(len=5, pick='busy')),
    ('listen', 'gestic_listen_relaxed_01', 'gestic_listen_neutral_02', dict(len=5, pick='busy')),
    ('listen', 'gestic_listen_accept_01', 'gestic_listen_accept_01', {}),
    ('listen', 'gestic_listen_neutral_03', 'gestic_listen_neutral_03', dict(len=5, pick='busy')),
    ('listen', 'gestic_listen_excited_01', 'gestic_listen_excited_01', dict(len=5, pick='busy')),
    ('laugh', 'gestic_laugh_low', 'gestic_laugh_low', dict(len=4, pick='busy')),

    ('phone', 'cell_phone_listen_01', 'cell_phone_talk_01', dict(len=6, pick='high', prop='phone')),
    ('phone', 'cell_phone_talk_01', 'cell_phone_talk_01', dict(len=6, pick='high', skip=1, prop='phone')),
    ('text', 'cell_phone_textmessage', 'cell_phone_textmessage', dict(len=6, pick='down', prop='phone')),
    ('browse', 'work_table', 'work_table', dict(len=6, pick='busy')),
    ('browse', 'documents_idle', 'documents_idle', dict(len=6, pick='busy')),
    ('browse', 'idle_neutral_08', 'idle_waiting_02', dict(len=6, pick='down')),
    ('browse', 'work_table', 'work_table', dict(len=6, pick='busy', skip=1)),
    ('browse', 'gestic_thoughtful_01', 'gestic_thoughtful_01', dict(len=6, pick='down')),
    ('browse', 'idle_touch_face_01', 'idle_touch_face_01', dict(len=6, pick='down')),
    ('work', 'work_mid', 'work_mid', dict(len=6, pick='busy')),
    ('work', 'work_table', 'work_table', dict(len=6, pick='busy', skip=2)),
    ('work', 'gestic_presentation_right_01', 'gestic_presentation_right_01', dict(len=6, pick='busy')),
    ('read', 'documents_check', 'documents_check', dict(len=6, pick='high', prop='folder')),
    ('drink', 'drink_drinking', 'drink_drinking', dict(sip=1, prop='cup')),
    ('drink', 'drink_idle', 'drink_idle', dict(len=5, prop='cup')),
    ('carry', 'hold_bag_idle', 'hold_bag_idle_01', dict(len=5, prop='bag', mirror='m')),
    ('carry', 'newspaper_hand_idle', 'hold_bag_listen', dict(len=5, prop='bag')),
    ('umbrella', 'umbrella_idle_01', 'umbrella_idle_01', dict(len=5, prop='umbrella')),
    ('umbrella', 'umbrella_idle_02', 'umbrella_idle_02', dict(len=5, prop='umbrella')),
    # layers over a gait: chatting with someone on the left or right
    ('side_l', 'gestic_talk_left_01', 'gestic_talk_left_01', dict(len=8, pick='busy')),
    ('side_r', 'gestic_talk_right_01', 'gestic_talk_right_01', dict(len=8, pick='busy')),

    ('dance', 'dancing_neutral', 'dancing_neutral', dict(len=6, fps=15, pick='busy')),
    ('dance', 'dancing_neutral', 'dancing_neutral', dict(len=6, fps=15, pick='busy', skip=1)),
    ('dance', 'dancing_aggressive', 'dancing_affective', dict(len=6, fps=15, pick='groove', tame=0.35)),
    ('dance', 'dancing_cool', 'dancing_cool', dict(len=6, fps=15, pick='groove', tame=0.35)),
    ('dance', 'dancing_aggressive', 'dancing_aggressive', dict(len=6, fps=15, pick='groove', skip=1, tame=0.45)),
    ('dance', 'dancing_sexy', 'dancing_silly', dict(len=6, fps=15, pick='groove', tame=0.4)),
    ('dance2', 'dancing_cool', 'dancing_affective', dict(len=5, fps=15, pick='high', tame=0.2)),
    ('dance2', 'cheer_04', 'cheer_01', dict(len=5, fps=15, pick='high', tame=0.2)),
    ('dance2', 'dancing_silly', 'dancing_cool', dict(len=5, fps=15, pick='high', tame=0.25)),
    ('dance', 'dancing_cool', 'dancing_neutral', dict(len=6, fps=15, pick='groove', skip=1, tame=0.4)),
    ('dance', 'dancing_neutral', 'dancing_affective', dict(len=6, fps=15, pick='groove', skip=2, tame=0.35, mirror='mf')),
    ('dance', 'dancing_aggressive', 'dancing_cool', dict(len=6, fps=15, pick='groove', skip=2, tame=0.5)),
    ('cheer', 'cheer_01', 'cheer_05', dict(len=4, fps=15, pick='high')),
    ('cheer', 'cheer_03', 'cheer_03', dict(len=4, fps=15, pick='high')),
    ('clap', 'claphands_01', 'claphands_01', dict(len=3, fps=15, pick='busy')),
    ('clap', 'claphands_02', 'claphands_02', dict(len=3, fps=15, pick='busy')),
    ('wave', 'wave_01', 'wave_01', dict(len=3, fps=15, pick='high')),
    ('wave', 'wave_02', 'wave_02', dict(len=3, fps=15, pick='high')),

    ('lookup', 'idle_neutral_02', 'idle_neutral_02', dict(len=5, mod='lookup')),
    ('lookup', 'idle_neutral_04', 'idle_neutral_04', dict(len=5, mod='lookup2')),
    ('lookup', 'idle_touch_face_01', 'idle_touch_face_01', dict(len=5, mod='lookup', at=1.5)),
    ('cower', 'crouch_idle', 'crouch_idle', dict(len=3, mod='cower')),
    ('crouch', 'crouch_idle', 'crouch_idle', dict(len=4)),
    ('sit', 'sit_chair_idle_neutral_01', 'sit_chair_idle_neutral_01', dict(len=6, pick='busy')),
    ('sit', 'sit_chair_idle_relaxed_01', 'sit_chair_idle_relaxed_01', dict(len=6, pick='busy')),
    ('dine', 'sit_table_idle_neutral_01', 'sit_table_idle_neutral_01', dict(len=6, pick='busy')),
    ('dine', 'sit_table_idle_relaxed_01', 'sit_table_idle_relaxed_01', dict(len=6, pick='busy')),
    ('dine', 'sit_table_gestic_thoughtful', 'sit_table_gestic_thoughtful', dict(len=6, pick='busy')),
]


def sources():
    out = set()
    for _, m, f in GAITS:
        out |= {'m_' + m, 'f_' + f}
    for _, m, f, _t, _mod in MIXED:
        out |= {'m_' + c for c in m} | {'f_' + c for c in f}
    for _, s in TURNS:
        out |= {'m_' + s, 'f_' + s}
    for _, m, f, _o in IDLES:
        out |= {'m_' + m, 'f_' + f}
    return sorted(out)
