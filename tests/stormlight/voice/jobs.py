"""Splits the render plan into studio jobs, grouped by voice.
   python jobs.py WORKDIR PHASE [--only ch,ch] [--skip ch,ch] [--ids file] [--defer] [--dry]"""
import json, sys, os, zlib, collections, argparse, random
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import direct as D
from text import respell

ap = argparse.ArgumentParser(); ap.add_argument('work'); ap.add_argument('phase'); ap.add_argument('--only'); ap.add_argument('--skip', default=''); ap.add_argument('--dry', action='store_true')
ap.add_argument('--size', type=float, default=1500, help='seconds of speech per job'); ap.add_argument('--ids'); ap.add_argument('--salt', default=''); ap.add_argument('--extra', type=int, default=0)
ap.add_argument('--star', action='store_true', help='six takes of each line, all kept'); ap.add_argument('--defer', action='store_true', help='gather retakes into shared jobs')
A = ap.parse_args()
P = json.load(open(f'{A.work}/plan.json')); C = json.load(open(f'{HERE}/voices.json'))['roles']
only = set(A.only.split(',')) if A.only else None; skip = set(A.skip.split(',')); ids = set(json.load(open(A.ids))) if A.ids else None
uid = lambda cid, i, si, pi: f'{cid}_{i}_{si}{pi}'

def take(i, k, sp, d, who, care, mode=''):
    t = dict(text=D.prompt(sp, d, who, care, take=k, mode=mode), seed=zlib.crc32(f'{i}.{k}{A.salt}'.encode()) % 2000000000)
    mx = D.strength(d, who, mode)
    if mx < 1: t.update(alt=D.anchor(sp, d, who, care, k, mode), mix=mx)
    if mode in ('soft', 'hard', 'last'): t['for'] = mode
    return t

lines = []
for cid, L in P.items():
    if (only and cid not in only) or cid in skip: continue
    for l in L:
        for si, s in enumerate(l['segs']):
            who = s['v']; narr = who.startswith('Narrator'); n = len(s['parts'])
            for pi, t in enumerate(s['parts']):
                i = uid(cid, l['i'], si, pi)
                if ids is not None and i not in ids: continue
                d = dict(s['d'])
                if 'v' in d and pi != (n - 1 if d['v'].endswith('@end') else 0): del d['v']
                sp = respell(t); care = bool(l.get('care'))
                if 'emph' in d: d['emph'] = respell(d['emph'])
                feel = D.target(d, narr); exp = D.expect(sp, d)
                peak = l['kind'] == 'oath' or (d['k'] == 3 and not narr and len(t) > 12 and C[who].get('lead'))
                modes = [''] + (['soft' if (d['e'] in D.HOT or 'shout' in d['m']) else ''] if peak else []) + [''] * A.extra
                if A.star: modes = ['', '', '', 'hard', 'soft', '']
                first = len(modes)
                modes += ['again', 'soft', 'hard', 'last']
                j = dict(id=i, ref=C[who]['voice'], want=sorted({t, sp}), exp=exp, words=len(t.split()), feel=feel, takes=[take(i, k, sp, d, who, care, m) for k, m in enumerate(modes)])
                if first > 1: j['min'] = first
                if d.get('v') and not narr: j['event'] = 1
                if d['k'] >= 2 and exp > 2 and not A.star: j['retry'] = 1
                if l['kind'] == 'oath': j['per'] = 2
                lines.append(j)

# Group by voice so each job prefills few references; big voices are cut into several jobs.
by = collections.defaultdict(list)
for j in lines: by[j['ref']].append(j)
cost = lambda j: j['exp'] * j.get('min', 1) * (1.6 if 'alt' in j['takes'][0] else 1)
jobs = []; cur = []; acc = 0
def flush():
    global cur, acc
    if cur: jobs.append(cur)
    cur = []; acc = 0
for ref in sorted(by, key=lambda r: -sum(map(cost, by[r]))):
    L = by[ref]; tot = sum(map(cost, L))
    if tot > A.size * 1.3:
        flush(); n = round(tot / A.size); per = tot / n
        for j in L:
            cur.append(j); acc += cost(j)
            if acc >= per: flush()
        flush()
    else:
        if acc + tot > A.size * 1.2: flush()
        cur += L; acc += tot
flush()
random.Random(1).shuffle(jobs)
tot = sum(map(cost, lines)); print(len(lines), 'lines', len(jobs), 'jobs', f'{tot / 3600:.1f} h first pass', f"{sum(j['exp'] for j in lines) / 3600:.1f} h audio")
if not A.dry:
    os.makedirs(f'{A.work}/queue/jobs', exist_ok=True)
    for k, J in enumerate(jobs): json.dump(dict(lines=J, rounds=4, **({'all': True} if A.star else {}), **({'defer': True} if A.defer else {})), open(f'{A.work}/queue/jobs/{A.phase}_{k:03d}.json', 'w'))
