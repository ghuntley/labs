# Choose one audition per role, fix it as an embedding and measure its neutral read.
# python audition.py WORK
import glob, json, os, sys
import numpy as np, soundfile as sf
import judge as J, zonos as Z
from cast import CAST

W = sys.argv[1]
NEUTRAL = "The road runs north past the old mill, and the market opens early on Saturday. I'll meet you there after lunch."
COND = {'fmax': 20000, 'loudness': -20, 'speaking_rate': 15.5}
os.makedirs(f'{W}/cast', exist_ok=True); os.makedirs(f'{W}/try', exist_ok=True)
book = json.load(open(f'{W}/cast.json')) if os.path.exists(f'{W}/cast.json') else {}
seen = json.load(open(f'{W}/seen.json')) if os.path.exists(f'{W}/seen.json') else {}

def read(e, ctl=None): return Z.gen(NEUTRAL, e, ctl, seed=5, condition_values=COND, laci=True)
def listen(x):
    y = J.to16(x)
    return dict(J.pros(y), **J.dims(y), mos=J.mos(y), ok=round(J.match(NEUTRAL, J.asr(y)), 3), **J.who(y))

def fit(c, r):
    g = r['fem'] if c['g'] == 'f' else 1 - r['fem']
    if c['age'] < 13: g = max(g, r['kid'])
    return 3 * g - abs(r['age'] - c['age']) / 15 + 0.8 * r['mos'] + 4 * min(r['ok'], 0.95) + 0.1 * min(r['sd'], 5)

def cos(a, b): return float(a @ b / np.linalg.norm(a) / np.linalg.norm(b))

todo = [(os.path.basename(f)[:-4], c) for k, c in CAST.items() if k not in book and 'of' not in c for f in sorted(glob.glob(f'{W}/des/{k}-*.wav'))]
todo = [t for t in todo if t[0] not in seen and not t[1].get('pick')]
def render(t):
    id, c = t
    sf.write(f'{W}/try/{id}.wav', read(np.load(f'{W}/des/{id}.npy'), c.get('base')), Z.SR)
for i in range(0, len(todo), 6):
    for id, _ in todo[i:i + 6]:
        if not os.path.exists(f'{W}/des/{id}.npy'): np.save(f'{W}/des/{id}.npy', Z.encode(f'{W}/des/{id}.wav'))
    Z.many(render, todo[i:i + 6], 6)
    for id, _ in todo[i:i + 6]:
        seen[id] = listen(sf.read(f'{W}/try/{id}.wav', dtype='float32')[0]); print(id, seen[id], flush=True)
    json.dump(seen, open(f'{W}/seen.json', 'w'))

chosen = {k: np.load(f'{W}/cast/{k}.npy') for k in book}
jobs = []
for k, c in CAST.items():
    if k in book: continue
    nudge = {}
    if 'of' in c:
        e = Z.steer(chosen[c['of']], c.get('base', {})); pick = c['of']; nudge = None
    else:
        pick = c.get('pick')
        if not pick:
            cands = []
            for f in sorted(glob.glob(f'{W}/des/{k}-*.wav')):
                id = os.path.basename(f)[:-4]; e = np.load(f'{W}/des/{id}.npy')
                near = max([cos(e, o) for o in chosen.values()] or [0])
                cands.append((fit(c, seen[id]) - 3 * max(0, near - 0.6), id))
            if not cands: continue
            pick = max(cands)[1]
            # Nudge a voice that drifted off its brief back toward it.
            r = seen[pick]
            if c['age'] >= 13 and ((c['g'] == 'm' and r['fem'] > 0.3) or (c['g'] == 'f' and r['fem'] < 0.7)): nudge['identity.gender'] = -1.0 if c['g'] == 'm' else 1.0
            if c['age'] >= 60 and r['age'] < c['age'] - 12: nudge['identity.age'] = 1.2
        f = f'{W}/des/{pick}'
        if not os.path.exists(f + '.npy'): np.save(f + '.npy', Z.encode(f + '.wav'))
        e = np.load(f + '.npy')
        if 'mix' in c:
            o, t, pre = c['mix']; e = Z.blend(e, Z.steer(chosen[o], pre), t)
        e = Z.steer(e, c.get('base', {}))
        nudge.update(c.get('fix', {}))
        e = Z.steer(e, nudge)
        if pick not in seen: nudge = None
    chosen[k] = e; jobs.append((k, pick, e, nudge == {}))

def render2(j):
    k, pick, e, same = j
    return sf.read(f'{W}/try/{pick}.wav', dtype='float32')[0] if same else read(e)
for (k, pick, e, same), x in zip(jobs, Z.many(render2, jobs, 6)):
    r = seen[pick] if same else listen(x)
    sf.write(f'{W}/cast/{k}.wav', x, Z.SR); np.save(f'{W}/cast/{k}.npy', e)
    book[k] = dict(r, pick=pick)
    json.dump(book, open(f'{W}/cast.json', 'w'), indent=0)
    print(k, book[k], flush=True)
