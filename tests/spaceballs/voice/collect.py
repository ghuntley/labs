"""Gathers the best take of every line from the render queue and reports weak ones.
python3 collect.py QUEUE lines.json OUTDIR
QUEUE/prefer.json, if present, maps a line to the opening of a direction to favour by hand."""
import collections, glob, json, os, statistics, sys, tarfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
from judge import judge
from direct import aim_for, expand

Q, L, OUT = sys.argv[1], expand(json.load(open(sys.argv[2]))), sys.argv[3]
os.makedirs(OUT, exist_ok=True)
takes = collections.defaultdict(list); stats = []
aims = {l['key']: aim_for(l) for l in L}
prefer = json.load(open(f'{Q}/prefer.json')) if os.path.exists(f'{Q}/prefer.json') else {}
R = json.load(open(f'{Q}/refs/refs.json'))
jobs = {os.path.basename(f)[:-5]: {j['id']: j for j in json.load(open(f))['lines']} for f in glob.glob(f'{Q}/batch/*.json')}
for f in sorted(glob.glob(f'{Q}/done/*.tar')):
    with tarfile.open(f) as t:
        names = {os.path.basename(m.name): m for m in t.getmembers()}
        rows = [json.loads(l) for l in t.extractfile(names['log.jsonl'])]
        stats.append(rows[0]['stats'])
        for r in rows[1:]:
            for k in r['takes']:
                fn = f"{r['id']}.{k['i']}.flac"
                k['src'] = (f, names[fn].name) if fn in names else None
                j = jobs.get(os.path.basename(f).split('.')[0], {}).get(r['id'])
                if j and 'acc' in k:  # judge every round by the same rules
                    j = {**j, 'aim': aims.get(r['id'], j.get('aim'))}; k.setdefault('emo', {})
                    k['i_seed'] = j['takes'][k['i']]['seed']; k['score'], k['ok'], k['why'] = judge(k, j, R[j['voice']])
                takes[r['id']].append(k)
best, bad, missing = {}, [], []
for l in L:
    T = [k for k in takes.get(l['key'], []) if k['src']]
    if not T: missing.append(l); continue
    want = prefer.get(l['key'])
    k = max(T, key=lambda k: (bool(want) and k['text'].startswith(f'[{want}]'), k['ok'], k['score']))
    best[l['key']] = k
    if not k['ok']: bad.append((l, k))
    p = f"{OUT}/{l['key']}.flac"; tag = f"{k['src'][0]}:{k['src'][1]}"
    if not (os.path.exists(p + '.src') and open(p + '.src').read() == tag):
        with tarfile.open(k['src'][0]) as t: open(p, 'wb').write(t.extractfile(k['src'][1]).read())
        open(p + '.src', 'w').write(tag)
json.dump({i: {a: b for a, b in k.items() if a not in ('src', 'vp')} for i, k in best.items()}, open(f'{OUT}/best.json', 'w'))
open(f'{OUT}/bad.txt', 'w').write('\n'.join(l['key'] for l, _ in bad))
open(f'{OUT}/missing.txt', 'w').write('\n'.join(l['key'] for l in missing))
B = list(best.values())
if B:
    med = lambda a: round(statistics.median(k.get(a, 0) for k in B), 2)
    print(f"{len(B)}/{len(L)} lines, {len(bad)} weak, {len(missing)} missing; {sum(k['speech'] for k in B) / 60:.1f} min; median acc {med('acc')} mos {med('mos')} sim {med('sim')} range {med('rng')}")
    why = collections.Counter(w for T in takes.values() for k in T for w in k.get('why', '').split(',') if w)
    print('rejections:', dict(why), 'takes:', sum(len(T) for T in takes.values()))
    seen = {(s['by'], s['gen'], s['audio']): s for s in stats}.values()
    a = sum(s['audio'] for s in seen); w = sum(s['gen'] + s['dec'] + s['judge'] for s in seen)
    print(f'rendered {a / 60:.1f} min in {w / 60:.1f} min')
for l, k in bad[:60]: print(f"  {l['key']} {l['voice']} [{k['why']}] acc {k.get('acc')} sim {k.get('sim')} mos {k.get('mos')} | {l['text'][:70]} => {k.get('heard', '')[:70]}")
