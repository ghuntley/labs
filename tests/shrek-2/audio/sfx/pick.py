"""Chooses among the candidates fetch.py found, by listening to them.

  python pick.py [name ...]        score candidates and write sources.json
  python pick.py --show [name ...] list what was chosen and the runners-up

Each candidate is cut the way the game will use it and compared with a description of the wanted sound
by LAION CLAP (laion/larger_clap_general in $SFX/clap). sources.json records the choice and the cut,
so build.py needs neither the search nor the listener.
"""
import json, math, os, pickle, re, sys
import numpy as np, soxr
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import cut, dsp, fetch
from dsp import SR, N
from wants import WANTS

# Sounds that are a stretch of something rather than a hit.
SPAN = set('gallop rumble heartbeat pour sizzle fuse bubbling purr fire_breath wave crowd_cheer crowd_laugh applause baby_cry carriage_roll rewind s_tick s_gust s_cheer munch'.split())
HEAD = set('door_open door_creak knock lock unlock chain gate drawbridge lever sword_draw bow_draw catapult breath gulp slurp sniff bray whinny howl coo wings hairball '
           'crowd_gasp crowd_aww cuckoo clock_chime cash whistle roll carriage_stop sneeze burp fart record_scratch slide_whistle s_owl s_bird s_woodpecker s_gull s_creak '
           's_laugh s_cow s_chicken s_dog s_steam s_shout s_clink crumble debris thunder roar dragon_roar meow hiss oink bark ribbit caw fire_whoosh'.split())
# Hand corrections after review: name -> [ids] to use, or ids never to use.
FORCE, BAN = {}, set()
if os.path.exists(f'{HERE}/fixes.json'):
    _f = json.load(open(f'{HERE}/fixes.json')); FORCE = _f.get('force', {}); BAN = set(_f.get('ban', []))
SKIP = re.compile(r'^(grunt|hurt|ko)_')  # performed by the cast, see ../voice/efforts.py
UNWANTED = ['people talking', 'music playing', 'traffic and car engines', 'electronic synthesizer noise', 'microphone handling noise and distortion']


def how(name):
    w = WANTS[name]
    return w['mode'] if w['mode'] in ('many', 'bed') else 'span' if name in SPAN else 'head' if name in HEAD else 'hit'


def clips(x, name, mode=None, at=None):
    """-> (clips, at) for one recording."""
    w = WANTS[name]; mode = mode or how(name)
    if mode == 'bed':
        xf = 2.0 if w['dur'] > 12 else 1.0
        a = cut.steady(x, w['dur'], xf) if at is None else at
        return ([dsp.loop(x[a:], w['dur'], xf)] if a is not None else []), a
    if mode == 'many':
        c = cut.many(x, w['dur'], w['n'])
        if not c and len(x) < N(3): c = [y for y in [cut.one(x, w['dur'])] if y is not None]
        return c, None
    y = cut.one(x, w['dur'], mode)
    return ([y] if y is not None and len(y) > N(0.03) else []), None


class Ears:
    def __init__(s):
        import torch
        from transformers import ClapModel, ClapProcessor
        torch.set_num_threads(int(os.environ.get('THREADS', os.cpu_count())))
        s.t = torch; s.m = ClapModel.from_pretrained(f'{fetch.SFX}/clap').eval(); s.p = ClapProcessor.from_pretrained(f'{fetch.SFX}/clap')
        s.f = f'{fetch.SFX}/ears.pkl'; s.c = pickle.load(open(s.f, 'rb')) if os.path.exists(s.f) else {}

    def _v(s, r):
        v = (r.pooler_output if hasattr(r, 'pooler_output') else r).numpy(); return v / np.linalg.norm(v, axis=1, keepdims=True)

    def text(s, T):
        with s.t.inference_mode(): return s._v(s.m.get_text_features(**s.p(text=T, return_tensors='pt', padding=True)))

    def audio(s, items):
        todo = [(k, x) for k, x in items if k not in s.c]
        for i in range(0, len(todo), 8):
            B = todo[i:i + 8]; A = []
            for _, x in B:
                y = dsp.norm(dsp.mono(x)[:N(10)], 0.5)
                if len(y) < N(1.5): y = np.tile(np.pad(y, (0, N(0.25))), 4)[:N(2.5)]
                A.append(soxr.resample(y, SR, 48000).astype(np.float32))
            with s.t.inference_mode(): V = s._v(s.m.get_audio_features(**s.p(audio=A, sampling_rate=48000, return_tensors='pt')))
            for (k, _), v in zip(B, V): s.c[k] = v
        return [s.c[k] for k, _ in items]

    def save(s): pickle.dump(s.c, open(s.f, 'wb'))


def words(q): return {w.rstrip('s') for w in re.findall(r'[a-z]{3,}', q.lower())} - {'the', 'and', 'with', 'sound', 'ambience', 'foley', 'loop'}


def judge(name, C, ears, D, idx, U):
    w = WANTS[name]; mode = how(name); rows = []
    for c in C:
        if c['id'] in BAN or fetch.UNFIT.search(c['title'] + ' ' + c['desc']): continue
        try: x = dsp.load(fetch.path(c['id']), most=120)
        except Exception: continue
        if len(x) < N(0.03): continue
        cl, at = clips(x, name)
        if not cl: continue
        probe = np.concatenate([np.pad(y, (0, N(0.15))) for y in cl]) if mode == 'many' else cl[0]
        rows.append(dict(c=c, cl=cl, at=at, probe=probe, raw=x))
    if not rows: return []
    V = ears.audio([(f"{name}/{r['c']['id']}/{mode}/{w['dur']}", r['probe']) for r in rows])
    want = words(w['q'])
    for r, v in zip(rows, V):
        sims = D @ v; own = float(sims[idx[name]])
        r['fit'] = own; r['rel'] = own - float(np.sort(sims)[-8:].mean())
        c = r['c']; txt = words(c['title']) ; hit = len(want & txt) / max(1, min(3, len(want)))
        s = 10 * own + 6 * r['rel'] + 0.8 * min(1, hit) + 0.25 * math.log10(10 + c['dl']) + 0.1 * (c['stars'] - 3.5 if c['votes'] >= 3 else 0)
        x = r['raw']; e = dsp.env(x, 0.02)
        if mode == 'bed':
            s -= 1.5 * float((U @ v).max() > own + 0.02)
            b = dsp.env(r['cl'][0], 0.25); s -= 0.15 * max(0, b.std() - 3)
            if e.max() < -50: s -= 1
        else:
            s -= 0.05 * max(0, (np.percentile(e, 10) - e.max()) + 35)  # hiss under the sound
            if (np.abs(x) > 0.995).mean() > 0.002: s -= 0.7
            if mode == 'many': s += 0.3 * min(len(r['cl']), w['n'])
            elif len(r['cl'][0]) < N(w['dur'] * 0.3): s -= 0.6
        r['score'] = s
    rows.sort(key=lambda r: -r['score'])
    return rows


def choose(name, rows):
    w = WANTS[name]; mode = how(name)
    if name in FORCE: rows = [r for i in FORCE[name] for r in rows if r['c']['id'] == i]
    if not rows: return []
    if mode == 'many':
        out, n = [], 0
        for r in rows:
            out.append(r); n += len(r['cl'])
            if n >= w['n'] or len(out) >= 3: break
        return out
    return [r for i, r in enumerate(rows[:w['n']]) if i == 0 or name in FORCE or r['score'] > rows[0]['score'] - 1.6]


def entry(name, r):
    c = r['c']; e = dict(id=c['id'], user=c['user'], title=c['title'], url=c['url'], cut=how(name))
    if r['at'] is not None: e['at'] = int(r['at'])
    return e


if __name__ == '__main__':
    a = sys.argv[1:]; show = '--show' in a; only = [x for x in a if not x.startswith('--')]
    C = json.load(open(f'{fetch.SFX}/cands.json')); f = f'{HERE}/sources.json'
    S = json.load(open(f)) if os.path.exists(f) else {}
    names = [n for n in WANTS if not SKIP.match(n)]
    ears = Ears(); D = ears.text([f"The sound of {WANTS[n]['desc']}." for n in names]); U = ears.text([f'The sound of {u}.' for u in UNWANTED])
    idx = {n: i for i, n in enumerate(names)}
    for k, n in enumerate(only or names):
        rows = judge(n, C.get(n, []), ears, D, idx, U); got = choose(n, rows)
        S[n] = [entry(n, r) for r in got]
        ids = {r['c']['id'] for r in got}
        print(f"## {n} ({how(n)})" + ('' if got else ' NOTHING'))
        for r in rows[:5 if show else 4]:
            print(f"  {'*' if r['c']['id'] in ids else ' '} {r['c']['id']:>7} {r['score']:5.2f} fit {r['fit']:.2f} {len(r['cl'])}x{len(r['cl'][0]) / SR:.1f}s {r['c']['title'][:50]}", flush=True)
        if k % 10 == 9: ears.save()
        if not show: json.dump({m: S[m] for m in names if m in S}, open(f, 'w'), indent=0, ensure_ascii=False)
    ears.save()
