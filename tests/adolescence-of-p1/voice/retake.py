"""Chooses the best take of every line, and queues retakes for lines that still fall short.
  python retake.py lines.json QUEUE PHASE WORKERS [LIMIT]
  python retake.py pick lines.json QUEUE DEST

Each voice has its own resting level, so a take is judged against what that voice usually does
in that mood. Retakes lean away from whatever went wrong: a stronger or gentler direction, a
second reference clip of the same voice in a fitting mood, or a cleaner reading."""
import glob, json, os, re, shutil, statistics as S, sys, zlib
from direct import COOL, OWN, PAIR, MOODS, VOICE, LOW, WAYS, spoken, job, queue, script, lead, fallback, directed, even, bare, tame, tint, direction
import weigh as W

# family: (moods, relative note, absolute push, arousal sign, valence sign)
FAM = {
    'joy': ('joy greed', 'much more joyful and excited', 'full of joy', 1, 1),
    'bright': ('joke tease wry', 'more amused and playful', 'clearly amused, smiling as you speak', 0.5, 1),
    'proud': ('proud hope smug', 'brighter and more uplifted', 'with a lift of gladness in the voice', 0, 1),
    'warm': ('warm tender', 'warmer and more affectionate', 'with heartfelt warmth', 0, 1),
    'awe': ('wonder', 'more awestruck', 'filled with awe', 0, 0.5),
    'start': ('surprise curious', 'more animated and intrigued', 'lively and animated', 0.5, 0),
    'hot': ('angry', 'angrier and more forceful', 'with real anger', 1, -1),
    'cross': ('cross scorn', 'sharper and more irritated', 'with a sharp edge of irritation', 0.5, -1),
    'scared': ('fear horror nervous', 'more frightened', 'genuinely afraid', 0.5, -1),
    'urgent': ('urgent panic brisk', 'more urgent and pressing', 'pressing and urgent', 1, 0),
    'plead': ('plead', 'more desperate and pleading', 'pleading from the heart', 0.5, -1),
    'hurt': ('sad grief', 'sadder and more heartbroken', 'deeply sorrowful', 0, -1),
    'weary': ('weary', 'wearier and weaker', 'deeply weary', -1, -0.5),
    'strong': ('firm brave grand', 'stronger and more resolute', 'with strong conviction', 0.5, 0),
    'dark': ('dread eerie cold menace', 'darker and more ominous', 'low and ominous', -0.5, -0.5),
    'calm': ('think solemn shy confused sly tell tense calm deadpan', 'more engaged and expressive', 'engaged and expressive', 0, 0),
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
                if name + '.flac' in have and 'aro' in t: out.setdefault(j['id'], []).append((t, j, f'{ph}/{name}'))
    for ts in out.values(): ts.sort(key=lambda x: bool(x[1].get('keep')))  # the first recording leads
    return out


def lines(book): return {l['v']: l for c in sorted(book, key=int) for l in book[c]}


class Ear:
    """Expected arousal and valence for each voice in each mood, learned from the whole recording."""
    def __init__(s, takes, L):
        seen = {}
        for ts in takes.values():
            for t, j, _ in ts:
                e = W.evidence(t, j)
                if e: seen.setdefault(j['voice'], []).append(e)
        for ts in takes.values():
            for t, j, _ in ts: t['score'], t['ok'], t['why'] = W.score(t, j, W.resting(seen.get(j['voice']), j.get('rest', 0.48), j.get('restv', 0.4)))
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
        if not f or re.search(r'\bthen\b', note) or (l['m'], note) in PAIR or note.startswith('mock') or note in ('reining himself in', 'gently, a hand on his shoulder', 'trembling', 'remembered', 'montage', 'brisk montage', 'urgent, pointing at the console'): return 0, 0
        a, v = f[3], f[4]
        if l['m'] == 'tender': a, v = -0.5, 0.5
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
        if l['m'] not in ('cold', 'eerie', 'whisper', 'weary', 'dread', 'deadpan', 'calm') and not HUSH.search(l['note'] or '') and t['speech'] > 2:
            out.append((max(0, -(t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng'] - 0.5), 'live'))
        return max(out) if out else (0, '')

    def value(s, t, j, l):
        """One number to choose between takes of the same line."""
        v = j['voice']; a, va = s.want(l); x = t['score'] + (20 if t['ok'] else 0)
        if t['speech'] > 1.2:
            for k, d in (('aro', a), ('val', va)):
                if d: x += 0.4 * abs(d) * max(-2.5, min(1.5, (t[k] - s.mean(v, l['m'], k)) / s.sd[k] * (1 if d > 0 else -1)))
            if j['feel'].get('live'): x += 0.15 * max(-2, min(1, (t['rng'] - s.mean(v, l['m'], 'rng')) / s.sd['rng']))
        if t.get('text', '').startswith(('[natural and clear]', 'Direction: serious and steady')): x -= 0.6  # last resorts
        return x

    def best(s, ts, l): return max(ts, key=lambda x: s.value(x[0], x[1], l))


PUSH = {'aro+': 'with more energy and intensity', 'aro-': 'calmer and quieter', 'val+': 'warmer and brighter', 'val-': 'darker and more troubled', 'live': 'livelier and more expressive'}


def retake(l, t, j, src, why, refs, donors, salt=1):
    n = job(l, refs, salt=salt); s = zlib.crc32(l['v'].encode()) % 100000 + 40000 + salt * 1000
    note = tint(l['w'], fallback(l)); f = FAM.get(OF.get(l['m']), FAM['calm']); alt, gentle, strong = (tint(l['w'], w) for w in WAYS[l['m']][:3])
    text = spoken(l['say']); plain = bare(text); turn = len(direction(l)) > 1
    T = lambda x, k, how, temp=0.9, top=0.9, **o: {'text': x, 'seed': s + k, 'opt': {'temperature': temp, 'top_p': top}, 'how': how, **o}
    if why in PUSH:
        own = (why[0] == 'a' and (why[3] == '+') == (f[3] > 0)) or (why[0] == 'v' and (why[3] == '+') == (f[4] > 0))
        push = f[2] if own else PUSH[why]
        takes = [T(directed(f'{note}, {push}', text), 0, 'push'), T(lead(f'{push}, {note}', text), 1, 'push'), T(directed(strong if own else f'{alt}, {push}', text), 2, 'push')]
        d = donors.get((n['voice'], OF.get(l['m'])))
        if d and d[0] != src and n['exp'] < 12: takes.append(T(directed(note, text), 3, 'also', also={'src': d[0], 'text': d[1]}))
    elif why == 'overdone':
        takes = [T(directed(tame(note) + ', with restraint' + LOW, even(text)), 0, 'mild', 0.85, 0.85), T(directed(gentle + LOW, even(text)), 1, 'mild', 0.85, 0.85),
                 T(lead(gentle, even(text)), 2, 'mild', 0.85, 0.85), T(directed(tint(l['w'], COOL.get(l['m'], WAYS[l['m']][1])) + ', understated', even(text)), 3, 'mild', 0.85, 0.85)]
    elif why == 'slow':
        timed = text + f" [audio tokens: {int((n['exp'] * 1.2 + 0.3) * 21.53)}]" if '{' not in text else text
        takes = [T(directed(note + ', at a brisk pace', text), 0, 'brisk'), T(directed(note, timed), 1, 'brisk'), T(lead(alt + ', speaking quickly', text), 2, 'brisk')]
    elif why == 'rushed':
        takes = [T(directed(note + ', slowly and deliberately', text), 0, 'slow'), T(lead(alt + ', unhurried', text), 1, 'slow'), T(directed(gentle + ', taking your time', text), 2, 'slow')]
    elif why == 'words':
        joined = re.sub(r"^(\w+)[.?!] (\w)", lambda m: f"{m[1]}, {m[2] if m[2] == 'I' else m[2].lower()}", plain)
        takes = [T(lead(tame(note), plain), 0, 'clean', 0.8, 0.85), T(directed(alt, plain), 1, 'clean', 0.8, 0.85), T(lead(gentle, joined), 2, 'clean', 0.8, 0.85),
                 T(directed(tame(note), joined), 3, 'clean', 0.75, 0.8)]
    else:  # a cleaner, steadier reading
        takes = [T(directed(f'{tame(note)}, clear and natural', even(text)), 0, 'clean', 0.85, 0.85), T(directed(gentle, even(plain)), 1, 'clean', 0.85, 0.85),
                 T(lead(alt, even(plain)), 2, 'clean', 0.8, 0.85), T(script(l) if turn else directed(alt + ', understated', even(plain)), 3, 'clean', 0.85, 0.85)]
    if why == 'voice' and n['words'] <= 4: takes[1] = T(lead(f'{gentle}, clearly', even(plain)), 1, 'clean', 0.85, 0.85)
    n.update(takes=takes, min=len(takes), keep=1, why=why); n.pop('miss', None)
    return n


def candidates(takes, L, ear):
    out = []
    for i, ts in takes.items():
        if i not in L: continue
        l = L[i]; t, j, src = ear.best(ts, l); v = j['voice']; note = l['note'] or ''
        if not t['ok']:
            w = t['why'].split(',')[0]
            out.append((9 if w in ('words', 'cutoff', 'silent', 'length') else 7, {'words': 'words', 'cutoff': 'words', 'overdone': 'overdone'}.get(w, 'voice'), i, t, j, src)); continue
        if j.get('hush'): continue
        if (t['mos'] < 2.7 and t['speech'] > 0.45 and '{' not in l['say']) or (t['sim'] < 0.2 and t['speech'] > 1.2): out.append((5 - t['mos'], 'voice', i, t, j, src)); continue
        if W.ratio(t, j) < 0.6 and j['words'] >= 2 and l['m'] in ('sad', 'grief', 'tender', 'calm', 'solemn', 'dread'): out.append((2.5, 'rushed', i, t, j, src)); continue
        if t['speech'] < 1.8 or j['words'] < 4: continue
        if W.overdone(t, j): out.append((3 + W.excess(t, j) / 5, 'overdone', i, t, j, src)); continue
        if W.ratio(t, j) > 1.7: out.append((2 + W.ratio(t, j), 'slow', i, t, j, src)); continue
        rough = (ear.mos.get(v, 4) - t['mos']) / 0.6 + max(0, (ear.sim.get(v, .5) - t['sim']) / 0.12 - 0.5)
        # shouts, sobs and laughter always measure rough
        if j.get('hot') or LOUD.search(note) or re.search(r'cry|cries|sob|strain|call|giggl|laugh|gasp|tear', note) or '{' in l['say']: rough -= 3
        if t['speech'] < 2.5: rough -= 1.5
        m, why = ear.miss(t, l)
        hit = sum(t.get('emo', {}).get(e, 0) for e in j['feel'].get('emo', []))
        if hit > 0.6 or (why in ('live', 'aro+') and (t['aro'] > 0.75 or W.excess(t, j) > -1)): m = 0  # it already lands
        if why == 'live' and l['m'] in ('tender', 'sad', 'grief', 'menace', 'shy'): m = 0
        if MOODS[l['m']].get('peak') and m: m += 0.4
        if rough > m and rough > 1.8: out.append((rough, 'voice', i, t, j, src))
        elif m > 1.2: out.append((m, why, i, t, j, src))
        elif t.get('miss', 0) > 0.6 and j.get('miss') and note not in OWN and hit < 0.5 and t['aro'] < 0.8: out.append((1 + t['miss'], 'aro+' if j['feel']['a'] > 0.05 and t['da'] < j['feel']['a'] else 'val+' if j['feel']['v'] > 0.05 else 'val-' if j['feel']['v'] < -0.05 else 'live', i, t, j, src))
    return sorted(out, key=lambda c: -c[0])


def donors(takes, L, ear):
    best = {}
    for i, ts in takes.items():
        if i not in L: continue
        l = L[i]; f = OF.get(l['m'])
        if not f or l['w'] in ('sys', 'think') or not any(ear.want(l)) or '{' in l['say']: continue
        for t, j, src in ts:
            if not (t['ok'] and 3 < t['speech'] < 7 and t['acc'] > 0.97 and t['sim'] > 0.5) or W.excess(t, j) > 0: continue
            k = (j['voice'], f); x = ear.value(t, j, l)
            if k not in best or x > best[k][0]: best[k] = (x, src, spoken(l['say']))
    return {k: v[1:] for k, v in best.items()}


if __name__ == '__main__':
    if sys.argv[1] == 'pick':
        L = lines(json.load(open(sys.argv[2]))); q, dest = sys.argv[3], sys.argv[4]; os.makedirs(dest, exist_ok=True)
        takes = load(q); ear = Ear(takes, L); chosen = {}; won = {}
        for i, ts in takes.items():
            if i not in L: continue
            t, j, src = ear.best(ts, L[i])
            how = j['takes'][t['i']].get('how', 'first'); won[how] = won.get(how, 0) + 1
            a, b = f'{q}/out/{src}.flac', f'{dest}/{i}.flac'
            if not os.path.exists(b) or os.path.getsize(a) != os.path.getsize(b): shutil.copyfile(a, b)
            chosen[i] = dict(t, who=j['who'], voice=j['voice'], mood=j['mood'], src=src, how=how, text=t.get('text') or j['takes'][t['i']]['text'])
        json.dump(chosen, open(dest.rstrip('/') + '.json', 'w'))
        print(len(chosen), 'of', len(L), 'lines', won, 'failed checks:', sum(not t['ok'] for t in chosen.values()))
        sys.exit()
    L = lines(json.load(open(sys.argv[1]))); q, phase, workers = sys.argv[2], sys.argv[3], int(sys.argv[4])
    limit = int(sys.argv[5]) if len(sys.argv) > 5 else 100
    refs = json.load(open(f'{q}/refs/refs.json')); takes = load(q); ear = Ear(takes, L); dn = donors(takes, L, ear)
    tried = {}
    for pf in glob.glob(f'{q}/jobs/*.json'):
        for j in json.load(open(pf)):
            if j.get('keep'): tried[j['id']] = tried.get(j['id'], 0) + 1
    # a line is tried again once, or up to three times while it has no usable take
    cs = [c for c in candidates(takes, L, ear) if tried.get(c[2], 0) < (3 if c[0] >= 7 else 2 if c[1] == 'overdone' else 1)]
    jobs = queue([retake(L[i], t, j, src, why, refs, dn, 1 + tried.get(i, 0)) for _, why, i, t, j, src in cs[:limit]], workers)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    kinds = {}
    for j in jobs: kinds[j['why']] = kinds.get(j['why'], 0) + 1
    print(len(cs), 'candidates;', len(jobs), 'queued', kinds, round(sum(j['exp'] * len(j['takes']) for j in jobs) / 60, 1), 'minutes')
