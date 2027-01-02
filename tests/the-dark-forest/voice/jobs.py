"""Turns the directed script into render jobs for studio.py.
  python jobs.py QUEUE lines.json PHASE [--only A,B] [--skip A,B] [--ids ID,ID] [--workers N] [--new]
Each line carries the direction written for it in the script (`d`) and any turns inside it (`x`).
"""
import argparse, glob, hashlib, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from moods import MOODS, HOT, STRONG, AVOID
from speak import speak

voice = lambda who: who.replace(' ', '_')
line_id = lambda l: hashlib.sha1(f"{l['who']}|{l['mood']}|{l['text']}".encode()).hexdigest()[:12]
SOUND = ('pause', 'sighs', 'laughs')


def colour(who, mood, d):
    if who == 'Narrator':
        return d if mood in ('title', 'flat') or re.search('narrat|storytell|listener', d) else d + ', storytelling'
    if who == 'Trisolaris': return d + ', alien and detached'
    return d


def script(l, plain=False, fold=False):
    who, mood = l['who'], l['mood'] if l['mood'] in MOODS else 'tell'
    d = MOODS[mood][0] if plain or not l.get('d') else l['d']
    body = l['text'] if plain or not l.get('x') else l['x']
    if fold:  # carry the turn in the opening direction, since the model can stall at a tag mid-line
        turns = [x for x in re.findall(r'\[([^\]]*)\]', body) if x not in SOUND]
        if turns and 'then' not in d: d = f'{d}, then {turns[-1]}'
        body = l['text']
    parts = re.split(r'(\[[^\]]*\])', body)
    t = ' '.join(p if p.startswith('[') else speak(p.strip()) if p.strip() else '' for p in parts)
    t = re.sub(r'\s+', ' ', t).strip()
    extra = ' '.join(re.findall(r'\[[^\]]*\]', d)); d = re.sub(r'\s*\[[^\]]*\]', '', d)
    if mood in ('alarm', 'angry', 'joy') and who != 'Narrator' and t.endswith('.') and not t.endswith('..') and len(t) < 70 and '!' not in t: t = t[:-1] + '!'
    return ' '.join(x for x in (f'[{colour(who, mood, d)}]', extra, t) if x)


def job(l, refs):
    who, mood = l['who'], l['mood'] if l['mood'] in MOODS else 'tell'
    r = refs[voice(who)]; _, da, dv, emo, _ = MOODS[mood]
    narr = who in ('Narrator', 'Trisolaris', 'Fleet Control'); k = 0.7 if narr else 1.0
    say = speak(l['text']); i = line_id(l); seed = int(i[:5], 16)
    text = script(l); alt = script(l, plain=True); folded = script(l, fold=True)
    exp = round(len(say) * 0.078 + 0.3 + 0.6 * len(re.findall(r'\[(pause|sighs|laughs)\]', text)), 2)
    feel = dict(aro=round(min(0.9, max(0.15, r['aro'] + da * k)), 3), val=round(min(0.85, max(0.12, r['val'] + dv * k)), 3),
                emo=emo, avoid=AVOID.get(mood, []), live=0 if mood == 'flat' else 1)
    j = dict(id=i, voice=voice(who), who=who, mood=mood, ch=l['ch'], want=[say, l['text']], exp=exp, words=len(say.split()), feel=feel,
             takes=[dict(text=text, seed=seed), dict(text=text if mood in STRONG and not narr else folded, seed=seed + 1, opt={'temperature': 0.85}),
                    dict(text=folded if folded != text else alt, seed=seed + 2, opt={'temperature': 0.8, 'top_p': 0.85}), dict(text=alt, seed=seed + 3, opt={'temperature': 0.75, 'top_p': 0.8})])
    if mood in HOT and not narr: j['hot'] = 1
    if mood in STRONG and not narr: j['min'] = 2
    elif mood in STRONG or mood in ('awe', 'dread'): j['floor'] = -0.3
    if who in ('Xia Xia', 'Father', 'Old Ding Yi', 'Ye Wenjie'): j['mosmin'] = 2.2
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
    ap.add_argument('--only', default=''); ap.add_argument('--skip', default=''); ap.add_argument('--ids', default=''); ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--new', action='store_true')
    a = ap.parse_args()
    lines = json.load(open(a.src)); refs = json.load(open(f'{a.q}/refs/refs.json'))
    only, skip, ids = [{x for x in s.split(',') if x} for s in (a.only, a.skip, a.ids)]
    jobs, seen = [], set()
    if a.new:
        for f in glob.glob(f'{a.q}/jobs/*.json'): seen |= {j['id'] for j in json.load(open(f))}
    for l in lines:
        if (only and l['who'] not in only) or l['who'] in skip or line_id(l) in seen or (ids and line_id(l) not in ids): continue
        seen.add(line_id(l)); jobs.append(job(l, refs))
    tmp = f'{a.q}/{a.phase}.tmp'; json.dump(spread(jobs, a.workers), open(tmp, 'w')); os.replace(tmp, f'{a.q}/jobs/{a.phase}.json')
    print(len(jobs), 'jobs', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')
