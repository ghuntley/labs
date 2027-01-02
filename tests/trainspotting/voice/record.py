"""Moves dialogue from the writers into the recording queue and gathers the takes.

  python record.py install QUEUE                put the cast and worker code into a queue
  python record.py queue QUEUE [chapter ...]    queue every line not yet recorded or queued
  python record.py refresh QUEUE                redirect batches nobody has started
  python record.py again QUEUE [chapter ...]    one more round, ahead of the rest, for lines whose best take is weak
  python record.py report QUEUE [chapter ...]
  python record.py status QUEUE                 chapters and how far along each is

Lines come from $LINES (default: lines/ beside this file) as <chapter>.json:
[{key, who, mood, vo, text, id}]. A recording is identified by its speaker, words and
direction, so editing a line re-records only that line.
"""
import collections, glob, json, os, re, statistics, sys, tarfile, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import direct as D
from judge import judge

CHAPTERS = 'chase fives swanney method park interview begbie volcano morning outdoors relapse caught overdose withdrawal lucky london guests funeral deal getaway'.split()
LINES = os.environ.get('LINES', os.path.join(HERE, 'lines'))

# Content this adaptation leaves out. Such lines are not recorded.
BANNED = re.compile(r"\bdiane\b|\bsyringe|\bneedle|\binject|\btourniquet|\bsuppositor|\bveins?\b|\bcook(ing|in'?)? up\b|\bshoot(ing|in'?)? up\b|\bjagg|\bmainlin|"
                    r"\bsuicid|\btop (my|him|your|her)sel|\bkill(ing)? (my|him|your|her)sel|\bself[- ]harm|\bporn|\bshag|\borgasm|\bnipple|\bnaked\b|\bnude\b|"
                    r"\bheroin\b|\bmethadone\b|\btemazepam\b|\bvalium\b|\bdiamorphine\b|\bmorphine\b|\bamphetamine|\bschoolgirl|\bpimp(ing)?\b|\bprostitut", re.I)


def skipped():
    p = os.path.join(HERE, 'skip.txt')
    return {l.split()[0] for l in open(p) if l.strip() and not l.startswith('#')} if os.path.exists(p) else set()


def script(only=()):
    """{chapter: [line]} in running order, without skipped lines."""
    out, skip = {}, skipped()
    have = {os.path.basename(f)[:-5] for f in glob.glob(f'{LINES}/*.json')}
    for ch in CHAPTERS + sorted(have - set(CHAPTERS)):
        if ch not in have or (only and ch not in only): continue
        try: L = json.load(open(f'{LINES}/{ch}.json', encoding='utf8'))
        except ValueError: print('unreadable', ch); continue
        seen, keep = set(), []
        for l in L:
            if l['key'] in seen or l['key'] in skip or BANNED.search(l['text']) or not re.search(r'\w', l['text']): continue
            seen.add(l['key']); keep.append({**l, 'mood': l.get('mood') or 'calm', 'vo': bool(l.get('vo')), 'ch': ch})
        out[ch] = keep
    return out


def refused():
    out = []
    for f in sorted(glob.glob(f'{LINES}/*.json')):
        try: out += [(os.path.basename(f)[:-5], l) for l in json.load(open(f, encoding='utf8')) if BANNED.search(l['text'])]
        except ValueError: pass
    return out


def refs(q): return json.load(open(f'{q}/refs/refs.json'))


def queued(q):
    return {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(f'{q}/batch/*.json'))}


def same(j): return (j.get('key'), j.get('part'), j['voice'], j.get('mood'), j.get('vo', 0), j['want'][0], ''.join(D.FIXED_SINCE.findall(j['want'][-1])))


def heirs(q, B):
    """{old id: job}: takes made under an earlier direction of the same line still count."""
    now = {j['id']: j for L in plan(q).values() for _, J in L for j in J}
    by = {same(j): j for j in now.values()}
    return {j['id']: by[same(j)] for b in B.values() for j in b['lines'] if j['id'] not in now and same(j) in by}


def takes(q, B=None):
    """{job id: [take]} with each take judged afresh and `src` pointing at its audio."""
    B = B or queued(q); R = refs(q); out = collections.defaultdict(list); H = heirs(q, B)
    for f in sorted(glob.glob(f'{q}/done/*.tar')):
        name = os.path.basename(f).split('.')[0]
        if name not in B or name.startswith('x'): continue
        J = {j['id']: j for j in B[name]['lines']}
        with tarfile.open(f) as t:
            names = {os.path.basename(m.name): m.name for m in t.getmembers()}
            rows = [json.loads(l) for l in t.extractfile(names['log.jsonl'])]
        for r in rows[1:]:
            j = H.get(r['id']) or J.get(r['id'])
            if not j: continue
            for k in r['takes']:
                fn = f"{r['id']}.{k['i']}.flac"
                k['src'] = (f, names[fn]) if fn in names else None; k['batch'] = name
                if 'acc' in k and j['voice'] in R:
                    k.setdefault('emo', {}); k['score'], k['ok'], k['why'] = judge(k, j, R[j['voice']])
                out[j['id']].append(k)
    return out


def best(q, T=None):
    T = T if T is not None else takes(q)
    picks = json.load(open(f'{q}/picks.json')) if os.path.exists(f'{q}/picks.json') else {}  # {id: "batch/i"} chosen by hand
    out = {}
    for i, L in T.items():
        L = [k for k in L if k['src']]
        if L: out[i] = max(L, key=lambda k: (picks.get(i) == f"{k['batch']}/{k['i']}", k['ok'], k['score']))
    return out


def audio(k):
    with tarfile.open(k['src'][0]) as t: return t.extractfile(k['src'][1]).read()


_plan, _old = {}, {}


def renamed(j):
    """Gives a job a new id when the same id was once queued with other words to say."""
    old = _old.get(j['id'])
    if old is not None and old != j['want'][0]: j['id'] = f"{j['id']}r{zlib.crc32(j['want'][0].encode()) % 4096:x}"
    return j


def plan(q, only=()):
    if q not in _plan:
        R, N = refs(q), D.notes()
        _old.clear(); _old.update({j['id']: j['want'][0] for n, b in queued(q).items() if not n.startswith('x') for j in b['lines']})
        _plan[q] = {ch: [(l, [renamed(j) for j in D.jobs(l, R, N.get(l['key'], ''))]) for l in D.couplets(L) if D.voice_of(l) in R] for ch, L in script().items()}
    return {ch: L for ch, L in _plan[q].items() if not only or ch in only}


def write(q, phase, jobs, size=360, **extra):
    os.makedirs(f'{q}/batch', exist_ok=True)
    groups, cur, load = [], [], 0
    for j in sorted(jobs, key=lambda j: j['voice']):
        c = j['exp'] * j.get('least', 1)
        if cur and load + c > size: groups.append(cur); cur, load = [], 0
        cur.append(j); load += c
    if cur:
        if groups and load < size * .4: groups[-1] += cur
        else: groups.append(cur)
    n = 0
    for g in groups:
        while os.path.exists(f'{q}/batch/{phase}_{n:02d}.json'): n += 1
        p = f'{q}/batch/{phase}_{n:02d}.json'
        json.dump({'keep': 2, 'lines': g, **extra}, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(phase, len(jobs), 'jobs', round(sum(j['exp'] * j.get('least', 1) for j in jobs) / 60, 1), 'min', flush=True)


def order(ch): return f'{CHAPTERS.index(ch) + 1:02d}' if ch in CHAPTERS else '99'


def queue(q, only=(), phase='b'):
    B = queued(q)
    seen = {j['id'] for n, b in B.items() if not n.startswith('x') for j in b['lines']} | {j['id'] for j in heirs(q, B).values()}
    total, late = 0, []
    for ch, L in plan(q, only).items():
        new = []
        for l, J in L:
            for j in J:
                if j['id'] not in seen: seen.add(j['id']); new.append(j)
        total += len(new)
        if phase != 'b': late += new
        elif new: write(q, f'b{order(ch)}{ch}', new)
    if late: write(q, phase, late)
    return total


def weak(k, j):
    if j.get('soft') or j.get('sing'): return not k['ok'] and 'words' in k.get('why', '')
    if not k['ok']: return k.get('why') != 'length' or k['speech'] < 1.0
    if j.get('rush'): return k['aro'] < 0.68 or k['speech'] > j['exp'] * 1.2
    if k['speech'] < 1.6: return False
    loose = j.get('hot') or j.get('extra', 0) >= 1.2
    if k['mos'] < (2.6 if loose else 3.2) or (k['speech'] >= 2.2 and k['sim'] < (0.25 if loose else 0.38)): return True
    return k['feel'] < -.6 and D.MOODS[j['mood']].lvl >= 2 and not j.get('calm') and (k['aro'] < 0.7 or bool(D.MORE.get(j['mood'], ('', ''))[1]))


def pending(q, B=None):
    B = B or queued(q); H = heirs(q, B); fin = set(os.listdir(f'{q}/done'))
    return {H.get(j['id'], j)['id'] for n, b in B.items() if f'{n}.fin' not in fin for j in b['lines']}


def again(q, only=(), phase='b00again', quiet=False):
    """Queues fresh readings ahead of the chapters still waiting, so that they ride along with the next batch."""
    B = queued(q); K = best(q, takes(q, B)); R, N = refs(q), D.notes(); wait = pending(q, B)
    tried = {j['id'] for n, b in B.items() if n.startswith(phase) for j in b['lines']}; new = []
    for ch, L in plan(q, only).items():
        for l, J in L:
            for i, j in enumerate(J):
                k = K.get(j['id'])
                if j['id'] in tried or j['id'] in wait: continue
                if k is None or weak(k, j):
                    tried.add(j['id']); new.append(renamed(D.again(l, i, R, k or {'ok': False, 'why': 'empty'}, N.get(l['key'], ''), 1 + zlib.crc32(phase.encode()) % 997)))
    if new: write(q, phase, new)
    elif not quiet: print('nothing to retake')


def status(q):
    K = best(q); wait = pending(q); out = {}
    for ch, L in plan(q).items():
        ids = [j['id'] for _, J in L for j in J]
        out[ch] = dict(lines=sum(len(l.get('keys', [0])) for l, _ in L), parts=len(ids), done=sum(i in K for i in ids), wait=sum(i in wait for i in ids),
                       bad=sum(1 for i in ids if i in K and not K[i]['ok']))
    return out


def report(q, only=()):
    T = takes(q); K = best(q, T); R = refs(q)
    rows = [(l, j, K[j['id']]) for L in plan(q, only).values() for l, J in L for j in J if j['id'] in K]
    if not rows: return print('nothing recorded')
    med = lambda f: round(statistics.median(k[f] for _, _, k in rows if f in k), 3) if any(f in k for _, _, k in rows) else '-'
    bad = [r for r in rows if not r[2]['ok']]
    print(f"{len(rows)} parts, {len(bad)} flagged, {sum(k['speech'] for *_, k in rows) / 60:.1f} min, {sum(len(T[j['id']]) for _, j, _ in rows)} takes; "
          f"median acc {med('acc')} mos {med('mos')} sim {med('sim')} rng {med('rng')} burr {med('burr')}")
    print('rejections:', dict(collections.Counter(w for _, j, _ in rows for k in T[j['id']] for w in k.get('why', '').split(',') if w)))
    for f in ('mood', 'voice'):
        by = collections.defaultdict(list)
        for _, j, k in rows: by[j[f]].append((j, k))
        avg = lambda v, g: sum(g(j, k) for j, k in v) / len(v)
        for m, v in sorted(by.items(), key=lambda kv: -len(kv[1])):
            print(f"  {m:12s} {len(v):4d} aro {avg(v, lambda j, k: k['aro'] - R[j['voice']]['aro']):+.2f} val {avg(v, lambda j, k: k['val'] - R[j['voice']]['val']):+.2f} "
                  f"sim {avg(v, lambda j, k: k['sim']):.2f} mos {avg(v, lambda j, k: k['mos']):.2f} feel {avg(v, lambda j, k: k['feel']):+.2f} "
                  f"burr {avg([x for x in v if 'burr' in x[1]] or v, lambda j, k: k.get('burr', 0)):.2f} len {avg(v, lambda j, k: k['speech'] / j['exp']):.2f}")
    for l, j, k in bad: print(f"  {l['ch']} {l['id']} {j['id']} {j['voice']} [{k['why']}] acc {k['acc']} sim {k['sim']} mos {k['mos']} | {k['text'][:110]} => {k['heard'][:90]}")


def refresh(q):
    """Rewrites queued batches nobody has started, after a change of direction."""
    J = {j['id']: j for L in plan(q).values() for _, js in L for j in js}; n = 0
    moved = {i.rsplit('r', 1)[0]: j for i, j in J.items() if re.search(r'-\dr[0-9a-f]+$', i)}
    for name, b in queued(q).items():
        if not name.startswith('b') or 'again' in name or glob.glob(f'{q}/done/{name}.*'): continue
        b['lines'] = [J.get(j['id']) or moved.get(j['id'], j) for j in b['lines']]; n += 1
        json.dump(b, open(f'{q}/batch/{name}.json', 'w'))
    print(n, 'batches refreshed')


def install(q):
    """Puts the cast and the worker code into a queue."""
    import shutil
    for d in ('refs', 'batch', 'done', 'status', 'kit'): os.makedirs(f'{q}/{d}', exist_ok=True)
    for f in glob.glob(f'{HERE}/refs/*') + glob.glob(f'{HERE}/kit/*'):
        if os.path.isfile(f): shutil.copyfile(f, f'{q}/{os.path.basename(os.path.dirname(f))}/{os.path.basename(f)}')
    shutil.copyfile(f'{HERE}/studio.sh', f'{q}/kit/studio.sh')


if __name__ == '__main__':
    cmd, q, only = sys.argv[1], sys.argv[2], sys.argv[3:]
    if cmd == 'install': install(q)
    elif cmd == 'refresh': refresh(q)
    elif cmd == 'queue': queue(q, only)
    elif cmd == 'again': again(q, only)
    elif cmd == 'report': report(q, only)
    elif cmd == 'status':
        for ch, s in status(q).items(): print(f"{ch:11s} {s['done']:4d}/{s['parts']:<4d} waiting {s['wait']:<4d} flagged {s['bad']}")
        for ch, l in refused(): print('REFUSED', ch, l['id'], l['text'])
