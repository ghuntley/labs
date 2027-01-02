# Runs a recording session over a shared queue.
#   python session.py open WORK QUEUE          publish the kit and the cast's reference clips
#   python session.py gather WORK QUEUE        copy finished takes into WORK/takes
#   python session.py report WORK              how the session is going
#   python session.py retake WORK QUEUE PHASE [N]   queue fresh takes for weak lines
#   python session.py run WORK QUEUE [N]       do all of the above unattended
#   python session.py cut WORK                 assemble the chosen takes into WORK/cut for pack.py
import collections, glob, json, os, re, shutil, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
import direct as X, score as S
from cast import CAST
from delivery import D

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
UNDIRECTED = '[relaxed, engaging storytelling]'

def jload(p, d=None):
    try: return json.load(open(p))
    except (OSError, ValueError):
        if d is None: raise
        return d

def jsave(p, o):
    json.dump(o, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)

def open_(W, Q):
    import listen as L
    for d in ('kit', 'refs', 'jobs', 'out', 'status'): os.makedirs(f'{Q}/{d}', exist_ok=True)
    for f in ('setup.sh', 'studio.py', 'listen.py', 'score.py'): shutil.copyfile(f'{HERE}/{f}', f'{Q}/kit/{f}')
    book = jload(f'{W}/refs/refs.json')
    for v, r in book.items():
        if 'qmin' in CAST[v]: r['qmin'] = CAST[v]['qmin']
    jsave(f'{W}/refs/refs.json', book)
    if not os.path.exists(f'{W}/refs/vec.json'):
        ks = list(D); e = L.describe([f'A person speaking, {D[k]["say"]}.' for k in ks]); e = e - e.mean(0)
        jsave(f'{W}/refs/vec.json', {k: [round(float(c), 5) for c in v] for k, v in zip(ks, e)})
    def cp(f):
        dst = f'{Q}/refs/{os.path.basename(f)}'
        if f.endswith('.json') or not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(f): shutil.copyfile(f, dst)
    with ThreadPoolExecutor(8) as ex: list(ex.map(cp, glob.glob(f'{W}/refs/*')))
    print(len(book), 'voices published')

def gather(W, Q):
    os.makedirs(f'{W}/jobs', exist_ok=True); todo = []
    for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]; shutil.copyfile(pf, f'{W}/jobs/{ph}.json'); os.makedirs(f'{W}/takes/{ph}', exist_ok=True)
        if not os.path.isdir(f'{Q}/out/{ph}'): continue
        have = set(os.listdir(f'{W}/takes/{ph}')); there = set(os.listdir(f'{Q}/out/{ph}'))
        todo += [(ph, f[:-5], f[:-5] + '.flac' in there) for f in there if f.endswith('.json') and f not in have]
    def cp(t):
        ph, i, au = t
        try:
            if au: shutil.copyfile(f'{Q}/out/{ph}/{i}.flac', f'{W}/takes/{ph}/{i}.flac')
            m = json.load(open(f'{Q}/out/{ph}/{i}.json')); jsave(f'{W}/takes/{ph}/{i}.json', m)
        except (OSError, ValueError) as e: print('skipped', ph, i, e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(cp, todo))
    print(len(todo), 'gathered')

def pool(W):
    """Every take of every job, rated again against how each speaker usually sounds."""
    book = jload(f'{W}/refs/refs.json'); jobs = {j['id']: j for j in X.jobs(jload(f'{W}/script.json'))}
    takes = collections.defaultdict(list); rest = {}
    for f in sorted(glob.glob(f'{W}/takes/*/*.json')):
        ph, i = f.split('/')[-2], os.path.basename(f)[:-5]
        if i not in jobs: continue
        m = jload(f); rest[jobs[i]['voice']] = m.get('rest')
        for n, t in enumerate(m['takes']): takes[i].append(dict(t, src=f'{ph}/{i}#{n}'))
    by = collections.defaultdict(list)
    for i, ts in takes.items(): by[jobs[i]['voice']] += [t['attr'] for t in ts if 'attr' in t]
    # The average shift from a reference clip to performed lines, learned from the busiest voices.
    avg = {v: {k: float(np.mean([a[k] for a in A])) for k in S.KEEP} for v, A in by.items() if A}
    big = [v for v in avg if len(by[v]) >= 8]
    drift = {k: float(np.mean([avg[v][k] - rest[v][k] for v in big])) if big else 0.0 for k in S.KEEP}
    base = {}
    for v in avg:
        w = len(by[v]) / (len(by[v]) + 10)
        base[v] = dict(book[v], base={k: w * avg[v][k] + (1 - w) * (rest[v][k] + drift[k]) for k in S.KEEP})
    for i, ts in takes.items():
        for t in ts:
            S.rate(t, jobs[i], base.get(jobs[i]['voice']))
            if 'attr' in t and drifted(t, jobs[i]): t['score'] -= 3
            if 'attr' in t and misnamed(t, jobs[i]): t['score'] -= 4
            if t.get('text', '').startswith(UNDIRECTED): t['score'] -= 1.5  # an earlier reading without its own direction
    # How a take compares with others of the same delivery.
    norm = collections.defaultdict(list)
    for i, ts in takes.items(): norm[jobs[i]['d']] += [t['fit'] for t in ts if 'attr' in t]
    for i, ts in takes.items():
        n = norm[jobs[i]['d']]; mu = sum(n) / (len(n) + 4) + 0.4 * 4 / (len(n) + 4)
        for t in ts: t['rel'] = round(t['fit'] - mu, 3)
    return jobs, takes, base

def chosen(W, takes):
    pick = jload(f'{W}/picks.json', {})
    return {i: next((t for t in ts if t['src'] == pick.get(i)), None) or S.best(ts) for i, ts in takes.items()}

def report(W):
    jobs, takes, _ = pool(W); C = chosen(W, takes); T = [t for t in C.values() if 'attr' in t]
    if not T: return print('nothing yet')
    allt = [t for ts in takes.values() for t in ts]; mean = lambda k, ts=T: np.mean([t.get(k, 0) for t in ts])
    print(f"{len(C)}/{len(jobs)} jobs, {len(allt) / len(C):.2f} takes each, rtf {sum(t['wall'] for t in allt) / max(1, sum(t['dur'] for t in allt)):.1f}, "
          f"ok {mean('ok'):.3f} acc {mean('acc'):.3f} mos {mean('mos'):.2f} sim {mean('sim'):.2f} fit {mean('fit'):.2f} q {mean('q'):.2f} genuine {np.mean([t['attr']['genuine'] for t in T]):.2f}")
    print('first take ok', np.mean([t['ok'] for t in allt if t['how'] == 'first']), collections.Counter(w for t in allt for w in t['why'].split(',') if w))
    print('chosen', collections.Counter(t['how'] for t in T))
    for key in ('voice', 'd'):
        by = collections.defaultdict(list)
        for i, t in C.items():
            if 'attr' in t: by[jobs[i][key]].append(t)
        print(' '.join(f"{k}:{len(v)}/{mean('fit', v):+.2f}/{mean('sim', v):.2f}/{mean('mos', v):.1f}" for k, v in sorted(by.items(), key=lambda a: mean('fit', a[1]))))
    for i, t in sorted(C.items(), key=lambda a: (a[1]['ok'], a[1]['score']))[:int(os.environ.get('SHOW', 25))]:
        print(f"{i} {jobs[i]['voice']} {jobs[i]['d']} {t['why'] or 'ok'} s={t['score']:.1f} fit={t['fit']:.2f} acc={t.get('acc')} sim={t.get('sim')} mos={t.get('mos')} q={t.get('q')} st={t.get('st')} | {t['text']}" + (f" => {t.get('heard')}" if t.get('acc', 0) < 0.95 else ''))

def drifted(t, j):
    """A calm line that strays far from the speaker's usual pitch and timbre."""
    if j['kind'] in ('hot', 'raw') or 'st' not in t or t['speech'] < 1.3: return False
    off = abs(t['st'] - j.get('st', 0))
    return off > 7.5 or (off > 5 and t['sim'] < 0.55)

def misnamed(t, j):
    """Aech's name, one letter long, slips past the letter check when it comes out wrong."""
    want = len(re.findall(r'\bAitch\b', j['want'][0]))
    return bool(want) and len(re.findall(r"\b(H|[Aa]itch|[Ee]ach)\b", t.get('heard', ''))) < want

def retake(W, Q, ph, n=3, limit=120):
    """Fresh takes for lines that failed a check or missed their feeling."""
    jobs, takes, _ = pool(W); C = chosen(W, takes); out = []
    salt = 1 + len(glob.glob(f'{W}/jobs/*.json'))
    def weak(i):
        t, j = C[i], jobs[i]
        if not t['ok']: return -10 + t['score']
        if misnamed(t, j) and len(takes[i]) < 4: return -6
        if drifted(t, j) and len(takes[i]) < 4: return -5 + t['score'] * 0.1
        if j.get('acted') and j['words'] > 2 and len(takes[i]) < 4 and (t['rel'] < -0.45 or t['fit'] < -0.3): return t['rel'] + 0.5 * t['fit']
        return None
    queued = {j['id'] for f in glob.glob(f'{Q}/jobs/r*.json') for j in jload(f)}
    for i in sorted((i for i in C if i not in queued and weak(i) is not None), key=weak)[:int(limit)]:
        j = dict(jobs[i]); t = C[i]; r = D[j['d']]; first = j['takes'][0]['text']; seed = j['takes'][0]['seed'] + salt * 100000
        body = first.split('] ', 1)[1]
        if t['ok'] and misnamed(t, j):
            tk = [dict(text=first, seed=seed, opt={'temperature': 0.85}, how='name'), dict(text=first, seed=seed + 1, how='name'),
                  dict(text=re.sub(r'\bAitch\b', 'H', first), seed=seed + 2, opt={'temperature': 0.75, 'top_p': 0.8}, how='name')]
            j.update(min=3, max=3)
        elif t['ok'] and drifted(t, j):
            tk = [dict(text=first, seed=seed, opt={'temperature': 0.85}, how='calm'), dict(text=f"[{r['say']}] {j['want'][0]}", seed=seed + 1, opt={'temperature': 0.85}, how='plain')]
            j.update(min=2, max=2)
        elif t['ok']:
            tk = [dict(text=f"[{r['push']}] {body}", seed=seed, how='push'),
                  dict(text=f"[{r['push']}, more expressive versus previous] {j['want'][0]}", seed=seed + 1, prev=t['src'], how='note')]
            j.update(min=2, max=2)
        else:
            tk = [dict(text=first, seed=seed, opt={'temperature': 0.8}, how='calm'),
                  dict(text=f"[{r['say']}] {j['want'][0]}", seed=seed + 1, opt={'temperature': 0.9}, how='plain'),
                  dict(text=f"[{r['say']}] {j['want'][0]}", seed=seed + 2, opt={'temperature': 0.7, 'top_p': 0.8}, how='plain')]
            j.update(min=1, max=1)
        j['takes'] = tk; out.append(j)
    X.submit(Q, ph, X.share(out, int(n)))

def audio(W, t):
    name = t['src'].split('#')[0]
    return sf.read(f'{W}/takes/{name}.flac', dtype='float32', start=t['at'], frames=t['n'])[0]

def tidy(x, t, j):
    """Trim to the speech and shorten any overlong pause."""
    a = max(0, int((t['t0'] - 0.06) * SR)); b = min(len(x), int((t['t1'] + 0.18) * SR))
    if not j.get('event') and t.get('tail', 0) > 1.3: b = min(b, int((t['t0'] + t['speech'] - t['tail'] + 1.0) * SR))
    x = x[a:b].copy(); lim = j.get('gap', 1.3)
    if t['gap'] > lim:
        h = SR // 50; n = len(x) // h; db = 10 * np.log10((x[:n * h].reshape(n, h) ** 2).mean(1) + 1e-10); quiet = db < db.max() - 38
        keep = np.ones(len(x), bool); i = 0
        while i < n:
            if quiet[i]:
                k = i
                while k < n and quiet[k]: k += 1
                if i > 0 and k < n and (k - i) * 0.02 > lim: m = int(lim * 25); keep[(i + m) * h:(k - m) * h] = False
                i = k
            else: i += 1
        x = x[keep]
    f = int(0.01 * SR); x[:f] *= np.linspace(0, 1, f); x[-f * 4:] *= np.linspace(1, 0, f * 4)
    return x

def cut(W):
    import pyloudnorm
    meter = pyloudnorm.Meter(SR); jobs, takes, _ = pool(W); C = chosen(W, takes); os.makedirs(f'{W}/cut', exist_ok=True); done = 0
    for l in jload(f'{W}/script.json'):
        ps = X.parts(l); ids = [l['key'] + (f'_{k}' if len(ps) > 1 else '') for k in range(len(ps))]
        if not all(i in C and 'attr' in C[i] for i in ids): continue
        out, log, at = [], [], 0
        for i, p in zip(ids, ps):
            t = C[i]; x = tidy(audio(W, t), t, jobs[i])
            lv = meter.integrated_loudness((x if len(x) > SR // 2 else np.tile(x, 4)).astype(np.float64))
            if np.isfinite(lv): x = x * 10 ** (np.clip(-19 + D[p[0]]['db'] - lv, -20, 24) / 20)
            if out: g = np.zeros(int(SR * 0.28), np.float32); out.append(g); at += len(g)
            log.append(dict({k: t.get(k) for k in ('acc', 'mos', 'sim', 'fit', 'ok', 'why', 'heard', 'src', 'text', 'how')}, d=p[0], at=round(at / SR, 2)))
            if p[4]: log.append(dict(d=p[4][0], at=round((at + len(x) * len(p[2]) / (len(p[2]) + len(p[4][2]))) / SR, 2), inline=1))
            out.append(x.astype(np.float32)); at += len(x)
        sf.write(f"{W}/cut/{l['key']}.wav", np.concatenate(out), SR, subtype='FLOAT')
        json.dump(dict(l, v=X.role(l), parts=log), open(f"{W}/cut/{l['key']}.json", 'w')); done += 1
    print(done, 'lines cut')

def run(W, Q, n=3, rounds=1, limit=120):
    """Feed the queue as voices become ready, gather takes, and order retakes before the queue runs dry."""
    import time
    lines = jload(f'{W}/script.json'); every = X.jobs(lines); need = {j['voice'] for j in every}
    while True:
        book = jload(f'{W}/refs/refs.json', {})
        sent = {j['id'] for f in glob.glob(f'{Q}/jobs/m*.json') for j in jload(f)}
        new = [j for j in every if j['voice'] in book and j['id'] not in sent]
        if new:
            open_(W, Q); X.submit(Q, f"m{len(glob.glob(f'{Q}/jobs/m*.json')):02d}", X.share(new, int(n)))
        gather(W, Q)
        left = sum(1 for f in glob.glob(f'{W}/jobs/*.json') for j in jload(f) if not os.path.exists(f"{W}/takes/{os.path.basename(f)[:-5]}/{j['id']}.json"))
        done = len(glob.glob(f'{Q}/jobs/r*.json'))
        print(time.strftime('%H:%M'), 'left', left, flush=True)
        if need <= set(book) and not new:
            if left < 25 and done < int(rounds): retake(W, Q, f'r{done}', n, limit); continue
            if not left: break
        time.sleep(60)
    report(W)

if __name__ == '__main__':
    {'open': open_, 'gather': gather, 'report': report, 'retake': retake, 'cut': cut, 'run': run}[sys.argv[1]](*sys.argv[2:])
