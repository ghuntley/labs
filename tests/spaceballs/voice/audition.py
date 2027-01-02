"""Writes casting auditions for the render queue. python3 audition.py OUT.json [all|recast|again|chosen] [voice ...]
`chosen` records again only the auditions behind the shipped voices."""
import json, os, sys, zlib
from cast import CAST, RECAST, AGAIN
TAIL = " Clean, close studio recording of a professional voice actor, speaking at a natural conversational level."
CALM = " Clean studio recording, close microphone. Relaxed, grounded, unhurried delivery at a low conversational volume."
LEADS = ['helmet', 'sandurz', 'starr', 'barf', 'vespa', 'dot', 'skroob', 'yogurt', 'roland']
def design(v, n=10):
    if n >= 20: return 'Male voice. ' + AGAIN[v][0] + ' Clean studio recording of a professional voice actor, natural and expressive, at a conversational volume.'
    sex, age, f0, d, t = CAST[v]
    return ('Male voice. ' if sex == 'm' else 'Female voice. ') + d + (CALM if v in RECAST else TAIL)
def line(v, n): return AGAIN[v][1] if n >= 20 else CAST[v][4]
def seed(v, i): return zlib.crc32(v.encode()) % 90000 + i * 7
if __name__ == '__main__':
    mode = sys.argv[2] if len(sys.argv) > 2 else 'all'
    only = sys.argv[3:] or (RECAST if mode == 'recast' else list(AGAIN) if mode == 'again' else list(CAST))
    if mode == 'chosen':
        C = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chosen.json')))
        J = [{'id': f"{v}.{C[v]['take']}", 'text': C[v].get('text') or line(v, int(C[v]['take'])), 'design': C[v].get('design') or design(v, int(C[v]['take'])), 'seed': C[v]['seed']} for v in only]
    else:
        J = []
        for i in range(4):
            for v in only:
                n = i + (20 if mode == 'again' else 10 if v in RECAST else 0)
                if i < (4 if v in LEADS else 2): J.append({'id': f'{v}.{n}', 'text': line(v, n), 'design': design(v, n), 'seed': seed(v, n)})
    json.dump(J, open(sys.argv[1], 'w')); print(len(J))
