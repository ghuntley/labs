# Turns the cast and the cue list into recording jobs for studio.py.
#   python direct.py cast  CUES QUEUE [who,who TAG] audition voices per character
#   python direct.py pick  CUES QUEUE                    choose one voice per character
#   python direct.py age   CUES QUEUE                    derive the older versions of returning characters
#   python direct.py lines CUES QUEUE PHASE [FILTER] direct and queue lines
#   python direct.py fix   CUES QUEUE PHASE              queue fresh takes for lines that failed their checks
#   python direct.py again CUES QUEUE PHASE [N] [narr]   queue fresh takes for the N weakest lines of dialogue, or of narration
import glob, hashlib, json, os, re, shutil, sys
from moods import M
from speak import speak

HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = ' Clean, close studio recording. Natural, relaxed conversational delivery at a moderate energy, like a professional film actor.'
AUDITION = ["I wasn't sure this was the right place, but here we are. So tell me, what happens next?",
            "Listen carefully, because I only have time to say this once. Are you ready? Good. Then let's begin.",
            "Well, that is certainly not what I expected to find here today. Give me a moment to think it over."]
# added when a first round of auditions missed
FIRM = {'m': ' An unmistakably masculine adult male voice with a natural chest resonance.', 'f': ' An unmistakably feminine adult female voice.'}
CHOSEN = {'narr': 'narr.a2', 'goto': 'goto.a0', 'alan': 'alan.a2rr', 'tom': 'tom.a2r', 'grandma': 'grandma.o2'}  # hand-picked auditions, {voice: audition id}
SAME = {frozenset(p) for p in (('root', 'oldroot'), ('goto', 'oldgoto'), ('mary', 'grandma'))}

def key_of(c): return hashlib.sha1(f"{c['who']}|{c['mood']}|{c['text']}".encode()).hexdigest()[:16]
def h(s): return int(hashlib.sha1(s.encode()).hexdigest()[:8], 16)

def load_cast():
    cast = {}
    for l in open(os.path.join(HERE, 'cast.txt'), encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        k, name, ga, design, manner, line = [x.strip() for x in l.rstrip('\n').split('|')]
        cast[k] = dict(key=k, name=name, sex=ga[0], age=int(ga[1:]), design=design, manner=manner, line=line or AUDITION[h(k) % 3])
    return cast

def notes():
    out = {}
    for f in sorted(glob.glob(os.path.join(HERE, '../story/script/*.txt'))):
        for l in open(f, encoding='utf8'):
            a = l.strip().split('|')
            if os.path.basename(f) == 'barks.txt': a = a[:1] + a[2:]
            if len(a) == 4: out[a[2]] = a[3]
    return out

def counts(cues):
    n, pairs = {}, set()
    for p, cs in cues.items():
        ws = sorted({c['who'] for c in cs})
        for c in cs: n[c['who']] = n.get(c['who'], 0) + 1
        if p != 'barks': pairs |= {(a, b) for i, a in enumerate(ws) for b in ws[i + 1:] if frozenset((a, b)) not in SAME}
    return n, pairs

def write(Q, phase, jobs):
    os.makedirs(f'{Q}/jobs', exist_ok=True)
    tmp = f'{Q}/jobs/.{phase}.tmp'; json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{Q}/jobs/{phase}.json')
    print(phase, len(jobs), 'jobs')

def intact(p, r):
    """Whether the audio beside a result is the take it describes."""
    return 'sha' not in r or hashlib.sha1(open(p + '.flac', 'rb').read()).hexdigest()[:12] == r['sha']

def results(Q, pattern='*'):
    """Yields (phase, job, result, best take, path) for every finished job."""
    from concurrent.futures import ThreadPoolExecutor
    for f in sorted(glob.glob(f'{Q}/jobs/{pattern}.json')):
        ph = os.path.basename(f)[:-5]; d = f'{Q}/out/{ph}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        done = [j for j in json.load(open(f)) if j['id'] + '.json' in have]
        with ThreadPoolExecutor(16) as ex: res = list(ex.map(lambda j: json.load(open(f"{d}/{j['id']}.json")), done))
        for j, r in zip(done, res):
            b = next((t for t in r.get('takes', []) if t['i'] == r.get('best')), None) if 'takes' in r else r
            yield ph, j, r, b, f"{d}/{j['id']}"

# ------------------------------------------------------------------ casting
def auditions(cues, Q, only=None, tag='a'):
    cast = load_cast(); n, _ = counts(cues); jobs = []
    for k, v in sorted(cast.items(), key=lambda kv: -n.get(kv[0], 0)):
        if v['design'].startswith('=') or (only and k not in only): continue
        c = n.get(k, 0); tries = 8 if k == 'narr' else 5 if c >= 30 else 4 if c >= 12 else 3 if c >= 5 else 2 if c >= 3 else 1
        if only: tries = max(tries, 3)
        for i in range(tries):
            d = v['design'] + (FIRM[v['sex']] if only and v['age'] >= 18 else '') + STUDIO
            jobs.append(dict(id=f'{k}.{tag}{i}', kind='cast', who=k, text=v['line'], design=d, seed=1000 + h(k) % 5000 + i * 37 + ord(tag), w=k))
    write(Q, f'a-cast-{tag}', jobs)

def entry(text, take, o, **kw):
    a = o.get('aro', .52)
    return dict(text=text, take=take, f0=o['f0'], mos=o['mos'], acc=o['acc'], age=o.get('age'), male=o.get('male'), gend=(o.get('attr') or {}).get('GEND'), aro=a, base=round(.3 * .52 + .7 * a, 2), vbase=.42, dur=o['speech'], **kw)

def gender(v, o):
    """0..1: how clearly an audition sounds like the sex asked for."""
    t = o.get('attr') or {}; g = o.get('male', .5)
    if 'GEND' in t: g = (g + min(1, max(0, (t['GEND'] - 1.5) / 3))) / 2
    return 1 - g if v['sex'] == 'f' else g

def fit(v, j, o):
    rate = len(j['text']) / max(o['speech'], .1)
    s = 3 * o['acc'] + 1.2 * min(o['mos'], 4.5) + 0.05 * min(o['rng'], 11)
    if o['acc'] < .92: s -= 3
    if o['gap'] > 1.6: s -= 1
    if not 10 < rate < 20: s -= 1.2
    t = o.get('attr') or {}
    if 'male' in o:
        s -= max(0, .8 - gender(v, o)) * 8
        if v['sex'] == 'm' and v['age'] >= 18: s -= max(0, o['f0'] - 165) * .04
        if v['sex'] == 'f' and v['age'] >= 18: s -= max(0, o['f0'] - 270) * .03
        s -= max(0, abs(o['age'] - max(v['age'], 24)) - 8) * .05
        if 'AGEV' in t: s -= max(0, abs(t['AGEV'] - (1.5 + (v['age'] - 20) / 16)) - .6) * .6
    elif (v['sex'] == 'm' and o['f0'] > (260 if v['age'] < 18 else 210)) or (v['sex'] == 'f' and o['f0'] < 140): s -= 3
    a = o.get('aro', .5)  # a reference in the middle of the range leaves room to act in both directions
    s -= max(0, a - .6) * 8 + max(0, .36 - a) * 5
    if 'GEND' in t:
        s += .4 * t['genuine'] + .3 * t['ESTH'] + .3 * t['Monotone_vs._Expressive'] - .6 * max(0, t['S_CART'] - 2) - .3 * max(0, t['METL'] - 2)
        if v['key'] == 'narr': s += .4 * (t['S_NARR'] + t['S_STRY']) + .3 * t['FULL'] + .3 * t['WARM'] + .6 * t['genuine'] + .6 * t['Monotone_vs._Expressive']
        d = v['design'].lower()
        if re.search(r'deep|bass|\blow', d): s -= .25 * t['REGS']
        if re.search(r'high|\blight\b|tenor', d): s += .25 * t['REGS']
        if re.search(r'gravel|rasp|rough|husky|gruff|hoarse', d): s += .3 * t['ROUG']
        if re.search(r'smooth|silken|velvety|polished', d): s -= .2 * t['ROUG']
        if 'nasal' in d: s += .3 * t['R_NASL']
    return s

def pick(cues, Q):
    import numpy as np
    cast = load_cast(); n, pairs = counts(cues)
    near = {}
    for a, b in pairs: near.setdefault(a, set()).add(b); near.setdefault(b, set()).add(a)
    cand = {}
    for ph, j, o, _, p in results(Q, 'a-cast-*'):
        if 'vp' in o and j['design'] in (cast[j['who']]['design'] + STUDIO, cast[j['who']]['design'] + FIRM[cast[j['who']]['sex']] + STUDIO):
            if 'attr' not in o and os.path.exists(os.environ.get('CN_HOME', '/tmp/cn') + '/m/clap.onnx'):
                import listen as L
                o['attr'] = L.attrs(L.ears(L.load(p + '.flac'))[1], ['genuine', 'Monotone_vs._Expressive', 'score_overall_quality'] + L.CASTING)
                json.dump(o, open(p + '.json', 'w'))
            cand.setdefault(j['who'], []).append((j, o, p))
    old = json.load(open(f'{Q}/refs/refs.json')) if os.path.exists(f'{Q}/refs/refs.json') else {}
    chosen, report = {}, {}
    for k, r in old.items():  # voices already in use stay put
        if r.get('lock'):
            for j, o, p in cand.get(k, []):
                if j['id'] == r['take']: chosen[k] = np.array(o['vp'])
    leads = {k for k in cast if n.get(k, 0) >= 8}
    os.makedirs(f'{Q}/refs', exist_ok=True)
    for k in sorted(cand, key=lambda k: -n.get(k, 0)):
        if k in chosen: continue
        v = cast[k]; best = None
        others = [o for o in chosen if o in near.get(k, ()) or (k in leads and o in leads)]
        for j, o, p in cand[k]:
            sim = max([float(np.array(o['vp']) @ chosen[x]) for x in others] or [0])
            s = fit(v, j, o) - max(0, sim - 0.45) * 8
            if best is None or s > best[0]: best = (s, j, o, p, sim)
        s, j, o, p, sim = best
        for j2, o2, p2 in cand[k]:
            if j2['id'] == CHOSEN.get(k): j, o, p = j2, o2, p2
        chosen[k] = np.array(o['vp'])
        if not intact(p, o): os.remove(p + '.json'); print('damaged', j['id']); continue
        shutil.copyfile(p + '.flac', f'{Q}/refs/{k}.flac')
        report[k] = entry(j['text'], j['id'], o, near=round(sim, 2), g=round(gender(v, o), 2), fit=round(fit(v, j, o), 2))
        print(f"{k:12} {v['sex']}{v['age']} {j['id']:14} f0={o['f0']:3} age={o.get('age')} male={o.get('male')} aro={o.get('aro', 0):.2f} mos={o['mos']:.2f} acc={o['acc']:.2f} rng={o['rng']:4} {o['speech']:4.1f}s near={sim:.2f} of {len(cand[k])}")
    for ph, j, r, b, p in results(Q, 'a-old'):
        if b and 'vp' in b and j['who'] in AGED and not old.get(j['who'], {}).get('lock'):
            k = j['who']; s = 3 * b['acc'] + b['mos'] + 2 * min(b['sim'], .6) + .08 * min(b.get('age', 50), 72) + .5 * (b.get('attr') or {}).get('AGEV', 3) - (0 if b['ok'] else 3)
            if k not in report or s > report[k]['s']:
                report[k] = entry(j['text'], j['id'], b, s=round(s, 2), sim=b['sim']); shutil.copyfile(p + '.flac', f'{Q}/refs/{k}.flac')
    for k, r in report.items():
        if 's' in r: print(k, r)
    old.update(report); json.dump(old, open(f'{Q}/refs/refs.json', 'w'), indent=0)
    missing = [k for k in cast if k not in old]
    if missing: print('missing', missing)

AGED = {'oldroot': ('elderly, weathered by decades, unhurried', "I have walked this earth a good deal longer than you might think. Sit with me a while, and I will tell you what I have learned.")}

def age(cues, Q):
    cast = load_cast(); jobs = []
    for k, (d, t) in AGED.items():
        src = cast[k]['design'][1:]
        for i in range(3):
            jobs.append(dict(id=f'{k}.{i}', voice=src, who=k, w=src, text=t, want=[t], chars=len(t), exp=round(len(t) / 11, 2), simmin=0.2, vp=1,
                             feel=dict(aro=-.05, val=0), takes=[dict(text=f'[{d}] {t}', seed=500 + i), dict(text=f'[{d}] {t}', seed=900 + i, opt={'temperature': .8})]))
    write(Q, 'a-old', jobs)

# ------------------------------------------------------------------ direction
KIND = {'title': 'announcing a chapter title with weight', 'ask': 'intrigued, posing a playful question'}
GOAL = {'resolve': 'determined, a stirring call to action', 'urgent': 'urgent briefing, ready for action', 'curious': 'intrigued, setting a challenge',
        'firm': 'confident, crisp briefing', 'think': 'inviting, setting a clever challenge'}
BIG = {'grief', 'joke', 'joy', 'awe', 'whisper', 'surprise', 'excited', 'urgent', 'sad'}

NEAR = {'grief': 'sad,fear', 'sad': 'grief', 'joke': 'wry,joy', 'wry': 'joke', 'joy': 'excited,joke', 'excited': 'joy', 'angry': 'shout,bitter', 'shout': 'angry,urgent',
        'urgent': 'shout,fear', 'fear': 'urgent', 'awe': 'wonder,surprise', 'wonder': 'awe', 'surprise': 'excited', 'bitter': 'angry', 'weary': 'sad', 'tense': 'nervous', 'nervous': 'tense',
        'firm': 'resolve', 'resolve': 'firm,proud', 'proud': 'resolve', 'smug': 'wry', 'sly': 'wry', 'warm': 'tender', 'tender': 'warm', 'grave': 'cold', 'cold': 'grave', 'calm': 'warm'}
# words in a direction that say more about the delivery than the mood does
LOUD = re.compile(r'shout|scream|yell|bellow|roar|outburst|\bcry\b|bark|ranting|thunder|booming|loudly|too loud|calling out')
SOFT = re.compile(r'whisper|murmur|hushed|barely|faint|muttering')

def direction(c, v, note, i=0):
    m = M[c['mood']]; r = h(key_of(c)) + i
    if c['who'] == 'narr':
        if c['kind'] == 'title': return 'solemn chapter announcement' if c['mood'] == 'grave' else KIND['title']
        if c['kind'] == 'ask': return KIND['ask']
        if c['kind'] == 'goal': return GOAL.get(c['mood'], m['tell'][0])
        if c['kind'] == 'note':
            if c['mood'] in ('story', 'think', 'calm', 'curious'): return 'engaged, sharing a curious detail'
            return m['tell'][0]
        return m['tell'][r % len(m['tell'])]
    if c['who'] == 'pekka': return 'flat, robotic monotone'
    if note and i < 2: return note
    return m['say'][r % len(m['say'])]

def job(c, cast, nt, salt=0):
    k = key_of(c); v = cast[c['who']]; m = M[c['mood']]; said = speak(c['text']); r = h(k) + salt * 1000
    note = nt.get(c['text']) if c['who'] != 'narr' else None
    fx = f"[{m['fx']}] " if m['fx'] and c['kind'] == 'line' and r % 4 == 0 and not salt else ''
    takes = [dict(text=f"[{direction(c, v, note, 0)}] {fx}{said}", seed=r % 100000),
             dict(text=f"[{direction(c, v, note, 1)}] {said}", seed=r % 100000 + 7, opt={'temperature': .9} if salt else {}),
             dict(text=f"[{direction(c, v, note, 2)}] {said}", seed=r % 100000 + 13, opt={'temperature': .8, 'top_p': .85})]
    a, val = m['want']
    j = dict(id=k, voice=c['who'], mood=c['mood'], of=c['kind'], want=[said, c['text']] if said != c['text'] else [said], chars=len(said),
             exp=round(len(said) / m['pace'] + .3, 2), takes=takes, feel=dict(aro=a, val=val, live=m.get('live', 1)))
    if c['kind'] in ('line', 'bark', 'narr') and c['who'] != 'pekka' and len(said) > 20:
        j['feel']['mood'] = c['mood'] + (',' + NEAR[c['mood']] if c['mood'] in NEAR else '')
        if c['who'] == 'narr': j['feel']['mid'] = [.1, 1.6]
    if fx: j['extra'] = 1.5
    loud, soft = bool(note and LOUD.search(note)), bool(note and SOFT.search(note))
    if loud and a < .15: j['feel']['aro'] = .15
    if soft and a > 0: j['feel']['aro'] = 0
    if m.get('hush') or soft: j.update(simmin=.05, mosmin=1.0, need=.75); j['feel'].pop('aro')  # arousal readings mean little on a whisper
    elif m.get('loud') or loud or c['mood'] in ('grief', 'urgent'): j.update(simmin=.18, mosmin=2.0)
    if c['kind'] == 'title': j['exp'] = round(j['exp'] + 1.5, 2)
    if c['kind'] == 'line' and len(said) > 24 and (m.get('loud') or c['mood'] in BIG): j['floor'] = 0.2
    if c['kind'] == 'narr' and (m.get('loud') or c['mood'] in BIG): j['floor'] = -0.4
    if c['kind'] in ('note', 'title', 'goal', 'ask'): j.pop('feel')
    return j

def group(jobs):
    """Keep each voice together so its reference is prepared once; split big parts into blocks others can share."""
    jobs.sort(key=lambda j: j['voice'] != 'narr'); order = {}
    for j in jobs: order.setdefault(j['voice'], len(order))
    jobs.sort(key=lambda j: order[j['voice']])
    run = {}
    for j in jobs:
        n, c = run.get(j['voice'], (0, 0))
        j['w'] = f"{j['voice']}.{n}"; c += j['exp']
        run[j['voice']] = (n + 1, 0) if c > 240 else (n, c)
    return jobs

def lines(cues, Q, phase, flt=None, **extra):
    cast, nt = load_cast(), notes(); seen, jobs = set(), []
    for f in glob.glob(f'{Q}/jobs/*.json'):
        if os.path.basename(f)[:-5] != phase: seen |= {j['id'] for j in json.load(open(f))}
    for p, cs in cues.items():
        for c in cs:
            k = key_of(c)
            if k in seen or (flt and not eval(flt, {}, dict(c=c, p=p, k=k, ch=int(p) if p.isdigit() else -1))): continue
            seen.add(k); jobs.append({**job(c, cast, nt), **extra})
    write(Q, phase, group(jobs))
    print(f"{sum(j['exp'] for j in jobs) / 60:.0f} min of audio")
    return jobs

def best_takes(Q):
    """{key: (take, path, job)} across every recording phase."""
    out = {}
    for ph, j, r, b, p in results(Q):
        if 'mood' not in j or not b: continue
        rank = (b['ok'], b['score'])
        if (j['id'] not in out or rank > out[j['id']][0]): out[j['id']] = (rank, {**b, 'sha': r['sha']} if 'sha' in r else b, p, j)
    return {k: v[1:] for k, v in out.items()}

def mend(takes):
    """Forget takes whose audio two workers overwrote, so they are recorded again."""
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(16) as ex: bad = [k for k, ok in zip(takes, ex.map(lambda t: intact(t[1], t[0]), takes.values())) if not ok]
    for k in bad: os.remove(takes.pop(k)[1] + '.json')
    if bad: print(len(bad), 'damaged takes dropped')
    return takes

def fix(cues, Q, phase):
    cast, nt = load_cast(), notes(); have = mend(best_takes(Q)); jobs, seen = [], set()
    tried = {j['id'] for f in glob.glob(f'{Q}/jobs/*.json') for j in json.load(open(f)) if 'mood' in j}
    for cs in cues.values():
        for c in cs:
            k = key_of(c)
            if k in seen or k not in tried: continue
            seen.add(k)
            if k in have and have[k][0]['ok']: continue
            if k in have: print(have[k][0]['why'], '|', c['text'], '=>', have[k][0]['heard'])
            jobs.append(job(c, cast, nt, salt=1 + h(phase) % 50))
    write(Q, phase, group(jobs))

def weak(b, j):
    """How much a passing line would gain from another try."""
    if j['voice'] == 'narr':
        w = max(0, -0.6 - b['feel']) if 'fit' in b else 0
        if not re.search(r'\d|%', b['heard']): w += max(0, .95 - b['acc']) * 10 + max(0, b['miss'] - 2) * .2
        return w + max(0, 3.8 - b['mos']) + (max(0, .45 - b['sim']) * 5 if b['speech'] > 2.5 else 0)
    w = max(0, -0.3 - b['feel']) if 'fit' in b else 0
    if b['acc'] < .96 and not re.search(r'\d|%', b['heard']): w += (.97 - b['acc']) * 15
    if j.get('mosmin', 9) > 2 and b['speech'] > 2.5: w += max(0, .38 - b['sim']) * 10 + max(0, 3.1 - b['mos']) * 1.5
    return w

def again(cues, Q, phase, most=70, who='line'):
    cast, nt = load_cast(), notes(); have = best_takes(Q); seen, cand = set(), []
    for cs in cues.values():
        for c in cs:
            k = key_of(c)
            if (c['who'] == 'narr') != (who == 'narr') or (who != 'narr' and c['kind'] != 'line') or k in seen or k not in have: continue
            seen.add(k); b, _, j = have[k]; w = weak(b, j)
            if w > .15: cand.append((w, k, c))
    jobs = []
    for w, k, c in sorted(cand, key=lambda x: x[:2], reverse=True)[:int(most)]:
        j = job(c, cast, nt, salt=1 + h(phase) % 50)
        if who == 'narr': j.update(min=1, floor=-0.2, more=1)
        else: j['takes'][2]['text'] = j['takes'][0]['text']; j.update(min=2, more=0)
        jobs.append(j)
    if who == 'narr':
        for j in jobs: j['w'] = j['id']  # one voice: every worker can share
        return write(Q, phase, jobs)
    write(Q, phase, group(jobs))

if __name__ == '__main__':
    cmd, cues, Q = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]; rest = sys.argv[4:]
    if cmd == 'cast': auditions(cues, Q, *([set(rest[0].split(',')), rest[1]] if rest else []))
    elif cmd == 'pick': pick(cues, Q)
    elif cmd == 'age': age(cues, Q)
    elif cmd == 'fix': fix(cues, Q, *rest)
    elif cmd == 'again': again(cues, Q, *rest)
    elif cmd == 'lines': lines(cues, Q, *rest)
