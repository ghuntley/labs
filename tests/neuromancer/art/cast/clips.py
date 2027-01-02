# Motion capture taken from the Rocketbox library. Clips ending in F are the female takes.
CLIPS = {}
def add(name, src, **k): CLIPS[name] = dict(src=src, **k)
def pair(name, m, f=None, **k):
    add(name, 'm_' + m, **k); add(name + 'F', 'f_' + (f or m), **k)

# standing
pair('stand', 'idle_neutral_01'); pair('stand2', 'idle_neutral_03', 'idle_neutral_02'); pair('stand3', 'idle_breathe_01')
pair('wait', 'idle_waiting_01'); pair('look', 'idle_look_around_01'); pair('fret', 'idle_nervous_01')
add('drunk', 'm_idle_drunk_01'); pair('fidget', 'idle_scratch_head_01'); pair('fidget2', 'idle_touch_face_01', 'idle_touch_hair_01')
pair('fidget3', 'idle_roll_head_01'); pair('fidget4', 'idle_neutral_05', 'idle_neutral_04')
# talking
pair('say', 'gestic_talk_neutral_01'); pair('say2', 'gestic_talk_neutral_02'); pair('say3', 'gestic_talk_neutral_03')
pair('sayCalm', 'gestic_talk_relaxed_01'); pair('sayCool', 'gestic_talk_cool'); pair('sayAngry', 'gestic_talk_angry_01')
pair('saySad', 'gestic_talk_sad_01'); pair('sayExcited', 'gestic_talk_excited_01'); pair('sayNervous', 'gestic_talk_nervous_01')
pair('sayProud', 'gestic_talk_self_assured_01', 'gestic_talk_self-assured_01')
pair('laugh', 'gestic_laugh_low'); pair('shrug', 'gestic_shrug_01'); pair('think', 'gestic_thoughtful_01')
# listening
pair('listen', 'gestic_listen_neutral_01'); pair('listenCalm', 'gestic_listen_relaxed_01'); pair('nod', 'gestic_listen_accept_01')
pair('deny', 'gestic_listen_deny_01'); pair('listenAngry', 'gestic_listen_angry_01'); pair('listenSad', 'gestic_listen_sad_01')
pair('listenNervous', 'gestic_listen_nervous_01')
# seated
pair('seated', 'sit_chair_idle_neutral_01', sit=1); pair('seated2', 'sit_chair_idle_relaxed_01', sit=1); pair('seated3', 'sit_chair_breathe_01', sit=1)
pair('seatedThink', 'sit_chair_gestic_thoughtful', sit=1)
pair('table', 'sit_table_idle_neutral_01', sit=1); pair('table2', 'sit_table_idle_relaxed_01', sit=1)
# business
pair('drink', 'drink_drinking'); pair('hold', 'drink_idle'); pair('toil', 'work_mid'); pair('bench', 'work_table')
pair('text', 'cell_phone_textmessage'); pair('dance', 'dancing_cool'); pair('cheer', 'cheer_01')
pair('clap', 'claphands_01'); pair('brolly', 'umbrella_idle_01'); pair('hunker', 'crouch_idle')
# walking
pair('stroll', 'walk_neutral_01'); pair('stroll2', 'walk_neutral_02'); pair('swagger', 'walk_cool_01'); pair('brisk', 'walk_fast_01'); add('limpF', 'f_walk_injured')

def sources(): return sorted({c['src'] for c in CLIPS.values()})
