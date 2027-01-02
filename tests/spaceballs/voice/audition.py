"""Writes casting auditions for the render queue. python3 audition.py OUT.json [chosen] [voice ...]
`chosen` records again only the auditions behind the shipped voices."""
import json, os, sys, zlib
from cast import CAST
TAIL = " Clean, close studio recording of a professional voice actor, speaking at a natural conversational level."
LEADS = ['helmet', 'sandurz', 'starr', 'barf', 'vespa', 'dot', 'skroob', 'yogurt', 'roland']
def design(v):
    sex, age, f0, d, t = CAST[v]
    return ('Male voice. ' if sex == 'm' else 'Female voice. ') + d + TAIL
def seed(v, i): return zlib.crc32(v.encode()) % 90000 + i * 7
if __name__ == '__main__':
    only = sys.argv[3:] or list(CAST)
    if sys.argv[2:3] == ['chosen']:
        C = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chosen.json')))
        J = [{'id': f"{v}.{C[v]['take']}", 'text': CAST[v][4], 'design': design(v), 'seed': C[v]['seed']} for v in only]
    else:
        J = [{'id': f'{v}.{i}', 'text': CAST[v][4], 'design': design(v), 'seed': seed(v, i)} for i in range(4) for v in only if i < (4 if v in LEADS else 2)]
    json.dump(J, open(sys.argv[1], 'w')); print(len(J))
