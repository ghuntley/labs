"""Bakes the directed script into per-chapter voice packs with Fish Audio Drama 3.

  node tests/eisenhorn/voice/script.mjs $WORK/script.json
  python tests/eisenhorn/voice/zonos.py refs
  python tests/eisenhorn/voice/bake.py render [chapter-prefix ...]
  python tests/eisenhorn/voice/bake.py pack

Needs a running Drama 3 server (see README.md). WORK holds reference clips and takes between runs.
"""
import hashlib, json, os, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST
from direct import MOODS, direct
from speak import speak
import drama, zonos
from zonos import CAL, HERE, unit, unpack

WORK = zonos.WORK
OUT = os.environ.get('OUT', os.path.join(HERE, '../../../games/eisenhorn/assets/voice'))
SR = drama.SR
KEEP = 24000  # takes are stored at the mastering rate
trim = zonos.trim


def key(seg): return hashlib.sha1(json.dumps([seg['who'], seg['mood'], seg['k'], seg['role'], seg['t']]).encode()).hexdigest()[:16]


_ref = {}
def ref(who):
    """The character's reference clip and what it measures."""
    if who not in _ref:
        import judge
        p = os.path.join(WORK, 'refs', who.replace(' ', '_') + '.wav')
        x = judge.to16(*sf.read(p, dtype='float32'))
        A, _, V = judge.emo(x)
        cal = CAL[who]
        _ref[who] = dict(path=p, text=zonos.ref_text(who), spk=unit(judge.spk(x) + unit(unpack(cal['spk']))),
                         A=(A + cal['A']) / 2, V=V, f0=judge.pitch(x)[0] or cal['f0'], mos=judge.mos(x))
    return _ref[who]


# ------------------------------------------------------------------ judging takes
def wanted(seg, r):
    m = MOODS[seg['mood']]
    w = m['A'] * seg['k'] * (0.7 if seg['role'] == 'narr' else 1.0)
    # voices that start high have less room to climb
    return w * float(np.clip((0.95 - r['A']) / 0.5, 0.5, 1.1) if w > 0 else np.clip((r['A'] - 0.2) / 0.25, 0.4, 1.2))


def assess(a, text, seg, capped=False):
    import judge
    dur = len(a) / SR
    if dur < 0.15 or np.abs(a).max() < 0.005: return dict(ok=False, why='bad', score=-9, sim=0, mos=0, hyp='', dur=round(dur, 2))
    m, r = MOODS[seg['mood']], ref(seg['who'])
    x = judge.to16(a, SR)
    hyp = judge.hear(x)
    sim = max(judge.match(text, hyp), judge.match(seg['t'], hyp))
    n = len(judge.letters(text))
    need = 0.82 if n > 40 else 0.72 if n > 16 else 0.5 if n > 7 else 0.0
    gap = judge.gap(x)
    spoken = max(0.2, dur - max(0, gap - 0.8))
    cps = n / spoken
    pace_ok = (6 < cps < 24) if n >= 16 else dur < 2.0 + n * 0.2
    if n <= 16 and len(judge.letters(hyp)) > n * 2 + 8: pace_ok = False  # a short line that ran on
    mos = judge.mos(x)
    hot, hush = m['hot'], seg['mood'] == 'hush'
    floor = min(2.9 if hot else 3.3, r['mos'] - (1.3 if hot else 0.9)) - (0.6 if hush else 0) - (0.4 if dur < 1.5 else 0)
    score = min(sim, 0.95) * 5 + min(mos, 4.3) * 0.5 - (0 if pace_ok else 3) - max(0, gap - 1.2) * 0.3
    why = 'bad' if sim < need or not pace_ok or capped or gap > 6 else 'hot' if mos < floor else ''
    out = dict(sim=round(sim, 3), mos=round(mos, 2), hyp=hyp, dur=round(dur, 2), gap=round(gap, 2))
    if dur > 1.0:
        f, rng = judge.pitch(x)
        st = float(12 * np.log2(f / r['f0'])) if f and r['f0'] else 0.0
        ident = float(judge.spk(x) @ r['spk'])
        lim = (0.36 if hot else 0.45) - (0.12 if dur < 2.5 else 0) - (0.2 if hush else 0)
        score += min(ident, 0.75) * 1.5 - max(0, st - (13 if hot else 10)) * 0.15
        if ident < lim and not why: why = 'hot'
        A, _, V = judge.emo(x)
        want, dA = wanted(seg, r), A - r['A'] - 0.03
        feel = judge.feel(x) if m['feel'] else {}
        hit = sum(feel.get(k, 0) for k in m['feel'])
        miss = abs(dA - want) * (1 - 0.6 * hit)  # a take the classifier recognises has landed, whatever its energy
        score += hit * 0.6 - max(0, miss - 0.06) * 3
        if m['V']: score += float(np.clip((V - r['V']) * m['V'], -0.2, 0.2)) * 1.5
        if not why and want >= 0.12 and dA < want * 0.4 and hit < 0.3: why = 'cold'
        if not why and seg['mood'] in ('sad', 'grief') and dA > 0.15 and hit < 0.3: why = 'cold'
        if not why and dA > want + 0.32: why = 'hot'
        out.update(id=round(ident, 2), dA=round(dA, 3), V=round(V, 2), st=round(st, 1), rng=round(rng, 1), hit=round(hit, 2))
    out.update(ok=not why, why=why, score=round(float(score), 3))
    return out


ACTED = {'sad', 'wry', 'smug', 'sly', 'tender', 'bitter'}


def takes_for(seg):
    """Acted dialogue gets a second reading to choose from."""
    m = MOODS[seg['mood']]
    acted = m['key'] or seg['k'] > 1 or (seg['role'] == 'say' and (m['hot'] or seg['mood'] in ACTED))
    return 2 if acted and len(seg['t']) > 12 else 1


def render(seg, tries=3, rescue=3):
    """Up to `tries` takes to land the direction, and `rescue` plainer ones if none was intelligible."""
    k = key(seg); meta = f'{WORK}/takes/{k}.json'
    if os.path.exists(meta): return json.load(open(meta))
    r, text = ref(seg['who']), speak(seg['t'])
    least, best, last, level, i = takes_for(seg), None, None, 0, 0
    seed = zlib.crc32(k.encode()) % 100000
    plain = MOODS[seg['mood']]['say'][0].split(',')[0]
    for i in range(tries + rescue):
        t = i
        prompt, opt = direct(seg, text, t, level), {}
        if i >= tries:
            if best and best[0]['why'] != 'bad': i -= 1; break
            prompt = [f'[{plain}] {text}', text, f'[{plain}] {text}'][(i - tries) % 3]
            opt = {'temperature': 0.8, 'top_p': 0.85} if i - tries < 2 else {'temperature': 0.7, 'top_p': 0.8}
        elif last and last['why'] == 'bad':
            opt = {'temperature': 0.85, 'top_p': 0.85}
            if i == tries - 1 and last['sim'] < 0.5: prompt = f'[{plain}] {text}'
        try:
            a, capped = drama.gen(prompt, r['path'], r['text'], seed + t * 7919, drama.budget(text), **opt)
        except RuntimeError as e:
            if not drama.up(): raise
            print('retry', e, flush=True); last = None; continue
        a = trim(a)
        j = assess(a, text, seg, capped); j.update(take=t, prompt=prompt)
        if best is None or rank(j) > rank(best[0]): best = (j, a)
        if best[0]['ok'] and i + 1 >= least: break
        last = j
        level = 1 if j['why'] == 'cold' else -1 if j['why'] == 'hot' else 0
    if best is None: raise RuntimeError('no take for ' + text)
    j, a = best
    sf.write(f'{WORK}/takes/{k}.flac', resample_poly(a, 80, 147), KEEP)
    j.update(who=seg['who'], mood=seg['mood'], role=seg['role'], t=seg['t'], tries=i + 1)
    json.dump(j, open(meta, 'w'))
    print(f"{'ok ' if j['ok'] else 'BAD'} {i + 1} {j['sim']:.2f} {j['mos']:.2f} {j.get('id', 0):.2f} {j.get('dA', 0):+.2f} {seg['who']}/{seg['mood']}: {seg['t'][:60]}" + ('' if j['ok'] else f"  [{j['why']}] => {j['hyp'][:80]}"), flush=True)
    return j


def rank(j):
    """Intelligible takes first, then takes that met every check, then the higher score."""
    return (j['why'] != 'bad', j['ok'], j['score'])


# ------------------------------------------------------------------ packing
def effects(line, seg):
    f = CAST[seg['who']]['fx']
    if seg['who'] == 'Pontius' and line['ch'] >= 'h19' and line['ch'][0] == 'h': f = 'golem'
    if seg['who'] == 'Ravenor' and line['ch'][0] == 'h': f = 'chair' if seg['mood'] != 'shout' else 'machine'
    out = [f] if f else []
    if seg['fx'] and seg['fx'] != f: out.append(seg['fx'])
    return out


def clip(line):
    import fx
    parts, marks, at = [], [], 0.0
    for i, seg in enumerate(line['segs']):
        a, sr = sf.read(f"{WORK}/takes/{key(seg)}.flac", dtype='float32')
        if i:
            gap = 0.4 if seg.get('turn') else 0.28
            parts.append(np.zeros(int(gap * fx.SR), np.float32)); at += gap
        narr, mood = seg['role'] == 'narr', MOODS[seg['mood']]
        # hurried readings keep their pauses short; heavy ones may hold a beat
        pause = 0.45 if mood['A'] >= 0.15 and mood['V'] <= 0 else 0.85 if seg['mood'] in ('grief', 'sad', 'menace', 'cold', 'dread', 'daze', 'weary') else 0.65
        m = fx.master(a, mood['gain'] * (0.6 if narr else 1), effects(line, seg), narr, sr, pause)
        marks.append([round(at, 2), seg['who'] if not narr else ''])
        parts.append(m); at += len(m) / fx.SR
    return np.concatenate(parts), marks


def pack(script):
    import fx
    os.makedirs(OUT, exist_ok=True)
    chapters = {}
    for l in script: chapters.setdefault(l['ch'], []).append(l)
    index = {}

    def one(ch):
        blob, cues = b'', {}
        for l in chapters[ch]:
            a, marks = clip(l)
            b = fx.encode(a)
            cues[l['key']] = [len(blob), len(b), round(len(a) / fx.SR, 2)] + ([marks] if len(marks) > 1 or l['kind'] != 'say' and marks[0][1] else [])
            blob += b
        head = json.dumps(cues, separators=(',', ':')).encode()
        data = len(head).to_bytes(4, 'little') + head + blob
        open(f'{OUT}/{ch}.bin', 'wb').write(data)
        return ch, hashlib.sha1(data).hexdigest()[:8]
    with ThreadPoolExecutor(4) as ex:
        for ch, h in ex.map(one, chapters): index[ch] = h
    json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))


if __name__ == '__main__':
    os.makedirs(f'{WORK}/takes', exist_ok=True)
    script = json.load(open(f'{WORK}/script.json'))
    missing = {s['who'] for l in script for s in l['segs']} - set(CAST)
    assert not missing, missing
    if sys.argv[1] == 'render':
        pre = tuple(sys.argv[2:])
        todo = {}
        for l in script:
            if not pre or l['ch'].startswith(pre):
                for s in l['segs']: todo.setdefault(key(s), s)
        print(len(todo), 'takes', flush=True)
        for s in sorted(todo.values(), key=lambda s: s['who']): render(s)  # one voice at a time reuses its prefill
        print('DONE')
    elif sys.argv[1] == 'pack': pack(script)
