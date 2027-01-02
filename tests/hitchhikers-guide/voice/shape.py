# Gives each designed voice its accent and register, and records the reference clip that
# Drama 3 performs from. Qwen3-TTS designs the timbre; ZONOS3-Mini steers accent, pitch and
# texture and reads the passage.
#   python shape.py QUEUE [who ...]
# Writes shaped auditions to QUEUE/out/s-shape, in the same form as the raw ones.
import os, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soxr
import record, zonos as Z
from cast import CAST, CALM

# who: (accent, steering, delivery controls)
UK, US = 'british', 'american'
SHAPE = {
    'narr': (UK, dict(authoritative=1.5, pitch_range=0.6), {'expressive.expressive': 3.0}),
    'guide': (UK, dict(authoritative=1.0, pitch_range=0.5), {'expressive.expressive': 3.0}),
    'arthur': (UK, dict(age=-0.4, pitch_range=1.4), {'expressive.expressive': 4.0, 'emotions.confused': 0.8}),
    'ford': (UK, dict(husky=1.2, pitch_range=1.4, age=-0.3), {'expressive.expressive': 4.0, 'emotions.happy': 1.0}),
    'zaphod': (US, dict(raspy=1.0, authoritative=1.0, pitch_range=1.5), {'expressive.expressive': 4.5, 'emotions.proud': 1.2}),
    'trillian': (UK, dict(age=-0.5, pitch_range=1.2), {'expressive.expressive': 3.5}),
    'marvin': (UK, dict(deep=1.5, pitch_range=-1.0), {'expressive.expressive': -2.0, 'emotions.sad': 2.5, 'emotions.disappointed': 1.5}),
    'eddie': (US, dict(pitch_range=1.5), {'expressive.expressive': 4.5, 'emotions.happy': 1.5}),
    'slarti': (UK, dict(age=1.3, soft=0.8, pitch_range=1.0), {'expressive.expressive': 3.0, 'emotions.content': 0.8}),
    'prosser': (UK, dict(pitch_range=1.2), {'expressive.expressive': 3.5, 'emotions.embarrassed': 0.8}),
    'barman': (UK, dict(age=1.0), {'expressive.expressive': 2.5}),
    'punter': (UK, dict(raspy=1.5, husky=1.0), {'expressive.expressive': 3.0, 'emotions.happy': 1.0}),
    'jeltz': (UK, dict(deep=2.0, raspy=1.8, authoritative=1.5), {'expressive.expressive': 3.0, 'emotions.disgusted': 1.0}),
    'guard': (UK, dict(deep=1.2, pitch_range=0.0), {'expressive.expressive': 2.0, 'emotions.confused': 1.0}),
    'door': (UK, dict(soft=1.5), {'expressive.expressive': 3.0, 'emotions.content': 1.5}),
    'news': (US, dict(pitch_range=1.5), {'expressive.expressive': 4.5, 'emotions.happy': 1.0}),
    'halfrunt': ('deu', dict(age=0.5), {'expressive.expressive': 3.0}),
    'mother': (UK, dict(age=1.2, pitch_range=1.2), {'expressive.expressive': 3.5}),
    'tape': (UK, dict(age=1.0), {'expressive.expressive': 2.5}),
    'whale': (UK, dict(age=-0.8, soft=1.0, pitch_range=1.5), {'expressive.expressive': 4.0, 'emotions.surprised': 1.0}),
    'petunia': (UK, dict(pitch_range=-0.5), {'expressive.expressive': 1.0, 'emotions.disappointed': 1.5}),
    'deep': (UK, dict(deep=2.0, authoritative=2.0), {'expressive.expressive': 2.5}),
    'lunkwill': (UK, {}, {'expressive.expressive': 3.0}),
    'fook': (UK, dict(age=-0.6), {'expressive.expressive': 3.5}),
    'majik': (UK, dict(raspy=1.5, age=0.6), {'expressive.expressive': 3.5, 'emotions.angry': 0.8}),
    'vroom': (UK, dict(age=-0.8, shrill=0.8), {'expressive.expressive': 4.0}),
    'loon': (UK, dict(authoritative=1.5, age=0.5), {'expressive.expressive': 2.5}),
    'phouchg': (UK, dict(pitch_range=1.2), {'expressive.expressive': 3.5}),
    'compere': (UK, dict(authoritative=1.5, pitch_range=1.5), {'expressive.expressive': 4.5}),
    'benji': (UK, dict(authoritative=1.5), {'expressive.expressive': 3.0}),
    'frankie': (US, dict(age=-0.6, pitch_range=1.5), {'expressive.expressive': 4.0}),
    'host': (UK, dict(deep=1.0), {'expressive.expressive': 1.5}),
    'cop1': (US, dict(raspy=1.2), {'expressive.expressive': 3.5}),
    'cop2': (US, dict(age=-0.6), {'expressive.expressive': 3.5}),
    'gag': (UK, dict(pitch_range=1.5), {'expressive.expressive': 4.0, 'emotions.happy': 1.0}),
    'pa': (UK, {}, {'expressive.expressive': 2.0}),
    'god': (UK, dict(deep=1.5, age=1.0, authoritative=1.5), {'expressive.expressive': 3.0}),
}
# How strongly British. Ford, an alien passing as English, is a touch lighter.
LEAN = {'ford': 0.3, 'jeltz': 0.3, 'guard': 0.32, 'frankie': 0.25}


def text_for(w): return CALM[w][1] if w in CALM else CAST[w]['ref']


def dose(off):
    """Pitch steering for a shift of `off` semitones. Raising is far stronger than lowering."""
    return float(np.clip(off / 4.5 if off > 0 else off / 1.4, -2.2, 1.5))


def shaped(w, e, pitch=0.0, extra=0.0):
    acc, d, _ = SHAPE[w]; d = {'clean': 1.0, 'pitch_range': 0.5, **d}
    d['pitch_range'] = min(d['pitch_range'], 1.0)
    if acc == 'deu': d['deu'] = 1.2
    elif acc == UK: d[UK] = Z.toward(e, UK, LEAN.get(w, 0.36) + extra, 2.2)
    else: d[US] = Z.toward(e, US, 0.2, 1.0)
    if pitch: d['pitch'] = pitch
    return Z.steer(e, d)


def off_by(w, f0):
    """Semitones outside the wanted range (positive when too low)."""
    lo, hi = CAST[w]['f0']
    if not f0: return 0.0
    return 12 * np.log2(lo / f0) if f0 < lo else 12 * np.log2(hi / f0) if f0 > hi else 0.0


def perform(job):
    """One reading of a shaped voice. Runs in a thread and touches only the server."""
    q, c = job; w = c['w']; acc, _, ctl = SHAPE[w]
    seed = zlib.crc32(c['id'].encode()) % 100000; t = c['t']
    v = shaped(w, c['e'], c['pitch'], c['extra'])
    try: return Z.speak(v, text_for(w), seed + t, 'en_gb' if acc == UK else 'en_us', 14.5 * CAST[w]['pace'], ctl if t < 2 else {'expressive.expressive': 1.5})
    except Exception as e: print('failed', c['id'], e, flush=True); return np.zeros(0, np.float32)


def run(q, jobs):
    import listen as L, choose
    todo = [j for j in jobs if not os.path.exists(f"{q}/out/s-shape/{j[1]['id']}.zip")]
    with ThreadPoolExecutor(8) as ex:
        for i in range(0, len(todo), 16):
            batch = todo[i:i + 16]
            for _, c in batch:
                lo, hi = CAST[c['w']]['f0']; f0 = c['o']['f0']
                c.update(e=Z.encode(record.read(c['f'])[1][0], record.KEEP), best=None, extra=0.0,
                         pitch=dose(12 * np.log2((lo * hi) ** 0.5 / f0)) if off_by(c['w'], f0) else 0.0)
            live = batch
            for t in range(3):
                for _, c in live: c['t'] = t
                nxt = []
                for (q_, c), a in zip(live, list(ex.map(perform, live))):
                    if len(a) < Z.SR * 3: nxt.append((q_, c)); continue
                    w = c['w']; acc = SHAPE[w][0]; y = L.to16(a, Z.SR); mos = L.natural(y); uk, us = choose.classify(y); f0 = L.pitch(y)[0]
                    fit = uk if acc == UK else us if acc == US else 1 - us; off = off_by(w, f0); s = mos + 2 * fit - 0.3 * abs(off)
                    if not c['best'] or s > c['best'][0]: c['best'] = (s, a, y, [uk, us])
                    if fit > 0.75 and mos > 3.9 and abs(off) < 1.5: continue
                    if fit <= 0.75: c['extra'] += 0.07
                    if off:
                        lo, hi = CAST[w]['f0']; c['pitch'] = float(np.clip(c['pitch'] + dose(12 * np.log2((lo * hi) ** 0.5 / f0)), -2.5, 2.0))
                    nxt.append((q_, c))
                live = nxt
                if not live: break
            for _, c in batch:
                if not c['best']: print('failed', c['id']); continue
                _, a, y, accent = c['best']; text = text_for(c['w'])
                o, emb = L.listen(y, [text]); o['acc'] = accent
                record.save(f"{q}/out/s-shape/{c['id']}.zip", {'id': c['id'], 'w': 'shape', 'job': {'id': c['id'], 'who': c['w'], 'text': text}, 'takes': [o]}, [soxr.resample(a, Z.SR, record.KEEP)], [emb], record.KEEP)
                print(c['id'], f"miss={o['miss']} mos={o.get('mos')} f0={o.get('f0')} A={o.get('A')} acc={accent} {o['speech']}s", flush=True)
                c['best'] = None


if __name__ == '__main__':
    import glob
    q, only = sys.argv[1], sys.argv[2:]
    os.makedirs(f'{q}/out/s-shape', exist_ok=True)
    jobs = []
    for f in sorted(glob.glob(f'{q}/out/a*/*.zip')):
        m = record.read(f, False)[0]; w = m['job']['who']
        if (only and w not in only) or not m['takes'][0].get('f0'): continue
        jobs.append((q, {'id': m['id'], 'w': w, 'f': f, 'o': m['takes'][0]}))
    # parts with a single audition also try a spare voice of the same sex and a nearby pitch
    have = {}
    for _, c in jobs: have[c['w']] = have.get(c['w'], 0) + 1
    spare = [c for _, c in jobs if have[c['w']] > 2 and c['id'].endswith(('-2', '-3'))]
    for w in list(have):
        if have[w] > 1: continue
        lo, hi = CAST[w]['f0']; mid = (lo * hi) ** 0.5
        ok = [c for c in spare if CAST[c['w']]['sex'] == CAST[w]['sex']]
        if not ok: continue
        c = min(ok, key=lambda c: abs(np.log(c['o']['f0'] / mid))); spare.remove(c)
        jobs.append((q, {**c, 'id': f'{w}-x', 'w': w}))
    # keep the auditions nearest each part's register
    keep = []
    for w in have:
        mine = sorted([j for j in jobs if j[1]['w'] == w], key=lambda j: abs(off_by(w, j[1]['o']['f0'])) - j[1]['o']['mos'])
        keep += mine[:4 if CAST[w]['n'] >= 6 else 2]
    jobs = keep
    order = list(CAST); jobs.sort(key=lambda j: order.index(j[1]['w']))
    run(q, jobs)
