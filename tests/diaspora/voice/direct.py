"""Turns the directed script into recording jobs for studio.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE WORKERS [voices...]

Every line carries its own acting note. The note goes to Drama 3 as a style direction, and a note
written "first, then second" changes delivery partway through the line. Every line is read twice.

Some voices tip from acting into shouting as soon as a line is heated. Heated lines therefore carry
a ladder of directions, from full force down to a gentle one, and the worker picks the rungs that
have suited that voice so far (see `temper` in judge.py).
Later takes retry with another seed, a steadier sampler, and finally a plainer direction."""
import json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
VOICE = {'think': 'yat', 'earth': 'pao', 'han': 'her', 'clone': 'orl', 'liana2': 'lia'}
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'hm': '[scoffs]'}
SAY = [(r'Yatima', 'Yateema'), (r'Kozuch', 'Kozhook'), (r'Poincaré', 'Pwankaray'), (r'gleisner', 'glysner'),
       (r'Fomalhaut', 'Fomalo'), (r'Liesl', 'Leezel'), (r'U-star', 'U star'), (r'Gauss and Bonnet', 'Gauss and Bonnay')]
# A colour under every direction for voices that are not simply themselves.
MANNER = {'think': 'inner thought, close and private', 'han': 'eerily polite and serene, not quite human',
          'clone': 'gentle and slightly distant', 'liana2': 'like a remembered voice'}
PACE = {'n': 1.1, 'rad': 1.15, 'sta': 1.1, 'han': 1.05}
FOREIGN = re.compile(r'Yateema|Inoshiro|Konishi|Kozhook|Pwankaray|glysner|Fomalo|Leezel|Zabini|Canetti|Bonnay|Lacerta|Introdus|Venetti|Procyon|hydron|fermion|boson|Merak|Karpal|Hashim|Laval|Pinatubo|Orpheus|Enif|Hermann|Aquila|Janus|Renata|Liana|Paolo|Transmuter|macrosphere|Weyl|conceptory|Voltaire|Elena|polis|Polises|meson|Wang|Gauss|exoself|X-rays')
HEATED = {'joy', 'angry', 'urgent', 'fear', 'plead', 'surprise', 'cross'}
HOT = {'angry', 'fear', 'grief', 'plead', 'urgent', 'joy'}
LOUD = re.compile(r'shout|scream|fury|furious|\brage\b|outburst|panic|desperat|excit|exhilar|exuberan|ecstatic|jubilant|elated|overjoy|triumph|fervent|spirited|zealous|thunder|impassion|raptur|giddy|gleeful|crowing|calling (out|cheer)|flamboyant|alarm|urgent|heated|fierce|\bwild\b|anguish|accelerat|momentum|soaring|defian|euphor')
HUSH = re.compile(r'quiet|hush|soft|whisper|hiss|murmur|mumbl|\blow\b|subdued|restrain|gentl|plainly|simply|faint|weak|numb|haunted|\bflat\b|confess|uneasy|dread|dawning|controlled|affection|loving|fond')
# Words that reliably push the model into a shriek, and what to ask for on the gentler rungs.
TAME = [(r'distraught screaming', 'distraught and angry'), (r'panicked shouting', 'panicked and urgent'), (r'accusing shout', 'accusing and angry'),
        (r'shouting in fury', 'furious'), (r'shouting at the sky', 'calling out'), (r'outburst', 'anger'), (r'half wild with release', 'overjoyed with relief'),
        (r'ecstatic', 'overjoyed'), (r'bounding with excitement', 'excited and happy'), (r'thundering contempt', 'heavy contempt'), (r'desperate fury', 'angry and desperate')]
LOW = 'keeping the voice low and grounded'
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{])')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def lead(note, t):
    """Direction first, then any opening sound."""
    return f'[{note}] {sounds(t)}'


def soften(t): return re.sub(r'\?!|!\?', '?', t).replace('!', '.')


def aside(note, t):
    """Direction set apart from the line. The model keeps a little closer to the voice this way."""
    return f'Direction: {note}. Line: {sounds(t)}'


def tint(who, n):
    colour = MANNER.get(who)
    return f'{n}, {colour}' if colour and colour.split()[0] not in n and not (who == 'think' and re.search(r'inward|thought|inner|private', n)) else n


def note_of(l): return re.sub(r'@\S+ ', ' ', l['note'] or '') or MOODS[l['m']]['dir']


def turns(l): return bool(re.search(r'\bthen\b', l['note'] or '')) and len(SENT.split(spoken(l['say']))) >= 2


def hushed(l): return l['m'] == 'whisper' or 'whisper' in (l['note'] or '')


def heated(l):
    """Whether this line is likely to be played at full volume."""
    note = note_of(l)
    if l['w'] in ('han', 'gui') or hushed(l) or turns(l): return False
    if LOUD.search(note) and not re.search(r'quiet|hush|whisper|restrain|contained|private', note): return True
    if l['w'] == 'n' or HUSH.search(note): return False
    return l['m'] in HEATED or '!' in l['say']


def script(l):
    t, note, who = spoken(l['say']), l['note'] or MOODS[l['m']]['dir'], l['w']
    parts = re.split(r',? then(?=[ @]) ?', note, maxsplit=1)
    sents = SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
        if parts[1].startswith('@'):  # "then@Word" names the sentence where the delivery turns
            at, parts[1] = parts[1][1:].split(' ', 1); k = next(i for i, x in enumerate(sents) if i and x.startswith(at))
        parts[1] = re.sub(r'^an? ', '', parts[1])
        return f"{lead(tint(who, parts[0]), ' '.join(sents[:k]))} {lead(parts[1], ' '.join(sents[k:]))}"
    if l['m'] == 'whisper' and who != 'n' and 'whisper' in note: return f'[{tint(who, note)}] <whisper>{sounds(t)}</whisper>'
    return lead(tint(who, note), t)


def direct(l, note, t=None):
    """One direction for the whole line, in the voice's own manner."""
    t = spoken(l['say']) if t is None else t
    return script(l) if turns(l) else aside(tint(l['w'], note), t)


def tame(note):
    for a, b in TAME: note = re.sub(a, b, note)
    return note


def gentle(l):
    m = MOODS[l['m']]
    return m.get('soft', f"{m['dir']}, understated and natural")


def ladder(l):
    """Directions for a heated line, from full force to gentle."""
    m = MOODS[l['m']]; note = note_of(l); t = spoken(l['say']); calm = soften(t); easy = tame(note)
    if l['w'] == 'n':
        return [direct(l, f'{note}, vivid storytelling', t), direct(l, f'{note}, storytelling', t), direct(l, f'{easy}, with restraint, storytelling', calm),
                direct(l, f'{easy}, understated, {LOW}', calm), direct(l, f'{gentle(l)}, storytelling', calm), direct(l, f'{gentle(l)}, understated storytelling', calm)]
    both = easy if m['dir'] in easy else f"{easy}, {m['dir']}"
    full = re.sub(r'screaming', 'shouting', note)
    return [direct(l, f"{full}, {m.get('full', m['dir'])}", t), direct(l, full, t), direct(l, f'{easy}, with restraint', calm),
            direct(l, f'{both}, {LOW}', calm), direct(l, f'{gentle(l)}, with restraint', calm), direct(l, f'{gentle(l)}, {LOW}', calm)]


def job(l, refs, salt=0):
    m = MOODS[l['m']]; who = l['w']; v = VOICE.get(who, who); r = refs.get(v, {})
    t = spoken(l['say']); plain = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(plain.split())
    exp = (0.35 + len(plain) / 14.5) * m['pace'] * PACE.get(who, 1) + 0.8 * t.count('{')
    note = note_of(l); heat = heated(l); quiet = bool(HUSH.search(note)) and not heat
    feel = {'emo': m['emo']}
    for k in ('aro', 'val'):
        if k in m: feel[k] = round(m[k] * 0.6 + r.get(k, m[k]) * 0.4, 3)  # each voice has its own resting level
    if 'aro' in feel and quiet and l['m'] in HEATED: feel['aro'] = round(min(feel['aro'], r.get('aro', 0.48) + 0.05), 3)
    if 'aro' not in feel and heat: feel['aro'] = round(0.65 * 0.7 + r.get('aro', 0.48) * 0.3, 3)
    if m.get('avoid') and not re.search(r'laugh|joy|delight|eager|excit|playful|amus|smil|cheer|hope|defian|scold|affection|fond|\blov', note if 'happy' in m['avoid'] else r'worr|scold|protest|dread|horror|terribl|\bstrain|fierce|anguish|alarm'):
        feel['avoid'] = m['avoid']
    if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'serene'): feel['live'] = 1
    if who in ('han', 'gui'): feel = {}
    if who == 'n': feel.pop('aro', None)  # a storyteller keeps a steadier register
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    text = script(l); simple = lead(tint(who, m['dir']), plain)
    j = {'id': l['v'], 'voice': v, 'who': who, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': feel, 'f0': r.get('f0', 0)}
    if 'aro' in r: j['rest'] = r['aro']
    rise = m.get('rise', 0)
    if heat: rise = max(rise, 4) + (1 if re.search(r'shout|scream|calling out|fury|panic|outburst|\brage\b', note) else 0)
    elif quiet: rise = min(rise, 1)
    if who == 'n': rise = min(rise, 3)
    j['rise'] = rise
    steady = {'temperature': 0.9, 'top_p': 0.9}
    mild = aside(tint(who, f'{gentle(l)}, {LOW}'), soften(plain))
    if heat:
        rungs = ladder(l); j['rungs'] = rungs; j['zero'] = 1  # the rung that reads the note as written
        j['start'] = 2 if r.get('f0', 150) < 165 or who == 'n' else 1  # lower voices climb furthest
        j['takes'] = [{'text': rungs[j['start'] + k], 'seed': s + k, 'step': k, 'opt': {'temperature': 0.9, 'top_p': 0.85}} for k in range(2)]
        j['takes'] += [{'text': rungs[j['start'] + 1], 'seed': s + k, 'step': 'fix', 'opt': {'temperature': 0.9, 'top_p': 0.85}} for k in (2, 3)]
        j['takes'] += [{'text': lead(tint(who, gentle(l)), soften(plain)), 'seed': s + 4, 'mild': mild, 'opt': {'temperature': 0.8, 'top_p': 0.8}},
                       {'text': lead(tint(who, tame(note)), soften(plain)), 'seed': s + 5, 'mild': aside(tint(who, 'calm and natural'), soften(plain)), 'opt': {'temperature': 0.8, 'top_p': 0.8}}]
    else:
        first = text if turns(l) or '<whisper>' in text else aside(tint(who, note), t)
        second_dir = gentle(l) if quiet and l['m'] in HEATED | {'grief'} else m['dir']
        both = text if turns(l) or second_dir in note else script(dict(l, note=f"{note}, {second_dir}"))
        j['takes'] = [{'text': first, 'seed': s, 'opt': steady}, {'text': both, 'seed': s + 1, 'opt': steady},
                      {'text': text, 'seed': s + 2, 'more': lead(tint(who, second_dir), t), 'mild': mild},
                      {'text': simple, 'seed': s + 3, 'mild': aside(tint(who, f'{tame(note)}, with restraint'), soften(plain)), 'opt': {'temperature': 0.85, 'top_p': 0.85}},
                      {'text': lead(tint(who, note), plain), 'seed': s + 4, 'mild': aside(tint(who, 'calm and natural'), soften(plain)), 'opt': {'temperature': 0.8, 'top_p': 0.8}},
                      {'text': simple, 'seed': s + 5, 'mild': mild, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]
    j['min'] = 2  # two readings of every line; the better one is kept
    if heat or (l['m'] in HOT and not quiet and who != 'n'): j['hot'] = 1
    if FOREIGN.search(t): j['need'] = 0.5 if n <= 3 else 0.72
    if l['m'] in ('whisper', 'angry', 'fear', 'grief', 'plead', 'urgent') or who in ('han',):
        j['mosmin'] = 2.0; j['simmin'] = 0.25
    if '{' in t: j.setdefault('mosmin', 2.0); j.setdefault('simmin', 0.25)  # laughter measures rough
    if hushed(l): j['mosmin'] = 1.2; j['simmin'] = 0.0; j['hush'] = 1  # whispers carry little timbre
    if n <= 3: j['simmin'] = 0.0; j['mosmin'] = 0.0
    if m.get('peak') and n > 3 and who != 'han': j['floor'] = 0.0  # one more try if a big moment lands flat
    return j


def queue(jobs, workers):
    """Keep each voice together so its reference is prepared once, and balance the load."""
    load = [0.0] * workers; by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    cost = lambda j: 2 + j['exp'] * j.get('min', 1) * (1.3 if 'floor' in j else 1.1)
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
    for c in sorted(book, key=int):
        for l in book[c]:
            if l['v'] in seen or (only and VOICE.get(l['w'], l['w']) not in only): continue
            seen.add(l['v']); jobs.append(job(l, refs))
    jobs = queue(jobs, workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')
