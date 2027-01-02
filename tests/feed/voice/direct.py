"""Turns the script into directed recording jobs for studio.py.
  node ../compile.mjs --lines lines.json
  python direct.py lines.json QUEUE PHASE WORKERS [episodes...]
Every line gets an acting direction built from its mood, its own note, the speaker's manner and
whether it is narration, speech, m-chat, a broadcast or a recording."""
import glob, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[takes a breath]', 'hm': '[scoffs]', 'cough': '[coughs]', 'um': '[hesitates]'}
SAY = [(r'DelGlacey', 'Del Glacey'), (r'\bXE\b', 'X E'), (r'\bGT\b', 'G T'), (r'\bBASIC\b', 'Basic'), (r'ChatterPro', 'Chatter Pro'),
       (r'FeedTech', 'Feed Tech'), (r'\bfuguing\b', 'fugue-ing'), (r'\bfeedware\b', 'feed ware'), (r'\bBeefquake\b', 'Beef Quake')]
ODD = re.compile(r'Glacey|Laputa|Quendy|Loga|Calista|Hemmacher|picayune|purulent|fugue|flibbertigance|snorkelwhim|Creville|Swarp|Gryphon|Fortran|Dynacorp|Durn')
# How each character carries a line.
MANNER = {'titus': 'casual teenage guy', 'violet': 'quick, articulate and sincere', 'link': 'lazy rich-kid drawl', 'marty': 'rowdy and hyper',
          'calista': 'haughty mean-girl coolness', 'loga': 'bubbly and dramatic', 'quendy': 'anxious and eager to please', 'dad': 'blustery dad trying to sound young',
          'mom': 'fussy suburban mom', 'bro': 'bratty little kid', 'durn': 'precise, eccentric professor', 'hacker': 'ragged old prophet',
          'nina': 'synthetic customer-service cheer', 'prez': 'pompous politician', 'toon': 'cartoon character', 'nudge': 'hushed and uncanny'}
CHANNEL = {'n': 'telling the story in first person, intimate voiceover', 'chat': 'close and conversational, as if thinking it to a friend',
           'mem': 'intimate, confiding in a private recording', 'feed': ''}
PACE = {'durn': 1.12, 'old': 1.15, 'hacker': 1.1, 'nudge': 1.15, 'link': 1.05, 'marty': 0.95}
HARD = ('whisper', 'angry', 'fear', 'grief', 'plead', 'urgent', 'doom', 'hype', 'lull', 'daze')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return re.sub(r'\s+', ' ', t).strip()


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def direction(l):
    m = MOODS[l['m']]; base = l['note'] or m['dir']
    if l['note'] and len(l['note'].split()) < 4: base = f"{l['note']}, {m['dir']}"
    extra = CHANNEL.get(l['fx']) if l['fx'] in ('n', 'mem') else MANNER.get(l['w']) if not l['note'] else CHANNEL.get(l['fx'], '')
    if l['w'] in ('nina', 'toon', 'hacker', 'durn') and l['fx'] != 'n': extra = MANNER[l['w']]
    return f'{base}, {extra}' if extra else base


def job(l, refs, salt=0):
    m = MOODS[l['m']]; v = l['w']; r = refs.get(v, {})
    t = spoken(l['say']); plain = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(plain.split())
    exp = (0.35 + len(plain) / 14.5) * m['pace'] * PACE.get(v, 1) + 0.8 * t.count('{')
    feel = {'emo': m['emo']}
    for k in ('aro', 'val'):
        if k in m: feel[k] = round(m[k] * 0.7 + r.get(k, m[k]) * 0.3, 3)
    if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'bored', 'dry', 'lull'): feel['live'] = 1
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    d = direction(l)
    text = f'[{d}] <whisper>{sounds(t)}</whisper>' if l['m'] == 'whisper' else f'[{d}] {sounds(t)}'
    j = {'id': l['v'], 'voice': v, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': feel,
         'takes': [{'text': text, 'seed': s}, {'text': text, 'seed': s + 1, 'opt': {'temperature': 0.85}},
                   {'text': f"[{l['note'] or m['dir']}] {plain}", 'seed': s + 2, 'opt': {'temperature': 0.8, 'top_p': 0.85}},
                   {'text': f"[{m['dir']}] {plain}", 'seed': s + 3, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]}
    if ODD.search(t): j['need'] = 0.5 if n <= 3 else 0.72
    if l['m'] in HARD or v in ('hacker', 'nudge', 'toon', 'bro'): j['mosmin'] = 2.0; j['simmin'] = 0.25
    if l['m'] == 'whisper': j['mosmin'] = 1.2; j['simmin'] = 0.0
    if n <= 3: j['simmin'] = 0.0; j['mosmin'] = 0.0
    if m.get('peak') and n > 3: j['floor'] = -0.4
    return j


def queue(jobs, workers):
    """Keep each voice together so its reference is prepared once, and balance the load."""
    load = [0.0] * workers; by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    cost = lambda j: 12 + 6 * j['exp']
    chunks = [js[i:i + 10] for js in by.values() for i in range(0, len(js), 10)]
    for c in sorted(chunks, key=lambda c: -sum(map(cost, c))):
        w = load.index(min(load)); load[w] += sum(map(cost, c))
        for j in c: j['w'] = w
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


def queued(q):
    return {j['id'] for f in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(f))}


if __name__ == '__main__':
    book, q, phase, workers = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4])
    only = set(sys.argv[5:]); refs = json.load(open(f'{q}/refs/refs.json')); seen = queued(q)
    jobs = queue([job(l, refs) for c in sorted(book, key=int) if not only or c in only for l in book[c] if l['v'] not in seen], workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')
