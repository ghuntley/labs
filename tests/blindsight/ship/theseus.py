"""The whole inside of Theseus, bow to stern, and the light of each of its looks."""
from world import Set
import drum, bays

PARTS = dict(dome=bays.dome, bridge=bays.bridge, crypt=bays.crypt, drum=drum.build, spine=bays.spine, fab=bays.fab)
SPAN = dict(dome=(-46, -35.5), bridge=(-35.5, -30), crypt=(-30, -14), drum=(-14, 14), spine=(14, 34), fab=(34, 47))
SEES = dict(dome=['bridge', 'crypt'], bridge=['dome', 'crypt', 'drum'], crypt=['dome', 'bridge', 'drum', 'spine'], drum=['crypt', 'bridge', 'spine', 'fab'], spine=['drum', 'fab', 'crypt'], fab=['spine', 'drum'])


def build(only=None):
    names = only.split(',') if only else list(PARTS)
    z0, z1 = min(SPAN[n][0] for n in names), max(SPAN[n][1] for n in names)
    S = Set('theseus', 'theseus.default', [-8, -0.2, z0, 8, 15.2 if 'drum' in names else 5, z1])
    C = S.channel
    C('key', '#eceeec'); C('key2', '#a8bcd4', 0.8); C('fail', '#e8e4dc'); C('warm', 2700); C('bio', '#a8ecff'); C('fab', '#ffd0a0'); C('hot', '#ff6a28', flicker=0.35)
    C('cryo', '#a8d0ff'); C('bridge', '#90b0f0'); C('red', '#ff3020'); C('emerg', '#ff2a14', 0); C('screen', '#ffffff'); C('tent', 2500); C('guide', '#ffc890')
    C('out', '#ff4a30', 0, live=True); C('nerve', '#50c8e8'); C('holo', '#a0c8f0'); C('aux', '#ffd8b0'); C('dome', '#a8b8d8'); C('side', '#ffdcc0')
    for n in names:
        S.region(n, *SPAN[n], sees=SEES[n]); PARTS[n](S)
    P = dict(dome=[((0, 1.8, -40), [-4.4, 0, -44.4, 4.4, 4.6, -35.6])], bridge=[((0, 1.6, -32.7), [-3.7, 0, -35.5, 3.7, 3.2, -30])], crypt=[((0, 1.6, -23), [-3.4, 0, -30, 3.4, 3.5, -16])],
             drum=[((0.3, 2.0, -1.5), [-7.5, 0, -14, 7.5, 14.5, 0]), ((0.3, 2.0, 6), [-7.5, 0, 0, 7.5, 14.5, 14])], spine=[((0, 1.5, 18), [-1.8, 0, 14, 1.8, 3.1, 22]), ((0.5, 1.5, 28), [-2.8, 0, 22, 2.8, 3.2, 34])],
             fab=[((0.5, 1.8, 40), [-5.6, 0, 34, 5.6, 4.8, 46])])
    for n in names:
        for p, b in P[n]: S.probe(p, b)
    S.bake = dict(exposure='auto', target=0.5, maxProbes=12000, cell=0.7, autoLight=False, bounce=1.15,
                  cams=[[[1.2, 2.6, 12.5], [-0.5, 3.2, -6], 62]])
    S.look = dict(shade=[0.98, 1.0, 1.03], high=[1.03, 1.0, 0.97], fog=0x0b0c0e, dens=0.006, vig=0.38, bloom=0.07, sat=1.0, vol=0.7, fill=0.18)
    S.variant('ben', share='default'); S.variant('rorschach', share='default')
    S.variant('wake', dict(key=('#a8c8ff', 0.6), key2=('#7090d0', 0.7), fail=dict(c='#a8c8ff', k=0.6, flicker=0.4, group='fail'), cryo=('#90c0ff', 1.2), warm=0.4, side=0.5, tent=0.3, aux=('#c0d8ff', 0.8)),
              data=dict(frost=0.8), look=dict(sat=0.85, fog=0x0a0e14), bake=dict(target=0.45))
    S.variant('close', dict(out=('#ff4028', 1.0), key=('#e8dcd8', 0.8), key2=('#c08890', 0.6), dome=('#c08080', 0.8), guide=('#ff9070', 1.0)), look=dict(fog=0x120a0a, high=[1.05, 0.99, 0.96]))
    S.variant('night', {'*': 0.25, 'key': ('#5878c8', 0.12), 'key2': ('#4060b0', 0.5), 'fail': 0, 'side': ('#7890d0', 0.25), 'bio': ('#60c0e0', 0.45), 'warm': 0.2, 'guide': ('#ff9040', 1.2),
                        'screen': 0.8, 'nerve': 1.0, 'tent': 0.5, 'red': 0.8, 'cryo': 0.4, 'holo': 0.6, 'out': 0, 'emerg': 0, 'hot': 0.4},
              look=dict(exp=1.5, sat=0.95, vig=0.55, fog=0x05070c), bake=dict(target=0.15), data=dict(screens=0.8))
    S.variant('alarm', {'*': 0.15, 'key': 0.0, 'key2': ('#ff4020', 0.2), 'side': ('#ffc0a0', 0.3), 'emerg': dict(c='#ff3a20', k=1.0, pulse=dict(depth=0.5, hz=0.8), group='emerg'),
                        'fail': dict(c='#ffd8c0', k=0.35, flicker=dict(depth=0.8, hz=2.5), group='fail'), 'out': 0, 'guide': ('#ff4020', 1.2), 'screen': ('#ff8070', 0.8), 'hot': 0.6, 'red': 1.0, 'cryo': ('#ff6040', 0.3)},
              look=dict(fog=0x140806, dens=0.01, vig=0.5, vol=1.0, shade=[1.02, 0.97, 0.97], high=[1.05, 0.98, 0.95], sat=0.85), bake=dict(target=0.28), data=dict(alarm=1, grime=1.6, spinK=0.2))
    return S
