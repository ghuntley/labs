"""Lip sync for every line spoken on screen, adapted from tests/neuromancer/art/cast/lips.py.
Each shipped clip is force-aligned to its words (wav2vec2 CTC, torchaudio) and the aligned letters
become a track of mouth shapes. The written direction of each line adds a gesture.
  node ../voice/seen.mjs > seen.json
  python3 lips.py seen.json [--cache DIR]      (needs torch, torchaudio, cmudict, num2words, ffmpeg)
"""
import argparse, hashlib, json, os, re, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '../voice'))
from pack import Pack, OUT
from speak import speak

HZ = 25
# mouth shapes, in the order js/gfx/face.js expects
VIS = ['rest', 'aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch', 'dd']
V = {v: i for i, v in enumerate(VIS)}
ARPA = {'AA': 'aa', 'AE': 'aa', 'AH': 'aa', 'AY': 'aa', 'AW': 'aa', 'EH': 'ee', 'EY': 'ee', 'IH': 'ee', 'IY': 'ee', 'Y': 'ee',
        'AO': 'oh', 'OW': 'oh', 'OY': 'oh', 'UH': 'oo', 'UW': 'oo', 'W': 'oo', 'ER': 'ch', 'R': 'ch',
        'M': 'mm', 'B': 'mm', 'P': 'mm', 'F': 'ff', 'V': 'ff', 'S': 'ss', 'Z': 'ss', 'SH': 'ch', 'ZH': 'ch', 'CH': 'ch', 'JH': 'ch',
        'T': 'dd', 'D': 'dd', 'N': 'dd', 'L': 'dd', 'K': 'dd', 'G': 'dd', 'NG': 'dd', 'TH': 'dd', 'DH': 'dd', 'HH': None}
LETTER = dict(a='aa', e='ee', i='ee', y='ee', o='oh', u='oo', w='oo', m='mm', b='mm', p='mm', f='ff', v='ff', s='ss', z='ss', c='ss', x='ss', j='ch', r='ch')

GESTURES = ['', 'laugh', 'shrug', 'whisper', 'shout', 'nod', 'shake', 'sigh']
CUE = ['laugh|chuckl|giggl|chortl|guffaw', 'shrug|offhand|nonchalan|careless|dismissive', 'whisper|hush|murmur|under (his|her) breath|barely audible',
       'shout|yell|bellow|roar|bark|scream', 'agree|nod|assur|affirm|approv|reassur', 'refus|deny|denial|disbelie|shak(e|ing) (his|her) head|incredul', 'sigh|exhal|weary|tired|exhaust|resign']
def gesture(l):
    t = (l.get('d') or '').lower()
    for i, p in enumerate(CUE):
        if re.search(p, t): return i + 1
    return 0

def pcm(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'], input=b, capture_output=True).stdout, np.float32).copy()

def words(text):
    text = speak(re.sub(r'\[.*?\]', ' ', text)).replace('\u2019', "'").replace('\u2014', ' ').replace('-', ' ')
    return [w for w in (re.sub(r"[^a-z']", '', w).strip("'") for w in text.lower().split()) if w]

_d = None
def phones(w):
    """One mouth shape per letter of the word."""
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
    p = _d.get(w)
    if not p:
        out = []
        for i, ch in enumerate(w):
            two = w[i:i + 2]
            out.append('ch' if two in ('sh', 'ch') else 'dd' if two == 'th' else 'oo' if two == 'oo' else LETTER.get(ch, 'dd'))
        return out
    ph = [ARPA.get(re.sub(r'\d', '', x), 'dd') for x in p[0]]
    ph = [x or (ph[i + 1] if i + 1 < len(ph) and ph[i + 1] else 'aa') for i, x in enumerate(ph)]
    # spread the phonemes over the letters, pinning lip closures to their letters where they line up
    n, m = len(w), len(ph)
    out = [ph[min(m - 1, int((i + 0.5) * m / n))] for i in range(n)]
    for i, ch in enumerate(w):
        if ch in 'mbp' and 'mm' in ph: out[i] = 'mm'
        elif ch in 'fv' and 'ff' in ph: out[i] = 'ff'
    return out

class Aligner:
    def __init__(s):
        import torch, torchaudio
        torch.set_num_threads(int(os.environ.get('TH', 4)))
        b = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
        s.t, s.F, s.model = torch, torchaudio.functional, b.get_model().eval()
        s.lab = {c: i for i, c in enumerate(b.get_labels())}
    def __call__(s, a, ws):
        """-> [(start sec, end sec, word index, letter index)]"""
        toks, ref = [], []
        for wi, w in enumerate(ws):
            for ci, ch in enumerate(w.upper()):
                if ch in s.lab: toks.append(s.lab[ch]); ref.append((wi, ci))
            toks.append(s.lab['|']); ref.append(None)
        x = s.t.from_numpy(a / (np.abs(a).max() + 1e-6) * 0.8)[None]
        with s.t.inference_mode():
            em, _ = s.model(x); em = s.t.log_softmax(em, -1)
        if em.shape[1] < len(toks) * 1.2: return []
        al, sc = s.F.forced_align(em, s.t.tensor([toks], dtype=s.t.int32), blank=0)
        spans = s.F.merge_tokens(al[0], sc[0].exp()); r = len(a) / 16000 / em.shape[1]
        return [(sp.start * r, sp.end * r, *ref[i]) for i, sp in enumerate(spans) if ref[i]]

def envelope(a):
    n = 16000 // HZ; k = len(a) // n + 1; x = np.pad(a, (0, k * n - len(a))).reshape(k, n)
    e = np.sqrt((x ** 2).mean(1)); top = np.percentile(e, 95) + 1e-6
    return np.clip(e / top, 0, 1.2)

def track(al, a, ws, spans):
    """Per frame: mouth shape in the high nibble, openness in the low."""
    env = envelope(a); n = len(env); vis = np.zeros(n, int)
    al_ = al(a, ws) if ws else []
    if len(al_) < len(ws): print('  unaligned', len(ws))
    P = [phones(w) for w in ws]
    own = np.ones(n, bool) if all(spans) else np.zeros(n, bool)
    vowel = lambda v: 1 <= v <= 4
    for i, (t0, t1, wi, ci) in enumerate(al_):
        nxt = al_[i + 1] if i + 1 < len(al_) else None
        end = nxt[0] if nxt and (nxt[2] == wi or nxt[0] - t1 < 0.15) else t1 + 0.08
        if not spans[wi]: continue
        f0, f1 = int(t0 * HZ), min(n, max(int(t0 * HZ) + 1, int(round(end * HZ))))
        own[max(0, f0 - 3):f1 + 5] = True
        v = V[P[wi][ci]]; nv = V[P[nxt[2]][nxt[3]]] if nxt and nxt[2] == wi else 0
        for f in range(f0, f1):
            w = v
            if not vowel(v) and f - f0 >= 2: w = nv if vowel(nv) else (vis[f0 - 1] if f0 and vowel(vis[f0 - 1]) else v)   # consonants are brief
            if vis[f] in (V['mm'], V['ff']) and f1 - f0 > 1: continue   # keep brief closures
            vis[f] = w
    # voiced sound the alignment missed, laughter for one
    miss = own & (vis == 0) & (env > 0.35)
    vis[miss] = V['aa']
    op = np.clip(env * 1.1, 0, 1)
    op = np.convolve(op, [0.25, 0.5, 0.25], 'same')
    q = np.round(op * 15).astype(int)
    q[(vis == 0)] = 0
    return ((vis << 4) | q).astype(np.uint8)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--cache', default='/tmp/df/lips'); A = ap.parse_args()
    os.makedirs(A.cache, exist_ok=True)
    idx = {int(m[0]): [int(x) for x in m[1].split(',')] for m in re.findall(r'^(\d+):\[([\d,]*)\]', open(os.path.join(OUT, '../js/voices.js')).read(), re.M)}
    packs, al, meta, blob = {}, None, {}, bytearray()
    for l in json.load(open(A.src)):
        ch, i = l['ch'], l['i']; ix = idx.get(ch)
        if not ix or not ix[i * 2]: continue
        if ch not in packs: packs[ch] = open(f'{OUT}/voice/c{ch:02d}.bin', 'rb').read()
        o = sum(ix[0:i * 2:2]); b = packs[ch][o:o + ix[i * 2]]
        cf = f"{A.cache}/{hashlib.sha1(b).hexdigest()[:16]}.npy"
        if not os.path.exists(cf):
            al = al or Aligner(); a = pcm(b); ws = words(l.get('x') or l['text'])
            t = track(al, a, ws, [True] * len(ws)); np.save(cf, t)
            print(ch, i, l['as'], len(t), flush=True)
        t = np.load(cf)
        meta[f'{ch}:{i}'] = [len(blob), len(t), gesture(l)]; blob += t.tobytes()
    pk = Pack(kind='lips', hz=HZ, vis=VIS, gestures=GESTURES, l=meta); pk.add('d', np.frombuffer(bytes(blob), np.uint8))
    pk.save('lips.bin'); print(len(meta), 'lines')

if __name__ == '__main__': main()
