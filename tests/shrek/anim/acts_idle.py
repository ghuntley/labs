"""Standing about: whole-body idles for each resting pose, and small business between them."""
from converse import *

SWAY = ['pm:cmu-139-02', 'pm:accad-male2-a2-sway', 'pm:accad-female1-a02-sway', 'pm:accad-male1-a2-sway', 'pm:cmu-113-21']


def sway(c, src, k=1., off=0.):
    """Carry the captured shifting of weight from another take into this one."""
    s = smooth(prep(src, f=None, keep=1., most=None), 6)
    t = (np.arange(len(c)) / c.fps * .6 + off) % (2 * s.dur); t = np.where(t > s.dur, 2 * s.dur - t, t)
    s = s.at(t * s.fps, c.fps)
    r = (s.root - s.root.mean(0)) * [.4 * k, .3 * k, .35 * k]; r = .05 * np.tanh(r / .05)
    A, B = local(c), local(s)
    for b in ['hips'] + TRUNK + HEAD:
        M = mean_rot(B[b]); v = vec(B[b] @ M.T) * k * (.6 if b == 'hips' else .5); A[b] = rv(.08 * np.tanh(v / .08)) @ A[b]
    return refit(c, world(A), c.root + r)


def pin(c, wide=0., most=.2, stagger=.2):
    """Plant both feet where they mostly stand, within a sensible stance."""
    m = c.root.mean(0)
    for s, g in (('L', 1), ('R', -1)):
        f = np.median(c.P['foot' + s], 0) - m * [1, 0, 1]
        f = np.array([g * (np.clip(f[0] * g, .07, most) + wide), .095, np.clip(f[2], -stagger, stagger)]) + m * [1, 0, 1]
        c = ik(c, 'leg' + s, f, pole=[g * .25, 0, 1])
    return flatfeet(c, .18 + wide)


def hold(c, s, at, f=None, n=None, w=.8, pole=(.8, -1, -.2), frame='chest2'):
    """Settle a wrist at an offset from the hips (x outward) in the frame of a bone, keeping its own small motion."""
    g = G[s]; R = c.W[frame]
    r = np.einsum('fji,fj->fi', R, c.P['hand' + s] - c.P['hips'])
    t = np.array(at, float) * g + (r - r.mean(0)) * .8
    t = c.P['hips'] + np.einsum('fij,fj->fi', R, t)
    c = ik(c, 'arm' + s, t, w, pole=np.einsum('fij,j->fi', R, np.array(pole) * g))
    if f is not None: c = palm(c, s, np.einsum('fij,j->fi', R, np.array(f) * g), np.einsum('fij,j->fi', R, np.array(n) * g), w)
    return c


def idle(name, src, sec=8, g=.3, lean=None, bow=None, wide=0., sw=.7, k=1.3, post_fn=None, fps=10, look_=.4, sink=0., most=.2, stagger=.2, gr=None):
    """A loop of someone standing about. lean/bow: wanted pitch of trunk and head."""
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, f=None, keep=1., most=None)
    n = int((sec + 1) * c.fps)
    if len(c) > n + 5:
        # The liveliest stretch in which the feet stay put.
        e = uniform_filter1d(energy(c), n) - 3 * uniform_filter1d(np.linalg.norm(np.gradient(c.root, axis=0), axis=1) * c.fps, n)
        e[:n // 2] = -9; e[len(c) - n // 2 - 1:] = -9; i = int(np.clip(np.argmax(e) - n // 2, 0, len(c) - n)); c = c.cut(i, i + n)
    c = place(face(c, None), None)
    c = smooth(ground(c), 3)
    r = c.root - c.root.mean(0) * [1, 0, 1]; r[:, [0, 2]] = .08 * np.tanh(r[:, [0, 2]] / .08); r[:, 1] = np.maximum(r[:, 1], .9) - sink
    c = refit(c, root=r)
    c = within(within(c, .1, ['hips'], None), .08, TRUNK, None)
    # Square up: no lasting twist or sideways lean.
    L_ = local(c)
    for b in ['hips'] + TRUNK:
        M = mean_rot(L_[b]); v = vec(M); fix = rv(-v * [.3, .6, .6]); L_[b] = fix @ L_[b]
    c = refit(c, world(L_))
    c = amp(c, k, TRUNK + HEAD + ARMS)
    p = pitch(c).mean()
    c = spine(c, (np.clip(p, -.1, .15) if lean is None else lean) - p)
    h = zlib.crc32(name.encode())
    if sw: c = sway(c, SWAY[h % len(SWAY)], sw, (h >> 8) % 7)
    # Keep the head upright over the shoulders.
    W = dict(c.W); M = mean_rot(W['head']); W['head'] = rv(vec(W['head'] @ M.T) * .6) @ rv(vec(M) * [.6, .3, .2]); W['neck'] = slerp(W['chest2'], W['head'], .5); c = refit(c, W)
    c = attend(c, look_, .25)
    if bow is not None: c = look(c, bow - pitch(c, 'head').mean())
    c = pin(c, wide, most, stagger)
    if g is not None: c = grip(c, g, g if gr is None else gr)
    if post_fn: c = post_fn(c)
    c = c.rate(fps).loop(fps)
    put(name, c, loop=True, fps=fps)


def set_(name, srcs, **kw):
    F = name[-1] if name[-1] in 'FH' else ''; base = name[:-1] if F else name
    for i, s in enumerate(srcs): idle('r_' + base + (f'_{i + 1}' if i else '') + F, s, **kw)


HIP = ((.2, .2, .02), (-.2, -.8, .5), (-1, -.1, -.1)); HPOLE = (1, 0, -.5)
hip = lambda c, s='R': hold(c, s, *HIP, .9, HPOLE, 'hips')
pair = lambda at, f, n, w=.8, pole=(.8, -1, -.2), frame='chest2', dy=.02: (lambda c: hold(hold(c, 'L', np.add(at, [0, dy, 0]), f, n, w, pole, frame), 'R', at, f, n, w, pole, frame))

# ------------------------------------------------------------------ arms hanging
set_('free', ['rb:m_gestic_listen_neutral_02', 'rb:m_gestic_listen_relaxed_01', 'i_free.2', 'rb:m_idle_neutral_06'], g=None)
set_('freeF', ['rb:f_gestic_listen_neutral_02', 'rb:f_idle_neutral_08', 'i_lady.2', 'rb:f_idle_neutral_05'], g=None, most=.15)
set_('freeH', ['i_heavy.1', 'i_heavy.4', 'pm:cmu-137-41@20:30'], wide=.03, lean=-.03, most=.24, g=.4, post_fn=lambda c: pose_arms(c, (.12, -.5, .08), .6))
set_('lofty', ['i_proud.2', 'i_proud.0'], lean=-.1, bow=-.06)
set_('stoop', ['i_slump.3', 'i_slump.1'], lean=.25, bow=.1, sink=.03)

# ------------------------------------------------------------------ hands placed
set_('akimbo', ['i_akimbo.2', 'handships.3'], g=.35, lean=-.05, wide=.03, post_fn=lambda c: hip(hip(c, 'L'), 'R'))
set_('hipR', ['~i_hip.3', 'i_hip.1'], gr=.35, post_fn=hip)
set_('hipL', ['i_hip.3', '~i_hip.1'], g=.35, gr=.3, post_fn=lambda c: hip(c, 'L'))
set_('clasp', ['i_clasp.2', 'i_clasp.0'], g=.35, lean=.02, bow=.03, most=.15, stagger=.12, post_fn=pair((.08, .2, .17), (-.8, -.5, .2), (-.3, 0, -1), .7))
set_('wring', ['i_wring.3', 'i_wring.0'], g=.45, lean=.08, k=1.8, sw=1., fps=15, post_fn=lambda c: shrug(pair((.08, .36, .24), (-.7, .5, .4), (-.6, 0, -.6), .6)(c), .08))
set_('fold', ['i_fold.0', 'i_fold.2'], g=.45, lean=-.05, post_fn=lambda c: hold(hold(c, 'L', (-.1, .36, .2), (-1, .15, -.3), (0, 0, -1), .6, (.8, -1, .4)), 'R', (-.1, .32, .17), (-1, .1, -.3), (0, .3, -1), .6, (.8, -1, .4)))
set_('behind', ['i_behind.2', 'i_behind.1'], g=.4, lean=-.06, bow=-.03, wide=.03, post_fn=pair((.08, .14, -.17), (-1, -.3, 0), (0, 0, 1), .7, (1, -.6, -.4)))
set_('belt', ['i_belt.3', 'i_belt.2'], g=.6, lean=-.04, wide=.03, post_fn=pair((.15, .17, .13), (-.5, -.8, .2), (-.4, 0, -1), .9, (1, -.5, -.3), 'hips'))
set_('lapels', ['i_lapels.2', 'i_lapels.1'], g=.75, lean=-.08, bow=-.05, post_fn=pair((.12, .4, .16), (-.2, 1, 0), (-.3, 0, -1), .9, (.6, -1, 0)))
set_('belly', ['i_belly.0', 'i_belly.1'], g=.3, lean=-.08, post_fn=pair((.1, .2, .17), (-1, .1, 0), (0, 0, -1), .9, (1, -.7, 0), dy=.04))
set_('fists', ['i_fists.0', 'i_fists.2'], g=1, lean=.1, bow=.05, wide=.05, sw=1., post_fn=lambda c: shrug(pair((.32, .04, .1), (.1, -1, .2), (-1, 0, -.3), .8, (1, -.3, -.6))(c), .08))
set_('chin', ['i_chin.2', 'i_chin.3'], g=.5, gr=.7, lean=-.02, post_fn=lambda c: hands_on(hold(c, 'L', (-.06, .3, .2), (-1, .1, 0), (0, 1, -.3), .7, (.8, -1, .3)), 'R', [.02, -.14, .04], [-.2, 1, -.2], [0, 0, -1], .9, pole=(.2, -1, .3)))
set_('hug', ['i_hug.3', 'i_hug.1'], g=.4, lean=.1, bow=.1, most=.2, post_fn=lambda c: shrug(pair((-.1, .3, .17), (-1, .25, -.3), (0, 0, -1), .7, (.6, -1, .5), dy=.05)(c), .1))
set_('heart', ['i_heart.1', 'i_heart.0'], gr=.15, post_fn=lambda c: hold(c, 'R', (-.02, .4, .16), (-1, .5, 0), (0, 0, -1), .8))
set_('slump', ['i_slump.2', 'i_slump.0'], g=.25, lean=.16, bow=.18, sw=.5, post_fn=lambda c: shrug(c, -.05))
set_('braced', ['i_fists.2', 'i_braced.1'], g=.85, lean=.12, wide=.05, sink=.03, stagger=.15, sw=1., post_fn=pair((.3, .14, .2), (0, -.6, .8), (-1, 0, 0), .9, (1, -.5, -.5), dy=.05))
set_('ready', ['i_ready.2', 'rb:m_gestic_listen_excited_01'], g=.3, lean=.03, sw=1., post_fn=pair((.18, .3, .3), (0, .1, 1), (-1, 0, 0), .85))


# ------------------------------------------------------------------ small business
def fidget(name, src, dur=3.5, one=False, k=1., head=.6, trunk=.2, post_fn=None, g=None):
    name = 'f_' + name
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, one, 0, .6, .2)
    a, b = window(c, .12)
    if b - a > dur * 1.4:
        e = uniform_filter1d(energy(c), int(dur * 1.4 * c.fps)); m = e.argmax() / c.fps; a = max(0, min(c.dur - dur * 1.4, m - dur * .7)); b = a + dur * 1.4
    o = fit(c.sec(a, b), dur)
    o = within(within(amp(o, k, TRUNK + HEAD, ref=0), head), trunk, TRUNK)
    if g is not None: o = grip(o, g, g)
    if post_fn: o = post_fn(o, envl(o, dur * .3, dur * .3))
    put(name, blend(still(o, 0), o, envl(o, .3, .5)), fps=15)


fidget('glance', 'rb:m_idle_look_around_01', 3.5)
fidget('glance_2', 'rb:m_idle_look_around_02', 3.5)
fidget('glanceF', 'rb:f_idle_look_around_01', 3.5)
fidget('glance_2F', 'rb:f_idle_look_around_02', 3.2)
fidget('neck', 'rb:m_idle_roll_head_01', 3.5, head=.35)
fidget('neckF', 'rb:f_idle_roll_head_02', 3.5, head=.35)
fidget('loosen', 'rb:m_idle_shake_arms_01', 3, k=1.5)
fidget('loosenF', 'rb:f_idle_shake_arms_01', 3.2, k=1.5)
fidget('rub', 'rb:m_idle_touch_face_01', 3.5, one=True)
fidget('rubF', 'rb:f_idle_touch_face_01', 3.5, one=True)
fidget('dust', 'rb:m_idle_dust_01', 3.2, one=True)
fidget('dustF', 'rb:f_idle_dust_01', 3.2, one=True)
fidget('cough', 'rb:m_idle_cough_02', 3, one=True)
fidget('coughF', 'rb:f_idle_cough_01', 3, one=True)
fidget('shift', 'rb:m_idle_shake_leg_01', 3)
fidget('shiftF', 'rb:f_idle_move_01', 3.5, k=1.5)


def patting(c, e):
    t = np.arange(len(c)) / c.fps; R = c.W['chest2']
    at = np.stack([-.1 + 0 * t, .2 + .02 * np.sin(t * 5), .16 + .04 * np.abs(np.sin(t * 7))], 1)
    c = ik(c, 'armR', c.P['hips'] + np.einsum('fij,fj->fi', R, at), e, pole=[-1, -.7, 0])
    return palms(c, [-1, .1, 0], [0, 0, -1], e, 'R')
fidget('pat', 'i_belly.1', 2.6, g=.3, post_fn=patting)


def knuckles(c, e):
    t = np.arange(len(c)) / c.fps; push = .08 * np.sin(np.clip((t - .6) / 1.6, 0, 1) * np.pi)
    for s in 'LR': c = ik(c, 'arm' + s, c.P['hips'] + np.stack([.05 * G[s][0] + 0 * t, .4 + 0 * t, .3 + push], 1), e, pole=np.array([1, -.6, 0]) * G[s])
    return palms(c, [-1, 0, .3], [0, 0, -1], e)
fidget('knuckles', 'rb:m_idle_shake_arms_01', 2.8, g=.7, post_fn=knuckles)

# seated
fidget('sglance', 'rb:m_sit_chair_idle_look_around', 4)
fidget('sglanceF', 'rb:f_sit_chair_idle_look_around', 4)
fidget('srub', 'rb:m_sit_chair_idle_touch_face', 4, one=True)
fidget('srubF', 'rb:f_sit_chair_idle_touch_face', 3.5, one=True)
fidget('shair', 'rb:m_sit_chair_idle_touch_hair', 4, one=True)
fidget('shairF', 'rb:f_sit_chair_idle_touch_hair', 4, one=True)
fidget('sshrug', 'rb:m_sit_chair_gestic_shrug_02', 3)
fidget('sshrugF', 'rb:f_sit_chair_gestic_shrug_02', 3)
fidget('syawn', 'rb:m_sit_chair_idle_yawn', 4, one=True)
fidget('syawnF', 'rb:f_sit_chair_idle_yawn', 4, one=True)


# ------------------------------------------------------------------ more ways to sit
def seated(name, src, sec=10):
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, f=None, keep=.4, most=.1).sec(1, 1 + sec + 1)
    c = amp(attend(c, .5, .25), 1.3, TRUNK + HEAD + ARMS)
    put(name, c.rate(10).loop(10), loop=True, fps=10)


seated('sit_2', 'rb:m_sit_chair_idle_neutral_02'); seated('sit_3', 'rb:m_sit_chair_idle_waiting_01')
seated('sit_2F', 'rb:f_sit_chair_idle_neutral_02'); seated('sit_3F', 'rb:f_sit_chair_idle_waiting_01')
seated('lounge_2', 'rb:m_sit_chair_idle_waiting_01@2:')
seated('table_2', 'rb:m_sit_table_idle_neutral_02'); seated('table_2F', 'rb:f_sit_table_idle_neutral_02')
