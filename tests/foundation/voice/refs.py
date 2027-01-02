"""Makes the reference clips Fish Audio Drama 3 performs from. Each cast voice
(voices.json, chosen by audition.py) reads an in-character passage in ZONOS3-Mini.
Leading roles also get livelier, fiercer and quieter clips for their strongest lines.

  python refs.py make [who ...]
  python refs.py publish QUEUE"""
import json, math, os, shutil, sys, collections, threading
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import judge as J, zonos as Z
from castlist import ROLES
from delivery import MOODS, FEEL
from direct import DIR

HERE = os.path.dirname(os.path.abspath(__file__))
BOOK = f'{HERE}/voices.json'; OUT = f'{Z.H}/refs'
RATE = 14.5
VOICES = json.load(open(BOOK)) if os.path.exists(BOOK) else {}

LINES = {
    'N': "For twelve thousand years the Empire had ruled the stars. And now, on one lonely world at the edge of the Galaxy, a handful of exiles began to build the future.",
    'Gaal': "I've read about this place my whole life, but I never imagined it would be so vast. Is it really true that nobody here has ever seen the sky?",
    'Seldon': "You see, my young friend, the future is not written in stone. But with a little patience, and a great deal of mathematics, we may yet shorten the darkness.",
    'Officer': "We'll be landing in about twenty minutes, folks. Please return to your seats and keep your belts fastened. It's been a pleasure having you aboard.",
    'Clerk': "Papers, please. State your name and the purpose of your visit. Look, I've got four hundred people behind you, so let's keep this moving.",
    'Clerk2': "Good morning, sir! I do hope you slept well. Now, the morning tour has just left, I'm afraid, but I'd be delighted to book you something else.",
    'Supervisor': "Come on, I haven't got all day. Where are you headed? Right, follow that line and don't wander off. And mind you pay the driver.",
    'Driver': "Hop in and mind the door. It's a straight run from here, no stops along the way. You'll be at your hotel before you know it.",
    'Operator': "Stand clear of the doors, please. Everybody hold on to the rail. I say this every single day, and every single day somebody floats off.",
    'Jerril': "First time up here, isn't it? Thought so. Most people find the view a little overwhelming. Sit down, sit down. So tell me, what brings you to town?",
    'Inquisitor': "Let us go through it once more, from the beginning. Where were you educated? Who introduced you to him? Take your time. I have all night.",
    'Avakim': "I have been retained to act on your behalf. You will say nothing further to anyone without my presence. Is that entirely clear? Good. Then we may proceed.",
    'Guard': "That's far enough. Hand over whatever you've got in your pockets and step through the door. Nobody leaves this floor without my say-so.",
    'Advocate': "Let us be quite clear about what you are telling this court. Do you seriously expect these learned gentlemen to accept such an extraordinary claim?",
    'Chen': "You interest me, doctor. Very few men do. Tell me, then, why I should permit this curious project of yours to continue a single day longer.",
    'Captain': "Attention, all personnel. This building is now under military authority. You will remain in your quarters until further notice. Those are my orders.",
    'Hardin': "Now, gentlemen, let's not lose our heads. I've been expecting something like this for quite a while, and I think you'll find the answer is simpler than it looks.",
    'Pirenne': "Really, I must protest. I have a great deal of important work to finish, and I cannot be interrupted every five minutes with this political nonsense.",
    'Rodric': "I say, this is a remarkable little place you have here. Now then, let's clear away the underbrush and talk this over, man to man.",
    'Sutt': "It is the considered opinion of this board that the matter has been discussed quite enough. We shall proceed to a vote, as the rules require.",
    'Fulham': "But surely you can't be serious? Good heavens, man, have you any idea what that would mean for all of us? I really think we ought to reconsider.",
    'Crast': "I've sat on this board for thirty years, and I have never once heard such outrageous nonsense. I won't stand for it, do you hear me? Not one word.",
    'Fara': "There is no need for haste, my friends. Sit down, all of you. I have listened patiently for some time, and now I believe it is my turn to speak.",
    'Dorwin': "My dear fellow, how perfectly charming to find you here. I must say the journey was simply exhausting, but one does what one can for the Empire, doesn't one?",
    'Lee': "Look, I'm telling you, this whole thing stinks. Give me the word and I'll have my boys take care of it before morning. No? Fine. Have it your way.",
    'Hardin3': "I've been mayor of this city for a good many years. Sit down, have a cigar, and we'll talk this over calmly, like reasonable men.",
    'Lee3': "Thirty years I've been cleaning up after you. One of these days you're going to push your luck too far, and I won't be there to help.",
    'Sermak': "For thirty years you've told us to be patient. I think we've waited long enough. The people of this city deserve a government willing to act.",
    'Verisof': "Fourteen years I've spent in those dreadful robes, my friend, and I promise you the incense never gets any easier. Now, pour me a drink and I'll tell you everything.",
    'Lepold': "Did you see that? I brought it down with a single shot! Nobody in the whole kingdom has ever done better. You have to admit it was magnificent!",
    'Wienis': "Come, sit down and have some wine. We have a great deal to discuss, you and I, and I assure you that by morning everything will be settled.",
    'Bort': "Listen to me for a moment. I was there for six months, and I saw it with my own eyes. We need to understand what we're dealing with.",
    'Walto': "I've heard enough of this. It's plain as day what he's up to, and if nobody else is going to say it, then I will. The man's sold us out.",
    'Aporat': "Hear me, all who dwell beneath these stars. The hour is at hand, and the light that was given shall be taken away from the unworthy.",
    'Lefkin': "I am in command of this ship, and you will do exactly as I say. Get back to your prayers and leave the fighting to those who understand it.",
    'Ponyets': "My friend, have I ever sold you anything that didn't work? Well, don't answer that. Today I have something rather special, and I think you'll like it.",
    'Gorm': "Hey, don't look at me like that! I just happened to be passing through when they handed me the thing. So come on, what's the big secret?",
    'Master': "Silence. I have ruled this world for longer than you have been alive. State your business quickly, and do not waste my time with flattery.",
    'Gorov': "This isn't about profit, and you know it. I was sent here to do a job, and I intend to finish it, whatever it costs me. Do you understand that?",
    'Pherl': "We are quite alone here, so you may drop the performance. Tell me what it is you really want, and perhaps we can come to an arrangement.",
    'Mallow': "I'm a trader, not a priest. I sell what people need, and I get paid for it. If that troubles your conscience, you're welcome to stay at home.",
    'Sutt5': "Let us be perfectly clear with one another. I have read the reports, and I find them most unsatisfactory. You will explain yourself, in your own time.",
    'Twer': "I think I know how this works. Hear me out for a minute, and then you can decide. It could be a real opportunity for both of us.",
    'Sergeant': "Begging your pardon, sir, but there's something you ought to see. The lads found him down by the outer lock, and he's in a bad way.",
    'Demen': "Well, sir, nobody gave an order exactly. We all just sort of agreed it was the right thing to do. I didn't think there'd be any harm in it.",
    'Parma': "Have mercy upon me, I beseech thee! They hunt me through the streets, and I have nowhere left to turn. Wilt thou not shelter a servant of the faith?",
    'Tinter': "Sir, we've got a crowd gathering outside the perimeter. They're asking for the captain by name. What are your orders? I need an answer now.",
    'Drawt': "Understood, sir. I'll keep the ship on station and the crew ready. And if anyone should come asking questions while you're away?",
    'Asper': "Oh, I am only a humble servant of my people, you understand. Still, if there were a little profit in it for everyone, well, I suppose I might listen.",
    'Licia': "Do not mistake my patience for weakness. My father commands more power than you can possibly imagine, and I will not be spoken to in that manner.",
    'Barr': "This house was beautiful once, before the soldiers came. Forgive an old man his memories. Sit down, and tell me what brings you so far from home.",
    'Tech': "Do you know to whom you are speaking? I trained under the finest masters in the Empire. Now, state your business, if you please.",
    'Jael': "Listen to me, kid. I've been in this game a long time, and I've seen smarter men than you go down. Now sit, have a cigar, and let's talk sense.",
    'Lieutenant': "Nothing on the scope for three days now. Just dust and empty space. Wait a second. Hold on. Are you seeing what I'm seeing over there?",
}

# The colour each voice carries in its everyday clip.
HABIT = {'N': 'tell', 'Gaal': 'eager', 'Seldon': 'warm', 'Officer': 'warm', 'Clerk': 'irked', 'Clerk2': 'joy', 'Supervisor': 'irked', 'Driver': 'warm',
         'Operator': 'irked', 'Jerril': 'warm', 'Inquisitor': 'cold', 'Avakim': 'firm', 'Guard': 'firm', 'Advocate': 'probe', 'Chen': 'menace',
         'Captain': 'command', 'Hardin': 'wry', 'Hardin3': 'calm', 'Pirenne': 'irked', 'Rodric': 'joke', 'Sutt': 'cold', 'Fulham': 'worry', 'Crast': 'angry',
         'Fara': 'calm', 'Dorwin': 'pomp', 'Lee': 'irked', 'Lee3': 'irked', 'Sermak': 'passion', 'Verisof': 'joke', 'Lepold': 'joy', 'Wienis': 'sly',
         'Bort': 'urgent', 'Walto': 'angry', 'Aporat': 'rite', 'Lefkin': 'angry', 'Ponyets': 'joke', 'Gorm': 'joke', 'Master': 'cold', 'Gorov': 'firm',
         'Pherl': 'sly', 'Mallow': 'firm', 'Sutt5': 'cold', 'Twer': 'eager', 'Sergeant': 'worry', 'Demen': 'worry', 'Parma': 'fear', 'Tinter': 'urgent',
         'Drawt': 'firm', 'Asper': 'sly', 'Licia': 'scorn', 'Barr': 'sad', 'Tech': 'pomp', 'Jael': 'wry', 'Lieutenant': 'shock'}
FAMILY = {
    'hot':  ('passion', "This is the moment we have been waiting for! Everything depends on what we do today, and I will not let it slip away."),
    'glad': ('joke', "Oh, that's wonderful! I knew it would work. Honestly, my friend, this is the best news I've heard in years."),
    'low':  ('sad', "It is all gone now. So many years, so many hopes, and nothing left of them but the memory of what might have been."),
}
NARRATOR = {
    'low':  ('ominous', "The old Empire was dying, though few could see it. One by one the lights of the outer worlds went dark, and silence followed."),
}


def emb(w): return Z.unpack(VOICES[w]['emb'])


def perform(who, mood, text, dose, seed, base=0):
    R, M = ROLES[who], MOODS[mood]
    s = dose * R['gain']
    d = {a: b * (min(s, 1.3) if a in FEEL else min(dose, 1.0)) for a, b in M['emb'].items()}
    ctl = dict(R['base'])
    for a, b in M['hid'].items(): ctl[a] = ctl.get(a, 0) + b * min(s, 1.1)
    if base:  # an engaged, animated reading gives Drama 3 more to work with
        d['pitch_range'] = max(d.get('pitch_range', 0), 1.0 * base); ctl['expressive.expressive'] = 3.0 * base
    e = Z.steer(emb(who), d)
    return Z.trim(Z.gen(text, e, ctl, seed=seed, rate=RATE * R['pace'] * (1 + (M['rate'] - 1) * 0.7), loud=-20 + M['db'] * (0 if base else 1)))


LOCK = threading.Lock()
def listen(a, text):
    x = J.rs(a, Z.SR)
    if len(x) < 32000: return None
    with LOCK:
        acc, lost = J.match(text, J.hear(x)); A, D, V = J.dim(x); f0, rng = J.pitch(x)
        return dict(acc=acc, lost=lost, aro=A, dom=D, val=V, f0=f0, rng=rng, mos=J.mos(x), spk=J.speaker(x), gap=J.shape(x)['gap'], dur=len(x) / 16000)


def take(who, mood, text, doses, judge, base=0):
    res = Z.many(lambda it: perform(who, mood, text, it[1], 300 + it[0], base), list(enumerate(doses)), len(doses))
    best = None
    for a, d in zip(res, doses):
        m = listen(a, text)
        if not m or m['acc'] < 0.93 or m['gap'] > 1.4: continue
        s = judge(m)
        if best is None or s > best[0]: best = (s, a, m, d)
    return best


def keep(name, text, a, m, book):
    y = J.rs(a, Z.SR, 24000); y = y * min(0.1 / (float(np.sqrt((y ** 2).mean())) + 1e-6), 0.95 / max(0.1, float(np.abs(y).max())))
    sf.write(f'{OUT}/{name}.flac', y, 24000)
    v = dict(text=text, **{k: round(float(m[k]), 3) for k in ('aro', 'dom', 'val', 'mos', 'rng', 'dur')}, f0=m['f0'], spk=[round(float(v), 4) for v in m['spk']])
    v['own'] = [v['aro'], v['val']]
    with LOCK: book[name] = v; settle(name, book)


def settle(name, book):
    """Feeling is judged from midway between the voice at rest in its audition and its everyday clip."""
    who = name.split('-')[0]; rest = VOICES[ROLES[who]['like'] or who].get('rest'); own = book[who].get('own')
    if rest and own: book[name].update(aro=round((rest[0] + own[0]) / 2, 3), val=round((rest[1] + own[1]) / 2, 3))


def make(only):
    os.makedirs(OUT, exist_ok=True)
    path = f'{OUT}/refs.json'; book = json.load(open(path)) if os.path.exists(path) else {}
    script = json.load(open(f'{Z.H}/script.json'))
    need = collections.Counter((l['who'], DIR[l['mood']]['fam']) for l in script if l['kind'] != 'detail')
    count = collections.Counter(l['who'] for l in script)
    def one(who):
        R = ROLES[who]
        if who not in book or who in only:
            aud = Z.unit(Z.unpack(VOICES[R['like'] or who]['aud']))
            top = 0.62 if count[who] < 6 else 0.55
            def judge(m):
                return (2.0 * min(m['mos'], 4.45) - 3 * max(0, 4.2 - m['mos']) + 2.5 * min(float(m['spk'] @ aud), 0.8) + 0.1 * min(m['rng'], 13)
                        - 8 * max(0, m['aro'] - top) - 6 * max(0, 0.38 - m['aro']) - 0.2 * max(0, abs(12 * math.log2(max(m['f0'], 50) / R['f0'])) - 2))
            b = take(who, HABIT[who], LINES[who], [0.3, 0.5, 0.7] if count[who] >= 12 else [0.4, 0.6] if count[who] >= 5 else [0.6], judge, 1)
            if b and (b[2]['aro'] > top + 0.06 or b[2]['mos'] < 4.1):
                c = take(who, 'calm', LINES[who], [0.5, 1.0], judge, 0.3)
                if c and c[0] > b[0]: b = c
            b = b or take(who, HABIT[who], LINES[who], [0.1, 0.2, 0.3], judge, 0.5)
            if not b: print('FAILED', who); return
            _, a, m, d = b; keep(who, LINES[who], a, m, book)
            print(f"{who:12} d{d} f0 {m['f0']} aro {m['aro']:.2f} val {m['val']:.2f} mos {m['mos']:.2f} rng {m['rng']} {m['dur']:.1f}s", flush=True)
        base = book[who]; ref = np.array(base['spk'])
        for fam, (mood, text) in (NARRATOR if who == 'N' else FAMILY).items():
            name = f'{who}-{fam}'
            if (name in book and who not in only) or count[who] < 12 or need[(who, fam)] < 5: continue
            M = MOODS[mood]
            def judge(m):
                sim = float(m['spk'] @ ref)
                if sim < 0.62 or m['mos'] < 4.0: return -9 + sim
                da, dv = m['aro'] - base['aro'], m['val'] - base['val']
                want = 0.12 if M['aro'] > 0 else -0.12
                return 6 * min(da * np.sign(want), abs(want)) + 3 * min(dv * np.sign(M['val']), 0.1) + 2 * sim + 0.8 * min(m['mos'], 4.3)
            b = take(who, mood, text, [0.5, 0.7, 0.9], judge)
            if not b or b[0] < 0 or (b[2]['aro'] - base['aro']) * np.sign(M['aro']) < 0.06: print(f'{name:12} skipped'); continue
            _, a, m, d = b; keep(name, text, a, m, book)
            print(f"{name:12} d{d} aro {m['aro'] - base['aro']:+.2f} val {m['val'] - base['val']:+.2f} sim {float(m['spk'] @ ref):.2f} mos {m['mos']:.2f}", flush=True)
        with LOCK:
            json.dump(book, open(path + '.tmp', 'w')); os.replace(path + '.tmp', path)
    Z.many(one, only or sorted(ROLES, key=lambda w: -count[w]), 3)


def publish(q):
    os.makedirs(f'{q}/refs', exist_ok=True)
    book = json.load(open(f'{OUT}/refs.json'))
    for k, v in book.items(): v.setdefault('own', [v['aro'], v['val']])
    for k in book:
        settle(k, book); shutil.copyfile(f'{OUT}/{k}.flac', f'{q}/refs/{k}.flac')
    old = json.load(open(f'{q}/refs/refs.json')) if os.path.exists(f'{q}/refs/refs.json') else {}
    json.dump({**old, **book}, open(f'{q}/refs/refs.tmp', 'w')); os.replace(f'{q}/refs/refs.tmp', f'{q}/refs/refs.json')
    json.dump(book, open(f'{OUT}/refs.json', 'w'))
    print(len(book), 'clips published')


if __name__ == '__main__':
    if sys.argv[1] == 'make': make(sys.argv[2:])
    elif sys.argv[1] == 'publish': publish(sys.argv[2])
