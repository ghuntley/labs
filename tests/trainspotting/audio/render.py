"""Renders the score to assets/music/<name>.mp3, with <name>-hi.mp3 for the extra layer
that comes in at high intensity, and records lengths and tempos in tracks.json.

  python render.py [name ...]     then python manifest.py
"""
import json, os, sys, time
import numpy as np, soundfile as sf
from dsp import SR, F32, MP3_DELAY, secs, mp3, mono, rms, limit
import score

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/trainspotting'))
OUT = f'{GAME}/assets/music'
WAV = os.environ.get('WAV', '/tmp/au/wav')
BOOK = f'{HERE}/tracks.json'
# Quieter, sparser cues need fewer bits.
SOFT = {'drift', 'wistful', 'grief', 'dread', 'numb', 'elegy', 'tense', 'sneaky'}


def padded(x, rate):
    """Half a second of the loop either side, so that it decodes starting at exactly 0.5 s."""
    p, d = secs(0.5), secs(MP3_DELAY / rate); return np.concatenate([x[-(p - d):], x, x[:p + d]])


def export(name, s, layers):
    os.makedirs(OUT, exist_ok=True)
    mp3(f'{OUT}/{name}.mp3', padded(layers[0], 32000), 56 if name in SOFT else 72, 32000)
    e = {'len': round(s.n / SR, 5), 'bpm': s.bpm, 'key': s.key}
    hi = f'{OUT}/{name}-hi.mp3'
    if 1 in layers:
        m = mono(layers[1]) * 1.2
        g = min(4.0, 0.9 / (float(np.abs(m).max()) + 1e-9))  # store it hot and turn it down in play
        mp3(hi, padded(limit(m * g), 24000), 32, 24000); e['hi'] = round(float(1 / g), 4)
    elif os.path.exists(hi): os.remove(hi)
    return e


if __name__ == '__main__':
    os.makedirs(WAV, exist_ok=True)
    for name in sys.argv[1:] or list(score.SONGS):
        t = time.time(); s = score.SONGS[name]()
        if os.environ.get('REUSE') and os.path.exists(f'{WAV}/{name}.0.wav'):
            L = {i: sf.read(f'{WAV}/{name}.{i}.wav', dtype='float32')[0] for i in (0, 1) if os.path.exists(f'{WAV}/{name}.{i}.wav')}
        else:
            L = s.render()
            for i, x in L.items(): sf.write(f'{WAV}/{name}.{i}.wav', x, SR, subtype='FLOAT')
        e = export(name, s, L)
        book = json.load(open(BOOK)) if os.path.exists(BOOK) else {}
        book.setdefault('music', {})[name] = e
        book['music'] = {k: book['music'][k] for k in score.SONGS if k in book['music']}
        json.dump(book, open(BOOK, 'w'), indent=0)
        print(name, e, f'{time.time() - t:.0f}s', ' '.join(f'L{i} {20 * np.log10(rms(x)):.1f}dB pk {np.abs(x).max():.2f}' for i, x in L.items()), flush=True)
