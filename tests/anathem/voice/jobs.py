# Turns the directed script into recording jobs for kit/batch.py.
#   python jobs.py <lines.json> <refs.json> <queue> <phase> [--only REGEX] [--skip REGEX] [--ids FILE] [--again N] [--single]
# --single writes one list for kit/studio.py, which records a take at a time.
import os, sys, re, json, zlib, argparse, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from say import say, chunks

here = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(here, 'moods.json')))
SHARE = {'zhvaern': 'jules'}  # the same man behind a veil

# The manner each character keeps under every mood.
MANNER = {
    'erasmas': 'sincere', 'orolo': 'kindly', 'jesry': 'cocky', 'lio': 'gruff', 'arsibalt': 'bookish', 'ala': 'brisk', 'tulia': 'gentle',
    'barb': 'precocious', 'jad': 'serene', 'lodoghir': 'silky', 'sammann': 'understated', 'cord': 'down to earth',
    'crade': 'intense', 'yul': 'hearty', 'trestanas': 'clipped', 'jules': 'courteous', 'zhvaern': 'guarded', 'paphlagon': 'wise',
    'osa': 'controlled', 'criscan': 'amiable', 'spelikon': 'pedantic', 'varax': 'smooth', 'odru': 'dignified', 'dath': 'guileless',
    'emman': 'plainspoken', 'quin': 'genial', 'flec': 'awkward', 'corlandin': 'ingratiating', 'sark': 'oratorical', 'haligastreme': 'gruff',
    'spry': 'spirited', 'brajj': 'guarded', 'magnath': 'cultured', 'laro': 'rough', 'moyra': 'witty', 'delrakhones': 'clipped',
    'sline': 'sneering', 'gredick': 'gruff', 'tamura': 'severe', 'hierarch': 'ceremonial', 'choir': 'ceremonial', 'fid': 'boyish',
    'landasher': 'mellow', 'vell': 'teasing', 'ostrey': 'glib', 'imre': 'serene', 'tavener': 'steady', 'foral': 'imperious',
}
# How much of a mood's swing each voice shows.
SWING = {'jad': 0.6, 'sammann': 0.7, 'osa': 0.7, 'imre': 0.7, 'narrator': 0.8, 'brajj': 0.8, 'varax': 0.8, 'lio': 0.9}
PACE = {'jad': 1.15, 'odru': 1.12, 'hierarch': 1.08, 'paphlagon': 1.06, 'barb': 0.92, 'jesry': 0.95, 'ala': 0.96, 'matarrhite': 1.12}
# Moods the performer tends to play too hard. For each: a steadier reading for a character,
# one for the narrator, and the gentlest fallback.
TEMPER = {
    'joy': ('warmly delighted', 'bright, cheerful storytelling', 'glad and pleased'),
    'excited': ('lively and enthusiastic', 'lively, brisk storytelling', 'keen and interested'),
    'eager': ('keen and enthusiastic', 'brisk, lively storytelling', 'interested and willing'),
    'triumph': ('proud and exultant', 'stirring, proud narration', 'proud and satisfied'),
    'angry': ('angry, holding it in', 'hard-edged narration', 'displeased and firm'),
    'defiant': ('firm and unyielding', 'firm, resolute narration', 'steady conviction'),
    'command': ('commanding, expecting obedience', 'firm, weighty narration', 'firm and assured'),
    'urgent': ('hurried and pressing', 'brisk, pressing narration', 'brisk and focused'),
    'fear': ('afraid, trying to stay calm', 'tense, fearful narration', 'worried and uneasy'),
    'surprise': ('taken aback', 'narration with sudden surprise', 'mildly surprised'),
    'scorn': ('cool disdain', 'dry, disdainful narration', 'unimpressed'),
    'tense': ('tense and guarded', 'tense, suspenseful narration', 'wary and watchful'),
    'grief': ('heavy, sorrowful grief', 'mournful narration', 'quietly sorrowful'),
}
# A second reading for the narrator, who should never sound like a character in the scene.
RETELL = {'nervous': 'apprehensive, uneasy narration', 'resolve': 'steady, determined narration', 'earnest': 'sincere, heartfelt narration',
          'jokey': 'amused storytelling, enjoying the joke', 'wry': 'dry, knowing storytelling', 'awe': 'reverent, wondering narration',
          'hope': 'warm, hopeful narration', 'dread': 'slow, foreboding narration', 'wonder': 'storytelling filled with quiet wonder',
          'sad': 'quiet, sorrowful narration', 'weary': 'tired, subdued narration', 'tender': 'gentle, affectionate narration',
          'proud': 'assured, admiring narration', 'sly': 'knowing, sly storytelling', 'smug': 'dry, knowing narration',
          'stern': 'firm, serious narration', 'cold': 'cool, detached narration', 'mystery': 'quiet, enigmatic narration',
          'intrigue': 'intriguing, confiding narration', 'sheepish': 'wry, sheepish narration'}
LOUD = re.compile(r'shout|scream|yell|panic|furious|fury|outrage|frantic|terror|desperate|exultant|jubilant|outburst|thunderous|booming')
# Moods worth a second take wherever they occur.
STRONG = set(TEMPER) | {'sad', 'weary', 'jokey', 'dread', 'nervous', 'awe', 'whisper'}
# How a character asks and answers in Dialog.
ASK = {'curious': 'curious, inviting an answer', 'smug': 'smug, testing a rival', 'calm': 'calm, probing question', 'stern': 'stern, clipped quiz',
       'cold': 'cold, pointed interrogation', 'think': 'thoughtful, testing', 'grave': 'grave, searching question', 'explain': 'patient, quizzing',
       'dry': 'dry, testing question', 'sly': 'sly, probing trap', 'wry': 'wry, amused challenge', 'nervous': 'anxious, seeking reassurance',
       'warm': 'warm, inviting an answer', 'proud': 'proud challenge', 'eager': 'eager, quizzing'}
ANSWER = {'warm': 'approving, explaining with interest', 'smug': 'smug, effortless explanation', 'calm': 'calm, clear explanation',
          'stern': 'firm, instructive', 'cold': 'cold, clipped verdict', 'grave': 'grave explanation', 'dry': 'dry and matter-of-fact',
          'sly': 'sly, knowing explanation', 'wry': 'wry, knowing', 'think': 'thoughtful explanation', 'proud': 'proud, assured explanation',
          'eager': 'eager explanation'}


def kind(key):
    m = re.match(r'c\d+\.(\w)', key)
    return m[1] if m else 'p' if re.fullmatch(r'p\d+', key) else 'x'


def direction(key, s):
    M, k, who = MOODS[s['mood']], kind(key), s['who']
    if s.get('dir'): return s['dir']
    if who == 'narrator':
        tell = TEMPER[s['mood']][1] if s['mood'] in TEMPER else M['tell']
        return {'e': f'{tell}, as from an old dictionary', 'b': f'{tell}, giving instructions'}.get(k, tell)
    how = {'q': ASK.get(s['mood'], f"{M['say']}, asking"), 'a': ANSWER.get(s['mood'], M['say'])}.get(k, M['say'])
    manner = MANNER.get(who)
    return f'{manner}, {how}' if manner and manner.split()[0] not in how and s['mood'] not in TEMPER else how


def seconds(t, s):
    e = 0.072 * len(t) + 0.5 * len(re.findall(r'[.!?]+', t)) + 0.35 * len(re.findall(r'[,;:]', t)) - 0.3
    return round(max(0.8, e * MOODS[s['mood']].get('pace', 1) * PACE.get(s['who'], 1)), 2)


def parts(s):
    """Long passages are recorded in pieces and joined when mastered."""
    c = chunks(s['text'])
    return [(s['id'] if len(c) == 1 else f"{s['id']}-{i}", say(x), say(x, True)) for i, x in enumerate(c)]


def job(key, s, pid, text, plain, first=True, again=0):
    mood = s['mood']; M, k = MOODS[mood], kind(key)
    voice = SHARE.get(s['who'], s['who']); narr = voice == 'narrator'
    swing = SWING.get(s['who'], 1.0) * (0.8 if k in 'qae' else 1.0)
    # The performer swings wider in energy than the targets in moods.json.
    aim = {a: round(M[a] * swing * (1.4 if a == 'aro' else 1.0), 3) for a in ('aro', 'val') if M[a]}
    if M['aro'] > 0 and M['val'] > 0: aim['val'] = round(aim['val'] * 0.6, 3)  # lively speech measures less cheerful
    for f in ('emo', 'avoid'):
        if M.get(f): aim[f] = M[f]
    if mood in ('flat', 'dry'): aim['live'] = -0.2 if mood == 'flat' else 0.1
    if mood == 'whisper': aim = {'live': 0}
    body = text
    if s.get('head') and first: body = re.sub(r'^([^.]{2,40})\. ', r'\1. [pause] ', text, count=1)
    lead = f"[{s['tag']}] " if s.get('tag') and first else ''
    d = direction(key, s); words = len(text.split())
    seed = zlib.crc32(pid.encode()) % 100000 + again * 7919
    say_ = lambda how, t=None: f'[{how}] {lead + body if t is None else t}'
    hot = bool(M.get('hot')) and not narr
    story = k in 'siopx'

    if mood in TEMPER:
        steady, told, least = TEMPER[mood]; steady = told if narr else steady
        calm = say_(least, text.replace('!', '.')); big = bool(M.get('hot')) and mood != 'grief'
        if narr: plan = [say_(steady), calm if big else say_(d), say_(d if s.get('dir') and not LOUD.search(d) else steady)]
        else: plan = [say_(d), say_(steady), calm]
        plan += [calm, say_(steady), calm]
        n = 3 if big else 2
    elif mood == 'whisper':
        plan = [say_(d), f'<whisper>{text}</whisper>', say_(M['say']), say_(d), say_('hushed and quiet', text), say_('hushed and quiet', text)]
        mild = say_('hushed and quiet', text); n = 2; calm = mild
    else:
        plainest = M['tell'] if narr else M['say']
        other = M['more'] if not narr else plainest if d != plainest else RETELL.get(mood, M['more'])
        if other == d: other = RETELL.get(mood, M['more']) if narr else M['more']
        plan = [say_(d), say_(other), say_(d), say_(f'{d}, {plainest}' if d != plainest else other), say_(plainest, text), say_(plainest, plain or text)]
        mild = say_(plainest, text); calm = say_('calm and natural', text.replace('!', '.'))
        n = 2 if (story and (not narr or s.get('dir') or mood in STRONG)) or mood in STRONG or (k == 'l' and not narr) else 1
        if words <= 2 and not story: n = 1
    takes = []
    for i, t in enumerate(plan):
        tk = {'text': t, 'seed': seed + i}
        if i >= n: tk['mild'] = mild if i < 4 and mood not in TEMPER else calm
        if i >= 4: tk.update(temp=0.8, top_p=0.8)
        takes.append(tk)
    j = {'id': pid, 'key': key, 'who': s['who'], 'mood': mood, 'voice': voice, 'want': [text] + ([plain] if plain and plain != text else []),
         'exp': seconds(text, s), 'words': words, 'aim': aim, 'takes': takes, 'least': n, 'top': 0.8 if narr else 0.9 if hot else 0.84}
    if hot: j['hot'] = 1
    elif M.get('hot'): j['wide'] = 1
    if M.get('soft'): j['soft'] = 1
    elif not hot and re.search(r'hush|murmur|breathless|intimate|choked', d): j.update(mosmin=2.8, simmin=0.3)  # breathy delivery
    if lead: j['extra'] = 1.5
    if LOUD.search(d) and not hot and not narr: j['hot'] = 1; j['top'] = 0.9
    if s['who'] == 'barb': j['mosmin'] = 2.2
    if plain and plain != text: j['need'] = 0.55 if words <= 2 else 0.7 if words <= 4 else 0.82; j['edge'] = 9
    if words > 2 and (mood in STRONG or (story and abs(M['aro']) >= 0.05)): j['floor'] = -0.2
    if again: j['least'] = 3; j['floor'] = 0.2
    return j


def all_jobs(lines, again=0):
    seen = set()
    for key, segs in lines.items():
        for s in segs:
            for i, (pid, text, plain) in enumerate(parts(s)):
                if pid in seen: continue
                seen.add(pid); yield job(key, s, pid, text, plain, i == 0, again)


cost = lambda j: j['exp'] * j.get('least', 1)


def batches(jobs, size=480):
    """Splits jobs into batches of about `size` seconds, keeping each voice together."""
    by = collections.defaultdict(list)
    for j in jobs: by[j['voice']].append(j)
    total = sum(map(cost, jobs)); n = max(1, round(total / size)); goal = total / n
    out = [[]]; at = 0
    for v in sorted(by, key=lambda v: -sum(map(cost, by[v]))):
        for j in by[v]:
            if at >= goal and len(out) < n: out.append([]); at = 0
            out[-1].append(j); at += cost(j)
    return out


def queue(q, phase, jobs, size=480, **opts):
    os.makedirs(f'{q}/batch', exist_ok=True)
    long = [j for j in jobs if j['exp'] > 17]; rest = [j for j in jobs if j['exp'] <= 17]
    groups = [{'lines': b, **opts} for b in (batches(rest, size) if rest else [])]
    if long: groups += [{'lines': b, **opts, 'cfg': {'cap': 1280, 'lanes': 16}} for b in batches(long, size)]  # room for long passages
    for i, g in enumerate(groups):
        p = f'{q}/batch/{phase}_{i:03d}.json'; json.dump(g, open(p + '.tmp', 'w')); os.replace(p + '.tmp', p)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('lines'); p.add_argument('refs'); p.add_argument('queue'); p.add_argument('phase')
    p.add_argument('--only'); p.add_argument('--skip'); p.add_argument('--ids'); p.add_argument('--again', type=int, default=0)
    p.add_argument('--single', action='store_true'); p.add_argument('--keep', type=int, default=3); p.add_argument('--size', type=int, default=480)
    a = p.parse_args()
    lines, refs = json.load(open(a.lines)), json.load(open(a.refs))
    ids = set(open(a.ids).read().split()) if a.ids else None
    jobs = [j for j in all_jobs(lines, a.again) if j['voice'] in refs and (ids is None or j['id'] in ids)
            and (not a.only or re.search(a.only, j['key'])) and not (a.skip and re.search(a.skip, j['key']))]
    if a.single: os.makedirs(f'{a.queue}/jobs', exist_ok=True); json.dump(jobs, open(f'{a.queue}/jobs/{a.phase}.json', 'w'))
    else: queue(a.queue, a.phase, jobs, a.size, keep=a.keep)
    print(len(jobs), 'jobs,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes of speech,', round(sum(map(cost, jobs)) / 60, 1), 'minutes of takes')
