"""Builds the full voice script: python3 script.py text.json > script.json"""
import json, sys, re, hashlib
import direction as D
from speak import speak
from cast import CAST

T = json.load(open(sys.argv[1]))
out, seen = [], set()

def add(pack, text, who, d, key=None, **kw):
    key = key or text
    if key in seen: return
    seen.add(key)
    d, _, say = d.partition('|')
    say = say or speak(text)
    mood = D.E.get(d, d)
    assert who in CAST, who
    i = hashlib.sha1(f'{who}|{mood}|{say}'.encode()).hexdigest()[:12]
    out.append(dict(id=i, pack=pack, key=key, text=text, who=who, mood=mood, say=say, **kw))

# 1. the temple
for k, (w, d) in D.HUB.items(): add('hub', T['hub'][k], w, d, **({'best': 2} if k in ('welcome', 'hall') else {}))
for k, v in T['lore'].items(): add('hub', v[1], 'narr', D.LORE[k])
for k, t in T['tour']: add('hub', t, 'guide', D.TOUR[k])

# 2. AfterEgypt
for t, (w, d) in zip(T['intro'], D.INTRO): add('egypt', t, w, d, best=3)
for k, (w, d) in D.VERSES.items(): add('egypt', T['verses'][k][1], w, d)
for k, (w, d) in D.ELDERS.items(): add('egypt', T['elders'][k], w, d)
for t, (w, d) in D.EGYPT.items(): add('egypt', t, w, d)
for (a, b), d in zip(T['disputes'], D.DISPUTE): add('egypt', a, 'aaron', d); add('egypt', b, 'aaron', 'weary disbelief, exasperated')
add('egypt', T['help'], 'guide', 'playful and helpful')
add('egypt', T['canaan'], 'narr', 'moved, triumphant and hopeful', key='@egypt:won', best=2)

# 3. comics
for n, lines in T['comics']:
    for (w, t), d in zip(lines, D.COMICS[n]): add('comics', t, {'m': 'moses', 'g': 'god', 'a': 'aaron'}[w], d, **({'best': 2} if n in (26, 31, 86, 63) else {}))

# 4. games
for p in T['programs']:
    w, d, win, lose = D.GAMES[p['id']]
    add('games', p['blurb'], w, d)
    if win: add('games', win, w, 'triumph' if w != 'ship' else 'pleased and proud', key=f"@{p['id']}:won")
    if lose: add('games', lose, w, 'sorry' if w == 'guide' else 'disappointed but spirited', key=f"@{p['id']}:lost")
for t, (w, d) in {**D.FIXED, **D.BANNERS}.items(): add('games', t, w, d)
for t in T['patterns']: assert t in seen, t

for k, t in T['demos']: add('demos', t, 'guide', D.DEMOS[k])

# 5. oracle
for i, ((ref, t), m) in enumerate(zip(T['passages'], D.PASSAGE_MOOD)): add(f'oracle{i % 4}', t, 'god', D.MOOD[m])
assert len(D.PASSAGE_MOOD) == len(T['passages'])
WM = ['solemn and resonant', 'mysterious, weighty', 'warm and knowing', 'majestic', 'gentle and wise', 'wry and knowing']
for i, w in enumerate(T['spoken']): add('words', w, 'god', WM[i % len(WM)] + '|' + w.capitalize() + '.', key='@w:' + w)

# 6. library
for doc in T['docs']:
    for t in doc['paras']:
        w, d = 'guide', D.DOCS[doc['id']]
        if t.startswith('1 Kings'): w, d = 'narr', 'solemn'
        elif 'kayak' in t or 'motorcycle' in t or 'little shell' in t: d = 'amused and playful'
        elif 'independent tribute' in t or 'public domain' in t: d = 'sincere and warm'
        add(f"docs{doc['shelf']}", t, w, d)

json.dump(out, sys.stdout, indent=0, ensure_ascii=False)
