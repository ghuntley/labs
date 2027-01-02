"""Finds the takes that missed their direction and queues retakes for them.
  python retake.py lines.json QUEUE PHASE WORKERS [LIMIT]
  python retake.py pick lines.json QUEUE DEST

Each voice has its own resting level, so a take is judged against what that voice usually does
in that mood. A retake tries three ways back to the direction: a stronger direction, another reading,
and a second reference clip of the same voice in a fitting mood.
`pick` then chooses the best take of every line across all phases."""
import difflib, glob, json, os, re, shutil, statistics as S, sys, zlib
from direct import FOREIGN, MOODS, VOICE, LOW, spoken, job, queue, script, lead, aside, tint, tame, gentle, soften
import judge as J

# family: (moods, relative note, absolute push, arousal sign, valence sign)
FAM = {
    'joy': ('joy', 'much more joyful and excited', 'overjoyed and delighted', 1, 1),
    'bright': ('joke tease', 'more amused and playful', 'clearly amused, smiling as you speak', 0.5, 1),
    'proud': ('proud hope', 'brighter and more uplifted', 'with a lift of gladness in the voice', 0, 1),
    'warm': ('warm tender', 'warmer and more affectionate', 'with heartfelt warmth', 0, 1),
    'awe': ('wonder', 'more awestruck', 'filled with awe', 0, 0.5),
    'start': ('surprise curious', 'more animated and intrigued', 'lively and animated', 0.5, 0),
    'hot': ('angry', 'angrier and more forceful', 'angry and indignant', 1, -1),
    'cross': ('cross scorn bitter', 'sharper and more irritated', 'with a sharp edge of irritation', 0.5, -1),
    'scared': ('fear', 'more frightened', 'genuinely afraid', 0.5, -1),
    'urgent': ('urgent tense', 'more urgent and pressing', 'pressing and urgent', 1, 0),
    'plead': ('plead', 'more desperate and pleading', 'pleading earnestly', 0.5, -1),
    'hurt': ('sad grief', 'sadder and more heartbroken', 'deeply sorrowful', 0, -1),
    'weary': ('weary', 'wearier and weaker', 'utterly drained', -1, -0.5),
    'strong': ('firm brave grand', 'stronger and more resolute', 'with strong conviction', 0.5, 0),
    'dark': ('dread eerie cold', 'darker and more ominous', 'low and ominous', -0.5, -0.5),
    'calm': ('think solemn shy confused sly wry calm', 'more engaged and expressive', 'engaged and expressive', 0, 0),
}
OF = {m: f for f, v in FAM.items() for m in v[0].split()}
HUSH = re.compile(r'quiet|hush|soft|whisper|under (his|her) breath|low\b|murmur|subdued|restrain|icy|cold|dry|deadpan|rueful|wry|weary|tired|faint|weak')
LOUD = re.compile(r'shout|scream|shriek|yell|roar|bellow|explosive|outburst|sudden\b|rising|excit|soar|exhilar|triumph|alarm|\brush|fast')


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
                if 'said' in t: j = dict(j, takes=[dict(x, text=t['said']) if k == t['i'] else x for k, x in enumerate(j['takes'])])
                name = j['id'] if t['i'] == o['best'] else f"{j['id']}.{t['i']}"
                if name + '.flac' in have:
                    t['score'], t['ok'], t['why'] = J.score(t, j)  # every phase is held to the same measure
                    out.setdefault(j['id'], []).append((t, j, f'{ph}/{name}'))
    for ts in out.values(): ts.sort(key=lambda x: bool(x[1].get('keep')))  # the first recording leads
    return out


def lines(book): return {l['v']: l for c in sorted(book, key=int) for l in book[c]}


FILLER = set('oh ah uh ugh aw hm hmm um ha huh and hundred thousand'.split())
ODD = re.compile(r'radiya|blanca|carter|zimmerman|vega|strider|bridger|flesher|scape|okay|right|gonna|going|kilotau|tau\b|torus|lemma|offal')

NAMES = re.compile('|'.join(sorted({w.lower() for w in re.findall(r'[A-Za-z]{3,}', FOREIGN.pattern)} | {'yatima', 'kozuch', 'poincar', 'gleisner', 'fomalhaut', 'liesl', 'bonnet', 'pwankaray', 'kozhook', 'bonnay'})))


def words(t):
    t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    return [w for w in re.findall(r"[a-z']+", t) if w not in FILLER]


def dropped(t, j):
    """Words lost, added or swapped outright, which letter-level agreement can forgive."""
    if t['acc'] >= 0.995 or re.search(r'\d', t['heard']): return 0
    a, b = words(j['want'][0]), words(t['heard']); n = 0
    for o, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        x, y = ' '.join(a[i1:i2]), ' '.join(b[j1:j2])
        if o == 'equal' or ODD.search(x + ' ' + y) or difflib.SequenceMatcher(None, x, y).ratio() >= 0.6: continue
        if o == 'replace' and NAMES.search(x):  # an invented name may be heard any way at all
            n += max(0, abs((i2 - i1) - (j2 - j1)) - 1); continue
        if o == 'replace' and "'" in x and x.split("'")[0] == y.split()[0] and j2 - j1 == 2: continue
        n += max(i2 - i1, j2 - j1) * (0.4 if x in ('the', 'a') else 1)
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
        if not f or l['w'] in ('han', 'gui') or re.search(r'\bthen\b', note): return 0, 0
        a, v = f[3], f[4]
        if l['m'] == 'tender': a, v = -0.5, 0.5
        if (HUSH.search(note) or re.search(r'plainly|relie|confess|dawning', note)) and a > 0: a = 0
        if LOUD.search(note): a = 1
        if re.search(r'wistful|rueful|bittersweet|wry|dry|deadpan|sheepish|straining|groan|dismay|overwhelm|moved|concern|worr|hid', note): v = 0
        if v < 0 and re.search(r'joy|relief|delight|love|eager|excit|hop|proud|defian|rhythm|steady|scold|indignan', note): v = 0
        if a < 0 and re.search(r'overwhelm|mount|rising|revulsion|horror|concern|anxious', note): a = 0
        return a, v

    def miss(s, t, l):
        """How far a take falls short of its direction, in standard deviations, and why."""
        v = VOICE.get(l['w'], l['w']); a, va = s.want(l); out = []
        hit = s.hit(t, l)
        for k, d in (('aro', a), ('val', va)):
            if not d: continue
            z = (t[k] - s.mean(v, l['m'], k)) / s.sd[k] * (1 if d > 0 else -1)
            # a take already heard as the right feeling, or already near the top, needs no push
            if k == 'val': z *= 1 - 0.8 * hit
            elif d > 0 and t['aro'] > 0.72: continue
            out.append((max(0, -z) * abs(d), f'{k}{"+" if d > 0 else "-"}'))
        if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'dread', 'serene', 'grief', 'shy', 'sad') and not HUSH.search(l['note'] or '') and l['w'] not in ('han', 'gui') and t['speech'] > 2 and hit < 0.5 and t['aro'] < 0.75:
            out.append((max(0, -(t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng'] - 0.5), 'live'))
        return max(out) if out else (0, '')

    def hit(s, t, l): return min(1, sum(t.get('emo', {}).get(e, 0) for e in MOODS[l['m']]['emo']))

    def value(s, t, j, l):
        """One number to choose between takes of the same line."""
        v = j['voice']; a, va = s.want(l); short = t['speech'] < 1.6; hush = j.get('hush')
        x = 8 * t['acc'] + (0.2 if hush else 0.6) * t['mos'] + (1.5 if short else 2.5) * min(t['sim'], 0.75)
        w = 0.4 if short else 1  # a word or two says little about feeling
        for k, d in (('aro', a), ('val', va)):
            if d: x += w * (0.7 if k == 'aro' else 0.5) * abs(d) * max(-1.8, min(1.0, (t[k] - s.mean(v, l['m'], k)) / s.sd[k] * (1 if d > 0 else -1)))
        if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'dread', 'serene') and l['w'] not in ('han', 'gui'):
            x += 0.25 * w * max(-2, min(1, (t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng']))
        if a or va: x += 0.5 * w * s.hit(t, l)
        x -= 0.4 * min(1, sum(t.get('emo', {}).get(e, 0) for e in (j.get('feel') or {}).get('avoid', [])))
        x -= 1.8 * J.drag(dict(t, speech=max(t['speech'], 1.2)), j) + 2.5 * min(2, dropped(t, j))
        r = (t['speech'] - t.get('idle', 0)) / j['exp']
        x -= max(0, r - 1.6) * 2 + max(0, 0.6 - r) * 4 + max(0, t['gap'] - 1.5) * 0.4 + (3 if t.get('capped') else 0)
        for why in filter(None, t['why'].split(',')): x -= {'voice': 1.0, 'quality': 1.0, 'pause': 0.5, 'overdone': 1.0}.get(why, 6)
        if hush: return x
        x -= 5 * max(0, 0.45 - t['sim']) * (t['speech'] > 1.8) + 1.5 * max(0, 2.6 - t['mos']) * (t['speech'] > 2)
        if '{' not in l['say']: x -= 0.8 * max(0, (3.3 if j.get('hot') else 3.5) - t['mos'])
        return x

REL = {'aro+': 'with more energy and intensity', 'aro-': 'calmer and quieter', 'val+': 'warmer and brighter', 'val-': 'darker and more troubled', 'live': 'livelier and more expressive'}
PUSH = {'aro+': 'with more intensity', 'aro-': 'quietly', 'val+': 'with a smile in the voice', 'val-': 'with real feeling', 'live': 'animated'}


def retake(l, t, j, src, why, refs, donors):
    n = job(l, refs, salt=1); s = zlib.crc32(l['v'].encode()) % 100000 + 50000
    note = re.sub(r'@\S+ ', ' ', l['note'] or MOODS[l['m']]['dir']); f = FAM.get(OF.get(l['m']), FAM['calm'])
    calm = soften(re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip())
    say = lambda d, x=None: aside(tint(l['w'], d), spoken(l['say']) if x is None else x)
    if why == 'over' or (why == 'fix' and J.lean(t, j) > 0):  # the same feeling, held in
        takes = [{'text': say(f'{tame(note)}, {LOW}', calm), 'seed': s, 'how': 'ease'},
                 {'text': say(f'{gentle(l)}, with restraint', calm), 'seed': s + 1, 'how': 'ease'},
                 {'text': say(f'{gentle(l)}, {LOW}', calm), 'seed': s + 2, 'how': 'ease'}]
    elif why == 'short':  # a word or two, said cleanly
        takes = [{'text': lead(tint(l['w'], gentle(l)), calm), 'seed': s, 'how': 'clean'},
                 {'text': lead(tint(l['w'], f'{tame(note)}, clear and natural'), calm), 'seed': s + 1, 'opt': {'temperature': 0.85}, 'how': 'clean'},
                 {'text': lead(tint(l['w'], MOODS[l['m']]['dir']), calm), 'seed': s + 2, 'opt': {'temperature': 0.8, 'top_p': 0.8}, 'how': 'clean'}]
    elif why in REL:
        own = (why[0] == 'a' and (why[3] == '+') == (f[3] > 0)) or (why[0] == 'v' and (why[3] == '+') == (f[4] > 0))
        push = f[2] if own else PUSH[why]
        strong = say(f'{tame(note)}, {push}')
        takes = [{'text': strong, 'seed': s, 'how': 'push'},
                 {'text': script(l), 'seed': s + 3, 'how': 'again'}]
        d = donors.get((n['voice'], OF.get(l['m'])))
        if d and d[0] != src and n['exp'] < 12: takes.append({'text': script(l), 'seed': s + 1, 'also': {'src': d[0], 'text': d[1]}, 'how': 'also'})
        else: takes.append({'text': say(push), 'seed': s + 2, 'how': 'push'})
    else:  # a cleaner, steadier reading
        takes = [{'text': script(l), 'seed': s, 'opt': {'temperature': 0.8, 'top_p': 0.85}, 'how': 'clean'},
                 {'text': script(dict(l, say=re.sub(r'\{[a-z]+\}\s*', '', l['say']).strip())) if '@' not in (l['note'] or '') else script(l), 'seed': s + 1, 'opt': {'temperature': 0.9}, 'how': 'clean'}]
        if why == 'words':  # the same reading with one steady direction and a little more care
            takes = [{'text': lead(note, re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip()), 'seed': s + k, 'opt': {'temperature': 0.95 - 0.1 * k}, 'how': 'clean'} for k in range(2)]
        if why == 'voice':
            takes[1] = {'text': say(f'{tame(note)}, understated and natural', calm), 'seed': s + 1, 'how': 'clean'}
            takes.append({'text': say(gentle(l), calm), 'seed': s + 2, 'how': 'clean'})
    n.update(takes=takes, min=len(takes), keep=1, why=why)
    for k in ('floor', 'rungs', 'start'): n.pop(k, None)
    return n


def candidates(takes, L, ear):
    out = []
    for i, ts in takes.items():
        if i not in L: continue
        l = L[i]; t, j, src = max(ts, key=lambda x: ear.value(x[0], x[1], l)); v = j['voice']
        note = l['note'] or ''; whisper = l['m'] == 'whisper' or 'whisper' in note
        if not t['ok']: out.append((9, 'fix', i, t, j, src)); continue
        if dropped(t, j) >= 1: out.append((8, 'words', i, t, j, src)); continue
        if whisper: continue
        if t['speech'] < 2 or j['words'] < 4:
            if '{' not in l['say'] and (t['mos'] < 2.8 or t.get('st', 0) > 9 or (t['speech'] >= 1.2 and t['sim'] < 0.4)): out.append((4, 'short', i, t, j, src))
            continue
        over = J.excess(t, j) + (1.5 if t['mos'] < 3.3 or t['sim'] < 0.45 else 0)
        if over > 1.5 and not (t['sim'] > 0.62 and t['mos'] > 3.8): out.append((3 + over / 2, 'over', i, t, j, src)); continue
        rough = (ear.mos.get(v, 4) - t['mos']) / 0.6 + max(0, (ear.sim.get(v, .5) - t['sim']) / 0.12 - 0.5)
        # shouts, sobs and laughter always measure rough
        if MOODS[l['m']].get('peak') or LOUD.search(note) or re.search(r'cry|cries|sob|strain|call|winc|giggl|laugh|gasp|protest|outburst|terror|hyster', note) or '{' in l['say'] or j['who'] == 'han': rough -= 3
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
        if not f or l['w'] in ('han', 'gui', 'think', 'clone', 'liana2') or not any(ear.want(l)) or '{' in l['say']: continue
        for t, j, src in ts:
            if not (t['ok'] and 3 < t['speech'] < 8 and t['acc'] > 0.97 and t['sim'] > 0.45) or J.excess(t, j) > 0: continue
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
            chosen[i] = dict(t, who=j['who'], mood=j['mood'], src=src, how=how, text=j['takes'][t['i']]['text'])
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
