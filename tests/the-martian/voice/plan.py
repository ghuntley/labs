# Turns the directed script into recording jobs for batch.py or record.py.
#   python plan.py script.json QUEUE PHASE [chapters] [speakers]
# Each segment of a line is one job, keyed by a hash of speaker, words and direction,
# so editing the script only records what changed. Segments already queued are skipped.
import glob, hashlib, json, os, re, sys, zlib
from moods import MOODS, RAW, PLAIN, TEMPER, TEMPER_NARR, BREATHY, PEAK, CUE
from speak import speak

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
EVENTS = r'\[(sighs|laughs|chuckles|gasps|exhales|groans|clears throat|hesitates|scoffs)\]'

def notes():
    out = {}
    for ln in open(os.path.join(HERE, 'notes.txt'), encoding='utf-8'):
        ln = ln.strip()
        if not ln or ln.startswith('#'): continue
        key, rest = ln.split(' ', 1); d, _, t = rest.partition(' | ')
        d, _, mix = d.partition(' @')
        out[key] = (d.strip(), t.strip() or None, float(mix) if mix else None)
    return out
NOTES = notes()

def level(k): return 0 if k < 0.9 else 2 if k > 1.1 else 1

def default(who, mood, k, kind=''):
    m, c = MOODS[mood], CAST[who]
    if who == 'narr': return m['tell'][0 if k < 0.9 else 1]
    if kind == 'decoy' and mood == 'doubt': return 'dismissive, unconvinced'
    if mood in c.get('moods', {}): return c['moods'][mood]
    d = m['say'][level(k)]
    fits = c.get('fits', '').split() or PLAIN
    return f"{d}, {c['manner']}" if c.get('manner') and mood in fits else d

HUSHED = re.compile(r'^(?!.*then).*\b(hush|quiet|soft|flat|cold[, ]|controlled|numb|iron control|mutter|understated|whisper|murmur|subdued|hollow|the bottom dropping)')
# Directions that ask for restraint or a mixed feeling, which the stock profile of their mood measures poorly.
HELD = re.compile(r'\b(deadpan|dry|dryly|cautious|cautiously|careful|calm|steady|steadying|resigned|faintly|terse|plain|dictating|reporting|unbothered|unimpressed|composed|diplomatic|fighting|keeping|straining|strained|mock|then|but|reluctant|grudging|wistful|rueful|awkward|held|holding)\b')
LOUD = re.compile(r'\b(raising your voice|calling out|venting|frantic|jubilant)')

def strength(s):
    """How far to follow the direction; below 1 the take is tempered."""
    if s.get('mix') is not None: return s['mix']
    narr = s['who'] == 'narr'; c = CAST[s['who']]
    w = (TEMPER_NARR if narr else TEMPER).get(s['mood'], 1.0)
    if w >= 1: return 1.0
    w += (-0.1, 0, 0.1)[level(s['k'])] + c.get('temper', 0)
    if LOUD.search(s['dir']): w += 0.1
    elif '!' in s['body'] and not (s['star'] and HUSHED.search(s['dir'])): w += 0.05
    return 1.0 if w > 0.92 else round(max(0.4, w), 2)

def plain(t): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?[a-z]+>', ' ', t)).replace(' ,', ',').replace(' .', '.').strip()

def segments(script):
    """Every segment of the script with its direction and recording key."""
    out, used = [], set()
    for l in script:
        for i, s in enumerate(l['segs']):
            nk = l['id'] + (f'#{i}' if i else ''); note = NOTES.get(nk)
            if note: used.add(nk)
            d = note[0] if note else default(s['who'], s['mood'], s['k'], l['kind'])
            t = note[1] if note and note[1] else speak(s['say'])
            if not (note and note[1]):
                for w in s.get('emph', []): t = t.replace(w, f'<emphasis>{w}</emphasis>', 1)
            said = f'[{d}] {t}'
            key = hashlib.sha1(json.dumps([s['who'], CAST[s['who']].get('voice', ''), said]).encode()).hexdigest()[:14]
            out.append({**s, 'id': l['id'], 'part': i, 'ch': l['ch'], 'kind': l['kind'], 'dir': d, 'body': t, 'said': said, 'key': key, 'star': bool(note), 'mix': note[2] if note else None})
    missing = set(NOTES) - used
    if missing: raise SystemExit(f'notes.txt names unknown lines: {sorted(missing)}')
    return out

TEENS = {w: ('one', n) for w, n in zip('thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(), 'three four five six seven eight nine'.split())}

def wants(s):
    """Acceptable spellings of what should be heard."""
    body = plain(s['body']); w = [body, s['text'], s['say']]
    w.append(re.sub(r'\bcarbon dioxide\b', 'C O two', body))
    w.append(re.sub(r'\bin the morning\b', 'a m', body))
    w.append(re.sub(r'\b(thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen) (twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)', lambda m: ' '.join(TEENS[m[1]]) + ' ' + m[2], body))
    w.append(re.sub(r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen) (twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)', r'\1 hundred \2', body))
    return list(dict.fromkeys(w))

def job(s, ref, tv=None, salt=0, how=''):
    """how: '' for the first recording, 'hard' or 'soft' for a retake in that direction, 'clean' for a steadier one."""
    m, c = MOODS[s['mood']], CAST[s['who']]; narr = s['who'] == 'narr'
    body = plain(s['body']); words = len(body.split())
    k = s['k'] * c.get('range', 0.75 if narr else 1.0)
    event = bool(re.search(EVENTS, s['body'])); beat = '[pause]' in s['body'] or '...' in s['body']
    stops = len(re.findall(r'[.!?] +', body))
    exp = 0.4 + len(body) / (ref.get('cps', 14) * 0.94 * m['pace']) + 0.25 * stops + (0.8 if event else 0) + (0.4 if '[pause]' in s['body'] else 0)
    exp += 0.4 * len(re.findall(r'\b[A-Z](?:,|\.)', body))
    if re.search(r'\b(slow|groggy|half asleep)', s['dir']): exp *= 1.3
    seed = (zlib.crc32(s['key'].encode()) + salt * 7777) % 100000
    lv, mix, d = level(s['k']), strength(s), s['dir']
    stock = default(s['who'], s['mood'], s['k'], s['kind'])
    also = m['also'][1 if narr else 0]
    if s['mood'] in c.get('moods', {}): also = d
    other = stock if s['star'] and stock != d else also
    if other == d: other = m['tell'][1] if narr else m['say'][1]
    bare = re.sub(EVENTS + r'\s*', '', s['body']).replace('[pause] ', '')
    calm = m['tell'][0] if narr else m['say'][0]
    if s['mood'] in c.get('moods', {}): calm = d
    # pressing harder: more of the same direction when tempered, otherwise a stronger wording
    hmix = min(1.0, mix + 0.2)
    if 'floor' in c and not narr and not (s['star'] and (salt < 2 or HELD.search(d) or HUSHED.search(d) or s['mood'] == 'cold')): hard = m['also'][0] if s['mood'] in c.get('moods', {}) else m['say'][min(2, lv + 1)] if lv < 2 else m['also'][0]  # a restrained voice needs a firmer push
    elif s['star'] and (HUSHED.search(d) or HELD.search(d) or re.search(r'\b(building|turning|breaking|growing|slowly|dawning)\b', d)): hard = d  # keep the restraint
    elif s['star'] and salt and mix >= 1 and s['mood'] in CUE:
        cue = CUE[s['mood']]  # the same intent, led by a plainer word
        fresh = not any(w[:4] in d for w in cue.split() if len(w) > 3 and w != 'deeply')
        hard = other if narr else (f'{cue}, {d}' if fresh else f'clearly {d}') if salt < 2 else other
    elif s['star'] or mix < 1 or s['mood'] in c.get('moods', {}) or s['kind'] == 'decoy' and d == 'dismissive, unconvinced': hard = d if salt < 2 else other
    elif narr: hard = m['tell'][1] if lv == 0 else also
    elif s['mood'] in ('wry', 'joke') and (lv or s['mood'] == 'wry'): hard = also  # its strongest wording is flatter still
    else: hard = m['say'][lv + 1] if lv < 2 else also
    soft, smix = (d, max(0.3, mix * 0.65)) if mix < 1 else (d if s['star'] else calm, 0.6)
    if how == 'soft': soft, smix = d, max(0.3, mix * 0.8) if mix < 1 else 0.75  # a gentler step once a usable take exists

    def take(n, what, text=s['body'], w=mix, **kw):
        t = {'text': f'[{what}] {text}' if what else text, 'seed': seed + n, **kw}
        if w < 0.95 and what: t['mix'] = round(w, 2); t['alt'] = re.sub(r'</?[a-z]+>', '', text)
        return t
    first = take(0, hard, w=hmix) if how == 'hard' else take(0, soft, w=smix) if how == 'soft' else take(0, d, **{'opt': {'temperature': 0.9}}) if how == 'clean' else take(0, other if salt % 2 else d)
    peak = s['star'] and not narr and s['mood'] in PEAK and words > 1 and not salt
    takes = [first] + ([take(1, d, w=mix + 0.15 if mix < 1 else 1.0)] if peak else []) + [  # a tempered peak is tried at two strengths
        take(2, hard, w=hmix, **{'if': 'good'}),
        take(3, soft, w=smix, **{'if': 'soft'}),
        take(4, other, **{'if': 'bad', 'opt': {'temperature': 0.9}}),
        take(5, calm, bare, w=min(mix, 0.6) if mix < 1 else 1.0, **{'if': 'bad', 'opt': {'temperature': 0.8, 'top_p': 0.85}}),
        take(6, '', bare, **{'if': 'last', 'opt': {'temperature': 0.8, 'top_p': 0.85}})]
    j = {'id': s['key'] + (f'-{salt}' if salt else ''), 'key': s['key'], 'line': s['id'], 'part': s['part'], 'ch': s['ch'], 'who': s['who'], 'voice': s['who'],
         'mood': s['mood'], 'k': round(k, 2), 'want': wants(s), 'words': words, 'exp': round(exp, 2), 'takes': takes, 'g': f"{s['who']}{s['ch'] // 4}"}
    if peak: j['min'] = 2
    if s['star']: j['own'] = True
    if event: j['event'] = True
    elif s['mood'] in BREATHY or re.search(r'laugh|chuckl|sigh|breath|exhal|gasp|groggy|amused|grin', s['dir']): j['airy'] = True
    if '!' in body: j['loud'] = True
    if beat: j['beat'] = True
    if tv: j['tv'] = tv
    if s['star'] and HUSHED.search(d):
        j['top'] = 0.72
        if s['mood'] in RAW or s['mood'] in TEMPER: j['k'] = round(k * 0.6, 2)
    if words > 2 and m['feel'] and 'floor' in c and not salt: j['floor'] = c['floor']
    return j

def vectors(segs, cache=os.environ.get('VOICE_WORK', '/tmp/voice') + '/directions.json'):
    import judge
    have = json.load(open(cache)) if os.path.exists(cache) else {}
    new = sorted({s['dir'] for s in segs} - set(have))
    have.update(zip(new, judge.describe(new)))
    if new: os.makedirs(os.path.dirname(cache), exist_ok=True); json.dump(have, open(cache, 'w'))
    return have

def queued(q):
    """Every line job in the queue, with its phase."""
    return [{**j, 'phase': os.path.basename(f)[:-5]} for f in sorted(glob.glob(f'{q}/jobs/*.json')) for j in json.load(open(f)) if 'key' in j]

def enqueue(q, phase, jobs):
    os.makedirs(f'{q}/jobs', exist_ok=True)
    json.dump(jobs, open(f'{q}/jobs/{phase}.tmp', 'w'), separators=(',', ':')); os.replace(f'{q}/jobs/{phase}.tmp', f'{q}/jobs/{phase}.json')
    print(f"{phase}: {len(jobs)} jobs, {sum(j['exp'] for j in jobs) / 60:.0f} min of speech")

def main():
    script, q, phase = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    arg = lambda i: set(sys.argv[i].split(',')) if len(sys.argv) > i and sys.argv[i] != '*' else None
    only, who = arg(4), arg(5)
    segs, seen = [], {j['key'] for j in queued(q)}
    for s in segments(script):
        if (only is None or str(s['ch']) in only) and (who is None or s['who'] in who) and s['key'] not in seen: seen.add(s['key']); segs.append(s)
    refs = {w: json.load(open(f'{q}/refs/{w}.json')) for w in {s['who'] for s in segs}}
    tv = vectors(segs)
    enqueue(q, phase, [job(s, refs[s['who']], tv[s['dir']]) for s in segs])

if __name__ == '__main__': main()
