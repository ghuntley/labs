"""Shapes the designed voices and casts one per part.

  python choose.py shape WORK [voice ...]          variants of every seed, measured -> WORK/cands/
  python choose.py pick WORK QUEUE [--write] [--all] [voice=cand ...]
  python choose.py more WORK [voice ...]           further variants for parts that fell short
  python choose.py own WORK seed ...               enter the designer's own reading of a seed
  python choose.py confirm WORK [voice ...]        second opinion on the finalists' accents
  python choose.py again WORK                      re-records the shipped cast from chosen.json

Each seed is carried into ZONOS3-Mini's speaker space and nudged toward the accent, pitch and
texture its part asks for. The pick favours clean speech, the right accent, pitch and age, a
resting delivery with room to act, and distance from voices already cast.
"""
import base64, collections, glob, hashlib, io, itertools, json, math, os, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, soxr
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
from cast import CAST, SHAPE, LEADS, FEATURED
import shape as Z

SR = 44100
DOSE = {'scot': (1.6, 2.0), 'brit': (1.3, 1.7), 'us': (0.5, 1.0), 'es': (1.0, 1.4), 'de': (1.0, 1.4), 'fr': (1.0, 1.4)}
NATIVE = ('us', 'brit', 'irish', 'scot', 'oceania', 'welsh', 'nirish', 'safrica')
pack = lambda e: base64.b64encode(np.asarray(e, '<f2').tobytes()).decode()
unpack = lambda s: np.frombuffer(base64.b64decode(s), '<f2').astype(np.float32)


def trim(x, sr=SR):
    h = sr // 100; n = len(x) // h
    e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); on = np.where(e > max(e.max() * 0.02, 1e-4))[0]
    return x[max(0, on[0] - 8) * h:min(n, on[-1] + 20) * h] if len(on) else x


def render(v, e, seed, over=None):
    c, s = CAST[v], SHAPE.get(v, {})
    ctl = {'expressive.expressive': 3.0 if c['rest'] >= 0.5 else 2.0, 'delivery.conversational': 1.0}
    if c['rest'] <= 0.43: ctl = {'expressive.expressive': 1.0, 'emotions.serene': 1.5}
    if over: ctl = over
    return trim(Z.speak(e, c['t'], seed=seed, rate=s.get('rate', 15.5), lang='en_gb' if c['acc'] in ('scot', 'brit') else 'en_us', controls=ctl))


def measure(v, x, sr=SR):
    import listen as L, accent as P
    c = CAST[v]; y = L.to16(x, sr); s = L.shape(y)
    if s['speech'] < 2: return None
    h, _ = L.hear(y)
    f0, rng, _ = L.pitch(y, 55, 700)
    age, g = P.person(y)
    acc = P.accent(y) if c['g'] != 'c' else {}
    A, D, V = L.energy(y)
    return dict(miss=round(L.miss(c['t'], h)[0], 3), heard=h, f0=f0, rng=rng, mos=round(L.natural(y), 2), A=A, V=V, age=age, g=g, acc=acc, secs=s['speech'], gap=s['gap'],
                spk=[round(float(q), 4) for q in L.voiceprint(y)])


def off(v, f0):
    lo, hi = CAST[v]['hz']; f0 = f0 or 100
    return 12 * math.log2(f0 / hi) if f0 > hi else 12 * math.log2(f0 / lo) if f0 < lo else 0.0


def accent_fit(v, m):
    a, p = CAST[v]['acc'], m.get('acc') or {}
    if not p: return 1.0
    if not a: return min(1.0, sum(p.get(k, 0) for k in NATIVE) + 0.25)
    import accent as P
    return P.score(p, a) + (0.3 * p.get('irish', 0) if a == 'scot' else 0.4 * p.get('welsh', 0) if a == 'brit' else 0.3 * p.get('other', 0) if a == 'fr' else 0.6 * (p.get('other', 0) + p.get('slavic', 0) + p.get('safrica', 0)) if a == 'de' else 0)


def fit(v, m):
    c = CAST[v]; f, male, kid = m['g']
    g = kid + 0.5 * f if c['g'] == 'c' else male if c['g'] == 'm' else f
    s = 1.3 * min(m['mos'], 4.5) - 10 * max(0, m['miss'] - (0.1 if c['acc'] == 'de' else 0.03)) - 4 * max(0, 0.8 - g)
    s -= 0.4 * abs(off(v, m['f0']))
    s -= 0.04 * max(0, abs(m['age'] + (8 if c['g'] != 'c' else 0) - c['age']) - 10)  # the estimator reads these voices young
    s += (3.0 if c['acc'] in ('scot', 'es', 'de', 'fr', 'brit') else 1.8) * min(0.9, accent_fit(v, m))
    s -= 6 * max(0, abs(m['A'] - c['rest']) - 0.08)
    s += 0.06 * min(m['rng'], 12) - 0.1 * max(0, m['rng'] - 16)
    s -= max(0, m['gap'] - 1.0) + 0.3 * max(0, m['secs'] - 12) + (1 if m['secs'] < 5 else 0)
    return s


def recipe(v, base, k, m0=None):
    """-> (embedding, description) for variant k of a seed."""
    c, s = CAST[v], SHAPE.get(v, {})
    ctl = {'room.clean': 1.0, **{f'tex.{t}': d for t, d in s.get('tex', {}).items()}}
    if s.get('age'): ctl['id.age'] = s['age']
    if s.get('pitch'): ctl['pitch.pitch'] = s['pitch']
    ctl['pitch.pitch_range'] = s.get('rng', 0.5)
    e, note = base, {}
    if c['acc']: ctl[Z.ACCENT[c['acc']]] = DOSE[c['acc']][k % 2]
    elif c['g'] != 'c' and k == 1 and m0 and accent_fit(v, m0) < 0.5: ctl['en.american'] = 1.3
    if k >= 2 and s.get('mix'):
        name, t = s['mix']; e = Z.blend(base, Z.stock(name), t); note['mix'] = [name, t]
    if m0:  # correct what the first variant got wrong
        o = off(v, m0['f0'])
        if abs(o) > 0.5: ctl['pitch.pitch'] = round(float(np.clip(ctl.get('pitch.pitch', 0) - (o + math.copysign(1.5, o)) / 2.2, -2.5, 2.5)), 2)
        f, male, kid = m0['g']
        if c['g'] == 'm' and male < 0.8: ctl['id.gender'] = -0.8
        if c['g'] == 'f' and f < 0.8: ctl['id.gender'] = 0.8
        if c['g'] != 'c' and abs(m0['age'] - c['age']) > 12: ctl['id.age'] = round(float(np.clip(ctl.get('id.age', 0) + (c['age'] - m0['age']) / 15, -2, 2)), 2)
    return Z.steer(e, ctl), {**note, 'ctl': ctl}


def many(fn, xs):
    with ThreadPoolExecutor(6) as ex: return list(ex.map(fn, xs))


def record_cands(work, book, batch):
    import accent as P
    sd = lambda k: zlib.crc32(k.encode()) % 100000
    for (key, v, e, note), x in zip(batch, many(lambda b: render(b[1], b[2], sd(b[0]), b[3].get('over')), batch)):
        m = measure(v, x)
        if not m: book[key] = {'bad': 1}; continue
        sf.write(f'{work}/cands/{key}.flac', x, SR)
        book[key] = {**m, **note, 'v': v, 'e': pack(e), 'seed': sd(key)}
        print(f"{key:16} f0 {m['f0']:5.0f} rng {m['rng']:4.1f} mos {m['mos']:.2f} miss {m['miss']:.2f} A {m['A']:.2f} age {m['age']} g {m['g']} {P.top(m['acc']) if m['acc'] else ''} -> {fit(v, m):.2f}", flush=True)
    json.dump(book, open(f'{work}/cands.json', 'w'))


# Second thoughts for parts whose first auditions fell short: (stock voice, share, extra steering, delivery).
CALM, EASY = {'expressive.expressive': 1.0, 'emotions.serene': 2.0}, {'expressive.expressive': 1.5, 'delivery.conversational': 1.0}
MORE = {
    'shrek': [('Cillian', .5, {'id.age': 1.2, 'en.scottish': 1.8, 'tex.deep': 2.5, 'tex.raspy': 2.0}, None), ('Cillian', .4, {'id.age': 1.0, 'en.scottish': 2.0, 'tex.deep': 3.0}, None),
              ('Cillian', .6, {'id.age': 1.5, 'en.scottish': 1.6, 'tex.deep': 2.0, 'tex.authoritative': 1.5}, None),
              ('Cillian', .7, {'en.scottish': 1.8, 'tex.deep': 3.0, 'tex.raspy': 1.5}, None), ('Cillian', .65, {'en.scottish': 2.0, 'id.age': .6, 'tex.deep': 3.0, 'pitch.pitch': -.5}, None),
              ('Cillian', .75, {'en.scottish': 1.5, 'id.age': .8, 'tex.deep': 2.5, 'tex.husky': 2.0}, None)],
    'donkey': [('Jett', .5, {'en.american': 1.2, 'id.age': .5}, EASY), ('Jett', .3, {'en.american': 1.5, 'id.gender': -.6}, EASY), ('Wyatt', .3, {'en.american': 1.2, 'pitch.pitch': 1.0}, EASY)],
    'fiona': [('Savannah', .6, {'en.american': 1.5}, None), ('Savannah', .5, {'en.american': 1.8, 'pitch.pitch': .5}, None), (None, 0, {'en.american': 2.0}, EASY)],
    'godmother': [('Savannah', .45, {'en.american': 1.2, 'id.age': 1.5, 'tex.authoritative': 2.0}, EASY), ('Imogen', .45, {'en.british': 1.0, 'id.age': 1.0, 'tex.authoritative': 1.5}, EASY),
                  ('Savannah', .6, {'en.american': 1.0, 'id.age': 1.8, 'tex.husky': 1.5}, EASY), (None, 0, {'en.american': 1.8, 'id.age': 1.0, 'pitch.pitch': -1.2}, EASY)],
    'harold': [('Rupert', .6, {'en.british': 1.2, 'id.age': 1.2}, EASY), ('Rupert', .5, {'en.british': 1.0, 'id.age': 1.5, 'pitch.pitch': 1.0}, EASY), (None, 0, {'en.british': 1.0, 'id.age': 1.0}, EASY),
               ('Rupert', .8, {'en.british': 1.0, 'id.age': 1.3, 'pitch.pitch': .8, 'tex.shrill': 1.0}, EASY), ('Rupert', .75, {'en.british': .8, 'id.age': 1.6, 'pitch.pitch': 1.2}, EASY)],
    'gingy': [('Jett', .7, {'en.american': 1.2, 'pitch.pitch': 1.5, 'tex.shrill': 2.5, 'id.gender': -.4}, CALM), ('Wyatt', .6, {'en.american': 1.2, 'pitch.pitch': 2.0, 'tex.shrill': 2.5, 'id.gender': -.4}, EASY),
              ('Jett', .6, {'en.american': 1.5, 'pitch.pitch': .8, 'tex.shrill': 2.5, 'id.gender': -.4}, CALM)],
    'chorus': [('Savannah', .6, {'en.american': 1.2, 'pitch.pitch': .8, 'id.gender': .6}, EASY), ('Savannah', .85, {'en.american': 1.2, 'pitch.pitch': 1.0}, EASY)],
    'maiden': [('Savannah', .55, {'en.american': 1.3, 'pitch.pitch': 1.0, 'id.age': -.5}, EASY), ('Savannah', .75, {'en.american': 1.5, 'pitch.pitch': 1.0, 'id.age': -.5}, EASY)],
    'maiden2': [('Willow', .55, {'en.american': 1.3, 'tex.husky': 1.5, 'pitch.pitch': .5}, EASY), ('Savannah', .5, {'en.american': 1.5, 'tex.husky': 2.0}, EASY)],
    'reporter': [('Savannah', .6, {'en.american': 1.5, 'id.age': 1.5, 'tex.husky': 2.5, 'pitch.pitch': -.6}, EASY), ('Savannah', .7, {'en.american': 1.2, 'id.age': 1.8, 'tex.raspy': 2.0, 'tex.authoritative': 1.5}, EASY),
                 ('Imogen', .6, {'en.british': 1.5, 'id.age': 1.5, 'tex.raspy': 2.0, 'tex.husky': 1.5}, EASY), ('Morgana', .45, {'en.american': 1.5, 'id.age': 1.0, 'tex.husky': 2.0}, EASY),
                 (None, 0, {'en.american': 2.0, 'id.age': 1.2, 'tex.raspy': 2.0, 'pitch.pitch': -1.0}, EASY)],
    'pig': [('Wolfgang', .7, {'pitch.pitch': .8}, EASY), ('Wolfgang', .5, {'l1.deu': .5, 'pitch.pitch': 1.0}, EASY)],
    'pig2': [('Wolfgang', .6, {'tex.deep': 1.0, 'id.age': .8}, EASY)],
    'mouse': [('Wyatt', .5, {'en.american': 1.2, 'pitch.pitch': 1.5, 'tex.shrill': 1.5, 'id.gender': -.8}, EASY), ('Rupert', .5, {'en.british': 1.0, 'pitch.pitch': 1.5, 'tex.shrill': 1.5, 'id.gender': -.8}, EASY)],
    'pirate': [('Cillian', .8, {'tex.raspy': 3.0, 'pitch.pitch': -.5, 'id.age': .8}, EASY), ('Thaddeus', .8, {'tex.raspy': 3.5, 'tex.husky': 2.0}, EASY), ('Cillian', .4, {'tex.raspy': 3.0, 'tex.deep': 1.5, 'en.british': .8}, EASY)],
    'cedric': [('Rupert', .6, {'en.british': 1.5, 'pitch.pitch_range': -.5}, CALM)],
    'oldwoman': [('Morgana', .5, {'id.age': 1.8, 'tex.soft': 1.5, 'en.british': 1.0}, EASY)],
    'townswoman': [('Imogen', .7, {'en.british': 1.0, 'pitch.pitch': 1.0, 'id.age': -.6}, EASY)],
    'youngfiona': [(None, 0, {'pitch.pitch': -1.0, 'en.american': 1.0}, EASY), ('Savannah', .3, {'id.age': -1.5, 'pitch.pitch': .5, 'en.american': 1.0}, EASY)],
    'pinocchio': [(None, 0, {'id.gender': -1.0, 'id.age': -1.5, 'pitch.pitch': .5, 'tex.shrill': 1.5}, EASY), ('Jett', .3, {'id.age': -2.0, 'pitch.pitch': 2.0, 'tex.shrill': 2.0}, EASY)],
    'mongo': [('Thaddeus', .5, {'tex.deep': 4.0, 'pitch.pitch': -1.5, 'tex.soft': 1.5, 'en.american': 1.0}, EASY)],
    'puss': [(None, 0, {'l1.spa': 1.2, 'pitch.pitch': -1.0, 'tex.deep': 1.5}, None), ('Rodrigo', .3, {'l1.spa': .8, 'id.age': .8, 'tex.deep': 1.0}, None)],
}


def more(work, only=()):
    book = json.load(open(f'{work}/cands.json')); batch = []
    for v, R in MORE.items():
        if only and v not in only: continue
        seeds = sorted(glob.glob(f'{work}/zemb/{v}-*.npy'))
        for i, (name, t, ctl, over) in enumerate(R):
            for f in (seeds[:2] if v in LEADS else seeds[-2:]):
                k = os.path.basename(f)[:-4]; key = f'{k}.m{i}'
                if key in book: continue
                e = np.load(f)
                if name: e = Z.blend(e, Z.stock(name), t)
                ctl2 = {'room.clean': 1.0, 'pitch.pitch_range': SHAPE.get(v, {}).get('rng', 0.5), **ctl}
                batch.append((key, v, Z.steer(e, ctl2), {'ctl': ctl2, **({'mix': [name, t]} if name else {}), **({'over': over} if over else {})}))
    for i in range(0, len(batch), 6): record_cands(work, book, batch[i:i + 6])


PROBE = "When the sunlight strikes raindrops in the air, they act like a prism and form a rainbow. People look, but no one ever finds it."


def confirm(work, only=(), top=5):
    """The accent listener is swayed by the sentence, so finalists are heard again on another one."""
    import accent as P, listen as L
    book = json.load(open(f'{work}/cands.json')); todo = []
    for v in only or LEADS:
        ks = sorted((k for k, m in book.items() if m.get('v') == v and 'e' in m), key=lambda k: -fit(v, book[k]))[:top]
        todo += [k for k in ks if 'acc0' not in book[k]]
    lang = lambda v: 'en_gb' if CAST[v]['acc'] in ('scot', 'brit') else 'en_us'
    for k, x in zip(todo, many(lambda k: Z.speak(unpack(book[k]['e']), PROBE, seed=11, lang=lang(book[k]['v'])), todo)):
        m = book[k]; p = P.accent(L.to16(trim(x), SR)); m['acc0'] = m['acc']
        m['acc'] = {a: round((m['acc'][a] + p[a]) / 2, 3) for a in p}
        print(f"{k:16} {P.top(m['acc0'], 2):24} + {P.top(p, 2):24} -> {fit(m['v'], m):.2f}", flush=True)
    json.dump(book, open(f'{work}/cands.json', 'w'))


c_acc = lambda v: CAST[v]['acc']


def shape_all(work, only=()):
    os.makedirs(f'{work}/cands', exist_ok=True); os.makedirs(f'{work}/zemb', exist_ok=True)
    book_f = f'{work}/cands.json'; book = json.load(open(book_f)) if os.path.exists(book_f) else {}
    seeds = sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{work}/seeds/*.wav') if '.tmp' not in f)
    seeds = [k for k in seeds if (not only or k.split('-')[0] in only) and f'{k}.0' not in book]

    run = lambda batch: record_cands(work, book, batch)

    E = {}
    for k in seeds:
        f = f'{work}/zemb/{k}.npy'
        if not os.path.exists(f): np.save(f, Z.encode(*sf.read(f'{work}/seeds/{k}.wav', dtype='float32')))
        E[k] = np.load(f)
    for i in range(0, len(seeds), 6):
        grp = seeds[i:i + 6]
        run([(f'{k}.0', k.split('-')[0], *recipe(k.split('-')[0], E[k], 0)) for k in grp])
        more = []
        for k in grp:
            v = k.split('-')[0]; m0 = book.get(f'{k}.0')
            if not m0 or m0.get('bad'): continue
            need = abs(off(v, m0['f0'])) > 1 or accent_fit(v, m0) < (0.6 if c_acc(v) else 0.5) or m0['miss'] > 0.05 or m0['mos'] < 3.8 or v in LEADS
            if need: more.append((f'{k}.1', v, *recipe(v, E[k], 1, m0)))
            if SHAPE.get(v, {}).get('mix') and k.endswith(('-0', '-1')): more.append((f'{k}.2', v, *recipe(v, E[k], 2, m0)))
            if SHAPE.get(v, {}).get('mix') and v in LEADS and k.endswith('-0'): more.append((f'{k}.3', v, *recipe(v, E[k], 3, m0)))
        for j in range(0, len(more), 6): run(more[j:j + 6])
    own(work, book, [k for k in seeds if CAST[k.split('-')[0]]['g'] == 'c'])
    json.dump(book, open(book_f, 'w'))


def own(work, book=None, keys=()):
    """The designer's own reading stays in the running for children and accents the shaper handles less well."""
    if book is None: book = json.load(open(f'{work}/cands.json'))
    for k in keys:
        v = k.split('-')[0]
        if f'{k}.q' not in book:
            if not os.path.exists(f'{work}/zemb/{k}.npy'): np.save(f'{work}/zemb/{k}.npy', Z.encode(*sf.read(f'{work}/seeds/{k}.wav', dtype='float32')))
            x, sr = sf.read(f'{work}/seeds/{k}.wav', dtype='float32'); x = trim(x, sr); m = measure(v, x, sr)
            if m:
                sf.write(f'{work}/cands/{k}.q.flac', x, sr); book[f'{k}.q'] = {**m, 'v': v}
                import accent as P
                print(f"{k + '.q':16} f0 {m['f0']:5.0f} rng {m['rng']:4.1f} mos {m['mos']:.2f} miss {m['miss']:.2f} A {m['A']:.2f} age {m['age']} g {m['g']} {P.top(m['acc']) if m['acc'] else ''} -> {fit(v, m):.2f}", flush=True)
    json.dump(book, open(f'{work}/cands.json', 'w'))


def together(lines):
    import direct
    share, count = collections.Counter(), collections.Counter()
    for ch, L in direct.load_lines(lines).items():
        vs = [direct.cast_for(ch, l)[0] for l in L]; count.update(vs)
        for a, b in itertools.combinations(sorted(set(vs)), 2): share[a, b] += 1; share[b, a] += 1
    return share, count


def reference(v, x, sr, src):
    """Levels a clip and measures what the judge needs to know about the voice."""
    import listen as L, judge, calibrate
    x = soxr.resample(x, sr, 24000).astype(np.float32) if sr != 24000 else x.copy(); sr = 24000
    h = sr // 50; n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))
    x *= 0.1 / (np.sqrt((e[e > e.max() * 0.15] ** 2).mean()) + 1e-9); x *= min(1, 0.95 / (np.abs(x).max() + 1e-9))
    f = sr // 100; x[:f] *= np.linspace(0, 1, f); x[-f * 3:] *= np.linspace(1, 0, f * 3)
    text = CAST[v]['t']; o, emb = L.listen(L.to16(x, sr), [text])
    ax = {a: round(float(q), 2) for a, q in judge.axes(o).items()}
    b = io.BytesIO(); sf.write(b, x, sr, format='FLAC', subtype='PCM_16')
    r = dict(h=hashlib.sha1(b.getvalue()).hexdigest()[:10], src=src, text=text, f0=o['f0'], mos=o['mos'], cps=round(min(19, max(12, len(text) / o['speech'])), 2),
             spk=[round(float(q), 5) for q in emb[:192]], clap=[round(float(q), 5) for q in emb[192:]], ref=ax,
             base={a: round(0.6 * q + calibrate.DRIFT.get(a, 0), 2) for a, q in ax.items()})
    odd = CAST[v]['g'] == 'c' or CAST[v]['fx'] in ('tiny', 'giant', 'mouse', 'toy')
    adj = min(0, (o['mos'] - 4.2) * 1.5) - (0.3 if odd else 0)
    if adj < -0.05: r['mosadj'] = round(max(-0.9, adj), 2)
    if odd: r['simadj'] = -0.06
    if CAST[v]['acc'] in ('scot', 'es', 'de', 'fr'): r['tol'] = 0.03
    if CAST[v]['rest'] > 0.53: r.update(cool=-0.1, hot=0.03)
    return b.getvalue(), r


def pick(work, q, args):
    import record
    book = {k: m for k, m in json.load(open(f'{work}/cands.json')).items() if not m.get('bad')}
    force = dict(a.split('=') for a in args if '=' in a)
    lines = next((a for a in args if os.path.isdir(a)), None)
    share, count = together(lines) if lines else (collections.Counter(), collections.Counter())
    have = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{q}/refs/*.json')}
    by = collections.defaultdict(list)
    sure = {m['v'] for m in book.values() if 'acc0' in m}
    for k, m in book.items():
        if m['v'] not in sure or 'acc0' in m: by[m['v']].append(k)
    V = {k: np.array(m['spk'], np.float32) for k, m in book.items()}
    fixed = {v: np.array(r.get('spk0', r['spk']), np.float32) for v, r in have.items() if v not in force and '--all' not in args}
    todo = sorted((v for v in by if v not in fixed), key=lambda v: (v not in LEADS, v not in FEATURED, -count[v]))
    chosen = {v: force[v] for v in force}

    def near(v, k):
        others = list(fixed.items()) + [(w, V[c]) for w, c in chosen.items() if w != v]
        return max(((float(V[k] @ o), w) for w, o in others), default=(0.0, ''))

    def total(v, k):
        pen = 0.0
        for w, o in list(fixed.items()) + [(w, V[c]) for w, c in chosen.items() if w != v]:
            wt = 7 if v in LEADS and w in LEADS else 5 if share[v, w] else 2.5
            pen = max(pen, wt * max(0, float(V[k] @ o) - 0.45))
        return fit(v, book[k]) - pen
    for _ in range(3):
        for v in todo:
            if v not in force: chosen[v] = max(by[v], key=lambda k: total(v, k))
    import accent as P
    for v in todo:
        k = chosen[v]; m = book[k]; s, w = near(v, k)
        print(f"{v:11} {k:15} f0 {m['f0']:4.0f} rng {m['rng']:4.1f} mos {m['mos']:.2f} A {m['A']:.2f} age {m['age']:2} g {m['g']} miss {m['miss']:.2f} {P.top(m['acc'], 2) if m['acc'] else '':22} near {w} {s:.2f} fit {fit(v, m):.2f}")
    if '--write' not in args: return
    os.makedirs(f'{q}/refs', exist_ok=True)
    cf = os.path.join(HERE, 'chosen.json'); kept = json.load(open(cf)) if os.path.exists(cf) else {}
    for v in todo:
        k = chosen[v]; m = book[k]; x, sr = sf.read(f'{work}/cands/{k}.flac', dtype='float32')
        data, r = reference(v, x, sr, k)
        record.put(f'{q}/refs/{v}.flac', data); record.put(f'{q}/refs/{v}.json', json.dumps(r).encode())
        kept[v] = {'from': k, 'f0': m['f0'], 'age': m['age'], **({'accent': P.top(m['acc'], 1)} if m['acc'] else {}), **({a: m[a] for a in ('e', 'seed', 'mix', 'ctl', 'over') if a in m})}
        json.dump(kept, open(cf, 'w'), indent=0)


def again(work):
    os.makedirs(f'{work}/cands', exist_ok=True); book = {}
    kept = [(v, c) for v, c in json.load(open(os.path.join(HERE, 'chosen.json'))).items() if 'e' in c]
    for (v, c), x in zip(kept, many(lambda kc: render(kc[0], unpack(kc[1]['e']), kc[1]['seed'], kc[1].get('over')), kept)):
        sf.write(f"{work}/cands/{c['from']}.flac", x, SR); book[c['from']] = {**measure(v, x), **c, 'v': v}
    json.dump(book, open(f'{work}/cands.json', 'w'))


if __name__ == '__main__':
    cmd, work, *rest = sys.argv[1:]
    if cmd == 'shape': shape_all(work, rest)
    elif cmd == 'pick': pick(work, rest[0], rest[1:])
    elif cmd == 'again': again(work)
    elif cmd == 'more': more(work, rest)
    elif cmd == 'own': own(work, None, rest)
    elif cmd == 'confirm': confirm(work, rest)
