# The clip catalogue, executed by build.py. Names ending in F are the female takes.

LIVELY = {'arms': 1.5, 'torso': 1.8, 'head': 1.4, 'hips': 1.7}
BIG = {'arms': 1.35, 'torso': 1.4, 'head': 1.2, 'hips': 1.3}

# ------------------------------------------------------------------ idles
CALM = dict(yaw=0.28, lean=0.12, roll=0.1, head=0.35, drift=0.07, bob=0.03, feet=0.08, centre_yaw=0.2, twist=0.15, hip=0.08)
def stand(name, *a, **k): k.setdefault('lim', CALM); loop(name, *a, **k)


for i, n in enumerate(['m_idle_neutral_01', 'm_idle_neutral_02', 'm_idle_neutral_03', 'm_idle_neutral_04', 'm_idle_neutral_05', 'm_idle_neutral_06']):
    reg(f'idle{i}', stand, 'rb:' + n, sec=10, fps=10, calm=i < 2, amp=LIVELY, look=0.45, turn=0.5)
for i, n in enumerate(['f_idle_neutral_01', 'f_idle_neutral_02', 'f_idle_neutral_03', 'f_idle_neutral_04']):
    reg(f'idle{i}F', stand, 'rb:' + n, sec=10, fps=10, calm=i < 1, amp=LIVELY, look=0.45, turn=0.5)
reg('wait0', stand, 'rb:m_idle_waiting_01', 12, 20, sec=7, fps=10, amp=LIVELY)
reg('wait1', stand, 'rb:m_idle_waiting_02', sec=9, fps=10, amp=LIVELY)
reg('wait0F', stand, 'rb:f_idle_waiting_01', sec=7, fps=10, amp=LIVELY, calm=True)
reg('heavy0', stand, 's:Heavyset_ID', sec=8, fps=10, amp=LIVELY, grip=0.5)
reg('heavy2', stand, 'c:137_41', 4, 40, sec=8, fps=10, amp=LIVELY, grip=0.6, turn=0.4, drift=2, rank=2)
reg('old0', loop, 's:Old_ID', sec=8, fps=10, amp=LIVELY)
reg('old1', stand, 'c:137_32', 6, 30, sec=8, fps=10, calm=True, amp=LIVELY, turn=0.4, drift=2, lim={**CALM, 'centre_lean': 0.4})
reg('teen0', stand, 'c:137_19', 3, 30, sec=8, fps=10, calm=True, amp=1.2, turn=0.3, drift=2)
reg('grace0', stand, 'c:137_23', 3, 30, sec=8, fps=10, calm=True, amp=LIVELY, turn=0.4, drift=2)
reg('proud0', stand, 's:Proud_ID', sec=6, fps=10, amp=LIVELY)
reg('strut0', stand, 's:Strutting_ID', sec=7, fps=10, amp=LIVELY)
reg('akimbo', stand, 's:Akimbo_ID', sec=8, fps=10, amp=LIVELY, grip=0.55)
reg('folded', stand, 'u:Idle_FoldArms_Loop', fps=10, facing=None, look=None, keep=1)
reg('folded2', stand, 's:ArmsFolded_ID', sec=8, fps=10, amp=LIVELY, grip=0.5)
reg('behind', stand, 's:ArmsBehindBack_ID', sec=8, fps=10, amp=LIVELY, grip=0.5)
reg('stiff0', stand, 's:Stiff_ID', sec=7, fps=10, amp=LIVELY, grip=0.9)
reg('happy0', stand, 's:Elated_ID', sec=6, fps=15, amp=LIVELY, still=False)
reg('happy1', stand, 'c:80_43', 1.0, 7.2, sec=5, fps=15, amp=BIG, turn=0.5, drift=1.5, still=False, lim={**CALM, 'yaw': 0.4, 'bob': 0.06})
reg('sad0', stand, 'rb:m_gestic_listen_sad_01', sec=9, fps=10, amp=LIVELY, look=0.3)
reg('sad1', stand, 's:Depressed_ID', sec=8, fps=10, amp=LIVELY, look=None)
reg('sad0F', stand, 'rb:f_gestic_listen_sad_01', sec=9, fps=10, amp=LIVELY, look=0.3)
reg('angry0', stand, 'rb:m_idle_angry_01', 11, 20, sec=7, fps=12, amp=LIVELY, grip=1.0)
reg('angry1', stand, 'rb:m_idle_angry_02', sec=8, fps=12, amp=LIVELY, grip=1.0)
reg('angry2', stand, 's:Angry_ID', sec=8, fps=12, amp=LIVELY, grip=1.0)
reg('angry0F', stand, 'rb:f_idle_angry_01', sec=8, fps=12, amp=LIVELY, grip=1.0)
reg('nervous0', stand, 'rb:m_idle_nervous_01', sec=8, fps=12, amp=LIVELY, look=0.6)
reg('nervous1', stand, 'rb:m_idle_nervous_02', sec=8, fps=12, amp=LIVELY, look=0.6)
reg('nervous0F', stand, 'rb:f_idle_nervous_01', sec=8, fps=12, amp=LIVELY, look=0.6)
reg('think0', stand, 'rb:m_gestic_thoughtful_01', 2, 11, sec=7, fps=10, look=0.5, amp=LIVELY)
reg('think0F', stand, 'rb:f_gestic_thoughtful_01', 2, 7.5, sec=5, fps=10, look=0.5, amp=LIVELY)
reg('dizzy0', loop, 'rb:m_idle_drunk_01', sec=6, fps=12, look=None, amp=BIG, keep=0.6, still=False, turn=0.5)
reg('crouch0', loop, 'u:Crouch_Idle_Loop', fps=12, facing=None, look=None, keep=1, grip=0.45)
reg('crouch1', loop, 'rb:m_crouch_idle', sec=5, fps=12, look=0.6)
reg('crouch2', loop, 's:Crouched_ID', sec=6, fps=12, look=0.6, amp=LIVELY)

# ------------------------------------------------------------------ listening
for g, sfx in (('m', ''), ('f', 'F')):
    for i, n in enumerate(['neutral_01', 'neutral_02', 'relaxed_01']): reg(f'listen{i}{sfx}', stand, f'rb:{g}_gestic_listen_{n}', sec=9, fps=10, amp=LIVELY, look=0.25)
    for n in ('angry', 'excited', 'nervous', 'sad'): reg(f'hear_{n}{sfx}', stand, f'rb:{g}_gestic_listen_{n}_01', sec=8, fps=10, amp=LIVELY, look=0.25)

# ------------------------------------------------------------------ talking
TALK = {'neutral0': 'neutral_01', 'neutral1': 'neutral_02', 'neutral2': 'neutral_03', 'calm0': 'relaxed_01', 'calm1': 'relaxed_02', 'angry0': 'angry_01', 'angry1': 'angry_02',
        'excited0': 'excited_01', 'excited1': 'excited_02', 'nervous0': 'nervous_01', 'cool0': 'cool'}
for n, k in TALK.items():
    reg('say_' + n, talk, 'rb:m_gestic_talk_' + k)
    reg('say_' + n + 'F', talk, 'rb:f_gestic_talk_' + k)
reg('say_neutral3', talk, 'rb:m_gestic_talk_neutral_04')
# Rocketbox's sad takes repeat other takes, so sad speech is a slower, lower cut of the quiet ones
def mourn(X):
    for sd in 'LR':
        X[:, I['ay' + sd]] = -0.9 + (X[:, I['ay' + sd]] + 0.9) * 0.6; X[:, I['az' + sd]] *= 0.8; X[:, I['hw' + sd]] = 0
    X[:, I['sx']] += 0.08; X[:, I['nx']] += 0.1
reg('say_sad0', talk, 'rb:m_gestic_talk_neutral_01', rank=2, post=mourn, amp={'arms': 1.0, 'torso': 1.0, 'head': 1.0})
reg('say_sad0F', talk, 'rb:f_gestic_talk_neutral_01', rank=2, post=mourn, amp={'arms': 1.0, 'torso': 1.0, 'head': 1.0})
reg('say_proud0', talk, 'rb:m_gestic_talk_self_assured_01'); reg('say_proud1', talk, 'rb:m_gestic_talk_self_assured_02')
reg('say_proud0F', talk, 'rb:f_gestic_talk_self-assured_01'); reg('say_proud1F', talk, 'rb:f_gestic_talk_self-assured_01', rank=2)
reg('say_angry2', talk, 'rb:m_gestic_talk_angry_01', rank=2); reg('say_excited2', talk, 'rb:m_gestic_talk_excited_01', rank=2)
reg('say_nervous1', talk, 'rb:m_gestic_talk_nervous_01', rank=2); reg('say_sad1', talk, 'rb:m_gestic_talk_relaxed_02', rank=2, post=mourn, amp={'arms': 1.0, 'torso': 1.0, 'head': 1.0})
reg('say_host0', talk, 'rb:m_moderate_01'); reg('say_host1', talk, 'rb:m_moderate_02'); reg('say_host0F', talk, 'rb:f_moderate_01')
reg('say_quarrel0', talk, 'c:18_10', 0.5, 14, sec=8, drift=1.5); reg('say_quarrel1', talk, 'c:80_48', 0.5, 9, sec=6, drift=1.5)
reg('say_explain0', talk, 'c:18_08', sec=10, drift=1.5); reg('say_explain1', talk, 'c:19_08', sec=10, drift=1.5)
reg('say_teach0', talk, 'c:80_14', sec=8, drift=1.5)
reg('say_chat0F', talk, 'a:Female1_D3_ConversationGestures', sec=10, drift=1.5)
reg('say_sit', loop, 'u:Sitting_Talking_Loop', fps=15, facing=None, look=0.3, keep=1)

# ------------------------------------------------------------------ emoting loops
CH = dict(fps=20, look=0.5, keep=0.5, turn=0.5, amp=BIG, still=False, lim=dict(yaw=0.4, lean=0.2, roll=0.2, head=0.3, drift=0.1, centre_yaw=0.2, centre_lean=0.15))


def pump_up(floor=0.15, both=True):
    """Keep cheering hands up through the whole loop."""
    def f(X):
        for sd in 'LR':
            y = X[:, I['ay' + sd]]; m = y.mean()
            if both or m > -0.3:
                X[:, I['ay' + sd]] = max(m, floor + 0.1) + soft(y - m, 0.3)
                X[:, I['az' + sd]] = np.clip(X[:, I['az' + sd]], 0.1, 0.6)
    return f
reg('cheer0', loop, 'rb:m_cheer_02', 0.6, 5.0, sec=4, search=False, grip=0.9, post=pump_up(0.0), **CH)
reg('cheer1', loop, 'rb:m_cheer_02', 9.8, 13.6, sec=3.5, search=False, grip=0.9, post=pump_up(), **CH)
reg('cheer2', loop, 'rb:m_cheer_04', 0.9, 3.9, sec=2.6, search=False, grip=0.8, post=pump_up(), **CH)
reg('cheer3', loop, 'rb:m_cheer_02', 5.0, 8.6, sec=3.2, search=False, grip=0.6, post=pump_up(0.1), **CH)
reg('cheer0F', loop, 'rb:f_cheer_01', 1.5, 7.0, sec=5, search=False, post=pump_up(0.1), **CH)
reg('cheer1F', loop, 'rb:f_cheer_02', 4.0, 8.0, sec=3.5, search=False, post=pump_up(0.1), **CH)
reg('clap0', loop, 'rb:m_claphands_01', 1.5, 6, sec=3.5, fps=24, grip=0.1)
reg('clap1', loop, 'rb:m_claphands_02', sec=4, fps=24, grip=0.1)
reg('clap0F', loop, 'rb:f_claphands_01', sec=4, fps=24, grip=0.1)
LAUGH = dict(yaw=0.3, lean=0.3, roll=0.15, head=0.35, drift=0.06, bob=0.05, feet=0.06, centre_lean=0.2, centre_yaw=0.15, twist=0.25)
reg('laugh0', loop, 'rb:m_gestic_laugh_extreme', 1.0, 7.5, sec=5.5, fps=20, look=None, search=False, amp=1.1, lim=LAUGH)
reg('laugh1', loop, 'rb:m_gestic_laugh_extreme', 9.5, 15.5, sec=5, fps=20, look=None, search=False, amp=1.1, lim=LAUGH)
reg('laugh2', loop, 'rb:m_gestic_laugh_loud', sec=6, fps=20, look=None, amp={'arms': 1.5, 'torso': 2.0, 'head': 1.6, 'hips': 1.5})
reg('laugh0F', loop, 'rb:f_gestic_laugh_extreme', 3.5, 11, sec=6, fps=20, look=None, search=False, amp=1.1, lim=LAUGH)
reg('laugh1F', loop, 'rb:f_gestic_laugh_loud', sec=6, fps=20, look=None, amp={'arms': 1.5, 'torso': 2.0, 'head': 1.6, 'hips': 1.5})
reg('cry0', loop, 'c:79_72', 0.8, 6.8, sec=5, fps=15, look=None, turn=0.4, drift=1.5, grip=0.5)
reg('cry1', loop, 'c:80_45', 1, 12, sec=6, fps=15, look=None, turn=0.4, drift=1.5, grip=0.5)
reg('scared0', loop, 'c:79_73', 1.2, 6.2, sec=4, fps=15, look=0.5, turn=0.4, drift=1.5, grip=0.3, amp=BIG, lim=LAUGH)
reg('cower0', loop, 'c:77_09', 5.0, 6.6, sec=1.4, fps=20, look=None, search=False, grip=0.4, amp=BIG, pad=0.4, lim=dict(yaw=0.3, roll=0.15))
reg('upset0', loop, 'c:79_74', 1.8, 7.0, sec=4.5, fps=20, look=None, search=False, turn=0.5, drift=1, grip=1.0, amp=BIG, still=False, lim={**LAUGH, 'yaw': 0.45})
reg('pound0', loop, 's:BeatChest_ID', sec=4, fps=20, grip=1.0, amp=BIG)
reg('conduct0', loop, 'c:120_04', 2, 30, sec=6, fps=20, look=0.5, turn=0.5, drift=1.5, grip=(0.2, 0.8), still=False, lim=LAUGH)
reg('piano0', loop, 'c:79_19', 1, 8, sec=5, fps=20, look=0.5, grip=0.4, turn=0.4, drift=1.5)
reg('stir0', loop, 'c:79_13', 1, 8, sec=4, fps=20, look=0.4, grip=0.8, turn=0.4, drift=1.5)
reg('work0', loop, 'rb:m_work_table', sec=6, fps=15, look=0.5)
reg('chop0', loop, 'u:TreeChopping_Loop', fps=24, facing=None, look=None, keep=1, grip=0.9)
reg('push0', loop, 'u:Push_Loop', fps=15, facing=None, look=None, keep=1, grip=0.1)
reg('balance0', loop, 'c:49_18', sec=5, fps=15, look=0.5, grip=0.1, turn=0.5, drift=1.5, still=False)
reg('balance1', loop, 's:Balance_ID', sec=6, fps=15, look=0.5, grip=0.1, amp=BIG)
reg('baby0', loop, 'c:79_89', 1.5, 6.5, sec=4, fps=12, look=0.5, grip=0.4, turn=0.4, drift=1.5)
reg('kneel0', loop, 'u:Fixing_Kneeling', fps=12, facing=None, look=None, keep=1)
reg('magic0', loop, 'u:Spell_Simple_Idle_Loop', fps=15, facing=None, look=None, keep=1, grip=0.3)

DANCE = dict(sec=7, fps=20, look=None, keep=0.6, turn=0.9, drift=1.5, amp={'arms': 1.15, 'torso': 1.25, 'head': 1.1, 'hips': 1.15}, still=False, pad=0.5, lim=dict(yaw=0.7, lean=0.3, roll=0.3, head=0.4, drift=0.2, centre_lean=0.2, centre_yaw=0.2))
for n, k in {'dance0': 'm_dancing_neutral', 'dance1': 'm_dancing_cool', 'dance2': 'm_dancing_aggressive', 'silly0': 'm_dancing_silly',
             'dance0F': 'f_dancing_neutral', 'dance1F': 'f_dancing_cool', 'dance2F': 'f_dancing_affective', 'silly0F': 'f_dancing_silly'}.items(): reg(n, loop, 'rb:' + k, **DANCE)
reg('dance3', loop, 'rb:m_dancing_cool', rank=2, **DANCE); reg('silly1', loop, 'rb:m_dancing_silly', rank=2, **DANCE)
reg('silly2', loop, 'c:120_05', 1, 20, **DANCE); reg('dance4', loop, 'c:141_12', **{**DANCE, 'sec': 4})
reg('dance5', loop, 'u:Dance_Loop', fps=24, facing=None, look=None, keep=1)

# ------------------------------------------------------------------ sitting
SIT = dict(sec=9, fps=10, keep=0.3, amp=LIVELY, look=0.35, lim=dict(yaw=0.25, lean=0.15, roll=0.1, head=0.3, centre_yaw=0.15, centre_lean=0.25))
reg('sit0', loop, 'rb:m_sit_chair_idle_neutral_01', **SIT); reg('sit1', loop, 'rb:m_sit_chair_idle_neutral_02', **SIT)
reg('sit2', loop, 'rb:m_sit_chair_idle_relaxed_01', **SIT); reg('sit3', loop, 'rb:m_sit_chair_gestic_thoughtful', 2, 13, **SIT)
reg('sit0F', loop, 'rb:f_sit_chair_idle_neutral_01', **SIT); reg('sit2F', loop, 'rb:f_sit_chair_idle_relaxed_01', **SIT)
reg('table0', loop, 'rb:m_sit_table_idle_neutral_01', **SIT); reg('table0F', loop, 'rb:f_sit_table_idle_neutral_01', **SIT)
reg('floor0', loop, 'c:82_05', 1, 14, **{**SIT, 'sec': 8})
reg('mourn0', loop, 'c:22_03', 1.2, 6, **{**SIT, 'sec': 4, 'look': None})

# ------------------------------------------------------------------ gaits
W = dict(sym=True)
for n, k in {'walk0': 'm_walk_neutral_01', 'walk1': 'm_walk_neutral_02', 'walk2': 'm_walk_neutral_03', 'brisk': 'm_walk_fast_01', 'brisk2': 'm_walk_fast_02', 'slow': 'm_walk_slow_01',
             'cool0': 'm_walk_cool_01', 'cool1': 'm_walk_cool_02', 'stroll': 'm_walk_stroll_01',
             'jog': 'm_run_slow_01', 'run': 'm_run_neutral', 'run2': 'm_run_neutral_01', 'sprint': 'm_run_fast_01',
             'walk0F': 'f_walk_neutral_01', 'walk1F': 'f_walk_neutral_02', 'briskF': 'f_walk_fast_01', 'slowF': 'f_walk_slow_01', 'proudF': 'f_walk_self-assured', 'cool0F': 'f_walk_cool_01',
             'strollF': 'f_walk_stroll_01', 'jogF': 'f_run_slow_01', 'runF': 'f_run_neutral', 'sprintF': 'f_run_fast_01'}.items(): reg('g_' + n, walk, 'rb:' + k, **W)
reg('g_funny', walk, 'rb:m_walk_funny_01'); reg('g_funny2', walk, 'rb:m_walk_funny_02'); reg('g_funnyF', walk, 'rb:f_walk_funny_01')
reg('g_scamper', walk, 'rb:m_run_funny_02'); reg('g_scamperF', walk, 'rb:f_run_funny_01')
GW = dict(lo=0.7, hi=2.4, sym=True, lim=dict(yaw=0.3, roll=0.2)); GR = dict(lo=0.45, hi=1.2, sym=True, lim=dict(yaw=0.3, roll=0.2))
GC = {**GW, 'lim': dict(yaw=0.25, roll=0.15, centre_lean=0.12)}
for n, k in {'heavy': 'Heavyset', 'proud': 'Proud', 'strut': 'Strutting', 'march': 'March', 'old': 'Old', 'sad': 'Depressed', 'angry': 'Angry', 'elated': 'Elated', 'cat': 'Cat',
             'stiff': 'Stiff', 'tiptoe': 'Tiptoe', 'creep': 'OnToesCrouched', 'crouch': 'Crouched', 'waddle': 'WideLegs', 
             'big': 'BigSteps', 'grace': 'GracefulArms', 'rushed': 'Rushed', 'quail': 'Quail', 'highknee': 'HighKnees', 'monk': 'Monk', 'behind': 'ArmsBehindBack', 'folded': 'ArmsFolded',
             'akimbo': 'Akimbo', 'balance': 'Balance'}.items(): reg('g_' + n, walk, f's:{k}_FW', **GW)
for n, k in {'heavy': 'Heavyset', 'proud': 'Proud', 'angry': 'Angry', 'elated': 'Elated', 'cat': 'Cat', 'waddle': 'WideLegs', 'rushed': 'Rushed'}.items(): reg('g_run_' + n, walk, f's:{k}_FR', **GR)
reg('g_wild', walk, 's:WildArms_FR', lo=0.45, hi=1.2); reg('g_flail', walk, 's:ArmsAboveHead_FR', lo=0.45, hi=1.2)
reg('g_drunk', walk, 's:Drunk_FW', lo=0.7, hi=2.6)
reg('g_skip', walk, 's:Skip_FW', lo=0.5, hi=2.0)
reg('g_back', walk, 's:Neutral_BW', direction=np.pi, **GC); reg('g_left', walk, 's:Neutral_SW', direction=np.pi / 2, **{**GW, 'sym': False})
reg('g_backrun', walk, 's:Neutral_BR', direction=np.pi, **{**GR, 'lim': dict(yaw=0.3, roll=0.2, centre_lean=0.15)}); reg('g_leftrun', walk, 's:Neutral_SR', direction=np.pi / 2, **{**GR, 'sym': False})
reg('g_strong', walk, 'c:137_42', 3, 40, **GC); reg('g_burly', walk, 'c:17_08', **GC); reg('g_jaunty', walk, 'c:17_06', **GC); reg('g_stealth', walk, 'c:17_03', **GW)
reg('g_teen', walk, 'c:137_20', 3, 40, **GC); reg('g_lady', walk, 'c:137_24', 3, 40, **GC); reg('g_elder', walk, 'c:137_33', 3, 40, **GW)
reg('g_lavish', walk, 'c:91_11', **GC); reg('g_child', walk, 'c:142_01', **GC); reg('g_sneaky', walk, 'c:142_22', **GW)
reg('g_toon', walk, 'c:120_17', **GW); reg('g_scared', walk, 'c:142_16', **GW)
reg('g_formal', walk, 'u:Walk_Formal_Loop', grip=0.5); reg('g_carry', walk, 'u:Walk_Carry_Loop', grip=0.7)
reg('g_sneak', walk, 'u:Crouch_Fwd_Loop', grip=0.45); reg('g_zombie', walk, 'u:Zombie_Walk_Fwd_Loop', grip=0.5)
reg('g_fightback', walk, 'a:Male2_E5_Retreat', lo=0.4, hi=1.6, grip=1.0, direction=np.pi)

# ------------------------------------------------------------------ fighting
def stance(name, key, t0=None, t1=None, sec=3, square=0.5, mirror=False, **kw):
    """Face between where the fighter looks and where the hips point."""
    c = get(key, t0, t1, mirror); hd = heading(c, bone='head'); hp = heading(c)
    c = c.yaw(-(hd + wrap(hp - hd) * square))
    loop(name, c, sec=sec, fps=20, facing=None, wrist=0.0 if key[0] == 'c' else 0.6, twist=0.0 if key[0] == 'c' else None, look=0.3, keep=0.4, grip=kw.pop('grip', 1.0), head=0.0, still=False, amp=kw.pop('amp', {'arms': 1.3, 'torso': 1.3, 'head': 1.0, 'hips': 1.4}),
         lim=dict(yaw=0.22, lean=0.12, roll=0.12, head=0.2, drift=0.08, bob=0.07, feet=0.1), **kw)


reg('fight0', stance, 'a:Male2_E8_Bounce', 0.5, 7, mirror=True, square=0.2)
reg('fight4', stance, 'c:77_03', 3, 8, grip=0.8)
reg('fight5', stance, 'c:76_04', 2.0, 3.45, sec=1.2, search=False, pad=0.3)
reg('fight7', stance, 's:Punch_ID')
reg('fight8', stance, 's:KarateChop_ID', grip=0.15)
def guard(name, key, sec=2.4, nth=0, **kw):
    """A stretch of shadow boxing where both fists stay up near the chin."""
    c = src(key); L, A = dims(c); ch = shc(c)
    d = np.maximum(dist(c.P['handL'], ch), dist(c.P['handR'], ch)) / A; low = np.minimum(c.P['handL'][:, 1], c.P['handR'][:, 1]) - ch[:, 1]
    n = int((sec + 0.6) * c.fps); yaw = np.unwrap(np.arctan2(*(c.W['head'] @ [0, 0, 1.])[:, [0, 2]].T))
    sc = []
    for i in range(int(c.fps), len(c) - n - 5, int(c.fps / 4)):
        w = slice(i, i + n); sc.append((d[w].max() + d[w].mean() - low[w].mean() / A * 2 + np.ptp(yaw[w]) * 1.5, i))
    sc.sort(); picks = []
    for _, i in sc:
        if all(abs(i - j) > n for j in picks): picks.append(i)
    i = picks[min(nth, len(picks) - 1)]
    stance(name, key, i / c.fps, (i + n) / c.fps, sec=sec, search=False, pad=0.5, drift=1.0, **kw)


reg('fight1', guard, 'c:143_23'); reg('fight2', guard, 'c:17_10'); reg('fight3', guard, 'c:13_17'); reg('fight6', guard, 'c:144_20'); reg('fight9', guard, 'c:14_01')
reg('fight10', guard, 'c:15_13'); reg('fight11', guard, 'c:13_17', nth=1)
reg('sword0', loop, 'u:Sword_Idle', fps=15, facing=None, look=None, keep=1, grip=(0.5, 0.85), head=0.0)
reg('shield0', loop, 'u:Idle_Shield_Loop', fps=15, facing=None, look=None, keep=1, grip=0.85, head=0.0)
reg('ready0', loop, 'u:Idle_Loop', fps=12, facing=None, look=None, keep=1, grip=0.8)

A2 = 'a:Male2_'
reg('jab', strike, A2 + 'E1_JabLeft', 'handL', 0.2, 0.4)
reg('cross', strike, A2 + 'E4_CrossRight', 'handR', 0.25, 0.45)
reg('hook', strike, A2 + 'E5_HookLeft', 'handL', 0.3, 0.45)
reg('hookR', strike, A2 + 'E6_HookRight', 'handR', 0.3, 0.45)
reg('uppercut', strike, A2 + 'E8_UppercutRight', 'handR', 0.35, 0.5, up=True)
reg('backfist', strike, A2 + 'E12_BackfistRight', 'handR', 0.3, 0.45)
reg('bodyhook', strike, A2 + 'E10_BodyHookRight', 'handR', 0.3, 0.45)
reg('kick', strike, A2 + 'G18_PushKickRight', 'footR', 0.65, 0.55)
reg('kick2', strike, A2 + 'G2_FrontKick', 'footR', 0.5, 0.55)
reg('kickhigh', strike, A2 + 'G9_RoundhouseRight', 'footR', 0.5, 0.55)
reg('kickmid', strike, A2 + 'G15_RoundhouseBodyRight', 'footR', 0.4, 0.55)
reg('kickside', strike, A2 + 'G3_SidekickLeadingRight', 'footR', 0.4, 0.55)
U = dict(aim=False, keep=0.5)
reg('ujab', strike, 'u:Punch_Jab', 'handL', 0.2, 0.45, **U)
reg('ucross', strike, 'u:Punch_Cross', 'handR', 0.25, 0.5, **U)
reg('uhook', strike, 'u:Melee_Hook', 'handR', 0.3, 0.6, then='u:Melee_Hook_Rec', lim=dict(lean=0.4, low=0.2, yaw=1.1), **U)
reg('slash', strike, 'u:Sword_Regular_A', 'handR', 0.25, 0.6, then='u:Sword_Regular_A_Rec', aim=False, keep=0.2, grip=(0.5, 0.85), lim=dict(lean=0.5, low=0.25, yaw=1.6, roll=0.3))
reg('slash2', strike, 'u:Sword_Regular_B', 'handR', 0.3, 0.6, then='u:Sword_Regular_B_Rec', aim=False, keep=0.2, grip=(0.5, 0.85), lim=dict(lean=0.45, low=0.25, yaw=1.4, roll=0.3))
reg('overhead', strike, 'u:Sword_Attack', 'handR', 0.4, 0.5, at=0.42, aim=False, keep=0.4, grip=(0.6, 0.85), lim=dict(lean=0.5, low=0.25, yaw=1.4, roll=0.3))
reg('chop', strike, 'u:Sword_Regular_C', 'handR', 0.35, 0.6, t0=0.3, at=0.38, aim=False, keep=0.1, grip=(0.6, 0.85))
reg('throw', strike, 'u:OverhandThrow', 'handR', 0.4, 0.6, at=0.36, aim=False, keep=0.4, grip=(0.4, 0.7), lim=dict(lean=0.45, low=0.2, yaw=1.2, roll=0.25))
reg('claw', strike, 'u:Zombie_Scratch', 'handR', 0.35, 0.5, at=0.6, aim=False, keep=0.4, grip=0.5, lim=dict(lean=0.5, low=0.25, yaw=1.2, roll=0.3))


def spin(name, key, limb, pre=0.6, post_=0.6):
    """Spinning kicks keep their turn in the whole-body yaw."""
    c = src(key); cc, h, l = strike_cut(c, limb, pre, post_)
    cc = centre(cc, 0, 0.2); n0, n1 = round(h * 40), round((cc.dur - h) * 40); D = (n0 + n1) / 40
    cc = cc.warp([(0, 0), (n0 / 40, h), (D, cc.dur)], 40)
    d = cc.W['hips'] @ [0, 0, 1.]; y = np.unwrap(np.arctan2(d[:, 0], d[:, 2])); y -= 2 * np.pi * round(y[n0] / (2 * np.pi))
    R = Rot.from_euler('y', -y[:, None]).as_matrix()
    P = {k: app(R, v) for k, v in cc.P.items()}
    X = conv(Clip({k: R @ v for k, v in cc.W.items()}, P['hips'], P, cc.fps, cc.grip), key, grip=1.0, head=0.0)
    X[:, I['gry']] = y
    put(name, X, D, h=round(n0 / 40, 4), limb=l)


reg('kickspin', spin, A2 + 'G20_ReverseSpinCrescentRight', 'footR')

reg('hit0', once, 'u:Hit_Chest', facing=None, keep=1, fps=40, head=0.0, amp={'torso': 1.5, 'head': 1.4, 'arms': 1.3, 'hips': 1.5})
reg('hit1', once, 'u:Hit_Head', facing=None, keep=1, fps=40, head=0.0, amp={'torso': 1.5, 'head': 1.4, 'arms': 1.3, 'hips': 1.5})
reg('stagger', once, 'u:Idle_Shield_Break', facing=None, keep=0.6, fps=30, head=0.0)
for n, k in {'dodgeL': 'E19_DodgeLeft', 'dodgeR': 'E20_DodgeRight', 'duck': 'E21_DuckLeft', 'block': 'E17_BlockMiddleHigh', 'block2': 'E13_BlockRightHigh'}.items():
    def mk2(name, k=k):
        c = face(src(A2 + k), 0, 'head'); f = feat(c); e = np.linalg.norm(f - f[0], axis=1); i = int(np.argmax(e[:int(len(e) * 0.8)])); t = i / c.fps
        once(name, c, max(0, t - 0.35), t + 0.5, fps=30, keep=0.8, facing=None, grip=1.0, head=0.0, wrist=0.6, meta={'h': round(min(t, 0.35), 3)})
    reg(n, mk2)
reg('parry', once, 'u:Sword_Block', 0, 0.9, facing=None, keep=0.5, fps=30, grip=(0.5, 0.85), head=0.0, meta={'h': 0.15})
reg('taunt0', lambda n: once(n, face(src(A2 + 'D11_ReadyToTaunt1ToReady'), 0, 'head'), 1.2, 4.2, fps=20, at='mean', facing=None, grip=0.5, wrist=0.6, lim=dict(ref='mean', centre_yaw=0.5, yaw=0.4)))
reg('taunt1', lambda n: once(n, face(src(A2 + 'D12_ReadyToTaunt1ToReady'), 0, 'head'), 1.2, 4.0, fps=20, at='mean', facing=None, grip=0.5, wrist=0.6, lim=dict(ref='mean', centre_yaw=0.5, yaw=0.4)))


def fall(name, key, t0, t1, dur, down=True, keep=0.3, warp=None, front=False, **kw):
    """Whole-body falls and rises. The lying body points its head to -Z (or +Z face down), as the keyed `down` pose does."""
    c = get(key); fl = floor_of(c); c = get(c, t0, t1)
    f = len(c) - 1 if down else 0
    v = c.P['head'][f] - hipc(c)[f]; ang = np.arctan2(v[0], v[2])
    c = c.yaw(-ang + (0 if front else np.pi)); c = centre(c, f, keep)
    # the standing end faces forward
    g = 0 if down else len(c) - 1; fix = -wrap(heading(c, g)); u = np.linspace(0, 1, len(c)); w = sm(0.1, 0.6, u) if down else 1 - sm(0.3, 0.9, u)
    R = Rot.from_euler('y', (fix * (1 - w))[:, None]).as_matrix(); P = {k: app(R, v) for k, v in c.P.items()}
    c = Clip({k: R @ v for k, v in c.W.items()}, P['hips'], P, c.fps, c.grip)
    c = c.warp(warp, 30) if warp else c.warp([(0, 0), (dur, c.dur)], 30)
    X = conv(c, key, free=True, floor=fl, head=0.0, **kw)
    put(name, X, c.dur)


reg('knockdown', fall, 'u:Hit_Knockback', 0, 0.83, 1.0, keep=0.4, grip=0.3)
reg('knockdown2', fall, 'c:90_18', 0.55, 2.2, 1.0, warp=[(0, 0), (0.6, 0.6), (1.0, 1.65)])
reg('ko', fall, 'u:Death01', 0.15, 2.3, 1.3, keep=0.4, grip=0.3)
reg('slip', fall, 'c:90_17', 2.6, 4.6, 1.2)
reg('getup', fall, 'u:LayToIdle', 0, 1.53, 1.4, down=False, keep=0.3, grip=0.3)
reg('getup2', fall, 'c:140_08', 1.2, 5.6, 1.4, down=False)


def tumble(name, key, t0, t1, dur):
    c = get(key); fl = floor_of(c); c = face(get(c, t0, t1), 0); c = centre(c, 0, 0.0); c = c.warp([(0, 0), (dur, c.dur)], 30)
    put(name, conv(c, key, free=True, floor=fl, head=0.0, grip=0.6), c.dur)


reg('roll', tumble, 'u:Roll', 0.1, 1.3, 0.7)

# ------------------------------------------------------------------ gestures and actions
G = dict(fps=20, keep=0.4, lim=dict(yaw=0.5, roll=0.25, drift=0.15))
reg('shrug', once, 'rb:m_gestic_shrug_02', 0.7, 3.0, amp={'arms': 1.5, 'torso': 1.6, 'head': 1.5}, shrug=2.0, **G)
reg('nod', once, 'rb:m_gestic_listen_accept_02', cut=True, amp={'head': 1.8, 'torso': 1.5}, **G)
reg('nod2', once, 'rb:f_gestic_listen_accept_01', cut=True, amp={'head': 1.8, 'torso': 1.5}, **G)
reg('no', once, 'rb:m_gestic_listen_deny_01', cut=True, amp={'head': 1.6, 'torso': 1.5}, **G)
reg('no2', once, 'rb:f_gestic_listen_deny_01', cut=True, amp={'head': 1.6, 'torso': 1.5}, **G)
reg('wave', once, 'rb:m_wave_01', 0.3, 2.4, grip=0.1, **G)
reg('wave2', once, 'rb:m_wave_02', 0.6, 5.4, grip=0.1, **G)
reg('waveF', once, 'rb:f_wave_01', cut=True, grip=0.1, **G)
reg('present', once, 'rb:m_gestic_presentation_right_01', 1.5, 5.0, grip=0.1, amp={'arms': 1.3, 'torso': 1.4}, **G)
reg('presentF', once, 'rb:f_gestic_presentation_right_01', 2.5, 6.5, grip=0.1, amp={'arms': 1.3, 'torso': 1.4}, **G)
reg('cheerup', once, 'rb:m_cheer_04', 0.3, 4.6, grip=0.9, fps=24, keep=0.4)
reg('cheerup2', once, 'rb:m_cheer_02', 0.1, 3.2, grip=0.9, fps=24, keep=0.4)
reg('cheerupF', once, 'rb:f_cheer_04', 1.0, 5.2, grip=0.6, fps=24, keep=0.4)
# Snow White's war cry: the arms fling wide while the body stays tall. The open pose is stretched to carry a shouted line.
def warcry(X):
    for n in ('nx', 'ny', 'nz'): X[:, I[n]] = soft(X[:, I[n]] - X[0, I[n]], 0.12)
    for n in ('hx', 'hz'): X[:, I[n]] *= 0.3
    X[:, I['hy']] = np.maximum(X[:, I['hy']], -0.04)
    for sd in 'LR': X[:, I['az' + sd]] = np.maximum(X[:, I['az' + sd]], 0.05) + 0.12
WC = dict(fps=24, keep=0.15, grip=0.5, head=0.0, wrist=0.0, twist=0.0, shrug=0.5, post=warcry, facing=None, lim=dict(yaw=0.2, lean=0.15, roll=0.1, drift=0.05))
reg('warcry', lambda n: once(n, face(get('c:19_10', 11.6, 12.9)), warp=[(0, 0), (0.35, 0.42), (1.35, 0.85), (1.8, 1.3)], **WC))
reg('pump', once, 'rb:m_cheer_05', 3.2, 5.6, grip=1.0, fps=24, keep=0.4, amp=BIG)
reg('pump2', once, 'rb:m_cheer_03', 0.5, 3.2, grip=1.0, fps=24, keep=0.4, amp={'arms': 1.6, 'torso': 1.8, 'head': 1.5, 'hips': 1.5})
reg('victory2', once, 'c:142_09', 12.0, 14.6, grip=1.0, fps=24, keep=0.3, turn=0.5, facing=30, lim=dict(yaw=0.5))
reg('look', once, 'rb:m_idle_look_around_01', cut=True, amp={'head': 1.3, 'torso': 1.4}, **{**G, 'lim': dict(yaw=0.6, roll=0.2, feet=0.15)})
reg('look2', once, 'rb:m_idle_look_around_02', cut=True, amp={'head': 1.3, 'torso': 1.4}, **{**G, 'lim': dict(yaw=0.6, roll=0.2, feet=0.15)})
reg('lookF', once, 'rb:f_idle_look_around_01', cut=True, amp={'head': 1.3, 'torso': 1.4}, **G)
reg('scratch', once, 'rb:m_idle_scratch_head_01', 0.4, 4.2, **G)
reg('scratchF', once, 'rb:f_idle_scratch_head_01', cut=True, **G)
reg('cough', once, 'rb:m_idle_cough_01', 0.4, 2.8, amp={'torso': 1.8, 'head': 1.5}, grip=0.9, **G)
reg('yawn', once, 'rb:m_idle_stretch_arms_01', 0.4, 5.4, **G)
reg('yawn2', once, 'c:143_30', 0.2, 3.0, **G)
reg('yawnF', once, 'rb:f_idle_stretch_arms_01', cut=True, **G)
reg('hair', once, 'rb:f_idle_touch_hair_01', 0.3, 4.0, **G)
reg('touchface', once, 'rb:m_idle_touch_face_01', cut=True, **G)
reg('touchfaceF', once, 'rb:f_idle_touch_face_01', cut=True, **G)
reg('dust', once, 'rb:m_idle_dust_01', 0.5, 4.5, **G)
reg('shake', once, 'rb:m_idle_shake_arms_01', 0.3, 3.2, **G)
reg('neckroll', once, 'rb:m_idle_roll_head_01', cut=True, **G)
reg('drink', once, 'rb:m_drink_drinking', 3.0, 11.0, grip=(0.3, 0.8), fps=15, keep=0.4)
reg('eat', once, 'u:Consume', facing=None, keep=1, fps=24, grip=(0.3, 0.7))
LG = dict(fps=20, keep=0.4, lim=dict(ref='mean', centre_lean=0.15, centre_yaw=0.15, yaw=0.3, lean=0.35, roll=0.18, head=0.4, drift=0.08, bob=0.06, feet=0.06))
reg('laugh', once, 'rb:m_gestic_laugh_extreme', 0.8, 3.8, amp=1.1, **LG)
reg('laughB', once, 'rb:m_gestic_laugh_extreme', 9.6, 12.6, amp=1.1, **LG)
reg('laughF', once, 'rb:f_gestic_laugh_extreme', 7.6, 10.6, amp=1.1, **LG)
reg('startle', once, 'c:120_15', 6.0, 7.4, fps=24, keep=0.4, grip=0.1, turn=0.4)
reg('bow', once, 'c:111_02', 0.8, 3.1, **G)
reg('bow2', once, 'c:113_02', 0.3, 2.9, **G)
reg('curtsy', once, 'c:113_03', 0.4, 2.8, grip=0.5, **G)
reg('highfive', once, 'c:141_22', 0.3, 1.6, grip=0.1, fps=24, keep=0.3, meta={'h': 0.55})
reg('handshake', once, 'c:141_23', 0.4, 2.0, grip=(0.3, 0.6), **G)
reg('use', once, 'u:Interact', 0.1, 1.6, facing=None, keep=1, fps=24)
reg('take', once, 'u:PickUp_Table', facing=None, keep=1, fps=24)
reg('open', once, 'u:Chest_Open', facing=None, keep=0.6, fps=24)
reg('pickup', once, 'c:26_09', 0.8, 3.8, fps=24, keep=0.4)
reg('lift', once, A2 + 'A5_PickUpBox', 1.4, 4.8, fps=24, keep=0.4, grip=0.7)
reg('sitdown', once, 'u:Sitting_Enter', facing=None, at=-1, keep=0.5, fps=24)
reg('standup', once, 'u:Sitting_Exit', facing=None, at=0, keep=0.5, fps=24)
reg('cast', lambda n: once(n, src('u:Spell_Simple_Enter').then(src('u:Spell_Simple_Shoot')).then(src('u:Spell_Simple_Exit')), facing=None, keep=1, fps=24, grip=0.1))
reg('land', once, 'u:Jump_Land', 0, 0.8, facing=None, keep=0.5, fps=30, head=0.0)
reg('landhard', once, 'u:NinjaJump_Land', 0, 1.1, facing=None, keep=0.5, fps=30, head=0.0)
reg('jump', once, 'u:Jump_Start', 0.05, 0.7, facing=None, keep=0.3, fps=30, head=0.0)
reg('air', loop, 'u:Jump_Loop', fps=15, facing=None, look=None, keep=1, head=0.0, floor=None)
reg('stop', once, 'rb:m_run_stop', fps=30, keep=0.0, head=0.0)
reg('stop2', once, 'rb:m_walk_stop', fps=24, keep=0.0, head=0.0)
reg('start', once, 'rb:m_run_start', fps=30, keep=0.0, head=0.0)
reg('start2', once, 'rb:m_walk_start', fps=24, keep=0.0, head=0.0)
reg('stopF', once, 'rb:f_run_stop', fps=30, keep=0.0, head=0.0)
reg('stop2F', once, 'rb:f_walk_stop', fps=24, keep=0.0, head=0.0)
