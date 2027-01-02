"""Turns the directed script into recording jobs for studio.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE WORKERS [voices...]

Every line carries its own acting note. The note goes to Drama 3 as a style direction, and a note
written "first, then second" changes delivery partway through the line. Later takes retry with
another seed, a steadier sampler, and finally a plainer direction."""
import glob, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
VOICE = {'n': 'siri', 'dead': 'bates', 'panic': 'susan', 'hail': 'captain', 'probe2': 'captain', 'comet': 'captain', 'log': 'rman', 'radio': 'probe'}
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[takes a breath]', 'hm': '[scoffs]', 'oh': '[gasps]', 'cough': '[coughs]', 'um': '[hesitates]'}
SAY = [(r'Szpindel', 'Shpindel'), (r'Rorschach', 'Rorshock'), (r'Theseus', 'Thee-see-us'), (r'Charybdis', 'Ka-rib-dis'), (r'Scylla', 'Silla'),
       (r'Jukka', 'Yukka'), (r'Oasa', 'Oh-ah-sah'), (r'[Ll]adar', 'lay-dar'), (r'ConSensus', 'Consensus'),
       (r'Cotard', 'Koh-tar'), (r'Kl[uü]ver', 'Kloo-ver'), (r'Kaddish', 'Kah-dish'), (r"QuBit's", "Cubit's"), (r'Chernoff', 'Cher-noff'),
       (r'jargonaut', 'jargon-aut'), (r'Cygnus', 'Sig-nus'), (r'Keeton', 'Keaton'),
       (r'Kuiper', 'Kye-per'), (r'\bFab\b', 'fab'), (r'baklava', 'bahk-lava'), (r'Baklava', 'Bahk-lava'),
       (r'Hobblinites', 'Hobble-in-ites'), (r'Oort', 'Ort'), (r'Icarus', 'Ick-arus'), (r"\bg's\b", 'gees'),
       (r'\bAU\b', 'A U'), (r'Yitgadal', 'Yit-gadal'), (r'v.yitkadash', 'vuh-yit-kadash'), (r'shmei raba', 'shmay rah-bah'),
       (r'\bEM\b', 'E M')]
# A colour under every direction for voices that are not simply themselves.
MANNER = {'n': 'storytelling', 'dead': 'flat and lifeless', 'panic': 'a stranger in her body, shrill', 'hail': 'formal and even',
          'probe2': 'calm machine', 'comet': 'calm machine', 'log': 'broadcast pundit', 'radio': 'distant and desperate'}
PACE = {'sarasti': 1.15, 'dead': 1.25, 'n': 1.05, 'cruncher': 1.05, 'jim': 1.08}
FLAT = ('dead', 'comet', 'probe2', 'captain', 'hail')
FOREIGN = re.compile(r'Shpindel|Rorshock|Thee-see-us|Ka-rib-dis|Silla|Yukka|Sarasti|Oh-ah-sah|lay-dar|Koh-tar|Kloo-ver|Kah-dish|Cher-noff|jargon-aut|Sig-nus|Kye-per|ahk-lava|Hobble|Ick-arus|Yit-gadal|Pag\b|Sascha|Synthesist|Burnsie|Cygnus|Ort\b|Cubit')
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{])')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def lead(note, t):
    """Direction first, then any opening sound."""
    return f'[{note}] {sounds(t)}'


def script(l):
    t, note, who = spoken(l['say']), l['note'] or MOODS[l['m']]['dir'], l['w']
    colour = MANNER.get(who)
    if colour and who == 'n': colour = None
    tint = lambda n: f'{n}, {colour}' if colour and colour.split()[0] not in n  else n
    parts = re.split(r',? then(?=[ @]) ?', note, maxsplit=1)
    sents = SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
        if parts[1].startswith('@'):  # "then@Word" names the sentence where the delivery turns
            at, parts[1] = parts[1][1:].split(' ', 1); k = next(i for i, x in enumerate(sents) if i and x.startswith(at))
        parts[1] = re.sub(r'^an? ', '', parts[1])
        return f"{lead(tint(parts[0]), ' '.join(sents[:k]))} {lead(parts[1], ' '.join(sents[k:]))}"
    if l['m'] == 'whisper' and who != 'n' and 'whisper' in note: return f'[{tint(note)}] <whisper>{sounds(t)}</whisper>'
    return lead(tint(note), t)


def job(l, refs, salt=0):
    m = MOODS[l['m']]; who = l['w']; v = VOICE.get(who, who); r = refs.get(v, {})
    t = spoken(l['say']); plain = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(plain.split())
    exp = (0.35 + len(plain) / 14.5) * m['pace'] * PACE.get(who, 1) + 0.8 * t.count('{')
    feel = {'emo': m['emo']}
    for k in ('aro', 'val'):
        if k in m: feel[k] = round(m[k] * 0.7 + r.get(k, m[k]) * 0.3, 3)  # each voice has its own resting level
    if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'hollow', 'menace', 'dry'): feel['live'] = 1
    if who in FLAT: feel = {'aro': 0.4}
    if who == 'n': feel.pop('aro', None)  # a storyteller keeps a steadier register
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    text = script(l); simple = lead(m['dir'], plain)
    j = {'id': l['v'], 'voice': v, 'who': who, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': feel,
         'takes': [{'text': text, 'seed': s}, {'text': text, 'seed': s + 1, 'opt': {'temperature': 0.85}},
                   {'text': lead(re.sub(r'@\S+ ', ' ', l['note']) or m['dir'], plain), 'seed': s + 2, 'opt': {'temperature': 0.8, 'top_p': 0.85}},
                   {'text': simple, 'seed': s + 3, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]}
    if FOREIGN.search(t): j['need'] = 0.5 if n <= 3 else 0.72
    if l['m'] in ('whisper', 'angry', 'fear', 'grief', 'plead', 'urgent', 'panic', 'hollow') or who in ('dead', 'panic', 'kpag', 'ksiri', 'bully', 'cruncher', 'sascha', 'sarasti'):
        j['mosmin'] = 2.0; j['simmin'] = 0.25
    if l['m'] == 'whisper' or 'whisper' in l['note']: j['mosmin'] = 1.2; j['simmin'] = 0.0  # whispers carry little timbre
    if n <= 3: j['simmin'] = 0.0; j['mosmin'] = 0.0
    if m.get('peak') and n > 3 and who not in FLAT: j['floor'] = -0.35  # one more try if a big moment lands flat
    return j


def queue(jobs, workers):
    """Keep each voice together so its reference is prepared once, and balance the load."""
    load = [0.0] * workers; by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    cost = lambda j: 12 + 6 * j['exp'] * (1.4 if 'floor' in j else 1.15)
    chunks = []
    for v, js in by.items():
        for i in range(0, len(js), 8): chunks.append(js[i:i + 8])
    for c in sorted(chunks, key=lambda c: -sum(map(cost, c))):
        w = load.index(min(load)); load[w] += sum(map(cost, c))
        for j in c: j['w'] = w
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


if __name__ == '__main__':
    book, q, phase, workers = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4])
    only = set(sys.argv[5:]); refs = json.load(open(f'{q}/refs/refs.json')); seen = set(); jobs = []
    for pf in glob.glob(f'{q}/jobs/*.json'):  # lines queued by an earlier phase
        if os.path.basename(pf) != phase + '.json': seen |= {j['id'] for j in json.load(open(pf))}
    for c in sorted(book, key=int):
        for l in book[c]:
            if l['v'] in seen or (only and VOICE.get(l['w'], l['w']) not in only): continue
            seen.add(l['v']); jobs.append(job(l, refs))
    jobs = queue(jobs, workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')
