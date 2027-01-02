"""Turns the compiled script into directed recording jobs for the studio.
  python direct.py lines.json QUEUE PHASE [chapters, e.g. 1-4]

Each line has a mood and often its own acting note. The mood sets a target feeling that the
studio's judge listens for. If the first take misses it, a stronger reading is tried."""
import json, os, re, sys, zlib
import numpy as np

# mood: (plain direction, stronger direction, relative push, target feeling, dB, semitones, pace, flags)
# flags: r raw, w whisper, p peak (worth a second take), s still
M = {
 'calm': ('calm and natural', 'relaxed, engaged and natural', 'more engaged', dict(content=.4, aro=-.3), 0, 0, 1, ''),
 'casual': ('casual and offhand', 'relaxed, breezy and offhand', 'more casual', dict(content=.4, tens=-.5, hes=-.3), 0, 0, .95, ''),
 'explain': ('clear, focused explanation', 'crisp, assured and precise', 'clearer', dict(focus=.7, hes=-.5, auth=.3), 0, 0, 1, ''),
 'think': ('thoughtful, musing', 'deep in thought, working it out', 'more thoughtful', dict(think=1, focus=.4, aro=-.4), -.5, -.5, 1.08, ''),
 'curious': ('curious and intrigued', 'keenly curious, intrigued', 'more curious', dict(interest=1, surprise=.4), 0, 1, 1, ''),
 'confuse': ('puzzled and confused', 'utterly bewildered', 'more confused', dict(confus=1.2, doubt=.6, hes=.5), 0, 1.5, 1.05, ''),
 'doubt': ('skeptical and doubtful', 'deeply skeptical, unconvinced', 'more skeptical', dict(doubt=1.2, confus=.3), 0, 0, 1, ''),
 'guarded': ('guarded and wary', 'wary, suspicious and guarded', 'warier', dict(doubt=.6, tens=.6, cold=.4, hum=-.5), 0, -.5, 1, ''),
 'evasive': ('evasive, uneasy', 'awkwardly evasive, hiding something', 'more evasive', dict(hes=.8, shame=.5, tens=.4), -.5, 0, 1, ''),
 'nervous': ('nervous and uneasy', 'very nervous, flustered', 'more nervous', dict(hes=1, fear=.6, tens=.8), 0, 1.5, 1, ''),
 'worry': ('worried and concerned', 'deeply worried and anxious', 'more worried', dict(fear=.6, distress=.6, tens=.6, val=-.5), 0, .5, 1, ''),
 'tense': ('tense and suspenseful', 'gripping tension, on edge', 'more tense', dict(tens=1.1, fear=.4, hum=-.7, aro=.4), .5, .5, 1, ''),
 'dread': ('slow, ominous dread', 'heavy with dread and foreboding', 'more ominous', dict(fear=.8, malice=.5, val=-.8, hum=-.8, cold=.5), -.5, -1, 1.12, ''),
 'eerie': ('eerie and uncanny', 'haunting, uncanny and unsettling', 'eerier', dict(cold=.6, fear=.5, hum=-.7, aro=-.3), -1, -.5, 1.1, ''),
 'lonely': ('hushed and desolate', 'desolate, achingly lonely', 'lonelier', dict(sad=.9, aro=-.7, val=-.6, hum=-.6), -1, -.5, 1.12, ''),
 'grave': ('grave and serious', 'deeply solemn and grave', 'graver', dict(hum=-.9, auth=.5, dom=.4, val=-.5, aro=-.3), 0, -1, 1.08, ''),
 'wistful': ('wistful and melancholy', 'achingly wistful and nostalgic', 'more wistful', dict(sad=.8, think=.6, aro=-.5), -1, -.5, 1.1, ''),
 'sad': ('sad and sorrowful', 'deeply sad, voice heavy with sorrow', 'sadder', dict(sad=1.3, val=-.9, disapp=.6), -1, 0, 1.1, 'p'),
 'grief': ('heartbroken, grieving', 'overcome with grief, voice breaking', 'more heartbroken', dict(sad=1.6, distress=1.1, val=-1.1, vuln=.8), 0, 2, 1.12, 'rp'),
 'despair': ('despairing and hopeless', 'crushed by utter despair', 'more despairing', dict(sad=1.2, helpless=1.1, distress=.8, val=-1), 0, .5, 1.08, 'rp'),
 'weary': ('weary and tired', 'utterly exhausted and drained', 'wearier', dict(tired=1.3, aro=-.8, disapp=.4), -1, -1, 1.1, ''),
 'numb': ('numb and hollow', 'hollow, numb and empty', 'more hollow', dict(numb=1.2, aro=-.8, val=-.6, expr=-.5), -1, -1, 1.1, 's'),
 'pity': ('pitying and sympathetic', 'full of pity and compassion', 'more sympathetic', dict(affect=.6, sad=.6, cold=-.5), -.5, 0, 1.05, ''),
 'warm': ('warm and friendly', 'heartfelt warmth and kindness', 'warmer', dict(affect=.9, val=.8, cold=-.8), 0, .5, 1, ''),
 'tender': ('tender and gentle', 'deeply tender and caring, softly', 'more tender', dict(affect=1.1, harsh=-.8, cold=-.7, aro=-.5), -1.5, 0, 1.1, ''),
 'hope': ('hopeful', 'bright with rising hope', 'more hopeful', dict(hope=1.1, val=.7), 0, 1, 1, ''),
 'eager': ('eager and keen', 'bursting with eagerness', 'more eager', dict(hope=1, aro=.9, interest=.6), 1, 1.5, .95, ''),
 'joy': ('joyful and delighted', 'overjoyed, radiant with happiness', 'more joyful', dict(elation=1.4, val=1.1, aro=1, hope=.6), 1.5, 3, 1, 'rp'),
 'excite': ('excited and energetic', 'bursting with excitement', 'more excited', dict(aro=1.5, elation=.9, hope=.8, val=.7), 2, 3, .93, 'rp'),
 'awe': ('filled with awe and wonder', 'awestruck, breathless wonder', 'more awestruck', dict(awe=1.3, surprise=.6, hum=-.4), -.5, .5, 1.1, 'p'),
 'relief': ('relieved', 'flooded with relief, exhaling', 'more relieved', dict(relief=1.3, val=.5), 0, 0, 1.05, ''),
 'proud': ('proud and pleased', 'swelling with pride', 'prouder', dict(pride=1.2, triumph=.6, val=.5), .5, .5, 1, ''),
 'triumph': ('triumphant', 'gloating, exultant triumph', 'more triumphant', dict(triumph=1.4, pride=.8, aro=1, dom=.6), 1.5, 2, 1, 'p'),
 'confident': ('confident and assured', 'boldly self-assured', 'more confident', dict(hes=-1, dom=.7, pride=.5), .5, 0, 1, ''),
 'smug': ('smug and self-satisfied', 'insufferably smug', 'smugger', dict(pride=.9, contempt=.5, amuse=.5), 0, 0, 1, ''),
 'sly': ('sly and insinuating', 'sly, cunning insinuation', 'slyer', dict(malice=.6, tease=.6, amuse=.4), -.5, 0, 1.05, ''),
 'wry': ('wry, dryly amused', 'sardonic, dryly amused', 'more wry and amused', dict(hum=.9, amuse=.7, tease=.4), 0, .5, 1, ''),
 'dry': ('dry and deadpan', 'bone-dry deadpan', 'drier', dict(hum=.5, aro=-.6, detach=.5), 0, -.5, 1, 's'),
 'joke': ('joking, playful', 'laughing through a joke, having fun', 'funnier and more playful', dict(hum=1.3, amuse=1.1, play=.7, val=.7), .5, 1.5, 1, 'p'),
 'gossip': ('eager, conspiratorial gossip', 'gleeful conspiratorial gossip', 'more conspiratorial', dict(interest=.8, aro=.7, play=.5, amuse=.4), 0, 1.5, .95, ''),
 'sales': ('smooth, upbeat sales pitch', 'oily, overeager salesman charm', 'more salesman-like', dict(hope=.8, val=.8, aro=.6, hes=-.6), .5, 1, .95, ''),
 'irrit': ('irritated and impatient', 'sharply irritated, losing patience', 'more irritated', dict(irrit=1.2, anger=.6, val=-.6), .5, .5, .97, ''),
 'anger': ('angry', 'furious, seething with rage', 'angrier', dict(anger=1.5, irrit=.8, aro=1.4, val=-.8, dom=.6), 2.5, 4, .97, 'rp'),
 'bitter': ('bitter and resentful', 'seething with bitter resentment', 'more bitter', dict(bitter=1.2, sour=.7, val=-.8, anger=.4), 0, 0, 1.03, ''),
 'scorn': ('scornful, contemptuous', 'dripping with contempt', 'more contemptuous', dict(contempt=1.3, disgust=.6, cold=.5), 0, 0, 1, ''),
 'cold': ('cold and detached', 'icy, emotionless and detached', 'colder', dict(cold=1.1, detach=.9, affect=-.7, aro=-.4), 0, -1, 1.03, 's'),
 'menace': ('quietly menacing', 'chilling, menacing threat', 'more menacing', dict(malice=1.2, cold=.7, dom=.7, hum=-.6), 0, -1, 1.08, 'p'),
 'accuse': ('accusing and pointed', 'harsh, pointed accusation', 'more accusing', dict(anger=.7, contempt=.6, dom=.6, attack=.5), 1, 1, 1, ''),
 'defiant': ('defiant', 'fiercely defiant', 'more defiant', dict(dom=.9, hes=-.8, anger=.5, aro=.7), 1, 1.5, 1, ''),
 'firm': ('firm and steady', 'firm, unyielding', 'firmer', dict(hes=-.9, dom=.7, hum=-.5), .5, 0, 1, ''),
 'resolve': ('quietly determined', 'steely determination', 'more determined', dict(hes=-.9, focus=.7, dom=.5, hum=-.5), 0, 0, 1.03, ''),
 'command': ('commanding, authoritative', 'barking a sharp command', 'more commanding', dict(dom=1.2, auth=1.1, hes=-.8, aro=.7), 1.5, 1.5, .95, ''),
 'urgent': ('urgent and pressing', 'frantically urgent', 'more urgent', dict(aro=1.4, tens=1, attack=.8, tempo=.7), 2, 3, .9, 'rp'),
 'fear': ('frightened', 'terrified, voice trembling with fear', 'more frightened', dict(fear=1.5, distress=1, val=-.9, aro=.9), 1, 3, 1, 'rp'),
 'panic': ('panicking', 'frantic, screaming panic', 'more panicked', dict(fear=1.5, distress=1.3, aro=1.6, tempo=.8), 2.5, 5, .9, 'rp'),
 'plead': ('pleading', 'pleading desperately', 'more desperate', dict(helpless=1, distress=1, tens=.7, vuln=.7), .5, 2.5, 1, 'rp'),
 'shock': ('shocked, stunned', 'utterly shocked and stunned', 'more shocked', dict(surprise=1.4, aro=.8), 1, 2.5, 1, 'p'),
 'pain': ('in pain, wincing', 'crying out in sharp pain', 'more pained', dict(pain=1.5, distress=1, aro=.9), 1.5, 3, 1, 'r'),
 'whisper': ('whispering', 'whispering urgently', 'quieter', dict(whis=1.2, aro=-.3), -3, 0, 1.05, 'w'),
 'hush': ('hushed and quiet', 'very hushed and intimate', 'softer', dict(aro=-.8, harsh=-.7, whis=.5), -2, -.5, 1.08, ''),
}
# other charged moods get one more try when the first take lands clearly off
CHARGED = {'irrit', 'bitter', 'scorn', 'accuse', 'defiant', 'command', 'pain', 'nervous', 'worry', 'dread', 'lonely', 'tender', 'eager', 'hope', 'proud', 'smug', 'sly', 'wry', 'confuse'}
ALIAS = {'dealer': 'salesman', 'dealer2': 'salesman'}
SAY = [(r'Voigt-Kampff', 'Voyt Kampf'), (r'\bKampff\b', 'Kampf'), (r'\bVoigt\b', 'Voyt'), (r'\bPenfield\b', 'Penfield'), (r'\bKadalyi\b', 'Kadaly'),
       (r'\bResch\b', 'Resh'), (r'\bBoneli\b', 'Bonelli'), (r'\bIrmgard\b', 'Eermgard'), (r'\bMunch\b', 'Munk'), (r'\bBaty\b', 'Baytee'), (r'\bBatys\b', 'Baytees'),
       (r'\bPolokov\b', 'Pollokov'), (r'\bLuba\b', 'Looba'), (r'\bLuft\b', 'Looft'), (r'\bconapt\b', 'con-apt'), (r'\bConapt\b', 'Con-apt'), (r'\bandys\b', 'andies'), (r'\bandy\b', 'andy'),
       (r'\bSloat\b', 'Slote'), (r'\bPamina\b', 'Pameena'), (r'\bPapageno\b', 'Papagayno'), (r'\bSalander\b', 'Salander'), (r'\bChablis\b', 'Shablee'),
       (r'\bT-fourteen', 'T fourteen'), (r'\bJ\. ?R\.', 'J R'), (r'\bMr\.', 'Mister'), (r'\bMrs\.', 'Missus'), (r'\bSt\.', 'Saint'), (r'\bWespe\b', 'Vespa'),
       (r'\bEuphemia\b', 'Youfeemia'), (r'\bIsidore\b', 'Izidore'), (r'\bGrozzi\b', 'Grotsee'), (r'\bJarry\b', 'Jarry'), (r'\bCortot\b', 'Cortoe'), (r'\bvidphone\b', 'vid phone'),
       (r'\bkipple', 'kipple'), (r'\bIran\b', 'Eye-ran'), (r'—', ', '), (r'…', '...')]
FREE = r"Voigt-Kampff|Kampff|Voigt|Penfield|Kadalyi|Sandor|Resch|Boneli|Irmgard|Munch|Batys?|Polokov|Luba|Luft|[Cc]onapt|andys?|Sloat|Pamina|Papageno|Salander|Chablis|Wespe|Euphemia|Isidore|Grozzi|Jarry|Cortot|vidphone|[Kk]ipple\w*|Iran|Mercer\w*|Klugman|Marsten|Barbour|Percheron|Groucho|Graveson|Borogrove|Wheelright|Crams|Scrappy|Hasking|Gitchel|Proxima|Sidney's|Ackers|McRae|Scruggs|Gar|Irm|Iz|Pris|Rachael|Eldon|Deckards?|Nexus-six|Nexus-seven|T-fourteens?|Donne|Mozart|Nubian|Gresham's|Horace|Buffy|Leningrad|W-four|empathy"
SOUND = {'sigh': '[sighs]', 'laugh': '[laughs]', 'chuckle': '[chuckles]', 'breath': '[exhales]', 'sob': '[sobs]', 'scoff': '[scoffs]'}
PACE = {'mercer': 1.12, 'n': 1.05, 'buster': .95, 'sloat': 1.05, 'sergeant': 1.1}


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t


def want(t):
    t = re.sub(r'\{[a-z]+\}\s*', '', t)
    return re.sub(r'\b(' + FREE + r')\b', r'~\1~', t)


def snd(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def job(l, refs):
    plain, strong, push, prof, db, st, pace, fl = M[l['mood']]
    v = 'narr' if l['who'] == 'n' else ALIAS.get(l['who'], l['who'])
    t = spoken(l['say']); bare = re.sub(r'\{[a-z]+\}\s*', '', t).strip(); n = len(bare.split())
    note = l['note'] or plain
    loud = bool(re.search(r'shout|scream|yell|roar|bark|cry|calling', note))
    soft = bool(re.search(r'whisper|hush|quiet|soft|murmur|under', note))
    whis = 'w' in fl
    tint = ', inner thought, close and private' if l['mode'] == 'inner' else ', storytelling' if v == 'narr' and l['note'] and 'narrat' not in note else ''
    if v == 'narr' and not l['note']: note = plain + ' narration'
    body = f'<whisper>{snd(t)}</whisper>' if whis else snd(t)
    first = f'[{note}{tint}] {body}'
    raw = ('r' in fl or loud) and not soft
    k = .7 if v == 'narr' else 1.25 if (l.get('peak') or loud) else 1
    rate = min(17, max(12, refs.get(v, {}).get('rate', 14.5)))
    exp = (.3 + len(bare) / (rate * .5 + 7.2)) * pace * PACE.get(l['who'], 1) + .7 * t.count('{') + .25 * len(re.findall(r'[.?!] ', bare))
    s = zlib.crc32(l['id'].encode()) % 900000
    j = {'id': l['id'], 'voice': v, 'who': l['who'], 'ch': l['ch'], 'emo': l['mood'], 'want': [want(l['say']), want(t)],
         'takes': [{'text': first, 'seed': s},
                   {'text': first, 'seed': s + 1, 'more': f'[{strong}{tint}] {body}', 'opt': {'temperature': .9}},
                   {'text': f'[{plain}] {snd(t)}', 'seed': s + 2, 'push': f'[{push} and more expressive versus previous] {snd(t)}', 'opt': {'temperature': .85}},
                   {'text': f'[{plain}] {bare}', 'seed': s + 3, 'opt': {'temperature': .8, 'top_p': .85}}],
         'prof': {a: round(b * k, 2) for a, b in prof.items()}, 'exp': round(exp, 2), 'cap': round(exp * 2.2 + 3.5, 1), 'words': n,
         'db': db + (1 if loud else 0) - (1 if soft or l['mode'] == 'inner' else 0), 'st': round(st * k, 1), 'raw': raw, 'whis': whis, 'live': 's' not in fl,
         'gap': 1.8 if pace > 1.05 else 1.3, 'desc': f'A person speaking in a {strong} way. {note}.', 'grp': f"{v}{l['ch'] // 4}", 'mode': l['mode']}
    if ('p' in fl or l.get('peak')) and n > 2: j['floor'] = 0.0
    elif l['mood'] in CHARGED and n > 3: j['floor'] = -0.2
    return j


def chapters(a):
    if not a: return None
    out = set()
    for p in a.split(','):
        x, _, y = p.partition('-'); out |= set(range(int(x), int(y or x) + 1))
    return out


if __name__ == '__main__':
    sys.path.insert(0, os.environ.get('KIT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit')))
    import ears
    L = json.load(open(sys.argv[1])); q, ph = sys.argv[2], sys.argv[3]
    only = chapters(sys.argv[4] if len(sys.argv) > 4 else '')
    refs = json.load(open(f'{q}/refs/refs.json'))
    jobs = [job(l, refs) for l in L if not only or l['ch'] in only]
    import glob
    have = {j['id'] for f in glob.glob(f'{q}/jobs/*.json') if not f.endswith(f'/{ph}.json') for j in json.load(open(f))}
    jobs = [j for j in jobs if j['voice'] in refs and j['id'] not in have]
    D = sorted({f'A person speaking in a {m[1]} way.' for m in M.values()})
    E = ears.describe(D); E = E / np.linalg.norm(E, axis=1, keepdims=True); mean = E.mean(0)
    T = ears.describe([j['desc'] for j in jobs]); T = T / np.linalg.norm(T, axis=1, keepdims=True) - mean
    for j, t in zip(jobs, T): j['tvec'] = [round(float(x), 3) for x in t]
    json.dump(jobs, open(f'{q}/{ph}.tmp', 'w')); os.replace(f'{q}/{ph}.tmp', f'{q}/jobs/{ph}.json')
    print(len(jobs), 'jobs,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min')
