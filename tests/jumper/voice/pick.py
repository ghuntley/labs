"""Gathers the best kept take of every line from the studio's output.
  python pick.py lines.json QUEUE TAKES_DIR [PHASE]
Writes TAKES_DIR/<id>.flac and TAKES_DIR/picked.json. With PHASE, lines that have no clean take
are queued once more under that name."""
import glob, json, os, sys, tarfile
from collections import Counter

book, q, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
best, tried = {}, Counter()
for path in sorted(glob.glob(f'{q}/done/*.tar')):
    with tarfile.open(path) as t:
        names = {m.name for m in t.getmembers()}
        log = next(n for n in names if n.endswith('log.jsonl')); d = log[:-len('log.jsonl')]
        for row in map(json.loads, t.extractfile(log)):
            for k in row.get('takes', []):
                tried[row['id']] += 1
                fn = f"{d}{row['id']}.{k['i']}.flac"
                if fn not in names: continue
                rank = (bool(k['ok']), k['score'])
                if row['id'] not in best or rank > best[row['id']][0]:
                    best[row['id']] = (rank, {**k, 'batch': d[:-1]}, t.extractfile(fn).read())

lines = {l['v']: l for c in book.values() for l in c}
report, weak = {}, []
for v, l in lines.items():
    if v not in best: continue
    _, k, data = best[v]
    open(f'{out}/{v}.flac', 'wb').write(data)
    report[v] = {x: k.get(x) for x in ('i', 'ok', 'why', 'acc', 'mos', 'sim', 'feel', 'score', 'heard', 'speech', 'aro', 'val')} | {'tries': tried[v], 'w': l['w'], 'm': l['m']}
    if not k['ok']: weak.append(l); print('weak', l['w'], l['m'], k['why'], '|', l['t'], '|', k.get('heard'))
json.dump(report, open(f'{out}/picked.json', 'w'))
R = list(report.values())
if R:
    avg = lambda x: sum(r[x] or 0 for r in R) / len(R)
    print(f'{len(R)}/{len(lines)} lines, {sum(r["ok"] for r in R)} clean, {sum(tried.values())} takes, words {avg("acc"):.3f}, mos {avg("mos"):.2f}, likeness {avg("sim"):.2f}, feel {avg("feel"):.2f}')
    print(Counter(w for r in R for w in (r['why'] or '').split(',') if w))
if len(sys.argv) > 4 and weak:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from direct import job, queue
    jobs = []
    for l in weak:
        j = job(l, salt=1000); j['least'] = 3; j['takes'] = j['takes'][2:] + j['takes'][:2]; jobs.append(j)
    queue(jobs, q, sys.argv[4])
