"""What each direction in d1..d5.txt should sound like. direct.py puts it into words for
Fish Audio Drama 3; the ZONOS3-Mini doses here shape the reference clips (refs.py).

  aro, val  wanted shift in arousal and valence from the speaker's plain reading
  cls       emotion classes that count as landing the line
  rate      multiplier on the speaker's pace
  db        loudness offset in the final mix
  hot       1 for forceful readings, where likeness and polish are judged more gently
"""
import json, os

EMB = {'angry': 'angry', 'sad': 'sad', 'happy': 'happy', 'fear': 'fearful', 'scorn': 'disgusted', 'awe': 'surprised',
       'rng': 'pitch_range', 'pit': 'pitch', 'auth': 'authoritative', 'soft': 'soft', 'deep': 'deep'}
HID = {'pos': 'mood.valence', 'exc': 'mood.arousal', 'dom': 'mood.dominance', 'art': 'mood.articulation',
       'live': 'expressive.expressive', 'hes': 'disfluency.disfluent', 'chat': 'delivery.conversational',
       'hush': 'delivery.whisper', 'loud': 'delivery.loud'}
FEEL = {'angry', 'sad', 'happy', 'fearful', 'disgusted', 'surprised'}


def M(say, aro=0.0, val=0.0, cls='', rate=1.0, db=0.0, hot=0, **k):
    emb, hid = {}, {}
    for a, v in k.items():
        if a in EMB: emb[EMB[a]] = v
        elif a in HID: hid[HID[a]] = v
        else: hid['emotions.' + a[2:]] = v
    return dict(say=say, aro=aro, val=val, cls=cls.split(), rate=rate, db=db, hot=hot, emb=emb, hid=hid)


MOODS = {
    # the storyteller
    'tell':    M('Engaging storyteller, warm and expressive.', 0.03, 0.02, rng=0.8, happy=0.4, live=3, e_interested=0.6),
    'lore':    M('A curious aside from the Encyclopedia, clear and companionable.', 0.02, 0.02, rate=1.02, db=-0.5, rng=0.6, happy=0.4, live=2.5),
    'guide':   M('Inviting and clear, leading the listener onward.', 0.05, 0.05, 'happy neutral', rng=0.8, happy=1.0, e_interested=1.0, live=2.5),
    'title':   M('Stately, cinematic gravity.', 0.02, 0.0, rate=0.9, db=0.5, auth=2.0, deep=1.0, dom=2.0, art=1.5, e_proud=1.0),
    'epic':    M('Grand cinematic weight, building to a powerful close.', 0.14, 0.02, 'angry happy surprised', 0.94, 1.5, 1, auth=2.5, deep=1.0, angry=0.8, happy=1.2, rng=0.8, dom=2.0, exc=1.0, e_proud=1.2),
    'wonder':  M('Hushed wonder and awe.', 0.06, 0.08, 'surprised happy', 0.93, -0.5, awe=2.0, happy=1.0, rng=0.8, pos=1.2, e_surprised=0.6),
    'grave':   M('Grave and solemn, low and measured.', -0.05, -0.1, 'sad angry neutral', 0.93, 0, sad=1.4, angry=0.4, auth=1.5, dom=1.5, pos=-1.5, art=1.2),
    'ominous': M('Low, ominous foreboding.', -0.05, -0.14, 'sad fearful angry', 0.91, -0.5, fear=1.4, sad=1.8, happy=-1.0, pos=-2.0, dom=1.0, hush=0.4),
    'tense':   M('Suspense and tension, danger close by.', 0.1, -0.1, 'fearful angry sad', 1.04, 0, fear=1.6, angry=0.5, happy=-0.8, pos=-1.5, exc=0.8),
    'hush':    M('Soft and intimate, sharing a secret.', -0.1, 0.0, '', 0.94, -2.5, soft=2.0, awe=0.5, hush=0.9, exc=-1.0),
    'muse':    M('Thoughtful and reflective.', -0.04, 0.0, '', 0.95, -0.5, rng=0.6, sad=0.5, e_serene=1.5, art=0.8),
    # light
    'wry':     M('Dry, wry amusement with a knowing smile.', 0.05, 0.07, 'happy', 1.0, 0, happy=1.8, scorn=0.3, rng=1.0, pos=1.2, dom=1.0, chat=1.2),
    'joke':    M('A playful joke, with a grin in the voice.', 0.14, 0.13, 'happy', 1.03, 0.5, 1, happy=3.0, rng=1.0, pos=2.0, e_happy=1.0, live=2.5),
    'laugh':   M('Thoroughly amused and delighted.', 0.2, 0.15, 'happy', 1.04, 1.0, 1, happy=3.5, rng=1.0, pos=2.5, e_happy=1.5, live=3),
    'joy':     M('Overjoyed and excited.', 0.24, 0.16, 'happy', 1.08, 1.5, 1, happy=3.2, awe=0.6, pos=2.5, exc=1.0, e_happy=1.4),
    'triumph': M('Triumphant and exultant.', 0.2, 0.12, 'happy', 1.0, 1.5, 1, happy=2.6, angry=0.5, auth=1.5, dom=1.8, exc=1.0, e_proud=1.5, loud=0.5),
    'warm':    M('Warm and kind, with a gentle smile.', 0.03, 0.1, 'happy', 0.98, 0, happy=1.7, soft=0.8, pos=2.0, e_content=1.2),
    'eager':   M('Eager and enthusiastic.', 0.16, 0.12, 'happy surprised', 1.1, 0.5, 1, happy=2.2, awe=1.0, rng=0.8, exc=1.0, e_interested=1.2),
    'smug':    M('Smug and self-satisfied.', 0.07, 0.07, 'happy', 0.97, 0.5, happy=1.8, scorn=0.5, rng=0.8, auth=1.0, dom=2.0, e_proud=1.5),
    'sly':     M('Sly and insinuating, hinting at more than is said.', 0.04, 0.05, 'happy', 0.95, -0.5, happy=1.5, rng=1.0, dom=1.5, e_proud=0.8, e_desirous=0.8),
    'pomp':    M('Pompous and self-important.', 0.08, 0.05, 'happy', 0.95, 0.5, happy=1.5, rng=1.0, auth=1.5, dom=2.0, art=1.5, e_proud=2.0),
    # inquiry and resolve
    'ask':     M('Genuine curiosity.', 0.06, 0.03, '', 1.0, 0, awe=0.9, happy=0.5, rng=1.0, e_interested=1.4, live=2.5),
    'probe':   M('Pointed, suspicious questioning.', 0.07, -0.06, 'angry disgusted neutral', 0.98, 0, angry=0.8, scorn=0.8, rng=0.8, dom=1.8, pos=-1.2),
    'calm':    M('Calm, quiet confidence.', -0.03, 0.02, '', 0.97, 0, rng=0.4, happy=0.5, auth=1.0, e_serene=1.5, dom=1.0),
    'firm':    M('Firm and decisive.', 0.1, -0.04, 'angry', 0.99, 0.5, angry=1.1, auth=2.0, dom=2.2, art=1.0),
    'command': M('A sharp, commanding order.', 0.18, -0.06, 'angry', 1.02, 1.5, 1, angry=1.6, auth=2.0, dom=2.5, e_angry=0.8, loud=1.0),
    'passion': M('Passionate conviction and rising intensity.', 0.2, -0.04, 'angry happy', 1.05, 1.5, 1, angry=1.5, happy=0.8, rng=1.0, exc=1.0, dom=1.5, e_proud=1.0),
    'rite':    M('Solemn, ceremonial incantation.', 0.1, -0.05, '', 0.88, 1.0, 1, angry=1.0, auth=2.5, deep=1.5, dom=3.0, art=1.5, loud=1.0),
    # edge
    'irked':   M('Irritated and impatient.', 0.14, -0.1, 'angry disgusted', 1.06, 0.5, angry=1.5, scorn=0.8, happy=-0.8, pos=-1.5),
    'angry':   M('Angry and indignant.', 0.26, -0.15, 'angry', 1.07, 2.0, 1, angry=2.4, happy=-0.8, pos=-2.0, e_angry=1.2),
    'rage':    M('Furious, explosive rage.', 0.32, -0.18, 'angry', 1.1, 3.0, 1, angry=2.8, pit=-0.5, happy=-1.0, pos=-2.0, e_angry=1.8, loud=0.8),
    'menace':  M('Cold, controlled menace.', 0.08, -0.13, 'angry disgusted', 0.9, 0, angry=1.6, scorn=0.8, happy=-1.0, deep=1.5, dom=2.5, pos=-2.0),
    'cold':    M('Cold and dismissive.', 0.0, -0.12, 'angry disgusted neutral', 0.96, 0, angry=1.0, scorn=0.8, happy=-0.8, rng=-0.4, dom=2.0, pos=-2.0),
    'scorn':   M('Scorn and contempt.', 0.13, -0.1, 'disgusted angry', 1.0, 0.5, 1, scorn=2.4, angry=0.8, happy=-0.6, rng=0.6, dom=1.8, pos=-2.0, e_disgusted=1.2),
    # alarm
    'shock':   M('Shocked and astonished.', 0.2, 0.0, 'surprised happy fearful', 1.05, 1.5, 1, awe=3.0, rng=1.0, exc=1.0, e_surprised=1.4),
    'urgent':  M('Urgent and alarmed.', 0.2, -0.08, 'fearful angry surprised', 1.14, 1.0, 1, fear=1.5, angry=1.0, exc=1.2, e_distressed=1.0),
    'worry':   M('Worried and uneasy.', 0.08, -0.1, 'fearful sad', 1.03, -0.5, fear=1.8, sad=0.8, happy=-0.8, dom=-1.5, hes=2.5, pos=-1.2),
    'fear':    M('Frightened and desperate.', 0.22, -0.15, 'fearful sad surprised', 1.1, 1.0, 1, fear=2.8, sad=0.6, happy=-1.0, dom=-2.0, e_scared=4, hes=2.5),
    # sorrow
    'sad':     M('Deeply sad and heavy-hearted.', -0.14, -0.15, 'sad', 0.9, -1.0, sad=3.2, happy=-0.8, pos=-2.0, e_sad=3.5),
    'sigh':    M('Weary and resigned.', -0.11, -0.08, 'sad', 0.92, -1.0, sad=2.2, rng=-0.3, exc=-1.5, e_disappointed=2.0, e_sad=1.5),
    'regret':  M('Rueful and disappointed.', -0.07, -0.08, 'sad', 0.97, -0.5, sad=1.8, happy=-0.5, pos=-1.5, e_disappointed=1.5),
    # deliberately lifeless
    'flat':    M('Flat, bored, bureaucratic monotone.', -0.08, 0.0, 'neutral', 1.0, -0.5, rng=-1.8, live=-8, exc=-1.5),
}

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    with open(f'{here}/moods.json', 'w') as f:
        f.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v["say"])}' for k, v in MOODS.items()) + '\n}\n')
