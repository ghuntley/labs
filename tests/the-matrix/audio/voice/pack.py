"""Pack rendered lines into one Ogg Opus stream and index per chapter.
python pack.py --lines DIR [--takes DIR] [--kbps 36] [--only ch,...] [--budget 29.5]
--budget lowers the bitrate, if needed, so that all audio assets fit in that many MB."""
import argparse, collections, json, os, sys
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../sound'))
import dsp
from text import key, load_lines

GAME = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix'))
GAP = 0.25


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lines', required=True)
    ap.add_argument('--takes', default=os.path.join(dsp.WORK, 'takes'))
    ap.add_argument('--kbps', type=int, default=36)
    ap.add_argument('--only', default=''); ap.add_argument('--budget', type=float, default=0)
    a = ap.parse_args()
    out = os.path.join(GAME, 'assets/audio/voice'); os.makedirs(out, exist_ok=True)
    chs = collections.defaultdict(list)
    for l in load_lines(a.lines): chs[l['ch']].append(l)
    if a.budget:
        root = os.path.dirname(out)
        other = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(root) if os.path.abspath(d) != os.path.abspath(out) for f in fs)
        secs = sum(json.load(open(f))['len'] + GAP for f in {os.path.join(a.takes, key(l) + '.json') for L in chs.values() for l in L} if os.path.exists(f))
        fit = int((a.budget * 2 ** 20 - other) * 8 / max(1, secs) / 1000 * 0.97) - 1
        if fit < a.kbps: print(f'bitrate {a.kbps} -> {fit} kbps to fit {a.budget} MB'); a.kbps = max(24, fit)
    total = size = 0; missing = []
    report = []
    for ch, L in chs.items():
        if a.only and ch not in a.only.split(','): continue
        parts, idx, seen, pos = [np.zeros(dsp.N(0.1))], {}, {}, dsp.N(0.1)
        for l in L:
            k = key(l); f = os.path.join(a.takes, k)
            if not os.path.exists(f + '.json'): missing.append(f"{ch}/{l['id']}"); continue
            if k in seen: idx[l['id']] = seen[k]; continue
            r = json.load(open(f + '.json')); x, sr = sf.read(f + '.flac')
            assert sr == dsp.SR
            idx[l['id']] = seen[k] = [round(pos / sr, 4), round(len(x) / sr, 3), r['env'], r['vis']]
            parts += [x, np.zeros(dsp.N(GAP))]; pos += len(x) + dsp.N(GAP)
            report.append(r)
        if not idx: continue
        y = np.concatenate(parts)
        n = dsp.opus(y, f'{out}/{ch}.ogg', a.kbps, 'audio')
        json.dump({'hz': 30, 'lines': idx}, open(f'{out}/{ch}.json', 'w'), separators=(',', ':'))
        total += len(y) / dsp.SR; size += n
        print(f'{ch:14s} {len(idx):4d}/{len(L):<4d} {len(y) / dsp.SR:6.1f}s {n / 1e3:6.0f} kB')
    print(f'total {total / 60:.1f} min, {size / 2 ** 20:.2f} MB, {len(missing)} missing')
    if missing: print(' '.join(missing[:40]))
    if report and not a.only:
        json.dump([{q: r.get(q) for q in ('ch', 'id', 'who', 'emo', 'int', 'len', 'ok', 'why', 'cer', 'wer', 'sim', 'mos', 'feel', 'cent', 'takes', 'genuine', 'fit', 'st', 'lufs')} for r in report],
                  open(os.path.join(a.takes, '..', 'report.json'), 'w'))


if __name__ == '__main__':
    main()
