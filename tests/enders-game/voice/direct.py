"""Turns the directed script into recording jobs for batch/batch.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE [chapters...]

Every line carries its own acting note. The first take follows that note, the second pushes the
mood harder, and later takes fall back to a steadier reading that keeps the same feeling."""
import json, os, re, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moods import M

ALIAS = {'think': 'ender', 'vthink': 'val', 'old': 'mazer', 'levy': 'officer', 'official': 'pace', 'monitor': 'nurse', 'radio': 'dap', 'game': 'imbu'}
SOUND = {'laugh': '[laughs]', 'chuckle': '[chuckles]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[takes a breath]', 'scoff': '[scoffs]', 'sob': '[sobs]'}
SAY = [(r'\bDr\.', 'Doctor'), (r'\bI\.F\.', 'I F'), (r'\bM\.D\.', 'M D'), (r'\bAlai\b', 'Ah-lie'), (r'\bMolo\b', 'Moh-lo'),
       (r'\bTalo Momoe\b', 'Tah-lo Mo-mo-ay'), (r'\bMomoe\b', 'Mo-mo-ay'), (r'\bChamrajnagar\b', 'Chum-raj-nugger'), (r'\bWieczorek\b', 'Vyeh-chorek'),
       (r'\bHyrum\b', 'Hiram'), (r'\bArkanian\b', 'Ar-kah-nian'), (r'\bImbu\b', 'Im-boo'), (r'\bHan Tzu\b', 'Hahn Zoo'), (r'\bMaori\b', 'Mow-ree'), (r'\bMaladroit\b', 'mal-adroit'), (r'\bVeni, vidi, vici\b', 'Vaynee, veedee, veechee'),
       (r'\bCalNet\b', 'Cal Net'), (r'\bLiki\b', 'Leekee')]
ODD = re.compile(r'Alai|Salaam|Molo|Momoe|Chamrajnagar|Wieczorek|Hyrum|Arkanian|Imbu|Tzu|Maori|toon|Launch|Maladroit|Veni|CalNet|Liki|Abra|Formic|ansible|Demosthenes|Strategos|Polemarch|Hegemon|Carby|Rackham|Wiggin|Bonzo|Bonito|Stilson|Pumphrey|Deedee|Lineberry|Guilford|Cartagena|Locke|Dap\b|Shen|Rosen|Slattery|Graff|Meeker|Ender|Mazer|Vlad|Brandt')
MANNER = {'think': 'inner thought, close and quiet', 'vthink': 'inner thought, close and quiet', 'queen': 'otherworldly, sorrowful', 'giant': 'booming fairy-tale giant',
          'game': 'smooth, eerie storybook voice', 'radio': 'over a radio'}
PACE = {'giant': 1.3, 'queen': 1.25, 'hegemon': 1.2, 'mazer': 1.1, 'n': 1.08, 'andrew': 1.08, 'bean': 0.95}
# The same feeling, held in check.
HELD = {'joy': 'delighted and excited', 'joke': 'amused, with comic timing', 'cmd': 'firm, authoritative command', 'shout': 'calling out loudly',
        'defy': 'defiant and firm', 'urgent': 'urgent and focused', 'shock': 'surprised and disbelieving', 'fear': 'afraid and uneasy',
        'grief': 'heartbroken and deeply moved', 'plead': 'pleading earnestly', 'angry': 'angry, with controlled intensity',
        'cross': 'annoyed and curt', 'triumph': 'triumphant and proud', 'pain': 'strained and weary', 'menace': 'cold, quiet threat', 'tense': 'tense and wary'}
NARRATE = {'shock': 'dramatic, sudden storytelling', 'tense': 'suspenseful storytelling', 'urgent': 'fast, urgent storytelling', 'fear': 'suspenseful, uneasy storytelling',
           'awe': 'storytelling full of wonder', 'grand': 'stirring storytelling', 'triumph': 'triumphant storytelling', 'joy': 'bright, joyful storytelling'}
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z{"])')


def voice(w): return ALIAS.get(w) or (w[1:] if w.startswith('r') and w not in ('rose', 'radio') else w)
def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t.replace('—', ', ').replace('…', '...')
def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)
def bare(t): return re.sub(r'\s+', ' ', re.sub(r'\{[a-z]+\}\s*', '', t)).strip()


def script(t, note, who, mood):
    colour = MANNER.get(who)
    tint = lambda n: f'{n}, {colour}' if colour and colour.split()[0] not in n else n
    parts = re.split(r',? then ', note, maxsplit=1); sents = SENT.split(t)
    if len(parts) == 2 and len(sents) >= 2:
        k = max(1, len(sents) // 2)
        return f"[{tint(parts[0])}] {sounds(' '.join(sents[:k]))} [{tint(parts[1])}] {sounds(' '.join(sents[k:]))}"
    return f'[{tint(note)}] {sounds(t)}'


def job(l, salt=0):
    d, strong, aro, val, emo, avoid, pace, _, flags = M[l['m']]
    who = l['w']; v = voice(who); t = spoken(l['say']); plain = bare(t); n = len(plain.split())
    note = l['note'] or d; narr = who == 'n'
    ev = t.count('{')
    exp = (0.4 + len(plain) / 14.0) * pace * PACE.get(v, 1) + 0.7 * ev
    k = 0.65 if narr else 1.0
    aim = {'aro': round(aro * k, 3), 'val': round(val * k, 3), 'emo': emo.split(), 'avoid': avoid.split()}
    if 's' in flags: aim = {'live': 0}
    if l['m'] == 'flat': aim['live'] = -0.2
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    base = script(t, note, who, l['m'])
    calm = f'[{d}] {plain}' if not narr else f'[engaging storytelling] {plain}'
    mild = script(t, d, who, l['m'])
    if 's' in flags: second = f'<whisper>{plain}</whisper>'
    else: second = script(t, strong if narr or ' then ' in note else f'{note}, {strong}', who, l['m'])
    takes = [{'text': base, 'seed': s}, {'text': second, 'seed': s + 1}, {'text': base, 'seed': s + 2, 'mild': mild},
             {'text': mild, 'seed': s + 3, 'mild': calm}, {'text': calm, 'seed': s + 4, 'temp': 0.8, 'top_p': 0.8},
             {'text': f'[calm and natural] {bare(l["say"])}', 'seed': s + 5, 'temp': 0.8, 'top_p': 0.8}]
    if narr and (l['m'] in NARRATE or l['m'] in HELD or 'h' in flags):
        told = f"[{NARRATE.get(l['m'], 'dramatic, engaged storytelling')}] {plain}"
        takes[:5] = [{'text': script(t, f'{note} storytelling' if len(note.split()) < 3 else note, who, l['m']), 'seed': s}, {'text': told, 'seed': s + 1},
                     {'text': told, 'seed': s + 2, 'mild': calm}, {'text': calm, 'seed': s + 3}, {'text': calm, 'seed': s + 4, 'temp': 0.8, 'top_p': 0.8}]
    elif l['m'] in HELD:
        held = script(t, HELD[l['m']], who, l['m']); even = f"[{HELD[l['m']]}] {plain.replace('!', '.')}"
        takes[2:5] = [{'text': mild if l.get('star') else held, 'seed': s + 2, 'mild': held}, {'text': held, 'seed': s + 3, 'mild': even}, {'text': even, 'seed': s + 4, 'temp': 0.8, 'top_p': 0.8}]
    hot = 'h' in flags and not narr
    j = {'id': l['v'], 'who': who, 'mood': l['m'], 'voice': v, 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'aim': aim,
         'takes': takes, 'least': 3 if l.get('star') else 1 if 'c' in flags or (narr and 'p' not in flags) else 2, 'top': 0.92 if hot else 0.8 if narr else 0.86}
    if hot: j['hot'] = 1
    if 's' in flags: j['soft'] = 1; j['mosmin'] = 1.2
    if ev: j['extra'] = 1.5 * ev
    if 'c' not in flags: j['floor'] = -0.25
    if ODD.search(l['t']): j.update(need=0.5 if n <= 3 else 0.7 if n <= 6 else 0.8, edge=9, lost=14)
    if v in ('giant', 'queen', 'hegemon', 'mazer'): j.update(mosmin=2.0, simmin=0.28)
    if v in KIDS:
        j['wide'] = 1
        if not hot and 's' not in flags: j.update(mosmin=2.5, top=0.88)
        if 's' not in flags: j['simmin'] = 0.0 if n <= 3 else 0.15 if hot else 0.25
    return j


KIDS = set('ender val peter bean alai petra dink bonzo bernard shen stilson rose tom carby kid abra fly soup mick'.split())


def queue(jobs, q, phase, size=300):
    jobs = sorted(jobs, key=lambda j: (j['exp'] > 14, j['voice']))
    groups, cur, cost = [], [], 0
    for j in jobs:
        c = j['exp'] * j['least']
        if cur and (cost + c > size or (cur[-1]['exp'] > 14) != (j['exp'] > 14)): groups.append(cur); cur, cost = [], 0
        cur.append(j); cost += c
    if cur: groups.append(cur)
    for i, g in enumerate(groups):
        b = {'lines': g, 'keep': 2}
        if g[0]['exp'] > 14: b['cfg'] = {'cap': 1280, 'lanes': 16}
        p = f'{q}/batch/{phase}_{i:03d}.json'; json.dump(b, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)
    print(len(jobs), 'lines in', len(groups), 'batches,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min of speech,', round(sum(j['exp'] * j['least'] for j in jobs) / 60, 1), 'min to record')


if __name__ == '__main__':
    book, q, phase = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    only = set(sys.argv[4:]); seen = set(); jobs = []
    import glob
    for f in glob.glob(f'{q}/batch/*.json'):
        if os.environ.get('SKIP'): seen |= {j['id'] for j in json.load(open(f))['lines']}
    for c in sorted(book, key=int):
        if only and c not in only: continue
        for l in book[c]:
            if l['v'] in seen: continue
            seen.add(l['v']); jobs.append(job(l, int(os.environ.get('SALT', 0))))
    queue(jobs, q, phase)
