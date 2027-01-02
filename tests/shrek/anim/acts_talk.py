"""Conversation: stretches of talk, single gestures and listeners' responses."""
from converse import *

# ------------------------------------------------------------------ stretches of talk
AC = 'pm:accad-female1-d3-conversation-gestures'
TALK = {
    'say': ['rb:m_gestic_talk_neutral_03', 'rb:m_gestic_talk_neutral_04', 'pm:cmu-18-08_a', 'rb:m_gestic_talk_neutral_01'],
    'sayF': ['rb:f_gestic_talk_neutral_04', 'rb:f_gestic_talk_neutral_03', AC + '@20:30', 'rb:f_gestic_talk_relaxed_02'],
    'sayCalm': ['rb:m_gestic_talk_relaxed_01', 'rb:m_gestic_talk_relaxed_02', 't_talkwarm.2'],
    'sayCalmF': ['rb:f_gestic_talk_relaxed_01', 'rb:f_gestic_talk_relaxed_02', 't_talkwarm.3'],
    'sayAngry': ['rb:m_gestic_talk_angry_01', 'rb:m_gestic_talk_angry_02', 't_talkbig.4'],
    'sayAngryF': ['rb:f_gestic_talk_angry_02', 'rb:f_gestic_talk_angry_01', 'rb:f_gestic_talk_femalestressed_01'],
    'sayCross': ['x_talkcross.2', 'rb:m_gestic_talk_angry_02@4:', 'x_talkcross.3'],
    'sayCrossF': ['rb:f_gestic_talk_angry_01', 'x_talkcross.2', AC + '@30:40'],
    'sayFirm': ['x_talkfirm.1', 'x_talkfirm.4'],
    'sayExcited': ['rb:m_gestic_talk_excited_01', 'rb:m_gestic_talk_excited_02', 't_talkbig.0'],
    'sayExcitedF': ['rb:f_gestic_talk_excited_01', 'rb:f_gestic_talk_excited_02', 'rb:f_gestic_talk_neutral_05'],
    'sayNervous': ['rb:m_gestic_talk_nervous_01', 't_talkshy.3'],
    'sayNervousF': ['rb:f_gestic_talk_nervous_02', 'rb:f_gestic_talk_nervous_01'],
    'sayProud': ['rb:m_gestic_talk_self_assured_01', 'rb:m_gestic_talk_self_assured_02', 'x_talkpomp.3'],
    'sayProudF': ['rb:f_gestic_talk_self-assured_01', 'rb:f_gestic_talk_self-assured_02', 'x_talkpomp.3'],
    'sayCool': ['rb:m_gestic_talk_cool', 'x_talkdry.2'],
    'sayCoolF': ['rb:f_gestic_talk_cool', 'x_talkdry.2'],
    'saySad': ['rb:m_gestic_talk_sad_01', 't_talksad.3'],
    'saySadF': ['rb:f_gestic_talk_neutral_02', 't_talksad.3'],
    'saySly': ['t_talksly.0', 't_talksly.3'],
    'host': ['rb:m_gestic_talk_neutral_05', 't_talkbig.5', 'pm:cmu-18-08_b'],
    'hostF': ['rb:f_gestic_presentation_right_01', 't_talkbig.5', 'pm:cmu-18-08_b'],
    'sitSay': ['rb:m_gestic_talk_neutral_03', 'x_talksit.2', 'rb:m_gestic_talk_self_assured_02'],
    'sitSayF': ['rb:f_gestic_talk_neutral_04', 'rb:f_gestic_talk_relaxed_02', 'rb:f_gestic_talk_self-assured_02'],
    'tableSay': ['t_talkwarm.2', 'rb:m_gestic_talk_cool'],
}
for fam, L in TALK.items():
    F = 'F' if fam.endswith('F') else ''; base = fam.rstrip('F') if F else fam
    for i, s in enumerate(L):
        o = dict(k=1.15)
        if base == 'saySad': o = dict(k=.6, lean=.08, post_fn=lambda c: look(shrug(c, -.06), .12))
        if base == 'sayAngry': o = dict(k=1., g=.6)
        if base == 'sayCross': o = dict(k=.85, g=.4, kt=.6)
        if base == 'sayFirm': o = dict(k=1., g=.4)
        if base == 'sayNervous': o = dict(k=1.3, post_fn=lambda c: shrug(c, .08))
        if base == 'sayProud': o = dict(k=1.1, lean=-.06)
        if base == 'host': o = dict(k=1.)
        if base == 'sitSay': o = dict(k=1.1, post_fn=lambda c: lap(c))
        if base == 'tableSay': o = dict(k=1., post_fn=lambda c: lap(c, -.2, .3))
        if s.startswith('t_'): o['k'] = o.get('k', 1) * 1.2
        talk(base + (f'_{i + 1}' if i else '') + F, s, **o)

# ------------------------------------------------------------------ gestures
PT = (.05, 1.)
def many(name, srcs, **kw):
    for i, s in enumerate(srcs):
        src, at = (s.split('#')[0], '#' + s.split('#')[1]) if '#' in s else (s, None)
        say('g_' + name + (f'_{i + 1}' if i else ''), src, at=at, **kw)

many('offer', ['t_offer.4', 'rb:m_gestic_talk_neutral_03#0', 'rb:f_gestic_talk_relaxed_02#0'], to=(.1, -.4, .65), palm='up', w=.6)
many('beat', ['t_beat.0', 'rb:m_gestic_talk_neutral_04#0', 'rb:f_gestic_talk_neutral_04#1'], to=(-.05, -.35, .55), palm='in', w=.6, g=.5, beats=.12)
many('explain', ['t_explain.4', 'rb:m_gestic_talk_self_assured_02#0', 'rb:f_gestic_talk_excited_01#0'], hands='LR', to=(.05, -.42, .55), palm='up', w=.55, pw=.5, k=1.1)
many('open', ['t_open.1', 't_open.3', 'rb:m_gestic_talk_excited_01#0'], hands='LR', frm=(-.2, -.45, .5), to=(.35, -.38, .5), palm='up', w=.7)
many('self', ['t_self.0', 't_self.4', 't_self.1'], frm=(-.1, -.4, .5), to=(-.2, -.3, .28), palm='chest', w=.95, pw=.9, pole=(.8, -1, 0))
many('reach', ['t_reach.0', 't_reach.2'], to=(-.1, -.3, .85), palm='up', w=.6, lean=.06)
many('spread', ['t_spread.1', 't_spread.5', 't_spread.3'], hands='LR', to=(.65, -.2, .45), palm='open', w=.6, g=.05, lean=-.06)
many('raise', ['t_raise.0', 't_raise.2'], hands='LR', to=(.5, .45, .3), palm='open', w=.8, g=.1, pole=(1, -.5, 0))
many('pump', ['fistpump.0', 'fistpump.3'], to=(.15, -.2, .5), palm='fist', w=.8, g=1, beats=.12)
many('wag', ['t_wag.0', 't_wag.3'], to=(-.05, -.2, .55), palm=([0, 1, .3], [-.6, 0, .8]), w=.7, g=PT, post_fn=lambda c, e: reach(c, 'R', np.outer(shake(c, 3, .04, e), [1, 0, 0]), 1))
many('nudge', ['rb:m_gestic_talk_cool#0', 'rb:f_gestic_talk_cool#0'], to=(.05, -.4, .65), palm=([-.2, .1, 1], [0, -1, 0]), w=.8, g=PT)
many('sweep', ['t_sweep.5', 't_sweep.1'], frm=(-.3, -.4, .6), to=(.65, -.2, .45), palm=([.8, .15, .6], [0, 1, .2]), w=.75, g=.05)
many('chinup', ['t_self.2'], frm=(-.1, -.45, .4), to=(-.15, -.32, .28), palm=([-.2, 1, 0], [-.3, 0, -1]), w=.95, g=.75, lean=-.1, post_fn=lambda c, e: look(c, -.15 * e, .15 * e))
many('brush', ['dismiss.1', 'dismiss2.5', 'rb:m_gestic_listen_deny_05'], kt=.5, frm=(-.3, -.25, .55), to=(.4, -.4, .45), palm=([.8, -.2, .6], [.2, -1, 0]), w=.75)
many('flat', ['t_flat.1', 't_flat.3'], frm=(-.3, -.4, .55), to=(.4, -.4, .5), palm='down', w=.8, g=.1)
many('shrug', ['shrug.1', 'rb:m_gestic_shrug_02', 'rb:f_gestic_shrug_02'], hands='LR', to=(.45, -.5, .4), palm='up', w=.7, pole=(.2, -1, -.3), post_fn=lambda c, e: look(shrug(c, .2, e), 0, 0, .1 * e))
many('why', ['t_why.3', 't_why.1', 't_why.4'], hands='LR', to=(.4, -.4, .55), palm='up', w=.6, beats=.08, lean=.05)
many('chop', ['t_chop.0', 't_chop.2', 'rb:m_gestic_talk_angry_01#0'], frm=(-.1, -.1, .55), to=(-.1, -.42, .6), palm='in', w=.8, g=.1, beats=.08)
many('jab', ['t_jab.4', 't_jab.2', 'rb:m_gestic_talk_angry_02#0'], to=(-.1, -.1, .9), palm=([0, 0, 1], [-.5, -1, 0]), w=.7, g=PT, beats=.05, lean=.06)
many('slam', ['t_slam.1', 't_slam.3'], hands='LR', frm=(0, -.05, .5), to=(0, -.55, .55), palm='in', w=.85, g=1, lean=.1)
many('shake', ['t_shake.0', 't_shake.2'], hands='LR', to=(.15, -.25, .5), palm='fist', w=.75, g=.8, kt=.6)
many('creep', ['t_creep.0'], to=(-.1, -.3, .6), palm=([-.3, .5, .8], [-.5, -.6, .3]), w=.8, g=.5, kt=.3, lean=.1)
many('halt', ['t_halt.2', 't_halt.4'], hands='LR', to=(.1, -.25, .6), palm='stop', w=.6, pw=.9, g=.05, lean=-.06)
many('gape', ['t_gape.0', 't_gape.1'], hands='LR', to=(.5, -.3, .4), palm='open', w=.7, g=.1, kt=.4, lean=-.08, post_fn=lambda c, e: shrug(c, .12, e))
many('clutch', ['t_fidget.1'], hands='LR', to=(-.28, -.3, .32), palm='in', w=.9, g=.9, post_fn=lambda c, e: shrug(c, .12, e))
many('nape', ['t_nape.0', 't_nape.2'], g=.3, post_fn=lambda c, e: hands_on(look(c, .08 * e, 0, -.08 * e), 'R', [.16, -.14, -.03], [-.6, .6, -.4], [-.6, 0, .6], e * .9, skull, (1, .1, .6)))
many('scratch', ['rb:m_idle_scratch_head_02', 'rb:f_idle_scratch_head_01'], g=None, post_fn=lambda c, e: hands_on(c, 'R', [.15, .02, .03], [-.5, .8, -.2], [-1, -.3, 0], e * .8, skull))
many('fidget', ['t_fidget.0', 't_fidget.2'], hands='LR', to=(-.28, -.5, .4), palm=([-.7, .4, .5], [-.6, 0, -.6]), w=.85, g=.45, k=1.5)
many('drop', ['t_drop.1', 't_drop.3'], to=(.05, -.5, .5), palm='up', w=.6, hold=.3, post_fn=lambda c, e: look(c, .08 * e))
many('plead', ['plead.2'], hands='LR', to=(-.3, -.25, .45), palm=([0, 1, .3], [-1, 0, 0]), w=.95, pw=.9, g=.3, beats=.06, lean=.08)
many('beg', ['t_beg.0', 't_beg.2'], hands='LR', to=(-.1, -.4, .7), palm='up', w=.7, g=.3, lean=.1)
many('hush', ['shush.3'], lean=.1, post_fn=lambda c, e: hands_on(c, 'R', [.1, -.1, .08], [-.3, 1, .3], [-1, 0, -.3], e))
def singing(c, e):
    c = ik(c, 'armL', c.P['armL'] + np.array([-.2, -.3, .28]) * .55, e * .95, pole=[.8, -1, 0]); c = palms(c, *PALM['chest'], e * .9, 'L')
    c = ik(c, 'armR', c.P['armR'] + np.array([-.7, .05, .5]) * .55, e * .8, pole=[-.6, -1, 0])
    return palms(c, [.5, .4, .7], [0, 1, .3], e * .8, 'R')
many('serenade', ['t_serenade.1', 't_serenade.3'], hands='LR', g=.05, lean=-.06, post_fn=singing)

# ------------------------------------------------------------------ listening
nodding = lambda c, e: look(c, .16 * np.maximum(0, np.sin(np.arange(len(c)) / c.fps * 11)) * e)
shaking = lambda c, e: look(c, .03 * e, shake(c, 2, .2, e))
for i, s in enumerate(['rb:m_gestic_listen_accept_01', 'rb:m_gestic_listen_accept_04', 'rb:f_gestic_listen_accept_02']): hear('h_nodd' + (f'_{i + 1}' if i else ''), s, 1.5, post_fn=nodding)
for i, s in enumerate(['rb:m_gestic_listen_deny_02', 'rb:f_gestic_listen_deny_02', 'rb:f_gestic_listen_deny_03']): hear('h_nay' + (f'_{i + 1}' if i else ''), s, 1.2, post_fn=shaking)
hear('h_flinch', 'x_startle.4', .4, post_fn=lambda c, e: shrug(spine(c, -.1 * e), .15, e))
hear('h_flinch_2', 'rb:m_gestic_listen_deny_04', 1.2, post_fn=lambda c, e: shrug(spine(c, -.1 * e), .12, e))
hear('h_lean', 'rb:m_gestic_listen_neutral_03', 1.5, post_fn=lambda c, e: look(spine(c, .1 * e), -.06 * e))
hear('h_lean_2', 'rb:f_gestic_listen_neutral_03', 1.5, post_fn=lambda c, e: look(spine(c, .1 * e), -.06 * e))
hear('h_tilt', 'rb:m_gestic_listen_relaxed_01', 1.5, post_fn=lambda c, e: look(c, 0, 0, .16 * e))
hear('h_tilt_2', 'rb:f_gestic_listen_neutral_02', 1.5, post_fn=lambda c, e: look(c, 0, 0, -.16 * e))
giggle = lambda c, e: look(shrug(spine(c, .06 * e), .08, np.abs(shake(c, 2.5, 1, e))), -.08 * e)
hear('h_chuckle', 'rb:m_gestic_laugh_loud', 1.5, post_fn=giggle)
hear('h_chuckle_2', 'rb:f_gestic_laugh_loud', 1.5, post_fn=giggle)
