"""Renders the score and encodes it for the game.

  python render.py [cue ...] [--again] [--report]     render cues to $MUS/out, then encode
  python render.py --encode [cue ...]                 only encode what is rendered

Each cue is rendered as three layers (bed, tune, drive). Most ship as two: bed and tune together,
plus the drive that joins as intensity rises. Cues in THREE keep the tune apart so that a low
intensity leaves only the bed; cues in ONE ship as a single mix.
"""
import concurrent.futures as cf, json, os, sys, time
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import codec, cues, score
from sampler import MUS, SR

OUT = f'{MUS}/out'
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-2/assets/audio/music'))
THREE = {'tension', 'mystery', 'sneak', 'scheme', 'powerballad', 'forest', 'adventure', 'heist'}
ONE = {'title', 'credits', 'fanfare'}
KBPS = {1: 56, 2: (44, 28), 3: (36, 28, 24)}


def one(arg):
    name, report = arg
    t = time.time(); c = cues.CUES[name]()
    if report: print(name)
    L = score.render(c, report)
    os.makedirs(OUT, exist_ok=True)
    for i, x in enumerate(L): sf.write(f'{OUT}/{name}.{i}.flac', np.clip(x, -1, 1), SR, subtype='PCM_24')
    lv = [round(float(score.lufs(x)), 1) for x in L]
    json.dump(dict(bpm=c.bpm, beats=c.meter, key=c.key, minor=c.mode in ('min', 'harm', 'dor', 'phr'), n=len(L), lv=lv), open(f'{OUT}/{name}.json', 'w'))
    return f'{name:15} {len(L[0]) / SR:5.1f}s in {time.time() - t:4.0f}s  layers {lv}'


def ship(name):
    """-> the layers as shipped."""
    m = json.load(open(f'{OUT}/{name}.json'))
    L = [sf.read(f'{OUT}/{name}.{i}.flac', dtype='float32')[0] for i in range(m['n'])]
    # tame a bed that is mostly sub-bass
    from scipy import signal
    f, p = signal.welch(L[0].mean(1), SR, nperseg=4096); low = p[f < 130].sum() / p.sum()
    if low > 0.4:
        k = min(0.65, 1 - np.sqrt(0.4 / low * (1 - low) / (1 - 0.4)))
        z = np.concatenate([L[0][-SR:], L[0]]); L[0] = (z - k * score.butter(z, 'low', 140))[SR:]
    if len(L) < 3: return L
    if name in ONE: return [L[0] + L[1] + L[2] * 0.7]
    if name in THREE: return L
    return [L[0] + L[1], L[2]]


def encode(name):
    m = json.load(open(f'{OUT}/{name}.json')); L = ship(name)
    k = KBPS[len(L)]; k = k if isinstance(k, tuple) else (k,)
    files = []
    for i, x in enumerate(L):
        f = f'{name}.{i}.ogg'; codec.write(f'{GAME}/{f}', codec.encode(x, SR, k[i])); files.append(f)
    for i in range(len(L), 3):
        if os.path.exists(f'{GAME}/{name}.{i}.ogg'): os.remove(f'{GAME}/{name}.{i}.ogg')
    e = dict(bpm=m['bpm'], beats=m['beats'], len=round(len(L[0]) / SR, 4), key=m['key'], layers=files)
    if m['minor']: e['minor'] = 1
    return name, e


if __name__ == '__main__':
    a = sys.argv[1:]; names = [x for x in a if not x.startswith('--')] or list(cues.CUES)
    jobs = int(os.environ.get('JOBS', 3))
    if '--encode' not in a:
        todo = [(n, '--report' in a) for n in names if '--again' in a or not os.path.exists(f'{OUT}/{n}.json')]
        if '--report' in a or jobs == 1:
            for t in todo: print(one(t), flush=True)
        else:
            with cf.ProcessPoolExecutor(jobs) as ex:
                for r in ex.map(one, todo): print(r, flush=True)
    if '--dry' in a: sys.exit()
    book_f = f'{HERE}/shipped.json'; book = json.load(open(book_f)) if os.path.exists(book_f) else {}
    with cf.ThreadPoolExecutor(4) as ex:
        for n, e in ex.map(encode, names): book[n] = e
    json.dump({n: book[n] for n in cues.CUES if n in book}, open(book_f, 'w'), indent=0)
    print(f"{len(book)} cues, {sum(os.path.getsize(f'{GAME}/{f}') for f in os.listdir(GAME)) / 2 ** 20:.2f} MiB")
