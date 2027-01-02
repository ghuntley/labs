"""Gestures and everyday actions."""
from perform import *

POINT, OPEN, FIST, SOFT = (.05, 1.), .1, 1., .25
E_ = lambda c: envl(c, c.dur * .22, c.dur * .25)
soft = lambda k=.35: (lambda c, h: tame(c, k))
shrugging = lambda c, h: shrug(palm(palm(c, 'L', [.6, .1, .8], [0, 1, 0], E_(c) * .7), 'R', [-.6, .1, .8], [0, 1, 0], E_(c) * .7), .12, E_(c))

# ------------------------------------------------------------------ gestures
act('point', 'point.0', fwd(), held=True, one=True, gr=POINT, kt=1.4)
act('point_2', 'point2.2', fwd(), held=True, one=True, gr=POINT, kt=1.3)
act('beckon', 'beckon.3', up(), held=True, one=True, gr=.3, k=1.1)
act('beckon_2', 'beckon.0', up(), held=True, one=True, gr=.3)
act('dismiss', 'dismiss.1', up(), one=True, gr=.2, kt=1.4)
act('dismiss_2', 'dismiss2.5', fast(), one=True, gr=.2, kt=1.4, pre=.6)
gasp = lambda c, h: hands_on(hands_on(c, 'L', [.09, -.13, .1], [-.4, 1, -.1], [0, 0, -1], E_(c)), 'R', [.09, -.14, .11], [-.4, 1, -.1], [0, 0, -1], E_(c))
act('gasp', 'gasp.4', both(near), held=True, g=.15, kt=1.3, post_fn=gasp)
act('gasp_2', 'gasp.1', both(near), held=True, g=.15, kt=1.5, post_fn=gasp)
act('laugh', 'laugh2.0@0.3:3.3', even=True, post_fn=lambda c, h: tame(tame(c, .3), .3, TRUNK))
act('laugh_2', '~laugh.3@0.2:2.8', even=True, post_fn=lambda c, h: tame(tame(c, .3), .28, TRUNK))
act('laughF', 'laugh2.5@0.3:3.3', even=True, one=True, post_fn=lambda c, h: hands_on(spine(tame(c, .3), .12 * E_(c) + shake(c, 5, .04, E_(c))), 'R', [.06, -.12, .1], [-.4, 1, -.1], [0, 0, -1], E_(c) * .8))
act('laugh_2F', '~laugh2.0@0.5:3.5', even=True, post_fn=lambda c, h: tame(tame(c, .3), .25, TRUNK))
act('fist_pump', 'fistpump.0', up(), one=True, g=FIST)
act('fist_pump_2', 'fistpump.3', up(), one=True, g=FIST)
act('hands_out', 'handsout.3', both(away), held=True, g=OPEN, post_fn=lambda c, h: palm(palm(c, 'L', [.4, .1, 1], [0, 1, 0], E_(c) * .7), 'R', [-.4, .1, 1], [0, 1, 0], E_(c) * .7))
act('shrug', 'shrug.1', both(away), held=True, g=OPEN, k=1.1, kt=1.5, post_fn=shrugging)
act('shrug_2', 'rb:m_gestic_shrug_02@0.6:3.2', both(away), held=True, k=1.15)
act('shrugF', 'rb:f_gestic_shrug_01', both(away), held=True, k=1.15)
fp = lambda c, h: hands_on(c, 'R', [.05, -.1, .15], [-.3, 1, -.2], [0, 0, -1], E_(c) * .85, skull)
act('facepalm', 'facepalm.3', near(to=skull), held=True, one=True, gr=.15, post_fn=fp)
act('facepalm_2', 'facepalm.4', near(to=skull), held=True, one=True, gr=.15, post_fn=fp)
flx = lambda c, h: onto(onto(c, 'L', c.P['armL'] + [.3, .24, .05], E_(c) * .7), 'R', c.P['armR'] + [-.3, .24, .05], E_(c) * .7)
act('flex', 'flex.2', both(up), held=True, g=FIST, post_fn=flx)
act('flex_2', 'flex.3', both(up), held=True, g=FIST, post_fn=flx)
act('wave', 'wave.1', up(), held=True, one=True, gr=.05)
act('waveF', 'rb:f_wave_01', up(), held=True, one=True)
scr = lambda c, h: hands_on(c, 'R', [.15, .0, .03], [-.5, .8, -.2], [-1, -.3, 0], E_(c) * .7, skull)
act('scratch', 'rb:m_idle_scratch_head_01@0.5:4', near(to=skull), held=True, one=True, post_fn=scr)
act('scratchF', 'rb:f_idle_scratch_head_01', near(to=skull), held=True, one=True, post_fn=scr)
act('fix_hair', 'rb:m_idle_touch_hair_01', near(to=skull), held=True, one=True)
act('fix_hairF', 'rb:f_idle_touch_hair_01', near(to=skull), held=True, one=True)
act('yawn', 'rb:m_idle_yawn_01@1.2:6.5', both(up), held=True, pace=2)
act('yawnF', 'rb:f_idle_yawn_01', both(up), held=True, pace=2)
act('stretch', 'stretch.3', both(up), held=True, g=.6)
act('stretchF', 'rb:f_idle_stretch_arms_01', both(up), held=True, pace=2)
act('wipe_face', 'wipe.2', near(), held=True, one=True, gr=.3)
act('cover_ears', 'ears.3', both(lambda s: near(s, skull)), held=True, g=.1, post_fn=lambda c, h: shrug(hands_on(hands_on(c, 'L', [.14, -.09, .04], [0, 1, -.3], [-1, 0, 0], E_(c), skull), 'R', [.14, -.09, .04], [0, 1, -.3], [-1, 0, 0], E_(c), skull), .15, E_(c)))
act('cover_mouth', 'gasp.3', both(near), held=True, g=.1, post_fn=lambda c, h: hands_on(c, 'R', [.08, -.08, .1], [-.8, .6, 0], [0, 0, -1], E_(c)))
act('blow_kiss', 'blowkiss.2', fwd(), one=True, gr=.1, pre=1.2)
act('clutch', 'clutch.3', both(up), held=True, g=.8)
act('present', 'present.0', side(), held=True, one=True, gr=.05)
act('presentF', 'rb:f_gestic_presentation_right_01', away(), held=True, one=True)
act('eat', 'eat.1', near(), one=True, gr=.6, post_fn=lambda c, h: hands_on(c, 'R', [.06, -.1, .12], [-.4, .7, -.6], [-.6, 0, -.8], around(c, h, .4, .5)))
act('snap', 'snap.2', up(), one=True, gr=.6)
act('scoff', 'scoff.0', turn, one=True, kt=.8, post_fn=lambda c, h: look(spine(tame(c, .4), -.08 * E_(c), -.15 * E_(c)), -.15 * E_(c), -.3 * E_(c)))
act('nod', 'nod.2', nodp, pre=.5, post=.6)
act('nod_2', 'rb:m_gestic_listen_accept_02', nodp, kt=1.3)
act('shake_head', 'rb:m_gestic_listen_deny_01@0.3:2.3', even=True, kt=1.2)
act('shake_headF', 'rb:f_gestic_listen_deny_01', turn, kt=1.2)
act('look_around', 'rb:m_idle_look_around_01@0.3:4.3', even=True, kt=1.2)
act('look_aroundF', 'rb:f_idle_look_around_01', turn, pre=1.5, post=2)
def sighing(c, h):
    k = keys(c, (0, 0), (.5, 1), (1.1, -1), (1.6, -.3))
    return look(spine(shrug(c, .18, np.maximum(k, -.3)), -.1 * k), -.15 * k)
act('sigh', 'rb:m_idle_breathe_01', even=True, post_fn=sighing)

# ------------------------------------------------------------------ actions
def flinch(c, h, dz=-.1, lean_=-.12, arms=(.18, -.02, .3), w=.5):
    e = envl(c, .12, .3); c = tame(level(c, .5), .35)
    c = spine(shrug(c, .15, e), lean_ * e); c = sinkby(c, .05, e, dz)
    return palms(pose_arms(c, arms, e * w), [0, 1, .2], [0, 0, 1], e * .6)
act('startle', 'x_startle.4', first(both(up)), g=.1, pre=.3, post_fn=flinch)
act('startle_2', 'x_startle.0', rise, g=.1, pre=.4, post_fn=lambda c, h: palms(pose_arms(level(c, .6), (.2, 0, .25), envl(c, .1, .3) * .5), [0, 1, .2], [0, 0, 1], .6))
act('recoil', 'x_recoil.3', first(both(up)), g=.1, pre=.3, post_fn=lambda c, h: look(flinch(c, h, -.14, -.22, (.1, -.08, .36), .6), 0, -.3 * envl(c, .12, .3)))
act('recoil_2', 'x_recoil.0', first(both(up)), g=.1, pre=.3, post_fn=lambda c, h: spine(flinch(c, h, -.14, -.22, (.1, -.08, .36), .6), 0, -.25 * envl(c, .12, .3)))
act('hop', 'hop.3', rise, pre=.45, post=.5)
act('hop_2', 'hop.0', rise, pre=.45, post=.5)
act('pick_up', 'pickup.0', low(), one=True, pace=1.8, post_fn=lambda c, h: close(c, h))
act('pick_up_2', 'pm:cmu-111-17', low(), one=True, pace=1.8, post_fn=lambda c, h: close(c, h))
act('put_down', 'putdown.0', both(low), pace=1.8, post_fn=lambda c, h: close(c, h, .6, .2, 'LR'))
offer = lambda c, h, n: palms(pose_arm(spine(c, .1 * around(c, h, .4, .5)), 'R', (-.05, -.22, .48), around(c, h, .4, .5) * .7), [0, 0, 1], n, around(c, h, .4, .5) * .8, 'R')
act('give', 'x_give.0', fwd(), one=True, post_fn=lambda c, h: close(offer(c, h, [0, 1, 0]), h, .5, .1))
act('take', 'x_give.1', fwd(), one=True, post_fn=lambda c, h: close(offer(c, h, [0, -1, 0]), h, .1, .7))
act('tag', 'x_give.1', fwd(), one=True, gr=.05, pre=.5, post=.5, post_fn=lambda c, h: palms(c, [0, 1, .3], [0, 0, 1], around(c, h) * .8, 'R'))
act('pluck', 'x_give.0', fwd(), one=True, gl=.7, post_fn=lambda c, h: close(look(pose_arm(c, 'L', (-.12, -.25, .3), envl(c)), .25 * envl(c)), h, .2, .8))


def grabbing(c, h):
    e = envl(c, .1, .2); off = keys(c, (0, (.1, -.25, .25)), (h, (.02, -.15, .52)), (h + .15, (-.08, -.18, .42)), (c.dur, (-.05, -.25, .35)))
    return close(palms(pose_arms(lunge(c, h, .15, -.08), off, e * .7), [0, 0, 1], [-1, 0, 0], e * .7), h, .1, 1, 'LR')
act('grab', 'grab.4', both(fwd), post_fn=grabbing)
act('grab_2', 'grab.5', both(fwd), post_fn=grabbing)
def tossing(c, h):
    e = envl(c, .08, .25)
    off = keys(c, (0, (.05, .1, .25)), (h * .7, (.05, .42, -.12)), (h, (0, .2, .48)), (h + .2, (0, -.15, .45)), (c.dur, (.05, -.4, .2)))
    k = keys(c, (0, 0), (h * .7, -1), (h + .1, 1), (c.dur, 0))
    c = sinkby(spine(tame(c, .3, TRUNK), .3 * k), .08, e, 0); c = sinkby(c, 0, np.maximum(k, 0), .12)
    return close(pose_arms(c, off, e * .85), h, .7, .05, 'LR')
act('toss', 'toss.5', both(release), pre=.7, post=.6, post_fn=tossing)
act('toss_2', 'toss.1', both(release), pre=.7, post=.6, post_fn=tossing)
act('lift', 'lift.0', both(up), g=.8, pace=2)
def swatting(c, h):
    e = envl(c, .1, .2); k = keys(c, (0, 0), (h * .6, -1), (h + .1, 1), (c.dur, .3))
    off = keys(c, (0, (.2, -.2, .25)), (h * .6, (.4, .1, .2)), (h, (.1, .05, .5)), (h + .15, (-.3, -.15, .35)), (c.dur, (.05, -.4, .15)))
    return pose_arm(spine(c, 0, .35 * k), 'R', off, e * .85)
act('swat', 'swat.0', fast(), one=True, gr=.05, post_fn=swatting)
act('high_five', 'highfive.0', up(), one=True, gr=0, post_fn=lambda c, h: palms(c, [0, 1, .2], [0, 0, 1], around(c, h) * .8, 'R'))
act('bow', 'bow.1', bend, pace=1.6, g=.15)
act('bow_2', 'bow.3', bend, pace=1.6, g=.15)
def curtsying(c, h):
    e = envl(c, .4, .45); c = amp(c, .35, ['hips'] + TRUNK + HEAD, ref=0); c = look(spine(c, .1 * e), .2 * e)
    return pose_arms(c, (.28, -.42, .08), e * .8)
act('curtsy', 'x_curtsy.2', sink, pace=2, g=.5, post_fn=curtsying)
act('celebrate', 'celebrate.2', even=True, g=FIST)
act('celebrate_2', 'celebrate.0', even=True, g=FIST)
act('tantrum', 'tantrum.2', even=True, g=FIST)


def stomping(c, h):
    c = tame(level(c, .5), .3); e = envl(c, .1, .2)
    c = pose_arms(c, (.25, -.35, .12), e * .6)
    s = 'L' if c.P['footL'][:, 1].max() > c.P['footR'][:, 1].max() else 'R'
    c = ik(c, 'leg' + s, c.P['foot' + s] + [0, .12, .05], around(c, h - .12, .25, .14))
    return lunge(spine(c, .2 * around(c, h + .05, .1, .35)), h + .05, 0, -.08, .08, .35)
act('stomp_once', 'stomp2.0', lands(), g=FIST, pre=.7, post=.6, post_fn=lambda c, h: lunge(pose_arms(amp(tame(level(c, .5), .3), .6, LEGS, ref=0), (.25, -.35, .12), .6), h + .05, 0, -.08, .08, .35))
act('stomp_once_2', 'stomp.1', lands(), g=FIST, pre=.6, post=.6, post_fn=stomping)


def yanking(c, h):
    k = ramp(c, h - .05, h + .15); e = envl(c, .15, .25)
    c = tame(level(c, .5), .35); c = spine(c, (.15 - .45 * k) * e); c = sinkby(c, .1, e, .08)
    c = sinkby(c, 0, k * e, -.28)
    off = keys(c, (0, (-.08, -.3, .35)), (h - .1, (-.1, -.22, .52)), (h + .15, (-.08, -.12, .22)), (c.dur, (-.05, -.25, .25)))
    return palms(pose_arms(c, off, e * .75), [0, 0, 1], [-1, 0, 0], e * .7)
act('yank', 'x_yank.3', both(pullback), g=FIST, pre=1.0, post=.7, post_fn=yanking)
act('yank_2', 'x_yank.0', both(pullback), g=FIST, pre=1.0, post=.7, post_fn=yanking)

act('shush', 'shush.3', near(), held=True, one=True, gr=POINT, post_fn=lambda c, h: hands_on(c, 'R', [.03, -.13, .1], [0, 1, -.1], [-1, 0, 0], E_(c)))
act('whistle', 'whistle.3', both(near), held=True, g=(.1, .6), post_fn=lambda c, h: touch(touch(tame(c, .15, TRUNK), 'L', [.08, -.1, .12], E_(c)), 'R', [.08, -.1, .12], E_(c)))
act('blow', 'blow.1', bend, pre=.8, post=1.2, post_fn=lambda c, h: hands_on(spine(tame(c, .4), keys(c, (0, 0), (h * .8, -.12), (h + .2, .25), (c.dur, 0))), 'R', [.04, -.16, .14], [0, 0, -1], [0, 1, 0], envl(c) * .8))
act('trip', 'trip.1', bend, keep=.4, most=.5, pace=1.8, post_fn=lambda c, h: home(c, .4))


@custom('spin')
def _():
    c = prep('x_spin.1', keep=.3); y = heading(c); y = np.abs(y - y[0])
    a, b = np.argmax(y > .15) / 30, np.argmax(y > y[-1] - .15) / 30
    c = fit(c.sec(max(0, a - .2), min(c.dur, b + .2)), 1.0); y = heading(c); tot = y[-1] - y[0]
    fix = (np.sign(tot) * 6.2832 - tot) * np.clip((y - y[0]) / tot, 0, 1); R_ = ry(fix)
    put('spin', refit(c, {k: R_ @ v for k, v in c.W.items()}, np.einsum('fij,fj->fi', R_, c.root)))

