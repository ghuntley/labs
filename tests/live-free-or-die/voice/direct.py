"""Turns the directed script into recording batches, and later picks the best take of each line.
  node ../story/compile.mjs lines.json
  python direct.py queue lines.json QUEUE PHASE [--only voice,voice] [--chapters 1,2]
  python direct.py again lines.json QUEUE PHASE [id,id,... SALT]
  python direct.py pick lines.json QUEUE DEST
  python direct.py mend lines.json QUEUE DEST PHASE SALT   fresh readings for lines that went astray
Takes are recorded with Fish Audio Drama 3 and measured for words, voice and feeling; judge.py weighs them."""
import glob, json, os, re, sys, tarfile, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from moods import MOODS
from judge import judge, drift

SOUND = {'laugh': '[laughs]', 'chuckle': '[chuckles]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'scoff': '[scoffs]',
         'groan': '[groans]', 'cough': '[coughs]', 'breath': '[exhales]'}
SAY = [(r'4038', 'forty thirty-eight'), (r'359', 'three fifty-nine'), (r'\bSAPL\b', 'sapple'), (r'\bLFD\b', 'L F D'), (r'\bVDA\b', 'V D A'), (r'\bUNG\b', 'ung'), (r'\bAIs\b', 'A.I.s'), (r'\bAI\b', 'A.I.'),
       (r'\bMIT\b', 'M I T'), (r'\bCDC\b', 'C D C'), (r'\bNASA\b', 'Nasa'), (r'\bID\b', 'I.D.'), (r'\bDA\b', 'D A'),
       (r'Grtul', 'Gurtul'), (r'Glatun', 'Glatoon'), (r'Wathaet', 'Wathay'), (r'Glalkod', 'Glalkod'), (r'Haselbauer', 'Hazelbauer'),
       (r'Kagongwe', 'Kagongway'), (r'Riang', 'Reeang'), (r'Hetuncha', 'Hetuncha'), (r'Athelkau', 'Athelkow'), (r'Gudrum', 'Goodrum'),
       (r'TradeHard', 'Trade Hard'), (r'satpak', 'sat pack'), (r'Thermopylae', 'Thermopilee'), (r'Ilius', 'Illius'),
       (r'Steren', 'Sterren'), (r'\bDiw\b', 'Deo'), (r'Ghoz', 'Goze'), (r'Rayl', 'Rail'), (r'Shmirg', 'Shmurg'), (r'Rirgo', 'Reergo'),
       (r'Glatuli', 'Glatooli'), (r'Calar', 'Kalar'), (r'Apophis', 'Apawfis'), (r'Eridani', 'Eridanny'), (r'ayup', 'ay-yup'),
       (r'Fabet', 'Fabbet'), (r'Kolu', 'Kohloo'), (r'Cori\b', 'Corey'), (r'Isna', 'Issna'), (r'Koch', 'Coke'),
       (r'Xanadu', 'Zanadoo'), (r'Rangora', 'Rangora'), (r'Horvath', 'Horvath'), (r'petawatt', 'petta-watt'), (r'terawatt', 'terra-watt'),
       (r'Niazgol', 'Nee-azgol'), (r'Fallalor', 'Fallalore'), (r'Andrilae', 'Andrilye'), (r'Onderil', 'Onderill'), (r'Limaror', 'Limarore')]
NAMES = re.compile(r'Grtul|Glatun|Wathaet|Glalkod|Haselbauer|Kagongwe|Riang|Hetuncha|Athelkau|Gudrum|Thermopylae|Ilius|Steren|Diw|Ghoz|Shmirg|Rirgo|Glatuli|Apophis|Eridani|ayup|Fabet|Kolu|Isna|Niazgol|Fallalor|Andrilae|Onderil|Limaror|Hurin|Rangora|Drath|Gorku|Granadica|SAPL|Moriah|Spuler|Cranshaw|Asaro|Kinyon|Ilium|Huntsville|4038|359')
MANNER = {'think': 'inner thought, private and close', 'n': 'storytelling narration', 'horvath': 'cold inhuman menace', 'htech': 'clipped alien monotone',
          'grtul': 'serene and otherworldly', 'bot': 'flat robotic delivery', 'term': 'flat robotic delivery', 'monkey': 'flat robotic delivery'}
PACE = {'has': 1.2, 'shmirg': 1.2, 'door': 1.2, 'n': 1.05, 'gorku': 1.08, 'audler': 1.1, 'grtul': 1.1, 'horvath': 1.1, 'cori': 0.92, 'saenc': 0.92}
LOUD = re.compile(r'roar|shout|bellow|scream|yell')
HUSH = re.compile(r'whisper')
# Exclamation marks drive the model up an octave or more, so held-back readings drop them.
LOW = 'keeping the voice low and grounded'
TAME = [(r'bellowing|shouting over noise|shouting across the hills|breathless roar|defiant shout', 'forceful and defiant'), (r'furious|theatrical rage for alien ears', 'angry'),
        (r'squeaking', 'startled'), (r'hearty and booming', 'hearty'), (r'blurting gleefully', 'gleeful'), (r'blurting out', 'eager'), (r'overacting', 'flustered')]
ODD = {'horvath', 'cori', 'saenc', 'quebec', 'scotsman', 'heinsch'}


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def soften(t): return re.sub(r'\?!|!\?', '?', t).replace('!', '.')


def tame(note):
    for a, b in TAME: note = re.sub(a, b, note)
    return note


def job(l, salt=0):
    m = MOODS[l['m']]; who = l['w']; v = l['voice']
    t = spoken(l['say']); plain = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(plain.split()); snd = t.count('{')
    acted = re.sub(r'\{([a-z]+)\}', lambda k: SOUND[k.group(1)], t)
    note = l['note'] or m['dir']
    if l['note'] and len(note) < 14: note = f"{m['dir']}, {note}"
    man = MANNER.get(who)
    if man and man.split()[0] not in note: note = f'{note}, {man}'
    if l['m'] == 'whisper': acted = f'<whisper>{acted}</whisper>'
    loud = bool(LOUD.search(note)); hush = l['m'] != 'whisper' and bool(HUSH.search(note))
    hot = bool(m['hot']) or loud or l['m'] == 'command' or (plain.endswith('!') and l['m'] not in ('whisper', 'flat'))
    turn = re.split(r',? then ', note, maxsplit=1)
    sents = re.split(r'(?<=[.!?])\s+', acted)
    D = lambda d, x=acted: f'Direction: {d}. Line: {x}'
    B = lambda d, x=acted: f'[{d}] {x}'
    first = D(note)
    if len(turn) == 2 and len(sents) > 1:
        k = max(1, len(sents) // 2); first = f"{B(turn[0], ' '.join(sents[:k]))} {B(turn[1], ' '.join(sents[k:]))}"
    s = zlib.crc32(l['v'].encode()) % 900000 + salt * 7919
    calm, easy = (acted, plain) if l['m'] == 'whisper' else (soften(acted), soften(plain))
    mild = D(f"{m['mild']}, restrained, in a natural speaking voice", calm); strong = D(f"{note}, {m['dir']}" if l['note'] else f"very {m['dir']}")
    # The model tends to overplay forceful lines, so one of the first takes is held back.
    second = {'text': B(note), 'seed': s + 1, 'temp': 0.9}
    if l['m'] in ('awe', 'tipsy', 'annoy', 'confuse', 'nervous', 'tense', 'scorn'): second = {'text': D(f"{m['mild']}, {l['note']}" if l['note'] and not loud else f"{m['mild']}, with feeling"), 'seed': s + 1, 'temp': 0.85, 'top_p': 0.85}
    if hot and not hush:
        own = tame(note); both = own if m['dir'] in own else f"{own}, {m['dir']}"
        if '!' in plain: first = D(f"{m['mild']}, {tame(l['note'])}" if l['note'] else f"{m['mild']}, with feeling")
        if n <= 2: calm, easy = acted, plain  # very short lines read flat tend to stray
        second = {'text': D(f'{both}, with restraint', calm) if '!' in plain and n > 2 else D(f"{m['mild']}, {tame(l['note'])}" if l['note'] else f"{m['mild']}, with feeling"), 'seed': s + 1, 'temp': 0.85, 'top_p': 0.85}
        if n <= 2 and '!' in plain: second['text'] = B(m['mild'])
        strong = D(f'{both}, intense but controlled', calm); mild = D(f"{m['mild']}, with restraint" if n > 2 else m['mild'], calm)
    takes = [{'text': first, 'seed': s, 'temp': 0.85, 'top_p': 0.85}, second,
             {'text': strong, 'mild': mild, 'seed': s + 2, 'temp': 0.9}, {'text': D(tame(note), calm), 'mild': mild, 'seed': s + 3, 'temp': 0.85, 'top_p': 0.85},
             {'text': B(m['dir'], easy), 'mild': D(f"{m['mild']}, restrained, in a natural speaking voice" if n > 2 else m['mild'], easy), 'seed': s + 4, 'temp': 0.85, 'top_p': 0.85},
             {'text': D(m['mild'], easy), 'seed': s + 5, 'temp': 0.8, 'top_p': 0.8}, {'text': B(m['mild'], easy), 'seed': s + 6, 'temp': 0.8, 'top_p': 0.8}]
    k = 0.6 if who == 'n' else 1.0
    aim = {'aro': round(m['aro'] * k, 3), 'val': round(m['val'] * k, 3), 'emo': m['emo'], 'avoid': m['avoid']}
    if l['m'] == 'flat': aim['live'] = 0.0
    exp = (0.4 + len(plain) / 14.0) * m['pace'] * PACE.get(who, 1)
    j = {'id': l['v'], 'voice': v, 'who': who, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'aim': aim,
         'takes': takes, 'least': 3 if l.get('key') else 2, 'floor': -0.2 if l.get('key') else -0.5, 'more': 1, 'rounds': 2}
    if hot: j['hot'] = 1
    if m['soft'] or hush: j['soft'] = 1
    if snd: j['extra'] = 1.0 * snd
    if NAMES.search(l['t']): j['need'] = 0.5 if n <= 3 else 0.65 if n <= 6 else 0.78; j['edge'] = 10; j['lost'] = 16
    if v in ODD: j['mosmin'] = 1.8 if n > 3 else 0.0; j['simmin'] = 0.2 if n > 3 else 0.0
    return j


def again(book, q, phase, ids=None, salt=0):
    """Rewrites lines not yet recorded, or queues chosen lines once more."""
    L = {l['v']: l for c in book.values() for l in c}
    def save(p, B): json.dump(B, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    if ids:
        jobs = [job(L[i], salt) for i in ids]
        k = len(glob.glob(f'{q}/batch/{phase}_*.json'))
        for i, b in enumerate(batches(jobs)): save(f'{q}/batch/{phase}_{k + i:03d}.json', {'lines': b, 'keep': 2, 'cfg': {'cap': 1280, 'lanes': 20}})
        print(len(jobs), 'lines queued again'); return
    n = 0
    for f in sorted(glob.glob(f'{q}/batch/{phase}_*.json')):
        if os.path.exists(f"{q}/done/{os.path.basename(f)[:-5]}.claim"): continue
        B = json.load(open(f)); B['lines'] = [job(L[j['id']]) for j in B['lines']]; n += len(B['lines']); save(f, B)
    print(n, 'lines redirected')


def batches(jobs, size=90):
    """Voices stay together so each reference is prepared once per batch."""
    jobs = sorted(jobs, key=lambda j: j['voice']); out, cur, c = [], [], 0
    for j in jobs:
        cur.append(j); c += j['least']
        if c >= size: out.append(cur); cur, c = [], 0
    if cur:
        if out and c < size / 3: out[-1] += cur
        else: out.append(cur)
    return out


def queue(book, q, phase, only=None, chapters=None):
    refs = json.load(open(f'{q}/refs/refs.json')); seen = set(); jobs = []
    for f in glob.glob(f'{q}/batch/*.json'): seen |= {j['id'] for j in json.load(open(f))['lines']}
    for c in sorted(book, key=int):
        if chapters and c not in chapters: continue
        for l in book[c]:
            if l['v'] in seen or l['voice'] not in refs or (only and l['voice'] not in only): continue
            seen.add(l['v']); jobs.append(job(l))
    for i, b in enumerate(batches(jobs)):
        p = f'{q}/batch/{phase}_{i:03d}.json'; json.dump({'lines': b, 'keep': 1, 'cfg': {'cap': 1280, 'lanes': 20}}, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes queued')


QUIET = re.compile(r'hush|quiet|\blow\b|cautious|steady|muffled|restrained|privately|inwardly|mutter')


def astray(j, t, r):
    """Why the best take of a line deserves another attempt."""
    if j.get('soft'): return '' if t['ok'] else 'bad'
    st, tiny = drift(t, r), t['speech'] < 1.6
    if st > 13.5 or t['aro'] > 0.95: return 'high'
    if not t['ok']: return 'bad'
    if not tiny and not j.get('extra') and (t['mos'] < (2.9 if j['voice'] not in ODD else 2.2) or (t['speech'] > 2.5 and t['sim'] < 0.33)): return 'rough'
    if not tiny and j['who'] != 'n' and j['mood'] != 'flat' and t['feel'] < -0.45: return 'off'
    return ''


def mend(book, q, dest, phase, salt=1):
    """Queues fresh readings chosen against what went wrong."""
    L = {l['v']: l for c in book.values() for l in c}; R = json.load(open(f'{q}/refs/refs.json'))
    pins = json.load(open(f'{q}/pins.json')) if os.path.exists(f'{q}/pins.json') else {}
    tried = {j['id'] for f in glob.glob(f'{q}/batch/{phase}_*.json') for j in json.load(open(f))['lines']}
    jobs, why = [], {}
    for v, t in sorted(pick(book, q, dest).items()):
        if v in pins or v in tried: continue
        l = L[v]; j = job(l, salt); r = R[j['voice']]; w = astray(j, t, r)
        if not w or (w == 'off' and QUIET.search(l['note'] or '')): continue
        why[w] = why.get(w, 0) + 1; m = MOODS[l['m']]
        acted = re.sub(r'\{([a-z]+)\}', lambda k: SOUND[k.group(1)], spoken(l['say'])); plain = re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip()
        own = tame(l['note']) if l['note'] else m['dir']; both = own if m['dir'] in own else f"{own}, {m['dir']}"
        D = lambda d, x=acted: f'Direction: {d}. Line: {x}'
        under = t['aro'] - r.get('aro', 0.5) < j['aim']['aro']
        if j.get('soft'): reads = [k['text'] for k in j['takes'][:3]]
        elif w == 'off' and under and drift(t, r) < 8: reads = [D(f'{both}, with more feeling'), f'[{both}, intensely] {acted}', D(f"very {m['dir']}")]
        elif j['words'] <= 2: reads = [f"[{m['mild']}] {acted}", D(m['mild']), f"[{m['mild']}, with restraint] {plain}"]
        elif w in ('high', 'off'): reads = [D(f'{both}, with restraint', soften(acted)), D(f"{m['mild']}, with feeling", soften(acted)), D(f'{both}, {LOW}', soften(plain))]
        else: reads = [D(f'{both}, natural and clear', soften(acted)), D(m['mild'], soften(plain)), f"[{m['mild']}] {soften(plain)}"]
        s = j['takes'][0]['seed'] + 50
        j['takes'] = [{'text': x, 'seed': s + i, 'temp': 0.85, 'top_p': 0.85} for i, x in enumerate(reads)] + [{'text': reads[1], 'seed': s + 3, 'temp': 0.8, 'top_p': 0.8}]
        j.update(least=3, more=0, rounds=1); jobs.append(j)
    k = len(glob.glob(f'{q}/batch/{phase}_*.json'))
    for i, b in enumerate(batches(jobs)):
        p = f'{q}/batch/{phase}_{k + i:03d}.json'; json.dump({'lines': b, 'keep': 2, 'cfg': {'cap': 1280, 'lanes': 20}}, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(len(jobs), 'lines queued again', why)


def pick(book, q, dest, cache=os.environ.get('LFD_TAKES', '/tmp/lf/takes')):
    os.makedirs(dest, exist_ok=True); os.makedirs(cache, exist_ok=True)
    for f in sorted(glob.glob(f'{q}/done/*.tar')):
        mark = f'{cache}/.{os.path.basename(f)}'
        if os.path.exists(mark): continue
        with tarfile.open(f) as t:
            for m in t.getmembers():
                if m.name.endswith('log.jsonl'): m.name = m.name.replace('log.jsonl', os.path.basename(f) + '.jsonl')
                t.extract(m, cache, filter='data')
        open(mark, 'w').close()
    best = {}; R = json.load(open(f'{q}/refs/refs.json'))
    J = {l['v']: job(l) for c in book.values() for l in c}
    for f in glob.glob(f'{cache}/*/*.jsonl'):
        d = os.path.dirname(f)
        for row in list(open(f))[1:]:
            r = json.loads(row); j = J.get(r['id'])
            for t in r['takes']:
                p = f"{d}/{r['id']}.{t['i']}.flac"
                if j and 'aro' in t: t['score'], t['ok'], t['why'] = judge(t, j, R[j['voice']])  # every round by the same rules
                if os.path.exists(p) and (r['id'] not in best or (t['ok'], t['score']) > best[r['id']][0]): best[r['id']] = ((t['ok'], t['score']), p, t)
    pins = f'{q}/pins.json'  # {id: 'batch/id.take.flac'} chosen by hand
    for v, p in (json.load(open(pins)) if os.path.exists(pins) else {}).items():
        for f in glob.glob(f"{cache}/{p.split('/')[0]}/*.jsonl"):
            for row in list(open(f))[1:]:
                r = json.loads(row)
                for t in r['takes']:
                    if f"{r['id']}.{t['i']}.flac" == p.split('/')[1]:
                        if v in J: t['score'], t['ok'], t['why'] = judge(t, J[v], R[J[v]['voice']])
                        best[v] = ((True, 99), f'{cache}/{p}', t)
    want = {l['v'] for c in book.values() for l in c}; rep = {}
    for v in want & set(best):
        _, p, t = best[v]; o = f'{dest}/{v}.flac'
        if os.path.lexists(o): os.remove(o)
        os.symlink(p, o); rep[v] = {k: x for k, x in t.items() if k != 'vp'}
    json.dump(rep, open(f'{dest}/report.json', 'w'))
    R = list(rep.values())
    if R: print(f"{len(R)}/{len(want)} lines, {sum(r['ok'] for r in R)} clean, mos {sum(r['mos'] for r in R) / len(R):.2f}, acc {sum(r['acc'] for r in R) / len(R):.3f}")
    return rep


if __name__ == '__main__':
    a = sys.argv; book = json.load(open(a[2]))
    opt = lambda k: set(a[a.index(k) + 1].split(',')) if k in a else None
    if a[1] == 'again': again(book, a[3], a[4], a[5].split(',') if len(a) > 5 else None, int(a[6]) if len(a) > 6 else 1)
    elif a[1] == 'mend': mend(book, a[3], a[4], a[5], int(a[6]) if len(a) > 6 else 1)
    elif a[1] == 'queue': queue(book, a[3], a[4], opt('--only'), opt('--chapters'))
    else: pick(book, a[3], a[4])
