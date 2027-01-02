"""Turns the directed script into recording jobs for the studio, and gathers the results.

  python jobs.py prepare                           unpack the cast and the script into WORK and QUEUE
  python jobs.py queue PHASE [chapter or id ...]   queue lines (all of them by default)
  python jobs.py gather                            fetch finished batches
  python jobs.py report                            how the recording is going, and the weakest takes
  python jobs.py retake PHASE [n]                  queue fresh takes for the n weakest lines

WORK holds script.json, refs/refs.json and the gathered takes; QUEUE is the studio queue.
"""
import collections, difflib, glob, json, math, os, re, shutil, subprocess, sys, tarfile, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from moods import MOODS
from auditions import CAST
from cast import RANGE, PACE, MANNER, BRISK, UNHURRIED, role, spoken_text

WORK = os.environ.get('WORK', '/tmp/cot-voice')
QUEUE = os.environ.get('QUEUE', f'{WORK}/q')
NAMES = re.compile(r"\b(Guyen|Vrie|Isa|Ailen|Scytodes|pallida|Paussid|Vitas|Scoles|Alpash|Avrana|Tevik|Terata|Brenjit|Fallarn|Mercian|Nessel|Lain|Karst|stomatopods?|protégé|Simiana|Hanuman|Mallori|Harlen|Osric|Medi|Holsten|Fabianism|Non Ultra Natura|Dulce et Decorum Est|Ex Machina|Kerns)\b")


def jid(line):
    return f"{line['ch']}_{line['i']:03d}"


def parse(line):
    how, key = line['how'], line['how'].startswith('* ')
    how = how.removeprefix('* ')
    who = re.search(r'@(\w+)\s*', how)
    sound = re.search(r'\s*\+(\w+)', how)
    how = re.sub(r'@\w+\s*|\s*\+\w+', '', how).strip()
    return dict(how=how, key=key, voice=who.group(1) if who else None, sound=sound.group(1) if sound else None)


def voice_of(line):
    d = parse(line)
    return role({**line, 'who': d['voice']} if d['voice'] else line)


def base(v):
    return re.sub(r'(Old|Crone)$', '', v)

# The performer takes these words literally and screams past recognition.
TAME = [(r'screaming', 'crying out'), (r'scream|shriek', 'cry'), (r'hysterical', 'desperate'), (r'shouting a battle cry', 'raising the voice')]


SLOW = re.compile(r'slow|hush|whisper|quiet|soft|linger|solemn|reveren|measured|deliberat|fast|quick|rapid|brisk|swift|urgent|hurried|breathless|pace')


def note(how, v, mood=None):
    for a, b in TAME:
        how = re.sub(a, b, how)
    if v in BRISK and mood and mood not in UNHURRIED and not SLOW.search(how):
        how = f'{how}, {BRISK[v]}'
    n = MANNER.get(v)
    return f'{how}, {n}' if n and n.split()[-1] not in how else how


def perform(how, text, v, sound=None, form='note', mood=None):
    how, said = note(how, v, mood), (f'[{sound}] ' if sound else '') + text
    return f'Direction: {how}. Line: {said}' if form == 'note' else f'[{how}] {said}'


def job(line, refs=None, round_=0, extra_takes=None):
    d, m = parse(line), MOODS[line['mood']]
    v, fx = voice_of(line)
    text = spoken_text(line)
    plain = re.sub(r'\[[^\]]*\]\s*', '', text)
    words = len(plain.split())
    k = RANGE.get(base(v), 1.0)
    if v == 'Vitas' and line['mood'] == 'afraid':
        k = 1.3
    hushed = 'whisper' in d['how']
    hot = (m['hot'] and v != 'Narrator') or hushed or bool(re.search(r'scream|shriek|shout|sobbing|hysteric|battle cry|calling out|yell', d['how']))
    exp = 0.35 + len(plain) / (14 * m['pace'] * PACE.get(v, 1.0)) + 0.25 * len(re.findall(r'[.!?:;] ', plain)) + (0.6 if '[pause]' in text else 0)
    seed = zlib.crc32(f'{jid(line)}:{round_}'.encode()) % 1000000
    say = lambda how, text, v, sound=None, form='note': perform(how, text, v, sound, form, line['mood'])
    bare = text.replace('[pause] ', '')
    milder = say(m['mild'] or m['plain'], bare, v)
    cool = dict(temp=0.85, top_p=0.85)
    fuller = f"{d['how']}, {m['plain']}" if m['plain'] not in d['how'] else d['how']
    held = f"{d['how']}, with restraint"
    other = held if m['aro'] >= 0.2 else fuller
    # Intense lines easily tip into shouting, so their second take is a held-back one.
    second = dict(text=say(held, text, v, d['sound']), seed=seed + 1, **cool) if m['aro'] >= 0.14 else dict(text=say(d['how'], text, v, d['sound'], 'tag'), seed=seed + 1, temp=0.9)
    if m['aro'] >= 0.14:
        other = f"{d['how']}, {m['mild']}" if m['mild'] else held
    takes = [dict(text=say(d['how'], text, v, d['sound']), seed=seed, **cool),
             second,
             dict(text=say(other, text, v), milder=milder, seed=seed + 2, **cool),
             dict(text=say(m['plain'], bare, v), milder=milder, seed=seed + 3, **cool),
             dict(text=say(d['how'], bare, v, form='tag'), milder=milder, seed=seed + 4, temp=0.8, top_p=0.8),
             dict(text=milder, seed=seed + 5, temp=0.8, top_p=0.8),
             dict(text=say(m['mild'] or m['plain'], bare, v, form='tag'), seed=seed + 6, temp=0.8, top_p=0.8)]
    if hushed:  # a true whisper loses the speaker, so these are played low and close
        feel = re.sub(r',?\s*whisper( of)?\s*', ' ', d['how']).strip(' ,') or 'quiet'
        soft = [f'{feel}, in a low hushed voice', f'{feel}, speaking very quietly', f'{feel}, breathy and hushed', f'{feel}, under the breath',
                f"{m['mild'] or m['plain']}, quietly", f'{feel}, soft and close', 'quiet and hushed']
        takes = [dict(text=perform(s, bare, v, form='tag' if i in (2, 5) else 'note'), seed=seed + 10 + i, **cool) for i, s in enumerate(soft)]
    names = sum(len(n) for n in NAMES.findall(line['text']))
    j = dict(id=jid(line), voice=v, mood=line['mood'], want=list(dict.fromkeys([line['text'], plain])), exp=round(exp, 2), words=words, takes=extra_takes or takes,
             feel=dict(aro=round(m['aro'] * k, 3), val=round(m['val'] * k, 3), emo=m['emo'], avoid=m['avoid'], live=line['mood'] not in ('flat', 'synthetic')))
    j['min'] = 3 if d['key'] else 2
    if hot and not hushed:
        j['hot'] = True
    if hushed:
        j['feel']['hush'] = True; j['feel']['aro'] = min(j['feel']['aro'], 0.0)
    if d['sound']:
        j['extra'] = 1.5
    if names:
        j['need'] = round(max(0.5, (0.55 if words <= 2 else 0.75 if words <= 4 else 0.88) - 0.6 * names / len(plain)), 2)
        j['lost'] = max(11, names + 4)
    if d['key']:
        j['key'] = True
    j['floor'] = 0.0 if d['key'] else -0.3
    return j


def prepare():
    """Lays out the script and the reference voices."""
    cast = json.load(open(f'{HERE}/cast.json'))
    refs = {v: {k: c[k] for k in ('text', 'f0', 'aro', 'val', 'sec', 'vp')} for v, c in cast.items()}
    for d in (f'{WORK}/refs', f'{QUEUE}/refs', f'{QUEUE}/batch', f'{QUEUE}/done'):
        os.makedirs(d, exist_ok=True)
    with open(f'{WORK}/script.json', 'w') as f:
        subprocess.run(['node', f'{HERE}/script.mjs'], stdout=f, check=True)
    for v in refs:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{HERE}/refs/{v}.ogg', '-ar', '24000', '-ac', '1', f'{QUEUE}/refs/{v}.wav'], check=True)
    for d in (WORK, QUEUE):
        json.dump(refs, open(f'{d}/refs/refs.json', 'w'))


def load():
    return json.load(open(f'{WORK}/script.json')), json.load(open(f'{WORK}/refs/refs.json'))


def write(phase, jobs, size=60, **opts):
    """Splits jobs into batches that keep each voice together."""
    os.makedirs(f'{QUEUE}/batch', exist_ok=True)
    order = {}
    for i, j in enumerate(jobs):
        order.setdefault(j['voice'], i)
    jobs = sorted(jobs, key=lambda j: order[j['voice']])
    cost = lambda j: len(j['takes']) if opts.get('all') else j.get('min', 1)
    total = sum(map(cost, jobs)); n = max(1, round(total / size)); parts = [[] for _ in range(n)]; at = 0
    for j in jobs:
        parts[min(n - 1, int(at * n / total))].append(j); at += cost(j)
    for i, p in enumerate(parts):
        f = f'{QUEUE}/batch/{phase}_{i:03d}.json'
        json.dump({'lines': p, **opts}, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
    print(f"{phase}: {len(jobs)} lines, {total} takes in {n} batches, {sum(j['exp'] * cost(j) for j in jobs) / 60:.1f} min")


def gather():
    """Unpacks finished batches into WORK/takes."""
    os.makedirs(f'{WORK}/takes', exist_ok=True); os.makedirs(f'{WORK}/batch', exist_ok=True)
    for f in sorted(os.listdir(f'{QUEUE}/done')):
        name = f[:-4]
        if f.endswith('.tar') and not os.path.exists(f'{WORK}/takes/{name}/log.jsonl'):
            shutil.copyfile(f'{QUEUE}/batch/{name}.json', f'{WORK}/batch/{name}.json')
            with tarfile.open(f'{QUEUE}/done/{f}') as t:
                t.extractall(f'{WORK}/takes')


def recorded():
    """Every take of every line: {id: [(take, path, job)]}."""
    out = collections.defaultdict(list)
    for f in sorted(glob.glob(f'{WORK}/takes/*/log.jsonl')):
        d = os.path.dirname(f); name = os.path.basename(d)
        J = {j['id']: j for j in json.load(open(f'{WORK}/batch/{name}.json'))['lines']}
        for row in list(open(f))[1:]:
            o = json.loads(row)
            for t in o['takes']:
                p = f"{d}/{o['id']}.{t['i']}.flac"
                out[o['id']].append((t, p if os.path.exists(p) else None, J[o['id']]))
    return out


FILLER = {'a', 'ah', 'oh', 'uh', 'um', 'ugh', 'hm', 'hmm', 'mm', 'ha', 'er'}


def dropped(wants, heard):
    """How many whole words a take leaves out."""
    if re.search(r'\d', heard):
        return 0
    tok = lambda s: re.findall(r"[a-z]+", s.lower().replace("'", '').replace('’', ''))
    h, least = tok(heard), 99
    for w in wants:
        W = tok(w); n = 0
        for op, a, b, c, d in difflib.SequenceMatcher(None, W, h, autojunk=False).get_opcodes():
            if op == 'delete':
                n += sum(x not in FILLER for x in W[a:b])
        least = min(least, n)
    return least


def strain(t, r, v):
    """Semitones by which a take has climbed or fallen out of its speaker's range."""
    if not t['f0'] or t['speech'] < 1.5:
        return 0.0
    d = 12 * math.log2(t['f0'] / r['f0'])
    if d > 0 and CAST[base(v)][0] == 'm':  # a man's raised voice that passes into another register
        return max(0.0, min(d - 10, 12 * math.log2(t['f0'] / 220)))
    return max(0.0, abs(d) - 12)


def results(script=None, refs=None):
    """The best recording of each line, judged afresh: {id: (take, path, job)}."""
    if script is None:
        script, refs = load()
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'studio'))
    from judge import score
    R, best = recorded(), {}
    picks = json.load(open(f'{WORK}/picks.json')) if os.path.exists(f'{WORK}/picks.json') else {}
    for l in script:
        i = jid(l); T = R.get(i, [])
        if not T:
            continue
        j = job(l, refs); own = note(parse(l)['how'], j['voice']).split(',')[0].replace('whisper', '').strip()
        for t, p, old in T:
            if not p or old['voice'] != j['voice'] or old['want'] != j['want'] or old.get('skip'):
                continue
            t = dict(t, n=len(T)); t['score'], t['ok'], t['why'] = score(t, j, refs[j['voice']])
            if j['voice'] in BRISK and t['speech'] > 1.5:  # between equal readings the livelier one carries better
                t['score'] -= max(0, t['speech'] / j['exp'] - 1.0) * 1.5
            gone = dropped(j['want'], t['heard']) if t['acc'] < 1 else 0
            if gone:
                t['score'] -= 1.5 * gone; t['gone'] = gone
                if gone > 1 or t['lost'] >= 5:
                    t['ok'] = False; t['why'] = ','.join(filter(None, [t['why'], 'dropped']))
            t['strain'] = strain(t, refs[j['voice']], j['voice']); t['score'] -= 0.5 * t['strain']
            if own not in t['text']:
                t['score'] -= 0.25  # the line's own direction is preferred to a stock one
            if picks.get(i) == os.path.relpath(p, WORK):
                t['ok'], t['score'] = True, 99
            if i not in best or (t['ok'], t['score']) > (best[i][0]['ok'], best[i][0]['score']):
                best[i] = (t, p, j)
    return best


def weakness(t, j):
    return (0 if t['ok'] else 10) + t.get('gone', 0) + 0.4 * t.get('strain', 0) - t['feel'] * (1.5 if j.get('key') else 1) + max(0, 0.95 - t['acc']) * 8 + max(0, 3.6 - t['mos']) * (0.3 if j.get('hot') else 1) + max(0, 0.5 - t['sim']) * (1 if j.get('hot') else 3)


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'prepare':
        sys.exit(prepare())
    script, refs = load()
    if cmd == 'queue':
        only = set(args[1:])
        write(args[0], [job(l, refs) for l in script if not only or l['ch'] in only or jid(l) in only])
    elif cmd == 'gather':
        gather()
    elif cmd == 'report':
        R = results(script, refs)
        T = [t for t, _, _ in R.values()]
        if not T:
            sys.exit('nothing recorded')
        avg = lambda k, ts=T: sum(t[k] for t in ts) / len(ts)
        print(f"{len(T)}/{len(script)} lines, {sum(t['speech'] for t in T) / 60:.1f} min, ok {avg('ok'):.1%}, acc {avg('acc'):.3f}, sim {avg('sim'):.2f}, mos {avg('mos'):.2f}, feel {avg('feel'):.2f}, takes {avg('n'):.2f}")
        print(collections.Counter(w for t in T for w in t['why'].split(',') if w))
        for field in ('voice', 'mood'):
            G = collections.defaultdict(list)
            for t, _, j in R.values():
                r = refs[j['voice']]
                G[j[field]].append(dict(t, da=t['aro'] - r['aro'], dv=t['val'] - r['val']))
            for g, ts in sorted(G.items(), key=lambda x: avg('da', x[1])):
                print(f"  {g:11s} {len(ts):4d} ok {avg('ok', ts):.2f} acc {avg('acc', ts):.2f} sim {avg('sim', ts):.2f} mos {avg('mos', ts):.2f} aro {avg('da', ts):+.2f} val {avg('dv', ts):+.2f} feel {avg('feel', ts):+.2f} f0 {avg('f0', ts):.0f}")
        for t, _, j in sorted(R.values(), key=lambda x: -weakness(x[0], x[2]))[:int(args[0]) if args else 30]:
            print(f"{j['id']} {j['voice']} [{t['why'] or 'ok'}] acc {t['acc']} sim {t['sim']} mos {t['mos']} feel {t['feel']} {t['speech']}/{j['exp']}s x{t['n']} | {t['text']} || {t['heard']}")
    elif cmd == 'retake':
        R = results(script, refs)
        L = {jid(l): l for l in script}
        worst = sorted(R.values(), key=lambda x: -weakness(x[0], x[2]))[:int(args[1]) if len(args) > 1 else 60]
        again = []
        for t, _, j in worst:
            n = job(L[j['id']], refs, round_=t['n']); n['min'] = 4
            if t.get('strain', 0) > 1:  # ask for the same feeling in a lower, steadier voice
                d, m, v = parse(L[j['id']]), MOODS[L[j['id']]['mood']], j['voice']
                text = spoken_text(L[j['id']]).replace('[pause] ', '').replace('!', '.')
                hows = [f"{d['how']}, in a low steady voice", f"{m['mild'] or m['plain']}, low and controlled", f"{d['how']}, with restraint, low voice", f"{m['mild'] or m['plain']}, grounded"]
                n['takes'] = [dict(text=perform(h, text, v, form='tag' if i == 2 else 'note'), seed=n['takes'][i]['seed'] + 50, temp=0.8, top_p=0.8) for i, h in enumerate(hows)]
            elif not t['ok']:
                n['takes'] = n['takes'][3:] + n['takes'][:3]
            again.append(n)
        write(args[0], again)
