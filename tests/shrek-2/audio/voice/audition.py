"""Records casting auditions: Qwen3-TTS VoiceDesign invents a few voices for each part.
  python audition.py WORK [voice ...]
Writes WORK/seeds/<voice>-<n>.wav. shape.py and choose.py take it from there."""
import os, sys, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
from cast import CAST, LEADS, FEATURED


def count(v): return 3 if v in LEADS else 2 if v in FEATURED or CAST[v]['n'] >= 3 else 1


def seeds(only=(), start=0, n=None):
    order = list(only) or LEADS + FEATURED + [v for v in CAST if v not in LEADS + FEATURED]
    out = []
    for r in range(max(n or count(v) for v in order)):
        for v in order:
            if r >= (n or count(v)): continue
            c, i = CAST[v], start + r
            out.append((f'{v}-{i}', c['t'], c['alt'] if c['alt'] and i % 2 else c['d'], zlib.crc32(v.encode()) % 90000 + i * 101))
    return out


if __name__ == '__main__':
    import booth, soundfile as sf
    work, *rest = sys.argv[1:]
    o = dict(a.split('=') for a in rest if '=' in a)
    os.makedirs(f'{work}/seeds', exist_ok=True)
    todo = [s for s in seeds([a for a in rest if '=' not in a], int(o.get('start', 0)), int(o['n']) if 'n' in o else None) if not os.path.exists(f'{work}/seeds/{s[0]}.wav')]
    if todo: booth.start('design')
    try:
        for k, text, desc, seed in todo:
            x, sr = booth.design(text, desc, seed)
            sf.write(f'{work}/seeds/{k}.tmp.wav', x, sr); os.replace(f'{work}/seeds/{k}.tmp.wav', f'{work}/seeds/{k}.wav')
            print(k, round(len(x) / sr, 1), flush=True)
    finally: booth.stop()
