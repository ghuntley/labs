"""Builds the clip library.

  python build.py [pattern ...] [--out file.bin] [--jobs 4] [--fetch] [--pack]
Rebuilds clips matching the patterns (default: all) into $ANIM_WORK/clips, then packs every clip.
"""
import os, sys, fnmatch, json, traceback, argparse, time
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Motion
import clips, codec, sources

KIT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
DIR = os.path.join(sources.WORK, 'clips')


def one(name):
    t = time.time()
    try:
        m = clips.build(name); m.save(f'{DIR}/{name}.npz')
        md = m.meta
        return name, f"{name:18s} {m.dur:5.2f}s {'L' if m.loop else ' '} " + ' '.join(f'{k}={md[k]}' for k in ('speed', 'root', 'hits', 'energy') if k in md) + f'  ({time.time() - t:.1f}s)'
    except Exception:
        return name, f'{name}: FAILED\n{traceback.format_exc()}'


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('pat', nargs='*'); ap.add_argument('--out', default=f'{KIT}/../../../../games/gravitys-rainbow/assets/cast/clips.bin')
    ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--pack', action='store_true'); ap.add_argument('--fetch', action='store_true')
    a = ap.parse_args()
    if a.fetch:
        import fetch; fetch.fetch(clips.sources())
    names = [n for n in clips.CLIPS if not a.pack and (not a.pat or any(fnmatch.fnmatch(n, p) for p in a.pat))]
    names += [n for n in clips.CLIPS if n not in names and not os.path.exists(f'{DIR}/{n}.npz')]
    bad = 0
    with Pool(a.jobs) as p:
        for n, msg in p.imap(one, names, chunksize=2):
            print(msg, flush=True); bad += 'FAILED' in msg
    out = {n: Motion.load(f'{DIR}/{n}.npz') for n in clips.CLIPS if os.path.exists(f'{DIR}/{n}.npz')}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    sizes = codec.write(a.out, out)
    json.dump(sizes, open(f'{sources.WORK}/sizes.json', 'w'))
    print(f'{len(out)} clips, {os.path.getsize(a.out) / 1024:.0f} KB -> {a.out}')
    sys.exit(1 if bad else 0)
