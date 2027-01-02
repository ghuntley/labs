# Reviews everything recorded so far and queues retakes.
#   python review.py script.json QUEUE                         summary and the weakest lines
#   python review.py script.json QUEUE PHASE [minutes]         queue retakes within a budget of speech
# Takes are rated again against each voice's settled resting point, so the choice
# between takes does not depend on when they were recorded.
import collections, json, os, pickle, re, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import judge, plan, record
from moods import MOODS, RAW, STRONG

WORK = os.environ.get('VOICE_WORK', '/tmp/voice')

def gather(q):
    """-> {key: [(job, take, embedding, path, index)]}, rated afresh."""
    os.makedirs(WORK, exist_ok=True); cp = f'{WORK}/takes.pkl'
    cache = pickle.load(open(cp, 'rb')) if os.path.exists(cp) else {}
    jobs = plan.queued(q); have = {}
    for ph in {j['phase'] for j in jobs}: have[ph] = record.ls(f"{q}/out/{ph}")
    todo = [f"{q}/out/{j['phase']}/{j['id']}.zip" for j in jobs if j['id'] + '.zip' in have[j['phase']]]
    new = [p for p in todo if p not in cache]
    def load(p):
        m, _, e = record.read(p, False); return p, (m, e)
    with ThreadPoolExecutor(16) as ex: cache.update(ex.map(load, new))
    if new: pickle.dump(cache, open(cp, 'wb'))
    refs = {v: json.load(open(f'{q}/refs/{v}.json')) for v in {j['voice'] for j in jobs} if os.path.exists(f'{q}/refs/{v}.json')}
    tune = json.load(open(f'{q}/tune.json')) if os.path.exists(f'{q}/tune.json') else {}
    out = collections.defaultdict(list)
    salt = lambda j: int(j['id'][len(j['key']) + 1:] or 0) if j['id'][len(j['key']) + 1:].isdigit() else 0
    for j in sorted(jobs, key=salt):  # first recordings lead
        p = f"{q}/out/{j['phase']}/{j['id']}.zip"
        if p not in cache or j['voice'] not in refs: continue
        m, e = cache[p]
        for i, t in enumerate(m['takes']):
            if 'own' not in j and j.get('line', '') + (f"#{j['part']}" if j.get('part') else '') in plan.NOTES: j = {**j, 'own': True}
            t = dict(t)
            if t.get('miss', 0) > 0 and t.get('heard'):  # spellings accepted since it was recorded
                import listen
                err, lost, edge = listen.compare(j['want'], t['heard'])
                if err < t['miss']: t.update(miss=round(err, 3), lost=lost, edge=edge)
            t = judge.rate(j, t, e[i], refs[j['voice']], tune)
            out[j['key']].append((j, t, e[i], p, i))
    for takes in out.values():
        slips = [slipped(j, t) if t.get('miss', 0) > 0.008 and t.get('heard') else None for j, t, *_ in takes]
        for (j, t, *_), w in zip(takes, slips):
            # the same difference in every take is more likely the transcriber's habit
            if w and not (len(takes) > 1 and all(x == w for x in slips)): t['slip'] = True; t['score'] -= 1.0
    return out

def choose(takes): return max(takes, key=lambda x: (x[1]['ok'], x[1]['score']))

USUAL, SPREAD = {}, {}  # typical delivery and its spread for each mood, since some moods measure higher than others
ASIDE = {'note': 0.8, 'decoy': 0.8, 'opt': 0.9}  # lines fewer players hear

def group(s): return (s['who'] == 'narr', s['mood'])

def calibrate(segs, T):
    """Learns what each mood usually scores from the first take of every line."""
    by, side = collections.defaultdict(list), collections.defaultdict(list)
    for s in segs:
        if not T.get(s['key']) or not MOODS[s['mood']]['feel']: continue
        t = T[s['key']][0][1]
        if t['ok'] and t['speech'] >= 1.4: by[group(s)].append(judge.landed(t)); side[s['who'] == 'narr'].append(judge.landed(t))
    USUAL.clear(); SPREAD.clear()
    for narr, L in side.items():
        mid, sd = float(np.median(L)), max(0.5, float(np.std(L)))
        SPREAD[narr] = sd; USUAL[narr] = mid
        for (n, m), V in by.items():
            if n == narr: USUAL[(n, m)] = mid + 0.8 * (float(np.median(V)) - mid) * len(V) / (len(V) + 5)

def aim(s):
    """(how far below its mood's usual delivery a line may fall, how much it matters), or None."""
    narr, m = group(s)
    if not MOODS[m]['feel'] or m == 'flat' or s['who'] == 'lander': return None
    if s['star']: a, w = (-0.3, 1.0) if narr else (0.0, 1.3)
    elif m in STRONG: a, w = (-0.7, 0.8) if narr else (-0.35, 1.1)
    elif not narr: a, w = -0.9, 0.7
    else: return None
    if s['k'] < 0.9: a -= 0.3
    if s['star'] and plan.HUSHED.search(s['dir']): a -= 0.3
    if 'floor' in plan.CAST[s['who']] and m not in ('cold', 'grim', 'firm'): a += 0.3
    return a, w * ASIDE.get(s['kind'], 1)

NAMES = set(plan.CAST) | {'acidalia', 'planitia', 'vallis', 'mourth', 'marth', 'hazzard', 'hohman', 'gott', 'taiyang', 'dayo', 'precession', 'overvolted'}

def slipped(j, t):
    """Whether an ordinary word was dropped or swapped for another, ignoring names and spellings."""
    import difflib, listen
    b = listen.words(t['heard']); a = listen.words(min(j['want'], key=lambda w: listen.miss(w, t['heard'])))
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        x, y = ''.join(a[i1:i2]), ''.join(b[j1:j2])
        if op == 'equal' or listen.sound(x) == listen.sound(y) or x in NAMES or x.rstrip('s') in NAMES: continue
        if op == 'delete' or (op == 'replace' and i2 - i1 == j2 - j1 == 1 and len(x) > 1 and x not in ('aye', 'holed', 'plan', 'minds', 'ascent')): return x
    return None

def shortfall(s, takes):
    """(how badly a line wants another take, in which direction); 0 when it is fine."""
    j, t = choose(takes)[:2]
    if not t['ok']: return 10 + (5 if any(w in t['why'] for w in ('words', 'cutoff', 'silent')) else 0) - t['score'] * 0.01, ''
    n, narr = len(takes), s['who'] == 'narr'
    if t['i'] >= 6 and not t['said'].startswith('[') and len({x[0]['id'] for x in takes}) == 1: return 1.5, 'clean'  # only the undirected last resort survived
    if n > 3: return 0, ''
    if judge.overdone(j, t):
        if t.get('mix', 1) < 0.5 or any(x[1].get('mix', 1) < t.get('mix', 1) - 0.05 for x in takes): return 0, ''  # already tempered
        return 0.6 + 5 * t.get('over', 0), 'soft'
    rough = (2.6 if s['mood'] in RAW or j.get('event') else 3.0 if t['speech'] < 2 else 3.5) - t['mos']
    if j['words'] <= 4 and t['speech'] < 3.2: rough -= 0.6
    if rough > 0 and not (j.get('airy') and rough < 0.3): return 0.6 + rough, 'clean'
    if n < 3 and ((t['q'] < -0.5 and j['words'] > 3) or (t['miss'] > 0.07 and t['lost'] >= 2 and j['words'] > 3)): return 0.9, 'clean'  # rushed or slurred
    if n < 3 and t.get('slip'): return (1.2 if j['exp'] < 6 else 1.0), 'clean'
    goal = aim(s)
    if not goal or narr not in SPREAD: return 0, ''
    short = j['words'] <= 2 or t['speech'] < 1.4
    if short and not (s['star'] and n == 1): return 0, ''
    a, w = goal
    z = (judge.landed(t) - USUAL.get(group(s), USUAL[narr])) / SPREAD[narr]
    if s['star'] and plan.HELD.search(s['dir']): a -= 0.5
    if s['star'] and t.get('match', 0) > 1.2: a -= 0.5  # it carries its own wording, whatever the mood profile says
    if t.get('mix', 1) < 1 and t.get('A', 0) > judge.ceiling(j) - 0.08: return 0, ''  # already near the limit
    if z >= a: return 0, ''
    return (a - z) * w * (0.6 if short else 1) * (1 if n < 3 else 0.7) * (0.85 if n == 2 else 1), 'hard'

def report(segs, T):
    got = [(s, choose(T[s['key']])) for s in segs if T.get(s['key'])]
    n = sum(len(T[s['key']]) for s, _ in got)
    print(f"{len(got)}/{len(segs)} segments, {n} takes, {sum(c[1]['speech'] for _, c in got) / 60:.1f} min, {sum(not c[1]['ok'] for _, c in got)} failing")
    if not got: return
    allt = [x[1] for s, _ in got for x in T[s['key']]]
    print('failures over all takes:', collections.Counter(w for t in allt for w in t['why'].split(',') if w).most_common())
    need = {s['key']: shortfall(s, T[s['key']]) for s, _ in got}
    print(f"rtf {sum(t['wall'] for t in allt) / max(1, sum(t['speech'] for t in allt)):.1f}", collections.Counter(h for _, h in need.values()),
          f"{sum(c[0]['exp'] for s, c in got if need[s['key']][0] > 0) / 60:.1f} min wanted")
    by = collections.defaultdict(list)
    for s, c in got: by[s['who']].append(c[1]); by[('~' if s['who'] == 'narr' else '*') + s['mood']].append(c[1])
    for k, L in sorted(by.items(), key=lambda x: (x[0][0] in '~*', x[0][0] == '~', -len(x[1]))):
        f = lambda a: np.median([t.get(a, 0) for t in L])
        print(f"  {k:11} {len(L):4} sim {f('sim'):.2f} mos {f('mos'):.2f} fit {f('fit'):+.2f} match {f('match'):+.2f} A {f('A'):.2f} st {f('st'):+.1f} q {f('q'):+.2f} bad {sum(not t['ok'] for t in L)}")
    for s, (j, t, *_) in sorted(got, key=lambda x: -need[x[0]['key']][0])[:40]:
        v, how = need[s['key']]
        if v <= 0: break
        print(f"{v:.2f} {how or t['why']} {s['id']}#{s['part']} {s['who']} fit {t['fit']:+.2f} match {t.get('match', 0):+.1f} sim {t['sim']:.2f} mos {t.get('mos', 0):.2f} A {t.get('A', 0):.2f} | {t['said'][:110]}" + (f" => {t['heard'][:110]}" if t['miss'] > 0.05 else ''))

def retake(segs, T, q, phase, minutes=15):
    done = {x[0]['id'] for L in T.values() for x in L}
    waiting = {j['key'] for j in plan.queued(q) if j['id'] not in done}  # already queued for another take
    want = sorted(((*shortfall(s, T[s['key']]), i) for i, s in enumerate(segs) if T.get(s['key']) and s['key'] not in waiting), reverse=True)
    jobs, left, refs = [], float(minutes) * 60, {}
    for need, how, i in want:
        if need <= 0: break
        s = segs[i]; takes = T[s['key']]; j0 = takes[0][0]
        salt = len({x[0]['id'] for x in takes})
        if salt > 3: continue
        if s['who'] not in refs: refs[s['who']] = json.load(open(f"{q}/refs/{s['who']}.json"))
        j = plan.job(s, refs[s['who']], j0.get('tv'), salt, how)
        if how:
            if left < j['exp']: continue
            left -= j['exp']; j['takes'] = j['takes'][:1]
            if how == 'soft':
                j['takes'][0]['mix'] = round(max(0.3, choose(takes)[1].get('mix', 1) * 0.8), 2)
            if how in ('hard', 'clean') and need > 1.0 and left > j['exp']:  # the weakest lines get a second try in the same round
                alt = plan.job(s, refs[s['who']], j0.get('tv'), salt + 1, how)['takes'][0]
                j['takes'].append(alt); j['min'] = 2; left -= j['exp']
            was = choose(takes)[1].get('mix', 1)
            if how == 'hard' and was < 1:  # push from where the best take stands
                for t in j['takes']:
                    if 'mix' in t: t['mix'] = round(min(t['mix'], was + 0.2), 2)
        jobs.append(j)
    jobs.sort(key=lambda j: (j['voice'], j['ch']))
    plan.enqueue(q, phase, jobs)

def unique(script):
    seen = {}
    for s in plan.segments(script): seen.setdefault(s['key'], s)
    return list(seen.values())

if __name__ == '__main__':
    segs, q = unique(json.load(open(sys.argv[1]))), sys.argv[2]
    T = gather(q); calibrate(segs, T)
    if len(sys.argv) > 3: retake(segs, T, q, *sys.argv[3:5])
    else: report(segs, T)
