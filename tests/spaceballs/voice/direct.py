"""Turns compiled script lines into directed recording jobs for Fish Audio Drama 3.
python3 direct.py lines.json OUTDIR [--least N] [--only keys.txt] [--skip keys.txt] [--phase b]
python3 direct.py lines.json OUTDIR --again TAKEDIR/best.json --refs QUEUE/refs/refs.json --phase c --salt 1"""
import argparse, json, math, os, re, zlib

# mood: (mild, normal, strong, arousal shift, valence shift, emotions, avoid)
M = {
 'calm': ('relaxed and easy', 'calm and natural', 'steady and assured', -.03, .01, [], ['angry', 'fearful']),
 'dry': ('dryly', 'dry and deadpan', 'bone-dry deadpan, utterly unimpressed', -.06, 0, [], ['angry']),
 'wry': ('lightly amused', 'wry, knowing amusement', 'sardonic and amused', 0, .04, [], ['sad']),
 'jokey': ('playfully', 'joking playfully with a grin', 'joking, barely holding in laughter', .12, .06, ['happy'], ['angry', 'sad']),
 'warm': ('friendly', 'warm and friendly', 'warmly affectionate', 0, .05, ['happy'], ['angry']),
 'tender': ('gently', 'tender and gentle', 'deeply tender and sincere', -.08, .03, [], ['angry']),
 'joy': ('pleased', 'happy and delighted', 'overjoyed, beaming', .16, .08, ['happy'], ['sad', 'angry']),
 'excite': ('keen', 'excited and eager', 'thrilled with excitement', .22, .06, ['happy'], ['sad']),
 'triumph': ('proudly', 'proud and triumphant', 'exultant triumph', .2, .07, ['happy'], ['sad', 'fearful']),
 'smug': ('self-satisfied', 'smug and condescending', 'gloating, insufferably smug', .04, .02, [], ['sad', 'fearful']),
 'sly': ('slyly', 'sly and scheming', 'devious, savoring a scheme', 0, 0, [], ['sad']),
 'pompous': ('grandly', 'pompous and grandiose', 'absurdly pompous, full of self-importance', .1, .02, [], ['sad', 'fearful']),
 'menace': ('ominous', 'low, theatrical menace', 'sinister villainous menace', 0, -.08, [], ['happy']),
 'command': ('firmly', 'commanding, giving an order', 'barking a forceful order', .16, -.03, [], ['fearful', 'sad']),
 'resolve': ('determined', 'determined and heroic', 'steely heroic resolve', .12, 0, [], ['fearful']),
 'annoy': ('mildly irritated', 'irritated and impatient', 'thoroughly exasperated', .14, -.07, ['angry', 'disgusted'], ['happy']),
 'anger': ('crossly', 'angry', 'furious', .24, -.11, ['angry'], ['happy', 'sad']),
 'outrage': ('indignant', 'indignant and outraged', 'scandalized, sputtering with outrage', .24, -.08, ['angry', 'surprised'], ['sad']),
 'disgust': ('distastefully', 'disgusted', 'revolted, dripping contempt', .06, -.09, ['disgusted'], ['happy']),
 'whine': ('complaining', 'whining and complaining', 'petulant, miserable whining', .08, -.08, ['sad'], ['happy']),
 'panic': ('flustered', 'panicking', 'frantic, hysterical panic', .26, -.1, ['fearful'], ['happy']),
 'fear': ('uneasy', 'frightened', 'terrified, voice shaking', .22, -.11, ['fearful'], ['happy']),
 'nervous': ('a little unsure', 'nervous and awkward', 'anxious and flustered', .12, -.06, ['fearful'], []),
 'plead': ('asking earnestly', 'pleading', 'begging desperately', .14, -.09, ['sad', 'fearful'], ['happy']),
 'surprise': ('mildly surprised', 'surprised', 'astonished, caught completely off guard', .2, 0, ['surprised'], ['sad']),
 'confuse': ('puzzled', 'confused and baffled', 'utterly bewildered', .05, -.02, ['surprised'], []),
 'awe': ('impressed', 'awestruck', 'overwhelmed with awe', .04, .02, [], ['angry']),
 'curious': ('mildly curious', 'curious', 'intensely curious', .05, .02, [], ['angry']),
 'think': ('musing', 'thoughtful, working it out', 'deep in thought', -.05, 0, [], ['angry']),
 'relief': ('relieved', 'with relief', 'overwhelming relief', 0, .06, ['happy'], ['angry']),
 'sad': ('wistful', 'sad', 'heartbroken', -.1, -.11, ['sad'], ['happy']),
 'weary': ('tired', 'weary and long-suffering', 'utterly exhausted', -.12, -.06, ['sad'], ['happy']),
 'sleepy': ('drowsy', 'drowsy and half asleep', 'barely awake, yawning through the words', -.15, 0, [], ['angry']),
 'pain': ('wincing', 'in pain, strained', 'yelping in comic agony', .2, -.1, [], ['happy']),
 'flirt': ('charming', 'flirtatious and coy', 'shamelessly flirtatious', 0, .05, ['happy'], ['angry']),
 'solemn': ('serious', 'solemn and ceremonious', 'grand, weighty solemnity', -.05, -.04, [], ['happy']),
 'sneaky': ('hushed', 'hushed and conspiratorial', 'whispering sneakily', -.06, 0, [], []),
 'manic': ('gleeful', 'gleeful and unhinged', 'wild, cackling glee', .24, .06, ['happy'], ['sad']),
 'hope': ('hopeful', 'hopeful', 'yearning with hope', .04, .04, [], ['angry']),
}
HOT = {'anger', 'outrage', 'panic', 'fear', 'pain', 'excite', 'triumph', 'manic'}
# A steady note of character under every reading.
TINT = {'helmet': 'petty and self-important', 'sandurz': 'crisp and composed', 'starr': 'laid-back', 'barf': 'good-natured', 'vespa': 'haughty',
        'dot': 'brassy', 'skroob': 'self-satisfied', 'yogurt': 'impish old sage', 'narrator': 'movie trailer narrator', 'computer': 'serene and polite',
        'pizza': 'wheezy mob boss', 'valium': 'drowsy', 'minister': 'sonorous clergyman'}
SAY = {'Sandurz': 'Sanders', 'Druidia': 'Drooidia', 'druidia': 'drooidia', 'Drui': 'Drooey', 'Druish': 'Drooish', 'Skroob': 'Scroob',
       'Barfolomew': 'Barfolomyoo', 'Lone Starr': 'Lone Star', 'Starr': 'Star', 'Y\'ello': 'Yellow', 'mog': 'mogg', 'Mog': 'Mogg', 'mogs': 'moggs',
       'Yeeeowch': 'Yeeeow', 'Hnnngh': 'Hnnng'}
# Who joins in on lines spoken together.
GROUP = {'both': ['barf'], 'pair': ['starr'], 'gang': ['starr', 'vespa', 'dot'], 'all': ['starr', 'vespa'], 'villains': ['helmet', 'sandurz'],
         'crowd': ['rico', 'trooper2', 'major'], 'duo': ['trooper2'], 'dinks': []}

# Voices that run hot already; their heated lines are directed a notch down.
EXCITABLE = {'skroob', 'helmet', 'roland', 'schlotkin', 'radar', 'pizzaguy', 'alien'}
TAME = {'anger': 'irritated', 'outrage': 'offended', 'panic': 'worried and flustered', 'fear': 'uneasy', 'pain': 'wincing',
        'excite': 'eager', 'triumph': 'proud', 'manic': 'gleeful', 'command': 'firm', 'annoy': 'mildly annoyed'}

def spoken(t):
    for a, b in SAY.items(): t = re.sub(r'(?<![\w])' + re.escape(a) + r'(?![\w])', b, t)
    t = t.replace('...', ', ').replace(' ,', ',')
    return t if t[-1] in '.?!]' else t + '...'

def held(t): return t.replace('?!', '?').replace('!', '.')
def expand(L):
    """Adds the companion voices of group lines."""
    out = []
    for l in L:
        out.append(l)
        join = l['with'].split(',') if l.get('with') and l['who'] in GROUP else GROUP.get(l['who'], [])
        for i, v in enumerate(v for v in join if v != l['voice']): out.append({**l, 'key': f"{l['key']}g{i}", 'voice': v, 'of': l['key']})
    return out

CRY = r"(?<![\w'])(?:\w*([a-z])\1\1\w*|a+h+|o+h+|o+w+|whoa+|h?mm+|hm|gr+|aw|arf|gah|feh|yipe|hoo|ho|aha|hup|kablooey|yoo-hoo|wha|hiya|schmouldn't)\b"
def core(t): return re.sub(CRY, ' ', t, flags=re.I)
# Voices put on for a gag, where drifting from the speaker's own is the point.
def put_on(l): return bool(re.search(r'falsetto|villain voice|heroic voice|dopey voice|nasal voice|laser noises|cracking high|stretched|croak|howl|wail', l['dir'] or ''))
def loose(l):
    """Cries, chants and mumbles that a transcriber will not spell our way."""
    return bool(re.search(r'muffled|nonverbal|raspberry', l['dir'])) or l['voice'] == 'dink' or len(re.findall(r'[a-z]+', core(l['text']).lower())) == 0

def aim_for(l):
    *_, aro, val, emo, avoid = M[l['mood']]
    k = {1: .6, 2: 1, 3: 1.25}[l.get('k', 2)] * (.7 if l['voice'] == 'narrator' else 1)
    d = l['dir'] or ''
    if re.search(r'quiet|whisper|under (his|her) breath|aside|mutter|small voice|soft|hushed', d): aro = min(aro, .06)
    if re.search(r'laugh|glee|delight|cheer|grin', d): val, emo, avoid = max(val, .05), ['happy'], [e for e in avoid if e != 'happy']
    aim = {'live': .15 if l['mood'] in ('dry', 'sleepy') or l['voice'] == 'computer' else .5 if l.get('beat') else .4}
    if aro: aim['aro'] = round(aro * k, 3)
    if val: aim['val'] = round(val * k, 3)
    if emo: aim['emo'] = emo
    if avoid: aim['avoid'] = avoid
    return aim

# Business for the stage that a voice cannot perform.
STAGE = r"^(playing the \w+ doll|to \w+( \w+)?|aside to \w+|all together|in unison|into the phone|flipping switches|pointing it out|stepping forward|plopping down|upside down|peering.*|eyeing.*|watching.*|looking.*|strolling under|turning.*|spinning round|tugging.*|helping him up|lowering.*|circling|leaning.*|clinging|studying him|studying.*|spitting out the strap|swatted|jolting awake|shaken with the ship|wagging a finger|rubbing his hands|narrowing his eyes|presenting proudly|tasting|chewing|tasting thoughtfully|reading on and on|calling after her|closer|drifting nearer|catching herself|opening up slowly|yanked back by his seat belt|squeezed in|imitating a radio with his own mouth|same croak|same drone, not missing a beat|same drone|not missing a beat|making childish laser noises|doing his deep villain voice|faking interference|counting|nodding|shrugging.*|then collapsing|approving)$"
REDO = {'nonverbal': 'wordless', 'nonverbal gasp then chirp': 'gasping then chirping', 'raspberry': 'blowing a raspberry', 'muttering to Sandurz': 'muttering aside', 'fussing over Vespa': 'fussing', 'ears perking up': 'perking up', 'still going': 'rambling on', 'catching herself': 'flustered', 'chanting ooh': 'in awe', 'tinny pull-string toy': 'stiff toy voice', 'peering': 'musing', 'stretched by acceleration': 'voice shaking violently', 'hurrying after her': 'out of breath', 'rising': 'rising anger', 'caught': 'caught off guard', 'doing his deep villain voice': 'deep villain voice', 'making childish laser noises': 'making playful sound effects', 'faking interference': 'faking static', 'imitating a radio with his own mouth': 'imitating radio static',
        'tasting thoughtfully': 'thoughtful', 'tasting': 'savoring', 'chewing': 'savoring', 'mouth half full': 'grumbling', 'spitting out the strap': 'exasperated', 'swatted': 'startled', 'jolting awake': 'startled awake', 'shaken with the ship': 'voice shaking',
        'same croak': 'parched croak', 'same drone': 'droning ceremony', 'not missing a beat': 'unfazed', 'reading on and on': 'droning on', 'calling after her': 'calling out', 'closer': 'intimate', 'drifting nearer': 'dreamy',
        'approving': 'approving', 'then collapsing': 'fading out', 'circling': 'teasing', 'leaning back': 'cocky', 'leaning in': 'confidential', 'clinging': 'desperate', 'counting': 'calculating', 
        'opening up slowly': 'opening up', 'squeezed in': 'strained', 'studying him': 'studying', 'peering down behind himself': 'dismayed', 'peering closer': 'musing', 'shrugging it off': 'shrugging', 'shrugging': 'shrugging'}
def vocal(d):
    out = []
    for p in (x.strip() for x in (d or '').split(',')):
        if p in REDO: out.append(REDO[p])
        elif p and not re.match(STAGE, p): out.append(p)
    return ', '.join(out)

def job(l, least, salt=0):
    mild, base, strong = M[l['mood']][:3]
    k, d, v = l.get('k', 2), vocal(l['dir']), l['voice']
    lvl = (mild, base, strong)[k - 1]
    say, plain = spoken(l['body']), spoken(l['text'])
    tint = TINT.get(v, '')
    own = f'{lvl}, {d}' if d else lvl
    alt = f'{d}, {base}' if d else (f'{base}, {tint}' if tint else strong)
    if v == 'narrator': own, alt = f'movie trailer narration, {d or lvl}', f'grand cinematic narrator, {base}'
    if v == 'computer': own, alt = f'serene, courteous computer voice, {d or mild}', 'calm, polite announcement'
    comic = ', with comic timing' if l.get('beat') and v != 'computer' else ''
    T = lambda x, s=say: f'[{x}] {s}'
    hot = l['mood'] in HOT or ('!' in plain and k >= 2)
    gag = (put_on(l) or 'singing' in d) and bool(d)
    whisper = 'whisper' in d
    if hot and v not in ('narrator', 'computer'):
        # Exclamation marks push this model very high, so one reading keeps them only at full force.
        first = T(own, say if k == 3 and len(plain) < 60 else held(say))
        g1, g2, g3 = T(own + ', grounded', held(say)), T(alt + ', controlled intensity', held(say)), T(base + ', with some restraint', held(plain))
        takes = [{'text': first}, {'text': g2 if first != g1 else T(alt + comic, held(say))}, {'text': g1, 'mild': g3}, {'text': T(strong + ', low and forceful', held(say)), 'mild': g3},
                 {'text': g3, 'mild': T('intense but controlled', held(plain)), 'temp': .8, 'top_p': .8}, {'text': g1, 'mild': T('firm and engaged', held(plain)), 'temp': .8, 'top_p': .8}]
        if v in EXCITABLE:
            soft = TAME.get(l['mood'], mild); h, hp = held(say), held(plain)
            calm = T(f'{soft}, conversational', hp)
            takes = [{'text': T(f'{soft}, {d}, with restraint' if d else f'{soft}, with restraint', h)}, {'text': T(f'{mild}, intense but controlled', h)},
                     {'text': calm, 'mild': calm}, {'text': T(f'{soft}, grounded', hp), 'mild': T('animated but conversational', hp)},
                     {'text': T('animated but conversational', hp), 'temp': .8, 'top_p': .8}, {'text': T(f'{soft}, steady voice', hp), 'temp': .8, 'top_p': .8}]
    else:
        takes = [{'text': T(own + comic)}, {'text': T(alt)}, {'text': T(own), 'mild': T(base, plain)}, {'text': T(f'{strong}{", " + tint if tint else ""}'), 'mild': T(mild, plain)},
                 {'text': T(base, plain), 'mild': T('natural and engaged', plain), 'temp': .8, 'top_p': .8}, {'text': T(alt, plain), 'mild': T('natural and engaged', plain), 'temp': .8, 'top_p': .8}]
    if gag and v not in ('narrator', 'computer'):
        takes = [{'text': T(d)}, {'text': T(f'{d}, {base}')}, {'text': T(d, held(say))}, {'text': T(f'comedic, {d}', held(say))},
                 {'text': T(d, held(plain)), 'temp': .8, 'top_p': .8}, {'text': T(own, held(plain)), 'temp': .8, 'top_p': .8}]
    seed = zlib.crc32(l['key'].encode()) % 90000 + salt * 1000
    for i, t in enumerate(takes): t['seed'] = seed + i
    words = len(l['text'].split())
    j = {'id': l['key'], 'voice': v, 'mood': l['mood'], 'want': list(dict.fromkeys([plain, l['text']])), 'words': words, 'aim': aim_for(l), 'takes': takes,
         'exp': round(.4 + len(plain) / 13.5 + .25 * len(re.findall(r'[.?!;:]', plain)), 2), 'least': max(least, 2) if l.get('beat') or k == 3 or (hot and (d or l['mood'] in HOT)) else least, 'top': .9, 'floor': -.1, 'wide': 1}
    if hot: j['hot'] = 1; j['top'] = .95
    if whisper: j['soft'] = 1
    if '[' in l['body']: j['extra'] = 1.8
    if l['mood'] in ('sleepy', 'weary', 'solemn', 'pompous') or v in ('yogurt', 'valium', 'ape'): j['exp'] = round(j['exp'] * 1.2, 2)
    if plain != l['text'] or re.search(r'(?<=[a-z,] )[A-Z][a-z]{3,}', l['text']): j.update(need=.6 if words <= 2 else .72 if words <= 4 else .8, edge=10, lost=14)
    if re.search(r'singing|chanting', d): j.update(need=.6, edge=14, lost=20, extra=2, hot=1, exp=round(j['exp'] * 1.3, 2))
    elif core(l['text']) != l['text'] and not loose(l): j['want'] = [core(plain), core(l['text'])]; j.update(extra=2, need=.7, edge=14, lost=16)
    if gag: j.update(hot=1, simmin=.05, mosmin=1.8, top=1.0)
    if re.search(r'singing', d): j['simmin'] = .1
    if loose(l): j.update(need=0, edge=99, lost=99, extra=3, hot=1, simmin=0, mosmin=1.2, top=1.0, exp=max(j['exp'], 1.2), rounds=1); j['least'] = max(least, 2)
    if l.get('of'): j['least'] = 1; j['rounds'] = 1
    return j

def drift(k, r): return 12 * math.log2(k['f0'] / r['f0']) if k.get('f0') and r.get('f0') else 0.0

def wants_again(l, k, r):
    if loose(l) or 'whisper' in l['dir'] or 'singing' in l['dir'] or l.get('of'): return False
    if not k['ok'] and k['why'] != 'length': return True
    if put_on(l): return False
    tiny = k['speech'] < 1.6
    if tiny: return k['speech'] > 1.2 and k['mos'] < 2.6 and l['mood'] != 'sneaky'
    return k['mos'] < (3.0 if l.get('beat') else 2.8) or k['sim'] < .3 or k['feel'] < -.5

def again(l, k, r, least, salt):
    j = job(l, least, salt); mild, base, strong = M[l['mood']][:3]
    say, plain, d = spoken(l['body']), spoken(l['text']), vocal(l['dir'])
    T = lambda x, s=say: f'[{x}] {s}'
    if put_on(l): reads = [T(f'{d}, comic but clear', held(say)), T(f'{base}, comic but clear', held(say)), T(TAME.get(l['mood'], mild), held(plain)), T(f'{d}, grounded', held(plain))]
    elif k['ok'] and k['feel'] < -.5 and k['aro'] - r.get('aro', .5) > j['aim'].get('aro', 0) + .1:
        reads = [T(f'{mild}, {d}' if d else f'{mild}, restrained', held(say)), T(f'{d or mild}, low and steady', held(plain)), T(f'{mild}, quietly', held(plain)), T('understated, ' + (d or mild), held(plain))]
    elif not k['ok'] or k['mos'] < 3 or k['sim'] < .35:
        if l['mood'] in TAME: base = TAME[l['mood']]
        reads = [T(f'{base}, clear and grounded', held(say)), T(f'{d or base}, steady voice', held(plain)), T(mild, held(plain)), T(f'{base}, natural', held(plain))]
    else: reads = [T(f'{strong}, {d}' if d else strong, held(say)), T(f'{strong}, with real feeling', held(say)), T(f'expressive comedic acting, {base}', held(say)), T(strong, held(plain))]
    j['takes'] = [{'text': t, 'seed': j['takes'][0]['seed'] + i} for i, t in enumerate(reads)]; j['least'] = least
    return j

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('out')
    ap.add_argument('--least', type=int, default=2); ap.add_argument('--only'); ap.add_argument('--phase', default='b')
    ap.add_argument('--size', type=float, default=360); ap.add_argument('--salt', type=int, default=0); ap.add_argument('--skip')
    ap.add_argument('--skipv', default=''); ap.add_argument('--onlyv', default=''); ap.add_argument('--again'); ap.add_argument('--refs'); ap.add_argument('--queued', action='store_true')
    a = ap.parse_args()
    L = expand(json.load(open(a.lines))); seen = set(open(a.skip).read().split()) if a.skip else set()
    os.makedirs(a.out, exist_ok=True)
    if a.queued:
        for f in os.listdir(a.out):
            if f.endswith('.json'): seen |= {j['id'] for j in json.load(open(f'{a.out}/{f}'))['lines']}
    only = set(open(a.only).read().split()) if a.only else None
    best, refs = (json.load(open(a.again)), json.load(open(a.refs))) if a.again else ({}, {})
    J = []
    for l in L:
        if l['key'] in seen or (only is not None and l['key'] not in only): continue
        if l['voice'] in a.skipv.split(',') or (a.onlyv and l['voice'] not in a.onlyv.split(',')): continue
        seen.add(l['key'])
        if not a.again: J.append(job(l, a.least, a.salt)); continue
        k, r = best.get(l['key']), refs.get(l['voice'])
        if k and (only is not None or wants_again(l, k, r)): J.append(again(l, k, r, a.least, a.salt))
    chunks, cur = [], []
    for j in J:
        cur.append(j)
        if sum(x['exp'] * x['least'] for x in cur) > a.size: chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    for i, c in enumerate(chunks): json.dump({'keep': 2, 'lines': c}, open(f'{a.out}/{a.phase}{i // 8:02d}_{i:03d}.json', 'w'))
    print(len(J), 'lines', round(sum(j['exp'] for j in J) / 60, 1), 'min', len(chunks), 'batches')
