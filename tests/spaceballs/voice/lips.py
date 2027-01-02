# Lip sync for every shipped line. Each clip is force-aligned to the words that were performed
# (wav2vec2 CTC through torchaudio), the words become phonemes (CMU dictionary) and the phonemes
# become a track of mouth shapes with loudness, pitch and stress beside it.
#   node tests/spaceballs/tools/compile.mjs --lines /tmp/lips/lines.json
#   python tests/spaceballs/voice/lips.py /tmp/lips      (torch, torchaudio, numpy, scipy, cmudict, num2words, ffmpeg)
# ONLY=n stops after n new clips. TH sets threads.
import os, sys, re, json, subprocess
import numpy as np
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../art'))
from pack import Pack, GAME

SR, HZ = 16000, 30
# Order matters: js/app/lips.js and the animators read these names.
VIS = ['rest', 'aa', 'eh', 'ee', 'oh', 'oo', 'mm', 'ff', 'th', 'dd', 'kk', 'ch', 'ss', 'rr']
V = {v: i for i, v in enumerate(VIS)}
VOWELS = {V[v] for v in ('aa', 'eh', 'ee', 'oh', 'oo')}
# How far the jaw drops for each shape.
JAW = np.array([0, 1, .7, .4, .75, .35, 0, .12, .25, .3, .4, .25, .15, .3])
ARPA = {'AA': 'aa', 'AE': 'aa', 'AH': 'aa', 'AY': 'aa ee', 'AW': 'aa oo', 'EH': 'eh', 'EY': 'eh ee', 'IH': 'ee', 'IY': 'ee', 'Y': 'ee',
        'AO': 'oh', 'OW': 'oh oo', 'OY': 'oh ee', 'UH': 'oo', 'UW': 'oo', 'W': 'oo', 'ER': 'rr', 'R': 'rr',
        'M': 'mm', 'B': 'mm', 'P': 'mm', 'F': 'ff', 'V': 'ff', 'TH': 'th', 'DH': 'th', 'S': 'ss', 'Z': 'ss',
        'SH': 'ch', 'ZH': 'ch', 'CH': 'ch', 'JH': 'ch', 'T': 'dd', 'D': 'dd', 'N': 'dd', 'L': 'dd', 'K': 'kk', 'G': 'kk', 'NG': 'kk', 'HH': None}
RULES = [('tch', 'ch'), ('sch', 'ch'), ('sh', 'ch'), ('ch', 'ch'), ('th', 'th'), ('ph', 'ff'), ('ck', 'kk'), ('ng', 'kk'), ('qu', 'kk oo'), ('wh', 'oo'),
         ('oo', 'oo'), ('ee', 'ee'), ('ea', 'ee'), ('ou', 'aa oo'), ('ow', 'oh oo'), ('oa', 'oh'), ('ai', 'eh ee'), ('ay', 'eh ee'), ('oi', 'oh ee'), ('oy', 'oh ee'), ('au', 'oh'), ('aw', 'oh'), ('er', 'rr'), ('ir', 'rr'), ('ur', 'rr'), ('gh', ''),
         ('a', 'aa'), ('e', 'eh'), ('i', 'ee'), ('o', 'oh'), ('u', 'aa'), ('y', 'ee'), ('w', 'oo'), ('r', 'rr'), ('m', 'mm'), ('b', 'mm'), ('p', 'mm'), ('f', 'ff'), ('v', 'ff'),
         ('s', 'ss'), ('z', 'ss'), ('x', 'kk ss'), ('c', 'kk'), ('k', 'kk'), ('g', 'kk'), ('q', 'kk'), ('j', 'ch'), ('t', 'dd'), ('d', 'dd'), ('n', 'dd'), ('l', 'dd'), ('h', None)]
OWN = {'drooidia': 'D R UW1 IY0 D IY0 AH0', 'drooey': 'D R UW1 IY0', 'drooish': 'D R UW1 IH0 SH', 'scroob': 'S K R UW1 B', 'dink': 'D IH1 NG K', 'dinks': 'D IH1 NG K S',
       'schwartz': 'SH W AO1 R T S', 'mogg': 'M AA1 G', 'moggs': 'M AA1 G Z', 'spaceballs': 'S P EY1 S B AO2 L Z', 'spacebucks': 'S P EY1 S B AH2 K S', 'barfolomyoo': 'B AA0 R F AA1 L AH0 M Y UW0'}
# Performance notes worth acting out.
CUES = ['laugh', 'sigh', 'gasp', 'whisper', 'shout', 'sob', 'shrug', 'nod', 'sing', 'pant', 'groan', 'sniff', 'chew', 'yawn', 'scoff', 'wince']
CUE_RE = ['laugh|chuckl|giggl|cackl|guffaw', 'sigh|exhal', 'gasp', 'whisper|hushed|under (his|her) breath|mutter|murmur', 'shout|yell|bellow|roar|scream|shriek|barking',
          'sob|weep|crying|wail|tearful', 'shrug', 'nod', 'sing|chant|croon', 'pant|out of breath|breathless|wheez', 'groan|moan|grunt|strain', 'sniff|snort|smell', 'chew|tast|savor|mouth half full|munch', 'yawn', 'scoff|snicker|snort|tut|huff', 'winc|cringe|grimac']

def pcm(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-f', 'mp3', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'], input=b, capture_output=True).stdout, np.float32).copy()

def words(text):
    from num2words import num2words
    text = re.sub(r'\[.*?\]', ' ', text).replace('’', "'").replace('—', ' ').replace('–', ' ').replace('-', ' ').replace('&', ' and ')
    text = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()[:6])) + ' ', text).replace('-', ' ')
    out = []
    for w in text.lower().split():
        w = re.sub(r"[^a-z']", '', w).strip("'")
        if w: out.append(re.sub(r'(.)\1\1+', r'\1\1', w))
    return out

_d = None
def phones(w):
    """[(viseme, weight, stressed)] for one word."""
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
    p = OWN.get(w, '').split() or (_d.get(w) or _d.get(w.rstrip('s')) or [None])[0]
    seq = []
    if p:
        for x in p:
            b, s = re.sub(r'\d', '', x), x[-1] if x[-1].isdigit() else ''
            v = ARPA.get(b)
            if b == 'AH' and s == '0': v = 'eh'
            if v is None: seq.append([None, .6, 0]); continue
            parts = v.split()
            for i, q in enumerate(parts):
                wt = (1.0 if len(parts) > 1 else 1.7) if s else .8
                if s == '1': wt *= 1.35
                seq.append([V[q], wt, 1 if s == '1' and i == 0 else 0])
    else:
        i, w2 = 0, w.replace("'", '')
        while i < len(w2):
            for g, v in RULES:
                if w2.startswith(g, i):
                    if v is None: seq.append([None, .6, 0])
                    else:
                        for q in v.split(): seq.append([V[q], 1.7 if V[q] in VOWELS else .8, 1 if V[q] in VOWELS and not any(s[2] for s in seq) else 0])
                    i += len(g); break
            else: i += 1
    for i, s in enumerate(seq):  # an h takes the shape of what follows
        if s[0] is None: s[0] = next((t[0] for t in seq[i + 1:] if t[0] is not None), V['eh'])
    return seq or [[V['eh'], 1, 0]]

class Aligner:
    def __init__(s):
        import torch, torchaudio
        torch.set_num_threads(int(os.environ.get('TH', 4)))
        b = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
        s.t, s.F, s.model = torch, torchaudio.functional, b.get_model().eval()
        s.lab = {c: i for i, c in enumerate(b.get_labels())}
    def __call__(s, a, ws):
        """-> [(start, end, confidence)] per word"""
        toks, ref = [], []
        for wi, w in enumerate(ws):
            for ch in w.upper():
                if ch in s.lab: toks.append(s.lab[ch]); ref.append(wi)
            toks.append(s.lab['|']); ref.append(-1)
        if not toks: return []
        x = s.t.from_numpy((a / (np.abs(a).max() + 1e-6) * 0.8).astype(np.float32))[None]
        with s.t.inference_mode():
            em, _ = s.model(x); em = s.t.log_softmax(em, -1)
        if em.shape[1] < len(toks) * 1.1: return []
        al, sc = s.F.forced_align(em, s.t.tensor([toks], dtype=s.t.int32), blank=0)
        spans = s.F.merge_tokens(al[0], sc[0].exp()); r = len(a) / SR / em.shape[1]
        out = [[None, None, []] for _ in ws]
        for i, sp in enumerate(spans):
            if ref[i] < 0: continue
            o = out[ref[i]]
            if o[0] is None: o[0] = sp.start * r
            o[1] = sp.end * r; o[2].append(float(sp.score))
        return [(o[0], o[1], float(np.mean(o[2]))) for o in out]

def envelope(a, n):
    h = SR / HZ; e = np.zeros(n)
    for i in range(n):
        c = int((i + .5) * h); seg = a[max(0, c - 400):c + 400]
        if len(seg): e[i] = np.sqrt((seg ** 2).mean())
    top = np.percentile(e, 95) + 1e-6
    return np.clip(e / top, 0, 1.3)

def pitch(a, n, env):
    """Semitones from the clip's median, nan where unvoiced."""
    f = np.full(n, np.nan); lo, hi = SR // 500, SR // 70
    for i in range(n):
        if env[i] < .2: continue
        c = int((i + .5) * SR / HZ); seg = a[max(0, c - 320):c + 320].astype(np.float64)
        if len(seg) < 500: continue
        seg = seg - seg.mean()
        ac = signal.fftconvolve(seg, seg[::-1])[len(seg) - 1:]
        if ac[0] <= 0: continue
        ac = ac / ac[0]; k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > .45: f[i] = np.log2(SR / k) * 12
    ok = ~np.isnan(f)
    if ok.sum() < 4: return np.zeros(n)
    f = f - np.median(f[ok]); f = np.where(np.abs(f) > 9, f - 12 * np.sign(f), f)
    idx = np.arange(n); f = np.interp(idx, idx[ok], f[ok])
    return signal.medfilt(f, 5)

def track(al, a, ws, dur):
    a = a[:int((dur + .05) * SR)]
    n = max(1, int(np.ceil(dur * HZ)))
    env = envelope(a, n); f0 = pitch(a, n, env)
    spans = al(a, ws) if ws and len(a) > 1600 else []
    conf = float(np.mean([s[2] for s in spans])) if spans else 0
    vis = np.zeros(n, int); stress = np.zeros(n); onsets = []
    if spans and conf > .08:
        for i, (t0, t1, c) in enumerate(spans):
            t0 = max(0, t0 - .03)
            nxt = spans[i + 1][0] - .03 if i + 1 < len(spans) else 1e9
            # CTC marks are brief; let a word run on while it still sounds
            end = t1 + .06
            while end < min(nxt, t1 + .6, dur) and env[min(n - 1, int(end * HZ))] > .18: end += 1 / HZ
            if nxt - end < .12: end = nxt
            end = min(max(end, t0 + .06), dur)
            P = phones(ws[i]); tot = sum(p[1] for p in P); t = t0
            onsets.append(round(t0, 2))
            for v, wt, st in P:
                d = (end - t0) * wt / tot
                f_0 = min(n - 1, int(round(t * HZ))); f_1 = min(n, max(f_0 + 1, int(round((t + d) * HZ))))
                for f in range(f_0, f_1):
                    if vis[f] in (V['mm'], V['ff']) and v not in (V['mm'], V['ff']) and f == f_0 and f_1 - f_0 > 1: continue
                    vis[f] = v
                if st: stress[min(n - 1, int((t + d / 2) * HZ))] = 1
                t += d
    # voiced sound outside the words: laughter, gasps, cries
    miss = (vis == 0) & (env > .3)
    lab = np.zeros(n, bool); i = 0
    while i < n:
        if miss[i]:
            j = i
            while j < n and miss[j]: j += 1
            if j - i >= 3 or not spans or conf <= .08: lab[i:j] = True
            i = j
        else: i += 1
    vis[lab] = np.where(env[lab] > .6, V['aa'], V['eh'])
    sm = np.convolve(env, [.25, .5, .25], 'same')
    op = np.clip(JAW[vis] * (.45 + .7 * np.minimum(sm, 1.1)), 0, 1)
    op[vis == 0] = 0
    # emphasis: stressed syllables that are also loud or high
    prom = np.clip(.55 * np.minimum(sm, 1.2) + .12 * np.maximum(f0, 0), 0, 1.4)
    emph = np.zeros(n); last = -99
    cand = sorted(((prom[max(0, i - 2):i + 3].max(), i) for i in np.nonzero(stress)[0]), reverse=True)
    taken = []
    for p, i in cand:
        if p < .5 or any(abs(i - j) < HZ * .7 for j in taken): continue
        taken.append(i); emph[i] = min(1, p)
    if not taken and n > 6: i = int(np.argmax(prom)); emph[i] = min(1, prom[i])
    q = lambda x: np.clip(np.round(x * 15), 0, 15).astype(np.uint8)
    pq = np.clip(np.round(f0 / 8 * 7 + 8), 0, 15).astype(np.uint8)
    return np.stack([(vis.astype(np.uint8) << 4) | q(op), (pq << 4) | q(emph)], 1), conf, onsets

def cues(text):
    t = text.lower(); m = 0
    for i, r in enumerate(CUE_RE):
        if re.search(r'\b(?:' + r + ')', t): m |= 1 << i
    return m

def main():
    work = sys.argv[1]; cache = f'{work}/cache'; os.makedirs(cache, exist_ok=True)
    src = open(f'{GAME}/js/lines/voice.js').read()
    index = json.loads(re.sub(r',\s*};', '}', src[src.index('= {') + 2:].strip()))
    lines = {l['key']: l for l in json.load(open(f'{work}/lines.json'))}
    takes = {}
    for r in map(json.loads, open(f'{HERE}/takes.jsonl')): takes[r['key']] = r['prompt']
    al, only, confs, out = None, int(os.environ.get('ONLY', 0)), [], {}
    for ch, v in index.items():
        pack = open(f'{GAME}/assets/voice/{ch}.mp3', 'rb').read()
        pk, meta, blob = Pack(), {}, bytearray()
        for k, (o, ln, dur) in v['clips'].items():
            l = lines.get(k, {}); prompt = takes.get(k, l.get('text', ''))
            cf = f'{cache}/{k}-{ln}.npz'
            if not os.path.exists(cf):
                al = al or Aligner()
                t, c, on = track(al, pcm(pack[o:o + ln]), words(prompt), dur)
                np.savez(cf, t=t, c=c, on=np.array(on))
                print(ch, k, f'{c:.2f}', l.get('text', '')[:50], flush=True)
                only -= 1
                if only == 0: return
            z = np.load(cf); t = z['t']; confs.append(float(z['c']))
            notes = ' '.join(re.findall(r'\[(.*?)\]', prompt + ' ' + l.get('body', ''))) + ' ' + l.get('dir', '')
            meta[k] = [len(blob) // 2, len(t), cues(notes), [int(round(x * HZ)) for x in z['on']]]
            blob += t.tobytes()
        arr = np.frombuffer(bytes(blob), np.uint8).reshape(-1, 2)
        out[ch] = (pk, dict(hz=HZ, vis=VIS, cues=CUES, rev=v['rev'], a=pk.add(arr[:, 0]), b=pk.add(arr[:, 1]), l=meta))
    for ch, (pk, m) in out.items(): pk.save(f'{GAME}/assets/lips/{ch}.bin', m)
    c = np.array(confs); print(len(c), 'clips; median confidence', np.median(c), 'weak', (c < .3).sum(), 'unaligned', (c <= .08).sum())

if __name__ == '__main__': main()
