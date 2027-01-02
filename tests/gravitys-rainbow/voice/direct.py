"""Turns the compiled script into recording jobs for batch.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE [voices...]

Every line carries a mood and often its own acting note. Drama 3 receives them as a bracketed
direction; a note written "first, then second" turns partway through the line. Later takes try
another reading, a steadier sampler and finally a plainer direction."""
import glob, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
SAY = [(r'Tchitcherine', 'Chitcherine'), (r'Squalidozzi', 'Skwally-dottsy'), (r'Säure', 'Zoyruh'), (r'Zhlubb', 'Shlub'),
       (r'Lüneburg', 'Loonaburg'), (r'Zürich', 'Zurich'), (r'Côte d.Azur', 'Coat Dazzure'), (r'Nordhausen', 'Nord-howzen'),
       (r'Mittelwerk', 'Mittel-vairk'), (r'Poisson', 'Pwah-sohn'), (r'We-system', 'Wee system'), (r'We-System', 'Wee System'),
       (r'Cuxhaven', 'Cooks-hahven'), (r'Glimpf', 'Glimf'), (r'Pavlov', 'Pavlov'), (r'Grigori', 'Grigory'), (r'Nah\.', 'Nah.'),
       (r'\bPrentice\b', 'Prentice'), (r'Carroll Eventyr', 'Carroll Even-teer'), (r'\bPsst\.', 'Psst.'), (r'Rocketman', 'Rocket Man')]
FOREIGN = re.compile(r'Tchitcherine|Squalidozzi|Säure|Zhlubb|Lüneburg|Côte|Nordhausen|Mittelwerk|Poisson|Cuxhaven|Glimpf|Grigori|Eventyr|Schnorp|Brocken|Harz|gaucho|pampas|Kenosha|Scuffling|Tantivy|Pointsman|Slothrop|Prentice|Pavlov|Osbie|Psst|Herr|Rossini|We-[Ss]ystem|Stepney|Potsdam|Waxwing|Blodgett|Dodson|Emil|Gustav')
STAGING = re.compile(r'calling up from below|clearing his throat')
REWRITE = {'sighing': '', 'laughing': 'delighted', 'cackling': 'gleeful and cackling', 'soft laugh': 'softly amused', 'whooping': 'whooping with glee',
           'catching his breath': 'breathless', 'too quickly': 'blurting out too quickly', 'forced chuckle': 'nervous, with a forced chuckle', 'whispering': 'hushed and secretive'}
SOUND = {'sighing': '[sighs]', 'laughing': '[laughs]', 'cackling': '[cackles]', 'soft laugh': '[chuckles]', 'catching his breath': '[exhales]',
         'clearing his throat': '[clears throat]', 'forced chuckle': '[nervous chuckle]'}
MANNER = {'pointsman': 'precise and controlled', 'pirate': 'dry British understatement', 'osbie': 'giddy', 'bloat': 'smug and plummy', 'saure': 'gleeful old rogue',
          'gustav': 'dour', 'byron': 'fast-talking wisecracker', 'zhlubb': 'blustering showman', 'committee': 'bureaucratic announcement', 'operator': 'polite telephone operator',
          'dispatch': 'crisp radio dispatcher', 'firm': 'clipped official', 'major': 'blustering officer', 'tchitch': 'sardonic', 'dodson': 'fussy academic',
          'waxwing': 'slick hustler', 'glimpf': 'fussy professor', 'slothrop': 'loose and amiable', 'roland': 'ghostly'}
SENT = re.compile(r'(?<=[.!?])\s+')
STRONG = {'angry', 'grief', 'fear', 'joy', 'joke', 'plead', 'defiant', 'command', 'surprise', 'awe', 'paranoid', 'pompous', 'grand'}


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def note_of(l):
    n = l['note']
    if n in REWRITE: return REWRITE[n]
    n = ', '.join(p for p in (STAGING.sub('', p).strip() for p in n.split(',')) if p)
    return n


def script(l, style, t, sound=True):
    s = SOUND.get(l['note'], '') if sound else ''
    return f"[{style}] {s + ' ' if s else ''}{t}"


def job(l, salt=0):
    m = MOODS[l['m']]; who = l['w']; narr = who == 'N'
    t = spoken(l['t']); n = len(t.split()); note = note_of(l)
    tint = 'knowing storyteller' if narr else MANNER.get(who, '')
    mix = lambda *p: ', '.join(x for x in p if x)
    base = m['dir']
    if m.get('hot') and not narr: tint = ''
    main = mix(note, base, tint)
    first = script(l, main, t)
    turn = re.split(r',? then ', note, maxsplit=1); sents = SENT.split(t)
    if len(turn) == 2 and len(sents) > 1:
        k = len(sents) - 1 if len(sents) > 2 else 1
        first = f"{script(l, mix(turn[0], base), ' '.join(sents[:k]))} [{turn[1]}] {' '.join(sents[k:])}"
    alt = script(l, mix(note or base, tint), t)
    mild = script(l, mix(base, 'understated and natural'), t, False)
    plain = script(l, 'calm and natural' if not m.get('soft') else 'soft and hushed', t, False)
    if m.get('soft'): first = f"[{mix(note, 'whispering')}] <whisper>{t}</whisper>"; alt = f"[whispering quietly] {t}"
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    aim = dict(m['aim'])
    if narr:
        for k in ('aro', 'val'):
            if k in aim: aim[k] = round(aim[k] * 0.7, 3)
    extra = 1.0 if l['note'] in SOUND else 0
    j = {'id': l['v'], 'voice': l['voice'], 'who': who, 'mood': l['m'], 'want': sorted({l['t'], t}), 'words': n, 'aim': aim,
         'exp': round((0.4 + len(t) / 14.0) * m['pace'] + extra * 0.6, 2),
         'takes': [{'text': first, 'seed': s}, {'text': alt, 'seed': s + 1, 'mild': mild}, {'text': first, 'seed': s + 2, 'mild': mild, 'temp': 0.9},
                   {'text': alt, 'seed': s + 3, 'mild': mild, 'temp': 0.85, 'top_p': 0.85}, {'text': mild, 'seed': s + 4, 'mild': plain, 'temp': 0.8, 'top_p': 0.8},
                   {'text': plain, 'seed': s + 5, 'temp': 0.8, 'top_p': 0.8}]}
    if m.get('sing'):
        j.update(sing=1, least=3, more=1, floor=0.6, need=0.6, edge=12, lost=16, simmin=0.1, mosmin=1.5, extra=1.5, top=0.95)
        d2 = m['alt']
        j['takes'] = [{'text': f'[{base}] {t}', 'seed': s}, {'text': f'[{d2}] {t}', 'seed': s + 1}, {'text': f'[{base}, holding the notes] {t}', 'seed': s + 2},
                      {'text': f'[{d2}] {t}', 'seed': s + 3, 'temp': 0.9}, {'text': f'[sing-song, rhythmic and musical] {t}', 'seed': s + 4, 'temp': 0.85}]
        return j
    for k in ('hot', 'soft'):
        if m.get(k): j[k] = 1
    if extra: j['extra'] = extra
    if narr: j['top'] = 0.84
    if FOREIGN.search(l['t']): j['need'] = 0.5 if n <= 4 else 0.75
    if l['m'] in STRONG and n > 3:
        j['floor'] = -0.2
        if not narr: j['least'] = 2
    return j


def queued(q):
    return {j['id'] for f in glob.glob(f'{q}/batch/*.json') for j in json.load(open(f))['lines']}


def queue(jobs, q, phase, size=40):
    jobs = sorted(jobs, key=lambda j: (j['voice'], j['exp']))
    k = max(1, round(len(jobs) / size)); os.makedirs(f'{q}/batch', exist_ok=True)
    for i in range(k):
        part = jobs[i * len(jobs) // k:(i + 1) * len(jobs) // k]
        tmp = f'{q}/{phase}.tmp'; json.dump({'lines': part, 'keep': 2}, open(tmp, 'w')); os.replace(tmp, f'{q}/batch/{phase}_{i:03d}.json')
    print(len(jobs), 'lines in', k, 'batches,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')


if __name__ == '__main__':
    book, q, phase, only = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], set(sys.argv[4:])
    seen = queued(q); jobs = []
    for c in sorted(book, key=int):
        for l in book[c]:
            if l['v'] in seen or (only and l['voice'] not in only): continue
            seen.add(l['v']); jobs.append(job(l))
    if jobs: queue(jobs, q, phase)
