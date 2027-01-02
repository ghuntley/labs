"""Turns compiled script lines into directed recording jobs.
node ../story/compile.mjs --lines > lines.json && python3 direct.py lines.json OUTDIR [--least N] [--only keys.txt] [--phase b]
python3 direct.py lines.json OUTDIR --again TAKEDIR/best.json --refs QUEUE/refs/refs.json [--only keys.txt] --phase c1 --salt 1"""
import argparse, json, math, os, re, zlib

# mood: (spoken direction, stronger alternative, narration direction, arousal shift, valence shift, emotions, avoid)
M = {
 'command': ('commanding, giving a firm order', 'firm, authoritative order, in control', 'commanding narration', .2, -.03, [], ['fearful', 'sad']),
 'tense': ('tense and on edge', 'taut, urgent tension', 'tense, suspenseful narration', .15, -.06, [], ['happy']),
 'calm': ('calm and steady', 'calm, steady and reassuring', 'calm, unhurried narration', -.05, .01, ['neutral'], ['angry', 'fearful']),
 'urgent': ('urgent and pressing', 'urgent but focused, speaking quickly', 'brisk, urgent narration', .28, -.05, [], ['sad']),
 'cold': ('cold and controlled', 'icy, menacing calm', 'cold, chilling narration', 0, -.1, [], ['happy']),
 'grim': ('grim and heavy', 'heavy, grave and grim', 'grim, grave narration', -.04, -.09, ['sad'], ['happy']),
 'resolve': ('determined, with firm conviction', 'quiet, steely determination', 'resolute narration', .14, 0, [], ['fearful']),
 'warm': ('warm and friendly', 'warm and affectionate, with a smile in the voice', 'warm storytelling', .02, .05, ['happy'], ['angry', 'disgusted']),
 'wry': ('wry and amused', 'dry, knowing amusement', 'wry, amused storytelling', 0, .04, [], []),
 'excite': ('excited and eager', 'eager and delighted, upbeat', 'excited narration', .28, .06, ['happy'], ['sad']),
 'think': ('thoughtful, musing aloud', 'pensive, working it out aloud', 'thoughtful, reflective narration', -.05, 0, [], ['angry']),
 'weary': ('weary and drained', 'exhausted, with a tired sigh in the voice', 'weary narration', -.12, -.07, ['sad'], ['happy']),
 'anger': ('angry', 'angry and forceful, through gritted teeth', 'angry narration', .3, -.12, ['angry'], ['happy', 'sad']),
 'dry': ('dry and deadpan', 'bone-dry, deadpan irony', 'dry, ironic narration', -.05, 0, [], ['angry']),
 'sly': ('sly and conspiratorial', 'sly, insinuating, savoring a secret', 'sly, conspiratorial storytelling', -.02, 0, [], ['sad']),
 'triumph': ('triumphant', 'proud and elated, with satisfaction', 'proud, triumphant narration', .26, .07, ['happy'], ['sad', 'fearful']),
 'smug': ('smug and condescending', 'smug, savoring every word with condescension', 'smug narration', .05, .01, [], ['sad', 'fearful']),
 'alarm': ('alarmed, calling out a warning', 'startled, sharp and alert', 'alarmed narration', .3, -.08, ['fearful', 'surprised'], ['happy']),
 'grief': ('grieving, voice breaking', 'grieving, heavy with sorrow', 'mournful, grieving narration', -.08, -.14, ['sad'], ['happy']),
 'jokey': ('jokey and playful, grinning', 'playful, joking, almost laughing', 'playful storytelling with comic timing', .15, .05, ['happy'], ['angry']),
 'nervous': ('nervous and uneasy', 'anxious and flustered', 'uneasy narration', .16, -.08, ['fearful'], []),
 'annoy': ('irritated and impatient', 'annoyed, clipped and curt', 'irritated narration', .2, -.08, ['angry', 'disgusted'], ['happy']),
 'sad': ('sad and downcast', 'heavy, sorrowful sadness', 'sad, mournful narration', -.1, -.12, ['sad'], ['happy']),
 'fear': ('frightened', 'scared, voice shaking', 'frightened narration', .28, -.12, ['fearful'], ['happy']),
 'relief': ('relieved, exhaling', 'overwhelmed with relief', 'relieved narration', .05, .06, ['happy'], ['angry']),
 'disgust': ('contemptuous disgust', 'dripping with contempt and disgust', 'disdainful narration', .05, -.1, ['disgusted', 'angry'], ['happy']),
 'plead': ('pleading', 'pleading earnestly, imploring', 'pleading narration', .15, -.1, ['sad', 'fearful'], ['happy']),
 'surprise': ('surprised', 'caught off guard, surprised', 'narration with sudden surprise', .22, 0, ['surprised'], ['sad']),
 'solemn': ('solemn and weighty', 'slow, solemn and weighty', 'solemn, weighty narration', -.06, -.06, [], ['happy']),
 'dread': ('low, ominous dread', 'slow, chilling dread', 'low, ominous narration', -.04, -.1, ['fearful', 'sad'], ['happy']),
 'tender': ('soft and gentle', 'very soft, tender and gentle', 'soft, tender narration', -.07, .02, [], ['angry']),
 'awe': ('awestruck', 'overwhelmed with awe', 'awed, grand narration', .03, 0, [], ['angry']),
 'pain': ('strained, in pain', 'hurt, speaking with effort', 'pained narration', .2, -.12, [], ['happy']),
 'bitter': ('bitter and resentful', 'seething bitterness', 'bitter narration', .03, -.1, ['angry', 'disgusted'], ['happy']),
 'hope': ('hopeful', 'hopeful, voice lifting with feeling', 'hopeful narration, gently rising', .05, .04, ['happy'], []),
 'confuse': ('confused and puzzled', 'baffled bewilderment', 'puzzled narration', .04, -.02, ['surprised'], []),
 'wonder': ('filled with wonder', 'breathless wonder', 'wonder-filled storytelling', .05, .04, ['happy'], ['angry']),
 'curious': ('curious and probing', 'lively, genuine curiosity', 'curious storytelling', .06, .02, [], ['angry']),
 'menace': ('quiet menace', 'soft, sinister threat', 'menacing narration', -.02, -.1, [], ['happy']),
 'guilt': ('guilty and ashamed', 'ashamed, heavy with guilt', 'regretful narration', -.06, -.1, ['sad'], ['happy']),
}
HOT = {'anger', 'alarm', 'fear', 'pain', 'excite', 'triumph', 'urgent'}
SAY = {
 'Nieuw': 'New', 'Grieux': 'Gree-uh', 'Pohwiel': 'Po-veel', 'Kjorl': 'Kyorl', "al-B'heed": 'al Baheed', 'DiManzo': 'Dee Manzo',
 'Theismann': 'Ticeman', 'Coarbourg': 'Corburg', 'Thyssen': 'Tissen', 'Via!': 'Veea!', 'Jenne': 'Jenny',
 'Weststar': 'West-star', 'Lamartiere': 'Lamartee-air', 'Sulewesi': 'Sulawesi', 'Carcassone': 'Carcassonne', 'Bonmarcher': 'Bon-marshay', 'Meridienne': 'Meridian', 'Consies': 'Conzies', 'Hula': 'Hoola',
}

def spoken(t):
    for a, b in SAY.items(): t = re.sub(r'(?<![\w])' + re.escape(a) + r'(?![\w])', b, t)
    return t

LOUD = HOT | {'command', 'annoy', 'plead', 'surprise', 'resolve'}
# Held-back readings. Exclamation marks drive this model up an octave or more, so these drop them.
HELD = {'anger': 'angry, low and forceful', 'alarm': 'alarmed, sharp and urgent', 'fear': 'frightened, tense and breathless', 'pain': 'in pain, strained',
        'excite': 'excited and eager', 'triumph': 'triumphant and proud', 'urgent': 'urgent and pressing', 'command': 'commanding and firm'}

SHOUT = ('shouting', 'roaring', 'whooping', 'bawling', 'erupting', 'crying out', 'wailing')
# Readings for a second attempt when the first ran too high.
COOL = {'anger': 'controlled anger, firm and forceful', 'alarm': 'alert and urgent, tense', 'fear': 'worried and tense, uneasy', 'pain': 'hurt and weary, with effort',
        'excite': 'keen and pleased, lively', 'triumph': 'proud and satisfied', 'urgent': 'focused and pressing, brisk', 'command': 'firm, steady authority',
        'plead': 'earnest and troubled', 'surprise': 'surprised but composed', 'annoy': 'curt and impatient', 'resolve': 'firm conviction'}

def held(t): return t.replace('?!', '?').replace('!', '.')

def aim_for(l):
    _, _, _, aro, val, emo, avoid = M[l['mood']]
    k = .8 if l['voice'] == 'narr' else 1.0
    d = l['dir'] or ''
    # A written direction outranks the mood it refines.
    if re.search(r'quiet|hushed|whisper|\blow\b|restrained|steady|calm|soft|aside|weak|wounded|last strength|weary|grim|regret|understated|disoriented', d): aro = min(aro, .08)
    if re.search(r'defeated', d): aro, emo = -.05, ['sad']
    if re.search(r'shocked|anguished|desperate|fury|raw', d): aro = max(aro, .12)
    if re.search(r'fierce|grim|grudging', d): val, emo = min(val, 0), [e for e in emo if e != 'happy']
    if re.search(r'gleeful|amused|delight|hopeful|hearty', d): val, emo, avoid = max(val, .04), ['happy'], [e for e in avoid if e != 'happy']
    if re.search(r'tearful|overwhelmed', d): val, emo = 0, ['sad', 'happy']
    if re.search(r'bluster cracking|exhilarated', d): emo, avoid = ['fearful', 'angry', 'surprised'], []
    aim = {}
    if aro: aim['aro'] = round(aro * k, 3)
    if val: aim['val'] = round(val * k, 3)
    if emo: aim['emo'] = emo
    if avoid: aim['avoid'] = avoid
    if l['mood'] == 'dry': aim['live'] = .1
    return aim

def job(l, least, salt=0):
    base, strong, narr, aro, val, emo, avoid = M[l['mood']]
    isn = l['voice'] == 'narr'
    aim = aim_for(l)
    say = spoken(l['body'])
    ev = re.match(r'\[(\w+)\]\s*', say)
    plain = spoken(l['text'])
    d1 = l['dir'] or (narr if isn else base)
    d2 = strong if not isn else (narr if l['dir'] else strong)
    if l['voice'] == 'ai': d1, d2 = (l['dir'] or base) + ', composed synthetic assistant', base
    mild = narr if isn else base
    if not isn and l['mood'] in LOUD:
        # the model overplays loud moods, so the fallback is a held-back reading
        mild = strong; d3 = strong
    else: d3 = f"{d1}, {base}" if l['dir'] else strong
    if 'whisper' in (l['dir'] or '') and not isn: d2 = d3 = l['dir']
    seed = zlib.crc32(l['key'].encode()) % 90000 + salt * 1000
    T = lambda d, s=say: f'[{d}] {s}'
    takes = [{'text': T(d1)}, {'text': T(d2)}, {'text': T(d1), 'mild': T(mild, plain)}, {'text': T(d3), 'mild': T(mild, plain)},
             {'text': T(mild, plain), 'mild': T('natural and engaged', plain), 'temp': .8, 'top_p': .8},
             {'text': T(mild, plain), 'mild': T('natural and engaged', plain), 'temp': .8, 'top_p': .8}]
    if not isn and l['voice'] != 'ai' and 'whisper' not in (l['dir'] or '') and ('!' in plain or l['mood'] in HOT):
        g = HELD.get(l['mood'], base) + ', grounded chest voice'
        g2 = (l['dir'] if l['dir'] and l['dir'] not in SHOUT else strong) + ', low and controlled'
        G1, G2, G3 = T(g, held(say)), T(g2, held(say)), T(HELD.get(l['mood'], base) + ', with restraint', held(plain))
        takes = [{'text': G1}, {'text': G2}, {'text': G1, 'mild': G3}, {'text': G2, 'mild': G3},
                 {'text': G3, 'mild': T('intense but controlled', held(plain)), 'temp': .8, 'top_p': .8},
                 {'text': G1, 'mild': T('firm and engaged', held(plain)), 'temp': .8, 'top_p': .8}]
    for i, t in enumerate(takes): t['seed'] = seed + i
    words = len(l['text'].split())
    j = {'id': l['key'], 'voice': l['voice'], 'mood': l['mood'], 'want': list(dict.fromkeys([plain, l['text']])),
         'exp': round(.4 + len(plain) / 13.5 + .25 * len(re.findall(r'[.?!;:]', plain)), 2), 'words': words, 'aim': aim, 'takes': takes,
         'least': least, 'top': .8 if isn else .86, 'floor': -.25}
    if l['mood'] in HOT and not isn: j['hot'] = 1; j['top'] = .92
    if 'whisper' in (l['dir'] or '') and not isn: j['soft'] = 1
    if ev: j['extra'] = 1.5
    if plain != l['text'] or re.search(r'(?<=[a-z,] )[A-Z][a-z]{3,}', l['text']): j['need'] = .6 if words <= 2 else .72 if words <= 4 else .82; j['edge'] = 10; j['lost'] = 14
    return j

def drift(k, r): return 12 * math.log2(k['f0'] / r['f0']) if k.get('f0') and r.get('f0') else 0.0

def wants_again(l, k, r):
    """Whether the best take so far is worth another attempt."""
    if 'whisper' in (l['dir'] or ''): return False
    tiny = k['speech'] < 1.6
    if not k['ok'] and k['why'] != 'length': return True
    if drift(k, r) > 12.5 or (not tiny and (k['mos'] < 2.9 or k['sim'] < .36)): return True
    return l['voice'] != 'ai' and not tiny and k['feel'] < -.4

def again(l, k, r, least, salt):
    """Fresh readings chosen against what went wrong with the best take so far."""
    j = job(l, least, salt); base, strong, narr = M[l['mood']][:3]
    say, plain, d = spoken(l['body']), spoken(l['text']), l['dir'] or ''
    own = d if d and d not in SHOUT else ''
    seed = j['takes'][0]['seed']
    T = lambda d, s=say: f'[{d}] {s}'
    if l['voice'] == 'narr': reads = [T(own or narr), T(narr), T(f'{own}, {narr}' if own else strong)]
    elif l['voice'] == 'ai': reads = [T(f'{base}, composed'), T('composed and clear'), T(f'{own or strong}, composed')]
    elif drift(k, r) > 11 or k['mos'] < 3.0 or k['sim'] < .38 or not k['ok']:
        c = COOL.get(l['mood'], base)
        reads = [T(f'{own or strong}, low and controlled', held(say)), T(f'{c}, low and controlled', held(say)), T(f'{c}, steady voice', held(plain)), T(f'{strong}, low and controlled', held(plain))]
    elif k.get('aro', 0) - r.get('aro', .48) < j['aim'].get('aro', 0):
        reads = [T(f'{own}, {strong}' if own else strong), T(f'{strong}, with feeling'), T(f'{own or base}, intense but controlled', held(say)), T(strong, held(plain))]
    else: reads = [T(f'{own}, {base}' if own else strong), T(strong, held(say)), T(f'{own or base}, low and controlled', held(say)), T(base, held(plain))]
    j['takes'] = [{'text': t, 'seed': seed + i} for i, t in enumerate(reads)]
    return j

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('out')
    ap.add_argument('--least', type=int, default=2); ap.add_argument('--only'); ap.add_argument('--phase', default='b')
    ap.add_argument('--size', type=float, default=300); ap.add_argument('--salt', type=int, default=0); ap.add_argument('--skip')
    ap.add_argument('--again'); ap.add_argument('--refs')
    a = ap.parse_args()
    L = json.load(open(a.lines)); seen = set(open(a.skip).read().split()) if a.skip else set()
    only = set(open(a.only).read().split()) if a.only else None
    J = []
    best, refs = (json.load(open(a.again)), json.load(open(a.refs))) if a.again else ({}, {})
    for l in L:
        if l['key'] in seen or (only is not None and l['key'] not in only): continue
        seen.add(l['key'])
        if not a.again: J.append(job(l, a.least, a.salt)); continue
        k, r = best.get(l['key']), refs.get(l['voice'])
        if k and (only is not None or wants_again(l, k, r)): J.append(again(l, k, r, a.least, a.salt))
    os.makedirs(a.out, exist_ok=True)
    chunks, cur = [], []
    for j in J:
        cur.append(j)
        if sum(x['exp'] for x in cur) * a.least > a.size: chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    for i, c in enumerate(chunks):
        json.dump({'keep': 2, 'lines': c}, open(f'{a.out}/{a.phase}{i // 6:02d}_{i:03d}.json', 'w'))
    print(len(J), 'lines', round(sum(j['exp'] for j in J) / 60, 1), 'min', len(chunks), 'batches')
