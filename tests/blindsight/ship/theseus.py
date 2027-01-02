"""The whole inside of Theseus, bow to stern, and the light of each of its looks."""
from world import Set
import numpy as np
import drum, bays, marks
from model import A
from parts import downlight, GRAPH

PARTS = dict(dome=bays.dome, bridge=bays.bridge, crypt=bays.crypt, drum=drum.build, spine=bays.spine, fab=bays.fab)
SPAN = dict(dome=(-46, -35.5), bridge=(-35.5, -30), crypt=(-30, -14), drum=(-14, 14), spine=(14, 34), fab=(34, 47))
SEES = dict(dome=['bridge', 'crypt'], bridge=['dome', 'crypt', 'drum'], crypt=['dome', 'bridge', 'drum', 'spine'], drum=['crypt', 'bridge', 'spine', 'fab'], spine=['drum', 'fab', 'crypt'], fab=['spine', 'drum'])


def build(only=None):
    names = only.split(',') if only else list(PARTS)
    z0, z1 = min(SPAN[n][0] for n in names), max(SPAN[n][1] for n in names)
    S = Set('theseus', 'theseus.default', [-8, -0.2, z0, 8, 15.2 if 'drum' in names else 5, z1])
    C = S.channel
    C('key', '#eceeec'); C('key2', '#a8bcd4', 0.8); C('fail', '#e8e4dc'); C('warm', 2700); C('bio', '#a8ecff'); C('fab', '#ffd0a0'); C('hot', '#ff6a28', flicker=0.35)
    C('cryo', '#c4dcff'); C('bridge', '#b0c4ec'); C('red', '#ff3020'); C('emerg', '#ff2a14', 0); C('screen', '#ffffff'); C('tent', 2500); C('guide', '#ffc890')
    C('out', '#ff4a30', 0, live=True); C('nerve', '#50c8e8'); C('holo', '#a0c8f0'); C('aux', '#ffd8b0'); C('dome', '#a8b8d8'); C('side', '#ffdcc0'); C('face', '#ffe8d4')
    for n in names:
        S.region(n, *SPAN[n], sees=SEES[n]); PARTS[n](S)
    def inside(p):
        x, y, z = p
        if z < -36:
            d = A((x, y - 0.2, z + 40)); l = np.linalg.norm(d); return A((0, 0.2, -40)) + d * min(1, 3.6 / l)
        w, h = (2.0, 2.8) if z < -16 else (4.8, 5.0) if z < 14 else (1.0 if not 22 < z < 26 and z < 30 else 2.0, 2.5) if z < 34 else (4.5, 3.8)
        return (np.clip(x, -w, w), min(y, h), z)
    def fitting(S, n, p, d):
        # the galley's key hangs from the same boom as the pendant
        if n == 'g1':
            with S.inz('drum'):
                S.pipe(GRAPH, [(-2.0, 3.3, 6.6), (p[0], 3.3, p[2]), p + (0, 0.05, 0)], 0.025, bend=0.2); downlight(S, p, d, 'face', 0, 0.1, e=3)
    marks.light(S, {k: v for k, v in marks.TALK.items() if S.box6[2] < S.L['marks'][k]['z'] < S.box6[5]}, floor=lambda x, z: drum.fl(x) if abs(z) < 14 else 0, clamp=inside, lamp_at=fitting)
    P = dict(dome=[((0, 1.8, -40), [-4.4, 0, -44.4, 4.4, 4.6, -35.6])], bridge=[((0, 1.6, -32.7), [-3.7, 0, -35.5, 3.7, 3.2, -30])], crypt=[((0, 1.6, -23), [-3.4, 0, -30, 3.4, 3.5, -16])],
             drum=[((0.3, 2.0, -1.5), [-7.5, 0, -14, 7.5, 14.5, 0]), ((0.3, 2.0, 6), [-7.5, 0, 0, 7.5, 14.5, 14])], spine=[((0, 1.5, 18), [-1.8, 0, 14, 1.8, 3.1, 22]), ((0.5, 1.5, 28), [-2.8, 0, 22, 2.8, 3.2, 34])],
             fab=[((0.5, 1.8, 40), [-5.6, 0, 34, 5.6, 4.8, 46])])
    for n in names:
        for p, b in P[n]: S.probe(p, b)
    S.bake = dict(exposure='auto', target=0.5, maxProbes=16000, cell=0.6, maxPoints=50000, spp=64, vspp=160, density=12, maxSize=2048, volume=[-6.5, -0.2, z0, 6.5, 6.5 if 'drum' in names else 5, z1], autoLight=False, bounce=1.15, runtime=dict(faceKeyMax=3.5),
                  cams=[[[1.2, 2.6, 12.5], [-0.5, 3.2, -6], 62]])
    S.look = dict(shade=[0.98, 1.0, 1.03], high=[1.03, 1.0, 0.97], fog=0x0b0c0e, dens=0.006, vig=0.38, bloom=0.07, sat=1.0, vol=0.7, fill=0.18)
    S.variant('ben', share='default'); S.variant('rorschach', share='default')
    S.variant('wake', dict(key=('#b8d0ff', 0.6), key2=('#90a8d8', 0.7), fail=dict(c='#b8d0ff', k=0.6, flicker=0.4, group='fail'), cryo=('#b0ccff', 1.2), warm=0.4, side=0.5, tent=0.3, aux=('#c0d8ff', 0.8), face=('#d8e4ff', 0.9)),
              data=dict(frost=0.8), look=dict(sat=0.85, fog=0x0a0e14), bake=dict(target=0.45))
    S.variant('close', {'*': 0.8, 'out': ('#ff4a30', 0.8), 'key': ('#ece4e4', 0.75), 'key2': ('#e89890', 0.6), 'dome': ('#c0a0b0', 0.8), 'guide': ('#ff7050', 1.0), 'cryo': ('#c8c8e8', 0.8),
                        'side': ('#ffd8c8', 0.85), 'face': ('#ffe0d4', 1.0), 'bio': 0.9, 'screen': 1.0, 'emerg': 0},
              look=dict(fog=0x1a0808, dens=0.008, shade=[1.03, 0.98, 0.99], high=[1.05, 0.99, 0.96], vol=0.8), bake=dict(target=0.45))
    S.variant('night', {'*': 0.15, 'key': 0.0, 'key2': ('#4868c0', 0.45), 'fail': 0, 'side': ('#6078c0', 0.15), 'face': ('#90a8e0', 0.45), 'bio': ('#50a0d0', 0.25), 'warm': 0.1, 'guide': ('#ff9040', 0.8),
                        'screen': 0.5, 'nerve': 0.6, 'tent': 0.3, 'red': 0.6, 'cryo': 0.2, 'holo': 0.3, 'out': 0, 'emerg': 0, 'hot': 0.3},
              look=dict(exp=1.5, meter=[0.04, 0.3, 0.8, 1.1], sat=0.85, vig=0.55, fog=0x03050a, shade=[0.92, 0.98, 1.12]), bake=dict(target=0.12), data=dict(screens=0.7, emit=0.8))
    S.variant('alarm', {'*': 0.15, 'key': 0.0, 'key2': ('#ff4020', 0.2), 'side': ('#ffc0a0', 0.3), 'face': ('#ffb8a0', 0.6), 'emerg': dict(c='#ff3a20', k=1.0, pulse=dict(depth=0.5, hz=0.8), group='emerg'),
                        'fail': dict(c='#ffd8c0', k=0.35, flicker=dict(depth=0.8, hz=2.5), group='fail'), 'out': 0, 'guide': ('#ff4020', 1.2), 'screen': ('#ff8070', 0.8), 'hot': 0.6, 'red': 1.0, 'cryo': ('#ff6040', 0.3)},
              look=dict(meter=[0.06, 0.3, 0.8, 1.2], fog=0x140806, dens=0.01, vig=0.5, vol=1.0, shade=[1.02, 0.97, 0.97], high=[1.05, 0.98, 0.95], sat=0.85), bake=dict(target=0.28), data=dict(alarm=1, grime=1.6, spinK=0.2))
    return S
