"""Fixed review jobs for studio.mjs.
  python3 review.py lips|moods|contact > jobs.json"""
import json, sys, math
PI = math.pi
LOOK = "c.a.look([X+0.25, 1.68, Z+2.2]);"


def lip(i, ch, who, say, marks):
    return {'id': i, 'ch': ch, 'cast': {'a': [who, 0, 0, 0]}, 'do': LOOK, 'say': say, 'open': True, 'pre': 0.3,
            'times': [m[0] for m in marks], 'labels': [m[1] for m in marks], 'cam': {'face': 'a', 'a': 0.22, 'd': 0.7}}


LIPS = [
    lip('1-renton', 'chase', 'renton', 'Loose change, missus', [(0.24, 'lOOse'), (0.34, 'looSe'), (0.55, 'chAnge'), (0.89, 'Missus'), (1.55, '(pause)'), (1.90, 'Been'), (2.27, 'sAving')]),
    lip('2-begbie', 'begbie', 'begbie', 'You talking to me', [(0.35, 'tAlking'), (0.71, 'tO'), (0.78, 'Me'), (0.87, 'mE'), (0.97, 'Pal'), (1.12, 'pAl'), (3.37, 'Are')]),
    lip('3-spud', 'chase', 'spud', 'Beautiful. Beautiful', [(1.41, 'Beautiful'), (1.73, 'beaUtiful'), (2.04, 'beautiFul'), (2.6, '(pause)'), (3.38, 'tO'), (3.82, 'dOwn'), (5.5, 'yEar')]),
    lip('4-renton', 'begbie', 'renton', 'So what really happened', [(0.38, 'whAt'), (0.81, 'reallY'), (0.98, 'hAppened'), (1.06, 'haPPened'), (1.57, 'yOU'), (1.80, 'Franco'), (2.60, 'vOlley')]),
]


def mood(i, who, m):
    return {'id': i, 'cast': {'a': [who, 0, 0, 0, 'idle', {'mood': m}]}, 'do': LOOK, 'open': True, 'at': 1.2, 'cam': {'face': 'a', 'a': 0.22, 'd': 0.7}}


MOODS = [mood(f'{k:02d}-{m}', 'renton', m) for k, m in enumerate('calm warm joy wry smug surprise angry furious fear sad grief pain disgust confused weary'.split())]


def pair(i, kind, a, b, cam=None, o=None):
    return {'id': i, 'cast': {'a': a, 'b': b}, 'do': f"c.a.pair?.('{kind}', c.b, {json.dumps(o or {})});", 'at': 1.4, 'cam': cam or {'a': 1.1, 'd': 3.2}}


CONTACT = [
    pair('01-embrace', 'embrace', ['mum', 0, 0, 0], ['renton', 0, 0.7, PI]),
    pair('02-hold', 'hold', ['spud', 0, 0, 0], ['gail', 0, 0.6, PI]),
    pair('03-restrain', 'restrain', ['tommy', 0, 0, 0], ['begbie', 0, 0.6, 0]),
    pair('04-restrain-arm', 'restrain', ['cop', 0, 0, 0], ['spud', -0.7, 0.1, 0], {'a': 0.4, 'd': 3.2}),
    pair('05-handshake', 'handshake', ['renton', 0, 0, 0], ['sickboy', 0.1, 0.9, PI], {'a': -1.3, 'd': 3.2}),
    pair('06-armround', 'armround', ['tommy', 0, 0, 0], ['renton', 0.6, 0, 0], {'a': 0.4, 'd': 3.2}),
    pair('07-drag', 'drag', ['swanney', 0, 0, 0], ['renton_suit', 0, 1.1, 0, 'lie'], {'a': 1.4, 'd': 4, 'y': 0.6}),
    pair('08-grapple', 'grapple', ['begbie', 0, 0, 0], ['hardman', 0, 0.8, PI]),
    pair('09-headlock', 'headlock', ['begbie', 0, 0, 0], ['spud', -0.5, -0.4, 0], {'a': -0.6, 'd': 3.2}),
    pair('10-carry', 'carry', ['man2', 0, 0, 0], ['renton', 0, 0.5, 0, 'lie'], {'a': 0.5, 'd': 3.4}),
    pair('11-tug', 'tug', ['spud', 0, 0, 0], ['mrshouston', 0, 1.2, PI], {'a': 1.3, 'd': 3.6}),
    {'id': '12-touch', 'cast': {'a': ['renton', 0, 0, 0], 'b': ['tommy', 0.1, 0.7, PI]}, 'do': "c.a.touch?.('R', {on: c.b, part: 'shoulderL'});", 'at': 1.2, 'cam': {'a': -1.1, 'd': 3.0}},
]

if __name__ == '__main__':
    items = {'lips': LIPS, 'moods': MOODS, 'contact': CONTACT}[sys.argv[1]]
    print(json.dumps({'set': 'pitch', 'look': 'overcast', 'at': [0, 0], 'items': items}))
