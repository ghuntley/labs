"""Reactions, falls and getting back up."""
from brawl import *


def jolt(c, t, p=0, y=0, r=0, hp=0, hy=0, dz=0., dx=0., dy=0., out=.6):
    """Sharpen the first instant of a reaction."""
    e = ramp(c, 0, t) * (1 - ramp(c, t * 1.3, c.dur * (.4 + out))); e2 = ramp(c, t * .3, t * 1.4) * (1 - ramp(c, t * 1.6, c.dur))
    F = [c.P['foot' + s].copy() for s in 'LR']
    c = refit(c, root=c.root + np.outer(e, [dx, -dy, dz])); c = ik(ik(c, 'legL', F[0]), 'legR', F[1])
    return look(spine(c, p * e, y * e, r * e), hp * e2, hy * e2, r * e2)


# ------------------------------------------------------------------ struck from the front
react('hit_head', 'x_hit.4', k=.8, span=.9, like='hit', post_fn=lambda c, t: jolt(c, t, -.1, hp=-.15, dz=-.06))
react('hit_head_2', 'x_hit.0', k=.6, span=.9, like='hit', post_fn=lambda c, t: jolt(c, t, -.1, hp=-.1, dz=-.06))
react('hit_head_3', 'hitface.3', k=.8, span=.5, like='hit', post_fn=lambda c, t: jolt(c, t, -.1, hp=-.15, dz=-.06))
react('hit_side', 'x_hit.5', k=.6, span=.5, like='hit', post_fn=lambda c, t: jolt(c, t, 0, -.2, .1, hy=-.2, dx=-.05))
react('hit_side_2', '~x_hit.5', k=.6, span=.5, like='hit', post_fn=lambda c, t: jolt(c, t, 0, .2, -.1, hy=.2, dx=.05))
react('hit_side_3', 'x_hit.1', k=.8, span=.6, like='hit', post_fn=lambda c, t: jolt(c, t, -.1, -.25, .1, hy=-.3))
react('hit_gut', 'hitgut.0', k=.7, span=.8, like='hit', post_fn=lambda c, t: jolt(c, t, .1, hp=-.3, dz=-.06, dy=.05))
react('hit_gut_2', 'hitgut.2', k=.8, span=.8, like='hit', post_fn=lambda c, t: jolt(c, t, .1, hp=-.3, dz=-.06, dy=.05))
react('hit_chest', 'hitchest.0', k=.9, span=.6, like='hit', sig=lean, post_fn=lambda c, t: jolt(c, t, -.15, dz=-.08))
# from behind and from either side
react('hit_back', 'pm:push-0009', k=1.6, ka=1.5, span=1., like='hit', post_fn=lambda c, t: jolt(c, t, .25, hp=-.2, dz=.1))
react('hit_back_2', 'pm:push-0029', k=2, ka=1.5, span=1., like='hit', post_fn=lambda c, t: jolt(c, t, .25, .15, hp=-.2, dz=.1))
react('hit_left', 'pm:push-0001', k=1.5, ka=1.5, span=1., like='hit', post_fn=lambda c, t: jolt(c, t, 0, .2, -.3, dx=.1))
react('hit_right', 'pm:push-0005', k=1.5, ka=1.5, span=1., like='hit', post_fn=lambda c, t: jolt(c, t, 0, -.2, .3, dx=-.1))

# ------------------------------------------------------------------ reeling
flung = lambda c, t: arcs(jolt(c, t, -.35, hp=-.25, dz=-.15, dy=.06), (.6, .1, .6), .6 * ramp(c, 0, t) * (1 - ramp(c, t, c.dur * .8)))
react('hit_big', 'hitbig.7', at=.25, k=1, ka=1, span=1.3, keep=.25, post_fn=flung, lim=.45)
react('hit_big_2', 'hitbig.2', at=.25, k=1.4, ka=1, span=1.3, keep=.25, sig=lean, post_fn=flung, lim=.45)
react('hit_big_3', 'x_hit.6', at=.25, k=1.1, ka=1, span=1.1, keep=.35, post_fn=flung, lim=.45)
react('hit_big_4', 'x_hit.3', at=.25, k=1, ka=1, span=1.1, keep=.5, post_fn=flung, lim=.45)
react('stagger', 'hitbig.2', at=.2, k=1.5, ka=1.2, span=1.8, keep=.2, sig=lean, post_fn=flung, lim=.45)
react('stagger_2', 'hitbig.3', at=.2, k=1.4, ka=1.2, span=1.8, keep=.25, post_fn=flung, lim=.45)
react('stagger_3', '~hitbig.7', at=.2, k=1.1, ka=1, span=1.6, keep=.2, like='stagger', post_fn=flung, lim=.45)


def bonked(c, h):
    e = envl(c, .12, .25); k = ramp(c, 0, .08) * (1 - ramp(c, .1, .5))
    c = sinkby(tame(level(c, .5), .35), .15, k); c = spine(c, .1 * e, 0, shake(c, 1.5, .12, e)); c = look(c, .2 * k, 0, shake(c, 1.5, .2, e))
    for s in 'LR': c = hands_on(c, s, [.1, .1, .04], [-1, .2, 0], [0, -1, 0], e, skull)
    return c
act('bonk', 'x_bonk.1@0.8:2.6', even=True, g=.3, post_fn=bonked)


def reeling(c):
    c = tame(level(c, .4), .5); t = np.arange(len(c)) / len(c) * 6.283 * 2
    c = spine(c, .1 * np.sin(t), 0, .12 * np.cos(t)); c = look(c, .1 * np.sin(t + 1), 0, .2 * np.cos(t + 1))
    return hands_on(c, 'R', [.14, .02, .05], [-.3, 1, 0], [-1, 0, 0], .8, skull)
loop('dizzy', 'pm:cmu-137-15@5:12', 5, kt=1.6, k=1.3, keep=.5, most=.25, post_fn=reeling, fps=15)
loop('dizzy_2', 'x_dizzy.5@0.5:', 3.8, kt=1.5, post_fn=reeling, fps=15)


# ------------------------------------------------------------------ going down
def kicked(c, t, up=.35, air=0., bounce=.06, arms=.5):
    """Give a fall some slapstick: feet fly up, arms fling out, the body bounces once."""
    n = len(c); x = np.arange(n) / c.fps
    fly = np.sin(np.clip(x / t, 0, 1) * 3.14) ** .8; lag = np.sin(np.clip((x - t * .3) / (t * 1.3), 0, 1) * 3.14)
    b = np.sin(np.clip((x - t) / .22, 0, 1) * 3.14) * bounce
    c = refit(c, root=c.root + np.outer(fly * air + b, [0, 1, 0]))
    for s, g in (('L', 1.), ('R', .6)):
        c = ik(c, 'leg' + s, c.P['foot' + s] + [0, up * g, .1], lag, keep=False)
        c = ik(c, 'arm' + s, c.P['arm' + s] + [SIDE[s][0] * .35, .25, .25], fly * arms, keep=False)
    return c


def resting(c, t, src='x_knock.4'):
    """Let raised legs drop."""
    r = take(src); r = rest_on(place(align(r.cut(len(r) - 2)), -1)); r = still(r, 1, len(c))
    r = refit(r, root=np.concatenate([c.root[:, :1], r.root[:, 1:2], c.root[:, 2:]], 1))
    return blend(c, r, ramp(c, t + (c.dur - t) * .2, c.dur * .98))


fall('knockdown', 'x_knock.4', .45, .2, tip=.4, post_fn=lambda c, t: kicked(c, t, .2))
fall('knockdown_2', 'fallback.2', .45, .2, tip=.4, post_fn=lambda c, t: kicked(c, t, .25))
fall('knockdown_3', 'cmu:90_18', .45, .2, tip=.4, post_fn=lambda c, t: kicked(c, t, .3))
fall('knockdown_4', 'slip.5', .45, .2, tip=.4, like='knockdown', post_fn=lambda c, t: kicked(c, t, .1))
fall('knockdown_5', 'x_knock.1', .45, .2, tip=.4, like='knockdown', post_fn=lambda c, t: kicked(c, t, .15))
fall('knockdown_6', 'fallback.6', .45, .2, tip=.4, like='knockdown', post_fn=lambda c, t: kicked(c, t, .3, arms=.7))
fall('knockdown_front', 'fallfront.4', .55, .4, like='knockdown', post_fn=lambda c, t: kicked(c, t, .1, arms=0))
fall('knockdown_front_2', 'fallfront.0', .55, .4, like='knockdown', post_fn=lambda c, t: kicked(c, t, .1, arms=0))

def soaring(c, t, air=.5, up=.3, arms=.8):
    """Knocked flat in mid-air."""
    x = np.arange(len(c)) / c.fps; now = np.clip(-pitch(c, 'hips'), 0, 1.6)
    want = 1.35 * ramp(c, 0, t * .45); c = tilt(c, -np.maximum(0, want - now) * (1 - ramp(c, t * .8, t)))
    return kicked(c, t, up, air, .08, arms)
soar = soaring
fall('launched', 'x_knock.5', .8, .5, .6, .15, .3, post_fn=soar, tip=.3)
fall('launched_2', 'x_knock.0', .8, .5, .6, .15, .3, post_fn=soar, tip=.3)
fall('launched_3', 'x_knock.6', .8, .6, .6, .15, .3, post_fn=lambda c, t: soaring(c, t, .5, .2, .6), tip=.3)
# Carried through the air by the scene itself.
fall('launched_air', 'x_knock.5', .9, .5, .3, 0, .3, like='launched', post_fn=lambda c, t: soaring(c, t, 0), tip=.3)
fall('launched_air_2', 'x_knock.6', .9, .6, .3, 0, .3, like='launched', post_fn=lambda c, t: soaring(c, t, 0, .2, .6), tip=.3)
fall('launched_air_3', 'cmu:90_17@2.8:4.6', .9, .4, .3, 0, .3, like='launched', post_fn=lambda c, t: resting(kicked(c, t, 0, 0, .05, .3), t), tip=.3)


def slipping(c, t):
    """Feet shoot out, hang, and the back slaps down."""
    x = np.arange(len(c)) / c.fps; fly = np.sin(np.clip(x / t, 0, 1) * 3.14)
    c = kicked(c, t, .35, .2, .06, .9)
    for s in 'LR': c = ik(c, 'arm' + s, c.P['hand' + s] + np.outer(np.sin(x * 18 + SIDE[s][0]) * fly, [0, .15, 0]), 1, keep=False)
    return c
fall('slip', 'cmu:90_17@2.8:4.6', .45, .45, .9, .3, post_fn=lambda c, t: resting(kicked(c, t, 0, .1, .05, .4), t))
fall('slip_2', 'slip.5', .45, .4, .9, .3, post_fn=slipping)
fall('slip_3', 'cmu:90_18', .45, .4, .9, .3, post_fn=slipping)
fall('slammed', 'x_knock.1', .2, .1, .8, .2, post_fn=lambda c, t: kicked(c, t, .3, 0, .1, .5))
fall('collapse', 'collapse.3', .75, 1.3, .8, .4)
fall('collapse_2', 'collapse.1', .6, .25, .9, .4, tip=.4)
fall('collapse_3', 'fallfront.5', .7, .6, .9, .4)
fall('faint', 'collapse.1', .65, .3, .9, .4, tip=.45, post_fn=lambda c, t: hands_on(c, 'R', [.03, .08, .14], [-1, .2, 0], [0, .3, 1], 1 - ramp(c, t * .4, t * .7), skull))

# ------------------------------------------------------------------ lying out cold
def out_cold(c):
    c = above(rest_on(place(align(c), None, 1)))
    return spine(c, shake(c, .5, .03))
for i, s in enumerate(['x_ko.0', 'x_ko.3', 'x_ko.5', 'x_ko.1', 'x_kof.3', 'x_kof.1']):
    loop('ko' + (f'_{i + 1}' if i else ''), s + '@1:', 3, fps=8, fade=.8, f=0, post_fn=out_cold, lie='front' if 'kof' in s else 'back')

# ------------------------------------------------------------------ getting up
getup('get_up', 'g_getup2.9')
getup('get_up_2', 'g_getup2.8')
getup('get_up_3', 'g_getup4.5')
getup('get_up_4', 'g_getup3.3')
getup('get_up_5', 'g_getup4.7')
getup('get_up_front', 'g_getupf2.3')
getup('get_up_front_2', 'g_getupf.1')
