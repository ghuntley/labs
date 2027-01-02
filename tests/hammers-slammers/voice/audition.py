"""Writes casting auditions for the render queue. python3 audition.py OUT.json [takes|chosen] [voice ...]
`chosen` records again only the auditions behind the shipped voices."""
import json, os, sys, zlib
from cast import CAST
TAIL = " Clean studio recording, close microphone, natural and expressive like a professional voice actor in a film."
def design(v):
    sex, age, f0, d, t = CAST[v]
    return ('Male voice. ' if sex == 'm' else 'Female voice. ') + d + TAIL
if __name__ == '__main__':
    only = sys.argv[3:] or list(CAST)
    if sys.argv[2:3] == ['chosen']:
        C = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chosen.json')))
        J = [{'id': f"{v}.{C[v]['take']}", 'text': CAST[v][4], 'design': design(v), 'seed': C[v]['seed']} for v in only]
    else:
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 3
        J = [{'id': f'{v}.{i}', 'text': CAST[v][4], 'design': design(v), 'seed': zlib.crc32(v.encode()) % 90000 + i * 7} for i in range(n) for v in only]
    json.dump(J, open(sys.argv[1], 'w'))
