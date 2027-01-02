"""The whole inside of Theseus, bow to stern."""
from world import Set
import drum


def build(only=None):
    S = Set('theseus', 'theseus.default', [-8, -0.2, -45, 8, 15.2, 46] if not only else [-8, -0.2, -14, 8, 15.2, 14])
    C = S.channel
    C('key', '#e6ecf0'); C('key2', '#c8d4dc', 0.8); C('fail', '#e6ecf0'); C('warm', 2900); C('bio', '#c4f0ff'); C('fab', '#ffb060'); C('hot', '#ff6a28', flicker=0.35)
    C('cryo', '#b8d8ff'); C('bridge', '#7aa0d8'); C('red', '#ff3020'); C('emerg', '#ff2a14', 0); C('screen', '#ffffff'); C('tent', 2700); C('guide', '#ffc890')
    C('out', '#ff4a30', 0, live=True); C('nerve', '#60c8e8'); C('holo', '#70c0ff'); C('aux', '#ffd0a0'); C('dome', '#8098c8')
    drum.build(S)
    if only: S.data['partial'] = True
    S.probe((0.5, 2.2, -1.0), [-7.5, 0, -14, 7.5, 14.5, 14])
    S.bake = dict(exposure='auto', target=0.5, cams=[[[1.2, 2.6, 12.5], [-0.5, 3.2, -6], 62], [[0, 1.3, -2.2], [1.6, 1.1, -3.5], 60]])
    S.look = dict(shade=[0.98, 1.0, 1.03], high=[1.03, 1.0, 0.97], fog=0x0a0b0c, dens=0.006, vig=0.4, bloom=0.08)
    return S
