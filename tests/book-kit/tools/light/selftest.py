"""Checks the Python side: layouts, per-variant geometry, combining scenes and budgets.
PYTHONPATH=tests/book-kit/py python3 tests/book-kit/tools/light/selftest.py"""
import os, sys, tempfile
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../py'))
import light, kitpack
from light import shapes as S, layout
from light.compile import Compiled
from light.scene import for_variant, gather


def test_layout():
    L = layout.read({'footprint': [[0, 0], [6, 0], [6, 4], [3, 4], [3, 7], [0, 7]], 'height': 3,
                     'openings': [{'kind': 'window', 'at': [1.5, 0], 'w': 1.2}, {'kind': 'door', 'at': [6, 2]}],
                     'blocks': [[1, 1, 2, 2], {'at': [4, 1], 'r': 0.4}, {'at': [1, 5], 'size': [1, 0.8, 0.5], 'yaw': 0.5}],
                     'marks': {'start': [4, 0, 3], 'b': [1, 6]}, 'keepClear': [{'at': 'start', 'r': 0.5}], 'paths': [['door0', 'start', 'nope']]})
    assert L.bounds == [0, 0, 0, 6, 3, 7] and len(L.colliders) == 3
    assert L.inside(1, 6) and not L.inside(5, 6)
    assert not L.free(1.5, 1.5) and not L.free(4, 3) and L.free(2.5, 3.5, 0.2)
    p = L.portals()
    assert len(p) == 1 and p[0]['normal'][2] > 0.9
    assert len(L.walls()) == 6 and len(L.paths[0]['points']) == 2
    parts, holes = layout.shell(L)
    assert len(holes) == 1 and parts['floor'].nrm[0, 1] > 0
    m = parts['floor']; a, b, c = m.pos[m.idx[0]]
    assert np.cross(b - a, c - a)[1] > 0, 'floor faces up'
    R = layout.read({'areas': [[0, 0, 4, 4], [4, 0, 8, 2]], 'ceil': 2.5, 'blocks': [[1, 1, 0.5]]})
    assert R.height == 2.5 and len(R.walls()) == 6
    # a whole scene file: its own fields win over the nested layout
    s = light.Scene.load({'kind': 'light-scene', 'id': 'x', 'bounds': [0, 0, 0, 5, 3, 5], 'marks': {'a': {'pos': [1, 0, 1], 'yaw': 2}},
                          'colliders': [{'type': 'box', 'c': [2, 1, 2], 'h': [1, 1, 1]}],
                          'layout': {'footprint': [0, 0, 6, 6], 'marks': {'a': [1, 0, 1], 'b': [2, 0, 2]}, 'blocks': [[1, 1, 3, 3]]}})
    assert s['bounds'][3] == 5 and s['marks']['a']['yaw'] == 2 and 'b' in s['marks'] and len(s['colliders']) == 1
    many = layout.read([{'footprint': [0, 0, 2, 2], 'marks': {'a': [1, 0, 1]}}, {'footprint': [2, 0, 4, 2], 'marks': {'b': [3, 0, 1]}}])
    assert many.bounds[3] == 4 and set(many.marks) == {'a', 'b'}


def room(id, extra=False):
    s = light.Scene(id, indoor=True, sky=False, sun=False)
    s.layout({'footprint': [-2, -2, 2, 2], 'height': 2.6, 'marks': {'m': [0, 0, 0]}})
    s.shell()
    s.add(S.box((1, 0.4, 1), (0.6, 0.8, 0.6)), {'name': 'w', 'color': [0.4, 0.3, 0.2]})
    if extra:
        s.add(S.box((-1, 0.5, -1), (0.5, 1, 0.5)), {'name': 'r', 'color': [0.5, 0.1, 0.1]})
    s.point((0, 2.2, 0), intensity=8 if extra else 4, group='main')
    return s


def test_combine():
    s = light.combine({'a': room('one'), 'b': room('two', True)}, id='both')
    assert len(s['meshes']) == 5 and s['meshes'][-1]['variants'] == ['b']
    d = gather(s.desc)
    A, B = Compiled(s, for_variant(d, 'a')), Compiled(s, for_variant(d, 'b'))
    assert sum(i.on for i in A.items) == 4 and sum(i.on for i in B.items) == 5
    with tempfile.TemporaryDirectory() as t:
        r = s.bake(t, quality='preview', budgetKB=30)
        man, _ = kitpack.load(os.path.join(r['dir'], 'set.bin'))
        assert man['variants']['a']['geo'] == man['variants']['b']['geo']
        assert all(v['kb'] <= 36 for v in man['variants'].values()), man['variants']
        g, _ = kitpack.load(os.path.join(r['dir'], 'geo.bin'))
        assert any(c.get('variants') == ['b'] for c in g['chunks'])
        l, _ = kitpack.load(os.path.join(r['dir'], 'a.lit.bin'))
        assert l['volumes'][0]['shares'] == ['main']


def test_add():
    s = room('add')
    s.variant('a'); s.variant('b', add=[{'pos': [0, 0, 0, 1, 0, 0, 0, 1, 0]}], addLights=[{'type': 'point', 'pos': [0, 1, 0], 'intensity': 2}])
    d = gather(s.desc)
    assert len(Compiled(s, for_variant(d, 'b')).lights) == 2
    assert [i.on for i in Compiled(s, for_variant(d, 'a')).items][-1] is False


if __name__ == '__main__':
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            f(); print('ok', k)
