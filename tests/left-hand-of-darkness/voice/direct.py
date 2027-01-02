"""Turns the cast and the written direction into jobs for the recording studio (kit/setup.sh).

  python direct.py audition QUEUE
  python direct.py recast QUEUE                 repeats the auditions chosen for the released game (chosen.json; run setup.sh with HV_SINGLE=1)
  python direct.py choose QUEUE                 picks one audition per voice and writes QUEUE/refs
  python direct.py lines QUEUE lines.json PHASE [--only id,id] [--again]
"""
import collections, glob, json, math, os, re, sys, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
from cast import CAST, TAIL, design, voice_of
from moods import M, FROM, SAY, NAMES

EVENT = dict(laugh='[laughs]', chuckle='[chuckles]', sigh='[sighs]', gasp='[gasps]', scoff='[scoffs]')
MANNER = dict(soft='softly', loud='loudly', shout='shouting', whisper='whispering', slow='slowly', fast='quickly')
# Lines that carry the story's turning points get a second take whatever their feeling.
FEATURED = set('58912fe284 e2b8ca9c82 077aea7da0 6f558e2197 67a55c475c 07946588c3 36d285683b 1d84977aa3'.split())
seed = lambda s: zlib.crc32(s.encode()) % 1000000


def directions():
    out = {}
    for row in open(os.path.join(HERE, 'direction.txt')):
        row = row.split('//')[0].strip()
        if not row or row.startswith('#'): continue
        head, note = [p.strip() for p in row.split('|')]
        i, f, *mods = head.split()
        assert f[:-1] in M and f[-1] in '123', row
        for m in mods: assert m in EVENT or m in MANNER or re.fullmatch(r'\*\w+\*', m), row
        out[i] = (f[:-1], int(f[-1]), mods, note)
    return out


def say(t):
    for k in sorted(SAY, key=len, reverse=True):
        t = re.sub(r'(?<![\w-])' + re.escape(k) + (r'(?![\w-])' if k[-1].isalnum() else ''), SAY[k], t)
    return t


def heard_as(t):
    """The line as the recogniser should hear it, invented words fenced off."""
    mark = lambda m: f'~{m.group(0)}~' if m.group(1) in NAMES else m.group(0)
    return re.sub(r"([A-Za-z]+)(?:'s)?", mark, t)


def job(l, d, salt=''):
    emo, k, mods, note = d or (FROM[l['e']], 2, ['soft'] if l['e'] == 'hushed' else [], '')
    plain, strong, more, prof, db, st, pace, kind = M[emo]
    g = {1: .65, 2: 1, 3: 1.35}[k]
    prof = {a: w * g for a, w in prof.items()}; db *= g; st *= g; pace = 1 + (pace - 1) * g
    raw, whis, gap = 'r' in kind or (k == 3 and 'f' not in kind), 'whisper' in mods, 1.8 if 's' in kind else 1.3
    add = lambda **kw: [prof.__setitem__(a, prof.get(a, 0) + w) for a, w in kw.items()]
    if 'soft' in mods: add(aro=-.5, harsh=-.5, whis=.5); db -= 1.5
    if 'loud' in mods: add(aro=.8, attack=.5); db += 1.5; st += 2; raw = True
    if 'shout' in mods: add(aro=1.2, attack=.8, harsh=.4); db = 3.5; st += 5; raw = True
    if whis: add(whis=2, aro=-.5, harsh=-.5); db = -3.5; pace *= 1.1
    if 'slow' in mods: add(tempo=-.8); pace *= 1.15; gap = 1.8
    if 'fast' in mods: add(tempo=.8, aro=.3); pace *= .88
    if 'laugh' in mods: add(amuse=1, hum=.6); raw = True
    manner = ', '.join(MANNER[m] for m in mods if m in MANNER and m not in ('shout', 'whisper', 'loud'))
    # Asked outright to shout, the performer loses the voice. Heated lines are played with restraint,
    # one take of each is understated, and exclamation marks give way to full stops; loudness is added in mastering.
    hot = 'shout' in mods or 'loud' in mods
    lead = 'whispering' if whis else ''
    join = lambda *p: ', '.join(x for x in p if x)
    tag = lambda s, l=lead: '[' + join(l, s, manner) + ']'
    # Drama 3 reads direction in two registers; takes in each give the judge a real choice.
    cue = lambda s, l=lead: 'Direction: ' + join(l, s, manner) + '.\nLine:'
    event = ''.join(EVENT[m] + ' ' for m in mods if m in EVENT)

    text = say(l['x']); rich = text
    for m in mods:
        if m[0] == '*': rich = re.sub(rf'\b{m[1:-1]}\b', f'<emphasis>{m[1:-1]}</emphasis>', rich, count=1)
    if whis: rich = f'<whisper>{text}</whisper>'
    note = note or plain
    strain = hot or ('r' in kind and k > 1)
    both = join(note, strong if k == 3 else plain)
    heated = strain and (hot or k == 3)
    cool = text.replace('!', '.'); held = rich.replace('!', '.') if strain else rich
    harder = f'{cue(strong if k > 1 else both)} {event}{rich}'
    mild = f'{cue(plain + ", understated and natural, low in the voice")} {cool}' if not whis else f'{cue(plain)} {text}'
    safer = f'{tag(plain)} {cool if strain else text}'
    s = seed(l['id'] + salt)
    if strain and not whis:
        takes = [dict(text=f'{cue(note + ", with restraint" if heated else note)} {event}{held}', seed=s),
                 dict(text=f'{cue(note + ", understated and natural")} {event}{cool}', seed=s + 1, mild=mild, opt=dict(temperature=.95))]
    else:
        takes = [dict(text=f'{cue(note)} {event}{rich}', seed=s),
                 dict(text=f'{tag(both)} {event}{rich}', seed=s + 1, more=harder, mild=mild, opt=dict(temperature=.95))]
    takes += [dict(text=f'{cue(both)} {event}{cool if strain else rich}', seed=s + 2, more=f'{tag(strong)} {event}{held}', mild=mild, opt=dict(temperature=.9, top_p=.85)),
              dict(text=safer, seed=s + 3, more=harder, mild=mild, opt=dict(temperature=.85, top_p=.85)),
              dict(text=f'{cue(plain)} {cool if strain else text}', seed=s + 4, opt=dict(temperature=.8, top_p=.8)),
              dict(text=safer, seed=s + 5, opt=dict(temperature=.75, top_p=.8))]

    words = len(text.split())
    exp = (.4 + .074 * len(text) + .25 * len(re.findall(r'[.?!]', text[:-1]))) * pace + (1.2 if event else 0)
    least = 2 if k == 3 or hot or ('k' in kind and k == 2) or l['id'] in FEATURED else 1
    v = voice_of(l['w'])
    j = dict(id=l['id'], voice=v, who=l['w'], want=[heard_as(l['x'])], takes=takes, min=least, emo=emo, k=k,
             prof={a: round(w, 2) for a, w in prof.items()}, exp=round(exp, 2), cap=round(min(60, exp * 2.2 + 3.5), 1), words=words,
             db=round(max(-4, min(4, db)), 1), st=round(st, 1), raw=raw, whis=whis, live='f' not in kind, gap=gap, event=bool(event),
             desc=f"A person speaking in a {strong if k > 1 else plain} way{', shouting' if 'shout' in mods else ', ' + lead if lead else ''}{', ' + manner if manner else ''}. {note}.",
             grp=f"{v}{zlib.crc32(l['id'].encode()) % (8 if v in ('genly', 'estraven') else 1)}")
    if k > 1 and emo not in ('calm', 'think', 'cold', 'flat', 'solemn'): j['floor'] = 0.0
    if v in ('edondurath', 'tree', 'child', 'myth', 'hode', 'esvans'): j.update(mosmin=2.2, simmin=.3)
    if strain: j['strain'] = True
    return j


def put(path, o):
    json.dump(o, open(path + '.tmp', 'w'), separators=(',', ':')); os.replace(path + '.tmp', path)


def audition(q, only=None, start=0, n=None, phase='a0-cast'):
    J = [dict(id=f'{v}_{k}', kind='cast', who=v, text=c[5], desc=design(v, k), seed=seed(f'{v}{k}') % 100000)
         for k in range(start, start + (n or 8)) for v, c in CAST.items() if (v in only if only else k < c[3])]
    put(f'{q}/jobs/{phase}.json', J); print(len(J), 'auditions')


def recast(q):
    C = json.load(open(os.path.join(HERE, 'chosen.json')))
    put(f'{q}/jobs/a0-cast.json', [dict(id=f'{v}_0', kind='cast', who=v, text=c.get('text', CAST[v][5]), desc=c['desc'] + TAIL, seed=c['seed']) for v, c in C.items()])
    print(len(C), 'voices')


def choose(q, keep=(), pick=()):
    import numpy as np, soundfile as sf, ears, studio
    C = collections.defaultdict(list)
    for f in sorted(glob.glob(f'{q}/out/a*-cast*/*.zip')):
        meta, takes, e = studio.read(f); r = meta['takes'][0]
        if r.get('silent') or not r.get('f0'): continue
        C[meta['job']['who']].append((meta['id'], r, takes[0], e[0], meta['sr'], meta['job']['text']))
    names = [v for v in CAST if v in C]
    T = ears.describe([CAST[v][4] for v in names]); T = T - T.mean(0)
    mean = np.mean([c[3][192:] for v in names for c in C[v]], 0)
    path = f'{q}/refs/refs.json'; old = json.load(open(path)) if os.path.exists(path) else {}
    refs, chosen = {}, []
    for v, t in zip(names, T):
        reg, age, f0 = CAST[v][:3]
        def worth(c):
            i, r, _, e, _, text = c; a = r['attr']
            if v in keep and v in old: return 99 if i == old[v]['id'] else -99
            if i in pick: return 99
            off = abs(12 * math.log2(r['f0'] / f0))
            s = 2 * min(r['mos'], 4.5) - 10 * r['cer'] - .35 * max(0, off - 1.5)
            s += 6 * float((e[192:] - mean) @ t) + .5 * a['genuine'] + a['Authenticity'] + .5 * min(a['Monotone_vs._Expressive'], 2.6)
            s -= .7 * max(0, a['v_S_CART'] - 3.2) + max(0, a['Background_Noise'] - .8) + .5 * max(0, a['v_S_WHIS'] - 5.5)
            cps = len(text) / r['dur']; s -= max(0, 11 - cps) * .4 + max(0, cps - 18) * .4 + max(0, r['gap'] - 1.2)
            if reg in 'tc': s -= .4 * max(0, abs(a['Gender'] - .15) - .7)   # lean toward the middle
            if reg == 'm': s -= max(0, a['Gender'] + .3) * 2
            if reg == 'f': s -= max(0, .6 - a['Gender']) * 2
            for o in chosen: s -= 6 * max(0, float(e[:192] @ o) - .55)       # keep the cast apart
            return s
        i, r, x, e, sr, text = max(C[v], key=worth); chosen.append(e[:192])
        a, b, _ = ears.bounds(x, sr); x = x[max(0, a - sr // 20):b + sr // 8]
        x = x / (np.abs(x).max() + 1e-6) * .8
        sf.write(f'{q}/refs/{v}.flac', x, sr, format='FLAC')
        refs[v] = dict(id=i, text=text, f0=r['f0'], mos=r['mos'], voiced=r['voiced'], attr=r['attr'], spk=[round(float(z), 4) for z in e[:192]],
                       cmean=[round(float(z), 4) for z in .5 * e[192:] + .5 * mean])
        print(f"{v:11} {i:14} of {len(C[v])}  f0 {r['f0']:5.0f}/{f0}  mos {r['mos']:.2f}  g {r['attr']['Gender']:+.1f}  expr {r['attr']['Monotone_vs._Expressive']:.1f}  {r['dur']:.1f}s")
    put(path, refs)


def lines(q, src, phase, only=None, again=False):
    import ears
    D = directions(); L = json.load(open(src))
    missing = [l['x'] for l in L if l['id'] not in D]
    if missing: print(len(missing), 'lines without direction:', *missing[:5], sep='\n  ')
    J = [job(l, D.get(l['id'])) for l in L]
    T = ears.describe([j['desc'] for j in J]); T = T - T.mean(0)
    out = []
    for l, j, t in zip(L, J, T):
        if only and l['id'] not in only: continue
        if again: j = job(l, D.get(l['id']), salt=phase)
        j['tvec'] = [round(float(z), 3) for z in t]; out.append(j)
    put(f'{q}/jobs/{phase}.json', out); print(len(out), 'lines,', round(sum(j['exp'] for j in out) / 60, 1), 'min,', sum(j['min'] for j in out), 'takes at least')


if __name__ == '__main__':
    cmd, q, *a = sys.argv[1:]
    only = set(a[a.index('--only') + 1].split(',')) if '--only' in a else None
    if cmd == 'audition': audition(q, only, *((int(a[a.index('--from') + 1]), 3, a[a.index('--phase') + 1]) if only else ()))
    elif cmd == 'recast': recast(q)
    elif cmd == 'choose': choose(q, only or (), set(a[a.index('--pick') + 1].split(',')) if '--pick' in a else ())
    elif cmd == 'lines': lines(q, a[0], a[1], only, '--again' in a)
