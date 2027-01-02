"""Turns the directed script into jobs for booth.py, and reports on what came back.

  node build.mjs > $TTS_HOME/script.json
  python jobs.py queue QUEUE PHASE [main|detail]
  python jobs.py retake QUEUE PHASE [id ...]
  python jobs.py review QUEUE [review-PHASE [id ...]]
  python jobs.py report QUEUE"""
import collections, glob, hashlib, json, os, re, shutil, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aloud import plain, spoken, heard, chunks
from castlist import ROLES
from delivery import MOODS
import direct as D

H = os.environ.get('TTS_HOME', '/tmp/fvo')
CPS = 16.0   # characters a second at an ordinary pace
# Emotion classes that count as landing a reading. The classifier is loose with
# forceful speech, so only the clearer cases are rewarded.
CLS = {'angry': 'angry', 'rage': 'angry', 'command': 'angry', 'scorn': 'angry disgusted', 'irked': 'angry disgusted',
       'joke': 'happy', 'laugh': 'happy', 'joy': 'happy', 'eager': 'happy surprised', 'triumph': 'happy angry', 'warm': 'happy',
       'wry': 'happy', 'smug': 'happy', 'sly': 'happy', 'pomp': 'happy', 'shock': 'surprised happy fearful', 'fear': 'fearful sad surprised',
       'urgent': 'fearful angry surprised', 'worry': 'fearful sad', 'sad': 'sad', 'sigh': 'sad', 'regret': 'sad', 'grave': 'sad',
       'ominous': 'sad fearful', 'epic': 'angry happy', 'passion': 'angry happy', 'wonder': 'happy surprised'}


# Where Drama 3's readings sit differently from the table in delivery.py.
AIM = {'menace': (-0.05, -0.1), 'hush': (-0.04, 0.0), 'wonder': (0.03, 0.06), 'tense': (0.06, -0.06), 'worry': (0.05, -0.08),
       'joke': (0.08, 0.1), 'laugh': (0.1, 0.12), 'epic': (0.08, 0.0), 'warm': (0.0, 0.08), 'firm': (0.06, -0.03), 'sly': (0.0, 0.04),
       'sad': (-0.1, -0.1), 'fear': (0.16, -0.06), 'urgent': (0.15, -0.03), 'passion': (0.14, 0.0), 'rite': (0.08, -0.03), 'command': (0.12, -0.05),
       'scorn': (0.08, -0.08), 'irked': (0.1, -0.07)}


def script(): return json.load(open(f'{H}/script.json'))


def pieces(l):
    """(job id, words) for each piece of a line. Identical lines share one recording."""
    out = []
    own = D.NOTES.get(l['id'], '')
    for c in chunks(plain(l['t']), 300):
        k = json.dumps([l['who'], l['mood'], weight(l), c, own])
        out.append((hashlib.sha1(k.encode()).hexdigest()[:12], c))
    return out


def weight(l):
    """How hard a line is played. The narrator colours a scene; the cast lives in it."""
    if l['who'] != 'N': return 1.0
    return {'detail': 0.5, 'outcome': 0.7, 'prompt': 0.7}.get(l['kind'], 0.85)


def strong(m): return bool(MOODS[m]['hot']) or abs(MOODS[m]['aro']) + abs(MOODS[m]['val']) >= 0.2


def job(l, jid, text, refs, salt=0, extra=0):
    who, mood, kind = l['who'], l['mood'], l['kind']
    M, R = MOODS[mood], ROLES[who]
    k, n = weight(l), len(text.split())
    fam = f"{who}-{D.DIR[mood]['fam']}"
    ref = fam if fam in refs and kind != 'detail' else who
    seed = zlib.crc32(jid.encode()) % 100000 + salt * 1000
    P = lambda i=0, push=False: D.prompt(l['id'], who, mood, kind, text, i, push, spoken, strong(mood) and kind != 'detail')
    first = P()
    exp = 0.4 + len(text) / (CPS * R['pace'] * M['rate']) + 0.3 * len(re.findall(r'[.!?]\s', text))
    exp += 0.9 * len(re.findall(r'\[(laughs|sighs)\]', first)) + 0.4 * first.count('[short pause]')
    hot = 1 if (M['hot'] and who != 'N') or mood in ('hush', 'laugh') else 0
    own = l['id'] in D.NOTES
    aro, val = AIM.get(mood, (M['aro'] * 0.8, M['val'] * 0.7))
    feel = dict(aro=round(aro * k, 3), val=round(val * k, 3), emo=CLS.get(mood, '').split() if kind != 'detail' else [], live=0 if mood == 'flat' else 1)
    takes = [dict(text=first, seed=seed)]
    least, floor = 1, -9
    arc = D.NOTES.get(l['id'], '').count('] ') > 1
    if kind != 'detail' and n > 3 and strong(mood) and not arc and (who != 'N' or mood in ('sad', 'fear', 'triumph', 'shock')): floor = -0.15 if who != 'N' else -0.3
    least += extra
    for i in range(1, least): takes.append(dict(text=P(i), seed=seed + i))
    if floor > -9:
        takes.append(dict(text=P(push=True), seed=seed + 11, when='push'))
    takes += [dict(text=P(1), seed=seed + 21, when='fix', opt={'temperature': 0.85}),
              dict(text=P(2), seed=seed + 22, when='fix', ref=who, opt={'temperature': 0.8, 'top_p': 0.85}),
              dict(text=f"[{D.DIR[mood]['narr'] if who == 'N' else D.DIR[mood]['say'][0]}] {spoken(text)}", seed=seed + 23, when='fix', ref=who,
                   opt={'temperature': 0.75, 'top_p': 0.8})]
    want = list(dict.fromkeys([text, heard(text), spoken(text)]))
    j = dict(id=jid, line=l['id'], who=who, mood=mood, kind=kind, ref=ref, voice=who, w=ref, want=want, exp=round(exp, 2), words=n,
             feel=feel, hot=hot, takes=takes, min=least, floor=floor)
    if who == 'Dorwin': j.update(need=0.7, lost=16)
    return j


def all_jobs(refs, **kw):
    out = {}
    for l in sorted(script(), key=lambda l: l['kind'] == 'detail'):
        for jid, c in pieces(l):
            if jid not in out: out[jid] = job(l, jid, c, refs, **kw)
    return out


def group(jobs, size=150):
    """Keep each voice's lines together, in runs short enough to share between workers."""
    by = collections.defaultdict(list)
    for j in jobs: by[j['ref']].append(j)
    out = []
    for ref, L in sorted(by.items(), key=lambda x: -sum(j['exp'] for j in x[1])):
        run, g = 0, 0
        for j in L:
            if run > size: run, g = 0, g + 1
            j['w'] = f'{ref}.{g}'; run += j['exp']; out.append(j)
    return out


def put(q, phase, jobs):
    os.makedirs(f'{q}/jobs', exist_ok=True)
    with open(f'{q}/jobs/{phase}.tmp', 'w') as f: json.dump(jobs, f)
    os.replace(f'{q}/jobs/{phase}.tmp', f'{q}/jobs/{phase}.json')
    print(f"{phase}: {len(jobs)} jobs, {sum(j['exp'] for j in jobs) / 60:.0f} min of speech")


def collect(q):
    """Mirror finished takes to $TTS_HOME/out and return {id: (rank, take, path)} of the best."""
    best = {}
    for d in sorted(glob.glob(f'{q}/out/*')):
        ph = os.path.basename(d)
        if ph.startswith('a0'): continue
        loc = f'{H}/out/{ph}'; os.makedirs(loc, exist_ok=True)
        have = set(os.listdir(loc))
        new = [f[:-5] for f in os.listdir(d) if f.endswith('.json') and f not in have]
        def get(i):
            meta = open(f'{d}/{i}.json', 'rb').read()
            if json.loads(meta)['best'] is not None: shutil.copyfile(f'{d}/{i}.flac', f'{loc}/{i}.flac')
            open(f'{loc}/{i}.json', 'wb').write(meta)
        with ThreadPoolExecutor(24) as ex: list(ex.map(get, new))
    for f in sorted(glob.glob(f'{H}/out/*/*.json')):
        r = json.load(open(f)); i = os.path.basename(f)[:-5]
        if r['best'] is None: continue
        t = next(t for t in r['takes'] if t['i'] == r['best']); t['tries'] = len(r['takes']); t['wallall'] = sum(x.get('wall', 0) for x in r['takes'])
        rank = (t['ok'], t['score'] - (1.5 if t.get('lost', 0) >= 8 else 0))
        if i not in best or rank > best[i][0]: best[i] = (rank, t, f[:-5] + '.flac')
    return best


def report(q):
    refs = json.load(open(f'{H}/refs/refs.json')); J = all_jobs(refs); B = collect(q)
    R = [(J[i], B[i][1]) for i in B if i in J]
    avg = lambda L, k: np.mean([t[k] for _, t in L if k in t] or [0])
    G = collections.defaultdict(list)
    for j, t in R: G[j['mood']].append((j, t))
    for m, L in sorted(G.items(), key=lambda x: -len(x[1])):
        print(f"{m:8} {len(L):4} aro {avg(L, 'daro'):+.2f} ({np.mean([j['feel']['aro'] for j, _ in L]):+.2f}) val {avg(L, 'dval'):+.2f} ({np.mean([j['feel']['val'] for j, _ in L]):+.2f}) "
              f"hit {avg(L, 'hit'):.2f} feel {avg(L, 'feel'):+.2f} mos {avg(L, 'mos'):.2f} sim {avg(L, 'sim'):.2f} tries {avg(L, 'tries'):.1f} bad {sum(not t['ok'] for _, t in L)}")
    sp = sum(t['speech'] for _, t in R); wall = sum(t['wallall'] for _, t in R)
    print(f"{len(R)}/{len(J)} takes, {sp / 60:.1f} min, acc {avg(R, 'acc'):.3f}, mos {avg(R, 'mos'):.2f}, sim {avg(R, 'sim'):.2f}, feel {avg(R, 'feel'):+.2f}, "
          f"tries {avg(R, 'tries'):.2f}, {wall / max(sp, 1):.1f}x real time, {collections.Counter(t['why'] or 'ok' for _, t in R)}")
    for j, t in sorted(((j, t) for j, t in R if not t['ok']), key=lambda x: x[1]['score'])[:60]:
        print(f"  {j['line']} {t['why']} {t['acc']:.2f} {t['mos']:.2f} {t['sim']:.2f} {j['who']}/{j['mood']}: {j['want'][0][:80]} => {t['heard'][:80]}")


def doubt(j, t):
    """Why a take that passed may still deserve another try."""
    if not t['ok']: return t['why']
    if j['who'] != 'Dorwin' and t.get('lost', 0) >= 8: return 'dropped'
    if t['mos'] < (2.0 if t['speech'] < 1.6 else 2.5 if j['hot'] else 3.2): return 'rough'
    if t['speech'] >= 3 and t['sim'] < (0.3 if j['hot'] else 0.42): return 'unlike'
    if j['who'] != 'N' and j['kind'] == 'dialogue' and t['feel'] < -0.25 and j['mood'] != 'flat': return 'flat'
    return ''


def review(q, phase=None, *also):
    refs = json.load(open(f'{H}/refs/refs.json')); J = all_jobs(refs); B = collect(q)
    tried = {os.path.basename(f)[:-5] for f in glob.glob(f'{H}/out/*review*/*.json')}
    found = {i: ('asked' if j['line'] in also else doubt(j, B[i][1])) for i, j in J.items() if i in B and i not in tried}
    found = {i: w for i, w in found.items() if w}
    for i, w in found.items():
        t = B[i][1]; print(f"  {J[i]['line']} {w} {J[i]['who']}/{J[i]['mood']} mos{t['mos']} sim{t['sim']}: {J[i]['want'][0][:70]} => {t['heard'][:70]}")
    print(len(found), 'to review', collections.Counter(found.values()))
    if phase and found:
        R = all_jobs(refs, salt=1 + zlib.crc32(phase.encode()) % 50, extra=1)
        out = []
        for i, w in found.items():
            j = R[i]
            if j['who'] != 'Dorwin': j['lost'] = 8
            if w == 'asked': j['need'] = 0.95
            if w == 'rough': j['mosmin'] = 2.6 if j['hot'] else 3.3
            if w == 'unlike': j['simmin'] = 0.45
            out.append(j)
        put(q, phase, group(out))


if __name__ == '__main__':
    cmd, q, *args = sys.argv[1:]
    if cmd == 'report': report(q); sys.exit()
    if cmd == 'review': review(q, *args); sys.exit()
    refs = json.load(open(f'{H}/refs/refs.json'))
    if cmd == 'queue':
        part = args[1] if len(args) > 1 else 'main'
        queued = {j['id'] for f in glob.glob(f'{q}/jobs/*.json') if not os.path.basename(f).startswith('a0') for j in json.load(open(f))}
        put(q, args[0], group([j for i, j in all_jobs(refs).items() if (j['kind'] == 'detail') == (part == 'detail') and j['ref'] in refs and i not in queued]))
    elif cmd == 'retake':
        B = collect(q); J = all_jobs(refs, salt=1 + zlib.crc32(args[0].encode()) % 50, extra=1)
        ids = set(args[1:])
        put(q, args[0], group([j for i, j in J.items() if ((j['line'] in ids or i in ids) if ids else (i in B and not B[i][1]['ok']))]))
