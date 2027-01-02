"""Directs the voice studio: casting, recording jobs, retakes and packing.

  node lines.mjs > QUEUE/lines.json
  python voice.py audition QUEUE [batch] [who ...]   queue auditions for designed voices
  python voice.py cast QUEUE                         choose one reference per character
  python voice.py record QUEUE batch [chapter ...]   queue every line not yet recorded whose voice is cast
  python voice.py retake QUEUE batch [n [part ...]]  queue more takes for weak lines, or for named parts
  python voice.py report QUEUE
  python voice.py pack QUEUE ../../../games/forever-war/assets/voice

Workers (setup.sh QUEUE NAME) record whatever is queued.
"""
import glob, hashlib, json, math, os, re, struct, subprocess, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cast import CAST, MOODS, ALIAS, slug
from speech import say, sentences, chunks

SR = 44100


def load(p):
    return json.load(open(p, encoding='utf-8'))


def dump(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(d, open(p + '.tmp', 'w'))
    os.replace(p + '.tmp', p)


def seed(*a):
    return int(hashlib.md5('/'.join(map(str, a)).encode()).hexdigest()[:7], 16)


def many(f, xs):
    with ThreadPoolExecutor(16) as ex:
        return list(ex.map(f, xs))


def lines(q):
    return load(f'{q}/lines.json')


def batches(q):
    return [(os.path.basename(f)[:-5], load(f)) for f in sorted(glob.glob(f'{q}/jobs/*.json'))]


def results(q, b, jobs):
    d = f'{q}/out/{b}'
    have = set(os.listdir(d)) if os.path.isdir(d) else set()
    done = [j for j in jobs if j['id'] + '.json' in have]
    return list(zip(done, many(lambda j: load(f"{d}/{j['id']}.json"), done)))


# ------------------------------------------------------------------ casting
def audition(q, b='a-cast', only=()):
    n0 = sum(1 for _, js in batches(q) for j in js if j.get('kind') == 'cast')
    jobs = []
    for r in range(max(c['n'] for c in CAST.values())):
        for w, c in CAST.items():
            if r < (c['n'] if not only else 3) and (not only or w in only):
                jobs.append(dict(id=f'{slug(w)}.{n0 + r}', kind='cast', who=w, text=c['text'], design=c['design'], seed=seed(w, n0 + r)))
    dump(f'{q}/jobs/{b}.json', jobs); print(len(jobs), 'auditions')


def fit(c, o, text):
    if 'age' not in o:
        return -99
    s = 1.2 * min(o['mos'], 4.5) - 8 * max(0, 0.97 - o['acc'])
    male = o['male'] if c['sex'] == 'm' else 1 - o['male']
    s -= 6 * max(0, 0.8 - male)
    if o['f0']:
        s -= 0.35 * max(0, abs(12 * math.log2(o['f0'] / c['hz'])) - 1.5)
    else:
        s -= 5
    s -= 0.06 * max(0, abs(o['age'] - c['age'] - 6) - 6)
    s += 0.08 * min(o['span'], 12) - 0.15 * max(0, o['span'] - 16)
    s -= 4 * max(0, abs(o['ar'] - 0.48) - 0.12)
    s -= 0.6 * o['emo'].get('angry', 0) + 0.3 * o['emo'].get('sad', 0)  # the reference sets the baseline for every line
    s -= 3 * max(0, 20 - o['age']) / 5
    pace = len(text) / max(o['len'], 0.1)
    s -= 0.4 * max(0, 10.5 - pace) + 0.4 * max(0, pace - 17) + max(0, o['gap'] - 1.5)
    return s


def choose(q, redo=()):
    """redo: characters to cast now (and again if already cast), or who=batch/id to pin one audition."""
    pin = dict(r.split('=') for r in redo if '=' in r)
    redo = [r.split('=')[0] for r in redo]
    path = f'{q}/refs/refs.json'
    refs = load(path) if os.path.exists(path) else {}
    cand = {}
    for b, js in batches(q):
        for j, o in results(q, b, [j for j in js if j.get('kind') == 'cast']):
            if o.get('vp') and (j['who'] not in pin or pin[j['who']] == f"{b}/{j['id']}"):
                cand.setdefault(j['who'], []).append((fit(CAST[j['who']], o, j['text']), f"{b}/{j['id']}", j, o))
    # who shares scenes with whom
    by = {}
    for l in lines(q):
        by.setdefault(l['ch'], set()).add(ALIAS.get(l['who'], l['who']))
    near = {w: set().union(*[s for s in by.values() if w in s] or [set()]) | {'M'} for w in CAST}
    prints = {r['who']: np.array(r['vp']) for r in refs.values()}
    weak = []
    for w, c in sorted(CAST.items(), key=lambda kv: -kv[1]['n']):
        v = slug(w)
        if w not in cand or (w not in redo and (redo or v in refs)):
            continue

        def total(x):
            p = np.array(x[3]['vp'])
            sims = [float(p @ prints[o]) for o in near[w] if o in prints and o != w]
            return x[0] - 6 * max(0, max(sims or [0]) - 0.55)
        best = max(cand[w], key=total)
        s, src, j, o = best
        x, sr = sf.read(f'{q}/out/{src}.flac', dtype='float32')
        x = x * 10 ** ((-22 - level(x, sr)) / 20)
        x = x / max(1, np.abs(x).max() / 0.95)
        sf.write(f'{q}/refs/{v}.flac', x, sr, subtype='PCM_16')
        refs[v] = dict(who=w, text=j['text'], ar=o['ar'], val=o['val'], f0=o['f0'], src=src, vp=o['vp'])
        prints[w] = np.array(o['vp'])
        print(f"{w:22} fit={s:5.2f} of {len(cand[w])} mos={o['mos']} f0={o['f0']}/{c['hz']} age={o['age']}/{c['age']} male={o['male']} ar={o['ar']} span={o['span']} acc={o['acc']}")
        if s < 4.2:
            weak.append(w)
    dump(path, refs)
    if weak:
        print('weak:', ' | '.join(weak))


# ------------------------------------------------------------------ direction
def directions():
    out = {}
    for l in open(os.path.join(HERE, 'direction.txt'), encoding='utf-8'):
        if not l.strip() or l.startswith('#'):
            continue
        k, d = l.split('  #')[0].strip().split(None, 1)
        star = d.endswith(' *')
        segs = []
        for s in d.rstrip(' *').split(' // '):
            m = re.match(r'(?:@(\d+) )?(\w+):\s*(?:\{([^}]*)\})?\s*(.*)', s.strip())
            segs.append(dict(at=int(m[1] or 0), mood=m[2], event=m[3] or '', note=m[4].strip()))
        out[k] = dict(star=star, segs=segs)
    return out


def parts(l, d):
    S = sentences(say(l['text']))
    out = []
    for i, s in enumerate(d['segs']):
        end = d['segs'][i + 1]['at'] if i + 1 < len(d['segs']) else len(S)
        for n, c in enumerate(chunks(' '.join(S[s['at']:end]))):
            out.append(dict(s, text=c, event=s['event'] if n == 0 else '', turn=i > 0 and n == 0))
    return out


SOFT = re.compile(r'\b(quiet|quietly|soft|softly|low|faint|weak|weakly|numb|hollow|controlled|whisper|hushed|restrained|dry|deadpan|understated|understatement)\b')


def brief(p):
    """The line's own direction, led by the plain feeling when it is terse or leaves that feeling unsaid."""
    M, note = MOODS[p['mood']], p['note']
    if note in ('', 'plain', 'informative', 'factual'):
        return M['lead'] if p['mood'] != 'st' else 'engaged, conversational storytelling'
    lead = M['lead']
    if p['mood'] == 'st':
        return note if 'narrat' in note else f'{note}, natural and engaged'
    n = len(note.split())
    if lead.split()[-1][:4] in note or n > (5 if M['hot'] or M['takes'] > 1 else 2):
        return note
    return f'{lead}, {note}'


def acted(p):
    """Punctuation that backs up the delivery. The words stay the same."""
    t = p['text']
    if p['mood'] in ('shout', 'panic', 'angry') and not SOFT.search(p['note']):
        t = re.sub(r'(?<![.])\.(?= |$)', '!', t)
    return t


def prompt(l, p, note=None, event=True, text=None):
    note = note or brief(p)
    if l['who'] == 'N' and l['kind'] == 'log' and 'storytell' not in note:
        note += ', narrating'
    ev = f"[{p['event']}] " if p['event'] and event else ''
    return f"[{note}] {ev}{text or p['text']}"


MILD = re.compile(r'tear|cry|sob|nervous|apprehen|hesitan|sheepish|offhand|wry|exasperat|apolog')


def bolder(p):
    """A blunter reading of the same direction."""
    M, note = MOODS[p['mood']], p['note']
    if SOFT.search(note) or MILD.search(note):
        return f'{brief(p)}, with real feeling'
    if len(note.split()) <= 1 or note in ('plain', 'informative', 'factual'):
        return M['say']
    head, *rest = M['say'].split(', ')
    rest = [r for r in rest if r.split()[0][:5] not in note]
    if head.split()[0][:5] in note:
        head = rest[0] if rest else 'intensely'
    return f'{head}, {note}'


def job(l, i, p, d, n=1, round_=0, prev=None):
    M = MOODS[p['mood']]
    pid = f"{l['key']}_{i}"
    jid = pid if not round_ else f'{pid}r{round_}'
    whole = len(d['segs']) == 1 and p['text'] == say(l['text'])
    k = 0.8 if l['who'] == 'N' else 1.0
    soft = 0.5 if (SOFT.search(p['note']) or MILD.search(p['note'])) and M['ar'] > 0.1 else 1.0
    feel = dict(ar=round(M['ar'] * k * soft, 3), val=round(M['val'] * k, 3), emo=M['emo'], avoid=M['avoid'], live=M['live'])
    main, bold = prompt(l, p, text=acted(p)), prompt(l, p, bolder(p), text=acted(p))
    plain = prompt(l, p, M['say'] if not (SOFT.search(p['note']) or MILD.search(p['note'])) else bolder(p), False)
    s = lambda t: seed(jid, t)
    fix = dict(text=p['text'], seed=s(9), fix=M['more'], plain=bold)
    takes = [dict(text=main if t % 2 == 0 else bold, seed=s(t)) for t in range(max(1, n))]
    if prev:
        takes[0] = dict(fix, prev=prev, seed=s(8))
    takes += [fix,
              dict(text=plain, seed=s(11), opt={'temperature': 0.9}),
              dict(text=plain, seed=s(12), opt={'temperature': 0.75, 'top_p': 0.85})]
    exp = (0.3 + 0.076 * len(p['text'])) * M['pace'] + (0.8 if p['event'] else 0)
    j = dict(id=jid, part=pid, key=l['key'], ch=l['ch'], who=l['who'], kind=l['kind'], mood=p['mood'], voice=slug(l['who']), text=p['text'],
             want=[p['text']] + ([l['text']] if whole and l['text'] != p['text'] else []), exp=round(exp, 2), words=len(p['text'].split()),
             feel=feel, hot=M['hot'], takes=takes, min=n, star=d['star'])
    if p['event'] or re.search(r'laugh|giggl|chuckl|sigh|sob|gasp|groan|exhal|breath', main + bold):
        j['event'] = 1
    if p['mood'] == 'hush' or 'whisper' in p['note']:
        j['mosmin'], j['simmin'] = 1.2, 0.15
    if l['kind'] != 'log' and (abs(feel['ar']) >= 0.1 or abs(feel['val']) >= 0.12):
        j['floor'] = -0.3
    return j


def plan(q):
    D, seen, out = directions(), set(), []
    for l in lines(q):
        if l['key'] in seen:
            continue
        seen.add(l['key'])
        d = D[l['key']]
        for i, p in enumerate(parts(l, d)):
            out.append((l, i, p, d))
    return out


def takes_for(l, p, d, budget):
    n = MOODS[p['mood']]['takes']
    if l['kind'] == 'log':
        return 1
    if d['star']:
        return max(n, 3 if budget > 1 else 2)
    return min(n, 2) if budget > 1 or MOODS[p['mood']]['hot'] else 1


def group(jobs):
    """Keep runs of one voice together so the reference is only read once."""
    count = {}
    for j in jobs:
        c = count[j['voice']] = count.get(j['voice'], 0) + 1
        j['g'] = f"{j['voice']}{c // 6}"
    return sorted(jobs, key=lambda j: j['g'])


def record(q, b, only=()):
    budget = float(os.environ.get('BUDGET', 1))
    have = {(j['part'], j['text']) for _, js in batches(q) for j in js if 'part' in j}
    cast_ = load(f'{q}/refs/refs.json')
    jobs = [job(l, i, p, d, takes_for(l, p, d, budget)) for l, i, p, d in plan(q)
            if (not only or l['ch'] in only or l['key'] in only or slug(l['who']) in only) and slug(l['who']) in cast_
            and (f"{l['key']}_{i}", p['text']) not in have]
    taken = {j['id'] for _, js in batches(q) for j in js}
    for j in jobs:
        if j['id'] in taken:
            j['id'] += '_' + format(zlib.crc32(j['text'].encode()) % 4096, 'x')
    # in story order, a few chapters at a time
    order = list(dict.fromkeys(j['ch'] for j in jobs))
    out = []
    for s in range(0, len(order), 4):
        out += group([j for j in jobs if j['ch'] in order[s:s + 4]])
    dump(f'{q}/jobs/{b}.json', out)
    print(len(out), 'jobs,', sum(j['min'] for j in out), 'takes,', round(sum(j['exp'] * j['min'] for j in out) / 60, 1), 'min of audio')


# ------------------------------------------------------------------ choosing
def gathered(q):
    """Every take recorded for each part of the current script."""
    want = {f"{l['key']}_{i}": p['text'] for l, i, p, d in plan(q)}
    got = {}
    for b, js in batches(q):
        for j, o in results(q, b, [j for j in js if 'part' in j and want.get(j['part']) == j['text']]):
            g = got.setdefault(j['part'], dict(job=j, takes=[], rounds=0))
            g['rounds'] += 1
            for t in o['takes']:
                if 'err' not in t:
                    g['takes'].append(dict(t, f=f"{q}/out/{b}/{j['id']}.{t['i']}.flac"))
    return got


def rerank(got, picks=None):
    """Judge feeling against each speaker's own average over the whole recording.
    picks: {part: 'batch/file.flac'} overrides the choice by hand."""
    base = {}
    for g in got.values():
        M = MOODS[g['job']['mood']]
        for t in g['takes']:
            if t['len'] > 1.5 and t['ok']:
                base.setdefault(g['job']['voice'], []).append((t['ar'] - M['ar'] * 0.7, t['val'] - M['val'] * 0.5))
    allb = np.mean([x for v in base.values() for x in v] or [(0.5, 0.42)], axis=0)
    for g in got.values():
        v = base.get(g['job']['voice'], [])
        b = (np.sum(v, axis=0) + allb * 6) / (len(v) + 6) if v else allb
        f = g['job']['feel']
        for t in g['takes']:
            adj = 0.0
            if t['len'] > 0.7:
                for k, m in zip(('ar', 'val'), b):
                    if abs(f[k]) >= 0.05:  # a faint target should not swing the whole score
                        adj += np.clip((t[k] - m) / (np.sign(f[k]) * max(abs(f[k]), 0.1)), -1, 1.5) * (0.5 if k == 'ar' else 0.3)
                if t['len'] <= 1.2:
                    adj *= 0.5
            # feeling should not buy a rough or rushed reading
            hot, ratio = g['job'].get('hot', 0), (t['len'] - t['slack']) / g['job']['exp']
            cost = (0.8 if hot else 1.5) * max(0, (3.0 if hot else 3.5) - t['mos']) + 1.5 * max(0, 0.35 - t['sim'])
            cost += 0.3 * max(0, t.get('lost', 0) - 1) + 8 * max(0, 0.9 - t['acc'])  # a dropped or swapped word
            if g['job']['words'] > 4:
                cost += 6 * max(0, 0.68 - ratio)  # takes usually run near 0.85 of the estimate
            t['rank'] = t['score'] + float(adj) - cost
            t['land'] = float(adj)
        g['best'] = max(g['takes'], key=lambda t: (t['ok'], t['rank'])) if g['takes'] else None
        want = (picks or {}).get(g['job']['part'])
        if want:
            g['best'] = next((t for t in g['takes'] if t['f'].endswith('/' + want)), g['best'])
    return got


def chosen(q):
    p = f'{q}/picks.json'
    return rerank(gathered(q), load(p) if os.path.exists(p) else None)


def retake(q, b, limit=150, only=()):
    got = chosen(q)
    todo, waiting = [], set()
    for name, js in batches(q):  # retakes queued earlier and not yet recorded
        have = set(os.listdir(f'{q}/out/{name}')) if os.path.isdir(f'{q}/out/{name}') else set()
        waiting |= {j['part'] for j in js if 'part' in j and j['id'] + '.json' not in have}
    for l, i, p, d in plan(q):
        g = got.get(f"{l['key']}_{i}")
        if not g or g['rounds'] > 3 or f"{l['key']}_{i}" in waiting:
            continue
        t = g['best']
        if only:
            if f"{l['key']}_{i}" in only:
                todo.append((0, job(l, i, p, d, 2, g['rounds'])))
        elif t is None or not t['ok']:
            todo.append((-10, job(l, i, p, d, 2, g['rounds'])))
        elif (p['mood'] == 'hush' and t['mos'] < 2.6) or ('whisper' in p['note'] and t['mos'] < 2.5):
            # a pure whisper turns to hiss once levelled; ask for a low voice instead
            j = job(l, i, p, d, 2, g['rounds'])
            own = re.sub(r'\s*whisper\w*', '', p['note']).strip(' ,')
            notes = (f'low and quiet, {own}', f'softly, {own}') if 'whisper' in p['note'] and own else ('low, quiet and uneasy', 'softly, tense and cautious')
            j['takes'][:2] = [dict(text=prompt(l, p, n), seed=seed(j['id'], n)) for n in notes]
            todo.append((-5, j))
        elif l['kind'] != 'log':
            M, hot = MOODS[p['mood']], g['job'].get('hot', 0)
            rough = t['mos'] < (2.9 if hot else 3.3) and t['len'] > 1.0 and not g['job'].get('event') and 'whisper' not in p['note']
            rushed = g['job']['words'] > 6 and len(g['job']['text']) / t['len'] > 20.5 and not hot and p['mood'] not in ('tense', 'cmd')
            wrong = p['mood'] in ('sad', 'grief', 'joke', 'joy', 'tender', 'warm', 'angry') and sum(t['emo'].get(e, 0) for e in M['avoid']) > 0.7
            missed = t['land'] < -0.25 and p['mood'] not in ('firm', 'calm', 'awe', 'warm')
            unclear = t['acc'] < 0.93 and g['job']['words'] <= 10
            if missed or rough or rushed or wrong or unclear or (d['star'] and len(g['takes']) < 4) or (M['takes'] > 1 and len(g['takes']) < 2):
                prev = dict(f=os.path.relpath(t['f'], q), text=t['text'], ar=t['ar'], val=t['val']) if missed and not rough and t['len'] < 14 else None
                j = job(l, i, p, d, 2 if d['star'] or rough else 1, g['rounds'], prev)  # a director's note on the take that missed
                if rushed and not prev:
                    j['takes'][0]['text'] = prompt(l, p, brief(p) + ', unhurried')
                todo.append((t['land'] - (1 if d['star'] else 0) - 0.5 * (rough + rushed + wrong + unclear), j))
    jobs = group([j for _, j in sorted(todo, key=lambda x: x[0])[:int(limit)]])
    dump(f'{q}/jobs/{b}.json', jobs); print(len(jobs), 'retakes of', len(todo))


def report(q):
    got = chosen(q); P = plan(q)
    best = [(g['job'], g['best']) for g in got.values() if g['best']]
    every = [t for g in got.values() for t in g['takes']]
    if not best:
        return print('nothing recorded')
    mean = lambda k, xs=best: np.mean([t[k] for _, t in xs])
    print(f"{len(best)}/{len(P)} parts, {len(every)} takes, {sum(t['ok'] for _, t in best)} pass, {sum(t['len'] for _, t in best) / 60:.1f} min")
    print(f"acc {mean('acc'):.3f} mos {mean('mos'):.2f} sim {mean('sim'):.2f} rtf {sum(t['wall'] for t in every) / sum(t['dur'] for t in every):.1f}")
    for m in sorted({j['mood'] for j, _ in best}, key=lambda m: MOODS[m]['ar']):
        xs = [x for x in best if x[0]['mood'] == m]
        print(f"  {m:8} {len(xs):4} ar={mean('ar', xs):.2f} val={mean('val', xs):.2f} mos={mean('mos', xs):.2f} sim={mean('sim', xs):.2f} land={mean('land', xs):+.2f}")
    for j, t in best:
        if not t['ok']:
            print(f"  FAIL {j['part']} {t['why']} acc={t['acc']} sim={t['sim']} mos={t['mos']} | {t['text']} => {t['heard']}")


# ------------------------------------------------------------------ finishing
def sos(kind, f, o=2):
    return butter(o, f, kind, fs=SR, output='sos')


def level(x, sr=SR):
    """Active speech level in dB."""
    f = int(sr * 0.05); n = max(1, len(x) // f)
    e = np.sqrt((x[:n * f].reshape(n, -1) ** 2).mean(1) + 1e-12)
    act = e[e > e.max() * 0.15]
    return 20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-9)


def room(sec, s=3):
    rng = np.random.default_rng(s); n = int(SR * sec); t = np.arange(n) / SR
    ir = sosfilt(sos('band', [300, 5000]), rng.standard_normal(n)) * np.exp(-t * 6.9 / sec)
    ir[:int(SR * 0.012)] = 0
    return ir / np.sqrt((ir ** 2).sum())


IR, HALL = room(0.45), room(1.2, 5)


def compress(x, thr=-24, ratio=2.5):
    f = int(SR * 0.005); n = len(x) // f
    if n < 2:
        return x
    e = 20 * np.log10(np.sqrt((x[:n * f].reshape(n, f) ** 2).mean(1)) + 1e-6)
    g = -np.maximum(0, e - thr) * (1 - 1 / ratio)
    s = np.zeros(n); v = 0
    for i in range(n):
        v += (g[i] - v) * (0.5 if g[i] < v else 0.04); s[i] = v
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(n) * f + f / 2, s) / 20)


def tidy(x, keep=0.9):
    """Fade the edges and shorten any pause longer than `keep` seconds."""
    f = int(SR * 0.02); n = len(x) // f
    if n > 10:
        db = 10 * np.log10((x[:n * f].reshape(n, f) ** 2).mean(1) + 1e-10)
        quiet = db < db.max() - 38
        out, last, i = [], 0, 0
        while i < n:
            if not quiet[i]:
                i += 1; continue
            j = i
            while j < n and quiet[j]:
                j += 1
            if i > 0 and j < n and (j - i) * 0.02 > keep + 0.3:
                h = int(keep / 0.04)
                out.append(x[last:(i + h) * f]); last = (j - h) * f
            i = j
        x = np.concatenate(out + [x[last:]])
    x = x.copy(); r = min(len(x) // 4, int(SR * 0.01))
    x[:r] *= np.linspace(0, 1, r); x[-r * 4:] *= np.linspace(1, 0, r * 4)
    return x


def treatment(l):
    w, ctx, t = l['who'], l['ctx'], l['text']
    if w in ('Ship', 'Cab 3856'):
        return 'machine'
    if w in ('Man', 'Man2'):
        return 'man'
    if w in ('N', 'News', 'M') or l['kind'] in ('card', 'log'):
        return 'dry'
    if w in ('Lt. Quinsana', 'Mike', 'Bovanovitch', 'Freeman') or (l['ch'], w) in (('hyattsville', 'MG'), ('tet2', 'C'), ('contact', 'A')) or t.startswith('Harmony here.'):
        return 'radio'
    if l['kind'] == 'radio' and (ctx.endswith('/suit') or ctx in ('ride:drop', 'ride:assault', 'ride:sea')):
        return 'radio'
    if ctx.endswith('/suit'):
        return 'suit'
    return 'room'


def finish(x, l, db):
    x = sosfilt(sos('high', 70), x).astype(np.float64)
    x *= 10 ** ((-20 - level(x)) / 20)
    x = compress(x)
    how = treatment(l)
    if how == 'radio':
        b = sosfilt(sos('band', [280, 4200], 3), x)
        x = 0.75 * np.tanh(b * 4) / 4 * 1.3 + 0.25 * x
    elif how == 'suit':
        b = sosfilt(sos('band', [160, 7000]), x)
        d = int(SR * 0.004); y = b.copy(); y[d:] += 0.25 * b[:-d]
        x = 0.75 * y + 0.25 * x
    elif how == 'machine':
        t = np.arange(len(x)) / SR
        x = sosfilt(sos('band', [220, 5000]), x) * (0.8 + 0.2 * np.sin(2 * np.pi * 55 * t))
    elif how == 'man':
        x = np.concatenate([x, np.zeros(int(SR * 0.5))])
        x = x + 0.2 * fftconvolve(x, HALL)[:len(x)]
    elif how == 'room':
        x = np.concatenate([x, np.zeros(int(SR * 0.2))])
        x = x + 0.07 * fftconvolve(x, IR)[:len(x)]
    x *= 10 ** ((-19 + db - level(x)) / 20)
    if np.abs(x).max() > 0.89:
        x = np.where(np.abs(x) > 0.7, np.sign(x) * (0.7 + 0.25 * np.tanh((np.abs(x) - 0.7) / 0.25)), x)
    return x.astype(np.float32)


def encode(x):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame',
                        '-b:a', os.environ.get('KBPS', '48') + 'k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.tobytes(), capture_output=True, check=True)
    return r.stdout


def assemble(l, d, got):
    segs, dbs = [], []
    for i, p in enumerate(parts(l, d)):
        x, sr = sf.read(got[f"{l['key']}_{i}"]['best']['f'], dtype='float32')
        if sr != SR:
            g = math.gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
        x = tidy(x, 1.3 if p['mood'] in ('grief', 'sad', 'tender', 'pain', 'awe', 'dream') else 0.9)
        db = MOODS[p['mood']]['db']
        if segs:
            segs.append(np.zeros(int(SR * (0.3 if p['turn'] else 0.22))))
        segs.append(x * 10 ** ((-20 + db - level(x)) / 20)); dbs.append(db)
    return finish(np.concatenate(segs), l, float(np.mean(dbs)))


def pack(q, out):
    D, got = directions(), chosen(q)
    missing = [f"{l['key']}_{i}" for l, i, p, d in plan(q) if not got.get(f"{l['key']}_{i}", {}).get('best')]
    if missing and not os.environ.get('PARTIAL'):
        sys.exit(f'{len(missing)} parts missing, e.g. {missing[:5]}')
    gone = {m.rsplit('_', 1)[0] for m in missing}
    os.makedirs(out, exist_ok=True)
    chapters = {}
    for l in lines(q):
        if l['key'] not in gone:
            chapters.setdefault(l['ch'], []).append(l)
    total = size = count = 0
    cache = {}
    for ch, ls in chapters.items():
        def one(l):
            if l['key'] not in cache:
                x = assemble(l, D[l['key']], got); cache[l['key']] = (encode(x), len(x) / SR)
            return (l['key'], *cache[l['key']])
        with ThreadPoolExecutor(4) as ex:
            clips = list(ex.map(one, ls))
        idx, off = {}, 0
        for k, b, s in clips:
            idx[k] = [off, len(b), round(s, 2)]; off += len(b); total += s; count += 1
        head = json.dumps(idx, separators=(',', ':')).encode()
        data = struct.pack('<I', len(head)) + head + b''.join(b for _, b, _ in clips)
        open(f'{out}/{ch}.bin', 'wb').write(data); size += len(data)
    print(f'{count} lines, {total / 60:.1f} min, {size / 1e6:.1f} MB')


if __name__ == '__main__':
    cmd, q, *a = sys.argv[1:]
    {'audition': lambda: audition(q, *a[:1], a[1:]), 'cast': lambda: choose(q, a), 'record': lambda: record(q, a[0], a[1:]),
     'retake': lambda: retake(q, *a[:2], a[2:]), 'report': lambda: report(q), 'pack': lambda: pack(q, a[0])}[cmd]()
