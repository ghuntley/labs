#!/usr/bin/env python3
"""Machine listening over the rendered assets: loudness, spectrum, mood and tags.
   sh build.sh review [music|effects|name ...]"""
import sys, glob, os
import numpy as np, soundfile as sf
from dsp import *
import ears

MOODS = {'dread': 'dark ominous horror orchestral music', 'sad': 'sad melancholic orchestral strings', 'tense': 'tense suspenseful film music',
         'action': 'fast intense action orchestral chase music', 'epic': 'epic heroic triumphant orchestral music with choir',
         'warm': 'warm hopeful beautiful orchestral music', 'jazz': 'slow smoky jazz ballad with saxophone', 'latin': 'latin mambo jazz with percussion',
         'noir': 'film noir detective jazz with muted trumpet', 'wonder': 'magical wondrous awe-inspiring orchestral music',
         'mystery': 'mysterious sneaky pizzicato music', 'accordion': 'sad solo accordion music', 'cheap': 'cheap midi video game music',
         'synth': 'electronic synthesizer music', 'happy': 'happy upbeat pop music'}
BANDS = [(20, 60), (60, 150), (150, 400), (400, 1000), (1000, 3000), (3000, 8000), (8000, 20000)]


def bands(x):
    S = np.abs(np.fft.rfft(mono(x))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); tot = S.sum()
    return ' '.join(f'{10 * np.log10(S[(f >= a) & (f < b)].sum() / tot + 1e-12):.0f}' for a, b in BANDS)


def music(n):
    import encode
    meta, st = encode.prepare(n); b = st[0]; full = b.copy()
    for L in st:
        if L: full += np.tile(st[L], (int(np.ceil(len(b) / len(st[L]))), 1))[:len(b)]
    save(f'{WORK}/prev/{n}.wav', full); save(f'{WORK}/prev/{n}.base.wav', b)
    c = ears.clap()
    for lab, x in (('base', b), ('full', full)):
        e = c.audio(mono(x), SR); sc = sorted(((float(e @ c.text(t)), k) for k, t in MOODS.items()), reverse=True)[:5]
        print(f'{n}/{lab} {loud(x):.1f}LUFS pk{todb(pk(x)):.1f} bands[{bands(x)}] | ' + ' '.join(f'{k}:{v:.2f}' for v, k in sc) + ' | ' + ears.fmt(ears.tags(mono(x), SR, 5)), flush=True)


def effect(n):
    fs = sorted(glob.glob(f'{WORK}/sfx/{n}.*.wav')) or [f'{WORK}/loops/{n}.wav']
    xs = [sf.read(f, dtype='float32')[0] for f in fs]
    x = np.concatenate([np.concatenate([x, np.zeros(N(.15), np.float32)]) for x in xs]); x = x / pk(x) * .7
    on = np.argmax(np.abs(xs[0]) > pk(xs[0]) * .1) / SR
    print(f"{n:13s} {'/'.join(f'{len(x) / SR:.1f}' for x in xs):20s} L{short_loud(xs[0]):.0f} on{on * 1000:.0f}ms | {ears.fmt(ears.tags(x[:SR * 10], SR, 4))}", flush=True)


if __name__ == '__main__':
    cues = sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{WORK}/stems/*.json'))
    args = sys.argv[1:] or ['music']
    if args == ['music']: args = cues
    elif args == ['effects']:
        import sfx, loops; args = list(sfx.FX) + ['loop:' + k for k in loops.LOOPS]
    for a in args:
        if a.startswith('loop:'): a = a[5:]; x = sf.read(f'{WORK}/loops/{a}.wav', dtype='float32')[0]; print(f'{a:13s} {loud(x):.1f}LUFS | {ears.fmt(ears.tags(x / pk(x) * .7, SR, 4))}', flush=True)
        elif a in cues: music(a)
        else: effect(a)
