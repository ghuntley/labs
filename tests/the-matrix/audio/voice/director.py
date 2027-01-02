"""Turn a line's emo, int and dir into Drama 3 prompts and scoring targets.

  python director.py queue --lines DIR --queue Q --phase NAME [--only ch,..] [--who w,..] [--ids ch/id,..] [--salt N]
  python director.py schedule --lines DIR --queue Q [--upto N]     first pass, most important chapters first
  python director.py show --lines DIR [--only ch]
"""
import argparse, glob, json, os, re, zlib
import numpy as np
import score as S, text as T
from cast import CAST
from notes import NOTES

HERE = os.path.dirname(os.path.abspath(__file__))

# emo: (mild, normal, strong, description for text-audio matching)
STYLE = {
 'neutral':    ('plain and casual', 'natural, conversational', 'natural and direct', 'speaking in a plain, natural, conversational way'),
 'calm':       ('relaxed', 'calm and steady', 'deeply calm and composed', 'speaking calmly and steadily, relaxed and composed'),
 'warm':       ('friendly', 'warm and kind', 'deeply warm and affectionate', 'speaking warmly and kindly with a gentle smile'),
 'tender':     ('gentle', 'tender and soft', 'achingly tender and intimate', 'speaking tenderly and softly, intimate and loving'),
 'amused':     ('faintly amused', 'amused', 'openly amused', 'speaking with amusement, smiling, lightly laughing'),
 'joking':     ('lightly joking', 'joking playfully', 'joking with gleeful humour', 'joking playfully, cheeky and humorous'),
 'smug':       ('slightly smug', 'smug', 'openly smug and gloating', 'speaking smugly and condescendingly, self-satisfied'),
 'cold':       ('cool and detached', 'cold and detached', 'ice cold and unfeeling', 'speaking coldly and flatly, detached and emotionless'),
 'menacing':   ('quietly threatening', 'low and menacing', 'slow, chilling menace', 'speaking in a low, menacing, threatening voice'),
 'angry':      ('irritated', 'angry', 'seething with anger', 'speaking angrily, irritated and hostile'),
 'furious':    ('furious', 'furious, shouting in rage', 'furious and forceful', 'shouting in furious rage, screaming with anger'),
 'afraid':     ('uneasy and scared', 'frightened', 'badly frightened', 'speaking fearfully, scared and shaken'),
 'panicked':   ('panicky', 'panicking', 'panicked and breathless', 'panicking in terror, frantic and breathless'),
 'anxious':    ('a little uneasy', 'anxious', 'deeply anxious, on edge', 'speaking anxiously and nervously, worried and uneasy'),
 'sad':        ('wistful', 'sad and heavy', 'deeply sorrowful', 'speaking sadly, sorrowful and downcast'),
 'grieving':   ('grieving', 'grief-stricken, voice breaking', 'heartbroken with grief', 'grieving deeply, heartbroken, voice breaking with tears'),
 'desperate':  ('strained and pleading', 'desperate', 'utterly desperate', 'desperate and frantic, crying out in anguish'),
 'awed':       ('quietly amazed', 'in awe', 'overwhelmed with awe', 'speaking in awe and wonder, amazed and breathless'),
 'surprised':  ('mildly surprised', 'surprised', 'startled and astonished', 'startled and surprised, caught off guard'),
 'confused':   ('puzzled', 'confused', 'completely bewildered', 'confused and puzzled, unsure what is happening'),
 'determined': ('steady and resolved', 'determined', 'fiercely determined', 'speaking with firm determination and resolve'),
 'commanding': ('firm', 'commanding', 'forceful command', 'giving a firm, authoritative command'),
 'urgent':     ('pressing', 'urgent and tense', 'intensely urgent', 'speaking urgently and quickly under pressure'),
 'weary':      ('a little tired', 'tired and weary', 'utterly exhausted', 'tired and weary, exhausted and resigned'),
 'pained':     ('wincing', 'in pain, strained', 'in severe pain', 'groaning in pain, strained and hurt'),
 'disgusted':  ('distasteful', 'disgusted', 'deeply disgusted', 'speaking with disgust and revulsion'),
 'sarcastic':  ('dry and wry', 'dry and sarcastic', 'bitingly sarcastic', 'speaking sarcastically, dry and mocking'),
 'reverent':   ('respectful', 'reverent', 'with profound reverence', 'speaking with solemn reverence and deep conviction'),
 'whisper':    ('whispering softly', 'whispering', 'hushed whisper', 'whispering very quietly'),
 'shouting':   ('calling out loudly', 'shouting', 'shouting forcefully', 'shouting loudly at the top of the voice'),
 'triumphant': ('pleased and proud', 'triumphant', 'elated and triumphant', 'triumphant and elated, celebrating victory'),
 'pleading':   ('gently imploring', 'pleading', 'begging desperately', 'pleading and begging, vulnerable'),
}

# A standing colour for each lead, added when the line's own direction is thin.
MANNER = {'morpheus': 'deep and measured', 'smith': 'clipped and precise', 'trinity': 'cool and controlled', 'neo': 'understated',
          'cypher': 'sardonic', 'tank': 'upbeat', 'oracle': 'folksy', 'mouse': 'eager', 'brown': 'flat and clinical', 'jones': 'flat and toneless',
          'switch': 'terse', 'apoc': 'laconic', 'dozer': 'gruff', 'spoonboy': 'serene', 'rhineheart': 'pompous'}
MANNER_OK = {'morpheus': 'neutral calm commanding determined reverent', 'smith': 'neutral calm cold commanding smug', 'trinity': 'neutral calm cold determined',
             'neo': 'neutral calm', 'cypher': 'neutral calm amused smug sarcastic joking', 'tank': 'neutral calm warm amused joking', 'oracle': 'neutral calm warm amused',
             'mouse': 'neutral warm amused joking', 'brown': 'neutral calm cold', 'jones': 'neutral calm cold', 'switch': 'neutral calm cold', 'apoc': 'neutral calm',
             'dozer': 'neutral calm', 'spoonboy': 'neutral calm', 'rhineheart': 'neutral calm cold commanding smug'}
MANNER_OK = {w: set(e.split()) for w, e in MANNER_OK.items()}

# Cues in the free-text direction: (regex, profile shift, pace, gain dB)
CUES = [
 (r'\b(slow|slowly|slowing|slower|unhurried|measured|deliberate|drawn[- ]out|lingering|savou?r|relish|languid|each word|every word|each syllable|weigh|leisurely|luxuriat)', '', 0.9, 0),
 (r'\b(too fast|fast|faster|quick|quickly|rapid|rapidly|brisk|hurried|hurry|rushed|rushing|scrambl|tumbling|babbl|frantic|no time)', '', 1.08, 0),
 (r'\b(whisper|whispered|whispering|barely (audible|breathed|voiced|a murmur|a breath|more than a breath)|almost inaudible|inaudible|under (his|her|their) breath|faintest whisper|hissed|hiss\b)', 'whis1 aro-.4', 1, -2.5),
 (r'\b(hushed|murmur|mutter|quiet|quietly|quieter|soft|softly|softer|intimate|private|conspiratorial|lower|to (him|her)self|at (his|her) ear|close to (his|her) ear|inner voice|subdued)', 'aro-.4 harsh-.4', 1, -1.2),
 (r'\b(low|deep|grave|grim|heavy|ominous|booming|weighty|resonant)\b', 'low.5 dom.3', 0.97, 0),
 (r'\b(shout|yell|scream|roar|bellow|bark|full[- ](voice|throated|lunged)|top of (his|her) lungs|crying out|cry\b)', 'aro.8 attack.5', 1, 1.5),
 (r'\b(loud|louder|raised voice|calling|explosive|burst)', 'aro.5', 1, 1),
 (r'\b(flat|flatly|toneless|monotone|deadpan|mechanical|machine-like|clinical|impassive|numb|level voice|matter[- ]of[- ]fact|bored|indifferent)', 'expr-.8 detach.5', 1, 0),
 (r'\b(hesitan|hesitat|tentative|halting|faltering|stammer|fumbling|searching for|uncertain|unsure|awkward|guarded|wary|cautious)', 'hes.7', 0.96, 0),
 (r'\b(trembl|shaky|shaking|shaken|cracking|cracks|breaking|catching|tears|sob|choked|ragged|rattled)', 'distress.6 vuln.5', 1, 0),
 (r'\b(breathless|panting|gasping|out of breath|winded|breathing hard|sprint|running|hyperventilat)', 'breath1 aro.3', 1, 0),
 (r'\b(smil|grin|warm|kind|fond|affection|gentle|gently|tender|reassur|compassion|inviting|welcoming|caring|soothing|sympathetic)', 'val.5 cold-.5', 1, 0),
 (r'\b(laugh|chuckl|amused|playful|teasing|cheeky|giddy|delight|gleeful|exuberant|jok|goofy|comic|humou?r|mischiev)', 'amuse.6 hum.6', 1, 0),
 (r'\b(cruel|contempt|disdain|sneer|mock|scorn|condescend|withering|venom|disgust|revulsion|distaste|spits|spat)', 'contempt.7 disgust.4', 1, 0),
 (r'\b(needl|bitter|resent|sour|sardonic|cynical|sarcas|wry|dry|sceptic|skeptic|smirk|iron)', 'bitter.5', 1, 0),
 (r'\b(icy|ice|cold|coldly|colder|chilly|steely|steel)', 'cold.6', 1, 0),
 (r'\b(gritted|clenched|through (the|his|her) teeth|tight jaw|seething|fury|furious|rage|snarl|growl|guttural|fierce)', 'anger.6 harsh.5', 1, 0),
 (r'\b(irritat|annoy|exasperat|impatien|indignant|frustrat|testy|curt|sharp|displeasure)', 'irrit.6', 1, 0),
 (r'\b(firm|authorit|command|decisive|certain|absolute|final|resolute|resolved|conviction|unflinching|defiant|confident|confidence|assured)', 'hes-.5 dom.4', 1, 0),
 (r'\b(tired|weary|exhaust|drained|weak|faint|spent|resigned|dazed|groggy|waking|slurred|defeated|deflated)', 'tired.6 aro-.4', 0.96, -0.8),
 (r'\b(frighten|horrif|horror|terror|terrified|dread|scared|afraid|fear)', 'fear.6', 1, 0),
 (r'\b(stunned|incredulous|disbelief|disbelieving|astonish|startled|amazed|bewilder|baffled|thrown)', 'surprise.6', 1, 0),
 (r'\b(wonder|awe|awed|marvel|starstruck)', 'awe.6', 1, 0),
 (r'\b(proud|pride|satisf|pleased|gloat|cocky|swagger|bravado|grandiose)', 'pride.6', 1, 0),
 (r'\b(relief|relieved)', 'relief.8', 1, 0),
 (r'\b(wounded|heartbr|wistful|mourn|grief|sorrow|rueful|regret|apolog|guilt|ashamed|nostalgic)', 'sad.5', 1, 0),
 (r'\b(eager|excited|excitement|enthusias|ecstatic|elated|joy|thrill|overjoyed|hopeful)', 'hope.6 elation.5', 1, 0),
 (r'\b(curious|curiosity|probing|intrigued|interested)', 'interest.6', 1, 0),
 (r'\b(urgent|urgency|pressing|insistent|alarm|tense|strained|straining)', 'tens.5 aro.3', 1, 0),
 (r'\b(pleading|begging|implor|helpless)', 'helpless.6 dom-.4', 1, 0),
 (r'\b(embarrass|sheepish)', 'embarr.8', 1, 0),
 (r'\b(focus|concentrat)', 'focus.6', 1, 0),
 (r'\b(philosoph|reflect|thoughtful|contemplat)', 'think.6', 1, 0),
]
CUES = [(re.compile(p), S.parse(a), r, g) for p, a, r, g in CUES]

# Background noise and staging that the model might try to perform literally.
NOISE = re.compile(r"\s*\b(over|through|amid|despite|under|against|behind|above|cutting through|carry over)\s+(the\s+|a\s+)?(growing\s+|oncoming\s+|running\s+|automatic\s+|sudden\s+)?"
                   r"(gunfire|noise|music|bass|chaos|din|roar|alarms?|fire|rotor( noise| thunder)?|train|rumble of the train|engine noise|winch|flurry|smoke|crash of the door|"
                   r"tearing metal and alarms|pounding on the hull|sentinels|growing roar)( and running water| around her)?", re.I)
PHONE = re.compile(r"\s*\b(over|into|on|through)\s+(the |a |an |his |her |an old )?(phone|intercom|headset|radio|line|cellphone|cell phone|cell|receiver|old receiver)\b", re.I)
DROP = re.compile(r"^(the one iconic line|thunder outside|wind around them|alarm blaring|echoing shaft|wind rushing past|guns blazing|static and alarms behind him|"
                  r"then the trigger|then the line goes dead|which is worse|unheard by neo|his last word|the world obeys|the prophecy is coming true|muffled.*)$", re.I)


def clean(d):
    d = d.replace('’', "'").replace('“', '"').replace('”', '"')
    d = NOISE.sub('', d); d = PHONE.sub('', d)
    d = re.sub(r'\bMuffled\b( through the door)?,?\s*', '', d, flags=re.I)
    out = []
    for sent in re.split(r'(?<=[.;])\s+', d):
        bits = [b.strip(' .;') for b in sent.split(',')]
        bits = [b for b in bits if b and not DROP.match(b)]
        if bits: out.append(', '.join(bits))
    return '. '.join(out)


def low(d):
    return d[:1].lower() + d[1:] if d and not re.match(r"(Neo|Morpheus|Trinity|Smith|Tank|I)\b", d) else d


def find(text, w, nth=0):
    w = w.strip(' .?!,').lower()
    if not w: return None
    hits = list(re.finditer(r"(?<![\w'])" + re.escape(w) + r'(?!\w)', text.lower()))
    if not hits and len(w) > 3: hits = list(re.finditer(r'(?<!\w)' + re.escape(w[:max(3, len(w) - 2)]) + r'\w*', text.lower()))
    if not hits: return None
    m = hits[min(nth, len(hits) - 1)]
    return m.start(), m.end()


def mark(text, d):
    """Insert emphasis spans and pauses named in the direction. -> marked text, added seconds."""
    dl = d.lower(); ins = []; extra = 0.0
    for m in re.finditer(r'(second\s+)?["“]([^"”]{1,40})["”]', d):
        w = find(text, m.group(2), 1 if m.group(1) else 0)
        if not w: continue
        before = dl[max(0, m.start() - 40):m.start()]; after = dl[m.end():m.end() + 20]
        if re.search(r'(pause|beat) before( the)?( second)?\s*$', before): ins.append((w[0], w[0], '[pause] ')); extra += 0.5
        elif re.search(r'land alone', after): ins.append((w[0], w[0], '[pause] ')); ins.append((w[0], w[1], 'emphasis')); extra += 0.5
        elif re.search(r'slow', before): ins.append((w[0], w[1], 'emphasis')); extra += 0.2
        elif re.search(r'hard', before): ins.append((w[0], w[1], 'forceful'))
        elif re.search(r'exhale', after): ins.append((w[0], w[1], 'soft'))
        elif re.search(r'irony|incredulous', before): ins.append((w[0], w[1], 'stress'))
        else: ins.append((w[0], w[1], 'emphasis'))
    last = re.search(r"[\w'-]+(?=[.?!]*$)", text)
    if last and re.search(r'(stress|emphasi|lean|weight|land|hit)\w*\s+(on\s+)?the (last|final) word', dl): ins.append((last.start(), last.end(), 'emphasis'))
    if last and re.search(r'(let the name land|on the name|on the surname|savou?ring the (name|surname)|spits the name)', dl):
        nm = [m for m in re.finditer(r'(?<=\s)[A-Z][a-z]+', text)]
        if nm: ins.append((nm[-1].start(), nm[-1].end(), 'emphasis'))
    br = [m.end() for m in re.finditer(r'(?<![A-Z]\.[A-Z])[.?!;:]\s+(?=\S)', text)]
    if not any(i[2] == '[pause] ' for i in ins) and br and re.search(r'\b(pause|pauses|beat|beats)\b', dl) and not re.search(r'after a (beat|pause|long)|before speaking|half-beat|too fast', dl):
        if re.search(r'per beat|separate beats|long pauses', dl): ps = br
        elif re.search(r'before the (last|final)', dl): ps = br[-1:]
        else: ps = br[:1]
        for p in ps: ins.append((p, p, '[pause] ')); extra += 0.5
    if re.search(r'naming each|each (clause|phrase)|every clause', dl) and not ins:
        for p in br[:3]: ins.append((p, p, '[short pause] ')); extra += 0.3
    out, pos = text, len(text) + 1
    for a, b, tag in sorted(ins, key=lambda i: (-i[0], -i[1])):
        if b > pos: continue
        out = out[:a] + (tag if a == b else f'<{tag}>{out[a:b]}</{tag}>') + out[b:]
        pos = a
    return out, extra


def event(dl, emo):
    """A vocal event the direction asks for before the words."""
    if re.search(r'laughter first|bark of laughter', dl): return '[laughs]', 0.8
    if re.search(r'^(a )?(short, )?(rueful |shaky |bitter )?laugh|laugh of relief', dl): return '[small laugh]', 0.6
    if re.search(r'^(exhale|long exhale|one breath out|after a long breath)|after a deep breath|^(a )?breath and', dl): return '[exhales]', 0.6
    if re.search(r'\bsigh', dl): return '[sighs]', 0.7
    if re.search(r'coughing', dl) and 'neo\'s coughing' not in dl: return '[coughs]', 0.7
    if re.search(r'inhaling', dl): return '[inhales]', 0.5
    if re.search(r'groaning', dl): return '[groans]', 0.6
    return '', 0.0


def level(i): return 0 if i < 0.5 else 1 if i < 0.85 else 2


def plan(l):
    emo = l.get('emo') if l.get('emo') in STYLE else 'neutral'
    i = float(l.get('int', 0.6)); d = l.get('dir') or ''; dl = d.lower(); who = l['who']; c = CAST[who]
    note = NOTES.get(f"{l.get('ch')}/{l.get('id')}", {})
    if isinstance(note, str): note = {'say': note}
    prof_s, pace, gain, st = S.P[emo]
    k = 0.5 + 0.75 * i
    prof = {a: v * k for a, v in S.parse(prof_s).items()}
    pace = 1 + (pace - 1) * k; gain *= k; st *= k
    dq = re.sub(r'"[^"]*"', ' ', dl)
    dq = re.sub(r"\b(not|no|without|never|isn't|nor)\s+(even\s+)?(raising|raise|shouting|loud|gloating|hurry|rushing|out of breath|winded|panic\w*|smiling|effort|laughing|anger|angry|fear\w*|warmth|bravado|a threat)\b", ' ', dq)
    for p, a, r, g in CUES:
        if p.search(dq):
            for key, v in a.items(): prof[key] = prof.get(key, 0) + v
            pace *= r; gain += g
    prof.update(S.parse(note.get('prof', '')))
    prof = {a: round(float(np.clip(v, -2, 2)), 2) for a, v in prof.items() if abs(v) >= 0.2}
    text = T.spoken(l['text'])
    nw = len(T.canon(text))
    whis = emo == 'whisper' or prof.get('whis', 0) >= 1
    style = STYLE[emo][level(i)]
    if whis and emo != 'whisper': style = 'whispering'
    cd = clean(d)
    # ---- prompt variants
    marked, extra = mark(text, d)
    ev, evx = event(dl, emo)
    if note.get('ev') is not None: ev = note['ev']; evx = 0.6 if ev else 0
    if 'say' in note: marked = note['say']; extra = 0.5 * marked.count('pause]') + 0.6 * len(re.findall(r'\[(laughs|sighs|exhales|coughs|groans|small laugh|chuckles|inhales|sobs)', marked))
    body = (ev + ' ' + marked).strip() if 'say' not in note else marked
    if 'say' in note: evx = 0
    # staging about single words and pauses is carried by the markup
    bits = [low(x) for s_ in cd.split('. ') for x in s_.split(', ')]
    if extra or marked != text: bits = [b for b in bits if not re.search(r'"|\b(pause|beat|last word|final word)\b', b, re.I)] or bits
    if ev: bits = [b for b in bits if not re.fullmatch(r'(an? )?(long )?(exhale|sigh|sighs|exhales)', b, re.I)] or bits
    brief = ', '.join(bits).replace('"', '')
    if note.get('dir'): brief = note['dir']
    words = len(brief.split())
    has_emo = emo[:5] in brief.lower()
    if emo == 'shouting' and re.search(r'shout|yell|roar|bark|bellow|scream', brief.lower()): has_emo = True
    own = bool(note.get('dir')) or has_emo
    lead_in = brief if own and brief else f'{style}, {brief}' if brief else style
    if len(lead_in) > 60 and not own and ',' in style: lead_in = f"{style.split(',')[0]}, {brief}"
    if emo in MANNER_OK.get(who, ()) and not whis and words <= 2 and not note.get('dir'): lead_in += f', {MANNER[who]}'
    p1 = f'[{lead_in}] {body}'
    if ev and 'say' not in note: p1 = f'{ev} [{lead_in}] {marked}'
    # second reading: the full director's note
    full = (note.get('dir') or cd or style).rstrip('.')
    full = full[:1].upper() + full[1:]
    p2 = f"Direction: {full if own or full.lower() == style else style[:1].upper() + style[1:] + '. ' + full}.\nLine: {body}"
    if 'say' in note:
        p1 = marked
        m = re.match(r'\[([^\]]+)\]\s*(.*)', marked)
        if m and not re.search(r'\[(?!pause|short pause)', m.group(2)): p2 = f'Direction: {m.group(1)[:1].upper() + m.group(1)[1:]}.\nLine: {m.group(2)}'
        else: p2 = marked
    strong = 'whispering' if whis else STYLE[emo][min(2, level(i) + 1)]
    alt = T.spoken(l['text'], alt=True)
    p3 = f'[{strong}] {alt}'
    if whis: p3 = f'[whispering] <whisper>{alt}</whisper>'
    elif emo in ('shouting', 'furious') and nw <= 6: p3 = f'[{strong}] <forceful>{alt}</forceful>'
    p4 = f"[{'whispering' if whis else STYLE[emo][1]}] {alt}"
    # fallback after a failed take: for hot lines usually a shriek or a lost voice, so pull back
    fb = p3
    if emo in S.HOT and not whis: fb = f'[{STYLE[emo][0]}, grounded] {alt}'
    elif emo in ('afraid', 'pained', 'grieving', 'pleading', 'surprised') and not whis: fb = f'[{STYLE[emo][0]}] {alt}'
    # a plainer, stronger reading that keeps the markup
    p5 = f'[{strong}] {body}' if 'say' not in note else re.sub(r'^\[[^\]]+\]', f'[{strong}]', marked) if not re.match(r'\[(exhales|coughs|inhales|groans|laughs|sighs)\]', marked) else f'[{strong}] {marked}'
    exp = len(text) / (c['rate'] * 1.08 * pace) + 0.25 * len(re.findall(r'[.?!]\s', text)) + 0.4 * text.count('...') + extra + evx
    exp = max(1.0 if emo in S.RAW else 0.7, exp + 0.15)
    return dict(emo=emo, int=i, prof=prof, want=text, nw=nw, exp=round(exp, 2), gain=round(float(np.clip(gain, -6, 4)), 1), st=round(st, 1),
                whis=bool(whis), raw=bool(emo in S.RAW or evx or re.search(r'\[(laughs|sighs|exhales|coughs|groans|small laugh|chuckles|inhales|sobs)', marked) or re.search(r'chok|strangl|cough|scream|roar|cry|sob|tears|strain|hoarse|yell', dl)),
                live=emo not in ('cold', 'neutral', 'weary', 'sad', 'whisper') and who not in ('brown', 'jones', 'system'),
                gap=1.8 if extra or '...' in text or emo in ('grieving', 'pained', 'sad') else 1.3,
                desc=f"A person {STYLE[emo][3]}. {cd}.", prompts=[p1, p2, p5, p3, p1, p4, p4, fb])


KEY = {'grieving', 'furious', 'tender', 'reverent', 'triumphant', 'menacing', 'desperate', 'panicked', 'angry', 'pleading', 'sad', 'pained'}


def importance(l):
    """How much an extra take of this line is worth."""
    i = float(l.get('int', 0.6)); n = NOTES.get(f"{l.get('ch')}/{l.get('id')}")
    if l.get('ch') == 'barks': return 0.0
    return round(i + 0.3 * bool(CAST[l['who']].get('lead')) + 0.25 * (l.get('emo') in KEY) + (0.4 if isinstance(n, str) else 0.15 if n else 0) - 0.5 * (l.get('emo') == 'neutral'), 2)


# Which prompt variants each pass tries, in order. Pass 0 records one good take of every line.
PASSES = [[(0, {}), (1, {'temperature': 0.9}), (7, {'temperature': 0.85}), (5, {'temperature': 0.8, 'top_p': 0.85}), (6, {'temperature': 0.7, 'top_p': 0.8})],
          [(1, {}), (2, {'temperature': 0.9}), (5, {'temperature': 0.8})],
          [(2, {}), (4, {'temperature': 0.9}), (5, {'temperature': 0.8})],
          [(3, {}), (1, {'temperature': 0.85}), (6, {'temperature': 0.75})]]


def job(l, salt=0, more=0):
    p = plan(l); k = T.key(l)
    seed = zlib.crc32(k.encode()) % 100000 + salt * 1000
    prompts = p.pop('prompts')
    takes = [{'text': prompts[v], 'seed': seed + n * 7, 'v': v, **({'opt': o} if o else {})} for n, (v, o) in enumerate(PASSES[salt % len(PASSES)])]
    return {'id': k, 'voice': l['who'], 'line': {q: l.get(q) for q in ('ch', 'id', 'who', 'text', 'emo', 'int', 'dir')}, **p,
            'cap': round(min(30, p['exp'] * 2.4 + 3), 1), 'takes': takes, 'min': 1 + more, 'max': 1 + more}


_J = []


def embed(jobs):
    import judge as J
    if not _J:
        j = J.Judge(); _J.extend([j, j.clap_text([f'A person {s[3]}.' for s in STYLE.values()]).mean(0)])
    j, mu = _J
    for a in range(0, len(jobs), 32):
        chunk = jobs[a:a + 32]
        for jb, v in zip(chunk, j.clap_text([c['desc'] for c in chunk])):
            v = v - mu; jb['tvec'] = [round(float(x), 4) for x in v / (np.linalg.norm(v) + 1e-9)]


def groups(jobs, size=14):
    """Runs of one voice, so a worker keeps its reference loaded. The voice with most to say goes first."""
    tot = {}
    for j in jobs: tot[j['voice']] = tot.get(j['voice'], 0) + j['exp']
    jobs.sort(key=lambda j: (-tot[j['voice']], j['voice'], T.CHAPTERS.index(j['line']['ch']) if j['line']['ch'] in T.CHAPTERS else 99))
    n, cnt = {}, {}
    for j in jobs: cnt[j['voice']] = cnt.get(j['voice'], 0) + 1
    for j in jobs:
        v = j['voice']; c = n.get(v, 0); n[v] = c + 1
        per = -(-cnt[v] // -(-cnt[v] // size))
        j['grp'] = f'{v}{c // per}'
    return jobs


def publish(q, phase, jobs):
    embed(jobs); groups(jobs)
    os.makedirs(f'{q}/jobs', exist_ok=True)
    tmp = f'{q}/jobs/.{phase}.tmp'; json.dump(jobs, open(tmp, 'w'), separators=(',', ':')); os.replace(tmp, f'{q}/jobs/{phase}.json')
    print(f"{len(jobs)} lines queued in {phase}, about {sum(j['exp'] * j['min'] for j in jobs) / 60:.0f} min of audio", flush=True)


def publish_refs(q):
    import soundfile as sf
    src = os.path.join(HERE, 'voices'); meta = json.load(open(f'{src}/cast.json'))
    os.makedirs(f'{q}/refs', exist_ok=True)
    for w in meta:
        dst = f'{q}/refs/{w}.wav'
        if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(f'{src}/{w}.flac'):
            x, sr = sf.read(f'{src}/{w}.flac'); sf.write(dst, x, sr, subtype='PCM_16')
    json.dump(meta, open(f'{q}/refs/.refs.tmp', 'w')); os.replace(f'{q}/refs/.refs.tmp', f'{q}/refs/refs.json')
    return meta


def done(q):
    return {os.path.basename(f)[:-4] for f in glob.glob(f'{q}/out/*/*.zip')} | {j['id'] for f in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(f))}


# Render order for the first pass: the opening, then the scenes that carry the story.
ORDER = ['trace', 'red-pill rooftops', 'white-rabbit interrogation', 'the-one subway', 'construct unplugged', 'plan oracle', 'dojo metacortex',
         'cypher bullet-time', 'flight helicopter adams-street', 'neb jump red-dress sentinel pod', 'back-in ambush walls lobby chase fire-escape', 'barks']


def schedule(q, L, upto=99):
    """Queue the first pass for every cast voice, in ORDER. Safe to rerun as more voices are cast."""
    meta = publish_refs(q); seen = done(q)
    for n, cs in enumerate(ORDER[:upto]):
        jobs = []
        for l in L:
            k = T.key(l)
            if l['ch'] in cs.split() and k not in seen and l['who'] in meta: seen.add(k); jobs.append(job(l))
        if not jobs: continue
        base = name = f"b{n:02d}-{cs.split()[0]}"; i = 0
        while os.path.exists(f'{q}/jobs/{name}.json'): i += 1; name = f'{base}_{i}'
        publish(q, name, jobs)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('--lines', required=True); ap.add_argument('--queue'); ap.add_argument('--phase', default='main')
    ap.add_argument('--only', default=''); ap.add_argument('--who', default=''); ap.add_argument('--ids', default='')
    ap.add_argument('--salt', type=int, default=0); ap.add_argument('--more', type=int, default=0)
    ap.add_argument('--upto', type=int, default=99)
    a = ap.parse_args()
    L = T.load_lines(a.lines)
    if a.only: L = [l for l in L if l['ch'] in a.only.split(',')]
    if a.who: L = [l for l in L if l['who'] in a.who.split(',')]
    if a.ids: L = [l for l in L if f"{l['ch']}/{l['id']}" in a.ids.split(',')]
    if a.cmd == 'show':
        tot = n = 0
        for l in L:
            j = job(l); tot += j['exp'] * j['min']; n += j['min']
            print(f"{l['ch']}/{l['id']} {l['who']} {importance(l)} {j['exp']}s {j['takes'][0]['text']}\n      {j['takes'][1]['text']!r}")
        print(len(L), 'lines', n, 'takes', round(tot), 's'); return
    if a.cmd == 'schedule': return schedule(a.queue, L, a.upto)
    meta = publish_refs(a.queue)
    seen = set() if a.salt else done(a.queue); jobs = []
    for l in L:
        k = T.key(l)
        if k in seen or l['who'] not in meta: continue
        seen.add(k); jobs.append(job(l, a.salt, a.more))
    publish(a.queue, a.phase, jobs)


if __name__ == '__main__':
    main()
