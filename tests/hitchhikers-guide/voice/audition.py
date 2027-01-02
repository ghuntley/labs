# Queues casting auditions: python audition.py QUEUE PHASE [who ...]
import json, os, sys
from cast import CAST, CALM

def jobs(only=(), start=0, extra=0):
    out = []
    for r in range(start, 12):
        for i, (w, c) in enumerate(CAST.items()):
            if only and w not in only: continue
            n = 5 if c['n'] >= 7 else 4 if c['n'] >= 5 else 2
            if r >= n + extra: continue
            desc, ref = c['desc'], c['ref']
            if w in CALM and r >= 1: desc, ref = CALM[w]
            sex = 'Male' if c['sex'] == 'm' else 'Female'
            out.append({'id': f'{w}-{r}', 'kind': 'design', 'who': w, 'text': ref,
                        'desc': f'{sex} voice. {desc} Clean, close-miked studio recording.', 'seed': 4200 + r * 37 + i})
    return out

if __name__ == '__main__':
    q, ph = sys.argv[1:3]
    j = sorted(jobs(sys.argv[3:]), key=lambda j: -CAST[j['who']]['n'])
    json.dump(j, open(f'{q}/{ph}.tmp', 'w')); os.replace(f'{q}/{ph}.tmp', f'{q}/jobs/{ph}.json'); print(len(j))
