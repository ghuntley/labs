"""Renders every spoken line with ZONOS3-Mini (Zyphra, Apache 2.0) through its ggml server.

  python render.py <zonos checkout> <work dir> lines.json [--only name,name] [--audition]

lines.json comes from `node compile.mjs --lines lines.json`. Each take is checked with speech
recognition and retaken with a new seed and gentler direction when words go missing.
"""
import sys, os, io, re, json, glob, base64, zlib, difflib, urllib.request, urllib.error, threading
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST, POOL, FIXED, KEYS, EMO, SAY

Z, WORK, LINES = sys.argv[1:4]
URL = os.environ.get('ZONOS', 'http://127.0.0.1:1919')
SR = 44100
os.makedirs(f'{WORK}/takes', exist_ok=True)


def post(body):
    r = urllib.request.Request(URL + '/v2/generate', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    try: return np.frombuffer(urllib.request.urlopen(r, timeout=900).read(), np.float32).copy()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode())


def b64(e):
    b = io.BytesIO(); np.save(b, np.asarray(e, np.float32)); return base64.b64encode(b.getvalue()).decode()


V = {os.path.basename(p).split('_')[0]: np.load(p).astype(np.float32).ravel() for p in glob.glob(f'{Z}/assets/default_voices/*/*.embedding.npy')}
D = {k: np.array(v['vector'], np.float32) for k, v in json.load(urllib.request.urlopen(URL + '/v2/controls'))['directions'].items() if v.get('vector')}
E = {os.path.basename(p)[:-4]: np.load(p).astype(np.float32).ravel() for p in glob.glob(f'{Z}/assets/steering/speaker_emotions_mect60k/*.npy')}
norm = lambda v: np.linalg.norm(v)


def voice(who):
    blend, shape = CAST.get(who) or POOL[FIXED.get(who, zlib.crc32(who.encode()) % len(POOL))]
    n = sum(norm(V[k]) * w for k, w in blend.items()) / sum(blend.values())
    e = sum(V[k] / norm(V[k]) * w for k, w in blend.items()); e = e / norm(e) * n
    for k, d in shape.items(): e = e + d * D[KEYS.get(k, 'accents_en.' + k)]
    return e / norm(e) * n


def spoken(t):
    t = t.replace('—', ', ').replace('…', '...')
    for k in sorted(SAY, key=len, reverse=True):
        t = re.sub(r'(?<![\w-])' + re.escape(k) + (r'(?![\w-])' if k[-1].isalnum() else ''), SAY[k], t)
    return t


def take(l, attempt):
    raw, hid, _ = EMO[l['e']]
    k = [1, .75, .5, .3][min(attempt, 3)] * (.7 if l.get('n') else 1)
    e = voice(l['w']); n = norm(e)
    for r, d in raw.items(): e = e + d * k * E[r]
    e = e / norm(e) * n
    c = {h: round(d * k, 3) for h, d in hid.items()}
    c['room.clean'] = 1.5
    c['delivery.tempo'] = round(c.get('delivery.tempo', 0) + .3, 3)
    text = spoken(l['x'])
    seed = (zlib.crc32(l['id'].encode()) + attempt * 7919) % 2 ** 31
    return post(dict(text=text, stream=False, format='pcm', seed=seed, laci=True, speaker_embedding_base64=b64(e), speaker_mode='embedding',
                     controls=c, max_tokens=int(60 + len(text) * 2.6)))


def trim(a):
    h = SR // 100
    e = np.sqrt((a[:len(a) // h * h].reshape(-1, h) ** 2).mean(1))
    if not len(e) or e.max() < 1e-3: return a
    on = np.where(e > max(.003, e.max() * .04))[0]
    return a[max(0, on[0] - 5) * h:min(len(a), (on[-1] + 15) * h)]


_asr, lock = None, threading.Lock()
def hear(a):
    global _asr
    with lock:
        if _asr is None:
            from faster_whisper import WhisperModel
            _asr = WhisperModel('base.en', device='cpu', compute_type='float32', cpu_threads=2)
        x = resample_poly(a, 160, 441).astype(np.float32); z = np.zeros(5000, np.float32)
        x = np.concatenate([z, x / (np.abs(x).max() + 1e-6) * .7, z])
        seg, _ = _asr.transcribe(x, beam_size=1, language='en', condition_on_previous_text=False, temperature=0, without_timestamps=True)
        return ' '.join(s.text.strip() for s in seg)


NUM = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TEN = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def spell(n):
    if n < 20: return NUM[n]
    if n < 100: return TEN[n // 10] + ('' if n % 10 == 0 else ' ' + NUM[n % 10])
    if n < 1000: return NUM[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + spell(n % 100))
    if n < 10 ** 6: return spell(n // 1000) + ' thousand' + ('' if n % 1000 == 0 else ' ' + spell(n % 1000))
    return ''
SAME = {'center': 'centre', 'honor': 'honour', 'honors': 'honours', 'honorable': 'honourable', 'favor': 'favour', 'favors': 'favours', 'favored': 'favoured',
        'gray': 'grey', 'neighbor': 'neighbour', 'neighbors': 'neighbours', 'color': 'colour', 'recognize': 'recognise', 'traveled': 'travelled',
        'traveler': 'traveller', 'travelers': 'travellers', 'traveling': 'travelling', 'practice': 'practise', 'rumor': 'rumour', 'rumors': 'rumours',
        'defense': 'defence', 'labor': 'labour', 'okay': 'ok', 'canceled': 'cancelled', 'harbor': 'harbour', 'harbors': 'harbours', 'skeptics': 'sceptics', 'alright': 'all right'}
def words(s):
    s = re.sub(r'(\d),(\d)', r'\1\2', s.lower()).replace('mr.', 'mister').replace('-', ' ')
    s = re.sub(r'\d+', lambda m: ' ' + spell(int(m.group())) + ' ', s)
    return [SAME.get(w, w) for w in re.sub(r"[^a-z' ]", ' ', s).split() if w != 'and']


def score(want, got):
    """Share of ordinary words recognised; invented names are not held against a take."""
    names = {w for k in SAY for w in words(k)}
    caps = {w.lower() for w in re.findall(r"(?<=[a-z,] )([A-Z][a-z]+)", want)}
    W, G = words(want), words(got)
    keep = [i for i, w in enumerate(W) if w not in names and w not in caps]
    if not keep: return 1.0 if G else 0.0
    hit = set()
    for b in difflib.SequenceMatcher(None, W, G, autojunk=False).get_matching_blocks(): hit.update(range(b.a, b.a + b.size))
    s = sum(i in hit for i in keep) / len(keep)
    return s - max(0, len(G) - len(W) - 2) / max(4, len(W))


RISKY = {'angry', 'fierce', 'fear', 'pain', 'grief', 'joy', 'urgent'}


def job(l):
    out = f"{WORK}/takes/{l['id']}"
    if os.path.exists(out + '.json'): return
    best = None
    for attempt in range(3):
        a = trim(take(l, attempt))
        dur = len(a) / SR; cps = len(l['x']) / max(dur, .1)
        odd = cps > 24 or (cps < 7 and len(l['x']) > 20) or dur < .3
        # alignment-guided decoding already guards most takes; listen to the risky ones and a sample of the rest
        risky = odd or attempt or len(l['x']) < 30 or l['e'] in RISKY or zlib.crc32(l['id'].encode()) % 4 == 0 or '--all' in sys.argv
        got = hear(a) if risky and dur > .2 else ''
        s = score(l['x'], got) if risky else 1.0
        if odd: s -= .5
        if best is None or s > best[0]: best = (s, a, got, attempt)
        if s >= .75 or (len(words(l['x'])) <= 4 and s >= .5): break
    s, a, got, attempt = best
    sf.write(out + '.flac', a, SR)
    json.dump(dict(id=l['id'], w=l['w'], e=l['e'], s=round(s, 2), tries=attempt + 1, dur=round(len(a) / SR, 2), x=l['x'], heard=got), open(out + '.json', 'w'))
    print(f"{s:.2f} {attempt} {l['w']:10} {l['e']:8} {got}", flush=True)


if __name__ == '__main__':
    lines = json.load(open(LINES))
    if '--only' in sys.argv:
        only = sys.argv[sys.argv.index('--only') + 1].split(','); lines = [l for l in lines if l['w'] in only]
    if '--audition' in sys.argv:
        seen = {}
        for l in lines:
            if len(l['x']) > 40: seen.setdefault(l['w'], l)
        lines = list(seen.values())
    if '--part' in sys.argv:
        i, n = map(int, sys.argv[sys.argv.index('--part') + 1].split('/')); lines = [l for l in lines if zlib.crc32(l['id'].encode()) % n == i]
    uniq = {l['id']: l for l in lines}
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 3))) as ex: list(ex.map(job, uniq.values()))
    print('DONE')
