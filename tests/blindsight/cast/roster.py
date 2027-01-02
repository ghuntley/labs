"""Who is built, and how. See tests/blindsight/cast-list.json."""
import mh
from mh import macro


def suit(base, dark, accent, **o):
    def make(F, hd):
        import wear
        return wear.jumpsuit(F, base, dark, accent, skin=hd.tone, neckP=hd.neckP, **o)
    return dict(make=make)


CAST = {
    'susan': dict(sex='f', age=38, height=1.68, photo='susan', body={**macro(0, weight=0.35, age=0.2), 'torso/measure-hips-circ-incr': 0.4},
                  adj=dict(cheek=1.0), rest={'lip_corner_puller': 0.07}, iris='#6f8a94', iris2='#8a8060', scalp=('#5e4c32', 0.95),
                  hair=('bob', dict(end=0.175, part=0.028), '#8a7350'),
                  wear={'susan': suit('#6c6680', '#3a3646', '#b79ad8', style=2, loose=0.35, seed=3)}),
}
