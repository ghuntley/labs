"""Held stances."""
from perform import *

def late(n, a=1.0): return f'{n}@{a}:'
calm = lambda c: steady(c, .4)

# ------------------------------------------------------------------ standing
def guarding(c):
    c = widen(c, .05); c = spine(c, -.06)
    return look(c, -.04)
loop('guard', 'rb:m_idle_neutral_04', 8, fps=10, post_fn=guarding, fade=1)
loop('guard_2', 'rb:m_idle_neutral_08', 8, fps=10, post_fn=guarding, fade=1)
loop('guard_3', 'guardpole.3', 5, fps=10, post_fn=guarding, fade=1)

def cowering(c):
    c = sinkby(steady(c, .45), .12)
    c = spine(c, 0, shake(c, 9, .012))
    for s in 'LR': c = hands_on(c, s, [.13, -.02, .1], [-.4, .8, -.4], [-.6, -.5, -.5], .7, skull)
    return c
loop('cower', late('cower.1'), 3.4, g=.4, post_fn=cowering, fps=20)
loop('cower_2', late('cower.3'), 3.4, g=.4, post_fn=lambda c: cowering(sinkby(c, .08)), fps=20)
loop('cower_3', late('cower.2'), 3.4, g=.4, post_fn=lambda c: cowering(upright(c, .3)), fps=20)

def struggling(c):
    c = amp(steady(c, .45), 1.5, TRUNK + HEAD)
    y = heading(c, 'chest2'); y = (y - y.mean()); y = y / max(.05, np.abs(y).max())
    c = spine(c, .05, .35 * y)
    c = pose_arm(c, 'L', np.stack([.25 + 0 * y, -.3 + .08 * y, .1 + .15 * y], 1), .6)
    c = pose_arm(c, 'R', np.stack([.25 + 0 * y, -.3 - .08 * y, .1 - .15 * y], 1), .6)
    return c
loop('struggle', late('struggle.2', .5), 3, g=.8, post_fn=lambda c: struggling(upright(c, .5)), fps=24, fade=.4)
loop('struggle_2', late('struggle.4', .5), 3, g=.8, post_fn=struggling, fps=24, fade=.4)

def straining(c):
    k = surge(c); c = amp(steady(c, .4), 1.3, TRUNK)
    c = spine(c, .3 + .12 * k); c = look(c, -.3); c = sinkby(c, .12, 1, .08); c = sinkby(c, 0, k, .05)
    c = stance(c, .1, .28)
    return pose_arms(c, np.stack([.2 + 0 * k, -.28 + 0 * k, -.22 - .05 * k], 1), .85)
loop('held_back', late('heldback.2', .5), 3.5, g=1, post_fn=straining, fps=20, fade=.4)

def hauling(c, amt=1.):
    k = surge(c); c = steady(c, .4); c = upright(c, .7)
    c = tilt(c, -.3 - .1 * k * amt); c = look(c, .3)
    c = sinkby(c, .16, 1, -.15); c = sinkby(c, .02, k, -.08 * amt)
    c = stance(c, .08, .25)
    c = pose_arm(c, 'L', np.stack([-.12 + 0 * k, -.12 + 0 * k, .52 - .08 * k], 1), .9)
    c = pose_arm(c, 'R', np.stack([-.12 + 0 * k, -.18 + 0 * k, .4 - .08 * k], 1), .9)
    return palms(c, [0, 0, 1], [-1, 0, 0], .8)
loop('pull', late('pull.1', .5), 3.5, g=1, post_fn=hauling, fps=20, fade=.4)
loop('pull_2', late('pull.5', .5), 3.5, g=1, post_fn=hauling, fps=20, fade=.4)
def tugging(c):
    k = surge(c); c = hauling(c, 1.5)
    return pose_arms(c, np.stack([-.08 + 0 * k, -.15 + 0 * k, .46 - .1 * k], 1), .9)
loop('tug', late('tug.2', .3), 3, g=1, post_fn=tugging, fps=24, fade=.4)

loop('shiver', late('shiver.0'), 3.4, g=.5, kt=1.2, post_fn=lambda c: spine(shrug(steady(c, .4), .15), 0, shake(c, 8, .02)), fps=24)
loop('shiver_2', late('shiver.1'), 3.4, g=.5, kt=1.2, post_fn=lambda c: spine(shrug(steady(c, .4), .15), 0, shake(c, 8, .02)), fps=24)
def crying(c):
    c = tame(c, .4)
    for s in 'LR': c = hands_on(c, s, [.07, -.12, .13], [-.2, 1, -.1], [0, 0, -1], .8, skull)
    return c
loop('cry', late('cry.1'), 3.4, g=.3, post_fn=crying)
loop('plead', late('plead.2', .6), 2.8, g=.3, k=1.3, kt=1.3, post_fn=lambda c: palms(pose_arms(steady(c, .35), (-.16, -.12, .3), .6), [0, 1, .3], [-1, 0, 0], .8))
loop('wave_loop', late('wave2.3'), 3.2, one=True, g=.05, fps=20, fade=.4)
laughing = lambda c: tame(tame(c, .35), .3, TRUNK)
loop('laugh_loop', late('laughloop.0'), 4, post_fn=laughing, fps=20)
loop('laugh_loop_2', late('laughloop.3'), 4, post_fn=laughing, fps=20)
loop('laugh_loop_3', late('laughloop.4'), 4, post_fn=laughing, fps=20)
loop('sing', late('sing.2'), 4, g=.15, post_fn=calm)
loop('search', late('search.2'), 3.4, one=True, g=.05, post_fn=lambda c: hands_on(c, 'R', [.1, .06, .13], [-1, 0, .2], [0, -1, 0], .8, skull))
loop('hands_hips', late('handships.3'), 4, g=.35, fps=10, fade=.8)
loop('hands_hips_2', late('handships.0'), 4, g=.35, fps=10, fade=.8)
loop('folded', late('crossed.0'), 4, g=.4, fps=10, fade=.8)
loop('stir', 'pm:cmu-79-13@2:9', 4, g=.8, post_fn=lambda c: steady(c, .4))
loop('scrub', late('scrub.3'), 3.4, g=.4, post_fn=lambda c: tame(c, .5))
def kneeling(c):
    c = refit(c, root=c.root * [1, 0, 1] + [0, .56, 0])
    c = ik(c, 'legL', [.16, .095, .4], pole=[.1, .5, 1]); c = ik(c, 'legR', [-.14, .1, -.42], pole=[0, -1, .6])
    W = dict(c.W); W['footL'] = W['toeL'] = np.repeat(ry(.15), len(c), 0); W['footR'] = W['toeR'] = np.repeat(rx(1.1), len(c), 0); c = refit(c, W)
    return ik(c, 'armL', c.P['shinL'] + [0, .1, -.04], .9)
loop('kneel', late('kneel.0'), 3.4, fps=10, post_fn=kneeling)

# ------------------------------------------------------------------ on the floor
loop('sit_ground', late('sitground.5'), 4, fps=10, fade=.8, kt=1.5)
loop('sit_ground_2', late('sitground.4'), 4, fps=10, fade=.8, kt=1.5)
loop('lie', late('lie.2'), 4, fps=10, fade=.8)
loop('lie_2', late('lie.0'), 4, fps=10, fade=.8)
loop('sleep', late('sleep.1'), 4, fps=10, fade=.8, post_fn=lambda c: look(spine(c, shake(c, .25, .04)), 0, .3))
loop('lie_front', late('liefront.3'), 4, fps=10, fade=.8)

# ------------------------------------------------------------------ restlessness laid over authored poses
loop('life_calm', 'rb:m_sit_chair_breathe_01@1:9', 6, fps=10, fade=1)
loop('life_sit', 'rb:m_sit_chair_idle_waiting_01@1:9', 6, fps=10, fade=1)
loop('life_fret', 'rb:m_sit_chair_idle_nervous_01@1:9', 6, fps=12, fade=1)
loop('life_stand', 'rb:m_idle_neutral_06@1:9', 6, fps=10, fade=1)
loop('life_tense', 'rb:m_idle_angry_02@1:8', 5, fps=12, fade=.8)
loop('life_work', late('holdup.1', .5), 3, fps=15)
loop('life_carry', late('carry.0', .5), 3.5, fps=12)
loop('life_music', late('accordion.2', .5), 3.5, fps=20, fade=.4)
loop('life_ride', late('ride.3', .5), 3.5, fps=15)
