# Motion capture added to the library: name -> (source, options).
# Options: l loop, n most frames kept, v locomotion, att keep attention forward, xz share of travel kept.
def both(d):
    out = {}
    for k, (src, o) in d.items():
        out[k] = ('m_' + src, o); out[k + 'F'] = ('f_' + src, o)
    return out

L = dict(l=1)
A = dict(l=1, att=1)
W = dict(l=1, walk=1)
MORE = both({
    'laugh': ('gestic_laugh_loud', L), 'guffaw': ('gestic_laugh_extreme', L),
    'hearGlad': ('gestic_listen_excited_01', A), 'hearCalm': ('gestic_listen_relaxed_01', A), 'hearSad': ('gestic_listen_sad_01', A),
    'sayCool': ('gestic_talk_cool', A),
    'angry': ('idle_angry_01', L), 'nervy': ('idle_nervous_01', L), 'wait': ('idle_waiting_01', L), 'dizzy': ('idle_drunk_01', L),
    'idleB': ('idle_neutral_04', L), 'idleC': ('idle_neutral_07', L),
    'seated': ('sit_chair_idle_neutral_01', L), 'lounge': ('sit_chair_idle_relaxed_01', L), 'sitWait': ('sit_chair_idle_waiting_01', L),
    'table': ('sit_table_idle_neutral_01', L),
    'cheer': ('cheer_01', L), 'cheer2': ('cheer_03', L), 'clap': ('claphands_01', L),
    'dance': ('dancing_neutral', L), 'dance2': ('dancing_silly', L), 'dance3': ('dancing_cool', L),
    'toil': ('work_mid', L), 'bench': ('work_table', L), 'hunker': ('crouch_idle', L), 'read': ('documents_check', L),
    'limp': ('walk_bruised', W), 'trudge': ('walk_slow_01', W), 'cool': ('walk_cool_01', W), 'funny': ('walk_funny_01', W),
    'drunk': ('walk_drunk', W), 'scamper': ('run_funny_02', W), 'brisk': ('walk_fast_01', W),
})
MORE.update({
    'flounce': ('f_walk_extremefemale', W), 'scurry': ('f_run_extremefemale', W), 'proud': ('f_walk_self-assured', W),
    'stroll': ('m_walk_stroll_01', W), 'sayStressF': ('f_gestic_talk_femalestressed_01', A), 'hearProudF': ('f_gestic_listen_self-assured_01', A),
    'sayAngry2': ('m_gestic_talk_angry_02', A), 'sayExcited2': ('m_gestic_talk_excited_02', A), 'sitNervy': ('m_sit_chair_idle_nervous_01', L),
    'dance4': ('m_dancing_aggressive', L), 'tipsy': ('m_drunk_gestic_01', L),
})
