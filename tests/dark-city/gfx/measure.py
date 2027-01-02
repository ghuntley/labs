#!/usr/bin/env python3
"""Brightness and colour of benchmark captures against the film, grouped by look and by staged or played.

  measure.py dir [dir2 ...] [--list shots.json] [--each] [--look night]
"""
import argparse, json, os, statistics, sys
from PIL import Image
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'bench')
sys.path.insert(0, B)
from sheet import frame, stats, find

DAY = {'memory', 'flashback', 'dawn', 'day'}
med = lambda v: statistics.median(v) if v else 0
def row(v): return '%3.0f/%3.0f/%3.0f/%3.0f %.2f %.2f s%.2f' % tuple(med([x[k] for x in v]) for k in ('p10', 'p50', 'p90', 'p99', 'rg', 'bg', 'sat'))

ap = argparse.ArgumentParser(); ap.add_argument('dirs', nargs='+'); ap.add_argument('--list', default=os.path.join(B, 'shots.json'))
ap.add_argument('--each', action='store_true'); ap.add_argument('--look')
A = ap.parse_args()
shots = json.load(open(A.list)); log = {}
for d in A.dirs:
    p = os.path.join(d, 'log.jsonl')
    if os.path.exists(p):
        for l in open(p): r = json.loads(l); log[r['id']] = r
groups = {}; err = [[] for _ in A.dirs]
for s in shots:
    fs = [find(d, s['id']) for d in A.dirs]
    if not all(fs): continue
    r = log.get(s['id'], {}); look = r.get('look', '?')
    if A.look and look != A.look: continue
    v = [stats(frame(s['ref']))] if s.get('ref') is not None else [None]
    v += [stats(Image.open(f)) for f in fs]
    if v[0] is None: continue
    if A.each: print('%-18s %-10s ' % (s['id'], look) + ' | '.join(row([x]) for x in v))
    kind = 'day' if look in DAY else 'night-' + ('play' if r.get('mode') == 'follow' else 'cine')
    for g in ('all', kind, 'look:' + look): groups.setdefault(g, []).append(v)
    for i in range(len(A.dirs)): err[i].append(sum(abs(v[i + 1][k] - v[0][k]) for k in ('p10', 'p50', 'p90')) / 3)
print('%-24s film | ' % '' + ' | '.join(os.path.basename(d.rstrip('/')) for d in A.dirs))
for g in sorted(groups, key=lambda g: (g.startswith('look'), g)):
    v = groups[g]; print('%-20s %3d ' % (g, len(v)) + ' | '.join(row([x[i] for x in v]) for i in range(len(A.dirs) + 1)))
print('mean error of p10/p50/p90: ' + '  '.join('%.1f' % (sum(e) / max(1, len(e))) for e in err))
