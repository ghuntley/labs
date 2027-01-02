"""Runs a recording session on a shared queue.

  produce.py recast QUEUE              ask again for the voices that shipped
  produce.py audition QUEUE            ask for candidate voices
  produce.py choose QUEUE              keep the best candidate for each character
  produce.py record QUEUE lines.json PHASE [CHAPTERS]   queue every line not yet recorded
  produce.py report QUEUE lines.json   how the takes came out
  produce.py polish QUEUE lines.json PHASE   ask again for takes that passed but are weak
"""
import difflib, glob, json, math, os, re, sys, zlib
from collections import Counter, defaultdict
import numpy as np, soundfile as sf
from casting import CAST, SEEDS, STUDIO
from moods import MOODS
import spoken

# Lines whose feeling carries the scene get a second reading when the first falls flat.
STRONG = {'joke', 'joy', 'eager', 'shock', 'fear', 'panic', 'urgent', 'shout', 'angry', 'grief', 'pain', 'manic', 'plead', 'cross'}
FLOOR = -0.3
# Gentler feelings that still deserve a second try when the first reading misses badly.
SOME = {'sad', 'warm', 'wry', 'dread', 'tense', 'guilt', 'bitter', 'awe', 'hope', 'smug', 'weary'}
LOW = -0.55


def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(data, open(path + '.tmp', 'w'))
    os.replace(path + '.tmp', path)


def recast(q):
    jobs = [dict(id=f"{c['key']}.0", kind='cast', text=c['text'], design=c['design'] + STUDIO, seed=SEEDS[c['key']], w=i) for i, c in enumerate(CAST.values())]
    put(f'{q}/jobs/a-cast.json', jobs)
    print(len(jobs), 'voices')


def audition(q, phase='a-cast', only=None, start=0, tries=None):
    jobs = []
    cast = [c for c in CAST.values() if not only or c['key'] in only]
    for n in range(start, start + max(tries or c['tries'] for c in cast)):
        for c in cast:
            if n - start < (tries or c['tries']):
                jobs.append(dict(id=f"{c['key']}.{n}", kind='cast', text=c['text'], design=c['design'] + STUDIO, seed=1000 + n * 7, w=len(jobs)))
    put(f'{q}/jobs/{phase}.json', jobs)
    print(len(jobs), 'auditions')


def fitness(c, o):
    if o['acc'] < 0.9 or not o['f0'] or o['gap'] > 2.5:
        return -99
    lo, hi = c['f0']
    off = max(0, 12 * math.log2(lo / o['f0']), 12 * math.log2(o['f0'] / hi))
    s = o['mos'] * (0.5 if c['sex'] == 'c' else 1) - 0.35 * off + 0.06 * min(o['rng'], 11) + 2 * (o['acc'] - 1)
    s -= 2.5 * max(0, o['aro'] - 0.68) + 2 * max(0, 0.3 - o['aro'])  # a reference should sit near rest
    s -= 1.0 * max(0, 0.2 - o['val'])
    rate = len(c['text']) / max(1, o['speech'])
    s -= 0.15 * max(0, 9 - rate, rate - 19)
    return s


def choose(q, extra=None, only=None):
    """extra(path, c) may add to a candidate's score."""
    cands = defaultdict(list)
    asked = {j['id']: j for f in glob.glob(f'{q}/jobs/*cast*.json') for j in json.load(open(f))}
    by = {c['key']: c for c in CAST.values()}
    for f in glob.glob(f'{q}/out/*cast*/*.json'):
        i = os.path.basename(f)[:-5]
        key = i.split('.')[0]
        # a candidate for an earlier description no longer counts
        if key in by and asked.get(i, {}).get('text') == by[key]['text'] and (asked[i].get('alt') or asked[i]['design'] == by[key]['design'] + STUDIO):
            cands[key].append((f[:-5], json.load(open(f))))
    path = f'{q}/refs/refs.json'
    refs = json.load(open(path)) if os.path.exists(path) else {}
    taken = [np.array(r['vp']) for r in refs.values() if 'vp' in r]
    os.makedirs(f'{q}/refs', exist_ok=True)
    for name, c in CAST.items():
        if c['key'] in refs or not cands[c['key']] or (only and c['key'] not in only):
            continue

        def total(item):
            f, o = item
            s = fitness(c, o)
            if s < -50:
                return s
            v = np.array(o['vp'])
            near = max([float(v @ t) for t in taken] or [0])
            return s - 3 * max(0, near - 0.5) + (extra(f + '.flac', c) if extra else 0)

        f, o = max(cands[c['key']], key=total)
        a, sr = sf.read(f + '.flac', dtype='float32')
        a = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.2) * sr)]
        a = a / (np.abs(a).max() + 1e-9) * 0.8
        sf.write(f"{q}/refs/{c['key']}.wav", a, sr, subtype='PCM_16')
        refs[c['key']] = dict(text=c['text'], aro=o['aro'], val=o['val'], f0=o['f0'], mos=o['mos'], src=os.path.basename(f), vp=o['vp'])
        taken.append(np.array(o['vp']))
        print(f"{name:20} {os.path.basename(f):16} of {len(cands[c['key']])}  f0={o['f0']} {c['f0']} mos={o['mos']} aro={o['aro']} val={o['val']} fit={fitness(c, o):.2f}")
    put(path, refs)


def job(l, w, salt=0):
    m, seed = MOODS[l['mood']], zlib.crc32(l['id'].encode()) % 100000 + salt * 7919
    words = len(l['text'].split())
    feel = {k: m[k] for k in ('aro', 'val', 'emo', 'avoid', 'live')}
    hot = m['hot']
    if spoken.soft(l):  # a whispered fright is still quiet
        feel['aro'] = min(feel['aro'], 0.03) - 0.05
        hot = hot or 'whisper' in l['dir'] or 'hush' in l['dir']
    j = dict(id=l['id'], w=w, voice=CAST[l['voice']]['key'], want=sorted({l['text'], spoken.bare(spoken.spoken(l['said']))}),
             exp=spoken.seconds(l), words=words, hot=hot, feel=feel,
             takes=[dict(text=spoken.script(l), seed=seed), dict(text=spoken.script(l), seed=seed + 1, redo=spoken.script(l, 'more')),
                    dict(text=spoken.script(l, 'plain'), seed=seed + 2, opt={'temperature': 0.85}), dict(text=spoken.script(l, 'bare'), seed=seed + 3)])
    if words >= 4 and l['kind'] != 'bark':
        if l['mood'] in STRONG:
            j['floor'] = FLOOR
        elif l['mood'] in SOME and l['kind'] == 'line':
            j['floor'] = LOW
    if CAST[l['voice']]['sex'] == 'c':  # the judges know adult voices best
        j.update(hot=True, mosmin=1.8, simmin=0.2)
    if '[' in l['said']:
        j['edge'] = 6
    return j


def recorded(q):
    """id -> (path without extension, best take, all takes)"""
    out = {}
    for d in sorted(glob.glob(f'{q}/out/*')):
        if 'cast' in os.path.basename(d):
            continue
        for f in glob.glob(d + '/*.json'):
            r = json.load(open(f))
            if r.get('best') is None:
                continue
            b, i = r['takes'][r['best']], os.path.basename(f)[:-5]
            if i not in out or (b['ok'], b['score']) > (out[i][1]['ok'], out[i][1]['score']):
                out[i] = (f[:-5], b, r['takes'])
    return out


def record(q, lines, phase, chapters=None, redo=False, workers=4):
    have = recorded(q)
    queued = {j['id'] for f in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(f))}
    todo = [l for l in lines if (chapters is None or l['ch'] in chapters) and ((l['id'] in have and not have[l['id']][1]['ok']) if redo else l['id'] not in queued)]
    # runs of one voice let a worker reuse its reference
    todo.sort(key=lambda l: (l['ch'] // 3, l['voice'], l['ch']))
    load, jobs, w, run = [0.0] * workers, [], 0, 99
    for i, l in enumerate(todo):
        if run >= 8 or (run >= 3 and l['voice'] != todo[i - 1]['voice']):
            w, run = min(range(workers), key=lambda k: load[k]), 0
        run += 1
        j = job(l, w, len(glob.glob(f'{q}/jobs/*')) if redo else 0)
        load[w] += j['exp'] + 1
        jobs.append(j)
    put(f'{q}/jobs/{phase}.json', jobs)
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')


NAMES = {'navidson', 'hoss', 'zampano', 'reston', 'holloway', 'delial', 'pelafina', 'lude', 'kyrie', 'watt'}
FILLER = {'and', 'in', 'an', 'a', 'the', 'uh', 'oh', 'hon', 'him'}


def slips(l, heard):
    """Ordinary words that came out as something else. Names and numbers are left to the letter check."""
    if re.search(r'\d', heard):
        return []
    said = re.findall(r"[A-Za-z']+", spoken.bare(spoken.spoken(l['said'])))
    a, b = [w.lower() for w in said], re.findall(r"[a-z']+", heard.lower().replace('’', "'"))
    respelled = {w.lower() for v in spoken.SAY.values() for w in re.findall(r"[A-Za-z']+", v)}
    out = []
    for op, i, j, k, m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal' or any(said[n][0].isupper() and n or a[n] in respelled or a[n].split("'")[0] in NAMES for n in range(i, j)) or set(a[i:j]) <= FILLER and i < j:
            continue
        x, y = ''.join(a[i:j]).replace("'", ''), ''.join(b[k:m]).replace("'", '')
        if not x and ('[' in l['said'] or len(y) < 4):  # a breath or a laugh
            continue
        if difflib.SequenceMatcher(None, x, y).ratio() < 0.75:
            out.append(f"{' '.join(a[i:j])}>{' '.join(b[k:m])}")
    return out


def weak(l, b):
    """Why a take deserves another try, or ''."""
    j, kid = job(l, 0), CAST[l['voice']]['sex'] == 'c'
    if not b['ok']:
        return b['why']
    s = slips(l, b['heard']) if b['acc'] < 0.995 else []
    if s:
        return ' '.join(s)
    if kid:
        return ''
    if b['speech'] >= 1.6 and b['mos'] < (2.7 if j['hot'] else 3.2):
        return 'quality'
    if b['speech'] >= 2.5 and b['sim'] < (0.3 if j['hot'] else 0.44):
        return 'voice'
    if l['mood'] in STRONG and j['words'] >= 4 and b['feel'] < -0.6 and not re.search(r'anger|groan|disorient|doubt|haunt|tearful|mortif|sober', l['dir'] or ''):
        return 'feel'
    r = (b['speech'] - b['idle']) / j['exp']
    return 'pace' if j['words'] >= 4 and not 0.6 <= r <= 1.95 else ''


def polish(q, lines, phase, workers=3):
    have = recorded(q)
    tried = {j['id'] for f in glob.glob(f'{q}/jobs/*redo*.json') for j in json.load(open(f))}
    todo = sorted((l for l in lines if l['id'] in have and l['id'] not in tried and weak(l, have[l['id']][1])), key=lambda l: l['voice'])
    jobs = []
    for i, l in enumerate(todo):
        why, j = weak(l, have[l['id']][1]), job(l, i // 3 % workers, 31)
        t = j['takes']
        j['takes'] = [dict(text=t[1]['redo'], seed=t[1]['seed']), t[2], t[0]] if why == 'feel' else [t[0], t[2], t[3]]
        j['min'] = 2
        jobs.append(j)
        print(f"  {l['id']:8} {l['voice'][:10]:10} {why[:30]:30} {l['text'][:70]}")
    if jobs:
        put(f'{q}/jobs/{phase}.json', jobs)
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')


def report(q, lines):
    have = recorded(q)
    got = [(l, *have[l['id']][1:]) for l in lines if l['id'] in have]
    if not got:
        return print('nothing recorded')
    takes = [t for _, _, ts in got for t in ts if 'wall' in t]
    print(f"{len(got)}/{len(lines)} lines, {sum(b['speech'] for _, b, _ in got) / 60:.1f} min, {sum(b['ok'] for _, b, _ in got)} clean, "
          f"{len(takes) / len(got):.2f} takes each, {sum(t['wall'] for t in takes) / sum(t['dur'] for t in takes):.1f}x real time")
    for k in ('acc', 'sim', 'mos', 'feel'):
        print(k, np.round(np.percentile([b[k] for _, b, _ in got], [5, 25, 50, 75]), 2))
    print(Counter(w for t in takes for w in t['why'].split(',') if w))
    by = defaultdict(list)
    for l, b, _ in got:
        by[l['mood']].append(b)
    for m, L in sorted(by.items()):
        print(f"  {m:7} {len(L):4} aro {np.mean([b['aro'] for b in L]):.2f} val {np.mean([b['val'] for b in L]):.2f} feel {np.mean([b['feel'] for b in L]):+.2f}")
    for l, b, _ in got:
        if not b['ok']:
            print('  !', l['id'], l['voice'], b['why'], b['acc'], b['sim'], b['mos'], '|', l['text'], '|', b['heard'])


if __name__ == '__main__':
    cmd, q, *a = sys.argv[1:]
    if cmd == 'recast':
        recast(q)
    elif cmd == 'audition':
        audition(q)
    elif cmd == 'choose':
        choose(q)
    elif cmd == 'record':
        record(q, json.load(open(a[0])), a[1], {int(x) for x in a[2].split(',')} if len(a) > 2 and a[2] != 'all' else None, 'redo' in a)
    elif cmd == 'polish':
        polish(q, json.load(open(a[0])), a[1])
    elif cmd == 'report':
        report(q, json.load(open(a[0])))
