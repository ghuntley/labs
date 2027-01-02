"""Writes assets/face/sample.bin, the small pack test/face.test.mjs reads.  python tools/face/fixture.py"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../py'))
from face.track import encode, DELIVERY

encode([
    dict(id='hello', dur=1.0, expr='warm', k=0.8, arousal=0.5, valence=0.6, conf=0.9,
         segs=[('HH', 0.1, 0.18, 0.5, 0, 1), ('AA', 0.18, 0.45, 0.9, 2, 0), ('M', 0.45, 0.55, 0.5, 0, 0), ('UW', 0.55, 0.8, 0.7, 1, 1)],
         events=[(0.1, 'phrase', 0.2), (0.22, 'beat', 0.8), (0.8, 'end', 1.0)]),
    dict(id='turn', dur=6.0, expr='sad', k=0.6, flags=DELIVERY['whisper'], conf=0.5,
         segs=[('EH', 0.2, 3.2, 0.5, 1, 1), ('P', 3.5, 3.5, 0.5, 0, 1), ('IY', 3.6, 4.0, 0.6, 1, 0)],
         events=[(3.4, 'mood', 'angry'), (3.4, 'moodK', 0.9)]),
    dict(id='thought', dur=2.0, expr='worried', k=0.7, silent=True, segs=[('AA', 0.2, 1.5, 0.8, 2, 1)], events=[(0.3, 'beat', 1.0), (0.4, 'nod', 1.0)]),
    dict(id='empty', dur=0.5),
    dict(id='stare', dur=8.0, expr='cold', k=0.7, opts={'blink': 0, 'mouth': 0.5}, segs=[('AA', 0.2, 7.5, 0.8, 2, 1)], events=[(1.0, 'end', 1.0), (4.0, 'end', 1.0)]),
], os.path.join(HERE, '../../assets/face/sample.bin'))
