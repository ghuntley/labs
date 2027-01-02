"""Casts the roles in castlist.py from a pool of designed synthetic voices.

  python audition.py pool.json [who[=candidate,candidate] ...]
pool.json: {id: {emb, f0, age, male, mos, aro, desc, pen, src, own?}}, where the
measurements describe each voice as ZONOS3-Mini speaks it.

For each role the likeliest candidates are shaped toward its age, pitch, accent and
texture, auditioned in ZONOS3-Mini, and the best fit that sounds unlike the rest of
the cast is written to voices.json."""
import json, math, os, re, sys, collections
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import judge as J, zonos as Z, refs as Rec
from castlist import ROLES

# Words in a candidate's description that suit each role.
LIKE = {
    'N': 'narrat|storytell|audiobook|alto|rich|warm|intelligent|witty|composed|worldly|contralto',
    'Gaal': 'earnest|sincere|thoughtful|open|young|friendly', 'Seldon': 'old|elderly|wise|kindly|gentle|scholar|professor|wizard|grandfather',
    'Officer': 'friendly|professional|pleasant|officer|recruiter|anchor', 'Clerk': 'bored|clerk|nasal|impatient|weary', 'Clerk2': 'cheer|friendly|upbeat|obliging|polite',
    'Supervisor': 'gruff|rough|working-class|blunt|no-nonsense', 'Driver': 'irish|working|plain|easy', 'Operator': 'welsh|impatient|irritat|working',
    'Jerril': 'smooth|affable|suave|charm|persuasive|friendly|urbane', 'Inquisitor': 'cold|interrogat|clipped|precise|flat|controlled',
    'Avakim': 'dry|precise|austere|pedantic|formal|scottish|deliberate', 'Guard': 'deep|gruff|heavy|rough|bass|cop',
    'Advocate': 'sharp|theatrical|precise|articulate|crisp|upper-class', 'Chen': 'deep|soft|aristocrat|stately|authorit|silken|velvety|dignified',
    'Captain': 'military|soldier|officer|disciplined|clipped|firm', 'Hardin': 'warm|confident|wry|wit|charm|baritone|resonant|charism',
    'Pirenne': 'fussy|irritable|cranky|academic|scholar|pedantic|thin|caustic', 'Rodric': 'boom|hearty|full|jovial|bluff|pompous|chesty|officer',
    'Sutt': 'sour|dry|stern|disdain|contempt|cranky|stiff', 'Fulham': 'nervous|anxious|fussy|wheedl|worried', 'Crast': 'old|crack|rasp|gruff|irish|obstinate',
    'Fara': 'enormous|huge|gigantic|rumbl|bass|slow|heavy|hulking', 'Dorwin': 'dandy|plummy|flamboyant|affected|languid|ornate|upper-class|aloof',
    'Lee': 'gruff|gravel|rough|loyal|rugged|tough', 'Sermak': 'intense|determined|fiery|firm|young|confident|crisp',
    'Verisof': 'genial|urbane|good-humoured|irish|mellow|warm|charm', 'Lepold': 'young|boyish|eager|youthful|aristocrat|noble',
    'Wienis': 'menac|ruthless|cruel|powerful|aristocrat|commanding|lord|silken|dark', 'Bort': 'excit|nasal|anxious|intense|exasperat|wiry|eager',
    'Walto': 'australian|blunt|loud|gruff|officious', 'Aporat': 'priest|preacher|bishop|sonorous|solemn|devout|resonant',
    'Lefkin': 'arrogan|haughty|sneer|entitled|noble|harsh|condescend', 'Ponyets': 'salesman|persuasive|rogu|rakish|glib|cheeky|charm|witty|smooth',
    'Gorm': 'cheer|friendly|easy|young|casual|drawl', 'Master': 'ancient|old|caustic|imperious|withered|cranky|thin|petulant',
    'Gorov': 'earnest|sincere|determined|dutiful|upright|tight', 'Pherl': 'oily|insinuat|scheming|soft|calculat|smooth|silken',
    'Mallow': 'scottish|commanding|deep|blunt|powerful|big|large|captain|authorit', 'Sutt5': 'cold|precise|ruthless|sardonic|controlled|polished|scheming',
    'Twer': 'eager|anxious|nervous|earnest|strained|timid|nerdy', 'Sergeant': 'welsh|veteran|sergeant|hoarse|soldier|gravel',
    'Demen': 'flat|dull|plain|slow|stolid|midlands|bored', 'Parma': 'theatrical|fanatic|preacher|strained|desperate|devout|manic|eccentric',
    'Tinter': 'officer|dutiful|crisp|tense|soldier|lieutenant', 'Drawt': 'steady|firm|dependable|officer|australian|loyal',
    'Asper': 'wheedl|ingratiat|folksy|old|crafty|oily|obsequious|grandfather|unctuous', 'Licia': 'cold|icy|haughty|aristocrat|cutting|cool|contempt|refined',
    'Barr': 'old|elderly|weary|dignified|sorrow|gentle|frail|patrician|tired', 'Tech': 'pompous|plummy|self-important|fussy|vain|official|prissy',
    'Jael': 'husky|worldly|shrewd|gravel|veteran|folksy|candid|weathered', 'Lieutenant': 'young|alert|earnest|open|officer',
}
ACC = {'british': 'british|english|london|aristocrat|upper-class|plummy', 'american': 'american|midwest|texa|new york|ohio|oklahoma|canad',
       'scottish': 'scottish|edinburgh', 'irish': 'irish', 'welsh': 'welsh', 'australian': 'australian|new zealand'}
FOREIGN = 'russian|eastern european|german|italian|mediterranean|indian|french|japanese|scandinavian|central european|european'
LINE = 'I have read your letter twice now. Tell me what happened after the ships left the harbour, and leave nothing out.'


def accent_of(d):
    d = d.lower()
    for a in ('scottish', 'irish', 'welsh', 'australian', 'british', 'american'):
        if re.search(ACC[a], d): return a
    return 'other' if re.search(FOREIGN, d) else ''


def semis(a, b): return 12 * math.log2(max(a, 50) / max(b, 50))


def prior(who, c):
    R = ROLES[who]
    if (c['male'] if R['sex'] == 'm' else 1 - c['male']) < 0.85: return -99
    d = c['desc'].lower(); acc = accent_of(d)
    s = 1.2 * min(c['mos'], 4.45) - 0.35 * max(0, abs(semis(c['f0'], R['f0'])) - 1) - c.get('pen', 0)
    s -= 6 * max(0, c['aro'] - 0.52) + 3 * max(0, 0.3 - c['aro'])
    if c.get('age'): s -= 0.02 * abs(c['age'] - (R['age'] - 8 if R['age'] > 50 else R['age']))
    s += 0.7 * min(3, len(set(re.findall(LIKE.get(who, '$^'), d))))
    if c.get('own') == who: s += 1.2
    if acc == R['acc']: s += 0.8
    elif acc == 'other': s -= 1.0
    elif acc and {acc, R['acc']} == {'british', 'american'}: s -= 0.6
    elif acc: s -= 0.3
    return s


def shape(who, c):
    R = ROLES[who]; e = np.array(c['emb'], np.float32)
    d = {'clean': 1.0}
    for k, v in R['tex'].items(): d[k] = d.get(k, 0) + v * (1.0 if k == 'pitch_range' else 1.3)
    off = semis(R['f0'], c['f0']) - 0.5 * d.get('shrill', 0) + 0.6 * d.get('deep', 0)
    if abs(off) > 1: d['pitch'] = float(np.clip(off / 2.2, -1.6, 1.0 if R['sex'] == 'm' else 1.6))
    acc = accent_of(c['desc'])
    if acc != R['acc']: d[R['acc']] = 1.0 if R['acc'] in ('british', 'american') else 1.3
    elif R['acc'] not in ('british', 'american'): d[R['acc']] = 0.5
    age = c.get('age') or 40
    if R['age'] >= 60 and age < R['age'] - 15: d['age'] = min(1.6, (R['age'] - 12 - age) / 12)
    elif R['age'] <= 30 and age > R['age'] + 6: d['age'] = -min(1.2, (age - R['age']) / 12)
    return Z.steer(e, d)


def hear(a):
    x = J.rs(a, Z.SR)
    if len(x) < 16000: return None
    f0, rng = J.pitch(x); A, D, V = J.dim(x); age, male = J.age_sex(x)
    return dict(f0=f0, rng=rng, aro=A, val=V, age=age, male=male, mos=J.mos(x), acc=J.match(LINE, J.hear(x))[0], spk=J.speaker(x))


def fit(who, m):
    R = ROLES[who]
    if not m or not m['f0']: return -99
    g = m['male'] if R['sex'] == 'm' else 1 - m['male']
    return (1.5 * min(m['mos'], 4.45) + 6 * min(m['acc'], 0.97) - 5 * (1 - g) - 0.4 * max(0, abs(semis(m['f0'], R['f0'])) - 1)
            - 0.04 * abs(m['age'] - min(R['age'], 68)) - 8 * max(0, m['aro'] - 0.55) + 0.08 * min(m['rng'], 11))


def main():
    pool = json.load(open(sys.argv[1])); only = [a.split('=')[0] for a in sys.argv[2:]]
    given = {a.split('=')[0]: a.split('=')[1].split(',') for a in sys.argv[2:] if '=' in a}
    script = json.load(open(f'{Z.H}/script.json'))
    count = collections.Counter(l['who'] for l in script)
    for w, R in ROLES.items():
        if R['like']: count[R['like']] += count[w]
    def part(p):
        if not p[1:].isdigit(): return 0
        i = int(p[1:]); return 1 + sum(i >= b for b in (8, 15, 24, 30))
    parts = collections.defaultdict(set)
    for l in script: parts[ROLES[l['who']]['like'] or l['who']].add(part(l['pack']))
    out = f'{Z.H}/aud'; os.makedirs(out, exist_ok=True)
    memo = f'{out}/memo.json'; seen = json.load(open(memo)) if os.path.exists(memo) else {}
    book = Rec.VOICES
    order = [w for w in sorted(ROLES, key=lambda w: -count[w]) if not ROLES[w]['like'] and (w in only if only else w not in book)]
    # shortlist, spreading candidates so that roles do not all try the same few
    short, load = {}, collections.Counter()
    for w in order:
        n = 6 if w == 'N' else 5 if count[w] >= 40 else 4 if count[w] >= 10 else 3 if count[w] >= 4 else 2
        taken = {v['src'] for k, v in book.items() if k not in order}
        ranked = sorted((k for k in pool if k not in taken), key=lambda k: -(prior(w, pool[k]) - 0.8 * load[k]))
        short[w] = given.get(w) or [k for k in ranked[:n] if prior(w, pool[k]) > -50]
        load.update(short[w])
    todo = [(w, k) for w in order for k in short[w] if f'{w}|{k}' not in seen]
    print(len(todo), 'auditions', flush=True)
    def one(t):
        w, k = t; R = ROLES[w]
        a = Z.trim(Z.gen(LINE, shape(w, pool[k]), R['base'], seed=11, rate=Rec.RATE * R['pace']))
        sf.write(f'{out}/{w}--{k}.flac', J.rs(a, Z.SR, 24000), 24000)
        return a
    for i in range(0, len(todo), 16):
        batch = todo[i:i + 16]
        for (w, k), a in zip(batch, Z.many(one, batch)):
            m = hear(a)
            if m: m['spk'] = [round(float(v), 4) for v in m['spk']]
            seen[f'{w}|{k}'] = m
        json.dump(seen, open(memo, 'w')); print(i + len(batch), flush=True)
    S = lambda w, k: np.array(seen[f'{w}|{k}']['spk'])
    fixed = {w: Z.unit(Z.unpack(v['aud'])) for w, v in book.items() if w not in order and 'aud' in v}
    pick = {}
    def near(w, k):
        v, worst = S(w, k), 0.0
        for o, u in list(fixed.items()) + [(o, S(o, c)) for o, c in pick.items() if o != w]:
            if pick.get(o) == k: return 9
            same = w == 'N' or o == 'N' or parts[w] & parts[o]
            worst = max(worst, (float(v @ u) - (0.5 if same else 0.62)) * (10 if same else 4))
        return worst
    val = lambda w, k: fit(w, seen[f'{w}|{k}']) + 0.6 * prior(w, pool[k]) - near(w, k)
    for _ in range(4):
        for w in order: pick[w] = max(short[w], key=lambda k: val(w, k))
    for w in order:
        k = pick[w]; m = seen[f'{w}|{k}']
        book[w] = dict(src=k, by=pool[k]['src'], emb=Z.pack(shape(w, pool[k])), aud=Z.pack(S(w, k)), rest=[round(m['aro'], 3), round(m['val'], 3)])
        print(f"{w:11} {k:18} f0 {m['f0']}/{ROLES[w]['f0']} age {m['age']:.0f}/{ROLES[w]['age']} mos {m['mos']:.2f} aro {m['aro']:.2f} rng {m['rng']} near {near(w, k):.2f} | {pool[k]['desc'][:90]}")
    for w, R in ROLES.items():
        if R['like'] and (R['like'] in pick or w in only or w not in book):
            book[w] = dict(src=book[R['like']]['src'], by=book[R['like']]['by'], emb=Z.pack(Z.steer(Z.unpack(book[R['like']]['emb']), R['tex'])))
    with open(Rec.BOOK, 'w') as f: f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(book[k])}' for k in ROLES if k in book) + '\n}\n')


if __name__ == '__main__': main()
