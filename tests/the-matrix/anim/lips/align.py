#!/usr/bin/env python3
"""Forced alignment of every recorded line to its phonemes.

    node tests/the-matrix/tools/lines.mjs $MX_LIPS/lines
    sh tests/the-matrix/anim/lips/setup.sh
    $MX_LIPS/venv/bin/python tests/the-matrix/anim/lips/align.py [chapter ...]

A phoneme recogniser (wav2vec2, Apache-2.0) scores each 20 ms of audio, and the pronunciation from the
CMU dictionary (BSD) is laid over those scores by CTC Viterbi alignment. For every line this keeps
[phoneme, start, length, loudness, pitch, word] per sound (times in 20 ms frames,
loudness 0..100 over the top 35 dB of the line, pitch in semitones from its median) and every word in lips/aligned.json.gz,
from which build.mjs makes the tracks the game plays.
"""
import gzip, json, os, re, subprocess, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/the-matrix'))
W = os.environ.get('MX_LIPS', '/tmp/mxlips')
SR, HOP = 16000, 0.02

# ---------------------------------------------------------------- pronunciation
VOWELS = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split()
CONS = 'B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split()
PHONES = VOWELS + CONS
# Recogniser symbols that count as each phoneme.
IPA = {
    'AA': 'ɑː ɑ a aː ɒ ɑːɹ', 'AE': 'æ a æː', 'AH': 'ʌ ə ɐ ᵻ', 'AO': 'ɔ ɔː ɒ ɑː ɔːɹ oːɹ', 'AW': 'aʊ au', 'AY': 'aɪ ai aɪɚ aɪə',
    'EH': 'ɛ e ɛː ɛɹ eə', 'ER': 'ɚ ɜː ɜ', 'EY': 'eɪ e eː ɛɪ', 'IH': 'ɪ ᵻ ɨ ɪɹ', 'IY': 'iː i ɪː iə', 'OW': 'oʊ əʊ o oː oːɹ',
    'OY': 'ɔɪ oɪ', 'UH': 'ʊ ʊɹ', 'UW': 'uː u ʉ',
    'B': 'b', 'CH': 'tʃ tʃʰ tɕ', 'D': 'd ɾ', 'DH': 'ð', 'F': 'f', 'G': 'ɡ', 'HH': 'h', 'JH': 'dʒ dʑ', 'K': 'k kʰ', 'L': 'l ɫ əl l̩',
    'M': 'm', 'N': 'n n̩', 'NG': 'ŋ', 'P': 'p pʰ ph', 'R': 'ɹ r ɻ', 'S': 's', 'SH': 'ʃ ɕ', 'T': 't ɾ ʔ tʰ th', 'TH': 'θ', 'V': 'v',
    'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ ʑ',
}
SAY = [(r'\bEMP\b', 'E M P'), (r'\bA\.I\.', 'A I'), (r'\bTV\b', 'T V'), (r'\bMr\.', 'Mister'), (r'\bMrs\.', 'Missus'), (r'\bDr\.', 'Doctor'),
       (r'\b1999\b', 'nineteen ninety nine'), (r'\b2199\b', 'twenty one ninety nine'), (r'\b2069\b', 'twenty sixty nine'),
       (r'\b303\b', 'three oh three'), (r'[Dd][ée]j[àa]', 'deja'), (r'\bOK\b', 'okay')]
EXTRA = {
    'apoc': 'EY1 P AA2 K', 'dozer': 'D OW1 Z ER0', 'nebuchadnezzar': 'N EH2 B Y AH0 K AH0 D N EH1 Z ER0', 'dujour': 'D UW0 ZH UH1 R',
    'squiddy': 'S K W IH1 D IY0', 'trin': 'T R IH1 N', 'savate': 'S AH0 V AA1 T', 'aaaaah': 'AA1', 'sentient': 'S EH1 N SH AH0 N T',
    'dialling': 'D AY1 AH0 L IH0 NG', 'unlatch': 'AH0 N L AE1 CH', 'flatlined': 'F L AE1 T L AY2 N D', 'degreasing': 'D IY0 G R IY1 S IH0 NG',
    'payphone': 'P EY1 F OW2 N', 'vitals': 'V AY1 T AH0 L Z', 'shins': 'SH IH1 N Z', 'reloading': 'R IY0 L OW1 D IH0 NG',
    'reinsert': 'R IY2 IH0 N S ER1 T', 'brainwaves': 'B R EY1 N W EY2 V Z', 'outrank': 'AW2 T R AE1 NG K', 'deja': 'D EY2 ZH AA1',
}
LETTER = {'a': 'EY1', 'e': 'IY1', 'i': 'AY1', 'm': 'EH1 M', 'p': 'P IY1', 't': 'T IY1', 'v': 'V IY1'}


def lexicon():
    D = {}
    for l in open(os.path.join(W, 'cmudict.dict'), encoding='utf8'):
        w, *p = l.split('#')[0].split()
        if w.endswith(')'): continue
        D[w] = p
    for w, p in EXTRA.items(): D[w] = p.split()
    return D


def pronounce(D, w):
    if w in D: return D[w]
    if w.endswith("'s") and w[:-2] in D:
        b = D[w[:-2]]; e = b[-1]
        return b + (['IH0', 'Z'] if e in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH') else ['S'] if e in ('P', 'T', 'K', 'F', 'TH') else ['Z'])
    # unknown: the longest known pieces
    best = {0: []}
    i = 0
    for i in range(1, len(w) + 1):
        for j in range(max(0, i - 12), i):
            if j in best and w[j:i] in D and (i - j > 1 or len(w) == 1):
                c = best[j] + [D[w[j:i]]]
                if i not in best or len(c) < len(best[i]): best[i] = c
    return sum(best[i], []) if i in best else []


def words(text, D):
    """[(word, [phonemes], char index in the original text, pause after)]"""
    t = text.replace('’', "'").replace('‘', "'")
    out = []
    for m in re.finditer(r"A\.I\.|[A-Za-z0-9éàÉ]+(?:'[A-Za-z]+)*", t):
        raw, said = m.group(0), m.group(0)
        for a, b in SAY: said = re.sub(a, b, said)
        after = re.match(r"[^A-Za-z0-9]*", t[m.end():]).group(0)
        pause = 2 if re.search(r'[.!?…]', after) else 1 if re.search(r'[,;:—–]|--', after) else 0
        parts = said.split()
        for k, p in enumerate(parts):
            w = p.lower()
            ph = LETTER[w].split() if len(parts) > 1 and w in LETTER else pronounce(D, w)
            if ph: out.append((w, ph, m.start(), pause if k == len(parts) - 1 else 0))
    return out


# ---------------------------------------------------------------- acoustics
def decode(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


class Ear:
    def __init__(self):
        import torch
        from transformers import Wav2Vec2ForCTC
        torch.set_num_threads(len(os.sched_getaffinity(0)))
        self.torch = torch
        d = os.path.join(W, 'model')
        self.m = Wav2Vec2ForCTC.from_pretrained(d).eval()
        V = json.load(open(os.path.join(d, 'vocab.json'), encoding='utf8'))
        self.cols = [[V[s] for s in IPA[p].split() if s in V] for p in PHONES]
        self.blank = V['<pad>']

    def __call__(self, x):
        x = (x - x.mean()) / (x.std() + 1e-7)
        pad = 1600
        x = np.pad(x, (pad, pad))
        with self.torch.inference_mode():
            lg = self.m(self.torch.from_numpy(x.astype(np.float32))[None]).logits[0]
            P = self.torch.softmax(lg, -1).numpy()
        P = P[pad // 320: len(P) - pad // 320]
        out = np.zeros((len(P), len(PHONES) + 1), np.float32)
        out[:, 0] = P[:, self.blank]
        for i, c in enumerate(self.cols): out[:, i + 1] = P[:, c].sum(1)
        # what the recogniser gave to symbols outside English is spread thin
        rest = np.clip(1 - out.sum(1, keepdims=True), 0, 1)
        out[:, 1:] += rest / len(PHONES)
        return out


def viterbi(P, seq):
    """Best CTC path of `seq` (1-based phoneme ids) through P. -> [(first, last)] frames per token."""
    T, N = len(P), len(seq)
    S = 2 * N + 1
    lab = np.zeros(S, int); lab[1::2] = seq
    lp = np.log(P + 1e-6)
    # soften the spikes so a weak sound still finds its place
    lp = np.maximum(lp, -9.0)
    skip = np.zeros(S, bool); skip[3::2] = lab[3::2] != lab[1:-2:2]
    NEG = -1e9
    a = np.full(S, NEG); a[0] = lp[0, 0]; a[1] = lp[0, lab[1]]
    back = np.zeros((T, S), np.int8)
    idx = np.arange(S)
    for t in range(1, T):
        b1 = np.concatenate([[NEG], a[:-1]]); b2 = np.concatenate([[NEG, NEG], a[:-2]]); b2[~skip] = NEG
        st = np.stack([a, b1, b2]); k = st.argmax(0)
        a = st[k, idx] + lp[t, lab]; back[t] = k
    s = S - 1 if a[S - 1] >= a[S - 2] else S - 2
    span = [[-1, -1] for _ in range(N)]
    for t in range(T - 1, -1, -1):
        if s % 2:
            q = span[s // 2]
            if q[1] < 0: q[1] = t
            q[0] = t
        s -= int(back[t, s])
    return span


def features(x, n):
    """Loudness (dB) and pitch (Hz, 0 where unvoiced) per 20 ms."""
    hop, win = 320, 640
    p = np.pad(x, (160, 960))
    fr = np.stack([p[i * hop:i * hop + win] for i in range(n)]) * np.hanning(win)
    S = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    fq = np.fft.rfftfreq(win, 1 / SR)
    band = lambda a, b: S[:, (fq >= a) & (fq < b)].sum(1) + 1e-10
    db = 10 * np.log10(band(100, 8000))
    # pitch by autocorrelation
    f0 = np.zeros(n)
    q = np.pad(x, (160, 1280))
    for i in range(n):
        if db[i] < db.max() - 30: continue
        f = q[i * hop:i * hop + 800]; f = f - f.mean()
        F = np.fft.rfft(f, 2048); ac = np.fft.irfft(F * np.conj(F))[:400]
        if ac[0] <= 1e-9: continue
        ac = ac / ac[0]; k = 40 + int(np.argmax(ac[40:230]))
        if ac[k] > 0.45: f0[i] = SR / k
    return db, f0


def segments(ws, P, x):
    seq, own, stress = [], [], []
    for wi, (_, ph, _, _) in enumerate(ws):
        for p in ph:
            b = p.rstrip('012'); seq.append(PHONES.index(b) + 1); own.append(wi); stress.append(int(p[-1]) if p[-1].isdigit() else -1)
    T = len(P)
    if len(seq) * 1.2 > T: return None
    span = viterbi(P, seq)
    db, f0 = features(x, T)
    top = np.percentile(db, 95)
    loud = np.clip((db - (top - 35)) / 35, 0, 1)
    voiced = f0[f0 > 0]; med = np.median(voiced) if len(voiced) else 0
    N = len(seq)
    # CTC marks each sound with a spike inside it: near the release of a stop, early in a vowel.
    # Sounds run on to the next one inside a word; between words a quiet stretch is left silent.
    name = [PHONES[q - 1] for q in seq]
    isv = [q <= len(VOWELS) for q in seq]
    stop = [n in ('P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH') for n in name]
    fric = [n in ('F', 'V', 'S', 'Z', 'SH', 'ZH', 'TH', 'DH', 'HH') for n in name]
    st = [q[0] for q in span]; en = [q[1] + 1 for q in span]

    def onset(i, floor):
        s, lim = st[i], max(floor, st[i] - (7 if fric[i] else 4))
        while s > lim and loud[s - 1] > 0.2: s -= 1
        if stop[i] or name[i] in ('M', 'N', 'W', 'L'): s = min(s, max(floor, st[i] - 3))
        return s

    def offset(i, ceil):
        e, lim = en[i], min(ceil, en[i] + (20 if isv[i] else 10))
        while e < lim and (loud[e] > 0.3 or e < en[i] + 2): e += 1
        return e

    for i in range(N - 1):
        nxt = st[i + 1]; gap = nxt - en[i]
        if gap <= 0: continue
        quiet = int((loud[en[i]:nxt] < 0.25).sum())
        if own[i] == own[i + 1] or gap <= 6 or (quiet < 5 and gap <= 12):
            if stop[i + 1]: cut = max(en[i], nxt - min(4, max(1, round(gap * 0.6))))
            elif isv[i] and not isv[i + 1]: cut = max(en[i], nxt - min(3, max(1, round(gap * 0.3))))
            elif not isv[i] and isv[i + 1]: cut = en[i] + int(round(gap * 0.5))
            else: cut = en[i] + int(round(gap * 0.6))
            en[i] = cut; st[i + 1] = cut
        else:
            en[i] = offset(i, nxt - 2)
            st[i + 1] = onset(i + 1, en[i])
    st[0] = onset(0, 0); en[N - 1] = offset(N - 1, T)
    conf = float(np.mean([P[a:b + 1, seq[i]].max() for i, (a, b) in enumerate(span)]))
    ph = []
    for i in range(N):
        a, b = st[i], max(en[i], st[i] + 1)
        f = f0[a:b][f0[a:b] > 0]
        pitch = float(np.clip(12 * np.log2(np.median(f) / med), -12, 12)) if len(f) and med else 0.0
        ph.append([name[i] + (str(stress[i]) if stress[i] >= 0 else ''), a, b - a, round(float(loud[a:b].mean()) * 100), round(pitch), own[i]])
    wd = [[w, ci, pause] for (w, _, ci, pause) in ws]
    # loudness of the whole line at 25 Hz
    env = ''.join('0123456789abcdefghijklmnopqrstuv'[int(round(v * 31))] for v in loud[::2])
    return {'c': round(conf, 2), 'db': round(float(top), 1), 'w': wd, 'p': ph, 'e': env}


def main():
    D, ear = lexicon(), Ear()
    out_path = os.path.join(HERE, 'aligned.json.gz')
    out = json.load(gzip.open(out_path, 'rt')) if os.path.exists(out_path) else {}
    vdir = os.path.join(GAME, 'assets/audio/voice')
    chs = sys.argv[1:] or sorted(f[:-5] for f in os.listdir(vdir) if f.endswith('.json'))
    t0 = time.time()
    for ch in chs:
        ix = json.load(open(os.path.join(vdir, ch + '.json')))['lines']
        lines = {l['id']: l for l in json.load(open(os.path.join(W, 'lines', ch + '.json')))['lines']}
        have = out.setdefault(ch, {})
        todo = [i for i in ix if i in lines and not (i in have and have[i]['d'] == ix[i][1] and have[i]['t'] == lines[i]['text'])]
        if not todo: continue
        audio = decode(os.path.join(vdir, ch + '.ogg'))
        for i in todo:
            s, d = ix[i][0], ix[i][1]
            x = audio[int(s * SR):int((s + d) * SR)].astype(np.float64)
            ws = words(lines[i]['text'], D)
            if not ws or len(x) < 1600: continue
            r = segments(ws, ear(x), x)
            if r: have[i] = {'d': d, 't': lines[i]['text'], **r}
        for i in [i for i in have if i not in ix]: del have[i]
        with gzip.GzipFile(out_path, 'wb', mtime=0) as f: f.write(json.dumps(out, separators=(',', ':'), sort_keys=True).encode())
        cs = [v['c'] for v in have.values()]
        print(f'{ch}: {len(todo)} lines, confidence {np.mean(cs):.2f} (min {min(cs):.2f}), {time.time() - t0:.0f}s', flush=True)


if __name__ == '__main__':
    main()
