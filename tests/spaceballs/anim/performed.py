# Which takes become which clips of assets/anim/more.bin. See more.py for the tools and js/anim/takes.js for their use.
import numpy as np


def build(X):
    each, G, put, src, hold, fit, META = X.each, X.G, X.put, X.src, X.hold, X.fit, X.META
    by = lambda g, m, f: m if g == 'm' else f

    def seat(a, b, up=.3, att=.5, fps=10):
        return lambda t, g: hold(X.upright(t.cut(a, b).centre().face(), up).attend(att, .25, .6), 0, None, fps)

    def stand(a=0, b=8, att=.5, fps=10, k=.5):
        return lambda t, g=None: hold(t.cut(a, b).centre(k).face().attend(att, .25, .6), 0, None, fps)

    def talk(a=1.5, b=10.5, fps=15):
        return lambda t, g=None: hold(t.cut(a, b).centre(.4).face().attend(), 0, None, fps)

    # ---------------------------------------------------------------- sitting
    each('seatA', 'sit_chair_idle_neutral_01', seat(0, 9, .2))
    each('seatB', 'sit_chair_idle_neutral_02', lambda t, g: seat(5.5, 11)(t, g))
    each('seatC', 'sit_chair_idle_waiting_01', seat(1, 10))
    each('seatD', 'sit_chair_breathe_01', seat(0, 8, .3))
    each('seatEasy', 'sit_chair_idle_relaxed_01', seat(4.5, 11, .4))
    each('seatNervy', 'sit_chair_idle_nervous_01', seat(3, 11, .3), only='m')
    each('seatThink', 'sit_chair_gestic_thoughtful', lambda t, g: seat(2.5, by(g, 10, 7.5), .3)(t, g))
    each('seatTable', 'sit_table_idle_neutral_01', seat(1, 10, .4))
    each('seatTable2', 'sit_table_idle_neutral_02', seat(1, 10, .5))
    G('seatSay', 'g_sittalk_1', talk(0, 8, 15), True)
    G('seatSay2', 'g_sittalk_3', talk(0, 8, 15), True)
    G('seatArgue', 'g_sitargue_2', lambda t: hold(t.cut(0, 6).centre(.4).face().attend(.5).amp(.8), 0, None, 15), True)
    G('seatGlad', 'g_sitglad_3', talk(0, 6, 15), True)
    G('wheel', 'g_drive2_3', lambda t: X.grips(hold(X.upright(t.cut(0, 6).centre().face(), .5).attend(.3), 0, None, 12), .8), True)
    G('keys', 'g_piano_2', lambda t: X.grips(hold(t.cut(.5, 6).centre().face(), 0, None, 20), .35), True)
    G('typing', 'g_type_1', lambda t: X.grips(hold(t.cut(.5, 6).centre().face(), 0, None, 20), .35), True)

    # ---------------------------------------------------------------- standing and talking
    each('idleD', 'idle_neutral_05', stand(0, 10, .6))
    each('idleE', {'m': 'm_idle_neutral_06', 'f': 'f_idle_neutral_08'}, stand(0, 10, .6))
    each('idleF2', 'idle_waiting_02', stand(0, 8, .6))
    each('say3', 'gestic_talk_neutral_03', talk(), True)
    each('say4', 'gestic_talk_neutral_04', talk(), True)
    each('say5', 'gestic_talk_neutral_05', talk(), True)
    each('sayCalm2', 'gestic_talk_relaxed_02', talk(2.5, 11), True)
    each('sayProud2', {'m': 'm_gestic_talk_self_assured_02', 'f': 'f_gestic_talk_self-assured_02'}, talk(), True)
    each('sayAngry2', 'gestic_talk_angry_02', talk(), True, only='f')
    each('sayExcited2', 'gestic_talk_excited_02', talk(.5, 10), True, only='f')
    each('sayShow', 'gestic_presentation_right_01', talk(1.5, 10.5), True)
    each('hear2', 'gestic_listen_neutral_02', stand(1, 10, .4), True)
    each('hearCross', 'gestic_listen_angry_01', stand(2, 11, .4), True)
    each('hearNervy', 'gestic_listen_nervous_01', stand(2, 11, .4), True)

    # ---------------------------------------------------------------- held poses
    each('ready', 'idle_breathe_01', lambda t, g: hold(t.cut(0, 2.7).centre().face(), 0, None, 10), True)
    each('hurrah', {'m': 'm_cheer_02', 'f': 'f_wave_02'}, lambda t, g: hold(t.cut(*by(g, (.8, 8.4), (4.4, 6.6))).centre(.4).face(), 0, None, 20), True)
    each('applause', 'claphands_01', lambda t, g: hold(t.cut(1, 6).centre(.4).face().attend(.5), 0, None, 30, .5), True)
    G('reel', 'g_daze_2', lambda t: hold(X.lift_head(X.upright(t.cut(.3, 6).centre(.6).face().amp(1.3), .5), .8), 0, None, 15), True, floor=1)
    G('folded', 'g_crossed_0', stand(0, 8, .4), True, floor=1)
    G('atEase', 'g_behind_0', stand(0, 8, .4), True, floor=1)
    G('akimbo', 'g_hips_0', stand(0, 8, .4), True, floor=1)
    G('inPockets', 'g_pockets_0', stand(0, 8, .4), True, floor=1)
    G('yield', 'g_handsup_0', lambda t: X.grips(stand(.8, 3.2, .4, 12)(t), .1), True, floor=1)
    G('aimLong', 'g_aim_1', lambda t: X.grips(hold(X.aim_along(t.cut(1, 6).centre(.4)), 0, None, 12), .8), True, floor=1)
    G('cringe', 'g_cower2_2', lambda t: X.grips(hold(X.lift_head(X.upright(t.cut(0, 5).centre(.4).face(), .3), .5), 0, None, 15), .2), True, floor=1)
    G('cringe2', 'g_cower2_0', lambda t: X.grips(hold(X.lift_head(X.upright(t.cut(0, 6).centre(.4).face(), .2), .5), 0, None, 15), .2), True, floor=1)
    G('heave', 'g_push2_5', lambda t: X.grips(hold(X.lift_head(X.upright(X.aim_along(t.cut(.5, 6).centre(.4)), .5), .4), 0, None, 15), .1), True, floor=1)
    G('frenzy', 'g_panic2_2', lambda t: X.grips(hold(t.cut(0, 4).centre(.3).face(), 0, None, 24, .5), .1), True, floor=1)
    G('frenzy2', 'g_panic2_4', lambda t: X.grips(hold(t.cut(.8, 4).centre(.3).face(), 0, None, 24, .5), .1), True, floor=1)
    G('modest', 'g_cover_0', lambda t: X.grips(stand(1.5, 6, .4, 12)(t), .1), True, floor=1)

    # ---------------------------------------------------------------- on the floor
    def rest(s, back=True, a=None, y=.13):
        t = src(s)
        if t is None: return None
        c = X.lying(t.cut(t.d - 1.6 if a is None else a, None if a is None else a + 3), back)
        return hold(X.on_floor(c, y), 0, None, 8)
    out, prone, asleep = rest('a_fall_4'), rest('a_trip_3', False, y=.15), rest('g_sleep_0', True, 2.5)
    if out is not None: out = X.relax_arms(out, .8)
    put('out', out, True); put('prone', prone, True); put('asleep', asleep, True)
    G('floored', 'a_knock_2', lambda t: X.fall(t, 'knock', True, out))
    G('stumble', 'a_trip_3', lambda t: X.fall(t, 'trip', False, prone))
    G('getUp', 'a_getup_3', lambda t: X.rise(t, 'getup', out))
    G('getUpF2', 'a_getupf_0', lambda t: X.rise(t, 'getup', prone))

    # ---------------------------------------------------------------- actions
    def one(act, **k):
        amp = k.pop('amp', 1); end = k.pop('end', 0); span = k.pop('span', None); mir = k.pop('mir', ''); grip = k.pop('grip', None); xz = k.pop('xz', .5)
        def f(t, g=None):
            if g and g in mir or mir is True: t = t.mirror()
            o = {a: (v[g] if isinstance(v, dict) else v) for a, v in k.items()}
            c = fit(t.face(0, .3).centre(xz, 0), act, **o)
            if amp != 1: c = c.amp(amp, about=0)
            if grip is not None: c = X.grips(c, grip)
            return X.settle(c, end) if end else c
        return f
    mf = lambda m, f: {'m': m, 'f': f}

    each('nodA', 'gestic_listen_accept_02', one('nod', part='head', peak='max', most=1.8, end=.3, a=mf(.4, .35), hit=mf(.8, .62), b=mf(1.9, 1.6)))
    each('shakeA', {'m': 'm_gestic_listen_deny_01', 'f': 'f_gestic_listen_deny_02'}, one('shake', part='head', peak='max', most=2, end=.3))
    each('shrugA', 'gestic_shrug_02', one('shrug', most=2.4, amp=1.5))
    each('shrugS', 'sit_chair_gestic_shrug_02', one('shrug', most=2.4, amp=1.3))
    each('waveA', 'wave_01', one('wave', part='R'))
    each('scratchA', 'idle_scratch_head_01', one('scratch', part='R'))
    each('scratchB', 'idle_scratch_head_02', one('scratch', part='R'), only='m')
    each('scratchS', 'sit_chair_idle_scratch_head', one('scratch', part='R'))
    each('wipeA', 'idle_touch_face_01', one('wipe', part='R'))
    each('yawnA', 'idle_yawn_01', one('yawn', part='R', peak='max'))
    each('laughA', 'gestic_laugh_loud', one('laugh', a=mf(.5, .5), hit=mf(1.1, .9), b=mf(3.6, 3.4), most=2, hold_end=True, end=.25, amp=1.2))
    each('laughB', 'gestic_laugh_extreme', one('laugh', a=mf(.4, 1.6), hit=mf(1.1, 2.1), b=mf(3.2, 4.6), most=2, hold_end=True, end=.25, amp=.45))
    each('cheerA', {'m': 'm_cheer_04', 'f': 'f_wave_02'}, one('cheerOnce', a=mf(.4, 1.1), hit=mf(.9, 1.6), b=mf(4.4, 3.3), most=2.2))
    G('cheerB', 'a_cheer_1', one('cheerOnce', grip=.9))
    G('cheerC', 'a_leap_0', one('cheerOnce', a=.3, hit=.8, b=1.95, most=2.4, grip=.9))

    G('saluteA', 'a_salute_1', one('saluteOnce', part='R', grip=.05, most=2.4))
    G('pointA', 'a_point_1', one('point', part='R', hold_end=True, most=2.6))
    G('pressA', 'a_press_2', one('press', part='R', most=2.6))
    G('gaspA', 'a_gasp_1', one('gasp', part='R', hold_end=True, most=3, grip=.2))
    G('gaspB', 'a_gasp_4', one('gasp', part='R', hold_end=True, most=3, grip=.2))
    G('palmA', 'a_facepalm_1', one('facepalm', part='R', hold_end=True, most=2.4, grip=.2))
    G('hitA', 'a_hit_3', one('hit', a=.03, hit=.25, b=1.1, most=3, hold_end=True, end=.4, grip=.3))
    G('hitB', 'a_hit_7', one('hit', a=.1, hit=.4, b=1.2, most=3, hold_end=True, end=.4, grip=.3))
    G('hitC', 'a_struck_0', one('hit', a=.5, hit=.85, b=1.7, most=3, hold_end=True, end=.4, xz=.2, grip=.3))
    G('bumpA', 'a_bump_1', one('bump', a=0, hit=.35, b=1.3, most=2.5, hold_end=True, end=.4, xz=.15, grip=.15))
    G('recoilA', 'a_recoil_0', one('recoil', a=0, hit=.3, b=1.5, most=3, hold_end=True, end=.35, xz=.2, grip=.1))
    G('startleA', 'a_gasp_3', one('startle', a=.1, hit=.45, b=1.5, most=3, hold_end=True, grip=.1))
    G('hurtA', 'a_hurt_0', one('groin', a=1.2, hit=1.75, b=3.4, most=2.8, hold_end=True, grip=.4))
    G('bowA', 'a_bow_0', one('bow', a=.1, hit=1.0, b=2.4, most=2.2, amp=.8))
    G('shoveA', 'a_shove_2', one('shove', a=.3, hit=.7, b=1.6, most=2.4, grip=.1))
    G('punchA', 'a_punch_2', one('punch', a=.3, hit=.62, b=1.2, most=2.4, grip=1))
    G('slapA', 'a_slap_0', one('slap', a=.3, hit=.8, b=1.5, most=2.4, grip=.05))
    G('throwA', 'a_throw_3', one('throw', a=.4, hit=1.15, b=1.8, most=2.4))
    G('pickA', 'a_pickup_0', one('pickup', a=1.1, hit=2.0, b=3.1, most=2.4))

    def jump(t):
        D, H = META['jump']; y = t.h[:, 1]; top = y.argmax(); lo = y[:top].argmin(); land = top + y[top:].argmin()
        return t.face(0, .3).centre(.3, 0).warp([(0, t.t[lo] - .2), (.14, t.t[lo]), (H, t.t[top]), (.68, t.t[land]), (D, min(t.d, t.t[land] + .25))])
    G('jumpA', 'a_leap_1', jump); G('jumpB', 'a_leap_3', jump)

    # ---------------------------------------------------------------- idle business, at its own pace
    def tic(most=4.5, part='arms', mir=''):
        def f(t, g):
            if g in mir: t = t.mirror()
            s = X.activity(t, part); on = np.nonzero(s > s.max() * .12)[0]
            a, b = max(0, t.t[on[0]] - .2), min(t.d, t.t[on[-1]] + .3)
            return X.settle(t.centre(.5, 0).warp([(0, a), (min(most, b - a), b)], 15), .15)
        return f
    each('ticLook', 'idle_look_around_01', tic(4, 'head'))
    each('ticHair', 'idle_touch_hair_01', tic(4, mir='m'))
    each('ticBrush', 'idle_dust_01', tic(3.5))
    each('ticFace', 'idle_touch_face_01', tic(4))
    each('ticScratch', 'idle_scratch_head_01', tic(4))
    each('ticShrug', 'gestic_shrug_02', tic(3))
    each('ticNeck', 'idle_roll_head_01', tic(5, 'head'))
    each('ticYawn', 'idle_yawn_01', tic(4))
    each('sitTicA', 'sit_chair_idle_touch_face', tic(4.5))
    each('sitTicB', 'sit_chair_idle_touch_hair', tic(4.5))
    each('sitTicC', 'sit_chair_idle_scratch_head', tic(4.5))
    each('sitTicD', 'sit_chair_gestic_shrug_02', tic(3))
