"""Force-aligns every recorded line to its words and writes lip-sync tracks for js/cast/move/track.js.

  python align.py manifest [QUEUE]     write lines.jsonl from the voice packs (QUEUE adds the direction of each take)
  python align.py build [chapter ...]  align and write assets/move/<chapter>.bin
  python align.py show CHAPTER KEY     print one alignment

Needs torch, transformers, cmudict, num2words, praat-parselmouth, scipy and ffmpeg. The recogniser is
facebook/wav2vec2-lv-60-espeak-cv-ft (Apache 2.0), kept in $MOVEWORK/ph. Alignments are cached in $MOVEWORK/al.

A track is a run of segments, three bytes each: sound, length in centiseconds, and
loudness (4 bits) | stress (2 bits) | starts a word | ends a phrase.
"""
import gzip, hashlib, json, os, re, struct, subprocess, sys, time
import numpy as np
from scipy.ndimage import uniform_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '../../..'))
sys.path.insert(0, HERE)
from phones import PHONES, VOWELS, GLIDE, words
sys.path.append(os.path.join(HERE, '../voice'))
from say import plain

GAME = f'{ROOT}/games/trainspotting'
VOICES = os.environ.get('VOICE_OUT', f'{GAME}/assets/voice')
OUT = f'{GAME}/assets/move'
WORK = os.environ.get('MOVEWORK', '/tmp/mv')
MANIFEST = f'{HERE}/lines.jsonl'
ID = {p: i for i, p in enumerate(PHONES)}
SR, HOP = 16000, 160

# What the recogniser may call each sound. Scottish vowels differ from the dictionary's, so each accepts its neighbours.
HEARS = {
    'AA': 'ɑː ɑ ɔ ɑːɹ a aː ɒ', 'AE': 'æ a', 'AH': 'ʌ ɐ ə', 'AX': 'ə ɐ ᵻ ɪ əl ʌ', 'EH': 'ɛ e ɛɹ æ', 'IH': 'ɪ ᵻ i iə ɪɹ', 'IY': 'iː i',
    'AO': 'ɔ ɔː ɔːɹ o oː oːɹ ɑː', 'UH': 'ʊ u ʉ ʊɹ', 'UW': 'uː u ʉ ju', 'ER': 'ɚ ɜː ɜ ə',
    'AY': 'aɪ aɪə aɪɚ', 'AW': 'aʊ', 'EY': 'eɪ eː e', 'OW': 'oʊ əʊ oː o', 'OY': 'ɔɪ oɪ',
    'P': 'p', 'B': 'b', 'M': 'm', 'F': 'f', 'V': 'v', 'TH': 'θ', 'DH': 'ð', 'T': 't ɾ ʔ', 'D': 'd ɾ', 'N': 'n', 'L': 'l əl ɫ', 'S': 's', 'Z': 'z s',
    'SH': 'ʃ', 'ZH': 'ʒ', 'CH': 'tʃ', 'JH': 'dʒ', 'R': 'ɹ r ɾ ɑːɹ ɔːɹ oːɹ ɛɹ ɪɹ ʊɹ', 'W': 'w', 'Y': 'j', 'K': 'k x', 'G': 'ɡ', 'NG': 'ŋ', 'HH': 'h',
}
STOPS = {'P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH'}
# Words that carry little weight in a sentence.
LIGHT = set("a an the of to in on at for and or but is am are was were be been it its it's i i'm i've i'll i'd you you're your he she we they me him her us them my his our their "
            "that this with as by from do does did have has had will would can could shall should 's so if than then there".split())
FLAGS = {'whisper': 1, 'shout': 2, 'laugh': 4, 'sing': 8, 'cry': 16, 'soft': 32, 'strained': 64, 'rush': 128}


# ------------------------------------------------------------------ manifest
def read_pack(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]
    return b, {k: (8 + n + o, l, cs / 100) for k, (o, l, cs) in json.loads(b[8:8 + n]).items()}


def manifest(q=None):
    """One row per recorded line. Without a queue, directions already in the manifest are kept."""
    import record as R
    old = {r['id']: r for r in rows()} if os.path.exists(MANIFEST) else {}
    K = R.best(q) if q else {}; F = R.refs(q) if q else {}; P = R.plan(q) if q else {}
    S = R.script(); out = []
    for ch, L in S.items():
        f = f'{VOICES}/{ch}.bin'
        if not os.path.exists(f): continue
        _, idx = read_pack(f); took = {}
        for l, J in P.get(ch, []):
            for key in l.get('keys', [l['key']]): took[key] = (J[0], K.get(J[0]['id']))
        for l in L:
            if l['key'] not in idx: continue
            o, n, d = idx[l['key']]; i = f"{ch}/{l['key']}"
            r = {'id': i, 'file': f'games/trainspotting/assets/voice/{ch}.bin', 'byteOffset': o, 'byteLength': n, 'duration': d, 'text': l['text'],
                 'speaker': l['who'], 'direction': l['mood']}
            if l['vo']: r['vo'] = True
            j, k = took.get(l['key'], (None, None))
            if k:
                tags = re.findall(r'\[([^\]]+)\]', k['text']); ref = F[j['voice']]
                how = re.sub(r'^(strong )?\w+ accent, ', '', tags[0]) if tags else ''
                r['direction'] = f"{l['mood']}: {how}" + ''.join(f' [{t}]' for t in tags[1:])
                r['aro'] = round(k['aro'] - ref['aro'], 2); r['val'] = round(k['val'] - ref['val'], 2)
            elif i in old:
                r.update({x: old[i][x] for x in ('direction', 'aro', 'val') if x in old[i]})
            out.append(r)
    open(MANIFEST, 'w').write(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in out))
    print(len(out), 'lines in', MANIFEST)


def rows(): return [json.loads(l) for l in open(MANIFEST, encoding='utf8')]


# ------------------------------------------------------------------ alignment
class Ear:
    def __init__(s):
        import torch
        from transformers import Wav2Vec2ForCTC
        torch.set_num_threads(int(os.environ.get('THREADS', os.cpu_count())))
        d = f'{WORK}/ph'
        if not os.path.exists(f'{d}/pytorch_model.bin'):
            from huggingface_hub import snapshot_download
            snapshot_download('facebook/wav2vec2-lv-60-espeak-cv-ft', local_dir=d, allow_patterns=['*.json', 'pytorch_model.bin'])
        s.t = torch; s.m = Wav2Vec2ForCTC.from_pretrained(d).eval(); V = json.load(open(f'{d}/vocab.json'))
        s.blank = V['<pad>']; s.names = list(HEARS)
        s.cols = [[V[x] for x in HEARS[n].split() if x in V] for n in s.names]
        s.col = {n: i + 1 for i, n in enumerate(s.names)}

    def __call__(s, a):
        """Log odds per 20 ms frame: column 0 is blank, then one per sound."""
        t = s.t; x = t.from_numpy(((a - a.mean()) / (a.std() + 1e-7)).astype(np.float32))[None]
        with t.inference_mode(), t.autocast('cpu', dtype=t.bfloat16): lg = s.m(x).logits[0].float()
        keep = sorted({s.blank, *(c for C in s.cols for c in C)}); at = {c: i for i, c in enumerate(keep)}
        p = t.softmax(lg[:, keep], -1).numpy()
        e = np.stack([p[:, at[s.blank]]] + [p[:, [at[c] for c in C]].sum(1) for C in s.cols], 1)
        return np.log(e + 1e-5)


def viterbi(E, toks):
    """The likeliest CTC path. -> [(first frame, last frame)] per token, and the mean log odds along it."""
    T, N = E.shape[0], len(toks); S = 2 * N + 1
    lab = np.zeros(S, int); lab[1::2] = toks
    skip = np.zeros(S, bool); skip[3::2] = lab[3::2] != lab[1:-2:2]
    em = E[:, lab]; NEG = -1e9
    dp = np.full(S, NEG); dp[0] = em[0, 0]; dp[1] = em[0, 1]; back = np.zeros((T, S), np.int8)
    for t in range(1, T):
        one = np.concatenate([[NEG], dp[:-1]]); two = np.where(skip, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        c = np.stack([dp, one, two]); k = c.argmax(0); back[t] = k; dp = c[k, np.arange(S)] + em[t]
    st = S - 1 if dp[S - 1] > dp[S - 2] else S - 2; path = np.zeros(T, int)
    for t in range(T - 1, -1, -1): path[t] = st; st -= int(back[t, st])
    spans = [[-1, -1] for _ in toks]
    for t, st in enumerate(path):
        if st % 2:
            sp = spans[st // 2]
            if sp[0] < 0: sp[0] = t
            sp[1] = t
    hit = [E[max(0, a - 1):b + 2, c].max() for (a, b), c in zip(spans, toks)]
    return spans, float(np.mean(np.exp(hit))) if hit else 0.0


def pcm(b):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'], input=b, capture_output=True).stdout, np.float32).copy()


def loudness(a):
    """Loudness per centisecond, 0..1 against the line's own peak."""
    n = len(a) // HOP + 1; x = np.pad(a, (HOP, n * HOP - len(a) + HOP))
    e = np.sqrt(uniform_filter1d(x.astype(np.float64) ** 2, 400)[HOP::HOP][:n].clip(0))
    top = max(np.percentile(e, 97), 1e-4)
    return np.clip(e / top, 0, 1.3)


def pitch(a):
    import parselmouth
    if len(a) < SR // 5: return np.zeros(len(a) // HOP + 1)
    p = parselmouth.Sound(a.astype(np.float64), SR).to_pitch_ac(time_step=0.01, pitch_floor=70, pitch_ceiling=500)
    f = p.selected_array['frequency']; out = np.zeros(len(a) // HOP + 1)
    i = np.round(p.xs() * 100).astype(int); ok = i < len(out); out[i[ok]] = f[ok]
    return out


def tokens(W):
    """[(sound, stress, word)]"""
    out = []
    for wi, (w, P, _) in enumerate(W):
        for p in P:
            s = int(p[-1]) if p[-1].isdigit() else -1; b = p.rstrip('012')
            if b == 'AH' and s == 0: b = 'AX'
            out.append((b, s, wi))
    return out


def align(ear, a, text):
    W = words(plain(text)); T = tokens(W)
    res = {'dur': len(a) / SR, 'words': W, 'toks': [], 'conf': 0.0}
    if not T or len(a) < SR // 8: return res
    pad = np.zeros(SR // 10, np.float32); E = ear(np.concatenate([pad, a, pad]))
    if len(E) < len(T) + 2: return res
    spans, conf = viterbi(E, [ear.col[b] for b, _, _ in T])
    r = (len(a) + 2 * len(pad)) / SR / len(E)
    res['toks'] = [[b, s, wi, round(max(0, f0 * r - 0.1), 3), round(max(0, (f1 + 1) * r - 0.1), 3)] for (b, s, wi), (f0, f1) in zip(T, spans)]
    res['conf'] = round(conf, 3)
    return res


# ------------------------------------------------------------------ segments
def is_vowel(b): return b in VOWELS or b in GLIDE


def segments(res, a, flags=0):
    """-> [[sound, start, end, loud, stress, word start, phrase end]] covering the whole clip."""
    env = loudness(a); f0 = pitch(a); n = len(env); dur = n / 100
    voiced = f0[f0 > 0]; mid = np.median(voiced) if len(voiced) > 5 else 0
    T, W = res['toks'], res['words']
    at = lambda t: min(n - 1, max(0, int(round(t * 100))))
    segs = []
    if T and res['conf'] > 0.12:
        # The recogniser marks each sound near its onset; share out the time between marks.
        on = [t[3] for t in T]
        for i, (b, s, wi, t0, t1) in enumerate(T):
            nxt = T[i + 1] if i + 1 < len(T) else None
            gap = (nxt[3] - t0) if nxt else 0.3
            last = not nxt or nxt[2] != wi
            most = (0.42 if is_vowel(b) else 0.2) if last else (0.5 if is_vowel(b) else 0.22)
            if flags & FLAGS['sing'] and is_vowel(b): most = 1.6
            end = t0 + min(gap, most)
            if last and gap > 0.22 or not nxt:  # hold on while the sound lasts
                k = at(t0 + 0.06); lim = at(min(end + (0.3 if is_vowel(b) else 0.1), t0 + gap - 0.04 if nxt else dur))
                if flags & FLAGS['sing']: lim = at(t0 + gap - 0.05) if nxt else n - 1
                while k < lim and env[k] > 0.06: k += 1
                end = max(t0 + 0.05, k / 100)
                if nxt and nxt[3] - end < 0.12: end = nxt[3]
            elif gap > most and at(t0 + gap) > at(end) and env[at(end):at(t0 + gap)].mean() > 0.1: end = t0 + gap
            segs.append([b, t0, max(end, t0 + 0.02), 0, s, i == 0 or T[i - 1][2] != wi, False, wi])
        for i in range(len(segs) - 1):
            if segs[i][2] > segs[i + 1][1]: segs[i][2] = segs[i + 1][1]
            if segs[i + 1][7] != segs[i][7] and (segs[i + 1][1] - segs[i][2] > 0.15 or W[segs[i][7]][2]): segs[i][6] = True
        segs[-1][6] = True
        # stops are marked at their release; the closure lies before it
        for i, g in enumerate(segs):
            if g[0] in STOPS:
                joined = i and abs(segs[i - 1][2] - g[1]) < 0.005
                lead = min(0.05, (g[1] - segs[i - 1][1]) * 0.5) if joined else 0.05
                if i and not joined: lead = min(lead, g[1] - segs[i - 1][2])
                if joined: segs[i - 1][2] -= lead
                g[1] = max(0, g[1] - lead)
                if i + 1 < len(segs) and abs(segs[i + 1][1] - g[2]) < 0.005 and segs[i + 1][0] not in STOPS:
                    back = max(0, min(g[2] - g[1] - 0.06, (g[2] - g[1]) * 0.5))
                    g[2] -= back; segs[i + 1][1] -= back
    # prominence of each vowel
    V = [g for g in segs if is_vowel(g[0])]
    score = []
    for g in V:
        i0, i1 = at(g[1]), max(at(g[1]) + 1, at(g[2])); e = env[i0:i1].max(); p = f0[i0:i1]; p = p[p > 0]
        g[3] = float(e); rise = 12 * np.log2(np.percentile(p, 80) / mid) if mid and len(p) else 0
        w = W[g[7]][0]
        score.append(e * 1.2 + np.clip(rise, -4, 8) * 0.12 + min(g[2] - g[1], 0.3) * 2 + {1: 0.6, 2: 0.2}.get(g[4], 0) - (0.7 if w in LIGHT else 0))
    for g in segs:
        if not is_vowel(g[0]): g[3] = float(env[at(g[1]):max(at(g[1]) + 1, at(g[2]))].max())
        g[4] = 1 if g[4] == 1 and W[g[7]][0] not in LIGHT else 0
    if V:
        # the strongest vowel in each stretch of about a second carries the beat
        order = np.argsort(score)[::-1]; taken = []; mean = np.mean(score)
        for i in order:
            g = V[i]
            if taken and score[i] < mean: break
            if any(abs(g[1] - t) < 0.7 for t in taken): continue
            g[4] = 3 if not taken or score[i] > mean + 0.6 else 2; taken.append(g[1])
    out = []
    for g in segs:
        b, t0, t1, e, s, w0, end, _ = g
        if b in GLIDE:
            m = t0 + (t1 - t0) * 0.6; x, y = GLIDE[b]
            out += [[x, t0, m, e, s, w0, False], [y, m, t1, e * 0.8, 0, False, end]]
        else: out.append([b, t0, t1, e, s, w0, end])
    # fill the gaps: silence, or sound that is not speech
    full, t = [], 0.0
    other = 'laugh' if flags & FLAGS['laugh'] else 'breath' if flags & (FLAGS['cry'] | FLAGS['strained']) else 'voice'
    def fill(t0, t1):
        i0, i1 = at(t0), at(t1) if t1 < dur else n
        if i1 - i0 < 2: return
        live = uniform_filter1d(env[i0:i1], 5) > (0.18 if segs else 0.1)
        k = 0
        while k < len(live):
            j = k
            while j < len(live) and live[j] == live[k]: j += 1
            a0, a1 = (i0 + k) / 100, (i0 + j) / 100
            if live[k] and j - k >= 8 and (not segs or j - k >= 12):
                # break unaligned sound into pulses
                step = 14 if other != 'voice' else 12
                for q in range(i0 + k, i0 + j, step):
                    z = min(i0 + j, q + step)
                    if z - q >= 3: full.append([other, q / 100, z / 100, float(env[q:z].max()), 0, False, False])
            else: full.append(['sil', a0, a1, 0, 0, False, False])
            k = j
    for g in out:
        if g[1] - t > 0.03: fill(t, g[1])
        elif full: g[1] = t
        full.append(g); t = g[2]
    if dur - t > 0.03: fill(t, dur)
    return full


def encode(segs):
    """-> bytes, three per segment."""
    C, L, A = [], [], []; t = 0
    for b, t0, t1, e, s, w0, end in segs:
        z = int(round(t1 * 100)); n = z - t
        if n <= 0:
            if b in ('P', 'B', 'M', 'F', 'V'): n = 2
            else: continue
        t += n; first = True
        while n > 0:
            k = min(n, 255); n -= k
            C.append(ID[b]); L.append(k); A.append(min(15, int(round(min(1, e) * 15))) | (s if first else 0) << 4 | (64 if w0 and first else 0) | (128 if end and n == 0 else 0))
            first = False
    return C, L, A


# ------------------------------------------------------------------ delivery
def delivery(r):
    mood, _, how = r['direction'].partition(':'); how = how.lower(); f = 0
    if mood == 'whisper' or 'whisper' in how: f |= FLAGS['whisper']
    elif mood in ('shout', 'furious') or re.search(r'raised voice|calling out|projecting|roaring|crying out', how): f |= FLAGS['shout']
    if re.search(r'\[(laughs|chuckles)\]|laughing through|cracking up|a laugh in the voice|half laughing', how): f |= FLAGS['laugh']
    if re.search(r'singing|crooning', how): f |= FLAGS['sing']
    if mood == 'grief' or re.search(r'\bsob|\bcrying\b(?! out)|tears|heartbroken|voice breaking', how): f |= FLAGS['cry']
    if not f & (FLAGS['whisper'] | FLAGS['shout']) and (mood in ('tender', 'wistful', 'dazed') or re.search(r'hushed|soft(?! and eager)|quiet|half asleep|in sleep|keeping voices low|confiding', how)): f |= FLAGS['soft']
    if mood in ('breathless', 'pain', 'panic', 'desperate') or re.search(r'gasp|groan|strained|shaking|clenched|breathless|gritted', how): f |= FLAGS['strained']
    if mood == 'manic' or re.search(r'very fast|top speed|racing|rapid|talking fast|hyperactive|tumbling', how): f |= FLAGS['rush']
    return f


# Shades the direction adds to the mood, read by js/cast/move/acting.js.
SHADES = ['', 'drowsy', 'comic', 'polite', 'mock', 'boast', 'conspir', 'hollow', 'sick', 'formal', 'sly', 'fierce', 'giddy', 'fond', 'grave', 'sheepish',
          'dry', 'tired', 'cold', 'show', 'scorn', 'fret']
SHADE_WORDS = [('sick', r'shaking and sick|hollow, weak|frail and hollow|weak and tired|weak and exhausted'),
               ('giddy', r'giddy|hyperactive|overexcited|wired'), ('polite', r'polite interview|posh diner|estate-agent|sales patter|forced charm'),
               ('mock', r'mock|overplayed|fawning|exaggerated|hidden wink|obsequious'), ('show', r'theatrical|presenter|showman|game-show|quiz host|commentator'),
               ('boast', r'boastful|swagger|showboating|preening|holding court|smooth and vain|smug'),
               ('drowsy', r'drowsy|half asleep|in sleep|sinking|far away|fading|groggy'),
               ('conspir', r'conspir|gossip|scheming|insinuat|temptation'), ('hollow', r'hollow|stunned|unsparing|lifeless|toneless|emotionless'),
               ('formal', r'formal|judicial|court|official|eulogy'), ('cold', r'icy|cold|all warmth gone'),
               ('fierce', r'tirade|aggressive|terrifying|explosive|hard-edged|hard,|forceful|gruff|brooking'),
               ('scorn', r'sneer|scorn|contempt|disdain|condescen'), ('fret', r'fret|worr|jittery|frantic'),
               ('fond', r'affection|motherly|loving|fond|good-natured'), ('grave', r'grave|solemn|weighty'), ('sheepish', r'sheepish|apolog|cringing|awkward'),
               ('tired', r'exhausted|drained|weary|drawling'), ('dry', r'\bdry\b|cynical|deadpan'),
               ('comic', r'comic timing|ironic|irony|sardonic|knowing'), ('sly', r'sly|oily|silky|calculating|wheedling')]


def shade(r):
    how = r['direction'].partition(':')[2].lower()
    return next((SHADES.index(n) for n, p in SHADE_WORDS if re.search(p, how)), 0)


# ------------------------------------------------------------------ build
def save(path, meta, views):
    V, blob = {}, bytearray()
    for k, (arr, dt, name) in views.items():
        a = np.asarray(arr, dt); V[k] = [name, len(blob), a.size]; blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    h = json.dumps({**meta, 'views': V}, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(gzip.compress(b'COM1' + struct.pack('<I', len(h)) + h + bytes(blob), 9, mtime=0))


def spoken(r): return not r.get('vo')


_ear = None


def aligned(r, clip):
    global _ear
    h = hashlib.sha1(clip + r['text'].encode()).hexdigest()[:16]; f = f'{WORK}/al/{h}.json'
    if os.path.exists(f): return json.load(open(f))
    _ear = _ear or Ear(); res = align(_ear, pcm(clip), r['text'])
    os.makedirs(f'{WORK}/al', exist_ok=True); json.dump(res, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
    return res


def build(only=()):
    by = {}
    for r in rows(): by.setdefault(r['id'].split('/')[0], []).append(r)
    for ch, L in by.items():
        if only and ch not in only: continue
        b = open(f'{VOICES}/{ch}.bin', 'rb').read(); t0 = time.time()
        keys, info, C, N, A, poor = [], [], [], [], [], []
        for r in L:
            if not spoken(r): continue
            clip = b[r['byteOffset']:r['byteOffset'] + r['byteLength']]
            res = aligned(r, clip); fl = delivery(r); a = pcm(clip)
            c, n, at = encode(segments(res, a, fl))
            if res['conf'] < 0.3: poor.append(f"{res['conf']:.2f} {r['text'][:60]}")
            q = lambda v: int(np.clip(round(128 + v * 300), 0, 255))
            keys.append(r['id'].split('/')[1]); info.append([len(C), len(c), fl, shade(r), q(r.get('aro', 0)), q(r.get('val', 0)), int(res['conf'] * 255)])
            C += c; N += n; A += at
        I = np.array(info, np.int64).reshape(-1, 7)
        save(f'{OUT}/{ch}.bin', {'phones': PHONES, 'shades': SHADES, 'keys': ' '.join(keys)},
             {'at': (I[:, 0], '<u4', 'u32'), 'n': (I[:, 1], '<u2', 'u16'), 'info': (I[:, 2:].ravel(), 'u1', 'u8'), 'c': (C, 'u1', 'u8'), 'l': (N, 'u1', 'u8'), 'a': (A, 'u1', 'u8')})
        print(f'{ch}: {len(keys)} tracks, {os.path.getsize(f"{OUT}/{ch}.bin") // 1000} KB, {time.time() - t0:.0f}s', *poor, sep='\n  ', flush=True)
    have = [ch for ch in by if os.path.exists(f'{OUT}/{ch}.bin')]
    open(f'{GAME}/js/cast/move/tracked.js', 'w').write('// Chapters with lip-sync tracks in assets/move/. Written by tests/trainspotting/move/align.py.\nexport const TRACKED = [' + ', '.join(f"'{c}'" for c in have) + '];\n')


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    if cmd == 'manifest': manifest(*a)
    elif cmd == 'build': build(a)
    elif cmd == 'show':
        r = next(r for r in rows() if r['id'].startswith(a[0] + '/') and (a[1] in r['id'] or a[1] in r['text']))
        clip = open(f"{VOICES}/{a[0]}.bin", 'rb').read()[r['byteOffset']:r['byteOffset'] + r['byteLength']]
        res = aligned(r, clip); print(r['text'], '|', r['direction'], res['conf'])
        print(' '.join(('|' if w else '') + f"{b}{['', '', '*', '**'][s]}:{t0:.2f}+{t1 - t0:.2f}/{e:.1f}" + (' //' if end else '') for b, t0, t1, e, s, w, end in segments(res, pcm(clip), delivery(r))))
