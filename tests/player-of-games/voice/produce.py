"""Directs the voice production. studio.py does the recording; this script queues the work and assembles it.

  QUEUE=dir python produce.py audition [voice ...]     queue casting auditions
  QUEUE=dir python produce.py choose [voice=take ...]  pick one audition per character
  QUEUE=dir python produce.py record PHASE [filter]    queue directed lines
  QUEUE=dir python produce.py review                   list weak takes
  QUEUE=dir python produce.py retake d-PHASE [n] [why] queue stronger retakes of weak lines
  QUEUE=dir python produce.py pack                     master the chosen takes into the game
"""
import glob, hashlib, json, math, os, re, subprocess, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from casting import CAST, ALIAS, STUDIO
from moods import MOODS, HOT, HUSHED, FACE, AURA, DRONES, MANNER
from lexicon import spoken, clean, NAMES

Q = os.environ.get('QUEUE', 'queue')
WORK = os.environ.get('WORK', os.path.join(Q, '..', 'work'))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/player-of-games'))


def queue(phase, jobs):
    os.makedirs(f'{Q}/jobs', exist_ok=True)
    p = f'{Q}/jobs/{phase}.json'
    json.dump(jobs, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(phase, len(jobs), 'jobs,', round(sum(j.get('exp', 10) for j in jobs) / 60, 1), 'min of audio')


# ------------------------------------------------------------------ casting
def audition(only):
    jobs = []
    for r in range(max(c['n'] for c in CAST.values())):
        for k, c in CAST.items():
            if r < c['n'] and (not only or k in only):
                d = c['alt'] if c['alt'] and r % 2 else c['design']
                jobs.append(dict(id=f'{k}.{r}', w=f'{k}.{r}', kind='cast', text=c['text'], design=d + STUDIO, seed=zlib.crc32(k.encode()) % 9000 + r * 101))
    queue('a-cast', jobs)


def auditions():
    texts = {j['id']: j['text'] for f in glob.glob(f'{Q}/jobs/*.json') for j in json.load(open(f)) if j.get('kind') == 'cast'}
    out = {}
    for f in sorted(glob.glob(f'{Q}/out/*cast*/*.json')):
        i = os.path.basename(f)[:-5]; o = json.load(open(f))
        if 'vp' in o and i in texts: out.setdefault(i.split('.')[0], []).append(dict(o, id=i, f=f[:-5] + '.flac', text=texts[i]))
    return out


def fitness(c, o):
    lo, hi = c['f0']; f0 = o['f0'] or 1
    off = 12 * math.log2(lo / f0) if f0 < lo else 12 * math.log2(f0 / hi) if f0 > hi else 0
    rate = len(o['text']) / max(1, o['speech'])
    return (o['mos'] - 3.5) * 1.5 - off * 0.5 - (1 - o['acc']) * 10 - max(0, o['aro'] - 0.68) * 6 - max(0, 0.28 - o['aro']) * 4 \
        + min(o['rng'], 10) * 0.06 - max(0, o['gap'] - 1.2) - max(0, 10 - rate) * 0.3 - max(0, rate - 19) * 0.3


def choose(forced, only=None):
    A = auditions(); forced = dict(x.split('=') for x in forced)
    path = f'{Q}/refs/refs.json'; refs = json.load(open(path)) if os.path.exists(path) else {}
    os.makedirs(f'{Q}/refs', exist_ok=True)
    picked = {k: np.array(v['vp']) for k, v in refs.items() if k not in forced}
    for k, c in CAST.items():
        if k not in A or (k in refs and k not in forced) or (only and k not in only): continue
        def total(o):
            v = np.array(o['vp']); near = max([float(v @ p) for p in picked.values()] or [0])
            return fitness(c, o) - max(0, near - 0.45) * 6
        for o in A[k]: print(f"  {o['id']:12} f0={o['f0']:3} rng={o['rng']:4} mos={o['mos']} aro={o['aro']} acc={o['acc']} {len(o['text']) / max(1, o['speech']):.1f}c/s fit={total(o):.2f}")
        o = next(o for o in A[k] if o['id'] == forced[k]) if k in forced else max(A[k], key=total)
        picked[k] = np.array(o['vp'])
        a, sr = sf.read(o['f'], dtype='float32'); sf.write(f'{Q}/refs/{k}.flac', a / (np.abs(a).max() + 1e-9) * 0.8, sr)
        refs[k] = {x: o[x] for x in ('text', 'aro', 'val', 'f0', 'mos', 'id', 'vp')}
        print('->', o['id'])
    json.dump(refs, open(path + '.tmp', 'w')); os.replace(path + '.tmp', path)


# ------------------------------------------------------------------ direction
def directions():
    D = {}
    for ln in open(os.path.join(HERE, 'direction.txt'), encoding='utf8'):
        ln = ln.strip()
        if not ln or ln[0] == '#': continue
        a, head, d = [x.strip() for x in ln.split(' | ', 2)]
        key, mood, *flags = a.split()
        d, _, turns = d.partition('||')
        turns = [tuple(x.strip() for x in t.split('=>')) for t in turns.split(';') if t.strip()]
        D[key] = dict(mood=mood, flags=flags, head=head, dir=d.strip(), turns=turns)
    return D


def plan():
    lines = json.loads(subprocess.check_output(['node', os.path.join(HERE, 'lines.mjs')]))
    D = directions(); out = []
    for l in lines:
        d = D.get(l['key'])
        if not d: print('UNDIRECTED', l['who'], l['text']); continue
        assert l['text'].startswith(d['head']), (l, d)
        opt = dict(f.split('=') for f in d['flags'] if '=' in f)
        flags = [f for f in d['flags'] if '=' not in f]
        if l['who'] == 'think' and 'thought' not in flags: flags.append('thought')
        out.append({**l, **d, 'flags': flags, 'voice': opt.get('as') or ALIAS.get(l['who'], l['who']), 'cue': opt.get('cue')})
    return out


def script(l, d=None, cue=True, turns=True):
    """The text handed to the model: direction in brackets, then the words."""
    d = d or l['dir']
    if 'thought' in l['flags'] and 'inner' not in d and 'thought' not in d: d += ', inner thought, close and quiet'
    t = clean(l['text'])
    if turns:
        for a, tag in l['turns']:
            i = t.index(a); t = t[:i] + tag + ' ' + t[i:]
    body = ' '.join(p if p.startswith('[') else spoken(p) for p in re.split(r'(\[[^\]]*\])', t) if p.strip())
    return f'[{d}] ' + (f"[{l['cue']}] " if cue and l['cue'] else '') + body


def target(l):
    """The arousal shift this line should have: its family's, tempered by the narrator's restraint and by quiet directions."""
    a = MOODS[l['mood']]['aro']
    if a > 0 and re.search(HUSHED, l['dir'], re.I) and not re.search(r'fierce|fury|rage|urgent', l['dir']): a = min(a, 0.08 if l['mood'] in HOT else 0.02)
    elif a > 0 and 'thought' in l['flags']: a *= 0.75
    return round(a * (0.8 if l['voice'] == 'read' else 1), 3)


def job(l, jid=None, takes=None, **kw):
    m = MOODS[l['mood']]; say = spoken(l['text']); words = len(say.split())
    names = sum(len(n) for n in re.findall(r"[\w'ä-]+", l['text']) if n.split("'")[0] in NAMES or n in NAMES)
    share = names / max(1, len(say))
    need = (0.6 if words <= 2 else 0.75 if words <= 4 else 0.86) - min(0.35, share * 0.6)
    feel = dict(aro=target(l), val=m['val'], emo=m['emo'], avoid=m['avoid'], live=-0.3 if l['mood'] == 'flat' else 0.3)
    if l['voice'] == 'read': feel.update(val=m['val'] * 0.8)
    seed = zlib.crc32((jid or l['key']).encode()) % 100000
    j = dict(id=jid or l['key'], key=l['key'], voice=l['voice'], want=[say, clean(l['text'])], words=words, need=round(max(0.45, need), 2),
             exp=round(max(0.7, len(say) / (12.5 * m['pace'])) + (0.8 if l['cue'] else 0), 2), feel=feel, hot=l['mood'] in HOT,
             takes=takes or [dict(text=script(l), seed=seed), dict(text=script(l), seed=seed + 1, opt={'temperature': 0.9}),
                             dict(text=script(l, f"{m['plain']}, {l['dir']}", cue=False, turns=False), seed=seed + 2, opt={'temperature': 0.85, 'top_p': 0.85}),
                             dict(text=script(l, cue=False, turns=False), seed=seed + 3, opt={'temperature': 0.75, 'top_p': 0.8})])
    # The strongest lines get two readings, and any line that misses its feeling gets another, plainer and stronger.
    if not takes and l['voice'] != 'enum':
        heat = abs(feel['aro'])
        push = dict(text=script(l, f"{m['plain']}, {l['dir']}"), seed=seed + 1)
        if l['mood'] in HOT and l['voice'] != 'read' and heat >= 0.1:
            j.update(min=2, floor=-0.1, extra=1); feel['w'] = 2.0; j['takes'][1] = push
            j['takes'][2] = dict(text=script(l, f"intensely, {m['plain']}", turns=False), seed=seed + 2)
        elif l['mood'] in ('joke', 'tease', 'plead', 'surprise'):
            j.update(floor=-0.1, extra=1); feel['w'] = 1.6; j['takes'][1] = push
            if l['mood'] == 'joke': j.update(min=2, takes=[j['takes'][0], dict(j['takes'][1], text=script(l), opt={}), push, *j['takes'][2:]])
        elif heat >= 0.09: j.update(floor=-0.25, extra=1); feel['w'] = 1.5; j['takes'][1] = push
        elif words <= 3: j.update(min=2, floor=-9)  # a few words are cheap to say twice
        else: j.update(floor=-0.3, extra=1)
    if names: j['lost'] = 12 + min(10, names // 2)
    if l['voice'] == 'enum': j.update(need=0.3, mosmin=0, simmin=0)
    if 'whisper' in l['dir']: j.update(mosmin=1.8, simmin=0.1)
    j.update(kw)
    return j


def assign(jobs, size=6):
    """Keep runs of one voice together so the reference stays cached, and interleave the voices."""
    runs = {}
    for j in sorted(jobs, key=lambda j: j.get('order', 0)):
        j.pop('order', None); runs.setdefault(j['voice'], []).append(j)
    blocks = []
    for v, r in runs.items():
        k = math.ceil(len(r) / size)
        for b in range(k):
            part = r[b * size:(b + 1) * size]
            for j in part: j['w'] = f'{v}{b}'
            blocks.append(((b + 0.5) / k, part))
    return [j for _, part in sorted(blocks, key=lambda x: x[0]) for j in part]


def select(L, f):
    if not f: return L
    want = set(f.split(','))
    return [l for l in L if {l['ch'], l['voice'], l['mood'], l['key'], str(l['i'])} & want]


def record(phase, f='', **kw):
    refs = json.load(open(f'{Q}/refs/refs.json'))
    done = {j['key'] for p in glob.glob(f'{Q}/jobs/*.json') for j in json.load(open(p)) if 'key' in j}
    queue(phase, assign([dict(job(l, **kw), order=l['i']) for l in select(plan(), f) if l['voice'] in refs and l['key'] not in done]))


# ------------------------------------------------------------------ review
def results():
    """key -> list of (job, result, flac) across every phase."""
    R = {}
    for p in sorted(glob.glob(f'{Q}/jobs/*.json')):
        ph = os.path.basename(p)[:-5]
        for j in json.load(open(p)):
            if 'key' not in j: continue
            f = f"{Q}/out/{ph}/{j['id']}"
            if os.path.exists(f + '.json'): R.setdefault(j['key'], []).append((j, json.load(open(f + '.json')), f + '.flac'))
    return R


def take_of(r): return next((t for t in r['takes'] if t['i'] == r['best']), None)


def best(cands, l=None, ref=None):
    good = [(j, r, f) for j, r, f in cands if r['best'] is not None]
    if not good: return None
    # picks.json in the queue, {key: job id}, overrules the scoring for a line
    path = f'{Q}/picks.json'
    if l and os.path.exists(path):
        want = json.load(open(path)).get(l['key'])
        good = [c for c in good if c[0]['id'] == want] or good
    def rank(c):
        t = take_of(c[1])
        return (t['ok'], t['score'] - t.get('feel', 0) + 1.3 * fit(t, l, ref) - 1.5 * len(dropped(l, t)) - 0.8 * min(2, len(garbled(l, t))) - 1.0 * min(2, len(swapped(l, t))) if l else t['score'])
    j, r, f = max(good, key=rank)
    return take_of(r), f, j


def rest(ref): return ref.get('rest', 0.48 + 0.6 * (ref['aro'] - 0.48))
def calm(ref): return ref.get('calm', 0.42 + 0.25 * (ref['val'] - 0.42))


def calibrate(R, refs, L):
    """Move each speaker's resting arousal and valence toward what their takes show."""
    seen = {}
    for l in L:
        for _, r, _ in R.get(l['key'], []):
            for t in r['takes']:
                if t.get('ok') and t['speech'] > 1.5: seen.setdefault(l['voice'], []).append((t['aro'] - target(l), t['val'] - MOODS[l['mood']]['val']))
    for v, xs in seen.items():
        if v not in refs: continue
        w = len(xs) / (len(xs) + 6); a, b = np.median(np.array(xs), axis=0); ref = refs[v]
        ref['rest'], ref['calm'] = float((1 - w) * rest(ref) + w * a), float((1 - w) * calm(ref) + w * b)
    return refs


def fit(t, l, ref):
    """Same judgement as studio.feeling, against the line's own target."""
    m = MOODS[l['mood']]; k = 0.8 if l['voice'] == 'read' else 1
    def off(x, rest, want):
        e = x - (rest + want)
        return abs(e) * (0.3 if abs(want) > 0.03 and e * want > 0 else 1.0 if abs(want) > 0.03 else 0.5)
    s = -min(1.0, max(0, off(t['aro'], rest(ref), target(l)) - 0.03) * 4) - 0.6 * min(1.0, max(0, off(t['val'], calm(ref), m['val'] * k) - 0.04) * 3)
    s += 0.4 * min(1, sum(t['emo'].get(e, 0) for e in m['emo'])) - 0.25 * min(1, sum(t['emo'].get(e, 0) for e in m['avoid']))
    return s + (-0.3 if l['mood'] == 'flat' else 0.3) * min(t['rng'], 12) / 12


def words(t): return re.findall(r"[a-z']+", t.lower().replace('’', "'"))
KNOWN = {w for k, v in NAMES.items() for w in words(k + ' ' + v)} | {'ha', 'ah', 'oh', 'uh', 'um', 'hm', 'hmm', 'huh', 'ooh', 'mr', 'okay', 'alright'}


def dropped(l, t):
    """Ordinary words of the line that the transcript lacks altogether."""
    import difflib
    a, b = words(spoken(l['text'])), words(t['heard'])
    if re.search(r'\d', t['heard']): return []
    out = []
    for op, i, j, x, y in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'delete': out += [w for w in a[i:j] if w not in KNOWN and w not in ('and', 'a')]
    return out


SOUNDS = {'ha', 'haha', 'hah', 'heh', 'ah', 'oh', 'uh', 'um', 'hm', 'hmm', 'mm', 'huh', 'ooh', 'ugh', 'hmph', 'eh', 'aw', 'mmhm'}
SAME = [{'one', 'won'}, {'two', 'too', 'to'}, {'four', 'for'}, {'no', 'know'}, {'right', 'write'}, {'there', 'their'}, {'its', "it's"}, {'your', "you're"}, {'a', 'the'}]


def garbled(l, t):
    """A plainly wrong word at either end of the line, or a stray word beyond them."""
    import difflib
    a, b = words(spoken(l['text'])), words(t['heard'])
    if re.search(r'\d', t['heard']) or not a or not b: return []
    proper = {w for n in re.findall(r"[A-Z][\w']*", clean(l['text'])[1:]) for w in words(n)}
    out = []
    for op, i, j, x, y in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op not in ('replace', 'insert') or (i > 0 and j < len(a)): continue
        p, q = a[i:j], [w for w in b[x:y] if w not in SOUNDS]
        if not q or ''.join(p) == ''.join(q): continue
        if op == 'insert':
            if not l['cue']: out += q
            continue
        if any(w.split("'")[0] in KNOWN or w in proper for w in p) or any(p[0] in s and q[0] in s for s in SAME): continue
        if difflib.SequenceMatcher(None, ''.join(p), ''.join(q)).ratio() < 0.7: out += p
    return out


def swapped(l, t):
    """Ordinary words inside the line that the transcript replaces with something unlike them."""
    import difflib
    a, b = words(spoken(l['text'])), words(t['heard'])
    if re.search(r'\d', t['heard']): return []
    proper = {w for n in re.findall(r"[A-Z][\w']*", clean(l['text'])[1:]) for w in words(n)}
    out = []
    for op, i, j, x, y in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != 'replace' or i == 0 or j == len(a): continue
        p, q = a[i:j], b[x:y]
        if any(w.split("'")[0] in KNOWN or w in proper or w in SOUNDS for w in p) or any(p[0] in s and q[0] in s for s in SAME): continue
        if difflib.SequenceMatcher(None, ''.join(p), ''.join(q)).ratio() <= 0.8: out.append(' '.join(p))
    return out


def weak(l, t, ref):
    if not t: return 'missing'
    if not t['ok']: return t['why']
    if l['voice'] == 'enum': return ''
    want, got, hot, hush = target(l), t['aro'] - rest(ref), l['mood'] in HOT, 'whisper' in l['dir']
    if dropped(l, t): return 'dropped'
    if garbled(l, t): return 'garbled'
    # a joke should sound like one, unless it was written deadpan
    if l['mood'] == 'joke' and t['speech'] > 1.2 and not re.search(r'deadpan|dry|wry|sarcas|prim|light', l['dir']) and t['emo'].get('happy', 0) < 0.2 and t['val'] - calm(ref) < 0.06: return 'unamused'
    if t['speech'] > 1.2 and abs(want) >= 0.1 and not any(t['emo'].get(e, 0) > 0.5 for e in MOODS[l['mood']]['emo']):
        if got / want < 0.25: return 'underplayed'
    if t['speech'] > 1.5 and want <= 0.03 and got - want > 0.2: return 'overplayed'
    if t['speech'] > 3 and l['mood'] not in ('flat', 'dry', 'cold', 'calm', 'sad', 'weary', 'wistful', 'mystery') and t['rng'] < 3.5: return 'monotone'
    if not hush and not l['cue'] and t['mos'] < ((2.7 if hot else 3.2) if t['speech'] > 2 else 2.95 if t['speech'] > 1.0 else 2.4 if t['speech'] > 0.6 else 0): return 'rough'
    if not hush and not hot and t['speech'] > 2.5 and t['sim'] < 0.45: return 'drift'
    if not hush and not hot and t['speech'] > 0.9 and t['sim'] < 0.25: return 'drift'
    return ''


def review(show=True):
    R = results(); L = plan(); refs = calibrate(R, json.load(open(f'{Q}/refs/refs.json')), L); out = []
    for l in L:
        if l['key'] not in R: continue
        ref = refs[l['voice']]; b = best(R[l['key']], l, ref); t = b[0] if b else None
        w = weak(l, t, ref)
        if w:
            out.append((l, w, len(R[l['key']])))
            if show: print(f"{l['i']:3} {l['voice']:9} {l['mood']:8} {w:12} " + (f"dA={t['aro'] - rest(ref):+.2f} sim={t['sim']} mos={t['mos']} [{l['dir']}] {l['text'][:70]} | {t['heard'][:70]}" if t else ''))
    if show: print(len(out), 'weak of', len(R))
    return out


def retake(phase, limit=400, only=''):
    """only: reasons or line numbers, comma separated."""
    jobs = []; pick = only.split(',') if only else []
    # retakes queue as d-* phases: delivery gets one more chance, wrong words two
    queued, waiting = set(), set()
    for p in glob.glob(f'{Q}/jobs/d-*.json'):
        for j in json.load(open(p)):
            queued.add(j['key'])
            if not os.path.exists(f"{Q}/out/{os.path.basename(p)[:-5]}/{j['id']}.json"): waiting.add(j['key'])
    W = [w for w in review(False) if w[2] < 3 and w[0]['key'] not in waiting and (not pick or str(w[0]['i']) in pick or any(o in w[1] for o in pick))
         and (w[0]['key'] not in queued or w[1] not in ('underplayed', 'unamused', 'overplayed', 'monotone', 'rough', 'drift'))]
    W += [(l, 'asked', 5) for l in plan() if str(l['i']) in pick and l['key'] not in {w[0]['key'] for w in W}]
    W.sort(key=lambda w: (w[1] in ('underplayed', 'unamused', 'overplayed', 'monotone', 'rough', 'drift'), -abs(MOODS[w[0]['mood']]['aro'])))
    for l, w, n in W[:limit]:
        m = MOODS[l['mood']]; jid = f"{l['key']}r{n}"; s = zlib.crc32(jid.encode()) % 100000
        first = f"intensely, {l['dir']}" if w in ('underplayed', 'monotone') and target(l) > 0 else f"more expressively, {l['dir']}" if w in ('underplayed', 'monotone') else f"calmly and quietly, {l['dir']}" if w == 'overplayed' else f"amused, with a smile in the voice, {l['dir']}" if w == 'unamused' else l['dir']
        second = f"{m['plain']}, {l['dir']}" if w in ('underplayed', 'unamused', 'overplayed', 'monotone') else l['dir']
        takes = [dict(text=script(l, first), seed=s), dict(text=script(l, second, cue=False, turns=False), seed=s + 1, opt={'temperature': 0.9}),
                 dict(text=script(l, m['plain'], cue=False, turns=False), seed=s + 2, opt={'temperature': 0.85})]
        if w in ('dropped', 'garbled'):  # hold the opening word apart so that it is not swallowed
            takes[1]['text'] = re.sub(r'^(\[[^\]]*\] )(\w+)[?.] ', r'\1\2... ', takes[1]['text'])
            takes[2]['text'] = script(l, l['dir'] + ', clearly articulated', cue=False, turns=False)
        j = job(l, jid, takes, min=2); j['feel']['w'] = 1.5
        jobs.append(dict(j, order=l['i']))
    queue(phase, assign(jobs))


# ------------------------------------------------------------------ pack
def pack():
    import master
    R = results(); refs = calibrate(R, json.load(open(f'{Q}/refs/refs.json')), plan())
    out = os.path.join(GAME, 'assets/voice'); os.makedirs(out, exist_ok=True); os.makedirs(WORK + '/final', exist_ok=True)

    def one(l):
        b = best(R.get(l['key'], []), l, refs.get(l['voice']))
        if not b: print('MISSING', l['i'], l['text']); return None
        a, sr = sf.read(b[1], dtype='float32')
        m = MOODS[l['mood']]
        db = m['db'] * (0.6 if l['voice'] == 'read' else 1) - (2 if 'hush' in l['flags'] else 0) - (1 if 'thought' in l['flags'] else 0)
        y = master.master(master.tidy(a, sr, 'cut' in l['flags']), CAST[l['voice']]['fx'], l['flags'], db)
        sf.write(f"{WORK}/final/{l['key']}.wav", y, master.SR)
        return l, master.mp3(y), int(len(y) / master.SR * 1000)
    with ThreadPoolExecutor(4) as ex: done = [r for r in ex.map(one, plan()) if r]
    packs = {}
    for r in done: packs.setdefault(r[0]['ch'], []).append(r)
    index = {}
    for ch, items in packs.items():
        blob, idx = [], {}
        off = 0
        for l, data, ms in items:
            mood = AURA.get(l['mood'], '') if l['voice'] in DRONES else (FACE.get(l['mood'], '') + ' ' + MANNER.get(l['mood'], '')).rstrip()
            idx[l['key']] = [off, len(data), ms] + ([mood] if mood and l['who'] not in ('read', 'narr', 'think') else [])
            blob.append(data); off += len(data)
        open(f'{out}/{ch}.bin', 'wb').write(b''.join(blob)); index[ch] = idx
    body = ',\n'.join(f'  {ch}: ' + json.dumps(idx, separators=(',', ':')) for ch, idx in index.items())
    open(os.path.join(GAME, 'js/voice-index.js'), 'w').write('// Generated by tests/player-of-games/voice/produce.py: chapter -> line -> [offset, bytes, ms, mood].\nexport const VOICES = {\n' + body + ',\n};\n')
    print(len(done), 'lines,', round(sum(len(d) for _, d, _ in done) / 1e6, 1), 'MB,', round(sum(ms for *_, ms in done) / 60000, 1), 'min')


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'audition': audition(args)
    elif cmd == 'choose': choose([a for a in args if '=' in a], [a for a in args if '=' not in a] or None)
    elif cmd == 'record': record(*args)
    elif cmd == 'review': review()
    elif cmd == 'retake': retake(args[0], int(args[1]) if len(args) > 1 else 400, args[2] if len(args) > 2 else '')
    elif cmd == 'pack': pack()
    elif cmd == 'plan':
        for l in select(plan(), args[0] if args else ''): print(l['i'], l['voice'], script(l))
