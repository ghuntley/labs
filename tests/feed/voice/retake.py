"""Finds the takes that missed their direction and queues retakes for them.
  python retake.py lines.json QUEUE PHASE WORKERS [LIMIT]
  python retake.py pick lines.json QUEUE DEST

Each voice has its own resting level, so a take is judged against what that voice usually does
in that mood. A retake tries three ways back to the direction: a note relative to the earlier take,
a stronger absolute direction, and a second reference clip of the same voice in a fitting mood.
`pick` then chooses the best take of every line across all phases."""
import difflib, glob, json, os, re, shutil, statistics as S, sys, zlib
from direct import MOODS, spoken, sounds, job, queue, direction
VOICE = {}
FLAT = ('nudge',)  # voices meant to sound uncanny


def script(l): return job(l, {})['takes'][0]['text']
def lead(note, t): return f'[{note}] {t}'

# family: (moods, relative note, absolute push, arousal sign, valence sign)
FAM = {
    'joy': ('joy', 'much more joyful and excited', 'bursting with joy', 1, 1),
    'sell': ('hype perky', 'more enthusiastic and upbeat', 'gushing with enthusiasm', 1, 1),
    'bright': ('joke tease cocky', 'more amused and playful', 'clearly amused, smiling as you speak', 0.5, 1),
    'proud': ('hope daze', 'brighter and more uplifted', 'with a lift of gladness in the voice', 0, 1),
    'warm': ('warm', 'warmer and more affectionate', 'with heartfelt warmth', 0, 1),
    'kind': ('kind', 'gentler and kinder', 'softly and kindly', -0.5, 0.5),
    'awe': ('wonder', 'more awestruck', 'filled with awe', 0, 0.5),
    'start': ('surprise curious', 'more animated and intrigued', 'lively and animated', 0.5, 0),
    'hot': ('angry doom', 'angrier and more forceful', 'truly furious', 1, -1),
    'cross': ('cross scorn bitter', 'sharper and more irritated', 'with a sharp edge of irritation', 0.5, -1),
    'scared': ('fear', 'more frightened', 'genuinely afraid', 0.5, -1),
    'urgent': ('urgent', 'more urgent and pressing', 'pressing and urgent', 1, 0),
    'plead': ('plead', 'more desperate and pleading', 'begging desperately', 0.5, -1),
    'hurt': ('sad grief hurt', 'sadder and more heartbroken', 'deeply sorrowful', 0, -1),
    'weary': ('weary', 'wearier and weaker', 'utterly drained', -1, -0.5),
    'bored': ('bored lull', 'flatter and more subdued', 'subdued and unhurried', -1, 0),
    'strong': ('firm grand', 'stronger and more resolute', 'with strong conviction', 0.5, 0),
    'dark': ('dread eerie cold', 'darker and more ominous', 'low and ominous', -0.5, -0.5),
    'calm': ('think grave awkward confused sly chill news', 'more engaged and expressive', 'engaged and expressive', 0, 0),
}
OF = {m: f for f, v in FAM.items() for m in v[0].split()}
HUSH = re.compile(r'quiet|hush|soft|whisper|under (his|her) breath|low\b|murmur|subdued|restrain|icy|cold|dry|deadpan|rueful|wry|weary|tired|faint|weak')
LOUD = re.compile(r'shout|scream|shriek|yell|roar|bellow|explosive|outburst|sudden|rising|excit|soar|exhilar|triumph|alarm|rush|fast')


def load(q):
    """id -> list of (take, job, src) over every phase."""
    out = {}
    for pf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]; d = f'{q}/out/{ph}'
        if not os.path.isdir(d): continue
        have = set(os.listdir(d))
        for j in json.load(open(pf)):
            if j.get('kind') == 'cast' or j['id'] + '.json' not in have: continue
            try: o = json.load(open(f'{d}/{j["id"]}.json'))
            except Exception: continue
            for t in o['takes']:
                name = j['id'] if t['i'] == o['best'] else f"{j['id']}.{t['i']}"
                if name + '.flac' in have: out.setdefault(j['id'], []).append((t, j, f'{ph}/{name}'))
    for ts in out.values(): ts.sort(key=lambda x: bool(x[1].get('keep')))  # the first recording leads
    return out


def lines(book): return {l['v']: l for c in sorted(book, key=int) for l in book[c]}


FILLER = set('oh ah uh ugh aw hm hmm um ha huh and hundred thousand'.split())
ODD = re.compile(r'upcar|omigod|okay|right|gonna|going|wanna|gotta|kinda|unit|null|meg|mal\b|feed|chat|brag|grey|gray')


def words(t):
    t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    return [w for w in (re.sub(r'(.)\1{2,}', r'\1', w) for w in re.findall(r"[a-z']+", t)) if w not in FILLER]


SMALL = set('the a an in on at of to this that it is was'.split())  # slips the transcriber often makes on its own
# Feelings that plainly contradict a direction.
WRONG = {'happy': ('sad', 'disgusted', 'angry'), 'sad': ('happy',), 'angry': ('happy',)}


def dropped(t, j):
    """Words lost, added or swapped outright, which letter-level agreement can forgive."""
    if t['acc'] >= 0.995 or re.search(r'\d', t['heard']) or j.get('need'): return 0
    a, b = words(j['want'][0]), words(t['heard']); n = 0
    for o, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        x, y = ' '.join(a[i1:i2]), ' '.join(b[j1:j2])
        if o == 'equal' or ODD.search(x + ' ' + y) or difflib.SequenceMatcher(None, x, y).ratio() >= 0.6: continue
        if o == 'replace' and "'" in x and x.split("'")[0] == y.split()[0] and j2 - j1 == 2: continue
        n += max(i2 - i1, j2 - j1) * (0.4 if x in SMALL else 1)
    return n


class Ear:
    """Expected arousal and valence for each voice in each mood, learned from the whole recording."""
    def __init__(s, takes, L):
        rows = [(VOICE.get(L[i]['w'], L[i]['w']), L[i]['m'], ts[0][0]) for i, ts in takes.items() if i in L and ts[0][0]['speech'] > 1.2]
        s.g = {k: S.mean(t[k] for _, _, t in rows) for k in ('aro', 'val', 'rng')}
        s.v = {k: {} for k in s.g}; s.m = {k: {} for k in s.g}
        for _ in range(4):
            for k in s.g:
                for key, idx, other, oi in (('v', 0, 'm', 1), ('m', 1, 'v', 0)):
                    acc = {}
                    for r in rows: acc.setdefault(r[idx], []).append(r[2][k] - s.g[k] - getattr(s, other)[k].get(r[oi], 0))
                    getattr(s, key)[k] = {n: sum(a) / (len(a) + 3) for n, a in acc.items()}
        s.sd = {k: S.pstdev([r[2][k] - s.mean(r[0], r[1], k) for r in rows]) for k in s.g}
        s.mos = {}; s.sim = {}
        for v, _, t in rows: s.mos.setdefault(v, []).append(t['mos']); s.sim.setdefault(v, []).append(t['sim'])
        s.mos = {v: S.median(a) for v, a in s.mos.items()}; s.sim = {v: S.median(a) for v, a in s.sim.items()}

    def mean(s, v, m, k): return s.g[k] + s.v[k].get(v, 0) + s.m[k].get(m, 0)

    def want(s, l):
        """Which way this line should lean: (arousal, valence) in -1..1."""
        note = l['note'] or MOODS[l['m']]['dir']; f = FAM.get(OF.get(l['m']))
        if not f or l['w'] in FLAT or re.search(r'\bthen\b', note): return 0, 0
        a, v = f[3], f[4]
        if HUSH.search(note) and a > 0: a = 0
        if LOUD.search(note): a = 1
        if re.search(r'wistful|rueful|bittersweet|wry|dry|deadpan|sheepish|straining|groan|dismay|overwhelm|moved|concern|worr|hid', note): v = 0
        if v < 0 and re.search(r'joy|relief|delight|love|eager|excit|hop|proud|defian|rhythm|steady|scold|indignan', note): v = 0
        if a < 0 and re.search(r'overwhelm|mount|rising|revulsion|horror|concern|anxious', note): a = 0
        return a, v

    def miss(s, t, l):
        """How far a take falls short of its direction, in standard deviations, and why."""
        v = VOICE.get(l['w'], l['w']); a, va = s.want(l); out = []
        for k, d in (('aro', a), ('val', va)):
            if not d: continue
            z = (t[k] - s.mean(v, l['m'], k)) / s.sd[k] * (1 if d > 0 else -1)
            out.append((max(0, -z) * abs(d), f'{k}{"+" if d > 0 else "-"}'))
        if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'dread', 'bored', 'dry', 'lull') and not HUSH.search(l['note'] or '') and l['w'] not in FLAT and t['speech'] > 2:
            out.append((max(0, -(t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng'] - 0.5), 'live'))
        return max(out) if out else (0, '')

    def value(s, t, j, l):
        """One number to choose between takes of the same line."""
        v = j['voice']; a, va = s.want(l); x = 8 * t['acc'] + 0.6 * t['mos'] + 2.5 * min(t['sim'], 0.75)
        for k, d in (('aro', a), ('val', va)):
            if d: x += 0.7 * abs(d) * max(-2.5, min(1.5, (t[k] - s.mean(v, l['m'], k)) / s.sd[k] * (1 if d > 0 else -1)))
        if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'dread', 'bored', 'dry', 'lull') and l['w'] not in FLAT:
            x += 0.25 * max(-2, min(1, (t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng']))
        emo = MOODS[l['m']]['emo'] if (a or va) else []
        x += 0.8 * min(1, sum(t.get('emo', {}).get(e, 0) for e in emo))
        if len(emo) == 1 and va: x -= 0.6 * min(1, sum(t.get('emo', {}).get(e, 0) for e in WRONG.get(emo[0], ())))
        x -= 2.5 * min(2, dropped(t, j))
        r = (t['speech'] - t.get('idle', 0)) / j['exp']
        x -= max(0, r - 1.6) * 2 + max(0, 0.6 - r) * 4 + max(0, t['gap'] - 1.5) * 0.4 + (3 if t.get('capped') else 0)
        for w in filter(None, t['why'].split(',')): x -= {'voice': 1.0, 'quality': 1.0, 'pause': 0.5}.get(w, 6)
        return x - 3 * max(0, 0.3 - t['sim']) * (t['speech'] > 2) - 1.5 * max(0, 2.6 - t['mos']) * (t['speech'] > 2)


REL = {'aro+': 'with more energy and intensity', 'aro-': 'calmer and quieter', 'val+': 'warmer and brighter', 'val-': 'darker and more troubled', 'live': 'livelier and more expressive'}
PUSH = {'aro+': 'with more intensity', 'aro-': 'quietly', 'val+': 'with a smile in the voice', 'val-': 'with real feeling', 'live': 'animated'}


def body(l): return sounds(spoken(l['say']))


def retake(l, t, j, src, why, refs, donors):
    n = job(l, refs, salt=1); s = zlib.crc32(l['v'].encode()) % 100000 + 50000
    note = re.sub(r'@\S+ ', ' ', l['note'] or MOODS[l['m']]['dir']); f = FAM.get(OF.get(l['m']), FAM['calm'])
    fits = t['dur'] < 16 and n['exp'] < 16
    prev = {'src': src, 'text': j['takes'][t['i']]['text']}
    if why in REL:
        own = (why[0] == 'a' and (why[3] == '+') == (f[3] > 0)) or (why[0] == 'v' and (why[3] == '+') == (f[4] > 0))
        rel, push = (f[1], f[2]) if own else (REL[why], PUSH[why])
        strong = f'[{note}, {push}] {body(l)}'
        takes = [{'text': f'[{rel} versus previous] {body(l)}', 'seed': s, 'prev': prev, 'how': 'rel'} if fits else {'text': strong, 'seed': s, 'how': 'push'},
                 {'text': script(l), 'seed': s + 3, 'how': 'again'}]
        d = donors.get((n['voice'], OF.get(l['m'])))
        if d and d[0] != src and n['exp'] < 12: takes.append({'text': script(l), 'seed': s + 1, 'also': {'src': d[0], 'text': d[1]}, 'how': 'also'})
        else: takes.append({'text': strong, 'seed': s + 2, 'how': 'push'})
    else:  # a cleaner, steadier reading
        takes = [{'text': script(l), 'seed': s, 'opt': {'temperature': 0.8, 'top_p': 0.85}, 'how': 'clean'},
                 {'text': script(dict(l, say=re.sub(r'\{[a-z]+\}\s*', '', l['say']).strip())) if '@' not in (l['note'] or '') else script(l), 'seed': s + 1, 'opt': {'temperature': 0.9}, 'how': 'clean'}]
        if why == 'words':  # the same reading with one steady direction and a little more care
            takes = [{'text': lead(direction(l), re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip()), 'seed': s + k, 'opt': {'temperature': 0.95 - 0.1 * k}, 'how': 'clean'} for k in range(2)]
        if why == 'voice' and fits and not re.search(r'\bthen\b', note): takes[1] = {'text': f'[clearer and more natural versus previous, keep the feeling] {body(l)}', 'seed': s + 1, 'prev': prev, 'how': 'rel'}
    n.update(takes=takes, min=len(takes), keep=1, why=why); n.pop('floor', None)
    return n


def candidates(takes, L, ear):
    out = []
    for i, ts in takes.items():
        if i not in L: continue
        l = L[i]; t, j, src = max(ts, key=lambda x: ear.value(x[0], x[1], l)); v = j['voice']
        note = l['note'] or ''; whisper = l['m'] == 'whisper' or 'whisper' in note
        if not t['ok']: out.append((9, 'fix', i, t, j, src)); continue
        if dropped(t, j) >= 1: out.append((8, 'words', i, t, j, src)); continue
        if whisper or t['speech'] < 2 or j['words'] < 4: continue
        rough = (ear.mos.get(v, 4) - t['mos']) / 0.6 + max(0, (ear.sim.get(v, .5) - t['sim']) / 0.12 - 0.5)
        # shouts, sobs and laughter always measure rough
        if MOODS[l['m']].get('peak') or LOUD.search(note) or re.search(r'cry|cries|sob|strain|call|winc|giggl|laugh|gasp|protest|outburst|terror|hyster', note) or '{' in l['say'] or j['voice'] in ('hacker', 'toon', 'nudge'): rough -= 3
        if t['speech'] < 2.5: rough -= 1.5
        m, why = ear.miss(t, l)
        if MOODS[l['m']].get('peak') and m: m += 0.4
        if rough > m and rough > 1.6: out.append((rough, 'voice', i, t, j, src))
        elif m > 0.9: out.append((m, why, i, t, j, src))
    return sorted(out, key=lambda c: -c[0])


def donors(takes, L, ear):
    best = {}
    for i, ts in takes.items():
        if i not in L: continue
        l = L[i]; f = OF.get(l['m'])
        if not f or l['w'] in FLAT or not any(ear.want(l)) or '{' in l['say']: continue
        for t, j, src in ts:
            if not (t['ok'] and 3 < t['speech'] < 8 and t['acc'] > 0.97 and t['sim'] > 0.45): continue
            k = (j['voice'], f); x = ear.value(t, j, l)
            if k not in best or x > best[k][0]: best[k] = (x, src, spoken(l['say']))
    return {k: v[1:] for k, v in best.items()}


if __name__ == '__main__':
    if sys.argv[1] == 'pick':
        L = lines(json.load(open(sys.argv[2]))); q, dest = sys.argv[3], sys.argv[4]; os.makedirs(dest, exist_ok=True)
        takes = load(q); ear = Ear(takes, L); chosen = {}; won = {}
        for i, ts in takes.items():
            if i not in L: continue
            t, j, src = max(ts, key=lambda x: ear.value(x[0], x[1], L[i]))
            how = j['takes'][t['i']].get('how', 'first'); won[how] = won.get(how, 0) + 1
            a, b = f'{q}/out/{src}.flac', f'{dest}/{i}.flac'
            if not os.path.exists(b) or os.path.getsize(a) != os.path.getsize(b): shutil.copyfile(a, b)
            chosen[i] = dict(t, who=j['voice'], mood=j['mood'], src=src, how=how, text=j['takes'][t['i']]['text'])
        json.dump(chosen, open(dest.rstrip('/') + '.json', 'w'))
        print(len(chosen), 'of', len(L), 'lines', won, 'failed checks:', sum(not t['ok'] for t in chosen.values()))
        sys.exit()
    L = lines(json.load(open(sys.argv[1]))); q, phase, workers = sys.argv[2], sys.argv[3], int(sys.argv[4])
    limit = int(sys.argv[5]) if len(sys.argv) > 5 else 150
    refs = json.load(open(f'{q}/refs/refs.json')); takes = load(q); ear = Ear(takes, L); dn = donors(takes, L, ear)
    tried = {j['id'] for pf in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(pf)) if j.get('keep')}
    cs = [c for c in candidates(takes, L, ear) if c[2] not in tried]
    jobs = queue([retake(L[i], t, j, src, why, refs, dn) for _, why, i, t, j, src in cs[:limit]], workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    kinds = {}
    for j in jobs: kinds[j['why']] = kinds.get(j['why'], 0) + 1
    print(len(cs), 'candidates;', len(jobs), 'queued', kinds, round(sum(j['exp'] * len(j['takes']) for j in jobs) / 60, 1), 'minutes')
