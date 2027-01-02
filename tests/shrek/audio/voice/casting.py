#!/usr/bin/env python3
"""Casts original voices from the descriptions in cast.py. Nothing is cloned from a real person.

  casting.py audition DIR [--more who=N ...]   design candidate voices with Qwen3-TTS VoiceDesign into DIR/cast/
  casting.py pick DIR REFS [--pick who=id ...] [--dry] [--add]
                                               choose one candidate per voice and write REFS/<voice>.flac and refs.json
  casting.py again DIR REFS                    design the voices this game was cast with (cast.json)
  casting.py free DIR                          invent accented voices with Drama 3 itself, from the descriptions in FREE
  casting.py reread DIR N --only [id ...]               have Drama 3 read each native-language design (and the ids named) back in English

Voices with a `native` reading are designed in that language so that the accent survives into English.
"""
import argparse, glob, hashlib, json, math, os, re, sys, zlib
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from cast import VOICES, USED

HERE = os.path.dirname(os.path.abspath(__file__))
CHOSEN = os.path.join(HERE, 'cast.json')
TAILS = ['Professional voice actor with natural, expressive delivery. Clean close-miked studio recording.',
         'Clean close-miked studio recording.',
         'Natural, expressive film dialogue at a conversational volume. Clean, dry studio recording.']


def instruct(c, k=0):
    who = {'m': 'Male speaker', 'f': 'Female speaker', 'c': 'Child speaker'}[c['g']]
    age = c['age'] + (8 if c['age'] >= 55 and k % 2 else 0)
    head = '' if k % 3 == 1 else f"{who}, about {age} years old. "
    desc = c['alt'] if c.get('alt') and k % 2 else c['desc']
    return f"{head}{desc} {TAILS[k % 3]}"


def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', s)}


def jobs(more):
    out = []
    for rank, (w, c) in enumerate(VOICES.items()):
        if (more and w not in more) or w not in USED: continue
        first, n = (21, more[w]) if more else (10, c['n'])
        for i in range(n):
            k = first + i
            j = {'id': f'{w}_{k}', 'who': w, 'text': c['say'], 'desc': instruct(c, k), 'seed': zlib.crc32(f'{w}{k}'.encode()) % 100000, 'order': (0 if c['n'] > 2 and i < 3 else 1 if i < 2 else 2, rank)}
            if c.get('native'): j.update(lang=c['native'][0], text=c['native'][1], id=f'{w}_{k}n')
            out.append(j)
    return sorted(out, key=lambda j: j['order'])


def audition(d, todo):
    import studio, ears
    os.makedirs(d + '/cast', exist_ok=True); os.makedirs(d + '/native', exist_ok=True)
    where = lambda j: f"{d}/{'native' if j.get('lang') else 'cast'}/{j['id']}.zip"
    todo = [j for j in todo if not os.path.exists(where(j))]
    if todo: studio.start('cast')
    for j in todo:
        try:
            x, sr = studio.gen(input=j['text'], instruct=j['desc'], language=j.get('lang', 'English'), seed=j['seed'], max_tokens=int(len(j['text']) * 1.4 + 50))
        except Exception as e:
            studio.log('failed', j['id'], e); studio.start('cast'); continue
        if j.get('lang'):
            r = ears.shape(ears.to16(x, sr)); studio.log(j['id'], f"f0 {r.get('f0')} {r['dur']}s")
            studio.save(where(j), {'id': j['id'], 'job': j, 'takes': [r]}, [x], [np.zeros(4)], sr); continue
        r, e = ears.measure(x, sr, j['text'])
        studio.log(j['id'], f"f0 {r.get('f0')} mos {r.get('mos')} cer {r.get('cer')} {r['dur']}s")
        studio.save(where(j), {'id': j['id'], 'job': j, 'takes': [r]}, [x], [e], sr)
    studio.stop()


# Descriptions Drama 3 performs with no reference, which is how it finds a Scottish voice.
FREE = {'shrek': (20, 100, [
    "[a big middle-aged Scottish man with a deep, gruff voice and a thick Glasgow accent, calm and weary]",
    "[deep gravelly male voice, broad Scottish accent, relaxed conversational tone]",
    "[low, gruff Scottish brogue, middle-aged man, unhurried]",
    "[heavy Scottish accent, deep male bass voice, dry and grumpy]",
    "Direction: A large, gruff Scotsman in his forties with a deep gravelly voice and a strong Scottish accent. Speak calmly at a natural pace. Line:"],
    ["Aye, well, I've had a long day. The roof's leaking, my supper's gone cold, and now you're at my door. So what is it you want?",
     "Och, would you look at the state of this place. I leave for one wee afternoon and the whole garden's a right mess. Who's been tramping through my turnips?"])}


def perform(d, refs, todo):
    """todo: [(job, ref or None, prompt, max frames)] -> measured candidates in d/cast."""
    import batchgen, studio, ears, soundfile as sf, soxr
    os.makedirs(d + '/tmp', exist_ok=True); os.makedirs(d + '/cast', exist_ok=True)
    todo = [t for t in todo if not os.path.exists(f"{d}/cast/{t[0]['id']}.zip")]
    if not todo: return
    batchgen.run({**refs, 'none': None}, [{'out': f"{d}/tmp/{j['id']}", 'ref': r or 'none', 'text': p, 'seed': j['seed'], 'max': m} for j, r, p, m in todo])
    for j, *_ in todo:
        f = f"{d}/tmp/{j['id']}.wav"
        if not os.path.exists(f): continue
        x, sr = sf.read(f, dtype='float32'); x = soxr.resample(x, sr, 24000).astype(np.float32)
        r, e = ears.measure(x, 24000, j['text'])
        studio.log(j['id'], f"f0 {r.get('f0')} mos {r.get('mos')} cer {r.get('cer')} {r['dur']}s")
        studio.save(f"{d}/cast/{j['id']}.zip", {'id': j['id'], 'job': j, 'takes': [r]}, [x], [e], 24000)


def free(d):
    todo = []
    for w, (n, seed, P, T) in FREE.items():
        for k in range(n):
            t = T[k % len(T)]; p = P[k % len(P)]
            todo.append(({'id': f'{w}_{seed + k}', 'who': w, 'text': t, 'desc': p, 'seed': seed + k, 'steer': 'drama'}, None, f'{p} {t}', 260))
    perform(d, {}, todo)


def reread(d, ids, takes=2):
    import studio, soundfile as sf
    os.makedirs(d + '/tmp', exist_ok=True); refs, todo = {}, []
    for f in sorted(glob.glob(d + '/native/*.zip')) + [f'{d}/cast/{i}.zip' for i in ids]:
        meta, (x,), _ = studio.read(f); j = meta['job']; w = j['who']; c = VOICES[w]
        wav = f"{d}/tmp/{j['id']}.ref.wav"; sf.write(wav, x, meta['sr'], subtype='PCM_16'); refs[j['id']] = (wav, j['text'])
        say = c.get('again', c['say']); n = int((len(say) / 14 + 0.5) * 21.53)
        tone = c.get('reread') or c.get('tone', 'natural')
        P = [f"[{tone}, natural conversational pace] {say} [audio tokens: {n}]", f"Direction: {tone[0].upper() + tone[1:]}, relaxed and natural, at a conversational pace. Line: {say}",
             f"[{tone}] {say} [audio tokens: {n}]", f"Direction: {tone[0].upper() + tone[1:]}. Keep it grounded and unforced. Line: {say} [audio tokens: {int(n * 1.1)}]"]
        for k in range(takes):
            i = j['id'].rstrip('n') + 'abcd'[k]; p = P[k]
            todo.append(({'id': i, 'who': w, 'text': say, 'desc': j.get('desc'), 'seed': j.get('seed', 1) + k, 'steer': f"reread {j['id']}", 'from': j}, j['id'], p, int(n * 1.5)))
    perform(d, refs, todo)


TRAITS = {'narr': [('v_S_NARR', 1), ('v_S_STRY', 1)], 'full': [('v_FULL', 1), ('v_R_CHST', 1)], 'thin': [('v_FULL', -1)], 'warm': [('v_WARM', 1), ('Warm_vs._Cold', -1)],
          'rough': [('v_ROUG', 1)], 'smooth': [('v_SMTH', 1), ('v_ROUG', -1)], 'dom': [('Submissive_vs._Dominant', 1), ('v_STNC', 1)], 'auth': [('v_S_AUTH', 1)],
          'soft': [('Soft_vs._Harsh', -1)], 'harsh': [('Soft_vs._Harsh', 1)], 'low': [('v_REGS', -1), ('High-Pitched_vs._Low-Pitched', 1)],
          'high': [('v_REGS', 1), ('High-Pitched_vs._Low-Pitched', -1)], 'bright': [('v_BRGT', 1)], 'play': [('v_S_PLAY', 1)],
          'expr': [('Monotone_vs._Expressive', 1), ('v_RANG', 1)], 'flat': [('Monotone_vs._Expressive', -1), ('v_RANG', -1)],
          'hum': [('Serious_vs._Humorous', 1)], 'old': [('v_AGEV', 1), ('Age', 1)], 'young': [('v_AGEV', -1), ('Age', -1)], 'vuln': [('v_VULN', 1)],
          'calm': [('v_AROU', -1), ('v_TENS', -1)], 'fast': [('v_TEMP', 1)], 'nasal': [('v_R_NASL', 1)]}


def load(d):
    import studio
    C = {}
    for f in sorted(glob.glob(d + '/cast/*.zip')):
        meta, _, e = studio.read(f, audio=False); r = meta['takes'][0]
        if meta['job']['who'] in VOICES and not r.get('silent') and r['f0']:
            C[meta['id']] = dict(r, e=e[0], text=meta['job']['text'], who=meta['job']['who'], job=meta['job'], f=f)
    return C


def pick(d, forced, fixed=(), show=True):
    import ears
    C = load(d)
    acc = json.load(open(d + '/accents.json')) if os.path.exists(d + '/accents.json') else {}
    whos = [w for w in VOICES if any(r['who'] == w for r in C.values())]
    T = ears.describe([VOICES[w]['desc'] for w in whos]); T -= T.mean(0); T = dict(zip(whos, T))
    stats = {}
    for g in 'mfc':
        rs = [r for r in C.values() if VOICES[r['who']]['g'] == g] or list(C.values())
        stats[g] = ({h: (np.mean([r['attr'][h] for r in rs]), np.std([r['attr'][h] for r in rs]) + 0.05) for h in rs[0]['attr']}, np.mean([r['e'][192:] for r in rs], 0))
    for i, r in C.items():
        c = VOICES[r['who']]; a = r['attr']; g = c['g']; st, cm = stats[g]
        z = lambda t: np.mean([sg * (a[h] - st[h][0]) / st[h][1] for h, sg in TRAITS[t]])
        fem = (a['Gender'] + 0.8) / 2.2 * 0.5 + (5.2 - a['v_GEND']) / 4.2 * 0.5
        sex = 0.8 if g == 'c' else fem if g == 'f' else 1 - fem
        off = abs(12 * math.log2(r['f0'] / c['f0']))
        age = z('old') * (c['age'] - 42) / 25 if g in 'mf' else 0
        want = sum(v * max(-2, min(2, z(t))) for t, v in parse(c.get('want', '')).items())
        r['match'] = float((r['e'][192:] - cm) @ T[r['who']]) / 0.05
        odd = c.get('odd') or g == 'c'
        cps = len(r['text']) / max(1, r['dur'])
        r['acc'] = acc.get(i, {}).get(c.get('acc'), None) if c.get('acc') else None
        bonus = 0 if r['acc'] is None else (3.0 if c['acc'] in ('scotland', 'france', 'germany', 'italy') else 1.0) * r['acc']
        r['score'] = (0.8 * min(r['mos'], 4.5) - 3 * max(0, (3.0 if odd else 3.6) - r['mos']) - 15 * max(0, r['cer'] - 0.04) + 2.5 * min(1, sex)
                      - 0.35 * max(0, off - 1.5) + 0.4 * max(-2, min(2, age)) + 0.7 * want + 0.3 * max(-2.5, min(2.5, r['match'])) + bonus
                      - (0 if odd else 0.5 * max(0, a['v_S_CART'] - 3.5)) - (0 if odd else 0.6 * max(0, a['Arousal'] - 2.8)) + 0.3 * min(a['genuine'], 2) - (1 if cps < 8 or cps > 23 else 0) - max(0, r['gap'] - 1.5))
    whos += [w for w, i in forced.items() if w not in whos and i in C]   # a spare candidate may be borrowed for another part
    opts = {w: [i for i in C if C[i]['who'] == w] for w in whos}
    chosen = {w: i for w, i in dict(fixed).items() if i in C}
    lead = {'shrek', 'donkey', 'fiona', 'farquaad'}
    def total(w, r):
        pen = []
        for v, o in chosen.items():
            if v == w: continue
            sim = float(r['e'][:192] @ C[o]['e'][:192]); k = 1.5 if (w in lead or v in lead) else 0.7
            pen.append(k * 12 * max(0, sim - 0.5))
        return r['score'] - sum(sorted(pen)[-3:])
    for _ in range(3):
        for w in sorted(whos, key=lambda w: w not in forced):
            if w in dict(fixed): continue
            chosen[w] = forced.get(w) or max(opts[w], key=lambda i: total(w, C[i]))
    if show:
        for w in whos:
            for i in sorted(set(opts[w]) | {chosen[w]}):
                r = C[i]; a = r['attr']
                sim, o = max([(float(r['e'][:192] @ C[o]['e'][:192]), o) for v, o in chosen.items() if v != w] or [(0, '')])
                print(f"{'*' if chosen[w] == i else ' '} {i:12} f0 {r['f0']:3.0f}/{VOICES[w]['f0']:<3} sd{r['sd']:.1f} g{a['v_GEND']:.1f} age{a['v_AGEV']:.1f} rgh{a['v_ROUG']:.1f} "
                      f"ex{a['Monotone_vs._Expressive']:.1f} cart{a['v_S_CART']:.1f} mos{r['mos']:.1f} {r['dur']:4.1f}s acc{'-' if r['acc'] is None else format(r['acc'], '.2f')} "
                      f"s{r['score']:.1f}/{total(w, r):.1f} ~{o} {sim:.2f}" + (f" [{r['heard']}]" if r['cer'] > 0.05 else ''))
    return C, chosen


def write(refs_dir, C, chosen):
    import ears, studio, soundfile as sf
    from master import squeeze, tempo
    os.makedirs(refs_dir, exist_ok=True)
    p = refs_dir + '/refs.json'
    refs = json.load(open(p)) if os.path.exists(p) else {}
    book = json.load(open(CHOSEN)) if os.path.exists(CHOSEN) else {}
    cm = np.mean([C[i]['e'][192:] for i in chosen.values()], 0)
    for w, i in chosen.items():
        if refs.get(w, {}).get('id') == i: continue
        r = C[i]; meta, (x,), _ = studio.read(r['f']); sr = meta['sr']
        a, b, _ = ears.bounds(x, sr); x = squeeze(x[max(0, a - sr // 20):b + sr // 6], 0.6, sr)
        if sr != 24000:
            import soxr; x, sr = soxr.resample(x, sr, 24000).astype(np.float32), 24000
        if VOICES[w].get('hurry'): x = tempo(squeeze(x, 0.35, sr), VOICES[w]['hurry'])
        if 'A' not in r: r.update({k: v for k, v in ears.measure(x, sr, r['text'])[0].items() if k in ('A', 'D', 'V')})
        x = x / (np.abs(x).max() + 1e-6) * 0.8
        sf.write(f'{refs_dir}/{w}.flac', x, sr, subtype='PCM_16')
        refs[w] = dict(id=i, h=hashlib.sha1(x.tobytes()).hexdigest()[:8], text=r['text'], **{k: r[k] for k in ('A', 'D', 'V') if k in r}, f0=r['f0'], mos=r['mos'], voiced=r['voiced'], secs=round(len(x) / sr, 2), attr=r['attr'],
                       spk=[round(float(v), 4) for v in r['e'][:192]], cmean=[round(float(v), 4) for v in 0.5 * (cm + r['e'][192:])])
        book[w] = {'id': i, 'seed': r['job'].get('seed'), 'desc': r['job'].get('desc'), 'say': r['text'], **({'steer': r['job']['steer']} if 'steer' in r['job'] else {}), **({'from': r['job']['from']} if 'from' in r['job'] else {})}
    studio.put(p, json.dumps(refs).encode())
    json.dump(book, open(CHOSEN, 'w'), indent=1)
    print(len(refs), 'voices cast')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('d'); ap.add_argument('refs', nargs='?')
    ap.add_argument('--more', nargs='*', default=[]); ap.add_argument('--pick', nargs='*', default=[]); ap.add_argument('--only', nargs='*')
    ap.add_argument('--dry', action='store_true'); ap.add_argument('--add', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'audition':
        J = jobs({k: int(v) for k, v in (m.split('=') for m in a.more)})
        audition(a.d, [j for j in J if not a.only or j['who'] in a.only])
    elif a.cmd == 'free': free(a.d)
    elif a.cmd == 'reread': reread(a.d, a.only or [], int(a.refs or 2))
    elif a.cmd == 'again':
        B = json.load(open(CHOSEN))
        audition(a.d, [c.get('from') or {'id': c['id'], 'who': w, 'text': c['say'], 'desc': c['desc'], 'seed': c['seed']} for w, c in B.items() if 'drama' not in (c.get('steer', ''), (c.get('from') or {}).get('steer'))])
        if any('drama' in (c.get('steer', ''), (c.get('from') or {}).get('steer')) for c in B.values()): free(a.d)
        reread(a.d, [c['from']['id'] for c in B.values() if c.get('from') and not c['from'].get('lang')], 4)
        C, chosen = pick(a.d, {w: c['id'] for w, c in B.items() if os.path.exists(f"{a.d}/cast/{c['id']}.zip")})
        chosen = {w: i for w, i in chosen.items() if w in B}
        if a.refs: write(a.refs, C, chosen)
    else:
        fixed = {w: r['id'] for w, r in json.load(open(a.refs + '/refs.json')).items()} if a.add and os.path.exists(a.refs + '/refs.json') else {}
        C, chosen = pick(a.d, dict(p.split('=') for p in a.pick), fixed)
        chosen = {w: i for w, i in chosen.items() if w in USED}
        if not a.dry: write(a.refs, C, chosen)
