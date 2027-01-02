"""Who speaks each line, in which voice, through which channel, and how it is pronounced."""
import re

ALIAS = {'Pilot': 'Tevik', 'Habitat': 'Eliza', 'Gunman': 'Soldier', 'Scientist': 'Crew', 'Engineer': 'Crew',
         'Knight': 'Local', 'Citizen': 'Terata', 'Whisper': 'Kern'}
RADIO = {'5.6': 'Peer', '7.1': 'Portia', '7.7': 'Soldier'}
SPIDERS = {'Portia', 'Bianca', 'Fabian', 'Viola', 'Male', 'Chief', 'Local', 'Peer'}
HUMAN_SETS = {'comms', 'shuttle', 'crash'}

# How far each role's delivery ranges, and its natural pace.
RANGE = {'Narrator': 0.8, 'Vitas': 0.6, 'Eliza': 0.5, 'Hub': 0.4, 'Welcomer': 0.7}
PACE = {'Narrator': 0.92, 'Lain': 1.04, 'Fabian': 1.04, 'Chief': 0.92, 'LainOld': 0.95, 'LainCrone': 0.9, 'GuyenOld': 0.9, 'KarstOld': 0.97}
# A standing note folded into every direction for a role.
MANNER = {'LainCrone': 'elderly voice', 'GuyenOld': 'frail old voice'}
# The narrator's natural delivery is unhurried, so most narration asks for a livelier pace.
BRISK = {'Narrator': 'brisk pace'}
UNHURRIED = {'sad', 'weary', 'tender', 'title'}


def chapter(c):
    a, b = c.split('.')
    return int(a), int(b)


def role(line):
    """Returns (voice, channel effect)."""
    who, ch, where, kind = line['who'], chapter(line['ch']), line['set'], line['kind']
    r = RADIO[line['ch']] if who == 'Radio' else ALIAS.get(who, who or 'Narrator')
    if who == 'Engineer' and line['ch'] == '6.2':
        r = 'Welcomer'
    fx = ''
    if r == 'Lain':
        r = 'LainCrone' if ch >= (7, 1) else 'LainOld' if ch >= (5, 1) else r
        if line['ch'] == '4.5' or (line['ch'] == '7.7' and where == 'hull') or (line['ch'] == '3.5' and where == 'corridor') or (line['ch'] == '7.5' and where == 'orbit'):
            fx = 'comms'
    elif r == 'Guyen':
        if ch >= (5, 1):
            r, fx = 'GuyenOld', 'hall'
        if line['ch'] == '3.1':
            fx = 'comms'
    elif r == 'Karst':
        if ch >= (5, 1):
            r = 'KarstOld'
        if line['ch'] == '3.5' or where == 'hull' or (line['ch'] in ('7.7', '7.9') and where == 'comms'):
            fx = 'comms'
    elif r == 'Vitas':
        if (line['ch'] == '7.9' and kind == 'task') or line['ch'] == '7.7':
            fx = 'comms'
    elif r == 'Alpash' and (where in ('orbit', 'hull') or line['ch'] == '7.9'):
        fx = 'comms'
    elif r == 'Kern':
        if who == 'Whisper':
            fx = 'whisper'
        elif ch[0] > 1 and line['ch'] != '4.9':
            fx = 'kern' if where in HUMAN_SETS else 'mind'
    elif r in ('Eliza', 'Hub'):
        fx = 'machine'
    elif r == 'Sering':
        fx = 'comms'
    elif r == 'Soldier' and ch >= (7, 1):
        fx = 'comms'
    elif r in ('Nessel', 'Tevik') and line['ch'] == '3.9' and kind == 'task':
        fx = 'comms'
    if who == 'Radio' or (r == 'Bianca' and line['ch'] in ('6.6', '7.6')):
        fx = 'radio'
    if (r in SPIDERS or who == 'Citizen') and not fx:
        fx = 'silk'
    return r, fx


SAY = {
    r'\bMr\b': 'Mister', r'\bAI\b': 'A.I.', r'\bID\b': 'I.D.', r'\bHUD\b': 'H.U.D.', r'\bBrin 2\b': 'Brin Two', r'\b9\b': 'nine',
    r'Imperial C\b': 'Imperial See', r'zero-G\b': 'zero gee', r'taut V\b': 'taut vee', r'protégé': 'protayzhay',
    r'\bVrie\b': 'Vree', r'\bGil\b': 'Gill', r'\bIsa\b': 'Eesa', r'\bAilen\b': 'Aylen',
    r'\bScytodes pallida\b': 'Sytodeez pallida', r'\bScytodes\b': 'Sytodeez', r'\bPaussid\b': 'Pawsid',
    r'\bNon Ultra Natura\b': 'Non Ooltra Natoora', r'\bVitas\b': 'Veetas', r'\bScoles\b': 'Skoles',
    r'\bRe-plot\b': 'Replot', r'\bre-weave\b': 'reweave', r'\bnear-Imperial\b': 'near Imperial',
    r'\bDulce et Decorum Est\b': 'Doolchay et Decorum Est', r'\bEx Machina\b': 'Ex Mackina',
    r'\bYou are Mine\b': 'You are mine',
}

# Kern's broken stream of thought, punctuated so that it can be performed.
WHISPER = {
    "so cold so very long waiting why won't they come Eliza why won't you answer me": "So cold... so very long... waiting. Why won't they come? Eliza, why won't you answer me?",
    'what are you doing in my mind Eliza has stolen my mind': 'What are you doing in my mind? Eliza has stolen my mind!',
    "is it Sering's Earth or my Earth let me out": "Is it Sering's Earth, or my Earth? Let me out!",
    'please please please please': 'Please, please, please, please!',
    'the monkeys are back vermin leaving the sinking ship': 'The monkeys are back. Vermin, leaving the sinking ship.',
    'my monkeys are silent and all you are is my broken reflection': 'My monkeys are silent, and all you are is my broken reflection.',
    'give me back my voice let me destroy them': 'Give me back my voice! Let me destroy them!',
    "where are my monkeys so cold I can't see": "Where are my monkeys? So cold... I can't see.",
    'You are not human. Why won\'t my eyes open where have my eyes gone where have they gone': "You are not human. Why won't my eyes open? Where have my eyes gone? Where have they gone?",
}


def spoken_text(line):
    t = line['text']
    if line['kind'] == 'card':
        title, _, blurb = t.partition('. ')
        t = f'{title}. [pause] {blurb}'
    t = WHISPER.get(t, t)
    for a, b in SAY.items():
        t = re.sub(a, b, t)
    t = t.replace('"', '')
    t = re.sub(r'—\?$', '?', t)
    t = re.sub(r'—$', '...', t)
    t = t.replace('—', ', ')
    t = re.sub(r'\b\w+(?:-\w+){2,}\b', lambda m: m.group().replace('-', ' '), t)
    return t
