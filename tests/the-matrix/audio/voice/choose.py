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


def calibrate(takes, refs):
    """Re-rate every take against the whole corpus.

    `feel` blends the attribute fit with VoiceCLAP text match, each as a z-score against other lines' directions,
    then centred per emotion so that feelings the judges read poorly are not all marked weak.
    `cent` is similarity to the speaker's average rendered voice, which is steadier than one reference clip."""
    rows = [x for ts in takes.values() for x in ts]
    for _, _, t, e, job, _ in rows: S.rate(job, t, e, refs[job['voice']])
    rows = [x for x in rows if 'attr' in x[2]]
    if len(rows) < 40:
        for _, _, t, _, _, _ in rows: t['feel'] = t['fit']; t['cent'] = t['sim']
        return takes
    by = collections.defaultdict(list)
    for x in rows: by[x[4]['voice']].append(x)
    mu, cen = {}, {}
    gmu = np.mean([x[3][192:] for x in rows], 0)
    for v, xs in by.items():
        k = 8.0
        mu[v] = (np.sum([x[3][192:] for x in xs], 0) + k * gmu) / (len(xs) + k)
        good = [x[3][:192] for x in xs if x[2]['ok'] and x[2]['dur'] > 1.5]
        c = np.asarray(refs[v]['spk'], np.float32) * 3 + (np.sum(good, 0) if good else 0)
        cen[v] = c / (np.linalg.norm(c) + 1e-9)
    rng = np.random.default_rng(0)
    bank = [rows[i][4] for i in rng.choice(len(rows), min(120, len(rows)), replace=False)]
    V = np.array([j['tvec'] for j in bank if 'tvec' in j], np.float32)
    P = [j['prof'] for j in bank if j['prof']]
    for _, _, t, e, job, _ in rows:
        v = job['voice']; t['cent'] = round(float(e[:192] @ cen[v]), 3)
        z = []
        if 'tvec' in job and len(V):
            c = e[192:] - mu[v]; o = V @ c
            t['mz'] = float((c @ np.asarray(job['tvec'], np.float32) - o.mean()) / (o.std() + 1e-6)); z.append(t['mz'])
        if job['prof']:
            o = np.array([S.feeling(p, t['attr'], refs[v]['base']) for p in P[:60]])
            t['fz'] = float((t['fit'] - o.mean()) / (o.std() + 1e-6)); z.append(t['fz'])
        t['z'] = float(np.mean(z)) if z else 0.0
    grp = collections.defaultdict(list)
    for _, _, t, _, job, _ in rows: grp[job['emo']].append(t['z'])
    g = float(np.mean([x[2]['z'] for x in rows])); sd = float(np.std([x[2]['z'] for x in rows])) + 1e-6
    for _, _, t, _, job, _ in rows:
        L = grp[job['emo']]; m = (sum(L) + 10 * g) / (len(L) + 10)
        t['feel'] = round(float(np.clip((t['z'] - 0.7 * m - 0.3 * g) / sd, -3, 3)), 3)
        raw = job['emo'] in S.RAW or job.get('raw')
        s = t['score'] - 1.3 * t['fit'] - (0.25 * float(np.clip(t['match'], -2.5, 2.5)) if 'match' in t else 0)
        s += (0.5 if t['dur'] < 1.2 else 0.8) * t['feel']
        s += (1.5 if raw else 2.5) * (min(t['cent'], 0.85) - 0.6)
        t['score'] = round(s, 3); t['cal'] = True
    return takes


def rank(ts, refs):
    """Best take first."""
    for _, _, t, e, job, _ in ts:
        if not t.get('cal'): S.rate(job, t, e, refs[job['voice']])
    return sorted(ts, key=lambda x: (not x[2]['ok'], -x[2]['score']))


def load(q):
    takes = gather(q)
    refs = baselines(takes, json.load(open(f'{q}/refs/refs.json')))
    return calibrate(takes, refs), refs


def gap_for(job, prompt):
    """Longest silence kept inside a line."""
    if '[pause]' in prompt or '[long pause]' in prompt: return 1.5
    if '...' in prompt or job['emo'] in ('grieving', 'pained'): return 1.3
    return 1.0 if job.get('gap', 1.3) > 1.3 else 0.9


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', required=True); ap.add_argument('--queue', required=True)
    ap.add_argument('--out', default=os.path.join(J.WORK, 'takes')); ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    takes, refs = load(a.queue)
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
        rec = {q: t.get(q) for q in ('ok', 'why', 'score', 'cer', 'wer', 'sim', 'mos', 'fit', 'feel', 'cent', 'match', 'st', 'q', 'asr', 'f0', 'f0sd', 'pause', 'i')}
        rec['takes'] = len(R)
        if not a.force and os.path.exists(dst + '.json'):
            old = json.load(open(dst + '.json'))
            if old.get('src') == src: json.dump({**old, **rec}, open(dst + '.json', 'w')); continue
        x = W.read(f)[1][i]
        a0 = max(0, J.speech_bounds(J.resample(x, 44100, 16000), 16000)[0] - 800) / 16000
        z = P.tighten(x, gap_for(job, job['takes'][t['i']]['text']))
        off = a0 - P.start(z) / 44100
        y = P.master(z, job['gain'], l['who'], CAST[l['who']]['g'])
        words = [[w, max(0, s0 + off)] for w, s0 in t.get('words', [])] if len(z) == len(x) else None
        env, vis = P.envelope(y, l['text'], words)
        rec.update(key=k, src=src, who=l['who'], text=l['text'], emo=l.get('emo'), int=l.get('int'), ch=l['ch'], id=l['id'], len=round(len(y) / 44100, 3),
                   takes=len(R), env=env, vis=vis, lufs=round(P.lufs(y), 1), prompt=job['takes'][t['i']]['text'], genuine=t['attr']['genuine'] if 'attr' in t else 0)
        sf.write(dst + '.flac', y, 44100, subtype='PCM_16'); json.dump(rec, open(dst + '.json', 'w')); n += 1
    print(f'{n} lines mastered, {len(seen)} available')


if __name__ == '__main__':
    main()
