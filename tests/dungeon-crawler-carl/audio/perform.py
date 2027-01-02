# Turns the directed script into jobs for studio.py.
#
#   node script.mjs > WORK/script.json
#   python perform.py WORK QUEUE PHASE [--only 01,02,common] [--pick key,key] [--limit N] [--again]
#
# direction.txt gives every line a mood from moods.py. notes.txt adds a bespoke brief
# for particular lines: "<key> <brief>[ / <brief for the second half>]", or a whole
# tagged script when the note contains brackets.
import argparse, hashlib, json, os, re, sys, zlib
from cast import CAST, actor
from moods import MOODS, FLAVOR, brief
from spoken import spoken, words, bare

HERE = os.path.dirname(os.path.abspath(__file__))
CPS = 13.5   # characters per second of an ordinary read

def fnv(s):
    """Matches lineKey() in js/cues.js."""
    h = 0x811c9dc5; b = s.encode('utf-16-le')
    for i in range(0, len(b), 2): h = ((h ^ (b[i] | (b[i + 1] << 8))) * 0x01000193) & 0xffffffff
    return format(h, 'x')

def rows(name):
    p = os.path.join(HERE, name)
    if not os.path.exists(p): return
    for l in open(p, encoding='utf-8'):
        l = l.split('  #')[0].strip()
        if l and not l.startswith('#'): yield l.split(None, 1)

def directions():
    D = {}
    for key, rest in rows('direction.txt'):
        d, _, split = rest.partition(' | ')
        d, _, who = d.strip().partition('@')
        D[key] = (d.split('/'), split.strip(), who.strip())
    return D

def notes(): return {k: v.strip() for k, v in rows('notes.txt')}

def end(t): return t[:-3] + '.' if t.endswith('...') else t if re.search(r'[.!?]"?$', t) else t + '.'

def plan(work):
    """Every clip to record: [{key, pack, who, parts: [(text, mood)], ...}]"""
    script = json.load(open(f'{work}/script.json'))
    extra = json.load(open(os.path.join(HERE, 'lines.json')))
    D, N, out, seen, prev = directions(), notes(), [], set(), None
    for l in script:
        run = (l['ch'], l['b'], l['w']) if l['who'] == 'ach' and l['ch'] else None
        follow, prev = run is not None and run == prev, run
        key = fnv(l['who'] + '|' + l['text'])
        pack = 'common' if l['ch'] == 0 else f"{l['ch']:02d}"
        if (pack, key) in seen: continue
        seen.add((pack, key))
        who, w = actor(l['who']), l['w']
        if w == 'a': moods, split, alt = [extra['choices'].get(l['text'], 'talk')], '', ''
        elif w == 'f': moods, split, alt = [extra['feats'].get(l['id'], 'glee')], '', ''
        elif w == 'b': moods, split, alt = ['ominous' if l['title'] == 'The Hoarder' else 'glee'], '', ''
        else:
            if key not in D: print('undirected:', l['who'], l['text'], file=sys.stderr)
            moods, split, alt = D.get(key, ([CAST[who]['mood']], '', ''))
        if alt: who = alt
        text = l['text']
        if len(moods) > 1 and split in text:
            i = text.index(split); parts = [(text[:i].strip(), moods[0]), (text[i:].strip(), moods[1])]
        else: parts = [(text, moods[0])]
        title = l.get('title')
        c = {'key': key, 'pack': pack, 'who': who, 'src': l['who'], 'w': w, 'parts': parts, 'text': text, 'call': l['who'] == 'ach' and not follow}
        if l['who'] == 'ach':
            # the shared "New achievement!" call is joined on when packing
            parts[0] = (end(title) + ' ' + parts[0][0], parts[0][1]); c['title'] = end(title)
        elif l['who'] == 'boss': parts.insert(0, (f"{title.rstrip('.!')}! {l['rank'].rstrip('.!')}!", 'hype'))
        elif title and alt != 'carl': parts[0] = (end(title) + ' ' + parts[0][0], parts[0][1]); c['title'] = end(title)
        if key in N: c['note'] = N[key]
        out.append(c)
    for who, groups in extra['barks'].items():
        for g, lines in groups.items():
            for i, (mood, text) in enumerate(lines):
                c = {'key': f'{g}.{i}', 'pack': 'common', 'who': who, 'src': who, 'w': 'k', 'group': g, 'parts': [(text, mood)], 'text': text}
                if c['key'] in N: c['note'] = N[c['key']]
                out.append(c)
    for c in out:
        for _, m in c['parts']: assert m in MOODS, m
        assert c['who'] in CAST, c['who']
    return out

def take_id(c):
    return hashlib.sha1(json.dumps([c['who'], c['parts'], c.get('note', '')]).encode()).hexdigest()[:16]

# ---------------------------------------------------------------- direction -> prompt
POINT = ('pause', 'sighs', 'laughs', 'giggles', 'gasps', 'clears throat', 'hesitates', 'chuckles', 'scoffs', 'groans')
LONG = 230   # characters; longer passages are performed in pieces

def closed(t): return bool(re.search(r'[.!?]["\']?(</\w+>)?$', t))

def tidy(t, lang, lead=True, last=True):
    t = re.sub(r'^\.\.\.\s*', '', t).strip()
    if not lead: t = t[:1].lower() + t[1:]
    if lang == 'en' and lead:
        t = re.sub(r'^((?:<\w+>)?)([a-z])', lambda m: m.group(1) + m.group(2).upper(), t)
    if last and not closed(t): t = t.rstrip(',:; ') + '.'
    return t

def feel_of(mood, who=''):
    m = MOODS[mood]
    f = {'a': m['a'], 'v': m['v'], 'emo': m['emo'], 'avoid': m['avoid']}
    if m['live']: f['live'] = 1
    if mood == 'hush' and who != 'n': f['hush'] = 1
    return f

def blend(parts):
    main = max(parts, key=lambda p: len(p[0]))[1]; f = feel_of(main)
    if len(parts) > 1:
        tot = sum(len(t) for t, _ in parts)
        for k in 'av': f[k] = round(sum(MOODS[q][k] * len(t) for t, q in parts) / tot, 2)
        f['avoid'] = []
    return f

def contrast(a, b): return abs(MOODS[a]['a'] - MOODS[b]['a']) + abs(MOODS[a]['v'] - MOODS[b]['v'])

def hot(mood, who): return MOODS[mood]['a'] >= 0.7 or mood in ('hush', 'despair', 'creep', 'giddy', 'pain', 'melodrama') or CAST[who]['fx'] in ('goblin', 'giant', 'fairy')

def secs(t, mood): return len(bare(t)) / (CPS * MOODS[mood]['rate']) + 0.4

def expect(c):
    lang = CAST[c['who']]['lang']
    return round(sum(len(spoken(t, lang)) / (CPS * MOODS[m]['rate']) for t, m in c['parts']) + 0.4, 2)

def pieces(t):
    """Cuts a long passage at sentence ends into balanced pieces."""
    if len(t) <= LONG: return [t]
    s = re.split(r'(?<=[.!?]) (?=[A-Z<"\'])', t)
    n = -(-len(t) // LONG); goal = len(t) / n; out = ['']
    for x in s:
        if out[-1] and len(out[-1]) + len(x) / 2 > goal and len(out) < n: out.append(x)
        else: out[-1] = (out[-1] + ' ' + x).strip()
    return out

def script_parts(note):
    """Splits a hand-tagged script wherever a new direction starts. -> [(brief, text)]"""
    out, lead = [], ''
    for tag, body in re.findall(r'\[([^\]]+)\]\s*([^\[]*)', note):
        body = body.strip()
        if tag in POINT:
            if out and (out[-1][1] or not lead): out[-1][1] = (out[-1][1] + f' [{tag}] ' + body).strip()
            else: lead += f'[{tag}] ' + (body + ' ' if body else '')
            if lead and body: out.append(['', lead.strip()]); lead = ''
        else: out.append([tag, (lead + body).strip()]); lead = ''
    if lead: out.append(['', lead.strip()])
    return out

def shape(c, i, fancy=True, whole=True):
    """(brief, spoken text) for one part of a clip."""
    text, mood = c['parts'][i]; who = c['who']; m = MOODS[mood]; lang = CAST[who]['lang']
    note = c.get('note', '')
    own = [n.strip() for n in note.split(' / ')] if note and '[' not in note else []
    how = (own[i] if i < len(own) and own[i] else brief(who, mood, zlib.crc32(text.encode()))) if fancy else m['alt']
    if fancy and not own:
        if mood == 'angry' and '!' not in text: how = 'angry, seething, voice hard'
        if mood == 'pain' and '!' in text: how = 'yelping in sudden pain'
        if c['src'] == 'chat' and mood == 'shout': how = 'yelling loudly, over-enunciating every word'
        if c['src'] == 'cchat' and mood == 'hush': how = 'low, conspiratorial, close to the microphone'
    if fancy and not own and CAST[who]['style'] and who not in ('n', 'sys', 'donut', 'herald') and mood not in FLAVOR.get(who, {}) and mood in ('talk', 'explain', 'curious'):
        how = f"{CAST[who]['style']}, {how}"
    t = tidy(spoken(text, lang, stress=fancy), lang, whole or i == 0 or closed(c['parts'][i - 1][0]) or not text[:1].islower(), whole or i == len(c['parts']) - 1)
    if fancy and lang == 'en':
        n = len(words(t))
        # a held beat before the punchline; the [pause] tag itself tends to stall the model
        if m['beat'] and '...' not in t and len(c['parts']) == 1:
            s = re.split(r'(?<=[.!?]) ', t)
            if len(s) > 1 and len(s[-1]) < 40 and s[-2].endswith('.') and not (c.get('title') and len(s) == 2): t = ' '.join(s[:-1])[:-1] + '... ' + s[-1]
        if mood in ('hype', 'shout') and t.endswith('.') and not t.endswith('..'): t = t[:-1] + '!'
        if m['pre'] and who != 'n' and n > 2 and not own and i == 0: t = f"[{m['pre']}] {t}"
    return how, t

def say(how, t):
    # a sound comes before the direction, as in "[sighs] [resigned] Fine."
    m = re.match(r'^\[(%s)\] (.*)' % '|'.join(POINT), t)
    return (f'[{m[1]}] ' if m else '') + (f'[{how}] ' if how else '') + (m[2] if m else t)

def segments(c):
    """The pieces a clip is performed in: [{say, plain, text, mood, feel, gap}].
    The model follows the direction that opens a request far better than one in the middle,
    so a real change of feeling gets a request of its own."""
    who = c['who']; parts = c['parts']; note = c.get('note', '')
    main = max(parts, key=lambda p: len(p[0]))[1]
    segs = []
    def add(how, alt, t, plain, mood, feel=None, gap=0.3, raw=''):
        A, B = pieces(t), pieces(plain)
        if len(A) != len(B): B = [re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?\w+>', '', x)).strip() for x in A]
        for k, (x, y) in enumerate(zip(A, B)):
            segs.append({'say': say(how, x), 'plain': say(alt, y), 'text': bare(y), 'mood': mood, 'feel': feel or feel_of(mood, who), 'gap': gap if k == 0 else 0.22, 'raw': raw if len(A) == 1 else ''})
    if '[' in note:
        sp = script_parts(note)
        for k, (how, t) in enumerate(sp):
            mood = parts[min(k, len(parts) - 1)][1] if len(parts) > 1 else main
            plain = re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?\w+>', '', t)).strip()
            f = feel_of(mood, who)
            if len(sp) > 1: f = {**f, 'avoid': [], 'emo': []}
            add(how, how or MOODS[mood]['alt'], t, plain, mood, f, 0.25)
        return segs
    apart = len(parts) > 1 and all(closed(t) for t, _ in parts[:-1]) and (contrast(parts[0][1], parts[1][1]) >= 0.6 or ' / ' in note or c['src'] == 'boss')
    # a word or two on its own rarely comes out well
    if apart and c['src'] != 'boss' and min(len(t) for t, _ in parts) < (4 if ' / ' in note else 12): apart = False
    if apart:
        for i, (_, mood) in enumerate(parts):
            (h, t), (h2, t2) = shape(c, i), shape(c, i, False)
            add(h, h2, t, t2, mood, gap=0.18 if MOODS[mood]['a'] >= 0.7 else 0.32, raw=parts[i][0])
        return segs
    i = [m for _, m in parts].index(main)
    rich = [shape(c, k, True, len(parts) == 1) for k in range(len(parts))]
    if len(parts) > 1 and parts[1][1] == 'hush' and i == 0 and who != 'n':
        rich[1] = (rich[1][0], f'<whisper>{rich[1][1]}</whisper>')
    plain = [shape(c, k, False, len(parts) == 1) for k in range(len(parts))]
    add(rich[i][0], plain[i][0], ' '.join(t for _, t in rich), ' '.join(t for _, t in plain), main, blend(parts) if len(parts) > 1 else None)
    return segs

STRONG = ('sad', 'defiant', 'despair', 'sarc', 'menace', 'deadpan')
def strong(c): return any(MOODS[m]['a'] >= 0.8 or m in STRONG for _, m in c['parts'])

def job(c, best=1, salt=0):
    who = c['who']; lang = CAST[who]['lang']; tid = take_id(c)
    seed = (zlib.crc32(tid.encode()) + salt * 104729) % 1000000
    segs = segments(c)
    out = []
    for k, s in enumerate(segs):
        sd = seed + k * 17; hint = f' [language: {lang}]' if lang != 'en' else ''
        g = {'want': [s['text']], 'exp': round(secs(s['text'], s['mood']), 2), 'words': len(words(s['text'])), 'feel': s['feel'], 'gap': s['gap'], 'mood': s['mood'],
             'takes': [{'text': s['say'] + hint, 'seed': sd}, {'text': s['say'].replace('[pause] ', '') + hint, 'seed': sd + 1, 'opt': {'temperature': 0.9}},
                       {'text': s['plain'] + hint, 'seed': sd + 2, 'opt': {'temperature': 0.85, 'top_p': 0.85}},
                       {'text': s['plain'] + hint, 'seed': sd + 5, 'opt': {'temperature': 0.75, 'top_p': 0.8}}]}
        if s['raw'] and s['raw'] != s['text']: g['want'].append(s['raw'])
        if 'Buh, buh' in s['text']: g['tol'] = 0.45
        if hot(s['mood'], who): g['hot'] = 1
        if re.search(r'whisper', s['say'].split(']')[0]):   # the judges distrust real whispers
            g.update(hot=1, simmin=0.1, mosmin=1.2); g['feel'] = {**g['feel'], 'hush': 1}
        if lang != 'en': g['noasr'] = 1
        if best > 1 and strong(c) and c['w'] != 'k' and g['exp'] > 1.6: g['min'] = best
        elif (abs(s['feel']['a']) >= 0.6 or abs(s['feel']['v']) >= 0.8) and g['exp'] > 2: g['floor'] = -0.6
        out.append(g)
    j = {'id': tid, 'voice': who, 'key': c['key'], 'pack': c['pack'], 'mood': '/'.join(q for _, q in c['parts'])}
    if len(out) == 1:
        g = out[0]; g.pop('gap'); g.pop('mood')
        raw = ' '.join(t for t, _ in c['parts'])
        if raw not in g['want']: g['want'].append(raw)
        return {**j, **g}
    return {**j, 'exp': round(sum(g['exp'] for g in out), 2), 'segs': out}

def assign(jobs, size=240):
    """Cuts the work into runs of one voice, a few minutes of speech each, earliest chapters first."""
    jobs = sorted(jobs, key=lambda j: (j['voice'], j['pack']))
    n, acc, who = 0, 0, None
    for j in jobs:
        if j['voice'] != who or acc > size: n, acc, who = n + 1, 0, j['voice']
        j['run'] = f"{who}-{n:03d}"; acc += j['exp']
    first = {}
    for j in jobs: first.setdefault(j['run'], j['pack'])
    return sorted(jobs, key=lambda j: (first[j['run']], j['run'], j['pack']))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('work'); ap.add_argument('queue'); ap.add_argument('phase')
    ap.add_argument('--only'); ap.add_argument('--pick'); ap.add_argument('--who');
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--best', type=int, default=1); ap.add_argument('--again', type=int, default=0)
    ap.add_argument('--dry', action='store_true'); ap.add_argument('--run', type=int, default=240, help='seconds of speech per run')
    a = ap.parse_args()
    clips = plan(a.work)
    if a.only: clips = [c for c in clips if c['pack'] in a.only.split(',')]
    if a.pick: clips = [c for c in clips if c['key'] in a.pick.split(',') or take_id(c) in a.pick.split(',')]
    if a.who: clips = [c for c in clips if c['who'] in a.who.split(',')]
    queued = set()
    if not a.again and os.path.isdir(f'{a.queue}/jobs'):
        for f in os.listdir(f'{a.queue}/jobs'):
            if f.endswith('.json'): queued |= {j['id'] for j in json.load(open(f'{a.queue}/jobs/{f}'))}
    jobs, seen = [], set()
    for c in clips:
        tid = take_id(c)
        if tid in seen or tid in queued: continue
        seen.add(tid); j = job(c, a.best, a.again)
        if a.again: j['id'] = f'{tid}-{a.again}'
        if c['key'] == 'ach.0': j['min'] = 3
        jobs.append(j)
    if a.limit: jobs = jobs[:a.limit]
    if jobs and not a.dry:
        cast = json.load(open(f'{a.queue}/refs/refs.json')); lost = {j['voice'] for j in jobs} - set(cast)
        if lost: raise SystemExit(f'not cast yet: {sorted(lost)}')
    if a.dry:
        for j in jobs: print(j['pack'], j['key'], j['voice'], '|', ' || '.join(g['takes'][0]['text'] for g in j.get('segs', [j])))
    elif jobs:
        os.makedirs(f'{a.queue}/jobs', exist_ok=True)
        tmp = f'{a.queue}/jobs/.{a.phase}'; json.dump(assign(jobs, a.run), open(tmp, 'w')); os.replace(tmp, f'{a.queue}/jobs/{a.phase}.json')
    print(len(jobs), f"jobs, {sum(j['exp'] for j in jobs) / 60:.1f} min of speech")
