# Turns the directed script into recording jobs.
#   node ../story/compile.mjs lines.json
#   python direct.py lines.json QUEUE [--only voice,voice] [--chapters 0-5] [--phase name] [--salt n] [--ids file] [--skip file]
#
# Every line goes to Drama 3 behind a bracketed direction: its own acting note, or the
# direction for its mood and strength. A [note] inside the line turns the delivery there,
# and // becomes a held comic beat. Heated moods follow their direction only part of the way,
# so that outrage stays outrage and does not turn into shrieking.
import argparse, glob, json, os, re, zlib
from moods import MOODS, PLAIN, RAW, TEMPER, TEMPER_NARR, BREATHY

SOUND = {'laugh': '[laughs]', 'chuckle': '[chuckles]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'scoff': '[scoffs]',
         'groan': '[groans]', 'cough': '[clears throat]', 'gulp': '[gulps]'}
# Without the sound itself, the manner carries it.
UNSOUNDED = {'laugh': 'laughing', 'chuckle': 'amused', 'sigh': 'wearily', 'gasp': 'breathless', 'scoff': 'scornful', 'groan': 'wearily', 'cough': 'hesitant', 'gulp': 'nervous'}
SAY = [(r'\bZZ9\b', 'Z Z nine'), (r'\bGPP\b', 'G P P'), (r'\bcafé\b', 'cafe'), (r'\bZ B\.', 'Z, B.'), (r'Mister L Prosser', 'Mister L. Prosser'),
       (r"Vl'hurg", 'Vlurg'), (r"\bOl' ", 'Old '), (r'five-D', 'five D'), (r'\bShh\b', 'Shush'), (r'Sens-O-Matic', 'Sensomatic'),
       (r'Paralyso-Matic', 'Paralysomatic')]
ODD = re.compile(r"Zaphod|Beeblebrox|Magrathea|Slartibartfast|Dentrassi|Vogon|Prostetnic|Jeltz|Damogran|Santragin|Arctur|Fallian|Qualactin|Zamphuor|Algol|"
                 r"Squornshellous|Majikthise|Vroomfondel|Loonquawl|Lunkwill|Fook|Gargantubrain|Googleplex|Hyperlobic|Cognate|Bambleweeny|Megabrantis|Vogsphere|"
                 r"Grunthos|Azgoth|Hooloovoo|Bugblatter|Traal|frood|hoopy|Janx|Bethselamin|Hrung|Eroticon|Colluphid|Oolon|Halfrunt|Voojagig|Veet|Soulianis|Rahm|"
                 r"Yooden|Vranx|Blagulon|Dentarthurdent|lurg|Brockian|Cenozoic|nothingth|Matic|matic|Antarean|Genghis|tannoy|"
                 r"blunderwump|flobbled|wimblegrunts|crunkled|bludgeon|Vell|zis|Vegan|Ursa|Encyclopaedia|sitcoms|sens|Sensomatic|Paralysomatic|Visigoths|lurg|Vlurg|Betelgeuse")
# A colour under the direction for voices with a fixed nature.
TINT = {'marvin': 'gloomy and weary', 'deep': 'deep and majestic', 'jeltz': 'gruff', 'guard': 'slow and dim',
        'guide': '', 'tape': 'courteous', 'door': 'blissful', 'news': 'fast radio patter', 'mother': 'motherly', 'whale': 'innocent wonder'}
ALT = {'think': 'quietly to himself', 'youngz': 'youthful', 'student': 'youthful', 'girl': 'soft and thoughtful', 'client': 'fussy and posh',
       'broker': 'silken and smooth', 'yooden': 'hearty', 'ggrunt': 'gruff and brutish', 'vlhurg': 'haughty', 'veet': 'obsessive', 'alarm': 'blaring alarm',
       'prof': 'grumpy', 'oolon': 'pompous', 'driver': 'gruff'}
# A character's habitual manner, in words that describe a sound.
MANNER = {'arthur': 'a little unsure', 'ford': 'breezy', 'zaphod': 'cocky', 'trillian': 'composed', 'slarti': 'kindly', 'prosser': 'fussy',
          'barman': 'patient', 'punter': 'tipsy', 'halfrunt': 'oily', 'petunia': 'resigned', 'lunkwill': 'earnest', 'fook': 'eager', 'majik': 'belligerent',
          'vroom': 'heated', 'loon': 'solemn', 'phouchg': 'fervent', 'compere': 'exuberant', 'benji': 'imperious', 'frankie': 'glib', 'host': 'impassive',
          'cop1': 'gruff', 'cop2': 'earnest', 'gag': 'cheerful', 'pa': 'crisp', 'god': 'benevolent', 'eddie': 'upbeat'}
# Moods a manner would contradict.
CLASH = {'arthur': {'firm', 'focus', 'wry'}, 'ford': {'firm', 'doubt', 'think'}, 'zaphod': {'think', 'doubt', 'polite'}, 'prosser': {'warm', 'breezy'},
         'majik': {'warm', 'polite', 'breezy'}, 'vroom': {'warm', 'polite', 'think'}, 'benji': {'warm', 'polite'}, 'loon': {'breezy', 'wry'}, 'cop1': {'warm', 'breezy', 'polite'}}
LOUD = re.compile(r'shout|bellow|yell|shriek|scream|roar|thunder|blar|howl|rant|explod|furious|outrag')
# Notes that ask for restraint, whatever the mood.
HUSH = re.compile(r'hush|hiss|faint|barely|quiet|mutter|restrain|restrained|dazed|small|\bpatient|tactful|gently|gritted|conspiratorial|matter-of-fact|savouring|relishing|crooning|hollow|grief|running out of steam|slowly|bored|politeness|composing|mildly amused|comic narration')
LEVEL = {1: 0.7, 2: 1.0, 3: 1.3}
HOT = {'angry', 'hysterical', 'panic', 'manic', 'indignant', 'excited'}
# How well a take should carry its feeling before it is accepted without a second try.
AIM = {**{m: 0.5 for m in RAW}, 'disgust': 0.1, 'urgent': 0.25, 'annoyed': 0.3, 'surprise': 0.4, 'joke': 0.3, 'sarcastic': 0.2, 'baffled': 0.3, 'scorn': 0.3, 'pompous': 0.2, 'gloom': 0.2,
       'smug': 0.1, 'sly': -0.3, 'wry': 0.0, 'deadpan': 0.0, 'bluff': 0.0, 'flustered': 0.1, 'sad': 0.2, 'awe': 0.2, 'proud': 0.2, 'nervous': 0.1, 'dread': 0.2,
       'menace': 0.2, 'epic': 0.2, 'relief': 0.1, 'tender': 0.2, 'whisper': 0.2}


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def bare(t):
    return re.sub(r'\s+', ' ', re.sub(r'\{[a-z]+\}|\[[^\]]*\]|//', ' ', t).replace('*', '')).strip()


# Notes that describe business on stage rather than a sound.
STAGE = {'clearing his throat': 'hesitant and doubtful', 'clearing her throat, formal welcome': 'formal and welcoming', 'delicate cough': 'delicately polite',
         'embarrassed little cough': 'sheepish and embarrassed', 'sipping': 'mildly doubtful', 'mouth full': 'hearty and cheerful', 'offhand, checking his watch': 'offhand and casual',
         'slumping': 'weary and wry', 'passing by, unhinged': 'cheerful and unhinged', 'weakly, from the floor': 'weak and sarcastic',
         'through a loudhailer': 'commanding, shouting', 'as if reading a note': 'mild and helpful', 'distant echo': 'glum and distant', 'tidying absently': 'absent-minded',
         'cowering': 'frightened and indignant', 'calling from below': 'calling out gloomily', 'muttering at a keyboard': 'muttering irritably', 'after a long pause': 'thoughtful',
         'after long reflection': 'flat and considered', 'plain and simple, after a pause': 'plain and simple', 'barely glancing': 'offhand', 'long, slow deliberation': 'slow and ponderous',
         'long rumbling doubt': 'slow, rumbling doubt', 'thrown completely': 'completely thrown', 'brightly, out of nowhere': 'brightly',
         'remembered chat-up line': 'smug and flirtatious', 'amused, dismissive laugh': 'amused and dismissive', 'groggy, hungover groan': 'groggy and hungover',
         'tipsy, hopeful chuckle': 'tipsy and hopeful', 'raucous, mocking laughter': 'raucous and mocking', 'final groan, collapsing': 'utterly spent', 'nervous laugh': 'nervously amused',
         'giddy giggle': 'giddy', 'blissful, satisfied sigh': 'blissful and satisfied', 'wistful sigh': 'wistful', 'mild chuckle': 'mildly amused', 'bursting into laughter': 'delighted and amused',
         'fond laughter': 'fond and amused', 'stifling laughter': 'stifling amusement', 'casually springing the trap': 'casually, springing a trap',
         'staring into his glass, bewildered': 'bewildered and weary', 'muttering gloomily into his beer': 'muttering gloomily', 'blustering, twisting his hat': 'blustering',
         'casually, between sips': 'utterly casual', 'bellowing as he runs out': 'shouting angrily', 'shouting while running, running out of ideas': 'shouting angrily, then faltering',
         'tossing it off': 'tossing it off casually', 'choking, yelping': 'startled yelp', 'choking': 'strained and gasping', 'clearing his throat, quietly solemn': 'quietly solemn',
         'cutting in': 'firmly interrupting', 'without missing a beat': 'instantly, shouting', 'building to a flourish': 'proud, building up', 'building to the turn': 'wry storytelling',
         'trying once more': 'trying patiently once more', 'ironic humming': 'dry irony', 'goggle-eyed': 'astonished', 'exploding': 'bursting with outrage', 'exploding in disbelief': 'outraged disbelief', 'shrieking': 'crying out in alarm', 'wild whoop': 'whooping with delight', 'bellowing': 'shouting', 'faint, stunned': 'faintly shaken', 'holding his breath': 'tense and hushed', 'muffled': 'muffled and glum',
         'cheerfully unrepentant': 'cheerful and unrepentant', 'deliberately, to annoy the press': 'slow, smug and deliberately provoking', 'cheerful non sequitur': 'cheerful and offhand',
         'helpful, with a wink': 'helpful and playful', 'stubborn, squelching defiance': 'stubborn and defiant', 'brisk, missing the point entirely': 'brisk and oblivious',
         'absorbed craftsman': 'absorbed and contented', 'brisk demonstration': 'brisk and demonstrative', 'brisk inventory': 'briskly listing',
         'bone dry': 'bone-dry', 'dry, unimpressed': 'dry and unimpressed', 'faint': 'faintly shaken', 'small': 'small, startled voice', 'patronising': 'patronisingly relieved',
         'sudden idea': 'sudden, excited realisation', 'rapid, exasperated': 'rapid and exasperated', 'flippant and gay': 'flippant and carefree', 'crying out in agony': 'crying out in pain',
         'all charm gone': 'cold and threatening', 'covering his nerves': 'proud, hiding nervousness', 'urging himself on': 'firmly urging himself on', 'an idea forming': 'thoughtful, an idea dawning',
         'a wicked idea dawning': 'sly, an idea dawning', 'earnest literary critic': 'earnest and pretentious', 'running out of steam': 'flustered, trailing off', 'starting to flounder': 'bluffing, starting to flounder',
         'attempting sternness': 'attempting to sound stern', 'mildly amused': 'mildly amused surprise', 'wearily reproachful': 'weary and reproachful', 'grumpy, dismissive': 'grumpy and dismissive',
         'whispering': 'baffled whisper', 'hushing': 'urgent hushed whisper', 'crooning': 'joyful crooning', 'shouting': 'annoyed shouting', 'blaring': 'blaring urgently'}
# Notes that say it all by themselves.
ALONE = {'crying out in alarm', 'whooping with delight', 'cheerful and unrepentant', 'absorbed and contented', 'bone-dry', 'dry and unimpressed', 'faintly shaken', 'small, startled voice', 'patronisingly relieved',
         'sudden, excited realisation', 'rapid and exasperated', 'attempting to sound stern', 'mildly amused surprise', 'weary and reproachful', 'grumpy and dismissive',
         'baffled whisper', 'urgent hushed whisper', 'joyful crooning', 'annoyed shouting', 'blaring urgently', 'strained politeness', 'politely puzzled', 'airy disdain',
         'dangerously calm', 'exquisitely dry', 'utterly defeated', 'grave reproach', 'funereal contempt', 'flat mimicry', 'trembling understatement', 'unhinged cheer', 'fussy concern'}


def join(a, b):
    """Two directions as one, without repeating a word."""
    if not b: return a
    have = {w[:5] for w in re.findall(r'[a-z]{4,}', a)}
    keep = [c.strip() for c in b.split(',') if c.strip() and not any(w[:5] in have for w in re.findall(r'[a-z]{4,}', c))]
    return ', '.join([a, *keep])


def direction(l, level=None):
    """The bracketed direction for a line."""
    m = MOODS[l['m']]; k = level or l['k']; v = l['voice']; narr = v == 'narr'
    base = m['tell'][0 if k < 2 else 1] if narr else m['say'][k - 1]
    note = l['note'].strip(' ,') if level is None else ''
    note = STAGE.get(note, note)
    if note and '[' in l['say']:  # the turn is placed inline
        note = re.split(r'(?:^|,? )then\b', note)[0].strip(' ,')
    if note:
        d = note
        if len(note.split()) <= 2 and l['m'] not in note and note not in ALONE: d = join(base.split(',')[0], note)
        if narr and not re.search(r'narrat|storytell|telling', d): d = f'{d} narration' if len(d.split()) < 4 and ',' not in d and not re.search(r'(ly|ing)$', d.split()[0]) and not d.startswith('with ') and ' the ' not in d else f'narrating, {d}'
    else:
        d = base
        if not narr and l['m'] in PLAIN and v in MANNER and l['w'] not in ALT and l['m'] not in CLASH.get(v, ()): d = join(base, MANNER[v])
    tint = ALT.get(l['w']) or TINT.get(v)
    if tint and len(d) < 48 and ' then ' not in d: d = join(d, tint)
    return d


def turn(d, t):
    """'calm, then angry' moves the second half of the direction to a later sentence."""
    m = re.match(r'(.+?),? then (.+)', d)
    if not m or '[' in t: return d, t
    cuts = [c.end() for c in re.finditer(r'(?://|[.!?])\s+(?=\S)', t) if re.search(r'[A-Za-z]', re.sub(r'\{[a-z]+\}', '', t[c.end():]))]
    if not cuts: return d, t
    at = cuts[-1] if len(t) - cuts[-1] > 8 or len(cuts) == 1 else cuts[-2]
    if '//' in t: at = t.index('//') + 2
    return m.group(1), f'{t[:at].rstrip()} [{m.group(2)}] {t[at:].lstrip()}'


def body(l, sounds=True, pauses=True, turns=True, t=None):
    t = spoken(l['say']) if t is None else t
    if not turns: t = re.sub(r'\[[^\]]*\]\s*', '', t)
    t = re.sub(r'\{([a-z]+)\}\s*', (lambda m: SOUND[m.group(1)] + ' ') if sounds else '', t)
    t = re.sub(r'\s*//\s*(\[)?', (lambda m: ' [pause] ' + (m.group(1) or '')) if pauses else (lambda m: ' ' + (m.group(1) or '')), t)
    t = re.sub(r'\*([^*]+)\*', r'<emphasis>\1</emphasis>' if turns else r'\1', t)
    return re.sub(r'\s+', ' ', t).strip()


def perform(l, d, sounds=True, pauses=True):
    d, t = turn(d, spoken(l['say']))
    if not sounds:
        for s in re.findall(r'\{([a-z]+)\}', t)[:1]: d = join(d, UNSOUNDED[s])
    return f'[{d}] {body(l, sounds, pauses, True, t)}'


def pauses(l):
    parts = [bare(spoken(p)) for p in l['say'].split('//')]
    if len(parts) < 2: return []
    tot = sum(len(p) + 1 for p in parts); acc = 0; out = []
    for p in parts[:-1]:
        acc += len(p) + 1; out.append(round(acc / tot, 3))
    return out


def key_line(l):
    """Punchlines and big moments get a second take up front."""
    return bool(l['beat'] in ('~', '~~') or '//' in l['say'] or '[' in l['say'] or l['k'] == 3)


def temper(l, d):
    """The share of the direction a first take follows. batch.py adjusts it for voices found to run hot or cool."""
    narr = l['voice'] == 'narr'
    if l['m'] == 'whisper' and not narr: return 0.7  # a stage whisper carries better than pure breath
    if HUSH.search(l['note']) and not LOUD.search(l['note']): return 1.0
    t = (TEMPER_NARR if narr else TEMPER).get(l['m'], 1.0)
    if t == 1.0: return 1.0
    t += {1: -0.1, 2: 0.0, 3: 0.06}[l['k']]
    return 1.0 if t > 0.92 else round(max(0.4, t), 2)


def job(l, ch, ref, salt=0, budget=1.0):
    m = MOODS[l['m']]; v = l['voice']; narr = v == 'narr'
    plain = bare(spoken(l['say'])); n = len(plain.split())
    k = LEVEL[l['k']] * (0.75 if narr else 1.0)
    cps = min(17, max(11, ref.get('cps', 14.5)))
    ev = len(re.findall(r'\{', l['say'])); ps = pauses(l)
    stops = len(re.findall(r'[.?!…]+["\']?\s', plain + ' ')) - 1
    exp = 0.35 + len(plain) / cps / m['pace'] * 1.08 + 0.25 * max(0, stops) + 0.7 * ev + 0.4 * len(ps)
    d = direction(l); mild = direction(l, 1); other = direction(l, min(3, l['k'] + (1 if l['note'] == '' else 0)))
    if other == d: other = direction(l, 2 if l['k'] != 2 else 1)
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    mix = temper(l, d)

    def take(i, text, share=1.0, cond=None, dry=False, alt=None, **opt):
        t = {'text': text, 'seed': s + i}
        if share < 0.97: t.update(mix=round(max(0.3, share), 2), alt=alt or body(l, not dry, turns=False), **({'adj': True} if mix < 1 and l['m'] != 'whisper' else {}))
        if cond: t['if'] = cond
        if dry and ev: t['dry'] = True
        if opt: t['opt'] = opt
        return t

    full = perform(l, d)
    takes = [take(0, full, mix)]
    least = 1
    if ev: takes.append(take(1, perform(l, d, sounds=False), mix, dry=True)); least = 2
    elif key_line(l) and budget >= 1: takes.append(take(1, full, min(1.0, mix + (-0.12 if l['m'] in HOT else 0.15)) if mix < 1 else 1.0)); least = 2
    # Words that end in exclamation marks are shouted even undirected, so a softer take leans on a calm reading.
    calm = '[calm, even and conversational] ' + body(l, False, turns=False).replace('?!', '?').replace('!', '.')
    soft = take(3, perform(l, mild, sounds=False), max(0.4, mix * 0.8), 'soft', dry=True, alt=calm) if mix < 1 and l['m'] in HOT else \
        take(3, full if not ev else perform(l, d, sounds=False), mix * 0.65 if mix < 1 else 0.6, 'soft', dry=True)
    takes += [take(2, perform(l, other if mix == 1 else d, sounds=not ev), min(1.0, mix + 0.2) if mix < 1 else 1.0, 'good', dry=True), soft,
              take(4, perform(l, other, sounds=False), mix, 'bad', dry=True, temperature=0.9),
              take(5, perform(l, mild, sounds=False, pauses=False), min(mix, 0.7) if mix < 1 else 1.0, 'bad', dry=True, temperature=0.8, top_p=0.85),
              take(6, plain, 1.0, 'last', dry=True, temperature=0.8, top_p=0.85)]
    j = {'id': l['v'], 'ch': ch, 'who': v, 'voice': v, 'mood': l['m'], 'k': round(k, 2), 'want': sorted({plain, l['t']}), 'words': n,
         'exp': round(exp, 2), 'takes': takes, 'min': least, 'dir': d, 'plain': plain}
    if ps: j['pauses'] = ps; j['beat'] = True
    elif '...' in plain: j['beat'] = True
    if ev: j['event'] = True; j['evs'] = round(0.7 * ev, 2)
    if l['m'] in BREATHY: j['airy'] = True
    if LOUD.search(l['note']): j['loud'] = True
    if len(l['note'].split()) > 2: j['own'] = True
    if l['m'] == 'whisper' or 'whisper' in d or 'hiss' in d: j['raw'] = True
    odd = len(ODD.findall(plain))
    if odd: j['tol'] = round(min(0.6, (0.1 if n > 6 else 0.15 if n > 4 else 0.25 if n > 2 else 0.45) + 0.5 * odd / max(n, 2) + 0.04), 2)
    if least == 1 and budget > 0 and l['m'] in AIM and n > 2: j['floor'] = round(AIM[l['m']] - (0.2 if narr else 0) - (0.2 if l['k'] == 1 else 0) - (0.3 if v == 'marvin' else 0), 2)
    return j


def write(q, phase, jobs):
    os.makedirs(f'{q}/jobs', exist_ok=True)
    json.dump(jobs, open(f'{q}/{phase}.tmp', 'w')); os.replace(f'{q}/{phase}.tmp', f'{q}/jobs/{phase}.json')


def describe(jobs):
    import judge
    ds = sorted({j['dir'] for j in jobs}); vec = dict(zip(ds, judge.describe(ds)))
    for j in jobs: j['tv'] = vec[j['dir']]


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('q')
    ap.add_argument('--only'); ap.add_argument('--chapters', default='0-99'); ap.add_argument('--phase', default='m')
    ap.add_argument('--salt', type=int, default=0); ap.add_argument('--ids'); ap.add_argument('--skip'); ap.add_argument('--budget', type=float, default=1.0)
    ap.add_argument('--group', type=int, default=4); ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    book = json.load(open(a.lines)); lo, hi = (list(map(int, a.chapters.split('-'))) * 2)[:2]
    refs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{a.q}/refs/*.json')}
    only = set(a.only.split(',')) if a.only else None; ids = set(open(a.ids).read().split()) if a.ids else None
    groups, seen = {}, set(open(a.skip).read().split()) if a.skip else set()
    for c in sorted(book, key=int):
        if not lo <= int(c) <= hi: continue
        for l in book[c]:
            if l['v'] in seen or (only and l['voice'] not in only) or (ids is not None and l['v'] not in ids): continue
            if not a.dry and l['voice'] not in refs: continue
            seen.add(l['v']); j = job(l, int(c), refs.get(l['voice'], {}), a.salt, a.budget)
            j['g'] = f"{j['voice']}{len(seen) // 12}"
            groups.setdefault(int(c) // a.group, []).append(j)
    allj = [j for g in groups.values() for j in g]
    if a.dry:
        for j in allj[::40]: print(j['takes'][0]['text'], '|', j['exp'], j.get('tol', ''), j['takes'][0].get('mix', ''))
    else:
        describe(allj)
        for g, js in groups.items(): write(a.q, f'{a.phase}{g:02d}', js)
    print(len(allj), 'lines,', round(sum(j['exp'] for j in allj) / 60, 1), 'min,', round(sum(j['exp'] * j['min'] for j in allj) / 60, 1), 'min of first takes,',
          sum('mix' in j['takes'][0] for j in allj), 'tempered')
