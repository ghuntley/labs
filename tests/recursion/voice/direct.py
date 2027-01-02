"""Turns the directed script into recording batches for kit/batch.py, and picks the best takes.
  node ../story/compile.mjs lines.json
  python direct.py queue lines.json QUEUE PHASE [SECONDS]
  python direct.py pick lines.json QUEUE DEST
  python direct.py fix lines.json QUEUE PHASE DEST

Every line carries its own acting note. Two takes are recorded for each line, one under that
note and one under a plainer reading of the same mood, and the take that lands the feeling wins."""
import glob, json, math, os, re, shutil, sys, tarfile, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
VOICE = {'stranger': 'slade', 'franny': 'guest', 'rachel': 'lenore', 'courier': 'man', 'pilot': 'cop', 'alert': 'comp'}
SOUND = {'laugh': '[laughs]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[takes a breath]', 'hm': '[scoffs]', 'cough': '[coughs]', 'um': '[hesitates]'}
SAY = [(r'\bMr\.', 'Mister'), (r'\bDr\.', 'Doctor'), (r'\bFMS\b', 'F.M.S.'), (r'\bNYPD\b', 'N.Y.P.D.'), (r'\bMEG\b', 'M.E.G.'),
       (r'\bDARPA\b', 'Darpa'), (r'\bNoHo\b', 'NoHo'), (r'é', 'e'), (r'è', 'e'), (r'à', 'a'), (r'\bH\. M\.', 'H. M.')]
MANNER = {'inner': 'inner thought, close and private', 'echo': 'distant and dreamlike'}
PACE = {'n': 1.05, 'amor': 1.15, 'dorothy': 1.12, 'oldman': 1.12, 'bmom': 1.1}
FOREIGN = re.compile(r'Jee|Chercover|Behrman|McL|Rajesh|Timoney|Fawkes|Spiti|Haines|Alzheimer|DARPA|NoHo|déjà|Montauk|Franny|FMS|NYPD|MEG|Kinney|Crowder|Rivelli|Berenstein|rancheros|Queensboro|saguaro|café')
# mood: (arousal shift, valence shift, hot)
AIM = {'warm': (0.02, 0.1), 'tender': (-0.06, 0.06), 'joy': (0.2, 0.14), 'joke': (0.1, 0.14), 'tease': (0.06, 0.1), 'wonder': (0.04, 0.08),
       'curious': (0.05, 0.03), 'think': (0, 0), 'firm': (0.08, -0.03), 'brave': (0.12, 0.05), 'urgent': (0.18, -0.06), 'fear': (0.14, -0.13),
       'dread': (-0.03, -0.1), 'sad': (-0.08, -0.13), 'grief': (0.0, -0.16), 'angry': (0.2, -0.14), 'cross': (0.12, -0.1), 'scorn': (0.08, -0.08),
       'surprise': (0.15, 0.02), 'solemn': (-0.06, -0.07), 'eerie': (-0.06, -0.05), 'cold': (-0.06, -0.08), 'sly': (0, 0.02), 'weary': (-0.1, -0.09),
       'hope': (0.06, 0.12), 'whisper': (-0.08, 0), 'grand': (0.14, 0.06), 'plead': (0.14, -0.14), 'proud': (0.08, 0.1), 'shy': (-0.04, 0),
       'confused': (0.05, -0.04), 'dry': (-0.04, 0), 'tense': (0.06, -0.08), 'calm': (-0.02, 0), 'noir': (-0.02, -0.04)}
HOT = {'joy', 'urgent', 'fear', 'angry', 'plead', 'grief', 'surprise', 'grand'}
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{])')


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)
def bare(t): return re.sub(r'\{[a-z]+\}\s*', '', t).strip()


def script(l, note):
    t = spoken(l['say']); colour = MANNER.get(l.get('fx'))
    tint = lambda n: f'{n}, {colour}' if colour and colour.split()[0] not in n else n
    parts = re.split(r',? then ', note, maxsplit=1); sents = SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = len(sents) - 1 if len(sents) > 2 else 1
        return f"[{tint(parts[0])}] {sounds(' '.join(sents[:k]))} [{parts[1]}] {sounds(' '.join(sents[k:]))}"
    if l['m'] == 'whisper' and l['w'] != 'n': return f'[{tint(note)}] <whisper>{sounds(t)}</whisper>'
    return f'[{tint(note)}] {sounds(t)}'


def job(l, salt=0):
    m = MOODS[l['m']]; v = VOICE.get(l['w'], l['w']); t = spoken(l['say']); plain = bare(t); n = len(plain.split())
    extra = 0.8 * t.count('{')
    exp = (0.4 + len(plain) / 14.0) * m['pace'] * PACE.get(v, 1) + extra
    a, va = AIM[l['m']]; k = 0.7 if v == 'n' else 1
    aim = {'aro': round(a * k, 3), 'val': round(va * k, 3)}
    if m['emo']: aim['emo'] = m['emo']
    if va > 0.05: aim['avoid'] = ['angry', 'disgusted']
    elif va < -0.07: aim['avoid'] = ['happy']
    if l['m'] in ('dry', 'cold', 'eerie'): aim['live'] = 0.15
    if v == 'comp': aim = {'aro': -0.03, 'live': 0}
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    note = l['note'] or m['dir']
    one, two = script(l, note), script(l, m['dir'] if v != 'n' else m['dir'] + ', storytelling')
    mild = f"[{m['dir'].split(',')[0]}, restrained] {plain}"
    takes = [{'text': one, 'seed': s}, {'text': script(l, f"{note}, {m['dir'].split(',')[0]}") if note != m['dir'] else two, 'seed': s + 1},
             {'text': two, 'seed': s + 2, 'mild': mild}, {'text': one, 'seed': s + 3, 'mild': mild},
             {'text': f"[{m['dir']}] {plain}", 'seed': s + 4, 'mild': f'[calm and natural] {plain}', 'temp': 0.8, 'top_p': 0.8},
             {'text': f"[{note}] {plain}", 'seed': s + 5, 'mild': f'[calm and natural] {plain}', 'temp': 0.8, 'top_p': 0.8}]
    j = {'id': l['v'], 'who': l['w'], 'mood': l['m'], 'voice': v, 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'aim': aim,
         'takes': takes, 'least': 2 if n > 2 else 1, 'floor': -0.25 if l['m'] in HOT else -0.45}
    if extra: j['extra'] = extra
    if l['m'] in HOT and v != 'comp': j['hot'] = 1
    elif l['m'] in ('cross', 'tense', 'scorn'): j['top'] = 0.9
    if l['m'] == 'whisper' or 'whisper' in note: j['soft'] = 1; j.pop('hot', None)
    guard(j)
    if FOREIGN.search(l['t']): j['need'] = 0.55 if n <= 3 else 0.78; j['edge'] = 10; j['lost'] = 14
    return j


def guard(j):
    """Keeps the hardest-played lines recognisable. The narrator stays a storyteller."""
    if j.get('hot') and j['voice'] == 'n':
        j.pop('hot'); j['top'] = 0.85; j['floor'] = -0.5
        mild = {'grief': 'heavy, sorrowful storytelling', 'joy': 'warm, delighted storytelling', 'surprise': 'amazed storytelling', 'grand': 'sweeping storytelling'}.get(j['mood'], 'gripping, intense storytelling')
        for t in j['takes'][2:]: t['mild'] = f'[{mild}] ' + bare(re.sub(r'\[[^\]]*\]\s*', '', t['text']))
    elif j.get('hot'):
        j['least'] = 2; j['top'] = 0.9
        if j['words'] > 3: j['mosmin'] = 2.5
    return j


def lines(book): return {l['v']: l for c in sorted(book, key=int) for l in book[c]}


def queued(q):
    return {j['id'] for f in glob.glob(f'{q}/batch/*.json') for j in json.load(open(f))['lines']}


def queue(L, q, phase, size=300, only=None, salt=0):
    os.makedirs(f'{q}/batch', exist_ok=True)
    have = queued(q) if only is None else set()
    jobs = [job(l, salt) for i, l in L.items() if i not in have and (only is None or i in only)]
    # keep story order loosely, grouping voices inside each batch
    batches, cur, tot = [], [], 0
    for j in jobs:
        cur.append(j); tot += j['exp']
        if tot >= size: batches.append(cur); cur, tot = [], 0
    if cur: batches.append(cur)
    for i, b in enumerate(batches):
        b.sort(key=lambda j: j['voice'])
        p = f'{q}/batch/{phase}_{i:02d}.json'; json.dump({'lines': b, 'keep': 1}, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(len(jobs), 'lines in', len(batches), 'batches,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes')


# Gentler directions for lines the first takes overplayed.
EASE = {'urgent': ('pressing and insistent, low and fast', 'serious and concerned, speaking quickly'),
        'angry': ('angry but controlled, through gritted teeth', 'stern and forceful'),
        'fear': ('worried and shaken', 'uneasy and anxious'), 'grief': ('deeply sad, heavy voice', 'sad and quiet'),
        'plead': ('earnest and imploring', 'sincere and heartfelt'), 'joy': ('delighted and excited', 'happy and pleased'),
        'surprise': ('surprised', 'caught off guard'), 'grand': ('confident and commanding', 'assured and steady'),
        'whisper': ('low, quiet and confidential', 'speaking softly'), 'cross': ('annoyed', 'firm and displeased'),
        'tense': ('serious and focused', 'measured and serious'), 'hope': ('hopeful and sincere', 'warm and sincere'),
        'tender': ('gentle and caring', 'warm and quiet'), 'weary': ('tired and low', 'subdued')}


def semis(t, r): return 12 * math.log2(t['f0'] / r['f0']) if t.get('f0') and r.get('f0') else 0.0


def harsh(t, l, r):
    """Why a take that may have passed its checks still deserves another try."""
    if 'mos' not in t or t.get('speech', 0) < 0.15: return 'silent'
    v, st, why = VOICE.get(l['w'], l['w']), semis(t, r), set(filter(None, t['why'].split(',')))
    # Retakes are held to stricter limits; here every take meets the same ones.
    if t['mos'] >= 2.6: why.discard('quality')
    if (t['sim'] >= (0.25 if l['m'] in HOT else 0.3) or t['speech'] < 1.6) and (st <= 11 or l['m'] in HOT): why.discard('voice')
    if why - {'length'}: return t['why']
    if 'length' in why and not (t['mos'] > 3.6 and t['acc'] > 0.95): return 'length'
    if v == 'n': return 'narrator' if abs(st) > 11 or t['mos'] < 3.3 else ''
    if t['mos'] < (2.3 if '{' in l['say'] or t['speech'] < 1.2 else 2.6): return 'rough'
    if st > 16 and t['mos'] < 3.3: return 'shrill'
    if t['speech'] < 1.6 and t['sim'] < 0.2: return 'voice'
    return ''


def rank(t, l, r):
    """One scale for every take of a line, whichever pass recorded it."""
    if 'mos' not in t or t.get('speech', 0) < 0.15: return -99
    v, st = VOICE.get(l['w'], l['w']), semis(t, r)
    why = set(filter(None, t['why'].split(',')))
    s = 7 * min(t['acc'], 0.97) + 1.0 * min(t['mos'], 4.2) + 2.0 * min(t['sim'], 0.7) + 1.1 * max(-1.5, t['feel'])
    s -= 1.5 * max(0, 3.2 - t['mos']) + 0.15 * max(0, st - (8 if v == 'n' else 12)) + 6 * max(0, t['aro'] - 0.95)
    s -= 5 * ('words' in why) + 3 * bool(t.get('capped')) + 0.5 * bool(why & {'pause', 'stray', 'length'}) + (1.5 if harsh(t, l, r) else 0)
    return s


def retake(l, salt):
    j = job(l, salt); m = l['m']; plain = bare(spoken(l['say'])); s = j['takes'][0]['seed']
    one, two = EASE.get(m, (MOODS[m]['dir'].split(',')[0] + ', natural', 'natural and conversational'))
    if j['voice'] == 'n': one, two = {'grief': 'heavy, sorrowful storytelling', 'joy': 'warm, delighted storytelling'}.get(m, 'gripping, measured storytelling'), 'calm, serious storytelling'
    colour = MANNER.get(l.get('fx')); tint = lambda n: f'{n}, {colour}' if colour else n
    calm = plain.replace('!', '.')
    j['takes'] = [{'text': f'[{tint(one)}] {sounds(spoken(l["say"]))}', 'seed': s}, {'text': f'[{tint(one)}] {calm}', 'seed': s + 1, 'temp': 0.9},
                  {'text': f'[{tint(two)}] {plain}', 'seed': s + 2, 'temp': 0.9}, {'text': f'[{two}] {calm}', 'seed': s + 3, 'temp': 0.8, 'top_p': 0.8}]
    for k in ('hot', 'soft'): j.pop(k, None)
    j.update(least=3, rounds=1, more=0, top=0.9 if m in HOT else 0.86, mosmin=3.4 if j['voice'] == 'n' else 2.9, simmin=0.2 if j['words'] <= 3 else 0.33)
    j['aim'] = {**j['aim'], 'aro': round(j['aim'].get('aro', 0) * 0.8, 3)}
    return j


def pick(L, q, dest):
    os.makedirs(dest, exist_ok=True); best = {}; stats = []; n = 0
    work = dest.rstrip('/') + '.all'; os.makedirs(work, exist_ok=True)
    for f in sorted(glob.glob(f'{q}/done/*.tar')):
        mark = f"{work}/{os.path.basename(f)}.ok"
        if not os.path.exists(mark):
            with tarfile.open(f) as t:
                for mem in t.getmembers():
                    if mem.name.endswith('log.jsonl'): mem.name = mem.name.replace('log.jsonl', os.path.basename(f) + '.log')
                    t.extract(mem, work, filter='data')
            open(mark, 'w').close()
    R = json.load(open(f'{q}/refs/refs.json'))
    for f in glob.glob(f'{work}/*/*.log'):
        rows = [json.loads(x) for x in open(f)]; stats.append(rows[0]['stats'])
        for r in rows[1:]:
            for t in r['takes']:
                n += 1; p = f"{os.path.dirname(f)}/{r['id']}.{t['i']}.flac"
                if r['id'] not in L or not os.path.exists(p): continue
                l = L[r['id']]; key = rank(t, l, R[VOICE.get(l['w'], l['w'])])
                if r['id'] not in best or key > best[r['id']][0]: best[r['id']] = (key, t, p)
    for i, (_, t, p) in best.items():
        shutil.copyfile(p, f'{dest}/{i}.flac'); t['weak'] = harsh(t, L[i], R[VOICE.get(L[i]['w'], L[i]['w'])])
    json.dump({i: t for i, (_, t, _) in best.items()}, open(dest.rstrip('/') + '.json', 'w'))
    bad = [i for i, (_, t, _) in best.items() if t['weak']]
    print(len(best), 'of', len(L), 'lines from', n, 'takes;', len(bad), 'weak')
    for i in bad: t = best[i][1]; print(' ', i, L[i]['w'], t['weak'], t.get('mos'), t.get('f0'), '|', L[i]['t'][:70], '=>', t.get('heard', '')[:70])
    return bad


def fix(L, q, phase, dest, size=60):
    """Queues gentler retakes of the weak lines whose first batches are finished."""
    bad = pick(L, q, dest); done, tried = set(), {}
    for f in glob.glob(f'{q}/batch/*.json'):
        name = os.path.basename(f)[:-5]; ids = {j['id'] for j in json.load(open(f))['lines']}
        if os.path.exists(f'{q}/done/{name}.fin'): done |= ids
        for i in ids: tried[i] = tried.get(i, 0) + 1
    busy = {j['id'] for f in glob.glob(f'{q}/batch/*.json') if not os.path.exists(f"{q}/done/{os.path.basename(f)[:-5]}.fin") for j in json.load(open(f))['lines']}
    jobs = [retake(L[i], tried[i]) for i in bad if i in done and i not in busy and tried[i] < 3]
    jobs.sort(key=lambda j: j['voice']); batches, cur, tot = [], [], 0
    for j in jobs:
        cur.append(j); tot += j['exp']
        if tot >= size: batches.append(cur); cur, tot = [], 0
    if cur:
        if batches and tot < size / 3: batches[-1] += cur
        else: batches.append(cur)
    for i, b in enumerate(batches):
        p = f'{q}/batch/{phase}_{i:02d}.json'; json.dump({'lines': b, 'keep': 3}, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(len(jobs), 'retakes in', len(batches), 'batches')


if __name__ == '__main__':
    cmd, L, q = sys.argv[1], lines(json.load(open(sys.argv[2]))), sys.argv[3]
    if cmd == 'queue': queue(L, q, sys.argv[4], float(sys.argv[5]) if len(sys.argv) > 5 else 300)
    elif cmd == 'pick': pick(L, q, sys.argv[4])
    elif cmd == 'fix':
        fix(L, q, sys.argv[4], sys.argv[5])
