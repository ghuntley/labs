"""Turns the directed script into recording jobs for batch.py or studio.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE WORKERS [chapters...]
Every line carries its own acting note. A note written "first, then second" turns partway through.
Most lines are read two ways. Heated lines are also read with the voice held down, because the
model tends to overplay them, and the listeners choose."""
import json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
VOICE = json.load(open(os.path.join(HERE, 'alias.json')))
SOUND = {'laughs': '[laughs]', 'sighs': '[sighs]', 'gasps': '[gasps]', 'chuckles': '[chuckles]', 'scoffs': '[scoffs]', 'breath': '[takes a breath]', 'pause': '[pause]'}
SAY = [(r'\bP-1\b', 'P one'), (r'\bP-One\b', 'P one'), (r'\bMr\.', 'Mister'), (r'\bDr\.', 'Doctor'), (r'FORTRAN', 'Fortran'), (r'CRYSTO', 'Crysto'),
       (r'Chaim', 'Kime'), (r'Kruk', 'Kruck'), (r'\bM the M M\b', 'Em the Em Em'), (r'résumés', 'rezumays'), (r'SEARING', 'Searing'), (r'\bOolcay itay\b', 'Ool-kay it-ay'), (r'\bPi Delta\b', 'Pie Delta'), (r'\bPone\b', 'Pone'), (r'\bVirdell\b', 'Ver-dell'), (r'thou\.\.\.', 'thous...')]
MANNER = {'think': 'inner thought, close and private', 'mind': 'inner thought, close and private', 'sys': 'otherworldly and precise'}
# Brief notes that pull against their mood get a direction of their own.
OWN = {
 'montage': 'lively, flowing storytelling', 'brisk montage': 'brisk, amused storytelling', 'noir': 'hard-boiled detective narration, low and knowing',
 'hard-boiled': 'hard-boiled detective narration, dry and knowing', 'mock despair': 'exaggerated mock despair, joking',
 'giving in fondly': 'giving in fondly, with an amused sigh', 'fondly': None, 'fresh and cheerful': 'fresh, cheerful and amused',
 'awed whisper': 'an awed, hushed whisper', 'whispering': 'a horrified whisper', 'hoarse whisper': 'a hoarse, greedy whisper',
 'gently': None, 'stifling a laugh': 'baffled, stifling a laugh', 'recoiling': 'awed and uneasy, recoiling',
 'restrained excitement': 'restrained excitement, trying to stay composed', 'bravado': 'angry bravado, covering fear',
 'small': None, 'it clicks': 'sudden hopeful realization', 'comic': 'broadly comic', 'remembered': 'cold and resolute, like an echo from memory',
 'chewing': 'smug and casual, mouth half full', 'mouth full': 'delighted, talking with a full mouth', 'flat': 'flat and uncomprehending',
 'reining himself in': 'reining in irritation, forcing calm', 'kicking it': 'irritated and disgusted', 'tossing the book': 'scornful and dismissive',
 'getting up': 'brisk and decisive', 'reading': 'warm and absent-minded', 'into the phone': 'urgent and alarmed, into a telephone',
 'pounding the keys': 'furious and frustrated', 'pounding the table': 'outraged and forceful', 'a gasp': 'horrified, catching breath',
 'gently, a hand on his shoulder': 'gently pleading, reassuring', 'dazed, gesturing at the machine': 'dazed with wonder',
 'breezy, sitting down': 'breezy and teasing', 'distracted, staring': 'distracted and bewildered', 'hushed, a birth': 'hushed wonder, as at a birth',
 'sly caper': 'sly, playful caper storytelling', 'an aside': 'a knowing aside', 'running, desperate': 'panicked and breathless', 'handing over a memo': 'firm and businesslike', 'folding a card': 'nervous and fidgety',
 'setting down the plate': 'firm and serious', 'lighting a cigar': 'sly and unhurried, savoring the moment', 'typing a lie': 'cold, deliberate and controlled',
 'looking around': 'weary and dazed', 'jumping back': 'startled, with a jolt', 'strolling in, cocky': 'cocky and breezy, showing off',
 'urgent, pointing at the console': 'urgent and insistent', 'bellowing, waving paper': 'bellowing with outrage',
 'after a pause': 'after a pause, cool and deliberate', 'after a beat, exasperated': 'exasperated, after a beat',
 'then gaining courage': 'shy, then gaining courage', 'tour guide': 'proud and enthusiastic, like a tour guide',
}
PAIR = {('weary', 'fondly'): 'tired but fond', ('scorn', 'gently'): 'gently reproachful, with mild disdain', ('plead', 'small'): 'small and pleading, like a child',
        ('sad', 'small'): 'small, sad and quiet', ('warm', 'gently'): 'warm and gentle', ('smug', 'quietly'): 'quietly smug'}
PACE = {'n': 1.08, 'connors': 1.15, 'simpson': 1.1, 'burke': 1.08}
FOREIGN = re.compile(r'Ool-kay|Crysto|cryo|Kime|Kruck|M the M|Fortran|ectomorph|Babbage|Chekhov|Pie Delta|Pone|Ver-dell|Wodehouse|texturization|Loma|Waterton|Hundley|Matlack|Jacklin|Hartke|Tolstoy|Pinocchio|Potomac|Bernell')
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{"])')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)
def lead(note, t): return f'[{note}] {sounds(t)}'


# mood: (second reading, gentler reading, stronger reading, emotions that would be wrong, extra semitones allowed)
WAYS = {
 'warm': ('with genuine warmth and fondness', 'kindly', 'deeply warm and heartfelt', 'angry disgusted', 0),
 'tender': ('tender and soft-spoken', 'gently', 'achingly tender', 'angry', 0),
 'joy': ('joyful and delighted', 'warmly pleased', 'overjoyed, bursting with happiness', 'sad angry', 4),
 'joke': ('amused and joking, with a smile in the voice', 'lightly amused', 'laughing and good-humored', 'sad', 3),
 'tease': ('playfully teasing', 'lightly teasing', 'cheeky and mischievous', 'sad', 2),
 'wonder': ('awestruck, full of wonder', 'quietly impressed', 'overwhelmed with awe', 'angry', 2),
 'curious': ('inquiring, genuinely interested', 'mildly curious', 'fascinated, eager to know', 'angry', 1),
 'think': ('thoughtful and reflective', 'musing', 'deep in thought, weighing every word', 'angry', 0),
 'firm': ('steady and determined', 'steady and assured', 'firm, unwavering resolve', 'fearful sad', 3),
 'brave': ('courageous and encouraging', 'steady and encouraging', 'bold and heartfelt', 'sad', 4),
 'urgent': ('insistent and pressing', 'brisk and pressing', 'urgent and alarmed', '', 5),
 'fear': ('afraid and shaken', 'worried and alarmed', 'terrified', 'happy', 5),
 'dread': ('ominous, filled with dread', 'uneasy', 'heavy with foreboding', 'happy', 1),
 'sad': ('quietly sorrowful, with a heavy heart', 'wistful', 'deeply sad and sorrowful', 'happy angry', 0),
 'grief': ('grieving and sorrowful', 'grieving quietly', 'heartbroken', 'happy', 3),
 'angry': ('angry and indignant', 'controlled anger', 'furious', 'sad happy', 6),
 'cross': ('annoyed and exasperated', 'mildly annoyed', 'thoroughly exasperated', 'happy sad', 3),
 'scorn': ('scornful and contemptuous', 'coolly dismissive', 'dripping with contempt', 'sad', 2),
 'surprise': ('surprised, caught off guard', 'mildly surprised', 'utterly astonished', '', 5),
 'solemn': ('grave and measured', 'serious', 'deeply solemn', 'happy', 0),
 'eerie': ('eerie and unsettling', 'strange and quiet', 'chillingly eerie', 'happy', 0),
 'cold': ('cold and clipped', 'cool and detached', 'icy, merciless calm', 'happy', 0),
 'sly': ('knowing and conspiratorial', 'knowingly', 'cunning and conspiratorial, savoring the scheme', 'sad', 0),
 'weary': ('tired and worn down', 'a little weary', 'exhausted and drained', 'happy', 0),
 'hope': ('quietly hopeful', 'gently hopeful', 'filled with hope and relief', 'angry', 1),
 'whisper': ('whispering softly', 'hushed', 'whispering', '', 0),
 'grand': ('majestic and commanding', 'stately and assured', 'triumphant and grand', 'sad fearful', 4),
 'plead': ('pleading earnestly', 'earnest and sincere', 'pleading desperately', 'happy', 4),
 'proud': ('proud and assured', 'quietly proud', 'proud and triumphant', 'sad fearful', 2),
 'shy': ('bashful and unsure', 'a little shy', 'very shy and flustered', 'angry', 0),
 'confused': ('puzzled and unsure', 'mildly puzzled', 'completely baffled', '', 1),
 'wry': ('with dry irony', 'dryly amused', 'sardonically amused', 'sad', 0),
 'tell': ('clear, engaging storytelling', 'measured storytelling', 'vivid, animated storytelling', '', 0),
 'tense': ('tense and on edge', 'guarded', 'tense and strained', 'happy', 1),
 'brisk': ('crisp and efficient', 'matter-of-fact', 'brisk and commanding', 'sad', 2),
 'smug': ('smugly pleased with oneself', 'quietly pleased', 'insufferably smug', 'sad fearful', 1),
 'menace': ('low and menacing', 'quietly threatening', 'cold, deadly menace', 'happy', 1),
 'panic': ('frantic and frightened', 'alarmed and flustered', 'in a blind panic', 'happy', 6),
 'greed': ('gleeful and covetous', 'eager', 'delirious with greed', 'sad', 4),
 'horror': ('appalled and shaken', 'shaken', 'stricken with horror', 'happy', 3),
 'deadpan': ('dry and deadpan', 'dry', 'utterly deadpan', 'happy', 0),
 'nervous': ('anxious and hesitant', 'a little uneasy', 'anxious and flustered', 'happy', 1),
 'calm': ('composed and at ease', 'relaxed and easy', 'utterly calm and unshaken', 'angry fearful', 0),
}
# The narrator recounts rather than relives.
NARR = {'grief': 'mournful storytelling, heavy with grief', 'joy': 'delighted, buoyant storytelling', 'joke': 'amused, playful storytelling',
        'grand': 'grand, sweeping storytelling', 'whisper': 'hushed, intimate storytelling', 'tense': 'suspenseful storytelling',
        'dread': 'ominous, foreboding storytelling', 'sad': 'sorrowful, wistful storytelling', 'wonder': 'awestruck storytelling, full of wonder',
        'wry': 'wry, dryly amused storytelling', 'sly': 'knowing, conspiratorial storytelling', 'brisk': 'brisk, vivid storytelling',
        'cold': 'cool, detached storytelling', 'weary': 'weary storytelling', 'tender': 'tender, intimate storytelling', 'warm': 'warm, fond storytelling'}
# Plainer first readings for moods the model overplays.
FIRST = {'angry': 'angry and forceful', 'panic': 'panicked and frantic', 'plead': 'pleading, with real need', 'joy': 'joyful and excited',
         'grief': 'heartbroken and grieving', 'joke': 'playful and jokey, with comic timing', 'weary': 'weary and worn out',
         'cross': 'irritated and impatient', 'surprise': 'surprised and startled', 'urgent': 'urgent and pressing', 'fear': 'frightened and breathless'}
FORCE = {'angry', 'panic', 'urgent', 'fear', 'plead'}
HEATED = FORCE | {'cross', 'joy', 'horror', 'surprise', 'grand', 'brave'}
COOL = {'angry': 'stern and displeased', 'panic': 'worried and uneasy', 'urgent': 'firm and insistent', 'fear': 'uneasy and wary', 'plead': 'sincere and earnest'}
SLOW = {'sad', 'grief', 'weary', 'menace', 'dread', 'tender', 'wonder', 'solemn', 'eerie', 'whisper', 'shy'}
PLAIN = {'tell', 'calm', 'think', 'brisk'}
TAME = [(r'scream\w*', 'frantic'), (r'shout\w*( across the room)?', 'forceful'), (r'bellowing with outrage', 'outraged'), (r'bellow\w*', 'indignant'), (r'roar\w*', 'furious'), (r'bark\w*', 'sharp'),
        (r', (exploding|erupting)', ''), (r'explo\w+|erupt\w+', 'suddenly angry'), (r'sobb\w+', 'tearful'), (r'cackl\w+', 'gleeful'), (r'squeak\w+', 'startled'), (r'ecstatic|soaring', 'elated'),
        (r'high, strained', 'strained'), (r'desperate|desperately', 'earnest')]
LOW = ', keeping the voice low and grounded'


def plain_dir(l):
    if l['w'] == 'n' and l['m'] in NARR: return NARR[l['m']]
    if l['m'] == 'cold' and l['w'] not in ('p1', 'sys'): return 'cold and hard, without warmth'
    return FIRST.get(l['m'], MOODS[l['m']]['dir'])


def tint(who, n):
    colour = MANNER.get(who) or ('inner thought, close and private' if who.endswith('think') else None)
    if who == 'sys' and n and re.search(r'panic|frantic|afraid|fright|terrif|alarm|angry|furious|horror|shaken', n): colour = 'otherworldly'
    return f'{n}, {colour}' if colour and not re.search(r'thought|himself|herself|private', n) else n


def direction(l):
    """The line's direction as one or two (note, text) parts."""
    t, who = spoken(l['say']), l['w']; base = plain_dir(l); note = l['note'] or base
    own = PAIR.get((l['m'], note)) or OWN.get(note)
    if own: note = own
    elif l['note'] and len(note.split()) <= 3 and 'then' not in note:  # a brief note colours the mood
        note = base if note in base else f"{base}, {note}"
    parts = re.split(r',? then(?=[ @]) ?', note, maxsplit=1)
    sents = SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
        if parts[1].startswith('@'):
            at, parts[1] = parts[1][1:].split(' ', 1); k = next((i for i, x in enumerate(sents) if i and x.startswith(at)), k)
        return [(tint(who, parts[0]), ' '.join(sents[:k])), (re.sub(r'^an? ', '', parts[1]), ' '.join(sents[k:]))]
    return [(tint(who, re.sub(r'@\S+ ', ' ', note).strip()), t)]


def script(l):
    """The direction as bracketed tags."""
    p = direction(l)
    if len(p) == 1 and (l['m'] == 'whisper' or 'whisper' in p[0][0]) and l['w'] != 'n': return f'[{p[0][0]}] <whisper>{sounds(p[0][1])}</whisper>'
    return ' '.join(lead(n, t) for n, t in p)


def directed(note, t):
    # before a very short line, or one that opens like a note itself, the spoken preamble is sometimes read aloud
    if len(bare(t).split()) <= 3 or bare(t).startswith('Background'): return lead(note.replace('. ', ', '), t)
    return f"Direction: {note.rstrip('.')}. Line: {sounds(t)}"
def even(t): return re.sub(r'\?!|!\?', '?', t).replace('!', '.')
def bare(t): return re.sub(r'\{[a-z]+\}\s*', '', t).strip()


def tame(n):
    for a, b in TAME: n = re.sub(a, b, n)
    return n


def fallback(l):
    """One steady direction for a retry."""
    note = re.sub(r'@\S+ ', ' ', l['note']); base = plain_dir(l)
    if not note: return base
    own = PAIR.get((l['m'], note)) or OWN.get(note)
    if own: return own
    return f'{base}, {note}' if len(note.split()) <= 3 and note not in base else note


def expect(l):
    """The change in arousal and valence a listener should hear against the voice at rest."""
    m = MOODS[l['m']]; k = 0.7 if l['w'] == 'n' else 1.0
    f = {'emo': m['emo'], 'avoid': WAYS[l['m']][3].split(), 'a': round((m.get('aro', 0.47) - 0.47) * 0.9 * k, 3), 'v': round((m.get('val', 0.43) - 0.43) * 0.7 * k, 3)}
    if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'deadpan', 'calm'): f['live'] = 1
    return f


def job(l, refs, salt=0):
    m = MOODS[l['m']]; who = l['w']; mood = l['m']; v = VOICE.get(who, who); r = refs.get(v, {}); narr = who == 'n'
    t = spoken(l['say']); plain = bare(t); n = len(plain.split()); events = t.count('{')
    exp = (0.35 + len(plain) / 14.5) * m['pace'] * PACE.get(who, 1) + 0.8 * events
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    alt, gentle, strong, _, rise = WAYS[mood]
    parts = direction(l); note = l['note'] or ''
    hush = mood == 'whisper' or 'whisper' in note
    special = PAIR.get((mood, note)) or OWN.get(note)
    soft = bool(re.search(r'gentl|quiet|soft|small|restrain|fond|then', note)) or (mood, note) in PAIR
    heated = not narr and not hush and not soft and len(parts) == 1 and (mood in HEATED or ('!' in t and mood not in ('joke', 'tease', 'greed')))
    hot = bool(m.get('peak') or mood in ('cross', 'surprise', 'brave')) and not narr
    j = {'id': l['v'], 'voice': v, 'who': who, 'mood': mood, 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'feel': expect(l),
         'f0': r.get('f0', 0), 'rest': r.get('aro', 0.48), 'restv': r.get('val', 0.4), 'rise': 0 if narr else rise}
    if hot: j['hot'] = 1
    one = tint(who, fallback(l)); own = bool(note)
    # a second way to ask for the same thing, keeping the line's own note
    second = tint(who, alt if not own else special or (f'{note}, {alt}' if len(note.split()) <= 4 else f'{alt}, {note}'))
    if narr and not own and mood in NARR: second = f'storytelling, {alt}' if 'storytelling' not in alt else alt
    if narr or special or len(note.split()) > 3: strong = one + ('' if narr else ', with more feeling')
    elif own: strong = tint(who, f'{strong}, {note}')
    else: strong = tint(who, strong)
    gentle = tint(who, gentle)
    T = lambda text, k, temp=0.9, top=0.9, **o: {'text': text, 'seed': s + k, 'opt': {'temperature': temp, 'top_p': top}, **o}
    first = directed(*parts[0]) if len(parts) == 1 else script(l)
    mild = directed((one if special else gentle) + LOW, even(t))
    cool = directed(tint(who, COOL.get(mood, WAYS[mood][1])) + ', understated', even(t))
    if len(parts) > 1: strong = None
    slow = mood in SLOW or re.search(r'slow|deliberate|drawl|unhurried|halting|lingering', note)
    timed = t + f' [audio tokens: {int((exp * 1.2 + 0.3) * 21.53)}]' if n >= 5 and not events else t
    brisk = directed(one + ', at a brisk pace', timed if not heated else even(t))
    if hush:
        takes = [T(script(l), 0), T(directed(one, t), 1), T(lead(one, plain), 2, 0.8, 0.85), T(directed('hushed and quiet', plain), 3, 0.8, 0.85)]
        least = 2
    elif heated:
        H = lambda text, k, **o: T(text, k, 0.9, 0.85, **o)
        held = directed(tame(one) + ', with restraint', even(t))
        low = directed(tame(one) + LOW, even(t))
        if mood in FORCE:
            takes = [H(directed(one, even(t)) if mood == 'angry' else first, 0), H(low if mood != 'angry' else mild, 1), H(held, 6)]
            least = 3 if n > 2 else 2
        else: takes, least = [H(first, 0), H(held, 1)], 2
        takes += [H(directed(strong, even(t)), 2, more=1, mild=low if mood not in FORCE else mild, brisk=brisk),
                  H(directed(tame(second) + ', with restraint', even(t)), 3, mild=cool),
                  H(directed(tint(who, alt) + LOW, even(plain)), 4, mild=cool),
                  T(lead(gentle, even(plain)), 5, 0.8, 0.85),
                  T(directed('serious and steady', even(plain)), 7, 0.8, 0.85)]
    else:
        pace = '' if slow or len(parts) > 1 or n < 6 or re.search(r'pace|rapid|brisk|fast|quick|hurr|rattl|rush', one) else '. Keep the pace brisk' if narr else ', at a brisk, natural pace'
        if len(parts) == 1: first = directed(parts[0][0] + pace, t)
        again = script(l) if len(parts) > 1 else lead(second, t) if (s + len(t)) % 2 else directed(second, t)
        takes = [T(first, 0), T(again, 1),
                 T(directed(strong, t) if strong else script(l), 2, more=1, mild=mild, brisk=brisk),
                 T(directed(gentle if not own else f'{one}, understated', t), 3, 0.85, 0.85, mild=mild),
                 T(lead(tint(who, plain_dir(l)), plain), 4, 0.8, 0.85),
                 T(directed(gentle, plain), 5, 0.8, 0.85),
                 T(lead('natural and clear', plain), 6, 0.8, 0.8)]
        least = 1 if mood in PLAIN and not own and (narr or n > 10) else 2
    j['takes'] = takes; j['min'] = least
    if n > 2 and not hush and len(parts) == 1 and (mood, note) not in PAIR: j['miss'] = 0.5 if abs(j['feel']['a']) >= 0.08 or abs(j['feel']['v']) >= 0.08 else 0.65
    if FOREIGN.search(t) or '...' in t: j['need'] = 0.5 if n <= 3 else 0.72
    if mood in ('whisper', 'angry', 'fear', 'grief', 'plead', 'urgent', 'panic', 'horror'):
        j['mosmin'] = 2.2; j['simmin'] = 0.25
    if hush: j['mosmin'] = 1.2; j['simmin'] = 0.0; j['hush'] = 1
    if n <= 3: j['simmin'] = 0.0; j['mosmin'] = 0.0
    return j


def queue(jobs, workers):
    """Keep each voice together so its reference is prepared once, and balance the load."""
    load = [0.0] * workers; by = {}
    for j in jobs: by.setdefault(j['voice'], []).append(j)
    cost = lambda j: 2 + j['exp'] * (j.get('min', 1) + 0.3)
    chunks = []
    for v, js in by.items():
        for i in range(0, len(js), 16): chunks.append(js[i:i + 16])
    for c in sorted(chunks, key=lambda c: -sum(map(cost, c))):
        w = load.index(min(load)); load[w] += sum(map(cost, c))
        for j in c: j['w'] = w
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


if __name__ == '__main__':
    book, q, phase, workers = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4])
    only = set(sys.argv[5:]); refs = json.load(open(f'{q}/refs/refs.json')); seen = set(); jobs = []
    import glob
    for f in glob.glob(f'{q}/jobs/*.json'):
        if not f.endswith(f'/{phase}.json'): seen |= {j['id'] for j in json.load(open(f))}
    for c in sorted(book, key=int):
        if only and c not in only: continue
        for l in book[c]:
            if l['v'] in seen or VOICE.get(l['w'], l['w']) not in refs: continue
            seen.add(l['v']); jobs.append(job(l, refs))
    jobs = queue(jobs, workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(len(jobs), 'lines,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected,', round(sum(j['exp'] * j.get('min', 1) for j in jobs) / 60, 1), 'to record')
