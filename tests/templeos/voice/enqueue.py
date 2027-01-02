"""Queues script lines for render.py: python3 enqueue.py script.json QUEUE
QUEUE/refs/<id>.wav holds the chosen audition of each voice in cast.py."""
import json, sys, collections
from cast import CAST
import os
script, Q = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(f'{Q}/jobs', exist_ok=True)
order = ['hub', 'egypt', 'comics', 'games', 'demos', 'oracle0', 'oracle1', 'oracle2', 'oracle3', 'words'] + [f'docs{i}' for i in range(7)]
groups = collections.defaultdict(list); count = collections.Counter(); ids = set()
for x in script:
    if x['id'] in ids: continue
    ids.add(x['id']); w = x['who']; f0 = CAST[w][2]; count[w] += 1
    j = dict(id=x['id'], ref=w, text=f"({x['mood']}){x['say']}", say=x['say'], also=[x['text']], seed=int(x['id'][:6], 16), steps=8, tries=3,
             group=f"{w}{count[w] // 6}", alt=[f"({x['mood']}, expressive){x['say']}", x['say']])
    if x.get('best'): j['best'] = x['best']
    if len(x['say']) > 14: j['f0'] = [round(f0 * .75), round(f0 * 1.45)]
    # a lone word holds steadier when continued from the audition clip
    if x['pack'] == 'words': j.update(text=x['say'], alt=[x['say']], prompt=CAST[w][1], tries=2, need=.7)
    if x['pack'].startswith('docs'): j['need'] = .8
    groups[x['pack']].append(j)
for i, p in enumerate(order):
    g = sorted(groups[p], key=lambda j: j['group'])
    json.dump(g, open(f'{Q}/jobs/{10 + i}{p}.json', 'w'))
