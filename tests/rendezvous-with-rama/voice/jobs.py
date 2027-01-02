"""Turns the directed script into render jobs for studio.py.
  python jobs.py QUEUE lines.json PHASE [--only A,B] [--skip A,B] [--workers N]
"""
import argparse, collections, hashlib, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from moods import MOODS, HOT, STRONG, AVOID
from speak import speak

voice = lambda who: who.replace(' ', '_')
cue_key = lambda l: '%' + l['note'] if l.get('note') else ('' if l['who'] == 'Narrator' else l['who'] + ': ') + l['text'][:28].strip()
line_id = lambda l: hashlib.sha1(f"{l['who']}|{l['mood']}|{l['text']}".encode()).hexdigest()[:12]


def cues():
    out = {}
    for row in open(os.path.join(HERE, 'cues.txt')):
        if not row.strip() or row.startswith('#'): continue
        k, d, *ins = [p.strip() for p in row.split('|')]
        out[k] = (d, [i.split('=>') for i in ins])
    for row in open(os.path.join(HERE, 'notes.txt')):
        if not row.strip() or row.startswith('#'): continue
        k, _, d = [p.strip() for p in row.split('|')]
        out['%' + k] = (d, [])
    return out


def colour(who, mood, d):
    if who == 'Narrator':
        return d if mood in ('title', 'flat') or re.search('narrat|storytell|listener', d) else d + ', storytelling'
    return d


def script(l, cue, plain=False, fold=False):
    who, mood = l['who'], l['mood'] if l['mood'] in MOODS else 'tell'
    t = speak(l['text'])
    d, ins = (MOODS[mood][0], []) if plain or not cue else cue
    extra = ' '.join(re.findall(r'\[[^\]]*\]', d)); d = re.sub(r'\s*\[[^\]]*\]', '', d)
    if fold and ins:  # carry the turn in the opening direction, since the model can stall at a tag mid-line
        turns = [x for _, tag in ins for x in re.findall(r'\[([^\]]*)\]', tag) if x not in ('pause', 'sighs', 'laughs')]
        if turns and "then" not in d: d = f"{d}, then {turns[-1]}"
        ins = []
    if mood in ('alarm', 'angry', 'joy') and who != 'Narrator' and t.endswith('.') and len(t) < 70 and '!' not in t: t = t[:-1] + '!'
    for a, tag in ins: t = t.replace(a, f'{tag} {a}', 1)
    return ' '.join(x for x in (f'[{colour(who, mood, d)}]', extra, t) if x)


def job(l, refs, C):
    who, mood = l['who'], l['mood'] if l['mood'] in MOODS else 'tell'
    r = refs[voice(who)]; _, da, dv, emo, _ = MOODS[mood]
    narr = who == 'Narrator'; k = 0.7 if narr else 1.0
    say = speak(l['text']); i = line_id(l); seed = int(i[:5], 16)
    text = script(l, C.get(cue_key(l))); alt = script(l, None, True); folded = script(l, C.get(cue_key(l)), fold=True)
    exp = round(len(say) * 0.078 + 0.3 + 0.6 * len(re.findall(r'\[(pause|sighs|laughs)\]', text)), 2)
    feel = dict(aro=round(min(0.9, max(0.15, r['aro'] + da * k)), 3), val=round(min(0.85, max(0.12, r['val'] + dv * k)), 3),
                emo=emo, avoid=AVOID.get(mood, []), live=0 if mood == 'flat' else 1)
    j = dict(id=i, voice=voice(who), who=who, mood=mood, ch=l['ch'], want=[say, l['text']], exp=exp, words=len(say.split()), feel=feel,
             takes=[dict(text=text, seed=seed), dict(text=text if mood in STRONG and not narr else folded, seed=seed + 1, opt={'temperature': 0.85}),
                    dict(text=folded if folded != text else alt, seed=seed + 2, opt={'temperature': 0.8, 'top_p': 0.85}), dict(text=alt, seed=seed + 3, opt={'temperature': 0.75, 'top_p': 0.8})])
    if mood in HOT and not narr: j['hot'] = 1
    if mood in STRONG and not narr: j['min'] = 2
    elif mood in STRONG or mood in ('awe', 'dread'): j['floor'] = -0.3
    return j


def spread(jobs, n):
    """Give each worker runs of one voice, so the reference stays cached, with equal work overall."""
    jobs = sorted(jobs, key=lambda j: (j['voice'], j['ch']))
    total = sum(j['exp'] + 1 for j in jobs); acc = 0
    for j in jobs:
        j['w'] = min(n - 1, int(acc / total * n)); acc += j['exp'] + 1
    return jobs


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('q'); ap.add_argument('src'); ap.add_argument('phase')
    ap.add_argument('--only', default=''); ap.add_argument('--skip', default=''); ap.add_argument('--ids', default=''); ap.add_argument('--workers', type=int, default=4)
    a = ap.parse_args()
    lines = json.load(open(a.src)); refs = json.load(open(f'{a.q}/refs/refs.json')); C = cues()
    only, skip, ids = [{x for x in s.split(',') if x} for s in (a.only, a.skip, a.ids)]
    jobs, seen = [], set()
    for l in lines:
        if (only and l['who'] not in only) or l['who'] in skip or line_id(l) in seen or (ids and line_id(l) not in ids): continue
        seen.add(line_id(l)); jobs.append(job(l, refs, C))
    tmp = f'{a.q}/{a.phase}.tmp'; json.dump(spread(jobs, a.workers), open(tmp, 'w')); os.replace(tmp, f'{a.q}/jobs/{a.phase}.json')
    print(len(jobs), 'jobs', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')
