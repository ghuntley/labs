"""Measures alignment accuracy against reference forced alignments.

  python tools/face/evaluate.py REF.parquet [--aligner phoneme|char] [--n 60] [--cache /tmp/kit/face/eval.pkl]

REF is a parquet shard of ppground/librispeech-alignments (CC BY 4.0). Reports the error of phoneme and word
boundaries and how often a mismatched transcript is rejected. Needs `pip install soundfile pyarrow`.
"""
import os, sys, io, time, pickle, argparse, difflib, collections
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from face import align as A, text as T, audio, perform as P

ap = argparse.ArgumentParser(); ap.add_argument('ref', nargs='?'); ap.add_argument('--aligner', default='phoneme'); ap.add_argument('--n', type=int, default=60)
ap.add_argument('--skip', type=int, default=0); ap.add_argument('--cache', default='/tmp/kit/face/eval.pkl')
a = ap.parse_args()
if os.path.exists(a.cache): R = pickle.load(open(a.cache, 'rb'))
else:
    import soundfile as sf, pyarrow.parquet as pq
    f = pq.ParquetFile(a.ref); R = []
    for g in range(0, f.num_row_groups, 2):
        k = 0
        for r in f.read_row_group(g).to_pylist():
            if r['words'] and 2 < r['words'][-1]['end'] < 9:
                x, sr = sf.read(io.BytesIO(r['audio']['bytes']), dtype='float32'); R.append(dict(x=x, text=r['transcript'], words=r['words'], ph=r['phonemes'])); k += 1
                if k == 12: break
    os.makedirs(os.path.dirname(a.cache), exist_ok=True); pickle.dump(R, open(a.cache, 'wb'))
R = R[a.skip:a.skip + a.n]
todo = [o for o in R if a.aligner not in o]
model = A.Acoustic(a.aligner) if todo or a.aligner == 'char' else None
if todo:
    t = time.time()
    for o in todo: o[a.aligner] = model(o['x']).astype(np.float32)
    print(f"{sum(len(o['x']) for o in todo) / 16000 / (time.time() - t):.1f}x real time")
lex = T.Lexicon()
run = (lambda post, w: A.align_phones(post, w)) if a.aligner == 'phoneme' else (lambda post, w: A.align_chars(post, model.labels, w))
err, werr, conf, bad, dur = [], [], [], [], collections.defaultdict(lambda: [[], []])
for i, o in enumerate(R):
    w = T.parse(o['text'], lex)[0]; r = run(o[a.aligner], w); conf.append(r['conf'])
    if i % 4 == 0: bad.append(run(o[a.aligner], T.parse(R[(i + 7) % len(R)]['text'], lex)[0])['conf'])
    segs = P.segment(r['toks'], audio.Features(o['x']), w, a.aligner)
    # rejoin split diphthongs
    S = []
    for s in segs:
        if s.glide and S: S[-1][2] = s.t1
        else: S.append([s.c, s.t0, s.t1, s.w])
    ref = []
    for p in o['ph']:
        c = p['phoneme']
        if c in ('sil', 'sp', 'spn', ''): continue
        b = c.rstrip('012'); b = P.DIPH[b][0] if b in P.DIPH else 'AX' if c == 'AH0' else b
        ref.append((b, p['start'], p['end']))
    sm = difflib.SequenceMatcher(None, [s[0] for s in S], [p[0] for p in ref], autojunk=False)
    for x, y, n in sm.get_matching_blocks():
        for k in range(n):
            s, p = S[x + k], ref[y + k]; err += [abs(s[1] - p[1]), abs(s[2] - p[2])]
            dur[s[0]][0].append(s[2] - s[1]); dur[s[0]][1].append(p[2] - p[1])
    wt = {}
    for s in S: wt.setdefault(s[3], [s[1], s[2]])[1] = s[2]
    rw = [q for q in o['words'] if q['word'] not in ('', '<eps>', 'sp')]
    if len(rw) == len(w):
        for k, q in enumerate(rw):
            if k in wt: werr += [abs(wt[k][0] - q['start']), abs(wt[k][1] - q['end'])]
def line(n, e):
    e = np.array(e) * 1000; print(f'{n}: mean {e.mean():.1f} ms, median {np.median(e):.1f} ms, {100 * (e < 20).mean():.0f}% within 20 ms, {100 * (e < 50).mean():.0f}% within 50 ms')
print(f'{len(R)} clips, {a.aligner} aligner'); line('phoneme boundaries', err); line('word boundaries', werr)
print(f'confidence: matched {np.mean(conf):.2f} (5th pct {np.percentile(conf, 5):.2f}), mismatched {np.mean(bad):.2f}, {100 * np.mean(np.array(bad) < 0.3):.0f}% rejected')
if os.environ.get('VERBOSE'): print(' '.join(f'{c}:{np.mean(v[0]) * 1e3:.0f}/{np.mean(v[1]) * 1e3:.0f}' for c, v in sorted(dur.items())))
