#!/usr/bin/env python3
"""Aligns each finished recording to its text and writes a lip sync track beside it.

  align.py script.json PARTS_DIR [--only REGEX]

Needs the voice environment plus `cmudict`, and facebook/wav2vec2-base-960h (Apache-2.0) in $HV_HOME/m/w2v.
Writes PARTS_DIR/<id>.lips.json, which pack.py gathers into assets/sound/lips/<chapter>.json.
The format is read by decodeTrack in games/the-hangover/js/core/lips.js.
"""
import glob, json, os, re, sys
import numpy as np, soundfile as sf, soxr
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from speak import speak

M = os.path.join(os.environ.get('HV_HOME', '/tmp/hv'), 'm', 'w2v')
REV = '22aad52d435eb6dbaf354bdad9b0da84ce7d6156'
SR, STEP, HZ = 16000, 0.02, 25
VIS = 'sil PP FF TH DD kk CH SS nn RR aa E I O U'.split()
V = {v: i for i, v in enumerate(VIS)}
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'

ARPA = dict(AA='aa', AE='aa', AH='aa', AO='O', AW='aa U', AY='aa I', EH='E', ER='RR', EY='E I', IH='I', IY='I', OW='O U', OY='O I', UH='U', UW='U',
            B='PP', P='PP', M='PP', F='FF', V='FF', TH='TH', DH='TH', T='DD', D='DD', N='nn', L='nn', K='kk', G='kk', NG='kk',
            CH='CH', JH='CH', SH='CH', ZH='CH', S='SS', Z='SS', R='RR', W='U', Y='I', HH='')
# Letters each phoneme is usually spelled with, to pin phonemes onto aligned letters.
SPELL = dict(AA='ao', AE='a', AH='aeiou', AO='ao', AW='ouw', AY='iy', EH='ea', ER='eriu', EY='ae', IH='iey', IY='eiy', OW='o', OY='oiy', UH='ou', UW='ouw',
             B='b', P='p', M='m', F='fp', V='vf', TH='th', DH='th', T='td', D='dt', N='n', L='l', K='ckqx', G='g', NG='ng', CH='cth', JH='jgd', SH='scth', ZH='sg', S='scx', Z='szx', R='r', W='wu', Y='yiu', HH='h')
LETTER = dict(a='aa', e='E', i='I', o='O', u='U', y='I', w='U', m='PP', b='PP', p='PP', f='FF', v='FF', s='SS', z='SS', c='kk', k='kk', g='kk', q='kk', x='SS', j='CH', r='RR', n='nn', l='nn', t='DD', d='DD', h='')
SMALL = set("a an the to of in on at and or but is it i you he she we my me be for as so do am are was that this with".split())

def words_of(text):
    t = re.sub(r'(\w)-(\w)', r'\1 \2', re.sub('[—–…]', ' ', text), flags=re.ASCII)
    return [w for w in t.split() if re.search('[a-z0-9]', w, re.I)]

def spoken(w):
    s = speak(w + ' x')[:-3] if w else w
    return [x for x in (re.sub(r"[^a-z']", '', p).strip("'") for p in re.split(r'[\s-]+', s.lower())) if x]

_d = None
def phones(w):
    """-> [(viseme, position 0..1 through the letters, stressed vowel)]"""
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
    p = _d.get(w) or _d.get(w.replace("'", ''))
    out = []
    if not p:
        i = 0
        while i < len(w):
            two = w[i:i + 2]; v = {'sh': 'CH', 'ch': 'CH', 'th': 'TH', 'oo': 'U', 'ee': 'I', 'ph': 'FF'}.get(two)
            n = 2 if v else 1; v = v or LETTER.get(w[i], '')
            if v and not (out and out[-1][0] == v): out.append((v, i / len(w), V[v] >= 10))
            i += n
        return out
    ph = p[0]; n, m = len(w), len(ph)
    # Monotone alignment of phonemes to letters.
    base = [re.sub(r'\d', '', x) for x in ph]
    cost = np.full((m + 1, n + 1), 1e9); cost[0, :] = np.arange(n + 1) * 0.8; back = {}
    for i in range(1, m + 1):
        cost[i, 0] = cost[i - 1, 0] + 1.5; back[i, 0] = (i - 1, 0)
        for j in range(1, n + 1):
            hit = 0 if w[j - 1] in SPELL[base[i - 1]] else 1.2
            opts = [(cost[i - 1, j - 1] + hit, (i - 1, j - 1)), (cost[i, j - 1] + (0.3 if hit == 0 else 0.7), (i, j - 1)), (cost[i - 1, j] + 1.3, (i - 1, j))]
            cost[i, j], back[i, j] = min(opts)
    at = [None] * m; i, j = m, n
    while i > 0:
        a, b = back[i, j]
        if a < i: at[i - 1] = b if b < j else min(n - 1, j)
        i, j = a, b
    for k, x in enumerate(ph):
        b = base[k]; vis = ARPA[b].split(); pos = at[k] / n
        if b == 'AH' and x.endswith('0'): vis = ['E']   # schwa barely opens
        nxt = (at[k + 1] / n) if k + 1 < m else 1.0
        for q, v in enumerate(vis): out.append((v, pos + (max(nxt, pos + 0.5 / n) - pos) * q / len(vis), x.endswith('1') and q == 0))
    return out

class Aligner:
    def __init__(s):
        import torch
        from transformers import Wav2Vec2ForCTC
        if not os.path.exists(M + '/model.safetensors'):
            from huggingface_hub import snapshot_download
            snapshot_download('facebook/wav2vec2-base-960h', revision=REV, local_dir=M, allow_patterns=['*.json', 'model.safetensors'])
        torch.set_num_threads(int(os.environ.get('HV_THREADS', os.cpu_count() or 4)))
        s.t = torch; s.model = Wav2Vec2ForCTC.from_pretrained(M).eval()
        s.lab = json.load(open(M + '/vocab.json'))

    def emit(s, a):
        x = (a - a.mean()) / (a.std() + 1e-7)
        with s.t.inference_mode():
            return s.t.log_softmax(s.model(s.t.from_numpy(x.astype(np.float32))[None]).logits[0], -1).numpy().astype(np.float64)

def viterbi(em, toks):
    """CTC forced alignment. -> [(first frame, last frame + 1)] per token, and the mean score."""
    T, N = len(em), len(toks); S = 2 * N + 1
    ext = np.zeros(S, int); ext[1::2] = toks
    skip = np.zeros(S, bool); skip[3::2] = ext[3::2] != ext[1:-2:2]
    dp = np.full(S, -1e18); dp[0] = em[0, 0]; dp[1] = em[0, ext[1]]
    bp = np.zeros((T, S), np.int8)
    for t in range(1, T):
        a = dp; b = np.concatenate(([-1e18], dp[:-1])); c = np.where(skip, np.concatenate(([-1e18, -1e18], dp[:-2])), -1e18)
        st = np.stack((a, b, c)); k = st.argmax(0); bp[t] = k
        dp = st[k, np.arange(S)] + em[t, ext]
    s = S - 1 if dp[S - 1] > dp[S - 2] else S - 2
    path = np.zeros(T, int)
    for t in range(T - 1, -1, -1): path[t] = s; s -= int(bp[t, s])
    spans = [[0, 0] for _ in range(N)]; sc = []
    for t, s in enumerate(path):
        if s % 2:
            i = s // 2
            if spans[i][1] == 0: spans[i][0] = t
            spans[i][1] = t + 1; sc.append(em[t, ext[s]])
    return spans, float(np.mean(sc))

def envelope(a, hz):
    n = SR // hz; k = max(1, int(np.ceil(len(a) / n))); x = np.pad(a, (0, k * n - len(a))).reshape(k, n)
    db = 10 * np.log10((x ** 2).mean(1) + 1e-10); top = np.percentile(db, 95)
    return np.clip((db - (top - 30)) / 28, 0, 1)

def pitch(a):
    try:
        import parselmouth
        p = parselmouth.Sound(a.astype(np.float64), SR).to_pitch(time_step=0.01, pitch_floor=70, pitch_ceiling=600)
        return p.xs(), p.selected_array['frequency']
    except Exception: return np.zeros(0), np.zeros(0)

def b36(n, w):
    n = max(0, min(36 ** w - 1, int(round(n)))); return ''.join(B36[n // 36 ** i % 36] for i in range(w - 1, -1, -1))

def track(al, a, text):
    dur = len(a) / SR; nf = int(np.ceil(dur / STEP)); env = envelope(a, 50)
    names = words_of(text); groups = [spoken(w) for w in names]
    toks, ref = [], []
    for gi, g in enumerate(groups):
        for wi, w in enumerate(g):
            if toks: toks.append(al.lab['|']); ref.append(None)
            for ci, ch in enumerate(w):
                if ch.upper() in al.lab: toks.append(al.lab[ch.upper()]); ref.append((gi, wi, ci))
    vis = np.zeros(nf, int); words = [[None, None, 0.0] for _ in names]; score = 0.0
    if toks:
        em = al.emit(a); r = dur / len(em)
        if len(em) > len(toks) + 2:
            spans, score = viterbi(em, toks)
            when = {}
            for (f0, f1), q in zip(spans, ref):
                if q: when.setdefault(q[:2], []).append((q[2], f0 * r, f1 * r))
            keys = list(when); events = []; words_end = 0.0
            pt, pf = pitch(a); voiced = pf[pf > 0]; med = np.median(voiced) if len(voiced) else 0
            for idx, key in enumerate(keys):
                L = when[key]; w = groups[key[0]][key[1]]
                t0 = max(0.0, L[0][1] - 0.04); t1 = L[-1][2] + 0.05
                f = int(t0 / STEP)   # CTC marks letters a little late; reach back to where the sound began
                lo = max(words_end, L[0][1] - 0.25)
                while f > 0 and f * STEP > lo and env[min(f, nf) - 1] > 0.4: f -= 1
                t0 = min(t0, f * STEP)
                if idx + 1 < len(keys):
                    nt = when[keys[idx + 1]][0][1] - 0.03
                    gap = env[int(t1 / STEP):int(nt / STEP)]
                    if nt - t1 < 0.16 or (len(gap) and gap.min() > 0.3 and nt - t1 < 0.6): t1 = nt
                    else:
                        f = int(t1 / STEP)
                        while f < nf and f * STEP < min(nt, L[-1][2] + 0.5) and env[f] > 0.3: f += 1
                        t1 = min(max(t1, f * STEP), nt)
                else:
                    f = int(t1 / STEP)
                    while f < nf and f < (L[-1][2] + 0.6) / STEP and env[f] > 0.3: f += 1
                    t1 = max(t1, f * STEP)
                t1 = max(t1, t0 + 0.04); words_end = t1
                xs = [c / len(w) for c, _, _ in L] + [1.0]; ts = [t0] + [max(t0, q[1] - 0.02) for q in L[1:]] + [t1]
                ts = np.maximum.accumulate(ts)
                P = phones(w)
                if P:
                    # Blend letter timing with natural lengths, so that vowels keep their share of the word.
                    wt = np.array([1.8 if V[v] >= 10 else 1.0 for v, _, _ in P]); nat = t0 + (t1 - t0) * np.concatenate(([0], np.cumsum(wt)[:-1])) / wt.sum()
                    got_t = np.interp([pos for _, pos, _ in P], xs, ts); got_t[0] = t0
                    st_t = np.maximum.accumulate(0.5 * got_t + 0.5 * nat)
                    for (v, _, _), s0 in zip(P, st_t): events.append([float(s0), V[v], t1])
                W = words[key[0]]
                if W[0] is None: W[0] = t0
                W[1] = t1
                seg = env[int(t0 / STEP):max(int(t0 / STEP) + 1, int(t1 / STEP))]
                loud = float(seg.max()) if len(seg) else 0
                f = pf[(pt >= t0) & (pt <= t1) & (pf > 0)] if med else []
                lift = float(np.clip(12 * np.log2(np.percentile(f, 80) / med) / 6, -1, 1)) if len(f) else 0
                syl = max(1, sum(1 for v, _, _ in P if V[v] >= 10))
                W[2] = max(W[2], 0.45 * loud + 0.3 * lift + 0.25 * min(1.5, (t1 - t0) / syl / 0.2) - (0.35 if w in SMALL else 0) + 0.5)
            for i, (s0, v, end) in enumerate(events):
                s1 = min(end, events[i + 1][0]) if i + 1 < len(events) else end
                f0 = min(nf - 1, int(round(s0 / STEP))); f1 = min(nf, max(f0 + 1, int(round(s1 / STEP))))
                nxt = events[i + 1][1] if i + 1 < len(events) and events[i + 1][0] <= end + 0.01 else 0
                for f in range(f0, f1):
                    if vis[f] in (1, 2) and v not in (1, 2): continue
                    # a long consonant gives way to the vowel beside it
                    vis[f] = nxt if v < 10 and v not in (1, 2, 6, 7) and f - f0 >= 5 and nxt >= 10 else v
                if v in (1, 2) and f1 - f0 < 3 and f1 < nf: vis[f1] = v
    # Voice the alignment left out: laughter, groans, held notes.
    f = 0
    while f < nf:
        if vis[f] == 0:
            g = f
            while g < nf and vis[g] == 0: g += 1
            run = env[f:g] > 0.6
            if run.sum() >= 8:
                for k in np.where(run)[0]: vis[f + k] = V['aa'] if (k // 6) % 2 == 0 or run.sum() < 12 else V['E']
            f = g
        else: f += 1
    # stress relative to the line
    got = [w for w in words if w[0] is not None]
    if got:
        raw = np.array([w[2] for w in got]); mu, sd = raw.mean(), max(raw.std(), 0.12)
        for w in got: w[2] = 0.7 if len(got) == 1 else float(np.clip(0.4 + 0.3 * (w[2] - mu) / sd, 0.05, 1))
    last = 0.0
    for w in words:
        if w[0] is None: w[0] = w[1] = last
        last = w[1]
    segs, i = [], 0
    while i < nf:
        j = i
        while j < nf and vis[j] == vis[i] and j - i < 1200: j += 1
        segs.append(B36[vis[i]] + b36(j - i, 2)); i = j
    e = np.convolve(envelope(a, HZ), [0.2, 0.6, 0.2], 'same')
    return dict(s=''.join(segs), e=''.join(B36[int(round(x * 35))] for x in e),
                w=''.join(b36(w[0] * 100, 3) + b36((w[1] - w[0]) / STEP, 2) + b36(w[2] * 35, 1) for w in words)), score

def main():
    script, src = sys.argv[1:3]; only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    al, n, seen = None, 0, set()
    for l in json.load(open(script)):
        i = l['id']; wav = f'{src}/{i}_0.wav'; out = f'{src}/{i}.lips.json'
        if i in seen or not os.path.exists(wav) or (only and not re.search(only, i)): continue
        seen.add(i)
        if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(wav): continue
        al = al or Aligner()
        a, sr = sf.read(wav, dtype='float32'); a = soxr.resample(a, sr, SR)
        d, sc = track(al, a, l['text'])
        json.dump(d, open(out, 'w')); n += 1
        if sc < -4 or n % 50 == 0: print(n, i, f'{sc:.2f}', l['text'][:60], flush=True)
    print(n, 'tracks aligned')

if __name__ == '__main__': main()
