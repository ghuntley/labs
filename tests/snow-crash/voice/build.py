"""Builds the recording jobs for every spoken line.

  python build.py cast QUEUE PHASE [role,...]     auditions for each part
  python build.py lines QUEUE PHASE [role,...]    a first pass over the script
  python build.py show [chapter]                  prints the directed script
"""
import collections, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cast import CAST, role
from moods import FAMILIES, STRONG, HOT, parse, lead, perform
from speak import speak, chant

slug = lambda n: re.sub(r'[^a-z0-9]+', '_', n.lower()).strip('_')


def lines():
    out, ch, b, j = [], 0, 0, 0
    for raw in open(os.path.join(HERE, '../story/story.txt')):
        l = raw.strip()
        if not l: continue
        if l[0] == '=': ch = int(l[1:].split('|')[0]); b = -1
        elif l[0] == '>': b += 1; j = 0; mode = l[1:].split()[0]
        else:
            m = re.match(r'^(\d+) (~ )?([^:]+): (.*)$', l)
            out.append(dict(id=f'{ch}.{b}.{j}', ch=ch, b=b, j=j, mode=mode, who='Card' if m.group(2) else m.group(3), text=m.group(4)))
            j += 1
    return out


def directions():
    d = {}
    for l in open(os.path.join(HERE, 'direction.txt')):
        if l.strip() and l[0] != '#':
            i, s = l.strip().split(' ', 1); d[i] = s
    return d


def script():
    D = directions()
    out = []
    for l in lines():
        if not re.search(r'[A-Za-z]', l['text']): continue  # a silent beat
        l['role'] = role(l); l['d'] = parse(D[l['id']], l['id']); l['fam'] = lead(l['d'])
        l['dir'] = ' / '.join(p[1] for p in l['d']['parts'])
        t = l['text']
        m = re.search(r'(?:^|(?<=[.!?] ))((?:[a-z]{1,4} ){5,}[a-z]{1,4}(?:\.\.\.|\.)?)$', t)
        if m:
            l['say'] = (speak(t[:m.start()]) + ' ' if m.start() else '') + chant(m.group(1)).capitalize()
            l['check'] = False
        else: l['say'] = speak(t)
        out.append(l)
    return out


# Parts whose delivery stays steadier than the general cues.
CALM = {'Raven', 'Ng', 'Enzo', 'Librarian', 'Lee', 'Vic', 'Interrogator', 'Techie'}
# Characters who carry the story get a second take more often.
LEADS = {'Hiro', 'Y.T.', 'Juanita', 'Raven', 'Rife', 'Enzo', 'Fisheye', 'Ng', 'Da5id', 'Mom', 'Fido', 'Lagos'}
MIDDLE = {'menace', 'dread', 'awe', 'tender', 'worry', 'annoy', 'cocky', 'admire', 'hush', 'weary', 'warm', 'dream', 'drama', 'realize', 'scorn'}
PACE = {'rage': 0.95, 'shout': 0.95, 'fear': 0.9, 'urgent': 0.92, 'brisk': 0.95, 'joy': 0.97, 'sad': 1.08, 'weary': 1.1, 'hush': 1.08,
        'tender': 1.1, 'dream': 1.15, 'wistful': 1.1, 'menace': 1.08, 'dread': 1.03, 'grave': 1.03, 'awe': 1.08, 'pain': 1.15}
# A stronger wording for a second attempt when the first came out tame.
MORE = {'rage': 'exploding with rage, shouting', 'shout': 'shouting loudly and urgently', 'fear': 'breathless and terrified',
        'anger': 'seething with anger, raised voice', 'joy': 'with bright, overflowing excitement', 'show': 'booming, overexcited TV commercial announcer',
        'shock': 'shocked and incredulous', 'urgent': 'breathless and urgent, no time to lose', 'sad': 'with heavy, heartbroken sadness',
        'joke': 'thoroughly amused', 'pain': 'groaning in pain', 'mock': 'sneering and taunting with relish',
        'menace': 'low, cold and menacing', 'dread': 'low, ominous and full of dread', 'awe': 'breathless with wonder', 'tender': 'very soft and tender',
        'worry': 'clearly anxious', 'annoy': 'thoroughly exasperated', 'cocky': 'brimming with confidence', 'admire': 'genuinely impressed and delighted',
        'hush': 'very quietly', 'weary': 'barely any energy left', 'warm': 'heartfelt', 'dream': 'dreamy, blissful trance',
        'drama': 'gripping, dramatic intensity', 'realize': 'a sudden, startled realization', 'scorn': 'with open disdain',
        'wry': 'dryly amused, a smile in the voice', 'grave': 'heavy and grave', 'wistful': 'wistful and bittersweet', 'command': 'stern and commanding'}
# A gentler wording when the first attempt overshot.
LESS = {'rage': 'angry and indignant', 'shout': 'calling out urgently', 'fear': 'alarmed and anxious', 'anger': 'irritated and firm',
        'joy': 'pleased and upbeat', 'show': 'upbeat announcer', 'shock': 'surprised', 'urgent': 'pressing and intent', 'pain': 'strained',
        'joke': 'lightly amused', 'mock': 'teasing', 'sad': 'subdued and sad',
        'annoy': 'mildly irritated', 'cocky': 'confident', 'worry': 'a little worried', 'command': 'firm', 'drama': 'engaging', 'brisk': 'brisk'}


def expected(l):
    t = l['say']
    s = (0.25 + len(t) / 16.5 + 0.1 * len(re.findall(r'[.!?,]', t))) * PACE.get(l['fam'], 1.0)
    return round(s + (1.2 if l['d']['sound'] else 0), 2)


def feel(l, ref):
    """Where the take should land for this speaker."""
    _, a, v, emo, avoid, _ = FAMILIES[l['fam']]
    k = 0.6 if l['role'] in CALM else 0.8 if l['role'] == 'Narrator' else 1.0
    ra, rv = ref.get('aro', 0.5), ref.get('val', 0.45)
    # a voice that is already high or low has less room that way
    ta = ra + a * k * (min(1, (0.85 - ra) / 0.35) if a > 0 else min(1, (ra - 0.2) / 0.3))
    tv = rv + v * k * (min(1, (0.85 - rv) / 0.4) if v > 0 else min(1, (rv - 0.1) / 0.35))
    f = {'aro': round(ta, 3), 'val': round(tv, 3)}
    if emo: f['emo'] = emo.split()
    if avoid: f['avoid'] = avoid.split()
    if l['fam'] not in ('flat', 'deadpan', 'hush'): f['live'] = 1
    return f


def reword(l, table):
    """The same direction, pushed further or reined in."""
    d = dict(l['d'])
    d['parts'] = [(at, (f'{w}, {table[f]}' if table is MORE else table[f]) if f in table else w, f) for at, w, f in d['parts']]
    return d


def say(l, d=None, **k):
    return perform(d or l['d'], l['say'], manner=CAST[l['role']][4], narr=l['role'] == 'Narrator', **k)


def seed(l, n=0): return int(hashlib.md5(l['id'].encode()).hexdigest()[:6], 16) % 100000 + n * 7919


def base(l, ref):
    words = len(l['say'].split())
    j = dict(id=l['id'], voice=slug(l['role']), want=list(dict.fromkeys([l['say'], l['text']])), exp=expected(l), words=words, feel=feel(l, ref), vp=1)
    if ref.get('src'): j['src'] = ref['src']
    if l.get('check') is False: j['want'] = []; j['mosmin'] = 1.8; j['simmin'] = 0.2
    if l['fam'] in HOT: j['hot'] = 1
    if l['fam'] in ('hush', 'dream'): j['simmin'] = 0.3; j['mosmin'] = 2.3
    if l['d']['sound']: j['lost'] = 20; j['mosmin'] = 2.5; j['simmin'] = 0.35
    return j


def job(l, ref):
    j = base(l, ref); fam = l['fam']; n = j['words']
    turns = len(l['d']['parts']) > 1
    strong = fam in STRONG
    # a second take only when the first is faulty or misses the feeling
    calm = l['role'] in CALM
    first = say(l, lift=not calm)
    alt = say(l, reword(l, MORE)) if (strong or fam in MIDDLE) and not calm else say(l)
    j['takes'] = [dict(text=t, seed=seed(l, i)) for i, t in enumerate([first, alt, say(l, plain=True)])]
    if fam in HOT: j['takes'][1]['hot'] = say(l, reword(l, LESS))
    elif strong or fam in MIDDLE: j['takes'][1]['hot'] = say(l)
    if n > 3 and l.get('check') is not False and not calm and not turns:
        if strong: j['miss'] = 0.45
        elif fam in MIDDLE and l['role'] in LEADS: j['miss'] = 0.65
    return j


def retake(l, ref, why, rnd=1):
    """Fresh takes for a line that fell short. `why`: words, weak, hot, off."""
    j = base(l, ref)
    full, plain = say(l), say(l, plain=True)
    more, less = say(l, reword(l, MORE)), say(l, reword(l, LESS))
    if why == 'weak':
        lift = dict(l, say=re.sub(r'(?<=[a-z])\.$', '!', l['say'])) if FAMILIES[l['fam']][1] >= 0.1 and l['role'] != 'Narrator' else l
        takes = [more, say(lift, reword(l, MORE)), say(l)]
    elif why == 'hot': takes = [less, full, plain]
    elif why == 'off': takes = [full, full, plain]
    else:
        clear = say(dict(l, say=re.sub(r'\bYT\b', 'Y T', re.sub(r'\b(?:[A-Z]\.){2,}', lambda m: m.group().replace('.', ' ').strip() + ('.' if m.end() == len(m.string) else ''), l['say']))))
        takes = [full, clear, plain]
    j['takes'] = [dict(text=t, seed=seed(l, 10 * rnd + i)) for i, t in enumerate(takes)]
    if why == 'weak': j['miss'] = 0.5
    if why == 'words' and len(l['say']) > 120: j['takes'][2]['opt'] = {'text_chunk_size': 128}
    return j


def spread(jobs, n):
    """Shares jobs out so that each worker stays with a voice for a while."""
    by = collections.defaultdict(list)
    for j in jobs: by[j['voice']].append(j)
    cost = lambda j: (j['exp'] + 0.5) * j.get('min', 1.2)
    total = sum(map(cost, jobs)); chunk = total / n / 1.5
    groups = []
    for v, js in by.items():
        k = max(1, round(sum(map(cost, js)) / chunk))
        groups += [js[i::k] for i in range(k)]
    load = [0.0] * n
    for g in sorted(groups, key=lambda g: -sum(map(cost, g))):
        w = load.index(min(load)); load[w] += sum(map(cost, g))
        for j in g: j['w'] = w
    return sorted(jobs, key=lambda j: (j['w'], j['voice']))


def auditions(only=None, start=0, count=None):
    cnt = collections.Counter(role(l) for l in lines())
    out = []
    for r, (g, a, d, t, m) in CAST.items():
        if only and r not in only: continue
        c = cnt[r]; k = count or (6 if c >= 100 else 4 if c >= 20 else 3 if c >= 6 else 2)
        design = ('Male voice. ' if g == 'm' else 'Female voice. ') + d + ' Clean studio recording, close microphone, natural and expressive like a professional voice actor in a film.'
        for i in range(start, start + k):
            out.append(dict(id=f'{slug(r)}-{i}', kind='cast', text=t, design=design, seed=300 + i * 37, w=len(out)))
    return out


def queue(q, phase, jobs):
    tmp = f'{q}/jobs/{phase}.tmp'
    json.dump(jobs, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(f"{phase}: {len(jobs)} jobs, at least {sum(j.get('min', 1) for j in jobs)} takes, {sum(j.get('exp', 10) * j.get('min', 1) for j in jobs) / 60:.0f} min of audio")


def main():
    cmd = sys.argv[1]
    if cmd == 'show':
        for l in script():
            if len(sys.argv) < 3 or str(l['ch']) in sys.argv[2].split(','): print(f"{l['id']:8s} {l['role'][:10]:10s} {l['fam']:8s} {say(l)}")
        return
    q, phase = sys.argv[2], sys.argv[3]
    only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
    if cmd == 'cast': return queue(q, phase, auditions(only))
    refs = json.load(open(f'{q}/refs/refs.json')); n = int(open(f'{q}/WORKERS').read())
    queue(q, phase, spread([job(l, refs[slug(l['role'])]) for l in script() if slug(l['role']) in refs and (not only or l['role'] in only)], n))


if __name__ == '__main__': main()
