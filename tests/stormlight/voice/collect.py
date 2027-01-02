"""Unpacks finished studio jobs and keeps the best take of every line.
   python collect.py WORKDIR [phase ...]   (writes WORKDIR/takes.json)"""
import json, sys, os, glob, tarfile, collections

W = sys.argv[1]; Q = f'{W}/queue/out'; O = f'{W}/out'; phases = sys.argv[2:]
os.makedirs(O, exist_ok=True)
for f in sorted(os.listdir(Q)):
    if f.endswith('.tar') and (not phases or f.split('_')[0] in phases) and not os.path.exists(f'{O}/{f[:-4]}/.ok'):
        with tarfile.open(f'{Q}/{f}') as t: t.extractall(O, filter='data')
        open(f'{O}/{f[:-4]}/.ok', 'w').close()

best = {}; n = 0; why = collections.Counter(); audio = work = 0
for f in sorted(glob.glob(f'{O}/*/log.jsonl')):
    d = os.path.dirname(f)
    if phases and os.path.basename(d).split('_')[0] not in phases: continue
    L = [json.loads(l) for l in open(f)]
    for s in L[0]['stats']: audio += s['audio']; work += s['gen'] + s['dec'] + s['ev']
    for r in L[1:]:
        for t in r['takes']:
            n += 1; why[t['why'] or 'ok'] += 1; p = f"{d}/{r['id']}.{t['i']}.ogg"
            if os.path.exists(p) and (r['id'] not in best or (t['ok'], t['score']) > best[r['id']][0]): best[r['id']] = ((t['ok'], t['score']), p, t)
json.dump({k: v[1] for k, v in best.items()}, open(f'{W}/takes.json', 'w'))
mean = lambda k: sum(v[2][k] for v in best.values() if k in v[2]) / max(1, sum(k in v[2] for v in best.values()))
print(f'{len(best)} lines from {n} takes, {audio / 3600:.2f} h of audio in {work / 3600:.2f} machine hours')
print('takes:', dict(why.most_common(10)))
print(f"kept: {sum(not v[0][0] for v in best.values())} below standard, accuracy {mean('acc'):.3f}, naturalness {mean('mos'):.2f}, voice match {mean('sim'):.2f}")
