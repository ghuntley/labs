"""Gathers every recorded take, picks the best of each line and queues fresh readings for weak ones.

  python review.py QUEUE [--bad] [--again PHASE [--limit N]] [--status]
"""
import collections, glob, json, os, pickle, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import record, judge, direct, listen
from moods import MOODS, TEMPER, TYPICAL
from speak import calm, unstutter

CACHE = os.environ.get('VOICE_CACHE', '/tmp/vcache')


def gather(q):
    """-> {job id: {'job', 'takes': [(take, path, index)]}} with takes rescored against the current references."""
    os.makedirs(CACHE, exist_ok=True)
    refs = direct.load_refs(q); want = []; jobs = {}
    for pf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]
        if ph[0] == 't' or 'efforts' in ph: continue
        have = record.ls(f'{q}/out/{ph}')
        for j in json.load(open(pf)):
            jobs.setdefault(j['id'], j)
            if j['id'] + '.zip' in have: want.append((f"{q}/out/{ph}/{j['id']}.zip", f"{CACHE}/{ph}__{j['id']}", j))

    def load(w):
        src, dst, _ = w
        if not os.path.exists(dst + '.pkl'):
            open(dst + '.zip', 'wb').write(record.get(src))
            m, _, e = record.read(dst + '.zip', False); pickle.dump((m, e), open(dst + '.pkl', 'wb'))
        return pickle.load(open(dst + '.pkl', 'rb'))
    with ThreadPoolExecutor(16) as ex: got = list(ex.map(load, want))
    out = {}
    for (src, dst, j), (m, e) in zip(want, got):
        r = refs.get(j['voice'])
        if r is None or (m.get('ref') and m['ref'] != r.get('h')): continue
        base = jobs[j['id']]
        o = out.setdefault(j['id'], {'job': base, 'takes': [], 'rounds': 0, 'n': 0})
        o['rounds'] += 1; o['n'] += len(m['takes']) + len(m.get('spare', []))
        for i, t in enumerate(m['takes']):
            if 'tr' in t:
                if t['miss'] > 0:  # accepted readings may have been added since
                    m, lost, edge = listen.compare(base['want'], t['heard']); t.update(miss=round(m, 3), lost=lost, edge=edge)
                judge.rate(base, t, e[i], r)
            o['takes'].append((t, dst + '.zip', i))
    for o in out.values():
        o['best'] = max(o['takes'], key=lambda t: (t[0]['ok'], t[0]['score'])) if o['takes'] else None
    return out, jobs, refs


def weakness(j, t):
    if t is None: return 'none'
    why = t.get('why', '')
    if not t['ok']:
        if 'words' in why or 'cutoff' in why: return 'words'
        if 'voice' in why or 'pitch' in why: return 'hot' if judge.overdone(j, t) or t.get('st', 0) > 8 else 'voice'
        if 'quality' in why: return 'whisper' if j.get('raw') else 'hot' if t.get('A', 0) > 0.75 else 'rough'
        return 'length'
    if j.get('part') or j.get('noise'): return ''
    if not j.get('wild') and (t.get('over', 0) > 0.07 or t.get('st', 0) > 13): return 'hot'
    if t.get('breathy'): return 'whisper'
    typ = TYPICAL.get(j['mood'])
    if typ and typ >= 0.6 and j['words'] > 3 and t['speech'] > 1.6 and j['ch'] != 'barks' and judge.landed(t) < min(0.0, typ * j['k'] - 1.3): return 'flat'
    if j.get('pauses') and t.get('held') and max(t['held']) < 0.15 and j['words'] > 2 and '...' in j['plain']: return 'beat'
    return ''


def again(j, t, kind, rnd):
    M = MOODS[j['mood']]; say = M['say'] if j['who'] != 'narr' else [M['tell'][0], M['tell'][1], M['tell'][1]]
    text = j['plain']; seed = 2000000 + rnd * 10000 + (sum(map(ord, j['id'])) * 7919) % 9000
    temper = TEMPER.get(j['mood'], 0.85)
    easy = '[calm, even and conversational] ' + calm(text)
    T = lambda d, body=text, **o: {'text': f'[{d}] {body}' if d else body, **o}
    soft = {'temperature': 0.85, 'top_p': 0.85}
    if kind == 'hot':
        takes = [T(say[0], calm(text), mix=max(0.45, temper), alt=easy), T(j['dir'], mix=0.45, alt=easy), T(say[1] + ', low and controlled', calm(text), mix=0.7, alt=easy)]
    elif kind == 'whisper':
        takes = [T('low, hushed and secretive', mix=0.55, alt=text), T('a quiet, breathy stage whisper', mix=0.45, alt=text), T('speaking very softly', mix=0.8, alt=text)]
    elif kind == 'flat':
        body = text[:-1] + '!' if j['mood'] in TEMPER and text.endswith('.') and not text.endswith('..') else text
        takes = [T(say[2], body, **({'mix': min(0.95, temper + 0.2), 'alt': text} if j['mood'] in TEMPER else {})), T(f"{j['dir']}, with more feeling"), T(say[1] + ', expressive', body)]
    elif kind == 'beat':
        takes = [T(j['dir'], text.replace('... ', '... [long pause] ')), T(say[1], text.replace('... ', '. [pause] '))]
    elif kind == 'voice':
        takes = [T(say[0], mix=0.6, alt=text), T(j['dir'], mix=0.5, alt=text), T(say[0], opt=soft)]
    elif kind == 'rough':
        takes = [T(say[1], opt={'temperature': 0.9}), T(say[0], opt=soft), T(j['dir'], mix=0.7, alt=text, opt=soft)]
    else:
        plain = unstutter(text)
        takes = [T(say[1], plain, opt={'temperature': 0.9}), T(say[0] + ', clearly', plain, opt=soft), T('', plain, opt=soft)]
    for i, k in enumerate(takes):
        k['seed'] = seed + i
        if j.get('event'): k['dry'] = True
    n = {**j, 'takes': takes, 'min': len(takes), 'max': len(takes), 'fix': kind}
    if kind == 'length': n['cap'] = round(min(40, j['exp'] * 3 + 4), 1)
    return n


def report(out, jobs, show=False):
    B = [(o['job'], o['best'][0]) for o in out.values() if o['best']]
    if not B: print('nothing recorded'); return []
    med = lambda k, f=lambda j, t: True: np.median([t[k] for j, t in B if k in t and f(j, t)] or [0])
    weak = [(weakness(o['job'], o['best'][0] if o['best'] else None), o) for o in out.values()]
    weak = [(w, o) for w, o in weak if w]
    print(f"{len(B)}/{len(jobs)} lines, {sum(o['n'] for o in out.values())} takes, {sum(t['speech'] for _, t in B) / 60:.1f} min, ok {sum(t['ok'] for _, t in B)}")
    print(f"miss mean {np.mean([t['miss'] for _, t in B]):.3f}  mos {med('mos'):.2f}  sim(>2.5s) {med('sim', lambda j, t: t['speech'] > 2.5):.2f}  fit {med('fit'):.2f}  q {med('q'):+.2f}")
    print('weak:', dict(collections.Counter(w for w, _ in weak)))
    by = collections.defaultdict(list)
    for j, t in B:
        if 'A' in t: by[j.get('gm', j['mood'])].append(t)
    print(' '.join(f"{m}:{np.mean([t['A'] for t in v]):.2f}/{np.mean([judge.landed(t) for t in v]):+.1f}" for m, v in sorted(by.items(), key=lambda x: np.mean([t['A'] for t in x[1]]))))
    bv = collections.defaultdict(list)
    for j, t in B:
        if 'A' in t: bv[j['voice']].append(t)
    for v, ts in sorted(bv.items(), key=lambda x: -len(x[1]))[:14]:
        print(f"  {v:10} {len(ts):4} sim {np.median([t['sim'] for t in ts]):.2f} mos {np.median([t['mos'] for t in ts]):.2f} st {np.median([t.get('st', 0) for t in ts]):+.1f} miss {np.mean([t['miss'] for t in ts]):.3f} fit {np.mean([judge.landed(t) for t in ts]):+.2f}")
    if show:
        for w, o in sorted(weak, key=lambda x: x[0]):
            if not o['best']: print(w, o['job']['plain']); continue
            t = o['best'][0]
            print(f"{w:7} {o['job']['voice']:9} {t.get('why', ''):12} miss={t['miss']} sim={t.get('sim')} mos={t.get('mos')} st={t.get('st')} A={t.get('A')} q={t.get('q')} | {t['said'][:110]} => {t['heard'][:80]}")
    return weak


if __name__ == '__main__':
    q = sys.argv[1]; a = sys.argv[2:]
    out, jobs, refs = gather(q)
    weak = report(out, jobs, '--bad' in a)
    if '--again' in a:
        ph = a[a.index('--again') + 1]; lim = int(a[a.index('--limit') + 1]) if '--limit' in a else 400
        live = {i for c in json.load(open(f'{q}/index.json')).values() for ids in c.values() for i in ids}
        rank = {'none': 0, 'words': 0, 'voice': 1, 'rough': 1, 'length': 1, 'hot': 2, 'whisper': 3, 'flat': 4, 'beat': 5}
        todo = sorted(((w, o) for w, o in weak if o['job']['id'] in live and o['rounds'] < (4 if rank[w] < 2 else 2)), key=lambda x: rank[x[0]])[:lim]
        new = [again(o['job'], o['best'][0] if o['best'] else None, w, o['rounds']) for w, o in todo]
        if new: direct.write(f'{q}/jobs/{ph}.json', new)
        print(len(new), 'queued again')
