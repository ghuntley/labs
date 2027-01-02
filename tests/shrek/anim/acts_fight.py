"""Stances, strikes and defences."""
from brawl import *

GUARD = (.3, -.4, .5)
fin = lambda c: watch(settle_feet(c), .8)


# ------------------------------------------------------------------ stances
def grappling(c, arms=(.5, -.4, .6)):
    """A wrestler's crouch, moved by a boxer's bounce."""
    c = square(c, .6); c = place(c, None, .8); m = c.root - c.root.mean(0)
    c = footing(c, .1, .12, .1, 1.2, .6); c = twistby(c, 0, .15)
    for s in 'LR':
        off = np.array(arms) + np.stack([m[:, 0] * 2 * SIDE[s][0], m[:, 1] * 3, m[:, 2] * 2], 1)
        c = fist(arc(c, s, off, .9, (1, -.4, -.5)), s, (-1, -.3, 0))
    return fin(c)


def brawling(c):
    c = lower(ground(square(c, .35)), .04, .04)
    for s in 'LR': c = fist(arc(c, s, (.25, -.3 if s == 'L' else -.4, .6 if s == 'L' else .45), .5), s, (-1, -.2, 0))
    return fin(c)


def armed(c):
    c = footing(square(c, .4), .08, .2, .1, 1.2, .5); m = c.root - c.root.mean(0)
    c = arc(c, 'R', np.array([.35, -.5, .55]) + m * [0, 3, 2], .9)
    c = fist(arc(c, 'L', np.array([.2, -.35, .55]) + m * [0, 3, -2], .7), 'L', (-1, -.3, 0))
    return wield(fin(c), 'R', [-.1, .75, .65], [0, -.6, .8])


loop('brawlH', 'pm:accad-male2-e8-bounce@0.5:7', 5, g=.8, fps=20, f=0, post_fn=grappling)
loop('brawl_2H', '~pm:accad-male2-e8-bounce@1:7', 5, g=.8, fps=20, f=0, post_fn=lambda c: grappling(c, (.55, -.35, .55)))
loop('brawl', 'pm:accad-male2-e8-bounce@0.5:7', 5, g=1, fps=20, f=0, post_fn=brawling)
loop('brawl_2', '~pm:accad-male2-e8-bounce@1:7', 5, g=1, fps=20, f=0, post_fn=brawling)
loop('brawl_3', 'x_brawl.4@0.5:', 3.8, g=1, fps=20, f=0, kt=2, post_fn=brawling)
loop('armed', 'pm:accad-male2-e8-bounce@1.5:7', 4.5, g=1, fps=20, f=0, post_fn=armed)
loop('armed_2', 'x_guard.3@0.5:', 3.8, g=1, fps=20, f=0, k=2, kt=2, post_fn=armed)
loop('armed_3', 'pm:cmu-139-02@1:7', 5, g=1, fps=15, f=0, kt=1.5, post_fn=armed)


# ------------------------------------------------------------------ fists
def heavy(s, wind, hit, thru=None, tw=.4, lean=.15, dz=.2, pole=(.6, -1, -.2), n=(-.4, -1, 0), w=.9, a=.5, bow=None, keep=.6, coil=.6):
    """Broaden a captured punch for a heavyweight: squarer stance, wider line, more weight behind it."""
    d = 1 if s == 'R' else -1
    def fn(c, h):
        k = drive(c, h, a, .14, wind=coil); f = np.maximum(k, 0)
        c = footing(c, .1, .16, .1, keep, .5, other(s))
        c = twistby(step_in(c, h, dz, -.04, lead=other(s)), tw * k * d, lean * k)
        c = fist(arc(c, s, path(c, h, GUARD, wind, hit, thru, a, .12, bow), w, pole), s, n)
        o = other(s); c = fist(arc(c, o, np.array(GUARD) + np.outer(f, [.2, -.1, -.4]), .8, (1, -.4, -.5)), o, (-1, -.3, 0))
        return fin(c)
    return fn


def sharp(s, dz=.12, tw=.1):
    d = 1 if s == 'R' else -1
    return lambda c, h: fin(twistby(step_in(c, h, dz, -.03), tw * drive(c, h) * d, .06 * drive(c, h)))


CROSS = ((.4, -.35, .05), (-.3, -.05, 1.0), (-.3, -.08, .98))
HOOK = ((.85, -.2, .1), (-.35, -.05, .9), (-.6, -.1, .75))
UPPER = ((.3, -.85, .3), (-.25, .2, .9), (-.25, .45, .8))
HAMMER = ((.7, .65, -.35), (-.3, -.05, 1.0), (-.55, -.4, .75))
OUTW = (.3, 0, .25)
WIDE = (1, .2, -.3)
blow('punchH', '~ff:cross', 'handR', aim=.6, post_fn=heavy('R', *CROSS))
blow('punch_2H', 'ff:cross', 'handL', aim=.6, post_fn=heavy('L', *CROSS))
blow('punch_3H', 'ff:bodyBlow', 'handR', aim=.6, post_fn=heavy('R', (.4, -.5, .05), (-.3, -.3, 1.0), lean=.2))
blow('punch2H', '~ff:hook', 'handR', aim=.6, post_fn=heavy('R', *HOOK, tw=.55, pole=WIDE, bow=OUTW))
blow('punch2_2H', 'ff:hook', 'handL', aim=.6, post_fn=heavy('L', *HOOK, tw=.55, pole=WIDE, bow=OUTW))
blow('punch2_3H', 'ff:uppercut', 'handR', aim=.6, post_fn=heavy('R', *UPPER, n=(-.5, .5, -.7)))
blow('haymakerH', 'haymaker.2', 'handR', aim=.6, pre=.6, post=.7, dwell=.08, post_fn=heavy('R', *HAMMER, tw=.7, lean=.25, dz=.3, pole=WIDE, a=.6, bow=(.2, .3, .3), coil=1))
blow('haymaker_2H', '~x_hook.3', 'handR', aim=.6, pre=.6, post=.7, dwell=.08, post_fn=heavy('R', (.95, .1, -.2), (-.4, 0, .95), (-.8, -.15, .6), tw=.8, lean=.2, dz=.3, pole=WIDE, a=.6, bow=OUTW, coil=1))
blow('uppercutH', 'x_upper.0', 'handR', sig=up(), aim=.6, pre=.5, post=.6, dwell=.08, post_fn=heavy('R', (.35, -.95, .2), (-.25, .35, .9), (-.2, .7, .7), tw=.4, lean=-.1, n=(-.5, .5, -.7), a=.6, bow=(0, -.2, .2)))

blow('punch', '~ff:cross', 'handR', aim=.5, post_fn=sharp('R'))
blow('punch_2', 'ff:jab', 'handL', aim=.5, post_fn=sharp('L', .1, .05))
blow('punch_3', 'ff:cross', 'handL', aim=.5, post_fn=sharp('L'))
blow('punch2', '~ff:hook', 'handR', aim=.5, post_fn=sharp('R', .14, .2))
blow('punch2_2', 'ff:bodyBlow', 'handR', aim=.5, post_fn=sharp('R'))
blow('punch2_3', 'ff:bodyHook', 'handL', aim=.5, post_fn=sharp('L', .14, .2))
blow('haymaker', 'haymaker.2', 'handR', aim=.8, pre=.6, post=.7, dwell=.08, kt=1.3, post_fn=heavy('R', *HAMMER, tw=.3, lean=.12, dz=.22, pole=WIDE, w=.6, a=.6))
blow('haymaker_2', 'x_hook.5', 'handR', aim=.8, pre=.6, post=.7, dwell=.08, kt=1.3, post_fn=heavy('R', (.95, .1, -.2), (-.4, 0, .95), (-.8, -.15, .6), tw=.4, dz=.22, pole=WIDE, w=.6, a=.6))


def palmstrike(s):
    def fn(c, h):
        c = sharp(s, .16, .15)(c, h); w = around(c, h, .12, .2)
        return palms(arc(c, s, (-.3, -.1, 1.0), w * .6), s=s, f=[0, 1, .4], n=[0, -.3, 1], w=w)
    return fn
blow('chop', '~ff:cross', 'handR', aim=.5, g=.1, post_fn=palmstrike('R'))
blow('chop_2', 'ff:cross', 'handL', aim=.5, g=.1, post_fn=palmstrike('L'))
blow('chop_3', 'ff:backfist', 'handR', aim=.5, g=.1, post_fn=sharp('R', .14, .2))
blow('chop_4', 'ff:bodyBlow', 'handR', aim=.5, g=.1, post_fn=palmstrike('R'))


blow('uppercut', 'ff:uppercut', 'handR', aim=.5, post_fn=sharp('R', .12, .1))

# ------------------------------------------------------------------ feet
def booting(s='R', y=.55):
    """A heavy, flat-footed shove with the boot."""
    def fn(c, h):
        c = square(c, .5); w = around(c, h, h * .8, .25); f = c.P['foot' + s]
        c = twistby(c, 0, -.12 * w, 0)
        c = ik(c, 'leg' + s, np.stack([f[:, 0] * .5, np.minimum(f[:, 1], y), f[:, 2] + .1], 1), w * .8, keep=False)
        c = arcs(c, (.55, -.45, .3), .7, (1, -.3, -.5))
        return fin(c)
    return fn
blow('kickH', 'ff:frontKick', 'footR', aim=.5, g=.9, post_fn=booting())
blow('kick_2H', '~ff:frontKick', 'footL', aim=.5, g=.9, post_fn=booting('L'))
blow('kick_3H', 'pm:pad-0001', 'footR', aim=1, g=.9, pre=.4, post=.5, post_fn=booting('R', .7))
blow('kick', 'ff:frontKick', 'footR', aim=.5, g=.6)
blow('kick_2', 'pm:pad-0001', 'footR', aim=1, g=.6, pre=.4, post=.5)
blow('kick_3', 'ff:lowRound', 'footR', aim=.5, g=.6)
blow('kick_4', '~pm:pad-0061', aim=1, g=.6, pre=.4, post=.5)
blow('kick_high', 'ff:roundhouse', 'footL', aim=.5, g=.6)
blow('kick_high_2', 'ff:sideKick', 'footL', sig=foot('L'), aim=.5, g=.6)
blow('kick_high_3', 'pm:pad-0013', aim=1, g=.6, pre=.45, post=.6)
blow('spin_kick', 'ff:spinKick', 'footL', aim=.5, g=.6)
blow('spin_kick_2', 'ff:crescent', 'footR', aim=.5, g=.6)
blow('spin_kick_3', 'pm:solo-0019', aim=1, g=.6, pre=.7, post=.7)
blow('axe_kick', 'ff:axeKick', 'footR', aim=.5, g=.6)


def sweeping(c, h, low=.42):
    e = envl(c, .15, .25); F = {s: c.P['foot' + s].copy() for s in 'LR'}
    s = 'R' if F['R'][:, 1].max() > F['L'][:, 1].max() else 'L'; o = other(s)
    c = refit(c, root=c.root - np.outer(e, [0, low, 0]))
    c = spine(c, .8 * low * e)
    r = F[s] - c.root; out = norm(r * [1, 0, 1]) * (.6 + .6 * low)
    c = ik(c, 'leg' + s, c.root * [1, 0, 1] + out + [0, .14, 0], e, keep=False)
    c = ik(c, 'leg' + o, F[o] * [1, 0, 1] + [0, .1, 0])
    return watch(c, .5)
blow('sweep', 'x_sweep.2', aim=1, pre=.6, post=.7, g=.3, post_fn=sweeping)
blow('sweep_2', '~x_sweep.5', aim=1, pre=.6, post=.7, g=.3, post_fn=sweeping)
blow('sweepF', 'x_sweep.2', aim=1, pre=.6, post=.7, g=.3, post_fn=lambda c, h: sweeping(c, h, .3))


@custom('flurry')
def _():
    d, h = timing('flurry'); c = take('flurry.0'); c = place(face(c), 0, .5, .3)
    o = grip(fit(c.sec(.4, 2.4), d), .8, .8); t = np.arange(len(o)) / 30; a = np.sin(t * 34); e = envl(o, .1, .2)
    o = twistby(lower(o, .08, .05), .25 * a * e, .12 * e)
    for s in 'LR':
        g = SIDE[s][0]; o = fist(arc(o, s, np.stack([-.25 + 0 * a, -.1 + .2 * np.sin(t * 13 + g), .65 + .35 * a * g], 1), .6 * e), s)
    put('flurry', fin(o), h, k='both')


# ------------------------------------------------------------------ whole-body blows
def shoving(c, h):
    k = drive(c, h, .5, .12, wind=.6)
    c = footing(c, .08, .16, .08, .5, .5)
    c = twistby(step_in(c, h, .22, -.04, lead='L'), 0, .2 * k)
    c = arcs(c, path(c, h, (.1, -.35, .45), (.1, -.35, .25), (-.1, -.15, 1.0), (-.1, -.18, .98), .5, .12), .9)
    return palms(fin(c), [0, 1, .3], [0, -.2, 1], .9)
blow('shove', 'x_shove.0', 'both', sig=both(fwd), aim=.8, g=.05, pre=.4, post=.5, post_fn=shoving)
blow('shove_2', 'shove.3', 'both', sig=both(fwd), aim=.8, g=.05, pre=.4, post=.5, post_fn=shoving)


def butting(c, h):
    k = drive(c, h, .6, .15, wind=.6)
    c = footing(c, .1, .16, .1, .3, .5)
    c = twistby(step_in(c, h, .3, -.06, lead='L'), 0, .6 * k)
    c = look(c, .1 * k)
    c = arcs(c, path(c, h, (.4, -.45, .45), (.1, -.15, .8), (.5, -.65, -.3), (.5, -.7, -.25), .6), .9, (1, 0, -.6))
    return settle_feet(c)
blow('headbutt', 'x_butt.4', 'head', sig=bend, aim=0, pre=.5, post=.6, keep=.3, dwell=.07, post_fn=butting)
blow('headbutt_2', 'x_butt.0', 'head', sig=bend, aim=0, pre=.5, post=.6, dwell=.07, post_fn=butting)


def bumping(c, h):
    k = drive(c, h, .55, .18, wind=.7); f = np.maximum(k, 0); b = np.maximum(-k, 0)
    c = footing(c, .12, .1, .1, .4, .5)
    c = sinkby(c, .1, b, -.1)
    F = {s: c.P['foot' + s].copy() for s in 'LR'}; hop = np.sin(np.clip((np.arange(len(c)) / 30 - h * .55) / (h * .6), 0, 1) * 3.14)
    c = refit(c, root=c.root + np.outer(f, [0, .03, .3]) + np.outer(hop, [0, .1, 0]))
    c = tilt(c, -.3 * k); c = spine(c, -.3 * k); c = look(c, .45 * k)
    for s in 'LR': c = ik(c, 'leg' + s, F[s] + np.outer(f, [0, 0, .2]) + np.outer(hop, [0, .12, 0]))
    c = arcs(c, path(c, h, (.5, -.45, .45), (.4, -.5, .6), (.8, -.35, -.45), (.8, -.4, -.4)), .9, (1, 0, -.6))
    return settle_feet(c)
blow('belly_bump', 'bellybump.5', 'hips', sig=rise, aim=0, pre=.5, post=.6, keep=.3, dwell=.08, post_fn=bumping)
blow('belly_bump_2', 'x_bump.0', 'hips', sig=lambda c: np.maximum(c.P['footL'][:, 1], c.P['footR'][:, 1]), aim=0, pre=.5, post=.6, keep=.3, dwell=.08, post_fn=bumping)


def lining(c, h):
    k = drive(c, h, .55, .2, wind=.7)
    c = footing(c, .1, .16, .1, .4, .5)
    c = twistby(step_in(c, h, .3, -.05, lead='L'), .8 * k, .15 * np.maximum(k, 0), .5)
    c = fist(arc(c, 'R', path(c, h, (.6, -.3, .4), (.95, .05, -.4), (.6, .05, .85), (.1, 0, 1.0), .55, .15, (.3, 0, .2)), .95, (0, -1, -.3)), 'R', (-.3, -.3, 1))
    c = fist(arc(c, 'L', path(c, h, GUARD, (.1, -.2, .8), (.6, -.5, -.2)), .9), 'L')
    return fin(c)
blow('clothesline', 'lariat.1', 'handR', aim=.5, pre=.5, post=.6, dwell=.06, post_fn=lining)
blow('clothesline_2', 'x_hook.2', 'handR', aim=.5, pre=.5, post=.6, dwell=.06, post_fn=lining)


def pounding(name, src, high=.6):
    if not wanted(name): return
    CUR[0] = name; d, h = timing('ground_pound'); c = prep(src, keep=.3, most=.3)
    top = int(np.argmax(c.root[:, 1])); lo = top + int(np.argmin(c.root[top:top + 30, 1])); pre = max(0, top - 30) + int(np.argmin(c.root[max(0, top - 30):top, 1]))
    T_ = lambda i: i / c.fps
    o = curve(c, [(0, max(0, T_(pre) - .25)), (h * .3, T_(pre)), (h * .72, T_(top)), (h, T_(lo)), (d * .8, T_(lo) + .15), (d, min(c.dur, T_(lo) + .9))])
    o = footing(grip(place(o, 0), 1, 1), .14, .06, .08, .35, .3)
    up = keys(o, (0, 0), (h * .3, -.15), (h * .72, high), (h, -.3), (d * .8, -.28), (d, 0))
    air = np.maximum(up, 0); down = ramp(o, h * .85, h) * (1 - ramp(o, d * .8, d))
    F = {s: o.P['foot' + s].copy() for s in 'LR'}
    o = refit(o, root=o.root + np.outer(up, [0, 1, 0]) + np.outer(down, [0, 0, -.08]))
    o = tilt(o, .3 * down)
    for s in 'LR': o = ik(o, 'leg' + s, F[s] + np.outer(air, [0, 1.15, -.1]), pole=[SIDE[s][0] * .4, 0, 1])
    o = spine(o, keys(o, (0, 0), (h * .3, .2), (h * .72, -.3), (h, .55), (d * .8, .5), (d, 0))); o = look(o, -.6 * down)
    o = arcs(o, keys(o, (0, (.4, -.4, .4)), (h * .3, (.4, -.8, -.2)), (h * .72, (.15, .98, .1)), (h, (.1, -.9, .45)), (d * .8, (.1, -.9, .45)), (d, (.4, -.5, .3))), .95, (1, 0, -.3))
    put(name, settle_feet(o), h, k='both')
pounding('ground_pound', 'pound.2')
pounding('ground_pound_2', 'x_pound.4', .55)


def pair(c, yaw, pitch_, reach=.42, gap=.12, w=1.):
    """Both hands on one thing swung about the shoulders."""
    n = len(c); yaw = np.broadcast_to(yaw, n); p = np.broadcast_to(pitch_, n)
    d = np.stack([np.sin(yaw) * np.cos(p), np.sin(p), np.cos(yaw) * np.cos(p)], 1); r = np.stack([np.cos(yaw), 0 * yaw, -np.sin(yaw)], 1)
    m = (c.P['armL'] + c.P['armR']) / 2 + d * reach
    for s in 'LR':
        g = SIDE[s][0]; c = ik(c, 'arm' + s, m + r * gap * g, w, pole=[g, -.6, -.2]); c = palm(c, s, d, -r * g, w)
    return c, d


def hurling(c, h):
    k = drive(c, h, .55, .2)
    c = footing(c, .1, .16, .12, .5, .5)
    c = twistby(step_in(c, h, .15, -.06, lead='L'), 1.1 * k, .3 * np.maximum(k, 0), .5)
    return close(pair(fin(c), 1.2 * k, .1 - .35 * k, .42, .14)[0], h, 1, .05, 'LR')
blow('hurl', 'x_hurl.1', 'both', sig=both(fast), aim=0, pre=.6, post=.6, post_fn=hurling)


# ------------------------------------------------------------------ weapons
READY = (.35, -.45, .55)
def stabbing(c, h):
    k = drive(c, h, .5, .15)
    c = footing(c, .08, .22, .1, .5, .5)
    c = twistby(step_in(c, h, .28, -.08, lead='L'), .35 * k, .18 * k)
    c = arc(c, 'R', path(c, h, READY, (.4, -.4, .1), (-.2, -.15, 1.0), (-.2, -.15, .98), .5, .15), .95)
    c = fist(arc(c, 'L', path(c, h, GUARD, (.2, -.3, .7), (.6, -.4, -.3)), .9), 'L')
    return wield(fin(c), 'R', [0, .05, 1], [0, -1, .1])
blow('thrust', 'x_thrust.4', 'handR', aim=.7, pre=.45, post=.6, post_fn=stabbing)
blow('thrust_2', 'thrust.1', 'handR', aim=.7, pre=.45, post=.6, post_fn=stabbing)


def spear(c, push, lift=.0, w=1.):
    """Both hands on a pole held at the hip."""
    push = np.broadcast_to(push, len(c)); d = norm(np.array([.12, .08 + lift, 1.]))
    base = c.P['armR'] + [.06, -.3, .02] + np.outer(push, d) * .25
    c = ik(c, 'armR', base, w, pole=[-.6, -1, -.3]); c = ik(c, 'armL', base + d * .3, w, pole=[.6, -1, 0])
    return wield(wield(c, 'R', d, [0, -1, 0]), 'L', d, [0, -1, 0])


def jabbing(c, h):
    k = drive(c, h, .5, .15)
    c = footing(c, .08, .22, .1, .5, .5)
    return spear(fin(twistby(step_in(c, h, .25, -.06, lead='L'), .2 * k, .18 * k)), k)
blow('thrust_pole', 'x_thrust.3', 'both', sig=both(fwd), aim=.7, pre=.45, post=.6, like='thrust', post_fn=jabbing)
blow('thrust_pole_2', 'x_thrust.2', 'both', sig=fwd(), aim=.7, pre=.45, post=.6, like='thrust', post_fn=jabbing)
loop('pole', 'pm:accad-male2-e8-bounce@2:7', 4, g=1, fps=20, f=0, post_fn=lambda c: spear(fin(footing(c, .08, .22, .1, 1.2, .5)), (c.root[:, 1] - c.root[:, 1].mean()) * 6, .15))


def slashing(wind, hit, thru, b0, b1, b2, edge, tw=.45):
    def fn(c, h):
        k = drive(c, h, .5, .15)
        c = footing(c, .08, .2, .1, .5, .5)
        c = twistby(step_in(c, h, .2, -.05, lead='L'), tw * k, .15 * k)
        c = arc(c, 'R', path(c, h, READY, wind, hit, thru, .5, .15, (.1, .1, .25)), .95, (1, -.6, -.3))
        c = fist(arc(c, 'L', path(c, h, GUARD, (.2, -.3, .7), (.6, -.5, -.1)), .9), 'L')
        B = path(c, h, (-.1, .7, .7), b0, b1, b2, .5, .15)
        return wield(fin(c), 'R', B, edge)
    return fn
ACROSS = ((.8, .1, .1), (-.2, -.1, .95), (-.8, -.2, .5), (-.8, .3, -.5), (.1, .1, 1), (.9, -.1, .3), (1, 0, .2))
DOWN = ((.4, .8, -.1), (-.2, -.1, .95), (-.5, -.6, .6), (-.2, .7, -.7), (.2, .1, 1), (.5, -.7, .5), (.4, -1, .2))
BACKH = ((-.7, .2, .4), (.1, -.1, .95), (.8, -.2, .5), (.9, .4, -.2), (-.1, .1, 1), (-.9, -.1, .3), (-1, 0, .2), -.45)
blow('swing_prop', 'x_slash.1', 'handR', aim=.7, pre=.45, post=.6, post_fn=slashing(*ACROSS))
blow('swing_prop_2', 'x_slash.2', 'handR', aim=.7, pre=.45, post=.6, post_fn=slashing(*DOWN))
blow('swing_prop_3', 'x_slash.5', 'handR', aim=.7, pre=.45, post=.6, post_fn=slashing(*BACKH))


def batting(c, h, d=1):
    y = d * keys(c, (0, -.6), (h * .6, -1.5), (h, .1), (h + .15, .9), (c.dur, -.4)); k = drive(c, h, .6, .15)
    c = footing(c, .1, .16, .1, .5, .5, 'L' if d > 0 else 'R')
    c = twistby(step_in(c, h, .15, -.04), y * .7, .12 * np.maximum(k, 0), .45)
    return pair(fin(c), y, .2 - .3 * np.maximum(k, 0))[0]
blow('swing_two', 'swing2.4', 'both', sig=both(fast), aim=0, pre=.45, post=.6, like='swing_prop', post_fn=batting)
blow('swing_two_2', '~swing2.4', 'both', sig=both(fast), aim=0, pre=.45, post=.6, like='swing_prop', post_fn=lambda c, h: batting(c, h, -1))


def downward(c):
    y = (c.P['handL'][:, 1] + c.P['handR'][:, 1]) / 2; i = int(np.argmax(y)); j = min(len(y) - 1, i + 20)
    v = np.zeros(len(y)); v[i + int(np.argmin(y[i:j + 1]))] = 1; return v


def blade(c, p, yaw=0.):
    """A blade carried on from both hands at elevation p."""
    yaw = np.broadcast_to(yaw, len(c)); q = p + .5
    return wield(c, 'R', np.stack([np.sin(yaw) * np.cos(q), np.sin(q), np.cos(yaw) * np.cos(q)], 1), np.stack([0 * p, -np.cos(q), np.sin(q)], 1))


def smashing(two):
    def fn(c, h):
        k = keys(c, (0, -.3), (h * .65, -1), (h, 1), (c.dur * .8, 1), (c.dur, .4))
        c = footing(c, .1, .18, .08, .5, .5)
        c = twistby(step_in(c, h, .2, -.12 if two else -.18, h * .4, .45, 'L'), 0, (.35 if two else .55) * k)
        lo = -.15 if two else -.45
        p = keys(c, (0, .6), (h * .65, 1.9), (h, lo), (c.dur * .8, lo - .05), (c.dur, 0))
        c, d = pair(watch(settle_feet(c), .6), 0 * p, p, .42, .14 if two else .06)
        return c if two else blade(c, p)
    return fn
blow('smash_prop', 'x_chop.0', 'both', sig=downward, aim=0, pre=.8, post=.7, dwell=.1, post_fn=smashing(False))
blow('smash_prop_2', 'x_chop.3', 'both', sig=downward, aim=0, pre=.8, post=.7, dwell=.1, post_fn=smashing(False))
blow('smash_two', 'x_chop.2', 'both', sig=downward, aim=0, pre=.8, post=.7, dwell=.1, like='smash_prop', post_fn=smashing(True))


# ------------------------------------------------------------------ telegraphs
def coil(c, y, p, back=.12):
    k = ramp(c, 0, c.dur * .6); k = k + .15 * ramp(c, c.dur * .6, c.dur); j = shake(c, 9, .025, k)
    c = footing(c, .08, .2, .08, .5, .4)
    return twistby(sinkby(c, .06, k, -back), y * k + j, p * k, .5), k


def coiling(c, h):
    c, k = coil(c, -.8, -.12)
    c = fist(arc(c, 'R', np.array(GUARD) + np.outer(k, [.3, .7, -.9]), .95, (1, -.3, -.5)), 'R')
    return fin(fist(arc(c, 'L', np.array(GUARD) + np.outer(k, [-.6, .3, .35]), .9), 'L'))
act('windup', 'x_windup.5', twist, pre=.6, post=.5, g=1, post_fn=coiling)
act('windup_2', 'windup.3', twist, pre=.6, post=.5, g=1, post_fn=coiling)


def cocking(c, h):
    c, k = coil(c, -.7, -.1)
    c = arc(c, 'R', np.array(READY) + np.outer(k, [.3, 1.0, -.65]), .95, (1, -.3, -.5))
    c = fist(arc(c, 'L', np.array(GUARD) + np.outer(k, [-.5, .3, .3]), .9), 'L')
    return wield(fin(c), 'R', np.array([-.1, .7, .7]) + np.outer(k, [-.5, .1, -1.3]), [1, 0, .5])
act('windup_cut', 'x_windup.3', up(), pre=.6, post=.5, g=1, like='windup', post_fn=cocking)


def raising(c, h):
    c, k = coil(c, 0, -.25)
    p = .3 + 1.5 * k; c, _ = pair(fin(c), 0 * p, p, .42, .06)
    return blade(c, p)
act('windup_over', 'x_windup.0', both(up), pre=.6, post=.5, g=1, like='windup', post_fn=raising)


def drawing(c, h):
    c, k = coil(c, -.4, .05)
    return spear(fin(c), -1.0 * k + shake(c, 9, .05, k), .05)
act('windup_pole', 'x_windup.4', even=True, g=1, like='windup', post_fn=drawing)


def chambering(c, h):
    k = ramp(c, 0, c.dur * .6); c = footing(c, .08, .15, .08, .5, 0)
    c = twistby(c, -.3 * k, -.15 * k, 0)
    c = ik(c, 'legR', c.P['thighR'] + [-.05, -.45, .2], k, keep=False, pole=[0, .5, 1])
    return fin(arcs(c, (.4, -.3, .5), .9))
act('windup_kick', 'windup.3', even=True, g=1, like='windup', post_fn=chambering)


# ------------------------------------------------------------------ defence and bravado
def dodging(c, h):
    e = np.sin(np.linspace(0, 3.14, len(c)))
    c = twistby(c, 0, -.2 * e, 0); c = refit(c, root=c.root + np.outer(e, [0, .06, -.08]))
    return fin(arcs(c, (.3, -.3, .55), .6))
act('dodge', 'dodge.4', lambda c: -np.gradient(c.root[:, 2]), pre=.3, post=.4, keep=.15, most=.2, g=.8, post_fn=dodging)
act('dodge_2', 'dodge.1', lambda c: -np.gradient(c.root[:, 2]), pre=.3, post=.4, keep=.15, most=.2, g=.8, post_fn=dodging)
act('dodgeF', 'ff:duck', sink, pre=.35, post=.4, g=.3, post_fn=lambda c, h: fin(c))
act('dodge_2F', 'ff:dodgeL', lambda c: np.abs(c.root[:, 0] - c.root[0, 0]), pre=.35, post=.4, g=.3, keep=.5, post_fn=lambda c, h: home(fin(c), .2))
act('dash', 'x_dash.1', lambda c: np.maximum(c.P['footL'][:, 1], c.P['footR'][:, 1]), pre=.35, post=.4, keep=0, most=None, g=.2, post_fn=lambda c, h: fin(twistby(c, 0, .2 * envl(c, .1, .15), 0)))


def looming(c, h):
    """Loom and growl."""
    e = envl(c, .25, .3); a = np.sin(np.arange(len(c)) / c.fps * 14)
    c = footing(c, .12, .12, .1, 1., .5); c = twistby(sinkby(c, .04, e, .1), .1 * a * e, .3 * e)
    for s in 'LR':
        b = a * SIDE[s][0]
        c = arc(c, s, np.stack([.65 + 0 * a, -.35 + .12 * b, .6 - .1 * b], 1), .9, (1, -.3, -.4))
    return palms(fin(c), [0, .3, 1], [-.3, -.5, 1], .9)
act('tauntH', 'x_taunt.2', even=True, g=.5, post_fn=looming)
act('taunt', 'taunt.1', even=True, g=.4, k=1.2, post_fn=lambda c, h: fin(c))
act('taunt_old', 'ff:taunt@0.3:2.3', even=True, like='taunt')
