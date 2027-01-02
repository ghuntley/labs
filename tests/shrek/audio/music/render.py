#!/usr/bin/env python3
"""Renders the score into games/shrek/assets/audio/music/.

  render.py [cue ...] [--jobs 3] [--wav DIR]

Each cue becomes <cue>.mp3 and, where it has one, <cue>.hi.mp3 for the intensity layer.
Both carry half a second of run-in and run-out so that any MP3 decoder loops them cleanly.
"""
import argparse, json, os, sys, time
from multiprocessing import Pool
import numpy as np, soundfile as sf, soxr, pyloudnorm
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
import packfile, manifest
from sampler import SR
from score import master
from cues import CUES

OUT = os.path.join(packfile.OUT, 'music'); FACTS = os.path.join(HERE, 'cues.json')
PAD = 0.5


def padded(x):
    n = int(PAD * SR); return np.concatenate([x[-n:], x, x[:n]])


def one(a):
    name, wav, kbps = a; t = time.time()
    c = CUES[name](); stems = master(c.render(), c.level)
    base = stems[0]; hi = stems.get(1)
    open(f'{OUT}/{name}.mp3', 'wb').write(packfile.mp3(padded(base), SR, kbps))
    f = {'len': round(len(base) / SR, 5), 'pad': PAD, 'key': c.key if c.mode not in ('min', 'hmin', 'dor') else (c.key + 3) % 12}
    if hi is not None:
        open(f'{OUT}/{name}.hi.mp3', 'wb').write(packfile.mp3(soxr.resample(padded(hi.mean(1)), SR, 24000), 24000, 32)); f['layer'] = 1
    elif os.path.exists(f'{OUT}/{name}.hi.mp3'): os.remove(f'{OUT}/{name}.hi.mp3')
    if wav:
        sf.write(f'{wav}/{name}.wav', base, SR)
        if hi is not None: sf.write(f'{wav}/{name}.hi.wav', hi, SR)
    m = pyloudnorm.Meter(SR); full = base + (hi if hi is not None else 0)
    print(f'{name:14} {f["len"]:5.1f}s base {m.integrated_loudness(base):.1f} full {m.integrated_loudness(full):.1f} LUFS peak {np.abs(full).max():.2f} ({time.time() - t:.0f}s)', flush=True)
    return name, f


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('names', nargs='*'); ap.add_argument('--jobs', type=int, default=3); ap.add_argument('--wav', default='/tmp/w/music'); ap.add_argument('--kbps', type=int, default=64)
    a = ap.parse_args(); os.makedirs(OUT, exist_ok=True); os.makedirs(a.wav, exist_ok=True)
    facts = json.load(open(FACTS)) if os.path.exists(FACTS) else {}
    with Pool(a.jobs, maxtasksperchild=4) as p:
        for n, f in p.imap_unordered(one, [(n, a.wav, a.kbps) for n in a.names or CUES]):
            facts[n] = f; json.dump(dict(sorted(facts.items())), open(FACTS, 'w'), indent=0)
    manifest.write()
