"""Bakes the small set in assets/light/fixture used by test/light.test.mjs.
PYTHONPATH=tests/book-kit/py python3 tests/book-kit/tools/light/fixture.py"""
import os, sys, shutil
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../py'))
import light, kitgeo
from light import shapes as S


def scene():
    s = light.Scene('fixture', indoor=True, bounds=[-3, 0, -2, 3, 3, 2])
    s.material('wall', color=[0.6, 0.58, 0.55], roughness=0.9)
    s.material('floor', color=[0.3, 0.2, 0.12], roughness=0.4)
    s.material('red', color=[0.6, 0.05, 0.05])
    s.material('glow', color=[1, 0.8, 0.6], emissive=[1, 0.7, 0.4], emissiveIntensity=4, kind='emissive')
    s.add(S.span(-3.2, -0.2, -2.2, 3.2, 0, 2.2), 'floor')
    s.add(S.span(-3.2, 3, -2.2, 3.2, 3.2, 2.2), 'wall')
    w, holes = S.wall((-3, -2), (3, -2), 3, 0.2, [(4.5, 1.4, 0.9, 2.3)])
    s.add(w, 'wall')
    for h in holes:
        s.portal(**h)
    for a, b in (((3, -2), (3, 2)), ((3, 2), (-3, 2)), ((-3, 2), (-3, -2))):
        s.add(S.wall(a, b, 3)[0], 'red' if a == (3, -2) else 'wall')
    s.add(S.span(-0.05, 0, -2, 0.05, 3, 1.0), 'wall')          # partition
    s.add(S.span(-40, -0.4, -40, 40, -0.2, 40), {'name': 'ground', 'color': [0.2, 0.25, 0.15]}, lit='probe')
    s.add(S.box((1.5, 0.4, 0.5), (0.8, 0.8, 0.8), bevel=0.02), 'floor', lit='vertex')
    s.instance(S.sphere((0, 0.5, 0), 0.3), pos=(-1.5, 0, 0.5), material='wall', tag='ball')
    s.add(S.box((-1.5, 2.95, -0.5), (0.4, 0.05, 0.4)), 'glow')
    post = S.cylinder((0, 0, 0), 0.05, 0.5, 8, material='standard', params={'color': [0.5, 0.5, 0.5]})
    s.instance(post, matrices=[light.xform((x, 0, 1.7)) for x in np.linspace(-2.5, 2.5, 6)])
    s.point((-1.5, 2.6, -0.5), id='lamp', temp=2800, intensity=6, group='lamps')
    s.material('shade', color=[1, 0.8, 0.6], emissive=[1, 0.7, 0.4], emissiveIntensity=3, kind='emissive', group='lamps', emit=False)
    s.add(S.box((-2.5, 1.2, -1.5), (0.3, 0.3, 0.3)), 'shade')
    with s.only('night'):
        s.add(S.box((2.2, 0.3, -1.2), (0.5, 0.6, 0.5)), 'red')
        s.point((2.2, 1.0, -1.2), id='candle', temp=1900, intensity=1.5, flicker='candle')
        s.collider((2.2, 0.3, -1.2), (0.25, 0.3, 0.25))
    s.sun({'azimuthDeg': 180, 'elevationDeg': 35}, intensity=5, temp=5500)
    s.sky('clear', intensity=2)
    s.mark('start', (1.5, 0, 1.2), 3.14)
    s.collider((1.5, 0.4, 0.5), (0.4, 0.4, 0.4))
    s.camera('main', (2.5, 1.6, 1.6), (0, 1, -1))
    s.probe((1.5, 1.5, 0), [0, 0, -2, 3, 3, 2], size=64)
    s.volume([-3, 0, -2, 3, 3, 2], cell=0.5)
    s.variant('day')
    s.variant('night', sun=False, sky='night', lightScale={'lamps': 1.5}, hide=['ball'], data={'mood': 'dark'})
    s.variant('cheap', bake={'profile': 'volume'})
    s['data'] = {'mood': 'calm', 'room': 1}
    s.settings(density=10, maxSize=256, budgetKB=60, compact=False, keys=3, lossless='auto')
    return s


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../assets/light')
    for d in ('fixture', 'fixture-relight', 'fixture-volume'):
        shutil.rmtree(os.path.join(out, d), ignore_errors=True)
    scene().bake(out, quality='preview')
    # the same room as a relight bake; test/light.test.mjs builds matching host meshes
    for name, prof in (('fixture-relight', 'full'), ('fixture-volume', 'volume')):
        s = scene(); s['id'] = name; s['mode'] = 'relight'
        del s['variants']['cheap']
        s['meshes'] = [e for e in s['meshes'] if e.get('lit') != 'probe']
        s['instances'] = []
        for i, e in enumerate(s['meshes']):
            e['key'] = f'k{i}'
        s.settings(profile=prof, budgetKB=40, compact=True)
        s.bake(out, quality='preview')
