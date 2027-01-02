"""Runs casting to completion, then queues every line. python auto.py lines.json QUEUE"""
import collections, glob, json, os, sys, time, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import casting as C, direct as D

book = json.load(open(sys.argv[1])); Q = sys.argv[2]
count = collections.Counter(l['voice'] for ch in book.values() for l in ch)
order = [k for k, _ in count.most_common()]
seen = {}
while True:
    for f in glob.glob(f'{Q}/castout/*.json'):
        k = os.path.basename(f)[:-5]
        if k not in seen:
            try: seen[k] = json.load(open(f))
            except Exception: pass
    todo = []
    for k in order:
        c = C.CAST[k]; mine = [d for i, d in seen.items() if i.split('.')[0] == k]
        good = sum(C.fits(c, d) for d in mine); n = count[k]
        want = 3 if n > 100 else 2 if n > 25 else 1
        most = 8 if n > 100 else 6 if n > 25 else 4 if n > 8 else 3
        if good >= want or len(mine) >= most: continue
        i = len(mine); calm = ' Low, calm and unhurried delivery.' if i > 1 else ''
        d = ('Male voice. ' if c['sex'] == 'm' else 'Female voice. ') + c['design'] + calm + C.TAIL
        todo.append((i, -n, {'id': f'{k}.b{i}', 'text': c['ref'], 'design': d, 'seed': zlib.crc32(f'{k}b{i}'.encode()) % 100000}))
    todo.sort(key=lambda t: (t[0] > 2, t[1] > -20, t[0], t[2]['id']))
    json.dump([t[2] for t in todo], open(f'{Q}/cast/a.tmp', 'w')); os.replace(f'{Q}/cast/a.tmp', f'{Q}/cast/a.json')
    print(len(seen), 'heard,', len(todo), 'parts open', flush=True)
    if not todo: break
    time.sleep(20)
open(f'{Q}/CASTDONE', 'w').close()
C.cast(Q, order); C.spare(Q)
D.queue(book, Q, 'a', chapters={'1', '2'})
D.queue(book, Q, 'b')
