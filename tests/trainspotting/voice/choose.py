"""Casts every role in cast.py and writes the reference clips Drama 3 performs from.

  python choose.py pool             measure the source timbres (vctk.py, sources.py)
  python choose.py design           candidates for the English, Mediterranean and American roles
  python choose.py blend            blend and shape candidates for each Scottish role
  python choose.py more             gentler blends for roles whose candidates lost their accent
  python choose.py audition QUEUE   queue the shortlist to be performed by Drama 3
  python choose.py again QUEUE ROLE...   a plainer second audition
  python choose.py pick QUEUE       choose one voice per role
  python choose.py settle QUEUE     a second pass for the leads, and the hollowed-out Tommy
  python choose.py export QUEUE     write refs/

No Scottish voice is any one speaker: each blends two source timbres and is then
reshaped in age, pitch and texture, and is chosen by how Drama 3 performs it.
"""
import collections, glob, io, itertools, json, math, os, random, re, sys, tarfile, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
import numpy as np, soundfile as sf
import engine as E, listen as L, direct as D, record as Rec
from cast import CAST, GANG, TEX, POSH
from say import seconds

W = E.H + '/cast'; os.makedirs(W, exist_ok=True)
REFS = os.path.join(HERE, 'refs')
TAG = {'scot': 'Scottish accent', 'eng': 'English accent', 'med': 'Greek accent', 'us': 'American accent'}

# What each trait in cast.py asks of the manner listener.
TRAITS = {'young': {'AGEV': -1}, 'old': {'AGEV': 1}, 'expr': {'VFLX': 1, 'RANG': .7, 'S_MONO': -.7}, 'hum': {'Amusement': 1, 'S_PLAY': .7, 'Serious_vs._Humorous': .5},
          'fast': {'TEMP': 1}, 'soft': {'Soft_vs._Harsh': 1, 'ARSH': -.7}, 'vuln': {'VULN': 1, 'Vulnerable_vs._Emotionally_Detached': .6}, 'warm': {'WARM': 1, 'Warm_vs._Cold': .7},
          'dom': {'Submissive_vs._Dominant': 1, 'STNC': .7}, 'harsh': {'ARSH': 1, 'Soft_vs._Harsh': -.7}, 'rough': {'ROUG': 1, 'SMTH': -.6}, 'tense': {'TENS': 1, 'VOLT': .6},
          'full': {'FULL': 1, 'R_CHST': .7}, 'tired': {'Fatigue_Exhaustion': 1, 'AROU': -.5}, 'nasal': {'R_NASL': 1}, 'thin': {'FULL': -1, 'BRGT': .6},
          'sad': {'Sadness': 1}, 'auth': {'S_AUTH': 1, 'S_FORM': .5}, 'flat': {'S_MONO': 1, 'VFLX': -.6}, 'calm': {'TENS': -1, 'AROU': -.6, 'SMTH': .5}}
# How each lead should sound at rest.
REST = {'renton': 'quick, dry and sardonic', 'spud': 'soft, eager and a little rambling', 'sickboy': 'smooth and self-satisfied', 'begbie': 'hard and blunt',
        'tommy': 'open, friendly and sincere', 'swanney': 'sly and insinuating', 'allison': 'tired and guarded', 'mikey': 'wheedling and ingratiating', 'gav': 'chatty and down to earth',
        'lizzy': 'sharp and direct', 'gail': 'lively and fond', 'mum': 'warm, worried and loving', 'dad': 'gruff and blunt', 'host': 'cheerful presenter',
        'sheriff': 'grave and stern', 'buyer': 'calm, unflappable and quietly amused', 'boss': 'brash and confident', 'tommyill': 'weak, hollow and exhausted'}
PROBE = "I was down at the shops this morning and the queue was right out the door. You'd think they were giving it away."
SECOND = [('wry', "Oh, that's just perfect. Exactly what I needed today."),
          ('angry', "I've told you a hundred times. You can't just help yourself!")]


def semis(a, b): return 12 * math.log2(max(a, 50) / max(b, 50))
def jload(p, d=None): return json.load(open(p)) if os.path.exists(p) else ({} if d is None else d)
def jsave(p, o): json.dump(o, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
def emb(k): return np.load(f'{E.H}/emb/{k}.npy').astype(np.float32).ravel()
def role(w): return CAST['tommy'] if w == 'tommyill' else CAST[w]


def measure(x, text=None, acc='scot', lean=0.4):
    import accent, manner
    o = L.listen(x, [text] if text else None, keep=True, cast=True)
    if o['speech'] < 1: return None
    a = accent.accent(x[:16000 * 9], lean=lean)
    return {k: o[k] for k in ('f0', 'rng', 'mos', 'aro', 'val', 'dom', 'age', 'g', 'acc', 'speech', 'vp')} | {'burr': a[acc], 'top': a['top'], 'm': manner.manner(x)}


def zscores(rows):
    """Adds z: each manner score relative to the others in the group."""
    if not rows: return
    for k in rows[0]['m']:
        v = np.array([r['m'][k] for r in rows]); mu, sd = v.mean(), v.std() + 1e-3
        for r in rows: r.setdefault('z', {})[k] = float(np.clip((r['m'][k] - mu) / sd, -2.5, 2.5))


def trait(w, r):
    T = role(w)['traits']
    return sum(sum(s * r.get('z', {}).get(k, 0) for k, s in TRAITS[t].items()) for t in T) / max(1, len(T)) ** 0.7


def fit(w, r, burr=2.0):
    R = role(w)
    if not r or not r['f0']: return -99
    g = r['g'][1] if R['sex'] == 'm' else r['g'][0]
    want = 0.45 if w in POSH else 0.8
    s = burr * min(r['burr'], want) / want + 1.2 * min(r['mos'], 4.4) + 6 * (min(r['acc'], 0.97) - 0.97) - 5 * (1 - g)
    s -= 0.35 * max(0, abs(semis(r['f0'], R['f0'])) - 1.2) + 0.035 * max(0, abs(r.get('years', r['age']) - R['age']) - 5)
    s -= 6 * max(0, r['aro'] - (0.68 if w in ('begbie', 'host', 'lizzy') else 0.6)) + 4 * max(0, 0.25 - r['aro'])
    s += 0.06 * min(r['rng'], 10) + 0.6 * trait(w, r) + 0.3 * r.get('z', {}).get('genuine', 0) + 0.2 * r.get('z', {}).get('ESTH', 0)
    return s


# ------------------------------------------------------------------ pool
def pool():
    V = jload(f'{E.H}/vctk/vctk.json'); C = jload(f'{E.H}/cvsrc/cv.json'); P = jload(f'{W}/pool.json')
    src = {k: (f'{E.H}/vctk/{k}.flac', v) for k, v in V.items() if v['accent'] == 'Scottish'} | {k: (f'{E.H}/cvsrc/{k}.flac', v) for k, v in C.items()}
    E.encode({k: f for k, (f, _) in src.items()}, f'{E.H}/emb')
    for k, (f, v) in src.items():
        if k in P or not os.path.exists(f'{E.H}/emb/{k}.npy'): continue
        x = L.load(f); r = measure(x[:16000 * 12])
        if not r: continue
        import accent
        r['burr'] = round((r['burr'] + accent.accent(x[16000 * 12:16000 * 21], lean=0.4)['scot']) / 2, 3) if len(x) > 16000 * 18 else r['burr']
        P[k] = r | {'sex': v['sex'].lower(), 'said': v['age'], 'from': v['region']}
        print(k, v['sex'], v['age'], v['region'], f"burr {r['burr']:.2f} f0 {r['f0']} age {r['age']:.0f} mos {r['mos']:.2f} rng {r['rng']}", flush=True)
        jsave(f'{W}/pool.json', P)


# ------------------------------------------------------------------ designed voices
# Blends for the roles from elsewhere: VCTK speakers or ZONOS3's stock voices.
ELSEWHERE = {
    'boss': [('p243', 'p232', dict(age=0.6)), ('p273', 'p258', dict(age=0.6))],
    'buyer': [('p226', 'p254', dict(age=0.7)), ('Rupert', 'p232', dict(age=0.4))],
    'londoner': [('p243', 'p258', dict(age=0.3)), ('p254', 'p273', dict(age=0.3))],
    'londoner2': [('p225', 'p228', dict(age=0.2)), ('p229', 'p231', dict(age=0.2))],
    'tourist': [('p345', 'p334', {}), ('Wyatt', 'p360', {})],
    'andreas': [('Lorenzo', 'Thiago', {}), ('Lorenzo', 'Rodrigo', dict(age=0.2))],
}


def design():
    reqs = [dict(id=f'{w}_d0', text=R['say'], seed=100 + zlib.crc32(w.encode()) % 1000, language='English', instruct=R['desc']) for w, R in CAST.items() if R['acc'] != 'scot']
    E.run('qwen', reqs, f'{W}/d')
    E.encode({k: f'{E.H}/vctk/{k}.flac' for L_ in ELSEWHERE.values() for a, b, _ in L_ for k in (a, b) if k[0] == 'p'}, f'{E.H}/emb')
    get = lambda k: emb(k) if k[0] == 'p' else E.preset(k)
    jobs = []
    for w, L_ in ELSEWHERE.items():
        for i, (a, b, d) in enumerate(L_):
            acc = {'eng': 'british', 'us': 'american'}.get(CAST[w]['acc'])
            e = E.steer(E.mix([(get(a), 0.6), (get(b), 0.4)]), clean=0.8, **TEX.get(w, {}), **d, **({acc: 0.5} if acc else {}))
            jobs.append(dict(id=f'{w}_z{i}', e=e, text=CAST[w]['say'], rate=15.5 * CAST[w]['pace'], cfg=1.4))
    E.speak(jobs, f'{W}/d')
    C = jload(f'{W}/cands.json')
    for f in sorted(glob.glob(f'{W}/d/*.wav')):
        k = os.path.basename(f)[:-4]; w = k.split('_')[0]
        src_ = ['design'] if '_d' in k else list(ELSEWHERE[w][int(k[-1])][:2])
        if k not in C: C[k] = {'who': w, 'path': f, 'src': src_, **(measure(L.load(f), CAST[w]['say'], CAST[w]['acc']) or {'f0': 0})}
        r = C[k]; print(k, {q: r.get(q) for q in ('f0', 'age', 'mos', 'burr', 'top', 'acc')}, flush=True)
    jsave(f'{W}/cands.json', C)


# ------------------------------------------------------------------ blends
def shape(w, parts, P, gentle=False):
    R = CAST[w]; tot = sum(x for _, x in parts)
    avg = lambda q: sum(P[k][q] * x for k, x in parts) / tot
    d = {'clean': 1.5 if avg('mos') < 3.4 else 0.8, **{k: v * (0.5 if gentle else 1) for k, v in TEX.get(w, {}).items()}}
    off = semis(R['f0'], avg('f0')) - 0.5 * d.get('shrill', 0) + 0.6 * d.get('deep', 0)
    if abs(off) > 1: d['pitch'] = float(np.clip(off / 2.4, -1.4, 1.2))
    gap = R['age'] - avg('age')
    if abs(gap) > 6: d['age'] = float(np.clip(gap / 25, -0.8, 1.3))
    d['scottish'] = 0.3 if w in POSH else float(np.clip(1.3 - avg('burr'), 0.5, 1.0))
    if gentle:
        d['scottish'] = 0.8 if w in POSH else 1.1
        for k in ('pitch', 'age'):
            if k in d: d[k] *= 0.6
    return E.steer(E.mix([(emb(k), x) for k, x in parts]), **d)


def order():
    n = collections.Counter(D.voice_of(l) for Ls in Rec.script().values() for l in Ls)
    return sorted(CAST, key=lambda w: (-CAST[w]['w'], -n[w])), n


def sources():
    P = {k: v for k, v in jload(f'{W}/pool.json').items() if v['burr'] >= 0.3 and v['mos'] >= 2.2 and v['f0']}
    for s in 'mf':
        rows = [v for v in P.values() if v['sex'] == s]; zscores(rows)
        # the age listener is biased, so trust what speakers said of themselves, nudged by how they sound
        for cv in (True, False):
            grp = [v for k, v in P.items() if v['sex'] == s and k.startswith('cv') == cv]
            bias = np.median([v['age'] - v['said'] for v in grp]) if grp else 0
            for v in grp: v['age'] = 0.75 * v['said'] + 0.25 * (v['age'] - bias)
    return P


def blend():
    P = sources()
    roles, n = order(); use = collections.Counter(); C = jload(f'{W}/cands.json'); plan = jload(f'{W}/plan.json'); jobs = []
    rnd = random.Random(5)
    for w in roles:
        R = CAST[w]
        if R['acc'] != 'scot': continue
        K = [k for k, v in P.items() if v['sex'] == R['sex']]
        def prior(k):
            v = P[k]; want = 0.5 if w in POSH else 0.85
            home = 0.5 if v['from'] in ('Edinburgh', 'Midlothian', 'West Lothian') and R['w'] >= 2 else 0
            return (3.0 * min(v['burr'], want) / want + home + 0.5 * min(v['mos'], 4.0) - 0.25 * max(0, abs(semis(v['f0'], R['f0'])) - 1.5)
                    - 0.09 * max(0, abs(v['age'] - R['age']) - 6) + 0.3 * trait(w, v) - (0.35 if R['w'] == 3 else 0.5) * use[k])
        count = {3: 6, 2: 4, 1: 3 if n[w] >= 10 else 2}[R['w']]
        ranked = sorted(K, key=lambda k: -prior(k)); made = 0; pairs = []
        for i, a in enumerate(ranked):
            if made >= count: break
            others = [k for k in ranked[:14] if k != a and float(E.unit(emb(a)) @ E.unit(emb(k))) < 0.8]
            if not others: continue
            key = f'{w}_b{made}'
            others = [k for k in others if {a, k} not in pairs] or others
            b = others[(i + rnd.randrange(2)) % min(4, len(others))]
            parts = plan.get(key) or [[a, 0.6], [b, 0.4]]; pairs.append({p for p, _ in parts})
            plan[key] = parts; use[parts[0][0]] += 1; use[parts[1][0]] += 0.4; made += 1
            jobs.append(dict(id=key, e=shape(w, parts, P), text=R['say'], rate=15.5 * R['pace'], seed=11 + made, cfg=1.4))
        jsave(f'{W}/plan.json', plan)
    perform(jobs, plan, C)


def more(tag='c'):
    """Another round, shaped more gently, for roles whose blends lost their accent."""
    P = sources(); C = jload(f'{W}/cands.json'); plan = jload(f'{W}/plan.json'); roles, n = order(); jobs = []
    for w in roles:
        R = CAST[w]
        if R['acc'] != 'scot': continue
        good = sum(1 for v in C.values() if v['who'] == w and v.get('burr', 0) >= (0.3 if w in POSH else 0.55) and v.get('mos', 0) >= 3.4)
        need = {3: 4, 2: 3, 1: 2 if n[w] >= 10 else 1}[R['w']]
        if good >= need: continue
        K = sorted((k for k, v in P.items() if v['sex'] == R['sex'] and v['burr'] >= 0.6),
                   key=lambda k: -(3 * P[k]['burr'] + 0.5 * P[k]['mos'] - 0.08 * max(0, abs(P[k]['age'] - R['age']) - 6) - 0.2 * max(0, abs(semis(P[k]['f0'], R['f0'])) - 1.5)))
        combos = [(K[0], K[1]), (K[1], K[2]), (K[0], K[2]), (K[2], K[3]), (K[1], K[3]), (K[3], K[0])]
        for i, (a, b) in enumerate(combos[:need - good + 2]):
            key = f'{w}_{tag}{i}'; parts = plan.setdefault(key, [[a, 0.7], [b, 0.3]])
            jobs.append(dict(id=key, e=shape(w, parts, P, True), text=R['say'], rate=15.5 * R['pace'], seed=31 + i, cfg=1.6))
    jsave(f'{W}/plan.json', plan); perform(jobs, plan, C)


def perform(jobs, plan, C):
    E.speak(jobs, f'{W}/b')
    for i, j in enumerate(jobs):
        k = j['id']; w = k.split('_')[0]; f = f'{W}/b/{k}.wav'
        if k in C or not os.path.exists(f): continue
        C[k] = {'who': w, 'path': f, 'src': [p for p, _ in plan[k]], **(measure(L.load(f), CAST[w]['say'], lean=0.35) or {'f0': 0})}
        r = C[k]; print(k, C[k]['src'], {q: r.get(q) for q in ('f0', 'age', 'mos', 'burr', 'rng', 'acc')}, flush=True)
        if i % 10 == 9: jsave(f'{W}/cands.json', C)
    jsave(f'{W}/cands.json', C)


def norm_group(D_):
    for s in 'mf':
        rows = [v for v in D_.values() if CAST[v['who']]['sex'] == s]; zscores(rows)
        bias = np.median([v['age'] - CAST[v['who']]['age'] for v in rows]) if len(rows) > 8 else 0
        for v in rows: v['years'] = v['age'] - bias
    return D_


def scored(): return norm_group({k: v for k, v in jload(f'{W}/cands.json').items() if v.get('f0')})


def clean(path, dst):
    a, sr = sf.read(path, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    a = E.trim(a, sr); a = a * min(6, 0.09 / (np.sqrt((a ** 2).mean()) + 1e-9)); a = a / max(1, np.abs(a).max() / 0.95)
    sf.write(dst, L.to(a, sr, 24000), 24000, format='FLAC', subtype='PCM_16')


def ref(r, text, acc):
    return {q: r[q] for q in ('f0', 'mos', 'rng', 'aro', 'val', 'dom', 'vp', 'burr')} | {'text': text, 'accent': acc}


def job(k, i, w, d, text, mood='calm', tag=None, seed=40):
    acc = role(w)['acc']; hot = mood == 'angry'
    return {'id': f'{k}-{i}', 'voice': k, 'who': w, 'want': [text], 'exp': round(seconds(text) * 0.85, 2), 'words': len(text.split()), 'aim': {}, 'accent': acc, 'takes': [{'text': f'[{tag or TAG[acc]}, {d}] {text}', 'seed': seed + i}],
            'least': 1, 'top': 0.95, **({'hot': 1} if hot else {})}


def rest(w): return REST.get(w) or (D.MANNER.get(w, '') + ', natural conversation').strip(', ')


# ------------------------------------------------------------------ audition
def audition(q):
    C = scored(); roles, n = order(); R = {}; J = []
    for d in ('refs', 'batch', 'done'): os.makedirs(f'{q}/{d}', exist_ok=True)
    for w in roles:
        mine = sorted((k for k in C if C[k]['who'] == w), key=lambda k: -fit(w, C[k]))
        keep = {3: 3, 2: 2, 1: 2 if n[w] >= 20 else 1}[CAST[w]['w']]
        for k in mine[:keep]:
            clean(C[k]['path'], f'{q}/refs/{k}.flac'); R[k] = ref(C[k], CAST[w]['say'], CAST[w]['acc'])
            J.append(job(k, 0, w, rest(w), CAST[w]['say']))
            if CAST[w]['w'] == 3:
                m, t = SECOND[0]; J.append(job(k, 1, w, D.MOODS[m].say, t, m))
            if CAST[w]['w'] == 3:
                m, t = SECOND[1]; J.append(job(k, 2, w, D.MOODS[m].say + ', grounded chest voice', D.held(t), m))
    json.dump(R, open(f'{q}/refs/refs.json', 'w'))
    Rec.write(q, 'xaud', J, size=420, all=1, vp=1)


# Plainer lines for a second audition.
PLAIN = {'begbie': "Listen, pal. I'm only going to say this the once. You keep your hands off my pint and we'll have no bother. Right?",
         'lizzy': "Honestly, Tommy, you're unbelievable. I've been standing here for half an hour in the rain. Where have you been?",
         'swanney': "Well now, look who's here. Come away in and take the weight off. I had a wee feeling you'd be back before long.",
         'mum': "Sit down, son, and I'll put the kettle on. You've not been eating properly. Your dad and I worry about you, that's all.",
         'mikey': "Now hold on, just hear me out for a minute. When have I ever let you down? This time it's the genuine article.",
         'host': "Good evening, everybody, and welcome back to the show. We've a cracking night lined up for you, so let's get started."}


def again(q, *roles):
    """A second audition, plainer and with a firmer accent, for roles that lost theirs."""
    C = scored(); R = jload(f'{q}/refs/refs.json'); allc = jload(f'{W}/cands.json'); J = []
    for w in roles:
        mine = sorted((k for k in C if C[k]['who'] == w and k.split('_')[1][0] != 'r'), key=lambda k: -(C[k]['burr'] * 3 + 0.3 * fit(w, C[k])))
        for i, k in enumerate(mine[:3 if CAST[w]['w'] >= 2 else 2]):
            n = f"{w}_r{k.split('_')[1]}"; text = PLAIN.get(w, CAST[w]['say'])
            clean(C[k]['path'], f'{q}/refs/{n}.flac'); R[n] = ref(C[k], CAST[w]['say'], 'scot'); allc[n] = allc[k]
            J.append(job(n, 0, w, rest(w) if i % 2 == 0 else 'natural, conversational', text, tag='strong Scottish accent', seed=70 + i))
            if CAST[w]['w'] == 3: J.append(job(n, 1, w, 'blunt and unimpressed', "Aye, right. And I'm supposed to believe that, am I? Pull the other one, pal.", tag='strong Scottish accent', seed=70 + i))
    jsave(f'{W}/cands.json', allc); json.dump(R, open(f'{q}/refs/refs.json', 'w'))
    Rec.write(q, 'xaud', J, size=420, all=1, vp=1)


def heard(q, prefix):
    """{candidate: {i: take}}"""
    out = collections.defaultdict(dict)
    for f in sorted(glob.glob(f'{q}/done/{prefix}_*.tar')):
        name = os.path.basename(f).split('.')[0]; J = {j['id']: j for j in json.load(open(f'{q}/batch/{name}.json'))['lines']}
        with tarfile.open(f) as t:
            names = {os.path.basename(m.name): m.name for m in t.getmembers()}
            for r in [json.loads(l) for l in t.extractfile(names['log.jsonl'])][1:]:
                for k in r['takes']:
                    fn = f"{r['id']}.{k['i']}.flac"
                    if fn in names and 'vp' in k: out[J[r['id']]['voice']][int(r['id'].rsplit('-', 1)[1])] = {**k, 'src': (f, names[fn]), 'want': J[r['id']]['want'][0], 'who': J[r['id']]['who']}
    return out


def judge_takes(T, memo):
    import accent, manner
    M = jload(memo)
    for k, takes in T.items():
        if k in M or 0 not in takes: continue
        a = takes[0]; x = L.to16(*sf.read(io.BytesIO(Rec.audio(a)), dtype='float32')); acc = role(a['who'])['acc']
        calm = [x] + [L.to16(*sf.read(io.BytesIO(Rec.audio(takes[i])), dtype='float32')) for i in (1,) if i in takes]
        age, g = L.who(x)
        burr = np.mean([takes[i].get('burr', 0) for i in (0, 1) if i in takes])
        if len(calm) > 1: burr = 0.5 * burr + 0.5 * accent.accent(np.concatenate([c[:16000 * 5] for c in calm]), lean=0.35)[acc]
        vp = E.unit(np.mean([takes[i]['vp'] for i in (0, 1) if i in takes], 0))
        M[k] = {q: a[q] for q in ('f0', 'rng', 'mos', 'aro', 'val', 'dom', 'speech')} | dict(who=a['who'], age=age, g=g, burr=round(float(burr), 3), acc=min(t['acc'] for t in takes.values()),
                vp=[round(float(v), 3) for v in vp], m=manner.manner(x), sim=float(np.mean([takes[i]['sim'] for i in (0, 1) if i in takes])),
                mos2=float(np.mean([takes[i]['mos'] for i in (0, 1) if i in takes])), span=(takes[2]['aro'] - a['aro']) if 2 in takes else 0.3,
                hot=takes[2]['sim'] if 2 in takes else 0.5)
        jsave(memo, M)
    return M


def value(w, r): return fit(w, r, 4.0) + 2.0 * min(r['sim'], 0.8) + 0.6 * (r['mos2'] - 4) + 1.5 * min(r['span'], 0.4) + 1.0 * min(r['hot'], 0.6) - 0.1 * max(0, r['rng'] - 11)


def together():
    S = {ch: {l['who'] for l in Ls} for ch, Ls in Rec.script().items()}
    return lambda a, b: a == 'renton' or b == 'renton' or any(a in s and b in s for s in S.values())


def pick(q):
    C = scored(); T = {**heard(q, 'xaud'), **{k: v for k, v in heard(q, 'xset').items() if '_l' in k}}; M = judge_takes(T, f'{W}/heard.json'); roles, n = order(); near = together()
    norm_group(M)
    V = {k: np.array(r['vp']) for k, r in M.items()}; chosen = jload(f'{W}/chosen.json'); fixed = set(jload(f'{W}/fixed.json', []))
    def cost(w, k):
        c = 0.0
        for o, j in chosen.items():
            if o == w or j not in V or CAST[o]['sex'] != CAST[w]['sex']: continue
            gang = w in GANG and o in GANG; lim, wt = (0.45, 14) if gang else (0.58, 8) if near(w, o) else (0.7, 3)
            if CAST[w]['w'] > CAST[o]['w'] and not gang: wt *= 0.4  # the smaller part gives way
            c = max(c, (float(V[k] @ V[j]) - lim) * wt)
            if k in C and j in C and C[k]['src'][0] != 'design' and C[k]['src'][0] == C[j]['src'][0]: c += 3 if gang else 0
        return c
    for _ in range(4):
        for w in roles:
            mine = [k for k in M if M[k]['who'] == w]
            if mine and w not in fixed: chosen[w] = max(mine, key=lambda k: value(w, M[k]) + 0.3 * fit(w, C.get(k)) - cost(w, k))
    jsave(f'{W}/chosen.json', chosen)
    for w in roles:
        if w not in chosen: print('NO VOICE', w); continue
        k = chosen[w]; r = M[k]; o = max(((float(V[k] @ V[j]), p) for p, j in chosen.items() if p != w), default=(0, ''))
        print(f"{w:11s} {k:14s} f0 {r['f0']:3d}/{CAST[w]['f0']} age {r['years']:.0f}/{CAST[w]['age']} burr {r['burr']:.2f} mos {r['mos2']:.2f} sim {r['sim']:.2f} aro {r['aro']:.2f} rng {r['rng']} span {r['span']:.2f} near {o[1]} {o[0]:.2f} {C.get(k, {}).get('src')}")


# ------------------------------------------------------------------ settle
def borrow(q, w, *donors):
    """Tries spare candidates of other roles for a role still without a good voice."""
    C = scored(); R = jload(f'{q}/refs/refs.json'); allc = jload(f'{W}/cands.json'); T = heard(q, 'xaud'); J = []
    for i, k in enumerate(donors):
        n = f"{w}_l{i}"; text = PLAIN.get(w, CAST[w]['say'])
        if k in T: open(f'{q}/refs/{n}.flac', 'wb').write(Rec.audio(T[k][0])); R[n] = ref({**T[k][0], 'burr': T[k][0].get('burr', 0)}, T[k][0]['want'], 'scot')
        else: clean(C[k]['path'], f'{q}/refs/{n}.flac'); R[n] = ref(C[k], CAST[C[k]['who']]['say'], 'scot')
        allc[n] = {**allc[k], 'who': w}
        J.append(job(n, 0, w, 'natural, conversational', text, tag='strong Scottish accent', seed=90 + i))
    jsave(f'{W}/cands.json', allc); json.dump(R, open(f'{q}/refs/refs.json', 'w'))
    return J


def settle(q, *lend):
    """Second pass for the leads: perform from Drama 3's own take, and make the hollowed-out Tommy.
    lend: role=candidate,candidate tries borrowed candidates in the same pass."""
    chosen = jload(f'{W}/chosen.json'); M = jload(f'{W}/heard.json'); T = heard(q, 'xaud'); J = []
    for x in lend: w, ks = x.split('='); J += borrow(q, w, *ks.split(','))
    R = jload(f'{q}/refs/refs.json')
    for w, k in chosen.items():
        if CAST[w]['w'] < 3: continue
        s = f'{w}_s'; open(f'{q}/refs/{s}.flac', 'wb').write(Rec.audio(T[k][0])); R[s] = ref(M[k], T[k][0]['want'], CAST[w]['acc'])
        tag = 'strong Scottish accent'
        J.append(job(s, 0, w, rest(w), PROBE, tag=tag)); J.append(job(s, 1, w, D.MOODS['wry'].say, SECOND[0][1], 'wry', tag=tag))
        J.append(job(s, 3, w, rest(w), PROBE, tag=tag, seed=55))
        J.append(job(k, 0, w, rest(w), PROBE, tag=tag))
    if 'tommy' in chosen:
        k = chosen['tommy']; t = "I haven't been out much lately. It's just easier to stay in, you know. Put the kettle on if you want."
        open(f'{q}/refs/tommyill_s.flac', 'wb').write(Rec.audio(T[k][0])); R['tommyill_s'] = ref(M[k], T[k][0]['want'], 'scot')
        for i, d in enumerate(('weak, hollow and exhausted, slow and hoarse', 'frail, drained and lifeless, a sick man', 'hollow, weary and flat, barely any energy')):
            j = job('tommyill_s', i, 'tommyill', d, t); j['exp'] *= 1.3; J.append(j)
    json.dump(R, open(f'{q}/refs/refs.json', 'w'))
    Rec.write(q, 'xset', J, size=420, all=1, vp=1)


def store(data, dst):
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    a = E.trim(a, sr, 0.05, 0.15); a = a * min(4, 0.1 / (np.sqrt((a ** 2).mean()) + 1e-9))
    sf.write(dst, np.clip(a, -0.98, 0.98), sr, format='FLAC', subtype='PCM_16')


def export(q):
    """The blend itself stays the reference: performed from Drama 3's own take, voices drift up and lose accent.
    What the judge expects of each voice is measured from Drama 3's performances of it."""
    chosen = jload(f'{W}/chosen.json'); M = jload(f'{W}/heard.json'); S = heard(q, 'xset'); C = jload(f'{W}/cands.json'); Q = jload(f'{q}/refs/refs.json')
    T = {**heard(q, 'xaud'), **{k: v for k, v in S.items() if '_l' in k}}
    os.makedirs(REFS, exist_ok=True); out = {}
    for w in CAST:
        k = chosen[w]; r = M[k]; src_ = C.get(k, {}).get('src', []); acc = CAST[w]['acc']
        takes = [t for i, t in T[k].items() if i in (0, 1)] + ([S[k][0]] if 0 in S.get(k, {}) else [])
        calm = [T[k][0]] + takes[-1:] * (0 in S.get(k, {}))
        e = {q_: r[q_] for q_ in ('f0', 'mos', 'rng', 'dom')} | {'aro': round(float(np.mean([t['aro'] for t in calm])), 3), 'val': round(float(np.mean([t['val'] for t in calm])), 3),
             'vp': [round(float(v), 3) for v in E.unit(sum(E.unit(np.array(t['vp'])) for t in takes))], 'burr': round(float(np.mean([t.get('burr', 0) for t in takes])), 3),
             'text': Q[k]['text'], 'accent': acc, 'tag': 'strong Scottish accent' if acc == 'scot' and w not in POSH else TAG[acc],
             'from': 'designed' if src_ == ['design'] else 'blend of ' + ' + '.join('Common Voice' if p.startswith('cv') else f'VCTK {p}' if p[0] == 'p' else 'ZONOS3 stock voice' for p in src_)}
        store(open(f'{q}/refs/{k}.flac', 'rb').read(), f'{REFS}/{w}.flac')
        out[w] = e
    ill = [t for t in S.get('tommyill_s', {}).values() if t['acc'] > 0.9]
    if ill:
        t = max(ill, key=lambda t: t['sim'] * 2 - t['aro'] * 3 + t['mos'] * 0.5 + t.get('burr', 0))
        store(Rec.audio(t), f'{REFS}/tommyill.flac')
        out['tommyill'] = {q_: t[q_] for q_ in ('f0', 'mos', 'rng', 'aro', 'val', 'dom', 'vp')} | {'burr': t.get('burr', 0), 'text': t['want'], 'accent': 'scot', 'tag': 'strong Scottish accent', 'from': "tommy's voice"}
        print('tommyill', {q_: t.get(q_) for q_ in ('f0', 'aro', 'sim', 'mos', 'burr', 'text')})
    json.dump(out, open(f'{REFS}/refs.json', 'w'))
    print(len(out), 'voices in', REFS)


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    {'pool': pool, 'design': design, 'blend': blend, 'more': more, 'audition': audition, 'again': again, 'pick': pick, 'settle': settle, 'export': export}[cmd](*a)
