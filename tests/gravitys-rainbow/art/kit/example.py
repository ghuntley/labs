"""A small worked example of the kit.  python example.py [fast|full|preview]"""
import sys
from tk import *
s = Set('demo', layout=dict(walk=[[-4, -3, 4, 3]], block=[], marks={'start': [2, 0, 2, 3.6]}))
walls = s.shell('boards', Mat('wp_stripe'), Mat('plaster', '#d8d0c0'), h=3.2, skirt='skirt2', crown='crown', wains=(wood('#4a3020'), 1.0),
                holes=lambda w: [(0, 1.0, 1.6, 1.8)] if w.faces(S_) else [])
n = s.side('n')
with n:
    s.glazing(0, 1.0, 1.6, 1.8, 2, 3, paint('#d8d0c0')); s.drapes(0, 1.6, 3.1, '#5a2a24')
    s.wash((0, 1.9, 0.3), 1.6, 1.8, (0, -0.2, 1), '#b0c4e0', 5)
    s.pic('art1', -2.6, 1.9, 0.9); s.pic('maplondon', 2.6, 1.8, 1.3, frame='wood')
e = s.side('e')
with e: s.against('bookcase', -1.5); s.door(1.2)
w = s.side('w')
with w: s.against('filecab', -1); s.poster('poster3', 0.5, 1.7, 0.8); s.sign('PRIVATE', 1.8, 2.2, 0.25, fg='#e8d8a0', bg='#20302a', e=0, f='serif')
y = s.desk(0, -0.5, 0, 1.8, 0.9); s.put('typewriter', 0.2, y, -0.4); s.put('banklamp', -0.6, y, -0.7, 0.3); s.clutter(0.5, y, -0.6, 0.3, 0.2, 'desk', 4)
s.chair(0, 0.3, N_, 'dchair'); s.rug('rug0', 0, 0, 3, 2.2); s.put('armchair', -3, 0, 1.5, 2.2)
s.pendant(0, 2.5, 0, c=2700, i=3); s.grime(4, a=0.3); s.roomprobe()
s.hdri('overcast', 0.6, show=True); s.sun((0.3, 0.5, -1), 4500, 2)
s.shot('a', (3, 1.6, 2.5), (-1, 1.2, -2)); s.shot('b', (-3, 1.6, 2), (2, 1.0, -2))
s.save(build=sys.argv[1] if len(sys.argv) > 1 else None)
