"""Turns the compiled script into recording jobs for studio.py.
  node ../compile.mjs --lines lines.json
  python direct.py lines.json QUEUE PHASE WORKERS [chapters or voices...]

Each line's emotion becomes a style direction for Drama 3, unless the script or direction.txt gives
its own acting note. A note written "first, then second" changes delivery partway through. Later takes retry with another seed, a steadier sampler, and finally a plainer direction."""
import json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
# script emotion -> mood
EMO = {'awe': 'wonder', 'grave': 'solemn', 'shock': 'surprise', 'plain': 'calm'}
# part -> voice
VOICE = {'montgomery': 'thug', 'dinkowski': 'dinky', 'chapman': 'lawyer', 'cook': 'woman', 'gray': 'laz', 'duke': 'crowd', 'trader': 'soldier',
         'lieutenant': 'officer', 'chaddock': 'lawyer', 'hustler': 'clyde', 'recruit': 'crowd', 'schultz': 'soldier'}
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[breathing hard]', 'hm': '[scoffs]', 'cough': '[coughs]', 'um': '[hesitates]', 'groan': '[groans]'}
SAY = [(r'83M2742', 'eighty-three M, twenty-seven forty-two'), (r'1,001', 'a thousand and one'), (r'341,640', 'three hundred forty-one thousand, six hundred forty'),
       (r'2 August 1926', 'the second of August, nineteen twenty-six'), (r'7 November 1918', 'the seventh of November, nineteen eighteen'),
       (r'1873', 'eighteen seventy-three'), (r'2136', 'twenty-one thirty-six'), (r'1914', 'nineteen fourteen'), (r'1918', 'nineteen eighteen'), (r'\bDr\.', 'Doctor'), (r'Heimenz', 'Hymens'),
       (r'4272', 'forty-two seventy-two'), (r'1916', 'nineteen sixteen'), (r'1917', 'nineteen seventeen'), (r'1919', 'nineteen nineteen'), (r'1929', 'nineteen twenty-nine'),
       (r'1912', 'nineteen twelve'), (r'2100', 'twenty-one hundred'),        (r'Reiber', 'Ryber'), (r'Torheim', 'Tor-hime'), (r'Dinkowski', 'Dinkofsky'), (r'Andy J\.', 'Andy Jay'), (r'Hmph', 'Humph'), (r'n-space', 'N space'), (r'Model T', 'Model Tee'),
       (r'Thermopylae', 'Thermopylae'), (r'Giddap', 'Giddy up'), (r'\bTeena\b', 'Tina'), (r'Forty-Fifth', 'forty-fifth')]
MANNER = {'think': 'muttering to himself, an inner thought', 'gray': 'distant, hollow and dreamlike', 'radio': 'a remembered voice, gentle and far away',
          'buck': 'slow and plodding like a talking mule', 'dave': 'slow, lazy drawl', 'minerva': 'serene and graceful'}
PACE = {'buck': 1.5, 'dave': 1.2, 'gray': 1.2, 'gramp': 1.05}
FOREIGN = re.compile(r'Scheherazade|Ryber|Tor-hime|Dinkofsky|Thermopylae|Secundus|Tertius|Arabelle|Canaveral|Galahad|lopers?|Lopers?|Boondock|Macdougal|Chaddock|Zaccur|Bronson|Funston|Valhalla|Libby|Humph|Giddy|Ishtar|Athene|Parthenon|triceratops|flophouse|Weatheral|Tem\b|Gramp|Andy Jay|Model Tee|Hymens|Lafe|Lenox')


def _directions():
    out = []
    for r in open(os.path.join(HERE, 'direction.txt'), encoding='utf-8'):
        if r.strip() and not r.startswith('#'):
            k, d = r.rsplit(' | ', 1); out.append((k.strip(), d.strip()))
    return out


DIRECTED = _directions()
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{])')


def norm(l):
    """A compiled line in the shape the director and retakes use."""
    if 'v' in l: return l
    return {'v': l['id'], 'w': l['w'], 'm': EMO.get(l['e'], l['e']), 't': l['x'], 'say': l.get('say', l['x']), 'note': l.get('note') or next((d for k, d in DIRECTED if l['x'].startswith(k)), ''), 'fx': l.get('fx', ''), 'n': l.get('n', 0), 'ch': l['ch']}


def book(path):
    out = {}
    for l in json.load(open(path)): out.setdefault(str(l['ch']), []).append(norm(l))
    return out


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return re.sub(r'\.\.\.\s+(?=[A-Z])', '. ', t).replace('...', ', ').replace(' ,', ',')


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)
def lead(note, t): return f'[{note}] {sounds(t)}'


def direction(l):
    note = l['note'] or MOODS[l['m']]['dir']
    if l.get('n') and l['m'] in ('calm', 'wry', 'warm', 'solemn', 'wonder', 'sad', 'tense', 'proud', 'joke'): note = 'storytelling, ' + note
    c = MANNER.get(l['w']) or MANNER.get({'mind': 'think', 'radio': 'radio'}.get(l.get('fx')))
    return f'{note}, {c}' if c else note


def script(l):
    t, note = spoken(l['say']), direction(l)
    parts, sents = re.split(r',? then(?=[ @]) ?', note, maxsplit=1), SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
        if parts[1].startswith('@'):
            at, parts[1] = parts[1][1:].split(' ', 1); k = next(i for i, x in enumerate(sents) if i and x.startswith(at))
        c = MANNER.get(l['w']) or MANNER.get({'mind': 'think', 'radio': 'radio'}.get(l.get('fx')))
        second = parts[1][:-len(c) - 2] if c and parts[1].endswith(', ' + c) else parts[1]
        return f"{lead(parts[0], ' '.join(sents[:k]))} {lead(second, ' '.join(sents[k:]))}"
    return lead(note, t)


def job(l, refs, salt=0):
    m = MOODS[l['m']]; who = l['w']; v = VOICE.get(who, who); r = refs.get(v, {})
    t = spoken(l['say']); plain = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(plain.split())
    exp = (0.35 + len(plain) / 14.5) * m['pace'] * PACE.get(who, 1) + 0.8 * t.count('{')
    feel = {'emo': m['emo']}
    for k in ('aro', 'val'):
        if k in m: feel[k] = round(m[k] * 0.7 + r.get(k, m[k]) * 0.3, 3)
    if l['m'] not in ('cold', 'hushed', 'weary', 'wry'): feel['live'] = 1
    if l.get('n'): feel.pop('aro', None)
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    text = script(l)
    j = {'id': l['v'], 'voice': v, 'who': who, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': feel,
         'takes': [{'text': text, 'seed': s}, {'text': text, 'seed': s + 1, 'opt': {'temperature': 0.85}},
                   {'text': lead(m['dir'], plain), 'seed': s + 2, 'opt': {'temperature': 0.8, 'top_p': 0.85}},
                   {'text': lead(MOODS['calm']['dir'], plain), 'seed': s + 3, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]}
    if FOREIGN.search(t): j['need'] = 0.5 if n <= 3 else 0.72
    if who == 'buck': j['need'] = 0.3; j['mosmin'] = 1.5; j['simmin'] = 0.2
    if l['m'] in ('hushed', 'angry', 'fear', 'grief', 'urgent', 'fierce', 'pain') or who in ('gray',):
        j['mosmin'] = 2.0; j['simmin'] = 0.25
    if n <= 3: j['simmin'] = 0.0; j['mosmin'] = 0.0
    if m.get('peak') and n > 3 and who != 'buck': j['floor'] = -0.45
    return j


def queue(jobs, workers):
    """Keep each voice together so its reference is prepared once, and balance the load."""
    load = [0.0] * workers; by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    cost = lambda j: 12 + 6 * j['exp'] * (1.4 if 'floor' in j else 1.15)
    chunks = [js[i:i + 8] for js in by.values() for i in range(0, len(js), 8)]
    for c in sorted(chunks, key=lambda c: -sum(map(cost, c))):
        w = load.index(min(load)); load[w] += sum(map(cost, c))
        for j in c: j['w'] = w
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


if __name__ == '__main__':
    B, q, phase, workers = book(sys.argv[1]), sys.argv[2], sys.argv[3], int(sys.argv[4])
    only = set(sys.argv[5:]); refs = json.load(open(f'{q}/refs/refs.json')); seen = set(); jobs = []
    import glob
    for pf in glob.glob(f'{q}/jobs/*.json'): seen |= {j['id'] for j in json.load(open(pf))}
    for c in sorted(B, key=int):
        for l in B[c]:
            v = VOICE.get(l['w'], l['w'])
            if l['v'] in seen or v not in refs or (only and c not in only and v not in only): continue
            seen.add(l['v']); jobs.append(job(l, refs))
    jobs = queue(jobs, workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')
