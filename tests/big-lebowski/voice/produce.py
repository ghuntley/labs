"""Directs the chapters' dialogue for Fish Audio Drama 3, queues it, reviews the takes and packs them into the game.

  python produce.py plan
  python produce.py record PHASE [chapters,voices] [most]
  python produce.py watch [settle]        queue each chapter as its lines are exported
  python produce.py review [all]
  python produce.py retake PHASE [limit] [round] [feel]
  python produce.py status
  python produce.py pack [chapters]

QUEUE is the shared recording queue (see studio.py and batch.py). LINES is a folder of <chapter>.json exported
by ../tools/lines.mjs; without it the lines come from the finished chapters in this checkout.
"""
import collections, glob, json, os, re, struct, subprocess, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor
from num2words import num2words

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from moods import MOODS, RAW, CLEAR, AIRY, LEVEL, HUSHED

Q = os.environ.get('QUEUE', 'queue')
LINES = os.environ.get('LINES', '')
PICKS = os.path.join(HERE, 'picks.json')   # by hand: {key: {"take": "phase:i", "tol": 0.3, "heard": [accepted spelling], "say": prompt}}
GAME = os.path.normpath(os.path.join(HERE, '../../../games/big-lebowski'))
NAMES = {'Jesus Quintana': 'Hay-soos Keentana', 'the Jesus': 'the Hay-soos', 'The Jesus': 'The Hay-soos', 'with Jesus': 'with Hay-soos',
         'Uli': 'Oolie', 'Kieffer': 'Keefer', 'Kiefer': 'Keefer', 'Da Fino': 'Dah Feeno', 'DaFino': 'Dah Feeno', 'Dafino': 'Dah Feeno',
         'Shabbos': 'Shabbis', 'shabbos': 'shabbis', 'Shabbas': 'Shabbis', 'Shomer': 'Showmer', 'Reseda': 'Ruh-seeda', 'Van Nuys': 'Van Nize',
         'Logjammin': 'Log jammin', "Logjammin'": 'Log jamming', "Log Jammin'": 'Log jamming', 'Kahlua': 'Kalooah', 'Kahlúa': 'Kalooah',
         'Karabotsos': 'Kara-bot-sos', 'Kerabatsos': 'Kera-bat-sos', 'Fennario': 'Fen-airy-oh', 'Pilar': 'Pee-lar', 'Biennale': 'Bee-en-nah-lay',
         'Franziska': 'Frantsiska', 'Rolvaag': 'Rollvog', 'Vidal': 'Veedal', 'In-N-Out': 'In and Out', 'Dak To': 'Dak Toe',
         'L.A.': 'L A', 'LA': 'L A', 'LAPD': 'L A P D', 'TV': 'T V', 'VCR': 'V C R', 'VHS': 'V H S', 'DMV': 'D M V', 'P.I.': 'P I', 'UCLA': 'U C L A',
         'Khe Sanh': 'Kay Sahn', 'Achtung': 'Ahktoong', 'Wunderbar': 'Voonderbar', 'Ia Drang': 'Eeah Drang',
         'Knudsens': 'Kanootsens', 'Knudsen': 'Kanootsen', 'shamus': 'shaymus', 'Seamus': 'Shaymus', 'Erev': 'Ehrev', 'Duderino': 'Dooderino',
         'bona fide': 'bona fied', 'Elfranco': 'El Franco', 'a.m.': 'A M', 'p.m.': 'P M', 'O.K.': 'okay', 'OK': 'okay', 'Esq.': 'Esquire', 'Jr.': 'Junior', 'Sr.': 'Senior'}
NAMES = {k: v for k, v in NAMES.items() if k != v}
RX = re.compile(r'(?<![\w])(' + '|'.join(re.escape(k) for k in sorted(NAMES, key=len, reverse=True)) + r')(?![\w])')
# A standing note that keeps a manner or an accent from drifting.
PERSONA = {'uli': 'heavy German accent', 'kiefer': 'German accent', 'franz': 'German accent', 'franziska': 'German accent',
           'maude': 'crisp mid-Atlantic accent', 'knox': 'British accent', 'larry': 'a teenage boy'}
MANNER = {'dude': 'laid-back drawl', 'stranger': 'slow Western drawl'}
PACE = {'dude': .97, 'stranger': .95, 'franz': .9, 'dafino': 1.08, 'brandt': 1.05}
FX_DB = {'phone': -1, 'tv': -2, 'radio': -1.5, 'door': -2.5, 'echo': -1, 'tape': -1}
EVENTS = {'sighs': 'sighs', 'sigh': 'sighs', 'laughs': 'laughs', 'laugh': 'laughs', 'chuckles': 'chuckles', 'chuckle': 'chuckles',
          'gasps': 'gasps', 'gasp': 'gasps', 'groans': 'groans', 'groan': 'groans', 'clears throat': 'clears throat', 'scoffs': 'scoffs',
          'sniffs': 'sniffs', 'giggles': 'giggles', 'yawns': 'yawns', 'coughs': 'coughs', 'snorts': 'snorts', 'exhales': 'exhales'}


def money(m):
    n = m[1].replace(',', ''); big = m[2]
    whole, _, cents = n.partition('.')
    w = num2words(int(whole))
    if big: return (w + (' point ' + ' '.join(num2words(int(c)) for c in cents) if cents else '') + ' ' + big.strip() + ' dollars')
    if cents and int(cents): return f'{w} {num2words(int(cents))}' if len(cents) == 2 else f'{w} dollars'
    return w + (' dollar' if whole == '1' else ' dollars')


def plain(t):
    t = t.replace('’', "'").replace('‘', "'").replace('…', '...')
    t = re.sub(r'["“”*_]', '', t)
    for a, b in ((r'\bMrs\.', 'Missus'), (r'\bMr\.', 'Mister'), (r'\bMs\.', 'Miz'), (r'\bDr\.', 'Doctor'), (r'\bSt\.', 'Saint'), (r'\bvs\.?', 'versus'),
                 (r'\betc\.', 'et cetera'), (r'\s*&\s*', ' and '), (r'%', ' percent'), (r'#(\d)', r'number \1')):
        t = re.sub(a, b, t)
    t = re.sub(r'\$(\d[\d,]*(?:\.\d+)?)(\s+(?:million|billion|thousand|grand))?', money, t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', lambda m: num2words(int(m[1])) + (' o\'clock' if m[2] == '00' else (' oh ' if m[2][0] == '0' else ' ') + num2words(int(m[2]))), t)
    t = re.sub(r'\b(19|20)(\d)0s\b', lambda m: num2words(int(m[0][:4]), to='year')[:-1] + 'ies', t)
    t = re.sub(r"'?\b([2-9])0s\b", lambda m: num2words(int(m[1]) * 10)[:-1] + 'ies', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: num2words(int(m[1]), to='ordinal'), t)
    t = re.sub(r'(?<=\d),(?=\d{3})', '', t)
    t = re.sub(r'\b(1[89]\d\d|20[0-2]\d)\b', lambda m: num2words(int(m[1]), to='year'), t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: num2words(int(m[1])) + ' point ' + ' '.join(num2words(int(c)) for c in m[2]), t)
    t = re.sub(r'\d+', lambda m: num2words(int(m[0])), t)
    t = re.sub(r'\s*(—|–|--)\s*$', '--', t)
    t = re.sub(r'\s*(—|–)\s*', '-- ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'(^|\s)\.\.\.\s*(\w?)', lambda m: m[1] + m[2].upper(), t)
    t = re.sub(r'(\w)\1{3,}', r'\1\1\1', t); t = re.sub(r'\s\.\.\.\s', ' ', t)
    if t and t[-1] not in '.!?-\'': t = t.rstrip(',;:') + '.'
    return t


def respell(m):
    k, t, e = m.group(1), m.string, m.end()
    return NAMES[k] + ('.' if k.endswith('.') and (e == len(t) or re.match(r'\s+[A-Z]', t[e:])) else '')


def spoken(t, role=''):
    t = RX.sub(respell, t.replace('’', "'"))
    # in this script the name only ever means Quintana
    t = re.sub(r'\bJesus\b', 'Hay-soos', t)
    return plain(t)


def chapters():
    if LINES:
        C = []
        for f in glob.glob(f'{LINES}/*.json'):
            try: C.append(json.load(open(f)))
            except ValueError: print('unreadable', f)
        return sorted(C, key=lambda c: (c['n'] or 99, c['id']))
    return json.loads(subprocess.check_output(['node', os.path.join(HERE, '../tools/lines.mjs')]))


def prepare(l, c):
    note = l.get('note') or ''; ev = []
    def take(m):
        e = m[1].strip().lower()
        if e in EVENTS: ev.append(EVENTS[e]); return ' '
        return m[1] + ', '
    note = re.sub(r'[\[(]([^\]\)]*)[\])]', take, note)
    note = re.sub(r'[\[\]{}<>]', '', note).strip(' ,;.')
    if l['mood'] == 'laugh' and not ev: ev = ['laughs']
    if l['mood'] == 'groan' and not ev: ev = ['groans']
    say = spoken(l['text'], l['role'])
    return dict(l, ch=c['id'], id=f"{c['id']}.{l['block']}", voice=l['role'], dir=note, ev=ev[:1], say=say, shown=plain(l['text']), cut=say.endswith('--'))


def plan(unique=True):
    out, seen = [], set()
    for c in chapters():
        for l in c['lines']:
            assert l['mood'] in MOODS, l
            if unique and l['key'] in seen: continue
            seen.add(l['key']); out.append(prepare(l, c))
    return out


# ---------------------------------------------------------------- direction
TAME = [(r'(?i)\b(shriek|screech)\w*', 'crying out'), (r'(?i)\bscream\w*', 'calling out'), (r'(?i)\b(bellow|roar|holler)\w*', 'calling loudly'),
        (r'(?i)\bhysteric\w*', 'frantic'), (r'(?i)\b(shout|yell)\w*', 'calling out'), (r'(?i)\bwail\w*', 'lamenting'), (r'(?i)\bexplosive\b', 'forceful')]
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z"])')
LOW = ', keeping the voice low and grounded'
CALM = {'temperature': 0.85, 'top_p': 0.85}
SUNG = r'\b(half singing|singing along|singing to|sings|crooning|sung)\b'


ANCHOR = {'menace': 'menacing', 'flustered': 'flustered', 'whisper': 'whispering', 'shout': 'calling out loudly', 'laugh': 'laughing', 'pain': 'in pain', 'groan': 'groaning'}


def tame(n):
    for a, b in TAME: n = re.sub(a, b, n)
    return n


def soften(t): return re.sub(r'\?!|!\?', '?', t).replace('!', '.')
def named(note, m): return any(c in note.lower() for c in m['cues'].split())
def join(*p): return ', '.join(x for x in p if x)


def lead(l, note=None):
    """The direction for the first take: the written note, anchored to its mood."""
    m, note = MOODS[l['mood']], l['dir'] if note is None else note
    anchor = ANCHOR.get(l['mood']) or m['say'].split(' and ')[0].split(',')[0]
    if not note: s = m['say']
    elif named(note, m) or l['mood'] == 'calm': s = note
    else: s = f'{anchor}, {note}'
    if l['voice'] in MANNER and len(s) < 90 and 'drawl' not in s and m['heat'] == 1 and l['mood'] not in ('grief', 'sad', 'tender', 'whisper'): s = join(s, MANNER[l['voice']])
    return tame(s) if l['mood'] == 'shout' else s


def voice(l, s): return join(s, PERSONA.get(l['voice']))


def turned(l, body):
    """'first, then second' changes delivery partway through the line."""
    parts = re.split(r',? then ', l['dir'], maxsplit=1); sents = SENT.split(body)
    if len(parts) != 2 or len(sents) < 2 or len(parts[1]) < 4: return None
    k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
    return f"[{voice(l, lead(l, parts[0]))}] {' '.join(sents[:k])} [{parts[1]}] {' '.join(sents[k:])}"


def job(l, rnd=0):
    mood, v = l['mood'], l['voice']; m = MOODS[mood]
    seed = zlib.crc32(l['key'].encode()) % 100000 + rnd * 1000
    text = re.sub(r'--$', '...', l['say']); words = len(text.split())
    body = ''.join(f'[{e}] ' for e in l['ev']) + text
    narr = v == 'stranger'; whis = mood == 'whisper'; sung = bool(re.search(SUNG, l['dir']))
    hush = bool(re.search(HUSHED, l['dir'], re.I)) and not re.search(r'fierce|fury|rage|urgent|bellow|shout|loud', l['dir'])
    key = l.get('how') in ('cue', 'cut')
    g = 0.8 if narr else 1.0
    prof = {a: round(x * g, 2) for a, x in m['prof'].items()}; st = m['st'] * g
    if hush and prof.get('aro', 0) > 0: prof['aro'] = round(prof['aro'] * 0.5, 2); st = min(st, 1.5)
    if 'laughs' in l['ev'] or 'chuckles' in l['ev']: prof['amuse'] = max(prof.get('amuse', 0), 1.0)
    stops = len(re.findall(r'[.?!;:]+\s', text)) + text.count('...')
    exp = (0.3 + len(text) / 15) / (m['pace'] * PACE.get(v, 1)) + 0.25 * stops + (0.8 if l['ev'] else 0)
    d0 = voice(l, lead(l)); first = turned(l, body) or f'[{d0}] {body}'
    P = lambda s, t=text: f'[{voice(l, s)}] {t}'
    second = P(m['say'] if not l['dir'] or (named(l['dir'], m) and len(l['dir']) > 60) else join(m['say'], l['dir']), body)
    even = soften(text)
    T = lambda t, i, **k: dict(text=t, seed=seed + i, **k)
    j = dict(id=l['key'], voice=v, emo=mood, want=list(dict.fromkeys([text, l['shown']])), plain=text, min=2, prof=prof, exp=round(exp, 2),
             cap=round(min(40, exp * 2.2 + 3), 1), words=words, st=round(st, 1), raw=mood in RAW, whis=whis, live=mood not in LEVEL,
             gap=1.8 if mood in ('grief', 'sad', 'pain', 'weary', 'dazed', 'mellow', 'folksy') or '...' in text or re.search(r'\bslow', l['dir']) else 1.3)
    if narr: j['narr'] = 1
    heat = m['heat']
    if heat == 1 and '!' in text and not whis and mood not in LEVEL and m['prof'].get('aro', 0) >= -0.3 and mood not in ('mellow', 'weary', 'dazed'): heat = 0.85
    if hush and heat < 1: heat = min(0.88, heat + 0.1)
    if whis:
        j['takes'] = [T(f'[{d0}] <whisper>{text}</whisper>', 0), T(f'[{d0}] {text}', 1), T(P('hushed, low and confidential'), 2),
                      T(P(m['say'], f'<whisper>{text}</whisper>'), 3, opt=CALM)]
    elif heat < 1 and not sung:
        r1 = round(min(0.9, heat), 2); r3 = round(max(0.42, heat - 0.2), 2)
        held = f'[{tame(d0)}{LOW}] {soften(body)}'
        j.update(plain=even, hot=1, start=1.0 if heat < 0.75 else 0.6,
                 rungs=[{'text': first}, {'text': first, 'mix': r1}, {'text': held}, {'text': f'[{d0}] {body}', 'mix': r3}, {'text': P(m['soft'] + LOW, even), 'mix': 0.6}])
        j['takes'] = [T(first, 0, step=0), T(held, 1, step=1), T(held, 2, step='fix'), T(held, 3, step='fix'),
                      T(P(m['soft'], even), 4, opt=CALM, mix=0.6), T(P(m['soft'] + LOW, even), 5, **{'if': 'last'}, opt={'temperature': 0.8, 'top_p': 0.8})]
    else:
        j['takes'] = [T(first, 0), T(second, 1), T(P(m['strong'], body), 2, **{'if': 'good'}), T(f'[{d0}{LOW}] {even}', 3, **{'if': 'soft'}),
                      T(f'[{d0}] {text}', 4, opt=CALM), T(P(m['soft'], even), 5, **{'if': 'soft'}, opt=CALM),
                      T(P(m['say']), 6, **{'if': 'last'}, opt={'temperature': 0.8, 'top_p': 0.8})]
    if mood in AIRY: j['airy'] = 1
    if l['ev']: j['event'] = 1
    if key: j['keep'] = 4
    if words > 2 and not whis and (mood in CLEAR or key): j['floor'] = 0.3 if key else 0.15
    names = sum(len(n) for n in RX.findall(l['text'])) + (5 if 'Jesus' in l['text'] else 0)
    tol = 0.1 if words > 5 else 0.16 if words > 3 else 0.3 if words > 1 else 0.5
    if v in ('uli', 'kiefer', 'franz', 'franziska'): tol += 0.05; j['tol'] = round(tol, 2)
    if names: j.update(tol=round(tol + min(0.3, names / max(1, len(text)) * 0.6), 2), lost=12 + min(10, names // 2))
    if sung: j.update(tol=0.25, lost=16, simmin=0.15, mosmin=1.8, cap=round(min(40, exp * 3 + 4), 1), wild=1)
    j['desc'] = f"A person speaking in a {m['say']} way. {l['dir']}."
    hand = picks().get(l['key'], {})
    if hand.get('heard'): j['want'] += hand['heard']
    for k in ('tol', 'lost', 'simmin', 'mosmin'):
        if k in hand: j[k] = hand[k]
    return j


def again(l, j, good):
    """Takes for a later round."""
    m = MOODS[l['mood']]; seed = j['takes'][0]['seed']; text = re.sub(r'--$', '...', l['say'])
    hand = picks().get(l['key'], {}).get('say')
    if hand: return [{'text': hand, 'seed': seed + n} for n in range(3)]
    if 'rungs' in j:
        if not good: return j['takes']
        return [{'text': j['takes'][0]['text'], 'seed': seed, 'step': -1}, {'text': j['takes'][0]['text'], 'seed': seed + 1, 'step': 0},
                {'text': f"[{voice(l, m['strong'])}] {text}", 'seed': seed + 2, 'mix': round(min(0.9, m['heat'] + 0.1), 2)}]
    if not good or j['whis']: return [t for t in j['takes'] if t.get('if') != 'good']
    return [{'text': f"[{voice(l, m['strong'])}] {text}", 'seed': seed}, {'text': f"[{voice(l, join(m['strong'], l['dir']))}] {text}", 'seed': seed + 1},
            {'text': f"[{voice(l, lead(l))}, more expressive] {text}", 'seed': seed + 2}]


_picks = None
def picks():
    global _picks
    if _picks is None: _picks = json.load(open(PICKS)) if os.path.exists(PICKS) else {}
    return _picks


# ---------------------------------------------------------------- queueing
_mean = None
def vectors(jobs):
    global _mean
    import ears
    if _mean is None: _mean = ears.describe([f"A person speaking in a {m[k]} way. ." for m in MOODS.values() for k in ('say', 'strong')]).mean(0)
    for j, t in zip(jobs, ears.describe([j['desc'] for j in jobs])): j['tvec'] = [round(float(v), 3) for v in t - _mean]
    return jobs


def queue(phase, jobs, vec=True):
    import studio
    if not jobs: print(phase, 'nothing to queue'); return
    seen = collections.Counter()
    for j in jobs: j['grp'] = f"{j['voice']}-{seen[j['voice']] // 12}"; seen[j['voice']] += 1
    os.makedirs(f'{Q}/jobs', exist_ok=True)
    studio.put(f'{Q}/jobs/{phase}.json', json.dumps(vectors(jobs) if vec else jobs).encode())
    print(phase, len(jobs), 'lines,', round(sum(j['exp'] * j['min'] for j in jobs) / 60, 1), 'min of speech', flush=True)


def refs(): return json.load(open(f'{Q}/refs/refs.json'))


def phases():
    for f in sorted(glob.glob(f'{Q}/jobs/*.json')):
        ph = os.path.basename(f)[:-5]
        if ph.startswith('a'): continue
        d = f'{Q}/out/{ph}'
        yield ph, json.load(open(f)), (set(os.listdir(d)) if os.path.isdir(d) else set())


def queued(): return {j['id'] for _, J, _ in phases() for j in J}


def record(phase, f='', most='0'):
    R = refs(); want = set(f.split(',')) if f and f != '*' else None; done = queued()
    L = [l for l in plan() if l['voice'] in R and l['key'] not in done and (not want or {l['ch'], l['voice'], l['mood']} & want)]
    queue(phase, [job(l) for l in (L[:int(most)] if int(most) else L)])


def idle(): return all(j['id'] + '.zip' in have for _, J, have in phases() for j in J)


def watch(settle='120'):
    """Queues each exported chapter once its file has been left alone for a while."""
    while not os.path.exists(f'{Q}/STOP'):
        try:
            if os.path.exists(f'{Q}/HOLD'): time.sleep(20); continue
            R, done = refs(), queued()
            for c in chapters():
                f = f"{LINES}/{c['id']}.json"
                if LINES and time.time() - os.path.getmtime(f) < float(settle): continue
                jobs = []
                for l in c['lines']:
                    if l['key'] in done or l['role'] not in R or l['mood'] not in MOODS: continue
                    done.add(l['key']); jobs.append(job(prepare(l, c)))
                if jobs: queue(f"c{c['n'] or 99:02d}-{c['id']}-{int(time.time())}", jobs)
            # once everything queued is recorded, give failed lines another go
            if not os.path.exists(f'{Q}/NORETAKE') and done and idle():
                n = len(glob.glob(f'{Q}/jobs/r*.json'))
                if n < 2: retake(f'r{n + 1}', '120', str(n + 1))
        except Exception as e: print('watch:', repr(e), flush=True)
        time.sleep(60)


# ---------------------------------------------------------------- choosing
_seen = {}
def gather():
    """-> {key: (line, job, [(phase, index, take)])}, every take re-rated against its voice's usual delivery."""
    import numpy as np, ears, judge, studio
    R = refs(); tv, files = {}, collections.defaultdict(list)
    for ph, J, have in phases():
        for j in J:
            if j.get('tvec'): tv[j['id']] = j['tvec']
            if j['id'] + '.zip' in have: files[j['id']].append((ph, f"{Q}/out/{ph}/{j['id']}.zip"))
    new = [f for fs in files.values() for _, f in fs if f not in _seen]
    with ThreadPoolExecutor(16) as ex:
        for f, r in zip(new, ex.map(lambda f: studio.read(f, audio=False), new)): _seen[f] = r
    out, acc = {}, collections.defaultdict(list)
    for l in plan():
        if l['key'] not in files or l['voice'] not in R: continue
        j = job(l); j['tvec'] = tv.get(l['key']); j['first'] = j['takes'][0]['text']; out[l['key']] = (l, j, [])
        for _, f in files[l['key']]:
            meta, _, e = _seen[f]
            for k, t in enumerate(meta['takes']):
                if not t.get('silent') and t['dur'] > 1.5: acc[l['voice']].append((t['attr'], e[k]))
    for v, xs in acc.items():
        w = min(1, len(xs) / 12); r = R[v]
        r['base'] = {h: (1 - w) * r['attr'][h] + w * float(np.mean([a[h] for a, _ in xs])) for h in r['attr']}
        r['cmean'] = ((1 - w) * np.array(r['cmean']) + w * np.mean([e[192:] for _, e in xs], 0)).tolist()
        if len(xs) >= 8: own = np.mean([e[:192] for _, e in xs], 0); r['own'] = own / np.linalg.norm(own)
    for key, (l, j, takes) in out.items():
        for ph, f in files[key]:
            meta, _, e = _seen[f]
            for k, t in enumerate(meta['takes']):
                t = dict(t)
                if not t.get('silent'): t['cer'], t['lost'] = ears.errors(j['want'], t['heard'])
                takes.append((ph, k, judge.rate(j, t, e[k], R[l['voice']])))
    return out


def choose(key, takes):
    want = picks().get(key, {}).get('take')
    for t in takes:
        if want == f'{t[0]}:{t[1]}': return t
    return max(takes, key=lambda t: (t[2]['ok'], t[2]['score'])) if takes else None


def review(show=''):
    import numpy as np
    G = gather(); rows = []
    for key, (l, j, takes) in G.items():
        t = choose(key, takes)
        if not t: continue
        r = t[2]; rows.append((l, r, len(takes)))
        if show == 'all' or show == l['voice'] or show == l['ch'] or not r['ok']:
            print(f"{'  ' if r['ok'] else '!!'} {key} {l['id']:22} {l['voice']:9} {l['mood']:11} [{t[0][:6]}:{t[1]}/{len(takes)}] cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} "
                  f"feel{r.get('feel', 0):+.2f} {r['dur']:.1f}/{j['exp']:.1f}s st{r.get('dst', 0):+.0f} {r['why']} | {r.get('said', '')}" + (f" => {r.get('heard', '')}" if r.get('cer', 1) > 0.05 else ''))
    if rows:
        m = lambda k: np.mean([r.get(k, 0) for _, r, _ in rows])
        print(f"{len(rows)} lines, {sum(not r['ok'] for _, r, _ in rows)} below target, {sum(n for *_, n in rows) / len(rows):.2f} takes kept each, "
              f"cer {m('cer'):.3f}, mos {m('mos'):.2f}, sim {m('sim'):.2f}, feel {m('feel'):+.2f}, {sum(r['dur'] for _, r, _ in rows) / 60:.1f} min")
        by = collections.defaultdict(list)
        for l, r, _ in rows: by[l['voice']].append(r)
        if show == 'voices':
            for v, rs in sorted(by.items(), key=lambda x: -len(x[1])):
                print(f"  {v:10} {len(rs):4} bad {sum(not r['ok'] for r in rs):3} " + ' '.join(f"{k} {np.mean([r.get(k, 0) for r in rs]):+.2f}" for k in ('sim', 'mos', 'feel', 'dst', 'q')))
    return G


def retake(phase, limit='120', rnd='1', feel='-0.2'):
    G = gather(); need = []
    for key, (l, j, takes) in G.items():
        t = choose(key, takes)
        if 'take' in picks().get(key, {}): continue
        if not t or not t[2]['ok']: need.append((-9, key, t))
        elif j['words'] > 2 and not j['whis'] and (l['mood'] in CLEAR or 'keep' in j) and t[2]['feel'] < float(feel): need.append((t[2]['feel'], key, t))
    need.sort(key=lambda x: x[0]); jobs = []
    for _, key, t in need[:int(limit)]:
        l = G[key][0]; j = job(l, int(rnd)); j['tvec'] = G[key][1].get('tvec'); good = bool(t and t[2]['ok'])
        j['takes'] = again(l, j, good); j.update(min=3 if good else 2, floor=-9)
        if picks().get(key, {}).get('say'): j.pop('rungs', None)
        jobs.append(j)
    queue(phase, jobs, vec=False)


def status():
    have = {j['id'] for _, J, h in phases() for j in J if j['id'] + '.zip' in h}; by = {}
    for l in plan(False):
        a = by.setdefault(l['ch'], [0, 0]); a[1] += 1; a[0] += l['key'] in have
    print('  '.join(f'{ch} {a}/{b}' for ch, (a, b) in by.items()))
    print('total', sum(a for a, _ in by.values()), '/', sum(b for _, b in by.values()))
    for f in glob.glob(f'{Q}/status/*.json'):
        d = json.load(open(f)); print(' ', os.path.basename(f)[:-5], int(time.time() - d['t']), 's ago', {k: v for k, v in d.items() if k not in ('t', 'held')}, len(d.get('held', [])), 'held')


def pack(only=''):
    import master, studio, numpy as np, soxr
    G = gather(); out = os.environ.get('VOICE_OUT') or os.path.join(GAME, 'assets/voice'); os.makedirs(out, exist_ok=True)
    cache = os.environ.get('VOICE_CACHE', '/tmp/bl/voicecache'); os.makedirs(cache, exist_ok=True)
    want = set(only.split(',')) if only else None
    sync = not os.environ.get('NOLIPS')

    # how lively each take sounds beside the same voice's other takes
    aro = collections.defaultdict(list)
    for key, (l, j, takes) in G.items():
        t = choose(key, takes)
        if t and 'attr' in t[2]: aro[l['voice']].append(t[2]['attr']['Arousal'])
    aro = {v: (float(np.mean(x)), float(np.std(x)) + 1e-3) for v, x in aro.items() if len(x) >= 6}

    def one(l):
        t = choose(l['key'], G[l['key']][2]) if l['key'] in G else None
        if not t: print('MISSING', l['id'], l['text'][:50]); return None
        ph, k, r = t; cut = l['cut']
        fx = l.get('fx') or {'tv': 'tv', 'salnicker': 'tape', 'rolvaag': 'tape', 'stranger': 'narr'}.get(l['voice'], '')
        db = MOODS[l['mood']]['db'] * (0.6 if l['voice'] == 'stranger' else 1) + FX_DB.get(fx, 0)
        c = f"{cache}/{zlib.crc32(f'{ph}|{k}|{fx}|{db}|{cut}'.encode()):08x}-{l['key']}"
        def dry():
            meta, takes, _ = studio.read(f"{Q}/out/{ph}/{l['key']}.zip")
            return master.tidy(takes[k], meta['sr'], cut, 1.4 if l['voice'] in ('dude', 'stranger') else 1.1)
        x = None
        if not os.path.exists(c + '.mp3'):
            x = dry(); y = master.master(x, fx, ['cut'] if cut else [], db)
            open(c + '.cs', 'w').write(str(round(len(y) / master.SR * 100))); open(c + '.mp3', 'wb').write(master.mp3(y))
        if sync and not os.path.exists(c + '.lips') and not os.path.exists(c + '.npy'):
            # lips follow the clean take, delayed as the mastered and encoded clip is
            x = dry() if x is None else x
            np.save(c + '.npy', np.concatenate([np.zeros(int(0.065 * 16000), np.float32), soxr.resample(x, master.SR, 16000).astype(np.float32)]))
        return l, open(c + '.mp3', 'rb').read(), int(open(c + '.cs').read()), c, r
    L = [l for l in plan(False) if not want or l['ch'] in want]
    with ThreadPoolExecutor(4) as ex: done = [r for r in ex.map(one, L) if r]
    if sync:
        import lips
        todo = [d for d in done if not os.path.exists(d[3] + '.lips')]
        for n, (l, _, _, c, r) in enumerate(todo):
            if os.path.exists(c + '.lips'): continue
            lift = 0.0
            if l['voice'] in aro and 'attr' in r: m, sd = aro[l['voice']]; lift = float(np.clip((r['attr']['Arousal'] - m) / sd, -2, 2)) * 0.06
            said = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', r.get('said') or l['say'])
            tr, conf = lips.track(np.load(c + '.npy'), said, l['mood'], l['dir'], l['text'], (l['ev'] or [None])[0], lift)
            if conf < 0.3: print(f"weak alignment {conf:.2f} {l['id']}: {l['text'][:60]}", flush=True)
            open(c + '.lips', 'wb').write(tr); os.remove(c + '.npy')
            if n % 50 == 49: print('aligned', n + 1, 'of', len(todo), flush=True)
    packs = {}
    for r in done: packs.setdefault(r[0]['ch'], []).append(r)
    for ch, items in packs.items():
        off, idx, blob = 0, {}, []
        for l, data, cs, c, _ in items:
            idx[l['key']] = e = [off, len(data), cs, l['mood']]; blob.append(data); off += len(data)
            if sync:
                tr = open(c + '.lips', 'rb').read(); e += [off, len(tr)]; blob.append(tr); off += len(tr)
        head = json.dumps(idx, separators=(',', ':')).encode()
        open(f'{out}/{ch}.bin', 'wb').write(b'VOX1' + struct.pack('<I', len(head)) + head + b''.join(blob))
    print(len(done), 'of', len(L), 'lines,', round(sum(len(d[1]) for d in done) / 1e6, 1), 'MB,', round(sum(d[2] for d in done) / 6000, 1), 'min')


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'plan':
        for l in plan(): print(l['id'], job(l)['takes'][0]['text'])
    else: globals()[cmd](*args)
