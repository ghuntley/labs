"""Picks the best take of every line across all recording rounds.

  python gather.py QUEUE WORK [--weak ids.txt]

Writes WORK/takes/<id>.flac and WORK/report.json. Long silences inside a take are shortened.
"""
import collections, glob, json, os, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'kit'))
import ears, judge, studio


def tighten(x, sr, keep):
    """Shortens any pause longer than `keep` seconds."""
    n = sr // 100; d = ears.frames(x, sr); on = d > max(-62, np.percentile(d, 98) - 38)
    i = np.where(on)[0]
    if not len(i): return x
    out, at, lim = [], 0, int(keep * 100)
    for a, b in zip(i[:-1], i[1:]):
        if b - a - 1 > lim:
            cut0, cut1 = (a + 1 + lim // 2) * n, (b - lim // 2) * n
            seg = x[at:cut0].copy(); f = min(len(seg), n * 2); seg[-f:] *= np.linspace(1, 0, f); out.append(seg)
            at = cut1
    seg = x[at:].copy(); out.append(seg)
    for s in out[1:]: f = min(len(s), n * 2); s[:f] *= np.linspace(0, 1, f)
    return np.concatenate(out)


def trim(x, sr):
    a, b, _ = ears.bounds(x, sr, rel=42, floor=-65)
    return x[max(0, a - sr // 20):b + sr // 6] if b > a else x


def worth(j, r):
    """Between passing takes, lean toward the cleaner and more recognisable one."""
    if r.get('silent') or j.get('whis') or 'mosmin' in j or r['dur'] < 1.5: return r['score']
    return r['score'] - 1.2 * max(0, 3.8 - r['mos']) - 2 * max(0, 3.4 - r['mos']) - 4 * max(0, .55 - r['sim']) - .15 * max(0, r.get('dst', 0) - 10)


def main(q, work, weak=None):
    os.makedirs(f'{work}/takes', exist_ok=True)
    refs = json.load(open(f'{q}/refs/refs.json'))
    best = {}
    for jf in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(jf)[:-5]
        if not os.path.isdir(f'{q}/out/{ph}'): continue
        have = set(os.listdir(f'{q}/out/{ph}'))
        for j in json.load(open(jf)):
            if j.get('kind') == 'cast' or j['id'] + '.zip' not in have: continue
            f = f"{q}/out/{ph}/{j['id']}.zip"; meta, _, emb = studio.read(f, audio=False)
            for k, r in enumerate(meta['takes']):
                judge.rate(j, r, emb[k], refs[j['voice']])
                key = (r['ok'], worth(j, r))
                if j['id'] not in best or key > best[j['id']][0]: best[j['id']] = (key, f, k, r, j)
    rep = {}
    for i, (_, f, k, r, j) in best.items():
        dst = f'{work}/takes/{i}.flac'; tag = f'{f}#{k}'
        if not (os.path.exists(dst) and os.path.exists(dst + '.src') and open(dst + '.src').read() == tag):
            meta, takes, _ = studio.read(f)
            sf.write(dst, tighten(trim(takes[k], meta['sr']), meta['sr'], j.get('gap', 1.3)), meta['sr']); open(dst + '.src', 'w').write(tag)
        rep[i] = {a: r.get(a) for a in ('ok', 'why', 'score', 'cer', 'lost', 'sim', 'mos', 'feel', 'dur', 'q', 'heard', 'said')} | {'voice': j['voice'], 'emo': j['emo'], 'k': j['k']}
    json.dump(rep, open(f'{work}/report.json', 'w'), indent=0)
    R = list(rep.values())
    if not R: return print('nothing recorded')
    avg = lambda a: np.mean([r[a] for r in R if r[a] is not None])
    print(f"{len(R)} lines, {sum(r['ok'] for r in R)} pass, cer {avg('cer'):.3f}, sim {avg('sim'):.2f}, mos {avg('mos'):.2f}, feel {avg('feel'):+.2f}")
    print(collections.Counter(r['why'] for r in R if not r['ok']).most_common())
    for i, r in rep.items():
        if not r['ok']: print(i, r['voice'], r['why'], r['cer'], r['sim'], r['mos'], r['q'], '|', r['said'], '=>', r['heard'])
    if weak: open(weak, 'w').write(','.join(i for i, r in rep.items() if not r['ok']))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[4] if '--weak' in sys.argv else None)
