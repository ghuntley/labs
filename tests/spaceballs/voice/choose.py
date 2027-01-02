"""Picks one audition per voice: right sex, close to the wanted pitch and age, clean, and unlike the others.
python choose.py QUEUE [chosen] [voice=take[:semitones] ...]
`chosen` repeats the choices recorded in chosen.json."""
import glob, json, math, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST, RECAST

Q = sys.argv[1]; force = {}
if 'chosen' in sys.argv[2:]:
    C = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chosen.json')))
    force = {v: c['take'] + (f":{c['shift']}" if 'shift' in c else '') for v, c in C.items()}
force |= dict(a.split('=') for a in sys.argv[2:] if '=' in a)
shift = {v: float(t.split(':')[1]) for v, t in force.items() if ':' in t}; force = {v: t.split(':')[0] for v, t in force.items()}
takes = {}
for f in sorted(glob.glob(f'{Q}/castout/*.json')):
    k = os.path.basename(f)[:-5]; o = json.load(open(f)); o['id'] = k
    if k.split('.')[0] in RECAST and int(k.split('.')[1]) < 10: continue
    if o.get('f0') and o['acc'] > .9: takes.setdefault(k.split('.')[0], []).append(o)

def fit(v, o):
    sex, age, f0, _, text = CAST[v]
    g = o['g'][1 if sex == 'm' else 0]
    st = abs(12 * math.log2(o['f0'] / f0))
    return 2 * g - .35 * max(0, st - 1.5) - .04 * max(0, abs(o['age'] - age) - 6) + 1.2 * (o['mos'] - 4) + .04 * min(o['rng'], 12) - (.6 if o['text'] != text else 0)

chosen = {}
for v in CAST:
    if v not in takes: print('missing', v); continue
    def total(o):
        near = max([float(np.dot(o['vp'], c['vp'])) for c in chosen.values()] or [0])
        return fit(v, o) - 6 * max(0, near - .55)
    chosen[v] = next(o for o in takes[v] if o['id'] == f'{v}.{force[v]}') if v in force else max(takes[v], key=total)

refs = {}
os.makedirs(f'{Q}/refs', exist_ok=True)
for v, o in chosen.items():
    a, sr = sf.read(f"{Q}/castout/{o['id']}.flac", dtype='float32')
    a = a[max(0, int((o['t0'] - .08) * sr)):int((o['t1'] + .2) * sr)]
    a = a * min(4, .1 / (np.sqrt((a ** 2).mean()) + 1e-9)); a /= max(1, np.abs(a).max() / .95)
    sf.write(f'{Q}/refs/{v}.flac', a, sr)
    if v in shift:  # nudge a voice toward its character and re-measure it
        k = 2 ** (shift[v] / 12); t = tempfile.mktemp(suffix='.flac')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{Q}/refs/{v}.flac', '-af', f'asetrate={sr * k:.0f},aresample={sr},atempo={1 / k ** .6:.4f}', t], check=True)
        a, sr = sf.read(t, dtype='float32'); sf.write(f'{Q}/refs/{v}.flac', a, sr)
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit')); import listen
        m = listen.listen(listen.to16(a, sr), [o['text']], keep=True, emo=False)
        o = {**o, **{q: m[q] for q in ('f0', 'mos', 'rng', 'aro', 'val', 'dom', 'vp')}}; chosen[v] = o
    near = max(((float(np.dot(o['vp'], c['vp'])), w) for w, c in chosen.items() if w != v), default=(0, ''))
    refs[v] = {k: o[k] for k in ('text', 'f0', 'mos', 'rng', 'age', 'aro', 'val', 'dom', 'vp')} | {'take': o['id'], 'secs': round(len(a) / sr, 2)}
    print(f"{v:10} {o['id']:14} {o['f0']:4}Hz age {o['age']:.0f} mos {o['mos']} near {near[1]} {near[0]:.2f}")
json.dump(refs, open(f'{Q}/refs/refs.json', 'w'))
