"""Choose the best take of every line across all rendered phases and master it.

  python choose.py --lines DIR --queue Q [--out DIR] [--only ch,..]
Writes OUT/<key>.flac and <key>.json for pack.py.
"""
import argparse, collections, glob, json, os, pickle
import numpy as np, soundfile as sf
import judge as J, score as S, text as T, post as P, worker as W
from cast import CAST

HERE = os.path.dirname(os.path.abspath(__file__))
# Hand overrides after review: 'chapter/id' -> (phase, take index)
PICKS = json.load(open(os.path.join(HERE, 'picks.json'))) if os.path.exists(os.path.join(HERE, 'picks.json')) else {}


def gather(q):
    """-> {key: [(phase, take index, take, emb, job, path)]} with measurements cached locally."""
    cache_f = os.path.join(J.WORK, 'takes-cache.pkl')
    cache = pickle.load(open(cache_f, 'rb')) if os.path.exists(cache_f) else {}
    out = collections.defaultdict(list)
    for jf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(jf)[:-5]
        if 'cast' in ph: continue
        d = f'{q}/out/{ph}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        for job in json.load(open(jf)):
            f = f"{d}/{job['id']}.zip"
            if job['id'] + '.zip' not in have: continue
            if f not in cache:
                m, _, e = W.read(f, audio=False); cache[f] = (m, e)
            m, e = cache[f]
            for i, t in enumerate(m['takes']): out[job['id']].append((ph, i, t, e[i], job, f))
    pickle.dump(cache, open(cache_f, 'wb'))
    return out


def baselines(takes, refs):
    """Each speaker's resting delivery as rendered: the mean over their calmer takes, pulled toward the reference."""
    acc = collections.defaultdict(list)
    for ts in takes.values():
        for _, _, t, _, job, _ in ts:
            if 'attr' in t: acc[job['voice']].append((t['attr'], 1.0 if job['emo'] in ('neutral', 'calm', 'determined', 'warm', 'cold', 'confused') else 0.4))
    for v, r in refs.items():
        L = acc.get(v, [])
        n = sum(w for _, w in L); k = 6.0
        r['base'] = {h: (r['attr'][h] * k + sum(a[h] * w for a, w in L)) / (k + n) for h in r['attr']}
    return refs


def rank(ts, refs):
    """Re-rate a line's takes. Text match is judged relative to the other takes of the same line."""
    for _, _, t, e, job, _ in ts: S.rate(job, t, e, refs[job['voice']])
    ms = [t['match'] for _, _, t, _, _, _ in ts if 'match' in t]
    if len(ms) > 1:
        mu = float(np.mean(ms))
        for _, _, t, _, _, _ in ts:
            if 'match' in t: t['score'] += 0.25 * float(np.clip(t['match'] - mu, -2, 2)) - 0.25 * float(np.clip(t['match'], -2.5, 2.5))
    return sorted(ts, key=lambda x: (not x[2]['ok'], -x[2]['score']))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', required=True); ap.add_argument('--queue', required=True)
    ap.add_argument('--out', default=os.path.join(J.WORK, 'takes')); ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    takes = gather(a.queue)
    refs = baselines(takes, json.load(open(f'{a.queue}/refs/refs.json')))
    seen = set(); n = 0
    for l in T.load_lines(a.lines):
        k = T.key(l)
        if k in seen or k not in takes or (a.only and l['ch'] not in a.only.split(',')): continue
        seen.add(k)
        R = rank(takes[k], refs)
        want = PICKS.get(f"{l['ch']}/{l['id']}")
        if want: R.sort(key=lambda x: [x[0], x[1]] != list(want))
        ph, i, t, _, job, f = R[0]
        src = f'{ph}/{i}'
        dst = os.path.join(a.out, k)
        if not a.force and os.path.exists(dst + '.json') and json.load(open(dst + '.json')).get('src') == src: continue
        x = W.read(f)[1][i]
        a0 = max(0, J.speech_bounds(J.resample(x, 44100, 16000), 16000)[0] - 800) / 16000
        z = P.tighten(x, job.get('gap', 1.3))
        off = a0 - P.start(z) / 44100
        y = P.master(z, job['gain'], l['who'], CAST[l['who']]['g'])
        words = [[w, max(0, s0 + off)] for w, s0 in t.get('words', [])] if len(z) == len(x) else None
        env, vis = P.envelope(y, l['text'], words)
        rec = {q: t.get(q) for q in ('ok', 'why', 'score', 'cer', 'wer', 'sim', 'mos', 'fit', 'match', 'st', 'q', 'asr', 'f0', 'f0sd', 'pause', 'i')}
        rec.update(key=k, src=src, who=l['who'], text=l['text'], emo=l.get('emo'), int=l.get('int'), ch=l['ch'], id=l['id'], len=round(len(y) / 44100, 3),
                   takes=len(R), env=env, vis=vis, lufs=round(P.lufs(y), 1), prompt=job['takes'][t['i']]['text'], genuine=t['attr']['genuine'] if 'attr' in t else 0)
        sf.write(dst + '.flac', y, 44100, subtype='PCM_16'); json.dump(rec, open(dst + '.json', 'w')); n += 1
    print(f'{n} lines mastered, {len(seen)} available')


if __name__ == '__main__':
    main()
