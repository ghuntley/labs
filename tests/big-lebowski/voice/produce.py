"""Queues the chapters' dialogue for studio.py, reviews the takes and packs them into the game.

  python produce.py plan
  python produce.py record PHASE [chapters,voices]
  python produce.py watch            queue each chapter as its lines are exported
  python produce.py review
  python produce.py retake PHASE [limit] [reasons]
  python produce.py pack [chapters]

QUEUE is the shared recording queue. LINES is a folder of <chapter>.json exported by ../tools/lines.mjs;
without it the lines come from the finished chapters in this checkout.
"""
import glob, json, math, os, re, struct, subprocess, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor
from num2words import num2words

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from moods import MOODS, HOT, HUSHED, COMIC, LEVEL

Q = os.environ.get('QUEUE', 'queue')
LINES = os.environ.get('LINES', '')
GAME = os.path.normpath(os.path.join(HERE, '../../../games/big-lebowski'))
NAMES = {'Jesus Quintana': 'Hay-soos Keentana', 'the Jesus': 'the Hay-soos', 'The Jesus': 'The Hay-soos', 'with Jesus': 'with Hay-soos',
         'Uli': 'Oolie', 'Kieffer': 'Keefer', 'Kiefer': 'Keefer', 'Da Fino': 'Dah Feeno', 'DaFino': 'Dah Feeno', 'Dafino': 'Dah Feeno',
         'Shabbos': 'Shabbis', 'shabbos': 'shabbis', 'Shabbas': 'Shabbis', 'Shomer': 'Showmer', 'Reseda': 'Ruh-seeda', 'Van Nuys': 'Van Nize',
         'Logjammin': 'Log jammin', "Logjammin'": 'Log jamming', "Log Jammin'": 'Log jamming', 'Kahlua': 'Kalooah', 'Kahlúa': 'Kalooah',
         'Karabotsos': 'Kara-bot-sos', 'Kerabatsos': 'Kera-bat-sos', 'Fennario': 'Fen-airy-oh', 'Pilar': 'Pee-lar', 'Biennale': 'Bee-en-nah-lay',
         'Franziska': 'Frantsiska', 'Rolvaag': 'Rollvog', 'Vidal': 'Veedal', 'In-N-Out': 'In and Out', 'Dak To': 'Dak Toe',
         'L.A.': 'L A', 'LA': 'L A', 'LAPD': 'L A P D', 'TV': 'T V', 'VCR': 'V C R', 'VHS': 'V H S', 'DMV': 'D M V', 'P.I.': 'P I', 'UCLA': 'U C L A',
         'Khe Sanh': 'Kay Sahn', 'Achtung': 'Ahktoong', 'Wunderbar': 'Voonderbar', 'Ia Drang': 'Eeah Drang',
         'a.m.': 'A M', 'p.m.': 'P M', 'O.K.': 'okay', 'OK': 'okay', 'Esq.': 'Esquire', 'Jr.': 'Junior', 'Sr.': 'Senior'}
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
    t = re.sub(r'^\.\.\.\s*(\w?)', lambda m: m[1].upper(), t); t = re.sub(r'\s\.\.\.\s', ' ', t)
    if t and t[-1] not in '.!?-\'': t = t.rstrip(',;:') + '.'
    return t


def respell(m):
    k, t, e = m.group(1), m.string, m.end()
    return NAMES[k] + ('.' if k.endswith('.') and (e == len(t) or re.match(r'\s+[A-Z]', t[e:])) else '')


def spoken(t, role=''):
    t = RX.sub(respell, t.replace('’', "'"))
    if role == 'quintana': t = re.sub(r'\bJesus\b', 'Hay-soos', t)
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
    m = MOODS[l['mood']]
    if l['mood'] == 'laugh' and not ev: ev = ['laughs']
    if l['mood'] == 'groan' and not ev: ev = ['groans']
    return dict(l, ch=c['id'], id=f"{c['id']}.{l['block']}", voice=l['role'], dir=note or m['plain'], ev=ev[:1],
                say=spoken(l['text'], l['role']), shown=plain(l['text']))


def plan(unique=True):
    out, seen = [], set()
    for c in chapters():
        for l in c['lines']:
            assert l['mood'] in MOODS, l
            if unique and l['key'] in seen: continue
            seen.add(l['key']); out.append(prepare(l, c))
    return out


FEEL = {'joy': 'overjoyed', 'awe': 'awestruck', 'surprise': 'surprised', 'menace': 'menacing', 'contempt': 'contemptuous', 'fear': 'frightened',
        'panic': 'panicking', 'grief': 'grief-stricken', 'pain': 'in pain', 'laugh': 'laughing', 'shout': 'shouting', 'groan': 'groaning',
        'smile': 'smiling', 'folksy': 'folksy storytelling'}


def script(l, d=None, turns=True):
    d = d or l['dir']
    # Many directions describe blocking. Name the feeling too, so the actor always has it.
    if d == l['dir'] and d != MOODS[l['mood']]['plain'] and l['mood'] not in ('calm', 'whisper'): d = f"{FEEL.get(l['mood'], l['mood'])}, {d}"
    if l['mood'] == 'whisper' and 'whisper' not in d: d = 'whispering quietly, ' + d
    if l['voice'] in MANNER and l['mood'] not in HOT and MOODS[l['mood']]['aro'] < 0.1: d = f"{MANNER[l['voice']]}, {d}"
    if l['voice'] in PERSONA: d = f"{PERSONA[l['voice']]}, {d}"
    ev = ''.join(f'[{e}] ' for e in l['ev']) if turns else ''
    body = f"<whisper>{l['say']}</whisper>" if l['mood'] == 'whisper' and turns else l['say']
    return f'[{d}] {ev}{body}'


def target(l):
    a = MOODS[l['mood']]['aro']
    if a > 0 and re.search(HUSHED, l['dir'], re.I) and not re.search(r'fierce|fury|rage|urgent|bellow|shout', l['dir']): a = min(a, 0.08 if l['mood'] in HOT else 0.02)
    return round(a * (0.8 if l['voice'] == 'stranger' else 1), 3)


def seconds(l):
    t = l['say']; m = MOODS[l['mood']]
    stops = max(0, len(re.findall(r'[.!?]+(?:\s|$)', t)) - 1)
    s = (0.2 + len(t) / 15.5 + 0.3 * stops + 0.12 * len(re.findall(r'[,;:]|--', t))) / (m['pace'] * PACE.get(l['voice'], 1))
    return round(max(0.7, s) + (0.7 if l['ev'] else 0), 2)


def job(l, jid=None, takes=None, **kw):
    m = MOODS[l['mood']]; say = l['say']; words = len(say.split())
    names = sum(len(n) for n in RX.findall(l['text']))
    need = (0.6 if words <= 2 else 0.75 if words <= 4 else 0.86) - min(0.35, names / max(1, len(say)) * 0.6)
    if l['voice'] in ('uli', 'kiefer', 'franz', 'franziska'): need -= 0.06
    feel = dict(aro=target(l), val=round(m['val'] * (0.8 if l['voice'] == 'stranger' else 1), 3), emo=m['emo'], avoid=m['avoid'], live=0.1 if l['mood'] in LEVEL else 0.3)
    if l['mood'] in HOT: feel['vw'] = 0.25
    jid = jid or l['key']; seed = zlib.crc32(jid.encode()) % 100000
    both = f"{m['plain']}, {l['dir']}" if l['dir'] != m['plain'] else m['plain']
    push = dict(text=script(l, both), seed=seed + 1)
    j = dict(id=jid, key=l['key'], voice=l['voice'], want=list(dict.fromkeys([say, l['shown']])), words=words, need=round(max(0.45, need), 2),
             exp=seconds(l), feel=feel, hot=l['mood'] in HOT,
             takes=takes or [dict(text=script(l), seed=seed), dict(text=script(l), seed=seed + 1, opt={'temperature': 0.9}),
                             dict(text=script(l, both, False), seed=seed + 2, opt={'temperature': 0.85, 'top_p': 0.85}),
                             dict(text=script(l, m['plain'], False), seed=seed + 3, opt={'temperature': 0.75, 'top_p': 0.8})])
    if not takes:
        heat = abs(feel['aro'])
        if l['mood'] in HOT and heat >= 0.1:
            j.update(min=2, sure=0.8, floor=-0.1, extra=1); feel['w'] = 2.0; j['takes'][1] = push
            j['takes'][2] = dict(text=script(l, f"intensely, {m['plain']}", False), seed=seed + 2)
        elif l['mood'] in COMIC or l.get('how') in ('cue', 'cut'): j.update(floor=-0.1, extra=1); feel['w'] = 1.6; j['takes'][1] = push
        elif heat >= 0.09: j.update(floor=-0.25, extra=1); feel['w'] = 1.5; j['takes'][1] = push
    if names: j['lost'] = 12 + min(10, names // 2)
    if l['ev']: j['lost'] = max(j.get('lost', 12), 16)
    if l['mood'] == 'whisper' or re.search('whisper|hiss', l['dir']): j.update(mosmin=1.8, simmin=0.1)
    if re.search(r'\b(sing|singing|sung|humming|mumbling an old)', l['dir']): j.update(mosmin=2.0, simmin=0.15, need=min(j['need'], 0.7))
    j.update(kw)
    return j


def queue(phase, jobs, size=10):
    if not jobs: print(phase, 'nothing to queue'); return
    runs = {}
    for j in jobs: runs.setdefault(j['voice'], []).append(j)
    blocks = []
    for v, r in runs.items():
        k = math.ceil(len(r) / size)
        for b in range(k):
            part = r[b * size:(b + 1) * size]
            for j in part: j['w'] = f'{v}{b}'
            blocks.append(((b + 0.5) / k, part))
    jobs = [j for _, part in sorted(blocks, key=lambda x: x[0]) for j in part]
    p = f'{Q}/jobs/{phase}.json'
    json.dump(jobs, open(f'{Q}/{phase}.tmp', 'w')); os.replace(f'{Q}/{phase}.tmp', p)
    print(phase, len(jobs), 'jobs,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min of audio', flush=True)


def refs(): return json.load(open(f'{Q}/refs/refs.json'))


def queued(): return {j['key'] for p in glob.glob(f'{Q}/jobs/*.json') for j in json.load(open(p)) if 'key' in j}


def record(phase, f=''):
    R = refs(); want = set(f.split(',')) if f else None; done = queued()
    queue(phase, [job(l) for l in plan() if l['voice'] in R and l['key'] not in done and (not want or {l['ch'], l['voice']} & want)])


def idle():
    for f in glob.glob(f'{Q}/jobs/*.json'):
        d = f'{Q}/out/{os.path.basename(f)[:-5]}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
        if any(j['id'] + '.json' not in have for j in json.load(open(f))): return False
    return True


def watch(settle='120'):
    """Queues each exported chapter once its file has been left alone for a while."""
    while not os.path.exists(f'{Q}/STOP'):
        try:
            import casting
            if os.path.exists(f'{Q}/HOLD'): time.sleep(30); continue
            casting.auto(Q)
            R, done = refs(), queued()
            for f in sorted(glob.glob(f'{LINES}/*.json')):
                if time.time() - os.path.getmtime(f) < float(settle): continue
                c = json.load(open(f)); jobs = []
                for l in c['lines']:
                    if l['key'] in done or l['role'] not in R or l['mood'] not in MOODS: continue
                    done.add(l['key']); jobs.append(job(prepare(l, c)))
                if jobs: queue(f"b{c['n'] or 99:02d}-{c['id']}-{int(time.time())}", jobs)
            # once everything queued is recorded, give failed takes another go
            if not os.path.exists(f'{Q}/NORETAKE') and done and idle():
                retake(f'r{int(time.time())}', '80', 'missing,words,length,pause,voice,quality,cutoff')
        except Exception as e: print('watch:', e, flush=True)
        time.sleep(60)


def results():
    R = {}
    for p in sorted(glob.glob(f'{Q}/jobs/*.json')):
        d = f'{Q}/out/{os.path.basename(p)[:-5]}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        if not have: continue
        for j in json.load(open(p)):
            if 'key' in j and j['id'] + '.json' in have:
                r = json.load(open(f"{d}/{j['id']}.json"))
                t = next((t for t in r['takes'] if t['i'] == r['best']), None)
                R.setdefault(j['key'], []).append((t, f"{d}/{j['id']}.flac"))
    return R


def best(c):
    c = [x for x in c if x[0]]
    return max(c, key=lambda x: (x[0]['ok'], x[0]['score'])) if c else (None, None)


def weak(l, t, ref):
    if not t: return 'missing'
    if not t['ok']: return t['why']
    want = target(l); rest = 0.48 + 0.6 * (ref['aro'] - 0.48)
    if t['speech'] > 1.2 and abs(want) >= 0.1 and not any(t['emo'].get(e, 0) > 0.5 for e in MOODS[l['mood']]['emo']) and (t['aro'] - rest) / want < 0.25: return 'underplayed'
    if t['speech'] > 3 and l['mood'] not in LEVEL and t['rng'] < 3.5: return 'monotone'
    if t['speech'] > 3 and t['mos'] < (2.5 if l['mood'] in HOT else 3.2) and l['mood'] != 'whisper' and not re.search('whisper|hiss', l['dir']): return 'rough'
    return ''


def review(show=True):
    R, F, out = results(), refs(), []
    for l in plan():
        if l['key'] not in R: continue
        t = best(R[l['key']])[0]; w = weak(l, t, F[l['voice']])
        if w:
            out.append((l, w, len(R[l['key']])))
            if show: print(f"{l['id']:24} {l['voice']:9} {l['mood']:11} {w:12} " + (f"aro={t['aro']} sim={t['sim']} mos={t['mos']} | {l['text'][:60]} => {t['heard'][:60]}" if t else l['text'][:60]))
    if show: print(len(out), 'weak of', len(R))
    return out


def retake(phase, limit='60', only=''):
    W = [w for w in review(False) if w[2] < 3 and (not only or any(o in w[1] for o in only.split(',')))]
    W.sort(key=lambda w: (w[1] in ('underplayed', 'monotone', 'rough'), -abs(MOODS[w[0]['mood']]['aro'])))
    jobs = []
    for l, w, n in W[:int(limit)]:
        m = MOODS[l['mood']]; jid = f"{l['key']}r{n}"; s = zlib.crc32(jid.encode()) % 100000
        strong = f"intensely, {l['dir']}" if w in ('underplayed', 'monotone') else l['dir']
        j = job(l, jid, [dict(text=script(l, strong), seed=s), dict(text=script(l, f"{m['plain']}, {l['dir']}", False), seed=s + 1),
                         dict(text=script(l, m['plain'], False), seed=s + 2, opt={'temperature': 0.85})], min=2)
        j['feel']['w'] = 1.5; jobs.append(j)
    queue(phase, jobs)


def status():
    R = results(); L = plan(False); by = {}
    for l in L:
        a = by.setdefault(l['ch'], [0, 0]); a[1] += 1; a[0] += bool(best(R.get(l['key'], []))[0])
    for ch, (a, b) in by.items(): print(f'{ch:16} {a}/{b}')
    print('total', sum(a for a, _ in by.values()), '/', len(L))


def pack(only=''):
    import soundfile as sf, master
    R = results(); out = os.path.join(GAME, 'assets/voice'); os.makedirs(out, exist_ok=True)
    cache = os.environ.get('VOICE_CACHE', '/tmp/bl/voicecache'); os.makedirs(cache, exist_ok=True)
    want = set(only.split(',')) if only else None

    def one(l):
        t, f = best(R.get(l['key'], []))
        if not t: print('MISSING', l['id'], l['text'][:50]); return None
        fx = l.get('fx') or {'tv': 'tv', 'salnicker': 'tape', 'rolvaag': 'tape', 'stranger': 'narr'}.get(l['voice'], '')
        db = MOODS[l['mood']]['db'] * (0.6 if l['voice'] == 'stranger' else 1) + FX_DB.get(fx, 0)
        cut = l['say'].endswith('--')
        c = f"{cache}/{zlib.crc32(f'{f}|{fx}|{db}|{cut}'.encode()):08x}-{l['key']}"
        if os.path.exists(c + '.mp3'): return l, open(c + '.mp3', 'rb').read(), int(open(c + '.cs').read())
        a, sr = sf.read(f, dtype='float32')
        y = master.master(master.tidy(a, sr, cut, 1.4 if l['voice'] in ('dude', 'stranger') else 1.1), fx, ['cut'] if cut else [], db)
        data, cs = master.mp3(y), round(len(y) / master.SR * 100)
        open(c + '.cs', 'w').write(str(cs)); open(c + '.mp3', 'wb').write(data)
        return l, data, cs
    L = [l for l in plan(False) if not want or l['ch'] in want]
    with ThreadPoolExecutor(4) as ex: done = [r for r in ex.map(one, L) if r]
    packs = {}
    for r in done: packs.setdefault(r[0]['ch'], []).append(r)
    for ch, items in packs.items():
        off, idx, blob = 0, {}, []
        for l, data, cs in items: idx[l['key']] = [off, len(data), cs, l['mood']]; blob.append(data); off += len(data)
        head = json.dumps(idx, separators=(',', ':')).encode()
        open(f'{out}/{ch}.bin', 'wb').write(b'VOX1' + struct.pack('<I', len(head)) + head + b''.join(blob))
    print(len(done), 'of', len(L), 'lines,', round(sum(len(d) for _, d, _ in done) / 1e6, 1), 'MB,', round(sum(cs for *_, cs in done) / 6000, 1), 'min')


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'plan':
        for l in plan(): print(l['id'], script(l))
    else: globals()[cmd](*args)
