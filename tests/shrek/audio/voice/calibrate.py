#!/usr/bin/env python3
"""Measures how closely track.py places phoneme boundaries, and refits bounds.json.

  calibrate.py REF.parquet [--fit] [--n 120]

REF is a shard of https://huggingface.co/datasets/ppground/librispeech-alignments (CC BY 4.0), for instance
data/dev_clean-00000-of-00001.parquet. Needs pyarrow. --fit rewrites bounds.json from the first two thirds and
reports on the rest. With mfa.sh installed it also reports the fused result.
"""
import argparse, difflib, io, json, os, pickle, sys
import numpy as np, soundfile as sf, soxr
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import track, master, mfa


def load(ref, n):
    c = f'/tmp/calibrate-{n}.pkl'
    if os.path.exists(c): return pickle.load(open(c, 'rb'))
    import pyarrow.parquet as pq
    f = pq.ParquetFile(ref); R, seen = [], {}
    for g in range(f.num_row_groups):
        for r in f.read_row_group(g).to_pylist():
            spk = r['id'].split('-')[0]
            if len(R) >= n or not r['words'] or not 2 < r['words'][-1]['end'] < 8 or seen.get(spk, 0) >= 3: continue
            if any(p['phoneme'].rstrip('012') not in track.IDX for p in r['phonemes']): continue
            seen[spk] = seen.get(spk, 0) + 1
            x, sr = sf.read(io.BytesIO(r['audio']['bytes']), dtype='float32'); a = soxr.resample(x, sr, 24000).astype(np.float32)
            s = max(0, r['phonemes'][0]['start'] - .05); e = r['phonemes'][-1]['end'] + .15
            a = np.concatenate([np.zeros(480, np.float32), master.compress(master.level(a[int(s * 24000):int(e * 24000)])), np.zeros(1440, np.float32)])
            R.append(dict(id=r['id'], spk='s' + spk, a=a, W=track.spoken(r['transcript']), E=track.hear(a), ref=[(p['phoneme'].rstrip('012'), p['start'] - s + .02, p['end'] - s + .02) for p in r['phonemes']]))
    pickle.dump(R, open(c, 'wb')); return R


def match(A, B):
    same = lambda p: 'AA' if p == 'AO' else p
    sm = difflib.SequenceMatcher(None, [same(p) for p in A], [same(p) for p in B], autojunk=False)
    return {x + k: y + k for x, y, n in sm.get_matching_blocks() for k in range(n)}


def score(R, fine=None):
    err = []
    for o in R:
        segs, _ = track.align(o['a'], o['W'], E=o['E'], fine=(fine or {}).get(o['id']))
        for i, j in match([s[2] for s in segs], [r[0] for r in o['ref']]).items(): err += [abs(segs[i][0] - o['ref'][j][1]), abs(segs[i][1] - o['ref'][j][2])]
    err = np.array(err) * 1000
    return f'mean {err.mean():.1f} ms, median {np.median(err):.1f} ms, {np.mean(err < 20):.0%} within 20 ms, {np.mean(err < 50):.0%} within 50 ms'


def pairs(R):
    """[(phone, next phone, time between marks, time from the first mark to the true boundary)]"""
    D = []
    for o in R:
        ph = [p.rstrip('012') for *_, P in o['W'] for p in P]; E = o['E']; hop = len(o['a']) / 24000 / len(E)
        path = track.viterbi(E, [track.IDX[p] for p in ph], E[:, :-1].max(1) - 4); M = match(ph, [r[0] for r in o['ref']])
        for i, j in M.items():
            if i and M.get(i - 1) == j - 1 and abs(o['ref'][j - 1][2] - o['ref'][j][1]) < .005:
                g, b = (path[i][0] - path[i - 1][0]) * hop, o['ref'][j][1] - path[i - 1][0] * hop
                if 0 < g < .5 and -.08 < b < g + .08: D.append((ph[i - 1], ph[i], g, b))
    return D


def fit(D):
    N, I = len(track.PHONES), track.IDX; X = np.zeros((len(D), 2 + 4 * N)); y = np.array([d[3] for d in D])
    for r, (p, q, g, _) in zip(X, D): r[0] = r[2 + I[p]] = r[2 + N + I[q]] = g; r[1] = r[2 + 2 * N + I[p]] = r[2 + 3 * N + I[q]] = 1
    reg = np.diag([1e-6, 1e-6] + [.05] * (2 * N) + [2.] * (2 * N)); w = np.ones(len(y))
    for _ in range(8):   # robust least squares
        Xw = X * w[:, None]; b = np.linalg.solve(Xw.T @ X + reg, Xw.T @ y); w = np.minimum(1, .015 / (np.abs(X @ b - y) + 1e-6))
    side = lambda k: {p: [round(float(b[2 + k * N + i]), 3), round(float(b[2 + (2 + k) * N + i]), 4)] for p, i in I.items()}
    return {'share': round(float(b[0]), 3), 'shift': round(float(b[1]), 4), 'after': side(0), 'before': side(1)}


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ref'); ap.add_argument('--fit', action='store_true'); ap.add_argument('--n', type=int, default=120); a = ap.parse_args()
    R = load(a.ref, a.n)
    if a.fit:
        k = len(R) * 2 // 3; track.BOUNDS = fit(pairs(R[:k])); R = R[k:]
        json.dump(track.BOUNDS, open(os.path.join(HERE, 'bounds.json'), 'w'))
    print(f'{len(R)} clips, recogniser alone: {score(R)}')
    if mfa.ready(): print('fused with mfa:', score(R, mfa.align({o['id']: (o['spk'], o['a'], [P for *_, P in o['W']]) for o in R})))
