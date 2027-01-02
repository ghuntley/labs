"""Directs the recording sessions.

  bash setup.sh                                   install the studio
  node lines.mjs lines.json
  python direct.py audition QUEUE lines.json      queue casting auditions (add `again` to recast weak ones)
  bash setup.sh QUEUE 0 4                         record until the queue is empty; workers may share it
  python direct.py choose QUEUE lines.json        pick one distinct voice per character
  python direct.py record QUEUE lines.json        queue every line with its direction
  python direct.py retake QUEUE lines.json        queue again whatever came out weak
  python direct.py pickup QUEUE lines.json ID...  record these lines again under revised notes
  python master.py QUEUE lines.json ../../../games/slaughterhouse-five
"""
import glob, json, math, os, re, sys, zlib
from collections import Counter, defaultdict
import numpy as np, soundfile as sf
from num2words import num2words
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import VOICES, STUDIO
from direction import MOODS
from notes import NOTES, SCENES

seed = lambda s: zlib.crc32(s.encode()) % 1000000


def queue(q, phase, jobs):
    os.makedirs(f'{q}/jobs', exist_ok=True)
    tmp = f'{q}/{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(phase, len(jobs), 'jobs')


def results(q, prefix):
    for f in sorted(glob.glob(f'{q}/jobs/{prefix}*.json')):
        phase = os.path.basename(f)[:-5]
        for j in json.load(open(f)):
            p = f"{q}/out/{phase}/{j['id']}"
            if os.path.exists(p + '.json'): yield j, json.load(open(p + '.json')), p + '.flac'


# ------------------------------------------------------------------ casting
LOUD = r'\b(booming|loud|barking|shouting|brash|desperate|agitated|excited|excitable|energetic|gleeful|fast-talking|rapid-fire|indignant|pushy|hawkish|forceful|exaggerated|falsetto-tinged|back-slapping|backslapping|thundering|lively|eager|combative|parade-ground|strained by fever|grandiose|jolly|high-spirited)\b'


def calm(design, c):
    d = re.sub(r'\s+', ' ', re.sub(LOUD, '', design, flags=re.I)).replace(' ,', ',').replace(',,', ',').replace(', .', '.').replace(' .', '.')
    if c['lo'] >= 200 and c['hi'] >= 320: return d + ' Speaking calmly and naturally at a moderate pitch, like a real child, not squeaky.'
    pitch = 'Low-pitched' if c['hi'] <= 135 else 'Moderately pitched'
    return d + f' {pitch}, speaking in a steady, relaxed conversational tone without shouting.'


def audition(q, lines, again=False):
    """Several auditions for leads, fewer for small parts. A second round recasts whoever came out poorly."""
    count = Counter(l['v'] for l in unique(lines)); jobs = []; seen = defaultdict(list)
    for j, o, _ in results(q, 'a'): seen[j['voice']].append(fitness(VOICES[j['voice']], o))
    for v, c in VOICES.items():
        n = max(3, round(c['n'] * 0.75)) if c.get('n') else 2 if count[v] > 2 else 1
        first = len(seen[v])
        if again:
            if seen[v] and max(seen[v]) > 4.6: continue
            n = 2
        elif first: continue
        extra = first
        design = c['design']
        if again:  # most misses come from shouting; ask for a steadier read
            n = 3 if c.get('n') or (seen[v] and max(seen[v]) < 3) else 2
            design = calm(design, c)
        for i in range(extra, extra + n):
            sex = {'m': 'Male voice. ', 'f': 'Female voice. ', 'x': ''}[c['sex']]
            jobs.append(dict(id=f'{v}.{i}', kind='cast', voice=v, text=c['text'], design=sex + design + STUDIO, seed=seed(v) + i * 37, w=len(jobs)))
    queue(q, f"a{len(glob.glob(f'{q}/jobs/a*.json'))}-cast", jobs)


def fitness(c, o):
    if o['acc'] < 0.9 or o['speech'] < 3 or not o['f0']: return -99
    off = max(0, 12 * math.log2(c['lo'] / o['f0']), 12 * math.log2(o['f0'] / c['hi']))
    cps = len(c['text']) / o['speech']
    s = o['mos'] * 1.5 - off * 0.6 - max(0, cps - 17) * 0.3 - max(0, 10 - cps) * 0.3 - max(0, o['gap'] - 1.2)
    s -= max(0, o['aro'] - 0.68) * 6 + max(0, 0.25 - o['aro']) * 4   # a reference should leave room to act in both directions
    mid = math.sqrt(c['lo'] * c['hi'])
    s -= 0.12 * abs(12 * math.log2(o['f0'] / mid))   # lean toward the middle of the range
    return s + min(o['rng'], 10) * 0.04


def younger(q, lines, *specs):
    """voice=take:formant:f0 reshapes an audition with Praat, for children the designer renders too shrill."""
    import parselmouth
    from parselmouth.praat import call
    import listen
    have = {j['id']: (j, o, f) for j, o, f in results(q, 'a')}
    phase = f"a{len(glob.glob(f'{q}/jobs/a*.json'))}-shaped"; os.makedirs(f'{q}/out/{phase}', exist_ok=True); jobs = []
    for n, spec in enumerate(specs):
        v, rest = spec.split('='); take, form, f0 = rest.split(':'); j, o, f = have[take]
        a, sr = sf.read(f); a = a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.2) * sr)]
        y = call(parselmouth.Sound(a, sr), 'Change gender', 75, 600, float(form), float(f0), 1.0, 1.0).values[0]; y = y * 0.5 / np.abs(y).max()
        r = listen.listen(listen.to16(y, sr), [j['text']], full=False); jid = f'{v}.s{len(have)}{n}'
        sf.write(f'{q}/out/{phase}/{jid}.flac', y, sr); json.dump(r, open(f'{q}/out/{phase}/{jid}.json', 'w'))
        jobs.append(dict(id=jid, w=0, kind='cast', voice=v, text=j['text'], design=f'{take} reshaped', seed=0, shaped=True))
        print(jid, {k: r[k] for k in ('acc', 'mos', 'f0', 'aro', 'val')})
    queue(q, phase, jobs)


def choose(q, lines, *forced):
    """Leads choose first; later voices avoid sounding like anyone they share a scene with."""
    L = [l for l in json.load(open(lines)) if l['v'] in VOICES]
    count = Counter(l['v'] for l in L); scenes = defaultdict(set)
    for l in L: scenes[l['m']].add(l['v'])
    near = defaultdict(set)
    for s in scenes.values():
        for v in s: near[v] |= s | {'kurt', 'billy'}
    forced = dict(f.split('=') for f in forced)
    cands = defaultdict(list)
    for j, o, f in results(q, 'a'):
        if 'vp' in o and (j.get('shaped') or j['text'] == VOICES[j['voice']]['text']): cands[j['voice']].append((fitness(VOICES[j['voice']], o), j, o, f))
    os.makedirs(f'{q}/refs', exist_ok=True); refs, prints, used = {}, {}, set()
    for v in sorted(VOICES, key=lambda v: -count[v]):
        if v in forced and not any(c[1]['id'] == forced[v] for c in cands[v]):
            cands[v] = cands[v] + [(fitness(VOICES[v], o), j, o, f) for L2 in list(cands.values()) for _, j, o, f in L2 if j['id'] == forced[v]][:1]
        if v in forced and not any(c[1]['id'] == forced[v] for c in cands[v]): raise SystemExit(f'no audition {forced[v]}')
        if max([c[0] for c in cands[v]] or [-99]) < 3 and v not in forced:
            # nothing usable: understudy from the spare auditions of a similar part
            me = VOICES[v]
            spare = [(fitness(me, o) - 1, j, o, f) for w, L2 in cands.items() if w != v and VOICES[w]['sex'] == me['sex'] and abs(VOICES[w]['lo'] - me['lo']) < 40
                     for _, j, o, f in L2 if j['id'] not in used and j['voice'] == w and o['aro'] < 0.7]
            cands[v] = cands[v] + [c for c in spare if c[0] > 4.5]
        if not cands[v]: print('no audition for', v); continue
        def total(c):
            fit, j, o, _ = c
            if v in forced: return 1e9 if j['id'] == forced[v] else -1e9
            p = np.array(o['vp'])
            close = max([float(p @ prints[w]) for w in near[v] if w in prints] or [0])
            anyv = max([float(p @ w) for w in prints.values()] or [0])
            return fit - max(0, close - 0.45) * 8 - max(0, anyv - 0.6) * 3
        fit, j, o, f = max(cands[v], key=total); used.add(j['id'])
        a, sr = sf.read(f, dtype='float32'); a = a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.2) * sr)]
        a = a * min(4, 0.5 / (np.abs(a).max() + 1e-6))
        sf.write(f'{q}/refs/{v}.wav', a, sr, subtype='PCM_16')
        prints[v] = np.array(o['vp'])
        refs[v] = dict(text=j['text'], take=j['id'], aro=o['aro'], val=o['val'], f0=o['f0'], mos=o['mos'], cps=round(len(j['text']) / o['speech'], 1))
        print(f"{v:10} {j['id']:13} fit={fit:5.2f} f0={o['f0']:3} mos={o['mos']} aro={o['aro']} val={o['val']} of {len(cands[v])}")
    json.dump(refs, open(f'{q}/refs/refs.json', 'w'), indent=0)


# ------------------------------------------------------------------ direction
SAY = {'Ilium': 'Illium', 'Céline': 'Sayleen', 'Roethke': 'Retkee', 'Rumfoord': 'Rumford', 'Alplaus': 'Alplowse', 'Ausable': 'Awsable',
       'Resi': 'Rayzee', 'Mackay': 'Mackeye', 'fiancée': 'fee-ahn-say', 'canapés': 'canapays', 'Elbe': 'Elbeh', 'Halle': 'Halla',
       'Maori': 'Mowree', 'echolalia': 'echo-lalia', 'Echolalia': 'Echo-lalia', 'Zircon Two Twelve': 'Zircon two twelve'}
# Lines partly or wholly in German, or too odd for the recogniser.
LOOSE = {'Schöne Spielsachen': 0.5, 'Gute Nacht': 0.2, 'Komm, komm': 0.5, 'Vy you': 0.4, 'Schlachthof': 0.5, 'Yo, yo': 0.3, 'Aye': 0.0, 'Oi.': 0.6, 'Oz.': 0.5, 'Fünf': 0.6}


def spoken(t):
    for a, b in SAY.items(): t = re.sub(r'(?<!\w)' + re.escape(a) + r'(?!\w)', b, t)
    return re.sub(r'\b1[0-9]{3}\b', lambda m: num2words(int(m.group()), to='year').replace('-', ' '), t)


def note_for(l):
    for k, n in NOTES.items():
        who, _, start = k.rpartition('|')
        if (not who or who in (l['v'], l['who'], l['m'])) and l['text'].startswith(start): return n
    return None


TELL = ['engaging, animated storytelling with natural emphasis', 'candid and personable storytelling, as if to a friend over a drink', 'lively, observant narration', 'animated and personable, enjoying the telling']


def perform(l):
    """The direction and the marked-up text for one line."""
    M, c = MOODS[l['mood']], VOICES[l['v']]
    narr = l['who'] == 'n'; t = spoken(l['text'])
    d = M['tell' if narr else 'say']
    if narr and l['mood'] == 'tell': d = TELL[seed(l['k']) % len(TELL)] if not l['side'] else 'an informative aside, lightly conversational'
    if not narr and c.get('way') and l['mood'] in ('tell', 'curious', 'calm', 'firm', 'wry', 'warm'): d = f"{d}, {c['way']}"
    if l['v'] == 'billy' and l['as'] in ('billy.y', 'billy.v', 'billy.t', 'billy.t2', 'billy.gi') and l['mood'] in ('calm', 'flat', 'confused', 'weary', 'dazed'):
        d += ', young and lost'
    if l['v'] == 'billy' and l['as'] == 'billy.b': d += ', weak and hoarse from a hospital bed'
    if l['quiet'] and narr and l['mood'] in ('tell', 'cold', 'bitter', 'weary'): d = 'quiet, restrained and grave'
    scene = SCENES.get(l['m'])
    if scene and ('n' if narr else l['v']) in scene[0]: d = f'{d}, {scene[1]}'
    n = note_for(l)
    if isinstance(n, tuple): d, t = n[0], spoken(n[1])
    elif n: d = n
    else:
        # Timing every reader of this book expects.
        t = re.sub(r'([.!?]) So it goes\.', r'\1 [pause] [quietly, with weary acceptance] So it goes.', t)
        ends = [m.end() for m in re.finditer(r'[.!?](?= [A-Z])', t)]
        if narr and ends and '[' not in t and l['mood'] in ('wry', 'joke') and len(t) - ends[-1] < 48 and ends[-1] > 25:
            t = t[:ends[-1]] + ' [pause]' + t[ends[-1]:]
    return d, t


def job(l, r, again=0):
    M = MOODS[l['mood']]; plain = spoken(l['text']); d, t = perform(l)
    words = len(plain.split()); narr = l['who'] == 'n'
    cps = min(15.5, max(12, 0.4 * r.get('cps', 13.5) + 0.6 * 14)) * M['pace']
    exp = len(plain) / cps + 0.25 * len(re.findall(r'[.!?] ', plain)) + 0.3
    # Targets sit mostly on an absolute scale, leaning a little toward each voice's own resting level.
    rest_a, rest_v = 0.6 * 0.46 + 0.4 * r['aro'], 0.6 * 0.45 + 0.4 * r['val']
    k = 0.75 if narr else 1.0
    feel = dict(aro=round(rest_a + M['aro'] * k, 3), val=round(rest_v + M['val'] * k, 3), emo=M['emo'], avoid=M['avoid'], live=M['live'])
    s = seed(l['k']) + again * 1000
    generic = f"[{M['tell' if narr else 'say']}] {plain}"
    takes = [dict(text=f'[{d}] {t}', seed=s), dict(text=f'[{d}] {t}', seed=s + 1),
             dict(text=generic, seed=s + 2, opt={'temperature': 0.8, 'top_p': 0.85}), dict(text=generic, seed=s + 3, opt={'temperature': 0.75, 'top_p': 0.8})]
    j = dict(id=l['k'], voice=l['v'], ref=r.get('take'), mood=l['mood'], ch=l['ch'], want=list(dict.fromkeys([l['text'], plain])), exp=round(exp, 2), words=words, feel=feel, takes=takes)
    if M['hot']: j['hot'] = True
    if r.get('mos', 5) < 4.1: j['mosmin'] = round(max(2.2, min(2.9, r['mos'] - 1.1)), 2)   # the quality judge underrates children and gravel
    if re.search(r'\[(laughs|sighs|chuckles|scoffs|gasps|sobs|clears throat|coughs|groans|yawns|sniffs|exhales|crying|laughing)', t + ' ' + d.join(['[', ''])): j['slack'] = 1.5
    for key, need in LOOSE.items():
        if key in l['text']: j.update(need=need, lost=99)
    if l['text'] in ('Hmm.', 'Oh.'): j.update(need=0.0, lost=99)
    strong = l['mood'] in ('angry', 'shout', 'fear', 'grief', 'joy', 'plead', 'menace', 'urgent')
    if l['text'] == 'Oz.': j.update(need=0.8, mosmin=2.6, min=3)
    if l['text'] == 'So it goes.': j.update(min=3, lo=0.75, exp=1.1, mosmin=3.2)
    elif (note_for(l) and words <= 12) or (strong and not narr and words <= 8): j['min'] = 2   # key lines are read twice
    elif strong or note_for(l): j['floor'] = -0.45
    elif narr and l['mood'] in ('joke', 'warm', 'awe', 'proud'): j['floor'] = -0.6   # bright lines should not come out drowsy
    if l['v'] == 'kurt' and not M['hot'] and l['text'] not in ('Oz.', 'So it goes.'):   # the narrator should stay recognisably one man
        j.update(mosmin=2.6 if words <= 3 else 3.0 if words <= 6 else 3.4, f0max=165)
        if words > 6: j['simmin'] = 0.5
    if l['v'] == 'kurt' and M['hot'] and narr and words > 4: j.update(f0max=190, mosmin=3.2, simmin=0.4)
    if l['v'] == 'kurt' and 'lost' not in j: j['lost'] = 6   # a short closing sentence must not go missing
    if again: j['min'] = 3
    return j


def spread(jobs, n=4):
    """Keep each voice together on one worker so its reference is prepared once."""
    by = defaultdict(list)
    for j in jobs: by[j['voice']].append(j)
    load = [0.0] * n; cost = lambda j: j['exp'] * j.get('min', 1.15) + 1
    for v in sorted(by, key=lambda v: -sum(map(cost, by[v]))):
        group = by[v]; total = sum(map(cost, group)); share = max(1, math.ceil(total / (sum(map(cost, jobs)) / n)))
        size = math.ceil(len(group) / share)
        for i in range(0, len(group), size):
            w = load.index(min(load))
            for j in group[i:i + size]: j['w'] = w; load[w] += cost(j)
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


def unique(lines):
    seen = set(); return [l for l in json.load(open(lines)) if l['v'] in VOICES and not (l['k'] in seen or seen.add(l['k']))]


def record(q, lines, chapters=None):
    refs = json.load(open(f'{q}/refs/refs.json')); n = 4
    done = {j['id'] for f in glob.glob(f'{q}/jobs/b*.json') for j in json.load(open(f))}
    L = [l for l in unique(lines) if l['k'] not in done and (not chapters or str(l['ch']) in chapters.split(','))]
    # Dialogue first, then narration in story order, so finished chapters can be tried early.
    groups = [[l for l in L if l['v'] != 'kurt']] + [[l for l in L if l['v'] == 'kurt' and a <= l['ch'] <= b] for a, b in ((0, 1), (2, 3), (4, 5), (6, 8), (9, 10))]
    for g in groups:
        if g: queue(q, f"b{len(glob.glob(f'{q}/jobs/b*.json')):02d}", spread([job(l, refs[l['v']]) for l in g], n))


def recast(q, lines, *forced):
    """Replace some voices mid-session and queue their lines again."""
    old = json.load(open(f'{q}/refs/refs.json'))
    choose(q, lines, *[f"{v}={r['take']}" for v, r in old.items()], *forced)
    refs = json.load(open(f'{q}/refs/refs.json')); L = {l['k']: l for l in unique(lines)}
    for f in sorted(glob.glob(f'{q}/jobs/b*.json')):
        phase = os.path.basename(f)[:-5]; jobs = json.load(open(f)); out = []
        for j in jobs:
            if refs[j['voice']]['take'] != old[j['voice']]['take']:
                for e in ('json', 'flac'):
                    p = f"{q}/out/{phase}/{j['id']}.{e}"
                    if os.path.exists(p): os.remove(p)
                j = dict(job(L[j['id']], refs[j['voice']]), w=j['w'], was=old[j['voice']]['take'])
            elif 'ref' not in j: j['ref'] = refs[j['voice']]['take']
            out.append(j)
        queue(q, phase, out)


def best(q):
    """The best take so far of every line, ignoring voices since replaced."""
    out = {}; refs = json.load(open(f'{q}/refs/refs.json'))
    for j, r, f in results(q, '[bc]'):
        if r['best'] is None or r.get('ref', j.get('was', j.get('ref'))) not in (None, refs[j['voice']].get('take')): continue
        t = next(t for t in r['takes'] if t['i'] == r['best'])
        if j.get('bias'): t = dict(t, score=t['score'] + j['bias'])
        if t['ok'] and dropped(t, j): t = dict(t, ok=False)
        if j['id'] not in out or (t['ok'], t['score']) > (out[j['id']][0]['ok'], out[j['id']][0]['score']): out[j['id']] = (t, f, j)
    return out


def dropped(t, j):
    """Whether a narration take left out or added a whole phrase."""
    return j['voice'] == 'kurt' and j.get('lost', 13) != 99 and t.get('lost', 0) > 6


def retake(q, lines, *ids):
    refs = json.load(open(f'{q}/refs/refs.json')); n = 4
    B = best(q); k = len(glob.glob(f'{q}/jobs/c*.json')) + 1
    L = [l for l in unique(lines) if (l['k'] in ids if ids else l['k'] not in B or not B[l['k']][0]['ok'] or dropped(*B[l['k']][::2]))]
    queue(q, f'c{k:02d}', spread([job(l, refs[l['v']], k) for l in L], n))


def pickup(q, lines, *ids):
    """Lines whose direction was revised. They jump the queue and are preferred to the earlier reading."""
    refs = json.load(open(f'{q}/refs/refs.json')); k = len(glob.glob(f'{q}/jobs/b0-pick*.json'))
    jobs = [dict(job(l, refs[l['v']], 20 + k), min=2, bias=0.8 if note_for(l) else 0) for l in unique(lines) if l['k'] in ids]
    for j in jobs: j['takes'][2]['text'] = j['takes'][0]['text']
    queue(q, f'b0-pick{k}', spread(jobs))


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    if cmd == 'audition': audition(a[0], a[1], len(a) > 2)
    else: {'choose': choose, 'younger': younger, 'recast': recast, 'record': record, 'retake': retake, 'pickup': pickup}[cmd](*a)
