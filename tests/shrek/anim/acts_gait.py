"""Gaits: one family for each lead, the special walks, and stepping sideways and back."""
from gait import *

st = lambda n, d='fw': f'pm:style-{n}-{d}@0:30'
heavy = lambda a=.035, t=.05, w=.08: (lambda c: roll(c, a, t, w))
out = lambda x=.16: (lambda c: pose_arms(c, np.stack([x + 0 * c.root[:, 0], -.48 + 0 * c.root[:, 0], .08 + 0 * c.root[:, 0]], 1), .25))

# ------------------------------------------------------------------ heavy: Shrek and other broad bodies
gait('strollH', st('heavyset'), k=1.15, pace=1.05, wide=.03, bob=1.3, g=.45, lean=.04, bow=.05, post_fn=lambda c: out(.14)(roll(c, .03, .05, .08)))
gait('walkH', 'rb:m_walk_fast_01', over=(st('heavyset'), .3), k=1.05, wide=.02, bob=1.3, arms=1.3, g=.45, lean=.06, bow=.05, post_fn=lambda c: out(.14)(roll(c, .035, .06, .1)))
gait('briskH', 'rb:m_walk_fast_02', over=(st('heavyset'), .25), k=1.1, wide=.02, bob=1.3, arms=1.3, g=.5, lean=.1, bow=.05, post_fn=lambda c: out(.14)(roll(c, .03, .05, .1)))
gait('jogH', 'rb:m_run_slow_01', k=1.15, wide=.02, bob=1.2, g=.6, lean=.12, bow=.05, post_fn=heavy(.025, .04, .1))
gait('runH', 'rb:m_run_neutral', k=1.2, pace=1.05, wide=.02, bob=1.2, arms=1.2, g=.7, lean=.18, bow=.05, post_fn=heavy(.02, .04, .12))
gait('sprintH', 'rb:m_run_fast_01', wide=.02, g=.7, lean=.25, bow=.05, post_fn=heavy(.015, .03, .1))

# ------------------------------------------------------------------ light: Fiona
gait('strollP', 'rb:f_walk_self-assured', lean=.0, bow=0, arms=.9, g=.2, post_fn=lambda c: roll(c, .02, .04))
gait('walkP', 'rb:f_walk_neutral_02', k=1.1, lean=.02, bow=0, arms=.8, g=.2, post_fn=lambda c: roll(c, .02, .04))
gait('briskP', 'rb:f_walk_fast_03', k=1.15, pace=1.1, lean=.05, bow=0, arms=.8, g=.25, post_fn=lambda c: roll(c, .015, .03))
gait('jogP', 'rb:f_run_slow_01', k=1.1, lean=.08, bow=0, g=.3)
gait('runP', 'rb:f_run_neutral', k=1.15, pace=1.05, lean=.14, bow=0, g=.35)

# ------------------------------------------------------------------ strutting on short legs: Farquaad
gait('strollS', st('proud'), k=1.2, pace=1.25, lift=1.4, bob=1.5, arms=1.3, lean=-.1, bow=-.05, g=.5, post_fn=lambda c: roll(c, .03, .06, .12))
gait('walkS', 'rb:m_walk_fast_01', over=(st('proud'), .6), k=1.2, pace=1.25, lift=1.3, bob=1.4, arms=1.4, lean=-.08, bow=-.05, g=.5, post_fn=lambda c: roll(c, .03, .06, .12))
gait('jogS', st('proud', 'fr'), k=1.3, pace=1.3, arms=1.3, lean=-.02, bow=0, g=.6, post_fn=lambda c: roll(c, .02, .05, .1))
gait('runS', 'rb:m_run_neutral', k=1.2, pace=1.25, lean=.08, bow=0, g=.6)

# ------------------------------------------------------------------ everyone else: a brisk walk between walking and jogging, and variety
gait('brisk', 'rb:m_walk_fast_02', k=1.1, post_fn=lambda c: roll(c, .02, .03))
gait('briskF', 'rb:f_walk_fast_02', k=1.1, lean=.08, post_fn=lambda c: roll(c, .02, .03))
gait('lope', 'rb:m_run_neutral', k=1.25, pace=1.15, lean=.2)
gait('lopeF', 'rb:f_run_neutral', k=1.2, pace=1.15, lean=.18)
gait('walk_2', 'rb:m_walk_cool_02', k=1.1, post_fn=lambda c: roll(c, .02, .03))
gait('walk_3', st('proud'), k=1.3, pace=1.1)
gait('walk_2F', 'rb:f_walk_neutral_02', k=1.1, lean=.06, post_fn=lambda c: roll(c, .02, .03))
gait('walkOld', 'rb:m_walk_slow_01', k=1.2, pace=1.1, lean=.25, bow=.1, sink=.03, arms=.6)

# moods carried into the walk
gait('walkCross', st('angry'), g=.9, bow=.1, lean=.1)
gait('walkSad', st('depressed'), k=1.5, pace=1.2, lean=.15, bow=.25, arms=.6)
gait('walkGlad', st('elated'), bob=.8, arms=.8)

# ------------------------------------------------------------------ special walks
gait('w_strut', st('strutting'), k=1.3, pace=1.15, arms=1.1, bob=1.2, lean=-.1, bow=-.08, post_fn=lambda c: roll(c, .02, .04, .08))
gait('w_stomp', 'pm:cmu-137-42', k=1.4, pace=1.5, lift=1.6, bob=1.4, wide=.06, g=1, lean=.12, bow=.05, arms=1.3, post_fn=lambda c: out(.2)(roll(c, .04, .07, .1)))
gait('w_tiptoe', 'pm:cmu-120-08', k=1.0, pace=1.5, lift=.8, bob=.7, sink=.03, lean=.18, bow=0, g=.35, post_fn=lambda c: toes(shrug(paws(highstep(c, .16), (.1, -.2, .32)), .18), .6))
gait('w_sneak', st('on-toes-crouched'), k=1.5, pace=1.3, sink=.14, lean=.36, bow=-.12, g=.35, post_fn=lambda c: shrug(paws(c, (.14, -.3, .3), .05, .85, (0, -.6, .8), (0, -.8, -.6)), .12))
gait('w_march', 'pm:cmu-105-19', k=1.2, lean=-.03, bow=0, g=.8)
gait('w_trudge', st('depressed'), k=1.3, pace=1.1, lean=.18, bow=.28, arms=.7)
gait('w_limp', st('limp-left'), k=1.3, pace=1.1, bob=1.5, bow=.15)
gait('w_balance', 'pm:cmu-132-01', k=1.5, pace=1.4, bow=.2, g=.1, post_fn=lambda c: roll(c, .03, .06))
gait('w_skip', st('skip'), hi=2.6)

# ------------------------------------------------------------------ sideways (to the left) and backward
L_, B_ = np.pi / 2, np.pi
gait('sideL', st('neutral', 'sw'), L_, k=1.4, pace=1.2, face_=.5)
gait('sideL2', st('neutral', 'sr'), L_, k=1.3, pace=1.1, face_=.5)
gait('sideR', '~' + st('neutral', 'sw'), -L_, k=1.4, pace=1.2, face_=.5)
gait('sideR2', '~' + st('neutral', 'sr'), -L_, k=1.3, pace=1.1, face_=.5)
gait('backW', 'pm:accad-male2-b5-walk-backwards', B_)
gait('backR', 'pm:accad-female1-c07-run-backwards', B_)
