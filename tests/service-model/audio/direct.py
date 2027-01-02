# Turns the script and its direction into performance jobs for perform.py.
#
#   node extract.mjs > work/script.json
#   python direct.py cast work/script.json work/queue  audition candidates for every performer
#   python direct.py choose work/queue [who=n ...]   pick one reference per performer
#   python direct.py lines work/script.json work/queue <phase> [chapter ...]
#   bash setup.sh work/queue worker1                 perform them
#
# direction.txt gives every line an emotion and, where it matters, the words to
# stress and a director's note of its own:
#   <chapter> <key> <emotion> [stress] [| note]  # speaker: text
# A note is a style ("weary patience") or the whole line marked up with [tags].
import os, re, sys, json, zlib, glob, collections
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from cast import CAST, ALIAS, MOODS, OWN, LOUD

STUDIO = ' Clean, close-miked studio recording, natural and expressive like a professional voice actor in a film.'
SAY = [('(hand raised) ', ''), ('™', ''), ('ERR 0x3F1.', 'Error, three F one.'), ('Jul@#!%', 'Jul, at, hash'), ('"CLA"', 'C L A'),
       ('Class I to VII', 'Class One to Seven'), ('error 404', 'error four oh four'), ('78D', 'seventy-eight D'), ('1463', 'fourteen sixty-three'),
       ('MenialOS 10.2.3', 'Menial O S ten point two point three'), ('Who E"', 'Who Eee"'), ('"E"', '"Eee"'), ('Namehere', 'Name-here'), ('Jul', 'Jool'), ('Fixit', 'Fix-it'), ('0.4', 'zero point four'),
       ('crèche', 'creche'), ('Café', 'cafe'), ('Uncharles', 'Un-Charles'), ('Ubot', 'You-bot'), ('Micrubot', 'Micro-bot'),
       ('gentlerobot', 'gentle-robot'), ('Heloise', 'Eloise'), ('Aranice Brezura', 'Ara-neese Breh-zoora'), ('Stokbrokkersdottir', 'Stock-brokkers-dottir'),
       ('vall-ay', 'val-ay'), ('Neque porro quisquam est', 'Nekway porro kwiskwam est'), ('Rayjeo Moric', 'Ray-jay-oh Moric'), ('Milording', 'My-lording'),
       ('Hm.', 'Hmm.'), ('Wha...', 'Whuh...'), ('...Un...', 'Unn...'), (' IF ', ' if ')]
STRONG = {'angry', 'panic', 'loud', 'excited', 'urgent', 'defiant', 'desperate', 'grief', 'sad', 'joke', 'happy', 'menace', 'surprise', 'scorn', 'plead', 'pain', 'strain', 'grand', 'tease'}
MILD = {'calm', 'think', 'brisk', 'story', 'polite', 'flat', 'firm', 'curious'}

EVENTS = {'sighs', 'laughs', 'chuckles', 'gasps', 'pause', 'clears throat', 'hesitates'}

def spoken(t):
    from num2words import num2words
    for a, b in SAY: t = t.replace(a, b)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num2words(int(m.group().replace(',', ''))), t)
    t = t.replace('%', ' percent')
    t = re.sub(r'\b([A-Z]{2,})\b', lambda m: m.group(1).capitalize(), t)
    t = re.sub(r'^\.\.\.\s*', '', t)
    t = re.sub(r'([.!?])\s*\.\.\.\s*', r'\1 ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    if not re.search(r'[.!?]"?$', t): t += '.'
    return t

def plain(t): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?\w+>', '', t)).strip()

def directions():
    d = {}
    for l in open(os.path.join(HERE, 'direction.txt')):
        if l.startswith('#') or not l.strip(): continue
        head, _, note = l.split('  #')[0].partition('|')
        ch, key, mood, *rest = head.split()
        d[(ch, key)] = (mood, ' '.join(rest), note.strip())
    return d

def who(cast): return ALIAS.get(cast, (cast, None))[0]

def styles(cast, mood, h):
    """Two wordings of the direction for this performer."""
    w = who(cast)
    own = OWN.get(cast, {}).get(mood) or (OWN.get(w, {}).get(mood) if cast in ('I', 'R') else None)
    opts = (own or '|'.join(MOODS[mood]['say'])).split('|')
    a = opts[h % len(opts)]; b = opts[(h + 1) % len(opts)] if len(opts) > 1 else a if own else MOODS[mood]['say'][h % len(MOODS[mood]['say'])]
    manner = CAST[w]['manner']
    if not own and w not in ('C', 'N', 'wonk'):
        if mood == 'calm': a, b = manner, f'{b}, {manner}'
        elif len(a) + len(manner) < 44: a = f'{a}, {manner}'
    if cast == 'I' and not own: a += ', to himself'
    if cast in ('N', 'R') and not own and 'narrat' not in a: a += ', narrating'
    return a, b

def sentences(t): return re.split(r'(?<=[.!?]) (?=[A-Z"<])', t)
def through(style, t):
    """Keep a direction alive through the line, renewing it every couple of sentences."""
    out, n = [], 99
    for x in sentences(t):
        if n >= 40: out.append(f'[{style}] {x}'); n = 0
        else: out.append(x)
        n += len(x)
    return ' '.join(out)

def job(ch, l, mood, stress, note, salt=0):
    w = who(l['cast']); m = MOODS[mood]; c = CAST[w]
    h = zlib.crc32((ch + l['key']).encode()) + salt
    t = spoken(l['text']); words = len(plain(t).split())
    if mood in ('excited', 'loud', 'panic', 'angry', 'defiant') and words < 12 and w != 'C' and not note: t = re.sub(r'(?<!\.)\.$', '!', t)
    a, b = styles(l['cast'], mood, h)
    body = t
    if stress:
        s = spoken(stress).rstrip('.')
        body = re.sub(r'(?<![\w-])(' + re.escape(s) + r')(?![\w-])', r'<emphasis>\1</emphasis>', t, count=1, flags=re.I)
    strong = mood in STRONG
    if '[' in note:
        first = spoken_marked(note)
        lead = re.match(r'\[([^\]]+)\]', first)
        if lead and lead.group(1) not in EVENTS: a = lead.group(1)
        elif not lead: first = f'[{a}] {first}'
    else:
        if note: a = note
        first = f'[{a}] {body}'
    if mood == 'whisper' and not note: first = f'<whisper>{plain(t)}</whisper>'
    ss = sentences(t)
    exp = round((len(plain(t)) / 13.0 + 0.35 + 0.15 * (len(ss) - 1)) / (m['rate'] * c['pace']), 2)
    minor = l.get('rec') or l.get('wrong')
    seed = h % 100000
    # a second reading when the first misses the feeling, then steadier ones if it fails outright
    if '[' in note: again = first
    elif note: again = through(a, body)
    elif strong: again = through(b, body)
    else: again = f'[{b}] {body}'
    takes = [{'text': first, 'seed': seed},
             {'text': again, 'seed': seed + 1, 'only': 'feel'},
             {'text': f'[{a}] {t}', 'seed': seed + 2, 'only': 'fail', 'opt': {'temperature': 0.85}},
             {'text': f"[{m['say'][0]}] {t}", 'seed': seed + 3, 'only': 'fail', 'opt': {'temperature': 0.8, 'top_p': 0.85}},
             {'text': t, 'seed': seed + 4, 'only': 'fail', 'opt': {'temperature': 0.8, 'top_p': 0.8}}]
    j = dict(id=f"{ch}_{l['key']}", g=f'{w}{h % 6 if w in ("C", "N", "wonk") else ""}', voice=w, ch=ch, key=l['key'], cast=l['cast'], who=l['who'], mood=mood, text=l['text'],
             want=sorted({plain(t), l['text']}), exp=exp, words=words, aim=list(m['aim']), e=m['e'], takes=takes)
    if mood in LOUD: j['hot'] = 1
    if not minor and words > 2:
        j['floor'] = 0.17 if strong else 0.4 if mood in MILD else 0.28
        if '[' in note: j['floor'] += 0.1  # a reading that turns midway fits no single target
    return j

def spoken_marked(note):
    return ''.join(p if p.startswith(('[', '<')) else _sub(p) for p in re.split(r'(\[[^\]]*\]|</?\w+>)', note))
def _sub(p):
    from num2words import num2words
    for a, b in SAY: p = p.replace(a, b)
    return re.sub(r'\d[\d,]*\d|\d', lambda m: num2words(int(m.group().replace(',', ''))), p)

def jobs(script, only=(), salt=0):
    D = directions(); out = []
    for c in json.load(open(script)):
        if only and c['id'] not in only: continue
        for l in c['lines']:
            if re.search(r'[A-Za-z]', l['text']): out.append(job(c['id'], l, *D[(c['id'], l['key'])], salt=salt))
    return sorted(out, key=lambda j: j['g'])

def auditions(script):
    n = collections.Counter(who(l['cast']) for c in json.load(open(script)) for l in c['lines'])
    return [dict(id=f'{k}.{i}', kind='cast', text=c['text'], desc=c['desc'] + STUDIO, seed=200 + i * 31)
            for k, c in sorted(CAST.items(), key=lambda x: -n[x[0]]) for i in range(5 if n[k] > 150 or k == 'god' else 3 if n[k] >= 8 else 2)]

def choose(q, force={}):
    """One reference per performer: clear, in range, with room to act, and unlike those already cast.
    Choices already made stand unless forced."""
    import numpy as np, soundfile as sf
    C = collections.defaultdict(list)
    said = {j['id']: j['text'] for f in glob.glob(f'{q}/jobs/*cast*.json') for j in json.load(open(f))}
    for f in sorted(glob.glob(f'{q}/out/*cast*/*.json')):
        k, i = os.path.basename(f)[:-5].split('.'); o = json.load(open(f)); o.update(i=i, f=f[:-5] + '.flac'); C[k].append(o)
    os.makedirs(f'{q}/ref', exist_ok=True)
    old = json.load(open(f'{q}/ref/refs.json')) if os.path.exists(f'{q}/ref/refs.json') else {}
    refs, taken = {}, []
    for k, c in CAST.items():
        if k not in C: continue
        lo, hi = c['f0']
        def val(o):
            e = np.array(o.get('emb') or [0.0])
            near = max([float(e @ t) for t in taken] or [0]) if len(e) > 1 else 0
            off = max(0, lo - o['f0'], o['f0'] - hi) / lo
            return (o['mos'] + 6 * o['acc'] - 6 * off - 3 * max(0, o['A'] - 0.62) - 1.5 * max(0, 0.3 - o['A']) - 0.5 * max(0, o['gap'] - 1.2)
                    + 0.04 * min(o['rng'], 12) - 0.3 * o.get('emo', {}).get('angry', 0) - 3 * max(0, near - 0.55))
        want = force.get(k) or old.get(k, {}).get('pick')
        o = next((o for o in C[k] if o['i'] == want), None) or max(C[k], key=val)
        taken.append(np.array(o['emb']))
        a, sr = sf.read(o['f'], dtype='float32'); a = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.2) * sr)]
        sf.write(f'{q}/ref/{k}.wav', a / (np.abs(a).max() + 1e-6) * 0.8, sr, subtype='PCM_16')
        refs[k] = dict(text=said.get(f"{k}.{o['i']}", c['text']), pick=o['i'], **{x: o[x] for x in ('A', 'D', 'V', 'f0', 'rng', 'mos')})
        print(f"{k:10s} {o['i']} f0={o['f0']} ({lo}-{hi}) mos={o['mos']} A={o['A']} V={o['V']} rng={o['rng']} {o['speech']}s acc={o['acc']}")
    json.dump(refs, open(f'{q}/ref/refs.json', 'w'), indent=0)
    return refs

if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    if cmd == 'cast': json.dump(auditions(a[0]), open(f'{a[1]}/jobs/a-cast.json', 'w'))
    elif cmd == 'choose': choose(a[0], dict(x.split('=') for x in a[1:]))
    elif cmd == 'lines':
        J = jobs(a[0], set(a[3:])); json.dump(J, open(f'{a[1]}/jobs/{a[2]}.json', 'w'))
        print(len(J), 'lines,', round(sum(j['exp'] for j in J) / 60, 1), 'minutes')
