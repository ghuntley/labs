"""The motion library: which captured take becomes which clip.
Clips ending in F are female takes. Kinds:
  stand, sit, low   loops in place          once   played once from a standing start
  move              locomotion cycle        floor  lying, falling, rising
Options: cut=(t0, t1) seconds, len=longest kept, fps, keep=share of travel kept, face='mean'|'start'|'end'|'back',
speed, mirror, once=True (a gesture played once), fist.
"""
CLIPS = {}


def rb(name, src, kind='stand', **k): CLIPS[name] = dict(src='r:' + src, kind=kind, **k)
def cmu(name, src, kind='stand', **k): CLIPS[name] = dict(src='c:' + src, kind=kind, **k)
def ual(name, src, kind='once', **k): CLIPS[name] = dict(src='u:' + src, kind=kind, **k)


def pair(name, m, f=None, kind='stand', **k):
    rb(name, 'm_' + m, kind, **k); rb(name + 'F', 'f_' + (f or m), kind, **k)


# standing
pair('idle', 'idle_neutral_01'); pair('idle2', 'idle_neutral_03', 'idle_neutral_02'); pair('still', 'idle_breathe_01')
pair('idle3', 'idle_neutral_06', 'idle_neutral_05'); pair('wait', 'idle_waiting_01')
pair('fret', 'idle_nervous_01'); pair('seethe', 'idle_angry_01')
pair('look', 'idle_look_around_01', once=True, face='start'); pair('scratch', 'idle_scratch_head_01', once=True)
pair('touch', 'idle_touch_face_01', 'idle_touch_hair_01', once=True); pair('roll', 'idle_roll_head_01', once=True)
pair('shake', 'idle_shake_arms_01', once=True); pair('cough', 'idle_cough_01', once=True)
# talking
pair('say', 'gestic_talk_neutral_01', len=14); pair('say2', 'gestic_talk_neutral_02', len=14); pair('say3', 'gestic_talk_neutral_03', len=14)
pair('sayCalm', 'gestic_talk_relaxed_01'); pair('sayCool', 'gestic_talk_cool'); pair('sayAngry', 'gestic_talk_angry_01', keep=.3)
pair('sayAngry2', 'gestic_talk_angry_02', keep=.3); rb('saySadF', 'f_gestic_talk_sad_01'); pair('sayExcited', 'gestic_talk_excited_01')
pair('sayNervous', 'gestic_talk_nervous_01'); pair('sayProud', 'gestic_talk_self_assured_01', 'gestic_talk_self-assured_01')
pair('present', 'gestic_presentation_right_01', face='start')
rb('laugh', 'm_gestic_laugh_low', once=True, cut=(1.5, 6.5)); rb('laughF', 'f_gestic_laugh_low', once=True, cut=(1, 6))
pair('shrug', 'gestic_shrug_01', once=True); pair('think', 'gestic_thoughtful_01', cut=(2, 8))
# listening
pair('listen', 'gestic_listen_neutral_01'); pair('listen2', 'gestic_listen_neutral_02'); pair('listenCalm', 'gestic_listen_relaxed_01')
pair('nod', 'gestic_listen_accept_01', once=True); pair('deny', 'gestic_listen_deny_01', once=True)
pair('listenAngry', 'gestic_listen_angry_01'); pair('listenNervous', 'gestic_listen_nervous_01')
# seated
pair('sit', 'sit_chair_idle_neutral_01', kind='sit'); pair('sit2', 'sit_chair_idle_relaxed_01', kind='sit')
pair('sit3', 'sit_chair_breathe_01', kind='sit'); pair('sit4', 'sit_chair_idle_neutral_02', kind='sit')
pair('sitThink', 'sit_chair_gestic_thoughtful', kind='sit', cut=(2, 7)); pair('sitShrug', 'sit_chair_gestic_shrug_01', kind='sit', once=True)
pair('sitLook', 'sit_chair_idle_look_around', kind='sit', once=True); pair('sitTouch', 'sit_chair_idle_touch_face', kind='sit', once=True)
pair('sitFret', 'sit_chair_idle_nervous_01', 'sit_chair_idle_waiting_01', kind='sit')
pair('table', 'sit_table_idle_neutral_01', kind='sit'); pair('table2', 'sit_table_idle_relaxed_01', kind='sit')
pair('table3', 'sit_table_breathe_01', kind='sit'); pair('tableThink', 'sit_table_gestic_thoughtful', kind='sit', cut=(2.5, 10))
pair('tableShrug', 'sit_table_gestic_shrug_01', kind='sit', once=True); pair('tableFret', 'sit_table_idle_nervous_01', 'sit_table_idle_waiting_01', kind='sit')
# business
pair('crouch', 'crouch_idle', kind='low'); pair('crouchSay', 'crouch_gestic', kind='low')
pair('work', 'work_table', cut=(1, 11)); pair('drink', 'drink_drinking', once=True, cut=(1, 7)); pair('hold', 'drink_idle')
# moving
pair('walk', 'walk_neutral', kind='move'); pair('brisk', 'walk_fast_01', kind='move'); pair('stroll', 'walk_slow_01', kind='move')
pair('swagger', 'walk_cool_01', 'walk_self-assured', kind='move'); pair('jog', 'run_slow_01', kind='move'); pair('run', 'run_neutral', kind='move')

# CMU
cmu('scared', '79_73', cut=(1.5, 6.2)); cmu('shiver', '79_68', cut=(1.8, 8.4)); cmu('weep', '79_72', cut=(2, 6.8))
cmu('mourn', '79_71', cut=(1, 4)); cmu('argue', '80_48', cut=(2.5, 7.5)); cmu('smoke', '80_28', cut=(1.2, 9.6), once=True)
cmu('despair', '22_03', kind='sit', cut=(1.5, 6)); cmu('guard', '137_41', cut=(4, 16)); cmu('prowl', '137_03', cut=(4, 16))
cmu('cower', '77_09', kind='low', cut=(5.6, 7.2), speed=.5); cmu('duck', '77_09', kind='once', cut=(1.6, 4.2))
cmu('punch', '143_23', kind='once', cut=(.85, 1.75), fist=1); cmu('catch', '141_10', kind='once', cut=(1.5, 2.5))
cmu('pull', '18_05', cut=(1.1, 3.2), keep=.2, face='reach', fist=.9, speed=.7)
cmu('lie', '140_08', kind='floor', cut=(0, .8), face='back', speed=.25, loop=True)
cmu('lieSide', '140_03', kind='floor', cut=(0, 1.2), face='back', speed=.3, loop=True)
cmu('getup', '140_08', kind='floor', cut=(1.2, 5.6), face='end', speed=1.5, anchor='end')
cmu('fall', '90_18', kind='floor', cut=(.6, 2.4), face='back', anchor='end', speed=.9)
cmu('collapse', '140_08', kind='floor', cut=(1.0, 5.3), face='back', anchor='end', speed=1.6, reverse=True)

# Quaternius
ual('stagger', 'Idle_Shield_Break', keep=.5); ual('hit', 'Hit_Chest'); ual('fold', 'Idle_FoldArms_Loop', kind='stand')
ual('shamble', 'Zombie_Walk_Fwd_Loop', kind='move', stride=1.1); ual('tread', 'Swim_Idle_Loop', kind='air')
ual('hunker', 'Crouch_Idle_Loop', kind='low')

CAL = ['m_run_neutral', 'f_run_neutral', 'm_walk_neutral', 'f_walk_neutral', 'm_gestic_talk_neutral_01', 'f_gestic_talk_neutral_01',
       'm_sit_chair_idle_neutral_01', 'f_sit_chair_idle_neutral_01']
UAL = sorted({c['src'][2:] for c in CLIPS.values() if c['src'].startswith('u:')} | {'Walk_Loop', 'Punch_Cross', 'Sitting_Idle_Loop', 'Crouch_Idle_Loop'})


def rocketbox(): return sorted({c['src'][2:] for c in CLIPS.values() if c['src'].startswith('r:')} | set(CAL))
def cmu_takes(): return sorted({c['src'][2:] for c in CLIPS.values() if c['src'].startswith('c:')})
