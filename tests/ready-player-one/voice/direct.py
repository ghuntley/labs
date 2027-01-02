# Turn the script and its directions into recording jobs for studio.py.
#   python direct.py WORK QUEUE PHASE [WORKERS]
import json, os, re, sys, zlib
from cast import CAST, voice_of
from delivery import D
from speak import speak, plain
import score as S

HERE = os.path.dirname(os.path.abspath(__file__))
rows = lambda f: [l.rstrip('\n').split(' | ') for l in open(f'{HERE}/{f}') if ' | ' in l and not l.startswith('#')]
DIR = rows('direction.txt'); TURN = dict(rows('turns.txt'))
ARCADE = re.compile(r'^(BEHOLD|GO!|BEAT THE|CONGRATULATIONS, PARZIVAL|PARZIVAL WINS|EXTENDED COLOR)')
# Lines the story turns on get a second take whatever the first sounds like.
KEY = re.compile(r"Hello\. If you're|Three keys lie|Until the eleventh|Gunfire woke|My mom, Loretta|Much to learn|Halliday helped fund|Hold it right|You're Art3mis|Z! Z!!|I'm not worthy|Sit down, Wade|Help us, or|You can't\. There|Where my stack|They did this|I'm going to beat|My real name|I think I'm in love|Wade, stop|It's over\. Five|My brother is dead|His name was Toshiro|You must\. I no longer|Cannot be opened|To every gunter|Hey, Z\.|I know\. Out here|I bring Leopardon|For Mrs\. Gilmore|The quarter\.|If I win|I made the OASIS|Thanks for playing|We haven't been|For the first time|Congratulations\. You have won|We won, didn't")

# Deliveries worth a second reading up front.
STRONG = {'joke', 'sad', 'grief', 'despair', 'menace', 'surprise', 'sneer', 'disgust', 'dismay', 'fear', 'shaken', 'distress', 'plead', 'dread', 'bitter'}

def role(l):
    if l['who'] == 'sys' and ARCADE.match(l['text']): return 'arcade'
    return voice_of(l['who'])

def direction(l):
    for r in DIR:
        if l['text'].startswith(r[1]):
            ds = r[0].split('>'); ns = r[2].split(' / ') if len(r) > 2 else [''] * len(ds)
            assert len(ns) == len(ds), r
            return list(zip(ds, ns))
    raise KeyError(l['text'])

def act(d, note, text, say=None):
    """The prompt for one performance."""
    note, *cues = [c.strip() for c in note.split(' ; ')]
    lead = ''
    m = re.match(r'(\[[^\]]+\])\s*(.*)', note)
    if m: lead, note = m.group(1) + ' ', m.group(2)
    if say is None:
        for c in cues:
            m = re.match(r'(\[[^\]]+\])\s*(.+)', c)
            if m:
                assert m.group(2) in text, (c, text); text = text.replace(m.group(2), f'{m.group(1)} {m.group(2)}', 1)
            else:
                inner = plain(c); assert inner in text, (c, text); text = text.replace(inner, c, 1)
    else: lead, note = '', say
    return f'[{note or D[d]["say"]}] {lead}{text}'

def parts(l):
    """[(delivery, note, spoken, written, inline second half or None)]"""
    ds = direction(l); t = l['text']
    if len(ds) == 1: return [(*ds[0], speak(t), t, None)]
    cut = next((t.index(b) for a, b in TURN.items() if t.startswith(a)), None)
    if cut is None:
        ends = [m.end() for m in re.finditer(r'[.!?]["]?\s+', t) if not re.search(r'Mrs?\.\s$', t[:m.end()])]
        cut = min(ends, key=lambda i: abs(i - len(t) * 0.55))
    a, b = t[:cut].strip(), t[cut:].strip()
    if min(len(a.split()), len(b.split())) < 4 or a.endswith(','):  # too short to stand alone: turn inside one take
        return [(*ds[0], speak(a.rstrip(',')), t, (*ds[1], speak(b)))]
    return [(*ds[0], speak(a), a, None), (*ds[1], speak(b), b, None)]

def expect(text, d, v):
    n = len(re.findall(r'[.!?,:;]+\s', text))
    return round((0.25 + len(text) / 17 + 0.1 * n) / (D[d]['pace'] * CAST[v].get('pace', 1.0)), 2)

def job(l, k, p, n, salt=0):
    d, note, text, orig, more = p; v = role(l); r = D[d]; c = CAST[v]
    id = l['key'] + (f'_{k}' if n > 1 else '')
    seed = zlib.crc32(id.encode()) % 100000 + salt * 100000
    def prompt(say=None):
        s = act(d, note, text, say)
        if more: s += ' ' + act(more[0], more[1], more[2], D[more[0]]['say'] if say else None)
        return s
    full = text + (' ' + more[2] if more else '')
    first = prompt(); words = len(full.split()); kind = r['kind']
    want = S.parse(r['want'])
    if more:
        for a, w in S.parse(D[more[0]]['want']).items(): want[a] = round(want.get(a, 0) * 0.7 + w * 0.7, 2)
        if D[more[0]]['kind'] in ('hot', 'raw'): kind = D[more[0]]['kind']
    event = bool(re.search(r'\[(laughs|sighs)', first))
    calm = {'temperature': 0.85}; calmer = {'temperature': 0.75, 'top_p': 0.8}
    takes = [dict(text=first, seed=seed, how='first')]
    key = bool(KEY.match(l['text']))
    light = kind in ('mild', 'level') or l['k'] in ('bark', 'lore')
    if key: takes += [dict(text=first, seed=seed + 1, how='again'), dict(text=prompt(r['push']), seed=seed + 2, how='push')]
    elif not light and (kind == 'hot' or d in STRONG): takes.append(dict(text=prompt(r['push']), seed=seed + 2, how='push'))
    takes += [dict(text=first, seed=seed + 3, opt=calm, how='calm', when='fail'),
              dict(text=prompt(r['say']), seed=seed + 4, opt=calmer, how='plain', when='fail'),
              dict(text=full, seed=seed + 6, opt=calmer, how='bare', when='fail')]
    j = dict(id=id, key=l['key'], voice=v, d=d, kind=kind, want=list(dict.fromkeys([full, orig])), words=words, exp=expect(full, d, v) + (0.8 if event else 0),
             feel=want, st=r['st'], takes=takes, min=len(takes) - 3, max=3)
    if not light: j['acted'] = 1
    if event: j['event'] = 1
    if '[pause]' in first or '...' in full: j['gap'] = 1.8
    if 'skolam' in full: j.update(need=0.6, lost=20)
    return j

def jobs(lines, salt=0):
    out = []
    for l in lines:
        ps = parts(l); out += [job(l, k, p, len(ps), salt) for k, p in enumerate(ps)]
    return out

def share(js, n):
    """Deal runs of one voice to workers so each keeps the same reference loaded."""
    by = {}
    for j in js: by.setdefault(j['voice'], []).append(j)
    runs = []
    for v, g in by.items():
        cur, t = [], 0
        for j in g:
            cur.append(j); t += j['exp'] * j['min']
            if t > 150: runs.append((t, cur)); cur, t = [], 0
        if cur: runs.append((t, cur))
    load = [0.0] * n; out = []
    for t, g in sorted(runs, key=lambda r: -r[0]):
        w = load.index(min(load)); load[w] += t
        for j in g: j['w'] = w; out.append(j)
    return out

def submit(q, phase, js):
    os.makedirs(f'{q}/jobs', exist_ok=True)
    tmp = f'{q}/jobs/{phase}.tmp'; json.dump(js, open(tmp, 'w')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(phase, len(js), 'jobs', round(sum(j['exp'] * j['min'] for j in js) / 60, 1), 'min of audio')

if __name__ == '__main__':
    W, Q, ph = sys.argv[1:4]
    submit(Q, ph, share(jobs(json.load(open(f'{W}/script.json'))), int(sys.argv[4]) if len(sys.argv) > 4 else 1))
