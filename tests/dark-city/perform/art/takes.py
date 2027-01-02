"""Captured motion that replaces or joins the clips of anims.py. Loaded at the end of that file."""
import numpy as np
from skel import TRACKS, PARENT, norm
from mocap import *
from poise import *
from shape import *


def register(M):
    add, CLIPS = M.add, M.CLIPS

    def clip(name, **meta):
        def deco(fn): CLIPS[name] = (fn, meta); return fn
        return deco

    def redo(name, fn, **meta):
        """Replaces a clip, keeping what the old one declared."""
        CLIPS[name] = (fn, {**CLIPS.get(name, (None, {}))[1], **meta})

    # ============================================================== stances for conversation
    def stance(src, dur=10., t0=None, k=.8, head=.25):
        c = rb(src); t0 = quiet(c, dur + 1) if t0 is None else t0
        c = loop(c, t0, dur, 8, 1.)
        c = calm(c, k, root=.6)
        return plant(level_head(c, .8, 3, head))

    for sx, L in (('m', ['gestic_listen_neutral_01', 'gestic_listen_neutral_02', 'idle_neutral_03', 'idle_neutral_09']),
                  ('f', ['gestic_listen_neutral_01', 'gestic_listen_accept_05', 'idle_neutral_02', 'idle_neutral_08'])):
        for i, src in enumerate(L): add(f'{sx}_stand{i + 1}', lambda sx=sx, src=src: stance(f'{sx}_{src}'))

    @clip('standHeavy')
    def _():
        """Bumstead: settled back on his heels, slow to shift."""
        c = stance('m_idle_neutral_04', 12, k=.7)
        return edit(c, lambda p, t, ph: p.hold_feet(lambda q: (q.move((0, -.015, 0)), q.turn('hips', R(-3)), q.bend(4))))

    # the named talk loops, for whoever asks for them outright: quieter, hands kept low
    def tame(src, idle, k=.45, dur=8., t0=None):
        c = rb(src); t0 = quiet(c, dur + 1) if t0 is None else t0
        c = loop(c, t0, dur, 10, 1.)
        ref = rb(idle).local(); ref = {b: mean_rot(v) for b, v in ref.items()}
        kk = {b: (k if b in ARMS else .6 if b in UPPER else .5) for b in TRACKS}
        o = calm(c, kk, toward=ref); o.root = c.root.mean(0) + (c.root - c.root.mean(0)) * .3
        return plant(level_head(o, .6, 4, .5))
    for sx in 'mf':
        I = f'{sx}_idle_neutral_01'
        redo(f'{sx}_talk', lambda sx=sx, I=I: tame(f'{sx}_gestic_talk_neutral_01', I, .7))
        redo(f'{sx}_talk2', lambda sx=sx, I=I: tame(f'{sx}_gestic_talk_neutral_02', I, .6))
        redo(f'{sx}_talkAngry', lambda sx=sx, I=I: tame(f'{sx}_gestic_talk_angry_0' + ('2' if sx == 'm' else '1'), I, .45))
        redo(f'{sx}_talkSad', lambda sx=sx, I=I: edit(tame(f'{sx}_gestic_talk_neutral_01', I, .5, t0=12), lambda p, t, ph: (p.bend(5), p.look(8), None)[2]))
        redo(f'{sx}_talkNervous', lambda sx=sx, I=I: tame(f'{sx}_gestic_talk_nervous_01', I, .5))
        redo(f'{sx}_proud', lambda sx=sx, I=I: tame('m_gestic_talk_self_assured_01' if sx == 'm' else 'f_gestic_talk_self-assured_01', I, .4))
        redo(f'{sx}_nervous', lambda sx=sx: level_head(calm(loop(rb(f'{sx}_idle_nervous_01'), 2, 8, 10), .8), .4, 8, .4))
        redo(f'{sx}_listen', lambda sx=sx: stance(f'{sx}_gestic_listen_neutral_02', 8, head=.4))

    def sit_talk(sx):
        base = M.seated(level_head(loop(rb(f'{sx}_sit_chair_idle_neutral_01'), 0, 8, 10), .7, 5, .4))
        top = tame(f'{sx}_gestic_talk_neutral_01', f'{sx}_idle_neutral_01', .8)
        return life(base, top, .6, ARMS + ['neck', 'head', 'upperChest'])
    del CLIPS['sitTalk']
    for sx in 'mf': add(f'{sx}_sitTalk', lambda sx=sx: sit_talk(sx), seat=1)

    # ============================================================== conversational acts, measured from their first frame
    def react(src, secs, t0=0., t1=None, k=1., fps=20, bones=None):
        """A stretch of capture whose motion returns to where it began."""
        c = fit(rb(src).cut(t0, t1).centred(True), secs, fps)
        L = c.local(); u = np.linspace(0, 1, len(c)); w = k * (1 - np.clip((u - .75) / .25, 0, 1))
        for b in TRACKS:
            kk = w if bones is None or b in bones else w * 0
            L[b] = slerp(np.broadcast_to(L[b][0], L[b].shape), L[b], kk)
        return rebuild(c, L)
    add('m_nod', lambda: react('m_gestic_listen_accept_02', 1.3, .4, 2.4, .8), mask='head', add=1)
    add('f_nod', lambda: react('f_gestic_listen_accept_02', 1.4, .5, 2.3, 1.1), mask='head', add=1)
    add('m_shake', lambda: react('m_gestic_listen_deny_02', 1.5, .1, 2.6, .65), mask='head', add=1)
    add('f_shake', lambda: react('f_gestic_listen_deny_02', 1.5, .3, 2.6, 1.), mask='head', add=1)
    del CLIPS['nod'], CLIPS['shake'], CLIPS['laugh']
    add('m_laugh', lambda: react('m_gestic_laugh_loud', 2.6, .5, 4.3, .6, 15, UPPER), mask='upper', mood='joy', add=1)
    add('f_laugh', lambda: react('f_gestic_laugh_loud', 2.6, .5, 4.3, .55, 15, UPPER), mask='upper', mood='joy', add=1)
    redo('lookAround', lambda: react('m_idle_look_around_01', 3.8, 0, 4.6, .7, 12, UPPER), add=1)

    # keyed acts of conversation, played closer to the body and with the hand trailing the arm
    def soft(name, secs, shape, body=(0, 0, 0), head=(0, 0, 0), sd='R', win=(.25, .7), other=None, **meta):
        def fn(p, t, ph):
            k = env(ph, 0, win[0], win[1], 1); kb = env(ph, 0, win[0] * .8, win[1] + .05, 1)
            p.bend(*[b * kb for b in body]); p.look(*[h * kb for h in head])
            sh = shape(t, ph) if callable(shape) else shape
            # a little overshoot on arrival
            o = 1 + .06 * np.sin(np.clip((ph - win[0] * .6) / .3, 0, 1) * np.pi)
            for s_ in sd:
                d = (0.04 if s_ == 'L' and len(sd) > 1 else 0)
                kk = env(ph, d, win[0] + d, win[1], 1)
                q = dict(sh); q['reach'] = tuple(np.asarray(sh['reach']) * [1, 1, o]); p.arm(s_, **q, k=kk)
            if other: p.arm('L' if sd == 'R' else 'R', **other, k=k)
        redo(name, lambda: M.act(fn, secs, 20), **{'mask': 'upper', **meta})
    soft('point', 1.8, A((-.1, -.12, .85), (.6, -1, 0), (-.8, -.6, 0), (-.1, .05, 1), .9), (3, 6, 0), win=(.22, .72), hand='point')
    soft('give', 1.6, A((-.22, -.45, .72), (.5, -1, -.1), (-.3, 1, 0), (-.15, 0, 1), .4), (6, 6, 0), (8, 0, 0))
    soft('reach', 1.4, A((-.15, -.3, .85), (.5, -1, 0), (-.3, -1, .2), (-.05, -.05, 1), .3), (8, 8, 0), (6, 0, 0))
    soft('recoil', .9, A((.05, -.25, .5), (.5, -1, 0), (0, 0, 1), (-.1, 1, .2), .2), (-10, 8, 0), (-6, 12, 0), sd='LR', win=(.15, .4), mask='full')

    def startle(p, t, ph):
        k = env(ph, 0, .12, .3, 1); M.shift(p, (0, -.03 * k, -.04 * k)); p.bend(-7 * k); p.look(-4 * k)
        for s_, sg in (('L', 1), ('R', -1)):
            p.turn('shoulder' + s_, R(0, 0, sg * 8 * k)); p.arm(s_, **A((.2, -.6, .35), (.5, -.5, -1), (-.3, -.5, 1), (.1, -.3, 1), .15), k=k * .8)
    redo('startle', lambda: M.act(startle, .8, 30))

    @clip('pound', mask='upper', mood='angry')
    def _():
        """A bare fist brought down on a table."""
        def fn(p, t, ph):
            k = env(ph, 0, .2, .7, 1); a = ease((ph - .28) / .12); b = np.exp(-max(0, ph - .4) * 14) * (ph > .4)
            p.bend((4 + 12 * a) * k, 8 * k); p.look(-6 * a * k)
            hi, lo = V(-.16, 1.3, .32), V(-.14, .84 + .02 * b, .46)
            M.grasp(p, 'R', lerp(hi, lo, a), (.6, -1, -.3), (-1, -.3, 0), (-.2, lerp(.5, -.2, a), 1), 1., k=k)
            M.grasp(p, 'L', V(.2, .82, .42), (.6, -1, -.3), (0, -1, 0), (-.2, 0, 1), .2, k=k * .9)
        return M.act(fn, 1.1, 30)

    import more
    more.register(M, add, clip, redo)
